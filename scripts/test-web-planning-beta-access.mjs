import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { betaSchemaReady } from '../apps/web_planning/src/beta-enrollment.ts';
import { hash, headBinding } from '../apps/web_planning/src/contract.ts';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { checkBetaFileRequestPages } from './web-planning-beta-file-requests-checks.mjs';
import { advancedClock } from './web-planning-history-checks.mjs';
import { accessSimulation, migrationPrefix, startLocal } from './web-planning-local-runtime.mjs';
import { projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';

const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
if (!root) throw new Error('owned_test_root_required');
const origin = 'https://recipient.example.test';
const admittedEmail = 'private-author@example.test';
const controls = { PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'open', BETA_AUTHOR_LIMIT: '3' };
const privateBindings = {
  PROJECT_ENTRY_MODE: 'admitted-private-v1', PROJECT_ADMITTED_EMAILS: JSON.stringify([admittedEmail]),
  PARTICIPATION_MODE: 'verified-recipient-v1', PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1', PUBLIC_RECIPIENT_ORIGIN: origin,
};
const cookiePair = header => header.split(';')[0];
const welcomeHeading = /<h1\b[^>]*\bclass="workspace-welcome-title"/;
const compactHeading = /<h1>Your workspace<\/h1>/;
const workspaceCookie = response => response.headers.getSetCookie().find(value => value.startsWith('__Host-augnes_workspace_'));

// Follow the real WorkOS SDK authorization and callback. Only the provider is a fixture.
function publicClient(server, provider) {
  const send = (route, cookie = '', init = {}) => server.mf.dispatchFetch(origin + route, {
    redirect: 'manual', ...init, headers: { ...(cookie ? { cookie } : {}), ...init.headers },
  });
  async function begin(destination, location) {
    const route = destination === '/' ? '/auth/login' : '/auth/login?next=' + encodeURIComponent(destination);
    return send(route, '', { method:'POST', headers:{origin}, body:location ? new URLSearchParams({location}) : undefined });
  }
  async function finish(start, email, verifier = start) {
    assert.equal(start.status, 303);
    const auth = new URL(start.headers.get('location'));
    const code = provider.issue(auth.searchParams.get('code_challenge'), email);
    return send('/auth/callback?' + new URLSearchParams({ state: auth.searchParams.get('state'), code }),
      cookiePair(verifier.headers.getSetCookie()[0]));
  }
  async function login(email, destination = '/', location = '') {
    const start = await begin(destination, location);
    const callback = await finish(start, email);
    assert.equal(callback.status, 303);
    assert.equal(callback.headers.get('location'), destination + location);
    const session = callback.headers.getSetCookie().find(value => value.startsWith('__Host-augnes-recipient='));
    assert(session, 'a verified callback must issue a public session');
    return [session, workspaceCookie(callback)].filter(Boolean).map(cookiePair).join('; ');
  }
  async function joinForm(session) {
    const response = await send('/', session);
    assert.equal(response.status, 200);
    const html = await response.text();
    const form = html.match(/<form\b[^>]*\bid="beta-enroll"[^>]*>[\s\S]*?<\/form>/)?.[0];
    assert(form?.includes('action="/beta/enroll"'), 'a newcomer can explicitly join the beta');
    const hidden = form.match(/<input\b[^>]*\bname="csrf"[^>]*>/)?.[0];
    const token = hidden?.match(/\bvalue="([^"]+)"/)?.[1];
    assert(token, 'the form carries its signed CSRF value');
    const cookies = [session, ...response.headers.getSetCookie().map(cookiePair)].join('; ');
    return () => send('/beta/enroll', cookies, { method: 'POST', headers: {
      origin, 'content-type': 'application/x-www-form-urlencoded',
    }, body: new URLSearchParams({ csrf: token }).toString() });
  }
  async function projectSessionFor(session, project) {
    const selection = project ? { 'x-web-planning-project': project.project_id } : {};
    const entry = await send(project ? '/?project=' + project.project_id : '/projects', session);
    assert.equal(entry.status, 200);
    const csrf = (await entry.text()).match(/name="csrf-token" content="([^"]+)"/)?.[1];
    assert(csrf, 'project entry must issue a write token');
    const cookies = [session, ...entry.headers.getSetCookie().map(cookiePair)].join('; ');
    return { async request(route, body) {
      const init = body === undefined ? { headers: selection } : { method: 'POST', headers: {
        ...selection, origin, 'content-type': 'application/json', 'x-csrf-token': csrf,
      }, body: JSON.stringify({ ...(project ? { workspace_id: project.workspace_id, project_id: project.project_id } : {}), ...body }) };
      const response = await send(route, cookies, init);
      assert.match(response.headers.get('cache-control'), /no-store/);
      return { status: response.status, data: await response.json() };
    } };
  }
  return { send, begin, finish, login, joinForm, projectSessionFor };
}

async function checkWorkspaceFromPublicResult(send, login, existingSession) {
  const result = await send('/research/openrefine-recipes');
  assert.equal(result.status, 200);
  assert(!result.headers.has('Set-Cookie'), 'reading public evidence has no visitor preference');
  const workspace = (await result.text()).match(/<a\b[^>]*href="([^"]+)"[^>]*>Workspace<\/a>/)?.[1];
  assert(workspace, 'a reader can enter Workspace from a public result');
  const signIn = await (await send(workspace)).text();
  assert(signIn.includes('action="/auth/login?next=' + encodeURIComponent(workspace) + '"'));
  const newSession = await login('public-research-reader@example.test', workspace);
  const direct = await send(workspace, existingSession);
  assert.match(await direct.text(), compactHeading);
  const marker = workspaceCookie(direct);
  assert(marker);
  for (const session of [newSession, existingSession + '; ' + cookiePair(marker)]) {
    assert.match(await (await send('/', session)).text(), compactHeading,
      'returning from a public result keeps the workspace compact');
  }
}

function file(name, text) {
  const bytes = Buffer.from(text);
  return { name, bytes: bytes.length, media_type: 'text/plain', digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'), data: bytes.toString('base64') };
}

async function namedRequest(author, saved, recipient, brief) {
  const route = '/api/work/' + saved.work_id;
  const request = await projectOk(author, route + '/exchanges/save', { kind: 'request', basis: null, expected: headBinding(saved),
    request_key: randomUUID(), message: 'Review the notice.', next_action: 'Return a correction.',
    files: [file('notice.txt', 'Workshop at 18:30.\n'), file('owner-only.txt', 'Keep with requester.\n')] });
  const grant = await projectOk(author, route + '/participation/create', { grant_id: randomUUID(), request: request.item.ref,
    expected: request.head, recipient, brief, next_action: 'Return the notice.', indices: [0], expires: Date.now() + 3_600_000 });
  return { grant, request, route };
}

async function checkSharedHomeWithBetaUnavailable(send, session, continued, grant) {
  for (const route of ['/', '/projects']) {
    const home = await send(route, session);
    assert.equal(home.status, 200, route);
    const html = await home.text();
    assert(html.includes('/continue/' + continued.id), route + ' must retain the existing shared work');
    assert(!html.includes('id="beta-enroll"') && !html.includes('id="file-requests"') && !html.includes('/participate/' + grant.id));
  }
  assert.equal((await send('/api/continuation/' + continued.id, session)).status, 200);
  for (const route of ['/api/projects', '/file-requests', '/api/participation/' + grant.id]) {
    assert.equal((await send(route, session)).status, 404, route);
  }
  const join = await send('/beta/enroll', session, { method: 'POST',
    headers: { origin, 'content-type': 'application/x-www-form-urlencoded' }, body: 'csrf=unavailable' });
  assert.equal(join.status, 404);
  const invite = await send('/api/work/' + grant.disclosure.request.work_id + '/participation/create', session, { method: 'POST',
    headers: { origin, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(invite.status, 404);
}

async function checkBeforeBetaMigration(privateCode, publicCode) {
  const migrationsFolder = await migrationPrefix(root, 12);
  const old = await startLocal({ root: path.join(root, 'beta-access-through-0012'), direct: true,
    code: privateCode, bindings: privateBindings, migrationsFolder });
  try {
    assert.equal(await betaSchemaReady(old.db), false);
    const project = await projectOk(await projectSession(old, 'A'), '/api/projects', projectInput('Pre-beta requester'));
    const author = await projectSession(old, 'A', project.project);
    const legacy = await namedRequest(author, project.saved, admittedEmail, 'Previously shared file');
    const continued = await projectOk(author, legacy.route + '/continuation/create', { grant_id: randomUUID(),
      recipient: admittedEmail, expected: legacy.request.head, obligation: 'Review the existing notice',
      expires: Date.now() + 3_600_000, max_updates: 0, confirm: 'share-this-work-history' });

    // The flag may be rolled out to a private Worker before its shared D1 migrates.
    await old.setOptions({ bindings: { ...old.env, ...controls } });
    const freshOwner = await projectSession(old, 'A', project.project);
    const added = await projectOk(freshOwner, legacy.route + '/participation/create', { grant_id: randomUUID(),
      request: legacy.request.item.ref, expected: legacy.request.head, recipient: admittedEmail, brief: 'Read the selected notice',
      next_action: 'Check the time.', indices: [0], expires: Date.now() + 3_600_000 });
    const list = await projectOk(freshOwner, legacy.route + '/participation');
    assert.deepEqual(list.grants.map(g => g.id).sort(), [legacy.grant.id, added.id].sort());
    for (const g of list.grants) assert.equal(g.link, old.env.APP_ORIGIN + '/participate/' + g.id);
    assert.equal(added.link, old.env.APP_ORIGIN + '/participate/' + added.id);
    const revoked = await projectOk(freshOwner, legacy.route + '/participation/revoke', { grant_id: added.id });
    assert(revoked.revoked_at);
    assert.equal(revoked.link, added.link);
    await old.setOptions({ access: { ...accessSimulation, identity: { email: admittedEmail } } });
    assert.equal((await old.mf.dispatchFetch(legacy.grant.link)).status, 200);
    assert.equal((await old.mf.dispatchFetch(added.link)).status, 403);

    const provider = fixtureProvider();
    await old.setOptions({ script: publicCode, access: undefined, bindings: { ...old.env, ...controls, APP_ORIGIN: origin,
      WORKOS_CLIENT_ID: fixtureClientId, WORKOS_ISSUER: fixtureIssuer, WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID() },
      outboundService: request => provider.fetch(request) });
    const { send, login } = publicClient(old, provider);
    await checkSharedHomeWithBetaUnavailable(send, await login(admittedEmail), continued, legacy.grant);
    console.log('beta access: before 0013, shared home and continuation work, private invitations can be issued, listed and revoked, and beta access is closed');
  } finally {
    await old.close();
  }
}

const artifact = path.join(root, 'beta-access-public');
await buildCloudflarePlanning(artifact, { recipient: true });
const publicCode = await readFile(path.join(artifact, 'worker.js'), 'utf8');
const server = await startLocal({ root: path.join(root, 'beta-access-store'), direct: true, bindings: privateBindings });
try {
  const provider = fixtureProvider();
  const publicBindings = { ...server.env, APP_ORIGIN: origin, WORKOS_CLIENT_ID: fixtureClientId, WORKOS_ISSUER: fixtureIssuer,
    WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID() };
  const usePublic = (beta = {}, bindings = publicBindings) => server.setOptions({ script: publicCode, access: undefined,
    bindings: { ...bindings, ...beta }, outboundService: request => provider.fetch(request) });
  const usePrivate = (email, beta = {}) => server.setOptions({ script: server.code, bindings: { ...server.env, ...beta },
    access: { ...accessSimulation, identity: { email } } });
  const { send, begin, finish, login, joinForm, projectSessionFor } = publicClient(server, provider);
  const countMembers = async () => (await server.db.prepare('SELECT count(*) AS n FROM web_planning_beta_author WHERE workspace_id=?')
    .bind(server.env.WORKSPACE_ID).first()).n;
  const ownerEmail = server.env.OWNER_EMAIL;
  assert.equal((await server.mf.dispatchFetch(server.env.APP_ORIGIN + '/?project=' + server.env.PROJECT_ID)).status, 200);
  const privateInput = projectInput('Legacy requester');
  const privateOwner = await projectOk(await projectSession(server, 'A'), '/api/projects', privateInput);
  const privateSession = await projectSession(server, 'A', privateOwner.project);
  const legacy = await namedRequest(privateSession, privateOwner.saved, admittedEmail, 'Legacy file invitation');
  assert.equal(new URL(legacy.grant.link).origin, server.env.APP_ORIGIN);
  const continued = await projectOk(privateSession, legacy.route + '/continuation/create', { grant_id: randomUUID(),
    recipient: admittedEmail, expected: legacy.request.head, obligation: 'Read the workshop update', expires: Date.now() + 3_600_000,
    max_updates: 0, confirm: 'share-this-work-history' });
  await usePrivate(admittedEmail);
  const privateAuthor = await projectOk(await projectSession(server, 'A'), '/api/projects', projectInput('Legacy author'));
  assert.equal((await server.mf.dispatchFetch(legacy.grant.link)).status, 200, 'a previously issued private link remains usable at its original ingress');

  await usePublic();
  const owner = await login(ownerEmail), admitted = await login(admittedEmail);
  const oldHome = await send('/', owner);
  assert.equal(oldHome.status, 200); assert.doesNotMatch(await oldHome.text(), /id="beta-enroll"/);
  assert.equal((await send('/api/projects', owner)).status, 404);
  assert.equal((await send('/api/continuation/' + continued.id, admitted)).status, 200);
  assert.equal((await send('/api/participation/' + legacy.grant.id, admitted)).status, 404);

  assert.equal(await betaSchemaReady(server.db), true);
  const withoutPublicFiles = { ...publicBindings };
  delete withoutPublicFiles.PARTICIPATION_MODE;
  await usePublic(controls, withoutPublicFiles);
  await checkSharedHomeWithBetaUnavailable(send, admitted, continued, legacy.grant);
  assert.equal(await countMembers(), 0);
  console.log('beta access: missing public file participation preserves the existing shared home and continuation, enrollment stays closed');

  await usePublic(controls);
  const savedForm = await joinForm(admitted);
  await usePublic({ ...controls, PUBLIC_RECIPIENT_ORIGIN: 'https://different-recipient.example.test' });
  const misconfiguredHome = await send('/', admitted);
  assert.equal(misconfiguredHome.status, 200);
  const misconfiguredHtml = await misconfiguredHome.text();
  assert.match(misconfiguredHtml, /paused/i);
  assert(!misconfiguredHtml.includes('id="beta-enroll"') && misconfiguredHtml.includes('/continue/' + continued.id));
  const pausedForm = await savedForm();
  assert.equal(pausedForm.status, 409);
  const pausedFormHtml = await pausedForm.text();
  assert.match(pausedFormHtml, /paused/i);
  assert(pausedFormHtml.includes('/continue/' + continued.id));
  assert.equal(await countMembers(), 0);
  console.log('beta access: a mismatched recipient origin pauses enrollment; a previously open form retains shared work and spends no seat');

  await usePublic(controls);
  const first = await joinForm(owner);
  const repeat = await Promise.all([first(), first()]);
  assert.deepEqual(repeat.map(r => r.status), [303, 303]);
  assert(repeat.every(r => r.headers.get('location') === '/projects'));
  assert.equal(await countMembers(), 1);
  assert.equal((await (await joinForm(admitted))()).status, 303);
  const candidates = ['first-newcomer@example.test', 'second-newcomer@example.test'];
  const sessions = await Promise.all(candidates.map(email => login(email)));
  await checkWorkspaceFromPublicResult(send, login, sessions[0]);
  const firstWorkspace = await send('/', sessions[0]);
  const firstWorkspaceHtml = await firstWorkspace.text();
  assert.match(firstWorkspaceHtml, welcomeHeading);
  assert(firstWorkspaceHtml.includes('href="/explore"') && firstWorkspaceHtml.includes('id="beta-enroll"'));
  const visit = workspaceCookie(firstWorkspace);
  assert(visit && visit.includes('HttpOnly') && visit.includes('Secure'));
  const firstCookie = cookiePair(visit);
  assert.match(await (await send('/', sessions[0] + '; ' + firstCookie)).text(), compactHeading);
  assert.match(await (await send('/', sessions[1] + '; ' + firstCookie)).text(), welcomeHeading,
    'another verified account on this browser still gets its own first empty workspace');
  assert.match(await (await send('/projects', sessions[0])).text(), compactHeading);
  console.log('beta workspace: first empty visit, separate accounts and a compact return from a public result');
  const forms = await Promise.all(sessions.map(joinForm));
  const claims = await Promise.all(forms.map(submit => submit()));
  assert.deepEqual(claims.map(r => r.status).sort(), [303, 409]);
  const outsideIndex = claims.findIndex(r => r.status === 409);
  const outsideEmail = candidates[outsideIndex];
  assert.match(await claims[outsideIndex].text(), /all requester places are taken|full/i);
  assert.equal(await countMembers(), 3);
  const fullHome = await send('/', await login(outsideEmail));
  assert.match(await fullHome.text(), /all requester places are taken|full/i);
  console.log('beta access: duplicate enrollment, competing last seat and fresh full home');

  for (const [session, oldProject] of [[owner, privateOwner.project], [admitted, privateAuthor.project]]) {
    const account = await projectSessionFor(session);
    const listed = await projectOk(account, '/api/projects');
    assert.deepEqual(listed.projects, [], 'pre-beta projects do not enter the public project list');
    assert.equal((await send('/?project=' + oldProject.project_id, session)).status, 403);
    assert.equal((await send('/?project=' + server.env.PROJECT_ID, session)).status, 403);
  }
  const account = await projectSessionFor(owner);
  // The same person can reuse a creation key at the other ingress. A public
  // acknowledgment belongs to their beta project and first saved work.
  const input = { ...projectInput('Beta requester'), request_key: privateInput.request_key };
  const created = await projectOk(account, '/api/projects', input);
  assert.notEqual(created.project.project_id, privateOwner.project.project_id);
  assert.notEqual(created.saved.work_id, privateOwner.saved.work_id);
  const resumed = await projectOk(account, '/api/projects', input);
  assert.equal(resumed.replayed, true); assert.deepEqual(resumed.project, created.project);
  assert.equal(resumed.saved.fingerprint, created.saved.fingerprint);
  assert.equal((await projectOk(account,'/api/projects')).can_create_project,true);
  assert.deepEqual((await projectOk(account, '/api/projects')).projects, [created.project]);
  const betaWork = await projectSessionFor(owner, created.project);
  const entry = '/?project=' + created.project.project_id;
  const fragment = '#work=' + created.saved.work_id;
  const citation = fragment + '&revision=1&fingerprint=' + created.saved.fingerprint + '&note=' + created.saved.sources[0].source_ref;
  const grantPage = '/continue/' + continued.id;
  const disabled = '/account/connections?cursor=' + encodeURIComponent(hash('cursor'));
  assert.equal((await send(disabled)).status, 401);
  assert.equal((await begin(disabled)).status, 400);
  assert.equal((await send('/api/shared-work?cursor=' + continued.id)).status, 401);
  for (const [path, ref] of [['/projects', fragment], [entry + fragment, ''], [grantPage, fragment],
    [entry, fragment + '&revision=1'], [entry, citation + '&extra=1'], [entry, '//other.example/'],
    [entry, citation.replace('revision=1', 'revision=9999999999999999')], [entry, 'x'.repeat(513)]]) {
    assert.equal((await begin(path, ref)).status, 400);
  }
  const pending = await begin(entry, citation), another = await begin(entry, fragment);
  assert(!pending.headers.get('location').includes(created.saved.work_id));
  const exchanges = provider.codeExchangeCount;
  assert.equal((await finish(pending, ownerEmail, another)).status, 400);
  await server.setOptions({script: advancedClock(publicCode, 1)});
  assert.equal((await finish(pending, ownerEmail)).status, 400);
  assert.equal(provider.codeExchangeCount, exchanges, 'wrong verifier and expired return must not exchange a code');
  await server.setOptions({script: publicCode});
  assert.equal((await send(entry, await login(outsideEmail, entry, citation))).status, 403);
  assert.equal((await send(grantPage, await login(ownerEmail, grantPage, citation))).status, 403);
  const privateRef = '#work=' + privateOwner.saved.work_id;
  const ownSession = await projectSessionFor(await login(ownerEmail, entry, privateRef), created.project);
  assert.equal((await ownSession.request('/api/work/' + privateOwner.saved.work_id)).status, 404);
  const sharedSession = await login(admittedEmail, grantPage, citation);
  assert.equal((await send(grantPage, sharedSession)).status, 200);
  const sharedWork = await (await send('/api/continuation/' + continued.id, sharedSession)).json();
  assert.equal(sharedWork.saved.work_id, privateOwner.saved.work_id, 'a foreign citation cannot change the work selected by a grant');
  console.log('beta access: sign-in references are bound to one unexpired flow and cannot expand project or grant access');
  const current = await namedRequest(betaWork, created.saved, outsideEmail, 'Current beta invitation');
  assert.equal(current.grant.link, origin + '/participate/' + current.grant.id);
  const oldApi = '/api/participation/' + legacy.grant.id;
  assert([403, 404].includes((await send(oldApi, admitted)).status));
  const admittedHome = await send('/', admitted);
  assert.equal(admittedHome.status, 200);
  const shared = await admittedHome.text();
  assert(shared.includes('/continue/' + continued.id));
  assert(shared.includes('data-received-work') && shared.indexOf('/continue/' + continued.id) < shared.indexOf('id="workspace-projects"'),
    'an enrolled author sees received work before their project chooser');
  assert(!shared.includes(legacy.grant.id) && !shared.includes(legacy.grant.disclosure.brief));
  assert.equal((await send('/api/continuation/' + continued.id, admitted)).status, 200);
  const work = await projectOk(betaWork, '/api/project/continuation');
  assert.equal(work.saved.fingerprint, current.request.head.fingerprint);
  console.log('beta access: private owner, admitted project, creation replay, named grant and existing read-only continuation stay separately scoped');

  await usePublic({ ...controls, BETA_ENROLLMENT: 'paused' });
  const newOwner = await login(ownerEmail), newRecipient = await login(outsideEmail, '/participate/' + current.grant.id);
  const pausedHome = await send('/', newRecipient);
  const pausedHtml = await pausedHome.text();
  assert.match(pausedHtml, /paused/i); assert(!pausedHtml.includes('id="beta-enroll"'));
  assert(pausedHtml.includes('/participate/' + current.grant.id), 'existing invitations remain discoverable while enrollment is paused');
  assert(pausedHtml.indexOf('/participate/' + current.grant.id) < pausedHtml.indexOf('id="beta-heading"'));
  assert.match(pausedHtml, compactHeading);
  assert.match(await (await send('/', newOwner)).text(), compactHeading,
    'a requester with an existing project resumes straight into the workspace');
  assert.equal((await projectOk(await projectSessionFor(newOwner), '/api/projects')).projects[0].project_id, created.project.project_id);
  assert.equal((await send('/?project=' + created.project.project_id, newRecipient)).status, 403);
  const publicFile = '/api/participation/' + current.grant.id;
  const listed = await send(publicFile, newRecipient); assert.equal(listed.status, 200);
  const view = await listed.json(); assert.deepEqual(view.items[0].files.map(f => f.name), ['notice.txt']);
  const invite = await send('/participate/' + current.grant.id, newRecipient);
  assert.equal(invite.status,200);
  const csrf = (await invite.text()).match(/name="csrf-token" content="([^"]+)"/)[1];
  const cookies = [newRecipient, ...invite.headers.getSetCookie().map(cookiePair)].join('; ');
  const lookup = {workspace_id:view.workspace_id, project_id:view.project_id, request_key:randomUUID()};
  const lookupStatus = () => send(publicFile + '/return-status', cookies, { method:'POST',
    headers:{origin, 'content-type':'application/json', 'x-csrf-token':csrf}, body:JSON.stringify(lookup) });
  const status = await lookupStatus();
  assert.equal(status.status,200);
  assert.deepEqual(await status.json(),{work_id:view.work_id, request_key:lookup.request_key, outcome:'unknown'});
  const download = view.items[0].files[0].download;
  const original = await send(download, newRecipient); assert.equal(original.status, 200);
  assert.equal(await original.text(), 'Workshop at 18:30.\n');
  const freshAuthor = await projectSessionFor(newOwner, created.project);
  await projectOk(freshAuthor, current.route + '/participation/revoke', { grant_id: current.grant.id });
  assert.equal((await lookupStatus()).status,403);
  assert.equal((await send(publicFile, newRecipient)).status, 403);
  assert.equal((await send(download, newRecipient)).status, 403);
  const afterRevocation = await (await send('/', newRecipient)).text();
  assert(!afterRevocation.includes('/participate/' + current.grant.id));
  assert.match(afterRevocation, compactHeading, 'signing in to a specific invitation already consumed the general opening');
  assert.equal((await send('/api/continuation/' + continued.id, await login(admittedEmail))).status, 200);
  // A larger test policy keeps the 21-grant pagination boundary reachable
  // without relaxing the default or changing limits for another member.
  await server.db.batch([
    server.db.prepare(`INSERT INTO web_planning_beta_policy SELECT 'pagination',projects,works,storage_bytes,reserve_bytes,
      32,issued_grants,daily_projects,daily_works FROM web_planning_beta_policy WHERE profile='free'`),
    server.db.prepare("INSERT INTO web_planning_beta_override VALUES (?,?,'pagination')").bind(created.project.workspace_id,hash(ownerEmail)),
  ]);
  await checkBetaFileRequestPages({author: freshAuthor, current, recipientEmail: outsideEmail,
    recipientSession: newRecipient, send, origin, privateGrant: legacy.grant});

  const second = await projectOk(await projectSessionFor(newOwner), '/api/projects', projectInput('Self-service second project'));
  const secondWork = await projectSessionFor(newOwner, second.project);
  const secondInvitation = await namedRequest(secondWork, second.saved, outsideEmail, 'Second project invitation');
  assert.equal(secondInvitation.grant.link,origin+'/participate/'+secondInvitation.grant.id);
  await usePrivate(admittedEmail);
  assert.equal((await server.mf.dispatchFetch(legacy.grant.link)).status, 200);
  console.log('beta access: pause keeps existing author and recipient access; revoked link and attachment stop together; private access survives');

  // Lose each quota independently while one requester owns two beta projects
  // and an ordinary private one. Its private invitation still opens normally.
  for (const trigger of ['web_planning_beta_grant_guard','web_planning_beta_grant_quota']) {
    const definition=await server.db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?").bind(trigger).first();
    await server.db.prepare('DROP TRIGGER '+trigger).run();
    try {
      await usePrivate(ownerEmail, controls);
      const legacyAccount = await projectSession(server, 'A', privateOwner.project);
      assert.equal((await projectOk(legacyAccount, legacy.route + '/participation')).grants[0].link, legacy.grant.link);
      for (const [project, invitation] of [[created.project,current],[second.project,secondInvitation]]) {
        const betaAccount = await projectSession(server, 'A', project);
        const hidden = await projectOk(betaAccount, invitation.route + '/participation');
        assert(hidden.grants.length > 0 && hidden.grants.every(g => g.link!==null));
        const grantId = randomUUID();
        const refused = await betaAccount.request(invitation.route + '/participation/create', { grant_id: grantId,
          request: invitation.request.item.ref, expected: invitation.request.head, recipient: outsideEmail, brief: 'Check the notice.',
          next_action: 'Correct the time.', indices: [0], expires: Date.now() + 3_600_000 });
        assert.equal(refused.status, 503);
        assert.equal(await server.db.prepare('SELECT 1 FROM web_planning_participation WHERE grant_id=?').bind(grantId).first(), null);
      }
      await usePublic(controls);
      assert.equal(await betaSchemaReady(server.db), true);
      assert.equal((await send('/?project='+second.project.project_id,newOwner)).status,200);
      assert.equal((await send('/participate/'+secondInvitation.grant.id,newRecipient)).status,200);
      const page=await (await send('/file-requests',newRecipient)).text();
      const more=page.match(/href="(\/file-requests\?cursor=[a-f0-9-]{36})"/)?.[1];
      assert(more);
      const remaining=await (await send(more,newRecipient)).text();
      assert((page+remaining).includes('/participate/'+secondInvitation.grant.id));
      assert.equal((await projectOk(await projectSessionFor(newOwner),'/api/projects')).usage,null);
    } finally {
      await server.db.prepare(definition.sql).run();
    }
  }
  console.log('beta access: incomplete quota migrations preserve ordinary private invitations and shared work; existing links survive while both bound beta projects refuse new grants');
  // A lost or withdrawn membership keeps the underlying history. An old
  // enrollment form cannot reattach that portfolio or its recipient links.
  await server.db.batch(['beta_override','beta_author'].map(table=>
    server.db.prepare('DELETE FROM web_planning_'+table+' WHERE workspace_id=? AND principal_hash=?')
      .bind(created.project.workspace_id,hash(ownerEmail))));
  assert.equal(await countMembers(),2);
  assert.equal((await first()).status,409);
  assert.equal(await countMembers(),2);
  assert.equal((await send('/?project='+second.project.project_id,newOwner)).status,403);
  assert.equal((await send('/participate/'+secondInvitation.grant.id,newRecipient)).status,403);
  assert(!(await (await send('/',newOwner)).text()).includes('id="beta-enroll"'));
  assert.equal(await server.db.prepare('SELECT count(*) AS n FROM web_planning_beta_portfolio WHERE principal_hash=?')
    .bind(hash(ownerEmail)).first('n'),2);
  console.log('A removed member cannot recover old public privileges or grants by resubmitting a registration');
} finally {
  await server.close();
}
await checkBeforeBetaMigration(server.code, publicCode);
