import { agentWriteGate } from './agent-connection';
import type { Access } from './access';
import { checkedWorkPage } from './work-list';
import { binding, exact, fail, UUID } from './contract';

type UsageRow = {
  projects:number; works:number; storage_bytes:number; reserve_bytes:number;
  active_grants:number; issued_grants:number; daily_projects:number; daily_works:number;
  project_count:number; work_count:number; bytes_used:number; grant_count:number;
  issued_count:number; recent_projects:number; recent_works:number;
};

export function quantity(used:number,limit:number,reserved=0) {
  const usable=limit-reserved;
  if(![used,limit,reserved].every(Number.isSafeInteger) || used<0 || reserved<0 || usable<=0)
    fail('beta_quota_unavailable',503);
  const remaining=Math.max(0,usable-used);
  const severity=remaining===0 ? 'full' : used*100>=usable*95 ? 'near' :
    used*100>=usable*80 ? 'notice' : 'normal';
  return {used,limit,remaining,severity};
}

function usageView(row:UsageRow) {
  return {
    projects:quantity(row.project_count,row.projects),works:quantity(row.work_count,row.works),
    storage:{...quantity(row.bytes_used,row.storage_bytes,row.reserve_bytes),reserve:row.reserve_bytes},
    grants:quantity(row.grant_count,row.active_grants),issued:quantity(row.issued_count,row.issued_grants),
    creations:{projects:quantity(row.recent_projects,row.daily_projects),works:quantity(row.recent_works,row.daily_works)},
  };
}
export type BetaUsage=ReturnType<typeof usageView>;

// No membership lookup by a client-supplied principal. A read problem leaves
// existing material reachable, while SQL independently denies new allocation.
export async function memberUsage(s:Access):Promise<BetaUsage|null> {
  try {
    const row=await s.DB.prepare(`SELECT u.* FROM web_planning_beta_usage u
      WHERE u.workspace_id=? AND u.principal_hash=? AND EXISTS(SELECT 1 FROM web_planning_beta_ready)`)
      .bind(s.env.WORKSPACE_ID,s.principalHash).first<UsageRow>();
    return row ? usageView(row) : null;
  } catch {
    return null;
  }
}

export type ArchiveFilter='active'|'archived'|'';
export function archiveFilter(value:string|null):ArchiveFilter {
  if(value===null)return '';
  if(value!=='active' && value!=='archived')fail('invalid_archive_filter');
  return value;
}

type WorkState={archived:number|null;lifecycle_version:number|null;project_archived:number;initial_work_id:string|null;continuation_work_id:string|null;project_version:number};

// Enrich only owner responses. A participant or bearer lookup cannot use a
// work ID to discover its owner's membership or remaining capacity.
type OwnerWorkState={project_archived:boolean;initial_work_id:string|null;continuation_work_id:string|null;project_version:number;
  archived?:boolean;lifecycle_version?:number};
export async function workState(s:Access,work:string):Promise<OwnerWorkState|undefined> {
  if(!s.lifecycle || s.recipientHash || s.successorId || s.principalHash!==s.ownerHash)return undefined;
  const row=await s.DB.prepare(`SELECT w.archived,w.lifecycle_version+p.archive_epoch AS lifecycle_version,
    p.archived AS project_archived,p.initial_work_id,p.lifecycle_version AS project_version,base.continuation_work_id
    FROM web_planning_beta_projects p JOIN web_planning_workspace base USING(workspace_id,project_id)
    LEFT JOIN web_planning_beta_work w ON w.workspace_id=p.workspace_id
      AND w.project_id=p.project_id AND w.work_id=? AND w.head_revision>0
    WHERE p.workspace_id=? AND p.project_id=? AND p.principal_hash=?`)
    .bind(work,s.workspace_id,s.project_id,s.principalHash).first<WorkState>();
  if(!row)return undefined;
  return {project_archived:!!row.project_archived,initial_work_id:row.initial_work_id,
    continuation_work_id:row.continuation_work_id,project_version:row.project_version,
    ...(work && row.lifecycle_version!==null ? {archived:!!row.archived,lifecycle_version:row.lifecycle_version} : {})};
}

// The continuing plan is an explicit owner choice. Changing it cannot change
// the original project allocation, issue a grant or edit a work's history.
export async function selectContinuingPlan(s:Access,input:Record<string,unknown>) {
  if(!s.betaProject || s.projectEntry || s.recipientHash || s.successorId || s.ownerHash!==s.principalHash)
    fail('scope_denied',403);
  exact(input,'workspace_id,project_id,work_id,expected,expected_version');
  const head=binding(input.expected), work=input.work_id, version=input.expected_version;
  if(typeof work!=='string'||!UUID.test(work)||!head.revision||typeof version!=='number'||!Number.isSafeInteger(version)||version<1)
    fail('invalid_plan_selection');
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  const result=await s.DB.prepare(`UPDATE web_planning_workspace SET continuation_work_id=?
    WHERE workspace_id=? AND project_id=? AND owner_login_hash=? AND continuation_work_id IS NOT ?
      AND EXISTS(SELECT 1 FROM web_planning_beta_ready)
      AND EXISTS(SELECT 1 FROM web_planning_beta_projects p
        JOIN web_planning_beta_work w USING(workspace_id,project_id)
        WHERE p.workspace_id=? AND p.project_id=? AND p.principal_hash=? AND p.lifecycle_version=?
          AND w.work_id=? AND w.head_revision=? AND w.archived=0 AND p.archived=0
          AND (SELECT r.fingerprint FROM web_planning_revision r WHERE r.workspace_id=w.workspace_id
            AND r.project_id=w.project_id AND r.work_id=w.work_id ORDER BY r.revision DESC LIMIT 1)=?)${actor.sql}`)
    .bind(work,s.workspace_id,s.project_id,s.principalHash,work,s.workspace_id,s.project_id,s.principalHash,
      version,work,head.revision,head.fingerprint,...actor.args).run();
  if(result.meta.changes)return {continuation_work_id:work,project_version:version+1};
  const current=await workState(s,work);
  if(current?.project_archived)fail('beta_project_archived',409);
  if(current?.archived)fail('beta_work_archived',409);
  if(current?.continuation_work_id===work && (current.project_version===version||current.project_version===version+1)){
    const saved=await s.DB.prepare(`SELECT revision,fingerprint FROM web_planning_revision
      WHERE workspace_id=? AND project_id=? AND work_id=? ORDER BY revision DESC LIMIT 1`)
      .bind(s.workspace_id,s.project_id,work).first<{revision:number;fingerprint:string}>();
    if(saved?.revision===head.revision && saved.fingerprint===head.fingerprint)
      return {continuation_work_id:work,project_version:current.project_version};
  }
  return fail('refresh_required',409);
}

type LifecycleState={same_head:number;archived:number;version:number;project_archived:number;extra:number;ready:number;
  project_count:number;work_count:number;projects:number;works:number};

// Read the effective limits inside the conditional UPDATE, not in an earlier
// HTTP observation. A denied transition changes no grant, child or revision.
// The same predicates supply specific recovery instructions on refusal.
export async function changeArchive(s:Access,project:string,work:string|null,input:Record<string,unknown>) {
  const item=work!==null;
  if(!s.lifecycle || !!s.projectEntry===item || s.recipientHash || s.successorId ||
      (item && (project!==s.project_id || s.ownerHash!==s.principalHash || !UUID.test(work))) || !UUID.test(project))
    fail('scope_denied',403);
  exact(input,item?'workspace_id,project_id,archived,expected_version,expected':'archived,expected_version');
  if(typeof input.archived!=='boolean'||!Number.isSafeInteger(input.expected_version)||Number(input.expected_version)<1)
    fail('invalid_archive_request');
  const target=input.archived?1:0, expected=Number(input.expected_version);
  // A separate list refresh can observe a newer lifecycle version than the
  // revision open in an editor. Bind both observations inside the UPDATE.
  const head=item ? binding(input.expected) : null;
  const args=[...(head?[head.revision,head.fingerprint]:[]),s.env.WORKSPACE_ID,project,s.principalHash,...(item?[work]:[])];
  const sameHead=item ? `w.head_revision=? AND (SELECT r.fingerprint FROM web_planning_revision r
      WHERE r.workspace_id=w.workspace_id AND r.project_id=w.project_id AND r.work_id=w.work_id
      ORDER BY r.revision DESC LIMIT 1)=?` : '1';
  const state=`SELECT ${item?'w.archived,w.lifecycle_version+p.archive_epoch':'p.archived,p.lifecycle_version'} AS version,
      ${sameHead} AS same_head,p.archived AS project_archived,${item?'w.work_id IS NOT p.initial_work_id':'i.restorable_works'} AS extra,
      u.workspace_id IS NOT NULL AND EXISTS(SELECT 1 FROM web_planning_beta_ready) AS ready,
      u.project_count,u.work_count,u.projects,u.works
    FROM web_planning_beta_projects p JOIN web_planning_beta_inventory i USING(workspace_id,project_id)
    LEFT JOIN web_planning_beta_usage u USING(workspace_id,principal_hash)
    ${item?'JOIN web_planning_beta_work w USING(workspace_id,project_id)':''}
    WHERE p.workspace_id=? AND p.project_id=? AND p.principal_hash=?
      ${item?'AND w.work_id=? AND w.head_revision>0':''}`;
  const blocked=`SELECT DISTINCT reason FROM web_planning_beta_obligations
    WHERE workspace_id=? AND project_id=?${item?' AND work_id=?':''}`;
  const scope=[s.env.WORKSPACE_ID,project,...(item?[work]:[])];
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  const result=await s.DB.prepare(`UPDATE ${item?'web_planning_beta_work':'web_planning_beta_portfolio'}
    SET archived=?, lifecycle_version=lifecycle_version+1${item?'':',archive_epoch=archive_epoch+1'}
    WHERE workspace_id=? AND project_id=? ${item?'AND work_id=?':''} AND archived<>?
      AND EXISTS(SELECT 1 FROM (${state}) WHERE version=? AND ready AND same_head
        ${item&&!target?'AND NOT project_archived':''}
        ${target?'':`AND (extra=0 OR work_count+extra<=works)${item?'':' AND project_count<projects'}`})
      ${target?'AND NOT EXISTS('+blocked+')':''}${actor.sql}`)
    .bind(target,...scope,target,...args,expected,...(target?scope:[]),...actor.args).run();
  if(result.meta.changes)return {archived:!!target,lifecycle_version:expected+1};

  const current=await s.DB.prepare(state).bind(...args).first<LifecycleState>();
  if(!current)fail('scope_denied',403);
  if(!current.same_head)fail('refresh_required',409);
  if(current.archived===target && current.version===expected+1)
    return {archived:!!target,lifecycle_version:current.version};
  if(current.version!==expected)fail('refresh_required',409);
  if(!current.ready)fail('beta_quota_unavailable',503);
  if(item && !target && current.project_archived)fail('beta_project_archived',409);
  if(target) {
    const rows=await s.DB.prepare(blocked).bind(...scope).all<{reason:string}>();
    if(rows.results.length)return {error:'beta_archive_blocked',blockers:rows.results.map(r=>r.reason)};
  } else {
    const projects=item?0:Math.max(0,current.project_count+1-current.projects);
    const works=current.extra?Math.max(0,current.work_count+current.extra-current.works):0;
    if(projects||works)return {error:'beta_restore_limit',projects,works};
  }
  return fail('refresh_required',409);
}

// Ten IDs plus a continuation witness. Fetch compact lifecycle metadata in
// one query and keep the normal history/integrity reader for every result.
export async function managedWorkPage(s:Access,cursor:string,state:ArchiveFilter,current:string) {
  const project=await workState(s,current);
  if(!project)return undefined;
  const usage=await memberUsage(s);
  // With a damaged inventory, derive the IDs from saved revisions. A
  // missing meter cannot make an otherwise readable work disappear.
  const source=usage ? 'web_planning_beta_work w' : `(
    SELECT DISTINCT work_id,workspace_id,project_id FROM web_planning_revision
    WHERE workspace_id=? AND project_id=? AND work_id>?) live
    LEFT JOIN web_planning_beta_work w USING(workspace_id,project_id,work_id)`;
  const id=usage ? 'w.work_id' : 'live.work_id';
  const rowsSql=`WITH selected AS MATERIALIZED (
    SELECT ${id} AS work_id,w.archived,w.lifecycle_version+p.archive_epoch AS lifecycle_version,
        w.revision_bytes+w.file_bytes AS stored_bytes
    FROM ${source} JOIN web_planning_beta_projects p USING(workspace_id,project_id)
    WHERE p.workspace_id=? AND p.project_id=? AND p.principal_hash=?
      ${usage?'AND w.work_id>? AND w.head_revision>0':''}
      ${state?'AND (coalesce(w.archived,0) OR p.archived)=?':''}
    ORDER BY ${id} LIMIT 11)
    SELECT ? AS work_id,NULL AS archived,NULL AS lifecycle_version,NULL AS stored_bytes,
      0 AS n,(SELECT count(*) FROM selected) AS count
    UNION ALL SELECT *,row_number() OVER (ORDER BY work_id) AS n,count(*) OVER () AS count FROM selected
    ORDER BY n`;
  const {results}=await s.DB.prepare(rowsSql)
    .bind(...(usage ? [] : [s.workspace_id,s.project_id,cursor]),s.workspace_id,s.project_id,s.principalHash,
      ...(usage?[cursor]:[]),...(state?[Number(state==='archived')]:[]),cursor)
    .all<{work_id:string;archived:number|null;lifecycle_version:number|null;stored_bytes:number|null;n:number;count:number}>();
  const rows=checkedWorkPage(results,cursor).map(row=>({work_id:row.work_id,archived:!!row.archived,
    lifecycle_version:row.lifecycle_version,stored_bytes:row.stored_bytes}));
  const {archived,lifecycle_version,...metadata}=project;
  return {...metadata,usage,rows,
    ...(current ? {current:lifecycle_version ? {work_id:current,archived,lifecycle_version}:null} : {})};
}
