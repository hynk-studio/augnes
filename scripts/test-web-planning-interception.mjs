import { mkdir, mkdtemp, readFile, writeFile, symlink, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { browserStoreCopies, prepareBrowserDirectStores } from './web-planning-browser-stores.mjs';
import { createServer } from 'node:net';
import { createWebPlanningBrowserObservation, settleWebPlanningBrowser } from './web-planning-browser-observation.mjs';
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CDP, downloadBrowserFiles } from './web-planning-cdp.mjs';
import { observeWebPlanningInterceptions } from './web-planning-interception.mjs';

class ControlledSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = ControlledSocket.CONNECTING;
  sent = [];
  constructor() {
    super();
    queueMicrotask(() => {
      if (this.readyState !== ControlledSocket.CONNECTING) return;
      this.readyState = ControlledSocket.OPEN;
      this.dispatchEvent(new Event('open'));
    });
  }
  send(raw) {
    if (this.failSend) throw new Error('private socket detail');
    this.sent.push(JSON.parse(raw));
  }
  message(data) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) }));
  }
  remoteClose(code) {
    this.readyState = ControlledSocket.CLOSED;
    this.dispatchEvent(Object.assign(new Event('close'), { code, reason: 'private socket detail' }));
  }
  close() {
    if (this.readyState >= ControlledSocket.CLOSING) return;
    this.readyState = ControlledSocket.CLOSING;
    queueMicrotask(() => this.remoteClose(1000));
  }
}

export async function checkWebPlanningTouchTransport() {
  const originalSocket = globalThis.WebSocket;
  const commands = [], method = 'Input.dispatchTouchEvent';
  const create = () => new CDP('ws://constructed.invalid', { observeTouch: event => commands.push(event) });
  const outcome = promise => promise.then(value => ({ value }), error => ({ error }));
  const nextTurn = () => new Promise(resolve => setImmediate(() => resolve({ pending: true })));
  globalThis.WebSocket = ControlledSocket;
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const remote = await create().open();
    const pending = outcome(remote.send(method, { type: 'touchStart', touchPoints: [{ x: 1, y: 1 }] }));
    const id = remote.ws.sent[0].id;
    remote.ws.remoteClose(1001);
    const closed = await Promise.race([pending, nextTurn()]);
    assert.equal(closed.error?.message, 'cdp_socket_closed:' + method, 'peer close must settle the original command before the response timeout');
    assert.deepEqual(closed.error.cdpTerminal, { event: 'socket_closed', close_code: 1001 });
    assert.match(closed.error.commandStack, /checkWebPlanningTouchTransport/);
    await Promise.all([remote.close(), remote.close()]);
    remote.ws.message({ id, result: {} });
    assert.equal(remote.pending.size, 0);
    assert.deepEqual(commands.splice(0).map(e => [e.subtype, e.stage]), [['touchStart', 'sent'], ['touchStart', 'terminal']]);

    const target = await create().open();
    for (const subtype of ['touchStart', 'touchEnd']) {
      const reply = target.send(method, { type: subtype, private: 'private touch params' });
      const sent = target.ws.sent.at(-1);
      target.ws.message({ id: sent.id + 100, result: {} });
      assert.equal(target.pending.size, 1, 'a response with another id cannot acknowledge a touch');
      target.ws.message({ id: sent.id, result: {} });
      await reply;
    }
    assert.deepEqual(commands.splice(0).map(e => [e.subtype, e.stage]), [
      ['touchStart','sent'],['touchStart','acknowledged'],['touchEnd','sent'],['touchEnd','acknowledged'],
    ]);
    const protocol = outcome(target.send(method, { type: 'touchStart' }));
    target.ws.message({ id: target.ws.sent.at(-1).id,
      error: { code: -32602, message: 'private touch detail', data: 'private target detail' } });
    assert.equal((await protocol).error.message, 'cdp_protocol_error:' + method);
    assert.equal(commands.at(-1).protocol_code, -32602);
    const lost = outcome(target.send(method, { type: 'touchEnd' }));
    mock.timers.tick(14999);
    assert.equal(target.pending.size, 1);
    mock.timers.tick(1);
    const timedOut = (await lost).error;
    assert.equal(timedOut.message, 'cdp_timeout:' + method);
    assert.match(timedOut.commandStack, /checkWebPlanningTouchTransport/);
    target.ws.message({ id: target.ws.sent.at(-1).id, result: {} });
    assert.equal(commands.at(-1).stage, 'timeout');
    await target.close();

    for (const terminal of ['Inspector.detached', 'Inspector.targetCrashed', 'socket_error']) {
      const tab = await create().open();
      const command = outcome(tab.send(method, { type: 'touchEnd', private: 'private touch params' }));
      if (terminal === 'socket_error') tab.ws.dispatchEvent(new Event('error'));
      else tab.ws.message({ method: terminal, params: { reason: 'private target detail' } });
      assert.equal((await command).error.cdpTerminal.event, terminal);
      assert.equal(tab.pending.size, 0);
      await tab.close();
    }
    const neverOpened = create();
    const opened = outcome(neverOpened.open());
    neverOpened.ws.remoteClose(1006);
    assert.equal((await opened).error.message, 'cdp_socket_closed');
    await neverOpened.close();
    const cannotSend = await create().open();
    cannotSend.ws.failSend = true;
    await assert.rejects(cannotSend.send(method, { type: 'touchStart' }), { message: 'cdp_send_failed:' + method });
    assert.equal(cannotSend.pending.size, 0);
    await cannotSend.close();
    assert.doesNotMatch(JSON.stringify(commands), /private (socket|target|touch)/u);
    return { constructed: true, response_timeout_ms: 15000, reply_id_matched: true, peer_close: true,
      target_detach_and_crash: true, socket_error: true, close_before_open: true, failed_send: true,
      late_reply_ignored: true, private_payloads_excluded: true, touch_protocol_error_sanitized: true, cleanup_complete: true };
  } finally {
    mock.timers.tick(15000);
    mock.timers.reset();
    globalThis.WebSocket = originalSocket;
  }
}

// Pure constructed transport controls. These test diagnostic fidelity; they do
// not reproduce or establish the cause of a real Chrome interception failure.
export async function checkWebPlanningInterceptionDiagnostics() {
  const originalSocket = globalThis.WebSocket;
  class Socket extends ControlledSocket {
    send(raw) {
      const { id } = JSON.parse(raw);
      queueMicrotask(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ id,
        error: { code: -32602, message: 'Invalid InterceptionId.', data: 'constructed Chrome detail' } }) })));
    }
  }
  try {
    globalThis.WebSocket = Socket;
    const c = await new CDP('ws://constructed.invalid').open();
    await assert.rejects(c.send('Fetch.fulfillRequest', { requestId: 'paused', responseHeaders: [{ name: 'cookie', value: 'do-not-log' }], body: 'private-body' }), error => {
      assert.deepEqual(error.cdp, { method: 'Fetch.fulfillRequest', code: -32602, message: 'Invalid InterceptionId.', data: 'constructed Chrome detail', request_id: 'paused' });
      assert.match(error.commandStack, /checkWebPlanningInterceptionDiagnostics/);
      assert(!JSON.stringify(error).includes('do-not-log')); assert(!JSON.stringify(error).includes('private-body'));
      return true;
    });
    await c.close();
  } finally { globalThis.WebSocket = originalSocket; }

  const origin = 'https://127.0.0.1:12345', emitted = [];
  let rejectCommand;
  const c = { handlers: [], send(method) {
    return method === 'Fetch.continueRequest' ? new Promise((resolve, reject) => { rejectCommand = reject; }) : Promise.resolve({});
  }, close: async () => {} };
  const observation = observeWebPlanningInterceptions(c, { targetId: 'target-A', origin, emit: record => emitted.push(record) });
  const emit = (method, params) => c.handlers.forEach(fn => fn({ method, params }));
  await c.send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
  emit('Page.frameNavigated', { frame: { id: 'frame-A', loaderId: 'loader-A', url: origin + '/' } });
  emit('Fetch.requestPaused', { requestId: 'paused-A', networkId: 'network-A', resourceType: 'Fetch',
    request: { url: origin + '/api/work/synthetic/capacity?token=do-not-log', method: 'POST', headers: { authorization: 'do-not-log' }, postData: 'private-body' } });
  const command = c.send('Fetch.continueRequest', { requestId: 'paused-A' });
  const rejected = assert.rejects(command, error => error.message === 'Invalid InterceptionId.');
  await c.send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Response' }] });
  await c.send('Page.navigate', { url: 'about:blank' });
  observation.mark('runtime_close_requested', { runtime_origin: origin });
  emit('Network.loadingFailed', { requestId: 'network-A', errorText: 'net::ERR_ABORTED', canceled: true });
  rejectCommand(Object.assign(new Error('Invalid InterceptionId.'), { cdp: { method: 'Fetch.continueRequest', code: -32602, message: 'Invalid InterceptionId.', data: null } }));
  await rejected;
  assert.equal(emitted.length, 1);
  const e = emitted[0].web_planning_interception_failure;
  assert.equal(e.method, 'Fetch.continueRequest'); assert.equal(e.target_id, 'target-A');
  assert.equal(e.request_id, 'paused-A'); assert.equal(e.network_id, 'network-A');
  assert.equal(e.stage, 'request'); assert.equal(e.response_status, null);
  assert.equal(e.request_kind, 'background_capacity');
  assert.equal(e.acknowledgement_depended_on_request, false); assert.equal(e.product_result_depended_on_request, null);
  assert.match(e.dependency_basis, /not established by URL/);
  assert.equal(e.at_pause.fetch_pattern_generation, 1); assert.equal(e.at_failure.fetch_pattern_generation, 2);
  assert.equal(e.at_pause.current_target_url, origin + '/');
  assert(e.harness_changes_after_pause.navigation_requested && e.harness_changes_after_pause.fetch_patterns_changed && e.harness_changes_after_pause.runtime_close_requested);
  assert.equal(e.terminal_commands.length, 1); assert.equal(e.terminal_commands[0].status, 'failed');
  assert.equal(e.network_failures[0].canceled, true); assert.equal(e.ignored, false);
  assert.match(e.handler_call_stack, /checkWebPlanningInterceptionDiagnostics/);
  assert(!JSON.stringify(emitted).includes('do-not-log')); assert(!JSON.stringify(emitted).includes('private-body'));
  assert.equal(observation.summary().failures, 1); assert.equal(observation.summary().ignored_errors, 0);
  assert.equal(observation.summary().pending_commands, 0);
  await c.close(); assert.equal(observation.summary().target_generation, 1);
  return { constructed: true, chrome_failure_rethrown: true, exact_context: true, lifecycle_transitions: true, private_headers_and_bodies_excluded: true, ignored_errors: 0 };
}

// Constructed download protocol controls, paired with the retained real Chrome
// byte-read failure and focused four-file run. These are not historical replay.
export async function checkWebPlanningDownloadCompletion() {
  const other=()=>{},client={handlers:[other],mainDocument:{frame_id:'own'},async send(method,params){
    assert.equal(method,'Browser.setDownloadBehavior');assert.equal(params.eventsEnabled,true);
  }};
  const emit=(method,params)=>client.handlers.forEach(fn=>fn({method,params}));
  const begin=(guid,name,frameId='own')=>emit('Browser.downloadWillBegin',{guid,suggestedFilename:name,frameId});
  const progress=(guid,state)=>emit('Browser.downloadProgress',{guid,state});
  let checks=0;
  await downloadBrowserFiles(client,'constructed-downloads',['a.txt','b.txt'],async predicate=>{
    assert.equal(predicate(),false,'file creation/in-progress is not completion');checks++;
    progress('foreign','completed');assert.equal(predicate(),false,'unmatched GUID cannot settle an expected name');checks++;
    begin('other-b','b.txt','another');progress('other-b','completed');
    progress('a','completed');assert.equal(predicate(),false,'every requested download must complete in the right frame');checks++;
    progress('b','completed');assert.equal(predicate(),true);checks++;
  },async()=>{begin('a','a.txt');begin('b','b.txt');progress('a','inProgress');},'constructed pair');
  assert.deepEqual(client.handlers,[other]);
  await downloadBrowserFiles(client,'constructed-downloads',['a.txt'],async predicate=>{
    assert.equal(predicate(),false,'a previous operation cannot satisfy a new download of the same name');checks++;
    progress('new-a','completed');assert.equal(predicate(),true);
  },async()=>begin('new-a','a.txt'),'fresh operation');
  await assert.rejects(downloadBrowserFiles(client,'constructed-downloads',['a.txt'],async predicate=>predicate(),
    async()=>{begin('cancelled','a.txt');progress('cancelled','canceled');},'cancelled'),/browser_download_canceled:a.txt/);
  assert.deepEqual(client.handlers,[other]);
  const fault=new Error('constructed trigger failure');
  await assert.rejects(downloadBrowserFiles(client,'constructed-downloads',['a.txt'],async()=>{},async()=>{throw fault;},'trigger'),e=>e===fault);
  assert.deepEqual(client.handlers,[other]);
  client.send=async()=>{throw fault;};
  await assert.rejects(downloadBrowserFiles(client,'constructed-downloads',['a.txt'],async()=>{},async()=>{},'setup'),e=>e===fault);
  assert.deepEqual(client.handlers,[other]);
  return {constructed:true,real_browser:false,readiness_checks:checks,exact_guid_and_all_names:true,
    cancellation_refused:true,fresh_operation:true,setup_and_trigger_failures_preserved:true,handlers_released:true};
}


async function checkDirectStorePreparation() {
  const owned = await mkdtemp(path.join(tmpdir(), 'augnes-browser-stores-'));
  const first = path.join(owned, 'first');
  const queued = path.join(owned, 'queued');
  try {
    const started = Promise.withResolvers();
    const finish = Promise.withResolvers();
    const calls = [];
    const stores = prepareBrowserDirectStores(owned, [first, queued], async directory => {
      calls.push(directory);
      started.resolve();
      await finish.promise;
    });
    const same = stores.ready(first);
    assert.equal(stores.ready(first), same);
    await started.promise;
    const cancelled = stores.ready(queued);
    const closed = stores.close();
    finish.resolve();
    await same;
    await assert.rejects(cancelled, /browser_direct_stores_closed/);
    await closed;
    assert.deepEqual(calls, [first]);
    assert.deepEqual(await readdir(owned), ['first']);
    assert.throws(() => stores.ready(first), /browser_direct_stores_closed/);

    const existing = path.join(owned, 'existing');
    await mkdir(existing);
    const broken = prepareBrowserDirectStores(owned, [existing, queued], () => assert.fail('existing store reused'));
    const preparationError = await broken.ready(queued).then(
      () => assert.fail('failed preparation marked ready'),
      error => error,
    );
    assert.equal(preparationError.code, 'EEXIST');
    await broken.close(preparationError); // Already reported by the consumer.
    await assert.rejects(broken.close(), error => error === preparationError);
    const journeyError = new Error('independent journey failure');
    await assert.rejects(broken.close(journeyError), error => error instanceof AggregateError &&
      error.errors.length === 2 && error.errors[0] === journeyError && error.errors[1] === preparationError);
    assert.throws(() => prepareBrowserDirectStores(owned, [queued, tmpdir()], () => assert.fail()), /owned_direct_runtime_required/);
    assert.deepEqual((await readdir(owned)).sort(), ['existing', 'first']);
  } finally {
    await rm(owned, { recursive: true, force: true });
  }
}

async function checkClosedCopies() {
  const root = await mkdtemp(path.join(tmpdir(), 'augnes-browser-copy-'));
  try {
    const first = path.join(root, 'a'), second = path.join(root, 'b');
    await mkdir(first); await mkdir(second);
    for (const kind of ['d1', 'state']) {
      let calls = 0;
      const copy = browserStoreCopies(root, kind, async seed => {
        calls++;
        await mkdir(path.join(seed,kind));
        await writeFile(path.join(seed,kind,'ledger'), 'ready');
      });
      await assert.rejects(copy(path.dirname(root)), /owned_store_destination/);
      await Promise.all([copy(first), copy(second)]);
      assert.equal(calls, 1);
      await writeFile(path.join(first,kind,'ledger'), 'updated');
      await assert.rejects(copy(first), {code:'ERR_FS_CP_EEXIST'});
      assert.equal(await readFile(path.join(second,kind,'ledger'),'utf8'), 'ready');
      assert.equal(await readFile(path.join(first,kind,'ledger'),'utf8'), 'updated');
      await assert.rejects(browserStoreCopies(root,kind,async()=>assert.fail())(second),{code:'EEXIST'});
    }
    await mkdir(path.join(root,'test'));
    const badCopy=browserStoreCopies(path.join(root,'test'),'d1', async seed=>{
      await symlink(first,path.join(seed,'d1'),'dir');
    });
    const other=path.join(root,'test','c');
    await mkdir(other);
    await assert.rejects(badCopy(other), /unexpected_store_entry/);
  } finally {
    await rm(root, {recursive:true,force:true});
  }
}

export async function checkWebPlanningBrowserObservation() {
  await checkDirectStorePreparation();
  await checkClosedCopies();
  const events=[];let now=0,totalCpu={user:10,system:2};
  const observation=createWebPlanningBrowserObservation({now:()=>now,cpu:previous=>previous?{user:totalCpu.user-previous.user,system:totalCpu.system-previous.system}:{...totalCpu},report:v=>events.push(v),maximumStages:2});
  assert.equal(await observation.stage('constructed operation',async()=>{now=8;totalCpu.user+=3;return 42;}),42);
  assert.equal(events[0].web_planning_stage.event,'start');assert.equal(events[1].web_planning_stage.duration_ms,8);
  assert.deepEqual(events[1].web_planning_stage.cpu_us,{user:3,system:0});
  const primary=new Error('constructed body failure'),secondary=new Error('constructed cleanup failure');
  await assert.rejects(observation.stage('constructed refusal',async()=>{throw primary;}),e=>e===primary);
  assert.equal(events.at(-1).web_planning_stage.event,'failure');
  await assert.rejects(observation.stage('past bound',async()=>{}),/bound_exceeded/);
  assert.throws(()=>createWebPlanningBrowserObservation({maximumStages:513}),/bound_invalid/);
  const safe=[];const recorder=createWebPlanningBrowserObservation({report:v=>safe.push(v)});
  recorder.failure('safe operation',new Error('authorization=private value'));
  assert.match(safe[0].web_planning_primary_failure.error.message,/^redacted_/);
  const empty=new Error('');await assert.rejects(recorder.stage('empty error',async()=>{throw empty;}),e=>e===empty);
  const server=createServer();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const order=[];
  try {
    await assert.rejects((async()=>{
      let first;try{throw primary;}catch(error){first=error;throw error;}
      finally{await settleWebPlanningBrowser({primary:first,observe:recorder.stage,steps:[
        {name:'fails',run:async()=>{order.push('failed');throw secondary;}},
        {name:'listener',run:async()=>{await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));order.push('closed');}},
      ]});}
    })(),error=>error instanceof AggregateError&&error.errors[0]===primary&&error.errors[1]===secondary&&error.errors.length===2);
    assert.deepEqual(order,['failed','closed']);assert.equal(server.listening,false);
  } finally {if(server.listening)await new Promise(ok=>server.close(ok));}
  await assert.rejects((async()=>{try{throw primary;}finally{await settleWebPlanningBrowser({steps:[]});}})(),error=>error===primary);
  await assert.rejects(settleWebPlanningBrowser({steps:[{name:'alone',run:async()=>{throw secondary;}}]}),error=>error.errors[0]===secondary&&error.errors.length===1);
  for(const mode of ['exhausted','throw-before','throw-after']) {
    const listener=createServer();await new Promise(ok=>listener.listen(0,'127.0.0.1',ok));let closed=0;
    const diagnostic=new Error('constructed observation failure');
    const bounded=createWebPlanningBrowserObservation({report:()=>{},maximumStages:1});
    await bounded.stage('spent',async()=>{});
    const observe=mode==='exhausted'?bounded.stage:async(_name,run)=>{if(mode==='throw-after')await run();throw diagnostic;};
    try {
      await assert.rejects(settleWebPlanningBrowser({primary,observe,steps:[
        {name:'listener',run:async()=>{closed++;await new Promise((ok,no)=>listener.close(e=>e?no(e):ok()));}},
      ]}),error=>error.errors[0]===primary&&error.errors.length===2&&error.cleanup_completed===true&&error.cleanup_errors.length===0&&error.observation_errors.length===1);
      assert.equal(closed,1,'diagnostics cannot skip or repeat actual cleanup');assert.equal(listener.listening,false);
    } finally {if(listener.listening)await new Promise(ok=>listener.close(ok));}
  }
  const reportingFailure=new Error('constructed reporting failure');
  const reporting=createWebPlanningBrowserObservation({report:event=>{if(event.web_planning_stage?.event!=='start')throw reportingFailure;}});
  let acquired;
  try {
    acquired=await reporting.stage('actual resource acquisition',async()=>{
      const value=createServer();await new Promise(ok=>value.listen(0,'127.0.0.1',ok));return value;
    });
    assert.equal(acquired.listening,true,'completion reporting cannot discard the acquired resource');
    await settleWebPlanningBrowser({observe:reporting.stage,steps:[{name:'acquired',run:()=>new Promise(ok=>acquired.close(ok))}]});
    assert.equal(acquired.listening,false);
    await assert.rejects(reporting.stage('primary with reporter failure',async()=>{throw primary;}),error=>error===primary);
    assert.throws(()=>reporting.assertComplete({primary}),error=>error.errors[0]===primary&&error.errors.includes(reportingFailure)&&error.cleanup_completed===true);
    assert(reporting.summary().diagnostic_failures>0);
  } finally {if(acquired?.listening)await new Promise(ok=>acquired.close(ok));}
  assert.deepEqual(recorder.summary().failed,2);
  return {constructed:true,real_loopback_cleanup:true,immediate_failure:true,primary_preserved:true,all_cleanup_attempted:true,observer_independent_cleanup:true,acquired_value_and_primary_survive_reporter_failure:true,bounded_observations:true,private_error_redacted:true};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ web_planning_browser_observation_contract: await checkWebPlanningBrowserObservation() }));
  console.log(JSON.stringify({ web_planning_touch_transport_contract: await checkWebPlanningTouchTransport() }));
  console.log(JSON.stringify({ web_planning_interception_diagnostics_contract: await checkWebPlanningInterceptionDiagnostics() }));
  console.log(JSON.stringify({ web_planning_download_completion_contract: await checkWebPlanningDownloadCompletion() }));
}
