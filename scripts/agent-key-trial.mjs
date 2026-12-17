// One operator-designated study. The only named HTTPS service lives inside
// this process. The host receives a private relay and a local scripted model.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import dns from 'node:dns';
import { once } from 'node:events';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import https from 'node:https';
import { createRequire } from 'node:module';
import path from 'node:path';
import { mock } from 'node:test';
import { connect } from 'node:tls';
import { withKeyBroker } from '../apps/augnes_apps/scripts/agent-key-broker.mjs';
import {
  confirmKeyChange,
  keyProjects,
  macClient,
  macTrialClient,
} from '../apps/augnes_apps/scripts/agent-key-client.mjs';
import { ownerLimits, parseKeySelection } from '../apps/web_planning/src/agent-key-policy.ts';
import { article, fixture, projects, revision, root, selection, tokenPath } from './agent-key-fixture.mjs';
import { runPeer } from './agent-key-peer.mjs';
import { inspectAgentCustody } from './web-planning-agent-custody.mjs';

const [mode, executable, pi] = process.argv.slice(2);
assert(mode === 'mac-trial' && process.platform === 'darwin');
const host = 'study.augnes.test';
const hash = (bytes) => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const file = path.join(root, 'profile-0', 'trial.json');
const device = { executable, directory: path.dirname(file) };
const tokens = new Set();
const hidden = new Set();
function safe(text) {
  assert(!/\beyJ[\w-]+\.[\w-]+\.[\w-]+|PRIVATE KEY|signing\.handle|client_assertion|access_token/.test(text));
  for (const value of hidden) assert(!text.includes(value), 'Protected profile in project or host.');
  for (const match of text.matchAll(/[A-Za-z0-9_-]{43}/g))
    assert(!tokens.has(hash(match[0])), 'Token in project or host.');
}

async function certificate(name) {
  const key = path.join(root, name + '.key');
  const cert = path.join(root, name + '.pem');
  const issuer =
    name === 'selected'
      ? ['-addext', 'basicConstraints=critical,CA:TRUE']
      : [
          '-CA',
          path.join(root, 'selected.pem'),
          '-CAkey',
          path.join(root, 'selected.key'),
          '-addext',
          'basicConstraints=critical,CA:FALSE',
        ];
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-keyout',
      key,
      '-out',
      cert,
      ...issuer,
      '-subj',
      '/CN=' + name,
      '-addext',
      'subjectAltName=DNS:' + host + ',IP:127.0.0.1',
      '-addext',
      'extendedKeyUsage=serverAuth',
    ],
    { timeout: 10000, stdio: 'ignore' }
  );
  return { key: await readFile(key), cert: await readFile(cert) };
}

const tls = await certificate('selected');
const other = await certificate('other');
const der = new X509Certificate(tls.cert).raw;
const pin = hash(der);
const encoded = der.toString('base64');
hidden.add(encoded);
hidden.add(pin);

let f,
  origin,
  local,
  requests = 0,
  lookups = 0,
  refusal,
  beforeResource;
const failures = [];
const server = https.createServer(tls, async (req, res) => {
  try {
    requests++;
    const actual = 'https://' + req.headers.host;
    assert.equal(req.socket.remoteAddress, '127.0.0.1');
    assert(actual === origin || actual === local);
    if (actual === origin) assert.equal(req.socket.servername, host);
    assert(!req.headers.cookie);
    const url = new URL(req.url, actual);
    assert.equal(url.origin, actual);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks).toString() : undefined;
    const exchange = url.pathname === tokenPath;
    if (exchange) {
      const form = new URLSearchParams(body);
      assert.equal(form.get('resource'), actual + projects);
      assert.equal(form.get('scope'), 'augnes:projects');
      const proof = JSON.parse(Buffer.from(form.get('client_assertion').split('.')[1], 'base64url'));
      assert.equal(proof.aud, actual + tokenPath);
      assert(proof.augnes_service_cert === (actual === origin ? pin : undefined));
      if (refusal === 'redirect') {
        res.writeHead(307, { location: local + tokenPath });
        return res.end();
      }
    } else {
      assert(url.pathname === projects || url.pathname.startsWith(projects + '/'));
      if (beforeResource) await beforeResource();
    }
    const result = await f.dispatch(
      url.href,
      { method: req.method, headers: req.headers, body },
      exchange ? 'exchange' : req.method === 'POST' ? 'write' : 'read'
    );
    const text = await result.text();
    if (exchange && result.ok) tokens.add(hash(JSON.parse(text).access_token));
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(text);
  } catch (error) {
    failures.push(error);
    res.writeHead(500);
    res.end();
  }
});

// Node also calls lookup for numeric listen addresses. Pass only the
// loopback literal through to its original implementation.
const lookup = dns.lookup;
mock.method(dns, 'lookup', (name, options, callback) => {
  if (name === '127.0.0.1') return lookup(name, options, callback);
  assert.equal(name, host);
  lookups++;
  const address = '127.0.0.1';
  queueMicrotask(() => (options.all ? callback(null, [{ address, family: 4 }]) : callback(null, address, 4)));
});

const tools = ['my_projects', 'read_project', 'list_project_work', 'project_history'];
function* create() {
  const empty = yield ['my_projects', {}];
  assert.equal(empty.subject.participant_id, null);
  assert.deepEqual(empty.projects, []);
  assert.equal(empty.usage, null);
  const preview = yield ['prepare_project', { create_ref: empty.create_ref, name: 'Synthetic study', ...article }];
  assert.equal(preview.target, origin + projects);
  const receipt = yield ['confirm_operation', { confirmation: preview.confirmation, view: 'receipt' }];
  assert.equal(receipt.outcome, 'saved');
  return receipt.result;
}
function checkNotes(row, input, view) {
  const note = (label) => row.sources.find((item) => item.why_included === label);
  const evidence = note('Unclassified / needs review');
  const source = view === 'notes' ? evidence.source : evidence.compatibility_source_ref.external_id;
  assert.equal(source, input.evidence.source);
  for (const [label, text] of [
    ['Unclassified / needs review', input.evidence.text],
    ['New candidate', input.judgment],
    ['Deferred item / revisit condition', input.uncertainty],
    ['Next check', input.next_action],
  ])
    assert.equal(note(label).bounded_summary, text);
}
function* resume() {
  // No project identifier, previous client state or old transcript.
  const list = yield ['my_projects', {}];
  assert.equal(list.projects.length, 1);
  const data = yield ['read_project', { project_id: list.projects[0].project_id, view: 'notes' }];
  assert.equal(data.subject.participant_id, list.subject.participant_id);
  assert(!data.subject.authentication && !data.work_ref);
  return data;
}

async function refuseOverrides(connection) {
  const require = createRequire(path.resolve('apps/augnes_apps/package.json'));
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
  const client = new Client({ name: 'trial-tool-input', version: '1' });
  const before = requests;
  try {
    await client.connect(new StdioClientTransport({ ...connection, cwd: root, stderr: 'pipe' }), {
      timeout: 10000,
    });
    for (const args of [{ origin: local }, { certificate: 'alternate' }]) {
      const reply = await client.callTool({ name: 'my_projects', arguments: args }, undefined, { timeout: 10000 });
      assert(reply.isError);
    }
    assert.equal(requests, before);
  } finally {
    await client.close();
  }
}

const denied = (code) => (error) => error.info?.code === code;
async function checkProfiles() {
  const descriptor = JSON.stringify({ certificate: encoded, origin });
  const localDevice = { executable, directory: path.join(root, 'loopback') };
  await mkdir(localDevice.directory, { mode: 0o700 });
  const localSigner = macClient(localDevice, true);
  const localProfile = { signer: localSigner, origin: local, certificate: tls.cert };
  await f.configure(selection(local, [localSigner.jwk]), null, {
    extra: {
      APP_ORIGIN: local,
      PUBLIC_RECIPIENT_ORIGIN: local,
      PUBLIC_PROJECT_REQUEST_ORIGIN: local,
    },
  });
  assert.equal((await keyProjects(localProfile).request()).subject.participant_id, null);
  assert.throws(() => keyProjects({ ...localProfile, origin }), /loopback/);
  const sign = (signer, endpoint) =>
    signer.authenticate({ token_endpoint: endpoint }, { client_id: signer.jwk.kid }, new URLSearchParams());
  assert.throws(() => sign(localSigner, origin + tokenPath), denied('signer_unavailable'));
  console.log('PASS existing local key and pinned loopback discovery, named service refused.');

  await mkdir(device.directory, { mode: 0o700 });
  await writeFile(file, descriptor, { mode: 0o600, flag: 'wx' });
  const signer = macTrialClient(device, true);
  for (const value of [signer.jwk.kid, signer.jwk.x, signer.jwk.y]) hidden.add(value);
  assert.throws(() => macClient(device), denied('signer_unavailable'));
  assert.throws(() => sign(signer, local + tokenPath), denied('signer_unavailable'));
  assert.throws(() => sign(signer, origin + projects), denied('signer_unavailable'));
  assert.throws(() => keyProjects({ signer, origin: local }), /Fixed trial/);
  assert.throws(() => keyProjects({ signer, certificate: other.cert }), /Fixed trial/);
  await assert.rejects(confirmKeyChange({ signer }, {}, 'authorize'), /Fixed trial/);
  for (const replacement of [
    { certificate: encoded, origin: 'https://other.augnes.test' },
    { certificate: new X509Certificate(other.cert).raw.toString('base64'), origin },
  ]) {
    await writeFile(file, JSON.stringify(replacement));
    assert.throws(() => macTrialClient(device), denied('signer_unavailable'));
    assert.throws(() => sign(signer, origin + tokenPath), denied('signer_unavailable'));
  }
  await unlink(file);
  assert.throws(() => macTrialClient(device), denied('signer_unavailable'));
  await writeFile(file, descriptor, { mode: 0o600, flag: 'wx' });
  assert(macTrialClient(device).jwk.kid === signer.jwk.kid, 'Original trial profile did not reopen.');
  return signer;
}

async function exercise() {
  const port = server.address().port;
  origin = 'https://' + host + ':' + port;
  local = 'https://127.0.0.1:' + port;
  f = await fixture('trial', { origin });
  const signer = await checkProfiles();
  const service = { origin, certificate_sha256: pin };
  const trial = JSON.stringify(service);
  const extra = { BETA_AGENT_KEY_TRIAL: trial };
  const p = { ...selection(origin, [signer.jwk]), management: false };
  const profile = (write = false) => {
    const reopened = macTrialClient(device);
    assert(reopened.jwk.kid === signer.jwk.kid);
    return { signer: reopened, participant: p.binding?.participant_id, write };
  };
  const configure = () => f.configure(p, null, { extra });
  const discover = () => keyProjects(profile()).request();
  const policy = () => JSON.stringify(p);
  assert(!(await parseKeySelection(policy())));
  assert(!(await parseKeySelection(JSON.stringify({ ...p, management: true }), trial)));
  assert(!(await parseKeySelection(JSON.stringify({ ...p, origin: local }), '{}')));
  for (const wrong of [
    'http://study.augnes.test',
    local,
    origin + '/',
    origin + '?a',
    'https://*.augnes.test',
    'https://user@study.augnes.test',
    'https://127.1',
    'https://study.augnes.test:443',
  ]) {
    assert(
      !(await parseKeySelection(
        JSON.stringify({ ...p, origin: wrong }),
        JSON.stringify({ ...service, origin: wrong })
      ))
    );
  }
  const { seats, max_owners, max_projects, intake } = ownerLimits(await parseKeySelection(policy(), trial));
  assert.deepEqual(
    [
      seats,
      max_owners,
      max_projects,
      intake.max_participants,
      intake.daily_calls,
      intake.daily_calls_per_participant,
      intake.publications,
    ],
    [10, 1, 1, 1, 20, 20, []]
  );
  const before = requests;
  server.setSecureContext(other);
  // This second leaf has a valid chain and the exact same DNS SAN.
  // First establish ordinary TLS acceptance without sending an HTTP byte.
  const control = connect({ host: '127.0.0.1', port, servername: host, ca: tls.cert, rejectUnauthorized: true });
  try {
    await once(control, 'secureConnect', { signal: AbortSignal.timeout(5000) });
    assert(control.authorized && control.getPeerCertificate().raw.equals(new X509Certificate(other.cert).raw));
  } finally {
    control.destroy();
  }
  await assert.rejects(discover(), denied('key_session_unavailable'));
  assert.equal(requests, before);
  server.setSecureContext(tls);
  refusal = 'redirect';
  await assert.rejects(discover(), denied('key_session_unavailable'));
  refusal = undefined;
  assert.equal(requests, before + 1);
  await withKeyBroker(root, profile(), refuseOverrides);
  console.log(
    'PASS Enclave profile bound. Valid-chain alternate leaf refused before HTTP. Redirect and tool overrides refused.'
  );

  for (const change of [
    {},
    { BETA_AGENT_KEY_TRIAL: '{}' },
    { BETA_AGENT_KEY_TRIAL: JSON.stringify({ ...service, origin: local }) },
    { ...extra, BETA_ENROLLMENT: 'open' },
    { ...extra, BETA_AGENT_KEY_CONTROL: '{}' },
    { ...extra, PUBLIC_RECIPIENT_LEGACY_ORIGIN: local },
    { ...extra, BETA_AGENT_INTAKE: '{}' },
  ]) {
    await f.configure(p, null, { extra: change });
    await assert.rejects(discover(), denied('not_found'));
  }
  const wrongPin = JSON.stringify({ origin, certificate_sha256: hash(new X509Certificate(other.cert).raw) });
  await f.configure(p, null, { extra: { BETA_AGENT_KEY_TRIAL: wrongPin } });
  await assert.rejects(discover(), denied('invalid_client'));
  p.participation = 'pending';
  p.projects = 'none';
  p.material.status = 'pending';
  await configure();
  await assert.rejects(discover(), denied('participation_pending'));
  p.participation = 'approved';
  await configure();
  await assert.rejects(discover(), denied('project_access_denied'));
  p.projects = 'write';
  await configure();
  await assert.rejects(discover(), denied('material_pending'));
  p.material.status = 'granted';
  await configure();
  beforeResource = () => f.configure(p, null, { extra: { BETA_AGENT_KEY_TRIAL: wrongPin } });
  await assert.rejects(discover(), denied('agent_token_invalid'));
  beforeResource = undefined;
  await configure();
  console.log('PASS separate trial, approval, project and material grants. Other intake and management closed.');

  await study({ p, profile, trial, wrongPin, configure, discover });
}

async function study({ p, profile, trial, wrongPin, configure, discover }) {
  const peer = (flow, write) =>
    withKeyBroker(root, profile(write), (connection) => {
      assert.deepEqual(connection.env, {});
      assert.equal(connection.args.length, 2);
      return runPeer({
        root,
        host: 'pi',
        pi,
        connection,
        flow,
        safe,
        tools: write ? [...tools, 'prepare_project', 'prepare_revision', 'confirm_operation'] : tools,
      });
    });
  const { subject, saved } = await peer(create(), true);
  const id = subject.participant_id;
  assert.equal(saved.revision, 1);
  p.binding = { participant_id: id, version: 0, active: p.initial, standby: null };
  const pathToWork = '/' + saved.project_id + '/works/' + saved.work_id;
  const inspect = (key_trial = trial) =>
    inspectAgentCustody(
      f.server.db,
      {
        workspace_id: p.workspace_id,
        participant_id: id,
        expected_version: 0,
      },
      { key_policy: JSON.stringify(p), key_trial }
    );
  const snapshot = async (calls) => {
    const { checkpoint } = await inspect();
    const counts = await f.server.db
      .prepare(
        'SELECT count(*) AS participants, sum(calls) AS total, ' +
          '(SELECT count(*) FROM web_planning_agent_owner) AS owners, ' +
          '(SELECT count(*) FROM web_planning_beta_author) AS seats, ' +
          '(SELECT count(*) FROM web_planning_beta_projects) AS projects, ' +
          '(SELECT count(*) FROM web_planning_beta_work) AS works ' +
          "FROM web_planning_agent_connection WHERE call_day=date('now')"
      )
      .first();
    assert.deepEqual(counts, { participants: 1, total: calls, owners: 1, seats: 1, projects: 1, works: 1 });
    const identity = await f.server.db
      .prepare(
        'SELECT c.participant_id, a.principal_hash, b.project_id, w.author_ref, k.work_id ' +
          'FROM web_planning_agent_connection c JOIN web_planning_agent_owner a USING (workspace_id,participant_id) ' +
          'JOIN web_planning_beta_author b USING (workspace_id,principal_hash) ' +
          'JOIN web_planning_workspace w USING (workspace_id,project_id) ' +
          'JOIN web_planning_beta_work k USING (workspace_id,project_id) ' +
          'WHERE w.owner_login_hash=a.principal_hash AND w.continuation_work_id=k.work_id'
      )
      .first();
    assert.equal(identity.participant_id, id);
    assert.equal(identity.project_id, saved.project_id);
    assert.equal(identity.work_id, saved.work_id);
    assert.deepEqual(
      [checkpoint.calls, checkpoint.seats, checkpoint.projects, checkpoint.offers, checkpoint.transfers],
      [calls, 1, 1, 0, 0]
    );
    return { checkpoint, counts, identity };
  };
  const first = await snapshot(1);
  p.projects = 'read';
  await configure();
  const read = await keyProjects(profile()).request(pathToWork);
  assert.equal(read.subject.participant_id, id);
  assert(!read.actions.includes('save'));
  checkNotes(read.head, article, 'full');
  const next = { ...revision(saved), judgment: 'The two blank rows prevent a majority claim for all seven.' };
  const save = () => keyProjects(profile(true)).request(pathToWork, next);
  await assert.rejects(save(), denied('agent_projects_paused'));
  await snapshot(2);
  p.projects = 'write';
  await configure();
  const edited = await save();
  assert.equal(edited.saved.revision, 2);
  assert.equal(edited.saved.predecessor, saved.fingerprint);
  await snapshot(3);
  const reopened = await peer(resume(), false);
  assert.equal(reopened.subject.participant_id, id);
  assert.equal(reopened.original.fingerprint, saved.fingerprint);
  assert.equal(reopened.head.fingerprint, edited.saved.fingerprint);
  assert.equal(reopened.head.work_id, saved.work_id);
  assert.equal(reopened.head.project_id, saved.project_id);
  checkNotes(reopened.original, article, 'notes');
  checkNotes(reopened.head, next, 'notes');
  const final = await snapshot(5);
  assert.equal(final.checkpoint.call_day, first.checkpoint.call_day);
  assert.deepEqual(final.identity, first.identity);
  console.log(
    'PASS Pi created revision 1, read-only resume, save refused, revision 2 saved, fresh Pi recovered both notes.'
  );

  // Change the grant after issuance, before the original resource request.
  beforeResource = async () => {
    p.material.status = 'revoked';
    await configure();
  };
  await assert.rejects(discover(), denied('material_revoked'));
  beforeResource = undefined;
  await assert.rejects(discover(), denied('material_revoked'));
  p.participation = 'frozen';
  p.projects = 'none';
  p.suspended = [p.initial];
  await configure();
  await assert.rejects(discover(), denied('participation_frozen'));
  assert.deepEqual(await snapshot(5), final);
  const { coverage } = await inspect();
  assert.equal(coverage, 'covered');
  assert.equal((await inspect(wrongPin)).coverage, 'incomplete');
  assert.equal((await inspect(null)).coverage, 'unknown');
  const db = f.server.db;
  const rows = (await db.prepare('SELECT * FROM web_planning_revision ORDER BY revision').all()).results;
  assert.equal(rows.length, 2);
  safe(JSON.stringify(rows));
  assert.equal(await db.prepare("SELECT 1 FROM sqlite_master WHERE name='agent_key_exchange'").first(), null);
  const ephemeral = await f.server.mf.getD1Database('AGENT_KEY_EXCHANGES');
  assert.equal(
    await ephemeral.prepare("SELECT 1 FROM sqlite_master WHERE name='web_planning_revision'").first(),
    null
  );
  assert(await ephemeral.prepare('SELECT 1 FROM agent_key_exchange').first());
  assert.equal(f.provider.keyReads, 0);
  assert.equal(failures.length, 0);
  assert(lookups > 0);
  console.log(
    'TRIAL ' +
      JSON.stringify({
        day: final.checkpoint.call_day,
        ...final.counts,
        revisions: rows.length,
        calls: final.checkpoint.calls,
        freeze: coverage,
        maxStatements: Math.max(...f.metrics.map((m) => m.statements)),
        requests: f.metrics.map(({ operation, status, statements }) => [operation, status, statements]),
        successfulExchanges: tokens.size,
        namedLookups: lookups,
        externalIssuerReads: f.provider.keyReads,
      })
  );
}

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  await exercise();
} finally {
  mock.restoreAll();
  if (server.listening) {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
  await f?.close();
}
