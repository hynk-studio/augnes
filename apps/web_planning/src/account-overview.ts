import type { BetaUsage } from './beta-lifecycle';
import { authorize, authorizeSharedHome, projectEntryEnabled, sharedHomeEnabled, type Access,
  type Environment, type Principal, type SharedHomeAccess } from './access';
import { accountOverviewSections, overviewSelection, type AccountOverviewSection } from './account-overview-query';
import { betaEnabled, betaEnrollment, betaSchemaReady } from './beta-enrollment';
import { fileRequestSummaries } from './beta-invitations';
import { fail, type WorkRef } from './contract';
import { projectSummaries } from './projects';
import { sharedWorkSummaries } from './shared-work';
import { boundedDatabase } from './store';
import type { PlanStep } from './work-resume';

export {accountOverviewSections, type AccountOverviewSection};
export interface AccountOverviewItem {
  role:'owner'|'shared_reader'|'shared_contributor'|'participant';
  title:string;
  status:'saved'|'no_continuing_work'|'continuing_work_unavailable'|'read_only'|'updates_available'|'updates_used'|
    'accepting_return'|'return_recorded'|'return_closed';
  actions:string[];
  url:string;
  ref?:WorkRef;
  grant_id?:string;
  project_id?:string;
  goal?:string;
  archived?:boolean;
  continuation_archived?:boolean;
  latest_activity?:{ref:WorkRef;goal:string;recorded_at:string;url:string;archived?:boolean};
  obligation?:string;
  plan_step?:PlanStep;
  next_action?:string;
  remaining_updates?:number;
  expires?:number;
}
interface OverviewPage {usage?:BetaUsage|null;available:boolean; items:AccountOverviewItem[]; next:string|null}
export interface AccountOverview {
  schema:'augnes.account-overview.v1';
  sections:Partial<Record<AccountOverviewSection,OverviewPage>>;
}

function unavailable():OverviewPage { return {available:false,items:[],next:null}; }

async function ownedOverview(owner:Access,cursor:string,projection:'heads'|'overview'):Promise<OverviewPage> {
  const page=await projectSummaries(owner,cursor,projection);
  const items=page.items.map((project):AccountOverviewItem=>{
    const projectUrl='/?project='+project.project_id;
    const work=project.continuation_work_id;
    const item:AccountOverviewItem={role:'owner',title:project.name,project_id:project.project_id,
      status:work?'continuing_work_unavailable':'no_continuing_work',url:projectUrl,actions:['open_project']};
    if(project.archived!==undefined){
      item.archived=project.archived;
      item.continuation_archived=project.continuation_archived;
    }
    if(work && project.ref && project.goal) {
      item.status='saved';
      item.goal=project.goal;
      item.ref=project.ref;
      const step=project.plan_step;
      if(step) {
        item.plan_step=step;
        // Older clients read next_action as the owner's own plan.
        if(step.kind==='next_check' || step.kind==='owner_decision')item.next_action=step.text;
      }
      item.url=projectUrl+'#work='+work;
      item.actions.push(project.archived||project.continuation_archived?'read_work':'resume_work');
    }
    if(project.latest_activity) {
      item.latest_activity={...project.latest_activity,url:projectUrl+'#work='+project.latest_activity.ref.work_id};
    }
    return item;
  });
  return {available:true,items,next:page.next,...(page.usage!==undefined?{usage:page.usage}:{})};
}

async function sharedOverview(home:SharedHomeAccess,cursor:string):Promise<OverviewPage> {
  const page=await sharedWorkSummaries(home,cursor);
  const items=page.items.map((work):AccountOverviewItem=>({
    role:work.max_updates===0?'shared_reader':'shared_contributor',title:work.goal,
    status:work.max_updates===0?'read_only':work.remaining_updates>0?'updates_available':'updates_used',
    actions:work.remaining_updates>0?['read_work','add_update']:['read_work'],url:'/continue/'+work.grant_id,
    grant_id:work.grant_id,project_id:work.project_id,obligation:work.obligation,expires:work.expires,
    remaining_updates:work.remaining_updates,ref:{work_id:work.work_id,revision:work.revision,fingerprint:work.fingerprint},
  }));
  return {available:true,items,next:page.next};
}

async function requestsOverview(home:SharedHomeAccess,cursor:string,publicAudience:boolean):Promise<OverviewPage> {
  const page=await fileRequestSummaries(home,cursor,publicAudience);
  const items=page.items.map((request):AccountOverviewItem=>({
    role:'participant',title:request.brief,status:request.returned?'return_recorded':request.can_submit?'accepting_return':'return_closed',
    actions:request.returned?['read_request','read_return']:request.can_submit?['read_request','submit_return']:['read_request'],
    url:'/participate/'+request.grant_id,grant_id:request.grant_id,ref:request.request,
    next_action:request.next_action,expires:request.expires,
  }));
  return {available:true,items,next:page.next};
}

// Each page selects rows for this principal on this ingress. The account read
// issues no grant; every link reopens its ordinary role-specific entry.
export async function readAccountOverview(request:Request, environment:Environment, principal:Principal,
  section?:unknown, cursor?:unknown,projection:'heads'|'overview'='overview'):Promise<AccountOverview> {
  const selection=overviewSelection(section,cursor);
  const after=selection.cursor ?? '';
  const env={...environment,DB:boundedDatabase(environment.DB)};
  if(!projectEntryEnabled(env))fail('not_found',404);
  const publicAudience=principal.ingress==='public-recipient';
  const shared=sharedHomeEnabled(env);
  if(publicAudience && !shared)fail('not_found',404);
  if(request.headers.has('x-web-planning-project'))fail('scope_denied',403);
  const home=shared ? authorizeSharedHome(request,env,principal) : null;
  const beta=publicAudience && betaEnabled(env) && env.PARTICIPATION_MODE==='verified-recipient-v1' && await betaSchemaReady(env.DB);
  // A private account-only installation still authenticates the same project
  // entry when no shared-home feature is configured.
  const privateOwner=home ? null : await authorize(request,env,principal,undefined,true);
  const sections:AccountOverview['sections']={};
  const wants=(name:AccountOverviewSection)=>selection.section===undefined || selection.section===name;
  if(wants('owned')) {
    const mayList=privateOwner || home?.mayManageProjects ||
      (beta && home && (await betaEnrollment(env,env.DB,home.principalHash)).status==='enrolled');
    sections.owned=mayList ? await ownedOverview(privateOwner ?? await authorize(request,env,principal,undefined,true),after,projection) : unavailable();
  }
  if(wants('shared'))sections.shared=home ? await sharedOverview(home,after) : unavailable();
  if(wants('requests')) {
    const eligible=home && env.PARTICIPATION_MODE==='verified-recipient-v1' &&
      (publicAudience ? beta : !!await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='web_planning_participation_recipient'").first());
    sections.requests=eligible ? await requestsOverview(home,after,publicAudience) : unavailable();
  }
  return {schema:'augnes.account-overview.v1',sections};
}
