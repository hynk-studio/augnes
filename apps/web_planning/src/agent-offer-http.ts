import { createRemoteJWKSet, jwtVerify } from 'jose';
import { credentialAnchor } from './agent-control';
import { checkAgentConnection, resolveAgentConnection } from './agent-connection';
import type { Environment } from './access';
import { acceptsAgentOffer, admitsRegistration, agentApplicantKey, agentMetadataPath, agentOfferPath, agentOfferPolicy,
  agentOfferSchemaReady, agentOfferScope, researchAvailability, resultScope } from './agent-offer-policy';
import { collaborationMode } from './agent-round-policy';
import { sharedTextAdvice } from './public-requests';
import { fail, hash, Refusal, UUID } from './contract';
import { readJsonBody } from './handler';
import { researchIndex, researchThread } from './agent-research';
import { applicationStatus, firstAgentPublication, listRegistrationApplications, submitApplication, validateApplication, withdrawAgentOffer } from './request-applications';
import { boundedDatabase } from './store';

type Policy = NonNullable<ReturnType<typeof agentOfferPolicy>>;
const responseHeaders = { 'Cache-Control': 'no-store', 'Vary': 'Authorization, Cookie', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' };
let keySet: { issuer: string; keys: ReturnType<typeof createRemoteJWKSet> } | undefined;

// Reverify on each request. The returned binding key conveys no permission
// for a particular task; callers must check that separately.
export async function verifiedRegistration(request: Request, policy: Policy, scope = agentOfferScope) {
  if (request.headers.has('Cookie') || request.headers.has('x-web-planning-project') ||
      ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site') ?? '')) fail('agent_token_only', 403);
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
  if (!admitsRegistration(policy, payload.sub) || payload.act !== undefined ||
      typeof payload.scope !== 'string' || !payload.scope.split(' ').includes(scope)) fail('agent_not_admitted', 403);
  return { registration: payload.sub, scopes: payload.scope.split(' '), login: agentApplicantKey(policy.issuer, payload.sub), expiresAt: payload.exp * 1000,
    contributes: payload.scope.split(' ').includes(resultScope) };
}

export function registrationMetadata(policy:Policy) {
  return policy.intake && { type: 'anonymous',
    endpoint: policy.issuer + '/agent/identity', token_endpoint: policy.issuer + '/oauth2/token',
    instructions: 'https://workos.com/docs/authkit/agent-registration', intake_mode: policy.intake.mode };
}

// Called only on the recipient Worker, after its origin and HTTPS checks. This
// endpoint never turns a bearer into a browser session, owner or file recipient.
export async function agentOfferResponse(request: Request, env: Environment, url: URL) {
  const metadata = url.pathname === agentMetadataPath;
  const collection = url.pathname === agentOfferPath;
  const withdrawal = url.pathname.endsWith('/withdraw');
  const research = url.pathname.endsWith('/research');
  if (!metadata && !collection && !url.pathname.startsWith(agentOfferPath + '/')) return;
  const policy = agentOfferPolicy(env);
  try {
    if (!policy || !collection && url.search) fail('not_found', 404);
    if (metadata) {
      if (request.method !== 'GET') fail('method_not_allowed', 405);
      if (policy.intake && !await agentOfferSchemaReady(boundedDatabase(env.DB), policy)) fail('agent_offer_migration_required', 503);
      // The issuer owns registration and exchange. A client checks the
      // individual brief before requesting a new anonymous registration.
      const registration = registrationMetadata(policy);
      return Response.json({ resource: policy.resource, authorization_servers: [policy.issuer],
        ...(registration ? { agent_registration: registration } : {}),
        scopes_supported: await researchAvailability(boundedDatabase(env.DB),env).catch(()=>null) ?
          [agentOfferScope, resultScope] : [agentOfferScope], bearer_methods_supported: ['header'] }, { headers: responseHeaders });
    }
    const publicationId = url.pathname.slice(agentOfferPath.length + 1,
      withdrawal ? -'/withdraw'.length : research ? -'/research'.length : undefined);
    if (!collection && !UUID.test(publicationId)) fail('not_found', 404);
    if (request.method === 'GET' ? withdrawal : collection || request.method !== 'POST') fail('method_not_allowed', 405);
    const { registration, login:presented, expiresAt, contributes } = await verifiedRegistration(request, policy);
    if (research && env.BETA_AGENT_RESEARCH !== 'public-review-v1') fail('not_found',404);
    if (research && !contributes) fail('research_scope_required',403);
    const DB = boundedDatabase(env.DB);
    if (!await agentOfferSchemaReady(DB, policy)) fail('agent_offer_migration_required', 503);
    const anchor = await credentialAnchor(DB,env.WORKSPACE_ID,presented);
    const {login}=anchor;
    const context = {env: {...env, DB}, DB};
    const cursor = url.searchParams.get('cursor');
    if (collection && ([...url.searchParams.keys()].some(key => key !== 'cursor') || url.searchParams.getAll('cursor').length > 1 ||
        cursor !== null && !UUID.test(cursor))) fail('invalid_cursor', 400);
    const body = request.method === 'POST' ? await readJsonBody(request, research ? 32_768 : 8192) : undefined;
    if (request.method === 'POST' && policy.intake?.mode === 'read_only') fail('agent_not_admitted', 403);
    if (policy.intake && request.method === 'POST' && !withdrawal && !research) {
      if (!acceptsAgentOffer(policy, publicationId) && (collaborationMode(env)!=='public-text-v1' ||
          !await DB.prepare(`SELECT 1 FROM web_planning_public_request WHERE workspace_id=? AND publication_id=?
            AND json_extract(material,'$.authentication')='registered_agent'`).bind(env.WORKSPACE_ID,publicationId).first()))
        fail('agent_not_admitted', 403);
      validateApplication(body);
    }
    const agent = await resolveAgentConnection(context.env, anchor, expiresAt, policy.intake ? {
      intake: policy.intake,
      first: collection || !acceptsAgentOffer(policy, publicationId) ? undefined :
        () => firstAgentPublication(context, publicationId, hash(login), body?.publication_fingerprint),
    } : null, withdrawal || research);
    const applicant = {...context, login, principalHash: hash(login), publicationId,
      agent:presented===login ? agent : {...agent,registrationAtOffer:registration}};
    const includeResearch = collection && contributes && !!await researchAvailability(DB,env).catch(()=>null);
    const state = research ? await researchThread(context,publicationId,{agent:applicant},body) :
      collection ? await listRegistrationApplications(context, login, agent.participantId, cursor ?? '',includeResearch,presented) :
      withdrawal ? await withdrawAgentOffer(applicant, body) :
      request.method === 'GET' ? await applicationStatus(applicant) : await submitApplication(applicant, body);
    const index = 'items' in state && includeResearch
      ? await researchIndex(applicant,state.items) : null;
    await checkAgentConnection(context.env, agent);

    // Every returned offer matched both its saved participant and its original connection.
    const authentication = { issuer: policy.issuer, registration_id: registration };
    const attribution = { participant_id: agent.participantId, authentication };
    const basis = policy.intake ? 'independent_limited_registration' : 'independent_selected_registration';
    const subject = { kind: 'registered_agent', ...attribution,
      executor: { host: 'unknown', model: 'unknown', controller: 'unknown' },
      authority: { basis, scope: research || index ? agentOfferScope+' '+resultScope : agentOfferScope, user_delegation: 'not_used' } };
    // A collection can span several credentials. Preserve participant
    // attribution without crediting old results to today's registration.
    const credit = presented===login ? attribution : {participant_id:agent.participantId,authentication:null};
    const hasOffers = 'items' in state ? state.items.length > 0 : 'application' in state ? !!state.application : true;
    return Response.json({ ...state, ...(index ? {items:index}:{}), subject, offer_attribution: hasOffers ? credit : null,
      ...(research && 'events' in state && state.events.some(e=>e.kind==='result') ? {result_attribution:credit} : {}) },
      { headers: responseHeaders });
  } catch (error) {
    const status = error instanceof Refusal ? error.status : 503;
    const headers = new Headers(responseHeaders);
    if (status === 401) headers.set('WWW-Authenticate', 'Bearer resource_metadata="' + env.APP_ORIGIN + agentMetadataPath + '"');
    if (status === 405) headers.set('Allow', metadata || collection ? 'GET' : withdrawal ? 'POST' : 'GET, POST');
    const code = error instanceof Refusal ? error.code : 'agent_offer_unavailable';
    return Response.json({error:code,...(request.method==='POST' ? sharedTextAdvice(error) : {})}, { status, headers });
  }
}
