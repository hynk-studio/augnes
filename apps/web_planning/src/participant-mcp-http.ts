import { createMcpHandler, INVALID_PARAMS, ProtocolError, Server, type Tool } from '@modelcontextprotocol/server';
import { authorize, type Environment } from './access';
import { Refusal, UUID } from './contract';
import { readParticipantReturnStatus } from './participation';
import {
  participantMcpPath, participantMcpPolicy, participantMetadataPath, participantScope, verifyParticipantToken
} from './participant-mcp-auth';

const headers = {
  'Cache-Control': 'no-store', 'Vary': 'Authorization, Cookie', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow'
};
const mixedCredentials = ['cookie', 'x-web-planning-project', 'x-web-planning-local-owner', 'x-augnes-participant-session',
  'cf-access-jwt-assertion', 'cf-access-authenticated-user-email', 'cf-access-client-id', 'cf-access-client-secret',
  'oai-authenticated-user-email'];
const uuid = { type: 'string', pattern: UUID.source };
const digest = { type: 'string', pattern: '^sha256:[a-f0-9]{64}$' };
const object = (properties: NonNullable<Tool['inputSchema']['properties']>) => ({
  type: 'object' as const, properties, required: Object.keys(properties), additionalProperties: false
});
const operation = { work_id: uuid, request_key: uuid };
const tool: Tool = {
  name: 'augnes_lookup_participant_file_return',
  description: 'Look up the return you submitted under this file invitation using its original request key. Saved includes the committed revision and file manifest. Unknown leaves the return unconfirmed.',
  inputSchema: object({ grant_id: uuid, request_key: uuid }),
  outputSchema: object({ result: { oneOf: [
    object({ ...operation, outcome: { const: 'unknown' } }),
    object({ ...operation, outcome: { const: 'saved' },
      ref: object({ work_id: uuid, revision: { type: 'integer', minimum: 1 }, fingerprint: digest }),
      artifacts: { type: 'array', minItems: 1, maxItems: 8, items: object({
        name: { type: 'string', minLength: 1 }, bytes: { type: 'integer', minimum: 0 }, digest,
        media_type: { type: ['string', 'null'] }
      }) }
    })
  ] } }),
  annotations: { readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: false }
};

function refused(error: unknown, metadataUrl: string) {
  const reason = error instanceof Refusal ? error : new Refusal('participant_mcp_unavailable', 503);
  const responseHeaders = new Headers(headers);
  if (reason.status === 401 || reason.code === 'insufficient_scope') {
    const detail = reason.code === 'insufficient_scope' ? ', error="insufficient_scope"' :
      reason.code === 'participant_token_invalid' ? ', error="invalid_token"' : '';
    responseHeaders.set('WWW-Authenticate', 'Bearer resource_metadata="' + metadataUrl + '", scope="' + participantScope + '"' + detail);
  }
  return Response.json({ error: reason.code }, { status: reason.status, headers: responseHeaders });
}

// This opt-in resource lives on the public recipient Worker. Each POST uses a
// newly authenticated user and the same current grant reader as /return-status.
export async function participantMcpResponse(request: Request, env: Environment & {WORKOS_CLIENT_ID: string}, url: URL) {
  const metadata = url.pathname === participantMetadataPath;
  if (!metadata && url.pathname !== participantMcpPath) return;
  const metadataUrl = env.APP_ORIGIN + participantMetadataPath;
  try {
    const policy = participantMcpPolicy(env);
    if (url.origin !== env.APP_ORIGIN || url.search) throw new Refusal('not_found', 404);
    if (request.method !== (metadata ? 'GET' : 'POST')) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: metadata ? 'GET' : 'POST' } });
    }
    if (metadata) return Response.json({ resource: policy.resource, authorization_servers: [policy.issuer],
      scopes_supported: [participantScope], bearer_methods_supported: ['header'] }, { headers });
    if (mixedCredentials.some(name => request.headers.has(name)) ||
        ['cross-site', 'same-site'].includes(request.headers.get('Sec-Fetch-Site') ?? '')) {
      throw new Refusal('participant_bearer_only', 403);
    }

    const identity = await verifyParticipantToken(request, policy);
    let lookupRefusal: Refusal | undefined;
    const handler = createMcpHandler(() => {
      const server = new Server({ name: 'augnes-participant-return', version: '0.1.0' }, {
        supportedProtocolVersions: ['2026-07-28'], capabilities: { tools: {} }
      });
      server.setRequestHandler('tools/list', () => ({ tools: [tool] }));
      server.setRequestHandler('tools/call', async ({ params }) => {
        const args = params.arguments;
        if (params.name !== tool.name || !args || Object.keys(args).length !== 2 ||
            typeof args.grant_id !== 'string' || !UUID.test(args.grant_id) ||
            typeof args.request_key !== 'string' || !UUID.test(args.request_key)) {
          throw new ProtocolError(INVALID_PARAMS, 'Invalid participant lookup');
        }
        try {
          const access = await authorize(request, env, { ingress: 'public-recipient', login: identity.email }, args.grant_id);
          const result = await readParticipantReturnStatus(access, args.grant_id, args.request_key);
          return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: { result } };
        } catch (error) {
          // Grant denial, erasure and an unavailable work all disclose the
          // same answer. Integrity and database errors remain unavailable.
          lookupRefusal = error instanceof Refusal && [403, 404, 409, 410].includes(error.status)
            ? new Refusal('participation_unavailable', 403) : new Refusal('participant_lookup_unavailable', 503);
          throw new ProtocolError(-32603, 'Participant lookup unavailable');
        }
      });
      return server;
    }, { legacy: 'reject', maxRequestBodySize: 16_384, maxSubscriptions: 0 });
    try {
      const response = await handler.fetch(request);
      if (Date.now() >= identity.expiresAt) throw new Refusal('participant_token_invalid', 401);
      if (lookupRefusal) throw lookupRefusal;
      const responseHeaders = new Headers(response.headers);
      for (const [name, value] of Object.entries(headers)) responseHeaders.set(name, value);
      return new Response(response.body, { status: response.status, headers: responseHeaders });
    } finally {
      await handler.close();
    }
  } catch (error) {
    return refused(error, metadataUrl);
  }
}
