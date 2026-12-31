import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseManager } from "../../src/database/DatabaseManager.js";
import { RecordRepository } from "../../src/database/repositories/RecordRepository.js";
import { ProjectRepository } from "../../src/database/repositories/ProjectRepository.js";
import { RelationRepository } from "../../src/database/repositories/RelationRepository.js";
import { HistoryRepository } from "../../src/database/repositories/HistoryRepository.js";
import { TagRepository } from "../../src/database/repositories/TagRepository.js";

test("specialized repositories bind to their canonical stores", () => {
  const database = { transaction() {} };
  assert.equal(new RecordRepository({ database }).storeName, "records");
  assert.equal(new ProjectRepository({ database }).storeName, "projects");
  assert.equal(new RelationRepository({ database }).storeName, "relations");
  assert.equal(new HistoryRepository({ database }).storeName, "history");
  assert.equal(new TagRepository({ database }).storeName, "tags");
});

test("database manager exposes a repository for every configured store", () => {
  const database = { transaction() {}, open: async () => ({}), close() {} };
  const manager = new DatabaseManager({ database });
  assert.deepEqual(Object.keys(manager.repositories).sort(), [
    "attachments", "history", "notifications", "projects", "records",
    "relations", "settings", "system", "tags", "templates"
  ]);
  assert.equal(Object.isFrozen(manager.repositories), true);
});
