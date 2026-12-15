import type { ContributionSource } from './contribution-contract';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { binding, boundedText, canonical, exact, fail, hash, headBinding, reference, sameBinding, UUID, workRef, type Binding, type Revision, type WorkRef } from './contract';
import { login, type Access } from './access';
import { betaEnabled, betaProjectBindings, betaSchemaReady } from './beta-enrollment';
import { exchangeView, fileReturnStatus, type ExchangeFile } from './exchange';
import { writeExchange, type ExchangeResolution } from './exchange-write';
import { downloadFile, headsCurrent, readEnvelopes, readWork } from './store';
import { exactReturn, returnUse } from './return-use';
import type { Contributor } from './participation-contract';

interface Disclosure { request:WorkRef; expected:Binding; brief:string; next_action:string; files:{index:number; original:ExchangeFile}[] }
interface Grant { workspace_id:string; project_id:string; grant_id:string; work_id:string; recipient_login:string; recipient_hash:string;
  disclosure:string; disclosure_fingerprint:string; expires:number; revoked_at:string|null }
const where='workspace_id=? AND project_id=? AND grant_id=?';
const scope=(s:Access)=>[s.workspace_id,s.project_id];
// A signature alone would expose the private destination in a base64 cursor.
function cursorKey(s:Access){return createHash('sha256').update('participant-feedback-cursor\0'+s.env.REQUEST_SECRET).digest();}
function encodeCursor(s:Access,value:unknown){
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',cursorKey(s),nonce);
  return Buffer.concat([nonce,cipher.update(canonical(value),'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64url');
}
function decodeCursor(s:Access,value:string){
  try{
    if(value.length>1200||!/^[A-Za-z0-9_-]+$/.test(value))throw Error();
    const bytes=Buffer.from(value,'base64url'),cipher=createDecipheriv('aes-256-gcm',cursorKey(s),bytes.subarray(0,12));
    cipher.setAuthTag(bytes.subarray(-16));
    return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString('utf8'));
  }catch{fail('invalid_feedback_cursor');}
}
export async function participationAvailable(s:Access) {
  if(s.env.PARTICIPATION_MODE!=='verified-recipient-v1')fail('participation_disabled',403);
  if(!await s.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_participation'").first())fail('participation_migration_required',503);
}
export function participationDisclosure(g:Pick<Grant,'work_id'|'disclosure'|'disclosure_fingerprint'>):Disclosure {
  const d=JSON.parse(g.disclosure);exact(d,'request,expected,brief,next_action,files');
  if(hash(canonical(d))!==g.disclosure_fingerprint || d.request.work_id!==g.work_id)fail('participation_integrity',503);
  workRef(d.request);binding(d.expected);boundedText(d.brief,true);boundedText(d.next_action);
  if(!Array.isArray(d.files)||!d.files.length||d.files.length>8||new Set(d.files.map((f:any)=>f.index)).size!==d.files.length)fail('participation_integrity',503);
  return d as Disclosure;
}
export const betaSecondTable="SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_beta_second_project'";
// Raw assignment can withhold an unusable invitation during partial restore.
// Only the live owner binding authorizes the public route.
export const assignedBetaPair=`SELECT 1 FROM web_planning_beta_second_project slot
  WHERE slot.workspace_id=p.workspace_id AND slot.principal_hash=p.issuer_hash AND slot.project_id IS NOT NULL
    AND p.project_id IN (slot.primary_project_id,slot.project_id)`;
async function invitationOrigin(s:Access):Promise<string|null> {
  if(!betaEnabled(s.env))return s.betaAuthor?null:s.env.APP_ORIGIN;
  const ready=await betaSchemaReady(s.DB);
  const bindings=await betaProjectBindings(s.DB);
  const hasSecond=bindings==='web_planning_beta_project_bindings' || !!await s.DB.prepare(betaSecondTable).first();
  const hasPrimary=ready || !!await s.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_beta_author'").first();
  if(!hasPrimary && !hasSecond)return s.betaAuthor?null:s.env.APP_ORIGIN;
  const member=hasPrimary?`EXISTS(SELECT 1 FROM ${bindings} b JOIN web_planning_workspace w
    ON w.workspace_id=b.workspace_id AND w.project_id=b.project_id AND w.owner_login_hash=b.principal_hash
    WHERE w.singleton<>1 AND b.workspace_id=p.workspace_id AND b.principal_hash=p.issuer_hash AND b.project_id=p.project_id)`:'0';
  const project=await s.DB.prepare(`SELECT ${member} AS bound,${hasSecond?`EXISTS(${assignedBetaPair})`:'0'} AS paired
    FROM (SELECT ? AS workspace_id,? AS issuer_hash,? AS project_id) p`).bind(s.workspace_id,s.principalHash,s.project_id)
    .first<{bound:number;paired:number}>();
  if(!project || project.paired && (!project.bound || bindings==='web_planning_beta_author'))return null;
  if(!project.bound)return s.betaAuthor?null:s.env.APP_ORIGIN;
  if(!ready)return null;
  const origin=s.env.PUBLIC_RECIPIENT_ORIGIN;
  if(!origin || (s.betaAuthor && origin!==s.env.APP_ORIGIN))return null;
  try {const url=new URL(origin);return url.protocol==='https:' && url.origin===origin?origin:null;}
  catch {return null;}
}
function ownerView(origin:string|null,g:Grant) {
  return {id:g.grant_id,recipient:g.recipient_login,disclosure:participationDisclosure(g),expires:g.expires,revoked_at:g.revoked_at,
    link:origin?origin+'/participate/'+g.grant_id:null};
}
export async function listGrants(s:Access,id:string,cursor='') {
  await participationAvailable(s);
  if(cursor&&!UUID.test(cursor))fail('invalid_cursor');
  const {results}=await s.DB.prepare('SELECT * FROM web_planning_participation WHERE workspace_id=? AND project_id=? AND work_id=? AND grant_id>? ORDER BY grant_id LIMIT 11').bind(...scope(s),id,cursor).all<Grant>();
  const origin=await invitationOrigin(s);
  return {grants:results.slice(0,10).map(g=>ownerView(origin,g)),next:results.length>10?results[9].grant_id:null};
}
export async function prepareGrantDisclosure(s:Access,ref:WorkRef,expected:Binding,input:Record<string,any>) {
  const chain=await readWork(s,ref.work_id),r=chain[ref.revision-1];
  if(!r||r.exchange?.kind!=='request'||canonical(reference(r))!==canonical(ref))fail('exchange_request_unavailable',409);
  if(!Array.isArray(input.indices)||!input.indices.length||input.indices.length>8||new Set(input.indices).size!==input.indices.length)fail('invalid_disclosure');
  const files=input.indices.map(index=>{
    if(!Number.isSafeInteger(index)||index<0||!r.exchange!.artifacts[index])fail('invalid_disclosure');
    return {index,original:r.exchange!.artifacts[index]};
  });
  const disclosure:Disclosure={request:ref,expected,brief:boundedText(input.brief,true),next_action:boundedText(input.next_action),files};
  const encoded=canonical(disclosure);
  return {chain,revision:r,disclosure,encoded,fingerprint:hash(encoded)};
}
export async function verifyGrantSelection(s:Access,prepared:Awaited<ReturnType<typeof prepareGrantDisclosure>>) {
  const {chain,revision,disclosure}=prepared;
  if(!sameBinding(headBinding(chain.at(-1)),disclosure.expected))fail('refresh_required',409);
  if(chain.some(v=>v.exchange?.basis?.fingerprint===disclosure.request.fingerprint))fail('exchange_already_answered',409);
  for(const f of disclosure.files)await downloadFile(s,revision,f.index,true);
}
export async function createGrant(s:Access,id:string,input:Record<string,unknown>) {
  await participationAvailable(s);
  exact(input,'workspace_id,project_id,grant_id,request,expected,recipient,brief,next_action,indices,expires');
  const ref=workRef(input.request),expected=binding(input.expected),recipient=login(input.recipient);
  if(!UUID.test(String(input.grant_id))||ref.work_id!==id||!recipient||(s.betaAuthor && recipient.length>254)||hash(recipient)===s.ownerHash)fail('invalid_participant');
  const origin=await invitationOrigin(s);
  if(!origin)fail('public_recipient_origin_unavailable',503);
  if(!Number.isSafeInteger(input.expires)||Number(input.expires)<=Date.now()||Number(input.expires)>Date.now()+90*86400000)fail('invalid_participation_expiry');
  const prepared=await prepareGrantDisclosure(s,ref,expected,input);
  const {encoded,fingerprint}=prepared,recipientHash=hash(recipient);
  const prior=await s.DB.prepare(`SELECT * FROM web_planning_participation WHERE ${where}`).bind(...scope(s),String(input.grant_id)).first<Grant>();
  if(prior){
    if(prior.disclosure!==encoded||prior.recipient_hash!==recipientHash||prior.expires!==input.expires)fail('altered_replay',409);
    return ownerView(origin,prior);
  }
  await verifyGrantSelection(s,prepared);
  // Freeze precisely this observed work head. Creation never retargets a request.
  await s.DB.prepare(`INSERT INTO web_planning_participation
    (workspace_id,project_id,grant_id,work_id,recipient_login,recipient_hash,disclosure,disclosure_fingerprint,expires)
    SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM web_planning_erased WHERE workspace_id=? AND project_id=? AND work_id=?)
      AND (SELECT MAX(revision) FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=?)=?
      AND EXISTS(SELECT 1 FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=? AND revision=? AND fingerprint=?)
    ON CONFLICT DO NOTHING`).bind(...scope(s),String(input.grant_id),id,recipient,recipientHash,encoded,fingerprint,Number(input.expires),
      ...scope(s),id,...scope(s),id,expected.revision,...scope(s),id,expected.revision,expected.fingerprint).run();
  const saved=await s.DB.prepare(`SELECT * FROM web_planning_participation WHERE ${where}`).bind(...scope(s),String(input.grant_id)).first<Grant>();
  if(!saved)fail('refresh_required',409);
  if(saved.disclosure!==encoded||saved.recipient_hash!==recipientHash||saved.expires!==input.expires)fail('altered_replay',409);
  return ownerView(origin,saved);
}
export async function revokeGrant(s:Access,id:string,input:Record<string,unknown>) {
  await participationAvailable(s);exact(input,'workspace_id,project_id,grant_id');
  if(!UUID.test(String(input.grant_id)))fail('invalid_participation');
  await s.DB.prepare(`UPDATE web_planning_participation SET revoked_at=COALESCE(revoked_at,?) WHERE ${where} AND work_id=?`)
    .bind(new Date().toISOString(),...scope(s),String(input.grant_id),id).run();
  const g=await s.DB.prepare(`SELECT * FROM web_planning_participation WHERE ${where} AND work_id=?`).bind(...scope(s),String(input.grant_id),id).first<Grant>();
  if(!g)fail('participation_unavailable',403);return ownerView(await invitationOrigin(s),g);
}
export async function knownRecipient(s:Access,id:string) {
  await participationAvailable(s);
  const g=await s.DB.prepare(`SELECT * FROM web_planning_participation WHERE ${where} AND recipient_hash=?`)
    .bind(...scope(s),id,s.recipientHash??'').first<Grant>();
  if(!g)fail('participation_unavailable',403);
  return g;
}
export async function activeGrant(s:Access,id:string) {
  const g=await knownRecipient(s,id);
  if(g.revoked_at!==null||g.expires<=Date.now())fail('participation_unavailable',403);
  return {g,d:participationDisclosure(g)};
}
export async function participantContext(s:Access,id:string,readHistory=readWork) {
  const {g,d}=await activeGrant(s,id),chain=await readHistory(s,g.work_id),r=chain[d.request.revision-1];
  if(!r||r.exchange?.kind!=='request'||canonical(reference(r))!==canonical(d.request)||
    d.files.some(f=>canonical(r.exchange!.artifacts[f.index])!==canonical(f.original)))fail('exchange_request_unavailable',409);
  const answer=chain.find(v=>v.exchange?.basis?.fingerprint===d.request.fingerprint);
  const ownAnswer=answer?.exchange?.contributor?.grant_id===id&&answer.exchange.contributor.principal_ref===g.recipient_hash?answer:undefined;
  return {g,d,chain,r,answer:ownAnswer,canSubmit:!answer&&sameBinding(headBinding(chain.at(-1)),d.expected)};
}
export type ParticipantContext=Awaited<ReturnType<typeof participantContext>>;
export async function readParticipantReturnStatus(access:Access, grantId:string, requestKey:string) {
  const context=await participantContext(access,grantId,readEnvelopes);
  const status=fileReturnStatus(context.g.work_id,requestKey,context.answer?[context.answer]:[]);
  await activeGrant(access,grantId);
  return status;
}
function participantItem(s:Access,c:ParticipantContext,r:Revision) {
  const v=exchangeView(r),original=r===c.r;
  return {...v,message:original?c.d.brief:v.message,next_action:original?c.d.next_action:v.next_action,
    // Never disclose an owner's request key, predecessor or undisclosed originals.
    request_key:original?null:v.request_key,expected:original?null:c.d.expected,
    files:(original?c.d.files.map(f=>({index:f.index,file:v.files[f.index]})):v.files.map((file,index)=>({index,file})))
      .map(({index,file})=>({...file,download:'/api/participation/'+c.g.grant_id+'/files/'+r.revision+'/'+r.fingerprint.slice(7)+'/'+index}))};
}
export function participantView(s:Access,c:ParticipantContext) {
  return {independent_projects:!s.publicParticipant && s.env.PROJECT_ENTRY_MODE==='admitted-private-v1',workspace_id:s.workspace_id,project_id:s.project_id,work_id:c.g.work_id,task:c.d.brief,head:c.d.expected,
    expires:c.g.expires,can_submit:c.canSubmit,attribution:(s.local?'A simulated local email principal controls this fixture grant.':'The verified ingress email controls this grant.')+' Human, agent and model authorship are not independently verified.',
    items:[participantItem(s,c,c.r),...(c.answer?[participantItem(s,c,c.answer)]:[])]};
}
export function participantFile(c:ParticipantContext,revision:number,fingerprint:string,index:number) {
  const r=c.chain[revision-1];
  if(!r||r.fingerprint!==fingerprint||!(r===c.r&&c.d.files.some(f=>f.index===index) || r===c.answer))fail('scope_denied',403);
  return r;
}
export async function participantWrite(s:Access,c:ParticipantContext,input:Record<string,unknown>,resolve:ExchangeResolution,project?:ContributionSource,credentialExpiry=c.g.expires) {
  if(input.kind!=='return'||canonical(input.basis)!==canonical(c.d.request)||canonical(input.expected)!==canonical(c.d.expected))fail('scope_denied',403);
  const attribution:Contributor={...(project?{project}:{}),grant_id:c.g.grant_id,principal_ref:c.g.recipient_hash,authentication:s.local?'local_fixture_email':'verified_ingress_email'};
  s.participantGrant={id:c.g.grant_id,recipient_hash:c.g.recipient_hash,disclosure_fingerprint:c.g.disclosure_fingerprint,
    credentialExpiry};
  let result=await writeExchange(s,c.g.work_id,input,resolve,attribution);
  const refreshed=await participantContext(s,c.g.grant_id);
  // The original writer may have completed between the lookup and the grant recheck.
  if(result.outcome!=='saved' && refreshed.answer?.request_key===input.request_key)
    result=await writeExchange(s,c.g.work_id,input,true,attribution);
  const receipt={head:c.d.expected,receipt_scope:result.receipt_scope};
  if(result.outcome==='saved')
    return {...receipt,outcome:result.outcome,retry_allowed:false,
      ...(refreshed.answer?{item:participantItem(s,refreshed,refreshed.answer)}:{})};
  if(result.outcome==='rejected' && refreshed.canSubmit)
    return {...receipt,outcome:result.outcome,reason:result.reason,
      retry_allowed:false,body_digest:hash(JSON.stringify(input))};
  return {...receipt,outcome:'unknown' as const,replay_protection:result.replay_protection,
    retry_allowed:result.retry_allowed && refreshed.canSubmit};
}
export async function participantFeedbackView(s:Access,c:ParticipantContext,cursor:string|null) {
  if(!c.answer)return {feedback:[],next:null};
  // The query groups feedback by private work, then by committed revision.
  // Carry only bounded per-file order state in the encrypted cursor. The
  // participant gets no work identifier, revision number or grouping token.
  const unseen=0,current=1,earlier=2,mixed=3;
  let order:number[]=Array(8).fill(unseen);
  let work='',revision=0;
  if(cursor){
    const value=decodeCursor(s,cursor);
    if(value?.order===undefined){
      exact(value,'kind,grant,work,revision');
      order.fill(mixed); // A legacy cursor cannot establish earlier page order.
    }else{
      exact(value,'kind,grant,work,revision,order');
      if(!Array.isArray(value.order)||value.order.length!==8||value.order.some(v=>![unseen,current,earlier,mixed].includes(v)))fail('invalid_feedback_cursor');
      order=value.order;
    }
    if(value.kind!=='participant_feedback'||value.grant!==c.g.grant_id||!UUID.test(value.work)||!Number.isSafeInteger(value.revision))fail('invalid_feedback_cursor');
    work=value.work;revision=value.revision;}
  const ref=reference(c.answer);
  const {results}=await s.DB.prepare(`SELECT envelope,work_id,revision,fingerprint FROM web_planning_revision
    WHERE workspace_id=? AND project_id=? AND (envelope ->> '$.return_use.returned.fingerprint')=?
    AND json_type(envelope,'$.return_use.participant_feedback') IS NOT NULL
    AND (work_id,revision)>(?,?) ORDER BY work_id,revision LIMIT 11`)
    .bind(...scope(s),ref.fingerprint,work,revision).all<{envelope:string;work_id:string;revision:number;fingerprint:string}>();
  const rows=results.slice(0,10),feedback=rows.map(row=>{
    const r:Revision=JSON.parse(row.envelope),{fingerprint,...material}=r;
    if(r.workspace_id!==s.workspace_id||r.project_id!==s.project_id||r.author_ref!==s.author_ref||r.work_id!==row.work_id||r.revision!==row.revision||
      fingerprint!==row.fingerprint||hash(canonical(material))!==fingerprint)fail('history_integrity',409);
    const use=returnUse(r.return_use,r,r.work_id),o=exactReturn(c.chain,ref,use.index);
    if(canonical(use.contributor)!==canonical(c.answer!.exchange!.contributor)||canonical(use.returned)!==canonical(ref)||canonical(use.request)!==canonical(c.d.request)||canonical(use.original)!==canonical(o.original)||
      canonical(use.request_basis)!==canonical(reference(o.basis))||c.chain[use.source_head.revision-1]?.fingerprint!==use.source_head.fingerprint)fail('invalid_return_origin',409);
    if(work!==row.work_id){
      order=order.map(v=>v===current?earlier:v);
      work=row.work_id;
    }
    if(order[use.index]===earlier)order[use.index]=mixed;
    else if(order[use.index]===unseen)order[use.index]=current;
    return {id:hash(c.g.grant_id+fingerprint),file_index:use.index,recorded_at:r.recorded_at,disposition:use.decision,
      explanation:use.participant_feedback!.explanation,next_action:use.participant_feedback!.next_action};
  });
  if(!await headsCurrent(s,reference(c.chain.at(-1)!),reference(c.chain.at(-1)!)))fail('refresh_required',409);
  const last=rows.at(-1);
  if(results.length>10&&last)return {feedback,next:encodeCursor(s,{kind:'participant_feedback',grant:c.g.grant_id,work:last.work_id,revision:last.revision,order})};
  const revision_ordered_files=order.flatMap((state,index)=>state===current||state===earlier?[index]:[]);
  return {feedback,next:null,revision_ordered_files};
}
