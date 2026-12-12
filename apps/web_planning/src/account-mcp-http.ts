import { boundedDatabase } from './store';
import { checkConnection } from './mcp-connections';
import { createMcpHandler, INVALID_PARAMS, ProtocolError, Server, type Tool } from '@modelcontextprotocol/server';
import { assistantMcpVersion } from '../../../lib/assistant-connections.mjs';
import { accountMcpPath, accountMcpPolicy, accountMetadataPath, accountScope, type AccountEnvironment } from './account-mcp-policy';
import { readAccountOverview } from './account-overview';
import { accountOverviewSections } from './account-overview-query';
import { fail, Refusal, UUID } from './contract';
import { mcpPrivateHeaders, mcpRefused, mcpResourceResponse } from './mcp-bearer-http';
import { verifyMcpUserToken } from './participant-mcp-auth';

const overviewTool: Tool = {
  name: 'augnes_get_account_overview',
  description: 'Read your Augnes projects, shared work and file invitations with their current status, allowed actions and links. Pass a section and its next cursor for another page. Project titles and work descriptions are user-authored.',
  inputSchema: {
    type: 'object', additionalProperties: false,
    properties: {section: {type: 'string', enum: [...accountOverviewSections]}, cursor: {type: 'string', pattern: UUID.source}},
    dependentRequired: {cursor: ['section']},
  },
  outputSchema: {
    type: 'object', additionalProperties: false, required: ['result'], properties: {result: {
      type: 'object', required: ['schema', 'sections'],
      properties: {schema: {const: 'augnes.account-overview.v1'}, sections: {type: 'object'}},
    }},
  },
  annotations: {readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: false},
};

export async function accountMcpResponse(request: Request, env: AccountEnvironment, url: URL) {
  const metadata = url.pathname === accountMetadataPath;
  if (!metadata && url.pathname !== accountMcpPath) return;
  try {
    const policy = accountMcpPolicy(env);
    const early = mcpResourceResponse(request, policy, metadata);
    if (early) return early;
    env = {...env, DB: boundedDatabase(env.DB)};
    const identity = await verifyMcpUserToken(request, env, policy);
    let readRefusal: Refusal | undefined;
    const handler = createMcpHandler(() => {
      const server = new Server({name: 'augnes-account-overview', version: '0.1.0'}, {
        supportedProtocolVersions: [assistantMcpVersion], capabilities: {tools: {}},
      });
      server.setRequestHandler('tools/list', () => ({tools: [overviewTool]}));
      server.setRequestHandler('tools/call', async ({params}) => {
        const args = params.arguments ?? {};
        if (params.name !== overviewTool.name || Object.keys(args).some(key => key !== 'section' && key !== 'cursor'))
          throw new ProtocolError(INVALID_PARAMS, 'Unknown overview tool or argument');
        try {
          const result = await readAccountOverview(request, env, {ingress: 'public-recipient', login: identity.email}, args.section, args.cursor);
          return {content: [{type: 'text', text: JSON.stringify(result)}], structuredContent: {result}};
        } catch (error) {
          if (error instanceof Refusal && error.code === 'invalid_overview_selection')
            throw new ProtocolError(INVALID_PARAMS, 'Choose an overview section and its returned cursor.');
          readRefusal = error instanceof Refusal ? error : new Refusal('account_overview_unavailable', 503);
          throw new ProtocolError(-32603, 'Account overview unavailable');
        }
      });
      return server;
    }, {legacy: 'reject', maxRequestBodySize: 16_384, maxSubscriptions: 0});
    try {
      const response = await handler.fetch(request);
      await checkConnection(env, identity.connection);
      if (Date.now() >= identity.expiresAt) fail('participant_token_invalid', 401);
      if (readRefusal) throw readRefusal;
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(mcpPrivateHeaders)) headers.set(key, value);
      return new Response(response.body, {status: response.status, headers});
    } finally {
      await handler.close();
    }
  } catch (error) {
    return mcpRefused(error, env.APP_ORIGIN + accountMetadataPath, accountScope, 'account_mcp_unavailable');
  }
}
