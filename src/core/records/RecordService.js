import { createRecord, generateId, isLifecycleState } from "./Record.js";
import { RecordValidator } from "./RecordValidator.js";

export class RecordService {
  constructor({ databaseManager, clock = () => new Date().toISOString(), idFactory = generateId } = {}) {
    if (!databaseManager?.database || !databaseManager?.repositories?.records) {
      throw new TypeError("A DatabaseManager instance is required.");
    }
    this.database = databaseManager.database;
    this.records = databaseManager.repositories.records;
    this.clock = clock;
    this.idFactory = idFactory;
  }

  async create(input, { source = "USER", reason = "" } = {}) {
    if (input?.projectIds?.length) throw new TypeError("Project membership must be assigned through ProjectService after record creation.");
    const now = this.clock();
    const record = createRecord(input, { id: this.idFactory(), now });
    RecordValidator.assertValid(record);
    const history = makeHistory({ id: this.idFactory(), targetId: record.id, action: "RECORD_CREATED", createdAt: now, after: record, source, reason });
    await this.database.transaction(["records", "history"], "readwrite", (tx) => {
      tx.objectStore("records").add(record);
      tx.objectStore("history").add(history);
    });
    return record;
  }

  get(id) { return this.records.get(id); }

  async list({ type, lifecycleState = "ACTIVE", limit } = {}) {
    let records = type ? await this.records.findByType(type) : await this.records.getAll();
    if (lifecycleState !== null) records = records.filter((record) => record.lifecycleState === lifecycleState);
    records.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return Number.isInteger(limit) && limit >= 0 ? records.slice(0, limit) : records;
  }

  async update(id, changes, { expectedVersion, source = "USER", reason = "" } = {}) {
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) throw new TypeError("Record changes must be an object.");
    const protectedFields = ["id", "createdAt", "version", "lifecycleState", "projectIds"];
    if (protectedFields.some((field) => Object.hasOwn(changes, field))) throw new TypeError("Identity, creation date, version, lifecycle state, and project membership cannot be changed through update().");
    const now = this.clock();
    return this.#mutate(id, { expectedVersion, source, reason, action: "RECORD_UPDATED", now }, (current) => ({
      ...current,
      ...changes,
      data: changes.data === undefined ? current.data : cloneObject(changes.data),
      tags: changes.tags === undefined ? current.tags : [...changes.tags],
      updatedAt: now,
      version: current.version + 1
    }));
  }

  archive(id, options = {}) { return this.#setLifecycle(id, "ARCHIVED", "RECORD_ARCHIVED", options); }
  trash(id, options = {}) { return this.#setLifecycle(id, "TRASHED", "RECORD_TRASHED", options); }
  restore(id, options = {}) { return this.#setLifecycle(id, "ACTIVE", "RECORD_RESTORED", options, "TRASHED", "ARCHIVED"); }

  async #setLifecycle(id, nextState, action, options, ...allowedStates) {
    const now = this.clock();
    return this.#mutate(id, { ...options, action, now }, (current) => {
      const allowed = allowedStates.length ? allowedStates : ["ACTIVE"];
      if (!allowed.includes(current.lifecycleState)) throw new Error(`Cannot change lifecycle from ${current.lifecycleState} to ${nextState}.`);
      return { ...current, lifecycleState: nextState, updatedAt: now, version: current.version + 1 };
    });
  }

  async #mutate(id, { expectedVersion, source = "USER", reason = "", action, now }, transform) {
    if (typeof id !== "string" || !id.trim()) throw new TypeError("Record id is required.");
    const historyId = this.idFactory();
    let updated;
    await this.database.transaction(["records", "history"], "readwrite", (tx) => new Promise((resolve, reject) => {
      const store = tx.objectStore("records");
      const request = store.get(id);
      request.onerror = () => reject(request.error ?? new Error("Unable to read record."));
      request.onsuccess = () => {
        try {
          const current = request.result;
          if (!current) throw new Error(`Record not found: ${id}`);
          if (expectedVersion !== undefined && current.version !== expectedVersion) {
            const error = new Error("Record was changed elsewhere. Reload it before saving.");
            error.name = "RecordConflictError";
            throw error;
          }
          updated = transform(current);
          RecordValidator.assertValid(updated);
          const history = makeHistory({ id: historyId, targetId: id, action, createdAt: now, before: current, after: updated, source, reason, changedFields: changedFields(current, updated) });
          const write = store.put(updated);
          const log = tx.objectStore("history").add(history);
          let pending = 2;
          const done = () => { pending -= 1; if (pending === 0) resolve(); };
          write.onsuccess = done;
          log.onsuccess = done;
          write.onerror = () => reject(write.error ?? new Error("Unable to save record."));
          log.onerror = () => reject(log.error ?? new Error("Unable to save record history."));
        } catch (error) {
          reject(error);
          try { tx.abort(); } catch { /* transaction may already be inactive */ }
        }
      };
    }));
    return updated;
  }
}

function makeHistory({ id, targetId, action, createdAt, before, after, source, reason, changedFields: fields }) {
  return { id, targetId, targetType: "RECORD", action, createdAt, before: before ?? null, after: after ?? null, changedFields: fields ?? (after ? Object.keys(after) : []), source, reason };
}

function changedFields(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}

function cloneObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Record data must be an object.");
  return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}
