'use strict';
// Dependency-free checks against the real public HTML and JS entrypoint.
// All navigation is intercepted; no contact details are transmitted.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const html=readFileSync(join(__dirname,'..','index.html'),'utf8');
const script=readFileSync(join(__dirname,'..','ps-site.js'),'utf8');

function openingTag(id){
 return html.match(new RegExp('<[^>]+\\bid="'+id+'"[^>]*>'))?.[0];
}
function node(id){
 const tag=openingTag(id);
 if(!tag)return null;
 let hidden=/\s(hidden)(?=\s|>)/.test(tag);
 return {
  get hidden(){return hidden;},
  set hidden(value){
   if(id==='enquiry'&&value===false)assert.equal(typeof this.handlers.submit,'function','Bind submit before exposing form');
   hidden=value;
  },
  handlers:{},textContent:'',innerHTML:'',dataset:{},
  addEventListener(name,fn){this.handlers[name]=fn;},
  setAttribute(){},contains(){return false;},
 };
}
function mount({language='en',failBeforeBinding=false}={}){
 const values={name:'Example & Co',phone:'+91 1234567890',project:'Civil work',message:'Site details: test + 100%'};
 const elements=new Map(['language','theme','enquiry','enquiry-status','enquiry-fallback','install'].map(id=>['#'+id,node(id)]));
 const portal={open:false,addEventListener(){},contains(){return false;}};
 elements.set('.portal',portal);
 const fallbackText={dataset:{copy:'formFallback'},innerHTML:'Message PS Construction on WhatsApp',textContent:''};
 const root={lang:'en',dataset:{}};
 const target=[];
 const storage=new Map([['ps-language',language]]);
 const context={
  document:{documentElement:root,querySelector:s=>elements.get(s),querySelectorAll:s=>s==='[data-copy]'?[fallbackText]:[],addEventListener(){}},
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  matchMedia(){if(failBeforeBinding)throw new Error('startup failed');return {matches:false};},
  FormData:class {get(k){return values[k];}},
  navigator:{},window:{addEventListener(){}},URL,location:{assign:url=>target.push(url)},
 };
 let error=null;
 try{runInNewContext(script,context,{filename:'ps-site.js'});}catch(e){error=e;}
 const form=elements.get('#enquiry');
 return {form,fallback:elements.get('#enquiry-fallback'),fallbackText,status:elements.get('#enquiry-status'),values,target,error,
  submit(){
   let prevented=false;
   assert.equal(typeof form.handlers.submit,'function');
   form.handlers.submit({preventDefault(){prevented=true;}});
   assert.equal(prevented,true,'Native submission must never proceed');
  },
 };
}

test('without script, form is hidden and unparameterized WhatsApp link is available',()=>{
 assert.match(openingTag('enquiry'),/\shidden(?=\s|>)/);
 assert.ok(openingTag('enquiry-fallback'));
 assert.doesNotMatch(openingTag('enquiry-fallback'),/\shidden(?=\s|>)/);
 const section=html.match(/<p id="enquiry-fallback"[^>]*>(.*?)<\/p>/s)?.[1];
 assert.match(section,/href="https:\/\/wa\.me\/919410228881"/);
 assert.doesNotMatch(section,/\?|<input|<textarea/);
});
test('startup failure keeps enquiry fields inaccessible and fallback available',()=>{
 const m=mount({failBeforeBinding:true});
 assert.ok(m.error);
 assert.equal(m.form.hidden,true);
 assert.equal(m.fallback?.hidden,false);
 assert.equal(m.form.handlers.submit,undefined);
 assert.deepEqual(m.target,[]);
});
test('successful initialization binds submit before showing form',()=>{
 const m=mount();
 assert.ifError(m.error);
 assert.equal(m.form.hidden,false);
 assert.equal(m.fallback?.hidden,true);
 assert.equal(typeof m.form.handlers.submit,'function');
});
test('valid enquiry opens only the intended WhatsApp draft with encoded fields',()=>{
 const m=mount();
 m.submit();
 assert.equal(m.target.length,1);
 const url=new URL(m.target[0]);
 assert.equal(url.origin,'https://wa.me');
 assert.equal(url.pathname,'/919410228881');
 assert.deepEqual([...url.searchParams.keys()],['text']);
 assert.equal(url.searchParams.get('text'),'PS Construction enquiry\nName: Example & Co\nPhone: +91 1234567890\nWork: Civil work\nSite details: Site details: test + 100%');
});
test('invalid or whitespace-only fields never open a draft',()=>{
 for(const [field,value] of [['name','  '],['phone','not-a-phone'],['phone','123456'],['project',''],['message','  ']]){
  const m=mount();m.values[field]=value;m.submit();
  assert.deepEqual(m.target,[]);
  assert.match(m.status.textContent,/valid phone number/);
 }
});
test('Hindi preferences translate the fallback and validation feedback',()=>{
 const m=mount({language:'hi'});
 assert.ifError(m.error);
 assert.match(m.fallbackText.textContent,/व्हाट्सएप|WhatsApp/);
 assert.match(m.fallbackText.textContent,/संपर्क/);
 m.values.phone='123';m.submit();
 assert.match(m.status.textContent,/फ़ोन/);
 assert.deepEqual(m.target,[]);
});

test('accepts Hindi phone digits and produces a readable ASCII phone in the draft',()=>{
 const m=mount({language:'hi'});m.values.phone='+९१ १२३४५६७८९०';
 m.submit();assert.equal(m.target.length,1);
 assert.match(new URL(m.target[0]).searchParams.get('text'),/Phone: \+91 1234567890\n/);
});
test('mixed digits and formatted phone are normalized without changing other fields',()=>{
 const m=mount();m.values.phone='(१२३) 456-७८९०';m.values.name='उदाहरण';
 m.submit();assert.equal(m.target.length,1);
 const draft=new URL(m.target[0]).searchParams.get('text');
 assert.match(draft,/Name: उदाहरण\nPhone: \(123\) 456-7890\n/);
});
test('too-short Hindi digits and overlong phone numbers never navigate',()=>{
 for(const phone of ['१२३४५६','1234567890123456','+९१२३४५६७८९०१२३४५६','+1\n234567890']){
  const m=mount();m.values.phone=phone;m.submit();assert.deepEqual(m.target,[],'Unexpected draft for invalid phone: '+JSON.stringify(phone));
 }
});
test('supports the 7 and 15 digit boundaries and pasted spacing',()=>{
 for(const [phone,expected] of [['१२३४५६७','1234567'],['+123 456 789 012 345','+123 456 789 012 345'],['+९१\u00a0१२३४५६७८९०','+91\u00a01234567890']]){
  const m=mount();m.values.phone=phone;m.submit();assert.equal(m.target.length,1);
  const draft=new URL(m.target[0]).searchParams.get('text');
  assert.ok(draft.includes('Phone: '+expected+'\n'));
 }
});
