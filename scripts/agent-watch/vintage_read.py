"""Edition differences and within-edition comparisons have distinct outputs."""
from collections import Counter
from datetime import date
from decimal import Decimal
from html import escape

from model import check, encode
from vintage_archive import reference, select

BASIS = ("label", "denominator", "method", "coverage")
EXPLANATIONS = {
    "label": "The category changed.",
    "denominator": "The two percentages use different populations.",
    "method": "The measurement method changed.",
    "coverage": "At least one period has partial or unknown coverage.",
    "nonadjacent": "The periods are separated by a gap.",
}


def _index(doc):
    return {(p["series"], p["start"]): p for p in doc["snapshot"]["rows"]}


def difference(before, after):
    a, b = (doc["snapshot"]["source"] for doc in (before, after))
    check(a["family"] == b["family"] and a["order"] < b["order"], "expected ordered related editions")
    left, right = _index(before), _index(after)
    last = {}
    for series, day in sorted(left):
        last[series] = day
    changes = []
    for key in sorted(left.keys() | right.keys()):
        x, y = left.get(key), right.get(key)
        series, day = key
        fields = []
        if not y:
            kind = "absent"
        elif not x:
            if series not in last:
                kind = "new_series"
            else:
                kind = "new_period" if day > last[series] else "backfill"
        else:
            fields = [f for f in (*BASIS, "end", "published", "se") if x[f] != y[f]]
            if Decimal(x["value"]) != Decimal(y["value"]):
                kind = "revised"
            else:
                kind = "metadata" if fields else "same"
        changes.append(dict(series=series, start=day, kind=kind, changed_context=fields,
                            prior=x and reference(before, x), current=y and reference(after, y),
                            old_pct=x and x["value"], new_pct=y and y["value"]))
    return dict(type="edition_difference", counts=dict(Counter(r["kind"] for r in changes)),
                before=a, after=b, changes=changes)


def trend(doc, series, start, following):
    a, b = (select(doc, series, d) for d in (start, following))
    x, y = a["point"], b["point"]
    check(x["start"] < y["start"], "expected increasing time")
    reasons = [k for k in BASIS if x[k] != y[k]]
    if (date.fromisoformat(following) - date.fromisoformat(x["end"])).days != 1:
        reasons.append("nonadjacent")
    if "coverage" not in reasons and (x["coverage"] != "full" or y["coverage"] != "full"):
        reasons.append("coverage")
    delta = Decimal(y["value"]) - Decimal(x["value"])
    direction = "hold" if reasons else "up" if delta > 0 else "down" if delta < 0 else "flat"
    return dict(type="within_edition", direction=direction, reasons=reasons,
                delta_pp=None if reasons else format(delta, "f"), before=a, after=b)


def render(result):
    """Human copy and the exact machine record in a standalone, script-free local file."""
    def e(v):
        return escape(str(v), quote=True)

    def card(item):
        p, s = item["point"], item["source"]
        return (f'<article><h2>{e(p["label"])}</h2>'
                f'<p>{e(p["start"])} – {e(p["end"])}</p><strong>{e(p["value"])}%</strong>'
                f'<p>{e(p["denominator"])}</p>'
                f'<p>Coverage · {e(p["coverage"])}<br>Method · {e(p["method"])}</p>'
                + (f'<p>Standard error · {e(p["se"])} pp</p>' if p["se"] is not None else '')
                + (f'<p>Published · {e(p["published"])}</p>' if p["published"] else '')
                + f'<p><a href="{e(s["url"])}">{e(s["edition"])}</a><br>{e(p["location"])}</p>'
                f'<p>{e(s["credit"])}<br>{e(s["transformation"])}</p>'
                f'<details><summary>Original SHA-256</summary><code>{e(s["sha256"])}</code></details>'
                f'<p>Archived citation</p><code>{e(item["citation"])}</code></article>')

    if "citation" in result:
        body = '<h1>Archived observation</h1>' + card(result)
    else:
        if result["reasons"]:
            explanation = " ".join(EXPLANATIONS[k] for k in result["reasons"])
            heading = f'<h1>Comparison held</h1><p>{e(explanation)}</p>'
        else:
            change = Decimal(result["delta_pp"])
            unit = "percentage point" if abs(change) == 1 else "percentage points"
            title = f'{result["direction"].capitalize()} {abs(change):f} {unit}' if change else "No change"
            heading = f'<h1>{e(title)}</h1>'
        body = heading + f'<div>{card(result["before"])}{card(result["after"])}</div>'
    return ('<!doctype html><html lang="en"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<title>Agent Watch · Private evidence</title><style>'
            'body{max-width:960px;padding:18px;margin:auto;background:#f6f7f3;color:#183542;'
            'font:16px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}h1,h2{line-height:1.2}'
            'h1{font-size:clamp(23px,4vw,34px)}h2{font-size:20px}div{display:grid;gap:16px;'
            'grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))}'
            'article{background:white;padding:18px;border:1px solid #cddbd9;border-radius:12px}'
            'strong,a{color:#006458}strong{font-size:32px}summary{cursor:pointer;padding:10px 0}'
            'code{font-size:14px;user-select:all}</style><main>Augnes · Agent Watch / Private review'
            + body + '</main><script type="application/json" id="evidence">'
            + encode(result).replace("<", r"\u003c") + '</script></html>')
