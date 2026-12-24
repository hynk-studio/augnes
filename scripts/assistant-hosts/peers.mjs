import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from '../canonical-child-runner.mjs';
import { approveFixture } from '../web-planning-participant-oauth-fixture.mjs';
import { assignment, checkOverview, lookup, overview, read, submit } from './fixture.mjs';

// Each invocation creates a fresh host process. Only Hermes' private OAuth
// profile survives between calls. Never forward the operator's environment.
export function host(fixture, kind, peer, python, permission = [], recipient) {
  const {root, tls, calls, account, participant} = fixture;
  const openclaw = kind === 'openclaw';
  // The interactive issuer has one user. A second synthetic user receives
  // independently signed credentials for the supplied-bearer client.
  assert(!recipient || openclaw);
  const claims = recipient ? {sub: recipient.user, sid: recipient.consent, augnes_participant: {
    user_id: recipient.user, email: recipient.email, email_verified: true,
  }} : {};
  const permissions = Array.isArray(permission) ? permission : [permission];
  assert(permissions.every(scope => ['augnes:submit-review', 'augnes:read-return'].includes(scope)));
  const credentials = new Map();
  return async (name, args = {}, {expected = 200, logout = false, refusal = 'participation_unavailable'} = {}) => {
    const endpoint = name === overview ? account : participant;
    const {url, issuer, callback, provider} = endpoint;
    const scope = name === overview ? endpoint.scopes[0] : ['augnes:read-request', ...permissions].join(' ');
    if (!credentials.has(url)) credentials.set(url, openclaw ? {bearer: provider.token({scope, ...claims})} :
      {oauth: {client_id: endpoint.clientId, scope, redirect_port: endpoint.port}});
    const cwd = await mkdtemp(path.join(root, kind + '-'));
    const tools = name === overview ? [overview] : [assignment, read,
      ...permissions.map(scope => scope === 'augnes:submit-review' ? submit : lookup)];
    const input = {url, name, args, tools, logout, ...credentials.get(url)};
    await writeFile(path.join(cwd, 'input.json'), JSON.stringify(input), {mode: 0o600});
    const start = calls.length;
    let stderr = '', approval, failure;
    const result = await runCanonicalChild({
      suite: 'assistant-hosts', log() {}, label: kind + '-' + name, cwd, timeoutMs: 35000,
      command: openclaw ? process.execPath : path.resolve(python),
      args: openclaw ? [path.join(import.meta.dirname, 'openclaw.mjs'), path.resolve(peer)] :
        ['-B', path.join(import.meta.dirname, 'hermes.py')],
      env: {PATH: process.env.PATH, HOME: cwd, TMPDIR: cwd, NO_PROXY: '127.0.0.1',
        // Use Hermes' remote-session mode to keep the local consent URL out of the user's browser.
        ...(openclaw ? {NODE_EXTRA_CA_CERTS: tls.certificate, OPENCLAW_HOME: cwd} :
          {SSH_CLIENT: 'local-fixture', PYTHONPATH: path.resolve(peer), HERMES_HOME: path.join(root, kind), SSL_CERT_FILE: tls.certificate})},
      stdout: {write() {}}, stderr: {write(chunk) {
        if (openclaw || approval) return;
        stderr += chunk;
        const login = stderr.match(/https:\/\/127\.0\.0\.1:\d+\/authorize\?[^\s]+\s/)?.[0];
        if (login) approval = approveFixture(new URL(login.trim()), issuer, callback, tls.cert)
          .catch(error => { failure = error; });
      }},
    });
    await approval;
    if (failure) throw failure;
    assert.equal(canonicalChildAcceptanceFailure(result, {requireNaturalExit: true}), null, kind + ' failed at ' + name);
    const output = JSON.parse(await readFile(path.join(cwd, 'output.json'), 'utf8'));
    const events = calls.slice(start);
    assert.equal(events.length, 1, kind + ' sent ' + events.length + ' calls for ' + name);
    const {pathname, name: tool, args: received, tokenIndex, status, withheld, value, error} = events[0];
    assert.equal(pathname, new URL(url).pathname);
    assert.equal(tool, name);
    assert.deepEqual(received, args);
    if (!openclaw) assert(tokenIndex >= 0);
    assert.equal(tokenIndex, openclaw ? -1 : provider.observations.issued.length - 1);
    assert.equal(withheld ? 503 : status, expected);
    console.log(kind, name, withheld ? '200 stored, 503 delivered' : status, openclaw ? 'bearer' : 'oauth-' + tokenIndex);
    if (expected !== 200) {
      if (expected === 503) assert(withheld && status === 200);
      else assert.equal(error, refusal);
      assert(openclaw ? output.failed : output.error);
      return;
    }
    // Compare the host's model-facing data to the exact Worker response.
    if (openclaw) {
      const prefix = 'structuredContent:\n';
      const text = output.content[0].text;
      assert(text.startsWith(prefix));
      const projected = JSON.parse(text.slice(prefix.length)).result;
      assert.deepEqual(projected, value);
      return projected;
    }
    const projected = JSON.parse(output.result);
    assert.deepEqual(projected, value);
    return projected;
  };
}

export async function pages(fixture, invoke, refresh) {
  const first = await invoke(overview);
  const {provider} = fixture.account;
  if (refresh) await provider.waitForExpiry();
  const last = await invoke(overview, {section: 'shared', cursor: first.sections.shared.next}, {logout: refresh});
  if (refresh) {
    const {authorization, code, refresh: rotations} = provider.observations;
    assert.deepEqual([authorization, code, rotations], [1, 1, 1]);
    assert.deepEqual(fixture.calls.map(call => call.tokenIndex), [0, 1]);
  }
  checkOverview(fixture.data, first, last);
}
