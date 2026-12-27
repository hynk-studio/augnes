// Offline reference adapter. The owner of the asset pack retains the definitions.
import { createHash } from 'node:crypto';
import graph from '../apps/web_planning/src/news-watch-ai-history.json' with { type: 'json' };
import { validateNewsLink } from '../apps/web_planning/src/news-watch-link.mjs';

export const digest = data => 'sha256:' + createHash('sha256').update(JSON.stringify(data)).digest('hex');
export const archive = digest(graph);
export const records = new Map(graph.nodes.map(r => [r.id, r]));

export function calendarDate(s) {
  requireThat(typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, 'invalid source date');
  return s;
}

export function requireThat(value, message) {
  if (!value) throw new Error(message);
}

export function label(s, max = 300) {
  requireThat(typeof s === 'string' && s.trim() && s.length <= max &&
    s.isWellFormed() && !/[\x00-\x1f]/u.test(s), 'invalid text');
  return s;
}

export function fields(obj, names) {
  const keys = names.split(' ');
  requireThat(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k)), 'invalid fields: ' + names);
}

function entries(items, prefix) {
  const map = new Map();
  requireThat(Array.isArray(items) && items.length, 'missing asset group');
  for (const item of items) {
    requireThat(prefix.test(label(item.id, 32)) && !map.has(item.id) &&
      Number.isSafeInteger(item.revision) && item.revision > 0, 'invalid asset reference');
    map.set(item.id, item);
  }
  return map;
}

function checkRefs(ids, index) {
  requireThat(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length &&
    ids.every(id => index.has(id)), 'dangling or duplicate asset reference');
}

// Initial trust comes from an independent owner record. Digest the parsed pack
// as compact JSON, preserving member order. Never derive the expectation here.
export function bindAssets(pack, expected) {
  fields(expected, 'edition digest');
  const edition = label(pack.edition, 64);
  const fingerprint = digest(pack);
  requireThat(expected.edition === edition && expected.digest === fingerprint,
    'asset edition or digest mismatch');
  requireThat(pack.schema === 'augnes.news-watch.assets.preview.v1' &&
    pack.state === 'unpublished_candidate' && pack.graph.archive_digest === archive &&
    pack.graph.asOf === graph.asOf && pack.graph.schema === graph.schema, 'wrong asset or graph edition');
  const nodes = new Set(Object.keys(pack.sources));
  const nodeByURL = new Map();
  for (const id of nodes) {
    const item = records.get(id);
    requireThat(item && item.url === pack.sources[id].url &&
      item.date === pack.sources[id].source_date, 'source mismatch');
    const url = new URL(item.url).href;
    requireThat(!nodeByURL.has(url), 'ambiguous asset source');
    nodeByURL.set(url, id);
  }
  const claims = entries(pack.claims, /^CL\d+$/u);
  const checks = entries(pack.checks, /^C\d+$/u);
  const questions = entries(pack.questions, /^Q-[A-Z0-9-]+$/u);
  const refs = [];
  const ref = r => r.id + '@' + r.revision;
  for (const c of claims.values()) {
    requireThat(nodes.has(c.node) && label(c.locator, 500), 'missing claim evidence');
    refs.push({ ref:ref(c), nodes:[c.node], via:[] });
  }
  for (const c of checks.values()) {
    checkRefs(c.claim_refs, claims);
    checkRefs(c.context_nodes, nodes);
    requireThat(c.context_nodes.includes(c.anchor) && label(c.counterexample, 1500), 'invalid check');
    refs.push({ ref:ref(c), nodes:c.context_nodes, via:c.claim_refs.map(id => ref(claims.get(id))) });
  }
  for (const q of questions.values()) {
    checkRefs(q.check_refs, checks);
    requireThat(q.state === 'proposed' && q.locked_at === null && q.outcome === null &&
      nodes.has(q.anchor) && q.check_refs.every(id => checks.get(id).anchor === q.anchor),
    'questions are proposals only');
    refs.push({ ref:ref(q), nodes:[q.anchor], via:q.check_refs.map(id => ref(checks.get(id))) });
  }
  return { edition, digest:fingerprint, refs, nodeByURL };
}

export function affected(binding, nodes) {
  const selected = new Set(Array.isArray(nodes) ? nodes : [nodes]);
  const ids = new Set();
  // Walk forward in pack order. A shared check can lead to a question but
  // cannot pull in claims from an uncited sibling article.
  for (const item of binding.refs) {
    if (item.nodes.some(id => selected.has(id)) || item.via.some(id => ids.has(id))) ids.add(item.ref);
  }
  return [...ids];
}

// A publisher submission date identifies a reading lead. Neither availability
// nor what a later author read follows from the ordering of calendar days.
export function edition(input) {
  fields(input, 'from to versions');
  const source = records.get(input.from), target = records.get(input.to);
  requireThat(source && target && source.id !== target.id && source.date <= target.date &&
    Array.isArray(input.versions), 'invalid chronology');
  const versions = new Map();
  for (const row of input.versions) {
    fields(row, 'version submitted');
    requireThat(!versions.has(label(row.version, 150)), 'duplicate source version');
    versions.set(row.version, calendarDate(row.submitted));
  }
  const earlier = [...versions.values()].filter(d => d < target.date).sort().at(-1);
  const on = date => [...versions.keys()].filter(k => versions.get(k) === date);
  return { from:source.id, to:target.id, url:source.url, cutoff:target.date,
    prior:earlier ? on(earlier) : [], sameDay:on(target.date),
    later:[...versions.keys()].filter(k => versions.get(k) > target.date),
    status:'reading_leads_only' };
}

// Search a selected historical question across all topics, including new
// passages the collector supplies. No raw passage enters the journal.
export function rediscover(input) {
  fields(input, 'from terms passages');
  const start = records.get(input.from);
  requireThat(start && Array.isArray(input.terms) && input.terms.length > 0 &&
    input.terms.length <= 12 && Array.isArray(input.passages), 'invalid search');
  const terms = input.terms.map(t => label(t, 100).toLowerCase());
  const extra = new Map();
  for (const p of input.passages) {
    fields(p, 'id url revision locator text');
    requireThat(records.has(p.id) && records.get(p.id).url === p.url && !extra.has(p.id),
      'invalid passage source');
    label(p.locator); label(p.revision, 128); label(p.text, 5000);
    extra.set(p.id, p);
  }
  const linked = new Set([start.id]);
  for (const edge of graph.edges) {
    if (edge.from === start.id) linked.add(edge.to);
    if (edge.to === start.id) linked.add(edge.from);
  }
  const hits = [];
  for (const r of graph.nodes) {
    if (r.date < start.date || linked.has(r.id)) continue;
    const passage = extra.get(r.id);
    const content = [r.title, r.summary, passage?.text].join(' ').toLowerCase();
    const matched = terms.filter(t => content.includes(t));
    if (!matched.length) continue;
    hits.push({
      from:start.id, to:r.id, matched, sameDay:r.date === start.date, crossTopic:r.topic !== start.topic,
      source:r.url, revision:passage?.revision ?? null, locator:passage?.locator ?? null,
      overlap:graph.overlap.filter(o => o.members.includes(start.id) || o.members.includes(r.id)),
    });
  }
  return { archive, hits, status:'leads_only' };
}

// The existing public candidate envelope is the sole export. In particular,
// do not spread a desk record, review note, or private experience into it.
export function candidate(input) {
  fields(input, 'from to type locator reason');
  const proposal = {
    schema:graph.proposal.schema, status:'pending', asOf:graph.asOf, ...input,
    source:records.get(input.to)?.url,
  };
  const result = validateNewsLink(JSON.stringify(proposal), graph);
  requireThat(result.status === 'needs_human_review', result.error);
  return proposal;
}
