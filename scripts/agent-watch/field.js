// Embedded in the local reader only when a field directory is supplied.
  function fieldStrip() {
    return `<section aria-label="현장 자료" class="studystrip">${visibleStudies().map(({key, study:s}) =>
      `<a href="#field/${key}" class="tile ${key}">
        <span class="between"><b>${e(s.tag)}</b>${icon("arrow")}</span>
        <span class="tiletitle">${e(s.title)}</span><strong>${e(s.headline)}</strong>
        <span class="tiledate">${e(s.period)}</span><span>${e(s.caption)}</span></a>`).join("")}</section>`;
  }
  function fieldFilters() {
    return fieldEntries.map(({key, name:title, study}) =>
      `<label><input type="checkbox" value="${key}" ${study && !skip.has(key) ? "checked" : ""} ${study ? "" : "disabled"}>${e(title)}</label>`).join("");
  }
  function sourceLink(s) {
    return `<a href="${e(s.url)}" target="_blank" rel="noopener noreferrer">${e(s.title)} ↗</a>`;
  }
  function fieldSources() {
    return `<section class="panel fieldsrc"><h2>현장 자료의 출처</h2>
      <p>관측 기간은 자료마다 다릅니다. 인용 번호로 검산 자료에 담긴 선별값을 다시 찾을 수 있습니다.</p>
      ${fieldEntries.map(({key, name:title, study:s})=>!s ? `<p>${e(title)} · 누락 또는 검증 보류</p>` :
        `<details><summary>${e(title)} · ${e(s.period)}</summary><p>${e(s.credit)}</p>
        ${s.sources.map(src=>`<p>${sourceLink(src)}</p>${e(src.scope)} SHA-256<code>${e(src.sha256)}</code>`).join("")}
        선별 자료 SHA-256<code>${s.digest}</code>${skip.has(key)?"표시 해제됨":`<a href="#field/${key}">관측 보기 →</a>`}</details>`).join("")}</section>`;
  }
  function fieldRow(r, source) {
    const display = e(r.value.replace("-", "−") + r.unit);
    const move = r.prior_pct ? `<span class="motion">${e(r.prior_pct)}% → ${e(r.current_pct)}%</span>` : "";
    const track = r.unit==="%" ? `<span class="track"><i style="width:${Number(r.value)}%"></i></span>` : "";
    return `<details class="fieldrow">
      <summary><span class="reading">
        <span class="rowhead"><b>${e(r.label)}</b>${move}<strong>${display}</strong></span>
        ${track}<span class="sample">${e(r.detail)}</span>
      </span></summary>
      <div class="fieldref">${sourceLink(source)}
        <p>${e(r.locator)}</p><code>${e(r.citation)}</code><button class="copy" type="button">인용 번호 복사</button>
      </div></details>`;
  }
  function fieldView(key, group, windowId) {
    const choices = visibleStudies();
    const entry = key ? choices.find(x=>x.key===key) : choices[0];
    if (!entry) return back+missing("해당 현장 자료를 표시할 수 없습니다.","출처의 선택 상태와 검증한 파일을 확인하세요.");
    const s = entry.study;
    const i = group===undefined ? 0 : /^\d+$/.test(group) ? Number(group) : -1;
    const g = s.groups[i];
    if (!g) return back+missing("해당 지표가 없습니다.");
    const j = windowId===undefined ? (g.default ?? g.windows.length-1) : /^\d+$/.test(windowId) ? Number(windowId) : -1;
    const w = g.windows[j];
    if (!w) return back+missing("해당 관측 기간이 없습니다.");
    const source=s.sources[w.source];
    const select = w0=>`<option value="#field/${s.id}/${i}/${g.windows.indexOf(w0)}" ${w===w0?"selected":""}>${e(w0.time)}</option>`;
    const controls = g.windows.length===1 ? `<b class="date">${e(w.time)}</b>` :
      `<div class="picker">
        <button type="button" aria-label="이전 선택" data-jump="-1" ${j===0?"disabled":""}>‹</button>
        <select id="field-window" aria-label="기간 또는 표본">${g.windows.map(select).join("")}</select>
        <button type="button" aria-label="다음 선택" data-jump="1" ${j+1===g.windows.length?"disabled":""}>›</button>
      </div>`;
    const link = (k,label,active)=>`<a href="#field/${k}" ${active?'aria-current="true"':""}>${e(label)}</a>`;
    return `${back}
      <div class="tabs areas" aria-label="현장 자료 선택">${choices.map(x=>link(x.key,x.study.tag,x===entry)).join("")}</div>
      <div class="study ${s.id}">
        <h1>${e(g.question)}</h1><p class="subtitle">${e(g.base)}</p>
        <div class="studygrid">
          <section class="panel measures">
            <div class="between">${s.groups.length===1 ? `<h2>${e(g.title)}</h2>` :
              `<div class="tabs">${s.groups.map((set,n)=>link(s.id+"/"+n,set.title,n===i)).join("")}</div>`}${controls}</div>
            <p class="rowtip">항목을 열면 원문 위치와 인용 번호가 나옵니다.</p>
            ${w.rows.map(r=>fieldRow(r,source)).join("")}
          </section>
          <aside>
            <div class="panel brief"><h2>해석할 때</h2><p>${e(g.note)}</p></div>
            <div class="panel attribution"><h2>${e(entry.name)}</h2>
              <p>${e(s.credit)}</p><p>${sourceLink(source)}</p>
              ${source.published ? `<p>발행 · ${e(source.published)}</p>` : ""}
              ${source.posted ? `<p>게시 · ${e(source.posted)}</p>` : ""}
              ${s.id==="qje"? `<p>${sourceLink(s.sources[1])}</p>` : ""}
              <details><summary>자료 지문 확인</summary>${e(source.scope)} SHA-256<code>${source.sha256}</code>
              선별 자료 SHA-256<code>${s.digest}</code></details></div>
          </aside>
        </div>
      </div>`;
  }
