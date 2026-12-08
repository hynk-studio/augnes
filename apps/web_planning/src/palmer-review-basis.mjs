// Published Palmer edition and the eight rounded measurements bound to its OLS method.
// File readers can verify this public record without loading the CSV or contacting a host.
export const study = '/research/palmer-penguins';
export const sourceRevision = '8957207b78d6ccd1b4654a9dd9c9041b657478ab';
export const sourceHash = 'f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93';
export const localMethodRevision = 'palmer-ols.v1';
export const nextQuestion = 'Does the same pattern hold in a different region or survey year?';
export const recheckWhen = 'Recalculate the within-group slopes before extending this claim to a new survey period or a changed data edition.';
export const draftClaims = Object.freeze([
  Object.freeze({id:'pooled-trend', text:'Across the measured birds, deeper bills were associated with lower body mass.'}),
  Object.freeze({id:'within-group-trend', text:'This negative association also held within each species and sex group.'}),
]);

const measured = [
  ['all-birds','All measured birds',342,-191.64], ['recorded-sex','Birds with recorded sex',333,-193.01],
  ['adelie-female','Adélie · female',73,113.39], ['adelie-male','Adélie · male',73,54.31],
  ['chinstrap-female','Chinstrap · female',34,142.95], ['chinstrap-male','Chinstrap · male',34,164.31],
  ['gentoo-female','Gentoo · female',58,193.82], ['gentoo-male','Gentoo · male',61,107.11],
];

export function publishedPalmerRows() {
  return measured.map(([id,label,n,slope]) => ({id,label,n,slope,unit:'g/mm'}));
}

export function compareClaims(packet) {
  const [pooled, known, ...groups] = packet.rows;
  if (pooled.slope >= 0 || known.slope >= 0 || groups.length !== measured.length - 2 ||
      groups.some((row, index) => row.id !== measured[index + 2][0] || row.slope <= 0) ||
      groups.reduce((sum, row) => sum + row.n, 0) !== known.n) {
    throw new Error('The recalculated fits do not support the published comparison.');
  }
  return [
    {id:draftClaims[0].id, before:draftClaims[0].text, after:draftClaims[0].text,
      disposition:'retain', evidence_ids:[pooled.id,known.id]},
    {id:draftClaims[1].id, before:draftClaims[1].text,
      after:'Within each of the six species and sex groups in the same ' + known.n + ' birds, deeper bills were associated with higher body mass.',
      disposition:'revise', evidence_ids:groups.map(row => row.id)},
  ];
}

// Compare public JSON with a fixed, bounded expected shape. JSON object key order is immaterial.
export function matchesPalmerRecord(value, expected) {
  if (value === expected) return true;
  if (!value || !expected || typeof value !== 'object' || typeof expected !== 'object' ||
      Array.isArray(value) !== Array.isArray(expected) || (Array.isArray(expected) && value.length !== expected.length)) return false;
  const keys = Object.keys(expected);
  return Object.keys(value).length === keys.length && keys.every(key =>
    Object.hasOwn(value,key) && matchesPalmerRecord(value[key],expected[key]));
}

export function supportedReviewHost(host) {
  return ['codex','pi','chatgpt','other'].includes(host);
}

function hostReviewRecord(host, rows, claims) {
  return {
    format:'augnes_evidence_review.v2', study, method:'host_review', method_revision:localMethodRevision,
    source:{revision:sourceRevision,sha256:sourceHash},unit:'g/mm',evidence:rows.map(({id,n,slope}) => ({id,n,slope})),
    claims,reviewer:null,inference:{kind:'host',host},next_question:nextQuestion,recheck_when:recheckWhen,
  };
}

export function matchesPublishedHostReview(value) {
  const host = value?.inference?.host;
  if (!supportedReviewHost(host)) return false;
  const rows = publishedPalmerRows();
  return matchesPalmerRecord(value,hostReviewRecord(host,rows,compareClaims({rows})));
}

// Free-form model text is not used as an evidence citation or a saved claim.
export function matchesComparison(output, claims) {
  if (!Array.isArray(output?.claims) || output.claims.length !== claims.length) return false;
  return claims.every(claim => {
    const matches = output.claims.filter(item => item?.id === claim.id);
    if (matches.length !== 1) return false;
    const result = matches[0];
    return result.assessment === claim.disposition && Array.isArray(result.evidence) &&
      result.evidence.length === claim.evidence_ids.length &&
      claim.evidence_ids.every(id => result.evidence.includes(id));
  });
}

export function evidenceRecord(rows) {
  return {study,source:{revision:sourceRevision,sha256:sourceHash},method_revision:localMethodRevision,
    claims:draftClaims.map(claim => ({...claim})),rows,next_question:nextQuestion,recheck_when:recheckWhen};
}

// The caller supplies its configured host label separately from the host's two assessments.
// A portable draft contains canonical wording and observations, without a model or peer assertion.
export function buildPalmerHostReview(evidence, host, claims) {
  if (!supportedReviewHost(host)) throw new Error('Unsupported Palmer review host.');
  if (!matchesPalmerRecord(evidence,evidenceRecord(publishedPalmerRows()))) throw new Error('The Palmer evidence does not match the published edition.');
  const comparisons = compareClaims(evidence);
  if (!Array.isArray(claims) || claims.length !== comparisons.length ||
      !claims.every(claim => claim && typeof claim === 'object' && !Array.isArray(claim) && Object.keys(claim).length === 3 &&
        ['id','assessment','evidence'].every(key => Object.hasOwn(claim,key))) ||
      !matchesComparison({claims},comparisons)) {
    throw new Error('The host must assess both published claims and cite their matching measurements.');
  }
  return hostReviewRecord(host,evidence.rows,comparisons);
}
