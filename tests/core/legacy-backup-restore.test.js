import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = {};
await import("../../legacy-backup-restore.js");
const { restore, recover } = globalThis.window.LegacyBackupRestoreService;
function setup(overrides = {}) {
 const state={data:"old-data",media:["old-image"],journal:null,exported:false};
 const options={
  validate:()=>({valid:true,errors:[]}),prepareData:v=>({...v,prepared:true}),
  readData:()=>state.data,readMedia:async()=>[...state.media],decodeMedia:v=>[...v],
  exportCurrent:async()=>{state.exported=true;return true;},writeData:async v=>{state.data=v;},
  replaceMedia:async v=>{state.media=[...v];},writeJournal:async v=>{state.journal=structuredClone(v);},
  commitMediaAndJournal:async(media,journal)=>{state.media=[...media];state.journal=structuredClone(journal);},
  clearJournal:async()=>{state.journal=null;},readJournal:async()=>state.journal,...overrides
 };
 return {state,options};
}
test("restores and clears durable journal",async()=>{
 const a=setup();const result=await restore({data:{title:"new"},media:["new-image"]},a.options);
 assert.deepEqual(result,{restored:true,mediaCount:1});assert.equal(a.state.data,JSON.stringify({title:"new",prepared:true}));
 assert.deepEqual(a.state.media,["new-image"]);assert.equal(a.state.journal,null);
});
test("startup recovery rolls back PREPARED journal",async()=>{
 const a=setup();a.state.data="new-data";a.state.journal={id:"active-restore",phase:"PREPARED",previousData:"old-data",nextData:"new-data",previousMedia:["old-image"],nextMedia:["new-image"]};
 assert.deepEqual(await recover(a.options),{recovered:true,action:"rolled-back"});assert.equal(a.state.data,"old-data");assert.deepEqual(a.state.media,["old-image"]);assert.equal(a.state.journal,null);
});
test("startup recovery completes MEDIA_COMMITTED journal",async()=>{
 const a=setup();a.state.journal={id:"active-restore",phase:"MEDIA_COMMITTED",previousData:"old-data",nextData:"new-data",previousMedia:["old-image"],nextMedia:["new-image"]};
 assert.deepEqual(await recover(a.options),{recovered:true,action:"completed"});assert.equal(a.state.data,"new-data");assert.equal(a.state.journal,null);
});
test("refuses malformed journal without deleting it",async()=>{
 const a=setup();a.state.journal={id:"unexpected",phase:"UNKNOWN"};await assert.rejects(recover(a.options),/形式が不正/);assert.ok(a.state.journal);
});
test("rolls back when media commit fails",async()=>{
 const a=setup({commitMediaAndJournal:async()=>{throw new Error("quota");}});
 await assert.rejects(restore({data:{},media:[]},a.options),/変更前のデータへ戻しました/);
 assert.equal(a.state.data,"old-data");assert.deepEqual(a.state.media,["old-image"]);assert.equal(a.state.journal,null);
});
