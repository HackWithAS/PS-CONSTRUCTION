/* Store only an operation identifier and a salted fingerprint; never store raw finance data. */
(function(root){
 'use strict';
 const collections={newSite:'psHisaabSites',entry:'psHisaabEntries',reverse:'psHisaabReversals',newWorker:'psHisaabWorkers',workerEdit:'psHisaabWorkerChanges',markWork:'psHisaabWorkDays',workCorrection:'psHisaabWorkCorrections'};
 const normalize=x=>Array.isArray(x)?x.map(normalize):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,normalize(x[k])])):x;
 async function fingerprint(crypto,salt,type,payload){
  const bytes=new TextEncoder().encode(salt+'\n'+type+'\n'+JSON.stringify(normalize(payload)));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 }
 const sameMarker=(a,b)=>!!a&&!!b&&['version','uid','type','id','salt','fingerprint'].every(key=>a[key]===b[key]);
 function create(storage,crypto,uid){
  const key='ps-hisaab-pending-v1:'+uid;
  function read(){
   const raw=storage.getItem(key);if(!raw)return null;
   const x=JSON.parse(raw);
   if(!x||x.version!==1||x.uid!==uid||!Object.hasOwn(collections,x.type)||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,150}$/.test(x.id)||typeof x.salt!=='string'||!/^[a-f0-9]{64}$/.test(x.fingerprint))throw Error('invalid-recovery-marker');
   return x;
  }
  return {
   read,
   async prepare(type,id,payload,current=()=>true){
    if(!current())throw Error('operation-stale');
    if(!Object.hasOwn(collections,type)||!/^[a-zA-Z0-9_-]{1,150}$/.test(id))throw Error('invalid-operation');
    const existing=read();
    if(existing){
     if(type!==existing.type||await fingerprint(crypto,existing.salt,type,payload)!==existing.fingerprint)throw Error('pending-other-operation');
     if(!current())throw Error('operation-stale');
     // A different pending marker may have appeared while hashing.
     if(!sameMarker(read(),existing))throw Error('pending-other-operation');
     return existing.id;
    }
    const salt=crypto.randomUUID(),hash=await fingerprint(crypto,salt,type,payload);
    if(!current())throw Error('operation-stale');
    // Do not overwrite a marker that appeared during the async digest.
    // This is not an atomic cross-tab transaction.
    if(read())throw Error('pending-other-operation');
    storage.setItem(key,JSON.stringify({version:1,uid,type,id,salt,fingerprint:hash}));
    const checked=read();if(!checked||checked.id!==id||checked.fingerprint!==hash)throw Error('local-recovery-unavailable');return id;
   },
   matches(marker){const current=read();return sameMarker(current,marker)},
   clear(id,expected){const current=read();if(!current||current.id!==id||(expected&&!sameMarker(current,expected)))return false;storage.removeItem(key);return true},
   collection(marker){return collections[marker.type]}
  }
 }
 const api={create};if(typeof module==='object'&&module.exports)module.exports=api;else root.PSHisaabRecovery=Object.freeze(api);
})(typeof window==='object'?window:globalThis);
