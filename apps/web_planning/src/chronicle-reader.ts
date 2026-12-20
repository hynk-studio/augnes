import { authorize, editorIdentity, projectEntryEnabled, sharedHomeEnabled, type Access, type Principal } from './access';
import { activeContinuation } from './continuation';
import { exact, fail, Refusal, UUID, workRef } from './contract';
import { listWorkIds, readWork } from './store';
import { chronicleChoices, chronicleCutoff, findChronicleSource, visibleChain } from './chronicle-sources';

// Discovery is a page of pointers. No pointer admits history: the ordinary
// owner / continuation readers validate every selected chain independently.
async function workChoices(s:Access, cursor:string) {
  const page=await listWorkIds(s,cursor);
  const ids=page.slice(0,10).map(row=>row.work_id);
  if(!ids.length)return {items:[],next:null};
  const {results}=await s.DB.prepare(`SELECT r.work_id,r.revision,r.fingerprint,r.envelope ->> '$.definition.goal' AS goal
    FROM json_each(?) i CROSS JOIN web_planning_revision r
    WHERE r.workspace_id=? AND r.project_id=? AND r.work_id=i.value AND r.revision=(
      SELECT MAX(h.revision) FROM web_planning_revision h WHERE h.workspace_id=r.workspace_id
        AND h.project_id=r.project_id AND h.work_id=r.work_id)
      AND NOT EXISTS (SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=r.workspace_id
        AND e.project_id=r.project_id AND e.work_id=r.work_id)
    ORDER BY r.work_id`).bind(JSON.stringify(ids),s.workspace_id,s.project_id)
    .all<{work_id:string;revision:number;fingerprint:string;goal:string}>();
  if(results.length!==ids.length)fail('refresh_required',409);
  const items=results.map(({goal,...ref},index)=>{
    if(typeof goal!=='string'||!goal||ref.work_id!==ids[index])fail('refresh_required',409);
    return {role:'owner',project_id:s.project_id,ref:workRef(ref),title:s.projectName||'Private workspace',goal};
  });
  return {items,next:page.length>10?ids[9]:null};
}

type CheckedHead={project_id:string;work_id:string;revision:number;fingerprint:string;grant_id:string|null;author_ref:string};
// Authorize each scope through its normal entry. Then observe all heads,
// erasures and grants together. No per-work partial success escapes this
// read. The continuation table does not exist on older owner-only stores.
async function confirmHeads(origin:Access,heads:CheckedHead[]) {
  const shared=heads.some(h=>h.grant_id!==null);
  const matchGrant=shared?`LEFT JOIN web_planning_continuation g
    ON g.grant_id=i.grant_id AND g.workspace_id=w.workspace_id AND g.project_id=w.project_id
      AND g.work_id=i.work_id AND g.issuer_hash=w.owner_login_hash
      AND g.recipient_hash=? AND g.revoked_at IS NULL`:'';
  const args=[JSON.stringify(heads),...(shared?[origin.principalHash]:[]),origin.workspace_id,origin.principalHash];
  const row=await origin.DB.prepare(`WITH selection AS MATERIALIZED (
      SELECT value ->> '$.project_id' AS project_id,value ->> '$.work_id' AS work_id,
        value ->> '$.revision' AS revision,value ->> '$.fingerprint' AS fingerprint,
        value ->> '$.author_ref' AS author_ref,value ->> '$.grant_id' AS grant_id FROM json_each(?)
    ) SELECT count(*) AS n,${shared?'min(g.expires)':'NULL'} AS expires
    FROM selection i CROSS JOIN web_planning_workspace w CROSS JOIN web_planning_revision r
    ${matchGrant}
    WHERE w.workspace_id=? AND w.project_id=i.project_id AND w.author_ref=i.author_ref
      AND ((i.grant_id IS NULL AND w.owner_login_hash=?)${shared?' OR g.grant_id IS NOT NULL':''})
      AND r.workspace_id=w.workspace_id AND r.project_id=i.project_id AND r.work_id=i.work_id
      AND r.revision=i.revision AND r.fingerprint=i.fingerprint
      AND r.revision=(SELECT max(h.revision) FROM web_planning_revision h
        WHERE h.workspace_id=w.workspace_id AND h.project_id=i.project_id AND h.work_id=i.work_id)
      AND NOT EXISTS (SELECT 1 FROM web_planning_erased e
        WHERE e.workspace_id=w.workspace_id AND e.project_id=i.project_id AND e.work_id=i.work_id)`)
    .bind(...args).first<{n:number;expires:number|null}>();
  const now=Date.now();
  if(row?.n!==heads.length||shared&&(row.expires===null||row.expires<=now))fail('refresh_required',409);
  return {current:true,expires_in_ms:row.expires===null?null:row.expires-now};
}

// One request budget, including every new authorization. A lost peer, a
// replaced head and an erased work produce the same empty refusal.
export async function chronicleRead(request:Request, origin:Access, principal:Principal) {
  const params=new URL(request.url).searchParams;
  if(!request.headers.has('x-web-planning-project') ||
      request.headers.get('x-chronicle-editor')!==editorIdentity(origin))fail('access_denied',403);
  const env=origin.env;
  async function select(project:string,grant?:string) {
    if(!grant && project===origin.project_id)return origin;
    if(!projectEntryEnabled(env) || grant && !sharedHomeEnabled(env))fail('refresh_required',409);
    const headers=new Headers(request.headers);
    headers.set('x-web-planning-project',project);
    return authorize(new Request(request.url,{headers}),env,principal,undefined,false,grant);
  }
  try {
    const check=request.headers.get('x-chronicle-heads');
    const find=request.headers.get('x-chronicle-find');
    const at=chronicleCutoff(request.headers.get('x-chronicle-through'));
    if(find!==null){
      if(params.size||check!==null||at!==null)fail('invalid_selection');
      return await findChronicleSource(request,origin,principal,find,select,confirmHeads);
    }
    if(at!==null&&check===null)fail('invalid_selection');
    if(check!==null){
      if(params.size || check.length>2048)fail('invalid_selection');
      let rows:unknown;
      try { rows=JSON.parse(check); } catch { fail('invalid_selection'); }
      if(!Array.isArray(rows)||!rows.length||rows.length>6||at!==null&&rows.length!==2)fail('invalid_selection');
      const seen=new Set<string>();
      const heads:CheckedHead[]=[];
      for(const row of rows){
        exact(row,'project_id,grant_id,ref');
        const {project_id,grant_id}=row, ref=workRef(row.ref);
        if(typeof project_id!=='string'||!UUID.test(project_id)||
          grant_id!==null&&(typeof grant_id!=='string'||!UUID.test(grant_id))||
          typeof ref.work_id!=='string'||typeof ref.fingerprint!=='string'||
          !seen.size&&(project_id!==origin.project_id||grant_id!==null)||
          seen.has(project_id+'/'+ref.work_id))fail('invalid_selection');
        seen.add(project_id+'/'+ref.work_id);
        const s=await select(project_id,grant_id??undefined);
        if(grant_id){
          const grant=await activeContinuation(s);
          if(grant.work_id!==ref.work_id)fail('refresh_required',409);
        }
        // A historical preview supplies its visible prefix only. Verify
        // that boundary without returning a later head to the browser.
        if(at!==null&&heads.length===1){
          const chain=await readWork(s,ref.work_id),last=visibleChain(chain,at).at(-1);
          if(!last||last.revision!==ref.revision||last.fingerprint!==ref.fingerprint)fail('refresh_required',409);
          const current=chain.at(-1)!;
          heads.push({work_id:ref.work_id,revision:current.revision,fingerprint:current.fingerprint,
            project_id,grant_id,author_ref:s.author_ref});
        }else heads.push({...ref,project_id,grant_id,author_ref:s.author_ref});
      }
      return await confirmHeads(origin,heads);
    }
    const cursor=params.get('cursor')??undefined;
    if(cursor!==undefined && !UUID.test(cursor) || params.size!==(cursor?2:1))fail('invalid_selection');
    const project=params.get('project');
    if(project && UUID.test(project))return await workChoices(await select(project),cursor??'');
    const section=params.get('section');
    if(section!=='owned' && section!=='shared')fail('invalid_selection');
    const page=await chronicleChoices(request,origin,principal,section,cursor);
    const deadline=Math.min(...page.items.map(item=>item.expires??Infinity));
    const now=Date.now();
    if(deadline<=now)fail('refresh_required',409);
    return {items:page.items.map(({role,project_id,grant_id,ref,title,goal})=>
      ({role,project_id,grant_id,ref,title,goal})),next:page.next,
      expires_in_ms:Number.isFinite(deadline)?deadline-now:null};
  }catch(error){
    if(error instanceof Refusal && [403,404,410].includes(error.status))fail('refresh_required',409);
    throw error;
  }
}
