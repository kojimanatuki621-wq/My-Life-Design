import test from "node:test";
import assert from "node:assert/strict";
import { CoreServices } from "../../src/core/CoreServices.js";

test("core services compose record, relation, and history around one database manager", () => {
  const databaseManager = {
    database: { transaction() {} },
    repositories: { records: {}, relations: {}, history: {}, projects: {} }
  };
  const services = new CoreServices({ databaseManager });
  assert.ok(services.records);
  assert.ok(services.relations);
  assert.ok(services.history);
  assert.ok(services.projects);
  assert.ok(services.projectProgress);
  assert.ok(services.projectQueries);
  assert.ok(services.integrity);
  assert.equal(Object.isFrozen(services), true);
});

test("core services require a database manager", () => {
  assert.throws(() => new CoreServices(), /DatabaseManager/);
});
