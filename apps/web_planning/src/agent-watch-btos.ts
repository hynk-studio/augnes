import { createHash } from 'node:crypto';
import type { Environment } from './access';
import { publicOrigin } from './recipient-origins';

const root='/agent-watch/business-ai';
const links=(html:string)=>({html,ko:html+'.ko',json:html+'.json'});
export const businessLinks=links(root);
export const businessPath=/^\/agent-watch\/business-ai(?:\/(v|check)\/([a-f0-9]{64}))?(\.ko|\.json)?$/;

// No public grant exists. Restrict both the routed host and the canonical
// host, including when one is a configured former origin.
export function businessConfigured(env:Environment) {
  return env.APP_ORIGIN==='https://watch.invalid' && publicOrigin(env)===env.APP_ORIGIN &&
    !!(env.AGENT_WATCH_BTOS || env.AGENT_WATCH_BTOS_REVIEW);
}

const digest=(s:unknown):s is string=>typeof s==='string' && /^[0-9a-f]{64}$/.test(s);
const bounded=(n:unknown,max:number):n is number=>typeof n==='number' && Number.isInteger(n) && n>=0 && n<=max;

// National Q7 only. Validate the dates, sheet positions and method against
// this vintage. Extending the calendar requires a separate source review.
const columns='AF AE AD AC AB AA Z Y X W V U T S R Q P O N M L K J I H G F E'.split(' ');
function period(row:unknown,i:number) {
  if (!Array.isArray(row) || row.length!==7) return;
  const [start,end,published,location,method,tenths,hundredths]=row;
  const day=(offset:number)=>new Date(Date.UTC(2025,10,3+14*i+offset)).toISOString().slice(0,10);
  const code=i<3?202524+i:202601+i-3;
  const cell=columns[i]+'16';
  const sample=code<202616?4:5;
  const wording=code<202622?'AI':'SI';
  const expected='btos-q7-sample'+sample+'-'+wording.toLowerCase()+'-14d';
  // BTOS 202526 was published on Dec 31, one day earlier than the normal schedule.
  if (start!==day(0) || end!==day(13) || published!==(code===202526?'2025-12-31':day(31)) ||
      location!==`Response Estimates!${cell} (BTOS ${code})` || method!==expected ||
      !bounded(tenths,1000) || !bounded(hundredths,10000)) return;
  return {start:day(0),end:day(13),published:String(published),code,location:String(location),
    standard_error_location:'Response Standard Errors!'+cell,method:expected,sample,wording,tenths,
    percent:tenths/10,se_pp:hundredths/100};
}
type Period=NonNullable<ReturnType<typeof period>>;

function comparison(a:Period,b:Period) {
  const reason=a.sample!==b.sample?'sample':a.wording!==b.wording?'wording':null;
  const change=b.tenths-a.tenths;
  return {from:a.start,to:b.start,reason,change_pp:reason?null:change/10,
    direction:reason?'hold':change>0?'up':change<0?'down':'flat'};
}

function reading(workbook:string,edition:string,rows:Period[]) {
  const comparisons=rows.slice(1).map((b,i)=>comparison(rows[i],b));
  const pair=rows.slice(-2);
  return {
    schema:'augnes.agent-watch.btos-q7.v1' as const,access:'private_preview' as const,
    id:'census-q7' as const,status:'current' as const,edition,
    source:'U.S. Census Bureau, Business Trends and Outlook Survey',
    workbook:{edition:'U.S. BTOS National through 202625',sha256:workbook,
      url:'https://www.census.gov/hfp/btos/downloads/National.xlsx',calendar:'Collection and Reference Dates'},
    denominator:'US employer businesses in BTOS',
    measure:'Businesses reporting AI or SI use in any business function in the previous two weeks (Q7)',
    interpretation:'SI is survey wording. This measures reported use, not capability or agent choice. Changes are descriptive. Standard errors are for levels only.',
    use:'Private review only. Selected national estimates. Adjacent changes calculated by Augnes.',
    conditions_as_of:'2026-12-29',
    period:pair.map(r=>r.start),percent:pair.map(r=>r.percent),change_pp:comparisons.at(-1)!.change_pp,
    points:rows.map(({tenths,...p})=>p),comparisons,
    citation:links(root+'/v/'+edition),check:links(root+'/check/'+edition),
  };
}
export type BusinessReading=ReturnType<typeof reading>;

// The fixed edition keeps its original bytes. On live routes make the
// two reference windows explicit, including their separate release dates.
export function businessPeriods(data:BusinessReading) {
  return {period_definition:'Each period value is a reference start date.',
    reference_periods:data.points.slice(-2).map(({start,end,published})=>({start,end,published}))};
}

export function businessAccess(env:Environment) {
  if (!businessConfigured(env)) return 'off';
  const raw=env.AGENT_WATCH_BTOS, review=env.AGENT_WATCH_BTOS_REVIEW;
  if (review==='withdrawn') return 'withdrawn';
  if (!raw || raw.length>6144) return 'hold';
  const edition=createHash('sha256').update('augnes.agent-watch.btos-q7.v1\n'+raw).digest('hex');
  if (review!=='preview-sha256:'+edition) return 'hold';
  let packet:Partial<Record<'workbook'|'periods'|'supersedes',unknown>>;
  try { packet=JSON.parse(raw); } catch { return 'hold'; }
  const {workbook,periods,supersedes}=packet??{};
  if (!digest(workbook) || !Array.isArray(periods) || periods.length!==columns.length ||
      !Array.isArray(supersedes) || supersedes.length>8 || !supersedes.every(digest) ||
      new Set(supersedes).size!==supersedes.length || supersedes.includes(edition)) return 'hold';
  const rows:Period[]=[];
  for (const row of periods) {
    const p=period(row,rows.length);
    if (!p) return 'hold';
    rows.push(p);
  }
  if (JSON.stringify({workbook,periods,supersedes})!==raw) return 'hold';
  return {data:reading(workbook,edition,rows),supersedes};
}
