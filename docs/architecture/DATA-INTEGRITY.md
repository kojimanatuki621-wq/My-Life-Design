# Data Integrity Inspection and Repair Planning

`CoreServices.integrity.inspect()` performs a read-only consistency inspection across records, projects, relations, and attachments.

`CoreServices.integrity.createRepairPlan(report)` converts a valid inspection report into a preview-only repair plan. It never executes operations or writes to the database.

## Repair classifications
- `SAFE_CANDIDATE`: currently limited to duplicate RECORD tags. The proposed correction preserves first-seen order and does not discard distinct values.
- `REVIEW_REQUIRED`: membership reference problems, project hierarchy problems, invalid relations, and attachment references. These can affect relationships or user intent and must be reviewed.

## Safety rules
- Every proposed operation has `requiresConfirmation: true` and `executable: false`.
- No automatic repair is performed in this release.
- A future executor must use the existing domain services, expected versions, and atomic HISTORY writes. It must re-check the finding against current data immediately before mutation.
- If the affected entity changed after inspection, the operation must stop and request a fresh inspection.
- Never delete RECORDs, PROJECTs, attachments, or HISTORY entries as a side effect of integrity repair.
- Lifecycle differences between RECORD and PROJECT are intentional and are not classified as errors.
- HISTORY is excluded from current-reference checks because it is an append-only audit trail.

## Usage
```js
const report = await services.integrity.inspect();
const preview = services.integrity.createRepairPlan(report);
```
