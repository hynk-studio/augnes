import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { hash, headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { participantClient } from './web-planning-participation-checks.mjs';
import { projectBindings, projectInput, projectOk as ok, projectSession } from './web-planning-project-checks.mjs';

const api = '/api/account/overview';
const page = '/account/overview';
const workPath = saved => '/api/work/' + saved.work_id;

const overviewCli = (server, ...args) => overviewFor(server, server.env.LOCAL_PARTICIPANT_SESSION, ...args);
async function overviewFor(server, session, ...args) {
  let output = '', errors = '';
  const result = await runCanonicalChild({
    suite: 'web-planning', label: 'account overview', command: process.execPath,
    args: ['apps/augnes_apps/scripts/file-exchange.mjs', 'overview', ...args],
    env: { PATH: process.env.PATH, AUGNES_WEB_ORIGIN: server.origin,
      AUGNES_WEB_FIXTURE_COOKIE: 'web_planning_local=' + session },
    timeoutMs: 15000, stdout: { write: chunk => { output += chunk; } }, stderr: { write: chunk => { errors += chunk; } },
  });
  assert.equal(canonicalChildAcceptanceFailure(result, { requireNaturalExit: true }), null, errors);
  return JSON.parse(output);
}

function textFile(name, text) {
  const bytes = Buffer.from(text);
  return { name, bytes: bytes.length, media_type: 'text/plain', digest: hash(text), data: bytes.toString('base64') };
}

test('the signed-in overview and a fresh CLI show the same account roles, current work and effective actions', { timeout: 60000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'augnes-account-overview-'));
  let server;
  try {
    server = await startLocal({ root, seedMapping: false, bindings: { ...projectBindings(), PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1' } });
    const issuerAccount = await projectSession(server, 'A');
    const reviewerAccount = await projectSession(server, 'B');
    const issued = await ok(issuerAccount, '/api/projects', projectInput('A'));
    const selfInput = { ...projectInput('B'), name: 'Venue <plan> & schedule' };
    const self = await ok(reviewerAccount, '/api/projects', selfInput);
    const issuer = await projectSession(server, 'A', issued.project);
    const reviewer = await projectSession(server, 'B', self.project);
    const draft = planningDraft(self.saved);
    draft.definition.goal = 'Check the revised seating plan';
    const nextCheck = 'Verify the revised seating capacity.';
    draft.notes.find(note => note.label === 'Next check').text = nextCheck;
    const ticket = await ok(reviewer, workPath(self.saved) + '/ticket', { ...draft, expected: headBinding(self.saved) });
    const current = (await ok(reviewer, workPath(self.saved) + '/save', { ...draft, ticket: ticket.ticket })).saved;
    const separate = await ok(reviewer, '/api/drafts', {});
    const recent = (await ok(reviewer, workPath(separate) + '/save', {
      ticket: separate.ticket, definition: { goal: 'Compare <ramps> & entrances', success_criteria: ['Check both entrances'], non_goals: [] }, notes: [],
    })).saved;
    assert(Date.parse(recent.recorded_at) > Date.parse(current.recorded_at));

    const recipient = server.env.LOCAL_PARTICIPANT_LOGIN, expires = Date.now() + 3_600_000;
    const grantPath = workPath(issued.saved) + '/continuation';
    const share = (max_updates, obligation, email = recipient) => ok(issuer, grantPath + '/create', {
      grant_id: randomUUID(), recipient: email, expected: headBinding(issued.saved), max_updates, obligation, expires,
      confirm: 'share-this-work-history',
    });
    const reader = await share(0, 'Read the plan.');
    const writer = await share(1, 'Check <room> & capacity.');
    const other = await share(1, 'Unrelated assignment', 'elsewhere@example.test');
    const expired = await share(1, 'Expired assignment');
    await server.db.prepare('UPDATE web_planning_continuation SET expires=? WHERE grant_id=?').bind(Date.now() - 1, expired.id).run();
    const revoked = await share(1, 'Revoked assignment');
    await ok(issuer, grantPath + '/revoke', { grant_id: revoked.id });

    // The invitation comes from a different work whose private goal and request message have never been shared.
    const newWork = await ok(issuer, '/api/drafts', {});
    const privateWork = (await ok(issuer, workPath(newWork) + '/save', {
      ticket: newWork.ticket, definition: { goal: 'OWNER_ONLY_FILE_GOAL', success_criteria: ['Inspect the returned notice'], non_goals: [] }, notes: [],
    })).saved;
    const filesPath = workPath(privateWork);
    const event = await ok(issuer, filesPath + '/exchanges/save', { expected: headBinding(privateWork), request_key: randomUUID(),
      kind: 'request', basis: null, message: 'OWNER_ONLY_REQUEST', next_action: 'OWNER_ONLY_NEXT',
      files: [textFile('notice.txt', 'Selected original'), textFile('owner-only.txt', 'OWNER_ONLY_BYTES')] });
    const invite = (brief, email = recipient) => ok(issuer, filesPath + '/participation/create', {
      grant_id: randomUUID(), recipient: email, expected: event.head, request: event.item.ref, brief,
      next_action: 'Return a revised notice', indices: [0], expires,
    });
    const invitation = await invite('Read the <notice> & send corrections.');
    const sibling = await invite('Offer another reading.');
    const uninvited = await invite('Separate file assignment', 'elsewhere@example.test');
    const closed = await invite('Revoked file assignment');
    await ok(issuer, filesPath + '/participation/revoke', { grant_id: closed.id });

    const result = await ok(reviewerAccount, api);
    assert.equal(result.schema, 'augnes.account-overview.v1');
    assert.deepEqual(await overviewCli(server), result);
    const { owned, shared, requests } = result.sections;
    for (const section of [owned, shared, requests]) assert.equal(section.available, true);
    assert.deepEqual(owned.items.map(item => item.project_id), [self.project.project_id]);
    const [project] = owned.items;
    assert.equal(project.title, selfInput.name);
    assert.equal(project.role, 'owner');
    assert.equal(project.status, 'saved');
    assert.equal(project.goal, current.definition.goal);
    assert.equal(project.next_action, nextCheck);
    assert.deepEqual(project.plan_step, {kind:'next_check', text:nextCheck, basis:reference(current)});
    assert.deepEqual(project.ref, reference(current));
    assert.deepEqual(project.actions, ['open_project', 'resume_work']);
    assert.equal(project.url, '/?project=' + self.project.project_id + '#work=' + current.work_id);
    assert.deepEqual(project.latest_activity, { ref: reference(recent), goal: recent.definition.goal, recorded_at: recent.recorded_at,
      url: '/?project=' + self.project.project_id + '#work=' + recent.work_id });
    for (const entry of [project, project.latest_activity]) {
      const target = new URL(entry.url, server.origin);
      assert.equal(target.searchParams.get('project'), self.project.project_id);
      const relinked = await ok(reviewer, '/api/work/' + target.hash.slice('#work='.length));
      assert.deepEqual(reference(relinked.saved), entry.ref);
    }
    const byGrant = items => new Map(items.map(item => [item.grant_id, item]));
    const shares = byGrant(shared.items), received = byGrant(requests.items);
    for (const item of [...shares.values(), ...received.values()]) assert.equal(item.latest_activity, undefined);
    assert.deepEqual([...shares.keys()].sort(), [reader.id, writer.id].sort());
    assert.deepEqual([...received.keys()].sort(), [invitation.id, sibling.id].sort());
    const reading = shares.get(reader.id), writing = shares.get(writer.id);
    assert.equal(reading.role, 'shared_reader');
    assert.equal(reading.status, 'read_only');
    assert.deepEqual(reading.actions, ['read_work']);
    assert.equal(writing.role, 'shared_contributor');
    assert.equal(writing.status, 'updates_available');
    assert.deepEqual(writing.ref, reference(issued.saved));
    assert.equal(writing.obligation, writer.obligation);
    assert.equal(writing.remaining_updates, 1);
    assert.deepEqual(writing.actions, ['read_work', 'add_update']);
    assert.equal(writing.url, '/continue/' + writer.id);
    const request = received.get(invitation.id);
    assert.equal(request.role, 'participant');
    assert.equal(request.title, invitation.disclosure.brief);
    assert.deepEqual(request.ref, event.item.ref);
    assert.equal(request.next_action, invitation.disclosure.next_action);
    assert.equal(request.status, 'accepting_return');
    assert.deepEqual(request.actions, ['read_request', 'submit_return']);
    assert.equal(request.url, '/participate/' + invitation.id);

    const html = await ok(reviewerAccount, page);
    for (const link of [project.url, project.latest_activity.url, request.url, writing.url, api]) assert(html.includes('href="' + link + '"'), link);
    assert(html.includes('Venue &lt;plan&gt; &amp; schedule'));
    assert(html.includes('Continuing plan goal') && html.includes(current.definition.goal));
    assert(html.includes('Latest activity'));
    assert(html.includes('Compare &lt;ramps&gt; &amp; entrances'));
    assert(html.includes('Continuing plan next step') && html.includes(nextCheck));
    assert(html.includes('Read the &lt;notice&gt; &amp; send corrections.'));
    for (const value of ['OWNER_ONLY', 'owner-only.txt', other.id, expired.id, revoked.id, uninvited.id, closed.id]) {
      assert(!JSON.stringify(result).includes(value) && !html.includes(value), value);
    }
    const sharedStart = shared.items[0].grant_id;
    const later = await ok(reviewerAccount, api + '?section=shared&cursor=' + sharedStart);
    assert.deepEqual(Object.keys(later.sections), ['shared']);
    assert.deepEqual(later.sections.shared.items, shared.items.slice(1));
    assert.deepEqual(await overviewCli(server, 'shared', sharedStart), later);
    assert.equal((await server.mf.dispatchFetch(server.origin + api)).status, 403);

    // Use the offered links and the actual grant holders' ordinary write paths.
    const contributor = await projectSession(server, 'B', issued.project, writing.url);
    const proposed = 'Publish <immediately> & notify.';
    const update = (await ok(contributor, '/api/continuation/' + writer.id + '/save', { request_key: randomUUID(),
      expected: headBinding(issued.saved), report: 'Counted the seats.', next_action: proposed })).saved;
    const ownerView = await ok(issuerAccount, api + '?section=owned');
    assert.deepEqual(await overviewFor(server, server.env.LOCAL_SESSION, 'owned'), ownerView);
    const [plan] = ownerView.sections.owned.items;
    assert.equal(plan.role, 'owner');
    assert.equal(plan.next_action, undefined);
    assert.deepEqual(plan.plan_step, {kind:'recipient_proposal', text:proposed, basis:reference(update)});
    assert.deepEqual(plan.actions, ['open_project', 'resume_work']);
    for (const url of ['/api/project/continuation', workPath(update)]) {
      const {resume} = await ok(issuer, url);
      assert.deepEqual(resume.head, plan.ref);
      assert.deepEqual(resume.next_steps, [plan.plan_step]);
    }
    const ownerPage = await ok(issuerAccount, page + '?section=owned');
    assert(ownerPage.includes('Recipient’s proposed next step</dt><dd translate="no" dir="auto">Publish &lt;immediately&gt; &amp; notify.'));
    assert(!ownerPage.includes('Continuing plan next step'));
    const participant = await participantClient(server, invitation.id);
    const committed = await ok(participant, '/save', { project_id: issued.project.project_id, request_key: randomUUID(), expected: event.head,
      kind: 'return', basis: event.item.ref, message: 'Returned the notice.', next_action: 'Check the wording.', files: [textFile('notice.txt', 'REVIEW_BYTES')] });
    assert.equal(committed.outcome, 'saved');
    const reread = await overviewCli(server);
    assert.deepEqual(reread, await ok(reviewerAccount, api));
    const exhausted = byGrant(reread.sections.shared.items).get(writer.id);
    assert.equal(exhausted.status, 'updates_used');
    assert.equal(exhausted.remaining_updates, 0);
    assert.deepEqual(exhausted.ref, reference(update));
    assert.deepEqual(exhausted.actions, ['read_work']);
    const responses = byGrant(reread.sections.requests.items);
    assert.equal(responses.get(invitation.id).status, 'return_recorded');
    assert.deepEqual(responses.get(invitation.id).actions, ['read_request', 'read_return']);
    assert.equal(responses.get(sibling.id).status, 'return_closed');
    assert.deepEqual(responses.get(sibling.id).actions, ['read_request']);
    assert(!JSON.stringify(reread).includes('REVIEW_BYTES'));
    assert(!JSON.stringify(reread).includes(proposed));

    // Editing another field retains the proposal at its own revision in the
    // complete view. The head-only overview must not resurrect an old check.
    const edit = planningDraft(update);
    edit.definition.goal = 'Review the seating report.';
    const editTicket = await ok(issuer, workPath(update) + '/ticket', {...edit, expected:headBinding(update)});
    const edited = (await ok(issuer, workPath(update) + '/save', {...edit, ticket:editTicket.ticket})).saved;
    const [changed] = (await ok(issuerAccount, api + '?section=owned')).sections.owned.items;
    assert.deepEqual(changed.ref, reference(edited));
    assert.equal(changed.next_action, undefined);
    assert.equal(changed.plan_step, undefined);
    assert.deepEqual((await ok(issuer, '/api/project/continuation')).resume.next_steps, [plan.plan_step]);
    const beforeRestriction = await ok(reviewerAccount, api);

    await server.setOptions({ bindings: { ...server.env, PROJECT_ADMITTED_EMAILS: '[]' } });
    const restricted = await overviewCli(server);
    assert.deepEqual(restricted.sections.owned, { available: false, items: [], next: null });
    assert.deepEqual(restricted.sections.shared, beforeRestriction.sections.shared);
    assert.deepEqual(restricted.sections.requests, reread.sections.requests);
    const ordinary = await participantClient(server, invitation.id);
    assert.equal((await ok(ordinary, '')).items[0].message, request.title);
  } finally {
    try { await server?.close(); } finally { await rm(root, { recursive: true, force: true }); }
  }
});
