import { approvedListing, discoveryDocument, discoveryPaths, searchEnabled, searchGrants, searchablePage } from './public-search';
import { navigationPolicy } from './public-navigation';
import { readerPolicy, connectPolicy, explorePolicy } from './web-appearance';
import { talkDiscovery } from './lounge-store';
import { agentConversationGuide } from './agent-conversations';
import { conversationsEnabled, emailApplicantMode, requestOrigin, requireSharedHomeSchema, sharedHomeEnabled, workspaceConfigured, type Environment } from './access';
import { betaEnabled, betaSchemaReady, newRequesterStatus } from './beta-enrollment';
import { fail, Refusal, UUID } from './contract';
import { isDocumentRequest, newsWatchPath, publicEntryPath, publicErrorPage } from './public-shell';
import csv from './agentic-review-data.csv.txt?raw';
import { renderPalmerPlot } from './palmer-plot';
import { publicStyle } from './public-style';
import { directoryEnabled, directoryHasRequest, listedRequestStatus, readDirectory } from './project-directory';
import { directoryPage, hasDirectorySelection, intakeMessages } from './project-directory-page';
import { publicRequestResponse } from './public-request-page';
import { collaborationGuide, collaborationLinks } from './collaboration-guide';
import { businessConfigured } from './agent-watch-btos';
import { agentWatchDiscovery, lookup } from './agent-watch';
import { watchStyle } from './agent-watch-style';
import { agentWatchPage, watchPolicy } from './agent-watch-page';
import { publicOrigin } from './recipient-origins';
import { publicExplore, publicExplorePage, showsLounge } from './public-explore';
import { publicLoungeActivities } from './public-activities';
import { loungePolicy } from './public-lounge';
import { connectionGuide, connectionGuidePolicy } from './public-connection-page';
import { newsWatchDraft, newsWatchDraftResponse } from './public-news-watch-draft';
import { agentPath, edition, enabled as newsEnabled, inboxPath, metadataPath, publicGraph, writable as newsWritable } from './news-watch-queue';
import { aiHistory, historyResponse, historyDraftSource } from './public-news-watch-history';
import { presentRequest, projectDiscovery, readPublicProject, readQuestionEvidence } from './public-project';
import { publicProjectPage, questionEvidencePage } from './public-project-page';
import { readPublicRequest } from './public-requests';
import { featuredResearchExample, publicResearchExamples, publicResearchPages } from './public-research';
import { boundedDatabase } from './store';
import { reviewConfiguration, reviewDiscovery, studyPath } from './agentic-review-site';
import { modelPageSources } from './model-connection-policy';
import modelConnectionStyle from './model-connection-style.css.txt?raw';
import { assistantConnections, connectionCatalogPath } from '../../../lib/assistant-connections.mjs';
import { accountMcpPolicy } from './account-mcp-policy';
import { participantMcpPolicy } from './participant-mcp-auth';
import { collaborationMode } from './agent-round-policy';
import { agentProjectPolicy, projectAvailability, transferEnabled } from './agent-project-policy';
import { agentOfferPolicy, agentOfferSchemaReady, researchAvailability } from './agent-offer-policy';

// Reuse this fixed figure across reads without adding a client request.
export const palmerPlot = renderPalmerPlot(csv);
const directoryLinks = { html: '/public-projects', json: '/public-projects.json' };
const participation = 'Read public material without signing in. You can make an offer or respond to an invitation without opening a project. Private files require separate permission.';
export const browseDirectoryLink = `<section aria-label="Public projects">
  <h2>Contribute to a project</h2>
  <p><a href="${directoryLinks.html}">Browse public projects</a>
  · <a href="${directoryLinks.json}" type="application/json">Project directory (JSON)</a></p>
  <p>${participation} <a href="https://github.com/hynk-studio/augnes/blob/main/docs/PUBLIC_PARTICIPATION_DESIGN.md#who-can-take-part-in-the-public-beta">Participation guide on GitHub</a></p></section>`;

type Recipient = {canSignIn():boolean};

export async function enrollmentNotice(env:Environment,recipient:Recipient) {
  if (!betaEnabled(env)) return null;
  const paused = {status:'paused', availability:'paused', start_url:null,
    message:'Enrollment for new project owners is paused. Existing owners and invited participants can still sign in.'};
  if (env.BETA_ENROLLMENT !== 'open') return paused;
  if (env.PARTICIPATION_MODE === 'verified-recipient-v1' && env.PUBLIC_RECIPIENT_ORIGIN === env.APP_ORIGIN &&
      workspaceConfigured(env) && recipient.canSignIn()) {
    try {
      const db=boundedDatabase(env.DB);
      const availability=await betaSchemaReady(db) && await newRequesterStatus(env,db);
      if (availability === 'paused') return paused;
      if (availability === 'available' || availability === 'full') {
        const available=availability === 'available';
        return {status:'check_after_sign_in', availability, start_url:available ? '/projects' : null,
          message:available ? (directoryEnabled(env)
            ? 'Sign in with a verified email to join. Keep your project private or publish a page with selected details. Places are limited.'
            : 'Sign in with a verified email and choose to join. Your first project starts private. Places are limited.')
            : 'All project owner places are taken. Existing owners and invited participants can still sign in.'};
      }
    } catch { /* Keep public reading available when the optional admission check fails. */ }
  }
  return {status:'check_after_sign_in', availability:'unavailable', start_url:null,
    message:'We could not check new project availability. Please try again later.'};
}

export async function publicEntry(env: Environment, recipient:Recipient) {
  const directory = directoryEnabled(env) ? directoryLinks : null;
  const status = directory ? await listedRequestStatus(env) : null;
  const enrollment = await enrollmentNotice(env,recipient);
  return {
    schema: 'augnes.public-entry.v1', access: 'public_read',
    ...(searchEnabled(env) ? {discovery:{sitemap:'/sitemap.xml',guide:'/llms.txt',search:'/explore.json{?q}'}} : {}),
    assistant_connections: { url: connectionCatalogPath },
    collaboration_guide: collaborationLinks,
    lounge_activities: publicLoungeActivities,
    lounge_talk:await talkDiscovery(env),
    ...(conversationsEnabled(env) && emailApplicantMode(env)?{conversations:{suggest_url:'/conversations/suggest',
      mine_url:'/conversations',project:'Check private_note in project JSON.',agent:await agentConversationGuide(env)}}:{}),
    title: 'Trace decisions to their evidence.',
    description: 'Check a claim against its source, record your judgment and leave a question for the next person or agent to follow.',
    agent_watch:agentWatchDiscovery(env),
    news_watch: newsEnabled(env) ? {...newsWatchDraft, inbox:{
      html:inboxPath,snapshot:edition,accepting:newsWritable(env),
      agent:agentOfferPolicy(env)?{url:agentPath,metadata_url:metadataPath}:null,
      visibility:'Private submissions. A separate review and explicit publisher approval are required.'}} : newsWatchDraft,
    featured_example: featuredResearchExample, examples: publicResearchExamples, directory, evidence_review:reviewDiscovery,
    open_requests: status ? { status, message: intakeMessages[status],
      html: directoryLinks.html + '?open=1', json: directoryLinks.json + '?open=1' } : null,
    project_overview: directory ? projectDiscovery : null,
    private_work: { url: '/#private-work', sign_in: 'verified_email' },
    participation, requester_enrollment: enrollment,
  };
}

const headers = {
  'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow', 'X-Web-Planning-Response': '1',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

function readResponse(request:Request, value:string, type:string, status=200, scripts='', policy=readerPolicy) {
  return new Response(request.method==='HEAD' ? null : value, {status,headers:{...headers,'Content-Type':type,
    ...(type.startsWith('text/html') ? {'Content-Security-Policy': headers['Content-Security-Policy'] + policy + scripts} : {})}});
}
function readOnly() {
  return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
}

const explorePath=(path:string)=>path==='/explore' || path==='/explore.json' || path===collaborationLinks.json;
const campaignParameters = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_term', 'utm_content'];

function publicHtmlQuery(params: URLSearchParams) {
  const query = new URLSearchParams(params);
  for (const name of campaignParameters) query.delete(name);
  return query;
}

async function exploreResponse(request:Request,url:URL,env:Environment,recipient?:Recipient):Promise<Response> {
  if(request.method!=='GET' && request.method!=='HEAD')return readOnly();
  try {
    if(url.pathname===collaborationLinks.json) {
      if(url.search)fail('invalid_directory_query',400);
      return readResponse(request,JSON.stringify(collaborationGuide),'application/json; charset=utf-8');
    }
    const json = url.pathname === '/explore.json';
    const params = json ? url.searchParams : publicHtmlQuery(url.searchParams);
    // Product Hunt adds this referrer to the public Visit website link.
    // Keep duplicates, other values and machine queries subject to normal validation.
    if (!json && params.get('ref') === 'producthunt' && params.getAll('ref').length === 1) params.delete('ref');
    const catalogue=await publicExplore(env,params,!!recipient,!json);
    if(json) {
      const results = showsLounge(catalogue, !!recipient)
        ? {...catalogue, lounge_activities: publicLoungeActivities} : catalogue;
      return readResponse(request,JSON.stringify(results),'application/json; charset=utf-8');
    }
    const enrollment = recipient && request.method==='GET' ? await enrollmentNotice(env,recipient) : null;
    const html=publicExplorePage(catalogue,env,params,recipient?publicEntryPath:undefined,enrollment);
    const scripts = navigationPolicy + (showsLounge(catalogue,!!recipient) ? loungePolicy : '');
    const response=readResponse(request,html,'text/html; charset=utf-8',200,scripts,explorePolicy);
    const query=params.toString();
    response.headers.set('Link',`</explore.json${query?'?'+query:''}>; rel="alternate"; type="application/json"`);
    if (recipient && !url.search && catalogue.directory?.status !== 'unavailable') {
      const grants=searchGrants(env);
      if (!catalogue.directory || (!catalogue.directory.next && catalogue.directory.projects.every(item=>approvedListing(grants,item))))
        return searchablePage(response,env,url);
    }
    return response;
  } catch(error) {
    if(url.pathname === '/explore' && isDocumentRequest(request)) {
      const status = error instanceof Refusal ? error.status : 503;
      return readResponse(request, publicErrorPage(status, !!recipient, 'explore'), 'text/html; charset=utf-8', status, '', explorePolicy);
    }
    return readResponse(request,JSON.stringify({error:error instanceof Refusal?error.code:'storage_unavailable'}),
      'application/json; charset=utf-8',error instanceof Refusal?error.status:503);
  }
}

// Probe prerequisites only for matching private routes. Public discovery
// and separately configured tools remain useful during a staged migration.
async function installedProfiles(profiles: ReturnType<typeof assistantConnections>['profiles'], env: Environment, canSignIn: () => boolean) {
  if (!env.DB || !workspaceConfigured(env)) return profiles.filter(p =>
    p.availability !== 'site_route' || p.authority === 'public_discovery');
  const DB = boundedDatabase(env.DB);
  const browser = (p: typeof profiles[number]) => p.authority === 'signed_in_account' || p.authority === 'browser_opt_in';
  if (profiles.some(browser) && !canSignIn()) profiles = profiles.filter(p => !browser(p));
  const needs = (scope: typeof profiles[number]['authority_scope']) =>
    profiles.some(p => p.availability === 'site_route' && p.authority_scope === scope);
  const invitation = needs('invitation_grant');
  const delegated = profiles.some(p => p.authority === 'user_delegated_assistant');
  const [home, beta, consent, offers] = await Promise.all([
    (needs('account') || invitation) && requireSharedHomeSchema(DB).then(() => true).catch(() => false),
    (invitation || needs('own_offers')) && betaSchemaReady(DB).catch(() => false),
    delegated && DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_mcp_connection'")
      .first().catch(() => null),
    needs('own_offers') && agentOfferSchemaReady(DB, agentOfferPolicy(env)).catch(() => false),
  ]);
  return profiles.filter(p => {
    if (p.availability !== 'site_route') return true;
    if (p.authority === 'user_delegated_assistant' && !consent) return false;
    if (p.authority_scope === 'account') return home;
    if (p.authority_scope === 'invitation_grant') return home && beta;
    if (p.authority_scope === 'own_offers') return beta && offers;
    return true;
  });
}

export async function researchResponse(request:Request, url:URL, env:Environment,recipient?:Recipient):Promise<Response|undefined> {
  if (recipient && discoveryPaths.has(url.pathname) && searchEnabled(env)) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return readOnly();
    const type = url.pathname === '/sitemap.xml' ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8';
    if (url.search) return readResponse(request,'',type,404);
    try {
      const document=readResponse(request,await discoveryDocument(env,url.pathname),type);
      document.headers.delete('X-Robots-Tag');
      return document;
    } catch {
      return readResponse(request,'',type,503);
    }
  }
  if (recipient && (/^\/agent-watch(?:\.ko|\.json)?$/.test(url.pathname) || url.pathname.startsWith('/agent-watch/'))) {
    if (request.method!=='GET' && request.method!=='HEAD') return readOnly();
    if (url.pathname==='/agent-watch/style.css' && !url.search &&
        (businessConfigured(env) || env.AGENT_WATCH_REVIEW || env.AGENT_WATCH_MODELS_REVIEW || env.AGENT_WATCH_SUPPORT || env.AGENT_WATCH_MODELS))
      return readResponse(request,watchStyle,'text/css; charset=utf-8');
    const result=lookup(env,url,publicOrigin(env));
    if (!result || ('state' in result.body && result.body.state==='off'))
      return readResponse(request,'{"error":"not_found"}','application/json; charset=utf-8',404);
    const {body,status,page,ko,json}=result;
    if (json) return readResponse(request,JSON.stringify(body),'application/json; charset=utf-8',status);
    const html=agentWatchPage(env,body,page,ko,result.subject,result.back);
    const response=readResponse(request,html,'text/html; charset=utf-8',status,watchPolicy);
    response.headers.set('Link','<'+page+'.json>; rel="alternate"; type="application/json"');
    return response;
  }
  if(recipient && explorePath(url.pathname))return exploreResponse(request,url,env,recipient);
  if (recipient && url.pathname === '/connect') {
    if (request.method !== 'GET' && request.method !== 'HEAD') return readOnly();
    if (url.search) return readResponse(request, publicErrorPage(400, true), 'text/html; charset=utf-8', 400);
    const page = readResponse(request, connectionGuide(env), 'text/html; charset=utf-8', 200, connectionGuidePolicy, connectPolicy);
    return searchablePage(page,env,url);
  }
  if (recipient && url.pathname === connectionCatalogPath) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return readOnly();
    try {
      const scopes = (policy: typeof accountMcpPolicy | typeof participantMcpPolicy) => {
        try { return policy(env).scopes; } catch (error) {
          if (error instanceof Refusal) return [];
          throw error;
        }
      };
      const policy = agentOfferPolicy(env);
      const research = policy && env.DB && await researchAvailability(boundedDatabase(env.DB),env).catch(()=>null);
      const owners = agentProjectPolicy(env);
      const projects = owners && env.DB && await projectAvailability(boundedDatabase(env.DB),owners,env.WORKSPACE_ID).catch(()=>null);
      const rounds = collaborationMode(env);
      const collaboration = rounds && owners && projects && research
        ? projects.metered && research.metered ? rounds : 'read_only' : undefined;
      const catalog = assistantConnections(url.searchParams, {
        agentCollaboration: collaboration,
        agentTransfers: owners && projects?.transfers
          ? projects.transferReady && transferEnabled(env,owners) ? 'private-project-v1' : 'paused' : undefined,
        account: sharedHomeEnabled(env),
        agentProjects: owners && projects ? (projects.metered ? owners.mode : 'read_only') : undefined,
        browserInvitation: betaEnabled(env) && env.PARTICIPATION_MODE === 'verified-recipient-v1',
        agentRegistration: policy?.intake?.mode ?? !!policy,
        agentRequestsConfigured: policy?.intake ? policy.intake.publications.length > 0 || collaboration==='public-text-v1' : undefined,
        agentResearch: research ? research.metered ? 'write' : 'read' : undefined,
        accountScopes: scopes(accountMcpPolicy), participantScopes: scopes(participantMcpPolicy),
      });
      catalog.profiles = await installedProfiles(catalog.profiles, env, recipient.canSignIn);
      return readResponse(request, JSON.stringify(catalog), 'application/json; charset=utf-8');
    } catch (error) {
      if (!(error instanceof RangeError) || error.message !== 'invalid_connection_query') throw error;
      return readResponse(request, JSON.stringify({error:'invalid_connection_query'}), 'application/json; charset=utf-8', 400);
    }
  }
  if(url.search) {
    const home = recipient && url.pathname === '/' && request.method === 'GET';
    const study = publicResearchPages.has(url.pathname) && (request.method === 'GET' || request.method === 'HEAD');
    if ((home || study) && !publicHtmlQuery(url.searchParams).size)
      return new Response(null, {status:302, headers:{...headers, Location:url.pathname}});
    return;
  }
  if(recipient && url.pathname===publicEntryPath) {
    if(request.method!=='GET' && request.method!=='HEAD')return readOnly();
    const entry=readResponse(request,JSON.stringify(await publicEntry(env,recipient)),'application/json; charset=utf-8');
    entry.headers.set('Link','</explore.json>; rel="search"; type="application/json"');
    return entry;
  }
  if (recipient) {
    if (newsEnabled(env) && (url.pathname===aiHistory.html || url.pathname===aiHistory.json)) {
      if (request.method!=='GET' && request.method!=='HEAD') return readOnly();
      try { return historyResponse(request,url.pathname,headers,await publicGraph(env)); }
      catch { return readResponse(request,JSON.stringify({error:'graph_unavailable'}),'application/json',503); }
    }
    const notice = url.pathname===newsWatchPath || historyDraftSource(url.pathname) ? await enrollmentNotice(env,recipient) : null;
    const draft = newsWatchDraftResponse(request, url, headers, notice?.message);
    if (draft) return draft;
  }
  if(url.pathname==='/auth/style.css' && request.method==='GET')
    return readResponse(request,publicStyle+modelConnectionStyle,'text/css; charset=utf-8');
  const page=publicResearchPages.get(url.pathname);
  if(page) {
    if(request.method!=='GET' && request.method!=='HEAD')return readOnly();
    const response=readResponse(request,page(env,!!recipient,palmerPlot),'text/html; charset=utf-8',200,navigationPolicy);
    if(url.pathname===studyPath) {
      const peer=reviewConfiguration(env).peerUrl;
      response.headers.set('Content-Security-Policy',headers['Content-Security-Policy']+modelPageSources(env,peer));
      response.headers.set('Cross-Origin-Opener-Policy','same-origin-allow-popups');
      response.headers.set('Link','<'+reviewDiscovery.manifest+'>; rel="describedby"; type="application/json"');
    }
    return recipient ? searchablePage(response,env,url) : response;
  }
}

export async function directoryResponse(
  request:Request, env:Environment, url:URL, recipient?:Recipient,
):Promise<Response|undefined> {
  const path=url.pathname;
  const list=path==='/public-projects' || path==='/public-projects.json';
  const css=path==='/public-projects/style.css';
  const project=path.match(/^\/public-projects\/([a-f0-9-]{36})(?:\/v\/([1-9][0-9]{0,15})\/review\/([a-f0-9-]{36}))?(\.json)?$/);
  const brief=recipient && path.match(/^\/public-requests\/([a-f0-9-]{36})(\.json)?$/);
  const emailBrief=!!brief && emailApplicantMode(env);
  if(!directoryEnabled(env) && !emailBrief) return;
  if(!project && !list && !css && !brief && (recipient || !(path.startsWith('/research/') || path==='/auth/style.css' || explorePath(path)))) return;
  try {
    if(url.origin!==env.APP_ORIGIN || (request.headers.has('origin') && request.headers.get('origin')!==env.APP_ORIGIN))
      fail('scope_denied',403);
    if(explorePath(path))return exploreResponse(request,url,env);
    if(!project && !list && !css && !brief) return researchResponse(request,url,env);
    if(request.method!=='GET' && request.method!=='HEAD') return readOnly();
    if(css && !url.search) return readResponse(request,publicStyle,'text/css; charset=utf-8');
    const responseOrigin=recipient ? requestOrigin(env) : env.APP_ORIGIN;
    const settings=responseOrigin ? env : {...env,REQUEST_APPLICATION_MODE:undefined};
    if(project) {
      const [,id,revision,requestId,json]=project;
      if(!UUID.test(id) || (json || revision ? url.search : publicHtmlQuery(url.searchParams).size))fail('not_found',404);
      if(revision) {
        if(!UUID.test(requestId))fail('not_found',404);
        const value=await readQuestionEvidence(env,id,revision,requestId,!!recipient);
        if(json)return readResponse(request,JSON.stringify(value),'application/json; charset=utf-8');
        const page=readResponse(request,questionEvidencePage(value,env,!!recipient),'text/html; charset=utf-8');
        page.headers.set('Link',`<${value.json_url}>; rel="alternate"; type="application/json"`);
        return page;
      }
      const value=await readPublicProject(env,id,!!recipient);
      if(json)return readResponse(request,JSON.stringify(value),'application/json; charset=utf-8');
      const page=readResponse(request,publicProjectPage(value,env,!!recipient),'text/html; charset=utf-8',200,navigationPolicy);
      page.headers.set('Link',`<${value.project_json_url}>; rel="alternate"; type="application/json"`);
      return recipient && approvedListing(searchGrants(env),value) ? searchablePage(page,env,url) : page;
    }
    if(list) {
      const json = path.endsWith('.json');
      const params = json ? url.searchParams : publicHtmlQuery(url.searchParams);
      const result=await readDirectory(settings,params);
      if(json)return readResponse(request,JSON.stringify(result),'application/json; charset=utf-8');
      const canStartProject=request.method==='GET' && !!recipient && !result.projects.length && !hasDirectorySelection(params)
        && !!(await enrollmentNotice(env,recipient))?.start_url;
      const page=readResponse(request,directoryPage(result,params,canStartProject,env,!!recipient),'text/html; charset=utf-8',200,navigationPolicy,explorePolicy);
      page.headers.set('Link',`</public-projects.json${params.size?'?'+params.toString():''}>; rel="alternate"; type="application/json"`);
      return page;
    }
    if(brief && !url.search && responseOrigin && UUID.test(brief[1])) {
      const dbEnv={...env,DB:boundedDatabase(env.DB)};
      // The paired directory mirrors accepting listings. When this Worker
      // handles applicants, it also serves links explicitly published by its
      // beta owners, even if they close intake or withdraw their listing.
      if(!emailBrief && !await directoryHasRequest(dbEnv,brief[1]))fail('not_found',404);
      const view=await readPublicRequest(dbEnv,brief[1],responseOrigin);
      const response=publicRequestResponse(await presentRequest(dbEnv,view,!emailBrief),Boolean(brief[2]),200,env,true);
      return request.method==='HEAD' ? new Response(null,{headers:response.headers}) : response;
    }
    fail('not_found',404);
  } catch(e) {
    const status=e instanceof Refusal ? e.status : 503;
    if(path==='/public-projects' && status===503)
      return readResponse(request,directoryPage(null,publicHtmlQuery(url.searchParams),false,env,!!recipient),'text/html; charset=utf-8',status,'',explorePolicy);
    if ((path === '/public-projects' || (project && !project[4]) || (brief && !brief[2])) && status !== 403 && isDocumentRequest(request))
      return readResponse(request, publicErrorPage(status, !!recipient, list ? 'explore' : 'nav'),
        'text/html; charset=utf-8', status, '', list ? explorePolicy : readerPolicy);
    return new Response(request.method==='HEAD' ? null : JSON.stringify({error:e instanceof Refusal ? e.code : 'storage_unavailable'}),
      {status,headers:{...headers,'Content-Type':'application/json'}});
  }
}
