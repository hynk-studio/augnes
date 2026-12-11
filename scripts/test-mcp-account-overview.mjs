import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hash } from '../apps/web_planning/src/contract.ts';
import { bundleWebPlanning, webRoot } from './build-web-planning.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';
import { authorizationServer, callInspector, fixtureTLS, inspectorVersion, listenTLS } from './web-planning-participant-oauth-fixture.mjs';

const peer = process.argv[2];
assert(peer && process.argv.length === 3, 'Supply the installed @modelcontextprotocol/inspector@' + inspectorVersion + ' package directory.');
const endpoint = '/mcp/account', metadata = '/.well-known/oauth-protected-resource' + endpoint;
const scope = 'augnes:read-overview', clientId = 'client_accountoverview', issuer = 'https://account-issuer.example.test';
const tool = 'augnes_get_account_overview';

async function browserOverview(worker, origin, auth, email) {
  const get = (path, init) => worker.mf.dispatchFetch(origin + path, init);
  const page = '/account/overview?section=owned', api = '/api/account/overview';
  assert.equal((await get(api)).status, 401);
  const prompt = await get(page);
  assert.equal(prompt.status, 200);
  const action = (await prompt.text()).match(/<form method="post" action="(\/auth\/login[^"]*)">/)?.[1];
  assert(action);
  const start = await get(action, {method: 'POST', headers: {origin}, redirect: 'manual'});
  assert.equal(start.status, 303);
  const challenge = new URL(start.headers.get('location')).searchParams;
  const code = auth.issue(challenge.get('code_challenge'), email);
  const signedIn = await get('/auth/callback?' + new URLSearchParams({code, state: challenge.get('state')}), {
    redirect: 'manual', headers: {cookie: start.headers.getSetCookie()[0].split(';')[0]},
  });
  assert.equal(signedIn.status, 303);
  assert.equal(signedIn.headers.get('location'), page);
  const cookie = signedIn.headers.getSetCookie().find(value => value.startsWith('__Host-augnes-recipient=')).split(';')[0];
  const view = await get(api, {headers: {cookie}});
  assert.equal(view.status, 200);
  return view.json();
}

const root = await mkdtemp(path.join(tmpdir(), 'augnes-account-mcp-'));
let worker, resource;
try {
  const tls = await fixtureTLS(root);
  resource = await listenTLS(tls, async request => {
    assert.equal(request.headers.has('cookie'), false);
    return worker.mf.dispatchFetch(request.url, {method: request.method, headers: request.headers,
      ...(request.body ? {body: await request.text()} : {})});
  });
  const url = resource.origin + endpoint;
  worker = await startLocal({root: path.join(root, 'd1'), bindings: {
    ...projectBindings(), PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1', PUBLIC_RECIPIENT_ORIGIN: resource.origin,
    PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'paused', BETA_AUTHOR_LIMIT: '10',
  }});
  const owner = await projectSession(worker, 'A');
  const {project} = await projectOk(owner, '/api/projects', projectInput('Visible'));
  const {project: privateProject} = await projectOk(owner, '/api/projects', projectInput('Private ingress'));
  await worker.db.prepare('INSERT INTO web_planning_beta_author(workspace_id,principal_hash,project_id) VALUES(?,?,?)')
    .bind(project.workspace_id, hash(worker.env.OWNER_EMAIL), project.project_id).run();
  const {code} = await bundleWebPlanning(path.join(webRoot, 'src/recipient-worker.ts'), ['workerd']);
  const auth = fixtureProvider(), provider = authorizationServer(worker.env.OWNER_EMAIL);
  provider.configure({issuer, resource: url});
  const bindings = {...worker.env, APP_ORIGIN: resource.origin, WORKOS_ISSUER: fixtureIssuer, WORKOS_CLIENT_ID: fixtureClientId,
    WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID(), WORKOS_ACCOUNT_MCP_ISSUER: issuer, WORKOS_ACCOUNT_MCP_CLIENT_ID: clientId};
  const selectProfile = mode => worker.setOptions({script: code, bindings: {...bindings, ACCOUNT_MCP_MODE: mode},
    outboundService: request => new URL(request.url).origin === issuer ? provider.handle(request) : auth.fetch(request)});
  await selectProfile('');
  assert.equal((await worker.mf.dispatchFetch(resource.origin + metadata)).status, 404);
  await selectProfile('workos-overview-read-v1');
  const discovery = await worker.mf.dispatchFetch(resource.origin + metadata);
  assert.equal(discovery.status, 200);
  assert.deepEqual(await discovery.json(), {resource: url, authorization_servers: [issuer], scopes_supported: [scope], bearer_methods_supported: ['header']});
  const expected = await browserOverview(worker, resource.origin, auth, worker.env.OWNER_EMAIL);
  assert.deepEqual(expected.sections.owned.items.map(row => row.title), [project.name]);
  assert(!JSON.stringify(expected).includes(privateProject.name));

  const bearer = (overrides = {}) => provider.token({scope, client_id: clientId, ...overrides});
  const challenge = token => worker.mf.dispatchFetch(url, {method: 'POST', headers: token ? {Authorization: 'Bearer ' + token} : {}});
  const missing = await challenge();
  assert.equal(missing.status, 401);
  assert(missing.headers.get('www-authenticate').includes(resource.origin + metadata));
  assert.equal((await challenge(bearer({aud: resource.origin + '/mcp/participant'}))).status, 401);
  assert.equal((await challenge(bearer({client_id: fixtureClientId}))).status, 401);
  assert.equal((await challenge(bearer({scope: 'augnes:read-request'}))).status, 403);
  const inspector = {packagePath: path.resolve(peer), secretDir: path.join(root, 'inspector'), tls, resource: url, bearer: bearer(), tool};
  const listed = await callInspector(inspector);
  assert.deepEqual(listed.tools.map(entry => entry.name), [tool]);
  assert.equal(listed.tools[0].annotations.readOnlyHint, true);
  const call = async (args, token = inspector.bearer) => {
    const response = await callInspector({...inspector, args, bearer: token});
    assert.deepEqual(response.structuredContent.result, JSON.parse(response.content[0].text));
    return response.structuredContent.result;
  };
  assert.deepEqual(await call({}), expected);
  const owned = await call({section: 'owned'});
  assert.deepEqual(owned.sections, {owned: expected.sections.owned});
  const subject = 'user_otherfixture';
  const other = await call({}, bearer({sub: subject, augnes_participant: {user_id: subject, email: 'other-account@example.test', email_verified: true}}));
  assert.equal(other.sections.owned.items.length, 0);
  assert(!JSON.stringify(other).includes(project.name));
  assert.deepEqual(resource.failures, []);
  console.log('Inspector ' + inspectorVersion + ' reopened the signed-in browser account overview with an independently scoped bearer. Private-ingress projects and the other account stayed isolated.');
} finally {
  try { await resource?.close(); }
  finally { try { await worker?.close(); } finally { await rm(root, {recursive: true, force: true}); } }
}
