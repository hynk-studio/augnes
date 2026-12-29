import { businessCard } from './agent-watch-business-page';
import type { Environment } from './access';
import { publicOrigin } from './recipient-origins';
import { deltaLabel, type Directory, type Observation } from './agent-watch';
import type { ModelAccess } from './agent-watch-models';
import { holdText, interval, monthLabel } from './agent-watch-timeline';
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

function topicBoard(d:Directory,ko:boolean) {
  if (!d.filters || !d.months || !d.topics || !d.use) return '';
  const filters=d.filters;
  const t=local(ko), lang=ko?'ko':'html', unit=ko?'%p':' pp';
  const name=(row:{en:string;ko:string})=>escape(ko?row.ko:row.en);
  const filter=(key:string)=>filters.find(f=>f.key===key)!;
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
    ${d.watchlist?`<a id="az-resume"  hidden>${t('Open saved list','저장본 열기')} →</a>`:''}</div>
    <h2>${t('Changes across 20 API topics','API 20개 주제의 변화')}</h2>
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
    <div class="az-actions">
      ${d.highlights?`<a href="${d.highlights[lang]}">${t('Monthly highlights','주목할 변화')} →</a>`:''}
      ${d.korea?`<a href="${d.korea[lang]}#korea">${t('Korean customer support · OpenAI and Anthropic','한국 고객 응대 · OpenAI와 Anthropic')} →</a>`:''}
    </div>
    <p class="hint">${t('API changes are percentage points of the sample. Request volumes and task outcomes are unknown.',
      'API 증감은 표본 비중의 차이입니다. 요청 건수나 업무 성과의 변화는 알 수 없습니다.')}</p>
    <a class="hint" href="${d.use.guide}" rel="noreferrer">Anthropic Economic Index · CC BY · ${t('Augnes calculations','Augnes 계산·번역')}&#160;↗</a>
  </div>`;
}

function observation(item:Observation,ko:boolean,filters?:Directory['filters']) {
  if (item.id==='census-q7') return businessCard(item,ko);
  const t=local(ko), lang=ko?'ko':'html';
  const api=item.id==='api-support';
  const alternate=api && item.within_topics?.reversal?item.within_topics:undefined;
  const older=api && item.status==='last_comparable';
  const board=api && !older && filters;
  const heading=board?t('Work across 20 API topics','직접 API의 업무 비중 · 20개 주제'):api?t('Customer support in API requests','API 요청 중 고객 지원 비중'):
    t('Models with downloadable weights','가중치를 받을 수 있는 모델 비중');
  const scope=api?t('Worldwide first-party API sample, excluding Claude Code.',
    '전 세계 직접 API 요청 표본에서 Claude Code는 제외했습니다.'):
    t('Models listed by publication quarter. Includes restricted weights. Unknowns stay in the total.',
    '발표 분기별 수록 모델 중 사용 제한이 있는 공개 가중치도 셌습니다. 미확인 모델은 분모에 포함합니다.');
  const quarter=(period:string)=>{
    const [year,q]=period.split('-Q');
    return ko?year+'년 '+q+'분기':'Q'+q+' '+year;
  };
  const dates=api?interval(item.period,ko):item.period.map(quarter).join(' → ');
  const delta=(item.change_pp>0?'+':'')+item.change_pp.toFixed(2)+(ko?'%p':' pp');
  const bars=item.percent.map((n,i)=>{
    const when=api?monthLabel(item.period[i],ko,false):ko?item.period[i].slice(-1)+'분기':item.period[i].slice(-2);
    const count=api?'':item.counts[i];
    return `<div class="awd-bar"><span>${when}</span>
      <svg width="100%" height="12" aria-hidden="true"><rect width="100%" height="12" fill="var(--soft)"/>
      <rect width="${n}%" height="12" fill="currentColor"/></svg>
      <span>${count}</span><b>${n.toFixed(2)}%</b></div>`;
  }).join('');
  const latest=older && item.paused.at(-1);
  const earlier=api?item.paused.slice(0,latest?-1:undefined):[];
  const paused=(row:typeof earlier[number])=>interval(row.months,ko)+' · '+holdText(row.reason,ko);
  return `<article id="${item.id}" class="awd-item" aria-labelledby="${item.id}-heading">
    <div class="awd-meta">${api?'Anthropic Economic Index':'Epoch AI'}</div>
    <h2 id="${item.id}-heading">${heading}</h2>
    ${latest?`<p class="awd-paused">${t('On hold','비교 보류')} · ${paused(latest)}</p>`:''}
    ${board?`<p>${dates} · ${t('Change in request share','요청 비중 변화')}</p>
      <div class="awq-topics">${board.filter(f=>['up','down','flat'].includes(f.key)).map(f=>
        `<a data-direction="${f.key}" href="${f.links[lang]}">${f.key==='up'?t('Up','상승'):f.key==='down'?t('Down','하락'):t('Flat','보합')} <b>${f.count}</b></a>`).join('')}</div>
    `:''}<div class="awd-change"><span>${older?`<small>${t('Last comparable pair','마지막 비교 가능 구간')}</small>`:''}${board?t('Example · Customer support','예시 · 고객 지원'):dates}
      ${alternate?`<small>${t('Full sample','전체 표본')}</small>`:''}</span>
      <strong>${delta}</strong></div>
    <div class="awd-bars">${bars}</div>
    ${alternate?`<p class="awd-basis">${t('The direction reverses within the 20 published topics.',
      '공개 20개 주제만 기준으로 삼으면 방향이 바뀝니다.')}
      <a href="${alternate.citation[lang]}">${alternate.percent.map(n=>n.toFixed(3)+'%').join(' → ')}
      (${escape(deltaLabel(alternate.change_pp,alternate.direction))}${ko?'%p':' pp'}) ↗</a></p>`:''}
    <p>${scope}</p>
    ${earlier.length?`<details><summary>${t('Earlier gaps','이전 비교 보류')} (${earlier.length})</summary>
      <ul>${earlier.map(r=>`<li>${paused(r)}</li>`).join('')}</ul></details>`:''}
    <div class="awd-links">
      <a rel="bookmark" href="${item.citation[lang]}">${alternate?t('Cite full sample','전체 표본 인용'):board?t('Cite support','고객 지원 인용'):t('Read & cite','판본 열기·인용')} →</a>
      <a href="${item.check[lang]}">${t('Check for corrections','정정 확인')}</a>
      ${api && item.comparison?`<a href="${item.comparison[lang]}">${t('20 topics','20개 주제')}</a>`:''}
    </div>
  </article>`;
}

export function frontPage(d:Directory,ko:boolean) {
  const t=local(ko);
  if (d.access==='private_preview') {
    const usage=d.observations.filter(o=>o.id!=='model-access');
    const model=d.observations.find(o=>o.id==='model-access');
    const business=usage.find(o=>o.id==='census-q7');
    const api=usage.find(o=>o.id==='api-support');
    const count=(key:string)=>d.filters?.find(f=>f.key===key)?.count;
    const jumps=d.observations.map(item=>{
      const label=item.id==='census-q7'?t('Business','기업')+' '+item.percent[1].toFixed(1)+'%':
        item.id==='model-access'?t('Models','모델 공개'):d.filters?`API ↑${count('up')} ↓${count('down')}`:t('API requests','API 요청');
      return `<a href="#${item.id}">${label}</a>`;
    }).join('');
    return `<div class="aw-directory">
      <div class="awd-meta">${t('Private preview · internal citation only','비공개 검토 · 내부 인용 전용')}</div>
      <h1>${usage.length?t('How did AI use change?','AI 활용은 어떻게 달라졌을까?'):
        t('How did model access change?','모델 공개는 어떻게 달라졌을까?')}</h1>
      ${d.observations.length>1?`<nav class="awq-jumps" aria-label="${t('Jump to an observation','관측 바로가기')}">${jumps}</nav>`:''}
      <p>${business && api?t('The survey counts businesses. The API sample counts requests. Neither tells us which tasks agents chose.',
        '조사는 기업을, API 표본은 요청을 기준으로 합니다. 에이전트가 스스로 고른 업무는 두 자료로 알 수 없습니다.'):
        business?t('The survey measures reported business use. It cannot identify tasks chosen by agents.',
          '기업이 응답한 활용 여부를 봅니다. 에이전트가 스스로 고른 업무는 알 수 없습니다.'):
        api?t('Request shares cannot identify tasks chosen by agents.','요청 비중으로 에이전트가 스스로 고른 업무는 알 수 없습니다.'):
        t('Model access does not measure use.','모델이 공개된 정도만으로 이용량은 알 수 없습니다.')}</p>
      ${usage.length?`<div class="awd-grid">${usage.map(item=>observation(item,ko,d.filters)).join('')}</div>`:''}
      ${model?`<div class="awq-secondary"><p>${t('Separate observation · model access','별도 관측 · 모델 공개')}</p>
        ${observation(model,ko)}</div>`:''}
      ${topicBoard(d,ko)}
    </div>`;
  }
  const single=d.observations.length===1 && d.observations[0];
  const title=!single?t('Changes in AI use and model access','AI 활용과 모델 공개의 변화'):
    single.id==='api-support'?t('How did AI use change?','AI 활용은 어떻게 달라졌을까?'):
    t('How did model access change?','모델 공개는 어떻게 달라졌을까?');
  const note=!single?t('Each observation has its own sample and period. These figures cannot tell us which tasks agents chose on their own.',
    '관측마다 표본과 기간이 다릅니다. 이 수치만으로는 에이전트가 스스로 선택한 일을 알 수 없습니다.'):
    single.id==='api-support'?t('Request shares describe sampled traffic. They do not measure autonomous choices.',
      '요청 표본에서 업무의 비중을 봅니다. 에이전트가 스스로 선택했는지는 알 수 없습니다.'):
    t('Compare access to model weights by publication quarter. These figures do not measure usage.',
      '발표 분기별로 가중치를 받을 수 있는 모델의 비중을 봅니다. 이용량은 알 수 없습니다.');
  return `<div class="aw-directory">
    <h1>${title}</h1><p>${note}</p>
    <div class="awd-grid">${d.observations.map(item=>observation(item,ko)).join('')}</div>
    ${topicBoard(d,ko)}
  </div>`;
}
