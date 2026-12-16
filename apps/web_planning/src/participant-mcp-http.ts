import { betaQuotaRefusal } from './beta-enrollment';
import { boundedDatabase } from './store';
import { checkConnection } from './mcp-connections';
import { createMcpHandler, INVALID_PARAMS, ProtocolError, Server } from '@modelcontextprotocol/server';
import { assistantMcpVersion } from '../../../lib/assistant-connections.mjs';
import { authorize, type Environment } from './access';
import { Refusal } from './contract';
import { mcpPrivateHeaders, mcpRefused, mcpResourceResponse } from './mcp-bearer-http';
import {
  participantMcpPath, participantMcpPolicy, participantMetadataPath, participantScope, submitReviewScope, verifyMcpUserToken,
} from './participant-mcp-auth';
import { participantMcpTools } from './participant-mcp-tools';

function operationRefusal(error: unknown, receiptLookup: boolean): Refusal {
  // Only a confirmed rejection after the normal participant checks can
  // identify a capacity refusal. Never disclose the owner's usage or limits.
  if (!receiptLookup && betaQuotaRefusal(error)==='beta_storage_limit')return new Refusal('beta_storage_limit',409);
  if (error instanceof Refusal) {
    if (!receiptLookup && ['refresh_required', 'altered_replay', 'exchange_already_answered', 'conflict',
      'unsupported_text_file', 'unsupported_text_encoding', 'invalid_text_position', 'invalid_relation_text'].includes(error.code))
      return error;
    // Unavailable or unrelated material, revocation and erasure do not identify other work.
    if ([403, 404, 409, 410].includes(error.status)) return new Refusal('participation_unavailable', 403);
  }
  return new Refusal(receiptLookup ? 'participant_lookup_unavailable' : 'participant_operation_unavailable', 503);
}

export async function participantMcpResponse(request: Request, env: Environment & {WORKOS_CLIENT_ID: string}, url: URL) {
  const metadata = url.pathname === participantMetadataPath;
  if (!metadata && url.pathname !== participantMcpPath) return;
  const metadataUrl = env.APP_ORIGIN + participantMetadataPath;
  let requiredScope = participantScope;
  try {
    const policy = participantMcpPolicy(env);
    requiredScope = policy.scopes[0];
    const preflight = mcpResourceResponse(request, policy, metadata);
    if (preflight) return preflight;
    env = {...env, DB: boundedDatabase(env.DB)};
    const identity = await verifyMcpUserToken(request, env, policy);
    let refusal: Refusal | undefined;
    const handler = createMcpHandler(() => {
      const server = new Server({ name: 'augnes-participant-return', version: '0.1.0' }, {
        supportedProtocolVersions: [assistantMcpVersion], capabilities: { tools: {} },
      });
      const configured = participantMcpTools.filter(item => policy.scopes.includes(item.scope));
      server.setRequestHandler('tools/list', () => ({
        tools: configured.filter(item => identity.scopes.includes(item.scope)).map(item => item.tool),
      }));
      server.setRequestHandler('tools/call', async ({ params }) => {
        const operation = configured.find(item => item.tool.name === params.name);
        if (!operation) throw new ProtocolError(INVALID_PARAMS, 'Unknown participant tool');
        if (!identity.scopes.includes(operation.scope)) {
          requiredScope = operation.scope;
          refusal = new Refusal('insufficient_scope', 403);
          throw new ProtocolError(-32603, 'Participant permission required');
        }
        try {
          const result = await operation.call(params.arguments,
            id => authorize(request, env, { ingress: 'public-recipient', login: identity.email }, id), identity);
          return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: { result } };
        } catch (error) {
          if (error instanceof ProtocolError) throw error;
          refusal = operationRefusal(error, operation.scope === participantScope);
          throw new ProtocolError(-32603, 'Participant operation unavailable');
        }
      });
      return server;
    }, { legacy: 'reject', maxRequestBodySize: identity.scopes.includes(submitReviewScope) ? 65_536 : 16_384, maxSubscriptions: 0 });
    try {
      const response = await handler.fetch(request);
      await checkConnection(env, identity.connection);
      if (Date.now() >= identity.expiresAt) throw new Refusal('participant_token_invalid', 401);
      if (refusal) throw refusal;
      const responseHeaders = new Headers(response.headers);
      for (const [name, value] of Object.entries(mcpPrivateHeaders)) responseHeaders.set(name, value);
      return new Response(response.body, { status: response.status, headers: responseHeaders });
    } finally {
      await handler.close();
    }
  } catch (error) {
    return mcpRefused(error, metadataUrl, requiredScope);
  }
}
