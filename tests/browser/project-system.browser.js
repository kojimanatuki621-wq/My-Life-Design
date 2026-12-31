import { Database } from "../../src/database/Database.js";
import { DatabaseManager } from "../../src/database/DatabaseManager.js";
import { CoreServices } from "../../src/core/CoreServices.js";

export async function runProjectSystemBrowserTests() {
  if (!globalThis.indexedDB) throw new Error("This test requires a browser with IndexedDB support.");
  const databaseName = `mld-project-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
    const parent = await services.projects.create({ name: "Browser test project" }, { source: "BROWSER_TEST" });
    const child = await services.projects.create({ name: "Child project", parentId: parent.id }, { source: "BROWSER_TEST" });
    check("root and child projects persist", (await services.projects.get(parent.id))?.name === "Browser test project" &&
      (await services.projects.get(child.id))?.parentId === parent.id);

    const updated = await services.projects.update(child.id, {
      status: "IN_PROGRESS", progressMode: "MANUAL", manualProgress: 35
    }, { expectedVersion: 1, source: "BROWSER_TEST" });
    check("project update stores workflow and manual progress", updated.version === 2 &&
      updated.status === "IN_PROGRESS" && updated.manualProgress === 35);

    const automatic = await services.projects.update(child.id, { progressMode: "AUTO" }, { expectedVersion: 2, source: "BROWSER_TEST" });
    check("automatic progress clears manual override", automatic.version === 3 && automatic.manualProgress === null);

    let staleConflict = false;
    try {
      await services.projects.update(child.id, { name: "Stale name" }, { expectedVersion: 1, source: "BROWSER_TEST" });
    } catch (error) { staleConflict = error.name === "ProjectConflictError"; }
    check("stale project update is rejected", staleConflict);

    let cycleRejected = false;
    try {
      await services.projects.update(parent.id, { parentId: child.id }, { expectedVersion: 1, source: "BROWSER_TEST" });
    } catch (error) { cycleRejected = /cycle/.test(error.message); }
    check("project hierarchy cycles are rejected", cycleRejected);

    const archived = await services.projects.archive(child.id, { expectedVersion: 3, source: "BROWSER_TEST" });
    const restored = await services.projects.restore(child.id, { expectedVersion: 4, source: "BROWSER_TEST" });
    check("project archive and restore update lifecycle state", archived.lifecycleState === "ARCHIVED" && restored.lifecycleState === "ACTIVE");

    const history = await services.history.forTarget(child.id);
    check("project operations are appended to HISTORY", history.some((item) => item.action === "PROJECT_CREATED") &&
      history.some((item) => item.action === "PROJECT_UPDATED") && history.some((item) => item.action === "PROJECT_ARCHIVED") &&
      history.some((item) => item.action === "PROJECT_RESTORED"));

    const filtered = await services.projects.list({ status: "IN_PROGRESS", lifecycleState: "ACTIVE" });
    check("project list supports status and lifecycle filters", filtered.some((item) => item.id === child.id));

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
