import { generateId } from "../records/Record.js";
import { RELATION_TYPES, RelationValidator } from "./RelationValidator.js";

export class RelationService {
  constructor({ databaseManager, clock = () => new Date().toISOString(), idFactory = generateId } = {}) {
    if (!databaseManager?.database || !databaseManager?.repositories?.relations) throw new TypeError("A DatabaseManager instance is required.");
    this.database = databaseManager.database;
    this.relations = databaseManager.repositories.relations;
    this.clock = clock;
    this.idFactory = idFactory;
  }

  async create({ sourceId, targetId, type, reason = "", strength = 0.5 }, { source = "USER" } = {}) {
    const now = this.clock();
    const relation = { id: this.idFactory(), sourceId, targetId, type, reason, strength, createdAt: now, updatedAt: now, version: 1 };
    RelationValidator.assertValid(relation);
    const history = historyEntry(this.idFactory(), relation.id, "RELATION_CREATED", now, null, relation, source);
    await this.database.transaction(["records", "relations", "history"], "readwrite", (tx) => new Promise((resolve, reject) => {
      const records = tx.objectStore("records");
      let remaining = 2;
      const found = () => { remaining -= 1; if (remaining === 0) {
        const existingRequest = tx.objectStore("relations").getAll();
        existingRequest.onerror = () => reject(existingRequest.error ?? new Error("Unable to check existing relations."));
        existingRequest.onsuccess = () => {
          const duplicate = existingRequest.result.some((item) => item.sourceId === sourceId && item.targetId === targetId && item.type === type);
          if (duplicate) { reject(new Error("This relation already exists.")); try { tx.abort(); } catch {} return; }
          const add = tx.objectStore("relations").add(relation);
          const log = tx.objectStore("history").add(history);
          let writes = 2;
          const done = () => { writes -= 1; if (writes === 0) resolve(); };
          add.onsuccess = done; log.onsuccess = done;
          add.onerror = () => reject(add.error ?? new Error("Unable to save relation."));
          log.onerror = () => reject(log.error ?? new Error("Unable to save relation history."));
        };
      }};
      for (const id of [sourceId, targetId]) {
        const request = records.get(id);
        request.onerror = () => reject(request.error ?? new Error("Unable to verify related record."));
        request.onsuccess = () => {
          if (!request.result) { reject(new Error(`Related record not found: ${id}`)); try { tx.abort(); } catch {} return; }
          if (request.result.lifecycleState === "TRASHED") { reject(new Error(`Cannot create a relation to a trashed record: ${id}`)); try { tx.abort(); } catch {} return; }
          found();
        };
      }
    }));
    return relation;
  }

  get(id) { return this.relations.get(id); }
  listForRecord(recordId) { return this.relations.findConnected(recordId); }

  async update(id, changes, { expectedVersion, source = "USER" } = {}) {
    const allowed = ["type", "reason", "strength"];
    if (!changes || typeof changes !== "object" || Array.isArray(changes) || Object.keys(changes).some((key) => !allowed.includes(key))) {
      throw new TypeError("Only relation type, reason, and strength can be updated.");
    }
    return this.#change(id, { expectedVersion, source, action: "RELATION_UPDATED" }, (current) => {
      const updated = { ...current, ...changes, updatedAt: this.clock(), version: current.version + 1 };
      return RelationValidator.assertValid(updated);
    });
  }

  async unlink(id, { expectedVersion, source = "USER" } = {}) {
    return this.#change(id, { expectedVersion, source, action: "RELATION_REMOVED" }, (current) => null);
  }

  async #change(id, { expectedVersion, source, action }, transform) {
    if (typeof id !== "string" || !id.trim()) throw new TypeError("Relation id is required.");
    const now = this.clock();
    const historyId = this.idFactory();
    let result;
    await this.database.transaction(["relations", "history"], "readwrite", (tx) => new Promise((resolve, reject) => {
      const store = tx.objectStore("relations");
      const request = store.get(id);
      request.onerror = () => reject(request.error ?? new Error("Unable to read relation."));
      request.onsuccess = () => {
        try {
          const current = request.result;
          if (!current) throw new Error(`Relation not found: ${id}`);
          if (expectedVersion !== undefined && current.version !== expectedVersion) {
            const error = new Error("Relation changed elsewhere. Reload it before saving.");
            error.name = "RelationConflictError";
            throw error;
          }
          result = transform(current);
          const history = historyEntry(historyId, id, action, now, current, result, source);
          const write = result ? store.put(result) : store.delete(id);
          const log = tx.objectStore("history").add(history);
          let pending = 2;
          const done = () => { pending -= 1; if (pending === 0) resolve(); };
          write.onsuccess = done; log.onsuccess = done;
          write.onerror = () => reject(write.error ?? new Error("Unable to update relation."));
          log.onerror = () => reject(log.error ?? new Error("Unable to save relation history."));
        } catch (error) { reject(error); try { tx.abort(); } catch {} }
      };
    }));
    return result;
  }
}

function historyEntry(id, targetId, action, createdAt, before, after, source) {
  return { id, targetId, targetType: "RELATION", action, createdAt, before: before ?? null, after: after ?? null,
    changedFields: before && after ? Object.keys(after).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key])) : after ? Object.keys(after) : Object.keys(before ?? {}), source, reason: "" };
}

export { RELATION_TYPES };
