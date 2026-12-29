/* New-book only period totals. Never treat an unrecorded old balance as salary owed. */
(function(root){
'use strict';
const work=typeof module==='object'&&module.exports?require('./hisaab-work.js'):root.PSHisaabWork;
function date(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s}
function sum(list,fn){return list.reduce((a,x)=>{const v=fn(x);if(!Number.isSafeInteger(v)||v<0||!Number.isSafeInteger(a+v))throw Error('total-overflow');return a+v},0)}
function report({entries,reversals,workDays,workers,from,to,site='',workerId=''}){
 if(!date(from)||!date(to)||from>to)throw Error('date-range');
 const voidIds=new Set(reversals.map(x=>x.entryId)),within=x=>x.date>=from&&x.date<=to;
 const active=entries.filter(e=>within(e)&&!voidIds.has(e.id)&&(!site||e.site===site)&&(!workerId||e.workerId===workerId));
 const days=workDays.filter(d=>within(d)&&(!workerId||d.workerId===workerId)&&(!site||d.site===site));
 const total=kind=>sum(active.filter(e=>e.kind===kind),e=>e.amountPaise);
 const receiptPaise=total('receipt'),materialPaise=total('material'),wagesPaise=total('wages'),advancePaise=total('advance'),otherPaise=total('other'),earnedPaise=sum(days,d=>work.dayPay(d));
 const rows=workers.filter(w=>(!site||w.site===site||days.some(d=>d.workerId===w.id)||active.some(e=>e.workerId===w.id))&&(!workerId||w.id===workerId)).map(w=>{
  const ds=days.filter(d=>d.workerId===w.id),es=active.filter(e=>e.workerId===w.id);
  return {workerId:w.id,name:w.name,daysFull:ds.filter(d=>d.status==='full').length,daysHalf:ds.filter(d=>d.status==='half').length,daysAbsent:ds.filter(d=>d.status==='absent').length,overtimeMinutes:sum(ds,d=>d.overtimeMinutes),earnedPaise:sum(ds,d=>work.dayPay(d)),wagesPaise:sum(es.filter(e=>e.kind==='wages'),e=>e.amountPaise),advancePaise:sum(es.filter(e=>e.kind==='advance'),e=>e.amountPaise)}
 });
 const exactMovement=BigInt(receiptPaise)-BigInt(materialPaise)-BigInt(wagesPaise)-BigInt(advancePaise)-BigInt(otherPaise);
 if(exactMovement>BigInt(Number.MAX_SAFE_INTEGER)||exactMovement<BigInt(Number.MIN_SAFE_INTEGER))throw Error('total-overflow');
 return {receiptPaise,materialPaise,wagesPaise,advancePaise,otherPaise,earnedPaise,recordedCashMovementPaise:Number(exactMovement),rows};
}
function csvRows(rows){
 return rows.map(row=>row.map(v=>{if(typeof v==='number'){if(!Number.isSafeInteger(v))throw Error('csv-number');return String(v)}return '"'+String(v??'').replace(/^(\s*[=+\-@]|[\t\r\n])/,"'$1").replaceAll('"','""')+'"'}).join(',')).join('\r\n')
}
function periodCsv(data,scope){
 const r=report(data),rows=[['PS Hisaab - NEW REGISTER ONLY'],['From',data.from,'To',data.to,'Site',scope.siteLabel,'Scope',scope.role],['Amounts are integer paise; not a verified bank balance or overall outstanding salary.']];
 if(scope.role==='admin')rows.push(['ReceivedPaise','MaterialsPaise','OtherExpensesPaise','RecordedMovementPaise'],[r.receiptPaise,r.materialPaise,r.otherPaise,r.recordedCashMovementPaise]);
 rows.push(['EarnedPaise','WagesPaidPaise','AdvancesPaise'],[r.earnedPaise,r.wagesPaise,r.advancePaise],['Worker','FullDays','HalfDays','AbsentDays','OvertimeMinutes','EarnedPaise','WagesPaidPaise','AdvancesPaise'],...r.rows.map(w=>[w.name,w.daysFull,w.daysHalf,w.daysAbsent,w.overtimeMinutes,w.earnedPaise,w.wagesPaise,w.advancePaise]));
 return csvRows(rows)
}
const api={report,csvRows,periodCsv};if(typeof module==='object'&&module.exports)module.exports=api;else root.PSHisaabReport=Object.freeze(api);
})(typeof window==='object'?window:globalThis);
