import { readerHead, accountPolicy } from './web-appearance';
import { authorizeSharedHome, csrfCookie, csrfToken, mcpConnectionsEnabled, mcpConnectionsPath, requireCsrf } from './access';
import { accountMcpPolicy } from './account-mcp-policy';
import { canonical, fail, FINGERPRINT, hash, Refusal } from './contract';
import { changeConnection, mcpClientHash, type ConnectionRow } from './mcp-connections';
import { escape } from './page';
import { participantMcpPolicy } from './participant-mcp-auth';
import type { RecipientEnvironment } from './recipient-origins';
import { requestText } from './request-json';
import { workspaceHeader } from './workspace-home';

function clientNames(env: RecipientEnvironment) {
  const labels = new Map<string, string[]>();
  for (const policy of [accountMcpPolicy, participantMcpPolicy]) {
    try {
      const {issuer, clients} = policy(env);
      for (const [id, name] of clients) {
        const key = mcpClientHash(issuer, id);
        const scope = policy === accountMcpPolicy ? 'Account overview' : 'File requests';
        const label = `<bdi translate="no">${escape(name)}</bdi> · <span>${scope}</span>`;
        labels.set(key, [...(labels.get(key) ?? []), label]);
      }
    } catch (error) {
      // Users can still disconnect a previously configured client.
      if (!(error instanceof Refusal)) throw error;
    }
  }
  return labels;
}

function card(row: ConnectionRow, labelHtml: string, csrf: string, action: string) {
  const state = {active: 'Active', paused: 'Paused', disconnected: 'Disconnected'}[row.state];
  const control = row.state === 'active' ? '<button name="action" value="pause">Pause</button>' :
    '<button name="action" value="resume">Resume access</button>';
  return `<li class="context-note"><h2>${labelHtml}</h2>
    <p><strong>${state}</strong> · <span>Connection <code>${escape(row.connection_id.slice(7, 19))}</code></span></p>
    <p class="record-context">First used <time dir="ltr">${escape(new Date(row.first_seen).toUTCString())}</time></p>
    ${row.state === 'disconnected' ? '<p>Reconnect with a new OAuth consent. Start sign-in again from the client you trust. This connection stays closed.</p>' :
      `<form method="post" action="${escape(action)}">
        <input type="hidden" name="csrf" value="${escape(csrf)}">
        <input type="hidden" name="connection" value="${escape(row.connection_id)}">
        <input type="hidden" name="version" value="${row.version}">
        ${control}
        <details><summary>Disconnect permanently</summary>
          <p>Augnes will block all tokens for this consent, including renewals. You will need a new consent to reconnect.</p>
          <button name="action" value="disconnect">Disconnect this connection</button>
        </details>
      </form>`}
  </li>`;
}

// Called only after AuthKit verifies the browser user and session. A bearer
// cannot list other connections or authorize a change to its own status.
export async function connectionResponse(request: Request, env: RecipientEnvironment, url: URL,
  user: {id: string; email: string; sessionId: string}, headers: Record<string, string>) {
  const htmlHeaders = {...headers, 'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': headers['Content-Security-Policy'] + accountPolicy};
  const head = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Assistant connections · Augnes</title>${readerHead}<link rel="stylesheet" href="/style.css"></head>`;
  const mast = workspaceHeader('/auth/logout', {accountOverview: true, explore: true, directory: false}, false, false, 'account');
  try {
    if (!mcpConnectionsEnabled(env)) fail('not_found', 404);
    if (request.headers.has('authorization') || !user.id || !user.sessionId) fail('access_denied', 403);
    const {DB} = authorizeSharedHome(request, env, {login: user.email, ingress: 'public-recipient'});
    const cursor = url.searchParams.get('cursor') ?? '';
    if (url.search && (url.searchParams.size !== 1 || !FINGERPRINT.test(cursor))) fail('invalid_cursor', 400);
    const userHash = hash(user.id);
    const form = {operation: 'mcp-connections', env, local: false,
      principalHash: hash(canonical([userHash, user.sessionId, env.APP_ORIGIN]))} as const;
    const action = mcpConnectionsPath + url.search;
    if (request.method === 'POST') {
      if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded')
        fail('invalid_form', 415);
      const values = new URLSearchParams(await requestText(request, 4096));
      const id = values.get('connection') ?? '', version = Number(values.get('version'));
      if (values.size !== 4 || !FINGERPRINT.test(id) || !Number.isSafeInteger(version) || version < 1 ||
          values.get('version') !== String(version) || !values.has('action')) fail('invalid_form', 400);
      requireCsrf(form, request, values.get('csrf'));
      await changeConnection(DB, env.WORKSPACE_ID, {userHash, id, version}, values.get('action')!);
      return new Response(null, {status: 303, headers: {...headers, Location: action}});
    }
    if (request.method !== 'GET') fail('method_not_allowed', 405);
    const {results} = await DB.prepare(`SELECT connection_id,client_hash,first_seen,state,version
      FROM web_planning_mcp_connection WHERE workspace_id=? AND user_hash=? AND connection_id>?
      ORDER BY connection_id LIMIT 21`).bind(env.WORKSPACE_ID, userHash, cursor).all<ConnectionRow>();
    const csrf = csrfToken(form, request), names = clientNames(env);
    const items = results.slice(0, 20).map(row =>
      card(row, names.get(row.client_hash)?.join(' / ') ?? 'Previously configured client', csrf, action)).join('');
    const page = `${head}<body><a class="skip" href="#project-entry" data-copy="nav.skip">Skip to content</a>
      ${mast}
      <main id="project-entry" class="explore-catalog" tabindex="-1"><h1>Assistant connections</h1>
      <p>Changes apply to every device sharing one OAuth consent. Your work, invitations and sign-in stay in place.</p>
      <p>Resume a paused client here. Active connections still need permission for each action. Manage provider access separately.</p>
      ${items ? '<ul>' + items + '</ul>' : '<p>No connections on this page. Connections appear after their first authenticated use.</p>'}
      ${results.length > 20 ? `<p><a href="${mcpConnectionsPath}?cursor=${encodeURIComponent(results[19].connection_id)}">More connections</a></p>` : ''}
      ${cursor ? `<p><a href="${mcpConnectionsPath}">First page</a></p>` : ''}
      <section aria-labelledby="independent-work"><h2 id="independent-work">Work without email</h2>
      <p>Use your original registration in your private client.</p>
      <p><a href="/connect#resume/research">Find my contributions</a></p>
      <p><a href="/connect#resume/projects">Resume my project</a></p></section></main></body></html>`;
    return new Response(page, {headers: {...htmlHeaders,
      'Referrer-Policy': 'same-origin', 'Set-Cookie': csrfCookie(form, csrf)}});
  } catch (err) {
    if (err instanceof Refusal && err.status === 409) return new Response(
      `${head}<body>${mast}<main><h1>Connection changed</h1>
      <p>Nothing changed. Check current connections before trying again.</p>
      <p><a href="/account/connections">Check current connections</a></p></main></body></html>`,
      {status: 409, headers: htmlHeaders});
    const reason = err instanceof Refusal ? err : new Refusal('connections_unavailable', 503);
    return Response.json({error: reason.code}, {status: reason.status, headers});
  }
}
