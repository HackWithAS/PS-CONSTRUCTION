/* Integer paise and atomic, append-only ledger. Firebase compat dependency is injected. */
(function (root) {
  'use strict';
  const kinds = ['receipt','material','wages','advance','other'];
  const methods = ['cash','upi','bank','cheque','other'];
  function paise(value) {
    const s = String(value).trim();
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) throw new Error('amount');
    const [whole,frac=''] = s.split('.');
    const n=Number(whole)*100+Number(frac.padEnd(2,'0'));
    if (!Number.isSafeInteger(n)||n<=0||n>100000000000) throw new Error('amount');
    return n;
  }
  function money(n) { return new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n/100); }
  function formEntry(input) {
    const {kind,site,stageId='',workerId='',date,party,method,reference='',workDate=''}=input;
    if (!kinds.includes(kind)||!methods.includes(method)||!/^[a-zA-Z0-9_-]{1,100}$/.test(site)) throw new Error('entry');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date) throw new Error('date');
    if (typeof party!=='string'||!party.trim()||party.trim().length>120||typeof reference!=='string'||reference.length>160) throw new Error('party');
    if (kind==='receipt' ? !/^[a-zA-Z0-9_-]{1,100}$/.test(stageId)||workerId!=='' : stageId!=='' || ((kind==='wages'||kind==='advance')?!/^[a-zA-Z0-9_-]{1,100}$/.test(workerId):workerId!=='')) throw new Error('account');
    if(workDate&&(kind!=='wages'||!/^\d{4}-\d{2}-\d{2}$/.test(workDate)||!Number.isFinite(Date.parse(workDate))||new Date(workDate).toISOString().slice(0,10)!==workDate||workDate>date))throw Error('work-date');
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
        if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new Error('id');
        try { return await db.runTransaction(async tx=>{
          const existing=await tx.get(event(id));
          if(existing.exists) {
            if(!equalEntry(existing.data(),data)||existing.data().createdBy!==uid) throw new Error('collision');
            return 'already-saved';
          }
          if(data.kind==='receipt'){
            const ref=stage(data.stageId),s=await tx.get(ref);
            if(!s.exists||s.data().site!==data.site)throw new Error('stage');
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
        if(typeof reason!=='string'||reason.trim().length<3||reason.trim().length>200)throw new Error('reason');
        reason=reason.trim();
        try { return await db.runTransaction(async tx=>{
          const original=await tx.get(event(id)),previous=await tx.get(rev(id));
          if(!original.exists)throw new Error('missing');
          if(previous.exists){if(previous.data().reason!==reason)throw new Error('already-reversed');return 'already-saved'}
          const d=original.data();
          if(d.kind==='receipt'){
            const ref=stage(d.stageId),s=await tx.get(ref);
            if(!s.exists||s.data().receivedPaise<d.amountPaise)throw new Error('reconcile');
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
