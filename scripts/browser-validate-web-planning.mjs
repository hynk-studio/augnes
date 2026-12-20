import { createWebPlanningBrowserObservation, settleWebPlanningBrowser } from './web-planning-browser-observation.mjs';
import { browserCrossProjectContributions as browserCrossProjectContributionsOperation } from './browser-web-planning-contributions.mjs';
import { browserDraftSafety as browserDraftSafetyOperation } from './browser-web-planning-draft-safety.mjs';
import { browserWorkSuccession as browserWorkSuccessionOperation } from './browser-web-planning-succession.mjs';
import { browserPublicRequest as browserPublicRequestOperation } from './browser-web-planning-public-requests.mjs';
import { projectBindings } from './web-planning-project-checks.mjs';
import { browserParticipation as browserParticipationOperation, browserParticipationRecovery as browserParticipationRecoveryOperation } from './browser-web-planning-participation.mjs';
import { participantBindings } from './web-planning-participation-checks.mjs';
import { selectBrowserPath } from "./local-canonical-browser-input.mjs";
import { beginBrowserUse } from "./local-canonical-browser-identity.mjs";
import { browserSceneJourney as browserSceneJourneyOperation } from "./browser-web-planning-scenes.mjs";
import { browserSceneResponseJourney as browserSceneResponseJourneyOperation } from './browser-web-planning-scene-responses.mjs';
import { CDP, downloadBrowserFiles } from './web-planning-cdp.mjs';
import { observeWebPlanningInterceptions } from './web-planning-interception.mjs';
import { browserStoryJourney as browserStoryJourneyOperation } from './browser-web-planning-story.mjs';
import { browserFileJourney as browserFileJourneyOperation } from './browser-web-planning-files.mjs';
import { browserFileExchanges as browserFileExchangesOperation, browserReturnTiming } from './browser-web-planning-exchanges.mjs';
import { browserConsumerReassessment as browserConsumerReassessmentOperation } from './browser-web-planning-reassessment.mjs';
import { browserReassessmentSafety as browserReassessmentSafetyOperation } from './browser-web-planning-reassessment-safety.mjs';
import { browserReturnedFiles as browserReturnedFilesOperation } from './browser-web-planning-returns.mjs';
import { browserReleaseWaits } from './browser-web-planning-release-waits.mjs';
import { browserWorkSearch as browserWorkSearchOperation } from './browser-web-planning-search.mjs';
import { browserOrdinaryFileJourney as browserOrdinaryFileJourneyOperation } from './browser-web-planning-ordinary-files.mjs';
import { browserHistoryJourney as browserHistoryJourneyOperation, browserRetainedNotes as browserRetainedNotesOperation, browserIndependentNotes as browserIndependentNotesOperation, browserConflictSource as browserConflictSourceOperation } from './browser-web-planning-history.mjs';
import { advancedClock } from './web-planning-history-checks.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { startLocal as startLocalOperation, availablePort, accessSimulation, applyDirectLocalMigrations } from './web-planning-local-runtime.mjs';
import { browserStoreCopies, prepareBrowserDirectStores } from './web-planning-browser-stores.mjs';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { registerOwnedChild, terminateOwnedProcessTree } from './test-harness-process-lifecycle.mjs';
import { browserCapacityJourney as browserCapacityJourneyOperation, browserNavigationCapacity as browserNavigationCapacityOperation, browserNavigateWithCapacity as browserNavigateWithCapacityOperation } from './browser-web-planning-capacity.mjs';
import { browserBranchJourney as browserBranchJourneyOperation } from './browser-web-planning-branches.mjs';
import { assertReadOnlyRequestWindow, testReadOnlyRequestWindow } from './browser-web-planning-requests.mjs';
const observation=createWebPlanningBrowserObservation(),observeStage=observation.stage;
async function startLocal(options){return observeStage('runtime.setup',()=>startLocalOperation(options));}
async function browserCrossProjectContributions(...args){return observeStage('journey.browserCrossProjectContributions',()=>browserCrossProjectContributionsOperation(...args));}
async function browserDraftSafety(...args){return observeStage('journey.browserDraftSafety',()=>browserDraftSafetyOperation(...args));}
async function browserWorkSuccession(...args){return observeStage('journey.browserWorkSuccession',()=>browserWorkSuccessionOperation(...args));}
async function browserPublicRequest(...args){return observeStage('journey.browserPublicRequest',()=>browserPublicRequestOperation(...args));}
async function browserParticipation(...args){return observeStage('journey.browserParticipation',()=>browserParticipationOperation(...args));}
async function browserParticipationRecovery(...args){return observeStage('journey.browserParticipationRecovery',()=>browserParticipationRecoveryOperation(...args));}
async function browserSceneJourney(...args){return observeStage('journey.browserSceneJourney',()=>browserSceneJourneyOperation(...args));}
async function browserSceneResponseJourney(...args){return observeStage('journey.browserSceneResponseJourney',()=>browserSceneResponseJourneyOperation(...args));}
async function browserStoryJourney(...args){return observeStage('journey.browserStoryJourney',()=>browserStoryJourneyOperation(...args));}
async function browserFileJourney(...args){return observeStage('journey.browserFileJourney',()=>browserFileJourneyOperation(...args));}
async function browserFileExchanges(...args){return observeStage('journey.browserFileExchanges',()=>browserFileExchangesOperation(...args));}
async function browserConsumerReassessment(...args){return observeStage('journey.browserConsumerReassessment',()=>browserConsumerReassessmentOperation(...args));}
async function browserReassessmentSafety(...args){return observeStage('journey.browserReassessmentSafety',()=>browserReassessmentSafetyOperation(...args));}
async function browserReturnedFiles(...args){return observeStage('journey.browserReturnedFiles',()=>browserReturnedFilesOperation(...args));}
async function browserWorkSearch(...args){return observeStage('journey.browserWorkSearch',()=>browserWorkSearchOperation(...args));}
async function browserOrdinaryFileJourney(...args){return observeStage('journey.browserOrdinaryFileJourney',()=>browserOrdinaryFileJourneyOperation(...args));}
async function browserHistoryJourney(...args){return observeStage('journey.browserHistoryJourney',()=>browserHistoryJourneyOperation(...args));}
async function browserRetainedNotes(...args){return observeStage('journey.browserRetainedNotes',()=>browserRetainedNotesOperation(...args));}
async function browserIndependentNotes(...args){return observeStage('journey.browserIndependentNotes',()=>browserIndependentNotesOperation(...args));}
async function browserConflictSource(...args){return observeStage('journey.browserConflictSource',()=>browserConflictSourceOperation(...args));}
async function browserCapacityJourney(...args){return observeStage('journey.browserCapacityJourney',()=>browserCapacityJourneyOperation(...args));}
async function browserNavigationCapacity(...args){return observeStage('journey.browserNavigationCapacity',()=>browserNavigationCapacityOperation(...args));}
async function browserNavigateWithCapacity(...args){return observeStage('journey.browserNavigateWithCapacity',()=>browserNavigateWithCapacityOperation(...args));}
async function browserBranchJourney(...args){return observeStage('journey.browserBranchJourney',()=>browserBranchJourneyOperation(...args));}
const root=process.env.AUGNES_CANONICAL_TEMP_ROOT;if(!root)throw new Error('owned_browser_root_required');
const chrome=selectBrowserPath([process.env.AUGNES_BROWSER_EXECUTABLE_PATH,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/chromium','/usr/bin/google-chrome']);
assert(chrome,'real_browser_unavailable');
const releaseWaitOnly=process.argv[2]==='--release-waits';
const returnTimingOnly=process.argv[2]==='--return-timing';
const cooperationOnly=process.argv[2]==='--cooperation';
const recoveryOnly=process.argv[2]==='--participation-recovery',publicOnly=process.argv[2]==='--public-requests',reassessmentOnly=process.argv[2]==='--reassessment',draftSafetyOnly=process.argv[2]==='--draft-safety',successionOnly=process.argv[2]==='--succession';
const owned=new Set();
const draftExport=draftSafetyOnly?Promise.withResolvers():null;
let processRecord,browserUse,primaryError,directStores,directOptions;
const storyRoot = recovered => path.join(root, recovered ? 'story-recovered' : 'story-original');
const sceneRoot = generation => path.join(root, generation ? 'scenes-recovered-' + generation : 'scenes-original');
const fileRoot = generation => path.join(root, 'ordinary-files-' + generation);
async function wait(fn,label){
 const end=Date.now()+15000;let pause=5;
 // Most local writes settle before the former first 80ms poll. Observe those
 // completions promptly, then retain the existing cadence for longer waits.
 while(Date.now()<end){if(await fn())return;await delay(pause);pause=Math.min(pause*2,80);}
 throw new Error('browser_wait:'+label);
}

// Only empty local-ingress fixtures use this common image. A restart still
// opens the original directory, and each fresh fixture gets new bindings.
let ingressCode;
const copyLocal=browserStoreCopies(root,'d1',async directory=>{
 const seed=await startLocalOperation({root:directory});
 ingressCode=seed.code;
 await seed.close();
});
async function startEmpty({root:directory,port,bindings}){
 await mkdir(directory);
 await copyLocal(directory);
 return startLocalOperation({root:directory,code:ingressCode,bindings,port,initialize:false});
}
const startFresh=options=>observeStage('runtime.setup',()=>startEmpty(options));

// Share the owned Chrome process and its identity proof. Keep cookies,
// download paths, document provenance, interception failures and writable
// workerd stores local to each independent sequence of journeys.
function journeyGroup(name,debug,downloads){
 const clients=[],checks=[],inFlight=new Set();
 let local,mainContext;
 let external=0,exceptions=0,saveRequests=0,lostResponse=false,unexpectedFailures=0;const expectedFailures=new Set();
 const requests=[],responses=[],interceptionErrors=[],acknowledgementChecks=[];
 const requestSources=new WeakMap();

async function click(c,id){c.interceptions.mark('ui_click',{element_id:id});await c.eval(`document.getElementById(${JSON.stringify(id)}).click()`);}
async function set(c,id,value){await c.eval(`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));})()`);}
async function state(c,expression){return c.eval(expression);}
async function visible(c,id){return c.eval(`!!document.getElementById(${JSON.stringify(id)})&&!document.getElementById(${JSON.stringify(id)}).hidden`);}
async function saved(c,n){await wait(()=>c.eval(`!busy&&document.getElementById('saved-label')?.textContent.startsWith('Saved revision ${n} ')`),'saved '+n);}
async function page(debug,origin,isolated=false){
 let target,browserContextId;
 const primary=!isolated&&name!=='workspace';
 if(primary)isolated=mainContext||true;
 if(isolated){
   const info=await (await fetch(`http://127.0.0.1:${debug}/json/version`)).json(),browser=await new CDP(info.webSocketDebuggerUrl).open();
   try{browserContextId=typeof isolated==='string'?isolated:(await browser.send('Target.createBrowserContext')).browserContextId;const {targetId}=await browser.send('Target.createTarget',{url:'about:blank',browserContextId});
     target=(await (await fetch(`http://127.0.0.1:${debug}/json/list`)).json()).find(t=>t.id===targetId);assert(target,'isolated_browser_target');
   }finally{await browser.close();}
 }else target=await (await fetch(`http://127.0.0.1:${debug}/json/new?about:blank`,{method:'PUT'})).json();
 const c=await new CDP(target.webSocketDebuggerUrl,{observeTouch:command=>{
   console.log(JSON.stringify({web_planning_touch_command:{target_id:target.id,...command}}));
 }}).open();clients.push(c);
 if(primary)mainContext=browserContextId;
 c.targetId=target.id;c.origin=origin;c.browserContextId=browserContextId;
 c.interceptions=observeWebPlanningInterceptions(c,{targetId:target.id,origin});
 c.direct=origin.startsWith('https://127.0.0.1:');
 if(c.direct)await c.send('Security.setIgnoreCertificateErrors',{ignore:true}); // Owned loopback workerd certificate only; external traffic is refused below.
 await c.send('Network.enable');await c.send('Runtime.enable');await c.send('Page.enable');
 c.handlers.push(m=>{if(m.method==='Runtime.exceptionThrown')exceptions++;
   // Capture the top document at request time, including same-document
   // navigations. Replace this snapshot instead of modifying past requests.
   if(m.method==='Page.frameNavigated'&&!m.params.frame.parentId){
     const f=m.params.frame;
     c.mainDocument={frame_id:f.id,loader_id:f.loaderId,url:f.url+(f.urlFragment??'')};
   }
   if(m.method==='Page.navigatedWithinDocument'&&c.mainDocument?.frame_id===m.params.frameId)
     c.mainDocument={...c.mainDocument,url:m.params.url};
   if(m.method==='Page.frameDetached'&&c.mainDocument?.frame_id===m.params.frameId)c.mainDocument=null;
   if(m.method==='Network.requestWillBeSent'){const u=m.params.request.url;if(u.startsWith('http')&&!u.startsWith(origin+'/'))external++;if(u.endsWith('/save'))saveRequests++;
     if(u.startsWith(origin+'/api/')){const request={path:new URL(u).pathname+new URL(u).search,method:m.params.request.method,body:m.params.request.postData};
       requestSources.set(request,{target_id:c.targetId,request_id:m.params.requestId,document_url:m.params.documentURL,
         frame_id:m.params.frameId,loader_id:m.params.loaderId,document:c.mainDocument,initiator:m.params.initiator});requests.push(request);}}
   if(m.method==='Network.responseReceived'&&m.params.response.url.startsWith(origin+'/api/'))responses.push({path:new URL(m.params.response.url).pathname,status:m.params.response.status});
   if(m.method==='Network.loadingFailed'&&!expectedFailures.delete(m.params.requestId))unexpectedFailures++;});
 await c.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 c.handlers.push(m=>{
   if(m.method!=='Fetch.requestPaused')return;
   const operation=intercept(c,m.params,origin)
     .catch(e=>interceptionErrors.push(e.interceptionRecord??{message:e.message,stack:e.stack}))
     .finally(()=>inFlight.delete(operation));
   inFlight.add(operation);
 });
 return c;}
async function intercept(c,p,origin){
 const u=p.request.url;
 if(u.startsWith(origin+'/api/works/search?')&&c.searchFailure){
   const failure=c.searchFailure;c.searchFailure=null;
   return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:failure==='http'?503:200,
     responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'X-Web-Planning-Response',value:'1'}],
     body:Buffer.from(JSON.stringify(failure==='http'?{error:'storage_unavailable'}:{items:[],status:'exhausted',next:null})).toString('base64')});
 }
 if(p.responseStatusCode!==undefined&&c.sceneResponseBarrier&&u.endsWith(c.sceneResponseBarrier.suffix)){
   assert.equal(c.sceneResponseBarrier.response,null);c.sceneResponseBarrier.response=p;return;
 }
 if(c.beforeRequest&&u===origin+c.beforeRequest.path&&p.request.method===c.beforeRequest.method){const before=c.beforeRequest;c.beforeRequest=null;
   if(before.response)return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:before.response.status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'X-Web-Planning-Response',value:'1'}],body:Buffer.from(JSON.stringify(before.response.data??{error:before.response.error})).toString('base64')});
   if(before.unavailable)return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:503,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'X-Web-Planning-Response',value:'1'}],body:Buffer.from('{"error":"storage_unavailable"}').toString('base64')});
   await before.run();}
 if(c.direct&&u===origin+'/cdn-cgi/access/logout'){
   c.logoutObserved=true;
   // The old document has already cleared its private state and is navigating.
   await local.setOptions({access:undefined});
   return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html'},{name:'Cache-Control',value:'no-store'}],body:Buffer.from('<title>Simulated Access logout boundary</title>').toString('base64')});
 }
 if(c.accessBoundary&&u.startsWith(origin+'/api/')){
   const boundary=c.accessBoundary;c.accessBoundary=null;
   // Chrome reports the intentionally un-followed manual redirect as aborted.
   // Account for only this injected request; all other failures remain fatal.
   if(boundary==='redirect')expectedFailures.add(p.networkId);
   return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:boundary==='redirect'?302:200,responseHeaders:[{name:'Content-Type',value:'text/html'},{name:'Cache-Control',value:'no-store'},...(boundary==='redirect'?[{name:'Location',value:origin+'/_access_login'}]:[])],body:Buffer.from('<h1>Access login challenge</h1>').toString('base64')});
 }
 if(u.startsWith(origin+'/api/')&&u.endsWith('/capacity')&&p.responseStatusCode===undefined){
   if(c.holdCapacity){c.holdCapacity=false;c.heldCapacity=p;return;}
   if(c.capacityFailure){const failure=c.capacityFailure;c.capacityFailure=null;return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:failure==='invalid'?200:503,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'X-Web-Planning-Response',value:'1'}],body:Buffer.from(JSON.stringify(failure==='invalid'?{fits:true}:{error:'storage_unavailable'})).toString('base64')});}
 }
 if(u.startsWith(origin+'/api/work/')&&u.endsWith('/compare')&&p.responseStatusCode===undefined){
   if(c.beforeCompare){const before=c.beforeCompare;c.beforeCompare=null;await before(p.networkId);}
   const failure=c.compareFailure;c.compareFailure=null;
   if(failure==='transport'){expectedFailures.add(p.networkId);return c.send('Fetch.failRequest',{requestId:p.requestId,errorReason:'ConnectionClosed'});}
   if(failure===503||failure===401)return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:failure,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}],body:Buffer.from(JSON.stringify({error:failure===503?'storage_unavailable':'access_denied'})).toString('base64')});
   if(failure===403){if(c.direct)await local.setOptions({access:undefined});await c.send('Network.clearBrowserCookies');return c.send('Fetch.continueRequest',{requestId:p.requestId,headers:Object.entries(p.request.headers).filter(([name])=>name.toLowerCase()!=='cookie').map(([name,value])=>({name,value}))});}
 }
 if(p.responseStatusCode!==undefined){
   if(c.failListAfterReply){
     assert.equal(p.responseStatusCode,200,'the save/resolve response must really succeed');
     c.acknowledgedReply={path:new URL(u).pathname,status:p.responseStatusCode};
     c.listFailure=c.failListAfterReply;c.failListAfterReply=null;
     // Restoring the acknowledged work can read its details before listing.
     // Arm the failure here and apply it only to the list request below.
     return c.send('Fetch.continueRequest',{requestId:p.requestId});
   }
   lostResponse=true;expectedFailures.add(p.networkId);
   return c.send('Fetch.failRequest',{requestId:p.requestId,errorReason:'ConnectionClosed'});
 }
 if(u===origin+'/api/works'&&c.listFailure){
   const failure=c.listFailure;c.listFailure=null;c.injectedListFailure=failure;
   if(failure==='partial')return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:200,responseHeaders:[
     {name:'Content-Type',value:'application/json'},{name:'X-Web-Planning-Response',value:'1'}],
     body:Buffer.from(JSON.stringify({items:[{work_id:'incomplete',goal:'Truncated response'}],next:null})).toString('base64')});
   if(failure==='http')return c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:503,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}],body:Buffer.from('{"error":"storage_unavailable"}').toString('base64')});
   if(failure==='transport'){expectedFailures.add(p.networkId);return c.send('Fetch.failRequest',{requestId:p.requestId,errorReason:'ConnectionClosed'});}
   assert.equal(failure,'denied'); // Let the real local ingress reject the missing cookie.
   await c.send('Network.clearBrowserCookies');
   return c.send('Fetch.continueRequest',{requestId:p.requestId,headers:Object.entries(p.request.headers)
     .filter(([name])=>name.toLowerCase()!=='cookie').map(([name,value])=>({name,value}))});
 }
 if(u.startsWith(origin+'/'))return c.send('Fetch.continueRequest',{requestId:p.requestId});
 external++;return c.send('Fetch.failRequest',{requestId:p.requestId,errorReason:'BlockedByClient'});
}
async function failListAfterReply(c,route,failure){
 c.failListAfterReply=failure;c.injectedListFailure=null;c.acknowledgedReply=null;
 await c.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'},{urlPattern:'*/'+route,requestStage:'Response'}]});
}
async function requestsOnly(c){await c.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});}
// Hold the real server response, not a substitute client state machine. Every
// release is explicit; the assertions do not depend on elapsed network timing.
async function sceneResponseBarrier(c,suffix,expectedStatus=200){
 assert(!c.sceneResponseBarrier);const barrier={suffix,response:null};c.sceneResponseBarrier=barrier;
 await c.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'},{urlPattern:'*'+suffix,requestStage:'Response'}]});
 return {wait:()=>wait(()=>!!barrier.response,'scene response '+suffix),release:async failure=>{
   assert(barrier.response);const p=barrier.response;assert.equal(p.responseStatusCode,expectedStatus);c.interceptions.mark('response_barrier_release',{request_id:p.requestId,suffix,failure:failure??null});c.sceneResponseBarrier=null;
   if(failure==='disconnect'){expectedFailures.add(p.networkId);await c.send('Fetch.failRequest',{requestId:p.requestId,errorReason:'ConnectionClosed'});}
   else if(failure==='unavailable')await c.send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:503,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'X-Web-Planning-Response',value:'1'}],body:Buffer.from('{"error":"storage_unavailable"}').toString('base64')});
   else await c.send('Fetch.continueRequest',{requestId:p.requestId});
   await settled(c);await requestsOnly(c);
 }};
}
async function settled(c){await wait(()=>c.eval('!busy'),'client operation settled');}
async function readWindow(){
 const background=[];
 for(const c of clients){
   const state=await c.eval("typeof scope==='undefined'||accessLost||!$('editor')||$('editor').hidden?null:({document_url:location.href,client_url:location.origin+'/client.js',capacity:{path:saved?'/api/work/'+work+'/capacity':'/api/capacity',body:{...scope,...draft(false),...(saved?{expected:binding(saved)}:{})}}})");
   if(state){
     const {frameTree:{frame}}=await c.send('Page.getFrameTree');
     assert.equal(frame.url+(frame.urlFragment??''),state.document_url,'stable top document');
     background.push({target_id:c.targetId,frame_id:frame.id,loader_id:frame.loaderId,...state});
   }
 }
 const start=requests.length;
 return {start,assert(expected,allowFocusReads=false){
   const recorded=requests.slice(start).map(r=>({...r,source:requestSources.get(r)}));
   const result=assertReadOnlyRequestWindow(recorded,{expected,background,allowFocusReads});
   console.log(JSON.stringify({read_only_request_window:{...result,requests:recorded.map(({method,path,source})=>({method,path,target_id:source.target_id,request_id:source.request_id,callers:source.initiator?.stack?.callFrames.map(f=>f.functionName)}))}}));
   return result;
 }};
}
async function contextRequest(c){return {target_id:c.targetId,method:'POST',...await c.eval("({path:'/api/work/'+work+'/context',body:{...scope,expected:binding(saved)}})")};}
async function overlapCapacity(c,{input=false}={}){
 const start=requests.length,route=await c.eval("saved?'/api/work/'+work+'/capacity':'/api/capacity'");
 // Exercise the normal input debounce or explicit capacity control. Await a
 // recorded request and its client completion, never a guessed timer duration.
 if(input)await set(c,'goal',await c.eval("$('goal').value"));else await click(c,'check-capacity');
 await wait(()=>requests.slice(start).some(r=>requestSources.get(r).target_id===c.targetId&&r.method==='POST'&&r.path===route),'scheduled capacity request');
 await wait(()=>c.eval("!capacityInFlight&&['fits','blocked','unavailable'].includes($('draft-capacity').dataset.state)"),'scheduled capacity completes');
}
async function revisionCount(){return (await local.db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n;}
async function retainedAcknowledgement(c,n,failure){
 await settled(c);
 const observed=await c.eval(`({revision:saved?.revision,fingerprint:saved?.fingerprint,pendingCleared:pending===null,ticketCleared:saveTicket===null,status:$('status').textContent,label:$('saved-label').textContent,uncertain:!$('uncertain').hidden,changes:$('change-list').textContent,refreshList:!!$('refresh-list')&&!$('refresh-list').hidden})`);
 const row=await local.db.prepare('SELECT envelope FROM web_planning_revision WHERE revision=?').bind(n).first();
 const persisted=JSON.parse(row.envelope);
 assert.equal(await revisionCount(),n,'the acknowledgement must not add another revision');
 console.log(JSON.stringify({acknowledgement_observation:{failure,reply:c.acknowledgedReply,stored_revisions:await revisionCount(),...observed}}));
 assert.equal(c.injectedListFailure,failure);
 assert.equal(observed.revision,n);assert.equal(observed.fingerprint,persisted.fingerprint);
 assert(observed.pendingCleared&&observed.ticketCleared,'confirmed acknowledgement settles the original request');
 assert.equal(observed.uncertain,false,'a list failure must not offer a write retry');
 assert(observed.refreshList,'list-only recovery is available');
 assert.match(observed.status,new RegExp('Saved revision '+n));assert.match(observed.status,/list.*could not be refreshed/i);
 assert(!/unknown|No.*successful.save/i.test(observed.status));
 assert(observed.label.startsWith('Saved revision '+n+' '));
 assert(!observed.changes.includes('Non-goals edited.'),'empty non-goals remain unchanged after acknowledgement');
 await requestsOnly(c);const recovery=await readWindow(),stored=await revisionCount();
 c.beforeRequest={method:'GET',path:'/api/works',run:()=>overlapCapacity(c)};
 await click(c,'refresh-list');await settled(c);
 const traffic=recovery.assert([{target_id:c.targetId,method:'GET',path:'/api/works',body:undefined}]);
 assert(traffic.capacity>0,'list recovery overlaps the independent capacity scheduler');
 assert.equal(await revisionCount(),stored);assert.equal(await c.eval('saved.revision'),n);
 assert.equal(await visible(c,'refresh-list'),true,'refresh stays available to discover later replies');assert.match(await c.eval("$('status').textContent"),/Work list refreshed/);
 acknowledgementChecks.push({reply:c.acknowledgedReply.path.endsWith('/resolve')?'resolve':'save',failure,revision:n,list_recovery_requests:1,additional_writes:0,stored_revisions:stored});
}
async function closeLocalRuntime(){for(const c of clients)c.interceptions.mark('runtime_close_requested',{runtime_origin:local.origin});await observeStage('runtime.dispose',()=>local.close());}
// A pending debounce or a live capacity read still belongs to this document.
async function settleDraftCapacity(c, label) {
 await wait(()=>c.eval(`(async()=>{
   if(typeof capacityInFlight==='undefined')return true;
   if(capacityInFlight)return false;
   if(pending||accessLost||!$('draft-capacity')||!$('draft-capacity').dataset.state||['fits','blocked','unavailable'].includes($('draft-capacity').dataset.state))return true;
   // A superseded read can leave even a visible draft unchecked. Let any
   // scheduled debounce run, then verify that no newer check is in flight.
   const epoch=capacityEpoch;await new Promise(resolve=>setTimeout(resolve,500));
   return epoch===capacityEpoch&&!capacityInFlight;
 })()`),label);
}
async function settleFixtureCapacity(c) {
 // Miniflare reconfigures the actual loopback listener even for an identity-only change.
 const sameOrigin = clients.filter(tab => tab.origin === c.origin);
 await Promise.all(sameOrigin.map(tab => settleDraftCapacity(tab, 'capacity before Access fixture change')));
}
async function navigate(c,url){
 // Disposal is already complete for an observed blank document. Repeated
 // runtime transitions must not renavigate every previously disposed tab.
 // Live views still settle capacity and verify the new document below.
 if(url==='about:blank'&&await c.eval("location.href==='about:blank'&&document.readyState==='complete'"))return;
 await settleDraftCapacity(c, 'capacity before navigation');
 const {frameId,loaderId,errorText}=await c.send('Page.navigate',{url});assert.equal(errorText,undefined);
 // The command response can precede document commit. An old complete document,
 // including one at the same URL, cannot satisfy the new navigation.
 await wait(async()=>{const {frame}= (await c.send('Page.getFrameTree')).frameTree;
   return frame.id===frameId&&(!loaderId||frame.loaderId===loaderId)&&await c.eval(`document.readyState==='complete'&&location.href===${JSON.stringify(frame.url+(frame.urlFragment??''))}`);
 },'destination document complete');
}
async function login(c,origin){
 await navigate(c,origin+'/_local/login');
 await wait(()=>c.eval("!!document.querySelector('form button')"),'login');
 await c.eval("document.querySelector('form button').click()");
 // The parser can expose New work before the list or its client script.
 // A missing list must never count as a completed workspace read.
 await wait(()=>c.eval(`document.readyState==='complete'&&typeof busy==='boolean'&&!busy&&
   !!document.getElementById('list-state')&&document.getElementById('list-state').textContent!=='Reading saved work…'&&
   typeof document.getElementById('new-work')?.onclick==='function'`),'workspace');
}
async function reopen(c){
 await wait(()=>c.eval("document.querySelectorAll('#work-list button').length>0"),'saved list');
 await c.eval("document.querySelector('#work-list button').click()");
 await wait(()=>visible(c,'editor'),'editor');
 // The editor becomes visible before openWork finishes its reads and
 // replaces the fragment. Bind the request window to that final document.
 await settled(c);
 assert(await c.eval("!!saved&&work===saved.work_id&&location.hash==='#work='+work"),'reopened exact work link');
}
 async function startDirect(options) {
   await directStores.ready(options.root);
   return startLocal({ ...options, initialize: false });
 }
 async function releaseWaitJourney(c){await observeStage('journey.browserReleaseWaits',()=>browserReleaseWaits({c,local,click,set,saved,settled,wait,navigate,barrier:sceneResponseBarrier,checks,requests}));}
 async function returnTimingJourney(c){await observeStage('journey.browserReturnTiming',()=>browserReturnTiming({c,origin:local.origin,root,click,set,saved,settled,wait,navigate,checks,requests}));}

 async function draftPeer(){
   const fixture=await draftExport.promise;
   assert(fixture,'draft_safety_export_required');
   local=await startFresh({root:path.join(root,name)});
   await draftSafetyJourney(await page(debug,local.origin),fixture);
 }
 async function draftSafetyJourney(c,fixture){
   let destination=0,initial=!!fixture;
   const port=Number(new URL(c.origin).port),bindings=local.env;
   await browserDraftSafety({c,root,click,set,saved,settled,wait,barrier:sceneResponseBarrier,requests,checks,
     group:name,fixture,share:draftExport.resolve,
     replaceRuntime:async({finish=false}={})=>{
       // A peer's first case begins with a replacement. Its fresh runtime
       // has not been navigated or logged in yet.
       if(!initial){
         for(const tab of clients)await navigate(tab,'about:blank');
         await closeLocalRuntime();local=null;
         if(finish&&fixture)return;
         const directory=path.join(root,name+'-draft-safety-'+(++destination));
         local=await startFresh({root:directory,port,bindings});
       }
       initial=false;
       await login(c,local.origin);
     }});
 }
 async function workspace(){
 // A focused invocation starts with the fixture and actor it actually needs.
 const initial=publicOnly?{root:path.join(root,'public-request-browser'),bindings:{
     ...participantBindings(),PUBLIC_REQUEST_MODE:'selected-public-request-v1',REQUEST_APPLICATION_MODE:'verified-applicant-v1',
     LOCAL_APPLICANT_SESSION:crypto.randomUUID(),LOCAL_APPLICANT_LOGIN:'applicant@example.test',
     LOCAL_OTHER_SESSION:crypto.randomUUID(),LOCAL_OTHER_LOGIN:'another-reader@example.test'}}:
   cooperationOnly?{root:path.join(root,'cross-project-browser'),bindings:projectBindings()}:
   successionOnly?{root:path.join(root,'work-succession-browser'),bindings:{...projectBindings(),PROJECT_ADMITTED_EMAILS:'[]',PUBLIC_SUCCESSION_MODE:'verified-email-home-v1'}}:
   recoveryOnly?{root:path.join(root,'participation-recovery'),bindings:participantBindings()}:
   {root:path.join(root,'runtime'),...(returnTimingOnly?{bindings:participantBindings()}:{})};
 local=await (process.argv.length===2||draftSafetyOnly||reassessmentOnly?startFresh:startLocal)(initial);
 const origin=local.origin,isolated=publicOnly||cooperationOnly||successionOnly;
 const a=await page(debug,origin,isolated);
 browserUse.version((await (await fetch(`http://127.0.0.1:${debug}/json/version`)).json()).Browser);
 browserUse.version((await a.send("Browser.getVersion")).product,"cdp");
 if(!isolated)await login(a,origin);
 async function publicationJourney({seed,grant}){
   return browserPublicRequest({publisher:await page(debug,local.origin,true),visitor:await page(debug,local.origin,true),newContext:()=>page(debug,local.origin,true),local,root,seed,grant,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 }
 if(returnTimingOnly){await returnTimingJourney(a);
 }else if(releaseWaitOnly){await releaseWaitJourney(a);
 }else if(publicOnly){
   const owner=a;await owner.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_SESSION,url:local.origin,httpOnly:true,sameSite:'Strict'});await navigate(owner,local.origin+'/');await wait(()=>owner.eval("typeof api==='function'&&!busy"),'public-request owner');
   await browserParticipation({owner,participant:()=>page(debug,local.origin,true),local,root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks,publication:publicationJourney});
 }else if(cooperationOnly){
   await browserCrossProjectContributions({owner:a,participant:()=>page(debug,local.origin,true),local,root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 }else if(successionOnly){
   await browserWorkSuccession({owner:a,successor:()=>page(debug,local.origin,true),local,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 }else if(draftSafetyOnly){await draftSafetyJourney(a);
 }else if(recoveryOnly){
   await browserParticipationRecovery({owner:a,participant:c=>page(debug,local.origin,c?.browserContextId??true),local,root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 }else if(reassessmentOnly){
   const fresh=await page(debug,origin);
   const result=await browserConsumerReassessment({c:a,fresh,origin,env:{...process.env,AUGNES_WEB_ORIGIN:origin,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+local.env.LOCAL_SESSION},root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
   await browserReassessmentSafety({startEmpty,observe:observeStage,failure:observation.failure,c:a,seed:result.seed,root,newPage:origin=>page(debug,origin),login,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks,requests});
 }else{
 await browserNavigationCapacity({c:a,click,set,wait,navigate,origin,checks});
 await a.send('Page.bringToFront');await a.eval("document.getElementById('new-work').focus()");await a.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await a.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await wait(()=>a.eval("document.activeElement.id==='goal'"),'keyboard new work');
 await set(a,'goal','Choose a quiet reading room');await set(a,'criteria','Preserve one owner\nReopen the plan');await set(a,'non-goals','No file uploads');
 await click(a,'add-note');await a.eval(`(()=>{const n=document.querySelector('.note');for(const [k,v] of Object.entries({text:'Do not treat an open issue as proof of unfinished implementation.',source:'Synthetic owner correction',label:'Changed assumption / user correction',provenance:'user_declaration',observed_at:'2026-09-20T12:00:00Z'})){n.querySelector('[data-field='+k+']').value=v;}})()`);
 await click(a,'add-note');await a.eval(`(()=>{const n=document.querySelectorAll('.note')[1];for(const [k,v] of Object.entries({text:'Evening noise remains unknown; measure it before choosing the room.',source:'Synthetic planning question',label:'Open question',provenance:'derived_interpretation'})){n.querySelector('[data-field='+k+']').value=v;}})()`);
 await click(a,'save');await saved(a,1);checks.push('keyboard create/edit/attributed save');
 const b=await page(debug,origin);await navigate(b,origin+'/');await reopen(b);await set(b,'goal','Retained competing draft');
 const read=await readWindow(),expectedContext=await contextRequest(b),storedBeforeRead=await revisionCount();
 for(const [width,height] of [[390,844],[1200,800]]){
   await b.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
   await b.eval('window.scrollTo(0,0)');
   assert(await b.eval("(()=>{const r=$('saved-context').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;})()"),'fresh-read control in initial viewport '+width);
   await b.eval("$('saved-context').focus()");await b.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await b.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await settled(b);
   assert(await b.eval("document.activeElement.id==='context-view'&&Math.abs($('context-view').getBoundingClientRect().top)<2"),'successful read receives focus at the start of the context');
   assert.equal(await b.eval("$('goal').value"),'Retained competing draft');assert.equal(await b.eval('dirty'),true);
   assert.match(await b.eval("$('context-view').innerText"),/Choose a quiet reading room/);assert(!await b.eval("$('context-view').innerText.includes('Retained competing draft')"));
 }
 assert.equal(await revisionCount(),storedBeforeRead);
 // Keyboard focus may also trigger the existing window-focus access read.
 read.assert([expectedContext,expectedContext],true);
 checks.push('Saved context reachable at 390/1200; keyboard read focuses visible result, preserves unsaved draft and writes no revision');
 await set(a,'goal','First tab successor');await click(a,'save');await saved(a,2);
 await click(b,'check-capacity');await wait(()=>b.eval("$('draft-capacity').dataset.state==='unavailable'"),'stale capacity withheld');
 await click(b,'save');await settled(b);await wait(()=>visible(b,'conflict'),'competing conflict');assert.equal(await b.eval("document.getElementById('goal').value"),'Retained competing draft');
 await click(b,'review-latest');await wait(()=>visible(b,'rebase-draft'),'review latest');assert.match(await b.eval("document.getElementById('conflict-latest').innerText"),/First tab successor/);
 await click(b,'rebase-draft');await click(b,'save');await saved(b,3);checks.push('conflict retains draft; explicit reviewed base and save');
 await a.eval("$('saved-context').focus()");await click(a,'saved-context');await wait(()=>a.eval("document.getElementById('status').textContent.includes('head changed')"),'stale context');assert.equal(await a.eval("document.getElementById('context-view').innerText"),'');assert.equal(await a.eval('document.activeElement.id'),'status','refused read reveals its explanatory error instead of focusing an empty result');
 await click(a,'refresh-work');await saved(a,3);await click(a,'saved-context');await wait(()=>a.eval("document.querySelector('#context-view [data-revision]')?.dataset.revision==='3'"),'exact context');
 const context=await a.eval("document.getElementById('context-view').innerText");assert.match(context,/open issue/);assert.match(context,/Evening noise remains unknown/);assert.match(context,/No file uploads/);checks.push('stale binding refuses, explicit fresh Saved context preserves uncertainty');
 await a.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'},{urlPattern:'*/save',requestStage:'Response'}]});
 await set(a,'goal','Survives a lost response and restart');const beforeRequests=saveRequests;await click(a,'save');await wait(()=>visible(a,'uncertain'),'lost response');assert.equal(saveRequests,beforeRequests+1);
 const originalPending=await a.eval('JSON.stringify(pending)'),originalSave=requests.filter(r=>r.path.endsWith('/save')).at(-1);
 await settled(a);await click(a,'retry-save');await settled(a);assert.equal(await visible(a,'uncertain'),true);assert.equal(saveRequests,beforeRequests+2);
 assert.equal(await a.eval('JSON.stringify(pending)'),originalPending);assert.deepEqual(requests.filter(r=>r.path.endsWith('/save')).at(-1),originalSave);assert.equal(await revisionCount(),4);
 await requestsOnly(a);await click(a,'resolve-save');await saved(a,4);await settled(a);assert.equal(saveRequests,beforeRequests+2);
 assert.equal(requests.filter(r=>r.path.endsWith('/resolve')).at(-1).body,originalSave.body);assert.equal(await revisionCount(),4);checks.push('real committed response loss, exact explicit retry and outcome read, no automatic resend');
 const restart={root:path.join(root,'runtime'),port:Number(new URL(origin).port),bindings:local.env,code:local.code};
 await a.send('Storage.clearDataForOrigin',{origin,storageTypes:'all'});
 await click(b,'saved-context');await wait(()=>b.eval("document.getElementById('status')?.textContent.includes('Access denied')"),'access loss clears private view');
 assert(!await b.eval("document.body.innerText.includes('Evening noise')"));
 await navigate(a,'about:blank');await navigate(b,'about:blank');
 await closeLocalRuntime();local=null;local=await startLocal(restart);await login(a,origin);await reopen(a);await saved(a,4);
 assert.equal(await a.eval("document.getElementById('goal').value"),'Survives a lost response and restart');await click(a,'saved-context');await wait(()=>a.eval("document.querySelector('#context-view [data-revision]')?.dataset.revision==='4'"),'reopened context');checks.push('browser storage cleared, workerd restart, server reopen');
 for(const [width,height] of [[390,844],[1200,800]]){await a.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});assert(await a.eval('document.documentElement.scrollWidth<=window.innerWidth'),'responsive overflow');}
 assert(await a.eval("[...document.querySelectorAll('input:not([type=hidden]),textarea,select')].every(e=>!!document.querySelector('label[for=\"'+e.id+'\"]'))"));checks.push('responsive widths and labelled keyboard controls');
 await a.eval("document.getElementById('history-tools').open=true");await downloadBrowserFiles(a,downloads,['planning-work.json'],wait,()=>click(a,'export'),'export download');assert((await readdir(downloads)).some(p=>p.endsWith('.json')));
 const exported=JSON.parse(await readFile(path.join(downloads,(await readdir(downloads)).find(p=>p.endsWith('.json'))),'utf8'));assert.equal(exported.revisions.length,4);
 await click(a,'erase');await wait(()=>visible(a,'erase-confirm'),'erase confirmation');await click(a,'cancel-erase');assert(await visible(a,'editor'));await click(a,'erase');
 await wait(()=>a.eval("!capacityInFlight&&['fits','blocked','unavailable'].includes($('draft-capacity').dataset.state)"),'capacity before erase');a.holdCapacity=true;
 await click(a,'confirm-erase');await wait(()=>a.eval("document.getElementById('status').textContent.startsWith('Whole work erased')"),'whole erase');
 assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n,0);assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_erased').first()).n,1);checks.push('actual export download and exact whole-work erasure');
 await settled(a);await browserNavigateWithCapacity({c:a,wait,navigate,label:'hidden editor after actual erasure'});
 await navigate(a,origin+'/');await wait(()=>a.eval("$('list-state').textContent==='No saved work yet.'"),'erased fresh entry');
 checks.push('hidden editor scheduled capacity settles before navigation; actual erasure stays empty');
 await click(a,'new-work');await set(a,'goal','Private acknowledged plan');await set(a,'criteria','Keep one saved revision');
 for(const [index,failure] of ['http','transport'].entries()){
   if(index)await set(a,'goal','Private acknowledged plan after transport failure');
   await failListAfterReply(a,'save',failure);const before=requests.length;
   await click(a,'save');await retainedAcknowledgement(a,index+1,failure);
   assert.equal(requests.slice(before).filter(r=>r.path.endsWith('/save')).length,1);
   assert.equal(requests.slice(before).filter(r=>r.path.endsWith('/resolve')).length,0);
   assert.equal(requests.slice(before).filter(r=>r.path==='/api/works').length,2,'one failed list read and one explicit list recovery');
 }
 await navigate(a,origin+'/');await reopen(a);await saved(a,2);await settled(a);
 assert.match(await a.eval("$('change-list').textContent"),/No definition or selection edits/);
 await set(a,'non-goals','No bookings');assert.match(await a.eval("$('change-list').textContent"),/Non-goals edited/);
 await set(a,'non-goals','');assert.match(await a.eval("$('change-list').textContent"),/No definition or selection edits/);
 await set(a,'criteria',' Keep one saved revision\n\nKeep one saved revision ');assert.match(await a.eval("$('change-list').textContent"),/No definition or selection edits/);
 await set(a,'non-goals','x'.repeat(501));assert.match(await a.eval("$('change-list').textContent"),/Non-goals edited/);
 await click(a,'save');await settled(a);assert.match(await a.eval("$('status').textContent"),/^Save refused:/);assert.equal(await revisionCount(),2);
 await set(a,'non-goals','');await set(a,'goal','Private resolved plan');
 await a.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'},{urlPattern:'*/save',requestStage:'Response'}]});
 const beforeLost=requests.length;await click(a,'save');await settled(a);assert.equal(await visible(a,'uncertain'),true);
 const pendingBeforeResolution=await a.eval('JSON.stringify(pending)'),lostSave=requests.filter(r=>r.path.endsWith('/save')).at(-1);
 assert(pendingBeforeResolution!=='null');assert.equal(await revisionCount(),3);
 await failListAfterReply(a,'resolve','http');await click(a,'resolve-save');await retainedAcknowledgement(a,3,'http');
 assert.equal(requests.slice(beforeLost).filter(r=>r.path.endsWith('/save')).length,1);
 assert.equal(requests.slice(beforeLost).filter(r=>r.path.endsWith('/resolve')).length,1);
 assert.equal(requests.slice(beforeLost).filter(r=>r.path==='/api/works').length,2);
 assert.equal(requests.filter(r=>r.path.endsWith('/resolve')).at(-1).body,lostSave.body);
 for(const [index,route] of ['save','resolve'].entries()){
   await set(a,'goal','Private material before '+route+' acknowledgement loses access');
   const before=requests.length;let original;
   // Observe the error that actually reaches the ordinary run owner. This does
   // not substitute a response or classify another error as access loss.
   await a.eval("window.accessOperationErrors=[];{const original=run;run=fn=>original(async()=>{try{return await fn();}catch(e){accessOperationErrors.push({name:e.name,message:e.message});throw e;}});}");
   if(route==='resolve'){
     await a.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'},{urlPattern:'*/save',requestStage:'Response'}]});
     await click(a,'save');await settled(a);assert.equal(await visible(a,'uncertain'),true);
     original=await a.eval('JSON.stringify(pending)');assert.notEqual(original,'null');
     assert.equal(await revisionCount(),4+index,'lost acknowledgement has already committed');
   }
   await failListAfterReply(a,route,'denied');await click(a,route==='save'?'save':'resolve-save');await settled(a);
   assert.equal(privateViewCleared(await a.eval(`({work,saved,pending,saveTicket,body:document.body.innerText})`)),true);
   assert.equal(a.injectedListFailure,'denied');assert.equal(responses.filter(r=>r.path==='/api/works').at(-1).status,403);
   assert.match(await a.eval("$('status').textContent"),/Access denied/);
   assert.deepEqual(await a.eval('accessOperationErrors'),[{name:'Error',message:'access_denied'}]);
   assert.equal(await a.eval('!busy&&!workChangeActive&&reassessmentView===null&&reassessmentPrepared===null&&reassessmentPending===null&&reassessmentRows.length===0'),true);
   assert.equal(await revisionCount(),4+index);assert.equal(requests.slice(before).filter(r=>r.path.endsWith('/save')).length,1);
   if(original)assert.equal(requests.slice(before).find(r=>r.path.endsWith('/resolve')).body,requests.slice(before).find(r=>r.path.endsWith('/save')).body);
   console.log(JSON.stringify({access_loss_acknowledgement:{route,reply:a.acknowledgedReply,revision:4+index,save_requests:1,resolve_requests:route==='resolve'?1:0,primary_error:'access_denied',lifecycle_settled:true,automatic_resend:false}}));
   await requestsOnly(a);await login(a,origin);await reopen(a);await settled(a);
   assert.equal(await a.eval('saved.revision'),4+index);
   assert.equal(await a.eval("$('goal').value"),'Private material before '+route+' acknowledgement loses access');
 }
 // A denied write differs from a successful acknowledgement followed by a
 // denied list. Keep its ticket from an authenticated read, then revoke ingress
 // before the actual save reaches the server.
 const deniedRevision=await revisionCount(),deniedGoal=await a.eval('saved.definition.goal');
 await set(a,'goal','This denied draft must not append');
 await a.eval("(async()=>{saveTicket=(await api('/api/work/'+work+'/ticket',{expected:binding(saved),...draft()})).ticket;})()");
 await wait(()=>a.eval("!capacityInFlight&&['fits','blocked','unavailable'].includes($('draft-capacity').dataset.state)"),'authenticated capacity settles before save denial');
 await a.send('Network.clearBrowserCookies');const deniedStart=requests.length;
 await click(a,'save');await settled(a);
 assert.match(await a.eval("$('status').textContent"),/Access denied/);
 assert.equal(responses.filter(r=>r.path.endsWith('/save')).at(-1).status,403);
 assert.equal(await revisionCount(),deniedRevision);assert.equal(requests.slice(deniedStart).filter(r=>r.path.endsWith('/save')).length,1);
 assert.equal(await a.eval('accessLost&&!busy&&!workChangeActive&&work===null&&saved===null&&pending===null&&saveTicket===null'),true);
 await login(a,origin);await reopen(a);await settled(a);assert.equal(await a.eval('saved.definition.goal'),deniedGoal);
 checks.push('Access loss after acknowledged save and resolved lost acknowledgement preserves primary denial, clears private state and settles flags; exact requests commit once; pre-acceptance real save 403 appends nothing; explicit authenticated re-entry reads stored results');
 await browserBranchJourney({a,debug,origin,page,click,set,settled,saved,wait,visible,navigate,login,requestsOnly,requests,responses,revisionCount,readWindow,contextRequest,overlapCapacity,checks,
   restart:async()=>{const options={root:path.join(root,'runtime'),port:Number(new URL(origin).port),bindings:local.env,code:local.code};await closeLocalRuntime();local=null;local=await startLocal(options);}});
 await click(a,'signout');await wait(()=>a.eval("document.title==='Local synthetic workspace'"),'signout');assert(!await a.eval("document.body.innerText.includes('Evening noise')"));
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 local=await startFresh({root:path.join(root,'participation-browser'),bindings:participantBindings()});
 const participantOwner=await page(debug,local.origin);await login(participantOwner,local.origin);
 await browserParticipationRecovery({owner:participantOwner,participant:c=>page(debug,local.origin,c?.browserContextId??true),local,root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 await browserParticipation({owner:participantOwner,participant:()=>page(debug,local.origin,true),local,root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 local=await startFresh({root:path.join(root,'work-succession-browser'),bindings:{...projectBindings(),PROJECT_ADMITTED_EMAILS:'[]',PUBLIC_SUCCESSION_MODE:'verified-email-home-v1'}});
 await browserWorkSuccession({owner:await page(debug,local.origin,true),successor:()=>page(debug,local.origin,true),local,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 local=await startFresh({root:path.join(root,'cross-project-browser'),bindings:projectBindings()});
 await browserCrossProjectContributions({owner:await page(debug,local.origin,true),participant:()=>page(debug,local.origin,true),local,root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 }
 }
 async function direct(){
 // Repeat the branch journey on the compiled Worker using workerd's
 // platform Access simulation, without local login cookies.
 local=await startDirect(directOptions);const directOrigin=local.origin;
 async function accessLogin(c){await settleFixtureCapacity(c);await local.setOptions({access:accessSimulation});await navigate(c,directOrigin+'/');await wait(()=>c.eval("!!document.getElementById('new-work')&&document.getElementById('list-state')?.textContent!=='Reading saved work…'"),'Access workspace');}
 const d=await page(debug,directOrigin);await accessLogin(d);const directStart=checks.length;
 await browserBranchJourney({a:d,debug,origin:directOrigin,page,click,set,settled,saved,wait,visible,navigate,login:accessLogin,requestsOnly,requests,responses,revisionCount,readWindow,contextRequest,overlapCapacity,settleBeforeIngressDenial:settleFixtureCapacity,checks,
   restart:async()=>{const bindings=local.env;await closeLocalRuntime();local=null;local=await startDirect({...directOptions,port:Number(new URL(directOrigin).port),bindings});}});
 for(let i=directStart;i<checks.length;i++)checks[i]='direct Access simulation: '+checks[i];
 console.log('web-planning-browser: direct complete branch and comparison-recovery journey');
 await browserCapacityJourney({a:d,click,set,settled,saved,wait,navigate,origin:directOrigin,downloads:path.join(root,'capacity-downloads'),requests,responses,checks});
 await browserFileJourney({a:d,debug,origin:directOrigin,page,click,set,settled,saved,wait,navigate,requestsOnly,root,checks});
 await browserRetainedNotes({a:d,click,set,settled,saved,wait,navigate,settleDraftCapacity,checks});
 const noteTrace=await browserIndependentNotes({a:d,click,set,settled,saved,wait,checks});
 const competing=await page(debug,directOrigin);await navigate(competing,directOrigin+'/');await wait(()=>competing.eval("typeof openWork==='function'"),'second editor ready');
 await browserConflictSource({a:d,b:competing,click,set,settled,saved,wait,checks,trace:noteTrace});
 await browserHistoryJourney({a:d,debug,origin:directOrigin,page,click,set,settled,saved,wait,navigate,checks,
   restart:async()=>{for(const c of clients)await navigate(c,'about:blank');const bindings=local.env;await closeLocalRuntime();local=null;
     local=await startDirect({...directOptions,port:Number(new URL(directOrigin).port),bindings,code:advancedClock(directOptions.code)});}});
 for(const boundary of ['redirect','challenge']){
   d.accessBoundary=boundary;await click(d,boundary==='challenge'?'history':'saved-context');await settled(d);
   assert.equal(await d.eval("accessLost&&work===null&&saved===null&&comparison===null&&!document.getElementById('context-view')&&!document.body.innerText.includes('Access login challenge')"),true);
   assert.equal(await d.eval("request('/api/works').then(()=>false,e=>e.message==='access_denied')"),true);
   await accessLogin(d);await reopen(d);await settled(d);
 }
 // Observe clearing after the product click handler, before navigation destroys
 // that document. Only this boolean crosses into the simulated logout page.
 await d.eval("document.getElementById('signout').addEventListener('click',()=>{window.name=String(accessLost&&work===null&&saved===null&&pending===null&&saveTicket===null&&comparison===null&&!document.getElementById('editor'));},{once:true})");
 await settleFixtureCapacity(d);
 await click(d,'signout');await wait(()=>d.eval("document.title==='Simulated Access logout boundary'"),'Access logout navigation');
 assert.equal(await d.eval('window.name'),'true');
 assert.equal(d.logoutObserved,true);assert.equal((await local.mf.dispatchFetch(directOrigin+'/api/works')).status,403);
 checks.push('direct sign-out clears tab before navigating to Access logout; actual missing ctx.access refuses subsequent reads; login redirect/HTML challenge clears and latches private state; provider cookie revocation requires hosted acceptance');
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 }
 async function story(){
 let storyDestination=false;
 const storyOptions=()=>({...directOptions,root:storyRoot(storyDestination)});
 local=await startDirect(storyOptions());const storyOrigin=local.origin;const story=await page(debug,storyOrigin);
 await browserStoryJourney({a:story,debug,origin:storyOrigin,page,click,set,settled,saved,wait,navigate,root,checks,
   replaceRuntime:async replacement=>{for(const c of clients)await navigate(c,'about:blank');const bindings=local.env;await closeLocalRuntime();local=null;if(replacement)storyDestination=true;local=await startDirect({...storyOptions(),port:Number(new URL(storyOrigin).port),bindings});},
   countRows:async()=>({revisions:(await local.db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n,files:(await local.db.prepare('SELECT count(*) n FROM web_planning_file').first()).n})});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 }
 async function scenes(){
 let sceneDestination=0;
 const sceneOptions=()=>({...directOptions,root:sceneRoot(sceneDestination)});
 local=await startDirect(sceneOptions());const sceneOrigin=local.origin;const scene=await page(debug,sceneOrigin);
 await browserSceneResponseJourney({a:scene,debug,origin:sceneOrigin,page,click,set,settled,saved,wait,navigate,root,checks,requests,barrier:sceneResponseBarrier});
 await browserSceneJourney({a:scene,debug,origin:sceneOrigin,page,click,set,settled,saved,wait,navigate,root,checks,requestsOnly,
   barrier:sceneResponseBarrier,
   replaceRuntime:async replacement=>{for(const c of clients)await navigate(c,'about:blank');const bindings=local.env;await closeLocalRuntime();local=null;if(replacement)sceneDestination++;local=await startDirect({...sceneOptions(),port:Number(new URL(sceneOrigin).port),bindings});},
   countRows:async()=>({revisions:(await local.db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n,files:(await local.db.prepare('SELECT count(*) n FROM web_planning_file').first()).n})});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 }
 async function continuation(){
 let ordinaryDestination=0;
 const ordinaryOptions=()=>({...directOptions,root:fileRoot(ordinaryDestination)});
 local=await startDirect(ordinaryOptions());const ordinaryOrigin=local.origin,ordinary=await page(debug,ordinaryOrigin);
 await browserOrdinaryFileJourney({a:ordinary,debug,origin:ordinaryOrigin,page,click,set,settled,saved,wait,navigate,root,checks,requests,requestsOnly,barrier:sceneResponseBarrier,
   replaceRuntime:async replacement=>{for(const c of clients)await navigate(c,'about:blank');const bindings=local.env;await closeLocalRuntime();local=null;if(replacement)ordinaryDestination++;local=await startDirect({...ordinaryOptions(),port:Number(new URL(ordinaryOrigin).port),bindings});},
   countRows:async()=>({revisions:(await local.db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n,files:(await local.db.prepare('SELECT count(*) n FROM web_planning_file').first()).n})});
 await browserFileExchanges({c:ordinary,origin:ordinaryOrigin,click,set,saved,settled,wait,navigate,root,checks,requestsOnly,barrier:sceneResponseBarrier,requests});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 local=await startFresh({root:path.join(root,'work-search')});
 const searchPage=await page(debug,local.origin);
 await login(searchPage,local.origin);
 await browserWorkSearch({c:searchPage,origin:local.origin,
   clientEnvironment:{...process.env,AUGNES_WEB_ORIGIN:local.origin,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+local.env.LOCAL_SESSION},
   click,set,settled,saved,wait,navigate,checks,requests});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 local=await startFresh({root:path.join(root,'returned-continuation')});const receiver=await page(debug,local.origin),reader=await page(debug,local.origin);await login(receiver,local.origin);
 await browserReturnedFiles({c:receiver,fresh:reader,origin:local.origin,env:{...process.env,AUGNES_WEB_ORIGIN:local.origin,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+local.env.LOCAL_SESSION},root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks,requests});
 for(const c of clients)await navigate(c,'about:blank');await closeLocalRuntime();local=null;
 }
 async function reassessment(){
 local=await startFresh({root:path.join(root,'consumer-reassessment')});
 const consumer=await page(debug,local.origin),freshConsumer=await page(debug,local.origin);await login(consumer,local.origin);
 const consumerResult=await browserConsumerReassessment({c:consumer,fresh:freshConsumer,origin:local.origin,env:{...process.env,AUGNES_WEB_ORIGIN:local.origin,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+local.env.LOCAL_SESSION},root,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks});
 await browserReassessmentSafety({startEmpty,observe:observeStage,failure:observation.failure,c:consumer,seed:consumerResult.seed,root,newPage:origin=>page(debug,origin),login,click,set,settled,wait,navigate,barrier:sceneResponseBarrier,checks,requests});
 for(const tab of clients)await navigate(tab,'about:blank');await closeLocalRuntime();local=await startFresh({root:path.join(root,'release-waits')});
 const releasePage=await page(debug,local.origin);await login(releasePage,local.origin);await releaseWaitJourney(releasePage);await returnTimingJourney(releasePage);
 }

 async function verify(){
   // A handler can reject on CDP closure. Keep it in scope until it settles.
   await Promise.all(inFlight);
   assert.deepEqual(interceptionErrors,[]);
   for(const client of clients)assert.equal(client.interceptions.summary().pending_commands,0);
   assert.equal(exceptions,0);assert.equal(external,0);
   assert.equal(unexpectedFailures,0);assert.equal(expectedFailures.size,0);
 }
 return {name,clients,checks,acknowledgementChecks,verify,
   get runtime(){return local;},get external(){return external;},get exceptions(){return exceptions;},
   async run(){
     const operation={workspace,direct,story,scenes,continuation,reassessment,draftMutations:draftPeer,draftRecovery:draftPeer}[name];
     if(name!=='workspace'||!draftExport)return operation();
     // Peers waiting on a failed producer must settle without retrying
     // or keeping the teardown owner waiting for the outer deadline.
     try{await operation();}
     catch(error){draftExport.reject(error);throw error;}
     finally{draftExport.resolve(null);}
   }};
}

const groups=[];
try {
 assert(process.argv.length===2||(releaseWaitOnly||returnTimingOnly||cooperationOnly||recoveryOnly||publicOnly||reassessmentOnly||draftSafetyOnly||successionOnly)&&process.argv.length===3);
 testReadOnlyRequestWindow();
 const debug=await availablePort();const profile=path.join(root,'chrome-profile'),downloads=path.join(root,'downloads');await mkdir(downloads);
 browserUse=beginBrowserUse(chrome,{consumer:"web-planning"});
 const child=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-default-apps','--disable-domain-reliability','--disable-extensions','--disable-sync','--metrics-recording-only','--no-pings','--password-store=basic','--use-mock-keychain','--remote-debugging-address=127.0.0.1',`--remote-debugging-port=${debug}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',detached:true});processRecord=registerOwnedChild(owned,child,{label:'web-planning-browser'});
 await wait(async()=>{try{return (await fetch(`http://127.0.0.1:${debug}/json/version`)).ok;}catch{return false;}},'chrome');
 const full=process.argv.length===2;
 if(full){
   const artifact = path.join(root, 'direct-artifact');
   await buildCloudflarePlanning(artifact);
   directOptions = {
     root: path.join(root, 'direct-runtime'),
     direct: true,
     code: await readFile(path.join(artifact, 'worker.js'), 'utf8'),
     runtimeConfig: JSON.parse(await readFile(path.join(artifact, 'wrangler.json'), 'utf8')),
     migrationsFolder: path.join(artifact, 'migrations'),
   };
   // Prepare independent databases while the browser exercises local ingress.
   // A new destination added to a journey can still be prepared on demand.
   directStores = prepareBrowserDirectStores(root, [
     directOptions.root, storyRoot(false), storyRoot(true),
     ...[0, 1, 2, 3].map(sceneRoot), ...[0, 1, 2].map(fileRoot),
   ], browserStoreCopies(root,'state',seed=>applyDirectLocalMigrations({ ...directOptions, root:seed })));
 }
 // Split only at a complete teardown before a different fixture. Keep
 // deterministic check order, including on the focused draft invocation.
 const journeys=full?['workspace','direct','story','scenes','continuation','reassessment']:
   draftSafetyOnly?['workspace','draftMutations','draftRecovery']:['workspace'];
 for(const name of journeys){
   groups.push(journeyGroup(name,debug,downloads));
 }
 // A failed group cannot tear down Chrome, the seed, or a sibling's D1
 // before that sibling finishes. A failed shared seed rejects with one error.
 // The two short independent journeys share one execution slot. Running
 // both alongside the four longer groups delayed the initial D1 migration
 // and the browser's critical path. Always collect both results.
 const jobs=new Map();
 for(const group of groups){
   const prior=group.name==='reassessment'?jobs.get('story'):null;
   jobs.set(group.name,prior?prior.then(group.run,group.run):group.run());
 }
 const results=await Promise.allSettled(jobs.values());
 const errors=new Set(results.filter(r=>r.status==='rejected').map(r=>r.reason));
 try{await directStores?.close();}catch(error){errors.add(error);}
 directStores=null;
 if(errors.size===1)throw [...errors][0];
 if(errors.size)throw new AggregateError(errors,'Web Planning browser groups failed');
} catch (error) {
  primaryError = error;
  try {
    await directStores?.close(error);
  } catch (combinedFailure) {
    primaryError = combinedFailure;
  }
  observation.failure('owner', primaryError);
  throw primaryError;
}
finally {
  const clients=groups.flatMap(g=>g.clients);
  let cleanupFailure;
  try {
    await settleWebPlanningBrowser({primary:primaryError,observe:observeStage,steps:[
      ...clients.map(c=>({name:'cdp',run:()=>c.close()})),
      ...groups.map(g=>({name:'requests',run:g.verify})),
      ...(processRecord?[{name:'chrome',run:()=>terminateOwnedProcessTree(processRecord)}]:[]),
      {name:'browser_identity',run:()=>browserUse?.finish()},
      // Final disposal cannot re-enter a diagnostic wrapper that may have failed.
      ...groups.filter(g=>g.runtime).map(g=>({name:'runtime',run:()=>g.runtime.close()})),
      {name:'ownership',run:()=>assert.equal(owned.size,0)},
    ]});
    observation.record('web_planning_browser_cleanup_complete');
  } catch(error){cleanupFailure=error;}
  finally {
    observation.record({web_planning_interception_diagnostics:clients.map(c=>c.interceptions.summary())});
    observation.record({web_planning_browser_observation:observation.summary()});
    observation.assertComplete({primary:primaryError,cleanup:cleanupFailure});
  }
}
console.log(JSON.stringify({
  web_planning_browser_checks:groups.flatMap(g=>g.checks),
  acknowledgement_checks:groups.flatMap(g=>g.acknowledgementChecks),
  actual_agent_read:false,sites_ingress_verified:false,cloudflare_access_hosted_verified:false,
  external_requests:groups.reduce((n,g)=>n+g.external,0),script_exceptions:groups.reduce((n,g)=>n+g.exceptions,0)
}));
function privateViewCleared(s){return s.work===null&&s.saved===null&&s.pending===null&&s.saveTicket===null&&!s.body.includes('Private material')&&!s.body.includes('Saved revision');}
