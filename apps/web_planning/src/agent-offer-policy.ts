import { emailApplicantMode, type Environment } from './access';
import { hash } from './contract';
import type { Database } from './store';

export const agentOfferPath = '/api/agent-applications';
export const agentMetadataPath = '/.well-known/oauth-protected-resource' + agentOfferPath;
export const agentOfferScope = 'augnes:offer';
const registrationId = /^agent_reg_[A-Za-z0-9]{1,64}$/;
const storedRegistration = /^workos-agent\/[a-f0-9]{64}\/(agent_reg_[A-Za-z0-9]{1,64})$/;

export function agentOfferPolicy(env: Environment) {
  const issuer = env.WORKOS_AGENT_ISSUER;
  const registration = env.BETA_AGENT_REGISTRATION;
  if (!emailApplicantMode(env) || !issuer || !registration || !registrationId.test(registration)) return null;
  try {
    const url = new URL(issuer);
    if (url.protocol !== 'https:' || url.origin !== issuer) return null;
  } catch { return null; }
  return { issuer, registration, resource: env.APP_ORIGIN + agentOfferPath };
}

export function agentApplicantKey(issuer: string, registration: string) {
  return 'workos-agent/' + hash(issuer).slice('sha256:'.length) + '/' + registration;
}

export function storedAgentRegistration(key: string) {
  return storedRegistration.exec(key)?.[1] ?? null;
}

export async function agentOfferSchemaReady(db: Database) {
  return !!await db.prepare("SELECT 1 FROM pragma_table_info('web_planning_request_application') WHERE name='owner_interested'").first();
}
