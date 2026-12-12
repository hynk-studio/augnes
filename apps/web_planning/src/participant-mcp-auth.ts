import { authenticateConnection, mcpClients } from './mcp-connections';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { login, sharedHomeEnabled, type Environment } from './access';
import { betaEnabled } from './beta-enrollment';
import { fail } from './contract';
import { httpsOrigin } from './recipient-origins';

export const participantMcpPath = '/mcp/participant';
export const participantMetadataPath = '/.well-known/oauth-protected-resource' + participantMcpPath;
export const participantScope = 'augnes:read-return';
export const readRequestScope = 'augnes:read-request';
export const submitReviewScope = 'augnes:submit-review';

type ParticipantEnvironment = Environment & { WORKOS_CLIENT_ID?: string };

export function participantMcpPolicy(env: ParticipantEnvironment) {
  const review = env.PARTICIPANT_MCP_MODE === 'workos-request-review-v1';
  if ((!review && env.PARTICIPANT_MCP_MODE !== 'workos-return-read-v1') || !sharedHomeEnabled(env) ||
      !betaEnabled(env) || env.PARTICIPATION_MODE !== 'verified-recipient-v1' ||
      env.PUBLIC_RECIPIENT_ORIGIN !== env.APP_ORIGIN) fail('not_found', 404);
  const issuer = env.WORKOS_PARTICIPANT_MCP_ISSUER;
  if (!issuer || !httpsOrigin(issuer) || !httpsOrigin(env.APP_ORIGIN)) fail('participant_mcp_configuration', 503);
  const clients = mcpClients(env.WORKOS_CLIENT_ID, env.WORKOS_PARTICIPANT_MCP_CLIENT_ID,
    env.WORKOS_PARTICIPANT_MCP_CLIENTS, 'participant_mcp_configuration');
  const scopes = review ? [readRequestScope, submitReviewScope, participantScope] : [participantScope];
  return { issuer, clients, resource: env.APP_ORIGIN + participantMcpPath, scopes };
}

let jwks: { issuer: string; keys: ReturnType<typeof createRemoteJWKSet> } | undefined;

export async function verifyMcpUserToken(request: Request, env: Environment,
  policy: {issuer: string; clients: Map<string, string>; resource: string; scopes: string[]}) {
  const authorization = request.headers.get('Authorization');
  if (authorization === null) fail('participant_token_required', 401);
  const bearer = authorization.length <= 8192 &&
    /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authorization);
  if (!bearer) fail('participant_token_invalid', 401);
  if (jwks?.issuer !== policy.issuer) {
    // A cold AuthKit signing-key response can take more than five seconds.
    const keys = createRemoteJWKSet(new URL('/oauth2/jwks', policy.issuer), { timeoutDuration: 10_000 });
    jwks = { issuer: policy.issuer, keys };
  }
  let verified;
  try {
    verified = await jwtVerify(bearer[1], jwks.keys, {
      algorithms: ['RS256'], issuer: policy.issuer, audience: policy.resource,
      requiredClaims: ['sub', 'client_id', 'sid', 'jti', 'iat', 'exp']
    });
  } catch (error) {
    if (error instanceof errors.JWKSNoMatchingKey || error instanceof errors.JWTExpired ||
        error instanceof errors.JWTClaimValidationFailed || error instanceof errors.JWSSignatureVerificationFailed ||
        error instanceof errors.JWSInvalid || error instanceof errors.JWTInvalid ||
        error instanceof errors.JOSEAlgNotAllowed || error instanceof errors.JOSENotSupported) {
      fail('participant_token_invalid', 401);
    }
    fail('participant_verifier_unavailable', 503);
  }
  const { payload, protectedHeader: { typ } } = verified;
  if (typ !== undefined && (typeof typ !== 'string' || !['jwt', 'at+jwt', 'application/at+jwt'].includes(typ.toLowerCase())) ||
      payload.aud !== policy.resource || typeof payload.client_id !== 'string' || !policy.clients.has(payload.client_id) ||
      typeof payload.iat !== 'number' || payload.iat > Date.now() / 1000 ||
      typeof payload.exp !== 'number' || !Number.isFinite(payload.exp * 1000) || payload.exp <= payload.iat ||
      typeof payload.sub !== 'string' || !/^user_[A-Za-z0-9]{1,100}$/.test(payload.sub) ||
      typeof payload.sid !== 'string' || !payload.sid || typeof payload.jti !== 'string' || !payload.jti ||
      payload.sub_profile === 'ai_agent' || payload.act !== undefined || payload.impersonator !== undefined) {
    fail('participant_token_invalid', 401);
  }
  const granted = typeof payload.scope === 'string' ? payload.scope.split(' ') : [];
  const scopes = policy.scopes.filter(scope => granted.includes(scope));
  if (!scopes.length) fail('insufficient_scope', 403);
  // WorkOS Connect user-token template sourced exclusively from user.id,
  // user.email and user.email_verified in the same AuthKit environment.
  const identity = payload.augnes_participant;
  if (!identity || typeof identity !== 'object' || !('user_id' in identity) || identity.user_id !== payload.sub ||
      !('email_verified' in identity) || identity.email_verified !== true || !('email' in identity)) {
    fail('participant_identity_unavailable', 403);
  }
  const email = login(identity.email);
  if (!email || email.length > 254) fail('participant_identity_unavailable', 403);
  const connection = await authenticateConnection(env, policy.issuer, payload.sub, payload.client_id, payload.sid);
  return { email, expiresAt: payload.exp * 1000, scopes, connection };
}
