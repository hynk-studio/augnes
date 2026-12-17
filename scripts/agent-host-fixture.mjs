import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fixtureTLS, listenTLS } from './web-planning-participant-oauth-fixture.mjs';
import { researchFixture, scope, collection } from './web-planning-agent-research-fixture.mjs';

export const adapter = path.resolve(import.meta.dirname, '../apps/augnes_apps/scripts/agent-host-stdio.mjs');

// Present the real bundled recipient on loopback TLS. A separate synthetic
// issuer signs a fresh access token for each client. No email on the agent path.
export async function withAgentHost(root, run) {
  assert(root, 'owned_test_root_required');
  const tls = await fixtureTLS(root);
  let fixture, issue;
  const calls = [];
  const faults = {};
  const listener = await listenTLS(tls, async request => {
    const { pathname } = new URL(request.url);
    const authenticated = pathname.startsWith('/api/');
    assert.equal(request.headers.has('authorization'), authenticated);
    assert(!request.headers.has('cookie') && !request.headers.has('x-web-planning-project'));
    const { method } = request;
    const body = method === 'POST' ? await request.text() : undefined;
    const response = await fixture.server.mf.dispatchFetch(request.url, {
      method, headers: Object.fromEntries(request.headers), body, redirect: 'manual',
    });
    const text = await response.text();
    assert(!/PRIVATE_OWNER_BRIEF|PRIVATE_AUTHOR_CONTEXT|owner-only\.txt|new-owner@example\.test/.test(text));
    calls.push({ pathname, method, status: response.status });
    if (method === 'POST' && response.ok && faults.loseNextReceipt) {
      delete faults.loseNextReceipt;
      return Response.json({ error: 'fixture_receipt_loss' }, { status: 503 });
    }
    return new Response(text, { status: response.status, headers: response.headers });
  });
  try {
    const { origin } = listener;
    fixture = await researchFixture({ directory: path.join(root, 'worker'), origin, onIssuer: sign => { issue = sign; } });
    await fixture.limited();
    const palmer = path.join(root, 'measurements.csv');
    await writeFile(palmer, await fixture.visit('/agentic/penguins.csv'), { flag: 'wx', mode: 0o600 });
    function connection(sub, options = [], overrides = {}) {
      const issuer = 'https://agent-authkit.example.test';
      return { command: process.execPath, args: [adapter, '--origin', origin, '--issuer', issuer, '--registration', sub, ...options],
        env: { NODE_EXTRA_CA_CERTS: tls.certificate, AUGNES_AGENT_ACCESS_TOKEN: issue({ sub, scope, aud: origin + collection, ...overrides }) } };
    }
    await run({ fixture, origin, connection, calls, faults, palmer });
    fixture.check();
  } finally {
    try { await listener.close(); } finally { await fixture?.server.close(); }
    assert.equal(listener.failures.length, 0, listener.failures[0]?.message);
  }
}
