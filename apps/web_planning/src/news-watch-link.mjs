const schema = 'augnes.news-watch.link-review.v1';
const fields = ['schema', 'status', 'asOf', 'from', 'to', 'type', 'source', 'locator', 'reason'];
export const invalid = error => ({schema, status:'invalid', error});

// Check the envelope against the same frozen collection as the public page.
// Candidate text is untrusted. Only a reviewer can assess the actual passage.
export function validateNewsLink(text, graph) {
  let candidate;
  try { candidate = JSON.parse(text); }
  catch { return invalid('invalid_json'); }
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate) ||
      Object.keys(candidate).length !== fields.length ||
      !fields.every(k => Object.hasOwn(candidate, k) && typeof candidate[k] === 'string')) {
    return invalid('invalid_fields');
  }
  // JSON.parse keeps the last duplicate. In this flat string-only format
  // every key has exactly one value, even when they contain escaped quotes.
  if (text.match(/"(?:[^"\\]|\\.)*"/g).length !== fields.length * 2) return invalid('duplicate_field');
  if (candidate.schema !== 'augnes.news-watch.link-proposal.v1') return invalid('wrong_schema');
  if (candidate.status !== 'pending') return invalid('not_pending');
  if (candidate.asOf !== graph.asOf) return invalid('wrong_snapshot');
  if (!graph.edges.some(e => e.type === candidate.type)) return invalid('unknown_type');
  const from = graph.nodes.find(n => n.id === candidate.from);
  const to = graph.nodes.find(n => n.id === candidate.to);
  if (!from || !to) return invalid('unknown_record');
  if (from === to) return invalid('self_link');
  if (from.date > to.date) return invalid('reverse_chronology');
  if (candidate.source !== to.url) return invalid('wrong_target_url');
  if (graph.edges.some(e => (e.from === from.id && e.to === to.id) ||
                            (e.to === from.id && e.from === to.id))) return invalid('already_linked');
  for (const [key, limit] of [['locator', 300], ['reason', 1500]]) {
    const value = candidate[key];
    if (!value.trim() || value.length > limit || !value.isWellFormed()) return invalid('invalid_' + key);
  }
  const overlap = graph.overlap.filter(g => g.members.includes(from.id) || g.members.includes(to.id));
  return {
    schema, status:'needs_human_review', candidate, from, to,
    sameDay:from.date === to.date, overlap,
    review:'Check the target passage, direction, version, relationship type and shared claims before any editorial decision.',
  };
}
