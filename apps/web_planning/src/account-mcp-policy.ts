import { sharedHomeEnabled, type Environment } from './access';
import { fail } from './contract';
import { httpsOrigin } from './recipient-origins';

export const accountMcpPath = '/mcp/account';
export const accountMetadataPath = '/.well-known/oauth-protected-resource' + accountMcpPath;
export const accountScope = 'augnes:read-overview';
export type AccountEnvironment = Environment & {
  WORKOS_CLIENT_ID?: string; ACCOUNT_MCP_MODE?: string;
  WORKOS_ACCOUNT_MCP_ISSUER?: string; WORKOS_ACCOUNT_MCP_CLIENT_ID?: string;
};

export function accountMcpPolicy(env: AccountEnvironment) {
  if (env.ACCOUNT_MCP_MODE !== 'workos-overview-read-v1' || !sharedHomeEnabled(env) ||
      env.PUBLIC_RECIPIENT_ORIGIN !== env.APP_ORIGIN) fail('not_found', 404);
  const issuer = httpsOrigin(env.WORKOS_ACCOUNT_MCP_ISSUER), clientId = env.WORKOS_ACCOUNT_MCP_CLIENT_ID;
  const validClient = /^client_[A-Za-z0-9]{1,100}$/;
  if (!issuer || !httpsOrigin(env.APP_ORIGIN) || !env.WORKOS_CLIENT_ID || !validClient.test(env.WORKOS_CLIENT_ID) ||
      !clientId || !validClient.test(clientId) || clientId === env.WORKOS_CLIENT_ID) {
    fail('account_mcp_configuration', 503);
  }
  return {issuer, clientId, resource: env.APP_ORIGIN + accountMcpPath, scopes: [accountScope]};
}
