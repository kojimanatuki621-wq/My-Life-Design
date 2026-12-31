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

    const record = await services.records.create({ type: "note", title: "Shared project record" }, { source: "BROWSER_TEST" });
    const secondProject = await services.projects.create({ name: "Second project" }, { source: "BROWSER_TEST" });
    const firstMembership = await services.projects.addRecord(child.id, record.id, {
      expectedProjectVersion: 5, expectedRecordVersion: 1, source: "BROWSER_TEST"
    });
    check("record can be added to a project transactionally", firstMembership.record.projectIds.includes(child.id) && firstMembership.project.version === 6);

    const secondMembership = await services.projects.addRecord(secondProject.id, record.id, {
      expectedProjectVersion: 1, expectedRecordVersion: 2, source: "BROWSER_TEST"
    });
    check("one record can belong to multiple projects", secondMembership.record.projectIds.includes(child.id) &&
      secondMembership.record.projectIds.includes(secondProject.id));

    const removedMembership = await services.projects.removeRecord(child.id, record.id, {
      expectedProjectVersion: 6, expectedRecordVersion: 3, source: "BROWSER_TEST"
    });
    check("removing one membership preserves other project memberships", !removedMembership.record.projectIds.includes(child.id) &&
      removedMembership.record.projectIds.includes(secondProject.id));

    const membershipHistory = await services.history.forTarget(record.id);
    check("record membership changes are recorded in HISTORY", membershipHistory.some((item) => item.action === "RECORD_PROJECT_ADDED") &&
      membershipHistory.some((item) => item.action === "RECORD_PROJECT_REMOVED"));
    const projectMembershipHistory = await services.history.forTarget(child.id);
    check("project membership changes are recorded in HISTORY", projectMembershipHistory.some((item) => item.action === "PROJECT_RECORD_ADDED") &&
      projectMembershipHistory.some((item) => item.action === "PROJECT_RECORD_REMOVED"));

    const bulkProject = await services.projects.create({ name: "Bulk membership project" }, { source: "BROWSER_TEST" });
    const bulkA = await services.records.create({ type: "note", title: "Bulk A" }, { source: "BROWSER_TEST" });
    const bulkB = await services.records.create({ type: "note", title: "Bulk B" }, { source: "BROWSER_TEST" });
    const bulkC = await services.records.create({ type: "note", title: "Bulk C" }, { source: "BROWSER_TEST" });
    const bulkAdded = await services.projects.addRecords(bulkProject.id, [bulkA.id, bulkB.id], {
      expectedProjectVersion: 1,
      expectedRecordVersions: { [bulkA.id]: 1, [bulkB.id]: 1 },
      source: "BROWSER_TEST"
    });
    check("bulk add updates every record and increments the project version once",
      bulkAdded.project.version === 2 && bulkAdded.records.length === 2 &&
      bulkAdded.records.every((item) => item.projectIds.includes(bulkProject.id) && item.version === 2));

    let bulkAddRejected = false;
    try {
      await services.projects.addRecords(bulkProject.id, [bulkC.id, bulkA.id], {
        expectedProjectVersion: 2,
        expectedRecordVersions: { [bulkC.id]: 1, [bulkA.id]: 2 },
        source: "BROWSER_TEST"
      });
    } catch { bulkAddRejected = true; }
    check("bulk add failure leaves every record and the project unchanged",
      bulkAddRejected && !(await services.records.get(bulkC.id)).projectIds.includes(bulkProject.id) &&
      (await services.projects.get(bulkProject.id)).version === 2);

    let duplicateBulkIdRejected = false;
    try {
      await services.projects.addRecords(bulkProject.id, [bulkC.id, bulkC.id]);
    } catch (error) { duplicateBulkIdRejected = /duplicates/.test(error.message); }
    check("bulk membership rejects duplicate record ids", duplicateBulkIdRejected);

    const bulkRemoved = await services.projects.removeRecords(bulkProject.id, [bulkA.id, bulkB.id], {
      expectedProjectVersion: 2,
      expectedRecordVersions: { [bulkA.id]: 2, [bulkB.id]: 2 },
      source: "BROWSER_TEST"
    });
    check("bulk remove updates every record and increments the project version once",
      bulkRemoved.project.version === 3 && bulkRemoved.records.every((item) => !item.projectIds.includes(bulkProject.id)));

    let bulkRemoveRejected = false;
    try {
      await services.projects.removeRecords(bulkProject.id, [bulkA.id, bulkC.id], {
        expectedProjectVersion: 3,
        expectedRecordVersions: { [bulkA.id]: 3, [bulkC.id]: 1 },
        source: "BROWSER_TEST"
      });
    } catch { bulkRemoveRejected = true; }
    check("bulk remove failure does not partially remove valid memberships",
      bulkRemoveRejected && (await services.projects.get(bulkProject.id)).version === 3);

    const bulkProjectHistory = await services.history.forTarget(bulkProject.id);
    check("bulk membership writes one project HISTORY event per batch",
      bulkProjectHistory.some((item) => item.action === "PROJECT_RECORDS_ADDED") &&
      bulkProjectHistory.some((item) => item.action === "PROJECT_RECORDS_REMOVED"));

    const raceProject = await services.projects.create({ name: "Concurrent membership project" }, { source: "BROWSER_TEST" });
    const raceA = await services.records.create({ type: "note", title: "Race A" }, { source: "BROWSER_TEST" });
    const raceB = await services.records.create({ type: "note", title: "Race B" }, { source: "BROWSER_TEST" });
    const raceC = await services.records.create({ type: "note", title: "Race C" }, { source: "BROWSER_TEST" });
    const raceResults = await Promise.allSettled([
      services.projects.addRecords(raceProject.id, [raceA.id, raceB.id], {
        expectedProjectVersion: 1,
        expectedRecordVersions: { [raceA.id]: 1, [raceB.id]: 1 },
        source: "BROWSER_TEST"
      }),
      services.projects.addRecord(raceProject.id, raceC.id, {
        expectedProjectVersion: 1, expectedRecordVersion: 1, source: "BROWSER_TEST"
      })
    ]);
    const raceSuccesses = raceResults.filter((item) => item.status === "fulfilled").length;
    const raceProjectAfter = await services.projects.get(raceProject.id);
    const raceMemberships = await Promise.all([
      services.records.get(raceA.id), services.records.get(raceB.id), services.records.get(raceC.id)
    ]);
    check("concurrent single and bulk membership writes cannot both commit against one project version",
      raceSuccesses === 1 && raceProjectAfter.version === 2 &&
      raceMemberships.filter((item) => item.projectIds.includes(raceProject.id)).length ===
        (raceResults[0].status === "fulfilled" ? 2 : 1));

    const lifecycleParent = await services.projects.create({ name: "Lifecycle parent" }, { source: "BROWSER_TEST" });
    const lifecycleChild = await services.projects.create({ name: "Lifecycle child", parentId: lifecycleParent.id }, { source: "BROWSER_TEST" });
    const lifecycleGrandchild = await services.projects.create({ name: "Lifecycle grandchild", parentId: lifecycleChild.id }, { source: "BROWSER_TEST" });
    const lifecycleRecord = await services.records.create({ type: "note", title: "Record shared across projects" }, { source: "BROWSER_TEST" });
    const otherLifecycleProject = await services.projects.create({ name: "Other lifecycle project" }, { source: "BROWSER_TEST" });
    await services.projects.addRecord(lifecycleParent.id, lifecycleRecord.id, {
      expectedProjectVersion: 1, expectedRecordVersion: 1, source: "BROWSER_TEST"
    });
    await services.projects.addRecord(otherLifecycleProject.id, lifecycleRecord.id, {
      expectedProjectVersion: 1, expectedRecordVersion: 2, source: "BROWSER_TEST"
    });
    const archivedLifecycleParent = await services.projects.archive(lifecycleParent.id, {
      expectedVersion: 2, source: "BROWSER_TEST"
    });
    const afterArchiveRecord = await services.records.get(lifecycleRecord.id);
    const afterArchiveChild = await services.projects.get(lifecycleChild.id);
    check("archiving a project preserves member records and child project lifecycle",
      archivedLifecycleParent.lifecycleState === "ARCHIVED" &&
      afterArchiveRecord.lifecycleState === "ACTIVE" &&
      afterArchiveRecord.projectIds.includes(lifecycleParent.id) &&
      afterArchiveRecord.projectIds.includes(otherLifecycleProject.id) &&
      afterArchiveChild.lifecycleState === "ACTIVE" &&
      afterArchiveChild.parentId === lifecycleParent.id);
    const activeLifecycleParent = await services.projects.restore(lifecycleParent.id, {
      expectedVersion: 3, source: "BROWSER_TEST"
    });
    const trashedLifecycleParent = await services.projects.trash(lifecycleParent.id, {
      expectedVersion: 4, source: "BROWSER_TEST"
    });
    const trashedDetail = await services.projectQueries.getDetail(lifecycleParent.id);
    check("trashing a project preserves its recoverable hierarchy and memberships",
      activeLifecycleParent.lifecycleState === "ACTIVE" &&
      trashedLifecycleParent.lifecycleState === "TRASHED" &&
      trashedDetail.childProjects.some((item) => item.id === lifecycleChild.id) &&
      trashedDetail.records.some((item) => item.id === lifecycleRecord.id));
    const restoredLifecycleParent = await services.projects.restore(lifecycleParent.id, {
      expectedVersion: 5, source: "BROWSER_TEST"
    });
    const restoredDetail = await services.projectQueries.getDetail(lifecycleParent.id);
    check("restoring a project makes its existing hierarchy and record memberships available again",
      restoredLifecycleParent.lifecycleState === "ACTIVE" &&
      restoredDetail.childProjects.some((item) => item.id === lifecycleChild.id) &&
      restoredDetail.records.some((item) => item.id === lifecycleRecord.id) &&
      (await services.projects.get(lifecycleGrandchild.id)).parentId === lifecycleChild.id);

    const independentProject = await services.projects.create({ name: "Independent lifecycle project" }, { source: "BROWSER_TEST" });
    const sharedActiveProject = await services.projects.create({ name: "Shared active project" }, { source: "BROWSER_TEST" });
    const independentRecord = await services.records.create({ type: "task", title: "Independent lifecycle record", status: "IN_PROGRESS" }, { source: "BROWSER_TEST" });
    await services.projects.addRecord(independentProject.id, independentRecord.id, {
      expectedProjectVersion: 1, expectedRecordVersion: 1, source: "BROWSER_TEST"
    });
    await services.projects.addRecord(sharedActiveProject.id, independentRecord.id, {
      expectedProjectVersion: 1, expectedRecordVersion: 2, source: "BROWSER_TEST"
    });
    const trashedIndependentProject = await services.projects.trash(independentProject.id, {
      expectedVersion: 2, source: "BROWSER_TEST"
    });
    const projectVersionBeforeRecordLifecycle = trashedIndependentProject.version;
    const trashedIndependentRecord = await services.records.trash(independentRecord.id, {
      expectedVersion: 3, source: "BROWSER_TEST"
    });
    const progressWhileRecordTrashed = await services.projectProgress.getProgress(sharedActiveProject.id);
    const trashedProjectRecordQuery = await services.projectQueries.getRecords(independentProject.id);
    const trashedRecordQuery = await services.projectQueries.getRecords(independentProject.id, { lifecycleState: "TRASHED" });
    check("record trash preserves project memberships while active project queries hide it",
      trashedIndependentProject.lifecycleState === "TRASHED" &&
      trashedIndependentRecord.lifecycleState === "TRASHED" &&
      trashedIndependentRecord.projectIds.includes(independentProject.id) &&
      trashedIndependentRecord.projectIds.includes(sharedActiveProject.id) &&
      trashedProjectRecordQuery.length === 0 && trashedRecordQuery.some((item) => item.id === independentRecord.id) &&
      progressWhileRecordTrashed.value === null && progressWhileRecordTrashed.trackedCount === 0);
    const restoredIndependentRecord = await services.records.restore(independentRecord.id, {
      expectedVersion: 4, source: "BROWSER_TEST"
    });
    const activeProjectRecordsAfterRecordRestore = await services.projectQueries.getRecords(sharedActiveProject.id);
    const trashedProjectRecordsAfterRecordRestore = await services.projectQueries.getRecords(independentProject.id);
    const independentProjectDetail = await services.projectQueries.getDetail(independentProject.id);
    const progressAfterRecordRestore = await services.projectProgress.getProgress(sharedActiveProject.id);
    check("record can be restored while one linked project remains trashed",
      restoredIndependentRecord.lifecycleState === "ACTIVE" &&
      restoredIndependentRecord.projectIds.includes(independentProject.id) &&
      restoredIndependentRecord.projectIds.includes(sharedActiveProject.id) &&
      activeProjectRecordsAfterRecordRestore.some((item) => item.id === independentRecord.id) &&
      trashedProjectRecordsAfterRecordRestore.some((item) => item.id === independentRecord.id) &&
      independentProjectDetail.recordCounts.ACTIVE === 1 &&
      progressAfterRecordRestore.value === 0 && progressAfterRecordRestore.trackedCount === 1 &&
      (await services.projects.get(independentProject.id)).version === projectVersionBeforeRecordLifecycle);
    const restoredIndependentProject = await services.projects.restore(independentProject.id, {
      expectedVersion: 3, source: "BROWSER_TEST"
    });
    check("restoring the project later reuses the unchanged record membership",
      restoredIndependentProject.lifecycleState === "ACTIVE" &&
      (await services.projectQueries.getRecords(independentProject.id)).some((item) => item.id === independentRecord.id));

    const archivedIndependentRecord = await services.records.archive(independentRecord.id, {
      expectedVersion: 5, source: "BROWSER_TEST"
    });
    const recordArchivedProjectView = await services.projectQueries.getRecords(independentProject.id);
    const recordArchivedCounts = await services.projectQueries.getDetail(independentProject.id);
    const restoredArchivedRecord = await services.records.restore(independentRecord.id, {
      expectedVersion: 6, source: "BROWSER_TEST"
    });
    const independentRecordHistory = await services.history.forTarget(independentRecord.id);
    check("record archive and restore preserve memberships and leave project versions unchanged",
      archivedIndependentRecord.lifecycleState === "ARCHIVED" &&
      recordArchivedProjectView.length === 0 &&
      recordArchivedCounts.recordCounts.ARCHIVED === 1 &&
      restoredArchivedRecord.lifecycleState === "ACTIVE" &&
      restoredArchivedRecord.projectIds.includes(independentProject.id) &&
      restoredArchivedRecord.projectIds.includes(sharedActiveProject.id) &&
      (await services.projects.get(independentProject.id)).version === 4 &&
      independentRecordHistory.some((item) => item.action === "RECORD_ARCHIVED") &&
      independentRecordHistory.some((item) => item.action === "RECORD_RESTORED"));

    const restoreParent = await services.projects.create({ name: "Restore dependency parent" }, { source: "BROWSER_TEST" });
    const restoreChild = await services.projects.create({ name: "Restore dependency child", parentId: restoreParent.id }, { source: "BROWSER_TEST" });
    await services.projects.trash(restoreParent.id, { expectedVersion: 1, source: "BROWSER_TEST" });
    await services.projects.trash(restoreChild.id, { expectedVersion: 1, source: "BROWSER_TEST" });
    let childRestoreBlocked = false;
    try {
      await services.projects.restore(restoreChild.id, { expectedVersion: 2, source: "BROWSER_TEST" });
    } catch (error) { childRestoreBlocked = /trashed/.test(error.message); }
    check("a child project cannot be restored beneath a trashed parent",
      childRestoreBlocked && (await services.projects.get(restoreChild.id)).lifecycleState === "TRASHED" &&
      (await services.projects.get(restoreChild.id)).version === 2);
    const restoredDependencyParent = await services.projects.restore(restoreParent.id, {
      expectedVersion: 2, source: "BROWSER_TEST"
    });
    const restoredDependencyChild = await services.projects.restore(restoreChild.id, {
      expectedVersion: 2, source: "BROWSER_TEST"
    });
    check("restoring the parent first allows the child to be restored without changing its hierarchy",
      restoredDependencyParent.lifecycleState === "ACTIVE" &&
      restoredDependencyChild.lifecycleState === "ACTIVE" &&
      restoredDependencyChild.parentId === restoreParent.id);

    const progressParent = await services.projects.create({ name: "Progress parent" }, { source: "BROWSER_TEST" });
    const progressChild = await services.projects.create({ name: "Progress child", parentId: progressParent.id }, { source: "BROWSER_TEST" });
    const doneRecord = await services.records.create({ type: "task", title: "Completed task", status: "COMPLETED" }, { source: "BROWSER_TEST" });
    const activeRecord = await services.records.create({ type: "task", title: "In progress task", status: "IN_PROGRESS" }, { source: "BROWSER_TEST" });
    await services.projects.addRecord(progressChild.id, doneRecord.id, { expectedProjectVersion: 1, expectedRecordVersion: 1, source: "BROWSER_TEST" });
    await services.projects.addRecord(progressChild.id, activeRecord.id, { expectedProjectVersion: 2, expectedRecordVersion: 1, source: "BROWSER_TEST" });
    const childProgress = await services.projectProgress.getProgress(progressChild.id);
    check("automatic progress averages completed and incomplete records", childProgress.value === 50 && childProgress.trackedCount === 2);
    const parentProgress = await services.projectProgress.getProgress(progressParent.id);
    check("child project progress contributes to parent progress", parentProgress.value === 50 && parentProgress.components[0].kind === "PROJECT");

    const manualParent = await services.projects.update(progressParent.id, {
      progressMode: "MANUAL", manualProgress: 25
    }, { expectedVersion: 1, source: "BROWSER_TEST" });
    const manualProgress = await services.projectProgress.getProgress(progressParent.id);
    check("manual progress takes precedence while calculated progress remains available", manualParent.manualProgress === 25 &&
      manualProgress.value === 25 && manualProgress.computedValue === 50);

    const queriedRecords = await services.projectQueries.getRecords(progressChild.id);
    check("project query returns only active member records", queriedRecords.length === 2 &&
      queriedRecords.every((item) => item.projectIds.includes(progressChild.id)));
    const projectDetail = await services.projectQueries.getDetail(progressChild.id);
    check("project detail bundles project, parent, records, counts, and progress", projectDetail.project.id === progressChild.id &&
      projectDetail.parentProject.id === progressParent.id && projectDetail.records.length === 2 &&
      projectDetail.recordCounts.ACTIVE === 2 && projectDetail.progress.value === 50);

    const untrackedProject = await services.projects.create({ name: "Untracked project" }, { source: "BROWSER_TEST" });
    const untrackedRecord = await services.records.create({ type: "note", title: "Unclassified status", status: "CUSTOM_STATUS" }, { source: "BROWSER_TEST" });
    await services.projects.addRecord(untrackedProject.id, untrackedRecord.id, { expectedProjectVersion: 1, expectedRecordVersion: 1, source: "BROWSER_TEST" });
    const untrackedProgress = await services.projectProgress.getProgress(untrackedProject.id);
    check("unknown record statuses are excluded instead of counted as zero", untrackedProgress.value === null &&
      untrackedProgress.trackedCount === 0 && untrackedProgress.ignoredRecords.length === 1);

    const sourceParent = await services.projects.create({ name: "Move source" }, { source: "BROWSER_TEST" });
    const destinationParent = await services.projects.create({ name: "Move destination" }, { source: "BROWSER_TEST" });
    const movableChild = await services.projects.create({ name: "Movable child", parentId: sourceParent.id }, { source: "BROWSER_TEST" });
    const movedChild = await services.projects.moveProject(movableChild.id, destinationParent.id, {
      expectedVersion: 1, source: "BROWSER_TEST"
    });
    check("child project can be moved to another parent", movedChild.parentId === destinationParent.id && movedChild.version === 2);
    const destinationChildren = await services.projectQueries.getChildren(destinationParent.id);
    check("child project query reflects the new parent", destinationChildren.some((item) => item.id === movableChild.id));
    const detachedChild = await services.projects.moveProject(movableChild.id, null, {
      expectedVersion: 2, source: "BROWSER_TEST"
    });
    check("child project can be detached to the root", detachedChild.parentId === null && detachedChild.version === 3);
    let moveCycleRejected = false;
    try {
      await services.projects.moveProject(destinationParent.id, movableChild.id, {
        expectedVersion: 1, source: "BROWSER_TEST"
      });
    } catch (error) { moveCycleRejected = /cycle/.test(error.message); }
    check("moving a project cannot create a hierarchy cycle", moveCycleRejected);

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
