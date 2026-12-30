'use strict';
(() => {
 const root=document.documentElement, $=s=>document.querySelector(s);
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const write=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
 const hindi={
 skipContent:'मुख्य सामग्री पर जाएँ',brandLabel:'पीएस कंस्ट्रक्शन का मुख्य पृष्ठ',navigationLabel:'मुख्य नेविगेशन',
 themeLabel:'रंग थीम बदलें',companyLabel:'कंपनी का परिचय',processLabel:'प्रोजेक्ट कैसे शुरू करें',
 adminDashboard:'प्रशासक डैशबोर्ड',workerDashboard:'कामगार डैशबोर्ड',email:'ईमेल',
 civilLink:'गुरुग्राम में सिविल निर्माण सेवाएँ ↗',labourLink:'गुरुग्राम में निर्माण कामगार सेवाएँ ↗',
 heroPhotoAlt:'सड़क से दिखती बनी हुई बहुमंज़िला इमारत',workPhoto1Alt:'निर्माणाधीन बहुमंज़िला इमारत',workPhoto2Alt:'सड़क के किनारे बनी इमारतों का बाहरी दृश्य',
 agreementDownload:'एग्रीमेंट PDF डाउनलोड करें ↓',mainScheduleDownload:'मुख्य भुगतान अनुसूची PDF डाउनलोड करें ↓',
 siteSchedulesDownload:'साइट भुगतान अनुसूचियाँ PDF डाउनलोड करें ↓',viewMainSchedule:'मुख्य भुगतान अनुसूची देखें ↗',viewSiteSchedules:'साइट भुगतान अनुसूचियाँ देखें ↗',
 navServices:'सेवाएँ',navProjects:'साइट की तस्वीरें',navDocuments:'दस्तावेज़',navContact:'संपर्क',navPortal:'टीम लॉगिन',
 heroEyebrow:'सिविल वर्क · लेबर कॉन्ट्रैक्टिंग',heroTitle:'पीएस कंस्ट्रक्शन, गुरुग्राम',
 heroCopy:'PS Construction गुरुग्राम में सिविल निर्माण, कुशल कामगारों की टीम और रोज़ाना साइट के काम का समन्वय करता है।',
 heroContact:'अपने प्रोजेक्ट पर बात करें ↗',heroDocs:'दस्तावेज़ देखें ↓',fact1:'स्थान',fact2:'संस्थापक',fact3:'संपर्क',
 servicesTag:'01 / सेवाएँ',servicesTitle:'हम कौन से काम करते हैं',servicesIntro:'साइट का स्थान, काम की मौजूदा स्थिति और ड्रॉइंग शेयर करें, ताकि काम पर बात हो सके।',
 s1:'सिविल निर्माण',s1body:'तय ड्रॉइंग और कार्यक्षेत्र के अनुसार आवासीय और व्यावसायिक साइटों पर सिविल और स्ट्रक्चरल काम।',
 s2:'लेबर कॉन्ट्रैक्टिंग',s2body:'काम, साइट की स्थिति और समय-सारणी के अनुसार कुशल और सामान्य कामगारों की टीम।',
 s3:'साइट समन्वय',s3body:'रोज़ के काम की योजना, टीमों का समन्वय और प्रगति की जानकारी।',
 s4:'फिनिशिंग और सुविधाएँ',s4body:'तय कार्यक्षेत्र के अनुसार इंटीरियर फिनिशिंग और इलेक्ट्रिकल व प्लंबिंग कार्य का समन्वय।',
 workTag:'02 / साइट की तस्वीरें',workTitle:'साइट की झलक',workIntro:'PS Construction की गैलरी से निर्माण और इमारतों की तस्वीरें।',work1:'निर्माणाधीन इमारत',work2:'इमारतों का बाहरी दृश्य',
 aboutTag:'03 / कंपनी',aboutTitle:'साइट के काम पर हमारा ध्यान है।',aboutCopy:'प्रदीप शर्मा द्वारा स्थापित PS Construction गुरुग्राम का पारिवारिक व्यवसाय है। हमारी टीम सिविल कॉन्ट्रैक्टिंग, कामगारों की व्यवस्था और साइट समन्वय करती है।',
 step1:'बताएँ आप क्या बनवा रहे हैं',step1body:'स्थान, अनुमानित क्षेत्रफल और काम की जानकारी दें।',
 step2:'कार्य का दायरा तय करें',step2body:'सामग्री कौन देगा, क्या शामिल है और काम की नाप कैसे होगी, इस पर बात करें।',
 step3:'लिखित में पुष्टि करें',step3body:'काम शुरू होने से पहले कोटेशन, चरण और एग्रीमेंट देखें।',
 docsTag:'04 / डाउनलोड',docsTitle:'भुगतान अनुसूची और एग्रीमेंट',docsIntro:'प्रोजेक्ट की भुगतान अनुसूची या खाली एग्रीमेंट डाउनलोड करें। अपने प्रोजेक्ट का कार्यक्षेत्र और भुगतान की शर्तें टीम से तय करें।',
 mainScheduleTitle:'मुख्य भुगतान अनुसूची',mainScheduleDesc:'मुख्य प्रोजेक्ट के निर्माण चरण और भुगतान की रकम।',siteScheduleTitle:'साइट की भुगतान अनुसूचियाँ',siteScheduleDesc:'C1–C4 और B–6 की अलग भुगतान अनुसूचियाँ, एक ही पेज पर।',viewPage:'पेज देखें ↗',
 contactTag:'05 / संपर्क',contactTitle:'अपनी साइट के बारे में बात करें।',contactIntro:'साइट का स्थान, काम की मौजूदा स्थिति और शुरू करने की तारीख बताएँ।',
 phone:'फ़ोन / WhatsApp',location:'स्थान',map:'गुरुग्राम · मैप पर देखें ↗',googleProfile:'Google पर पीएस कंस्ट्रक्शन ↗',hours:'काम का समय',hoursValue:'सोम–शनि, सुबह 8 से शाम 5 बजे',
 formFallback:'WhatsApp पर पीएस कंस्ट्रक्शन से संपर्क करें',formTitle:'प्रोजेक्ट की पूछताछ',formIntro:'WhatsApp में एक ड्राफ़्ट खुलेगा। वहाँ Send दबाने पर ही मैसेज भेजा जाएगा।',
 formName:'आपका नाम',formPhone:'फ़ोन नंबर',formProject:'काम का प्रकार',formMessage:'साइट की जानकारी',formSend:'WhatsApp ड्राफ़्ट खोलें ↗',
 docRate1:'रेट शीट 1',docRate2:'रेट शीट 2',docAgreement:'निर्माण एग्रीमेंट',docAgreementBody:'कंपनी का मूल खाली प्रारूप। प्रिंट करके साइट और काम की जानकारी हाथ से भरें।',download:'PDF डाउनलोड करें',
 install:'ऐप इंस्टॉल करें'
 };
 const entries=Array.from(document.querySelectorAll('[data-copy]'),node=>[node,node.innerHTML]);
 const attributeEntries=[
  ...Array.from(document.querySelectorAll('[data-copy-label]'),node=>[node,'aria-label',node.dataset.copyLabel,node.getAttribute('aria-label')]),
  ...Array.from(document.querySelectorAll('[data-copy-alt]'),node=>[node,'alt',node.dataset.copyAlt,node.getAttribute('alt')]),
 ];
 const lang=$('#language'), theme=$('#theme');
 const status=$('#enquiry-status');
 const enquiryText={
  invalid:{en:'Enter all details and a valid phone number.',hi:'सभी जानकारी और सही फ़ोन नंबर भरें।'},
  opening:{en:'Opening the draft in WhatsApp…',hi:'WhatsApp में ड्राफ़्ट खुल रहा है।'},
 };
 let enquiryStatus=null;
 function showEnquiryStatus(key){
  enquiryStatus=key;
  status.textContent=key?enquiryText[key][root.lang==='hi'?'hi':'en']:'';
 }
 function setLang(code){
  root.lang=code;write('ps-language',code);
  for(const [node,original] of entries){
   const translation=hindi[node.dataset.copy];
   if(code==='hi'&&translation)node.textContent=translation;
   else if(node.innerHTML!==original)node.innerHTML=original;
  }
  for(const [node,attribute,key,original] of attributeEntries){
   node.setAttribute(attribute,code==='hi'&&hindi[key]?hindi[key]:original);
  }
  lang.textContent=code==='hi'?'English':'हिन्दी';
  lang.setAttribute('aria-label',code==='hi'?'अंग्रेज़ी में पढ़ें':'Read in Hindi');
  showEnquiryStatus(enquiryStatus);
 }
 const systemTheme=typeof matchMedia==='function'?matchMedia('(prefers-color-scheme: dark)'):null;
 const savedTheme=read('theme');
 let explicitTheme=savedTheme==='light'||savedTheme==='dark'?savedTheme:null;
 function setTheme(dark){
  root.dataset.theme=dark?'dark':'light';theme.setAttribute('aria-pressed',String(dark));
 }
 function useSystemTheme(event){
  if(!explicitTheme)setTheme(Boolean(event.matches));
 }
 setLang(read('ps-language')==='hi'?'hi':'en');
 setTheme(explicitTheme?explicitTheme==='dark':Boolean(systemTheme?.matches));
 // A system-derived preference is not a choice made by the visitor. Follow
 // changes while the system controls the theme, and only save deliberate
 // clicks. Retain an in-session override even if browser storage is blocked.
 if(typeof systemTheme?.addEventListener==='function')systemTheme.addEventListener('change',useSystemTheme);
 else if(typeof systemTheme?.addListener==='function')systemTheme.addListener(useSystemTheme);
 lang.addEventListener('click',()=>setLang(root.lang==='hi'?'en':'hi'));
 theme.addEventListener('click',()=>{
  explicitTheme=root.dataset.theme==='dark'?'light':'dark';
  setTheme(explicitTheme==='dark');
  write('theme',explicitTheme);
 });
 const portal=$('.portal');
 document.addEventListener('click',e=>{if(portal.open&&!portal.contains(e.target))portal.open=false});
 portal.addEventListener('keydown',e=>{if(e.key==='Escape'&&portal.open){portal.open=false;portal.querySelector('summary').focus()}});
 const form=$('#enquiry'), fallback=$('#enquiry-fallback');
 const fieldNames=['name','phone','project','message'];
 const invalidFields=new Set();
 function markInvalid(name,invalid){
  const control=form.elements?.namedItem(name);
  if(invalid){
   invalidFields.add(name);
   control?.setAttribute('aria-invalid','true');
   control?.setAttribute('aria-describedby','enquiry-status');
  }else{
   invalidFields.delete(name);
   control?.removeAttribute('aria-invalid');
   control?.removeAttribute('aria-describedby');
  }
 }
 form.addEventListener('input',event=>{
  const name=event.target.name;
  if(!fieldNames.includes(name))return;
  // Editing a field clears its prior validation marker; a subsequent submit
  // checks every field again before preparing a draft.
  markInvalid(name,false);
  if(!invalidFields.size)showEnquiryStatus(null);
 });
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const data=new FormData(form);
  const fields=fieldNames.map(k=>String(data.get(k)||'').trim());
  // Hindi keyboards can enter Devanagari digits. Normalize the callback
  // number only; leave the person's name and project details unchanged.
  fields[1]=fields[1].replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x0966));
  const digits=fields[1].replace(/\D/g,'');
  const validPhone=/^\+?[\d ().\u00a0\u202f-]{7,30}$/.test(fields[1])&&digits.length>=7&&digits.length<=15;
  for(const [index,name] of fieldNames.entries()){
   markInvalid(name,!fields[index]||(index===1&&!validPhone));
  }
  if(invalidFields.size){
   showEnquiryStatus('invalid');
   form.elements?.namedItem(fieldNames.find(name=>invalidFields.has(name)))?.focus();
   return;
  }
  const [name,phone,project,message]=fields;
  const url=new URL('https://wa.me/919410228881');
  url.searchParams.set('text',['PS Construction enquiry','Name: '+name,'Phone: '+phone,'Work: '+project,'Site details: '+message].join('\n'));
  showEnquiryStatus('opening');
  location.assign(url.href);
 });
 // Reveal the form only after the submit handler is ready. Without JavaScript,
 // the plain WhatsApp link remains usable and private details are never submitted
 // to this static page by a native GET request.
 form.hidden=false;
 fallback.hidden=true;
 const install=$('#install');
 let installPrompt;
 if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;install.hidden=false});
 install.addEventListener('click',async()=>{if(!installPrompt)return;const prompt=installPrompt;installPrompt=null;await prompt.prompt();install.hidden=true});
 window.addEventListener('appinstalled',()=>{install.hidden=true;installPrompt=null});
})();
