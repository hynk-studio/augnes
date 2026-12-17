import type { Environment } from './access';
import { fail } from './contract';

export const connectionMatch = 'workspace_id=? AND connection_key=? AND participant_id=?';

export function requireCurrentToken(expiresAt: number) {
  if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) fail('agent_token_invalid', 401);
}

export async function resolveAgentConnection({ DB, WORKSPACE_ID: workspace }: Environment, login: string, expiresAt: number) {
  const find = () => DB.prepare(`SELECT participant_id FROM web_planning_agent_connection
    WHERE workspace_id=? AND connection_key=?`).bind(workspace, login).first<{ participant_id: string }>();
  let row = await find();
  if (!row) {
    // First authentication can be an empty collection GET. Record only this
    // binding, never replace a racing winner or remint identity for past offers.
    requireCurrentToken(expiresAt);
    await DB.prepare(`INSERT INTO web_planning_agent_connection (workspace_id,connection_key)
      SELECT ?,? WHERE (julianday('now')-2440587.5)*86400000<? AND NOT EXISTS (
        SELECT 1 FROM web_planning_request_application a JOIN web_planning_public_request p
          ON p.publication_id=a.publication_id WHERE p.workspace_id=? AND a.applicant_login=?
      ) ON CONFLICT(workspace_id,connection_key) DO NOTHING`)
      .bind(workspace, login, expiresAt, workspace, login).run();
    row = await find();
  }
  requireCurrentToken(expiresAt);
  if (!row || !/^[0-9a-f]{32}$/.test(row.participant_id)) fail('agent_connection_unavailable', 503);
  return { participantId: row.participant_id, expiresAt };
}

export async function checkAgentConnection({ DB, WORKSPACE_ID: workspace }: Environment, login: string,
  agent: { participantId: string; expiresAt: number }) {
  const bound = await DB.prepare('SELECT 1 FROM web_planning_agent_connection WHERE ' + connectionMatch)
    .bind(workspace, login, agent.participantId).first();
  requireCurrentToken(agent.expiresAt);
  if (!bound) fail('agent_connection_unavailable', 503);
}
