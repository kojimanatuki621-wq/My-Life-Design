/* MY LIFE DESIGN — JOURNAL & REFLECTION */
(()=>{'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||'j-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const kinds={daily:{label:'DAILY JOURNAL',ja:'日々の日記',array:'journals'},review:{label:'WEEKLY / MONTHLY REVIEW',ja:'定期レビュー',array:'reviews'},analysis:{label:'SELF ANALYSIS',ja:'自己分析',array:'selfAnalysis'},growth:{label:'GROWTH RECORD',ja:'成長記録',array:'growthRecords'}};
let active='daily',editingId=null,filter='',tagFilter='',fromDate='',toDate='',favoritesOnly=false,saveTimer=null,formState='idle',flushCurrent=()=>{};
document.addEventListener('click',e=>{if(e.target.closest('.navbtn,[data-go]'))flushCurrent();},true);
function ensure(d){for(const k of ['journals','reviews','selfAnalysis','growthRecords','editHistory','trash'])if(!Array.isArray(d[k]))d[k]=[];}
function fields(kind,x={}) {
 if(kind==='daily')return [
 ['date','日付','date',String(x.date||today()).slice(0,10)],['title','タイトル（任意）','text',x.title||''],['body','自由記述','textarea',x.body||''],
 ['today','TODAY｜今日あったこと','textarea',x.today||''],['thoughts','THOUGHTS｜考えたこと','textarea',x.thoughts||''],
 ['feelings','FEELINGS｜感じたこと','textarea',x.feelings||''],['discoveries','DISCOVERIES｜気づき・発見','textarea',x.discoveries||''],
 ['gratitude','GRATITUDE｜感謝したこと','textarea',x.gratitude||''],['tomorrow','TOMORROW｜明日に向けて','textarea',x.tomorrow||''],
 ['tags','タグ（カンマ区切り）','text',(x.tags||[]).join(', ')],['category','カテゴリー','select',x.category||'日常']
 ];
 if(kind==='review')return [
 ['period','振り返りの種類','select',x.period||'WEEKLY'],['date','対象期間の開始日','date',x.date||today()],['title','タイトル（任意）','text',x.title||''],
 ['highlights','よかったこと・達成したこと','textarea',x.highlights||''],['challenges','難しかったこと・課題','textarea',x.challenges||''],
 ['learning','学んだこと・気づき','textarea',x.learning||''],['goals','目標の進捗・振り返り','textarea',x.goals||''],
 ['next','次の期間に取り組むこと','textarea',x.next||''],['notes','自由メモ','textarea',x.notes||'']
 ];
 if(kind==='analysis')return [
 ['date','記録日','date',x.date||today()],['title','テーマ・タイトル','text',x.title||''],
 ['strengths','自分の強み','textarea',x.strengths||''],['challenges','課題・苦手なこと','textarea',x.challenges||''],
 ['values','大切にしていること','textarea',x.values||''],['patterns','思考・行動の傾向','textarea',x.patterns||''],
 ['insights','新しく気づいたこと','textarea',x.insights||''],['notes','自由メモ','textarea',x.notes||'']
 ];
 return [
 ['date','記録日','date',x.date||today()],['title','成長・変化のテーマ','text',x.title||''],
 ['description','どんな変化があった？','textarea',x.description||''],['evidence','具体的な経験・根拠','textarea',x.evidence||''],
 ['next','次に伸ばしたいこと','textarea',x.next||''],['goalId','関連する目標（任意）','select',x.goalId||'']
 ];
}
function val(id){const el=document.getElementById('j-'+id);return el?el.value.trim():'';}
function readForm(kind){const out={};for(const [id] of fields(kind))out[id]=val(id);if(kind==='daily')out.tags=out.tags.split(',').map(x=>x.trim()).filter(Boolean);if(kind==='daily')out.favorite=!!document.getElementById('j-favorite')?.checked;return out;}
function meaningful(kind,x){return Object.entries(x).some(([k,v])=>!['date','period','category','favorite','tags','goalId'].includes(k)&&(Array.isArray(v)?v.length:v));}
function render(d){ensure(d);const x=editingId?(d[kinds[active].array]||[]).find(v=>v.id===editingId)||{}:{};const list=(d[kinds[active].array]||[]).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
const form=fields(active,x).map(([id,label,type,value])=>{
 let input='';
 if(type==='textarea')input='<textarea id="j-'+id+'" rows="'+(id==='body'?6:3)+'" maxlength="5000" placeholder="自由に書いてみよう…">'+esc(value)+'</textarea>';
 else if(type==='select'&&id==='category')input='<select id="j-'+id+'">'+['日常','学校・学び','人間関係','趣味・創作','将来','その他'].map(v=>'<option '+(value===v?'selected':'')+'>'+v+'</option>').join('')+'</select>';
 else if(type==='select'&&id==='period')input='<select id="j-'+id+'"><option value="WEEKLY" '+(value==='WEEKLY'?'selected':'')+'>週間レビュー</option><option value="MONTHLY" '+(value==='MONTHLY'?'selected':'')+'>月間レビュー</option></select>';
 else if(type==='select'&&id==='goalId')input='<select id="j-'+id+'"><option value="">関連付けない</option>'+(d.goals||[]).filter(g=>!['deleted','archived'].includes(g.status)).map(g=>'<option value="'+esc(g.id)+'" '+(value===g.id?'selected':'')+'>'+esc(g.title)+'</option>').join('')+'</select>';
 else input='<input id="j-'+id+'" type="'+type+'" value="'+esc(value)+'" '+(id==='title'?'maxlength="120"':'')+'>';
 return '<div class="field"><label for="j-'+id+'">'+label+'</label>'+input+'</div>';
 }).join('');
const heading=kinds[active];
const records=list.filter(e=>(!favoritesOnly||e.favorite)&&(!tagFilter||((e.tags||[]).includes(tagFilter)))&&(!fromDate||String(e.date||'')>=fromDate)&&(!toDate||String(e.date||'')<=toDate)&&(!filter||JSON.stringify(e).toLowerCase().includes(filter.toLowerCase())));
const tabs=Object.entries(kinds).map(([k,v])=>'<button class="'+(active===k?'primary':'secondary')+'" data-jtab="'+k+'" style="flex:1;min-width:120px"><span style="display:block;font:500 13px Cormorant Garamond,serif">'+v.label+'</span>'+v.ja+'</button>').join('');
const title=active==='daily'?'今日の記録':active==='review'?'期間を振り返る':active==='analysis'?'自分を分析する':'成長を残す';
return '<div class="eyebrow">JOURNAL & REFLECTION</div><h1 class="page-title">日記と振り返り</h1><p class="page-intro">日々の記録を、自分を理解し成長を振り返るための資産にする。</p><div class="row" style="gap:7px;margin:14px 0 20px">'+tabs+'</div>'+
'<section class="card"><div class="eyebrow">'+heading.label+'</div><h3>'+title+'</h3>'+form+
(active==='daily'?'<div class="field"><label><input id="j-favorite" type="checkbox" '+(x.favorite?'checked':'')+'> お気に入りに登録</label></div>':'')+
'<div class="row"><button class="primary" id="j-save">'+(editingId?'変更を保存':'記録を保存')+'</button><button class="secondary '+(editingId?'':'hidden')+'" id="j-cancel">編集をやめる</button><span id="j-save-state" style="font-size:10px;color:var(--muted)">'+(formState==='saved'?'保存済み':'入力内容は自動保存')+'</span></div></section>'+
'<div class="section-head"><h2>記録一覧</h2><p>'+records.length+' 件</p></div><section class="card"><div class="field"><label for="j-search">キーワード検索</label><input id="j-search" value="'+esc(filter)+'" placeholder="タイトル・本文・タグなど"></div><div class="row"><label class="tiny">開始日 <input id="j-from" type="date" value="'+esc(fromDate)+'"></label><label class="tiny">終了日 <input id="j-to" type="date" value="'+esc(toDate)+'"></label><label class="tiny"><input id="j-fav-filter" type="checkbox" '+(favoritesOnly?'checked':'')+'> お気に入りのみ</label></div>'+
'<div class="field"><label for="j-tag-filter">タグで絞り込む</label><select id="j-tag-filter"><option value="">すべてのタグ</option>'+[...new Set(list.flatMap(e=>e.tags||[]))].sort().map(t=>'<option '+(tagFilter===t?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></div>'+
(records.length?records.map(e=>'<article class="entry"><time>'+esc(e.date||'')+(active==='review'?' · '+(e.period==='MONTHLY'?'月間':'週間'):'')+'</time><h3>'+esc(e.title||e.body?.slice(0,32)||'タイトルなし')+(e.favorite?'　<small>★</small>':'')+'</h3><p>'+esc(summary(e,active))+'</p>'+(e.tags?.length?'<small>'+e.tags.map(t=>'#'+esc(t)).join('　')+'</small>':'')+'<div class="entry-actions"><button class="tiny" data-j-edit="'+esc(e.id)+'">編集</button>'+(active==='daily'?'<button class="tiny" data-j-fav="'+esc(e.id)+'">'+(e.favorite?'お気に入り解除':'お気に入り')+'</button>':'')+'<button class="tiny" data-j-delete="'+esc(e.id)+'">ゴミ箱へ移動</button></div></article>').join(''):'<p class="page-intro">まだ記録はありません。最初の一件を残してみよう。</p>')+'</section>'+
'<section class="card" style="margin-top:18px"><div class="eyebrow">RECOVERY</div><h3>削除した記録</h3>'+d.trash.filter(t=>t.trashType==='journal-'+active).map(t=>'<div class="entry"><b>'+esc(t.title||'タイトルなし')+'</b><p>'+esc(t.date||'')+'</p><button class="tiny" data-j-restore="'+esc(t.id)+'">復元</button></div>').join('')+'</section>';
}
function summary(e,k){const keys=k==='daily'?['body','thoughts','discoveries','today']:k==='review'?['highlights','challenges','learning']:k==='analysis'?['strengths','insights','patterns']:['description','evidence','next'];return keys.map(x=>e[x]).filter(Boolean).join(' · ').slice(0,220);}
function bind(d,save,go){ensure(d);
document.querySelectorAll('[data-jtab]').forEach(b=>b.onclick=()=>{active=b.dataset.jtab;editingId=null;formState='idle';go('journal');});
const arr=()=>d[kinds[active].array];
const saveRecord=(final=false)=>{const x=readForm(active);if(!meaningful(active,x)){if(final)alert('内容をひとつ以上入力してね。');return;}let old=editingId?arr().find(e=>e.id===editingId):null;if(!old&&!final&&x.date===today()&&!x.title&&!x.body&&active==='daily'&&!meaningful(active,x))return;
const item={...(old||{}),...x,id:old?.id||editingId||uid(),date:x.date||today(),createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),status:final?'saved':'draft'};
if(old)Object.assign(old,item);else arr().push(item);if(!old)editingId=item.id;
if(final){d.editHistory=d.editHistory||[];d.editHistory.push({id:uid(),type:'JOURNAL_'+active.toUpperCase(),recordId:item.id,title:item.title||item.body?.slice(0,40)||kinds[active].ja,action:old&&old.status!=='draft'?'updated':'created',at:new Date().toISOString()});}
if(save()){formState='saved';const s=document.getElementById('j-save-state');if(s)s.textContent=final?'保存済み':'自動保存済み';if(final){editingId=null;go('journal');}}else{formState='error';const s=document.getElementById('j-save-state');if(s)s.textContent='保存エラー · 入力内容は保持中';}
};
flushCurrent=()=>{clearTimeout(saveTimer);saveRecord(false);};
document.querySelectorAll('#app input,#app textarea,#app select').forEach(el=>{if(el.id.startsWith('j-')&&!['j-search','j-from','j-to','j-fav-filter','j-tag-filter'].includes(el.id)){el.addEventListener('input',()=>{formState='typing';const s=document.getElementById('j-save-state');if(s)s.textContent='保存中…';clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveRecord(false),700);});el.addEventListener('change',()=>{clearTimeout(saveTimer);saveRecord(false);});}});
document.getElementById('j-save')?.addEventListener('click',()=>{clearTimeout(saveTimer);saveRecord(true);});
document.getElementById('j-cancel')?.addEventListener('click',()=>{clearTimeout(saveTimer);editingId=null;formState='idle';go('journal');});
document.querySelectorAll('[data-j-edit]').forEach(b=>b.onclick=()=>{clearTimeout(saveTimer);editingId=b.dataset.jEdit;formState='idle';go('journal');window.scrollTo({top:0,behavior:'smooth'});});
document.querySelectorAll('[data-j-delete]').forEach(b=>b.onclick=()=>{const e=arr().find(x=>x.id===b.dataset.jDelete);if(!e||!confirm('この記録をゴミ箱へ移動する？'))return;d.trash.push({...e,id:uid(),originalId:e.id,trashType:'journal-'+active,deletedAt:new Date().toISOString()});const a=arr();const i=a.findIndex(x=>x.id===e.id);if(i>=0)a.splice(i,1);if(save())go('journal');});
document.querySelectorAll('[data-j-restore]').forEach(b=>b.onclick=()=>{const i=d.trash.findIndex(x=>x.id===b.dataset.jRestore);if(i<0)return;const t=d.trash.splice(i,1)[0];const restored={...t,id:t.originalId||uid()};delete restored.originalId;delete restored.trashType;delete restored.deletedAt;d[kinds[active].array].push(restored);if(save())go('journal');});
document.querySelectorAll('[data-j-fav]').forEach(b=>b.onclick=()=>{const e=arr().find(x=>x.id===b.dataset.jFav);if(!e)return;e.favorite=!e.favorite;e.updatedAt=new Date().toISOString();if(save())go('journal');});
document.getElementById('j-search')?.addEventListener('input',e=>{filter=e.target.value;const pos=e.target.selectionStart;go('journal');const n=document.getElementById('j-search');n?.focus();n?.setSelectionRange(pos,pos);});
document.getElementById('j-from')?.addEventListener('change',e=>{fromDate=e.target.value;go('journal');});
document.getElementById('j-to')?.addEventListener('change',e=>{toDate=e.target.value;go('journal');});
document.getElementById('j-fav-filter')?.addEventListener('change',e=>{favoritesOnly=e.target.checked;go('journal');});
document.getElementById('j-tag-filter')?.addEventListener('change',e=>{tagFilter=e.target.value;go('journal');});
}
window.JournalModule={render,bind};
})();