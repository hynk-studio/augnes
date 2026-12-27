import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { importDrafts, reviewQueue, translations } from './i18n-review.mjs';

const sources = { greeting: 'Hello {name} ({count})' };
const drafts = { ko: { greeting: '안녕 {name} ({count})' } };
const queue = reviewQueue(sources, drafts, {});
const task = queue.find(row => row.locale === 'ko');
const review = { ko: { greeting: { digest: task.digest, reviewer: 'test reviewer' } } };

test('review applies to one exact source, draft, key and locale', () => {
  const pending = reviewQueue(sources, drafts, review);
  assert.equal(pending.length, queue.length - 1);
  assert.ok(pending.every(row => row.draft === null && row.locale !== 'ko'));
  assert.throws(() => importDrafts(pending, [task]), /Stale/);
  const changedSource = reviewQueue({ greeting: 'Hi {name} ({count})' }, drafts, review);
  const changedDraft = reviewQueue(sources, { ko: { greeting: '{name}님 ({count})' } }, review);
  for (const changed of [changedSource, changedDraft]) {
    assert.equal(changed.length, queue.length);
    assert.throws(() => importDrafts(changed, [task]), /Stale/);
  }
  const renamed = { greeting: 'Hi {name} ({total})' };
  assert.throws(() => reviewQueue(renamed, drafts, review), /Placeholder mismatch/);
  const repair = reviewQueue(renamed, drafts, review, { allowStalePlaceholders: true });
  const updated = { ...repair.find(row => row.locale === 'ko'), draft: '{name}님 ({total})' };
  assert.equal(importDrafts(repair, [updated]).ko.greeting, updated.draft);
  const fakeApproval = { ja: { greeting: { digest: pending[0].digest, reviewer: 'test' } } };
  assert.deepEqual(reviewQueue(sources, drafts, fakeApproval), queue);
  assert.throws(() => reviewQueue(sources, drafts, { ko: { greeting: { ...review.ko.greeting, reviewer: '' } } }));
  assert.throws(() => reviewQueue(sources, { ko: { unexpected: 'x' } }, {}), /Unknown/);
  assert.throws(() => reviewQueue(sources, drafts, { en: {} }), /target locale/);
});

test('import normalizes plain text, permits reordering and rejects an entire invalid batch', () => {
  const missing = queue.find(row => row.locale === 'fr');
  const valid = { ...missing, draft: '{count} e\u0301le\u0300ves, {name}' };
  assert.deepEqual(importDrafts(queue, [valid]), { fr: { greeting: '{count} élèves, {name}' } });
  for (const batch of [null, [], {}, [null], [valid, valid], [{ ...valid, reviewer: 'self' }]]) {
    assert.throws(() => importDrafts(queue, batch));
  }
  for (const change of [{ locale: 'en' }, { key: '__proto__' }, { source: 'Edited' }, { digest: 'old' }]) {
    assert.throws(() => importDrafts(queue, [{ ...valid, ...change }]), /Stale/);
  }
  for (const draft of [
    null, 1, '', ' ', '{name}', '{name} {name} {count}', '{n} {count}', '{{name}} {count}',
    '<b>{name}</b> {count}', '{name}\u202e {count}', '{name}\n{count}', '{name}\u0000{count}',
  ]) {
    assert.throws(() => importDrafts(queue, [valid, { ...task, draft }]));
    assert.throws(() => reviewQueue(sources, { ko: { greeting: draft } }, {}));
  }
});

test('CLI emits deterministic JSON, rejects malformed input and checks release readiness', () => {
  const script = fileURLToPath(new URL('./i18n-review.mjs', import.meta.url));
  const run = (command, input) => spawnSync(process.execPath, [script, command], { input, encoding: 'utf8' });
  const status = JSON.parse(run('check').stdout);
  const output = run('queue').stdout;
  assert.equal(run('queue').stdout, output);
  const rows = JSON.parse(output);
  assert.equal(rows.length, status.missing + status.unreviewed);
  if (rows.length) {
    const [first] = rows;
    const draft = 'Test ' + first.source;
    const imported = run('import', JSON.stringify([{ ...first, draft }]));
    const expected = structuredClone(translations);
    (expected[first.locale] ??= {})[first.key] = draft.normalize('NFC');
    assert.deepEqual(JSON.parse(imported.stdout), expected);
  }
  const malformed = run('import', '{');
  assert.equal(malformed.status, 1);
  assert.equal(malformed.stdout, '');
  const release = run('release');
  assert.equal(release.status, rows.length ? 1 : 0);
  if (rows.length) assert.match(release.stderr, /awaiting current review/);
});
