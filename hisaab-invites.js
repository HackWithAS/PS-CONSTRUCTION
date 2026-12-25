/* A verified email and one-time code link a new worker account. No self-created admin. */
(function(root){
 'use strict';
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(s);
 const email=s=>{const v=String(s||'').trim().toLowerCase();if(v.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(v))throw Error('email');return v};
 function service(db,stamp,timestamp,uid,read=ref=>ref.get({source:'server'})){
  const invite=id=>db.collection('psHisaabInvites').doc(id),member=id=>db.collection('psHisaabMembers').doc(id),link=id=>db.collection('psHisaabWorkerLinks').doc(id);
  return {
   async issue(id,workerId,address,now=Date.now()){
    if(!valid(id)||!valid(workerId))throw Error('invite-id');
    const e=email(address),payload={workerId,email:e,createdBy:uid,createdAt:stamp(),expiresAt:timestamp(now+24*60*60*1000),claimedBy:'',claimedAt:null,cancelled:false};
    try{return await db.runTransaction(async tx=>{const existing=await tx.get(invite(id));if(existing.exists){const s=existing.data();if(s.workerId===workerId&&s.email===e&&s.createdBy===uid)return {id,already:true};throw Error('collision')}tx.set(invite(id),payload);return {id,already:false}})}
    catch(err){try{const s=await read(invite(id));if(s.exists&&s.data().workerId===workerId&&s.data().email===e&&s.data().createdBy===uid)return {id,already:true}}catch{}throw err}
   },
   async redeem(id,verifiedEmail){
    if(!valid(id))throw Error('invite-id');const e=email(verifiedEmail);
    try{
      return await db.runTransaction(async tx=>{
       const existing=await tx.get(member(uid));
       if(existing.exists){const d=existing.data();if(d.role==='worker'&&d.active===true&&d.inviteId===id)return {workerId:d.workerId,already:true};throw Error('member-exists')}
       const inv=await tx.get(invite(id));if(!inv.exists)throw Error('invite-unavailable');
       const data=inv.data();
       if(data.email!==e||data.cancelled||data.claimedBy||!valid(data.workerId))throw Error('invite-unavailable');
       const workerId=data.workerId;
       tx.set(member(uid),{role:'worker',active:true,workerId,inviteId:id,claimedAt:stamp()});
       tx.set(link(workerId),{workerId,uid,inviteId:id,createdAt:stamp()});
       tx.update(invite(id),{claimedBy:uid,claimedAt:stamp()});return {workerId,already:false};
      })
    }catch(err){try{const m=await read(member(uid));if(m.exists&&m.data().role==='worker'&&m.data().active===true&&m.data().inviteId===id)return {workerId:m.data().workerId,already:true}}catch{}throw err}
   },
   async cancel(id){if(!valid(id))throw Error('invite-id');return db.runTransaction(async tx=>{const i=await tx.get(invite(id));if(!i.exists||i.data().claimedBy)throw Error('claimed');if(i.data().cancelled)return;tx.update(invite(id),{cancelled:true})})},
   async revoke(memberUid){if(!valid(memberUid)||memberUid===uid)throw Error('member-id');return db.runTransaction(async tx=>{const m=await tx.get(member(memberUid));if(!m.exists||m.data().role!=='worker')throw Error('not-worker');if(!m.data().active)return;tx.update(member(memberUid),{active:false,revokedAt:stamp(),revokedBy:uid})})}
  };
 }
 const api={service,email};if(typeof module==='object'&&module.exports)module.exports=api;else root.PSHisaabInvites=Object.freeze(api)
})(typeof window==='object'?window:globalThis);
