import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { headBinding } from '../apps/web_planning/src/contract.ts';
import { prepareReturnDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { checkEmailApprovalWithdrawal } from './web-planning-application-races.mjs';
import { checkAgentOffer } from './web-planning-agent-offer-checks.mjs';

function file(name, text) {
  const bytes = Buffer.from(text);
  return { name, media_type: 'text/plain', bytes: bytes.length,
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'), data: bytes.toString('base64') };
}

async function read(response, expected = 200) {
  const raw = await response.text();
  assert.equal(response.status, expected, response.url + ' ' + raw.slice(0, 260));
  return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(raw) : raw;
}

// Open each page with just its own ingress identity. Write credentials must
// come from that page; nothing is copied across origins or between principals.
export async function sessionAt(server, url, identity, project) {
  const origin = new URL(url).origin;
  const entry = await server.mf.dispatchFetch(url, { headers: identity });
  const html = await read(entry);
  const csrf = html.match(/name="csrf-token" content="([^"]+)"/)?.[1];
  assert(csrf, url + ' must supply its signed-in session token');
  const cookie = [identity.cookie, ...entry.headers.getSetCookie().map(value => value.split(';')[0])].filter(Boolean).join('; ');
  const headers = { ...identity, cookie };
  if (project) headers['x-web-planning-project'] = project.project_id;
  return { html, async request(path, body, expected = 200) {
    const request = body === undefined ? { headers } : {
      method: 'POST', headers: { ...headers, origin, 'content-type': 'application/json', 'x-csrf-token': csrf },
      body: JSON.stringify(body),
    };
    return read(await server.mf.dispatchFetch(new URL(path, origin).href, request), expected);
  } };
}

export async function checkFirstContributor({ server, beta, publicOrigin, requestOrigin, enterOwnerHost, enterApplicantHost, emailApplicantLogin, emailBindings, agent, submitListing, passed, secondProject=false }) {
  const { project, saved } = beta;
  const scope = { workspace_id: project.workspace_id, project_id: project.project_id };
  const work = '/api/work/' + saved.work_id;
  const pub = work + '/public-requests';
  const managePage = '/publications/' + project.project_id + '/' + saved.work_id;
  const author = cookie => sessionAt(server, publicOrigin + managePage, { cookie }, project);
  const owner = await author(beta.session.cookies);
  const publicRead = async path => read(await server.mf.dispatchFetch(new URL(path, publicOrigin).href));
  assert.match(beta.session.html, /id="manage-publication"/);
  assert.match(owner.html, /id="preview"/);
  assert.match(owner.html, /id="confirm-publication"/);
  await read(await server.mf.dispatchFetch(publicOrigin + '/publications.js', { headers: { cookie: beta.session.cookies } }));

  const originalBytes = 'Garden count: eight rows.\r\n';
  const source = await owner.request(work + '/exchanges/save', {
    ...scope, kind: 'request', basis: null, expected: headBinding(saved), request_key: randomUUID(),
    message: 'PRIVATE_AUTHOR_CONTEXT', next_action: 'Check the public notebook.',
    files: [file('count.txt', originalBytes), file('owner-only.txt', 'PRIVATE_COSTS')],
  });
  const exchanges = await owner.request(work + '/exchanges');
  const request = exchanges.items.find(item => item.kind === 'request');
  assert.deepEqual(request.ref, source.item.ref);
  const grants = async () => (await owner.request(work + '/participation')).grants;
  assert.deepEqual(await grants(), []);

  const id = randomUUID();
  const management = pub + '/' + id + '/applications';
  const name = secondProject ? 'Email applicant orchard' : emailApplicantLogin ? 'Email applicant garden' : 'First contributor garden';
  const summary = { project: 'Garden count', title: secondProject ? name : 'Check an observation count · École ＣＳＶ', purpose: 'Publish a checked count.',
    need: 'One independent recalculation · SÃO.', reason: 'The totals will be reused.', evidence: 'One bounded observation sample.',
    expected_return: 'Return a plain text result.', checking_use: 'The project owner checks the result before using it.' };
  const selection = { ...scope, publication_id: id, request: request.ref, expected: exchanges.head, grant_id: null,
    summary, expires: Date.now() + 3_600_000, confirm: 'publish-selected-request' };
  await owner.request(pub + '/create', { ...selection, confirm: '' }, 422);
  await owner.request(pub + '/create', { ...selection, expected: headBinding(saved) }, 409);
  assert.equal((await owner.request(pub + '/resolve', { ...scope, publication_id: id })).outcome, 'unknown');
  const created = await owner.request(pub + '/create', selection);
  assert.equal(created.id, id);
  assert.equal((await owner.request(pub + '/create', selection)).id, id);
  assert.deepEqual(await grants(), []);
  if (emailApplicantLogin) {
    assert.equal(created.link, publicOrigin + '/public-requests/' + id);
    const unlisted = await publicRead(created.link + '.json');
    assert.deepEqual(unlisted.summary, summary);
    assert.equal(unlisted.intake, undefined);
  }

  const listing = { name, purpose: summary.purpose, keywords: 'garden count',
    result_url: '/research/openrefine-recipes', publication_id: id };
  await submitListing(beta, id, listing);
  const browse = (open = true) => '/public-projects.json?' + new URLSearchParams({ q: listing.name, ...(open ? { open: '1' } : {}) });
  assert.deepEqual((await publicRead(browse())).projects, []);
  const intake = async (enabled, expected_version) => owner.request(management + '/intake',
    { ...scope, enabled, expected_version, operation_id: randomUUID() });
  const byTitle = async (q=secondProject ? summary.need : summary.title) => (await publicRead('/explore.json?' + new URLSearchParams({ q }))).directory.projects
    .filter(project => project.name === listing.name);
  assert.deepEqual(await byTitle(), []);
  const opened = await intake(true, 0);
  assert.equal((await byTitle())[0]?.request_url, '/public-requests/' + id);
  assert.equal((await byTitle(secondProject ? 'são' : 'école csv'))[0]?.request_url, '/public-requests/' + id);
  if (!secondProject) assert.deepEqual(await byTitle('são'), [], 'do not search a need hidden behind a distinct title');
  const [listed] = (await publicRead(browse())).projects;
  assert.equal(listed.name, listing.name);
  if (emailApplicantLogin) {
    const entry = await publicRead('/public-entry.json');
    assert.equal(entry.requester_enrollment.status, 'paused');
    assert.equal(entry.open_requests.status, 'open');
    assert((await publicRead('/')).includes(entry.open_requests.message));
  }
  const directory = await publicRead(browse().replace('.json', ''));
  assert(directory.includes(listed.request_url));
  const publicPage = await publicRead(listed.request_url);
  const projection = await publicRead(listed.request_url + '.json');
  assert.equal(projection.schema, 'augnes.public-request.v2');
  assert.deepEqual(projection.summary, summary);
  assert.equal(projection.reply, null);
  assert.equal(projection.intake.sign_in, emailApplicantLogin ? 'verified_email' : 'configured_account');
  assert.equal(projection.intake.requester_seat_required, false);
  assert.deepEqual(projection.intake.shared_with_owner, ['offer', 'verified_email']);
  assert(publicPage.includes(emailApplicantLogin ? 'your verified email' : 'an account accepted by the linked application page'));
  assert(publicPage.includes('shares your offer and verified email with the project owner'));
  const applyUrl = projection.intake.url;
  assert.equal(applyUrl, requestOrigin + '/apply/' + id);
  assert(publicPage.includes(applyUrl));
  for (const material of [publicPage, JSON.stringify(projection), directory])
    for (const value of ['PRIVATE_', 'owner-only.txt', 'count.txt', beta.email, '/participate/'])
      assert(!material.includes(value), 'the public view omitted ' + value);
  passed('first contributor: a self-enrolled requester confirms a current grantless brief; only its accepting listing exposes a verified application link in HTML and JSON');

  const applicantHost = emailApplicantLogin ? enterOwnerHost : enterApplicantHost;
  await applicantHost();
  const sessions = new Map();
  async function identity(email, fresh = false) {
    if (!emailApplicantLogin) return { 'oai-authenticated-user-email': email };
    const previous = sessions.get(email);
    if (previous && !fresh) return { cookie: previous };
    const cookie = await emailApplicantLogin(email, new URL(applyUrl).pathname);
    assert.notEqual(cookie, previous);
    sessions.set(email, cookie);
    return { cookie };
  }
  const approvedEmail = 'volunteer-one@example.test', declinedEmail = 'volunteer-two@example.test', stranger = 'observer@example.test';
  const asApplicant = async (email, fresh) => sessionAt(server, applyUrl, await identity(email, fresh));
  const api = '/api/applications/' + id;
  const denied = async (url, email) => {
    const response = await server.mf.dispatchFetch(url, { headers: email ? await identity(email) : {} });
    await read(response, 403);
  };
  if (emailApplicantLogin) {
    const signIn = await publicRead(applyUrl);
    assert(signIn.includes('No project or invitation is required') && signIn.includes('email you applied with'));
    for (const field of [summary.project,summary.title,summary.need,'href="/public-requests/'+id+'"'])
      assert(signIn.includes(field),field);
    for (const value of ['PRIVATE_', 'owner-only.txt', 'count.txt', beta.email, '/participate/'])
      assert(!signIn.includes(value), 'applicant sign-in omitted ' + value);
    assert((await publicRead('/account/overview')).includes('email you applied with'));
    const unsigned = await server.mf.dispatchFetch(requestOrigin + api, {
      headers: { 'oai-authenticated-user-email': approvedEmail },
    });
    await read(unsigned, 401);
    const headers = await identity(approvedEmail);
    for (const asset of ['/client.js', '/style.css'])
      await read(await server.mf.dispatchFetch(requestOrigin + api + asset, { headers }));
    const unsignedWrite = await server.mf.dispatchFetch(requestOrigin + api + '/apply', {
      method: 'POST', headers: { ...headers, origin: requestOrigin, 'content-type': 'application/json' }, body: '{}',
    });
    await read(unsignedWrite, 403);
  } else {
    await denied(applyUrl);
  }
  async function offer(email, text) {
    const client = await asApplicant(email);
    const before = await client.request(api);
    assert.equal(before.available, true);
    const body = { operation_id: randomUUID(), publication_fingerprint: before.publication_fingerprint, offer: text };
    const pending = (await client.request(api + '/apply', body)).application;
    assert.equal(pending.status, 'pending');
    assert.equal(pending.grant_url, null);
    assert.deepEqual((await (await asApplicant(email, true)).request(api)).application, pending);
    return pending;
  }
  const applicationLink = 'href="/apply/' + id + '"';
  const history = async (email, suffix='') => (await asApplicant(email)).request('/account/overview'+suffix);
  const accepted = await offer(approvedEmail, 'I can independently count the rows.');
  if (emailApplicantLogin) {
    const applicant = await asApplicant(approvedEmail);
    const page = await history(approvedEmail);
    assert(page.includes(applicationLink+'>'+summary.title+'</a>') && page.includes('Awaiting the owner’s decision'));
    assert(applicant.html.includes('href="/account/overview#applications"'));
    assert(!(await history(stranger)).includes(applicationLink));
    assert(!JSON.stringify(await applicant.request('/api/account/overview')).includes(id));
    assert(!(await history(approvedEmail,'?applications_after='+id)).includes(applicationLink));
    assert(!(await history(approvedEmail,'?section=requests&cursor='+id)).includes('id="applications"'),
      'paging file requests must not prepend applications again');
    await applicant.request('/account/overview?applications_after='+id+'&section=shared',undefined,422);
    await applicant.request('/api/account/overview?applications_after='+id,undefined,422);
    assert(!page.includes(approvedEmail) && !page.includes('I can independently count the rows.'));
  }
  const refused = await offer(declinedEmail, 'I can also review the count.');
  assert.equal((await (await asApplicant(stranger)).request(api)).application, null);
  for (const email of [approvedEmail, declinedEmail, stranger]) {
    await denied(requestOrigin + work, email);
    await denied(requestOrigin + request.files[0].download, email);
    await denied(requestOrigin + management, email);
  }

  await enterOwnerHost();
  const displayed = await owner.request(work);
  const pending = await owner.request(work + '/archive', { ...scope, archived: true,
    expected: headBinding(displayed.saved), expected_version: displayed.lifecycle_version }, 409);
  assert.equal(pending.error, 'beta_archive_blocked');
  assert.deepEqual(pending.blockers.sort(), ['application', 'public_request']);
  const queue = await owner.request(management);
  assert.deepEqual(queue.applications.map(a => a.applicant).sort(), [approvedEmail, declinedEmail].sort());
  assert.deepEqual(await grants(), []);
  const checkClosedAgent = agent && await checkAgentOffer({ server, publicOrigin, brief: created.link, publicationId: id,
    management, scope, owner, grants, privateFile: request.files[0].download, enterOwnerHost, publicRead, agent, passed });
  const declineOperation = {
    ...scope, application_id: refused.id, operation_id: randomUUID(), decision: 'decline',
  };
  const decline = await owner.request(management + '/decide', declineOperation);
  assert.equal(decline.status, 'declined');
  assert.deepEqual(await grants(), []);
  const approval = { ...scope, application_id: accepted.id, operation_id: randomUUID(), decision: 'approve',
    indices: [0], expires: Date.now() + 3_600_000, brief: 'Recount the selected rows.', next_action: 'Return the counted total.' };
  if (emailApplicantLogin) {
    await checkEmailApprovalWithdrawal(server.db, emailBindings, beta, id, approval);
    passed('first contributor: losing the enrolled owner immediately before approval leaves the offer undecided and issues no grant');
  }
  // The same project owner may also be admitted to the private ingress. An
  // incomplete beta restore must keep its grant budget in force there, too.
  if (!emailApplicantLogin) {
    await enterApplicantHost({ PROJECT_ADMITTED_EMAILS: JSON.stringify([beta.email]), PUBLIC_BETA_MODE: '' });
    const privateOwner = await sessionAt(server, requestOrigin + managePage, await identity(beta.email), project);
    const trigger = await server.db.prepare("SELECT sql FROM sqlite_master WHERE name='web_planning_beta_grant_quota'").first();
    await server.db.prepare('DROP TRIGGER web_planning_beta_grant_quota').run();
    try {
      const blocked = await privateOwner.request(management + '/decide', approval, 503);
      assert.equal(blocked.error, 'beta_grant_quota_unavailable');
      const { application_id, operation_id } = approval;
      const unresolved = await privateOwner.request(management + '/resolve', { ...scope, application_id, operation_id });
      assert.equal(unresolved.outcome, 'unknown');
      assert.equal((await privateOwner.request(management + '/decide', declineOperation)).status, 'declined');
      assert.deepEqual((await privateOwner.request(work + '/participation')).grants, []);
    } finally {
      await server.db.prepare(trigger.sql).run();
    }
    await enterOwnerHost();
  }
  const issued = () => server.db.prepare(`SELECT u.issued_count FROM web_planning_beta_usage u
    JOIN web_planning_beta_portfolio p USING(workspace_id,principal_hash)
    WHERE p.workspace_id=? AND p.project_id=?`).bind(scope.workspace_id, scope.project_id).first('issued_count');
  const before = await issued();
  if (secondProject) {
    await server.db.prepare(`INSERT INTO web_planning_beta_policy
      SELECT 'reduced',projects,works,1,0,active_grants,issued_grants,daily_projects,daily_works
      FROM web_planning_beta_policy WHERE profile='free'`).run();
    await server.db.prepare("UPDATE web_planning_beta_default SET profile='reduced'").run();
    try {
      const denied = await owner.request(management + '/decide', approval, 409);
      assert.equal(denied.error, 'beta_storage_limit');
      const { application_id, operation_id } = approval;
      assert.equal((await owner.request(management + '/resolve', { ...scope, application_id, operation_id })).outcome, 'unknown');
      assert.deepEqual(await grants(), []);
      assert.equal(await issued(), before);
    } finally {
      await server.db.prepare("UPDATE web_planning_beta_default SET profile='free'").run();
    }
  }
  const decision = await owner.request(management + '/decide', approval);
  assert.equal((await owner.request(management + '/decide', approval)).grant_id, decision.grant_id);
  assert.equal(await issued(), before + 1);
  assert.deepEqual((await grants()).map(g => [g.id, g.recipient, g.expires]), [[decision.grant_id, approvedEmail, approval.expires]]);
  await enterOwnerHost({ PUBLIC_PROJECT_DIRECTORY_MODE: '' });
  const directoryOff = await server.mf.dispatchFetch(publicOrigin + '/public-projects.json');
  assert([401, 403, 404].includes(directoryOff.status), 'directory disabled, HTTP ' + directoryOff.status);
  assert(!(await directoryOff.text()).includes(listing.name));
  const authenticatedEditor = await read(await server.mf.dispatchFetch(publicOrigin + '/?project=' + project.project_id,
    { headers: { cookie: beta.session.cookies } }));
  assert.match(authenticatedEditor, /id="manage-publication"/);
  const offlineDirectoryOwner = await author(beta.session.cookies);
  await offlineDirectoryOwner.request(pub + '/create', { ...selection, publication_id: randomUUID() }, 409);
  await offlineDirectoryOwner.request(management + '/intake', {
    ...scope, enabled: false, expected_version: opened.version, operation_id: randomUUID(),
  });
  await enterOwnerHost();
  assert.deepEqual((await publicRead(browse())).projects, []);
  const [resultOnly] = (await publicRead(browse(false))).projects;
  assert.equal(resultOnly.result_url, listing.result_url);
  assert.equal(resultOnly.request_url, null);

  if (emailApplicantLogin) {
    const closed = await publicRead(created.link + '.json');
    assert.deepEqual(closed.summary, summary);
    assert.equal(closed.intake, undefined);
    assert.deepEqual(await byTitle(),[]);
    const reading = await publicRead(created.link);
    assert(reading.includes(applicationLink) && !reading.includes('id="request-apply"'));
    for (const [email, state] of [[approvedEmail, 'Offer approved'], [declinedEmail, 'Offer declined']]) {
      const page = await history(email);
      assert(page.includes(applicationLink+'>'+summary.title+'</a>') && page.includes(state));
    }
    assert(!(await history(stranger)).includes(applicationLink));
    if (checkClosedAgent) await checkClosedAgent();
  }
  await applicantHost();
  const approved = (await (await asApplicant(approvedEmail, true)).request(api)).application;
  assert.equal(approved.status, 'approved');
  const grantUrl = new URL(approved.grant_url);
  assert.equal(grantUrl.href, requestOrigin + '/participate/' + decision.grant_id);
  const declined = (await (await asApplicant(declinedEmail)).request(api)).application;
  assert.equal(declined.status, 'declined');
  assert.equal(declined.grant_url, null);
  const grantApi = '/api/participation/' + decision.grant_id;
  const contributor = await sessionAt(server, grantUrl.href, await identity(approvedEmail));
  const view = await contributor.request(grantApi);
  assert.equal(view.items[0].message, approval.brief);
  assert.deepEqual(view.items[0].files.map(f => f.name), ['count.txt']);
  const download = view.items[0].files[0].download;
  assert.equal(await contributor.request(download), originalBytes);
  await contributor.request(download.replace(/0$/, '1'), undefined, 403);
  for (const email of [declinedEmail, stranger]) {
    await denied(grantUrl.href, email);
    await denied(requestOrigin + download, email);
  }
  const resultBytes = 'Independently verified: eight rows.\r\n';
  const body = { ...scope, kind: 'return', basis: view.items[0].ref, expected: view.head, request_key: randomUUID(),
    message: 'Recalculation complete.', next_action: 'Check and record the total.', files: [file('checked.txt', resultBytes)] };
  const returned = await contributor.request(grantApi + '/save', body);
  assert.equal((await contributor.request(grantApi + '/resolve', body)).item.ref.fingerprint, returned.item.ref.fingerprint);
  passed('first contributor: two isolated applicants recover their own status; only explicit approval grants selected bytes and one attributable return, including after intake closes');

  await enterOwnerHost();
  const freshCookie = await beta.login();
  assert.notEqual(freshCookie, beta.session.cookies);
  const fresh = await author(freshCookie);
  const ownerApi = (path, body) => fresh.request(path, body === undefined ? undefined : { ...scope, ...body });
  const inspected = await ownerApi(work + '/inspect-return', { returned: returned.item.ref, index: 0, after: null });
  assert.equal(inspected.decisions.length, 0);
  const prepared = await prepareReturnDraft(ownerApi, inspected.selection, {
    decision: 'unchanged', name: 'checked-result.txt', rationale: 'Compared the returned total with the source.',
    reported_check: 'Read the selected return.', limits: 'One sample.', next_action: 'Use the checked result.',
  }, { goal: 'Keep the checked garden count' });
  await ownerApi('/api/work/' + prepared.work_id + '/save', prepared.body);
  const checked = await ownerApi(work + '/inspect-return', { returned: returned.item.ref, index: 0, after: null });
  assert.equal(checked.decisions[0].decision, 'unchanged');
  assert.equal(await ownerApi(checked.decisions[0].download), resultBytes);
  await ownerApi(pub + '/revoke', { publication_id: id });
  await ownerApi(work + '/participation/revoke', { grant_id: decision.grant_id });
  if (emailApplicantLogin) {
    assert.deepEqual(await publicRead(created.link + '.json'), { schema: 'augnes.public-request.v2', id, status: 'withdrawn', available: false });
    const retired = await history(approvedEmail);
    assert(retired.includes(applicationLink) && !retired.includes(summary.title));
    const retiredSignIn = await publicRead(applyUrl);
    assert(retiredSignIn.includes('/auth/login?next='+encodeURIComponent('/apply/'+id)));
    for (const field of [summary.project,summary.title,summary.need,'class="application-context"'])
      assert(!retiredSignIn.includes(field),'withdrawn request omitted from sign-in');
    assert(!(await publicRead(created.link)).includes(applicationLink));
  }
  await applicantHost();
  assert.equal((await (await asApplicant(approvedEmail)).request(api)).application.grant_url, null);
  await denied(requestOrigin + download, approvedEmail);
  passed('first contributor: a new owner login records checked use of the exact returned bytes; publication withdrawal and recipient revocation remain available');
}
