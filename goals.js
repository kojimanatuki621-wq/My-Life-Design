/* MY LIFE DESIGN — GOALS module
   Integrates with the existing FOUNDATION index.html.
   Public API: window.GoalsModule.render(data), .bind(data, saveNow, render)
*/
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
  const uid = () => globalThis.crypto?.randomUUID?.() || `goal-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const categories = ['APPEARANCE','INTELLECT','CULTURE','LIFESTYLE','PERSONALITY','FUTURE'];
  const categoryJa = c => ({APPEARANCE:'外見',INTELLECT:'知性',CULTURE:'教養',LIFESTYLE:'生活',PERSONALITY:'人格',FUTURE:'将来'}[c] || c || '未分類');
  const statusJa = s => ({active:'進行中',paused:'一時停止',archived:'アーカイブ',completed:'達成',cancelled:'中止',deleted:'削除済み'}[s] || s || '未設定');
  const priorityJa = p => ({high:'高',medium:'中',low:'低'}[p] || p || '中');
  let editingId = null;
  let editingMilestoneId = null;
  let goalSearch = '';
  let goalCategoryFilter = 'all';
  let goalStatusFilter = 'active';
  let goalSort = 'priority';
  let showGoalTrash = false;
  const openGoalCategories = new Set();

  const logGoal = (data, goal, action, before = null) => {
    data.goalHistory = Array.isArray(data.goalHistory) ? data.goalHistory : [];
    data.goalHistory.push({ id: uid(), goalId: goal.id, title: goal.title, action, before, after: { status: goal.status || 'active', progress: progressOf(goal, data), updatedAt: goal.updatedAt || new Date().toISOString() }, createdAt: new Date().toISOString() });
  };

  const progressOf = (g, data) => {
    if (g.status === 'completed') return 100;
    if (g.progressType === 'numeric') {
      const target = Number(g.targetValue);
      return target > 0 ? Math.max(0, Math.min(100, Math.round((Number(g.currentValue)||0) / target * 100))) : 0;
    }
    if (g.progressType === 'milestone') {
      const ms = (data.milestones || []).filter(m => m.goalId === g.id && m.status !== 'cancelled');
      return ms.length ? Math.round(ms.filter(m => m.status === 'completed').length / ms.length * 100) : 0;
    }
    return Math.max(0, Math.min(100, Math.round(Number(g.progressValue)||0)));
  };
  const activeGoals = data => (data.goals || []).filter(g => !['paused','archived','cancelled','deleted'].includes(g.status));
  const overall = data => {
    const list = activeGoals(data);
    if (!list.length) return null;
    let sum = 0, weights = 0;
    list.forEach(g => {
      const w = Number(g.weight) > 0 ? Number(g.weight) : 1;
      sum += progressOf(g, data) * w; weights += w;
    });
    return Math.round(sum / weights);
  };
  const milestonesFor = (data, goalId) => (data.milestones || []).filter(m => m.goalId === goalId && m.status !== 'cancelled');

  function render(data) {
    const allGoals = [...(data.goals || [])].filter(g => g.status !== 'deleted');
    const trashedGoals = (data.trash || []).filter(x => x.trashType === 'goal');
    const goals = allGoals.filter(g => {
      const q = goalSearch.trim().toLocaleLowerCase();
      const matchesText = !q || [g.title,g.purpose,g.ideal,g.criteria,g.notes,g.category].some(v => String(v || '').toLocaleLowerCase().includes(q));
      const matchesCategory = goalCategoryFilter === 'all' || g.category === goalCategoryFilter;
      const matchesStatus = goalStatusFilter === 'all' || (goalStatusFilter === 'active' ? !['paused','archived','cancelled','completed'].includes(g.status) : g.status === goalStatusFilter);
      return matchesText && matchesCategory && matchesStatus;
    }).sort((a,b) => {
      if (goalSort === 'deadline') return String(a.deadline || '9999').localeCompare(String(b.deadline || '9999'));
      if (goalSort === 'progress') return progressOf(b,data) - progressOf(a,data);
      if (goalSort === 'newest') return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      const order = {high:0,medium:1,low:2};
      return (order[a.priority] ?? 1) - (order[b.priority] ?? 1) || String(a.title||'').localeCompare(String(b.title||''),'ja');
    });
    const pct = overall(data);
    const trashMarkup = showGoalTrash ? `<section class="card" style="margin:18px 0"><div class="section-head"><h2>目標のゴミ箱</h2><p>${trashedGoals.length}件</p></div>${trashedGoals.length ? trashedGoals.map(t=>`<div class="entry"><div class="row" style="justify-content:space-between;align-items:center"><div><b>${esc(t.title||'タイトルなし')}</b><p class="page-intro">${esc(t.category||'')} · ${esc(t.deletedAt||'')}</p></div><div class="row"><button class="tiny" data-trash-restore="${esc(t.id)}">元に戻す</button><button class="tiny" data-trash-purge="${esc(t.id)}">完全に削除</button></div></div></div>`).join('') : '<p>ゴミ箱は空です。</p>'}</section>` : '';
    const goalCard = g => {
      const p = progressOf(g, data), ms = milestonesFor(data, g.id);
      const status = g.status || 'active';
      return `<article class="card goal-card" data-goal-card="${esc(g.id)}">
        <div class="card-top"><div><div class="eyebrow">${esc(categoryJa(g.category))} · ${g.goalLevel==='milestone'?'中間目標':'最終目標'}</div>
        <h3>${esc(g.title || 'タイトルなし')}</h3></div><strong style="font:500 25px 'Cormorant Garamond';color:var(--accent)">${p}%</strong></div>
        <p>${esc(g.purpose || '目的はまだ設定されていません。')}</p>
        <div class="progressline"><span style="width:${p}%"></span></div>
        <div class="row" style="justify-content:space-between;margin-top:10px"><small>${esc(statusJa(status))} · ${esc(priorityJa(g.priority))} 優先度</small><small>${g.deadline ? '期限：'+esc(g.deadline) : '期限なし'}</small></div>
        ${g.progressType==='numeric' ? `<p style="margin-top:7px">${Number(g.currentValue)||0} / ${Number(g.targetValue)||0}</p>` : ''}
        <div class="row" style="margin-top:12px">
          <button class="tiny" data-goal-edit="${esc(g.id)}">編集</button>
          <button class="tiny" data-goal-history="${esc(g.id)}">履歴</button>
          ${status==='archived' ? `<button class="tiny" data-goal-unarchive="${esc(g.id)}">元に戻す</button>` : `<button class="tiny" data-goal-archive="${esc(g.id)}">アーカイブ</button>`}
          <button class="tiny" data-goal-milestones="${esc(g.id)}">中間目標 (${ms.length})</button>
          ${status==='completed' ? '' : `<button class="tiny" data-goal-complete="${esc(g.id)}">達成にする</button>`}
          ${status==='paused' ? `<button class="tiny" data-goal-resume="${esc(g.id)}">再開</button>` : `<button class="tiny" data-goal-pause="${esc(g.id)}">一時停止</button>`}
          <button class="tiny" data-goal-delete="${esc(g.id)}">削除</button>
        </div></article>`;
    };
    const categoryOrder = [...categories, ...[...new Set(goals.map(g=>g.category).filter(Boolean))].filter(c=>!categories.includes(c))];
    const visibleCategories = categoryOrder.filter(c=>goals.some(g=>g.category===c));
    const categoryGroups = visibleCategories.map(c=>{
      const items=goals.filter(g=>g.category===c);
      const opened=goalSearch.trim() || goalCategoryFilter!=='all' || openGoalCategories.has(c);
      return `<section class="goal-category-group" style="margin-bottom:10px">
        <button class="secondary" type="button" data-goal-category-toggle="${esc(c)}" aria-expanded="${opened}" style="width:100%;display:flex;align-items:center;justify-content:space-between;text-align:left;padding:14px 16px">
          <span><b>${esc(categoryJa(c))}</b><small style="display:block;color:var(--muted);margin-top:3px">${items.length}項目</small></span>
          <span aria-hidden="true">${opened?'⌄':'›'}</span>
        </button>
        ${opened?`<div class="cards" style="margin-top:10px">${items.map(goalCard).join('')}</div>`:''}
      </section>`;
    }).join('');
    return `<div class="eyebrow">GOALS & GROWTH</div>
      <h1 class="page-title">目標</h1>
      <p class="page-intro">理想を具体的な目標へ。小さな進捗も、確かな記録に。</p>
      <section class="hero" style="padding:20px;margin-bottom:18px">
        <div class="eyebrow">OVERALL PROGRESS</div>
        <div style="display:flex;align-items:baseline;gap:10px"><strong style="font:500 42px 'Cormorant Garamond';color:var(--accent)">${pct===null?'—':pct+'%'}</strong><span class="page-intro">${pct===null?'対象目標なし':activeGoals(data).length+'件の進行中の目標'}</span></div>
        <div class="progressline"><span style="width:${pct||0}%"></span></div>
      </section>
      <section class="card" style="margin-bottom:18px">
        <div class="eyebrow">${editingId ? 'EDIT GOAL' : 'CREATE A GOAL'}</div>
        <div class="field"><label for="goalTitle">目標名</label><input id="goalTitle" maxlength="120" placeholder="例：英検準1級に合格する"></div>
        <div class="field"><label for="goalCategory">カテゴリー</label><select id="goalCategory">${categories.map(c=>`<option value="${c}">${categoryJa(c)}</option>`).join('')}<option value="CUSTOM">自由に設定</option></select></div>
        <div class="field hidden" id="customCategoryWrap"><label for="goalCustomCategory">カテゴリー名</label><input id="goalCustomCategory" maxlength="40" placeholder="カテゴリー名"></div>
        <div class="field"><label for="goalLevel">目標の種類</label><select id="goalLevel"><option value="final">最終目標</option><option value="milestone">中間目標</option></select></div>
        <div class="field"><label for="goalPurpose">目的（任意）</label><textarea id="goalPurpose" rows="2" placeholder="なぜ達成したい？"></textarea></div>
        <div class="field"><label for="goalIdeal">理想の状態（任意）</label><textarea id="goalIdeal" rows="2" placeholder="達成した先に、どんな状態を実現したい？"></textarea></div>
        <div class="field"><label for="goalCriteria">達成条件（任意）</label><textarea id="goalCriteria" rows="2" placeholder="何をもって達成とする？"></textarea></div>
        <div class="field"><label for="goalNotes">メモ（任意）</label><textarea id="goalNotes" rows="3" placeholder="気づき・補足・計画など"></textarea></div>
        <div class="field"><label for="goalProgressType">進捗の管理方法</label><select id="goalProgressType"><option value="milestone">中間目標の達成数</option><option value="numeric">数値で管理</option><option value="manual">手動で入力</option></select></div>
        <div class="row" id="numericFields"><div class="field" style="flex:1"><label for="goalCurrent">現在の数値</label><input id="goalCurrent" type="number" min="0" step="any" value="0"></div><div class="field" style="flex:1"><label for="goalTarget">目標の数値</label><input id="goalTarget" type="number" min="0" step="any" placeholder="目標値"></div></div>
        <div class="field hidden" id="manualField"><label for="goalManual">進捗率（％）</label><input id="goalManual" type="number" min="0" max="100" value="0"></div>
        <div class="row"><div class="field" style="flex:1"><label for="goalDeadline">期限（任意）</label><input id="goalDeadline" type="date"></div><div class="field" style="flex:1"><label for="goalPriority">優先度</label><select id="goalPriority"><option value="high">高</option><option value="medium" selected>中</option><option value="low">低</option></select></div></div>
        <div class="row"><button class="primary" id="goalSave">${editingId?'目標を更新':'目標を追加'}</button><button class="secondary ${editingId?'':'hidden'}" id="goalCancel">キャンセル</button></div>
        <p class="page-intro" style="margin:10px 0 0">最終目標の正式達成時のみ、報酬ポイントの対象になる設計だよ。</p>
      </section>
      <div class="section-head"><h2>目標一覧 <small style="display:block;font:500 10px Cormorant Garamond,serif;letter-spacing:.16em;color:var(--muted)">YOUR GOALS</small></h2><p>${goals.length} / ${allGoals.length} 件を表示</p></div>
      <div class="row" style="margin:0 0 12px"><button class="secondary" id="toggleGoalTrash">${showGoalTrash?'ゴミ箱を閉じる':'ゴミ箱を開く'} (${trashedGoals.length})</button></div>
      ${trashMarkup}
      <section class="card" style="margin-bottom:12px"><div class="field"><label for="goalSearch">目標を検索</label><input id="goalSearch" value="${esc(goalSearch)}" placeholder="タイトル・目的・理想・メモ"></div><div class="row"><div class="field" style="flex:1"><label for="goalFilterCategory">カテゴリー</label><select id="goalFilterCategory"><option value="all">すべて</option>${[...new Set([...categories,...allGoals.map(g=>g.category).filter(Boolean)])].map(c=>`<option value="${esc(c)}" ${goalCategoryFilter===c?'selected':''} >${esc(categoryJa(c))}</option>`).join('')}</select></div><div class="field" style="flex:1"><label for="goalFilterStatus">状態</label><select id="goalFilterStatus"><option value="active" ${goalStatusFilter==='active'?'selected':''}>進行中</option><option value="all" ${goalStatusFilter==='all'?'selected':''}>すべて</option><option value="paused" ${goalStatusFilter==='paused'?'selected':''}>一時停止</option><option value="archived" ${goalStatusFilter==='archived'?'selected':''}>アーカイブ</option><option value="completed" ${goalStatusFilter==='completed'?'selected':''}>達成</option></select></div><div class="field" style="flex:1"><label for="goalSort">並び順</label><select id="goalSort"><option value="priority" ${goalSort==='priority'?'selected':''}>優先度</option><option value="deadline" ${goalSort==='deadline'?'selected':''}>期限</option><option value="progress" ${goalSort==='progress'?'selected':''}>進捗率</option><option value="newest" ${goalSort==='newest'?'selected':''}>新しい順</option></select></div></div></section>
      ${categoryGroups || '<div class="card"><p>まだ目標はありません。最初の目標を登録してみよう。</p></div>'}
      <div id="milestonePanel"></div>`;
  }

  function bind(data, saveNow, renderPage) {
    const $ = id => document.getElementById(id);
    const type = $('goalProgressType'), category = $('goalCategory');
    const syncFields = () => {
      $('numericFields').classList.toggle('hidden', type.value !== 'numeric');
      $('manualField').classList.toggle('hidden', type.value !== 'manual');
    };
    type?.addEventListener('change', syncFields); syncFields();
    $('goalSearch')?.addEventListener('input', e => { goalSearch=e.target.value; const pos=e.target.selectionStart; renderPage('goals'); const input=$('goalSearch'); input?.focus(); input?.setSelectionRange(pos,pos); });
    document.querySelectorAll('[data-goal-category-toggle]').forEach(b=>b.addEventListener('click',()=>{const key=b.dataset.goalCategoryToggle;if(openGoalCategories.has(key))openGoalCategories.delete(key);else openGoalCategories.add(key);renderPage('goals');}));
    $('goalFilterCategory')?.addEventListener('change', e => { goalCategoryFilter=e.target.value; renderPage('goals'); });
    $('goalFilterStatus')?.addEventListener('change', e => { goalStatusFilter=e.target.value; renderPage('goals'); });
    $('goalSort')?.addEventListener('change', e => { goalSort=e.target.value; renderPage('goals'); });
    category?.addEventListener('change', () => $('customCategoryWrap').classList.toggle('hidden', category.value !== 'CUSTOM'));
    const reset = () => { editingId = null; editingMilestoneId = null; renderPage('goals'); };
    $('goalCancel')?.addEventListener('click', reset);
    $('goalSave')?.addEventListener('click', () => {
      const title = $('goalTitle').value.trim();
      if (!title) { alert('目標のタイトルを入力してね。'); return; }
      const cat = category.value === 'CUSTOM' ? $('goalCustomCategory').value.trim() : category.value;
      if (!cat) { alert('カテゴリー名を入力してね。'); return; }
      const existing = editingId ? data.goals.find(g => g.id === editingId) : null;
      const g = {
        id: editingId || uid(), title, category: cat, goalLevel: $('goalLevel').value,
        purpose: $('goalPurpose').value.trim(), ideal: $('goalIdeal').value.trim(), criteria: $('goalCriteria').value.trim(), notes: $('goalNotes').value.trim(), progressType: type.value,
        currentValue: Number($('goalCurrent').value)||0, targetValue: Number($('goalTarget').value)||0,
        progressValue: Math.max(0,Math.min(100,Number($('goalManual').value)||0)),
        deadline: $('goalDeadline').value || null, priority: $('goalPriority').value,
        status: existing?.status || 'active', weight: existing?.weight || 1,
        createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      const before = existing ? { title: existing.title, status: existing.status, progress: progressOf(existing,data), purpose: existing.purpose || '', ideal: existing.ideal || '', criteria: existing.criteria || '', notes: existing.notes || '' } : null;
      if (existing) Object.assign(existing,g); else data.goals.push(g);
      logGoal(data,g,existing?'updated':'created',before);
      if (saveNow()) { editingId=null; renderPage('goals'); } else alert('保存を確認できなかったよ。入力内容を確認してね。');
    });
    document.querySelectorAll('[data-goal-edit]').forEach(b => b.addEventListener('click', () => {
      const g=data.goals.find(x=>x.id===b.dataset.goalEdit); if(!g)return;
      editingId=g.id; renderPage('goals');
      $('goalTitle').value=g.title||''; $('goalCategory').value=categories.includes(g.category)?g.category:'CUSTOM';
      if($('goalCategory').value==='CUSTOM'){$('customCategoryWrap').classList.remove('hidden');$('goalCustomCategory').value=g.category||'';}
      $('goalLevel').value=g.goalLevel||'final'; $('goalPurpose').value=g.purpose||''; $('goalIdeal').value=g.ideal||''; $('goalCriteria').value=g.criteria||''; $('goalNotes').value=g.notes||'';
      $('goalProgressType').value=g.progressType||'milestone'; $('goalProgressType').dispatchEvent(new Event('change'));
      $('goalCurrent').value=g.currentValue??0; $('goalTarget').value=g.targetValue??''; $('goalManual').value=g.progressValue??0;
      $('goalDeadline').value=g.deadline||''; $('goalPriority').value=g.priority||'medium';
      $('goalSave').textContent='目標を更新'; window.scrollTo({top:0,behavior:'smooth'});
    }));
    document.querySelectorAll('[data-goal-complete]').forEach(b=>b.addEventListener('click',()=>{
      const g=data.goals.find(x=>x.id===b.dataset.goalComplete);if(!g||!confirm('この目標を正式に達成済みにする？'))return;
      const before={status:g.status||'active',progress:progressOf(g,data)};g.status='completed';g.completedAt=new Date().toISOString();g.progressValue=100;g.updatedAt=new Date().toISOString();logGoal(data,g,'completed',before);
      if(g.goalLevel==='final'&&!g.rewardEventId){data.rewards=data.rewards||{};data.rewards.pointsBalance=(Number(data.rewards.pointsBalance)||0)+10;data.rewards.events=Array.isArray(data.rewards.events)?data.rewards.events:[];g.rewardEventId=uid();data.rewards.events.push({id:g.rewardEventId,type:'final-goal-completed',goalId:g.id,points:10,createdAt:new Date().toISOString()});}
      if(saveNow())renderPage('goals');
    }));
    document.querySelectorAll('[data-goal-pause],[data-goal-resume]').forEach(b=>b.addEventListener('click',()=>{
      const g=data.goals.find(x=>x.id===(b.dataset.goalPause||b.dataset.goalResume));if(!g)return;
      const before={status:g.status||'active',progress:progressOf(g,data)};g.status=b.dataset.goalPause?'paused':'active';g.updatedAt=new Date().toISOString();logGoal(data,g,b.dataset.goalPause?'paused':'resumed',before);if(saveNow())renderPage('goals');
    }));
    document.querySelectorAll('[data-goal-delete]').forEach(b=>b.addEventListener('click',()=>{
      const g=data.goals.find(x=>x.id===b.dataset.goalDelete);if(!g||!confirm('この目標をゴミ箱へ移動する？'))return;
      const before={status:g.status||'active',progress:progressOf(g,data)};data.trash=Array.isArray(data.trash)?data.trash:[];data.trash.push({...g,originalStatus:g.status||'active',trashType:'goal',deletedAt:new Date().toISOString()});g.status='deleted';g.deletedAt=new Date().toISOString();g.updatedAt=new Date().toISOString();logGoal(data,g,'deleted',before);
      if(saveNow())renderPage('goals');
    }));
    $('toggleGoalTrash')?.addEventListener('click',()=>{showGoalTrash=!showGoalTrash;renderPage('goals');});
    document.querySelectorAll('[data-trash-restore]').forEach(b=>b.addEventListener('click',()=>{const item=(data.trash||[]).find(x=>x.trashType==='goal'&&x.id===b.dataset.trashRestore);if(!item)return;const goal=(data.goals||[]).find(x=>x.id===item.id);if(goal){goal.status=item.originalStatus==='deleted'?'active':(item.originalStatus||'active');goal.updatedAt=new Date().toISOString();logGoal(data,goal,'restored from trash',{status:'deleted'});}else{data.goals=data.goals||[];const restored={...item,status:item.originalStatus==='deleted'?'active':(item.originalStatus||'active'),updatedAt:new Date().toISOString()};delete restored.trashType;delete restored.originalStatus;delete restored.deletedAt;data.goals.push(restored);logGoal(data,restored,'restored from trash',{status:'deleted'});}data.trash=data.trash.filter(x=>!(x.trashType==='goal'&&x.id===item.id));if(saveNow())renderPage('goals');}));
    document.querySelectorAll('[data-trash-purge]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.trashPurge;if(!confirm('この目標を完全に削除する？この操作は取り消せません。'))return;data.trash=(data.trash||[]).filter(x=>!(x.trashType==='goal'&&x.id===id));data.goals=(data.goals||[]).filter(x=>x.id!==id);data.milestones=(data.milestones||[]).filter(x=>x.goalId!==id);data.goalHistory=(data.goalHistory||[]).filter(x=>x.goalId!==id);if(saveNow())renderPage('goals');}));
    document.querySelectorAll('[data-goal-archive],[data-goal-unarchive]').forEach(b=>b.addEventListener('click',()=>{const g=data.goals.find(x=>x.id===(b.dataset.goalArchive||b.dataset.goalUnarchive));if(!g)return;const before={status:g.status||'active',progress:progressOf(g,data)};g.status=b.dataset.goalArchive?'archived':'active';g.updatedAt=new Date().toISOString();logGoal(data,g,b.dataset.goalArchive?'archived':'unarchived',before);if(saveNow())renderPage('goals');}));
    document.querySelectorAll('[data-goal-history]').forEach(b=>b.addEventListener('click',()=>{const g=data.goals.find(x=>x.id===b.dataset.goalHistory);if(!g)return;const items=(data.goalHistory||[]).filter(x=>x.goalId===g.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));$('milestonePanel').innerHTML=`<section class="card" style="margin-top:18px"><div class="eyebrow">GOAL HISTORY</div><h3>${esc(g.title)}</h3>${items.length?items.map(x=>`<div class="entry"><time>${esc(new Date(x.createdAt).toLocaleString('ja-JP'))}</time><p><b>${esc(({created:'作成',updated:'更新',completed:'達成',paused:'一時停止',resumed:'再開',deleted:'削除',archived:'アーカイブ',unarchived:'アーカイブ解除'}[x.action]||'変更'))}</b> · ${esc(x.after?.status||'')} · ${Number(x.after?.progress)||0}%</p></div>`).join(''):'<p>履歴はまだありません。</p>'}</section>`;$('milestonePanel').scrollIntoView({behavior:'smooth',block:'start'});}));
    document.querySelectorAll('[data-goal-milestones]').forEach(b=>b.addEventListener('click',()=>{
      const goalId=b.dataset.goalMilestones, g=data.goals.find(x=>x.id===goalId);if(!g)return;
      const ms=milestonesFor(data,goalId);
      const panel=$('milestonePanel');
      panel.innerHTML=`<section class="card" style="margin-top:18px"><div class="eyebrow">MILESTONES</div><h3>${esc(g.title)}</h3><div class="field"><label for="milestoneTitle">新しい中間目標</label><input id="milestoneTitle" maxlength="120" placeholder="中間目標を入力"></div><button class="primary" id="addMilestone">中間目標を追加</button><div style="margin-top:12px">${ms.map(m=>`<div class="entry"><div class="row"><input type="checkbox" data-ms-check="${esc(m.id)}" ${m.status==='completed'?'checked':''}><span>${esc(m.title)}</span><button class="tiny" data-ms-delete="${esc(m.id)}">削除</button></div></div>`).join('')||'<p class="page-intro">中間目標はまだありません。</p>'}</div></section>`;
      $('addMilestone').onclick=()=>{const title=$('milestoneTitle').value.trim();if(!title)return alert('中間目標を入力してね。');data.milestones=Array.isArray(data.milestones)?data.milestones:[];data.milestones.push({id:uid(),goalId,title,status:'active',createdAt:new Date().toISOString()});g.updatedAt=new Date().toISOString();logGoal(data,g,'milestone added');if(saveNow())renderPage('goals');};
      panel.querySelectorAll('[data-ms-check]').forEach(c=>c.onchange=()=>{const m=data.milestones.find(x=>x.id===c.dataset.msCheck);if(!m)return;const before=progressOf(g,data);m.status=c.checked?'completed':'active';m.completedAt=c.checked?new Date().toISOString():null;g.updatedAt=new Date().toISOString();logGoal(data,g,c.checked?'milestone completed':'milestone reopened',{progress:before});if(saveNow())renderPage('goals');});
      panel.querySelectorAll('[data-ms-delete]').forEach(x=>x.onclick=()=>{if(!confirm('この中間目標を削除する？'))return;const before=progressOf(g,data);data.milestones=data.milestones.filter(m=>m.id!==x.dataset.msDelete);g.updatedAt=new Date().toISOString();logGoal(data,g,'milestone deleted',{progress:before});if(saveNow())renderPage('goals');});
      panel.scrollIntoView({behavior:'smooth',block:'start'});
    }));
  }
  window.GoalsModule = { render, bind, progressOf, overall };
})();
