import { Refusal } from './contract';

export const mcpPrivateHeaders = {
  'Cache-Control': 'no-store', 'Vary': 'Authorization, Cookie', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
};
const mixedCredentials = ['cookie', 'x-web-planning-project', 'x-web-planning-local-owner', 'x-augnes-participant-session',
  'cf-access-jwt-assertion', 'cf-access-authenticated-user-email', 'cf-access-client-id', 'cf-access-client-secret',
  'oai-authenticated-user-email'];

export function requireMcpBearerOnly(request: Request) {
  if (mixedCredentials.some(name => request.headers.has(name)) ||
      ['cross-site', 'same-site'].includes(request.headers.get('Sec-Fetch-Site') ?? '')) {
    throw new Refusal('participant_bearer_only', 403);
  }
}

export function mcpResourceResponse(request: Request, policy: {resource: string; issuer: string; scopes: string[]}, metadata: boolean) {
  const url = new URL(request.url);
  if (url.origin !== new URL(policy.resource).origin || url.search) throw new Refusal('not_found', 404);
  const method = metadata ? 'GET' : 'POST';
  if (request.method !== method) return new Response(null, {status: 405, headers: {...mcpPrivateHeaders, Allow: method}});
  if (metadata) return Response.json({
    resource: policy.resource, authorization_servers: [policy.issuer], scopes_supported: policy.scopes,
    bearer_methods_supported: ['header'],
  }, {headers: mcpPrivateHeaders});
  requireMcpBearerOnly(request);
}

export function mcpRefused(error: unknown, metadataUrl: string, scope: string, fallback = 'participant_mcp_unavailable') {
  const reason = error instanceof Refusal ? error : new Refusal(fallback, 503);
  const headers = new Headers(mcpPrivateHeaders);
  if (reason.status === 401 || reason.code === 'insufficient_scope') {
    const detail = reason.code === 'insufficient_scope' ? ', error="insufficient_scope"' :
      reason.code === 'participant_token_invalid' ? ', error="invalid_token"' : '';
    headers.set('WWW-Authenticate', 'Bearer resource_metadata="' + metadataUrl + '", scope="' + scope + '"' + detail);
  }
  return Response.json({error: reason.code}, {status: reason.status, headers});
}
