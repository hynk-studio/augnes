import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { authorize, authorizeApplicant } from '../apps/web_planning/src/access.ts';
import { hash, headBinding, Refusal } from '../apps/web_planning/src/contract.ts';
import { decideApplication, submitApplication } from '../apps/web_planning/src/request-applications.ts';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { participantClient } from './web-planning-participation-checks.mjs';

// Commit the state change after the owner has validated the application and
// selected bytes, immediately before the approval's real D1 transaction.
async function interruptApproval(access, workId, publicationId, input, change) {
  const db = access.DB;
  let entered = 0;
  const beforeBatch = {prepare: sql => db.prepare(sql), batch: async statements => {
    assert.equal(++entered, 1, 'decision submitted more than one transaction');
    await change();
    return db.batch(statements);
  }};
  await assert.rejects(decideApplication({...access, DB: beforeBatch}, workId, publicationId, input),
    e => e instanceof Refusal && [403, 404, 409, 410].includes(e.status));
  assert.equal(entered, 1, 'the committed state change must occur after validation');
}

export async function checkEmailApprovalWithdrawal(db, env, beta, publicationId, approval) {
  const {workspace_id, project_id, application_id} = approval;
  const stale=hash(randomUUID());
  const request = new Request(env.APP_ORIGIN + '/?project=' + project_id);
  const access = await authorize(request, {...env, DB: db}, {login: beta.email, ingress: 'public-recipient'});
  assert.equal(access.betaAuthor, true);
  try {
    await interruptApproval(access, beta.saved.work_id, publicationId, approval, async () => {
      const result = await db.prepare(`UPDATE web_planning_beta_portfolio SET principal_hash=?
        WHERE workspace_id=? AND principal_hash=? AND project_id=?`).bind(stale, workspace_id, access.principalHash, project_id).run();
      assert.equal(result.meta.changes, 1);
    });
    assert.deepEqual(await db.prepare(`SELECT decision, decision_operation_id, grant_id FROM web_planning_request_application
      WHERE publication_id=? AND application_id=?`).bind(publicationId, application_id).first(),
      {decision: null, decision_operation_id: null, grant_id: null});
    assert.equal((await db.prepare(`SELECT count(*) AS n FROM web_planning_participation
      WHERE workspace_id=? AND project_id=? AND work_id=?`).bind(workspace_id, project_id, beta.saved.work_id).first()).n, 0);
  } finally {
    await db.prepare(`UPDATE web_planning_beta_portfolio SET principal_hash=? WHERE workspace_id=? AND principal_hash=? AND project_id=?`)
      .bind(access.principalHash, workspace_id, stale, project_id).run();
  }
}

export async function checkApplicationRaces({server, owner, seed, applicantClient, passed}) {
  const {env, db} = server;
  const scope = {workspace_id: env.WORKSPACE_ID, project_id: env.PROJECT_ID};
  const ownerWrite = async (path, body) => {
    const result = await owner.request(path, body);
    assert.equal(result.status, 200, JSON.stringify(result.data));
    return result.data;
  };
  async function open(fixture, publicationId = fixture.input.publication_id) {
    const work = '/api/work/' + fixture.base.work_id;
    const api = `${work}/public-requests/${publicationId}/applications`;
    await ownerWrite(work + '/public-requests/create', {...fixture.input, publication_id: publicationId});
    await ownerWrite(api + '/intake', {operation_id: randomUUID(), enabled: true, expected_version: 0});
    const publicRead = await server.mf.dispatchFetch(server.origin + '/public-requests/' + publicationId + '.json');
    assert.equal(publicRead.status, 200);
    const {source} = await publicRead.json();
    return {...fixture, publicationId, api, work, fingerprint: source.publication_fingerprint};
  }
  const submitBody = f => ({operation_id: randomUUID(), publication_fingerprint: f.fingerprint, offer: 'I can check the revised notice.'});
  async function submitFrom(f, login) {
    const access = await authorizeApplicant(new Request(server.origin + '/apply/' + f.publicationId),
      {...env, DB: db}, {login, localFixture: true}, f.publicationId);
    const input = submitBody(f);
    const result = await submitApplication(access, input);
    assert.equal(result.application.id, input.operation_id);
    return input.operation_id;
  }
  const approval = id => ({application_id: id, operation_id: randomUUID(), decision: 'approve', indices: [0],
    brief: 'Review the arrival time.', next_action: 'Return your checked notice.', expires: Date.now() + 3600000});
  const appRow = (f, id) => db.prepare(`SELECT decision, decision_operation_id, grant_id
    FROM web_planning_request_application WHERE publication_id=? AND application_id=?`).bind(f.publicationId, id).first();
  const newGrants = f => db.prepare(`SELECT grant_id FROM web_planning_participation
    WHERE workspace_id=? AND project_id=? AND work_id=? AND grant_id<>?`)
    .bind(scope.workspace_id, scope.project_id, f.base.work_id, f.grant.id).all();

  async function decisionAfter(f, input, change) {
    const access = await authorize(new Request(server.origin + f.api, {headers: {'x-web-planning-project': scope.project_id}}),
      {...env, DB: db}, {login: env.OWNER_EMAIL, localFixture: true});
    await interruptApproval(access, f.base.work_id, f.publicationId, {...scope, ...input}, change);
  }
  const changes = {
    'closed intake': f => ownerWrite(f.api + '/intake', {operation_id: randomUUID(), enabled: false, expected_version: 1}),
    'withdrawn publication': f => ownerWrite(f.work + '/public-requests/revoke', {publication_id: f.publicationId}),
    'revoked original grant': f => ownerWrite(f.work + '/participation/revoke', {grant_id: f.grant.id}),
    'expired application': (f, id) => db.prepare(`UPDATE web_planning_request_application SET expires=?
      WHERE publication_id=? AND application_id=?`).bind(Date.now() - 1000, f.publicationId, id).run(),
    'erased request': f => ownerWrite(f.work + '/erase', {expected: f.event.head, confirm: 'erase-whole-work'}),
    'new source revision': async f => {
      const {saved} = await ownerWrite(f.work);
      const draft = planningDraft(saved);
      draft.definition.goal = 'Use the updated room and timetable.';
      const {ticket} = await ownerWrite(f.work + '/ticket', {...draft, expected: headBinding(saved)});
      await ownerWrite(f.work + '/save', {...draft, ticket});
    },
    'original recipient answered': async f => {
      const original = await participantClient(server, f.grant.id);
      const bytes = Buffer.from('The room opens at 18:00.');
      const returned = await original.request('/save', {kind: 'return', basis: f.event.item.ref, expected: f.event.head,
        request_key: randomUUID(), message: 'Confirmed the room opening.', next_action: 'Check the notice.',
        files: [{name: 'notice.txt', bytes: bytes.length, digest: hash(bytes.toString()), data: bytes.toString('base64'), media_type: 'text/plain'}]});
      assert.equal(returned.status, 200, JSON.stringify(returned.data));
    },
  };
  for (const [name, change] of Object.entries(changes)) {
    const f = await open(await seed(name));
    const id = await submitFrom(f, randomUUID() + '@example.test');
    await decisionAfter(f, approval(id), () => change(f, id));
    assert.deepEqual(await appRow(f, id), {decision: null, decision_operation_id: null, grant_id: null}, name);
    assert.deepEqual((await newGrants(f)).results, [], name);
  }
  passed('applications: intake closure, withdrawal, original grant revocation, expiry, erasure, source advance and an earlier answer each stop an already-prepared approval at its D1 commit');

  const competing = await open(await seed('competing owner decisions'));
  const subject = await submitFrom(competing, randomUUID() + '@example.test');
  const decline = {application_id: subject, operation_id: randomUUID(), decision: 'decline'};
  await decisionAfter(competing, approval(subject), () => ownerWrite(competing.api + '/decide', decline));
  assert.deepEqual(await appRow(competing, subject), {decision: 'declined', decision_operation_id: decline.operation_id, grant_id: null});
  assert.deepEqual((await newGrants(competing)).results, []);

  const rollback = await open(await seed('grant insert rollback'));
  const pending = await submitFrom(rollback, env.LOCAL_OTHER_LOGIN);
  const decision = approval(pending);
  await db.prepare(`CREATE TRIGGER fixture_application_grant_fault BEFORE INSERT ON web_planning_participation
    BEGIN SELECT RAISE(ABORT, 'controlled grant insert interruption'); END`).run();
  try {
    const failed = await owner.request(rollback.api + '/decide', decision);
    assert.equal(failed.status, 503, JSON.stringify(failed.data));
  } finally {
    await db.prepare('DROP TRIGGER fixture_application_grant_fault').run();
  }
  assert.deepEqual(await appRow(rollback, pending), {decision: null, decision_operation_id: null, grant_id: null});
  assert.deepEqual((await newGrants(rollback)).results, []);
  assert.equal((await ownerWrite(rollback.api + '/resolve', {application_id: pending, operation_id: decision.operation_id})).outcome, 'unknown');
  const sameDecision = await Promise.all([ownerWrite(rollback.api + '/decide', decision), ownerWrite(rollback.api + '/decide', decision)]);
  assert(sameDecision[0].grant_id);
  assert.equal(sameDecision[1].grant_id, sameDecision[0].grant_id);
  assert.deepEqual((await newGrants(rollback)).results, [{grant_id: sameDecision[0].grant_id}]);
  const linkedGrant = sameDecision[0].grant_id;
  const expiredAt = Date.now() - 1000;
  await db.prepare(`UPDATE web_planning_participation SET expires=? WHERE workspace_id=? AND project_id=? AND grant_id=?`)
    .bind(expiredAt, scope.workspace_id, scope.project_id, linkedGrant).run();
  const fresh = await applicantClient(rollback.publicationId, env.LOCAL_OTHER_SESSION);
  const afterExpiry = await fresh.request();
  assert.equal(afterExpiry.status, 200);
  assert.equal(afterExpiry.data.application.status, 'approved');
  assert.equal(afterExpiry.data.application.grant_url, null);
  const feedback = await server.mf.dispatchFetch(server.origin + '/api/participation/' + linkedGrant + '/feedback',
    {headers: {cookie: 'web_planning_local=' + env.LOCAL_OTHER_SESSION}});
  assert.equal(feedback.status, 403);
  await feedback.arrayBuffer();
  assert.equal((await ownerWrite(rollback.api + '/decide', decision)).grant_id, linkedGrant);
  assert.deepEqual((await db.prepare(`SELECT grant_id, expires FROM web_planning_participation WHERE work_id=? AND grant_id<>?`)
    .bind(rollback.base.work_id, rollback.grant.id).all()).results, [{grant_id: linkedGrant, expires: expiredAt}]);
  passed('applications: a competing decline leaves no grant; failed issuance rolls back the decision, concurrent approval issues once, and exact replay preserves grant expiry');

  const quota = await open(await seed('last place'));
  const listing = {name: 'Workshop', purpose: 'Check arrival times.', keywords: '', result_url: null, publication_id: quota.publicationId};
  const listed = await server.mf.dispatchFetch(server.origin + '/api/project-listing', {
    method: 'POST', headers: {cookie: owner.cookies, origin: server.origin, 'x-csrf-token': owner.csrf,
      'content-type': 'application/json', 'x-web-planning-project': scope.project_id},
    body: JSON.stringify({revision: 0, listing}),
  });
  assert.equal(listed.status, 200, await listed.text());
  const brief = '/public-requests/' + quota.publicationId;
  const publicRead = async path => {
    const response = await server.mf.dispatchFetch(server.origin + path);
    assert.equal(response.status, 200, path);
    return path === brief ? response.text() : response.json();
  };
  const openListings = async () => (await publicRead('/public-projects.json?open=1')).projects.map(p => p.request_url);
  // The first 24 offers use separately verified local test principals and the
  // production intake owner. The final two contend through independent sessions.
  for (let index = 0; index < 24; index++) await submitFrom(quota, `cohort-${index}@example.test`);
  assert.deepEqual(await openListings(), [brief]);
  const before = await publicRead(brief + '.json');
  assert.equal(before.intake.url, server.origin + '/apply/' + quota.publicationId);
  assert.equal(before.intake_at_capacity, undefined);
  const last = await Promise.all([applicantClient(quota.publicationId), applicantClient(quota.publicationId, env.LOCAL_OTHER_SESSION)]);
  const contenders = await Promise.all(last.map(app => app.request('/apply', submitBody(quota))));
  assert.equal(contenders.filter(r => r.status === 200).length, 1, JSON.stringify(contenders));
  assert([409, 429].includes(contenders.find(r => r.status !== 200).status));
  const count = await db.prepare('SELECT count(*) AS n FROM web_planning_request_application WHERE publication_id=?').bind(quota.publicationId).first();
  assert.equal(count.n, 25);
  assert.deepEqual(await openListings(), []);
  const atCapacity = await publicRead(brief + '.json');
  assert.equal(atCapacity.intake, undefined);
  assert.deepEqual(atCapacity.intake_at_capacity, {status_url: before.intake.url});
  const {intake, project, ...unchanged} = before;
  assert.equal(project.name,listing.name);
  assert.equal(atCapacity.project,undefined, 'a closed listing association must not extend the frozen brief');
  const retained=await publicRead(project.project_json_url);
  assert.equal(retained.open_request,null);
  assert.equal(retained.name,listing.name);
  assert.deepEqual(atCapacity, {...unchanged, observed_at: atCapacity.observed_at, intake_at_capacity: {status_url: intake.url}});
  const html = await publicRead(brief);
  assert(html.includes(`href="${before.intake.url}">Check my application</a>`));
  assert(!html.includes('Apply or check my application'));
  const winner = contenders.findIndex(r => r.status === 200);
  const pendingOffer = contenders[winner].data.application;
  for (const value of [pendingOffer.id, env.LOCAL_APPLICANT_LOGIN, env.LOCAL_OTHER_LOGIN]) assert(!html.includes(value));
  const outsider = await last[1 - winner].request();
  assert.deepEqual(outsider.data, {available: false, publication_fingerprint: null, application: null});
  assert.deepEqual((await last[winner].request()).data.application, pendingOffer);
  const firstPage = await ownerWrite(quota.api);
  assert.equal(firstPage.intake.at_capacity, true);
  assert.equal(firstPage.applications.length, 10);
  const secondPage = await ownerWrite(quota.api + '?cursor=' + firstPage.next);
  assert.equal(secondPage.applications.length, 10);
  const lastPage = await ownerWrite(quota.api + '?cursor=' + secondPage.next);
  assert.equal(lastPage.applications.length, 5);
  assert.equal(lastPage.next, null);
  assert.equal(new Set([...firstPage.applications, ...secondPage.applications, ...lastPage.applications].map(a => a.id)).size, 25);
  await ownerWrite(quota.api + '/intake', {operation_id: randomUUID(), enabled: false, expected_version: 1});
  assert.equal((await publicRead(brief + '.json')).intake_at_capacity, undefined);
  assert.equal((await owner.request(quota.api + '/decide', approval(pendingOffer.id))).status, 409);
  await ownerWrite(quota.api + '/intake', {operation_id: randomUUID(), enabled: true, expected_version: 2});
  const approved = await ownerWrite(quota.api + '/decide', approval(pendingOffer.id));
  const reopened = await applicantClient(quota.publicationId, winner ? env.LOCAL_OTHER_SESSION : env.LOCAL_APPLICANT_SESSION);
  assert.equal((await reopened.request()).data.application.grant_url, server.origin + '/participate/' + approved.grant_id);
  assert.deepEqual((await publicRead(brief + '.json')).intake_at_capacity, atCapacity.intake_at_capacity);
  assert.deepEqual(await openListings(), []);
  passed('applications: directory and direct brief agree at 24 and 25 offers, the status link reveals only the signed-in applicant’s offer and pausing still blocks approval');

  // For an open call, commit an identical last offer from another session
  // between the first applicant read and the public brief recheck.
  const call = await open({...quota, input: {...quota.input, grant_id: null}}, randomUUID());
  for (let index = 0; index < 24; index++) await submitFrom(call, `cohort-${index}@example.test`);
  const sameOffer = submitBody(call), sender = await applicantClient(call.publicationId);
  const applicant = authorizeApplicant(new Request(server.origin + '/apply/' + call.publicationId),
    {...env, DB: db}, {login: env.LOCAL_APPLICANT_LOGIN, localFixture: true}, call.publicationId);
  let committed;
  const delayedBrief = {prepare(sql) {
    const statement = applicant.DB.prepare(sql);
    return {...statement, async all() {
      committed ??= await sender.request('/apply', sameOffer);
      return statement.all();
    }};
  }};
  const recovered = await submitApplication({...applicant, env: {...applicant.env, DB: delayedBrief}}, sameOffer);
  assert.equal(committed.status, 200);
  assert.deepEqual(recovered, committed.data);
  assert.equal((await sender.request('/apply', {...sameOffer, offer: 'Altered offer'})).status, 409);
  const grantless = await publicRead('/public-requests/' + call.publicationId + '.json');
  assert.equal(grantless.reply, null);
  assert.equal(grantless.intake, undefined);
  assert.deepEqual(grantless.intake_at_capacity, {status_url: server.origin + '/apply/' + call.publicationId});
  passed('applications: identical last offer during a grantless public recheck recovers the same receipt, changed replay refuses');

  const duplicate = await open(await seed('same applicant in two sessions'));
  const sessions = await Promise.all([applicantClient(duplicate.publicationId), applicantClient(duplicate.publicationId)]);
  const duplicateOffers = await Promise.all(sessions.map((app, i) => app.request('/apply', {...submitBody(duplicate), offer: 'Offer from session ' + i})));
  assert.equal(duplicateOffers.filter(r => r.status === 200).length, 1, JSON.stringify(duplicateOffers));
  assert.equal(duplicateOffers.find(r => r.status !== 200).status, 409);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM web_planning_request_application WHERE publication_id=?').bind(duplicate.publicationId).first()).n, 1);
  passed('applications: two distinct readers racing for the 25th record cannot overfill intake, all 25 remain visible across three bounded owner pages, and two sessions cannot create a second application for one principal');

  // Six different publications may reference the same live request and grant.
  // The workspace-wide limit concerns this one reader's pending offers.
  const basis = await seed('pending across publications');
  const reader = randomUUID() + '@example.test';
  const publications = [];
  for (let i = 0; i < 6; i++) publications.push(await open(basis, randomUUID()));
  for (const f of publications.slice(0, 4)) await submitFrom(f, reader);
  const finalTwo = publications.slice(4);
  const raced = await Promise.allSettled(finalTwo.map(f => submitFrom(f, reader)));
  const lost = raced.findIndex(result => result.status === 'rejected');
  assert.equal(raced.filter(result => result.status === 'fulfilled').length, 1);
  assert(raced[lost].reason instanceof Refusal && [409, 429].includes(raced[lost].reason.status));
  const paused = publications[0];
  const full = e => e instanceof Refusal && [409, 429].includes(e.status);
  await ownerWrite(paused.api + '/intake', {operation_id: randomUUID(), enabled: false, expected_version: 1});
  await assert.rejects(submitFrom(finalTwo[lost], reader), full, 'pausing a queue preserves its undecided reservation');
  await ownerWrite(paused.api + '/intake', {operation_id: randomUUID(), enabled: true, expected_version: 2});
  await assert.rejects(submitFrom(finalTwo[lost], reader), full, 'reopening cannot expose a sixth pending offer');
  await ownerWrite(publications[0].work + '/public-requests/revoke', {publication_id: publications[0].publicationId});
  await submitFrom(finalTwo[lost], reader);
  assert.equal((await db.prepare(`SELECT count(*) AS n FROM web_planning_request_application
    WHERE applicant_hash=? AND decision IS NULL AND invalidated_at IS NULL`).bind(hash(reader)).first()).n, 5);
  passed('applications: one principal can have five live undecided offers; pauses preserve the count across reopening, and permanent withdrawal releases exactly one place');
}
