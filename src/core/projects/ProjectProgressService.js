import { PROJECT_PROGRESS_MODES } from "./Project.js";

const DEFAULT_COMPLETED = Object.freeze(["COMPLETED", "DONE"]);
const DEFAULT_INCOMPLETE = Object.freeze(["NOT_STARTED", "IN_PROGRESS", "ON_HOLD"]);

export class ProjectProgressService {
  constructor({ databaseManager, projects, records } = {}) {
    if (!databaseManager?.repositories?.projects || !databaseManager?.repositories?.records) throw new TypeError("A DatabaseManager instance is required.");
    this.projects = projects ?? databaseManager.repositories.projects;
    this.records = records ?? databaseManager.repositories.records;
  }

  async getProgress(projectId, { completedStatuses = DEFAULT_COMPLETED, incompleteStatuses = DEFAULT_INCOMPLETE } = {}) {
    if (typeof projectId !== "string" || !projectId.trim()) throw new TypeError("Project id is required.");
    const completed = normalizeStatuses(completedStatuses, "completedStatuses");
    const incomplete = normalizeStatuses(incompleteStatuses, "incompleteStatuses");
    const overlap = completed.filter((status) => incomplete.includes(status));
    if (overlap.length) throw new TypeError("Completed and incomplete statuses must not overlap.");
    const projects = await this.projects.getAll();
    const records = await this.records.getAll();
    const projectMap = new Map(projects.map((project) => [project.id, project]));
    const recordMap = new Map(records.map((record) => [record.id, record]));
    const memo = new Map();
    const calculate = (id, ancestry = new Set()) => {
      if (memo.has(id)) return memo.get(id);
      if (ancestry.has(id)) throw new Error("Project hierarchy contains a cycle; progress cannot be calculated.");
      const project = projectMap.get(id);
      if (!project) throw new Error(`Project not found: ${id}`);
      const nextAncestry = new Set(ancestry);
      nextAncestry.add(id);
      const components = [];
      const ignoredRecords = [];
      const memberIds = Array.isArray(project.recordIds) ? project.recordIds : records.filter((record) => record.projectIds?.includes(id)).map((record) => record.id);
      for (const recordId of memberIds) {
        const record = recordMap.get(recordId);
        if (!record || record.lifecycleState !== "ACTIVE") continue;
        const status = typeof record.status === "string" ? record.status.toUpperCase() : "";
        if (completed.includes(status)) components.push({ kind: "RECORD", id: record.id, title: record.title, progress: 100 });
        else if (incomplete.includes(status)) components.push({ kind: "RECORD", id: record.id, title: record.title, progress: 0 });
        else ignoredRecords.push({ id: record.id, title: record.title, status: record.status ?? null });
      }
      for (const child of projects.filter((item) => item.parentId === id && item.lifecycleState === "ACTIVE")) {
        const childProgress = calculate(child.id, nextAncestry);
        if (childProgress.value !== null) components.push({ kind: "PROJECT", id: child.id, title: child.name, progress: childProgress.value });
      }
      const computedValue = components.length ? Math.round(components.reduce((sum, item) => sum + item.progress, 0) / components.length) : null;
      const value = project.progressMode === PROJECT_PROGRESS_MODES[1] ? project.manualProgress : computedValue;
      const result = Object.freeze({ projectId: id, mode: project.progressMode, value, computedValue, manualValue: project.progressMode === "MANUAL" ? project.manualProgress : null, trackedCount: components.length, ignoredRecords: Object.freeze(ignoredRecords), components: Object.freeze(components) });
      memo.set(id, result);
      return result;
    };
    return calculate(projectId);
  }
}

function normalizeStatuses(values, name) {
  if (!Array.isArray(values) || values.some((value) => typeof value !== "string" || !value.trim())) throw new TypeError(`${name} must be an array of non-empty strings.`);
  return [...new Set(values.map((value) => value.trim().toUpperCase()))];
}