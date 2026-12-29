import type { Environment } from './access';
import { publicOrigin } from './recipient-origins';
import { deltaLabel, type FrontPage } from './agent-watch';
import type { ModelAccess } from './agent-watch-models';
import { interval } from './agent-watch-timeline';
import { citationBox } from './agent-watch-share';
import { escape } from './page';

const local=(ko:boolean)=>(en:string,kr:string)=>ko?kr:en;
const percent=(bp:number)=>(bp/100).toFixed(2)+'%';

function modelFigure(d:ModelAccess,ko:boolean) {
  return d.quarters.map((q,i)=>`<div class="az-quarter"><b>${ko?(i+2)+'분기':'Q'+(i+2)}</b>
    <svg width="100%" height="14" aria-hidden="true"><rect width="100%" height="14" fill="var(--soft)"/>
      <rect width="${percent(q.share_bp)}" height="14" fill="var(--link)"/></svg>
    <span>${q.downloadable}/${q.total}</span><strong>${percent(q.share_bp)}</strong></div>`).join('');
}

export function modelPage(d:ModelAccess,ko:boolean,env:Environment) {
  const t=local(ko), lang=ko?'ko':'html', [a,b]=d.quarters;
  const link=d.citation[lang], check=d.citation.check[lang], origin=publicOrigin(env);
  const heading=t('Which models have downloadable weights?','가중치를 받을 수 있는 모델은 얼마나 될까?');
  const labels:Record<keyof typeof a.counts,string>={
    unrestricted:t('Open weights · unrestricted','가중치 공개 · 제한 없음'),
    restricted:t('Open weights · restricted use','가중치 공개 · 사용 제한'),
    noncommercial:t('Open weights · non-commercial','가중치 공개 · 비상업용'),
    api:t('API access','API 제공'),hosted:t('Hosted access only','호스팅으로만 제공'),
    unreleased:t('Unreleased','미출시'),limited:t('Limited access','접근 제한'),blank:t('Unspecified','미기재')};
  const delta=(d.change_bp/100).toFixed(2)+(ko?'%p':' pp');
  const text=t('Share with explicitly downloadable weights in the Epoch AI publication cohorts, including restricted weights and keeping unknowns in the total. ',
    'Epoch AI 수록 모델 중 발표 분기별 가중치 다운로드 명시 비중. 사용 제한 모델도 공개로 집계하고 공개 여부가 불명확한 모델은 분모에 포함. ')+
    '2026 Q2 '+a.downloadable+'/'+a.total+' ('+percent(a.share_bp)+') → Q3 '+b.downloadable+'/'+b.total+' ('+percent(b.share_bp)+') · '+delta+
    '. '+d.source+' · '+d.homepage+' · '+d.accessed_kst+' KST · '+d.license+' · Augnes '+t('grouping and calculation','분류·계산')+
    ' · '+origin+link+' · '+t('Recheck','정정 확인')+' '+origin+check;
  return `<div class="az">
    <p class="az-tag">Epoch AI　/　${t('Publication quarter · 2026','발표 분기 · 2026년')}</p>
    <h1>${heading}</h1>
    <p>${t('Among models listed for each quarter, the share with explicitly downloadable weights fell by',
      '각 분기에 발표된 수록 모델 중 가중치 다운로드가 명시된 비중은')} <strong>${Math.abs(d.change_bp/100).toFixed(2)}${ko?'%p':' pp'}</strong>${t('.',' 줄었습니다.')}</p>
    <div class="az-box">${modelFigure(d,ko)}</div>
    <p>${t('All three open-weight categories count, including restricted and non-commercial use. Three records in each quarter have unknown weight status and remain in the denominator.',
      '사용 제한과 비상업용을 포함한 가중치 공개 세 범주를 셌습니다. 접근 제한 또는 미기재로 공개 여부가 불명확한 모델은 분기마다 3개씩이며 분모에 포함했습니다.')}</p>
    <details><summary>${t('See all eight categories','공개 방식 8개 범주 보기')}</summary>
      <table><thead><tr><th scope="col">${t('Access','접근 방식')}</th><th scope="col">${t('Q2','2분기')}</th><th scope="col">${t('Q3','3분기')}</th></tr></thead>
      <tbody>${(Object.keys(labels) as (keyof typeof labels)[]).map(k=>`<tr><th scope="row">${labels[k]}</th><td>${a.counts[k]}</td><td>${b.counts[k]}</td></tr>`).join('')}</tbody></table></details>
    <p class="hint">${t(d.limits,'이 자료는 Epoch AI가 선별한 모델의 수집 시점 정보입니다. 뒤늦게 추가한 기록과 추정 발표일이 있고 출시 당시 조건도 다를 수 있습니다. 전체 시장 점유율이나 이용량을 추정할 수 없습니다.')}</p>
    <h2>${t('Source and method','출처와 계산 방법')}</h2>
    <p><a rel="noreferrer" href="${d.homepage}">${d.source}</a> · ${d.accessed_kst} KST · <a href="${d.terms}" rel="noreferrer">${d.license}</a></p>
    <p>${t('Augnes grouped the records by publication date and access label, then calculated the difference before rounding. The data license covers the metadata. Check individual model terms separately.',
      'Augnes가 발표일과 공개 방식에 따라 분류하고 반올림 전에 증감을 계산했습니다. 자료 이용 허가는 메타데이터에 적용됩니다. 모델별 이용 조건은 별도로 확인하세요.')}</p>
    <details><summary>${t('Verify the snapshot','검산용 파일 확인')}</summary>
      <a rel="noreferrer" href="${d.csv}">${t('Provider CSV · may change','공급자 CSV · 이후 갱신 가능')}</a>
      <p>SHA-256 · <code>${d.sha256}</code></p>
      <p>${t('Selected records','선별 자료')} · <code>${d.selection_sha256}</code></p></details>
    </div>${citationBox(ko,origin+link,link,check,d.citation.json,text) }`;
}

export const findScript=String.raw`{
  const input=document.getElementById('az-find');
  if(input){
    input.parentElement.hidden=false;
    const topics=document.querySelectorAll('.az-index a');
    const normalize=s=>s.normalize().toLowerCase().replace(/\s/g,'');
    input.oninput=()=>{
      const key=normalize(input.value);
      let count=0;
      for(const link of topics){
        link.hidden=!normalize(link.dataset.terms).includes(key);
        if(!link.hidden)count++;
      }
      input.nextElementSibling.textContent=count+(document.documentElement.lang==='ko'?'개 주제':' matches');
    };
  }
}`;

export function frontPage(d:FrontPage,ko:boolean) {
  const t=local(ko), lang=ko?'ko':'html', unit=ko?'%p':' pp';
  const name=(row:{en:string;ko:string})=>escape(ko?row.ko:row.en);
  const filter=(key:string)=>d.filters.find(f=>f.key===key)!;
  const labels={up:t('Up','상승'),down:t('Down','하락'),flat:t('Flat','보합')};
  const directions=['up','down','flat'] as const;
  const movers=([d.increase,d.decrease]).map(row=>{
    if (!row) return '';
    const [a,b]=row.values.percent;
    return `<a class="az-move" data-direction="${row.direction}" href="${row.links[lang]}">
      <small>${row.direction==='up'?t('Largest rise','가장 큰 상승'):t('Largest fall','가장 큰 하락')}</small>
      <strong>${name(row)} →</strong>
      <span>${a.toFixed(2)}% → ${b.toFixed(2)}%</span><b>${deltaLabel(row.values.change_pp,row.direction)}${unit}</b>
    </a>`;
  }).join('');
  const rev=d.reversal;
  return `<div class="az">
    <div class="az-line"><p class="az-tag">${t('Latest reviewed','최근 검수 구간')}　/　${interval(d.months,ko)}</p>
    ${d.models?`<a href="#model-access">${t('Model access','모델 공개')} ↓</a>`:''}
    ${d.watchlist?`<a id="az-resume"  hidden>${t('Open saved list','저장본 열기')} →</a>`:''}</div>
    <h1>${t('Where did AI use shift?','AI 사용 비중은 어떻게 달라졌을까?')}</h1>
    <p class="az-lead">${t('Shares of sampled first-party Anthropic API requests worldwide, excluding Claude Code.',
      'Anthropic 직접 API의 전 세계 표본입니다. Claude Code는 제외했습니다.')}</p>
    <div class="az-box">
      <div class="az-cells" aria-hidden="true">${directions.map(k=>`<i data-direction="${k}"></i>`.repeat(filter(k).count)).join('')}</div>
      <nav class="az-counts" aria-label="${t('Topics by direction','방향별 주제 수')}">
        ${directions.map(k=>`<a data-direction="${k}" href="${filter(k).links[lang]}">${labels[k]} <b>${filter(k).count}</b></a>`).join('')}
        <a href="${filter('all').links[lang]}">${t('All 20 topics','20개 전체')} →</a>
      </nav>
      ${movers?`<div class="az-movers">${movers}</div>`:''}
    </div>
    <div class="az-actions">
      <details><summary>${t('Find a topic','주제 찾기')}</summary>
      <label hidden class="az-search">${t('Search in English or Korean','한글·영문 검색')}
        <input type="search" id="az-find" autocomplete="off"><span role="status"></span></label>
      <div class="az-index">${d.topics.map(r=>`<a data-terms="${escape(r.en+' '+r.ko)}" href="${r.links[lang]}">${name(r)}</a>`).join('')}</div></details>
      ${d.products?`<a href="${d.products[lang]}">${t('Compare products','제품별 비교')} →</a>`:''}
      ${d.watchlist?`<a href="${d.watchlist[lang]}">${t('Watchlist','관심 목록')} →</a>`:''}
    </div>
    ${rev?`<div class="az-note">
      <h2>${t('When the denominator changes','분모를 바꾸면 달라지는 해석')}</h2>
      <a href="${rev.links[lang]}">${name(rev)} →</a>
      <div class="az-bases"><span>${t('Full sample','전체 표본')} <b>${deltaLabel(rev.values.change_pp,rev.direction)}${unit}</b></span>
        <span>${t('Within the 20 topics','공개 20개 중')} <b>${escape(deltaLabel(rev.other_change_pp,rev.other_direction))}${unit}</b></span></div>
      <a href="${filter('reversals').links[lang]}">${t('See topics that changed direction','방향이 바뀐 주제')} (${filter('reversals').count}) →</a>
    </div>`:''}
    ${d.models?`<a id="model-access" class="az-models" href="${d.models.citation[lang]}">
      <small class="az-tag">Epoch AI　/　${t('Model releases · 2026','모델 발표 · 2026년')}</small>
      <h2>${t('Models with downloadable weights','가중치 다운로드가 명시된 모델 비중')} →</h2>
      ${modelFigure(d.models,ko)}
      <span class="hint">${t('Among listed models by publication quarter. Includes restricted weights.',
        '발표 분기별 수록 모델 기준입니다. 사용이 제한된 공개 모델도 포함합니다.')}</span></a>`:''}
    <div class="az-actions">
      ${d.highlights?`<a href="${d.highlights[lang]}">${t('Monthly highlights','주목할 변화')} →</a>`:''}
      ${d.korea?`<a href="${d.korea[lang]}#korea">${t('Korean customer support · OpenAI and Anthropic','한국 고객 응대 · OpenAI와 Anthropic')} →</a>`:''}
    </div>
    <p class="hint">${t('API changes are percentage points of the sample. Request volumes and task outcomes are unknown.',
      'API 증감은 표본 비중의 차이입니다. 요청 건수나 업무 성과의 변화는 알 수 없습니다.')}</p>
    <a class="hint" href="${d.use.guide}" rel="noreferrer">Anthropic Economic Index · CC BY · ${t('Augnes calculations','Augnes 계산·번역')}&#160;↗</a>
  </div>`;
}
