import { createHash } from 'node:crypto';
import type { Environment } from './access';
import { subjects } from './agent-watch-topics';
import { analyse, trendRequest, type Trends } from './agent-watch-trends';

const root='/agent-watch/sources';
const base='/agent-watch/trends';
const filters=['all','aligned','split','flat'] as const;
type Filter=typeof filters[number];
type Links=Trends['board'];

// Fixed to one reviewed roster and release. These identify bytes only.
// Each additional projection also requires an independent host opt-in.
const topics='22c4755801a54783b3a02b6fa997bdb39ddde53021ff09858f30f8973a951d5d';
const pins={
  code:'827c60ec90e5cf0013e49b864877c0d2b76f94e849b97f8a19619b62b819560d',
  chat:'268718c48d19dca5115854d49754c9f9c6e2de3a5ef11ad0def589b10764314b',
  korea:'d4851a06975ce8f74f8869a9789a569c50cbaddb4717ae5a01c15132ac19ba02',
};

function projection(env:Environment,key:keyof typeof pins) {
  const name=key==='code'?'AGENT_WATCH_CODE':key==='chat'?'AGENT_WATCH_CHAT':'AGENT_WATCH_KOREA';
  const raw=env[name], review=env[`${name}_REVIEW` as const];
  if (review==='withdrawn') return {state:'withdrawn' as const};
  if (!review && !raw) return {state:'off' as const};
  if (env.AGENT_WATCH_TOPICS_REVIEW!=='sha256:'+topics || review!=='sha256:'+pins[key] ||
      !raw || raw.length>4096 || createHash('sha256').update('augnes.agent-watch.source.v1\n'+raw).digest('hex')!==pins[key])
    return {state:'hold' as const};
  // The exact bytes bind the product, seven 20-topic vectors in roster
  // order (or two native Korean series), and the approved parent digest.
  return {state:'current' as const,edition:pins[key],values:JSON.parse(raw).values as number[][]};
}

export function globalGrants(env:Environment) {
  return {code:projection(env,'code'),chat:projection(env,'chat'),korea:{state:'off' as const}};
}

export function sourceGrants(env:Environment) {
  const {code,chat}=globalGrants(env),korea=projection(env,'korea');
  const states=[code.state,chat.state,korea.state];
  if (states.includes('current')) return {code,chat,korea};
  return states.includes('hold')?'hold':states.includes('withdrawn')?'withdrawn':'off';
}
type Grants=Exclude<ReturnType<typeof sourceGrants>,string>;

export function sourceRequest(path:string) {
  if (!path.startsWith(root)) return;
  const match=/\/(aligned|split|flat)(?=\.ko$|\.json$|$)/.exec(path);
  if (match && !path.includes('/m/')) return;
  const filter=match?match[1] as Filter:'all';
  const req=trendRequest((match?path.replace(match[0],''):path).replace(root,base));
  if (req) return {req,filter};
}

export function sourceLinks(links:Links,filter:Filter='all') {
  const html=links.html.replace(base,root)+(filter==='all'?'':'/'+filter);
  return {html,ko:html+'.ko',json:html+'.json'};
}

const revision='031142af9fc9bc0bf3178a4e39fe02beaf93ff78';
const dataset='https://huggingface.co/datasets/Anthropic/EconomicIndex/';
const files={
  '1p_api':'2896100089f7f78dd4f2f4ffc98fac3c3e8b4ea988aa30b4c559af4a1aa18ba8',
  claude_code:'68ef66877138395db8b62722a9311e13d830baa28bb45790d9f2e7ed6810f7c7',
  claude_ai:'ed3f25026ca2d7664eb33d19bfb4e2385cb35cdb93e71da417ab48981eaa3e2f',
};
// A source statement is separate from a host grant or a current-edition check.
export function dataUse(rev:string,version:string) {
  return {license:'CC BY',license_version:null,guide:dataset+'blob/'+rev+'/'+version+'/README.md',
    attribution:'Keep the source credit, release, URL, license notice and a description of changes.',
    scope:'Edition checks cover reviewed readings only. They do not authorize redistribution.'};
}

function receipt(product:keyof typeof files) {
  const file=product+'.csv';
  return {file,revision,sha256:files[product],url:dataset+'resolve/'+revision+'/v1.0/'+file,
    guide:dataset+'blob/'+revision+'/v1.0/README.md',license:'CC BY',use:dataUse(revision,'v1.0'),
    credit:'Anthropic (2026). Anthropic Economic Index data, release-2026-10, v1.0.',
    changes:'Augnes selected rows, translated labels and computed shares and changes.'};
}

function regional(grant:Grants['korea']) {
  if (!grant.values) return;
  const [monthly,quarterly]=grant.values;
  return {
    scope:'separate_context',comparable:false,edition:grant.edition,iwa:'4.A.4.a.8.I03',
    label:'Respond to customer problems or inquiries',
    limits:'Country, not language. Different populations and frequencies. No quarterly averaging, pooled share or cross-provider delta.',
    claude_ai:{...receipt('claude_ai'),geo:'KOR',denominator:'All sampled Claude.ai usage in Korea each month',
      months:['2026-04','2026-05','2026-06','2026-07','2026-08','2026-09'],percent:monthly.map(v=>v/100)},
    signals:{geo:'KR',denominator:'Work-related messages on ChatGPT personal plans in Korea each quarter, excluding Enterprise and Codex',
      quarters:['2026-Q2','2026-Q3'],percent:quarterly.map(v=>v/1000),
      release:'OpenAI Signals v3.0',url:'https://openai.com/signals/data-download/',
      guide:'https://cdn.openai.com/signals/data-dictionary.pdf#page=7',
      original:'https://cdn.openai.com/signals/data-download-csv.zip',
      sha256:'04ab1a32e509aa75fd150f0d21c4d126305cc84018fc01a02a097088eaff6ef6',
      license:'CC BY 4.0',license_url:'https://creativecommons.org/licenses/by/4.0/',
      changes:'Augnes selected KR and the IWA, translated the label and converted fractions to percentages.',
      credit:'Aaron Chatterji, Thomas Cunningham, David J. Deming, Zoe Hitzig, Drew Johnston, Alex Martin Richmond, Christopher Ong, Carl Yan Shan, Kevin Wadman (2026). OpenAI Signals v3.0. OpenAI. O*NET® Database, U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), https://www.onetcenter.org/license_db.html, CC BY 4.0. O*NET® is a trademark of USDOL/ETA. USDOL/ETA has not approved, endorsed, or tested these modifications.'},
  };
}

type Movement=Pick<Trends['rows'][number],'percent'|'direction'|'change_pp'>;
function classify(api:Movement,code?:Movement,chat?:Movement) {
  if (!code || !chat) return 'incomplete';
  const directions=new Set([api.direction,code.direction,chat.direction]);
  if (directions.has('up') && directions.has('down')) return 'split';
  return directions.has('flat')?'flat':'aligned';
}

export function compareSources(d:Trends,g:Grants,filter:Filter) {
  const {basis,months,span,sort,focus}=d;
  const first=Number(months[0].slice(5))-4;
  const project=(key:'code'|'chat')=>{
    const vectors=g[key].values?.slice(first,first+months.length);
    if (!vectors) return;
    const totals=vectors.map(v=>basis==='sample'?10000:v.reduce((a,b)=>a+b,0));
    return (i:number)=>{
      const {percent,direction,change_pp}=analyse(months,vectors,totals,i);
      return {percent,direction,change_pp};
    };
  };
  const codeView=project('code'),chatView=project('chat');
  const link=(url:Links)=>sourceLinks(url,filter);
  const all=d.rows.map(r=>{
    const i=subjects.findIndex(s=>s.id===r.id);
    const {id,slug,topic,en,ko,percent,direction,change_pp,evidence}=r;
    const api={percent,direction,change_pp,evidence};
    const code=codeView?.(i), chat=chatView?.(i);
    return {id,slug,topic,en,ko,api,code,chat,pattern:classify(api,code,chat),api_trend:r.links,links:link(r.links)};
  });
  const complete=!!codeView && !!chatView;
  const selected=(key:Filter)=>key==='all'?all:all.filter(r=>r.pattern===key);
  const options=filters.map(key=>({key,count:key==='all'||complete?selected(key).length:null,
    links:sourceLinks(d.board,key)}));
  const crosses=(m:string)=>months[0]<m && months[span]>=m;
  const notes=[
    ...(codeView && first===0?['code_partial_april']:[]),
    ...(crosses('2026-08')?['api_background_august']:[]),
    ...(codeView && crosses('2026-09')?['code_midnight_september']:[]),
  ];
  const peer=(key:'code'|'chat')=>{
    const {state,edition}=g[key];
    return state==='current'?{state,edition,...receipt(key==='code'?'claude_code':'claude_ai'),
      population:key==='code'?'24-hour windows of user-started Claude Code sessions on individual plans':'Sampled Claude.ai conversations'}:{state};
  };
  return {
    schema:'augnes.agent-watch.sources.v1' as const,access:'public_read',live:true,
    basis,months,span,sort,focus,filter,complete,notes,rows:focus?all:selected(filter),
    breaks:{
      api:crosses('2026-08')?['2026-08']:[],
      code:codeView?[...(first===0?['2026-05']:[]),...(crosses('2026-09')?['2026-09']:[])]:[],
      chat:[] as string[],
    },
    comparison:{scope:'within_product_direction',geo:'GLOBAL',category:'request',topic_key:'node_external_id',
      denominator:basis==='sample'?'Each product’s own full sample':'Sum of the same 20 topic shares within each product and month',
      sampling:'Breaks list the first month after each gap. April Claude Code covers a partial month. Some background API calls were excluded from August. Claude Code changed midnight session inclusion in September.',
      order:sort==='rank'?'Absolute API rank movement':'Absolute API share change',
      rule:'Aligned means all three move strictly up or all move strictly down. Split requires both signs. Otherwise a tie is present. Classify before rounding.',
      limits:'One provider. Different observation units. Do not pool, rank products by levels or infer traffic. Sampling boundaries can change the measured shares.'},
    sources:{api:{state:'current',edition:topics,...receipt('1p_api'),population:'Sampled first-party API request-response pairs excluding Claude Code'},
      code:peer('code'),chat:peer('chat')},
    korea_state:g.korea.state,korea:!focus || focus==='customer-support'?regional(g.korea):undefined,
    filters:focus?undefined:options,
    // Moving the window or changing the denominator can move a topic
    // outside the original filter. The return link must still find it.
    board:sourceLinks(d.board,focus && all[0].pattern!==filter?'all':filter),
    trends:focus?all[0].api_trend:d.board,
    periods:d.periods.map(p=>({...p,links:p.links&&link(p.links)})),
    spans:d.spans.map(s=>({...s,links:s.links&&link(s.links)})),
    bases:{sample:link(d.bases.sample),topics:link(d.bases.topics)},
  };
}
export type SourceView=ReturnType<typeof compareSources>;
