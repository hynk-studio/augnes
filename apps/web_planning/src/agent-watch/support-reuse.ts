import { parseStrictIsoTimestampV01 } from '../../../../lib/vnext/strict-iso-timestamp';
import { canonical } from '../contract';
import { apiSampleBasis } from '../news-watch-api-sample';
import { paused, type Reuse, type ShareChecks } from '../news-watch-recheck';
import { compareScope, load, previous, reference, type PrivateReview } from './snapshot';

// A separately granted pair of earlier observation pins, never supplied
// by the author of the report. Expiry applies to this use alone.
export type SupportGrant = { sample:string; topics:string; expires_at:string };
export function grantProblem(grant:SupportGrant) {
  const end = parseStrictIsoTimestampV01(grant.expires_at);
  if (end === null) return 'unlinked';
  return end <= Date.now() ? 'expired' : null;
}

type Frame = Record<string,any>;
type Basis = 'sample'|'topics';
const fixed = apiSampleBasis();
const same = (a:unknown,b:unknown) => canonical(a) === canonical(b);

function measured(frame:Frame, basis:Basis, original:boolean) {
  const {point:p, question:q} = frame, {origin, sample} = p;
  const selector = origin.selector;
  if (q.basis !== basis || q.slug !== 'customer-support' ||
      q.denominator !== (basis === 'sample' ? 'full sampled API traffic' : 'sum of the 20 published topic shares') ||
      !same([p.from,p.period],fixed.periods) || sample.topics !== fixed.topics ||
      sample.unit !== 'One sampled global first-party API request and response pair, excluding Claude Code.' ||
      sample.sampling !== 'Fixed hourly sampling gives quieter hours more weight.' ||
      typeof origin.revision !== 'string' || !/^[0-9a-f]{40}$/.test(origin.revision) ||
      typeof origin.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(origin.sha256) ||
      typeof origin.version !== 'string' || !/^v[0-9]+[.][0-9]+$/.test(origin.version) ||
      origin.url !== 'https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/'+origin.revision+'/'+origin.version+'/1p_api.csv' ||
      origin.file !== '1p_api.csv' || selector.node_external_id !== fixed.topic ||
      selector.geo_level !== 'global' || selector.geo_id !== 'GLOBAL' || selector.hierarchy_level !== 2 ||
      selector.category_name !== 'request' || selector.metric_id !== 'pct') return false;
  const support:number[] = sample.support_bp, totals:number[] = sample.published_total_bp;
  if (!support || !support.every((n,i) => Number.isSafeInteger(n) && n >= 0 && n <= 10000 &&
      Number.isSafeInteger(totals[i]) && totals[i] > 0 && totals[i] >= n)) return false;
  const originalInputs = same(support,fixed.support) && same(totals,fixed.totals);
  if (!originalInputs &&
      (origin.sha256 === fixed.sha256 || (origin.revision === fixed.commit && origin.version === 'v1.0'))) return false;
  if (original && (!originalInputs || origin.version !== 'v1.0' || origin.release !== 'release-2026-10' ||
      origin.sha256 !== fixed.sha256 || origin.revision !== fixed.commit)) return false;
  const values = support.map((n,i) => basis === 'sample' ? n/100 : 100*n/totals[i]);
  const rounded = (n:number) => Number(n.toFixed(3));
  return same(p.values,values.map(rounded)) && p.change_pp === rounded(values[1]-values[0]);
}

export async function supportReuse(review:PrivateReview, grant?:SupportGrant):Promise<ShareChecks> {
  const pin = (basis:Basis, value:unknown) => typeof value === 'string' && reference.test(value) &&
    value.startsWith('aw19:api:customer-support-'+basis+':'+fixed.periods[1]+':');
  if (!grant || !pin('sample',grant.sample) || !pin('topics',grant.topics)) return paused('unlinked');
  const problem = grantProblem(grant);
  if (problem) return paused(problem);
  const current = await load(review,'api');
  const afterCurrent = grantProblem(grant);
  if (afterCurrent) return paused(afterCurrent);
  if (current.state !== 'included') return paused(current.state);
  // A later period or an absent record cannot replace either pin. Read
  // the separately authorized baseline once, only for explicit links.
  const needsPrior = [grant.sample,grant.topics].some(ref => current.corrections.has(ref));
  const prior = needsPrior ? await previous(review,'api',current) : null;
  const afterPrevious = grantProblem(grant);
  if (afterPrevious) return paused(afterPrevious);
  const classify = (basis:Basis):Reuse => {
    const ref = grant[basis], key = 'customer-support-'+basis;
    const points:Frame[] = current.observation.series[key]?.points ?? [];
    const later = points.some(p => p.period > fixed.periods[1] && !p.reason);
    const pause = (state:Reuse['state']):Reuse => ({state,action:'pause',later});
    const exact = current.frames.get(ref);
    if (exact) return measured(exact,basis,true) ? {state:'current',action:'retain',later} : pause('unlinked');
    const target = current.corrections.get(ref);
    if (!target) {
      const point = points.find(p => p.period === fixed.periods[1] && p.from === fixed.periods[0]);
      return pause(point?.reason ? 'hold' : 'unknown');
    }
    const old = prior?.frames.get(ref), next = current.frames.get(target);
    if (!old || !next) return pause('unavailable');
    if (!measured(old,basis,true)) return pause('unlinked');
    if (compareScope('api',old,next,current.corrections) !== 'corrected') return pause('scope_changed');
    if (!measured(next,basis,false)) return pause('unavailable');
    const sample = next.point.sample;
    const changed = !same(sample.support_bp,fixed.support) ||
      (basis === 'topics' && !same(sample.published_total_bp,fixed.totals));
    return {state:'corrected',action:changed ? 'review' : 'update_citation',later};
  };
  return {sample:classify('sample'),topics:classify('topics')};
}
