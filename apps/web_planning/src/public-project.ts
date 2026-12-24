import { connectionCatalogPath } from '../../../lib/assistant-connections.mjs';
import { applicationMode, requestOrigin, type Access, type Environment } from './access';
import { privateNote } from './conversations';
import { fail, Refusal } from './contract';
import { listingForRequest, projectLookup } from './project-directory';
import { publicHistory, type ListingMaterial } from './project-overview';
import { readPublicRequest, type PublicRequestView } from './public-requests';
import { httpsOrigin, publicOrigin } from './recipient-origins';
import { boundedDatabase } from './store';

export const projectDiscovery = {
  html_template:'/public-projects/{id}', json_template:'/public-projects/{id}.json',
  access:'public_read', id_source:'directory.projects[].id',
  follow:'Open project_json_url for the project history, resources and next actions. Check request_json_url for current terms before offering work.',
};

type Listing = NonNullable<Awaited<ReturnType<typeof listingForRequest>>>;
function contents({name,purpose,keywords,result_url,overview}:Omit<ListingMaterial,'publication_id'>,requestId:string|null,projectUrl='') {
  const history=publicHistory(overview);
  // Resolve positions only after sorting and filtering resources. A request
  // fragment follows the owner's choice even when another entry is inserted.
  const index=requestId ? history.findIndex(step=>step.request_focus) : -1;
  const step=history[index], id='review-'+requestId;
  const resources=overview?.resources??[];
  return {name,purpose,keywords,result_url,goal:overview?.goal??'',background:overview?.background??'',
    status:overview?.status??'',highlight:overview?.highlight??'',uncertainty:overview?.uncertainty??'',
    next_question:overview?.next_question??'',history:history.map(({request_focus,...entry})=>entry),resources,
    ...(step?{related_history:{id,position:index+1,title:step.title,url:projectUrl+'#'+id,resource_ids:step.resources}}:{})};
}

function selectedProject(listing:Listing,requestId:string|null) {
  const {id,project_url,project_json_url,listed_at,updated_at,revision}=listing;
  return {id,project_url,project_json_url,listed_at,updated_at,revision,...contents(listing,requestId,project_url)};
}

// The display position refers only to this sorted, public listing. A revision
// link must never resolve against a different listing or a replacement brief.
function reviewLinks(project:ReturnType<typeof selectedProject>,requestId:string) {
  const url=project.project_url+'/v/'+project.revision+'/review/'+requestId;
  return {url,json_url:url+'.json'};
}

type Intake = NonNullable<Extract<PublicRequestView,{available:true}>['intake']>;

export const applicantReturnSteps='Save the “My participation application” page. Reopen it with the same account and choose “Check my application”. After approval, choose “Open my recipient grant” when available, then “Send return” if enabled.';

// reply describes a pre-existing invitation. A first-time visitor needs to
// know what follows an offer even when there is no designated reply URL.
function returnRoutes(intake:Intake) {
  const {agent}=intake;
  return {
    ...(intake.sign_in!=='registered_agent' ? {applicant:{
      sign_in:intake.sign_in,offer_and_status_url:intake.url,
      after_approval:applicantReturnSteps+' The owner chooses the files. The request accepts one answer across all recipients.',
    }} : {}),
    ...(agent ? {agent:{
      offer_and_status_url:agent.url,private_file_access:false,
      ...(agent.research ? {after_permission:'Use the same registration to return a text review of public sources and check the owner’s decision.',
        research_url:agent.research.url,format:agent.research.format} : {offers_only:true}),
    }} : {}),
  };
}

function openRequest(view:PublicRequestView) {
  if(!view.available || !view.intake)return null;
  const {title,need,reason,evidence,expected_return,checking_use}=view.summary;
  const request_url='/public-requests/'+view.id;
  return {title,need,reason,evidence,expected_return,checking_use,request_url,request_json_url:request_url+'.json',
    intake:view.intake,return_routes:returnRoutes(view.intake),expires:view.expires,observed_at:view.observed_at,
    publication_fingerprint:view.source.publication_fingerprint};
}

const boundary='The owner selected the text, history and links. Augnes checks listing and intake availability. Findings and reuse terms are not independently verified. Reading grants no private access, submission or execution rights.';
function guide(recipient:boolean) {
  return recipient ? {html:'/connect',json:connectionCatalogPath} : null;
}

export async function readPublicProject(env:Environment,id:string,recipient:boolean) {
  // All directory checks and the optional brief share a single D1 allowance.
  const origin=recipient ? requestOrigin(env) : env.APP_ORIGIN;
  const settings={...env,DB:boundedDatabase(env.DB),...(!origin?{REQUEST_APPLICATION_MODE:undefined}:{})};
  const lookup=await projectLookup(settings,id);
  const {project,requestId,unavailable}=await lookup();
  let open_request:ReturnType<typeof openRequest>=null;
  if(requestId && origin) {
    try {
      open_request=openRequest(await readPublicRequest(settings,requestId,origin));
    } catch(error) {
      // A failed optional brief never authorizes disclosure of its selection.
      if(!(error instanceof Refusal) || ![404,409,503].includes(error.status))throw error;
    }
    const current=await lookup();
    if(current.project.revision!==project.revision || current.requestId!==requestId)fail('listing_changed',409);
  }
  const private_note=recipient?await privateNote(settings,id,project.revision).catch(()=>null):null;
  const selected=selectedProject(project,open_request?requestId:null);
  const assistant_connections=guide(recipient);
  const next_actions=[
    ...(selected.related_history ? [{action:'review_history_entry',url:selected.related_history.url}] : []),
    ...(selected.related_history && requestId ? [{action:'read_question_evidence',...reviewLinks(selected,requestId)}] : []),
    ...(selected.result_url ? [{action:'open_result',url:selected.result_url}] : []),
    ...selected.resources.filter(r=>r.url!==selected.result_url).map(r=>({action:'inspect_resource',resource:r.id,url:r.url})),
    ...(open_request ? [{action:'check_request_and_return_terms',url:open_request.request_json_url}] : []),
    ...(assistant_connections ? [{action:'check_assistant_routes',url:assistant_connections.json}] : []),
    {action:'browse_projects',url:'/public-projects.json'},
  ];
  return {schema:'augnes.public-project.v1',access:'public_read',...selected,observed_at:new Date().toISOString(),
    request_status:open_request?'open':unavailable || requestId?'unavailable':'none_listed',
    open_request,assistant_connections,next_actions,...(private_note?{private_note}:{}),boundary};
}

export function listingOrigin(access:Access) {
  return access.betaAuthor ? publicOrigin(access.env) : httpsOrigin(access.env.PUBLIC_RECIPIENT_ORIGIN) ?? access.env.APP_ORIGIN;
}

// Preview the same visitor content, without writing the draft, projecting
// a private ID, or promising that a request will still be open on publication.
export async function previewProject(access:Access,listing:ListingMaterial) {
  const env={...access.env,DB:access.DB};
  const recipient=!!access.betaAuthor;
  // A separately hosted reader has its own authentication and intake policy.
  // Never send the draft to it or promise admission on its behalf.
  const remote=!!listing.publication_id && listingOrigin(access)!==publicOrigin(env);
  const origin=recipient?requestOrigin(env):env.APP_ORIGIN;
  const open_request=!remote && listing.publication_id && origin && applicationMode(env)
    ? openRequest(await readPublicRequest(env,listing.publication_id,origin)) : null;
  return {...contents(listing,open_request?listing.publication_id:null),open_request,assistant_connections:guide(recipient),
    request_status:remote?'check_public_site':open_request?'open':'none_listed',boundary};
}

export type PublicProject = Awaited<ReturnType<typeof readPublicProject>>;
export type ProjectPreview = Awaited<ReturnType<typeof previewProject>>;

// This is a conditional read of a current association, never an archive.
// Reuse all project / request checks and only the sources still visible here.
export async function readQuestionEvidence(env:Environment,id:string,revision:string,requestId:string,recipient:boolean) {
  const project=await readPublicProject(env,id,recipient);
  const {open_request:request,related_history:link,project_url,project_json_url,name,observed_at,boundary}=project;
  if(!request || !link || request.request_url!=='/public-requests/'+requestId || String(project.revision)!==revision)
    fail('not_found',404);
  const {title,need,evidence,expected_return,checking_use,request_url,request_json_url,publication_fingerprint,expires}=request;
  const entry=project.history[link.position-1];
  return {schema:'augnes.question-evidence.v1',access:'public_read',...reviewLinks(project,requestId),observed_at,
    project:{name,project_url,project_json_url,revision:project.revision,related_history:link},
    request:{title,need,evidence,expected_return,checking_use,request_url,request_json_url,publication_fingerprint,expires},
    entry,resources:entry.resources.map(id=>project.resources.find(r=>r.id===id)!),boundary};
}
export type QuestionEvidence = Awaited<ReturnType<typeof readQuestionEvidence>>;

function briefProject(listing:Listing,intake:Intake,requestId:string) {
  const project=selectedProject(listing,requestId);
  const {project_url,project_json_url,name,purpose,result_url,revision,goal,resources,related_history}=project;
  return {name,purpose,goal,project_url,project_json_url,revision,result_url,resources,
    ...(related_history?{related_history,review:{...reviewLinks(project,requestId),entry:project.history[related_history.position-1]}}:{}),
    return_routes:returnRoutes(intake),
    boundary:'Current owner-selected project links. These can change independently of the published request.'};
}
export type PresentedRequest = PublicRequestView & {project?:ReturnType<typeof briefProject>};

// Attach only a current, publicly discoverable association. This adapter is
// intentionally outside the frozen publication, offer validation and grants.
export async function presentRequest(env:Environment,view:PublicRequestView,listedOnly=false):Promise<PresentedRequest> {
  if(view.available && view.intake) {
    try {
      const listing=await listingForRequest(env,view.id);
      if(listing)return {...view,project:briefProject(listing,view.intake,view.id)};
    } catch(error) {
      // A separately published, directly accessible request is independent
      // of directory availability. A paired mirror must prove the link.
      if(listedOnly)throw error;
    }
  }
  if(listedOnly)fail('not_found',404);
  return view;
}
