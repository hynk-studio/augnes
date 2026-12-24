import { agentWriteGate } from './agent-connection';
import { applicationMode, emailApplicantMode, login, openRequestEnabled, projectEntryEnabled, requestOrigin, requireScope, workspaceConfigured, type Access, type Environment } from './access';
import { betaProjectBindings, betaPublicationOwner, betaSchemaReady } from './beta-enrollment';
import { acceptsAgentOffer, agentMetadataPath, agentOfferPolicy, agentOfferSchemaReady, agentOfferScope,
  firstConnectionAvailable, researchAvailability, resultScope } from './agent-offer-policy';
import { mayOffer, roundLimit } from './agent-round-policy';
import { publicationHasCapacity } from './application-limits';
import { binding, boundedText, canonical, exact, fail, FINGERPRINT, hash, headBinding, reference, Refusal, sameBinding, UUID, workRef, type Binding, type WorkRef } from './contract';
import { boundedDatabase, readWork, type Database, type Store } from './store';
import { detectPrivacyRedactionRuntimeGuardFindingsV01 } from '../../../lib/privacy/redaction-guard';

const MODE = 'selected-public-request-v1';
const schemaFor = (p:Publication) => p.grant_id!==null ? 'augnes.public-request.v1' :
  JSON.parse(p.material).authentication==='registered_agent' ? 'augnes.public-request.v3' : 'augnes.public-request.v2';
const SUMMARY_KEYS = 'project,title,purpose,need,reason,evidence,expected_return,checking_use';
export interface PublicRequestSummary {
  project:string; title:string; purpose:string; need:string; reason:string;
  evidence:string; expected_return:string; checking_use:string;
}
interface Material {
  request:WorkRef; expected:Binding; grant_id:string|null; summary:PublicRequestSummary;
  issuer_ref:string; authentication:'local_fixture_email'|'verified_ingress_email'|'registered_agent'; expires:number; follows?:string|null;
}
export interface Publication {
  publication_id:string; workspace_id:string; project_id:string; work_id:string;
  issuer_hash:string; grant_id:string|null; grant_fingerprint:string|null;
  material:string; material_fingerprint:string; created_at:string; expires:number; revoked_at:string|null;
}
interface Grant {
  grant_id:string; work_id:string; disclosure:string; disclosure_fingerprint:string; expires:number; revoked_at:string|null;
}
const scope = (s:Access) => [s.workspace_id,s.project_id];
const where = 'workspace_id=? AND project_id=? AND work_id=? AND publication_id=?';
const nowSql = "(julianday('now')-2440587.5)*86400000";

function owner(s:Access) {
  if(s.recipientHash || s.successorId || s.projectEntry || s.principalHash!==s.ownerHash) fail('scope_denied',403);
}
async function tables(db:Database) {
  const rows=await db.prepare(`SELECT version,
    EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_public_request') AS publication,
    EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_participation') AS participation
    FROM web_planning_schema`).all<{version:number;publication:number;participation:number}>();
  if(rows.results.length!==1 || ![6,7].includes(rows.results[0].version) || rows.results[0].publication!==1 || rows.results[0].participation!==1)
    fail('public_request_migration_required',503);
}
export async function publicRequestsAvailable(s:Access) {
  if(s.env.PUBLIC_REQUEST_MODE!==MODE) fail('public_requests_disabled',403);
  await tables(s.DB);
}
// Defense in depth, not a classifier that makes arbitrary private prose safe.
// The publisher still explicitly selects and confirms every public field.
function containsLocalPath(value:string) {
  if(/^[\\/]/u.test(value.trim()) || /\bfile:\/\//iu.test(value) ||
    /(?:^|[\s("'`])\/(?!\/)(?:[^/\s"'`]+\/)+[^/\s"'`]+/u.test(value) ||
    /(?:^|[\s("'`])\\\\[^\s"'`]+\\[^\s"'`]+/u.test(value)) return true;
  // A spaced prose label ("C: notes") is not a drive-qualified path.
  return [...value.matchAll(/(?:^|[\s("'`])[a-zA-Z]:/gu)].some(match=>
    !/^[A-Za-z]:[ \t]+[\p{L}\p{N}]/u.test(value.slice(match.index+match[0].length-2)));
}
// A caller can correct a specific input without receiving any refused
// text, matching fragments, private locations or detector findings.
class SharedTextRefusal extends Refusal {
  constructor(readonly field:string) { super('public_material_not_publishable'); }
}
export function sharedTextAdvice(error:unknown) {
  return error instanceof SharedTextRefusal ? {
    field:error.field,
    hint:'Check for paths, email addresses, credentials and private details. Cite the public study by name and edition in prose. Keep references in their designated fields.'
  } : {};
}
export function requirePublishableText(text:string,field:string) {
  if(containsLocalPath(text) || /[\w.+-]+@[\w.-]+\.[a-z]{2,}/iu.test(text) ||
    /\b(?:cookie|authorization|token|secret|account_id|session_id|OPENAI_API_KEY|GITHUB_TOKEN)\s*[:=]/iu.test(text) ||
    detectPrivacyRedactionRuntimeGuardFindingsV01(text).some(f=>f.action!=='allowed')) throw new SharedTextRefusal(field);
}
function summary(value:unknown):PublicRequestSummary {
  exact(value,SUMMARY_KEYS);
  const result:Record<string,string>={};
  for(const key of SUMMARY_KEYS.split(',')) {
    const text=boundedText(value[key],true);
    requirePublishableText(text,'summary.'+key);
    result[key]=text;
  }
  return result as unknown as PublicRequestSummary;
}
function material(p:Publication):Material {
  let m:Record<string,any>;
  try { m=JSON.parse(p.material); } catch { fail('public_request_integrity',503); }
  const round=m?.authentication==='registered_agent';
  exact(m,'request,expected,grant_id,summary,issuer_ref,authentication,expires'+(round?',follows':''));
  if (round && (m.grant_id!==null || m.follows!==null && (typeof m.follows!=='string' || !UUID.test(m.follows)) ||
      !m.request || !m.expected || canonical(m.request)!==canonical({work_id:p.work_id,...m.expected}))) fail('public_request_integrity',503);
  if(hash(canonical(m))!==p.material_fingerprint || m.request?.work_id!==p.work_id || m.grant_id!==p.grant_id ||
    (p.grant_id===null ? p.grant_fingerprint!==null : !UUID.test(p.grant_id) || !FINGERPRINT.test(p.grant_fingerprint??'')) ||
    !UUID.test(m.issuer_ref) || !['local_fixture_email','verified_ingress_email','registered_agent'].includes(m.authentication) ||
    m.expires!==p.expires || !Number.isSafeInteger(p.expires) ||
    !Number.isFinite(Date.parse(p.created_at))) fail('public_request_integrity',503);
  workRef(m.request);binding(m.expected);summary(m.summary);
  return m as Material;
}
// Directory cards reuse the published title and required work, with the same
// material and privacy validation as the public request page.
export function publicQuestion(p:Publication) {
  const {title,need}=material(p).summary;
  return {request_title:title,open_question:need};
}
function ownerView(s:Access,p:Publication) {
  const m=material(p);
  const origin=s.betaAuthor ? requestOrigin(s.env) : s.env.APP_ORIGIN;
  return {id:p.publication_id,work_id:p.work_id,request:m.request,expected:m.expected,grant_id:p.grant_id,
    summary:m.summary,issuer_ref:m.issuer_ref,created_at:p.created_at,expires:p.expires,revoked_at:p.revoked_at,
    ...(m.authentication==='registered_agent'?{follows:m.follows}:{}),
    link:origin ? origin+'/public-requests/'+p.publication_id : null};
}
async function find(s:Access,id:string,publicationId:string) {
  return s.DB.prepare(`SELECT * FROM web_planning_public_request WHERE ${where}`).bind(...scope(s),id,publicationId).first<Publication>();
}
export async function ownedPublication(s:Access,workId:string,publicationId:string) {
  owner(s);await publicRequestsAvailable(s);
  const row=await find(s,workId,publicationId);
  if(!row)fail('public_request_unavailable',404);
  return {row,material:material(row)};
}
function locator(s:Access,id:string,input:Record<string,unknown>) {
  requireScope(s,input);
  if(!UUID.test(id) || !UUID.test(String(input.publication_id))) fail('invalid_public_request');
  return String(input.publication_id);
}
function validDisclosure(g:Grant,m:Pick<Material,'request'|'expected'>) {
  let d:Record<string,any>;
  try { d=JSON.parse(g.disclosure); } catch { fail('participation_integrity',503); }
  if(hash(canonical(d))!==g.disclosure_fingerprint) fail('participation_integrity',503);
  return canonical(d.request)===canonical(m.request) && canonical(d.expected)===canonical(m.expected);
}
// A registered owner selects only public prose against a private revision.
// It receives no exchange, designated recipient, upload or file capability.
type Round={follows:string|null;expiresAt:number};
function roundGate(s:Access,work:string,round:Round) {
  const {follows,expiresAt}=round;
  const owned=`q.workspace_id=? AND q.project_id=? AND q.work_id=? AND q.issuer_hash=?
      AND json_extract(q.material,'$.authentication')='registered_agent'`;
  const args=[...scope(s),work,s.principalHash];
  return {
    sql:` AND ${nowSql}<? AND (SELECT count(*) FROM web_planning_public_request
      WHERE workspace_id=? AND project_id=?)<${roundLimit.requests}
      AND NOT EXISTS(SELECT 1 FROM web_planning_public_request q WHERE ${owned}
        AND json_extract(q.material,'$.follows') IS ?)
      AND (? IS NULL OR EXISTS(SELECT 1 FROM web_planning_public_request q WHERE ${owned}
        AND q.publication_id=? AND (q.revoked_at IS NOT NULL OR q.expires<=${nowSql})))`,
    args:[expiresAt,...scope(s),...args,follows,follows,...args,follows],
  };
}

export async function createPublicRequest(s:Access,id:string,input:Record<string,unknown>,round?:Round) {
  owner(s);await publicRequestsAvailable(s);
  exact(input,'workspace_id,project_id,publication_id,request,expected,grant_id,summary,expires,confirm');
  const publicationId=locator(s,id,input),request=workRef(input.request),expected=binding(input.expected);
  const grantId=input.grant_id;
  if (round && (grantId!==null || canonical(request)!==canonical({work_id:id,...expected}) || !s.betaProject ||
      round.follows!==null && (typeof round.follows!=='string' || !UUID.test(round.follows)))) fail('invalid_agent_round');
  if(request.work_id!==id || grantId!==null && (typeof grantId!=='string' || !UUID.test(grantId))) fail('invalid_public_request');
  if(input.confirm!=='publish-selected-request') fail('confirmation_required');
  if(!Number.isSafeInteger(input.expires)) fail('invalid_public_request_expiry');
  const m:Material={request,expected,grant_id:grantId,summary:summary(input.summary),issuer_ref:s.author_ref,
    authentication:round?'registered_agent':s.local?'local_fixture_email':'verified_ingress_email',
    ...(round?{follows:round.follows}:{}),expires:Number(input.expires)};
  const encoded=canonical(m),fingerprint=hash(encoded),prior=await find(s,id,publicationId);
  if(prior) {
    if(prior.material_fingerprint!==fingerprint || prior.issuer_hash!==s.principalHash) fail('altered_replay',409);
    return ownerView(s,prior);
  }
  if(s.env.PARTICIPATION_MODE!=='verified-recipient-v1' || s.betaAuthor && !requestOrigin(s.env))
    fail('public_response_route_unavailable',409);
  if(grantId===null) {
    if(!openRequestEnabled(s.env,Boolean(s.betaAuthor))) fail('public_response_route_unavailable',409);
    const ready=await s.DB.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_public_request'
      AND instr(sql,'web_planning_public_request_grant_pair')>0`).first();
    if(!ready) fail('public_request_migration_required',503);
  }
  if(m.expires<=Date.now() || m.expires>Date.now()+90*86400000) fail('invalid_public_request_expiry');
  const chain=await readWork(s,id),r=chain[request.revision-1];
  if(!r || !round && r.exchange?.kind!=='request' || canonical(reference(r))!==canonical(request)) fail('exchange_request_unavailable',409);
  if(!sameBinding(headBinding(chain.at(-1)),expected)) fail('refresh_required',409);
  if(chain.some(v=>v.exchange?.basis?.fingerprint===request.fingerprint)) fail('exchange_already_answered',409);
  let grantFingerprint:string|null=null;
  if(grantId!==null) {
    const grant=await s.DB.prepare('SELECT * FROM web_planning_participation WHERE workspace_id=? AND project_id=? AND work_id=? AND grant_id=?')
      .bind(...scope(s),id,grantId).first<Grant>();
    if(!grant || grant.revoked_at!==null || grant.expires<=Date.now() || !validDisclosure(grant,m)) fail('public_response_route_unavailable',409);
    if(m.expires>grant.expires) fail('invalid_public_request_expiry');
    grantFingerprint=grant.disclosure_fingerprint;
  }
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  const gate=round?roundGate(s,id,round):{sql:'',args:[]};
  const createdAt=new Date().toISOString();
  // Currentness, reply authority and erasure are checked by the committing SQL,
  // not only by the preceding read. The public summary never changes work bytes.
  await s.DB.prepare(`INSERT INTO web_planning_public_request
    (publication_id,workspace_id,project_id,work_id,issuer_hash,grant_id,grant_fingerprint,material,material_fingerprint,created_at,expires)
    SELECT ?,?,?,?,?,?,?,?,?,?,?
    WHERE NOT EXISTS(SELECT 1 FROM web_planning_erased WHERE workspace_id=? AND project_id=? AND work_id=?)
      AND EXISTS(SELECT 1 FROM web_planning_workspace WHERE workspace_id=? AND project_id=? AND owner_login_hash=? AND author_ref=?)
      AND (SELECT MAX(revision) FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=?)=?
      AND EXISTS(SELECT 1 FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=? AND revision=? AND fingerprint=?)
      AND EXISTS(SELECT 1 FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=? AND revision=? AND fingerprint=?
        ${round?'':"AND json_extract(envelope,'$.exchange.kind')='request'"})
      AND NOT EXISTS(SELECT 1 FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=? AND json_extract(envelope,'$.exchange.basis.fingerprint')=?)
      AND (? IS NULL OR EXISTS(SELECT 1 FROM web_planning_participation WHERE workspace_id=? AND project_id=? AND work_id=? AND grant_id=?
        AND disclosure_fingerprint=? AND revoked_at IS NULL AND expires>=? AND expires>${nowSql}))
      AND ?>${nowSql}${gate.sql}${actor.sql}
    ON CONFLICT DO NOTHING`).bind(publicationId,...scope(s),id,s.principalHash,grantId,grantFingerprint,encoded,fingerprint,createdAt,m.expires,
      ...scope(s),id,...scope(s),s.principalHash,s.author_ref,...scope(s),id,expected.revision,...scope(s),id,expected.revision,expected.fingerprint,
      ...scope(s),id,request.revision,request.fingerprint,...scope(s),id,request.fingerprint,
      grantId,...scope(s),id,grantId,grantFingerprint,m.expires,m.expires,...gate.args,...actor.args).run();
  const saved=await find(s,id,publicationId);
  if(!saved) fail(round?'agent_round_unavailable':'refresh_required',409);
  if(saved.material_fingerprint!==fingerprint || saved.issuer_hash!==s.principalHash) fail('altered_replay',409);
  return ownerView(s,saved);
}
export async function resolvePublicRequest(s:Access,id:string,input:Record<string,unknown>) {
  owner(s);await publicRequestsAvailable(s);exact(input,'workspace_id,project_id,publication_id');
  const p=await find(s,id,locator(s,id,input));
  return {outcome:p?'created':'unknown',publication:p?ownerView(s,p):null};
}
export async function listPublicRequests(s:Access,id:string,cursor='') {
  owner(s);await publicRequestsAvailable(s);
  if(!UUID.test(id) || cursor&&!UUID.test(cursor)) fail('invalid_cursor');
  const {results}=await s.DB.prepare(`SELECT * FROM web_planning_public_request
    WHERE workspace_id=? AND project_id=? AND work_id=? AND publication_id>? ORDER BY publication_id LIMIT 11`)
    .bind(...scope(s),id,cursor).all<Publication>();
  return {publications:results.slice(0,10).map(p=>ownerView(s,p)),next:results.length>10?results[9].publication_id:null};
}
export async function revokePublicRequest(s:Access,id:string,input:Record<string,unknown>) {
  owner(s);await publicRequestsAvailable(s);exact(input,'workspace_id,project_id,publication_id');
  const publicationId=locator(s,id,input);
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  await s.DB.prepare(`UPDATE web_planning_public_request SET revoked_at=COALESCE(revoked_at,?) WHERE ${where}${actor.sql}`)
    .bind(new Date().toISOString(),...scope(s),id,publicationId,...actor.args).run();
  const p=await find(s,id,publicationId);if(!p) fail('public_request_unavailable',404);
  return ownerView(s,p);
}
type PublicStatus='withdrawn'|'expired'|'source_unavailable'|'response_unavailable';
function tombstone(p:Publication,status:PublicStatus) { return {schema:schemaFor(p),id:p.publication_id,status,available:false as const}; }
export async function readPublicRequest(env:Environment,publicId:string,responseOrigin=env.APP_ORIGIN,
    purpose:'discovery'|'offer_validation'='discovery') {
  if(env.PUBLIC_REQUEST_MODE!==MODE || !UUID.test(publicId)) fail('public_request_unavailable',404);
  let origin:URL;
  try { origin=new URL(env.APP_ORIGIN); } catch { fail('workspace_not_configured',503); }
  if(origin.origin!==env.APP_ORIGIN || !(origin.protocol==='https:' || origin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(origin.hostname)) ||
    !workspaceConfigured(env)) fail('workspace_not_configured',503);
  const DB=boundedDatabase(env.DB);await tables(DB);
  const emailOnly=emailApplicantMode(env);
  if(emailOnly && !await betaSchemaReady(DB))fail('public_request_migration_required',503);
  const ownerScope=emailOnly ? `AND ${betaPublicationOwner(await betaProjectBindings(DB))}` : '';
  type Joined=Publication & {mapped_author:string;mapped_owner:string;singleton:number};
  const read=()=>DB.prepare(`SELECT p.*,w.author_ref AS mapped_author,w.owner_login_hash AS mapped_owner,w.singleton
    FROM web_planning_public_request p JOIN web_planning_workspace w ON w.workspace_id=p.workspace_id AND w.project_id=p.project_id
    WHERE p.publication_id=? AND p.workspace_id=? ${ownerScope}`).bind(publicId,env.WORKSPACE_ID).first<Joined>();
  const p=await read();if(!p) fail('public_request_unavailable',404);
  if(p.revoked_at!==null) return tombstone(p,'withdrawn');
  if(p.expires<=Date.now()) return tombstone(p,'expired');
  const m=material(p);
  if(p.mapped_owner!==p.issuer_hash || p.mapped_author!==m.issuer_ref ||
    (!projectEntryEnabled(env)&&p.project_id!==env.PROJECT_ID) ||
    p.singleton===1&&(p.project_id!==env.PROJECT_ID || p.mapped_author!==env.AUTHOR_REF || p.mapped_owner!==hash(login(env.OWNER_EMAIL)!)))
    return tombstone(p,'source_unavailable');
  if(env.PARTICIPATION_MODE!=='verified-recipient-v1' || p.grant_id===null && !applicationMode(env)) return tombstone(p,'response_unavailable');
  const store:Store={DB,workspace_id:p.workspace_id,project_id:p.project_id,author_ref:m.issuer_ref,historyRead:{rows:0,bytes:0}};
  if(await DB.prepare('SELECT 1 FROM web_planning_erased WHERE workspace_id=? AND project_id=? AND work_id=?')
    .bind(p.workspace_id,p.project_id,p.work_id).first()) return tombstone(p,'source_unavailable');
  const chain=await readWork(store,p.work_id),r=chain[m.request.revision-1];
  const ownerRound=m.authentication==='registered_agent';
  if(!r || !ownerRound && r.exchange?.kind!=='request' || canonical(reference(r))!==canonical(m.request)) return tombstone(p,'source_unavailable');
  if(p.grant_id!==null) {
    const g=await DB.prepare('SELECT * FROM web_planning_participation WHERE workspace_id=? AND project_id=? AND work_id=? AND grant_id=?')
      .bind(p.workspace_id,p.project_id,p.work_id,p.grant_id).first<Grant>();
    if(!g || g.revoked_at!==null || g.expires<=Date.now() || g.disclosure_fingerprint!==p.grant_fingerprint || !validDisclosure(g,m))
      return tombstone(p,'response_unavailable');
  }
  const answered=chain.some(v=>v.exchange?.basis?.fingerprint===m.request.fingerprint);
  const status=answered?'answered':sameBinding(headBinding(chain.at(-1)),m.expected)?'active':'stale';
  // Recheck the complete disclosure eligibility immediately before returning a
  // public projection, including source head changes while history was read.
  const intakeTables=applicationMode(env) && await DB.prepare(
    "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name IN ('web_planning_intake_event','web_planning_request_application')"
  ).first<{count:number}>();
  if(p.grant_id===null && (!intakeTables || intakeTables.count!==2)) return tombstone(p,'response_unavailable');
  const intakeColumns=intakeTables && intakeTables.count===2
    ? `(SELECT enabled FROM web_planning_intake_event WHERE publication_id=p.publication_id ORDER BY version DESC LIMIT 1) AS intake_open,
       ${publicationHasCapacity} AS has_capacity`
    : "NULL AS intake_open,NULL AS has_capacity";
  const current=await DB.prepare(`SELECT p.revoked_at,p.expires,g.revoked_at AS grant_revoked,g.expires AS grant_expires, ${intakeColumns},
      EXISTS(SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=p.workspace_id AND e.project_id=p.project_id AND e.work_id=p.work_id) AS erased,
      (SELECT MAX(v.revision) FROM web_planning_revision v WHERE v.workspace_id=p.workspace_id AND v.project_id=p.project_id AND v.work_id=p.work_id) AS revision,
      (SELECT v.fingerprint FROM web_planning_revision v WHERE v.workspace_id=p.workspace_id AND v.project_id=p.project_id AND v.work_id=p.work_id ORDER BY v.revision DESC LIMIT 1) AS head_fingerprint
    FROM web_planning_public_request p LEFT JOIN web_planning_participation g ON g.workspace_id=p.workspace_id AND g.project_id=p.project_id AND g.work_id=p.work_id
      AND g.grant_id=p.grant_id AND g.disclosure_fingerprint=p.grant_fingerprint
    JOIN web_planning_workspace w ON w.workspace_id=p.workspace_id AND w.project_id=p.project_id AND w.owner_login_hash=p.issuer_hash
    WHERE p.publication_id=? AND p.workspace_id=? AND p.project_id=? AND p.work_id=? AND p.issuer_hash=? AND p.material_fingerprint=?
      AND p.grant_id IS ? AND p.grant_fingerprint IS ? AND w.author_ref=? ${ownerScope}`)
    .bind(publicId,p.workspace_id,p.project_id,p.work_id,p.issuer_hash,p.material_fingerprint,p.grant_id,p.grant_fingerprint,m.issuer_ref)
    .first<{revoked_at:string|null;expires:number;grant_revoked:string|null;grant_expires:number|null;intake_open:number|null;has_capacity:number|null;erased:number;revision:number|null;head_fingerprint:string|null}>();
  if(!current && emailOnly)fail('public_request_unavailable',404);
  if(!current || current.erased) return tombstone(p,'source_unavailable');
  if(current.revoked_at!==null) return tombstone(p,'withdrawn');
  if(current.expires<=Date.now()) return tombstone(p,'expired');
  if(p.grant_id!==null && (current.grant_revoked!==null || current.grant_expires===null || current.grant_expires<=Date.now())) return tombstone(p,'response_unavailable');
  if(current.revision!==chain.at(-1)!.revision || current.head_fingerprint!==chain.at(-1)!.fingerprint) fail('public_request_changed',409);
  const enabled = status === 'active' && current.intake_open === 1;
  const accepting = enabled && current.has_capacity === 1;
  const applicationUrl = responseOrigin + '/apply/' + publicId;
  const policy = accepting && responseOrigin === env.APP_ORIGIN ? agentOfferPolicy(env) : null;
  const offer = policy && mayOffer(env,policy,publicId,ownerRound);
  // Admission validates disclosure again after binding a participant. Leave
  // discovery-only reads out of both proofs. The conditional INSERT enforces
  // the first connection caps. Agent-owned rounds always require the meter.
  const discovery=purpose==='discovery';
  const research = offer && (discovery || ownerRound) ? await researchAvailability(DB,env).catch(()=>null) : null;
  const agent = policy && offer && (!ownerRound || research?.metered) && await agentOfferSchemaReady(DB, policy).catch(()=>false) ? {
    url: policy.resource + '/' + publicId, resource_metadata: env.APP_ORIGIN + agentMetadataPath,
    scope: agentOfferScope, admission: policy.intake ? 'limited_registration' as const : 'selected_registration' as const, shared_with_owner: ['offer', 'registration_id'],
    ...(policy.intake ? {intake_mode:policy.intake.mode, registration_type:'anonymous',
      first_connection:discovery && acceptsAgentOffer(policy,publicId) && await firstConnectionAvailable(DB,env.WORKSPACE_ID,policy.intake).catch(()=>false)} : {}),
    ...(research?.metered ? {research:{url:policy.resource+'/'+publicId+'/research',
      scopes:[agentOfferScope,resultScope],format:'augnes_evidence_review.v1',owner_permission_required:true,
      public_sources_only:true,automatically_published:false}} : {}),
    requester_seat_required: false, private_file_access: false,
  } : null;
  return {schema:schemaFor(p),id:publicId,status,available:true as const,summary:m.summary,
    source:{request:m.request,publication_fingerprint:p.material_fingerprint,published_at:p.created_at},
    issuer:{author_ref:m.issuer_ref,authentication:m.authentication,
      boundary:'This request was published by the authenticated project principal. This is attribution, not independently verified real-world or agent identity.'},
    expires:p.expires,observed_at:new Date().toISOString(),
    ...(!ownerRound && enabled && current.has_capacity === 0 ? {intake_at_capacity:{status_url:applicationUrl}} : {}),
    ...(accepting && (!ownerRound || agent) ? {
      intake: {
        schema: 'augnes.public-request-intake.v1',
        url: ownerRound ? agent!.url : applicationUrl,
        sign_in: ownerRound ? 'registered_agent' : emailOnly ? 'verified_email' : 'configured_account',
        requester_seat_required: false,
        shared_with_owner: ownerRound ? ['offer','registration_id'] : ['offer', 'verified_email'],
        ...(agent ? { agent } : {}),
      },
    } : {}),
    reply:p.grant_id===null ? null : {url:responseOrigin+'/participate/'+p.grant_id,can_submit:status==='active',
      requirements:'This link is for its designated authenticated recipient. Each recipient uses their own grant, and the request accepts one answer. Reading the public page grants no private access.'},
    boundary:'Owner-selected authored public summary, not independently verified findings or native accepted state. No spending, execution or new obligation is authorized. Withdrawal stops current service disclosure; it cannot recall copies already obtained.'};
}
export type PublicRequestView = Awaited<ReturnType<typeof readPublicRequest>>;
