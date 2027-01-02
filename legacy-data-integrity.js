/* Read-only integrity inspection for the current legacy localStorage model. */
(() => {
  'use strict';

  const COLLECTIONS = [
    'goals', 'milestones', 'plans', 'habits', 'habitRecords', 'tasks',
    'journals', 'reviews', 'selfAnalysis', 'growthRecords', 'collection',
    'activityHistory', 'editHistory', 'goalHistory', 'trash'
  ];
  const NESTED_COLLECTIONS = [
    ['philosophy', 'values'], ['philosophy', 'valueHistory'], ['philosophy', 'conflicts'],
    ['rewards', 'catalog'], ['rewards', 'achievements'], ['rewards', 'events']
  ];

  const MEDIA_TYPES = Object.freeze(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
  const TRASH_COLLECTION = Object.freeze({
    goal: 'goals', milestone: 'milestones', plan: 'plans', habit: 'habits',
    task: 'tasks', journal: 'journals', review: 'reviews',
    selfAnalysis: 'selfAnalysis', growthRecord: 'growthRecords', collection: 'collection'
  });

  const ENTITY_COLLECTION = Object.freeze({
    MILESTONE: 'milestones', PLAN: 'plans', HABIT_RECORD: 'habitRecords',
    COLLECTION: 'collection'
  });

  const REPAIR_GUIDANCE = Object.freeze({
    DUPLICATE_ENTITY_ID: { category: 'IDの重複', action: '同じIDを持つ項目の内容・参照先を比較し、どちらを残すか確認する。自動削除や自動改番はしない。' },
    MISSING_ENTITY_ID: { category: 'IDの欠落', action: '該当項目が他の記録から参照されていないか確認し、必要なら新しいIDを割り当てる。' },
    INVALID_ENTITY: { category: 'データ形式', action: '該当項目の保存形式を確認し、復元可能な値を特定する。元データを上書きしない。' },
    INVALID_COLLECTION: { category: 'データ形式', action: '配列であるべき項目が別形式になっているため、バックアップと照合して内容を確認する。' },
    INVALID_CONTAINER: { category: 'データ形式', action: '入れ物となるデータの形式を確認し、配下のデータを失わない復旧方法を検討する。' },
    MISSING_MILESTONE_GOAL: { category: '目標との参照切れ', action: '中間目標が本来属していた目標を確認する。候補が特定できなければ手動で選び直す。' },
    MISSING_PLAN_GOAL: { category: '目標との参照切れ', action: '計画が関連する目標を確認し、必要なら正しい目標を再指定する。' },
    PLAN_SELF_PARENT: { category: '計画の階層', action: '自分自身を親に指定している参照を解除する。' },
    MISSING_PLAN_PARENT: { category: '計画の階層', action: '親計画が削除・変更されていないか確認し、正しい親を選び直すか最上位に戻す。' },
    INVALID_PLAN_HIERARCHY: { category: '計画の階層', action: '年・月・週の階層ルールと実際の計画内容を確認してから親子関係を修正する。' },
    PLAN_HIERARCHY_CYCLE: { category: '計画の階層', action: '循環している親子関係を確認し、意図した階層になるよう参照を組み直す。' },
    DUPLICATE_HABIT_DAY: { category: '習慣記録の重複', action: '同じ習慣・同じ日付の記録内容を比較する。内容が異なる可能性があるため、自動で統合・削除しない。' },
    DUPLICATE_COLLECTION_TAG: { category: 'タグの重複', action: '同じ項目内の重複タグを確認する。タグ順や表記ゆれを確認してから整理する。' },
    MISSING_PROFILE_MEDIA: { category: 'プロフィール画像の参照切れ', action: 'プロフィール画像の参照先が存在するか確認し、必要なら画像を再登録する。' },
    INVALID_MEDIA_RECORD: { category: '画像データの形式', action: '画像レコードのID・Blob・MIME形式を確認し、元のバックアップと照合する。' },
    DUPLICATE_MEDIA_ID: { category: '画像IDの重複', action: '同じIDの画像レコードを比較し、参照元を確認してから対応する。' },
    ORPHAN_MEDIA: { category: '未参照の画像データ', action: '現在のプロフィール等から参照されていない画像か確認する。履歴や将来の機能が使う可能性があるため自動削除しない。' },
    TRASH_ACTIVE_DUPLICATE: { category: 'ゴミ箱と現役データの重複', action: '削除済みスナップショットと現役データを比較し、意図した復元・再作成か確認する。自動削除しない。' }
  });

  const REPAIR_JOURNAL_ID = 'active-integrity-repair';

  function isValidRepairJournal(journal) {
    if (!journal || journal.id !== REPAIR_JOURNAL_ID || journal.phase !== 'PREPARED' ||
        typeof journal.previousSnapshot !== 'string' || typeof journal.nextSnapshot !== 'string' ||
        (journal.previousHistory !== undefined && typeof journal.previousHistory !== 'string') ||
        (journal.nextHistory !== undefined && typeof journal.nextHistory !== 'string')) return false;
    try {
      const previous = JSON.parse(journal.previousSnapshot);
      const next = JSON.parse(journal.nextSnapshot);
      const previousHistory = JSON.parse(journal.previousHistory ?? '[]');
      const nextHistory = JSON.parse(journal.nextHistory ?? '[]');
      return previous && typeof previous === 'object' && !Array.isArray(previous) &&
        next && typeof next === 'object' && !Array.isArray(next) &&
        Array.isArray(previousHistory) && Array.isArray(nextHistory);
    } catch { return false; }
  }

  function parseHistory(raw) {
    if (raw == null || raw === '') return [];
    const history = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(history) || history.some(entry =>
      !entry || typeof entry.id !== 'string' || typeof entry.action !== 'string' ||
      typeof entry.status !== 'string' || !Array.isArray(entry.before) || !Array.isArray(entry.after))) {
      throw new Error('修復履歴の形式が不正です。履歴を上書きせず処理を中止しました。');
    }
    return history;
  }

  async function recoverPendingRepair(adapters) {
    for (const name of ['readJournal','writeSnapshot','readSnapshot','writeHistory','readHistory','clearJournal']) {
      if (typeof adapters?.[name] !== 'function') throw new TypeError(name + ' adapter is required.');
    }
    const journal = await adapters.readJournal();
    if (journal == null) return { recovered: false, reason: 'no-journal' };
    if (!isValidRepairJournal(journal)) {
      throw new Error('修復ジャーナルが不正です。元データを推測で変更せず、起動を停止してください。');
    }
    await adapters.writeSnapshot(journal.previousSnapshot);
    const previousHistory = journal.previousHistory ?? '[]';
    await adapters.writeHistory(previousHistory);
    const restored = await adapters.readSnapshot();
    const restoredHistory = parseHistory(await adapters.readHistory());
    if (JSON.stringify(restored) !== journal.previousSnapshot ||
        JSON.stringify(restoredHistory) !== previousHistory) {
      throw new Error('修復前データまたは履歴の復元を確認できません。ジャーナルを保持します。');
    }
    await adapters.clearJournal();
    return { recovered: true, action: 'rolled-back' };
  }

  async function commitRepairState(previousSnapshot, nextSnapshot, previousHistory, nextHistory, metadata, adapters) {
    const journal = {
      id: REPAIR_JOURNAL_ID, phase: 'PREPARED',
      ...metadata, previousSnapshot, nextSnapshot,
      previousHistory, nextHistory, createdAt: new Date().toISOString()
    };
    await adapters.writeJournal(journal);
    try {
      await adapters.writeSnapshot(nextSnapshot);
      if (JSON.stringify(await adapters.readSnapshot()) !== nextSnapshot) {
        throw new Error('修復後データの読み戻し確認に失敗しました。');
      }
      await adapters.writeHistory(nextHistory);
      if (JSON.stringify(parseHistory(await adapters.readHistory())) !== nextHistory) {
        throw new Error('修復履歴の保存確認に失敗しました。');
      }
      await adapters.clearJournal();
    } catch (error) {
      try {
        await adapters.writeSnapshot(previousSnapshot);
        await adapters.writeHistory(previousHistory);
        if (JSON.stringify(await adapters.readSnapshot()) !== previousSnapshot ||
            JSON.stringify(parseHistory(await adapters.readHistory())) !== previousHistory) {
          throw new Error('復元後データまたは履歴の読み戻し確認に失敗しました。');
        }
        await adapters.clearJournal();
      } catch (rollbackError) {
        throw new Error('修復に失敗し、元データ・履歴への自動復元も確認できませんでした。修復ジャーナルを保持しています。ブラウザデータを消去しないでください。' + error.message + ' / ' + rollbackError.message);
      }
      throw new Error('修復に失敗したため、変更前のデータと履歴へ戻しました: ' + error.message);
    }
  }

  async function executeRepairPreview(preview, operationId, adapters) {
    if (!preview || preview.scope !== 'LEGACY_APPLICATION_DATA' ||
        preview.readOnly !== true || preview.executable !== false ||
        !Array.isArray(preview.operations)) {
      throw new TypeError('A valid, read-only repair preview is required.');
    }
    const operation = preview.operations.find(item => item.id === operationId);
    if (!operation) throw new Error('指定された修復候補が見つかりません。');
    if (operation.classification !== 'SAFE_CANDIDATE' ||
        operation.findingCode !== 'DUPLICATE_COLLECTION_TAG' ||
        operation.entityType !== 'COLLECTION' || operation.sourcePath !== 'collection' ||
        !Array.isArray(operation.before) || !Array.isArray(operation.after) ||
        !operation.before.every(tag => typeof tag === 'string') ||
        !operation.after.every(tag => typeof tag === 'string') ||
        JSON.stringify(operation.after) !== JSON.stringify([...new Set(operation.before)]) ||
        operation.affectedCount !== operation.before.length - operation.after.length ||
        operation.affectedCount <= 0) {
      throw new Error('この項目は自動修復の対象外です。手動確認してください。');
    }
    for (const name of ['readSnapshot','writeSnapshot','writeJournal','readJournal','clearJournal','readHistory','writeHistory']) {
      if (typeof adapters?.[name] !== 'function') throw new TypeError(name + ' adapter is required.');
    }
    if (await adapters.readJournal()) throw new Error('未完了の修復ジャーナルがあります。先に復旧を行ってください。');
    const current = await adapters.readSnapshot();
    if (!current || !Array.isArray(current.collection)) throw new Error('現在の保存データを確認できません。');
    const matches = current.collection.filter(item => item && item.id === operation.entityId);
    if (matches.length !== 1 || !Array.isArray(matches[0].tags) ||
        JSON.stringify(matches[0].tags) !== JSON.stringify(operation.before)) {
      throw new Error('検査後に対象データが変更されています。再検査してからやり直してください。');
    }
    const history = parseHistory(await adapters.readHistory());
    const previousSnapshot = JSON.stringify(current);
    const next = JSON.parse(previousSnapshot);
    next.collection.find(item => item && item.id === operation.entityId).tags = [...operation.after];
    const nextSnapshot = JSON.stringify(next);
    const entry = {
      id: 'repair-' + Date.now() + '-' + Math.random().toString(36).slice(2),
      action: 'DEDUPLICATE_COLLECTION_TAGS', operationId,
      findingCode: operation.findingCode, entityType: operation.entityType,
      entityId: operation.entityId, sourcePath: operation.sourcePath,
      before: [...operation.before], after: [...operation.after],
      affectedCount: operation.affectedCount,
      status: 'COMPLETED', undoable: true,
      createdAt: new Date().toISOString(), undoneAt: null
    };
    const nextHistory = JSON.stringify([...history, entry]);
    await commitRepairState(previousSnapshot, nextSnapshot, JSON.stringify(history), nextHistory,
      { operationId, auditEntryId: entry.id }, adapters);
    return { repaired: true, operationId, auditEntry: entry, snapshot: next };
  }

  async function undoRepair(entryId, adapters) {
    for (const name of ['readSnapshot','writeSnapshot','writeJournal','readJournal','clearJournal','readHistory','writeHistory']) {
      if (typeof adapters?.[name] !== 'function') throw new TypeError(name + ' adapter is required.');
    }
    if (await adapters.readJournal()) throw new Error('未完了の修復ジャーナルがあります。先に復旧を行ってください。');
    const history = parseHistory(await adapters.readHistory());
    const index = history.findIndex(entry => entry.id === entryId);
    if (index < 0) throw new Error('指定された修復履歴が見つかりません。');
    const entry = history[index];
    if (entry.status !== 'COMPLETED' || entry.undoable !== true ||
        entry.action !== 'DEDUPLICATE_COLLECTION_TAGS') {
      throw new Error('この履歴は取り消しできません。');
    }
    const current = await adapters.readSnapshot();
    if (!current || !Array.isArray(current.collection)) throw new Error('現在の保存データを確認できません。');
    const matches = current.collection.filter(item => item && item.id === entry.entityId);
    if (matches.length !== 1 || !Array.isArray(matches[0].tags) ||
        JSON.stringify(matches[0].tags) !== JSON.stringify(entry.after)) {
      throw new Error('修復後に対象データが変更されています。安全のため取り消しを中止しました。');
    }
    const previousSnapshot = JSON.stringify(current);
    const next = JSON.parse(previousSnapshot);
    next.collection.find(item => item && item.id === entry.entityId).tags = [...entry.before];
    const nextSnapshot = JSON.stringify(next);
    const nextHistoryItems = history.map((item, i) => i === index
      ? { ...item, status: 'UNDONE', undoable: false, undoneAt: new Date().toISOString() }
      : item);
    const nextHistory = JSON.stringify(nextHistoryItems);
    await commitRepairState(previousSnapshot, nextSnapshot, JSON.stringify(history), nextHistory,
      { operationId: entry.operationId, auditEntryId: entry.id, undo: true }, adapters);
    return { undone: true, entryId, snapshot: next, history: nextHistoryItems };
  }

  function createRepairPreview(report, snapshot = null) {
    if (!report || report.scope !== 'LEGACY_APPLICATION_DATA' || !Array.isArray(report.findings)) {
      throw new TypeError('A legacy integrity report is required.');
    }
    const operations = report.findings.map((finding, index) => {
      const guidance = REPAIR_GUIDANCE[finding.code] || {
        category: '要確認',
        action: 'データの意味と関連記録を確認してから対応方針を決める。'
      };
      let classification = 'REVIEW_REQUIRED';
      let before = null;
      let after = null;
      let affectedCount = 0;

      // Exact duplicate string tags are the only currently recognized low-risk
      // candidate. Ambiguous IDs or malformed tag values remain manual review.
      if (finding.code === 'DUPLICATE_COLLECTION_TAG' &&
          snapshot && Array.isArray(snapshot.collection) &&
          typeof finding.entityId === 'string') {
        const matches = snapshot.collection.filter(item => item && item.id === finding.entityId);
        if (matches.length === 1 && Array.isArray(matches[0].tags) &&
            matches[0].tags.every(tag => typeof tag === 'string')) {
          const tags = matches[0].tags;
          const uniqueTags = [...new Set(tags)];
          if (uniqueTags.length < tags.length) {
            classification = 'SAFE_CANDIDATE';
            before = [...tags];
            after = uniqueTags;
            affectedCount = tags.length - uniqueTags.length;
          }
        }
      }

      return {
        id: 'review-' + index,
        findingId: finding.findingId,
        findingCode: finding.code,
        sourcePath: finding.sourcePath,
        entityType: finding.entityType,
        entityId: finding.entityId ?? null,
        severity: finding.severity,
        category: guidance.category,
        proposedAction: classification === 'SAFE_CANDIDATE'
          ? '完全一致する重複タグだけを、最初の出現順を保って1つにまとめる。'
          : guidance.action,
        classification,
        before,
        after,
        affectedCount,
        status: 'REVIEW_REQUIRED',
        executable: false,
        requiresConfirmation: true
      };
    });
    return Object.freeze({
      scope: report.scope,
      generatedAt: new Date().toISOString(),
      readOnly: true,
      executable: false,
      summary: {
        total: operations.length,
        safeCandidates: operations.filter(item => item.classification === 'SAFE_CANDIDATE').length,
        reviewRequired: operations.filter(item => item.classification === 'REVIEW_REQUIRED').length
      },
      operations
    });
  }

  function inspect(snapshot, mediaRecords = []) {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new TypeError('A legacy application data snapshot is required.');
    }

    if (!Array.isArray(mediaRecords)) throw new TypeError('Media records must be an array.');

    const findings = [];
    const collections = {};
    const add = (code, entityType, entityId, message, severity = 'ERROR', sourcePath = null) => {
      const resolvedPath = sourcePath || ENTITY_COLLECTION[entityType] ||
        (entityType === 'SYSTEM' && typeof entityId === 'string' ? entityId : null);
      findings.push({
        findingId: 'legacy-finding-' + (findings.length + 1),
        code, entityType, entityId: entityId ?? null,
        sourcePath: resolvedPath,
        message, severity, repairable: false
      });
    };
    const readCollection = (path, owner, key) => {
      const value = owner?.[key];
      const name = path.join('.');
      if (value === undefined) {
        collections[name] = [];
        return [];
      }
      if (!Array.isArray(value)) {
        add('INVALID_COLLECTION', 'SYSTEM', name, name + ' must be an array.');
        collections[name] = [];
        return [];
      }
      collections[name] = value;
      const seen = new Set();
      for (const item of value) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          add('INVALID_ENTITY', 'SYSTEM', name, name + ' contains a non-object item.', 'ERROR', name);
          continue;
        }
        if (typeof item.id !== 'string' || !item.id.trim()) {
          add('MISSING_ENTITY_ID', 'SYSTEM', name, name + ' contains an item without a valid id.', 'ERROR', name);
          continue;
        }
        if (seen.has(item.id)) {
          add('DUPLICATE_ENTITY_ID', name.toUpperCase(), item.id, 'Duplicate id in ' + name + ': ' + item.id, 'ERROR', name);
        }
        seen.add(item.id);
      }
      return value;
    };

    for (const key of COLLECTIONS) readCollection([key], snapshot, key);
    for (const [ownerKey, key] of NESTED_COLLECTIONS) {
      const owner = snapshot[ownerKey];
      if (owner !== undefined && (!owner || typeof owner !== 'object' || Array.isArray(owner))) {
        add('INVALID_CONTAINER', 'SYSTEM', ownerKey, ownerKey + ' must be an object.');
        collections[ownerKey + '.' + key] = [];
      } else {
        readCollection([ownerKey, key], owner, key);
      }
    }

    const goals = collections.goals;
    const goalIds = new Set(goals.filter(x => x && typeof x.id === 'string').map(x => x.id));
    const plans = collections.plans;
    const planById = new Map(plans.filter(x => x && typeof x.id === 'string').map(x => [x.id, x]));

    for (const milestone of collections.milestones) {
      if (milestone && (!milestone.goalId || !goalIds.has(milestone.goalId))) {
        add('MISSING_MILESTONE_GOAL', 'MILESTONE', milestone.id, 'Milestone has no valid goal reference: ' + (milestone.goalId || '(missing)'));
      }
    }

    for (const plan of plans) {
      if (!plan || typeof plan !== 'object') continue;
      if (plan.goalId && !goalIds.has(plan.goalId)) {
        add('MISSING_PLAN_GOAL', 'PLAN', plan.id, 'Plan refers to a goal that does not exist: ' + plan.goalId);
      }
      if (plan.parentId != null && plan.parentId !== '') {
        if (plan.parentId === plan.id) {
          add('PLAN_SELF_PARENT', 'PLAN', plan.id, 'Plan cannot be its own parent.');
        } else if (!planById.has(plan.parentId)) {
          add('MISSING_PLAN_PARENT', 'PLAN', plan.id, 'Parent plan does not exist: ' + plan.parentId);
        } else {
          const parent = planById.get(plan.parentId);
          const allowed = plan.period === 'MONTHLY'
            ? parent.period === 'YEARLY'
            : plan.period === 'WEEKLY'
              ? ['YEARLY', 'MONTHLY'].includes(parent.period)
              : false;
          if (!allowed) add('INVALID_PLAN_HIERARCHY', 'PLAN', plan.id, 'Parent plan period is incompatible with this plan.');
        }
      }
    }

    const cycleReported = new Set();
    for (const plan of plans) {
      if (!plan || typeof plan.id !== 'string') continue;
      const path = [];
      const positions = new Map();
      let current = plan;
      while (current && current.parentId && planById.has(current.parentId)) {
        if (positions.has(current.id)) {
          const cycle = path.slice(positions.get(current.id));
          const canonical = [...cycle].sort().join('|');
          if (!cycleReported.has(canonical)) {
            cycleReported.add(canonical);
            add('PLAN_HIERARCHY_CYCLE', 'PLAN', current.id, 'Plan hierarchy contains a cycle: ' + cycle.join(' → '));
          }
          break;
        }
        positions.set(current.id, path.length);
        path.push(current.id);
        current = planById.get(current.parentId);
      }
    }

    const habitDays = new Set();
    for (const item of collections.habitRecords) {
      if (!item || !item.habitId || !item.date) continue;
      const key = JSON.stringify([item.habitId, item.date]);
      if (habitDays.has(key)) {
        add('DUPLICATE_HABIT_DAY', 'HABIT_RECORD', item.id, 'More than one habit record exists for the same habit and date.', 'WARNING');
      }
      habitDays.add(key);
    }

    for (const item of collections.collection) {
      if (!item || !Array.isArray(item.tags)) continue;
      if (new Set(item.tags).size !== item.tags.length) {
        add('DUPLICATE_COLLECTION_TAG', 'COLLECTION', item.id, 'Collection item contains duplicate tags.', 'WARNING');
      }
    }

    const activeIdsByCollection = new Map();
    for (const key of COLLECTIONS) {
      activeIdsByCollection.set(key, new Set(
        (collections[key] || []).filter(item => item && typeof item.id === 'string').map(item => item.id)
      ));
    }
    for (const item of collections.trash || []) {
      if (!item || typeof item.id !== 'string' || typeof item.trashType !== 'string') continue;
      const collection = TRASH_COLLECTION[item.trashType];
      if (collection && activeIdsByCollection.get(collection)?.has(item.id)) {
        add('TRASH_ACTIVE_DUPLICATE', 'SYSTEM', item.id,
          'Trash snapshot also exists in active collection ' + collection + '.', 'WARNING', 'trash');
      }
    }

    const mediaById = new Map();
    for (const record of mediaRecords) {
      if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id.trim() ||
          typeof Blob === 'undefined' || !(record.blob instanceof Blob) ||
          record.blob.size <= 0 || !MEDIA_TYPES.includes(record.blob.type)) {
        add('INVALID_MEDIA_RECORD', 'SYSTEM', record?.id ?? null,
          'Media record has an invalid id, Blob, size, or supported image MIME type.', 'ERROR', 'media');
        continue;
      }
      if (mediaById.has(record.id)) {
        add('DUPLICATE_MEDIA_ID', 'SYSTEM', record.id,
          'Duplicate media id: ' + record.id, 'ERROR', 'media');
      } else {
        mediaById.set(record.id, record);
      }
    }

    const profileImageId = snapshot.profile?.profileImageId;
    if (profileImageId != null && profileImageId !== '') {
      if (typeof profileImageId !== 'string' || !mediaById.has(profileImageId)) {
        add('MISSING_PROFILE_MEDIA', 'SYSTEM', String(profileImageId),
          'Profile image reference does not resolve to a stored media record.', 'WARNING', 'profile.profileImageId');
      }
    }
    for (const record of mediaById.values()) {
      if (record.id !== profileImageId) {
        add('ORPHAN_MEDIA', 'SYSTEM', record.id,
          'Stored media is not referenced by the current profile image field.', 'WARNING', 'media');
      }
    }

    const counts = findings.reduce((result, item) => {
      result[item.severity] = (result[item.severity] ?? 0) + 1;
      return result;
    }, {});
    const inspected = Object.fromEntries(Object.entries(collections).map(([key, value]) => [key, value.length]));
    return Object.freeze({
      inspectedAt: new Date().toISOString(),
      scope: 'LEGACY_APPLICATION_DATA',
      readOnly: true,
      inspected,
      summary: { total: findings.length, errors: counts.ERROR ?? 0, warnings: counts.WARNING ?? 0 },
      findings
    });
  }

  window.LegacyDataIntegrityService = Object.freeze({ inspect, createRepairPreview, executeRepairPreview, recoverPendingRepair, undoRepair });
})();
