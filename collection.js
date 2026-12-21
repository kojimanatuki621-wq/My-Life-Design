/* MY LIFE DESIGN — COLLECTION */
(()=>{'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||'c-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const categories=[['music','MUSIC','音楽'],['books','BOOKS','本'],['movies','MOVIES','映画・映像'],['others','OTHERS','その他']];
let active='all',editingId=null,query='',ratingFilter='all',tagFilter='';
function ensure(d){if(!Array.isArray(d.collection))d.collection=[];if(!Array.isArray(d.trash))d.trash=[];}
function render(d){ensure(d);const items=d.collection.slice().sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||''));
const editing=editingId?items.find(x=>x.id===editingId):null;
const filtered=items.filter(x=>(active==='all'||x.category===active)&&(!query||JSON.stringify(x).toLowerCase().includes(query.toLowerCase()))&&(ratingFilter==='all'||String(x.rating||0)===ratingFilter)&&(!tagFilter||(x.tags||[]).includes(tagFilter)));
const tabs=[['all','ALL','すべて'],...categories].map(([k,en,ja])=>'<button class="'+(active===k?'primary':'secondary')+'" data-c-tab="'+k+'" style="flex:1;min-width:105px"><span style="display:block;font:500 12px Cormorant Garamond,serif;letter-spacing:.1em">'+en+'</span>'+ja+'</button>').join('');
const field=(id,label,type='text',value='',placeholder='')=>'<div class="field"><label for="c-'+id+'">'+label+'</label><input id="c-'+id+'" type="'+type+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" '+(id==='title'?'maxlength="120"':'')+'></div>';
const selected=editing?.category||'music';
const form='<section class="card"><div class="eyebrow">SAVE WHAT YOU LOVE</div><h3>'+(editing?'コレクションを編集':'好きなものを追加')+'</h3>'+
field('title','名前・タイトル','text',editing?.title||'','作品名・曲名など')+
'<div class="field"><label for="c-category">カテゴリー</label><select id="c-category">'+categories.map(([k,en,ja])=>'<option value="'+k+'" '+(selected===k?'selected':'')+'>'+ja+' / '+en+'</option>').join('')+'</select></div>'+
field('creator','作者・アーティスト','text',editing?.creator||'','アーティスト名・著者名など')+
'<div class="field"><label for="c-rating">お気に入り度</label><select id="c-rating">'+[0,1,2,3,4,5].map(n=>'<option value="'+n+'" '+(Number(editing?.rating||0)===n?'selected':'')+'>'+(n?n+' / 5':'未設定')+'</option>').join('')+'</select></div>'+
field('tags','タグ（カンマ区切り）','text',(editing?.tags||[]).join(', '),'例：お気に入り、作業用、再読')+
'<div class="field"><label for="c-notes">感想・好きな理由</label><textarea id="c-notes" rows="4" maxlength="5000" placeholder="どこが好き？ どんな気持ちになる？">'+esc(editing?.notes||'')+'</textarea></div>'+
field('imageUrl','画像URL（任意）','url',editing?.imageUrl||'','https://...')+
'<div class="row"><button class="primary" id="c-save">'+(editing?'変更を保存':'コレクションに追加')+'</button><button class="secondary '+(editing?'':'hidden')+'" id="c-cancel">キャンセル</button></div></section>';
const cards=filtered.length?filtered.map(x=>'<article class="entry">'+(x.imageUrl?'<img src="'+esc(x.imageUrl)+'" alt="" loading="lazy" style="width:100%;max-height:190px;object-fit:cover;margin:4px 0 10px" onerror="this.style.display=\'none\'">':'')+'<time>'+esc((categories.find(c=>c[0]===x.category)||categories[3])[2])+' · '+esc((x.rating?('★'.repeat(x.rating)+'☆'.repeat(5-x.rating)):'お気に入り度未設定'))+'</time><h3>'+esc(x.title)+'</h3>'+(x.creator?'<p>'+esc(x.creator)+'</p>':'')+(x.notes?'<p>'+esc(x.notes)+'</p>':'')+(x.tags?.length?'<small>'+x.tags.map(t=>'#'+esc(t)).join('　')+'</small>':'')+'<div class="entry-actions"><button class="tiny" data-c-edit="'+esc(x.id)+'">編集</button><button class="tiny" data-c-delete="'+esc(x.id)+'">ゴミ箱へ移動</button></div></article>').join(''):'<p class="page-intro">まだ登録がありません。好きなものをひとつ残してみよう。</p>';
const allTags=[...new Set(items.flatMap(x=>x.tags||[]))].sort();
return '<div class="eyebrow">COLLECT WHAT INSPIRES YOU</div><h1 class="page-title">コレクション</h1><p class="page-intro">好きなもの、心に残ったもの、自分を形づくるものを集める。</p><div class="row" style="gap:7px;margin:14px 0 20px">'+tabs+'</div>'+form+
'<div class="section-head"><h2>MY COLLECTION</h2><p>'+filtered.length+' / '+items.length+' 件</p></div><section class="card"><div class="field"><label for="c-search">キーワード検索</label><input id="c-search" value="'+esc(query)+'" placeholder="タイトル・作者・感想・タグ"></div><div class="row"><label class="tiny">お気に入り度 <select id="c-rating-filter"><option value="all">すべて</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(ratingFilter===String(n)?'selected':'')+'>'+n+' / 5</option>').join('')+'</select></label><label class="tiny">タグ <select id="c-tag-filter"><option value="">すべて</option>'+allTags.map(t=>'<option '+(tagFilter===t?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label></div>'+cards+'</section>'+
'<section class="card" style="margin-top:18px"><div class="eyebrow">RECOVERY</div><h3>削除したアイテム</h3>'+d.trash.filter(t=>t.trashType==='collection').map(t=>'<div class="entry"><b>'+esc(t.title||'タイトルなし')+'</b><p>'+esc(t.creator||'')+'</p><button class="tiny" data-c-restore="'+esc(t.id)+'">復元</button></div>').join('')+'</section>';
}
function bind(d,save,go){ensure(d);
document.querySelectorAll('[data-c-tab]').forEach(b=>b.onclick=()=>{active=b.dataset.cTab;go('collection');});
document.getElementById('c-save')?.addEventListener('click',()=>{const title=document.getElementById('c-title').value.trim();if(!title){alert('名前・タイトルを入力してね。');return;}const old=editingId?d.collection.find(x=>x.id===editingId):null;const tags=document.getElementById('c-tags').value.split(',').map(x=>x.trim()).filter(Boolean);const item={...(old||{}),id:old?.id||uid(),title,category:document.getElementById('c-category').value,creator:document.getElementById('c-creator').value.trim(),rating:Number(document.getElementById('c-rating').value)||0,tags,notes:document.getElementById('c-notes').value.trim(),imageUrl:document.getElementById('c-imageUrl').value.trim(),createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};if(old)Object.assign(old,item);else d.collection.push(item);if(save()){editingId=null;go('collection');}});
document.getElementById('c-cancel')?.addEventListener('click',()=>{editingId=null;go('collection');});
document.querySelectorAll('[data-c-edit]').forEach(b=>b.onclick=()=>{editingId=b.dataset.cEdit;go('collection');window.scrollTo({top:0,behavior:'smooth'});});
document.querySelectorAll('[data-c-delete]').forEach(b=>b.onclick=()=>{const i=d.collection.findIndex(x=>x.id===b.dataset.cDelete);if(i<0||!confirm('このアイテムをゴミ箱へ移動する？'))return;const x=d.collection.splice(i,1)[0];d.trash.push({...x,id:uid(),originalId:x.id,trashType:'collection',deletedAt:new Date().toISOString()});if(save())go('collection');});
document.querySelectorAll('[data-c-restore]').forEach(b=>b.onclick=()=>{const i=d.trash.findIndex(x=>x.id===b.dataset.cRestore&&x.trashType==='collection');if(i<0)return;const x=d.trash.splice(i,1)[0];x.id=x.originalId||uid();delete x.originalId;delete x.trashType;delete x.deletedAt;d.collection.push(x);if(save())go('collection');});
document.getElementById('c-search')?.addEventListener('input',e=>{query=e.target.value;const pos=e.target.selectionStart;go('collection');const n=document.getElementById('c-search');n?.focus();n?.setSelectionRange(pos,pos);});
document.getElementById('c-rating-filter')?.addEventListener('change',e=>{ratingFilter=e.target.value;go('collection');});
document.getElementById('c-tag-filter')?.addEventListener('change',e=>{tagFilter=e.target.value;go('collection');});
}
window.CollectionModule={render,bind};
})();