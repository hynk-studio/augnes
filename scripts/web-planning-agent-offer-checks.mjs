import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';

const issuer = 'https://agent-authkit.example.test';
const registration = 'agent_reg_01JZ0000000000000000000001';
const other = 'agent_reg_01JZ0000000000000000000002';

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
  const endpoint = publicOrigin + '/api/agent-applications/' + publicationId;
  const enable = (id = registration) => enterOwnerHost({ WORKOS_AGENT_ISSUER: issuer, BETA_AGENT_REGISTRATION: id });
  const offer = 'I can replay the published counting procedure.';
  const emailSignIns = agent.emailSignIns;
  const keyReads = agent.keyReads;
  const get = (token, url = endpoint) => server.mf.dispatchFetch(url, { headers: { authorization: 'Bearer ' + token } });
  const post = (token, body) => server.mf.dispatchFetch(endpoint, {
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

  assert.equal((await publicRead(brief + '.json')).intake.agent, undefined);
  await denied(await get(agent.token()), [404]);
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
  assert.equal(metadata.resource, publicOrigin + '/api/agent-applications');
  assert.deepEqual(metadata.authorization_servers, [issuer]);
  assert(metadata.scopes_supported.includes('augnes:offer'));
  const foreignSigner = agentSigningKey(publicOrigin);
  for (const token of [foreignSigner.token(), agent.token({ iss: 'https://other.example.test' }),
    agent.token({ aud: publicOrigin }), agent.token({ iat: 1, exp: 2 })]) {
    await denied(await post(token, body), [401]);
  }
  for (const changes of [{ sub: other }, { scope: 'read:public' }, { act: { sub: 'user_fixture' } }]) {
    await denied(await post(agent.token(changes), body), [403]);
  }
  const token = agent.token();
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
  assert.deepEqual(await result(await get(renewed)), offered);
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
  assert.equal((await result(await get(agent.token({ sub: other })))).application, null);
  await denied(await get(renewed), [403]);
  await enable();
  assert.equal((await result(await get(agent.token()))).application.id, body.operation_id);
  passed('mailbox-free agent: a signed fixture registration discovers the open brief and recovers one private offer on a fresh connection; another admitted registration sees only its own status');

  const target = { ...scope, application_id: body.operation_id };
  await owner.request(management + '/interest', target);
  await owner.request(management + '/interest', target);
  const interested = (await result(await get(agent.token()))).application;
  assert.equal(interested.status, 'pending');
  assert.equal(interested.owner_interested, true);
  assert.equal(interested.grant_url, null);
  await owner.request(management + '/decide', { ...target, operation_id: randomUUID(), decision: 'approve',
    indices: [0], expires: Date.now() + 3_600_000, brief: 'Check the selected file.', next_action: 'Return the count.' }, 409);
  assert.deepEqual(await grants(), []);
  await denied(await get(renewed, new URL(privateFile, publicOrigin).href), [401, 403]);
  const decline = { ...target, operation_id: randomUUID(), decision: 'decline' };
  await owner.request(management + '/decide', decline);
  await owner.request(management + '/decide', decline);
  assert.equal((await result(await get(agent.token()))).application.status, 'declined');
  assert.equal(agent.emailSignIns, emailSignIns, 'agent offers and owner decisions required zero new email logins');
  assert(agent.keyReads > keyReads);
  await enterOwnerHost();
  passed('mailbox-free agent: owner interest and decline are repeatable, the machine receives no file grant and no email login is created');

  return async function checkClosedIntake() {
    await enable();
    assert.equal((await publicRead(brief + '.json')).intake, undefined);
    assert.equal((await result(await get(agent.token()))).application.status, 'declined');
    await enable(other);
    const otherToken = agent.token({ sub: other });
    const closed = await result(await get(otherToken));
    assert.equal(closed.available, false);
    assert.equal(closed.application, null);
    await denied(await post(otherToken, { ...body, operation_id: randomUUID() }), [409]);
    await enterOwnerHost();
  };
}
