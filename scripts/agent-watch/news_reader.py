"""Render a read-only local copy of the News Watch graph for the reviewed reading."""
from hashlib import sha256
from html import escape
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "apps/web_planning/src"

# Changes to the public shell or client require review of the offline integration.
PINS = {
    "ts": "dd2451f5cb07a4c6fd3dc06c9aa6acffef749b43f610c6a225313cca966a4a7f",
    "css.txt": "06ba6a51470fab66ac7fba7a39804569398c9ab31235fa4c7073e33e4a754723",
    "js.txt": "0913ae56a7120af178d7bc16d29e57f81245d38f8cefd14f040ab67e211912c8",
}


def _asset(suffix):
    data = (WEB / ("public-news-watch-history." + suffix)).read_bytes()
    if sha256(data).hexdigest() != PINS[suffix]:
        raise ValueError("unreviewed News Watch renderer: " + suffix)
    return data.decode("utf-8")


def _omit(text, start, stop, replacement=""):
    a = text.index(start)
    b = text.index(stop, a + len(start))
    return text[:a] + replacement + text[b:]


def _markup(as_of):
    # Use the actual graph controls and dialogs without site links or draft actions.
    page = _asset("ts")
    body = page[page.index('<div id="nw-app"'):page.index('<dialog id="nw-contribute"')]
    body = _omit(body, '<a class="action-link"', '</div>')
    body = _omit(body, "${'inbox' in collection.proposal", '</div>')
    body = _omit(body, '${archive.asOf}', '</p>', escape(as_of))
    body = body.replace("Title, publisher, year or ID", "Title, year or ID")
    body = body.replace(" or start a draft", "")
    if "${" in body:
        raise ValueError("unresolved News Watch template")
    return body


def _client():
    # Leave selection, search, layout, panels and adjacency with the graph client.
    # Remove the submission and download code entirely from this copy.
    js = _asset("js.txt")
    js = _omit(js, "  function download(", "  // Editorial labels")
    js = _omit(js, "    const draft =", "    const group =")
    js = _omit(js, '<a class="action-link"', "${q && q.id")
    js = _omit(js, '<div class="nw-actions">\n        <button id="nw-export"', '<div class="nw-toggle"')
    js = js.replace("panel.querySelector('a.action-link').focus()", "focusCurrent()")
    js = js.replace('<p>${esc(n.summary)}</p>', '<p>${esc(n.summary)}</p><div id="nw-watch-relation"></div>')
    js = _omit(js, "    get('export').onclick", "    get('back').onclick",
               "    window.attachWatchRelation(get('watch-relation'), n);\n")
    # Only the selected node changes as we explore. Retain the original local
    # observation conditions across pushState, browser history and reload.
    return js.replace("location.pathname + (id ?", "location.href.split('#')[0] + (id ?")


def render(graph, bridge_script, bridge_style=""):
    """Use only the builder's verified archive and trusted local bridge assets."""
    data = json.dumps(graph, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    data = data.replace("<", "\\u003c")
    sheet = (HERE / "news-reader.css").read_text(encoding="utf-8")
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>AI history · News Watch · Augnes</title>
<style>{sheet}\n{_asset('css.txt')}\n{bridge_style}</style></head>
<body class="public-page nw-page">
<header><strong>Augnes · News Watch</strong><span>Private snapshot</span></header>
<main id="main" tabindex="-1" class="nw-history">
<div id="nw-fallback">Open this snapshot with JavaScript enabled.</div>
{_markup(graph['asOf'])}
<script id="nw-data" type="application/json">{data}</script></main>
<script>{bridge_script}</script>
<script>{_client()}</script></body></html>"""
