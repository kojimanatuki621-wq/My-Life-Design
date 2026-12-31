const DEFAULT_COMPLETED = Object.freeze(["COMPLETED", "DONE"]);
const DEFAULT_INCOMPLETE = Object.freeze(["NOT_STARTED", "IN_PROGRESS", "ON_HOLD"]);

export function calculateProgress({ project, projects, records, completedStatuses = DEFAULT_COMPLETED, incompleteStatuses = DEFAULT_INCOMPLETE }) {
  if (!project || !Array.isArray(projects) || !Array.isArray(records)) throw new TypeError("Project and project/record arrays are required.");
  const completed = normalizeStatuses(completedStatuses, "completedStatuses");
  const incomplete = normalizeStatuses(incompleteStatuses, "incompleteStatuses");
  if (completed.some((status) => incomplete.includes(status))) throw new TypeError("Completed and incomplete statuses must not overlap.");
  const projectMap = new Map(projects.map((item) => [item.id, item]));
  projectMap.set(project.id, project);
  const recordMap = new Map(records.map((item) => [item.id, item]));
  const memo = new Map();
  const calculate = (id, ancestry = new Set()) => {
    if (memo.has(id)) return memo.get(id);
    if (ancestry.has(id)) throw new Error("Project hierarchy contains a cycle; progress cannot be calculated.");
    const current = projectMap.get(id);
    if (!current) throw new Error(`Project not found: ${id}`);
    const next = new Set(ancestry); next.add(id);
    const components = []; const ignoredRecords = [];
    const members = records.filter((record) => record.projectIds?.includes(id));
    for (const record of members) {
      if (record.lifecycleState !== "ACTIVE") continue;
      const status = typeof record.status === "string" ? record.status.toUpperCase() : "";
      if (completed.includes(status)) components.push({ kind: "RECORD", id: record.id, title: record.title, progress: 100 });
      else if (incomplete.includes(status)) components.push({ kind: "RECORD", id: record.id, title: record.title, progress: 0 });
      else ignoredRecords.push({ id: record.id, title: record.title, status: record.status ?? null });
    }
    for (const child of projects.filter((item) => item.parentId === id && item.lifecycleState === "ACTIVE")) {
      const result = calculate(child.id, next);
      if (result.value !== null) components.push({ kind: "PROJECT", id: child.id, title: child.name, progress: result.value });
    }
    const computedValue = components.length ? Math.round(components.reduce((sum, item) => sum + item.progress, 0) / components.length) : null;
    const value = current.progressMode === "MANUAL" ? current.manualProgress : computedValue;
    const result = Object.freeze({ projectId: id, mode: current.progressMode, value, computedValue, manualValue: current.progressMode === "MANUAL" ? current.manualProgress : null, trackedCount: components.length, ignoredRecords: Object.freeze(ignoredRecords), components: Object.freeze(components) });
    memo.set(id, result); return result;
  };
  return calculate(project.id);
}
function normalizeStatuses(values, name) {
  if (!Array.isArray(values) || values.some((value) => typeof value !== "string" || !value.trim())) throw new TypeError(`${name} must be an array of non-empty strings.`);
  return [...new Set(values.map((value) => value.trim().toUpperCase()))];
}