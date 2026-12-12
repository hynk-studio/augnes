import type { Access } from './access';
import { betaEnrollment, betaProjectBindings, currentBetaPrimary, type BetaBindings } from './beta-enrollment';
import { boundedText, canonical, exact, fail, hash, makeRevision, normalizePayload, workRef, UUID } from './contract';
import { readWork } from './store';
import { planStep, type PlanStepFields } from './work-resume';

type ProjectRow={singleton:number;workspace_id:string;project_id:string;author_ref:string;owner_login_hash:string;
  name:string|null;continuation_work_id:string|null;creation_key:string|null;creation_fingerprint:string|null};
function view(s:Access,row:ProjectRow & {continuation_available?:number}){
  return {workspace_id:row.workspace_id,project_id:row.project_id,author_ref:row.author_ref,
    name:row.name??s.env.PROJECT_NAME??'Private planning workspace',continuation_work_id:row.continuation_work_id,
    ...(row.continuation_work_id && row.continuation_available===0 ? {continuation_available:false as const} : {})};
}
// A verified address can also own projects from private ingress. Public
// author access follows the explicit beta project binding for that address.
function betaProjectOnly(bindings?:BetaBindings) {
  return bindings ? ` AND w.singleton<>1 AND EXISTS (SELECT 1 FROM ${bindings} b
    WHERE b.workspace_id=w.workspace_id AND b.principal_hash=w.owner_login_hash AND b.project_id=w.project_id)` : '';
}

function createdProject(s:Access, mappingKey:string, bindings?:BetaBindings) {
  return s.DB.prepare(`SELECT w.* FROM web_planning_workspace w WHERE w.workspace_id=?
    AND w.owner_login_hash=? AND w.creation_key=?${betaProjectOnly(bindings)}`)
    .bind(s.env.WORKSPACE_ID,s.principalHash,mappingKey).first<ProjectRow>();
}

// The verified-email beta admits at most 16 works per author. Seek directly
// between IDs on the existing (workspace, project, work, revision) index. For
// a larger private project there is no indexed cross-work timestamp order.
const activityWorkLimit = 16;
const latestProjectActivity = `(WITH RECURSIVE ids(n,id) AS (
    SELECT 0,'' UNION ALL
    SELECT n+1,(SELECT MIN(v.work_id) FROM web_planning_revision v
      WHERE v.workspace_id=w.workspace_id AND v.project_id=w.project_id AND v.work_id>ids.id
        AND NOT EXISTS (SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=v.workspace_id
          AND e.project_id=v.project_id AND e.work_id=v.work_id))
    FROM ids WHERE id IS NOT NULL AND n<${activityWorkLimit+1}
  ) SELECT CASE WHEN EXISTS (SELECT 1 FROM ids WHERE n=${activityWorkLimit+1} AND id IS NOT NULL)
    THEN '{"limited":true}' ELSE (
      SELECT json_object('work_id',h.work_id,'revision',h.revision,'fingerprint',h.fingerprint,
        'goal',h.envelope ->> '$.definition.goal','recorded_at',h.envelope ->> '$.recorded_at')
      FROM ids JOIN web_planning_revision h ON h.workspace_id=w.workspace_id AND h.project_id=w.project_id
        AND h.work_id=ids.id AND h.revision=(SELECT MAX(v.revision) FROM web_planning_revision v
          WHERE v.workspace_id=w.workspace_id AND v.project_id=w.project_id AND v.work_id=ids.id)
      WHERE ids.n>0 AND ids.id IS NOT NULL ORDER BY h.envelope ->> '$.recorded_at' DESC,h.work_id LIMIT 1
    ) END)`;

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
  if (activity.limited===true) return {activity_status:'scan_limit' as const};
  const {work_id,revision,fingerprint,goal,recorded_at}=activity;
  const ref=workRef({work_id,revision,fingerprint});
  if (typeof goal!=='string' || !goal || !Number.isFinite(Date.parse(recorded_at))) fail('history_observation_incomplete',503);
  return {latest_activity:{ref,goal,recorded_at:String(recorded_at)}};
}

async function projectRows(s:Access,cursor:string,withSummary:boolean){
  if(!s.projectEntry)fail('scope_denied',403);
  if(cursor&&!UUID.test(cursor))fail('invalid_cursor');
  const bindings=s.betaAuthor ? await betaProjectBindings(s.DB) : undefined;
  const unErased = `NOT EXISTS (SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=w.workspace_id
    AND e.project_id=w.project_id AND e.work_id=w.continuation_work_id)`;
  // The ordinary chooser reads only existence. The account overview reads the
  // continuing plan and the newest visible work head in that same owner scope.
  const columns = withSummary
    ? `r.revision IS NOT NULL AS continuation_available,r.revision,r.fingerprint,r.envelope ->> '$.definition.goal' AS goal,
       COALESCE(r.envelope ->> '$.return_reassessment.next_action',r.envelope ->> '$.return_use.next_action') AS owner_action,
       r.envelope ->> '$.continuation.next_action' AS recipient_action, r.envelope ->> '$.exchange.kind' AS exchange_kind,
       r.envelope ->> '$.exchange.next_action' AS exchange_action, ${newNextCheck} AS next_check,
       ${latestProjectActivity} AS activity`
    : `(EXISTS (SELECT 1 FROM web_planning_revision r WHERE r.workspace_id=w.workspace_id
        AND r.project_id=w.project_id AND r.work_id=w.continuation_work_id) AND ${unErased}) AS continuation_available`;
  const latest = withSummary ? `LEFT JOIN web_planning_revision r ON r.workspace_id=w.workspace_id
    AND r.project_id=w.project_id AND r.work_id=w.continuation_work_id AND ${unErased}
    AND r.revision=(SELECT MAX(v.revision) FROM web_planning_revision v WHERE v.workspace_id=w.workspace_id
      AND v.project_id=w.project_id AND v.work_id=w.continuation_work_id)` : '';
  const {results}=await s.DB.prepare(`SELECT w.*, ${columns} FROM web_planning_workspace w ${latest}
    WHERE w.workspace_id=? AND w.owner_login_hash=? AND w.project_id>?${betaProjectOnly(bindings)}
    ORDER BY w.project_id LIMIT 21`)
    .bind(s.env.WORKSPACE_ID,s.principalHash,cursor).all<ProjectSummary>();
  return {rows:results.slice(0,20),next:results.length>20?results[19].project_id:null,bindings};
}

export async function listProjects(s:Access,cursor=''){
  const {rows,next,bindings}=await projectRows(s,cursor,false);
  const member=bindings ? await betaEnrollment(s.env,s.DB,s.principalHash,bindings) : undefined;
  return {projects:rows.map(row=>view(s,row)),next,
    ...(member ? {can_create_project:member.status==='enrolled' && (!member.projectId || !!member.secondProjectAvailable)} : {})};
}

export async function projectSummaries(s:Access,cursor:string) {
  const {rows,next}=await projectRows(s,cursor,true);
  return {items:rows.map(row=>{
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
  const mappingKey=s.betaAuthor ? 'beta:'+key : key;
  const bindings=s.betaAuthor ? await betaProjectBindings(s.DB) : undefined;
  const prior=await createdProject(s,mappingKey,bindings);
  if(prior){
    if(prior.creation_fingerprint!==fingerprint)fail('altered_replay',409);
    const saved=await readWork({...s,...prior},prior.continuation_work_id!);
    if(!saved.length)fail('project_creation_unavailable',503);
    return {project:view(s,prior),saved:saved[0],replayed:true};
  }
  const scope={workspace_id:s.env.WORKSPACE_ID,project_id:crypto.randomUUID(),author_ref:crypto.randomUUID()};
  const work_id=crypto.randomUUID();
  const payload=normalizePayload(scope,{goal:input.purpose,success_criteria:[criterion],non_goals:[]},[
    {text:input.judgment.text,source:input.judgment.source,provenance:'derived_interpretation',observed_at:null,label:'New candidate'},
    {text:unfinished,source:scope.author_ref,provenance:'user_declaration',observed_at:null,label:'Open question'},
    {text:next_action,source:scope.author_ref,provenance:'user_declaration',observed_at:null,label:'Next check'},
  ]);
  const revision=makeRevision(scope,work_id,{revision:0,fingerprint:null},key,payload,new Date().toISOString());
  // The mapping and its ordinary continuing work commit together. A repeated
  // key can never create another project, including simultaneous submissions.
  const hasSecondSlot=bindings==='web_planning_beta_project_bindings';
  const secondVacancy=`EXISTS (SELECT 1 FROM web_planning_beta_second_project slot WHERE
    slot.workspace_id=b.workspace_id AND slot.principal_hash=b.principal_hash AND slot.project_id IS NULL AND ${currentBetaPrimary})`;
  const vacancy=s.betaAuthor ? `EXISTS (SELECT 1 FROM web_planning_beta_author b
    WHERE b.workspace_id=? AND b.principal_hash=? AND (b.project_id IS NULL${hasSecondSlot ? ' OR '+secondVacancy : ''}))` : 'true';
  const statements=[
    s.DB.prepare(`INSERT INTO web_planning_workspace(singleton,workspace_id,project_id,author_ref,owner_login_hash,name,continuation_work_id,creation_key,creation_fingerprint)
      SELECT (SELECT COALESCE(MAX(singleton),1)+1 FROM web_planning_workspace),?,?,?,?,?,?,?,?
      WHERE ${vacancy} ON CONFLICT DO NOTHING`)
      .bind(scope.workspace_id,scope.project_id,scope.author_ref,s.principalHash,name,work_id,mappingKey,fingerprint,
        ...(s.betaAuthor ? [scope.workspace_id,s.principalHash] : [])),
  ];
  if(s.betaAuthor) {
    const candidate=`EXISTS (SELECT 1 FROM web_planning_workspace
      WHERE workspace_id=? AND owner_login_hash=? AND project_id=? AND creation_key=?)`;
    const claim=[scope.project_id,scope.workspace_id,s.principalHash,scope.workspace_id,s.principalHash,scope.project_id,mappingKey];
    // Claim an authorized second slot against the pre-existing primary first.
    // A new primary can never authorize its own additional slot in this batch.
    if(hasSecondSlot) statements.push(s.DB.prepare(`UPDATE web_planning_beta_second_project AS slot SET project_id=?
      WHERE workspace_id=? AND principal_hash=? AND project_id IS NULL AND ${candidate} AND ${currentBetaPrimary}`).bind(...claim));
    statements.push(s.DB.prepare(`UPDATE web_planning_beta_author SET project_id=?
      WHERE workspace_id=? AND principal_hash=? AND project_id IS NULL AND ${candidate}`).bind(...claim));
  }
  statements.push(s.DB.prepare(`INSERT INTO web_planning_revision(workspace_id,project_id,work_id,revision,fingerprint,request_key,request_fingerprint,envelope)
      SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM web_planning_workspace WHERE workspace_id=? AND project_id=? AND creation_key=?)`)
      .bind(scope.workspace_id,scope.project_id,work_id,1,revision.fingerprint,key,revision.request_fingerprint,canonical(revision),scope.workspace_id,scope.project_id,mappingKey));
  await s.DB.batch(statements);
  const row=await createdProject(s,mappingKey,bindings);
  if(!row && s.betaAuthor) {
    const member=await s.DB.prepare('SELECT project_id FROM web_planning_beta_author WHERE workspace_id=? AND principal_hash=?')
      .bind(scope.workspace_id,s.principalHash).first<{project_id:string|null}>();
    if(!member)fail('scope_denied',403);
    if(member.project_id)fail('beta_project_limit',409);
  }
  if(!row)fail('project_creation_unavailable',503);
  if(row.creation_fingerprint!==fingerprint)fail('altered_replay',409);
  const saved=await readWork({...s,...row},row.continuation_work_id!);
  if(!saved.length)fail('project_creation_unavailable',503);
  return {project:view(s,row),saved:saved[0],replayed:row.project_id!==scope.project_id};
}
