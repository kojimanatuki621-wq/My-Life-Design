export class DataIntegrityService {
  constructor({ databaseManager } = {}) {
    if (!databaseManager?.database || typeof databaseManager.database.transaction !== "function") {
      throw new TypeError("A DatabaseManager instance is required.");
    }
    this.database = databaseManager.database;
  }

  createRepairPlan(report) {
    if (!report || report.readOnly !== true || !Array.isArray(report.findings)) {
      throw new TypeError("A valid read-only integrity report is required.");
    }
    const operations = report.findings.map((finding, index) => {
      const safeCandidate = finding.code === "DUPLICATE_RECORD_TAG";
      const actionByCode = {
        DUPLICATE_RECORD_TAG: "Deduplicate tags while preserving their first-seen order.",
        DUPLICATE_PROJECT_MEMBERSHIP: "Review membership and reconcile through ProjectService.",
        MISSING_PROJECT_REFERENCE: "Review the orphaned membership; do not silently discard it.",
        INVALID_PROJECT_MEMBERSHIPS: "Inspect the malformed field before changing it.",
        MISSING_PROJECT_PARENT: "Choose a valid parent or explicitly move the project to the root.",
        PROJECT_SELF_PARENT: "Move the project to the root or choose a different valid parent.",
        PROJECT_HIERARCHY_CYCLE: "Review the full affected hierarchy before changing parent links.",
        MISSING_RELATION_SOURCE: "Review and explicitly unlink the invalid relation.",
        MISSING_RELATION_TARGET: "Review and explicitly unlink the invalid relation.",
        RELATION_SELF_LINK: "Review and explicitly unlink the self-referencing relation.",
        DUPLICATE_RELATION: "Compare both relations and explicitly choose which one to retain.",
        MISSING_ATTACHMENT_RECORD: "Review the attachment and explicitly remove the missing record reference."
      };
      return {
        operationId: `repair-${index + 1}`,
        findingCode: finding.code,
        entityType: finding.entityType,
        entityId: finding.entityId,
        classification: safeCandidate ? "SAFE_CANDIDATE" : "REVIEW_REQUIRED",
        proposedAction: actionByCode[finding.code] ?? "Investigate manually; no automatic change is proposed.",
        requiresConfirmation: true,
        executable: false
      };
    });
    return Object.freeze({
      generatedAt: new Date().toISOString(),
      sourceReportAt: report.inspectedAt ?? null,
      readOnly: true,
      executed: false,
      summary: {
        total: operations.length,
        safeCandidates: operations.filter((item) => item.classification === "SAFE_CANDIDATE").length,
        reviewRequired: operations.filter((item) => item.classification === "REVIEW_REQUIRED").length
      },
      operations
    });
  }

  async inspect() {
    const stores = ["records", "projects", "relations", "attachments"];
    const snapshot = await this.database.transaction(stores, "readonly", (tx) =>
      Promise.all(stores.map((name) => requestResult(tx.objectStore(name).getAll())))
    );
    const [records, projects, relations, attachments] = snapshot;
    const recordById = new Map(records.map((item) => [item.id, item]));
    const projectById = new Map(projects.map((item) => [item.id, item]));
    const findings = [];
    const add = (code, entityType, entityId, message, severity = "ERROR") =>
      findings.push({ code, entityType, entityId, message, severity, repairable: false });

    for (const record of records) {
      if (Array.isArray(record.projectIds)) {
        const seen = new Set();
        for (const projectId of record.projectIds) {
          if (seen.has(projectId)) add("DUPLICATE_PROJECT_MEMBERSHIP", "RECORD", record.id, `Project membership is duplicated: ${projectId}`);
          seen.add(projectId);
          if (!projectById.has(projectId)) add("MISSING_PROJECT_REFERENCE", "RECORD", record.id, `Referenced project does not exist: ${projectId}`);
        }
      } else if (record.projectIds !== undefined) {
        add("INVALID_PROJECT_MEMBERSHIPS", "RECORD", record.id, "projectIds must be an array.");
      }
      if (Array.isArray(record.tags) && new Set(record.tags).size !== record.tags.length) {
        add("DUPLICATE_RECORD_TAG", "RECORD", record.id, "Record contains duplicate tags.", "WARNING");
      }
    }

    for (const project of projects) {
      if (project.parentId != null) {
        if (project.parentId === project.id) add("PROJECT_SELF_PARENT", "PROJECT", project.id, "Project cannot be its own parent.");
        else if (!projectById.has(project.parentId)) add("MISSING_PROJECT_PARENT", "PROJECT", project.id, `Parent project does not exist: ${project.parentId}`);
      }
    }

    const completed = new Set();
    for (const project of projects) {
      const path = new Set();
      let current = project;
      while (current?.parentId && projectById.has(current.parentId)) {
        if (path.has(current.id)) {
          add("PROJECT_HIERARCHY_CYCLE", "PROJECT", project.id, "Project hierarchy contains a cycle.");
          break;
        }
        if (completed.has(current.id)) break;
        path.add(current.id);
        current = projectById.get(current.parentId);
      }
      for (const id of path) completed.add(id);
    }

    const relationKeys = new Set();
    for (const relation of relations) {
      if (!recordById.has(relation.sourceId)) add("MISSING_RELATION_SOURCE", "RELATION", relation.id, `Source record does not exist: ${relation.sourceId}`);
      if (!recordById.has(relation.targetId)) add("MISSING_RELATION_TARGET", "RELATION", relation.id, `Target record does not exist: ${relation.targetId}`);
      if (relation.sourceId === relation.targetId) add("RELATION_SELF_LINK", "RELATION", relation.id, "Relation points to itself.");
      const key = JSON.stringify([relation.sourceId, relation.targetId, relation.type]);
      if (relationKeys.has(key)) add("DUPLICATE_RELATION", "RELATION", relation.id, "Equivalent relation already exists.");
      relationKeys.add(key);
    }

    for (const attachment of attachments) {
      if (!Array.isArray(attachment.recordIds)) continue;
      for (const recordId of attachment.recordIds) {
        if (!recordById.has(recordId)) add("MISSING_ATTACHMENT_RECORD", "ATTACHMENT", attachment.id, `Attached record does not exist: ${recordId}`);
      }
    }

    const counts = findings.reduce((result, finding) => {
      result[finding.severity] = (result[finding.severity] ?? 0) + 1;
      return result;
    }, {});
    return Object.freeze({
      inspectedAt: new Date().toISOString(),
      readOnly: true,
      inspected: { records: records.length, projects: projects.length, relations: relations.length, attachments: attachments.length },
      summary: { total: findings.length, errors: counts.ERROR ?? 0, warnings: counts.WARNING ?? 0 },
      findings
    });
  }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? []);
    request.onerror = () => reject(request.error ?? new Error("Unable to inspect database store."));
  });
}
