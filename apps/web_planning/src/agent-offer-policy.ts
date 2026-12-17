import { emailApplicantMode, workspaceConfigured, type Environment } from './access';
import { configuredPolicy } from './beta-enrollment';
import { hash, UUID } from './contract';
import type { Database } from './store';

export const agentOfferPath = '/api/agent-applications';
export const agentMetadataPath = '/.well-known/oauth-protected-resource' + agentOfferPath;
export const agentOfferScope = 'augnes:offer';
export const resultScope = 'augnes:contribute';
export const registrationId = /^agent_reg_[A-Za-z0-9]{1,64}$/;
const storedRegistration = /^workos-agent\/[a-f0-9]{64}\/(agent_reg_[A-Za-z0-9]{1,64})$/;

export type AgentIntake = {
  mode: 'open' | 'paused' | 'read_only';
  publications: string[];
  max_participants: number;
  daily_calls: number;
  daily_calls_per_participant: number;
  suspended: string[];
};

function parseIntake(raw: string): AgentIntake | null {
  // No accepted key or value contains a colon. Count separators before
  // JSON.parse can silently collapse duplicate (even escaped) member names.
  if (typeof raw !== 'string' || raw.length > 16384 || raw.split(':').length !== 7) return null;
  const positive = (n: number, max: number) => Number.isSafeInteger(n) && n > 0 && n <= max;
  const ids = (values: string[], pattern: RegExp, max: number) => Array.isArray(values) &&
    values.length <= max && new Set(values).size === values.length &&
    values.every(id => typeof id === 'string' && pattern.test(id));
  try {
    const i: AgentIntake = JSON.parse(raw);
    if (Object.keys(i).length !== 6 || !['open', 'paused', 'read_only'].includes(i.mode) ||
        !ids(i.publications, UUID, 25) || !ids(i.suspended, registrationId, 100) ||
        !positive(i.max_participants, 100) || !positive(i.daily_calls, 10000) ||
        !positive(i.daily_calls_per_participant, i.daily_calls)) return null;
    return i;
  } catch { return null; }
}

export function agentOfferPolicy(env: Environment) {
  // A maintenance binding also suspends discovery and ordinary bearer access
  // if it is malformed. Clearing it cannot reactivate retired credentials.
  if (env.BETA_AGENT_CONTROL!==undefined) return null;
  const issuer = env.WORKOS_AGENT_ISSUER;
  const registration = env.BETA_AGENT_REGISTRATION;
  if (!emailApplicantMode(env) || !workspaceConfigured(env) || !issuer) return null;
  const intake = env.BETA_AGENT_INTAKE === undefined ? null : parseIntake(env.BETA_AGENT_INTAKE);
  if (env.BETA_AGENT_INTAKE !== undefined
    ? !intake || registration !== undefined
    : typeof registration !== 'string' || !registrationId.test(registration)) return null;
  try {
    const url = new URL(issuer);
    if (url.protocol !== 'https:' || url.origin !== issuer) return null;
  } catch { return null; }
  return { issuer, registration: registration ?? null, intake, resource: env.APP_ORIGIN + agentOfferPath };
}

export type AgentPolicy = NonNullable<ReturnType<typeof agentOfferPolicy>>;

export function admitsRegistration(policy: AgentPolicy, id: unknown): id is string {
  return typeof id === 'string' && registrationId.test(id) &&
    (policy.intake ? !policy.intake.suspended.includes(id) : id === policy.registration);
}

export function acceptsAgentOffer(policy: AgentPolicy, publication: string) {
  return !policy.intake || (policy.intake.mode !== 'read_only' && policy.intake.publications.includes(publication));
}

// Discovery is an observation. Only the conditional INSERT reserves a place
// and consumes its first call. Do not expose identities or live counts.
export async function firstConnectionAvailable(db: Database, workspace: string, intake: AgentIntake) {
  if (intake.mode !== 'open') return false;
  const row = await db.prepare(`SELECT count(*)<? AND
      coalesce(sum(CASE WHEN call_day=date('now') THEN calls ELSE 0 END),0)<? AS available
    FROM web_planning_agent_connection WHERE workspace_id=?`)
    .bind(intake.max_participants, intake.daily_calls, workspace).first<{available: number}>();
  return row?.available === 1;
}

export function agentApplicantKey(issuer: string, registration: string) {
  return 'workos-agent/' + hash(issuer).slice('sha256:'.length) + '/' + registration;
}

export function storedAgentRegistration(key: string) {
  return storedRegistration.exec(key)?.[1] ?? null;
}

export async function agentOfferSchemaReady(db: Database, policy?: Pick<AgentPolicy, 'intake'> | null) {
  return !!await db.prepare(`SELECT 1 WHERE
    ${policy?.intake ? `(SELECT COUNT(*) FROM pragma_table_info('web_planning_agent_connection')
     WHERE name IN ('call_day','calls'))=2 AND` : ''}
    (SELECT COUNT(*) FROM pragma_table_info('web_planning_request_application')
     WHERE name IN ('owner_interested','agent_participant_id'))=2
    AND (SELECT COUNT(*) FROM pragma_table_info('web_planning_agent_connection')
     WHERE name IN ('workspace_id','connection_key','participant_id'))=3
    AND (SELECT COUNT(*) FROM sqlite_master WHERE type='index'
     AND name IN ('web_planning_agent_participant','web_planning_application_history'))=2`).first();
}

// A missing growth meter must not hide an otherwise readable history.
export async function researchAvailability(db: Database, env: Environment) {
  if (env.BETA_AGENT_RESEARCH !== 'public-review-v1') return null;
  const schema = await db.prepare(`SELECT
    (EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='web_planning_agent_research_meter')
      AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='view' AND name='web_planning_beta_inventory'
        AND instr(sql,'web_planning_agent_research')>0)
      AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='view' AND name='web_planning_beta_scope')
      AND (SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name IN
        ('web_planning_agent_research_bytes','web_planning_agent_research_operation','web_planning_agent_research_result'))=3
    ) AS metered
    WHERE (SELECT COUNT(*) FROM pragma_table_info('web_planning_agent_research')
      WHERE name IN ('workspace_id','project_id','publication_id','application_id','version','kind','operation_id',
        'operation_digest','participant_id','applicant_hash','material_fingerprint','result_digest','payload','payload_bytes','recorded_at'))=15
      AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='view' AND name='web_planning_beta_projects')`)
    .first<{metered:number}>();
  if (!schema?.metered) return schema;
  // A deployment can retain the views while missing a shared quota
  // trigger or policy. Keep history readable until the meter recovers.
  const ready = await db.prepare(`SELECT 1 WHERE ${configuredPolicy}`).first().catch(()=>null);
  return ready ? schema : {metered:0};
}
