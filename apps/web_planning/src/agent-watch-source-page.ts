import type { SourceView } from './agent-watch-sources';
import { controls } from './agent-watch-trend-page';
import { monthLabel } from './agent-watch-timeline';
import { deltaLabel } from './agent-watch';
import { escape } from './page';

const products=['api','code','chat'] as const;
type Product=typeof products[number];
type Row=SourceView['rows'][number];
const names={api:'API',code:'Claude Code',chat:'Claude.ai'};

function describe(r:Row,ko:boolean) {
  if (r.pattern==='aligned') return r.api.direction==='up'?(ko?'함께 상승':'All up'):(ko?'함께 하락':'All down');
  if (r.pattern==='split') return ko?'엇갈림':'Split';
  if (r.pattern==='flat') return ko?'보합 포함':'With ties';
  return ko?'판정 보류':'Incomplete';
}

function change(r:Row,k:Product,ko:boolean) {
  const v=r[k];
  if (!v) return '—';
  const arrow=v.direction==='up'?'↑':v.direction==='down'?'↓':'–';
  const n=v.change_pp?Math.abs(v.change_pp).toFixed(3):v.direction==='flat'?'0.000':'&lt;0.001';
  return `<b data-dir="${v.direction}"><span class="sr-only">${names[k]} </span>${arrow} ${n}<span class="sr-only"> ${ko?'%p':'pp'}</span></b>`;
}

// Each line describes one product. Never connect through a sampling break.
export function shareChart(d:Pick<SourceView,'months'|'breaks'> & {span:number},
    r:Record<Product,{direction:Row['api']['direction']|null;percent:number[]}|undefined>,key:Product,large=false) {
  const series=r[key];
  if (!series) return '';
  const v=series.percent, w=large?280:78, h=large?88:26;
  const max=Math.max(...v),min=large?0:Math.min(...v);
  const x=(i:number)=>5+i*(w-10)/d.span;
  const y=(i:number)=>max===min?h/2:h-5-(h-10)*(v[i]-min)/(max-min);
  let previous='';
  const points=v.map((_,i)=>{
    const stop=d.breaks[key].includes(d.months[i]);
    const segment=i && !stop?`<line ${previous} x2="${x(i)}" y2="${y(i)}"/>`:'';
    previous=`x1="${x(i)}" y1="${y(i)}"`;
    return segment+`<circle cx="${x(i)}" cy="${y(i)}" r="${large?3.4:i===d.span?2.8:1.8}"/>`;
  });
  return `<svg class="as-plot" aria-hidden="true" viewBox="0 0 ${w} ${h}" data-dir="${series.direction??'none'}">${points}</svg>`;
}

function list(d:SourceView,ko:boolean) {
  const lang=ko?'ko':'html';
  const labels=ko?{all:'전체',aligned:'같은 방향',split:'엇갈림',flat:'보합 포함'}:
    {all:'All',aligned:'Aligned',split:'Split',flat:'With ties'};
  const filters=d.filters!.map(f=>{
    const label=`${labels[f.key]} <b>${f.count??'–'}</b>`;
    return f.count===null?`<span aria-disabled="true">${label}</span>`:
      `<a data-choice="${f.key}" href="${f.links[lang]}"${d.filter===f.key?' aria-current="true"':''}>${label}</a>`;
  }).join('');
  const empty=d.complete?(ko?'이 조건에 맞는 주제가 없습니다.':'No topics match this filter.'):
    (ko?'세 표본이 모두 있어야 방향을 분류할 수 있습니다.':'This filter needs all three samples.');
  const items=d.rows.map(r=>`<li><a class="as-row" id="${r.slug}" href="${r.links[lang]}">
    <strong class="as-name">${escape(ko?r.ko:r.en)}</strong>
    ${products.map(k=>`<span class="as-cell" data-key="${k}">${shareChart(d,r,k)}${change(r,k,ko)}</span>`).join('')}
    <span class="as-result" data-pattern="${r.pattern}">${describe(r,ko)}</span></a></li>`).join('');
  return `<nav class="as-filters" aria-label="${ko?'변화 방향':'Direction'}">${filters}</nav>
    <div class="as-table">
      <div class="as-row as-head"><span>${ko?'주제':'Topic'}</span>${products.map(k=>`<span>${names[k]}</span>`).join('')}
        <span>${ko?'방향':'Direction'}</span></div>
      ${items?`<ul>${items}</ul>`:`<p class="as-empty">${empty}
        <a href="${d.filters![0].links[lang]}">${ko?'전체 보기':'Show all'}</a></p>`}
    </div>`;
}

function detail(d:SourceView,ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  const row=d.rows[0],pct=(v:number)=>v.toFixed(d.basis==='sample'?2:3)+'%';
  const panels=products.map(k=>{
    const v=row[k];
    const numbers=v?`<b data-dir="${v.direction}">${escape(deltaLabel(v.change_pp,v.direction))} ${ko?'%p':'pp'}</b>
        <span>${pct(v.percent[0])} → ${pct(v.percent[d.span])}</span>${shareChart(d,row,k,true)}`:'—';
    return `<div class="as-panel"><strong>${names[k]}</strong>${numbers}</div>`;
  }).join('');
  return `<div class="as-heading"><strong>${describe(row,ko)}</strong>
    <a href="${row.api_trend[ko?'ko':'html']}">${t('API trend & citations','API 추세와 인용')} →</a></div>
    <div class="as-panels">${panels}</div>
    <p class="hint">${t('Each chart starts at 0%. The upper limit varies by product.','각 차트는 0%에서 시작하며 위쪽 눈금은 제품별로 다릅니다.')}</p>
    <table class="as-months"><thead><tr><th scope="col">${t('Month','월')}</th>
      ${products.map(k=>`<th scope="col">${names[k]}</th>`).join('')}</tr></thead><tbody>
    ${d.months.map((m,i)=>`<tr><th scope="row">${monthLabel(m,ko,false)}</th>${products.map(k=>
      `<td>${row[k]?pct(row[k]!.percent[i]):'—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function korea(d:SourceView,ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  if (!d.korea) {
    if ((d.focus && d.focus!=='customer-support') || d.korea_state==='off') return '';
    return `<p class="hint">${d.korea_state==='withdrawn'?
      t('The Korean activity comparison was withdrawn.','한국 업무 지표가 철회됐습니다.'):
      t('The Korean activity comparison is under review.','한국 업무 지표는 검토 중입니다.')}</p>`;
  }
  const {signals:s,claude_ai:c,iwa}=d.korea;
  return `<section id="korea" tabindex="-1">
    <p class="as-kicker">${t('Separate measure · Korea · Apr–Sep 2026','별도 지표 · 한국 · 2026년 4~9월')}</p>
    <h2>${t('Responding to customer inquiries','고객 문의 응대')}</h2>
    <p>${t('Both sources use the same activity code. The periods and denominators differ. These series stay separate from each other and from the global topic filter.',
      '두 자료의 업무 코드는 같지만 기간과 분모가 다릅니다. 위의 전 세계 요청 주제와 구분하며 기간·분모 선택도 적용되지 않습니다.')}</p>
    <p class="hint">O*NET IWA · ${iwa} · ${t('Country of use','한국은 국가 기준입니다.')}</p>
    <div class="as-context">
      <div><h3>Claude.ai</h3><p>${t('Monthly · all sampled usage in Korea','월별 · 한국 전체 사용 표본')}</p>
        <dl>${c.months.map((m,i)=>`<div><dt>${monthLabel(m,ko,false)}</dt><dd>${c.percent[i].toFixed(2)}%</dd></div>`).join('')}</dl>
        <a href="${c.url}" rel="noreferrer">claude_ai.csv ↗</a></div>
      <div><h3>OpenAI Signals</h3><p>${t('Quarterly · work messages on personal ChatGPT plans in Korea','분기별 · 한국 ChatGPT 개인 요금제의 업무 메시지')}</p>
        <dl>${s.quarters.map((q,i)=>`<div><dt>${ko?(i+2)+'분기':q.slice(5)}</dt><dd>${s.percent[i].toFixed(3)}%</dd></div>`).join('')}</dl>
        <a href="${s.guide}" rel="noreferrer">${t('Data dictionary','자료 정의')} ↗</a></div>
    </div>
    <p class="hint">${t('No monthly averaging, cross-provider difference or combined share.','월별 비중을 단순 평균하거나 두 공급자의 수치를 빼거나 합산하지 않습니다.')}</p>
    <details><summary>${t('Source versions and credits','판본과 이용 표시')}</summary>
      <p lang="en">${s.credit} ${s.changes}</p>
      <p><a href="${s.url}">OpenAI Signals v3.0</a> · <a href="${s.license_url}">CC BY 4.0</a></p>
      <p>ZIP · SHA-256 <code>${s.sha256}</code></p>
      <p>${c.credit} <a href="${c.guide}">CC BY</a> · SHA-256 <code>${c.sha256}</code></p>
    </details></section>`;
}

export function sourcePage(d:SourceView & {highlights?:SourceView['board']},ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  const title=d.focus?escape(ko?d.rows[0].ko:d.rows[0].en):t('Product comparison','제품별 변화 비교');
  const reasons={
    code_partial_april:t('Claude Code covers part of April.','Claude Code의 4월 자료는 일부 기간만 포함합니다.'),
    api_background_august:t('Some background API calls were excluded from August.','8월부터 일부 API 백그라운드 호출이 제외됐습니다.'),
    code_midnight_september:t('Claude Code changed how sessions crossing midnight are included in September.','9월에 Claude Code의 자정을 넘는 세션 포함 기준이 바뀌었습니다.'),
  };
  const blocked=products.filter(k=>d.sources[k].state!=='current').map(k=>names[k]);
  const receipt=products.map(k=>{
    const s=d.sources[k];
    return s.state==='current' && 'file' in s?`<p>${names[k]} · <a rel="noreferrer" href="${s.url}">${s.file} ↗</a>
      <br>SHA-256 <code>${s.sha256}</code></p>`:'';
  }).join('');
  const order=d.sort==='rank'?t('By API rank shift','API 순위 변동순'):t('By API change','API 비중 변화순');
  return `<h1>${title}</h1>
    <p class="aw-intro">${t('Anthropic · Global topic shares by product. Compare directions only.',
      'Anthropic · 각 제품의 전 세계 표본에서 주제별 비중의 변화 방향을 비교합니다.')}</p>
    ${controls(d,ko)}
    <div class="as-info">
      <details><summary>${d.notes.length?t('Sampling','표집 주의')+' · '+d.notes.length:t('Samples','표본 정의')}</summary>
        ${d.notes.length?`<p>${d.notes.map(k=>reasons[k as keyof typeof reasons]).join(' ')}
          ${t('Lines break at these boundaries. Endpoint differences are descriptive only.','해당 경계에서 선을 끊었습니다. 양 끝의 차이에는 표집 변화가 반영될 수 있습니다.')}</p>`:''}
        <p>${t('API counts sampled request and response pairs excluding Claude Code. Claude Code samples 24-hour windows of user-started sessions on individual plans. Claude.ai samples conversations.',
          'API는 Claude Code를 제외한 요청·응답 쌍, Claude Code는 개인 요금제 사용자가 시작한 세션의 24시간 구간, Claude.ai는 대화를 표집합니다.')}</p>
      </details>
      ${d.highlights?`<a class="ah-link" href="${d.highlights[ko?'ko':'html']}">${t('Highlights','주목할 변화')}<span class="as-long">&#160;→</span></a>`:''}
      ${d.korea?`<a href="#korea">${t('Korea','한국')}<span class="as-long">${t('','&#160;고객 응대')}&#160;↓</span></a>`:''}
      <a href="#methods">${t('Sources','출처')}<span class="as-long">${t('','·기준')}&#160;↓</span></a>
    </div>
    ${blocked.length?`<p class="hint">${blocked.join(', ')} · ${t('Unavailable. Three-way classification paused.','자료를 이용할 수 없어 세 제품의 방향 판정을 보류합니다.')}</p>`:''}
    ${d.focus?detail(d,ko):`<p class="as-caption">${order} · ${t('percentage points','시작 대비 증감(%p)')}</p>${list(d,ko)}`}
    ${korea(d,ko)}
    <section id="methods" tabindex="-1"><h2>${t('Reading the comparison','판독 기준과 출처')}</h2>
      <p>${t('Only the direction of the change between the first and last month is compared. Aligned means three increases or three decreases. Split requires both signs. All other complete rows include a tie.',
        '처음과 마지막 달을 비교합니다. 세 제품 모두 상승하거나 모두 하락하면 같은 방향입니다. 상승과 하락이 함께 있으면 엇갈림으로, 그 외에는 보합 포함으로 표시합니다.')}</p>
      <p>${t('Within 20 topics uses each product’s own monthly sum. Direction is determined before rounding. Each small chart has its own scale. These are different samples from one provider. The results do not establish traffic, market share or causality.',
        '공개 20개 주제를 선택하면 각 제품의 해당 월 합계로 나눕니다. 반올림 전에 방향을 판정합니다. 작은 차트의 눈금은 서로 다릅니다. 한 공급자의 서로 다른 표본이므로 요청량·시장 점유율·인과관계를 추정할 수 없습니다.')}</p>
      <p>${d.sources.api.credit} <a href="${d.sources.api.guide}">CC BY</a> · ${t(d.sources.api.changes,'Augnes가 자료를 선별하고 주제명을 번역·요약해 비중과 증감을 계산했습니다.')}</p>
      ${receipt}
      <a href="#main">${t('Back to top','위로')} ↑</a></section>`;
}
