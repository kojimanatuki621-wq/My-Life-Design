(function (root) {
  'use strict';

  async function restore(payload, options) {
    const {
      validate, prepareData, readData, readMedia, exportCurrent,
      writeData, replaceMedia
    } = options || {};
    for (const name of ['validate','prepareData','readData','readMedia','exportCurrent','writeData','replaceMedia']) {
      if (typeof options?.[name] !== 'function') throw new TypeError(name + ' adapter is required');
    }
    const validation = validate(payload);
    if (!validation?.valid) throw new Error('バックアップ検証に失敗しました：' + (validation?.errors || []).join(' / '));
    const nextData = prepareData(payload.data);
    const previousData = readData();
    const previousMedia = await readMedia();
    if (await exportCurrent() !== true) throw new Error('復元前バックアップの作成に失敗したため、復元を中止しました。');

    let dataWriteAttempted = false;
    let mediaWriteAttempted = false;
    try {
      dataWriteAttempted = true;
      await writeData(nextData);
      mediaWriteAttempted = true;
      await replaceMedia(payload.media);
      return { restored: true, mediaCount: payload.media.length };
    } catch (error) {
      const rollbackErrors = [];
      if (dataWriteAttempted) {
        try { await writeData(previousData); } catch (rollbackError) { rollbackErrors.push('データの巻き戻しに失敗: ' + rollbackError.message); }
      }
      if (mediaWriteAttempted) {
        try { await replaceMedia(previousMedia); } catch (rollbackError) { rollbackErrors.push('画像の巻き戻しに失敗: ' + rollbackError.message); }
      }
      if (rollbackErrors.length) {
        throw new Error('復元に失敗しました。さらに ' + rollbackErrors.join(' / ') + '。ブラウザを閉じず、データ状態を確認してください。元のエラー: ' + error.message);
      }
      throw new Error('復元に失敗したため、変更前のデータへ戻しました: ' + error.message);
    }
  }

  root.LegacyBackupRestoreService = Object.freeze({ restore });
})(typeof window !== 'undefined' ? window : globalThis);
