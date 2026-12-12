import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hash } from '../../apps/web_planning/src/contract.ts';
import { projectOk } from '../web-planning-project-checks.mjs';
import { assignment, lookup, overview, read, review, source, submit, withFixture } from './fixture.mjs';
import { host } from './peers.mjs';

const [author, openclaw, hermes, python] = process.argv.slice(2);
assert(['hermes', 'openclaw'].includes(author) && openclaw && hermes && python);
const withhold = author === 'openclaw';
await withFixture(async fixture => {
  const {data, asOwner, calls} = fixture;
  const connect = (kind, scope) => host(fixture, kind, kind === 'openclaw' ? openclaw : hermes, python, scope);
  // Two independent profiles for the same synthetic recipient. No access
  // token, browser cookie, session transcript or owner credential is handed off.
  const writer = connect(author, 'augnes:submit-review');
  const reader = connect(withhold ? 'hermes' : 'openclaw', 'augnes:read-return');
  const inbox = await reader(overview, {section: 'requests'});
  const item = inbox.sections.requests.items[0];
  assert.equal(item.grant_id, data.grant_id);
  assert.equal(item.status, 'accepting_return');
  const grant = {grant_id: item.grant_id};
  const {request, save_base, can_submit} = await writer(assignment, grant);
  assert.equal(can_submit, true);
  assert.deepEqual(request.ref, item.ref);
  assert.deepEqual(request.ref, data.basis);
  assert.deepEqual(save_base, data.head);
  assert.equal(request.files.length, 1);
  const {index, digest} = request.files[0];
  assert.equal(index, 1);
  assert.equal(digest, hash(source));
  const selection = {...grant, ref: request.ref, index, digest};
  const start = await reader(read, selection);
  assert(start.next > 0 && start.next < start.total);
  assert.equal(start.next, Buffer.byteLength(start.text));
  const finish = await writer(read, {...selection, offset: start.next});
  assert.equal(finish.start, start.next);
  assert.equal(finish.next, null);
  assert.equal(start.text + finish.text, source);

  const key = {...grant, request_key: randomUUID()};
  const submission = {...key, basis: request.ref, expected: save_base, summary: 'Time checked.',
    next_action: 'Verify the room.', review};
  if (withhold) fixture.withholdReceipt();
  const receipt = await writer(submit, submission, {expected: withhold ? 503 : 200});
  // Only the original grant and idempotency key cross this boundary.
  const saved = await reader(lookup, key);
  assert.equal(saved.outcome, 'saved');
  assert.equal(saved.request_key, key.request_key);
  assert.equal(saved.work_id, request.ref.work_id);
  assert.equal(saved.ref.revision, save_base.revision + 1);
  if (!withhold) assert.deepEqual(receipt, saved);
  assert.deepEqual(saved.artifacts, [{name: 'review.md', media_type: 'text/markdown',
    bytes: Buffer.byteLength(review), digest: hash(review)}]);
  const returned = await writer(read, {...grant, ref: saved.ref, index: 0, digest: saved.artifacts[0].digest});
  assert.equal(returned.text, review);
  assert.equal(returned.next, null);
  const resumed = await reader(overview, {section: 'requests'});
  const updated = resumed.sections.requests.items[0];
  assert.equal(updated.grant_id, grant.grant_id);
  assert.equal(updated.status, 'return_recorded');
  assert.deepEqual(updated.actions, ['read_request', 'read_return']);

  await asOwner(async owner => {
    const history = await projectOk(owner, data.work + '/exchanges');
    assert.deepEqual(history.items.map(item => item.kind), ['request', 'return']);
    assert.deepEqual(history.decisions, []);
    const stored = history.items[1];
    assert.deepEqual(stored.ref, saved.ref);
    assert.deepEqual(stored.basis, request.ref);
    assert.equal(stored.contributor.grant_id, grant.grant_id);
    assert.equal(await projectOk(owner, stored.files[0].download), review);
    await projectOk(owner, data.work + '/participation/revoke', grant);
  });
  await writer(assignment, grant, {expected: 403});
  await reader(lookup, key, {expected: 403});
  assert.equal(calls.filter(call => call.name === submit).length, 1);
  assert.equal(fixture.participant.provider.observations.code, 1);
});
console.log('PASS', author, 'submission, cross-host recovery, owner readback and grant revocation');
