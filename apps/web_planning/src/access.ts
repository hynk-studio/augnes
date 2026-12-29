import { loungeEntry } from './lounge-routes';
import type { AgentAuthority } from './agent-connection';
import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { binding, canonical, exact, fail, FINGERPRINT, hash, UUID, type Binding, type Scope } from "./contract";
import { boundedDatabase, type Database, type Store } from "./store";
import { HISTORY_FILES, LEGACY_HISTORY_FILES } from "./files";
import { betaEnabled, betaEnrollment, betaProjectBindings } from "./beta-enrollment";
import type { AgenticInferenceEnvironment } from "./agentic-review-inference";
import { httpsOrigin } from './recipient-origins';
import { isAccountOverviewEntry } from './account-overview-query';
export interface Environment extends AgenticInferenceEnvironment {
  DB: Database; APP_ORIGIN: string; OWNER_EMAIL: string; WORKSPACE_ID: string;
  PROJECT_ID: string; PROJECT_NAME?: string; AUTHOR_REF: string; REQUEST_SECRET: string;
  SITES_INGRESS_MODE?: string; RECONSTRUCTION_MODE?: string; PARTICIPATION_MODE?: string;
  PROJECT_ENTRY_MODE?: string; PROJECT_ADMITTED_EMAILS?: string; PUBLIC_REQUEST_MODE?: string; REQUEST_APPLICATION_MODE?: string;
  PUBLIC_SUCCESSION_MODE?: string; PUBLIC_RECIPIENT_ORIGIN?: string; PUBLIC_RECIPIENT_LEGACY_ORIGIN?: string;
  PUBLIC_BETA_MODE?: string; BETA_ENROLLMENT?: string; BETA_AUTHOR_LIMIT?: string;
  PUBLIC_SEARCH_ORIGIN?: string; PUBLIC_SEARCH_PROJECTS?: string;
  PUBLIC_PROJECT_DIRECTORY_MODE?: string; PUBLIC_PROJECT_REQUEST_ORIGIN?: string;
  WORKOS_AGENT_ISSUER?: string; BETA_AGENT_REGISTRATION?: string; BETA_AGENT_INTAKE?: string;
  BETA_AGENT_KEY_POLICY?: string; BETA_AGENT_KEY_TRIAL?: string; BETA_AGENT_KEY_CONTROL?: string; AGENT_KEY_EXCHANGES?: Database;
  BETA_AGENT_COLLABORATION?: string;
  AGENT_WATCH_SUPPORT?: string; AGENT_WATCH_REVIEW?: string;
  AGENT_WATCH_CODE?: string; AGENT_WATCH_CODE_REVIEW?: string;
  AGENT_WATCH_CHAT?: string; AGENT_WATCH_CHAT_REVIEW?: string;
  AGENT_WATCH_BTOS?: string; AGENT_WATCH_BTOS_REVIEW?: string;
  AGENT_WATCH_MODELS?: string; AGENT_WATCH_MODELS_REVIEW?: string;
  AGENT_WATCH_KOREA?: string; AGENT_WATCH_KOREA_REVIEW?: string;
  AGENT_WATCH_TOPICS?: string; AGENT_WATCH_TOPICS_REVIEW?: string;
  NEWS_WATCH_INBOX?: string; NEWS_WATCH_REVIEWERS?: string;
  LOUNGE_TALK?: string; LOUNGE_DB?: Database;
  BETA_CONVERSATIONS?: string; BETA_CONVERSATION_KEY?: string;
  BETA_AGENT_CONTROL?: string; WORKOS_AGENT_TARGET_ISSUER?: string;
  BETA_AGENT_RESEARCH?: string; BETA_AGENT_PROJECTS?: string; BETA_AGENT_SUCCESSION?: string;
  ACCOUNT_MCP_MODE?: string; WORKOS_ACCOUNT_MCP_ISSUER?: string; WORKOS_ACCOUNT_MCP_CLIENT_ID?: string;
  WORKOS_ACCOUNT_MCP_CLIENTS?: string; WORKOS_PARTICIPANT_MCP_CLIENTS?: string;
  PARTICIPANT_MCP_MODE?: string; WORKOS_PARTICIPANT_MCP_ISSUER?: string; WORKOS_PARTICIPANT_MCP_CLIENT_ID?: string;
  AGENTIC_REVIEW_PEER_URL?: string;
  MODEL_CONNECTION_ORIGINS?: string;
}
export type Principal = { login: string | null; localFixture?: true; ingress?: "sites" | "cloudflare-access" | "public-recipient"; sessionId?: string };
export function participantToolSession(env:Environment, principal:Principal, grantId:string):string|null {
  if(principal.ingress!=='public-recipient' || !principal.sessionId)return null;
  return createHmac('sha256',env.REQUEST_SECRET).update(JSON.stringify(['participant-read-tools.v1',env.APP_ORIGIN,grantId,principal.sessionId])).digest('hex');
}
export type Access = Store & { env: Environment; local: boolean; signout: string; recipientHash?: string;
  principalHash: string; ownerHash?: string; projectEntry?: true; projectName?: string; continuationWork?: string | null; successorId?: string;
  betaAuthor?: true; betaPortfolio?: true; betaProject?: true; lifecycle?: true; publicParticipant?: true };
export interface Ticket { kind: "save"; workspace_id: string; project_id: string; author_ref: string;
  work_id: string; request_key: string; expected: Binding; expires: number; payload_fingerprint?: string; draft_fingerprint?: string }
const loginPattern = /^[^\s,@]+@[^\s,@]+\.[^\s,@]+$/;
export function login(value: unknown): string | null { return typeof value==="string" && loginPattern.test(value) ? value.toLowerCase() : null; }
export function signoutPath(principal:Principal) {
  if(principal.ingress==='public-recipient')return '/auth/logout';
  return principal.ingress==='cloudflare-access'?'/cdn-cgi/access/logout':'/signout-with-chatgpt';
}
export function sitesPrincipal(request: Request, env: Environment): Principal {
  // This is a platform trust contract, not header-based standalone authentication.
  // Leave disabled until the Sites deployment proves overwrite + no backend bypass.
  if (env.SITES_INGRESS_MODE !== "verified-private-sites" || !env.APP_ORIGIN?.startsWith("https://")) return {login:null};
  return {login:login(request.headers.get("oai-authenticated-user-email")),ingress:"sites"};
}
export function workspaceConfigured(env:Environment):boolean {
  return !!login(env.OWNER_EMAIL) && UUID.test(env.WORKSPACE_ID) && UUID.test(env.PROJECT_ID) &&
    UUID.test(env.AUTHOR_REF) && typeof env.REQUEST_SECRET==='string' && env.REQUEST_SECRET.length>=32;
}
export function projectEntryEnabled(env:Environment) { return env.PROJECT_ENTRY_MODE==='admitted-private-v1'; }
export const mcpConnectionsPath = '/account/connections';
export function mcpConnectionsEnabled(env:Environment) {
  return env.ACCOUNT_MCP_MODE==='workos-overview-read-v1' ||
    env.PARTICIPANT_MCP_MODE==='workos-request-review-v1' || env.PARTICIPANT_MCP_MODE==='workos-return-read-v1';
}
export function sharedHomeEnabled(env:Environment) {
  return projectEntryEnabled(env) && env.PUBLIC_SUCCESSION_MODE==='verified-email-home-v1';
}

// An Access-only reviewer does not need to publish or browse listings.
export function operatorInboxEnabled(env:Environment) {
  return env.BETA_CONVERSATIONS==='private-v1' && sharedHomeEnabled(env) && workspaceConfigured(env);
}
export function conversationsEnabled(env:Environment) {
  return operatorInboxEnabled(env) && directoryEnabled(env);
}
export function noteProject(path:string) {
  const id=path.startsWith('/project-notes/')?path.slice('/project-notes/'.length):'';
  return UUID.test(id)?id:null;
}
export function noteDestination(path:string) {
  const parts=path.split('/');
  if(parts.length!==5 || !path.startsWith('/conversations/note/') || !UUID.test(parts[3]) ||
    !/^[1-9]\d{0,15}$/.test(parts[4]) || !Number.isSafeInteger(Number(parts[4])))return null;
  return {listing_id:parts[3],revision:Number(parts[4])};
}

// The sign-in return and the subsequent cross-site document navigation must
// admit the same list links. A cursor only positions the signed-in user's list.
export function recipientListEntry(path:string,env:Environment) {
  if ((env.NEWS_WATCH_INBOX==='review-v1' || env.NEWS_WATCH_INBOX==='read-only-v1') && emailApplicantMode(env) &&
      (path==='/news-watch/inbox' || (path.startsWith('/news-watch/inbox?id=') && UUID.test(path.slice('/news-watch/inbox?id='.length))))) return true;
  if(loungeEntry(path,env) && emailApplicantMode(env))return true;
  if(conversationsEnabled(env) && emailApplicantMode(env) && (path==='/conversations' || path==='/conversations/suggest' ||
    noteProject(path) || noteDestination(path) || path==='/conversations?unread=1' ||
    ['/conversations?cursor=','/conversations?unread=1&cursor='].some(prefix=>path.startsWith(prefix) && UUID.test(path.slice(prefix.length)))))return true;
  if(path==='/shared-work')return true;
  const shared='/shared-work?cursor=';
  if(path.startsWith(shared))return UUID.test(path.slice(shared.length));
  if(!mcpConnectionsEnabled(env))return false;
  if(path===mcpConnectionsPath)return true;
  const connections=mcpConnectionsPath+'?cursor=';
  if(!path.startsWith(connections))return false;
  return FINGERPRINT.test(path.slice(connections.length).replace(/^sha256%3[aA]/,'sha256:'));
}

export async function requireSharedHomeSchema(db:Database) {
  const ready=await db.prepare(`SELECT 1 FROM web_planning_schema WHERE version IN (6,7) AND EXISTS
    (SELECT 1 FROM sqlite_master WHERE type='index' AND name='web_planning_continuation_recipient')`).first();
  if(!ready)fail('shared_home_migration_required',503);
}
function projectAuthorAdmitted(env:Environment,email:string,refuse:(reason:string,code:string,status:number)=>never) {
  let admitted:unknown;
  try { admitted=JSON.parse(env.PROJECT_ADMITTED_EMAILS??'[]'); }
  catch { return refuse('admission_configuration','workspace_not_configured',503); }
  if(!Array.isArray(admitted)||admitted.length>100||admitted.some(value=>!login(value)))refuse('admission_configuration','workspace_not_configured',503);
  return email===login(env.OWNER_EMAIL)||admitted.some(value=>login(value)===email);
}
export function listingSelection(path:string):{project:string;work:string;publication:string}|null {
  const parts=path.split('/');
  if(parts.length!==6 || parts[0]!=='' || parts[1]!=='project-listing' || parts[3]!=='request' ||
    !UUID.test(parts[2]) || !UUID.test(parts[4]) || !UUID.test(parts[5])) return null;
  return {project:parts[2],work:parts[4],publication:parts[5]};
}
export function listingProjectId(path:string):string|null {
  const prefix='/project-listing/';
  const id=path.startsWith(prefix)?path.slice(prefix.length):'';
  return UUID.test(id)?id:listingSelection(path)?.project??null;
}
export function selectedProject(request:Request):string|null {
  const url=new URL(request.url),management=url.pathname.match(/^\/(?:delegations|publications)\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/);
  const query=management?.[1]??listingProjectId(url.pathname)??noteProject(url.pathname)??(url.pathname==='/'?url.searchParams.get('project'):null),header=request.headers.get('x-web-planning-project');
  if(url.pathname==='/' && url.search && (url.searchParams.getAll('project').length!==1 || [...url.searchParams.keys()].some(k=>k!=='project')) ||
    query!==null && header!==null && query!==header || [query,header].some(v=>v!==null&&!UUID.test(v)))fail('scope_denied',403);
  return header??query;
}
const emailApplicationMode='verified-email-applicant-v1';
function applicationFeatures(env:Environment) {
  return env.PUBLIC_REQUEST_MODE==='selected-public-request-v1' && env.PARTICIPATION_MODE==='verified-recipient-v1';
}
export function emailApplicantMode(env:Environment):boolean {
  return env.REQUEST_APPLICATION_MODE===emailApplicationMode && applicationFeatures(env) &&
    betaEnabled(env) && sharedHomeEnabled(env) && env.PUBLIC_RECIPIENT_ORIGIN===env.APP_ORIGIN &&
    env.PUBLIC_PROJECT_REQUEST_ORIGIN===env.APP_ORIGIN && httpsOrigin(env.APP_ORIGIN)!==null;
}
export function applicationMode(env:Environment):boolean {
  return env.REQUEST_APPLICATION_MODE==='verified-applicant-v1' && applicationFeatures(env) || emailApplicantMode(env);
}

export function directoryEnabled(env:Environment) {
  return env.PUBLIC_PROJECT_DIRECTORY_MODE==='owner-listed-v1';
}
export function requestOrigin(env:Environment):string|null {
  if(env.REQUEST_APPLICATION_MODE===emailApplicationMode)return emailApplicantMode(env)?env.APP_ORIGIN:null;
  return env.PUBLIC_PROJECT_REQUEST_ORIGIN===env.APP_ORIGIN ? null : httpsOrigin(env.PUBLIC_PROJECT_REQUEST_ORIGIN);
}
export function openRequestEnabled(env:Environment,publicRecipient:boolean) {
  return directoryEnabled(env) && applicationMode(env) && (!publicRecipient || requestOrigin(env)!==null);
}

// This context cannot be passed to a private work, project, or recipient reader.
export interface ApplicationSubject {
  DB:Database; env:Environment; login:string; principalHash:string; publicationId:string;
  agent?: AgentAuthority & {registrationAtOffer?:string};
}
export type ApplicantAccess = ApplicationSubject & {local:boolean; signout:string};

function authenticateRequest(request:Request,env:Environment,principal:Principal,entry:boolean) {
  const url=new URL(request.url);
  // One fixed classification per refused entry; never serialize a request,
  // identity, environment value, or exception into production logs.
  function refuse(reason:string,code:string,status:number):never {
    if(entry && !principal.localFixture) console.warn(JSON.stringify({event:'web_planning_entry_refused',reason}));
    return fail(code,status);
  }
  let origin: URL;
  try { origin=new URL(env.APP_ORIGIN); } catch { refuse('configuration_origin','workspace_not_configured',503); }
  if (origin.origin!==env.APP_ORIGIN || !workspaceConfigured(env)) refuse('configuration','workspace_not_configured',503);
  if(url.origin!==env.APP_ORIGIN) refuse('request_origin','same_origin_required',403);
  const requestOrigin=request.headers.get('origin');
  if(requestOrigin!==null && requestOrigin!==env.APP_ORIGIN) refuse('origin_header','same_origin_required',403);
  // Sign-in returns and external links can be cross-site navigations. Only the
  // exact entry page gets this exception, never APIs, subresources or frames.
  const navigation=entry && request.headers.get('sec-fetch-mode')==='navigate' && request.headers.get('sec-fetch-dest')==='document';
  if (["cross-site","same-site"].includes(request.headers.get("sec-fetch-site")??"") && !navigation) refuse('fetch_metadata','same_origin_required',403);
  if (!principal.localFixture && (origin.protocol!=="https:" || request.headers.has("x-web-planning-local-owner"))) refuse('untrusted_transport_or_local_identity','access_denied',403);
  if (!login(principal.login)) refuse(principal.ingress==='cloudflare-access'?'access_identity_unavailable':env.SITES_INGRESS_MODE!=='verified-private-sites'?'ingress_disabled':
    request.headers.has('oai-authenticated-user-email')?'identity_invalid':'identity_absent','access_denied',403);
  return refuse;
}

export function authorizeApplicant(request:Request,env:Environment,principal:Principal,publicationId:string):ApplicantAccess {
  const emailHost=principal.ingress==='public-recipient';
  if(!applicationMode(env) || emailApplicantMode(env)!==emailHost || emailHost&&principal.localFixture || !UUID.test(publicationId))
    fail('application_unavailable',404);
  const url=new URL(request.url);
  const entry=request.method==='GET' && url.pathname==='/apply/'+publicationId && !url.search;
  authenticateRequest(request,env,principal,entry);
  const email=login(principal.login);
  if(!email || email.length>254 || (!principal.localFixture && !principal.ingress) ||
    url.search || request.headers.has('x-web-planning-project')) fail('access_denied',403);
  const DB=boundedDatabase(env.DB);
  return {DB,env:{...env,DB},publicationId,login:email,principalHash:hash(email),local:!!principal.localFixture,
    signout:signoutPath(principal)};
}
// A home can list grants for one verified email. It carries no work or project write scope.
export function authorizeSharedHome(request:Request,env:Environment,principal:Principal) {
  if(!sharedHomeEnabled(env))fail('not_found',404);
  const url=new URL(request.url);
  const fileRequests=principal.ingress==='public-recipient' && betaEnabled(env) && url.pathname==='/file-requests'
    && (!url.search || url.searchParams.size===1 && UUID.test(url.searchParams.get('cursor')??''));
  const entry=request.method==='GET' && ((!url.search && ['/', '/projects', '/shared-work'].includes(url.pathname)) || fileRequests ||
    (principal.ingress==='public-recipient' && recipientListEntry(url.pathname+url.search,env)) ||
    isAccountOverviewEntry(url.pathname+url.search,principal.ingress==='public-recipient' && emailApplicantMode(env)));
  const refuse=authenticateRequest(request,env,principal,entry);
  const email=login(principal.login);
  if(!email || email.length>254 || (!principal.localFixture&&!principal.ingress) || request.headers.has('x-web-planning-project'))fail('access_denied',403);
  return {DB:boundedDatabase(env.DB),env,principalHash:hash(email),mayManageProjects:principal.ingress!=='public-recipient' && projectAuthorAdmitted(env,email,refuse),
    signout:signoutPath(principal)};
}
export type SharedHomeAccess=ReturnType<typeof authorizeSharedHome>;

export async function authorize(request: Request, env: Environment, principal: Principal, participant?:string, projectEntry=false, successor?:string): Promise<Access> {
  env={...env,DB:boundedDatabase(env.DB)};
  const url=new URL(request.url);
  const multi=projectEntryEnabled(env);
  const projectNavigation=url.searchParams.getAll('project').length===1 && [...url.searchParams.keys()].every(k=>k==='project') &&
    UUID.test(url.searchParams.get('project')??'') && (!request.headers.has('x-web-planning-project') || request.headers.get('x-web-planning-project')===url.searchParams.get('project'));
  const listingEntry=multi && !url.search && (listingProjectId(url.pathname)!==null || conversationsEnabled(env) && noteProject(url.pathname)!==null);
  const overviewEntry=projectEntry && multi && isAccountOverviewEntry(url.pathname+url.search,
    principal.ingress==='public-recipient' && emailApplicantMode(env));
  const entry=request.method==='GET' && (listingEntry || overviewEntry || (url.pathname==='/' && (!url.search || projectNavigation)) || (multi&&url.pathname==='/projects'&&!url.search) || (multi&&/^\/delegations\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(url.pathname)&&!url.search) || (env.PUBLIC_REQUEST_MODE==='selected-public-request-v1'&&/^\/publications\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(url.pathname)&&!url.search) || (multi&&successor&&url.pathname==='/continue/'+successor&&!url.search) || (participant && /^\/participate\/[a-f0-9-]{36}$/.test(url.pathname)&&!url.search));
  const refuse:(reason:string,code:string,status:number)=>never=authenticateRequest(request,env,principal,Boolean(entry));
  const selection=selectedProject(request);
  let publicAuthor = false;
  if(principal.ingress==='public-recipient'){
    if(!sharedHomeEnabled(env))refuse('recipient_scope','access_denied',403);
    await requireSharedHomeSchema(env.DB);
    if(successor){
      if(participant || projectEntry)refuse('recipient_scope','access_denied',403);
    }else if(participant){
      if(!betaEnabled(env) || env.PARTICIPATION_MODE!=='verified-recipient-v1' || projectEntry)refuse('recipient_scope','access_denied',403);
    }else{
      if(!betaEnabled(env))refuse('recipient_scope','access_denied',403);
      if(projectEntry){
        const member=await betaEnrollment(env,env.DB,hash(login(principal.login)!));
        if(member.status!=='enrolled')refuse('project_scope','access_denied',403);
      }else if(!selection || selection===env.PROJECT_ID)
        refuse('project_scope','access_denied',403);
      publicAuthor=true;
    }
  }else if(participant){if(!principal.localFixture&&!principal.ingress)refuse('ingress_unverified','access_denied',403);if(env.PARTICIPATION_MODE!=='verified-recipient-v1')refuse('participation_disabled','access_denied',403);}
  else if(multi){
    if(!principal.localFixture&&!principal.ingress)refuse('ingress_unverified','access_denied',403);
    const email=login(principal.login)!;
    if(!projectAuthorAdmitted(env,email,refuse)){
      if(!successor || !sharedHomeEnabled(env) || email.length>254)refuse('principal_not_admitted','access_denied',403);
      await requireSharedHomeSchema(env.DB);
    }
  } else if (login(principal.login)!==login(env.OWNER_EMAIL)) refuse('owner_mismatch','access_denied',403);
  // The file migration is additive at schema 6. Observe the actual quota
  // owner with the existing schema read, including during a staged upgrade.
  // Check all three capabilities in one catalog scan per request. Refuse
  // both an absent history guard and two conflicting history guards.
  const schema=await env.DB.prepare(`SELECT version,revision_sql,parts,
      CASE WHEN quota_count=1 THEN quota END AS quota
    FROM web_planning_schema CROSS JOIN (
      SELECT max(sql) FILTER (WHERE type='table' AND name='web_planning_revision') AS revision_sql,
        count(*) FILTER (WHERE type='table' AND name='web_planning_file_part'
          AND instr(sql,'web_planning_part_ordinal')>0) AS parts,
        count(*) FILTER (WHERE type='trigger') AS quota_count,
        max(name) FILTER (WHERE type='trigger') AS quota
      FROM sqlite_master WHERE (type='table' AND name IN ('web_planning_revision','web_planning_file_part'))
        OR (type='trigger' AND tbl_name='web_planning_file'
          AND name IN ('web_planning_file_quota','web_planning_file_inventory_quota')))`).all<{version:number;revision_sql:string;parts:number;quota:string|null}>();
  if (schema.results.length!==1 || !schema.results[0].quota || ![4,5,6,7].includes(schema.results[0].version) ||
      multi&&![5,6,7].includes(schema.results[0].version) || schema.results[0].parts!==1 ||
      !schema.results[0].revision_sql?.includes('web_planning_revision_positive')) refuse('schema','incompatible_schema',503);
  const fileHistoryLimit: typeof HISTORY_FILES | typeof LEGACY_HISTORY_FILES =
    schema.results[0].quota==="web_planning_file_inventory_quota" ? HISTORY_FILES : LEGACY_HISTORY_FILES;
  const common={DB:env.DB,...(schema.results[0].version===7?{lifecycle:true as const}:{}),fileHistoryLimit,historyRead:{rows:0,bytes:0},env,local:principal.localFixture===true,principalHash:hash(login(principal.login)!),
    signout:signoutPath(principal),...(publicAuthor?{betaAuthor:true as const}:{})};
  if(projectEntry){
    if(!multi)refuse('entry_disabled','access_denied',403);
    // A private owner may also hold a public beta membership. This controls
    // visibility of its meter only, never admission or the creation route.
    const portfolio=common.lifecycle && !publicAuthor && await env.DB.prepare(
      'SELECT 1 FROM web_planning_beta_author WHERE workspace_id=? AND principal_hash=?')
      .bind(env.WORKSPACE_ID,common.principalHash).first();
    return {...common,workspace_id:env.WORKSPACE_ID,project_id:env.PROJECT_ID,author_ref:env.AUTHOR_REF,projectEntry:true,
      ...(portfolio?{betaPortfolio:true as const}:{})};
  }
  if(successor){
    if(!multi||![6,7].includes(schema.results[0].version)||!UUID.test(successor))fail('continuation_unavailable',403);
    const row=await env.DB.prepare(`SELECT w.*,g.work_id FROM web_planning_workspace w JOIN web_planning_continuation g
      ON g.workspace_id=w.workspace_id AND g.project_id=w.project_id AND g.issuer_hash=w.owner_login_hash
      WHERE g.grant_id=? AND g.recipient_hash=? AND g.workspace_id=?`).bind(successor,common.principalHash,env.WORKSPACE_ID).first<Record<string,any>>();
    if(!row||selection&&selection!==row.project_id)fail('continuation_unavailable',403);
    if(row.singleton===1&&(row.project_id!==env.PROJECT_ID||row.author_ref!==env.AUTHOR_REF||row.owner_login_hash!==hash(login(env.OWNER_EMAIL)!)))fail('workspace_mapping_mismatch',403);
    return {...common,workspace_id:row.workspace_id,project_id:row.project_id,author_ref:row.author_ref,
      ownerHash:row.owner_login_hash,recipientHash:common.principalHash,successorId:successor,continuationWork:row.work_id};
  }
  const betaWorkspace=principal.ingress==='public-recipient' ? `AND w.singleton<>1 AND EXISTS (
    SELECT 1 FROM ${await betaProjectBindings(env.DB)} b WHERE b.workspace_id=w.workspace_id
      AND b.project_id=w.project_id AND b.principal_hash=w.owner_login_hash)` : '';
  if(participant){
    if(!UUID.test(participant))fail('participation_unavailable',403);
    const publicGrant=principal.ingress==='public-recipient';
    const {results}=await env.DB.prepare(`SELECT w.* FROM web_planning_workspace w JOIN web_planning_participation g
      ON g.workspace_id=w.workspace_id AND g.project_id=w.project_id WHERE g.grant_id=? AND g.recipient_hash=?
      ${betaWorkspace} LIMIT 2`)
      .bind(participant,common.principalHash).all<Record<string,any>>();
    if(results.length!==1 || results[0].workspace_id!==env.WORKSPACE_ID || !multi && results[0].project_id!==env.PROJECT_ID ||
      selection && selection!==results[0].project_id)fail('participation_unavailable',403);
    const row=results[0];
    if(row.singleton!==1)return {...common,workspace_id:row.workspace_id,project_id:row.project_id,author_ref:row.author_ref,ownerHash:row.owner_login_hash,
      recipientHash:common.principalHash,...(publicGrant?{publicParticipant:true as const}:{})};
  }
  if(multi && selection && selection!==env.PROJECT_ID){
    const row=await env.DB.prepare(`SELECT w.*${common.lifecycle ? `,EXISTS(
        SELECT 1 FROM web_planning_beta_projects p WHERE p.workspace_id=w.workspace_id
          AND p.project_id=w.project_id AND p.principal_hash=w.owner_login_hash) AS beta_project` : ''}
      FROM web_planning_workspace w
      WHERE w.workspace_id=? AND w.project_id=? AND w.owner_login_hash=? ${betaWorkspace}`)
      .bind(env.WORKSPACE_ID,selection,common.principalHash).first<Record<string,any>>();
    if(!row)refuse('project_scope','access_denied',403);
    return {...common,workspace_id:row.workspace_id,project_id:row.project_id,author_ref:row.author_ref,ownerHash:row.owner_login_hash,
      projectName:row.name,continuationWork:row.continuation_work_id,...(row.beta_project?{betaProject:true as const}:{})};
  }
  if(!participant && (selection&&selection!==env.PROJECT_ID || login(principal.login)!==login(env.OWNER_EMAIL)))refuse('project_scope','access_denied',403);
  let owners=await env.DB.prepare("SELECT singleton,workspace_id,project_id,author_ref,owner_login_hash FROM web_planning_workspace WHERE singleton=1").all<Record<string,unknown>>();
  const expected={ singleton:1, workspace_id:env.WORKSPACE_ID, project_id:env.PROJECT_ID,
    author_ref:env.AUTHOR_REF, owner_login_hash:hash(login(env.OWNER_EMAIL)!) };
  // A normal authenticated owner page may initialize an empty hosted store.
  // Never trust a first visitor, local fixture, setup URL, or changed config to
  // choose/repair ownership. The single statement settles concurrent requests;
  // an exact reread admits only the configured mapping (including a race winner).
  if(owners.results.length===0 && !participant && !principal.localFixture &&
    principal.ingress && request.method==='GET' && url.pathname==='/' && (!url.search || selection===env.PROJECT_ID)) {
    await env.DB.prepare(`INSERT INTO web_planning_workspace(singleton,workspace_id,project_id,author_ref,owner_login_hash)
      SELECT 1,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM web_planning_workspace WHERE singleton=1)
        AND NOT EXISTS(SELECT 1 FROM web_planning_revision WHERE workspace_id=? AND project_id=?)
        AND NOT EXISTS(SELECT 1 FROM web_planning_erased WHERE workspace_id=? AND project_id=?)
        AND (SELECT count(*) FROM web_planning_schema)=1
        AND EXISTS(SELECT 1 FROM web_planning_schema WHERE version IN (4,5,6,7))
        AND NOT EXISTS(SELECT 1 FROM web_planning_file WHERE workspace_id=? AND project_id=?)
      ON CONFLICT DO NOTHING`)
      .bind(expected.workspace_id,expected.project_id,expected.author_ref,expected.owner_login_hash,...Array(3).fill([expected.workspace_id,expected.project_id]).flat()).run();
    owners=await env.DB.prepare("SELECT singleton,workspace_id,project_id,author_ref,owner_login_hash FROM web_planning_workspace WHERE singleton=1").all<Record<string,unknown>>();
  }
  if(owners.results.length!==1 || canonical(owners.results[0])!==canonical(expected)) refuse(
    owners.results.length===0?'mapping_absent':'mapping_mismatch','workspace_mapping_mismatch',403);
  return {...common,workspace_id:env.WORKSPACE_ID,project_id:env.PROJECT_ID,author_ref:env.AUTHOR_REF,ownerHash:expected.owner_login_hash,
    projectName:env.PROJECT_NAME,...(participant?{recipientHash:common.principalHash}:{})};
}
export function seal(access: Pick<Access,"env">, material: unknown): string {
  const text=Buffer.from(canonical(material)).toString("base64url");
  return text+"."+createHmac("sha256",access.env.REQUEST_SECRET).update(text).digest("base64url");
}
export function unseal(access: Pick<Access,"env">, value: unknown): Record<string,any> {
  if(typeof value!=="string" || value.length>2500 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) fail("invalid_request_binding",403);
  const [data,sig]=value.split(".");
  const expected=createHmac("sha256",access.env.REQUEST_SECRET).update(data).digest();
  const actual=Buffer.from(sig,"base64url");
  if(actual.length!==expected.length || !timingSafeEqual(actual,expected)) fail("invalid_request_binding",403);
  try { return JSON.parse(Buffer.from(data,"base64url").toString("utf8")); } catch { fail("invalid_request_binding",403); }
}
function identity(s: Scope) { return {workspace_id:s.workspace_id,project_id:s.project_id,author_ref:s.author_ref}; }
// Comparison only. Never accepted as a credential or as a substitute for CSRF.
export function editorIdentity(access: Access): string {
  if (!access.ownerHash || access.ownerHash !== access.principalHash ||
      access.recipientHash || access.successorId || access.projectEntry) fail("access_denied",403);
  return createHmac("sha256",access.env.REQUEST_SECRET)
    .update(canonical(["planning-editor.v1",access.env.APP_ORIGIN,access.principalHash,identity(access)]))
    .digest("hex");
}
export function ticket(access: Access, work_id: string, expected: Binding, payloadFingerprint?:string,draftFingerprint?:string): string {
  return seal(access,{kind:"save",...identity(access),work_id,request_key:crypto.randomUUID(),expected,expires:Date.now()+86_400_000,...(payloadFingerprint?{payload_fingerprint:payloadFingerprint}:{}),...(draftFingerprint?{draft_fingerprint:draftFingerprint}:{})});
}
export function readTicket(access: Access, value: unknown, work_id: string, allowExpired=false): Ticket {
  const t=unseal(access,value);
  exact(t,"kind,workspace_id,project_id,author_ref,work_id,request_key,expected,expires"+("payload_fingerprint" in t?",payload_fingerprint":"")+("draft_fingerprint" in t?",draft_fingerprint":""));
  if(t.kind!=="save" || t.work_id!==work_id || !UUID.test(t.work_id) || !UUID.test(t.request_key) ||
    t.workspace_id!==access.workspace_id || t.project_id!==access.project_id || t.author_ref!==access.author_ref ||
    !Number.isSafeInteger(t.expires)) fail("invalid_request_binding",403);
  binding(t.expected);
  if("payload_fingerprint" in t && !FINGERPRINT.test(t.payload_fingerprint))fail("invalid_request_binding",403);
  if("draft_fingerprint" in t && (!t.payload_fingerprint || !FINGERPRINT.test(t.draft_fingerprint)))fail("invalid_request_binding",403);
  if(!allowExpired && t.expires<Date.now()) fail("save_ticket_expired",409);
  return t as Ticket;
}
const COOKIE="web_planning_csrf";
type EnrollmentForm = { operation:'enroll'; env:Environment; principalHash:string; local:false };
export function enrollmentForm(home:SharedHomeAccess):EnrollmentForm {
  return {operation:'enroll',env:home.env,principalHash:home.principalHash,local:false};
}
type ConnectionForm = { operation:'mcp-connections'; env:Environment; principalHash:string; local:false };
type ConversationForm = { operation:'conversations'|'news-watch'|'lounge-member'|'lounge-review'; env:Environment; principalHash:string; local:false };
type CsrfContext = Access | ApplicantAccess | EnrollmentForm | ConnectionForm | ConversationForm;
function csrfCookieName(access:CsrfContext):string {
  if('operation' in access && (access.operation==='news-watch' || access.operation.startsWith('lounge-')))return COOKIE+'_'+access.operation;
  if('operation' in access && access.operation==='conversations')return COOKIE+'_conversations';
  if('operation' in access)return COOKIE+(access.operation==='enroll'?'_beta_enroll':'_mcp_connections');
  if('publicationId' in access)return COOKIE+'_apply_'+access.publicationId;
  if(!projectEntryEnabled(access.env))return COOKIE;
  if(access.projectEntry)return COOKIE+'_account_'+access.principalHash.slice(7);
  return COOKIE+'_project_'+access.project_id+(access.successorId?'_successor_'+access.successorId:'')+(access.recipientHash?'_recipient_'+access.recipientHash.slice(7):'');
}
function cookie(access:CsrfContext,request:Request):string|null {
  const name=csrfCookieName(access);
  const values=(request.headers.get("cookie")??"").split(";").map(v=>v.trim()).filter(v=>v.startsWith(name+"="));
  return values.length===1? values[0].slice(name.length+1):null;
}
function csrfBinding(access:CsrfContext):Record<string,string> {
  if('operation' in access)return {workspace_id:access.env.WORKSPACE_ID,account:access.principalHash,operation:access.operation};
  if('publicationId' in access) return {workspace_id:access.env.WORKSPACE_ID,publication_id:access.publicationId,
    applicant:access.principalHash,operation:'apply',...(emailApplicantMode(access.env)?{origin:access.env.APP_ORIGIN}:{})};
  return {...identity(access),...(access.recipientHash?{recipient:access.recipientHash}:{}),
    ...(access.successorId?{delegation:access.successorId}:{}),...(access.projectEntry?{account:access.principalHash}:{})};
}
export function csrfToken(access:CsrfContext,request:Request):string {
  const existing=cookie(access,request);
  try { if(existing) { validateCsrf(access,existing); return existing; } } catch { /* The entry page rebinds an expired token. */ }
  return seal(access,{kind:"csrf",...csrfBinding(access),nonce:crypto.randomUUID(),expires:Date.now()+86_400_000});
}
function validateCsrf(access:CsrfContext,value:unknown) {
  const t=unseal(access,value),bound=csrfBinding(access);
  exact(t,['kind','nonce','expires',...Object.keys(bound)].join(','));
  if(t.kind!=="csrf" || Object.entries(bound).some(([key,expected])=>t[key]!==expected) ||
    !UUID.test(t.nonce) || !Number.isSafeInteger(t.expires) || t.expires<Date.now()) fail("csrf_required",403);
}
export function csrfCookie(access:CsrfContext,token:string) { return `${csrfCookieName(access)}=${token}; Path=/; HttpOnly; SameSite=Strict${access.local?"":"; Secure"}`; }
export function requireCsrf(access:CsrfContext,request:Request,submitted=request.headers.get("x-csrf-token")) {
  const value=cookie(access,request);
  if(request.headers.get("origin")!==access.env.APP_ORIGIN || !value || submitted!==value) fail("csrf_required",403);
  validateCsrf(access,value);
}
export function requireScope(access:Access,body:Record<string,any>) {
  if(body.workspace_id!==access.workspace_id || body.project_id!==access.project_id) fail("scope_denied",403);
}
