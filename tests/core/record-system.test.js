import test from "node:test";
import assert from "node:assert/strict";
import { createRecord, isLifecycleState } from "../../src/core/records/Record.js";
import { RecordValidator } from "../../src/core/records/RecordValidator.js";
import { RecordService } from "../../src/core/records/RecordService.js";

const now = "2026-12-31T00:00:00.000Z";

test("record factory creates a canonical record with isolated common fields", () => {
  const input = { type: "note", title: "Idea", tags: ["t1"], projectIds: ["p1"], data: { body: "hello" } };
  const record = createRecord(input, { id: "r1", now });
  assert.equal(record.id, "r1");
  assert.equal(record.version, 1);
  assert.equal(record.lifecycleState, "ACTIVE");
  assert.deepEqual(record.projectIds, ["p1"]);
  assert.notEqual(record.data, input.data);
  assert.equal(isLifecycleState("TRASHED"), true);
  assert.equal(isLifecycleState("DELETED"), false);
});

test("record validator accepts valid records and rejects malformed common fields", () => {
  const record = createRecord({ type: "journal", title: "Today" }, { id: "r2", now });
  assert.deepEqual(RecordValidator.validate(record), { valid: true, errors: [] });
  assert.equal(RecordValidator.validate({ ...record, projectIds: "p1" }).valid, false);
  assert.equal(RecordValidator.validate({ ...record, projectIds: ["p1", "p1"] }).valid, false);
  assert.equal(RecordValidator.validate({ ...record, lifecycleState: "DELETED" }).valid, false);
});

test("record service requires a database manager", () => {
  assert.throws(() => new RecordService(), /DatabaseManager/);
});

test("record service creates a record and history entry in one transaction", async () => {
  const calls = [];
  const database = { transaction: async (stores, mode, callback) => {
    calls.push({ stores, mode });
    const tx = { objectStore: (name) => ({ add: (value) => { calls.push({ name, value }); return {}; } }) };
    callback(tx);
  } };
  const manager = { database, repositories: { records: { get: async () => null, getAll: async () => [] } } };
  const service = new RecordService({ databaseManager: manager, clock: () => now, idFactory: (() => { let i = 0; return () => `id_${++i}`; })() });
  const record = await service.create({ type: "note", title: "Test" });
  assert.equal(record.id, "id_1");
  assert.deepEqual(calls[0], { stores: ["records", "history"], mode: "readwrite" });
  assert.equal(calls[1].name, "records");
  assert.equal(calls[2].name, "history");
  assert.equal(calls[2].value.action, "RECORD_CREATED");
});

test("record service reserves project membership changes for ProjectService", async () => {
  let transactionCalls = 0;
  const service = new RecordService({
    databaseManager: {
      database: { transaction: async () => { transactionCalls += 1; } },
      repositories: { records: { get: async () => null, getAll: async () => [] } }
    },
    clock: () => now,
    idFactory: () => "generated"
  });
  await assert.rejects(
    service.create({ type: "note", title: "Invalid direct membership", projectIds: ["missing-project"] }),
    /Project membership must be assigned through ProjectService/
  );
  await assert.rejects(
    service.update("r1", { projectIds: ["missing-project"] }),
    /project membership cannot be changed through update/
  );
  assert.equal(transactionCalls, 0);
});
