import { conversationsEnabled, emailApplicantMode, login, type Access, type Environment } from './access';
import { checkAgentConnection, agentWriteGate, type AgentAuthority } from './agent-connection';
import { boundedText, exact, fail, hash, Refusal, UUID } from './contract';
import { publicHistory } from './project-overview';
import { listedFrom, ownerListingDetails, projectLookup } from './project-directory';
import { requirePublishableText } from './public-requests';
import { publicationScope, publicationScopeValues } from './request-applications';
import type { Database } from './store';

type Context=Pick<Environment,'DB'|'WORKSPACE_ID'>;
type Project={listing_id:string;revision:number;intake_id:string};
type Sender={senderHash:string;agent?:AgentAuthority;keyExpiresAt?:number};

// An invited correspondent has no participant row. Check its time limit in
// the same statement as the insert or acknowledgement, just like a registration.
function writeGate(workspace:string,sender:Sender) {
  if(sender.keyExpiresAt===undefined)return agentWriteGate(workspace,sender.agent);
  return {sql:" AND (julianday('now')-2440587.5)*86400000<?",args:[sender.keyExpiresAt]};
}
type Review={reviewerHash:string;projectId:string|null};
type Reader=Sender|Review;
type ResponseEntry={status:string;body:string;at:string};
type Message={
  id:string;sender_kind:'agent'|'email';target:'project'|'operator';body:string;created_ms:number;
  listing_id:string|null;listing_name:string|null;revision:number|null;current_revision:number|null;intake_id:string|null;
  history_position:number|null;history_title:string|null;seen:number;responses:string;
};
export const statuses=['under_review','accepted','deferred','declined','implemented'];
const messages='web_planning_private_message',intakes='web_planning_note_intake';
const pageSize=12;

export async function requireConversations(db:Database) {
  if(!await db.prepare(`SELECT 1 FROM web_planning_schema WHERE version=7 AND
    (SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('${messages}','${intakes}'))=2`).first())
    fail('conversations_migration_required',503);
}

// Use the directory's live owner and listing conditions on discovery and again
// inside the write. A missing beta binding must not fall back to legacy access.
const activeListing=`${listedFrom} AND d.listing_id=? AND d.revision=? AND
  (NOT EXISTS(SELECT 1 FROM web_planning_beta_portfolio b WHERE b.workspace_id=d.workspace_id AND b.project_id=d.project_id)
   OR EXISTS(SELECT 1 FROM web_planning_beta_projects b WHERE b.workspace_id=d.workspace_id AND b.project_id=d.project_id
      AND b.principal_hash=d.issuer_hash AND b.archived=0))`;
const consent=`n.workspace_id=d.workspace_id AND n.project_id=d.project_id AND n.listing_id=d.listing_id
  AND n.revision=d.revision AND n.enabled=1`;

export async function privateNote(env:Environment,listing_id:string,revision:number) {
  if(!conversationsEnabled(env) || !emailApplicantMode(env))return null;
  const current=await env.DB.prepare(`${publicationScope} SELECT
    (SELECT intake_id FROM ${intakes} n WHERE ${consent}) AS intake_id ${activeListing}`)
    .bind(...publicationScopeValues(env),listing_id,revision).first<{intake_id:string|null}>();
  return current?.intake_id ? {listing_id,revision,intake_id:current.intake_id,url:'/conversations/note/'+listing_id+'/'+revision} : null;
}

export async function noteSettings(access:Access) {
  const {state,id}=await ownerListingDetails(access);
  const row=await access.DB.prepare(`SELECT n.intake_id,n.enabled,n.revision,n.listing_id,
      coalesce(b.archived,0) AS archived FROM web_planning_workspace w
    LEFT JOIN ${intakes} n USING(workspace_id,project_id)
    LEFT JOIN web_planning_beta_portfolio b USING(workspace_id,project_id)
    WHERE w.workspace_id=? AND w.project_id=? AND w.owner_login_hash=? AND w.author_ref=?`)
    .bind(access.workspace_id,access.project_id,access.principalHash,access.author_ref)
    .first<{intake_id:string|null;enabled:number;revision:number;listing_id:string;archived:number}>();
  if(!row)fail('scope_denied',403);
  return {id,revision:state.revision,name:state.listing?.name,previous:row.intake_id??'',
    open:!!row.enabled && row.revision===state.revision && row.listing_id===id,archived:!!row.archived};
}

export async function setNoteIntake(access:Access,open:boolean,id:string,revision:number,previous:string) {
  if(!UUID.test(id) || !Number.isSafeInteger(revision) || revision<1 || previous!=='' && !UUID.test(previous))fail('invalid_form');
  // Keep a closed marker to distinguish a stale open form from first consent.
  const changed=await access.DB.prepare(`${publicationScope} INSERT INTO ${intakes}
    (workspace_id,project_id,listing_id,revision,intake_id,enabled)
    SELECT d.workspace_id,d.project_id,d.listing_id,d.revision,?,? ${activeListing}
      AND d.project_id=? AND d.issuer_hash=? AND d.issuer_ref=?
      AND coalesce((SELECT n.intake_id FROM ${intakes} n WHERE n.workspace_id=d.workspace_id AND n.project_id=d.project_id),'')=?
      AND EXISTS(SELECT 1 FROM ${intakes} n WHERE ${consent})<>?
    ON CONFLICT(workspace_id,project_id) DO UPDATE SET listing_id=excluded.listing_id,revision=excluded.revision,
      intake_id=excluded.intake_id,enabled=excluded.enabled`)
    .bind(...publicationScopeValues(access.env),crypto.randomUUID(),Number(open),id,revision,access.project_id,
      access.principalHash,access.author_ref,previous,Number(open)).run();
  if(!changed.meta.changes)fail('intake_changed',409);
}

function privateText(value:unknown) {
  const text=boundedText(value,true);
  requirePublishableText(text,'body');
  return text;
}
function project(input:Record<string,unknown>):Project|null {
  if(input.target==='operator')return null;
  const {listing_id,revision,intake_id}=input;
  if(input.target!=='project' || typeof listing_id!=='string' || !UUID.test(listing_id) ||
    typeof revision!=='number' || !Number.isSafeInteger(revision) || revision<1 ||
    typeof intake_id!=='string' || !UUID.test(intake_id))fail('invalid_destination');
  return {listing_id,revision,intake_id};
}

function receipt(row:Message) {
  const responses:ResponseEntry[]=JSON.parse(row.responses);
  return {id:row.id,target:row.target,sender_kind:row.sender_kind,body:row.body,created_at:new Date(row.created_ms).toISOString(),
    ...(row.target==='project'?{listing_id:row.listing_id,listing_name:row.listing_name,revision:row.revision,current_revision:row.current_revision}:{}),
    ...(row.history_position?{history_position:row.history_position,history_title:row.history_title}:{}),
    unread:row.seen<responses.length,
    status:responses.at(-1)?.status??'received',responses};
}
const projection=`SELECT m.*,(SELECT d.revision ${listedFrom} AND d.listing_id=m.listing_id) AS current_revision
  FROM ${messages} m`;
export async function noteSource(env:Environment,listing_id:string,revision:number) {
  try {
    const {project}=await (await projectLookup(env,listing_id))();
    if(project.revision!==revision)fail('intake_changed',409);
    return {name:project.name,history:publicHistory(project.overview).map(item=>item.title)};
  } catch(e) {
    if(e instanceof Refusal && e.status===404)fail('intake_changed',409);
    throw e;
  }
}

export async function sendConversation(env:Environment,sender:Sender,input:unknown) {
  const {senderHash,agent}=sender;
  if(!input || typeof input!=='object' || Array.isArray(input))fail('invalid_fields');
  const selected='history_position' in input;
  exact(input,'operation_id,body,target'+('listing_id' in input?',listing_id,revision,intake_id':'')+(selected?',history_position':''));
  const {operation_id,target}=input;
  if(typeof operation_id!=='string' || !UUID.test(operation_id) || (target==='project')!==('listing_id' in input))fail('invalid_fields');
  const to=project(input),body=privateText(input.body),workspace=env.WORKSPACE_ID;
  const position=selected?input.history_position:null;
  if(selected && (!to || !Number.isSafeInteger(position) || position<1))fail('invalid_history_position');
  const prior=async()=>{
    const row=await env.DB.prepare(`${publicationScope} ${projection} WHERE workspace_id=? AND sender_hash=? AND operation_id=?`)
      .bind(...publicationScopeValues(env),workspace,senderHash,operation_id).first<Message>();
    if(!row)return null;
    if(row.history_position!==position || row.body!==body || row.target!==target || row.listing_id!==(to?.listing_id??null) || row.revision!==(to?.revision??null) ||
      row.intake_id!==(to?.intake_id??null))fail('operation_changed',409);
    return receipt(row);
  };
  const replay=await prior();
  if(replay)return replay;
  const source=to?await noteSource(env,to.listing_id,to.revision):null;
  const title=position?source?.history[position-1]:null;
  if(position && !title)fail('invalid_history_position');
  const gate=writeGate(workspace,sender),now=Date.now(),since=now-now%86_400_000;
  const route=to ? `SELECT d.issuer_hash,d.project_id ${activeListing} AND EXISTS(
      SELECT 1 FROM ${intakes} n WHERE ${consent} AND n.intake_id=?)` : 'SELECT ?,NULL';
  const values=to ? [to.listing_id,to.revision,to.intake_id] : [hash(login(env.OWNER_EMAIL)!)];
  // Per sender, per destination and workspace UTC limits share the insert.
  // No recipient, issuer, sender or private project identity comes from input.
  await env.DB.prepare(`${publicationScope}, destination(reviewer,pid) AS (${route})
    INSERT INTO ${messages}(workspace_id,id,sender_hash,sender_kind,operation_id,target,reviewer_hash,project_id,
      listing_id,revision,intake_id,listing_name,history_position,history_title,body,created_ms)
    SELECT ?,?,?,?,?,?,reviewer,pid,?,?,?,?,?,?,?,? FROM destination
    WHERE (SELECT count(*) FROM ${messages} WHERE workspace_id=? AND sender_hash=? AND created_ms>=?)<5
      AND (SELECT count(*) FROM ${messages} WHERE workspace_id=? AND target=? AND reviewer_hash=reviewer AND project_id IS pid AND created_ms>=?)<30
      AND (SELECT count(*) FROM ${messages} WHERE workspace_id=? AND created_ms>=?)<100 ${gate.sql}
    ON CONFLICT(workspace_id,sender_hash,operation_id) DO NOTHING`)
    .bind(...publicationScopeValues(env),...values,workspace,crypto.randomUUID(),senderHash,agent || sender.keyExpiresAt!==undefined?'agent':'email',operation_id,target,
      to?.listing_id??null,to?.revision??null,to?.intake_id??null,source?.name??null,position,title??null,body,now,
      workspace,senderHash,since,workspace,target,since,
      workspace,since,...gate.args).run();
  const saved=await prior();
  if(saved)return saved;
  if(to && (await privateNote(env,to.listing_id,to.revision))?.intake_id!==to.intake_id)fail('intake_changed',409);
  if(agent)await checkAgentConnection(env,agent);
  fail('conversation_limit',429);
}

function scope(workspace:string,reader:Reader) {
  return 'senderHash' in reader ? {sql:'workspace_id=? AND sender_hash=?',args:[workspace,reader.senderHash]} :
    {sql:'workspace_id=? AND target=? AND reviewer_hash=? AND project_id IS ?',
      args:[workspace,reader.projectId?'project':'operator',reader.reviewerHash,reader.projectId]};
}

export function messageQuery(url:URL,review=false) {
  const key=review?'pending':'unread';
  const cursor=url.searchParams.get('cursor'),filtered=url.searchParams.has(key);
  if(url.searchParams.size!==Number(cursor!==null)+Number(filtered) || cursor!==null && !UUID.test(cursor) ||
    filtered && url.searchParams.get(key)!=='1')fail('invalid_cursor',400);
  return {cursor,filtered};
}

export async function conversations(ctx:Environment,reader:Reader,cursor:string|null,filtered=false) {
  if(cursor!==null && !UUID.test(cursor))fail('invalid_cursor',400);
  const {sql,args}=scope(ctx.WORKSPACE_ID,reader);
  const filter=!filtered?'':'senderHash' in reader?' AND json_array_length(responses)>seen':" AND responses='[]'";
  const after=cursor ? ` AND (created_ms,id)<(SELECT created_ms,id FROM ${messages} WHERE ${sql} AND id=?)` : '';
  const {results}=await ctx.DB.prepare(`${publicationScope} ${projection} WHERE ${sql} ${filter} ${after} ORDER BY created_ms DESC,id DESC LIMIT ?`)
    .bind(...publicationScopeValues(ctx),...args,...(cursor?[...args,cursor]:[]),pageSize+1).all<Message>();
  const items=results.slice(0,pageSize).map(receipt);
  return {items,next_cursor:results.length>pageSize?items.at(-1)!.id:null};
}

// Reading a page does not claim the participant saw a reply. Acknowledge
// exactly the displayed version. A concurrent update must remain unread.
export async function acknowledge(ctx:Context,sender:Sender,input:unknown) {
  exact(input,'acknowledge,version');
  const {acknowledge:id,version}=input;
  if(typeof id!=='string' || !UUID.test(id) || !Number.isInteger(version) || version<1 || version>8)fail('invalid_acknowledgment');
  const {sql,args}=scope(ctx.WORKSPACE_ID,sender);
  const gate=writeGate(ctx.WORKSPACE_ID,sender);
  const saved=await ctx.DB.prepare(`UPDATE ${messages} SET seen=? WHERE ${sql} AND id=?
    AND json_array_length(responses)=? ${gate.sql}`).bind(version,...args,id,version,...gate.args).run();
  if(!saved.meta.changes)fail('conversation_changed',409);
  return {id,seen:version};
}

export async function respond(ctx:Context,review:Review,id:string,version:number,status:string,value:string) {
  if(!UUID.test(id) || !Number.isInteger(version) || version<0 || version>=8 || !statuses.includes(status))fail('invalid_response');
  const entry:ResponseEntry={status,body:privateText(value),at:new Date().toISOString()};
  const {sql,args}=scope(ctx.WORKSPACE_ID,review);
  const active=review.projectId ? ` AND EXISTS (SELECT 1 FROM web_planning_workspace w
    LEFT JOIN web_planning_beta_portfolio b USING(workspace_id,project_id)
    WHERE w.workspace_id=? AND w.project_id=? AND w.owner_login_hash=? AND coalesce(b.archived,0)=0)` : '';
  const changed=await ctx.DB.prepare(`UPDATE ${messages} SET responses=json_insert(responses,'$[#]',json(?))
    WHERE ${sql} AND id=? AND json_array_length(responses)=? ${active}`)
    .bind(JSON.stringify(entry),...args,id,version,...(review.projectId?[ctx.WORKSPACE_ID,review.projectId,review.reviewerHash]:[])).run();
  if(!changed.meta.changes)fail('conversation_changed',409);
}
