import { publishAfterReturn } from './return-publication';
import type { Contributor } from "./participation-contract";
import { binding, boundedText, exact, fail, headBinding, makeRevision, Refusal, sameBinding, UUID, type Payload } from "./contract";
import { exchangeView, mediaType, validateExchange, type Exchange } from "./exchange";
import { FILE_COUNT, historyFiles, selectedFiles } from "./files";
import { append, downloadFile, readWork, requestRevision, type Store } from "./store";

export type ExchangeResolution = boolean | 'check_capacity';

// Both operations use the same caller-held request and the same D1 CAS as an ordinary save.
export async function writeExchange(store: Store, workId: string, input: Record<string, unknown>, resolve: ExchangeResolution, attribution?:Contributor) {
  exact(input, "workspace_id,project_id,expected,request_key,kind,basis,message,next_action,files");
  const expected = binding(input.expected);
  if (typeof input.request_key !== "string" || !UUID.test(input.request_key)) fail("invalid_request_key");
  if (!Array.isArray(input.files) || !input.files.length || input.files.length > FILE_COUNT) fail("exchange_file_count");
  const incoming = input.files;
  const types: (string | null)[] = [];
  const uploads = incoming.map(item => {
    exact(item, "name,media_type,bytes,digest,data");
    types.push(mediaType(item.media_type));
    return { name: item.name, role: input.kind === "return" ? "results" : "source", data: item.data };
  });
  const chain = await readWork(store, workId);
  const base = chain[expected.revision - 1];
  if (!base || !sameBinding(headBinding(base), expected)) fail("refresh_required", 409);
  const { payload: selection, bodies } = selectedFiles({ definition: base.definition, sources: [] }, uploads, undefined, true);
  if (selection.files!.some((file, i) => file.bytes !== incoming[i].bytes || file.digest !== incoming[i].digest))
    fail("exchange_upload_integrity", 422);
  const event: Exchange = validateExchange({
    ...(attribution?{contributor:attribution}:{}),kind: input.kind, basis: input.basis, message: boundedText(input.message, true), next_action: boundedText(input.next_action),
    artifacts: selection.files!.map((file, i) => ({ file, media_type: types[i] }))
  }, chain.slice(0, expected.revision));
  const payload: Payload = { definition: base.definition, sources: base.sources, files: base.files ?? [], exchange: event };
  if (base.relations) payload.relations = base.relations;
  const next = makeRevision(store, workId, expected, input.request_key, payload, new Date().toISOString());
  const receipt_scope = { workspace_id: store.workspace_id, project_id: store.project_id, work_id: workId,
    request_key: input.request_key, grant_id: attribution?.grant_id ?? null };
  const recorded = await requestRevision(store, input.request_key);
  if (recorded && (recorded.work_id !== workId || recorded.request_fingerprint !== next.request_fingerprint)) fail("altered_replay", 409);
  if (!recorded && !resolve) {
    if (!sameBinding(expected, headBinding(chain.at(-1)))) fail("refresh_required", 409);
    historyFiles([...chain, next]);
    await append(store, chain, next, undefined, bodies);
  }
  const observed = await readWork(store, workId);
  const saved = observed.find(r => r.request_key === input.request_key);
  if (!saved) {
    if (!resolve) fail("conflict", 409);
    const head = headBinding(observed.at(-1));
    // The request key is unique on the retained D1 revision. Erasing the work
    // removes both and leaves a tombstone that rejects further writes.
    const lookup = { head, receipt_scope, replay_protection: "retained_work_revision" };
    const retry_allowed = sameBinding(expected, head);
    // Only the unchanged base and this validated candidate can prove the
    // pre-append refusal. Never infer it from an absent receipt or byte totals.
    if (resolve === 'check_capacity' && attribution && !attribution.project && !recorded && retry_allowed) {
      try { historyFiles([...observed, next]); }
      catch (error) {
        if (!(error instanceof Refusal) || error.code !== 'file_history_bytes_exceeded') throw error;
        return { ...lookup, outcome: "rejected" as const, reason: error.code, retry_allowed: false };
      }
    }
    return { ...lookup, outcome: "unknown" as const, retry_allowed };
  }
  if (saved.request_fingerprint !== next.request_fingerprint || !saved.exchange) fail("altered_replay", 409);
  for (let i = 0; i < saved.exchange!.artifacts.length; i++) await downloadFile(store, saved, i, true);
  // A missing release acknowledgement never turns an already committed file return into a failed return.
  // Its separate standing obligation can be reconciled using the original request.
  if(!resolve && saved.exchange.kind==="return") {
    try { await publishAfterReturn(store,observed,saved); } catch { /* An owner resume rechecks both ledgers. */ }
  }
  return { outcome: "saved" as const, receipt_scope, item: exchangeView(saved), head: headBinding(observed.at(-1)) };
}
