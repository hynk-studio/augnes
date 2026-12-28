"""A self-contained English reading copy with no scripts or remote resources."""
from html import escape as esc
from datetime import datetime, timedelta

from handoff import decision, share


STYLE = """
*{box-sizing:border-box}body{margin:0;background:#f5f6f3;color:#152f39;font:16px/1.55 system-ui,sans-serif;
font-variant-numeric:tabular-nums;overflow-wrap:anywhere}main{max-width:960px;margin:auto;padding:24px 32px 56px}
header,.line,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header,footer{border-block:1px solid #bcc9c6;padding:13px 0}header{border-top:3px solid #193943}
mark{display:inline-block;background:#153841;color:#fff;padding:4px 8px;border-radius:6px;
font:700 16px/20px Georgia,serif}h1,h2{font:normal 52px/1.1 Georgia,serif;
letter-spacing:-.03em;margin:0}h1{margin-top:26px}h2{font-size:clamp(26px,4vw,36px);margin:14px 0 24px}
small,summary,footer{font-size:14px;color:#405961}b.k,header{font-size:12px;letter-spacing:.12em;
font-weight:700;text-transform:uppercase}.k{color:#006354}.intro{margin:8px 0 26px;color:#425a62}
.finding{font-weight:650;color:#006354;margin:-12px 0 16px}.window{white-space:nowrap}
article{margin:0 0 24px;padding:28px 34px;background:white;border:1px solid #ccd5d0;border-radius:14px}
table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:right}
th,td{padding:13px 4px;border-bottom:1px solid #d9e0db}
th:first-child{text-align:left;width:34%}thead th{color:#49636b;font:600 14px/1.4 Arial,sans-serif;background:#f3f6f4}
thead th:nth-child(4){width:26%}th:first-child{padding-left:12px}tr>:last-child{padding-right:12px}
td{font-size:19px}td small{display:block}strong{font-size:15px;font-weight:650}
.hold,.waiting{color:#8e4d13;background:#fff6e8}.up{color:#00604f}.down{color:#804122}
.note,.limit{font-size:15px;margin:14px 0}.note{color:#465f68}
.next{border-left:3px solid #1e796c;padding:13px 16px;background:#edf6f1;font-size:15px}
.next b{display:block;margin-bottom:3px}.tag{margin-left:8px;font-weight:500;color:#3d665e}
details{font-size:14px}summary{cursor:pointer;min-height:44px;display:flex;gap:8px;align-items:center;
font-weight:600;margin-top:10px}summary::before{content:"+"}details[open] summary::before{content:"−"}
summary:focus-visible{outline:3px solid #006354}dt{font-weight:700;margin-top:12px}
dd{margin:2px 0}code{font-size:13px}p:last-child,dl{margin-bottom:0}
@media(max-width:610px){main{padding:16px 10px}h1{font-size:40px}article{padding:18px 13px}
body{font-size:15px}.line{gap:4px}.line small{width:100%}td,th,thead th,td strong{font-size:13px}
thead th{font-size:12px}.finding{font-size:14px}.window{display:inline-block}
th:first-child{width:28%;padding-left:1px}th,td{padding:11px 2px}tr>:last-child{padding-right:2px}
td small{font-size:12px}.next{padding:12px}.note,.limit{font-size:14px}header{letter-spacing:.08em}}
@media print{body{background:white}main{padding:0}article{break-inside:avoid}details>dl{display:block}}
"""


def table(columns, rows):
    headers = "".join(f'<th scope="col">{esc(s)}</th>' for s in columns)
    return f'<table><thead><tr>{headers}</tr></thead><tbody>{"".join(rows)}</tbody></table>'


def months(case):
    rows, units = [], []
    for row in case["rows"]:
        a, b = row["inputs"]
        answer = row["answer"]
        label = esc(row["label"])
        rows.append(f'<tr><th scope="row">{label}</th><td>{esc(share(a))}</td><td>{esc(share(b))}</td>'
                    f'<td class="{esc(answer["direction"])}"><strong>{esc(decision(answer))}</strong></td></tr>')
        basis = []
        for r in (a, b):
            basis.append(f'{r["month"]} · {r["unit"]} · {r["denominator"]} · '
                         f'{r["method"]} · {r["coverage"]} coverage')
        units.append(f'<dt>{label}</dt><dd>{esc(basis[0])}<br>{esc(basis[1])}</dd>')
    values = table(["Product", case["start"], case["end"], "Change"], rows)
    status = " · ".join(f'{r["label"]} {decision(r["answer"])}' for r in case["next_rows"])
    if all(r["answer"]["direction"] == "waiting" for r in case["next_rows"]):
        status = "Waiting for data"
    return (values + '<p class="note">Share within each product. Changes are in percentage points (pp).</p>',
            "".join(units), status)


def dates(row):
    start = datetime.fromisoformat(row["start"])
    last = datetime.fromisoformat(row["end"]) - timedelta(days=1)
    return f"{start:%d %b}–{last:%d %b}" if start != last else f"{start:%d %b}"


def studies(case):
    first, second = case["rows"]
    rows = []
    for label, matched, total in [("All versions", "tagged", "versions"),
                                  ("First releases", "tagged_debuts", "debuts")]:
        cells = "".join(f'<td>{r[matched]}<small>of {r[total]}</small></td>' for r in (first, second))
        rows.append(f'<tr><th scope="row">{label}</th>{cells}</tr>')
    values = table(["Title matches", dates(first), dates(second)], rows)
    notes = (f'{esc(case["marker"])}. Dates include the last day shown (UTC). '
             f'Unclassified versions · {first["unclassified"]} and {second["unclassified"]}.')
    definition = (f'<dt>Rule ID</dt><dd><code>{esc(first["rule"])}</code></dd>'
                  f'<dt>Windows in UTC, end excluded</dt><dd>{esc(first["start"][:10])} → '
                  f'{esc(first["end"][:10])} → {esc(second["end"][:10])}</dd>')
    return (values + f'<p class="note">{notes}</p>', definition, "")


def article(case, number):
    monthly = case["kind"] == "monthly"
    label = "Request shares" if monthly else "Research activity"
    values, basis, status = months(case) if monthly else studies(case)
    return f"""<article data-result="{esc(case['result_id'])}">
<div class="line"><b class="k">{number} &nbsp; / &nbsp; {label}</b>
<small>{esc(case['publisher'])} · <span class="window">{esc(case['start'][:7])} – {esc(case['end'][:7])}</span></small></div>
<h2>{esc(case['question'])}</h2><p class="finding">{esc(case['finding'])}</p>{values}
<p class="limit">{esc(case['limit'])}</p>
<div class="next"><b>Next check <span class="tag">{esc(status)}</span></b>{esc(case['next_check'])}</div>
<details><summary>Evidence and measurement</summary><dl>{basis}
<dt>Source</dt><dd>{esc(case['reference'])}</dd>
<dt>Revision</dt><dd><code>{esc(case['revision'])}</code></dd>
<dt>Question ID</dt><dd><code>{esc(case['question_id'])}</code></dd>
<dt>Result ID</dt><dd><code>{esc(case['result_id'])}</code></dd></dl></details></article>"""


def page(cases):
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Agent Watch · Augnes</title>
<style>{STYLE}</style></head>
<body><main><header><span><mark>A</mark> &nbsp; Augnes</span><span>Private research</span></header>
<h1>Agent Watch</h1><p class="intro">Two questions to revisit when the evidence changes.</p>
{article(cases["monthly"], "01")}{article(cases["activity"], "02")}
<footer>Offline reading copy · Imported excerpts remain unverified.</footer></main></body></html>
"""
