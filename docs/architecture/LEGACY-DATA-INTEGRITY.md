# Legacy application data integrity inspection

The current UI stores its primary application snapshot under the legacy
`my-life-design-v1` localStorage key. Media blobs are stored separately in
IndexedDB database `mld-media-v1`. The newer Core database uses its own
IndexedDB schema and is not yet the active persistence layer for the UI.

To avoid reporting a clean but empty Core database, the Settings > Data
Management > Data Integrity screen currently uses
`LegacyDataIntegrityService.inspect(data)` against the live in-memory
application snapshot loaded from the legacy localStorage store.

## Scope

The inspector checks:
- Duplicate or missing entity IDs within each individual legacy collection, including the trash snapshot collection.
- Milestones referencing a missing goal.
- Plans referencing a missing goal or parent plan.
- Self-parenting, incompatible plan hierarchy periods, and plan hierarchy cycles.
- Multiple habit-day records for the same habit/date pair.
- Duplicate tags on collection items.

The report includes inspected collection counts, timestamp, severity
summary, findings, source collection paths, report-local finding identifiers,
and `readOnly: true`. Finding identifiers are only stable within one report;
they are not persistent record IDs. The inspector never writes to
localStorage, IndexedDB, or application state.

## Intentional exclusions

- Habit records are retained when a habit is deleted, so missing habit
  references in historical habit records are not treated as errors.
- Activity and edit history are audit-like records and are not required to
  resolve to a currently active entity.
- Trash entries intentionally contain snapshots of deleted entities. The inspector checks their own IDs and collection shape, but does not compare their copied content against active records.
- Goal history and other historical snapshots are not automatically treated as
  broken references.
- Media existence and binary integrity are not checked by this inspector.

## Repair preview boundary

The screen can generate an advisory preview for each finding. It classifies
the issue and describes a recommended manual action. These are not exact
before/after data diffs: the current legacy records do not yet have a verified,
centralized repair adapter.

Every preview operation is marked `REVIEW_REQUIRED`,
`requiresConfirmation: true`, and `executable: false`. The preview never
changes the current application snapshot. No repair button is provided.

A future repair workflow must first establish exact before/after values, validate
all affected references, preserve a recoverable backup, and require explicit
confirmation for each operation. Ambiguous duplicates must remain manual-review
items.

The newer Core `DataIntegrityService` remains available for the future
Core-backed persistence layer. It must not be connected to the current UI as
the sole source of truth until the application modules have migrated to that
storage layer.

## Tests

Run `npm test`. Unit tests cover duplicate IDs, missing references, plan
cycles, duplicate habit-day records, duplicate collection tags, intentional
historical habit records, and invalid input snapshots.

## Backup restore preflight

The restore flow now runs `LegacyBackupValidator.validateBackup` before it
creates a current-state backup or writes restored data. It checks the app and
schema identifiers, required data containers and collections, media payload
shape, unique media IDs, and Base64 syntax. Invalid files are rejected before
the restore flow begins.

This is a preflight validation boundary, not a transactional restore. The
existing restore path still writes the application snapshot and media in
separate storage operations. A later improvement must make media replacement
atomic within IndexedDB, stage the localStorage replacement until media writes
succeed, and provide recovery if a cross-store operation fails. The current
preflight does not guarantee semantic correctness of every record or verify
that decoded media bytes are valid images.

The restore coordinator now captures the prior localStorage snapshot and media
records in memory, requires the current-state export to complete, writes the
new application snapshot, and replaces the media object store in one IndexedDB
readwrite transaction (clear + put). If either write path reports an error, it
attempts to restore both prior snapshots and reports explicitly if rollback
also fails. The current media store is not modified by a sequence of individual
transactions anymore.

This improves failure handling but is not a true atomic commit across
localStorage and IndexedDB. A browser/process crash between the two storage
commits can still leave them temporarily out of sync; a durable cross-store
recovery journal is a remaining hardening task. The in-memory rollback also
cannot recover from abrupt process termination.

## Durable restore recovery journal

The legacy media IndexedDB database is upgraded to version 2 and gains a
`restoreJournal` object store. Before changing either persistence area, the
restore coordinator stores a durable `PREPARED` journal containing the
previous and intended localStorage snapshots plus previous and intended media
records. It then writes the new localStorage snapshot and commits the media
replacement together with a `MEDIA_COMMITTED` journal state in one IndexedDB
transaction.

At application startup, recovery runs immediately after opening IndexedDB and
before loading the primary localStorage snapshot:
- `PREPARED`: restore the previous data and media, then clear the journal.
- `MEDIA_COMMITTED`: ensure the intended data snapshot is present, then clear
  the journal.

The journal remains in place if recovery fails, allowing a later startup to
retry. Invalid journal states stop automatic recovery rather than guessing.
Because the journal temporarily contains both old and new media records, the
restore may require substantial additional IndexedDB quota. If the journal
cannot be persisted, restore is aborted before the application snapshot is
changed. This substantially improves crash recovery, but abrupt device loss,
browser storage eviction, or unavailable/corrupted IndexedDB can still prevent
automatic recovery; users should retain exported backup files independently.
