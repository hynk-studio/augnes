import { businessPage } from './agent-watch-business-page';
import type { BusinessReading } from './agent-watch-btos';
import { frontPage, modelPage, findScript } from './agent-watch-start-page';
import { citationBox } from './agent-watch-share';
import type { Directory } from './agent-watch';
import type { ModelAccess } from './agent-watch-models';
import { watchPage, checkPage, updatesPage, listScript } from './agent-watch-list-page';
import type { Watchlist, WatchCheck, WatchUpdates } from './agent-watch-watchlist';
import { followPage } from './agent-watch-follow-page';
import type { Followups } from './agent-watch-followups';
import { highlightPage } from './agent-watch-highlight-page';
import type { Highlights } from './agent-watch-highlights';
import { sourcePage } from './agent-watch-source-page';
import type { SourceView } from './agent-watch-sources';
import type { Trends } from './agent-watch-trends';
import { trendPage } from './agent-watch-trend-page';
import { createHash } from 'node:crypto';
import { hasOverview, comparison, deltaLabel, direction, formatted, type Notice, type Reading, type Overview } from './agent-watch';
import { comparisonPage, nextViews } from './agent-watch-compare';
import { support, type Subject } from './agent-watch-topics';
import { interval, monthLabel, timeline } from './agent-watch-timeline';
import type { Environment } from './access';
import { escape } from './page';
import { publicFooter, publicHeader, publicMeta } from './public-shell';

// Plain links, visible source rows and selectable text work without script.
// On browser history restore, re-read the same URL before showing its figures.
const script=`const main=document.querySelector('main');
addEventListener('pagehide',()=>{main.hidden=true});
addEventListener('pageshow',event=>{if(event.persisted) location.reload()});
const events=document.querySelector('details#events');
if(events){
  if(history.state?.watchEvents===true) events.open=true;
  events.addEventListener('toggle',()=>{
    history.replaceState({...history.state,watchEvents:events.open},'');
  });
}
const evidence=Array.from(document.querySelectorAll('article.ah-row details.ah-more,article.af-row details.af-more,article.al-row details.al-more'));
for(const item of evidence){
  const saved=history.state?.watchTopics;
  const row=item.closest('article');
  if(Array.isArray(saved)?saved.includes(row.id):row.matches('.af-row,.al-row') && location.hash==='#'+row.id) item.open=true;
  item.addEventListener('toggle',()=>{
    const watchTopics=evidence.filter(e=>e.open).map(e=>e.closest('article').id);
    history.replaceState({...history.state,watchTopics},'');
  });
}
${listScript}
${findScript}
const fixedUrl=document.getElementById('fixed-url');
for(const [buttonId,fieldId] of [['copy-link','fixed-url'],['copy-citation','citation']]){
  const copy=document.getElementById(buttonId);
  if(!copy) continue;
  copy.hidden=false;
  copy.addEventListener('click',async()=>{
    const text=document.getElementById(fieldId);
    const status=document.getElementById('copy-status');
    fixedUrl.hidden=true;
    status.textContent='';
    try {
      await navigator.clipboard.writeText(text.value);
      status.textContent=copy.dataset.done;
    } catch {
      text.hidden=false;
      text.focus();
      text.select();
      status.textContent=copy.dataset.manual;
    }
  });
}`;
export const watchPolicy=" 'sha256-"+createHash('sha256').update(script).digest('base64')+"'";

function statusPage(n:Notice,ko:boolean,label:string,showBasis:boolean) {
  const labels={
    current:['This citation is current','현재 유효한 인용입니다'],
    corrected:['A corrected edition is available','정정판이 있습니다'],
    unknown:['Unrecognized edition','확인할 수 없는 판본입니다'],
    hold:['Review in progress','검수 중입니다'],
    withdrawn:['This comparison was withdrawn','철회된 비교입니다'],
    off:['Unavailable','이용할 수 없습니다'],
  };
  const help={
    current:['The saved edition matches the one Augnes serves now.','저장한 판본과 현재 Augnes에서 제공하는 판본이 일치합니다.'],
    corrected:['Stop using the saved figures. Read the current edition and cite it separately.','이전 수치의 사용을 중단하고 현재 판본을 별도로 확인해 다시 인용하세요.'],
    unknown:['This address cannot confirm a correction. Check the original link.','이 주소로는 정정 여부를 알 수 없습니다. 저장한 링크를 확인하세요.'],
    hold:['Figures are paused. Recheck this address before citing.','수치 제공을 보류했습니다. 인용하기 전에 이 주소를 다시 확인하세요.'],
    withdrawn:['Do not reuse any earlier figures for this comparison.','이 비교의 이전 수치를 재사용하지 마세요.'],
    off:['',''],
  };
  const i=ko?1:0;
  return `<p class="record-context">${label}${n.months?' · '+interval(n.months,ko):''}
      ${showBasis?' · '+(n.basis==='topics'?(ko?'공개 20개 주제 안에서':'Within 20 published topics'):(ko?'전체 표본':'Full sample')):''}</p>
    <h1>${labels[n.state][i]}</h1><p>${help[n.state][i]}</p>
    ${n.checked_edition?`<p class="hint">${ko?'확인한 판본':'Edition checked'} · <code>${n.checked_edition}</code></p>`:''}
    ${n.current?`<a class="action-link" href="${ko?n.current.ko:n.current.html}">${ko?'현재 관측 열기':'Open current observation'} →</a>`:''}
    ${n.state==='hold'?`<a class="action-link" href="">${ko?'다시 확인':'Check again'}</a>`:''}`;
}

function article(r:Reading,ko:boolean,subject:Subject) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const active=r.timeline?.find(p=>p.month===r.months[1]);
  const sample=t('Full sample','전체 표본'), pool=t('Within 20 published topics','공개 20개 주제 안에서');
  const selected=r.basis==='topics'?pool:sample;
  const lang=ko?'ko':'html';
  const {first,last}=formatted(r.values,r.basis);
  const [start,end]=r.months.map(m=>monthLabel(m,ko));
  const [a,b]=r.sample.published_total_bp.map(bp=>(bp/100).toFixed(2)+'%');
  const amount='topic_bp' in r.sample?r.sample.topic_bp:r.sample.support_bp;
  const trend=(basis:Reading['basis'])=>direction(amount,r.sample.published_total_bp,basis);
  const delta=deltaLabel(r.values.change_pp,trend(r.basis));
  const row=(basis:Reading['basis'],label:string)=>{
    const value=comparison(amount,r.sample.published_total_bp,basis);
    const f=formatted(value,basis);
    return `<tr${basis===r.basis?' aria-current="true"':''}><th scope="row">${label}</th>
      <td data-label="${start}">${f.first}</td><td data-label="${end}">${f.last}</td>
      <td data-label="${t('Change','증감')}">${escape(deltaLabel(value.change_pp,trend(basis)))} pp</td></tr>`;
  };
  const button=(basis:Reading['basis'],label:string)=>
    `<a class="action-link" href="${r.bases[basis][lang]}"${basis===r.basis?' aria-current="page"':''}>${label}</a>`;
  const fixed=r.citation.html+(ko?'.ko':'');
  const recheck=r.citation.check_html+(ko?'.ko':'');
  const watch=active?.related?.watchlist?.[lang];
  const sampleTrend=trend('sample'), topicTrend=trend('topics');
  const split=sampleTrend!=='flat' && topicTrend!=='flat' && sampleTrend!==topicTrend;
  const note=sampleTrend==='down' ? t('The share fell in the full sample but rose within the 20 published topics.',
    '전체 표본에서의 비중은 줄었지만 공개 20개 주제 안에서는 늘었습니다.') :
    t('The share rose in the full sample but fell within the 20 published topics.',
      '전체 표본에서의 비중은 늘었지만 공개 20개 주제 안에서는 줄었습니다.');
  const text=ko?
    'Augnes Agent Watch · '+subject.ko+' · '+interval(r.months,true)+' · 전 세계 직접 API 표본(Claude Code 제외) · '+
    selected+' · '+first+' → '+last+' ('+delta+'%p). '+r.source.credit+' '+r.source.homepage+' · CC BY · Augnes 계산 및 번역. '+
    r.citation.origin+fixed+' · 정정 확인 '+r.citation.origin+recheck:r.citation.text;
  return `<h1>${escape(t(subject===support?'Customer support in API requests':subject.en,'API 요청 중 '+subject.ko+' 비중'))}</h1>
    <p class="aw-intro">${t('Anthropic Economic Index · Global first-party API sample, excluding Claude Code.',
      'Anthropic Economic Index · 전 세계 직접 API 표본에서 Claude Code 제외')}</p>
    ${nextViews(active?.related,ko)}
    <div class="aw-toolbar">
      <nav class="public-actions" aria-label="${t('Choose a denominator','분모 선택')}">${button('sample',sample)}${button('topics',t('Within 20 topics','공개 20개 주제 중'))}</nav>
      <a href="#cite">${t('Cite/share','인용·공유 ↓')}</a>
    </div>
    <div class="aw-card">
      <section class="aw-figures" aria-label="${selected}">
        <div>${start}<strong>${first}</strong></div>
        <div>${end}<strong>${last}</strong></div>
        <div>${t('Change','증감')}<strong>${escape(delta)} pp</strong></div>
      </section>
      ${timeline(r,ko)}
    </div>
    ${split?`<p class="aw-split">${note}</p>`:''}
    <p>${t('The 20 published topics accounted for '+a+' of the sample in '+start+' and '+b+' in '+end+
      '. The second measure divides the topic share by this total each month.',
      '공개 주제 합계는 '+start+'에 '+a+', '+end+'에 '+b+'였습니다. 두 번째 기준은 해당 주제의 비중을 그달의 공개 주제 합계로 나눕니다.')}</p>
    <div class="aw-table" role="region" aria-label="${t('Compare denominators','두 기준 비교')}" tabindex="0">
      <table><thead><tr><th scope="col">${t('Denominator','분모')}</th><th scope="col">${r.months[0]}</th><th scope="col">${r.months[1]}</th><th scope="col">${t('Change','증감')}</th></tr></thead>
      <tbody>${row('sample',sample)}${row('topics',pool)}</tbody></table>
    </div>
    <p class="hint">${t('Change is in percentage points (pp), calculated before rounding. '+r.sample.sampling+' '+r.limits,
      '증감은 반올림 전에 계산한 퍼센트포인트(pp)입니다. 매시간 일정 수를 추출해 한산한 시간대의 비중이 커집니다. 실제 요청 건수나 요청자, 작업 시간, 문제 해결 여부는 알 수 없습니다.')}</p>
    ${citationBox(ko,r.citation.origin+fixed,fixed,recheck,r.citation.json,text,watch)}
    <section aria-labelledby="source"><h2 id="source">${t('Source and method','원자료와 방법')}</h2>
      <p><a lang="en" rel="noreferrer" href="${r.source.homepage}">${r.source.credit}</a>
        ${t(r.source.changes,'Augnes가 전 세계 표본을 선별하고 항목을 번역해 비중과 증감을 계산했습니다.')}</p>
      <p><a rel="noreferrer" href="${r.source.url}">1p_api.csv</a> · <a rel="noreferrer" href="${active?.use?.guide??r.source.guide}">${t('Edition guide','해당 판본 설명')} · CC BY</a></p>
      <p class="hint">${t('Keep the source, release, license notice and changes with the figures. The guide does not specify a CC BY version. The API check only verifies the edition.',
        '수치를 옮길 때 출처·판본·이용 조건·가공 내역을 함께 표시하세요. 자료 설명에는 CC BY 버전이 명시돼 있지 않습니다. 정정 확인은 판본만 점검합니다.')}</p>
      <details><summary>${t('Find the source rows and verify the file','원자료 행과 지문 확인')}</summary>
        <p lang="en">${interval(r.months,false)} · ${escape(r.topic)}</p>
        <code>date_start ∈ {${r.months[0]}-01, ${r.months[1]}-01} · ${Object.entries(r.source.selector).map(([k,v])=>k+'='+v).join(' · ')}</code>
        <p>SHA-256 · <code>${r.source.sha256}</code></p></details></section>`;
}

export function agentWatchPage(env:Environment,body:Directory|BusinessReading|ModelAccess|Reading|Notice|Overview|Trends|SourceView|Highlights|Followups|Watchlist|WatchCheck|WatchUpdates,page:string,ko:boolean,
  subject?:Subject,back?:{html:string;ko:string}) {
  const history='span' in body && 'monthly' in body?body:undefined;
  const list='review' in body?body:undefined;
  const follow='sources' in body && 'filter' in body && 'summary' in body?body:undefined;
  const feature='sources' in body && 'examples' in body?body:undefined;
  const multi='sources' in body && 'span' in body?body:undefined;
  const lang=ko?'ko':'html';
  const start=page==='/agent-watch', models=page.startsWith('/agent-watch/models');
  const business=page.startsWith('/agent-watch/business-ai');
  const label=business?(ko?'미국 기업의 AI 활용':'U.S. business AI use'):start?(ko?'관측 목록':'Observations'):models?(ko?'모델 가중치 공개':'Model weights'):
    page.startsWith('/agent-watch/watchlist/updates/')?(ko?'월별 소식':'Monthly updates'):
    list || page.startsWith('/agent-watch/watchlist')?(ko?'관심 목록':'Watchlist'):
    follow || page.startsWith('/agent-watch/followups')?(ko?'후속 관측':'Follow-ups'):
    feature || page.startsWith('/agent-watch/highlights')?(ko?'주목할 변화':'Monthly highlights'):subject?escape((ko?subject.ko:subject.en)+(multi?(ko?' 제품별 비교':' by product'):(ko?' 관측':' observation'))):
    multi?(ko?'제품별 비교':'Product comparison'):history?(ko?'추세와 순위':'Trends and ranks'):(ko?'주제 비교':'Topic comparison');
  const showDirectory=!start && hasOverview(env);
  const home=(models || business) && showDirectory?`<a href="/agent-watch${ko?'.ko':''}">← ${ko?'동향':'Overview'}</a>`:list?('board' in list?
    `<a href="${list.board[lang]}">← ${ko?'관심 목록':'Watchlist'}</a>`:
    `<a href="${list.follow[lang]}">← ${ko?'후속 관측':'Follow-ups'}</a>`):follow?`<a href="${follow.current[lang]}">← ${ko?'주목할 변화':'Highlights'}</a>`:
    feature?`<a href="${feature.comparison[lang]}">← ${ko?'제품 비교':'Products'}</a>`:multi?(subject?
    `<a href="${multi.board[lang]}#${subject.slug}">← ${ko?'비교 목록':'Products'}</a>`:
    `<a href="${multi.trends[lang]}">← ${ko?'API 추세':'API trends'}</a>`):
    history && subject?
    `<a href="${history.board[lang]}#${subject.slug}">← ${ko?'추세 목록':'All trends'}</a>`:
    history?`<a href="${history.monthly[lang]}">← ${ko?'월별 비교':'Monthly'}</a>`:
    back && subject?`<a href="${back[lang]}#${subject.slug}">← ${ko?'주제 비교':'All topics'}</a>`:
    '<a href="/explore">← Explore</a>';
  const dates='months' in body && !start?body.months:undefined;
  const recheck='state' in body && body.state==='hold' && /^\/agent-watch\/watchlist\/(updates\/)?m\//.test(page) && page.includes('/v/')?
    `<a class="al-check" href="${page.replace(/watchlist\/(updates\/)?m\//, 'watchlist/check/m/')}${ko?'.ko':''}">${ko?'API 판본 확인':'Check API editions'} →</a>`:'';
  const reading='observations' in body?frontPage(body,ko):
    'workbook' in body?businessPage(body,ko,env):
    'quarters' in body?modelPage(body,ko,env):
    'state' in body?statusPage(body,ko,label,!start && !models && !business)+recheck:
    'review' in body?('checks' in body?checkPage(body,ko):'timeline' in body?updatesPage(body,ko):watchPage(body,ko)):
    'sources' in body?('span' in body?sourcePage(body,ko):'examples' in body?highlightPage(body,ko):followPage(body,ko)):
    'span' in body?trendPage(body,ko):'rows' in body?comparisonPage(body,ko):article(body,ko,subject??support);
  return `<!doctype html><html lang="${ko?'ko':'en'}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">${publicMeta}
    <title>${dates?interval([dates[0],dates.at(-1)!],ko)+' · ':''}${label} · Agent Watch · Augnes</title>
    <link rel="alternate" type="application/json" href="${page}.json">
    <link rel="stylesheet" href="/auth/style.css">
    <link rel="stylesheet" href="/agent-watch/style.css"></head>
    <body class="public-page">${publicHeader({env,recipient:true,active:'explore-section'})}
    <main id="main" tabindex="-1" class="aw-reading${start || models || business?' aw-start':list?' aw-compare aw-trends aw-sources aw-list':follow?' aw-compare aw-trends aw-sources aw-follow':feature?' aw-compare aw-trends aw-sources aw-highlights':multi?' aw-compare aw-trends aw-sources':history?' aw-compare aw-trends':'rows' in body?' aw-compare':''}" translate="no">
      <nav class="public-actions" aria-label="Agent Watch">${home}<strong>${showDirectory && !models && !business?
        `<a href="/agent-watch${ko?'.ko':''}">Agent Watch</a>`:'Agent Watch'}</strong>
        <a href="${page}${ko?'':'.ko'}" lang="${ko?'en':'ko'}">${ko?'English':'한국어'}</a>
        <a href="${page}.json" type="application/json">JSON</a></nav>
      ${business && 'state' in body && 'access' in body && body.access==='private_preview'?
        `<p class="awd-meta">${ko?'비공개 검토 · 내부 인용 전용':'Private preview · internal citation only'}</p>`:''}${reading}
      <p class="hint">${ko?'정정 확인은 Augnes에서 검수한 판본만 비교합니다. 공급자의 전체 변경 이력은 알 수 없습니다.':
        'Checks cover editions reviewed by Augnes. Provider revision history is unknown.'}</p>
    </main>${publicFooter()}<script>${script}</script></body></html>`;
}
