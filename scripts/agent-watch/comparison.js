// Private cross-checks are fixed to the reviewed editions, independent of display filters.
  function compareView(topic, option, date) {
    const {dev, kr, oecd, support, notice} = data.comparison;
    const num = v => v.toLocaleString("en-US");
    const ref = (url, label) => `<a href="${e(url)}" rel="noreferrer" target="_blank">${e(label)} ↗</a>`;
    const options = (items, current, base) => items.map(([key, label]) =>
      `<a href="#compare/${base}${key}"${current===key?' aria-current="page"':""}>${label}</a>`).join("");
    const sections = [["dev","공개 개발"],["kr","한국 기업"],["support","고객 지원"],["split","자료 분리"]];
    const tab = sections.some(([k]) => k===topic) ? topic : "dev";

    function development() {
      const modes = [
        ["full","전체 표본","aid","logs","같은 PR이 두 자료에 있으면 양쪽에 한 번씩 셉니다."],
        ["pr","공통 PR 제외","a_only","b_only","양쪽에 있는 PR을 빼도 같은 저장소가 남을 수 있습니다."],
        ["repo","공통 저장소 제외","a_repo_only","b_repo_only","9개월간 양쪽에 등장한 저장소를 통째로 뺍니다. 남은 표본은 작고 구성이 다릅니다."]
      ];
      const [mode,,a,b,hint] = modes.find(m=>m[0]===option) || modes[0];
      const pair = dev.pairs.find(p=>p.current===date) || dev.pairs.at(-1);
      const first = dev.months.find(m=>m.month===pair.prior);
      const last = dev.months.find(m=>m.month===pair.current);
      const same = (p,x,y) => Math.sign(Number(p[x]))===Math.sign(Number(p[y]));
      const score = (x,y) => dev.pairs.filter(p=>same(p,x,y)).length;
      const direction = v => +v>0 ? "상승" : +v<0 ? "하락" : "보합";
      const card = (key, label) => `<div class="cx-pair">
        <div class="between"><b>${label}</b><span>${Number(last.month.slice(5))}월 ${num(last[key].repos)}개 저장소</span></div>
        <strong>${pair[key]}%p</strong> <b>${direction(pair[key])}</b>
        <div>${first[key].pct}% → ${last[key].pct}%</div>
        <p>${[first,last].map(m=>`<span><small>${Number(m.month.slice(5))}월</small> ${num(m[key].n)} / ${num(m[key].d)}건</span>`).join(" ")}</p>
      </div>`;
      const d = dev.diagnostics;
      return `<div class="cx-grid"><section class="panel">
        <div class="between"><h2>Copilot PR의 7일 내 병합률</h2>
          <select id="cx-date" class="checkpick" aria-label="비교할 두 달">${dev.pairs.map(p=>
            `<option value="#compare/dev/${mode}/${p.current}" ${p===pair?"selected":""}>${p.prior.replace("-",".")} → ${p.current.replace("-",".")}</option>`).reverse().join("")}</select>
        </div>
        <p>스타 100개 초과 공개 저장소 · 생성 후 168시간 미만</p>
        <div class="tabs cx-modes">${modes.map(([key,title])=>
          `<a href="#compare/dev/${key}/${pair.current}" ${key===mode?'aria-current="page"':""}>${title}</a>`).join("")}</div>
        <div class="cx-duo">${card(a,"AIDev") + card(b,"AgentLogs")}</div>
        <p class="cx-caption">병합 건수 / 생성 건수 · 변화량은 반올림 전 비율로 계산합니다.</p>
        <h3>8개 구간 중 ${score(a,b)}개에서 방향 일치</h3>
        <div class="cx-strip">${dev.pairs.map(p=>
          `<a href="#compare/dev/${mode}/${p.current}" ${p===pair?'aria-current="date"':""}
            aria-label="${p.current}월까지 AIDev ${direction(p[a])}, AgentLogs ${direction(p[b])}">
            ${Number(p.current.slice(5))}월<b class="${same(p,a,b)?"":"cx-diff"}">${[a,b].map(k=>+p[k]>0?"↑":+p[k]<0?"↓":"→").join("")}</b></a>`).join("")}</div>
        <p class="cx-caption">전월 대비 · 왼쪽 AIDev / 오른쪽 AgentLogs</p>
        <div class="cx-note">${hint} 선택한 구간은 <b>${same(pair,a,b)?"두 자료 모두 "+direction(pair[a]):"서로 다른 방향"}</b>입니다.</div>
      </section><aside class="panel">
        <h2>두 자료는 얼마나 겹칠까?</h2><p>2025.06 ~ 2026.02 · Copilot 작성분</p>
        <strong class="cx-big">${num(dev.total.joint.d)}건</strong> <b>공통 PR</b>
        ${[["aid","AIDev",d.overlap_pct_of_aid],["logs","AgentLogs",d.overlap_pct_of_logs]].map(([key,title,v])=>
          `<div class="between"><span>${title} · ${num(dev.total[key].d)}건 중</span><b>${v}%</b></div><div class="cx-bar"><i style="width:${v}%"></i></div>`).join("")}
        <p>수집 경로가 달라도 같은 활동을 관측합니다. 두 표본의 일치를 독립적인 확인으로 세지 않습니다.</p>
        <h3>표본별 방향 일치</h3>
        ${modes.map(([k,title,x,y])=>`<a class="cx-jump between" href="#compare/dev/${k}/${pair.current}"><span>${title}</span><b>${score(x,y)} / 8</b></a>`).join("")}
        <p>공통 저장소 ${num(d.repo_intersection)}곳을 제외한 결과는 표본 구성에 얼마나 민감한지 보여 줍니다.</p>
      </aside></div>
      <details class="panel"><summary>어떻게 같은 PR을 찾았나? · 수집 기준과 이용 조건</summary>
        <p>${e(dev.method.author)} ${e(dev.method.join)} ${e(dev.method.numerator)}</p>
        <p>공통 PR 중 ${num(d.matched_creation_exact)}건은 시각까지 일치하고, ${num(d.matched_creation_one_second)}건은 1초 이내입니다.
        168시간 기준의 판정은 모두 같았습니다. ${e(dev.method.caveat)}</p>
        <p>${ref(dev.source.aid.card,dev.source.aid.credit)} · ${ref(dev.source.logs.url,dev.source.logs.credit)}</p>
        <p>Augnes가 월별 병합 비율과 교집합을 계산했습니다. ${ref(dev.source.logs.license,"AgentLogs 원문 이용 조건")}</p>
        <pre class="cx-license">${e(notice)}</pre></details>`;
    }

    function korea() {
      const period = ["2023","2024","diff"].includes(option) ? option : "diff";
      const rows = kr.rows.filter(r=>period==="diff" ? r.status!=="match" : String(r.year)===period);
      const sources = kr.sources;
      return `<section class="panel"><h2>한국 기업의 AI 이용률 · 10인 이상</h2>
        <p>두 해의 전체 및 업종별 공표 비율 34개 중 ${kr.summary.match}개가 재인용 자료와 일치합니다. 네 곳은 0.1%p 차이가 납니다.</p>
        <div class="tabs cx-years">${options([["diff","차이 4건"],["2023","2023년"],["2024","2024년"]],period,"kr/")}</div>
        <div class="cx-khead"><b>연도 및 업종</b><b>NIA</b><b>재인용</b><b>재계산</b><b>OECD</b></div>
        ${rows.map(r=>{
          const o=oecd.rows.find(v=>v.code===r.code && v.year===r.year);
          return `<div class="cx-krow"><b>${r.year} · ${e(r.label)}</b>
          <span><small>NIA</small>${r.nia}%</span><span class="${r.status==="match"?"":"cx-diff"}"><small>재인용</small>${r.alt}%</span>
          <span><small>재계산</small>${r.recalc}%</span><span><small>OECD</small>${!o?"—":o.state==="hold_category"?"보류":Number(o.pct).toFixed(2)+"%"}</span>
          <details><summary>기업 수와 신뢰구간</summary>
          <p>AI 이용 추정 ${num(r.users)}개 / 모집단 ${num(r.population)}개 · NIA 95% 신뢰구간 ${r.nia_ci95.join(" ~ ")}%</p>
          <p>${r.mods?"부처 보고서에서 신뢰구간도 대조했습니다.":"부처 보고서에서 신뢰구간을 별도로 확인하지 못했습니다."}
          ${ref(sources[r.source].url, r.year===2023?"한국문화관광연구원 표 3-13":"StatFinder 재가공표")}
          ${o?.state==="hold_category"?"OECD G46은 도매업으로 범위가 달라 수치 대조를 보류합니다.":""}</p></details></div>`;
        }).join("")}
        <p class="cx-note">재인용 값은 34건 모두 정수로 표시된 기업 수를 나눠 반올림한 값과 같습니다. 계산에 쓰인 원래 정밀도를 알 수 없어 NIA 공표값을 유지합니다.</p>
        <p>2023년은 ${ref(sources.kcti.url,"한국문화관광연구원")}, 2024년은 ${ref(sources.statfinder.url,"StatFinder")}에서 대조했습니다.
        ${ref(sources.kosis.url,"KOSIS 원표")}는 직접 열리지 않았습니다. ${ref(sources.mods.url,"부처 보고서")}에서 2023년 8건의 신뢰구간을 추가 확인했습니다.</p>
        <p>${ref(oecd.source.url,oecd.source.credit)} · 20건은 두 자료의 반올림 오차 범위 안에 있습니다. 정의가 다른 2건은 보류했고 ‘—’는 대응 항목이 없습니다.
        독립 표본 여부와 연도 간 비교 가능성은 확인되지 않았습니다. ${ref(oecd.source.terms,"OECD 이용 조건")}</p></section>`;
    }
function service() {
      const {api,korea}=support.checks;
      return `<div class="cx-grid"><section class="panel">
        <h2>Klarna 고객 지원 채팅 중 AI가 처리한 비율</h2>
        <p>회사 서비스 로그 · 각 기간의 전체 고객 지원 채팅 기준</p>
        ${support.rows.map((r,i)=>`<div class="cx-window">
          <div class="between"><b>${r.start.slice(0,7).replace("-",".")} ~ ${r.end.slice(0,7).replace("-",".")}</b><strong>${r.pct}%</strong></div>
          <div class="cx-bar"><i style="width:${r.pct}%"></i></div>
          <div class="between"><span>${i?"직전 기간과 "+support.overlapping_months[i-1]+"개월 중복":"12개월 합산"}</span>
          ${ref(r.url,"Klarna · "+r.form)}</div></div>`).join("")}
        <p class="cx-note">기간이 겹칩니다. 각 12개월의 수준만 읽을 수 있으며 개별 월이나 분기의 변화 방향은 알 수 없습니다.</p>
        <p>세 공시는 모두 한 회사의 측정입니다. OpenAI 기술을 사용했습니다. AI가 처리한 뒤 사람이 이어받았는지, 문의가 최종 해결됐는지는 알 수 없습니다.</p>
      </section><aside class="panel"><h2>같은 질문에 답할 수 있을까?</h2>
        <p>기존 관측은 전체 AI 사용 중 고객 지원이 차지하는 비중을 묻습니다. Klarna는 고객 지원 중 AI가 처리한 비중을 묻습니다.</p>
        <h3>직접 대체 가능한 근거 ${support.direct_matches}건</h3>
        <p>${ref(api.url,"OpenAI 기업 보고서")}의 약 ${api.combined_pct_approx}%는 콘텐츠 생성과 고객 서비스를 합친 API 활동입니다.</p>
        <p>${ref(korea.url,"한국 ChatGPT 업무 메시지")}는 분기별 업무 관련 메시지가 분모입니다. 비업무 사용을 포함한 월별 비율로 바꿀 수 없습니다.</p>
        <a class="cx-jump between" href="#support">기존 고객 응대 지표 보기 →</a>
        <p>${ref(support.rights.url,"SEC 공개 자료 안내")} · 별도 관측으로 검토 중이며 공개는 보류했습니다.</p>
      </aside></div>`;
    }

    function split() {
      const {total,counts,reasons:r} = data.partition;
      return `<section class="panel"><h2>기존 관측 ${num(total)}건의 보관 위치</h2>
        <p>인용 번호 하나는 한 곳에만 들어갑니다. 각 파일은 별도로 생성하며 모두 공개 승인 전입니다.</p>
        <div class="cx-groups">${[
          ["선별 지표 후보",counts.metrics,"Census · OpenAI Signals · Anthropic","최신 보관판에서 기간 전체를 관측한 행만 담습니다."],
          ["자체 집계 후보",counts.aggregates,"AIDev","월별 집계와 조건별 변화만 담습니다. PR 번호와 코드, 개인 정보는 제외합니다."],
          ["연구 전용",counts.research,"이전판 · 부분 기간 · 이용 조건 보류",`이전판 ${r.previous}건과 현행판 중 부분 기간 ${r.partial}건, 이용 조건 검토 중인 ${r.restricted}건입니다.`]
        ].map(([title,n,src,note])=>`<div><b>${title}</b><strong class="cx-big">${n}건</strong>
          <div class="cx-bar"><i style="width:${n/total*100}%"></i></div><b>${src}</b><p>${note}</p></div>`).join("")}</div>
        <p class="cx-note">이번에 추가한 출처 대조 결과는 위 합계와 별도로 연구 파일에만 첨부합니다. 이 열람 화면에는 비공개 자료가 모두 포함됩니다.</p>
        <a class="cx-jump between" href="#review/scope">출처별 이용 조건 보기 →</a>
      </section>`;
    }

    return `<div class="cx"><div class="cx-title"><h1>출처를 바꿔도 결과가 같을까?</h1>
      <p>2026.12.29 검토 · 이 화면에는 출처 필터가 적용되지 않습니다.</p></div>
      <div class="tabs cx-nav">${options(sections,tab,"")}</div>
      ${{dev:development, kr:korea, support:service, split}[tab]()}</div>`;
  }
