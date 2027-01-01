const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {create}=require('./hisaab-recovery.js');
const source=fs.readFileSync(require.resolve('./hisaab-app.js'),'utf8');
const handler=source.slice(source.indexOf("$('checkRecovery').onclick=async()=>{"),source.indexOf("$('saveReview').onclick=async()=>{"));
const marker=(uid,salt='old',id='worker_2026-12-29')=>({version:1,uid,type:'markWork',id,salt,fingerprint:'a'.repeat(64)});
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
function mock({exists=true,holdLoad=false}={}){
 const gate=deferred(),loading=deferred(),calls=[],nodes={},items=new Map();
 const storage={getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
 const put=m=>storage.setItem('ps-hisaab-pending-v1:'+m.uid,JSON.stringify(m));
 const rec=uid=>create(storage,{},uid);
 const read=uid=>rec(uid).read();
 put(marker('old'));
 const $=id=>nodes[id]??={};
 const ctx={serial:1,user:{uid:'old'},auth:{currentUser:{uid:'old'}},recovery:rec('old'),busy:false,
   db:{collection:name=>({doc:id=>({get:options=>{calls.push(['get',name,id,options.source]);return gate.promise}})})},
   $,msg:s=>calls.push(['msg',s]),confirm:s=>{calls.push(['confirm',s]);return true},tr:s=>s.split('|')[0],
   showRecovery:()=>calls.push(['show']),load:()=>{calls.push(['load']);return holdLoad?loading.promise:Promise.resolve()},T:{error:'error'}};
 vm.runInNewContext(handler,ctx);
 const replace=(uid='new')=>{put(marker(uid,'replacement'));Object.assign(ctx,{serial:ctx.serial+1,user:{uid},auth:{currentUser:{uid}},recovery:rec(uid)})};
 const response=(createdBy='old')=>gate.resolve({exists,data:()=>({createdBy})});
 return {ctx,calls,$,read,put,replace,response,gate,loading};
}
test('cross-account reply never prompts or discards a replacement identical-ID marker',async()=>{
 const m=mock(),p=m.$('checkRecovery').onclick();
 m.replace();const cut=m.calls.length;
 m.response();await p;
 assert.deepEqual(m.calls.slice(cut),[]);
 assert.deepEqual(m.read('new'),marker('new','replacement'));
 assert.deepEqual(m.read('old'),marker('old'));
});
test('same UID re-login cannot clear a replacement marker with the same deterministic ID',async()=>{
 const m=mock(),p=m.$('checkRecovery').onclick();
 m.replace('old');const cut=m.calls.length;
 m.response();await p;
 assert.deepEqual(m.calls.slice(cut),[]);
 assert.deepEqual(m.read('old'),marker('old','replacement'));
});
test('SDK user changes before app listener, old read cannot prompt',async()=>{
 const m=mock(),p=m.$('checkRecovery').onclick();
 m.ctx.auth.currentUser={uid:'new'};const cut=m.calls.length;
 m.response();await p;assert.deepEqual(m.calls.slice(cut),[]);
 assert.deepEqual(m.read('old'),marker('old'));
});
test('signout during request prevents stale error UI',async()=>{
 const m=mock(),p=m.$('checkRecovery').onclick();
 m.ctx.user=null;m.ctx.auth.currentUser=null;m.ctx.recovery=null;m.ctx.serial++;const cut=m.calls.length;
 m.gate.reject(Error('network'));await p;
 assert.deepEqual(m.calls.slice(cut),[]);
});
test('missing record response from old account cannot announce an instruction to new session',async()=>{
 const m=mock({exists:false}),p=m.$('checkRecovery').onclick();
 m.replace();const cut=m.calls.length;m.response();await p;
 assert.deepEqual(m.calls.slice(cut),[]);
});
test('same-session marker changed by another operation, even identical ID, cannot clear',async()=>{
 const m=mock(),p=m.$('checkRecovery').onclick();
 m.put(marker('old','other-operation'));const cut=m.calls.length;
 m.response();await p;assert.deepEqual(m.calls.slice(cut),[]);
 assert.deepEqual(m.read('old'),marker('old','other-operation'));
});
test('ongoing save prevents reconciliation from clearing the marker',async()=>{
 const m=mock(),p=m.$('checkRecovery').onclick();m.ctx.busy=true;const cut=m.calls.length;
 m.response();await p;assert.deepEqual(m.calls.slice(cut),[]);
 assert.deepEqual(m.read('old'),marker('old'));
});
test('session changes during confirmation (nested callback) cannot clear marker',async()=>{
 const m=mock();m.ctx.confirm=()=>{m.replace('old');return true};
 const p=m.$('checkRecovery').onclick();m.response();await p;
 assert.deepEqual(m.read('old'),marker('old','replacement'));
 assert.ok(!m.calls.some(c=>c[0]==='load'));
});
test('a late refresh result cannot show recovery on replacement session',async()=>{
 const m=mock({holdLoad:true}),p=m.$('checkRecovery').onclick();m.response();
 await new Promise(r=>setImmediate(r));assert.ok(m.calls.some(c=>c[0]==='load'));
 m.replace();const cut=m.calls.length;m.loading.resolve();await p;
 assert.deepEqual(m.calls.slice(cut),[]);
 assert.deepEqual(m.read('new'),marker('new','replacement'));
});
test('a late failed refresh cannot report error to replacement session',async()=>{
 const m=mock({holdLoad:true}),p=m.$('checkRecovery').onclick();m.response();
 await new Promise(r=>setImmediate(r));assert.ok(m.calls.some(c=>c[0]==='load'));
 m.replace();const cut=m.calls.length;m.loading.reject(Error('network'));await p;
 assert.deepEqual(m.calls.slice(cut),[]);
});
test('current session confirms and clears exactly the marker checked on server',async()=>{
 const m=mock(),p=m.$('checkRecovery').onclick();m.response();await p;
 assert.equal(m.read('old'),null);assert.ok(m.calls.some(c=>c[0]==='confirm'));assert.ok(m.calls.some(c=>c[0]==='load'));assert.ok(m.calls.some(c=>c[0]==='show'));
});
test('declined confirmation and missing server record preserve pending marker',async()=>{
 const m=mock();m.ctx.confirm=()=>false;const p=m.$('checkRecovery').onclick();m.response();await p;
 assert.deepEqual(m.read('old'),marker('old'));assert.ok(!m.calls.some(c=>c[0]==='load'));
 const n=mock({exists:false});const q=n.$('checkRecovery').onclick();n.response();await q;
 assert.deepEqual(n.read('old'),marker('old'));assert.ok(n.calls.some(c=>c[0]==='msg'&&c[1].includes('Record not found')));
});
test('conditional marker clear cannot discard a changed marker with identical ID',()=>{
 const m=mock(),checked=m.read('old');m.put(marker('old','new-salt'));
 m.ctx.recovery.clear(checked.id,checked);
 assert.deepEqual(m.read('old'),marker('old','new-salt'));
});
