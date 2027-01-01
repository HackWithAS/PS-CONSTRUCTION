'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('./hisaab-app.js'),'utf8');
const section=src.slice(src.indexOf('function periodInput(){'),src.indexOf('\nrenderLang();',src.indexOf('function periodInput(){')));
function fixture(native=true){
 const saved=[],messages=[],nodes={},requests=[];
 const a={id:'first',date:'2027-01-01',kind:'receipt',workerId:'',site:'one',party:'Synthetic A',amountPaise:100};
 const b={...a,id:'second',party:'Synthetic B',amountPaise:200};
 const element=id=>nodes[id]??={value:({'reportFrom':'2027-01-01','reportTo':'2027-01-31','reportSite':'one'})[id]||'',open:id==='receiptDialog',addEventListener(){},replaceChildren(){}};
 const member={role:'admin',active:true};
 const session={uid:'owner'};
 const c={serial:1,user:session,member,busy:false,entries:[a,b],reversals:[],workDays:[],workers:[],receiptRecord:a.id,$:element,
  auth:{currentUser:session,async signOut(){saved.push('logout')}},
  db:{collection(){return {doc(){return {get(){return new Promise(resolve=>requests.push(resolve))}}}}}},
  T:{noaccess:'No access',error:'Error'},tr:s=>s.split('|')[0],msg:s=>messages.push(s),confirm:()=>true,clear:()=>saved.push('clear'),
  window:{...(native?{HisaabNative:{exportCsv:x=>saved.push(x)}}:{}),print(){saved.push('print')}},
  TextEncoder,document:{body:{classList:{add(){},remove(){}}}},siteLabel:s=>s,PSHisaabReport:{periodCsv:x=>'period:'+x.site+':'+x.from,csvRows:rows=>JSON.stringify(rows)}};
 vm.runInNewContext(section,c);
 return {c,nodes,saved,messages,requests,allow(){assert.equal(requests.length,1);requests.shift()({exists:true,data:()=>({...member})});},click:id=>element(id).onclick(),element};
}
test('period export is bound to filter and ledger snapshot during membership lookup',async()=>{
 const f=fixture(),p=f.click('exportPeriod');f.element('reportSite').value='two';f.allow();await p;assert.deepEqual(f.saved,[]);
 const g=fixture(),q=g.click('exportPeriod');g.c.entries=[...g.c.entries];g.allow();await q;assert.deepEqual(g.saved,[]);
 const h=fixture(),r=h.click('exportPeriod');h.allow();await r;assert.deepEqual(h.saved,['period:one:2027-01-01']);
});
test('old receipt confirmation cannot download or print a replacement receipt',async()=>{
 const f=fixture(),p=f.click('downloadReceipt');f.c.receiptRecord='second';f.allow();await p;assert.deepEqual(f.saved,[]);
 const g=fixture(false),q=g.click('printReceipt');g.c.receiptRecord='second';g.allow();await q;assert.deepEqual(g.saved,[]);
 const h=fixture(),r=h.click('downloadReceipt');h.allow();await r;assert.equal(h.saved.length,1);assert.match(h.saved[0],/first/);assert.doesNotMatch(h.saved[0],/second/);
});
test('SDK account switch before local callback prevents all private exports',async()=>{
 const f=fixture(),p=f.click('export');f.c.auth.currentUser={uid:'new-owner'};f.allow();await p;assert.deepEqual(f.saved,[]);
 const g=fixture(),q=g.click('downloadReceipt');g.c.auth.currentUser={uid:'new-owner'};g.allow();await q;assert.deepEqual(g.saved,[]);
});
