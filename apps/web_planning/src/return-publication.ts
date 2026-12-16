import { betaQuotaRefusal } from './beta-enrollment';
import { login, projectEntryEnabled, type Access } from './access';
import { canonical, exact, fail, FINGERPRINT, hash, headBinding, makeRevision, reference, Refusal, UUID, workRef, type Payload, type Revision, type WorkRef } from './contract';
import { relationsOf } from "./relations";
import { fileMaterials, hasSceneFile } from './file-relations';
import { SCENE_FILE } from './scene-contract';
import { digestBytes, FILE_COUNT, FILE_LIMIT, validFileName, type FileBody, type FileEntry } from './files';
import { audienceBindings, livePublicationAudience, publicationNow } from './publication-gate';
import { choosePublication, parsePublicationPolicy, permitsPublicationEditions, publicationTermsFilename } from './publication-policy';
import { append, downloadFile, readEnvelopes, type Store } from './store';
import { parseStrictIsoTimestampV01 } from '../../../lib/vnext/strict-iso-timestamp';
import { Buffer } from 'node:buffer';

import { returnTermsFilename } from './return-terms';

const policyNames = [publicationTermsFilename,returnTermsFilename];
type Edition = {name:string; digest:string};
interface Material {
  request:WorkRef; source_head:WorkRef; destination:WorkRef; grant_id:string; recipient_hash:string;
  edition:Edition; fallback:Edition|null; terms_digest:string; expires_at:string;
}
interface Publication {
  mandate_id:string; version:number; operation_id:string; operation_fingerprint:string;
  material:string; material_fingerprint:string; destination_work_id:string; grant_id:string;
  issuer_hash:string; recipient_hash:string; starts:number; expires:number; revoked_at:string|null;
  released_revision:number|null; released_fingerprint:string|null;
}
const scope = (s:Store) => [s.workspace_id,s.project_id];
const same = (a:unknown,b:unknown) => canonical(a) === canonical(b);
const clock = (value:unknown) => parseStrictIsoTimestampV01(value) ?? fail('invalid_publication_time');
const receiptName = (id:string) => 'augnes-publication-'+id+'.json';
const where = 'workspace_id=? AND project_id=? AND source_work_id=? AND request_fingerprint=?';

export function hasPublicationPolicy(request:Revision|undefined) {
  return request?.exchange?.kind==='request' && request.exchange.artifacts.some(a=>policyNames.includes(a.file.name));
}
function readRow(s:Store, req:WorkRef) {
  return s.DB.prepare('SELECT * FROM web_planning_return_publication WHERE '+where)
    .bind(...scope(s),req.work_id,req.fingerprint).first<Publication>();
}
function sourceRequest(history:Revision[],ref:WorkRef) {
  const r=history[ref.revision-1];
  if (!r || r.exchange?.kind!=='request' || !same(reference(r),ref)) fail('exchange_request_unavailable',409);
  return r;
}
async function rules(s:Store, request:Revision, digest:string) {
  const candidates=request.exchange!.artifacts.map(({file},index)=>({file,index})).filter(({file})=>policyNames.includes(file.name));
  if(candidates.length!==1) fail('publication_terms_unavailable',409);
  const [{file,index}]=candidates;
  if(file.digest!==digest || file.bytes>4096) fail('publication_terms_unavailable',409);
  const exactFile=await downloadFile(s,request,index,true);
  const policy=parsePublicationPolicy(file.name,exactFile.bytes) ?? fail('publication_terms_unavailable',409);
  return {policy,termsFile:exactFile};
}
function edition(value:unknown):Edition {
  exact(value,'name,digest');
  if(!validFileName(value.name) || policyNames.includes(value.name) || value.name===SCENE_FILE || typeof value.digest!=='string' || !FINGERPRINT.test(value.digest))
    fail('invalid_publication_edition');
  return {name:value.name,digest:value.digest};
}
function currentSource(head:Revision, terms:Material) {
  return same(reference(head),terms.source_head) ||
    (head.revision===terms.source_head.revision+1 && head.predecessor===terms.source_head.fingerprint &&
    head.exchange?.kind==='return' && same(head.exchange.basis,terms.request));
}
function selectedRequest(id:string,input:Record<string,unknown>) {
  const req=workRef(input.request);
  if(req.work_id!==id)fail('exchange_request_unavailable',409);
  return req;
}
function completed(row:Publication) {
  return {status:'published',mandate_id:row.mandate_id,version:row.version,
    destination:{work_id:row.destination_work_id,revision:row.released_revision,fingerprint:row.released_fingerprint},
    receipt:receiptName(row.mandate_id)};
}
async function confirmedOutput(s:Store,row:Publication) {
  const publication=completed(row);
  try {
    const material:Material=JSON.parse(row.material);
    if(hash(canonical(material))!==row.material_fingerprint)fail('publication_integrity',409);
    const history=await readEnvelopes(s,row.destination_work_id), revision=history[row.released_revision!-1];
    if(!revision || revision.fingerprint!==row.released_fingerprint || revision.request_key!==row.mandate_id)
      fail('publication_output_unavailable',409);
    const receiptIndex=revision.files?.findIndex(file=>file.name===publication.receipt)??-1;
    const verified=await downloadFile(s,revision,receiptIndex);
    const text=new TextDecoder('utf-8',{fatal:true}).decode(verified.bytes), record=JSON.parse(text);
    exact(record,'profile,action,mandate_id,mandate_version,terms_digest,request,destination_basis,destination_revision,recipient_ref,source_kind,source_revision,source_fingerprint,source_recorded_at,file,recorded_at');
    const chosen=record.source_kind==='returned'?material.edition:record.source_kind==='original'?material.fallback:null;
    if(canonical(record)!==text || record.profile!=='augnes.file-publication-receipt.v1' ||
       record.action!=='publish_to_shared_work' || record.mandate_id!==row.mandate_id || record.mandate_version!==row.version ||
       record.recorded_at!==revision.recorded_at || record.terms_digest!==material.terms_digest ||
       !same(record.request,material.request) || !same(record.destination_basis,material.destination) ||
       record.destination_basis.work_id!==revision.work_id || record.destination_basis.fingerprint!==revision.predecessor ||
       record.destination_basis.revision+1!==revision.revision || record.destination_revision!==revision.revision ||
       record.recipient_ref!==row.recipient_hash || record.recipient_ref!==material.recipient_hash ||
       !chosen || record.file?.name!==chosen.name ||
       record.file.digest!==chosen.digest) fail('publication_integrity',409);
    const index=revision.files!.findIndex(file=>file.name===chosen.name && file.digest===chosen.digest && file.bytes===record.file.bytes);
    const source={work_id:material.request.work_id,revision:record.source_revision,fingerprint:record.source_fingerprint};
    if(!fileMaterials(revision).some(entry=>entry.kind==='incorporated' && same(entry.from,source) && same(entry.file,revision.files![index])) ||
       (record.source_kind==='original' && !same(source,material.request)))fail('publication_integrity',409);
    await downloadFile(s,revision,index);
    return {...publication,receipt_digest:verified.file.digest,record};
  } catch {
    return {...publication,status:'published_output_unavailable',reason:'recorded_output_could_not_be_verified'};
  }
}
function pending(row:Publication,reason:string) {
  return {status:'pending',reason,mandate_id:row.mandate_id,version:row.version};
}
const deliveryCapacity = new Set(['file_count_exceeded','file_selection_bytes_exceeded','file_history_count_exceeded',
  'file_history_bytes_exceeded','relation_budget_exceeded','history_read_budget_exceeded']);
function body(file:FileEntry, bytes:Uint8Array):FileBody {
  return {digest:file.digest,bytes:file.bytes,data:Buffer.from(bytes).toString('base64')};
}
async function fulfill(s:Store, source:Revision[], row:Publication, verify=true) {
  if(row.released_revision!==null)return verify?confirmedOutput(s,row):completed(row);
  if(row.revoked_at!==null)return {status:'revoked',mandate_id:row.mandate_id,version:row.version};
  const now=Date.now();
  if(now>=row.expires)return {status:'expired',mandate_id:row.mandate_id,version:row.version};
  const material:Material=JSON.parse(row.material);
  if(hash(canonical(material))!==row.material_fingerprint || material.destination.work_id!==row.destination_work_id ||
    material.grant_id!==row.grant_id || material.recipient_hash!==row.recipient_hash)fail('publication_integrity',409);
  const head=source.at(-1);
  if(!head || !currentSource(head,material))return pending(row,'source_changed');
  const req=sourceRequest(source,material.request), {policy,termsFile}=await rules(s,req,material.terms_digest);
  if(!permitsPublicationEditions(policy,material))return pending(row,'edition_not_authorized');
  const ret=source.find(r=>r.exchange?.kind==='return' && r.exchange.basis?.fingerprint===req.fingerprint);
  if([req,head,...(ret?[ret]:[])].some(r=>Date.parse(r.recorded_at)>now))return pending(row,'source_not_yet_observed');
  const selected=choosePublication(policy,material,{now,receivedAt:ret?Date.parse(ret.recorded_at):null,
    returned:ret?.exchange?.artifacts.map(a=>a.file)??[], originals:req.exchange!.artifacts.map(a=>a.file)});
  if(!selected){
    const audience=await s.DB.prepare(`SELECT (SELECT expires FROM web_planning_continuation WHERE grant_id=?) AS expires
      WHERE ${livePublicationAudience}`).bind(row.grant_id,...audienceBindings(s,row.destination_work_id,row.grant_id,row.issuer_hash,row.recipient_hash))
      .first<{expires:number}>();
    if(!audience)return pending(row,'recipient_scope_changed');
    const boundaries=[policy.opens,...(material.fallback?[Math.max(policy.opens,policy.grace_until+1)]:[])];
    const next=Math.min(...boundaries.filter(time=>time>now && time<Math.min(row.expires,audience.expires)));
    return {...pending(row,'no_eligible_edition'),...(Number.isFinite(next)?{next_check_at:new Date(next).toISOString(),retry_after_ms:next-now}:{})};
  }
  const src=selected.kind==='returned'?ret!:req;
  const result=await downloadFile(s,src,selected.index,true);
  const approved=selected.kind==='returned'?material.edition:material.fallback;
  if(!approved || result.file.name!==approved.name || result.file.digest!==approved.digest || result.file.bytes>FILE_LIMIT)
    return pending(row,'output_unavailable');
  const destination=await readEnvelopes(s,row.destination_work_id), target=destination.at(-1);
  if(!target || !same(reference(target),material.destination))return pending(row,'destination_changed');
  if(hasSceneFile(target))return pending(row,'ordinary_file_destination_required');
  const file={...result.file,role:'results' as const}, name=receiptName(row.mandate_id);
  const files=target.files??[];
  if(file.name===name || files.some(existing=>existing.name===file.name||existing.name===name))
    return pending(row,'output_name_in_use');
  const recordedAt=new Date().toISOString();
  const issued={profile:'augnes.file-publication-receipt.v1',action:'publish_to_shared_work',mandate_id:row.mandate_id,
    mandate_version:row.version,terms_digest:material.terms_digest,request:material.request,destination_basis:material.destination,
    destination_revision:target.revision+1,recipient_ref:material.recipient_hash,source_kind:selected.kind,
    source_revision:src.revision,source_fingerprint:src.fingerprint,source_recorded_at:src.recorded_at,
    file:{name:file.name,bytes:file.bytes,digest:file.digest},recorded_at:recordedAt};
  const receiptBytes=Buffer.from(canonical(issued));
  const receipt={name,role:'report' as const,bytes:receiptBytes.length,digest:digestBytes(receiptBytes)};
  const selectedFiles=[...files,file,receipt];
  const payload:Payload={definition:target.definition,sources:target.sources,files:selectedFiles};
  payload.relations={...relationsOf(target),file_materials:[...fileMaterials(target),
    {file,kind:'incorporated',from:reference(src)},{file:receipt,kind:'authored',from:null}]};
  // This is a separate write by the owner-issued mandate. The submitting participant's grant cannot authorize it.
  const publisher:Store={workspace_id:s.workspace_id,project_id:s.project_id,author_ref:s.author_ref,DB:s.DB,
    historyRead:s.historyRead,fileHistoryLimit:s.fileHistoryLimit};
  const selectedBytes=Uint8Array.from(result.bytes).buffer;
  try {
    const next=makeRevision(s,row.destination_work_id,headBinding(target),row.mandate_id,payload,recordedAt);
    await append(publisher,destination,next,reference(head),[body(file,result.bytes),body(receipt,receiptBytes)],[],{
      id:row.mandate_id,version:row.version,material:row.material_fingerprint,issuer:row.issuer_hash,recipient:row.recipient_hash,
      grant:row.grant_id,after:selected.kind==='original'?policy.grace_until:-1,sourceId:req.work_id,
      outputs:[{digest:file.digest,bytes:selectedBytes},{digest:receipt.digest,bytes:Uint8Array.from(receiptBytes).buffer}],
      proof:[{digest:termsFile.file.digest,bytes:Uint8Array.from(termsFile.bytes).buffer},{digest:file.digest,bytes:selectedBytes}]});
  } catch (error) {
    // A capacity refusal leaves an existing mandate intact, including one issued
    // before the two-slot check. Never classify an unknown write as a refusal.
    const code=error instanceof Refusal ? error.code : betaQuotaRefusal(error);
    if(!code || (!deliveryCapacity.has(code) && code!=='beta_storage_limit' && code!=='beta_quota_unavailable'))throw error;
    return {...pending(row,code),revocation:{request:material.request,expected_version:row.version}};
  }
  const observed=await readRow(s,material.request);
  if(observed && observed.released_revision!==null)return verify?confirmedOutput(s,observed):completed(observed);
  return pending(row,'publication_conditions_changed');
}

async function available(s:Store) {
  return !!await s.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_return_publication'").first();
}
export async function publishAfterReturn(s:Store, source:Revision[], returned:Revision) {
  const basis=returned.exchange?.basis;
  if(!basis || !hasPublicationPolicy(source[basis.revision-1]) || !await available(s))return;
  const row=await readRow(s,basis);
  if(row && row.released_revision===null && !row.revoked_at)await fulfill(s,source,row,false);
}

export async function manageReturnPublication(s:Access,id:string,action:string,input:Record<string,unknown>) {
  if(!projectEntryEnabled(s.env)||s.recipientHash||s.successorId||s.projectEntry||s.principalHash!==s.ownerHash)
    fail('scope_denied',403);
  if(!await available(s))fail('publication_migration_required',503);
  const req=selectedRequest(id,input), columns='workspace_id,project_id,request';
  const row=await readRow(s,req);
  if(action==='resume'){
    const pinned='mandate_id' in input || 'version' in input;
    exact(input,columns+(pinned?',mandate_id,version':''));
    if(pinned && (!UUID.test(String(input.mandate_id))||!Number.isSafeInteger(input.version)||Number(input.version)<1))
      fail('invalid_publication_operation');
    const source=await readEnvelopes(s,id);sourceRequest(source,req);
    if(!row)return {status:'not_delegated'};
    if(pinned && (row.mandate_id!==input.mandate_id || row.version!==input.version))return {status:'superseded'};
    return fulfill(s,source,row);
  }
  const edit=action==='delegate';
  exact(input,columns+',expected_version,operation_id'+(edit?',source_head,destination,grant_id,recipient,edition,fallback,terms_digest,expires_at,confirm':''));
  if(!UUID.test(String(input.operation_id))||!Number.isSafeInteger(input.expected_version)||Number(input.expected_version)<0)
    fail('invalid_publication_operation');
  const fingerprint=hash(canonical(input));
  if(row && row.operation_id===input.operation_id){
    if(row.operation_fingerprint!==fingerprint)fail('altered_replay',409);
    if(!edit)return {status:'revoked',mandate_id:row.mandate_id,version:row.version};
    return fulfill(s,await readEnvelopes(s,id),row);
  }
  if((row?.version??0)!==input.expected_version || row?.released_revision!=null)fail('publication_changed',409);
  const operation=String(input.operation_id), version=Number(input.expected_version);
  if(!edit){
    if(!row)fail('publication_unavailable',404);
    await s.DB.prepare(`UPDATE web_planning_return_publication SET revoked_at=COALESCE(revoked_at,?),version=version+1,operation_id=?,operation_fingerprint=?
      WHERE ${where} AND version=? AND released_revision IS NULL`)
      .bind(new Date().toISOString(),operation,fingerprint,...scope(s),id,req.fingerprint,version).run();
  } else {
    if(input.confirm!=='delegate-publish-return-to-shared-work')fail('confirmation_required');
    const recipient=login(input.recipient), expiresAt=clock(input.expires_at);
    if(!recipient||!UUID.test(String(input.grant_id))||typeof input.terms_digest!=='string'||!FINGERPRINT.test(input.terms_digest))
      fail('invalid_publication_grant');
    const material:Material={request:req,source_head:workRef(input.source_head),destination:workRef(input.destination),
      grant_id:String(input.grant_id),recipient_hash:hash(recipient),edition:edition(input.edition),
      fallback:input.fallback===null?null:edition(input.fallback),terms_digest:input.terms_digest,expires_at:new Date(expiresAt).toISOString()};
    if(material.destination.work_id===id||material.source_head.work_id!==id)fail('invalid_publication_destination');
    const source=await readEnvelopes(s,id), request=sourceRequest(source,req), head=source.at(-1)!;
    const {policy}=await rules(s,request,material.terms_digest);
    if(!same(reference(head),material.source_head)||source.some(r=>Date.parse(r.recorded_at)>Date.now()))fail('refresh_required',409);
    if(!permitsPublicationEditions(policy,material) || material.fallback &&
        !request.exchange!.artifacts.some(({file})=>file.name===material.fallback!.name && file.digest===material.fallback!.digest))
      fail('publication_edition_forbidden',409);
    const starts=policy.opens, expires=Math.min(expiresAt,policy.expires), target=material.destination;
    if(expires<=Date.now()||expires<=starts)fail('publication_expired',409);
    // Both the edition and the receipt need a slot in this exact destination.
    // The SQL gate below still checks the reviewed head at issuance.
    const destination=(await readEnvelopes(s,target.work_id)).at(-1);
    if(!destination || !same(reference(destination),target))fail('publication_changed',409);
    if((destination.files?.length??0)+2>FILE_COUNT)fail('publication_requires_two_file_slots');
    const gate=`${livePublicationAudience} AND ${publicationNow}<? AND NOT EXISTS(SELECT 1 FROM web_planning_erased WHERE workspace_id=? AND project_id=? AND work_id IN (?,?))
      AND (SELECT fingerprint FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=? ORDER BY revision DESC LIMIT 1)=?
      AND (SELECT fingerprint FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=? AND revision=? AND revision=(SELECT MAX(revision)
        FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=?))=?`;
    const encoded=canonical(material), values=[version+1,operation,fingerprint,encoded,hash(encoded),target.work_id,
      material.grant_id,s.principalHash,material.recipient_hash,starts,expires];
    const conditions=[...audienceBindings(s,target.work_id,material.grant_id,s.principalHash,material.recipient_hash),expires,...scope(s),id,target.work_id,
      ...scope(s),id,head.fingerprint,...scope(s),target.work_id,target.revision,...scope(s),target.work_id,target.fingerprint];
    if(row)await s.DB.prepare(`UPDATE web_planning_return_publication SET version=?,operation_id=?,operation_fingerprint=?,material=?,material_fingerprint=?,
      destination_work_id=?,grant_id=?,issuer_hash=?,recipient_hash=?,starts=?,expires=?,revoked_at=NULL WHERE ${where} AND version=? AND released_revision IS NULL AND ${gate}`)
      .bind(...values,...scope(s),id,req.fingerprint,version,...conditions).run();
    else await s.DB.prepare(`INSERT INTO web_planning_return_publication(workspace_id,project_id,source_work_id,request_fingerprint,mandate_id,version,
      operation_id,operation_fingerprint,material,material_fingerprint,destination_work_id,grant_id,issuer_hash,recipient_hash,starts,expires)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${gate} ON CONFLICT DO NOTHING`)
      .bind(...scope(s),id,req.fingerprint,operation,...values,...conditions).run();
  }
  const current=await readRow(s,req);
  if(!current||current.operation_id!==operation||current.operation_fingerprint!==fingerprint)fail('publication_changed',409);
  if(!edit)return {status:'revoked',mandate_id:current.mandate_id,version:current.version};
  return fulfill(s,await readEnvelopes(s,id),current);
}
