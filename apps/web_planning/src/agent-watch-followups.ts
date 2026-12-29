import type { Basis, Entry } from './agent-watch';
import { subjects, type Matrix } from './agent-watch-topics';
import type { sourceGrants, SourceView } from './agent-watch-sources';
import { classify, highlightLinks, highlightState, monthlySources } from './agent-watch-highlights';

const products=['api','code','chat'] as const;
const filters=['all','new','follow','sustained','unusual','brief'] as const;
type Filter=typeof filters[number];
type Product=typeof products[number];
type Grants=Exclude<ReturnType<typeof sourceGrants>,string>;
type SourceRow=SourceView['rows'][number];
type Outcome='continued'|'reversed'|'flat'|'mixed'|'narrowed'|'break';
type Signal=ReturnType<typeof classify>['signal'];
const pattern=/^\/agent-watch\/followups(?:\/m\/(2026-(?:0[6-9]|10))(\/topics)?(?:\/(new|follow|sustained|unusual|brief))?)?(\.json|\.ko)?$/;

export function followRequest(path:string) {
  const match=pattern.exec(path);
  if (!match) return;
  const [,end,pool,filter,suffix]=match;
  return {end,basis:(pool?'topics':'sample') as Basis,filter:(filter??'all') as Filter,suffix:suffix??''};
}

export function followLinks(end:string,basis:Basis,filter:Filter='all') {
  const html='/agent-watch/followups/m/'+end+(basis==='topics'?'/topics':'')+(filter==='all'?'':'/'+filter);
  return {html,ko:html+'.ko',json:html+'.json'};
}

function available(matrix:Matrix,i:number) {
  return i>=1 && i<matrix.length && matrix.slice(0,i+1).every(Boolean);
}

export function followEntry(entries:Entry[],matrix:Matrix,grants:Grants|string,end:string,basis:Basis,filter:Filter='all') {
  if (typeof grants==='string' || highlightState(grants)) return;
  const i=entries.findIndex(e=>e.months[1]===end);
  if (available(matrix,i)) return followLinks(end,basis,filter);
}

// Use integer ratios for strict comparisons, even when a rounded step
// displays as zero. Two denominators can exceed Number's safe precision
// when multiplied. Only these cross-products need BigInt.
function magnitude(vectors:number[][],totals:number[],column:number,j:number) {
  const a=vectors[j][column],b=vectors[j+1][column];
  return {n:BigInt(Math.abs(b*totals[j]-a*totals[j+1])),d:BigInt(totals[j]*totals[j+1])};
}
type Fraction=ReturnType<typeof magnitude>;
const greater=(a:Fraction,b:Fraction)=>a.n*b.d>b.n*a.d;

function measure(key:Product,steps:SourceRow[],breaks:boolean[],vectors:number[][],totals:number[],column:number) {
  const moves=steps.map(r=>r[key]!);
  const last=moves.length-1,start=breaks.lastIndexOf(true)+1;
  const {direction,change_pp}=moves[last];
  let run=0;
  if (direction!=='flat')
    for (let j=last;j>=start && moves[j].direction===direction;j--) run++;
  const size=(i:number)=>magnitude(vectors,totals,column,i);
  let peak:number|null=null;
  for (let j=start;j<last;j++) if (peak===null || greater(size(j),size(peak))) peak=j;
  const prior_count=Math.max(0,last-start);
  return {
    percent:[moves[0].percent[0],...moves.map(m=>m.percent[1])],
    direction,change_pp,run,break:breaks[last],prior_count,
    prior_max_pp:peak===null?null:Math.abs(moves[peak].change_pp),
    prior_peak_index:peak,unusual:prior_count>=3 && peak!==null && greater(size(last),size(peak)),
  };
}

function events(s:Signal,r:SourceRow) {
  return [
    ...(s.aligned?['aligned:'+s.aligned]:[]),
    ...s.reversed.map(k=>'reversed:'+k+':'+r[k]!.direction),
    ...(s.widening?['widening']:[]),
  ];
}

function record(steps:SourceRow[],breaks:Record<Product,boolean[]>) {
  const last=steps.length-1;
  const signals=steps.slice(1).map((r,j)=>classify(steps[j],r).signal);
  const history=signals.map((s,j)=>events(s,steps[j+1]));
  const current=history.at(-1)!,previous=history.at(-2)??[],baseline=last===1?current:[];
  const earlier=new Set(history.slice(0,-1).flat());
  const first=last>1?current.filter(e=>!earlier.has(e)):[];
  const returning=current.filter(e=>earlier.has(e) && !previous.includes(e));
  const {aligned,opposed}=signals.at(-1)!;
  // A reversal only uses the affected product. Alignment uses one
  // original step, while reversals and widening use two. The follow-up
  // adds one more step. Block the finding, never the unrelated products.
  const crossed=(event:string,at:number)=>{
    const [kind,product]=event.split(':');
    const scope=kind==='reversed'?[product as Product]:products;
    const start=at-(kind==='aligned'?0:1);
    return scope.some(k=>breaks[k].slice(start,last+1).some(Boolean));
  };
  const outcomes:Record<string,Outcome>={};
  for (const token of previous) {
    const [kind,pole,sign]=token.split(':');
    if (crossed(token,last-1)) outcomes[token]='break';
    else if (kind==='aligned') outcomes[token]=!aligned?'mixed':aligned===pole?'continued':'reversed';
    else if (kind==='widening') outcomes[token]=opposed[1]>=opposed[0]?'continued':'narrowed';
    else {
      const after=steps[last][pole as Product]!.direction;
      outcomes[token]=after==='flat'?'flat':after===sign?'continued':'reversed';
    }
  }
  return {current,previous,first,returning,baseline,outcomes,opposed,
    cautions:current.filter(token=>crossed(token,last)),history};
}

// Construct each monthly product projection once. Every window still
// uses only the prefix available through its own ending month.
export function followHistory(entries:Entry[],matrix:Matrix,grants:Grants,endIndex:number,basis:Basis) {
  const views=matrix.slice(0,endIndex+1).map((_,j)=>monthlySources(entries,matrix,grants,j,basis));
  return (end:number)=>series(entries,matrix,grants,end,basis,views.slice(0,end+1));
}

function series(entries:Entry[],matrix:Matrix,grants:Grants,endIndex:number,basis:Basis,views:SourceView[]) {
  const pairs=matrix.slice(0,endIndex+1);
  const boards=views.map(v=>new Map(v.rows.map(r=>[r.id,r])));
  const samples=(key:Product)=>{
    const vectors=key==='api'?[pairs[0]![0],...pairs.map(pair=>pair![1])]:
      grants[key].values!.slice(0,endIndex+2);
    const totals=vectors.map(row=>basis==='sample'?10000:row.reduce((a,b)=>a+b,0));
    const gaps=views.map(v=>v.breaks[key].length>0);
    return {vectors,totals,gaps};
  };
  const panels={api:samples('api'),code:samples('code'),chat:samples('chat')};
  const gaps={api:panels.api.gaps,code:panels.code.gaps,chat:panels.chat.gaps};
  const months=[entries[0].months[0],...views.map(v=>v.months[1])];
  const when=(k:Product)=>months.slice(1).filter((_,j)=>gaps[k][j]);
  const rows=subjects.map(({id,slug,en,ko},i)=>{
    const steps=boards.map(m=>m.get(id)!);
    const product=(k:Product)=>measure(k,steps,gaps[k],panels[k].vectors,panels[k].totals,i);
    return {id,slug,en,ko,...record(steps,gaps),api:product('api'),code:product('code'),chat:product('chat'),
      evidence:steps.map(r=>r.links)};
  });
  return {rows,months,breaks:{api:when('api'),code:when('code'),chat:when('chat')},sources:views[0].sources};
}
type Result=ReturnType<typeof series>['rows'][number];

function decisions(r:Result) {
  const product=(k:Product)=>{
    const {direction,run,unusual}=r[k];
    return {direction,run,unusual};
  };
  return {current:r.current,first:r.first,returning:r.returning,outcomes:r.outcomes,
    api:product('api'),code:product('code'),chat:product('chat')};
}
const longest=(r:Result)=>Math.max(...products.map(k=>r[k].run));
const records=(r:Result)=>products.filter(k=>r[k].unusual).length;
const brief=(r:Result)=>r.previous.some(e=>e.startsWith('reversed:') && r.outcomes[e]==='reversed');

export function followups(entries:Entry[],matrix:Matrix,grants:Grants,request:NonNullable<ReturnType<typeof followRequest>>) {
  const blocked=highlightState(grants);
  if (blocked) return blocked;
  const {basis,filter}=request;
  const end=request.end??entries.at(-1)?.months[1];
  const index=entries.findIndex(e=>e.months[1]===end);
  if (!end || index<1) return;
  if (!available(matrix,index)) return 'hold' as const;
  const main=followHistory(entries,matrix,grants,index,basis)(index);
  const other=followHistory(entries,matrix,grants,index,basis==='sample'?'topics':'sample')(index);
  const rows=main.rows.map((r,i)=>{
    const alternate=decisions(other.rows[i]);
    return {...r,alternate,sensitive:JSON.stringify(decisions(r))!==JSON.stringify(alternate)};
  });
  rows.sort((a,b)=>Number(a.slug==='other-unclear')-Number(b.slug==='other-unclear') ||
    records(b)-records(a) || longest(b)-longest(a) || b.first.length-a.first.length || a.id.localeCompare(b.id));
  const selected=(key:Filter)=>rows.filter(r=>{
    switch (key) {
      case 'new':return r.first.length>0;
      case 'follow':return r.previous.length>0;
      case 'sustained':return longest(r)>=2;
      case 'unusual':return records(r)>0;
      case 'brief':return brief(r);
      default:return true;
    }
  });
  const outcomes=rows.flatMap(r=>Object.values(r.outcomes));
  const total=(key:Outcome)=>outcomes.filter(o=>o===key).length;
  const eligible=products.filter(k=>rows[0][k].prior_count>=3);
  return {
    schema:'augnes.agent-watch.followups.v1' as const,access:'public_read',live:true,basis,filter,
    months:main.months,breaks:main.breaks,sources:main.sources,rows:selected(filter),
    current:highlightLinks(end,basis),previous:index===1?null:highlightLinks(entries[index-1].months[1],basis),
    summary:{topics:rows.length,eligible,prior_events:outcomes.length,continued:total('continued'),
      reversed:total('reversed'),mixed:total('mixed'),narrowed:total('narrowed'),flat:total('flat'),break:total('break'),
      returning:rows.filter(r=>r.returning.length).length,sensitive:rows.filter(r=>r.sensitive).length},
    rules:{
      scope:'Global topics in three Anthropic samples. Within-product changes in percentage points. No traffic estimates or significance tests.',
      events:'Monthly highlight tokens since June. Alignment includes polarity, reversal includes product and new direction. Widening counts more opposing pairs.',
      first:'First occurrence in the reviewed window. June is a baseline. Returning requires an intervening absence. Filters count overlapping topics.',
      outcomes:'Follow every previous token once. Continued means the same sign for a reversal, same common direction for alignment or at least as many opposing pairs for widening. A relevant sampling break blocks evaluation.',
      brief:'A product that reversed last month switched back this month. A flat is not a reversal.',
      run:'Count consecutive strict steps in the same direction since the last sampling break. Sustained requires two or more.',
      unusual:'Absolute movement exceeds every earlier magnitude in the same segment, with at least three prior steps. Strict comparison before rounding. prior_peak_index is the zero-based evidence index.',
      sensitive:'The alternative denominator changes a current, new or returning event, a previous outcome, a run, direction or record.',
      order:'Named topics first, then number of records, longest run, new event count and topic ID.',
    },
    filters:filters.map(key=>({key,count:selected(key).length,links:followLinks(end,basis,key)})),
    periods:entries.slice(1).map((e,j)=>({end:e.months[1],
      links:available(matrix,j+1)?followLinks(e.months[1],basis,filter):undefined})),
    bases:{sample:followLinks(end,'sample',filter),topics:followLinks(end,'topics',filter)},
  };
}
export type Followups=Exclude<ReturnType<typeof followups>,string|undefined>;
