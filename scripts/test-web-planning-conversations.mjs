import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { correspondence } from './agent-correspondence.mjs';
import { pathToFileURL } from 'node:url';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { accessSimulation } from './web-planning-local-runtime.mjs';
import { emailLogin, ownerForm } from './test-web-planning-project-directory.mjs';
import { independent, researchFixture, successor } from './web-planning-agent-research-fixture.mjs';

// A synthetic reader, project author, registered agent and Access operator share
// one disposable D1. No external identities or live requests are involved.
const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
const origin = 'https://recipient.example.test';
const privateOrigin = 'https://operator.example.test';
const api = '/api/agent-conversations';
const mode = { BETA_CONVERSATIONS: 'private-v1' };
const inbox = '/operator-inbox';

function client(dispatch, host, session = '') {
  return async (route, expected = 200) => {
    const url = new URL(route, host);
    assert.equal(url.origin, host);
    const response = await dispatch(url.href, { headers: { cookie: session }, redirect: 'manual' });
    const html = await response.text();
    assert.equal(response.status, expected, route + ' ' + html.slice(0, 160));
    if (expected === 200) assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    const cookie = [session, ...response.headers.getSetCookie().map(v => v.split(';')[0])].filter(Boolean).join('; ');
    return { html, async submit(id, fields = {}, status = 303) {
      const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(m => m[0]).find(f => f.includes('id="' + id + '"'));
      assert(form, 'missing ' + id + ' form at ' + route);
      assert.match(form, /method="post"/);
      const destination = new URL(form.match(/\baction="([^"]*)"/)?.[1] ?? '', url);
      assert.equal(destination.href, url.href);
      const body = new URLSearchParams();
      for (const [tag] of form.matchAll(/<(?:input|button)\b[^>]*>/g)) {
        const name = tag.match(/\bname="([^"]+)"/)?.[1];
        if (name && (tag.includes('type="hidden"') || name === 'action')) {
          body.set(name, tag.match(/\bvalue="([^"]*)"/)?.[1] ?? '');
        }
      }
      assert(body.get('csrf') && body.get('action'));
      for (const [key, value] of Object.entries(fields)) {
        assert(form.includes('name="' + key + '"'));
        body.set(key, value);
      }
      const posted = await dispatch(destination.href, { method: 'POST', redirect: 'manual',
        headers: { origin: host, cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() });
      const description = id + ' ' + posted.status + ' ' + (await posted.text()).slice(0, 160);
      if (Array.isArray(status)) assert(status.includes(posted.status), description);
      else assert.equal(posted.status, status, description);
      return { status: posted.status, location: posted.headers.get('location') };
    } };
  };
}

async function privateClient(server) {
  const { artifact, entrypoint } = await buildCloudflarePlanning(path.join(root, 'conversation-operator'));
  const { default: worker } = await import(pathToFileURL(path.join(artifact, entrypoint)).href);
  const env = { ...server.env, ...mode, APP_ORIGIN: privateOrigin,
    ACCESS_AUDIENCE: accessSimulation.aud, REQUEST_APPLICATION_MODE: 'verified-email-applicant-v1',
    PUBLIC_RECIPIENT_ORIGIN: origin, PUBLIC_PROJECT_REQUEST_ORIGIN: origin };
  // Miniflare replaces the D1 binding when the recipient policy changes.
  return (email, settings = {}) => client((url, init) => worker.fetch(new Request(url, init), { ...env, ...settings, DB: server.db },
    { access: { aud: accessSimulation.aud, getIdentity: async () => ({ email }) } }), privateOrigin);
}

const fixture = await researchFixture(root);
const { server, agent, visit, selected, configure, palmer, watch, provider, owner } = fixture;
try {
  const recipient = cookie => client((url, init) => server.mf.dispatchFetch(url, init), origin, cookie);
  const author = recipient(owner.session.cookies);
  const notes = '/project-notes/' + palmer.scope.project_id;
  const [card] = (await visit('/public-projects.json?q=Palmer')).projects;
  const detail = () => visit(card.project_json_url);
  const requestState = () => server.db.prepare(`SELECT
    (SELECT count(*) FROM web_planning_request_application) AS offers,
    (SELECT count(*) FROM web_planning_participation) AS grants,
    (SELECT count(*) FROM web_planning_beta_author) AS authors,
    (SELECT count(*) FROM web_planning_revision) AS revisions,
    (SELECT count(*) FROM web_planning_intake_event) AS intake_events`).first();
  const before = await requestState();
  const claims = { aud: origin + api, scope: 'augnes:conversations' };
  const registered = agent(independent, claims);
  const sent = async () => (await registered(api)).items;
  await selected();
  await registered(api, undefined, 404);
  assert.equal((await visit('/public-entry.json')).conversations, undefined);
  assert(!(await visit('/connect')).includes('/conversations/suggest'));
  await selected(independent, mode);
  const guide = (await visit('/public-entry.json')).conversations;
  assert.equal(guide.agent.url, api);
  assert.equal(guide.agent.scope, claims.scope);
  const discovery = await visit(guide.agent.metadata_url);
  assert.equal(discovery.resource, claims.aud);
  assert.deepEqual(discovery.conversations, guide.agent);
  assert.deepEqual(discovery.scopes_supported, [claims.scope]);
  assert((await visit('/connect')).includes(guide.suggest_url));
  assert((await visit('/conversations')).includes(guide.suggest_url));
  assert((await author('/project-listing/' + palmer.scope.project_id)).html.includes(notes));
  assert.equal((await detail()).private_note, undefined);
  await (await author(notes)).submit('open-notes');
  const { listing_id, revision, intake_id, url } = (await detail()).private_note;
  assert.equal(listing_id, card.id);
  assert.equal(url, '/conversations/note/' + listing_id + '/' + revision);
  assert((await visit(card.project_url)).includes(url));
  const project = { target: 'project', listing_id, revision, intake_id };
  const note = { ...project, operation_id: randomUUID(), body: 'Agent note on the group estimates.' };
  const idea = { target: 'operator', operation_id: randomUUID(), body: 'Agent suggestion to label the data year.' };
  await agent(successor, claims)(api, undefined, 403);
  await agent(independent, { scope: claims.scope })(api, undefined, 401);
  await agent(independent, { aud: claims.aud })(api, undefined, 403);
  await registered(api, { ...note, body: ' ' }, 422);
  await registered(api, { ...note, body: 'x'.repeat(501) }, 422);
  await registered(api, { ...note, body: 'Contact person@example.test' }, 422);
  await registered(api, { ...idea, listing_id, revision, intake_id }, 422);
  await registered(api, { ...note, history_position: 1 }, 422);
  const first = await registered(api, note);
  assert(first.id);
  assert.equal(first.listing_name, card.name);
  assert.equal(first.current_revision, revision);
  assert.equal(first.unread, false);
  assert.equal((await registered(api, note)).id, first.id);
  await registered(api, { ...note, body: 'Changed text.' }, 409);
  const second = await registered(api, idea);
  assert(second.id && second.id !== first.id);
  assert.deepEqual((await sent()).map(item => item.body).sort(), [note.body, idea.body].sort());
  fixture.check();

  // Email users can send both kinds of message without any agent registration.
  await configure(mode);
  assert.equal((await visit('/public-entry.json')).conversations.agent, null);
  await registered(api, undefined, 404);
  const login = async (email, next) => recipient(await emailLogin(server, provider, email, next));
  const readerEmail = 'reader@example.test';
  const reader = await login(readerEmail, url);
  const emailNote = 'Reader note on the sample size.';
  const emailIdea = 'Reader suggestion to clarify units.';
  const privateForm = await reader(url);
  await privateForm.submit('send-note', { csrf: '', body: 'Missing confirmation.' }, 403);
  const receipt = await (await reader(url)).submit('send-note', { body: emailNote });
  const thread = receipt.location.match(/^\/conversations#message-([a-f0-9-]+)$/)?.[1];
  assert(thread);
  const suggestion = await (await reader('/conversations/suggest')).submit('send-suggestion', { body: emailIdea });
  const suggestionId = suggestion.location.match(/^\/conversations#message-([a-f0-9-]+)$/)?.[1];
  const returned = (await reader('/conversations')).html;
  assert(returned.includes(emailNote) && returned.includes(emailIdea));
  assert(!returned.includes(note.body) && !returned.includes(idea.body));
  await reader(notes, 403);
  const operatorEmail = accessSimulation.identity.email;
  const publicLogin = await login(operatorEmail, '/conversations');
  await publicLogin(inbox, 404);
  assert(!(await publicLogin('/conversations')).html.includes(emailIdea));
  const other = await author('/project-notes/' + watch.scope.project_id);
  assert(!other.html.includes(note.body) && !other.html.includes(emailNote));
  const received = await author(notes);
  assert(received.html.includes(note.body) && received.html.includes(emailNote));
  assert(!received.html.includes(idea.body) && !received.html.includes(emailIdea));
  assert(!received.html.includes(independent) && !received.html.includes(readerEmail));
  const respond = 'respond-' + first.id;
  const update = { status: 'under_review', body: 'Checking the estimates.' };
  await received.submit(respond, { ...update, id: second.id }, 409);
  await received.submit(respond, { ...update, version: '1' }, 409);
  const racing = [update, { ...update, body: 'Rechecking the observations.' }];
  const results = await Promise.all(racing.map(fields => received.submit(respond, fields, [303, 409])));
  assert.deepEqual(results.map(r => r.status).sort(), [303, 409]);
  const winner = racing[results.findIndex(r => r.status === 303)];
  const answer = 'The sample size is now documented.';
  await received.submit('respond-' + thread, { status: 'accepted', body: answer });
  const newSession = await login(readerEmail, '/conversations');
  const history = await newSession('/conversations');
  assert(history.html.includes(answer) && !history.html.includes(winner.body));
  const unreadPage = await newSession('/conversations?unread=1');
  assert(unreadPage.html.includes(answer) && !unreadPage.html.includes(emailIdea));
  const read = 'read-' + thread;
  await history.submit(read);
  assert(!(await newSession('/conversations?unread=1')).html.includes(answer));
  const seen = (await reader('/conversations')).html;
  assert(seen.includes(answer) && !seen.includes('id="' + read + '"'));

  const access = await privateClient(server);
  const privateOnly = { PUBLIC_PROJECT_DIRECTORY_MODE: undefined };
  await access(operatorEmail)(inbox);
  await access(operatorEmail, { ...privateOnly, BETA_CONVERSATIONS: undefined })(inbox, 404);
  await access(operatorEmail, { ...privateOnly, PUBLIC_SUCCESSION_MODE: undefined })(inbox, 404);
  const operator = access(operatorEmail, privateOnly);
  const suggestions = await operator(inbox);
  await access(owner.email, privateOnly)(inbox, 403);
  await operator(notes, 404);
  await operator('/project-listing/' + palmer.scope.project_id, 404);
  assert((await operator('/')).html.includes('href="/operator-inbox"'));
  assert(suggestions.html.includes(idea.body) && suggestions.html.includes(emailIdea));
  assert(!suggestions.html.includes(note.body) && !suggestions.html.includes(emailNote));
  await suggestions.submit('respond-' + second.id, { csrf: '', status: 'accepted', body: 'Missing token.' }, 403);
  const defer = 'Waiting for the next release.';
  await suggestions.submit('respond-' + second.id, { status: 'deferred', body: defer });
  const pending = await operator(inbox + '?pending=1');
  assert(pending.html.includes(emailIdea) && !pending.html.includes(idea.body));
  const operatorReply = 'We will check the unit labels.';
  await pending.submit('respond-' + suggestionId, { status: 'under_review', body: operatorReply });
  const updates = (await newSession('/conversations?unread=1')).html;
  assert(updates.includes(operatorReply) && !updates.includes(defer));
  await selected(independent, mode);
  const deferred = (await sent()).find(item => item.id === second.id);
  assert.equal(deferred.status, 'deferred');
  assert.equal(deferred.responses[0].body, defer);
  const done = 'Data year added.';
  await (await operator(inbox)).submit('respond-' + second.id, { status: 'implemented', body: done });
  const items = await sent();
  assert.equal(items.length, 2);
  const reviewed = items.find(item => item.id === first.id);
  assert.equal(reviewed.status, 'under_review');
  assert.deepEqual(reviewed.responses.map(r => r.body), [winner.body]);
  const implemented = items.find(item => item.id === second.id);
  assert.equal(implemented.status, 'implemented');
  assert.deepEqual(implemented.responses.map(r => r.body), [defer, done]);
  assert(reviewed.unread && implemented.unread);
  const acknowledge = (id, version, status = 200) => registered(api, { acknowledge: id, version }, status);
  await acknowledge(thread, 1, 409);
  await acknowledge(second.id, 1, 409);
  assert((await sent()).every(entry => entry.unread), 'reading or a stale acknowledgement cannot clear a new reply');
  for (const item of items) {
    assert.deepEqual(await acknowledge(item.id, item.responses.length), { id: item.id, seen: item.responses.length });
  }
  assert((await sent()).every(entry => entry.unread === false));
  assert.deepEqual((await registered(api + '?unread=1')).items, []);
  await registered(api + '?unread=1&unread=1', undefined, 400);
  for (const route of [card.project_url, card.project_json_url, '/public-projects.json', '/public-requests/' + palmer.id + '.json']) {
    const publicText = JSON.stringify(await visit(route));
    for (const value of [note.body, idea.body, emailNote, emailIdea, answer, winner.body, operatorReply, defer, done, independent, palmer.scope.project_id]) {
      assert(!publicText.includes(value), 'private material in ' + route);
    }
  }

  const stale = await reader(url);
  await (await author(notes)).submit('close-notes');
  assert.equal((await detail()).private_note, undefined);
  await registered(api, { ...note, operation_id: randomUUID() }, 409);
  await (await author(notes)).submit('open-notes');
  assert.notEqual((await detail()).private_note.intake_id, intake_id);
  await stale.submit('send-note', { body: 'Before reopening.' }, 409);
  const current = (await detail()).private_note;
  const edit = await ownerForm(server, owner, 'save', origin);
  // Form order differs from the published chronological order.
  const milestone = (n, title, date) => Object.fromEntries(Object.entries({
    title, date, work: '', question: '', observation: '', decision: '', limits: '', next_question: '',
  }).map(([field, value]) => ['history.' + n + '.' + field, value]));
  assert.equal((await edit.submit({ name: 'Revised Palmer project', purpose: 'Compare the slopes by group.',
    keywords: 'public methods', result_url: '/research/palmer-penguins', publication_id: palmer.id,
    goal: '', background: '', status: '', highlight: '', uncertainty: '', next_question: '',
    ...milestone(1, 'Grouped estimates', '2026-11-02'), ...milestone(2, 'Sample selection', '2026-10-20') })).status, 303);
  assert.equal((await detail()).private_note, undefined);
  await registered(api, { ...note, intake_id: current.intake_id, operation_id: randomUUID() }, 409);
  await reader(url, 409);
  const revised = await author(notes);
  assert(revised.html.includes(emailNote));
  const followUp = 'The original comparison still stands.';
  await revised.submit(respond, { status: 'accepted', body: followUp });
  const old = (await sent()).find(item => item.id === first.id);
  assert.equal(old.listing_name, card.name);
  assert.equal(old.revision, revision);
  assert.equal(old.current_revision, revision + 1);
  assert.equal(old.responses.at(-1).body, followUp);
  assert.equal(old.unread, true);
  assert.deepEqual((await registered(api + '?unread=1')).items.map(i => i.id), [old.id]);

  await revised.submit('open-notes');
  const next = await detail();
  const anchored = { ...note, operation_id: randomUUID(), history_position: 1,
    revision: next.revision, intake_id: next.private_note.intake_id, body: 'Check the first sample.' };
  await registered(api, { ...anchored, history_position: 3 }, 422);
  const indexed = await registered(api, anchored);
  assert.equal(indexed.history_position, 1);
  assert.equal(indexed.history_title, 'Sample selection');
  assert.equal(indexed.listing_name, next.name);
  await registered(api, { ...anchored, history_position: 2 }, 409);
  // Start with the recipient's agent registration and offer routes OFF.
  // The real Node client and both Worker bundles use disposable identities.
  const profile = path.join(root, 'correspondent');
  let lastRequest;
  const dispatch = async (url, init) => {
    assert.equal(new URL(url).origin, origin);
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    const { method, headers, body } = init;
    if (headers?.authorization) {
      assert.equal(new URL(url).pathname, api);
      lastRequest = { method, headers, body };
    }
    return server.mf.dispatchFetch(url, { method, headers, body });
  };
  const cli = (action, args = [], body) =>
    correspondence([action, profile, ...args], { dispatch, text: async () => body });
  const request = await cli('init', [origin]);
  const requestFile = await readFile(request.public_request, 'utf8');
  assert(!requestFile.includes('"d"') && !requestFile.includes('"key"'));
  const policy = await correspondence(['policy', request.public_request, origin, server.env.WORKSPACE_ID, 'open']);
  const invited = (changes = {}, extra = {}) => configure({ ...mode, WORKOS_AGENT_ISSUER: undefined,
    BETA_AGENT_RESEARCH: undefined, BETA_CONVERSATION_KEY: JSON.stringify({ ...policy, ...changes }), ...extra });
  const connections = () => server.db.prepare('SELECT count(*) AS n FROM web_planning_agent_connection').first();
  const participantCount = await connections();
  await assert.rejects(cli('list'), /invited_route_unavailable/);
  for (const invalid of [{ origin: privateOrigin }, { workspace_id: randomUUID() }, { expires: policy.starts },
    { expires: policy.starts + 86_400_001 }, { public_key: { ...policy.public_key, d: 'private' } }]) {
    await invited(invalid);
    assert.equal((await visit('/public-entry.json')).conversations.agent, null);
  }
  await invited({}, { BETA_AGENT_REGISTRATION: independent, WORKOS_AGENT_ISSUER: 'https://agent-authkit.example.test' });
  await registered(api, undefined, 404);
  await invited({}, { BETA_AGENT_CONTROL: 'maintenance' });
  assert.equal((await visit('/public-entry.json')).conversations.agent, null);
  await invited();
  const entry = await visit('/public-entry.json');
  assert.equal(entry.conversations.agent.registration, 'invited_key');
  assert(!JSON.stringify(entry).includes(policy.invitation) && !JSON.stringify(entry).includes(policy.public_key.x));
  assert.equal((await detail()).open_request?.intake?.agent, undefined);
  assert((await visit('/connect')).includes('AGENT_CORRESPONDENCE.md'));
  await visit(guide.agent.metadata_url, undefined, 404);
  await visit(api, undefined, 401);
  await registered(api, undefined, 401);
  assert.deepEqual(await cli('list'), { items: [], next_cursor: null });
  const readProof = lastRequest;
  const sentTo = (route, init) => server.mf.dispatchFetch(origin + route, init).then(r => r.status);
  assert.equal(await sentTo(api + '?unread=1', readProof), 401);
  assert.equal(await sentTo('/api/agent-applications', readProof), 404);
  assert.equal(await sentTo('/api/agent-projects', readProof), 404);
  assert.equal(await sentTo(api, { ...readProof, headers: { ...readProof.headers, cookie: 'unrelated=1' } }), 403);
  const toOperator = await cli('preview', ['operator'], 'Could Connect show when a project welcomes notes?');
  const toAuthor = await cli('preview', [card.id, '1'], 'Which sample selection rule changed between editions?');
  assert.equal(toAuthor.history, 'Sample selection');
  assert.equal(toAuthor.message.revision, next.revision);
  assert.equal((await cli('list')).items.length, 0);
  await assert.rejects(cli('send', ['x']), /invalid_input/);
  const ideaReceipt = await cli('send', [toOperator.confirmation]);
  const proof = lastRequest;
  assert.equal(await sentTo(api, { ...proof, body: JSON.stringify(toAuthor.message) }), 401);
  assert.equal(await sentTo(api, { method: 'GET', headers: proof.headers }), 401);
  assert.equal((await cli('send', [toOperator.confirmation])).id, ideaReceipt.id);
  const noteReceipt = await cli('send', [toAuthor.confirmation]);
  assert.equal(noteReceipt.history_title, toAuthor.history);
  assert.equal((await cli('list')).items.length, 2);
  const projectPage = await author(notes);
  const operatorPage = await operator(inbox);
  assert(projectPage.html.includes(noteReceipt.body) && !projectPage.html.includes(ideaReceipt.body));
  assert(operatorPage.html.includes(ideaReceipt.body) && !operatorPage.html.includes(noteReceipt.body));
  for (const page of [projectPage.html, operatorPage.html, JSON.stringify(await detail())]) {
    assert(!page.includes(policy.public_key.x) && !page.includes(request.fingerprint) && !page.includes(policy.invitation));
  }
  await projectPage.submit('respond-' + noteReceipt.id, { status: 'under_review', body: 'Checking the selection rule.' });
  await operatorPage.submit('respond-' + ideaReceipt.id, { status: 'deferred', body: 'Revisit when owners enable notes.' });
  const replies = (await cli('unread')).items;
  assert.equal(replies.length, 2);
  assert.equal(replies.find(r => r.id === noteReceipt.id).responses[0].body, 'Checking the selection rule.');
  assert.equal(replies.find(r => r.id === ideaReceipt.id).status, 'deferred');
  await cli('ack', [noteReceipt.id, '1']);
  assert.deepEqual((await cli('unread')).items.map(r => r.id), [ideaReceipt.id]);
  await invited({ mode: 'read_only' });
  assert.equal(await sentTo(api, proof), 403);
  assert.equal((await cli('list')).items.length, 2);
  await invited({ invitation: randomUUID() });
  await assert.rejects(cli('list'), /recipient_http_401/);
  const otherProfile = path.join(root, 'other-correspondent');
  const otherKey = await correspondence(['init', otherProfile, origin]);
  const otherPolicy = await correspondence(['policy', otherKey.public_request, origin, server.env.WORKSPACE_ID, 'open']);
  await invited(otherPolicy);
  await assert.rejects(cli('list'), /recipient_http_401/);
  assert.equal((await correspondence(['list', otherProfile], { dispatch })).items.length, 0);
  await invited();
  const staleDraft = await cli('preview', [card.id], 'Check the current source before using this method.');
  await (await author(notes)).submit('close-notes');
  await assert.rejects(cli('preview', [card.id], 'No intake.'), /project_notes_closed/);
  await assert.rejects(cli('send', [staleDraft.confirmation]), /recipient_http_409/);
  assert.equal((await cli('send', [toAuthor.confirmation])).id, noteReceipt.id);
  for (let i = 0; i < 3; i++) {
    const extraDraft = await cli('preview', ['operator'], 'Check the label on activity ' + (i+1) + '.');
    await cli('send', [extraDraft.confirmation]);
  }
  const overBudget = await cli('preview', ['operator'], 'One more suggestion.');
  await assert.rejects(cli('send', [overBudget.confirmation]), /recipient_http_429/);
  assert.equal((await cli('send', [toOperator.confirmation])).id, ideaReceipt.id);
  assert.equal((await cli('list')).items.length, 5);
  assert.deepEqual(await connections(), participantCount);
  await configure(mode);
  assert.equal(await sentTo(api, proof), 404);
  await selected(independent, mode);
  assert(!(await sent()).some(item => item.id === noteReceipt.id || item.id === ideaReceipt.id));
  console.log('Invited client sent both messages, recovered both replies and preserved registration and project boundaries.');

  const withdraw = await ownerForm(server, owner, 'withdraw', origin);
  assert.equal((await withdraw.submit()).status, 303);
  const retained = await sent();
  const withdrawn = retained.find(item => item.id === indexed.id);
  assert.equal(withdrawn.current_revision, null);
  assert.equal(withdrawn.history_title, indexed.history_title);
  assert.equal(withdrawn.listing_name, indexed.listing_name);

  // Admission to an ordinary request remains the only first step in limited mode.
  const limited = state => configure({ ...mode, BETA_AGENT_INTAKE: JSON.stringify({
    mode: state, publications: [palmer.id], max_participants: 2, daily_calls: 20,
    daily_calls_per_participant: 10, suspended: [],
  }) });
  await limited('open');
  const fresh = agent(successor, claims);
  const extra = { ...idea, operation_id: randomUUID(), body: 'Add a date to each update.' };
  await fresh(api, undefined, 403);
  await fresh(api, extra, 403);
  const usage = () => server.db.prepare('SELECT count(*) AS participants, sum(calls) AS calls FROM web_planning_agent_connection').first();
  assert.deepEqual(await sent(), retained);
  assert.deepEqual(await usage(), { participants: 1, calls: 1 });
  await limited('read_only');
  await registered(api, extra, 403);
  await acknowledge(old.id, old.responses.length, 403);
  assert.deepEqual(await sent(), retained);
  assert.equal((await usage()).participants, 1);
  await selected(independent, mode);
  const fourth = await registered(api, extra);
  const fifth = { ...idea, operation_id: randomUUID(), body: 'Specify the time zone too.' };
  const last = await registered(api, fifth);
  assert.notEqual(fourth.id, last.id);
  await registered(api, { ...idea, operation_id: randomUUID() }, 429);
  assert.equal((await registered(api, fifth)).id, last.id);
  assert.equal((await sent()).length, 5);
  assert.deepEqual(await requestState(), before);
  console.log('Synthetic reader, author, registered agent and Access operator verified private delivery, competing replies, opt-in, stale forms and limited admission. Public request state unchanged.');
} finally {
  await server.close();
}
