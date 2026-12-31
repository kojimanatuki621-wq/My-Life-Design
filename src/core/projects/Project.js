const PROJECT_STATUSES = new Set(["NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"]);
const PROGRESS_MODES = new Set(["AUTO", "MANUAL"]);
const LIFECYCLE_STATES = new Set(["ACTIVE", "ARCHIVED", "TRASHED"]);

export function createProject(input, { id = generateProjectId(), now = new Date().toISOString() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Project input must be an object.");
  const progressMode = input.progressMode ?? "AUTO";
  const project = {
    id,
    name: input.name,
    description: input.description ?? "",
    parentId: input.parentId ?? null,
    status: input.status ?? "NOT_STARTED",
    progressMode,
    manualProgress: progressMode === "MANUAL" ? (input.manualProgress ?? 0) : null,
    tags: [...(input.tags ?? [])],
    favorite: Boolean(input.favorite),
    lifecycleState: input.lifecycleState ?? "ACTIVE",
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
    version: 1
  };
  if (input.color !== undefined) project.color = input.color;
  return project;
}

export function generateProjectId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `prj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

export const PROJECT_STATUSES_LIST = Object.freeze([...PROJECT_STATUSES]);
export const PROJECT_PROGRESS_MODES = Object.freeze([...PROGRESS_MODES]);
export const PROJECT_LIFECYCLE_STATES = Object.freeze([...LIFECYCLE_STATES]);
