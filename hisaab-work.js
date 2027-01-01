/* Separate new worker directory and attendance/overtime register. All pay math uses paise. */
(function(root){
'use strict';
const ledger=typeof module==='object'&&module.exports?require('./hisaab-ledger.js'):root.PSHisaabLedger;
function dayPay(d){
 if(!d||!['full','half','absent'].includes(d.status)||
    !Number.isSafeInteger(d.dailyRatePaise)||d.dailyRatePaise<=0||d.dailyRatePaise>100000000||
    !Number.isSafeInteger(d.overtimeRatePaise)||d.overtimeRatePaise<0||d.overtimeRatePaise>100000000||
    !Number.isSafeInteger(d.overtimeMinutes)||d.overtimeMinutes<0||d.overtimeMinutes>960||
    (d.status==='absent'&&d.overtimeMinutes!==0)||
    (d.overtimeMinutes===0?d.overtimeRatePaise!==0:d.overtimeRatePaise===0))throw Error('rate');
 const base=d.status==='full'?d.dailyRatePaise:d.status==='half'?Math.round(d.dailyRatePaise/2):0;
 return base+Math.round(d.overtimeRatePaise*d.overtimeMinutes/60);
}
function checkedDay(input){
 const {status,date,workerId}=input,mins=Number(input.overtimeMinutes);
 if(typeof workerId!=='string'||typeof date!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(workerId)||!['full','half','absent'].includes(status)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('day');
 if(!['string','number'].includes(typeof input.overtimeMinutes)||!/^\d{1,3}$/.test(String(input.overtimeMinutes)))throw Error('minutes');
 if(!Number.isInteger(mins)||mins<0||mins>960||status==='absent'&&mins!==0)throw Error('minutes');
 const overtimeRatePaise=mins?ledger.paise(input.overtimeRate):0;
 if(overtimeRatePaise>100000000)throw Error('rate');
 return {workerId,date,status,overtimeMinutes:mins,overtimeRatePaise};
}
function workerFields(raw){
 if(typeof raw.name!=='string'||typeof raw.site!=='string')throw Error('worker');
 let name=raw.name.trim(),site=raw.site,dailyRatePaise=ledger.paise(raw.dailyRate);
 if(!name||name.length>120||!/^[a-zA-Z0-9_-]{1,100}$/.test(site)||dailyRatePaise>100000000)throw Error('worker');
 return {name,site,dailyRatePaise,active:true};
}
const equal=(a,b)=>Object.keys(b).every(k=>a[k]===b[k]);
function register(db,stamp,uid,readConfirmed=ref=>ref.get({source:'server'})){
 const dir=id=>db.collection('psHisaabWorkers').doc(id),day=id=>db.collection('psHisaabWorkDays').doc(id),cor=id=>db.collection('psHisaabWorkCorrections').doc(id),change=id=>db.collection('psHisaabWorkerChanges').doc(id);
 return {
 async createWorker(id,raw){const d=workerFields(raw);if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw Error('id');
 try{return await db.runTransaction(async tx=>{const s=await tx.get(dir(id));if(s.exists){if(equal(s.data(),d)&&s.data().createdBy===uid)return 'already-saved';throw Error('collision')}tx.set(dir(id),{...d,revision:0,lastChange:'',createdAt:stamp(),createdBy:uid,updatedAt:stamp(),updatedBy:uid});return 'saved'})}
 catch(error){try{const s=await readConfirmed(dir(id));if(s.exists&&equal(s.data(),d)&&s.data().createdBy===uid)return 'already-saved'}catch{}throw error}
 },
 async editWorker(operationId,id,raw,reason,expectedRevision){
 const d=workerFields(raw);if(typeof raw.active!=='boolean'||!Number.isInteger(expectedRevision)||expectedRevision<0||!/^[-a-zA-Z0-9_]{1,100}$/.test(id)||!/^[-a-zA-Z0-9_]{1,100}$/.test(operationId)||typeof reason!=='string'||reason.trim().length<3||reason.trim().length>200)throw Error('worker-edit');
 d.active=raw.active;reason=reason.trim();
 const matches=c=>c.workerId===id&&c.createdBy===uid&&c.reason===reason&&c.revision===expectedRevision+1&&equal(c.next,d);
 try{return await db.runTransaction(async tx=>{
 const current=await tx.get(dir(id)),audit=await tx.get(change(operationId));
 if(audit.exists){if(matches(audit.data()))return 'already-saved';throw Error('collision')}
 if(!current.exists)throw Error('missing');const before=current.data();
 if(before.revision!==expectedRevision)throw Error('changed');
 if(equal(before,d))throw Error('no-change');
 const next={...before,...d,revision:expectedRevision+1,lastChange:operationId,updatedBy:uid,updatedAt:stamp()};
 tx.update(dir(id),next);tx.set(change(operationId),{workerId:id,previous:before,next,revision:next.revision,reason,createdAt:stamp(),createdBy:uid});return 'saved';
 })}catch(error){try{const c=await readConfirmed(change(operationId));if(c.exists&&matches(c.data()))return 'already-saved'}catch{}throw error}
 },
 async mark(raw){const d=checkedDay(raw),id=d.workerId+'_'+d.date;
 try{return await db.runTransaction(async tx=>{const w=await tx.get(dir(d.workerId)),s=await tx.get(day(id));if(!w.exists||!w.data().active)throw Error('worker');if(s.exists){if(equal(s.data(),d)&&s.data().createdBy===uid&&s.data().revision===0)return 'already-saved';throw Error('duplicate-day')}
 tx.set(day(id),{...d,site:w.data().site,dailyRatePaise:w.data().dailyRatePaise,createdBy:uid,createdAt:stamp(),updatedBy:uid,updatedAt:stamp(),revision:0,lastCorrection:''});return 'saved'})}
 catch(error){try{const s=await readConfirmed(day(id));if(s.exists&&equal(s.data(),d)&&s.data().createdBy===uid&&s.data().revision===0)return 'already-saved'}catch{}throw error}
 },
 async correct(operationId,raw,reason,expectedRevision){const d=checkedDay(raw),id=d.workerId+'_'+d.date;
 if(!/^[a-zA-Z0-9_-]{1,100}$/.test(operationId)||!Number.isInteger(expectedRevision)||expectedRevision<0||typeof reason!=='string'||reason.trim().length<3||reason.trim().length>200)throw Error('correction');
 reason=reason.trim();
 try{return await db.runTransaction(async tx=>{const current=await tx.get(day(id)),prev=await tx.get(cor(operationId));if(!current.exists)throw Error('missing');
 if(prev.exists){if(prev.data().workId===id&&prev.data().reason===reason&&prev.data().createdBy===uid&&prev.data().revision===expectedRevision+1&&current.data().lastCorrection===operationId&&equal(current.data(),d))return 'already-saved';throw Error('collision')}
 const before=current.data();if(before.revision!==expectedRevision)throw Error('changed');
 tx.set(cor(operationId),{workId:id,workerId:d.workerId,previous:before,reason,revision:expectedRevision+1,createdAt:stamp(),createdBy:uid});
 tx.update(day(id),{status:d.status,overtimeMinutes:d.overtimeMinutes,overtimeRatePaise:d.overtimeRatePaise,revision:expectedRevision+1,lastCorrection:operationId,updatedAt:stamp(),updatedBy:uid});
 return 'saved'})}catch(error){try{const c=await readConfirmed(cor(operationId)),s=await readConfirmed(day(id));if(c.exists&&s.exists&&c.data().workId===id&&c.data().reason===reason&&c.data().createdBy===uid&&c.data().revision===expectedRevision+1&&s.data().lastCorrection===operationId&&equal(s.data(),d))return 'already-saved'}catch{}throw error}
 }
 }
}
const api={dayPay,checkedDay,workerFields,register};if(typeof module==='object'&&module.exports)module.exports=api;else root.PSHisaabWork=Object.freeze(api);
})(typeof window==='object'?window:globalThis);
