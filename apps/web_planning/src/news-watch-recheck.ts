import { editorIdentity, type Access } from './access';
import { canonical, fail, FINGERPRINT, reference, type Revision } from './contract';
import { downloadFile, headsCurrent, readWork } from './store';
import { apiSamplePair } from './news-watch-api-sample';
import { reviewNewsWatchEditions } from './news-watch-sentence-review';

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
// Verify every selected statement against the catalog for this operation.
// Never project the editor's wording or uploaded evidence into a request.
function readReport(bytes:Uint8Array, chain:Revision[], kind:'support'|'payroll') {
  const head = chain.at(-1)!;
  try {
    const report = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const {comparison,article,decisions} = report;
    const id = comparison.id;
    if (kind === 'support' ? id !== apiSamplePair.id : id !== 'bls-correction' && id !== 'bls-routine') invalid();
    const fixed = reviewNewsWatchEditions(id);
    if (report.format !== 'augnes_news_watch_sentence_review.v1' ||
        comparison.label !== fixed.label || comparison.provenance !== fixed.provenance ||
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
      return {claim,line:Number(row.line)};
    });
    const current = head.files?.find(f => f.name === article.name && f.role === 'report');
    return {comparison_id:fixed.id,selected,article_matches:current?.digest === article.after_sha256};
  } catch { return invalid(); }
}

async function savedReview(access:Access, work:string, revision:number, fingerprint:string,
                           index:number, kind:'support'|'payroll') {
  editorIdentity(access);
  const chain = await readWork(access,work);
  const head = chain.at(-1);
  if (!head || head.revision !== revision || head.fingerprint !== fingerprint) fail('refresh_required',409);
  const file = head.files?.[index];
  if (!file || file.role !== 'report' || file.name !== 'news-watch-review-'+file.digest.slice(7)+'.json') invalid();
  const {bytes} = await downloadFile(access,head,index);
  return {ref:reference(head),report_digest:file.digest,...readReport(bytes,chain,kind)};
}

export async function recheckSavedReview(access:Access, work:string, revision:number, fingerprint:string,
                                         index:number, check?:CheckShares) {
  const {ref,report_digest,selected,article_matches} = await savedReview(access,work,revision,fingerprint,index,'support');
  const results = check && selected.some(c => c.claim.id !== 'support-volume') ? await check(access) : null;
  if (!await headsCurrent(access,ref,ref)) fail('refresh_required',409);
  const shares = results?.() ?? paused('unlinked');
  const counts:Reuse = {state:'counts_unknown',action:'keep_open',later:false};
  const claims = selected.map(({claim:{id},line}) => ({id,line,...(
    id === 'support-headline' ? shares.sample : id === 'support-topics' ? shares.topics : counts
  )}));
  return {revision,fingerprint,report_digest,article_matches,claims};
}

// The surrounding reference belongs to the owner. Only the packet is
// intended for a file request. It contains no project or decision data.
export async function previewPayrollEvidence(access:Access, work:string, revision:number, fingerprint:string,
                                             index:number, claimId:string) {
  const {ref,report_digest,comparison_id,selected,article_matches} =
    await savedReview(access,work,revision,fingerprint,index,'payroll');
  const claim = selected.find(row => row.claim.id === claimId)?.claim;
  if (!claim) invalid();
  const historical = claim.id === 'historical';
  const packet = {
    format:'augnes_news_watch_evidence.v1',comparison_id,claim_id:claim.id,
    question: historical
      ? 'Does the cited first release support this historical attribution?'
      : 'Does the later BLS table support the earlier statement at its stated precision and scope?',
    next_action: historical
      ? 'Check the two cited levels in the original printing. Return the calculation and the table location.'
      : 'Check the cited levels within each edition. Return your calculation and wording, or identify any missing evidence.',
    statement:claim.before,evidence:claim.evidence,
  };
  if (!await headsCurrent(access,ref,ref)) fail('refresh_required',409);
  return {revision,fingerprint,report_digest,article_matches,packet};
}
