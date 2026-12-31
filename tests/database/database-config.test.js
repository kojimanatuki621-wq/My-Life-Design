import test from "node:test";
import assert from "node:assert/strict";
import { STORE_DEFINITIONS, validateDatabaseConfig } from "../../src/database/DatabaseConfig.js";
import { DatabaseValidator } from "../../src/database/DatabaseValidator.js";
import { MigrationManager } from "../../src/database/migrations/MigrationManager.js";

test("database schema defines the shared stores", () => {
  assert.equal(validateDatabaseConfig(), true);
  for (const name of ["records", "projects", "relations", "history", "tags", "attachments", "settings", "notifications", "templates", "system"]) {
    assert.ok(STORE_DEFINITIONS[name], `missing store: ${name}`);
  }
});

test("database config rejects duplicate indexes", () => {
  assert.throws(() => validateDatabaseConfig({ records: { keyPath: "id", indexes: [
    { name: "same", keyPath: "type" }, { name: "same", keyPath: "status" }
  ] } }), /Invalid or duplicate index/);
});

test("record validator accepts a valid common record", () => {
  const now = new Date().toISOString();
  assert.deepEqual(DatabaseValidator.validateRecord({ id: "r1", type: "note", createdAt: now, updatedAt: now, tags: [] }), { valid: true, errors: [] });
});

test("record validator reports missing required fields", () => {
  const result = DatabaseValidator.validateRecord({ id: "", type: 1 });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 4);
});

test("migration manager returns migrations in ascending order", async () => {
  const calls = [];
  const manager = new MigrationManager()
    .register(3, async () => calls.push(3))
    .register(2, async () => calls.push(2));
  assert.deepEqual(manager.getPending(1, 3), [2, 3]);
  assert.deepEqual(await manager.run(1, 3), [2, 3]);
  assert.deepEqual(calls, [2, 3]);
});
