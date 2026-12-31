# Data Integrity Inspection and Repair Planning

`CoreServices.integrity.inspect()` performs a read-only consistency inspection across records, projects, relations, and attachments.

`CoreServices.integrity.createRepairPlan(report)` converts a valid inspection report into a preview-only repair plan. It never executes operations or writes to the database.

## Repair classifications
- `SAFE_CANDIDATE`: currently limited to duplicate RECORD tags. The proposed correction preserves first-seen order and does not discard distinct values.
- `REVIEW_REQUIRED`: membership reference problems, project hierarchy problems, invalid relations, and attachment references. These can affect relationships or user intent and must be reviewed.

## Safety rules
- Every proposed operation has `requiresConfirmation: true`. The preview itself is never executable.
- No repair is performed without an explicit list of confirmed operation IDs. Unconfirmed operations are skipped.
- The executor currently supports only duplicate RECORD-tag cleanup. It re-runs inspection, verifies the record version has not changed since the preview, and uses `RecordService.update()` with an expected version. This writes the normal HISTORY entry atomically.
- Version conflicts or stale previews stop the operation and require a fresh inspection and confirmation.
- All relationship, hierarchy, and attachment findings remain manual-review-only.
- Never delete RECORDs, PROJECTs, attachments, or HISTORY entries as a side effect of integrity repair.
- Lifecycle differences between RECORD and PROJECT are intentional and are not classified as errors.
- HISTORY is excluded from current-reference checks because it is an append-only audit trail.

## Usage
```js
const report = await services.integrity.inspect();
const preview = services.integrity.createRepairPlan(report);

// After reviewing the preview, pass only the operation IDs the user confirmed.
const result = await services.integrity.executeRepairPlan(preview, {
  confirmedOperationIds: ["repair-1"]
});
```
