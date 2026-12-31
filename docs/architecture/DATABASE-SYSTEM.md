# DATABASE SYSTEM

## Decisions
- IndexedDB is the primary structured-data store. The existing LocalStorage application remains untouched until a separately planned integration and migration.
- The database is local-first and does not synchronize devices.
- Feature modules access persistence through repositories, not by opening IndexedDB directly.
- All multi-store changes must use one IndexedDB transaction.
- Attachments are stored as binary data in IndexedDB initially; OPFS may be evaluated later without changing record references.
- Schema upgrades are handled through IndexedDB's version-change transaction. Upgrade callbacks must remain synchronous.

## Initial stores
records, projects, relations, history, tags, attachments, settings, notifications, templates, system.

## Safety
- No store is deleted by the initial schema.
- No old data is migrated or overwritten in this phase.
- Transactions reject on abort; callers must preserve the user's current input and show a recoverable error.
- A future migration must be backed up, validated, and tested before release.

## Current limitation
This phase provides the storage engine, schema, generic repository, transaction wrapper, and common-record validation. Domain-specific repositories, history recording, backup/restore, and app integration are later tasks.
