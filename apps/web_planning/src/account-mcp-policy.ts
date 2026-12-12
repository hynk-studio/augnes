import { mcpClients } from './mcp-connections';
import { sharedHomeEnabled, type Environment } from './access';
import { fail } from './contract';
import { httpsOrigin } from './recipient-origins';

export const accountMcpPath = '/mcp/account';
export const accountMetadataPath = '/.well-known/oauth-protected-resource' + accountMcpPath;
export const accountScope = 'augnes:read-overview';
export type AccountEnvironment = Environment & {WORKOS_CLIENT_ID?: string};

export function accountMcpPolicy(env: AccountEnvironment) {
  if (env.ACCOUNT_MCP_MODE !== 'workos-overview-read-v1' || !sharedHomeEnabled(env) ||
      env.PUBLIC_RECIPIENT_ORIGIN !== env.APP_ORIGIN) fail('not_found', 404);
  const issuer = env.WORKOS_ACCOUNT_MCP_ISSUER;
  if (!issuer || !httpsOrigin(issuer) || !httpsOrigin(env.APP_ORIGIN)) fail('account_mcp_configuration', 503);
  const clients = mcpClients(env.WORKOS_CLIENT_ID, env.WORKOS_ACCOUNT_MCP_CLIENT_ID,
    env.WORKOS_ACCOUNT_MCP_CLIENTS, 'account_mcp_configuration');
  return {issuer, clients, resource: env.APP_ORIGIN + accountMcpPath, scopes: [accountScope]};
}
