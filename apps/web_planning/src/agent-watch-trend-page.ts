import type { Trends } from './agent-watch-trends';
import { deltaLabel } from './agent-watch';
import { renderEvents } from './agent-watch-events';
import { holdMessage, interval, monthLabel } from './agent-watch-timeline';
import { escape } from './page';

type Row=Trends['rows'][number];

function pathChart(r:Row,width:number,height:number,months?:string[]) {
  const large=!!months;
  const low=large?0:Math.min(...r.percent);
  const high=large?Math.max(1,Math.ceil(Math.max(...r.percent))):Math.max(...r.percent);
  const x=(i:number)=>6+i*(width-12)/(r.percent.length-1);
  const y=(value:number)=>high===low?height/2:height-5-(height-(large?16:10))*(value-low)/(high-low);
  const points=r.percent.map((v,i)=>x(i)+','+y(v)).join(' ');
  const dots=r.percent.map((v,i)=>{
    const turn=months&&r.turns.find(t=>t.month===months[i]);
    const at=`cx="${x(i)}" cy="${y(v)}"`;
    if (turn) return `<circle ${at} class="at-turn" r="${turn.spike?8:5}"/>`+
      (turn.spike?`<circle ${at} r="3.5"/>`:'');
    return `<circle ${at} r="${large?4:i===r.percent.length-1?3:2}"/>`;
  }).join('');
  return `<svg class="at-path" viewBox="0 0 ${width} ${height}" aria-hidden="true">
    ${large?`<line x1="6" y1="${height-5}" x2="${width-6}" y2="${height-5}"/>`:''}
    <polyline points="${points}"/>${dots}</svg>`;
}

function describe(r:Row,ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  if (r.pattern==='single') return t('One step','한 구간');
  if (r.pattern==='flat') return t('Unchanged','보합 유지');
  if (r.pattern==='up') return t('Steady rise','연속 상승');
  if (r.pattern==='down') return t('Steady fall','연속 하락');
  if (r.turns.some(v=>v.spike)) return t('Spike & retreat','급등 후 반락');
  return r.turns.length?t(r.turns.length+(r.turns.length===1?' turn':' turns'),'전환 '+r.turns.length+'회'):t('Mixed','혼합');
}

export function controls(d:Pick<Trends,'months'|'span'|'periods'|'spans'|'basis'|'bases'>,ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  const lang=ko?'ko':'html';
  const end=d.months[d.span];
  const index=d.periods.findIndex(p=>p.end===end);
  const period=interval([d.months[0],end],ko);
  const button=(prev:boolean)=>{
    const period=d.periods[index+(prev?-1:1)];
    const arrow=prev?'←':'→', label=prev?t('Previous month','이전 달'):t('Next month','다음 달');
    return period?.links?`<a href="${period.links[lang]}" rel="${prev?'prev':'next'}" aria-label="${label}">${arrow}</a>`:
      `<span aria-disabled="true">${arrow}</span>`;
  };
  const list=d.periods.slice().reverse().map(p=>{
    const label=interval([p.start,p.end],ko);
    return `<li>${p.links?`<a href="${p.links[lang]}"${p.end===end?' aria-current="date"':''}>${label}</a>`:
        label+' · '+t('Under review','검토 중')}</li>`;
  }).join('');
  const spans=d.spans.map(s=>{
    const label=s.span+t(' mo','개월');
    const reason=s.state==='short'?t('Not enough history','이전 자료 부족'):t('Under review','검토 중');
    return s.links?`<a href="${s.links[lang]}"${d.span===s.span?' aria-current="true"':''}>${label}</a>`:
      `<span aria-disabled="true" title="${reason}">${label}<span class="sr-only"> · ${reason}</span></span>`;
  }).join('');
  const basis=(key:Trends['basis'],label:string)=>`<a class="action-link" href="${d.bases[key][lang]}"${d.basis===key?' aria-current="page"':''}>${label}</a>`;
  const refused=['short','hold'].flatMap(state=>{
    const lengths=d.spans.filter(s=>s.state===state).map(s=>s.span);
    if (!lengths.length) return [];
    return [lengths.join(', ')+t(' mo','개월')+' · '+
      (state==='short'?t('insufficient history','이전 자료 부족'):t('under review','검토 중'))];
  });
  const latest=d.periods.at(-1);
  if (latest && !latest.links) refused.push(interval([latest.start,latest.end],ko)+t(' under review',' 검토 중'));
  return `<div class="at-controls">
    <nav class="ax-date" aria-label="${t('Comparison period','비교 기간')}">
      ${d.periods.length===1?`<strong>${period}</strong>`:`${button(true)}<details><summary>${period}</summary><ul>${list}</ul></details>${button(false)}`}
    </nav>
    <nav class="at-spans" aria-label="${t('Period length','비교 기간 길이')}">${spans}</nav>
    <div class="aw-toolbar"><nav class="public-actions" aria-label="${t('Choose a denominator','분모 선택')}">
      ${basis('sample',t('Full sample','전체 표본'))}${basis('topics',t('Within 20 topics','공개 20개 주제 중'))}
    </nav></div>
  </div>${refused.length?`<p class="hint">${refused.join('　')}</p>`:''}`;
}

function figures(d:Trends,r:Row,ko:boolean) {
  const pct=(v:number)=>v.toFixed(d.basis==='sample'?2:3)+'%';
  const delta=escape(deltaLabel(r.change_pp,r.direction))+' '+(ko?'%p':'pp');
  const move=r.rank_change>0?'↑'+r.rank_change:r.rank_change<0?'↓'+(-r.rank_change):'–';
  const rank=ko?r.ranks[0]+'위 → '+r.ranks[d.span]+'위':'#'+r.ranks[0]+' → #'+r.ranks[d.span];
  const endpoints=pct(r.percent[0])+' → '+pct(r.percent[d.span]);
  return {delta,move,rank,endpoints,pct};
}

function board(d:Trends,ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  const lang=ko?'ko':'html';
  const link=(key:Trends['sort'],label:string)=>`<a href="${d.sorts[key][lang]}"${key===d.sort?' aria-current="true"':''}>${label}</a>`;
  const items=d.rows.map(r=>{
    const {delta,move,rank,endpoints}=figures(d,r,ko);
    return `<li><a class="at-row" id="${r.slug}" href="${r.links[lang]}" data-dir="${r.direction}">
      <strong class="at-name">${escape(ko?r.ko:r.en)}</strong>
      <span class="at-spark">${pathChart(r,120,34)}</span>
      <span class="at-endpoints">${endpoints}</span>
      <b class="at-delta">${delta}</b>
      <span class="at-rank">${rank} <b>${move}</b></span>
      <span class="at-pattern">${describe(r,ko)}</span>
    </a></li>`;
  }).join('');
  return `<nav class="at-order" aria-label="${t('Order by magnitude','변동 폭 기준 정렬')}">
      ${link('change',t('Share change','비중 변화순'))}${link('rank',t('Rank movement','순위 변동순'))}
      <a href="#rules">${t('How to read','판독 기준')} ↓</a>
    </nav>
    <div class="at-list"><div class="at-row at-head" aria-hidden="true">
      <span>${t('Topic','주제')}</span><span>${t('Local scale','개별 눈금')}</span>
      <span>${t('Start → End','시작 → 종료')}</span><span>${t('Change','증감')}</span>
      <span>${t('Rank · Move','순위 · 변동')}</span><span>${t('Pattern','흐름')}</span>
    </div><ul>${items}</ul></div>`;
}

function detail(d:Trends,ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  const lang=ko?'ko':'html',r=d.rows[0];
  const {delta,move,rank,endpoints,pct}=figures(d,r,ko);
  const labels=d.months.map(m=>`<span>${monthLabel(m,ko,false)}</span>`).join('');
  const lines=d.months.map((m,i)=>{
    const turn=r.turns.find(v=>v.month===m);
    const mark=turn?.spike?t('Spike','급등 후 반락'):turn?.kind==='peak'?t('Peak','고점'):
      turn?t('Trough','저점'):i===0?t('Start','시작'):i===d.span?t('End','종료'):'';
    const proof=r.evidence?.[i-1];
    return `<li class="at-point"><span>${monthLabel(m,ko,false)}</span>
      <b>${pct(r.percent[i])}</b><span>${ko?r.ranks[i]+'위':'#'+r.ranks[i]}</span>
      <span class="at-mark">${turn?`<strong>${mark}</strong>`:mark}</span>
      ${proof?`<a href="${proof[lang]}" aria-label="${interval(proof.months,ko)} · ${t('Read and cite this comparison','월별 비교와 인용')}">${t('Cite','인용')} ↗</a>`:''}</li>`;
  }).join('');
  return `<div class="at-detail" data-dir="${r.direction}">
    <div class="at-key"><strong>${endpoints}</strong><b class="at-delta">${delta}</b></div>
    <div class="at-key"><span>${rank} · ${move}</span><b>${describe(r,ko)}</b></div>
    <div class="at-chart">${pathChart(r,420,112,d.months)}<div>${labels}</div></div>
    <ul>${lines}</ul></div>
    <p class="hint">${t('The baseline is 0%. Rings mark turns. Each citation covers that month and the preceding month. Recheck each source before reusing a trend.',
      '기준선은 0%이고 고리는 전환점입니다. 인용은 해당 월과 직전 월의 비교에 적용됩니다. 추세를 인용할 때는 각 구간의 정정을 확인하세요.')}</p>`;
}

export function trendPage(d:Trends,ko:boolean) {
  const t=(a:string,b:string)=>ko?b:a;
  const title=d.focus?escape(ko?d.rows[0].ko:d.rows[0].en):t('Topic trends & ranks','주제별 추세와 순위');
  return `<h1>${title}</h1>
    <p class="aw-intro">${t('Anthropic Economic Index · Global first-party API sample, excluding Claude Code.',
      'Anthropic Economic Index · 전 세계 직접 API 표본에서 Claude Code 제외')}</p>
    ${d.source_comparison?`<a class="as-enter" href="${d.source_comparison[ko?'ko':'html']}">${t('Compare products','제품별 비교')} →</a>`:''}
    ${controls(d,ko)}
    ${holdMessage(d.paused,ko)}
    ${renderEvents(d.context,ko)}
    ${d.focus?detail(d,ko):board(d,ko)}
    <section id="rules" tabindex="-1"><h2>${t('How to read the trends','판독 기준')}</h2>
    <p>${t('Each small chart uses its own scale. Compare the numbers for size. Changes are in percentage points. Rank is one plus the number of topics with a larger share among the 20. Ties share a rank.',
      '목록의 작은 차트는 주제마다 눈금이 다릅니다. 변화 폭은 증감 수치(%p)로 비교하세요. 순위는 공개 20개 중 비중이 더 큰 주제 수에 1을 더한 값입니다. 비중이 같으면 같은 순위입니다.')}</p>
    <p>${t('Steady means every step moved the same way. A turn is a strict local peak or trough. A spike rises by at least 0.50 pp and loses at least half the gain the next month. A single step cannot establish persistence.',
      '연속 상승·하락은 매달 같은 방향으로 움직인 경우입니다. 전환은 전후 달보다 높거나 낮은 지점입니다. 한 달에 0.50%p 이상 오른 뒤 다음 달 상승분의 절반 이상을 잃으면 급등 후 반락으로 표시합니다. 한 구간으로는 지속성을 판단하지 않습니다.')}</p>
    <p>${t('These are descriptive rules. Neither a share nor a nearby news record establishes a cause or a change in request volume.',
      '관측된 움직임을 요약하는 기준입니다. 비중과 같은 시기 뉴스만으로 원인이나 실제 요청량의 변화를 판단할 수 없습니다.')}</p>
    <p class="hint"><a href="https://www.anthropic.com/economic-index" rel="noreferrer">Anthropic Economic Index data</a> · CC BY ·
      ${t('Labels, shares and ranks adapted by Augnes.','Augnes가 주제명을 번역·요약하고 비중과 순위를 계산했습니다.')}</p></section>`;
}
