const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('./hisaab-app.js'),'utf8');
const handler=source.slice(source.indexOf("function recoveryType(op)"),source.indexOf("function showRecovery(){"))+
 source.slice(source.indexOf("$('saveReview').onclick=async()=>{"),source.indexOf('function periodInput()'));
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
function mock({type='entry',holdPrepare=false,holdWrite=false,holdLoad=false}={}){
 const prep=deferred(),write=deferred(),load=deferred(),calls=[],nodes={};
 function services(tag){const send=(fn,args)=>{calls.push([tag,fn,...args]);return holdWrite&&tag==='old'?write.promise:Promise.resolve('saved')};const service=Object.fromEntries(['record','reverse','create','createWorker','editWorker','mark','correct'].map(fn=>[fn,(...args)=>send(fn,args)]));return {ledger:service,workRegister:service,sitesService:service}}
 function recovery(tag){return {prepare(type,id,payload,active){calls.push([tag,'prepare',type,id]);return holdPrepare&&tag==='old'?prep.promise:Promise.resolve(id)},clear(id){calls.push([tag,'clear',id])}}}
 function node(id){return nodes[id]??={value:'',disabled:false,close(){calls.push(['ui','close'])}}}
 const raw={synthetic:true},op=type==='markWork'?{markWork:true,raw}:type==='workCorrection'?{workCorrection:true,raw,reason:'Synthetic',revision:0}:{raw};
 const ctx={serial:1,user:{uid:'old'},auth:{currentUser:{uid:'old'}},pending:op,operationId:'old-op',busy:false,...services('old'),recovery:recovery('old'),$:node,text:(id,s)=>calls.push(['ui','text',id,s]),msg:s=>calls.push(['ui','msg',s]),showRecovery:()=>calls.push(['ui','showRecovery']),load:()=>holdLoad?load.promise:Promise.resolve(),tr:s=>s.split('|')[0],T:{saved:'Saved',error:'Error'}};
 vm.runInNewContext(handler,ctx);
 const replace=(uid='new')=>Object.assign(ctx,{serial:ctx.serial+1,user:{uid},auth:{currentUser:{uid}},pending:{raw:{next:true}},operationId:'new-op',busy:true,...services('new'),recovery:recovery('new')});
 return {ctx,node,calls,prep,write,load,replace};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
for(const type of ['entry','markWork','workCorrection'])test('account change during preparation never dispatches old '+type,async()=>{
 const m=mock({type,holdPrepare:true});
 const result=m.node('saveReview').onclick();
 m.replace();const before=m.calls.length;
 m.prep.resolve('old-op');await result;
 assert.deepEqual(m.calls.slice(before),[],'no old operation or UI callback may affect replacement session');
 assert.equal(m.ctx.operationId,'new-op');assert.equal(m.ctx.busy,true);
 assert.equal(m.node('saveReview').disabled,true);assert.equal(m.node('cancelReview').disabled,true);
});
test('same account re-login while write pending cannot clear new draft or UI',async()=>{
 const m=mock({holdWrite:true});const result=m.node('saveReview').onclick();await flush();
 assert.equal(m.calls.filter(c=>c[0]==='old'&&c[1]==='record').length,1);
 m.replace('old');const before=m.calls.length;m.write.resolve('saved');await result;
 assert.deepEqual(m.calls.slice(before),[]);
 assert.equal(m.ctx.operationId,'new-op');assert.equal(m.ctx.pending.raw.next,true);assert.equal(m.ctx.busy,true);
});
test('stale failure does not clear replacement account recovery or status',async()=>{
 const m=mock({holdWrite:true});const result=m.node('saveReview').onclick();await flush();
 m.replace('old');const before=m.calls.length;m.write.reject(Error('changed'));await result;
 assert.deepEqual(m.calls.slice(before),[]);assert.equal(m.ctx.busy,true);
});
test('refresh failure cannot set new session status or unlock its pending operation',async()=>{
 const m=mock({holdLoad:true});const result=m.node('saveReview').onclick();await flush();
 assert.ok(m.calls.some(c=>c[0]==='ui'&&c[1]==='msg'&&c[2]==='Saved'));
 m.replace();const before=m.calls.length;m.load.reject(Error('offline'));await result;
 assert.deepEqual(m.calls.slice(before),[]);assert.equal(m.ctx.busy,true);
});
test('current session completes normally and releases its controls',async()=>{
 const m=mock();await m.node('saveReview').onclick();
 assert.ok(m.calls.some(c=>c[0]==='old'&&c[1]==='record'&&c[2]==='old-op'));
 assert.ok(m.calls.some(c=>c[0]==='old'&&c[1]==='clear'&&c[2]==='old-op'));
 assert.ok(m.calls.some(c=>c[0]==='ui'&&c[1]==='msg'&&c[2]==='Saved'));
 assert.equal(m.ctx.operationId,null);assert.equal(m.ctx.pending,null);assert.equal(m.ctx.busy,false);
 assert.equal(m.node('saveReview').disabled,false);assert.equal(m.node('cancelReview').disabled,false);
});
test('cancelled session while digest pending creates no new recovery marker',async()=>{
 const {create}=require('./hisaab-recovery.js');
 const items=new Map(),store={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
 const d=deferred(),crypto={randomUUID:()=> 'synthetic-salt',subtle:{digest:()=>d.promise}};
 const old=create(store,crypto,'a');let active=true;
 const pending=old.prepare('entry','old-op',{raw:{synthetic:true}},()=>active);active=false;
 d.resolve(new Uint8Array(32).buffer);
 await assert.rejects(pending,/operation-stale/);assert.equal(old.read(),null);
});
test('SDK auth changes before verified session listener, no write starts',async()=>{
 const m=mock({holdPrepare:true});const result=m.node('saveReview').onclick();
 m.ctx.auth.currentUser={uid:'new'};
 const before=m.calls.length;m.prep.resolve('old-op');await result;
 assert.deepEqual(m.calls.slice(before),[]);
 assert.equal(m.ctx.busy,true,'new auth listener will reset the old controls');
});
test('existing unresolved marker remains intact when a retry loses its session',async()=>{
 const {create}=require('./hisaab-recovery.js');
 const items=new Map(),store={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
 const gate=deferred();let count=0;
 const crypto={randomUUID:()=> 'synthetic-salt',subtle:{digest:()=>++count===1?Promise.resolve(new Uint8Array(32).buffer):gate.promise}};
 const old=create(store,crypto,'a'),payload={raw:{synthetic:true}};
 assert.equal(await old.prepare('entry','old-op',payload),'old-op');const marker=old.read();let active=true;
 const pending=old.prepare('entry','retry-op',payload,()=>active);active=false;
 gate.resolve(new Uint8Array(32).buffer);
 await assert.rejects(pending,/operation-stale/);assert.deepEqual(old.read(),marker);
});
test('session reset restores review controls for a new operation',()=>{
 const reset=source.slice(source.indexOf('function clear(){'),source.indexOf('const list='));
 const nodes={};
 const $=id=>nodes[id]??={disabled:true,open:false,replaceChildren(){},reset(){}};
 const ctx={serial:1,$,text(){},dateStr:()=> '2026-12-30'};
 // The app's clear function resets all these session-owned state bindings.
 for(const name of ['verificationUser','verificationBusy','receiptRecord','checkingAccess','user','member','ledger','workRegister','invitesService','sitesService','customSites','workerChanges','editingWorker','invitationRows','memberRows','issuedInvite','recovery','stages','workers','entries','reversals','workDays','pending','operationId','busy'])ctx[name]=null;
 vm.runInNewContext(reset+'\nclear()',ctx);
 assert.equal(ctx.serial,2);assert.equal(ctx.busy,false);
 assert.equal($('saveReview').disabled,false);assert.equal($('cancelReview').disabled,false);
});
test('overlapping recovery preparation preserves the first unresolved marker',async()=>{
 const {create}=require('./hisaab-recovery.js');
 const items=new Map(),store={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
 const first=deferred(),second=deferred();let count=0;
 const crypto={randomUUID:()=> 'synthetic-salt',subtle:{digest:()=>++count===1?first.promise:second.promise}};
 const one=create(store,crypto,'a'),two=create(store,crypto,'a');
 const a=one.prepare('entry','first-op',{sample:1});
 const b=two.prepare('entry','second-op',{sample:2});
 first.resolve(new Uint8Array(32).fill(1).buffer);assert.equal(await a,'first-op');
 const original=one.read();
 second.resolve(new Uint8Array(32).fill(2).buffer);
 await assert.rejects(b,/pending-other-operation/);
 assert.deepEqual(one.read(),original);
});
test('retry does not return an identifier whose marker changed while hashing',async()=>{
 const {create}=require('./hisaab-recovery.js');
 const items=new Map(),store={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
 const gate=deferred();let count=0;
 const crypto={randomUUID:()=> 'synthetic-salt',subtle:{digest:()=>++count===2?gate.promise:Promise.resolve(new Uint8Array(32).fill(count===1?1:3).buffer)}};
 const one=create(store,crypto,'a'),two=create(store,crypto,'a');
 assert.equal(await one.prepare('entry','first-op',{sample:1}),'first-op');
 const marker=one.read();
 const waiting=one.prepare('entry','retry-op',{sample:1});
 assert.equal(two.clear('first-op',marker),true);
 assert.equal(await two.prepare('entry','new-op',{sample:3}),'new-op');
 const replacement=two.read();
 gate.resolve(new Uint8Array(32).fill(1).buffer);
 await assert.rejects(waiting,/pending-other-operation/);
 assert.deepEqual(one.read(),replacement);
});
