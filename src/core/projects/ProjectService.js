import { createProject, generateProjectId } from "./Project.js";
import { ProjectValidator } from "./ProjectValidator.js";
import { RecordValidator } from "../records/RecordValidator.js";

export class ProjectService {
  constructor({ databaseManager, clock = () => new Date().toISOString(), idFactory = generateProjectId } = {}) {
    if (!databaseManager?.database || !databaseManager?.repositories?.projects) throw new TypeError("A DatabaseManager instance is required.");
    this.database = databaseManager.database;
    this.projects = databaseManager.repositories.projects;
    this.clock = clock;
    this.idFactory = idFactory;
  }

  async create(input, { source = "USER", reason = "" } = {}) {
    const now = this.clock();
    const project = createProject(input, { id: this.idFactory(), now });
    ProjectValidator.assertValid(project);
    const history = historyEntry(this.idFactory(), project.id, "PROJECT_CREATED", now, null, project, source, reason);
    await this.database.transaction(["projects", "history"], "readwrite", (tx) => {
      const projects = tx.objectStore("projects");
      const write = () => {
        projects.add(project);
        tx.objectStore("history").add(history);
      };
      if (!project.parentId) return write();
      const request = projects.get(project.parentId);
      request.onsuccess = () => {
        if (!request.result || request.result.lifecycleState === "TRASHED") {
          try { tx.abort(); } catch {}
          return;
        }
        write();
      };
    });
    return project;
  }

  get(id) { return this.projects.get(id); }

  async list({ status, lifecycleState = "ACTIVE", parentId, limit } = {}) {
    let items = status ? await this.projects.findByStatus(status) : await this.projects.getAll();
    if (lifecycleState !== null) items = items.filter((item) => item.lifecycleState === lifecycleState);
    if (parentId !== undefined) items = items.filter((item) => item.parentId === parentId);
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return Number.isInteger(limit) && limit >= 0 ? items.slice(0, limit) : items;
  }

  async update(id, changes, { expectedVersion, source = "USER", reason = "" } = {}) {
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) throw new TypeError("Project changes must be an object.");
    const protectedFields = ["id", "createdAt", "version", "lifecycleState"];
    if (protectedFields.some((field) => Object.hasOwn(changes, field))) throw new TypeError("Identity, creation date, version, and lifecycle state cannot be changed through update().");
    const now = this.clock();
    let updated;
    await this.database.transaction(["projects", "history"], "readwrite", (tx) => new Promise((resolve, reject) => {
      const store = tx.objectStore("projects");
      const request = store.get(id);
      request.onerror = () => reject(request.error ?? new Error("Unable to read project."));
      request.onsuccess = () => {
        try {
          const current = request.result;
          if (!current) throw new Error(`Project not found: ${id}`);
          assertVersion(current, expectedVersion);
          updated = { ...current, ...changes, tags: changes.tags === undefined ? current.tags : [...changes.tags], updatedAt: now, version: current.version + 1 };
          if (changes.progressMode === "AUTO") updated.manualProgress = null;
          if (changes.progressMode === "MANUAL" && changes.manualProgress === undefined && current.manualProgress === null) updated.manualProgress = 0;
          ProjectValidator.assertValid(updated);
          if (updated.parentId === id) throw new Error("A project cannot be its own parent.");
          const save = () => {
            const history = historyEntry(this.idFactory(), id, "PROJECT_UPDATED", now, current, updated, source, reason);
            store.put(updated);
            tx.objectStore("history").add(history);
            resolve();
          };
          if (updated.parentId === current.parentId) return save();
          this.#verifyParentChain(store, updated.parentId, id, save, reject);
        } catch (error) { reject(error); try { tx.abort(); } catch {} }
      };
    }));
    return updated;
  }

  moveProject(projectId, newParentId = null, options = {}) {
    if (typeof projectId !== "string" || !projectId.trim()) throw new TypeError("Project id is required.");
    if (newParentId !== null && (typeof newParentId !== "string" || !newParentId.trim())) {
      throw new TypeError("newParentId must be null or a non-empty string.");
    }
    return this.update(projectId, { parentId: newParentId }, options);
  }

  addRecord(projectId, recordId, options = {}) {
    return this.#changeRecordMembership(projectId, recordId, "ADD", options);
  }

  removeRecord(projectId, recordId, options = {}) {
    return this.#changeRecordMembership(projectId, recordId, "REMOVE", options);
  }

  async #changeRecordMembership(projectId, recordId, operation, { expectedProjectVersion, expectedRecordVersion, source = "USER", reason = "" } = {}) {
    if (typeof projectId !== "string" || !projectId.trim() || typeof recordId !== "string" || !recordId.trim()) {
      throw new TypeError("Project id and record id are required.");
    }
    const now = this.clock();
    const action = operation === "ADD" ? "PROJECT_RECORD_ADDED" : "PROJECT_RECORD_REMOVED";
    const recordAction = operation === "ADD" ? "RECORD_PROJECT_ADDED" : "RECORD_PROJECT_REMOVED";
    let updatedProject;
    let updatedRecord;
    await this.database.transaction(["projects", "records", "history"], "readwrite", (tx) => new Promise((resolve, reject) => {
      const projectStore = tx.objectStore("projects");
      const recordStore = tx.objectStore("records");
      let project;
      let record;
      let loaded = 0;
      const fail = (error) => { reject(error); try { tx.abort(); } catch {} };
      const commit = () => {
        if (++loaded !== 2) return;
        try {
          if (!project) throw new Error(`Project not found: ${projectId}`);
          if (!record) throw new Error(`Record not found: ${recordId}`);
          if (project.lifecycleState !== "ACTIVE") throw new Error("Only active projects can change record membership.");
          if (record.lifecycleState !== "ACTIVE") throw new Error("Only active records can be assigned to projects.");
          assertVersion(project, expectedProjectVersion);
          assertRecordVersion(record, expectedRecordVersion);
          const projectIds = Array.isArray(record.projectIds) ? [...record.projectIds] : [];
          const alreadyMember = projectIds.includes(projectId);
          if (operation === "ADD" && alreadyMember) throw new Error("Record already belongs to this project.");
          if (operation === "REMOVE" && !alreadyMember) throw new Error("Record does not belong to this project.");
          updatedRecord = { ...record, projectIds: operation === "ADD" ? [...projectIds, projectId] : projectIds.filter((id) => id !== projectId), updatedAt: now, version: record.version + 1 };
          updatedProject = { ...project, updatedAt: now, version: project.version + 1 };
          RecordValidator.assertValid(updatedRecord);
          ProjectValidator.assertValid(updatedProject);
          const recordHistory = historyEntry(this.idFactory(), record.id, recordAction, now, record, updatedRecord, source, reason, "RECORD");
          const projectHistory = historyEntry(this.idFactory(), project.id, action, now, project, updatedProject, source, reason, "PROJECT");
          recordStore.put(updatedRecord);
          projectStore.put(updatedProject);
          tx.objectStore("history").add(recordHistory);
          tx.objectStore("history").add(projectHistory);
          resolve();
        } catch (error) { fail(error); }
      };
      const projectRequest = projectStore.get(projectId);
      const recordRequest = recordStore.get(recordId);
      projectRequest.onerror = () => fail(projectRequest.error ?? new Error("Unable to read project."));
      recordRequest.onerror = () => fail(recordRequest.error ?? new Error("Unable to read record."));
      projectRequest.onsuccess = () => { project = projectRequest.result; commit(); };
      recordRequest.onsuccess = () => { record = recordRequest.result; commit(); };
    }));
    return { project: updatedProject, record: updatedRecord };
  }

  addRecords(projectId, recordIds, options = {}) {
    return this.#changeRecordMembershipBatch(projectId, recordIds, "ADD", options);
  }

  removeRecords(projectId, recordIds, options = {}) {
    return this.#changeRecordMembershipBatch(projectId, recordIds, "REMOVE", options);
  }

  async #changeRecordMembershipBatch(projectId, recordIds, operation, {
    expectedProjectVersion, expectedRecordVersions, source = "USER", reason = ""
  } = {}) {
    if (typeof projectId !== "string" || !projectId.trim()) throw new TypeError("Project id is required.");
    if (!Array.isArray(recordIds) || recordIds.length === 0 ||
        recordIds.some((id) => typeof id !== "string" || !id.trim())) {
      throw new TypeError("recordIds must be a non-empty array of record ids.");
    }
    if (new Set(recordIds).size !== recordIds.length) {
      throw new TypeError("recordIds must not contain duplicates.");
    }
    if (expectedRecordVersions !== undefined &&
        (!expectedRecordVersions || typeof expectedRecordVersions !== "object" || Array.isArray(expectedRecordVersions))) {
      throw new TypeError("expectedRecordVersions must be an object keyed by record id.");
    }

    const ids = [...recordIds];
    const now = this.clock();
    const recordAction = operation === "ADD" ? "RECORD_PROJECT_ADDED" : "RECORD_PROJECT_REMOVED";
    const projectAction = operation === "ADD" ? "PROJECT_RECORDS_ADDED" : "PROJECT_RECORDS_REMOVED";
    let updatedProject;
    let updatedRecords;

    await this.database.transaction(["projects", "records", "history"], "readwrite", (tx) => new Promise((resolve, reject) => {
      const projectStore = tx.objectStore("projects");
      const recordStore = tx.objectStore("records");
      const historyStore = tx.objectStore("history");
      let project;
      const records = new Map();
      let loaded = 0;
      let failed = false;
      const fail = (error) => {
        if (failed) return;
        failed = true;
        reject(error);
        try { tx.abort(); } catch {}
      };
      const commit = () => {
        if (failed || ++loaded !== ids.length + 1) return;
        try {
          if (!project) throw new Error(`Project not found: ${projectId}`);
          if (project.lifecycleState !== "ACTIVE") throw new Error("Only active projects can change record membership.");
          assertVersion(project, expectedProjectVersion);

          const nextRecords = [];
          for (const id of ids) {
            const record = records.get(id);
            if (!record) throw new Error(`Record not found: ${id}`);
            if (record.lifecycleState !== "ACTIVE") throw new Error("Only active records can change project membership.");
            const expectedVersion = expectedRecordVersions?.[id];
            assertRecordVersion(record, expectedVersion);
            const projectIds = Array.isArray(record.projectIds) ? [...record.projectIds] : [];
            const alreadyMember = projectIds.includes(projectId);
            if (operation === "ADD" && alreadyMember) throw new Error(`Record already belongs to this project: ${id}`);
            if (operation === "REMOVE" && !alreadyMember) throw new Error(`Record does not belong to this project: ${id}`);
            const updated = {
              ...record,
              projectIds: operation === "ADD" ? [...projectIds, projectId] : projectIds.filter((value) => value !== projectId),
              updatedAt: now,
              version: record.version + 1
            };
            RecordValidator.assertValid(updated);
            nextRecords.push(updated);
          }

          updatedProject = { ...project, updatedAt: now, version: project.version + 1 };
          ProjectValidator.assertValid(updatedProject);
          updatedRecords = nextRecords;
          for (let index = 0; index < ids.length; index += 1) {
            const before = records.get(ids[index]);
            const after = nextRecords[index];
            recordStore.put(after);
            historyStore.add(historyEntry(
              this.idFactory(), before.id, recordAction, now, before, after, source, reason, "RECORD"
            ));
          }
          projectStore.put(updatedProject);
          historyStore.add(historyEntry(
            this.idFactory(), project.id, projectAction, now, project, updatedProject, source,
            reason || `Bulk membership change for ${ids.length} records.`, "PROJECT"
          ));
          resolve();
        } catch (error) { fail(error); }
      };

      const projectRequest = projectStore.get(projectId);
      projectRequest.onerror = () => fail(projectRequest.error ?? new Error("Unable to read project."));
      projectRequest.onsuccess = () => { project = projectRequest.result; commit(); };
      for (const id of ids) {
        const request = recordStore.get(id);
        request.onerror = () => fail(request.error ?? new Error(`Unable to read record: ${id}`));
        request.onsuccess = () => { records.set(id, request.result); commit(); };
      }
    }));
    return { project: updatedProject, records: updatedRecords };
  }

  archive(id, options = {}) { return this.#setLifecycle(id, "ARCHIVED", "PROJECT_ARCHIVED", options); }
  trash(id, options = {}) { return this.#setLifecycle(id, "TRASHED", "PROJECT_TRASHED", options); }
  restore(id, options = {}) { return this.#setLifecycle(id, "ACTIVE", "PROJECT_RESTORED", options); }

  async #setLifecycle(id, nextState, action, { expectedVersion, source = "USER", reason = "" } = {}) {
    const now = this.clock();
    let updated;
    await this.database.transaction(["projects", "history"], "readwrite", (tx) => new Promise((resolve, reject) => {
      const store = tx.objectStore("projects");
      const request = store.get(id);
      request.onerror = () => reject(request.error ?? new Error("Unable to read project."));
      request.onsuccess = () => {
        try {
          const current = request.result;
          if (!current) throw new Error(`Project not found: ${id}`);
          assertVersion(current, expectedVersion);
          const allowed = nextState === "ACTIVE" ? ["ARCHIVED", "TRASHED"] : ["ACTIVE"];
          if (!allowed.includes(current.lifecycleState)) throw new Error(`Cannot change project lifecycle from ${current.lifecycleState} to ${nextState}.`);
          const save = () => {
            updated = { ...current, lifecycleState: nextState, updatedAt: now, version: current.version + 1 };
            const history = historyEntry(this.idFactory(), id, action, now, current, updated, source, reason);
            store.put(updated);
            tx.objectStore("history").add(history);
            resolve();
          };
          // Restoring a nested project must not make it active beneath a trashed
          // ancestor. Use the same hierarchy rule as create/move operations.
          if (nextState === "ACTIVE" && current.parentId) {
            this.#verifyParentChain(store, current.parentId, id, save, reject);
            return;
          }
          save();
        } catch (error) { reject(error); try { tx.abort(); } catch {} }
      };
    }));
    return updated;
  }

  #verifyParentChain(store, parentId, projectId, onValid, reject, visited = new Set()) {
    if (!parentId) return onValid();
    if (visited.has(parentId)) return reject(new Error("Existing project hierarchy contains a cycle."));
    visited.add(parentId);
    const request = store.get(parentId);
    request.onerror = () => reject(request.error ?? new Error("Unable to verify parent project."));
    request.onsuccess = () => {
      const parent = request.result;
      if (!parent || parent.lifecycleState === "TRASHED") return reject(new Error("Parent project does not exist or is trashed."));
      if (parent.id === projectId) return reject(new Error("Project hierarchy cannot contain a cycle."));
      this.#verifyParentChain(store, parent.parentId, projectId, onValid, reject, visited);
    };
  }
}

function assertVersion(current, expectedVersion) {
  if (expectedVersion !== undefined && current.version !== expectedVersion) {
    const error = new Error("Project was changed elsewhere. Reload it before saving.");
    error.name = "ProjectConflictError";
    throw error;
  }
}
function assertRecordVersion(current, expectedVersion) {
  if (expectedVersion !== undefined && current.version !== expectedVersion) {
    const error = new Error("Record was changed elsewhere. Reload it before saving.");
    error.name = "RecordConflictError";
    throw error;
  }
}
function historyEntry(id, targetId, action, createdAt, before, after, source, reason, targetType = "PROJECT") {
  const changedFields = before && after
    ? [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    : Object.keys(after ?? {});
  return { id, targetId, targetType, action, createdAt, before: before ?? null, after: after ?? null, changedFields, source, reason };
}
