import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { canonical, hash } from '../apps/web_planning/src/contract.ts';
import { requestDatabaseBudget } from '../apps/web_planning/src/store.ts';
import { readControl } from '../apps/web_planning/src/agent-control.ts';
import { inspectAgentCustody } from './web-planning-agent-custody.mjs';
import { rebuildBetaUsage } from './web-planning-beta-reconcile.mjs';
import {
  fixture,
  form,
  softwareKey,
  selection,
  tokenPath,
  registered,
  projects,
  control,
  creation,
  revision,
  windowFor,
} from './agent-key-fixture.mjs';

const [first, spare, replacement, other] = await Promise.all(Array.from({ length: 4 }, softwareKey));
const primary = first.jwk.kid,
  reserve = spare.jwk.kid,
  next = replacement.jwk.kid;
const policyFor = (origin) =>
  selection(
    origin,
    [first, spare, replacement].map((k) => k.jwk)
  );
async function account(db) {
  const rows = (await db.prepare('SELECT * FROM web_planning_agent_connection').all()).results;
  assert.equal(rows.length, 1);
  const owner = rows[0];
  const { current, recovery } = await readControl(db, owner.workspace_id, owner);
  const totals = await db
    .prepare(
      `SELECT
    (SELECT count(*) FROM web_planning_agent_owner) AS owners,
    (SELECT count(*) FROM web_planning_beta_author) AS seats,
    (SELECT count(*) FROM web_planning_beta_projects) AS projects,
    (SELECT count(*) FROM web_planning_revision) AS revisions,
    (SELECT count(*) FROM web_planning_request_application) AS offers`
    )
    .first();
  assert.deepEqual({ ...totals, revisions: 0 }, { owners: 1, seats: 1, projects: 1, revisions: 0, offers: 0 });
  return {
    pin: {
      participant_id: owner.participant_id,
      version: owner.control_version,
      active: current.split('/').at(-1),
      standby: recovery?.split('/').at(-1) ?? null,
    },
    calls: owner.calls,
    day: owner.call_day,
    revisions: totals.revisions,
  };
}
async function nobody(db) {
  for (const table of ['agent_connection', 'agent_owner', 'beta_author', 'beta_portfolio', 'revision']) {
    assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_' + table).first('n'), 0);
  }
}

async function admissions() {
  const f = await fixture('admission');
  const { origin, server, request, issue, configure } = f;
  const p = policyFor(origin);
  const denied = async (change, why, key = first) => {
    await configure({ ...p, ...change });
    const value = await issue(key, { status: 400 });
    assert.equal(value.error_description, why);
  };
  try {
    const budget = requestDatabaseBudget();
    const grants = budget(await server.mf.getD1Database('AGENT_KEY_EXCHANGES'));
    const application = budget(server.db);
    await grants.prepare('SELECT 1').first();
    await application.batch(Array.from({ length: 39 }, () => application.prepare('SELECT 1')));
    assert.throws(() => grants.prepare('SELECT 1').first(), { code: 'operation_query_budget_exceeded' });
    console.log('PASS statement 41 refused across two bindings, including a 39-statement batch.');
    const assertion = await form(origin, first);
    const exchange = (body, status, headers) => request(tokenPath, { body, status, headers, operation: 'exchange' });
    await exchange(assertion, 404);
    for (const policy of [
      { ...p, keys: [{ ...first.jwk, d: 'forbidden' }] },
      { ...p, keys: [first.jwk, first.jwk] },
      { ...p, origin: 'https://recipient.example.test' },
      { ...p, workspace_id: randomUUID() },
      { ...p, keys: [{ ...first.jwk, x: other.jwk.x }] },
      { ...p, suspended: ['agent_reg_Example'] },
      { ...p, suspended: [other.jwk.kid] },
    ]) {
      await configure(policy);
      await exchange(assertion, 404);
    }
    for (const extra of [
      { BETA_AUTHOR_LIMIT: '11' },
      { BETA_AGENT_CONTROL: 'invalid' },
      { PUBLIC_RECIPIENT_LEGACY_ORIGIN: 'https://legacy.example.test' },
      { BETA_AGENT_KEY_CONTROL: 'invalid' },
      { BETA_AGENT_KEY_POLICY: JSON.stringify(p).replace('"write"', '"read","projects":"write"') },
    ]) {
      await configure(p, null, { extra });
      await exchange(assertion, 404);
    }
    await denied({ participation: 'pending' }, 'participation_pending');
    await denied({ participation: 'frozen' }, 'participation_frozen');
    await denied({ participation: 'revoked' }, 'participation_revoked');
    await denied({ projects: 'none' }, 'project_access_denied');
    await denied({ material: { ...p.material, status: 'pending' } }, 'material_pending');
    await denied({ material: { ...p.material, expires: Date.now() - 1 } }, 'material_expired');
    await denied({ suspended: [primary] }, 'key_suspended');
    await denied({}, 'key_not_active', spare);
    assert.equal((await issue(other, { status: 400 })).error, 'invalid_client');
    for (const claims of [
      { iss: next },
      { sub: next },
      { aud: origin + projects },
      { aud: [origin + tokenPath] },
      { iat: Math.floor(Date.now() / 1000) + 5 },
      { exp: 1 },
      { exp: Math.floor(Date.now() / 1000) + 120 },
      { act: null },
      { scope: 'augnes:projects' },
      { jti: '' },
    ]) {
      assert.equal((await issue(first, { claims, status: 400 })).error, 'invalid_client');
    }
    const falseProof = await form(origin, { jwk: first.jwk, privateKey: other.privateKey });
    assert.equal((await exchange(falseProof, 400)).error, 'invalid_client');
    for (const header of [{ kid: next }, { typ: 'at+jwt' }, { jwk: other.jwk }])
      assert.equal((await issue(first, { header, status: 400 })).error, 'invalid_client');
    for (const fields of [
      { grant_type: 'authorization_code' },
      { scope: 'augnes:offer' },
      { resource: origin + control },
      { client_secret: 'unsupported' },
      { client_assertion_type: 'unsupported' },
    ])
      await issue(first, { fields, status: 400 });
    const duplicate = await form(origin, first);
    duplicate.append('resource', origin + registered);
    await exchange(duplicate, 400);
    await exchange(assertion, 400, { Authorization: 'Basic invalid' });
    for (const headers of [{ Cookie: 'test=1' }, { 'x-web-planning-project': randomUUID() }, { Origin: origin }])
      await exchange(assertion, 403, headers);
    const simultaneous = await Promise.all(
      [1, 2].map(() =>
        f.dispatch(
          origin + tokenPath,
          {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: assertion.toString(),
          },
          'race'
        )
      )
    );
    assert.deepEqual(simultaneous.map((r) => r.status).sort(), [200, 400]);
    for (const r of simultaneous) await r.body.cancel();
    await exchange(assertion, 400);
    await nobody(server.db);
    assert.equal(f.provider.keyReads, 0);
    console.log(
      'PASS disabled, malformed selections, separate approvals, expiry, unknown keys, exact audience, act, replay and concurrent proof use.'
    );

    await configure(p, null, { registered: true });
    const token = await issue(first);
    await request(projects, { token: assertion.get('client_assertion'), status: 401 });
    await request(projects, { token: f.registration(), status: 401 });
    await request(registered, { token, status: 401 });
    await request('/api/agent-applications', { token, status: 401 });
    await request(registered, { token: f.registration({ act: { sub: 'user' } }), status: 403 });
    await request(registered, { token: f.registration({ aud: origin + projects }), status: 401 });
    await request(registered, { token: f.registration({ scope: 'augnes:offer' }), status: 403 });
    assert.equal((await request(registered, { token: f.registration() })).can_create_project, true);
    await request(projects, { token, status: 403, headers: { cookie: 'not-a-login' } });
    await request(projects, { token, status: 403, headers: { 'x-web-planning-project': randomUUID() } });
    for (const suffix of [
      '/transfers',
      '/' + randomUUID() + '/listing',
      '/' + randomUUID() + '/works/' + randomUUID() + '/requests',
    ])
      await request(projects + suffix, { token, status: 404 });
    const empty = await request(projects, { token });
    assert.equal(empty.subject.participant_id, null);
    assert(empty.can_create_project);
    await request(projects, {
      token,
      body: { ...creation, evidence: { ...creation.evidence, source: 'somewhere-else' } },
      status: 403,
    });
    await request(projects, { token, body: { ...creation, confirm: false }, status: 422 });
    await nobody(server.db);
    const created = await request(projects, { token, body: creation });
    const route = projects + '/' + created.project.project_id;
    const track = route + '/works/' + created.saved.work_id;
    assert.equal((await request(projects, { token, body: creation })).replayed, true);
    const body = revision(created.saved);
    const save = await request(track, { token, body });
    assert.equal(save.saved.revision, 2);
    const replay = await request(track, { token, body });
    assert(replay.replayed);
    assert.deepEqual(replay.saved, save.saved);
    assert.equal((await request(track + '/history', { token })).revisions.length, 2);
    await request(track + '/export', { token, status: 404 });
    await request(track, { token, body: { ...body, question: 'A changed request' }, status: 409 });
    await request(track, { token, body: { ...body, request_key: randomUUID() }, status: 409 });
    await request(projects + '/' + randomUUID(), { token, status: 404 });
    const before = await account(server.db);
    assert.equal(before.revisions, 2);
    await configure({ ...p, binding: before.pin, projects: 'read' });
    const reader = await issue(first);
    await request(track, { token: reader, body: revision(save.saved, 3), status: 403 });
    assert.deepEqual((await request(route, { token: reader })).actions, ['history']);
    assert.equal((await request(route, { token, status: 401 })).error, 'agent_token_invalid');
    const checkpoint = await account(server.db);
    await configure({ ...p, binding: before.pin, material: { ...p.material, expires: Date.now() - 1 } });
    assert.equal((await request(route, { token: reader, status: 403 })).error, 'material_expired');
    await configure({ ...p, binding: before.pin, material: { ...p.material, status: 'revoked' } });
    for (const path of [projects, route, track + '/history']) {
      assert.equal((await request(path, { token: reader, status: 403 })).error, 'material_revoked');
    }
    assert.equal((await issue(first, { status: 400 })).error_description, 'material_revoked');
    await configure({ ...p, binding: before.pin, material: { ...p.material, digest: hash('changed') } });
    await request(route, { token: await issue(first), status: 503 });
    await configure({ ...p, binding: before.pin, participation: 'revoked' });
    assert.equal((await request(route, { token, status: 403 })).error, 'participation_revoked');
    assert.deepEqual(await account(server.db), checkpoint);
    console.log(
      'PASS no browse seat, WorkOS separation, one creation and one save after exact replay, read-only, changed source and material revocation.'
    );
  } finally {
    await f.close();
  }
}

async function step(f, p, w, role, key, status = 200) {
  const auth = await f.issue(key, { manage: true });
  return f.request(control, { token: auth, body: { ...w, confirm: role }, status, operation: w.action + '-' + role });
}
async function pair(f, p, action, from, to) {
  const w = windowFor(p.binding, action, to.jwk.kid);
  await f.configure(p, w);
  assert.equal((await step(f, p, w, 'authorize', from)).state, 'awaiting_target');
  await step(f, p, w, 'accept', from, 403);
  const receipt = await step(f, p, w, 'accept', to);
  assert.equal(receipt.version, p.binding.version + 1);
  assert.deepEqual(await step(f, p, w, 'accept', to), receipt);
  p.binding = (await account(f.server.db)).pin;
  await f.configure(p);
}

async function restore(source, destination) {
  // Quiescent application tables only. The isolated token DB is never copied.
  const tables = async (db) =>
    (
      await db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'web_planning_%' ORDER BY name")
        .all()
    ).results.map((r) => r.name);
  const list = await tables(source);
  assert.deepEqual(await tables(destination), list);
  const rows = async (db, name) => (await db.prepare('SELECT * FROM ' + name).all()).results;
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
    const table = 'web_planning_' + suffix;
    assert.equal((await rows(destination, table)).length, 0);
    for (const row of await rows(source, table)) {
      const cols = Object.keys(row);
      await destination
        .prepare(`INSERT INTO ${table} (${cols}) VALUES (${cols.map(() => '?')})`)
        .bind(...Object.values(row))
        .run();
    }
  }
  for (const name of list)
    assert.equal(hash(canonical(await rows(destination, name))), hash(canonical(await rows(source, name))), name);
  console.log(
    'PASS ordered disabled restore, all ' +
      list.length +
      ' application tables matched, separate empty exchange database.'
  );
}

async function interruptedCreation() {
  const source = await fixture('interrupted');
  const p = policyFor(source.origin);
  try {
    await source.configure(p);
    const db = source.server.db;
    // Interrupt the project batch after the independently metered call.
    await db
      .prepare(
        `CREATE TRIGGER stop_first_project BEFORE INSERT ON web_planning_workspace
       BEGIN SELECT RAISE(ABORT,'interrupted_project_batch'); END`
      )
      .run();
    await source.request(projects, { token: await source.issue(first), body: creation, status: 503 });
    await db.prepare('DROP TRIGGER stop_first_project').run();
    await source.configure(null);
    const original = source.server.db;
    const id = await original
      .prepare('SELECT participant_id FROM web_planning_agent_connection')
      .first('participant_id');
    const target = { workspace_id: p.workspace_id, participant_id: id, expected_version: 0 };
    const inspect = (db, policy) => inspectAgentCustody(db, target, { key_policy: JSON.stringify(policy) });
    const { checkpoint } = await inspect(original, p);
    assert.equal(checkpoint.allocation, 'unallocated');
    assert.equal(checkpoint.calls, 1);
    assert.equal(checkpoint.seats, 0);
    assert.equal(checkpoint.projects, 0);
    const copy = await fixture('interrupted-copy', { empty: true });
    try {
      await restore(original, copy.server.db);
      assert.deepEqual((await inspect(copy.server.db, p)).checkpoint, checkpoint);
      await assert.rejects(rebuildBetaUsage(copy.server.db), /protected pre-allocation/);
      await assert.rejects(
        rebuildBetaUsage(copy.server.db, { unallocatedKeyCheckpoint: { ...checkpoint, calls: 2 } }),
        /protected pre-allocation/
      );
      await rebuildBetaUsage(copy.server.db, { unallocatedKeyCheckpoint: checkpoint });
      await copy.configure(p);
      const saved = await copy.request(projects, { token: await copy.issue(first), body: creation });
      assert.equal(saved.subject.participant_id, id);
      const completed = await account(copy.server.db);
      assert.equal(completed.calls, 2);
      assert.equal(completed.revisions, 1);
      // A completed checkpoint cannot authenticate the older empty snapshot.
      const pinned = { ...p, binding: completed.pin };
      const assigned = (await inspect(copy.server.db, pinned)).checkpoint;
      assert.equal(assigned.allocation, 'assigned');
      await assert.rejects(
        rebuildBetaUsage(copy.server.db, { unallocatedKeyCheckpoint: checkpoint }),
        /Missing or changed pre-allocation/
      );
      await assert.rejects(inspect(original, pinned), /Missing assigned key project/);
      await assert.rejects(
        rebuildBetaUsage(original, { unallocatedKeyCheckpoint: assigned }),
        /protected pre-allocation/
      );
      await source.configure(pinned);
      const token = await source.issue(first);
      await source.request(projects, { token, status: 503 });
      await source.request(projects, { token, body: creation, status: 503 });
      assert.equal(await source.server.db.prepare('SELECT calls FROM web_planning_agent_connection').first('calls'), 1);
      await source.configure(null);
      const lost = await source.server.db
        .prepare('DELETE FROM web_planning_agent_connection WHERE workspace_id=? AND participant_id=?')
        .bind(p.workspace_id, id)
        .run();
      assert.equal(lost.meta.changes, 1);
      await assert.rejects(
        rebuildBetaUsage(source.server.db, { unallocatedKeyCheckpoint: checkpoint }),
        /Missing or changed pre-allocation/
      );
      await nobody(source.server.db);
      console.log('PASS a missing or already assigned connection cannot consume a pre-allocation checkpoint.');
      console.log(
        'PASS interrupted first creation restored only with exact prior checkpoint. Same participant, 1 to 2 calls, 0 to 1 seat. Assigned owner rejected stale restore.'
      );
    } finally {
      await copy.close();
    }
  } finally {
    await source.close();
  }
}

async function recovery() {
  const f = await fixture('custody');
  const { configure, server, issue, request } = f;
  const p = policyFor(f.origin);
  try {
    await configure(p);
    const oldToken = await issue(first);
    const open = await request(projects, { token: oldToken, body: creation });
    const route = projects + '/' + open.saved.project_id;
    const track = route + '/works/' + open.saved.work_id;
    const id = open.subject.participant_id;
    p.binding = (await account(server.db)).pin;
    const enroll = windowFor(p.binding, 'enroll', reserve);
    await configure({ ...p, management: false }, enroll);
    await request(control, { token: oldToken, status: 404 });
    await configure(p, enroll);
    await request(projects, { token: oldToken, status: 404 });
    await request(control, { token: oldToken, body: { ...enroll, confirm: 'authorize' }, status: 401 });
    await step(f, p, enroll, 'accept', spare, 409);
    await step(f, p, enroll, 'authorize', first);
    await configure({ ...p, suspended: [primary] }, enroll);
    assert.equal((await issue(spare, { manage: true, status: 400 })).error_description, 'key_suspended');
    await configure(p, enroll);
    const intended = await issue(spare, { manage: true });
    await request(control, {
      token: intended,
      body: { ...enroll, confirm: 'accept', operation_id: randomUUID() },
      status: 403,
    });
    await request(control, { token: intended, body: { ...enroll, confirm: 'accept' } });
    p.binding = (await account(server.db)).pin;
    assert.equal(p.binding.standby, reserve);
    await configure(p);
    await request(route, { token: intended, status: 403 });
    assert.equal((await issue(spare, { status: 400 })).error_description, 'key_not_active');
    await pair(f, p, 'replace', first, replacement);
    assert.equal(p.binding.active, next);
    assert.equal(p.binding.standby, reserve);
    await request(route, { token: oldToken, status: 403 });
    const saved = (await request(track, { token: await issue(replacement), body: revision(open.saved) })).saved;
    assert.equal(saved.revision, 2);
    const checkpoint = await account(server.db);
    assert.equal(checkpoint.calls, 2);
    const target = { workspace_id: p.workspace_id, participant_id: id, expected_version: 2 };
    const held = { ...p, suspended: [next, reserve] };
    const audit = (db, policy) => inspectAgentCustody(db, target, { key_policy: JSON.stringify(policy) });
    const before = await audit(server.db, held);
    assert.equal(before.coverage, 'covered');
    assert.deepEqual(before.policy, { digest: hash(JSON.stringify(held)), matches: true, active: true, standby: true });
    const wrongPin = { ...p.binding, active: reserve, standby: next };
    assert.equal((await audit(server.db, { ...held, binding: wrongPin })).coverage, 'incomplete');
    assert.equal((await audit(server.db, { ...held, binding: { ...p.binding, version: 1 } })).coverage, 'incomplete');
    assert.equal((await audit(server.db, { ...p, suspended: [next] })).coverage, 'incomplete');
    assert.equal((await audit(server.db, { ...p, suspended: [reserve] })).coverage, 'incomplete');
    assert.equal((await audit(server.db, { ...held, designation_id: randomUUID() })).coverage, 'incomplete');
    assert.equal((await inspectAgentCustody(server.db, target, [])).coverage, 'unknown');
    assert.equal((await audit(server.db, { ...held, keys: [] })).coverage, 'unknown');
    await configure({ ...p, binding: { ...p.binding, standby: null } });
    await request(route, { token: await issue(replacement), status: 503 });
    await configure(p);
    const currentToken = await issue(replacement);
    await configure(held);
    await request(route, { token: currentToken, status: 403 });
    const operation = windowFor(p.binding, 'recover', reserve);
    await configure(held, operation);
    assert.equal((await issue(spare, { manage: true, status: 400 })).error_description, 'key_suspended');
    await configure(null);
    const restored = await fixture('restored', { empty: true });
    try {
      await restore(server.db, restored.server.db);
      await restored.request(route, { token: currentToken, status: 404 });
      const current = () => restored.server.db;
      assert.deepEqual(await audit(current(), held), before);
      const unheld = await audit(current(), p);
      assert.deepEqual(unheld.checkpoint, before.checkpoint);
      assert.equal(unheld.coverage, 'incomplete');
      assert.notEqual(unheld.policy.digest, before.policy.digest);
      console.log(
        'B5_RESTORE ' +
          JSON.stringify({
            generation: before.checkpoint.version,
            calls: before.checkpoint.calls,
            checkpoint: before.checkpoint.digest,
            suspension: before.policy,
            unheld: unheld.coverage,
          })
      );
      await rebuildBetaUsage(current());
      await restored.configure(p);
      await restored.request(route, { token: currentToken, status: 401 });
      const fresh = await restored.issue(replacement);
      await restored.configure(held);
      await restored.request(route, { token: fresh, status: 403 });
      for (const key of [spare, replacement])
        assert.equal((await restored.issue(key, { status: 400 })).error_description, 'key_suspended');
      await restored.configure({ ...p, suspended: [reserve] }, operation);
      assert.equal((await restored.issue(spare, { manage: true, status: 400 })).error_description, 'key_suspended');
      await restored.configure({ ...p, suspended: [next] }, operation);
      assert.equal((await restored.issue(spare, { manage: true, status: 400 })).error_description, 'key_suspended');
      await restored.configure({ ...p, participation: 'frozen' }, operation);
      assert.equal(
        (await restored.issue(spare, { manage: true, status: 400 })).error_description,
        'participation_frozen'
      );
      await restored.configure(p, operation);
      await step(restored, p, operation, 'recover', replacement, 403);
      assert.equal((await step(restored, p, operation, 'recover', spare)).version, 3);
      const recovered = await account(current());
      assert.deepEqual(recovered, {
        ...checkpoint,
        pin: { participant_id: id, version: 3, active: reserve, standby: null },
      });
      p.binding = recovered.pin;
      await restored.configure(p);
      const read = await restored.request(route, { token: await restored.issue(spare) });
      assert.deepEqual(read.head, saved);
      assert.equal(read.subject.participant_id, id);
      await restored.request(route, { token: fresh, status: 403 });
      const reuse = windowFor(p.binding, 'recover', reserve);
      await restored.configure(p, reuse);
      await step(restored, p, reuse, 'recover', spare, 409);
      const fourth = { ...p, keys: [...p.keys, other.jwk] };
      await pair(restored, fourth, 'enroll', spare, other);
      const remove = windowFor(fourth.binding, 'remove', other.jwk.kid);
      await restored.configure(fourth, remove);
      await step(restored, fourth, remove, 'remove', spare);
      const after = await account(current());
      assert.equal(after.pin.version, 5);
      assert.equal(after.pin.standby, null);
      assert.equal(after.calls, 3);
      await rebuildBetaUsage(current());
      await restored.configure(null);
      const foreign = await restored.server.db
        .prepare("UPDATE web_planning_agent_control SET target_key='unknown/credential' WHERE version=1")
        .run();
      assert.equal(foreign.meta.changes, 1);
      await assert.rejects(rebuildBetaUsage(current()), { code: 'agent_control_unavailable' });
      const broken = await restored.server.db.prepare('DELETE FROM web_planning_agent_control WHERE version=1').run();
      assert.equal(broken.meta.changes, 1);
      const lost = { ...target, expected_version: 5 };
      await assert.rejects(inspectAgentCustody(restored.server.db, lost, { key_policy: JSON.stringify(fourth) }), {
        code: 'agent_control_unavailable',
      });
      await assert.rejects(rebuildBetaUsage(restored.server.db), { code: 'agent_control_unavailable' });
      await restored.configure({ ...fourth, binding: after.pin });
      await restored.request(route, { token: await restored.issue(spare), status: 503 });
      console.log(
        'PASS unknown/incomplete/covered, restored active + standby suspension, frozen maintenance, v2 → v3 recovery, new standby removal v5, incomplete restore refused.'
      );
    } finally {
      await restored.close();
    }
  } finally {
    await f.close();
  }
}

async function daily() {
  const f = await fixture('daily');
  const { origin, configure, request, issue, server } = f;
  const p = policyFor(origin);
  try {
    await configure(p);
    const token = await issue(first);
    const created = await request(projects, { token, body: creation });
    p.binding = (await account(server.db)).pin;
    await pair(f, p, 'enroll', first, spare);
    await pair(f, p, 'replace', first, replacement);
    const route = projects + '/' + created.saved.project_id;
    const track = route + '/works/' + created.saved.work_id;
    const active = await issue(replacement);
    let saved = created.saved;
    for (let n = 1; n <= 10; n++) {
      const read = await request(route, { token: active });
      assert.deepEqual(read.head, saved);
      if (n < 10) saved = (await request(track, { token: active, body: revision(saved, n + 1) })).saved;
    }
    const full = await account(server.db);
    assert.equal(full.calls, 20);
    assert.equal(full.revisions, 10);
    const w = windowFor(p.binding, 'recover', reserve);
    await configure(p, w);
    await step(f, p, w, 'recover', spare);
    const after = await account(server.db);
    assert.deepEqual(after, { ...full, pin: { ...full.pin, active: reserve, standby: null, version: 3 } });
    p.binding = after.pin;
    await configure(p);
    const recovered = await issue(spare);
    assert.equal((await request(route, { token: recovered, status: 429 })).error, 'agent_call_limit');
    assert.deepEqual(await account(server.db), after);
    await configure(p, null, { days: 1 });
    await request(route, { token: recovered, status: 401 });
    assert.equal((await issue(spare, { status: 400 })).error, 'invalid_client');
    const nextDay = await request(route, { token: await issue(spare, { days: 1 }) });
    assert.deepEqual(nextDay.head, saved);
    assert.equal(nextDay.subject.participant_id, created.subject.participant_id);
    const reset = await account(server.db);
    assert.equal(reset.calls, 1);
    assert.notEqual(reset.day, full.day);
    assert.equal(reset.revisions, 10);
    await configure(p, null, { days: 180 });
    assert.deepEqual((await request(route, { token: await issue(spare, { days: 180 }) })).head, saved);
    assert.equal((await account(server.db)).calls, 1);
    console.log(
      'PASS 1 creation + 9 saves + 10 resumes = 20. v3 standby recovery preserved 10 revisions and 20 calls. Next 429. Virtual UTC +1 and +180 days, fresh proof, same head.'
    );
    console.log(
      'Peak statements per HTTP request (both D1 bindings): ' + Math.max(...f.metrics.map((r) => r.statements))
    );
  } finally {
    await f.close();
  }
}

async function capacity() {
  const f = await fixture('capacity');
  try {
    const p = policyFor(f.origin);
    await f.configure(p);
    const token = await f.issue(first);
    const db = f.server.db;
    const authors = Array.from({ length: 10 }, (_, i) => hash('synthetic-author-' + i));
    await db.batch(
      authors.map((a) =>
        db
          .prepare('INSERT INTO web_planning_beta_author(workspace_id,principal_hash) VALUES (?,?)')
          .bind(p.workspace_id, a)
      )
    );
    assert.equal((await f.request(projects, { token })).can_create_project, false);
    await f.request(projects, { token, body: creation, status: 429 });
    assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_agent_connection').first('n'), 0);
    await db.prepare('DELETE FROM web_planning_beta_author WHERE principal_hash=?').bind(authors[9]).run();
    assert.equal((await f.request(projects, { token })).can_create_project, true);
    const created = await f.request(projects, { token, body: creation });
    assert.equal(created.saved.revision, 1);
    assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_beta_author').first('n'), 10);
    assert.equal((await f.request(projects, { token })).can_create_project, false);
    await f.request(projects, { token, body: { ...creation, request_key: randomUUID() }, status: 409 });
    assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_beta_projects').first('n'), 1);
    assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_agent_owner').first('n'), 1);
    console.log('PASS full author table refused admission, one of ten seats and one project only.');
  } finally {
    await f.close();
  }
}

await admissions();
await capacity();
await interruptedCreation();
await recovery();
await daily();
