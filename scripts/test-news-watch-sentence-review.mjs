import assert from 'node:assert/strict';
import test from 'node:test';
import sources from '../examples/conditional-evidence-review/release-editions/sources.json' with {type: 'json'};
import {
  NewsWatchReviewInputError, newsWatchReviewCatalog, reviewNewsWatchEditions,
} from '../apps/web_planning/src/news-watch-sentence-review.ts';

function claim(review, id) {
  const result = review.claims.find(item => item.id === id);
  assert.ok(result, id);
  return result;
}
function rejects(operation, message) {
  assert.throws(operation, error => error instanceof NewsWatchReviewInputError && message.test(error.message));
}
function held(result, reason) {
  assert.equal(result.disposition, 'hold');
  assert.equal(result.after, null);
  assert.match(result.reason, reason);
}

test('payroll revision changes the number and threshold while the direction and the dated attribution stand', () => {
  const result = reviewNewsWatchEditions('bls-routine');
  const amount = claim(result, 'change'), sign = claim(result, 'direction'), fixed = claim(result, 'historical');
  assert.equal(amount.before, 'U.S. nonfarm payrolls rose by 206,000 jobs in June 2024.');
  assert.equal(amount.after, 'U.S. nonfarm payrolls rose by 179,000 jobs in June 2024.');
  assert.equal(amount.disposition, 'revise');
  assert.deepEqual(amount.evidence.map(e => [e.period, e.value, e.column, e.sourceKind]), [
    ['2024-06', '158638', 4, 'curated'], ['2024-05', '158432', 3, 'curated'],
    ['2024-06', '158609', 3, 'curated'], ['2024-05', '158430', 2, 'curated'],
  ]);
  assert.equal(amount.evidence[0].sha256, sources['bls-jul'].sha256);
  assert.equal(amount.evidence[2].url, sources['bls-aug'].url);
  const threshold = claim(result, 'threshold');
  assert.match(threshold.before, /exceeded 200,000/);
  assert.match(threshold.after, /at most 200,000/);
  assert.equal(threshold.disposition, 'revise');
  assert.equal(sign.disposition, 'keep');
  assert.equal(sign.after, sign.before);
  assert.match(fixed.before, /July 5, 2024.*206,000/);
  assert.equal(fixed.disposition, 'keep');
  assert.equal(fixed.after, fixed.before);
  assert.deepEqual(fixed.evidence.map(e => [e.edition, e.subscription]), Array(2).fill([sources['bls-jul'].edition, 'fixed edition']));
  const omitted = claim(result, 'level');
  held(omitted, /April 2024.*outside.*US/);
  const missing = omitted.evidence.at(-1);
  assert.deepEqual([missing.edition, missing.scope, missing.period, missing.value, missing.column],
    [sources['bls-aug'].edition, 'US', '2024-04', null, null]);
  assert.match(missing.locator, /Row 1 \(Total nonfarm\).*Requested 2024-04/);
});

test('the formal correction uses its May payroll date and preserves a true rounded sentence', () => {
  const result = reviewNewsWatchEditions('bls-correction');
  const change = claim(result, 'change'), rounded = claim(result, 'rounded');
  assert.match(change.before, /fell by 20,500,000 jobs/);
  assert.match(change.after, /fell by 20,537,000 jobs/);
  assert.equal(change.disposition, 'revise');
  assert.deepEqual(change.evidence.map(e => e.publicationDate), ['2020-05-08', '2020-05-08', '2020-05-11', '2020-05-11']);
  assert.match(change.evidence[0].locator, /PDF p\. 31/);
  assert.match(change.evidence.at(-1).editionNote, /September 23.*household/);
  assert.equal(rounded.before, 'U.S. nonfarm payrolls fell by about 20.5 million jobs in April 2020.');
  assert.equal(rounded.after, rounded.before);
  assert.equal(rounded.disposition, 'keep');
  const sign = claim(result, 'direction'), first = claim(result, 'historical');
  assert.equal(sign.before, 'U.S. nonfarm payrolls fell in April 2020.');
  assert.equal(sign.disposition, 'keep');
  assert.deepEqual(sign.evidence, change.evidence);
  assert.equal(first.disposition, 'keep');
  assert.match(first.before, /first printing.*May 8, 2020.*decline at 20,500,000/);
  assert.deepEqual(first.evidence.map(e => [e.subscription,e.value,e.sha256]), [
    ['fixed edition','131072',sources['bls-original'].sha256], ['fixed edition','151572',sources['bls-original'].sha256],
  ]);
  const current = {...structuredClone(sources['bls-corrected']), sha256: 'b'.repeat(64)};
  current.rows[0].values[3] = String(151582 - 20550);
  const tie = reviewNewsWatchEditions('custom', {previous: sources['bls-original'], current});
  assert.match(claim(tie, 'rounded').after, /fell by about 20\.6 million/);
});

test('fixed Eurostat memberships survive row turnover, equal printed headlines use different denominators', () => {
  const result = reviewNewsWatchEditions('eurostat-turnover');
  const headline = claim(result, 'headline'), ea19 = claim(result, 'rate-ea19');
  held(headline, /6\.6%.*EA19.*EA20.*Croatia.*denominator/);
  assert.deepEqual(headline.evidence.map(e => [e.period, e.scope, e.value]), [
    ['2022-10', 'EA19', '6.6'], ['2022-10', 'EA20', '6.6'],
  ]);
  assert.deepEqual(ea19.evidence.map(e => [e.row, e.column, e.value]), [[1, 5, '6.6'], [2, 4, '6.7']]);
  assert.equal(ea19.disposition, 'revise');
  assert.match(claim(result, 'rate-ea20').reason, /rose by 0\.1 percentage point/);
  const eu = claim(result, 'rate-eu27'), trend = claim(result, 'trend');
  assert.equal(eu.disposition, 'keep');
  assert.deepEqual(eu.evidence.map(e => [e.column, e.value]), [[5, '6.1'], [4, '6.1']]);
  assert.equal(trend.disposition, 'keep');
  assert.match(trend.after, /unchanged/);
  assert.deepEqual(trend.evidence.map(e => e.value), ['6.6', '6.6', '6.7', '6.7']);
  held(claim(result, 'earlier-rate'), /September 2022.*outside.*EA19/);
});

test('explicit nonpublication holds attribution to that issue and preserves its single dated archive entry', () => {
  const result = reviewNewsWatchEditions('bls-missing-issue');
  const archive = sources['bls-index'];
  assert.equal(result.claims.length, 1);
  const [issue] = result.claims;
  held(issue, /explicitly.*not published.*lapse.*this issue/i);
  assert.equal(issue.evidence.length, 1);
  const [entry] = issue.evidence;
  assert.deepEqual([entry.period, entry.edition, entry.locator, entry.archiveDisposition, entry.sha256, entry.value],
    ['2025-10', archive.edition, archive.locator, 'not published', archive.sha256, null]);
  assert.equal(entry.url, archive.url);
});

test('later payroll editions resolve named months across shuffled headers and do fresh arithmetic at the threshold', () => {
  function edition(date, periods, values, digest) {
    return {...sources['bls-jul'], edition: date + ' | Editorial test release', release_date: date,
      url: 'https://www.bls.gov/news.release/archives/empsit_' + date.replaceAll('-', '') + '.htm',
      sha256: digest.repeat(64), periods, rows: [{scope: 'US', label: 'Total nonfarm', position: 3, values}], preliminary_periods: []};
  }
  const previous = edition('2025-10-03', ['2025-07', '2025-08', '2025-09'], ['1000', '1200', '1400'], 'a');
  const current = edition('2025-11-03', ['2025-09', '2025-10', '2025-08'], ['1199', '1300', '1200'], 'b');
  previous.edition = current.edition = 'The Employment Situation';
  const result = reviewNewsWatchEditions('custom', {previous, current});
  assert.match(result.provenance, /unverified transcriptions/);
  assert.ok(result.claims.every(c => c.evidence.every(e => e.sourceKind === 'supplied')));
  assert.deepEqual([...new Set(claim(result, 'change').evidence.map(e => e.publicationDate))], ['2025-10-03', '2025-11-03']);
  assert.match(claim(result, 'change').after, /fell by 1,000 jobs in September 2025/);
  assert.equal(claim(result, 'threshold').disposition, 'keep');
  assert.match(claim(result, 'threshold').before, /at most 200,000/);
  assert.equal(claim(result, 'direction').disposition, 'revise');
  current.rows[0].values[0] = '1200';
  assert.match(claim(reviewNewsWatchEditions('custom', {previous, current}), 'direction').after, /were unchanged/);
  const august = reviewNewsWatchEditions('custom', {previous, current, period: '2025-08'});
  held(claim(august, 'change'), /July 2025.*outside/);
  assert.match(claim(august, 'level').after, /1,200,000 jobs in August 2025/);
});

test('a supplied Eurostat issue also derives new rates and direction from an explicitly selected month', () => {
  const previous = structuredClone(sources['euro-mar']);
  const current = {...structuredClone(previous), edition: '2023-04-03 | Editorial test release', release_date: '2023-04-03',
    url: 'https://ec.europa.eu/eurostat/test-release', sha256: 'a'.repeat(64)};
  current.rows[0].values[2] = '6.2';
  const result = reviewNewsWatchEditions('custom', {previous, current, period: '2022-11'});
  assert.match(claim(result, 'headline').after, /6\.2% in November 2022/);
  assert.match(claim(result, 'rate-ea20').reason, /fell by 0\.5 percentage point/);
  assert.equal(claim(result, 'rate-ea19').disposition, 'keep');
  assert.equal(claim(result, 'rate-eu27').disposition, 'keep');
});

test('changed measures, missing coverage, and unavailable cells hold only dependent sentences', () => {
  const {example, eurostatExample} = newsWatchReviewCatalog();
  for (const [update, reason] of [
    [e => { e.basis = 'unadjusted'; }, /adjustment basis.*US/],
    [e => { delete e.unit; }, /unit.*US/],
    [e => { e.definition = 'Private payrolls only.'; }, /population definition.*US/],
    [e => { e.table = 'Household survey'; }, /table identity.*US/],
    [e => { e.rows[0].label = 'Private payrolls'; }, /row label.*US/],
    [e => { e.rows = []; }, /lacks an identifiable US row/],
    [e => { e.rows[0].values[2] = null; }, /no value for US in June 2024/],
  ]) {
    const pair = structuredClone(example);
    update(pair.current);
    const review = reviewNewsWatchEditions('custom', pair);
    held(claim(review, 'change'), reason);
    assert.equal(claim(review, 'historical').disposition, 'keep');
  }
  eurostatExample.current.geography = 'Population scope requires editorial confirmation.';
  held(claim(reviewNewsWatchEditions('custom', eurostatExample), 'rate-ea19'), /geographical coverage.*EA19/);
});

test('headline coverage must resolve to an actual euro-area row, and BLS national coverage must agree with its row', () => {
  const {example: payroll, eurostatExample: euro} = newsWatchReviewCatalog();
  euro.previous.headline = euro.current.headline = 'EU27';
  rejects(() => reviewNewsWatchEditions('custom', euro), /earlier Eurostat headline.*euro-area membership row/);
  euro.previous.headline = 'EA21';
  rejects(() => reviewNewsWatchEditions('custom', euro), /printed euro-area membership row/);
  euro.previous.headline = 'EA19';
  const later = reviewNewsWatchEditions('custom', euro);
  held(claim(later, 'headline'), /EU27.*October 2022.*euro-area/);
  assert.equal(claim(later, 'rate-eu27').disposition, 'keep');
  assert.equal(claim(later, 'rate-ea19').disposition, 'revise');

  payroll.previous.geography = payroll.current.geography = 'Canada only';
  rejects(() => reviewNewsWatchEditions('custom', payroll), /earlier BLS.*U\.S\. coverage/);
  payroll.previous.geography = 'United States';
  const changedScope = reviewNewsWatchEditions('custom', payroll);
  held(claim(changedScope, 'change'), /geographical coverage.*US/);
  assert.equal(claim(changedScope, 'historical').disposition, 'keep');
  delete payroll.current.geography;
  assert.equal(claim(reviewNewsWatchEditions('custom', payroll), 'change').disposition, 'revise');
});

test('rejects ambiguous, unidentified, misordered, invalid, and falsely precise inputs', () => {
  rejects(() => reviewNewsWatchEditions('__proto__'), /listed edition pair/);
  rejects(() => reviewNewsWatchEditions('bls-routine', {}), /listed edition pair/);
  const {example, eurostatExample} = newsWatchReviewCatalog();
  rejects(() => reviewNewsWatchEditions('custom', {...example, subscriptions: 'latest'}), /Unsupported input field/);
  rejects(() => reviewNewsWatchEditions('custom', {...example, period: '2025-01'}), /printed in the earlier/);
  for (const [mutate, reason] of [
    [p => { p.current = p.previous; }, /distinct/],
    [p => { [p.current, p.previous] = [p.previous, p.current]; }, /after/],
    [p => { p.current.sha256 = p.previous.sha256; }, /distinct/],
    [p => { p.current.sha256 = '?'; }, /64 hexadecimal/],
    [p => { p.current.url = 'https://unrelated.example/edition'; }, /official BLS/],
    [p => { p.current.release_date = '2024-02-31'; }, /valid release date/],
    [p => { p.current.periods[0] = p.current.periods[1]; }, /duplicate period/],
    [p => { p.current.periods[0] = '2025-01'; }, /follows its edition/],
    [p => { p.current.rows.push({...p.current.rows[0], position: 2}); }, /duplicate scope/],
    [p => { p.current.rows.push({...p.current.rows[0], scope: 'other'}); }, /duplicate row position/],
    [p => { p.current.rows[0].values.pop(); }, /one cell/],
    [p => { p.current.rows[0].values[0] = '156211.0'; }, /whole thousands/],
    [p => { p.current.rows[0].values[0] = '9007199254741'; }, /integer precision/],
    [p => { p.current.rows[0].values[0] = 156211; }, /string/],
  ]) {
    const pair = structuredClone(example);
    mutate(pair);
    rejects(() => reviewNewsWatchEditions('custom', pair), reason);
  }
  for (const bad of ['6.10', '6', '100.1', '-1.0', 'NaN']) {
    const pair = structuredClone(eurostatExample);
    pair.current.rows[0].values[0] = bad;
    rejects(() => reviewNewsWatchEditions('custom', pair), /one-decimal precision/);
  }
  const corrected = structuredClone(sources['bls-corrected']);
  delete corrected.correction_date;
  rejects(() => reviewNewsWatchEditions('custom', {previous: sources['bls-original'], current: corrected}), /after/);
});

test('the private retrospective separates the prompt, denominators, original records and unknown counts', () => {
  const {exercise, comparisons} = newsWatchReviewCatalog();
  assert(comparisons.some(pair => pair.id === exercise.id));
  assert.deepEqual(exercise.baseline, {period:'2026-09', percent:'7.49'});
  assert.doesNotMatch(JSON.stringify({exercise, comparisons}), /7\.38|7\.896|93\.46|988047|claims|draft/);
  const review = reviewNewsWatchEditions(exercise.id);
  const share = claim(review, 'support-headline'), topics = claim(review, 'support-topics');
  assert.equal(share.disposition, 'revise');
  assert.match(share.after, /sample excluding Claude Code.*7\.49%.*7\.38%/);
  assert.equal(topics.disposition, 'keep');
  assert.equal(topics.before, topics.after);
  assert.match(topics.after, /7\.680%.*7\.896%/);
  assert.match(topics.reason, /97\.52%.*93\.46%/);
  held(claim(review, 'support-volume'), /counts are unknown/);
  assert.deepEqual(share.evidence.map(e => [e.period,e.row,e.value]),
    [['2026-09',879234,'7.49'],['2026-10',988047,'7.38']]);
  assert.deepEqual(Object.keys(review.draft), ['question','source','trigger']);
  for (const item of share.evidence) {
    assert.equal(item.sha256, '2896100089f7f78dd4f2f4ffc98fac3c3e8b4ea988aa30b4c559af4a1aa18ba8');
    for (const value of [item.url, item.sha256, item.row]) assert(review.draft.source.includes(value));
  }
  assert(review.draft.source.includes(exercise.question));
  assert(review.draft.source.includes(exercise.id));
  assert.notEqual(review.draft.question, exercise.question);
  assert.match(review.draft.trigger, /comparable counts/);
  assert.equal(review.markdown, '# News Watch · Edition 1\n\n## Reporting question\n\n'+review.draft.question+
    '\n\n## First source\n\n'+review.draft.source+'\n\n## Next check\n\n'+review.draft.trigger+'\n');
  rejects(() => reviewNewsWatchEditions(exercise.id, {current:{}}), /listed edition pair/);
});
