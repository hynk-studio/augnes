// Exercise reviewed selections against the real project writer in an isolated directory.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import proposals from '../../apps/web_planning/src/file-name-proposals.cjs';

const root = mkdtempSync(join(process.env.AUGNES_CANONICAL_TEMP_ROOT || tmpdir(), 'study-selection-'));
const dir = join(root, 'study');
function run(args, input, refusal) {
  const command = ['create', 'append', 'resume'].includes(args[0]) ? 'cli.mjs' : 'selection.mjs';
  const result = spawnSync(process.execPath, [join(import.meta.dirname, command), ...args], {
    input: input && JSON.stringify(input), timeout: 20000, killSignal: 'SIGKILL',
  });
  assert.ifError(result.error);
  if (refusal) {
    assert.equal(result.status, 1);
    assert.match(result.stderr.toString(), refusal);
    assert.equal(result.stdout.length, 0);
    return;
  }
  assert.equal(result.status, 0, result.stderr.toString());
  return args[0] === 'read' ? result.stdout : JSON.parse(result.stdout);
}

try {
  const long = '글'.repeat(52) + '.txt';
  const names = proposals.proposedFileNames([long], [long, 'draft.md', 'draft.md', '1-draft.md']);
  assert.deepEqual(names, ['1-' + '글'.repeat(51) + '.txt', '2-draft.md', '3-draft.md', '1-draft.md']);
  assert(names.every(name => Buffer.byteLength(name) <= 160));
  const setup = { name: 'Drafts', purpose: 'Compare two drafts.', judgment: { source: 'Editor', text: 'Review both.' },
    unfinished: 'Which title?', next_action: 'Read both drafts.' };
  const notes = [{ kind: 'Observation', source: 'A', text: 'Private observation.' }];
  const a = { name: 'draft.md', role: 'source', text: 'A private reply.' };
  const b = { name: a.name, role: a.role, data: 'AP8=' };
  const plan = { setup, revisions: [{ notes, files: [a, b] }] };
  const preview = run(['preview'], plan);
  assert.deepEqual(preview.changes.map(f => f.proposed), ['1-draft.md', '2-draft.md']);
  assert(!JSON.stringify(preview).includes('private'));
  run(['rename', preview.preview_sha256], { ...plan, setup: { ...setup, name: 'Changed' } }, /Preview again/);
  const reviewed = run(['rename', preview.preview_sha256], plan);
  const saved = run(['create', dir, '-'], reviewed);
  const retained = saved.files[0];
  const update = { expected: saved.head, notes: [{ kind: 'Decision', source: 'B', text: 'Use the first.', basis: 2 }],
    files: [{ ...a, name: retained.name, text: 'Later draft.' }, retained] };
  const proposal = run(['preview'], update);
  assert.deepEqual(proposal.changes.map(row => row.index), [0]);
  const ready = run(['rename', proposal.preview_sha256], update);
  assert.deepEqual(ready.files[1], retained);
  assert.deepEqual(ready.expected, saved.head);
  const head = run(['append', dir, '-'], ready);
  assert.equal(head.head.revision, 3);
  assert(!head.files.some(f => f.digest === saved.files[1].digest));
  const db = join(dir, 'project.sqlite'), before = readFileSync(db);
  const { bases } = run(['basis', dir, '3']);
  assert.equal(bases.length, 1);
  assert.equal(bases[0].cited_by[0].kind, 'Decision');
  assert.deepEqual(bases[0].files, saved.files.map((f, index) => ({ index, ...f })));
  const fp = bases[0].fingerprint;
  assert.deepEqual(run(['read', dir, '2', '0', fp]), Buffer.from(a.text));
  assert.deepEqual(run(['read', dir, '2', '1', fp]), Buffer.from(b.data, 'base64'));
  run(['read', dir, '3', '1', fp], undefined, /Revision changed/);
  run(['read', dir, '2', '2', fp], undefined, /Unknown file index/);
  run(['append', dir, '-'], ready, /Project or head changed/);
  assert.deepEqual(readFileSync(db), before);
  console.log('Selection preview, explicit rename, pinned basis, exact bytes and unchanged head passed.');
} finally {
  rmSync(root, { recursive: true, force: true });
}
