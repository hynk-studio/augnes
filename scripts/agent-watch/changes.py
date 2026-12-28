"""Explain which facts and adjacent-month comparisons changed within a source."""
from collections import Counter
import json

from model import BASIS, comparison, digest, key, period


def monthly(old, new, gaps, previous_gaps):
    left, right = ({key("monthly", row): row for row in snap["rows"]} for snap in (old, new))
    last = {}
    for k in left:
        last[k[:-1]] = max(last.get(k[:-1], ""), k[-1])
    horizon = max(last.values(), default="")
    events = []
    changed = set()
    for k in sorted(left.keys() | right.keys() | gaps | previous_gaps):
        a, b = left.get(k), right.get(k)
        if a == b and (k in gaps) == (k in previous_gaps):
            continue
        changed.add(k)
        if k in gaps or (b and b["status"] != "observed"):
            kind = "gap" if k in gaps else b["status"]
        elif not b:
            kind = "absent"
        elif k in previous_gaps or (a and a["status"] == "missing"):
            kind = "late"
        elif a:
            # A changed value must not mask a simultaneous change of definition.
            redefined = any(a[k] != b[k] for k in BASIS + ("coverage",))
            kind = "basis_change" if redefined else "correction"
        elif k[-1] > last.get(k[:-1], horizon):
            kind = "new_period"
        else:
            kind = "expanded_scope"
        events.append(dict(key=k, kind=kind, fields=sorted(f for f in a if a[f] != b[f])
                           if a and b else []))

    # Recalculate only pairs touching a changed input. A skipped month is never a trend.
    pairs = []
    keys = sorted(right)
    for x, y in zip(keys, keys[1:]):
        if (x not in changed and y not in changed) or x[:-1] != y[:-1]:
            continue
        if period(y[-1]) != period(x[-1]) + 1:
            continue
        pairs.append({"series": y[:-1], "from": x[-1], "to": y[-1],
                      "input_id": digest([right[x], right[y]]), **comparison(right[x], right[y])})
    return events, pairs, changed


def impact(db, old, new, gaps, previous_gaps):
    """New comparisons are local observations. Previously saved questions stay pinned."""
    old = old or {"rows": []}
    affected = []
    if new["kind"] == "monthly":
        events, pairs, changed = monthly(old, new, gaps, previous_gaps)
        if changed:
            results = db.execute("SELECT r.id, r.data FROM results r JOIN releases s "
                                 "ON r.release=s.id WHERE s.source=? ORDER BY r.id", (new["source"],))
            for ident, data in results:
                inputs = json.loads(data)["inputs"]
                if any(key("monthly", row) in changed for row in inputs):
                    affected.append(ident)
    else:
        left, right = ({key("activity", r): r for r in s["rows"]} for s in (old, new))
        events, pairs = [], []
        for k in sorted(left.keys() | right.keys()):
            if left.get(k) == right.get(k):
                continue
            if k not in right:
                kind = "absent"
            elif k in left:
                kind = "correction"
            else:
                kind = "debut" if k[1] == 1 else "revision"
            events.append(dict(key=k, kind=kind))
    return dict(counts=dict(Counter(item["kind"] for item in events)), events=events,
                comparisons=pairs, affected_results=affected)
