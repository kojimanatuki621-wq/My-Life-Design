# Data Integrity Inspection

`CoreServices.integrity.inspect()` performs a read-only consistency inspection across the records, projects, relations, and attachments stores.

## Guarantees
- Reads all four stores in one readonly IndexedDB transaction, so the report is based on one consistent database snapshot.
- Does not write, repair, archive, delete, or otherwise mutate data.
- Returns inspection counts, a summary, and structured findings.
- Every finding is marked `repairable: false`; automatic repair is intentionally not part of this first version.

## Checks
- RECORD project membership: missing project references, duplicate project IDs, malformed membership arrays.
- PROJECT hierarchy: missing parents, self-parenting, and cycles.
- RELATION references: missing source/target records, self-links, and duplicate source/target/type combinations.
- ATTACHMENT references: missing records listed in `recordIds`.
- Duplicate RECORD tags are reported as warnings.

## Deliberate exclusions
HISTORY references are not checked against current entity existence. History is an append-only audit trail and can legitimately refer to entities that were later removed. Lifecycle differences between RECORD and PROJECT are also not treated as errors because their lifecycles are intentionally independent.

## Usage
```js
const report = await services.integrity.inspect();
```

The report is diagnostic only. A future repair workflow must classify each issue, preserve auditability, and require confirmation whenever a repair is not provably safe.
