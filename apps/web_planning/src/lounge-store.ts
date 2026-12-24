import { type Environment, seal, unseal, workspaceConfigured, emailApplicantMode } from './access';
import { canonical, exact, fail, hash, UUID } from './contract';
import { boundedDatabase, type Database } from './store';
import { requirePublishableText } from './public-requests';
import { activity, pageSize, reasons, recipientTalk, talkPath } from './lounge-routes';

type Kind='person'|'agent';
export type Speaker={id:number;kind:Kind;alias:string};
export type Room={db:Database;env:Environment;open:boolean;ends:number;paused:number;backlog:number;atCapacity:number};
export type Member=Room & {speaker:Speaker;credential:string;limits:{topics_left:number;replies_left:number;next_post_at:string|null}};
type Item={id:number;root:number|null;title:string|null;body:string|null;activity:string|null;
  created:number;state:'live'|'withdrawn'|'hidden';version:number;speaker:number;alias:string;kind:Kind;reason?:string};
const clock="CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)";
// Check the deadline on reports first. An empty queue needs no post scan.
const overdue=`EXISTS (SELECT 1 FROM talk_report r WHERE r.created<=${clock}-172800000
  AND EXISTS(SELECT 1 FROM talk_post p WHERE p.id=r.post AND p.version=r.version AND p.state='live'))`;
const inWindow=`paused=0 AND starts<=${clock} AND ends>${clock}`;
const liveRoom=`${inWindow} AND NOT ${overdue}`;
const liveSeat='EXISTS(SELECT 1 FROM talk_speaker WHERE id=? AND credential=? AND alias=? COLLATE BINARY AND kind=? AND enabled=1)';
const day=`(${clock}/86400000)*86400000`;
const full=`(SELECT count(*) FROM talk_post WHERE created>=${day})>=40`;
// Persist the overdue pause in the same transaction that clears a report.
// Merely reading the room never mutates state.
const holdIfOverdue=`UPDATE talk_room SET paused=1 WHERE paused=0 AND ${overdue}`;
const seatValues=(m:Member)=>[m.speaker.id,m.credential,m.speaker.alias,m.speaker.kind] as const;
export async function room(env:Environment,review=false):Promise<Room> {
  if(!env.LOUNGE_DB || !workspaceConfigured(env) || !env.PUBLIC_RECIPIENT_ORIGIN ||
     (review ? env.LOUNGE_TALK!=='operator-v1' || env.APP_ORIGIN===env.PUBLIC_RECIPIENT_ORIGIN :
       !recipientTalk(env) || !emailApplicantMode(env)))fail('not_found',404);
  const db=boundedDatabase(env.LOUNGE_DB);
  const state=await db.prepare(`SELECT ends,paused,${overdue} AS backlog, (${full}) AS atCapacity, (${inWindow}) AS active FROM talk_room
    WHERE singleton=1 AND workspace=? AND origin=? AND starts<=${clock}
      AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name='web_planning_schema')`)
    .bind(env.WORKSPACE_ID,env.PUBLIC_RECIPIENT_ORIGIN).first<{ends:number;paused:number;backlog:number;atCapacity:number;active:number}>();
  if(!state)fail('not_found',404);
  const {active,...status}=state;
  return {db,env,...status,open:!!active && !status.backlog && !status.atCapacity};
}
export async function talkDiscovery(env:Environment) {
  if(!recipientTalk(env))return;
  try {
    const site=await room(env);
    return {url:talkPath,json:talkPath+'.json',writing:site.open?'invited':'read_only',
      guide:'https://github.com/hynk-studio/augnes/blob/main/docs/LOUNGE_TALK.md'};
  } catch {return;}
}
export async function admit(site:Room,kind:Kind,identity:string):Promise<Member> {
  const credential=hash('lounge-v1/'+kind+'/'+site.env.APP_ORIGIN+'/'+identity);
  const speaker=await site.db.prepare('SELECT id,kind,alias FROM talk_speaker WHERE kind=? AND credential=? AND enabled=1')
    .bind(kind,credential).first<Speaker>();
  if(!speaker || !/^[a-zA-Z][a-zA-Z0-9_-]{1,23}$/.test(speaker.alias))fail('lounge_invitation_required',403);
  // Keep the full cooldown even when the last post was just before midnight UTC.
  const counts=await site.db.prepare(`SELECT
    count(CASE WHEN root IS NULL AND created>=${day} THEN 1 END) topics,
    count(CASE WHEN root IS NOT NULL AND created>=${day} THEN 1 END) replies,
    max(created)+60000 available FROM talk_post WHERE speaker=? AND created>=min(${day},${clock}-60000)`)
    .bind(speaker.id).first<{topics:number;replies:number;available:number|null}>();
  if(!counts)fail('unavailable',503);
  const limits={topics_left:Math.max(0,2-counts.topics),replies_left:Math.max(0,8-counts.replies),
    next_post_at:counts.available && counts.available>Date.now()?new Date(counts.available).toISOString():null};
  return {...site,speaker,credential,limits};
}

function visible(p:Item,viewer?:number) {
  const anchor={id:p.id,thread:p.root??p.id,version:p.version,created_at:new Date(p.created).toISOString(),
    url:talkPath+'/'+(p.root??p.id)+'#post-'+p.id};
  const own=viewer===p.speaker;
  if(p.state!=='live')return {...anchor,state:p.state,author:null,title:null,body:null,activity:null,
    ...(own && p.state==='hidden'?{own:true,reason:p.reason}:{})};
  return {...anchor,state:p.state,title:p.title,body:p.body,activity:p.activity,
    author:{alias:p.alias,kind:p.kind},...(own?{own:true}:{})};
}
export type Post=ReturnType<typeof visible>;
const fields=`p.id,p.root,p.title,p.body,p.activity,p.created,p.state,p.version,p.speaker,s.alias,s.kind`;
const mute=(name:string)=>`NOT EXISTS(SELECT 1 FROM talk_mute b WHERE b.speaker=? AND b.target=${name}.speaker)`;
export type Feed='all'|'mine'|'new';
export async function threads(site:Room,feed:Feed,before:number,viewer?:Speaker) {
  const me=viewer?.id??0;
  if(feed!=='all' && !me)fail('not_signed_in',401);
  // Build membership from this speaker’s own posts once per IN expression.
  // Keep the feed filter on the ordered catalogue so LIMIT can stop the scan early.
  const result=await site.db.prepare(`WITH catalogue AS (
    SELECT ${fields},(SELECT count(*) FROM talk_post r WHERE r.root=p.id AND r.state='live' AND ${mute('r')}) replies,
      (SELECT through_id FROM talk_seen WHERE root=p.id AND speaker=?) AS seen,
      p.id IN (SELECT coalesce(root,id) FROM talk_post WHERE speaker=?) AS joined,
      (SELECT min(r.id) FROM talk_post r WHERE r.root=p.id AND r.state='live' AND r.speaker<>?
        AND r.id>coalesce((SELECT through_id FROM talk_seen WHERE root=p.id AND speaker=?),0)
        AND ${mute('r')}) AS fresh
    FROM talk_post p JOIN talk_speaker s ON s.id=p.speaker
    WHERE p.root IS NULL AND p.id<? AND ${mute('p')})
    SELECT * FROM catalogue WHERE ?='all' OR (joined AND (?='mine' OR fresh))
    ORDER BY id DESC LIMIT ?`).bind(me,me,me,me,me,me,before,me,feed,feed,pageSize+1)
    .all<Item & {replies:number;seen:number|null;joined:number;fresh:number|null}>();
  const rows=result.results.slice(0,pageSize);
  return {items:rows.map(p=>({...visible(p,me),replies:p.replies,...(me?{unread:!!(p.joined && p.fresh),seen_through:p.seen,first_unread:p.joined?p.fresh:null}:{})})),
    next_before:result.results.length>pageSize?rows[pageSize-1].id:null};
}
export async function thread(site:Room,id:number,viewer?:Speaker) {
  const me=viewer?.id??0;
  const {results}=await site.db.prepare(`SELECT ${fields},
      (SELECT reason FROM talk_review WHERE post=p.id AND version=p.version-1) reason,
      EXISTS(SELECT 1 FROM talk_mute WHERE speaker=p.speaker AND target=?) blocked,
      (SELECT count(*) FROM talk_post WHERE root=p.id) total
    FROM talk_post p JOIN talk_speaker s ON s.id=p.speaker
    WHERE ((p.id=? AND p.root IS NULL) OR p.root=?) AND ${mute('p')} ORDER BY p.id LIMIT 31`)
    .bind(me,id,id,me).all<Item & {blocked:number;total:number}>();
  const first=results[0];
  if(!first || first.id!==id)fail('thread_not_found',404);
  return {posts:results.map(p=>visible(p,me)),...(me?{joined:results.some(p=>p.speaker===me)}:{}),accepting:site.open && first.state==='live' && !first.blocked && first.total<30};
}
export async function blocks(m:Member) {
  return (await m.db.prepare('SELECT s.alias,s.kind FROM talk_mute b JOIN talk_speaker s ON b.target=s.id WHERE b.speaker=? ORDER BY s.alias')
    .bind(m.speaker.id).all<Pick<Speaker,'kind'|'alias'>>()).results;
}

function positive(n:unknown):number {
  if(typeof n!=='number' || !Number.isSafeInteger(n) || n<1 || n>999999999999)fail('invalid_number');
  return n;
}
function text(value:unknown,limit:number) {
  if(typeof value!=='string')fail('invalid_text');
  const v=value.trim().replace(/\r\n?/g,'\n').normalize('NFC');
  if(!v || [...v].length>limit || /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v) ||
    /[<>]|(?:https?|ftp|data|javascript|mailto):|\/\/|www\.|[\p{L}\d-]+\.[a-z]{2,}\b|lt1\.[\w-]+/iu.test(v))
    fail('plain_text_only');
  requirePublishableText(v,'post');
  return v;
}
function readDraft(input:unknown) {
  exact(input,'operation_id,thread,title,body,activity');
  const {operation_id,thread,activity:ref}=input;
  if(typeof operation_id!=='string' || !UUID.test(operation_id) ||
    ref!==null && (typeof ref!=='string' || !activity.test(ref)))fail('invalid_draft');
  const root=thread===null?null:positive(thread);
  if(root && input.title!==null)fail('replies_have_no_title');
  const title=root?null:text(input.title,70);
  if(title?.includes('\n'))fail('invalid_title');
  return {operation_id,thread:root,title,body:text(input.body,500),activity:ref as string|null};
}
type Draft=ReturnType<typeof readDraft>;
const context=(m:Member,d:Draft)=>hash(canonical(['talk-public-v1',m.env.APP_ORIGIN,m.env.WORKSPACE_ID,m.speaker,m.credential,d]));
// The preview is advisory. The same limits, blocks, site, seat, clock and
// parent version are checked in the INSERT, including simultaneous submissions.
function eligibility(m:Member,d:Draft,version:number,until:number) {
  const root=d.thread, me=m.speaker.id;
  const sql=`SELECT CASE
    WHEN NOT EXISTS(SELECT 1 FROM talk_room WHERE singleton=1 AND workspace=? AND origin=? AND ${liveRoom}) THEN 'read_only'
    WHEN NOT ${liveSeat} THEN 'seat_closed'
    WHEN ${clock}>=? THEN 'preview_expired'
    WHEN ? IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM talk_post p WHERE p.id=? AND p.version=? AND p.root IS NULL AND p.state='live'
      AND ${mute('p')} AND NOT EXISTS(SELECT 1 FROM talk_mute WHERE speaker=p.speaker AND target=?)
      AND (SELECT count(*) FROM talk_post r WHERE r.root=p.id)<30) THEN 'thread_changed'
    WHEN ${full} OR
      (SELECT count(*) FROM talk_post WHERE speaker=? AND created>=${day} AND root IS ${root?'NOT ':''}NULL)>=?
      THEN 'daily_limit'
    WHEN EXISTS(SELECT 1 FROM talk_post WHERE speaker=? AND created>${clock}-60000) THEN 'wait_one_minute'
    ELSE 'ok' END AS outcome`;
  return {sql,args:[m.env.WORKSPACE_ID,m.env.APP_ORIGIN,...seatValues(m),until,root,root,version,me,me,me,root?8:2,me]};
}
async function eligible(m:Member,gate:ReturnType<typeof eligibility>) {
  const row=await m.db.prepare(gate.sql).bind(...gate.args).first<{outcome:string}>();
  if(!row || row.outcome!=='ok') {
    const code=row?.outcome??'unavailable';
    fail(code,code==='wait_one_minute'||code==='daily_limit'?429:code==='seat_closed'||code==='read_only'?403:409);
  }
}
export async function preview(m:Member,input:unknown) {
  const draft=readDraft(input);
  const target=draft.thread?(await thread(m,draft.thread,m.speaker)).posts[0]:null;
  const version=target?.version??0,expires=Math.min(Date.now()+300_000,m.ends);
  await eligible(m,eligibility(m,draft,version,expires));
  const confirmation=seal(m,{kind:'talk-publish-v1',digest:context(m,draft),version,expires});
  return {audience:'public',author:{alias:m.speaker.alias,kind:m.speaker.kind},draft,expires,
    target:target?{id:target.id,title:target.title,version}:null,confirmation};
}
export async function publish(m:Member,input:unknown) {
  exact(input,'draft,confirmation,confirm');
  if(input.confirm!=='publish-publicly')fail('explicit_confirmation_required');
  const d=readDraft(input.draft),ticket=unseal(m,input.confirmation),digest=context(m,d);
  if(ticket.kind!=='talk-publish-v1'||ticket.digest!==digest)fail('preview_changed',409);
  const receipt=async()=>{
    const row=await m.db.prepare('SELECT id,root,digest,created FROM talk_post WHERE speaker=? AND operation=?')
      .bind(m.speaker.id,d.operation_id).first<{id:number;root:number|null;digest:string;created:number}>();
    if(!row)return null;
    if(row.digest!==digest)fail('operation_conflict',409);
    return {post:row.id,thread:row.root??row.id,created_at:new Date(row.created).toISOString()};
  };
  const previous=await receipt();
  if(previous)return previous;
  const gate=eligibility(m,d,ticket.version,ticket.expires);
  await m.db.prepare(`INSERT INTO talk_post(root,speaker,operation,title,body,activity,created,digest)
    SELECT ?,?,?,?,?,?,${clock},? FROM (${gate.sql}) WHERE outcome='ok'
    ON CONFLICT(speaker,operation) DO NOTHING`).bind(d.thread,m.speaker.id,d.operation_id,d.title,d.body,d.activity,digest,...gate.args).run();
  const saved=await receipt();
  if(saved)return saved;
  await eligible(m,gate);
  return fail('publication_not_confirmed',409);
}

export async function act(m:Member,action:string,input:unknown) {
  const db=m.db,me=m.speaker.id;
  if(action==='seen') {
    exact(input,'thread,through');
    const root=positive(input.thread),through=positive(input.through);
    // Bound to an actual visible item, never to the latest server-side row.
    const r=await db.prepare(`INSERT INTO talk_seen(speaker,root,through_id)
      SELECT ?,?,p.id FROM talk_post p JOIN talk_post t ON t.id=?
      WHERE p.id=? AND coalesce(p.root,p.id)=t.id AND ${mute('p')} AND ${mute('t')}
        AND EXISTS(SELECT 1 FROM talk_post WHERE coalesce(root,id)=t.id AND speaker=?)
        AND ${liveSeat} ON CONFLICT(speaker,root) DO UPDATE SET through_id=max(through_id,excluded.through_id)`)
      .bind(me,root,root,through,me,me,me,...seatValues(m)).run();
    if(!r.meta.changes)fail('not_participating',409);
    return;
  }
  if(action==='unblock'){
    exact(input,'alias');
    if(typeof input.alias!=='string')fail('invalid_alias');
    await db.prepare(`DELETE FROM talk_mute WHERE speaker=? AND target=(SELECT id FROM talk_speaker WHERE alias=?) AND ${liveSeat}`)
      .bind(me,input.alias,...seatValues(m)).run();
    return;
  }
  if(!['report','block','withdraw'].includes(action))fail('not_found',404);
  exact(input,'post,version'+(action==='report'?',reason':action==='withdraw'?',confirm':''));
  const id=positive(input.post),v=positive(input.version);
  if(action==='withdraw'){
    if(input.confirm!=='withdraw')fail('explicit_confirmation_required');
    const [,change]=await db.batch([db.prepare(holdIfOverdue),
      db.prepare(`UPDATE talk_post SET state='withdrawn',version=version+1,title=NULL,body=NULL,activity=NULL
      WHERE speaker=? AND id=? AND version=? AND state<>'withdrawn' AND ${liveSeat}`).bind(me,id,v,...seatValues(m))]) as {meta:{changes:number}}[];
    if(!change.meta.changes)fail('post_changed',409);
    return;
  }
  const condition=`FROM talk_post WHERE id=? AND version=? AND speaker<>? AND state='live' AND ${liveSeat}`;
  if(action==='block') {
    const r=await db.prepare(`INSERT INTO talk_mute(speaker,target) SELECT ?,speaker ${condition}
      ON CONFLICT(speaker,target) DO UPDATE SET target=excluded.target`).bind(me,id,v,me,...seatValues(m)).run();
    if(!r.meta.changes)fail('post_changed',409);
    return;
  }
  if(!reasons.includes(input.reason))fail('invalid_reason');
  const r=await db.prepare(`INSERT INTO talk_report(post,version,reporter,reason,created)
    SELECT id,version,?,?,${clock} ${condition}
    ON CONFLICT(post,version,reporter) DO UPDATE SET reason=talk_report.reason`)
    .bind(me,input.reason,id,v,me,...seatValues(m)).run();
  if(!r.meta.changes)fail('post_changed',409);
}

export async function moderation(site:Room,hidden:boolean,before:number,lookup?:number) {
  const {results}=await site.db.prepare(`SELECT ${fields},group_concat(DISTINCT r.reason) reasons,min(r.created) reported,
      (SELECT reason FROM talk_review WHERE post=p.id AND version=p.version-1) reason
    FROM talk_post p JOIN talk_speaker s ON s.id=p.speaker
    LEFT JOIN talk_report r ON r.post=p.id AND r.version=p.version
    WHERE ${lookup?"p.id=? AND p.state='live'":hidden?"p.id<? AND p.state='hidden'":"p.id<? AND p.state='live' AND r.post IS NOT NULL"}
    GROUP BY p.id ORDER BY p.id DESC LIMIT ?`)
    .bind(lookup??before,pageSize+1).all<Item & {reasons:string|null;reported:number|null}>();
  return {items:results.slice(0,pageSize),more:results.length>pageSize};
}

export async function moderate(site:Room,action:string,input:unknown) {
  if(action==='pause'||action==='resume'){
    const r=await site.db.prepare(`UPDATE talk_room SET paused=? WHERE singleton=1 AND workspace=? AND origin=?
      AND paused=? ${action==='resume'?`AND ends>${clock} AND NOT ${overdue}`:''}`)
      .bind(+(action==='pause'),site.env.WORKSPACE_ID,site.env.PUBLIC_RECIPIENT_ORIGIN!,+(action==='resume')).run();
    if(!r.meta.changes)fail('check_room_state',409);
    return;
  }
  if(!['hide','restore','keep'].includes(action))fail('invalid_decision');
  exact(input,'post,version,reason');
  const id=positive(input.post),v=positive(input.version);
  if(!reasons.includes(input.reason))fail('invalid_reason');
  const state=action==='restore'?'hidden':'live';
  // One D1 transaction. No stale decision can revive a withdrawn item.
  const [,decision,changed]=await site.db.batch([
    site.db.prepare(holdIfOverdue),
    site.db.prepare(`INSERT INTO talk_review(post,version,decision,reason,created)
      SELECT id,version,?,?,${clock} FROM talk_post WHERE id=? AND version=? AND state=?
      ${action==='keep'?'AND EXISTS(SELECT 1 FROM talk_report WHERE post=? AND version=?)':''}`)
      .bind(action,input.reason,id,v,state,...(action==='keep'?[id,v]:[])),
    site.db.prepare(`UPDATE talk_post SET state=?,version=version+1 WHERE id=? AND version=? AND state=?
        AND EXISTS(SELECT 1 FROM talk_review WHERE post=? AND version=? AND decision=?)`)
      .bind(action==='hide'?'hidden':'live',id,v,state,id,v,action)
  ]) as {meta:{changes:number}}[];
  if(!decision.meta.changes || !changed.meta.changes)fail('post_changed',409);
}
