import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';
import { runCanonicalChild } from './canonical-child-runner.mjs';

export const inspectorVersion = '2.18.0';
export const clientId = 'client_01JZ0000000000000000000001';
export const scope = 'augnes:read-return';
export const subject = 'user_01JZ0000000000000000000001';

export async function fixtureTLS(root) {
  const certificate = path.join(root, 'ca.pem'), key = path.join(root, 'key.pem');
  // The platform TLS verifier used by Hermes on macOS requires a server certificate purpose.
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-keyout', key, '-out', certificate,
    '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1',
    '-addext', 'extendedKeyUsage=serverAuth'], { stdio: 'ignore', timeout: 10000 });
  return { certificate, cert: await readFile(certificate), key: await readFile(key) };
}

// A real loopback TLS listener. The resource listener forwards to the production
// recipient Worker; the separate issuer listener owns its synthetic authorization.
export async function listenTLS(tls, handle) {
  const failures = [];
  const server = https.createServer(tls, async (incoming, outgoing) => {
    try {
      const chunks = [];
      for await (const chunk of incoming) chunks.push(chunk);
      const request = new Request(origin + incoming.url, { method: incoming.method, headers: incoming.headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined });
      const result = await handle(request);
      outgoing.writeHead(result.status, Object.fromEntries(result.headers));
      outgoing.end(Buffer.from(await result.arrayBuffer()));
    } catch (error) { failures.push(error); outgoing.writeHead(500); outgoing.end(); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'https://127.0.0.1:' + server.address().port;
  return { origin, failures, async close() {
    const closed = once(server, 'close');
    server.close(); server.closeAllConnections(); await closed;
  } };
}

// Keep the Inspector's cold-key and short-token cases as defaults. Real host
// runtimes can exercise the normal issuer path independently of those faults.
export function authorizationServer(email, {
  clientId: registeredId = clientId, scopes = [scope], firstKeyDelayMs = 5500, firstLifetime = 10,
} = {}) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'participant-oauth-fixture', alg: 'RS256', use: 'sig' };
  const codes = new Map(), refreshTokens = new Map();
  const observations = { authorization: 0, code: 0, refresh: 0, keys: 0, issued: [] };
  let issuer, resource, callback, deny = false;
  function token(changes = {}, typ = 'JWT') {
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: issuer, aud: resource, azp: registeredId, client_id: registeredId, sub: subject, sid: 'app_consent_01JZ0000000000000000000001',
      scope: scopes.join(' '), iat: now, exp: now + 300, jti: randomUUID(), augnes_participant: { user_id: subject, email, email_verified: true }, ...changes };
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const input = encode({ alg: 'RS256', kid: jwk.kid, typ }) + '.' + encode(claims);
    return input + '.' + sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url');
  }
  function issue(granted) {
    const lifetime = observations.issued.length === 0 ? firstLifetime : 300;
    const expires = Math.floor(Date.now() / 1000) + lifetime;
    const access = token({ exp: expires, scope: granted }), refresh = randomUUID();
    if (!observations.issued.length) observations.firstExpiry = expires;
    observations.issued.push(access);
    refreshTokens.set(refresh, granted);
    return Response.json({ access_token: access, refresh_token: refresh, token_type: 'Bearer', expires_in: lifetime, scope: granted });
  }
  return {
    token, observations,
    denyNextConsent() { deny = true; },
    revokeRefreshToken(value) { assert(refreshTokens.delete(value)); },
    async waitForExpiry() { await delay(Math.max(0, observations.firstExpiry * 1000 - Date.now() + 50)); },
    configure(input) { ({ issuer, resource, callback } = input); },
    async handle(request) {
      const url = new URL(request.url);
      assert.equal(url.origin, issuer);
      assert.equal(request.headers.has('Cookie'), false);
      assert.equal(request.headers.has('Authorization'), false, 'public client and JWKS requests carry no resource bearer');
      if (url.pathname === '/.well-known/oauth-authorization-server' && request.method === 'GET') {
        return Response.json({ issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token',
          jwks_uri: issuer + '/oauth2/jwks', response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'],
          code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: [...scopes, 'offline_access'] });
      }
      if (url.pathname === '/oauth2/jwks' && request.method === 'GET') {
        observations.keys++;
        // Exercise a cold issuer response that exceeds jose's default five-second deadline.
        if (observations.keys === 1 && firstKeyDelayMs) await delay(firstKeyDelayMs);
        return Response.json({ keys: [jwk] });
      }
      if (url.pathname === '/authorize' && request.method === 'GET') {
        const query = url.searchParams;
        assert.equal(query.get('response_type'), 'code');
        assert.equal(query.get('client_id'), registeredId);
        assert.equal(query.get('redirect_uri'), callback);
        assert.equal(query.get('resource'), resource);
        assert.equal(query.get('code_challenge_method'), 'S256');
        assert.match(query.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
        const requested = query.get('scope').split(' ').filter(value => value !== 'offline_access');
        assert(requested.length && requested.every(value => scopes.includes(value)));
        assert(query.get('state'));
        const location = new URL(callback);
        location.searchParams.set('state', query.get('state'));
        if (deny) {
          deny = false;
          location.searchParams.set('error', 'access_denied');
          return Response.redirect(location.href, 302);
        }
        const code = randomUUID();
        codes.set(code, { challenge: query.get('code_challenge'), granted: requested.join(' ') });
        location.searchParams.set('code', code);
        observations.authorization++;
        return Response.redirect(location.href, 302);
      }
      if (url.pathname === '/token' && request.method === 'POST') {
        const form = new URLSearchParams(await request.text());
        assert.equal(form.get('client_id'), registeredId);
        assert.equal(form.get('resource'), resource);
        if (form.get('grant_type') === 'authorization_code') {
          assert.equal(form.get('redirect_uri'), callback);
          const code = form.get('code'), grant = codes.get(code);
          assert(grant && codes.delete(code));
          assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'), grant.challenge);
          observations.code++;
          return issue(grant.granted);
        } else {
          assert.equal(form.get('grant_type'), 'refresh_token');
          const key = form.get('refresh_token'), granted = refreshTokens.get(key);
          if (!refreshTokens.delete(key)) return Response.json({error: 'invalid_grant'}, {status: 400});
          observations.refresh++;
          return issue(granted);
        }
      }
      return new Response(null, { status: 404 });
    },
  };
}

export async function approveFixture(url, issuer, callback, ca) {
  assert.equal(url.origin, issuer);
  const location = await new Promise((resolve, reject) => {
    const req = https.get(url, { ca, timeout: 4000 }, response => {
      response.resume();
      if (response.statusCode !== 302) reject(new Error('Fixture authorization refused: ' + response.statusCode));
      else resolve(new URL(response.headers.location));
    });
    req.once('error', reject); req.on('timeout', () => req.destroy(new Error('fixture_consent_timeout')));
  });
  assert.equal(location.origin + location.pathname, callback);
  // Inspector can finish its first protected request before replying to the browser callback.
  const received = await fetch(location, { signal: AbortSignal.timeout(12_000), redirect: 'manual' });
  assert.equal(received.status, 200);
  await received.arrayBuffer();
}

// Inspector obtains both tokens itself. Only terminal interaction and the
// resource owner's consent are simulated. The CLI's navigation hook prints
// its authorization URL, and its real callback listener receives the redirect.
export async function callInspector({ packagePath, secretDir, tls, issuer, resource, callback, args, refresh,
  tool = 'augnes_lookup_participant_file_return', bearer }) {
  const pkg = JSON.parse(await readFile(path.join(packagePath, 'package.json'), 'utf8'));
  assert.equal(pkg.name, '@modelcontextprotocol/inspector');
  assert.equal(pkg.version, inspectorVersion);
  const entry = path.join(packagePath, 'clients/cli/build/index.js');
  const tty = 'data:text/javascript,' + encodeURIComponent("Object.defineProperty(process.stderr, 'isTTY', {value:true})");
  let stdout = '', stderr = '', approval, consentError;
  const method = args === undefined ? ['--method', 'tools/list'] :
    ['--method', 'tools/call', '--tool-name', tool, '--tool-args-json', JSON.stringify(args)];
  const auth = bearer ? ['--header', 'Authorization: Bearer ' + bearer, '--stored-auth-only'] :
    ['--client-id', clientId, '--callback-url', callback, ...(refresh ? ['--stored-auth-only'] : [])];
  const child = await runCanonicalChild({
    suite: 'mcp-participant', label: bearer ? 'inspector-review' : refresh ? 'inspector-refresh' : 'inspector-pkce',
    command: process.execPath, args: ['--import', tty, entry, '--transport', 'http', '--protocol-era', 'modern',
      '--server-url', resource, '--format', 'json', ...auth, ...method], timeoutMs: 30000,
    env: { PATH: process.env.PATH, ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      NODE_EXTRA_CA_CERTS: tls.certificate, NO_COLOR: '1', MCP_AUTO_OPEN_ENABLED: 'false', MCP_STORAGE_DIR: secretDir,
      MCP_INSPECTOR_SECRET_STORE: 'file', MCP_INSPECTOR_PERSIST_TOKENS: 'all' },
    stdout: { write: chunk => { stdout += chunk; } },
    stderr: { write: chunk => {
      stderr += chunk;
      const url = stderr.match(/https:\/\/127\.0\.0\.1:\d+\/authorize\?[^\s\u001b\u0007]+/)?.[0];
      if (!bearer && !refresh && !approval && url) approval = approveFixture(new URL(url), issuer, callback, tls.cert).catch(error => { consentError = error; });
    } },
  });
  await approval;
  if (consentError) throw consentError;
  assert.equal(child.exit_code, 0, stderr.replace(/https?:\/\/\S+/g, '[fixture URL]'));
  assert(!child.timed_out && child.streams_closed && child.cleanup_completed && child.remaining_owned_processes === 0);
  return JSON.parse(stdout).result;
}
