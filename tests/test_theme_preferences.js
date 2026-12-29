'use strict';
// Test the public script against a deterministic media-query and storage
// adapter, without touching browser account data or any network.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const script=readFileSync(join(__dirname,'..','ps-site.js'),'utf8');
function mount({saved=null,systemDark=false,blockedStorage=false}={}){
 const elements=new Map();
 const root={lang:'en',dataset:{}};
 function makeNode(){
  return {hidden:true,textContent:'',innerHTML:'',listeners:{},attributes:{},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,fn){this.listeners[k]=fn;}};
 }
 for(const id of ['language','theme','enquiry','enquiry-status','enquiry-fallback','install'])elements.set('#'+id,makeNode());
 elements.set('.portal',makeNode());
 const storage=new Map(saved===null?[]:[['theme',saved]]);
 const media={
  matches:systemDark, listeners:[],
  addEventListener(k,fn){assert.equal(k,'change');this.listeners.push(fn);},
  change(next){this.matches=next;for(const listener of this.listeners)listener({matches:next});}
 };
 runInNewContext(script,{
   document:{documentElement:root,querySelector:s=>elements.get(s),querySelectorAll:()=>[],addEventListener(){}},
   localStorage:{getItem:k=>{if(blockedStorage)throw Error('blocked');return storage.get(k)??null;},setItem:(k,v)=>{if(blockedStorage)throw Error('blocked');storage.set(k,v);}},
   matchMedia:()=>media,navigator:{},window:{addEventListener(){}},
 },{filename:'ps-site.js'});
 return {root,storage,media,theme:elements.get('#theme'),toggle:()=>elements.get('#theme').listeners.click()};
}
function check(m,dark){assert.equal(m.root.dataset.theme,dark?'dark':'light');assert.equal(m.theme.attributes['aria-pressed'],String(dark));}
test('new visitor follows live system theme without persisting implicit choice',()=>{
 const m=mount({systemDark:true});
 check(m,true);assert.equal(m.storage.has('theme'),false);
 m.media.change(false);check(m,false);assert.equal(m.storage.has('theme'),false);
 m.media.change(true);check(m,true);
});
test('manual override ignores later system changes and restores saved theme after reload',()=>{
 const m=mount({systemDark:false});
 m.toggle();check(m,true);assert.equal(m.storage.get('theme'),'dark');
 m.media.change(false);check(m,true);m.media.change(true);check(m,true);
 const reload=mount({saved:m.storage.get('theme'),systemDark:false});
 check(reload,true);reload.media.change(false);check(reload,true);
 reload.toggle();check(reload,false);assert.equal(reload.storage.get('theme'),'light');
});
test('blocked storage and invalid persisted values respect system until explicit click',()=>{
 for(const m of [mount({blockedStorage:true,systemDark:true}),mount({saved:'invalid',systemDark:true})]){
  check(m,true);m.media.change(false);check(m,false);
  m.toggle();check(m,true);m.media.change(false);check(m,true);
 }
});
