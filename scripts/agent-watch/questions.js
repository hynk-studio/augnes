(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const data = JSON.parse($("#evidence").textContent);
  const e = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[c]);
  const labels = {
    "Practical Guidance":"실용 조언", "Self-expression":"자기표현", Multimedia:"멀티미디어",
    "Technical help":"기술 지원", "Other/Unknown":"기타·미분류", "Seeking information":"정보 탐색", Writing:"글쓰기",
    "Document Processing & Extraction":"문서 처리·정보 추출", "Business Process & Operations":"업무 절차·운영",
    "Content Creation & Copywriting":"콘텐츠·문안 작성", "Software Development":"소프트웨어 개발",
    "Customer Support & Service Operations":"고객 지원·서비스 운영", "Sales & Revenue Operations":"영업·매출 관리",
    "Data Analysis & Business Intelligence":"데이터 분석·경영 정보", "DevOps & Infrastructure Operations":"개발 환경·인프라 운영",
    "Trust & Safety / Platform Integrity":"신뢰·안전과 플랫폼 관리", "Research & Intelligence":"조사·정보 분석",
    "Hobbies & Lifestyle":"취미·일상", "Education & Learning":"교육·학습", "Other / Unclear":"기타·불분명",
    "Knowledge Retrieval & Enterprise Search":"지식 검색·사내 검색", "Personal AI Assistant":"개인 AI 비서",
    "Compliance & Regulatory":"규정 준수·규제", "Cybersecurity & Threat Detection":"사이버 보안·위협 탐지",
    "Conversation & Meeting Intelligence":"대화·회의 분석", "Companionship & General Conversation":"교류·일상 대화",
    "Existential, Relational, and Emotional Support":"삶·관계·정서 지원"
  };
  const name = p => ({"us-business":"업무에 AI를 쓴 기업", "us-generative":"직원이 생성형 AI를 쓴 기업",
    "kr-chat":"고객 문의 응대", "kr-work":"고객 문의 응대"})[p.series] || labels[p.label] || p.label;
  const provider = key => key.startsWith("census") ? "census" : key.startsWith("signals") ? "openai" : "anthropic";
  const providers = {census:"미국 Census Bureau", openai:"OpenAI", anthropic:"Anthropic"};
  const sections = {
    business: {key:"census-202625", title:"업무에 AI를 쓰는 미국 기업은?", tag:"기업 활용", place:"미국",
      hint:"직원을 둔 미국 기업 중 해당 기간에 AI를 사용했다고 응답한 기업의 비율입니다.",
      base:"직원을 둔 미국 기업", source:"미국 Census Bureau · BTOS", interval:"직전 조사", unit:"조사 기간",
      note:"기업의 업무 활용과 직원의 생성형 AI 활용은 별도 문항입니다. 두 비율 사이에 포함 관계를 가정할 수 없습니다. 표준오차는 각 추정치의 오차이며, 작은 등락의 통계적 의미는 검정하지 않았습니다."},
    personal: {key:"signals-v3", title:"한국에서는 AI에 무엇을 요청할까?", tag:"개인 사용", place:"한국",
      hint:"한국의 ChatGPT 개인용 요금제에서 보낸 전체 메시지를 7개 주제로 나눴습니다.",
      base:"한국 ChatGPT 개인용 전체 메시지", source:"OpenAI · Signals", interval:"전월", unit:"관측 월",
      note:"메시지를 기준으로 한 구성비입니다. 한 사람이 여러 번 요청할 수 있어 사용자 수나 이용률로 환산할 수 없습니다."},
    api: {key:"api-v1", title:"API에는 어떤 일을 가장 많이 맡길까?", tag:"API 업무", place:"전 세계",
      hint:"전 세계 Claude 직접 API 요청 표본에서 20개 공개 주제가 차지하는 비율입니다. Claude Code는 제외됩니다.",
      base:"전 세계 Claude 직접 API 요청 표본", source:"Anthropic · Economic Index", interval:"전월", unit:"관측 월",
      note:"공개 주제의 합계가 100%에 못 미칠 수 있어 발표된 비율을 그대로 사용합니다. 2026년 4월은 일부 기간이고 8월부터 자동 호출 제외 기준이 바뀌었습니다."},
    work: {key:"signals-v3", title:"업무 메시지 중 고객 응대", tag:"업무 관련 메시지", place:"한국",
      base:"한국 ChatGPT 개인용 업무 관련 메시지", source:"OpenAI · Signals", interval:"전분기", unit:"관측 분기"},
    chat: {key:"chat-v1", title:"전체 사용 중 고객 응대", tag:"비업무 포함", place:"한국",
      base:"한국 Claude.ai 전체 사용 표본", source:"Anthropic · Economic Index", interval:"전월", unit:"관측 월"}
  };
  const icons = {
    business:'<path d="M3 21h18M5 21V5l10-2v18M15 9h4v12M9 8h2m-2 4h2m-2 4h2"/>',
    personal:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 6 0 0 1 16 0v1"/>',
    api:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
    support:'<path d="M21 14a4 4 0 0 1-4 4h-6l-6 4v-5a4 4 0 0 1-2-3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4zM7 9h10m-10 4h6"/>',
    revision:'<path d="M3 4v6h6M3 10a9 9 0 1 1 2 8m7-11v6l4 2"/>',
    arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
    filter:'<path d="M3 6h8m4 0h6M3 18h4m4 0h10M3 12h13m4 0h1"/><circle cx="13" cy="6" r="2"/><circle cx="9" cy="18" r="2"/><circle cx="18" cy="12" r="2"/>'
  };
  const icon = id => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</svg>`;
  const skip = new Set();
  const doc = key => skip.has(provider(key)) ? null : data.editions[key];
  const revisions = () => data.revisions.filter(r => doc(r.prior) && doc(r.current));
  function rows(id) {
    const all = doc(sections[id].key)?.rows || [];
    if (id === "work") return all.filter(p => p.series === "kr-work");
    if (id === "personal") return all.filter(p => p.series !== "kr-work");
    return all;
  }
  const dates = list => [...new Set(list.map(p => p.start))].sort();
  const rank = (list, day) => list.filter(p => p.start === day).sort((a,b) =>
    a.series.startsWith("us-") ? a.series.localeCompare(b.series) : Number(b.value) - Number(a.value));
  const series = (list, key) => list.filter(p => p.series === key);
  const short = day => day.slice(5).replace("-",".");
  const ym = day => day.slice(0,7).replace("-",".");
  function period(p) {
    if (p.series.startsWith("us-")) return p.start.replaceAll("-",".") + "–" + (p.start.slice(0,4)===p.end.slice(0,4) ? short(p.end) : p.end.replaceAll("-","."));
    if (p.series === "kr-work") return p.start.slice(0,4)+"년 "+Math.ceil(Number(p.start.slice(5,7))/3)+"분기";
    return ym(p.start);
  }
  function why(p) {
    if (p.reasons.includes("coverage")) return "관측 기간이 불완전합니다.";
    if (p.reasons.includes("nonadjacent")) return "연속한 기간의 값이 없습니다.";
    if (p.reasons.includes("denominator")) return "분모가 달라졌습니다.";
    if (p.series === "kr-chat" && p.start === "2026-10-01") return "10월에 표본 추출 방식이 바뀌었습니다.";
    if (p.series === "kr-chat" && p.start === "2026-09-01") return "9월에 자정을 넘는 대화의 처리 방식이 바뀌었습니다.";
    if (p.series.startsWith("global-")) return "자동 호출 제외 기준이 바뀌었습니다.";
    return "조사 방식이나 항목이 달라졌습니다.";
  }
  function change(p, id, verbose = false) {
    if (p.reasons.length) return `<span class="held">비교 보류</span>${verbose ? `<p class="warning">${why(p)}</p>` : ""}`;
    if (p.delta_pp === null) return '<span class="sub">첫 관측</span>';
    const delta = p.delta_pp.replace("-", "−");
    return `<span class="change">${verbose ? sections[id].interval+" 대비 " : ""}${p.direction === "up" ? "+" : ""}${delta}%p</span>`;
  }
  const value = p => `<strong class="number">${p.value}<small>%</small></strong>`;
  const topic = (id, s) => `<span class="topic"><i>${icon(id)}</i>${s}</span>`;
  const back = '<a class="back" href="#home">← 한눈에</a>';
  const missing = (title, message="자료가 없거나 원본을 확인하지 못했습니다.") =>
    `<div class="empty"><strong>${e(title)}</strong><p>${e(message)}</p><a href="#sources">자료 상태 확인 →</a></div>`;
  function chart(list, chosen, id, compact = false) {
    // One column per date. A break in comparability starts a new segment.
    const points = compact ? list.slice(-9) : list;
    const vals = points.map(p => Number(p.value));
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const w = compact ? 290 : 440, h = compact ? 68 : 134;
    const x = i => 9 + (w-18) * i / Math.max(1, points.length-1);
    const y = i => hi === lo ? h/2 : h-12-(h-24)*(vals[i]-lo)/(hi-lo);
    const parts = [];
    points.forEach((p,i) => {
      if (!i || p.delta_pp === null) parts.push([]);
      parts.at(-1).push(i);
    });
    const lines = parts.filter(a => a.length > 1).map(a => {
      const d = a.map(i => x(i)+","+y(i)).join(" ");
      return `<polygon points="${x(a[0])},${h} ${d} ${x(a.at(-1))},${h}" fill="currentColor" opacity=".075"/>
        <polyline points="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>`;
    }).join("");
    const dots = points.map((p,i) =>
      `<circle cx="${x(i)}" cy="${y(i)}" r="${p===chosen ? 4.5 : 2.6}" fill="${p===chosen ? "currentColor" : "white"}" stroke="currentColor" stroke-width="1.8"><title>${period(p)} · ${p.value}%</title></circle>`).join("");
    const tick = p => id==="business" ? (compact ? short(p.start) : p.start.replaceAll("-",".")) : period(p);
    return `<figure aria-label="${e(name(chosen))} · 구간 최저 ${lo}% · 최고 ${hi}%">
      <svg viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <path d="M0 12H${w}M0 ${h/2}H${w}M0 ${h-12}H${w}" stroke="#d9e2ed" stroke-dasharray="3 4"/>${lines}${dots}</svg>
      <figcaption><span>${tick(points[0])}</span><span>${lo}–${hi}%</span><span>${tick(points.at(-1))}</span></figcaption>
      </figure>`;
  }


  function lead(id) {
    const spec = sections[id], list = rows(id);
    const head = rank(list, dates(list).at(-1))[0];
    if (!head) return "";
    const path = series(list, head.series);
    const clean = path.slice(Math.max(0, path.findLastIndex(p => p.reasons.length)));
    return `<a class="lead panel ${id}" href="#${id}">
      <div class="between">${topic(id, spec.tag+" · "+spec.place)}<span class="date">${period(head)}</span></div>
      <h2>${spec.title}</h2>
      <div class="facts">${value(head)}${change(head,id,true)}</div>
      <div class="desc">${e(name(head))}${id==="business"?"":" · 1위"}</div>
      ${chart(clean,head,id,true)}
      <div class="end"><span>${spec.base}</span>${icon("arrow")}</div></a>`;
  }
  function supportSummary() {
    const items = ["work","chat"].map(id => {
      const p = rows(id).at(-1);
      return !p ? "" : `<div class="supportline"><div><b>${sections[id].base}</b><span>${period(p)}</span></div>
        <strong>${p.value}%</strong>${change(p,id)}</div>`;
    }).join("");
    if (!items) return "";
    return `<a class="panel low support" href="#support">
      <div class="between">${topic("support","고객 응대 · 한국")}${icon("arrow")}</div>
      <h2>고객 문의에 답하는 일은 얼마나 될까?</h2>
      ${items}<p>${rows("chat").length && rows("work").length ? "기간과 분모가 달라 각 자료 안에서만 변화를 읽습니다." : "현재 읽을 수 있는 표본만 표시합니다."}</p></a>`;
  }
  const editionName = {
    "signals-chart":"8월 발표문 차트", "signals-chart-2":"8월 발표문 차트",
    "signals-v3":"Signals v3.0", "chat-june":"6월 공개본", "api-june":"6월 공개본",
    "api-v1":"Economic Index v1.0", "chat-v1":"Economic Index v1.0"
  };
  const revLabel = r => ({"api-v1":"직접 API", "chat-v1":"한국 Claude.ai", "signals-v3":"한국 ChatGPT"})[r.current];
  function revisionSummary() {
    const rev = revisions()[0];
    if (!rev) return "";
    const counts = rev.counts;
    const common = (counts.revised||0)+(counts.metadata||0)+(counts.same||0);
    return `<a class="panel low revision" href="#revision">
      <div class="between">${topic("revision","판본 비교")}${icon("arrow")}</div>
      <h2>이전에 본 숫자가 바뀌었을까?</h2>
      <div class="count"><b>${counts.revised||0}</b> / ${common}건</div>
      <div>${revLabel(rev)} · 두 판본에서 값이 달라진 기록</div>
      <p>${rev.comparable ? `월별 증감 방향이 뒤집힌 ${rev.flips.length}개 구간 보기` : "판본별 관측과 분류 기준 확인"}</p></a>`;
  }
  const fieldEntries = data.studies || [];
  const visibleStudies = () => fieldEntries.filter(x => x.study && !skip.has(x.key));
  /*FIELD*/
  /*CHECKS*/
  /*COMPARE*/
  /*ORIGIN*/
  function home() {
    const active = Object.keys(providers).filter(k => Object.keys(data.editions).some(x => provider(x)===k && doc(x)));
    const absent = Object.values(sections).filter(s => !doc(s.key));
    const fieldCount = visibleStudies().length;
    const hold = absent.length || data.unavailable.length || skip.size || fieldCount < fieldEntries.length;
    const topics = ["business","personal","api"].map(lead).join("");
    return `<div class="intro"><div><h1>AI는 어디에 쓰이고 있을까?</h1>
      <p>${fieldEntries.length ? "개발과 상담 현장, 기업과 개인의 AI 활용을 살펴보세요. 각 수치의 기간과 분모가 다릅니다." : "기업의 활용부터 개인의 질문, API에 맡긴 일까지 각 표본의 변화를 살펴보세요."}</p></div>
      <a class="button" href="#sources">${icon("filter")} 자료 범위 · ${active.length + fieldCount}개 출처</a></div>
      ${hold ? `<div class="alert">${skip.size?"일부 출처를 화면에서 숨겼습니다. ":""}${absent.length?"현재 빠진 관측 · "+absent.map(s=>s.tag).join(", "):data.unavailable.length?"일부 이전 판본을 사용할 수 없습니다.":fieldEntries.some(x=>!x.study)?"일부 현장 자료를 확인할 수 없습니다.":""}
      <a href="#sources">상태 보기 →</a></div>` : ""}
      ${data.review ? reviewStrip() : ""}
      ${fieldCount ? fieldStrip() : ""}
      ${topics ? `<div class="leads">${topics}</div>` : ""}
      <div class="lows">${supportSummary()}${revisionSummary()}</div>
      ${!fieldCount && !topics && !supportSummary() && !revisionSummary() ? missing("현재 표시할 관측이 없습니다.", "자료 범위에서 숨긴 출처를 다시 선택하거나, 검증된 원본으로 화면을 새로 만들어 주세요.") : ""}
      <p class="fine">%p는 두 비율의 차이입니다. 그래프마다 세로축 범위가 다르며, 공표값의 작은 차이에는 표본오차와 반올림이 영향을 줍니다.</p>`;
  }
  function evidence(p, key, caption = "출처 및 인용") {
    const source = doc(key).source;
    const coverage = ({full:"전체 기간", partial:"일부 기간", unknown:"기간 확인 필요"})[p.coverage];
    return `<details class="evidence"><summary>${e(caption)}</summary>
      <div><a target="_blank" rel="noopener noreferrer" href="${e(source.url)}">${e(source.edition)} ↗</a>
      <p>${e(p.label)}<br>${e(p.denominator)}</p>
      <p>${p.start} ~ ${p.end} · ${coverage}${p.published ? " · 발표 "+p.published : ""}<br>
        ${e(p.method)}<br>${e(p.location)}</p>
      <p>${e(source.credit)}</p><b>보관본 인용 번호</b>
      <code>${e(p.citation)}</code><button type="button" class="copy">인용 번호 복사</button>
      <details><summary>원본 SHA-256</summary><code>${e(source.sha256)}</code></details></div></details>`;
  }
  function picker(list, p, id) {
    const choices = dates(list), i = choices.indexOf(p.start);
    return `<div class="picker" data-id="${id}">
      <button type="button" data-step="-1" aria-label="이전 기간" ${!i?"disabled":""}>‹</button>
      <select aria-label="${sections[id].tag} ${sections[id].unit}">
        ${choices.map(d=>`<option value="${d}" ${d===p.start?"selected":""}>${period(list.find(x=>x.start===d))}</option>`).join("")}
      </select>
      <button type="button" data-step="1" aria-label="다음 기간" ${i===choices.length-1?"disabled":""}>›</button></div>`;
  }
  function detailPanel(id, list, p) {
    const spec = sections[id], path = series(list,p.series);
    const prev = path[path.indexOf(p)-1];
    return `<section class="panel focus ${id}" data-reading="${id}">
      <div class="between">${topic(id==="work"||id==="chat"?"support":id,spec.tag)}${picker(path,p,id)}</div>
      <h2>${e(name(p))}</h2><div class="facts">${value(p)}${change(p,id,true)}</div>
      <p>${spec.base}${p.se!==null ? ` · 표준오차 ${p.se}%p` : ""}</p>
      ${chart(path,p,id)}
      <div class="meta"><span>${prev ? period(prev)+" · "+prev.value+"%" : "첫 관측"}</span><b>${period(p)} · ${p.value}%</b></div>
      ${path.some(x=>x.reasons.length) ? '<p class="fine">조건이 바뀐 지점은 선을 끊어 표시했습니다.</p>':""}
      <div class="origin">${spec.source}</div>
      ${evidence(p,spec.key)}
      <details><summary>전체 기간 보기 · ${path.length}건</summary>
      ${path.slice().reverse().map(q => `<button class="timeline" data-id="${id}" data-date="${q.start}" ${q===p?'aria-current="date"':""}>
        <span>${period(q)}</span><b>${q.value}%</b>${change(q,id)}</button>`).join("")}</details></section>`;
  }
  let current = {};
  function detail(id, key, day) {
    const spec = sections[id], list = rows(id);
    if (!list.length) return back + missing(spec.title);
    const group = rank(list,day || dates(list).at(-1));
    const p = key ? group.find(x=>x.series===key) : group[0];
    if (!p) return back + missing("해당 시점에 이 항목이 없습니다.", "주소의 항목과 날짜를 확인하세요.");
    current = {[id]:p};
    const max = Math.max(...group.map(q=>Number(q.value)),1);
    return `${back}<h1>${spec.title}</h1><p class="subtitle">${spec.hint}</p>
      <div class="layout ${id}">${detailPanel(id,list,p)}
      <section class="panel ranks"><h2>${id==="business"?"조사 문항":"주제별 비중"} <small>${period(p)}</small></h2>
      <p>${id==="business"?"처음 공표된 시점부터 문항을 표시합니다.":"항목을 선택하면 해당 주제의 추이와 근거가 열립니다."}</p>
      ${group.map(q=>`<a class="rank" href="#${id}/${q.series}/${q.start}" ${q===p?'aria-current="true"':""}>
        <span>${e(name(q))}<i style="width:${100*Number(q.value)/max}%"></i></span><strong>${q.value}%</strong>${change(q,id)}</a>`).join("")}
      <p>${spec.note}</p></section></div>`;
  }
  function support(work,chat) {
    current = {};
    const panels = ["work","chat"].map((id,i) => {
      const list=rows(id), day=i ? chat : work;
      if (!list.length) return missing(sections[id].title);
      const p = !day || day==="latest" ? list.at(-1) : list.find(x=>x.start===day);
      if (!p) return missing("해당 기간의 고객 응대 자료가 없습니다.");
      current[id]=p;
      return detailPanel(id,list,p);
    });
    return `${back}<h1>한국의 고객 응대 업무는 어떻게 달라졌을까?</h1>
      <p class="subtitle">ChatGPT는 업무 관련 메시지를 분기별로, Claude.ai는 비업무를 포함한 사용 표본을 월별로 집계합니다. 두 수치의 크기를 직접 비교할 수 없습니다.</p>
      <div class="twins">${panels.join("")}</div>`;
  }

  function revision(key, mode, index) {
    const options = revisions(), r = key ? options.find(q=>q.current===key) : options[0];
    if (!r) return back + missing("두 판본을 함께 확인할 수 없습니다.", "같은 자료의 이전판과 현재판이 모두 필요합니다.");
    const c = r.counts;
    const before = doc(r.prior).rows, after = doc(r.current).rows;
    const find = (list,s,d) => list.find(p=>p.series===s && p.start===d);
    const overlap = before.filter(p=>find(after,p.series,p.start));
    const flipped = mode ? mode==="flip" : r.flips.length>0;
    const choices = flipped ? r.flips : overlap;
    const first = flipped ? choices.find(p=>p.start==="2026-02-01" && p.series==="kr-practical") : choices[0];
    const item = index === undefined ? first || choices[0] : /^\d+$/.test(index) && choices[index];
    if (!item) return back + missing("지정한 판본 비교 기록이 없습니다.");
    function tile(k, title) {
      const list = doc(k).rows;
      const a = find(list,item.series,item.start);
      const b = flipped && find(list,item.series,item.following);
      return `<section class="panel edition"><div class="topic">${title} · ${editionName[k]}</div>
        <h2>${e(name(a))}</h2>
        <div class="pair"><div><span>${period(a)}</span>${value(a)}</div>
          ${b ? `${icon("arrow")}<div><span>${period(b)}</span>${value(b)}</div>${change(b,"personal")}` : ""}</div>
        <p>${sections[r.current==="signals-v3"?"personal":r.current==="chat-v1"?"chat":"api"].base}</p>
        ${evidence(a,k,period(a)+" 출처 및 인용") }${b?evidence(b,k,period(b)+" 출처 및 인용"):""}</section>`;
    }
    const totals = [["revised","수치 변경"],["metadata","조건만 변경"],["same","동일"],["new_period","새 기간"],
                    ["backfill","과거 추가"],["new_series","신규 계열"],["absent","미수록"]];
    return `${back}<h1>이전에 본 숫자가 바뀌었을까?</h1>
      <div class="tabs">${options.map(q=>`<a href="#revision/${q.current}" ${r===q?'aria-current="true"':""}>${revLabel(q)}</a>`).join("")}</div>
      <p class="subtitle">${r.current==="signals-v3" ?
        `한국의 7개 주제에서 인접한 두 달의 증감 방향이 ${r.comparable}개 구간 중 <b>${r.flips.length}개</b>에서 바뀌었습니다. 양쪽 증감 폭이 모두 반올림 오차 한계 0.1%p를 넘는 구간은 ${r.beyond_rounding}개입니다.` :
        "서로 같은 달과 분류를 두 판본에서 대조합니다. 방법이 달라지면 같은 수치에도 조건 변경을 표시합니다."}</p>
      <div class="totals">${totals.filter(([k])=>c[k]).map(([k,text])=>`<span>${text} <b>${c[k]}건</b></span>`).join("")}</div>
      <div class="controls">${r.flips.length ? `<div class="tabs"><a href="#revision/${r.current}/flip" ${flipped?'aria-current="true"':""}>방향 역전 ${r.flips.length}</a>
        <a href="#revision/${r.current}/all" ${!flipped?'aria-current="true"':""}>공통 관측 ${overlap.length}</a></div>` : ""}
        <select id="revision-choice" aria-label="비교 기록">${choices.map((q,i)=>{
          const p = find(before,q.series,q.start);
          return `<option value="${r.current}/${flipped?"flip":"all"}/${i}" ${q===item?"selected":""}>${period(p)}${flipped?" → "+ym(q.following):""} · ${e(name(p))}</option>`;
        }).join("")}</select></div>
      <div class="twins revision">${tile(r.prior,"이전판")}${tile(r.current,"현재판")}</div>
      <p class="fine">건수는 관측값 기준입니다. ${r.current==="signals-v3" ? "8월 6일 발표문에 담긴 차트는 2026년 12월 29일에 확보했습니다. 같은 날 다시 받은 파일은 지문이 달랐지만 한국 관측값은 모두 같아 한 판본으로 셌습니다. 발표 당일의 상태는 확인할 수 없습니다. 신규 계열은 고객 응대 1개 항목의 분기별 관측입니다." : "두 판본 사이의 수정은 실제 시점 간 증가나 감소를 의미하지 않습니다."}</p>`;
  }
  function sources() {
    const active = Object.keys(data.editions);
    const cards = Object.entries(providers).map(([id,title])=>{
      const files = active.filter(key=>provider(key)===id);
      return `<section class="panel source"><h2>${title}</h2>
        ${!files.length ? "<p>검증된 자료가 없습니다.</p>" : files.map(k=>{
          const d=data.editions[k], s=d.source;
          return `<details><summary>${e(k)} · ${d.rows.length}건</summary><p><a target="_blank" rel="noopener noreferrer" href="${e(s.url)}">${e(s.edition)} ↗</a></p>
          <p>${e(s.credit)}</p>원본 SHA-256<code>${e(s.sha256)}</code>판본 지문<code>${e(d.digest)}</code></details>`;
        }).join("")}</section>`;
    });
    return `${back}<h1>자료와 범위</h1><p class="subtitle">원본을 확인한 시점에 고정한 비공개 사본입니다. 같은 출처의 다른 시기와 분류가 함께 들어 있어 관측 건수를 합산해 이용자 수로 볼 수 없습니다.</p>
      <section class="panel filters"><h2>표시할 출처</h2>
        <p>선택을 해제하면 해당 출처를 탐색 화면에서만 숨깁니다. 파일 속 원자료와 인용 정보는 그대로 유지됩니다.${fieldEntries.length ? " 다른 출처가 관측한 같은 회사의 도구 사용 기록도 남습니다." : ""}</p>
        <div class="controls">${Object.entries(providers).map(([id,label])=>{
          const present = active.some(k=>provider(k)===id);
          return `<label><input type="checkbox" value="${id}" ${present&&!skip.has(id)?"checked":""} ${!present?"disabled":""}>${label}</label>`;
        }).join("")}${fieldEntries.length ? fieldFilters() : ""}<button id="apply">선택 적용</button><button id="reset">전체 표시</button></div></section>
      ${data.unavailable.length ? `<p class="alert">누락 또는 검증 보류 · ${e(data.unavailable.join(", "))}</p>` : ""}
      <div class="leads">${cards.join("")}</div>
      ${fieldEntries.length ? fieldSources() : ""}
      <section class="notes"><h2>자료 이용과 인용</h2>
      <p>측정 대상과 기간이 같은 경우에만 전기 대비 증감을 표시합니다. 각 관측의 인용 번호에는 판본 지문이 포함됩니다. 보관본에서 원래 값을 확인하려면 이 번호와 해당 원본이 필요합니다.</p>
      <p>자료별 기간과 분류를 선별하고 비중을 백분율로 환산해 한국어로 요약했습니다. 공표값과 분모, 출처, 표본 변경 정보는 이 파일의 <code>#evidence</code>에도 담았습니다.</p>
      <p>U.S. Census Bureau, Business Trends and Outlook Survey · OpenAI Signals (Chatterji 외, 2026), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · Anthropic Economic Index, CC BY.</p>
      <p><a href="https://www.onetcenter.org/license_db.html">O*NET® Database</a>, U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), CC BY 4.0. O*NET® is a trademark of USDOL/ETA. USDOL/ETA has not approved, endorsed, or tested these modifications.</p></section>`;
  }
  let pendingFocus;
  function render() {
    const start = data.origin ? "origin" : data.comparison ? "compare" : "home";
    const [page, a, b, c] = (location.hash.slice(1) || start).split("/");
    const main = $("#content");
    if (page==="content") {main.focus();return;}
    const top = ["business","personal","api"].includes(page);
    main.innerHTML = top ? detail(page,a,b) : page==="support" ? support(a,b) :
      page==="origin" && data.origin ? originView(a,b,c) :
      page==="compare" && data.comparison ? compareView(a,b,c) :
      page==="review" && data.review ? checkView(a,b,c) :
      page==="field" && fieldEntries.length ? fieldView(a,b,c) : page==="revision" ? revision(a,b,c) : page==="sources" ? sources() : home();
    for (const link of document.querySelectorAll("nav a")) {
      if (link.hash==="#"+(top||!page ? "home" : page)) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
    document.title = (main.querySelector("h1")?.textContent || "AI 활용 관측")+" · Agent Watch";
    const target = pendingFocus && main.querySelector(pendingFocus);
    pendingFocus = null;
    if (target && target.matches(".og-tabs a")) {
      target.focus({preventScroll:true});
      if (innerWidth<=970) target.closest(".og-tabs").scrollIntoView({block:"start"});
    } else if (target) {
      target.focus({preventScroll:true});
      const box = target.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight - 160) target.scrollIntoView({block:"center"});
      const panel = target.closest(".focus");
      $("#notice").textContent = panel ? panel.querySelector("h2").textContent+" "+panel.querySelector(".facts").innerText : target.selectedOptions[0].textContent;
    } else {
      main.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }
  function move(id,day) {
    if (current[id].start===day) {
      document.querySelector('[data-reading="'+id+'"] .picker select').focus();
      return;
    }
    pendingFocus = '[data-reading="'+id+'"] .picker select';
    if (id==="work" || id==="chat") {
      location.hash = "support/"+["work","chat"].map(k=>k===id ? day : (current[k]?.start || "latest")).join("/");
    } else location.hash = id+"/"+current[id].series+"/"+day;
  }
  document.addEventListener("change", event => {
    const t = event.target;
    if (t.id==="field-window" || t.matches("select.checkpick")) {
      pendingFocus = "#"+t.id;
      location.hash = t.value;
      return;
    }
    if (t.id==="revision-choice") {
      pendingFocus = "#revision-choice";
      location.hash = "revision/"+t.value;
    }
    if (t.matches(".picker select")) move(t.parentNode.dataset.id,t.value);
  });
  document.addEventListener("click", async event => {
    const topic = event.target.closest(".og-tabs a, .og-impact a");
    if (topic && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      if (topic.hash!==location.hash) pendingFocus = ".og-tabs [aria-current]";
      else $(".og-tabs").scrollIntoView({block:"start"});
    }
    if (event.target.closest(".skip")) {
      event.preventDefault();
      $("#content").focus();
      return;
    }
    const b = event.target.closest("button");
    if (!b) return;
    if (b.dataset.jump) {
      const sel = $("#field-window");
      pendingFocus = "#field-window";
      location.hash = sel.options[sel.selectedIndex+Number(b.dataset.jump)].value;
    }
    if (b.dataset.date) move(b.dataset.id,b.dataset.date);
    if (b.dataset.step) {
      const sel = b.parentNode.querySelector("select");
      move(b.parentNode.dataset.id,sel.options[sel.selectedIndex+Number(b.dataset.step)].value);
    }
    if (b.id==="apply" || b.id==="reset") {
      skip.clear();
      if (b.id==="apply") for (const box of document.querySelectorAll(".filters input:enabled:not(:checked)")) skip.add(box.value);
      location.hash="home";
    }
    if (b.matches(".copy")) {
      const code=b.previousElementSibling;
      try {
        await navigator.clipboard.writeText(code.textContent);
        b.textContent="복사 완료";
      } catch {
        const range=document.createRange();
        range.selectNodeContents(code);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        b.textContent="선택한 번호를 복사하세요";
      }
      $("#notice").textContent=b.textContent;
    }
  });
  window.addEventListener("hashchange",render);
  render();
  $("nav").hidden=false;
})();
