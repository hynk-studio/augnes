import { businessAccess, businessConfigured, businessLinks, businessPath, businessPeriods, type BusinessReading } from './agent-watch-btos';
import { modelAccess, modelLinks, modelPath } from './agent-watch-models';
import { watchRequest, watchEntry, watchlist, watchCheck, watchUpdates } from './agent-watch-watchlist';
import { followEntry, followRequest, followups, type Followups } from './agent-watch-followups';
import { highlightEntry, highlightRequest, highlightState, highlights, type Highlights } from './agent-watch-highlights';
import { createHash } from 'node:crypto';
import { roundedShare, subjects, support as customer, topicMatrix, topicPin, type Matrix, type Subject } from './agent-watch-topics';
import { compareSources, dataUse, globalGrants, sourceGrants, sourceLinks, sourceRequest } from './agent-watch-sources';
import { pausedComparisons, trendEntry, trendRequest, trends } from './agent-watch-trends';
import type { Environment } from './access';

// Each adjacent pair owns its citation history. The series digest protects
// the collection as a whole, but never replaces a pair's edition.
const board = '/agent-watch/compare';
const digest = /^[0-9a-f]{64}$/;
const pattern = /^\/agent-watch\/([a-z-]+)(?:\/(v|check)\/([0-9a-f]{64})|\/m\/([0-9]{4}-(?:0[1-9]|1[0-2])))?(\/topics)?(?:\/(up|down|flat|reversals))?(\.json|\.ko)?$/;
type Pair = [number, number];
type Source = {release:string; version:string};
type Candidate = {revision:string; sha256:string; support:Pair; pool:Pair; supersedes:string[]; source?:Source};
type Months = [string,string];
type Approved = Candidate & {edition:string; months:Months};
type HoldReason='coverage'|'method';
export type Entry = Approved | {months:Months; hold:string[]; reason?:HoldReason};
export type Basis = 'sample' | 'topics';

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

const original:Months=['2026-09','2026-10'];
const monthNames='January February March April May June July August September October November December'.split(' ');

function monthAt(i:number) {
  const zeroBased = 3+i; // The first reviewed month is April 2026.
  return (2026+Math.floor(zeroBased/12))+'-'+String(zeroBased%12+1).padStart(2,'0');
}

function fingerprint(raw:string,series=false) {
  const domain=series?'augnes.agent-watch.series.v1':'augnes.agent-watch.support.v1';
  return createHash('sha256').update(domain+'\n'+raw).digest('hex');
}

function approved(item:Candidate & {months?:Months},expected:Months):Approved|undefined {
  const {revision,sha256,support,pool,supersedes,source,months}=item;
  const raw=JSON.stringify(item);
  const legacy=expected[1]===original[1];
  if (raw.length>4096 || raw!==JSON.stringify({revision,sha256,support,pool,supersedes,source,months}) ||
      typeof revision!=='string' || !/^[0-9a-f]{40}$/.test(revision) ||
      typeof sha256!=='string' || !digest.test(sha256) ||
      !validPair(support) || !validPair(pool) ||
      pool.some((total,i)=>!total || total<support[i]) ||
      !Array.isArray(supersedes) || supersedes.some(pin=>typeof pin!=='string' || !digest.test(pin))) return;
  // Sep-Oct keeps its exact old bytes, even inside a series.
  if (legacy) {
    if (months!==undefined || (source!==undefined && (!supersedes.length || !validSource(source)))) return;
  } else if (JSON.stringify(months)!==JSON.stringify(expected) ||
             !validSource(source) || source.release<expected[1]) return;
  return {revision,sha256,support,pool,supersedes,source,edition:fingerprint(raw),months:expected};
}

function entries(raw:string,series:boolean):Entry[]|undefined {
  const doc=JSON.parse(raw);
  const items=series?doc.series:[doc];
  // Reject duplicate keys and noncanonical envelopes before interpreting any member.
  if (!Array.isArray(items) || items.length>119 || (series && items.length<6) ||
      raw!==JSON.stringify(series?{series:items}:doc)) return;
  const rows:Entry[]=[], pins=new Set<string>();
  for (const [i,item] of items.entries()) {
    if (!item || typeof item!=='object' || Array.isArray(item)) return;
    const months:Months=series?[monthAt(i),monthAt(i+1)]:original;
    let ids:string[];
    if (series && 'hold' in item) {
      // A reason is optional and must be in the same reviewed envelope as this pair.
      const {hold,reason}=item;
      if (reason!==undefined && reason!=='coverage' && reason!=='method') return;
      const line=JSON.stringify(item);
      if (line.length>4096 || line!==JSON.stringify({months,hold,reason}) || !Array.isArray(hold) ||
          !hold.length || hold.some(pin=>typeof pin!=='string' || !digest.test(pin))) return;
      rows.push({months,hold,reason});
      ids=hold;
    } else {
      const row=approved(item,months), previous=rows[i-1];
      if (!row || previous && 'edition' in previous &&
          (previous.support[1]!==row.support[0] || previous.pool[1]!==row.pool[0])) return;
      rows.push(row);
      ids=[row.edition,...row.supersedes];
    }
    for (const id of ids) {
      if (pins.has(id)) return;
      pins.add(id);
    }
  }
  return rows;
}

// The host supplies the approved digest independently of the projected data.
// A review pause or withdrawal takes effect even when the data is removed.
function reviewed(env:Environment) {
  const raw=env.AGENT_WATCH_SUPPORT, review=env.AGENT_WATCH_REVIEW;
  if (review==='withdrawn') return 'withdrawn';
  if (!raw && !review) return 'off';
  if (!raw || raw.length>65536 || !review || review==='hold') return 'hold';
  const series=raw.startsWith('{"series":');
  if (review!=='sha256:'+fingerprint(raw,series)) return 'hold';
  try {
    const rows=entries(raw,series);
    if (!rows) return 'hold';
    const matrix=series?topicMatrix(env,rows):undefined;
    return {series,rows,matrix,current:rows.filter((row):row is Approved=>'edition' in row)};
  } catch { return 'hold'; }
}

const tokenise=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
const common=new Set(tokenise('agent watch monthly compare shares topics api requests request anthropic in 에이전트 워치 에이전트워치 요청 중 비중 주제 비교'));
const sourceTerms=new Set(tokenise('source sources product products 출처 출처별 제품별 제품'));
const trendTerms=new Set(tokenise('trend trends rank ranks ranking 추세 순위'));
const searchable=subjects.map(subject=>({
  subject,words:new Set(tokenise([subject.label,subject.slug,subject.en,subject.ko,subject.ko.replace(/ /g,'')].join(' '))),
}));

function dateKeywords(month:string) {
  const [year,mm]=month.split('-');
  const name=monthNames[Number(mm)-1].toLowerCase();
  return [year,year+'년',mm,mm+'월',Number(mm)+'월',name,name.slice(0,3)];
}

export function hasOverview(env:Environment) {
  const result=reviewed(env);
  return (typeof result!=='string' && !!result.current.length) || typeof modelAccess(env)!=='string' || typeof businessAccess(env)!=='string';
}

export function agentWatchDiscovery(env:Environment,query='') {
  const term=tokenise(query).join(' ');
  const general=['agent watch','에이전트 워치','에이전트워치','ai usage','ai 사용'].includes(term);
  const business=typeof businessAccess(env)!=='string'?businessLinks:undefined;
  const businessEntry=business?{title:'Agent Watch · U.S. business AI use',...business}:undefined;
  if (['census','us census','btos','btos q7','business ai','business ai use','us business ai use','u s business ai use',
      '미국 기업','기업 ai 활용','미국 기업 ai 활용','미국 인구조사국'].includes(term)) return businessEntry;
  const models=typeof modelAccess(env)!=='string'?modelLinks:undefined;
  const modelEntry=models?{title:'Agent Watch · Downloadable model weights',...models}:undefined;
  if (['epoch ai','model access','open weights','모델 공개','가중치 공개'].includes(term)) return modelEntry;
  const result=reviewed(env);
  const start=links('/agent-watch','sample');
  const home={title:'Agent Watch',...start};
  if (typeof result==='string' || !result.current.length) {
    if (businessEntry) {
      if (!query) return {...businessEntry,start,models};
      return general?home:undefined;
    }
    if (!modelEntry) return;
    if (!query) return {...modelEntry,start};
    return general && !['ai usage','ai 사용'].includes(term)?home:undefined;
  }
  // Preserve the old default reading for topic-specific queries and direct clients.
  if (general) return home;
  let subject=result.matrix?undefined:customer;
  let ending='';
  let wantsTrends=false, wantsSources=false, wantsList=false;
  let byRank=false;
  let feature:Highlights['filter']|undefined;
  let follow:Followups['filter']|undefined;
  if (query) {
    const termsQuery=result.matrix?query.replace(/\b20 (?=(?:api )?topics\b)/gi,''):query;
    const words=tokenise(termsQuery.replace(/([0-9]{4}년)(?=[0-9])/gu,'$1 '));
    if (!words.length) return;
    const dates=words.filter(term=>/^[0-9]+[년월]?$/.test(term) ||
      monthNames.some(name=>[name.toLowerCase(),name.slice(0,3).toLowerCase()].includes(term)));
    const termsOnly=words.filter(w=>!dates.includes(w) && !common.has(w)).join(' ');
    if (['highlights','monthly highlights','주목할 변화'].includes(termsOnly)) feature='all';
    if (['aligned','같은 방향','동반 변화'].includes(termsOnly)) feature='aligned';
    if (['reversed','reversals','방향 반전'].includes(termsOnly)) feature='reversed';
    if (['widening','엇갈림 확대'].includes(termsOnly)) feature='widening';
    if (['sensitive','분모 민감'].includes(termsOnly)) feature='sensitive';
    if (['follow up','follow ups','followups','후속 관측','변화 추적'].includes(termsOnly)) follow='all';
    if (['new findings','첫 관측'].includes(termsOnly)) follow='new';
    if (['last month','지난달 후속'].includes(termsOnly)) follow='follow';
    if (['sustained','지속 변화'].includes(termsOnly)) follow='sustained';
    if (['unusual','unusual changes','이례적 변화'].includes(termsOnly)) follow='unusual';
    if (['brief','한 달 반전'].includes(termsOnly)) follow='brief';
    wantsList=['watchlist','watch list','saved list','관심 목록','관심목록','관심','관심목록 보기'].includes(termsOnly);
    wantsTrends=!!result.matrix && words.some(term=>trendTerms.has(term));
    byRank=wantsTrends && words.some(term=>term.startsWith('rank') || term==='순위');
    wantsSources=words.some(term=>sourceTerms.has(term));
    const terms=words.filter(term=>!dates.includes(term) && !common.has(term) && !sourceTerms.has(term)
      && !(wantsSources && ['comparison','across','samples','변화'].includes(term))
      && !(wantsTrends && trendTerms.has(term)));
    if (!feature && !follow && !wantsList && terms.length) {
      const matches=searchable.filter(item=>(result.matrix || item.subject===customer) &&
        terms.every(term=>item.words.has(term)));
      if (!matches.length) return;
      if (matches.length===1) subject=matches[0].subject;
    }
    if (dates.length) {
      const matches=(months:string[])=>dates.every(term=>months.some(m=>dateKeywords(m).includes(term)));
      const rows=result.current.slice().reverse();
      const row=rows.find(r=>matches([r.months[1]])) ??
        rows.find(r=>matches([r.months[0]])) ??
        rows.find(r=>r.months[0].slice(0,4)===r.months[1].slice(0,4) && matches(r.months));
      if (!row) return;
      if (result.series) ending='/m/'+row.months[1];
    }
  }
  const html=(subject?.path??board)+ending;
  const title=subject?'Agent Watch · '+subject.en+' in API requests':'Agent Watch · Compare 20 API topics';
  const end=ending.slice(3) || result.current.at(-1)!.months[1];
  const history=result.matrix && trendEntry(result.rows,result.matrix,end,'sample',subject,byRank?'rank':'change');
  const grants=sourceGrants(env);
  const list=result.matrix && watchEntry(result.rows,result.matrix,grants,ending.slice(3) || undefined);
  if (wantsList) return list?{title:'Agent Watch · Watchlist',...list}:undefined;
  const followLinks=result.matrix && followEntry(result.rows,result.matrix,grants,end,'sample',follow);
  if (follow) return followLinks?{title:'Agent Watch · Follow-ups',...followLinks}:undefined;
  const featureLinks=result.matrix && highlightEntry(result.rows,result.matrix,grants,end,'sample',feature);
  if (feature) return featureLinks?{title:'Agent Watch · Monthly highlights',...featureLinks}:undefined;
  const extra=history && typeof grants!=='string'?sourceLinks(history):undefined;
  const productLinks=extra?{source_comparison:extra}:{};
  if (wantsSources) return extra?{title:'Agent Watch · '+(subject?subject.en+' across products':'Compare product samples'),...extra}:undefined;
  if (wantsTrends && history)
    return {title:'Agent Watch · '+(subject?subject.en+' trends':'Topic trends and ranks'),...history,trends:history,...productLinks};
  return {title,html,json:html+'.json',...(history?{trends:history}:{}),...productLinks,
    ...(!query && featureLinks?{highlights:featureLinks}:{}),...(!query && followLinks?{followups:followLinks}:{}),
    ...(!query && list?{watchlist:list}:{}),...(!query?{start,models,business}:{})};
}

function links(path:string,basis:Basis) {
  const html=path+(basis==='topics'?'/topics':'');
  return {html,ko:html+'.ko',json:html+'.json'};
}

const coverage={authority:'Augnes', scope:'reviewed_edition', provider_history:'unknown'} as const;
const sourceRoot='https://huggingface.co/datasets/Anthropic/EconomicIndex/';

// Determine direction before rounding. A small change must not count as flat.
type Direction='up'|'down'|'flat';
export function direction([a,b]:Pair,[x,y]:Pair,basis:Basis):Direction {
  const difference=basis==='topics'?b*x-a*y:b-a;
  return difference>0?'up':difference<0?'down':'flat';
}

export function deltaLabel(change:number,trend:Direction) {
  if (!change && trend!=='flat') return (trend==='up'?'↑':'↓')+' <0.001';
  return (change>0?'+':'')+change.toFixed(3);
}

export function comparison(support:Pair,pool:Pair,basis:Basis) {
  const [a,b]=support, [x,y]=pool;
  // Compute the change before rounding either endpoint.
  if (basis==='sample') return {percent:[a/100,b/100],change_pp:(b-a)/100};
  return {percent:[roundedShare(100*a/x),roundedShare(100*b/y)],change_pp:roundedShare(100*(b*x-a*y)/(x*y))};
}

export function formatted(value:ReturnType<typeof comparison>,basis:Basis) {
  const places=basis==='sample'?2:3;
  const [first,last]=value.percent.map(n=>n.toFixed(places)+'%');
  return {first,last};
}

type Point = {month:string; percent:number|null; change_pp?:number; direction?:Direction; selected?:boolean; links?:ReturnType<typeof links>; related?:ReturnType<typeof related>; use?:ReturnType<typeof dataUse>};

// Project a single topic through the same pair and hold history. The
// previous support descriptor and its fixed public JSON stay unchanged.
function project(rows:Entry[],matrix:Matrix,subject:Subject):Entry[] {
  const index=subjects.indexOf(subject);
  const pin=(p:string)=>topicPin(subject,p);
  return rows.map((row,i)=>{
    if ('hold' in row) return {...row,hold:row.hold.map(pin)};
    const pair=matrix[i]!;
    return {...row,edition:pin(row.edition),supersedes:row.supersedes.map(pin),
      support:[pair[0][index],pair[1][index]]};
  });
}

function timeline(root:string,rows:Entry[],selected:Months,basis:Basis) {
  // Only approved comparisons provide values. A missing edge has no link,
  // even when one of its endpoints is available from the neighboring pair.
  const points:Point[]=[rows[0].months[0],...rows.map(r=>r.months[1])].map(month=>
    ({month,percent:null,...(selected.includes(month)?{selected:true}:{})}));
  for (const [i,row] of rows.entries()) {
    if ('hold' in row) continue;
    const {percent:[start,end],change_pp}=comparison(row.support,row.pool,basis);
    points[i].percent=start;
    points[i+1].percent=end;
    points[i+1].change_pp=change_pp;
    const trend=direction(row.support,row.pool,basis);
    if (!change_pp && trend!=='flat') points[i+1].direction=trend;
    points[i+1].links=links(root+'/v/'+row.edition,basis);
  }
  return points;
}

function datePhrase([a,b]:Months) {
  const short=(month:string)=>monthNames[Number(month.slice(5))-1].slice(0,3);
  const startYear=a.slice(0,4), endYear=b.slice(0,4);
  return short(a)+(startYear===endYear?'':' '+startYear)+' to '+short(b)+' '+endYear;
}

// Offer the same adjacent interval, never a default longer span. Neither
// these links nor changing reuse guidance belongs to a fixed JSON citation.
function related(env:Environment,entries:Entry[],matrix:Matrix,row:Approved,basis:Basis,subject?:Subject) {
  const grants=globalGrants(env);
  if (highlightState(grants) || !matrix[entries.findIndex(e=>e.months[1]===row.months[1])]) return;
  const product='/agent-watch/sources'+(subject?'/'+subject.slug:'')+'/m/'+row.months[1]+'/1m';
  return {products:links(product,basis),
    watchlist:watchEntry(entries,matrix,grants,row.months[0],basis,subject?[subject.slug]:undefined)};
}

function reading(subject:Subject,data:Approved,basis:Basis,origin:string,series?:Entry[],
                 actions?:ReturnType<typeof related>) {
  const {support,pool,revision,sha256,edition}=data;
  const {path:root,label,id:topic}=subject;
  const legacy=subject===customer;
  const fixed=links(root+'/v/'+edition,basis), check=links(root+'/check/'+edition,basis);
  const values=comparison(support,pool,basis);
  const {first,last}=formatted(values,basis);
  const delta=deltaLabel(values.change_pp,direction(support,pool,basis));
  const denominator=basis==='sample'?'full sampled API traffic':'sum of the 20 published topic shares';
  // The supplier may correct this same pair in a later release. Legacy
  // descriptors keep their original citation and data guide unchanged.
  const issued=data.source?.release ?? '2026-10';
  const release='release-'+issued, version='v'+(data.source?.version ?? '1.0');
  const guideRef=legacy && !data.source?'main':revision;
  const source={
    title:'Anthropic Economic Index data', homepage:'https://www.anthropic.com/economic-index',
    release,version,
    revision,sha256, file:'1p_api.csv',url:sourceRoot+'resolve/'+revision+'/'+version+'/1p_api.csv',
    guide:sourceRoot+'blob/'+guideRef+'/'+version+'/README.md',license:'CC BY',
    credit:'Anthropic ('+issued.slice(0,4)+'). Anthropic Economic Index data, '+release+', '+version+'.',
    changes:'Augnes selected the global rows, translated the labels and calculated shares and changes.',
    selector:{geo_id:'GLOBAL',geo_level:'global',category_name:'request',hierarchy_level:2,metric_id:'pct',node_external_id:topic},
  };
  const points=series && timeline(root,series,data.months,basis);
  const paused=series && pausedComparisons(series);
  const active=points?.find(p=>p.month===data.months[1]);
  if (active?.links) {
    active.related=actions;
    active.use=dataUse(revision,version);
  }
  const text='Augnes Agent Watch · '+label+' · '+datePhrase(data.months)+' · global first-party API, excluding Claude Code · '+
    denominator+' · '+first+' → '+last+' ('+delta+' pp). '+source.credit+' '+source.homepage+' · '+source.license+
    ' · Augnes calculations. '+origin+fixed.html+' · Recheck '+origin+check.html;
  return {
    schema:legacy?'augnes.agent-watch.public-reading.v1':'augnes.agent-watch.topic-reading.v1',access:'public_read',edition,basis,
    topic:label,months:data.months,denominator,values,
    sample:{...(legacy?{support_bp:support}:{topic_bp:support}),published_total_bp:pool,topics:20,
      unit:'One sampled global first-party API request and response pair, excluding Claude Code.',
      sampling:'Fixed hourly sampling gives quieter hours more weight.'},
    formula:'One basis point is 0.01 percentage point. Use support_bp / 100 or 100 × support_bp / published_total_bp. Subtract before rounding.'
      .replaceAll('support_bp',legacy?'support_bp':'topic_bp'),
    limits:'These shares cannot establish request volume, who made requests, time spent or issues resolved.',
    source,coverage,
    citation:{origin,html:fixed.html,json:fixed.json,check_html:check.html,check_json:check.json,text},
    bases:{sample:links(root+'/v/'+edition,'sample'),topics:links(root+'/v/'+edition,'topics')},
    ...(points?{timeline:points}:{}),...(paused?.length?{paused}:{}),
  };
}

export type Reading = ReturnType<typeof reading>;
type State='current'|'corrected'|'unknown'|'hold'|'withdrawn'|'off';
function notice(root:string,state:State,basis:Basis,pin?:string,months?:Months) {
  const recognized=state==='current' || state==='corrected';
  return {schema:'augnes.agent-watch.public-check.v1',state,reusable:state==='current',basis,coverage,
    ...(months?{months}:{}),
    ...(recognized && pin ? {checked_edition:pin,current:links(months?root+'/m/'+months[1]:root,basis)} : {})};
}
export type Notice = ReturnType<typeof notice>;

export type Filter='all'|Direction|'reversals';

function compareLinks(end:string,basis:Basis,filter:Filter='all') {
  const path=board+'/m/'+end+(basis==='topics'?'/topics':'')+(filter==='all'?'':'/'+filter);
  return links(path,'sample');
}

function overview(entries:Entry[],matrix:Matrix,row:Approved,basis:Basis,filter:Filter,env:Environment) {
  const end=row.months[1], pair=matrix[entries.indexOf(row)]!;
  const other=basis==='sample'?'topics':'sample';
  const all=subjects.map((subject,index)=>{
    const valuesBP:Pair=[pair[0][index],pair[1][index]];
    const values=comparison(valuesBP,row.pool,basis);
    const trend=direction(valuesBP,row.pool,basis), alternate=direction(valuesBP,row.pool,other);
    const fixed=subject.path+'/v/'+topicPin(subject,row.edition);
    return {id:subject.id,topic:subject.label,en:subject.en,ko:subject.ko,slug:subject.slug,
      values,direction:trend,other_direction:alternate,
      reversal:trend!=='flat' && alternate!=='flat' && trend!==alternate,
      other_change_pp:comparison(valuesBP,row.pool,other).change_pp,links:links(fixed,basis)};
  });
  // A filter never rescales the bars or changes the direction counts.
  const selected=(key:Filter)=>all.filter(r=>key==='all' || (key==='reversals'?r.reversal:r.direction===key));
  const filters=(['all','up','down','flat','reversals'] as const).map(key=>({
    key,count:selected(key).length,links:compareLinks(end,basis,key),
  }));
  const rows=selected(filter).sort((a,b)=>Math.abs(b.values.change_pp)-Math.abs(a.values.change_pp));
  return {schema:'augnes.agent-watch.comparison.v1' as const,access:'public_read',months:row.months,
    basis,filter,filters,rows,paused:pausedComparisons(entries),published_total_bp:row.pool,related:related(env,entries,matrix,row,basis),
    use:dataUse(row.revision,'v'+(row.source?.version??'1.0')),
    trends:trendEntry(entries,matrix,end,basis),highlights:highlightEntry(entries,matrix,globalGrants(env),end,basis),
    scope:'Global first-party API sample excluding Claude Code. Directions before rounding. Changes rounded to 0.001 percentage points.',
    source:{title:'Anthropic Economic Index data',revision:row.revision,sha256:row.sha256,license:'CC BY'},
    max_abs_pp:Math.max(...all.map(r=>Math.abs(r.values.change_pp))),
    bases:{sample:compareLinks(end,'sample',filter),topics:compareLinks(end,'topics',filter)},
    periods:entries.map(e=>({months:e.months,...('hold' in e?{}:{links:compareLinks(e.months[1],basis,filter)})}))};
}
export type Overview=ReturnType<typeof overview>;

function frontPage(env:Environment,entries:Entry[],matrix:Matrix,row:Approved) {
  const view=overview(entries,matrix,row,'sample','all',env);
  const lead=(direction:Direction)=>view.rows.find(item=>item.direction===direction);
  const reversal=view.rows.find(item=>item.reversal);
  const grants=sourceGrants(env);
  return {
    months:view.months,basis:view.basis,source:view.source,use:view.use,scope:view.scope,
    selection:'Largest increase and decrease in sample share. First opposite sign by absolute sample change. Ties follow roster order.',
    filters:view.filters,increase:lead('up'),decrease:lead('down'),reversal,
    topics:view.rows.map(({slug,en,ko,links})=>({slug,en,ko,links})),
    products:view.related?.products,watchlist:view.related?.watchlist,highlights:view.highlights,
    korea:view.related && typeof grants!=='string' && grants.korea.state==='current'?
      {...view.related.products,fragment:'korea',scope:'Separate Korean customer activity. Native months and quarters.'}:undefined,
  };
}
type FrontPage=ReturnType<typeof frontPage>;

// A directory item describes one citable measurement, never a synthetic index.
// The board is optional even when the support sample itself is readable.
function apiObservation(result:Exclude<ReturnType<typeof reviewed>,string>, row:Approved) {
  const latest=result.rows.at(-1)!;
  const paused=pausedComparisons(result.rows);
  const full=direction(row.support,row.pool,'sample'), within=direction(row.support,row.pool,'topics');
  return {
    id:'api-support' as const,source:'Anthropic Economic Index',edition:row.edition,
    period:row.months,denominator:'Worldwide first-party API sample excluding Claude Code',
    measure:'Customer support share',basis:'sample' as const,...comparison(row.support,row.pool,'sample'),
    within_topics:result.matrix?{
      basis:'topics' as const,denominator:'Sum of the 20 published topic shares in each month',
      ...comparison(row.support,row.pool,'topics'),direction:within,
      reversal:full!=='flat' && within!=='flat' && full!==within,
      citation:links(customer.path+'/v/'+row.edition,'topics'),check:links(customer.path+'/check/'+row.edition,'topics'),
    }:undefined,
    citation:links(customer.path+'/v/'+row.edition,'sample'),check:links(customer.path+'/check/'+row.edition,'sample'),
    status:'hold' in latest?'last_comparable' as const:'current' as const,paused,
    comparison:result.matrix?compareLinks(row.months[1],'sample'):undefined,
  };
}

function modelObservation(data:Exclude<ReturnType<typeof modelAccess>,string>) {
  const {check,...citation}=data.citation;
  return {
    id:'model-access' as const,source:data.source,edition:data.edition,
    period:data.quarters.map(q=>q.period),denominator:'All listed models in each publication quarter, including unknowns',
    measure:'Explicitly downloadable weights including restricted use',
    counts:data.quarters.map(q=>q.downloadable+'/'+q.total),
    percent:data.quarters.map(q=>q.share_bp/100),change_pp:data.change_bp/100,
    status:'current' as const,citation,check,
  };
}
export type Observation=BusinessReading|ReturnType<typeof apiObservation>|ReturnType<typeof modelObservation>;

function directory(env:Environment) {
  const api=reviewed(env), model=modelAccess(env), business=businessAccess(env);
  const observations:Observation[]=[];
  if (typeof business!=='string') observations.push(business.data);
  let summary:FrontPage|undefined;
  if (typeof api!=='string') {
    const row=api.current.at(-1);
    if (row) {
      observations.push(apiObservation(api,row));
      // Older pairs can still be cited. Never put an earlier leaderboard in the latest slot.
      if (api.matrix && row===api.rows.at(-1)) summary=frontPage(env,api.rows,api.matrix,row);
    }
  }
  if (typeof model!=='string') observations.push(modelObservation(model));
  if (!observations.length) {
    if (business==='hold' || api==='hold' || model==='hold' || typeof api!=='string') return 'hold';
    return business==='withdrawn' || api==='withdrawn' || model==='withdrawn'?'withdrawn':'off';
  }
  return {schema:'augnes.agent-watch.directory.v1' as const,access:businessConfigured(env)?'private_preview' as const:'public_read' as const,
    observations,...summary,
    business:typeof business==='string'?undefined:{id:business.data.id,...businessPeriods(business.data)},
    models:typeof model==='string'?undefined:model};
}
export type Directory=Exclude<ReturnType<typeof directory>,string>;

export function lookup(env:Environment,url:URL,origin:string) {
  if (url.search) return;
  const first=/^\/agent-watch(\.ko|\.json)?$/.exec(url.pathname);
  const models=modelPath.exec(url.pathname);
  const business=businessPath.exec(url.pathname);
  if (first || models || business) {
    const suffix=first?.[1]??models?.[3]??business?.[3]??'';
    const page=url.pathname.slice(0,url.pathname.length-suffix.length);
    const root=first?'/agent-watch':business?businessLinks.html:modelLinks.html;
    const serve=(body:Directory|BusinessReading|Exclude<ReturnType<typeof modelAccess>,string>|(Notice & {access?:'private_preview'}),status=200)=>
      ({body,status,page,ko:suffix==='.ko',json:suffix==='.json',subject:undefined,back:undefined});
    const unavailable=(state:State)=>serve(notice(root,state,'sample'),state==='hold'?503:state==='withdrawn'?410:404);
    if (business) {
      const result=businessAccess(env);
      if (typeof result==='string') return unavailable(result);
      const {data,supersedes}=result, [,kind,pin]=business;
      if (pin && pin!==data.edition && !supersedes.includes(pin)) return unavailable('unknown');
      const corrected=!!pin && data.edition!==pin;
      if (kind==='check' || corrected) {
        const check=notice(root,corrected?'corrected':'current','sample',pin);
        return serve({...check,access:'private_preview' as const},kind==='v'?404:200);
      }
      if (kind==='v') return serve(data);
      const live={...data,...businessPeriods(data)};
      return serve(live);
    }
    if (models) {
      const data=modelAccess(env);
      if (typeof data==='string') return unavailable(data);
      if (models[2] && models[2]!==data.edition) return unavailable('unknown');
      return serve(models[1]==='check'?notice(root,'current','sample',data.edition):data);
    }
    const data=directory(env);
    return typeof data==='string'?unavailable(data):serve(data);
  }
  const list=watchRequest(url.pathname);
  if (list) {
    const result=reviewed(env);
    const {suffix,basis}=list;
    const page=url.pathname.slice(0,url.pathname.length-suffix.length);
    const data=typeof result==='string'?result:!result.matrix?
      (env.AGENT_WATCH_TOPICS || env.AGENT_WATCH_TOPICS_REVIEW?'hold':'off'):
      list.check?watchCheck(result.rows,list):watchlist(result.rows,result.matrix,globalGrants(env),list);
    const view=list.updates && typeof data!=='string' && 'rows' in data?watchUpdates(data):data;
    const status=view==='withdrawn'?410:view==='hold'?503:typeof view==='string'?404:200;
    const body=typeof view==='string'?notice('/agent-watch/watchlist',view,basis):view;
    return {body,status,page,ko:suffix==='.ko',json:suffix==='.json',subject:undefined,back:undefined};
  }
  const feature=highlightRequest(url.pathname),follow=followRequest(url.pathname);
  if (feature || follow) {
    const result=reviewed(env);
    const {suffix,basis}=feature??follow!;
    const page=url.pathname.slice(0,url.pathname.length-suffix.length);
    const read=(entries:Entry[],matrix:Matrix)=>{
      const grants=globalGrants(env);
      if (follow) {
        const view=followups(entries,matrix,grants,follow);
        if (!view || typeof view==='string') return view;
        return {...view,watchlist:watchEntry(entries,matrix,grants,view.months.at(-1),basis)};
      }
      const view=highlights(entries,matrix,grants,feature!);
      if (!view || typeof view==='string') return view;
      return {...view,followups:followEntry(entries,matrix,grants,view.months[2],basis)};
    };
    const view=typeof result==='string'?result:result.matrix?read(result.rows,result.matrix):
      (env.AGENT_WATCH_TOPICS || env.AGENT_WATCH_TOPICS_REVIEW?'hold':'off');
    if (!view) return;
    const root=follow?'/agent-watch/followups':'/agent-watch/highlights';
    const body=typeof view==='string'?notice(root,view,basis):view;
    const status=view==='withdrawn'?410:view==='off'?404:view==='hold'?503:200;
    return {body,status,page,ko:suffix==='.ko',json:suffix==='.json',subject:undefined,back:undefined};
  }
  const source=sourceRequest(url.pathname);
  const request=source?.req??trendRequest(url.pathname);
  if (request) {
    const result=reviewed(env);
    const state=typeof result==='string'?result:result.matrix?undefined:
      (env.AGENT_WATCH_TOPICS || env.AGENT_WATCH_TOPICS_REVIEW?'hold':'off');
    const view=typeof result!=='string' && result.matrix?trends(result.rows,result.matrix,request):state;
    if (!view) return;
    const {suffix,basis,subject}=request;
    const page=url.pathname.slice(0,url.pathname.length-suffix.length);
    const grants=sourceGrants(env);
    const featureLinks=source && typeof view!=='string' && typeof result!=='string' && result.matrix?
      highlightEntry(result.rows,result.matrix,grants,view.months[view.span],basis):undefined;
    const stateOrBody=typeof view==='string'?view:
      source?(typeof grants==='string'?grants:{...compareSources(view,grants,source.filter),highlights:featureLinks}):
      typeof grants==='string'?view:{...view,source_comparison:sourceLinks(subject?view.rows[0].links:view.board)};
    const body=typeof stateOrBody==='string'?notice(source?'/agent-watch/sources':'/agent-watch/trends',stateOrBody,basis):stateOrBody;
    const status=stateOrBody==='withdrawn'?410:stateOrBody==='off'?404:stateOrBody==='hold'?503:200;
    return {status,body,page,subject,ko:suffix==='.ko',json:suffix==='.json',back:undefined};
  }
  const match=pattern.exec(url.pathname);
  if (!match) return;
  const [,slug,kind,pin,month,topics,filter,suffix]=match;
  const comparing=slug==='compare';
  const subject=subjects.find(s=>s.slug===slug);
  if ((comparing && kind) || (!comparing && (!subject || filter))) return;
  const root=subject?.path??board;
  const basis=topics?'topics':'sample';
  const result=reviewed(env);
  let state:State, row:Entry|undefined, series:Entry[]|undefined;
  if (typeof result==='string') state=result;
  else if (subject!==customer && !result.matrix) {
    state=env.AGENT_WATCH_TOPICS || env.AGENT_WATCH_TOPICS_REVIEW?'hold':'off';
  } else {
    const rows=subject && subject!==customer && result.matrix?project(result.rows,result.matrix,subject):result.rows;
    if (result.series) series=rows;
    if (month) {
      row=series?.find(r=>r.months[1]===month);
      if (!row) return;
    } else if (pin) {
      row=rows.find(r=>'hold' in r?r.hold.includes(pin):r.edition===pin || r.supersedes.includes(pin));
    } else row=rows.filter(r=>'edition' in r).at(-1);
    if (!row) state=pin?'unknown':'hold';
    else if ('hold' in row) state='hold';
    else state=pin && pin!==row.edition?'corrected':'current';
  }
  const status=state==='current' || (state==='corrected' && kind==='check')?200:
    state==='hold'?503:state==='withdrawn'?410:404;
  const page=url.pathname.slice(0,url.pathname.length-(suffix?.length??0));
  const navigation=kind==='v' && suffix==='.json'?undefined:series;
  const matrix=typeof result==='string'?undefined:result.matrix;
  const body=row && 'edition' in row && state==='current' && kind!=='check'
    ? subject?reading(subject,row,basis,origin,navigation,
          navigation && matrix?related(env,navigation,matrix,row,basis,subject):undefined)
      : overview(series!,matrix!,row,basis,(filter??'all') as Filter,env)
    : notice(root,state,basis,pin,series?row?.months:undefined);
  const back=matrix && subject && row && 'edition' in row?compareLinks(row.months[1],basis):undefined;
  return {status,body,page,ko:suffix==='.ko',json:suffix==='.json',subject,back};
}
