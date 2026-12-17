import type { Environment } from './access';
import { confirmControl, credentialAnchor, readControl } from './agent-control';
import { keyBearer, privateHeaders, tokenResponse, type Grant } from './agent-key-oauth';
import {
  controlPath,
  exchangePath,
  keyPolicy,
  keyWindow,
  manageScope,
  ownerLimits,
  projectsPath,
} from './agent-key-policy';
import { serveOwner } from './agent-project-http';
import { ownerPrincipal, projectAvailability, projectScope } from './agent-project-policy';
import { betaQuotaRefusal } from './beta-enrollment';
import { boundedText, canonical, exact, fail, hash, Refusal, UUID } from './contract';
import { readJsonBody } from './request-json';
import { requestDatabaseBudget, type Database } from './store';

type Proof = Awaited<ReturnType<typeof keyBearer>>;
const unavailable = () => fail('agent_key_restore_required', 503);

async function control(request: Request, db: Database, grant: Grant, proof: Proof) {
  const { selection: p, window } = grant;
  if (!window || !p.binding) return unavailable();
  const input = await readJsonBody(request, 2048);
  exact(input, 'participant_id,operation_id,expected_version,action,target,confirm');
  const { confirm, ...intent } = input;
  if (!['authorize', 'accept', 'recover', 'remove'].includes(confirm) || canonical(intent) !== canonical(window))
    fail('agent_not_admitted', 403);
  const { workspace_id: w, binding: pin, credential } = p;
  const owner = await db
    .prepare(
      `SELECT participant_id,connection_key,control_version
    FROM web_planning_agent_connection WHERE workspace_id=? AND participant_id=?`
    )
    .bind(w, pin.participant_id)
    .first<{ participant_id: string; connection_key: string; control_version: number }>();
  if (!owner || owner.connection_key !== p.anchor) return unavailable();
  const roles = await readControl(db, w, owner);
  if (owner.control_version === pin.version) {
    if (roles.current !== credential(pin.active) || roles.recovery !== (pin.standby ? credential(pin.standby) : null))
      return unavailable();
  } else if (owner.control_version !== pin.version + 1) return unavailable();
  // A response lost at v+1 can only return the matching journal receipt.
  // confirmControl still checks both controllers, the intent and generation.
  const { target, ...change } = window;
  const restricted = (key: string) => p.suspended.some((k) => credential(k) === key);
  const result = await confirmControl(db, w, { ...change, target_key: credential(target) }, proof, confirm, restricted);
  return Response.json(result, { headers: privateHeaders });
}

function allowedPath(parts: string[], post: boolean) {
  if (!parts.length) return true;
  if (!UUID.test(parts[0])) return false;
  if (parts.length === 1) return !post;
  if (parts[1] !== 'works') return false;
  if (parts.length === 2) return !post;
  if (!UUID.test(parts[2])) return false;
  return parts.length === 3 || (!post && parts.length === 4 && parts[3] === 'history');
}

async function projects(request: Request, url: URL, context: Environment, grant: Grant, proof: Proof) {
  const path = url.pathname === projectsPath ? [] : url.pathname.slice(projectsPath.length + 1).split('/');
  if (!allowedPath(path, request.method === 'POST')) fail('not_found', 404);
  const { selection: p } = grant;
  const { DB, WORKSPACE_ID: w } = context;
  const pin = p.binding;
  const policy = ownerLimits(p);
  const ready = await projectAvailability(DB, policy, w);
  if (!ready?.transferReady) return unavailable(); // require the complete 0028 protections
  const anchor = await credentialAnchor(DB, w, proof.key, pin?.standby ? p.credential(pin.standby) : null);
  if (
    anchor.login !== p.anchor ||
    anchor.controlVersion !== (pin?.version ?? 0) ||
    (pin && pin.participant_id !== anchor.participantId)
  )
    return unavailable();
  const subject = (participant_id: string | null) => ({
    kind: 'key_participant',
    participant_id,
    authentication: { issuer: p.origin, method: 'private_key_jwt', key_thumbprint: proof.client },
    executor: { host: 'unknown', model: 'unknown', controller: 'unknown' },
    authority: { scope: projectScope, user_delegation: 'not_used', mode: policy.mode },
  });
  return serveOwner(request, context, url, path, anchor, proof.expiresAt, ready, {
    policy,
    subject,
    validateMaterial(body) {
      exact(body.evidence, 'source,text');
      const evidence = { source: boundedText(body.evidence.source, true), text: boundedText(body.evidence.text, true) };
      if (hash(canonical(evidence)) !== p.material.digest) fail('material_mismatch', 403);
    },
  });
}

// Separate OAuth and resource endpoints, no discovery or browser sessions.
// A malformed maintenance window closes ordinary access, including for
// previously issued tokens. It never routes into an external verifier.
export async function agentKeyResponse(request: Request, env: Environment, url: URL) {
  const { pathname: path } = url;
  const exchange = path === exchangePath,
    management = path === controlPath;
  if (!exchange && !management && path !== projectsPath && !path.startsWith(projectsPath + '/')) return;
  try {
    const selection = await keyPolicy(env);
    if (!selection || !env.AGENT_KEY_EXCHANGES) fail('not_found', 404);
    const maintenance = env.BETA_AGENT_KEY_CONTROL !== undefined;
    const window = maintenance ? keyWindow(env.BETA_AGENT_KEY_CONTROL, selection) : null;
    if (
      (maintenance && !window) ||
      (!exchange && management !== maintenance) ||
      (url.search && (exchange || management || request.method === 'POST'))
    )
      fail('not_found', 404);
    if (request.method !== 'POST' && (exchange || management || request.method !== 'GET'))
      fail('method_not_allowed', 405);
    if (
      request.headers.has('Cookie') ||
      request.headers.has('x-web-planning-project') ||
      request.headers.has('Origin') ||
      ['same-site', 'cross-site'].includes(request.headers.get('sec-fetch-site') ?? '')
    )
      fail('agent_token_only', 403);
    const budget = requestDatabaseBudget();
    const db = budget(env.AGENT_KEY_EXCHANGES);
    const grant = {
      selection,
      window,
      resource: selection.origin + (window ? controlPath : projectsPath),
      scope: window ? manageScope : projectScope,
    };
    if (exchange) return await tokenResponse(request, db, grant);
    const proof = await keyBearer(request, db, grant);
    const DB = budget(env.DB);
    // An operator pins only a committed project. A pre-allocation
    // snapshot must not let a returning owner replace a missing project.
    if (selection.binding) {
      const { participant_id } = selection.binding;
      const assigned = await DB.prepare(
        `SELECT 1 FROM web_planning_agent_owner a
        JOIN web_planning_beta_author b USING(workspace_id,principal_hash)
        JOIN web_planning_beta_projects p USING(workspace_id,principal_hash,project_id)
        WHERE a.workspace_id=? AND a.participant_id=? AND a.principal_hash=?`
      )
        .bind(selection.workspace_id, participant_id, ownerPrincipal(selection.workspace_id, participant_id))
        .first();
      if (!assigned) return unavailable();
    }
    if (management) return await control(request, DB, grant, proof);
    return await projects(request, url, { ...env, DB }, grant, proof);
  } catch (error) {
    const quota = betaQuotaRefusal(error);
    const status = error instanceof Refusal ? error.status : quota && quota !== 'beta_quota_unavailable' ? 409 : 503;
    const headers = new Headers(privateHeaders);
    if (status === 401) headers.set('WWW-Authenticate', 'Bearer error="invalid_token"');
    if (status === 405) headers.set('Allow', exchange || management ? 'POST' : 'GET, POST');
    return Response.json(
      { error: error instanceof Refusal ? error.code : (quota ?? 'agent_key_unavailable') },
      { status, headers }
    );
  }
}
