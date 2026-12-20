import { authorizeSharedHome, projectEntryEnabled, sharedHomeEnabled, type Access, type Principal } from './access';
import { readAccountOverview } from './account-overview';
import { workState } from './beta-lifecycle';
import { chronicleDay, chronicleDeclaration, chronicleProvenance } from './chronicle-declarations.cjs';
import { chronicleEdge, chronicleEvents, chroniclePreview, chronicleSame } from './chronicle-events.mjs';
import { activeContinuation } from './continuation';
import { exact, fail, HISTORY_READ_ROWS, reference, UUID, workRef, type Revision } from './contract';
import { followUpOccurrences } from './follow-up-questions';
import { readWork } from './store';
import { sharedWorkHeads } from './shared-work';

type Choice={project_id:string;work_id:string;grant_id?:string};
type Cursor={section:'owned'|'shared';page:string;project:string;work:string};
type Select=(project:string,grant?:string)=>Promise<Access>;
type Checked={project_id:string;work_id:string;revision:number;fingerprint:string;grant_id:string|null;author_ref:string};
type Confirm=(origin:Access,heads:Checked[])=>Promise<{expires_in_ms:number|null}>;

const pageSize=20;
const first:Cursor={section:'owned',page:'',project:'',work:''};
function cursor(value:unknown):Cursor {
  if(value===null)return first;
  exact(value,'section,page,project,work');
  if(!['owned','shared'].includes(value.section)||
    [value.page,value.project,value.work].some(id=>typeof id!=='string'||id!==''&&!UUID.test(id))||
    Boolean(value.project)!==Boolean(value.work)||value.section==='shared'&&value.work)fail('invalid_selection');
  return value as Cursor;
}

export async function chronicleChoices(request:Request,origin:Access,principal:Principal,section:'owned'|'shared',cursor=''){
  const headers=new Headers(request.headers);
  headers.delete('x-web-planning-project');
  const entry=new Request(request.url,{headers});
  if(section==='owned'){
    const overview=await readAccountOverview(entry,origin.env,principal,section,cursor||undefined,'heads');
    return overview.sections.owned!;
  }
  if(!sharedHomeEnabled(origin.env))return {items:[],next:null};
  const page=await sharedWorkHeads(authorizeSharedHome(entry,origin.env,principal),cursor);
  return {next:page.next,items:page.items.map(row=>({role:row.max_updates===0?'shared_reader':'shared_contributor',
    project_id:row.project_id,grant_id:row.grant_id,expires:row.expires,ref:{work_id:row.work_id,revision:row.revision,fingerprint:row.fingerprint},
    title:row.goal,goal:row.goal}))};
}

// Enumerate only the signed-in account's normal project or grant pages.
// Seek over work IDs on the scoped revision primary key. An empty project
// and a work with a thousand saves each cost a bounded number of seeks.
async function choices(request:Request,origin:Access,principal:Principal,after:Cursor) {
  const {section,page,project,work}=after;
  const account=()=>chronicleChoices(request,origin,principal,section,page);
  if(section==='shared'){
    if(!sharedHomeEnabled(origin.env))fail('invalid_selection');
    const {items,next}=await account();
    // A work may be shared more than once. Keep one ordinary grant per
    // work, preferring read-only. Never combine their rights or expiry.
    const works=new Map<string,Choice>();
    for(const item of items){
      const key=item.project_id+'/'+item.ref!.work_id;
      if(!works.has(key)||item.role==='shared_reader')works.set(key,
        {project_id:item.project_id!,grant_id:item.grant_id!,work_id:item.ref!.work_id});
    }
    const batch=[...works.values()];
    return {batch,next:next?{...after,page:next}:null};
  }
  const projects=projectEntryEnabled(origin.env)?await account():{items:[{project_id:origin.project_id}],next:null};
  const ids=projects.items.map(p=>p.project_id!).filter(id=>id>=project);
  const {results}=await origin.DB.prepare(`WITH RECURSIVE works(project_id,work_id,n) AS (
    SELECT value,CASE WHEN value=? THEN ? ELSE '' END,0 FROM json_each(?)
    UNION ALL SELECT project_id,(SELECT min(r.work_id) FROM web_planning_revision r
      WHERE r.workspace_id=? AND r.project_id=works.project_id AND r.work_id>works.work_id),
      n+1 FROM works WHERE work_id IS NOT NULL AND n<=${pageSize})
    SELECT project_id,work_id FROM works WHERE n>0 AND work_id IS NOT NULL
    ORDER BY project_id,work_id LIMIT ${pageSize+1}`)
    .bind(project,work,JSON.stringify(ids),origin.workspace_id).all<Choice>();
  const batch=results.slice(0,pageSize),last=batch.at(-1);
  const next:Cursor|null=last&&results.length>pageSize?{...after,project:last.project_id,work:last.work_id}:
    projects.next?{...first,page:projects.next}:sharedHomeEnabled(origin.env)?{...first,section:'shared'}:null;
  return {batch,next};
}

// The caller cannot submit a target fingerprint or pick a foreign scope.
// Compare one recorded reference inside a page of authorized works. Only
// the matching chain is opened, through its existing role-specific reader.
async function match(origin:Access,batch:Choice[],pin:string) {
  if(!batch.length)return;
  const {results}=await origin.DB.prepare(`SELECT i.key AS position,
    (SELECT max(CASE WHEN r.fingerprint=? THEN r.revision END)
     FROM web_planning_revision r WHERE r.workspace_id=? AND r.project_id=i.value ->> '$.project_id'
       AND r.work_id=i.value ->> '$.work_id' AND r.revision<=${HISTORY_READ_ROWS}) AS revision
    FROM json_each(?) i`).bind(pin,origin.workspace_id,JSON.stringify(batch))
    .all<{position:number;revision:number|null}>();
  if(results.length!==batch.length)fail('refresh_required',409);
  const hits=results.filter(row=>row.revision!==null);
  if(hits.length!==1)return;
  return {...batch[hits[0].position],revision:hits[0].revision!};
}

export function chronicleCutoff(at:unknown):string|null {
  if(at===null)return null;
  if(typeof at!=='string'||(!chronicleDay(at)&&(!Number.isFinite(Date.parse(at))||
      new Date(at).toISOString()!==at)))fail('invalid_selection');
  return at;
}

export function visibleChain(chain:Revision[],at:string|null) {
  // A save cannot be shown before its last unavailable predecessor.
  const end=at===null?-1:chain.findIndex(r=>r.recorded_at.slice(0,at.length)>at);
  return end===-1?chain:chain.slice(0,end);
}

function events(chain:Revision[]) {
  return chronicleEvents(chain,followUpOccurrences(chain).follow_up_occurrences,chronicleDeclaration);
}
async function read(select:Select,choice:Choice) {
  const {project_id,grant_id,work_id}=choice;
  const scope=await select(project_id,grant_id);
  const grant=grant_id?await activeContinuation(scope):null;
  if(grant&&grant.work_id!==work_id)fail('refresh_required',409);
  const chain=await readWork(scope,work_id);
  const head=chain.at(-1);
  if(!head)fail('refresh_required',409);
  const checked={...reference(head),project_id,grant_id:grant_id??null,author_ref:scope.author_ref};
  return {scope,chain,checked,role:!grant?'owner':grant.max_updates===0?'shared_reader':'shared_contributor'};
}

export async function findChronicleSource(request:Request,origin:Access,principal:Principal,raw:string,
  select:Select,confirm:Confirm) {
  if(raw.length>1200)fail('invalid_selection');
  let value:unknown;
  try{value=JSON.parse(raw);}catch{fail('invalid_selection');}
  exact(value,'via,index,at,after');
  exact(value.via,'project_id,grant_id,ref');
  const {project_id,grant_id}=value.via,ref=workRef(value.via.ref);
  const at=chronicleCutoff(value.at),after=cursor(value.after);
  if(typeof project_id!=='string'||!UUID.test(project_id)||typeof ref.work_id!=='string'||typeof ref.fingerprint!=='string'||
      grant_id!==null&&(typeof grant_id!=='string'||!UUID.test(grant_id))||
      !Number.isSafeInteger(value.index)||value.index<0)fail('invalid_selection');
  const anchor=await read(select,{project_id,grant_id:grant_id??undefined,work_id:ref.work_id});
  const selected=events(visibleChain(anchor.chain,at))[ref.revision-1];
  const link=selected?.links[value.index];
  if(!link||!chronicleSame(ref,selected.r))fail('invalid_selection');
  const {batch,next}=await choices(request,origin,principal,after);
  // Native references already specify a work and revision. Intersect
  // with the readable page before following that exact occurrence.
  const native=!link.declared&&batch.find(item=>item.project_id===link.ref.project_id&&item.work_id===link.ref.work_id);
  const found=link.declared?await match(origin,batch,link.ref.fingerprint):
    native&&{...native,revision:link.ref.revision};
  if(!found){
    await confirm(origin,[anchor.checked]);
    return {next};
  }
  const target=found.project_id===project_id&&found.work_id===ref.work_id?anchor:await read(select,found);
  const chain=visibleChain(target.chain,at),list=events(chain);
  const edge=chronicleEdge(list[found.revision-1],selected,link);
  // Outside the time window or not an exact material binding. Continue
  // the same authorized search as for an absent or inaccessible version.
  if(!edge){
    await confirm(origin,[anchor.checked]);
    return {next};
  }
  const {scope,role}=target;
  const preview=chroniclePreview(edge,list,chronicleDeclaration,chronicleProvenance);
  const archive=at===null&&!found.grant_id?await workState(scope,found.work_id):undefined;
  const choice={project_id:scope.project_id,grant_id:found.grant_id??null,ref:reference(chain.at(-1)!),role};
  const {expires_in_ms}=await confirm(origin,[anchor.checked,target.checked]);
  return {next:null,choice,expires_in_ms,preview:{...preview,role,at,
    name:found.grant_id||at!==null?null:scope.projectName??'Private workspace',
    archived:archive?Boolean(archive.archived||archive.project_archived):undefined}};
}
