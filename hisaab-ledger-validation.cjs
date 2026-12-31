const test=require('node:test');
const assert=require('node:assert/strict');
const {paise,formEntry,createLedger}=require('./hisaab-ledger.js');
const entry={kind:'receipt',site:'site-a',stageId:'stage-a',workerId:'',date:'2026-12-31',party:'Synthetic party',amount:'1.00',method:'cash'};
function mock(stage,original){
 const writes=[];
 const ref=(collection,id)=>({collection,id});
 const db={collection:collection=>({doc:id=>ref(collection,id)}),runTransaction:async action=>action({
  get:async ({collection})=>{const data=collection==='psHisaabStages'?stage:collection==='psHisaabEntries'?original:null;return {exists:!!data,data:()=>data}},
  update:(r,v)=>writes.push(['update',r,v]),set:(r,v)=>writes.push(['set',r,v]),
 })};
 const ledger=createLedger(db,()=>0,'synthetic-user',async()=>({exists:false}));
 return {ledger,writes};
}
test('money and account IDs reject accidental coercion',()=>{
 for(const value of [['1'],true,{toString:()=> '1'}])assert.throws(()=>paise(value),/amount/);
 for(const bad of [{site:['site-a']},{stageId:['stage-a']},{date:'0000-01-01'},{workDate:null}])
   assert.throws(()=>formEntry({...entry,...bad}));
 assert.equal(formEntry(entry).amountPaise,100);
});
test('receipt refuses corrupt stage counters before any writes',async()=>{
 for(const stage of [
  {site:'site-a',receivedPaise:-500,limitPaise:1000},
  {site:'site-a',receivedPaise:500,limitPaise:'1000'},
  {site:'site-a',receivedPaise:1000,limitPaise:500},
  {site:'site-a',receivedPaise:0,limitPaise:NaN},
 ]){
  const m=mock(stage,null);await assert.rejects(m.ledger.record('operation',entry));assert.deepEqual(m.writes,[]);
 }
 const m=mock({site:'site-a',receivedPaise:200,limitPaise:1000},null);
 assert.equal(await m.ledger.record('operation',entry),'saved');
 assert.equal(m.writes[0][2].receivedPaise,300);
});
test('reversal refuses wrong site and malformed original amounts',async()=>{
 const original={...formEntry(entry),createdBy:'synthetic-user'};
 for(const [stage,data] of [
 [{site:'other-site',receivedPaise:200,limitPaise:1000},original],
 [{site:'site-a',receivedPaise:200,limitPaise:1000},{...original,amountPaise:-50}],
 [{site:'site-a',receivedPaise:200,limitPaise:1000},{...original,amountPaise:'100'}],
 [{site:'site-a',receivedPaise:200,limitPaise:'1000'},original],
 [{site:'site-a',receivedPaise:200,limitPaise:1000},{...original,stageId:['stage-a']}],
 ]){
  const m=mock(stage,data);await assert.rejects(m.ledger.reverse('operation','Synthetic reason'));assert.deepEqual(m.writes,[]);
 }
 const m=mock({site:'site-a',receivedPaise:200,limitPaise:1000},original);
 assert.equal(await m.ledger.reverse('operation','Synthetic reason'),'saved');
 assert.equal(m.writes[0][2].receivedPaise,100);
});
