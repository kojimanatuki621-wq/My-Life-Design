import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = {};
await import("../../legacy-backup-validator.js");
const { validateBackup } = globalThis.window.LegacyBackupValidator;

function validPayload() {
  return {
    app: "MY LIFE DESIGN",
    schemaVersion: 2,
    exportedAt: "2026-12-31T00:00:00.000Z",
    data: {
      schemaVersion: 2,
      profile: {},
      settings: {},
      philosophy: {},
      rewards: {},
      goals: [], milestones: [], plans: [], habits: [], habitRecords: [],
      tasks: [], journals: [], reviews: [], selfAnalysis: [], growthRecords: [],
      collection: [], activityHistory: [], editHistory: [], goalHistory: [], trash: []
    },
    media: [{ id: "image-1", type: "image/png", base64: "aGVsbG8=" }]
  };
}

test("validates a complete backup envelope", () => {
  assert.deepEqual(validateBackup(validPayload(), 2), { valid: true, errors: [] });
});

test("rejects missing data collections and media payload", () => {
  const payload = validPayload();
  delete payload.data.tasks;
  delete payload.media;
  const result = validateBackup(payload, 2);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(x => x.includes("tasks")));
  assert.ok(result.errors.some(x => x.includes("画像データ領域")));
});

test("rejects mismatched versions and malformed media", () => {
  const payload = validPayload();
  payload.data.schemaVersion = 1;
  payload.media.push({ id: "image-1", type: "image/png", base64: "not base64!" });
  const result = validateBackup(payload, 2);
  assert.ok(result.errors.some(x => x.includes("バージョン")));
  assert.ok(result.errors.some(x => x.includes("重複")));
  assert.ok(result.errors.some(x => x.includes("Base64")));
});

test("rejects non-object backup input", () => {
  assert.equal(validateBackup(null, 2).valid, false);
});
