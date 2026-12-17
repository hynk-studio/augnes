import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {hash} from '../../apps/web_planning/src/contract.ts';
import {preparePalmerEvidence} from '../../apps/web_planning/src/palmer-host-review.mjs';
import {subject} from '../web-planning-participant-oauth-fixture.mjs';
import {projectOk} from '../web-planning-project-checks.mjs';
import {assignment, file, hidden, lookup, overview, read, submit, withFixture} from './fixture.mjs';
import {host} from './peers.mjs';

const [openclaw, hermes, python, ...extra] = process.argv.slice(2);
assert(openclaw && hermes && python && !extra.length, 'Supply OpenClaw, Hermes and the Hermes Python executable.');
const goal = 'Check the Palmer bill depth and body mass claims against the measured birds.';
const initial = 'Does the pooled claim hold?';
const grouped = 'Does the negative trend hold within every species and sex group?';
const missing = 'Could excluding birds with unrecorded sex alone explain the sign change?';

// The owner deliberately selects the previous return for each new question.
// No conversation, grant, credential or return key goes in the next invitation.
async function invite(owner, work, recipient, csv) {
  const {head, items, task} = await projectOk(owner, work + '/exchanges');
  const prior = items.at(-1);
  const files = [file('private.txt', hidden), file('measurements.txt', csv)];
  if (prior) {
    assert.equal(prior.kind, 'return');
    const text = await projectOk(owner, prior.files[0].download);
    assert.equal(hash(text), prior.files[0].digest);
    files.push(file('review-r' + prior.ref.revision + '.txt', text));
  }
  const request = await projectOk(owner, work + '/exchanges/save', {
    expected: head, request_key: randomUUID(), kind: 'request', basis: null, message: hidden,
    next_action: '', files,
  });
  return projectOk(owner, work + '/participation/create', {
    grant_id: randomUUID(), recipient, expected: request.head, request: request.item.ref,
    indices: prior ? [1, 2] : [1], brief: task, next_action: prior?.next_action ?? initial,
    expires: Date.now() + 3600000,
  });
}

// Reassemble the original bytes with the exact reference and API byte offsets.
async function textOf(invoke, grant_id, ref, {index, digest, bytes}) {
  let offset = 0, text = '';
  do {
    const page = await invoke(read, {grant_id, ref, index, digest, offset});
    assert.deepEqual(page.ref, ref);
    assert.equal(page.file.digest, digest);
    assert.equal(page.start, offset);
    assert.equal(page.total, bytes);
    assert.equal(page.end, offset + Buffer.byteLength(page.text));
    text += page.text;
    if (page.next !== null) {
      assert.equal(page.next, page.end);
      assert(page.next > offset && page.next < bytes);
    }
    offset = page.next;
  } while (offset !== null);
  assert.equal(Buffer.byteLength(text), bytes);
  assert.equal(hash(text), digest);
  return text;
}

// The test controls the analysis. Derive each finding only after reading
// the selected CSV through the current participant's real client.
async function assess(question, csv, previous) {
  const evidence = await preparePalmerEvidence(Buffer.from(csv));
  const [all, known, ...groups] = evidence.rows;
  const cite = row => row.id + ' (n=' + row.n + '): ' + row.slope + ' ' + row.unit;
  const edition = evidence.method_revision + ', source ' + evidence.source.revision + ', SHA-256 ' + evidence.source.sha256;
  let summary, finding, next_action;
  if (question === initial) {
    assert(!previous && all.slope < 0);
    summary = 'Retain the pooled association. The group direction is unresolved.';
    finding = cite(all);
    next_action = grouped;
  } else if (question === grouped) {
    assert(previous.includes(cite(all)) && previous.includes(edition) && previous.includes(question));
    assert(groups.every(row => row.slope > 0));
    summary = 'Revise the within-group claim. All six slopes are positive.';
    finding = groups.map(cite).join('\n');
    next_action = missing;
  } else {
    assert.equal(question, missing);
    assert(previous.includes(edition) && previous.includes(question));
    assert(groups.every(row => previous.includes(cite(row)) && row.slope > 0));
    assert.equal(groups.reduce((sum, row) => sum + row.n, 0), known.n);
    assert(known.slope < 0 && all.slope < 0);
    summary = 'Excluding the ' + (all.n - known.n) + ' birds alone does not reverse the pooled sign.';
    finding = [cite(all), cite(known), 'The same ' + known.n +
      ' birds have a negative pooled slope and positive slopes in every group. Causality remains unresolved.'].join('\n');
    next_action = evidence.next_question;
  }
  console.log(summary, finding, next_action);
  return {summary, next_action, review: [summary, edition, finding, next_action].join('\n\n') + '\n'};
}

async function perform(invoke) {
  const {sections} = await invoke(overview, {section: 'requests'});
  const eligible = sections.requests.items.filter(item => item.title === goal && item.status === 'accepting_return');
  assert.equal(eligible.length, 1);
  const [{grant_id, ref, next_action}] = eligible;
  const {request, can_submit, save_base} = await invoke(assignment, {grant_id});
  assert(can_submit);
  assert.deepEqual(request.ref, ref);
  assert.equal(request.message, goal);
  assert.equal(request.next_action, next_action);
  assert.deepEqual(request.files.map(f => f.index), next_action === initial ? [1] : [1, 2]);
  const [source, prior] = request.files;
  const csv = await textOf(invoke, grant_id, ref, source);
  const previous = prior && await textOf(invoke, grant_id, ref, prior);
  if (prior) assert.equal(prior.name, 'review-r' + (ref.revision - 1) + '.txt');
  const answer = await assess(request.next_action, csv, previous);
  const key = {grant_id, request_key: randomUUID()};
  const saved = await invoke(submit, {...key, expected: save_base, basis: ref, ...answer});
  assert.equal(saved.outcome, 'saved');
  assert.equal(saved.ref.revision, save_base.revision + 1);
  assert.equal(saved.work_id, ref.work_id);
  assert.equal(saved.request_key, key.request_key);
  assert.equal(saved.artifacts[0].digest, hash(answer.review));
  console.log('Saved review at r' + saved.ref.revision, saved.artifacts[0].digest,
    'from r' + ref.revision, source.bytes, 'source bytes', source.digest);
  return {key, saved, previous, answer, basis: ref};
}

async function reopen(invoke, key) {
  const saved = await invoke(lookup, key);
  assert.equal(saved.outcome, 'saved');
  assert.equal(saved.request_key, key.request_key);
  const review = await textOf(invoke, key.grant_id, saved.ref, {index: 0, ...saved.artifacts[0]});
  return {saved, review};
}

await withFixture(async fixture => {
  const {asOwner, data, participant, calls} = fixture;
  const csv = await readFile(new URL('../../apps/web_planning/src/agentic-review-data.csv.txt', import.meta.url), 'utf8');
  const work = await asOwner(async owner => {
    const draft = await projectOk(owner, '/api/drafts', {});
    const path = '/api/work/' + draft.work_id;
    await projectOk(owner, path + '/save', {
      ticket: draft.ticket, definition: {goal, success_criteria: ['Cite the measurements.'], non_goals: []}, notes: [],
    });
    await invite(owner, path, data.email, csv);
    return path;
  });

  const permissions = ['augnes:submit-review', 'augnes:read-return'];
  const first = host(fixture, 'openclaw', openclaw, python, 'augnes:submit-review',
    {user: subject, email: data.email, consent: 'app_consent_first'});
  const resumed = host(fixture, 'hermes', hermes, python, permissions);
  const other = {user: 'user_second', email: 'second-participant@example.test', consent: 'app_consent_second'};
  const successor = host(fixture, 'openclaw', openclaw, python, permissions, other);

  const one = await perform(first);
  assert.deepEqual(await reopen(resumed, one.key), {saved: one.saved, review: one.answer.review});
  await asOwner(owner => invite(owner, work, data.email, csv));
  const two = await perform(resumed);
  assert.equal(two.previous, one.answer.review);
  assert.deepEqual(await reopen(resumed, two.key), {saved: two.saved, review: two.answer.review});

  await asOwner(owner => invite(owner, work, other.email, csv));
  await successor(lookup, two.key, {expected: 403});
  const three = await perform(successor);
  assert.equal(three.previous, two.answer.review);
  assert.deepEqual(await reopen(successor, three.key), {saved: three.saved, review: three.answer.review});
  await resumed(assignment, {grant_id: three.key.grant_id}, {expected: 403});

  const results = [one, two, three];
  assert.equal(new Set(results.map(result => result.key.grant_id)).size, 3);
  await asOwner(async owner => {
    const {items, decisions} = await projectOk(owner, work + '/exchanges');
    assert.deepEqual(items.map(item => item.kind), ['request', 'return', 'request', 'return', 'request', 'return']);
    assert.deepEqual(decisions, []);
    for (const [index, {key, saved, basis, answer}] of results.entries()) {
      const stored = items[index * 2 + 1];
      assert.deepEqual(stored.basis, basis);
      assert.deepEqual(stored.ref, saved.ref);
      assert.equal(stored.contributor.grant_id, key.grant_id);
      assert.equal(stored.contributor.principal_ref, hash(index < 2 ? data.email : other.email));
      assert.equal(stored.next_action, answer.next_action);
      assert.equal(await projectOk(owner, stored.files[0].download), answer.review);
    }
  });
  assert.equal(participant.provider.observations.code, 1);
  assert.equal(calls.filter(call => call.name === submit).length, 3);
  console.log('PASS OpenClaw → Hermes (same participant) → OpenClaw (different participant),',
    results.map(result => result.saved.ref.revision), 'owner readback, no adoption');
});
