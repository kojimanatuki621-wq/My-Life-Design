# Relation System

## Purpose

Relations connect canonical records without copying or owning the records themselves. Removing a relation never deletes either endpoint.

## Model

Each relation stores an ID, source and target record IDs, type, optional explanatory reason, strength (0–1), created/updated timestamps, and version. The relation store is the sole source of truth; records do not duplicate relation ID arrays.

Supported relation types:

- `PURPOSE_MEANS`
- `PARENT_CHILD`
- `CAUSE_RESULT`
- `REFERENCE`
- `DEVELOPMENT`
- `ASSOCIATION`

## Service rules

- Both endpoint records must exist and must not be the same record.
- Exact duplicate source/target/type relations are rejected.
- Create, update, and unlink are transactionally paired with HISTORY entries.
- Unlink removes only the relation. Endpoint records remain unchanged.
- Updates support optimistic version checks.
- Related records are queried in both directions through the relation repository.

## Current scope

The service and validator are implemented as the first relation foundation. Visual network views, relation suggestions, multi-select linking, traversal search, and broader integrity repair remain future work.
