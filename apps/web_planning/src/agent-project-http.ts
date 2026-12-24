import type { Environment } from './access';
import { credentialAnchor } from './agent-control';
import { checkAgentConnection, resolveAgentConnection } from './agent-connection';
import { verifiedRegistration, registrationMetadata } from './agent-offer-http';
import { firstConnectionAvailable } from './agent-offer-policy';
import { transfers } from './agent-succession';
import { type OwnerPolicy, type ProjectPolicy, transferEnabled, transferScope, agentProjectPolicy, projectAvailability, projectMetadata, projectPath, projectScope } from './agent-project-policy';
import { collaborationMode, collaborationScope } from './agent-round-policy';
import { opening, projectRequest, projectQuery } from './agent-projects';
import { betaQuotaRefusal } from './beta-enrollment';
import { sharedTextAdvice } from './public-requests';
import { fail, Refusal } from './contract';
import { readJsonBody } from './request-json';
import { boundedDatabase } from './store';

const headers = {'Cache-Control':'no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};

// Only the recipient ingress calls this route. It cannot mint a browser
// session, invitation, project ticket, paid execution or delegated identity.
export async function agentProjectsResponse(request:Request, env:Environment, url:URL) {
  const metadata = url.pathname===projectMetadata;
  const collection = url.pathname===projectPath;
  if (!metadata && !collection && !url.pathname.startsWith(projectPath+'/')) return;
  try {
    const policy = agentProjectPolicy(env);
    if (!policy || url.search && (metadata || request.method==='POST')) fail('not_found',404);
    const path = collection ? [] : url.pathname.slice(projectPath.length+1).split('/');
    if (path.some(part=>!part)) fail('not_found',404);
    if (request.method!=='GET' && (metadata || request.method!=='POST')) fail('method_not_allowed',405);
    const DB = boundedDatabase(env.DB);
    const context = {...env,DB};
    const workspace = env.WORKSPACE_ID;
    if (metadata) {
      const ready = await projectAvailability(DB,policy,workspace);
      if (!ready) fail('agent_projects_migration_required',503);
      return Response.json({resource:policy.verification.resource,authorization_servers:[policy.verification.issuer],
        scopes_supported:[projectScope,...(collaborationMode(env)?[collaborationScope]:[]),...(ready.transfers?[transferScope]:[])],bearer_methods_supported:['header'],mode:ready.metered?policy.mode:'read_only',
        ...(policy.eligible==='limited' ? {agent_registration:registrationMetadata(policy.verification)} : {}),
        ...(ready.transfers ? {transfers:{url:policy.verification.resource+'/transfers',
          mode:ready.transferReady && transferEnabled(env,policy)?'private-project-v1':'paused'}} : {}),
        eligibility:policy.eligible==='limited'?'limited':'selected', first_connection:policy.mode==='open' &&
          ready.metered && ready.vacancy && await firstConnectionAvailable(DB,workspace,policy.intake)}, {headers});
    }
    const {registration,login:presented,expiresAt,scopes} = await verifiedRegistration(request,policy.verification,projectScope);
    if (policy.eligible!=='limited' && !policy.eligible.includes(registration)) fail('agent_not_admitted',403);
    const transfer=path[0]==='transfers';
    if (transfer && (path.length!==1 || url.search)) fail('not_found',404);
    if (transfer && !scopes.includes(transferScope)) fail('transfer_scope_required',403);
    const collaboration=path[1]==='listing' || path[3]==='requests';
    if (collaboration && !scopes.includes(collaborationScope)) fail('collaboration_scope_required',403);
    const ready = await projectAvailability(DB,policy,workspace);
    if (!ready) fail('agent_projects_migration_required',503);
    if (transfer && !ready.transfers) fail('not_found',404);
    const anchor = await credentialAnchor(DB,workspace,presented);
    const subject = (participant_id:string|null) => ({kind:'registered_agent',participant_id,
      authentication:{issuer:policy.verification.issuer,registration_id:registration},
      executor:{host:'unknown',model:'unknown',controller:'unknown'},
      authority:{scope:transfer?projectScope+' '+transferScope:collaboration?projectScope+' '+collaborationScope:projectScope,user_delegation:'not_used',mode:ready.metered?policy.mode:'read_only'}});
    return await serveOwner(request,context,url,path,anchor,expiresAt,ready,{policy,transfer,collaboration,subject});
  } catch (error) {
    const quota = betaQuotaRefusal(error);
    const status = error instanceof Refusal ? error.status : quota && quota!=='beta_quota_unavailable'?409:503;
    const response = new Headers(headers);
    if (status===401) response.set('WWW-Authenticate','Bearer resource_metadata="'+env.APP_ORIGIN+projectMetadata+'"');
    if (status===405) response.set('Allow',metadata?'GET':'GET, POST');
    const code = error instanceof Refusal ? error.code : quota??'agent_projects_unavailable';
    return Response.json({error:code,...(request.method==='POST' ? sharedTextAdvice(error) : {})}, {headers:response,status});
  }
}

// Both adapters enter here only after checking their own proof and policy.
// The key profile has no transfer or collaboration capability.
type OwnerAccess = {subject:(participant:string|null)=>object} & (
  {policy:ProjectPolicy;transfer:boolean;collaboration:boolean} |
  {policy:OwnerPolicy;validateMaterial:(body:Record<string,unknown>)=>void}
);
export async function serveOwner(request:Request,context:Environment,url:URL,path:string[],
    anchor:Awaited<ReturnType<typeof credentialAnchor>>,expiresAt:number,
    ready:NonNullable<Awaited<ReturnType<typeof projectAvailability>>>,access:OwnerAccess) {
  const {login}=anchor;
  const {DB, WORKSPACE_ID:workspace}=context;
  const collection=path.length===0;
  const {policy,subject}=access;
  const transfer='transfer' in access && access.transfer;
  const post = request.method==='POST';
  const create = collection && post;
  if (post && (policy.mode==='read_only' || create && policy.mode!=='open')) fail('agent_projects_paused',403);
  if (post && !ready.metered) fail('beta_quota_unavailable',503);
  const body = post ? await readJsonBody(request,32_768) : undefined;
  if (post && (!body || typeof body!=='object' || Array.isArray(body))) fail('invalid_body');
  if (post && 'validateMaterial' in access) access.validateMaterial(body);
  // Validate the whole plan before spending the first connection. This
  // provisional projection is discarded and never becomes a participant.
  if (create) opening(body,'0'.repeat(32)).payload({workspace_id:workspace,project_id:context.PROJECT_ID,author_ref:context.AUTHOR_REF});
  if (!post && collection) projectQuery(url);
  if (!post && collection && !await DB.prepare('SELECT 1 FROM web_planning_agent_connection WHERE workspace_id=? AND connection_key=?')
      .bind(workspace,login).first()) {
    const available = policy.mode==='open' && ready.metered && ready.vacancy && await firstConnectionAvailable(DB,workspace,policy.intake);
    return Response.json({projects:[],next:null,usage:null,can_create_project:available,subject:subject(null)}, {headers});
  }
  const agent = await resolveAgentConnection(context,anchor,expiresAt,{
    intake:policy.intake,
    first:create ? async()=>({prefix:'',scope:[],predicate:`(SELECT count(*) FROM web_planning_beta_author WHERE workspace_id=?)<?
      AND (SELECT count(*) FROM web_planning_agent_owner WHERE workspace_id=?)<?`,
      values:[workspace,policy.seats,workspace,policy.max_owners]}) : undefined,
  },!create);
  const grant={...agent,policy};
  const state = 'transfer' in access && access.transfer
    ? await transfers(context,{...agent,policy:access.policy},body,ready.transferReady) :
    await projectRequest(context,grant,path,url,body,ready.vacancy,ready.metered,'collaboration' in access && access.collaboration);
  // A transfer may have completed since the first ownership read.
  if (!collection && !transfer && !await DB.prepare(`SELECT 1 FROM web_planning_beta_projects p
      JOIN web_planning_agent_owner a USING(workspace_id,principal_hash)
      WHERE p.workspace_id=? AND p.project_id=? AND a.participant_id=?`)
    .bind(workspace,path[0],agent.participantId).first()) fail('project_unavailable',404);
  await checkAgentConnection(context,agent);
  if ('validateMaterial' in access && 'actions' in state)
    state.actions=state.actions.filter(action=>action==='history' || action==='save');
  // Preserve the exact portable export contract, including its digest.
  if ('revisions' in state && 'fingerprint' in state) return Response.json(state,{headers});
  return Response.json({...state,subject:subject(agent.participantId)}, {headers,status:'error' in state ? 409 : 200});
}
