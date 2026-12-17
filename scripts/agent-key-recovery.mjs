// A one-Mac rehearsal. Two protected profiles and fresh client processes do
// not establish loss of a physical device. Only the test TLS front end stays
// up while the original Worker and both disposable stores are taken away.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { canonical, hash, selectedWorkSourceInput } from '../apps/web_planning/src/contract.ts';
import { ownerLimits } from '../apps/web_planning/src/agent-key-policy.ts';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { inspectAgentCustody } from './web-planning-agent-custody.mjs';
import { rebuildBetaUsage } from './web-planning-beta-reconcile.mjs';
import { fixtureTLS, listenTLS } from './web-planning-participant-oauth-fixture.mjs';
import {
  article,
  creation,
  fixture,
  revision,
  root as owned,
  selection,
  tokenPath,
  windowFor,
} from './agent-key-fixture.mjs';

const record = (event, facts) => console.log('RECOVERY ' + JSON.stringify({ event, ...facts }));
assert(process.platform === 'darwin' && process.argv[2] === 'mac-recovery');
const root = await mkdtemp(path.join(owned, 'recovery-'));
await mkdir(path.join(root, 'home'));
const executable = path.join(root, 'signer');
const source = path.resolve('apps/augnes_apps/scripts/agent-key-macos.swift');
const digest = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');
const swift = await digest(source);
const build = await runCanonicalChild({
  suite: 'web-planning',
  label: 'build-enclave-signer',
  command: '/usr/bin/xcrun',
  args: ['swiftc', '-module-cache-path', path.join(root, 'modules'), source, '-o', executable],
  cwd: root,
  timeoutMs: 90000,
  env: { HOME: path.join(root, 'home'), TMPDIR: root, LANG: 'en_US.UTF-8', PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
});
assert(!canonicalChildAcceptanceFailure(build, { requireNaturalExit: true }));
assert.equal(await digest(source), swift);
const binary = await digest(executable);
record('signer', { swift, binary });

const keys = new Map();
const tls = await fixtureTLS(root);
let stage = 'setup',
  current,
  initialClosed = false;
const listener = await listenTLS(tls, async (request) => {
  const url = new URL(request.url);
  assert.equal(url.origin, listener.origin);
  assert(!request.headers.has('cookie'));
  const response = await current.dispatch(
    request.url,
    {
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body: request.method === 'POST' ? await request.text() : undefined,
    },
    url.pathname === tokenPath ? 'exchange' : stage
  );
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response;
});

// The operator supplies public inputs over a new private file per operation.
// Never relay the other role's handle, the service key or an OAuth credential.
async function client(role, label, task, denial) {
  stage = label;
  assert(!initialClosed || role === 'reserve');
  const dir = path.join(root, role);
  const file = path.join(dir, 'request.json');
  const other = role === 'reserve' ? 'initial' : 'reserve';
  if (task.action === 'provision') await mkdir(dir, { mode: 0o700 });
  if (!initialClosed && keys.has(other)) assert((await stat(path.join(root, other, 'signing.handle'))).isFile());
  await writeFile(
    file,
    JSON.stringify({
      origin: listener.origin,
      certificate: tls.cert.toString(),
      publicKey: keys.get(role),
      otherReady: keys.has(other),
      ...task,
    }),
    { mode: 0o600, flag: 'wx' }
  );

  const quote = JSON.stringify;
  const sandbox = `(version 1)
    (allow default)
    (deny network*)
    (allow network-outbound (remote ip "localhost:${new URL(listener.origin).port}"))
    (deny file-read* (subpath ${quote(owned)}) (subpath "/Users"))
    (allow file-read-metadata)
    (allow file-read* (subpath ${quote(dir)}) (literal ${quote(executable)})
      (subpath ${quote(path.dirname(import.meta.dirname))}) (subpath ${quote(path.dirname(process.execPath))}))
    (deny file-write*)
    (allow file-write* (subpath ${quote(dir)}) (literal "/dev/null"))`;
  const messages = [];
  let output = false;
  const sink = {
    write() {
      output = true;
    },
  };
  try {
    const result = await runCanonicalChild({
      suite: 'web-planning',
      label,
      command: '/usr/bin/sandbox-exec',
      args: [
        '-p',
        sandbox,
        process.execPath,
        path.join(import.meta.dirname, 'agent-key-recovery-client.mjs'),
        executable,
      ],
      cwd: dir,
      timeoutMs: 40000,
      env: { HOME: dir, TMPDIR: dir, NODE_ENV: 'test' },
      onMessage: (data) => messages.push(data),
      stdout: sink,
      stderr: sink,
    });
    const [reply] = messages;
    if (Number.isInteger(reply?.failure)) record('client-failure', { label, line: reply.failure });
    assert(!canonicalChildAcceptanceFailure(result, { requireNaturalExit: true }));
    assert(!output && messages.length === 1);
    if (label === 'recover') {
      assert(initialClosed && keys.has(other) && reply.value?.state === 'confirmed');
      record('reserve-only', { initialHandleDenied: true, tlsKeyDenied: true });
    }
    if (task.action === 'provision') {
      assert(reply.publicKey && !keys.has(role));
      keys.set(role, reply.publicKey);
      record(label, { helperReopened: true, profileMode: '0700', handleMode: '0600' });
    } else if (denial) {
      assert.equal(reply.rejected?.code, denial);
      assert(!reply.value && reply.rejected.next);
      record(label, { denied: denial, next: reply.rejected.next });
    } else {
      assert(reply.value);
      return reply.value;
    }
  } finally {
    await unlink(file);
  }
}

async function custody(db, policy) {
  const { participant_id, version } = policy.binding;
  const audit = await inspectAgentCustody(
    db,
    {
      workspace_id: policy.workspace_id,
      participant_id,
      expected_version: version,
    },
    { key_policy: JSON.stringify(policy) }
  );
  assert(audit.policy.matches && audit.policy.digest === hash(JSON.stringify(policy)));
  const c = audit.checkpoint;
  assert(c.allocation === 'assigned' && c.seats === 1 && c.projects === 1);
  assert(!c.offers && !c.events && !c.transfers && !c.unconfirmed);
  return audit;
}

async function state(label, policy, calls, head) {
  stage = label;
  const db = current.server.db;
  const { checkpoint, coverage } = await custody(db, policy);
  const rows = async (sql) => (await db.prepare(sql).all()).results;
  const identity = await rows(`SELECT c.workspace_id, c.participant_id, a.principal_hash, b.project_id,
    w.author_ref, k.work_id FROM web_planning_agent_connection c
    JOIN web_planning_agent_owner a USING (workspace_id, participant_id)
    JOIN web_planning_beta_author b USING (workspace_id, principal_hash)
    JOIN web_planning_workspace w USING (workspace_id, project_id)
    JOIN web_planning_beta_work k USING (workspace_id, project_id)
    WHERE w.owner_login_hash=a.principal_hash AND w.continuation_work_id=k.work_id`);
  assert.equal(identity.length, 1);
  const [row] = identity;
  assert.equal(row.participant_id, policy.binding.participant_id);
  for (const field of ['workspace_id', 'project_id', 'work_id', 'author_ref'])
    assert.equal(row[field], head[field]);
  for (const name of ['agent_connection', 'agent_owner', 'beta_author', 'beta_projects', 'beta_work'])
    assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM web_planning_' + name).first('n'), 1);
  const heads = await rows('SELECT revision, fingerprint FROM web_planning_revision ORDER BY revision');
  assert.equal(heads.length, head.revision);
  assert.equal(heads.at(-1).fingerprint, head.fingerprint);
  assert.equal(checkpoint.calls, calls);
  assert.equal(checkpoint.standby, !!policy.binding.standby);
  const global = await db
    .prepare("SELECT sum(calls) AS n FROM web_planning_agent_connection WHERE call_day=date('now')")
    .first('n');
  assert.equal(global, calls);
  const stable = {
    identity: hash(canonical(row)),
    participant: 1,
    owner: 1,
    seat: 1,
    project: 1,
    work: 1,
    revisions: heads.length,
    head: head.fingerprint,
    history: hash(canonical(heads)),
    day: checkpoint.call_day,
    calls,
    global,
  };
  record(label, { ...stable, version: checkpoint.version, standby: checkpoint.standby });
  return { stable, coverage };
}

// Specific to this single, text-only study. Keep an offline application
// snapshot, the independent operator record and the volatile store separate.
async function snapshot(db) {
  const rows = async (sql) => (await db.prepare(sql).all()).results;
  const schema = await rows(
    "SELECT type,name,sql FROM sqlite_master WHERE name GLOB 'web_planning_*' ORDER BY type,name"
  );
  const data = {},
    checks = {};
  for (const { type, name } of schema) {
    if (type !== 'table') continue;
    assert(/^web_planning_[a-z_]+$/.test(name));
    data[name] = await rows('SELECT * FROM ' + name);
    checks[name] = hash(canonical(data[name].map((row) => canonical(row)).sort()));
  }
  assert.equal(Object.keys(data).length, 27);
  return { data, manifest: { schema: hash(canonical(schema)), checks } };
}

async function exchanges() {
  const store = await current.server.mf.getD1Database('AGENT_KEY_EXCHANGES');
  return store.prepare('SELECT count(*) AS n, max(expires) AS latest FROM agent_key_exchange').first();
}

function summarize(phase) {
  assert.equal(current.provider.keyReads, 0);
  const observations = current.metrics.map(({ operation, status, statements }) => [operation, status, statements]);
  record(phase, { observations, maxStatements: Math.max(...current.metrics.map((r) => r.statements)) });
}

async function restore(policy) {
  stage = 'quiesce';
  await current.configure(null);
  const db = current.server.db;
  const original = await custody(db, policy);
  const backup = await snapshot(db);
  const { n, latest } = await exchanges();
  assert(n > 0 && Number.isSafeInteger(latest));
  summarize('original-requests');
  await current.close();
  current = undefined;
  const directory = path.join(owned, 'original');
  await rm(directory, { recursive: true });
  await assert.rejects(stat(directory), { code: 'ENOENT' });
  record('original-offline', { exchangesExcluded: n, signerClientsSettled: true, sourceStoreRemoved: true });

  // The only test issuer is gone. Drain the full real assertion lifetime,
  // with a margin for rounding, before creating a new exchange database.
  stage = 'drain';
  const start = performance.now();
  await delay(62000);
  const elapsed = Math.floor(performance.now() - start);
  assert(elapsed > 60000 && Date.now() > latest);

  stage = 'disabled-restore';
  current = await fixture('restored', { origin: listener.origin, empty: true });
  const copy = current.server.db;
  const empty = await snapshot(copy);
  assert.equal(empty.manifest.schema, backup.manifest.schema);
  assert.equal((await exchanges()).n, 0);
  for (const suffix of [
    'workspace',
    'agent_connection',
    'agent_control',
    'revision',
    'beta_author',
    'agent_owner',
    'beta_portfolio',
    'beta_work',
  ]) {
    const name = 'web_planning_' + suffix;
    assert.equal(empty.data[name].length, 0);
    for (const row of backup.data[name]) {
      const columns = Object.keys(row);
      assert(columns.every((col) => /^[a-z_]+$/.test(col)));
      await copy
        .prepare(`INSERT INTO ${name} (${columns.join(',')}) VALUES (${columns.map(() => '?')})`)
        .bind(...Object.values(row))
        .run();
    }
  }
  assert.deepEqual((await snapshot(copy)).manifest, backup.manifest);
  const { before, after } = await rebuildBetaUsage(copy);
  assert.deepEqual(before, after);
  assert.deepEqual((await snapshot(copy)).manifest, backup.manifest);
  assert.deepEqual(await custody(copy, policy), original);
  assert.equal((await exchanges()).n, 0);
  record('restored-offline', {
    drainMs: elapsed,
    expired: true,
    exchanges: 0,
    manifest: backup.manifest,
    checkpoint: original.checkpoint.digest,
    policy: original.policy.digest,
    matched: true,
  });
}

const second = {
  question: 'How many blank rows must show a rise for a majority of all seven?',
  judgment: 'Three rises among five recorded rows do not establish a majority of seven.',
  uncertainty: 'Neither blank row has an observed direction.',
  next_action: 'Find the minimum number of additional rises needed to reach four.',
};
const third = {
  question: 'What can the observed rows establish without filling in blanks?',
  judgment: 'One more rise would reach four of seven. With no additional rise, only three of seven rose.',
  uncertainty: 'The direction in the two blank rows remains unobserved.',
  next_action: 'Preserve both scenarios and seek the two original readings.',
};

function checkNotes(head, expected) {
  const notes = head.sources.map(selectedWorkSourceInput);
  const note = (label) => notes.find((n) => n.label === label);
  const evidence = note('Unclassified / needs review');
  assert.equal(evidence.source, article.evidence.source);
  assert.equal(evidence.text, article.evidence.text);
  assert.equal(evidence.provenance, 'imported_unverified');
  for (const [label, field] of [
    ['Open question', 'question'],
    ['New candidate', 'judgment'],
    ['Deferred item / revisit condition', 'uncertainty'],
    ['Next check', 'next_action'],
  ])
    assert.equal(note(label).text, expected[field]);
}

async function exercise() {
  await client('initial', 'initial-key', { action: 'provision' });
  await client('reserve', 'reserve-key', { action: 'provision' });
  const a = keys.get('initial'),
    b = keys.get('reserve');
  assert.notEqual(a.kid, b.kid);
  const { origin } = listener;
  current = await fixture('original', { origin });
  const designated = selection(origin, [a]);
  const policy = {
    ...designated,
    participation: 'pending',
    projects: 'none',
    management: false,
    material: { ...designated.material, status: 'pending' },
  };
  const checkAccess = async (denial) => {
    await current.configure(policy);
    await client('initial', denial, { action: 'project', suffix: '' }, denial);
  };
  await checkAccess('participation_pending');
  policy.participation = 'approved';
  await checkAccess('project_access_denied');
  policy.projects = 'write';
  await checkAccess('material_pending');
  policy.material.status = 'granted';
  const { seats, max_owners, max_projects, intake } = ownerLimits(policy);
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
  await current.configure(policy);

  const first = await client('initial', 'create', { action: 'project', suffix: '', body: creation });
  const participant = first.subject.participant_id;
  const route = '/' + first.saved.project_id;
  const track = route + '/works/' + first.saved.work_id;
  const project = (role, label, body, denial) =>
    client(role, label, { action: 'project', participant, suffix: body ? track : route, body }, denial);
  const control = (role, intent, confirm) =>
    client(role, confirm, { action: 'control', participant, intent, confirm });

  assert.equal(first.saved.revision, 1);
  checkNotes(first.saved, article);
  policy.binding = { participant_id: participant, version: 0, active: a.kid, standby: null };
  const created = await state('created', policy, 1, first.saved);
  policy.keys.push(b);
  policy.management = true;
  const enroll = windowFor(policy.binding, 'enroll', b.kid);
  await current.configure(policy, enroll);
  assert.equal((await control('initial', enroll, 'authorize')).state, 'awaiting_target');
  assert.equal((await control('reserve', enroll, 'accept')).version, 1);
  policy.binding = { ...policy.binding, version: 1, standby: b.kid };
  policy.management = false;
  await current.configure(policy);
  await project('reserve', 'standby-read', undefined, 'key_not_active');
  assert.deepEqual((await state('enrolled', policy, 1, first.saved)).stable, created.stable);

  const edited = await project('initial', 'save-second', { ...revision(first.saved), ...second });
  initialClosed = true;
  assert.equal(edited.saved.revision, 2);
  assert.equal(edited.saved.predecessor, first.saved.fingerprint);
  checkNotes(edited.saved, second);
  const before = await state('before-loss', policy, 2, edited.saved);
  assert.equal(before.stable.identity, created.stable.identity);

  await restore(policy);
  await project('reserve', 'disabled-read', undefined, 'not_found');
  assert.equal((await exchanges()).n, 0);
  await current.configure(policy);
  await project('reserve', 'restored-standby-read', undefined, 'key_not_active');
  assert.deepEqual(await state('restored', policy, 2, edited.saved), before);
  policy.management = true;
  const recover = windowFor(policy.binding, 'recover', b.kid);
  await current.configure(policy, recover);
  assert.equal((await control('reserve', recover, 'recover')).version, 2);
  policy.binding = { participant_id: participant, version: 2, active: b.kid, standby: null };
  policy.management = false;
  await current.configure(policy);
  assert.deepEqual((await state('recovered', policy, 2, edited.saved)).stable, before.stable);

  // A locator from the protected checkpoint is sufficient. The new reader
  // gets no first-client notes, cached response or previous session.
  const read = await project('reserve', 'read-second');
  assert.deepEqual(read.original, first.saved);
  assert.deepEqual(read.head, edited.saved);
  checkNotes(read.head, second);
  const body = { ...revision(read.head, 3), ...third };
  const saved = await project('reserve', 'save-third', body);
  assert.equal(saved.saved.revision, 3);
  assert.equal(saved.saved.predecessor, read.head.fingerprint);
  assert.equal(saved.replayed, false);
  const reopened = await project('reserve', 'read-third');
  assert.deepEqual(reopened.head, saved.saved);
  assert.deepEqual(reopened.original, first.saved);
  checkNotes(reopened.head, third);
  const after = await state('continued', policy, 5, reopened.head);
  assert.equal(after.stable.identity, before.stable.identity);
  assert.equal(after.stable.day, before.stable.day);

  // The same participant cannot read without permission to use the source.
  // Only tighten access from here on. Never release a freeze for this trial.
  policy.material.status = 'pending';
  await current.configure(policy);
  await project('reserve', 'unapproved-read', undefined, 'material_pending');
  policy.material.status = 'revoked';
  await current.configure(policy);
  await project('reserve', 'withdrawn-read', undefined, 'material_revoked');
  policy.participation = 'frozen';
  policy.suspended = [b.kid];
  await current.configure(policy);
  await project('reserve', 'frozen-read', undefined, 'participation_frozen');
  const held = await state('preserved', policy, 5, reopened.head);
  assert.equal(held.coverage, 'covered');
  assert.deepEqual(held.stable, after.stable);
  summarize('restored-requests');
  assert.equal(listener.failures.length, 0);
  assert.equal(await digest(executable), binary);
  record('terminal-hold', { coverage: held.coverage, access: 'frozen', restored: true, physicalDevices: 1 });
}

try {
  await exercise();
} catch (error) {
  // A failed check must not dump a request, assertion, handle or unfiltered response.
  const line = /agent-key-recovery\.mjs:(\d+)/.exec(error.stack)?.[1];
  record('failed', { stage, line: Number(line ?? 0) });
  process.exitCode = 1;
  if (current) {
    const counts = await current.server.db
      .prepare(
        `SELECT
      (SELECT count(*) FROM web_planning_revision) AS revisions,
      (SELECT count(*) FROM web_planning_beta_author) AS seats,
      (SELECT sum(calls) FROM web_planning_agent_connection) AS calls,
      (SELECT max(control_version) FROM web_planning_agent_connection) AS version`
      )
      .first()
      .catch(() => null);
    record('last-observed', { counts });
  }
} finally {
  try {
    await listener.close();
  } finally {
    await current?.close();
  }
}
