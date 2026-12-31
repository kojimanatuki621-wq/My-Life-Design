import { Repository } from "./Repository.js";

export class HistoryRepository extends Repository {
  constructor({ database }) { super({ database, storeName: "history" }); }
  findForTarget(targetId) { return this.getAll({ index: "by-target", query: targetId }); }
  findByAction(action) { return this.getAll({ index: "by-action", query: action }); }
  async put() { throw new Error("History is append-only. Updates are not permitted."); }
  async delete() { throw new Error("History is append-only. Deletion is not permitted."); }
}
