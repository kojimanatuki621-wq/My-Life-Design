import test from "node:test";
import assert from "node:assert/strict";
import { calculateProgress } from "../../src/core/projects/ProjectProgress.js";

test("automatic progress averages completed and incomplete components", () => {
  const result = calculateProgress({
    project: { id: "p1", progressMode: "AUTO", manualProgress: null },
    projects: [{ id: "p1", parentId: null, lifecycleState: "ACTIVE" }],
    records: [
      { id: "r1", title: "Done", status: "COMPLETED", lifecycleState: "ACTIVE", projectIds: ["p1"] },
      { id: "r2", title: "Doing", status: "IN_PROGRESS", lifecycleState: "ACTIVE", projectIds: ["p1"] },
      { id: "r3", title: "Unknown", status: "CUSTOM", lifecycleState: "ACTIVE", projectIds: ["p1"] }
    ]
  });
  assert.equal(result.value, 50);
  assert.equal(result.computedValue, 50);
  assert.equal(result.trackedCount, 2);
  assert.equal(result.ignoredRecords.length, 1);
});

test("manual progress is shown while computed progress remains available", () => {
  const result = calculateProgress({ project: { id: "p1", progressMode: "MANUAL", manualProgress: 35 }, projects: [{ id: "p1", lifecycleState: "ACTIVE" }], records: [{ id: "r1", status: "COMPLETED", lifecycleState: "ACTIVE", projectIds: ["p1"] }] });
  assert.equal(result.value, 35);
  assert.equal(result.computedValue, 100);
});

test("projects without trackable records return null instead of zero", () => {
  const result = calculateProgress({ project: { id: "p1", progressMode: "AUTO", manualProgress: null }, projects: [{ id: "p1", lifecycleState: "ACTIVE" }], records: [{ id: "r1", status: "CUSTOM", lifecycleState: "ACTIVE", projectIds: ["p1"] }] });
  assert.equal(result.value, null);
  assert.equal(result.trackedCount, 0);
});

test("child project progress contributes to its parent", () => {
  const result = calculateProgress({ project: { id: "parent", progressMode: "AUTO", manualProgress: null }, projects: [{ id: "parent", parentId: null, lifecycleState: "ACTIVE" }, { id: "child", parentId: "parent", lifecycleState: "ACTIVE", progressMode: "AUTO", manualProgress: null }], records: [{ id: "r1", status: "COMPLETED", lifecycleState: "ACTIVE", projectIds: ["child"] }, { id: "r2", status: "IN_PROGRESS", lifecycleState: "ACTIVE", projectIds: ["child"] }] });
  assert.equal(result.value, 50);
  assert.equal(result.components[0].kind, "PROJECT");
});