import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';

const issuer = 'https://agent-authkit.example.test';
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
      if (new URL(request.url).origin !== issuer) return emailProvider.fetch(request);
      assert.equal(request.method, 'GET');
      assert.equal(request.url, issuer + '/oauth2/jwks');
      keyReads++;
      return Response.json({ keys: [signingKey.jwk] });
    },
  };
}

export async function checkAgentOffer({ server, publicOrigin, brief, publicationId, management, scope, owner,
  grants, privateFile, enterOwnerHost, publicRead, agent, passed }) {
  const collection = publicOrigin + '/api/agent-applications';
  const endpoint = collection + '/' + publicationId;
  const enable = (id = registration) => enterOwnerHost({ WORKOS_AGENT_ISSUER: issuer, BETA_AGENT_REGISTRATION: id });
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
    return JSON.parse(text);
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
    assert.deepEqual(Object.keys(page).sort(), ['items', 'next', 'schema']);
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
  const previous = await index(token);
  assertCurrentOffer(previous, null);
  const before = await result(await get(token));
  assert.equal(before.available, true);
  assert.equal(before.application, null);
  assert.equal(before.publication_fingerprint, body.publication_fingerprint);
  const offered = await result(await post(token, body));
  assert.equal(offered.application.id, body.operation_id);
  assert.equal(offered.application.status, 'pending');
  assert.equal(offered.application.owner_interested, false);
  assert.equal(offered.application.grant_url, null);
  const renewed = agent.token();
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
  const matches = queue.applications.filter(row => row.id === body.operation_id);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].applicant_kind, 'agent_registration');
  assert(matches[0].applicant.includes(registration) && !matches[0].applicant.includes('@'));
  assert.equal(matches[0].offer, offer);
  assert(!(await publicRead(brief)).includes(offer));
  assert(!JSON.stringify(await publicRead(brief + '.json')).includes(registration));
  await enable(other);
  const otherToken = agent.token({ sub: other });
  assert.equal((await result(await get(otherToken))).application, null);
  assertCurrentOffer(await index(otherToken), null);
  await denied(await get(renewed), [403]);
  await denied(await get(renewed, collection), [403]);
  const otherPrefix = 'I can check ';
  const otherText = otherPrefix.trimEnd() + '\r\n\t' + '📊'.repeat(160);
  const otherExcerpt = otherPrefix + '📊'.repeat(159 - otherPrefix.length) + '…';
  const otherOffer = await result(await post(otherToken, { ...body,
    operation_id: randomUUID(), offer: otherText }));
  assertCurrentOffer(await index(agent.token({ sub: other })), otherOffer.application, otherExcerpt);
  await enable();
  assert.equal((await result(await get(agent.token()))).application.id, body.operation_id);
  assert.deepEqual(await index(agent.token()), submitted);
  passed('mailbox-free agent: two admitted registrations rediscover their own offer on fresh connections and follow the source and status links');

  const target = { ...scope, application_id: body.operation_id };
  await owner.request(management + '/interest', target);
  await owner.request(management + '/interest', target);
  const interested = (await result(await get(agent.token()))).application;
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
  assert.equal(agent.emailSignIns, emailSignIns, 'agent offers and owner decisions required zero new email logins');
  assert(agent.keyReads > keyReads);
  await enterOwnerHost();
  passed('mailbox-free agent: owner interest and decline are repeatable, the machine receives no file grant and no email login is created');

  return async function checkClosedIntake() {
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
