import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { headBinding, makeRevision, normalizePayload, reference } from '../apps/web_planning/src/contract.ts';
import { digestBytes, selectedFiles } from '../apps/web_planning/src/files.ts';
import { publicationTermsFilename } from '../apps/web_planning/src/publication-policy.ts';
import { inspectReturnTiming } from '../apps/web_planning/src/return-timing.ts';
import { checkPublicationPolicy } from './web-planning-publication-policy-checks.mjs';
import { append, headsCurrent } from '../apps/web_planning/src/store.ts';
import { fixtureScope } from './web-planning-local-runtime.mjs';

export async function checkReturnTiming({ start, client, passed }) {
  checkPublicationPolicy();
  passed('edition selection respects the inclusive receipt deadline, declared fallback grace, earliest release and exclusive expiry');
  const server = await start('return-timing'), owner = await client(server);
  const store = { ...fixtureScope, DB: server.db };
  const scope = { workspace_id: store.workspace_id, project_id: store.project_id };
  const deadline = '2025-04-03T01:00:00.000Z', opens = '2025-04-03T01:00:01.000Z';
  const declaration = { profile: 'augnes.return-terms.v1', filename: 'caption.md', sha256: null,
    receipt_deadline: '2025-04-03T10:00:00+09:00', publish: 'not_before', not_before: opens };

  // Use sealed D1 revisions with precise clocks so a real receipt can land on the boundary.
  async function fixture(terms, receiptAt = deadline, termsFilename = 'augnes-return-terms.v1.json') {
    const id = randomUUID(), chain = [];
    const payload = normalizePayload(store, { goal: 'Review a caption', success_criteria: ['Use its recorded version'], non_goals: [] }, []);
    const initial = makeRevision(store, id, headBinding(), randomUUID(), payload, '2025-04-02T00:00:00.000Z');
    await append(store, chain, initial);
    chain.push(initial);
    async function exchange(kind, basis, entries, recordedAt) {
      const uploads = entries.map(([name, text]) => ({ name, role: kind === 'request' ? 'source' : 'results', data: Buffer.from(text).toString('base64') }));
      const { payload: selection, bodies } = selectedFiles(payload, uploads, undefined, true);
      const event = { kind, basis, message: 'Review the named file.', next_action: 'Review it with its sources.',
        artifacts: selection.files.map(file => ({ file, media_type: null })) };
      const revision = makeRevision(store, id, headBinding(chain.at(-1)), randomUUID(), { ...payload, files: [], exchange: event }, recordedAt);
      await append(store, chain, revision, undefined, bodies);
      chain.push(revision);
      return reference(revision);
    }
    const inputs = [['original.md', 'Receipt deadline in legacy prose; access and publication are separate.']];
    if (terms !== null) inputs.push([termsFilename, JSON.stringify(terms)]);
    const request = await exchange('request', null, inputs, '2025-04-02T01:00:00.000Z');
    const returned = await exchange('return', request, [['caption.md', 'revised'], ['other.md', 'different file']], receiptAt);
    const input = { ...scope, request, selection: null };
    return { id, request, returned, input, route: '/api/work/' + id + '/return-timing',
      at: (time, selection = null) => inspectReturnTiming(store, id, { ...input, selection }, time) };
  }
  const values = view => [view.deadline_passed, view.timely_return, view.release_eligible];
  const f = await fixture(declaration);
  const before = await f.at('2025-04-03T00:59:59.999Z');
  assert.deepEqual(values(before), ['no', 'no', 'no']);
  assert.deepEqual(before.ledger, f.request);
  assert.equal(before.receipt, null);
  assert.equal(before.selection, null);
  await assert.rejects(f.at(before.decision_at, { returned: f.returned, index: 0 }), /return_selection_unavailable/);
  assert.deepEqual(values(await f.at(deadline)), ['no', 'yes', 'no']);
  assert.deepEqual(values(await f.at('2025-04-03T01:00:00.001Z')), ['yes', 'yes', 'no']);
  const eligible = await f.at(opens);
  assert.deepEqual(values(eligible), ['yes', 'yes', 'yes']);
  assert.deepEqual(eligible.receipt.ref, f.returned);
  assert.deepEqual([eligible.terms_file.name, eligible.receipt.file.name, eligible.receipt.recorded_at],
    ['augnes-return-terms.v1.json', 'caption.md', deadline]);
  const different = await f.at(opens, { returned: f.returned, index: 1 });
  assert.deepEqual(values(different), ['yes', 'no', 'no']);
  assert.equal(different.receipt.file.name, 'other.md');
  passed('file review respects the inclusive deadline, release boundary, visible ledger and selected return index');

  for (const [policy, receiptAt, expected] of [
    [{ ...declaration, sha256: eligible.receipt.file.digest, publish: 'on_timely_receipt', not_before: null }, deadline, ['yes', 'yes', 'yes']],
    [declaration, '2025-04-03T01:00:00.001Z', ['yes', 'no', 'no']],
    [{ ...declaration, sha256: 'sha256:' + '0'.repeat(64) }, deadline, ['yes', 'no', 'no']],
    [{ ...declaration, publish: 'unspecified', not_before: null }, deadline, ['yes', 'yes', 'unknown']],
    [{ ...declaration, publish: 'withhold', not_before: null }, deadline, ['yes', 'yes', 'no']],
  ]) {
    const sample = await fixture(policy, receiptAt);
    assert.deepEqual(values(await sample.at(opens)), expected);
  }
  for (const [policy, status] of [[null, 'missing'], [{ ...declaration, receipt_deadline: '2025-02-30T12:00:00Z' }, 'invalid']]) {
    const sample = await fixture(policy), view = await sample.at(opens);
    assert.equal(view.terms_status, status);
    assert.deepEqual(values(view), ['unknown', 'unknown', 'unknown']);
  }
  passed('a late return, wrong digest, withheld release and absent or invalid terms keep distinct outcomes');

  const req = await owner.request(f.route, { ...f.input, selection: { returned: f.returned, index: 0 } });
  assert.equal(req.status, 200);
  assert.deepEqual(values(req.data), ['yes', 'yes', 'yes']);
  assert.deepEqual(req.data.request, f.request);
  assert.deepEqual(req.data.selection, { returned: f.returned, index: 0 });
  assert.deepEqual(req.data.ledger, f.returned);
  assert.equal(req.data.information_cutoff, req.data.decision_at);
  assert.equal((await owner.request(f.route, { ...f.input, project_id: randomUUID() })).status, 403);
  assert.equal((await owner.request(f.route, { ...f.input, request: { ...f.request, work_id: randomUUID() } })).status, 409);
  assert.equal((await owner.request(f.route, { ...f.input, selection: { returned: f.returned, index: 0 }, decision_at: opens })).status, 422);
  const history = await owner.request('/api/work/' + f.id + '/history');
  assert.equal(history.data.revisions.length, 3);
  assert.deepEqual(reference(history.data.revisions.at(-1)), f.returned);
  passed('authenticated timing review binds the request, project and clock and writes no decision');

  const editions = {profile:'augnes.publication-terms.v1', receipt_deadline:deadline, grace_until:null, not_before:null, expires_at:null,
    edition:{name:'caption.md',digest:digestBytes(Buffer.from('revised'))},
    fallback:{name:'original.md',digest:digestBytes(Buffer.from('Receipt deadline in legacy prose; access and publication are separate.'))}};
  const late = await fixture(editions, opens, publicationTermsFilename);
  assert.equal(await headsCurrent(store, f.returned, { ...f.returned }), true);
  assert.equal(await headsCurrent(store, f.returned, late.returned), true);
  for (const changed of [{work_id:late.id}, {revision:f.returned.revision - 1}, {fingerprint:late.returned.fingerprint}]) {
    assert.equal(await headsCurrent(store, f.returned, { ...f.returned, ...changed }), false);
  }
  assert.equal((await late.at(deadline)).edition_policy.eligible, null);
  const previous = await late.at(opens);
  assert.equal(previous.terms_status, 'edition_policy');
  assert.deepEqual(values(previous), ['yes','no','yes']);
  assert.deepEqual(previous.edition_policy.eligible, {kind:'original',source:late.request,file:editions.fallback});
  const selectedLate = await late.at(opens, {returned:late.returned,index:0});
  assert.equal(selectedLate.release_eligible, 'no');
  assert.deepEqual(selectedLate.edition_policy.eligible, previous.edition_policy.eligible);
  assert.equal((await owner.request('/api/work/'+late.id+'/history')).data.revisions.length,3);
  passed('the timing reader identifies the exact eligible original and refuses the selected late edition without issuing a file');

  await server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?')
    .bind(Buffer.alloc(Buffer.byteLength('revised')), f.id, eligible.receipt.file.digest).run();
  const unreadable = await owner.request(f.route, f.input);
  assert.equal(unreadable.status, 409);
  assert.equal(unreadable.data.error, 'file_content_integrity');
  assert(!Object.hasOwn(unreadable.data, 'timely_return'));
  passed('an unreadable recorded file produces no receipt or eligibility verdict');
}
