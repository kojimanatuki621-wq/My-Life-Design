import { Database } from "./Database.js";
import { Repository } from "./repositories/Repository.js";
import { RecordRepository } from "./repositories/RecordRepository.js";
import { ProjectRepository } from "./repositories/ProjectRepository.js";
import { RelationRepository } from "./repositories/RelationRepository.js";
import { HistoryRepository } from "./repositories/HistoryRepository.js";
import { TagRepository } from "./repositories/TagRepository.js";

export class DatabaseManager {
  constructor(options = {}) {
    this.database = options.database ?? new Database(options);
    this.repositories = Object.freeze({
      records: new RecordRepository({ database: this.database }),
      projects: new ProjectRepository({ database: this.database }),
      relations: new RelationRepository({ database: this.database }),
      history: new HistoryRepository({ database: this.database }),
      tags: new TagRepository({ database: this.database }),
      attachments: new Repository({ database: this.database, storeName: "attachments" }),
      settings: new Repository({ database: this.database, storeName: "settings" }),
      notifications: new Repository({ database: this.database, storeName: "notifications" }),
      templates: new Repository({ database: this.database, storeName: "templates" }),
      system: new Repository({ database: this.database, storeName: "system" })
    });
  }

  async open() { await this.database.open(); return this; }
  close() { this.database.close(); }
}
