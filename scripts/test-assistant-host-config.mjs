import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { prepareHostConfig, hostConfig } from './assistant-host-config.mjs';
import { runCanonicalChild, canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';
import { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } from './canonical-test-environment.mjs';

const owner = createCanonicalTestResourceRoot('ag-resource-test-');
const cwd = owner.root;
const origin = 'https://work.example.test';
const privateValue = 'unrelated setup value';
const setup = path.join(cwd, 'selected work.json');
const selection = {
  format: 'augnes_web_file_task.v1', origin, workspace_id: randomUUID(), project_id: randomUUID(),
  work_id: randomUUID(), extra: privateValue,
};
const input = JSON.stringify(selection);
const sha = 'sha256:' + createHash('sha256').update(input).digest('hex');
const generate = host => prepareHostConfig([host, setup, origin]);

async function launch(command, args, env, failure) {
  let stdout = '', stderr = '';
  const result = await runCanonicalChild({
    suite: 'assistant-hosts', label: 'pinned-setup', cwd, command, args, timeoutMs: 10000, log() {},
    env: { PATH: process.env.PATH, HOME: cwd, ...env },
    stdout: {write(chunk) { stdout += chunk; }}, stderr: {write(chunk) { stderr += chunk; }},
  });
  assert(!(stdout + stderr).includes(privateValue));
  if (failure) {
    assert.equal(result.exit_code, 1);
    assert.match(stderr, failure);
    assert.equal(stdout, '');
  } else assert.equal(canonicalChildAcceptanceFailure(result, {requireNaturalExit: true}), null, stderr);
  return stdout;
}

try {
  await writeFile(setup, input, {flag: 'wx', mode: 0o600});
  const {command, args, env} = generate('claude-code').mcpServers.augnes;
  assert.equal(command, realpathSync(process.execPath));
  assert.deepEqual(args, [realpathSync(path.join(import.meta.dirname, '../apps/augnes_apps/scripts/file-review-stdio.mjs')),
    realpathSync(setup), '--setup-sha256', sha]);
  assert.deepEqual(env, {AUGNES_WEB_ORIGIN: origin});
  const server = {command, args, env};
  for (const name of ['cursor', 'antigravity']) assert.deepEqual(generate(name), {mcpServers: {augnes: server}});
  assert.deepEqual(generate('pi').mcpServers.augnes, {...server, exposure: 'direct'});
  assert.deepEqual(generate('openclaw'), {mcp: {servers: {augnes: {transport: 'stdio', ...server}}}});
  assert.deepEqual(generate('hermes'), {mcp_servers: {augnes: server}});
  assert.deepEqual(generate('copilot').mcpServers.augnes, {...server, type: 'local', tools: ['*']});
  assert.deepEqual(generate('cline').mcpServers.augnes.transport, {...server, type: 'stdio'});
  const local = {type: 'local', command: [command, ...args], environment: env};
  assert.deepEqual(generate('opencode').mcp, {augnes: local});
  assert.deepEqual(generate('opencode-v2').mcp, {servers: {augnes: local}});
  const codex = generate('codex');
  assert.deepEqual(JSON.parse(codex.match(/^args = (.*)$/m)[1]), args);
  assert.equal(JSON.parse(codex.match(/^command = (.*)$/m)[1]), command);
  assert.equal(JSON.parse(codex.match(/^AUGNES_WEB_ORIGIN = (.*)$/m)[1]), origin);
  assert(!codex.includes(privateValue));
  const cli = path.join(import.meta.dirname, 'assistant-host-config.mjs');
  for (const host of ['pi', 'openclaw', 'hermes'])
    assert.deepEqual(JSON.parse(await launch(command, [cli, host, setup, origin], {})), generate(host));
  // The independent server receives its credentials inside the launcher.
  // Preparation prints only the executable path and never invokes it.
  const launcher = path.join(cwd, 'private launcher');
  await writeFile(launcher, '#!/bin/sh\necho "' + privateValue + '" > unexpected-launch\n', { flag: 'wx', mode: 0o700 });
  const standalone = { command: realpathSync(launcher), args: [], env: {} };
  const config = name => prepareHostConfig([name, '--agent-launcher', launcher]);
  for (const name of ['cursor', 'antigravity', 'claude-code']) assert.deepEqual(config(name).mcpServers.augnes, standalone);
  assert.deepEqual(config('pi').mcpServers.augnes, { ...standalone, exposure: 'direct' });
  assert.deepEqual(config('openclaw').mcp.servers.augnes, { ...standalone, transport: 'stdio' });
  assert.deepEqual(config('hermes').mcp_servers.augnes, standalone);
  assert.deepEqual(config('copilot').mcpServers.augnes, { ...standalone, type: 'local', tools: ['*'] });
  assert.deepEqual(config('cline').mcpServers.augnes.transport, { ...standalone, type: 'stdio' });
  const opencode = { type: 'local', command: [standalone.command], environment: {} };
  assert.deepEqual(config('opencode').mcp.augnes, opencode);
  assert.deepEqual(config('opencode-v2').mcp.servers.augnes, opencode);
  const noLogin = { AUGNES_AGENT_ACCESS_TOKEN: privateValue, AUGNES_WEB_ORIGIN: origin };
  const toml = await launch(command, [cli, 'codex', '--agent-launcher', launcher], noLogin);
  assert.equal(toml, config('codex'));
  assert.deepEqual(toml.trim().split('\n'), ['[mcp_servers.augnes]', 'command = ' + JSON.stringify(standalone.command), 'args = []']);
  assert.deepEqual(JSON.parse(await launch(command, [cli, 'pi', '--agent-launcher', launcher], noLogin)), config('pi'));
  for (const invalid of ['relative', cwd, path.join(cwd, 'absent')])
    assert.throws(() => prepareHostConfig(['pi', '--agent-launcher', invalid]), /executable/);
  if (process.platform !== 'win32') assert.throws(() => prepareHostConfig(['pi', '--agent-launcher', setup]), /executable/);
  await launch(command, [cli, 'pi', '--agent-launcher', launcher, '--read-only'], noLogin, /Usage/);
  const restricted = [...args, '--read-only'];
  for (const host of ['pi', 'openclaw', 'hermes', 'codex', 'opencode', 'opencode-v2', 'copilot',
    'claude-code', 'cline', 'cursor', 'antigravity']) {
    assert.deepEqual(prepareHostConfig([host, setup, origin, '--read-only']),
      hostConfig(host, {...server, args: restricted}));
  }
  assert.deepEqual(JSON.parse(await launch(command, [cli, 'pi', setup, origin, '--read-only'], {}))
    .mcpServers.augnes.args, restricted);
  assert.throws(() => prepareHostConfig(['pi', setup, origin, '--read-only', '--read-only']), /Usage/);
  await launch(command, [cli, 'pi', setup, 'https://another.example.test'], {}, /does not match/);
  assert.throws(() => generate('missing'), /Usage/);
  assert.throws(() => prepareHostConfig(['pi', setup, origin, 'ignored']), /Usage/);
  for (const unsafe of ['\x00', '\n', '${HOME}', '{file:private}', '{env:PRIVATE}'])
    assert.throws(() => hostConfig('opencode', {...server, args: [unsafe]}), /placeholders/);
  await launch(command, args, env);
  await launch(command, [...args, '--images'], env);
  await launch(command, restricted, env);
  await launch(command, [...restricted, '--images'], env);
  await launch(command, [...args, '--images', '--read-only'], env);
  await launch(command, [...restricted, '--read-only'], env, /Supply/);
  await launch(command, [...restricted, '--write'], env, /Supply/);
  await launch(command, args.slice(0, -1), env, /Supply/);
  await launch(command, [...args, '--unexpected'], env, /Supply/);

  // A replacement remains a valid selection on the same site. The previous
  // host must refuse it on the next start, before connecting or offering tools.
  const participant = { ...selection, format: 'augnes_web_participation.v1', grant_id: randomUUID(),
    request: {work_id: selection.work_id, revision: 2, fingerprint: sha} };
  await writeFile(setup, JSON.stringify(participant));
  await launch(command, args, env, /Task setup changed/);
  await launch(command, restricted, env, /Task setup changed/);
  const rebound = generate('pi').mcpServers.augnes;
  assert.notEqual(rebound.args.at(-1), sha);
  assert.deepEqual(generate('openclaw').mcp.servers.augnes.args, rebound.args);
  assert.deepEqual(generate('hermes').mcp_servers.augnes.args, rebound.args);
  await launch(command, rebound.args, rebound.env);
  await writeFile(setup, JSON.stringify({...participant, work_id: randomUUID()}));
  assert.throws(() => generate('claude-code'), {code: 'invalid_participant_setup'});
  assert.deepEqual((await readdir(cwd)).sort(), [path.basename(setup), path.basename(launcher)].sort());
  assert.equal(JSON.parse(await readFile(setup, 'utf8')).extra, privateValue);
} finally {
  assert(cleanupCanonicalTestResources([owner]).every(resource => resource.completed));
}
console.log('PASS private host fragments, scoped setup, restart binding and refusal before login');
