'use strict';
// Run the real language switch on a synthetic DOM representing public links
// and labels. No browser/network or real messages are opened.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const html=readFileSync(join(__dirname,'..','index.html'),'utf8');
const script=readFileSync(join(__dirname,'..','ps-site.js'),'utf8');
function makeNode(attributes={},innerHTML=''){
 return {
  attributes:{...attributes},innerHTML,dataset:{},listeners:{},hidden:false,
  set textContent(value){this.innerHTML=value;},
  get textContent(){return this.innerHTML;},
  getAttribute(k){return this.attributes[k]??null;},
  setAttribute(k,v){this.attributes[k]=v;},
  addEventListener(k,fn){this.listeners[k]=fn;},contains(){return false;},
 };
}
const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
function mount(){
 const nodes=Object.fromEntries(['language','theme','enquiry','enquiry-status','enquiry-fallback','install'].map(k=>['#'+k,makeNode()]));
 const portal=makeNode();
 const links=[...html.matchAll(/<a\b([^>]+)>(.*?)<\/a>/gs)].map(m=>{
  const a=attrs(m[1]),node=makeNode(a,m[2]);
  node.dataset.copy=a['data-copy'];return node;
 });
 const labels=[...html.matchAll(/<[^>]+data-copy-label="[^"]+"[^>]*>/g)].map(m=>{
  const a=attrs(m[0]), node=makeNode(a);
  node.dataset.copyLabel=a['data-copy-label'];return node;
 });
 const images=[...html.matchAll(/<img\b[^>]+data-copy-alt="[^"]+"[^>]*>/g)].map(m=>{
  const a=attrs(m[0]),node=makeNode(a);
  node.dataset.copyAlt=a['data-copy-alt'];return node;
 });
 const root={lang:'en',dataset:{}};
 const storage=new Map();
 runInNewContext(script,{
  document:{documentElement:root,querySelector:s=>s==='.portal'?portal:nodes[s],querySelectorAll:s=>{
   if(s==='[data-copy]')return links.filter(n=>n.dataset.copy);
   if(s==='[data-copy-label]')return labels;
   if(s==='[data-copy-alt]')return images;
   return [];
  },addEventListener(){}},
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  matchMedia:()=>({matches:false}),navigator:{},window:{addEventListener(){}},
 },{filename:'ps-site.js'});
 return {links,labels,images,root,switchLanguage:()=>nodes['#language'].listeners.click()};
}
test('document download and page links have unique names and preserve destinations in Hindi and English',()=>{
 const m=mount(), routes=['PS-Construction-Blank-Agreement.pdf','ps-main-schedule.pdf','ps-site-schedules.pdf','payment-schedule.html','site-payment-schedules.html'];
 const documentLinks=routes.map(href=>m.links.find(l=>l.getAttribute('href')===href));
 assert.ok(documentLinks.every(Boolean));
 const english=documentLinks.map(n=>n.innerHTML);
 assert.equal(new Set(english).size,5,'Link lists must distinguish document destinations');
 m.switchLanguage();
 const hindi=documentLinks.map(n=>n.innerHTML);
 assert.equal(new Set(hindi).size,5);
 assert.ok(hindi.every(t=>/[\u0900-\u097f]/.test(t)));
 assert.deepEqual(documentLinks.map(n=>n.getAttribute('href')),routes);
 m.switchLanguage();
 assert.deepEqual(documentLinks.map(n=>n.innerHTML),english);
});
test('skip, service and team links have translated names and original destinations',()=>{
 const m=mount(),routes=['#main','civil-construction-gurugram.html','labour-contractor-gurugram.html','admin-dashboard.html','labour-dashboard.html'];
 const links=routes.map(href=>m.links.find(n=>n.getAttribute('href')===href));
 assert.ok(links.every(Boolean));
 const english=links.map(n=>n.innerHTML);
 m.switchLanguage();
 assert.equal(m.root.lang,'hi');
 assert.ok(links.every(n=>/[\u0900-\u097f]/.test(n.innerHTML)));
 assert.deepEqual(links.map(n=>n.getAttribute('href')),routes);
 m.switchLanguage();
 assert.deepEqual(links.map(n=>n.innerHTML),english);
});
test('navigation landmarks, control labels and meaningful photos follow selected language',()=>{
 const m=mount(),labels=m.labels.map(n=>n.getAttribute('aria-label')),images=m.images.map(n=>n.getAttribute('alt'));
 assert.deepEqual(labels,['PS Construction home','Main navigation','Switch colour theme','Company overview','How to start a project']);
 assert.equal(images.length,3);
 m.switchLanguage();
 for(const n of m.labels)assert.match(n.getAttribute('aria-label'),/[\u0900-\u097f]/);
 for(const n of m.images)assert.match(n.getAttribute('alt'),/[\u0900-\u097f]/);
 m.switchLanguage();
 assert.deepEqual(m.labels.map(n=>n.getAttribute('aria-label')),labels);
 assert.deepEqual(m.images.map(n=>n.getAttribute('alt')),images);
});
