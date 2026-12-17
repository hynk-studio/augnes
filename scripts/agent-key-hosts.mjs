import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { withKeyBroker } from '../apps/augnes_apps/scripts/agent-key-broker.mjs';
import { macClient, confirmKeyChange } from '../apps/augnes_apps/scripts/agent-key-client.mjs';
import { fixtureTLS, listenTLS } from './web-planning-participant-oauth-fixture.mjs';
import { article, fixture, root, selection, softwareKey, windowFor } from './agent-key-fixture.mjs';

const [mode, executable, pi, openclaw] = process.argv.slice(2);
const device = mode === 'mac';
const require = createRequire(path.resolve('apps/augnes_apps/package.json'));
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const oauth = await import(require.resolve('oauth4webapi'));
const tools = [
  'my_projects',
  'read_project',
  'list_project_work',
  'project_history',
  'prepare_project',
  'prepare_revision',
  'confirm_operation',
];
const tls = await fixtureTLS(root);
const redactions = new Set();
const fingerprint = (bytes) => createHash('sha256').update(bytes).digest('hex');
function safe(text) {
  assert(
    !/\beyJ[\w-]+\.[\w-]+\.[\w-]+|signing\.handle|BEGIN [\w ]*PRIVATE KEY/.test(text),
    'Unexpected signing data in projection.'
  );
  for (const match of text.matchAll(/[A-Za-z0-9_-]{43}/g))
    assert(!redactions.has(fingerprint(match[0])), 'Credential in projection.');
}
const profiles = [];
async function client(index, create = false) {
  if (!device) {
    if (create) {
      const { jwk, privateKey } = await softwareKey();
      profiles.push({ jwk, authenticate: oauth.PrivateKeyJwt({ key: privateKey, kid: jwk.kid }) });
    }
    return profiles[index];
  }
  const directory = path.join(root, 'profile-' + index);
  if (create) await mkdir(directory, { mode: 0o700 });
  const signer = macClient({ directory, executable }, create);
  if (create) {
    assert.equal((await stat(path.join(directory, 'signing.handle'))).mode & 0o777, 0o600);
    assert.throws(
      () => macClient({ directory, executable }, true),
      (err) => err.info?.code === 'signer_unavailable'
    );
    profiles.push(signer);
  }
  assert.deepEqual(profiles[index].jwk, signer.jwk);
  return signer;
}

async function sdk(connection, flow) {
  const client = new Client({ name: 'isolated-key-client', version: '1' });
  const transport = new StdioClientTransport({ ...connection, cwd: root, stderr: 'pipe' });
  try {
    await client.connect(transport, { timeout: 10000 });
    assert.deepEqual((await client.listTools()).tools.map((t) => t.name).sort(), [...tools].sort());
    let state = flow.next();
    while (!state.done) {
      const [name, args] = state.value;
      const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 20000 });
      safe(JSON.stringify(result));
      const data = JSON.parse(result.content[0].text);
      if (
        result.isError &&
        !['material_revoked', 'key_not_active', 'participation_frozen', 'project_access_denied'].includes(data.code)
      )
        throw new Error('Tool refusal: ' + data.code);
      state = flow.next(data);
    }
    return state.value;
  } finally {
    await client.close();
  }
}
function* create() {
  const empty = yield ['my_projects', {}];
  assert.equal(empty.subject.participant_id, null);
  const preview = yield ['prepare_project', { create_ref: empty.create_ref, name: 'Synthetic sample', ...article }];
  const receipt = yield ['confirm_operation', { confirmation: preview.confirmation, view: 'receipt' }];
  assert.equal(receipt.outcome, 'saved');
  assert.equal(receipt.result.saved.revision, 1);
  return receipt.result;
}
const later = 'Recheck the two missing rows before interpreting the comparison.';
function* resume(write) {
  // Neither the previous project ID nor a transcript is given to this host.
  const list = yield ['my_projects', {}];
  assert.equal(list.projects.length, 1);
  const { project_id } = list.projects[0];
  const read = yield ['read_project', { project_id, view: 'notes' }];
  const { head, original, subject } = read;
  assert.equal(subject.participant_id, list.subject.participant_id);
  assert.equal(original.revision, 1);
  assert.equal(head.revision, write ? 1 : 2);
  const note = (label) => head.sources.find((n) => n.why_included === label);
  const evidence = note('Unclassified / needs review');
  assert.equal(evidence.source, article.evidence.source);
  assert.equal(evidence.bounded_summary, article.evidence.text);
  assert.equal(note('Next check').bounded_summary, write ? article.next_action : later);
  assert(!subject.authentication);
  if (!write) return { subject, saved: head };
  const preview = yield ['prepare_revision', { work_ref: read.work_ref, ...article, next_action: later }];
  const receipt = yield ['confirm_operation', { confirmation: preview.confirmation, view: 'receipt' }];
  assert.equal(receipt.outcome, 'saved');
  assert.equal(receipt.result.saved.revision, 2);
  return receipt.result;
}
function* withheld(reason, next) {
  const denied = yield ['my_projects', {}];
  assert.equal(denied.code, reason);
  assert.match(denied.next, next);
  assert(!denied.projects);
  console.log('PASS guidance for', reason);
}

let f;
const listener = await listenTLS(tls, async (request) => {
  const body = request.method === 'POST' ? await request.text() : undefined;
  assert(!request.headers.has('cookie'));
  const response = await f.dispatch(
    request.url,
    { method: request.method, headers: Object.fromEntries(request.headers), body },
    new URL(request.url).pathname
  );
  const text = await response.text();
  if (response.ok && request.url.endsWith('/oauth/agent-keys')) {
    const token = JSON.parse(text).access_token;
    redactions.add(fingerprint(token));
  } else safe(text);
  return new Response(text, { status: response.status, headers: response.headers });
});
try {
  const { origin } = listener;
  f = await fixture('host', { origin });
  for (let i = 0; i < 3; i++) await client(i, true);
  const keys = profiles.map((k) => k.jwk);
  assert.equal(new Set(keys.map((k) => k.kid)).size, 3);
  console.log(
    'PASS ' +
      (device
        ? 'CryptoKit Secure Enclave: three fresh profiles, exclusive creation, owner-only handles.'
        : 'WebCrypto: three distinct non-extractable P-256 keys.')
  );
  const p = selection(origin, keys);
  await f.configure(p);
  const profile = async (index) => ({
    origin,
    certificate: tls.cert,
    signer: await client(index),
    write: true,
    participant: p.binding?.participant_id,
  });
  async function session(host, index, flow) {
    const result = await withKeyBroker(root, await profile(index), async (connection) => {
      assert.deepEqual(connection.env, {});
      assert.equal(connection.args.length, 2);
      if (!device || host === 'sdk') return sdk(connection, flow);
      const { runPeer } = await import('./agent-key-peer.mjs');
      return runPeer({ root, host, pi, openclaw, connection, flow, tools, safe });
    });
    console.log(
      'PASS ' +
        (device ? host : 'MCP SDK') +
        ' session: ' +
        (result ? 'revision ' + result.saved.revision : 'access withheld with guidance')
    );
    return result;
  }
  const created = await session('pi', 0, create());
  const id = created.subject.participant_id;
  p.binding = { participant_id: id, active: p.initial, standby: null, version: 0 };
  await f.configure(p);
  const edited = await session('openclaw', 0, resume(true));
  const reopened = await session('pi', 0, resume(false));
  async function snapshot() {
    return f.server.db
      .prepare(
        `SELECT participant_id,control_version,calls,
      (SELECT count(*) FROM web_planning_beta_author) AS seats,
      (SELECT count(*) FROM web_planning_agent_owner) AS owners,
      (SELECT count(*) FROM web_planning_beta_projects) AS projects,
      (SELECT count(*) FROM web_planning_revision) AS revisions FROM web_planning_agent_connection`
      )
      .first();
  }
  const before = await snapshot();
  assert.deepEqual(before, {
    participant_id: id,
    control_version: 0,
    calls: 6,
    seats: 1,
    owners: 1,
    projects: 1,
    revisions: 2,
  });
  for (const [action, index] of [
    ['enroll', 1],
    ['replace', 2],
    ['recover', 1],
  ]) {
    const target = keys[index].kid;
    const operation = windowFor(p.binding, action, target);
    await f.configure(p, operation);
    if (action !== 'recover') await confirmKeyChange(await profile(0), operation, 'authorize');
    const receipt = await confirmKeyChange(
      await profile(index),
      operation,
      action === 'recover' ? 'recover' : 'accept'
    );
    p.binding.version = receipt.version;
    if (action === 'enroll') p.binding.standby = target;
    else p.binding.active = target;
    if (action === 'recover') p.binding.standby = null;
    assert.deepEqual(await snapshot(), { ...before, control_version: p.binding.version });
  }
  await f.configure(p);
  const recovered = await session('openclaw', 1, resume(false));
  for (const r of [edited, reopened, recovered]) {
    assert.equal(r.subject.participant_id, id);
    assert.equal(r.saved.project_id, created.saved.project_id);
    assert.equal(r.saved.work_id, created.saved.work_id);
    assert.equal(r.saved.fingerprint, edited.saved.fingerprint);
  }
  await session('sdk', 0, withheld('key_not_active', /active credential/));
  await f.configure({ ...p, projects: 'none' });
  await session('sdk', 1, withheld('project_access_denied', /project permission/));
  await f.configure({ ...p, participation: 'frozen' });
  await session('sdk', 1, withheld('participation_frozen', /Preserve the project/));
  await f.configure({ ...p, material: { ...p.material, status: 'revoked' } });
  await session('sdk', 1, withheld('material_revoked', /Stop using/));
  assert.deepEqual(await snapshot(), { ...before, control_version: 3, calls: 8 });
  assert.equal(f.provider.keyReads, 0);
  assert.equal(listener.failures.length, 0);
  console.log(
    'PASS same participant, seat, work and project. v0/6 calls → v3/6 calls → 8 after recovery reads. Two revisions. No credential in observed tool or model traffic.'
  );
  console.log(
    'B5_HOST ' +
      JSON.stringify({
        device,
        participant: fingerprint(id),
        project: fingerprint(created.saved.project_id),
        first: created.saved.fingerprint,
        latest: edited.saved.fingerprint,
        statements: Math.max(...f.metrics.map((m) => m.statements)),
        exchanges: redactions.size,
        requests: f.metrics.map(({ operation, status }) => [operation.replace(/[a-f0-9-]{36}/g, 'id'), status]),
      })
  );
} finally {
  try {
    await listener.close();
  } finally {
    await f?.close();
  }
}
