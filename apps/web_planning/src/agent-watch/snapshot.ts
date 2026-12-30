// The B19 exporter owns selection and computation. Its private-index format is
// also the download format. A review covers ONE canonical observation object,
// never a conversation ledger, the whole index, or client-supplied material.
import { canonical, hash } from "../contract";

export const sources = ["census", "api", "models", "world"] as const;
type Source = typeof sources[number];
type Closed = {state:"hold"|"withdrawn"};
type Spec = Closed | {
  // Separate, explicit permission to compare this one prior aggregate.
  previous?:Closed | {state:"include"; sha256:string};
  state:"include"; sha256:string; corrections?:Record<string,string>;
};
export interface PrivateReview {
  visibility:"private";
  workspace_id:string;
  project_id:string;
  owner_hash:string;
  sources:Partial<Record<Source,Spec>>;
  read(source:Source, sha256:string, signal:AbortSignal):Promise<string|null>;
}

export const metadata = {
  schema:"augnes.agent-watch.private-index.v1", visibility:"private", corrections:"offline_unchecked"
};
export const reference = /^aw19:(census|api|models|world):([A-Za-z0-9_-]+):([0-9Q-]+):([a-f0-9]{64})$/;
const digest = /^[a-f0-9]{64}$/;
const sha = (text:string) => hash(text).slice(7);
const fingerprint = (value:unknown) => sha(metadata.schema + "\n" + canonical(value));

type Row = Record<string,any>;
function check(value:unknown):asserts value {
  if (!value) throw Error("invalid private aggregate");
}
function fields(row:Row, names:string) {
  const keys = names.split(" ");
  check(row && typeof row === "object" && !Array.isArray(row) &&
    Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row,k)));
}
function counts(row:Row, keys:string) {
  fields(row,keys);
  check(Object.values(row).every(v => Number.isSafeInteger(v) && v >= 0));
}
function worldPoint(key:string, p:Row) {
  fields(p,"answers citation counts interest_ended issue period ref return_eligible source_sha256");
  counts(p.counts,"edited eligible evaluated exact from_list held inspected new_direction noted offered opened pending reselected resolved returned");
  counts(p.answers,"down equal up");
  const c = p.counts;
  check(Number.isSafeInteger(p.issue) && p.issue > 0 && String(p.issue) === p.period &&
    p.interest_ended === null && c.offered > 0 && c.opened <= c.offered &&
    c.reselected <= c.eligible && c.eligible <= c.offered &&
    Number.isSafeInteger(p.return_eligible) && c.returned <= p.return_eligible && p.return_eligible <= c.offered);
  check(typeof p.citation === "string" && p.citation.startsWith("aw:world:"+key+":"+p.period+":") &&
    digest.test(p.citation.split(":").at(-1)!) && p.citation.split(":").length === 5);
  const pins = Object.entries(p.source_sha256);
  check(pins.length && pins.every(([id,pin]) => /^[A-Z][0-9]+$/.test(id) && typeof pin === "string" && digest.test(pin)));
}

function pair(source:Source, q:Row, p:Row) {
  const api = source === "api";
  const base = "change_pp from period reason values" + (api ? "" : " observations");
  check(typeof p.from === "string" && /^[0-9Q-]+$/.test(p.from) && p.from < p.period &&
    Array.isArray(p.values) && p.values.length === 2 && p.values.every((v:unknown) =>
      v === null || typeof v === "number" && v >= 0 && v <= 100));
  if (!api) {
    check(Array.isArray(p.observations) && p.observations.length === 2);
    for (const a of p.observations) {
      if (source === "census") {
        fields(a,"code end location method percent published sample se_pp standard_error_location start wording");
        check([a.start,a.end,a.published].every(x => /^\d{4}-\d\d-\d\d$/.test(x)) &&
          Number.isFinite(a.percent) && Number.isFinite(a.se_pp));
      } else {
        fields(a,"counts downloadable period share_bp total unknown");
        counts(a.counts,"api blank hosted limited noncommercial restricted unreleased unrestricted");
        check(/^\d{4}-Q[1-4]$/.test(a.period) && [a.downloadable,a.total,a.unknown].every(Number.isSafeInteger));
      }
    }
  }
  if (p.reason !== null) {
    fields(p,base);
    const reasons = api ? ["coverage","method"] : source === "census" ? ["sample","wording"] : [];
    check(reasons.includes(p.reason) && p.change_pp === null);
    return;
  }
  fields(p,base+" check citation edition ref"+(api ? " origin sample" : ""));
  check(Number.isFinite(p.change_pp) && !p.values.includes(null) && digest.test(p.edition));
  const slug = api ? q.slug : source === "census" ? "business-ai" : "models";
  const suffix = api && q.basis === "topics" ? "/topics.json" : ".json";
  for (const [key,part] of [["citation","v"],["check","check"]])
    check(p[key] === "/agent-watch/"+slug+"/"+part+"/"+p.edition+suffix);
  if (api) {
    const metric = Object.hasOwn(p.sample,"support_bp") ? "support_bp" : "topic_bp";
    fields(p.sample,"published_total_bp sampling topics unit "+metric);
    check([p.sample[metric],p.sample.published_total_bp].every(x => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite)));
    fields(p.origin,"changes credit file guide homepage license release revision selector sha256 title url version");
    fields(p.origin.selector,"category_name geo_id geo_level hierarchy_level metric_id node_external_id");
  }
}

function validate(source:Source, observation:Row) {
  const {series,...context} = observation;
  fields(context,{
    census:"conditions_as_of denominator interpretation measure source use workbook",
    api:"source use", models:"accessed_kst changes denominator homepage license limits scope sha256 source terms",
    world:"limitations scope selection unit"
  }[source]);
  if (source === "world") check(context.scope === "invited_simulation" && Object.values(context).every(x => typeof x === "string"));
  if (source === "api") fields(context.use,"attribution guide license license_version scope");
  if (source === "census") fields(context.workbook,"calendar edition sha256 url");
  check(series && !Array.isArray(series) && Object.keys(series).length);
  const frames = new Map<string,Row>();
  for (const [key,q] of Object.entries<Row>(series)) {
    fields(q,"en ko points"+(source === "api" ? " basis denominator limits slug" : source === "world" ? " title" : ""));
    const {points,...question} = q;
    check(/^[A-Za-z0-9_-]+$/.test(key) && Array.isArray(points) && points.length &&
      Object.values(question).every(x => typeof x === "string" && x));
    if (source === "api") {
      check(/^[a-z-]+$/.test(q.slug) && ["sample","topics"].includes(q.basis) && key === q.slug+"-"+q.basis);
      const peer = series[q.slug+(q.basis === "sample" ? "-topics" : "-sample")];
      const intervals = (s:Row) => canonical(s.points.map((x:Row) => [x.from,x.period,x.reason,x.edition]));
      check(intervals(q) === intervals(peer));
    }
    const seen = new Set<string>();
    for (const point of points) {
      const {ref,...payload} = point;
      check(typeof point.period === "string" && /^[0-9Q-]+$/.test(point.period) && !seen.has(point.period));
      seen.add(point.period);
      if (source === "world") worldPoint(key,point);
      else pair(source,q,point);
      if (point.reason) continue;
      const pin = fingerprint([source,context,key,question,payload]);
      check(ref === ["aw19",source,key,point.period,pin].join(":"));
      frames.set(ref,{...metadata,source,context,key,question,point});
    }
  }
  return frames;
}

// A stalled store must not suspend the entire directory. Adapters should
// honour cancellation. A late result can never replace an excluded channel.
async function readBounded(review:PrivateReview, source:Source, pin:string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const expired = new Promise<null>(resolve => {
      controller.signal.addEventListener("abort", () => resolve(null), {once:true});
    });
    return await Promise.race([expired,review.read(source,pin,controller.signal)]);
  } finally { clearTimeout(timer); }
}

async function loadPin(review:PrivateReview, source:Source, spec?:Spec) {
  try {
    if (spec?.state === "hold" || spec?.state === "withdrawn") return {state:spec.state};
    check(spec?.state === "include" && typeof spec.sha256 === "string" && digest.test(spec.sha256));
    const raw = await readBounded(review,source,spec.sha256);
    check(typeof raw === "string" && raw.length <= 1000000 && sha(raw) === spec.sha256);
    const observation = JSON.parse(raw);
    check(canonical(observation) === raw);
    const frames = validate(source,observation);
    const corrections = new Map(Object.entries(spec.corrections ?? {}));
    for (const [old,next] of corrections) {
      // A new digest alone is not a correction. Explicit links must preserve
      // source, question, denominator and period, and point to a readable ref.
      check(reference.test(old) && !frames.has(old) && frames.has(next) && old.slice(0,-64) === next.slice(0,-64));
    }
    return {state:"included" as const,observation,frames,corrections,sha256:spec.sha256,previous:spec.previous};
  } catch {
    return {state:"unavailable" as const};
  }
}

export async function load(review:PrivateReview, source:Source) {
  return loadPin(review,source,review.sources?.[source]);
}

type Loaded = Awaited<ReturnType<typeof load>>;
type Active = Extract<Loaded,{state:"included"}>;

// The cutoff belongs to the source, not the series. A question first opened
// today can make earlier, previously unlisted zeroes visible in World.
function positions(source:Source, record:Active) {
  const rows = new Map<string,Row>();
  const order = (s:string) => source === "world" ? Number(s) : s;
  let through = "";
  for (const [key,q] of Object.entries<Row>(record.observation.series)) {
    let last = "";
    for (const p of q.points) {
      if (source !== "world") {
        const format = source === "api" ? /^\d{4}-(0[1-9]|1[0-2])$/ :
          source === "models" ? /^\d{4}-Q[1-4]$/ : /^\d{4}-\d\d-\d\d$/;
        check(format.test(p.period) && format.test(p.from));
        if (source === "census") {
          for (const date of [p.period,p.from]) check(new Date(date).toISOString().slice(0,10) === date);
        }
      }
      check(order(p.period) > order(last));
      last = p.period;
      if (order(last) > order(through)) through = last;
      const o = record.observation;
      const scope = canonical([q.denominator ?? o.denominator,o.scope,o.measure,o.unit,
        source === "census" ? p.observations.map((x:Row)=>[x.start,x.end,x.method,x.sample,x.wording]) : null]);
      rows.set(key+":"+last,{key,p,order:order(last),scope});
    }
  }
  return {rows,through,cutoff:order(through)};
}

function measures(p:Row) {
  if (p.counts) return canonical([p.counts,p.answers,p.return_eligible]);
  // Do not infer stability from a rounded percentage alone.
  const detail = p.observations?.map((x:Row) => x.counts ? x : [x.percent,x.se_pp]);
  const sample = p.sample;
  return canonical([p.values,p.change_pp,detail,sample?.published_total_bp,
    sample?.topic_bp ?? sample?.support_bp,sample?.topics]);
}

function compareSeries(source:Source, before:Active, after:Active) {
  const a = positions(source,before), b = positions(source,after);
  let missing = a.rows.size;
  const points = Array.from(b.rows, ([id,{key,p,order,scope}]) => {
    const prior = a.rows.get(id), old = prior?.p;
    if (prior) missing--;
    // A changed pin is neither a measurement change nor a correction by itself.
    function classify() {
      if (!old) return order > a.cutoff ? "later" : "backfill";
      if (old.ref && after.corrections.get(old.ref) === p.ref && p.ref) return "corrected";
      if (old.from !== p.from || prior?.scope !== scope) return "scope_changed";
      if (old.reason && !p.reason) return "released";
      if (!old.reason && p.reason) return "paused";
      if (measures(old) !== measures(p)) return "revised";
      if (p.reason) return old.reason === p.reason ? "still_held" : "hold_changed";
      return old.ref === p.ref ? "unchanged" : "reissued";
    }
    // Return only identifiers visible now. No prior value, ref or hidden key.
    return {key,period:p.period,kind:classify(),ref:p.ref ?? null,reason:p.reason ?? null};
  });
  return {schema:"augnes.agent-watch.changes.v1",visibility:"private",source,state:"compared",
    previous_sha256:before.sha256,current_sha256:after.sha256,
    previous_through:a.through,current_through:b.through,missing,points};
}

export async function changes(review:PrivateReview, source:Source, current:Loaded) {
  if (current.state !== "included") return {state:current.state};
  const spec = current.previous;
  if (!spec) return {state:"no_baseline"};
  if (spec.state !== "include") return {state:"unavailable"};
  try {
    const before = await loadPin(review,source,{state:"include",sha256:spec.sha256});
    if (before.state === "included") return compareSeries(source,before,current);
  } catch { /* An unusable comparison must not suppress the current observation. */ }
  return {state:"unavailable"};
}

export async function index(review:PrivateReview, includeChanges:boolean) {
  const updates:Row = {};
  const channels = Object.fromEntries(await Promise.all(sources.map(async source => {
    const current = await load(review,source);
    const {state,observation} = current;
    if (includeChanges && state === "included" && current.previous?.state === "include")
      updates[source] = await changes(review,source,current);
    return [source,state === "included" ? {state,observation} : {state}];
  })));
  const body = {...metadata,channels};
  return {doc:canonical({...body,edition:fingerprint(body)}),updates:canonical(updates)};
}
