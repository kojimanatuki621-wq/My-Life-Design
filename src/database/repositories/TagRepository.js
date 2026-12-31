import { Repository } from "./Repository.js";

export class TagRepository extends Repository {
  constructor({ database }) { super({ database, storeName: "tags" }); }
  async findByName(name) {
    const normalized = String(name).trim().toLocaleLowerCase();
    const tags = await this.getAll();
    return tags.find((tag) => String(tag.name).trim().toLocaleLowerCase() === normalized) ?? null;
  }
}
