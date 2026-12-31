import { Repository } from "./Repository.js";

export class RecordRepository extends Repository {
  constructor({ database }) { super({ database, storeName: "records" }); }
  findByType(type, options = {}) { return this.getAll({ ...options, index: "by-type", query: type }); }
  findByStatus(status, options = {}) { return this.getAll({ ...options, index: "by-status", query: status }); }
}
