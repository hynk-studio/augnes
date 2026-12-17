import assert from 'node:assert/strict';
import { canonical, hash, UUID } from '../apps/web_planning/src/contract.ts';
import { transferHistoryChecks } from '../apps/web_planning/src/agent-succession.ts';
import { readControl } from '../apps/web_planning/src/agent-control.ts';
import { ownerPrincipal } from '../apps/web_planning/src/agent-project-policy.ts';
import { registrationId, storedAgentRegistration } from '../apps/web_planning/src/agent-offer-policy.ts';

// Offline only, on a quiescent 0028 copy. A case must already have an
// independently selected subject. This reads no work bodies and cannot
// authorize a change, authenticate a claimant or edit a suspension list.
export async function inspectAgentCustody(db, target, suspended) {
  const {workspace_id:w,participant_id:id,expected_version:v}=target;
  assert(typeof w==='string' && UUID.test(w) && typeof id==='string' && /^[0-9a-f]{32}$/.test(id) &&
    Number.isSafeInteger(v) && v>=0 && v<=32,'Expected a workspace, participant and exact control version.');
  assert(Array.isArray(suspended) && suspended.length<=100 && new Set(suspended).size===suspended.length &&
    suspended.every(r=>typeof r==='string' && registrationId.test(r)),'Invalid suspension list.');
  const statement=(sql,...args)=>db.prepare(sql).bind(w,...args);
  const owner=await statement(`SELECT participant_id,connection_key,control_version,call_day,calls
    FROM web_planning_agent_connection WHERE workspace_id=? AND participant_id=?`,id).first();
  assert(owner && owner.control_version===v,'Missing participant or changed control version.');
  const {current,recovery}=await readControl(db,w,owner);
  const registrations=[current,...(recovery?[recovery]:[])].map(storedAgentRegistration);
  const coverage=registrations.includes(null)?'unknown':registrations.every(r=>suspended.includes(r))?'covered':'incomplete';
  const principal=ownerPrincipal(w,id);
  const rows=async(sql,...args)=>(await statement(sql,...args).all()).results;
  const journal=await rows(`SELECT * FROM web_planning_agent_control
    WHERE workspace_id=? AND participant_id=? ORDER BY operation_id`,id);
  const seat=await rows(`SELECT a.principal_hash,b.project_id FROM web_planning_agent_owner a
    LEFT JOIN web_planning_beta_author b USING(workspace_id,principal_hash)
    WHERE a.workspace_id=? AND a.participant_id=?`,id);
  const projects=await rows(`SELECT p.project_id,p.archived,p.lifecycle_version,p.stored_bytes,w.author_ref,
    w.owner_login_hash,w.continuation_work_id,
    ${transferHistoryChecks.map(c=>c.sql+' AS has_'+c.reason).join(',')}
    FROM web_planning_beta_portfolio p
    JOIN web_planning_workspace w USING(workspace_id,project_id)
    WHERE p.workspace_id=? AND p.principal_hash=? ORDER BY p.project_id`,principal);
  assert(seat.length<=1 && (!seat.length || seat[0].principal_hash===principal) &&
    projects.every(p=>seat.length && p.owner_login_hash===principal),'Inconsistent owner mapping.');
  const exclusions=projects.map(p=>({project_id:p.project_id,
    reasons:transferHistoryChecks.filter(c=>p['has_'+c.reason]).map(c=>c.reason)}));
  const offers=await rows(`SELECT a.publication_id,a.application_id,a.applicant_hash,a.agent_registration_at_offer,
    a.body_fingerprint,a.decision,a.invalidated_at FROM web_planning_request_application a
    JOIN web_planning_public_request p USING(publication_id)
    WHERE p.workspace_id=? AND a.agent_participant_id=? ORDER BY a.publication_id,a.application_id`,id);
  assert(offers.every(a=>a.applicant_hash===hash(owner.connection_key)),'Inconsistent offer attribution.');
  const events=await rows(`SELECT publication_id,application_id,version,operation_digest,result_digest
    FROM web_planning_agent_research WHERE workspace_id=? AND participant_id=?
    ORDER BY publication_id,application_id,version`,id);
  const transfers=await rows(`SELECT transfer_id,digest,state,closed_ms FROM web_planning_agent_succession
    WHERE workspace_id=? AND (from_id=? OR to_id=?) ORDER BY transfer_id`,id,id);
  const checkpoint={workspace_id:w,participant_id:id,version:v,standby:!!recovery,
    call_day:owner.call_day,calls:owner.calls,unconfirmed:journal.filter(s=>s.version===null).length,
    exclusions,seats:seat.length,projects:projects.length,offers:offers.length,events:events.length,
    transfers:transfers.length,undecided:transfers.filter(t=>t.state==='offered').length,
    digest:hash(canonical({w,owner,journal,seat,projects,offers,events,transfers}))};
  // Compare protected policy separately. A database backup cannot say
  // whether either ingress actually enforces the supplied list.
  return {checkpoint,coverage};
}
