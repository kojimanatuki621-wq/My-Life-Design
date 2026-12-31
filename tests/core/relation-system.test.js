import test from "node:test";
import assert from "node:assert/strict";
import { RelationValidator, RELATION_TYPES } from "../../src/core/relations/RelationValidator.js";
import { RelationService } from "../../src/core/relations/RelationService.js";

const now = "2026-12-31T00:00:00.000Z";

test("relation validator accepts supported relations", () => {
  const relation = { id: "rel1", sourceId: "a", targetId: "b", type: "REFERENCE", reason: "Related topic", strength: 0.7, createdAt: now, updatedAt: now, version: 1 };
  assert.deepEqual(RelationValidator.validate(relation), { valid: true, errors: [] });
  assert.ok(RELATION_TYPES.includes("PARENT_CHILD"));
});

test("relation validator rejects self-links and invalid strengths", () => {
  const base = { id: "rel1", sourceId: "a", targetId: "a", type: "REFERENCE", reason: "", strength: 2, createdAt: now, updatedAt: now, version: 1 };
  const result = RelationValidator.validate(base);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((item) => item.includes("itself")));
  assert.ok(result.errors.some((item) => item.includes("strength")));
});

test("relation service requires a database manager", () => {
  assert.throws(() => new RelationService(), /DatabaseManager/);
});

test("relation create verifies both records and atomically adds relation and history", async () => {
  const operations = [];
  const db = { transaction: async (stores, mode, callback) => {
    operations.push({ stores, mode });
    const tx = { objectStore: (name) => ({ get: (id) => { operations.push({ op: "get", name, id }); const req = {}; queueMicrotask(() => { req.result = { id }; req.onsuccess?.(); }); return req; }, getAll: () => { const req = {}; queueMicrotask(() => { req.result = []; req.onsuccess?.(); }); return req; }, add: (value) => { operations.push({ op: "add", name, value }); const req = {}; queueMicrotask(() => req.onsuccess?.()); return req; } }) };
    await callback(tx);
  } };
  const manager = { database: db, repositories: { relations: {} } };
  const service = new RelationService({ databaseManager: manager, clock: () => now, idFactory: (() => { let n = 0; return () => `id${++n}`; })() });
  const relation = await service.create({ sourceId: "a", targetId: "b", type: "REFERENCE" });
  assert.equal(relation.id, "id1");
  assert.deepEqual(operations[0], { stores: ["records", "relations", "history"], mode: "readwrite" });
  assert.equal(operations.filter((item) => item.op === "get").length, 2);
  assert.equal(operations.filter((item) => item.op === "add").length, 2);
  assert.equal(operations.find((item) => item.name === "history").value.action, "RELATION_CREATED");
});
