import test from "node:test";
import assert from "node:assert/strict";
import { createProject, PROJECT_STATUSES_LIST } from "../../src/core/projects/Project.js";
import { ProjectValidator } from "../../src/core/projects/ProjectValidator.js";
import { ProjectService } from "../../src/core/projects/ProjectService.js";

const now = "2026-12-31T00:00:00.000Z";

test("project factory creates canonical project defaults", () => {
  const project = createProject({ name: "High school", description: "Plans" }, { id: "p1", now });
  assert.equal(project.id, "p1");
  assert.equal(project.status, "NOT_STARTED");
  assert.equal(project.progressMode, "AUTO");
  assert.equal(project.manualProgress, null);
  assert.equal(project.lifecycleState, "ACTIVE");
  assert.equal(project.version, 1);
  assert.deepEqual(project.tags, []);
});

test("project factory preserves manual progress when selected", () => {
  const project = createProject({ name: "Music", progressMode: "MANUAL", manualProgress: 45 }, { id: "p2", now });
  assert.equal(project.manualProgress, 45);
});

test("project validator checks status, hierarchy reference shape, and progress rules", () => {
  const project = createProject({ name: "Valid" }, { id: "p3", now });
  assert.deepEqual(ProjectValidator.validate(project), { valid: true, errors: [] });
  assert.equal(ProjectValidator.validate({ ...project, status: "UNKNOWN" }).valid, false);
  assert.equal(ProjectValidator.validate({ ...project, manualProgress: 20 }).valid, false);
  assert.equal(ProjectValidator.validate({ ...project, parentId: "" }).valid, false);
  assert.equal(ProjectValidator.validate({ ...project, progressMode: "MANUAL", manualProgress: 101 }).valid, false);
  assert.equal(PROJECT_STATUSES_LIST.includes("ON_HOLD"), true);
});

test("project service requires a database manager", () => {
  assert.throws(() => new ProjectService(), /DatabaseManager/);
});

test("bulk project membership validates ids before opening a transaction", async () => {
  const service = new ProjectService({
    databaseManager: {
      database: { transaction() { throw new Error("Transaction should not start for invalid input."); } },
      repositories: { projects: {} }
    }
  });
  await assert.rejects(service.addRecords("p1", []), /non-empty array/);
  await assert.rejects(service.addRecords("p1", ["r1", "r1"]), /duplicates/);
  await assert.rejects(service.removeRecords("p1", [""]), /non-empty array/);
  await assert.rejects(service.addRecords("p1", ["r1"], { expectedRecordVersions: [] }), /must be an object/);
});
