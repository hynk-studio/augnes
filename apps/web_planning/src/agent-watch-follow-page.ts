import { followLinks, type Followups } from './agent-watch-followups';
import { monthControls } from './agent-watch-highlight-page';
import { shareChart } from './agent-watch-source-page';
import { monthLabel } from './agent-watch-timeline';
import { escape } from './page';

type Row=Followups['rows'][number];
const products=['api','code','chat'] as const;
type Product=typeof products[number];
const names={api:'API',code:'Claude Code',chat:'Claude.ai'};

export function eventLabel(token:string,ko:boolean) {
  const [kind,k,sign]=token.split(':');
  if (kind==='widening') return ko?'엇갈림 확대':'Wider split';
  if (kind==='aligned') return k==='up'?(ko?'동반 상승':'All up'):(ko?'동반 하락':'All down');
  return names[k as Product]+(sign==='up'?(ko?' 상승 반전':' turned up'):(ko?' 하락 반전':' turned down'));
}

export function labels(ko:boolean) {
  return ko?{continued:'유지',reversed:'재반전',flat:'보합',mixed:'동반 종료',narrowed:'엇갈림 축소',break:'표집 변경으로 보류'}:
    {continued:'Continued',reversed:'Reversed again',flat:'Flat',mixed:'No longer aligned',narrowed:'Split narrowed',break:'Sampling break'};
}

function recap(d:Followups,ko:boolean) {
  const s=d.summary;
  const month=monthLabel(d.months.at(-2)!,ko,false);
  if (!d.previous) return `<div class="af-recap">${ko?'6월은 첫 선별 월입니다. 7월부터 후속 결과를 확인할 수 있습니다.':
    'June is the first highlights month. Follow-ups begin in July.'}</div>`;
  const changed=s.prior_events-s.continued-s.break;
  const width=(n:number)=>100*n/(s.prior_events||1);
  return `<div class="af-recap">
    <div class="af-stats">
      <a href="${d.previous[ko?'ko':'html']}"><span>${ko?month+' 선별':month+' events'}</span> <span>${s.prior_events}${ko?'건':''} ↗</span></a>
      <span>${ko?'유지':'Held'} <b>${s.continued}</b></span>
      <span>${ko?'변화':'Changed'} <b>${changed}</b></span>
      <span>${ko?'표집 변경으로 보류':'Sampling break'} <b>${s.break}</b></span>
    </div>
    <svg aria-hidden="true" width="100%" height="6"><rect width="100%" height="6"/>
      <rect width="${width(s.continued)}%" height="6"/>
      <rect x="${width(s.continued)}%" width="${width(changed)}%" height="6"/></svg></div>`;
}

function product(d:Followups,r:Row,k:Product,ko:boolean) {
  const v=r[k],dir=v.direction;
  const number=(v.change_pp || dir==='flat')?Math.abs(v.change_pp).toFixed(3):'&lt;0.001';
  const arrow=dir==='up'?'↑':dir==='down'?'↓':'–';
  const run=v.break?(ko?'표집 변경':'Break'):!v.run?(ko?'보합':'Flat'):
    v.run===1?(ko?'1구간':'1 step'):(v.run+(ko?'구간 연속':' in a row'));
  return `<div class="af-product" data-key="${k}" data-run="${v.run}" data-direction="${dir}" data-unusual="${v.unusual}">
    <span>${names[k]}</span>${shareChart({months:d.months,span:d.months.length-1,breaks:d.breaks},r,k)}
    <b class="af-delta" data-dir="${dir}">${arrow} ${number}<span class="sr-only"> ${ko?'%p':'pp'}</span></b>
    <small>${run}${v.unusual?` <strong>${ko?'최대':'High'}</strong>`:''}</small></div>`;
}

function detail(d:Followups,r:Row,ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const other=d.basis==='topics'?'sample':'topics';
  const link=followLinks(d.months.at(-1)!,other)[ko?'ko':'html'];
  const outcome=labels(ko);
  const reasons=r.previous.map(token=>`<li>${eventLabel(token,ko)} <b>${outcome[r.outcomes[token]]}</b></li>`).join('');
  const month=(i:number)=>monthLabel(d.months[i],ko,false);
  const period=(i:number)=>month(i)+'→'+month(i+1);
  const boundaries=products.flatMap(k=>d.breaks[k].map(m=>names[k]+' '+period(d.months.indexOf(m)-1)));
  const compare=products.map(k=>{
    const v=r[k],p=v.prior_peak_index;
    const maximum=p===null?'—':`${period(p)} · ${v.prior_max_pp!.toFixed(3)}`;
    const status=v.break?t('Break','표집 변경'):v.prior_count<3?t('Too short','자료 부족'):
      v.unusual?t('New high','이전 최대 초과'):t('Within range','범위 내');
    return `<tr><th scope="row">${names[k]}</th><td>${v.prior_count}</td><td>${maximum}</td><td>${status}</td></tr>`;
  }).join('');
  const none=t('None','없음');
  const observed=r.current.map(token=>{
    const previous=r.history.slice(0,-1).findLastIndex(tokens=>tokens.includes(token));
    const kind=r.baseline.length?t('Baseline','기준 월'):r.first.includes(token)?t('First','첫 관측'):
      r.returning.includes(token)?t('Back after ','재등장 · 직전 ')+month(previous+2):t('Also last month','지난달에도 선별');
    return `<li>${eventLabel(token,ko)} <b>${kind}${r.cautions.includes(token)?t(' · Break',' · 표집 주의'):''}</b></li>`;
  }).join('');
  const alt=r.alternate;
  return `<div class="af-proof">
    <div class="af-pair">
      <div><h3>${month(d.months.length-2)} · ${t('What followed','선별 후 결과')}</h3>
        ${reasons?`<ul>${reasons}</ul>`:d.previous?none:t('No earlier list','이전 목록 없음')}</div>
      <div><h3>${month(d.months.length-1)} · ${t('Current picks','이번 선별')}</h3>
        ${observed?`<ul>${observed}</ul>`:none}</div>
    </div>
    <h3>${t('Past absolute changes in this sample','같은 표집 기준에서 과거 변화 폭')} (${t('pp','%p')})</h3>
    <table><thead><tr><th>${t('Product','제품')}</th><th>${t('Steps','구간')}</th><th>${t('Past high','이전 최대')}</th><th>${t('Result','판정')}</th></tr></thead>
      <tbody>${compare}</tbody></table>
    <p>${t('Three prior steps are required. A sampling change resets the count.','이전 구간이 3개 이상일 때만 판정합니다. 표집이 바뀌면 다시 셉니다.')}</p>
    ${boundaries.length?`<p>${t('Gaps in the lines mark sampling changes.','선이 끊긴 구간은 표집이나 관측 범위가 바뀌었습니다.')} ${boundaries.join(' · ')}</p>`:''}
    <h3>${t('Monthly evidence','월별 근거')}</h3>
    <nav aria-label="${escape(ko?r.ko:r.en)} · ${t('Monthly evidence','월별 근거')}">
      ${r.evidence.map((url,i)=>`<a class="af-source" href="${url[ko?'ko':'html']}">${period(i)}</a>`).join('')}
    </nav>
    <div class="af-alt"><a class="af-switch" href="${link}#${r.slug}">${other==='sample'?t('Full sample','전체 표본'):t('Within 20 topics','공개 20개 주제 중')} →</a>
    ${r.sensitive?`<span>${t('First','첫 관측')} ${alt.first.length} · ${t('Continued','유지')} ${Object.values(alt.outcomes).filter(v=>v==='continued').length} ·
      ${t('New high','이례')} ${products.filter(k=>alt[k].unusual).length}</span>`:t('Same findings','판정 동일')}</div>
    </div>`;
}

function item(d:Followups,r:Row,ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const title=escape(ko?r.ko:r.en);
  const outcomes=Object.values(r.outcomes);
  const prior=outcomes.length,held=outcomes.filter(o=>o==='continued').length,gaps=outcomes.filter(o=>o==='break').length;
  const changed=prior-held-gaps;
  const turns=r.previous.filter(e=>e.startsWith('reversed:') && r.outcomes[e]==='reversed');
  const counts=[
    r.first.length?t('First ','첫 관측 ')+r.first.length:'',
    r.returning.length?t('Returning ','재등장 ')+r.returning.length:'',
    r.baseline.length?t('Baseline ','기준 월 ')+r.baseline.length:'',
    held?t('Continued ','유지 ')+held:'',
    changed?t('Changed ','변화 ')+changed:'',
    gaps?t('On hold ','보류 ')+gaps:'',
  ].filter(Boolean);
  const story=turns.length?turns.map(e=>names[e.split(':')[1] as Product]).join(', ')+t(' switched back',' 한 달 만에 재반전'):
    products.filter(k=>r[k].unusual).map(k=>names[k]).join(', ');
  const cue=turns.length?story:story?story+t(' peak move',' 변화 폭 최대'):'';
  return `<article class="af-row" id="${r.slug}" tabindex="-1"><div class="af-grid">
    <div class="af-title"><h2>${title}</h2><div>${counts.join(' · ')||t('No new findings','새 판정 없음')}</div></div>
    ${products.map(k=>product(d,r,k,ko)).join('')}
    </div><details class="af-more">
      <summary>${t('Evidence','근거 보기')}<span class="sr-only"> · ${title}</span>
        <span>${[cue,r.sensitive?t('Basis matters','분모 민감'):''].filter(Boolean).join(' · ')}</span></summary>
      ${detail(d,r,ko)}
    </details></article>`;
}

export function followPage(d:Followups & {watchlist?:Followups['current']},ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const end=d.months.at(-1)!,lang=ko?'ko':'html';
  const namesByFilter=ko?{all:'전체',new:'신규',follow:'후속',sustained:'지속',unusual:'이례',brief:'단기'}:
    {all:'All',new:'New',follow:'Prior',sustained:'Runs',unusual:'High',brief:'Brief'};
  const eligible=d.summary.eligible.map(k=>names[k]).join(', ');
  const hints={
    all:t('Filters count topics. Events may overlap.','필터는 주제 수이며 중복될 수 있습니다.'),
    new:t('A change first seen since June.','6월부터 쌓인 기록에 처음 나타난 변화입니다.'),
    follow:t('Last month’s picks, including those no longer selected.','이번 달 목록에서 사라진 주제도 지난달 선별 결과에 포함합니다.'),
    sustained:t('One product moved the same way for at least two steps.','한 제품 이상에서 두 구간 이상 같은 방향으로 움직였습니다.'),
    unusual:eligible?t('Past peak exceeded. Enough history in ','이전 최대 폭 초과 · 비교 가능 제품 ')+eligible:
      t('No product has three earlier comparable steps.','비교할 이전 구간이 3개 이상인 제품이 없습니다.'),
    brief:t('A reversal last month switched back this month.','지난달 반전한 제품이 이번 달에 다시 반대로 움직였습니다.'),
  };
  const buttons=d.filters.map(f=>`<a data-choice="${f.key}" href="${f.links[lang]}"${d.filter===f.key?' aria-current="true"':''}>
    ${namesByFilter[f.key]} <b>${f.count}</b></a>`).join('');
  const empty=d.filter==='unusual' && !eligible?t('More history needed.','과거 자료가 더 필요합니다.'):
    !d.previous?t('June is the baseline. Start with July for follow-ups.','6월은 기준 월입니다. 7월부터 후속 결과를 볼 수 있습니다.'):
    t('No matches among comparable observations.','판정 가능한 관측 중 해당 주제가 없습니다.');
  const dates=d.months.slice(-2).map(m=>monthLabel(m,ko,false)).join(' → ');
  return `<h1>${t('Follow-ups','후속 관측')}</h1>
    ${d.watchlist?`<a class="al-link" href="${d.watchlist[lang]}">${t('Watchlist','관심 목록')} →</a>`:''}
    ${monthControls(d,end,ko,true)}
    ${recap(d,ko)}
    <nav class="af-filters" aria-label="${t('Select topics','주제 선별')}">${buttons}</nav>
    <div class="af-guide"><span>${hints[d.filter]}</span><a href="#methods">${t('Rules','판독 기준')} ↓</a></div>
    <div class="af-list"><div class="af-caption">${dates} · ${t('Share change (pp)','비중 증감(%p)')}</div>
      ${d.rows.map(r=>item(d,r,ko)).join('')||`<p>${empty} <a href="${d.filters[0].links[lang]}">${t('All topics','전체 보기')}</a></p>`}</div>
    <section id="methods" tabindex="-1"><h2>${t('Reading a follow-up','후속 관측을 읽는 방법')}</h2>
      <p>${t('Each month from June, we track shared direction, which product reversed and its new direction, and widening splits. First means unseen in the earlier lists. A returning event skipped at least one month. One topic may have several events.',
        '6월부터 매달 동반 상승·하락, 제품별 반전 방향, 엇갈림 확대를 기록합니다. 처음 나타난 변화는 신규, 한 달 이상 빠졌다가 돌아온 변화는 재등장입니다. 한 주제에 여러 변화가 있을 수 있습니다.')}</p>
      <p>${t('The previous list is checked one month later. Continued means the same shared direction, a reversal that held, or at least as many opposing pairs. Changed includes a switch back, a tie after reversal, lost alignment or fewer opposing pairs. A sampling break in the evidence or follow-up puts the affected event on hold.',
        '지난달의 동반 방향이나 반전 방향이 유지되거나 반대로 움직인 제품 쌍이 줄지 않으면 유지로 셉니다. 재반전, 반전 후 보합, 동반 종료, 엇갈림 축소는 변화입니다. 근거나 후속 구간에 표집 변경이 걸리면 해당 판정을 보류합니다.')}</p>
      <p>${t('A run requires consecutive strict changes without a break. Brief means a reversal switched back after one step. A new high must exceed every previous absolute movement in the same segment, with at least three prior steps. Charts use independent scales. Tests precede rounding.',
        '지속 필터는 같은 방향으로 두 구간 이상 연속 움직인 주제입니다. 단기는 한 달 만에 재반전한 경우입니다. 이례는 같은 표집 기준의 직전 구간이 3개 이상이고 이번 변화 폭이 그 구간들의 최댓값을 넘은 경우입니다. 반올림 전에 계산하고 차트마다 눈금은 다릅니다.')}</p>
      <p>${t('Anthropic global samples count different units. Denominators use each product’s full sample or its own monthly sum of 20 topic shares. A sampling break starts a new series. These are short historical comparisons without a test of statistical significance or a measure of traffic.',
        'Anthropic의 전 세계 표본은 제품별 단위가 다릅니다. 각 제품의 전체 표본 또는 공개 주제 20개의 월별 합계를 분모로 씁니다. 표집 변경 후에는 다시 집계합니다. 짧은 기록의 비교만으로 실제 사용량이나 통계적 유의성을 판단할 수 없습니다.')}</p>
      <p>${d.sources.api.credit} <a href="${d.sources.api.guide}">CC BY</a> · ${t(d.sources.api.changes,'Augnes가 자료를 선별하고 주제명을 번역해 비중과 증감을 계산했습니다.')}</p>
      <a href="${d.current[lang]}#methods">${t('Highlights and sources','이번 달 선별 기준과 출처')} →</a>
    </section>`;
}
