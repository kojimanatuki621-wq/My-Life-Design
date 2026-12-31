import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = {};
await import("../../legacy-backup-restore.js");
const { restore } = globalThis.window.LegacyBackupRestoreService;

function adapters(overrides = {}) {
  const state = { data: "old-data", media: ["old-image"], exported: false };
  return {
    state,
    options: {
      validate: () => ({ valid: true, errors: [] }),
      prepareData: value => ({ ...value, prepared: true }),
      readData: () => state.data,
      readMedia: async () => [...state.media],
      exportCurrent: async () => { state.exported = true; return true; },
      writeData: async value => { state.data = value; },
      replaceMedia: async value => { state.media = [...value]; },
      ...overrides
    }
  };
}

test("restores data and media after successful preflight and safety backup", async () => {
  const a = adapters();
  const result = await restore({ data: { title: "new" }, media: ["new-image"] }, a.options);
  assert.deepEqual(result, { restored: true, mediaCount: 1 });
  assert.deepEqual(a.state.data, { title: "new", prepared: true });
  assert.deepEqual(a.state.media, ["new-image"]);
  assert.equal(a.state.exported, true);
});

test("does not write anything if validation or safety backup fails", async () => {
  const invalid = adapters({ validate: () => ({ valid: false, errors: ["bad file"] }) });
  await assert.rejects(restore({ data: {}, media: [] }, invalid.options), /検証/);
  assert.equal(invalid.state.data, "old-data");

  const noBackup = adapters({ exportCurrent: async () => false });
  await assert.rejects(restore({ data: {}, media: [] }, noBackup.options), /バックアップ/);
  assert.equal(noBackup.state.data, "old-data");
});

test("rolls back the data snapshot if media replacement fails", async () => {
  let calls = 0;
  const a = adapters({
    replaceMedia: async value => {
      calls++;
      if (calls === 1) throw new Error("media write failed");
      a.state.media = [...value];
    }
  });
  await assert.rejects(restore({ data: { title: "new" }, media: ["new-image"] }, a.options), /変更前のデータへ戻しました/);
  assert.equal(a.state.data, "old-data");
  assert.deepEqual(a.state.media, ["old-image"]);
});

test("reports incomplete rollback rather than claiming recovery", async () => {
  const a = adapters({
    replaceMedia: async () => { throw new Error("media unavailable"); }
  });
  await assert.rejects(restore({ data: {}, media: [] }, a.options), /巻き戻しに失敗/);
});
