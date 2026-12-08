import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {EVIDENCE_REVIEW_FORMAT, validateEvidenceReview} from '../apps/web_planning/src/evidence-review-contract.mjs';

const src = new URL('../apps/web_planning/src/', import.meta.url);
const code = await readFile(new URL('agentic-review-data.js.txt', src));
const {calculateFits, compareClaims, matchesComparison, nextQuestion, recheckWhen, sameMeasurements, sourceHash, study, sha256}
  = await import('data:text/javascript;base64,' + code.toString('base64'));
const bytes = await readFile(new URL('agentic-review-data.csv.txt', src));
assert.equal(await sha256(bytes), 'f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93');
const packet = await calculateFits(bytes);
assert.deepEqual(packet.rows.map(row => [row.id,row.n,row.slope]), [
  ['all-birds',342,-191.64],['recorded-sex',333,-193.01],
  ['adelie-female',73,113.39],['adelie-male',73,54.31],
  ['chinstrap-female',34,142.95],['chinstrap-male',34,164.31],
  ['gentoo-female',58,193.82],['gentoo-male',61,107.11],
]);
assert(packet.rows.every(row => row.unit === 'g/mm'));
const previousEdition = Buffer.from(bytes);
previousEdition[previousEdition.indexOf('3750')] = '9'.charCodeAt(0);
await assert.rejects(calculateFits(previousEdition), /differs from the published edition/);

const claims = compareClaims(packet);
assert.equal(claims[0].disposition, 'retain');
assert.equal(claims[0].before, claims[0].after);
assert.equal(claims[1].disposition, 'revise');
assert.match(claims[1].after, /same 333 birds/);
const response = {claims:claims.map(claim => ({id:claim.id,assessment:claim.disposition,evidence:[...claim.evidence_ids]}))};
assert(matchesComparison(response,claims));
for (const change of [
  r => r.claims.pop(),
  r => r.claims.reverse()[0].assessment = 'retain',
  r => r.claims[0].evidence[0] = 'not-a-measurement',
  r => r.claims[1].evidence[0] = r.claims[1].evidence[1],
  r => r.claims[0].evidence = r.claims[1].evidence,
  r => r.claims[0].id = r.claims[1].id,
]) {
  const invalid = structuredClone(response);
  change(invalid);
  assert.equal(matchesComparison(invalid, claims), false);
}
assert.equal(matchesComparison('Trust the reviewer', claims), false);
const file = {format:EVIDENCE_REVIEW_FORMAT,study,method:'augnes_review',
  source:{revision:'8957207b78d6ccd1b4654a9dd9c9041b657478ab',sha256:sourceHash},unit:'g/mm',
  evidence:packet.rows.map(({id,n,slope}) => ({id,n,slope})),claims,
  reviewer:null,next_question:nextQuestion,recheck_when:recheckWhen};
assert.equal(validateEvidenceReview(file),file);
assert(sameMeasurements(file,packet));
assert.equal(sameMeasurements({...file,evidence:[{id:'recorded-sex',n:342,slope:-193.01}]}, packet),false);
assert.equal(sameMeasurements({...file,evidence:[{id:'unknown',n:333,slope:-193.01}]}, packet),false);
assert.equal(sameMeasurements({...file,unit:'kg/mm'},packet),false);
assert.equal(validateEvidenceReview({...file,claims:[claims[1]]}).claims.length, 1);
console.log('Public study: pinned CSV, eight calculated fits, two grounded claims, six invalid recommendations and portable handoff accepted.');
