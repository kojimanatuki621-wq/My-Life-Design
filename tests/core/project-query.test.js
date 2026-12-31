import test from "node:test";
import assert from "node:assert/strict";
import { ProjectQueryService } from "../../src/core/projects/ProjectQueryService.js";

const projects = [
  { id: "p1", name: "Parent", parentId: null, lifecycleState: "ACTIVE", progressMode: "AUTO", manualProgress: null },
  { id: "p2", name: "Child", parentId: "p1", lifecycleState: "ACTIVE", progressMode: "AUTO", manualProgress: null }
];
const records = [
  { id: "r1", title: "Alpha", type: "task", status: "COMPLETED", lifecycleState: "ACTIVE", projectIds: ["p1"], createdAt: "2026-01-01", updatedAt: "2026-01-03" },
  { id: "r2", title: "Beta", type: "note", status: "IN_PROGRESS", lifecycleState: "ACTIVE", projectIds: ["p1", "p2"], createdAt: "2026-01-02", updatedAt: "2026-01-04" },
  { id: "r3", title: "Old", type: "task", status: "DONE", lifecycleState: "ARCHIVED", projectIds: ["p1"], createdAt: "2026-01-03", updatedAt: "2026-01-05" }
];
function makeService() {
  return new ProjectQueryService({ databaseManager: { repositories: {
    projects: { get: async (id) => projects.find((item) => item.id === id), getAll: async () => projects },
    records: { getAll: async () => records }
  } } });
}

test("getRecords returns active records belonging to a project with filters and sorting", async () => {
  const service = makeService();
  const result = await service.getRecords("p1", { type: "task" });
  assert.deepEqual(result.map((item) => item.id), ["r1"]);
  const all = await service.getRecords("p1", { lifecycleState: null, sortBy: "title", order: "asc", limit: 2 });
  assert.deepEqual(all.map((item) => item.id), ["r1", "r2"]);
});

test("getDetail bundles project, parent, children, member records, counts and progress", async () => {
  const service = makeService();
  const detail = await service.getDetail("p1");
  assert.equal(detail.project.id, "p1");
  assert.equal(detail.parentProject, null);
  assert.deepEqual(detail.childProjects.map((item) => item.id), ["p2"]);
  assert.deepEqual(detail.records.map((item) => item.id), ["r2", "r1"]);
  assert.deepEqual(detail.recordCounts, { total: 3, ACTIVE: 2, ARCHIVED: 1, TRASHED: 0 });
  assert.equal(detail.progress.value, 33);
});

test("getDetail supports a child project and includes its parent", async () => {
  const detail = await makeService().getDetail("p2");
  assert.equal(detail.parentProject.id, "p1");
  assert.deepEqual(detail.records.map((item) => item.id), ["r2"]);
});

test("query service rejects invalid filters and missing projects", async () => {
  const service = makeService();
  await assert.rejects(service.getRecords("p1", { lifecycleState: "UNKNOWN" }), /lifecycleState/);
  await assert.rejects(service.getRecords("missing"), /Project not found/);
  await assert.rejects(service.getDetail(""), /Project id/);
});

test("getChildren filters, sorts, and limits direct child projects", async () => {
  const service = makeService();
  const children = await service.getChildren("p1", { sortBy: "name", order: "desc" });
  assert.deepEqual(children.map((item) => item.id), ["p2"]);
  assert.deepEqual(await service.getChildren("p2"), []);
  await assert.rejects(service.getChildren("missing"), /Project not found/);
  await assert.rejects(service.getChildren("p1", { sortBy: "unknown" }), /sortBy/);
});
