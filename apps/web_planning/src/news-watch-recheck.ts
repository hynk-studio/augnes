import { editorIdentity, type Access } from './access';
import { canonical, fail, FINGERPRINT, reference, type Revision } from './contract';
import { downloadFile, headsCurrent, readWork } from './store';
import { reviewApiSample } from './news-watch-api-sample';

export type Reuse = {
  state:'current'|'corrected'|'hold'|'withdrawn'|'unknown'|'unavailable'|'expired'|'unlinked'|'scope_changed'|'counts_unknown';
  action:'retain'|'review'|'update_citation'|'pause'|'keep_open';
  later:boolean;
};
export type ShareChecks = {sample:Reuse; topics:Reuse};
// Only the owner Worker can supply this projection. No private references
// are part of the report, URL or return value.
export type CheckShares = (access:Access) => Promise<() => ShareChecks>;
export function paused(state:Reuse['state']): ShareChecks {
  const result:Reuse = {state,action:'pause',later:false};
  return {sample:result,topics:result};
}

function invalid(): never { return fail('invalid_news_watch_review',422); }

// A report file is user-controlled even if its content digest is valid.
// Compare each selected statement and both rows to the fixed catalog. The
// same source records support two denominators but supply neither count.
function readReport(bytes:Uint8Array, chain:Revision[]) {
  const head = chain.at(-1)!;
  const fixed = reviewApiSample();
  try {
    const report = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const {comparison,article,decisions} = report;
    if (report.format !== 'augnes_news_watch_sentence_review.v1' ||
        comparison.id !== fixed.id || comparison.label !== fixed.label || comparison.provenance !== fixed.provenance ||
        article.name !== 'article.md' || !FINGERPRINT.test(article.before_sha256) || !FINGERPRINT.test(article.after_sha256) ||
        !Array.isArray(decisions) || !decisions.length || decisions.length > fixed.claims.length) invalid();
    if (article.base_revision === 0) {
      if (article.work_id !== null || article.base_fingerprint !== null) invalid();
    } else if (article.work_id !== head.work_id || !chain.some(r => r.revision < head.revision &&
               r.revision === article.base_revision && r.fingerprint === article.base_fingerprint)) invalid();
    const seen = new Set<string>();
    const selected = decisions.map(row => {
      const claim = fixed.claims.find(c => c.id === row.claim_id);
      if (!claim || seen.has(claim.id) || row.disposition !== claim.disposition ||
          row.earlier_statement !== claim.before || row.proposed !== claim.after || row.reason !== claim.reason ||
          canonical(row.evidence) !== canonical(claim.evidence) ||
          !Number.isSafeInteger(row.line) || row.line < 1 || typeof row.original !== 'string' || !row.original.trim() ||
          (row.match === 'exact' ? row.original !== claim.before : row.match !== 'editor_linked')) invalid();
      seen.add(claim.id);
      return {id:claim.id,line:Number(row.line)};
    });
    const current = head.files?.find(f => f.name === article.name && f.role === 'report');
    return {selected, article_matches:current?.digest === article.after_sha256};
  } catch { return invalid(); }
}

export async function recheckSavedReview(access:Access, work:string, revision:number, fingerprint:string,
                                         index:number, check?:CheckShares) {
  editorIdentity(access);
  const chain = await readWork(access,work);
  const head = chain.at(-1);
  if (!head || head.revision !== revision || head.fingerprint !== fingerprint) fail('refresh_required',409);
  const file = head.files?.[index];
  if (!file || file.role !== 'report' || file.name !== 'news-watch-review-'+file.digest.slice(7)+'.json') invalid();
  const {bytes} = await downloadFile(access,head,index);
  const {selected,article_matches} = readReport(bytes,chain);
  const results = check && selected.some(c => c.id !== 'support-volume') ? await check(access) : null;
  const ref = reference(head);
  if (!await headsCurrent(access,ref,ref)) fail('refresh_required',409);
  const shares = results?.() ?? paused('unlinked');
  const counts:Reuse = {state:'counts_unknown',action:'keep_open',later:false};
  const claims = selected.map(({id,line}) => ({id,line,...(
    id === 'support-headline' ? shares.sample : id === 'support-topics' ? shares.topics : counts
  )}));
  return {revision,fingerprint,report_digest:file.digest,article_matches,claims};
}
