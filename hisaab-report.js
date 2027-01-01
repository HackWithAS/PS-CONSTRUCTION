/* New-book only period totals. Never treat an unrecorded old balance as salary owed. */
(function(root){
'use strict';
const work=typeof module==='object'&&module.exports?require('./hisaab-work.js'):root.PSHisaabWork;
function date(s){return typeof s==='string'&&/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s}
function sum(list,fn){return list.reduce((a,x)=>{const v=fn(x);if(!Number.isSafeInteger(v)||v<0||!Number.isSafeInteger(a+v))throw Error('total-overflow');return a+v},0)}
function report({entries,reversals,workDays,workers,from,to,site='',workerId=''}){
 if(!date(from)||!date(to)||from>to)throw Error('date-range');
 const id=value=>{if(typeof value!=='string'||!value.trim())throw Error('report-record');return value};
 const unique=(list,key)=>{const seen=new Set();for(const item of list){const k=key(item);if(seen.has(k))throw Error('duplicate-record');seen.add(k)}};
 // A reversal must reference one unambiguous original. The loader fetches
 // all records it is authorized to see before applying period/site filters.
 // Independent reads may temporarily disagree; refuse a misleading report
 // rather than silently hiding or retaining a disputed amount.
 const originals=new Map();
 for(const e of entries){if(typeof e.id!=='string')continue;const group=originals.get(e.id)||[];group.push(e);originals.set(e.id,group)}
 const voidIds=new Set();
 for(const rev of reversals){
  const entryId=id(rev.entryId),matches=originals.get(entryId)||[];
  if(voidIds.has(entryId)||matches.length>1)throw Error('duplicate-record');
  if(matches.length!==1||(rev.id!==undefined&&rev.id!==entryId)||(rev.workerId!==undefined&&rev.workerId!==matches[0].workerId))throw Error('report-record');
  voidIds.add(entryId);
 }
 const scoped=x=>(!site||x.site===site)&&(!workerId||x.workerId===workerId);
 const within=x=>{if(!date(x.date))throw Error('report-record');return x.date>=from&&x.date<=to};
 const periodEntries=entries.filter(e=>scoped(e)&&within(e));
 const days=workDays.filter(d=>scoped(d)&&within(d));
 // Check IDs before removing cancelled originals so duplicated IDs cannot
 // disappear behind one reversal. Unknown active kinds cannot be totaled.
 unique(periodEntries,e=>id(e.id));
 // A single document identity cannot have two different histories. If
 // another copy of an included entry falls outside the report period/site
 // or assigned worker, filtering it out would conceal the ambiguity.
 for(const e of periodEntries)if((originals.get(e.id)||[]).length!==1)throw Error('duplicate-record');
 const active=periodEntries.filter(e=>!voidIds.has(e.id));
 for(const e of active)if(!['receipt','material','wages','advance','other'].includes(e.kind))throw Error('report-record');
 unique(days,d=>JSON.stringify([id(d.workerId),d.date]));
 const scopedWorkers=workers.filter(w=>(!site||w.site===site||days.some(d=>d.workerId===w.id)||active.some(e=>e.workerId===w.id))&&(!workerId||w.id===workerId));
 unique(scopedWorkers,w=>id(w.id));
 const workerIds=new Set(scopedWorkers.map(w=>w.id));
 // A report must reconcile its included worker-specific records with the
 // worker detail rows. Transferred/inactive workers can still have history
 // at their previous site, but a missing or malformed reference is not zero.
 for(const d of days)if(!workerIds.has(d.workerId))throw Error('report-record');
 for(const e of active)if((e.kind==='wages'||e.kind==='advance')&&!workerIds.has(id(e.workerId)))throw Error('report-record');
 const total=kind=>sum(active.filter(e=>e.kind===kind),e=>e.amountPaise);
 const receiptPaise=total('receipt'),materialPaise=total('material'),wagesPaise=total('wages'),advancePaise=total('advance'),otherPaise=total('other'),earnedPaise=sum(days,d=>work.dayPay(d));
 const rows=scopedWorkers.map(w=>{
  const ds=days.filter(d=>d.workerId===w.id),es=active.filter(e=>e.workerId===w.id);
  return {workerId:w.id,name:w.name,daysFull:ds.filter(d=>d.status==='full').length,daysHalf:ds.filter(d=>d.status==='half').length,daysAbsent:ds.filter(d=>d.status==='absent').length,overtimeMinutes:sum(ds,d=>d.overtimeMinutes),earnedPaise:sum(ds,d=>work.dayPay(d)),wagesPaise:sum(es.filter(e=>e.kind==='wages'),e=>e.amountPaise),advancePaise:sum(es.filter(e=>e.kind==='advance'),e=>e.amountPaise)}
 });
 const exactMovement=BigInt(receiptPaise)-BigInt(materialPaise)-BigInt(wagesPaise)-BigInt(advancePaise)-BigInt(otherPaise);
 if(exactMovement>BigInt(Number.MAX_SAFE_INTEGER)||exactMovement<BigInt(Number.MIN_SAFE_INTEGER))throw Error('total-overflow');
 return {receiptPaise,materialPaise,wagesPaise,advancePaise,otherPaise,earnedPaise,recordedCashMovementPaise:Number(exactMovement),rows};
}
function csvRows(rows){
 // Quoting separates cells but does not stop a spreadsheet formula. Inspect
 // a normalized copy for leading formula operators or control whitespace;
 // keep original text in the protected quoted field and numeric paise exact.
 return rows.map(row=>row.map(v=>{
  if(typeof v==='number'){if(!Number.isSafeInteger(v))throw Error('csv-number');return String(v)}
  const raw=String(v??''),inspected=raw.normalize('NFKC').replace(/^[\s\p{Cf}]*/u,'');
  const safe=/^[=+\-@]/u.test(inspected)||/^[\s\p{Cf}]*[\t\r\n]/u.test(raw)?"'"+raw:raw;
  return '"'+safe.replaceAll('"','""')+'"';
 }).join(',')).join('\r\n')
}
function periodCsv(data,scope){
 // Never interpret a missing worker ID as the all-workers filter in a
 // worker export. Unknown roles are not authorized report scopes either.
 if(!scope||!['admin','worker'].includes(scope.role)||scope.role==='worker'&&(typeof data.workerId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(data.workerId)))throw Error('report-scope');
 const r=report(data),rows=[['PS Hisaab - NEW REGISTER ONLY'],['From',data.from,'To',data.to,'Site',scope.siteLabel,'Scope',scope.role],['Amounts are integer paise; not a verified bank balance or overall outstanding salary.']];
 if(scope.role==='admin')rows.push(['ReceivedPaise','MaterialsPaise','OtherExpensesPaise','RecordedMovementPaise'],[r.receiptPaise,r.materialPaise,r.otherPaise,r.recordedCashMovementPaise]);
 rows.push(['EarnedPaise','WagesPaidPaise','AdvancesPaise'],[r.earnedPaise,r.wagesPaise,r.advancePaise],['Worker','FullDays','HalfDays','AbsentDays','OvertimeMinutes','EarnedPaise','WagesPaidPaise','AdvancesPaise'],...r.rows.map(w=>[w.name,w.daysFull,w.daysHalf,w.daysAbsent,w.overtimeMinutes,w.earnedPaise,w.wagesPaise,w.advancePaise]));
 return csvRows(rows)
}
const api={report,csvRows,periodCsv};if(typeof module==='object'&&module.exports)module.exports=api;else root.PSHisaabReport=Object.freeze(api);
})(typeof window==='object'?window:globalThis);
