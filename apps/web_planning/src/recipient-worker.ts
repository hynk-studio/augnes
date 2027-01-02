import { storyActivity, type StoryActivity } from './public-intro-activity';
import { introduction, introHeader, introPolicy, waysToWork } from './public-intro';
import { palmerCover } from './fold-research';
import { accountPolicy, homePolicy } from './web-appearance';
import { WorkOS } from '@workos-inc/node';
import { AuthService, CookieSessionStorage, selectStalePKCEVerifierCookieNames, sessionEncryption, type AuthKitConfig, type CookieOptions,
  type HeadersBag } from '@workos/authkit-session';
import { conversationsEnabled, emailApplicantMode, listingProjectId, login, mcpConnectionsPath, recipientListEntry, sharedHomeEnabled } from './access';
import { recipientEnvironmentForOrigin, type RecipientEnvironment } from './recipient-origins';
import { betaEnabled } from './beta-enrollment';
import { betaPublicationEntry } from './beta-entry';
import { FINGERPRINT, hash, UUID } from './contract';
import { requestText } from './request-json';
import { rememberWorkspaceVisit, workspaceVisitCookie } from './workspace-home';
import { handle } from './handler';
import { directoryEnabled } from './project-directory';
import { browseDirectoryLink, directoryResponse, enrollmentNotice, palmerPlot, publicEntry, researchResponse } from './project-directory-http';
import { exploreSearch } from './public-explore';
import { otherStudies, workbench } from './public-research';
import { isDocumentRequest, publicEntryPath, publicErrorPage, publicFooter, publicHeader, publicMeta } from './public-shell';
import { searchablePage } from './public-search';
import { sharedPageMeta, shortText } from './public-project-page';
import { readPublicRequest } from './public-requests';
import { escape } from './page';
import { agentKeyResponse } from './agent-key-http';
import { agentControlResponse } from './agent-control-http';
import { agentProjectsResponse } from './agent-project-http';
import { loungeResponse } from './lounge-http';
import { newsWatchAgentResponse } from './news-watch-agent';
import { agentConversationResponse } from './agent-conversations';
import { agentOfferResponse } from './agent-offer-http';
import { participantMcpResponse } from './participant-mcp-http';
import { connectionResponse } from './mcp-connection-page';
import { accountMcpResponse } from './account-mcp-http';
import { isAccountOverviewEntry } from './account-overview-query';
import { faviconResponse, workspaceAssetResponse } from './workspace-assets';
import { agenticReviewResponse } from './agentic-review-http';
import { studyPath } from './agentic-review-site';
import { modelConnectionResponse } from './model-connection-http';

const cookiePrefix='__Host-';
class RecipientCookies extends CookieSessionStorage<Request,undefined> {
  protected serializeCookie(name:string,value:string,options:CookieOptions,flags?:{expired?:boolean}) {
    return super.serializeCookie(cookiePrefix+name,value,{...options,secure:true},flags);
  }
  async getCookie(request:Request,name:string) {
    const key=cookiePrefix+name+'=';
    const matches=(request.headers.get('Cookie')??'').split(';').map(part=>part.trim()).filter(part=>part.startsWith(key));
    if(matches.length!==1)return null;
    try {return decodeURIComponent(matches[0].slice(key.length));} catch {return null;}
  }
}
const services=new WeakMap<RecipientEnvironment,AuthService<Request,undefined>>();
function serviceFor(env:RecipientEnvironment) {
  let service=services.get(env);
  if(!service){
    const clientId=env.WORKOS_CLIENT_ID;
    if(typeof clientId!=='string' || !/^client_[A-Za-z0-9]{1,100}$/.test(clientId) ||
      typeof env.WORKOS_ISSUER!=='string' || new URL(env.WORKOS_ISSUER).protocol!=='https:' ||
      typeof env.WORKOS_COOKIE_PASSWORD!=='string' || env.WORKOS_COOKIE_PASSWORD.length<32)throw new Error('recipient_auth_configuration');
    const config:AuthKitConfig={clientId,redirectUri:env.APP_ORIGIN+'/auth/callback',
      issuer:env.WORKOS_ISSUER,apiHttps:true,
      cookiePassword:env.WORKOS_COOKIE_PASSWORD,cookieName:'augnes-recipient',cookieMaxAge:86400,cookieSameSite:'lax'};
    const client=new WorkOS({clientId});
    if(client.key)throw new Error('public_client_required');
    service=new AuthService(config,new RecipientCookies(config),client,sessionEncryption);
    services.set(env,service);
  }
  return service;
}
function withCookies(response:Response,bag?:HeadersBag) {
  const cookies=bag?.['Set-Cookie'];
  if(cookies)for(const value of Array.isArray(cookies)?cookies:[cookies])response.headers.append('Set-Cookie',value);
  return response;
}
const headers={'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','Vary':'Cookie',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self'; img-src 'self'; font-src 'self'",
  'X-Content-Type-Options':'nosniff','X-Web-Planning-Response':'1','X-Robots-Tag':'noindex, nofollow'};
function denied(status:number) {
  return Response.json({error:status===503?'signin_unavailable':'access_denied'},{status,headers});
}
function redirect(location:string) {
  return new Response(null,{status:303,headers:{...headers,Location:location}});
}
function entryPath(value:unknown,env:RecipientEnvironment):value is string {
  if(typeof value!=='string')return false;
  if(['/','/projects'].includes(value) || recipientListEntry(value,env) || isAccountOverviewEntry(value,emailApplicantMode(env)))return true;
  const uuidAfter=(prefix:string)=>value.length===prefix.length+36 && value.startsWith(prefix) && UUID.test(value.slice(prefix.length));
  if(uuidAfter('/continue/'))return true;
  if(uuidAfter('/apply/'))return emailApplicantMode(env);
  return betaEnabled(env) && (betaPublicationEntry(value,env) || directoryEnabled(env) && listingProjectId(value)!==null ||
    value==='/file-requests' || uuidAfter('/file-requests?cursor=') ||
    uuidAfter('/participate/') || uuidAfter('/?project='));
}
// Fragments never reach the initial GET. Carry only the two addresses the
// authenticated readers understand, inside the existing sealed PKCE flow.
// The shared reader only accepts a pinned citation within its grant.
const workPrefix='^#work='+UUID.source.slice(1,-1);
const digest=FINGERPRINT.source.slice(1,-1);
const citation='&revision=([1-9][0-9]{0,15})&fingerprint='+digest+'&note='+digest;
const projectLocation=new RegExp(workPrefix+'(?:'+citation+')?$');
const sharedLocation=new RegExp(workPrefix+citation+'$');
function locationPattern(entry:string) {
  return entry.startsWith('/?project=')?projectLocation:entry.startsWith('/continue/')?sharedLocation:undefined;
}
function validLocation(entry:string,fragment:string) {
  const match=locationPattern(entry)?.exec(fragment);
  return !!match && (!match[1] || Number.isSafeInteger(Number(match[1])));
}

const signInHelp = (enabled?:boolean)=>`<details id="sign-in-help"><summary>Sign-in help and beta feedback</summary>
  <p>If your email code hasn't arrived, check the address you entered and your spam folder.
  After an interrupted sign-in, open the home page in the same browser to check your session.
  Once signed in, reopen your original invitation or request.</p>
  <p>If a private invitation still won't open, ask the sender to check the recipient and expiry.</p>
  ${enabled?'<p><a href="/conversations/suggest">Suggest to Augnes</a> privately · <a href="/conversations">My conversations</a></p>':''}
  <p><a href="https://github.com/hynk-studio/augnes/issues" rel="noreferrer">Find or report a beta problem on GitHub</a>.
  <span>Reports are public. Describe the step and what happened. Keep email addresses, codes, private links and files out of your report.</span></p>
</details>`;

type SignInOptions = {
  failureStatus?:400|403;
  conversations?:boolean;
  entry?:Awaited<ReturnType<typeof publicEntry>>;
  story?:StoryActivity;
  pattern?:RegExp;
  help?:string;
  metadata?:string;
  application?:string;
};

function form(title:string,action:string,button:string,options:SignInOptions={}) {
  const {failureStatus,entry,pattern,help,metadata='',application=''}=options;
  const homeLink=failureStatus ? '<p><a href="/">Check your sign-in on the home page</a></p>' : '';
  // A retry needs its Origin header. Keep the callback query out of recovery requests.
  const referrerPolicy=failureStatus ? 'strict-origin' : 'same-origin';
  const nonce=pattern?crypto.randomUUID():null;
  const capture=pattern?`<script nonce="${nonce}">
    document.currentScript.previousElementSibling.addEventListener('formdata',event=>{
      if(${pattern}.test(location.hash))event.formData.set('location',location.hash);
    });
  </script>`:'';
  const loginForm='<form method="post" action="'+action+'"><button class="primary"'+(entry?' data-copy="home.email"':'')+'>'+button+'</button></form>'+capture;
  const alternate=entry ? `<link rel="alternate" type="application/json" href="${publicEntryPath}">` : '';
  const body = entry ? `
    ${introduction(entry,options.story)}
    ${waysToWork(entry)}
    <div class="public-split intro-activities">
      <section><h2 id="activities" tabindex="-1" data-copy="home.more">More activities</h2>
        <p data-copy="home.summary">${entry.description}</p>
        <a class="entry-lounge" href="/explore#lounge">
          <strong data-copy="home.lounge">Try the Lounge</strong><span data-copy="home.activities">Watch two clips, flip a beat or test a claim.</span>
        </a>
      </section>
      ${palmerPlot ? '<div lang="en" dir="ltr">'+palmerCover+'</div>' : ''}
    </div>
    <div lang="en" dir="ltr">${workbench(palmerPlot)}</div>
    <div lang="en" dir="ltr" class="public-split">
      ${otherStudies}
      <section data-entry-copy><h2>Find public work</h2>${exploreSearch(!!entry.directory)}</section>
    </div>
    <div class="public-split entry-choice">
      <section aria-labelledby="invited">
        <h2 id="invited" tabindex="-1" data-copy="home.invitation">Have an invitation?</h2>
        <p data-copy="home.inviteHelp">Sign in with the email on your invitation, then reopen the original link.</p>
        <a href="/connect#files" data-copy="home.fileGuide">File invitation guide for assistants</a>
      </section>
      <section aria-labelledby="private-work" data-entry-copy><h2 id="private-work" tabindex="-1" data-copy="home.private">Open your private work</h2>
        <p>${help}</p>
        ${entry.requester_enrollment ? '<p class="hint">'+entry.requester_enrollment.message+'</p>' : ''}
        ${loginForm}${signInHelp(options.conversations)}
      </section>
    </div>
    ${entry.directory ? `<div class="public-split" data-entry-copy>
      ${browseDirectoryLink}
      ${entry.open_requests ? `<section><h2>Contribution requests</h2><p id="request-status">${entry.open_requests.message}</p>
        <a href="${entry.open_requests.html}" aria-describedby="request-status">View contribution requests</a></section>` : ''}
    </div>` : ''}`
    : `<p class="record-context">${application ? 'Public request' : 'Private workspace'}</p><h1>${title}</h1>
      ${application}
      ${failureStatus ? '<p>Try again with the same email. If you followed a private link, reopen it after signing in.</p>'
        : help ? `<p>${help}</p>` : ''}
      ${homeLink}${loginForm}${signInHelp(options.conversations)}`;
  const mast = entry ? introHeader() : publicHeader({recipient:true, active:'workspace', surface:'account'});
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">${publicMeta}<title>${entry ? 'Augnes · Resume work across people and AI agents' : title + ' · Augnes'}</title>
    ${metadata}${alternate}<link rel="stylesheet" href="/auth/style.css"></head><body class="public-page">
    ${mast}<main id="main" tabindex="-1" class="${entry ? 'public-entry' : 'public-message'}">${body}</main>
    ${publicFooter()}</body></html>`,
    {status:failureStatus??200,headers:{...headers,'Referrer-Policy':referrerPolicy,'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':headers['Content-Security-Policy']+(entry ? homePolicy + introPolicy : accountPolicy)+(nonce ? ` 'nonce-${nonce}'` : ''),
      ...(entry ? {Link:`<${publicEntryPath}>; rel="alternate"; type="application/json"`} : {})}});
}
// Reuse the current public disclosure on the email applicant host. An
// unavailable publication must never block checking an earlier application.
async function applicationContext(path:string,env:RecipientEnvironment) {
  if (!path.startsWith('/apply/') || !emailApplicantMode(env)) return '';
  const view = await readPublicRequest(env,path.slice('/apply/'.length)).catch(()=>null);
  if (!view?.available || view.issuer.authentication === 'registered_agent') return '';
  const {project,title,need} = view.summary;
  return `<section class="application-context" aria-label="Public request details">
    <strong translate="no" dir="auto">${escape(shortText(project))}</strong>
    ${title === project ? '' : `<p translate="no" dir="auto">${escape(shortText(title))}</p>`}
    ${need === title ? '' : `<p translate="no" dir="auto">${escape(shortText(need,240))}</p>`}
    <a href="/public-requests/${escape(view.id)}">Back to request</a>
  </section>`;
}

async function signin(path:string,env:RecipientEnvironment,failureStatus?:400|403) {
  if(failureStatus)return form('This sign-in attempt could not be completed','/auth/login','Start a new sign-in',{failureStatus});
  const heading=path.startsWith('/apply/')?'Sign in to apply or check your application':path.startsWith('/participate/')?'Sign in to open this file request':
    betaEnabled(env)?'Sign in to your workspace':'Sign in to see shared work';
  const recipient={canSignIn:()=>canSignIn(env)};
  const entry=path==='/' ? await publicEntry(env,recipient) : undefined;
  const help=path.startsWith('/conversations')?'Use the same verified email to send private messages and check replies. No project or invitation is required.':path.startsWith('/apply/')
    ? 'Use your own email. No project or invitation is required. To check an earlier offer, use the email you applied with.'
    : path==='/projects' && betaEnabled(env) ? (await enrollmentNotice(env,recipient))?.message
    : emailApplicantMode(env) && (path==='/' || path.startsWith('/account/overview'))
      ? 'Sign in with your own email. To check an application, use the email you applied with and open Account overview.'
    : path==='/' ? 'Use the email for your project or invitation. Project owners can save revisions online.'
    : 'Use the email for your project or invitation. The project owner controls access to private files.';
  return form(heading,path==='/'?'/auth/login':'/auth/login?next='+encodeURIComponent(path),'Sign in with email',{
    conversations:conversationsEnabled(env) && emailApplicantMode(env),entry,pattern:locationPattern(path),help,application:await applicationContext(path,env),
    story:entry ? await storyActivity(env) : undefined,
    metadata:entry ? sharedPageMeta(env,'/',entry.title,entry.description) : '',
  });
}
function verifiedEmail(user:{email?:string;emailVerified?:boolean}|null|undefined) {
  const email=login(user?.email);
  return user?.emailVerified===true && email && email.length<=254 ? email : null;
}
function canSignIn(env:RecipientEnvironment):boolean {
  try {
    serviceFor(env);
    return true;
  } catch {
    return false;
  }
}
async function fetchRecipient(request:Request,bindings:RecipientEnvironment):Promise<Response> {
  const url=new URL(request.url),path=url.pathname;
  if(url.protocol!=='https:' || request.headers.has('x-web-planning-local-owner'))return denied(403);
  const env=recipientEnvironmentForOrigin(bindings,url.origin);
  if(!env)return denied(403);
  if(!sharedHomeEnabled(env))return denied(503);
  const modelSettings=modelConnectionResponse(request,url,env,true,{recipient:true});
  if(modelSettings)return modelSettings;
  const researchAgent=await agenticReviewResponse(request,url,env);
  if(researchAgent)return researchAgent;
  const recipient={canSignIn:()=>canSignIn(env)};
  const origin=request.headers.get('Origin');
  if(origin!==null && origin!==env.APP_ORIGIN) {
    // Manifest discovery reads the public entry HTML with a caller Origin.
    // Return only that document, without granting browser CORS or entering a session.
    if(path!==studyPath || url.search || (request.method!=='GET' && request.method!=='HEAD') ||
      ['Cookie','Authorization','x-web-planning-project'].some(name=>request.headers.has(name)))return denied(403);
    return await researchResponse(request,url,env,recipient) ?? denied(403);
  }
  if(path==='/favicon.ico')return faviconResponse(request,url,env.APP_ORIGIN);
  const asset=workspaceAssetResponse(request,url,env.APP_ORIGIN);
  if(asset)return asset;
  const participant = await participantMcpResponse(request, env, url);
  if (participant) return participant;
  const account = await accountMcpResponse(request, env, url);
  if (account) return account;
  const key = await agentKeyResponse(request, env, url);
  if (key) return key;
  const control = await agentControlResponse(request, env, url);
  if (control) return control;
  const projects = await agentProjectsResponse(request, env, url);
  if (projects) return projects;
  const lounge=await loungeResponse(request,env,url);
  if(lounge)return lounge;
  const news=await newsWatchAgentResponse(request,env,url);
  if(news)return news;
  const conversation=await agentConversationResponse(request,env,url);
  if(conversation)return conversation;
  const agent = await agentOfferResponse(request, env, url);
  if (agent) return agent;
  const publicRead=await researchResponse(request,url,env,recipient)
    ?? await directoryResponse(request,env,url,recipient);
  if(publicRead) return publicRead;
  const service=serviceFor(env);
  if(path==='/auth/login' || path==='/auth/logout'){
    if(path==='/auth/logout' && request.method==='GET' && !url.search)return form('Sign out of Augnes','/auth/logout','Sign out');
    if(request.method!=='POST' || origin!==env.APP_ORIGIN)return denied(403);
    if(path==='/auth/login'){
      const next=url.searchParams.get('next')??'/';
      if(!entryPath(next,env) || [...url.searchParams.keys()].some(k=>k!=='next') || url.searchParams.getAll('next').length>1)return denied(400);
      let fragment:string|undefined;
      const body=request.body?await requestText(request,512).catch(()=>null):'';
      if(body===null)return denied(400);
      if(body){
        if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return denied(400);
        const fields=new URLSearchParams(body);
        const value=fields.get('location');
        if(fields.size!==1 || !value || !validLocation(next,value))return denied(400);
        fragment=value;
      }
      const flow=await service.createSignIn(undefined,{returnPathname:next,state:fragment});
      const response=withCookies(redirect(flow.url),flow.headers);
      const names=(request.headers.get('Cookie')??'').split(';').map(part=>part.trim().split('=',1)[0])
        .filter(name=>name.startsWith(cookiePrefix)).map(name=>name.slice(cookiePrefix.length));
      for(const cookieName of selectStalePKCEVerifierCookieNames(names,{keep:flow.cookieName})){
        withCookies(response,(await service.clearPendingVerifierByName(undefined,{cookieName})).headers);
      }
      return response;
    }
    if(url.search)return denied(400);
    const {auth}=await service.withAuth(request);
    if(auth.user){
      const end=await service.signOut(auth.sessionId,{returnTo:env.APP_ORIGIN+'/'});
      return withCookies(redirect(end.logoutUrl),end.headers);
    }
    return withCookies(redirect('/'),(await service.clearSession(undefined)).headers);
  }
  if(path==='/auth/callback'){
    if(request.method!=='GET')return denied(405);
    const code=url.searchParams.get('code'),state=url.searchParams.get('state');
    if(!code || !state || code.length>2048 || state.length>4096 || ['code','state'].some(k=>url.searchParams.getAll(k).length!==1))return signin('/',env,400);
    try {
      const result=await service.handleCallback(request,undefined,{code,state});
      const email=verifiedEmail(result.authResponse.user);
      if(!email || result.authResponse.impersonator){
        const response=withCookies(await signin('/',env,403),(await service.clearSession(undefined)).headers);
        return withCookies(response,(await service.clearPendingVerifier(undefined,{state})).headers);
      }
      // This is a navigation hint only. Re-enter through the usual project or
      // grant authorization and exact work/revision checks after the redirect.
      const entry=entryPath(result.returnPathname,env)?result.returnPathname:'/';
      const destination=result.state && validLocation(entry,result.state)?entry+result.state:entry;
      const response=withCookies(redirect(destination),result.headers);
      return destination==='/'?response:rememberWorkspaceVisit(response,workspaceVisitCookie(request,env,hash(email)));
    } catch {
      return withCookies(await signin('/',env,400),(await service.clearPendingVerifier(undefined,{state})).headers);
    }
  }
  const {auth,refreshedSessionData}=await service.withAuth(request);
  const email=verifiedEmail(auth.user);
  if(!auth.user || !email || auth.impersonator || auth.claims.sub!==auth.user.id ||
    auth.claims.iss!==env.WORKOS_ISSUER){
    const requestedEntry=path+url.search;
    if (!auth.user && requestedEntry==='/' && (request.method==='GET' || request.method==='HEAD')) {
      const home=searchablePage(await signin('/',env),env,url);
      return request.method==='HEAD' ? new Response(null,{headers:home.headers}) : home;
    }
    if(request.method==='GET' && entryPath(requestedEntry,env))return signin(requestedEntry,env);
    // Keep the same refusal and avoid suggesting whether a private resource exists.
    if (isDocumentRequest(request) && !path.endsWith('.json') &&
        !/^\/(api|mcp|auth|\.well-known|assets)(\/|$)/.test(path))
      return new Response(publicErrorPage(401, true, 'account'), {status:401, headers:{...headers,'Content-Type':'text/html; charset=utf-8',
        'Content-Security-Policy':headers['Content-Security-Policy']+accountPolicy}});
    return denied(401);
  }
  const result=path===mcpConnectionsPath
    ? await connectionResponse(request,env,url,{id:auth.user.id,email,sessionId:auth.sessionId},headers)
    : await handle(request,env,{ingress:'public-recipient',login:email,sessionId:auth.sessionId});
  return refreshedSessionData?withCookies(result,(await service.saveSession(undefined,refreshedSessionData)).headers):result;
}
export default {
  async fetch(request:Request,env:RecipientEnvironment) {
    try {return await fetchRecipient(request,env);} catch {return denied(503);}
  }
};
