import { RecordService } from "./records/RecordService.js";
import { RelationService } from "./relations/RelationService.js";
import { HistoryService } from "./history/HistoryService.js";
import { ProjectService } from "./projects/ProjectService.js";
import { ProjectProgressService } from "./projects/ProjectProgressService.js";
import { ProjectQueryService } from "./projects/ProjectQueryService.js";
import { DataIntegrityService } from "./integrity/DataIntegrityService.js";

export class CoreServices {
  constructor({ databaseManager, clock, idFactory } = {}) {
    if (!databaseManager) throw new TypeError("A DatabaseManager instance is required.");
    const shared = { databaseManager };
    if (clock) shared.clock = clock;
    if (idFactory) shared.idFactory = idFactory;
    this.records = new RecordService(shared);
    this.relations = new RelationService(shared);
    this.history = new HistoryService({ databaseManager });
    this.projects = new ProjectService(shared);
    this.projectProgress = new ProjectProgressService({ databaseManager });
    this.projectQueries = new ProjectQueryService({ databaseManager });
    this.integrity = new DataIntegrityService({ databaseManager, recordService: this.records });
    Object.freeze(this);
  }
}
