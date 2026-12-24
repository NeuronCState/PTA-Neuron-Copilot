const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{harness:baseHarness}=require('./class-home-api.cjs');
const SCRIPT='PNC-2.2.0-beta.1.user.js';
const harness=options=>baseHarness({...options,script:SCRIPT});
const src=fs.readFileSync(SCRIPT,'utf8');
const KEY='pta-catalogue-cache-v1';
function attach(h){
 Object.assign(h.ctx,{state:{running:false,routeRevision:0},stopAssistance(){},stopReviewWork(){},reviewHub:{busy:false,revision:0},activeSolveController:null,setProgress(){},panelRouteChanged(){}});
 h.ctx.location.href='https://pintia.cn'+h.ctx.location.pathname;
 vm.runInContext(src.slice(src.indexOf("    var spaObservedURL = ''"),src.indexOf('    function installSPAGuards()')),h.ctx);
 h.ctx.spaObservedURL=h.ctx.location.href;
}
async function ready(h){await h.flush(new Promise(resolve=>{const poll=()=>h.api.catalogueState.job?Promise.resolve().then(poll):resolve();poll();}));}
function changeHref(h,href){const url=new URL(href);h.ctx.location.href=url.href;h.ctx.location.pathname=url.pathname;h.ctx.observeSPARoute(false);h.intervals.forEach(fn=>fn());}
(async()=>{
 const storage=new Map(),session=new Map(),h=harness({total:9,storage,session});
 attach(h);h.api.startClassHome();await ready(h);
 assert.equal(h.api.catalogueState.status,'ready');assert.equal(h.api.catalogueState.rows.length,9);
 const loaded=h.calls.length,identity=h.api.getVerifiedCatalogueIdentity();
 changeHref(h,'https://pintia.cn/problem-sets/dashboard?tab=all#list');
 assert.equal(h.api.catalogueState.status,'ready');assert.equal(h.api.catalogueState.rows.length,9);assert.equal(h.calls.length,loaded);assert.equal(h.api.getVerifiedCatalogueIdentity().userId,identity.userId);
 changeHref(h,'https://pintia.cn/problem-sets/active');
 assert.equal(h.api.catalogueState.status,'ready');assert.equal(h.api.catalogueState.rows.length,9);assert.equal(h.calls.length,loaded);
 changeHref(h,'https://pintia.cn/problem-sets/2/exam/problems/type/1?problemSetProblemId=9');
 assert.equal(h.api.catalogueState.status,'idle');assert.equal(h.api.catalogueState.rows.length,0);assert.equal(h.api.getVerifiedCatalogueIdentity(),null);

 const pull=harness({total:9,storage:new Map([[KEY,storage.get(KEY)]]),session:new Map()});
 attach(pull);pull.ctx.location.pathname='/problem-sets/2/exam';pull.ctx.location.href='https://pintia.cn/problem-sets/2/exam';pull.ctx.spaObservedURL=pull.ctx.location.href;
 pull.ctx.homePull.open=true;pull.ctx.homePull.path='/problem-sets/2/exam';
 await pull.flush(pull.api.loadClassCatalogue());
 const pullCalls=pull.calls.length;assert.equal(pull.api.catalogueState.status,'ready');
 changeHref(pull,'https://pintia.cn/problem-sets/2/exam/problems/type/3?problemSetProblemId=11');
 assert.equal(pull.api.catalogueState.status,'ready');assert.equal(pull.api.catalogueState.rows.length,9);assert.equal(pull.calls.length,pullCalls);
 pull.ctx.homePull.open=false;
 changeHref(pull,'https://pintia.cn/problem-sets/3/exam');
 assert.equal(pull.api.catalogueState.status,'idle');

 const stored=JSON.parse(storage.get(KEY));
 stored.snapshot.rows[0].groupsVerified=false;stored.snapshot.complete=true;
 const unverifiedStorage=new Map([[KEY,JSON.stringify(stored)]]);
 const unverified=harness({total:9,storage:unverifiedStorage,session:new Map()});
 unverified.advance(60000);await unverified.flush(unverified.api.loadClassCatalogue());
 assert.equal(unverified.calls.some(c=>c.url.pathname==='/api/problem-sets'),false);
 assert.equal(unverified.api.catalogueState.rows.length,9);assert.equal(unverified.api.catalogueState.status,'ready');
 assert.match(unverified.api.catalogueState.message,/仅核验账号/);
 assert.equal(JSON.parse(unverifiedStorage.get(KEY)).snapshot.complete,true);

 const incomplete=JSON.parse(storage.get(KEY));incomplete.snapshot.complete=false;
 const miss=harness({total:9,storage:new Map([[KEY,JSON.stringify(incomplete)]]),session:new Map()});
 miss.advance(60000);await miss.flush(miss.api.loadClassCatalogue());
 assert.ok(miss.calls.some(c=>c.url.pathname==='/api/problem-sets'));

 const exam=harness({total:9,storage:new Map([[KEY,storage.get(KEY)]]),session:new Map()});
 exam.advance(60000);exam.ctx.location.pathname='/problem-sets/2/exam/problems/type/1';exam.ctx.location.href='https://pintia.cn/problem-sets/2/exam/problems/type/1';
 exam.ctx.homePull.open=true;exam.ctx.homePull.path=exam.ctx.location.pathname;
 exam.api.trackCatalogueVisit();exam.api.catalogueVisits.ids.set('5',Date.now());
 await exam.flush(exam.api.loadClassCatalogue());
 assert.equal(exam.calls.some(c=>c.url.pathname==='/api/problem-sets'),false);
 assert.deepEqual(exam.calls.filter(c=>c.url.pathname.endsWith('/exams')).map(c=>c.url.pathname.split('/')[3]),['2']);
 assert.equal(exam.calls.filter(c=>c.url.pathname.endsWith('/problem-status')).length,1);
 assert.equal(exam.api.catalogueVisits.ids.has('5'),true);
 assert.match(exam.api.catalogueState.message,/仅同步当前题集/);
 const before=exam.calls.length;const other=exam.api.catalogueState.rows.find(r=>r.id==='5').metrics.answered;
 await exam.flush(exam.ctx.syncCurrentCatalogueSet());
 assert.equal(exam.calls.length-before,2);assert.ok(exam.calls.slice(before).every(c=>c.url.pathname.includes('/2')));
 assert.equal(exam.api.catalogueState.rows.find(r=>r.id==='5').metrics.answered,other);
 assert.match(exam.api.catalogueState.message,/已同步当前题集/);
 console.log('PASS: same-view SPA changes keep the catalogue, leaving the view still clears it, unverified class groups reuse the snapshot, and an open exam syncs only the current set');
})().catch(e=>{console.error(e);process.exitCode=1});
