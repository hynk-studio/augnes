import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import graph from '../apps/web_planning/src/news-watch-ai-history.json' with { type:'json' };
import { block, parseLedger, run } from './news-watch-desk.mjs';
import { affected, archive, candidate, edition, records, rediscover } from './news-watch-editorial.mjs';
import { inputs, opening, replay } from './news-watch-journal.mjs';
import { reviewLink } from './review-news-watch-link.mjs';

const start = '2026-12-27T05:35:00.000Z';
const slot = n => new Date(Date.parse('2026-12-27T09:30:00Z') + n * 43_200_000).toISOString();
const end = '2027-01-26T05:35:00.000Z';
const register = { source_candidates:Array.from({ length:13 }, (_, i) => ({
  id:'feed' + i, stage:i === 12 ? 'later' : 'pilot', daily_extra:i < 4,
  url:i === 0 ? 'https://rss.arxiv.org/rss/cs.AI' : 'https://example.org/' + i,
})) };
const pack = {
  schema:'augnes.news-watch.assets.preview.v1', edition:'fixture', state:'unpublished_candidate',
  graph:{ schema:graph.schema, archive_digest:archive, asOf:graph.asOf },
  sources:Object.fromEntries(['a5','c2'].map(id => [id, {
    url:records.get(id).url, source_date:records.get(id).date,
  }])),
  claims:[{ id:'CL91', revision:1, node:'a5', locator:'Test paragraph' }],
  checks:[{ id:'C91', revision:2, anchor:'c2', context_nodes:['c2'], claim_refs:['CL91'],
    counterexample:'A different protocol' }],
  questions:[{ id:'Q-T', revision:1, anchor:'c2', check_refs:['C91'],
    state:'proposed', locked_at:null, outcome:null }],
};
// Simulate the owner issuing a record before a separate copy is received.
const issuePin = original => ({
  edition:original.edition,
  digest:'sha256:' + createHash('sha256').update(JSON.stringify(original)).digest('hex'),
});
const pin = issuePin(pack);
const config = inputs(register, pack, pin);
const header = opening(start, config);
const read = (events, until = slot(2)) => replay(header, events, config, until);
const doc = (name, version = 'r1') => ({
  url:'https://example.org/paper/' + name, version, published:'2026-12-26',
  locator:'Table 1', fact:'A trial in one market.',
});
const seed = { id:'baseline', op:'baseline', at:start, source:'feed0', docs:[doc('one')] };
const poll = (n, overrides = {}) => ({
  op:'poll', id:'p' + n, slot:slot(n), at:slot(n), source:'feed0', result:'complete',
  before:n === 0 ? null : 'k' + (n - 1), after:'k' + n, docs:[], reason:null, ...overrides,
});
const screen = (docs, at = slot(1), id = 's') => ({
  id, op:'screen', at, docs, disposition:'investigate', reason:'Scope may have changed.',
});
const draft = { id:'d', op:'propose', at:start, actor:'writer', anchors:['a5'],
  evidence:['baseline:1'], action:'hold', change:'Check the market.', counterexample:'An exception.' };
const review = { op:'review', at:start, id:'r', actor:'reader', proposal:'d',
  verdict:'recommend', rationale:'Read the cited table.' };

const pair = ['a5','b0'];
const comparison = {
  ...pack,
  sources:Object.fromEntries(pair.map(id => [id, {
    url:records.get(id).url, source_date:records.get(id).date,
  }])),
  claims:pair.map((node, i) => ({ id:'CL9' + (i + 1), revision:1, node, locator:'Fixture' })),
  checks:[{ ...pack.checks[0], anchor:pair[0], context_nodes:pair, claim_refs:['CL91','CL92'] }],
  questions:[{ ...pack.questions[0], anchor:pair[0] }],
};
const paired = inputs(register, comparison, issuePin(comparison));
const readPair = events => replay(opening(start, paired), events, paired, slot(2));
const articles = pair.map(id => ({ ...doc('sample'), url:records.get(id).url }));
const both = ['CL91@1','CL92@1','C91@2','Q-T@1'];

test('each cited article contributes once before review with either anchor or both', () => {
  const first = { ...seed, docs:articles };
  for (const anchors of [[pair[0]], [pair[1]], pair]) {
    const proposal = { ...draft, anchors, evidence:['baseline:2','baseline:1'] };
    const result = readPair([first, proposal, review]);
    assert.deepEqual(result.cases[0].references, both);
    assert.equal(result.cases[0].review.verdict, 'recommend');
    assert.equal(result.questionsRegistered, 0);
    assert.deepEqual(result.consumed, { '2026-12-21/bundles':1 });
  }
});

test('a single citation cannot borrow the other claim through a shared check', () => {
  for (const [i, node] of pair.entries()) {
    const first = { ...seed, docs:articles };
    const proposal = { ...draft, anchors:[node], evidence:['baseline:' + (i + 1)] };
    const result = readPair([first, proposal, review]);
    assert.deepEqual(result.cases[0].references, [both[i], 'C91@2','Q-T@1']);
  }
});

test('baseline and pending observations expose references without spending a proposal', () => {
  const first = { ...seed, docs:[{ ...articles[0], version:null }] };
  const events = [first, poll(0), poll(1, { docs:[articles[1], doc('unrelated')] })];
  const result = readPair(events);
  assert.deepEqual(result.documents.map(d => [d.assetNode,d.references]), [
    [pair[0], ['CL91@1','C91@2','Q-T@1']], [pair[1], ['CL92@1','C91@2','Q-T@1']], [null, []],
  ]);
  assert.equal(result.documents[0].versionKnown, false);
  assert.deepEqual(result.pending, ['p1:1','p1:2']);
  assert.deepEqual(result.cases, []);
  assert.deepEqual(result.consumed, {});
  assert.equal(result.questionsRegistered, 0);
  assert.deepEqual(readPair([...events, ...events]).documents, result.documents);
  const proposal = { ...draft, at:slot(1), evidence:['baseline:1','p1:1'] };
  const screened = [...events, screen(['p1:1']), proposal];
  assert.deepEqual(readPair(screened).cases[0].references, both);
  assert.throws(() => readPair([...screened, { ...review, at:slot(1) }]), /unknown/);
});

test('a 30-day schedule has 60 windows, 480 source checks and a short last window', () => {
  const before = read([], start);
  assert.equal(before.scheduled, 60);
  assert.equal(before.next, slot(0));
  assert.equal(before.plan.length, 12);
  assert.deepEqual(before.plan[0].categories, ['cs.AI','cs.CL','cs.LG']);
  assert.equal(read([], slot(0)).open.length, 4);
  assert.equal(read([], slot(1)).missing.length, 4);
  assert.equal(read([], slot(59)).open.length, 12);
  const final = read([], end);
  assert.equal(final.missing.length, 480);
  assert.equal(final.open.length, 0);
  assert.equal(final.next, null);
  assert.throws(() => read([poll(59, { at:end })], end), /outside pilot/);
  assert.throws(() => read([poll(0, { source:'feed4' })]), /unscheduled/);
});

test('107 successes out of 112 still flag one daily source missing five days', () => {
  const events = [];
  for (let i = 0; i < 14; i++) {
    const checks = [];
    for (let j = 0; j < (i % 2 ? 12 : 4); j++) {
      if (j === 11 && i >= 5) continue;
      const first = i === 0 || (i === 1 && j >= 4);
      checks.push({ source:'feed' + j, before:first ? null : 'a', after:'a',
        result:first ? 'complete' : 'unchanged', reason:null, docs:[] });
    }
    events.push({ id:'w' + i, op:'window', checks, slot:slot(i), at:slot(i) });
  }
  const report = read(events, slot(14));
  assert.deepEqual([report.successful, report.expected], [107,112]);
  assert.deepEqual(report.feeds.filter(f => f.escalate).map(f => [f.id, f.longest]), [['feed11',5]]);
});

test('incomplete reads preserve the cursor and are distinct from a verified unchanged list', () => {
  const events = [poll(0), ...['failed','incomplete','unverified'].map((result, i) =>
    poll(i + 1, { result, reason:'Unknown range', before:'k0', after:'k0' }))];
  const gap = read(events, slot(3));
  assert.equal(gap.issues.length, 3);
  assert.equal(gap.feeds[0].cursor, 'k0');
  assert.equal(gap.feeds[0].lastSuccess, slot(0));
  assert.throws(() => read([...events, poll(4)], slot(4)), /stale cursor/);
  assert.throws(() => read([poll(0, { result:'unchanged', after:null })]), /baseline/);
  assert.throws(() => read([poll(0, { result:'failed', reason:'Timeout' })]), /advance/);
  const back = read([...events, poll(4, { before:'k0' })], slot(4)).feeds[0];
  assert.deepEqual([back.consecutive, back.longest, back.cursor], [0,3,'k4']);
});

test('130 discoveries, 120 screened, and one replay leave exactly ten for the next KST day', () => {
  const docs = Array.from({ length:130 }, (_, i) => ({ ...doc(i), published:'2026-12-28' }));
  const events = [poll(0), poll(1, { docs })];
  const received = read(events);
  assert.equal(received.documents.filter(d => d.status === 'discovery').length, 130);
  const first = screen(received.pending.slice(0,120));
  const spent = [...events, first, { ...first }];
  const remaining = read(spent);
  assert.equal(remaining.remaining.screened, 0);
  assert.deepEqual(remaining.pending, received.pending.slice(120));
  assert.equal(remaining.feeds[0].cursor, 'k1');
  assert.throws(() => read([...spent, screen(remaining.pending, slot(2), 's2')]), /budget/);
  const last = screen(remaining.pending, slot(3), 's3');
  const done = read([...spent, last, last], slot(3));
  assert.deepEqual(done.pending, []);
  assert.equal(done.remaining.screened, 110);
  assert.throws(() => read([...spent, { ...first, reason:'different' }]), /conflicting/);
});

test('first lists, repeated reports, revision changes and reversions preserve observation time', () => {
  const events = [seed, poll(0, { docs:[doc('one'),doc('two')] }),
    poll(1, { docs:[doc('one','r2'),doc('unknown',null),doc('two')] }),
    poll(2, { docs:[doc('one')] })];
  const before = read(events, slot(0));
  assert.deepEqual(before.pending, []);
  assert.equal(before.documents.length, 2);
  const after = read(events);
  assert.deepEqual(after.pending, ['p1:1','p1:2','p2:1']);
  assert.equal(after.documents[2].previous, 'baseline:1');
  assert.equal(after.documents[3].status, 'uncertain');
  assert.equal(after.documents[4].previous, 'p1:1');
  assert.equal(after.documents[4].revision, before.documents[0].revision);
  assert.throws(() => read([{ ...seed, docs:[{ ...doc('x'), published:'2026-02-30' }] }]), /date/);
  assert.throws(() => read([{ ...seed, docs:[doc('x?token=y')] }]), /public HTTPS/);
});

test('a due date, the wrong product and the original notice cannot establish delivery', () => {
  const track = { id:'promise', op:'promise', at:start, anchor:'a5', evidence:'baseline:1',
    subject:'Example client', scope:'desktop', due:slot(0), criterion:'Check the release note.' };
  const events = [seed, track, poll(0), poll(1, { docs:[doc('notice')] }), screen(['p1:1'])];
  const finding = { op:'finding', at:slot(1), id:'f', promise:'promise', evidence:'p1:1',
    scope:'desktop', outcome:'reported', reason:'Vendor report only.', next:null };
  assert.equal(read(events, start).promises[0].checkDue, false);
  assert.equal(read(events).promises[0].checkDue, true);
  assert.equal(read(events).promises[0].outcome, 'unknown');
  assert.throws(() => read([...events, { ...finding, scope:'mobile' }]), /scope/);
  assert.throws(() => read([...events, { ...finding, evidence:'baseline:1' }]), /separate/);
  assert.equal(read([...events, finding]).promises[0].outcome, 'reported');
  const changed = read([...events, finding, poll(2, { docs:[doc('one','v2')] })]).promises[0];
  assert.equal(changed.outcome, 'unknown');
  assert.equal(changed.findings[0].outcome, 'reported');
  assert.equal(changed.evidenceChanged, true);
});

test('budget reservations survive ambiguous delivery, respect KST Mondays and cannot be refunded', () => {
  const event = { id:'reads', op:'reserve', at:start, opened:12, deep:24, minutes:50 };
  const retry = Object.fromEntries(Object.entries(event).reverse());
  const before = read([event, retry], slot(0));
  assert.equal(before.events, 1);
  assert.deepEqual(before.remaining, { opened:0, screened:120, deep:0, minutes:0, bundles:8 });
  for (const name of ['opened','deep','minutes']) {
    assert.throws(() => read([event, { ...event, id:'extra', opened:0, deep:0, minutes:0, [name]:1 }]),
      /budget/);
  }
  assert.throws(() => read([{ ...event, opened:-1 }]), /reservation/);
  assert.equal(read([event], slot(1)).remaining.deep, 24);
  const proposals = Array.from({ length:8 }, (_, i) => ({ ...draft, id:'draft' + i }));
  assert.throws(() => read([seed, ...proposals, draft]), /bundles/);
});

test('private reviews and lessons retain revisioned references and reopen on changed evidence', () => {
  const lesson = { id:'l', op:'experience', proposal:'d', at:start, condition:'Two releases',
    method:'Distinguish clients', result:'One change', limitation:'No mobile release checked' };
  const events = [seed, draft, review, lesson];
  const result = read(events);
  assert.equal(result.questionsRegistered, 0);
  assert.equal(result.experience[0].proposal, 'd');
  assert.deepEqual(result.cases[0].references, ['CL91@1','C91@2','Q-T@1']);
  assert.equal(result.cases[0].needsRecheck, false);
  assert.equal(read([...events, poll(0, { docs:[doc('one','v2')] })]).cases[0].needsRecheck, true);
  assert.throws(() => read([seed, draft, { ...review, actor:draft.actor }]), /separate/);
  assert.throws(() => read([seed, draft, { ...review, verdict:'approved' }]), /authority/);
  assert.throws(() => read([{ ...seed, docs:[doc('one',null)] }, draft, review]), /unknown/);
  assert.throws(() => read([...events, { id:'publish', at:start, op:'publish' }]), /unsupported/);
});

test('an asset edition, source or graph cannot silently change under the same ledger', () => {
  assert.deepEqual(affected(config.assets, 'c2'), ['C91@2','Q-T@1']);
  assert.deepEqual(affected(config.assets, 'b1'), []);
  const edits = [
    p => { p.graph.archive_digest = 'wrong'; },
    p => { p.questions[0].state = 'registered'; },
    p => { p.questions[0].locked_at = start; },
    p => { p.claims[0].node = 'missing'; },
    p => { p.checks[0].claim_refs = ['CL77']; },
    p => { p.sources.a5.url = 'https://example.org/'; },
  ];
  for (const edit of edits) {
    const bad = structuredClone(pack);
    edit(bad);
    assert.throws(() => inputs(register, bad, issuePin(bad)));
  }
  const nextPack = { ...pack, edition:'new' };
  const updated = inputs(register, nextPack, issuePin(nextPack));
  assert.throws(() => replay(header, [], updated, start), /changed/);
  const shorter = inputs({ source_candidates:register.source_candidates.slice(1) }, pack, pin);
  assert.throws(() => replay(header, [], shorter, start), /changed/);
});

test('historical leads separate earlier editions, same-day ambiguity and subsequent updates', () => {
  const ask = { from:'e14', to:'e1', versions:[
    { version:'earliest', submitted:'2023-10-10' }, { version:'prior', submitted:'2024-04-05' },
    { version:'tie', submitted:'2024-08-13' }, { version:'late', submitted:'2024-11-11' },
  ] };
  const result = edition(ask);
  assert.deepEqual(result.prior, ['prior']);
  assert.deepEqual(result.sameDay, ['tie']);
  assert.deepEqual(result.later, ['late']);
  assert.deepEqual(edition({ ...ask, versions:[] }).prior, []);
  assert.throws(() => edition({ ...ask, versions:ask.versions.concat(ask.versions) }), /duplicate/);
});

test('archive search crosses topics, skips linked pairs and exports only a pending proposal', () => {
  const text = 'Synthetic editorial search term';
  const to = 'c2';
  const passage = { id:to, url:records.get(to).url, revision:'fixture', locator:'Test', text };
  const query = { from:'a5', terms:[text], passages:[] };
  assert.deepEqual(rediscover(query).hits, []);
  const hits = rediscover({ ...query, passages:[passage,
    { ...passage, id:'b0', url:records.get('b0').url }] }).hits;
  assert.deepEqual(hits.map(h => [h.to,h.crossTopic]), [[to,true]]);
  assert.throws(() => rediscover({ ...query, passages:[{ ...passage, url:'bad' }] }), /source/);
  const fields = { from:'a5', to, locator:'Test', reason:'For review only', type:'reference' };
  assert.equal(reviewLink(JSON.stringify(candidate(fields))).status, 'needs_human_review');
  assert.throws(() => candidate({ ...fields, experience:'private' }), /fields/);
  assert.throws(() => candidate({ ...fields, to:'b0' }), /linked/);
  assert.equal(JSON.stringify(graph).includes(text), false);
});

test('initial binding rejects a missing or different owner record even under the same edition', () => {
  const original = structuredClone(comparison);
  original.checks.push({ ...original.checks[0], id:'C92' });
  original.questions[0].check_refs.push('C92');
  const expected = issuePin(original);
  assert.throws(() => inputs(register, original), /edition digest/);
  const dir = mkdtempSync(join(tmpdir(), 'desk-pin-'));
  try {
    const put = (name, data) => {
      const path = join(dir, name);
      writeFileSync(path, JSON.stringify(data, null, 2));
      return path;
    };
    const files = [put('register', register), put('pack', original), start];
    const owner = ['--expect', put('owner', expected)];
    const ledger = join(dir, 'journal');
    const open = () => run(['open', ...owner, ...files]);
    const inspect = () => run(['inspect', ...owner, ...files, ledger]);
    assert.throws(() => run(['open', ...files]), /requires --expect/);
    const initial = open();
    writeFileSync(ledger, initial);
    assert.equal(inspect().assetCheck, 'external');
    assert.equal(run(['inspect', ...files, ledger]).assetCheck, 'ledger');
    assert.throws(() => run(['open', '--expect', files[1], ...files]), /fields/);
    put('owner', { ...expected, edition:'other' });
    assert.throws(open, /mismatch/);
    assert.throws(inspect, /mismatch/);
    put('owner', null);
    assert.throws(inspect, /fields/);
    put('owner', expected);
    for (const edit of [
      p => { p.checks[0].revision = 1; },
      p => { p.questions[0].check_refs.pop(); },
    ]) {
      const changed = structuredClone(original);
      edit(changed);
      // Each variant is structurally valid. Only the prior expectation detects it.
      const other = inputs(register, changed, issuePin(changed));
      put('pack', changed);
      assert.throws(open, /mismatch/);
      assert.throws(() => run(['inspect', ...files, ledger]), /mismatch/);
      writeFileSync(ledger, block([opening(start, other)]));
      assert.throws(inspect, /mismatch/);
      writeFileSync(ledger, initial);
    }
    put('pack', original);
    assert.equal(open(), initial);
    assert.equal(inspect().events, 0);
  } finally {
    rmSync(dir, { recursive:true, force:true });
  }
});

test('the file adapter refuses stale, truncated or future input and never writes the ledger', () => {
  const dir = mkdtempSync(join(tmpdir(), 'desk-test-'));
  try {
    const put = (name, data) => {
      const path = join(dir, name);
      writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data));
      return path;
    };
    const configFiles = [put('sources', register), put('preview', pack)];
    const initial = '# Private\n' + run(['open', '--expect', put('pin', pin), ...configFiles, start]);
    const ledger = put('ledger', initial);
    const inspect = () => run(['inspect', ...configFiles, slot(0), ledger]);
    const batch = put('batch', [seed,seed]);
    const prepare = hash => run(['prepare', ...configFiles, slot(0), ledger, hash, batch]);
    const basis = inspect().version;
    const proposed = prepare(basis);
    assert.deepEqual(parseLedger(proposed), [seed]);
    assert.equal(readFileSync(ledger, 'utf8'), initial);
    put('ledger', initial + '\nNotes changed');
    assert.throws(() => prepare(basis), /stale/);
    put('ledger', initial + '\n' + proposed);
    assert.equal(prepare(inspect().version), '');
    put('ledger', initial + '\n' + block([poll(1, { before:null })]));
    assert.throws(() => prepare(inspect().version), /future/);
    assert.throws(() => parseLedger(initial.slice(0,-1)), /incomplete/);
    assert.throws(() => parseLedger('# No ledger'), /missing/);
  } finally {
    rmSync(dir, { recursive:true, force:true });
  }
});
