"""Render approved projections. Shell assets and frozen downloads are private fixtures."""
from html import escape
import json
from pathlib import Path

from catalog import PATHS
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


def tile(topic, basis):
    scaled = basis == "Displayed topics"
    before, after = topic["within_pct"] if scaled else [n / 100 for n in topic["published_bp"]]
    delta = topic["within_delta_pp"] if scaled else topic["delta_bp"] / 100
    return f"""<div class="aw-tile"><span>{basis}</span><strong>{change(delta)} pp</strong>
      <span>{pct(before)} → {pct(after)}</span></div>"""


def row(topic, maximum, url, months):
    label = escape(topic["label"])
    a, b = topic["published_bp"]
    delta = topic["delta_bp"] / 100
    x, y = topic["within_pct"]
    other = topic["within_delta_pp"]
    digits = 4 if 0 < abs(other) < .01 else 2
    mark = ""
    if topic["reverses"]:
        mark = "Reverses" if topic["survives_rounding"] else "Rounding sensitive"
    note = (f'<a href="{url}">Read the related article →</a>' if topic["featured"] else "")
    width = 50 * abs(delta) / maximum
    side = "up" if delta > 0 else "down"
    name = (f"{label}, {months[0]} {pct(a / 100)}, {months[1]} {pct(b / 100)}, "
            f"change {change(delta)} percentage points. {mark}")
    return f"""<details class="aw-row" data-flip="{int(topic['reverses'])}">
      <summary aria-label="{name}"><span class="aw-label"><span>{label}</span>{f'<small>{mark}</small>' if mark else ''}</span>
        <span>{pct(a / 100)}</span><span>{pct(b / 100)}</span>
        <span class="aw-delta {side}"><i aria-hidden="true"><b style="width:{width:.4f}%"></b></i>{change(delta)}</span>
      </summary><div class="aw-inner"><strong>Within the displayed total</strong>
        <span>{pct(x, digits)} → {pct(y, digits)} ({change(other)} pp)</span> {note}</div></details>"""


def overview(pages, urls):
    data = pages["overview"]["data"]
    topics = data["topics"]
    primary = next(t for t in topics if t["featured"])
    total = len(topics)
    flips = sum(t["reverses"] for t in topics)
    robust = sum(t["survives_rounding"] for t in topics)
    start, end = data["months"]
    a, b = data["displayed_total_bp"]
    scale = max(.01, max(abs(t["delta_bp"]) for t in topics) / 100)
    title = pages["article"]["data"]["claims"][0]
    rows = "".join(row(t, scale, urls["article"], data["months"]) for t in topics)
    return f"""<h1>Agent Watch</h1><p class="aw-intro">See how the mix of work changed in one monthly sample.</p>
    <div class="aw-hero">
      <div><span class="aw-kicker">Featured · {escape(primary["label"])}</span>
      <h2><a href="{urls['article']}">{escape(title.get('title', primary['label']))}</a></h2>
      <a class="aw-more" href="{urls['evidence']}">Check the calculation →</a></div>
      <div class="aw-pair">{tile(primary,'Full sample')}{tile(primary,'Displayed topics')}</div>
    </div>
    <section aria-label="Monthly changes" class="aw-list">
    <h2>Topics in the sample</h2>
    <p>Across {total} topics, {flips} changes reverse direction when measured within the displayed total.
    Of those, {robust} survive a rounding check.</p>
    <div class="aw-tools" hidden>
      <label>Find a topic <input type="search" placeholder="e.g. Support" id="aw-search"></label>
      <label><input type="checkbox" id="aw-flips"> Reversals only</label>
      <button type="button" id="aw-reset">Clear</button>
      <output id="aw-count" aria-live="polite">{total} of {total}</output>
    </div>
    <p class="aw-fine">Shares use the full sample. Change is in percentage points (pp). Open any row to compare denominators.</p>
    <div class="aw-head" aria-hidden="true"><span>Topic</span><span>{start}</span><span>{end}</span><span>Change</span></div>
    {rows}
    <p id="aw-empty" hidden>No matching topics. Clear the filters to see all topics.</p>
    <p class="aw-fine">The displayed topics add up to {pct(a / 100)} and {pct(b / 100)}.
      Filtering never changes these totals. Values are rounded for display.</p>
    <a href="{urls['evidence']}">Inspect the source and methods →</a></section>"""


def article(data, urls):
    parts = []
    for i, claim in enumerate(data["claims"]):
        title = escape(claim.get("title", claim["id"]))
        h = "h1" if not i else "h2"
        parts.append(f"""<{h}>{title}</{h}><p class="aw-copy">{escape(claim["statement"])}</p>
            <p>{escape(claim["unit"])}</p><aside>{escape(claim["limit"])}</aside>""")
    return f"""<article class="aw-sheet">{''.join(parts)}<h2>Next check</h2>
      <p>{escape(data["claims"][0]["next"])}</p>
      <div class="aw-related"><a href="{urls['evidence']}">Trace the figures →</a>
      <a href="{urls['news']}">Related records in News Watch →</a></div></article>"""


def evidence(data, urls):
    docs = data["sources"]
    a, b = data["published_bp"]
    x, y = data["displayed_total_bp"]
    more = "".join(f'<p><b>{escape(row["label"])}</b> · {escape(row["denominator"])}<br>'
                   + " → ".join(pct(v / 100) for v in row["values_bp"]) + "</p>"
                   for row in data["supporting"])
    return f"""<div class="aw-sheet"><h1>Behind the comparison</h1>
    <p class="aw-copy">Unit of observation · {escape(data['unit'])}. The publisher reports a share of the full sample.
      Our second calculation asks how much of the sum across {data['count']} displayed topics
      belongs to <strong>{escape(data["label"])}</strong>.</p>
    <div class="aw-math"><div><small>Earlier month</small><b>{a / 100:.2f} ÷ {x / 100:.2f}</b>
      <strong>{pct(100 * a / x)}</strong></div>
    <div><small>Later month</small><b>{b / 100:.2f} ÷ {y / 100:.2f}</b>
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
    <a href="{urls['news']}">Check the related news →</a></div>"""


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


def render(pages, key=None, shell=None):
    """Passing no key produces a portable snapshot of all four views."""
    single = key is None
    urls = {k: "#" + k if single else v for k, v in PATHS.items()}
    views = list(PATHS) if single else [key]
    css = (HERE / "reading-room.css").read_text(encoding="utf-8")
    script = (HERE / "reading-room.js").read_text(encoding="utf-8")
    menu = "".join(f'<a href="{urls[k]}" data-view="{k}">{name}</a>' for k, name in NAMES.items())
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
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow">
    <title>{title} · Augnes</title>{alt}{skin}<style>{css}</style></head>
    <body class="{'public-page' if shell else 'aw-alone'}">{header}
    <main id="main" tabindex="-1"><div class="aw" data-mode="{'single' if single else 'route'}">
      <div class="aw-mast"><strong>{brand}　/　Agent Watch</strong><span>Private preview</span></div>
      <nav aria-label="Agent Watch">{menu}</nav>
      <div class="aw-meta"><strong>{escape(c['series'])}</strong><span>{escape(c['scope'])}</span>
      <span>{' → '.join(c['months'])}</span><span>Released {c['published']}</span></div>
      {''.join(sections)}<p class="aw-fine">Private review · {escape(c["issue"])} · Edition {c["revision"]}</p>
    </div></main>{footer}<script>{script}</script></body></html>"""


def explore(shell):
    marker = '<div class="explore-browse">'
    check(shell["explore"].count(marker) == 1, "changed Explore layout")
    card = ('<aside id="agent-watch" class="notice"><strong>Agent Watch · Private preview</strong>'
            '<p><a href="/agent-watch">Compare monthly activity by topic →</a>　'
            '<a href="/agent-watch.json" type="application/json">JSON</a></p></aside>')
    return shell["explore"].replace(marker, card + marker)
