'use strict';
(() => {
const $=id=>document.getElementById(id);
const text=(id,s)=>{$(id).textContent=s};
let lang=1,auth,db,user,member,stages=[],workers=[],entries=[],reversals=[],workDays=[],ledger,workRegister,invitesService,sitesService,recovery,pending,operationId,busy=false,serial=0,loadAttempt=0,creatingAccount=false,issuedInvite=null,invitationRows=[],memberRows=[],customSites=[],workerChanges=[],editingWorker=null,checkingAccess=false,receiptRecord=null,verificationUser=null,verificationBusy=false,lastVerificationAt=0;
const tr=x=>x.split('|')[lang]||x.split('|')[0];
const T={
 receipt:'Money received|पैसा मिला|Paisa mila',material:'Materials|सामान|Samaan',wages:'Wages|मज़दूरी|Mazdoori',advance:'Advance|एडवांस|Advance',other:'Other expense|अन्य खर्च|Aur kharcha',
 cash:'Cash|नकद|Nakad',upi:'UPI',bank:'Bank|बैंक|Bank',cheque:'Cleared cheque|क्लियर चेक|Clear cheque',
 main:'Main work|मुख्य काम|Main kaam','c1-c4':'C1–C4','b6':'B–6',
 otherMethod:'Other|अन्य|Other', error:'Could not confirm. No success recorded. Try again with internet.|पुष्टि नहीं हुई। दोबारा इंटरनेट से कोशिश करें।|Confirm nahi hua. Internet se dobara try karein.',
 login:'Use your verified account and membership.|अपना सत्यापित खाता इस्तेमाल करें।|Verified account use karein.',
 noaccess:'Account has no access. Contact the owner.|खाते को अनुमति नहीं है। मालिक से बात करें।|Account access nahi hai. Owner se baat karein.',
 full:'Full day|पूरा दिन|Full day',half:'Half day|आधा दिन|Half day',absent:'Absent|गैरहाज़िर|Absent',
 noentry:'No entries.|कोई एंट्री नहीं।|Koi entry nahi.',
 saved:'Saved and confirmed.|दर्ज हो गया।|Record save ho gaya.',
 voided:'Cancelled / corrected|रद्द / सुधार|Cancel / sudhar'
};
const option=(sel,values,active)=>{const old=active??sel.value;sel.replaceChildren(...values.map(([v,l])=>new Option(l,v)));if([...sel.options].some(x=>x.value===old))sel.value=old};
const make=(tag,content,className)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;if(className)n.className=className;return n;};
const msg=s=>text('status',tr(s));
const fmt=PSHisaabLedger.money;
const names=['receipt','material','wages','advance','other'];
const modes=['cash','upi','bank','cheque','other'];
const baseSites=['main','c1-c4','b6'];
const allSites=()=>[...baseSites,...customSites.map(s=>s.id)];
const siteLabel=id=>T[id]?tr(T[id]):customSites.find(s=>s.id===id)?.name||id;
function eligibleWork(wid){return workDays.filter(d=>d.workerId===wid&&d.site===$('site').value&&d.date<=$('date').value&&['full','half'].includes(d.status)).sort((a,b)=>b.date.localeCompare(a.date))}
function workDateChoices(){const w=workers.find(w=>w.id===$('worker').value),historical=$('kind').value==='wages'&&w&&w.site!==$('site').value; $('workDateField').hidden=!historical;option($('workDate'),historical?eligibleWork(w.id).map(d=>[d.date,d.date+' · '+tr(T[d.status])]):[['','']]);$('workDate').required=!!historical}
function choices(){
 option($('kind'),names.map(x=>[x,tr(T[x])]));option($('method'),modes.map(x=>[x,tr(T[x==='other'?'otherMethod':x])]));
 option($('site'),allSites().map(x=>[x,siteLabel(x)]));
 option($('stage'),stages.filter(s=>s.site===$('site').value).map(s=>[s.id,tr(s.label)+' · '+fmt(s.limitPaise-s.receivedPaise)]));
 option($('worker'),workers.filter(w=>$('kind').value==='wages'?(w.site===$('site').value||eligibleWork(w.id).length>0):w.active!==false&&w.site===$('site').value).map(w=>[w.id,String(w.name||w.id)]));
 workDateChoices();
 option($('reportSite'),[['',tr('All sites|सभी साइट|Sab sites')],...allSites().map(x=>[x,siteLabel(x)])]);
 option($('inviteWorker'),workers.filter(w=>w.active!==false).map(w=>[w.id,String(w.name||w.id)]));
 option($('workerSite'),allSites().map(x=>[x,siteLabel(x)]));option($('dayWorker'),workers.filter(w=>w.active!==false).map(w=>[w.id,String(w.name||w.id)]));option($('dayStatus'),['full','half','absent'].map(x=>[x,tr(T[x])]));
 const kind=$('kind').value;$('stageField').hidden=kind!=='receipt';$('workerField').hidden=!['wages','advance'].includes(kind);
}
function renderLang(){document.documentElement.lang=lang===1?'hi':'en';document.querySelectorAll('[data-text]').forEach(n=>n.textContent=tr(n.dataset.text));choices();render();}
$('language').addEventListener('change',()=>{lang=Number($('language').value);renderLang()});
['kind','site','date'].forEach(id=>$(id).addEventListener('change',choices));
$('worker').addEventListener('change',workDateChoices);
$('search').addEventListener('input',renderEntries);
function clear(){serial++;verificationUser=null;verificationBusy=false;$('verifyPanel').hidden=true;$('loginForm').hidden=false;receiptRecord=null;if($('receiptDialog').open)$('receiptDialog').close();$('receiptBody').replaceChildren();checkingAccess=false;user=null;member=null;ledger=null;workRegister=null;invitesService=null;sitesService=null;customSites=[];workerChanges=[];editingWorker=null;if($('workerEditDialog').open)$('workerEditDialog').close();invitationRows=[];memberRows=[];issuedInvite=null;recovery=null;stages=[];workers=[];entries=[];reversals=[];workDays=[];pending=null;operationId=null;busy=false;$('saveReview').disabled=$('cancelReview').disabled=false;$('login').hidden=false;$('app').hidden=true;$('adminPanel').hidden=true;$('workerPanel').hidden=true;$('password').value='';$('inviteEmail').value='';text('inviteResult','');$('recoveryNotice').hidden=true;$('entryForm').reset();for(const id of ['workerForm','workerEditForm','workForm','newSiteForm','inviteForm'])$(id).reset();for(const id of ['reviewText','dialogStatus','recoveryText'])text(id,'');for(const id of ['worker','workDate','dayWorker','inviteWorker','editWorkerSite','workerSite','site','stage','reportSite'])$(id).replaceChildren();$('search').value='';$('date').value=$('dayDate').value=dateStr(new Date());if($('reviewDialog').open)$('reviewDialog').close();for(const id of ['stages','totals','entries','workerData','workerList','workerChanges','workDayList','myWorkDays','inviteList','memberList','periodTotals','periodWorkers'])$(id).replaceChildren();}
const list=async q=>(await q.get({source:'server'})).docs.map(d=>({...d.data(),id:d.id}));
function render(){
 if(!member)return;
 $('accountName').textContent=member.role==='admin'?tr('Admin|प्रबंधक|Admin'):tr('Worker|मज़दूर|Worker');
 $('adminPanel').hidden=member.role!=='admin';$('workerPanel').hidden=member.role!=='worker';$('export').hidden=member.role!=='admin';
 const total=stages.reduce((n,d)=>n+d.limitPaise,0),paid=stages.reduce((n,d)=>n+d.receivedPaise,0);
 $('totals').replaceChildren(...[[tr('Contract value|अनुबंध राशि|Contract value'),total],[tr('Received in new ledger|नई बही में मिला|Nayi bahi mein mila'),paid],[tr('Unrecorded against contract|नई बही में बाकी|Nayi bahi mein baki'),total-paid]].map(([s,v])=>{const x=make('div',undefined,'card');x.append(make('span',s),make('strong',fmt(v)));return x}));
 $('stages').replaceChildren(...stages.map(d=>{const x=make('div',undefined,'row');x.append(make('strong',siteLabel(d.site)+' · '+tr(d.label)),make('div',fmt(d.receivedPaise)+' / '+fmt(d.limitPaise)));return x}));
 renderEntries();renderWork();renderInvites();renderPeriod();
}
function description(d){return [tr(T[d.kind]||d.kind),fmt(d.amountPaise),d.party,d.date,tr(T[d.method==='other'?'otherMethod':d.method]||d.method),d.reference,d.workDate?tr('Prior work date|पुराने काम की तारीख़|Purane kaam ki date')+': '+d.workDate:''].filter(Boolean).join(' · ')}
function renderEntries(){const target=$('entries'),search=$('search').value.toLowerCase().trim(),voided=new Map(reversals.map(r=>[r.entryId,r]));const shown=entries.filter(d=>description(d).toLowerCase().includes(search)).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 target.replaceChildren(...shown.map(d=>{const r=voided.get(d.id),row=make('article',undefined,'row'+(r?' voided':''));row.append(make('strong',description(d)),make('p',d.id,'muted'));const detail=make('button',tr('View record|रसीद देखें|Record dekhein'));detail.type='button';detail.onclick=()=>openReceipt(d);row.append(detail);if(r)row.append(make('p',tr(T.voided)+': '+r.reason));else if(member?.role==='admin'){const button=make('button',tr('Correct / cancel|सुधार / रद्द|Sudhar / cancel'));button.type='button';button.onclick=()=>openCorrection(d);row.append(button)}return row}));
 if(!shown.length)target.append(make('p',tr(T.noentry),'muted'));
}
async function verifySession(){
 if(checkingAccess||busy||!user||!member||document.hidden)return;
 checkingAccess=true;const token=serial,who=user.uid,expected=member;
 try{
  const current=await db.collection('psHisaabMembers').doc(who).get({source:'server'});
  if(serial!==token||user?.uid!==who)return;
  if(!current.exists||current.data().active!==true||current.data().role!==expected.role||(expected.role==='worker'&&current.data().workerId!==expected.workerId))throw Error('membership');
 }catch{
  if(serial!==token||user?.uid!==who)return;
  clear();msg('Access could not be verified. Sign in again with internet.|अनुमति की पुष्टि नहीं हुई। इंटरनेट से फिर लॉग इन करें।|Access confirm nahi hua. Internet se login karein.');
  try{await auth.signOut()}catch{}
 }finally{if(serial===token)checkingAccess=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)verifySession()});
window.addEventListener('focus',verifySession);
setInterval(verifySession,60000);
async function load(){
 const token=serial,attempt=++loadAttempt,sessionUser=user,sessionMember=member,who=user?.uid,role=member?.role;
 const isCurrent=()=>!!who&&serial===token&&loadAttempt===attempt&&user===sessionUser&&member===sessionMember&&auth?.currentUser===sessionUser;
 if(!who||!role)throw Error('auth');
 if(!isCurrent())return;
 try{
 const current=await db.collection('psHisaabMembers').doc(who).get({source:'server'});
 if(!isCurrent())return;
 if(!current.exists||current.data().active!==true||current.data().role!==role||(role==='worker'&&current.data().workerId!==member.workerId)){await auth.signOut();throw Error('membership')}
 if(role==='admin'){
  const [s,w,e,r,d,iv,mr,cs,wc]=await Promise.all(['psHisaabStages','psHisaabWorkers','psHisaabEntries','psHisaabReversals','psHisaabWorkDays','psHisaabInvites','psHisaabMembers','psHisaabSites','psHisaabWorkerChanges'].map(c=>list(db.collection(c))));
  if(!isCurrent())return;
  customSites=cs;stages=s.sort((a,b)=>allSites().indexOf(a.site)-allSites().indexOf(b.site)||a.id.localeCompare(b.id));workers=w.map(({id,name,site,dailyRatePaise,active,revision})=>({id,name,site,dailyRatePaise,active,revision}));workerChanges=wc;entries=e;reversals=r;workDays=d;invitationRows=iv;memberRows=mr;
 }else{
  const wid=member.workerId;const [newProfile,e,r,d]=await Promise.all([db.collection('psHisaabWorkers').doc(wid).get({source:'server'}),...['psHisaabEntries','psHisaabReversals','psHisaabWorkDays'].map(c=>list(db.collection(c).where('workerId','==',wid)))]);
  if(!isCurrent())return;
  entries=e;reversals=r;workDays=d;workers=newProfile.exists?[{...newProfile.data(),id:wid}]:[];const target=$('workerData');target.replaceChildren(make('h3',String(newProfile.data()?.name||tr('My record|मेरा हिसाब|Mera record'))));
  if(!newProfile.exists){target.append(make('p',tr('Worker profile unavailable. Contact the owner.|मज़दूर प्रोफ़ाइल नहीं मिली। मालिक से बात करें।|Worker profile nahi mila. Owner se baat karein.')))}
  target.append(make('p',tr('This account shows only the new register. Old records are archived privately.|इस खाते में सिर्फ नई बही दिखती है। पुराने रिकॉर्ड निजी संग्रह में हैं।|Yeh account sirf nayi bahi dikhata hai. Purane records private archive mein hain.'),'muted'));
 }
 choices();render();$('login').hidden=true;$('app').hidden=false;
 }catch(error){if(isCurrent())throw error}
}
async function onAuth(u){
 if(creatingAccount&&u)return;
 clear();if(!u)return;const token=serial;
 try{await u.reload();if(serial!==token)return;if(!u.emailVerified){verificationUser=u;$('loginForm').hidden=true;$('verifyPanel').hidden=false;msg('Verify your email before signing in.|लॉग इन से पहले ईमेल सत्यापित करें।|Login se pehle email verify karein.');return}
  if(typeof u.getIdToken==='function')await u.getIdToken(true);
  let fresh=await db.collection('psHisaabMembers').doc(u.uid).get({source:'server'});
  if(serial!==token)return;
  const code=$('inviteCode').value.trim();
  if(!fresh.exists&&code){
   const claim=PSHisaabInvites.service(db,()=>firebase.firestore.FieldValue.serverTimestamp(),ms=>firebase.firestore.Timestamp.fromMillis(ms),u.uid);
   try{await claim.redeem(code,u.email||$('email').value.trim());fresh=await db.collection('psHisaabMembers').doc(u.uid).get({source:'server'})}
   catch{msg('Invitation invalid, expired or not for this email. Contact the owner.|कोड गलत, समाप्त या इस ईमेल के लिए नहीं है। मालिक से बात करें।|Invite galat, expire ya is email ke liye nahi hai. Owner se baat karein.');await auth.signOut();return}
  }
  if(serial!==token)return;
  if(!fresh.exists||!fresh.data().active||!['admin','worker'].includes(fresh.data().role)||fresh.data().role==='worker'&&!fresh.data().workerId){msg(T.noaccess);await auth.signOut();return}
  user=u;member=fresh.data();$('inviteCode').value='';
  ledger=PSHisaabLedger.createLedger(db,()=>firebase.firestore.FieldValue.serverTimestamp(),u.uid);
  workRegister=PSHisaabWork.register(db,()=>firebase.firestore.FieldValue.serverTimestamp(),u.uid);
  invitesService=PSHisaabInvites.service(db,()=>firebase.firestore.FieldValue.serverTimestamp(),ms=>firebase.firestore.Timestamp.fromMillis(ms),u.uid);
  sitesService=PSHisaabSites.service(db,()=>firebase.firestore.FieldValue.serverTimestamp(),u.uid);
  if(member.role==='admin')recovery=PSHisaabRecovery.create(localStorage,crypto,u.uid);
  await load();if(serial!==token||user!==u||auth?.currentUser!==u)return;msg('');showRecovery();
 }catch(e){if(serial===token&&auth?.currentUser===u){clear();msg(T.error)}}
}
$('loginForm').onsubmit=async e=>{e.preventDefault();if(!auth||creatingAccount||verificationUser){msg(T.error);return}try{await auth.signInWithEmailAndPassword($('email').value.trim(),$('password').value);$('password').value=''}catch(e){msg(T.login)}};
function verificationCurrent(who,token){return verificationUser===who&&serial===token&&!!who&&(!('currentUser' in auth)||auth.currentUser===who)}
$('sendVerifyMail').onclick=async()=>{
 const who=verificationUser,token=serial;if(!verificationCurrent(who,token)||verificationBusy)return;
 if(Date.now()-lastVerificationAt<60000){msg('Please wait one minute before sending again.|फिर भेजने से पहले एक मिनट रुकें।|Dobara bhejne se pehle ek minute rukein.');return}
 verificationBusy=true;lastVerificationAt=Date.now();
 try{await who.sendEmailVerification();if(verificationCurrent(who,token))msg('Check your email and verify, then tap check again.|ईमेल में लिंक खोलें, फिर जाँचें।|Email verify karein, fir check karein.')}catch{if(verificationCurrent(who,token))msg(T.error)}finally{if(verificationCurrent(who,token))verificationBusy=false}
};
$('checkVerifyMail').onclick=async()=>{const who=verificationUser,token=serial;if(!verificationCurrent(who,token)||verificationBusy)return;verificationBusy=true;try{await who.reload();if(!verificationCurrent(who,token))return;if(who.emailVerified)await onAuth(who);else msg('Email not verified yet.|ईमेल अभी सत्यापित नहीं है।|Email abhi verify nahi hai.')}catch{if(verificationCurrent(who,token))msg(T.error)}finally{if(verificationCurrent(who,token))verificationBusy=false}};
$('cancelVerifyMail').onclick=async()=>{const who=verificationUser,token=serial;if(!verificationCurrent(who,token)||verificationBusy)return;verificationBusy=true;try{await auth.signOut();if(verificationCurrent(who,token))clear()}catch{if(verificationCurrent(who,token))msg(T.error)}finally{if(verificationCurrent(who,token))verificationBusy=false}};
$('registerAccount').onclick=async()=>{
 if(!auth||creatingAccount||!$('loginForm').reportValidity())return;
 const code=$('inviteCode').value.trim(),address=$('email').value.trim(),password=$('password').value;
 if(!/^[a-zA-Z0-9_-]{1,100}$/.test(code)||password.length<8){msg('Enter your invitation code and at least eight password characters.|आमंत्रण कोड और कम से कम आठ अक्षर का पासवर्ड दें।|Invite code aur kam se kam 8 character password dein.');return}
 if(!confirm(tr('Create an account for this email and send a verification email?|इस ईमेल का खाता बनाएँ और सत्यापन ईमेल भेजें?|Email ka account banayein aur verification mail bhejein?')))return;
 creatingAccount=true;$('registerAccount').disabled=true;
 try{const result=await auth.createUserWithEmailAndPassword(address,password);await result.user.sendEmailVerification();await auth.signOut();msg('Check your email. Verify it, then sign in with the same invitation code.|ईमेल देखें। सत्यापित करके उसी कोड से लॉग इन करें।|Email verify karein, fir wahi code se login karein.')}
 catch{try{await auth.signOut()}catch{}msg('Account setup could not be confirmed. If an account already exists, sign in or reset its password.|खाता बनाने की पुष्टि नहीं हुई। पुराना खाता हो तो लॉग इन या पासवर्ड रीसेट करें।|Account confirm nahi hua. Purana account hai toh login/reset karein.')}
 finally{creatingAccount=false;$('registerAccount').disabled=false;$('password').value=''}
};
$('forgot').onclick=async()=>{if(!auth||!$('email').reportValidity())return;try{await auth.sendPasswordResetEmail($('email').value.trim());msg('If the account exists, check its email for the reset link.|खाता है तो ईमेल में लिंक देखें।|Account hai toh email mein reset link dekhein.')}catch(e){msg(T.error)}};
$('logout').onclick=()=>{if(!busy){$('inviteCode').value='';auth?.signOut()}};
window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue=''}});
$('refresh').onclick=()=>load().catch(()=>msg(T.error));
$('date').value=new Date().toLocaleDateString('en-CA');$('dayDate').value=$('date').value;
const today=new Date(),dateStr=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
$('reportFrom').value=dateStr(new Date(today.getFullYear(),today.getMonth(),1));$('reportTo').value=dateStr(today);
for(const k of ['reportFrom','reportTo','reportSite'])$(k).addEventListener('change',renderPeriod);
function renderPeriod(){
 if(!member)return;
 $('reportSiteField').hidden=member.role!=='admin';
 const target=$('periodTotals'),rows=$('periodWorkers');
 try{const data=PSHisaabReport.report(periodInput());
 const pairs=member.role==='admin'?[[tr('Money received|पैसा मिला|Paisa mila'),data.receiptPaise],[tr('Materials|सामान|Samaan'),data.materialPaise],[tr('Other expenses|अन्य खर्च|Anya kharch'),data.otherPaise],[tr('Recorded movement|दर्ज लेनदेन का अंतर|Darj len-den ka antar'),data.recordedCashMovementPaise]]:[];
 pairs.push([tr('Attendance earnings|हाज़िरी से कमाई|Haazri ki kamai'),data.earnedPaise],[tr('Wages paid|मज़दूरी भुगतान|Mazdoori payment'),data.wagesPaise],[tr('Advances paid|एडवांस भुगतान|Advance payment'),data.advancePaise]);
 target.replaceChildren(...pairs.map(([title,n])=>{const c=make('div',undefined,'card');c.append(make('span',title),make('strong',fmt(n)));return c}));
 rows.replaceChildren(...data.rows.map(w=>{const x=make('article',undefined,'row');x.append(make('strong',w.name),make('div',tr('Full / half / absent|पूरा / आधा / गैरहाज़िर|Full / half / absent')+': '+w.daysFull+' / '+w.daysHalf+' / '+w.daysAbsent+' · '+w.overtimeMinutes+' min'),make('p',tr('Earned / paid / advance|कमाई / भुगतान / एडवांस|Kamai / paid / advance')+': '+[w.earnedPaise,w.wagesPaise,w.advancePaise].map(fmt).join(' / ')));return x}));
 }catch{target.replaceChildren(make('p',tr('Check the date range or invalid ledger records. No total shown.|तारीख़ या गलत हिसाब रिकॉर्ड जाँचें। कुल रकम नहीं दिखाई गई।|Date range ya galat hisaab record check karein. Total nahi dikhaya.')));rows.replaceChildren()}
}
function renderInvites(){
 if(member?.role!=='admin')return;
 $('inviteList').replaceChildren(...invitationRows.map(i=>{const row=make('article',undefined,'row');const expiry=i.expiresAt?.toDate?.()||null;row.append(make('strong',(workers.find(w=>w.id===i.workerId)?.name||i.workerId)+' · '+i.email),make('p',i.claimedBy?tr('Claimed|खाता जुड़ा|Account linked'):i.cancelled?tr('Cancelled|रद्द|Cancelled'):expiry&&expiry.getTime()<Date.now()?tr('Expired|समाप्त|Expired'):tr('Invite code|आमंत्रण कोड|Invite code')+': '+i.id));if(!i.claimedBy&&!i.cancelled){const b=make('button',tr('Cancel invite|आमंत्रण रद्द|Invite cancel'));b.type='button';b.onclick=async()=>{if(confirm(tr('Cancel this invitation?|आमंत्रण रद्द करें?|Invite cancel karein?')))try{await invitesService.cancel(i.id);await load()}catch{msg(T.error)}};row.append(b)}return row}));
 $('memberList').replaceChildren(...memberRows.filter(m=>m.role==='worker').map(m=>{const row=make('article',undefined,'row');row.append(make('strong',(workers.find(w=>w.id===m.workerId)?.name||m.workerId)+' · '+(m.active?tr('Account active|खाता चालू|Account active'):tr('Access revoked|खाता बंद|Access revoked'))));if(m.active){const b=make('button',tr('Revoke access|खाता बंद करें|Access band'));b.type='button';b.onclick=async()=>{if(confirm(tr('Revoke worker access? Records remain preserved.|मज़दूर की अनुमति बंद करें? रिकॉर्ड सुरक्षित रहेंगे।|Worker access band karein? Records safe rahenge.')))try{await invitesService.revoke(m.id);await load()}catch{msg(T.error)}};row.append(b)}return row}));
}
$('inviteForm').onsubmit=async e=>{
 e.preventDefault();if(member?.role!=='admin'||!invitesService||busy)return;
 const w=$('inviteWorker').value,address=$('inviteEmail').value;
 try{
 const mail=PSHisaabInvites.email(address);
 if(issuedInvite&&(issuedInvite.workerId!==w||issuedInvite.email!==mail)){msg('Retry or review the previous invitation first.|पहले पिछला आमंत्रण जाँचें।|Pehle previous invite check karein.');return}
 if(!issuedInvite){if(!confirm(tr('Create a 24-hour invitation for this email?|इस ईमेल के लिए 24 घंटे का आमंत्रण बनाएँ?|Is email ke liye 24-hour invite banayein?')))return;issuedInvite={id:crypto.randomUUID(),workerId:w,email:mail}}
 busy=true;$('inviteForm').querySelector('button').disabled=true;
 const saved=await invitesService.issue(issuedInvite.id,w,mail);
 text('inviteResult',tr('Share this one-time code with the worker: |यह एक बार वाला कोड मज़दूर को दें: |One-time code worker ko dein: ')+saved.id);issuedInvite=null;$('inviteEmail').value='';await load();
 }catch{msg('Invitation not confirmed. Retry the same details, or refresh to inspect its status.|आमंत्रण की पुष्टि नहीं हुई। वही जानकारी दोबारा दें या सूची देखें।|Invite confirm nahi hua. Wahi details retry ya list check karein.')}
 finally{busy=false;$('inviteForm').querySelector('button').disabled=false}
};
function renderWork(){
 const target=member?.role==='admin'?$('workDayList'):$('myWorkDays');
 $('workerList').replaceChildren(...workers.map(w=>{const row=make('article',undefined,'row');row.append(make('strong',w.name+' · '+fmt(w.dailyRatePaise)+' / '+tr('day|दिन|din')+' · '+siteLabel(w.site)),make('p',w.active?tr('Active|काम पर|Active'):tr('Inactive|काम बंद|Inactive'),'muted'));if(member?.role==='admin'){const b=make('button',tr('Edit worker|जानकारी बदलें|Edit worker'));b.type='button';b.onclick=()=>openWorkerEdit(w);row.append(b)}return row}));
 $('workerChanges').replaceChildren(...workerChanges.slice().sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)||b.revision-a.revision).map(c=>{const row=make('article',undefined,'row');row.append(make('strong',c.previous.name+' → '+c.next.name),make('p',fmt(c.previous.dailyRatePaise)+' → '+fmt(c.next.dailyRatePaise)+' · '+siteLabel(c.previous.site)+' → '+siteLabel(c.next.site)),make('p',tr('Reason|कारण|Reason')+': '+c.reason));return row}));
 target.replaceChildren(...workDays.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(d=>{const row=make('article',undefined,'row');const name=workers.find(w=>w.id===d.workerId)?.name||d.workerId;const statusLabel=['full','half','absent'].includes(d.status)?tr(T[d.status]):tr('Invalid attendance|गलत हाज़िरी|Galat haazri');row.append(make('strong',name+' · '+d.date+' · '+statusLabel));try{row.append(make('div',tr('Recorded daily earnings|दर्ज दिन की कमाई|Darj din ki kamai')+': '+fmt(PSHisaabWork.dayPay(d))+' · '+d.overtimeMinutes+' min'))}catch{row.append(make('p',tr('Invalid pay record. Review before paying.|गलत भुगतान रिकॉर्ड। भुगतान से पहले जाँचें।|Galat pay record. Payment se pehle check karein.')))};if(d.revision)row.append(make('div',tr('Corrected record|सुधारी एंट्री|Sudhari entry'),'muted'));if(member?.role==='admin'){const b=make('button',tr('Correct attendance|हाज़िरी सुधारें|Haazri sudharein'));b.type='button';b.onclick=()=>{const status=prompt(tr('Type full, half or absent|full, half या absent लिखें|full, half ya absent likhein'),d.status);if(status===null)return;const mins=prompt(tr('Overtime minutes|ओवरटाइम मिनट|Overtime minutes'),String(d.overtimeMinutes));if(mins===null)return;const rate=prompt(tr('Overtime rate ₹ per hour|ओवरटाइम प्रति घंटा ₹|Overtime rate ₹'),String(d.overtimeRatePaise/100));if(rate===null)return;const reason=prompt(tr('Correction reason|सुधार का कारण|Sudhar ka reason'));if(reason===null)return;try{const raw={workerId:d.workerId,date:d.date,status,overtimeMinutes:mins,overtimeRate:rate};PSHisaabWork.checkedDay(raw);if(reason.trim().length<3)throw Error();operationId=crypto.randomUUID();pending={workCorrection:true,raw,reason,revision:d.revision};showReview(name+' · '+d.date+' · '+tr(T[status])+' · '+mins+' min · '+reason)}catch{msg(T.error)}};row.append(b)}return row}));
 if(!workDays.length)target.append(make('p',tr(T.noentry),'muted'));
}
function openWorkerEdit(w){if(busy||member?.role!=='admin')return;editingWorker=w;option($('editWorkerSite'),allSites().map(x=>[x,siteLabel(x)]),w.site);$('editWorkerName').value=w.name;$('editWorkerRate').value=String(w.dailyRatePaise/100);$('editWorkerActive').value=w.active?'active':'inactive';$('editWorkerReason').value='';$('workerEditDialog').showModal()}
$('cancelWorkerEdit').onclick=()=>{$('workerEditDialog').close();editingWorker=null};
$('workerEditForm').onsubmit=e=>{e.preventDefault();if(!editingWorker||busy||member?.role!=='admin')return;try{const w=editingWorker,raw={name:$('editWorkerName').value,site:$('editWorkerSite').value,dailyRate:$('editWorkerRate').value,active:$('editWorkerActive').value==='active'},d=PSHisaabWork.workerFields(raw),reason=$('editWorkerReason').value.trim();if(reason.length<3)throw Error();operationId=crypto.randomUUID();pending={workerEdit:true,workerId:w.id,raw,reason,revision:w.revision};$('workerEditDialog').close();editingWorker=null;showReview(w.name+' → '+d.name+' · '+fmt(w.dailyRatePaise)+' → '+fmt(d.dailyRatePaise)+' · '+siteLabel(w.site)+' → '+siteLabel(d.site)+' · '+(raw.active?tr('Active|काम पर|Active'):tr('Inactive|काम बंद|Inactive'))+' · '+reason)}catch{msg(T.error)}};
$('newSiteForm').onsubmit=e=>{e.preventDefault();if(member?.role!=='admin'||!sitesService||busy)return;try{const raw={name:$('siteName').value,contractAmount:$('siteContract').value};const d=PSHisaabSites.fields(raw);operationId='site-'+crypto.randomUUID();pending={newSite:true,raw};showReview(d.name+' · '+tr('Owner-entered contract|आपकी भरी अनुबंध राशि|Aapki contract rakam')+': '+fmt(d.contractPaise))}catch{msg(T.error)}};
$('workerForm').onsubmit=e=>{e.preventDefault();if(!workRegister||busy)return;try{const raw={name:$('workerName').value,site:$('workerSite').value,dailyRate:$('dailyRate').value};const d=PSHisaabWork.workerFields(raw);operationId=crypto.randomUUID();pending={newWorker:true,raw};showReview(d.name+' · '+siteLabel(d.site)+' · '+fmt(d.dailyRatePaise)+' / '+tr('day|दिन|din'))}catch{msg(T.error)}};
$('workForm').onsubmit=e=>{e.preventDefault();if(!workRegister||busy)return;try{const raw={workerId:$('dayWorker').value,date:$('dayDate').value,status:$('dayStatus').value,overtimeMinutes:$('otMinutes').value,overtimeRate:$('otRate').value};const d=PSHisaabWork.checkedDay(raw);operationId=d.workerId+'_'+d.date;pending={markWork:true,raw};showReview((workers.find(w=>w.id===d.workerId)?.name||d.workerId)+' · '+d.date+' · '+tr(T[d.status])+' · '+d.overtimeMinutes+' min')}catch{msg(T.error)}};
function showReview(s){text('reviewText',s);text('dialogStatus','');$('reviewDialog').showModal();}
$('entryForm').onsubmit=e=>{e.preventDefault();if(member?.role!=='admin'||!ledger||busy)return;try{
 const v=id=>$(id).value,kind=v('kind'),raw={kind,site:v('site'),stageId:kind==='receipt'?v('stage'):'',workerId:['wages','advance'].includes(kind)?v('worker'):'',amount:v('amount'),date:v('date'),party:v('party'),method:v('method'),reference:v('reference'),workDate:kind==='wages'&&!$('workDateField').hidden?v('workDate'):''};if(kind==='wages'&&!$('workDateField').hidden&&!raw.workDate)throw Error('work-date');
 const d=PSHisaabLedger.formEntry(raw);operationId=crypto.randomUUID();pending={raw};const duplicate=entries.some(x=>x.kind===d.kind&&x.amountPaise===d.amountPaise&&x.date===d.date&&x.party===d.party&&x.site===d.site&&!reversals.some(r=>r.entryId===x.id));showReview((duplicate?tr('Similar record found. Check before saving.|मिलती-जुलती एंट्री मौजूद है। पहले जाँचें।|Similar entry hai. Pehle check karein.')+'\n\n':'')+description(d));
 }catch{msg('Check amount, date and required fields.|रकम, तारीख़ और जानकारी जाँचें।|Rakam, date aur details check karein.')}};
function openCorrection(d){const reason=prompt(tr('Reason for cancelling the record (original is retained):|रद्द करने का कारण (पुरानी एंट्री रहेगी):|Cancel ka reason (purani entry rahegi):'));if(reason===null||reason.trim().length<3)return;operationId=d.id;pending={reverse:true,reason};showReview(description(d)+'\n'+tr(T.voided)+': '+reason)}
$('cancelReview').onclick=()=>{if(!busy){pending=null;operationId=null;$('reviewDialog').close()}};
$('reviewDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();else{pending=null;operationId=null}});
$('readReview').onclick=()=>{if(window.HisaabNative){window.HisaabNative.speak($('reviewText').textContent,lang===0?'en-IN':'hi-IN');return}if('speechSynthesis'in window){const u=new SpeechSynthesisUtterance($('reviewText').textContent);u.lang=lang===0?'en-IN':'hi-IN';speechSynthesis.cancel();speechSynthesis.speak(u)}};
function recoveryType(op){return op.newSite?'newSite':op.newWorker?'newWorker':op.workerEdit?'workerEdit':op.markWork?'markWork':op.workCorrection?'workCorrection':op.reverse?'reverse':'entry'}
function showRecovery(){
 try{const marker=recovery?.read();$('recoveryNotice').hidden=!marker;if(marker)text('recoveryText',tr('A previous entry was not fully confirmed. Check the record or re-enter the exact same details; a different entry is blocked until reconciliation.|पिछली एंट्री की पुष्टि बाकी है। रिकॉर्ड जाँचें या वही जानकारी फिर भरें। दूसरी एंट्री अभी नहीं होगी।|Pichhli entry confirm nahi hui. Record check karein ya wahi details retry karein.')+' · '+marker.id)}catch{$('recoveryNotice').hidden=false;text('recoveryText',tr('Local recovery unavailable; avoid entering payments.|पुरानी एंट्री की जाँच नहीं हो पा रही। अभी भुगतान दर्ज न करें।|Recovery nahi ho rahi. Payment mat likhein.'))}
}
$('checkRecovery').onclick=async()=>{
 if(!user||!recovery||busy)return;
 const token=serial,sessionUser=user,who=user.uid,sessionRecovery=recovery,sessionDb=db;
 const current=()=>serial===token&&user===sessionUser&&auth?.currentUser?.uid===who&&recovery===sessionRecovery&&!busy;
 if(!current())return;
 let marker,cleared=false;
 try{marker=sessionRecovery.read();if(!marker){showRecovery();return}
 const currentMarker=()=>current()&&sessionRecovery.matches(marker);
 const snap=await sessionDb.collection(sessionRecovery.collection(marker)).doc(marker.id).get({source:'server'});
 if(!currentMarker())return;
 if(!snap.exists){msg('Record not found yet. Retry the exact previous entry, not a different one.|अभी रिकॉर्ड नहीं मिला। वही पिछली एंट्री दोबारा भरें।|Record abhi nahi mila. Wahi previous entry retry karein.');return}
 const own=(snap.data().createdBy===who);
 if(confirm(tr(own?'Previous operation exists on server. Review the record, then clear the pending flag? |पिछली एंट्री सर्वर पर है। रिकॉर्ड जाँचकर लंबित निशान हटाएँ? |Previous operation server pe hai. Check karke pending hata dein?':'A record already occupies this ID. Review the ledger before clearing the pending flag.|इस ID पर रिकॉर्ड मौजूद है। लंबित निशान हटाने से पहले बही जाँचें।|Is ID par record hai; bahi check karein.'))&&currentMarker()){
  // An identical deterministic attendance ID may belong to a newer marker.
  if(!sessionRecovery.clear(marker.id,marker))return;cleared=true;
  await load();if(current())showRecovery();
 }
 }catch{if(current()){try{if(cleared||!marker||sessionRecovery.matches(marker))msg(T.error)}catch{msg(T.error)}}}
};
$('saveReview').onclick=async()=>{if(!pending||busy||!ledger||!user)return;
 // Bind the reviewed operation to this verified session before the async recovery digest.
 const token=serial,who=user.uid,sessionUser=user,sessionRecovery=recovery,sessionLedger=ledger,sessionWork=workRegister,sessionSites=sitesService;
 const current=()=>serial===token&&user===sessionUser&&auth?.currentUser?.uid===who;
 if(!current())return;busy=true;$('saveReview').disabled=$('cancelReview').disabled=true;let id=operationId;const op=pending;try{
 if(!sessionRecovery)throw Error('local-recovery-unavailable');id=await sessionRecovery.prepare(recoveryType(op),id,op.reverse?{...op,entryId:id}:op,current);
 if(!current())return;operationId=id;
 if(op.newSite)await sessionSites.create(id,op.raw);else if(op.newWorker)await sessionWork.createWorker(id,op.raw);else if(op.workerEdit)await sessionWork.editWorker(id,op.workerId,op.raw,op.reason,op.revision);else if(op.markWork)await sessionWork.mark(op.raw);else if(op.workCorrection)await sessionWork.correct(id,op.raw,op.reason,op.revision);else if(op.reverse)await sessionLedger.reverse(id,op.reason);else await sessionLedger.record(id,op.raw);
 if(!current())return;
 sessionRecovery.clear(id);showRecovery();pending=null;operationId=null;$('reviewDialog').close();msg(T.saved);if(op.newSite){$('siteName').value='';$('siteContract').value=''}else if(op.newWorker){$('workerName').value='';$('dailyRate').value=''}else if(op.markWork){$('otMinutes').value='0';$('otRate').value=''}else if(!op.reverse&&!op.workCorrection&&!op.workerEdit){$('amount').value='';$('reference').value='';}try{await load()}catch{if(current())msg('Saved, but refresh failed. Refresh before another entry.|दर्ज हो गया, लेकिन नई सूची नहीं आई। पहले फिर देखें।|Save hua, refresh nahi hua. Pehle refresh karein.')}
 }catch(e){if(current()){if(['overpayment','stage','site-name','site-id','worker','duplicate-day','changed','reason','reconcile','missing','collision','already-reversed','amount','date','entry','account','minutes','rate','party','day','correction','worker-edit','no-change','work-date'].includes(e.message)){try{sessionRecovery.clear(id)}catch{}}showRecovery();text('dialogStatus',e.message==='pending-other-operation'?tr('Previous entry must be reconciled first.|पहले पिछली एंट्री जाँचें।|Pehle pichhli entry check karein.'):tr(T.error)+' '+tr('Retry this same entry without closing.|इसी एंट्री को बंद किए बिना फिर कोशिश करें।|Isi entry ko band kiye bina retry karein.'))}}finally{if(current()){busy=false;$('saveReview').disabled=$('cancelReview').disabled=false}}};
function periodInput(){if(!member||!['admin','worker'].includes(member.role)||member.role==='worker'&&(typeof member.workerId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(member.workerId)))throw Error('auth');return {entries,reversals,workDays,workers,from:$('reportFrom').value,to:$('reportTo').value,site:member.role==='admin'?$('reportSite').value:'',workerId:member.role==='worker'?member.workerId:''}}
async function exportAccess(){
 const token=serial,who=user?.uid,m=member,role=m?.role,workerId=m?.workerId;
 const current=()=>!!who&&serial===token&&user?.uid===who&&auth?.currentUser?.uid===who&&member===m&&m?.role===role&&m?.workerId===workerId&&!busy;
 if(!m||!current())return null;
 try{
  const snapshot=await db.collection('psHisaabMembers').doc(who).get({source:'server'});
  if(!current())return null;
  if(!snapshot.exists||snapshot.data().active!==true||snapshot.data().role!==role||(role==='worker'&&snapshot.data().workerId!==workerId))throw Error('membership');
  return current;
 }catch{if(current()){clear();msg(T.noaccess);try{await auth.signOut()}catch{}}return null}
}
function exportSnapshot(){return {entries,reversals,workers,workDays}}
function sameExportSnapshot(s){return s.entries===entries&&s.reversals===reversals&&s.workers===workers&&s.workDays===workDays}
function exportChanged(){msg('Report selection changed. Review and export again.|रिपोर्ट बदल गई। फिर जाँचकर सेव करें।|Report badal gayi. Dobara review karke save karein.')}

function saveCsv(data,filename){if(window.HisaabNative){if(data.length>800000||new TextEncoder().encode(data).length>1000000){msg('Report too large for phone export. Select a shorter date range or use the website.|रिपोर्ट बड़ी है। कम तारीख़ें चुनें या वेबसाइट इस्तेमाल करें।|Report badi hai. Chhoti date range ya website use karein.');return}window.HisaabNative.exportCsv(data);return}const url=URL.createObjectURL(new Blob(['\uFEFF'+data],{type:'text/csv;charset=utf-8'}));const a=make('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const confirmExport=()=>confirm(tr('Save private financial information? Choose a location you control, not a shared folder.|निजी हिसाब सेव करें? अपनी सुरक्षित जगह चुनें, साझा फ़ोल्डर नहीं।|Private hisaab save karein? Apni safe jagah chunein, shared folder nahi.'));
$('exportPeriod').onclick=async()=>{try{
 const input=periodInput();if(!confirmExport())return;const authorized=await exportAccess();if(!authorized||!authorized())return;
 const now=periodInput();if(!sameExportSnapshot(input)||['from','to','site','workerId'].some(k=>input[k]!==now[k])){exportChanged();return}
 saveCsv(PSHisaabReport.periodCsv(input,{role:member.role,siteLabel:input.site?siteLabel(input.site):'All accessible sites'}),'PS-Hisaab-period.csv')
 }catch{msg(T.error)}};
function recordRows(d){const r=reversals.find(x=>x.entryId===d.id);return [
 ['Record ID',d.id],['Status',r?'Cancelled / corrected':'Recorded (not a bank confirmation)'],['Type',d.kind],['Site',siteLabel(d.site)],['Worker',workers.find(w=>w.id===d.workerId)?.name||d.workerId||''],['Date',d.date],['Party',d.party],['AmountPaise',d.amountPaise],['Method',d.method],['Reference',d.reference||''],['Prior work date',d.workDate||''],...(r?[['Correction reason',r.reason]]:[])
]}
function openReceipt(d){if(!member||!entries.some(e=>e.id===d.id)||(member.role==='worker'&&d.workerId!==member.workerId))return;
 receiptRecord=d.id;const r=reversals.find(x=>x.entryId===d.id),body=$('receiptBody');body.replaceChildren(make('h3','PS Construction · '+tr(T[d.kind]||d.kind)),make('strong',fmt(d.amountPaise)),make('p',r?tr(T.voided)+': '+r.reason:tr('Recorded entry. Not proof of bank transfer.|दर्ज एंट्री। बैंक ट्रांसफ़र का प्रमाण नहीं।|Darj entry. Bank transfer ka proof nahi.')),make('p',siteLabel(d.site)+' · '+d.date),make('p',d.party+' · '+tr(T[d.method==='other'?'otherMethod':d.method]||d.method)),make('p',d.reference||''),make('p',d.workDate?tr('Prior work date|पुराने काम की तारीख़|Purane kaam ki date')+': '+d.workDate:''),make('small',d.id));$('printReceipt').hidden=!!window.HisaabNative;$('receiptDialog').showModal()
}
$('closeReceipt').onclick=()=>{$('receiptDialog').close();receiptRecord=null;$('receiptBody').replaceChildren()};
$('receiptDialog').addEventListener('close',()=>{receiptRecord=null;$('receiptBody').replaceChildren()});
async function reviewedReceipt(){
 const id=receiptRecord,scope=exportSnapshot();if(!id||!$('receiptDialog').open||!confirmExport())return null;
 const authorized=await exportAccess();if(!authorized||!authorized())return null;
 if(receiptRecord!==id||!$('receiptDialog').open||!sameExportSnapshot(scope)){exportChanged();return null}
 const d=entries.find(e=>e.id===id);
 return d&&(member.role==='admin'||d.workerId===member.workerId)?{d,authorized,scope,id}:null;
}
$('downloadReceipt').onclick=async()=>{const result=await reviewedReceipt();if(!result||!result.authorized()||receiptRecord!==result.id||!sameExportSnapshot(result.scope)||!$('receiptDialog').open)return;saveCsv(PSHisaabReport.csvRows([['PS Construction - New register record'],...recordRows(result.d)]),'PS-Hisaab-record.csv')};
$('printReceipt').onclick=async()=>{if(window.HisaabNative)return;const result=await reviewedReceipt();if(!result||!result.authorized()||receiptRecord!==result.id||!sameExportSnapshot(result.scope)||!$('receiptDialog').open)return;document.body.classList.add('printing-receipt');try{window.print()}finally{document.body.classList.remove('printing-receipt')}};
$('export').onclick=async()=>{if(member?.role!=='admin')return;const scope=exportSnapshot();if(!confirmExport())return;const authorized=await exportAccess();if(!authorized||!authorized()||member?.role!=='admin')return;if(!sameExportSnapshot(scope)){exportChanged();return}const reversed=new Set(reversals.map(x=>x.entryId));saveCsv(PSHisaabReport.csvRows([['ID','Type','Site','Worker','AmountPaise','Date','Party','Method','Reference','Status','PriorWorkDate'],...entries.map(x=>[x.id,x.kind,x.site,x.workerId,x.amountPaise,x.date,x.party,x.method,x.reference,reversed.has(x.id)?'cancelled':'active',x.workDate||''])]),'PS-Hisaab-private.csv')};
renderLang();
try{
  // Fail closed until the rules, trusted membership bootstrap and migration have been approved and verified.
  if(window.PS_HISAAB_RELEASE_READY!==true){$('loginForm').querySelectorAll('input,button').forEach(n=>n.disabled=true);msg('Staged build. Secure account setup is not enabled yet.|टेस्ट संस्करण। सुरक्षित खाता अभी चालू नहीं है।|Staged build. Secure account setup abhi active nahi hai.');return}
  firebase.initializeApp(window.PS_FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore();
  auth.setPersistence(firebase.auth.Auth.Persistence.NONE).then(()=>auth.onAuthStateChanged(onAuth)).catch(()=>msg(T.error));
}catch{msg(T.error)}
})();
