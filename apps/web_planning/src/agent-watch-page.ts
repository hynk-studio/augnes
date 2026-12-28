import { createHash } from 'node:crypto';
import { comparison, formatted, type Notice, type Reading } from './agent-watch';
import { interval, monthLabel, timeline } from './agent-watch-timeline';
import type { Environment } from './access';
import { escape } from './page';
import { publicFooter, publicHeader, publicMeta } from './public-shell';

// Plain links, visible source rows and selectable text work without script.
// On browser history restore, re-read the same URL before showing its figures.
const script=`const main=document.querySelector('main');
addEventListener('pagehide',()=>{main.hidden=true});
addEventListener('pageshow',event=>{if(event.persisted) location.reload()});
const copy=document.getElementById('copy-citation');
if(copy){
  copy.hidden=false;
  copy.addEventListener('click',async()=>{
    const text=document.getElementById('citation');
    const status=document.getElementById('copy-status');
    try {
      await navigator.clipboard.writeText(text.value);
      status.textContent=copy.dataset.done;
    } catch {
      text.focus();
      text.select();
      status.textContent=copy.dataset.manual;
    }
  });
}`;
export const watchPolicy=" 'sha256-"+createHash('sha256').update(script).digest('base64')+"'";

function statusPage(n:Notice,ko:boolean) {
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
  return `<p class="record-context">${ko?'API 고객 지원':'API customer support'}${n.months?' · '+interval(n.months,ko):''} ·
      ${n.basis==='topics'?(ko?'공개 20개 주제 안에서':'Within 20 published topics'):(ko?'전체 표본':'Full sample')}</p>
    <h1>${labels[n.state][i]}</h1><p>${help[n.state][i]}</p>
    ${n.checked_edition?`<p class="hint">${ko?'확인한 판본':'Edition checked'} · <code>${n.checked_edition}</code></p>`:''}
    ${n.current?`<a class="action-link" href="${ko?n.current.ko:n.current.html}">${ko?'현재 관측 열기':'Open current observation'} →</a>`:''}
    ${n.state==='hold'?`<a class="action-link" href="">${ko?'다시 확인':'Check again'}</a>`:''}`;
}

function article(r:Reading,ko:boolean) {
  const t=(en:string,kr:string)=>ko?kr:en;
  const sample=t('Full sample','전체 표본'), pool=t('Within 20 published topics','공개 20개 주제 안에서');
  const selected=r.basis==='topics'?pool:sample;
  const lang=ko?'ko':'html';
  const {first,last,delta}=formatted(r.values,r.basis);
  const [start,end]=r.months.map(m=>monthLabel(m,ko));
  const [a,b]=r.sample.published_total_bp.map(bp=>(bp/100).toFixed(2)+'%');
  const row=(basis:Reading['basis'],label:string)=>{
    const f=formatted(comparison(r.sample.support_bp,r.sample.published_total_bp,basis),basis);
    return `<tr${basis===r.basis?' aria-current="true"':''}><th scope="row">${label}</th>
      <td data-label="${start}">${f.first}</td><td data-label="${end}">${f.last}</td>
      <td data-label="${t('Change','증감')}">${f.delta} pp</td></tr>`;
  };
  const button=(basis:Reading['basis'],label:string)=>
    `<a class="action-link" href="${r.bases[basis][lang]}"${basis===r.basis?' aria-current="page"':''}>${label}</a>`;
  const fixed=r.citation.html+(ko?'.ko':'');
  const recheck=r.citation.check_html+(ko?'.ko':'');
  const sampleDelta=comparison(r.sample.support_bp,r.sample.published_total_bp,'sample').change_pp;
  const topicDelta=comparison(r.sample.support_bp,r.sample.published_total_bp,'topics').change_pp;
  const split=sampleDelta*topicDelta<0;
  const note=sampleDelta<0 ? t('The share fell in the full sample but rose within the 20 published topics.',
    '전체 표본에서의 비중은 줄었지만 공개 20개 주제 안에서는 늘었습니다.') :
    t('The share rose in the full sample but fell within the 20 published topics.',
      '전체 표본에서의 비중은 늘었지만 공개 20개 주제 안에서는 줄었습니다.');
  const text=ko?
    'Augnes Agent Watch · 고객 지원 · '+interval(r.months,true)+' · 전 세계 직접 API 표본(Claude Code 제외) · '+
    selected+' · '+first+' → '+last+' ('+delta+'%p). '+r.source.credit+' '+r.source.homepage+' · CC BY · Augnes 계산 및 번역. '+
    r.citation.origin+fixed+' · 정정 확인 '+r.citation.origin+recheck:r.citation.text;
  return `<h1>${t('Customer support in API requests','API 요청 중 고객 지원 비중')}</h1>
    <p class="aw-intro">${t('Anthropic Economic Index · Global first-party API sample, excluding Claude Code.',
      'Anthropic Economic Index · 전 세계 직접 API 표본에서 Claude Code 제외')}</p>
    <div class="aw-toolbar">
      <nav class="public-actions" aria-label="${t('Choose a denominator','분모 선택')}">${button('sample',sample)}${button('topics',t('Within 20 topics','공개 20개 주제 중'))}</nav>
      <a href="#cite">${t('Cite','인용')} ↓</a>
    </div>
    <div class="aw-card">
      <section class="aw-figures" aria-label="${selected}">
        <div>${start}<strong>${first}</strong></div>
        <div>${end}<strong>${last}</strong></div>
        <div>${t('Change','증감')}<strong>${delta} pp</strong></div>
      </section>
      ${timeline(r,ko)}
    </div>
    ${split?`<p class="aw-split">${note}</p>`:''}
    <p>${t('The 20 published topics accounted for '+a+' of the sample in '+start+' and '+b+' in '+end+
      '. The second measure divides the customer support share by this total each month.',
      '공개 주제 합계는 '+start+'에 '+a+', '+end+'에 '+b+'였습니다. 두 번째 기준은 고객 지원 비중을 그달의 공개 주제 합계로 나눕니다.')}</p>
    <div class="aw-table" role="region" aria-label="${t('Compare denominators','두 기준 비교')}" tabindex="0">
      <table><thead><tr><th scope="col">${t('Denominator','분모')}</th><th scope="col">${r.months[0]}</th><th scope="col">${r.months[1]}</th><th scope="col">${t('Change','증감')}</th></tr></thead>
      <tbody>${row('sample',sample)}${row('topics',pool)}</tbody></table>
    </div>
    <p class="hint">${t('Change is in percentage points (pp), calculated before rounding. '+r.sample.sampling+' '+r.limits,
      '증감은 반올림 전에 계산한 퍼센트포인트(pp)입니다. 매시간 일정 수를 추출해 한산한 시간대의 비중이 커집니다. 실제 요청 건수나 요청자, 작업 시간, 문제 해결 여부는 알 수 없습니다.')}</p>
    <section aria-labelledby="cite"><h2 id="cite">${t('Cite this comparison','이 비교 인용하기')}</h2>
      <p>${t('This citation keeps the selected denominator and edition. Check for corrections before reuse.',
        '선택한 분모와 판본이 인용에 포함됩니다. 다시 사용하기 전에 정정 여부를 확인하세요.')}</p>
      <div class="public-actions">
        <button type="button" id="copy-citation" hidden data-done="${t('Copied','복사했습니다')}" data-manual="${t('Text selected. Copy it manually.','선택된 인용문을 직접 복사하세요.')}">${t('Copy citation','인용문 복사')}</button>
        <span role="status" id="copy-status"></span>
        <a class="action-link" href="${recheck}">${t('Check for corrections','정정 여부 확인')} →</a>
        <a href="${fixed}">${t('Fixed edition','고정 판본')}</a><a type="application/json" href="${r.citation.json}">${t('Fixed JSON','고정 JSON')}</a>
      </div>
      <textarea id="citation" readonly rows="10" aria-labelledby="cite" dir="ltr">${escape(text)}</textarea></section>
    <section aria-labelledby="source"><h2 id="source">${t('Source and method','원자료와 방법')}</h2>
      <p><a lang="en" rel="noreferrer" href="${r.source.homepage}">${r.source.credit}</a>
        ${t(r.source.changes,'Augnes가 전 세계 표본을 선별하고 항목을 번역해 비중과 증감을 계산했습니다.')}</p>
      <p><a rel="noreferrer" href="${r.source.url}">1p_api.csv</a> · <a rel="noreferrer" href="${r.source.guide}">${t('Data guide','자료 설명')} · CC BY</a></p>
      <details><summary>${t('Find the source rows and verify the file','원자료 행과 지문 확인')}</summary>
        <p lang="en">${interval(r.months,false)} · ${r.topic}</p>
        <code>date_start ∈ {${r.months[0]}-01, ${r.months[1]}-01} · ${Object.entries(r.source.selector).map(([k,v])=>k+'='+v).join(' · ')}</code>
        <p>SHA-256 · <code>${r.source.sha256}</code></p></details></section>`;
}

export function agentWatchPage(env:Environment,body:Reading|Notice,page:string,ko:boolean) {
  const label=ko?'고객 지원 관측':'Customer support observation';
  return `<!doctype html><html lang="${ko?'ko':'en'}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">${publicMeta}
    <title>${body.months?interval(body.months,ko)+' · ':''}${label} · Agent Watch · Augnes</title>
    <link rel="alternate" type="application/json" href="${page}.json">
    <link rel="stylesheet" href="/auth/style.css"></head>
    <body class="public-page">${publicHeader({env,recipient:true,active:'explore-section'})}
    <main id="main" tabindex="-1" class="aw-reading" translate="no">
      <nav class="public-actions" aria-label="Agent Watch"><a href="/explore">← Explore</a><strong>Agent Watch</strong>
        <a href="${page}${ko?'':'.ko'}" lang="${ko?'en':'ko'}">${ko?'English':'한국어'}</a>
        <a href="${page}.json" type="application/json">JSON</a></nav>
      ${'state' in body?statusPage(body,ko):article(body,ko)}
      <p class="hint">${ko?'정정 확인은 Augnes에서 검수한 판본만 비교합니다. 공급자의 전체 변경 이력은 알 수 없습니다.':
        'Checks cover editions reviewed by Augnes. Provider revision history is unknown.'}</p>
    </main>${publicFooter()}<script>${script}</script></body></html>`;
}
