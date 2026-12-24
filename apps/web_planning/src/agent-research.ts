import { requireScope, type Access, type ApplicationSubject, type Environment } from './access';
import { collaborationMode, mayOffer } from './agent-round-policy';
import { admitsRegistration, agentApplicantKey, agentOfferPolicy, researchAvailability, storedAgentRegistration } from './agent-offer-policy';
import { controlSchema, credentialAtBinding } from './agent-control';
import { agentWriteGate, requireCurrentToken } from './agent-connection';
import { canonical, canonicalBytes, fail, hash, type WorkRef } from './contract';
import { ownerPublication, publications, publicationScopeValues, type listRegistrationApplications } from './request-applications';
import { publicationHasCapacity } from './application-limits';
import { betaPublicationOwner } from './beta-enrollment';
import { checkResearchStep, researchInput, researchLimit, researchPresets, researchState,
  type ResearchInput, type ResearchEvent } from './agent-research-contract';
import type { Database } from './store';

type Round = {fingerprint:string;availability:Awaited<ReturnType<typeof researchAvailability>>|undefined};
type Principal = {owner:Access;work:string;application:string;round?:Round} | {agent:ApplicationSubject};
type Store = {DB:Database;env:Environment};
type Thread = {
  workspace_id:string;project_id:string;work_id:string;issuer_hash:string;
  publication_id:string;application_id:string;material_fingerprint:string;
  participant_id:string;applicant_hash:string;applicant_login:string;
  pending:number;source:'accepting'|'current'|'inactive';available_bytes:number|null;expires:number;
  source_revision:number;source_fingerprint:string;authentication:string;
};
type Row = {
  version:number;kind:string;operation_id:string;operation_digest:string;recorded_at:string;
  applicant_hash:string;participant_id:string;material_fingerprint:string;
  payload:string;payload_bytes:number;result_digest:string|null;
};

const projectOwner=betaPublicationOwner('web_planning_beta_projects');
const now="CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)";
const connection=`c.workspace_id=p.workspace_id AND c.connection_key=a.applicant_login AND c.participant_id=a.agent_participant_id`;
const verifiedConnection=`EXISTS (SELECT 1 FROM web_planning_agent_connection c WHERE ${connection})`;
const currentRequest=`EXISTS (SELECT 1 FROM live l WHERE l.publication_id=p.publication_id)`;
const pending=`a.decision IS NULL AND a.invalidated_at IS NULL AND a.expires>${now}`;
const active=`${pending} AND ${currentRequest}`;
const intake=`EXISTS (SELECT 1 FROM accepting o WHERE o.publication_id=p.publication_id)`;
const meter=`EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='web_planning_agent_research_meter')
  AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='view' AND name='web_planning_beta_inventory'
    AND instr(sql,'web_planning_agent_research')>0)`;
const capacity=`FROM web_planning_beta_scope u JOIN web_planning_beta_work w USING(workspace_id,project_id)
  WHERE u.workspace_id=p.workspace_id AND u.project_id=p.project_id AND u.principal_hash=p.issuer_hash
    AND w.work_id=p.work_id AND w.archived=0 AND u.archived=0 AND ${meter}`;

async function loadThread(s:Store, pub:string, who:Principal, metered:number, checkedFingerprint?:string) {
  let filter:string, values:string[];
  if ('owner' in who) {
    const fingerprint=checkedFingerprint??(await ownerPublication(who.owner,who.work,pub)).row.material_fingerprint;
    if (who.round && who.round.fingerprint!==fingerprint) fail('research_changed',409);
    filter='p.work_id=? AND p.project_id=? AND p.issuer_hash=? AND a.application_id=? AND p.material_fingerprint=?';
    values=[who.work,who.owner.project_id,who.owner.principalHash,who.application,fingerprint];
  } else {
    const a=who.agent;
    if (!a.agent)fail('research_role_required',403);
    filter='a.applicant_hash=? AND a.applicant_login=? AND a.agent_participant_id=?';
    values=[a.principalHash,a.login,a.agent.participantId];
  }
  const controlled=await controlSchema(s.DB);
  // One scoped lookup. NULL blocks writes. A zero or negative balance
  // outside the completion reserve can still allow a closing event.
  const t=await s.DB.prepare(`${publications}
    SELECT p.workspace_id,p.project_id,p.work_id,p.issuer_hash,p.publication_id,p.material_fingerprint,
      json_extract(p.material,'$.authentication') AS authentication,
      json_extract(p.material,'$.request.revision') AS source_revision,
      json_extract(p.material,'$.request.fingerprint') AS source_fingerprint,
      a.application_id,a.agent_participant_id AS participant_id,a.applicant_hash,a.applicant_login,a.expires,
      (${pending}) AS pending,
      CASE WHEN ${intake} THEN 'accepting' WHEN ${currentRequest} THEN 'current' ELSE 'inactive' END AS source,
      ${controlled?'c.control_version':'0'} AS control_version,
      ${metered ? `(SELECT u.storage_bytes-u.reserve_bytes-u.bytes_used ${capacity}
        AND u.bytes_used<u.storage_bytes)` : 'NULL'} AS available_bytes
    FROM scoped p JOIN web_planning_request_application a USING(publication_id)
    JOIN web_planning_agent_connection c ON ${connection}
    WHERE p.publication_id=? AND ${filter} AND a.material_fingerprint=p.material_fingerprint
      AND a.grant_id IS NULL AND a.decision IS NOT 'approved'
      AND a.agent_participant_id IS NOT NULL AND ${projectOwner}`)
    .bind(...publicationScopeValues(s.env),pub,...values).first<Thread & {control_version:number}>();
  if (!t)fail('research_unavailable',404);
  if (!storedAgentRegistration(t.applicant_login) || hash(t.applicant_login)!==t.applicant_hash)fail('research_integrity',503);
  const credential=controlled ? await credentialAtBinding(s.DB,t.workspace_id,{
    participant_id:t.participant_id,connection_key:t.applicant_login,control_version:t.control_version,
  }) : t.applicant_login;
  // The accepting CTE is a subset of live. A positive intake check
  // establishes the current source without rescanning its history.
  const current_source=t.source==='accepting'||t.source==='current';
  return {...t,controlled,credential,current_source,active:current_source && !!t.pending};
}

type Binding=Pick<Thread,'workspace_id'|'project_id'|'publication_id'|'application_id'|'applicant_hash'|
  'participant_id'|'material_fingerprint'>;
function identity(t:Binding) {
  return {publication:t.publication_id,application:t.application_id,source:t.material_fingerprint,
    participant:t.participant_id,applicant:t.applicant_hash};
}
function inputDigest(t:Binding,input:ResearchInput) {
  return hash(canonical({binding:identity(t),input}));
}
function resultDigest(t:Binding,r:Extract<ResearchInput,{kind:'result'}>) {
  return hash(canonical({binding:identity(t),review:r.review,verification:r.verification,uncertainty:r.uncertainty}));
}

// Replay the saved sequence independently of today's admission and quota.
// The offline inventory check uses the same validator before repairing totals.
export async function researchHistory(db:Database,t:Binding,expected?:ResearchInput) {
  const {results}=await db.prepare(`SELECT * FROM web_planning_agent_research WHERE
    workspace_id=? AND project_id=? AND publication_id=? AND application_id=? ORDER BY version LIMIT ?`)
    .bind(t.workspace_id,t.project_id,t.publication_id,t.application_id,researchLimit.events+1).all<Row>();
  const events:ResearchEvent[]=[];
  let matched=false;
  for (const row of results) {
    let input:ResearchInput;
    try {
      input=researchInput(JSON.parse(row.payload),row.kind==='result');
      checkResearchStep(input,researchState(events,true,true,true,true));
    } catch {fail('research_integrity',503);}
    if (row.version!==events.length+1 || row.version>researchLimit.events || row.participant_id!==t.participant_id ||
        row.applicant_hash!==t.applicant_hash || row.material_fingerprint!==t.material_fingerprint ||
        row.operation_id!==input.operation_id || input.expected_version!==events.length || input.kind!==row.kind ||
        inputDigest(t,input)!==row.operation_digest || row.payload!==canonical(input) ||
        row.payload_bytes!==canonicalBytes(input))fail('research_integrity',503);
    if (expected && row.operation_id===expected.operation_id) {
      if (row.operation_digest!==inputDigest(t,expected)) fail('altered_replay',409);
      matched=true;
    }
    const {expected_version,...event}=input;
    const meta={at:row.recorded_at,version:row.version};
    if (event.kind==='result' && input.kind==='result') {
      const permit=events.at(-1);
      if (permit?.kind!=='allow' || row.result_digest!==resultDigest(t,input))fail('research_integrity',503);
      events.push({...event,...meta,result_digest:row.result_digest,basis:permit.basis,predecessor:permit.predecessor});
    } else if (event.kind!=='result')events.push({...event,...meta});
  }
  if (expected && !matched) fail('research_changed',409);
  return events;
}

const targetFilter=`r.workspace_id=? AND r.project_id=? AND r.revision=w.head_revision AND w.archived=0
  AND json_extract(r.envelope,'$.recorded_at')>=?
  AND NOT EXISTS(SELECT 1 FROM web_planning_erased e WHERE
    e.workspace_id=r.workspace_id AND e.project_id=r.project_id AND e.work_id=r.work_id)`;
const targetTable='web_planning_beta_work w JOIN web_planning_revision r USING(workspace_id,project_id,work_id)';
async function targets(s:Store,t:Thread,since:string) {
  // The private project and target stay on the owner's side of the exchange.
  const {results}=await s.DB.prepare(`SELECT r.work_id,r.revision,r.fingerprint,
    substr(json_extract(r.envelope,'$.definition.goal'),1,140) AS title FROM ${targetTable}
    WHERE ${targetFilter} ORDER BY w.recorded_at DESC,r.work_id LIMIT 32`)
    .bind(t.workspace_id,t.project_id,since).all<WorkRef & {title:string}>();
  return results;
}

const predecessorFilter=`e.workspace_id=? AND e.project_id=? AND e.publication_id=? AND e.material_fingerprint=?
  AND e.participant_id<>? AND e.kind='result' AND json_extract(e.payload,'$.successor_consent')=1
  AND b.agent_participant_id=e.participant_id AND b.applicant_hash=e.applicant_hash
  AND b.material_fingerprint=e.material_fingerprint AND e.application_id<>? AND b.invalidated_at IS NULL
  AND EXISTS (SELECT 1 FROM web_planning_agent_connection c WHERE c.workspace_id=e.workspace_id
    AND c.connection_key=b.applicant_login AND c.participant_id=e.participant_id)`;
const predecessorTable=`web_planning_agent_research e JOIN web_planning_request_application b
    USING(publication_id,application_id)`;
const predecessorValues=(t:Thread)=>[t.workspace_id,t.project_id,t.publication_id,t.material_fingerprint,t.participant_id,t.application_id];

async function predecessors(s:Store,t:AdmittedThread) {
  const registration=t.controlled?'b.agent_registration_at_offer':'NULL';
  const {results}=await s.DB.prepare(`SELECT e.result_digest AS digest,b.applicant_login,${registration} AS offered_by,
    substr(json_extract(e.payload,'$.review.claims[0].after'),1,160) AS summary
    FROM ${predecessorTable} WHERE ${predecessorFilter} ORDER BY e.recorded_at DESC,e.result_digest LIMIT 75`)
    .bind(...predecessorValues(t)).all<{digest:string;applicant_login:string;offered_by:string|null;summary:string}>();
  return results.map(({digest,applicant_login,offered_by,summary})=>({digest,applicant:offered_by??storedAgentRegistration(applicant_login),summary}));
}

async function sharedReview(s:Store,t:Thread,digest:string,version:number) {
  // Check the named permission again on the very read that discloses material.
  // Never include the first offer, an identity, other results or owner notes.
  const source=await s.DB.prepare(`${publications} SELECT e.application_id,e.applicant_hash,e.participant_id,e.payload
    FROM ${predecessorTable} WHERE ${predecessorFilter} AND e.result_digest=? AND EXISTS(
      SELECT 1 FROM live p JOIN web_planning_request_application a USING(publication_id)
      JOIN web_planning_agent_research m USING(publication_id,application_id)
      WHERE p.publication_id=e.publication_id AND a.application_id=? AND a.agent_participant_id=? AND ${active}
        AND m.version=? AND m.kind='allow' AND json_extract(m.payload,'$.predecessor')=e.result_digest
        AND NOT EXISTS(SELECT 1 FROM web_planning_agent_research later WHERE later.publication_id=m.publication_id
          AND later.application_id=m.application_id AND later.version>m.version))`)
    .bind(...publicationScopeValues(s.env),...predecessorValues(t),digest,t.application_id,t.participant_id,version)
    .first<Pick<Thread,'application_id'|'participant_id'|'applicant_hash'> & {payload:string}>();
  if (!source)return null;
  const input=researchInput(JSON.parse(source.payload),true);
  if (input.kind!=='result'||!input.successor_consent||resultDigest({...t,...source},input)!==digest)fail('research_integrity',503);
  return {result_digest:digest,category:input.category,review:input.review,
    verification:input.verification,uncertainty:input.uncertainty};
}

// Admission is a property of this connection and request today. It is never
// inferred from an offer, an earlier permission or a matching display label.
function eligible(s:Store,t:AdmittedThread) {
  const policy=agentOfferPolicy(s.env), id=storedAgentRegistration(t.credential);
  return !!(policy && id && admitsRegistration(policy,id) && mayOffer(s.env,policy,t.publication_id,t.authentication==='registered_agent')
    && t.credential===agentApplicantKey(policy.issuer,id));
}

const applicationMatch=`p.workspace_id=? AND p.project_id=? AND p.work_id=? AND p.issuer_hash=?
  AND p.publication_id=? AND a.application_id=? AND a.agent_participant_id=? AND a.applicant_hash=?
  AND a.applicant_login=? AND p.material_fingerprint=? AND a.material_fingerprint=p.material_fingerprint
  AND a.grant_id IS NULL AND a.decision IS NOT 'approved' AND ${verifiedConnection} AND ${projectOwner}`;
type AdmittedThread=Awaited<ReturnType<typeof loadThread>>;
function viewState(s:Store,t:AdmittedThread,events:ResearchEvent[]) {
  const permitted=eligible(s,t) && t.active;
  // Check room for one complete result as well as the permission itself.
  // Each append checks current usage again. No storage is preallocated.
  const available=t.available_bytes??0;
  const room=available>=researchLimit.resultBytes;
  return researchState(events, permitted && t.source==='accepting' && available>=2*researchLimit.resultBytes,
    permitted && room, t.available_bytes!==null, room);
}

async function appendEvent(s:Store,t:AdmittedThread,who:Principal,events:ResearchEvent[],input:ResearchInput) {
  // Both an existing operation and a competing insert are reconciled by
  // digest against the complete, validated history returned to the caller.
  if (events.some(e=>e.operation_id===input.operation_id)) return;
  if (input.expected_version!==events.length)fail('research_changed',409);
  const bytes=canonicalBytes(input);
  if (bytes>researchLimit.resultBytes)fail('research_too_large',413);
  const state=viewState(s,t,events);
  checkResearchStep(input,state);
  const result=input.kind==='result'? resultDigest(t,input):null;
  if (result && events.some(e=>e.kind==='result' && e.result_digest===result))fail('duplicate_result',409);
  const authority='agent' in who ? who.agent.agent : who.owner.agentAuthority;
  if (!authority && ('agent' in who || who.round)) fail('agent_not_admitted',403);
  const expiry=authority?.expiresAt;
  if (expiry!==undefined) requireCurrentToken(expiry);
  const actor=agentWriteGate(s.env.WORKSPACE_ID,authority);
  const values=actor.args;
  let gate=actor.sql;
  if ('agent' in who) gate+=` AND ${active}`;
  if (input.kind==='allow') {
    gate+=` AND ${active} AND ${intake}`;
    if (input.predecessor) {
      gate+=` AND EXISTS (SELECT 1 FROM ${predecessorTable} WHERE ${predecessorFilter} AND e.result_digest=?)`;
      values.push(...predecessorValues(t),input.predecessor);
    }
  }
  if (input.kind==='record_use') {
    gate+=` AND EXISTS (SELECT 1 FROM ${targetTable} WHERE ${targetFilter}
      AND r.work_id=? AND r.revision=? AND r.fingerprint=?)`;
    values.push(t.workspace_id,t.project_id,state.result!.at,input.target.work_id,input.target.revision,input.target.fingerprint);
  }
  // Only closing actions may use the portfolio's existing completion reserve.
  const growth=input.kind==='allow'||input.kind==='result'||input.kind==='recheck';
  const required=input.kind==='allow' ? 2*researchLimit.resultBytes : growth ? researchLimit.resultBytes : bytes;
  await s.DB.prepare(`${publications}
    INSERT INTO web_planning_agent_research
      (workspace_id,project_id,publication_id,application_id,version,operation_id,participant_id,applicant_hash,
       material_fingerprint,kind,payload,payload_bytes,operation_digest,result_digest,recorded_at)
    SELECT p.workspace_id,p.project_id,p.publication_id,a.application_id,?,?,a.agent_participant_id,a.applicant_hash,
      p.material_fingerprint,?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')
    FROM scoped p JOIN web_planning_request_application a USING(publication_id)
    WHERE ${applicationMatch}
      AND coalesce((SELECT max(version) FROM web_planning_agent_research e
        WHERE e.publication_id=p.publication_id AND e.application_id=a.application_id),0)=?
      AND EXISTS(SELECT 1 ${capacity} AND u.bytes_used+?<=u.storage_bytes${growth?'-u.reserve_bytes':''})${gate}
    ON CONFLICT DO NOTHING`)
    .bind(...publicationScopeValues(s.env),events.length+1,input.operation_id,input.kind,canonical(input),bytes,
      inputDigest(t,input),result,t.workspace_id,t.project_id,t.work_id,t.issuer_hash,t.publication_id,t.application_id,
      t.participant_id,t.applicant_hash,t.applicant_login,t.material_fingerprint,events.length,required,...values).run();
  if (expiry!==undefined) requireCurrentToken(expiry);
}

// Only a prior applicant can discover a link from their private history.
// The new public brief contains no prior offer, identity, review or grant.
async function followUps(s:Store, prior:string[]) {
  const links=new Map<string,{publication_id:string;request_json_url:string}>();
  if (collaborationMode(s.env)!=='public-text-v1' || !prior.length ||
      !(await researchAvailability(s.DB,s.env))?.metered) return links;
  const {results}=await s.DB.prepare(`${publications} SELECT old.publication_id AS prior,p.publication_id AS id
    FROM scoped old JOIN accepting p ON p.workspace_id=old.workspace_id AND p.project_id=old.project_id
      AND p.work_id=old.work_id AND p.issuer_hash=old.issuer_hash
      AND json_extract(p.material,'$.follows')=old.publication_id
    WHERE old.publication_id IN (SELECT value FROM json_each(?))
      AND json_extract(p.material,'$.authentication')='registered_agent' AND ${projectOwner}
      AND ${publicationHasCapacity} LIMIT 10`).bind(...publicationScopeValues(s.env),JSON.stringify(prior))
    .all<{prior:string;id:string}>();
  for (const item of results) links.set(item.prior,{publication_id:item.id,request_json_url:'/public-requests/'+item.id+'.json'});
  return links;
}

export async function researchThread(s:Store,pub:string,who:Principal,body?:unknown) {
  const round='owner' in who ? who.round : undefined;
  const ready=round?.availability===undefined ? await researchAvailability(s.DB,s.env) : round.availability;
  if (!ready)fail('research_unavailable',404);
  let t=await loadThread(s,pub,who,ready.metered,round?.fingerprint), events=await researchHistory(s.DB,t);
  if (body!==undefined) {
    if ('owner' in who) {
      if(!body || typeof body!=='object' || Array.isArray(body))fail('invalid_body');
      const scoped=body as Record<string,unknown>;
      requireScope(who.owner,scoped);
      const {workspace_id,project_id,...input}=scoped;
      body=input;
    }
    const input=researchInput(body,'agent' in who);
    await appendEvent(s,t,who,events,input);
    t=await loadThread(s,pub,who,ready.metered);
    events=await researchHistory(s.DB,t,input);
  }
  const state=viewState(s,t,events);
  const summary={schema:'augnes.agent-research.v1',publication_id:pub,application_id:t.application_id,
    publication_fingerprint:t.material_fingerprint,request:{revision:t.source_revision,fingerprint:t.source_fingerprint},
    version:events.length,source_current:t.current_source,eligible:t.active && eligible(s,t),expires:t.expires,
    recheck_required:state.recheck || (!t.current_source && !!state.result),
    limits:researchLimit};
  if ('owner' in who) return {...summary,events,actions:state.owner,presets:researchPresets(),
    predecessors:state.owner.includes('allow')?await predecessors(s,t):[],
    targets:state.result && state.owner.includes('record_use')?await targets(s,t,state.result.at):[]};
  const predecessor=state.agent.length && state.allowed?.predecessor?
    await sharedReview(s,t,state.allowed.predecessor,state.allowed.version):null;
  const follow_up=(await followUps(s,[pub])).get(pub);
  return {...summary,actions:follow_up?[...state.agent,'inspect_follow_up']:state.agent,predecessor,
    ...(follow_up?{follow_up}:{}),
    events:events.map(event=>{
      if(event.kind==='record_use'){
        const {target,...shared}=event;
        return shared;
      }
      return event;
    })};
}

// Only summarize the caller's existing ten-item page. Current permission and
// full feedback are always rechecked on the individual resource.
export async function researchIndex(s:ApplicationSubject, items:Awaited<ReturnType<typeof listRegistrationApplications>>['items']) {
  if (!items.length)return [];
  const {results}=await s.DB.prepare(`SELECT e.publication_id,e.application_id,e.kind,e.version,e.recorded_at,
      json_extract(e.payload,'$.change') AS change,json_extract(e.payload,'$.disposition') AS disposition
    FROM json_each(?) i JOIN web_planning_agent_research e
      ON e.publication_id=json_extract(i.value,'$.publication_id') AND e.application_id=json_extract(i.value,'$.id')
    WHERE e.workspace_id=? AND e.participant_id=? AND e.applicant_hash=? ORDER BY e.version`)
    .bind(JSON.stringify(items.map(({id,publication_id})=>({id,publication_id}))),
      s.env.WORKSPACE_ID,s.agent!.participantId,s.principalHash)
    .all<{publication_id:string;application_id:string;kind:string;version:number;recorded_at:string;change:string|null;disposition:string|null}>();
  const links=await followUps(s,items.map(i=>i.publication_id));
  return items.map(item=>{
    const follow_up=links.get(item.publication_id);
    const events=results.filter(e=>e.publication_id===item.publication_id && e.application_id===item.id);
    const last=events.at(-1),changed=events.findLast(e=>e.kind==='recheck');
    const resultsForOffer=events.filter(e=>e.kind==='result');
    const result=resultsForOffer.at(-1),review=events.findLast(e=>e.kind==='review');
    const recheck=!!changed && changed.version>Math.max(result?.version??0,review?.version??0);
    return {...item,actions:[...item.actions,'read_research',...(follow_up?['inspect_follow_up']:[])],research:{
      ...(follow_up?{follow_up}:{}),
      url:item.status_url+'/research',version:last?.version??0,updated_at:last?.recorded_at??null,
      latest_event:last?.kind??null,results:resultsForOffer.length,
      disposition:result && review && result.version<review.version && !recheck ? review.disposition : null,
      last_change:changed?.change??null,recheck_required:recheck || (item.source_current===false && !!result),
    }};
  });
}
