import { CONTRIBUTION_FORMAT, CONTRIBUTION_COMPATIBILITY, contributionRequest, sameContributionFiles } from './contribution-contract';
import { HANDOFF_FORMAT, HANDOFF_COMPATIBILITY, validateHandoffLineage } from './handoff-evidence';
import { CONTINUATION_FORMAT, CONTINUATION_COMPATIBILITY, continuationRecord } from './continuation-contract';
import { PARTICIPATION_FORMAT, PARTICIPATION_COMPATIBILITY } from "./participation-contract";
import { REASSESSMENT_FORMAT, REASSESSMENT_COMPATIBILITY, reassessmentRecord } from "./return-reassessment";
import { USE_FORMAT, USE_COMPATIBILITY, returnUse } from "./return-use";
import { canonical, COMPATIBILITY, fail, FINGERPRINT, FORMAT, hash, headBinding, RELATION_COMPATIBILITY, RELATION_FORMAT,
  UUID, type Revision } from "./contract";
import { exchangeRecord, exchangeView, EXCHANGE_COMPATIBILITY, EXCHANGE_FORMAT, LARGE_COMPATIBILITY, LARGE_FORMAT, largeExchange } from "./exchange";
import type { Access } from './access';
import { fileManifest, FILE_COMPATIBILITY, FILE_FORMAT, FILE_RELATION_COMPATIBILITY, FILE_RELATION_FORMAT } from "./files";
import { releaseWaitCount } from "./release-waits";

// The head supplies the title; exchange envelopes supply the actual recordings.
// Return their original seals for checking. Older planning-only rows contribute
// lineage and file membership, not notes, definitions, scenes or comparisons.
export const listEnvelope = `CASE WHEN revision=(SELECT n FROM summary)
  OR json_type(envelope,'$.contribution_request') IS NOT NULL OR json_type(envelope,'$.continuation') IS NOT NULL OR json_type(envelope,'$.exchange') IS NOT NULL OR json_extract(envelope,'$.format')='${EXCHANGE_FORMAT}'
  THEN envelope ELSE json_remove(envelope,'$.sources','$.definition','$.relations','$.return_use','$.return_reassessment') END`;
export const revisionCompatibility = new Map<string,string>([[HANDOFF_FORMAT,HANDOFF_COMPATIBILITY],[CONTRIBUTION_FORMAT,CONTRIBUTION_COMPATIBILITY],[CONTINUATION_FORMAT,CONTINUATION_COMPATIBILITY],[REASSESSMENT_FORMAT,REASSESSMENT_COMPATIBILITY],[PARTICIPATION_FORMAT,PARTICIPATION_COMPATIBILITY],[USE_FORMAT,USE_COMPATIBILITY],[FORMAT,COMPATIBILITY],[RELATION_FORMAT,RELATION_COMPATIBILITY],
  [FILE_FORMAT,FILE_COMPATIBILITY],[FILE_RELATION_FORMAT,FILE_RELATION_COMPATIBILITY],[EXCHANGE_FORMAT,EXCHANGE_COMPATIBILITY],[LARGE_FORMAT,LARGE_COMPATIBILITY]]);
const previewLimit = 2;

function preview(row:Revision) {
  const {ref,basis,message,next_action,files} = exchangeView(row);
  return {ref,basis,author_ref:row.author_ref,message,next_action,files};
}

// Receives the complete bounded observation, never a page of a task's history.
export function projectWorkListItem(scope:Access,id:string,rows:Revision[]) {
  const head = rows.at(-1)!;
  const awaiting = new Map<string,Revision>();
  const returns: {request:Revision;returned:Revision}[] = [];
  let returnedFiles = 0, predecessor:string|null = null;
  for (const [i,row] of rows.entries()) {
    if (row.schema!==1 || !revisionCompatibility.has(row.format) || revisionCompatibility.get(row.format)!==row.compatibility ||
        (row.format===EXCHANGE_FORMAT || row.format===LARGE_FORMAT || ([PARTICIPATION_FORMAT,CONTRIBUTION_FORMAT].includes(row.format) && !!row.exchange?.contributor))!==("exchange" in row)) fail("incompatible_format",409);
    if (row.work_id!==id || !UUID.test(id) || row.workspace_id!==scope.workspace_id ||
        row.project_id!==scope.project_id || row.author_ref!==scope.author_ref || row.revision!==i+1 ||
        row.predecessor!==predecessor || !FINGERPRINT.test(row.fingerprint) || !UUID.test(row.request_key) ||
        !FINGERPRINT.test(row.request_fingerprint)) fail("history_index_integrity",503);
    predecessor = row.fingerprint;
    if (row.files!==undefined) fileManifest(row.files);
    if ((row.format===CONTINUATION_FORMAT || row.format===HANDOFF_FORMAT)!==("continuation" in row))fail("incompatible_format",409);
    if(row.contribution_request){if(i!==0||row.format!==CONTRIBUTION_FORMAT)fail('invalid_contribution_request');contributionRequest(row.contribution_request);sameContributionFiles(row.contribution_request,row.files);}
    if(row.continuation){
      continuationRecord(row.continuation);
      if ((row.format===HANDOFF_FORMAT)!==!!row.continuation.handoff) fail('incompatible_format',409);
      if (row.continuation.handoff) validateHandoffLineage(row.continuation,rows.slice(0,i),row.recorded_at);
    }
    if (row===head || row.exchange || row.continuation || row.contribution_request) {
      const {fingerprint,...material}=row;
      if (hash(canonical(material))!==fingerprint) fail("history_integrity",409);
    }
    if(row===head){
      if((row.format===USE_FORMAT || ([PARTICIPATION_FORMAT,CONTRIBUTION_FORMAT].includes(row.format) && !!(row.return_use?.participant_feedback||row.return_use?.contributor)))!==("return_use" in row))fail("incompatible_format",409);
      if(row.return_use)returnUse(row.return_use,row,id);
      if((row.format===REASSESSMENT_FORMAT)!==("return_reassessment" in row))fail("incompatible_format",409);
      if(row.return_reassessment)reassessmentRecord(row.return_reassessment,row,id);
    }
    if (!row.exchange) continue;
    const event=exchangeRecord(row.exchange);
    if (![PARTICIPATION_FORMAT,CONTRIBUTION_FORMAT].includes(row.format) && largeExchange(event)!==(row.format===LARGE_FORMAT)) fail("incompatible_format",409);
    if (!i) fail("invalid_exchange");
    if (event.kind==="request") awaiting.set(row.fingerprint,row);
    else {
      const basis=event.basis!, request=awaiting.get(basis.fingerprint);
      if (!request || basis.work_id!==id || basis.revision!==request.revision) fail("exchange_request_unavailable",409);
      awaiting.delete(basis.fingerprint);
      returns.push({request,returned:row});
      returnedFiles+=event.artifacts.length;
    }
  }
  if (typeof head.definition?.goal!=="string" || !head.definition.goal || !Number.isFinite(Date.parse(head.recorded_at)))
    fail("history_observation_incomplete",503);
  // Preserve the origin when later revisions change the title or files.
  // The project picker needs no information about the other project.
  const retained=rows[0].contribution_request && scope.ownerHash && scope.ownerHash===scope.principalHash &&
    !scope.successorId && !scope.recipientHash && !scope.agentAuthority && !scope.mcpConnection;
  return {work_id:id,goal:head.definition.goal,...(retained?{retained_request:true}:{}),exchanges:"/api/work/"+id+"/exchanges",recorded_at:head.recorded_at,
    ...headBinding(head),...releaseWaitCount(rows),branch_of:head.relations?.origin?.source.work_id??null,
    latest_continuation:[...rows].reverse().find(r=>r.continuation)?.continuation??null,
    overview:{awaiting_count:awaiting.size,return_count:returns.length,returned_file_count:returnedFiles,
      awaiting:[...awaiting.values()].slice(0,previewLimit).map(preview),
      returns:returns.slice(-previewLimit).reverse().map(({request,returned})=>({request:preview(request),returned:preview(returned)}))}};
}

export function checkedWorkPage<T extends {work_id:string;n:number;count:number}>(results:T[],cursor:string) {
  // The seed row is also the completeness witness, including on an empty page.
  const [seed,...ids]=results;
  if(!seed || seed.n!==0 || seed.work_id!==cursor || seed.count!==ids.length || ids.length>11 ||
    ids.some((row,i)=>row.count!==seed.count || row.n!==i+1 || !UUID.test(row.work_id) || row.work_id<=(i?ids[i-1].work_id:cursor)))
    fail("history_observation_incomplete",503);
  return ids;
}
