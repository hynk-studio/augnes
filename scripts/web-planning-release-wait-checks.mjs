import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { noteFields, planningDraft, selectHistoricalNote } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';

const packageName = 'augnes-fixture';
const indexUrl = 'https://pypi.org/simple/' + packageName + '/';
const sourceUrl = 'https://pypi.org/project/' + packageName + '/';
const releaseUrl = 'https://pypi.org/pypi/' + packageName + '/4.3.3/json';
const published = '2026-08-25T17:20:00.123456Z';
const route = (head, action = '') => '/api/work/' + head.work_id + (action ? '/' + action : '');

function registryFixture() {
  const requests = [];
  return {
    state: 'waiting', beforeIndex: null,
    async fetch(request) {
      requests.push({ url: request.url, method: request.method, headers: Object.fromEntries(request.headers), body: await request.text() });
      if (request.url === indexUrl) {
        if (this.beforeIndex) await this.beforeIndex();
        if (this.state === 'unavailable') return new Response(null, { status: 503 });
        const versions = ['4.3.1', '4.3.2', '4.4rc1'];
        if (this.state === 'available') versions.push('4.3.3');
        return Response.json({ meta: { 'api-version': '1.4' }, name: packageName, versions, files: [] },
          { headers: { 'content-type': 'application/vnd.pypi.simple.v1+json' } });
      }
      if (request.url === releaseUrl && this.state === 'available') {
        return Response.json({ info: { name: packageName, version: '4.3.3', yanked: false },
          urls: [{ filename: 'augnes_fixture-4.3.3.tar.gz', yanked: false, upload_time_iso_8601: published }] });
      }
      return new Response(null, { status: 404 });
    },
    expectRequests(expectedUrls, privateValues = []) {
      const seen = requests.splice(0);
      assert.deepEqual(seen.map(r => r.url), expectedUrls);
      for (const r of seen) {
        assert.equal(r.method, 'GET');
        assert.equal(r.body, '');
        assert.equal(r.headers.cookie, undefined);
        assert.equal(r.headers.authorization, undefined);
        for (const value of privateValues) assert(!JSON.stringify(r).includes(value), 'private work data reached the registry');
      }
    },
  };
}

async function createWork(client, definition, notes) {
  const draft = { definition, notes };
  const { work_id, ticket } = await projectOk(client, '/api/drafts', draft);
  return (await projectOk(client, route({ work_id }, 'save'), { ...draft, ticket })).saved;
}

async function saveDraft(client, head, draft) {
  const { ticket } = await projectOk(client, route(head, 'ticket'), { ...draft, expected: headBinding(head) });
  return (await projectOk(client, route(head, 'save'), { ...draft, ticket })).saved;
}

function selectNotes(client, head, notes) {
  return saveDraft(client, head, { definition: head.definition, notes, files: head.files ?? [] });
}

async function countSelected(client, head, count) {
  const detail = await projectOk(client, route(head));
  assert.deepEqual(detail.saved, head);
  const item = (await projectOk(client, '/api/works')).items.find(item => item.work_id === head.work_id);
  assert(item, 'saved work is visible in its project');
  assert.equal(item.release_wait_count ?? 0, count);
  assert.equal(detail.release_wait_count ?? 0, count);
}

async function shareBrief(client, head, recipient) {
  const bytes = Buffer.from('Confirm the public package name.\n');
  const file = { name: 'brief.txt', media_type: 'text/plain', bytes: bytes.length, data: bytes.toString('base64'),
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex') };
  const event = await projectOk(client, route(head, 'exchanges/save'), { kind: 'request', basis: null, expected: headBinding(head),
    request_key: randomUUID(), message: 'Check the package name.', next_action: '', files: [file] });
  return projectOk(client, route(head, 'participation/create'), { grant_id: randomUUID(), request: event.item.ref, expected: event.head,
    recipient, brief: 'Check the name in the brief.', next_action: 'Return the checked name.', indices: [0], expires: Date.now() + 86400000 });
}

export async function checkReleaseWaits({ start, passed }) {
  const server = await start('release-waits', { bindings: projectBindings() });
  const registry = registryFixture();
  await server.setOptions({ outboundService: request => registry.fetch(request) });
  async function openProject(actor) {
    const chooser = await projectSession(server, actor);
    const { project } = await projectOk(chooser, '/api/projects', projectInput(actor));
    return projectSession(server, actor, project);
  }
  const owner = await openProject('A');
  const independent = await openProject('B');
  const definition = { goal: 'Choose a package for the private indexer', success_criteria: ['Check the upstream release'], non_goals: [] };
  const ordinary = { source: sourceUrl, observed_at: null, provenance: 'user_declaration',
    label: 'Deferred item / revisit condition', text: 'Revisit augnes-fixture after version 4.3.2.' };
  const primary = await createWork(owner, definition, [ordinary]);
  const grant = await shareBrief(owner, primary, server.env.LOCAL_PARTICIPANT_LOGIN);
  const participant = await projectSession(server, 'B', owner.project, '/participate/' + grant.id);
  const basis = (await projectOk(owner, route(primary))).saved;
  const initialExport = await projectOk(owner, route(basis, 'export'));
  const condition = { package_name: packageName, after_version: '4.3.2',
    decision: 'Keep the private indexer on its previous release.', next_check: 'Rerun the private interoperability fixture.' };
  const secondCondition = { ...condition, decision: 'Defer the preview installation.', next_check: 'Retest the preview environment.' };
  const prepare = (c, head, input) => projectOk(c, route(head, 'release-wait-note'), { expected: headBinding(head), ...input });
  const inspect = (c, head) => projectOk(c, route(head, 'release-waits'), { expected: headBinding(head) });
  const empty = async (c, head) => assert.deepEqual(await inspect(c, head), { work: reference(head), release_waits: [] });

  const { note } = await prepare(owner, basis, condition);
  const { note: secondNote } = await prepare(owner, basis, secondCondition);
  await countSelected(owner, basis, 0);
  await empty(owner, basis);
  assert.deepEqual(await projectOk(owner, route(basis, 'export')), initialExport);
  registry.expectRequests([]);
  passed('release waits: a free-text deferred note and prepared conditions leave D1 unchanged and make no registry requests');

  const selected = await selectNotes(owner, basis, [ordinary, note, secondNote]);
  const durable = await projectOk(owner, route(selected, 'export'));
  const fresh = await projectSession(server, 'A', owner.project);
  await countSelected(fresh, selected, 2);
  const twin = await createWork(owner, definition, [ordinary, note]);
  const independentTwin = await createWork(independent, definition, [note]);
  for (const [client, head] of [[owner, twin], [independent, independentTwin]]) {
    await countSelected(client, head, 0);
    await empty(client, head);
  }
  const visible = await projectOk(participant, '/api/participation/' + grant.id);
  assert.equal(visible.work_id, basis.work_id);
  assert(!JSON.stringify(visible).includes(condition.decision));
  for (const [action, fields] of [['release-waits', {}], ['release-wait-note', condition]]) {
    const data = { expected: headBinding(selected), ...fields };
    const responses = [
      await participant.request(route(selected, action), data),
      await independent.request(route(selected, action), data, { 'x-web-planning-project': owner.project.project_id }),
      await owner.request(route(selected, action), data, { 'x-csrf-token': 'expired-fixture-token' }),
    ];
    for (const response of responses) {
      assert.equal(response.status, 403);
      assert(!JSON.stringify(response.data).includes(condition.decision));
    }
    const stale = await owner.request(route(basis, action), { ...fields, expected: headBinding(basis) });
    assert.equal(stale.status, 409);
    assert.equal(stale.data.error, 'refresh_required');
  }
  registry.expectRequests([]);
  passed('release waits: copied notes in same-title works, independent owners, a real recipient grant and stale bindings cannot inspect or register another decision');

  const declarations = [[condition, note], [secondCondition, secondNote]];
  const privateValues = [selected.work_id, owner.project.project_id, selected.fingerprint, ...declarations.flatMap(([fields]) => [fields.decision, fields.next_check])];
  for (const status of ['waiting', 'unavailable', 'available', 'available']) {
    registry.state = status;
    const result = await inspect(fresh, selected);
    registry.expectRequests(status === 'available' ? [indexUrl, releaseUrl] : [indexUrl], privateValues);
    assert.deepEqual(result.work, reference(selected));
    assert.equal(result.release_waits.length, declarations.length);
    for (const [fields, declaration] of declarations) {
      const source = selected.sources.find(s => s.bounded_summary === declaration.text);
      const reading = result.release_waits.find(item => item.note_ref === source.source_ref);
      assert(reading, 'selected note has its own result');
      const { observation, ...wait } = reading;
      assert.deepEqual(wait, { ...fields, note_ref: source.source_ref, basis: reference(basis) });
      assert.equal(observation.status, status);
      assert.equal(observation.source_url, sourceUrl);
      assert(Number.isFinite(Date.parse(observation.checked_at)));
      assert.deepEqual(observation.release, status === 'available' ? { version: '4.3.3', url: sourceUrl + '4.3.3/', published_at: published } : null);
    }
  }
  assert.deepEqual(await projectOk(fresh, route(selected, 'export')), durable);
  passed('release waits: an absent final, an unavailable registry and a published file produce distinct readings; repeated inspections share one fetch per source and leave the signed history intact');

  const one = await selectNotes(owner, selected, [ordinary, note]);
  await countSelected(fresh, one, 1);
  const entered = Promise.withResolvers();
  const resume = Promise.withResolvers();
  registry.beforeIndex = () => { entered.resolve(); return resume.promise; };
  const pending = fresh.request(route(one, 'release-waits'), { expected: headBinding(one) });
  let removed;
  try {
    assert(await Promise.race([entered.promise.then(() => true), pending.then(() => false)]), 'the read reached the registry before deselection');
    removed = await selectNotes(owner, one, [ordinary]);
  } finally {
    resume.resolve();
  }
  const staleReading = await pending;
  assert.equal(staleReading.status, 409);
  assert.equal(staleReading.data.error, 'refresh_required');
  registry.expectRequests([indexUrl, releaseUrl], privateValues);
  await countSelected(fresh, removed, 0);
  await empty(fresh, removed);
  assert.deepEqual(removed.sources.map(noteFields), [ordinary]);
  registry.expectRequests([]);
  passed('release waits: deselecting during an upstream read withholds its stale result, preserves the authored history and stops future lookups');

  const originalSource = selected.sources.find(s => s.bounded_summary === note.text);
  const copiedSource = twin.sources.find(s => s.bounded_summary === note.text);
  assert.deepEqual(copiedSource, originalSource);
  const draft = selectHistoricalNote(planningDraft(removed), removed, twin, copiedSource.source_ref);
  const inherited = await saveDraft(owner, removed, draft);
  const relation = inherited.relations.materials.find(m => m.source_ref === copiedSource.source_ref);
  assert.equal(relation.kind, 'inherited');
  assert.deepEqual(relation.from, { ...reference(twin), source_ref: copiedSource.source_ref });
  await countSelected(fresh, inherited, 0);
  await empty(fresh, inherited);
  const history = (await projectOk(fresh, route(inherited, 'history'))).revisions;
  const finalExport = await projectOk(fresh, route(inherited, 'export'));
  assert.deepEqual(history, [...durable.revisions, one, removed, inherited]);
  assert.deepEqual(finalExport.revisions, history);
  registry.expectRequests([]);
  passed('release waits: reusing the identical historical note from another work carries its origin through export without reactivating its former release check');
}
