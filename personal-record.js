(()=>{'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let D;
const arr=k=>Array.isArray(D[k])?D[k]:[];
const dateKey=d=>{const x=new Date(d);return Number.isNaN(x.getTime())?'':new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(x);};
const monthKey=d=>String(d||'').slice(0,7);
const count=(xs,fn)=>xs.filter(fn).length;
function stats(){
 const goals=arr('goals').filter(x=>!['deleted','archived','cancelled'].includes(String(x.status||'').toLowerCase()));
 const goalDone=count(goals,x=>String(x.status||'').toLowerCase()==='completed');
 const plans=arr('plans'),planDone=count(plans,x=>x.status==='COMPLETED');
 const habits=arr('habits').filter(x=>x.status!=='deleted');
 const habitRecords=arr('habitRecords'),habitDone=count(habitRecords,x=>x.completed===true);
 const tasks=arr('tasks'),taskDone=count(tasks,x=>x.status==='COMPLETED');
 const journals=arr('journals'),reviews=arr('reviews'),growth=arr('growthRecords');
 const milestones=arr('milestones'),milestoneDone=count(milestones,x=>x.status==='completed');
 const rewards=D.rewards||{};
 return {goals,goalDone,plans,planDone,habits,habitRecords,habitDone,tasks,taskDone,journals,reviews,growth,milestones,milestoneDone,rewards};
}
function metric(label,value,sub){return '<article class="card"><div class="eyebrow">'+label+'</div><h3>'+value+'</h3><p>'+sub+'</p></article>';}
function monthData(){
 const now=new Date(),months=[];
 for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');months.push({key,label:(d.getMonth()+1)+'月'});}
 const s=stats();
 return months.map(m=>({...m,habits:count(s.habitRecords,x=>x.completed===true&&monthKey(x.date)===m.key),journals:count(s.journals,x=>monthKey(x.date)===m.key),growth:count(s.growth,x=>monthKey(x.date)===m.key)}));
}
function chart(){
 const rows=monthData(),max=Math.max(1,...rows.map(x=>x.habits+x.journals+x.growth));
 return '<div class="card"><div class="eyebrow">LAST 6 MONTHS</div><h3>月ごとの記録</h3><p>習慣達成・日記・成長記録の件数</p><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;align-items:end;height:154px;margin-top:18px">'+rows.map(x=>{const total=x.habits+x.journals+x.growth;const h=total?Math.max(5,Math.round(total/max*100)):3;return '<div style="display:flex;flex-direction:column;justify-content:end;align-items:center;height:100%;gap:5px"><b style="font:500 12px Cormorant Garamond,serif">'+total+'</b><div title="習慣 '+x.habits+' / 日記 '+x.journals+' / 成長 '+x.growth+'" style="height:'+h+'px;min-height:3px;width:100%;max-width:34px;background:var(--accent);opacity:'+(total?'.85':'.18')+'"></div><small style="font-size:9px;color:var(--muted)">'+x.label+'</small></div>';}).join('')+'</div><p style="margin-top:12px">棒の高さは、習慣達成・日記・成長記録の合計を表しているよ。</p></div>';
}
function render(Ddata){
 D=Ddata;const s=stats(),rate=s.goals.length?Math.round(s.goalDone/s.goals.length*100):0;
 return '<div class="eyebrow">YOUR PERSONAL RECORD</div><h1 class="page-title">個人記録</h1><p class="page-intro">積み重ねてきた行動と、これまでの成長を振り返る。</p>'+
 '<div class="section-head"><h2>全体の記録</h2><p>YOUR OVERVIEW</p></div><div class="cards">'+
 metric('GOALS',s.goalDone+' / '+s.goals.length,'達成した目標 · '+rate+'%')+
 metric('PLANS',s.planDone+' / '+s.plans.length,'完了した計画')+
 metric('HABITS',s.habitDone+' 回','習慣の達成記録')+
 metric('TASKS',s.taskDone+' / '+s.tasks.length,'完了したタスク')+
 metric('JOURNAL',s.journals.length+' 件','日々の日記')+
 metric('GROWTH RECORD',s.growth.length+' 件','成長の記録')+
 metric('MILESTONES',s.milestoneDone+' / '+s.milestones.length,'達成した節目')+
 metric('REWARDS',(Number(s.rewards.pointsBalance)||0)+' pt','現在のポイント · '+(Number(s.rewards.stampBalance)||0)+' スタンプ')+
 '</div><div class="section-head"><h2>成長の推移</h2><p>GROWTH CHART</p></div>'+chart()+
 '<div class="section-head"><h2>記録について</h2><p>DATA NOTES</p></div><div class="notice">ここに表示する数値は、現在アプリに保存されている記録から集計しているよ。過去に記録していない期間は、0件として表示されるよ。</div>';
}
window.PersonalRecordModule={render};
})();