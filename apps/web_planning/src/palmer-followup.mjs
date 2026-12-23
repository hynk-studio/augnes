import {compareClaims, localMethodRevision, matchesPalmerRecord, nextQuestion, recheckWhen,
  publishedPalmerRows, sourceHash, sourceRevision, study} from './palmer-review-basis.mjs';
import {validateEvidenceReview} from './evidence-review-contract.mjs';

export const followupFormat = 'augnes_palmer_followup.v1';
export const questions = [
  {id:'species-pairs', label:'Change the species mix', operation:'compare_pairs',
    claim:'Every pair of species has a negative pooled slope among the birds with recorded sex.',
    next:'Which differences between species contribute most to the change in slope?'},
  {id:'missing-labels', label:'Remove missing labels', operation:'reuse_pooled',
    claim:'The pooled slope is still negative after excluding birds with no recorded sex.',
    next:'How sensitive are the group estimates to the nine missing labels?'},
  {id:'new-region', label:'Move to another region', operation:'request_region',
    claim:'The negative pooled slope also holds in a region outside the Palmer survey.',
    next:'Obtain a comparable survey in the new region and check its sampling and measurement methods.'},
];

const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const evidence = rows => rows.map(({id,n,slope}) => ({id,n,slope}));

// Keep the general review reader permissive about recorded wording. Only an
// exact Palmer selection may supply the basis of a new demonstration.
export function supportsFollowup(review) {
  if (!review) return false;
  try { validateEvidenceReview(review); } catch { return false; }
  if (review.study !== study || review.source.revision !== sourceRevision || review.source.sha256 !== sourceHash ||
      review.unit !== 'g/mm' || review.next_question !== nextQuestion || review.recheck_when !== recheckWhen) return false;
  if (review.method !== 'host_review' || review.inference?.kind !== 'host') {
    if (review.method !== 'augnes_review' ||
        (review.reviewer ? !digest(review.method_revision) : review.method_revision !== localMethodRevision)) return false;
  }
  const rows = publishedPalmerRows();
  const claims = compareClaims({rows});
  return matchesPalmerRecord(review.evidence,evidence(rows)) &&
    review.claims.every(saved => matchesPalmerRecord(saved,claims.find(claim => saved.id === claim.id)));
}

export function checkOriginal(review,packet) {
  if (!supportsFollowup(review) || packet?.study !== study || packet.source_sha256 !== sourceHash ||
      !matchesPalmerRecord(evidence(packet.rows),review.evidence)) {
    throw new Error('The original review does not match the published Palmer comparison.');
  }
}

// All decisions are derived from a locally checked operation. A model can
// propose the route and judgment but cannot supply its own measured rows.
export function assess(question,result) {
  if (result.operation !== question.operation || result.study !== study || result.source_sha256 !== sourceHash)
    throw new Error('The evidence does not answer this question.');
  const {rows} = result;
  let assessment, finding;
  if (question.operation === 'compare_pairs') {
    const counter = rows.find(row => row.slope >= 0);
    if (rows.length !== 3 || !counter) throw new Error('The expected species comparison could not be reproduced.');
    assessment = 'revise';
    finding = counter.label + ', the pooled slope is ' + (counter.slope > 0 ? '+' : '') + counter.slope.toFixed(2) +
      ' g/mm for ' + counter.n + ' birds. This rules out the new claim about every pair. The original findings still stand.';
  } else if (question.operation === 'reuse_pooled') {
    if (rows.length !== 2 || rows.some(row => row.slope >= 0)) throw new Error('Recheck the two pooled measurements.');
    assessment = 'retain';
    finding = 'Both pooled slopes are negative. Dropping the nine birds without recorded sex does not reverse the sign.';
  } else {
    if (rows.length) throw new Error('This survey cannot supply measurements for the new region.');
    assessment = 'unresolved';
    finding = 'This survey contains no observations from the proposed region. Leave the claim open.';
  }
  return {id:question.id, claim:question.claim, operation:result.operation, rows:evidence(rows), unit:'g/mm',
    assessment, evidence_ids:rows.map(row => row.id), finding, next_question:question.next};
}

export function confirmProposal(output,decision) {
  const claim = output?.claims?.[0];
  if (!Array.isArray(claim?.evidence) || !matchesPalmerRecord(output,{claims:[{
    id:decision.id,assessment:decision.assessment,evidence:claim.evidence,
  }]}) ||
      !matchesPalmerRecord([...claim.evidence].sort(),[...decision.evidence_ids].sort())) {
    throw new Error('The judgment or its citations did not match the checked evidence.');
  }
}

export async function makeHandoff(original,decision,reviewer) {
  if (!supportsFollowup(original) || (reviewer !== null &&
      (!digest(reviewer?.method_revision) || !['personal','site'].includes(reviewer?.route)))) {
    throw new Error('Unknown follow-up basis.');
  }
  const bytes = new TextEncoder().encode(JSON.stringify(original));
  const hash = await crypto.subtle.digest('SHA-256',bytes);
  const original_sha256 = Array.from(new Uint8Array(hash),b => b.toString(16).padStart(2,'0')).join('');
  return {format:followupFormat,original,original_sha256,method:'palmer-scope.v1',
    reviewer:reviewer && {route:reviewer.route,method_revision:reviewer.method_revision},decision};
}

// Reconstruct the decision from the CSV, including the next check. Never
// authenticate an author's identity or a reported model run from a file.
export async function verifyHandoff(file,packet,run) {
  checkOriginal(file.original,packet);
  const question = questions.find(q => q.id === file.decision?.id);
  if (!question) throw new Error('Unknown follow-up question.');
  const result = await run({operation:question.operation});
  const decision = assess(question,result);
  const expected = await makeHandoff(file.original,decision,file.reviewer);
  if (!matchesPalmerRecord(file,expected)) throw new Error('The follow-up file does not match the recalculated decision.');
  return {question,result,decision,reviewer:expected.reviewer};
}
