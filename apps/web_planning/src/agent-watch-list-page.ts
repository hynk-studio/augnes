import { shareChart } from './agent-watch-source-page';
import type { Watchlist, WatchCheck, WatchUpdates } from './agent-watch-watchlist';
import { eventLabel, labels } from './agent-watch-follow-page';
import { monthLabel } from './agent-watch-timeline';
import { escape } from './page';

type Row=Watchlist['rows'][number];
type Update=Row['updates'][number];
const keys=['api','code','chat'] as const;
const names={api:'API',code:'Claude Code',chat:'Claude.ai'};
const local=(ko:boolean)=>(en:string,kr:string)=>ko?kr:en;

// A saved list is a public path. Never restore numbers, HTML,
// verification status or an arbitrary destination from storage.
export const listScript=String.raw`{
  const store='augnes.agent-watch.watchlist.v1';
  const isSaved=path=>path && path.length<1025 && /^\/agent-watch\/watchlist\/m\/2026-(?:0[6-9]|10)\/[a-z+-]+(?:\/topics)?\/v\/[a-f0-9.]+(?:\.ko)?$/.test(path);
  const shortcut=document.getElementById('az-resume');
  if(shortcut){
    try{
      const path=localStorage.getItem(store);
      if(isSaved(path)){shortcut.setAttribute('href',path);shortcut.hidden=false}
    }catch{}
  }
  const picker=document.querySelector('#choose');
  if(picker){
    const ko=document.documentElement.lang==='ko';
    const get=s=>document.querySelector('.aw-list .al-'+s);
    const share=get('share'),save=get('save'),resume=get('resume'),clear=get('clear');
    const status=get('message'),manual=get('manual');
    const note=(en,kr)=>{status.textContent=ko?kr:en;manual.hidden=true};
    const current=share.getAttribute('href');
    function display(path){
      const valid=isSaved(path);
      resume.hidden=clear.hidden=!valid;
      if(valid)resume.setAttribute('href',path);
      else resume.removeAttribute('href');
      save.textContent=valid && current===path?(ko?'저장됨':'Saved'):
        valid?(ko?'저장 교체':'Replace'):(ko?'기기 저장':'Save here');
    }
    function unavailable(){note('Storage unavailable. Keep the link.','저장소를 쓸 수 없습니다. 링크를 보관하세요.')}
    save.hidden=false;
    try{display(localStorage.getItem(store))}catch{unavailable()}
    save.onclick=()=>{
      try{
        localStorage.setItem(store,current);display(current);
        note('Watchlist saved in this browser.','이 브라우저에 관심 목록을 저장했습니다.');
      }catch{unavailable()}
    };
    clear.onclick=()=>{
      try{
        localStorage.removeItem(store);display(null);save.focus();
        note('Removed from this browser.','이 브라우저에서 저장한 목록을 지웠습니다.');
      }catch{unavailable()}
    };
    share.textContent=ko?'링크 복사':'Copy link';
    share.onclick=async event=>{
      if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      event.preventDefault();
      try{
        await navigator.clipboard.writeText(share.href);
        note('Link copied with topics, month and API editions.','주제·기준 월·API 판본을 담은 링크를 복사했습니다.');
      }catch{
        note('Copy the selected link.','선택된 주소를 복사하세요.');
        manual.value=share.href;manual.hidden=false;manual.select();
      }
    };
    if(location.hash==='#choose'){
      picker.open=true;
      picker.querySelector('summary').focus({preventScroll:true});
    }
  }
}`;

function controls(d:Watchlist,ko:boolean) {
  const t=local(ko),lang=ko?'ko':'html';
  const month=(m:string)=>monthLabel(m,ko,false);
  const choices=d.choices.map(item=>{
    const title=escape(ko?item.ko:item.en);
    const mark=item.selected?'✓':'＋';
    if (!item.links) return `<span data-slug="${item.slug}" aria-disabled="true">✓ ${title}</span>`;
    return `<a data-slug="${item.slug}" href="${item.links[lang]}#choose"${item.selected?' aria-current="true"':''}>
      <span aria-hidden="true">${mark}</span><span class="sr-only">${item.selected?t('Remove','제거'):t('Add','추가')} </span>${title}</a>`;
  }).join('');
  const months=d.periods.map(p=>`<a data-since="${p.since}" href="${p.links[lang]}"${d.since===p.since?' aria-current="true"':''}>${month(p.since)}</a>`).join('');
  const basis=(key:Watchlist['basis'],label:string)=>
    `<a data-basis="${key}" class="action-link" href="${d.bases[key][lang]}"${d.basis===key?' aria-current="page"':''}>${label}</a>`;
  return `<h1>${t('Watchlist','관심 목록')}</h1>
    <div class="al-actions">
      <button class="al-save" type="button" hidden>${t('Save here','기기 저장')}</button>
      <a class="al-share" href="${d.share[lang]}">${t('Share link','공유 링크')}</a>
    </div>
    <div class="al-device">
      <span class="al-message" role="status"></span>
      <input class="al-manual" aria-label="${t('Share link','공유 주소')}" readonly hidden>
    </div>
    <div class="al-options">
      <details id="choose">
        <summary>${t('Edit topics','주제 선택')} <b>${d.selected.length}</b></summary>
        <div class="al-edit"><p>${t('Select one or more topics. Each choice updates the link.','한 개 이상 선택하세요. 선택할 때마다 목록 주소가 바뀝니다.')}</p>
          <nav aria-label="${t('Watch topics','관심 주제')}">${choices}</nav>
          <a href="${d.links[lang]}">${t('View list','목록 보기')} ↓</a>
        </div>
      </details>
      <details class="al-month">
        <summary>${t('Since '+month(d.since), '기준 '+month(d.since))}</summary>
        <nav aria-label="${t('Last checked in 2026','마지막 확인 월 · 2026년')}">${months}</nav>
      </details>
      <div class="aw-toolbar"><nav class="public-actions al-bases" aria-label="${t('Denominator','분모')}">
        ${basis('sample',t('Full sample','전체 표본'))}${basis('topics',t('Within 20 topics','공개 20개 중'))}
      </nav></div>
    </div>`;
}

function history(u:Update,ko:boolean) {
  const t=local(ko),lang=ko?'ko':'html',result=labels(ko);
  const tag=(token:string)=>u.first.includes(token)?t('New','신규'):
    u.returning.includes(token)?t('Returned','재등장'):t('Repeated','반복');
  const current=u.current.map(token=>eventLabel(token,ko)+' · '+tag(token)+
    (u.cautions.includes(token)?t(' (sampling change)',' (표집 주의)'):''));
  const previous=u.previous.map(token=>eventLabel(token,ko)+' · '+result[u.outcomes[token]]);
  const runs=u.sustained.map(k=>names[k]+' '+(u[k].direction==='up'?'↑':'↓')+' '+u[k].run+t(' steps','구간 연속'));
  const brief=u.brief.map(token=>names[token.split(':')[1] as typeof keys[number]]+t(' switched back',' 한 달 만에 재반전'));
  const line=(label:string,items:string[])=>items.length?`<div><dt>${label}</dt><dd>${items.join('<br>')}</dd></div>`:'';
  const entries=line(t('Picks','선별'),current)+line(t('Previous','지난달'),previous)+line(t('Run','지속'),runs)+line(t('Brief','재반전'),brief);
  return `<div class="al-update"><a data-month="${u.month}" class="al-source" href="${u.evidence[lang]}">${monthLabel(u.month,ko,false)} ${t('evidence','근거')} →</a>
    ${entries?`<dl>${entries}</dl>`:t('No findings','해당 변화 없음')}</div>`;
}

function topic(d:Watchlist,r:Row,ko:boolean) {
  const t=local(ko),lang=ko?'ko':'html',title=escape(ko?r.ko:r.en);
  const last=r.updates.at(-1);
  const status=[
    r.flags.new?t('New','신규'):'',
    r.flags.sustained?t('Run','지속'):'',
    r.flags.brief?t('Brief','재반전'):'',
    r.flags.held?t('On hold','일부 보류'):'',
  ].filter(Boolean).join(' · ');
  const data=keys.map(key=>{
    const v=r[key],dir=v.direction;
    const pct=(n:number)=>n.toFixed(d.basis==='topics'?3:2)+'%';
    const delta=dir===null?(last?t('Break','표집 변경'):'—'):
      (dir==='up'?'↑ ':dir==='down'?'↓ ':'– ')+
      (!v.change_pp && dir!=='flat'?'&lt;0.001':Math.abs(v.change_pp!).toFixed(3));
    const current=pct(v.percent.at(-1)!);
    const chart=d.months.length>2?shareChart({months:d.months,span:d.months.length-1,
      breaks:{api:r.api.breaks,code:r.code.breaks,chat:r.chat.breaks}},r,key):'';
    return `<div class="al-product" data-key="${key}"><span>${names[key]}</span>${chart}
      <div>${last?`<span>${pct(v.percent[0])} ${dir?'→':'⋯'}</span> `:''}${current}</div>
      <b class="al-delta" data-dir="${dir??'none'}">${delta}${dir?`<span class="sr-only"> ${t('pp','%p')}</span>`:''}</b></div>`;
  }).join('');
  const gaps=keys.flatMap(k=>r[k].breaks.map(m=>names[k]+' · '+monthLabel(m,ko,false)));
  return `<article id="${r.slug}" class="al-row" tabindex="-1"><div class="al-grid">
      <div class="al-title"><h2>${title}</h2>${status?`<span>${status}</span>`:''}</div>${data}</div>
      <details class="al-more"><summary>${t('Monthly evidence','월별 근거')}<span class="sr-only"> · ${title}</span></summary>
        <div class="al-proof">
          ${gaps.length?`<p>${t('No net change shown across a sampling break.','표집 변경을 걸친 구간의 증감은 생략합니다.')} ${gaps.join(', ')}</p>`:''}
          ${[...r.updates].reverse().map(u=>history(u,ko)).join('')}
          <a class="al-baseline" href="${r.baseline[lang]}">${monthLabel(d.since,ko,false)} ${t('baseline','기준 월 근거')} →</a>
          <a href="${d.follow[lang]}#${r.slug}">${t('Follow-ups','후속 관측')} →</a>
        </div>
      </details></article>`;
}

export function watchPage(d:Watchlist,ko:boolean) {
  const t=local(ko),lang=ko?'ko':'html';
  const same=d.since===d.end;
  const end=monthLabel(d.end,ko,false);
  const range=monthLabel(d.since,ko)+(same?'':' → '+end);
  const stats={new:t('New','신규'),sustained:t('Runs','지속'),brief:t('Brief','재반전'),held:t('On hold','보류'),corrected:t('Revised','정정')};
  const count=(key:keyof typeof stats)=>{
    const value=key==='corrected' && d.review.state==='untracked'?'—':d.summary[key];
    return `<div data-stat="${key}">${stats[key]} <b>${value}</b></div>`;
  };
  return `${controls(d,ko)}
    ${!same && d.rows.length===1?`<p class="al-baseline">${t(
      'Save to keep the comparison from '+monthLabel(d.since,false,false)+'. For future changes only, set '+end+' as baseline before saving.',
      '지금 저장하면 '+monthLabel(d.since,true,false)+'부터 비교합니다. 이후 변화만 보려면 '+end+'로 기준을 바꾼 뒤 저장하세요.')}</p>`:''}
    <div class="al-recap">
      <div class="al-window"><strong>${range}</strong>
      ${same?t('Latest month','최신 자료'):`<a class="al-advance" href="${d.advance[lang]}">${t('Set '+end+' as baseline',end+'로 기준 변경')} →</a>`}</div>
      <div class="al-counts">${(Object.keys(stats) as (keyof typeof stats)[]).map(count).join('')}</div>
    </div>
    <div class="al-review" data-state="${d.review.state}">
      <span>${d.review.state==='corrected'?t('API editions replaced. Review before citing.','API 판본 교체 · 인용 전 확인하세요.'):
        d.review.state==='current'?t('Saved API editions match','저장한 API 판본 일치'):t('Links include API editions','저장·공유 시 API 판본 포함')}</span>
      <a class="al-resume" hidden>${t('Open saved','저장본 열기')}</a>
      <button type="button" class="al-clear" hidden>${t('Forget','저장 삭제')}</button>
      <a class="al-check" href="${d.check[lang]}">${d.review.state==='current'?t('API matched','API 일치'):t('API editions','API 판본')} →</a>
    </div>
    <div class="al-board">
      <div class="al-caption">${same?t('Latest shares','최신 비중'):t('Share (%) · Δ (pp)','비중(%) · 증감(%p)')}<a class="al-updates" href="${d.updates[lang]}">${t('Updates','월별 소식')} →</a><a href="#methods">${t('Rules','기준')} ↓</a></div>
      ${d.rows.map(r=>topic(d,r,ko)).join('')}
    </div>
    <section id="methods" tabindex="-1"><h2>${t('Reading this list','관심 목록 읽기')}</h2>
      <p>${t('Counts cover all months after the baseline. A topic can appear in several counts. New means an event first seen since June. A run spans at least two steps. Brief means a reversal switched back in one month. On hold means a prior event crossed a sampling change.',
        '기준 월 이후 모든 달을 확인합니다. 신규·지속·재반전·보류는 해당 변화가 한 번이라도 있던 주제 수이며 중복될 수 있습니다. 6월부터 처음 나타난 변화는 신규, 두 구간 이상 같은 방향이면 지속, 반전 후 다음 달에 다시 방향이 바뀌면 재반전입니다. 표집 변경으로 앞선 변화를 판정할 수 없으면 보류합니다.')}</p>
      <p>${t('Revised counts replaced API pairs through the baseline. A dash means there is no saved edition to compare. The three global Anthropic samples use different units. Chart scales vary by product. A gap hides the net change for that product. These figures cannot measure market share or total traffic.',
        '정정은 기준 월까지 교체된 API 월별 판본 수입니다. 비교할 저장 판본이 없으면 —로 표시합니다. 전 세계 Anthropic 표본은 제품마다 단위가 다릅니다. 차트 눈금은 각기 다르며 표집 변경이 걸린 제품의 증감은 생략합니다. 시장 점유율이나 총사용량을 나타내지 않습니다.')}</p>
      <p>${t('The share link includes the topics, denominator, month and API editions. Anyone with the link can read the selection. Save here remembers one link in this browser only. Opening a link or changing the baseline keeps it intact. Save again to replace it.',
        '공유 링크에는 주제와 분모, 기준 월, API 판본이 포함됩니다. 주소를 가진 사람은 선택한 주제를 볼 수 있습니다. 이 브라우저에 링크 하나를 저장할 수 있습니다. 기준 월을 바꾸거나 주소를 열어도 기존 저장은 유지됩니다. 새 조건을 저장하려면 저장 교체를 선택하세요.')}</p>
      <p>${d.sources.api.credit} <a href="${d.sources.api.guide}">CC BY</a> · ${t(d.sources.api.changes,'Augnes가 월별 자료를 선별하고 번역해 비중과 증감을 계산했습니다.')}</p>
    </section>`;
}

export function checkPage(d:WatchCheck,ko:boolean) {
  const t=local(ko),lang=ko?'ko':'html';
  const corrected=d.review.state==='corrected';
  const pairs=[...d.review.pairs].reverse().map(pair=>{
    const month=monthLabel(pair.month,ko);
    const links=d.checks.map(c=>{
      const checked=c.pairs.find(p=>p.month===pair.month)!;
      return `<a class="al-pin" href="${checked.check[lang]}">${escape(ko?c.ko:c.en)} →</a>`;
    }).join('');
    return `<div class="al-pair" data-state="${pair.state}"><h2>${month} · ${pair.state==='corrected'?t('Revised','정정'):t('Matches','일치')}</h2>
      <nav aria-label="${month}">${links}</nav>
      <details><summary>${t('API edition IDs','API 판본 ID')}</summary>
        <p>${t('Saved','저장')} <code>${pair.checked}</code></p><p>${t('Current','현재')} <code>${pair.edition}</code></p></details></div>`;
  }).join('');
  return `<h1>${t('API edition check','API 판본 확인')}</h1>
    <p class="al-check-state" data-state="${d.review.state}">${corrected?t('An API comparison was replaced. Check the new edition before citing.','교체된 API 판본이 있습니다. 새 판본을 확인한 뒤 인용하세요.'):t('All API editions in this link match.','이 주소의 API 판본이 모두 일치합니다.')}</p>
    <p>${t('These are adjacent API comparisons by ending month. A replacement may leave an individual percentage unchanged. Claude Code and Claude.ai are outside this check.',
      '종료 월을 기준으로 인접 두 달의 API 판본을 비교합니다. 판본이 바뀌어도 개별 수치는 같을 수 있습니다. Claude Code와 Claude.ai는 이 점검에서 제외합니다.')}</p>${pairs}`;
}

type Step=WatchUpdates['timeline'][number]['items'][number];
function updateItem(r:Step,basis:WatchUpdates['basis'],ko:boolean) {
  const t=local(ko),lang=ko?'ko':'html';
  const title=escape(ko?r.ko:r.en);
  const deltas=keys.map(k=>{
    const {direction,change_pp}=r[k];
    const sign=direction==='up'?'+':'−';
    const value=direction===null?t('Break','표집 변경'):direction==='flat'?'0':
      sign+(change_pp===0?'&lt;0.001':Math.abs(change_pp!).toFixed(basis==='topics'?3:2));
    return `<div class="au-move" data-key="${k}"><span>${names[k]}</span>
      <b data-dir="${direction??'none'}">${value}</b></div>`;
  }).join('');
  const fresh=r.first.map(key=>eventLabel(key,ko)+(r.cautions.includes(key)?t(' (sampling change)',' (표집 주의)'):''));
  const tag=(label:string,values:string[])=>values.length?`<span>${label} · ${values.join(', ')}</span>`:'';
  const changes=tag(t('New','신규'),fresh)+tag(t('Switched back','재반전'),r.brief.map(e=>names[e.split(':')[1] as typeof keys[number]]))+
    tag(t('Run','지속'),r.sustained.map(k=>names[k]+(r[k].direction==='up'?' ↑':' ↓')));
  return `<article class="au-item" data-slug="${r.slug}">
    <div><h3><a class="au-evidence" href="${r.evidence[lang]}">${title}<span class="sr-only"> · ${t('Monthly evidence','월별 근거')}</span> ↗</a></h3>
      ${changes?`<div class="au-signals">${changes}</div>`:''}</div>${deltas}</article>`;
}

export function updatesPage(d:WatchUpdates,ko:boolean) {
  const lang=ko?'ko':'html',t=local(ko);
  const month=(s:string)=>monthLabel(s,ko,false);
  const start=monthLabel(d.since,ko),end=month(d.end);
  const basis=d.basis==='sample'?t('Full sample','전체 표본'):t('Within 20 topics','공개 20개 중');
  const replaced=d.corrections?.map(pair=>month(pair.month)).join(', ');
  const state=d.corrections===null?t('No saved API editions to compare','비교할 저장 API 판본 없음'):
    replaced?t('Replaced API pairs ending in '+replaced+'. Check before citing.',replaced+' 종료 구간의 API 판본 교체 · 인용 전 확인하세요.'):
    t('Saved API editions match','저장한 API 판본 일치');
  const review=d.check?`<a class="al-check" href="${d.check[lang]}">${t('Check editions','판본 확인')} →</a>`:
    `<a href="${d.share[lang]}">${t('Open pinned list','현재 판본으로 열기')} →</a>`;
  const jump=d.timeline.length>1?`<nav class="au-jump" aria-label="${t('Jump to month','월 이동')}">
    ${d.timeline.map(x=>`<a href="#m-${x.month}">${month(x.month)}</a>`).join('')}</nav>`:'';
  const entries=d.timeline.map(({month:to,from,counts:c,items})=>{
    const other=c.previous-c.continued-c.held;
    const prev=c.previous?t(`Of ${c.previous} prior picks, ${c.continued} continued, ${other} changed and ${c.held} are on hold.`,
      `전월 선별 ${c.previous}건 중 유지 ${c.continued} · 변화 ${other} · 보류 ${c.held}`):t('No prior picks.','전월 선별 없음');
    return `<section class="au-month" id="m-${to}" tabindex="-1" data-month="${to}">
      <div class="au-heading"><h2>${month(from)} → ${month(to)}</h2>
        <strong>${t('New in '+c.first+' of '+items.length+' topics',items.length+'개 주제 중 '+c.first+'개에 신규 변화')}</strong></div>
      <div class="au-note">${prev}</div>
      ${items.map(r=>updateItem(r,d.basis,ko)).join('')}</section>`;
  }).join('');
  const empty=`<div class="au-empty"><h2>${t('No later month yet','아직 다음 달 자료가 없습니다')}</h2>
    <p>${t('The latest reviewed month is '+start+'.',start+'까지 검수됐습니다.')}</p>
    <a href="${d.board[lang]}">${t('View latest shares','최신 비중 보기')} →</a></div>`;
  return `<h1>${t('Monthly updates','월별 소식')}</h1>
    <div class="au-context">${t('Since '+start,start+' 이후')} · ${basis} · ${t('Change (pp)','전월 대비 증감(%p)')}</div>
    <div class="au-review" data-state="${d.review.state}"><span>${state}</span>${review}</div>
    ${jump}${entries||empty}
    ${d.advance?`<div class="au-next"><a class="au-advance" href="${d.advance[lang]}">${t('Set '+end+' as baseline',end+'로 기준 변경')} →</a>
      <span>${t('Your saved list stays as it is.','기기에 저장한 목록은 유지됩니다.')}</span></div>`:''}
    ${entries?`<p>${t('New marks a first appearance since June. A run spans at least two steps. A sampling change can put a prior pick on hold or interrupt the monthly comparison. Open a topic for its evidence.',
    '6월 이후 처음 나타난 변화를 신규로, 두 구간 이상 같은 방향이면 지속으로 표시합니다. 표집 변경 시 관련 증감이나 앞선 선별 결과의 판정을 보류합니다. 주제를 열면 월별 근거를 볼 수 있습니다.')}</p>`:''}
    <p>${d.sources.api.credit} <a href="${d.sources.api.guide}">CC BY</a> · ${t(d.sources.api.changes,'Augnes가 원자료를 선별하고 번역해 비중과 증감을 계산했습니다.')}</p>`;
}
