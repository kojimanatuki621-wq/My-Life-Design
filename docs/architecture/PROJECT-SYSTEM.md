# Project System

## Purpose
Projects are first-class containers for organizing work across multiple canonical records. A project is stored separately from records; record membership remains represented by each record's `projectIds` field.

## Project model
- Identity and metadata: `id`, `name`, `description`, `tags`, optional `color`, `favorite`.
- Hierarchy: nullable `parentId`; a project may have one parent.
- Workflow status: `NOT_STARTED`, `IN_PROGRESS`, `ON_HOLD`, `COMPLETED`, `CANCELLED`.
- Progress: `AUTO` or `MANUAL`; manual progress is 0–100, while automatic progress stores no manual override.
- Lifecycle: `ACTIVE`, `ARCHIVED`, `TRASHED`, independent of workflow status.
- Optimistic concurrency: monotonically increasing `version`.

## Service guarantees
- Create, update, archive, trash, and restore are paired with immutable HISTORY entries in the same IndexedDB transaction.
- Parent projects must exist and cannot be trashed.
- Self-parenting and hierarchy cycles are rejected.
- Updates support expected-version checks.
- Archive/trash are lifecycle states, not workflow statuses; permanent deletion is intentionally not part of this service.
- Project lifecycle changes affect only the target project. They do not cascade to child projects or member records.
- Record memberships remain in `record.projectIds` while a project is archived or trashed. Restoring the project makes those existing relationships available again; it does not recreate or modify records.
- Child projects retain their `parentId` when a parent is archived or trashed. The hierarchy remains recoverable, and the parent can be restored without rebuilding the tree.
- Restoring a nested project verifies its entire ancestor chain. Restoration is rejected while any ancestor is trashed; restore the ancestor first. Archived ancestors are allowed, matching the existing hierarchy rules for project creation and movement.
- Because records can belong to multiple projects, changing a project's lifecycle must never change the lifecycle of its member records. Record archive/trash/restore remains an independent record-level operation.
- Record archive/trash/restore likewise changes only the record. Its `projectIds` memberships are preserved, and restoring a record does not require every linked project to be active.
- Membership visibility is filtered by the record's lifecycle state, independently of the project's lifecycle. Default project record queries show ACTIVE records; explicit lifecycle filters can inspect archived or trashed records. A record restored while a linked project remains trashed is still visible from any other active project it belongs to, and its relationship to the trashed project remains recoverable.
- Restoring the linked project later makes the preserved membership available through the normal active-project workflow. Neither side's lifecycle transition increments or rewrites the other side's version or HISTORY.

## Current scope
This is the foundational project model and service. Project membership and automatic progress calculation are implemented; project dashboards and UI remain subsequent stages.


## Record membership

Projects and records are connected through the canonical `record.projectIds` array. A record may belong to multiple projects; membership is not duplicated as separate record copies.

`ProjectService.addRecord(projectId, recordId, options)` and `removeRecord(projectId, recordId, options)` update the record and project versions and append both record-targeted and project-targeted HISTORY events in one IndexedDB transaction. Both operations support `expectedProjectVersion` and `expectedRecordVersion` to prevent stale writes.

Only active projects and active records can be newly assigned. Duplicate additions and removals of non-members are rejected. Removing a membership does not delete the record or affect its other project memberships.


## Progress calculation

`ProjectProgressService.getProgress(projectId, options)` returns both the displayed value and the calculated value. Default completed record statuses are `COMPLETED` and `DONE`; default incomplete statuses are `NOT_STARTED`, `IN_PROGRESS`, and `ON_HOLD`. Applications may supply their own explicit status lists. Unknown statuses are excluded and returned in `ignoredRecords`, rather than silently treated as incomplete.

The automatic value is the rounded arithmetic mean of trackable active member records and active child projects that have a calculable value. Each direct record and each child project contributes one equally weighted component. A parent therefore reflects child-project progress as one component; it does not flatten and double-count every descendant record.

Manual mode displays `manualProgress` while still returning `computedValue` for comparison. If there are no trackable components, the automatic value is `null` (not 0%). Progress is calculated on read and is not persisted as a potentially stale number.


## Read-only project queries

`CoreServices.projectQueries` exposes read-only project data queries:
- `getRecords(projectId, options)` returns records linked through `record.projectIds`. It defaults to ACTIVE records and supports lifecycle, type, sort, order, and limit filters.
- `getDetail(projectId, options)` bundles the project, its parent, active child projects, visible member records, lifecycle counts for all member records, and the current progress result.

The query service does not duplicate or mutate records. Archived and trashed records remain included in lifecycle counts, but are hidden from the default record list. Pass `lifecycleState: null` to `getRecords` to include every lifecycle state; `getDetail` uses `recordLifecycleState: null` for the equivalent behavior.


## Project hierarchy operations

`ProjectService.moveProject(projectId, newParentId, options)` provides an explicit operation for moving a project beneath another parent or detaching it to the root by passing `null`. It delegates to the validated versioned update path, so parent existence, trashed-parent checks, cycle prevention, optimistic concurrency, and immutable HISTORY recording remain consistent.

`CoreServices.projectQueries.getChildren(projectId, options)` returns direct child projects only. It supports lifecycle filtering (ACTIVE by default), name/createdAt/updatedAt sorting, order, and result limits. It does not flatten descendants.


Bulk operations are available through `ProjectService.addRecords(projectId, recordIds, options)` and `removeRecords(projectId, recordIds, options)`. Each call validates the complete batch before writing, then updates all records, the project version once, and append-only HISTORY entries in one readwrite transaction. A failed validation, missing record, lifecycle mismatch, or stale version aborts the entire batch; partial membership changes are not committed. Record IDs must be non-empty and unique. `expectedRecordVersions` is an optional object keyed by record ID, alongside the shared `expectedProjectVersion`. Each affected record receives its own membership HISTORY event, while the project receives one summary event for the batch. The methods return the updated project and the updated records.


IndexedDB serializes overlapping readwrite transactions that touch the same object stores. Membership operations read the current project and record versions inside that transaction, then validate expected versions before queuing writes. Consequently, competing single and bulk membership operations using the same expected project version cannot both commit: the later transaction observes the newer version and is rejected. Callers should pass expected versions from the UI's last read when they need explicit stale-edit detection; omitting an expected version allows a sequential update against the latest stored state.



## Membership integrity boundary

Project membership is managed exclusively through `ProjectService.addRecord(s)` and `removeRecord(s)`. A record must first be created without project memberships; `RecordService.create` rejects non-empty `projectIds`, and `RecordService.update` rejects attempts to change that field. This prevents generic record writes from creating dangling or unversioned membership references. The record validator also rejects duplicate project IDs. Membership changes therefore update the record and project versions and append their paired HISTORY entries through the same transactional path.
