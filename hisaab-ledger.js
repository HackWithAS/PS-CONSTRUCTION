/* Integer paise and atomic, append-only ledger. Firebase compat dependency is injected. */
(function (root) {
  'use strict';
  const kinds = ['receipt','material','wages','advance','other'];
  const methods = ['cash','upi','bank','cheque','other'];
  const idValid=value=>typeof value==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(value);
  const dateValid=value=>typeof value==="string"&&/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  const amountValid=value=>Number.isSafeInteger(value)&&value>0&&value<=100000000000;
  const validStage=(data,site)=>!!data&&data.site===site&&Number.isSafeInteger(data.receivedPaise)&&data.receivedPaise>=0&&Number.isSafeInteger(data.limitPaise)&&data.limitPaise>0&&data.receivedPaise<=data.limitPaise;
  function paise(value) {
    if(typeof value!=="string"&&typeof value!=="number")throw new Error("amount");
    const s = String(value).trim();
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) throw new Error('amount');
    const [whole,frac=''] = s.split('.');
    const n=Number(whole)*100+Number(frac.padEnd(2,'0'));
    if (!amountValid(n)) throw new Error('amount');
    return n;
  }
  const wholeRupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:0});
  function money(n) {
    // Do not divide the entire signed paise value into a floating-point
    // rupee fraction. Near the safe-integer limit that loses individual paise.
    // Invalid aggregates are visibly unavailable, never presented as money.
    if(!Number.isSafeInteger(n))return '—';
    const magnitude=Math.abs(n),minor=magnitude%100,whole=(magnitude-minor)/100;
    return (n<0?'-':'')+wholeRupees.format(whole)+'.'+String(minor).padStart(2,'0');
  }
  function formEntry(input) {
    const {kind,site,stageId='',workerId='',date,party,method,reference='',workDate=''}=input;
    if (!kinds.includes(kind)||!methods.includes(method)||!idValid(site)) throw new Error('entry');
    if (!dateValid(date)) throw new Error('date');
    if (typeof party!=='string'||!party.trim()||party.trim().length>120||typeof reference!=='string'||reference.length>160) throw new Error('party');
    if (kind==='receipt' ? !idValid(stageId)||workerId!=='' : stageId!=='' || ((kind==='wages'||kind==='advance')?!idValid(workerId):workerId!=='')) throw new Error('account');
    if(workDate!==''&&(kind!=='wages'||!dateValid(workDate)||workDate>date))throw Error('work-date');
    return {kind,site,stageId,workerId,date,...(workDate?{workDate}:{}),party:party.trim(),method,reference:reference.trim(),amountPaise:paise(input.amount)};
  }
  function equalEntry(a,b) { return (a.workDate||'')===(b.workDate||'')&&Object.keys(b).every(k=>a[k]===b[k]); }
  function createLedger(db,stamp,uid,readConfirmed=ref=>ref.get({source:'server'})) {
    const stage=id=>db.collection('psHisaabStages').doc(id);
    const event=id=>db.collection('psHisaabEntries').doc(id);
    const rev=id=>db.collection('psHisaabReversals').doc(id);
    return {
      async record(id,raw) {
        const data=formEntry(raw);
        if (!idValid(id)) throw new Error('id');
        try { return await db.runTransaction(async tx=>{
          const existing=await tx.get(event(id));
          if(existing.exists) {
            if(!equalEntry(existing.data(),data)||existing.data().createdBy!==uid) throw new Error('collision');
            return 'already-saved';
          }
          if(data.kind==='receipt'){
            const ref=stage(data.stageId),s=await tx.get(ref);
            if(!s.exists||!validStage(s.data(),data.site))throw new Error('stage');
            const total=s.data().receivedPaise+data.amountPaise;
            if(!Number.isSafeInteger(total)||total>s.data().limitPaise)throw new Error('overpayment');
            tx.update(ref,{receivedPaise:total,lastOp:id,lastKind:'receipt',updatedAt:stamp()});
          }
          tx.set(event(id),{...data,createdBy:uid,createdAt:stamp()});
          return 'saved';
        }); } catch(error) {
          // Firestore may reject a racing create or lose its acknowledgement.
          // Never infer success: compare the exact immutable record on the server.
          try { const snap=await readConfirmed(event(id)); if(snap.exists&&snap.data().createdBy===uid&&equalEntry(snap.data(),data)) return 'already-saved'; } catch {}
          throw error;
        }
      },
      async reverse(id,reason) {
        if(!idValid(id))throw new Error('id');
        if(typeof reason!=='string'||reason.trim().length<3||reason.trim().length>200)throw new Error('reason');
        reason=reason.trim();
        try { return await db.runTransaction(async tx=>{
          const original=await tx.get(event(id)),previous=await tx.get(rev(id));
          if(!original.exists)throw new Error('missing');
          if(previous.exists){if(previous.data().reason!==reason)throw new Error('already-reversed');return 'already-saved'}
          const d=original.data();
          if(!d||!kinds.includes(d.kind)||!amountValid(d.amountPaise)||!idValid(d.site))throw new Error('reconcile');
          if(d.kind==='receipt'){
            if(!idValid(d.stageId))throw new Error('reconcile');
            const ref=stage(d.stageId),s=await tx.get(ref);
            if(!s.exists||!validStage(s.data(),d.site)||s.data().receivedPaise<d.amountPaise)throw new Error('reconcile');
            tx.update(ref,{receivedPaise:s.data().receivedPaise-d.amountPaise,lastOp:id,lastKind:'reverse',updatedAt:stamp()});
          }
          tx.set(rev(id),{entryId:id,workerId:d.workerId,reason,createdBy:uid,createdAt:stamp()});
          return 'saved';
        }); } catch(error) {
          try { const snap=await readConfirmed(rev(id)); if(snap.exists&&snap.data().reason===reason&&snap.data().createdBy===uid) return 'already-saved'; } catch {}
          throw error;
        }
      }
    }
  }
  const api={paise,money,formEntry,createLedger};
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.PSHisaabLedger=Object.freeze(api);
})(typeof window==='object'?window:globalThis);
