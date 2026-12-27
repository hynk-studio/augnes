import { canonical, exact, fail, hash, UUID } from './contract';
import { agentWriteGate, type AgentAuthority } from './agent-connection';
import { requirePublishableText } from './public-requests';
import { boundedDatabase, type Database } from './store';
import type { Environment } from './access';
import archive from './news-watch-ai-history.json';
import { validateNewsLink } from './news-watch-link.mjs';

// Freeze the edition, including evidence and overlap groups. An archive edit
// requires a fresh review even if the displayed calendar date stays the same.
export const edition = hash(JSON.stringify(archive));
export const inboxPath = '/news-watch/inbox';
export const agentPath = '/api/agent-news-watch';
export const metadataPath = '/.well-known/oauth-protected-resource' + agentPath;
export const agentScope = 'augnes:news-watch';
export const reviewScope = 'augnes:news-watch-review';
export const enabled = (env:Environment) =>
  env.NEWS_WATCH_INBOX === 'review-v1' || env.NEWS_WATCH_INBOX === 'read-only-v1';
export const writable = (env:Environment) => env.NEWS_WATCH_INBOX === 'review-v1';
export const states = ['pending','recommended','approved','rejected','withdrawn'] as const;
type State = typeof states[number];
const transitions = {
  submit:'pending', revise:'pending', recommend:'recommended',
  reject:'rejected', approve:'approved', withdraw:'withdrawn',
} as const;
type Action = keyof typeof transitions;
type Candidate = Record<'schema'|'status'|'asOf'|'from'|'to'|'source'|'type'|'locator'|'reason',string>;
export type Reviewer = {
  DB:Database; workspace:string; actor:string; role:'contributor'|'reviewer'|'publisher';
  agent?:AgentAuthority; write:boolean;
};
type Row = {
  id:string; revision:number; action:Action; state:State; candidate:string; note:string;
  proposer:string; actor:string; created_ms:number; fingerprint:string; snapshot:string;
};
const current = `NOT EXISTS (SELECT 1 FROM web_planning_news_link newer WHERE newer.workspace_id=n.workspace_id
  AND newer.id=n.id AND newer.revision>n.revision)`;
const table = 'web_planning_news_link';
const pageSize = 12;
const maxPublished = 256;
const pairKey = (p:Candidate) => [p.from,p.to].sort().join('/');
function checkText(value:unknown, name:string, max:number): asserts value is string {
  if (typeof value !== 'string' || value.length > max || !value.trim() ||
      !value.isWellFormed() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) fail('invalid_'+name);
  requirePublishableText(value,name);
}

function validate(value:unknown): Candidate {
  const result = validateNewsLink(JSON.stringify(value),archive);
  if ('error' in result) fail(result.error);
  const candidate:Candidate = result.candidate;
  checkText(candidate.locator,'locator',300);
  checkText(candidate.reason,'reason',1500);
  return candidate;
}

// Only an independent review can reach the publisher. A changed proposal
// returns to pending. Reserve revisions for the decision and a withdrawal.
function actions(user:Reviewer, row:Row):Action[] {
  if (!user.write || user.actor===row.proposer) return [];
  if (user.role==='publisher') {
    if (row.state==='approved') return ['withdraw'];
    if (row.state==='recommended') return row.actor===user.actor ? ['reject'] : ['approve','reject'];
    if (row.state==='pending') return ['reject'];
  }
  if (user.role==='reviewer' && row.state==='pending')
    return row.revision<21 ? ['revise','recommend','reject'] : ['recommend','reject'];
  return [];
}

function event(row:Row) {
  return {revision:row.revision,action:row.action,state:row.state,at:new Date(row.created_ms).toISOString(),
    proposal:JSON.parse(row.candidate) as Candidate,note:row.note};
}
function item(user:Reviewer,row:Row) {
  const proposal=JSON.parse(row.candidate) as Candidate;
  const source=(id:string)=>archive.nodes.find(n=>n.id===id)!;
  return {from:source(proposal.from),to:source(proposal.to),id:row.id,...event(row),own:row.proposer===user.actor,actions:actions(user,row),
    overlap:archive.overlap.filter(g=>g.members.includes(proposal.from)||g.members.includes(proposal.to))};
}

export async function queue(user:Reviewer, params:URLSearchParams) {
  const {DB,workspace,actor,role}=user;
  const mine=role==='contributor';
  const state=params.get('state') ?? (mine?'all':role==='publisher'?'recommended':'pending');
  const id=params.get('id'), cursor=params.get('cursor');
  // Capture the exact sort key, even if the last row on this page is edited.
  const [time,key]=cursor?.split('.') ?? [];
  if (params.size!==new Set(params.keys()).size || [...params.keys()].some(k=>!['state','cursor','id'].includes(k)) ||
      state!=='all' && !states.some(s=>s===state) || (cursor!==null && (!/^[0-9]{1,15}\.[^.]+$/.test(cursor) || !UUID.test(key))) ||
      id!==null && (!UUID.test(id)||params.size!==1)) fail('invalid_queue_query',400);
  const scope=`n.workspace_id=? AND n.snapshot=?${mine?' AND n.proposer=?':''}`;
  const args=[workspace,edition,...(mine?[actor]:[])];
  const base={snapshot:edition, role,read_only:!user.write,can_submit:user.write && role!=='publisher'};
  if (id) {
    const {results}=await DB.prepare(`SELECT * FROM ${table} n WHERE ${scope} AND n.id=? ORDER BY n.revision`)
      .bind(...args,id).all<Row>();
    const last=results.at(-1);
    if (!last) fail('not_found',404);
    return {...base,items:[item(user,last)],history:results.map(event),next_cursor:null,state};
  }
  const {results}=await DB.prepare(`SELECT * FROM ${table} n WHERE ${scope}
    ${state==='all'?'':'AND n.state=?'} AND ${current}
    ${cursor?'AND (n.created_ms,n.id)<(?,?)':''}
    ORDER BY n.created_ms DESC,n.id DESC LIMIT ?`)
    .bind(...args,...(state==='all'?[]:[state]),...(cursor?[Number(time),key]:[]),pageSize+1).all<Row>();
  const last=results[pageSize-1];
  return {...base,state,items:results.slice(0,pageSize).map(row=>item(user,row)),
    next_cursor:results.length>pageSize?last.created_ms+'.'+last.id:null};
}

export async function decide(user:Reviewer,raw:unknown) {
  if (!user.write) fail('read_only',403);
  if (!raw || typeof raw!=='object' || !('action' in raw) || typeof raw.action!=='string' ||
      !Object.hasOwn(transitions,raw.action)) fail('invalid_action');
  const action=raw.action as Action;
  const submit=action==='submit';
  const edit=action==='revise';
  exact(raw,'action,operation_id,snapshot'+(submit?',proposal':',id,revision,note'+(edit?',proposal':''))+
    (action==='approve'?',publish':action==='recommend'?',checked':''));
  const input:Record<string,any>=raw;
  if (input.snapshot!==edition) fail('wrong_snapshot',409);
  if (typeof input.operation_id!=='string' || !UUID.test(input.operation_id)) fail('invalid_operation');
  if (action==='approve' && input.publish!==true || action==='recommend' && input.checked!==true) fail('confirmation_required');
  if (!submit) {
    if (typeof input.id!=='string' || !UUID.test(input.id) || !Number.isSafeInteger(input.revision) ||
        input.revision<1 || input.revision>=24) fail('invalid_revision');
    checkText(input.note,'note',800);
  }
  const {DB,workspace,actor}=user;
  const fingerprint=hash(canonical(input));
  const replay=async()=>{
    const prior=await DB.prepare(`SELECT * FROM ${table} WHERE workspace_id=? AND actor=? AND operation_id=?`)
      .bind(workspace,actor,input.operation_id).first<Row>();
    if (!prior) return;
    if (prior.fingerprint!==fingerprint) fail('operation_conflict',409);
    return {id:prior.id,revision:prior.revision,state:prior.state,replayed:true};
  };
  const previous=await replay();
  if(previous) return previous;
  const id=submit?crypto.randomUUID():input.id;
  let proposer=actor;
  let candidate:Candidate;
  const revision=submit?1:input.revision+1;
  if (submit) {
    if (user.role==='publisher') fail('scope_denied',403);
    candidate=validate(input.proposal);
  } else {
    if (user.role==='contributor') fail('scope_denied',403);
    const head=await DB.prepare(`SELECT * FROM ${table} WHERE workspace_id=? AND snapshot=? AND id=? ORDER BY revision DESC LIMIT 1`)
      .bind(workspace,edition,id).first<Row>();
    if (!head) fail('not_found',404);
    if (head.proposer===actor) fail('independent_review_required',403);
    if (head.revision!==input.revision) fail('stale_revision',409);
    if (!actions(user,head).includes(action)) fail('decision_denied',403);
    proposer=head.proposer;
    const prior=JSON.parse(head.candidate) as Candidate;
    candidate=edit?validate(input.proposal):prior;
    if (edit && (prior.from!==candidate.from || prior.to!==candidate.to)) fail('pair_changed');
    if (edit && canonical(prior)===canonical(candidate)) fail('unchanged_proposal');
    if (action==='approve' || action==='recommend') validate(candidate);
  }
  const pair=pairKey(candidate);
  const gate=agentWriteGate(workspace,user.agent);
  // Serialize concurrent reviewers and duplicate submissions *inside* the insert.
  // A decision can only advance the exact head read above. Rejected/withdrawn
  // threads stay historical, and a fresh proposal starts with a new ID.
  const predicate=submit?`NOT EXISTS (SELECT 1 FROM ${table} n WHERE n.workspace_id=? AND n.snapshot=? AND n.pair=?
      AND n.state NOT IN ('rejected','withdrawn') AND ${current})
    AND (SELECT count(*) FROM ${table} WHERE workspace_id=? AND proposer=? AND revision=1 AND created_ms>=?)<8
    AND (SELECT count(*) FROM ${table} WHERE workspace_id=? AND snapshot=? AND revision=1 AND created_ms>=?)<80`:
    `(SELECT max(revision) FROM ${table} WHERE workspace_id=? AND id=?)=?
     ${action==='approve'?`AND (SELECT count(*) FROM ${table} n WHERE n.workspace_id=? AND n.snapshot=?
       AND state='approved' AND ${current})<${maxPublished}`:''}`;
  const now=Date.now(),day=now-now%86400000;
  const checks=submit?[workspace,edition,pair,workspace,actor,day,workspace,edition,day]:
    [workspace,id,input.revision,...(action==='approve'?[workspace,edition]:[])];
  const state=transitions[action];
  const result=await DB.prepare(`INSERT INTO ${table}
    (workspace_id,snapshot,id,revision,pair,proposer,actor,operation_id,fingerprint,action,state,candidate,note,created_ms)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${predicate} ${gate.sql} ON CONFLICT DO NOTHING`)
    .bind(workspace,edition,id,revision,pair,proposer,actor,input.operation_id,fingerprint,action,state,JSON.stringify(candidate),
      submit?'':input.note,now,...checks,...gate.args).run();
  if(result.meta.changes===1) return {id,revision,state,replayed:false};
  const same=await replay();
  if(same) return same;
  if (submit) {
    const live=await DB.prepare(`SELECT state FROM ${table} n WHERE workspace_id=? AND snapshot=? AND pair=?
      AND state NOT IN ('rejected','withdrawn') AND ${current} LIMIT 1`).bind(workspace,edition,pair).first();
    if (live) fail('already_in_review_or_linked',409);
    fail('submission_limit',429);
  }
  fail('decision_conflict',409);
}

export async function publicGraph(env:Environment) {
  if (!enabled(env)) return archive;
  const {results}=await boundedDatabase(env.DB).prepare(`SELECT n.id,n.revision,n.candidate,n.created_ms
    FROM ${table} n WHERE n.workspace_id=? AND n.snapshot=? AND n.state='approved' AND ${current}
    ORDER BY n.created_ms,n.id LIMIT ?`).bind(env.WORKSPACE_ID,edition,maxPublished+1).all<Row>();
  if (results.length>maxPublished) fail('graph_unavailable',503);
  const extra=results.map(row=>{
    const {from,to,type,reason,locator}=validate(JSON.parse(row.candidate));
    return {from,to,type,reason,locator,reviewed_at:new Date(row.created_ms).toISOString()};
  });
  return {...archive,edges:[...archive.edges,...extra],proposal:{...archive.proposal,
    delivery:writable(env)?'Send a proposal to the signed-in inbox or save a local copy. Only the publisher can approve publication.':
      'Submissions are paused. Save a local copy for later.',
    inbox:inboxPath,snapshot:edition,can_submit:writable(env)}};
}
