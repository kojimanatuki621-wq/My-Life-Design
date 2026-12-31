/* Read-only integrity inspection for the current legacy localStorage model. */
(() => {
  'use strict';

  const COLLECTIONS = [
    'goals', 'milestones', 'plans', 'habits', 'habitRecords', 'tasks',
    'journals', 'reviews', 'selfAnalysis', 'growthRecords', 'collection',
    'activityHistory', 'editHistory', 'goalHistory'
  ];
  const NESTED_COLLECTIONS = [
    ['philosophy', 'values'], ['philosophy', 'valueHistory'], ['philosophy', 'conflicts'],
    ['rewards', 'catalog'], ['rewards', 'achievements'], ['rewards', 'events']
  ];

  function inspect(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new TypeError('A legacy application data snapshot is required.');
    }

    const findings = [];
    const collections = {};
    const add = (code, entityType, entityId, message, severity = 'ERROR') => {
      findings.push({ code, entityType, entityId: entityId ?? null, message, severity, repairable: false });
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
          add('INVALID_ENTITY', 'SYSTEM', name, name + ' contains a non-object item.');
          continue;
        }
        if (typeof item.id !== 'string' || !item.id.trim()) {
          add('MISSING_ENTITY_ID', 'SYSTEM', name, name + ' contains an item without a valid id.');
          continue;
        }
        if (seen.has(item.id)) {
          add('DUPLICATE_ENTITY_ID', name.toUpperCase(), item.id, 'Duplicate id in ' + name + ': ' + item.id);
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

  window.LegacyDataIntegrityService = Object.freeze({ inspect });
})();
