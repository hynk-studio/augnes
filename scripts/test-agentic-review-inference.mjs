import assert from 'node:assert/strict';
import {createHash, createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {agenticInferenceJsonMode, agenticInferenceModel, agenticInferenceResponse} from '../apps/web_planning/src/agentic-review-inference.ts';
import {recipientEnvironmentForOrigin} from '../apps/web_planning/src/recipient-origins.ts';

const origin = 'https://augnes.example';
const path = '/agentic/inference/v1/chat/completions';
const schema = readFileSync(new URL('../apps/web_planning/agentic-review-budget/0001_reservations.sql', import.meta.url), 'utf8');
const instructions = ['Edit the selected claims.', 'Read the public measurements.', 'Check the scope of this claim.'];
const messages = [
  {role: 'system', content: instructions[0]},
  {role: 'user', content: '{"claim":"grouped-trend"}'},
  {role: 'assistant', content: null, tool_calls: [{id: 'read_01', type: 'function', function: {name: 'website_read_fits', arguments: '{}'}}]},
  {role: 'tool', tool_call_id: 'read_01', content: '{"sample":333}'},
];
const completion = {model: 'fixture-model', stream: true, messages, tools: [{
  type: 'function', function: {name: 'scope_review', description: 'Review the claim scope', parameters: {type: 'object', properties: {}}},
}]};
const sse = 'data: {"choices":[{"delta":{"content":"reviewed"}}]}\n\ndata: [DONE]\n\n';

function request(body = completion, {address, headers = {}, method = 'POST', url = origin + path} = {}) {
  return new Request(url, {method, headers: {
    origin, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin',
    ...(address ? {'cf-connecting-ip': address} : {}), ...headers,
  }, ...(method === 'POST' ? {body: typeof body === 'string' ? body : JSON.stringify(body)} : {})});
}

function fixture(t, overrides = {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(schema);
  const received = [];
  const env = {
    APP_ORIGIN: origin, REQUEST_SECRET: 'fixture-only-salt-for-a-public-counter',
    AGENTIC_REVIEW_MODEL: 'fixture-model', AGENTIC_REVIEW_TOTAL_CALLS: '40', AGENTIC_REVIEW_VISITOR_CALLS: '12',
    AGENTIC_REVIEW_INFERENCE: {async fetch(req) {
      received.push({url: req.url, redirect: req.redirect, headers: Object.fromEntries(req.headers), body: await req.json()});
      return new Response(sse, {headers: {'Content-Type': 'text/event-stream', 'Set-Cookie': 'private=x', 'x-internal-metadata': 'private'}});
    }},
    AGENTIC_REVIEW_BUDGET: {prepare(sql) {
      const statement = db.prepare(sql);
      return {bind(...values) {return {async run() {
        await new Promise(resolve => setImmediate(resolve));
        return {meta: {changes: Number(statement.run(...values).changes)}};
      }};}};
    }},
    ...overrides,
  };
  const send = req => agenticInferenceResponse(req, env, instructions);
  return {env, db, received, send};
}

test('both recipient domains honor a visitor reservation recorded before the address change', async t => {
  const legacy = 'https://former.example';
  const address = '192.0.2.31';
  const {env, db, received} = fixture(t, {PUBLIC_RECIPIENT_ORIGIN:origin, PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy,
    AGENTIC_REVIEW_VISITOR_CALLS:'1'});
  const previous = createHmac('sha256', env.REQUEST_SECRET)
    .update(JSON.stringify(['public-review-budget.v1', legacy, address])).digest('hex');
  db.prepare('INSERT INTO agentic_review_reservations (visitor) VALUES (?)').run(previous);
  for (const host of [origin, legacy]) {
    const req = request(completion, {address, url:host + path, headers:{origin:host}});
    const result = await agenticInferenceResponse(req, recipientEnvironmentForOrigin(env, host), instructions);
    assert.equal(result.status, 429);
    assert.equal((await result.json()).error, 'review_inference_budget_exhausted');
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM agentic_review_reservations').get().n, 1);
  assert.equal(received.length, 0);
});

test('the optional gateway forwards bounded SSE completions to exactly one private binding', async t => {
  const {env, send, received, db} = fixture(t);
  assert.equal(agenticInferenceModel(env), 'fixture-model');
  const result = await send(request(completion, {address: '192.0.2.31', headers: {'x-unrelated-header': 'private'}}));
  assert.equal(result.status, 200);
  assert.equal(await result.text(), sse);
  assert.equal(result.headers.get('set-cookie'), null);
  assert.equal(result.headers.get('x-internal-metadata'), null);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.equal(received.length, 1);
  const upstream = received[0];
  assert.equal(upstream.url, 'https://review-inference.internal/v1/chat/completions');
  assert.equal(upstream.redirect, 'manual');
  assert.deepEqual(upstream.headers, {accept: 'text/event-stream', 'content-type': 'application/json'});
  assert.deepEqual(upstream.body, {...completion, max_tokens: 1024, parallel_tool_calls: false});
  const row = db.prepare('SELECT visitor FROM agentic_review_reservations').get();
  assert.match(row.visitor, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(upstream).includes('192.0.2.31'));
});

test('Workers AI uses the fixed account API, private bearer and the same finite reservation', async t => {
  const account = 'ab'.repeat(16);
  const token = 'not-a-real-cloudflare-token';
  const model = '@cf/test/fixture-tool-model';
  const withAssistantText = messages.map(message => message.role === 'assistant'
    ? {...message, content: 'Reading the supplied evidence.'} : message);
  const {env, send, db} = fixture(t, {
    AGENTIC_REVIEW_INFERENCE: undefined, AGENTIC_REVIEW_CF_ACCOUNT_ID: account, AGENTIC_REVIEW_CF_API_TOKEN: token,
    AGENTIC_REVIEW_MODEL: model, AGENTIC_REVIEW_TOTAL_CALLS: '2', AGENTIC_REVIEW_VISITOR_CALLS: '2',
  });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async req => {
    calls++;
    assert.equal(req.url, 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/v1/chat/completions');
    assert.equal(req.method, 'POST');
    assert.equal(req.redirect, 'manual');
    assert.deepEqual(Object.fromEntries(req.headers), {
      accept: 'text/event-stream', authorization: 'Bearer ' + token, 'content-type': 'application/json',
    });
    const body = await req.json();
    const expected = calls === 1 ? [messages[0], messages[1], {...messages[2], content: ''}, messages[3]] : withAssistantText;
    assert.deepEqual(body, {...completion, messages: expected, model, max_tokens: 1024, parallel_tool_calls: false});
    if (calls === 1) return new Response(sse, {headers: {'Content-Type': 'text/event-stream', 'X-Upstream-Only': token}});
    return new Response(token, {status: 307, headers: {Location: 'https://other.example/'}});
  });
  assert.equal(agenticInferenceModel(env), model);
  assert.equal((await send(request({...completion, model, base_url: 'https://other.example'}))).status, 422);
  assert.equal((await send(request({...completion, model}, {headers: {Authorization: 'Bearer visitor'}}))).status, 403);
  const response = await send(request({...completion, model}));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), sse);
  assert.ok(!JSON.stringify(Object.fromEntries(response.headers)).includes(token));
  const redirect = await send(request({...completion, model, messages: withAssistantText}));
  assert.equal(redirect.status, 503);
  assert.equal(redirect.headers.get('location'), null);
  assert.ok(!(await redirect.text()).includes(token));
  assert.equal((await send(request({...completion, model}))).status, 429);
  assert.equal(calls, 2);
  assert.equal(db.prepare('SELECT count(*) AS n FROM agentic_review_reservations').get().n, 2);
});

test('a configured service binding takes precedence and never receives Workers AI credentials', async t => {
  const {env, send, received} = fixture(t, {
    AGENTIC_REVIEW_CF_ACCOUNT_ID: 'cd'.repeat(16), AGENTIC_REVIEW_CF_API_TOKEN: 'private-fixture-token',
  });
  const http = t.mock.method(globalThis, 'fetch', () => {throw new Error('unexpected outbound request');});
  assert.equal(await (await send(request())).text(), sse);
  assert.equal(received[0].url, 'https://review-inference.internal/v1/chat/completions');
  assert.equal(received[0].headers.authorization, undefined);
  assert.ok(!JSON.stringify(received).includes(env.AGENTIC_REVIEW_CF_API_TOKEN));
  env.AGENTIC_REVIEW_INFERENCE.fetch = async () => {throw new Error('offline');};
  assert.equal((await send(request())).status, 503);
  assert.equal(http.mock.callCount(), 0);
});

test('the supported Workers AI route requests one bounded JSON completion for a tool-free final answer', async t => {
  const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  const {env,send,db} = fixture(t,{AGENTIC_REVIEW_INFERENCE:undefined,AGENTIC_REVIEW_MODEL:model,
    AGENTIC_REVIEW_CF_ACCOUNT_ID:'ab'.repeat(16),AGENTIC_REVIEW_CF_API_TOKEN:'fixture-only'});
  const body = {model,stream:false,messages,response_format:{type:'json_object'}};
  const answer = {choices:[{message:{role:'assistant',content:'{"claims":[]}'},finish_reason:'stop'}]};
  let exhausted = false;
  const upstream = t.mock.method(globalThis,'fetch',async req => {
    assert.equal(req.headers.get('accept'),'application/json');
    const forwarded = await req.json();
    assert.deepEqual(forwarded,{...body,messages:[messages[0],messages[1],{...messages[2],content:''},messages[3]],max_tokens:1024});
    return exhausted ? new Response(' '.repeat(131073),{headers:{'content-type':'application/json'}}) : Response.json(answer);
  });
  assert.equal(agenticInferenceJsonMode(env),true);
  assert.equal(agenticInferenceJsonMode({...env,AGENTIC_REVIEW_MODEL:'another-model'}),false);
  assert.equal(agenticInferenceJsonMode({...env,AGENTIC_REVIEW_INFERENCE:{fetch}}),false);
  for(const invalid of [{...body,tools:completion.tools},{...body,stream:true},{...body,response_format:{type:'json_schema'}},
    {...body,response_format:{type:'json_object',other:true}}]) {
    assert.equal((await send(request(invalid))).status,422);
  }
  assert.equal(upstream.mock.callCount(),0);
  const response = await send(request(body));
  assert.match(response.headers.get('content-type'),/^application\/json/);
  assert.deepEqual(await response.json(),answer);
  exhausted = true;
  await assert.rejects((await send(request(body))).text());
  assert.equal(db.prepare('SELECT count(*) AS n FROM agentic_review_reservations').get().n,2);
});

test('the fixed REST judgment schema binds the supplied claim count and offers every evidence ID for either verdict',async t=>{
  const model='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  const {send}=fixture(t,{AGENTIC_REVIEW_INFERENCE:undefined,AGENTIC_REVIEW_MODEL:model,
    AGENTIC_REVIEW_CF_ACCOUNT_ID:'ab'.repeat(16),AGENTIC_REVIEW_CF_API_TOKEN:'fixture-only'});
  const packet={claims:[{id:'first'},{id:'second'}],rows:[{id:'row-a'},{id:'row-b'},{id:'row-c'}]};
  let format;
  t.mock.method(globalThis,'fetch',async req=>{
    format=(await req.json()).response_format;
    return Response.json({choices:[{message:{content:'{}'},finish_reason:'stop'}]});
  });
  const submit=payload=>send(request({model,stream:false,response_format:{type:'json_object'},
    messages:[messages[0],{role:'user',content:JSON.stringify(payload)}]}));
  assert.equal((await submit(packet)).status,200);
  assert.equal(format.type,'json_schema');
  const claims=format.json_schema.properties.claims;
  assert.deepEqual([claims.minItems,claims.maxItems],[2,2]);
  assert.deepEqual(claims.items.required,['id','assessment','evidence']);
  assert.deepEqual(claims.items.properties.id.enum,['first','second']);
  assert.deepEqual(claims.items.properties.assessment.enum,['retain','revise']);
  assert.deepEqual(claims.items.properties.evidence.items.enum,['row-a','row-b','row-c']);
  assert.equal(claims.items.properties.evidence.minItems,1);
  assert.equal((await submit({...packet,rows:[{id:'row-a'},{id:'row-a'}]})).status,200);
  assert.deepEqual(format,{type:'json_object'});
});

test('configuration, origin, visitor credentials and request shape are checked before spending', async t => {
  const {env, send, received, db} = fixture(t);
  for (const invalid of [
    {AGENTIC_REVIEW_INFERENCE: undefined}, {AGENTIC_REVIEW_BUDGET: undefined}, {AGENTIC_REVIEW_MODEL: ''},
    {AGENTIC_REVIEW_INFERENCE: undefined, AGENTIC_REVIEW_CF_ACCOUNT_ID: 'ab'.repeat(16)},
    {AGENTIC_REVIEW_INFERENCE: undefined, AGENTIC_REVIEW_CF_API_TOKEN: 'private-fixture'},
    {AGENTIC_REVIEW_INFERENCE: undefined, AGENTIC_REVIEW_CF_ACCOUNT_ID: 'ab'.repeat(16) + '/other', AGENTIC_REVIEW_CF_API_TOKEN: 'private-fixture'},
    {AGENTIC_REVIEW_INFERENCE: undefined, AGENTIC_REVIEW_CF_ACCOUNT_ID: 'ab'.repeat(16), AGENTIC_REVIEW_CF_API_TOKEN: 'unsafe\nbearer'},
    {AGENTIC_REVIEW_TOTAL_CALLS: '0'}, {AGENTIC_REVIEW_VISITOR_CALLS: '41'}, {AGENTIC_REVIEW_PEER_INSTRUCTIONS_SHA256: 'bad'},
  ]) {
    assert.equal(agenticInferenceModel({...env, ...invalid}), null);
    assert.equal((await agenticInferenceResponse(request(), {...env, ...invalid}, instructions)).status, 503);
  }
  for (const [req, status] of [
    [request(completion, {method: 'GET'}), 405], [request(completion, {url: origin + path + '?model=other'}), 404],
    [request(completion, {headers: {origin: 'https://other.example'}}), 403],
    [request(completion, {headers: {'sec-fetch-site': 'same-site'}}), 403],
    [request(completion, {headers: {cookie: 'private=unused'}}), 403],
    [request(completion, {headers: {authorization: 'Bearer fixture'}}), 403],
    [request(completion, {headers: {'content-type': 'text/plain'}}), 415],
    [request('x'.repeat(49 * 1024)), 413],
    [request({...completion, max_tokens: 8192}), 422], [request({...completion, stream: false}), 422],
    [request({...completion, model: 'unlisted-model'}), 422], [request({...completion, n: 5}), 422],
    [request({...completion, messages: [{role: 'system', content: 'An unrelated service.'}, messages[1]]}), 422],
    [request({...completion, messages: [messages[0], messages[1], messages[3]]}), 422],
    [request({...completion, tools: [{type: 'web_search'}]}), 422],
    [request({...completion, tools: [{type: 'function', function: {...completion.tools[0].function, name: 'unlisted'}}]}), 422],
  ]) assert.equal((await send(req)).status, status);
  assert.equal(db.prepare('SELECT count(*) AS n FROM agentic_review_reservations').get().n, 0);
  assert.equal(received.length, 0);
});

test('an explicitly funded peer revision is matched to the UTF-8 instruction bytes', async t => {
  const peer = '새 방법으로 공개 근거를 검토해.';
  const {send, received} = fixture(t, {AGENTIC_REVIEW_PEER_INSTRUCTIONS_SHA256: createHash('sha256').update(peer, 'utf8').digest('hex')});
  const sendPeer = text => send(request({...completion, messages: [{role: 'system', content: text}, messages[1]]}));
  assert.equal((await sendPeer(peer + ' ')).status, 422);
  assert.equal(await (await sendPeer(peer)).text(), sse);
  assert.equal(received.length, 1);
});

test('concurrent requests and separate addresses share atomic visitor and lifetime SQLite caps', async t => {
  const {send, received, db} = fixture(t, {AGENTIC_REVIEW_TOTAL_CALLS: '4', AGENTIC_REVIEW_VISITOR_CALLS: '2'});
  const submit = async address => {
    const response = await send(request(completion, {address}));
    await response.text();
    return response.status;
  };
  assert.deepEqual((await Promise.all(Array.from({length: 6}, () => submit('192.0.2.11')))).sort(), [200, 200, 429, 429, 429, 429]);
  const more = await Promise.all(['192.0.2.22', '192.0.2.33', '192.0.2.44', undefined].map(submit));
  assert.deepEqual(more.sort(), [200, 200, 429, 429]);
  assert.equal(received.length, 4);
  assert.equal(db.prepare('SELECT count(*) AS n FROM agentic_review_reservations').get().n, 4);
});

test('a failed or malformed gateway response spends the reservation and exposes no provider details', async t => {
  let forwards = 0;
  const {env, send, db} = fixture(t, {AGENTIC_REVIEW_TOTAL_CALLS: '4', AGENTIC_REVIEW_VISITOR_CALLS: '4'});
  env.AGENTIC_REVIEW_INFERENCE.fetch = async () => {
    forwards++;
    if (forwards === 1) throw new Error('private provider detail');
    if (forwards === 2) return new Response('private provider body', {status: 429});
    if (forwards === 3) return Response.redirect('https://other.example', 307);
    return new Response('private provider body', {headers: {'Content-Type': 'application/json'}});
  };
  for (const status of [503, 429, 503, 503, 429]) {
    const response = await send(request());
    assert.equal(response.status, status);
    assert.ok(!(await response.text()).includes('private provider'));
  }
  assert.equal(forwards, 4);
  assert.equal(db.prepare('SELECT count(*) AS n FROM agentic_review_reservations').get().n, 4);
  db.exec('DROP TABLE agentic_review_reservations');
  assert.equal((await send(request())).status, 503);
  assert.equal(forwards, 4);
});

test('an oversized successful stream is terminated within the paid reservation', async t => {
  const {env, send, db} = fixture(t);
  env.AGENTIC_REVIEW_INFERENCE.fetch = async () => new Response('x'.repeat(128 * 1024 + 1), {headers: {'Content-Type': 'text/event-stream'}});
  const response = await send(request());
  await assert.rejects(response.text());
  assert.equal(db.prepare('SELECT count(*) AS n FROM agentic_review_reservations').get().n, 1);
});
