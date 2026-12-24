import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';

const issuer = 'https://agent-authkit.example.test';
const secondIssuer = 'https://second-agent.example.test';
const registration = 'agent_reg_01JZ0000000000000000000001';
const other = 'agent_reg_01JZ0000000000000000000002';
const withoutOffer = 'agent_reg_01JZ0000000000000000000003';

function agentSigningKey(publicOrigin) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'agent-offer-key', alg: 'RS256', use: 'sig' };
  return {
    jwk,
    token(changes = {}) {
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: issuer, aud: publicOrigin + '/api/agent-applications', sub: registration,
        scope: 'augnes:offer', iat: now, exp: now + 300, jti: randomUUID(), ...changes };
      const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
      const input = encode({ alg: 'RS256', kid: jwk.kid, typ: 'JWT' }) + '.' + encode(claims);
      return input + '.' + sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url');
    },
  };
}

// The local Worker receives only the fixture's public keys over the simulated
// provider connection. Signing keys stay with their separate test clients.
export function agentOfferFixture(publicOrigin, emailProvider) {
  const signingKey = agentSigningKey(publicOrigin);
  let keyReads = 0;
  return {
    get emailSignIns() { return emailProvider.codeExchangeCount; },
    get keyReads() { return keyReads; },
    token: signingKey.token,
    fetch(request) {
      const origin = new URL(request.url).origin;
      if (![issuer, secondIssuer].includes(origin)) return emailProvider.fetch(request);
      assert.equal(request.method, 'GET');
      assert.equal(request.url, origin + '/oauth2/jwks');
      keyReads++;
      return Response.json({ keys: [signingKey.jwk] });
    },
  };
}

export async function checkAgentOffer({ server, publicOrigin, brief, publicationId, management, scope, owner,
  grants, privateFile, enterOwnerHost, publicRead, agent, passed }) {
  const collection = publicOrigin + '/api/agent-applications';
  const endpoint = collection + '/' + publicationId;
  const participants = new Map();
  let authentication;
  const enable = (id = registration, origin = issuer) => {
    authentication = { issuer: origin, registration_id: id };
    return enterOwnerHost({ WORKOS_AGENT_ISSUER: origin, BETA_AGENT_REGISTRATION: id });
  };
  const connections = () => server.db.prepare('SELECT * FROM web_planning_agent_connection ORDER BY connection_key').all();
  const initial = (await connections()).results;
  const offer = 'I can replay the published counting procedure.';
  const emailSignIns = agent.emailSignIns;
  const keyReads = agent.keyReads;
  const get = (token, url = endpoint) => server.mf.dispatchFetch(url, { headers: { authorization: 'Bearer ' + token } });
  const post = (token, body, url = endpoint) => server.mf.dispatchFetch(url, {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  async function result(response) {
    const text = await response.text();
    assert.equal(response.status, 200, text.slice(0, 300));
    const state = JSON.parse(text);
    const id = state.subject.participant_id;
    assert.match(id, /^[0-9a-f]{32}$/);
    const key = JSON.stringify(authentication);
    if (!participants.has(key)) {
      assert(![...participants.values()].includes(id));
      participants.set(key, id);
    }
    const attribution = { participant_id: participants.get(key), authentication };
    assert.deepEqual(state.subject, { kind: 'registered_agent', ...attribution,
      executor: { host: 'unknown', model: 'unknown', controller: 'unknown' },
      authority: { basis: 'independent_selected_registration', scope: 'augnes:offer', user_delegation: 'not_used' } });
    assert.deepEqual(state.offer_attribution, state.application || state.items?.length ? attribution : null);
    return state;
  }
  async function denied(response, statuses) {
    const text = await response.text();
    assert(statuses.includes(response.status), 'unexpected HTTP ' + response.status + ' ' + text.slice(0, 200));
    assert(!text.includes(offer), 'a refusal must not expose the private offer');
  }
  async function index(token, cursor) {
    const response = await get(token, collection + (cursor ? '?cursor=' + cursor : ''));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('set-cookie'), null);
    const page = await result(response);
    assert.deepEqual(Object.keys(page).sort(), ['items', 'next', 'offer_attribution', 'schema', 'subject']);
    assert.equal(page.schema, 'augnes.agent-applications.v1');
    assert.equal(page.next, null, 'these two project journeys fit on one page');
    const publicationIds = page.items.map(item => item.publication_id);
    assert.deepEqual(publicationIds, [...new Set(publicationIds)].sort());
    for (const item of page.items) {
      assert.deepEqual(Object.keys(item).sort(),
        ['actions', 'expires', 'id', 'offer_excerpt', 'owner_interested', 'publication_id', 'source_url', 'status', 'status_url']);
      assert.equal(item.source_url, publicOrigin + '/public-requests/' + item.publication_id);
      assert.equal(item.status_url, collection + '/' + item.publication_id);
      assert.deepEqual(item.actions, ['check_response']);
    }
    return page.items;
  }
  function assertCurrentOffer(items, application, excerpt = offer) {
    const entries = items.filter(item => item.publication_id === publicationId);
    assert.deepEqual(entries, application ? [{ id: application.id, publication_id: publicationId,
      offer_excerpt: excerpt, status: application.status, owner_interested: application.owner_interested, expires: application.expires,
      source_url: brief, status_url: endpoint, actions: ['check_response'] }] : []);
    return entries[0];
  }

  assert.equal((await publicRead(brief + '.json')).intake.agent, undefined);
  await denied(await get(agent.token()), [404]);
  await denied(await get(agent.token(), collection), [404]);
  assert.equal(agent.keyReads, keyReads);
  await enable();
  const projection = await publicRead(brief + '.json');
  assert.equal(projection.intake.agent.admission, 'selected_registration');
  assert.equal(projection.intake.agent.url, endpoint);
  assert.equal(projection.intake.agent.requester_seat_required, false);
  assert.equal(projection.intake.agent.private_file_access, false);
  assert.deepEqual(projection.intake.agent.shared_with_owner, ['offer', 'registration_id']);
  assert(!(await publicRead(brief)).includes(registration));
  const body = { operation_id: randomUUID(), publication_fingerprint: projection.source.publication_fingerprint, offer };
  const challenge = await server.mf.dispatchFetch(endpoint);
  const metadataUrl = challenge.headers.get('www-authenticate')?.match(/resource_metadata="([^"]+)"/)?.[1];
  await denied(challenge, [401]);
  assert(metadataUrl, 'the agent can discover the resource metadata from the challenge');
  assert.equal(metadataUrl, projection.intake.agent.resource_metadata);
  assert.equal(new URL(metadataUrl).origin, publicOrigin);
  const metadata = await publicRead(metadataUrl);
  assert.equal(metadata.resource, collection);
  assert.deepEqual(metadata.authorization_servers, [issuer]);
  assert(metadata.scopes_supported.includes('augnes:offer'));
  const indexChallenge = await server.mf.dispatchFetch(metadata.resource);
  assert.equal(indexChallenge.headers.get('www-authenticate'), challenge.headers.get('www-authenticate'));
  await denied(indexChallenge, [401]);
  const foreignSigner = agentSigningKey(publicOrigin);
  for (const token of [foreignSigner.token(), agent.token({ iss: 'https://other.example.test' }),
    agent.token({ aud: publicOrigin }), agent.token({ iat: 1, exp: 2 })]) {
    await denied(await post(token, body), [401]);
  }
  for (const changes of [{ sub: other }, { scope: 'read:public' }, { act: { sub: 'user_fixture' } }]) {
    await denied(await post(agent.token(changes), body), [403]);
  }
  const token = agent.token();
  await denied(await get(agent.token({ scope: 'read:public' }), collection), [403]);
  const writeIndex = await post(token, body, collection);
  assert.equal(writeIndex.headers.get('allow'), 'GET');
  await denied(writeIndex, [405]);
  for (const query of ['?cursor=invalid', '?cursor=' + publicationId + '&cursor=' + publicationId, '?project=all'])
    await denied(await get(token, collection + query), [400]);
  assert.deepEqual((await connections()).results, initial, 'discovery and refused requests create no connections');
  const [previous, concurrent] = await Promise.all([index(token), index(agent.token({ host: 'A', model: 'B' }))]);
  assert.deepEqual(concurrent, previous);
  assertCurrentOffer(previous, null);
  const before = await result(await get(token));
  assert.equal(before.available, true);
  assert.equal(before.application, null);
  assert.equal(before.publication_fingerprint, body.publication_fingerprint);
  const [offered, simultaneous] = await Promise.all([token, agent.token()].map(async credential =>
    result(await post(credential, body))));
  assert.deepEqual(simultaneous, offered);
  assert.equal(offered.application.offer, offer);
  assert.equal(offered.application.id, body.operation_id);
  assert.equal(offered.application.status, 'pending');
  assert.equal(offered.application.owner_interested, false);
  assert.equal(offered.application.grant_url, null);
  const participant = offered.subject.participant_id;
  const digest = value => createHash('sha256').update(value).digest('hex');
  const login = 'workos-agent/' + digest(issuer) + '/' + registration;
  const provenance = () => server.db.prepare(`SELECT applicant_login,applicant_hash,agent_participant_id FROM web_planning_request_application
    WHERE publication_id=? AND application_id=?`).bind(publicationId, body.operation_id).first();
  const frozen = { agent_participant_id: participant, applicant_login: login, applicant_hash: 'sha256:' + digest(login) };
  assert.deepEqual(await provenance(), frozen);
  const renewed = agent.token({ host: 'C', model: 'D', sid: randomUUID(), name: 'Another label' });
  assert.notEqual(renewed, token);
  const submitted = await index(renewed);
  const listed = assertCurrentOffer(submitted, offered.application);
  assert.deepEqual(submitted.filter(item => item.publication_id !== publicationId), previous);
  assert.deepEqual(await index(renewed, publicationId), submitted.filter(item => item.publication_id > publicationId));
  assert.deepEqual(await result(await get(renewed, listed.status_url)), offered);
  assert.deepEqual((await publicRead(listed.source_url + '.json')).summary, projection.summary);
  assert.deepEqual(await result(await post(renewed, body)), offered);
  await denied(await post(renewed, { ...body, offer: 'A different offer.' }), [409]);
  await denied(await post(renewed, { ...body, operation_id: randomUUID() }), [409]);
  const queue = await owner.request(management);
  for (const view of [queue, await publicRead(brief + '.json'), await publicRead(brief)]) {
    assert(!JSON.stringify(view).includes(participant));
  }
  const matches = queue.applications.filter(row => row.id === body.operation_id);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].applicant_kind, 'agent_registration');
  assert(matches[0].applicant.includes(registration) && !matches[0].applicant.includes('@'));
  assert.equal(matches[0].offer, offer);
  assert(!(await publicRead(brief)).includes(offer));
  assert(!JSON.stringify(await publicRead(brief + '.json')).includes(registration));
  await enable(other);
  const otherToken = agent.token({ sub: other, name: 'Another label' });
  assert.equal((await result(await get(otherToken))).application, null);
  assertCurrentOffer(await index(otherToken), null);
  await denied(await get(renewed), [403]);
  await denied(await get(renewed, collection), [403]);
  await denied(await post(renewed, body), [403]);
  const otherPrefix = 'I can check ';
  const otherText = otherPrefix.trimEnd() + '\r\n\t' + '📊'.repeat(160);
  const otherExcerpt = otherPrefix + '📊'.repeat(159 - otherPrefix.length) + '…';
  const otherOffer = await result(await post(otherToken, { ...body,
    operation_id: randomUUID(), offer: otherText }));
  assertCurrentOffer(await index(agent.token({ sub: other })), otherOffer.application, otherExcerpt);
  await enable(registration, secondIssuer);
  await denied(await get(renewed, collection), [401]);
  const foreign = agent.token({ iss: secondIssuer });
  assert.deepEqual(await index(foreign), []);
  assert.equal((await result(await get(foreign))).application, null);
  await enable();
  assert.equal((await result(await get(agent.token()))).application.id, body.operation_id);
  assert.deepEqual(await index(agent.token()), submitted);
  passed('mailbox-free agent: two admitted registrations rediscover their own offer on fresh connections and follow the source and status links');

  const target = { ...scope, application_id: body.operation_id };
  await owner.request(management + '/interest', target);
  await owner.request(management + '/interest', target);
  const interested = (await result(await get(agent.token()))).application;
  assert.equal(interested.offer, offer);
  assert.equal(interested.status, 'pending');
  assert.equal(interested.owner_interested, true);
  assert.equal(interested.grant_url, null);
  assertCurrentOffer(await index(agent.token()), interested);
  await owner.request(management + '/decide', { ...target, operation_id: randomUUID(), decision: 'approve',
    indices: [0], expires: Date.now() + 3_600_000, brief: 'Check the selected file.', next_action: 'Return the count.' }, 409);
  assert.deepEqual(await grants(), []);
  await denied(await get(renewed, new URL(privateFile, publicOrigin).href), [401, 403]);
  await denied(await get(renewed, publicOrigin + '/api/account/overview'), [401, 403]);
  const decline = { ...target, operation_id: randomUUID(), decision: 'decline' };
  await owner.request(management + '/decide', decline);
  await owner.request(management + '/decide', decline);
  const declined = (await result(await get(agent.token()))).application;
  assert.equal(declined.status, 'declined');
  assertCurrentOffer(await index(agent.token()), declined);
  assert.deepEqual(await provenance(), frozen);
  // Simulate a lost binding in temporary D1 and restore the exact fixture.
  const values = [scope.workspace_id, login, participant];
  const removed = await server.db.prepare(`DELETE FROM web_planning_agent_connection
    WHERE workspace_id=? AND connection_key=? AND participant_id=?`).bind(...values).run();
  assert.equal(removed.meta.changes, 1);
  try {
    await denied(await get(renewed, collection), [503]);
    await denied(await get(renewed), [503]);
    await denied(await post(renewed, body), [503]);
  } finally {
    await server.db.prepare(`INSERT INTO web_planning_agent_connection
      (workspace_id,connection_key,participant_id) VALUES (?,?,?)`).bind(...values).run();
  }
  // A mismatched restore must never move past credit to a different participant.
  const replaceId = id => server.db.prepare(`UPDATE web_planning_agent_connection SET participant_id=?
    WHERE workspace_id=? AND connection_key=?`).bind(id, scope.workspace_id, login).run();
  await replaceId(randomUUID().replaceAll('-', ''));
  try {
    await denied(await get(renewed, collection), [503]);
    await denied(await get(renewed), [503]);
    await denied(await post(renewed, body), [503]);
    assert.deepEqual(await provenance(), frozen);
  } finally {
    await replaceId(participant);
  }
  assert.deepEqual((await result(await get(renewed))).application, declined);
  async function checkLimited() {
    const rows = async () => (await connections()).results.filter(row => row.workspace_id === scope.workspace_id);
    const beforeLimited = await rows();
    const fresh = () => 'agent_reg_' + randomUUID().replaceAll('-', '');
    const candidates = [fresh(), fresh()];
    const newcomerToken = agent.token({ sub: candidates[0] });
    const config = { mode: 'open', publications: [publicationId], max_participants: beforeLimited.length + 1,
      daily_calls: 100, daily_calls_per_participant: 20, suspended: [] };
    const limited = (changes = {}, overrides = {}) => enterOwnerHost({
      WORKOS_AGENT_ISSUER: issuer, BETA_AGENT_INTAKE: JSON.stringify({ ...config, ...changes }), ...overrides,
    });
    const projectionAgent = async () => (await publicRead(brief + '.json')).intake?.agent;
    for (const bad of [{ extra: true }, { mode: 'OPEN' }, { publications: [publicationId, publicationId] },
      { suspended: ['user_1'] }, { daily_calls: 0 }, { max_participants: 101 }, { daily_calls_per_participant: 1.1 }]) {
      await limited(bad);
      await denied(await get(newcomerToken), [404]);
    }
    await limited({}, { BETA_AGENT_INTAKE: '{"mode":"paused",' + JSON.stringify(config).slice(1) });
    await denied(await get(newcomerToken), [404]);
    await limited({}, { BETA_AGENT_REGISTRATION: registration });
    await denied(await get(token), [404]);
    assert.equal(await projectionAgent(), undefined);
    await limited({ publications: [] });
    assert.equal(await projectionAgent(), undefined);
    await denied(await get(newcomerToken), [403]);
    await denied(await post(newcomerToken, body), [403]);
    await limited();
    await server.db.prepare('ALTER TABLE web_planning_agent_connection RENAME COLUMN calls TO missing_calls').run();
    try {
      assert.equal(await projectionAgent(), undefined);
      await denied(await get(newcomerToken), [503]);
      await denied(await server.mf.dispatchFetch(metadataUrl), [503]);
      assert.deepEqual((await publicRead(publicOrigin + '/assistant-connections.json?need=registration_overview')).profiles, []);
    } finally {
      await server.db.prepare('ALTER TABLE web_planning_agent_connection RENAME COLUMN missing_calls TO calls').run();
    }
    assert.equal((await projectionAgent()).admission, 'limited_registration');
    assert.equal((await projectionAgent()).first_connection, true);
    assert.match(await publicRead(brief),/An agent can register/);
    const discovery = (await publicRead(metadataUrl)).agent_registration;
    assert.equal(discovery.type, 'anonymous');
    assert.equal(discovery.endpoint, issuer + '/agent/identity');
    assert.equal(discovery.token_endpoint, issuer + '/oauth2/token');
    for (const claims of [{ sub: 'user_1' }, { sub: 'agent_reg_invalid_id' }, { act: { sub: 'user_1' } }, { scope: 'other' }])
      await denied(await get(agent.token(claims)), [403]);
    await denied(await get(newcomerToken, collection), [403]);
    const withdraw = (bearer, application_id) => post(bearer, { application_id }, endpoint + '/withdraw');
    await denied(await withdraw(newcomerToken, body.operation_id), [403]);
    await denied(await post(newcomerToken, { ...body, offer: ' ' }), [422]);
    await denied(await post(newcomerToken, { ...body, publication_fingerprint: 'sha256:' + '0'.repeat(64) }), [409]);
    assert.deepEqual(await rows(), beforeLimited);
    const race = await Promise.all(candidates.map(sub => get(agent.token({ sub }))));
    assert.deepEqual(race.map(r => r.status).sort(), [200, 429]);
    const winner = race.findIndex(r => r.status === 200);
    await denied(race[1 - winner], [429]);
    const admitted = await race[winner].json();
    const id = candidates[winner], outsider = agent.token({ sub: candidates[1 - winner] });
    const reconnect = () => agent.token({ sub: id });
    assert.equal(admitted.subject.authority.basis, 'independent_limited_registration');
    assert.deepEqual(admitted.subject.authentication, { issuer, registration_id: id });
    assert.equal(admitted.available, true);
    assert.equal((await rows()).length, config.max_participants);
    assert.equal((await projectionAgent()).first_connection, false);
    assert.match(await publicRead(brief),/New connections are paused or a limit has been reached/);
    const entry = async () => (await rows()).find(row => row.participant_id === admitted.subject.participant_id);
    const binding = await entry();
    assert.equal(binding.calls, 1);
    // Simulate prior expired offers on retired publications beyond the current list.
    const history = JSON.stringify(Array.from({ length: 25 }, () => randomUUID()));
    await server.db.batch([
      server.db.prepare(`INSERT INTO web_planning_public_request
        (publication_id,workspace_id,project_id,work_id,issuer_hash,material,material_fingerprint,created_at,expires,revoked_at)
        SELECT value,workspace_id,project_id,work_id,issuer_hash,material,material_fingerprint,created_at,1,created_at
        FROM web_planning_public_request,json_each(?) WHERE publication_id=?`).bind(history, publicationId),
      server.db.prepare(`INSERT INTO web_planning_request_application
        (publication_id,application_id,applicant_hash,applicant_login,agent_participant_id,material_fingerprint,offer,body_fingerprint,created_at,expires)
        SELECT value,value,?,?,?,material_fingerprint,offer,body_fingerprint,created_at,1
        FROM web_planning_request_application,json_each(?) WHERE publication_id=? AND application_id=?`)
        .bind('sha256:' + digest(binding.connection_key), binding.connection_key, binding.participant_id, history, publicationId, body.operation_id),
    ]);
    try {
      assert.equal((await (await get(reconnect())).json()).available, false);
      await denied(await post(reconnect(), { ...body, operation_id: randomUUID() }), [409]);
    } finally {
      await server.db.batch(['web_planning_request_application', 'web_planning_public_request'].map(table =>
        server.db.prepare('DELETE FROM ' + table + ' WHERE publication_id IN (SELECT value FROM json_each(?))').bind(history)));
    }
    await server.db.prepare("UPDATE web_planning_agent_connection SET call_day=date('now','-1 day') WHERE participant_id=?")
      .bind(binding.participant_id).run();
    await limited({ mode: 'paused', daily_calls_per_participant: 2 });
    assert.equal((await projectionAgent()).intake_mode, 'paused');
    assert.equal((await projectionAgent()).first_connection, false);
    await denied(await get(outsider), [403]);
    const submission = { ...body, operation_id: randomUUID() };
    const submittedLimited = await post(reconnect(), submission);
    assert.equal(submittedLimited.status, 200);
    const saved = await submittedLimited.json();
    assert.deepEqual(saved.subject, admitted.subject);
    assert.equal(saved.application.grant_url, null);
    assert.equal((await entry()).calls, 1);
    const lastCall = await Promise.all([get(reconnect(), collection), get(reconnect(), collection)]);
    assert.deepEqual(lastCall.map(r => r.status).sort(), [200, 429]);
    await Promise.all(lastCall.map(r => r.text()));
    assert.equal((await entry()).calls, 2);
    await limited({ suspended: [id] });
    await denied(await get(reconnect()), [403]);
    await denied(await get(reconnect(), collection), [403]);
    await limited({ mode: 'read_only' });
    assert.equal(await projectionAgent(), undefined);
    await denied(await withdraw(reconnect(), submission.operation_id), [403]);
    await denied(await post(reconnect(), submission), [403]);
    assert.deepEqual(await (await get(reconnect())).json(), saved);
    await limited({ publications: [] });
    const historyPage = await (await get(reconnect(), collection)).json();
    assert.deepEqual(historyPage.items.map(item => item.id), [submission.operation_id]);
    await denied(await post(reconnect(), submission), [403]);
    const occupied = await rows();
    const today = (await entry()).call_day;
    const spent = occupied.reduce((sum, row) => sum + (row.call_day === today ? row.calls : 0), 0);
    await limited({ max_participants: occupied.length + 1, daily_calls: spent, daily_calls_per_participant: spent });
    assert.equal((await projectionAgent()).first_connection, false);
    await denied(await get(outsider), [429]);
    await denied(await get(token), [429]);
    assert.deepEqual(await rows(), occupied);
    await limited({ max_participants: occupied.length + 1 });
    const direct = { ...body, operation_id: randomUUID() };
    const firstPost = await post(outsider, direct);
    assert.equal(firstPost.status, 200);
    // Consume each local response before the next dispatch can release its stream.
    const firstApplication = await firstPost.json();
    assert.equal(firstApplication.application.id, direct.operation_id);
    const replay = await post(outsider, direct);
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), firstApplication);
    const applications = await server.db.prepare(
      'SELECT COUNT(*) AS n FROM web_planning_request_application WHERE publication_id=? AND application_id=?'
    ).bind(publicationId, direct.operation_id).first();
    assert.equal(applications.n, 1);
    await denied(await withdraw(outsider, submission.operation_id), [409]);
    assert.equal((await (await get(reconnect())).json()).application.status, 'pending');
    assert.equal((await rows()).length, occupied.length + 1);
    assert.equal((await (await get(token)).json()).subject.participant_id, participant);
    assert.deepEqual(await grants(), []);
    passed('limited agent: concurrent last place, paused offers, suspension recovery, private history, daily limits and direct replay');
    return async () => {
      await limited({ max_participants: 100 });
      const existing = await rows();
      await denied(await get(agent.token({ sub: fresh() })), [409]);
      assert.deepEqual(await rows(), existing);
      assert.equal((await (await get(reconnect())).json()).application.id, submission.operation_id);
      await limited({ mode: 'paused', publications: [] });
      const stopped = await (await withdraw(reconnect(), submission.operation_id)).json();
      assert.equal(stopped.application.status, 'unavailable');
      assert.deepEqual(stopped.offer_attribution, saved.offer_attribution);
      assert.deepEqual(await (await withdraw(reconnect(), submission.operation_id)).json(), stopped);
      assert.deepEqual(await (await get(reconnect())).json(), stopped);
      assert.equal((await (await get(outsider)).json()).application.id, direct.operation_id);
      passed('limited agent: withdraw the exact pending offer after closure, preserve attribution and isolate other applicants');
    };
  }
  // Run the workspace-wide races and configuration checks once.
  const checkLimitedClosed = previous.length === 0 && await checkLimited();
  assert.equal(agent.emailSignIns, emailSignIns, 'agent offers and owner decisions required zero new email logins');
  assert(agent.keyReads > keyReads);
  await enterOwnerHost();
  passed('mailbox-free agent: owner interest and decline are repeatable, the machine receives no file grant and no email login is created');

  return async function checkClosedIntake() {
    if (checkLimitedClosed) await checkLimitedClosed();
    await enable();
    assert.equal((await publicRead(brief + '.json')).intake, undefined);
    assert.equal((await result(await get(agent.token()))).application.status, 'declined');
    assertCurrentOffer(await index(agent.token()), declined);
    const [humanGrant] = await grants();
    assert(humanGrant.id);
    await denied(await get(agent.token(), publicOrigin + '/api/participation/' + humanGrant.id), [401, 403]);
    await enable(other);
    const outstanding = (await result(await get(agent.token({ sub: other })))).application;
    assert.equal(outstanding.id, otherOffer.application.id);
    assert.equal(outstanding.offer, otherText, 'the private detail recovers the full saved text beyond the list excerpt');
    assert.equal(outstanding.owner_interested, false);
    assertCurrentOffer(await index(agent.token({ sub: other })), outstanding, otherExcerpt);
    await enable(withoutOffer);
    const newcomer = agent.token({ sub: withoutOffer });
    const closed = await result(await get(newcomer));
    assert.equal(closed.available, false);
    assert.equal(closed.application, null);
    assert.deepEqual(await index(newcomer), []);
    await denied(await post(newcomer, { ...body, operation_id: randomUUID() }), [409]);
    await enterOwnerHost();
    passed('mailbox-free agent: the collection preserves each response after intake closes and the approved email recipient keeps the only file grant');
  };
}
