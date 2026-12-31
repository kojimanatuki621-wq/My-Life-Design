import { Repository } from "./Repository.js";

export class RelationRepository extends Repository {
  constructor({ database }) { super({ database, storeName: "relations" }); }
  findFrom(recordId) { return this.getAll({ index: "by-source", query: recordId }); }
  findTo(recordId) { return this.getAll({ index: "by-target", query: recordId }); }
  async findConnected(recordId) {
    const [outgoing, incoming] = await Promise.all([this.findFrom(recordId), this.findTo(recordId)]);
    return { outgoing, incoming };
  }
}
