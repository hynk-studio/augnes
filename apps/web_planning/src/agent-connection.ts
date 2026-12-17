import type { Environment } from './access';
import type { credentialAnchor } from './agent-control';
import type { AgentIntake } from './agent-offer-policy';
import { fail, hash } from './contract';

const connectionMatch = 'workspace_id=? AND connection_key=? AND participant_id=?';

export function requireCurrentToken(expiresAt: number) {
  if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) fail('agent_token_invalid', 401);
}

// The caller supplies a live publication predicate only for first admission.
// In limited mode, even previously selected bindings share one UTC budget.
type Admission = {
  intake: AgentIntake;
  first?: () => Promise<{ prefix: string; scope: (number | string)[]; predicate: string; values: (number | string)[] }>;
};
const current = "(julianday('now')-2440587.5)*86400000<?";
const daily = `(SELECT coalesce(sum(calls),0) FROM web_planning_agent_connection
  WHERE workspace_id=? AND call_day=date('now'))<?`;

type Anchor = Awaited<ReturnType<typeof credentialAnchor>>;
export type AgentAuthority = {
  login:string; participantId:string; controlVersion:number|null; expiresAt:number;
};

// Pin the generation observed during journal replay. Only pre-0027 schemas
// lack the column. Reuse this predicate inside each conditional write so
// a later control change cannot be bridged by a previously admitted request.
export function agentWriteGate(workspace:string, agent?:AgentAuthority) {
  if (!agent) return {sql:'',args:[]};
  const {login,participantId,controlVersion,expiresAt}=agent;
  const version=controlVersion===null ? '' : ' AND control_version=?';
  return {sql:` AND EXISTS (SELECT 1 FROM web_planning_agent_connection
      WHERE ${connectionMatch}${version} AND ${current})`,
    args:[workspace,login,participantId,...(controlVersion===null?[]:[controlVersion]),expiresAt]};
}

export async function resolveAgentConnection({ DB, WORKSPACE_ID: workspace }: Environment, anchor: Anchor,
  expiresAt: number, admission: Admission | null, existingOnly = false) {
  // Even a previously unused publication must not continue a mis-restored
  // connection under a different participant. The applicant-first index
  // also serves the registration's private collection.
  const {login,controlVersion}=anchor;
  const controlled=controlVersion!==null;
  // A first registration can become a reserved target while waiting for
  // admission. The target check and connection insertion must be atomic.
  const unreserved=controlled ? `AND NOT EXISTS (SELECT 1 FROM web_planning_agent_control
    WHERE workspace_id=? AND target_key=? AND version IS NOT NULL)` : '';
  const reservation=controlled?[workspace,login]:[];
  const applicant = hash(login);
  const find = () => DB.prepare(`SELECT c.participant_id, ${controlled?'c.control_version':'NULL'} AS generation, EXISTS (
      SELECT 1 FROM web_planning_request_application a INDEXED BY web_planning_application_history
      JOIN web_planning_public_request p ON p.publication_id=a.publication_id
      WHERE a.applicant_hash=? AND a.agent_participant_id IS NOT c.participant_id AND p.workspace_id=c.workspace_id
    ) AS conflict FROM web_planning_agent_connection c WHERE c.workspace_id=? AND c.connection_key=?`)
    .bind(applicant, workspace, login).first<{ participant_id: string; generation:number|null; conflict: number }>();
  let row = await find();
  if (!row && (existingOnly || anchor.participantId!==null)) fail('agent_not_admitted', 403);
  let charged = false;
  if (!row && admission) {
    const { intake, first } = admission;
    if (intake.mode !== 'open' || !first) fail('agent_not_admitted', 403);
    const gate = await first();
    requireCurrentToken(expiresAt);
    // Competing first calls cannot overbook a slot or leave an unpaid row.
    const inserted = await DB.prepare(`${gate.prefix}
      INSERT INTO web_planning_agent_connection (workspace_id,connection_key,call_day,calls)
      SELECT ?,?,date('now'),1 WHERE ${current} AND ${daily}
        AND (SELECT count(*) FROM web_planning_agent_connection WHERE workspace_id=?)<?
        AND NOT EXISTS (SELECT 1 FROM web_planning_request_application a JOIN web_planning_public_request p
          ON p.publication_id=a.publication_id WHERE p.workspace_id=? AND a.applicant_hash=?)
        ${unreserved} AND ${gate.predicate} ON CONFLICT(workspace_id,connection_key) DO NOTHING`)
      .bind(...gate.scope, workspace, login, expiresAt, workspace, intake.daily_calls,
        workspace, intake.max_participants, workspace, applicant, ...reservation, ...gate.values).run();
    charged = inserted.meta.changes === 1;
    row = await find();
    requireCurrentToken(expiresAt);
    if (!row && !charged) fail('agent_admission_unavailable', 429);
  } else if (!row) {
    // First authentication can be an empty collection GET. Record only this
    // binding, never replace a racing winner or remint identity for past offers.
    requireCurrentToken(expiresAt);
    await DB.prepare(`INSERT INTO web_planning_agent_connection (workspace_id,connection_key)
      SELECT ?,? WHERE (julianday('now')-2440587.5)*86400000<? AND NOT EXISTS (
        SELECT 1 FROM web_planning_request_application a JOIN web_planning_public_request p
          ON p.publication_id=a.publication_id WHERE p.workspace_id=? AND a.applicant_hash=?
      ) ${unreserved} ON CONFLICT(workspace_id,connection_key) DO NOTHING`)
      .bind(workspace, login, expiresAt, workspace, applicant, ...reservation).run();
    row = await find();
  }
  requireCurrentToken(expiresAt);
  if (!row || row.conflict !== 0 || !/^[0-9a-f]{32}$/.test(row.participant_id)) fail('agent_connection_unavailable', 503);
  if (row.generation!==controlVersion || anchor.participantId!==null && row.participant_id!==anchor.participantId)
    fail('agent_not_admitted',403);
  if (admission && !charged) {
    const { intake } = admission;
    const updated = await DB.prepare(`UPDATE web_planning_agent_connection
      SET call_day=date('now'), calls=CASE WHEN call_day=date('now') THEN calls+1 ELSE 1 END
      WHERE ${connectionMatch}${controlled?' AND control_version=?':''} AND ${current} AND ${daily}
        AND (call_day<>date('now') OR calls<?)`)
      .bind(workspace, login, row.participant_id, ...(controlled?[controlVersion]:[]), expiresAt, workspace, intake.daily_calls,
        intake.daily_calls_per_participant).run();
    requireCurrentToken(expiresAt);
    if (updated.meta.changes !== 1) fail('agent_call_limit', 429);
  }
  return {login,participantId:row.participant_id,controlVersion,expiresAt};
}

export async function checkAgentConnection({ DB, WORKSPACE_ID: workspace }: Environment, agent:AgentAuthority) {
  const bound = await DB.prepare(`SELECT ${agent.controlVersion===null?'NULL':'control_version'} AS generation
    FROM web_planning_agent_connection WHERE ${connectionMatch}`)
    .bind(workspace,agent.login,agent.participantId).first<{generation:number|null}>();
  requireCurrentToken(agent.expiresAt);
  if (!bound) fail('agent_connection_unavailable', 503);
  if (bound.generation!==agent.controlVersion) fail('agent_not_admitted',403);
}
