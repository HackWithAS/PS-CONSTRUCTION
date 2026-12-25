'use strict';
(() => {
 const $=id=>document.getElementById(id);
 let auth,user=null,busy=false,lastSend=0,lastReset=0,version=0;
 const message=s=>{$('checkStatus').textContent=s};
 const setBusy=value=>{busy=value;for(const id of ['doCheck','resetPassword','sendCheck','refreshCheck','signOutCheck'])$(id).disabled=value};
 const signed=u=>{user=u;version++;$('checkActions').hidden=!u;$('checkForm').hidden=!!u;$('checkPassword').value='';$('accountResult').textContent='';$('sendCheck').hidden=true;$('refreshCheck').hidden=true;};
 function same(u,v){return user===u&&auth.currentUser===u&&version===v}
 async function inspect(u,v){await u.reload();if(!same(u,v))return;const token=await u.getIdTokenResult(true);if(!same(u,v))return;
 const verified=u.emailVerified===true&&token.claims.email_verified===true;
 $('accountResult').textContent=verified?'ईमेल सत्यापित है / Email verified. Admin release is still pending.':'ईमेल सत्यापित नहीं है / Email not verified. Send the link and check again.';
 $('sendCheck').hidden=verified;$('refreshCheck').hidden=verified;
 }
 $('checkForm').onsubmit=async e=>{e.preventDefault();if(busy||!auth)return;setBusy(true);message('Checking…');
 try{const result=await auth.signInWithEmailAndPassword($('checkEmail').value.trim(),$('checkPassword').value);signed(result.user);await inspect(result.user,version);message('')}
 catch{try{await auth.signOut()}catch{}signed(null);message('Sign-in or verification check failed. Use the existing PS account or reset password.')}
 finally{$('checkPassword').value='';setBusy(false)}};
 $('sendCheck').onclick=async()=>{if(busy||!user||user.emailVerified||Date.now()-lastSend<60000)return;const u=user,v=version;setBusy(true);lastSend=Date.now();try{await u.sendEmailVerification();if(same(u,v))message('Verification email requested. Open the link in your inbox, then check again.')}catch{if(same(u,v))message('Could not confirm email send. Try again later.')}finally{setBusy(false)}};
 $('refreshCheck').onclick=async()=>{if(busy||!user)return;const u=user,v=version;setBusy(true);try{await inspect(u,v);if(same(u,v))message('')}catch{if(same(u,v))message('Could not confirm verification. Try again online.')}finally{setBusy(false)}};
 $('signOutCheck').onclick=async()=>{if(busy)return;setBusy(true);try{await auth.signOut();signed(null);message('Signed out.')}catch{message('Could not sign out. Close this tab.')}finally{setBusy(false)}};
 $('resetPassword').onclick=async()=>{if(busy||!auth||!$('checkEmail').reportValidity()||Date.now()-lastReset<60000)return;setBusy(true);lastReset=Date.now();try{await auth.sendPasswordResetEmail($('checkEmail').value.trim());message('If this account exists, check your email for the reset link.')}catch{message('Reset could not be confirmed. Try again later.')}finally{setBusy(false)}};
 try{firebase.initializeApp(window.PS_FIREBASE_CONFIG);auth=firebase.auth();auth.setPersistence(firebase.auth.Auth.Persistence.NONE).then(()=>{auth.onAuthStateChanged(u=>{if(!busy&&!u)signed(null)});setBusy(false)}).catch(()=>message('Account check unavailable.'))}catch{message('Account check unavailable.')}
})();
