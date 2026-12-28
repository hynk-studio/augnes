"""Render approved projections. Shell assets and frozen downloads are private fixtures."""
from html import escape
import json
from pathlib import Path

import observation
from catalog import PATHS
from editions import token
from model import check

HERE = Path(__file__).parent
NAMES = dict(overview="Overview", article="Article", evidence="Evidence", news="News Watch")


def pct(n, digits=2):
    return f"{n:.{digits}f}%"


def change(n):
    places = 3 if 0 < abs(n) < .01 else 2
    return f"{n:+.{places}f}".replace("-", "−") if n else "0.00"


def outside(url, label):
    return f'<a href="{escape(url)}" rel="noreferrer" target="_blank">{escape(label)} <svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 14L14 2M4 2h10v10"/></svg></a>'


def tile(topic, basis, scale, start, end):
    a, b, delta = values(topic, basis != "Full sample")
    side = "down" if delta < 0 else "up"
    return f"""<div class="aw-tile {side}"><span>{basis}</span>
      <strong>{change(delta)} pp</strong>
      <span class="aw-from">{pct(a)} → {pct(b)}</span>
      {bar(delta, scale)}<small>{start} → {end}</small></div>"""


def values(topic, scaled):
    if scaled:
        return *topic["within_pct"], topic["within_delta_pp"]
    return *(n / 100 for n in topic["published_bp"]), topic["delta_bp"] / 100


def bar(delta, maximum):
    side = "down" if delta < 0 else "up"
    return (f'<i class="{side}" aria-hidden="true">'
            f'<b style="width:{50 * abs(delta) / maximum:.4f}%"></b></i>')


def row(topic, maximum, url, months):
    label = escape(topic["label"])
    mark = ""
    if topic["reverses"]:
        mark = "Reverses" if topic["survives_rounding"] else "Rounding sensitive"
    note = (f'<a href="{url}">Read the related article →</a>' if topic["featured"] else "")
    readings, comparisons, descriptions = [], [], []
    for scaled, basis in enumerate(("Full sample", "All topics")):
        a, b, delta = values(topic, scaled)
        digits = 4 if 0 < abs(delta) < .01 else 2
        early, late = pct(a, digits), pct(b, digits)
        hidden = " hidden" if scaled else ""
        side = "down" if delta < 0 else "up"
        desc = (f"{label}, {basis}, {months[0]} {early}, {months[1]} {late}, "
                f"change {change(delta)} percentage points. {mark}")
        descriptions.append(desc)
        readings.append(f"""<span class="aw-read" data-mode="{scaled}" data-name="{desc}"{hidden}>
            <span>{early}</span><span>{late}</span><span class="aw-delta {side}">
            {bar(delta, maximum)}{change(delta)}</span></span>""")
        comparisons.append(f'<div><strong>{basis}</strong> {early} → {late} ({change(delta)} pp)</div>')
    return f"""<details class="aw-row" data-flip="{int(topic['reverses'])}">
      <summary aria-label="{descriptions[0]}"><span class="aw-label"><span>{label}</span>
      {f'<small>{mark}</small>' if mark else ''}</span>{''.join(readings)}</summary>
      <div class="aw-inner">{''.join(comparisons)}{note}</div></details>"""


def overview(pages, urls):
    data = pages["overview"]["data"]
    topics = data["topics"]
    primary = next(t for t in topics if t["featured"])
    total = len(topics)
    flips = sum(t["reverses"] for t in topics)
    robust = sum(t["survives_rounding"] for t in topics)
    start, end = data["months"]
    a, b = data["displayed_total_bp"]
    scale = max(.01, max(abs(values(t, mode)[2]) for t in topics for mode in (True, False)))
    scale_pair = max(.01, *(abs(values(primary, i)[2]) for i in (0, 1)))
    title = pages["article"]["data"]["claims"][0]
    rows = "".join(row(t, scale, urls["article"], data["months"]) for t in topics)
    return f"""<div class="aw-hero">
      <div class="aw-lead"><span class="aw-kicker">In focus　/　{escape(primary["label"])}</span>
      <h1>{escape(title.get('title', primary['label']))}</h1></div>
      <div class="aw-pair">{tile(primary,'Full sample',scale_pair,start,end)}
      {tile(primary, f'All {total} topics',scale_pair,start,end)}</div>
      <div class="aw-guide"><p>The second measure uses the sum of {total} shares ({pct(a / 100)} → {pct(b / 100)}). Request counts are unknown.</p>
      <div class="aw-actions"><a href="{urls['article']}">Read article →</a>
      <a href="{urls['evidence']}">Check the math</a></div></div>
    </div>
    <section aria-label="Monthly changes" class="aw-list">
    <h2>Compare topics</h2>
    <p>{flips} of {total} topics change direction when the denominator changes.
    {robust} of those reversals survive a rounding check.</p>
    <div class="aw-tools" hidden>
      <div role="group" aria-label="Choose denominator" class="aw-toggle">
      <button type="button" aria-pressed="true" data-basis="0">Full sample</button>
      <button type="button" aria-pressed="false" data-basis="1">All {total} topics</button></div>
      <label><input type="search" placeholder="Search topics" aria-label="Find a topic" id="aw-search"></label>
      <label><input type="checkbox" id="aw-flips"> Reversals only</label>
      <button type="button" id="aw-reset">Clear</button>
      <output id="aw-count" aria-live="polite">{total} of {total}</output>
    </div>
    <p class="aw-fine"><b id="aw-basis">Full sample</b> · Filtering keeps the denominator fixed.
      Change is in percentage points (pp). Open a row to see both measures.</p>
    <div class="aw-head" aria-hidden="true"><span>Topic</span><span>{start}</span><span>{end}</span><span>Change</span></div>
    {rows}
    <p id="aw-empty" hidden>No matching topics. Clear the filters to see all topics.</p>
    <p class="aw-fine">Rows stay in order of the later full-sample share. Figures are rounded for display.</p>
    <a href="{urls['evidence']}">Inspect the source and methods →</a></section>"""


def article(data, urls):
    parts = []
    for i, claim in enumerate(data["claims"]):
        title = escape(claim.get("title", claim["id"]))
        h = "h1" if not i else "h2"
        parts.append(f"""<{h}>{title}</{h}><p class="aw-copy">{escape(claim["statement"])}</p>
            <p>{escape(claim["unit"])}</p><aside>{escape(claim["limit"])}</aside>""")
    news_link = f'<a href="{urls["news"]}">Related records in News Watch →</a>' if "news" in urls else ""
    return f"""<article class="aw-sheet">{''.join(parts)}<h2>Next check</h2>
      <p>{escape(data["claims"][0]["next"])}</p>
      <div class="aw-related"><a href="{urls['evidence']}">Trace the figures →</a>
      {news_link}</div></article>"""


def evidence(data, urls):
    docs = data["sources"]
    news_link = f'<a href="{urls["news"]}">Check the related news →</a>' if "news" in urls else ""
    a, b = data["published_bp"]
    x, y = data["displayed_total_bp"]
    more = "".join(f'<p><b>{escape(row["label"])}</b> · {escape(row["denominator"])}<br>'
                   + " → ".join(pct(v / 100) for v in row["values_bp"]) + "</p>"
                   for row in data["supporting"])
    return f"""<div class="aw-sheet"><h1>Behind the comparison</h1>
    <p class="aw-copy">Unit of observation · {escape(data['unit'])}. The publisher reports a share of the full sample.
      Our second calculation asks how much of the sum across {data['count']} displayed topics
      belongs to <strong>{escape(data["label"])}</strong>.</p>
    <div class="aw-math"><div><small>{data["months"][0]}</small><b>{a / 100:.2f} ÷ {x / 100:.2f}</b>
      <strong>{pct(100 * a / x)}</strong></div>
    <div><small>{data["months"][1]}</small><b>{b / 100:.2f} ÷ {y / 100:.2f}</b>
      <strong>{pct(100 * b / y)}</strong></div></div>
    <p>Multiply each ratio by 100 to express it as a percentage. A different denominator can change the direction of a comparison.</p>
    <aside>{escape(data["rounding"])} Neither measure gives the number of requests.</aside>
    {('<h2>Other figures in the article</h2>' + more) if more else ''}
    <h2>Source record</h2><p>{escape(docs["attribution"])}</p>
    <div class="aw-related">{outside(docs["release"], "Release note")}
    {outside(docs["definitions"], "Data dictionary")}
    {outside(docs["original"], f'Original data · {docs["bytes"] / 1e6:g} MB')}</div>
    <details class="aw-trace"><summary>File and topic identifiers</summary>
      <p>Topic <code>{escape(data["topic"])}</code></p>
      <p>Revision <code>{escape(docs["revision"])}</code></p>
      <p>SHA-256 <code>{docs["sha256"]}</code></p></details>
    {news_link}</div>"""


def news(data, urls, single):
    node = data["context"]
    item = data["observation"]
    jump = (outside(node["url"], "Research source") if single else
            f'<a href="{node["html"]}">Open this event in AI history →</a>')
    return f"""<div class="aw-sheet"><h1>Related News Watch records</h1>
      <div class="aw-event"><span class="aw-kicker">Source release · private baseline</span>
      <h2>What the release records</h2><p>{escape(item["fact"])}</p>
      <p>This extract is in the private rehearsal. It has no published graph entry.</p>
      {outside(item["url"], "Publisher announcement")}</div>
      <div class="aw-event"><span class="aw-kicker">Methods · {node["date"]} · {escape(node["source"])}</span>
      <h2>{escape(node["title"])}</h2><p>{escape(node["summary"])}</p>
      <aside>{escape(node["explanation"])}</aside>{jump}</div>
      <a href="{urls["article"]}">Return to the article →</a></div>"""


def edition_bar(c, current):
    checked = (f' · Source checked {c["source_checked"]}' if "source_checked" in c else "")
    state = "Local review" if current else "Fixed copy"
    title = f'{state} · Edition {c["revision"]}'
    note = "Rechecked on return to this tab." if current else "This copy cannot receive corrections or withdrawals."
    changes = ""
    if c.get("action") == "correct":
        title = f'{state} · Edited v{c["revision"]}'
        fields = ", ".join(c["changed_fields"]).replace("_", " ") or "source review"
        changes = f'<p>Replaces edition {c["replaces"]}. This simulated edit changed {escape(fields)}.</p>'
    outlook = {"hold": "Next comparison on hold. These earlier months are unchanged.",
               "ready": "Next comparison awaits editorial review."}.get(c.get("next_comparison"), "")
    return f"""<div class="aw-meta"><div><strong>{' → '.join(c['months'])}</strong>
    <span>{escape(c['series'])} · {escape(c['scope']).replace('-', '‑')}</span></div>
    <details><summary>{title}</summary><div>
    <p>Source released {c["published"]}{checked}. Editorial rehearsal {c["issued"][:10]}.</p>
    {changes}<p>{note} This is a private preview.</p>
    <p>Edition SHA-256 <code>{c['edition_sha256']}</code></p></div></details></div>
    {f'<aside>{outlook}</aside>' if outlook else ''}"""


def render_observation(record, *, snapshot=None):
    """A separate, script-optional reading with a JSON link bound to the same record."""
    source, sample, values = record["source"], record["sample"], record["values"]
    first, last = record["months"]
    count = values["topic_count"]
    pinned = observation.path(record)
    alternate = pinned + ".json"
    if snapshot is not None:
        check(snapshot.endswith(".json") and token(snapshot[:-5]), "expected a sibling JSON file")
        alternate = snapshot
    check_link = "" if snapshot else f' data-check="{alternate}" data-record="{record["record_sha256"]}"'
    script = "" if snapshot else (HERE / "reading-room.js").read_text(encoding="utf-8")
    css = (HERE / "reading-room.css").read_text(encoding="utf-8")
    state = "Fixed copy · cannot receive corrections or withdrawals" if snapshot else "Local review"
    permalink = "" if snapshot else f'<a href="{pinned}">Link to this edition</a>'

    def line(label, pair, delta, digits, delta_digits):
        change_text = f"{delta:+.{delta_digits}f}".replace("-", "−")
        return (f'<tr><th scope="row">{label}</th><td>{pct(pair[0], digits)}</td>'
                f'<td>{pct(pair[1], digits)}</td><td>{change_text}</td></tr>')

    def points(key):
        return [n / 100 for n in values[key]]

    rows = (line("Full sample", points("published_bp"), values["delta_bp"] / 100, 2, 3)
            + line(f"Sum of {count} shares", points("displayed_total_bp"), values["total_delta_bp"] / 100, 2, 2)
            + line(f"Within {count} topics", values["within_pct"], values["within_delta_pp"], 3, 3))
    details = [
        ("Observation ID", record["id"]), ("Reading SHA-256", record["record_sha256"]),
        ("Edition SHA-256", record["edition_sha256"]), ("Analysis SHA-256", record["analysis_sha256"]),
        ("Source revision", source["revision"]), ("File SHA-256", source["sha256"]),
        ("File", source["file"]), ("Bytes", source["bytes"]), ("Published", source["published"]),
        ("Received", source["received_at"]), ("Verified", source["verified_at"]),
        ("Row selection", source["selector"]), ("Topic ID", sample["topic_id"]),
        (source["record_unit"], f'{first} → {source["records"][0]}, {last} → {source["records"][1]}'),
        ("Metric", sample["metric"]), ("Method", sample["method"]), ("Taxonomy", sample["taxonomy"]),
        ("Original shares (bp)", " → ".join(map(str, values["published_bp"]))),
        ("Published totals (bp)", " → ".join(map(str, values["displayed_total_bp"]))),
        ("Units", values["units"]), ("Calculation", values["formula"]),
    ]
    trace = "".join(f'<dt>{escape(k)}</dt><dd>{escape(str(v)) if v is not None else "Unknown"}</dd>'
                    for k, v in details)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
    <title>{escape(sample["label"])} · Agent Watch</title>
    <link rel="alternate" type="application/json" href="{alternate}"><style>{css}</style></head>
    <body class="aw-alone"><main><article class="aw aw-observation"{check_link}>
    <div class="aw-mast"><strong>Augnes　/　Agent Watch</strong><span>Private preview · Edition {record["revision"]}</span></div>
    <div class="aw-view" id="observation">
    <p class="aw-kicker">{escape(source["series"])}　·　{first} → {last}</p>
    <h1>{escape(sample["label"])}</h1>
    <p>Unit of observation · {escape(sample["unit"])}. {escape(sample["sampling"])}</p>
    <div class="aw-table" role="region" aria-label="Monthly shares" tabindex="0">
    <table><caption>One sample, two denominators</caption>
    <thead><tr><th scope="col">Measure</th><th scope="col">{first}</th><th scope="col">{last}</th>
    <th scope="col">Δ (pp)</th></tr></thead><tbody>{rows}</tbody></table></div>
    <p>Change in percentage points. {escape(values["change"])}.</p>
    <aside>To get the last row, divide the first row by the second in each month and multiply by 100.
    The sum stays fixed when you filter topics.</aside>
    <div class="aw-related"><a href="{alternate}" type="application/json">Read this edition as JSON →</a>{permalink}</div>
    <h2>What the sample covers</h2>
    <p>{escape(sample["population"])} · {escape(sample["product"])} · {escape(sample["geo"])}
    · {escape(sample["status"])} · Excludes {escape(sample["excludes"])}</p>
    <p>Full sample · {escape(sample["denominator"])}<br>Within {count} topics · {escape(values["within_denominator"])}</p>
    <p>{escape(record["limits"])}</p>
    <h2>When to check again</h2><p>{escape(record["recheck"])}</p>
    <h2>Evidence</h2><p>{escape(source["attribution"])}</p>
    <div class="aw-related">{outside(source["release"],"Release note")}
    {outside(source["definitions"],"Data dictionary")}{outside(source["original"],"Original CSV")}</div>
    <details class="aw-trace"><summary>Source rows, calculation and identifiers</summary><dl>{trace}</dl></details>
    <p class="aw-fine">{state} · Simulation only · Unpublished</p></div></article>
    <p id="aw-verifying" hidden role="status">Checking this edition…</p></main><script>{script}</script></body></html>"""


def unavailable(state, url, shell=None):
    """An inaccessible or withdrawn issue carries no article, figures or embedded snapshot."""
    check(url == "" or url in PATHS.values(), "unknown view")
    heading, copy = {
        "missing_edition": ("This edition is unavailable",
                            "Check the current observation separately before citing it."),
        "withdrawn": ("This issue was withdrawn", "Stop using earlier copies and figures from this issue."),
        "hold": ("This issue is under review", "Figures and related records are paused. Check again after review."),
        "context_hold": ("The related research needs review", "The original observation is still available."),
        "unavailable": ("We couldn’t verify this issue", "Try again before relying on an earlier copy."),
    }[state]
    css = (HERE / "reading-room.css").read_text(encoding="utf-8")
    retry = '' if state == "withdrawn" else f'<a href="{url}">Check again</a>'
    if state == "missing_edition":
        retry = f'<a href="{observation.CURRENT}">Open current observation</a>'
    back = '<a href="/explore">Back to Explore</a>' if shell else '<p>Return to your reading list.</p>'
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
    <title>{heading} · Agent Watch</title><style>{css}</style></head><body class="aw-alone">
    <main class="aw aw-notice"><span class="aw-kicker">Agent Watch　/　Private review</span>
    <h1>{heading}</h1><p>{copy}</p><div class="aw-related">{retry}{back}</div></main></body></html>"""


def render(pages, key=None, shell=None, current=False):
    """Passing no key produces a portable snapshot of all four views."""
    single = key is None
    urls = {k: "#" + k if single else v for k, v in PATHS.items() if k in pages}
    views = list(urls) if single else [key]
    css = (HERE / "reading-room.css").read_text(encoding="utf-8")
    script = (HERE / "reading-room.js").read_text(encoding="utf-8")
    menu = "".join(f'<a href="{urls[k]}" data-view="{k}">{NAMES[k]}</a>' for k in urls)
    if current and not single and "observation" in pages:
        menu += f'<a href="{observation.path(pages["observation"])}">Compare denominators</a>'
    c = pages["overview"]["citation"]
    sections = []
    for k in views:
        data = pages[k]["data"]
        if k == "overview":
            content = overview(pages, urls)
        elif k == "article":
            content = article(data, urls)
        elif k == "evidence":
            content = evidence(data, urls)
        else:
            content = news(data, urls, single)
        if single:
            raw = escape(json.dumps(pages[k], ensure_ascii=False, indent=2))
            access = f'<details class="aw-trace"><summary>View {NAMES[k]} JSON</summary><pre>{raw}</pre></details>'
        else:
            access = f'<a class="aw-json" href="{PATHS[k]}.json" type="application/json">Read as JSON →</a>'
        sections.append(f'<section class="aw-view" id="{k}" tabindex="-1">{content}{access}</section>')
    title = "Agent Watch" if single else NAMES[key] + " · Agent Watch"
    alt = "" if single else f'<link rel="alternate" type="application/json" href="{PATHS[key]}.json">'
    skin = '<link rel="stylesheet" href="/auth/style.css">' if shell else ""
    header = shell["header"] if shell else ""
    footer = shell["footer"] if shell else ""
    brand = "Augnes" if single or not shell else '<a href="/explore#agent-watch">← Explore</a>'
    verify = f' data-check="{PATHS[key]}.json" data-seal="{c["edition_sha256"]}" data-outlook="{c.get("next_comparison","")}"' if current and not single else ""
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow">
    <title>{title} · Augnes</title>{alt}{skin}<style>{css}</style></head>
    <body class="{'public-page' if shell else 'aw-alone'}">{header}
    <main id="main" tabindex="-1"><div class="aw"{verify} data-mode="{'single' if single else 'route'}">
      <div class="aw-mast"><strong>{brand}　/　Agent Watch</strong><span>Private<span class="aw-preview"> preview</span></span></div>
      <nav aria-label="Agent Watch">{menu}</nav>
      {edition_bar(c, current)}
      {''.join(sections)}<p class="aw-fine">Private review · {escape(c["issue"])} · Edition {c["revision"]}</p>
    </div><p id="aw-verifying" hidden role="status">Checking this edition…</p></main>{footer}<script>{script}</script></body></html>"""


def explore(shell):
    marker = '<div class="explore-browse">'
    check(shell["explore"].count(marker) == 1, "changed Explore layout")
    card = ('<aside id="agent-watch" class="notice"><strong>Agent Watch · Private preview</strong>'
            '<p><a href="/agent-watch">See how the mix of API requests changed →</a>　'
            '<a href="/agent-watch.json" type="application/json">JSON</a></p></aside>')
    return shell["explore"].replace(marker, card + marker)
