import { canonical, fail, hash } from './contract';
import type { Environment } from './access';
import type { Database } from './store';

const clientId = /^client_[A-Za-z0-9]{1,100}$/;

// Multi-client deployments opt in per resource. Never infer a client from
// an MCP display name or merge a new allowlist with a legacy registration.
export function mcpClients(browser: string | undefined, single: string | undefined,
  configured: string | undefined, error: string): Map<string, string> {
  if (!browser || !clientId.test(browser) || (single !== undefined) === (configured !== undefined)) fail(error, 503);
  let records: unknown;
  if (configured !== undefined) {
    if (typeof configured !== 'string' || configured.length > 4096) fail(error, 503);
    try { records = JSON.parse(configured); } catch { fail(error, 503); }
  } else records = [{id: single, name: single}];
  if (!Array.isArray(records) || !records.length || records.length > 16) fail(error, 503);
  const clients = new Map<string, string>();
  for (const item of records) {
    if (!item || typeof item.id !== 'string' || !clientId.test(item.id) || browser === item.id ||
        clients.has(item.id) || typeof item.name !== 'string' || !item.name.trim() ||
        item.name.length > 107 || /[\u0000-\u001f\u007f]/.test(item.name) ||
        Object.keys(item).some(key => key !== 'id' && key !== 'name')) fail(error, 503);
    clients.set(item.id, item.name.trim());
  }
  return clients;
}

export function mcpClientHash(issuer: string, client: string) {
  return hash(canonical(['mcp-client.v1', issuer, client]));
}

export type Connection = {userHash: string; id: string; version: number};
export type ConnectionState = 'active' | 'paused' | 'disconnected';
export type ConnectionRow = {connection_id: string; client_hash: string; first_seen: number;
  state: ConnectionState; version: number};

const where = 'workspace_id=? AND user_hash=? AND connection_id=?';
const find = (db: Database, workspace: string, user: string, id: string) =>
  db.prepare('SELECT state,version FROM web_planning_mcp_connection WHERE ' + where)
    .bind(workspace, user, id).first<Pick<ConnectionRow, 'state' | 'version'>>();

// WorkOS Connect sid identifies a consent. Tokens with different jti, scopes
// or resource audiences can share it. An AuthKit login session is independent.
export async function authenticateConnection(env: Environment, issuer: string, subject: string, client: string, sid: string) {
  const userHash = hash(subject), clientHash = mcpClientHash(issuer, client);
  const id = hash(canonical(['mcp-consent.v1', clientHash, userHash, sid]));
  const {DB, WORKSPACE_ID: workspace} = env;
  let row = await find(DB, workspace, userHash, id);
  if (!row) {
    // Authentication bookkeeping only. Never alter a previous decision on
    // token refresh or when two hosts first authenticate concurrently.
    await DB.prepare(`INSERT INTO web_planning_mcp_connection
      (workspace_id,user_hash,connection_id,client_hash,first_seen,state,version)
      VALUES (?,?,?,?,?,'active',1) ON CONFLICT DO NOTHING`)
      .bind(workspace, userHash, id, clientHash, Date.now()).run();
    row = await find(DB, workspace, userHash, id);
  }
  if (!row) fail('connection_unavailable', 503);
  if (row.state !== 'active') fail('connection_blocked', 403);
  return {userHash, id, version: row.version};
}

// Recheck before releasing the response. A pause/resume cycle also invalidates
// a request admitted on an older version. Writes check inside the INSERT too.
export async function checkConnection(env: Environment, connection: Connection) {
  const row = await find(env.DB, env.WORKSPACE_ID, connection.userHash, connection.id);
  if (!row || row.state !== 'active' || row.version !== connection.version) fail('connection_blocked', 403);
}

export async function changeConnection(db: Database, workspace: string, connection: Connection, action: string) {
  const state = action === 'pause' ? 'paused' : action === 'resume' ? 'active' :
    action === 'disconnect' ? 'disconnected' : fail('invalid_action');
  const result = await db.prepare(`UPDATE web_planning_mcp_connection SET state=?,version=version+1
    WHERE ${where} AND version=? AND state IN ('active','paused') AND state<>?`)
    .bind(state, workspace, connection.userHash, connection.id, connection.version, state).run();
  if (result.meta.changes !== 1) fail('connection_changed', 409);
}
