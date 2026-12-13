import { CONTRIBUTION_FORMAT, CONTRIBUTION_COMPATIBILITY, contributionRequest, sameContributionFiles, type ContributionRequest } from './contribution-contract';
import { HANDOFF_FORMAT, HANDOFF_COMPATIBILITY, validateHandoffLineage } from './handoff-evidence';
import { CONTINUATION_FORMAT, CONTINUATION_COMPATIBILITY, continuationRecord, type Continuation } from './continuation-contract';
import { PARTICIPATION_FORMAT, PARTICIPATION_COMPATIBILITY } from "./participation-contract";
import { REASSESSMENT_FORMAT, REASSESSMENT_COMPATIBILITY, reassessmentRecord, type Reassessment } from "./return-reassessment";
import { USE_FORMAT, USE_COMPATIBILITY, returnUse, type ReturnUse } from "./return-use";
import { EXCHANGE_COMPATIBILITY, EXCHANGE_FORMAT, LARGE_FORMAT, LARGE_COMPATIBILITY, largeExchange, validateExchange, type Exchange } from "./exchange";
import { FILE_FORMAT, FILE_COMPATIBILITY, FILE_RELATION_FORMAT, FILE_RELATION_COMPATIBILITY, fileManifest, historyFiles, type FileEntry } from "./files";
import { normalizeInitialProjectWorkDefinitionV01 } from "../../../lib/intake/work-definition";
import { buildSelectedWorkSourceEntry, normalizeSelectedWorkSources, selectedWorkSourceInput } from "../../../lib/intake/selected-work-source-comparison";
import { canonicalizeProtocolValueV01 as canonical, createProtocolSha256V01 as hash, parseStrictIsoTimestampV01 } from "../../../lib/vnext/protocol-primitives";
import type { ProjectWorkDefinitionV01 } from "../../../types/vnext/project-work-initialization";
import type { TaskContextPacketSelectedEntryV01 } from "../../../types/vnext/task-context-packet";
export { canonical, hash, selectedWorkSourceInput };
export const FORMAT = "web_planning_revision.v0.1";
export const EXPORT_FORMAT = "web_planning_export.v0.1";
export const COMPATIBILITY = "web-planning/1";
export const RELATION_FORMAT = "web_planning_revision.v0.2";
export const RELATION_EXPORT_FORMAT = "web_planning_export.v0.2";
export const RELATION_COMPATIBILITY = "web-planning/2";
// Operation budgets, not a persisted revision-number/lifetime constraint. Keep
// a complete envelope array portable through the existing 1.5 MB JSON route
// (and, with base64, per-body padding and 1,024 descriptors, the 3 MB file route).
export const HISTORY_READ_ROWS = 1_024;
export const HISTORY_READ_BYTES = 1_400_000;
export const canonicalBytes = (value: unknown) => new TextEncoder().encode(canonical(value)).byteLength;
export function assertHistoryBudget(values: unknown[]): number {
  if (values.length > HISTORY_READ_ROWS) fail("history_read_budget_exceeded", 422);
  const bytes=canonicalBytes(values);
  if (bytes > HISTORY_READ_BYTES) fail("history_read_budget_exceeded", 422);
  return bytes;
}
export const RELATION_BYTES = 12_000;
export const REQUEST_BYTES = 1_500_000;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const FINGERPRINT = /^sha256:[0-9a-f]{64}$/;
export interface Scope { workspace_id: string; project_id: string; author_ref: string }
export interface Binding { revision: number; fingerprint: string | null }
export interface WorkRef { work_id: string; revision: number; fingerprint: string }
export interface MaterialRef extends WorkRef { source_ref: string }
export interface Material {
  source_ref: string; kind: "authored" | "inherited" | "incorporated" | "adapted";
  from: MaterialRef | null; dependencies: string[];
}
export interface Disposition { source_ref: string; disposition: "incorporated" | "not_selected" | "deferred" | "declined"; rationale: string }
export interface FileSelection { target:FileEntry[]; source:FileEntry[] }
export interface FileMaterial { file:FileEntry; kind:"authored"|"inherited"|"incorporated"; from:WorkRef|null }
export interface ComparisonReview { source: WorkRef; target: WorkRef; dispositions: Disposition[]; rationale: string; next_question: string; file_selection?:FileSelection }
export interface Relations {
  origin: { source: WorkRef; reason: string; selection: string[]; starting_review: ComparisonReview | null } | null;
  materials: Material[];
  review: ComparisonReview | null;
  file_materials?: FileMaterial[];
}
export interface Payload { contribution_request?:ContributionRequest; definition: ProjectWorkDefinitionV01; sources: TaskContextPacketSelectedEntryV01[]; relations?: Relations; files?: FileEntry[]; exchange?: Exchange; return_use?: ReturnUse; return_reassessment?: Reassessment; continuation?: Continuation }
export interface Revision extends Scope, Payload {
  format: typeof HANDOFF_FORMAT | typeof CONTRIBUTION_FORMAT | typeof CONTINUATION_FORMAT | typeof REASSESSMENT_FORMAT | typeof PARTICIPATION_FORMAT | typeof USE_FORMAT | typeof LARGE_FORMAT | typeof EXCHANGE_FORMAT | typeof FORMAT | typeof RELATION_FORMAT | typeof FILE_FORMAT | typeof FILE_RELATION_FORMAT; schema: 1; compatibility: typeof HANDOFF_COMPATIBILITY | typeof CONTRIBUTION_COMPATIBILITY | typeof CONTINUATION_COMPATIBILITY | typeof REASSESSMENT_COMPATIBILITY | typeof PARTICIPATION_COMPATIBILITY | typeof USE_COMPATIBILITY | typeof LARGE_COMPATIBILITY | typeof EXCHANGE_COMPATIBILITY | typeof COMPATIBILITY | typeof RELATION_COMPATIBILITY | typeof FILE_COMPATIBILITY | typeof FILE_RELATION_COMPATIBILITY;
  work_id: string; revision: number; predecessor: string | null;
  recorded_at: string; request_key: string; request_fingerprint: string; fingerprint: string;
}
export class Refusal extends Error {
  constructor(readonly code: string, readonly status = 422) { super(code); }
}
export function fail(code: string, status = 422): never { throw new Refusal(code, status); }
export function exact(value: unknown, keys: string): asserts value is Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).sort().join(",") !== keys.split(",").sort().join(",")) fail("invalid_fields");
}
export function binding(value: unknown): Binding {
  exact(value, "revision,fingerprint");
  if (!Number.isSafeInteger(value.revision) || value.revision < 0 ||
    (value.revision === 0 ? value.fingerprint !== null : !FINGERPRINT.test(value.fingerprint))) fail("invalid_binding");
  return value as unknown as Binding;
}
export function normalizePayload(scope: Scope, definition: unknown, notes: unknown): Payload {
  exact(definition, "goal,success_criteria,non_goals");
  if (!Array.isArray(notes) || notes.length > 8) fail("whole_note_limit");
  try {
    return { definition: normalizeInitialProjectWorkDefinitionV01(definition as any),
      sources: normalizeSelectedWorkSources(scope, notes.map(note => buildSelectedWorkSourceEntry(scope, note))) };
  } catch (error) {
    // Only bounded validation codes cross the HTTP boundary, never raw errors.
    const code = (error as { code?: string }).code;
    fail(code && /^[a-z_]+$/.test(code) ? code : "invalid_planning_material");
  }
}
export function boundedText(value: unknown, required = false): string {
  if (typeof value !== "string" || [...value].length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value) || (required && !value.trim())) fail("invalid_relation_text");
  return value.trim();
}
export function workRef(value: unknown): WorkRef {
  exact(value, "work_id,revision,fingerprint");
  if (!UUID.test(value.work_id) || !Number.isSafeInteger(value.revision) || value.revision < 1 || !FINGERPRINT.test(value.fingerprint)) fail("invalid_source_binding");
  return value as unknown as WorkRef;
}
export function reference(r: Revision): WorkRef { return {work_id:r.work_id,revision:r.revision,fingerprint:r.fingerprint}; }
// Parse a locator, never a caller-supplied copy of the note or its relationships.
export function materialRef(value: unknown): MaterialRef {
  exact(value,"work_id,revision,fingerprint,source_ref");
  const {source_ref,...identity}=value;
  const ref=workRef(identity);
  if (!FINGERPRINT.test(source_ref)) fail("invalid_source_binding");
  return {...ref,source_ref};
}
export function retainedNote(chain: Revision[], id: string, value: unknown, before?: number) {
  const {source_ref,...ref}=materialRef(value);
  const r=chain[ref.revision-1];
  if (ref.work_id!==id || (before!==undefined && ref.revision>=before) || !r || r.work_id!==id || r.fingerprint!==ref.fingerprint)
    fail("historical_note_unavailable",409);
  const entry=r.sources.find(s=>s.source_ref===source_ref);
  if (!entry) fail("historical_note_unavailable",409);
  return {entry,revision:r,dependencies:r.relations?.materials.find(m=>m.source_ref===source_ref)?.dependencies??[]};
}
// A matching condition can already be selected. Its own required context
// must still be present; changing that row cannot strip a transitive condition.
export function requireHistoricalContext(source: Pick<ReturnType<typeof retainedNote>,"dependencies"|"revision">, materials: Material[]) {
  const pending=[...source.dependencies],seen=new Set<string>();
  while(pending.length) {
    const ref=pending.pop()!;
    if(seen.has(ref))continue;
    seen.add(ref);
    const current=materials.find(m=>m.source_ref===ref);
    const required=source.revision.relations?.materials.find(m=>m.source_ref===ref)?.dependencies??[];
    if(!current || required.some(d=>!current.dependencies.includes(d)))fail("required_material_missing");
    pending.push(...required);
  }
}
// On a new write, a note kept from a branch review still needs the conditions
// it had in this work. Scope this check to proposals and admission: applying
// it during replay or recovery would reject histories accepted by older writers.
export function validateRetainedIncorporations(previous: Revision | undefined, proposed: Payload) {
  if (!previous?.relations) return;
  const materials=proposed.relations?.materials??[];
  const required=previous.relations.materials.flatMap(prior=>
    prior.kind==="incorporated" && prior.dependencies.length && materials.some(m=>m.source_ref===prior.source_ref && canonical(m)===canonical(prior))
      ? prior.dependencies : []);
  requireHistoricalContext({revision:previous,dependencies:required},materials);
}
// Called before append and during recovery. An immediate-base adaptation can
// revise conditions under the original contract, including when carried forward.
export function validateRetainedContext(chain: Revision[], id: string, payload: Payload, scope: Scope) {
  const next=(chain.at(-1)?.revision??0)+1;
  const materials=payload.relations?.materials??[];
  for (const m of materials) {
    if (!m.from) continue;
    if (m.from.work_id!==id) {
      // An independent selection was checked against its source when admitted.
      // While the same claim is retained, changing another row cannot silently
      // drop its conditions. A deliberate adaptation gets a new relationship.
      // Existing direct-branch inheritances retain their own review contract.
      const previous=chain.at(-1);
      if(previous && (m.kind==="adapted" || m.kind==="inherited") &&
         !(chain[0].relations?.origin && chain[0].relations.materials.some(first=>first.source_ref===m.source_ref && canonical(first)===canonical(m))) &&
         previous.relations?.materials.some(prior=>prior.source_ref===m.source_ref && canonical(prior)===canonical(m)))
        requireHistoricalContext({revision:previous,dependencies:m.dependencies},materials);
      continue;
    }
    const source=retainedNote(chain,id,m.from,next);
    if (m.kind==="inherited") {
      if (m.source_ref!==source.entry.source_ref || canonical(m.dependencies)!==canonical(source.dependencies)) fail("historical_note_mismatch",409);
    } else if (m.kind==="adapted") {
      if (m.from.revision===next-1 || chain[m.from.revision]?.relations?.materials.some(p=>p.source_ref===m.source_ref && canonical(p)===canonical(m))) continue;
      const note=payload.sources.find(s=>s.source_ref===m.source_ref)!;
      if (note.compatibility_source_ref?.external_id!==scope.author_ref || note.external_ref?.observed_at!=null ||
          note.bounded_summary===source.entry.bounded_summary || source.dependencies.some(ref=>!m.dependencies.includes(ref))) fail("historical_note_mismatch",409);
    }
    requireHistoricalContext(source,materials);
  }
}
export function dispositions(value: unknown): Disposition[] {
  if (!Array.isArray(value) || value.length > 8) fail("invalid_dispositions");
  const seen=new Set();
  return value.map(row=>{
    exact(row,"source_ref,disposition,rationale");
    if (!FINGERPRINT.test(row.source_ref) || seen.has(row.source_ref) || !["incorporated","not_selected","deferred","declined"].includes(row.disposition)) fail("invalid_dispositions");
    seen.add(row.source_ref);
    return {source_ref:row.source_ref,disposition:row.disposition,rationale:boundedText(row.rationale,["deferred","declined"].includes(row.disposition))} as Disposition;
  }).sort((a,b)=>a.source_ref.localeCompare(b.source_ref));
}
export function validateRelations(value: unknown, payload: Payload, id: string): Relations {
  const result = inspectRelations(value, payload, id);
  if (result.bytes > RELATION_BYTES) fail("relation_budget_exceeded");
  return result.relations;
}
export function inspectRelations(value: unknown, payload: Payload, id: string) {
  const related=!!value&&typeof value==="object"&&"file_materials" in value;
  exact(value,"origin,materials,review"+(related?",file_materials":""));
  const refs=payload.sources.map(s=>s.source_ref);
  if (value.origin !== null) {
    exact(value.origin,"source,reason,selection,starting_review"); workRef(value.origin.source);
    if (value.origin.source.work_id===id || boundedText(value.origin.reason,true)!==value.origin.reason || !Array.isArray(value.origin.selection) || value.origin.selection.length>8 || value.origin.selection.some((s:unknown)=>typeof s!=="string" || !FINGERPRINT.test(s)) || new Set(value.origin.selection).size!==value.origin.selection.length) fail("invalid_branch_origin");
    if(value.origin.starting_review!==null){validateReview(value.origin.starting_review);if(!related&&value.origin.starting_review.file_selection!==undefined)fail("incompatible_format",409);}
  }
  if (!Array.isArray(value.materials) || value.materials.length!==refs.length) fail("invalid_materials");
  const seen=new Set();
  for (const m of value.materials) {
    exact(m,"source_ref,kind,from,dependencies");
    if (!refs.includes(m.source_ref) || seen.has(m.source_ref) || !["authored","inherited","incorporated","adapted"].includes(m.kind)) fail("invalid_materials");
    seen.add(m.source_ref);
    if (m.kind==="authored" ? m.from!==null : m.from===null) fail("invalid_material_origin");
    if (m.from!==null) { exact(m.from,"work_id,revision,fingerprint,source_ref"); const {source_ref,...ref}=m.from; workRef(ref); if(!FINGERPRINT.test(source_ref))fail("invalid_source_binding"); }
    if (!Array.isArray(m.dependencies) || m.dependencies.length>7 || new Set(m.dependencies).size!==m.dependencies.length || m.dependencies.some((s:string)=>s===m.source_ref || !refs.includes(s))) fail("required_material_missing");
    if (m.kind==="adapted" && payload.sources.find(s=>s.source_ref===m.source_ref)?.trust_class!=="derived_interpretation") fail("adaptation_requires_interpretation");
  }
  if (value.review!==null) {
    validateReview(value.review);
    if (value.review.source.work_id===id || value.review.target.work_id!==id) fail("invalid_review");
    if(!related&&value.review.file_selection!==undefined)fail("incompatible_format",409);
  }
  if(related){
    if(!Array.isArray(value.file_materials)||value.file_materials.length!==(payload.files??[]).length)fail("invalid_file_materials");
    for(const [i,m] of value.file_materials.entries()){
      exact(m,"file,kind,from");fileManifest([m.file]);
      if(canonical(m.file)!==canonical(payload.files![i])||!["authored","inherited","incorporated"].includes(m.kind))fail("invalid_file_materials");
      if(m.kind==="authored"?m.from!==null:m.from===null)fail("invalid_file_origin");
      if(m.from!==null)workRef(m.from);
    }
  }
  return {relations:value as unknown as Relations,bytes:new TextEncoder().encode(canonical(value)).byteLength};
}
function validateReview(value:unknown) {
  const filed=!!value&&typeof value==="object"&&"file_selection" in value;
  exact(value,"source,target,dispositions,rationale,next_question"+(filed?",file_selection":""));workRef(value.source);workRef(value.target);
  if(filed&&canonical(fileSelection(value.file_selection))!==canonical(value.file_selection))fail("invalid_file_selection");
  if(canonical(dispositions(value.dispositions))!==canonical(value.dispositions) || boundedText(value.rationale,true)!==value.rationale || boundedText(value.next_question)!==value.next_question)fail("invalid_review");
}
export function fileSelection(value:unknown):FileSelection {
  exact(value,"target,source");
  const ordered=(files:unknown)=>[...fileManifest(files)].sort((a,b)=>canonical(a)<canonical(b)?-1:canonical(a)>canonical(b)?1:0);
  return {target:ordered(value.target),source:ordered(value.source)};
}
function scopeMaterial(s: Scope): Scope { return {workspace_id:s.workspace_id,project_id:s.project_id,author_ref:s.author_ref}; }
export function requestFingerprint(scope: Scope, work_id: string, expected: Binding, request_key: string, payload: Payload): string {
  return hash(canonical({ ...scopeMaterial(scope), work_id, expected, request_key, ...payload }));
}
export function makeRevision(scope: Scope, work_id: string, expected: Binding, request_key: string, payload: Payload, recorded_at: string): Revision {
  binding(expected);
  if (!Number.isSafeInteger(expected.revision + 1)) fail("revision_identity_exhausted");
  if (payload.files!==undefined) fileManifest(payload.files);
  if (payload.relations) validateRelations(payload.relations,payload,work_id);
  const related=payload.relations?.file_materials!==undefined;
  if(related&&payload.files===undefined)fail("explicit_file_selection_required");
  if(payload.return_use){if(payload.exchange||payload.files===undefined)fail("incompatible_format",409);returnUse(payload.return_use,payload,work_id);}
  if(payload.return_reassessment){if(payload.exchange||payload.return_use||!related)fail("incompatible_format",409);reassessmentRecord(payload.return_reassessment,payload,work_id);}
  if(payload.continuation){
    continuationRecord(payload.continuation);
    if(payload.exchange||payload.return_use||payload.return_reassessment||payload.files===undefined)fail("incompatible_format",409);
  }
  if(payload.contribution_request){
    contributionRequest(payload.contribution_request);
    if(expected.revision!==0||payload.exchange||payload.return_use||payload.return_reassessment||payload.continuation||payload.files===undefined||
      payload.contribution_request.project_id===scope.project_id||payload.contribution_request.workspace_id!==scope.workspace_id)fail('invalid_contribution_request');
    sameContributionFiles(payload.contribution_request,payload.files);
  }
  const contribution=!!(payload.contribution_request||payload.exchange?.contributor?.project||payload.return_use?.contributor?.project);
  const participation=!!(payload.exchange?.contributor || payload.return_use?.participant_feedback || payload.return_use?.contributor);
  const large=payload.exchange && largeExchange(payload.exchange);
  const material = { ...scopeMaterial(scope), format: payload.continuation?.handoff ? HANDOFF_FORMAT : contribution ? CONTRIBUTION_FORMAT : payload.continuation ? CONTINUATION_FORMAT : payload.return_reassessment ? REASSESSMENT_FORMAT : participation ? PARTICIPATION_FORMAT : payload.return_use ? USE_FORMAT : large ? LARGE_FORMAT : payload.exchange ? EXCHANGE_FORMAT : related ? FILE_RELATION_FORMAT : payload.files!==undefined ? FILE_FORMAT : payload.relations ? RELATION_FORMAT : FORMAT, schema: 1, compatibility: payload.continuation?.handoff ? HANDOFF_COMPATIBILITY : contribution ? CONTRIBUTION_COMPATIBILITY : payload.continuation ? CONTINUATION_COMPATIBILITY : payload.return_reassessment ? REASSESSMENT_COMPATIBILITY : participation ? PARTICIPATION_COMPATIBILITY : payload.return_use ? USE_COMPATIBILITY : large ? LARGE_COMPATIBILITY : payload.exchange ? EXCHANGE_COMPATIBILITY : related ? FILE_RELATION_COMPATIBILITY : payload.files!==undefined ? FILE_COMPATIBILITY : payload.relations ? RELATION_COMPATIBILITY : COMPATIBILITY,
    work_id, revision: expected.revision + 1, predecessor: expected.fingerprint, ...payload,
    recorded_at, request_key, request_fingerprint: requestFingerprint(scope, work_id, expected, request_key, payload) };
  return { ...material, fingerprint: hash(canonical(material)) } as Revision;
}
export function headBinding(revision?: Revision): Binding {
  return revision ? { revision: revision.revision, fingerprint: revision.fingerprint } : { revision: 0, fingerprint: null };
}
export function sameBinding(a: Binding, b: Binding): boolean { return canonical(a) === canonical(b); }
export function validateChain(scope: Scope, work_id: string, values: unknown[]): Revision[] {
  return validateHistory(scope,work_id,values).chain;
}
// The capacity read can reuse this exact count without serializing the entire
// history again. Keep the observation with the validated chain that produced it.
export function validateHistory(scope: Scope, work_id: string, values: unknown[]) {
  if (!UUID.test(work_id) || !values.length) fail("invalid_history", 503);
  const bytes=assertHistoryBudget(values);
  const revisions: Revision[] = []; const keys = new Set();
  for (const value of values) {
    const contribution=(value as Revision)?.format===CONTRIBUTION_FORMAT;
    const retained=contribution && !!(value as Revision)?.contribution_request;
    const observed=(value as Revision)?.format===HANDOFF_FORMAT;
    const continued=observed || (value as Revision)?.format===CONTINUATION_FORMAT;
    const reassessed=(value as Revision)?.format===REASSESSMENT_FORMAT;
    const participation=contribution || (value as Revision)?.format===PARTICIPATION_FORMAT;
    const used=(value as Revision)?.format===USE_FORMAT || (participation && !!(value as Revision)?.return_use);
    const large=(value as Revision)?.format===LARGE_FORMAT;
    const exchanged=(participation && !!(value as Revision)?.exchange) || large || (value as Revision)?.format===EXCHANGE_FORMAT;
    const fileRelated=reassessed || (value as Revision)?.format===FILE_RELATION_FORMAT || ((exchanged||used||continued) && (value as Revision).relations?.file_materials!==undefined);
    const filed=retained||continued||used||(value as Revision)?.format===FILE_FORMAT||fileRelated||exchanged;
    const relational=(value as Revision)?.format===RELATION_FORMAT || (filed && "relations" in (value as Revision));
    if ((value as Revision)?.format!==FORMAT && !relational && !filed) fail("incompatible_format",409);
    exact(value, "workspace_id,project_id,author_ref,format,schema,compatibility,work_id,revision,predecessor,definition,sources,recorded_at,request_key,request_fingerprint,fingerprint"+(relational?",relations":"")+(filed?",files":"")+(exchanged?",exchange":"")+(used?",return_use":"")+(reassessed?",return_reassessment":"")+(continued?",continuation":"")+(retained?",contribution_request":""));
    if (value.schema !== 1 || value.compatibility !== (observed?HANDOFF_COMPATIBILITY:contribution?CONTRIBUTION_COMPATIBILITY:continued?CONTINUATION_COMPATIBILITY:reassessed?REASSESSMENT_COMPATIBILITY:participation?PARTICIPATION_COMPATIBILITY:used?USE_COMPATIBILITY:large?LARGE_COMPATIBILITY:exchanged?EXCHANGE_COMPATIBILITY:fileRelated?FILE_RELATION_COMPATIBILITY:filed?FILE_COMPATIBILITY:relational?RELATION_COMPATIBILITY:COMPATIBILITY) || fileRelated!==(value.relations?.file_materials!==undefined)) fail("incompatible_format", 409);
    if (value.workspace_id !== scope.workspace_id || value.project_id !== scope.project_id || value.author_ref !== scope.author_ref || value.work_id !== work_id ||
      !UUID.test(value.request_key) || keys.has(value.request_key) || parseStrictIsoTimestampV01(value.recorded_at) === null ||
      new Date(value.recorded_at).toISOString() !== value.recorded_at || !Array.isArray(value.sources)) fail("invalid_history", 503);
    const payload = normalizePayload(scope, value.definition, value.sources.map(selectedWorkSourceInput));
    if(retained)payload.contribution_request=contributionRequest(value.contribution_request);
    if (filed) payload.files=fileManifest(value.files);
    if (relational) payload.relations=validateRelations(value.relations,payload,work_id);
    const prior=revisions.at(-1);
    if(continued){
      payload.continuation=continuationRecord(value.continuation);
      if (!!payload.continuation.handoff !== observed) fail('incompatible_format',409);
      validateHandoffLineage(payload.continuation,revisions,value.recorded_at);
      if(!prior||canonical(payload.definition)!==canonical(prior.definition)||canonical(payload.sources)!==canonical(prior.sources)||
        canonical(payload.files)!==canonical(prior.files??[])||canonical(payload.relations??null)!==canonical(prior.relations??null))fail("continuation_changed_work",409);
    }
    validateRetainedContext(revisions,work_id,payload,scope);
    if(used)payload.return_use=returnUse(value.return_use,payload,work_id,revisions);
    if(reassessed)payload.return_reassessment=reassessmentRecord(value.return_reassessment,payload,work_id,revisions,"history");
    if (exchanged) {
      payload.exchange=validateExchange(value.exchange,revisions);
      if (!prior || canonical(payload.definition)!==canonical(prior.definition) || canonical(payload.sources)!==canonical(prior.sources) ||
        canonical(payload.files)!==canonical(prior.files??[]) || canonical(payload.relations??null)!==canonical(prior.relations??null)) fail("exchange_changed_work",409);
    }
    if (prior?.files!==undefined && !filed) fail("file_format_downgrade",409);
    if (prior?.relations?.file_materials!==undefined && !fileRelated) fail("file_format_downgrade",409);
    if (prior?.relations && (!payload.relations || canonical(prior.relations.origin)!==canonical(payload.relations.origin))) fail("branch_origin_changed",409);
    if (!prior?.relations && prior && payload.relations?.origin) fail("branch_origin_changed",409);
    const rebuilt = makeRevision(scope, work_id, headBinding(revisions.at(-1)), value.request_key, payload, value.recorded_at);
    if (canonical(rebuilt) !== canonical(value)) fail("history_integrity", 409);
    revisions.push(rebuilt); keys.add(value.request_key);
  }
  historyFiles(revisions);
  return {chain:revisions,bytes};
}
export function exportWork(revisions: Revision[]) {
  if(revisions.some(r=>r.files!==undefined))fail("file_export_required",409);
  const relational=revisions.some(r=>r.relations);
  const content = { format: relational?RELATION_EXPORT_FORMAT:EXPORT_FORMAT, schema: 1, compatibility: relational?RELATION_COMPATIBILITY:COMPATIBILITY, revisions };
  return { ...content, fingerprint: hash(canonical(content)) };
}
export function validateExport(scope: Scope, value: unknown): Revision[] {
  exact(value, "format,schema,compatibility,revisions,fingerprint");
  const relational=value.format===RELATION_EXPORT_FORMAT;
  if ((!relational && value.format!==EXPORT_FORMAT) || value.schema !== 1 || value.compatibility !== (relational?RELATION_COMPATIBILITY:COMPATIBILITY)) fail("incompatible_format", 409);
  if (!Array.isArray(value.revisions) || !value.revisions.length) fail("invalid_export");
  const { fingerprint, ...content } = value;
  if (hash(canonical(content)) !== fingerprint) fail("export_integrity", 409);
  const chain=validateChain(scope, value.revisions[0]?.work_id, value.revisions);
  if(canonical(exportWork(chain))!==canonical(value))fail("incompatible_format",409);
  return chain;
}
