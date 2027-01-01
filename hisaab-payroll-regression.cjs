const test=require('node:test');
const assert=require('node:assert/strict');
const w=require('./hisaab-work.js');
const r=require('./hisaab-report.js');
const base={workerId:'labour1',date:'2026-12-29',status:'full',dailyRatePaise:150000,overtimeMinutes:0,overtimeRatePaise:0};
const worker={id:'labour1',name:'Synthetic Worker',site:'main',dailyRatePaise:150000};
const period={from:'2026-12-01',to:'2026-12-31',entries:[],reversals:[],workDays:[base],workers:[worker]};
test('valid full, half, absent and overtime payroll',()=>{
 assert.equal(w.dayPay(base),150000);
 assert.equal(w.dayPay({...base,status:'half',dailyRatePaise:150001}),75001);
 assert.equal(w.dayPay({...base,status:'absent'}),0);
 assert.equal(w.dayPay({...base,overtimeMinutes:90,overtimeRatePaise:15000}),172500);
 assert.equal(w.dayPay({...base,overtimeMinutes:960,overtimeRatePaise:100000000,dailyRatePaise:100000000}),1700000000);
 const report=r.report({...period,workDays:Array.from({length:20},(_,i)=>({...base,date:'2026-12-'+String(i+1).padStart(2,'0')}))});
 assert.equal(report.earnedPaise,3000000);
});
test('refuse corrupted stored pay records instead of paying the wrong amount',()=>{
 for(const invalid of [{status:'typo'},{dailyRatePaise:0},{dailyRatePaise:-1},{dailyRatePaise:100000001},{overtimeMinutes:-1},{overtimeMinutes:961,overtimeRatePaise:100},{overtimeMinutes:2,overtimeRatePaise:0},{overtimeMinutes:0,overtimeRatePaise:100},{status:'absent',overtimeMinutes:60,overtimeRatePaise:100},{overtimeMinutes:9,overtimeRatePaise:-100},{overtimeMinutes:9,overtimeRatePaise:100000001}]) {
  assert.throws(()=>w.dayPay({...base,...invalid}),/rate/,JSON.stringify(invalid));
  assert.throws(()=>r.report({...period,workDays:[{...base,...invalid}]}),/rate/,JSON.stringify(invalid));
 }
});
test('attendance IDs and minutes never coerce missing values or arrays',()=>{
 let raw={workerId:'labour1',date:'2026-12-29',status:'full',overtimeMinutes:'0'};
 for(const workerId of [undefined,null,1,['labour1'],{}])assert.throws(()=>w.checkedDay({...raw,workerId}),/day/);
 for(const overtimeMinutes of [[0],null,false,undefined,'','1.5','-1','961'])assert.throws(()=>w.checkedDay({...raw,overtimeMinutes}),/minutes/);
 assert.equal(w.checkedDay({...raw,overtimeMinutes:0}).overtimeMinutes,0);
 assert.equal(w.checkedDay({...raw,overtimeMinutes:'960',overtimeRate:'500'}).overtimeMinutes,960);
});
test('worker directory rejects nontext names and site IDs',()=>{
 for(const invalid of [{name:123},{name:['Labour']},{site:123},{site:['main']}])assert.throws(()=>w.workerFields({name:'Labour',site:'main',dailyRate:'1500',...invalid}),/worker/);
 assert.equal(w.workerFields({name:' Labour ',site:'main',dailyRate:'1500'}).dailyRatePaise,150000);
});
test('scoped historical entries preserve wages/advance and exact cash movement',()=>{
 const e={date:'2026-12-29',site:'main',workerId:'labour1',amountPaise:10000};
 const entries=[{...e,id:'w',kind:'wages'},{...e,id:'a',kind:'advance',amountPaise:5000},{...e,id:'r',kind:'receipt',workerId:'',amountPaise:50000},{...e,id:'v',kind:'other',amountPaise:100}];
 const full=r.report({...period,entries,reversals:[{entryId:'v'}]});
 assert.equal(full.recordedCashMovementPaise,35000);assert.equal(full.earnedPaise,150000);
 const scoped=r.report({...period,entries,reversals:[{entryId:'v'}],workerId:'labour1'});
 assert.equal(scoped.receiptPaise,0);assert.equal(scoped.wagesPaise,10000);assert.equal(scoped.advancePaise,5000);
});
test('negative ledger amount and unsafe combined cash total fail closed',()=>{
 let raw={date:'2026-12-29',site:'main',workerId:'labour1'};
 assert.throws(()=>r.report({...period,entries:[{...raw,id:'x',kind:'wages',amountPaise:-10}]}),/total-overflow/);
 assert.throws(()=>r.report({...period,entries:[{...raw,id:'x',kind:'wages',amountPaise:Number.MAX_SAFE_INTEGER},{...raw,id:'y',kind:'advance',amountPaise:2}]}),/total-overflow/);
});
test('invalid attendance visibly warns without hiding the other worker records',()=>{
 const vm=require('node:vm');const fs=require('node:fs');
 const source=fs.readFileSync(require.resolve('./hisaab-app.js'),'utf8');
 const part=source.slice(source.indexOf('function renderWork(){'),source.indexOf('function openWorkerEdit'));
 const element=(text='')=>({text,children:[],append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v}});
 const nodes={};
 const flatten=n=>[n.text,...n.children.flatMap(flatten)].join(' ');
 const context={PSHisaabWork:w,workDays:[{...base,status:'bad'},{...base,date:'2026-12-28'}],workers:[worker],workerChanges:[],member:{role:'worker'},$:id=>nodes[id]??=element(),make:(tag,content)=>element(content),tr:s=>s.split('|')[0],T:{full:'Full day',half:'Half day',absent:'Absent',noentry:'No entries.'},fmt:n=>String(n),siteLabel:s=>s};
 vm.runInNewContext(part+'\nrenderWork();',context);
 const displayed=flatten(nodes.myWorkDays);
 assert.match(displayed,/Invalid attendance/);
 assert.match(displayed,/Invalid pay record/);
 assert.match(displayed,/Recorded daily earnings: 150000/);
});
test('report rejects unknown entry kinds and malformed period rows instead of omitting them',()=>{
 const e={id:'x',date:'2026-12-29',site:'main',kind:'wages',workerId:'labour1',amountPaise:10000};
 for(const row of [{...e,kind:'typo'},{...e,date:'2026-02-30'},{...e,date:undefined},{...e,date:'0000-01-01'}]){
  assert.throws(()=>r.report({...period,entries:[row]}),/report-record/);
 }
 for(const date of ['2026-12-32',null,'0000-01-01']){
  assert.throws(()=>r.report({...period,workDays:[{...base,date}]}),/report-record/);
 }
 assert.throws(()=>r.report({...period,from:'0000-01-01'}),/date-range/);
 assert.equal(r.report({...period,entries:[{...e,site:'second',kind:'typo'}],site:'main'}).wagesPaise,0);
});
test('duplicate records cannot double count expenses or daily earnings',()=>{
 const e={id:'x',date:'2026-12-29',site:'main',kind:'wages',workerId:'labour1',amountPaise:10000};
 assert.throws(()=>r.report({...period,entries:[e,{...e,amountPaise:20000}]}),/duplicate-record/);
 assert.throws(()=>r.report({...period,workDays:[base,{...base,status:'half'}]}),/duplicate-record/);
 assert.throws(()=>r.periodCsv({...period,entries:[e,e]},{siteLabel:'Synthetic site',role:'admin'}),/duplicate-record/);
 assert.throws(()=>r.report({...period,workers:[worker,{...worker,name:'Synthetic duplicate'}]}),/duplicate-record/);
 const normal=r.report({...period,entries:[e,{...e,id:'y',amountPaise:20000}],workDays:[base,{...base,date:'2026-12-30'}]});
 assert.equal(normal.wagesPaise,30000);assert.equal(normal.earnedPaise,300000);
});
test('a conflicting ledger identity cannot hide outside the visible report scope',()=>{
 const included={id:'same',date:'2026-12-29',site:'main',kind:'wages',workerId:'labour1',amountPaise:10000};
 const data={...period,site:'main',workerId:'labour1'};
 for(const changed of [{date:'2027-01-01'}, {site:'second'}, {workerId:'another'}]){
  const pair=[included,{...included,...changed,amountPaise:20000}];
  assert.throws(()=>r.report({...data,entries:pair}),/duplicate-record/);
  assert.throws(()=>r.periodCsv({...data,entries:pair},{siteLabel:'Synthetic',role:'worker'}),/duplicate-record/);
 }
 const unrelated={...included,id:'other',site:'second'};
 assert.equal(r.report({...data,entries:[included,unrelated]}).wagesPaise,10000);
});
test('period totals never omit the corresponding worker detail row',()=>{
 const e={id:'w',date:'2026-12-29',site:'main',kind:'wages',workerId:'labour1',amountPaise:10000};
 for(const row of [{...e,workerId:''},{...e,workerId:undefined},{...e,workerId:'missing'}]){
  assert.throws(()=>r.report({...period,entries:[row]}),/report-record/);
  assert.throws(()=>r.periodCsv({...period,entries:[row]},{siteLabel:'Synthetic',role:'admin'}),/report-record/);
 }
 assert.throws(()=>r.report({...period,workDays:[{...base,workerId:'missing'}]}),/report-record/);
 assert.throws(()=>r.report({...period,workers:[],entries:[e]}),/report-record/);
 const result=r.report({...period,site:'main',workers:[{...worker,site:'second'}],workDays:[{...base,site:'main'}],entries:[e]});
 assert.equal(result.rows.length,1);assert.equal(result.rows[0].workerId,'labour1');
 assert.equal(result.rows[0].earnedPaise,result.earnedPaise);
 assert.equal(result.rows[0].wagesPaise,result.wagesPaise);
 assert.equal(r.report({...period,site:'main',entries:[{...e,site:'second',workerId:'missing'}]}).wagesPaise,0);
});
test('ambiguous or dangling reversal links cannot silently cancel money',()=>{
 const e={id:'x',date:'2026-12-29',site:'main',kind:'wages',workerId:'labour1',amountPaise:10000};
 assert.throws(()=>r.report({...period,entries:[e,e],reversals:[{entryId:'x'}]}),/duplicate-record/);
 assert.throws(()=>r.report({...period,entries:[e],reversals:[{entryId:'x'},{entryId:'x'}]}),/duplicate-record/);
 for(const reversal of [{entryId:'missing'},{entryId:''},{entryId:'x',id:'other'},{entryId:'x',workerId:'other'}]){
  assert.throws(()=>r.report({...period,entries:[e],reversals:[reversal]}),/report-record/);
 }
 const result=r.report({...period,entries:[e],reversals:[{entryId:'x',id:'x',workerId:'labour1'}]});
 assert.equal(result.wagesPaise,0);
});
test('mounted period renderer clears old totals and detail rows when worker links do not reconcile',()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 const source=fs.readFileSync(require.resolve('./hisaab-app.js'),'utf8');
 const part=source.slice(source.indexOf('function renderPeriod(){'),source.indexOf('function renderInvites(){'));
 const element=(text='')=>({text,children:[],append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items}});
 const nodes={};let input=period;
 const flatten=n=>[n.text,...n.children.flatMap(flatten)].join(' ');
 const context={PSHisaabReport:r,member:{role:'admin'},periodInput:()=>input,$:id=>nodes[id]??=element(),make:(tag,content)=>element(content),tr:s=>s.split('|')[0],fmt:String};
 vm.runInNewContext(part+'\nrenderPeriod();',context);
 assert.match(flatten(nodes.periodTotals),/150000/);
 assert.equal(nodes.periodWorkers.children.length,1);
 input={...period,workers:[]};
 vm.runInNewContext('renderPeriod();',context);
 assert.match(flatten(nodes.periodTotals),/No total shown/);
 assert.doesNotMatch(flatten(nodes.periodTotals),/150000/);
 assert.equal(nodes.periodWorkers.children.length,0);
});
test('CSV guards formula-looking text after Unicode normalization without changing numeric paise',()=>{
 const risky=['=1+1',' +1','  -2','@SUM(1)','\u200B=1','\uFEFF+3','\u2060@SUM(1)','\u3000＝1','＋2','\tplain',' \nplain'];
 for(const label of risky) {
  const fields=[label,-123,0,123];
  assert.equal(r.csvRows([fields]),'"\''+label+'",-123,0,123',JSON.stringify(label));
  assert.equal(fields[0],label);
 }
 assert.equal(r.csvRows([['Synthetic Hindi नाम','normal "quote"',42]]),'"Synthetic Hindi नाम","normal ""quote""",42');
 assert.throws(()=>r.csvRows([[Number.MAX_SAFE_INTEGER+1]]),/csv-number/);
 assert.equal(r.csvRows([[Number.MAX_SAFE_INTEGER,-Number.MAX_SAFE_INTEGER]]),'9007199254740991,-9007199254740991');
});
test('worker CSV fails closed without an explicit authenticated worker scope',()=>{
 const first={id:'first',date:'2026-12-29',site:'main',kind:'wages',workerId:'labour1',amountPaise:2000};
 const second={...first,id:'second',workerId:'labour2',amountPaise:4500};
 const data={...period,entries:[first,second],workers:[worker,{...worker,id:'labour2',name:'Synthetic Other Worker'}],
  workDays:[base,{...base,workerId:'labour2'}]};
 for(const workerId of ['',undefined,null,[],['labour1'],123,'   ']){
  assert.throws(()=>r.periodCsv({...data,workerId},{role:'worker',siteLabel:'Synthetic'}),/report-scope/);
 }
 assert.throws(()=>r.periodCsv(data,{role:'unknown',siteLabel:'Synthetic'}),/report-scope/);
 const csv=r.periodCsv({...data,workerId:'labour1'},{role:'worker',siteLabel:'Synthetic'});
 assert.match(csv,/Synthetic Worker/);assert.doesNotMatch(csv,/Synthetic Other Worker/);
 assert.doesNotMatch(csv,/4500/);assert.doesNotMatch(csv,/ReceivedPaise/);
 const admin=r.periodCsv(data,{role:'admin',siteLabel:'Synthetic'});
 assert.match(admin,/Synthetic Other Worker/);
 assert.match(admin,/ReceivedPaise/);
});
test('actual period input refuses malformed member before rendering or exporting all records',()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 const source=fs.readFileSync(require.resolve('./hisaab-app.js'),'utf8');
 const index=source.indexOf('function periodInput()');
 const part=source.slice(index,source.indexOf('\n',index));
 const context={member:{role:'worker'},entries:[],reversals:[],workDays:[],workers:[],
  $:id=>({value:id==='reportFrom'?'2026-12-01':id==='reportTo'?'2026-12-31':'main'})};
 vm.runInNewContext(part,context);
 for(const member of [{role:'worker',workerId:''},{role:'worker',workerId:[]},{role:'worker',workerId:'  '},{role:'unknown'}]){
  context.member=member;assert.throws(()=>context.periodInput(),/auth/);
 }
 context.member={role:'worker',workerId:'labour1'};
 assert.equal(context.periodInput().workerId,'labour1');
 context.member={role:'admin'};assert.equal(context.periodInput().site,'main');
});
