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

This preflight does not guarantee semantic correctness of every record or verify
that decoded media bytes are valid images. Transaction sequencing and crash
recovery are described in the durable restore recovery journal section below.

The restore coordinator now captures the prior localStorage snapshot and media
records in memory, requires the current-state export to complete, writes the
new application snapshot, and replaces the media object store in one IndexedDB
readwrite transaction (clear + put). If either write path reports an error, it
attempts to restore both prior snapshots and reports explicitly if rollback
also fails. The current media store is not modified by a sequence of individual
transactions anymore.

The in-memory rollback is supplemented by the durable recovery journal described
below, which allows the next startup to complete or roll back an interrupted
restore. Browser storage eviction, corruption, or unavailable IndexedDB can
still prevent automatic recovery.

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

## Expanded media and trash inspection

The legacy inspector now optionally accepts the IndexedDB media records as a
second argument. The Settings > Data Integrity action reads the current media
store and passes those records to the inspector. It checks for malformed media
records (including missing/non-Blob/empty payloads and unsupported image MIME
types), duplicate media IDs, a missing profile-image reference, and stored
media not referenced by the current profile-image field.

Unreferenced media is reported as a warning only. The current legacy UI exposes
a profile image reference but does not establish that no other future or
historical feature can refer to media, so the inspector must not delete these
records automatically. The inspector does not yet decode image formats or
verify full binary signatures.

The inspector also checks known trash types against their corresponding active
collection. If the same record ID appears in both places, it reports a warning
for manual review; it does not assume which copy is authoritative. Unknown
trash types and historical snapshots remain untouched.

## Repair preview classification

The legacy repair preview now distinguishes SAFE_CANDIDATE from
REVIEW_REQUIRED, but every operation remains non-executable. The only
currently recognized safe candidate is an exact duplicate-tag cleanup on a
collection item whose ID resolves to exactly one item and whose tags are all
strings. Its preview shows the exact before/after tag arrays and the number of
removed duplicate entries, preserving first-seen order.

If the item ID is ambiguous, the tags are malformed, or any other finding is
involved, the operation remains REVIEW_REQUIRED. ID collisions, broken
references, plan hierarchy issues, media findings, and trash collisions never
receive automatic repair proposals. Preview generation is read-only and does
not mutate the supplied snapshot.

This is classification and diff preview only, not an execution workflow. A
future executor must re-inspect immediately before applying a confirmed change,
verify the target has not changed since preview, create and verify a recoverable
backup, and record an audit trail. No such executor is connected to the legacy
UI at this stage.
## Confirmed repair execution and crash recovery

The legacy UI now exposes an execution button only for the narrowly classified
exact duplicate-tag candidate. The user must open the preview and explicitly
confirm the exact before/after arrays. The executor re-reads the current
snapshot and rejects the operation if the target ID is no longer unique or
its current tag array differs from the preview.

Before writing the repaired snapshot, the executor stores a PREPARED journal
in localStorage under the dedicated integrity-repair journal key. It writes
the new snapshot and verifies it by reading it back. If writing or verification
fails, it attempts to restore and verify the previous snapshot. The journal is
cleared only after the write is verified, or after rollback is verified.

At startup, after the existing restore journal recovery and before the app
loads its primary snapshot, a pending integrity-repair journal is rolled back
to its previous snapshot. An invalid journal blocks normal loading rather than
guessing or overwriting data. This is a conservative rollback strategy; it
does not attempt to resume a partially completed repair.

Only exact duplicate string tags on a uniquely identified collection item
are executable. Every other finding remains manual review. This executor is
not a general-purpose repair engine and does not alter IDs, references, media,
trash, history, or other collections. Browser storage eviction or corruption
can still prevent recovery, so independent backup exports remain important.
## Repair audit history and guarded undo

The Settings > Data Integrity screen now keeps a separate repair history in
`my-life-design-v1.integrity-repair-history`; it does not mix repair metadata
into user-authored edit history. Each successful duplicate-tag repair records
a unique history ID, operation and finding codes, target collection item ID,
timestamp, exact before/after tag arrays, affected count, completion status,
and whether undo is still available.

The history is written as part of the same recoverable repair sequence:
- A PREPARED journal contains the previous and intended application snapshots
  and the previous and intended audit-history arrays.
- The application snapshot is written and read-back verified.
- The audit history is written and read-back verified.
- Only then is the journal cleared.
- If a write or verification fails, both the previous snapshot and previous
  history are restored and verified. If the browser closes mid-operation,
  startup recovery restores both previous states before normal app loading.

The UI offers an explicit undo action for completed duplicate-tag repairs.
Undo is allowed only if the target item ID still resolves uniquely and its
current tags exactly match the recorded post-repair array. It restores the
recorded before-array and marks the audit entry UNDONE; the same entry cannot
be undone twice. If the record has changed since repair, undo is refused and
the history remains unchanged. Undo itself uses the same journal, verification,
and rollback protections.

The history is stored in this browser's localStorage, not synced to an account
or server. It is not a substitute for an independently exported backup.
Clearing browser storage or losing the device can remove both the application
data and its local audit history. Only this narrowly defined duplicate-tag
repair currently has an undo path.