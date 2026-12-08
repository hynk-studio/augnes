import {calculateFits} from './agentic-review-data.mjs';
import {buildPalmerHostReview,evidenceRecord,matchesPalmerRecord,publishedPalmerRows} from './palmer-review-basis.mjs';
export {buildPalmerHostReview} from './palmer-review-basis.mjs';

// Only the measured public inputs are released in this first step. The host supplies its own judgments.
export async function preparePalmerEvidence(csvBytes) {
  const {rows} = await calculateFits(csvBytes);
  if (!matchesPalmerRecord(rows,publishedPalmerRows())) throw new Error('The measured fits differ from the published Palmer method.');
  return evidenceRecord(rows);
}

// Each transport preserves the same review bytes and therefore the same attachment name.
export function serializePalmerHostReview(evidence, host, claims) {
  return JSON.stringify(buildPalmerHostReview(evidence,host,claims),null,2) + '\n';
}
