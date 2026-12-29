// This module is embedded only in the private review view.
  const report = data.review;
  const sourceFor = key => report.sources.find(s=>Object.hasOwn(s.pins,key));
  const available = () => report.sources.filter(s=>s.count && !skip.has(s.key));
  const visible = key => available().some(s=>s.key===key);
  const activePeriods = () => report.time.filter(t=>doc(t.key));
  const countWhere = (list, test) => list.filter(test).length;
  const reversed = r=>r.status==="flip";
  const held = r=>r.status==="hold";
  const join = rows=>rows.map(r=>e(r)).join(" · ");
  const diff = x=>x==null ? "보류" : (Number(x)>0?"+":"")+e(String(x).replace(/^[+]/,"").replace("-","−"))+"%p";
  const badge = state=>`<span class="verdict ${state}">${({same:"동일 방향",flip:"역전",tie:"보합 포함",hold:"보류",base:"기준"})[state]}</span>`;
  const auditNames = {depend:"출처 의존도",sample:"개발 표본",time:"비교 기간",edition:"판본 변경",units:"집계 단위",scope:"공개 범위"};
  const policyNames = {metric:"수치 공개 후보",aggregate:"재집계만 후보",hold:"확인 보류",noncommercial:"비상업 조건"};
  const tabsFor = (items, key) => `<div class="tabs">${Object.entries(items).map(([k,title])=>
    `<a href="#review/${k}" ${k===key?'aria-current="true"':""}>${e(title)}</a>`).join("")}</div>`;
  const noCheck = () => missing("비교에 필요한 자료가 없습니다.","자료와 범위에서 선택한 출처와 검증 파일을 확인하세요.");
  const checkSelect = (id,title,items,chosen)=>`<select class="checkpick" id="${id}" aria-label="${title}">${items.map(([href,label])=>
    `<option value="#review/${e(href)}" ${href===chosen?"selected":""}>${e(label)}</option>`).join("")}</select>`;
  function reviewStrip() {
    const windows = activePeriods().flatMap(t=>t.windows);
    const n = countWhere(windows,reversed), total = windows.length-countWhere(windows,held);
    const detail = total ? `비교 기간을 바꾸자 ${total}구간 중 ${n}구간에서 방향이 달라졌습니다.` : "출처별로 남는 근거와 이용 조건을 확인하세요.";
    return `<a class="verifystrip" href="#review${total?"/time":""}"><b>관측 검증</b><span>${detail}</span>${icon("arrow")}</a>`;
  }
  function dependency(exclude) {
    const pool=available();
    if(!pool.length) return noCheck();
    const lost = exclude ? pool.find(x=>x.key===exclude) : pool.find(x=>x.key==="anthropic") || pool[0];
    if (!lost) return noCheck();
    const keep=pool.filter(q=>q!==lost);
    const counts=list=>list.reduce((n,s)=>n+s.count,0);
    const axes=list=>list.flatMap(s=>s.questions);
    const before=counts(pool), after=counts(keep);
    return `<div class="auditgrid">
      <section class="panel"><h2>어느 출처를 빼 볼까?</h2>
        <p>현재 표시한 ${pool.length}개 출처에서 하나씩 제외합니다. <span class="barhint">막대는 전체 기록에서 각 출처가 차지하는 비중입니다.</span></p>
        ${checkSelect("check-depend","제외할 출처",pool.map(s=>["depend/"+s.key,s.name+" · "+s.count+"건"]),"depend/"+lost.key)}
        <div class="losslist">${pool.map(s=>`<a href="#review/depend/${s.key}" ${s===lost?'aria-current="true"':""}>
          <b>${e(s.name)}</b><span class="bar"><i style="width:${s.count*100/before}%"></i></span>
          <span>${s.count}건</span></a>`).join("")}</div></section>
      <section class="panel"><div class="topic">${e(lost.name)} 제외</div>
        <h2 class="remaining">남는 항목 <strong>${axes(keep).length}</strong> / ${axes(pool).length}개</h2>
        <div class="splitbar" aria-hidden="true"><i style="width:${after*100/before}%"></i></div>
        <div class="between"><b>유지 ${after.toLocaleString("ko-KR")}건</b><span>제외 ${lost.count}건</span></div>
        <h3>빠지는 항목</h3>${lost.questions.map(q=>`<p class="lost">−　${e(q)}</p>`).join("")||"현재판 항목 없음"}
        <h3>남는 항목</h3>${keep.filter(s=>s.questions.length).map(s=>`<p><b>${e(s.name)}</b>　${join(s.questions)}</p>`).join("")||"없음"}
        <p class="fine">현재판의 질문과 분모가 같은 자료만 대체 근거로 셉니다. 기록 수에는 과거 판본과 가공값이 포함됩니다.</p>
      </section></div>
      <p class="fine">자료 제공자를 제외해도 다른 연구에서 관측한 같은 회사의 도구 사용은 남습니다. 각 항목은 현재 한 출처에 의존합니다. <a href="#sources">기본 출처 바꾸기 →</a></p>`;
  }
  function sample(which) {
    if(!visible("dev") || !report.development) return noCheck();
    const pairs=report.development.pairs;
    const idx=which===undefined?pairs.length-1:/^\d+$/.test(which)?Number(which):-1;
    const p=pairs[idx];
    if(!p) return noCheck();
    const total=pairs.reduce((a,q)=>a+q.flips,0);
    const volume=pairs.reduce((a,q)=>a+q.rows.length-1,0);
    const denom = (x,r)=>r.weight==="repo" ? `${x.repos.toLocaleString("ko-KR")}개 저장소별 비율의 평균` :
      `${x.n.toLocaleString("ko-KR")} / ${x.d.toLocaleString("ko-KR")}건 · 저장소 ${x.repos.toLocaleString("ko-KR")}곳`;
    return `<section class="panel">
      <h2>병합 비율의 방향이 달라진 달</h2>
      <p>전체 PR의 7일 미만 병합 비율을 기준으로 ${p.rows.length-1}가지 조건을 대조했습니다. ${pairs.length}구간 중 <b>${countWhere(pairs,q=>q.flips)}구간</b>에서 한 번 이상 역전됐습니다.</p>
      <div class="monthbars">${pairs.map((q,i)=>`<a href="#review/sample/${i}" ${idx===i?'aria-current="true"':""} aria-label="${q.prior}에서 ${q.current} 역전 ${q.flips}건">
        <b>${q.flips}건</b><span><i style="height:${q.flips*100/(q.rows.length-1)}%"></i></span>${q.current.slice(2).replace("-",".")}</a>`).join("")}</div>
      <p class="fine">막대는 월별 역전 건수입니다. 총 ${volume}개 비교 중 ${total}개가 역전됐습니다. 기간과 표본이 서로 겹칩니다.</p></section>
      <section class="panel"><div class="between"><h2>${p.prior} → ${p.current}</h2><a href="#field/dev/0/${idx}">원래 집계 보기 →</a></div>
      <p>기본 관찰 기간은 생성 후 7일 미만입니다. 각 행을 열어 분모와 인용 번호를 확인하세요.</p>
      ${p.rows.map((r,j)=>`<details class="stress"><summary><span>${e(r.label)}</span><span class="stepnums">${r.before.pct}% → ${r.after.pct}%</span><strong>${diff(r.delta_pp)}</strong>${badge(r.status)}</summary>
        <p>${p.prior}　${denom(r.before,r)}<br>${p.current}　${denom(r.after,r)}</p>
        <p>관찰 기간 ${24*r.days}시간 미만 · 반올림 전 비율로 증감을 계산합니다.</p>
        <code>stress1:${report.sensitivity_digest}:${idx}:${j}</code><button class="copy" type="button">인용 번호 복사</button></details>`).join("")}
      <p class="fine">9개월 공통 ${report.development.source.fixed_repos}곳은 계속 활동한 저장소만 남는 표본입니다. 도구를 하나씩 빼도 출처는 AIDev 하나입니다. 도구의 성능이나 인과효과는 알 수 없습니다.</p></section>`;
  }
  function summary(rows) {
    const strict=rows.filter(w=>w.beyond_rounding);
    const n=rows.length-countWhere(rows,held);
    return `<div class="auditcounts"><div><b>${countWhere(rows,reversed)} / ${n}</b>비교 가능 구간 중 역전</div>
       <div><b>${countWhere(strict,reversed)} / ${strict.length}</b>반올림 한계 초과 구간 중 역전</div>
       <div><b>${countWhere(rows,held)}</b>비교 보류</div></div>`;
  }
  const checkPoint=(t,w,n)=>doc(t.key).rows[w.indices[n]];
  const seriesName=t=>name(checkPoint(t,t.windows[0],0));
  function timeBase(t){
    if (t.key==="signals-v3") return t.series==="kr-work"?sections.work.base:sections.personal.base;
    return ({"census-202625":sections.business.base,"api-v1":"전 세계 Claude 직접 API 요청 · Claude Code 제외","chat-v1":sections.chat.base})[t.key];
  }
  function timing(key, seriesId) {
    const list=activePeriods();
    const fallback=list.find(t=>t.series==="global-support")||list[0];
    const t=key?list.find(q=>q.key===key && q.series===seriesId):fallback;
    if(!t) return noCheck();
    const rows=list.flatMap(x=>x.windows);
    const route=x=>"time/"+x.key+"/"+x.series;
    const fmt=r=>r.series.startsWith("us-")?r.end:period(r);
    return `${summary(rows)}<p class="auditnote">현재 표시한 ${list.length}개 계열의 전체 구간입니다. 두 변화 폭 모두 양 끝 표시 단위 절반의 합을 넘는 경우를 따로 셌습니다. 표본오차와 통계적 유의성은 반영하지 않았습니다.</p>
      <section class="panel">
      <div class="between"><h2>같은 시점을 어디와 비교할까?</h2>
      ${checkSelect("check-time","계열 선택",list.map(q=>[route(q),sourceFor(q.key).name+" · "+seriesName(q)]),route(t))}</div>
      <p>${e(seriesName(t))} · ${e(timeBase(t))}</p>
      <p>끝 시점에서 직전 값과 두 기간 전 값을 각각 뺍니다. 보합이 한 번이라도 있으면 역전에서 제외합니다.</p>
      ${t.windows.slice().reverse().map(w=>{
        const pts=w.indices.map(i=>doc(t.key).rows[i]);
        return `<details class="stress timecheck"><summary><span>${fmt(pts[2])}</span><span>직전　${diff(w.short)}</span><span>두 기간 전　${diff(w.long)}</span>${badge(w.status)}</summary>
          <p>${pts.map(r=>period(r)+"　"+e(r.value)+"%").join("<br>")}</p>
          <p>${held(w)?"조사 방식·표본 범위 또는 기간 연속성을 확인할 수 없는 비교는 보류합니다.":w.beyond_rounding?"두 변화 폭 모두 반올림 한계를 넘습니다.":"표시 단위에 따른 반올림 영향을 배제하기 어렵습니다."}</p>
          ${pts.map(r=>evidence(r,t.key,period(r)+" 인용")).join("")}</details>`}).join("")}
      <p class="fine">이웃한 구간은 관측값이 겹칩니다. 월·분기·조사 회차가 다른 자료를 합친 수치는 점검 건수로만 읽으세요.</p></section>`;
  }
  function editionsView() {
    const pairs=report.editions.filter(t=>doc(t.prior)&&doc(t.current));
    if (!pairs.length) return noCheck();
    return pairs.map(t=>{
      const rows=t.windows, flips=rows.filter(reversed);
      const current=doc(t.current).rows, previous=doc(t.prior).rows;
      const subjects=[...new Set(rows.map(w=>w.series))];
      const record=(w)=>current[w.current[0]];
      const jump=w=>{
        const a=record(w);
        const i=revisions().find(r=>r.current===t.current).flips.findIndex(x=>x.series===a.series&&x.start===a.start);
        return "#revision/"+t.current+"/flip/"+i;
      };
      return `<section class="panel"><div class="between"><h2>${e(sourceFor(t.current).name)} · ${editionName[t.prior]} → ${editionName[t.current]}</h2><a href="#revision/${t.current}">판본 비교 →</a></div>
        ${rows.some(w=>!held(w)) ? `${summary(rows)}
          <p>같은 달과 주제의 두 증감 폭이 모두 0.1%p를 넘는 구간을 따로 셌습니다. 아래는 주제별 사후 분해입니다.</p>
          ${subjects.map(s=>{
            const all=rows.filter(w=>w.series===s), strict=all.filter(w=>w.beyond_rounding);
            const items=flips.filter(w=>w.series===s);
            return `<details class="subject"><summary>${e(name(record(all[0])))} · 역전 ${items.length}/${all.length} · 한계 초과 시 ${countWhere(strict,reversed)}/${strict.length}</summary>
              ${items.map(w=>`<a class="reviewlink" href="${jump(w)}">${period(record(w))} → ${period(current[w.current[1]])}　${diff(previous[w.prior[1]].delta_pp)} → ${diff(current[w.current[1]].delta_pp)} · ${w.beyond_rounding?"한계 초과":"반올림 영향 가능"} ↗</a>`).join("")||"역전 없음"}</details>`;
          }).join("")}` : `<p>${t.current==="api-v1"?"직접 API":"한국 Claude.ai"} · ${rows.length}구간 보류. 공통 기간에 4월 부분 표본이 포함되어 판본 간 방향을 판단하지 않습니다.</p>`}</section>`;
    }).join("");
  }
  function unitsView(){
    if(!visible("router")||!report.routing.length) return noCheck();
    const months=fieldEntries.find(x=>x.key==="router").study.groups[0].windows;
    return `<section class="panel"><h2>같은 달에도 단위마다 다르게 움직일까?</h2>
      <p>OpenRouter에서 에이전트형으로 분류한 키의 비중입니다. ${report.routing.length}개 구간 중 <b>${countWhere(report.routing,r=>r.mixed)}개</b>에서 오르는 지표와 내리는 지표가 함께 나왔습니다.</p>
      <p>각 단위의 전체량이 분모입니다. 같은 지표가 바뀐 사례와 구분해서 읽으세요.</p>
      ${report.routing.slice().reverse().map(({index:i,mixed,deltas})=>`<details class="metricchange" ${i===months.length-2?"open":""}>
        <summary>${months[i].time} → ${months[i+1].time}　<span class="verdict ${mixed?"flip":"same"}">${mixed?"방향 혼재":"혼재 없음"}</span></summary>
        <div class="unitgrid">${deltas.map((x,j)=>`<div><b>${e(months[i].rows[j].label)}</b><strong>${diff(Number(x).toFixed(3))}</strong><p>${months[i].rows[j].value}% → ${months[i+1].rows[j].value}%</p></div>`).join("")}</div>
        <p><a href="#field/router/0/${i}">이전 달 근거</a>　<a href="#field/router/0/${i+1}">해당 달 근거</a></p></details>`).join("")}
      <p class="fine">공표된 소수 비율에서 증감을 계산한 뒤 반올림했습니다. 토큰 수, 지출, 키 수, 응답 건수의 차이는 사람 수나 자동화율을 뜻하지 않습니다.</p></section>`;
  }
  function scopesView(){
    return `<section class="panel"><h2>서비스에서 쓸 수 있는 범위</h2>
      <p>2026.12.29 검토 · 표시 필터와 관계없이 여덟 출처의 조건을 보여줍니다. 후보도 공개 전 검토가 필요하며 이 파일은 비공개입니다.</p>
      ${report.sources.map(s=>`<details class="scopeitem"><summary><b>${e(s.name)}</b>
        <span class="verdict ${s.state}">${s.count?policyNames[s.state]:"자료 없음"}</span></summary>
        ${s.rule?`<p>${e(s.rule.basis)}</p><p>${e(s.rule.limits)}</p><p><b>확인할 일</b>　${e(s.rule.next)}</p>
        <p>${s.rule.urls.map((url,i)=>`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">근거 ${i+1} ↗</a>`).join("　　 ")}</p>`:"이용 조건을 검증할 수 없어 보류합니다."}</details>`).join("")}
      <p class="fine">선별 수치의 이용 조건을 검토했습니다. 원문·이미지와 사용자 기록의 재배포는 검토 범위에 포함하지 않았습니다. <a href="#sources">판본·출처 확인 →</a></p></section>`;
  }
  function checkView(section="depend",a,b) {
    const renderers={depend:dependency,sample,time:timing,edition:editionsView,units:unitsView,scope:scopesView};
    return back+`<div class="checks"><h1>조건을 바꿔도 같은 결론일까?</h1>
      ${tabsFor(auditNames,section)}
      ${Object.hasOwn(renderers,section)?renderers[section](a,b):noCheck()}</div>`;
  }
