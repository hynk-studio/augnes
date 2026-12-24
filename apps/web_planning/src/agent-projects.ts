import type { Access, Environment } from './access';
import { receivedProject } from './agent-succession';
import { agentRounds } from './agent-rounds';
import { ownerPrincipal, type OwnerAdmission } from './agent-project-policy';
import { archiveFilter, changeArchive, selectContinuingPlan, workState } from './beta-lifecycle';
import { binding, boundedText, canonical, exact, exportWork, fail, hash, headBinding, makeRevision, normalizePayload,
  sameBinding, UUID, type Scope } from './contract';
import { HISTORY_FILES } from './files';
import { createPlan, listProjects } from './projects';
import { append, completeExport, listWork, readWork, requestRevision } from './store';
import { readWorkResume } from './work-resume';
import { searchQuery, searchWork } from './work-search';

// The same five selected notes appear in ordinary project history, search,
// export and resume. The service attests authorship, not the cited evidence.
const fields = 'request_key,purpose,question,evidence,judgment,uncertainty,success_criterion,next_action';
type Body = Record<string,unknown>;
function plan(input:Body, participant:string) {
  if (typeof input.request_key !== 'string' || !UUID.test(input.request_key)) fail('invalid_request_key');
  exact(input.evidence,'text,source');
  const source = boundedText(input.evidence.source,true);
  const evidence = boundedText(input.evidence.text,true);
  const definition = {goal:boundedText(input.purpose,true),success_criteria:[boundedText(input.success_criterion,true)],non_goals:[]};
  const note = (label:string, text:unknown) => ({label,text:boundedText(text,true),source:'participant:'+participant,
    provenance:'derived_interpretation',observed_at:null});
  const notes = [
    note('Open question',input.question),
    {label:'Unclassified / needs review',text:evidence,source,provenance:'imported_unverified',observed_at:null},
    note('New candidate',input.judgment),
    note('Deferred item / revisit condition',input.uncertainty),
    note('Next check',input.next_action),
  ];
  return {key:input.request_key,payload:(scope:Scope)=>normalizePayload(scope,definition,notes)};
}

export function opening(input:unknown, participant:string) {
  exact(input,fields+',name,confirm');
  const name = boundedText(input.name,true);
  if ([...name].length>120) fail('invalid_project_name');
  if (input.confirm!=='create-private-project') fail('confirmation_required');
  return {...plan(input,participant),name,fingerprint:hash(canonical(input))};
}

export function ownerEntry(env:Environment, participant:string):Access {
  return {env,DB:env.DB,local:false,signout:'',workspace_id:env.WORKSPACE_ID,project_id:env.PROJECT_ID,
    author_ref:env.AUTHOR_REF,principalHash:ownerPrincipal(env.WORKSPACE_ID,participant),projectEntry:true,
    betaAuthor:true,lifecycle:true,fileHistoryLimit:HISTORY_FILES,historyRead:{rows:0,bytes:0}};
}

async function membership(s:Access, participant:string) {
  const member = await s.DB.prepare(`SELECT a.participant_id, b.project_id,
      (SELECT count(*) FROM web_planning_beta_portfolio WHERE workspace_id=b.workspace_id AND principal_hash=b.principal_hash) AS retained,
      (SELECT count(*) FROM web_planning_beta_projects WHERE workspace_id=b.workspace_id AND principal_hash=b.principal_hash) AS bound
    FROM web_planning_beta_author b LEFT JOIN web_planning_agent_owner a USING(workspace_id,principal_hash)
    WHERE b.workspace_id=? AND b.principal_hash=?`).bind(s.workspace_id,s.principalHash)
    .first<{participant_id:string;project_id:string|null;retained:number;bound:number}>();
  // A former owner keeps their author seat, even after giving up its
  // only project. A broken primary without a transfer is still refused.
  if(member && member.participant_id===participant && member.project_id===null && member.retained===0 &&
      await s.DB.prepare(`SELECT 1 FROM web_planning_agent_succession r
        JOIN web_planning_beta_projects p USING(workspace_id,project_id)
        JOIN web_planning_agent_owner a USING(workspace_id,principal_hash)
        WHERE r.workspace_id=? AND r.from_id=? AND r.state='accepted' AND a.participant_id=r.to_id
          AND NOT EXISTS (SELECT 1 FROM web_planning_workspace WHERE workspace_id=? AND owner_login_hash=?)`)
        .bind(s.workspace_id,participant,s.workspace_id,s.principalHash).first().catch(()=>null)) return member;
  if (member && (member.participant_id!==participant || !member.project_id || !member.bound || member.retained!==member.bound))
    fail('agent_owner_unavailable',503);
  return member;
}

export async function ownedProject(entry:Access, id:string) {
  const row = await entry.DB.prepare(`SELECT w.author_ref,w.name,w.continuation_work_id,w.creation_key
    FROM web_planning_workspace w JOIN web_planning_beta_projects p USING(workspace_id,project_id)
    WHERE w.workspace_id=? AND w.project_id=? AND p.principal_hash=? AND w.owner_login_hash=p.principal_hash
      AND w.singleton<>1`).bind(entry.workspace_id,id,entry.principalHash)
    .first<{author_ref:string;name:string;continuation_work_id:string;creation_key:string}>();
  if (!row) fail('project_unavailable',404);
  const s:Access = {...entry,projectEntry:undefined,project_id:id,author_ref:row.author_ref,projectName:row.name,
    ownerHash:entry.principalHash,betaProject:true,continuationWork:row.continuation_work_id};
  return {...s,received:row.creation_key==='beta:received:'+id};
}

async function save(s:Access, participant:string, work:string, input:Body, start:boolean) {
  exact(input,fields+',expected'+(start?',work_id':''));
  const expected = binding(input.expected);
  if (start !== (expected.revision===0)) fail('invalid_binding');
  const {key,payload} = plan(input,participant);
  const chain = await readWork(s,work);
  const r = makeRevision(s,work,expected,key,payload(s),new Date().toISOString());
  const receipt = await requestRevision(s,key);
  if (!receipt) {
    if (!sameBinding(headBinding(chain.at(-1)),expected)) fail('refresh_required',409);
    await append({...s,agentProjectOwner:s.principalHash},chain,r);
  }
  const retained = await readWork(s,work);
  const saved = retained.find(row=>row.request_key===key);
  if (!saved && !receipt) fail('refresh_required',409);
  if (!saved || saved.request_fingerprint!==r.request_fingerprint) fail('altered_replay',409);
  return {saved,replayed:!!receipt};
}

function query(url:URL, allowed:string[]) {
  const params = url.searchParams;
  if ([...params.keys()].some(k=>!allowed.includes(k) || params.getAll(k).length!==1)) fail('invalid_query',400);
  const cursor = params.get('cursor');
  if (cursor!==null && !UUID.test(cursor)) fail('invalid_cursor',400);
  return {cursor:cursor??'',state:archiveFilter(params.get('state')),q:params.has('q')?searchQuery(params.get('q')):''};
}

export const projectQuery = (url:URL) => query(url,['cursor','state','q']);

function scoped(s:Access, input:Body) {
  if (Object.hasOwn(input,'workspace_id') || Object.hasOwn(input,'project_id')) fail('scope_denied',403);
  return {...input,workspace_id:s.workspace_id,project_id:s.project_id};
}

export async function projectRequest(env:Environment, grant:OwnerAdmission, path:string[], url:URL, body:Body|undefined,
  vacancy:boolean, metered:boolean, collaboration=false) {
  const {participantId,policy} = grant;
  const entry = {...ownerEntry(env,participantId),agentAuthority:grant};
  const member = await membership(entry,participantId);
  if (!path.length) {
    if (body) return createPlan(entry,opening(body,participantId),{...grant,releasedSeat:member?.project_id===null});
    const {cursor,state,q} = projectQuery(url);
    const page = await listProjects(entry,cursor,state,q);
    return {...page,can_create_project:policy.mode==='open' && metered && (member
      ? member.retained<policy.max_projects && !!page.can_create_project : vacancy)};
  }
  const [project,route,id,tail] = path;
  if (!member || !UUID.test(project)) fail('project_unavailable',404);
  const s = await ownedProject(entry,project);
  const transfer=s.received ? await receivedProject(s.DB,s.workspace_id,project,participantId) : null;
  if (collaboration) return agentRounds(s,path,url,body,grant.expiresAt);
  if (path.length===2) {
    if (route==='archive' && body) return changeArchive(entry,project,null,body);
    if (route==='plan' && body) return selectContinuingPlan(s,scoped(s,body));
    if (route==='search' && !body) {
      if ([...url.searchParams.keys()].some(k=>!['cursor','q'].includes(k) || url.searchParams.getAll(k).length!==1))
        fail('invalid_query',400);
      return searchWork(s,searchQuery(url.searchParams.get('q')),url.searchParams.get('cursor'));
    }
    if (route!=='works') fail('not_found',404);
    if (body) {
      if (typeof body.work_id!=='string' || !UUID.test(body.work_id)) fail('invalid_work');
      return save(s,participantId,body.work_id,body,true);
    }
    const {cursor,state} = query(url,['cursor','state']);
    return listWork(s,cursor,state);
  }
  if (url.search || path.length>4 || (path.length>1 && (route!=='works' || !UUID.test(id)))) fail('not_found',404);
  const work = id ?? s.continuationWork;
  if (!work) fail('work_not_found',404);
  if (body) {
    if (tail==='archive') return changeArchive(s,project,work,scoped(s,body));
    if (path.length===3) return save(s,participantId,work,body,false);
    fail('not_found',404);
  }
  const chain = await readWork(s,work);
  const head = chain.at(-1);
  if (!head) fail('work_not_found',404);
  if (tail==='export') return chain.some(r=>r.files!==undefined) ? completeExport(s,chain) : exportWork(chain);
  if (tail==='history') return {revisions:chain};
  if (tail) fail('not_found',404);
  const state = await workState(s,work);
  if (!state || state.archived===undefined) fail('agent_owner_unavailable',503);
  const writable = metered && policy.mode!=='read_only' && !state.archived && !state.project_archived;
  const resume = await readWorkResume(s,chain,undefined,!writable);
  return {project_id:project,name:s.projectName,state,head,original:chain[0],resume,...(transfer?{transfer}:{}),
    actions:['history','export',...(writable?['save']:[])]};
}
