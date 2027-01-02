import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assistantConnections } from '../lib/assistant-connections.mts';
import { checkListingForm } from './test-web-planning-listing-form.mjs';
import { checkPublicProject } from './web-planning-public-project-checks.mjs';
import { checkAIHistory } from './web-planning-ai-history-checks.mjs';
import { headBinding } from '../apps/web_planning/src/contract.ts';
import { renderPalmerPlot } from '../apps/web_planning/src/palmer-plot.ts';
import { draftClaims, nextQuestion, publishedPalmerRows, recheckWhen } from '../apps/web_planning/src/palmer-review-basis.mjs';
import { escape } from '../apps/web_planning/src/page.ts';
import { renderPublicResearch } from '../apps/web_planning/src/public-research.ts';
import { buildCloudflarePlanning, bundleWebPlanning, webRoot } from './build-web-planning.mjs';
import { accessSimulation, dispatchNavigation, startLocal } from './web-planning-local-runtime.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';
import { checkFirstContributor } from './web-planning-first-contributor-checks.mjs';
import { agentOfferFixture } from './web-planning-agent-offer-checks.mjs';

const publicOrigin = 'https://recipient.example.test';
const requestOrigin = 'https://requests.example.test';
const bindings = {
  ...projectBindings(), PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1',
  PUBLIC_REQUEST_MODE: 'selected-public-request-v1', REQUEST_APPLICATION_MODE: 'verified-applicant-v1',
  PUBLIC_PROJECT_DIRECTORY_MODE: 'owner-listed-v1',
};

async function createOwner(server, actor, label) {
  const account = await projectSession(server, actor);
  const { project, saved } = await projectOk(account, '/api/projects', projectInput(label));
  const session = await projectSession(server, actor, project);
  return { project, saved, session };
}

async function createInvitations(owner) {
  const { saved, session } = owner;
  const work = '/api/work/' + saved.work_id;
  const file = Buffer.from('Run the recipe with these three rows.');
  const request = await projectOk(session, work + '/exchanges/save', {
    kind: 'request', basis: null, expected: headBinding(saved), request_key: randomUUID(),
    message: 'Check this recipe.', next_action: 'Return a replay.', files: [{
      name: 'recipe.txt', media_type: 'text/plain', bytes: file.length,
      digest: 'sha256:' + createHash('sha256').update(file).digest('hex'), data: file.toString('base64'),
    }],
  });
  const grant = await projectOk(session, work + '/participation/create', {
    grant_id: randomUUID(), request: request.item.ref, expected: request.head,
    recipient: 'designated-reader@example.test', brief: 'Repeat the recipe.', next_action: 'Return your observation.',
    indices: [0], expires: Date.now() + 7200000,
  });
  async function publish(title) {
    const publication = await projectOk(session, work + '/public-requests/create', {
      publication_id: randomUUID(), request: request.item.ref, expected: request.head, grant_id: grant.id,
      summary: { project: 'Data methods', title, purpose: 'Reuse a recipe.', need: 'One independent replay.',
        reason: 'Check another export.', evidence: 'A three-row fixture.', expected_return: 'A short replay report.',
        checking_use: 'The author compares the normalized cells.' },
      expires: Date.now() + 3600000, confirm: 'publish-selected-request',
    });
    const intake = work + '/public-requests/' + publication.id + '/applications/intake';
    await projectOk(session, intake, { operation_id: randomUUID(), expected_version: 0, enabled: true });
    return { id: publication.id, intake };
  }
  return { linked: await publish('Replay the recipe'), linkOnly: await publish('Specialist invitation') };
}

// The normal project session binds all existing work writes to its scope. The
// directory JSON endpoint uses the selected project's header and its CSRF token.
function manage(server, session, revision, listing) {
  return server.mf.dispatchFetch(server.origin + '/api/project-listing', {
    method: 'POST', headers: { cookie: session.cookies, origin: server.origin, 'x-csrf-token': session.csrf,
      'content-type': 'application/json', 'x-web-planning-project': session.project.project_id },
    body: JSON.stringify({ revision, listing }),
  });
}
async function success(response, status = 200) {
  const body = await response.text();
  assert.equal(response.status, status, body);
  return JSON.parse(body);
}
function hidden(form, name) {
  const input = [...form.matchAll(/<input\b[^>]*>/gi)].map(m => m[0]).find(tag => tag.includes(`name="${name}"`));
  const value = input?.match(/\bvalue="([^"]*)"/i)?.[1];
  assert.notEqual(value, undefined, 'missing form field ' + name);
  return value;
}
export async function ownerForm(server, owner, action, origin = server.origin, selectionPath = '') {
  const route = '/project-listing/' + owner.project.project_id;
  assert(owner.session.html.includes(`href="${route}"`), 'ordinary project links to its listing form');
  const auth = owner.session.cookies.split('; ')[0];
  const response = await server.mf.dispatchFetch(origin + route + selectionPath, { headers: { cookie: auth } });
  const html = await response.text();
  assert.equal(response.status, 200, html);
  const form = [...html.matchAll(/<form\b[\s\S]*?<\/form>/gi)].map(m => m[0])
    .find(f => f.includes(`value="${action}"`) && f.includes(`action="${route}"`));
  assert(form, 'missing listing ' + action + ' form');
  const csrf = hidden(form, 'csrf');
  const revision = Number(hidden(form, 'revision'));
  return { form, revision, submit(fields = {}, token = csrf) {
    const cookies = [auth, ...response.headers.getSetCookie().map(cookie => cookie.split(';')[0])].join('; ');
    const body = new URLSearchParams({ csrf: token, revision: String(revision), action, ...fields });
    return server.mf.dispatchFetch(origin + route, { method: 'POST', redirect: 'manual',
      headers: { cookie: cookies, origin, 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  } };
}
function listing(name, purpose, extra = {}) {
  return { name, purpose, keywords: '', result_url: null, publication_id: null, ...extra };
}

async function checkPrivateOwnerRecipientOrigins(server, owner, material, root) {
  const {artifact, entrypoint} = await buildCloudflarePlanning(path.join(root, 'private-owner'));
  const {default: ownerWorker} = await import(pathToFileURL(path.join(artifact, entrypoint)).href);
  const primary = 'https://augnes.com', legacy = 'https://augnes-recipient-1712.hynk1240.workers.dev';
  const env = {...server.env, DB: server.db, APP_ORIGIN: 'https://private-owner.example.test',
    ACCESS_AUDIENCE: accessSimulation.aud, REQUEST_APPLICATION_MODE: 'verified-email-applicant-v1',
    PUBLIC_RECIPIENT_ORIGIN: primary, PUBLIC_PROJECT_REQUEST_ORIGIN: primary, PUBLIC_RECIPIENT_LEGACY_ORIGIN: legacy};
  const context = {access: {aud: accessSimulation.aud, getIdentity: async () => accessSimulation.identity}};
  const dispatchFetch = (url, init) => ownerWorker.fetch(new Request(url, init), env, context);
  const edit = await ownerForm({origin: env.APP_ORIGIN, mf: {dispatchFetch}}, owner, 'save');
  for (const origin of [primary, legacy]) {
    const result = await edit.submit({...material, result_url: origin + '/?project=' + owner.project.project_id});
    assert.equal(result.status, 422, 'private project link on ' + origin);
    assert.equal((await dispatchFetch(origin + '/project-listing/' + owner.project.project_id)).status, 403);
  }
  const publicLinks = {...material, result_url: legacy + material.result_url,
    publication_id: legacy + '/public-requests/' + material.publication_id + '.json'};
  const staged = await edit.submit({...publicLinks, action:'preview'});
  assert.equal(staged.status, 200);
  const preview = (await staged.text()).split('id="listing-preview"')[1]?.split('<form')[0];
  assert(preview?.includes('data-request-status="check_public_site"'));
  assert(!preview.includes('/apply/') && !preview.includes('/public-requests/'));
  assert.equal((await edit.submit(publicLinks)).status, 303);
  assert.deepEqual((await owner.session.request('/api/project-listing')).data, {revision: edit.revision, listing: material});
  env.PUBLIC_RECIPIENT_LEGACY_ORIGIN = legacy + '/';
  assert.equal((await edit.submit(publicLinks)).status, 422, 'an invalid alias cannot identify a local publication');
}

const cookiePair = value => value.split(';')[0];
export async function emailLogin(server, provider, email, next = '/', recipient = publicOrigin) {
  const prompt = await server.mf.dispatchFetch(recipient + next);
  const html = await prompt.text();
  assert.equal(prompt.status, 200, html);
  const action = html.match(/<form method="post" action="(\/auth\/login[^"]*)">/)?.[1];
  assert(action, 'a signed-out participant can use email sign-in from ' + next);
  const start = await server.mf.dispatchFetch(recipient + action, {
    method: 'POST', redirect: 'manual', headers: { origin: recipient },
  });
  assert.equal(start.status, 303);
  const challenge = new URL(start.headers.get('location')).searchParams;
  const code = provider.issue(challenge.get('code_challenge'), email);
  const callback = await server.mf.dispatchFetch(recipient + '/auth/callback?' + new URLSearchParams({ code, state: challenge.get('state') }),
    { redirect: 'manual', headers: { cookie: cookiePair(start.headers.getSetCookie()[0]) } });
  assert.equal(callback.status, 303);
  assert.equal(callback.headers.get('location'), next, 'verified email returns to the requested entry');
  return cookiePair(callback.headers.getSetCookie().find(v => v.startsWith('__Host-augnes-recipient=')));
}

export async function createBetaOwner(server, provider, email = 'new-owner@example.test', entry = '/', recipient = publicOrigin) {
  const send = (path, cookie, init = {}) => server.mf.dispatchFetch(recipient + path, { redirect: 'manual', ...init,
    headers: { ...(cookie ? { cookie } : {}), ...init.headers } });
  const login = () => emailLogin(server, provider, email, entry, recipient);
  const session = await login();
  const withCsrf = response => [session, ...response.headers.getSetCookie().map(cookiePair)].join('; ');
  const home = await send(entry, session);
  const join = (await home.text()).match(/<form\b[^>]*action="\/beta\/enroll"[^>]*>[\s\S]*?<\/form>/)?.[0];
  assert(join, 'verified beta owner can explicitly enroll');
  const admitted = await send('/beta/enroll', withCsrf(home), { method: 'POST',
    headers: { origin: recipient, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ csrf: hidden(join, 'csrf') }).toString() });
  assert.equal(admitted.status, 303, await admitted.clone().text());
  async function createProject(name) {
    const chooser = await send('/projects', session);
    const chooserHtml=await chooser.text();
    assert(chooserHtml.includes('<a href="/explore">Explore</a>'), 'the signed-in workspace links to the combined public catalogue');
    const csrf = chooserHtml.match(/name="csrf-token" content="([^"]+)"/)?.[1];
    assert(csrf, 'project chooser issues a scoped write token');
    const created = await success(await send('/api/projects', withCsrf(chooser), { method: 'POST',
      headers: { origin: recipient, 'x-csrf-token': csrf, 'content-type': 'application/json' },
      body: JSON.stringify(projectInput(name)) }));
    const editor = await send('/?project=' + created.project.project_id, session);
    assert.equal(editor.status, 200);
    const archive = async (archived, expected_version) => success(await send('/api/projects/' + created.project.project_id + '/archive',
      withCsrf(chooser), { method: 'POST', headers: { origin: recipient, 'x-csrf-token': csrf, 'content-type': 'application/json' },
        body: JSON.stringify({ archived, expected_version }) }));
    return { project: created.project, saved: created.saved, email, login, archive, session: { html: await editor.text(), cookies: session } };
  }
  return { ...await createProject('Beta owner'), createProject };
}

export async function checkProjectDirectory({ root: owned, passed }) {
  if (!owned) throw new Error('owned_test_root_required');
  checkListingForm(passed);
  await mkdir(owned, { recursive: true });
  const root = await mkdtemp(path.join(owned, 'project-directory-'));
  let server;
  try {
    server = await startLocal({ root, bindings });
    const read = (origin, suffix = '') => server.mf.dispatchFetch(origin + '/public-projects.json' + suffix);
    async function directory(origin, suffix) {
      const response = await read(origin, suffix);
      assert.equal(response.headers.get('set-cookie'), null);
      assert.match(response.headers.get('cache-control') ?? '', /no-store/);
      return success(response);
    }
    const names = result => result.projects.map(p => p.name);
    const search = (origin, q) => directory(origin, '?' + new URLSearchParams({ q }));
    const open = origin => directory(origin, '?open=1');
    const recipient = await bundleWebPlanning(path.join(webRoot, 'src/recipient-worker.ts'), ['workerd']);
    const publicBindings = { ...server.env, APP_ORIGIN: publicOrigin, PUBLIC_PROJECT_REQUEST_ORIGIN: requestOrigin,
      WORKOS_CLIENT_ID: fixtureClientId, WORKOS_ISSUER: fixtureIssuer, WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID() };
    const emailApplicantBindings = { PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'paused',
      REQUEST_APPLICATION_MODE: 'verified-email-applicant-v1', PUBLIC_RECIPIENT_ORIGIN: publicOrigin,
      PUBLIC_PROJECT_REQUEST_ORIGIN: publicOrigin, PROJECT_ADMITTED_EMAILS: '[]' };
    // Each host already has one complete esbuild entry. Hand that same code
    // to workerd on every switch without asking Miniflare to rediscover its
    // module graph. Clear the initial inline script, but keep the D1 binding.
    const bundled = contents => ({ script: undefined, modules: [{ type: 'ESModule', path: 'directory.mjs', contents }] });
    const usePublic = variables => server.setOptions({ ...bundled(recipient.code), bindings: variables });
    const usePrivate = () => server.setOptions({ ...bundled(server.code), bindings: server.env });
    const visit = route => server.mf.dispatchFetch(new URL(route, publicOrigin).href);
    async function checkEntryStatus(expected) {
      const entry = await success(await visit('/public-entry.json'));
      const home = await visit('/');
      assert.equal(home.status, 200);
      assert.equal(home.headers.get('set-cookie'), null);
      const page = await home.text();
      const intake = entry.open_requests;
      assert.equal(intake.status, expected);
      assert.equal(intake.html, '/public-projects?open=1');
      assert.equal(intake.json, '/public-projects.json?open=1');
      assert(page.includes(intake.message));
      const main = page.split(/<main\b[^>]*>/)[1];
      const targets = html => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match => match[1]);
      const browse = expected === 'open' ? '/explore?open=1' : '/explore';
      const project = entry.requester_enrollment?.start_url;
      const intro = main.split('<dialog')[0];
      assert.equal(targets(intro).find(url => !url.startsWith('#')), browse,
        'the primary action leads to selectable work, including when intake is empty or unknown');
      const tasks = [...intro.matchAll(/<a\b[^>]*\bdata-task="([^"]+)"[^>]*>/g)];
      assert.deepEqual(tasks.map(([link, task]) => [task, targets(link)[0]]), [
        ['explore', browse], ['start', project || entry.news_watch.html], ['resume', entry.private_work.url],
      ], 'each task provides a working destination without JavaScript');
      const graph = entry.news_watch.start_url;
      for (const selection of ['c2','c4/for/c2','c3/for/c2','c5/for/c2']) {
        assert(targets(intro).includes(graph + '#' + selection), 'script-free source keeps the study question');
      }
      assert(targets(intro).includes(entry.news_watch.html + '/from/c2'));
      const agentStory = main.match(/<dialog[^>]* id="story-agents"[^>]*>([^]*?)<\/dialog>/)[1];
      assert.deepEqual(targets(agentStory), [graph + '#c2', '/public-entry.json', '#agents', browse]);
      assert.equal(entry.news_watch.featured.graph, entry.news_watch.ai_history.json);
      assert.equal(entry.news_watch.featured.question, 'c2');
      assert(agentStory.includes('No agent submission route is available here.'));
      assert(agentStory.includes('There is no open role for this story.'),
        'public directory availability says nothing about this particular study');
      const panel = task => main.match(new RegExp('<dialog[^>]* id="intro-' + task + '"[^>]*>([^]*?)</dialog>'))[1];
      const explore = panel('explore'), start = panel('start'), resume = panel('resume');
      assert.equal(targets(explore)[0], browse);
      assert(targets(explore).includes(entry.evidence_review.study + '#review-study'));
      assert(explore.includes('aria-describedby="browse-help"') && explore.includes('id="browse-help"'));
      assert.equal(explore.includes('you can use to apply'), expected === 'open');
      assert(targets(start).includes(entry.news_watch.html));
      assert.equal(targets(start).includes('/projects'), !!project);
      assert.equal(start.includes('aria-describedby="project-help"'), !!project);
      assert.equal(start.includes('id="project-help">Verified email required.'), !!project);
      for (const url of [entry.evidence_review.study + '#resume-review', entry.private_work.url, '/connect#resume'])
        assert(targets(resume).includes(url), 'Resume reaches ' + url);
      assert(!targets(intro).includes('/connect') && targets(main).includes('/connect'));
      for (const url of [entry.featured_example.url, intake.html, '/public-entry.json', '/explore.json',
        entry.assistant_connections.url]) assert(targets(main).includes(url), 'the entry still reaches ' + url);
      for (const id of ['ways', 'with-ai', 'agents', 'your-work'])
        assert(targets(main).includes('#' + id) && main.includes('id="' + id + '"'), 'home links to ' + id);
      assert(page.includes(entry.description), 'the human and machine entry points describe the same public work');
      assert.equal(entry.private_work.sign_in, 'verified_email');
      assert(page.includes('id="' + new URL(entry.private_work.url, publicOrigin).hash.slice(1) + '"'));
      const listing = await visit(intake.json);
      const filtered = await visit(intake.html);
      assert.equal(filtered.status, expected === 'unavailable' ? 503 : 200);
      assert.match(filtered.headers.get('content-type'), /text\/html/);
      const listingHtml = await filtered.text();
      const filterStart = listingHtml.indexOf('<form');
      assert(filterStart > 0);
      const beforeSearch = listingHtml.slice(0, filterStart);
      assert(beforeSearch.includes(intake.message));
      let destination = entry.featured_example.url;
      if (expected === 'unavailable') {
        assert.equal(listing.status, 503);
      } else {
        const { projects } = await success(listing);
        assert.equal(projects.length > 0, expected === 'open');
        if (projects.length) destination = projects[0].request_url;
      }
      assert(beforeSearch.includes('href="' + destination + '"'), 'the status leads straight to the available next read');
    }
    const provider = fixtureProvider();
    const agent = agentOfferFixture(publicOrigin, provider);
    const betaBindings = {
      ...publicBindings, PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'open',
      BETA_AUTHOR_LIMIT: '1', PUBLIC_RECIPIENT_ORIGIN: publicOrigin,
    };
    const enterOwnerHost = (overrides = {}) => server.setOptions({ ...bundled(recipient.code), outboundService: agent.fetch,
      bindings: { ...betaBindings, ...overrides } });
    const openEmailBeta = { ...emailApplicantBindings, BETA_ENROLLMENT: 'open' };
    await enterOwnerHost(openEmailBeta);
    assert.equal((await visit('/explore')).headers.get('x-robots-tag'),'noindex, nofollow');
    const searchable = { ...openEmailBeta, PUBLIC_SEARCH_ORIGIN:publicOrigin,
      PUBLIC_RECIPIENT_LEGACY_ORIGIN:'https://previous.example.test' };
    await enterOwnerHost({...searchable, PUBLIC_SEARCH_ORIGIN:requestOrigin});
    assert.equal((await visit('/')).headers.get('x-robots-tag'),'noindex, nofollow');
    assert.notEqual((await visit('/sitemap.xml')).status,200);
    await enterOwnerHost(searchable);
    const discover = await success(await visit('/public-entry.json'));
    assert.equal(discover.requester_enrollment.availability,'available');
    assert.equal(discover.requester_enrollment.start_url,'/projects');
    await checkEntryStatus('none_listed');
    const ownerSignIn = await (await visit('/projects')).text();
    assert(ownerSignIn.includes(discover.requester_enrollment.message));
    assert(!ownerSignIn.includes('rel="canonical"'));
    const manifestResponse = await visit(discover.discovery.sitemap);
    assert.match(manifestResponse.headers.get('content-type'),/^application\/xml/);
    const map = await manifestResponse.text();
    assert.deepEqual((await success(await visit('/assistant-connections.json?authority=independent_project_owner'))).profiles,[]);
    assert.equal((map.match(/<loc>/g) || []).length,6);
    for (const path of ['/','/connect','/explore',...discover.examples.map(example=>example.url)]) {
      assert(map.includes('<loc>'+publicOrigin+path+'</loc>'),path);
      const response = await visit(path);
      assert.equal(response.status,200);
      assert.equal(response.headers.get('x-robots-tag'),'index, follow',path);
      const html = await response.text();
      assert(html.includes('rel="canonical" href="'+publicOrigin+path+'"'),path);
      if (path==='/' || path==='/explore') {
        if (path==='/') {
          assert(html.includes('data-task="start" href="/projects"'));
          assert(html.includes('id="title-start">Start a project</strong>'));
          assert(html.includes('href="/projects">Start a private project</a>'));
        } else {
          assert(html.includes('href="/projects">Start a project'));
        }
        assert(html.includes(discover.requester_enrollment.message));
        assert.match(discover.requester_enrollment.message,/private.*publish a page/);
      }
      const head = await server.mf.dispatchFetch(publicOrigin+path,{method:'HEAD'});
      assert.equal(head.headers.get('x-robots-tag'),'index, follow',path);
      assert.equal(await head.text(),'');
      const legacy = await server.mf.dispatchFetch(searchable.PUBLIC_RECIPIENT_LEGACY_ORIGIN+path);
      assert.equal(legacy.headers.get('x-robots-tag'),'noindex, nofollow',path);
    }
    for (const path of ['/projects','/explore?ref=producthunt','/explore?q=bills','/explore.json',
        '/public-entry.json','/assistant-connections.json','/connect?name=other','/auth/logout']) {
      assert.equal((await visit(path)).headers.get('x-robots-tag'),'noindex, nofollow',path);
    }
    const robots = await (await visit('/robots.txt')).text();
    assert(robots.includes('Sitemap: '+publicOrigin+'/sitemap.xml'));
    assert((await (await visit(discover.discovery.guide)).text()).includes(publicOrigin+'/assistant-connections.json'));
    for (const path of ['/robots.txt','/sitemap.xml','/llms.txt']) {
      assert.equal((await server.mf.dispatchFetch(publicOrigin+path,{method:'POST'})).status,405);
      assert.equal((await visit(path+'?q=private')).status,404);
      assert.equal(await (await server.mf.dispatchFetch(publicOrigin+path,{method:'HEAD'})).text(),'');
      assert.notEqual((await server.mf.dispatchFetch(searchable.PUBLIC_RECIPIENT_LEGACY_ORIGIN+path)).status,200);
    }
    await enterOwnerHost({...searchable,BETA_ENROLLMENT:'paused'});
    assert.equal((await visit('/')).headers.get('x-robots-tag'),'index, follow');
    assert.equal(await (await visit('/sitemap.xml')).text(),map);
    const returning = await visit('/apply/'+randomUUID());
    assert.equal(returning.status,200);
    assert.equal(returning.headers.get('x-robots-tag'),'noindex, nofollow');
    const instructions = await returning.text();
    assert(instructions.includes('To check an earlier offer, use the email you applied with.'));
    assert(!instructions.includes('rel="canonical"') && !instructions.includes('>Start a project</a>'));
    await enterOwnerHost(openEmailBeta);
    assert.notEqual((await visit('/sitemap.xml')).status,200);
    assert.equal((await success(await visit('/public-entry.json'))).requester_enrollment.start_url,'/projects');
    passed('discovery: public pages, canonical links, owner entry, sitemap, assistant guide and alias isolation');
    const {evidence_review: review, assistant_connections: connections, news_watch: news} = await success(await visit('/public-entry.json'));
    await checkAIHistory(visit, news);
    passed('News Watch: AI history discovery, source graph and optional draft examples');
    const profiles = async query => (await success(await visit(connections.url + query))).profiles;
    const source = assistantConnections(new URLSearchParams());
    assert.equal(source.schema, 'augnes.assistant-connections.v1');
    assert(source.profiles.some(p => p.authority === 'independent_selected_registration'));
    assert(source.profiles.some(p => p.authority === 'independent_limited_registration'));
    assert(source.profiles.every(p => p.availability === 'source_declaration' && p.client_evidence === 'unobserved'));
    const site = await profiles('');
    assert(site.every(p => p.client_evidence === 'unobserved'));
    const route = id => site.find(p => p.id === id);
    assert.equal(route('public-explore').authority, 'public_discovery');
    assert.equal(route('web-account').authority, 'signed_in_account');
    assert.equal(route('local-account').authority, 'private_access');
    assert.equal(route('native-project').authority_scope, 'project');
    assert.equal(route('managed-delegation').authority_scope, 'execution_grant');
    const delegated = '?authority=user_delegated_assistant';
    assert.deepEqual(await profiles(delegated), []);
    assert.equal((await visit(connections.url + delegated + '&authority=public_discovery')).status, 400);
    assert.equal((await visit(connections.url + '?authority=unknown')).status, 400);
    const accountQuery = '?need=account_overview&transport=mcp_http';
    const reviewQuery = '?transport=mcp_http&need=read_evidence&need=submit_result&need=read_result';
    assert.deepEqual(await profiles(accountQuery), []);
    assert.deepEqual(await profiles(reviewQuery), []);
    const offerQuery = '?transport=https&need=registration_overview&need=read_offer_status';
    assert.deepEqual(await profiles(offerQuery), []);
    assert.deepEqual((await profiles('?transport=cli&need=account_overview')).map(p => [p.id,p.availability]),
      [['local-account','separate_setup']]);
    assert.deepEqual((await profiles('?need=delegate_task&need=cancel_task')).map(p => [p.id,p.availability]),
      [['managed-delegation','separate_setup']]);
    assert.deepEqual(await profiles('?need=receive_events&need=delegate_task'), []);
    assert.deepEqual(await profiles('?transport=file&need=submit_result'), []);
    assert.deepEqual((await profiles('?transport=file&need=handoff_result_file')).map(p => p.id), ['palmer-review-file']);
    assert.deepEqual(await profiles('?transport=a2a'), []);
    assert.equal((await visit(connections.url+'?need=missing')).status,400);
    assert.equal((await server.mf.dispatchFetch(publicOrigin+connections.url,{method:'POST'})).status,405);
    const head = await server.mf.dispatchFetch(publicOrigin+connections.url,{method:'HEAD'});
    assert.equal(head.status,200); assert.equal(await head.text(),''); assert.equal(head.headers.get('set-cookie'),null);

    const mcpIssuer = 'https://assistant-issuer.example.test';
    const connected = { ...openEmailBeta, ACCOUNT_MCP_MODE:'workos-overview-read-v1',
      WORKOS_ACCOUNT_MCP_CLIENT_ID:'client_account', WORKOS_ACCOUNT_MCP_ISSUER:mcpIssuer,
      PARTICIPATION_MODE:'verified-recipient-v1', WORKOS_PARTICIPANT_MCP_CLIENT_ID:'client_participant',
      WORKOS_PARTICIPANT_MCP_ISSUER:mcpIssuer };
    await enterOwnerHost({...connected,PARTICIPANT_MCP_MODE:'workos-return-read-v1'});
    const accountRoutes = await profiles(accountQuery);
    assert.equal(accountRoutes.length,1);
    const [accountRoute] = accountRoutes;
    assert.equal(accountRoute.entry,'/mcp/account');
    assert.deepEqual(accountRoute.operations,{account_overview:'augnes_get_account_overview'});
    assert.deepEqual(accountRoute.scope_by_operation,{account_overview:'augnes:read-overview'});
    assert.equal(accountRoute.protocol_version,'2026-07-28');
    assert.equal(accountRoute.resource_metadata_url,'/.well-known/oauth-protected-resource/mcp/account');
    assert.deepEqual(await profiles(reviewQuery),[]);
    const [receiptRoute] = await profiles('?transport=mcp_http&need=read_result');
    assert.deepEqual(receiptRoute.operations,{read_result:'augnes_lookup_participant_file_return'});
    assert.deepEqual(receiptRoute.scope_by_operation,{read_result:'augnes:read-return'});
    await enterOwnerHost({...connected,PARTICIPANT_MCP_MODE:'workos-request-review-v1'});
    const [reviewRoute] = await profiles(reviewQuery);
    assert.deepEqual((await profiles(delegated + '&transport=mcp_http')).map(p => [p.id, p.authority_scope]),
      [['account-mcp', 'account'], ['participant-mcp', 'invitation_grant']]);
    assert.deepEqual(await profiles(delegated + '&need=account_overview&need=read_result'), []);
    assert.equal(reviewRoute.client_evidence, 'unobserved');
    assert.equal(reviewRoute.availability,'site_route');
    assert.equal(reviewRoute.operations.submit_result,'augnes_submit_participant_review');
    assert.equal(reviewRoute.scope_by_operation.submit_result,'augnes:submit-review');
    assert.deepEqual(await profiles('?need=account_overview&need=submit_result'),[]);
    const configured = {...connected,PARTICIPANT_MCP_MODE:'workos-request-review-v1',
      WORKOS_AGENT_ISSUER:mcpIssuer,BETA_AGENT_REGISTRATION:'agent_reg_demo'};
    await enterOwnerHost(configured);
    const [offerRoute] = await profiles(offerQuery);
    assert.equal(offerRoute.authority, 'independent_selected_registration');
    assert.equal(offerRoute.authority_scope, 'own_offers');
    assert.deepEqual(await profiles(offerQuery + '&authority=user_delegated_assistant'), []);
    assert.equal(offerRoute.entry,'/api/agent-applications');
    assert.deepEqual(offerRoute.resume_by,['origin','issuer','registration','participant_id','publication_id','operation_id']);
    assert.deepEqual(await profiles('?authority=independent_selected_registration&need=submit_result'), []);
    const [feedback] = await profiles('?need=read_feedback&transport=webmcp');
    assert.equal(feedback.operations.read_feedback, 'augnes_participant_feedback');
    assert.equal(feedback.authority_scope, 'invitation_grant');
    assert.deepEqual(await profiles('?authority=independent_selected_registration&need=read_feedback'), []);
    assert.equal(offerRoute.scope_by_operation.registration_overview,'augnes:offer');
    const limitedRoute = '?authority=independent_limited_registration';
    assert.deepEqual(await profiles(limitedRoute), []);
    const intakePolicy = {mode:'open', publications:[randomUUID()], max_participants:5,
      daily_calls:100, daily_calls_per_participant:25, suspended:[]};
    const limitedSite = { ...connected, WORKOS_AGENT_ISSUER:mcpIssuer, BETA_AGENT_INTAKE:JSON.stringify(intakePolicy) };
    await enterOwnerHost(limitedSite);
    const [admission] = await profiles(limitedRoute + '&need=submit_offer&need=read_offer_status');
    assert.equal(admission.intake_mode, 'open');
    assert.equal(admission.availability, 'site_route');
    assert.equal(admission.client_evidence, 'unobserved');
    assert.equal(admission.authority_scope, 'own_offers');
    assert.deepEqual(await profiles('?authority=independent_selected_registration'), []);
    await enterOwnerHost({...limitedSite, BETA_AGENT_INTAKE:JSON.stringify({...intakePolicy,mode:'read_only',publications:[]})});
    assert.deepEqual(await profiles(limitedRoute + '&need=submit_offer'), []);
    const [preserved] = await profiles(limitedRoute + '&need=read_offer_status');
    assert.equal(preserved.intake_mode, 'read_only');
    assert(!Object.hasOwn(preserved.scope_by_operation, 'submit_offer'));
    assert.deepEqual(await profiles(limitedRoute + '&need=withdraw_offer'), []);
    await enterOwnerHost({...limitedSite, BETA_AGENT_INTAKE:JSON.stringify({...intakePolicy,publications:[]})});
    assert.deepEqual(await profiles(limitedRoute + '&need=submit_offer'), []);
    assert.equal((await profiles(limitedRoute + '&need=registration_overview')).length,1);
    assert.equal((await profiles(limitedRoute + '&need=withdraw_offer')).length,1);
    await enterOwnerHost({...limitedSite, BETA_AGENT_REGISTRATION:'agent_reg_demo'});
    assert.deepEqual(await profiles(offerQuery), []);
    await enterOwnerHost(configured);
    assert.deepEqual(await profiles('?need=registration_overview&need=account_overview'),[]);
    await server.setOptions({ d1Databases: { DB: 'unmigrated-catalogue' } });
    try {
      assert.deepEqual(await profiles(offerQuery), []);
      assert.deepEqual(await profiles(delegated), []);
      assert.deepEqual(await profiles('?authority=browser_opt_in'), []);
      assert.deepEqual(await profiles('?authority=signed_in_account'), []);
      assert.equal((await profiles('?authority=public_discovery'))[0].id, 'public-explore');
    } finally {
      await server.setOptions({ d1Databases: { DB: 'web-planning-local-only' } });
    }
    await enterOwnerHost({...configured,WORKOS_ISSUER:''});
    assert.equal((await visit('/account/overview')).status,503);
    const withoutSignIn = await profiles('');
    assert.deepEqual(withoutSignIn.filter(p => p.availability === 'site_route').map(p => p.id),
      ['public-explore','registered-agent','account-mcp','participant-mcp']);
    await enterOwnerHost(openEmailBeta);
    passed('Assistant catalogue discovers scoped capabilities on one route, separates local setup and reflects both optional OAuth resources');
    const study = await visit(review.study);
    assert(study.headers.get('link').includes('<' + review.manifest + '>'));
    const studyHtmlWithPlot = await study.text();
    const across = (path, init = {}) => server.mf.dispatchFetch(publicOrigin + path, {
      ...init, headers: {Origin:requestOrigin, ...init.headers},
    });
    const manifest = await across(review.manifest);
    assert.equal(manifest.headers.get('access-control-allow-origin'), '*');
    assert.equal((await success(manifest)).llm_router.publisher_funded, false);
    const method = await success(await across(review.review_method));
    assert.equal(method.tools[0].name, 'reviewer');
    assert.deepEqual(method.tools[0].tools, []);
    for (const path of ['/agentic/runtime.js', '/agentic/penguins.csv', '/agentic/inference/v1/chat/completions', '/api/shared-work']) {
      const refused = await across(path);
      assert.equal(refused.status, 403);
      assert.equal(refused.headers.get('access-control-allow-origin'), null);
    }
    assert.equal((await across(review.manifest, {headers:{Cookie:'synthetic=1'}})).status, 403);
    assert.equal((await across(review.manifest, {method:'OPTIONS', headers:{'Access-Control-Request-Headers':'Authorization'}})).status, 403);
    const firstHome = await (await visit('/')).text();
    for (const claim of draftClaims) {
      assert(studyHtmlWithPlot.includes(`data-claim-id="${claim.id}">${escape(claim.text)}`), 'initial claims carry their review IDs');
    }
    assert.deepEqual([...studyHtmlWithPlot.matchAll(/<tr data-evidence-id="([^"]+)"/g)].map(match => match[1]),
      publishedPalmerRows().map(row => row.id), 'the published measurements use the file identifiers without JavaScript');
    for (const text of [nextQuestion, recheckWhen]) assert(studyHtmlWithPlot.includes(escape(text)));
    const csv = await (await visit('/agentic/penguins.csv')).text();
    const plot = renderPalmerPlot(csv);
    assert(plot && studyHtmlWithPlot.includes(plot) && firstHome.includes(plot));
    assert.equal(renderPalmerPlot(csv.replace('Adelie', 'Gentoo')), '', 'changed measurements cannot inherit the published plot');
    assert(studyHtmlWithPlot.includes('href="/agentic/penguins.csv"'));
    const directoryLink = firstHome.match(/<a href="([^"]+)">Browse public projects<\/a>/)?.[1];
    assert(directoryLink, 'the ordinary signed-out home offers the directory');
    const exploreResponse=await server.mf.dispatchFetch(publicOrigin+'/explore',{redirect:'manual'});
    assert.equal(exploreResponse.status,200);
    assert.equal(exploreResponse.headers.get('link'),'</explore.json>; rel="alternate"; type="application/json"');
    assert.equal(exploreResponse.headers.get('set-cookie'),null);
    assert.match(firstHome,/<form action="\/explore" method="get" role="search"/);
    assert(firstHome.includes('class="public-specimen"'));
    const exploreHtml = await exploreResponse.text();
    assert.equal(news.start_url, news.ai_history.html);
    assert.equal(news.html, '/news-watch/first-edition');
    for (const page of [firstHome, exploreHtml]) {
      const header = page.split('</header>')[0];
      assert(header.includes(`href="${news.start_url}">News Watch</a>`), 'general navigation opens the graph');
      assert(!header.includes(`href="${news.html}"`), 'the draft remains a separate action');
    }
    assert(exploreHtml.includes('href="#study-results"') && !exploreHtml.includes('href="#project-results"'),
      'an empty directory still offers studies without a shortcut to nonexistent listings');
    for (const html of [firstHome, exploreHtml]) assert(html.includes(`href="${review.study}#review-study"`));
    const emptySearch = await (await visit('/explore?q=no-matching-research')).text();
    assert(emptySearch.includes(`href="${news.html}"`));
    const studiesAt = exploreHtml.indexOf('id="study-results"');
    const projectsAt = exploreHtml.indexOf('id="project-results"');
    assert(studiesAt > 0 && projectsAt > studiesAt && exploreHtml.indexOf('class="public-specimen"') > projectsAt,
      'the search results precede the optional example in reading and keyboard order');
    const campaign = 'utm_source=newsletter&utm_medium=email&utm_campaign=release&utm_id=42&utm_term=research&utm_content=link&utm_source=forwarded';
    for (const cleanPath of ['/explore', '/explore?q=bills', '/explore?q=OpenRefine&open=1', '/public-projects',
      '/public-projects?q=OpenRefine&open=1']) {
      const taggedPath = cleanPath + (cleanPath.includes('?') ? '&' : '?') + campaign;
      const clean = await visit(cleanPath);
      const tagged = await visit(taggedPath);
      assert.equal(tagged.status, 200);
      assert.match(tagged.headers.get('content-type'), /^text\/html/);
      assert.equal(tagged.headers.get('set-cookie'), null);
      assert.equal(tagged.headers.get('link'), clean.headers.get('link'));
      assert.equal(await tagged.text(), await clean.text());
    }
    for (const path of ['/', '/research/palmer-penguins', '/research/openrefine-recipes', '/research/stories260k']) {
      const tagged = await server.mf.dispatchFetch(publicOrigin + path + '?' + campaign, {redirect:'manual'});
      assert.equal(tagged.status, 302);
      assert.equal(tagged.headers.get('location'), path);
      assert.equal(tagged.headers.get('set-cookie'), null);
      assert.equal((await visit(path)).status, 200);
    }
    for (const path of ['/projects?utm_source=email', '/?project=' + randomUUID() + '&utm_source=email',
      '/research/stories260k?unrecognized=1&utm_source=email']) {
      assert.equal((await server.mf.dispatchFetch(publicOrigin + path, {redirect:'manual'})).status, 401);
    }
    const taggedHead = await server.mf.dispatchFetch(publicOrigin + '/explore?q=bills&utm_source=newsletter', {method:'HEAD'});
    assert.equal(taggedHead.status, 200);
    assert.equal(taggedHead.headers.get('link'), '</explore.json?q=bills>; rel="alternate"; type="application/json"');
    assert.equal(await taggedHead.text(), '');
    const referral = 'ref=producthunt&utm_source=producthunt';
    for (const path of ['/explore', '/explore?q=OpenRefine&open=1']) {
      const tagged = path + (path.includes('?') ? '&' : '?') + referral;
      const clean = await visit(path);
      const response = await dispatchNavigation(server, publicOrigin + tagged, {
        headers: {'Sec-Fetch-Mode':'navigate', Accept:'text/html'},
      });
      assert.equal(response.status, 200, tagged);
      assert.equal(response.headers.get('link'), clean.headers.get('link'));
      assert.equal(response.headers.get('set-cookie'), null);
      assert.equal(await response.text(), await clean.text());
      const head = await server.mf.dispatchFetch(publicOrigin + tagged, {method:'HEAD'});
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('link'), clean.headers.get('link'));
      assert.equal(await head.text(), '');
    }
    for (const route of ['/explore.json?q=bills&utm_source=newsletter', '/public-projects.json?utm_source=newsletter', '/explore?q=a&q=b&utm_source=email',
      '/explore.json?ref=producthunt', '/public-projects?ref=producthunt', '/explore?ref=other',
      '/explore?ref=producthunt&ref=producthunt', '/explore?ref=producthunt&open=0', '/explore?ref=producthunt&extra=1',
      '/explore?open=0&utm_medium=email', '/explore?utm_unknown=x']) {
      assert.deepEqual(await success(await visit(route), 400), {error:'invalid_directory_query'});
    }
    // Only a document navigation gets recovery links. A programmatic read
    // of the same address still returns its original error and HTTP status.
    const navigate = route => dispatchNavigation(server, publicOrigin + route, {
      headers: {'Sec-Fetch-Mode':'navigate', Accept:'text/html'},
    });
    for (const [route, status] of [['/explore?open=0',400], ['/public-projects?q=a&q=b',400],
        ['/research/unknown',401], ['/public-requests/'+randomUUID(),404]]) {
      const doc = await navigate(route);
      assert.equal(doc.status, status);
      assert.equal(doc.headers.get('set-cookie'), null);
      assert.match(doc.headers.get('content-type'), /^text\/html/, route);
      const recovery = await doc.text();
      assert(recovery.includes('href="/explore"') && recovery.includes('href="/"'));
      const service = await visit(route);
      assert.equal(service.status, status);
      assert.match(service.headers.get('content-type'), /^application\/json/);
      assert((await service.json()).error);
    }
    assert.match((await navigate('/explore.json?open=0')).headers.get('content-type'), /^application\/json/);
    const catalogue=async suffix=>success(await visit('/explore.json'+suffix));
    const studySearch=await catalogue('?q=bills');
    assert.deepEqual(studySearch.studies.map(study=>study.url),['/research/palmer-penguins']);
    assert.deepEqual(studySearch.directory.projects,[]);
    const studyHtml=await (await visit('/explore?q=bills')).text();
    assert(studySearch.specimen.observations.every(row=>row.label.includes('333')), 'the comparison uses the same birds on both sides');
    for(const {label,result} of studySearch.specimen.observations)assert(studyHtml.includes(label) && studyHtml.includes(result));
    for(const label of studySearch.specimen.columns)assert(studyHtml.includes(label));
    assert(studyHtml.includes('href="'+studySearch.specimen.source_url+'"'));
    for (const suffix of ['?q=no-match','?q=no-match&open=1']) {
      const noResults=(await (await visit('/explore'+suffix)).text()).split('<main')[1].split('</main>')[0];
      assert(noResults.includes('id="empty-heading"') && !noResults.includes('class="explore-catalog"'));
      for (const url of [news.html,'/connect#projects','/explore?q=bills']) {
        assert.equal(noResults.split('href="' + url + '"').length-1, 1, 'one next step per destination ' + url);
      }
    }
    const entryLink = firstHome.match(/rel="alternate" type="application\/json" href="([^"]+)"/)?.[1];
    assert(entryLink, 'the home identifies its machine-readable public entry');
    const entry = await (await visit(entryLink)).json();
    const activities = entry.lounge_activities;
    assert.deepEqual((await catalogue('')).lounge_activities, activities);
    assert.deepEqual(activities.map(item => item.id), ['watch', 'play', 'check']);
    for (const item of activities) {
      const fields = ['id', 'title', 'format', 'path', 'requires_sign_in', 'inputs', 'prompt', 'next'];
      if (item.id === 'watch') fields.push('material_url');
      assert.deepEqual(Object.keys(item).sort(), fields.sort());
      assert.equal(item.requires_sign_in, false);
      assert.equal(item.path, '/explore#lounge-' + item.id);
      assert(exploreHtml.includes(`id="lounge-${item.id}"`) && exploreHtml.includes(`<h3>${item.title}</h3>`));
      assert(item.prompt && item.next && exploreHtml.includes(item.format) && exploreHtml.includes(item.next));
    }
    const [watch, play, claim] = activities;
    assert(exploreHtml.includes(`data-clips="${watch.material_url}"`));
    assert.deepEqual(watch.inputs, {clip_count:2, choices:['A', 'B', 'Unsure'], timing_cue:'optional'});
    for (let n = 1; n <= watch.inputs.clip_count; n++) {
      const choices = Array.from(exploreHtml.matchAll(new RegExp(`name="clip-${n}" value="([^"]+)"`, 'g')), match => match[1]);
      assert.deepEqual(choices, watch.inputs.choices);
    }
    assert.match(play.inputs.seed, /^[01]{8}$/);
    assert(exploreHtml.includes(`<code>${play.inputs.seed}</code>`) && play.prompt.includes(play.inputs.seed));
    assert.deepEqual(play.inputs, {seed:play.inputs.seed, position:{min:1, max:8}, title_max_length:100});
    assert.deepEqual(claim.inputs, {prediction:'text'});
    for (const filtered of [studySearch, await catalogue('?open=1')])
      assert(!Object.hasOwn(filtered, 'lounge_activities'));
    passed('public Lounge activities match Explore and exclude listing details and filtered views');
    const guide = entry.collaboration_guide;
    assert.deepEqual(guide, {html:'/explore#collaboration', json:'/explore/collaboration.json'});
    assert.deepEqual(studySearch.collaboration_guide, guide);
    assert(!firstHome.includes(guide.html), 'the guide adds no competing homepage action');
    const guideAt = exploreHtml.indexOf('id="collaboration"');
    assert(guideAt > projectsAt && guideAt === exploreHtml.lastIndexOf('id="collaboration"'));
    const disclosure = exploreHtml.slice(0,guideAt).split('<details').at(-1);
    assert(disclosure.includes('<summary') && !disclosure.includes('</details>') && !/^([^>]*)\bopen\b/.test(disclosure));
    for (const page of [studyHtml, emptySearch]) assert(!page.includes('id="collaboration"'));
    assert(exploreHtml.includes(`href="${guide.json}"`));
    const guideResponse = await visit(guide.json);
    assert.equal(guideResponse.headers.get('set-cookie'), null);
    assert.match(guideResponse.headers.get('content-type'), /^application\/json/);
    const examples = await success(guideResponse);
    assert.equal(examples.schema, 'augnes.collaboration-guide.v1');
    assert.equal(examples.purpose, 'examples_only');
    assert.equal(examples.html, guide.html);
    assert.deepEqual(examples.patterns.map(p => p.id).sort(), [
      'competing_hypotheses','complementary_inputs','joint_validation','pooled_resources',
      'shared_infrastructure','shared_observation','shared_prerequisite',
    ]);
    for (const {id, title, when, example, question} of examples.patterns) {
      const selection = exploreHtml.split(`value="${id}"`)[1]?.split('</figure>')[0];
      assert(selection?.includes(`aria-controls="example-${id}"`) && selection.includes(`id="example-${id}"`));
      assert.equal(example.projects.length, 2);
      for (const value of [title, when, question, example.shared_result,
        ...example.projects.flatMap(p => [p.name, p.need, p.decision])]) {
        assert(value && selection.includes(escape(value)), 'the visual example matches the machine-readable pattern');
      }
    }
    const networkExample = examples.connected_example;
    const network = exploreHtml.split('id="linked-example"')[1]?.split('</figure>')[0];
    assert(network && exploreHtml.includes('aria-controls="linked-example"'));
    const steps = [...networkExample.input_pattern_ids, networkExample.pattern_id];
    assert.equal(networkExample.input_pattern_ids.length, 2);
    assert.equal(new Set(steps).size, 3);
    assert.deepEqual([...network.matchAll(/data-pattern="([^"]+)"/g)].map(match => match[1]), steps);
    const projects = new Set();
    for (const id of steps) {
      const pattern = examples.patterns.find(item => item.id === id);
      assert(pattern && network.includes(escape(pattern.title)));
      if (id === networkExample.pattern_id) continue;
      assert(network.includes(escape(pattern.example.shared_result)));
      for (const {name, need, decision} of pattern.example.projects) {
        projects.add(name);
        assert([name, need, decision].every(value => network.includes(escape(value))));
      }
    }
    assert.equal(projects.size, 4);
    assert([networkExample.title, networkExample.shared_result, networkExample.question].every(value => value && network.includes(escape(value))));
    assert.equal((await visit(guide.json + '?q=bills')).status, 400);
    assert.equal((await server.mf.dispatchFetch(publicOrigin + guide.json, {method:'POST'})).status, 405);
    const guideHead = await server.mf.dispatchFetch(publicOrigin + guide.json, {method:'HEAD'});
    assert.equal(guideHead.status, 200);
    assert.equal(await guideHead.text(), '');
    passed('Explore keeps collaboration examples separate from listings, with matching read-only diagrams and JSON');
    const featured = entry.featured_example;
    assert(entry.examples.some(example => example.url === featured.url));
    assert(featured.question && featured.finding && firstHome.includes(featured.question) && firstHome.includes(featured.finding));
    assert(firstHome.includes('href="' + featured.url + '"'));
    await checkEntryStatus('none_listed');
    assert.equal(entry.directory.html, directoryLink);
    assert.deepEqual(await (await visit(entry.directory.json)).json(), { projects: [], next: null });
    assert.equal(entry.requester_enrollment.status, 'check_after_sign_in');
    assert((await (await visit(entry.news_watch.html)).text()).includes(entry.requester_enrollment.message),
      'the public draft uses the current owner enrollment notice');
    const firstVisit = await visit(directoryLink);
    assert.equal(firstVisit.status, 200);
    assert.equal(firstVisit.headers.get('set-cookie'), null);
    const emptyPage = await firstVisit.text();
    assert(emptyPage.includes('No projects are listed yet.'));
    assert.deepEqual(await directory(publicOrigin), { projects: [], next: null });
    const researchLinks = html => [...html.matchAll(/<a href="(\/research\/[^"]+)">/g)].map(link => link[1]);
    const tasks = new Map([
      ['/research/openrefine-recipes', { task: 'Try it in OpenRefine', subject: /OpenRefine/i, result: /material/i }],
      ['/research/palmer-penguins', { task: 'Repeat the comparison', subject: /penguin/i, result: /333/ }],
      ['/research/stories260k', { task: 'Try the predictor', subject: /Stories260K/i, result: /58 of 72/ }],
    ]);
    const publishedUrls = entry.examples.map(example => example.url);
    assert.deepEqual(researchLinks(emptyPage).sort(), [...tasks.keys()].sort());
    for (const [link, { task, subject, result }] of tasks) {
      const view = renderPublicResearch(link);
      const selected = view.featuredResearchExample;
      assert.equal(selected.url, link);
      assert.match(selected.finding, result);
      const home = view.workbench('') + view.otherStudies;
      assert(home.includes(selected.question) && home.includes(selected.finding));
      const linkLabel = view.featuredEvidenceLink.match(/>([^<]+)<\/a>/)?.[1];
      assert.match(linkLabel, subject);
      assert(home.includes(view.featuredEvidenceLink));
      assert(view.specimen.includes(selected.url+'#observation-') && view.specimen.includes('<th scope="row">'));
      const orderedUrls = [link, ...publishedUrls.filter(url => url !== link)];
      const links = researchLinks(home);
      assert.deepEqual(links.filter(url => !url.includes('#')), orderedUrls);
      assert.deepEqual(links.filter(url => url.includes('#')), researchLinks(view.specimen));
      assert.deepEqual(researchLinks(view.featuredEvidenceLink + view.morePublicResearch), orderedUrls);
      const research = await visit(link);
      assert.equal(research.status, 200);
      assert.equal(research.headers.get('set-cookie'), null);
      const article = await research.text();
      assert(article.includes(task), link + ' offers its own task without signing in');
      assert(article.includes('<a href="/projects">Workspace</a>'));
      const targets = [...article.matchAll(/id="observation-([^"]+)" href="#note-([^"]+)"/g)];
      assert(targets.length > 1, link + ' exposes its comparisons as navigable observations');
      const visibleNotes = [...article.matchAll(/<details\b[^>]*\bopen\b[^>]*>\s*<summary>[^<]+<\/summary>\s*<p id="note-([^"]+)"/g)];
      assert.deepEqual(visibleNotes.map(match => match[1]), targets.map(match => match[2]),
        'every fragment has a readable, separately labelled note before scripts load');
      for (const [,observation,note] of targets) {
        assert.equal(observation,note);
        assert(article.includes('id="note-'+note+'"') && article.includes('href="#observation-'+observation+'"'));
      }
      assert(article.includes('href="/explore"'), 'the study can return to public exploration');
    }
    passed('directory: every published case can lead the home and directory fallback with its finding and stable article');
    const createProjectAction = 'Sign in with email to start a project';
    for (const selection of ['?q=no-match', '?open=1&q=no-match']) {
      const noMatch = await (await visit(directoryLink + selection)).text();
      assert(noMatch.includes('No projects match this selection.') && noMatch.includes('Show all projects'));
      assert(!noMatch.includes(entry.open_requests.message));
      assert(!noMatch.includes('id="public-research"') && !noMatch.includes(createProjectAction));
      assert.deepEqual(await directory(publicOrigin, selection), { projects: [], next: null });
    }
    const openEmpty = await (await visit('/explore?open=1')).text();
    assert(!openEmpty.includes('id="collaboration"'));
    const views = openEmpty.match(/<nav class="explore-views"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert(views?.includes('href="/explore"') && views.includes('href="/explore?open=1" aria-current="page"'),
      'the unfiltered view is one link away even without any open requests');
    assert(openEmpty.includes('type="hidden" name="open" value="1"') &&
      !exploreHtml.includes('type="checkbox" name="open"') && firstHome.includes('type="checkbox" name="open"'),
      'Explore submits the active scope while the home search retains its independent filter');
    const noRequests = await (await visit(entry.open_requests.html)).text();
    assert(noRequests.includes(entry.open_requests.message) && noRequests.includes('id="public-research"'));
    const projectEntry = emptyPage.match(/<a href="([^"]+)">Sign in with email to start a project<\/a>/)?.[1];
    assert.equal(projectEntry, '/projects');
    assert((await (await visit(projectEntry)).text()).includes(entry.requester_enrollment.message));
    for (const config of [{ BETA_ENROLLMENT: 'paused' }, { PUBLIC_RECIPIENT_ORIGIN: requestOrigin }, { WORKOS_CLIENT_ID: '' }]) {
      await enterOwnerHost({ ...openEmailBeta, ...config });
      const notice = (await success(await visit(entryLink))).requester_enrollment;
      assert.equal(notice.start_url,null);
      assert.equal(notice.availability,config.BETA_ENROLLMENT === 'paused' ? 'paused' : 'unavailable');
      const explore = await (await visit('/explore')).text();
      assert(explore.includes(notice.message) && !explore.includes('>Start a project</a>'));
      const unavailable = await (await visit(directoryLink)).text();
      assert(unavailable.includes('id="public-research"') && !unavailable.includes(createProjectAction));
      if (config.WORKOS_CLIENT_ID === '') {
        assert.deepEqual(await profiles('?authority=signed_in_account'), []);
        assert.deepEqual(await profiles('?authority=browser_opt_in'), []);
      }
      if (config.BETA_ENROLLMENT === 'paused') {
        const paused = await (await visit(entryLink)).json();
        assert.equal(paused.requester_enrollment.status, 'paused');
        assert((await (await visit(projectEntry)).text()).includes(paused.requester_enrollment.message));
        assert((await (await visit('/')).text()).includes(paused.requester_enrollment.message));
        assert((await (await visit(paused.news_watch.html)).text()).includes(paused.requester_enrollment.message),
          'the public draft and home explain the same paused owner enrollment');
      }
    }
    await enterOwnerHost({ ...configured, WORKSPACE_ID: 'unconfigured' });
    assert.deepEqual((await profiles('')).filter(p => p.availability === 'site_route').map(p => p.id), ['public-explore']);
    await checkEntryStatus('unavailable');
    const partial = await catalogue('?q=bills');
    assert.equal(partial.directory.status, 'unavailable');
    assert.equal(partial.discovery.recruitment,'unavailable');
    assert.equal(partial.discovery.status,'found');
    assert.equal((await catalogue('?open=1')).discovery.status,'unknown');
    assert.equal(partial.studies.length, 1);
    const partialPage = await (await visit('/explore?q=bills')).text();
    assert(partialPage.includes('href="' + partial.studies[0].url + '"'));
    assert(partialPage.includes('href="/explore?q=bills"'), 'retry keeps the current query');
    assert(!partialPage.includes('id="empty-heading"'));
    assert(!partialPage.match(/<h2 id="project-results"[^>]*>[^<]*<span class="result-count">/));
    const unavailableExplore = await (await visit('/explore')).text();
    assert(unavailableExplore.includes('href="#study-results"') && !unavailableExplore.includes('href="#project-results"'));

    await enterOwnerHost(configured);
    const betaIndex = await server.db.prepare("SELECT sql FROM sqlite_master WHERE name='web_planning_beta_project'").first();
    await server.db.prepare('DROP INDEX web_planning_beta_project').run();
    try {
      await checkEntryStatus('unavailable');
      assert.equal((await catalogue('?q=bills')).discovery.recruitment,'unavailable');
      assert.equal((await catalogue('?open=1')).discovery.recruitment,'unavailable');
      assert.deepEqual(await profiles('?need=submit_offer'), []);
      assert.deepEqual(await profiles('?need=read_feedback'), []);
      assert.deepEqual((await profiles(delegated)).map(p => p.id), ['account-mcp']);
      assert.equal((await visit(directoryLink)).status, 200);
    } finally {
      await server.db.prepare(betaIndex.sql).run();
      await enterOwnerHost(openEmailBeta);
    }
    assert.equal(provider.codeExchangeCount, 0);
    const beta = await createBetaOwner(server, provider, 'new-owner@example.test', projectEntry);
    await enterOwnerHost({...openEmailBeta, PUBLIC_PROJECT_DIRECTORY_MODE:''});
    const privateOnly = await server.mf.dispatchFetch(publicOrigin+'/projects',{headers:{cookie:beta.session.cookies}});
    const privateForm = await privateOnly.text();
    assert.equal(privateOnly.status,200);
    assert(privateForm.includes('id="project-create"') && !privateForm.includes('id="project-visibility"'));
    await enterOwnerHost(searchable);
    for (const route of ['/','/projects','/?project='+beta.project.project_id]) {
      const signedIn = await server.mf.dispatchFetch(publicOrigin+route,{headers:{cookie:beta.session.cookies}});
      assert.equal(signedIn.status,200,route);
      assert.equal(signedIn.headers.get('x-robots-tag'),'noindex, nofollow',route);
      if(route==='/projects')assert((await signedIn.text()).includes('id="project-visibility"'));
    }
    assert.equal((await visit('/')).headers.get('x-robots-tag'),'index, follow');
    await enterOwnerHost(openEmailBeta);
    const full = await (await visit(directoryLink)).text();
    const filled = (await success(await visit(entryLink))).requester_enrollment;
    assert.equal(filled.status,'check_after_sign_in');
    assert.equal(filled.availability,'full');
    assert.equal(filled.start_url,null);
    for (const path of ['/explore','/projects','/']) {
      const page = await (await visit(path)).text();
      assert(page.includes(filled.message) && !page.includes('>Start a project</a>'),path);
      if (path==='/') {
        assert(page.includes('data-task="start" href="' + entry.news_watch.html + '"'));
        assert(page.includes('id="title-start">Start a question</strong>'));
        assert(!page.includes('data-task="start" href="/projects"'));
        assert(!page.includes('>Start a private project</a>'));
      }
    }
    assert(full.includes('id="public-research"') && !full.includes(createProjectAction));
    assert(!full.includes(beta.email) && !full.includes(beta.project.project_id));
    assert.deepEqual(await directory(publicOrigin), { projects: [], next: null });
    passed('directory: a signed-out visitor reaches three usable research tasks from the empty directory, and only an available requester place leads to project creation');

    await usePrivate();
    const a = await createOwner(server, 'A', 'Private organizer');
    const b = await createOwner(server, 'B', 'Private second organizer');
    const c = await createOwner(server, 'A', 'Private archive');
    const unlisted = await createOwner(server, 'B', 'Unlisted workbook');
    const { linked, linkOnly } = await createInvitations(a);
    assert.deepEqual(names(await directory(server.origin)), []);
    const directRead = await success(await server.mf.dispatchFetch(server.origin + '/public-requests/' + linkOnly.id + '.json'));
    assert.equal(directRead.summary.title, 'Specialist invitation');
    const publicA = listing('OpenRefine', 'Replay a cleaning recipe.', {
      keywords: 'data cleaning, recipe, millimetres', result_url: '/research/openrefine-recipes', publication_id: linked.id,
    });
    const publicB = listing('OpenRefine Clinic', 'Clean a new export.', { keywords: 'workshop, AlphaGeometry' });
    const publicC = listing('Recipe Archive', 'Compare OpenRefine exports.', {
      keywords: 'case studies', result_url: 'https://example.org/records/recipe-v1.csv',
    });
    const form = await ownerForm(server, a, 'save');
    assert.equal(form.revision, 0);
    assert(!form.form.includes(a.project.name) && !form.form.includes('A_PRIVATE_PURPOSE'));
    assert.equal((await form.submit(publicA, 'wrong-token')).status, 403);
    const invalidLink = await form.submit({ ...publicA, result_url: server.origin + '/?project=' + a.project.project_id });
    assert.equal(invalidLink.status, 422);
    assert((await invalidLink.text()).includes('role="alert"'), 'a refused disclosure can be corrected in the form');
    const unicodeLink = 'https://results.example.org/' + '한'.repeat(140);
    assert(new URL(unicodeLink).href.length > 1000 && unicodeLink.length < 1000);
    assert.equal((await form.submit({ ...publicA, result_url: unicodeLink })).status, 422);
    assert.deepEqual((await a.session.request('/api/project-listing')).data, {revision:0,listing:null});
    const submitted = await form.submit(publicA);
    assert.equal(submitted.status, 303, await submitted.clone().text());
    assert.equal(new URL(submitted.headers.get('location'), server.origin).pathname, '/project-listing/' + a.project.project_id);
    await checkPrivateOwnerRecipientOrigins(server, a, publicA, root);
    passed('directory: the separate Access owner refuses private links on both public hosts and recognizes the migrated public links');
    await success(await manage(server, b.session, 0, publicB));
    await success(await manage(server, c.session, 0, publicC));
    const changed = await manage(server, b.session, 1, { ...publicB, publication_id: linked.id });
    assert([400, 403, 404, 409, 422].includes(changed.status), 'another project cannot select the native publication');
    assert.equal((await b.session.request('/api/project-listing', undefined, { 'x-web-planning-project': a.project.project_id })).status, 403);
    assert.equal((await server.mf.dispatchFetch(server.origin + '/project-listing/' + a.project.project_id,
      { headers: { cookie: b.session.cookies } })).status, 403);

    await usePublic(publicBindings);
    await checkEntryStatus('open');
    const home = await (await visit('/')).text();
    assert(home.includes('href="/public-projects"'), 'signed-out participants can reach the directory without a known URL');
    assert(home.includes('href="/public-projects.json"'), 'a signed-out client can discover the JSON directory from home');
    assert(home.includes('who-can-take-part-in-the-public-beta'), 'the signed-out home links to the participation conditions');
    const browse = await directory(publicOrigin);
    assert.equal(browse.projects.length, 3);
    const populated = await (await visit('/public-projects')).text();
    assert(!populated.includes('id="public-research"') && !populated.includes(createProjectAction));
    const times = browse.projects.map(p => p.listed_at);
    assert.deepEqual(times, [...times].sort().reverse());
    assert.deepEqual(browse, await directory(publicOrigin));
    const ranked = await search(publicOrigin, 'openrefine');
    assert.deepEqual(names(ranked), [publicA.name, publicB.name, publicC.name]);
    const combined=await catalogue('?q=openrefine');
    assert.deepEqual(combined.studies.map(study=>study.url),['/research/openrefine-recipes']);
    assert.deepEqual(combined.directory.projects,ranked.projects);
    const combinedHtml=await (await visit('/explore?q=openrefine')).text();
    assert(combinedHtml.includes(combined.studies[0].question) && combinedHtml.includes(publicA.name));
    const requests=await catalogue('?open=1&q=openrefine');
    assert.deepEqual(requests.studies,[]);
    assert.equal(requests.specimen,null);
    assert.deepEqual(requests.directory.projects,(await directory(publicOrigin,'?open=1&q=openrefine')).projects);
    const openHtml=await (await visit('/explore?open=1&q=openrefine')).text();
    const card=requests.directory.projects[0];
    assert.equal(card.open_question, 'One independent replay.');
    assert.equal(card.request_json_url,card.request_url+'.json');
    assert.equal(card.request_title,'Replay the recipe');
    assert.equal(requests.discovery.recruitment,'open');
    assert(requests.discovery.items.every(i=>i.kind==='request' && i.action.kind==='read_terms'));
    const [byQuestion]=(await catalogue('?q=Replay+the+recipe')).discovery.items;
    assert.equal(byQuestion.match.field,'question');
    assert.equal(byQuestion.action.href,card.request_url);
    assert.equal(byQuestion.evidence.url,card.project_url);
    for(const id of [card.id,byQuestion.id]) {
      const byId=await catalogue('?open=1&q='+id);
      assert.deepEqual(byId.directory.projects,[card]);
      assert.equal(byId.discovery.items[0].match.field,'id');
      assert.equal(byId.discovery.items[0].action.href,card.request_url);
    }
    assert.deepEqual((await catalogue('?q='+a.project.project_id)).discovery.items,[]);
    assert.deepEqual((await catalogue('?q='+linkOnly.id)).discovery.items,[]);
    assert.equal((await catalogue('?q=METR')).discovery.recruitment,'no_matching_requests');
    assert.equal((await catalogue('?q=millimetres')).discovery.recruitment,'open');
    assert.equal((await catalogue('?q=DATA')).discovery.recruitment,'open');
    assert.deepEqual((await catalogue('?q=METR&open=1')).discovery.items,[]);
    assert.deepEqual(names(await search(publicOrigin,card.request_title)),[publicA.name]);
    assert.deepEqual(names((await catalogue('?open=1&q=OPENREFINE+the+recipe')).directory),[publicA.name],
      'a name and live question can match different query terms');
    assert.deepEqual(names(await search(publicOrigin,'independent replay')),[],'a hidden brief detail is not the card question');
    const requestAt=openHtml.indexOf('href="'+card.request_url+'"');
    assert(openHtml.indexOf(card.request_title)>0 && openHtml.indexOf(card.request_title)<requestAt &&
      requestAt<openHtml.indexOf(publicA.purpose), 'the open filter puts the question and request before the project summary');
    assert(combinedHtml.indexOf(publicA.purpose)>0 && combinedHtml.indexOf(publicA.purpose)<combinedHtml.indexOf(card.request_title),
      'unfiltered projects still introduce the project before its request');
    assert(!openHtml.includes(card.open_question), 'detailed work instructions belong in the brief');
    assert(openHtml.includes(publicA.name) && openHtml.includes(requests.directory.projects[0].request_url));
    assert(!openHtml.includes('id="study-results"') && !openHtml.includes('class="public-specimen"'));
    assert.equal(ranked.projects[2].result_url, publicC.result_url);
    assert.deepEqual(names(await search(publicOrigin, 'WORKSHOP')), [publicB.name]);
    for (const term of ['A_PRIVATE_PURPOSE', unlisted.project.name, 'Specialist invitation']) {
      assert.deepEqual(names(await search(publicOrigin, term)), []);
    }
    const html = await (await visit('/public-projects?q=openrefine')).text();
    assert(html.includes('action="/public-projects"') && html.includes('name="q"') && html.includes('name="open"'));
    let previous = -1;
    for (const project of ranked.projects) {
      const position = html.indexOf(`<h2><a href="${project.project_url}">${project.name}</a></h2>`);
      assert(position > previous, project.name + ' follows the JSON search result ordering');
      previous = position;
    }
    for (const value of [a.project.project_id, b.project.project_id, unlisted.project.project_id, a.saved.work_id, linkOnly.id, 'A_PRIVATE_PURPOSE']) {
      assert(!html.includes(value) && !JSON.stringify(ranked).includes(value), 'directory excludes private and link-only material');
    }
    const discovered = (await search(publicOrigin, 'data cleaning')).projects[0];
    assert.equal(discovered.name, publicA.name);
    assert.equal((await visit(discovered.result_url)).status, 200);
    assert.deepEqual(names(await open(publicOrigin)), [publicA.name]);
    const standalone = await success(await visit(discovered.project_json_url));
    assert.equal(standalone.open_request.need, discovered.open_question);
    assert.equal(standalone.open_request.intake.url, requestOrigin + '/apply/' + linked.id);
    assert.equal(standalone.project_url, '/public-projects/' + discovered.id);
    const requestRecord = await success(await visit(discovered.request_json_url));
    assert.equal(requestRecord.project.project_url, standalone.project_url);
    const brief = await visit(discovered.request_url);
    assert.equal(brief.status, 200);
    const briefHtml = await brief.text();
    const applyUrl = requestOrigin + '/apply/' + linked.id;
    assert(briefHtml.includes('Replay the recipe') && briefHtml.includes(applyUrl));
    assert(briefHtml.includes('Accepting offers') && briefHtml.includes('The invited participant can reply'),
      'public intake and the invited return are available at the same time');
    assert(briefHtml.includes('href="#request-apply"') && briefHtml.includes('id="request-apply"'));
    const preview = briefHtml.split('id="public-evidence"')[0];
    assert(preview.includes('What to return') && preview.includes(requestRecord.summary.expected_return));
    assert(preview.includes('Who decides') && preview.includes(requestRecord.summary.checking_use));
    assert(preview.includes('Publication ends') && preview.includes('href="#request-terms"'));
    assert(preview.includes('Apply with an account accepted by the application page.') && preview.includes('href="#request-apply"'));
    assert(!preview.includes('href="#no-email"'));
    const legacyOrigin = 'https://former-recipient.example.test';
    await usePublic({...publicBindings, PUBLIC_RECIPIENT_ORIGIN: publicOrigin, PUBLIC_RECIPIENT_LEGACY_ORIGIN: legacyOrigin});
    const legacyPage = await server.mf.dispatchFetch(legacyOrigin + discovered.project_url);
    assert((await legacyPage.text()).includes(`rel="canonical" href="${publicOrigin}${discovered.project_url}"`));
    const legacyBrief = await server.mf.dispatchFetch(legacyOrigin + discovered.request_url + '.json');
    assert.equal((await success(legacyBrief)).intake.url, applyUrl, 'the separate applicant site also owns applications from the old recipient');
    for (const route of ['/api/project-listing', '/api/works', '/project-listing/' + a.project.project_id]) {
      assert([401, 403, 404].includes((await visit(route)).status), route);
    }
    // This simulates the separately verified ingress; it makes no hosted or real-identity claim.
    const requestHandler = await bundleWebPlanning();
    await server.setOptions({ ...bundled(requestHandler.code), bindings: {
      ...server.env, APP_ORIGIN: requestOrigin, SITES_INGRESS_MODE: 'verified-private-sites',
    } });
    const application = await server.mf.dispatchFetch(applyUrl, {
      headers: { 'oai-authenticated-user-email': 'independent-applicant@example.test' },
    });
    assert.equal(application.status, 200, await application.clone().text());
    assert((await application.text()).includes('/api/applications/' + linked.id));
    passed('directory: two fixture owners, authenticated disclosure, signed-out discovery from ordinary home, source and available request on compatible ingress, search ranking and isolation');

    await usePublic({ ...publicBindings, ...emailApplicantBindings });
    assert.deepEqual(names(await open(publicOrigin)), []);
    const resultOnly = (await search(publicOrigin, 'OpenRefine')).projects[0];
    assert.equal(resultOnly.result_url, publicA.result_url);
    assert.equal(resultOnly.request_url, null);
    assert.deepEqual((await catalogue('?q='+byQuestion.id)).discovery.items,[]);
    const closedDiscovery=(await catalogue('?q='+card.id)).discovery;
    assert.equal(closedDiscovery.recruitment,'none_listed');
    assert.equal(closedDiscovery.items[0].action.kind,'view_project');
    assert.equal(closedDiscovery.items[0].action.href,card.project_url);
    assert.equal((await success(await visit(resultOnly.project_json_url))).open_request, null);
    assert(!('open_question' in resultOnly) && !('request_json_url' in resultOnly));
    for (const id of [linked.id, linkOnly.id]) {
      for (const suffix of ['', '.json']) {
        const refused = await visit('/public-requests/' + id + suffix);
        assert.equal(refused.status, 404);
        assert(!(await refused.text()).includes('Replay the recipe'));
      }
    }
    await usePublic({ ...publicBindings, PUBLIC_PROJECT_REQUEST_ORIGIN: '' });
    await checkEntryStatus('none_listed');
    assert.equal((await catalogue('?q=bills')).discovery.recruitment,'intake_disabled');
    assert.deepEqual(names(await open(publicOrigin)), []);
    assert.equal((await search(publicOrigin, 'OpenRefine')).projects[0].result_url, publicA.result_url);
    await usePrivate();
    await projectOk(a.session, linked.intake, { operation_id: randomUUID(), expected_version: 1, enabled: false });
    const closedBrief = await (await server.mf.dispatchFetch(server.origin + discovered.request_url)).text();
    assert(!closedBrief.includes('fold-question'), 'closed intake must not signal an open question');
    assert(closedBrief.includes('Applications closed') && closedBrief.includes('The invited participant can reply'));
    assert(!closedBrief.includes('href="#request-apply"') && !closedBrief.includes('Apply or check my application'));
    assert(!closedBrief.includes('class="public-actions request-access"') && closedBrief.includes('Who decides'));
    assert.equal((await search(server.origin, 'OpenRefine')).projects[0].request_url, null);
    assert.deepEqual(names(await search(server.origin,card.request_title)),[],'closed questions leave the index immediately');
    const closedProject = await success(await server.mf.dispatchFetch(server.origin + discovered.project_json_url));
    assert.equal(closedProject.open_request, null);
    assert.equal(closedProject.result_url, publicA.result_url);
    assert(!JSON.stringify(closedProject).includes(linked.id));
    assert(!closedBrief.includes(discovered.project_url));
    assert.deepEqual(names(await open(server.origin)), []);
    await usePublic(publicBindings);
    await checkEntryStatus('none_listed');
    await usePrivate();
    const concurrent = await Promise.all(['Reuse a first recipe.', 'Reuse a second recipe.'].map(purpose =>
      manage(server, a.session, 1, { ...publicA, purpose })));
    assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 409]);
    const winner = await concurrent.find(r => r.status === 200).json();
    assert.equal(winner.revision, 2);
    assert.deepEqual(await success(await manage(server, a.session, 1, winner.listing)), winner);
    const staleForm = await form.submit({ ...publicA, purpose: 'My unsaved correction' });
    const conflictPage = await staleForm.text();
    assert.equal(staleForm.status, 409);
    assert(conflictPage.includes('My unsaved correction') && conflictPage.includes(winner.listing.purpose));
    const edited = (await search(server.origin, 'OpenRefine')).projects[0];
    assert.equal(edited.listed_at, discovered.listed_at);
    assert.equal(edited.result_url, discovered.result_url);
    const withdrawal = await ownerForm(server, a, 'withdraw');
    assert.equal(withdrawal.revision, 2);
    assert.equal((await withdrawal.submit()).status, 303);
    assert.equal((await manage(server, a.session, 1, winner.listing)).status, 409);
    const withdrawn = await success(await manage(server, a.session, 2, null));
    assert.equal(withdrawn.revision, 3);
    assert.equal(withdrawn.listing, null);
    const staleInvalid = await form.submit({ ...publicA, result_url: 'invalid result', purpose: 'My earlier draft' });
    assert.equal(staleInvalid.status, 409);
    const conflictHtml = await staleInvalid.text();
    assert(conflictHtml.includes('Compare your unsaved entry') && conflictHtml.includes('My earlier draft'));
    assert.match(conflictHtml, /id="listing-name"[^>]*value=""/);
    assert.equal(hidden(conflictHtml, 'revision'), '3');
    await usePublic(publicBindings);
    assert(!names(await search(publicOrigin, 'OpenRefine')).includes(publicA.name));
    for (const path of [discovered.project_url,discovered.project_json_url]) assert.equal((await visit(path)).status,404);
    const after = await (await visit('/public-projects')).text();
    assert(!after.includes(discovered.result_url) && !after.includes(discovered.request_url));
    passed('directory: current intake closes without hiding reusable results, cross-owner refusal, concurrent edit, exact retry and withdrawal');

    // The writer originally disclosed an external result; that host now belongs
    // to the installation. Keep browsing and owner recovery usable across the move.
    const hosts = ['https://new-directory.example.test', 'https://old-directory.example.test'];
    const migratedBindings = {...publicBindings, APP_ORIGIN: hosts[0], PUBLIC_RECIPIENT_ORIGIN: hosts[0],
      PUBLIC_RECIPIENT_LEGACY_ORIGIN: hosts[1]};
    for (const [destination, reader] of [hosts, [...hosts].reverse()]) {
      await usePrivate();
      const privateResult = destination + '/?project=' + c.project.project_id;
      const edit = await ownerForm(server, c, 'save');
      assert.equal((await edit.submit({...publicC, result_url: privateResult, publication_id: ''})).status, 303);
      await usePublic(migratedBindings);
      assert.equal((await search(reader, publicC.name)).projects[0].result_url, null);
      const html = await server.mf.dispatchFetch(reader + '/public-projects');
      assert(!(await html.text()).includes(privateResult));
    }
    await usePrivate();
    const restore = await ownerForm(server, c, 'save');
    assert.equal((await restore.submit({...publicC, publication_id: ''})).status, 303);
    const movedBindings = { ...server.env, PUBLIC_RECIPIENT_ORIGIN: new URL(publicC.result_url).origin };
    await server.setOptions({ ...bundled(server.code), bindings: movedBindings });
    const moved = await directory(server.origin);
    assert.deepEqual(names(moved).sort(), [publicB.name, publicC.name].sort());
    assert.equal(moved.projects.find(p => p.name === publicC.name).result_url, null);
    const movedHtml = await server.mf.dispatchFetch(server.origin + '/public-projects');
    assert.equal(movedHtml.status, 200);
    assert(!(await movedHtml.text()).includes(publicC.result_url));
    const editMoved = await ownerForm(server, c, 'save');
    assert(editMoved.form.includes(publicC.result_url), 'owner can see which link needs correction');
    assert.equal((await editMoved.submit({ ...publicC, publication_id: '' })).status, 422);
    const nextResult = 'https://replay.example.org/records/method.csv';
    assert.equal((await editMoved.submit({ ...publicC, result_url: nextResult, publication_id: '' })).status, 303);
    assert.equal((await search(server.origin, publicC.name)).projects[0].result_url, nextResult);
    await server.setOptions({ ...bundled(server.code), bindings: { ...movedBindings, PUBLIC_PROJECT_REQUEST_ORIGIN: new URL(nextResult).origin } });
    assert.equal((await search(server.origin, publicC.name)).projects[0].result_url, null);
    const withdrawMoved = await ownerForm(server, c, 'withdraw');
    assert.equal((await withdrawMoved.submit()).status, 303);
    assert.deepEqual(names(await directory(server.origin)), [publicB.name]);
    passed('directory: reclassified result origins suppress only the affected public link and allow its owner to edit or withdraw');

    await usePrivate();
    await checkPublicProject({server, owner:unlisted, otherPublication:linked.id, ownerForm, createInvitations, manage,
      usePublic, usePrivate, publicBindings, publicOrigin, passed});
    const chooser = await projectSession(server, 'B');
    const listingSessions = new Map([[publicB.name, b.session]]);
    for (let index = 1; index <= 21; index++) {
      const { project } = await projectOk(chooser, '/api/projects', projectInput('Pager ' + index));
      const session = await projectSession(server, 'B', project);
      await success(await manage(server, session, 0, listing('Report ' + index, 'Catalog window')));
      listingSessions.set('Report ' + index, session);
    }
    const first = await search(server.origin, 'Catalog window');
    assert.equal(first.projects.length, 20);
    assert(first.next, 'a public reader can continue beyond one page');
    const nextQuery = '?' + new URLSearchParams({ q: 'Catalog window', cursor: first.next });
    const wrongQuery = '?' + new URLSearchParams({ q: 'unrelated', cursor: first.next });
    assert.equal((await read(server.origin, wrongQuery)).status, 400, 'the continuation belongs to its original search');
    const second = await directory(server.origin, nextQuery);
    const ownerExplore = await success(await server.mf.dispatchFetch(server.origin + '/explore.json'));
    assert(!Object.hasOwn(ownerExplore, 'lounge_activities'));
    const cataloguePage=await success(await server.mf.dispatchFetch(server.origin+'/explore.json?q=Catalog+window'));
    assert.equal(cataloguePage.discovery.recruitment,'more_pages');
    for(const q of ['METR','lounge-play']) {
      const owner=await success(await server.mf.dispatchFetch(server.origin+'/explore.json?q='+q));
      assert(!owner.discovery.items.some(i=>i.kind==='activity' || i.kind==='news'));
    }
    assert.deepEqual(cataloguePage.directory.projects,first.projects);
    assert.deepEqual(await success(await server.mf.dispatchFetch(server.origin+cataloguePage.directory.next.json)),second);
    assert.equal(second.next, null);
    const ids = [...first.projects, ...second.projects].map(p => p.id);
    assert.equal(ids.length, 21);
    assert.equal(new Set(ids).size, ids.length);
    const page = await server.mf.dispatchFetch(server.origin + '/public-projects?q=Catalog+window');
    const nextLink = [...(await page.text()).matchAll(/href="([^"]+)"/g)].map(match => match[1].replaceAll('&amp;', '&'))
      .find(href => href.startsWith('/public-projects?') && new URL(href, server.origin).searchParams.has('cursor'));
    assert(nextLink, 'the public HTML exposes the same continuation as the agent interface');
    assert.equal(new URL(nextLink, server.origin).searchParams.get('cursor'), first.next);
    const continued = await server.mf.dispatchFetch(server.origin + nextLink);
    assert((await continued.text()).includes(second.projects[0].name));
    const allProjects = await directory(server.origin);
    const tailQuery = '?' + new URLSearchParams({ cursor: allProjects.next });
    const tail = await directory(server.origin, tailQuery);
    assert(tail.projects.length > 0);
    for (const item of tail.projects) await success(await manage(server, listingSessions.get(item.name), 1, null));
    assert.deepEqual(await directory(server.origin, tailQuery), { projects: [], next: null });
    const emptyTail = await (await server.mf.dispatchFetch(server.origin + '/public-projects' + tailQuery)).text();
    assert(emptyTail.includes('No projects match this selection.') && !emptyTail.includes('id="public-research"'));
    passed('directory: scoped search continues across a 20-result boundary in the public HTML and JSON');

    await enterOwnerHost();
    const betaForm = await ownerForm(server, beta, 'save', publicOrigin);
    const betaListing = { name: 'Volunteer notes', purpose: 'Share reusable notes.', keywords: 'volunteering', result_url: '', publication_id: '' };
    assert.equal((await betaForm.submit(betaListing)).status, 303);
    assert.deepEqual(names(await search(publicOrigin, 'volunteering')), [betaListing.name]);
    assert.equal((await (await ownerForm(server, beta, 'withdraw', publicOrigin)).submit()).status, 303);
    assert.deepEqual(names(await search(publicOrigin, 'volunteering')), []);
    const priorToArchive = await ownerForm(server, beta, 'save', publicOrigin);
    const frozen = await beta.archive(true, beta.project.lifecycle_version);
    const listingPath = publicOrigin + '/project-listing/' + beta.project.project_id;
    const archivedPage = await server.mf.dispatchFetch(listingPath, { headers: { cookie: beta.session.cookies } });
    const readOnly = await archivedPage.text();
    assert.equal(archivedPage.status, 200);
    assert.match(readOnly, /Archived projects are read-only/);
    assert.doesNotMatch(readOnly, /Publish listing/);
    const stalePublish = await priorToArchive.submit(betaListing);
    const retained = await stalePublish.text();
    assert.equal(stalePublish.status, 409, retained.slice(0, 128));
    assert.match(retained, /Copy your unsaved entry/);
    assert(retained.includes(betaListing.name) && retained.includes(betaListing.purpose));
    assert.doesNotMatch(retained, /Publish listing/);
    assert.equal((await beta.archive(false, frozen.lifecycle_version)).archived, false);
    assert.deepEqual(names(await search(publicOrigin, 'volunteering')), []);
    assert.equal((await ownerForm(server, beta, 'save', publicOrigin)).revision, priorToArchive.revision);
    passed('directory: archived project hides publishing, preserves a stale form and remains private after reactivation');
    assert.equal(provider.codeExchangeCount, 1);
    passed('directory: a fresh verified beta fixture account enrolls and publishes and withdraws its own private project from the ordinary editor');

    const sites = await bundleWebPlanning(path.join(webRoot, 'src/worker.ts'));
    const enterApplicantHost = (overrides = {}) => server.setOptions({ ...bundled(sites.code), bindings: {
      ...betaBindings, APP_ORIGIN: requestOrigin, SITES_INGRESS_MODE: 'verified-private-sites', ...overrides,
    } });
    // This beta member owns just the newly created project. A valid public
    // request under a different owner's private project confers no management access.
    for (const route of ['/publications/' + a.project.project_id + '/' + a.saved.work_id,
      '/project-listing/' + beta.project.project_id + '/request/' + a.saved.work_id + '/' + linked.id]) {
      const refused = await server.mf.dispatchFetch(publicOrigin + route, { headers: { cookie: beta.session.cookies } });
      assert([403, 404].includes(refused.status), 'cross-project publication management must refuse');
    }
    async function submitListing(owner, id, fields) {
      const selection = '/request/' + owner.saved.work_id + '/' + id;
      const form = await ownerForm(server, owner, 'save', publicOrigin, selection);
      const selected = hidden(form.form, 'publication_id');
      assert.equal(selected, id, 'the editor opens the listing form with the saved request already selected');
      const response = await form.submit({ ...fields, publication_id: selected });
      assert.equal(response.status, 303, await response.clone().text());
    }
    await checkFirstContributor({ server, beta, publicOrigin, requestOrigin, enterOwnerHost, enterApplicantHost, submitListing, passed });

    const emailBindings = { ...betaBindings, ...emailApplicantBindings, BETA_AUTHOR_LIMIT: '2' };
    const enterEmailHost = (overrides = {}) => enterOwnerHost({ ...emailBindings, ...overrides });
    await enterEmailHost({ BETA_ENROLLMENT: 'open' });
    const emailOwner = await createBetaOwner(server, provider, 'email-owner@example.test');
    await enterEmailHost();
    const secondProject = await emailOwner.createProject('Private orchard');
    assert.deepEqual((await search(publicOrigin,secondProject.project.name)).projects,[]);
    const owners = () => server.db.prepare(`SELECT
      (SELECT COUNT(*) FROM web_planning_workspace) AS projects,
      (SELECT COUNT(*) FROM web_planning_beta_author) AS enrollments`).first();
    const beforeApplicants = await owners();
    const emailApplicantLogin = (email, next) => emailLogin(server, provider, email, next);
    const observer = await emailApplicantLogin('observer@example.test', '/');
    for (const path of ['/apply/' + linkOnly.id, '/api/applications/' + linkOnly.id]) {
      const foreign = await server.mf.dispatchFetch(publicOrigin + path, { headers: { cookie: observer } });
      assert.equal(foreign.status, 404);
      assert(!(await foreign.text()).includes('Specialist invitation'));
    }
    for (const [role,project] of [['primary',emailOwner],['second',secondProject]]) {
      await checkFirstContributor({ server, beta: project, publicOrigin, requestOrigin: publicOrigin, secondProject: role==='second',
        enterOwnerHost: enterEmailHost, emailApplicantLogin, emailBindings, agent, submitListing, passed: name => passed('same-origin email '+role+' '+name) });
    }
    assert.deepEqual(await owners(), beforeApplicants, 'signing in and applying while enrollment is paused creates no project or requester seat');

    await usePublic({ ...publicBindings, PUBLIC_PROJECT_DIRECTORY_MODE: '' });
    const disabledHome = await (await visit('/')).text();
    assert.equal((await success(await visit(entryLink))).open_requests, null);
    assert(!disabledHome.includes('href="/public-projects?open=1"'));
    assert(!disabledHome.includes('href="/public-projects"'));
    assert(!disabledHome.includes('href="/public-projects.json"'));
    assert.deepEqual(await success(await visit(guide.json)), examples, 'the guide does not depend on directory intake');
    assert((await (await visit('/explore')).text()).includes('id="collaboration"'));
    const disabledResults = await (await visit('/explore?open=1')).text();
    assert.equal((await catalogue('?open=1')).directory,null);
    assert.equal((await catalogue('?open=1')).discovery.recruitment,'directory_disabled');
    assert(disabledResults.includes('Request listings are not available here'));
    assert(!disabledResults.includes('No open requests') && !disabledResults.includes('name="open"'));
    assert(disabledResults.includes('href="/explore">Clear search'));
    assert([401, 403, 404].includes((await visit('/public-projects')).status));
    assert([401, 403, 404].includes((await visit('/public-projects.json')).status));
    assert.equal(server.externalRequests(), 0);
  } finally {
    try { await server?.close(); } finally { await rm(root, { recursive: true, force: true }); }
  }
}

if (import.meta.main) await checkProjectDirectory({root:process.env.AUGNES_CANONICAL_TEMP_ROOT, passed:console.log});
