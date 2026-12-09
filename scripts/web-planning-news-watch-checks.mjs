import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { headBinding, makeRevision, normalizePayload, reference } from '../apps/web_planning/src/contract.ts';
import { newsWatchDeskId } from '../apps/web_planning/src/news-watch.ts';
import { append } from '../apps/web_planning/src/store.ts';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';

export async function checkNewsWatchApplication({ owner, independent, project, db, start, session, ok, passed }) {
  const route = '/api/project/news-watch';
  const preview = await ok(owner, route);
  const other = await ok(independent, route);
  assert.equal(preview.desk, null);
  assert.equal(other.desk, null);
  assert.notEqual(preview.desk_id, other.desk_id);
  assert.equal((await independent.request(route, undefined, { 'x-web-planning-project': project.project_id })).status, 403);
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
