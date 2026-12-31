import { HistoryValidator } from "./HistoryValidator.js";
export class HistoryService {
  constructor({ databaseManager } = {}) {
    if (!databaseManager?.repositories?.history) throw new TypeError("A DatabaseManager instance is required.");
    this.history = databaseManager.repositories.history;
  }
  get(id) { return this.history.get(id).then((entry) => entry ? freezeSnapshot(HistoryValidator.assertValid(entry)) : null); }
  async forTarget(targetId) {
    if (typeof targetId !== "string" || !targetId.trim()) throw new TypeError("Target id is required.");
    const entries = await this.history.findForTarget(targetId);
    return entries.map((entry) => freezeSnapshot(HistoryValidator.assertValid(entry))).sort(newestFirst);
  }
  async list({ targetId, targetType, action, source, from, to, limit, offset = 0 } = {}) {
    if (!Number.isInteger(offset) || offset < 0) throw new TypeError("History offset must be a non-negative integer.");
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 0)) throw new TypeError("History limit must be a non-negative integer.");
    const entries = targetId ? await this.forTarget(targetId) : await this.history.getAll();
    const filtered = entries.filter((entry) => {
      HistoryValidator.assertValid(entry);
      return (targetType === undefined || entry.targetType === targetType) &&
        (action === undefined || entry.action === action) &&
        (source === undefined || entry.source === source) &&
        (from === undefined || Date.parse(entry.createdAt) >= Date.parse(from)) &&
        (to === undefined || Date.parse(entry.createdAt) <= Date.parse(to));
    }).sort(newestFirst);
    const page = limit === undefined ? filtered.slice(offset) : filtered.slice(offset, offset + limit);
    return page.map(freezeSnapshot);
  }
}
function newestFirst(a, b) { return Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id); }
function freezeSnapshot(value) {
  const copy = typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
  return deepFreeze(copy);
}
function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}
