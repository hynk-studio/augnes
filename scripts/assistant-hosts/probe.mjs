import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {canonicalChildAcceptanceFailure, runCanonicalChild} from '../canonical-child-runner.mjs';
import {availablePort} from '../web-planning-local-runtime.mjs';
import {assignment, lookup, overview, read, submit, withFixture} from './fixture.mjs';

const [peer, ...extra] = process.argv.slice(2);
assert(peer && !extra.length, 'Supply the installed OpenClaw package directory.');
const pkg = JSON.parse(await readFile(path.join(peer, 'package.json'), 'utf8'));
assert.equal(pkg.name, 'openclaw');

await withFixture(async ({root, tls, account, participant, afterNextList, calls}) => {
  for (const [name, endpoint, tools] of [
    ['account', account, [overview]],
    ['participant', participant, [assignment, read, submit, lookup]],
  ]) {
    const cwd = await mkdtemp(path.join(root, 'probe-'));
    const config = path.join(cwd, 'openclaw.json'), port = await availablePort();
    const server = {url: endpoint.url, transport: 'streamable-http',
      headers: {Authorization: 'Bearer ${AUGNES_TEST_ACCESS}'}};
    await writeFile(config, JSON.stringify({
      gateway: {port, mode: 'local'}, plugins: {enabled: false}, mcp: {servers: {[name]: server}},
    }), {mode: 0o600});
    let listed = false, stdout = '', stderr = '';
    afterNextList(() => { listed = true; });
    const bearer = endpoint.provider.token();
    const child = await runCanonicalChild({
      suite: 'assistant-hosts', label: 'openclaw-probe-' + name, log() {}, cwd, timeoutMs: 25000,
      command: process.execPath, args: [path.resolve(peer, 'openclaw.mjs'), 'mcp', 'probe', name, '--json'],
      env: {PATH: process.env.PATH, HOME: cwd, TMPDIR: cwd, OPENCLAW_HOME: cwd, OPENCLAW_CONFIG_PATH: config,
        OPENCLAW_STATE_DIR: cwd, OPENCLAW_GATEWAY_PORT: String(port), NO_PROXY: '127.0.0.1',
        NODE_EXTRA_CA_CERTS: tls.certificate, NO_COLOR: '1', AUGNES_TEST_ACCESS: bearer},
      stdout: {write(chunk) { stdout += chunk; }}, stderr: {write(chunk) { stderr += chunk; }},
    });
    assert(!stdout.includes(bearer) && !stderr.includes(bearer));
    assert.equal(canonicalChildAcceptanceFailure(child, {requireNaturalExit: true}), null);
    const report = JSON.parse(stdout);
    assert(listed && !report.cleanupError);
    assert.equal(report.servers[name].tools, tools.length);
    assert.equal(report.tools.length, tools.length);
    for (const tool of tools) assert.equal(report.tools.filter(id => id.endsWith(tool)).length, 1);
    assert.equal(calls.length, 0);
    console.log('PASS OpenClaw', pkg.version, name, report.tools, 'discovery only');
  }
});
