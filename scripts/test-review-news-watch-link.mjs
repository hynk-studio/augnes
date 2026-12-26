import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import graph from '../apps/web_planning/src/news-watch-ai-history.json' with { type: 'json' };
import { reviewLink } from './review-news-watch-link.mjs';

const record = id => graph.nodes.find(n => n.id === id);
const proposal = (from = 'a5', to = 'c2') => ({
  schema:'augnes.news-watch.link-proposal.v1', status:'pending', asOf:graph.asOf,
  from, to, type:'reference', source:record(to).url,
  locator:'Test section "A"', reason:'Synthetic candidate for validation only.',
});
const check = candidate => reviewLink(JSON.stringify(candidate));

test('pending candidates carry the original records and overlap into human review', () => {
  const candidate = proposal();
  const before = JSON.stringify(graph);
  const result = check(candidate);
  assert.equal(result.status, 'needs_human_review');
  assert.deepEqual(result.candidate, candidate);
  assert.deepEqual(result.from, record('a5'));
  assert.deepEqual(result.to, record('c2'));
  assert.equal(result.sameDay, false);
  assert.equal(result.overlap.length, 2);
  assert(result.overlap.some(g => g.members.includes('c4')));
  assert.equal(JSON.stringify(graph), before);
  for (const [from, to] of [['o02','a0'], ['a0','o02']]) {
    assert.equal(check(proposal(from, to)).sameDay, true);
  }
});

test('rejects malformed, stale, spoofed, duplicate and unsupported proposals', () => {
  assert.equal(reviewLink('{').error, 'invalid_json');
  const repeated = '{"status":"accepted",' + JSON.stringify(proposal()).slice(1);
  assert.equal(reviewLink(repeated).error, 'duplicate_field');
  for (const bad of [null, [], {}, {...proposal(), approved:true}, {...proposal(), from:3}]) {
    assert.equal(check(bad).error, 'invalid_fields');
  }
  for (const [change, error] of [
    [{schema:graph.schema}, 'wrong_schema'], [{asOf:'2000-01-01'}, 'wrong_snapshot'],
    [{status:'accepted'}, 'not_pending'], [{from:'fake'}, 'unknown_record'],
    [{type:'cause'}, 'unknown_type'], [{source:record('a5').url}, 'wrong_target_url'],
    [proposal('a5', 'a5'), 'self_link'], [proposal('c2', 'a5'), 'reverse_chronology'],
    [proposal('a5', 'b0'), 'already_linked'], [proposal('b0', 'a5'), 'already_linked'],
    [{locator:' '}, 'invalid_locator'], [{reason:'\n'}, 'invalid_reason'],
    [{locator:'a'.repeat(301)}, 'invalid_locator'], [{reason:'a'.repeat(1501)}, 'invalid_reason'],
  ]) {
    assert.deepEqual(check({...proposal(), ...change}), {schema:'augnes.news-watch.link-review.v1', status:'invalid', error});
  }
});

test('CLI reads one local file without modifying it and fails with JSON on stderr', () => {
  const cli = fileURLToPath(new URL('./review-news-watch-link.mjs', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'news-watch-review-'));
  const path = join(dir, 'candidate.json');
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], {cwd:dir, encoding:'utf8', timeout:5000});
  try {
    const text = JSON.stringify(proposal());
    writeFileSync(path, text);
    const ok = run(path);
    assert.equal(ok.status, 0, ok.stderr);
    assert.deepEqual(JSON.parse(ok.stdout), reviewLink(text));
    assert.equal(readFileSync(path, 'utf8'), text);
    const failures = [run(), run(path, path), run(dir)];
    for (const bytes of [Buffer.from([0xff]), Buffer.alloc(65537), '{}']) {
      writeFileSync(path, bytes);
      failures.push(run(path));
    }
    for (const failure of failures) {
      assert.equal(failure.status, 1);
      assert.equal(failure.stdout, '');
      assert.equal(JSON.parse(failure.stderr).status, 'invalid');
    }
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
});
