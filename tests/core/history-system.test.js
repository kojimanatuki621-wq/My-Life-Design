import test from "node:test";
import assert from "node:assert/strict";
import { HistoryValidator } from "../../src/core/history/HistoryValidator.js";
import { HistoryService } from "../../src/core/history/HistoryService.js";
const entries = [
  { id: "h1", targetId: "r1", targetType: "RECORD", action: "RECORD_CREATED", createdAt: "2026-12-30T00:00:00.000Z", before: null, after: { title: "First" }, changedFields: ["title"], source: "USER", reason: "" },
  { id: "h2", targetId: "rel1", targetType: "RELATION", action: "RELATION_CREATED", createdAt: "2026-12-31T00:00:00.000Z", before: null, after: { sourceId: "r1", targetId: "r2" }, changedFields: ["sourceId", "targetId"], source: "USER", reason: "" }
];
test("history validator accepts a valid event shape", () => assert.deepEqual(HistoryValidator.validate(entries[0]), { valid: true, errors: [] }));
test("history validator rejects malformed snapshots", () => {
  const result = HistoryValidator.validate({ ...entries[0], changedFields: "title", before: [] });
  assert.equal(result.valid, false);
});
test("history service requires a database manager", () => assert.throws(() => new HistoryService(), /DatabaseManager/));
test("history service returns newest-first immutable snapshots and supports filters", async () => {
  const repository = { get: async (id) => entries.find((entry) => entry.id === id) ?? null, getAll: async () => entries, findForTarget: async (id) => entries.filter((entry) => entry.targetId === id) };
  const service = new HistoryService({ databaseManager: { repositories: { history: repository } } });
  const all = await service.list();
  assert.deepEqual(all.map((entry) => entry.id), ["h2", "h1"]);
  assert.equal(Object.isFrozen(all[0]), true);
  assert.equal(Object.isFrozen(all[0].after), true);
  assert.deepEqual((await service.list({ targetType: "RECORD" })).map((entry) => entry.id), ["h1"]);
  assert.deepEqual((await service.forTarget("r1")).map((entry) => entry.id), ["h1"]);
  assert.deepEqual((await service.list({ limit: 1, offset: 1 })).map((entry) => entry.id), ["h1"]);
});
test("history service rejects invalid pagination", async () => {
  const service = new HistoryService({ databaseManager: { repositories: { history: { getAll: async () => [] } } } });
  await assert.rejects(service.list({ offset: -1 }), /offset/);
  await assert.rejects(service.list({ limit: -1 }), /limit/);
});
