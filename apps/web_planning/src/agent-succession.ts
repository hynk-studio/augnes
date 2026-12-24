import { agentWriteGate } from './agent-connection';
import type { Environment } from './access';
import { recoveryReadiness } from './agent-control';
import { admitsRegistration, agentApplicantKey, storedAgentRegistration } from './agent-offer-policy';
import { ownerPrincipal, transferEnabled, type OwnerAdmission as Admission, type ProjectPolicy } from './agent-project-policy';
import { boundedText, canonical, exact, fail, FINGERPRINT, hash, UUID, workRef } from './contract';
import type { Database } from './store';

type Input=Record<string,unknown>;
type Transfer={
  workspace_id:string;transfer_id:string;project_id:string;from_id:string;to_id:string;
  from_version:number;to_version:number;lifecycle_version:number;terms:string;digest:string;
  expires:number;offered_ms:number;state:'offered'|'accepted'|'declined'|'cancelled';closed_ms:number|null;
};

const day=86_400_000;
const maxOffers=8;
const invalid=()=>fail('invalid_transfer');
const unavailable=()=>fail('transfer_unavailable',409);
const integrity=()=>fail('transfer_integrity',503);
const isId=(v:unknown):v is string=>typeof v==='string' && UUID.test(v);
const participant=(v:unknown):v is string=>typeof v==='string' && /^[a-f0-9]{32}$/.test(v);
const conditions={
  includes:'entire_private_project_history',
  retained_storage:'recipient_portfolio',
  active_capacity:'checked_on_restore',
  future_model_costs:'participant_or_explicit_provider',
  grants_inherited:false,spending_authority:false,automatic_execution:false,
} as const;

function offer(input:Input) {
  exact(input,'action,transfer_id,project_id,to_participant_id,expected,expected_version,expires,handoff,confirm');
  if(input.action!=='offer' || !isId(input.transfer_id) || !isId(input.project_id) ||
      !participant(input.to_participant_id) || typeof input.expected_version!=='number' || !Number.isSafeInteger(input.expected_version) ||
      input.expected_version<1 || !Number.isSafeInteger(input.expires)) return invalid();
  if(input.confirm!=='offer-entire-private-project') fail('confirmation_required');
  const expected=workRef(input.expected);
  if(!isId(expected.work_id) || typeof expected.fingerprint!=='string') return invalid();
  exact(input.handoff,'purpose,judgments,pending,obligations,costs');
  const handoff=Object.fromEntries(Object.entries(input.handoff).map(([k,v])=>[k,boundedText(v,true)]));
  return {project_id:input.project_id,transfer_id:input.transfer_id,to_participant_id:input.to_participant_id,
    expected_version:Number(input.expected_version),expected,expires:Number(input.expires),handoff};
}

export function transferReceipt(row:Transfer) {
  let t;
  try { t=JSON.parse(row.terms); } catch { return integrity(); }
  if(hash(row.terms)!==row.digest || t?.workspace_id!==row.workspace_id || t.schema!=='augnes.private-project-transfer.v1' ||
      t.from_participant_id!==row.from_id || t.from_version!==row.from_version || t.to_version!==row.to_version ||
      t.transfer_id!==row.transfer_id || t.project_id!==row.project_id || t.to_participant_id!==row.to_id ||
      t.expires!==row.expires || t.expected_version!==row.lifecycle_version ||
      canonical(t.conditions)!==canonical(conditions)) return integrity();
  return {terms:t,digest:row.digest,offered_ms:row.offered_ms,closed_ms:row.closed_ms,
    state:row.state==='offered' && row.expires<=Date.now()?'expired':row.state};
}

// Only a current owner sees the receipt on resume. A displaced owner can
// still retrieve the original signed-in exchange, never later revisions.
export async function receivedProject(db:Database,workspace:string,id:string,participantId:string) {
  const row=await db.prepare(`SELECT * FROM web_planning_agent_succession
    WHERE workspace_id=? AND project_id=? AND state='accepted' AND to_id=?`)
    .bind(workspace,id,participantId).first<Transfer>();
  return row ? transferReceipt(row) : integrity();
}

type OwnerAdmission = Admission & {policy:ProjectPolicy};
async function generations(env:Environment,g:OwnerAdmission,from:string,to:string) {
  const {policy}=g;
  if(!transferEnabled(env,policy) || from===to || policy.eligible==='limited') return unavailable();
  const versions=[];
  for(const id of [from,to]) {
    const proof=await recoveryReadiness(env.DB,env.WORKSPACE_ID,id);
    const current=proof && storedAgentRegistration(proof.current);
    if(!proof || !admitsRegistration(policy.verification,current) || !policy.eligible.includes(current) ||
        proof.current!==agentApplicantKey(policy.verification.issuer,current)) return unavailable();
    versions.push(proof.version);
  }
  return {from_version:versions[0],to_version:versions[1]};
}

// A whole-project transfer needs an idle, privately authored history.
// Do not shift another participant's private material, a disclosure, or
// either rolling creation allowance. These are also commit predicates.
const now='(SELECT ms FROM web_planning_beta_clock)';
// The offline custody check uses the same exclusions for a private
// explanation. Do not return counterparties or reasons to transfer callers.
export const transferHistoryChecks=[
  'project_listing','return_publication','public_request','participation','beta_issuance',
  'continuation','file','erased','beta_obligations','agent_research','revision',
].map(table=>{
  const contribution=table==='revision' ? ` AND (
    json_type(b.envelope,'$.contribution_request') IS NOT NULL OR
    json_type(b.envelope,'$.exchange.contributor') IS NOT NULL OR
    json_type(b.envelope,'$.return_use.contributor') IS NOT NULL OR
    json_type(b.envelope,'$.return_use.participant_feedback') IS NOT NULL OR
    json_type(b.envelope,'$.continuation') IS NOT NULL)` : '';
  return {reason:table==='revision'?'contribution':table,sql:`EXISTS (SELECT 1 FROM web_planning_${table} b
    WHERE b.workspace_id=p.workspace_id AND b.project_id=p.project_id${contribution})`};
});
const quiet=`p.archived=1 AND p.created_ms<=${now}-${day} AND p.initial_work_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM web_planning_beta_work b WHERE b.workspace_id=p.workspace_id
    AND b.project_id=p.project_id AND (b.created_ms IS NULL OR b.created_ms>${now}-${day} OR b.head_revision=0))
  ${transferHistoryChecks.map(check=>'AND NOT '+check.sql).join('\n  ')}`;
const guards=`(SELECT count(*) FROM sqlite_master WHERE type='trigger' AND name IN
    ('web_planning_agent_transfer_apply','web_planning_agent_transfer_replay'))=2`;

type Terms=ReturnType<typeof offer> & {from_participant_id:string;from_version:number;to_version:number;
  stored_bytes:number;work_count:number};

function eligible(workspace:string,t:Terms,g:OwnerAdmission) {
  const {expected,from_participant_id:from,to_participant_id:to}=t;
  return {
    // Keep expansion of the shared inventory views outside the nested
    // publication checks and evaluate both seats in this same statement.
    prefix:`WITH accounts AS MATERIALIZED (SELECT principal_hash,bytes_used,storage_bytes,reserve_bytes
      FROM web_planning_beta_usage WHERE workspace_id=? AND principal_hash IN (?,?)),
    idle AS MATERIALIZED (SELECT * FROM web_planning_beta_projects p
      WHERE p.workspace_id=? AND p.project_id=? AND (${quiet})),
    candidate AS MATERIALIZED (SELECT 1 FROM idle p
      JOIN web_planning_workspace w USING(workspace_id,project_id)
      JOIN web_planning_agent_owner a USING(workspace_id,principal_hash)
      JOIN web_planning_agent_connection f ON f.workspace_id=a.workspace_id AND f.participant_id=a.participant_id
      JOIN web_planning_agent_owner b ON b.workspace_id=a.workspace_id AND b.participant_id=?
      JOIN web_planning_agent_connection r ON r.workspace_id=b.workspace_id AND r.participant_id=b.participant_id
      JOIN accounts u ON u.principal_hash=b.principal_hash
      WHERE (p.principal_hash=? AND a.participant_id=?
        AND b.principal_hash=? AND f.control_version=? AND r.control_version=?)
        AND (p.lifecycle_version=? AND p.stored_bytes=? AND u.bytes_used+p.stored_bytes<=u.storage_bytes-u.reserve_bytes
        AND w.continuation_work_id=? AND w.creation_key='beta:'||(SELECT v.request_key FROM web_planning_revision v
          WHERE v.workspace_id=p.workspace_id AND v.project_id=p.project_id AND v.work_id=p.initial_work_id AND v.revision=1))
        AND (SELECT count(*) FROM web_planning_beta_work z WHERE z.workspace_id=p.workspace_id AND z.project_id=p.project_id)=?
        AND (SELECT v.fingerprint FROM web_planning_revision v WHERE v.workspace_id=p.workspace_id
          AND v.project_id=p.project_id AND v.work_id=w.continuation_work_id ORDER BY v.revision DESC LIMIT 1)=?
        AND EXISTS (SELECT 1 FROM web_planning_revision v WHERE v.workspace_id=p.workspace_id
          AND v.project_id=p.project_id AND v.work_id=w.continuation_work_id AND v.revision=? AND v.fingerprint=?)
        AND EXISTS (SELECT 1 FROM accounts s WHERE s.principal_hash=p.principal_hash) AND EXISTS (SELECT 1 FROM web_planning_beta_ready)
        AND EXISTS (SELECT 1 FROM web_planning_beta_projects s WHERE s.workspace_id=b.workspace_id AND s.principal_hash=b.principal_hash)
        AND (SELECT count(*) FROM web_planning_beta_portfolio s WHERE s.workspace_id=b.workspace_id AND s.principal_hash=b.principal_hash)<?
        AND NOT EXISTS (SELECT 1 FROM web_planning_agent_succession s WHERE s.workspace_id=p.workspace_id
          AND s.project_id=p.project_id AND s.state='accepted')
        AND ${guards} AND ${now}<?)`,
    sql:'EXISTS (SELECT 1 FROM candidate)',
    values:[workspace,ownerPrincipal(workspace,from),ownerPrincipal(workspace,to),
      workspace,t.project_id,to,ownerPrincipal(workspace,from),from,ownerPrincipal(workspace,to),
      t.from_version,t.to_version,t.expected_version,t.stored_bytes,expected.work_id,t.work_count,
      expected.fingerprint,expected.revision,expected.fingerprint,g.policy.max_projects,g.expiresAt],
  };
}

const owned='workspace_id=? AND (from_id=? OR to_id=?)';

export async function transfers(env:Environment,g:OwnerAdmission,body:Input|undefined,ready:boolean) {
  const {WORKSPACE_ID:w,DB:db}=env;
  const me=g.participantId;
  const enabled=ready && transferEnabled(env,g.policy);
  if(!body) {
    const {results}=await db.prepare(`SELECT * FROM web_planning_agent_succession WHERE ${owned}
      ORDER BY offered_ms DESC,transfer_id LIMIT 81`).bind(w,me,me).all<Transfer>();
    // At most ten eligible seats, each with eight retained offers.
    if(results.length>80) return integrity();
    return {transfers:results.map(transferReceipt),policy:enabled?'private-project-v1':'paused',
      limits:{offers_per_owner:maxOffers,term_bytes:4096,max_days:7,minimum_creation_age_days:1},conditions};
  }
  const actor=agentWriteGate(w,g);
  const {action,transfer_id:id}=body;
  if(!isId(id)) return invalid();
  const read=()=>db.prepare(`SELECT * FROM web_planning_agent_succession WHERE ${owned} AND transfer_id=?`)
    .bind(w,me,me,id).first<Transfer>();
  const prior=await read();
  if(action==='offer'){
    const proposal=offer(body);
    const match=(row:Transfer|null)=>{
      if(!row || row.from_id!==me) return unavailable();
      const saved=transferReceipt(row);
      for(const [key,value] of Object.entries(proposal))
        if(canonical(saved.terms[key])!==canonical(value))fail('altered_replay',409);
      return saved;
    };
    if(prior) return match(prior);
    if(!enabled) fail('transfer_paused',403);
    if(proposal.expires<=Date.now() || proposal.expires>Date.now()+7*day) return invalid();
    const target=proposal.to_participant_id;
    const project=await db.prepare(`SELECT p.stored_bytes,w.creation_key,(SELECT count(*) FROM web_planning_beta_work b
        WHERE b.workspace_id=p.workspace_id AND b.project_id=p.project_id) AS work_count
      FROM web_planning_beta_projects p JOIN web_planning_workspace w USING(workspace_id,project_id)
      WHERE p.workspace_id=? AND p.project_id=? AND p.principal_hash=?`)
      .bind(w,proposal.project_id,ownerPrincipal(w,me)).first<{creation_key:string;stored_bytes:number;work_count:number}>();
    if(!project || !project.creation_key.startsWith('beta:') || !UUID.test(project.creation_key.slice(5))) return unavailable();
    const versions=await generations(env,g,me,target);
    const terms={schema:'augnes.private-project-transfer.v1',workspace_id:w,...proposal,from_participant_id:me,...versions,conditions,
      work_count:project.work_count,stored_bytes:project.stored_bytes};
    const text=canonical(terms);
    if(new TextEncoder().encode(text).length>4096) fail('transfer_size',422);
    const gate=eligible(w,terms,g);
    await db.prepare(`${gate.prefix} INSERT INTO web_planning_agent_succession
      (workspace_id,transfer_id,project_id,from_id,to_id,from_version,to_version,lifecycle_version,
        creation_key,terms,digest,expires,offered_ms,state)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,ms,'offered' FROM web_planning_beta_clock
      WHERE ms<? AND ?<=ms+${7*day} AND ${gate.sql}${actor.sql}
        AND (SELECT count(*) FROM web_planning_agent_succession WHERE workspace_id=? AND from_id=?)<${maxOffers}
        AND NOT EXISTS(SELECT 1 FROM web_planning_agent_succession WHERE workspace_id=? AND project_id=?
          AND state='offered' AND expires>ms)
      ON CONFLICT DO NOTHING`).bind(...gate.values,w,id,proposal.project_id,me,target,versions.from_version,versions.to_version,
        proposal.expected_version,project.creation_key,text,hash(text),proposal.expires,proposal.expires,proposal.expires,
        ...actor.args,w,me,w,proposal.project_id).run();
    return match(await read());
  }

  exact(body,'action,transfer_id,digest,confirm');
  if(typeof body.digest!=='string' || !FINGERPRINT.test(body.digest)) return invalid();
  const state=action==='accept'?'accepted':action==='decline'?'declined':action==='cancel'?'cancelled':invalid();
  const confirm=action==='accept'?'accept-entire-project-and-storage':action+'-transfer';
  if(body.confirm!==confirm) fail('confirmation_required');
  if(!prior || prior.digest!==body.digest || (action==='cancel'?prior.from_id:prior.to_id)!==me) return unavailable();
  const saved=transferReceipt(prior);
  if(saved.state===state) return saved;
  if(saved.state!=='offered') return unavailable();

  // The trigger moves all three mappings in this conditional UPDATE. Its
  // abort also restores the open proposal, including the last available slot.
  let clause='',prefix='';
  let values:(string|number)[]=[];
  if(action==='accept') {
    if(!enabled) fail('transfer_paused',403);
    const current=await generations(env,g,prior.from_id,prior.to_id);
    if(current.from_version!==prior.from_version || current.to_version!==prior.to_version) return unavailable();
    const gate=eligible(w,saved.terms,g);
    clause=' AND '+gate.sql;
    prefix=gate.prefix;
    values=gate.values;
  }
  await db.prepare(`${prefix} UPDATE web_planning_agent_succession SET state=?,closed_ms=${now}
    WHERE workspace_id=? AND transfer_id=? AND digest=? AND from_id=? AND to_id=?
      AND state='offered' AND offered_ms<=${now} AND expires>${now}${actor.sql}${clause}`)
    .bind(...values,state,w,id,prior.digest,prior.from_id,prior.to_id,...actor.args).run();
  const result=await read();
  if(!result || result.state!==state || result.digest!==prior.digest) return unavailable();
  return transferReceipt(result);
}
