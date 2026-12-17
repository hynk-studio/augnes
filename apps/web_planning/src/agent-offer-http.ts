import { createRemoteJWKSet, jwtVerify } from 'jose';
import { checkAgentConnection, resolveAgentConnection } from './agent-connection';
import type { Environment } from './access';
import { agentApplicantKey, agentMetadataPath, agentOfferPath, agentOfferPolicy, agentOfferSchemaReady, agentOfferScope } from './agent-offer-policy';
import { fail, hash, Refusal, UUID } from './contract';
import { readJsonBody } from './handler';
import { applicationStatus, listRegistrationApplications, submitApplication } from './request-applications';
import { boundedDatabase } from './store';

type Policy = NonNullable<ReturnType<typeof agentOfferPolicy>>;
const responseHeaders = { 'Cache-Control': 'no-store', 'Vary': 'Authorization, Cookie', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' };
let keySet: { issuer: string; keys: ReturnType<typeof createRemoteJWKSet> } | undefined;

async function verifiedRegistration(request: Request, policy: Policy) {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.length <= 8192 && /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authorization);
  if (!token) fail('agent_token_required', 401);
  if (keySet?.issuer !== policy.issuer) {
    keySet = { issuer: policy.issuer, keys: createRemoteJWKSet(new URL('/oauth2/jwks', policy.issuer)) };
  }
  let payload;
  try {
    ({ payload } = await jwtVerify(token[1], keySet.keys, { algorithms: ['RS256'], issuer: policy.issuer,
      audience: policy.resource, requiredClaims: ['iat', 'exp', 'sub', 'jti', 'scope'] }));
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code && ['ERR_JWT_EXPIRED','ERR_JWT_CLAIM_VALIDATION_FAILED','ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
      'ERR_JWS_INVALID','ERR_JWT_INVALID','ERR_JOSE_ALG_NOT_ALLOWED','ERR_JWKS_NO_MATCHING_KEY','ERR_JOSE_NOT_SUPPORTED'].includes(code))
      fail('agent_token_invalid', 401);
    fail('agent_verifier_unavailable', 503);
  }
  if (payload.aud !== policy.resource || typeof payload.iat !== 'number' || payload.iat > Date.now() / 1000 ||
      typeof payload.exp !== 'number' || !Number.isFinite(payload.exp * 1000) || payload.exp <= payload.iat || typeof payload.jti !== 'string' || !payload.jti)
    fail('agent_token_invalid', 401);
  if (payload.sub !== policy.registration || payload.act !== undefined ||
      typeof payload.scope !== 'string' || !payload.scope.split(' ').includes(agentOfferScope)) fail('agent_not_admitted', 403);
  return { login: agentApplicantKey(policy.issuer, policy.registration), expiresAt: payload.exp * 1000 };
}

// Called only on the recipient Worker, after its origin and HTTPS checks. This
// endpoint never turns a bearer into a browser session, owner or file recipient.
export async function agentOfferResponse(request: Request, env: Environment, url: URL) {
  const metadata = url.pathname === agentMetadataPath;
  const collection = url.pathname === agentOfferPath;
  if (!metadata && !collection && !url.pathname.startsWith(agentOfferPath + '/')) return;
  const policy = agentOfferPolicy(env);
  try {
    if (!policy || !collection && url.search) fail('not_found', 404);
    if (metadata) {
      if (request.method !== 'GET') fail('method_not_allowed', 405);
      return Response.json({ resource: policy.resource, authorization_servers: [policy.issuer],
        scopes_supported: [agentOfferScope], bearer_methods_supported: ['header'] }, { headers: responseHeaders });
    }
    const publicationId = url.pathname.slice(agentOfferPath.length + 1);
    if (!collection && !UUID.test(publicationId)) fail('not_found', 404);
    if (request.method !== 'GET' && (collection || request.method !== 'POST')) fail('method_not_allowed', 405);
    if (request.headers.has('Cookie') || request.headers.has('x-web-planning-project') ||
        ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site') ?? '')) fail('agent_token_only', 403);
    const { login, expiresAt } = await verifiedRegistration(request, policy);
    const DB = boundedDatabase(env.DB);
    if (!await agentOfferSchemaReady(DB)) fail('agent_offer_migration_required', 503);
    const context = {env: {...env, DB}, DB};
    const cursor = url.searchParams.get('cursor');
    if (collection && ([...url.searchParams.keys()].some(key => key !== 'cursor') || url.searchParams.getAll('cursor').length > 1 ||
        cursor !== null && !UUID.test(cursor))) fail('invalid_cursor', 400);
    const body = request.method === 'POST' ? await readJsonBody(request, 8192) : null;
    const agent = await resolveAgentConnection(context.env, login, expiresAt);
    const applicant = {...context, login, principalHash: hash(login), publicationId, agent};
    const state = collection ? await listRegistrationApplications(context, login, agent.participantId, cursor ?? '') :
      request.method === 'GET' ? await applicationStatus(applicant) : await submitApplication(applicant, body);
    await checkAgentConnection(context.env, login, agent);

    // Every returned offer matched both its saved participant and its original connection.
    const authentication = { issuer: policy.issuer, registration_id: policy.registration };
    const attribution = { participant_id: agent.participantId, authentication };
    const subject = { kind: 'registered_agent', ...attribution,
      executor: { host: 'unknown', model: 'unknown', controller: 'unknown' },
      authority: { basis: 'independent_selected_registration', scope: agentOfferScope, user_delegation: 'not_used' } };
    const hasOffers = 'items' in state ? state.items.length > 0 : !!state.application;
    return Response.json({ ...state, subject, offer_attribution: hasOffers ? attribution : null }, { headers: responseHeaders });
  } catch (error) {
    const status = error instanceof Refusal ? error.status : 503;
    const headers = new Headers(responseHeaders);
    if (status === 401) headers.set('WWW-Authenticate', 'Bearer resource_metadata="' + env.APP_ORIGIN + agentMetadataPath + '"');
    if (status === 405) headers.set('Allow', metadata || collection ? 'GET' : 'GET, POST');
    return Response.json({ error: error instanceof Refusal ? error.code : 'agent_offer_unavailable' }, { status, headers });
  }
}
