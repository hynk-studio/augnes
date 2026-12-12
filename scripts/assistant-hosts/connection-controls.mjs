import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {hash} from '../../apps/web_planning/src/contract.ts';
import {mcpClients} from '../../apps/web_planning/src/mcp-connections.ts';
import {participantMcpTools} from '../../apps/web_planning/src/participant-mcp-tools.ts';
import {dispatchNavigation} from '../web-planning-local-runtime.mjs';
import {subject} from '../web-planning-participant-oauth-fixture.mjs';
import {projectOk} from '../web-planning-project-checks.mjs';
import {authorize, result, rpc} from './contract.mjs';
import {assignment, lookup, overview, read, review, submit, webSession, withFixture} from './fixture.mjs';
import {host} from './peers.mjs';

const route = '/account/connections';
const clients = [{id: 'client_account', name: 'First <client>'}, {id: 'client_other', name: 'Second client'}];

async function controls(fixture, session, label, state) {
  const response = await session.get(route);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const html = await response.text();
  assert(!html.includes(subject) && !html.includes('app_consent_') && !html.includes(fixture.data.email));
  const matches = [...html.matchAll(/<li class="context-note">([\s\S]*?)<\/li>/g)].filter(match =>
    match[1].includes(label) && (!state || match[1].includes('<strong>' + state + '</strong>')));
  assert.equal(matches.length, 1);
  const card = matches[0][1];
  const fields = Object.fromEntries([...card.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]+)">/g)]
    .map(match => [match[1], match[2]]));
  const {worker, origin} = fixture;
  const cookie = session.cookie + '; ' + response.headers.getSetCookie()[0].split(';')[0];
  const post = (action, overrides = {}, headers = {}) => worker.mf.dispatchFetch(origin + route, {
    method: 'POST', redirect: 'manual', headers: {cookie, origin, 'content-type': 'application/x-www-form-urlencoded', ...headers},
    body: new URLSearchParams({...fields, action, ...overrides}).toString(),
  });
  return {card, fields, post, async change(action) {
    assert(card.includes('value="' + action + '"'));
    const res = await post(action);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), route);
  }};
}

async function blocked(response) {
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {error: 'connection_blocked'});
  assert(!response.headers.has('www-authenticate'));
}

// Exercise the real participant operation. Pause and resume after admission
// but before the batched revision/file write reaches D1.
async function writeRace(fixture, web, active, submission) {
  const {worker, data} = fixture;
  const db = worker.db;
  let intervened = false;
  const access = {...data.primary, DB: {prepare: sql => db.prepare(sql), async batch(statements) {
    assert(!intervened);
    intervened = true;
    await active.change('pause');
    await (await controls(fixture, web, 'File requests')).change('resume');
    return db.batch(statements);
  }}, env: worker.env, local: false, recipientHash: hash(data.email), principalHash: hash(data.email)};
  const tool = participantMcpTools.find(entry => entry.tool.name === submit);
  const connection = {userHash: hash(subject), id: active.fields.connection, version: Number(active.fields.version)};
  await assert.rejects(tool.call(submission, async () => access, {connection, expiresAt: Date.now() + 60000}),
    err => err.code === 'conflict');
  assert(intervened);
  assert.equal(await db.prepare('SELECT 1 FROM web_planning_revision WHERE request_key=?').bind(submission.request_key).first(), null);
  assert.equal(await db.prepare('SELECT 1 FROM web_planning_file WHERE digest=?').bind(hash(review)).first(), null);
}

async function contract(fixture) {
  const {worker, account, participant, data, origin} = fixture;
  const web = await webSession(fixture);
  const other = await webSession({...fixture, data: {...data, email: 'other@example.test'}});
  assert((await (await web.get('/account/overview')).text()).includes('href="' + route + '"'));
  const navigation = (dest, path = route, session = web) => dispatchNavigation(worker, origin + path, {headers: {cookie: session.cookie,
    'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': dest}});
  assert.equal((await navigation('document')).status, 200);
  assert.equal((await navigation('iframe')).status, 403);
  const shared = await (await web.get('/shared-work')).text();
  const sharedMore = shared.match(/href="([^"]+)">More shared work/)[1];
  const sharedSession = await webSession(fixture, sharedMore);
  const sharedTail = await navigation('document', sharedMore, sharedSession);
  assert.equal(sharedTail.status, 200);
  const links = (await sharedTail.text()).matchAll(/href="\/continue\/([^"]+)"/g);
  assert.deepEqual(Array.from(links, match => match[1]), data.shares.slice(20));
  const otherPage = await navigation('document', sharedMore, other);
  assert.equal(otherPage.status, 200);
  assert(!(await otherPage.text()).includes(data.shares[20]));
  assert.equal((await navigation('iframe', sharedMore, sharedSession)).status, 403);
  const auth = await authorize(account, account.scopes);
  const call = token => rpc(worker, account.url, token, overview);
  const one = auth.access_token;
  const two = account.provider.token({client_id: 'client_other'});
  const outsider = account.provider.token({client_id: 'client_undeclared'});
  assert.equal((await call(outsider)).status, 401);
  assert.equal(await worker.db.prepare('SELECT 1 FROM web_planning_mcp_connection').first(), null);
  assert.deepEqual(await result(await call(one)), await result(await call(two)));
  const first = await controls(fixture, web, 'First &lt;client&gt;');
  assert(!(await (await other.get(route)).text()).includes(first.fields.connection));
  assert.equal((await worker.mf.dispatchFetch(origin + route, {method: 'POST', headers: {authorization: 'Bearer ' + one}})).status, 401);
  assert.equal((await first.post('pause', {}, {authorization: 'Bearer ' + one})).status, 403);
  assert.equal((await first.post('pause', {}, {origin: 'https://elsewhere.example.test'})).status, 403);
  assert.equal((await first.post('pause', {csrf: 'invalid'})).status, 403);
  const foreign = account.provider.token({sub: 'user_other', augnes_participant: {
    user_id: 'user_other', email: 'other@example.test', email_verified: true,
  }});
  await result(await call(foreign));
  const foreignId = (await worker.db.prepare('SELECT connection_id FROM web_planning_mcp_connection WHERE user_hash=?')
    .bind(hash('user_other')).first()).connection_id;
  assert.equal((await first.post('disconnect', {connection: foreignId})).status, 409);

  await first.change('pause');
  await blocked(await call(one));
  await blocked(await rpc(worker, account.url, one));
  await result(await call(two));
  await result(await call(foreign));
  const paused = await controls(fixture, web, 'First &lt;client&gt;');
  await paused.change('resume');
  await result(await call(one));
  await (await controls(fixture, web, 'First &lt;client&gt;')).change('disconnect');
  assert.equal((await paused.post('resume')).status, 409);
  const revoked = await controls(fixture, web, 'First &lt;client&gt;');
  assert(revoked.card.includes('Disconnected') && !revoked.card.includes('<form'));
  assert.equal((await first.post('resume', {version: String(Number(paused.fields.version) + 2)})).status, 409);
  await blocked(await call(one));
  const rotated = await auth.refresh(auth.refresh_token);
  assert.equal(rotated.status, 200);
  const fresh = (await rotated.json()).access_token;
  assert(fresh && fresh !== one);
  await blocked(await call(fresh));
  await result(await call(two));
  const replacement = account.provider.token({sid: 'app_consent_new'});
  await result(await call(replacement));
  await blocked(await call(one));

  const bearer = participant.provider.token();
  const grant = {grant_id: data.grant_id};
  const invoke = (name, args, token = bearer) => rpc(worker, participant.url, token, name, args);
  const task = await result(await invoke(assignment, grant));
  const key = {...grant, request_key: randomUUID()};
  const submission = {...key, basis: task.request.ref, expected: task.save_base, summary: 'Checked.',
    next_action: 'Confirm.', review};
  const active = await controls(fixture, web, 'File requests');
  await writeRace(fixture, web, active, submission);
  await (await controls(fixture, web, 'File requests')).change('disconnect');
  const {index, digest} = task.request.files[0];
  for (const [name, args] of [[assignment, grant], [read, {...grant, ref: data.basis, index, digest}],
    [submit, submission], [lookup, key]]) await blocked(await invoke(name, args));
  const next = participant.provider.token({sid: 'app_consent_reconnected'});
  const receipt = await result(await invoke(submit, submission, next));
  assert.equal(receipt.outcome, 'saved');
  await blocked(await invoke(lookup, key));
  assert.deepEqual(await result(await invoke(lookup, key, next)), receipt);
  await (await controls(fixture, web, 'File requests', 'Active')).change('disconnect');
  await blocked(await invoke(lookup, key, next));
  await fixture.asOwner(async owner => {
    const history = await projectOk(owner, data.work + '/exchanges');
    assert.deepEqual(history.items.map(item => item.kind), ['request', 'return']);
    assert.deepEqual(history.decisions, []);
    assert.equal(await projectOk(owner, history.items[1].files[0].download), review);
  });
  await blocked(await call(one));
  const reader = participant.provider.token({sid: 'app_consent_lookup', scope: 'augnes:read-return'});
  assert.deepEqual(await result(await invoke(lookup, key, reader)), receipt);
  // Enough separate authorized consents to force a second controls page.
  for (let i = 0; i < 15; i++) {
    const token = account.provider.token({sid: 'app_consent_page_' + i});
    assert.equal((await rpc(worker, account.url, token)).status, 200);
  }
  const page = await (await web.get(route)).text();
  const more = page.match(/href="([^"]+)">More connections/)[1];
  const connectionSession = await webSession(fixture, more);
  const morePage = await navigation('document', more, connectionSession);
  assert.equal(morePage.status, 200);
  const tail = await morePage.text();
  assert.equal((await navigation('iframe', more, connectionSession)).status, 403);
  for (const path of [sharedMore, more]) {
    for (const invalid of [path + '&cursor=extra', path + '&next=/', path + 'x', path.split('?')[0] + '?cursor=']) {
      assert.equal((await worker.mf.dispatchFetch(origin + invalid)).status, 401);
      assert.equal((await worker.mf.dispatchFetch(origin + '/auth/login?next=' + encodeURIComponent(invalid),
        {method:'POST', redirect:'manual', headers:{origin}})).status, 400);
    }
    assert.equal((await worker.mf.dispatchFetch(origin + path, {method:'POST', headers:{origin}})).status, 401);
  }
  const cards = html => [...html.matchAll(/Connection <code>([a-f0-9]+)<\/code>/g)].map(item => item[1]);
  assert.equal(cards(page).length, 20);
  assert.equal(cards(tail).length, 1);
  assert.equal(new Set([...cards(page), ...cards(tail)]).size, 21);
  assert(!tail.includes('More connections'));
  assert.equal((await web.get(route + '?cursor=invalid')).status, 400);
  await worker.db.prepare('DROP TABLE web_planning_mcp_connection').run();
  assert.equal((await call(two)).status, 503);
  assert.equal((await invoke(lookup, key, reader)).status, 503);
  assert.equal((await web.get('/account/overview')).status, 200);
}

async function sharedConsent(fixture) {
  const {worker, account, participant, data} = fixture;
  const web = await webSession(fixture);
  const one = account.provider.token();
  const two = account.provider.token({aud: participant.url, scope: 'augnes:read-request'});
  const request = token => rpc(worker, participant.url, token, assignment, {grant_id: data.grant_id});
  assert.equal((await request(one)).status, 401);
  const overviewCall = () => rpc(worker, account.url, one, overview);
  await result(await overviewCall());
  await result(await request(two));
  const control = await controls(fixture, web, 'Account overview');
  assert(control.card.includes('File requests'));
  await control.change('disconnect');
  await blocked(await overviewCall());
  await blocked(await request(two));
}

const [kind, ...args] = process.argv.slice(2);
if (!kind) {
  for (const [single, list] of [['client_account', clients], [undefined, []], [undefined, [clients[0], clients[0]]],
    [undefined, [{id:'client_browser', name:'Browser'}]]]) {
    assert.throws(() => mcpClients('client_browser', single, JSON.stringify(list), 'invalid'), err => err.status === 503);
  }
  await withFixture(contract, {accountClients: clients});
  await withFixture(sharedConsent, {sharedClient: true});
  console.log('PASS controls, isolation, stale writes, renewal, reconnect, history, paging, missing storage and shared consent');
} else {
  assert((kind === 'hermes' && args.length === 2) || (kind === 'openclaw' && args.length === 1));
  await withFixture(async fixture => {
    const web = await webSession(fixture);
    const invoke = host(fixture, kind, ...args);
    fixture.afterNextList(async () => {
      const control = await controls(fixture, web, 'Account overview');
      await control.change('disconnect');
    });
    await invoke(overview, {}, {expected: 403, refusal: 'connection_blocked'});
  });
  console.log('PASS', kind, 'access withdrawn between discovery and invocation');
}
