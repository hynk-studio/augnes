import type { Environment } from './access';
import { confirmControl, type Control } from './agent-control';
import { verifiedRegistration } from './agent-offer-http';
import { agentApplicantKey, agentOfferPolicy, registrationId, storedAgentRegistration } from './agent-offer-policy';
import { canonical, exact, fail, Refusal, UUID } from './contract';
import { readJsonBody } from './request-json';
import { boundedDatabase } from './store';

const path='/api/agent-connections';
const metadata='/.well-known/oauth-protected-resource'+path;
const scope='augnes:manage-connection';
const headers={'Cache-Control':'no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};

type Window=Omit<Control,'target_key'> & {registration_id:string};

// No client-controlled issuer lookup. An operator must pin a single change
// and drain ordinary registration traffic, including when replacing issuers.
function maintenance(env:Environment) {
  const policy=agentOfferPolicy({...env,BETA_AGENT_CONTROL:undefined});
  const raw=env.BETA_AGENT_CONTROL;
  if (!policy || policy.intake?.mode==='read_only' || typeof raw!=='string' ||
      raw.length>1024 || raw.split(':').length!==6) return null;
  try {
    const w:Window=JSON.parse(raw);
    const issuer=env.WORKOS_AGENT_TARGET_ISSUER??policy.issuer;
    const url=new URL(issuer);
    if (url.protocol!=='https:' || url.origin!==issuer || Object.keys(w).length!==5 ||
        typeof w.operation_id!=='string' || !UUID.test(w.operation_id) ||
        typeof w.participant_id!=='string' || !/^[0-9a-f]{32}$/.test(w.participant_id) ||
        !Number.isSafeInteger(w.expected_version) || w.expected_version<0 || w.expected_version>=32 ||
        !['enroll','replace','recover','remove'].includes(w.action) || typeof w.registration_id!=='string' ||
        !registrationId.test(w.registration_id) ||
        w.action!=='remove' && policy.intake?.suspended.includes(w.registration_id)) return null;
    const resource=env.APP_ORIGIN+path;
    return {active:{...policy,resource},target:{issuer,resource,registration:w.registration_id,intake:null},
      change:{...w,issuer}};
  } catch {return null;}
}

export async function agentControlResponse(request:Request,env:Environment,url:URL) {
  if (url.pathname!==path && url.pathname!==metadata) return;
  try {
    const gate=maintenance(env);
    if (!gate || url.search) fail('not_found',404);
    const {active,target,change}=gate;
    if (url.pathname===metadata) {
      if (request.method!=='GET') fail('method_not_allowed',405);
      return Response.json({resource:active.resource,authorization_servers:[...new Set([active.issuer,target.issuer])],
        scopes_supported:[scope],bearer_methods_supported:['header']},{headers});
    }
    if (request.method!=='POST') fail('method_not_allowed',405);
    const input=await readJsonBody(request,2048);
    exact(input,'operation_id,participant_id,expected_version,action,issuer,registration_id,confirm');
    const {confirm,...requested}=input;
    if (!['authorize','accept','recover','remove'].includes(confirm) ||
        canonical(requested)!==canonical(change)) fail('agent_not_admitted',403);
    const auth=await verifiedRegistration(request,confirm==='accept'||confirm==='recover'?target:active,scope);
    const {issuer,registration_id,...common}=change;
    const suspended=active.intake?.suspended??[];
    const restricted=(key:string)=>suspended.includes(storedAgentRegistration(key)??'');
    const result=await confirmControl(boundedDatabase(env.DB),env.WORKSPACE_ID,
      {...common,target_key:agentApplicantKey(issuer,registration_id)}, {key:auth.login,expiresAt:auth.expiresAt},confirm,restricted);
    return Response.json(result,{headers});
  } catch (error) {
    const status=error instanceof Refusal?error.status:503;
    const response=new Headers(headers);
    if (status===401) response.set('WWW-Authenticate','Bearer resource_metadata="'+env.APP_ORIGIN+metadata+'"');
    if (status===405) response.set('Allow',url.pathname===metadata?'GET':'POST');
    return Response.json({error:error instanceof Refusal?error.code:'agent_control_unavailable'},{headers:response,status});
  }
}
