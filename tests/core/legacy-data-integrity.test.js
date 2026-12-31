import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = {};
await import("../../legacy-data-integrity.js");
const service = globalThis.window.LegacyDataIntegrityService;

test("legacy integrity inspection detects duplicate ids and broken plan references", () => {
  const snapshot = {
    goals: [{ id: "g1" }],
    milestones: [{ id: "m1", goalId: "missing" }],
    plans: [
      { id: "p1", period: "YEARLY", parentId: "p2" },
      { id: "p2", period: "MONTHLY", parentId: "p1", goalId: "missing" },
    ],
    habits: [],
    tasks: [{ id: "t1" }, { id: "t1" }],
    habitRecords: [{ id: "hr1", habitId: "h1", date: "2026-01-01" }, { id: "hr2", habitId: "h1", date: "2026-01-01" }],
    journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [{ id: "c1", tags: ["music", "music"] }],
    activityHistory: [], editHistory: [], goalHistory: [], trash: [{ id: "trash-1", trashType: "collection" }],
    philosophy: { values: [], conflicts: [] },
    rewards: { catalog: [], events: [] }
  };
  const report = service.inspect(snapshot);
  assert.equal(report.readOnly, true);
  assert.equal(report.scope, "LEGACY_APPLICATION_DATA");
  assert.ok(report.findings.some(x => x.code === "DUPLICATE_ENTITY_ID" && x.entityId === "t1" && x.sourcePath === "tasks"));
  assert.ok(report.findings.every(x => typeof x.findingId === "string" && x.findingId.startsWith("legacy-finding-")));
  assert.equal(new Set(report.findings.map(x => x.findingId)).size, report.findings.length);
  assert.ok(report.findings.some(x => x.code === "MISSING_MILESTONE_GOAL"));
  assert.ok(report.findings.some(x => x.code === "MISSING_PLAN_GOAL"));
  assert.ok(report.findings.some(x => x.code === "PLAN_HIERARCHY_CYCLE"));
  assert.ok(report.findings.some(x => x.code === "DUPLICATE_HABIT_DAY"));
  assert.ok(report.findings.some(x => x.code === "DUPLICATE_COLLECTION_TAG"));
  assert.equal(report.inspected.trash, 1);
  assert.ok(report.findings.every(x => x.repairable === false));
});

test("legacy inspection does not flag intentional habit history after deletion", () => {
  const report = service.inspect({
    goals: [], milestones: [], plans: [], habits: [],
    habitRecords: [{ id: "hr1", habitId: "deleted-habit", date: "2026-01-01" }],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [], activityHistory: [], editHistory: [], goalHistory: [], trash: [],
    philosophy: { values: [], conflicts: [] }, rewards: { catalog: [], events: [] }
  });
  assert.equal(report.summary.total, 0);
  assert.equal(report.inspected.trash, 0);
});

test("legacy inspection rejects invalid snapshots", () => {
  assert.throws(() => service.inspect(null), /snapshot is required/);
});

test("legacy integrity repair preview is advisory and never executable", () => {
  const report = service.inspect({
    goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
    tasks: [{ id: "t1" }, { id: "t1" }],
    journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [], activityHistory: [], editHistory: [], goalHistory: [],
    philosophy: { values: [], valueHistory: [], conflicts: [] },
    rewards: { catalog: [], achievements: [], events: [] }
  });
  const preview = service.createRepairPreview(report);
  assert.equal(preview.readOnly, true);
  assert.equal(preview.executable, false);
  assert.equal(preview.operations.length, report.findings.length);
  assert.ok(preview.operations.every(x => x.status === "REVIEW_REQUIRED"));
  assert.ok(preview.operations.every(x => typeof x.findingId === "string" && x.sourcePath === "tasks"));
  assert.ok(preview.operations.every(x => x.executable === false));
  assert.ok(preview.operations.every(x => x.requiresConfirmation === true));
  assert.throws(() => service.createRepairPreview({ findings: [] }), /report is required/);
});
