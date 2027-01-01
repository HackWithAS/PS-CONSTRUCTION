/* Explicit owner-defined site, never invent an outside contractor's rate or contract. */
(function(root){
'use strict';
const ledger=typeof module==='object'&&module.exports?require('./hisaab-ledger.js'):root.PSHisaabLedger;
function fields(raw){const name=String(raw.name||'').trim();if(!name||name.length>120||name.includes('|'))throw Error('site-name');return {name,contractPaise:ledger.paise(raw.contractAmount)}}
function service(db,stamp,uid,read=ref=>ref.get({source:'server'})){
 const site=id=>db.collection('psHisaabSites').doc(id),stage=id=>db.collection('psHisaabStages').doc(id);
 return {async create(id,raw){
  if(!/^site-[a-zA-Z0-9_-]{1,70}$/.test(id))throw Error('site-id');const f=fields(raw),stageId=id+'_stage';
  try{return await db.runTransaction(async tx=>{const existing=await tx.get(site(id));if(existing.exists){const d=existing.data();if(d.name===f.name&&d.contractPaise===f.contractPaise&&d.createdBy===uid)return 'already-saved';throw Error('collision')}
   tx.set(site(id),{...f,stageId,createdBy:uid,createdAt:stamp()});
   tx.set(stage(stageId),{site:id,label:'Contract|अनुबंध|Contract',limitPaise:f.contractPaise,receivedPaise:0,lastOp:'',lastKind:'none'});return 'saved'
  })}
  catch(e){try{const s=await read(site(id));if(s.exists&&s.data().name===f.name&&s.data().contractPaise===f.contractPaise&&s.data().createdBy===uid)return 'already-saved'}catch{}throw e}
 }}
}
const api={service,fields};if(typeof module==='object'&&module.exports)module.exports=api;else root.PSHisaabSites=Object.freeze(api)
})(typeof window==='object'?window:globalThis);
