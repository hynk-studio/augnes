import { createHash } from 'node:crypto';
import type { Environment } from './access';

// One comparison only. Its topic, months, sampling and interpretation belong
// to this contract. A new period is never a correction to this comparison.
const root = '/agent-watch/customer-support';
const digest = /^[0-9a-f]{64}$/;
const pattern = /^\/agent-watch\/customer-support(?:\/(v|check)\/([0-9a-f]{64}))?(\/topics)?(\.json|\.ko)?$/;
type Pair = [number, number];
type Source = {release:string; version:string};
type Candidate = {revision:string; sha256:string; support:Pair; pool:Pair; supersedes:string[]; source?:Source};
type Basis = 'sample' | 'topics';

function validPair(values:unknown):values is Pair {
  return Array.isArray(values) && values.length===2 &&
    values.every(n=>Number.isInteger(n) && n>=0 && n<=10000);
}

function validSource(value:unknown):value is Source {
  if (!value || typeof value!=='object' || Array.isArray(value)) return false;
  const {release,version}=value as Partial<Source>;
  return Object.keys(value).join(',')==='release,version' &&
    typeof release==='string' && /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(release) && release>='2026-10' &&
    typeof version==='string' && /^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(version);
}

// The host supplies the approved digest independently of the projected data.
// A review pause or withdrawal takes effect even when the data is removed.
function reviewed(env:Environment) {
  const raw=env.AGENT_WATCH_SUPPORT, review=env.AGENT_WATCH_REVIEW;
  if (review==='withdrawn') return 'withdrawn';
  if (!raw && !review) return 'off';
  if (!raw || raw.length>4096 || !review || review==='hold') return 'hold';
  const edition=createHash('sha256').update('augnes.agent-watch.support.v1\n'+raw).digest('hex');
  if (review!=='sha256:'+edition) return 'hold';
  try {
    const {revision,sha256,support,pool,supersedes,source}:Candidate=JSON.parse(raw);
    // Exact serialization also rejects duplicated keys and private side fields.
    if (raw!==JSON.stringify({revision,sha256,support,pool,supersedes,source}) ||
        typeof revision!=='string' || !/^[0-9a-f]{40}$/.test(revision) ||
        typeof sha256!=='string' || !digest.test(sha256) ||
        !validPair(support) || !validPair(pool) ||
        pool.some((total,i)=>!total || total<support[i]) ||
        !Array.isArray(supersedes) || new Set(supersedes).size!==supersedes.length ||
        (source!==undefined && (!supersedes.length || !validSource(source))) ||
        supersedes.some(pin=>typeof pin!=='string' || !digest.test(pin) || pin===edition)) return 'hold';
    return {revision,sha256,support,pool,supersedes,source,edition};
  } catch { return 'hold'; }
}

const title='Agent Watch · Customer support in API requests';
const keywords=new Set(('agent watch customer support service operations anthropic api request requests '+
  '고객 지원 고객지원 에이전트 워치 에이전트워치 요청 중 비중 2026 september october').split(' '));
export function agentWatchDiscovery(env:Environment,query='') {
  if (query) {
    const words=query.match(/[\p{L}\p{N}]+/gu)?.filter(term=>term!=='in');
    if (!words?.length || !words.every(term=>keywords.has(term))) return;
  }
  if (typeof reviewed(env)==='string') return;
  return {title,html:root,json:root+'.json'};
}

function links(path:string,basis:Basis) {
  const html=path+(basis==='topics'?'/topics':'');
  return {html,ko:html+'.ko',json:html+'.json'};
}

const coverage={authority:'Augnes', scope:'reviewed_edition', provider_history:'unknown'} as const;
const sourceRoot='https://huggingface.co/datasets/Anthropic/EconomicIndex/';
const label='Customer Support & Service Operations';
const topic='61600610-d9a1-5a50-bb9d-a036200a56d4';

export function comparison(support:Pair,pool:Pair,basis:Basis) {
  const [a,b]=support, [x,y]=pool;
  const rounded=(n:number)=>Number(n.toFixed(3));
  // Compute the change before rounding either endpoint.
  if (basis==='sample') return {percent:[a/100,b/100],change_pp:(b-a)/100};
  return {percent:[rounded(100*a/x),rounded(100*b/y)],change_pp:rounded(100*(b*x-a*y)/(x*y))};
}

export function formatted(value:ReturnType<typeof comparison>,basis:Basis) {
  const places=basis==='sample'?2:3;
  const [first,last]=value.percent.map(n=>n.toFixed(places)+'%');
  return {first,last,delta:(value.change_pp>0?'+':'')+value.change_pp.toFixed(3)};
}

function reading(data:Candidate & {edition:string},basis:Basis,origin:string) {
  const {support,pool,revision,sha256,edition}=data;
  const fixed=links(root+'/v/'+edition,basis), check=links(root+'/check/'+edition,basis);
  const values=comparison(support,pool,basis);
  const {first,last,delta}=formatted(values,basis);
  const denominator=basis==='sample'?'full sampled API traffic':'sum of the 20 published topic shares';
  // The supplier may correct this same pair in a later release. Legacy
  // descriptors keep their original citation and data guide unchanged.
  const issued=data.source?.release ?? '2026-10';
  const release='release-'+issued, version='v'+(data.source?.version ?? '1.0');
  const guideRef=data.source ? revision : 'main';
  const source={
    title:'Anthropic Economic Index data', homepage:'https://www.anthropic.com/economic-index',
    release,version,
    revision,sha256, file:'1p_api.csv',url:sourceRoot+'resolve/'+revision+'/'+version+'/1p_api.csv',
    guide:sourceRoot+'blob/'+guideRef+'/'+version+'/README.md',license:'CC BY',
    credit:'Anthropic ('+issued.slice(0,4)+'). Anthropic Economic Index data, '+release+', '+version+'.',
    changes:'Augnes selected the global rows, translated the labels and calculated shares and changes.',
    selector:{geo_id:'GLOBAL',geo_level:'global',category_name:'request',hierarchy_level:2,metric_id:'pct',node_external_id:topic},
  };
  const text='Augnes Agent Watch · '+label+' · Sep to Oct 2026 · global first-party API, excluding Claude Code · '+
    denominator+' · '+first+' → '+last+' ('+delta+' pp). '+source.credit+' '+source.homepage+' · '+source.license+
    ' · Augnes calculations. '+origin+fixed.html+' · Recheck '+origin+check.html;
  return {
    schema:'augnes.agent-watch.public-reading.v1',access:'public_read',edition,basis,
    topic:label,months:['2026-09','2026-10'],denominator,values,
    sample:{support_bp:support,published_total_bp:pool,topics:20,
      unit:'One sampled global first-party API request and response pair, excluding Claude Code.',
      sampling:'Fixed hourly sampling gives quieter hours more weight.'},
    formula:'One basis point is 0.01 percentage point. Use support_bp / 100 or 100 × support_bp / published_total_bp. Subtract before rounding.',
    limits:'These shares cannot establish request volume, who made requests, time spent or issues resolved.',
    source,coverage,
    citation:{origin,html:fixed.html,json:fixed.json,check_html:check.html,check_json:check.json,text},
    bases:{sample:links(root+'/v/'+edition,'sample'),topics:links(root+'/v/'+edition,'topics')},
  };
}

export type Reading = ReturnType<typeof reading>;
type State='current'|'corrected'|'unknown'|'hold'|'withdrawn'|'off';
function notice(state:State,basis:Basis,pin?:string) {
  const recognized=state==='current' || state==='corrected';
  return {schema:'augnes.agent-watch.public-check.v1',state,reusable:state==='current',basis,coverage,
    ...(recognized && pin ? {checked_edition:pin,current:links(root,basis)} : {})};
}
export type Notice = ReturnType<typeof notice>;

export function lookup(env:Environment,url:URL,origin:string) {
  const match=!url.search && pattern.exec(url.pathname);
  if (!match) return;
  const [,kind,pin,topics,suffix]=match;
  const basis=topics?'topics':'sample';
  const data=reviewed(env);
  const state:State=typeof data==='string'?data: !pin || pin===data.edition?'current':
    data.supersedes.includes(pin)?'corrected':'unknown';
  const status=state==='current' || (state==='corrected' && kind==='check')?200:
    state==='hold'?503:state==='withdrawn'?410:404;
  const page=url.pathname.slice(0,url.pathname.length-(suffix?.length??0));
  const body=typeof data==='object' && state==='current' && kind!=='check'
    ? reading(data,basis,origin) : notice(state,basis,pin);
  return {status,body,page,ko:suffix==='.ko',json:suffix==='.json'};
}
