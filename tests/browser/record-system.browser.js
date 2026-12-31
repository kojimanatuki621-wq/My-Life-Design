import { Database } from "../../src/database/Database.js";
import { DatabaseManager } from "../../src/database/DatabaseManager.js";
import { RecordService } from "../../src/core/records/RecordService.js";

export async function runRecordSystemBrowserTests() {
  if (!globalThis.indexedDB) throw new Error("This test requires a browser with IndexedDB support.");
  const databaseName = `mld-record-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const database = new Database({ indexedDB: globalThis.indexedDB, name: databaseName, version: 1 });
  const manager = new DatabaseManager({ database });
  const results = [];
  const check = (name, condition) => {
    if (!condition) throw new Error(`FAIL: ${name}`);
    results.push({ name, status: "PASS" });
  };

  try {
    await manager.open();
    const service = new RecordService({ databaseManager: manager });
    const created = await service.create({ type: "note", title: "Browser integration test", data: { body: "persisted" } }, { source: "BROWSER_TEST" });
    check("create returns an ID and initial version", Boolean(created.id) && created.version === 1);

    const readBack = await service.get(created.id);
    check("record persists through IndexedDB", readBack?.data?.body === "persisted");

    const updated = await service.update(created.id, { title: "Updated browser test" }, { expectedVersion: 1, source: "BROWSER_TEST" });
    check("update increments version", updated.version === 2 && updated.title === "Updated browser test");

    let conflictDetected = false;
    try { await service.update(created.id, { title: "Stale update" }, { expectedVersion: 1, source: "BROWSER_TEST" }); }
    catch (error) { conflictDetected = error.name === "RecordConflictError"; }
    check("stale update is rejected", conflictDetected);

    const archived = await service.archive(created.id, { expectedVersion: 2, source: "BROWSER_TEST" });
    check("archive changes lifecycle state", archived.lifecycleState === "ARCHIVED");
    const restored = await service.restore(created.id, { expectedVersion: 3, source: "BROWSER_TEST" });
    check("restore returns record to active", restored.lifecycleState === "ACTIVE");
    const trashed = await service.trash(created.id, { expectedVersion: 4, source: "BROWSER_TEST" });
    check("trash is a reversible state", trashed.lifecycleState === "TRASHED");
    const recovered = await service.restore(created.id, { expectedVersion: 5, source: "BROWSER_TEST" });
    check("trashed record can be restored", recovered.lifecycleState === "ACTIVE");

    const history = await manager.repositories.history.findForTarget(created.id);
    check("history contains each successful operation", history.length === 6);
    check("history records chronological actions", history.some((item) => item.action === "RECORD_CREATED") && history.some((item) => item.action === "RECORD_TRASHED"));

    return { passed: results.length, failed: 0, results };
  } finally {
    manager.close();
    await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.deleteDatabase(databaseName);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Unable to clean up browser test database."));
      request.onblocked = () => reject(new Error("Browser test database cleanup was blocked."));
    });
  }
}
