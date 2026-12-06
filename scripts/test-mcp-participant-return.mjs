import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hash, headBinding } from '../apps/web_planning/src/contract.ts';
import { bundleWebPlanning, webRoot } from './build-web-planning.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { participantBindings, participantClient, participantEmail } from './web-planning-participation-checks.mjs';
import { projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';
import { fixtureClientId, fixtureIssuer } from './web-planning-recipient-signin-checks.mjs';
import { authorizationServer, callInspector, clientId, fixtureTLS, inspectorVersion, listenTLS, scope } from './web-planning-participant-oauth-fixture.mjs';

const peer = process.argv[2];
assert(peer && process.argv.length === 3, 'Supply the installed @modelcontextprotocol/inspector@' + inspectorVersion + ' package directory.');
const root = await mkdtemp(path.join(tmpdir(), 'augnes-participant-mcp-'));
const tool = 'augnes_lookup_participant_file_return';
const endpoint = '/mcp/participant';
const opened = [];

function textFile(text) {
  const bytes = Buffer.from(text);
  return { name: 'notice.txt', media_type: 'text/plain', bytes: bytes.length,
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'), data: bytes.toString('base64') };
}

async function requestFile(owner, saved, recipient) {
  const work = '/api/work/' + saved.work_id;
  const request = await projectOk(owner, work + '/exchanges/save', { kind: 'request', basis: null, expected: headBinding(saved),
    request_key: randomUUID(), message: 'Review the notice.', next_action: '', files: [textFile('Draft notice.')] });
  const grant = (lifetime = 3600000) => projectOk(owner, work + '/participation/create', { grant_id: randomUUID(), recipient,
    request: request.item.ref, expected: request.head, indices: [0], brief: 'Update the notice.', next_action: 'Return the file.',
    expires: Date.now() + lifetime });
  return { work, id: (await grant()).id, workId: saved.work_id, grant };
}

async function seed(worker) {
  const account = await projectSession(worker, 'A');
  const primary = await projectOk(account, '/api/projects', projectInput('Public'));
  const privateProject = await projectOk(account, '/api/projects', projectInput('Private'));
  // Seed the prior enrollment only. The owner, recipient, invitations, bytes and
  // saved return are exercised through their existing application entry points.
  await worker.db.prepare('INSERT INTO web_planning_beta_author(workspace_id,principal_hash,project_id) VALUES(?,?,?)')
    .bind(primary.project.workspace_id, hash(worker.env.OWNER_EMAIL), primary.project.project_id).run();
  const owner = await projectSession(worker, 'A', primary.project);
  const first = await requestFile(owner, primary.saved, participantEmail);
  const expiring = await first.grant(5000);
  const draft = await projectOk(owner, '/api/drafts', {});
  const other = await projectOk(owner, '/api/work/' + draft.work_id + '/save', {
    ticket: draft.ticket, definition: { goal: 'A separate notice.', success_criteria: ['Return the review.'], non_goals: [] }, notes: [],
  });
  const second = await requestFile(owner, other.saved, participantEmail);
  const privateOwner = await projectSession(worker, 'A', privateProject.project);
  const privateRequest = await requestFile(privateOwner, privateProject.saved, participantEmail);
  const participant = await participantClient(worker, first.id);
  const view = await projectOk(participant, '');
  const key = randomUUID();
  const file = textFile('Reviewed notice.');
  const { data: _bytes, ...metadata } = file;
  const saved = await projectOk(participant, '/save', { project_id: primary.project.project_id, kind: 'return',
    basis: view.items[0].ref, expected: view.head, request_key: key, message: 'Updated the notice.', next_action: 'Review the corrected notice.', files: [file] });
  assert.equal(saved.outcome, 'saved');
  const expected = { outcome: 'saved', work_id: first.workId, request_key: key, artifacts: [metadata], ref: saved.item.ref };
  return { owner, first, second, expiring, privateRequest, key, expected };
}

async function check() {
  const tls = await fixtureTLS(root), provider = authorizationServer(participantEmail);
  const issuer = await listenTLS(tls, request => provider.handle(request));
  opened.push(issuer);
  let worker, firstCall;
  const dispatches = [], metadataPath = '/.well-known/oauth-protected-resource' + endpoint;
  const resource = await listenTLS(tls, async request => {
    const pathname = new URL(request.url).pathname;
    const body = request.method === 'POST' && pathname === endpoint ? await request.clone().json() : null;
    const response = await worker.mf.dispatchFetch(request.url, { method: request.method, headers: request.headers,
      ...(body ? { body: JSON.stringify(body) } : {}) });
    assert(!request.headers.has('Cookie'), 'the remote client must never use the participant browser cookie');
    if (body?.method === 'tools/call' && response.ok && !firstCall) {
      firstCall = { body, headers: Object.fromEntries(Array.from(request.headers).filter(([key]) =>
        !['authorization', 'host', 'connection', 'content-length', 'transfer-encoding'].includes(key))) };
    }
    dispatches.push({ pathname, method: body?.method ?? request.method, status: response.status,
      issuedToken: provider.observations.issued.indexOf((request.headers.get('authorization') ?? '').replace(/^Bearer /, '')) });
    return response;
  });
  opened.push(resource);
  const resourceUrl = resource.origin + endpoint, callback = 'http://127.0.0.1:' + await availablePort() + '/oauth/callback';
  provider.configure({ issuer: issuer.origin, resource: resourceUrl, callback });
  const bindings = { ...participantBindings(), PROJECT_ENTRY_MODE: 'admitted-private-v1', PROJECT_ADMITTED_EMAILS: '[]',
    PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1', PUBLIC_RECIPIENT_ORIGIN: resource.origin, PUBLIC_BETA_MODE: 'capped-email-v1',
    BETA_ENROLLMENT: 'paused', BETA_AUTHOR_LIMIT: '10' };
  worker = await startLocal({ root: path.join(root, 'd1'), bindings });
  opened.push(worker);
  const { owner, first, second, expiring, privateRequest, key, expected } = await seed(worker);
  const grantRows = () => worker.db.prepare('SELECT grant_id FROM web_planning_participation ORDER BY grant_id').all().then(r => r.results);
  const originalGrants = await grantRows();
  const stateBefore = await projectOk(owner, first.work + '/exchanges');
  assert.deepEqual(stateBefore.items.map(item => item.kind), ['request', 'return']);
  const { code } = await bundleWebPlanning(path.join(webRoot, 'src/recipient-worker.ts'), ['workerd']);
  const publicBindings = { ...worker.env, APP_ORIGIN: resource.origin, WORKOS_CLIENT_ID: fixtureClientId, WORKOS_ISSUER: fixtureIssuer,
    WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID(), WORKOS_PARTICIPANT_MCP_ISSUER: issuer.origin,
    WORKOS_PARTICIPANT_MCP_CLIENT_ID: clientId };
  const usePublic = (mode = 'workos-return-read-v1') => worker.setOptions({ script: code, bindings: { ...publicBindings, PARTICIPANT_MCP_MODE: mode },
    outboundService: request => provider.handle(request) });
  const usePrivate = () => worker.setOptions({ script: worker.code, bindings: worker.env });
  await usePublic('');
  assert.equal((await worker.mf.dispatchFetch(resource.origin + metadataPath)).status, 404);
  await usePublic();
  const metadata = await worker.mf.dispatchFetch(resource.origin + metadataPath);
  assert.equal(metadata.status, 200); assert(!metadata.headers.has('set-cookie'));
  const document = await metadata.json();
  assert.equal(document.resource, resourceUrl); assert.deepEqual(document.authorization_servers, [issuer.origin]);
  assert(document.scopes_supported.includes(scope));

  const args = { grant_id: first.id, request_key: key };
  const call = refresh => callInspector({ packagePath: path.resolve(peer), secretDir: path.join(root, 'inspector'), tls, issuer: issuer.origin,
    resource: resourceUrl, callback, args, refresh });
  for (const refresh of [false, true]) {
    if (refresh) await provider.waitForExpiry();
    const reply = await call(refresh);
    assert.deepEqual(reply.structuredContent, { result: expected });
    assert.deepEqual(JSON.parse(reply.content[0].text), expected);
  }
  assert.equal(provider.observations.authorization, 1);
  assert.equal(provider.observations.code, 1);
  assert.equal(provider.observations.refresh, 1);
  assert(provider.observations.keys > 0);
  assert.equal(new Set(provider.observations.issued).size, 2);
  assert(dispatches.some(d => d.pathname === endpoint && d.status === 401));
  assert(dispatches.some(d => d.pathname === metadataPath && d.status === 200));
  assert.deepEqual(dispatches.filter(d => d.method === 'tools/call' && d.status === 200).map(d => d.issuedToken), [0, 1]);
  assert.equal(firstCall.body.params.name, tool);
  assert.equal(firstCall.headers['mcp-protocol-version'], '2026-07-28');
  assert.equal(firstCall.body.params._meta['io.modelcontextprotocol/protocolVersion'], '2026-07-28');
  const invoke = (token, input = args, overrides = {}, name = tool) => {
    const headers = { ...firstCall.headers, ...(token ? { authorization: 'Bearer ' + token } : {}), ...overrides, 'mcp-name': name };
    const body = { ...firstCall.body, params: { ...firstCall.body.params, name, arguments: input } };
    return worker.mf.dispatchFetch(resourceUrl, { method: 'POST', headers, body: JSON.stringify(body) });
  };
  async function denial(response, status, label) {
    const body = await response.text();
    assert.equal(response.status, status, label + ' HTTP ' + response.status);
    assert(!response.headers.has('set-cookie'));
    assert(!body.includes(key) && !body.includes(first.workId) && !body.includes('notice.txt'), label + ' exposed a saved result');
  }
  const now = Math.floor(Date.now() / 1000);
  const foreign = authorizationServer(participantEmail);
  foreign.configure({ issuer: issuer.origin, resource: resourceUrl, callback });
  for (const [label, token] of [
    ['no bearer', null], ['foreign signature', foreign.token()], ['wrong issuer', provider.token({ iss: resource.origin })],
    ['wrong audience', provider.token({ aud: issuer.origin })],
    ['ID token audience', provider.token({ aud: clientId })], ['ID token type', provider.token({}, 'id+jwt')],
    ['wrong OAuth client', provider.token({ client_id: fixtureClientId })], ['agent credential', provider.token({ sub_profile: 'ai_agent' })], ['expired token', provider.token({ iat: now - 60, exp: now - 1 })],
  ]) await denial(await invoke(token), 401, label);
  const insufficient = await invoke(provider.token({ scope: 'augnes:offer' }));
  assert.match(insufficient.headers.get('www-authenticate') ?? '', /insufficient_scope/);
  await denial(insufficient, 403, 'offer scope');
  const valid = provider.observations.issued[1];
  await denial(await invoke(provider.token({ augnes_participant: { user_id: 'user_01JZ0000000000000000000001', email: participantEmail, email_verified: false } })), 403, 'unverified participant identity');
  await denial(await invoke(provider.token({ augnes_participant: { user_id: 'user_other', email: participantEmail, email_verified: true } })), 403, 'unbound verified email claim');
  const other = 'user_01JZ0000000000000000000002';
  await denial(await invoke(provider.token({ sub: other, augnes_participant: { user_id: other, email: 'other@example.test', email_verified: true } })), 403, 'uninvited account');
  await denial(await invoke(valid, { ...args, grant_id: privateRequest.id }), 403, 'private project outside public grant scope');
  assert(expiring.expires <= Date.now());
  await denial(await invoke(valid, { ...args, grant_id: expiring.id }), 403, 'expired invitation');
  await denial(await invoke(valid, args, { cookie: 'irrelevant=fixture' }), 403, 'mixed cookie and bearer');
  const isolated = await invoke(valid, { ...args, grant_id: second.id });
  assert.equal(isolated.status, 200);
  assert.deepEqual((await isolated.json()).result.structuredContent.result, { work_id: second.workId, request_key: key, outcome: 'unknown' });
  await usePrivate();
  assert.deepEqual(await projectOk(owner, first.work + '/exchanges'), stateBefore, 'renewal and read attempts have no application effect');
  assert.deepEqual(await grantRows(), originalGrants, 'renewal never adds a grant');
  await projectOk(owner, first.work + '/participation/revoke', { grant_id: first.id });
  await usePublic();
  await denial(await invoke(valid), 403, 'owner revoked the existing grant');
  assert.deepEqual(await grantRows(), originalGrants, 'renewal and revocation do not create another grant');
  assert.deepEqual(issuer.failures, []); assert.deepEqual(resource.failures, []);
  console.log('Inspector ' + inspectorVersion + ' completed one PKCE exchange and one rotating refresh in a fresh process. Both read the same committed return. Credential, work and live-grant denials passed.');
}

try { await check(); }
finally {
  const settled = await Promise.allSettled(opened.reverse().map(server => server.close()));
  await rm(root, { recursive: true, force: true });
  for (const outcome of settled) if (outcome.status === 'rejected') throw outcome.reason;
}
