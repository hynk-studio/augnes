// Rebuild one private editorial ledger. Polling, storage CAS and publication
// are separate responsibilities. This module performs no network or DB I/O.
import { affected, archive, bindAssets, calendarDate, digest, fields, label, records, requireThat as check }
  from './news-watch-editorial.mjs';

const hour = 3_600_000;
const day = 24 * hour;
const iso = ms => new Date(ms).toISOString();
const date = ms => iso(ms + 9 * hour).slice(0, 10);
const midnight = ms => Date.parse(date(ms) + 'T00:00:00+09:00');
const monday = ms => date(ms - (new Date(ms + 9 * hour).getUTCDay() + 6) % 7 * day);
const caps = { screened:120, opened:12, deep:24, bundles:8, minutes:50 };
function ordered(data) {
  if (Array.isArray(data)) return data.map(ordered);
  if (!data || typeof data !== 'object') return data;
  return Object.fromEntries(Object.keys(data).sort().map(k => [k, ordered(data[k])]));
}
const identity = event => digest(ordered(event));
const stamp = s => {
  check(typeof s === 'string' && Number.isFinite(Date.parse(s)) && iso(Date.parse(s)) === s,
    'expected UTC ISO instant with milliseconds');
  return Date.parse(s);
};
const key = id => {
  check(/^[A-Za-z0-9_-]+$/u.test(label(id, 90)), 'invalid identifier');
  return id;
};
function sourceURL(s) {
  const u = new URL(label(s, 1500));
  check(u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash,
    'use a public HTTPS URL without credentials, query or fragment');
  return u.href;
}

function windows(start, end) {
  const slots = new Map();
  for (let t = midnight(start) + 6.5 * hour; t < end; t += 12 * hour) {
    if (t >= start) slots.set(iso(t), (t - midnight(t)) / hour === 18.5 ? 'evening' : 'morning');
  }
  return slots;
}

export function inputs(register, pack, expectedAssets) {
  const assets = bindAssets(pack, expectedAssets);
  const sources = new Map();
  const urls = new Set();
  for (const row of register.source_candidates) {
    if (row.stage !== 'pilot') continue;
    check(!sources.has(key(row.id)) && typeof row.daily_extra === 'boolean', 'bad source register');
    const url = sourceURL(row.url);
    check(!urls.has(url), 'duplicate source URL');
    urls.add(url);
    const categories = url === 'https://rss.arxiv.org/rss/cs.AI' ? ['cs.AI','cs.CL','cs.LG'] : [];
    sources.set(row.id, { url, evening:row.daily_extra, categories });
  }
  check(sources.size > 0 && sources.size <= 12 &&
    [...sources.values()].filter(s => s.evening).length <= 4, 'source limit');
  return { sources, assets };
}

export function opening(start, { sources, assets }) {
  stamp(start);
  return { schema:'augnes.news-watch.desk.v1', start, archive,
    register:digest([...sources]), assetEdition:assets.edition, assets:assets.digest };
}

function charge(state, at, amounts) {
  const balances = {};
  for (const [item, limit] of Object.entries(caps)) {
    const bucket = (['opened', 'screened'].includes(item) ? date(at) : monday(at)) + '/' + item;
    const n = amounts[item] ?? 0;
    check(Number.isSafeInteger(n) && n >= 0, 'invalid charge');
    const spent = (state.spend.get(bucket) || 0) + n;
    check(spent <= limit, 'budget exceeded: ' + item);
    if (n > 0) state.spend.set(bucket, spent);
    balances[item] = limit - spent;
  }
  return balances;
}

function ingest(s, docs, event, baseline) {
  check(Array.isArray(docs) && docs.length <= 2000, 'invalid batch');
  for (const [index, d] of docs.entries()) {
    // These are short editorial extracts, never raw HTML or model responses.
    fields(d, 'url version published locator fact');
    const url = sourceURL(d.url);
    label(d.locator); label(d.fact, 700);
    if (d.version !== null) label(d.version, 150);
    if (d.published !== null) calendarDate(d.published);
    const revision = digest([url, d.version, d.published, d.locator, d.fact]);
    const previous = s.latest.get(url);
    if (previous && s.docs.get(previous).revision === revision) continue;
    // A return to an earlier text is itself an observation. Never erase the
    // intervening correction or silently reinstate it as an approved claim.
    const id = event.id + ':' + (index + 1);
    check(!s.docs.has(id), 'duplicate observation');
    const unknown = !d.version || !d.published || d.published > date(stamp(event.at));
    const initial = baseline && !previous;
    const status = initial ? 'baseline' : unknown ? 'uncertain' : previous ? 'difference' :
      d.published <= date(s.start) ? 'historical_or_same_day' : 'discovery';
    // A replayable projection, independent of screening or proposal creation.
    // Do not change the stored event, evidence revision or observation ID.
    const assetNode = s.assets.nodeByURL.get(url) ?? null;
    const references = assetNode === null ? [] : affected(s.assets, assetNode);
    s.docs.set(id, { ...d, url, id, revision, assetNode, references,
      previous:previous ?? null, source:event.source,
      seen:event.at, status, versionKnown:!unknown });
    s.latest.set(url, id);
    if (!initial) s.pending.add(id);
  }
}

function receive(s, e, at) {
  fields(e, 'id at op slot source before after result reason docs');
  const feed = s.feeds.get(e.source);
  const run = s.slots.get(e.slot);
  check(feed && run && (run === 'morning' || feed.evening), 'unscheduled source');
  const scheduled = stamp(e.slot);
  check(scheduled <= at && at < scheduled + 12 * hour, 'outside collection window');
  const ref = e.source + '/' + e.slot;
  check(!s.polls.has(ref) && e.before === feed.cursor, 'duplicate poll or stale cursor');
  check(Array.isArray(e.docs), 'missing documents');
  if (e.result === 'complete') {
    label(e.after, 180);
    check(e.reason === null && (feed.cursor === null || !e.docs.length || e.after !== e.before),
      'ambiguous progress');
    ingest(s, e.docs, e, feed.cursor === null);
    feed.cursor = e.after;
    feed.lastSuccess = e.at;
  } else {
    check(['failed', 'unverified', 'incomplete', 'unchanged'].includes(e.result) &&
      !e.docs.length && e.before === e.after, 'no cursor advance on a gap');
    if (e.result === 'unchanged') {
      check(feed.cursor !== null && e.reason === null, 'no prior baseline');
      feed.lastSuccess = e.at;
    } else label(e.reason);
  }
  s.polls.set(ref, { result:e.result, reason:e.reason, at:e.at });
}

function handle(s, e, at) {
  switch (e.op) {
    case 'reserve': {
      fields(e, 'id at op opened deep minutes');
      check([e.opened, e.deep, e.minutes].every(n => Number.isSafeInteger(n) && n >= 0),
        'invalid reservation');
      // Spent until settled externally. No refund or permission to call a provider.
      charge(s, at, { opened:e.opened, deep:e.deep, minutes:e.minutes });
      break;
    }
    case 'baseline':
      fields(e, 'id at op source docs');
      check(s.feeds.has(e.source) && !s.polls.size && Array.isArray(e.docs) && e.docs.length,
        'invalid baseline');
      ingest(s, e.docs, e, true);
      break;
    case 'poll':
      receive(s, e, at);
      break;
    case 'window': {
      fields(e, 'id at op slot checks');
      check(Array.isArray(e.checks) && e.checks.length > 0, 'empty receipt');
      for (const [index, row] of e.checks.entries()) {
        fields(row, 'source before after result reason docs');
        receive(s, { ...row, op:'poll', id:e.id + '.' + (index + 1), at:e.at, slot:e.slot }, at);
      }
      break;
    }
    case 'screen': {
      fields(e, 'id at op docs disposition reason');
      check(['hold','exclude','investigate'].includes(e.disposition), 'unknown disposition');
      label(e.reason);
      check(Array.isArray(e.docs) && e.docs.length > 0, 'empty screening');
      charge(s, at, { screened:e.docs.length });
      for (const id of e.docs) {
        check(s.pending.delete(id), 'unknown or already screened');
        s.docs.get(id).screen = { at:e.at, disposition:e.disposition, reason:e.reason };
      }
      break;
    }
    case 'promise': {
      fields(e, 'id at op anchor evidence subject scope due criterion');
      const doc = s.docs.get(e.evidence);
      check(doc && !s.pending.has(doc.id) && records.has(e.anchor), 'unknown anchor or evidence');
      label(e.subject); label(e.scope); label(e.criterion);
      if (e.due !== null) stamp(e.due);
      s.promises.set(e.id, { ...e, findings:[] });
      break;
    }
    case 'finding': {
      fields(e, 'id at op promise evidence scope outcome reason next');
      const track = s.promises.get(e.promise);
      const doc = s.docs.get(e.evidence);
      check(track && track.scope === e.scope && doc && !s.pending.has(doc.id), 'wrong scope or evidence');
      check(['unknown','reported','observed','delayed','withdrawn'].includes(e.outcome), 'bad outcome');
      if (e.outcome !== 'unknown') {
        check(doc.id !== track.evidence && doc.seen >= s.docs.get(track.evidence).seen &&
          s.latest.get(doc.url) === doc.id && doc.versionKnown && doc.status !== 'uncertain' &&
          doc.screen?.disposition !== 'exclude',
        'need separate, current evidence');
      }
      label(e.reason);
      if (e.next !== null) check(stamp(e.next) > at, 'bad follow-up time');
      track.findings.push(e);
      break;
    }
    case 'propose': {
      fields(e, 'id at op actor anchors evidence action change counterexample');
      key(e.actor); label(e.change, 800); label(e.counterexample, 600);
      check(['retain','amend','hold','withdraw'].includes(e.action), 'invalid editorial action');
      check(Array.isArray(e.anchors) && e.anchors.length && e.anchors.every(k => records.has(k)),
        'invalid anchor');
      check(Array.isArray(e.evidence) && e.evidence.length && e.evidence.every(id =>
        s.docs.has(id) && !s.pending.has(id)), 'evidence unavailable');
      charge(s, at, { bundles:1 });
      const cited = e.evidence.map(id => s.docs.get(id).assetNode).filter(id => id !== null);
      const references = affected(s.assets, [...e.anchors, ...cited]);
      s.cases.set(e.id, { ...e, references, review:null });
      break;
    }
    case 'review': {
      fields(e, 'id at op actor proposal verdict rationale');
      key(e.actor); label(e.rationale, 800);
      const draft = s.cases.get(e.proposal);
      check(draft && !draft.review && draft.actor !== e.actor, 'separate reviewer required');
      check(['recommend','revise','reject','hold'].includes(e.verdict), 'no publication authority');
      if (e.verdict === 'recommend') check(current(s, draft), 'revisit changed or unknown sources');
      draft.review = e;
      break;
    }
    case 'experience':
      fields(e, 'id at op proposal condition method result limitation');
      check(s.cases.has(e.proposal), 'unknown proposal');
      for (const value of [e.condition, e.method, e.result, e.limitation]) label(value, 500);
      s.experience.push(e);
      break;
    default: throw new Error('unsupported desk operation');
  }
}

function current(s, c) {
  return c.evidence.every(id => {
    const doc = s.docs.get(id);
    return doc.versionKnown && s.latest.get(doc.url) === id && doc.status !== 'uncertain' &&
      (!doc.screen || doc.screen.disposition === 'investigate');
  });
}

function health(s, asOf) {
  const missing = [], open = [], issues = [], feeds = [];
  let expected = 0, successful = 0;
  for (const [id, feed] of s.feeds) {
    let consecutive = 0, longest = 0;
    for (const [slot, kind] of s.slots) {
      const start = stamp(slot);
      if (start > asOf || (kind === 'evening' && !feed.evening)) continue;
      const poll = s.polls.get(id + '/' + slot);
      if (!poll && asOf < Math.min(start + 12 * hour, s.end)) {
        open.push({ id, slot });
        continue;
      }
      expected++;
      if (!poll) missing.push({ id, slot });
      else if (['complete','unchanged'].includes(poll.result)) {
        successful++; consecutive = 0; continue;
      } else issues.push({ id, slot, ...poll });
      longest = Math.max(longest, ++consecutive);
    }
    feeds.push({ id, ...feed, consecutive, longest, escalate:consecutive >= 2 });
  }
  return { expected, successful, missing, open, issues, feeds };
}

export function replay(header, events, config, until) {
  const start = stamp(header.start), end = start + 30 * day, asOf = stamp(until);
  check(asOf >= start && identity(header) === identity(opening(header.start, config)), 'ledger inputs changed');
  const slots = windows(start, end);
  const feeds = new Map([...config.sources].map(([id, r]) =>
    [id, { evening:r.evening, cursor:null, lastSuccess:null }]));
  const s = { start, end, slots, feeds, assets:config.assets, polls:new Map(), docs:new Map(),
    latest:new Map(), pending:new Set(), spend:new Map(), promises:new Map(), cases:new Map(), experience:[] };
  const seen = new Map();
  let last = start;
  for (const e of events) {
    const at = stamp(e.at);
    key(e.id);
    if (seen.has(e.id)) {
      check(seen.get(e.id) === identity(e), 'conflicting retry');
      continue;
    }
    check(at >= last && at < end, 'out of order or outside pilot');
    if (at > asOf) break;
    handle(s, e, at);
    seen.set(e.id, identity(e));
    last = at;
  }
  const promises = [...s.promises.values()].map(p => {
    const latest = p.findings.at(-1);
    const due = latest ? latest.next : p.due;
    const original = s.docs.get(p.evidence);
    const updated = s.docs.get(latest?.evidence);
    const changed = (updated?.url !== original.url && s.latest.get(original.url) !== original.id) ||
      (updated !== undefined && s.latest.get(updated.url) !== updated.id);
    return { ...p, outcome:changed ? 'unknown' : latest?.outcome ?? 'unknown',
      checkDue:changed || (due !== null && stamp(due) <= asOf), evidenceChanged:changed };
  });
  return {
    private:true, archive, until, end:iso(end), scheduled:slots.size,
    next:[...slots.keys()].find(k => stamp(k) > asOf) ?? null,
    plan:[...config.sources].map(([id, feed]) => ({ id, ...feed })),
    ...health(s, asOf), remaining:charge(s, Math.min(asOf, end - 1), {}),
    consumed:Object.fromEntries(s.spend), documents:[...s.docs.values()], pending:[...s.pending],
    promises, assetEdition:config.assets.edition, questionsRegistered:0,
    cases:[...s.cases.values()].map(c => ({ ...c, needsRecheck:!current(s, c) })),
    experience:s.experience, events:seen.size, lastEvent:seen.size ? iso(last) : null,
  };
}
