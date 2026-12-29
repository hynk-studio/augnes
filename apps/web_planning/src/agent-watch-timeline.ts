import { escape } from './page';
import { deltaLabel, type Reading } from './agent-watch';

const names='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

export function monthLabel(month:string,ko:boolean,year=true) {
  const [yyyy,mm]=month.split('-');
  const n=Number(mm);
  return ko ? (year?yyyy+'년 ':'')+n+'월' : names[n-1]+(year?' '+yyyy:'');
}

export function interval([a,b]:string[],ko:boolean) {
  const across=a.slice(0,4)!==b.slice(0,4);
  return monthLabel(a,ko,ko || across)+' → '+monthLabel(b,ko,!ko || across);
}

type Points=NonNullable<Reading['timeline']>;

// Use an unbroken zero baseline and one scale for the entire available
// history. Draw only edges whose two-month comparison is approved.
function plot(points:Points,end:string,top:number,places:number) {
  const x=(i:number)=>100*(i+.5)/points.length;
  const y=(value:number)=>92-76*value/top;
  const selected=points.findIndex(p=>p.month===end);
  const grid=[top,top/2,0].map(n=>`<line x2="100%" y1="${y(n)}%" y2="${y(n)}%"/>`).join('');
  const axis=[top,top/2,0].map(n=>`<text x="97%" y="${y(n)}%" dy=".35em">${n}%</text>`).join('');
  const lines=points.map((p,i)=>{
    const a=points[i-1];
    if (!a || a.percent===null || p.percent===null || !p.links) return '';
    const left=x(i-1), right=x(i), first=y(a.percent), last=y(p.percent);
    return `<g class="${i===selected?'aw-active':'aw-edge'}">
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon points="${left},92 ${left},${first} ${right},${last} ${right},92" fill="url(#aw-wash)"/>
      </svg>
      <line x1="${left}%" y1="${first}%" x2="${right}%" y2="${last}%"/></g>`;
  }).join('');
  const dots=points.map((p,i)=>{
    if (p.percent===null) return '';
    const cx=x(i), cy=y(p.percent);
    return `<g class="${p.selected?'aw-active':'aw-point'}">
      <circle cx="${cx}%" cy="${cy}%" r="${p.selected?5:3.5}"/>
      <text x="${cx}%" y="${cy}%" dy="-13">${p.percent.toFixed(places)}%</text></g>`;
  }).join('');
  return `<svg class="aw-axis" aria-hidden="true">${axis}</svg>
    <svg class="aw-plot" aria-hidden="true">
      <defs><linearGradient id="aw-wash" gradientUnits="userSpaceOnUse" x2="0" y2="100%">
        <stop stop-color="currentColor" stop-opacity=".14"/>
        <stop offset="1" stop-color="currentColor" stop-opacity=".015"/>
      </linearGradient></defs>
      <g class="aw-grid">${grid}</g>
      <rect x="${x(selected-1)}%" y="4%" width="${100/points.length}%" height="88%" class="aw-band"/>
      ${lines}${dots}
    </svg>`;
}

export function holdText(why:'method'|'coverage'|'review',ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  if (why==='method') return t('Measurement method changed','측정 방법 변경');
  if (why==='coverage') return t('Partial coverage','부분 관측');
  return t('Under review, reason unspecified','검수 중 · 세부 사유 미제공');
}

export function holdMessage(paused:NonNullable<Reading['paused']>,ko:boolean) {
  if (!paused.length) return '';
  const labels=paused.map(p=>interval(p.months,ko)+(p.reason==='review'?'':' · '+holdText(p.reason,ko)));
  return `<p class="aw-hold">${ko?'비교 보류':'Comparisons on hold'} · ${labels.join(' / ')}</p>`;
}

export function timeline(r:Reading,ko:boolean) {
  const data=r.timeline;
  if (!data) return '';
  const t=(en:string,kr:string)=>ko?kr:en;
  const places=r.basis==='sample'?2:3;
  const end=r.months[1], index=data.findIndex(p=>p.month===end);
  const lang=ko?'ko':'html';
  const start=Math.max(0,Math.min(index-4,data.length-7));
  const visible=data.slice(start,start+7);
  const high=Math.max(...data.map(p=>p.percent??0));
  const top=Math.max(2,Math.ceil(high/2)*2);
  const paused=t('Under review','검토 중');
  const name=(i:number)=>interval([data[i-1].month,data[i].month],ko);
  const gaps=r.paused?.filter(p=>visible.some(v=>v.month===p.months[1]))??[];
  const reason=(i:number)=>{
    const gap=r.paused?.find(p=>p.months[1]===data[i].month);
    return gap?holdText(gap.reason,ko):paused;
  };
  const amount=(point:Points[number])=>point.percent===null?'—':point.percent.toFixed(places)+'%';
  const monthLinks=visible.map((p,i)=>{
    const label=monthLabel(p.month,ko,false);
    if (!p.links) return `<span role="img" aria-label="${monthLabel(p.month,ko)} · ${amount(p)}${start+i?' · '+paused:''}">${label}</span>`;
    const title=name(start+i)+' · '+amount(p);
    return `<a href="${p.links[lang]}" aria-label="${title}" title="${title}"${end===p.month?' aria-current="date"':''}><span>${label}</span></a>`;
  }).join('');
  const step=(offset:number)=>{
    const i=index+offset, prev=offset<0;
    const point=data[i];
    const text=prev?t('← Prev','← 이전 달'):t('Next →','다음 달 →');
    if (!point?.links) return `<span aria-disabled="true">${text}</span>`;
    return `<a rel="${prev?'prev':'next'}" href="${point.links[lang]}" aria-label="${text} · ${name(i)}">${text}</a>`;
  };
  const rows=data.map((p,i)=>{
    if (!i) return '';
    if (!p.links || p.change_pp===undefined) return `<li><span>${name(i)}</span>${reason(i)}</li>`;
    return `<li><a href="${p.links[lang]}"${i===index?' aria-current="true"':''}>${name(i)}</a>
      <span>${amount(p)}</span><span>${escape(deltaLabel(p.change_pp,p.direction??'flat'))} pp</span></li>`;
  }).reverse().join('');
  const label=t('Monthly share','월별 비중');
  const years=Array.from(new Set(visible.map(p=>p.month.slice(0,4)))).join('–');
  return `<div class="aw-history">
    <div class="aw-legend"><b>${label} · ${years}</b><span>${t('Pick an end month','종료 월 선택')}</span></div>
    <div class="aw-chart">${plot(visible,end,top,places)}
      <nav class="aw-months" aria-label="${label}">${monthLinks}</nav></div>
    <div class="aw-steps">
      <nav aria-label="${t('Move by month','월별 이동')}">${step(-1)}${step(1)}</nav>
      <details><summary>${t('All periods','전체 비교')}</summary>
        <p class="hint">${t('Period, ending share and change in percentage points.','비교 기간, 마지막 달 비중, 증감 순입니다.')}</p>
        <ol>${rows}</ol></details>
    </div>
    ${holdMessage(gaps,ko)}
  </div>`;
}
