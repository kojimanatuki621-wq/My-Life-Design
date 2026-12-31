(function (root) {
  'use strict';

  const DATA_ARRAYS = [
    'goals', 'milestones', 'plans', 'habits', 'habitRecords', 'tasks',
    'journals', 'reviews', 'selfAnalysis', 'growthRecords', 'collection',
    'activityHistory', 'editHistory', 'goalHistory', 'trash'
  ];

  function validateBackup(payload, expectedVersion) {
    const errors = [];
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { valid: false, errors: ['バックアップ全体がオブジェクトではありません。'] };
    }
    if (payload.app !== 'MY LIFE DESIGN') errors.push('アプリ識別子が一致しません。');
    if (!Number.isInteger(expectedVersion) || payload.schemaVersion !== expectedVersion) {
      errors.push('バックアップのバージョンが一致しません。');
    }
    if (!payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
      errors.push('アプリデータがありません。');
    } else {
      if (!Number.isInteger(payload.data.schemaVersion) || payload.data.schemaVersion !== expectedVersion) {
        errors.push('アプリデータ内部のバージョンが一致しません。');
      }
      for (const key of DATA_ARRAYS) {
        if (!Array.isArray(payload.data[key])) errors.push('データ領域 ' + key + ' が配列ではありません。');
      }
      if (!payload.data.profile || typeof payload.data.profile !== 'object' || Array.isArray(payload.data.profile)) {
        errors.push('プロフィール領域が不正です。');
      }
      if (!payload.data.settings || typeof payload.data.settings !== 'object' || Array.isArray(payload.data.settings)) {
        errors.push('設定領域が不正です。');
      }
      if (!payload.data.philosophy || typeof payload.data.philosophy !== 'object' || Array.isArray(payload.data.philosophy)) {
        errors.push('価値観領域が不正です。');
      }
      if (!payload.data.rewards || typeof payload.data.rewards !== 'object' || Array.isArray(payload.data.rewards)) {
        errors.push('ごほうび領域が不正です。');
      }
    }
    if (!Array.isArray(payload.media)) {
      errors.push('画像データ領域がありません。');
    } else {
      const ids = new Set();
      payload.media.forEach((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          errors.push('画像データ ' + index + ' が不正です。');
          return;
        }
        if (typeof item.id !== 'string' || !item.id.trim()) errors.push('画像データ ' + index + ' のIDがありません。');
        else if (ids.has(item.id)) errors.push('画像ID ' + item.id + ' が重複しています。');
        else ids.add(item.id);
        if (typeof item.type !== 'string') errors.push('画像データ ' + index + ' のMIMEタイプが不正です。');
        if (typeof item.base64 !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.base64)) {
          errors.push('画像データ ' + index + ' のBase64形式が不正です。');
        }
      });
    }
    return { valid: errors.length === 0, errors };
  }

  root.LegacyBackupValidator = Object.freeze({ validateBackup });
})(typeof window !== 'undefined' ? window : globalThis);
