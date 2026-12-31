# History System

## Purpose

HISTORY is the append-only audit trail for changes made to canonical records and their relationships. It is separate from ordinary record content and is read through a dedicated service.

## Entry shape

Each event contains an ID, target ID and type, action, timestamp, before/after snapshots, changed field names, source, and optional reason. The same store can describe events for records, relations, projects, and future data types.

## Current service

- Read one event or list events for a target.
- Filter the global timeline by target type, action, source, and date range.
- Sort newest first and paginate with offset/limit.
- Validate entries when read.
- Return deep-frozen snapshots so callers cannot accidentally mutate audit data in memory.
- No update or delete methods are exposed by HistoryService.

## Write policy

RecordService and RelationService write their HISTORY entries in the same IndexedDB transaction as the corresponding data change. A failed write therefore aborts both operations together. Direct database access remains an internal implementation boundary; a later hardening pass will restrict generic repository writes to the history store.

## Not yet implemented

Undo/restore workflows, diff visualization, grouped display of rapid edits, retention compression, and permanent-delete audit workflows.
