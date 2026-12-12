import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { assignment, overview, checkOverview, withFixture } from './fixture.mjs';

// A deterministic public client. No vendor application or consent UI participates.
export async function authorize(endpoint, scopes, refuse = false) {
  const {provider, issuer, clientId, callback, url} = endpoint;
  const common = {client_id: clientId, resource: url};
  const verifier = randomBytes(32).toString('base64url'), state = randomUUID();
  const params = new URLSearchParams({...common, response_type: 'code', redirect_uri: callback,
    scope: [...scopes, 'offline_access'].join(' '), state, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url')});
  if (refuse) provider.denyNextConsent();
  const redirect = await provider.handle(new Request(issuer + '/authorize?' + params));
  const location = new URL(redirect.headers.get('location'));
  assert.equal(location.origin + location.pathname, callback);
  assert.equal(location.searchParams.get('state'), state);
  if (refuse) {
    assert.equal(location.searchParams.get('error'), 'access_denied');
    assert(!location.searchParams.has('code'));
    return;
  }
  const exchange = async values => provider.handle(new Request(issuer + '/token',
    {method: 'POST', body: new URLSearchParams({...common, ...values})}));
  const code = await exchange({grant_type: 'authorization_code', redirect_uri: callback,
    code: location.searchParams.get('code'), code_verifier: verifier});
  assert.equal(code.status, 200);
  const tokens = await code.json();
  assert.equal(tokens.scope, scopes.join(' '));
  return {...tokens, refresh: refresh_token => exchange({grant_type: 'refresh_token', refresh_token})};
}

export function rpc(worker, url, bearer, name, args = {}) {
  const version = '2026-07-28', method = name ? 'tools/call' : 'tools/list';
  const _meta = {'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientCapabilities': {}};
  return worker.mf.dispatchFetch(url, {method: 'POST', headers: {
    'content-type': 'application/json', accept: 'application/json, text/event-stream',
    'mcp-protocol-version': version, 'mcp-method': method, ...(name && {'mcp-name': name}),
    ...(bearer && {authorization: 'Bearer ' + bearer}),
  }, body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params: name ? {_meta, name, arguments: args} : {_meta}})});
}

export async function result(response) {
  assert.equal(response.status, 200);
  const body = await response.json();
  assert(!body.error, body.error?.message);
  const actual = body.result.structuredContent.result;
  assert.deepEqual(JSON.parse(body.result.content[0].text), actual);
  return actual;
}

async function contract({worker, data, account, participant}) {
  await authorize(account, account.scopes, true);
  assert.equal(account.provider.observations.issued.length, 0);
  const auth = await authorize(account, account.scopes);
  const reader = await authorize(participant, ['augnes:read-request']);
  const {grant_id} = data;
  const call = (token, args) => rpc(worker, account.url, token, overview, args);
  const request = token => rpc(worker, participant.url, token, assignment, {grant_id});
  const first = await result(await call(auth.access_token));
  assert.equal((await request(auth.access_token)).status, 401);
  assert.equal((await call(reader.access_token)).status, 401);
  assert.deepEqual((await result(await request(reader.access_token))).request.ref, data.basis);
  const next = await auth.refresh(auth.refresh_token);
  assert.equal(next.status, 200);
  const rotated = await next.json();
  assert(rotated.access_token !== auth.access_token && rotated.refresh_token !== auth.refresh_token);
  account.provider.revokeRefreshToken(rotated.refresh_token);
  for (const key of [auth.refresh_token, rotated.refresh_token]) {
    const refused = await auth.refresh(key);
    assert.equal(refused.status, 400);
    assert.equal((await refused.json()).error, 'invalid_grant');
  }
  // Removing refresh permission does not invalidate a signed, unexpired JWT.
  const last = await result(await call(rotated.access_token, {section: 'shared', cursor: first.sections.shared.next}));
  checkOverview(data, first, last);
  await account.provider.waitForExpiry();
  assert.equal((await call(auth.access_token)).status, 401);
  assert.equal((await request(reader.access_token)).status, 200);
}

if (import.meta.main) {
  await withFixture(contract, {firstLifetime: 5});
  console.log('PASS synthetic OAuth denial, audience separation, paged resume across rotation, refresh revocation and access expiry');
}
