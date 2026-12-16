import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { headBinding } from '../apps/web_planning/src/contract.ts';
import { bundleWebPlanning, webRoot } from './build-web-planning.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { participantBindings, participantClient, participantEmail } from './web-planning-participation-checks.mjs';
import { fixtureBetaProject, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';
import { fixtureClientId, fixtureIssuer } from './web-planning-recipient-signin-checks.mjs';
import { authorizationServer, callInspector, clientId, fixtureTLS, inspectorVersion, listenTLS, scope } from './web-planning-participant-oauth-fixture.mjs';

const peer = process.argv[2];
assert(peer && process.argv.length === 3, 'Supply the installed @modelcontextprotocol/inspector@' + inspectorVersion + ' package directory.');
const root = await mkdtemp(path.join(tmpdir(), 'augnes-participant-mcp-'));
const tool = 'augnes_lookup_participant_file_return';
const readRequest = 'augnes_read_participant_request';
const readText = 'augnes_read_participant_text';
const submitReview = 'augnes_submit_participant_review';
const readScope = 'augnes:read-request', submitScope = 'augnes:submit-review';
const selectedText = 'Draft notice\n' + 'é'.repeat(4096) + '\nArrival begins at 18:00.\n';
const endpoint = '/mcp/participant';
const opened = [];

function textFile(text, name = 'notice.txt') {
  const bytes = Buffer.from(text);
  return { name, media_type: 'text/plain', bytes: bytes.length,
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'), data: bytes.toString('base64') };
}

async function requestFile(owner, saved, recipient, files = [textFile('Draft notice.')], indices = [0]) {
  const work = '/api/work/' + saved.work_id;
  const request = await projectOk(owner, work + '/exchanges/save', { kind: 'request', basis: null, expected: headBinding(saved),
    request_key: randomUUID(), message: 'Review the notice.', next_action: '', files });
  const grant = (lifetime = 3600000) => projectOk(owner, work + '/participation/create', { grant_id: randomUUID(), recipient,
    request: request.item.ref, expected: request.head, indices, brief: 'Update the notice.', next_action: 'Return the file.',
    expires: Date.now() + lifetime });
  const invitation = await grant();
  return { work, id: invitation.id, workId: saved.work_id, grant, ref: request.item.ref, head: request.head, expires: invitation.expires };
}

async function seed(worker) {
  const account = await projectSession(worker, 'A');
  const primary = await fixtureBetaProject(worker,'Public');
  const privateProject = await projectOk(account, '/api/projects', projectInput('Private'));
  const owner = await projectSession(worker, 'A', primary.project);
  const first = await requestFile(owner, primary.saved, participantEmail);
  const expiring = await first.grant(5000);
  const draft = await projectOk(owner, '/api/drafts', {});
  const other = await projectOk(owner, '/api/work/' + draft.work_id + '/save', {
    ticket: draft.ticket, definition: { goal: 'A separate notice.', success_criteria: ['Return the review.'], non_goals: [] }, notes: [],
  });
  const second = await requestFile(owner, other.saved, participantEmail,
    [textFile('Owner only.', 'private.txt'), textFile(selectedText)], [1]);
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

async function checkRequestReview({ worker, second, project, metadataUrl, usePublic, usePrivate, provider, inspector, invoke }) {
  const scopes = [scope, readScope, submitScope];
  const bearer = (...allowed) => provider.token({ scope: allowed.join(' ') });
  const full = bearer(...scopes), reader = bearer(readScope);
  const list = async token => {
    const response = await callInspector({ ...inspector, bearer: token });
    return response.tools.map(({ name }) => name).sort();
  };
  const call = async (token, name, args) => {
    const response = await callInspector({ ...inspector, bearer: token, tool: name, args });
    const result = response.structuredContent.result;
    assert.deepEqual(JSON.parse(response.content[0].text), result);
    return result;
  };

  // The operator's lookup-only installation keeps its original surface even if a client obtained more scopes.
  assert.deepEqual(await list(full), [tool]);
  await usePublic('workos-request-review-v1');
  const metadata = await worker.mf.dispatchFetch(metadataUrl);
  assert.equal(metadata.status, 200);
  assert.deepEqual((await metadata.json()).scopes_supported.toSorted(), scopes.toSorted());
  assert.deepEqual(await list(full), [tool, readRequest, readText, submitReview].sort());
  assert.deepEqual(await list(reader), [readRequest, readText].sort());
  assert.deepEqual(await list(bearer(scope)), [tool]);
  assert.deepEqual(await list(bearer(submitScope)), [submitReview]);

  const grant = { grant_id: second.id };
  const assignment = await call(full, readRequest, grant);
  const { data: _data, ...source } = textFile(selectedText);
  assert.deepEqual(assignment.request, { ref: second.ref, message: 'Update the notice.', next_action: 'Return the file.',
    files: [{ index: 1, ...source }] });
  assert.deepEqual(assignment.save_base, second.head);
  assert.equal(assignment.expires, second.expires);
  assert.equal(assignment.can_submit, true);
  const selection = { ...grant, ref: assignment.request.ref, index: 1, digest: source.digest };
  const undisclosed = textFile('Owner only.', 'private.txt');
  const hidden = await invoke(reader, { ...selection, index: 0, digest: undisclosed.digest }, {}, readText);
  assert.equal(hidden.status, 403);
  assert(!(await hidden.text()).includes('Owner only.'));
  const first = await call(reader, readText, selection);
  assert.deepEqual(first.ref, assignment.request.ref);
  assert.equal(first.file.digest, source.digest);
  assert.equal(first.total, source.bytes);
  assert.equal(first.start, 0);
  assert.equal(first.next, first.end);
  assert(first.next > 0 && first.next < first.total);
  const last = await call(reader, readText, { ...selection, offset: first.next });
  assert.equal(last.start, first.next);
  assert.equal(last.next, null);
  assert.equal(last.end, source.bytes);
  assert.equal(first.text + last.text, selectedText);

  const review = '# Review\n\nThe notice confirms that arrival begins at 18:00.\n';
  const body = { ...grant, basis: assignment.request.ref, expected: assignment.save_base, request_key: randomUUID(),
    summary: 'Checked the arrival time.', next_action: 'Confirm the room number.', review };
  const lookup = { ...grant, request_key: body.request_key };
  const unknown = { work_id: second.workId, request_key: body.request_key, outcome: 'unknown' };
  for (const readOnly of [reader, bearer(scope)]) {
    const refused = await invoke(readOnly, body, {}, submitReview);
    assert.equal(refused.status, 403);
    assert.match(refused.headers.get('www-authenticate') ?? '', /augnes:submit-review/);
  }
  assert.deepEqual(await call(full, tool, lookup), unknown);
  const policy=await worker.db.prepare("SELECT * FROM web_planning_beta_policy WHERE profile='free'").first();
  await worker.db.prepare("UPDATE web_planning_beta_policy SET storage_bytes=1,reserve_bytes=0 WHERE profile='free'").run();
  const capped=await invoke(full,body,{},submitReview);
  assert.equal(capped.status,409);
  assert.deepEqual(await capped.json(),{error:'beta_storage_limit'});
  assert.deepEqual(await call(full,tool,lookup),unknown);
  await worker.db.prepare("UPDATE web_planning_beta_policy SET storage_bytes=?,reserve_bytes=? WHERE profile='free'")
    .bind(policy.storage_bytes,policy.reserve_bytes).run();
  const receipt = await call(bearer(submitScope), submitReview, body);
  const artifact = { name: 'review.md', bytes: Buffer.byteLength(review), media_type: 'text/markdown',
    digest: 'sha256:' + createHash('sha256').update(review).digest('hex') };
  assert.deepEqual(receipt, { ...unknown, outcome: 'saved', ref: receipt.ref, artifacts: [artifact] });
  assert.equal(receipt.ref.work_id, second.workId);
  assert.equal(receipt.ref.revision, second.head.revision + 1);
  assert.deepEqual(await call(bearer(scope), tool, lookup), receipt);
  assert.deepEqual(await call(full, submitReview, body), receipt);
  assert.equal((await invoke(full, { ...body, review: 'A different finding.' }, {}, submitReview)).status, 409);
  assert.equal((await invoke(full, { ...body, request_key: randomUUID() }, {}, submitReview)).status, 409);
  assert.equal((await call(full, readRequest, grant)).can_submit, false);
  const savedPage = await call(reader, readText, { ...grant, ref: receipt.ref, index: 0, digest: artifact.digest });
  assert.equal(savedPage.text, review);
  assert.equal(savedPage.next, null);

  await usePrivate();
  const owner = await projectSession(worker, 'A', project);
  const history = await projectOk(owner, second.work + '/exchanges');
  assert.deepEqual(history.items.map(item => item.kind), ['request', 'return']);
  assert.deepEqual(history.decisions, []);
  const returned = history.items[1];
  assert.deepEqual(returned.ref, receipt.ref);
  assert.deepEqual(returned.basis, second.ref);
  assert.equal(returned.contributor.grant_id, second.id);
  assert.equal(returned.message, body.summary);
  assert.equal(returned.next_action, body.next_action);
  assert.equal(await projectOk(owner, returned.files[0].download), review);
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
  assert.deepEqual(document.scopes_supported, [scope]);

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
  await checkRequestReview({ worker, second, project: owner.project, metadataUrl: resource.origin + metadataPath, usePublic, usePrivate,
    provider, invoke, inspector: { packagePath: path.resolve(peer), secretDir: path.join(root, 'review-inspector'), tls, resource: resourceUrl } });
  assert.deepEqual(issuer.failures, []); assert.deepEqual(resource.failures, []);
  console.log('Inspector ' + inspectorVersion + ' completed one PKCE exchange and one rotating refresh in a fresh process. Both read the same committed return. Credential, work and live-grant denials passed.');
  console.log('Scoped Inspector clients discovered the invitation tools, read two evidence pages, submitted review.md once and reopened its bytes. The original owner read the same file with no adoption decision.');
}

try { await check(); }
finally {
  const settled = await Promise.allSettled(opened.reverse().map(server => server.close()));
  await rm(root, { recursive: true, force: true });
  for (const outcome of settled) if (outcome.status === 'rejected') throw outcome.reason;
}
