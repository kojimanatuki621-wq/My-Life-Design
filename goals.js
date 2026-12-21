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
  let editingId = null;
  let editingMilestoneId = null;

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
    const goals = [...(data.goals || [])].filter(g => g.status !== 'deleted').sort((a,b) => {
      const order = {high:0,medium:1,low:2};
      return (order[a.priority] ?? 1) - (order[b.priority] ?? 1) || String(a.title||'').localeCompare(String(b.title||''),'ja');
    });
    const pct = overall(data);
    const cards = goals.map(g => {
      const p = progressOf(g, data), ms = milestonesFor(data, g.id);
      const status = g.status || 'active';
      return `<article class="card goal-card" data-goal-card="${esc(g.id)}">
        <div class="card-top"><div><div class="eyebrow">${esc(g.category || 'UNCATEGORIZED')} · ${esc((g.goalLevel||'final').toUpperCase())}</div>
        <h3>${esc(g.title || 'Untitled goal')}</h3></div><strong style="font:500 25px 'Cormorant Garamond';color:var(--accent)">${p}%</strong></div>
        <p>${esc(g.purpose || '目的はまだ設定されていません。')}</p>
        <div class="progressline"><span style="width:${p}%"></span></div>
        <div class="row" style="justify-content:space-between;margin-top:10px"><small>${esc(status.toUpperCase())} · ${esc((g.priority||'medium').toUpperCase())} PRIORITY</small><small>${g.deadline ? 'DUE '+esc(g.deadline) : 'NO DEADLINE'}</small></div>
        ${g.progressType==='numeric' ? `<p style="margin-top:7px">${Number(g.currentValue)||0} / ${Number(g.targetValue)||0}</p>` : ''}
        <div class="row" style="margin-top:12px">
          <button class="tiny" data-goal-edit="${esc(g.id)}">EDIT</button>
          <button class="tiny" data-goal-milestones="${esc(g.id)}">MILESTONES (${ms.length})</button>
          ${status==='completed' ? '' : `<button class="tiny" data-goal-complete="${esc(g.id)}">MARK COMPLETE</button>`}
          ${status==='paused' ? `<button class="tiny" data-goal-resume="${esc(g.id)}">RESUME</button>` : `<button class="tiny" data-goal-pause="${esc(g.id)}">PAUSE</button>`}
          <button class="tiny" data-goal-delete="${esc(g.id)}">DELETE</button>
        </div></article>`;
    }).join('');
    return `<div class="eyebrow">TURN YOUR IDEALS INTO ACTION</div>
      <h1 class="page-title">GOALS.</h1>
      <p class="page-intro">理想を具体的な目標へ。小さな進捗も、確かな記録に。</p>
      <section class="hero" style="padding:20px;margin-bottom:18px">
        <div class="eyebrow">OVERALL GOAL PROGRESS</div>
        <div style="display:flex;align-items:baseline;gap:10px"><strong style="font:500 42px 'Cormorant Garamond';color:var(--accent)">${pct===null?'—':pct+'%'}</strong><span class="page-intro">${pct===null?'対象目標なし':activeGoals(data).length+' ACTIVE GOALS'}</span></div>
        <div class="progressline"><span style="width:${pct||0}%"></span></div>
      </section>
      <section class="card" style="margin-bottom:18px">
        <div class="eyebrow">${editingId ? 'EDIT GOAL' : 'CREATE A NEW GOAL'}</div>
        <div class="field"><label for="goalTitle">TITLE</label><input id="goalTitle" maxlength="120" placeholder="例：英検準1級に合格する"></div>
        <div class="field"><label for="goalCategory">CATEGORY</label><select id="goalCategory">${categories.map(c=>`<option value="${c}">${c}</option>`).join('')}<option value="CUSTOM">CUSTOM</option></select></div>
        <div class="field hidden" id="customCategoryWrap"><label for="goalCustomCategory">CUSTOM CATEGORY</label><input id="goalCustomCategory" maxlength="40" placeholder="カテゴリー名"></div>
        <div class="field"><label for="goalLevel">GOAL LEVEL</label><select id="goalLevel"><option value="final">FINAL GOAL</option><option value="milestone">MILESTONE</option></select></div>
        <div class="field"><label for="goalPurpose">PURPOSE（任意）</label><textarea id="goalPurpose" rows="2" placeholder="なぜ達成したい？"></textarea></div>
        <div class="field"><label for="goalProgressType">PROGRESS METHOD</label><select id="goalProgressType"><option value="milestone">MILESTONE（中間目標の達成数）</option><option value="numeric">NUMERIC（数値）</option><option value="manual">MANUAL（手動）</option></select></div>
        <div class="row" id="numericFields"><div class="field" style="flex:1"><label for="goalCurrent">CURRENT VALUE</label><input id="goalCurrent" type="number" min="0" step="any" value="0"></div><div class="field" style="flex:1"><label for="goalTarget">TARGET VALUE</label><input id="goalTarget" type="number" min="0" step="any" placeholder="目標値"></div></div>
        <div class="field hidden" id="manualField"><label for="goalManual">PROGRESS %</label><input id="goalManual" type="number" min="0" max="100" value="0"></div>
        <div class="row"><div class="field" style="flex:1"><label for="goalDeadline">DEADLINE（任意）</label><input id="goalDeadline" type="date"></div><div class="field" style="flex:1"><label for="goalPriority">PRIORITY</label><select id="goalPriority"><option value="high">HIGH</option><option value="medium" selected>MEDIUM</option><option value="low">LOW</option></select></div></div>
        <div class="row"><button class="primary" id="goalSave">${editingId?'UPDATE GOAL':'ADD GOAL'}</button><button class="secondary ${editingId?'':'hidden'}" id="goalCancel">CANCEL</button></div>
        <p class="page-intro" style="margin:10px 0 0">FINAL GOALの正式達成時のみ、報酬ポイントの対象になる設計だよ。</p>
      </section>
      <div class="section-head"><h2>Your goals</h2><p>${goals.length} TOTAL</p></div>
      <div class="cards">${cards || '<div class="card"><p>まだ目標はありません。最初の目標を登録してみよう。</p></div>'}</div>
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
        purpose: $('goalPurpose').value.trim(), progressType: type.value,
        currentValue: Number($('goalCurrent').value)||0, targetValue: Number($('goalTarget').value)||0,
        progressValue: Math.max(0,Math.min(100,Number($('goalManual').value)||0)),
        deadline: $('goalDeadline').value || null, priority: $('goalPriority').value,
        status: existing?.status || 'active', weight: existing?.weight || 1,
        createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      if (existing) Object.assign(existing,g); else data.goals.push(g);
      if (saveNow()) { editingId=null; renderPage('goals'); } else alert('保存を確認できなかったよ。入力内容を確認してね。');
    });
    document.querySelectorAll('[data-goal-edit]').forEach(b => b.addEventListener('click', () => {
      const g=data.goals.find(x=>x.id===b.dataset.goalEdit); if(!g)return;
      editingId=g.id; renderPage('goals');
      $('goalTitle').value=g.title||''; $('goalCategory').value=categories.includes(g.category)?g.category:'CUSTOM';
      if($('goalCategory').value==='CUSTOM'){$('customCategoryWrap').classList.remove('hidden');$('goalCustomCategory').value=g.category||'';}
      $('goalLevel').value=g.goalLevel||'final'; $('goalPurpose').value=g.purpose||'';
      $('goalProgressType').value=g.progressType||'milestone'; $('goalProgressType').dispatchEvent(new Event('change'));
      $('goalCurrent').value=g.currentValue??0; $('goalTarget').value=g.targetValue??''; $('goalManual').value=g.progressValue??0;
      $('goalDeadline').value=g.deadline||''; $('goalPriority').value=g.priority||'medium';
      $('goalSave').textContent='UPDATE GOAL'; window.scrollTo({top:0,behavior:'smooth'});
    }));
    document.querySelectorAll('[data-goal-complete]').forEach(b=>b.addEventListener('click',()=>{
      const g=data.goals.find(x=>x.id===b.dataset.goalComplete);if(!g||!confirm('この目標を正式に達成済みにする？'))return;
      g.status='completed';g.completedAt=new Date().toISOString();g.progressValue=100;
      if(g.goalLevel==='final'&&!g.rewardEventId){data.rewards=data.rewards||{};data.rewards.pointsBalance=(Number(data.rewards.pointsBalance)||0)+10;data.rewards.events=Array.isArray(data.rewards.events)?data.rewards.events:[];g.rewardEventId=uid();data.rewards.events.push({id:g.rewardEventId,type:'final-goal-completed',goalId:g.id,points:10,createdAt:new Date().toISOString()});}
      if(saveNow())renderPage('goals');
    }));
    document.querySelectorAll('[data-goal-pause],[data-goal-resume]').forEach(b=>b.addEventListener('click',()=>{
      const g=data.goals.find(x=>x.id===(b.dataset.goalPause||b.dataset.goalResume));if(!g)return;
      g.status=b.dataset.goalPause?'paused':'active';g.updatedAt=new Date().toISOString();if(saveNow())renderPage('goals');
    }));
    document.querySelectorAll('[data-goal-delete]').forEach(b=>b.addEventListener('click',()=>{
      const g=data.goals.find(x=>x.id===b.dataset.goalDelete);if(!g||!confirm('この目標をゴミ箱へ移動する？'))return;
      data.trash=Array.isArray(data.trash)?data.trash:[];data.trash.push({...g,originalStatus:g.status||'active',trashType:'goal',deletedAt:new Date().toISOString()});g.status='deleted';g.deletedAt=new Date().toISOString();
      if(saveNow())renderPage('goals');
    }));
    document.querySelectorAll('[data-goal-milestones]').forEach(b=>b.addEventListener('click',()=>{
      const goalId=b.dataset.goalMilestones, g=data.goals.find(x=>x.id===goalId);if(!g)return;
      const ms=milestonesFor(data,goalId);
      const panel=$('milestonePanel');
      panel.innerHTML=`<section class="card" style="margin-top:18px"><div class="eyebrow">MILESTONES</div><h3>${esc(g.title)}</h3><div class="field"><label for="milestoneTitle">NEW MILESTONE</label><input id="milestoneTitle" maxlength="120" placeholder="中間目標を入力"></div><button class="primary" id="addMilestone">ADD MILESTONE</button><div style="margin-top:12px">${ms.map(m=>`<div class="entry"><div class="row"><input type="checkbox" data-ms-check="${esc(m.id)}" ${m.status==='completed'?'checked':''}><span>${esc(m.title)}</span><button class="tiny" data-ms-delete="${esc(m.id)}">DELETE</button></div></div>`).join('')||'<p class="page-intro">中間目標はまだありません。</p>'}</div></section>`;
      $('addMilestone').onclick=()=>{const title=$('milestoneTitle').value.trim();if(!title)return alert('中間目標を入力してね。');data.milestones=Array.isArray(data.milestones)?data.milestones:[];data.milestones.push({id:uid(),goalId,title,status:'active',createdAt:new Date().toISOString()});if(saveNow())renderPage('goals');};
      panel.querySelectorAll('[data-ms-check]').forEach(c=>c.onchange=()=>{const m=data.milestones.find(x=>x.id===c.dataset.msCheck);if(!m)return;m.status=c.checked?'completed':'active';m.completedAt=c.checked?new Date().toISOString():null;if(saveNow())renderPage('goals');});
      panel.querySelectorAll('[data-ms-delete]').forEach(x=>x.onclick=()=>{if(!confirm('この中間目標を削除する？'))return;data.milestones=data.milestones.filter(m=>m.id!==x.dataset.msDelete);if(saveNow())renderPage('goals');});
      panel.scrollIntoView({behavior:'smooth',block:'start'});
    }));
  }
  window.GoalsModule = { render, bind, progressOf, overall };
})();
