function originView(source, scope, topic) {
    const {datasets, owners, questions:qs, themes, scenarios, cases} = data.origin;
    const drop = Object.hasOwn(scenarios,source) ? source : "none";
    const mode = scope==="broad" ? "broad" : "direct";
    const theme = Object.hasOwn(themes,topic) ? topic : "service";
    const now = cases[drop+"/"+mode], total = cases["none/direct"].counts;
    const live = q => now.kept[q.id].length>0;
    const state = q => !live(q) ? "lost" : now.partial.includes(q.id) ? "partial" : "kept";
    const status = {lost:"근거 없음",partial:"일부 유지",kept:"유지"};
    const link = (url,title) => `<a href="${e(url)}" target="_blank" rel="noreferrer">${e(title)} ↗</a>`;
    const owner = d => owners[d.owner] || "원 측정 기업 미공개";
    const nav = (source,scope,topic) => `#origin/${source}/${scope}/${topic}`;
    const active = (v,key) => v===key ? ' aria-current="true"' : "";
    const themeRows = key => qs.filter(q=>q.theme===key);
    const stats = [["questions","남는 질문"],["datasets","데이터셋"],["owners","원 측정 주체"],["independent","독립 재확인"]];
    const count = k => now.counts[k];
    const current = themeRows(theme);
    const tabs = [...new Set(qs.map(q=>q.theme))].map(id=>{
      const label=themes[id];
      const group=themeRows(id);
      return `<a href="${nav(drop,mode,id)}"${active(id,theme)}>${e(label)}<b>${group.filter(live).length}/${group.length}</b></a>`;
    }).join("");

    function path(q,r) {
      const d=datasets[r.dataset];
      const why=now.removed.find(x=>x.question===q.id && x.dataset===r.dataset);
      const source=`<div class="og-lineage"><span>${e(owner(d))}</span> → <b>${e(d.label)}</b></div>`;
      if(why) return `${source}<p>${why.reason==="related"?"연관 자료 제외 · "+e(r.reason):"선택한 출처에 의존해 수치를 제외했습니다."}</p>`;
      return `${source}
        ${r.rows.map(x=>`<div class="og-reading"><span>${e(x.period)}</span><strong>${e(x.value)}</strong>
          ${link(x.url,"원문")}</div>`).join("")}
        <details class="og-refs"><summary>원문 위치와 인용 정보</summary>
          ${r.rows.map(x=>`<p>${e(x.period)} · ${e(x.locator)}</p>
          <div><code>${e(x.reference)}</code><button type="button" class="copy">인용 번호 복사</button></div>`).join("")}
          ${r.reason?`<p>관련 도구 · ${e(r.reason)}</p>`:""}
          ${q.tools?.length?`<p>${q.tools.map(e).join(" · ")}</p>`:""}
        </details>`;
    }
    function question(q,i) {
      const s=state(q);
      const paths=q.routes.filter(r=>now.kept[q.id].includes(r.dataset));
      const brief=paths.map(r=>r.rows.at(-1).value).join(" / ");
      const shared=q.reviews?.["aid|logs"];
      return `<details class="og-question" data-id="${q.id}" data-state="${s}" ${i===0?"open":""}>
        <summary><span class="og-pill">${status[s]}</span><span>${e(q.title)}</span>
          <b>${e(brief)}</b></summary>
        <div class="og-body">
          <p><b>관측 대상</b>　${e(q.denominator)}</p>
          ${q.routes.map(r=>path(q,r)).join("")}
          ${live(q)&&q.method?`<p>${e(q.method)}</p>`:""}
          <p class="og-caveat">${e(q.limits)}</p>
          ${shared && paths.length>1?`<p>9개월간 양쪽에 있는 PR은 ${shared.overlap.toLocaleString("ko-KR")}건입니다. 같은 사건이 포함돼 독립 재확인에서 제외합니다. <a href="${shared.evidence}">중복 제외 결과 →</a></p>`:""}
          ${q.references?`<p>아래 자료는 추가 표본으로 세지 않습니다. <a href="#compare/kr/diff">수치 대조 →</a></p>
            ${q.references.map(x=>`<div class="og-ref">${link(x.url,x.title)}<span>${e(x.status)}</span></div>`).join("")}`:""}
        </div></details>`;
    }
    const top = ["none","anthropic","openai","both"];
    const choices = [...top, ...Object.keys(scenarios).filter(id=>!top.includes(id))];
    const comparison = ["anthropic","openai","both"].map(id=>
        `<div class="og-matrix"><b>${id==="both"?"두 곳 모두":e(scenarios[id])}</b>
          ${["direct","broad"].map(m=>{
            const value=cases[id+"/"+m].counts.questions;
            const caption=m==="direct"?"원자료 제외":"도구 언급 포함";
            return `<a href="${nav(id,m,theme)}" ${active(id+"/"+m,drop+"/"+mode)}
              aria-label="${e(scenarios[id])} ${caption} · ${value}개 질문 유지">${value}개</a>`;
          }).join("")}</div>`).join("");
    const affected=qs.filter(q=>state(q)!=="kept");
    const shown=[...current].sort((x,y)=>Number(live(x))-Number(live(y)));
    const origins=[...new Set(Object.values(now.kept).flat())].map(id=>datasets[id]);
    return `<div class="og">
      <h1>출처가 빠져도 답할 수 있을까?</h1>
      <p>2026.12.29 기준 · 같은 질문에 독립된 표본으로 답한 출처가 두 곳 이상이면 독립 재확인으로 셉니다.</p>
      <div class="og-stats">${stats.map(([key,label])=>`<div><span>${label}</span>
        <strong data-key="${key}">${count(key)}</strong>${key!=="independent"?`<small> / ${total[key]}</small>`:""}</div>`).join("")}</div>
      <div class="og-layout">
        <aside class="panel">
          <h2><label for="og-drop">어떤 출처를 빼 볼까?</label></h2>
          <select id="og-drop" class="checkpick">${choices.map(id=>
            `<option value="${nav(id,mode,theme)}" ${id===drop?"selected":""}>${e(scenarios[id])}</option>`).join("")}</select>
          <div class="og-options">${[["direct","원자료만"],["broad","도구 언급 포함"]].map(([id,label])=>
            `<a href="${nav(drop,id,theme)}"${active(id,mode)}>${label}</a>`).join("")}</div>
          <p class="og-hint" ${drop==="none"?"hidden":""}>${mode==="direct"?"직접 제공한 자료와 재인용을 뺍니다. 다른 기관이 측정한 도구 사용은 남깁니다.":"다른 기관이 측정해도 해당 도구를 썼거나 관련 문항에 언급한 자료까지 뺍니다. 실제 의존도보다 넓은 가정입니다."}</p>
          ${drop==="none"?"":`<div class="og-impact"><b>${now.lost.length?"근거를 잃은 질문 "+now.lost.length+"개":"모든 질문에 근거가 남습니다"}</b>
            ${now.partial.length?`<p>${now.partial.length}개는 수집 경로 일부만 남습니다.</p>`:""}
            ${affected.length?Object.entries(themes).map(([k,v])=>{
              const items=affected.filter(q=>q.theme===k);
              return items.length?`<a href="${nav(drop,mode,k)}">${e(v)} <b>${items.length}개 영향 →</b></a>`:"";
            }).join(""):`<p>위에서 출처를 선택하면 주제별로 영향을 확인할 수 있습니다.</p>`}
          </div>`}
          ${drop!=="none"?`<a class="og-reset" href="${nav("none","direct",theme)}">전체 근거로 돌아가기</a>`:""}
          <div class="og-compare"><h3>공급자 제외 후 남는 질문</h3>
            <div class="og-matrix"><span>제외 대상</span><span>원자료만</span><span>언급 포함</span></div>${comparison}</div>
          <details><summary>측정 주체와 집계 기준</summary>
            <p>질문에 직접 답하는 자료 묶음만 셉니다. 같은 조사 재인용과 판본 변경은 한 번만 셉니다.</p>
            <p>원 관측을 기록한 기관 기준입니다. 공동 조사는 한 곳으로, 이름을 모르는 기업은 별도로 셉니다. 현재 익명 ${count("anonymous")}곳입니다.</p>
            <p>같은 질문을 같은 정의로 측정하고 수집과 표본의 독립성을 모두 확인해야 ‘독립 재확인’에 포함됩니다.</p>
            ${origins.map(d=>`<div class="og-ref">${e(d.label)}<span>${e(owner(d))}</span></div>`).join("")}
          </details>
        </aside>
        <section class="panel">
          <div class="og-tabs" tabindex="-1">${tabs}</div>
          <div class="og-heading"><h2>${e(themes[theme])}</h2>
            <span>${current.filter(live).length} / ${current.length}개 질문 유지</span></div>
          <p>각 자료의 마지막 관측값입니다. 행을 열어 기간과 분모를 확인하세요.</p>
          ${shown.map(question).join("")}
        </section>
      </div>
      <p class="og-foot">이 실험은 ‘출처’ 표시 필터와 별개입니다. 숨긴 근거도 비공개 파일에는 남습니다. <a href="#compare/split">기존 자료 분리 결과 →</a></p>
    </div>`;
  }
