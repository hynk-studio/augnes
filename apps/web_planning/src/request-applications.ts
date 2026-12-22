import { applicationMode, emailApplicantMode, login, projectEntryEnabled, requireScope, type Access, type ApplicationSubject, type Environment, type SharedHomeAccess } from './access';
import { agentWriteGate, requireCurrentToken } from './agent-connection';
import { mayOffer, roundLimit } from './agent-round-policy';
import { ownerPrincipal } from './agent-project-policy';
import { admitsRegistration, agentApplicantKey, agentOfferPolicy, researchAvailability, storedAgentRegistration } from './agent-offer-policy';
import { APPLICATION_LIMITS, publicationHasCapacity } from './application-limits';
import { betaProjectBindings, betaPublicationOwner, betaSecondSchemaReady } from './beta-enrollment';
import { boundedText, canonical, exact, fail, FINGERPRINT, hash, UUID } from './contract';
import { assignedBetaPair, betaSecondTable, prepareGrantDisclosure, verifyGrantSelection } from './participation';
import { ownedPublication, publicQuestion, readPublicRequest, type Publication } from './public-requests';
import type { Database } from './store';

const DAY = 86_400_000;
export { APPLICATION_LIMITS, publicationHasCapacity };
const now = "CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)";
type Context = { DB:Database; env:Environment };
type Input = Record<string,any>;

async function requireApplications(s:Context) {
  if(!applicationMode(s.env)) fail('application_unavailable',404);
  const row=await s.DB.prepare(`SELECT version,(SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND
    name IN ('web_planning_intake_event','web_planning_request_application')) AS present FROM web_planning_schema`)
    .first<{version:number;present:number}>();
  if(!row || ![6,7].includes(row.version) || row.present!==2) fail('application_migration_required',503);
}
export function publicationScopeValues(env:Environment) {
  return [env.WORKSPACE_ID,env.PROJECT_ID,env.AUTHOR_REF,hash(login(env.OWNER_EMAIL)!),Number(projectEntryEnabled(env))];
}

// These expressions run inside the same SQLite statement as each change. A
// reader's earlier observation cannot authorize a grant once its basis moves.
// An open call records an explicit null in its published material. A named
// call always depends on its original live grant and disclosure fingerprint.
export const publicationScope = 'WITH config(workspace,project,author,owner,multi) AS (VALUES (?,?,?,?,?))';
export const publications = `${publicationScope},
scoped AS NOT MATERIALIZED (
  SELECT p.* FROM web_planning_public_request p JOIN config c ON c.workspace=p.workspace_id
  JOIN web_planning_workspace w ON w.workspace_id=p.workspace_id AND w.project_id=p.project_id
    AND w.owner_login_hash=p.issuer_hash AND w.author_ref=json_extract(p.material,'$.issuer_ref')
  WHERE (c.multi=1 OR p.project_id=c.project) AND
    (w.singleton!=1 OR (p.project_id=c.project AND w.author_ref=c.author AND w.owner_login_hash=c.owner))
),
live AS NOT MATERIALIZED (
  SELECT p.*,g.recipient_hash AS original_recipient FROM scoped p LEFT JOIN web_planning_participation g
    ON g.workspace_id=p.workspace_id AND g.project_id=p.project_id AND g.work_id=p.work_id AND g.grant_id=p.grant_id
  WHERE p.revoked_at IS NULL AND p.expires>${now}
    AND ((p.grant_id IS NULL AND p.grant_fingerprint IS NULL AND json_type(p.material,'$.grant_id')='null')
      OR (json_extract(p.material,'$.grant_id')=g.grant_id AND g.disclosure_fingerprint=p.grant_fingerprint
        AND g.revoked_at IS NULL AND g.expires>=p.expires))
    AND NOT EXISTS (SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=p.workspace_id AND e.project_id=p.project_id AND e.work_id=p.work_id)
    AND EXISTS (SELECT 1 FROM web_planning_revision r WHERE r.workspace_id=p.workspace_id AND r.project_id=p.project_id AND r.work_id=p.work_id
      AND r.revision=json_extract(p.material,'$.request.revision') AND r.fingerprint=json_extract(p.material,'$.request.fingerprint')
      AND (json_extract(r.envelope,'$.exchange.kind')='request' OR
        (p.grant_id IS NULL AND json_extract(p.material,'$.authentication')='registered_agent'
          AND r.revision=json_extract(p.material,'$.expected.revision')
          AND r.fingerprint=json_extract(p.material,'$.expected.fingerprint'))))
    AND (SELECT h.revision FROM web_planning_revision h WHERE h.workspace_id=p.workspace_id AND h.project_id=p.project_id AND h.work_id=p.work_id
         ORDER BY h.revision DESC LIMIT 1)=json_extract(p.material,'$.expected.revision')
    AND EXISTS (SELECT 1 FROM web_planning_revision h WHERE h.workspace_id=p.workspace_id AND h.project_id=p.project_id AND h.work_id=p.work_id
      AND h.revision=json_extract(p.material,'$.expected.revision') AND h.fingerprint=json_extract(p.material,'$.expected.fingerprint'))
    AND NOT EXISTS (SELECT 1 FROM web_planning_revision r WHERE r.workspace_id=p.workspace_id AND r.project_id=p.project_id AND r.work_id=p.work_id
      AND json_extract(r.envelope,'$.exchange.basis.fingerprint')=json_extract(p.material,'$.request.fingerprint'))
),
accepting AS NOT MATERIALIZED (
  SELECT p.* FROM live p WHERE (SELECT enabled FROM web_planning_intake_event WHERE publication_id=p.publication_id ORDER BY version DESC LIMIT 1)=1
)`;

const capacity = `${publicationHasCapacity} AND (SELECT COUNT(*) FROM (SELECT 1 FROM web_planning_request_application t
    WHERE t.applicant_hash=? AND t.decision IS NULL AND t.invalidated_at IS NULL AND t.expires>${now}
      AND EXISTS (SELECT 1 FROM live q WHERE q.publication_id=t.publication_id AND q.material_fingerprint=t.material_fingerprint)
    LIMIT ${APPLICATION_LIMITS.pendingPerPrincipal}))<${APPLICATION_LIMITS.pendingPerPrincipal}`;

interface ApplicationRow {
  application_id:string; applicant_login:string; applicant_hash:string; offer:string; body_fingerprint:string;
  created_at:string; expires:number; decision:'approved'|'declined'|null; decision_operation_id:string|null;
  decision_fingerprint:string|null; grant_id:string|null; invalidated_at:string|null; source_live:number; grant_active:number;
  owner_interested?:number; agent_participant_id?:string|null; agent_registration_at_offer?:string|null;
}
const applicationSource = `EXISTS(SELECT 1 FROM live l WHERE l.publication_id=p.publication_id
  AND l.material_fingerprint=a.material_fingerprint)`;
const applicationAvailability = `${applicationSource} AS source_live,
  EXISTS(SELECT 1 FROM web_planning_participation g WHERE g.workspace_id=p.workspace_id AND g.project_id=p.project_id
    AND g.work_id=p.work_id AND g.grant_id=a.grant_id AND g.recipient_hash=a.applicant_hash AND g.revoked_at IS NULL AND g.expires>${now}
    AND NOT EXISTS(SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=p.workspace_id AND e.project_id=p.project_id AND e.work_id=p.work_id)
  ) AS grant_active`;
const applicationColumns = 'a.*,' + applicationAvailability;
type ApplicantState = Pick<ApplicationRow,'application_id'|'applicant_login'|'expires'|'decision'|'invalidated_at'|
  'source_live'|'grant_id'|'grant_active'|'owner_interested'>;
type ApplicationState = Pick<ApplicantState,'decision'|'invalidated_at'|'expires'|'source_live'>;
function status(row:ApplicationState) {
  if(row.decision) return row.decision;
  if(row.invalidated_at!==null) return 'unavailable';
  if(row.expires<=Date.now()) return 'expired';
  return row.source_live?'pending':'unavailable';
}
function applicantView(env:Environment,row:ApplicantState) {
  const agent = storedAgentRegistration(row.applicant_login);
  if (agent && (row.decision === 'approved' || row.grant_id !== null)) fail('application_integrity',503);
  return {id:row.application_id,status:status(row),expires:row.expires,
    ...(agent ? {owner_interested: row.owner_interested === 1} : {}),
    grant_status:row.decision==='approved'?(row.grant_active?'active':'unavailable'):null,
    grant_url:row.decision==='approved' && row.grant_active?env.APP_ORIGIN+'/participate/'+row.grant_id:null};
}
function ownerView(env:Environment,row:ApplicationRow) {
  const agent = storedAgentRegistration(row.applicant_login);
  return {...applicantView(env,row),applicant:agent ? row.agent_registration_at_offer ?? agent : row.applicant_login,...(agent ? {applicant_kind:'agent_registration'} : {}),offer:row.offer,created_at:row.created_at,
    decision_operation_id:row.decision_operation_id,grant_id:row.grant_id};
}
function identifier(value:unknown):string {
  if(typeof value!=='string'||!UUID.test(value)) fail('invalid_application');
  return value;
}
async function applicantProject(s:Context):Promise<string> {
  // Scope the target publication, leaving all live offers in the workspace
  // counted against the verified person's existing pending-offer limit.
  return emailApplicantMode(s.env) ? ' AND '+betaPublicationOwner(await betaProjectBindings(s.DB)) : '';
}
// Count even expired and decided offers across changes of the publication list.
const lifetimeOffers = 25;
const lifetimeCapacity = `(SELECT count(*) FROM (
  SELECT 1 FROM web_planning_request_application t INDEXED BY web_planning_application_history
  JOIN web_planning_public_request q ON q.publication_id=t.publication_id
  WHERE t.applicant_hash=? AND q.workspace_id=p.workspace_id LIMIT ${lifetimeOffers}))<${lifetimeOffers}`;

export async function firstAgentPublication(s:Context, publication:string, applicant:string, fingerprint?:string) {
  await requireApplications(s);
  const published=await readPublicRequest(s.env,publication,s.env.APP_ORIGIN,'offer_validation');
  if(!published.available || published.intake?.agent?.admission!=='limited_registration' ||
      fingerprint!==undefined && fingerprint!==published.source.publication_fingerprint) fail('application_unavailable',409);
  return {prefix:publications, scope:publicationScopeValues(s.env),
    predicate:`EXISTS (SELECT 1 FROM accepting p WHERE p.publication_id=? AND p.material_fingerprint=?
      AND p.issuer_hash!=? AND p.original_recipient IS NOT ? AND ${publicationHasCapacity}${await applicantProject(s)})`,
    values:[publication,published.source.publication_fingerprint,applicant,applicant]};
}

async function readApplicant(s:ApplicationSubject,ownerScope:string) {
  const policy=s.agent && agentOfferPolicy(s.env);
  const limited=policy?.intake;
  const row=await s.DB.prepare(`${publications}
    SELECT p.material_fingerprint AS publication_fingerprint,p.issuer_hash,
      json_extract(p.material,'$.authentication') AS authentication,${applicationColumns},EXISTS(
      SELECT 1 FROM accepting op WHERE op.publication_id=p.publication_id AND op.issuer_hash!=? AND op.original_recipient IS NOT ?
    ) AND a.application_id IS NULL AND ${capacity}${limited ? ` AND ${lifetimeCapacity}` : ''} AS available
    FROM scoped p LEFT JOIN web_planning_request_application a ON a.publication_id=p.publication_id AND a.applicant_hash=?
    WHERE p.publication_id=?${ownerScope}`).bind(...publicationScopeValues(s.env),s.principalHash,s.principalHash,s.principalHash,
      ...(limited?[s.principalHash]:[]),s.principalHash,s.publicationId)
    .first<ApplicationRow & {publication_fingerprint:string;available:number;authentication:string;issuer_hash:string}>();
  if(!row) fail('application_unavailable',404);
  const round=row.authentication==='registered_agent';
  if (round && !s.agent) fail('application_unavailable',404);
  if (s.agent && (!policy || !mayOffer(s.env,policy,s.publicationId,round) ||
      ownerPrincipal(s.env.WORKSPACE_ID,s.agent.participantId)===row.issuer_hash)) row.available=0;
  if(s.agent && row.application_id && (row.applicant_login!==s.login || row.agent_participant_id!==s.agent.participantId)) fail('application_integrity',503);
  return row;
}
function applicantResult(s:ApplicationSubject,row:Awaited<ReturnType<typeof readApplicant>>) {
  return {available:!!row.available,publication_fingerprint:row.available?row.publication_fingerprint:null,
    application:row.application_id?{...applicantView(s.env,row),...(s.agent?{offer:row.offer}:{})}:null};
}
export async function applicationStatus(s:ApplicationSubject) {
  await requireApplications(s);
  const row=await readApplicant(s,await applicantProject(s));
  // A fresh submission checks this through readPublicRequest. Keep the
  // status projection in agreement without redoing it on the write path.
  if (row.authentication==='registered_agent' && row.available &&
      !(await researchAvailability(s.DB,s.env).catch(()=>null))?.metered) row.available=0;
  return applicantResult(s,row);
}

// Browser recovery uses the same subject, current beta owner and source checks
// as /apply. Closing intake leaves an existing offer readable. Never recover
// selected text from a withdrawn, expired, superseded or erased publication.
export async function emailApplicationHistory(home:SharedHomeAccess, email:string|null, after:string) {
  const applicant=login(email);
  if(!emailApplicantMode(home.env) || !applicant || hash(applicant)!==home.principalHash)fail('access_denied',403);
  await requireApplications(home);
  const owner=await applicantProject(home);
  const {results}=await home.DB.prepare(`${publications}
    SELECT p.*,a.created_at AS submitted,a.expires AS offer_expires,a.decision,a.invalidated_at,${applicationSource} AS source_live
    FROM web_planning_request_application a CROSS JOIN scoped p ON p.publication_id=a.publication_id
    WHERE a.applicant_hash=? AND a.applicant_login=? AND a.publication_id>?
      AND json_extract(p.material,'$.authentication')<>'registered_agent'${owner}
    ORDER BY a.publication_id LIMIT ?`)
    .bind(...publicationScopeValues(home.env),home.principalHash,applicant,after,APPLICATION_LIMITS.pageSize+1)
    .all<Publication & Omit<ApplicationState,'expires'> & {submitted:string;offer_expires:number}>();
  const items=results.slice(0,APPLICATION_LIMITS.pageSize).map(row=>({
    publication:identifier(row.publication_id),submitted:row.submitted,
    title:row.source_live ? publicQuestion(row).request_title : null,
    state:status({...row,expires:row.offer_expires}),
  } as const));
  return {items,next:results.length>items.length ? items.at(-1)!.publication : null};
}

// The exact offer is its own idempotency key. Closing intake does not force
// a participant to keep a pending offer open. Invalidation keeps the original
// attribution and counts against both lifetime limits.
export async function withdrawAgentOffer(s:ApplicationSubject, input:Input) {
  exact(input,'application_id');
  const id=identifier(input.application_id),agent=s.agent;
  if(!agent)fail('agent_not_admitted',403);
  await requireApplications(s);
  const ownerScope=await applicantProject(s);
  requireCurrentToken(agent.expiresAt);
  const actor=agentWriteGate(s.env.WORKSPACE_ID,agent);
  await s.DB.prepare(`${publications} UPDATE web_planning_request_application AS a
    SET invalidated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE a.publication_id=? AND a.application_id=? AND a.applicant_hash=? AND a.applicant_login=?
      AND a.agent_participant_id=? AND a.decision IS NULL AND a.invalidated_at IS NULL AND a.expires>${now}${actor.sql}
      AND EXISTS(SELECT 1 FROM scoped p WHERE p.publication_id=a.publication_id
        AND p.material_fingerprint=a.material_fingerprint${ownerScope})`)
    .bind(...publicationScopeValues(s.env),s.publicationId,id,s.principalHash,s.login,agent.participantId,...actor.args).run();
  const saved=await readApplicant(s,ownerScope);
  if(saved.application_id!==id || !saved.invalidated_at)fail('application_unavailable',409);
  return applicantResult(s,saved);
}

export async function listRegistrationApplications(s:Context, registrationLogin:string, participantId:string, cursor:string, research=false, presented=registrationLogin) {
  const policy=agentOfferPolicy(s.env);
  const id=storedAgentRegistration(presented);
  if (!policy || !admitsRegistration(policy,id) || presented!==agentApplicantKey(policy.issuer,id)) fail('agent_not_admitted',403);
  await requireApplications(s);
  const ownerScope=await applicantProject(s);
  // One offer per (publication, applicant). The current beta owner and the
  // issuer-bound stored login must still match, including for past decisions.
  // Read in index order so LIMIT stops before the next page’s status checks.
  const {results}=await s.DB.prepare(`${publications} SELECT a.publication_id,a.application_id,a.applicant_login,a.agent_participant_id,a.offer,
    a.expires,a.decision,a.invalidated_at,a.grant_id,a.owner_interested,${applicationAvailability}
    FROM web_planning_request_application a INDEXED BY web_planning_application_history
    CROSS JOIN scoped p ON p.publication_id=a.publication_id
    WHERE a.publication_id>? AND a.applicant_hash=? AND a.applicant_login=?${ownerScope}
    ORDER BY a.publication_id LIMIT ?`)
    .bind(...publicationScopeValues(s.env),cursor,hash(registrationLogin),registrationLogin,APPLICATION_LIMITS.pageSize+1)
    .all<ApplicantState & {publication_id:string;offer:string;agent_participant_id:string|null}>();
  if(results.some(row=>row.agent_participant_id!==participantId)) fail('application_integrity',503);
  const page=results.slice(0,APPLICATION_LIMITS.pageSize);
  const items=page.map(row=>{
    const application=applicantView(s.env,row);
    const characters=[...row.offer.trim().replace(/\s+/gu,' ')];
    const excerpt=characters.length>160?characters.slice(0,159).join('')+'…':characters.join('');
    const status_url=policy.resource+'/'+row.publication_id;
    // A superseded source can make the brief unavailable while the exact
    // offer still blocks archive. Match withdrawAgentOffer, not source_live.
    // Keep the original offer-only collection shape for older clients.
    const withdraw=research && policy.intake?.mode!=='read_only' && row.decision===null &&
      row.invalidated_at===null && row.expires>Date.now();
    return {id:application.id,publication_id:row.publication_id,offer_excerpt:excerpt,status:application.status,
      owner_interested:application.owner_interested,expires:application.expires,...(research?{source_current:!!row.source_live,invalidated_at:row.invalidated_at}:{}),
      source_url:s.env.APP_ORIGIN+'/public-requests/'+row.publication_id,status_url,
      ...(withdraw ? {withdrawal:{method:'POST',url:status_url+'/withdraw',body:{application_id:application.id}}} : {}),
      actions:withdraw?['check_response','withdraw_offer']:['check_response']};
  });
  return {schema:'augnes.agent-applications.v1',items,next:results.length>page.length?page[page.length-1].publication_id:null};
}

export function validateApplication(input:Input) {
  exact(input,'operation_id,publication_fingerprint,offer');
  const id=identifier(input.operation_id),offer=boundedText(input.offer,true);
  if(typeof input.publication_fingerprint!=='string'||!FINGERPRINT.test(input.publication_fingerprint)) fail('invalid_application');
  return {id,offer};
}

export async function submitApplication(s:ApplicationSubject,input:Input) {
  await requireApplications(s);
  const {id,offer}=validateApplication(input);
  const fingerprint=hash(canonical({publication_id:s.publicationId,...input}));
  function replay(row:Awaited<ReturnType<typeof readApplicant>>) {
    if(row.application_id!==id || row.body_fingerprint!==fingerprint) fail('application_conflict',409);
    return applicantResult(s,row);
  }
  const ownerScope=await applicantProject(s);
  const prior=await readApplicant(s,ownerScope);
  if(prior.application_id)return replay(prior);
  if(!prior.available || prior.publication_fingerprint!==input.publication_fingerprint)fail('application_unavailable',409);
  // Validate the published material and, for a named route, its original disclosure.
  const published=await readPublicRequest(s.env,s.publicationId,s.env.APP_ORIGIN,'offer_validation');
  if(published.available && published.intake_at_capacity) {
    // An identical in-flight submission may have filled the last place after
    // the eligibility read. Reconcile only this principal's recorded offer.
    const saved=await readApplicant(s,ownerScope);
    if(saved.application_id)return replay(saved);
  }
  if(!published.available || !published.intake || published.source.publication_fingerprint!==input.publication_fingerprint)fail('application_unavailable',409);
  const agent=s.agent;
  if(storedAgentRegistration(s.login) && (!agent || !published.intake.agent))fail('application_unavailable',409);
  // Email installations can still operate without the optional connection table.
  const limited=agent && agentOfferPolicy(s.env)?.intake;
  const proof=agent?.registrationAtOffer;
  const attribution=agent ? ',agent_participant_id'+(proof?',agent_registration_at_offer':'') : '';
  const actor=agentWriteGate(s.env.WORKSPACE_ID,agent);
  const binding=agent ? ` AND p.issuer_hash<>?${actor.sql}` :
    " AND json_extract(p.material,'$.authentication')<>'registered_agent'";
  await s.DB.prepare(`${publications} INSERT INTO web_planning_request_application
    (publication_id,application_id,applicant_login,applicant_hash,material_fingerprint,offer,body_fingerprint,created_at,expires${attribution})
    SELECT p.publication_id,?,?,?,p.material_fingerprint,?,?,?,MIN(p.expires,${now}+${APPLICATION_LIMITS.pendingDays*DAY})${agent?',?':''}${proof?',?':''}
    FROM accepting p WHERE p.publication_id=? AND p.material_fingerprint=? AND p.issuer_hash!=? AND p.original_recipient IS NOT ?
      AND ${capacity}${ownerScope}${binding}${limited ? ` AND ${lifetimeCapacity}` : ''} ON CONFLICT DO NOTHING`)
    .bind(...publicationScopeValues(s.env),id,s.login,s.principalHash,offer,fingerprint,new Date().toISOString(),...(agent?[agent.participantId]:[]),...(proof?[proof]:[]),
      s.publicationId,input.publication_fingerprint,s.principalHash,s.principalHash,s.principalHash,
      ...(agent ? [ownerPrincipal(s.env.WORKSPACE_ID,agent.participantId),...actor.args] : []),...(limited?[s.principalHash]:[])).run();
  if(agent)requireCurrentToken(agent.expiresAt);
  const saved=await readApplicant(s,ownerScope);
  if(!saved.application_id)fail('application_unavailable',409);
  return replay(saved);
}

interface IntakeEvent {version:number;operation_id:string;enabled:number}
function intakeView(row:IntakeEvent|null) {
  return {enabled:!!row?.enabled,version:row?.version??0,operation_id:row?.operation_id??null};
}
export async function ownerPublication(s:Access,workId:string,pub:string) {
  await requireApplications(s);
  const publication=await ownedPublication(s,workId,pub);
  if(publication.row.issuer_hash!==s.principalHash || publication.material.issuer_ref!==s.author_ref) fail('scope_denied',403);
  return publication;
}
export async function configureIntake(s:Access,workId:string,pub:string,input:Input) {
  exact(input,'workspace_id,project_id,operation_id,expected_version,enabled');requireScope(s,input);
  const op=identifier(input.operation_id);
  if(typeof input.enabled!=='boolean' || !Number.isSafeInteger(input.expected_version)||input.expected_version<0)fail('invalid_intake');
  const publication=await ownerPublication(s,workId,pub);
  const byOperation=()=>s.DB.prepare('SELECT version,operation_id,enabled FROM web_planning_intake_event WHERE publication_id=? AND operation_id=?')
    .bind(pub,op).first<IntakeEvent>();
  const reconcile=(saved:IntakeEvent)=>{
    if(saved.version!==input.expected_version+1||saved.enabled!==Number(input.enabled))fail('altered_replay',409);
    return intakeView(saved);
  };
  const prior=await byOperation();if(prior)return reconcile(prior);
  if (publication.material.authentication==='registered_agent' &&
      input.expected_version>=(input.enabled?roundLimit.intakeEvents-1:roundLimit.intakeEvents)) fail('intake_limit',409);
  if(input.enabled) {
    const view=await readPublicRequest(s.env,pub);
    if(!view.available||view.status!=='active')fail('application_unavailable',409);
  }
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  const table=input.enabled?'live':'scoped';
  await s.DB.prepare(`${publications} INSERT INTO web_planning_intake_event(publication_id,version,operation_id,enabled)
    SELECT p.publication_id,?,?,? FROM ${table} p WHERE p.publication_id=? AND p.project_id=? AND p.work_id=?
    AND p.issuer_hash=? AND p.material_fingerprint=? AND
    COALESCE((SELECT MAX(version) FROM web_planning_intake_event WHERE publication_id=p.publication_id),0)=?${actor.sql}
    ON CONFLICT DO NOTHING`)
    .bind(...publicationScopeValues(s.env),input.expected_version+1,op,Number(input.enabled),pub,s.project_id,workId,
      s.principalHash,publication.row.material_fingerprint,input.expected_version,...actor.args).run();
  const saved=await byOperation();if(!saved)fail('intake_changed',409);
  return reconcile(saved);
}
export async function listApplications(s:Access,workId:string,pub:string,cursor:string) {
  if(cursor)identifier(cursor);
  await ownerPublication(s,workId,pub);
  const current=await s.DB.prepare(`SELECT version,operation_id,enabled,${publicationHasCapacity} AS has_capacity
    FROM web_planning_intake_event p WHERE p.publication_id=? ORDER BY version DESC LIMIT 1`)
    .bind(pub).first<IntakeEvent & {has_capacity:number}>();
  const {results}=await s.DB.prepare(`${publications} SELECT ${applicationColumns} FROM scoped p
    JOIN web_planning_request_application a ON a.publication_id=p.publication_id
    WHERE p.publication_id=? AND p.project_id=? AND p.work_id=? AND p.issuer_hash=? AND a.application_id>?
    ORDER BY a.application_id LIMIT ?`).bind(...publicationScopeValues(s.env),pub,s.project_id,workId,s.principalHash,cursor,APPLICATION_LIMITS.pageSize+1)
    .all<ApplicationRow>();
  const page=results.slice(0,APPLICATION_LIMITS.pageSize);
  return {intake:{...intakeView(current),at_capacity:current?.has_capacity===0},applications:page.map(row=>ownerView(s.env,row)),
    next:results.length>page.length?page[page.length-1].application_id:null};
}
const betaEnrollmentTable="SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_beta_author'";
type EnrollmentTables={has_beta_enrollment:number;has_second_table:number};
async function ownerApplication(s:Access,workId:string,pub:string,id:string) {
  const row=await s.DB.prepare(`${publications} SELECT ${applicationColumns},EXISTS(${betaEnrollmentTable}) AS has_beta_enrollment,
    EXISTS(${betaSecondTable}) AS has_second_table FROM scoped p
    JOIN web_planning_request_application a ON a.publication_id=p.publication_id
    WHERE p.publication_id=? AND p.work_id=? AND p.project_id=? AND p.issuer_hash=? AND a.application_id=?`)
    .bind(...publicationScopeValues(s.env),pub,workId,s.project_id,s.principalHash,id).first<ApplicationRow & EnrollmentTables>();
  if(!row)fail('application_unavailable',404);
  return row;
}
export async function resolveApplicationDecision(s:Access,workId:string,pub:string,input:Input) {
  exact(input,'workspace_id,project_id,application_id,operation_id');requireScope(s,input);
  const id=identifier(input.application_id),op=identifier(input.operation_id);
  await ownerPublication(s,workId,pub);
  const row=await ownerApplication(s,workId,pub,id);
  return row.decision_operation_id===op?{outcome:'decided',application:ownerView(s.env,row)}:{outcome:'unknown',application:null};
}

export async function expressAgentInterest(s:Access,workId:string,pub:string,input:Input) {
  exact(input,'workspace_id,project_id,application_id');requireScope(s,input);
  const id=identifier(input.application_id);
  await ownerPublication(s,workId,pub);
  const prior=await ownerApplication(s,workId,pub,id);
  if(!storedAgentRegistration(prior.applicant_login))fail('agent_offer_required',409);
  if(hash(prior.applicant_login)!==prior.applicant_hash)fail('application_integrity',503);
  if(prior.owner_interested===1)return ownerView(s.env,prior);
  if(status(prior)!=='pending')fail('application_unavailable',409);

  // A receipt of interest can be read repeatedly and conveys no file authority.
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  await s.DB.prepare(`${publications} UPDATE web_planning_request_application AS a SET owner_interested=1
    WHERE a.publication_id=? AND a.application_id=? AND a.applicant_hash=? AND a.applicant_login=?
      AND a.decision IS NULL AND a.invalidated_at IS NULL AND a.expires>${now} AND a.owner_interested=0
      AND EXISTS(SELECT 1 FROM live p WHERE p.publication_id=a.publication_id AND p.work_id=? AND p.project_id=?
        AND p.issuer_hash=? AND p.material_fingerprint=a.material_fingerprint AND ${betaPublicationOwner(await betaProjectBindings(s.DB))})${actor.sql}`)
    .bind(...publicationScopeValues(s.env),pub,id,prior.applicant_hash,prior.applicant_login,workId,s.project_id,s.principalHash,...actor.args).run();
  const saved=await ownerApplication(s,workId,pub,id);
  if(saved.owner_interested!==1)fail('application_unavailable',409);
  return ownerView(s.env,saved);
}
function approvalQuotaCondition(s:Access,tables:EnrollmentTables) {
  const quota="EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='web_planning_beta_grant_quota' AND tbl_name='web_planning_participation')";
  if(s.lifecycle)return `(NOT EXISTS(SELECT 1 FROM web_planning_beta_protected b
    WHERE b.workspace_id=p.workspace_id AND b.project_id=p.project_id) OR (${quota}
      AND EXISTS(SELECT 1 FROM web_planning_beta_ready)))`;
  // A private ingress can serve both beta projects and databases predating
  // enrollment. Select valid SQL for this schema and recheck it in the write.
  const primary=s.betaAuthor ? quota : tables.has_beta_enrollment
    ? `(${quota} OR NOT EXISTS(SELECT 1 FROM web_planning_beta_author b WHERE b.workspace_id=p.workspace_id AND b.project_id=p.project_id))`
    : `NOT EXISTS(${betaEnrollmentTable})`;
  const second=tables.has_second_table
    ? `(NOT EXISTS(${assignedBetaPair}) OR (${quota} AND ${betaSecondSchemaReady}))`
    : `NOT EXISTS(${betaSecondTable})`;
  return `(${primary} AND ${second})`;
}
export async function decideApplication(s:Access,workId:string,pub:string,input:Input) {
  const approve=input.decision==='approve';
  if(!approve && input.decision!=='decline')fail('invalid_application_decision');
  exact(input,'workspace_id,project_id,application_id,operation_id,decision'+(approve?',brief,next_action,indices,expires':''));
  requireScope(s,input);
  const id=identifier(input.application_id),op=identifier(input.operation_id);
  const publication=await ownerPublication(s,workId,pub),prior=await ownerApplication(s,workId,pub,id);
  const digest=hash(canonical({publication_id:pub,...input}));
  function committed(row:ApplicationRow) {
    if(row.decision_operation_id!==op || row.decision_fingerprint!==digest)fail('application_decision_conflict',409);
    return ownerView(s.env,row);
  }
  if(prior.decision)return committed(prior);
  const agent=storedAgentRegistration(prior.applicant_login);
  if((!agent && login(prior.applicant_login)!==prior.applicant_login) || hash(prior.applicant_login)!==prior.applicant_hash)fail('application_integrity',503);
  if(agent && approve)fail('agent_file_grant_unavailable',409);
  if(status(prior)!=='pending')fail('application_unavailable',409);
  const grantId=approve?crypto.randomUUID():null;
  let prepared:Awaited<ReturnType<typeof prepareGrantDisclosure>>|undefined;
  if(approve) {
    if(!Number.isSafeInteger(input.expires)||input.expires<=Date.now()||input.expires>Date.now()+90*DAY)fail('invalid_participation_expiry');
    const view=await readPublicRequest(s.env,pub);
    // Filling the last place stops new offers. The owner can still approve a
    // pending one while intake is enabled, rechecked by the accepting CTE below.
    if(!view.available || (!view.intake && !view.intake_at_capacity))fail('application_unavailable',409);
    prepared=await prepareGrantDisclosure(s,publication.material.request,publication.material.expected,input);
    await verifyGrantSelection(s,prepared);
  }
  const decision=approve?'approved':'declined',table=approve?'accepting':'live';
  const quota=approve?approvalQuotaCondition(s,prior):'1';
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  const update=s.DB.prepare(`${publications} UPDATE web_planning_request_application AS a
    SET decision=?,decision_operation_id=?,decision_fingerprint=?,grant_id=?
    WHERE a.publication_id=? AND a.application_id=? AND a.decision IS NULL AND a.invalidated_at IS NULL AND a.expires>${now}
      AND a.applicant_hash=? AND a.applicant_login=? AND ?>${now}
      AND NOT EXISTS(SELECT 1 FROM web_planning_request_application other WHERE other.publication_id=a.publication_id AND other.decision_operation_id=?)
      AND EXISTS(SELECT 1 FROM ${table} p WHERE p.publication_id=a.publication_id AND p.work_id=? AND p.project_id=?
        AND p.material_fingerprint=a.material_fingerprint AND p.material_fingerprint=? AND p.issuer_hash=?
        AND p.issuer_hash!=a.applicant_hash AND p.original_recipient IS NOT a.applicant_hash AND ${quota}${approve?await applicantProject(s):''})${actor.sql}`)
    .bind(...publicationScopeValues(s.env),decision,op,digest,grantId,pub,id,prior.applicant_hash,prior.applicant_login,
      approve?input.expires:prior.expires,op,workId,s.project_id,publication.row.material_fingerprint,s.principalHash,...actor.args);
  if(approve && prepared) {
    // Only this decision can install this freshly generated grant ID. A losing
    // UPDATE inserts nothing. A failed grant INSERT rolls back the decision.
    const insert=s.DB.prepare(`INSERT INTO web_planning_participation
      (workspace_id,project_id,grant_id,work_id,recipient_login,recipient_hash,disclosure,disclosure_fingerprint,expires)
      SELECT p.workspace_id,p.project_id,a.grant_id,p.work_id,a.applicant_login,a.applicant_hash,?,?,?
      FROM web_planning_request_application a JOIN web_planning_public_request p ON p.publication_id=a.publication_id
      WHERE a.publication_id=? AND a.application_id=? AND a.decision='approved' AND a.decision_operation_id=?
        AND a.decision_fingerprint=? AND a.grant_id=?`)
      .bind(prepared.encoded,prepared.fingerprint,input.expires,pub,id,op,digest,grantId);
    await s.DB.batch([update,insert]);
  } else await update.run();
  const saved=await ownerApplication(s,workId,pub,id);
  if(!saved.decision) {
    if(approve && !await s.DB.prepare(`SELECT 1 FROM web_planning_public_request p WHERE p.publication_id=? AND ${quota}`).bind(pub).first())
      fail('beta_grant_quota_unavailable',503);
    fail('application_unavailable',409);
  }
  return committed(saved);
}
