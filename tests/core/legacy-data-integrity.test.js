import test from "node:test";
import assert from "node:assert/strict";

function loadService() {
  globalThis.window = {};
  return import(`../../legacy-data-integrity.js?test=${Math.random()}`).then(() => window.LegacyDataIntegrityService);
}

test("legacy integrity inspection is read-only and detects duplicate ids and broken plan references", async () => {
  const service = await loadService();
  const snapshot = {
    goals: [{ id: "g1" }],
    milestones: [{ id: "m1", goalId: "missing" }],
    plans: [
      { id: "p1", period: "YEARLY", parentId: "p2" },
      { id: "p2", period: "MONTHLY", parentId: "p1", goalId: "missing" },
      { id: "p1", period: "WEEKLY" }
    ],
    habits: [],
    habitRecords: [{ id: "hr1", habitId: "h1", date: "2026-01-01" }, { id: "hr2", habitId: "h1", date: "2026-01-01" }],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [{ id: "c1", tags: ["music", "music"] }],
    activityHistory: [], editHistory: [], goalHistory: [],
    philosophy: { values: [], conflicts: [] },
    rewards: { catalog: [], events: [] }
  };

  const report = service.inspect(snapshot);
  assert.equal(report.readOnly, true);
  assert.equal(report.scope, "LEGACY_APPLICATION_DATA");
  assert.ok(report.findings.some(x => x.code === "DUPLICATE_ENTITY_ID" && x.entityId === "p1"));
  assert.ok(report.findings.some(x => x.code === "MISSING_MILESTONE_GOAL"));
  assert.ok(report.findings.some(x => x.code === "MISSING_PLAN_GOAL"));
  assert.ok(report.findings.some(x => x.code === "PLAN_HIERARCHY_CYCLE"));
  assert.ok(report.findings.some(x => x.code === "DUPLICATE_HABIT_DAY"));
  assert.ok(report.findings.some(x => x.code === "DUPLICATE_COLLECTION_TAG"));
  assert.ok(report.findings.every(x => x.repairable === false));
});

test("legacy integrity inspection does not flag intentional history after a habit is deleted", async () => {
  const service = await loadService();
  const report = service.inspect({
    goals: [], milestones: [], plans: [], habits: [],
    habitRecords: [{ id: "hr1", habitId: "deleted-habit", date: "2026-01-01" }],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [], activityHistory: [], editHistory: [], goalHistory: [],
    philosophy: { values: [], conflicts: [] }, rewards: { catalog: [], events: [] }
  });
  assert.equal(report.summary.total, 0);
});

test("legacy integrity inspection rejects invalid snapshots", async () => {
  const service = await loadService();
  assert.throws(() => service.inspect(null), /snapshot is required/);
});
