/// <reference path="./assets.d.ts" />
import { CONTRIBUTION_EXPORT } from './contribution-contract';
import { retainContribution, contributionWorks, returnContribution } from './contributions';
import { HANDOFF_EXPORT } from './handoff-evidence';
import { CONTINUATION_EXPORT } from './continuation-contract';
import { activeContinuation, continuationContext, continuationView, createContinuation, listContinuations, revokeContinuation, resolveContinuation, saveFollowUpQuestion, writeContinuation } from './continuation';
import { continuationPage } from './continuation-page';
import continuationClient from './continuation-client.js.txt?raw';
import recordWorkspace from './record-workspace.js.txt?raw';
import chronicleDeclarations from './chronicle-declarations.cjs?raw' with {type:'text'};
import chronicleEvents from './chronicle-events.mjs?raw' with {type:'text'};
import { createPublicRequest, listPublicRequests, ownedPublication, readPublicRequest, resolvePublicRequest, revokePublicRequest, sharedTextAdvice } from './public-requests';
import { applicationPage, publicationPage, publicRequestResponse } from './public-request-page';
import publicationClient from './publication-client.js.txt?raw';
import applicantClient from './application-client.js.txt?raw';
import applicationOwnerClient from './application-owner.js.txt?raw';
import researchOwnerClient from './research-owner.js.txt?raw';
import { researchThread } from './agent-research';
import { researchAvailability } from './agent-offer-policy';
import { applicationStatus, configureIntake, decideApplication, emailApplicationHistory, expressAgentInterest, listApplications, resolveApplicationDecision, submitApplication } from './request-applications';
import { PARTICIPATION_EXPORT } from "./participation-contract";
import { activeGrant, knownRecipient, createGrant, listGrants, participantContext, participantFeedbackView, participantFile, participantView, participantWrite, readParticipantReturnStatus, revokeGrant } from "./participation";
import { participantPage, participantRecoveryPage } from "./participation-page";
import participantRecoveryClient from "./participation-recovery.js.txt?raw";
import participantJournal from "./participation-journal.js.txt?raw";
import participantClient from "./participation-client.js.txt?raw";
import participantTools from "./participation-tools.js.txt?raw";
import { archiveFilter, changeArchive, selectContinuingPlan, workState } from './beta-lifecycle';
import betaUsageClient from './beta-usage.js.txt?raw';
import projectsClient from './projects-client.js.txt?raw';
import { projectEntryPage } from './project-entry';
import { rememberWorkspaceVisit, workspaceVisitCookie, type WorkspaceEntry } from './workspace-home';
import { receivedWork, sharedHomePage, sharedSection } from './shared-work';
import { betaEnabled, betaEnrollment, betaQuotaRefusal, betaSchemaReady, enrollBetaAuthor } from './beta-enrollment';
import { betaFileRoute, betaProjectRoute, betaPublicationRoute, betaStartSection } from './beta-entry';
import { fileRequestSection, receivedFileRequests } from './beta-invitations';
import { createProject, listProjects } from './projects';
import { readAccountOverview } from './account-overview';
import { accountOverviewPage } from './account-overview-page';
import { accountOverviewQuery } from './account-overview-query';
import { applyNewsWatch, readNewsWatchDesk } from './news-watch';
import { droughtComparisonPath, readDroughtComparison } from './news-watch-drought';
import { previewPayrollEvidence, recheckSavedReview, type CheckShares } from './news-watch-recheck';
import { newsWatchSentenceReviewPath, newsWatchReviewCatalog, reviewNewsWatchEditions, NewsWatchReviewInputError } from './news-watch-sentence-review';
import { readWorkResume } from './work-resume';
import { followUpOccurrences, followUpView } from './follow-up-questions';
import newsWatchClient from './news-watch-client.js.txt?raw';
import newsSentenceReviewClient from './news-watch-sentence-review-client.js.txt?raw';
import { directoryEnabled, ownerListing, ownerListingDetails, previewListing, projectLinks, saveListing } from './project-directory';
import { browseDirectoryLink, directoryResponse } from './project-directory-http';
import { agenticReviewResponse } from './agentic-review-http';
import { inspectHostReview } from './host-review-http';
import { recordingStudy } from './recording-review.mjs';
import recordingScript from './recording-review-client.js.txt?raw';
import { modelConnectionResponse } from './model-connection-http';
import { listingPage } from './project-listing-editor';
import { listingOrigin, presentRequest, previewProject } from './public-project';
import { projectPreview } from './public-project-page';
import { listingSubmission, listingErrorMessage } from './project-listing-form';
import { applyReturn, inspectReturn } from "./return-continuation";
import { inspectUse, previewReassessment, saveReassessment } from "./return-reassessment-ops";
import { observeReleaseWaits, prepareReleaseWait, releaseWaitCount, selectedReleaseWaits } from "./release-waits";
import { manageReturnPublication } from "./return-publication";
import { inspectReturnTiming } from "./return-timing";
import { REASSESSMENT_EXPORT } from "./return-reassessment";
import { USE_EXPORT } from "./return-use";
import { readExchangePage } from "./exchange-reading";
import { inspectWorkMatch, searchQuery, searchWork } from "./work-search";
import { LARGE_EXPORT, exchangeList, fileReturnStatus } from "./exchange";
import { writeExchange } from "./exchange-write";
import { notebookFrom } from "./scene-contract";
import { directionComparison, requireDirectionOrigin, validateDirectionReferences } from "./directions";
import { hasSceneFile } from "./file-relations";
import { DIRECTION_EXPORT, directionExport, validateDirectionExport } from "./direction-recovery";
import { prepareSceneContext, prepareSceneDraft, previewSceneReview, saveSceneReview } from "./scenes";
import { type FileBody, FILE_EXPORT_REQUEST_BYTES, LARGE_EXPORT_REQUEST_BYTES, LARGE_PAIR_REQUEST_BYTES, EXCHANGE_REQUEST_BYTES, historyFiles, selectedFiles, validateFileExport } from "./files";
import { loungeSigned } from './lounge-http';
import { newsWatchInboxResponse } from './news-watch-http';
import { conversationResponse } from './conversation-http';
import { conversationsEnabled, operatorInboxEnabled, login, authorize, authorizeApplicant, authorizeSharedHome, mcpConnectionsEnabled, csrfCookie, csrfToken, emailApplicantMode, enrollmentForm, listingProjectId, listingSelection, participantToolSession, readTicket, requireCsrf, requireScope, ticket, projectEntryEnabled, selectedProject, sharedHomeEnabled, signoutPath, type Access, type Environment, type Principal } from "./access";
import { binding, canonical, exact, exportWork, fail, hash, makeRevision, normalizePayload, reference, Refusal, REQUEST_BYTES, requestFingerprint, sameBinding, UUID, validateExport, validateRetainedIncorporations, type Revision } from "./contract";
import { inspectDraftCapacity } from "./capacity";
import { readJsonBody as body, requestText } from "./request-json";
import { append, boundedDatabase, completeExport, downloadFile, erased, eraseWork, headBinding, headsCurrent, listWork, readEnvelopes, readNoteHistory, readWork, readWorkHistory, reconstruct, reconstructWorks, requestRevision } from "./store";
import { page, renderContext, renderComparison, renderPreview, style } from "./page";
import { compare, editedPayload, previewOperation, referenceAvailability, saveOperation, selectionHistories } from "./relations";
import exchangeClient from "./exchange-client.js.txt?raw";
import returnViews from "./return-views.mjs?raw" with { type: "text" };
import exchangeRecovery from "../../augnes_apps/scripts/exchange-recovery.cjs?raw" with { type: "text" };
import returnTimingClient from "./return-timing-client.js.txt?raw";
import pngRules from "../../augnes_apps/scripts/exchange-image.cjs?raw" with { type: "text" };
import originalImageClient from "./original-image.js.txt?raw";
import reassessmentClient from "./reassessment-client.js.txt?raw";
import releaseWaitClient from "./release-wait-client.js.txt?raw";
import exchangeTextModule from "../../augnes_apps/scripts/exchange-text.mjs?raw" with { type: "text" };
import planningNotes from "../../augnes_apps/scripts/planning-notes.mjs?raw" with { type: "text" };
import evidenceReviewContract from "./evidence-review-contract.mjs?raw" with { type: "text" };
import palmerReviewBasis from "./palmer-review-basis.mjs?raw" with { type: "text" };
import client from "./client.js.txt?raw";
import fileNames from "./file-name-proposals.cjs?raw" with {type:'text'};
import ownerFiles from "./owner-files.js.txt?raw";
import historyTools from "./history-client.js.txt?raw";
import { chronicleRead } from "./chronicle-reader";
import chronicleSession from "./chronicle-session.js.txt?raw";
import chronicleModel from "./chronicle-model.js.txt?raw";
import chronicleOutlook from "./chronicle-outlook.js.txt?raw";
import chronicleOutlookUI from "./chronicle-outlook-ui.js.txt?raw";
import chronicleTermEditor from "./chronicle-term-editor.js.txt?raw";
import chronicleQuestionEditor from "./chronicle-question-editor.js.txt?raw";
import chronicleDecisions from "./chronicle-decisions.js.txt?raw";
import chronicleImpacts from "./chronicle-impact.js.txt?raw";
import chronicleTerms from "./chronicle-terms.js.txt?raw";
import chronicleContinuity from "./chronicle-continuity.js.txt?raw";
import chronicleRegister from "./chronicle-register.js.txt?raw";
import chronicleReviewPanel from "./chronicle-review-panel.js.txt?raw";
import chronicleEvidence from "./chronicle-evidence.js.txt?raw";
import chronicleProjects from "./chronicle-projects.js.txt?raw";
import chronicleCalendar from "./chronicle-calendar.js.txt?raw";
import chronicleBrief from "./chronicle-brief.js.txt?raw";
import chronicleCapability from "./chronicle-capability.js.txt?raw";
import workChronicle from "./work-chronicle.js.txt?raw";
import searchClient from "./search-client.js.txt?raw";
import { readableExport } from "./readable-export";
import { faviconResponse, workspaceAssetResponse } from './workspace-assets';
const recordWorkspaceClient = chronicleDeclarations + "\n" + recordWorkspace;
const historyClient = historyTools + "\n" + chronicleSession;
const chronicleTools = [chronicleEvents,chronicleModel,chronicleOutlook,chronicleOutlookUI,chronicleTermEditor,chronicleQuestionEditor,chronicleDecisions,chronicleTerms,chronicleContinuity,chronicleImpacts,chronicleRegister,chronicleReviewPanel,chronicleEvidence,chronicleProjects,chronicleCalendar,chronicleBrief,chronicleCapability,workChronicle,
  "export {chronicleModel,chronicleTracks,renderChronicle};"].join("\n");
const publicationsScript=betaUsageClient+'\n'+publicationClient+'\n'+applicationOwnerClient+'\n'+researchOwnerClient;
const recordingClient = 'const recordingStudy='+JSON.stringify(recordingStudy)+';\n'+recordingScript;
const originalImageScript = pngRules + '\n' + originalImageClient;
const privateContinuationScript = betaUsageClient + '\n' + continuationClient + '\n' + recordWorkspaceClient + '\n' + originalImageScript;
const headers={"Cache-Control":"no-store, private","Vary":"Cookie, oai-authenticated-user-email","X-Web-Planning-Response":"1","X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","X-Robots-Tag":"noindex, nofollow",
  "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
async function ownerResume(access:Access,chain:Revision[]) {
  const state=await workState(access,chain[0].work_id);
  const archived=state?.project_archived || state?.archived;
  return {...state,resume:await readWorkResume(access,chain,undefined,archived)};
}

function json(value:unknown,status=200) { return new Response(JSON.stringify(value),{status,headers:{...headers,"Content-Type":"application/json"}}); }
function html(value:string,extra:Record<string,string>={}) { return new Response(value,{headers:{...headers,"Content-Type":"text/html; charset=utf-8",...extra}}); }
function workspaceNavigation(env:Environment,principal:Principal):WorkspaceEntry {
  const directory=directoryEnabled(env);
  return {directory,explore:directory || principal.ingress==='public-recipient',accountOverview:projectEntryEnabled(env),
    conversations:conversationsEnabled(env) && principal.ingress==='public-recipient' && emailApplicantMode(env),
    operator:operatorInboxEnabled(env) && principal.ingress==='cloudflare-access' && login(principal.login)===login(env.OWNER_EMAIL)};
}
function workspacePublicWork(entry:WorkspaceEntry):string {
  if(entry.directory)return browseDirectoryLink;
  return entry.explore?'<p><a href="/explore">Explore public evidence</a></p>':'';
}
function workspaceInbox(shared:Awaited<ReturnType<typeof receivedWork>>,files?:Awaited<ReturnType<typeof receivedFileRequests>>):string {
  return (files?.items.length?fileRequestSection(files):'')+(shared.items.length?sharedSection(shared,false):'');
}
async function authorWorkspace(request:Request,author:Access,entry:WorkspaceEntry,visit:string|undefined,received='',other='') {
  // A beta author has already explicitly enrolled. Other first-time authors
  // only need their project list here, never a private plan or its history.
  const welcome=!!visit && new URL(request.url).pathname==='/' && !received && !author.betaAuthor &&
    !(await listProjects(author)).projects.length;
  const csrf=csrfToken(author,request);
  return rememberWorkspaceVisit(html(projectEntryPage(csrf,author,{...entry,welcome},received,other),
    {'Set-Cookie':csrfCookie(author,csrf)}),visit);
}
async function returnStatusKey(access:Access, request:Request):Promise<string> {
  requireCsrf(access,request);
  const input=await body(request,1_024);
  exact(input,'workspace_id,project_id,request_key');
  requireScope(access,input);
  if(typeof input.request_key!=='string' || !UUID.test(input.request_key))fail('invalid_request_key');
  return input.request_key;
}
export { body as readJsonBody };

async function manageListing(request:Request, access:Access, asPage:boolean):Promise<Response> {
  const url=new URL(request.url), selected=listingSelection(url.pathname);
  if(url.search) fail('invalid_directory_query');
  if(selected && request.method!=='GET') fail('method_not_allowed',405);
  if(request.method!=='GET' && request.method!=='POST') fail('method_not_allowed',405);
  if(!asPage) {
    if(!request.headers.has('x-web-planning-project')) fail('scope_denied',403);
    if(request.method==='GET') return json(await ownerListing(access));
    requireCsrf(access,request);
    return json(await saveListing(access,await body(request,32_768)));
  }
  const csrf=csrfToken(access,request);
  const formHeaders={...headers,'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin','Set-Cookie':csrfCookie(access,csrf)};
  if(request.method==='GET') {
    const {state,id}=await ownerListingDetails(access);
    const publicUrl=id ? listingOrigin(access)+projectLinks(id).project_url : undefined;
    if(selected)await ownedPublication(access,selected.work,selected.publication);
    return new Response(listingPage(access,csrf,state,undefined,selected?.publication,(await workState(access,''))?.project_archived,{publicUrl}),{headers:formHeaders});
  }
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')
    fail('invalid_form',415);
  // Accommodate percent-encoded UTF-8 plus repeatable form controls. The
  // normalized public selection has its own byte limit shared with JSON.
  const form=new URLSearchParams(await requestText(request,131_072));
  requireCsrf(access,request,form.get('csrf'));
  const input=listingSubmission(form,access.env);
  try {
    if(form.get('action')==='preview') {
      const {state,listing}=await previewListing(access,input);
      const archived=(await workState(access,''))?.project_archived;
      const preview=projectPreview(await previewProject(access,listing));
      return new Response(listingPage(access,csrf,state,undefined,undefined,archived,{draft:listing,preview}),{headers:formHeaders});
    }
    await saveListing(access,input);
  } catch(e) {
    const archived=betaQuotaRefusal(e)==='beta_project_archived';
    if(archived) {
      const current=await ownerListing(access);
      const feedback={kind:'conflict' as const,message:'This project was archived before publication. Copy your unsaved entry below before leaving this page.',
        draft:input.listing??undefined};
      return new Response(listingPage(access,csrf,current,feedback,undefined,true),{status:409,headers:formHeaders});
    }
    if(!(e instanceof Refusal) || ![400,409,422].includes(e.status)) throw e;
    const current=await ownerListing(access);
    const conflict=e.status===409 || current.revision!==input.revision;
    const feedback={kind:conflict?'conflict' as const:'validation' as const,message:listingErrorMessage(conflict?'listing_changed':e.code),field:sharedTextAdvice(e).field,
      draft:input.listing??undefined};
    return new Response(listingPage(access,csrf,current,feedback,undefined,(await workState(access,''))?.project_archived),{status:conflict?409:e.status,headers:formHeaders});
  }
  return new Response(null,{status:303,headers:{...headers,Location:'/project-listing/'+access.project_id}});
}
function savedPlanning(r:Revision){
  return {definition:r.definition,sources:r.sources,relations:r.relations,...(r.files!==undefined?{files:r.files}:{})};
}
function sealedPlanning(r:Revision){return {...savedPlanning(r),...(r.return_use?{return_use:r.return_use}:{})};}
// Expiry prevents a future write. It cannot prove an earlier attempt failed.
function resolvedSave(ticket:{expires:number},saved:Revision|undefined,head?:Revision){
  return saved?{outcome:"saved",saved,head:headBinding(head)}:
    {outcome:"unknown",saved:null,head:headBinding(head),ticket_expired:ticket.expires<Date.now()};
}
function draftFingerprint(input:Record<string,unknown>){
  const {ticket,expected,workspace_id,project_id,...draft}=input;
  return hash(canonical(draft));
}
// A ticket issued by an earlier Worker might have sealed the wrong matching
// occurrence. Disclose that conflict from B alone; never rewrite the receipt.
function checkReplayedOccurrences(saved: Revision,edits: any[]) {
  for(const edit of edits)if(edit?.mode==="reuse" && edit.historical &&
    !saved.relations?.materials.some(m=>m.source_ref===edit.historical.source_ref && canonical(m.from)===canonical(edit.historical)))
    fail("historical_selection_conflict",409);
}
export async function handle(request:Request,env:Environment,principal:Principal,checkShares?:CheckShares):Promise<Response> {
  try {
    const url=new URL(request.url), path=url.pathname;
    const asset=workspaceAssetResponse(request,url,env.APP_ORIGIN);
    if(asset)return asset;
    if(principal.ingress!=='public-recipient') {
      const modelSettings=modelConnectionResponse(request,url,env,directoryEnabled(env));
      if(modelSettings)return modelSettings;
      if(directoryEnabled(env)) {
        const agentic=await agenticReviewResponse(request,url,env);
        if(agentic)return agentic;
      }
      const publicRead=await directoryResponse(request,env,url);
      if(publicRead) return publicRead;
    }
    const inbox=await newsWatchInboxResponse(request,env,principal,url,headers);
    if(inbox)return inbox;
    const talk=await loungeSigned(request,env,principal,url);
    if(talk)return talk;
    const correspondence=await conversationResponse(request,env,principal,url,headers);
    if(correspondence)return correspondence;
    if(path==='/account/overview' || path==='/api/account/overview') {
      if(request.method!=='GET')fail('method_not_allowed',405);
      const emailHistory=path==='/account/overview' && principal.ingress==='public-recipient' && emailApplicantMode(env);
      const {section,cursor,applicationsAfter}=accountOverviewQuery(url.searchParams,emailHistory);
      const account={...env,DB:boundedDatabase(env.DB)};
      const overview=await readAccountOverview(request,account,principal,section,cursor);
      if(path==='/api/account/overview')return json(overview);
      const applications=emailHistory && !section && overview.sections.requests?.available
        ? await emailApplicationHistory(authorizeSharedHome(request,account,principal),principal.login,applicationsAfter).catch(()=>null)
        : undefined;
      return html(accountOverviewPage(overview,signoutPath(principal),workspaceNavigation(env,principal),url.searchParams,
        principal.ingress==='public-recipient' && mcpConnectionsEnabled(env),applications));
    }
    const listingPageId=listingProjectId(path);
    const listingRoute=listingPageId!==null || path==='/api/project-listing';
    if(listingRoute && !directoryEnabled(env)) fail('not_found',404);
    const successor=path.match(/^\/(continue|api\/continuation)\/([a-f0-9-]{36})(.*)$/);
    const participant=path.match(/^\/(participate|api\/participation)\/([a-f0-9-]{36})(.*)$/);
    const applicant=path.match(/^\/(apply|api\/applications)\/([a-f0-9-]{36})(\/[a-z.]+)?$/);
    const emailApplication=applicant && UUID.test(applicant[2]) && emailApplicantMode(env);
    const publicHome=path==='/'&&!url.search&&!request.headers.has('x-web-planning-project') || path==='/projects';
    const receivedPage=path==='/shared-work' || path==='/api/shared-work';
    const sharedEntry=sharedHomeEnabled(env) && (publicHome||receivedPage||path==='/continuation.js'||path==='/style.css');
    const betaPath=publicHome || listingRoute || betaPublicationRoute(path,env) || path==='/beta/enroll' || path==='/file-requests' || (participant && betaFileRoute(participant)) || emailApplication || betaProjectRoute(path);
    const beta=principal.ingress==='public-recipient' && betaPath && sharedHomeEnabled(env) && betaEnabled(env)
      && env.PARTICIPATION_MODE==='verified-recipient-v1' && await betaSchemaReady(env.DB);
    const canIssueBetaLinks=env.PUBLIC_RECIPIENT_ORIGIN===env.APP_ORIGIN;
    if(principal.ingress==='public-recipient' && !(sharedEntry || sharedHomeEnabled(env)&&successor&&UUID.test(successor[2])
      || beta))fail('not_found',404);
    if(beta && path==='/beta/enroll'){
      if(request.method!=='POST')fail('method_not_allowed',405);
      if(url.search)fail('scope_denied',403);
      const home=authorizeSharedHome(request,env,principal);
      if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')fail('invalid_form',415);
      const form=new URLSearchParams(await requestText(request,4096));
      if(form.size!==1 || !form.has('csrf'))fail('invalid_form');
      requireCsrf(enrollmentForm(home),request,form.get('csrf'));
      const state=canIssueBetaLinks?await enrollBetaAuthor(env,home.DB,home.principalHash):await betaEnrollment(env,home.DB,home.principalHash);
      if(state.status==='enrolled')return new Response(null,{status:303,headers:{...headers,Location:'/projects'}});
      const [files,shared]=await Promise.all([receivedFileRequests(home),receivedWork(home,'')]);
      const entry=workspaceNavigation(env,principal),received=workspaceInbox(shared,files);
      const section=received+betaStartSection(canIssueBetaLinks?state.status:'paused')+workspacePublicWork(entry)+(received?'':sharedSection(shared,false));
      return new Response(sharedHomePage(section,home.signout,entry),{status:409,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
    }
    // Only the deliberately published projection is anonymous. Every private
    // operation still resolves the existing enforcing principal/project owner.
    const published=path.match(/^\/public-requests\/([a-f0-9-]{36})(\.json)?$/);
    if(published&&UUID.test(published[1])){
      try {
        if(request.method!=='GET')fail('method_not_allowed',405);
        if(url.search||url.origin!==env.APP_ORIGIN)fail('scope_denied',403);
        const bounded={...env,DB:boundedDatabase(env.DB)};
        const view=await readPublicRequest(bounded,published[1]);
        return publicRequestResponse(await presentRequest(bounded,view),!!published[2],200,env);
      } catch(e) {
        return publicRequestResponse({error:e instanceof Refusal?e.code:'storage_unavailable'},true,e instanceof Refusal?e.status:503);
      }
    }
    if(applicant&&UUID.test(applicant[2])){
      const access=authorizeApplicant(request,env,principal,applicant[2]),suffix=applicant[3]??'';
      if(applicant[1]==='apply' && !suffix && request.method==='GET'){
        await applicationStatus(access);
        const csrf=csrfToken(access,request);
        return html(applicationPage(access.publicationId,csrf,access.signout,access.principalHash,!!emailApplication),{'Set-Cookie':csrfCookie(access,csrf)});
      }
      if(applicant[1]==='api/applications'){
        if(request.method==='GET' && !suffix)return json(await applicationStatus(access));
        if(request.method==='GET' && suffix==='/client.js')return new Response(applicantClient,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
        if(request.method==='GET' && suffix==='/style.css')return new Response(style,{headers:{...headers,'Content-Type':'text/css; charset=utf-8'}});
        if(request.method==='POST' && suffix==='/apply'){
          requireCsrf(access,request);
          return json(await submitApplication(access,await body(request,8_192)));
        }
      }
      fail('not_found',404);
    }
    if(successor&&UUID.test(successor[2])){
      const access=await authorize(request,env,principal,undefined,false,successor[2]),suffix=successor[3];
      const context=await continuationContext(access);let result:Response;
      if(url.search)fail('scope_denied',403);
      if(successor[1]==='continue'&&!suffix&&request.method==='GET'){
        const csrf=csrfToken(access,request);result=html(continuationPage(access,csrf,successor[2],context.g.max_updates===0?'read-only':'continue',workspaceNavigation(env,principal)),{'Set-Cookie':csrfCookie(access,csrf)});
      }else if(successor[1]!=='api/continuation')fail('scope_denied',403);
      else if(request.method==='GET'&&!suffix&&request.headers.get('x-chronicle-history')==='1'){
        const {g,chain}=context;
        result=json({project_id:access.project_id,grant_id:g.grant_id,work_id:g.work_id,
          history:chain,...followUpOccurrences(chain)});
      }
      else if(request.method==='GET'&&!suffix){
        const view=continuationView(access,context);
        result=json({...view,resume:await readWorkResume(access,context.chain,view)});
      }
      else if(request.method==='GET'&&suffix==='/setup')result=new Response(JSON.stringify({format:'augnes_web_continuation.v1',origin:env.APP_ORIGIN,
        workspace_id:access.workspace_id,project_id:access.project_id,work_id:context.g.work_id,grant_id:successor[2]}),
        {headers:{...headers,'Content-Type':'application/json','Content-Disposition':'attachment; filename=continuation-setup.json'}});
      else if(request.method==='POST'&&['/save','/resolve'].includes(suffix)){
        requireCsrf(access,request);const input=await body(request,16_000);requireScope(access,input);
        result=json(await writeContinuation(access,context,input,suffix==='/resolve'));
      }else{
        const file=suffix.match(/^\/(files|exchange-files)\/([1-9][0-9]{0,15})\/([a-f0-9]{64})\/([0-7])$/);
        if(!file||request.method!=='GET')fail('scope_denied',403);
        const r=context.chain[Number(file[2])-1];if(!r||r.fingerprint!=='sha256:'+file[3])fail('file_revision_unavailable',409);
        const {file:meta,bytes}=await downloadFile(access,r,Number(file[4]),file[1]==='exchange-files');
        result=new Response(bytes,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="artifact.bin"; filename*=UTF-8''${encodeURIComponent(meta.name).replace(/['()*]/g,x=>'%'+x.charCodeAt(0).toString(16))}`,'X-Content-SHA256':meta.digest,'Content-Length':String(meta.bytes)}});
      }
      await activeContinuation(access);return result;
    }
    if(participant && UUID.test(participant[2])){
      const access=await authorize(request,env,principal,participant[2]),id=participant[2],suffix=participant[3];
      if(request.headers.has('x-augnes-participant-session')){
        const confirm=request.method==='HEAD' && suffix==='' && !url.search;
        const read=confirm || request.method==='GET' && ['', '/feedback'].includes(suffix)
          || request.method==='POST' && (suffix==='/return-status' || /^\/files\/[1-9][0-9]{0,15}\/[a-f0-9]{64}\/[0-7]\/text$/.test(suffix));
        if(participant[1]!=='api/participation' || !read || request.headers.get('x-augnes-participant-session')!==participantToolSession(env,principal,id))
          fail('participant_session_changed',403);
        if(confirm){
          const {g}=await activeGrant(access,id);
          if(await erased(access,g.work_id))fail('participation_unavailable',403);
          return new Response(null,{status:204,headers});
        }
      }
      // Ended/erased grants can recover only a draft already in this browser.
      // Reauthentication still binds the exact original recipient; no server
      // request, file, feedback or acknowledgement is exposed through this shell.
      if(participant[1]==='api/participation'&&suffix==='/recovery.js'&&!url.search&&request.method==='GET'){
        await knownRecipient(access,id);
        return new Response(participantJournal+"\n"+participantRecoveryClient,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      }
      const lookupKey=participant[1]==='api/participation' && suffix==='/return-status' && !url.search && request.method==='POST'
        ? await returnStatusKey(access,request) : null;
      if(lookupKey)return json(await readParticipantReturnStatus(access,id,lookupKey));
      let c;
      try{c=await participantContext(access,id);}catch(e){
        if(e instanceof Refusal&&['participation_unavailable','work_erased','exchange_request_unavailable'].includes(e.code)&&
          participant[1]==='participate'&&!suffix&&!url.search&&request.method==='GET'){
          await knownRecipient(access,id);
          return new Response(participantRecoveryPage(id),{status:403,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
        }
        throw e;
      }
      let result:Response;
      if(participant[1]==='participate' && !suffix && !url.search && request.method==='GET'){
        const csrf=csrfToken(access,request);
        result=html(participantPage(csrf,id,access,participantToolSession(env,principal,id)),{'Set-Cookie':csrfCookie(access,csrf)});
      }else if(participant[1]!=='api/participation')fail('scope_denied',403);
      else if(request.method==='GET' && !url.search && suffix==='/client.js')result=new Response(participantJournal+"\n"+participantTools+"\n"+exchangeRecovery+"\n"+participantClient+"\n"+originalImageScript,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      else if(request.method==='GET' && !url.search && suffix==='/exchange-text.mjs')result=new Response(exchangeTextModule,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      else if(request.method==='GET' && !url.search && suffix==='/style.css')result=new Response(style,{headers:{...headers,'Content-Type':'text/css; charset=utf-8'}});
      else if(request.method==='GET' && !url.search && suffix==='')result=json(participantView(access,c));
      else if(request.method==='GET' && suffix==='/projects'){
        if([...url.searchParams.keys()].some(k=>k!=='cursor')||url.searchParams.getAll('cursor').length>1)fail('scope_denied',403);
        result=json(await listProjects(await authorize(request,env,principal,undefined,true),url.searchParams.get('cursor')??''));
      }else if(request.method==='POST' && ['/retain','/retain-resolve','/project-works','/project-return','/project-return-resolve'].includes(suffix)){
        if(url.search)fail('scope_denied',403);
        requireCsrf(access,request);const input=await body(request);requireScope(access,input);
        if(!UUID.test(String(input.destination_project_id)))fail('scope_denied',403);
        const ownHeaders=new Headers(request.headers);ownHeaders.set('x-web-planning-project',String(input.destination_project_id));
        const own=await authorize(new Request(request.url,{method:request.method,headers:ownHeaders}),env,principal);
        if(suffix==='/project-works'){
          exact(input,'workspace_id,project_id,destination_project_id,cursor');
          result=json(await contributionWorks(access,own,c,String(input.cursor??'')));
        }else result=json(await (suffix.startsWith('/retain')?retainContribution: returnContribution)(access,own,c,input,suffix.endsWith('resolve')));
      }else if(request.method==='GET' && suffix==='/feedback'){
        if([...url.searchParams.keys()].some(k=>k!=='cursor')||url.searchParams.getAll('cursor').length>1)fail('scope_denied',403);
        result=json(await participantFeedbackView(access,c,url.searchParams.get('cursor')));
      }else if(request.method==='GET' && !url.search && suffix==='/setup'){
        result=new Response(JSON.stringify({format:'augnes_web_participation.v1',origin:env.APP_ORIGIN,workspace_id:access.workspace_id,project_id:access.project_id,work_id:c.g.work_id,grant_id:id,request:c.d.request}),
          {headers:{...headers,'Content-Type':'application/json','Content-Disposition':'attachment; filename=participant-setup.json'}});
      }else{
        if(url.search)fail('scope_denied',403);
        const file=suffix.match(/^\/files\/([1-9][0-9]{0,15})\/([a-f0-9]{64})\/([0-7])(\/text)?$/);
        if(file){
          const r=participantFile(c,Number(file[1]),'sha256:'+file[2],Number(file[3]));
          if(request.method==='GET'&&!file[4]){
            const {file:meta,bytes}=await downloadFile(access,r,Number(file[3]),true);
            result=new Response(bytes,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="artifact.bin"; filename*=UTF-8''${encodeURIComponent(meta.name).replace(/['()*]/g,x=>'%'+x.charCodeAt(0).toString(16))}`,'X-Content-SHA256':meta.digest,'Content-Length':String(meta.bytes)}});
          }else if(request.method==='POST'&&file[4]){
            requireCsrf(access,request);const input=await body(request);requireScope(access,input);
            result=json(await readExchangePage(access,r,Number(file[3]),input));
          }else fail('scope_denied',403);
        }else if(request.method==='POST' && ['/save','/resolve'].includes(suffix)){
          requireCsrf(access,request);const input=await body(request,EXCHANGE_REQUEST_BYTES);requireScope(access,input);
          const resolve=suffix==='/resolve' && (request.headers.get('x-web-planning-return-recovery')==='1'?'check_capacity':true);
          result=json(await participantWrite(access,c,input,resolve));
        }else fail('scope_denied',403);
      }
      await activeGrant(access,id); // Readback/authorization loss never becomes an empty result.
      return result;
    }
    if(sharedEntry || beta && path==='/file-requests'){
      const home=authorizeSharedHome(request,env,principal);
      if(request.method!=='GET')fail('method_not_allowed',405);
      if(url.search && ((!receivedPage && path!=='/file-requests') || url.searchParams.size!==1 || !url.searchParams.has('cursor')))fail('invalid_cursor');
      if(path==='/continuation.js')return new Response(privateContinuationScript,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      if(path==='/style.css')return new Response(style,{headers:{...headers,'Content-Type':'text/css; charset=utf-8'}});
      const cursor=url.searchParams.get('cursor')??'';
      const entry=workspaceNavigation(env,principal);
      if(path==='/file-requests')return html(sharedHomePage(fileRequestSection(await receivedFileRequests(home,cursor)),home.signout,entry));
      const shared=await receivedWork(home,cursor);
      if(path==='/api/shared-work')return json(shared);
      if(!publicHome)return html(sharedHomePage(sharedSection(shared,!!cursor),home.signout,entry));
      const visit=workspaceVisitCookie(request,env,home.principalHash);
      const files=beta?await receivedFileRequests(home):undefined;
      const received=workspaceInbox(shared,files);
      const explore=workspacePublicWork(entry),empty=received?'':sharedSection(shared,false);
      entry.welcome=!!visit && path==='/' && !received && !!entry.explore;
      if(beta){
        const state=await betaEnrollment(env,home.DB,home.principalHash);
        if(state.status!=='enrolled'){
          const form=enrollmentForm(home);
          const status=canIssueBetaLinks?state.status:'paused';
          const csrf=status==='available'?csrfToken(form,request):undefined;
          const section=received+explore+betaStartSection(status,csrf)+empty;
          return rememberWorkspaceVisit(html(sharedHomePage(section,home.signout,entry),
            csrf?{'Set-Cookie':csrfCookie(form,csrf),'Referrer-Policy':'same-origin'}:{}),visit);
        }
      }else if(!home.mayManageProjects)return rememberWorkspaceVisit(html(sharedHomePage(received+explore+empty,home.signout,entry)),visit);
      const author=await authorize(request,env,principal,undefined,true);
      return await authorWorkspace(request,author,entry,visit,received,explore+empty);
    }
    if(path==='/work-chronicle.mjs'&&request.method==='GET'&&!url.search){
      await authorize(request,env,principal,undefined,projectEntryEnabled(env));
      return new Response(chronicleTools,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
    }
    const projectArchive=path.match(/^\/api\/projects\/([a-f0-9-]{36})\/archive$/);
    const accountEntry=projectEntryEnabled(env)&&(!!projectArchive||path==='/projects'||path==='/api/projects'||path==='/projects.js'||path==='/continuation.js'||path==='/publications.js'||
      path==='/'&&!url.search&&!request.headers.has('x-web-planning-project')||['/style.css','/client.js','/return-views.mjs','/exchange-text.mjs','/planning-notes.mjs','/planning-review.mjs','/palmer-review-basis.mjs','/favicon.ico'].includes(path));
    const access=await authorize(request,env,principal,undefined,accountEntry);
    if(accountEntry){
      if(request.method==='GET'&&!url.search&&(path==='/'||path==='/projects')){
        const entry=workspaceNavigation(env,principal);
        return await authorWorkspace(request,access,entry,workspaceVisitCookie(request,env,access.principalHash),'',workspacePublicWork(entry));
      }
      if(projectArchive){
        if(request.method!=='POST'||url.search)fail('method_not_allowed',405);
        if(request.headers.has('x-web-planning-project'))fail('scope_denied',403);
        requireCsrf(access,request);
        const result=await changeArchive(access,projectArchive[1],null,await body(request,1024));
        return json(result,'error' in result?409:200);
      }
      if(path==='/api/projects'){
        if(request.method==='GET'){
          const params=url.searchParams;
          if([...params.keys()].some(k=>!['cursor','state','q'].includes(k)||params.getAll(k).length!==1))fail('scope_denied',403);
          return json(await listProjects(access,params.get('cursor')??'',archiveFilter(params.get('state')),
            params.has('q')?searchQuery(params.get('q')):''));
        }
        if(request.method!=='POST'||url.search)fail('method_not_allowed',405);
        requireCsrf(access,request);return json(await createProject(access,await body(request)));
      }
      if(path==='/continuation.js'&&request.method==='GET'&&!url.search)return new Response(privateContinuationScript,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      if(path==='/publications.js'&&request.method==='GET'&&!url.search)return new Response(publicationsScript,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      if(path==='/projects.js'&&request.method==='GET'&&!url.search)return new Response(betaUsageClient+'\n'+projectsClient,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
    }
    if(listingRoute) return await manageListing(request,access,listingPageId!==null);
    const contributions=path.match(/^\/api\/work\/([a-f0-9-]{36})\/public-requests\/([a-f0-9-]{36})\/applications\/([a-f0-9-]{36})\/research$/);
    if(contributions && contributions.slice(1).every(id=>UUID.test(id))){
      const [,work,pub,application]=contributions;
      if(url.search || !['GET','POST'].includes(request.method))fail('method_not_allowed',405);
      if(request.method==='POST')requireCsrf(access,request);
      return json(await researchThread(access,pub,{owner:access,work,application},
        request.method==='POST'?await body(request,32_768):undefined));
    }
    const applications=path.match(/^\/api\/work\/([a-f0-9-]{36})\/public-requests\/([a-f0-9-]{36})\/applications(?:\/(intake|decide|resolve|interest))?$/);
    if(applications && UUID.test(applications[1]) && UUID.test(applications[2])){
      const [,workId,pub,operation]=applications;
      if(request.method==='GET' && !operation){
        if([...url.searchParams.keys()].some(k=>k!=='cursor') || url.searchParams.getAll('cursor').length>1)fail('invalid_cursor');
        const listing=await listApplications(access,workId,pub,url.searchParams.get('cursor')??'');
        const research=listing.applications.some(a=>'applicant_kind' in a) &&
          await researchAvailability(access.DB,env).catch(()=>null);
        return json(research ? {...listing,research_enabled:true} : listing);
      }
      if(request.method!=='POST' || !operation || url.search)fail('method_not_allowed',405);
      requireCsrf(access,request);
      const input=await body(request,16_384);
      if(!input || typeof input!=='object' || Array.isArray(input))fail('invalid_body');
      if(operation==='interest')return json(await expressAgentInterest(access,workId,pub,input));
      const write=operation==='intake'?configureIntake:operation==='decide'?decideApplication:resolveApplicationDecision;
      return json(await write(access,workId,pub,input));
    }
    const manage=path.match(/^\/delegations\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/);
    if(manage&&request.method==='GET'&&!url.search&&UUID.test(manage[1])&&UUID.test(manage[2])){
      await listContinuations(access,manage[2]);const chain=await readWork(access,manage[2]);if(!chain.length)fail('work_not_found',404);
      const csrf=csrfToken(access,request);return html(continuationPage(access,csrf,manage[2],'manage',workspaceNavigation(env,principal)),{'Set-Cookie':csrfCookie(access,csrf)});
    }
    const publications=path.match(/^\/publications\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/);
    if(publications&&request.method==='GET'&&!url.search&&UUID.test(publications[1])&&UUID.test(publications[2])){
      await listPublicRequests(access,publications[2]);const chain=await readWork(access,publications[2]);if(!chain.length)fail('work_not_found',404);
      const csrf=csrfToken(access,request);return html(publicationPage(access,csrf,publications[2]),{'Set-Cookie':csrfCookie(access,csrf)});
    }
    if(path===newsWatchSentenceReviewPath) {
      try {
        if(request.method==='GET') {
          if(!url.search) return json(newsWatchReviewCatalog());
          const id=url.searchParams.get('comparison');
          if(url.searchParams.size!==1 || !id || id==='custom') fail('invalid_news_watch_comparison');
          return json(reviewNewsWatchEditions(id));
        }
        if(request.method!=='POST' || url.search) fail('method_not_allowed',405);
        requireCsrf(access,request);
        const input=await body(request,65_536);
        if(!input || typeof input!=='object' || Array.isArray(input)) fail('invalid_body');
        requireScope(access,input);
        const {workspace_id,project_id,...pair}=input;
        return json(reviewNewsWatchEditions('custom',pair));
      } catch(error) {
        if(error instanceof NewsWatchReviewInputError) return json({error:'invalid_news_watch_edition',message:error.message},422);
        throw error;
      }
    }
    if(path==='/favicon.ico')return faviconResponse(request,url,env.APP_ORIGIN);
    if(request.method==="GET") {
      if(path==='/publications.js'&&!url.search)return new Response(publicationsScript,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
      if(path==="/" && (!url.search || selectedProject(request))) {
        const csrf=csrfToken(access,request);
        return html(page(csrf,access,principal.ingress==='public-recipient'),{"Set-Cookie":csrfCookie(access,csrf),
          "Content-Security-Policy":headers["Content-Security-Policy"]+"; media-src blob:"});
      }
      if(path==="/client.js" && !url.search) return new Response(betaUsageClient+'\n'+client+"\n"+fileNames+"\n"+ownerFiles+"\n"+recordWorkspaceClient+"\n"+exchangeRecovery+"\n"+exchangeClient+"\n"+returnTimingClient+"\n"+historyClient+"\n"+searchClient+"\n"+participantJournal+"\n"+reassessmentClient+"\n"+releaseWaitClient+"\n"+originalImageScript+"\n"+newsWatchClient+"\n"+newsSentenceReviewClient+"\n"+recordingClient,{headers:{...headers,"Content-Type":"text/javascript; charset=utf-8"}});
      if(path==="/return-views.mjs" && !url.search) return new Response(returnViews,{headers:{...headers,"Content-Type":"text/javascript; charset=utf-8"}});
      if(path==="/exchange-text.mjs" && !url.search) return new Response(exchangeTextModule,{headers:{...headers,"Content-Type":"text/javascript; charset=utf-8"}});
      if(path==="/planning-notes.mjs" && !url.search) return new Response(planningNotes,{headers:{...headers,"Content-Type":"text/javascript; charset=utf-8"}});
      if(path==="/planning-review.mjs" && !url.search) return new Response(evidenceReviewContract,{headers:{...headers,"Content-Type":"text/javascript; charset=utf-8"}});
      if(path==="/palmer-review-basis.mjs" && !url.search) return new Response(palmerReviewBasis,{headers:{...headers,"Content-Type":"text/javascript; charset=utf-8"}});
      if(path==="/style.css" && !url.search) return new Response(style,{headers:{...headers,"Content-Type":"text/css; charset=utf-8"}});
      if(path==='/api/project/chronicle')return json(await chronicleRead(request,access,principal));
      if(path==="/api/project" && !url.search) return json({workspace_id:access.workspace_id,project_id:access.project_id,
        author_ref:access.author_ref,name:access.projectName || "Private planning workspace",continuation_work_id:access.continuationWork??null,tasks:"/api/works"});
      if(path===droughtComparisonPath) return json(readDroughtComparison(url.searchParams));
      if(path==='/api/project/news-watch' && !url.search) {
        const response=json(await readNewsWatchDesk(access));
        response.headers.set('Link','<'+droughtComparisonPath+'>; rel="related"; type="application/json"; title="Compare official drought editions"');
        response.headers.append('Link','<'+newsWatchSentenceReviewPath+'>; rel="related"; type="application/json"; title="Review statistical sentences"');
        return response;
      }
      if(path==='/api/project/continuation'&&!url.search){
        if(!access.continuationWork)fail('project_continuation_unavailable',404);
        const chain=await readWork(access,access.continuationWork);if(!chain.length)fail('project_continuation_unavailable',404);
        const present=await ownerResume(access,chain);
        if(present.continuation_work_id!==undefined && present.continuation_work_id!==chain[0].work_id)
          fail('refresh_required',409);
        return json({saved:chain.at(-1),...present,...releaseWaitCount(chain)});
      }
      if(path==="/api/works/search") {
        if([...url.searchParams.keys()].some(k=>k!=="q"&&k!=="cursor") || url.searchParams.getAll("q").length!==1 ||
          url.searchParams.getAll("cursor").length>1)fail("scope_denied",403);
        return json(await searchWork(access,searchQuery(url.searchParams.get("q")),url.searchParams.get("cursor")));
      }
      if(path==="/api/works/match") {
        if([...url.searchParams.keys()].some(k=>k!=="selection") || url.searchParams.getAll("selection").length!==1)fail("scope_denied",403);
        return json(await inspectWorkMatch(access,url.searchParams.get("selection")!));
      }
      if(path==="/api/works") {
        if([...url.searchParams.keys()].some(k=>!['cursor','state','current'].includes(k)||url.searchParams.getAll(k).length!==1))fail("scope_denied",403);
        const cursor=url.searchParams.get("cursor")??"";
        if(cursor && !UUID.test(cursor))fail("invalid_cursor");
        const current=url.searchParams.get('current');
        if(current!==null && !UUID.test(current))fail('scope_denied',403);
        return json(await listWork(access,cursor,archiveFilter(url.searchParams.get('state')),current??''));
      }
      const continuing=path.match(/^\/api\/work\/([a-f0-9-]+)\/continuation$/);
      const published=path.match(/^\/api\/work\/([a-f0-9-]+)\/public-requests$/);
      if(published&&UUID.test(published[1])){
        if([...url.searchParams.keys()].some(k=>k!=='cursor')||url.searchParams.getAll('cursor').length>1)fail('scope_denied',403);
        return json(await listPublicRequests(access,published[1],url.searchParams.get('cursor')??''));
      }
      if(continuing&&UUID.test(continuing[1])){
        if([...url.searchParams.keys()].some(k=>k!=='cursor')||url.searchParams.getAll('cursor').length>1)fail('scope_denied',403);
        return json(await listContinuations(access,continuing[1],url.searchParams.get('cursor')??''));
      }
      const grants=path.match(/^\/api\/work\/([a-f0-9-]+)\/participation$/);
      if(grants && UUID.test(grants[1])){
        if([...url.searchParams.keys()].some(k=>k!=='cursor')||url.searchParams.getAll('cursor').length>1)fail('scope_denied',403);
        return json(await listGrants(access,grants[1],url.searchParams.get('cursor')??''));
      }
      const exchanges=path.match(/^\/api\/work\/([a-f0-9-]+)\/exchanges$/);
      if(exchanges && UUID.test(exchanges[1]) && !url.search) return json(exchangeList(await readWork(access,exchanges[1])));
      const recheck=path.match(/^\/api\/work\/([a-f0-9-]+)\/news-watch-recheck\/([1-9][0-9]{0,15})\/([a-f0-9]{64})\/([0-7])$/);
      if(recheck && UUID.test(recheck[1]) && !url.search)
        return json(await recheckSavedReview(access,recheck[1],Number(recheck[2]),'sha256:'+recheck[3],Number(recheck[4]),checkShares));
      const evidence=path.match(/^\/api\/work\/([a-f0-9-]+)\/news-watch-evidence\/([1-9][0-9]{0,15})\/([a-f0-9]{64})\/([0-7])\/([a-z-]{1,32})$/);
      if(evidence && UUID.test(evidence[1]) && !url.search)
        return json(await previewPayrollEvidence(access,evidence[1],Number(evidence[2]),'sha256:'+evidence[3],Number(evidence[4]),evidence[5]));
      const fileMatch=path.match(/^\/api\/work\/([a-f0-9-]+)\/(files|exchange-files)\/([1-9][0-9]{0,15})\/([a-f0-9]{64})\/([0-7])$/);
      if(fileMatch && UUID.test(fileMatch[1]) && !url.search) {
        const chain=await readWork(access,fileMatch[1]);
        const revision=chain.find(r=>r.revision===Number(fileMatch[3]) && r.fingerprint==="sha256:"+fileMatch[4]);
        if(!revision)fail("file_revision_unavailable",409);
        const {file,bytes}=await downloadFile(access,revision,Number(fileMatch[5]),fileMatch[2]==="exchange-files");
        const name=encodeURIComponent(file.name).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
        return new Response(bytes,{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":`attachment; filename="artifact.bin"; filename*=UTF-8''${name}`,"X-Content-SHA256":file.digest,"Content-Length":String(file.bytes)}});
      }
      const match=path.match(/^\/api\/work\/([a-f0-9-]+)(?:\/(history|export|reading-export))?$/);
      if(match?.[2]==="history" && UUID.test(match[1]) && url.search==="?view=notes")
        return json({revisions:await readNoteHistory(access,match[1])});
      if(match && UUID.test(match[1]) && !url.search) {
        const chain=await readWork(access,match[1]); if(!chain.length)fail("work_not_found",404);
        if(match[2]==="export" || match[2]==="reading-export"){
          const value=chain.some(r=>r.files!==undefined)?await completeExport(access,chain):exportWork(chain);
          if(!await headsCurrent(access,reference(chain.at(-1)!),reference(chain.at(-1)!)))fail("refresh_required",409);
          if(match[2]==="export"&&"files" in value){const book=notebookFrom(chain.at(-1)!,value.files as FileBody[]);if(book.inheritance||book.adoptions?.length)fail("direction_closure_required",409);}
          if(match[2]==="reading-export")return new Response(readableExport(chain,"files" in value?value.files:[]),{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Disposition":"attachment; filename=authored-work.html","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}});
          return new Response(canonical(value),{headers:{...headers,"Content-Type":"application/json","Content-Disposition":"attachment; filename=planning-work.json"}});
        }
        if(match[2]==="history"&&request.headers.get('x-chronicle-history')==='1')
          return json({revisions:chain,project_name:access.projectName||"Private planning workspace",...followUpOccurrences(chain)});
        if(match[2]==="history")return json({revisions:chain,...followUpView(chain),...await workState(access,match[1])});
        return json({saved:chain.at(-1),...await ownerResume(access,chain),exchanges:exchangeList(chain),...releaseWaitCount(chain)});
      }
      fail("not_found",404);
    }
    if(request.method!=="POST" || url.search)fail("method_not_allowed",405);
    const lookup=path.match(/^\/api\/work\/([a-f0-9-]+)\/exchanges\/return-status$/);
    if(lookup && UUID.test(lookup[1])){
      const key=await returnStatusKey(access,request);
      const chain=await readEnvelopes(access,lookup[1]);
      return json(fileReturnStatus(lookup[1],key,chain.filter(r=>!r.exchange?.contributor)));
    }
    requireCsrf(access,request);
    const exchange=path.match(/^\/api\/work\/([a-f0-9-]+)\/exchanges\/(save|resolve)$/);
    const hostReview=path.match(/^\/api\/work\/([a-f0-9-]+)\/host-review$/);
    const releaseWait=path.match(/^\/api\/work\/([a-f0-9-]+)\/(release-waits|release-wait-note)$/);
    const timing=path.match(/^\/api\/work\/([a-f0-9-]+)\/return-timing$/);
    const filePublication=path.match(/^\/api\/work\/([a-f0-9-]+)\/publication-(delegate|resume|revoke)$/);
    const extendedRestore=path==="/api/reconstruct-exchange" || path==="/api/reconstruct-directions";
    if(extendedRestore && env.RECONSTRUCTION_MODE!=="quiesced-empty-store")fail("reconstruction_disabled",403);
    const limit=releaseWait||timing||filePublication||hostReview?8_192:exchange?EXCHANGE_REQUEST_BYTES:path==="/api/reconstruct-exchange"?LARGE_EXPORT_REQUEST_BYTES:
      path==="/api/reconstruct-directions"?LARGE_PAIR_REQUEST_BYTES:path==="/api/reconstruct-files"?FILE_EXPORT_REQUEST_BYTES:REQUEST_BYTES;
    const input=await body(request,limit); if(!input || typeof input!=="object")fail("invalid_body");
    requireScope(access,input);
    if(path==='/api/project/continuation')return json(await selectContinuingPlan(access,input));
    const archive=path.match(/^\/api\/work\/([a-f0-9-]{36})\/archive$/);
    if(archive){
      const result=await changeArchive(access,access.project_id,archive[1],input);
      return json(result,'error' in result?409:200);
    }
    if(path==='/api/project/news-watch') return json(await applyNewsWatch(access,input));
    if(hostReview && UUID.test(hostReview[1]))return json(await inspectHostReview(access,hostReview[1],input));
    if(filePublication && UUID.test(filePublication[1]))return json(await manageReturnPublication(access,filePublication[1],filePublication[2],input));
    if(timing && UUID.test(timing[1]))return json(await inspectReturnTiming(access,timing[1],input));
    if(releaseWait && UUID.test(releaseWait[1])){
      const chain=await readWork(access,releaseWait[1]),head=chain.at(-1);
      if(!head)fail("work_not_found",404);
      if(releaseWait[2]==="release-wait-note")return json({note:prepareReleaseWait(head,input)});
      exact(input,"workspace_id,project_id,expected");
      if(!sameBinding(binding(input.expected),headBinding(head)))fail("refresh_required",409);
      const work=reference(head);
      const waits=selectedReleaseWaits(chain);
      const release_waits=await observeReleaseWaits(waits);
      if(waits.length && !await headsCurrent(access,work,work))fail("refresh_required",409);
      return json({work,release_waits});
    }
    const publishing=path.match(/^\/api\/work\/([a-f0-9-]+)\/public-requests\/(create|resolve|revoke)$/);
    if(publishing&&UUID.test(publishing[1]))return json(await (publishing[2]==='create'?createPublicRequest(access,publishing[1],input):publishing[2]==='resolve'?resolvePublicRequest(access,publishing[1],input):revokePublicRequest(access,publishing[1],input)));
    const continuing=path.match(/^\/api\/work\/([a-f0-9-]+)\/continuation\/(create|revoke|resolve|question)$/);
    if(continuing&&UUID.test(continuing[1])){
      const action={create:createContinuation,revoke:revokeContinuation,resolve:resolveContinuation,question:saveFollowUpQuestion};
      return json(await action[continuing[2] as keyof typeof action](access,continuing[1],input));
    }
    const grant=path.match(/^\/api\/work\/([a-f0-9-]+)\/participation\/(create|revoke)$/);
    if(grant&&UUID.test(grant[1]))return json(await (grant[2]==='create'?createGrant(access,grant[1],input):revokeGrant(access,grant[1],input)));
    const text=path.match(/^\/api\/work\/([a-f0-9-]+)\/(exchange-files|files)\/([1-9][0-9]{0,15})\/([a-f0-9]{64})\/([0-7])\/text$/);
    if(text && UUID.test(text[1])){
      const chain=await readWork(access,text[1]),r=chain[Number(text[3])-1];
      if(!r || r.fingerprint!=="sha256:"+text[4])fail("file_revision_unavailable",409);
      return json(await readExchangePage(access,r,Number(text[5]),input,text[2]==="exchange-files"));
    }
    const inspection=path.match(/^\/api\/work\/([a-f0-9-]+)\/inspect-return$/);
    if(inspection && UUID.test(inspection[1]))return json(await inspectReturn(access,inspection[1],input));
    const reassessment=path.match(/^\/api\/work\/([a-f0-9-]+)\/(inspect-use|reassessment-preview|reassessment-save|reassessment-resolve)$/);
    if(reassessment && UUID.test(reassessment[1])){
      const [,id,action]=reassessment;
      if(action==="inspect-use")return json(await inspectUse(access,id,input));
      if(action==="reassessment-preview"){exact(input,"workspace_id,project_id,intent");return json(await previewReassessment(access,id,input.intent));}
      const resolve=action==="reassessment-resolve";
      exact(input,"workspace_id,project_id,ticket"+(resolve?"":",intent"));
      return json(await saveReassessment(access,id,input.ticket,input.intent,resolve));
    }
    if(exchange && UUID.test(exchange[1]))return json(await writeExchange(access,exchange[1],input,exchange[2]==="resolve"));
    const capacity=path.match(/^\/api\/work\/([a-f0-9-]+)\/capacity$/);
    if(path==="/api/capacity" || (capacity && UUID.test(capacity[1]))) {
      exact(input,"workspace_id,project_id,check_id,definition,notes,material_edits"+(capacity?",expected":""));
      if(!UUID.test(input.check_id))fail("invalid_check_id");
      const expected=capacity?binding(input.expected):headBinding();
      const history=capacity?await readWorkHistory(access,capacity[1]):undefined;
      const chain=history?.chain??[],head=chain.at(-1);
      if(capacity && !head)fail("work_not_found",404);
      if(!sameBinding(headBinding(head),expected))fail("refresh_required",409);
      const {histories}=await selectionHistories(access,capacity?.[1]??"",input.material_edits);
      const result=inspectDraftCapacity(access,{definition:input.definition,notes:input.notes,material_edits:input.material_edits},chain,histories,history?.bytes);
      if(head && !await headsCurrent(access,reference(head),reference(head)))fail("refresh_required",409);
      return json({...result,check_id:input.check_id});
    }
    if(path==="/api/drafts") {
      const bound="definition" in input;
      exact(input,"workspace_id,project_id"+(bound?",definition,notes"+("material_edits" in input?",material_edits":"")+("files" in input?",files":"")+("return_choice" in input?",return_choice":""):"")); const work_id=crypto.randomUUID();
      if(!bound)return json({work_id,ticket:ticket(access,work_id,headBinding())});
      const {histories}=await selectionHistories(access,work_id,input.material_edits);
      const material=editedPayload(access,normalizePayload(access,input.definition,input.notes),input.notes,input.material_edits,[],histories);
      const scene=await prepareSceneDraft(access,[],selectedFiles(material,input.files),undefined);
      const prepared=await applyReturn(access,work_id,[],scene,input.return_choice);
      return json({work_id,ticket:ticket(access,work_id,headBinding(),hash(canonical(prepared.payload)),histories.size||input.return_choice?draftFingerprint(input):undefined)});
    }
    if(path==="/api/reconstruct" || path==="/api/reconstruct-files" || extendedRestore) {
      exact(input,"workspace_id,project_id,export,confirm");
      if(env.RECONSTRUCTION_MODE!=="quiesced-empty-store" || input.confirm!=="reconstruct-empty-store")fail("reconstruction_disabled",403);
      if(path==="/api/reconstruct-exchange" && ![HANDOFF_EXPORT,CONTRIBUTION_EXPORT,CONTINUATION_EXPORT,LARGE_EXPORT,USE_EXPORT,PARTICIPATION_EXPORT,REASSESSMENT_EXPORT].includes(input.export?.format) ||
         path==="/api/reconstruct-directions" && input.export?.format!==DIRECTION_EXPORT)fail("incompatible_format",409);
      if((path==="/api/reconstruct-files" || path==="/api/reconstruct-directions") && input.export?.format===DIRECTION_EXPORT){
        const works=validateDirectionExport(access,input.export);await reconstructWorks(access,works);
        return json({saved:works[0].chain.at(-1),works:works.map(w=>reference(w.chain.at(-1)!)),authorship:"imported attestation; not independently verified"});
      }
      const {chain,bodies}=path!=="/api/reconstruct"?validateFileExport(access,input.export):{chain:validateExport(access,input.export),bodies:[]};
      for(const r of chain)validateDirectionReferences(notebookFrom(r,bodies),()=>undefined);
      await reconstruct(access,chain,bodies);
      return json({saved:chain.at(-1),authorship:"imported attestation; not independently verified"});
    }
    const scene=path.match(/^\/api\/work\/([a-f0-9-]+)\/(scene-context|scene-review-preview|scene-review-save|scene-review-resolve)$/);
    if(scene && UUID.test(scene[1])) {
      const [,id,action]=scene;
      if(action==="scene-review-save" || action==="scene-review-resolve") {
        exact(input,"workspace_id,project_id,ticket,intent");
        return json(await saveSceneReview(access,id,input.ticket,input.intent,action==="scene-review-resolve"));
      }
      exact(input,"workspace_id,project_id,expected,intent");
      return json(action==="scene-context"?await prepareSceneContext(access,id,input.expected,input.intent):await previewSceneReview(access,id,input.expected,input.intent));
    }
    const relation=path.match(/^\/api\/work\/([a-f0-9-]+)\/(branch-preview|compare|direction-export|incorporation-preview|relation-save|relation-resolve)$/);
    if(relation && UUID.test(relation[1])) {
      const [,id,action]=relation;
      if(action==="relation-save" || action==="relation-resolve") {
        exact(input,"workspace_id,project_id,ticket,intent");
        return json(await saveOperation(access,id,input.ticket,input.intent,action==="relation-resolve"));
      }
      if(action==="compare"||action==="direction-export") {
        exact(input,"workspace_id,project_id,expected,source");
        const result=await compare(access,id,input.expected,input.source);
        if(action==="direction-export"){
          const chains=await Promise.all([readWork(access,result.target.work_id),readWork(access,result.branch.work_id)]);
          const works=[];for(const chain of chains)works.push(await completeExport(access,chain));
          // Recovery validates every historical reference and body in the pair.
          // Only a selective comparison needs to enumerate the review choices.
          const recovery=directionExport(works);
          const [,alternate]=validateDirectionExport(access,recovery);
          if(hasSceneFile(result.branch))requireDirectionOrigin(result.target,notebookFrom(result.branch,alternate.bodies));
          if(!await headsCurrent(access,reference(result.target),reference(result.branch)))fail("refresh_required",409);
          return json({recovery,reading:works.map(w=>readableExport(w.revisions,w.files))});
        }
        const {target,branch,baseline}=result;
        const direction=hasSceneFile(branch)?await directionComparison(access,target,branch):undefined;
        if(!await headsCurrent(access,reference(target),reference(branch)))fail("refresh_required",409);
        return json({target,branch,baseline,direction,html:renderComparison(target,branch,baseline)});
      }
      exact(input,"workspace_id,project_id,expected,intent");
      const result=await previewOperation(access,id,action==="branch-preview"?"branch":"incorporate",input.expected,input.intent);
      return json({...result,html:renderPreview(result.payload,result.target??undefined)});
    }
    const match=path.match(/^\/api\/work\/([a-f0-9-]+)\/(ticket|save|resolve|context|erase)$/);
    if(!match || !UUID.test(match[1]))fail("not_found",404);
    const [,id,action]=match;
    if(action==="ticket" || action==="context" || action==="erase") {
      const bound=action==="ticket" && "definition" in input;
      exact(input,action==="erase"?"workspace_id,project_id,expected,confirm":"workspace_id,project_id,expected"+(bound?",definition,notes"+("material_edits" in input?",material_edits":"")+("files" in input?",files":"")+("scene" in input?",scene":"")+("return_choice" in input?",return_choice":""):""));
      const expected=binding(input.expected);
      const chain=await readWork(access,id), head=chain.at(-1);
      if(!head)fail("work_not_found",404);
      if(!sameBinding(headBinding(head),expected))fail("refresh_required",409);
      if(action==="context") {const refs=await referenceAvailability(access,head);
        if(!await headsCurrent(access,reference(head),reference(head)))fail("refresh_required",409);
        return html(renderContext(head,chain.at(-2),refs.availability,refs.reviewSource,exchangeList(chain).decisions.flatMap(d=>"current" in d?[d.current!]:[]),chain[0].contribution_request));}
      if(action==="ticket") {
        const {histories,bindDraft}=await selectionHistories(access,id,input.material_edits);
        const prepared=bound?await applyReturn(access,id,chain,await prepareSceneDraft(access,chain,selectedFiles(editedPayload(access,normalizePayload(access,input.definition,input.notes),input.notes,input.material_edits,chain,histories),input.files,head),input.scene),input.return_choice):undefined;
        if(prepared){
          validateRetainedIncorporations(head,prepared.payload);
          historyFiles([...chain,{files:prepared.payload.files} as typeof head],access.fileHistoryLimit);
        }
        return json({ticket:ticket(access,id,expected,prepared?hash(canonical(prepared.payload)):undefined,bindDraft||input.return_choice?draftFingerprint(input):undefined)});
      }
      if(input.confirm!=="erase-whole-work")fail("confirmation_required");
      await eraseWork(access,id,expected); return json({erased:true});
    }
    // A reloaded tab keeps only its signed receipt, never private authored bytes.
    if(action==="resolve" && !("definition" in input)){
      exact(input,"workspace_id,project_id,ticket");const t=readTicket(access,input.ticket,id,true);
      if(!t.draft_fingerprint||!t.payload_fingerprint)fail("bound_selection_ticket_required",409);
      const chain=await readWork(access,id),saved=chain.find(r=>r.request_key===t.request_key);
      if(saved && (!saved.return_use||hash(canonical(sealedPlanning(saved)))!==t.payload_fingerprint||saved.predecessor!==t.expected.fingerprint||saved.revision!==t.expected.revision+1))fail("altered_replay",409);
      return json(resolvedSave(t,saved,chain.at(-1)));
    }
    exact(input,"workspace_id,project_id,ticket,definition,notes"+("material_edits" in input?",material_edits":"")+("files" in input?",files":"")+("scene" in input?",scene":"")+("return_choice" in input?",return_choice":""));
    const t=readTicket(access,input.ticket,id,action==="resolve");
    const previous=await readWork(access,id); // Integrity validation, NOT the write gate.
    // Check the exact sealed draft first. A committed selection or restoration
    // can be resolved in this work even after an external source was erased.
    if(t.draft_fingerprint){
      if(draftFingerprint(input)!==t.draft_fingerprint)fail("altered_replay",409);
      const saved=previous.find(r=>r.request_key===t.request_key);
      if(saved){
        if(hash(canonical(sealedPlanning(saved)))!==t.payload_fingerprint || saved.revision!==t.expected.revision+1 || saved.predecessor!==t.expected.fingerprint)fail("altered_replay",409);
        checkReplayedOccurrences(saved,input.material_edits??[]);
        return json({outcome:"saved",saved,head:headBinding(previous.at(-1)),replayed:true});
      }
      if(action==="resolve"){
        const head=previous.at(-1);
        if(!input.return_choice && head?.relations && sameBinding(headBinding(head),t.expected) && hash(canonical(savedPlanning(head)))===t.payload_fingerprint &&
           await headsCurrent(access,reference(head),reference(head))){
          checkReplayedOccurrences(head,input.material_edits);
          return json({outcome:"saved",saved:head,head:headBinding(head),noop:true});
        }
        return json(resolvedSave(t,undefined,head));
      }
    }
    const {histories,snapshots,bindDraft}=await selectionHistories(access,id,input.material_edits);
    if((bindDraft || input.return_choice) && !t.draft_fingerprint)fail("bound_selection_ticket_required",409);
    const base=previous.find(r=>r.revision===t.expected.revision);
    const prefix=previous.slice(0,t.expected.revision);
    const {payload,bodies}=await applyReturn(access,id,prefix,await prepareSceneDraft(access,prefix,selectedFiles(editedPayload(access,normalizePayload(access,input.definition,input.notes),input.notes,input.material_edits,prefix,histories),input.files,base),input.scene),input.return_choice);
    if(t.payload_fingerprint && hash(canonical(payload))!==t.payload_fingerprint)fail("altered_replay",409);
    const fingerprint=requestFingerprint(access,id,t.expected,t.request_key,payload);
    const previousRequest=await requestRevision(access,t.request_key);
    if(previousRequest && (previousRequest.work_id!==id || previousRequest.request_fingerprint!==fingerprint))fail("altered_replay",409);
    const current=previous.at(-1);
    if(!previousRequest && t.payload_fingerprint && current?.relations && sameBinding(headBinding(current),t.expected) &&
      canonical(payload)===canonical(savedPlanning(current)) &&
      await headsCurrent(access,reference(current),reference(current))) {
      return json({outcome:"saved",saved:current,head:headBinding(current),noop:true});
    }
    if(action==="resolve") {
      const observed=await readWork(access,id), resolved=observed.find(r=>r.request_key===t.request_key);
      if(resolved && resolved.request_fingerprint!==fingerprint)fail("altered_replay",409);
      return json(resolvedSave(t,resolved,observed.at(-1)));
    }
    if(!previousRequest) {
      if(!sameBinding(headBinding(previous.at(-1)),t.expected))fail("conflict",409);
      historyFiles([...previous,{files:payload.files} as NonNullable<typeof base>],access.fileHistoryLimit);
      const next=makeRevision(access,id,t.expected,t.request_key,payload,new Date().toISOString());
      await append(access,previous,next,payload.return_use?.source_head,bodies,snapshots);
    }
    const chain=await readWork(access,id);
    const saved=chain.find(r=>r.request_key===t.request_key);
    if(!saved)fail("conflict",409);
    if(saved.request_fingerprint!==fingerprint)fail("altered_replay",409);
    return json({outcome:"saved",saved,head:headBinding(chain.at(-1)),replayed:!!previousRequest});
  } catch(error) {
    const quota=betaQuotaRefusal(error);
    if(quota)return json({error:quota},quota==='beta_quota_unavailable'?503:409);
    // A failed/ambiguous storage operation is unavailable, never empty or proof of noncommit.
    return json({error:error instanceof Refusal?error.code:"storage_unavailable"},error instanceof Refusal?error.status:503);
  }
}
