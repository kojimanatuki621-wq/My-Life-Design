import { Repository } from "./Repository.js";

export class ProjectRepository extends Repository {
  constructor({ database }) { super({ database, storeName: "projects" }); }
  findByStatus(status, options = {}) { return this.getAll({ ...options, index: "by-status", query: status }); }
}
