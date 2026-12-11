import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { headBinding, makeRevision, normalizePayload, reference } from '../apps/web_planning/src/contract.ts';
import { newsWatchDeskId } from '../apps/web_planning/src/news-watch.ts';
import { droughtComparisonPath, readDroughtComparison } from '../apps/web_planning/src/news-watch-drought.ts';
import { append } from '../apps/web_planning/src/store.ts';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';

const earlier = '2026-12-01', later = '2026-12-08';
const selection = {question: 'conus-d1-weekly-area', previous: earlier, current: later};

export async function checkDroughtArchive() {
  const archive = JSON.parse(await readFile(new URL('../apps/web_planning/src/news-watch-drought-archive.json', import.meta.url), 'utf8'));
  const params = new URLSearchParams(selection);
  const result = readDroughtComparison(params);
  assert.equal(result.status, 'draft_for_review');
  assert.deepEqual(result.comparison.previous, {map_date: earlier, valid_through: '2026-12-07', d1_plus_percent: 37.83});
  assert.deepEqual(result.comparison.current, {map_date: later, valid_through: '2026-12-14', d1_plus_percent: 34.06});
  assert.deepEqual(result.comparison.change, {value: -3.77, unit: 'percentage points', direction: 'decreased'});
  assert.match(result.message, /decreased by 3\.77 percentage points/);
  assert.equal(result.comparison.denominator, 'total CONUS area');
  assert.equal(result.comparison.population_exposure.status, 'unmeasured');
  assert.equal(result.comparison.population_exposure.value, null);
  assert.deepEqual(result.comparison.evidence.map(s => [s.map_date, s.role]),
    [[earlier, 'cumulative'], [earlier, 'exclusive'], [later, 'cumulative'], [later, 'exclusive']]);
  for (const item of result.comparison.evidence) {
    assert.equal(item.csv, archive[item.map_date][item.role].csv);
    assert.equal(createHash('sha256').update(item.csv).digest('hex'), item.sha256);
    assert.equal(item.official_url, archive[item.map_date][item.role].url);
  }

  function held(response, reason) {
    assert.equal(response.status, 'review_required');
    assert.equal(response.comparison, null);
    assert.match(response.message, reason);
  }
  for (const [query, reason] of [
    [{}, /Select the reporting question/], [{question: selection.question, previous: earlier}, /Select the reporting question/],
    [{...selection, question: 'residents'}, /area question/], [{...selection, previous: later}, /one week after/],
    [{...selection, previous: later, current: earlier}, /one week after/], [{...selection, current: '2026-12-15'}, /archived/],
    [params.toString() + '&current=' + later, /Select the reporting question/], [{...selection, unit: 'population'}, /Select the reporting question/],
  ]) held(readDroughtComparison(new URLSearchParams(query)), reason);

  for (const [edit, reason] of [
    [a => { delete a[later].exclusive; }, /missing/],
    [a => { a[later].cumulative.url = a[later].cumulative.url.replace('AreaPercent', 'Population'); }, /area-percent source/],
    [a => { a[later].exclusive.url = a[later].cumulative.url; }, /area-percent source/],
    [a => { a[later].exclusive.csv = a[later].cumulative.csv; }, /statistic format/],
    [a => { a[later].cumulative.csv = a[earlier].cumulative.csv; }, /map date/],
    [a => { a[later].exclusive.csv = a[later].exclusive.csv.replace('CONUS', 'US'); }, /region/],
    [a => { a[later].exclusive.csv = a[later].exclusive.csv.replace('2026-12-14', '2026-12-21'); }, /coverage period/],
    [a => { a[later].cumulative.csv = a[later].cumulative.csv.replace(',D1,D2,', ',D2,D1,'); }, /columns or rows/],
    [a => { a[later].cumulative.csv += a[later].cumulative.csv.split('\r\n')[1] + '\r\n'; }, /columns or rows/],
    [a => { a[earlier].exclusive.csv = a[earlier].exclusive.csv.replace('20.06', ''); }, /area percentages/],
    [a => { a[later].cumulative.csv = a[later].cumulative.csv.replace('34.06', '104.06'); }, /area percentages/],
    [a => { a[later].cumulative.csv = a[later].cumulative.csv.replace('34.06', '32.06'); }, /disagree beyond rounding/],
    // A plausible one-hundredth redistribution still changes the frozen edition.
    [a => { a[earlier].exclusive.csv = a[earlier].exclusive.csv.replace('20.32,20.06', '20.31,20.07'); }, /archived SHA-256/],
  ]) {
    const altered = structuredClone(archive);
    edit(altered);
    held(readDroughtComparison(params, altered), reason);
  }
  return result;
}

export async function checkNewsWatchSentenceReview({ owner, independent, project, db, ok }) {
  const path = '/api/project/news-watch/sentence-review';
  const count = () => db.prepare('SELECT COUNT(*) AS n FROM web_planning_revision').first('n');
  const before = await count();
  const { comparisons, example } = await ok(owner, path);
  for (const id of ['bls-routine', 'bls-correction', 'eurostat-turnover', 'usdm-weekly', 'bls-missing-issue'])
    assert.ok(comparisons.some(item => item.id === id), 'comparison can be discovered: ' + id);
  const drought = await ok(owner, path + '?comparison=usdm-weekly');
  const area = drought.claims.find(c => c.id === 'current-area');
  assert.equal(area.disposition, 'revise');
  assert.match(area.before, /37\.83%/);
  assert.match(area.after, /34\.06%/);
  assert.deepEqual(area.evidence.map(e => [e.period, e.value]), [[earlier, '37.83'], [later, '34.06']]);
  for (const item of area.evidence) {
    assert.equal(item.unit, 'percent of total CONUS area');
    assert.match(item.sha256, /^[a-f0-9]{64}$/);
    assert.ok(item.url.startsWith('https://usdmdataservices.unl.edu/'));
  }
  const historical = drought.claims.find(c => c.id === 'historical-area');
  assert.equal(historical.disposition, 'keep');
  assert.equal(historical.after, historical.before);
  const residents = drought.claims.find(c => c.id === 'resident-share');
  assert.equal(residents.disposition, 'hold');
  assert.equal(residents.after, null);
  const archive = await ok(owner, path + '?comparison=bls-missing-issue');
  assert.equal(archive.claims[0].disposition, 'hold');
  assert.equal(archive.claims[0].evidence[0].archiveDisposition, 'not published');
  assert.equal(archive.claims[0].evidence[0].value, null);
  const custom = await ok(owner, path, example);
  assert.equal(custom.id, 'custom');
  assert.ok(custom.claims.length > 0);
  assert.ok(custom.claims.flatMap(c => c.evidence).every(e => e.sourceKind === 'supplied'));
  const malformed = await owner.request(path, {previous: {}, current: {}});
  assert.equal(malformed.status, 422);
  assert.equal(malformed.data.error, 'invalid_news_watch_edition');
  assert.ok(malformed.data.message);
  assert.equal((await owner.request(path + '?comparison=usdm-weekly&comparison=bls-routine')).status, 422);
  assert.equal((await owner.request(path + '?comparison=custom')).status, 422);
  assert.equal((await owner.request(path + '?comparison=usdm-weekly', example)).status, 405);
  assert.equal((await owner.request(path, {previous: 'x'.repeat(65536), current: {}})).status, 413);
  assert.equal((await owner.request(path, example, {'x-csrf-token': ''})).status, 403);
  assert.equal((await independent.request(path, undefined, {'x-web-planning-project': project.project_id})).status, 403);
  assert.equal((await independent.request(path, {...example, project_id: project.project_id})).status, 403);
  assert.equal(await count(), before, 'reading a comparison cannot create a work revision');
}

export async function checkNewsWatchApplication({ owner, independent, project, db, start, session, ok, passed }) {
  const route = '/api/project/news-watch';
  const preview = await ok(owner, route);
  const other = await ok(independent, route);
  assert.equal(preview.desk, null);
  assert.equal(other.desk, null);
  assert.notEqual(preview.desk_id, other.desk_id);
  assert.equal((await independent.request(route, undefined, { 'x-web-planning-project': project.project_id })).status, 403);
  await checkNewsWatchSentenceReview({ owner, independent, project, db, ok });
  passed('News Watch sentence review: authenticated catalog, custom transcription, three drought decisions, project isolation and zero saved changes');
  const expected = await checkDroughtArchive();
  const catalog = await ok(owner, droughtComparisonPath);
  assert.equal(catalog.choices.question.id, selection.question);
  assert.deepEqual(catalog.choices.map_dates, [earlier, later]);
  const compare = droughtComparisonPath + '?' + new URLSearchParams(selection);
  assert.deepEqual(await ok(owner, compare), expected);
  assert.equal((await independent.request(compare, undefined, {'x-web-planning-project': project.project_id})).status, 403);
  assert.equal((await owner.request(compare, {})).status, 405);
  assert.deepEqual(await ok(owner, route), preview, 'comparing the archive leaves the desk unapplied');
  passed('News Watch: selected CONUS dates, four official source fingerprints, rounding, percentage-point direction, unmeasured population and review holds');
  const apply = { desk_id: preview.desk_id, request_key: randomUUID(), rules: 'Verify the daily source release.' };
  for (const rules of ['   ', 'x'.repeat(2001), {}])
    assert.equal((await owner.request(route, { ...apply, rules })).data.error, 'selected_source_context_invalid');
  assert.deepEqual(await ok(owner, route), preview);
  const alternate = { ...apply, request_key: randomUUID(), rules: 'Compare two releases.' };
  const attempts = [apply, alternate];
  const results = await Promise.all(attempts.map(request => owner.request(route, request)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const winner = results.findIndex(r => r.status === 200);
  const original = attempts[winner];
  const desk = results[winner].data.desk;
  assert.equal(results[1 - winner].data.error, 'news_watch_already_applied');
  assert.deepEqual((await ok(owner, route, original)).desk, desk);
  assert.equal((await owner.request(route, { ...original, rules: 'Different request' })).data.error, 'altered_replay');
  assert.equal((await independent.request(route, original)).data.error, 'news_watch_target_changed');
  assert.deepEqual(await ok(independent, route), other);
  // A sparse tombstone farther along the ID family cannot hide a live desk.
  const marker = 'INSERT INTO web_planning_erased(workspace_id,project_id,work_id) VALUES(?,?,?)';
  await db.prepare(marker).bind(project.workspace_id, project.project_id, newsWatchDeskId(project, 10)).run();
  assert.deepEqual((await ok(owner, route)).desk, desk);

  const article = planningDraft(desk);
  article.definition.goal = 'First report';
  const origin = { ...reference(desk), source_ref: desk.sources[0].source_ref };
  article.material_edits = [{ mode: 'reuse', historical: origin, dependencies: [] }];
  assert.equal((await independent.request('/api/drafts', article)).data.error, 'historical_note_unavailable');
  const ticket = await ok(owner, '/api/drafts', article);
  const write = { ...article, ticket: ticket.ticket };
  const saved = (await ok(owner, '/api/work/' + ticket.work_id + '/save', write)).saved;
  assert.deepEqual(saved.relations.materials[0].from, origin);
  await ok(owner, '/api/work/' + desk.work_id + '/erase', { expected: headBinding(desk), confirm: 'erase-whole-work' });
  const replacement = await ok(owner, route);
  assert.equal(replacement.desk, null);
  assert.equal(replacement.desk_id, newsWatchDeskId(project, 11));
  assert.equal((await owner.request(route, original)).data.error, 'work_erased');
  const reapply = { ...original, request_key: randomUUID(), desk_id: replacement.desk_id };
  const fresh = await ok(owner, route, reapply);
  assert.equal(fresh.desk.revision, 1);
  assert.equal((await owner.request('/api/work/' + desk.work_id)).status, 410);
  assert.equal((await owner.request('/api/drafts', article)).data.error, 'historical_note_unavailable');
  assert.deepEqual((await ok(owner, '/api/work/' + ticket.work_id + '/resolve', write)).saved, saved);

  // A normal single-work export has no older project tombstones. Its restored
  // revision must still be the only canonical desk in the empty recovery store.
  const portable = await ok(owner, '/api/work/' + fresh.desk_id + '/export');
  const recovery = await start('news-watch-restored-desk', { bindings: {
    WORKSPACE_ID:project.workspace_id, PROJECT_ID:project.project_id, AUTHOR_REF:project.author_ref,
  } });
  const restored = await session(recovery, 'A', project, '/');
  await ok(restored, '/api/reconstruct', { export:portable, confirm:'reconstruct-empty-store' });
  assert.deepEqual(await ok(restored, route), fresh);
  assert.equal((await restored.request(route, original)).data.error, 'work_erased');
  await ok(restored, '/api/work/' + fresh.desk_id + '/erase', { expected:headBinding(fresh.desk), confirm:'erase-whole-work' });
  const next = { desk:null, desk_id:newsWatchDeskId(project, 12) };
  assert.deepEqual(await ok(restored, route), next);
  for (const delayed of [original, reapply]) assert.equal((await restored.request(route, delayed)).data.error, 'work_erased');
  assert.deepEqual(await ok(restored, route), next);
  await ok(restored, route, { ...original, request_key:randomUUID(), desk_id:next.desk_id });
  const duplicate = makeRevision(project, newsWatchDeskId(project), headBinding(), randomUUID(),
    normalizePayload(project, desk.definition, planningDraft(desk).notes), new Date().toISOString());
  await append({ ...project, DB:recovery.db }, [], duplicate);
  assert.equal((await restored.request(route)).data.error, 'news_watch_duplicate_desks');
  assert.equal((await restored.request(route, original)).data.error, 'news_watch_duplicate_desks');

  // An ordinary work occupying the current candidate's ID remains untouched.
  const foreignWork = makeRevision(project, next.desk_id, headBinding(), randomUUID(),
    normalizePayload(project, { ...desk.definition, non_goals: ['Keep this distinct project record.'] }, planningDraft(desk).notes),
    new Date().toISOString());
  await append({ ...project, DB: db }, [], foreignWork);
  assert.deepEqual(await ok(owner, route), fresh);
  await ok(owner, '/api/work/' + fresh.desk_id + '/erase', { expected: headBinding(fresh.desk), confirm: 'erase-whole-work' });
  assert.equal((await owner.request(route)).data.error, 'news_watch_identity_conflict');
  assert.deepEqual((await ok(owner, '/api/work/' + foreignWork.work_id)).saved, foreignWork);
  const b = independent.project;
  await db.prepare(marker).bind(b.workspace_id, b.project_id, newsWatchDeskId(b, 2 ** 48 - 1)).run();
  assert.equal((await independent.request(route)).data.error, 'news_watch_generation_unavailable');
  passed('News Watch: concurrent installation, isolated projects, exact replay, immutable article origin, cold restoration, erasure fencing, collisions and exhausted generations');
}
