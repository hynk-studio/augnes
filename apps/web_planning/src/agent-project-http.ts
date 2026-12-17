import type { Environment } from './access';
import { credentialAnchor } from './agent-control';
import { checkAgentConnection, resolveAgentConnection } from './agent-connection';
import { verifiedRegistration, registrationMetadata } from './agent-offer-http';
import { firstConnectionAvailable } from './agent-offer-policy';
import { agentProjectPolicy, projectAvailability, projectMetadata, projectPath, projectScope } from './agent-project-policy';
import { collaborationMode, collaborationScope } from './agent-round-policy';
import { opening, projectRequest, projectQuery } from './agent-projects';
import { betaQuotaRefusal } from './beta-enrollment';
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
        scopes_supported:[projectScope,...(collaborationMode(env)?[collaborationScope]:[])],bearer_methods_supported:['header'],mode:ready.metered?policy.mode:'read_only',
        ...(policy.eligible==='limited' ? {agent_registration:registrationMetadata(policy.verification)} : {}),
        eligibility:policy.eligible==='limited'?'limited':'selected', first_connection:policy.mode==='open' &&
          ready.metered && ready.vacancy && await firstConnectionAvailable(DB,workspace,policy.intake)}, {headers});
    }
    const {registration,login:presented,expiresAt,scopes} = await verifiedRegistration(request,policy.verification,projectScope);
    if (policy.eligible!=='limited' && !policy.eligible.includes(registration)) fail('agent_not_admitted',403);
    const collaboration=path[1]==='listing' || path[3]==='requests';
    if (collaboration && !scopes.includes(collaborationScope)) fail('collaboration_scope_required',403);
    const ready = await projectAvailability(DB,policy,workspace);
    if (!ready) fail('agent_projects_migration_required',503);
    const login = await credentialAnchor(DB,workspace,presented);
    const post = request.method==='POST';
    const create = collection && post;
    if (post && (policy.mode==='read_only' || create && policy.mode!=='open')) fail('agent_projects_paused',403);
    if (post && !ready.metered) fail('beta_quota_unavailable',503);
    const body = post ? await readJsonBody(request,32_768) : undefined;
    if (post && (!body || typeof body!=='object' || Array.isArray(body))) fail('invalid_body');
    // Validate the whole plan before spending the first connection. This
    // provisional projection is discarded and never becomes a participant.
    if (create) opening(body,'0'.repeat(32)).payload({workspace_id:workspace,project_id:env.PROJECT_ID,author_ref:env.AUTHOR_REF});
    const subject = (participant_id:string|null) => ({kind:'registered_agent',participant_id,
      authentication:{issuer:policy.verification.issuer,registration_id:registration},
      executor:{host:'unknown',model:'unknown',controller:'unknown'},
      authority:{scope:collaboration?projectScope+' '+collaborationScope:projectScope,user_delegation:'not_used',mode:ready.metered?policy.mode:'read_only'}});
    if (!post && collection) projectQuery(url);
    if (!post && collection && !await DB.prepare('SELECT 1 FROM web_planning_agent_connection WHERE workspace_id=? AND connection_key=?')
        .bind(workspace,login).first()) {
      const available = policy.mode==='open' && ready.metered && ready.vacancy && await firstConnectionAvailable(DB,workspace,policy.intake);
      return Response.json({projects:[],next:null,usage:null,can_create_project:available,subject:subject(null)}, {headers});
    }
    const agent = await resolveAgentConnection(context,login,expiresAt,{
      intake:policy.intake,
      first:create ? async()=>({prefix:'',scope:[],predicate:`(SELECT count(*) FROM web_planning_beta_author WHERE workspace_id=?)<?
        AND (SELECT count(*) FROM web_planning_agent_owner WHERE workspace_id=?)<?`,
        values:[workspace,policy.seats,workspace,policy.max_owners]}) : undefined,
    },!create);
    const state = await projectRequest(context,{...agent,login,policy},path,url,body,ready.vacancy,ready.metered,collaboration);
    await checkAgentConnection(context,login,agent);
    // Preserve the exact portable export contract, including its digest.
    if ('revisions' in state && 'fingerprint' in state) return Response.json(state,{headers});
    return Response.json({...state,subject:subject(agent.participantId)}, {headers,status:'error' in state ? 409 : 200});
  } catch (error) {
    const quota = betaQuotaRefusal(error);
    const status = error instanceof Refusal ? error.status : quota && quota!=='beta_quota_unavailable'?409:503;
    const response = new Headers(headers);
    if (status===401) response.set('WWW-Authenticate','Bearer resource_metadata="'+env.APP_ORIGIN+projectMetadata+'"');
    if (status===405) response.set('Allow',metadata?'GET':'GET, POST');
    return Response.json({error:error instanceof Refusal?error.code:quota??'agent_projects_unavailable'}, {headers:response,status});
  }
}
