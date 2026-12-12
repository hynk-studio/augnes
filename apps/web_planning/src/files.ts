import { CONTRIBUTION_FORMAT, CONTRIBUTION_EXPORT, CONTRIBUTION_COMPATIBILITY } from './contribution-contract';
import { HANDOFF_EXPORT, HANDOFF_COMPATIBILITY } from './handoff-evidence';
import { CONTINUATION_EXPORT, CONTINUATION_COMPATIBILITY } from './continuation-contract';
import { PARTICIPATION_FORMAT, PARTICIPATION_EXPORT, PARTICIPATION_COMPATIBILITY } from "./participation-contract";
import { REASSESSMENT_EXPORT, REASSESSMENT_COMPATIBILITY } from "./return-reassessment";
import { USE_EXPORT, USE_COMPATIBILITY } from "./return-use";
import { EXCHANGE_COMPATIBILITY, EXCHANGE_EXPORT, LARGE_EXPORT, LARGE_COMPATIBILITY, LARGE_FORMAT } from "./exchange";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { canonical, exact, fail, FINGERPRINT, hash, type Payload, type Revision, type Scope, validateChain } from "./contract";

export const FILE_FORMAT = "web_planning_revision.v0.3";
export const FILE_EXPORT_FORMAT = "web_planning_export.v0.3";
export const FILE_COMPATIBILITY = "web-planning/3";
export const FILE_RELATION_FORMAT = "web_planning_revision.v0.4";
export const FILE_RELATION_EXPORT_FORMAT = "web_planning_export.v0.4";
export const FILE_RELATION_COMPATIBILITY = "web-planning/4";
export const FILE_LIMIT = 262_144;
export const FILE_COUNT = 8;
export const SELECTION_BYTES = 524_288;
export const HISTORY_BYTES = 1_048_576;
// Larger budgets belong exclusively to bound exchange artifacts.
export const EXCHANGE_FILE_BYTES = 6 * 1024 * 1024;
export const EXCHANGE_SELECTION_BYTES = 7 * 1024 * 1024;
export const EXCHANGE_HISTORY_BYTES = 8 * 1024 * 1024;
export const EXCHANGE_REQUEST_BYTES = 10_000_000;
export const LARGE_EXPORT_REQUEST_BYTES = 13_000_000;
export const LARGE_PAIR_REQUEST_BYTES = 25_000_000;
// One new body per revision can span the complete 1,024-row window. Bound
// descriptor overhead separately so a full single-work export still fits
// its reconstruction route. Only the installed trigger grants this capacity.
export const HISTORY_FILES = 1_024;
export const LEGACY_HISTORY_FILES = 16;
export type FileInventory = { fileHistoryLimit?: typeof HISTORY_FILES | typeof LEGACY_HISTORY_FILES };
// Only the versioned reconstruction route uses this bound; ordinary requests stay unchanged.
export const FILE_EXPORT_REQUEST_BYTES = 3_000_000;
export interface FileEntry { name:string; role:"report"|"source"|"results"|"other"; bytes:number; digest:string }
export interface FileBody { digest:string; bytes:number; data:string }
export const digestBytes=(bytes:Uint8Array)=>"sha256:"+createHash("sha256").update(bytes).digest("hex");
export function validFileName(name: unknown): name is string {
  return typeof name === "string" && !!name.trim() && Buffer.byteLength(name) <= 160 && name.isWellFormed() &&
    !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069/\\]/u.test(name) && name !== "." && name !== "..";
}
function nameRole(value:Record<string,any>) {
  if (!validFileName(value.name) || !["report","source","results","other"].includes(value.role)) fail("invalid_file_name_or_role");
}
export function decodeFile(data:unknown,max=FILE_LIMIT):Uint8Array {
  if(typeof data!=="string" || data.length>Math.ceil(max/3)*4)fail("file_bytes_exceeded");
  // Buffer's decoder alone accepts corrupt/truncated encodings. Roundtrip is strict, including padding.
  const bytes=Buffer.from(data,"base64");
  if(bytes.toString("base64")!==data)fail("invalid_file_encoding");
  if(bytes.byteLength>max)fail("file_bytes_exceeded");
  return bytes;
}
export function fileManifest(value:unknown,exchange=false):FileEntry[] {
  if(!Array.isArray(value) || value.length>FILE_COUNT)fail("file_count_exceeded");
  const names=new Set();let total=0;
  for(const file of value){
    exact(file,"name,role,bytes,digest");nameRole(file);
    if(names.has(file.name))fail("duplicate_file_name");names.add(file.name);
    if(!Number.isSafeInteger(file.bytes)||file.bytes<0||file.bytes>(exchange?EXCHANGE_FILE_BYTES:FILE_LIMIT)||!FINGERPRINT.test(file.digest))fail("invalid_file_identity");
    total+=file.bytes;
  }
  if(total>(exchange?EXCHANGE_SELECTION_BYTES:SELECTION_BYTES))fail("file_selection_bytes_exceeded");
  return value as FileEntry[];
}
export function selectedFiles(payload:Payload,input:unknown,previous?:Revision,exchange=false):{payload:Payload;bodies:FileBody[]} {
  if(input===undefined){if(previous?.files!==undefined)fail("explicit_file_selection_required");return {payload,bodies:[]};}
  if(!Array.isArray(input)||input.length>FILE_COUNT)fail("file_count_exceeded");
  const bodies=new Map<string,FileBody>();
  const files=input.map(value=>{
    if(value && typeof value==="object" && "data" in value){
      exact(value,"name,role,data");nameRole(value);
      const bytes=decodeFile(value.data,exchange?EXCHANGE_FILE_BYTES:FILE_LIMIT),digest=digestBytes(bytes);
      bodies.set(digest,{digest,bytes:bytes.length,data:value.data});
      return {name:value.name,role:value.role,bytes:bytes.length,digest};
    }
    fileManifest([value]);
    // A retained selection is bound to the reviewed predecessor, not an arbitrary foreign hash.
    if(!previous?.files?.some(f=>canonical(f)===canonical(value)))fail("file_not_in_saved_selection");
    return value as FileEntry;
  });
  const manifest=fileManifest(files,exchange);
  // Empty file selection on a legacy work does not change its format or fingerprint.
  const result=manifest.length || previous?.files!==undefined?{...payload,files:manifest}:payload;
  if(previous?.relations?.file_materials!==undefined && result.relations)result.relations={...result.relations,file_materials:manifest.map(file=>
    previous.relations!.file_materials!.find(m=>canonical(m.file)===canonical(file))??{file,kind:"authored",from:null})};
  return {payload:result,bodies:[...bodies.values()]};
}
export function revisionFiles(r: Revision): FileEntry[] {
  return [...(r.files ?? []), ...(r.exchange?.artifacts.map(a => a.file) ?? [])];
}
export function historyFileUsage(chain:Revision[],limit:number=HISTORY_FILES) {
  const result=new Map<string,number>();
  for(const r of chain)for(const f of revisionFiles(r)){
    if(result.has(f.digest)&&result.get(f.digest)!==f.bytes)fail("file_identity_conflict");
    result.set(f.digest,f.bytes);
  }
  if(result.size>limit)fail("file_history_count_exceeded");
  const bytes=[...result.values()].reduce((a,b)=>a+b,0);
  const byteLimit=chain.some(r=>r.exchange)?EXCHANGE_HISTORY_BYTES:HISTORY_BYTES;
  if(bytes>byteLimit)fail("file_history_bytes_exceeded");
  return {contents:result,bytes,byteLimit};
}
export function historyFiles(chain:Revision[],limit?:number):Map<string,number> {
  return historyFileUsage(chain,limit).contents;
}
export function verifiedBodies(chain:Revision[],value:unknown):FileBody[] {
  const expected=historyFiles(chain);
  if(!Array.isArray(value)||value.length!==expected.size)fail("file_membership_integrity",409);
  const seen=new Set();
  for(const f of value){
    exact(f,"digest,bytes,data");
    if(seen.has(f.digest)||expected.get(f.digest)!==f.bytes)fail("file_membership_integrity",409);
    const bytes=decodeFile(f.data,EXCHANGE_FILE_BYTES);
    if(bytes.length!==f.bytes||digestBytes(bytes)!==f.digest)fail("file_content_integrity",409);
    seen.add(f.digest);
  }
  return [...value].sort((a,b)=>a.digest<b.digest?-1:a.digest>b.digest?1:0);
}
function exportIdentity(chain:Revision[]) {
  const files=historyFiles(chain);
  if(chain.some(r=>r.continuation?.handoff))return {format:HANDOFF_EXPORT,compatibility:HANDOFF_COMPATIBILITY};
  if(chain.some(r=>r.format===CONTRIBUTION_FORMAT))return {format:CONTRIBUTION_EXPORT,compatibility:CONTRIBUTION_COMPATIBILITY};
  if(chain.some(r=>r.continuation))return {format:CONTINUATION_EXPORT,compatibility:CONTINUATION_COMPATIBILITY};
  if(chain.some(r=>r.return_reassessment))return {format:REASSESSMENT_EXPORT,compatibility:REASSESSMENT_COMPATIBILITY};
  if(chain.some(r=>r.format===PARTICIPATION_FORMAT))return {format:PARTICIPATION_EXPORT,compatibility:PARTICIPATION_COMPATIBILITY};
  if(chain.some(r=>r.return_use))return {format:USE_EXPORT,compatibility:USE_COMPATIBILITY};
  if(chain.some(r=>r.format===LARGE_FORMAT) || [...files.values()].reduce((a,b)=>a+b,0)>HISTORY_BYTES)
    return {format:LARGE_EXPORT,compatibility:LARGE_COMPATIBILITY};
  if(chain.some(r=>r.exchange))return {format:EXCHANGE_EXPORT,compatibility:EXCHANGE_COMPATIBILITY};
  if(chain.some(r=>r.format===FILE_RELATION_FORMAT))return {format:FILE_RELATION_EXPORT_FORMAT,compatibility:FILE_RELATION_COMPATIBILITY};
  return {format:FILE_EXPORT_FORMAT,compatibility:FILE_COMPATIBILITY};
}
export function exportFiles(chain:Revision[],bodies:FileBody[]) {
  const content={...exportIdentity(chain),schema:1,revisions:chain,files:verifiedBodies(chain,bodies)};
  return {...content,fingerprint:hash(canonical(content))};
}
export function validateFileExport(scope:Scope,value:unknown) {
  exact(value,"format,schema,compatibility,revisions,files,fingerprint");
  if(value.schema!==1||![HANDOFF_EXPORT,CONTRIBUTION_EXPORT,CONTINUATION_EXPORT,FILE_EXPORT_FORMAT,FILE_RELATION_EXPORT_FORMAT,EXCHANGE_EXPORT,LARGE_EXPORT,USE_EXPORT,PARTICIPATION_EXPORT,REASSESSMENT_EXPORT].includes(value.format))fail("incompatible_format",409);
  if(!Array.isArray(value.revisions)||!value.revisions.length)fail("invalid_export");
  const {fingerprint,...content}=value;
  if(hash(canonical(content))!==fingerprint)fail("export_integrity",409);
  const chain=validateChain(scope,value.revisions[0]?.work_id,value.revisions);
  const identity=exportIdentity(chain);
  if(!chain.some(r=>r.files!==undefined)||identity.format!==value.format||identity.compatibility!==value.compatibility)fail("incompatible_format",409);
  const bodies=verifiedBodies(chain,value.files);
  if(bodies.some((f,i)=>f.digest!==value.files[i].digest))fail("export_integrity",409);
  return {chain,bodies};
}
