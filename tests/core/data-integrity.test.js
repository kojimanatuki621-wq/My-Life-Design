import test from "node:test";
import assert from "node:assert/strict";
import { DataIntegrityService } from "../../src/core/integrity/DataIntegrityService.js";

function databaseWith(data) {
  const calls = [];
  return {
    calls,
    transaction: async (stores, mode, callback) => {
      calls.push({ stores, mode });
      const tx = { objectStore: (name) => ({ getAll: () => {
        const request = {};
        queueMicrotask(() => { request.result = data[name] ?? []; request.onsuccess?.(); });
        return request;
      } }) };
      return callback(tx);
    }
  };
}

test("integrity inspection is read-only and detects broken references and cycles", async () => {
  const database = databaseWith({
    records: [{ id: "r1", projectIds: ["missing", "missing"] }],
    projects: [{ id: "p1", parentId: "p2" }, { id: "p2", parentId: "p1" }],
    relations: [{ id: "rel1", sourceId: "r1", targetId: "absent", type: "REFERENCE" }],
    attachments: [{ id: "att1", recordIds: ["absent"] }]
  });
  const service = new DataIntegrityService({ databaseManager: { database } });
  const report = await service.inspect();
  assert.deepEqual(database.calls, [{ stores: ["records", "projects", "relations", "attachments"], mode: "readonly" }]);
  assert.equal(report.readOnly, true);
  assert.ok(report.findings.some((item) => item.code === "MISSING_PROJECT_REFERENCE"));
  assert.ok(report.findings.some((item) => item.code === "DUPLICATE_PROJECT_MEMBERSHIP"));
  assert.ok(report.findings.some((item) => item.code === "PROJECT_HIERARCHY_CYCLE"));
  assert.ok(report.findings.some((item) => item.code === "MISSING_RELATION_TARGET"));
  assert.ok(report.findings.some((item) => item.code === "MISSING_ATTACHMENT_RECORD"));
  assert.ok(report.findings.every((item) => item.repairable === false));
});

test("integrity inspection reports a clean database without modifying it", async () => {
  const database = databaseWith({ records: [{ id: "r1", projectIds: ["p1"] }], projects: [{ id: "p1", parentId: null }], relations: [], attachments: [] });
  const report = await new DataIntegrityService({ databaseManager: { database } }).inspect();
  assert.deepEqual(report.summary, { total: 0, errors: 0, warnings: 0 });
});


test("repair planning is preview-only and requires confirmation for every proposed operation", async () => {
  const database = databaseWith({
    records: [{ id: "r1", tags: ["music", "music"], projectIds: ["missing"] }],
    projects: [],
    relations: [],
    attachments: []
  });
  const service = new DataIntegrityService({ databaseManager: { database } });
  const report = await service.inspect();
  const plan = service.createRepairPlan(report);
  assert.equal(plan.readOnly, true);
  assert.equal(plan.executed, false);
  assert.equal(plan.summary.total, 2);
  assert.equal(plan.summary.safeCandidates, 1);
  assert.equal(plan.summary.reviewRequired, 1);
  assert.ok(plan.operations.every((operation) => operation.requiresConfirmation));
  assert.ok(plan.operations.every((operation) => operation.executable === false));
  assert.throws(() => service.createRepairPlan({ findings: [] }), /valid read-only/);
});


test("repair execution requires explicit confirmation and rechecks before writing through RecordService", async () => {
  const data = {
    records: [{ id: "r1", version: 4, tags: ["music", "music", "art"] }],
    projects: [], relations: [], attachments: []
  };
  const database = {
    transaction: async (stores, mode, callback) => {
      assert.equal(mode, "readonly");
      const tx = { objectStore: (name) => ({ getAll: () => {
        const request = {};
        queueMicrotask(() => { request.result = data[name] ?? []; request.onsuccess?.(); });
        return request;
      } }) };
      return callback(tx);
    }
  };
  const calls = [];
  const recordService = {
    get: async (id) => data.records.find((item) => item.id === id),
    update: async (id, changes, options) => {
      calls.push({ id, changes, options });
      const record = data.records.find((item) => item.id === id);
      Object.assign(record, changes, { version: record.version + 1 });
      return record;
    }
  };
  const service = new DataIntegrityService({ databaseManager: { database }, recordService });
  const plan = service.createRepairPlan(await service.inspect());
  const operationId = plan.operations[0].operationId;
  const notConfirmed = await service.executeRepairPlan(plan);
  assert.equal(notConfirmed.results[0].status, "NOT_CONFIRMED");
  assert.equal(calls.length, 0);

  const result = await service.executeRepairPlan(plan, { confirmedOperationIds: [operationId] });
  assert.equal(result.results[0].status, "REPAIRED");
  assert.deepEqual(data.records[0].tags, ["music", "art"]);
  assert.equal(calls[0].options.expectedVersion, 4);
  assert.equal(calls[0].options.source, "SYSTEM");
  assert.equal(calls[0].options.reason.length > 0, true);
});
