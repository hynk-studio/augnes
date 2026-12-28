import type { Basis, Entry } from './agent-watch';
import type { Matrix } from './agent-watch-topics';
import { compareSources, type sourceGrants, type SourceView } from './agent-watch-sources';
import { trends } from './agent-watch-trends';

const root='/agent-watch/highlights';
const products=['api','code','chat'] as const;
const flags=['aligned','reversed','widening'] as const;
const filters=['all',...flags,'sensitive'] as const;
type Filter=typeof filters[number];
type Grants=Exclude<ReturnType<typeof sourceGrants>,string>;
type Row=SourceView['rows'][number];
type Product=typeof products[number];
type Direction=Row['api']['direction'];

// The reviewed product projections span April through October 2026.
// Two adjacent changes require the first end month to be June.
const pattern=/^\/agent-watch\/highlights(?:\/m\/(2026-(?:0[6-9]|10))(\/topics)?(?:\/(aligned|reversed|widening|sensitive))?)?(\.json|\.ko)?$/;
export function highlightRequest(path:string) {
  const match=pattern.exec(path);
  if (!match) return;
  const [,end,pool,key,suffix]=match;
  return {end,basis:(pool?'topics':'sample') as Basis,filter:(key??'all') as Filter,suffix:suffix??''};
}

export function highlightLinks(end:string,basis:Basis,filter:Filter='all') {
  const html=root+'/m/'+end+(basis==='topics'?'/topics':'')+(filter==='all'?'':'/'+filter);
  return {html,ko:html+'.ko',json:html+'.json'};
}

// Korea is a separate measure. It neither unlocks nor blocks this view.
export function highlightState(grants:Grants) {
  for (const state of ['hold','withdrawn','off'] as const)
    if (grants.code.state===state || grants.chat.state===state) return state;
}

export function highlightEntry(entries:Entry[],matrix:Matrix,grants:Grants|string,end:string,basis:Basis,filter:Filter='all') {
  if (typeof grants==='string' || highlightState(grants)) return;
  const i=entries.findIndex(e=>e.months[1]===end);
  if (matrix[i-1] && matrix[i]) return highlightLinks(end,basis,filter);
}

const opposite=(a:Direction,b:Direction)=>a!=='flat' && b!=='flat' && a!==b;

export function classify(before:Row,now:Row) {
  const trajectory=(key:Product)=>{
    const a=before[key]!,b=now[key]!;
    return {percent:[a.percent[0],...b.percent],change_pp:[a.change_pp,b.change_pp],
      direction:[a.direction,b.direction]};
  };
  const moves={api:trajectory('api'),code:trajectory('code'),chat:trajectory('chat')};
  const aligned=now.pattern==='aligned'?now.api.direction:null;
  const reversed=products.filter(k=>opposite(moves[k].direction[0],moves[k].direction[1]));
  // Every rising product forms one opposite pair with each falling product.
  const opposed=[before,now].map(r=>{
    const count=(d:Direction)=>products.filter(k=>r[k]!.direction===d).length;
    return count('up')*count('down');
  });
  const widening=opposed[1]>opposed[0];
  const selected=flags.filter(k=>k==='aligned'?aligned:k==='reversed'?reversed.length:widening);
  return {moves,signal:{aligned,reversed,opposed,widening,flags:selected}};
}

export function monthlySources(entries:Entry[],matrix:Matrix,grants:Grants,index:number,basis:Basis) {
  const view=trends(entries,matrix,{end:entries[index].months[1],span:1,basis,subject:undefined,sort:'change',suffix:''});
  if (!view || view==='hold') throw new Error('Missing reviewed month');
  return compareSources(view,grants,'all');
}

export function highlights(entries:Entry[],matrix:Matrix,grants:Grants,request:NonNullable<ReturnType<typeof highlightRequest>>) {
  const {basis,filter}=request;
  const blocked=highlightState(grants);
  if (blocked) return blocked;
  const end=request.end??entries.at(-1)?.months[1];
  const i=entries.findIndex(e=>e.months[1]===end);
  if (!end || i<1) return;
  if (!matrix[i-1] || !matrix[i]) return 'hold' as const;

  // Use the same reviewed monthly projections and exact unrounded signs
  // as both evidence links. Never infer direction from printed percentages.
  const read=(index:number,basis:Basis)=>monthlySources(entries,matrix,grants,index,basis);
  const other=basis==='sample'?'topics':'sample';
  const before=read(i-1,basis),now=read(i,basis);
  const index=(v:SourceView)=>new Map(v.rows.map(r=>[r.id,r]));
  const prior=index(before),altPrior=index(read(i-1,other)),altNow=index(read(i,other));
  const months=[before.months[0],...now.months];
  const gaps=(k:Product)=>[...before.breaks[k],...now.breaks[k]];
  const breaks={api:gaps('api'),code:gaps('code'),chat:gaps('chat')};
  const rows=now.rows.map(r=>{
    const {id,slug,en,ko,topic}=r;
    const prev=prior.get(id)!;
    const {moves,signal}=classify(prev,r);
    const alt=classify(altPrior.get(id)!,altNow.get(id)!);
    const changed=products.filter(k=>moves[k].direction.some((d,j)=>d!==alt.moves[k].direction[j]));
    const changed_flags=flags.filter(k=>k==='reversed'?
      signal.reversed.join()!==alt.signal.reversed.join():signal[k]!==alt.signal[k]);
    const sampling_flags=signal.flags.filter(k=>{
      if (k==='aligned') return products.some(p=>now.breaks[p].length);
      if (k==='reversed') return signal.reversed.some(p=>breaks[p].length);
      return products.some(p=>breaks[p].length);
    });
    return {id,slug,en,ko,topic,...moves,...signal,changed,changed_flags,sensitive:changed_flags.length>0,
      sampling_flags,alternate:alt.signal,previous:prev.links,current:r.links};
  });
  // Stable sort preserves the existing exact current API change order
  // (then roster order) for ties. The filters overlap, but rows never repeat.
  rows.sort((a,b)=>Number(a.slug==='other-unclear')-Number(b.slug==='other-unclear') ||
    b.flags.length-a.flags.length || Number(!!a.sampling_flags.length)-Number(!!b.sampling_flags.length) ||
    Number(a.sensitive)-Number(b.sensitive));
  const selected=(key:Filter)=>rows.filter(r=>key==='all'?r.flags.length:key==='sensitive'?r.sensitive:r.flags.includes(key));
  // Give each rule one distinct named example. Prefer examples whose
  // interpretation does not depend on a sample break or the denominator.
  const examples:{key:typeof flags[number];slug:string}[]=[];
  if (filter==='all') for (const key of flags) {
    const candidates=rows.filter(r=>r.flags.includes(key) && r.slug!=='other-unclear' && !examples.some(x=>x.slug===r.slug));
    const best=candidates.sort((a,b)=>Number(a.sampling_flags.includes(key))-Number(b.sampling_flags.includes(key)) ||
      Number(a.sensitive)-Number(b.sensitive) || (key==='reversed'?b.reversed.length-a.reversed.length:0))[0];
    if (best) examples.push({key,slug:best.slug});
  }
  const link=(key:Filter)=>highlightLinks(end,basis,key);
  return {
    schema:'augnes.agent-watch.highlights.v1' as const,access:'public_read',live:true,months,basis,filter,
    scope:'Global request topics in three distinct Anthropic samples. Directions only. No cross-product levels, traffic estimates or significance tests.',
    rules:{
      aligned:'All three shares rose or all fell in the current step.',
      reversed:'Products with strict opposite signs in consecutive steps. Ties do not reverse.',
      widening:'More opposite-sign product pairs than in the preceding step. Ties are excluded.',
      sensitive:'Either basis changes alignment (including direction), the set of reversing products or the widening decision. Includes other-basis-only selections.',
      sampling:'Breaks name the first affected end month. Sampling flags identify alignment on an affected current step, a reversing product crossing a break, or widening across an affected step.',
      order:'Named topics first, then most matching rules, no sampling flags, no basis sensitivity, absolute current API share change and topic ID. Filters overlap. All includes each topic with a current signal once.',
      examples:'Pick distinct named topics in rule order. Prefer no break for the rule, then no basis sensitivity. For reversals prefer more reversing products. Break ties by board order.',
      denominator:now.comparison.denominator,rounding:'Directions precede rounding. Changes in percentage points.',
    },
    breaks,examples,sampling:now.comparison.sampling,sources:now.sources,comparison:now.filters![0].links,rows:selected(filter),
    filters:filters.map(key=>({key,count:selected(key).length,links:link(key)})),
    periods:entries.slice(1).map((e,j)=>({end:e.months[1],
      links:matrix[j] && matrix[j+1]?highlightLinks(e.months[1],basis,filter):undefined})),
    bases:{sample:highlightLinks(end,'sample',filter),topics:highlightLinks(end,'topics',filter)},
  };
}
export type Highlights=Exclude<ReturnType<typeof highlights>,string|undefined>;
