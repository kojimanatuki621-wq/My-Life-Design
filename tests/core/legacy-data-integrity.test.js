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


test("legacy integrity inspection detects missing and unreferenced profile media", () => {
  const snapshot = {
    profile: { profileImageId: "missing-image" },
    goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [], activityHistory: [], editHistory: [], goalHistory: [], trash: [],
    philosophy: { values: [], valueHistory: [], conflicts: [] },
    rewards: { catalog: [], achievements: [], events: [] }
  };
  const report = service.inspect(snapshot, [
    { id: "unused-image", blob: new Blob(["image"], { type: "image/png" }) }
  ]);
  assert.ok(report.findings.some(x => x.code === "MISSING_PROFILE_MEDIA" && x.entityId === "missing-image"));
  assert.ok(report.findings.some(x => x.code === "ORPHAN_MEDIA" && x.entityId === "unused-image"));
});

test("legacy integrity inspection detects invalid and duplicate media records", () => {
  const snapshot = {
    profile: { profileImageId: "photo-1" },
    goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [], activityHistory: [], editHistory: [], goalHistory: [], trash: [],
    philosophy: { values: [], valueHistory: [], conflicts: [] },
    rewards: { catalog: [], achievements: [], events: [] }
  };
  const valid = { id: "photo-1", blob: new Blob(["image"], { type: "image/png" }) };
  const report = service.inspect(snapshot, [
    valid, { ...valid }, { id: "bad", blob: new Blob(["x"], { type: "text/plain" }) }
  ]);
  assert.ok(report.findings.some(x => x.code === "DUPLICATE_MEDIA_ID"));
  assert.ok(report.findings.some(x => x.code === "INVALID_MEDIA_RECORD" && x.entityId === "bad"));
});

test("legacy integrity inspection detects trash snapshots duplicated in active records", () => {
  const snapshot = {
    goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
    tasks: [], journals: [{ id: "journal-1", title: "active" }],
    reviews: [], selfAnalysis: [], growthRecords: [], collection: [],
    activityHistory: [], editHistory: [], goalHistory: [],
    trash: [{ id: "journal-1", trashType: "journal", title: "deleted snapshot" }],
    philosophy: { values: [], valueHistory: [], conflicts: [] },
    rewards: { catalog: [], achievements: [], events: [] }
  };
  const report = service.inspect(snapshot);
  assert.ok(report.findings.some(x => x.code === "TRASH_ACTIVE_DUPLICATE" && x.entityId === "journal-1"));
});


test("repair preview shows exact before and after values for unique duplicate tags without mutating data", () => {
  const snapshot = {
    goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [{ id: "c-safe", tags: ["music", "music", "art", "music"] }],
    activityHistory: [], editHistory: [], goalHistory: [], trash: [],
    philosophy: { values: [], valueHistory: [], conflicts: [] },
    rewards: { catalog: [], achievements: [], events: [] }
  };
  const original = structuredClone(snapshot.collection[0].tags);
  const report = service.inspect(snapshot);
  const preview = service.createRepairPreview(report, snapshot);
  const operation = preview.operations.find(x => x.findingCode === "DUPLICATE_COLLECTION_TAG");
  assert.equal(operation.classification, "SAFE_CANDIDATE");
  assert.deepEqual(operation.before, ["music", "music", "art", "music"]);
  assert.deepEqual(operation.after, ["music", "art"]);
  assert.equal(operation.affectedCount, 2);
  assert.equal(operation.executable, false);
  assert.deepEqual(snapshot.collection[0].tags, original);
  assert.equal(preview.summary.safeCandidates, 1);
  assert.equal(preview.summary.reviewRequired, 0);
});

test("repair preview keeps duplicate-tag findings in manual review when IDs are ambiguous", () => {
  const snapshot = {
    goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [
      { id: "c-ambiguous", tags: ["music", "music"] },
      { id: "c-ambiguous", tags: ["art", "art"] }
    ],
    activityHistory: [], editHistory: [], goalHistory: [], trash: [],
    philosophy: { values: [], valueHistory: [], conflicts: [] },
    rewards: { catalog: [], achievements: [], events: [] }
  };
  const report = service.inspect(snapshot);
  const preview = service.createRepairPreview(report, snapshot);
  const tagOperation = preview.operations.find(x => x.findingCode === "DUPLICATE_COLLECTION_TAG");
  assert.equal(tagOperation.classification, "REVIEW_REQUIRED");
  assert.equal(tagOperation.before, null);
  assert.equal(tagOperation.after, null);
  assert.equal(tagOperation.executable, false);
});


function makeRepairFixture(tags = ["music", "music", "art"]) {
  const snapshot = {
    schemaVersion: 2, updatedAt: "before",
    goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
    tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
    collection: [{ id: "repair-target", tags }],
    activityHistory: [], editHistory: [], goalHistory: [], trash: [],
    philosophy: { values: [], valueHistory: [], conflicts: [] },
    rewards: { catalog: [], achievements: [], events: [] }
  };
  const report = service.inspect(snapshot);
  const preview = service.createRepairPreview(report, snapshot);
  const operation = preview.operations.find(x => x.classification === "SAFE_CANDIDATE");
  return { snapshot, preview, operation };
}

function makeRepairAdapters(initial, overrides = {}) {
  let stored = structuredClone(initial);
  let journal = null;
  let history = [];
  return {
    state: () => ({ stored: structuredClone(stored), journal, history: structuredClone(history) }),
    readSnapshot: async () => structuredClone(stored),
    writeSnapshot: async raw => { stored = JSON.parse(raw); },
    writeJournal: async value => { journal = structuredClone(value); },
    readJournal: async () => journal,
    clearJournal: async () => { journal = null; },
    readHistory: async () => structuredClone(history),
    writeHistory: async raw => { history = JSON.parse(raw); },
    ...overrides,
    _setStored: value => { stored = structuredClone(value); },
    _setJournal: value => { journal = structuredClone(value); },
    _setHistory: value => { history = structuredClone(value); }
  };
}

test("confirmed safe repair writes only the exact previewed tag change", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  const adapters = makeRepairAdapters(snapshot);
  const result = await service.executeRepairPreview(preview, operation.id, adapters);
  assert.equal(result.repaired, true);
  assert.deepEqual(result.snapshot.collection[0].tags, ["music", "art"]);
  assert.equal(adapters.state().journal, null);
  assert.equal(adapters.state().history.length, 1);
  assert.equal(adapters.state().history[0].status, "COMPLETED");
  assert.deepEqual(adapters.state().history[0].before, ["music", "music", "art"]);
  assert.deepEqual(snapshot.collection[0].tags, ["music", "music", "art"]);
});

test("repair executor rejects stale target data without writing a journal", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  const changed = structuredClone(snapshot);
  changed.collection[0].tags = ["music", "art", "changed"];
  const adapters = makeRepairAdapters(changed);
  await assert.rejects(
    service.executeRepairPreview(preview, operation.id, adapters),
    /変更されています/
  );
  assert.equal(adapters.state().journal, null);
  assert.deepEqual(adapters.state().stored.collection[0].tags, ["music", "art", "changed"]);
});

test("repair executor rolls back when saved data cannot be verified", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  let writes = 0;
  const adapters = makeRepairAdapters(snapshot, {
    writeSnapshot: async raw => {
      writes += 1;
      if (writes === 1) return; // Simulate a write that did not persist.
      const state = JSON.parse(raw);
      adapters._setStored(state);
    }
  });
  await assert.rejects(
    service.executeRepairPreview(preview, operation.id, adapters),
    /戻しました/
  );
  assert.deepEqual(adapters.state().stored.collection[0].tags, snapshot.collection[0].tags);
  assert.equal(adapters.state().journal, null);
});

test("startup recovery rolls back a pending integrity repair journal", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  const adapters = makeRepairAdapters(snapshot);
  const next = structuredClone(snapshot);
  next.collection[0].tags = [...operation.after];
  adapters._setStored(next);
  adapters._setJournal({
    id: "active-integrity-repair", phase: "PREPARED",
    previousSnapshot: JSON.stringify(snapshot), nextSnapshot: JSON.stringify(next),
    previousHistory: "[]", nextHistory: "[]"
  });
  const result = await service.recoverPendingRepair(adapters);
  assert.deepEqual(adapters.state().stored.collection[0].tags, snapshot.collection[0].tags);
  assert.equal(adapters.state().journal, null);
  assert.equal(result.action, "rolled-back");
});

test("repair executor rejects manual-review operations", async () => {
  const { snapshot, preview } = makeRepairFixture();
  const manual = { ...preview, operations: [{ ...preview.operations[0], classification: "REVIEW_REQUIRED" }] };
  const adapters = makeRepairAdapters(snapshot);
  await assert.rejects(
    service.executeRepairPreview(manual, manual.operations[0].id, adapters),
    /対象外/
  );
});


test("repair audit entry can be undone exactly once when the target is unchanged", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  const adapters = makeRepairAdapters(snapshot);
  const repaired = await service.executeRepairPreview(preview, operation.id, adapters);
  const undone = await service.undoRepair(repaired.auditEntry.id, adapters);
  assert.equal(undone.undone, true);
  assert.deepEqual(undone.snapshot.collection[0].tags, ["music", "music", "art"]);
  assert.equal(adapters.state().history[0].status, "UNDONE");
  assert.equal(adapters.state().history[0].undoable, false);
  await assert.rejects(service.undoRepair(repaired.auditEntry.id, adapters), /取り消しできません/);
});

test("undo rejects if the repaired record changed after the repair", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  const adapters = makeRepairAdapters(snapshot);
  const repaired = await service.executeRepairPreview(preview, operation.id, adapters);
  const changed = structuredClone(repaired.snapshot);
  changed.collection[0].tags.push("new-tag");
  adapters._setStored(changed);
  await assert.rejects(service.undoRepair(repaired.auditEntry.id, adapters), /変更されています/);
  assert.equal(adapters.state().history[0].status, "COMPLETED");
});

test("startup recovery restores both the prior snapshot and prior audit history", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  const adapters = makeRepairAdapters(snapshot);
  const repaired = await service.executeRepairPreview(preview, operation.id, adapters);
  const previousHistory = [];
  adapters._setStored(repaired.snapshot);
  adapters._setHistory(adapters.state().history);
  adapters._setJournal({
    id: "active-integrity-repair", phase: "PREPARED",
    previousSnapshot: JSON.stringify(snapshot), nextSnapshot: JSON.stringify(repaired.snapshot),
    previousHistory: JSON.stringify(previousHistory),
    nextHistory: JSON.stringify(adapters.state().history)
  });
  await service.recoverPendingRepair(adapters);
  assert.deepEqual(adapters.state().stored.collection[0].tags, snapshot.collection[0].tags);
  assert.deepEqual(adapters.state().history, previousHistory);
  assert.equal(adapters.state().journal, null);
});


test("startup recovery remains compatible with an older journal without audit fields", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  const adapters = makeRepairAdapters(snapshot);
  const next = structuredClone(snapshot);
  next.collection[0].tags = [...operation.after];
  adapters._setStored(next);
  adapters._setJournal({
    id: "active-integrity-repair", phase: "PREPARED",
    previousSnapshot: JSON.stringify(snapshot), nextSnapshot: JSON.stringify(next)
  });
  const result = await service.recoverPendingRepair(adapters);
  assert.equal(result.recovered, true);
  assert.deepEqual(adapters.state().stored.collection[0].tags, snapshot.collection[0].tags);
  assert.deepEqual(adapters.state().history, []);
});


test("audit history write failure rolls back the data snapshot and retains no false completion", async () => {
  const { snapshot, preview, operation } = makeRepairFixture();
  let writes = 0;
  const adapters = makeRepairAdapters(snapshot, {
    writeHistory: async raw => {
      writes += 1;
      if (writes === 1) throw new Error("simulated history storage failure");
      adapters._setHistory(JSON.parse(raw));
    }
  });
  await assert.rejects(
    service.executeRepairPreview(preview, operation.id, adapters),
    /変更前のデータと履歴へ戻しました/
  );
  assert.deepEqual(adapters.state().stored.collection[0].tags, snapshot.collection[0].tags);
  assert.deepEqual(adapters.state().history, []);
  assert.equal(adapters.state().journal, null);
});
