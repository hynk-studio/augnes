import { highlightLinks, type Highlights } from './agent-watch-highlights';
import { monthLabel } from './agent-watch-timeline';
import { escape } from './page';

type Row=Highlights['rows'][number];
const products=['api','code','chat'] as const;
type Product=typeof products[number];
const names={api:'API',code:'Claude Code',chat:'Claude.ai'};
const productList=(keys:Product[])=>keys.map(k=>names[k]).join(', ');

function signals(r:Row['alternate'],ko:boolean) {
  const all=r.aligned==='up'?(ko?'함께 상승':'All up'):(ko?'함께 하락':'All down');
  return [
    r.aligned?all:'',
    r.reversed.length?productList(r.reversed)+(ko?' 반전':' reversed'):'',
    r.widening?(ko?'엇갈림 ':'Opposite pairs ')+r.opposed.join(' → ')+(ko?'쌍':''):'',
  ].filter(Boolean).join(' · ') || (ko?'해당 조건 없음':'No matches');
}

function movement(d:Highlights,r:Row,k:Product,ko:boolean) {
  const {direction,change_pp,percent}=r[k];
  const amount=(i:number)=>{
    const dir=direction[i],n=change_pp[i];
    const value=n || dir==='flat'?Math.abs(n).toFixed(3):'&lt;0.001';
    const arrow=dir==='up'?'↑':dir==='down'?'↓':'–';
    const note=monthLabel(d.months[i],ko,false)+' → '+monthLabel(d.months[i+1],ko,false);
    return `<span class="${i?'ah-now':'ah-before'}" data-dir="${dir}"><span class="sr-only">${note} </span>${arrow} ${value}</span>`;
  };
  // Three local points. Do not imply continuity through a sampling change.
  const low=Math.min(...percent),range=Math.max(...percent)-low;
  const y=percent.map(n=>range?26-21*(n-low)/range:15);
  const plot=y.map((v,i)=>{
    const x=4+24*i;
    const line=!i || d.breaks[k].includes(d.months[i])?'':`<line x1="${x-24}" y1="${y[i-1]}" x2="${x}" y2="${v}"/>`;
    return line+`<circle cx="${x}" cy="${v}" r="${i===2?3:2.2}"/>`;
  }).join('');
  return `<div class="ah-cell" data-key="${k}" data-before="${direction[0]}" data-now="${direction[1]}">
    <span class="ah-name">${names[k]}</span>
    <svg aria-hidden="true" data-dir="${direction[1]}" viewBox="0 0 56 31">${plot}</svg>
    ${amount(0)}${amount(1)}</div>`;
}

function item(d:Highlights,r:Row,ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const title=escape(ko?r.ko:r.en),lang=ko?'ko':'html';
  const alt=d.basis==='sample'?t('Within 20 topics','공개 20개 주제 중'):t('Full sample','전체 표본');
  const month=d.months.map(m=>monthLabel(m,ko,false));
  const sensitivity=r.sensitive?t('Basis-sensitive','분모 민감'):r.changed.length?t('Direction varies','방향 차이'):'';
  const notes=[sensitivity,r.sampling_flags.length?t('Sampling break','표집 주의'):''].filter(Boolean).join(' · ');
  const affected=r.sampling_flags.map(k=>k==='aligned'?t('alignment','동반 변화'):k==='reversed'?t('reversal','반전'):t('widening','엇갈림 확대'));
  const url=highlightLinks(d.months[2],d.basis==='sample'?'topics':'sample','sensitive')[lang];
  return `<article class="ah-row" id="${r.slug}" tabindex="-1">
    <div class="ah-grid">
      <div class="ah-topic"><h2>${title}</h2><div>${signals(r,ko)}</div></div>
      ${products.map(k=>movement(d,r,k,ko)).join('')}
    </div>
    <details class="ah-more"><summary><span>${t('Evidence','근거 보기')}<span class="sr-only"> · ${title}</span></span>${notes?`<strong>${notes}</strong>`:''}</summary>
      <div class="ah-proof">
        <p>${t('Opposite product pairs','반대로 움직인 제품 쌍')}　${r.opposed.join(' → ')}${ko?'쌍':''}</p>
        ${affected.length?`<p>${t('Sampling changed across a step used for ','표집 기준이 바뀐 구간을 포함하는 판정은 ')}${affected.join(', ')}${ko?'입니다.':'.'}</p>`:''}
        <p>${alt}　<b>${signals(r.alternate,ko)}</b>
          ${r.changed.length?`<br>${t('Products with a direction change under the other denominator','분모에 따라 방향이 다른 제품')} · ${productList(r.changed)}`:''}</p>
        <nav aria-label="${title} · ${t('Monthly evidence','월별 근거')}">
          <a class="ah-previous" href="${r.previous[lang]}">${month[0]} → ${month[1]} ${t('detail','상세')}</a>
          <a class="ah-current" href="${r.current[lang]}">${month[1]} → ${month[2]} ${t('detail','상세')}</a>
          ${r.sensitive?`<a href="${url}#${r.slug}">${t('Switch basis','다른 분모로 보기')}</a>`:''}
        </nav>
      </div>
    </details>
  </article>`;
}

export function monthControls(d:Pick<Highlights,'periods'|'basis'|'bases'>,end:string,ko:boolean,follow=false) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const lang=ko?'ko':'html';
  const index=d.periods.findIndex(p=>p.end===end);
  const step=(prev:boolean)=>{
    const link=d.periods[index+(prev?-1:1)]?.links;
    const label=prev?t('Previous month','이전 달'):t('Next month','다음 달');
    const arrow=prev?'←':'→';
    return link?`<a rel="${prev?'prev':'next'}" aria-label="${label}" href="${link[lang]}">${arrow}</a>`:
      `<span aria-disabled="true" aria-label="${label}">${arrow}</span>`;
  };
  const options=d.periods.slice().reverse().map(p=>{
    const label=monthLabel(p.end,ko);
    return `<li>${p.links?`<a href="${p.links[lang]}"${p.end===end?' aria-current="date"':''}>${label}</a>`:label+' · '+t('On hold','검수 중')}</li>`;
  }).join('');
  const basis=(key:Highlights['basis'],label:string)=>
    `<a data-basis="${key}" class="action-link" href="${d.bases[key][lang]}"${d.basis===key?' aria-current="page"':''}>${label}</a>`;
  return `<div class="ah-controls">
      <nav class="ax-date ah-month${follow?' af-month':''}" aria-label="${t('Ending month','기준 월')}">${step(true)}
        <details><summary>${monthLabel(end,ko)}</summary><ul>${options}</ul></details>${step(false)}</nav>
      <div class="aw-toolbar"><nav class="public-actions ah-bases${follow?' af-bases':''}" aria-label="${t('Denominator','분모')}">
        ${basis('sample',t('Full sample','전체 표본'))}${basis('topics',t('Within 20 topics','공개 20개 주제 중'))}
      </nav></div>
    </div>`;
}

export function highlightPage(d:Highlights & {followups?:Highlights['comparison']},ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const lang=ko?'ko':'html',end=d.months[2];
  const month=d.months.map(m=>monthLabel(m,ko,false));
  const labels={all:t('Picks','선별'),aligned:t('Aligned','동반'),reversed:t('Turns','반전'),
    widening:t('Wider','엇갈림↑'),sensitive:t('Basis','분모 민감')};
  const tag={aligned:t('Together','동반 변화'),reversed:t('Reversal','방향 반전'),widening:t('Wider split','엇갈림 확대')};
  const shortcuts=d.examples.map(({key,slug})=>{
    const r=d.rows.find(row=>row.slug===slug)!;
    return `<a href="#${slug}"><span>${tag[key]} ↓</span><strong>${escape(ko?r.ko:r.en)}</strong></a>`;
  }).join('');
  const filters=d.filters.map(f=>`<a data-choice="${f.key}" href="${f.links[lang]}"${d.filter===f.key?' aria-current="true"':''}>
    ${labels[f.key]} <b>${f.count}</b></a>`).join('');
  const warnings=products.flatMap(k=>d.breaks[k].map(date=>names[k]+' · '+monthLabel(date,ko,false))).join(' / ');

  const help={
    all:t('A topic can match several rules.','한 주제가 여러 조건에 해당할 수 있습니다.'),
    aligned:t('All three products rose or all fell in the latest step.','마지막 구간에서 세 제품의 비중이 모두 올랐거나 모두 내렸습니다.'),
    reversed:t('At least one product switched from up to down or down to up.','최소 한 제품이 상승에서 하락으로, 또는 하락에서 상승으로 바뀌었습니다.'),
    widening:t('More pairs of products moved in opposite directions than in the previous step.','서로 반대 방향으로 움직인 제품 쌍이 늘었습니다.'),
    sensitive:t('Switching the denominator changes a finding or which products reversed. Includes topics selected only on the other basis.',
      '분모에 따라 판정이나 반전 제품이 달라집니다. 다른 분모에서만 선별되는 주제도 포함합니다.'),
  };
  const caption=month[0]+'→'+month[1]+' / '+month[1]+'→'+month[2]+' ('+t('pp','%p')+')';
  return `<h1>${t('Monthly highlights','주목할 변화')}</h1>
    ${d.followups?`<a class="af-link" href="${d.followups[lang]}">${t('Follow-ups','후속 관측')} →</a>`:''}
    ${monthControls(d,end,ko)}
    ${shortcuts?`<nav class="ah-picks" aria-label="${t('Jump to an example','대표 주제로 이동')}">${shortcuts}</nav>`:''}
    <nav class="ah-filters" aria-label="${t('Select changes','변화 선별')}">${filters}</nav>
    <div class="ah-guide">
      <span>${help[d.filter]}</span><a href="#methods">${t('How to read','판독 기준')} ↓</a>
    </div>
    <div class="ah-results"><div class="ah-caption"><b>${caption}</b>
      ${warnings?`<span>${t('Sampling','표집 변경')} · ${warnings}</span>`:''}</div>
    ${d.rows.map(r=>item(d,r,ko)).join('') ||
      `<p>${t('No topics match.','해당 주제가 없습니다.')} <a href="${d.filters[0].links[lang]}">${t('See picks','선별 목록')}</a></p>`}</div>
    <section id="methods" tabindex="-1">
      <h2>${t('How to read the changes','변화를 읽는 방법')}</h2>
      <p>${t('Each row shows two consecutive monthly changes in percentage points. Each mini chart has its own scale. The arrows use signs before rounding. A zero never counts as a reversal or an opposite direction.',
        '각 주제는 직전과 최근 두 구간의 비중 증감(%p)을 보여줍니다. 작은 차트마다 눈금이 다릅니다. 반올림 전에 방향을 정하며 보합은 반전이나 반대 방향에 포함하지 않습니다.')}</p>
      <ul>${(['aligned','reversed','widening','sensitive'] as const).map(k=>`<li><b>${k==='sensitive'?t('Basis-sensitive','분모 민감'):tag[k]}</b> · ${help[k]}</li>`).join('')}</ul>
      <p>${t('We show each matching topic once. We place unclassified topics last. We sort by the number of rules matched. For ties, we prefer results without sampling warnings or a change of findings across denominators, then larger API changes. Shortcuts choose distinct named examples, preferring rules without sampling breaks and topics less sensitive to the denominator.',
        '20개 주제 중 조건을 충족한 주제를 한 번씩 보여줍니다. 분류 불명은 끝에 둡니다. 해당 조건이 많은 주제가 먼저 나오고, 동률이면 표집 주의가 없는 주제, 분모에 덜 민감한 주제, API 변화 폭이 큰 주제 순입니다. 바로가기는 분류 불명 항목을 제외하고 표집 변경과 분모에 덜 민감한 사례를 우선합니다.')}</p>
      <p>${t('Global Anthropic samples use different units. The API excludes Claude Code and samples request-response pairs. Claude Code samples 24-hour session windows. Claude.ai samples conversations. Within 20 topics divides by each product’s monthly topic sum. These are exploratory comparisons. They do not establish traffic, market share or statistical significance.',
        'Anthropic의 전 세계 표본에서 API는 Claude Code를 제외한 요청·응답 쌍, Claude Code는 세션의 24시간 구간, Claude.ai는 대화가 단위입니다. 공개 20개 기준은 제품별 월간 주제 합계로 나눕니다. 실제 이용량이나 시장 점유율, 통계적 유의성을 추정할 수 없습니다.')}</p>
      <p>${t('Lines stop at sampling breaks. April has partial Claude Code coverage, the API excluded some background calls from August, and Claude Code changed the midnight session rule in September. Check the monthly details before citing.',
        '표집 기준이 달라진 곳은 선을 끊었습니다. Claude Code는 4월 일부 기간만 포함했고 9월에는 자정을 넘는 세션 기준이 바뀌었습니다. API는 8월부터 일부 백그라운드 호출을 제외했습니다. 인용 전 월별 상세를 확인하세요.')}</p>
      <p>${d.sources.api.credit} <a href="${d.sources.api.guide}">CC BY</a> · ${t(d.sources.api.changes,'Augnes가 자료를 선별하고 주제명을 번역해 비중과 증감을 계산했습니다.')}</p>
      <a href="${d.comparison[lang]}#methods">${t('Sources and editions','출처와 판본')} →</a>
    </section>`;
}
