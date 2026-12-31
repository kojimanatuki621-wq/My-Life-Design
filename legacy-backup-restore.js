(function (root) {
  'use strict';
  const JOURNAL_ID = 'active-restore';

  async function recover(options) {
    const journal = await options.readJournal();
    if (!journal) return { recovered: false, reason: 'no-journal' };
    if (journal.id !== JOURNAL_ID || !['PREPARED', 'MEDIA_COMMITTED'].includes(journal.phase)) {
      throw new Error('復元ジャーナルの形式が不正です。安全のため自動復旧を停止しました。');
    }
    if (journal.phase === 'PREPARED') {
      await options.writeData(journal.previousData);
      await options.replaceMedia(journal.previousMedia);
      await options.clearJournal();
      return { recovered: true, action: 'rolled-back' };
    }
    await options.writeData(journal.nextData);
    await options.clearJournal();
    return { recovered: true, action: 'completed' };
  }

  async function restore(payload, options) {
    const required = ['validate','prepareData','readData','readMedia','decodeMedia','exportCurrent',
      'writeData','replaceMedia','writeJournal','commitMediaAndJournal','clearJournal','readJournal'];
    for (const name of required) {
      if (typeof options?.[name] !== 'function') throw new TypeError(name + ' adapter is required');
    }
    const validation = options.validate(payload);
    if (!validation?.valid) throw new Error('バックアップ検証に失敗しました：' + (validation?.errors || []).join(' / '));
    const nextData = JSON.stringify(options.prepareData(payload.data));
    const previousData = options.readData();
    const previousMedia = await options.readMedia();
    const nextMedia = options.decodeMedia(payload.media);
    if (await options.exportCurrent() !== true) throw new Error('復元前バックアップの作成に失敗したため、復元を中止しました。');
    const journal = { id: JOURNAL_ID, phase: 'PREPARED', previousData, nextData, previousMedia, nextMedia };
    await options.writeJournal(journal);
    try {
      await options.writeData(nextData);
      await options.commitMediaAndJournal(nextMedia, { ...journal, phase: 'MEDIA_COMMITTED' });
      await options.clearJournal();
      return { restored: true, mediaCount: nextMedia.length };
    } catch (error) {
      try { await recover(options); }
      catch (recoveryError) {
        throw new Error('復元に失敗し、自動復旧も完了できませんでした。ブラウザのデータを消去せず、バックアップファイルを保持してください。復元エラー: ' + error.message + ' / 復旧エラー: ' + recoveryError.message);
      }
      throw new Error('復元に失敗したため、変更前のデータへ戻しました: ' + error.message);
    }
  }
  root.LegacyBackupRestoreService = Object.freeze({ restore, recover });
})(typeof window !== 'undefined' ? window : globalThis);
