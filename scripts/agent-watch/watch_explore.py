"""Build a self-contained Korean research view from reviewed local editions."""
import argparse
from decimal import Decimal
from html import escape
from pathlib import Path

from model import encode
from study_packs import disclosures, studies
from vintage_archive import Archive, reference
from vintage_read import difference, trend
from watch_checks import review, static_review

HERE = Path(__file__).resolve().parent
# Alternative captures are one logical slot. Resolve each citation against its own key.
SLOTS = (("census-202625",), ("signals-v3",), ("api-v1",), ("chat-v1",),
         ("signals-chart", "signals-chart-2"), ("api-june",), ("chat-june",))
PAIRS = (("signals-chart", "signals-v3"), ("api-june", "api-v1"), ("chat-june", "chat-v1"))


def _edition(doc):
    rows, previous = [], {}
    for p in doc["snapshot"]["rows"]:
        series = p["series"]
        move = dict(direction=None, delta_pp=None, reasons=[])
        if series in previous:
            result = trend(doc, series, previous[series], p["start"])
            move = {k: result[k] for k in move}
        rows.append(dict(p, citation=reference(doc, p), **move))
        previous[series] = p["start"]
    return dict(source=doc["snapshot"]["source"], digest=doc["digest"], rows=rows)


def _revision(earlier, later, editions, before, after):
    counts = difference(before, after)["counts"]
    old = editions[earlier]["rows"]
    current = {(r["series"], r["start"]): r for r in editions[later]["rows"]}
    flips, comparable, robust = [], 0, 0
    # The published Korean topics have one decimal in percentage points.
    # Each adjacent difference can move by up to 0.1 pp under rounding.
    if later == "signals-v3":
        for a, b in zip(old, old[1:]):
            key = b["series"]
            x, y = current.get((key, a["start"])), current.get((key, b["start"]))
            if (a["series"] != key or not x or not y or b["delta_pp"] is None
                    or y["delta_pp"] is None or x["end"] != a["end"] or y["end"] != b["end"]
                    or x["denominator"] != a["denominator"] or y["label"] != b["label"]):
                continue
            comparable += 1
            left, right = Decimal(b["delta_pp"]), Decimal(y["delta_pp"])
            if left * right < 0:
                robust += min(abs(left), abs(right)) > Decimal("0.1")
                flips.append(dict(series=key, start=a["start"], following=b["start"]))
    return dict(prior=earlier, current=later, counts=counts, comparable=comparable,
                flips=flips, beyond_rounding=robust)


def project(archive, field_dir=None):
    """Verify each available original once. A failed release cannot replace another."""
    docs, selected, missing = {}, {}, []
    for keys in SLOTS:
        for name in keys:
            try:
                docs[name] = archive.read(name)
            except (ValueError, OSError, KeyError, TypeError, AttributeError, OverflowError, RecursionError):
                continue
            selected[keys[0]] = name
            break
        else:
            missing.append(keys[0])
    editions = {k: _edition(doc) for k, doc in docs.items()}
    revisions = [_revision(selected[a], b, editions, docs[selected[a]], docs[b])
                 for a, b in PAIRS if a in selected and b in selected]
    result = dict(schema="agent-watch.questions.1", editions=editions, unavailable=missing,
                  revisions=revisions)
    if field_dir is not None:
        result.update(schema="agent-watch.questions.2", studies=studies(field_dir))
    return result


def _static(data):
    """Native HTML disclosure for readers without JavaScript."""
    if "origin" in data:
        origin = data["origin"]
        n = origin["cases"]["none/direct"]["counts"]
        yield ('<section class="panel"><h2>출처와 관측</h2>'
               f'<p>질문 {n["questions"]}개 · 데이터셋 {n["datasets"]}개 · 확인된 원 측정 주체 '
               f'{n["owners"]}곳 · 같은 질문의 독립 재확인 {n["independent"]}개</p>'
               '<p>관련 기업의 발표를 추가했습니다. 분모와 관측 기간을 함께 확인하세요.</p>')
        for item in origin["evidence"].values():
            yield (f'<details><summary>{escape(item["publisher"])} · {escape(item["label"])}</summary>'
                   f'<p>{escape(item["denominator"])}</p>')
            for row in item["rows"]:
                yield (f'<p>{escape(row["period"])} · {escape(row["value"])} '
                       f'<a href="{escape(row["url"])}">원문</a></p>')
            yield f'<p>{escape(item["limits"])}</p></details>'
        yield '</section>'
    if "comparison" in data:
        c = data["comparison"]
        d = c["dev"]["diagnostics"]
        yield ('<section class="panel"><h2>출처 대조</h2>'
               f'<p>공개 개발 · AgentLogs의 Copilot PR 중 {d["overlap_pct_of_logs"]}%가 AIDev와 겹칩니다. '
               f'공통 저장소를 제외하면 {d["repo_residual_same_direction"]}개 구간에서만 방향이 같습니다.</p>'
               f'<p>한국 기업 · NIA 공표값과 재인용 자료가 {c["kr"]["summary"]["match"]}건 일치합니다. '
               'KOSIS 원표 대조는 보류했습니다.</p><p>고객 지원 · Klarna의 12개월 AI 처리 비율은 '
               + " · ".join(f'{r["end"]} 기준 {r["pct"]}%' for r in c["support"]["rows"])
               + '입니다. 기간이 겹쳐 월별 방향은 보류합니다.</p>'
               '<p>출처별 대조와 분리 결과는 자바스크립트를 켜고 확인하세요.</p>'
               f'<details><summary>AgentLogs 이용 조건</summary><pre class="cx-license">{escape(c["notice"])}</pre></details></section>')
    yield ('<h1>AI는 어디에 쓰이고 있을까?</h1>'
           '<p class="subtitle">기업 활용과 개인 메시지, API 요청을 서로 다른 표본에서 관측했습니다. '
           '아래 보관 기록에서 원문과 인용 번호를 확인하세요.</p><div class="leads">')
    for key, title, base, include in (
        ("census-202625", "업무에 AI를 쓴 기업", "직원을 둔 미국 기업", lambda p: p["series"] == "us-business"),
        ("signals-v3", "개인 사용 · 가장 많은 주제", "한국 ChatGPT 개인용 전체 메시지", lambda p: p["series"] != "kr-work"),
        ("api-v1", "API 업무 · 가장 많은 주제", "전 세계 Claude 직접 API 요청 표본", lambda p: True),
        ("signals-v3", "고객 응대 · 업무 관련", "한국 ChatGPT 업무 관련 메시지", lambda p: p["series"] == "kr-work"),
        ("chat-v1", "고객 응대 · 비업무 포함", "한국 Claude.ai 전체 사용 표본", lambda p: True),
    ):
        if key not in data["editions"]:
            continue
        points = [p for p in data["editions"][key]["rows"] if include(p)]
        if not points:
            continue
        p = max(points, key=lambda r: (r["start"], Decimal(r["value"])))
        yield (f'<article class="panel"><h2>{title}</h2><p>{p["start"]} ~ {p["end"]}</p>'
               f'<strong class="number">{p["value"]}%</strong><p>{escape(p["label"])}</p>'
               f'<p>{base}</p></article>')
    yield '</div>'
    if "review" in data:
        yield from static_review(data["review"])
    if "studies" in data:
        yield from disclosures(data["studies"])
    yield '<h2 class="archive-title">보관 기록</h2>'
    if data["unavailable"]:
        yield '<p>읽을 수 없는 판본 · ' + escape(", ".join(data["unavailable"])) + '</p>'
    for key, doc in data["editions"].items():
        s = doc["source"]
        yield (f'<details><summary>{escape(s["edition"])} · {len(doc["rows"])}건</summary>'
               f'<p><a href="{escape(s["url"])}">원문</a> · {escape(s["credit"])}</p>'
               f'<code>{escape(s["sha256"])}</code>')
        for p in sorted(doc["rows"], key=lambda r: r["start"], reverse=True):
            delta = "비교 보류" if p["reasons"] else (p["delta_pp"] or "")
            se = "" if p["se"] is None else " · 표준오차 " + p["se"] + "%p"
            pub = "" if not p["published"] else " · 발표 " + p["published"]
            if p["delta_pp"] is not None:
                delta += "%p"
            yield (f'<details><summary>{escape(p["label"])} · {p["start"]} ~ {p["end"]} · '
                   f'{p["value"]}% {delta}</summary><p>{escape(p["denominator"] + se + pub)}</p>'
                   f'<p>{escape(p["method"])} · {escape(p["coverage"])} · {escape(p["location"])}</p>'
                   f'<code>{escape(p["citation"])}</code></details>')
        yield '</details>'
    for r in data["revisions"]:
        yield (f'<p>{escape(r["prior"])} → {escape(r["current"])} · '
               f'기존 값 변경 {r["counts"].get("revised", 0)}건 · '
               f'새 기간 {r["counts"].get("new_period", 0)}건</p>')


def render(data):
    page = (HERE / "questions.html").read_text(encoding="utf-8")
    style = (HERE / "questions.css").read_text(encoding="utf-8")
    script = (HERE / "questions.js").read_text(encoding="utf-8")
    if "studies" in data:
        style += (HERE / "field.css").read_text(encoding="utf-8")
        script = script.replace("/*FIELD*/", (HERE / "field.js").read_text(encoding="utf-8"))
        page = page.replace("<!--FIELD-->", '<a href="#field">현장 자료</a>')
    if "review" in data:
        style += (HERE / "checks.css").read_text(encoding="utf-8")
        script = script.replace("/*CHECKS*/", (HERE / "checks.js").read_text(encoding="utf-8"))
        page = page.replace('</nav>', '<a href="#review">검증</a></nav>')
    if "comparison" in data:
        style += (HERE / "comparison.css").read_text(encoding="utf-8")
        script = script.replace("/*COMPARE*/", (HERE / "comparison.js").read_text(encoding="utf-8"))
        page = (page.replace('href="#home" aria-label=', 'href="#compare" aria-label=')
                .replace('href="#home">처음', 'href="#compare">처음')
                .replace('<a href="#home">한눈에', '<a href="#compare">대조</a><a href="#home">한눈에')
                .replace('>고객 응대</a>', '>응대</a>').replace('>판본 비교</a>', '>판본</a>')
                .replace('>현장 자료</a>', '>현장</a>').replace('>자료와 범위</a>', '>출처</a>'))
    if "origin" in data:
        style += (HERE / "origins.css").read_text(encoding="utf-8")
        script = script.replace("/*ORIGIN*/", (HERE / "origins.js").read_text(encoding="utf-8"))
        page = (page.replace('href="#compare" aria-label=', 'href="#origin" aria-label=')
                .replace('href="#compare">처음', 'href="#origin">처음')
                .replace('<a href="#compare">대조', '<a href="#origin">근거</a><a href="#compare">대조'))
    return (page.replace("/*STYLE*/", style).replace("/*CLIENT*/", script)
            .replace("<!--STATIC-->", "".join(_static(data)))
            .replace("<!--EVIDENCE-->", encode(data).replace("<", r"\u003c")))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--studies", type=Path, help="private directory of pinned field selections")
    parser.add_argument("--json", action="store_true", help="write the embedded evidence only")
    parser.add_argument("--review", type=Path, help="private directory of pinned review files")
    parser.add_argument("--scope-only", action="store_true", help="emit a private review inventory without observations")
    args = parser.parse_args()
    if args.scope_only and not args.review:
        parser.error("--scope-only requires --review")
    if not args.archive.is_dir():
        parser.error("expected an existing private archive directory")
    data = project(Archive(args.archive), args.studies)
    if args.review:
        data.update(schema="agent-watch.questions.3", review=review(data, args.review))
    if args.scope_only:
        print(encode(dict(schema="agent-watch.scope.1", approved_for_release=False,
                          sources=data["review"]["sources"])))
    else:
        print(encode(data) if args.json else render(data))


if __name__ == "__main__":
    main()
