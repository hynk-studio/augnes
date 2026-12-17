import type { Environment } from './access';
import { agentOfferPolicy, agentOfferSchemaReady, registrationId, type AgentIntake } from './agent-offer-policy';
import { authorLimit, configuredPolicy } from './beta-enrollment';
import { canonical, hash } from './contract';
import type { Database } from './store';

export const projectPath = '/api/agent-projects';
export const projectMetadata = '/.well-known/oauth-protected-resource' + projectPath;
export const projectScope = 'augnes:projects';
export const transferScope = 'augnes:transfer-project';

type Limits = {
  mode: AgentIntake['mode'];
  eligible: 'limited' | string[];
  max_owners: number;
  max_projects: number;
};

// Reuse registration admission, including a deployment with an empty
// publication list. No application, result or prior project is required.
export function agentProjectPolicy(env: Environment) {
  const registration = agentOfferPolicy(env);
  const raw = env.BETA_AGENT_PROJECTS;
  if (!registration || typeof raw !== 'string' || raw.length > 2048 || raw.split(':').length !== 5) return null;
  try {
    const p: Limits = JSON.parse(raw);
    const count = (n: number, max: number) => Number.isSafeInteger(n) && n > 0 && n <= max;
    if (Object.keys(p).length !== 4 || !['open','paused','read_only'].includes(p.mode) ||
        !count(p.max_owners,10) || !count(p.max_projects,5)) return null;
    if (p.eligible === 'limited') {
      if (!registration.intake) return null;
    } else if (!Array.isArray(p.eligible) || !count(p.eligible.length,10) ||
        new Set(p.eligible).size !== p.eligible.length || p.eligible.some(id => typeof id !== 'string' ||
          !registrationId.test(id) || registration.registration && registration.registration !== id)) return null;

    const mode = p.mode === 'read_only' || registration.intake?.mode === 'read_only' ? 'read_only'
      : p.mode === 'paused' || registration.intake?.mode === 'paused' ? 'paused' : 'open';
    // Even a single designated registration has a bounded project budget.
    // Use the shared connection meter. Existing selected offer calls stay as before.
    const intake: AgentIntake = registration.intake ?? {mode:'open',publications:[],max_participants:100,
      daily_calls:100,daily_calls_per_participant:100,suspended:[]};
    return { ...p, mode, intake, seats: authorLimit(env),
      verification: {...registration, resource: env.APP_ORIGIN + projectPath} } as const;
  } catch { return null; }
}
export type ProjectPolicy = NonNullable<ReturnType<typeof agentProjectPolicy>>;

// Neither an email address nor a bearer subject is a Web owner identifier.
export const ownerPrincipal = (workspace: string, participant: string) =>
  hash(canonical(['augnes.agent-owner.v1',workspace,participant]));

// This higher-impact action needs two selected owners. Independent
// creation and review can operate without this optional policy.
export function transferEnabled(env:Environment, policy:ProjectPolicy) {
  return env.BETA_AGENT_SUCCESSION==='private-project-v1' && policy.mode==='open' &&
    policy.eligible!=='limited' && policy.eligible.length>=2 && policy.max_projects>=2;
}

export async function projectAvailability(db: Database, policy: ProjectPolicy, workspace: string) {
  if (!await agentOfferSchemaReady(db, {...policy.verification, intake:policy.intake})) return null;
  const row = await db.prepare(`SELECT
      (SELECT count(*) FROM web_planning_beta_author WHERE workspace_id=?)<? AND
      (SELECT count(*) FROM web_planning_agent_owner WHERE workspace_id=?)<? AS vacancy,
      EXISTS (SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_agent_succession') AS transfers,
      (SELECT count(*) FROM sqlite_master WHERE type='trigger' AND
        ((name='web_planning_agent_transfer_apply' AND tbl_name='web_planning_agent_succession') OR
         (name='web_planning_agent_transfer_replay' AND tbl_name='web_planning_workspace'))) AS guards
    FROM web_planning_schema WHERE version=7 AND EXISTS (
      SELECT 1 FROM sqlite_master WHERE type='index' AND name='web_planning_agent_seat')`)
    .bind(workspace,policy.seats,workspace,policy.max_owners).first<{vacancy:number;transfers:number;guards:number}>();
  if (!row) return null;
  // A quota view can be restored after an intact project binding. Keep the
  // independent identity and call checks mandatory for recovery reads.
  const meter = await db.prepare(`SELECT 1 WHERE ${configuredPolicy}`).first().catch(()=>null);
  // If only part of 0028 was restored, a creation replay could mint
  // another project. Keep existing reads and refuse new mutations.
  const metered=!!meter && (row.transfers ? row.guards===2 : row.guards===0);
  return {vacancy:!!row.vacancy, metered, transfers:!!row.transfers, transferReady:!!row.transfers && metered};
}

export type OwnerAdmission = {
  participantId: string; login: string; expiresAt: number; policy: ProjectPolicy; releasedSeat?:boolean;
};

// First select one workspace mapping, then allocate its seat, portfolio and
// revision in the same D1 transaction. Losing a race creates no empty seat.
export function ownerAdmission(db: Database, workspace: string, principal: string, project: string, grant: OwnerAdmission) {
  const {participantId, login, expiresAt, policy} = grant;
  const candidate = 'workspace_id=? AND project_id=? AND owner_login_hash=?';
  return {
    predicate:`EXISTS (SELECT 1 FROM web_planning_agent_connection WHERE workspace_id=?
        AND participant_id=? AND connection_key=? AND (julianday('now')-2440587.5)*86400000<?)
      AND ${configuredPolicy}
      AND (SELECT count(*) FROM web_planning_beta_portfolio WHERE workspace_id=? AND principal_hash=?)<?
      AND (EXISTS (SELECT 1 FROM web_planning_agent_owner JOIN web_planning_beta_projects
        USING(workspace_id,principal_hash) WHERE workspace_id=? AND participant_id=? AND principal_hash=?)
      ${grant.releasedSeat ? `OR EXISTS (SELECT 1 FROM web_planning_beta_author b JOIN web_planning_agent_owner a USING(workspace_id,principal_hash)
        WHERE b.workspace_id=? AND a.participant_id=? AND b.principal_hash=? AND b.project_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM web_planning_beta_portfolio p WHERE p.workspace_id=b.workspace_id AND p.principal_hash=b.principal_hash)
          AND EXISTS (SELECT 1 FROM web_planning_agent_succession r WHERE r.workspace_id=b.workspace_id AND r.from_id=a.participant_id AND r.state='accepted'))` : ''}
      OR ((SELECT count(*) FROM web_planning_beta_author WHERE workspace_id=?)<?
        AND (SELECT count(*) FROM web_planning_agent_owner WHERE workspace_id=?)<?
        AND NOT EXISTS(SELECT 1 FROM web_planning_beta_author WHERE workspace_id=? AND principal_hash=?)
        AND NOT EXISTS(SELECT 1 FROM web_planning_workspace WHERE workspace_id=? AND owner_login_hash=?)
        AND NOT EXISTS(SELECT 1 FROM web_planning_beta_portfolio WHERE workspace_id=? AND principal_hash=?)))`,
    values:[workspace,participantId,login,expiresAt, workspace,principal,policy.max_projects,
      workspace,participantId,principal,...(grant.releasedSeat?[workspace,participantId,principal]:[]), workspace,policy.seats,workspace,policy.max_owners,
      workspace,principal,workspace,principal,workspace,principal],
    statements:[
      db.prepare(`INSERT INTO web_planning_beta_author (workspace_id,principal_hash)
        SELECT workspace_id,owner_login_hash FROM web_planning_workspace WHERE ${candidate}
        ON CONFLICT(workspace_id,principal_hash) DO NOTHING`).bind(workspace,project,principal),
      db.prepare(`INSERT INTO web_planning_agent_owner (workspace_id,participant_id,principal_hash)
        SELECT workspace_id,?,owner_login_hash FROM web_planning_workspace WHERE ${candidate}
        ON CONFLICT(workspace_id,participant_id) DO NOTHING`).bind(participantId,workspace,project,principal),
    ],
  };
}
