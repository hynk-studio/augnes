import type { Basis, Entry } from './agent-watch';
import { subjects, topicPin, type Matrix } from './agent-watch-topics';
import { analyse } from './agent-watch-trends';
import { followLinks, followHistory } from './agent-watch-followups';
import { highlightState } from './agent-watch-highlights';
import type { globalGrants, sourceGrants } from './agent-watch-sources';

const root='/agent-watch/watchlist';
const defaults=['customer-support','education','software-development'];
const products=['api','code','chat'] as const;
type Product=typeof products[number];
type Grants=ReturnType<typeof globalGrants>;
type Selection={since:string;selected:string[];basis:Basis;pins?:string[]};
const pattern=/^\/agent-watch\/watchlist(?:(\/check|\/updates)?\/m\/(2026-(?:0[6-9]|10))\/([a-z-]+(?:\+[a-z-]+){0,19})(\/topics)?(?:\/v\/([0-9a-f]{64}(?:\.[0-9a-f]{64}){1,5}))?)?(\.json|\.ko)?$/;

export function watchRequest(path:string) {
  if (path.length>1024) return;
  const match=pattern.exec(path);
  if (!match) return;
  const [,mode,since='2026-09',list,pool,versions,suffix='']=match;
  const selected=list?.split('+')??defaults;
  if (new Set(selected).size!==selected.length || selected.some(key=>!subjects.some(s=>s.slug===key))) return;
  const pins=versions?.split('.');
  if (mode==='/check' && !pins || pins && pins.length!==Number(since.slice(5))-4) return;
  return {since,selected,pins,basis:(pool?'topics':'sample') as Basis,check:mode==='/check',updates:mode==='/updates',suffix};
}

function urls(html:string) {
  return {html,ko:html+'.ko',json:html+'.json'};
}

function links({since,selected,basis,pins}:Selection,mode:''|'/check'|'/updates'='') {
  return urls(root+mode+'/m/'+since+'/'+selected.join('+')+(basis==='topics'?'/topics':'')+
    (pins?'/v/'+pins.join('.'):''));
}

export function watchEntry(entries:Entry[],matrix:Matrix,grants:ReturnType<typeof sourceGrants>,since='2026-09',basis:Basis='sample',selected=defaults) {
  if (typeof grants==='string' || highlightState(grants) || !matrix.every(Boolean) ||
      !entries.slice(1).some(e=>e.months[1]===since)) return;
  return links({since,basis,selected});
}

// The original pair editions bind the source and the ordered interval.
// Each topic's public citation uses its own namespaced identifier.
export function watchReview(entries:Entry[],{since,pins}:Selection) {
  const index=entries.findIndex(e=>e.months[1]===since);
  if (index<1 || pins && pins.length!==index+1) return 'unknown' as const;
  const pairs=[];
  for (let i=0;i<=index;i++) {
    const row=entries[i],checked=pins?.[i];
    if ('hold' in row) return 'hold' as const;
    if (checked && checked!==row.edition && !row.supersedes.includes(checked)) return 'unknown' as const;
    const state=!checked?'untracked' as const:checked===row.edition?'current' as const:'corrected' as const;
    pairs.push({month:row.months[1],edition:row.edition,checked,state});
  }
  const state=!pins?'untracked' as const:pairs.some(p=>p.state==='corrected')?'corrected' as const:'current' as const;
  return {state,pairs,scope:'Reviewed API pair editions through the checkpoint only. A replacement may leave a topic unchanged. Provider history is unknown.'};
}

// This separate, value-free check still works while a peer sample is paused.
// It cannot substitute for authorization to display the combined figures.
export function watchCheck(entries:Entry[],req:Selection) {
  const review=watchReview(entries,req);
  if (typeof review==='string') return review;
  const {since,basis,selected}=req;
  const checks=selected.map(slug=>{
    const subject=subjects.find(s=>s.slug===slug)!;
    const pairs=review.pairs.map(({month,checked,edition,state})=>{
      const pin=topicPin(subject,checked!);
      const path=subject.path+'/check/'+pin;
      return {month,state,pin,check:urls(path+(basis==='topics'?'/topics':'')),
        current:urls(subject.path+'/v/'+topicPin(subject,edition)+(basis==='topics'?'/topics':''))};
    });
    return {slug,en:subject.en,ko:subject.ko,pairs};
  });
  return {schema:'augnes.agent-watch.watchlist-check.v1' as const,access:'public_read',since,basis,selected,review,
    checks,board:links(req),refreshed:links({...req,pins:review.pairs.map(p=>p.edition)},'/check')};
}
export type WatchCheck=Exclude<ReturnType<typeof watchCheck>,string>;

export function watchlist(entries:Entry[],matrix:Matrix,grants:Grants,req:Selection) {
  const blocked=highlightState(grants);
  if (blocked) return blocked;
  if (!matrix.every(Boolean) || entries.length!==matrix.length || entries.some(e=>'hold' in e)) return 'hold' as const;
  const review=watchReview(entries,req);
  if (typeof review==='string') return review;
  const {basis,since,selected}=req;
  const first=review.pairs.length-1;
  const months=entries.slice(first).map(e=>e.months[1]);
  const end=months.at(-1)!;
  const pins=entries.flatMap(e=>'edition' in e?[e.edition]:[]);
  const saved={...req,pins:req.pins??pins.slice(0,first+1)};
  const history=followHistory(entries,matrix,grants,entries.length-1,basis);
  const windows=months.map((_,j)=>history(first+j));
  const latest=windows.at(-1)!;
  const series=(key:Product)=>{
    const vectors=key==='api'?matrix.slice(first).map(p=>p![1]):grants[key].values!.slice(first+1);
    const totals=vectors.map(v=>basis==='sample'?10000:v.reduce((a,b)=>a+b,0));
    const breaks=latest.breaks[key].filter(m=>m>since);
    const comparable=months.length>1 && !breaks.length;
    return (i:number)=>{
      const {percent,change_pp,direction}=analyse(months,vectors,totals,i);
      return {percent,breaks,change_pp:comparable?change_pp:null,direction:comparable?direction:null};
    };
  };
  const api=series('api'),code=series('code'),chat=series('chat');
  const rows=selected.map(slug=>{
    const i=subjects.findIndex(s=>s.slug===slug);
    const {id,en,ko}=subjects[i];
    const updates=windows.slice(1).map(w=>{
      const r=w.rows[i],month=w.months.at(-1)!;
      const {current,previous,first,returning,outcomes,cautions,api,code,chat}=r;
      const brief=previous.filter(e=>e.startsWith('reversed:') && outcomes[e]==='reversed');
      const sustained=products.filter(k=>r[k].run>=2);
      return {month,current,previous,first,returning,outcomes,cautions,brief,sustained,api,code,chat,
        evidence:r.evidence.at(-1)!,follow:followLinks(month,basis)};
    });
    const flags={
      new:updates.some(u=>u.first.length>0),sustained:updates.some(u=>u.sustained.length>0),
      brief:updates.some(u=>u.brief.length>0),held:updates.some(u=>Object.values(u.outcomes).includes('break')),
    };
    return {slug,id,en,ko,api:api(i),code:code(i),chat:chat(i),updates,flags,
      baseline:windows[0].rows[i].evidence.at(-1)!};
  });
  const count=(key:keyof typeof rows[number]['flags'])=>rows.filter(r=>r.flags[key]).length;
  const summary={new:count('new'),sustained:count('sustained'),brief:count('brief'),held:count('held'),
    corrected:review.pairs.filter(p=>p.state==='corrected').length};
  return {
    schema:'augnes.agent-watch.watchlist.v1' as const,access:'public_read' as const,live:true,
    since,end,basis,months,selected,summary,review,rows,sources:latest.sources,
    links:links(req),updates:links(req,'/updates'),share:links(saved),check:links(saved,'/check'),
    advance:links({...req,since:end,pins}),follow:followLinks(end,basis),
    bases:{sample:links({...req,basis:'sample'}),topics:links({...req,basis:'topics'})},
    periods:entries.slice(1).map(e=>({since:e.months[1],links:links({since:e.months[1],selected,basis})})),
    choices:subjects.map(({slug,en,ko})=>{
      const active=selected.includes(slug);
      const next=active?selected.filter(s=>s!==slug):[...selected,slug];
      return {slug,en,ko,selected:active,links:next.length?links({...req,selected:next}):undefined};
    }),
    rules:{
      span:'Reviewed months after the checkpoint through the latest common month. Net changes are in percentage points within each product. No delta across sampling breaks or for a single month.',
      counts:'Overlapping topic counts across all updates. New is first observed since June. Sustained is a run of 2+ steps. Brief is a reversal that switched back. Held marks an unevaluable previous event. Corrected counts replaced API pairs, not topics.',
      resume:'Save share for the same checkpoint and API editions. Advance starts a new checkpoint at the latest reviewed month. The check route covers only API editions. No personal data is stored by this endpoint.',
    },
  };
}
export type Watchlist=Exclude<ReturnType<typeof watchlist>,string>;

// A later observation and a replacement of an already checked pair are
// independent. Only project a fully admitted watchlist. No candidate inputs.
export function watchUpdates(list:Watchlist) {
  const {since,end,basis,selected,months,review,sources}=list;
  const corrections=review.state==='untracked'?null:review.pairs.filter(p=>p.state==='corrected');
  const timeline=months.slice(1).map((month,i)=>{
    const items=list.rows.map(row=>{
      const {slug,en,ko}=row;
      const u=row.updates[i];
      const {first,cautions,sustained,brief,outcomes,evidence}=u;
      const step=(key:Product)=>{
        const value=u[key];
        return {break:value.break,direction:value.break?null:value.direction,
          change_pp:value.break?null:value.change_pp};
      };
      return {slug,en,ko,first,cautions:first.filter(e=>cautions.includes(e)),sustained,brief,outcomes,
        api:step('api'),code:step('code'),chat:step('chat'),evidence};
    });
    const outcomes=items.flatMap(r=>Object.values(r.outcomes));
    const counts={first:items.filter(r=>r.first.length).length,
      previous:outcomes.length,continued:outcomes.filter(k=>k==='continued').length,
      held:outcomes.filter(k=>k==='break').length};
    return {month,from:months[i],items,counts};
  }).reverse();
  return {schema:'augnes.agent-watch.watchlist-updates.v1' as const,access:'public_read' as const,
    since,end,basis,selected,months,review,corrections,timeline,sources,
    board:list.links,links:list.updates,share:list.share,
    check:corrections===null?null:list.check,
    advance:timeline.length && !corrections?.length?list.advance:null,
    rules:{
      timeline:'Reviewed months after the checkpoint, newest first. Each step compares with the preceding month in the same sample. A sampling break withholds its direction and change in percentage points.',
      counts:'First counts topics with new picks since June, including cautions. Previous, continued and held count prior picks, including multiple picks per topic.',
      corrections:'Replaced API pair editions through the checkpoint only. Null without saved editions. A replacement does not establish a changed topic value.',
    }};
}
export type WatchUpdates=ReturnType<typeof watchUpdates>;
