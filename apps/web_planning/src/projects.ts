import { memberUsage, type ArchiveFilter } from './beta-lifecycle';
import { ownerAdmission, type OwnerAdmission } from './agent-project-policy';
import type { Payload, Scope } from './contract';
import type { Access } from './access';
import { betaEnrollment, betaProjectBindings, betaQuotaRefusal, currentBetaPrimary, type BetaBindings } from './beta-enrollment';
import { boundedText, canonical, exact, fail, hash, makeRevision, normalizePayload, workRef, UUID } from './contract';
import { readWork } from './store';
import { planStep, type PlanStepFields } from './work-resume';

type ProjectRow={singleton:number;workspace_id:string;project_id:string;author_ref:string;owner_login_hash:string;
  archived?:number|null; initial_work_id?:string|null; lifecycle_version?:number; stored_bytes?:number; continuation_archived?:number;
  name:string|null;continuation_work_id:string|null;creation_key:string|null;creation_fingerprint:string|null};
function view(s:Access,row:ProjectRow & {continuation_available?:number}){
  return {workspace_id:row.workspace_id,project_id:row.project_id,author_ref:row.author_ref,
    name:row.name??s.env.PROJECT_NAME??'Private planning workspace',continuation_work_id:row.continuation_work_id,
    ...(row.archived!=null ? {archived:!!row.archived,initial_work_id:row.initial_work_id,lifecycle_version:row.lifecycle_version,
      stored_bytes:row.stored_bytes,continuation_archived:!!row.continuation_archived} : {}),
    ...(row.continuation_work_id && row.continuation_available===0 ? {continuation_available:false as const} : {})};
}
// A verified address can also own projects from private ingress. Public
// author access follows the explicit beta project binding for that address.
function betaProjectOnly(bindings?:BetaBindings) {
  return bindings && bindings!=='web_planning_beta_projects' ? ` AND w.singleton<>1 AND EXISTS (SELECT 1 FROM ${bindings} b
    WHERE b.workspace_id=w.workspace_id AND b.principal_hash=w.owner_login_hash AND b.project_id=w.project_id)` : '';
}

const portfolioFields=`p.archived,p.initial_work_id,p.lifecycle_version,p.stored_bytes,
  (SELECT bw.archived FROM web_planning_beta_work bw WHERE bw.workspace_id=w.workspace_id
    AND bw.project_id=w.project_id AND bw.work_id=w.continuation_work_id AND bw.head_revision>0) AS continuation_archived`;
const portfolioJoin=(member:boolean)=>`${member?'JOIN web_planning_beta_projects':'LEFT JOIN web_planning_beta_portfolio'} p ON p.workspace_id=w.workspace_id
  AND p.project_id=w.project_id AND p.principal_hash=w.owner_login_hash`;

function createdProject(s:Access, mappingKey:string, bindings?:BetaBindings) {
  const managed=bindings==='web_planning_beta_projects';
  return s.DB.prepare(`SELECT w.*${managed?', '+portfolioFields:''} FROM web_planning_workspace w ${managed?portfolioJoin(true):''}
    WHERE w.workspace_id=? AND w.owner_login_hash=? AND w.creation_key=?${betaProjectOnly(bindings)}`)
    .bind(s.env.WORKSPACE_ID,s.principalHash,mappingKey).first<ProjectRow>();
}

// The continuing plan and last activity answer different questions. For the
// beta, one indexed work head locates the exact original revision. Older or
// independently owned projects have no meter and use their actual work heads.
const activityFields=`'work_id',h.work_id,'revision',h.revision,'fingerprint',h.fingerprint,
  'goal',h.envelope ->> '$.definition.goal','recorded_at',h.envelope ->> '$.recorded_at'`;
const latestProjectActivity=`(SELECT json_object(${activityFields}) FROM (
    SELECT v.work_id,max(v.revision) AS revision FROM web_planning_revision v
    WHERE v.workspace_id=w.workspace_id AND v.project_id=w.project_id GROUP BY v.work_id
  ) heads JOIN web_planning_revision h ON h.workspace_id=w.workspace_id AND h.project_id=w.project_id
    AND h.work_id=heads.work_id AND h.revision=heads.revision
  WHERE NOT EXISTS(SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=h.workspace_id
    AND e.project_id=h.project_id AND e.work_id=h.work_id)
  ORDER BY h.envelope ->> '$.recorded_at' DESC,h.work_id LIMIT 1)`;
const latestBetaActivity=`(SELECT json_object(${activityFields},'archived',bw.archived OR p.archived)
  FROM web_planning_beta_work bw INDEXED BY web_planning_beta_recent
  CROSS JOIN web_planning_revision h ON h.workspace_id=bw.workspace_id AND h.project_id=bw.project_id
    AND h.work_id=bw.work_id AND h.revision=bw.head_revision
  WHERE bw.workspace_id=w.workspace_id AND bw.project_id=w.project_id AND bw.head_revision>0
  ORDER BY bw.recorded_at DESC,bw.work_id LIMIT 1)`;

// Plain saves can retain an old instruction after someone recorded a new
// decision. Show a single selected Next check only when this head introduced it.
const newNextCheck = `(SELECT CASE WHEN COUNT(*)=1 THEN MAX(
    CASE WHEN r.revision=1 OR NOT EXISTS (
      SELECT 1 FROM web_planning_revision prior,json_each(prior.envelope,'$.sources') previous
      WHERE prior.workspace_id=r.workspace_id AND prior.project_id=r.project_id AND prior.work_id=r.work_id
        AND prior.revision=r.revision-1 AND previous.value ->> '$.source_ref'=source.value ->> '$.source_ref')
    THEN source.value ->> '$.bounded_summary' END) END FROM json_each(r.envelope,'$.sources') source
    WHERE source.value ->> '$.why_included'='Next check')`;

type ProjectSummary = ProjectRow & PlanStepFields & {
  continuation_available:number; revision?:number|null; fingerprint?:string|null; goal?:string|null;
  activity?:string|null;
};

function activitySummary(serialized:string|null|undefined) {
  if (!serialized) return {};
  const activity=JSON.parse(serialized);
  const {work_id,revision,fingerprint,goal,recorded_at}=activity;
  const ref=workRef({work_id,revision,fingerprint});
  if (typeof goal!=='string' || !goal || !Number.isFinite(Date.parse(recorded_at))) fail('history_observation_incomplete',503);
  return {latest_activity:{ref,goal,recorded_at:String(recorded_at),...(activity.archived!=null?{archived:!!activity.archived}:{})}};
}

async function projectRows(s:Access,cursor:string,projection:'list'|'heads'|'overview',state:ArchiveFilter='',query=''){
  if(!s.projectEntry)fail('scope_denied',403);
  if(cursor&&!UUID.test(cursor))fail('invalid_cursor');
  const bindings=s.betaAuthor ? await betaProjectBindings(s.DB) : undefined;
  const modern=bindings==='web_planning_beta_projects' || !!s.lifecycle;
  const latestActivity=modern?`CASE WHEN p.project_id IS NULL THEN ${latestProjectActivity} ELSE ${latestBetaActivity} END`:latestProjectActivity;
  const unErased = `NOT EXISTS (SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=w.workspace_id
    AND e.project_id=w.project_id AND e.work_id=w.continuation_work_id)`;
  // A timeline picker needs a pointer to the continuing plan. Only the
  // account overview needs to rank activity across every work in a project.
  const overview = projection==='overview' ? `,
       COALESCE(r.envelope ->> '$.return_reassessment.next_action',r.envelope ->> '$.return_use.next_action') AS owner_action,
       r.envelope ->> '$.continuation.next_action' AS recipient_action, r.envelope ->> '$.exchange.kind' AS exchange_kind,
       r.envelope ->> '$.exchange.next_action' AS exchange_action, ${newNextCheck} AS next_check,
       ${latestActivity} AS activity` : '';
  const columns = projection!=='list'
    ? `r.revision IS NOT NULL AS continuation_available,r.revision,r.fingerprint,r.envelope ->> '$.definition.goal' AS goal${overview}`
    : `(EXISTS (SELECT 1 FROM web_planning_revision r WHERE r.workspace_id=w.workspace_id
        AND r.project_id=w.project_id AND r.work_id=w.continuation_work_id) AND ${unErased}) AS continuation_available`;
  const latest = projection!=='list' ? `LEFT JOIN web_planning_revision r ON r.workspace_id=w.workspace_id
    AND r.project_id=w.project_id AND r.work_id=w.continuation_work_id AND ${unErased}
    AND r.revision=(SELECT MAX(v.revision) FROM web_planning_revision v WHERE v.workspace_id=w.workspace_id
      AND v.project_id=w.project_id AND v.work_id=w.continuation_work_id)` : '';
  const {results}=await s.DB.prepare(`SELECT w.*, ${modern?portfolioFields+', ':''}${columns} FROM web_planning_workspace w INDEXED BY web_planning_workspace_owner ${modern?portfolioJoin(bindings==='web_planning_beta_projects'):''} ${latest}
    WHERE w.workspace_id=? AND w.owner_login_hash=? AND w.project_id>?${betaProjectOnly(bindings)}
      ${state ? (modern?'AND coalesce(p.archived,0)=?':state==='archived'?'AND 0':'') : ''}
      ${query?'AND instr(lower(coalesce(w.name,?)),lower(?))>0':''}
    ORDER BY w.project_id LIMIT 21`)
    .bind(s.env.WORKSPACE_ID,s.principalHash,cursor,...(state&&modern?[Number(state==='archived')]:[]),
      ...(query?[s.env.PROJECT_NAME??'Private planning workspace',query]:[])).all<ProjectSummary>();
  return {rows:results.slice(0,20),next:results.length>20?results[19].project_id:null,bindings};
}

export async function listProjects(s:Access,cursor='',state:ArchiveFilter='',query=''){
  const {rows,next,bindings}=await projectRows(s,cursor,'list',state,query);
  if(bindings==='web_planning_beta_projects'){
    const usage=await memberUsage(s);
    return {projects:rows.map(row=>view(s,row)),next,usage,
      can_create_project:!!usage && usage.projects.remaining>0 && usage.creations.projects.remaining>0 && usage.storage.remaining>0};
  }
  if(s.betaPortfolio)return {projects:rows.map(row=>view(s,row)),next,usage:await memberUsage(s)};
  const member=bindings ? await betaEnrollment(s.env,s.DB,s.principalHash,bindings) : undefined;
  return {projects:rows.map(row=>view(s,row)),next,
    ...(member ? {can_create_project:member.status==='enrolled' && (!member.projectId || !!member.secondProjectAvailable)} : {})};
}

export async function projectSummaries(s:Access,cursor:string,projection:'heads'|'overview'='overview') {
  const {rows,next,bindings}=await projectRows(s,cursor,projection);
  const usage=projection==='overview' && (bindings==='web_planning_beta_projects'||s.betaPortfolio)?await memberUsage(s):undefined;
  return {usage,items:rows.map(row=>{
    const ref=row.continuation_work_id && row.revision && row.fingerprint
      ? workRef({work_id:row.continuation_work_id,revision:row.revision,fingerprint:row.fingerprint}) : undefined;
    const step=ref && planStep(row,ref);
    return {...view(s,row),ref,goal:row.goal,plan_step:step && [...step.text].length<=500 ? step : undefined,
      ...activitySummary(row.activity)};
  }),next};
}
export async function createProject(s:Access,input:Record<string,unknown>){
  if(!s.projectEntry)fail('scope_denied',403);
  const hasCriterion=input && Object.hasOwn(input,'success_criterion');
  exact(input,'request_key,name,purpose,judgment,unfinished,next_action'+(hasCriterion?',success_criterion':''));
  exact(input.judgment,'text,source');
  if(!UUID.test(String(input.request_key)))fail('invalid_request_key');
  const name=boundedText(input.name,true);
  if([...name].length>120)fail('invalid_project_name');
  const unfinished=boundedText(input.unfinished,true),next_action=boundedText(input.next_action,true);
  const criterion=hasCriterion ? boundedText(input.success_criterion,true) : next_action;
  // Omission keeps the fingerprint of previously submitted creation requests.
  const material={name,purpose:input.purpose,judgment:input.judgment,unfinished,next_action,
    ...(hasCriterion ? {success_criterion:criterion} : {})};
  const fingerprint=hash(canonical(material)),key=String(input.request_key);
  const {judgment}=input;
  const payload=(scope:Scope)=>normalizePayload(scope,{goal:input.purpose,success_criteria:[criterion],non_goals:[]},[
    {text:judgment.text,source:judgment.source,provenance:'derived_interpretation',observed_at:null,label:'New candidate'},
    {text:unfinished,source:scope.author_ref,provenance:'user_declaration',observed_at:null,label:'Open question'},
    {text:next_action,source:scope.author_ref,provenance:'user_declaration',observed_at:null,label:'Next check'},
  ]);
  return createPlan(s,{key,name,fingerprint,payload});
}

type Plan = {key:string;name:string;fingerprint:string;payload:(scope:Scope)=>Payload};
export async function createPlan(s:Access,{key,name,fingerprint,payload}:Plan,agent?:OwnerAdmission){
  if(!s.projectEntry || agent && !s.betaAuthor)fail('scope_denied',403);
  const mappingKey=s.betaAuthor ? 'beta:'+key : key;
  const bindings=s.betaAuthor ? await betaProjectBindings(s.DB) : undefined;
  const managed=bindings==='web_planning_beta_projects';
  if(agent && !managed)fail('agent_projects_migration_required',503);
  async function acknowledge(row:ProjectRow,replayed:boolean) {
    if(row.creation_fingerprint!==fingerprint)fail('altered_replay',409);
    // Reconcile exactly the original request even after the continuing plan
    // changes. Erasure never licenses a replacement project or a later work.
    const initial=managed?row.initial_work_id:(await s.DB.prepare(`SELECT work_id FROM web_planning_revision
      WHERE workspace_id=? AND project_id=? AND request_key=? AND revision=1`)
      .bind(row.workspace_id,row.project_id,key).first<{work_id:string}>())?.work_id;
    if(!initial)fail('work_erased',410);
    const saved=await readWork({...s,...row},initial);
    if(saved[0]?.request_key!==key)fail('project_creation_unavailable',503);
    return {project:view(s,row),saved:saved[0],replayed};
  }
  const prior=await createdProject(s,mappingKey,bindings);
  if(prior)return acknowledge(prior,true);
  const scope={workspace_id:s.env.WORKSPACE_ID,project_id:crypto.randomUUID(),author_ref:crypto.randomUUID()};
  const work_id=crypto.randomUUID();
  const revision=makeRevision(scope,work_id,{revision:0,fingerprint:null},key,payload(scope),new Date().toISOString());
  // The mapping and its ordinary continuing work commit together. A repeated
  // key can never create another project, including simultaneous submissions.
  const hasSecondSlot=bindings==='web_planning_beta_project_bindings';
  const secondVacancy=`EXISTS (SELECT 1 FROM web_planning_beta_second_project slot WHERE
    slot.workspace_id=b.workspace_id AND slot.principal_hash=b.principal_hash AND slot.project_id IS NULL AND ${currentBetaPrimary})`;
  const admission=agent && ownerAdmission(s.DB,scope.workspace_id,s.principalHash,scope.project_id,agent);
  const vacancy=admission?.predicate ?? (s.betaAuthor ? `EXISTS (SELECT 1 FROM web_planning_beta_author b
    WHERE b.workspace_id=? AND b.principal_hash=? ${managed?`AND (b.project_id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM web_planning_beta_portfolio p
      WHERE p.workspace_id=b.workspace_id AND p.principal_hash=b.principal_hash))`:'AND (b.project_id IS NULL'+(hasSecondSlot?' OR '+secondVacancy:'')+')'})` : 'true');
  const statements=[
    s.DB.prepare(`INSERT INTO web_planning_workspace(singleton,workspace_id,project_id,author_ref,owner_login_hash,name,continuation_work_id,creation_key,creation_fingerprint)
      SELECT (SELECT COALESCE(MAX(singleton),1)+1 FROM web_planning_workspace),?,?,?,?,?,?,?,?
      WHERE ${vacancy} ON CONFLICT DO NOTHING`)
      .bind(scope.workspace_id,scope.project_id,scope.author_ref,s.principalHash,name,work_id,mappingKey,fingerprint,
        ...(admission?.values ?? (s.betaAuthor ? [scope.workspace_id,s.principalHash] : []))),
    ...(admission?.statements ?? []),
  ];
  if(s.betaAuthor) {
    const candidate=`EXISTS (SELECT 1 FROM web_planning_workspace
      WHERE workspace_id=? AND owner_login_hash=? AND project_id=? AND creation_key=?)`;
    const claim=[scope.project_id,scope.workspace_id,s.principalHash,scope.workspace_id,s.principalHash,scope.project_id,mappingKey];
    // New allocations use one portfolio relation. The initial identifier is
    // bound in the same transaction before the first revision quota check.
    if(managed)statements.push(s.DB.prepare(`INSERT INTO web_planning_beta_portfolio
      (workspace_id,project_id,principal_hash,initial_work_id,created_ms)
      SELECT ?,?,?,?,ms FROM web_planning_beta_clock WHERE ${candidate}`)
      .bind(scope.workspace_id,scope.project_id,s.principalHash,work_id,scope.workspace_id,s.principalHash,scope.project_id,mappingKey));
    // Schema 6 only. Claim an authorized second slot against the pre-existing primary first.
    // A new primary can never authorize its own additional slot in this batch.
    if(hasSecondSlot) statements.push(s.DB.prepare(`UPDATE web_planning_beta_second_project AS slot SET project_id=?
      WHERE workspace_id=? AND principal_hash=? AND project_id IS NULL AND ${candidate} AND ${currentBetaPrimary}`).bind(...claim));
    statements.push(s.DB.prepare(`UPDATE web_planning_beta_author SET project_id=?
      WHERE workspace_id=? AND principal_hash=? AND project_id IS NULL AND ${candidate}`).bind(...claim));
  }
  statements.push(s.DB.prepare(`INSERT INTO web_planning_revision(workspace_id,project_id,work_id,revision,fingerprint,request_key,request_fingerprint,envelope)
      SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM web_planning_workspace WHERE workspace_id=? AND project_id=? AND creation_key=?)`)
      .bind(scope.workspace_id,scope.project_id,work_id,1,revision.fingerprint,key,revision.request_fingerprint,canonical(revision),scope.workspace_id,scope.project_id,mappingKey));
  try {await s.DB.batch(statements);}
  catch(error){
    if(agent && String(error).includes('agent_project_transferred'))fail('agent_project_transferred',409);
    const refusal=betaQuotaRefusal(error);
    if(refusal)fail(refusal,refusal==='beta_quota_unavailable'?503:409);
    throw error;
  }
  const row=await createdProject(s,mappingKey,bindings);
  if(!row && agent)fail('agent_project_limit',409);
  if(!row && s.betaAuthor) {
    const member=await s.DB.prepare('SELECT project_id FROM web_planning_beta_author WHERE workspace_id=? AND principal_hash=?')
      .bind(scope.workspace_id,s.principalHash).first<{project_id:string|null}>();
    if(!member)fail('scope_denied',403);
    if(member.project_id)fail('beta_project_limit',409);
  }
  if(!row)fail('project_creation_unavailable',503);
  return acknowledge(row,row.project_id!==scope.project_id);
}
