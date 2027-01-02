// Portable, untrusted review material. Validation gives no project or decision authority.
import {matchesPublishedHostReview} from './palmer-review-basis.mjs';
export const EVIDENCE_REVIEW_FORMAT = 'augnes_evidence_review.v1';
export const PERSONAL_EVIDENCE_REVIEW_FORMAT = 'augnes_evidence_review.v2';
export const MAX_EVIDENCE_REVIEW_BYTES = 32 * 1024;
const identifier = /^[a-z][a-z0-9_-]{0,63}$/;
const digest = /^[a-f0-9]{64}$/;
const revision = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const credentialLike = /(?:^|[/:@.])(?:sk-|otk_|tk-|gh[pousr]_|github_pat_|AIza[0-9A-Za-z_-]{12}|eyJ[0-9A-Za-z_-]{8,}\.|bearer[-_:])/i;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const encoder = new TextEncoder();
const attachmentPrefix = 'Augnes research review material v1\nSelected project revision: ';
const originalMarker = '\n\nOriginal research review (UTF-8 JSON)\n';

function requireField(condition, field) {
  if (!condition) throw new Error('Invalid research review: ' + field + '.');
}

function fields(value, required, optional = []) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && required.every(k => Object.hasOwn(value, k))
    && Object.keys(value).every(k => required.includes(k) || optional.includes(k));
}

function text(value, limit) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit
    && value.isWellFormed() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
}

function publicNetwork(value) {
  if (!text(value, 500)) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return (url.protocol === 'https:' || (url.protocol === 'http:' && loopback))
    && !url.username && !url.password && !url.search && !url.hash
    && url.href === value && identifier.test(url.pathname.split('/').at(-1));
}

function modelOrigin(value) {
  if (typeof value !== 'string' || value.length > 300) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return url.origin === value && !credentialLike.test(url.hostname)
    && (url.protocol === 'https:' || (url.protocol === 'http:' && loopback));
}

function personalInference(value) {
  return fields(value, ['kind','model','origin']) && ['direct','otari'].includes(value.kind)
    && typeof value.model === 'string' && /^[A-Za-z0-9@][A-Za-z0-9._:/@-]{0,127}$/.test(value.model)
    && !value.model.includes('//') && !/(?:^|\/)\.{1,2}(?:\/|$)/.test(value.model) && !credentialLike.test(value.model)
    && modelOrigin(value.origin);
}

export function personalReviewInference({kind,model,origin}) {
  const record = {kind,model,origin};
  requireField(personalInference(record), 'personal model connection');
  return record;
}

export function validateEvidenceReview(value) {
  const personal = value?.format === PERSONAL_EVIDENCE_REVIEW_FORMAT;
  requireField(fields(value, ['format','study','method','source','evidence','unit','claims','reviewer','next_question','recheck_when'],
    personal ? ['method_revision','inference'] : ['method_revision']) && (personal || value.format === EVIDENCE_REVIEW_FORMAT), 'format or fields');
  if (personal && value.inference?.kind === 'host') {
    requireField(matchesPublishedHostReview(value), 'published Palmer host review');
  } else if (personal) requireField(value.reviewer !== null && personalInference(value.inference), 'personal model connection');
  requireField(typeof value.study === 'string' && /^\/research\/[a-z][a-z0-9-]{0,95}$/.test(value.study)
    && typeof value.method === 'string' && identifier.test(value.method)
    && (value.method_revision === undefined || (typeof value.method_revision === 'string' && revision.test(value.method_revision))), 'study or method');
  requireField(fields(value.source, ['revision','sha256']) && typeof value.source.revision === 'string'
    && revision.test(value.source.revision) && typeof value.source.sha256 === 'string' && digest.test(value.source.sha256), 'source revision or SHA-256');
  requireField(value.reviewer === null || (fields(value.reviewer, ['network'], ['sha256'])
    && publicNetwork(value.reviewer.network) && (value.reviewer.sha256 === undefined
      || (typeof value.reviewer.sha256 === 'string' && digest.test(value.reviewer.sha256)))), 'reviewer');
  requireField(Array.isArray(value.evidence) && value.evidence.length > 0 && value.evidence.length <= 32, 'evidence count');
  const evidenceIds = new Set();
  for (const row of value.evidence) {
    const measured = fields(row, ['id','n','slope']) && Number.isSafeInteger(row.n) && row.n > 0 && Number.isFinite(row.slope);
    const described = fields(row, ['id','result']) && text(row.result, 1000);
    requireField((measured || described) && typeof row.id === 'string' && identifier.test(row.id)
      && !evidenceIds.has(row.id), 'evidence row');
    if (measured) requireField(text(value.unit, 80), 'measurement unit');
    evidenceIds.add(row.id);
  }
  requireField(value.unit === '' || text(value.unit, 80), 'unit');
  requireField(Array.isArray(value.claims) && value.claims.length > 0 && value.claims.length <= 8, 'claims count');
  const claimIds = new Set();
  for (const claim of value.claims) {
    requireField(fields(claim, ['id','before','after','disposition','evidence_ids'])
      && typeof claim.id === 'string' && identifier.test(claim.id) && !claimIds.has(claim.id)
      && text(claim.before, 2000) && text(claim.after, 2000), 'claim');
    requireField(claim.disposition === (claim.before === claim.after ? 'retain' : 'revise'), 'claim disposition');
    requireField(Array.isArray(claim.evidence_ids) && claim.evidence_ids.length > 0
      && claim.evidence_ids.length <= evidenceIds.size && new Set(claim.evidence_ids).size === claim.evidence_ids.length
      && claim.evidence_ids.every(id => evidenceIds.has(id)), 'claim evidence references');
    claimIds.add(claim.id);
  }
  requireField(text(value.next_question, 1000) && text(value.recheck_when, 1000), 'next question or recheck condition');
  requireField(encoder.encode(JSON.stringify(value)).byteLength <= MAX_EVIDENCE_REVIEW_BYTES, 'size');
  return value;
}

// Receipts for this attachment remain the owning work's normal save and export.
// Keep the original JSON bytes after the header, including line endings.
async function digestHex(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte => byte.toString(16).padStart(2,'0')).join('');
}

// The optional loader takes no file or project data. Only a Palmer handoff
// needs the study's published measurements and its exact decision verifier.
export async function prepareProjectReview(bytes, basis, loadPalmer) {
  requireField(bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= MAX_EVIDENCE_REVIEW_BYTES, 'file size');
  requireField(fields(basis, ['workspace_id','project_id','work_id','revision','fingerprint'])
    && [basis.workspace_id,basis.project_id,basis.work_id].every(id => typeof id === 'string' && uuid.test(id))
    && Number.isSafeInteger(basis.revision) && basis.revision > 0 && typeof basis.fingerprint === 'string'
    && /^sha256:[a-f0-9]{64}$/.test(basis.fingerprint), 'selected project revision');
  let raw, parsed;
  try {
    raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    parsed = JSON.parse(raw);
  } catch { throw new Error('Invalid research review: expected a UTF-8 JSON document.'); }
  const handoff = parsed?.format === 'augnes_palmer_followup.v1';
  const review = validateEvidenceReview(handoff ? parsed.original : parsed);
  const hash = await digestHex(bytes);
  let followup;
  if (handoff) {
    requireField(typeof loadPalmer === 'function', 'Palmer follow-up verification unavailable');
    const {verifyHandoff,packet,run} = await loadPalmer();
    try {
      const {decision,reviewer,result} = await verifyHandoff(parsed,packet,run);
      followup = {decision,rows:result.rows,reviewer,raw};
    } catch {
      throw new Error('Invalid research review: the follow-up does not match the original review and the recalculated evidence.');
    }
  }
  const bound = handoff || (review.method === 'host_review' && review.inference?.kind === 'host');
  const selected = bound ? {workspace_id:basis.workspace_id,project_id:basis.project_id,work_id:basis.work_id,
    revision:basis.revision,fingerprint:basis.fingerprint} : basis;
  const header = attachmentPrefix + JSON.stringify(selected) + '\nOriginal review SHA-256: ' + hash
    + '\nApplicability: awaiting project review' + originalMarker;
  const text = header + raw;
  // Identical host results and handoffs can be reconsidered on later revisions.
  const fileHash = bound ? await digestHex(encoder.encode(text)) : hash;
  return { review, ...(handoff ? {followup} : {}), basis:selected, name: 'research-review-' + fileHash + '.txt', text };
}

// The caller first verifies the retained work-file descriptor. Rebuild the
// portable document's own header and digest before presenting it as a review.
export async function readProjectReview(name, stored, loadPalmer) {
  requireField(typeof stored === 'string' && stored.length <= MAX_EVIDENCE_REVIEW_BYTES + 1024
    && stored.startsWith(attachmentPrefix), 'saved attachment');
  const end = stored.indexOf('\n', attachmentPrefix.length);
  const marker = stored.indexOf(originalMarker, end);
  requireField(end > attachmentPrefix.length && marker > end, 'saved attachment');
  let basis;
  try { basis = JSON.parse(stored.slice(attachmentPrefix.length, end)); }
  catch { throw new Error('Invalid research review: saved project revision.'); }
  const original = encoder.encode(stored.slice(marker + originalMarker.length));
  const prepared = await prepareProjectReview(original, basis, loadPalmer);
  requireField(prepared.name === name && prepared.text === stored, 'saved attachment identity');
  return prepared;
}
