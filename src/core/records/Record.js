const LIFECYCLE_STATES = new Set(["ACTIVE", "ARCHIVED", "TRASHED"]);

export function createRecord(input, { id = generateId(), now = new Date().toISOString() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Record input must be an object.");
  const record = {
    id,
    type: input.type,
    title: input.title,
    summary: input.summary ?? "",
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
    version: 1,
    tags: [...(input.tags ?? [])],
    projectIds: [...(input.projectIds ?? [])],
    favorite: Boolean(input.favorite),
    lifecycleState: input.lifecycleState ?? "ACTIVE",
    data: cloneData(input.data ?? {})
  };
  if (input.status !== undefined) record.status = input.status;
  return record;
}

export function generateId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
}

export function isLifecycleState(value) {
  return LIFECYCLE_STATES.has(value);
}

function cloneData(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Record data must be an object.");
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}
