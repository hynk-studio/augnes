import type { Environment } from './access';
import type { BusinessReading } from './agent-watch-btos';
import { citationBox } from './agent-watch-share';
import { monthLabel } from './agent-watch-timeline';
import { publicOrigin } from './recipient-origins';

type Point=BusinessReading['points'][number];
const local=(ko:boolean)=>(en:string,kr:string)=>ko?kr:en;
const range=(p:Point)=>p.start+' – '+p.end;
const unit=(ko:boolean)=>ko?'%p':' pp';
const share=(p:Point)=>p.percent.toFixed(1)+'%';
const se=(p:Point,ko:boolean)=>p.se_pp.toFixed(2)+unit(ko);
const delta=(n:number,ko:boolean)=>(n>0?'+':'')+n.toFixed(1)+unit(ko);
const reason=(why:string,ko:boolean)=>why==='sample'?local(ko)('Sample changed','표본 변경'):
  local(ko)('Question changed','문항 변경');
const caution=(ko:boolean)=>local(ko)('Standard errors apply to each estimate. The significance of the change is unknown.',
  '표준오차는 각 추정치에 해당합니다. 변화가 통계적으로 유의한지는 알 수 없습니다.');

function chart(d:BusinessReading,ko:boolean) {
  const t=local(ko);
  const low=Math.max(0,Math.floor(Math.min(...d.points.map(p=>p.percent)))-1);
  const high=Math.min(100,Math.ceil(Math.max(...d.points.map(p=>p.percent)))+1);
  const x=(i:number)=>38+i*11;
  const y=(i:number)=>18+Math.round((high-d.points[i].percent)/(high-low)*68);
  const guides=[high,low].map((value,i)=>`<text x="31" y="${22+68*i}" text-anchor="end" fill="var(--muted)">${value}%</text>
    <path d="M38 ${18+68*i}h297" stroke="var(--line)"/>`).join('');
  const edges=d.comparisons.map((c,i)=>c.reason?
    `<g data-break="${c.reason}"><path d="M${x(i)+5.5} 17v70" stroke="var(--muted)" stroke-dasharray="3 3"/>
    <text x="${x(i)+5.5}" y="12" text-anchor="middle" fill="var(--title)">${c.reason==='sample'?'1':'2'}</text></g>`:
    `<line x1="${x(i)}" y1="${y(i)}" x2="${x(i+1)}" y2="${y(i+1)}" stroke="currentColor" stroke-width="2"/>`).join('');
  const dots=d.points.map((p,i)=>`<circle cx="${x(i)}" cy="${y(i)}" r="2.8" fill="currentColor" stroke="var(--sheet)">
    <title>${range(p)} · ${share(p)} · SE ${se(p,ko)}</title></circle>`).join('');
  const gaps=d.comparisons.filter(c=>c.reason).map((c,i)=>`<span>${i+1} · ${c.to} ${reason(c.reason!,ko)}</span>`).join('');
  return `<figure class="awq-series"><svg viewBox="0 0 342 96" role="img"
    aria-label="${t('28 two-week estimates. No comparison across the two breaks.','2주 단위 추정치 28개. 두 경계를 가로지르는 비교는 보류했습니다.')}">
    ${guides}${edges}${dots}</svg>
    <div>${d.points[0].start}<span>${d.points.at(-1)!.end}</span></div>
    <figcaption>${gaps}</figcaption></figure>`;
}

export function businessCard(d:BusinessReading,ko:boolean) {
  const t=local(ko), lang=ko?'ko':'html', [a,b]=d.points.slice(-2);
  // The last two reference windows in this vintage are in the same month.
  const days=(p:Point)=>Number(p.start.slice(-2))+'–'+Number(p.end.slice(-2))+(ko?'일':'');
  const dates=monthLabel(a.start.slice(0,7),ko,true)+' · '+days(a)+' → '+days(b);
  return `<article id="census-q7" class="awd-item" aria-labelledby="census-q7-heading">
    <div class="awd-meta">U.S. Census Bureau · BTOS Q7</div>
    <h2 id="census-q7-heading">${t('AI use at U.S. businesses','미국 기업의 AI 활용 비중')}</h2>
    <div class="awd-change"><span>${share(a)} → ${share(b)}</span><strong>${delta(d.change_pp!,ko)}</strong></div>
    <div class="awq-date">${dates}</div>
    ${chart(d,ko)}
    <p>${t('U.S. employers reporting AI or SI use in any business function over two weeks.',
      '직원이 있는 미국 기업 중 2주간 업무에 AI 또는 SI를 썼다고 응답한 비중입니다.')}
    ${t('Standard errors','표준오차')} ${se(a,ko)} · ${se(b,ko)}. ${t('Significance of the change is unknown.','유의한 변화인지는 알 수 없습니다.')}</p>
    <div class="awd-links">
      <a rel="bookmark" href="${d.citation[lang]}">${t('Read & cite','판본 열기·인용')} →</a>
      <a href="${d.check[lang]}">${t('Check for corrections','정정 확인')}</a>
    </div></article>`;
}

export function businessPage(d:BusinessReading,ko:boolean,env:Environment) {
  const t=local(ko), lang=ko?'ko':'html', link=d.citation[lang], check=d.check[lang], origin=publicOrigin(env);
  const pair=d.points.slice(-2);
  const heading=t('What share of U.S. businesses used AI?','미국 기업 중 얼마나 많은 곳이 AI를 썼을까?');
  const subject=t('Share of U.S. employer businesses reporting AI or SI use in any business function in the previous two weeks.',
    '직원이 있는 미국 기업 중 지난 2주 동안 한 가지 이상의 업무에 AI 또는 SI를 활용했다고 응답한 비중입니다.');
  const warning=t('Private preview · internal citation only','비공개 검토 · 내부 인용 전용');
  const change=delta(d.change_pp!,ko);
  const published=t('Published','발표일'), error=t('Standard error','표준오차');
  const cite=pair.map(p=>`${range(p)} · ${share(p)} · ${error} ${se(p,ko)} · ${published} ${p.published} · ${p.location}`);
  const text=[warning,subject,...cite,change+'. '+caution(ko),d.source+' · '+d.workbook.edition+' · Q7',
    t('Augnes calculated the difference.','Augnes가 차이를 계산했습니다.'),origin+link,t('Recheck','정정 확인')+' '+origin+check].join('\n');
  const labels=[t('Reference period','관측 기간'),published,t('Share','비중'),error,t('Change','직전 대비'),t('Sample / term','표본 · 용어'),t('Cell / BTOS','셀 · BTOS')];
  const table=d.points.map((p,i)=>{
    const c=d.comparisons[i-1];
    const difference=!c?'—':c.reason?t('Hold','보류')+' · '+reason(c.reason,ko):delta(c.change_pp!,ko);
    const cells=[p.published,share(p),se(p,ko),difference,p.sample+' / '+p.wording,
      p.location.split('!')[1].split(' ')[0]+' / '+p.code];
    return `<tr${c?.reason?' class="awq-gap"':''}><th scope="row">${range(p)}</th>
      ${cells.map((value,j)=>`<td data-label="${labels[j+1]}">${value}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="az awq">
    <p class="az-tag">${warning} · BTOS Q7</p>
    <h1>${heading}</h1><p>${subject}</p>
    <div class="az-box awq-compare">
      <div><strong>${pair.map(share).join(' → ')}　${change}</strong>
      ${pair.map(p=>`<p><b>${range(p)}</b> · ${share(p)}<br>${published} ${p.published} · ${error} ${se(p,ko)}</p>`).join('')}
      <p class="hint">${caution(ko)}</p></div>${chart(d,ko)}
    </div>
    <h2>${t('Why the line breaks twice','두 구간의 비교를 보류한 이유')}</h2>
    <p>${t('The sample changed from 4 to 5 in July 2026. In October the question changed from AI to SI (formerly AI) and the examples changed. SI is wording in this workbook. It does not establish a level of intelligence.',
      '2026년 7월에 표본이 4차에서 5차로 바뀌었습니다. 10월에는 문항의 AI 표기가 SI(종전 AI)로 바뀌고 예시도 달라졌습니다. SI는 이 판본의 설문 용어입니다. 기술의 지능 수준을 판단할 근거는 없습니다.')}</p>
    <p>${t('The chart keeps both endpoints. Only 25 adjacent pairs share a sample and question. The survey does not identify tasks chosen by agents.',
      '경계 양쪽의 관측값은 유지하고 표본과 문항이 같은 인접 구간 25개만 비교했습니다. 에이전트가 직접 선택한 업무는 이 조사로 알 수 없습니다.')}</p>
    <details><summary>${t('All 28 estimates, errors and source cells','28개 관측값과 표준오차, 원자료 셀 보기')}</summary>
      <p>${t('Both sheets use the same cell for a given period. Dates follow the BTOS code on the calendar sheet.',
        '각 기간의 추정치와 표준오차는 두 시트의 같은 좌표에 있습니다. 날짜는 일정 시트의 BTOS 코드에 따릅니다.')}</p>
      <table><thead><tr>${labels.map(name=>`<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table>
    </details>
    <h2>${t('Source and method','출처와 계산 방법')}</h2>
    <p>${d.source} · ${d.workbook.edition} · Q7<br>Response Estimates / Response Standard Errors / ${d.workbook.calendar}</p>
    <p>${t(d.use,'비공개 검토용입니다. Augnes가 전국 추정치를 선별하고 인접 기간의 차이를 계산했습니다.')}
      ${t('Conditions checked','이용 조건 확인일')} ${d.conditions_as_of} · <a href="${d.workbook.url}" rel="noreferrer">${t('National.xlsx · may change','National.xlsx · 이후 갱신 가능')}</a></p>
    <p>SHA-256 · <code>${d.workbook.sha256}</code></p>
    </div>${citationBox(ko,origin+link,link,check,d.citation.json,text)}`;
}
