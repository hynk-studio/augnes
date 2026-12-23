import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { comparison, digest, expectedFits, modelFixture } from './fixtures/agentic-review-model.mjs';
import { click, fill, ready, readText, startBetaBrowser } from './web-planning-beta-browser-fixture.mjs';
import { CDP, downloadBrowserFiles } from './web-planning-cdp.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';

const study='/research/palmer-penguins';
const peerPath='/agentic/methods/scope_review';
const directOrigin='https://models.example.test';
const issuer='https://otari.ai';
const otariOrigin='https://api.otari.ai';
const model='alibaba/qwen3.8-flash';
const sequence=['evidence_reader','website_read_fits','scope_review','peer-review','editor-return'];
const publicSettings='[data-model-connections]';
const reviewFilename=revision=>'palmer-review-v'+revision+'.json';
const publicEntry={PROJECT_ENTRY_MODE:'admitted-private-v1',PUBLIC_SUCCESSION_MODE:'verified-email-home-v1'};

async function wait(check,label) {
  const until=Date.now()+12000;
  while(Date.now()<until) { if(await check())return; await delay(40); }
  throw new Error('Timed out waiting for '+label);
}

// Fulfill only the named test providers, including their requests from workers and the
// OAuth popup. All Augnes and peer responses are still served by their real HTTPS Workers.
async function interceptProviders(page,handler) {
  const debug='http://'+new URL(page.ws.url).host;
  const info=await fetch(debug+'/json/version').then(response=>response.json());
  const browser=await new CDP(info.webSocketDebuggerUrl).open();
  const patterns=[directOrigin,issuer,otariOrigin].map(origin=>({urlPattern:origin+'/*',requestStage:'Request'}));
  const attach={autoAttach:true,waitForDebuggerOnStart:true,flatten:true};
  const errors=[];
  let appReady=false, closed=false;
  const {targetInfo:appTarget}=await page.send('Target.getTargetInfo');
  const appToken={requested:0,paused:0,fulfilled:0};
  const isTokenPost=request=>request.method==='POST' && request.url===issuer+'/api/v1/oauth/apps/token';
  async function fulfill(client,{params,sessionId}) {
    const {request,requestId}=params;
    const token=client===page && isTokenPost(request);
    if(token)appToken.paused++;
    try {
      const r=await handler(new Request(request.url,{method:request.method,headers:request.headers,
        ...(request.postData!==undefined?{body:request.postData}:{})}));
      const responseHeaders=[...r.headers].map(([name,value])=>({name,value}));
      await client.send('Fetch.fulfillRequest',{requestId,responseCode:r.status,responseHeaders,
        body:Buffer.from(await r.arrayBuffer()).toString('base64')},sessionId);
      if(token)appToken.fulfilled++;
    } catch(error) {
      errors.push(error);
      await client.send('Fetch.failRequest',{requestId,errorReason:'Failed'},sessionId).catch(()=>{});
    }
  }
  // Keep requests from the initiating page on its own connection when the OAuth popup closes.
  function onAppRequest(event) {
    if(event.method==='Network.requestWillBeSent' && isTokenPost(event.params.request))appToken.requested++;
    if(event.method==='Fetch.requestPaused')void fulfill(page,event);
  }
  page.handlers.push(onAppRequest);
  async function route(event) {
    if(event.method==='Fetch.requestPaused')return fulfill(browser,event);
    if(event.method!=='Target.attachedToTarget')return;
    const {sessionId:id,targetInfo}=event.params;
    try {
      if(targetInfo.type==='page') {
        if(targetInfo.targetId!==appTarget.targetId)await browser.send('Fetch.enable',{patterns},id);
        await browser.send('Target.setAutoAttach',attach,id);
      }
    } finally {
      await browser.send('Runtime.runIfWaitingForDebugger',{},id);
    }
    if(targetInfo.targetId===appTarget.targetId)appReady=true;
  }
  browser.handlers.push(event=>{route(event).catch(error=>{
    if(!/target.*closed|session.*not found|no.*session/i.test(error.message))errors.push(error);
  });});
  async function close() {
    if(closed)return;
    closed=true;
    try {await page.send('Fetch.disable');}
    finally {
      page.handlers.splice(page.handlers.indexOf(onAppRequest),1);
      await browser.close();
    }
  }
  try {
    await page.send('Fetch.enable',{patterns});
    await browser.send('Target.setAutoAttach',attach);
    await wait(()=>appReady,'initiating page provider fixture ready');
    return {errors,appToken,close};
  } catch(error) {await close();throw error;}
}

function controlledProviders(app) {
  const directKey='fixture-direct-'+randomUUID(), otariKey='otk_v1_us_'+randomUUID();
  const privateValues=[directKey,otariKey];
  const direct=modelFixture({model,authorization:'Bearer '+directKey,privateValues});
  const otari=modelFixture({model,authorization:'Bearer '+otariKey,privateValues});
  const publisher=modelFixture({privateValues});
  const oauth={authorized:0,exchanged:0};
  const failures=[], destinations=[], preflights=new Set();
  let pending;
  const cors={'Access-Control-Allow-Origin':app,'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store','Vary':'Origin'};
  async function fetch(request) {
    try {
      const url=new URL(request.url);
      destinations.push(request.method+' '+url.origin+url.pathname);
      assert(!request.headers.has('cookie'),'provider received browser cookies');
      if(request.method==='OPTIONS') {
        assert.equal(request.headers.get('origin'),app);
        assert(!request.headers.has('authorization'));
        preflights.add(url.origin);
        return new Response(null,{status:204,headers:cors});
      }
      if(url.origin===issuer) {
        assert(!request.headers.has('authorization'),'credential reached OAuth issuer');
        if(url.pathname==='/api/v1/oauth/apps/authorize' && request.method==='GET') {
          const query=url.searchParams;
          assert.equal(query.get('client_id'),app);
          assert.equal(query.get('redirect_uri'),app+'/model-connections/otari/callback');
          assert.equal(query.get('response_type'),'code');
          assert.equal(query.get('code_challenge_method'),'S256');
          assert.match(query.get('code_challenge'),/^[A-Za-z0-9_-]{43}$/);
          assert(query.get('state') && !query.has('code_verifier'));
          const callback=new URL(query.get('redirect_uri'));
          pending={challenge:query.get('code_challenge'),code:'fixture-code-'+randomUUID()};
          callback.search=new URLSearchParams({state:query.get('state'),iss:issuer,code:pending.code});
          oauth.authorized++;
          return new Response('<a id="approve-fixture" href="'+callback.href.replaceAll('&','&amp;')+'">Approve fixture workspace</a>',
            {headers:{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer','Cross-Origin-Opener-Policy':'same-origin','Cache-Control':'no-store'}});
        }
        if(url.pathname==='/api/v1/oauth/apps/token' && request.method==='POST') {
          assert.equal(request.headers.get('origin'),app);
          assert(!request.headers.has('referer'));
          const body=new URLSearchParams(await request.text());
          assert.equal(body.get('grant_type'),'authorization_code');
          assert.equal(body.get('client_id'),app);
          assert.equal(body.get('redirect_uri'),app+'/model-connections/otari/callback');
          assert.equal(body.get('code'),pending.code);
          assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'),pending.challenge);
          pending=null;
          oauth.exchanged++;
          return Response.json({access_token:otariKey,token_type:'Bearer'},{headers:cors});
        }
        if(url.pathname==='/favicon.ico')return new Response(null,{status:404});
      }
      assert.equal(request.method,'POST');
      assert.equal(request.headers.get('origin'),app);
      assert(!request.headers.has('referer'));
      const isDirect=url.href===directOrigin+'/v1/chat/completions';
      assert(isDirect || url.href===otariOrigin+'/api/v1/chat/completions','unexpected provider endpoint');
      const reply=await (isDirect?direct:otari).fetch(request);
      return new Response(reply.body,{status:reply.status,headers:{...Object.fromEntries(reply.headers),...cors}});
    } catch(error) {
      failures.push(error);
      return new Response(null,{status:500,headers:cors});
    }
  }
  return {directKey,otariKey,direct,otari,publisher,oauth,preflights,failures,destinations,fetch};
}

async function openSettings(page) {
  await ready(page,'document.querySelector("#model-connection-fields") && !document.querySelector("#model-connection-fields").disabled && !document.querySelector("#model-connection-fields").hidden','model settings initialized');
  if(!await page.eval('document.querySelector("[data-model-connections]").open'))await click(page,publicSettings+' > summary');
  await ready(page,'document.querySelector("#model-connection-fields")?.checkVisibility() && !document.querySelector("#model-connection-fields").disabled','interactive model settings');
}

async function checkFits(page) {
  await click(page,'#review-check');
  await ready(page,'document.querySelectorAll("#review-fits tbody tr").length===8','eight public measurements');
  const fits=await page.eval('Array.from(document.querySelectorAll("#review-fits tbody tr"),r=>Array.from(r.cells).slice(-2).map(c=>Number(c.textContent.trim().replace("−","-"))))');
  assert.deepEqual(fits,expectedFits);
}

async function clickWithMouse(page,selector) {
  const element='document.querySelector('+JSON.stringify(selector)+')';
  await ready(page,element+'?.checkVisibility() && !'+element+'.disabled','visible control '+selector);
  const {x,y}=await page.eval('(()=>{const el='+element+';el.scrollIntoView({block:"center"});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  for(const type of ['mousePressed','mouseReleased'])await page.send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
}

async function approveFixtureWorkspace(page,app,providers,router) {
  await clickWithMouse(page,'#model-connection-connect-otari');
  const debug='http://'+new URL(page.ws.url).host;
  let popupTarget;
  await wait(async()=>{
    const targets=await fetch(debug+'/json/list').then(response=>response.json());
    popupTarget=targets.find(target=>target.type==='page' && target.url.startsWith(issuer+'/api/v1/oauth/apps/authorize?'));
    return Boolean(popupTarget);
  },'issuer popup');
  const popup=await new CDP(popupTarget.webSocketDebuggerUrl).open();
  const callback={document:null,script:null};
  popup.handlers.push(({method,params})=>{
    if(method==='Network.loadingFailed' && params.type==='Document')callback.document=params.errorText;
    if(method!=='Network.requestWillBeSent' && method!=='Network.responseReceived')return;
    const url=new URL((params.response??params.request).url);
    if(url.origin!==app)return;
    if(url.pathname==='/model-connections/otari/callback')callback.document=params.response?.status??'requested';
    if(url.pathname==='/model-connections/otari.js')callback.script=params.response?.status??'requested';
  });
  try {
    await popup.send('Network.enable');
    // The OAuth callback navigates this target back to the disposable HTTPS Worker.
    await popup.send('Security.setIgnoreCertificateErrors',{ignore:true});
    await clickWithMouse(popup,'#approve-fixture');
    await ready(page,'document.querySelector("#review-route").textContent.includes("'+otariOrigin+'")','Otari credential attached to tab');
  } catch(error) {
    const status=await readText(page,'#model-connection-status'), route=await readText(page,'#review-route');
    const popupLocation=await popup.eval('location.origin + location.pathname').catch(()=>'closed');
    throw new Error(error.message+' '+JSON.stringify({oauth:providers.oauth,appToken:router.appToken,callback,popupLocation,status,route,
      providerErrors:providers.failures.length,routerErrors:router.errors.length}),{cause:error});
  } finally { await popup.close(); }
}

async function reviewedFile(page,directory,revision) {
  const filename=reviewFilename(revision);
  await click(page,'#review-save');
  await ready(page,'document.querySelector("#review-receipt").dataset.state==="saved" && !document.querySelector("#review-save").hasAttribute("aria-busy") && document.querySelector("#review-download").checkVisibility()','received local review');
  assert(await page.eval('document.querySelector("#review-save").disabled'));
  await mkdir(directory);
  await downloadBrowserFiles(page,directory,[filename],wait,()=>click(page,'#review-download'),'saved comparison file');
  return JSON.parse(await readFile(path.join(directory,filename),'utf8'));
}

async function review(page,peer,expectedProvider) {
  const start=performance.now();
  await click(page,'#review-ask');
  await ready(page,'document.querySelector("#review-consent").open || !document.querySelector("#review-ask").disabled','external approval or review outcome');
  const activity=await readText(page,'#review-status');
  assert(await page.eval('document.querySelector("#review-consent").open'),activity);
  assert((await readText(page,'#review-consent')).includes(peer));
  await click(page,'#review-allow-run');
  await ready(page,'!document.querySelector("#review-ask").disabled','review completed');
  assert.deepEqual(expectedProvider.failures,[]);
  assert.match(await readText(page,'#review-status'),/External review verified against all eight fits/);
  assert.deepEqual(expectedProvider.calls,sequence);
  return {...expectedProvider.metrics(),elapsedMs:Math.round(performance.now()-start)};
}

test('ordinary model settings route the same grounded review through direct and US Otari connections', {timeout:120000}, async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'augnes-model-journey-'));
  const cleanup=[()=>rm(root,{recursive:true,force:true})];
  t.after(async()=>{
    const errors=[];
    for(const close of cleanup.reverse())try { await close(); } catch(error) { errors.push(error); }
    if(errors.length)throw new AggregateError(errors,'model journey cleanup failed');
  });
  const [appPort,peerPort]=await Promise.all([availablePort(),availablePort()]);
  const app='https://127.0.0.1:'+appPort, peer='https://127.0.0.1:'+peerPort;
  const providers=controlledProviders(app);
  await buildCloudflarePlanning(path.join(root,'bundle'),{recipient:true});
  const code=await readFile(path.join(root,'bundle','worker.js'),'utf8');
  const owner=await startLocal({root:path.join(root,'app'),port:appPort,code,initialize:false,bindings:{
    ...publicEntry,APP_ORIGIN:app,PUBLIC_RECIPIENT_ORIGIN:app,
    AGENTIC_REVIEW_PEER_URL:peer+peerPath,AGENTIC_REVIEW_MODEL:'fixture-model',
    AGENTIC_REVIEW_TOTAL_CALLS:'30',AGENTIC_REVIEW_VISITOR_CALLS:'30',
  }});
  cleanup.push(()=>owner.close());
  await owner.setOptions({https:true,d1Databases:{DB:'web-planning-local-only',AGENTIC_REVIEW_BUDGET:'publisher-budget'},
    serviceBindings:{AGENTIC_REVIEW_INFERENCE:providers.publisher.fetch}});
  const budget=await owner.mf.getD1Database('AGENTIC_REVIEW_BUDGET');
  const schema=await readFile(new URL('../apps/web_planning/agentic-review-budget/0001_reservations.sql',import.meta.url),'utf8');
  for(const statement of schema.split(';').filter(part=>part.trim()))await budget.prepare(statement).run();
  // A model name without a gateway and budget must never advertise a site-funded call.
  const method=await startLocal({root:path.join(root,'peer'),port:peerPort,code,initialize:false,bindings:{
    ...publicEntry,APP_ORIGIN:peer,PUBLIC_RECIPIENT_ORIGIN:peer,AGENTIC_REVIEW_MODEL:'unfunded-fixture',
  }});
  cleanup.push(()=>method.close());
  await method.setOptions({https:true});
  const browser=await startBetaBrowser(root,app,null);
  cleanup.push(()=>browser.close());
  const page=await browser.publicPage(), requests=[],headers=new Map();
  const router=await interceptProviders(page,providers.fetch);
  cleanup.push(()=>router.close());
  page.handlers.push(({method,params})=>{
    if(method==='Network.requestWillBeSent')requests.push({url:params.request.url,id:params.requestId,method:params.request.method});
    if(method==='Network.requestWillBeSentExtraInfo')headers.set(params.requestId,new Headers(params.headers));
  });
  await page.send('Page.navigate',{url:app+'/settings/models'});
  await openSettings(page);
  assert.match(await readText(page,'#model-connection-site'),/fixture-model/);
  assert.match(await readText(page,'#model-connection-site'),/Augnes pays/);
  assert(await page.eval('!document.querySelector("#model-connection-apply").checkVisibility()'));
  await fill(page,{'#model-connection-kind':'direct','#model-connection-url':directOrigin+'/v1','#model-connection-model':model});
  await click(page,'#model-connection-apply');
  assert((await readText(page,'#model-connection-current')).includes(directOrigin));
  assert(await page.eval('document.querySelector("#model-connection-apply").disabled'));
  await click(page,'a[href="/research/palmer-penguins#model-connections"]');
  await ready(page,'location.pathname==="/research/palmer-penguins" && document.readyState==="complete"','Palmer settings destination');
  await openSettings(page);
  assert.equal(await page.eval('document.querySelector("#model-connection-url").value'),directOrigin+'/v1');
  assert.equal(await page.eval('document.querySelector("#model-connection-key").value'),'');
  await checkFits(page);
  assert(await page.eval('document.querySelector("#review-ask").disabled'),'a preference must not fall back to the site model');
  assert.match(await readText(page,'#review-route'),/Reconnect/);
  await fill(page,{'#model-connection-key':providers.directKey});
  await click(page,'#model-connection-apply');
  assert((await readText(page,'#review-route')).includes(directOrigin));
  assert.match(await readText(page,'#review-route'),/your API account/);
  await fill(page,{'#model-connection-kind':'site'});
  assert(await page.eval('document.querySelector("#review-ask").disabled'),'do not run with a different pending payer');
  await click(page,'#model-connection-revert');
  assert(await page.eval('!document.querySelector("#review-ask").disabled'));
  assert((await readText(page,'#review-route')).includes(directOrigin));
  await fill(page,{'#model-connection-key':'invalid replacement'});
  await click(page,'#model-connection-apply');
  assert.equal(await page.eval('document.querySelector("#model-connection-key").value'),'');
  assert(await page.eval('document.querySelector("#review-ask").disabled'),'a rejected replacement must not select the previous key');
  await click(page,'#model-connection-revert');
  assert(await page.eval('!document.querySelector("#review-ask").disabled'));
  assert.equal(providers.direct.calls.length+providers.otari.calls.length+providers.publisher.calls.length,0);
  let directMetrics;
  try { directMetrics=await review(page,peer,providers.direct); }
  catch(error) {
    assert.deepEqual(providers.failures,[]);
    assert.deepEqual(providers.direct.failures,[]);
    throw new Error(error.message+' / provider requests '+JSON.stringify(providers.destinations),{cause:error});
  }
  const directFile=await reviewedFile(page,path.join(root,'direct'),1);
  assert.equal(directFile.format,'augnes_evidence_review.v2');
  assert.deepEqual(directFile.inference,{kind:'direct',model,origin:directOrigin});

  await openSettings(page);
  await fill(page,{'#model-connection-kind':'otari','#model-connection-region':'us','#model-connection-model':model});
  await approveFixtureWorkspace(page,app,providers,router);
  assert.deepEqual(providers.oauth,{authorized:1,exchanged:1});
  assert((await readText(page,'#review-route')).includes(model));
  assert.match(await readText(page,'#review-route'),/your Otari workspace/);
  const otariMetrics=await review(page,peer,providers.otari);
  const otariFile=await reviewedFile(page,path.join(root,'otari'),2);
  assert.deepEqual(otariFile.inference,{kind:'otari',model,origin:otariOrigin});
  const {inference:directRoute,...directReview}=directFile;
  const {inference:otariRoute,...otariReview}=otariFile;
  assert.deepEqual(directReview,otariReview);
  assert.equal(directReview.source.sha256,digest);
  assert.deepEqual(directReview.evidence.map(row=>[row.n,row.slope]),expectedFits);
  assert.deepEqual(directReview.claims.map(row=>({id:row.id,assessment:row.disposition,evidence:row.evidence_ids})),comparison.claims);
  await click(page,'#review-file > summary');
  const doc=await page.send('DOM.getDocument');
  const picker=await page.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#review-file-input'});
  await page.send('DOM.setFileInputFiles',{nodeId:picker.nodeId,files:[path.join(root,'direct',reviewFilename(1))]});
  await ready(page,'document.querySelector("#review-file-reviewer").textContent.includes("'+directOrigin+'")','reopened direct provider evidence');
  assert((await page.eval('document.querySelector("#review-saved-source").textContent')).includes(otariOrigin));
  for(const value of [providers.directKey,providers.otariKey]) {
    assert(!JSON.stringify([directFile,otariFile]).includes(value));
    assert(!await page.eval('JSON.stringify([localStorage,sessionStorage]).includes('+JSON.stringify(value)+')'));
  }

  providers.otari.failOnce(401);
  await click(page,'#review-ask');
  await ready(page,'document.querySelector("#review-local").checkVisibility()','selected provider failure');
  assert.match(await readText(page,'#review-status'),/401|authentication|credential/i);
  assert.equal(providers.otari.calls.length,sequence.length+1);
  assert.equal(providers.direct.calls.length,sequence.length);
  assert.equal(providers.publisher.calls.length,0);
  assert.equal(await budget.prepare('SELECT count(*) AS n FROM agentic_review_reservations').first('n'),0);
  await openSettings(page);
  await click(page,'#model-connection-disconnect');
  await checkFits(page);
  assert((await readText(page,'#review-route')).includes('fixture-model'));
  assert.equal(providers.publisher.calls.length,0);
  await review(page,peer,providers.publisher);
  assert.equal(providers.direct.calls.length,sequence.length);
  assert.equal(providers.otari.calls.length,sequence.length+1);
  assert.deepEqual(providers.failures,[]);
  assert.deepEqual(router.errors,[]);
  assert.deepEqual(router.appToken,{requested:1,paused:1,fulfilled:1});
  assert(providers.preflights.has(directOrigin) && providers.preflights.has(otariOrigin));
  const peers=requests.filter(entry=>new URL(entry.url).origin===peer);
  const publisherRequests=requests.filter(entry=>entry.url===app+'/agentic/inference/v1/chat/completions');
  assert.equal(peers.length,9);
  assert.equal(publisherRequests.length,sequence.length);
  await wait(()=>[...peers,...publisherRequests].every(entry=>headers.has(entry.id)),'peer and publisher wire headers');
  for(const entry of [...peers,...publisherRequests]) {
    assert(!headers.get(entry.id).has('authorization'),'personal credential sent to Augnes or peer');
    assert(!headers.get(entry.id).has('cookie'),'browser cookies sent with agent call');
  }
  // Release auto-attach before opening the unfunded study in another tab.
  await router.close();
  const local=await browser.publicPage();
  await local.send('Page.navigate',{url:peer+'/settings/models'});
  await openSettings(local);
  assert.doesNotMatch(await readText(local,'#model-connection-site'),/Augnes pays|unfunded-fixture/);
  assert.match(await readText(local,'#model-connection-site'),/unavailable/i);
  assert(await local.eval('!document.querySelector("#model-connection-apply").checkVisibility()'));
  await click(local,'a[href="/research/palmer-penguins#model-connections"]');
  await ready(local,'location.pathname==="/research/palmer-penguins"','unfunded study');
  await ready(local,'document.querySelector("#model-connections")?.open','direct link opens the connection panel');
  await openSettings(local);
  assert.match(await readText(local,'#review-route'),/No site default/);
  await click(local,publicSettings+' > summary');
  await checkFits(local);
  assert(!await local.eval('document.querySelector("#model-connections").open'));
  assert(await local.eval('document.querySelector("#review-ask").disabled && !document.querySelector("#review-save").disabled'));

  const visitor=controlledProviders(peer);
  let scenario='no read';
  const personal=await interceptProviders(local,async request=>{
    const response=await visitor.fetch(request);
    if(request.method!=='POST' || !response.ok || scenario==='complete')return response;
    if(scenario==='missing citation' && visitor.otari.calls.at(-1)!=='editor-return')return response;
    // An answer that looks right is insufficient without the read and every citation.
    const result=structuredClone(comparison);
    if(scenario==='missing citation')result.claims[1].evidence.pop();
    const event={choices:[{index:0,delta:{content:JSON.stringify(result)},finish_reason:'stop'}]};
    return new Response('data: '+JSON.stringify(event)+'\n\ndata: [DONE]\n\n',{headers:response.headers});
  });
  cleanup.push(()=>personal.close());
  const previous=await local.eval('performance.timeOrigin');
  await local.send('Page.navigate',{url:peer+study});
  await ready(local,`performance.timeOrigin!==${previous} && document.querySelector('#review-check')?.checkVisibility() &&
    document.querySelector('#model-connection-fields')?.disabled === false`,'fresh browser review');
  assert(await local.eval(`!document.querySelector('#model-connections').open &&
    !document.querySelector('[data-agent-check="key"]').checkVisibility() &&
    document.querySelector('#review-check.primary[aria-describedby="review-cost"]')?.checkVisibility() &&
    document.querySelector('#review-cost').checkVisibility() &&
    document.querySelector('#review-ask').checkVisibility() && document.querySelector('#review-ask').disabled`));
  assert.deepEqual(visitor.destinations,[]);
  await openSettings(local);
  assert.equal(await local.eval('document.querySelector("#model-connection-kind").value'),'otari');
  await fill(local,{'#model-connection-key':visitor.otariKey,'#model-connection-kind':'direct'});
  assert.equal(await local.eval('document.querySelector("#model-connection-key").value'),'');
  async function connectVisitor() {
    await fill(local,{'#model-connection-kind':'otari','#model-connection-key':visitor.otariKey});
    await fill(local,{'#model-connection-kind':'otari'});
    await click(local,'[data-agent-check="key-save"]');
    await ready(local,'!document.querySelector("#review-ask").disabled','explicit personal start');
  }
  await connectVisitor();
  // Disconnect in the same task, before the first CSV response can arrive.
  await local.eval('document.querySelector("#review-ask").click(); document.querySelector("#model-connection-disconnect").click()');
  await ready(local,'document.querySelector("#review-status").textContent.includes("No agent request was sent")','connection change cancels review');
  assert.deepEqual(visitor.destinations,[]);
  assert(await local.eval('!document.querySelector("#review-save").disabled'));
  await connectVisitor();
  for(const failure of ['no read','missing citation']) {
    scenario=failure;
    const before=visitor.otari.calls.length;
    await click(local,'#review-ask');
    await ready(local,'!document.querySelector("#review-ask").disabled && document.querySelector("#review-local").checkVisibility()',failure);
    assert.deepEqual(visitor.otari.calls.slice(before),failure==='no read'?['evidence_reader']:['evidence_reader','website_read_fits','editor-return']);
    assert(await local.eval('document.querySelector("#review-save").disabled'));
    await click(local,'#review-local');
    assert(await local.eval('!document.querySelector("#review-save").disabled'));
  }
  scenario='complete';
  await click(local,'#review-ask');
  await ready(local,'document.querySelector("#review-status").textContent.includes("Personal model review verified against all eight fits")','verified personal review');
  assert.deepEqual(visitor.otari.calls.slice(-3),['evidence_reader','website_read_fits','editor-return']);
  assert.deepEqual([...personal.errors,...visitor.failures,...visitor.otari.failures],[]);
  console.log(JSON.stringify({browser:browser.version,model,fixture:true,pinnedEvidence:digest,rows:8,
    direct:directMetrics,otari:otariMetrics,oauth:providers.oauth,appToken:router.appToken,peerRequests:peers.length,
    afterProviderFailure:{selectedCalls:1,automaticFallbackCalls:0},publisherCallsAfterDisconnect:publisherRequests.length}));
});

// Optional measurement for a locally installed inference server and genuine Otari process.
// The caller supplies short-lived credentials and the two private loopback URLs.
if(process.env.PALMER_LOCAL_DIRECT_BASE) test('measure paired self-hosted Palmer reviews in Chromium',{timeout:330000},async t=>{
  const localModel=process.env.PALMER_LOCAL_MODEL;
  const variants=['direct','otari'].map(kind=>{
    const key='PALMER_LOCAL_'+kind.toUpperCase()+'_';
    const base=new URL(process.env[key+'BASE']), token=process.env[key+'TOKEN'];
    assert.equal(base.hostname,'127.0.0.1');
    assert(['http:','https:'].includes(base.protocol) && !base.username && !base.password && !base.search && !base.hash);
    assert(token && localModel,'loopback services must be explicitly provisioned');
    return {kind,base,token};
  });
  const root=await mkdtemp(path.join(tmpdir(),'augnes-local-paired-review-'));
  const appPort=19184, app='https://127.0.0.1:'+appPort;
  const peerPort=await availablePort(), peer='https://127.0.0.1:'+peerPort;
  let owner, method, browser;
  try {
    await buildCloudflarePlanning(path.join(root,'bundle'),{recipient:true});
    const code=await readFile(path.join(root,'bundle','worker.js'),'utf8');
    owner=await startLocal({root:path.join(root,'app'),port:appPort,code,initialize:false,bindings:{
      ...publicEntry,APP_ORIGIN:app,PUBLIC_RECIPIENT_ORIGIN:app,AGENTIC_REVIEW_PEER_URL:peer+peerPath,
      MODEL_CONNECTION_ORIGINS:variants.map(v=>v.base.origin).join(' '),
    }});
    await owner.setOptions({https:true});
    method=await startLocal({root:path.join(root,'peer'),port:peerPort,code,initialize:false,bindings:{
      ...publicEntry,APP_ORIGIN:peer,PUBLIC_RECIPIENT_ORIGIN:peer,
    }});
    await method.setOptions({https:true});
    browser=await startBetaBrowser(root,app,null);
    const page=await browser.publicPage(), metrics=[];
    await page.send('Page.navigate',{url:app+study});
    await checkFits(page);
    for(const variant of variants) {
      await openSettings(page);
      await fill(page,{'#model-connection-kind':variant.kind});
      if(variant.kind==='otari')await fill(page,{'#model-connection-region':'custom'});
      await fill(page,{'#model-connection-url':variant.base.href,'#model-connection-model':localModel,'#model-connection-key':variant.token});
      await click(page,'#model-connection-apply');
      assert((await readText(page,'#review-route')).includes(variant.base.origin));
      const requests=new Map(), unexpected=[];
      function observe({method,params}) {
        if(method==='Network.requestWillBeSent' && params.request.method==='POST') {
          if(params.request.url!==variant.base.href+'/chat/completions') { unexpected.push(new URL(params.request.url).pathname); return; }
          const body=JSON.parse(params.request.postData);
          requests.set(params.requestId,{bytes:Buffer.byteLength(params.request.postData),responseBytes:0,status:0,
            tools:(body.tools??[]).map(tool=>tool.function.name)});
        }
        if(method==='Network.responseReceived' && requests.has(params.requestId))requests.get(params.requestId).status=params.response.status;
        if(method==='Network.dataReceived' && requests.has(params.requestId))requests.get(params.requestId).responseBytes+=params.dataLength;
      }
      page.handlers.push(observe);
      try {
        const start=performance.now(), end=start+133000;
        let approved=false;
        await click(page,'#review-ask');
        while(performance.now()<end) {
          const state=await page.eval('({consent:document.querySelector("#review-consent").open,complete:!document.querySelector("#review-ask").disabled})');
          if(state.consent) { await click(page,'#review-allow-run'); approved=true; }
          if(state.complete)break;
          await delay(75);
        }
        assert(performance.now()<end,'browser did not settle the bounded model run');
        const elapsedMs=Math.round(performance.now()-start);
        const status=await readText(page,'#review-status');
        const grounded=/External review verified against all eight fits/.test(status);
        if(grounded) {
          const exported=await reviewedFile(page,path.join(root,variant.kind),1+metrics.filter(row=>row.grounded).length);
          assert.deepEqual(exported.inference,{kind:variant.kind,model:localModel,origin:variant.base.origin});
          assert.equal(exported.source.sha256,digest);
          assert.deepEqual(exported.evidence.map(r=>[r.n,r.slope]),expectedFits);
          assert.deepEqual(exported.claims.map(claim=>({id:claim.id,assessment:claim.disposition,evidence:claim.evidence_ids})),comparison.claims);
        } else {
          assert(await page.eval('document.querySelector("#review-local").checkVisibility() && document.querySelector("#review-save").disabled'));
        }
        assert.deepEqual(unexpected,[],'the browser must use only the selected model route');
        const steps=await page.eval('Array.from(document.querySelectorAll("#review-events li"),el=>el.textContent).filter(text=>text.includes(" requested "))');
        const calls=[...requests.values()];
        assert.deepEqual(calls[0]?.tools,['evidence_reader'],'the first editor turn can request only the evidence reader');
        const result={kind:variant.kind,model:localModel,grounded,elapsedMs,requests:calls.length,
          responseStatuses:calls.map(call=>call.status),requestBytes:calls.reduce((sum,call)=>sum+call.bytes,0),
          responseBytes:calls.map(call=>call.responseBytes),toolsByCall:calls.map(call=>call.tools),peerApproved:approved,steps,status};
        metrics.push(result);
        console.log(JSON.stringify({localBrowserRun:result}));
      } finally { page.handlers.splice(page.handlers.indexOf(observe),1); }
    }
    assert.equal(metrics.length,2);
    if(localModel==='palmer-fixture')assert(metrics.every(row=>row.grounded),'scripted upstream must support both grounded reviews through actual Otari');
  } finally {
    try { await browser?.close(); } finally {
      try { await method?.close(); } finally {
        try { await owner?.close(); } finally { await rm(root,{recursive:true,force:true}); }
      }
    }
  }
});
