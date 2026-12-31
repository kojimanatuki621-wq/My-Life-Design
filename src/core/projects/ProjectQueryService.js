import { calculateProgress } from "./ProjectProgress.js";

const LIFECYCLE_STATES = new Set(["ACTIVE", "ARCHIVED", "TRASHED"]);

export class ProjectQueryService {
  constructor({ databaseManager } = {}) {
    if (!databaseManager?.repositories?.projects || !databaseManager?.repositories?.records) {
      throw new TypeError("A DatabaseManager instance is required.");
    }
    this.projects = databaseManager.repositories.projects;
    this.records = databaseManager.repositories.records;
  }

  async getRecords(projectId, { lifecycleState = "ACTIVE", type, sortBy = "updatedAt", order = "desc", limit } = {}) {
    assertProjectId(projectId);
    assertLifecycleFilter(lifecycleState);
    assertSort(sortBy, order);
    let [project, records] = await Promise.all([this.projects.get(projectId), this.records.getAll()]);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    records = records.filter((record) =>
      Array.isArray(record.projectIds) && record.projectIds.includes(projectId) &&
      (lifecycleState === null || record.lifecycleState === lifecycleState) &&
      (type === undefined || record.type === type)
    );
    records.sort((a, b) => compareValues(a[sortBy], b[sortBy], order) || a.id.localeCompare(b.id));
    return Number.isInteger(limit) && limit >= 0 ? records.slice(0, limit) : records;
  }

  async getChildren(projectId, { lifecycleState = "ACTIVE", sortBy = "name", order = "asc", limit } = {}) {
    assertProjectId(projectId);
    assertLifecycleFilter(lifecycleState);
    if (!["name", "createdAt", "updatedAt"].includes(sortBy)) {
      throw new TypeError("sortBy must be name, createdAt, or updatedAt.");
    }
    if (order !== "asc" && order !== "desc") throw new TypeError("order must be asc or desc.");
    const parent = await this.projects.get(projectId);
    if (!parent) throw new Error(`Project not found: ${projectId}`);
    let children = (await this.projects.getAll()).filter((item) =>
      item.parentId === projectId && (lifecycleState === null || item.lifecycleState === lifecycleState)
    );
    children.sort((a, b) => compareValues(a[sortBy], b[sortBy], order) || a.id.localeCompare(b.id));
    return Number.isInteger(limit) && limit >= 0 ? children.slice(0, limit) : children;
  }

  async getDetail(projectId, { recordLifecycleState = "ACTIVE", recordType, recordLimit, recordSortBy = "updatedAt", recordOrder = "desc" } = {}) {
    assertProjectId(projectId);
    assertLifecycleFilter(recordLifecycleState);
    assertSort(recordSortBy, recordOrder);
    const [project, projects, records] = await Promise.all([
      this.projects.get(projectId), this.projects.getAll(), this.records.getAll()
    ]);
    if (!project) throw new Error(`Project not found: ${projectId}`);

    const children = projects
      .filter((item) => item.parentId === projectId && item.lifecycleState === "ACTIVE")
      .sort((a, b) => a.name.localeCompare(b.name));
    const parentProject = project.parentId ? projects.find((item) => item.id === project.parentId) ?? null : null;
    const allMemberRecords = records.filter((record) => record.projectIds?.includes(projectId));
    const recordCounts = { total: allMemberRecords.length, ACTIVE: 0, ARCHIVED: 0, TRASHED: 0 };
    for (const record of allMemberRecords) {
      if (Object.hasOwn(recordCounts, record.lifecycleState)) recordCounts[record.lifecycleState] += 1;
    }
    let visibleRecords = allMemberRecords.filter((record) =>
      (recordLifecycleState === null || record.lifecycleState === recordLifecycleState) &&
      (recordType === undefined || record.type === recordType)
    );
    visibleRecords.sort((a, b) => compareValues(a[recordSortBy], b[recordSortBy], recordOrder) || a.id.localeCompare(b.id));
    if (Number.isInteger(recordLimit) && recordLimit >= 0) visibleRecords = visibleRecords.slice(0, recordLimit);

    const progress = calculateProgress({ project, projects, records });
    return Object.freeze({
      project,
      parentProject,
      childProjects: Object.freeze(children),
      records: Object.freeze(visibleRecords),
      recordCounts: Object.freeze(recordCounts),
      progress
    });
  }
}

function assertProjectId(id) {
  if (typeof id !== "string" || !id.trim()) throw new TypeError("Project id is required.");
}
function assertLifecycleFilter(value) {
  if (value !== null && !LIFECYCLE_STATES.has(value)) throw new TypeError("lifecycleState must be ACTIVE, ARCHIVED, TRASHED, or null.");
}
function assertSort(sortBy, order) {
  if (!["updatedAt", "createdAt", "title"].includes(sortBy)) throw new TypeError("sortBy must be updatedAt, createdAt, or title.");
  if (order !== "asc" && order !== "desc") throw new TypeError("order must be asc or desc.");
}
function compareValues(a, b, order) {
  const left = String(a ?? "");
  const right = String(b ?? "");
  return left.localeCompare(right) * (order === "asc" ? 1 : -1);
}
