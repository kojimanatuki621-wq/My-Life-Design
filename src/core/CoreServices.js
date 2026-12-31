import { RecordService } from "./records/RecordService.js";
import { RelationService } from "./relations/RelationService.js";
import { HistoryService } from "./history/HistoryService.js";

export class CoreServices {
  constructor({ databaseManager, clock, idFactory } = {}) {
    if (!databaseManager) throw new TypeError("A DatabaseManager instance is required.");
    const shared = { databaseManager };
    if (clock) shared.clock = clock;
    if (idFactory) shared.idFactory = idFactory;
    this.records = new RecordService(shared);
    this.relations = new RelationService(shared);
    this.history = new HistoryService({ databaseManager });
    Object.freeze(this);
  }
}
