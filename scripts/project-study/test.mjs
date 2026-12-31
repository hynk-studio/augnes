// Each command gets a new process. No project ID, open handle or original
// plan is passed to the successor. Only throwaway databases are touched.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { contract, readWorkResume, withProject } from './local.mjs';

const root = mkdtempSync(join(process.env.AUGNES_CANONICAL_TEMP_ROOT || tmpdir(), 'project-study-'));
const cli = join(import.meta.dirname, 'cli.mjs');
function invoke(command, name, input, refusal) {
  const dir = join(root, name);
  const args = command === 'read' ? input : input ? ['-'] : [];
  const result = spawnSync(process.execPath, [cli, command, dir, ...args], {
    input: args[0] === '-' ? JSON.stringify(input) : undefined,
    timeout: 20000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024,
  });
  assert.ifError(result.error);
  const error = result.stderr.toString();
  if (refusal) {
    assert.equal(result.status, 1, error);
    assert.match(error, refusal);
    assert.equal(result.stdout.length, 0);
    return;
  }
  assert.equal(result.status, 0, error);
  return command === 'read' ? result.stdout : JSON.parse(result.stdout);
}

const setup = {
  name: 'Access map', purpose: 'Select a route for Saturday.',
  judgment: { source: 'Draft', text: 'Use the north gate.' },
  unfinished: 'Is the lift available?', next_action: 'Check the service schedule.',
};
const notice = '운행 중단\r\n';
const bytes = Buffer.from([0, 255, 3, 10]);
const evidence = {
  notes: [
    { kind: 'Observation', source: 'Bulletin', text: 'Lift closed Saturday.', basis: 1 },
    { kind: 'Next check', source: 'Editor', text: 'Check the south ramp.' },
  ],
  files: [
    { name: 'notice.txt', role: 'source', text: notice },
    { name: 'survey.bin', role: 'results', data: bytes.toString('base64') },
  ],
};

try {
  const plan = { setup, revisions: [evidence] };
  const start = invoke('create', 'first', plan);
  assert.equal(start.head.revision, 2);
  const record = invoke('environment', 'first');
  const { environment } = record;
  assert.equal(record.initial_plan_digest, contract.hash(contract.canonical(plan)));
  assert.match(environment.commit, /^[0-9a-f]{40}$/);
  assert.equal(environment.format, 'augnes.project-study.v2');
  assert.equal(environment.runtime.node, process.versions.node);
  assert.equal(environment.runtime.sqlite, process.versions.sqlite);
  assert.match(environment.source_digest, /^sha256:[0-9a-f]{64}$/);
  assert.match(environment.migrations.digest, /^sha256:[0-9a-f]{64}$/);
  invoke('create', 'first', plan, /EEXIST/);
  const second = invoke('create', 'second', { setup });
  assert.notEqual(second.project_id, start.project_id);
  assert.equal(invoke('export', 'second').format, 'web_planning_export.v0.1');

  const resumed = invoke('resume', 'first');
  assert.deepEqual(resumed, start);
  // Compare every field exposed by the native service, including future additions.
  const native = await withProject(join(root, 'first'), 'resume', undefined,
    async ctx => readWorkResume(await ctx.request(), ctx.chain));
  assert.deepEqual(resumed.resume, JSON.parse(JSON.stringify(native)));
  assert.deepEqual(resumed.head, native.head);
  assert.deepEqual(resumed.next_steps, native.next_steps);
  assert.equal(resumed.next_steps[0].text, 'Check the south ramp.');
  assert.deepEqual(invoke('read', 'first', ['2', '0']), Buffer.from(notice));
  assert.deepEqual(invoke('read', 'first', ['2', '1']), bytes);
  const update = {
    expected: resumed.head,
    notes: [
      { kind: 'Decision', source: 'Successor', text: 'Use the south ramp.', basis: 2 },
      { kind: 'Open question', source: 'Successor', text: 'Any Sunday service?' },
      evidence.notes[1],
    ],
    files: [resumed.files[0], { name: 'map.md', role: 'report', text: 'South ramp' }],
  };
  invoke('append', 'second', { ...update, expected: { ...second.head, work_id: start.head.work_id } },
    /Project or head changed/);
  assert.deepEqual(invoke('resume', 'second'), second);
  const changed = invoke('append', 'first', update);
  assert.equal(changed.head.revision, 3);
  assert.equal(changed.next_steps[0].text, 'Any Sunday service?');
  assert.equal(changed.next_steps[0].basis.revision, 3);
  assert.deepEqual(changed.next_steps[1], resumed.next_steps[0]);
  assert.deepEqual(invoke('environment', 'first'), record);
  invoke('append', 'first', update, /Project or head changed/);
  invoke('append', 'first', { ...update, expected: changed.head, files: [resumed.files[1]] },
    /file_not_in_saved_selection/);
  assert.deepEqual(invoke('resume', 'first'), changed);
  const history = invoke('history', 'first');
  assert.equal(history.length, 3);
  assert.equal(history[2].notes.find(n => n.kind === 'Decision').basis, 2);
  assert.equal(history[1].notes.find(n => n.kind === 'Observation').basis, 1);
  assert.deepEqual(invoke('read', 'first', ['2', '1']), bytes);
  const exported = invoke('export', 'first');
  assert.equal(exported.format, 'web_planning_export.v0.3');
  assert.equal(exported.revisions[2].predecessor, resumed.head.fingerprint);
  assert.equal(exported.revisions[2].fingerprint, changed.head.fingerprint);
  assert.equal(exported.files.length, 3);

  // Simulate a study created on another revision. Metadata remains available
  // for recovery. Neither a matching work head nor an unchanged schema suffices.
  const other = join(root, 'second', 'project.sqlite');
  const fixture = new DatabaseSync(other);
  try {
    fixture.exec("UPDATE study_v2 SET metadata = json_set(metadata, '$.environment.commit', 'different')");
  } finally {
    fixture.close();
  }
  const snapshot = readFileSync(other);
  assert.equal(invoke('environment', 'second').environment.commit, 'different');
  invoke('resume', 'second', undefined, /environment changed/);
  invoke('append', 'second', { expected: second.head, ...evidence }, /environment changed/);
  assert.deepEqual(readFileSync(other), snapshot);
  const older = new DatabaseSync(other);
  try {
    older.exec('ALTER TABLE study_v2 RENAME TO study_v1');
  } finally {
    older.close();
  }
  invoke('resume', 'second', undefined, /original checkout/);

  const bad = { ...evidence, notes: [{ ...evidence.notes[0], basis: 3 }] };
  invoke('create', 'failed', { setup, revisions: [evidence, bad] }, /Unknown basis/);
  assert(!existsSync(join(root, 'failed')));
  const unrelated = join(root, 'project.sqlite');
  writeFileSync(unrelated, 'unrelated');
  invoke('append', '.', update, /not a database/);
  assert.equal(readFileSync(unrelated, 'utf8'), 'unrelated');

  // Damage a synthetic attachment while preserving its byte count.
  const db = new DatabaseSync(join(root, 'first', 'project.sqlite'));
  try {
    db.prepare('UPDATE web_planning_file SET body = zeroblob(bytes) WHERE digest = ?').run(resumed.files[1].digest);
  } finally {
    db.close();
  }
  invoke('read', 'first', ['2', '1'], /file_content_integrity/);
  invoke('export', 'first', undefined, /file_content_integrity/);
  invoke('append', 'first', { ...update, expected: changed.head, files: [] }, /file_content_integrity/);
  assert.deepEqual(invoke('resume', 'first'), changed);
  console.log('PASS study pinning, native resume parity, succession, attachment bytes, isolation, refusals and export');
} finally {
  rmSync(root, { recursive: true, force: true });
}
