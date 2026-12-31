// Each command gets a new process. No project ID, open handle or original
// plan is passed to the successor. Only throwaway databases are touched.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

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
  invoke('create', 'first', plan, /EEXIST/);
  const second = invoke('create', 'second', { setup });
  assert.notEqual(second.project_id, start.project_id);
  assert.equal(invoke('export', 'second').format, 'web_planning_export.v0.1');

  const resumed = invoke('resume', 'first');
  assert.deepEqual(resumed, start);
  assert.equal(resumed.next_steps[0].text, 'Check the south ramp.');
  assert.deepEqual(invoke('read', 'first', ['2', '0']), Buffer.from(notice));
  assert.deepEqual(invoke('read', 'first', ['2', '1']), bytes);
  const update = {
    expected: resumed.head,
    notes: [
      { kind: 'Decision', source: 'Successor', text: 'Use the south ramp.', basis: 2 },
      { kind: 'Open question', source: 'Successor', text: 'Any Sunday service?' },
    ],
    files: [resumed.files[0], { name: 'map.md', role: 'report', text: 'South ramp' }],
  };
  invoke('append', 'second', { ...update, expected: { ...second.head, work_id: start.head.work_id } },
    /Project or head changed/);
  assert.deepEqual(invoke('resume', 'second'), second);
  const changed = invoke('append', 'first', update);
  assert.equal(changed.head.revision, 3);
  assert.equal(changed.next_steps[0].text, 'Any Sunday service?');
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
  console.log('PASS project creation, succession, attachment bytes, history, isolation, refusals and export integrity');
} finally {
  rmSync(root, { recursive: true, force: true });
}
