import type { Basis, Entry } from './agent-watch';
import { roundedShare, subjects, topicPin, type Matrix, type Subject } from './agent-watch-topics';
import { eventsFor } from './agent-watch-events';

const spans=[1,3,6] as const;
type Span=typeof spans[number];
type Sort='change'|'rank';
const root='/agent-watch/trends';
const pattern=/^\/agent-watch\/trends(?:\/([a-z-]+))?\/m\/([0-9]{4}-(?:0[1-9]|1[0-2]))\/([136])m(\/topics)?(\/rank)?(\.json|\.ko)?$/;

export function trendRequest(path:string) {
  if ([root,root+'.ko',root+'.json'].includes(path))
    return {suffix:path.slice(root.length),basis:'sample' as Basis,sort:'change' as Sort};
  const match=pattern.exec(path);
  if (!match) return;
  const [,slug,end,length,pool,rank,suffix]=match;
  const subject=subjects.find(s=>s.slug===slug);
  if (slug && !subject) return;
  return {end,span:Number(length) as Span,subject,suffix:suffix??'',
    basis:(pool?'topics':'sample') as Basis,sort:(rank?'rank':'change') as Sort};
}

function urls(path:string,basis:Basis,sort:Sort='change') {
  const html=path+(basis==='topics'?'/topics':'')+(sort==='rank'?'/rank':'');
  return {html,ko:html+'.ko',json:html+'.json'};
}

function route(end:string,span:Span,basis:Basis,sort:Sort,subject?:Subject) {
  return urls(root+(subject?'/'+subject.slug:'')+'/m/'+end+'/'+span+'m',basis,sort);
}

// The endpoints could both remain visible via their outside neighbors.
// A window still requires every intervening reviewed comparison.
function available(matrix:Matrix,index:number,span:Span) {
  return index>=span-1 && matrix.slice(index+1-span,index+1).every(Boolean);
}

export function trendEntry(entries:Entry[],matrix:Matrix,end:string,basis:Basis,subject?:Subject,sort:Sort='change') {
  const index=entries.findIndex(r=>r.months[1]===end);
  const span=spans.filter(n=>available(matrix,index,n)).at(-1);
  return span && route(end,span,basis,sort,subject);
}

// All factors are integers <= 10,000. Cross-products for the two
// adjacent changes and the giveback threshold fit in safe integers.
export function analyse(months:string[],vectors:number[][],totals:number[],col:number) {
  const bp=vectors.map(v=>v[col]);
  const ranks=vectors.map((v,i)=>1+v.filter(value=>value>bp[i]).length);
  const diff=(i:number,j:number)=>bp[j]*totals[i]-bp[i]*totals[j];
  const steps=months.slice(1).map((_,i)=>diff(i,i+1));
  const pattern=steps.length===1?'single':steps.every(n=>n>0)?'up':steps.every(n=>n<0)?'down':
    steps.every(n=>n===0)?'flat':'mixed';
  const turns=steps.slice(1).flatMap((after,i)=>{
    const before=steps[i];
    if (!before || !after || (before>0)===(after>0)) return [];
    const spike=before>0 && 200*before>=totals[i]*totals[i+1] &&
      -2*after*totals[i]>=before*totals[i+2];
    return [{month:months[i+1],kind:before>0?'peak':'trough',spike}];
  });
  const last=months.length-1;
  const delta=diff(0,last);
  const percent=bp.map((v,i)=>roundedShare(100*v/totals[i]));
  const change_pp=roundedShare(100*delta/(totals[0]*totals[last]));
  return {percent,change_pp,direction:delta>0?'up' as const:delta<0?'down' as const:'flat' as const,
    ranks,rank_change:ranks[0]-ranks[last],pattern,turns};
}

// Reasons belong to adjacent comparisons. A longer window can touch
// several of them, so never infer a single reason from a missing link.
export function pausedComparisons(entries:Entry[]) {
  return entries.flatMap(row=>'hold' in row?
    [{months:row.months,reason:row.reason??('review' as const)}]:[]);
}

export function trends(entries:Entry[],matrix:Matrix,req:NonNullable<ReturnType<typeof trendRequest>>) {
  const {end,basis,sort,subject}=req;
  const index=end?entries.findIndex(e=>e.months[1]===end):matrix.findLastIndex(Boolean);
  if (index<0) return end?undefined:'hold';
  const span=req.span??spans.filter(n=>available(matrix,index,n)).at(-1);
  if (!span || index+1<span) return;
  if (!available(matrix,index,span)) return 'hold';

  const first=index+1-span;
  const selected=entries.slice(first,index+1);
  const months=[selected[0].months[0],...selected.map(e=>e.months[1])];
  const vectors=[matrix[first]![0],...matrix.slice(first,index+1).map(pair=>pair![1])];
  const totals=vectors.map(v=>basis==='sample'?10000:v.reduce((a,b)=>a+b,0));
  const last=months[span];
  const view=(n:Span)=>route(last,n,basis,sort,subject);
  const rows=subjects.flatMap((s,i)=>{
    if (subject && s!==subject) return [];
    const {id,slug,en,ko,label:topic}=s;
    const evidence=subject?selected.map(e=>{
      if ('hold' in e) throw new Error('missing trend comparison');
      const pin=topicPin(s,e.edition);
      return {...urls(s.path+'/v/'+pin,basis),check:urls(s.path+'/check/'+pin,basis),months:e.months};
    }):undefined;
    return [{id,slug,en,ko,topic,...analyse(months,vectors,totals,i),
      links:route(last,span,basis,sort,s),evidence}];
  });
  const magnitude=(i:number)=>Math.abs(vectors[span][i]*totals[0]-vectors[0][i]*totals[span]);
  const sizes=new Map(subjects.map((s,i)=>[s.id,magnitude(i)]));
  rows.sort((a,b)=>(sort==='rank'?Math.abs(b.rank_change)-Math.abs(a.rank_change):0) ||
    sizes.get(b.id)!-sizes.get(a.id)!);
  return {
    schema:'augnes.agent-watch.trends.v1' as const,access:'public_read',live:true,
    span,months,basis,sort,rows,focus:subject?.slug,paused:pausedComparisons(entries),
    scope:'Global first-party API excluding Claude Code. Shares do not measure traffic volume.',
    rules:{rank:'1 + number of strictly greater shares among the 20 topics. Positive rank change means a gain.',
      pattern:'Every adjacent step must have the same strict direction for a sustained trend. A single step is unclassified.',
      turns:'A strict local high or low between opposite monthly moves. No endpoint or plateau is a turn.',
      spike:'An interior peak after a rise of at least 0.50 pp with at least half the rise lost in the next month.',
      rounding:'Classify before rounding. Changes use percentage points.'},
    context:eventsFor(months),
    board:route(last,span,basis,sort),
    monthly:urls('/agent-watch/compare/m/'+last,basis),
    bases:{sample:route(last,span,'sample',sort,subject),topics:route(last,span,'topics',sort,subject)},
    sorts:{change:route(last,span,basis,'change'),rank:route(last,span,basis,'rank')},
    spans:spans.map(n=>({span:n,links:available(matrix,index,n)?view(n):undefined,
      state:index+1<n?'short':available(matrix,index,n)?'available':'hold'})),
    periods:entries.slice(span-1).map((e,i)=>({start:entries[i].months[0],end:e.months[1],
      links:available(matrix,i+span-1,span)?route(e.months[1],span,basis,sort,subject):undefined})),
  };
}
export type Trends=Exclude<ReturnType<typeof trends>,string|undefined> & {
  source_comparison?:ReturnType<typeof urls>;
};
