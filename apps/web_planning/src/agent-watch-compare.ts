import { deltaLabel, formatted, type Filter, type Overview } from './agent-watch';
import { interval, monthLabel } from './agent-watch-timeline';
import { escape } from './page';

export function nextViews(actions:Overview['related'],ko:boolean) {
  if (!actions) return '';
  const lang=ko?'ko':'html';
  return `<nav class="ax-next" aria-label="${ko?'이 구간 더 보기':'Explore this period'}">
    <a href="${actions.products[lang]}">${ko?'제품별 비교':'Compare products'} →</a>
    ${actions.watchlist?`<a href="${actions.watchlist[lang]}">${ko?'관심 목록':'Watchlist'} →</a>`:''}</nav>`;
}

// All controls resolve on the server. Every bar starts at the same zero
// and uses the full period's maximum, including when a filter is active.
export function comparisonPage(data:Overview,ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const lang=ko?'ko':'html';
  const {periods,filter,months,basis,rows,max_abs_pp:max}=data;
  const index=periods.findIndex(p=>p.months[1]===months[1]);
  const labels:Record<Filter,string>={
    all:t('All','전체'),up:t('Up','상승'),down:t('Down','하락'),flat:t('Flat','보합'),
    reversals:t('Reversals','방향 반전'),
  };
  const flipped=filter==='reversals';
  const other=t('Within 20 topics','공개 20개 주제 중');
  const step=(prev:boolean)=>{
    const entry=periods[index+(prev?-1:1)];
    const arrow=prev?'←':'→';
    const name=prev?t('Previous month','이전 달'):t('Next month','다음 달');
    return entry?.links?`<a rel="${prev?'prev':'next'}" href="${entry.links[lang]}" aria-label="${name} · ${interval(entry.months,ko)}">${arrow}</a>`:
      `<span aria-disabled="true" aria-label="${name}">${arrow}</span>`;
  };
  const options=periods.slice().reverse().map(p=>{
    const label=interval(p.months,ko);
    if (!p.links) return `<li>${label} · ${t('Under review','검토 중')}</li>`;
    return `<li><a href="${p.links[lang]}"${p.months[1]===months[1]?' aria-current="date"':''}>${label}</a></li>`;
  }).join('');
  const basisLink=(key:Overview['basis'],label:string)=>
    `<a class="action-link" href="${data.bases[key][lang]}"${basis===key?' aria-current="page"':''}>${label}</a>`;
  const filters=data.filters.map(f=>
    `<a href="${f.links[lang]}" data-choice="${f.key}"${filter===f.key?' aria-current="true"':''}>
      <span>${labels[f.key]}</span> <b>${f.count}</b></a>`).join('');
  const [start,end]=months.map(m=>monthLabel(m,ko,false));
  const unit=ko?'%p':'pp';
  const items=rows.map(r=>{
    const {first,last}=formatted(r.values,basis);
    const delta=escape(deltaLabel(r.values.change_pp,r.direction));
    const amount=r.values.change_pp;
    const width=max?50*Math.abs(amount)/max:0;
    const alternate=deltaLabel(r.other_change_pp,r.other_direction)+' '+unit;
    const why=escape((basis==='sample'?other:t('Full sample','전체 표본'))+' · '+alternate);
    const reverse=r.reversal && !flipped?`<span class="ax-mark" title="${why}"><span aria-hidden="true">⇄</span><span class="sr-only">${labels.reversals} · ${why}</span></span>`:'';
    return `<li><a id="${r.slug}" href="${r.links[lang]}" class="ax-row" data-direction="${r.direction}">
      <span class="ax-name">${escape(ko?r.ko:r.en)}${reverse}</span>
      <span class="ax-values"><span>${first}</span> → <strong>${last}</strong></span>
      <svg class="ax-scale" aria-hidden="true" height="24" width="100%">
        <line x1="50%" x2="50%" y2="24"/>
        ${r.direction!=='flat' && width<1.6?`<svg x="50%" overflow="visible"><path d="M 0 9 L ${r.direction==='up'?4:-4} 12 L 0 15 Z"/></svg>`:''}
        <rect x="${amount<0?50-width:50}%" y="7" height="10" width="${width}%"/>
      </svg>
      <span class="ax-delta">${delta} <small>${unit}</small></span>
      ${flipped?`<span class="ax-peer" data-direction="${r.other_direction}">${why}</span>`:''}
      <span class="ax-open" aria-hidden="true">›</span></a></li>`;
  }).join('');
  const [startTotal,endTotal]=data.published_total_bp.map(n=>(n/100).toFixed(2)+'%');
  const pending=periods.filter(p=>!p.links);
  const all=data.filters[0].links[lang];
  return `<h1>${t('API topic trends','API 요청의 주제별 변화')}</h1>
    <p class="aw-intro">${t('Anthropic Economic Index · Global first-party API sample, excluding Claude Code.',
      'Anthropic Economic Index · 전 세계 직접 API 표본에서 Claude Code 제외')}</p>
    ${nextViews(data.related,ko)}
    <div class="ax-controls">
      <nav class="ax-date" aria-label="${t('Comparison period','비교 기간')}">
        ${step(true)}<details><summary>${interval(months,ko)}</summary><ul>${options}</ul></details>${step(false)}
      </nav>
      ${data.highlights?`<a class="ah-link" href="${data.highlights[lang]}">${t('Highlights','주목할 변화')} →</a>`:''}
      ${data.trends?`<a class="at-enter" href="${data.trends[lang]}">${t('Trends','추세·순위')} →</a>`:''}
      <div class="aw-toolbar"><nav class="public-actions" aria-label="${t('Choose a denominator','분모 선택')}">
        ${basisLink('sample',t('Full sample','전체 표본'))}${basisLink('topics',other)}
      </nav></div>
    </div>
    ${pending.length?`<p class="aw-hold">${t('Under review','검토 중')} · ${pending.map(p=>interval(p.months,ko)).join(' / ')}</p>`:''}
    <nav class="ax-filters" aria-label="${t('Filter topics by change','증감별 주제 필터')}">${filters}</nav>
    <p class="ax-guide">${flipped?t(
      'The 20 topics covered '+startTotal+' → '+endTotal+' of the sample. Each row shows the change under both denominators.',
      '공개 20개 주제의 합계는 '+startTotal+' → '+endTotal+'입니다. 각 행에 두 기준의 증감을 함께 표시합니다.'):
      t('Largest shifts first. ⇄ Direction reverses when you switch denominators.',
      '변화 폭이 큰 순서입니다. ⇄는 분모에 따라 방향이 바뀝니다.')}</p>
    <div class="ax-list">
      <div class="ax-row ax-header" aria-hidden="true">
        <span>${t('Topic','주제')}</span><span>${start} → ${end}</span>
        <span class="ax-scale"><span>${t('Decrease','하락')}</span>0<span>${t('Increase','상승')}</span></span>
        <span>${t('Change','증감')}</span>
      </div>
      ${items?`<ul aria-label="${labels[filter]} · ${interval(months,ko)}">${items}</ul>`:
        `<p class="ax-empty">${t('No topics match this filter for this period.','이 기간에 해당하는 주제가 없습니다.')}
          <a href="${all}">${t('Show all topics','전체 주제 보기')}</a></p>`}
    </div>
    <p class="hint">${t('Changes are in percentage points (pp), calculated before rounding. Select a topic for the monthly chart, sources and citation.',
      '증감은 반올림 전에 계산한 퍼센트포인트(%p)입니다. 주제를 선택하면 월별 차트와 출처, 인용문을 볼 수 있습니다.')}</p>
    <p>${t('The 20 published topics account for '+startTotal+' → '+endTotal+' of the sample. The second view divides each share by that month’s total. Shares alone cannot establish request counts.',
      '공개 20개 주제가 전체 표본에서 차지한 비중은 '+startTotal+' → '+endTotal+'입니다. 두 번째 기준은 각 주제의 비중을 그달의 공개 주제 합계로 나눕니다. 비중만으로 실제 요청 건수는 알 수 없습니다.')}</p>
    <p class="hint"><a href="https://www.anthropic.com/economic-index" rel="noreferrer">Anthropic Economic Index data</a> · <a href="${data.use.guide}">CC BY</a> ·
      ${t('Topic labels adapted and changes calculated by Augnes.','Augnes가 주제명을 번역·요약하고 증감을 계산했습니다.')}</p>`;
}
