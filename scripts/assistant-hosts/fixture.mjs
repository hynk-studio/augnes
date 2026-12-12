import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hash, headBinding } from '../../apps/web_planning/src/contract.ts';
import { bundleWebPlanning, webRoot } from '../build-web-planning.mjs';
import { availablePort, startLocal } from '../web-planning-local-runtime.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from '../web-planning-project-checks.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from '../web-planning-recipient-signin-checks.mjs';
import { authorizationServer, fixtureTLS, listenTLS, subject } from '../web-planning-participant-oauth-fixture.mjs';

export const overview = 'augnes_get_account_overview', assignment = 'augnes_read_participant_request';
export const read = 'augnes_read_participant_text', submit = 'augnes_submit_participant_review';
export const lookup = 'augnes_lookup_participant_file_return';
export const source = 'Start\n' + '검토'.repeat(1500) + '\nDoors open at 18:00.\n';
export const review = '# Review\n\nThe notice says doors open at 18:00.\n';
export const hidden = 'UNSELECTED_OWNER_ONLY';
const file = (name, text) => ({name, media_type: 'text/plain', digest: hash(text),
  bytes: Buffer.byteLength(text), data: Buffer.from(text).toString('base64')});

async function seed(worker) {
  const email = worker.env.LOCAL_PARTICIPANT_LOGIN;
  const project = async (actor, principal) => {
    const session = await projectSession(worker, actor);
    const created = await projectOk(session, '/api/projects', projectInput(actor));
    // Only the prior beta enrollment is seeded directly.
    await worker.db.prepare('INSERT INTO web_planning_beta_author(workspace_id,principal_hash,project_id) VALUES(?,?,?)')
      .bind(created.project.workspace_id, hash(principal), created.project.project_id).run();
    return created;
  };
  const {project: primary, saved} = await project('A', worker.env.OWNER_EMAIL);
  const self = await project('B', email);
  const owner = await projectSession(worker, 'A', primary);
  const expires = Date.now() + 3600000, shares = [];
  for (let i = 0; i < 21; i++) {
    const {id} = await projectOk(owner, '/api/work/' + saved.work_id + '/continuation/create', {
      grant_id: randomUUID(), recipient: email, expected: headBinding(saved), max_updates: i % 2,
      obligation: 'Check item ' + i, expires, confirm: 'share-this-work-history',
    });
    shares.push(id);
  }
  const draft = await projectOk(owner, '/api/drafts', {});
  const work = '/api/work/' + draft.work_id;
  const created = await projectOk(owner, work + '/save', {
    ticket: draft.ticket, definition: {goal: hidden, success_criteria: ['Review notice'], non_goals: []}, notes: [],
  });
  const event = await projectOk(owner, work + '/exchanges/save', {
    expected: headBinding(created.saved), request_key: randomUUID(), kind: 'request', basis: null, message: hidden,
    next_action: '', files: [file('other.txt', hidden), file('notice.txt', source)],
  });
  const invite = await projectOk(owner, work + '/participation/create', {
    grant_id: randomUUID(), recipient: email, expected: event.head, request: event.item.ref,
    indices: [1], brief: 'Check the opening time.', next_action: 'Return a review.', expires,
  });
  return {primary, self, shares: shares.sort(), grant_id: invite.id, basis: event.item.ref, head: event.head, work, email};
}

export async function withFixture(run, {firstLifetime = 300, accountClients, sharedClient = false} = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'augnes-hosts-'));
  const opened = [];
  try {
    const tls = await fixtureTLS(root);
    const listen = async handle => {
      const listener = await listenTLS(tls, handle);
      opened.push(listener);
      return listener.origin;
    };
    const calls = [];
    let loseReceipt = false, afterList;
    const origin = await listen(async request => {
      assert(!request.headers.has('cookie'));
      const pathname = new URL(request.url).pathname;
      assert(/^\/(?:\.well-known\/oauth-protected-resource\/)?mcp\/(account|participant)$/.test(pathname));
      const body = request.body ? await request.text() : undefined;
      const rpc = body && JSON.parse(body);
      const response = await worker.mf.dispatchFetch(request.url, {method: request.method, headers: request.headers, body});
      if (rpc?.method === 'tools/list' && response.ok && afterList) {
        const change = afterList;
        afterList = undefined;
        await change();
      }
      if (rpc?.method !== 'tools/call') return response;
      const {name, arguments: args} = rpc.params;
      assert.equal(request.headers.get('mcp-protocol-version'), '2026-07-28');
      assert.equal(request.headers.get('mcp-name'), name);
      const endpoint = pathname === '/mcp/account' ? account : participant;
      const bearer = request.headers.get('authorization')?.replace(/^Bearer /, '');
      const tokenIndex = endpoint.provider.observations.issued.indexOf(bearer);
      const call = {pathname, name, args: args ?? {}, status: response.status, tokenIndex};
      calls.push(call);
      const payload = await response.clone().json();
      if (loseReceipt && name === submit && response.ok) {
        await response.arrayBuffer();
        assert.equal(payload.result.structuredContent.result.outcome, 'saved');
        loseReceipt = false;
        call.withheld = true;
        // Deliver no receipt after a real commit. The next process must use the original key.
        return new Response(null, {status: 503});
      }
      if (response.ok) {
        assert(!payload.error, payload.error?.message);
        call.value = payload.result.structuredContent.result;
        assert(!JSON.stringify(call.value).includes(hidden));
      } else {
        call.error = payload.error;
      }
      return response;
    });
    const worker = await startLocal({root, seedMapping: false, bindings: {
      ...projectBindings(), PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1', PUBLIC_RECIPIENT_ORIGIN: origin,
      PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'paused', BETA_AUTHOR_LIMIT: '10',
    }});
    opened.push(worker);
    const data = await seed(worker);
    async function endpoint(name, scopes) {
      const url = origin + '/mcp/' + name, clientId = 'client_' + name;
      const provider = authorizationServer(data.email, {
        clientId, scopes, firstKeyDelayMs: 0, firstLifetime: name === 'account' ? firstLifetime : 300,
      });
      const issuer = await listen(provider.handle);
      const port = await availablePort(), callback = 'http://127.0.0.1:' + port + '/callback';
      provider.configure({issuer, resource: url, callback});
      return {url, clientId, scopes, issuer, port, callback, provider};
    }
    const account = await endpoint('account', ['augnes:read-overview']);
    const participant = await endpoint('participant', ['augnes:read-request', 'augnes:submit-review', 'augnes:read-return']);
    const participantClient = sharedClient ? account : participant;
    const {code} = await bundleWebPlanning(path.join(webRoot, 'src/recipient-worker.ts'), ['workerd']);
    const auth = fixtureProvider([[data.email, subject]]);
    const cookiePassword = randomUUID() + randomUUID();
    const usePublic = () => worker.setOptions({script: code, bindings: {
      ...worker.env, APP_ORIGIN: origin, WORKOS_ISSUER: fixtureIssuer, WORKOS_CLIENT_ID: fixtureClientId,
      WORKOS_COOKIE_PASSWORD: cookiePassword, ACCOUNT_MCP_MODE: 'workos-overview-read-v1',
      WORKOS_ACCOUNT_MCP_ISSUER: account.issuer,
      ...(accountClients ? {WORKOS_ACCOUNT_MCP_CLIENTS: JSON.stringify(accountClients)} : {WORKOS_ACCOUNT_MCP_CLIENT_ID: account.clientId}),
      PARTICIPANT_MCP_MODE: 'workos-request-review-v1', WORKOS_PARTICIPANT_MCP_ISSUER: participantClient.issuer,
      WORKOS_PARTICIPANT_MCP_CLIENT_ID: participantClient.clientId,
    }, outboundService: request => {
      const target = new URL(request.url).origin;
      const endpoint = [account, participant].find(item => item.issuer === target);
      return endpoint ? endpoint.provider.handle(request) : auth.fetch(request);
    }});
    const asOwner = async fn => {
      await worker.setOptions({script: worker.code, bindings: worker.env});
      await fn(await projectSession(worker, 'A', data.primary));
      await usePublic();
    };
    await usePublic();
    await run({root, tls, origin, worker, data, account, participant, auth, asOwner, calls,
      afterNextList(change) { afterList = change; },
      withholdReceipt() { loseReceipt = true; }});
    assert(!loseReceipt && !afterList);
  } finally {
    const closed = await Promise.allSettled(opened.map(resource => resource.close()));
    await rm(root, {recursive: true, force: true});
    for (const item of closed) if (item.status === 'rejected') throw item.reason;
    for (const item of opened) if (item.failures?.length) throw item.failures[0];
  }
}

export function checkOverview(data, first, last) {
  assert.equal(first.schema, 'augnes.account-overview.v1');
  const {owned, shared, requests} = first.sections;
  assert.deepEqual(owned.items.map(item => item.project_id), [data.self.project.project_id]);
  assert.equal(owned.items[0].role, 'owner');
  assert.equal(owned.items[0].ref.work_id, data.self.saved.work_id);
  assert.equal(shared.items.length, 20);
  assert.equal(shared.next, data.shares[19]);
  assert.deepEqual(Object.keys(last.sections), ['shared']);
  const tail = last.sections.shared;
  assert.equal(tail.next, null);
  const items = [...shared.items, ...tail.items];
  assert.deepEqual(items.map(item => item.grant_id), data.shares);
  assert.equal(items.filter(item => item.role === 'shared_reader').length, 11);
  assert.equal(items.filter(item => item.role === 'shared_contributor').length, 10);
  for (const item of items) {
    assert.deepEqual(item.actions, item.role === 'shared_reader' ? ['read_work'] : ['read_work', 'add_update']);
  }
  assert.deepEqual(requests.items.map(item => item.grant_id), [data.grant_id]);
  const request = requests.items[0];
  assert.equal(request.role, 'participant');
  assert.equal(request.status, 'accepting_return');
  assert.equal(request.url, '/participate/' + data.grant_id);
  assert.deepEqual(request.ref, data.basis);
  assert.deepEqual(request.actions, ['read_request', 'submit_return']);
  assert(!JSON.stringify([first, last]).includes(hidden));
  return request;
}

export async function webSession({origin, worker, auth, data}) {
  const page = '/account/overview';
  let cookie = '';
  const get = (path, method = 'GET') => worker.mf.dispatchFetch(origin + path, {
    method, redirect: 'manual', headers: {...(cookie && {cookie}), ...(method === 'POST' && {origin})},
  });
  const html = await (await get(page)).text();
  const login = html.match(/<form method="post" action="(\/auth\/login[^"]*)">/)[1];
  const start = await get(login, 'POST');
  assert.equal(start.status, 303);
  const challenge = new URL(start.headers.get('location')).searchParams;
  const code = auth.issue(challenge.get('code_challenge'), data.email);
  cookie = start.headers.getSetCookie()[0].split(';')[0];
  const callback = await get('/auth/callback?' + new URLSearchParams({code, state: challenge.get('state')}));
  assert.equal(callback.status, 303);
  assert.equal(callback.headers.get('location'), page);
  cookie = callback.headers.getSetCookie().find(value => value.startsWith('__Host-augnes-recipient=')).split(';')[0];
  return {
    get, cookie,
    async logout() {
      const response = await get('/auth/logout', 'POST');
      assert.equal(response.status, 303);
      assert(response.headers.getSetCookie().some(value => value.startsWith('__Host-augnes-recipient=') && value.includes('Max-Age=0')));
      cookie = '';
      assert.equal((await get('/api/account/overview')).status, 401);
    },
  };
}
