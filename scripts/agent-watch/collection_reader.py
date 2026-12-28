"""Render a private, offline reading from the exact documents returned by collect()."""
from html import escape
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile, ZIP_DEFLATED

import discover
from ledger import new_file
from model import check, encode
import reading_index as index


def link(url, label, attrs=""):
    return f'<a href="{escape(url)}" {attrs}>{escape(label)}</a>'


def external(url, label):
    parts = urlsplit(url)
    check(parts.scheme == "https" and parts.hostname and "@" not in parts.netloc
          and not any(c.isspace() for c in url) and "\\" not in url, "invalid source link")
    return link(url, label + " ↗", 'rel="noreferrer"')


def page(ko, title, alternate, switch, content, home=None):
    lang = "ko" if ko else "en"
    lang_link = link(switch, "English" if ko else "한국어", 'lang="en"' if ko else 'lang="ko"')
    warning = ("비공개 고정 사본 · 이후 정정과 철회는 반영되지 않습니다. 재사용 전에 원자료를 확인하세요."
               if ko else "Private snapshot · Later corrections and withdrawals cannot appear here. Check the source before reuse.")
    entry = link(home, "← 전체 관측" if ko else "← All observations") if home else ""
    css = Path(__file__).with_name("collection-reader.css").read_text(encoding="utf-8")
    return f"""<!doctype html><html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>{escape(title)} · Augnes</title>
<link rel="alternate" type="application/json" href="{escape(alternate)}"><style>{css}</style></head>
<body><main><header><strong>AUGNES　 /　 Agent Watch</strong><nav>{entry}{lang_link}</nav></header>
<p class="warning">{warning}</p>{content}</main></body></html>"""


def periods(c):
    if "months" in c:
        return c["months"]
    if c["sample"]["frequency"] == "quarter":
        return [f"{day[:4]} Q{(int(day[5:7])+2)//3}" for day in c["periods"]]
    return [s + " UTC" for s in c["periods"]]


def measures(c, ko):
    """Label each denominator independently. Only the two topic ratios are selectable."""
    v, s = c["values"], c["sample"]
    pp = "%p" if ko else " pp"

    def row(label, values, delta, digits=3, diff=3):
        return (label, [f"{x:.{digits}f}%" for x in values], f"{delta:+.{diff}f}" + pp)

    if "months" in c:
        n = v["topic_count"]
        return [row("전체 표본" if ko else "Full sample",
                    [x / 100 for x in v["published_bp"]], v["delta_bp"] / 100, 2),
                row(f"공개 {n}개 주제 안에서" if ko else f"Within {n} published topics",
                    v["within_pct"], v["within_delta_pp"]),
                row(f"{n}개 비중 합계" if ko else f"Sum of {n} shares",
                    [x / 100 for x in v["displayed_total_bp"]], v["total_delta_bp"] / 100, 2, 2)]
    if v["unit"] == "percent":
        return [row("한국 개인용 업무 메시지 중" if ko else "Of KR work messages on personal plans",
                    v["observed"], v["delta"])]
    unit = {"transfers": "건", "pageviews": "회"}[v["unit"]] if ko else " " + v["unit"]
    label = ("하루 이체" if s["metric"] == "settlement-count" else "하루 조회") if ko else s["label"]
    return [(label, [f"{x:,}" for x in v["observed"]], f'{v["delta"]:+,}' + unit)]


def name(c, ko):
    label = c["sample"]["label"]
    if not ko:
        return label
    return {"Customer Support & Service Operations": "고객 지원과 서비스 운영",
            "Handling customer inquiries · KR work messages": "한국의 고객 문의 응대",
            "x402 settlement transfers": "x402 결제 이체",
            "Korean Wikipedia · 번역": "한국어 위키백과 ‘번역’ 조회"}.get(label, label)


def filename(c, ko, basis=0):
    stem = c["reading"]["record_sha256"]
    return stem + (".pool" if basis else "") + (".ko" if ko else "") + ".html"


def home(ko):
    return "index.ko.html" if ko else "index.html"


def source_name(c):
    return c["source"].get("series") or (c["sample"]["method"] if c["sample"]["frequency"] == "quarter"
                                          else c["sample"]["taxonomy"])


def overview(entries, missing, ko):
    heading = "관측별 변화" if ko else "Changes by measure"
    cards = []
    for c, _ in entries:
        label, pair, change = measures(c, ko)[0]
        url = "agent-watch/editions/" + filename(c, ko)
        cards.append(f"""<a class="tile" href="{url}"><small>{escape(source_name(c))}</small>
<h2>{escape(name(c, ko))}</h2><div>{' → '.join(periods(c))}</div>
<strong>{' → '.join(pair)}</strong><span>{change}</span><div>{escape(label)}</div></a>""")
    held = ""
    if missing:
        text = "보류된 자료" if ko else "Unavailable sources"
        held = f'<p role="status">{text} · {escape(", ".join(missing))}</p>'
    lead = ("같은 자료 안에서 앞뒤 기간을 비교하세요. 관측마다 단위와 모집단이 다릅니다."
            if ko else "Compare the two periods within each measure. Units and populations vary by source.")
    action = link("public-entry.json", "프로그램 진입점 · JSON" if ko else "Program entry · JSON")
    return page(ko, heading, "agent-watch.json", home(not ko),
                f'<h1>{heading}</h1><p>{lead}</p>{held}<section>{"".join(cards)}</section><footer>{action}</footer>')


def article(c, terms, ko, basis):
    def tr(en, kr):
        return kr if ko else en

    pin, s, src = c["reading"], c["sample"], c["source"]
    title = name(c, ko)
    dates = periods(c)
    measures_here = measures(c, ko)
    label, pair, change = measures_here[basis]
    denominator = c["values"]["within_denominator"] if basis else s["denominator"]
    record = pin["record_sha256"] + ".json"
    toggle = rows = extra = ""
    if "months" in c:
        toggle = '<nav>' + "".join(
            link(filename(c, ko, i), row[0], 'aria-current="page"' if i == basis else "")
            for i, row in enumerate(measures_here[:2])) + '</nav>'
        extra = tr("The second ratio divides the published share by the sum of all published shares.",
                   "공개 주제 안의 비중은 전체 표본에서의 비중을 공개 주제의 비중 합계로 나눠 계산합니다.")
    for i, (key, cells, diff) in enumerate(measures_here):
        marker = ' aria-current="true"' if basis == i else ""
        rows += (f'<tr{marker}><th scope="row">{escape(key)}</th>'
                 f'<td>{cells[0]}</td><td>{cells[1]}</td><td>{diff}</td></tr>')
    if "collection_days" in c["values"]:
        a, b = c["values"]["collection_days"]
        extra = tr(f"Collected on {a} and {b}. Each count covers the preceding UTC day.",
                   f"수집일은 각각 {a}, {b}입니다. 직전 UTC 하루를 집계했습니다.")
    points = "".join(f'<div><small>{day}</small><strong>{value}</strong></div>'
                     for day, value in zip(dates, pair))
    fields = [
        (tr("Observation", "관측 ID"), pin["id"]),
        (tr("Record", "관측 지문"), pin["record_sha256"]),
        (tr("Edition", "판본 지문"), pin["edition_sha256"]),
        (tr("Analysis", "분석 지문"), pin["analysis_sha256"]),
        (tr("Revision", "원자료판"), src["revision"]),
        (tr("Original SHA-256", "원자료 지문"), src["sha256"]),
        (tr("File", "파일"), src["file"]),
        (src["record_unit"], " → ".join(map(str, src["records"]))),
        (tr("Sample", "표본"), s["population"]), (tr("Excludes", "제외"), s["excludes"]),
        (tr("Method", "방법"), s["method"]), (tr("Sampling", "표집"), s["sampling"]),
        (tr("Topic", "주제"), s["topic_id"]), (tr("Recheck", "다시 확인할 사항"), c["recheck"]),
    ]
    if "extract_sha256" in src:
        fields.append((tr("Extract SHA-256", "선별본 지문"), src["extract_sha256"]))
    trace = "".join(f"<dt>{escape(key)}</dt><dd>{escape(str(value))}</dd>" for key, value in fields)
    actions = "".join([link(record, tr("Fixed record", "고정 관측") + " · JSON"),
                       link("../../" + c["changes"][1:], tr("Local notices", "사본의 알림")),
                       link("../../" + c["relations"][1:], tr("References", "참고 근거"))])
    credits = external(src["original"], tr("Original", "원자료")) + external(terms["license_url"], terms["license"])
    interpretation = ""
    if ko:
        interpretation = {
            "Handling customer inquiries · KR work messages":
                "국가 기준으로 집계한 개인용 플랜의 업무 메시지입니다. 작성 언어나 이용자 수는 알 수 없습니다.",
            "x402 settlement transfers":
                "관측된 이체 건수로 자율 에이전트 구매자 수나 구매한 업무를 알 수 없습니다.",
            "Korean Wikipedia · 번역":
                "사용자 요청으로 분류된 문서 조회수입니다. 고유 방문자 수와 다르며 미탐지 자동 요청이 섞일 수 있습니다.",
            "Customer Support & Service Operations":
                "Claude Code를 제외한 직접 API 요청·응답 표본입니다. 두 계산은 같은 표본을 쓰며 실제 요청량은 알 수 없습니다.",
        }.get(s["label"], "")
    content = f"""<article data-record="{pin['record_sha256']}" data-basis="{basis}">
<small>{escape(source_name(c))}　 /　{tr("Revision", "판본")} {c['revision']}</small>
<h1>{escape(title)}</h1>{toggle}<div class="panel"><b>{escape(label)}</b><div class="figures">
{points}<div><small>{tr("Change", "증감")}</small><strong>{change}</strong></div></div></div>
<p>{extra}</p><p>{interpretation}</p><div class="table" tabindex="0" role="region" aria-label="{escape(title)}">
<table><thead><tr><th>{tr("Measure", "기준")}</th><th>{dates[0]}</th><th>{dates[1]}</th>
<th>{tr("Change", "증감")}</th></tr></thead><tbody>{rows}</tbody></table></div>
<p lang="en">{escape(s["unit"])} · {escape(denominator)}</p><p lang="en">{escape(c['limits'])}</p>
<h2>{tr("Cite and verify", "인용과 검증")}</h2>
<p>{tr("Provider revision history is unknown.", "공급자의 후속 정정 여부는 알 수 없습니다.")}</p>
<nav>{actions}</nav><details><summary>{tr("Source rows and identifiers", "근거 행과 지문")}</summary>
<dl>{trace}</dl></details><footer><p lang="en">{escape(terms['attribution'])}</p>
<p lang="en">{escape(terms['changes'])}</p><nav>{credits}</nav></footer></article>"""
    return page(ko, title, record, filename(c, not ko, basis), content, home="../../" + home(ko))


def write_bundle(collection, target):
    """Called on the in-memory result of a trusted host collection, never on supplied HTML or paths."""
    from multi_source import response
    docs = collection["documents"]
    get = lambda path: response(collection, path)
    directory = docs[index.INDEX]
    entries = []
    paths = {index.ENTRY, index.INDEX}
    for item in directory["discovery"]["observations"]:
        c = discover.find(get, index.ENTRY, item["topic_id"])
        notice = discover.poll(get, c)
        check(notice["coverage"]["scope"] == "frozen_snapshot" and not notice["replaced"]
              and notice["state"] == "available", "unverified snapshot")
        relation = docs[c["relations"]]
        check(relation["reading"] == c["reading"], "inconsistent references")
        check(c["href"] == "/agent-watch/editions/" + c["reading"]["record_sha256"] + ".json"
              and index.LOCATOR.fullmatch(item["href"]), "inconsistent address")
        paths.update([item["href"], c["href"], c["changes"], c["relations"]])
        entries.append((c, item["terms"]))
    check(len(paths) == 2 + 4 * len(entries) and paths == docs.keys(), "unexpected documents")
    with new_file(target) as temporary, ZipFile(temporary, "w", compression=ZIP_DEFLATED) as archive:
        for path in sorted(paths):
            archive.writestr(path[1:], encode(docs[path]))
        for ko in (False, True):
            archive.writestr(home(ko), overview(entries, directory["unavailable"], ko))
            for c, terms in entries:
                for basis in range(2 if "months" in c else 1):
                    address = "agent-watch/editions/" + filename(c, ko, basis)
                    archive.writestr(address, article(c, terms, ko, basis))
