import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const source = file => readFile(new URL('../apps/web_planning/src/model-connection-'+file+'.js.txt',import.meta.url),'utf8');
const [sessionSource,otariSource] = await Promise.all([source('session'),source('otari')]);
const moduleURL = js => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
const otariModule = moduleURL(otariSource);
const customModule = moduleURL("export const isCustomModelOrigin = origin => origin === 'https://custom.example.test'; export const fetchCustomModel = (...args) => globalThis.fixtureCustom(...args);");
const compiled = sessionSource.replace("'./otari.js'",JSON.stringify(otariModule)).replace("'./custom.js'",JSON.stringify(customModule));
let count = 0;
const loadSession = () => import(moduleURL(compiled + '\n// Document '+(++count)));
const token = () => randomBytes(32).toString('hex');
const origin = 'https://app.example.test', approved = 'https://models.example.test';
const us = 'https://api.otari.ai', eu = 'https://eu.api.otari.ai';

function fixture() {
  const fields = new Map();
  globalThis.location = new URL('/research/palmer-penguins',origin);
  globalThis.window = new EventTarget();
  window.self = window.top = window;
  globalThis.history = {state:null,replaceState(value){this.state=value;}};
  globalThis.sessionStorage = {
    getItem:key=>fields.get(key)??null, setItem:(key,value)=>fields.set(key,value), removeItem:key=>fields.delete(key),
  };
  globalThis.document = {querySelector:s=>s==='meta[name="augnes-model-origins"]'
    ? {content:[approved,us,eu,'https://api.openai.com','https://api.openai.com.example.test','https://gateway.corp.internal','http://127.0.0.1:9811'].join(' ')} : null};
  globalThis.isSecureContext = true;
  globalThis.fetch = () => {throw new Error('unexpected fixture network');};
  globalThis.fixtureCustom = () => {throw new Error('unexpected custom model request');};
  return fields;
}

test('personal routing, bounded authority and nonsecret reload', async () => {
  const fields = fixture(), api = await loadSession();
  assert.equal(api.current(),null);
  let notifications = 0;
  const remove = api.subscribe(() => {notifications++;});
  const key = token(), model = '@cf/demo/model:1';
  const direct = () => ({baseURL:approved+'/v1/',model,credential:key});
  assert.equal(api.validateDirectBase('https://gateway.corp.internal/v1'),'https://gateway.corp.internal/v1');
  assert.throws(()=>api.validateDirectBase('http://127.0.0.1:9811/v1'));
  globalThis.location = new URL('http://127.0.0.1:9812');
  assert.equal(api.validateDirectBase('http://127.0.0.1:9811/v1'),'http://127.0.0.1:9811/v1');
  assert.throws(()=>api.validateDirectBase('http://127.0.0.1:9813/v1'));
  globalThis.location = new URL(origin);
  for (const baseURL of [origin+'/v1','https://otari.ai/api/v1',approved+'/v1?',approved+'/v1#',
    'https://name:secret@models.example.test/v1','https://127.0.0.1:1313/v1','https://company.internal/api/v1',
    approved+'/../v1',approved+'/%2e%2e/v1']) {
    assert.throws(()=>api.selectDirect({...direct(),baseURL}));
  }
  for (const invalid of [{model:key},{model:key.slice(0,16)},{model:'vendor/../model'},{credential:''},{credential:key+'\r\nvalue'}])
    assert.throws(()=>api.selectDirect({...direct(),...invalid}));
  assert.equal(api.current(),null);
  const selected = api.selectDirect(direct());
  assert.deepEqual(api.profile(),{kind:'direct',model,origin:approved,baseURL:approved+'/v1'});
  assert.equal(notifications,2);
  const calls = [];
  globalThis.fetch = async (url,options) => {
    calls.push({url,options});return new Response('data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
  };
  const body = {model:'site-default',messages:[{role:'user',content:'Only the reviewed comparison.'}],stream:true};
  const response = await selected.complete(body);
  assert.equal(await response.text(),'data: [DONE]\n\n');
  assert.equal(calls[0].url,approved+'/v1/chat/completions');
  const request = calls[0].options;
  assert.equal(request.method,'POST');assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');
  assert.equal(request.cache,'no-store');assert.equal(request.mode,'cors');assert.equal(request.referrerPolicy,'no-referrer');
  assert.equal(new Headers(request.headers).get('authorization'),'Bearer '+key);
  assert.deepEqual(JSON.parse(request.body),{...body,model});
  assert(!JSON.stringify([...fields]).includes(key));assert(!JSON.stringify(api.current()).includes(key));
  assert.throws(()=>api.selectDirect({...direct(),baseURL:'https://custom.example.test/v1'}),/different active connection/);
  globalThis.fetch = async () => new Response(key,{status:401});
  await assert.rejects(selected.complete(body),error => error.message.includes('401')&&!error.message.includes(key));
  const pending = new Promise(resolve => {
    globalThis.fetch = (_,options) => new Promise((ok,no) => {
      options.signal.addEventListener('abort',()=>no(new Error(key)));resolve();
    });
  });
  const inFlight = selected.complete(body);
  await pending;
  api.disconnect();
  await assert.rejects(inFlight,/cancelled/);
  await assert.rejects(selected.complete(body),/Reconnect/);
  assert.equal(fields.size,0);
  const selfHostedKey = 'tk-'+token(), baseURL='https://custom.example.test/teams/private-tenant/gateway/v1';
  const hosted = api.selectOtari({region:'custom',baseURL,model:'qwen3',credential:selfHostedKey});
  assert.equal(hosted.kind,'otari');
  let customCalls = 0;
  globalThis.fixtureCustom = async (target,opts) => {
    assert.equal(target,baseURL+'/chat/completions');assert.equal(opts.headers.Authorization,'Bearer '+selfHostedKey);
    customCalls++;return new Response('{}');
  };
  await hosted.complete(body);
  assert.equal(customCalls,1);
  assert(!JSON.stringify([...fields]).includes('private-tenant'));assert(!JSON.stringify([...fields]).includes(selfHostedKey));
  window.dispatchEvent(new Event('pagehide'));
  await assert.rejects(hosted.complete(body),/Reconnect/);
  const reopened = await loadSession();
  assert.deepEqual(reopened.current(),{kind:'unavailable',model:'qwen3',origin:'https://custom.example.test'});
  assert.equal(reopened.profile().baseURL,'');
  const pref = reopened.rememberProfile({kind:'direct',baseURL:approved+'/api/v1',model:'test'});
  assert.equal(pref.kind,'unavailable');
  assert.equal((await loadSession()).profile().baseURL,approved+'/api/v1');
  const euKey = 'otk_v1_eu_'+token();
  assert.throws(()=>reopened.selectOtari({region:'us',model:'test',credential:euKey}),/another region/);
  assert.throws(()=>reopened.selectOtari({region:'eu',baseURL:us+'/api/v1',model:'test',credential:euKey}));
  assert.throws(()=>reopened.selectOtari({region:'custom',baseURL:eu+'/api/v1',model:'test',credential:euKey}));
  const regional = reopened.selectOtari({region:'eu',model:'test',credential:euKey});
  assert.equal(regional.origin,eu);
  assert.equal((await loadSession()).current().kind,'unavailable');
  remove();
});

test('only the official OpenAI direct endpoint receives the current completion-token parameter',async () => {
  fixture();
  const api = await loadSession(), sent = [];
  globalThis.fetch = async (endpoint,options) => {
    sent.push({endpoint,payload:JSON.parse(options.body)});
    return Response.json({choices:[]});
  };
  const body = {messages:[{role:'user',content:'Check the cited measurements.'}],stream:true,max_tokens:1024};
  const direct = api.selectDirect({baseURL:'https://api.openai.com/v1',model:'o3-mini',credential:token()});
  await direct.complete(body);
  assert.deepEqual(sent,[{endpoint:'https://api.openai.com/v1/chat/completions',
    payload:{messages:body.messages,stream:true,model:'o3-mini',max_completion_tokens:1024}}]);
  await assert.rejects(direct.complete({...body,max_completion_tokens:2048}),/one output token limit/);
  assert.equal(sent.length,1);
  const other = api.selectDirect({baseURL:'https://api.openai.com.example.test/v1',model:'alternate',credential:token()});
  const otari = () => api.selectOtari({region:'eu',model:'alternate',credential:'otk_v1_eu_'+token()});
  await other.complete(body);await otari().complete(body);
  assert.deepEqual(sent.slice(1).map(r=>r.payload),[{...body,model:'alternate'},{...body,model:'alternate'}]);
});

test('personal routing never silently becomes publisher-funded after storage denial or a full preference store',async () => {
  fixture();
  const options = {baseURL:approved+'/v1',model:'test',credential:token()};
  let api = await loadSession();
  sessionStorage.setItem = () => {throw new Error('quota');};
  assert.equal(api.selectDirect(options).kind,'direct');
  assert(!JSON.stringify(history.state).includes(options.credential));
  api = await loadSession();
  assert.equal(api.current().kind,'unavailable');
  assert.throws(()=>api.rememberProfile({kind:'direct',baseURL:options.baseURL,model:'test'}),/could not remember/);
  sessionStorage.getItem = () => {throw new Error('storage blocked');};
  api = await loadSession();
  assert.equal(api.current().kind,'unavailable');
  assert.equal(api.disconnect(),null);
});

function fakePopup() {
  let started;
  const authorization = new Promise(resolve=>{started=resolve;});
  const popup = {closed:false,close(){this.closed=true;},location:{replace:url=>started(new URL(url))}};
  window.open = () => popup;
  return {popup,authorization};
}
function deliver(popup,state,extra={}) {
  const message = new Event('message');
  Object.assign(message,{origin,source:popup,data:{type:'augnes.model-connections.otari-callback.v1',
    issuer:'https://otari.ai',state,code:'one-time-code',denied:false}},extra);
  window.dispatchEvent(message);
}

test('hosted Otari popup PKCE, issuer, source, region, cancellation and one-time exchange',async () => {
  const fields = fixture(), api = await loadSession();
  let calls=0;
  const key='otk_v1_eu_'+token();
  const {popup,authorization} = fakePopup();
  const promise = api.connectOtari({region:'eu'});
  const url = await authorization, params = url.searchParams;
  assert.equal(url.origin+url.pathname,'https://otari.ai/api/v1/oauth/apps/authorize');
  assert.equal(params.get('client_id'),origin);assert.equal(params.get('redirect_uri'),origin+'/model-connections/otari/callback');
  assert.equal(params.get('code_challenge_method'),'S256');assert.equal(params.get('response_type'),'code');
  assert.equal(params.get('limit'),'5');assert.equal(params.get('expiration'),'30-days');assert(!url.href.includes(key));
  const state = params.get('state');
  globalThis.fetch = async (endpoint,options) => {
    calls++;
    assert.equal(endpoint,'https://otari.ai/api/v1/oauth/apps/token');
    assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.body.get('grant_type'),'authorization_code');
    assert.equal(options.body.get('code'),'one-time-code');
    assert.equal(options.body.get('client_id'),origin);assert.equal(options.body.get('redirect_uri'),params.get('redirect_uri'));
    const verifier = options.body.get('code_verifier');
    assert.equal(createHash('sha256').update(verifier).digest('base64url'),params.get('code_challenge'));
    assert(!url.href.includes(verifier));assert(!JSON.stringify([...fields]).includes(verifier));
    return Response.json({access_token:key});
  };
  deliver({},state);deliver(popup,state,{origin:'https://other.example.test'});
  await Promise.resolve();assert.equal(calls,0);
  deliver(popup,state);deliver(popup,state);
  const connected = await promise;
  assert.equal(connected.kind,'otari');assert.equal(connected.origin,eu);assert.equal(calls,1);assert(popup.closed);
  assert(!JSON.stringify([...fields]).includes(key));assert(!JSON.stringify([...fields]).includes(state));
  for(const invalid of ['state','issuer','denied','region','cancel']){
    const next = fakePopup(), previous = api.current();
    const attempt = api.connectOtari({region:invalid==='region'?'us':'eu'});
    const nextState = (await next.authorization).searchParams.get('state');
    assert.notEqual(nextState,state);
    globalThis.fetch = async()=>{calls++;return Response.json({access_token:key});};
    if(invalid==='cancel'){api.cancelOtari();deliver(next.popup,nextState);}
    else deliver(next.popup,nextState,{data:{type:'augnes.model-connections.otari-callback.v1',issuer:invalid==='issuer'?'https://other.example.test':'https://otari.ai',
      state:invalid==='state'?state:nextState,denied:invalid==='denied',code:'new-code'}});
    await assert.rejects(attempt);
    assert.equal(api.current(),previous);assert(next.popup.closed);
  }
  assert.equal(calls,2);
  await assert.rejects(api.connectOtari({region:'custom',baseURL:approved+'/v1'}),/scoped key/);
  const late = fakePopup(), pending = api.connectOtari({region:'eu'});
  const lateState = (await late.authorization).searchParams.get('state');
  api.disconnect();deliver(late.popup,lateState);
  await assert.rejects(pending,/cancelled/);assert.equal(api.current(),null);assert.equal(calls,2);

  // Simulate a provider reply that races a deliberate change of selection.
  // Even if the transport delivers a response after abort, the old login loses.
  const race = fakePopup();
  let release;
  const exchangeStarted = new Promise(resolve => {
    globalThis.fetch = () => new Promise(send => {release=send;resolve();});
  });
  const obsolete = api.connectOtari({region:'eu'});
  deliver(race.popup,(await race.authorization).searchParams.get('state'));
  await exchangeStarted;
  const replacement = api.selectDirect({baseURL:approved+'/v1',model:'changed',credential:token()});
  release(Response.json({access_token:key}));
  await assert.rejects(obsolete,/cancelled/);assert.equal(api.current(),replacement);
});

test('callback removes the redirect query and sends only OAuth fields to its exact opener origin',async () => {
  fixture();
  const delivered = [], scrubbed = [];
  globalThis.location = new URL('/model-connections/otari/callback?code=once&state=one&iss=https%3A%2F%2Fotari.ai&irrelevant=omit',origin);
  globalThis.history = {replaceState(_,__,url){scrubbed.push(url);globalThis.location=new URL(url,origin);}};
  window.opener = {postMessage(value,target){delivered.push({value,target});}};
  await import(moduleURL(otariSource+'\n// Callback document'));
  assert.deepEqual(scrubbed,['/model-connections/otari/callback']);
  assert.deepEqual(delivered,[{value:{type:'augnes.model-connections.otari-callback.v1',issuer:'https://otari.ai',state:'one',code:'once',denied:false},target:origin}]);
});

test('a detached OAuth popup relays only its one-time code from the same origin to its state channel',async () => {
  fixture();
  const channels = new Map(), sent = [], previous = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = class {
    constructor(name) {this.name=name;if(!channels.has(name))channels.set(name,new Set());channels.get(name).add(this);}
    postMessage(data) {
      sent.push({channel:this.name,data:structuredClone(data)});
      for(const other of channels.get(this.name))if(other!==this)queueMicrotask(()=>other.onmessage?.({data,origin}));
    }
    close(){channels.get(this.name).delete(this);}
  };
  const key='otk_v1_us_'+token(), exchangeCode='detached-one-time-code';
  try {
    const api = await loadSession(), {popup,authorization} = fakePopup();
    const pending = api.connectOtari({region:'us'});
    const params = (await authorization).searchParams, state = params.get('state');
    popup.closed = true; // A COOP-severed proxy reports closed while sign-in continues.
    const listening = [...channels.get('augnes.model-connections.otari.v1.'+state)][0];
    const fields = {type:'augnes.model-connections.otari-callback.v1',state,issuer:'https://otari.ai',code:exchangeCode,denied:false};
    listening.onmessage({origin:'https://other.example.test',data:fields});
    await new Promise(resolve=>setTimeout(resolve,525));
    let calls=0;
    globalThis.fetch = async (endpoint,options) => {
      calls++;assert.equal(endpoint,'https://otari.ai/api/v1/oauth/apps/token');assert.equal(options.body.get('code'),exchangeCode);
      assert.equal(createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'),params.get('code_challenge'));
      return Response.json({access_token:key});
    };
    globalThis.location = new URL(params.get('redirect_uri'));
    location.search = new URLSearchParams({state,iss:'https://otari.ai',code:exchangeCode}).toString();
    window.opener=null;
    let closed=false;window.close=()=>{closed=true;};
    await import(moduleURL(otariSource+'\n// Detached callback document'));
    assert.equal((await pending).origin,us);assert.equal(calls,1);assert(closed);
    assert.deepEqual(sent,[{channel:'augnes.model-connections.otari.v1.'+state,data:fields}]);
    assert([...channels.values()].every(list=>list.size===0));
  } finally {globalThis.BroadcastChannel = previous;}
});
