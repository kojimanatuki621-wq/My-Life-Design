import { Database } from "../../src/database/Database.js";
import { DatabaseManager } from "../../src/database/DatabaseManager.js";
import { CoreServices } from "../../src/core/CoreServices.js";

export async function runCoreSystemBrowserTests() {
  if (!globalThis.indexedDB) throw new Error("This test requires a browser with IndexedDB support.");
  const databaseName = `mld-core-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const database = new Database({ indexedDB: globalThis.indexedDB, name: databaseName, version: 1 });
  const manager = new DatabaseManager({ database });
  const services = new CoreServices({ databaseManager: manager });
  const results = [];
  const check = (name, condition) => {
    if (!condition) throw new Error(`FAIL: ${name}`);
    results.push({ name, status: "PASS" });
  };

  try {
    await manager.open();
    const first = await services.records.create({ type: "note", title: "Core integration — source" }, { source: "BROWSER_TEST" });
    const second = await services.records.create({ type: "goal", title: "Core integration — target" }, { source: "BROWSER_TEST" });
    check("CoreServices creates records in the temporary database", Boolean(first.id && second.id));

    const relation = await services.relations.create({
      sourceId: first.id, targetId: second.id, type: "PURPOSE_MEANS",
      reason: "Browser integration relation", strength: 0.8
    }, { source: "BROWSER_TEST" });
    check("relation creation persists", (await services.relations.get(relation.id))?.type === "PURPOSE_MEANS");

    const connected = await services.relations.listForRecord(first.id);
    check("relation is discoverable from its source record", connected.outgoing.some((item) => item.id === relation.id));
    const reverse = await services.relations.listForRecord(second.id);
    check("relation is discoverable from its target record", reverse.incoming.some((item) => item.id === relation.id));

    const changed = await services.relations.update(relation.id, { reason: "Updated integration reason", strength: 0.9 }, { expectedVersion: 1, source: "BROWSER_TEST" });
    check("relation update increments its version", changed.version === 2 && changed.strength === 0.9);

    let staleConflict = false;
    try {
      await services.relations.update(relation.id, { reason: "Stale" }, { expectedVersion: 1, source: "BROWSER_TEST" });
    } catch (error) { staleConflict = error.name === "RelationConflictError"; }
    check("stale relation update is rejected", staleConflict);

    const relationHistory = await services.history.forTarget(relation.id);
    check("relation create and update are recorded in HISTORY", relationHistory.length === 2 &&
      relationHistory.some((item) => item.action === "RELATION_CREATED") &&
      relationHistory.some((item) => item.action === "RELATION_UPDATED"));

    const globalHistory = await services.history.list({ targetType: "RECORD", source: "BROWSER_TEST" });
    check("global HISTORY can filter record events", globalHistory.length === 2);

    const removed = await services.relations.unlink(relation.id, { expectedVersion: 2, source: "BROWSER_TEST" });
    check("unlink removes only the relation", removed === null && await services.relations.get(relation.id) === undefined);
    check("unlink preserves both endpoint records", Boolean(await services.records.get(first.id)) && Boolean(await services.records.get(second.id)));
    check("unlink is recorded in HISTORY", (await services.history.forTarget(relation.id)).some((item) => item.action === "RELATION_REMOVED"));

    const trashed = await services.records.trash(second.id, { expectedVersion: 1, source: "BROWSER_TEST" });
    let trashedEndpointRejected = false;
    try {
      await services.relations.create({ sourceId: first.id, targetId: second.id, type: "REFERENCE" }, { source: "BROWSER_TEST" });
    } catch (error) { trashedEndpointRejected = /trashed record/.test(error.message); }
    check("new relations to trashed records are rejected", trashed.lifecycleState === "TRASHED" && trashedEndpointRejected);

    let historyWriteRejected = false;
    try { await manager.repositories.history.put({ id: "forbidden" }); }
    catch (error) { historyWriteRejected = /append-only/.test(error.message); }
    check("HistoryRepository rejects direct update attempts", historyWriteRejected);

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
