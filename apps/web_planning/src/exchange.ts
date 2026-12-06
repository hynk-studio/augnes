import { contributor, type Contributor } from "./participation-contract";
import { decisionView } from "./return-use";
import { currentUse } from "./return-reassessment";
import { boundedText, canonical, exact, fail, headBinding, reference, workRef, type Revision, type WorkRef } from "./contract";
import { FILE_LIMIT, SELECTION_BYTES, fileManifest, type FileEntry } from "./files";

export const EXCHANGE_FORMAT = "web_planning_revision.v0.5";
export const EXCHANGE_COMPATIBILITY = "web-planning/5";
export const EXCHANGE_EXPORT = "web_planning_export.v0.5";

export const LARGE_FORMAT = "web_planning_revision.v0.6";
export const LARGE_EXPORT = "web_planning_export.v0.6";
export const LARGE_COMPATIBILITY = "web-planning/6";
export function largeExchange(event:Exchange) {
  return event.artifacts.some(a=>a.file.bytes>FILE_LIMIT) || event.artifacts.reduce((n,a)=>n+a.file.bytes,0)>SELECTION_BYTES;
}
export interface ExchangeFile { file: FileEntry; media_type: string | null }
export interface Exchange {
  kind: "request" | "return";
  contributor?: Contributor;
  basis: WorkRef | null;
  message: string;
  next_action: string;
  artifacts: ExchangeFile[];
}

export function mediaType(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > 127 || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(value)) fail("invalid_media_type");
  return value;
}

export function exchangeRecord(value: unknown): Exchange {
  exact(value, "kind,basis,message,next_action,artifacts"+(value && typeof value === "object" && "contributor" in value?",contributor":""));
  if("contributor" in value){if(value.kind!=="return")fail("invalid_contributor");contributor(value.contributor);}
  if (!["request", "return"].includes(value.kind)) fail("invalid_exchange");
  if (boundedText(value.message, true) !== value.message || boundedText(value.next_action, value.kind === "return") !== value.next_action) fail("invalid_exchange_text");
  if (!Array.isArray(value.artifacts) || !value.artifacts.length) fail("exchange_file_required");
  fileManifest(value.artifacts.map(item => {
    exact(item, "file,media_type");
    mediaType(item.media_type);
    return item.file;
  }),true);
  if (value.kind === "request") {
    if (value.basis !== null) fail("invalid_source_binding");
  } else workRef(value.basis);
  return value as Exchange;
}

export function validateExchange(value: unknown, prior: Revision[]): Exchange {
  const record = exchangeRecord(value);
  if (!prior.length) fail("invalid_exchange");
  if (record.basis) {
    const basis = record.basis;
    const source = prior[basis.revision - 1];
    if (source?.exchange?.kind !== "request" || canonical(reference(source)) !== canonical(basis)) fail("exchange_request_unavailable", 409);
    if (prior.some(r => r.exchange?.basis?.fingerprint === basis.fingerprint)) fail("exchange_already_answered", 409);
  }
  return record;
}

export function exchangeView(revision: Revision) {
  const { kind, basis, message, next_action, artifacts } = revision.exchange!;
  const ref = reference(revision);
  const files = artifacts.map(({ file, media_type }, i) => ({
    ...file, media_type,
    download: `/api/work/${ref.work_id}/exchange-files/${ref.revision}/${ref.fingerprint.slice(7)}/${i}`
  }));
  return { ref, ...(revision.exchange!.contributor?{contributor:revision.exchange!.contributor}:{}), expected:{revision:revision.revision-1,fingerprint:revision.predecessor}, request_key: revision.request_key, kind, basis, message, next_action, files };
}

// Callers supply only revisions attributable to the authenticated owner or grant.
// The manifest describes a committed record; this read does not open its files.
export function fileReturnStatus(workId: string, key: string, permitted: readonly Revision[]) {
  const saved = permitted.find(r => r.work_id === workId && r.request_key === key);
  const operation = { work_id: workId, request_key: key };
  if (!saved || saved.exchange?.kind !== "return") return { ...operation, outcome: "unknown" };
  const artifacts = saved.exchange.artifacts.map(({file, media_type}) => ({
    name: file.name, bytes: file.bytes, digest: file.digest, media_type
  }));
  return { ...operation, outcome: "saved", ref: reference(saved), artifacts };
}

export function exchangeList(chain: Revision[]) {
  const head = chain.at(-1);
  if (!head) fail("work_not_found", 404);
  const items = chain.filter(r => r.exchange).map(exchangeView);
  return { task: head.definition.goal, work_id: head.work_id, head: headBinding(head), items,
    decisions:chain.filter(r=>r.return_use).map(r=>({...decisionView(r),...(r.return_use!.output?{current:currentUse(chain,r)}:{})})) };
}
