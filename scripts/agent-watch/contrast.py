"""Read-only, single-source comparisons. All estimates describe frozen samples."""
from collections import defaultdict
from datetime import date, timedelta
from fractions import Fraction
from statistics import median

import ledger
from model import (BASIS, check, comparison, digest, number, period, revision_digest, text)
from panels import research
from routes import paths, traffic

FORMAT = "agent-watch.comparison.v1"
# These axes describe a record, not who directed or performed the underlying work.
AXES = {
    "topics": ("provider topic", "request", None, None),
    "research": ("overlapping text markers", "first release", "publishing group", None),
    "regions": ("provider activity code", "recorded activity share", None, None),
    "series": ("provider label", "classified sample share", None, None),
    "paths": (None, "first valid link", "human path and model trace", "assigned task"),
    "traffic": (None, "published link transition", None, None),
    "views": ("article", "recorded view", None, None),
}


def unique(values):
    check(isinstance(values, list) and values, "empty selection")
    for v in values:
        text(v)
    check(len(values) == len(set(values)), "duplicate selection")


def months(values):
    unique(values)
    check(len(values) == 3 and [period(m) - period(values[0]) for m in values] == [0, 1, 2],
          "expected three consecutive months")


def trend(values):
    a, b, c = values
    path = ("up_both" if a < b < c else "down_both" if a > b > c
            else "flat" if a == b == c else "mixed_or_tie")
    return dict(values_pct=list(map(float, values)), delta_pp=float(c - a), path=path)


def cell(numerator, total, others):
    # Keep the rational point estimate. Stress the displayed shares by half a basis point.
    point = Fraction(100 * numerator, total)
    low, high = max(0, 2 * numerator - 1), min(20000, 2 * numerator + 1)
    if others is None:
        return point, Fraction(low, 200), Fraction(high, 200)
    rest_high = sum(min(20000, 2 * x + 1) for x in others)
    rest_low = sum(max(0, 2 * x - 1) for x in others)
    return point, Fraction(100 * low, low + rest_high), Fraction(100 * high, high + rest_low)


def series_status(rows):
    # Every normalized value depends on the complete selected basket.
    bases = {tuple(r[k] for k in BASIS if k != "label") for r in rows if r}
    reasons = set()
    if not all(rows):
        reasons.add("absent_cell")
    else:
        for a, b in zip(rows, rows[1:]):
            reasons.update(comparison(a, b)["reasons"])
    return reasons, bases


def topics(snap, q, data):
    check(set(q) == {"products", "geo", "metric", "months", "topics", "exclude"}
          and data is None and snap["kind"] == "monthly", "expected monthly query")
    months(q["months"])
    for field in ("products", "topics", "exclude"):
        unique(q[field])
    text(q["geo"])
    text(q["metric"])
    universe = set(q["topics"])
    kept = universe - set(q["exclude"])
    check(set(q["exclude"]) < universe, "invalid exclusion")
    outputs, inputs = [], []
    for product in q["products"]:
        subset = [r for r in snap["rows"] if r["product"] == product
                  and r["geo"] == q["geo"] and r["metric"] == q["metric"]
                  and r["month"] in q["months"]]
        check(all(r["topic_id"] in universe for r in subset), "changed topic set")
        inputs.extend(subset)
        grid = {(r["topic_id"], r["month"]): r for r in subset}
        series = {i: [grid.get((i, m)) for m in q["months"]] for i in universe}
        status = {i: series_status(rows) for i, rows in series.items()}
        raw = {}
        for mode, basket in (("published", universe), ("all", universe), ("retained", kept)):
            scaled = mode != "published"
            union = set().union(*(status[i][0] for i in basket))
            if len(set().union(*(status[i][1] for i in basket))) > 1:
                union.add("mixed_basis")
            totals = [10000] * 3
            if scaled and not union:
                totals = [sum(series[i][j]["value_bp"] for i in basket) for j in range(3)]
                if not all(totals):
                    union.add("zero_denominator")
            table, deltas = [], {}
            for i in sorted(basket):
                rows = series[i]
                first = next((r for r in rows if r), {})
                item = dict(topic_id=i, label=first.get("label"))
                table.append(item)
                reasons = union if scaled else status[i][0]
                if reasons:
                    item.update(status="hold", reasons=sorted(reasons))
                    continue
                cells = [cell(r["value_bp"], totals[j],
                              [series[h][j]["value_bp"] for h in basket - {i}] if scaled else None)
                         for j, r in enumerate(rows)]
                point, low, high = zip(*cells)
                delta = deltas[i] = point[2] - point[0]
                if not scaled:
                    raw[i] = delta
                item.update(status="observed", **trend(point), reverse_vs_published=raw[i] * delta < 0,
                            rounding_pp=[float(low[2] - high[0]), float(high[2] - low[0])],
                            strict_up_under_rounding=high[0] < low[1] and high[1] < low[2])
            for r in table:
                if not union:
                    r["rank"] = 1 + sum(v > deltas[r["topic_id"]] for v in deltas.values())
            outputs.append(dict(product=product, basis=mode, denominator_bp=None if scaled and union else totals,
                                rank_hold=sorted(union), rows=table))
    return dict(tables=outputs, source_cells=inputs,
                scope="Within-product shares only. Retained topics may include technical work.")


def regions(snap, q, data):
    check(set(q) == {"activity_code", "year", "unit"} and isinstance(data, dict) and data,
          "expected region to four quarterly cells")
    text(q["activity_code"])
    text(q["unit"])
    number(q["year"], 2, 9999)
    rows, missing = {}, {}
    for region, v in sorted(data.items()):
        text(region)
        check(isinstance(v, list) and len(v) == 4, "expected Q2 and Q3 for two years")
        for x in v:
            if x is not None:
                number(x, 0, 100000)
        if None in v:
            missing[region] = [i for i, x in enumerate(v) if x is None]
            continue
        prior, now = v[1] - v[0], v[3] - v[2]
        rows[region] = dict(prior=prior, current=now, difference=now - prior)
    counts = []
    for metric in ("prior", "current", "difference"):
        values = [v[metric] for v in rows.values()]
        for tol in (0, 100):
            counts.append(dict(metric=metric, tolerance_pp=tol / 1000, n=len(values),
                               up=sum(x > tol for x in values), down=sum(x < -tol for x in values),
                               small=sum(abs(x) <= tol for x in values),
                               median_pp=median(values) / 1000 if values else None))
    return dict(scope="One vote per geography with all four quarters. Q3 minus Q2, then current minus prior.",
                status="observed" if rows else "hold", changes_milli_pp=rows, incomplete=missing,
                counts=counts, current_up_and_larger=sum(v["current"] > 0 and v["difference"] > 0
                                                       for v in rows.values()))


def series(snap, q, data):
    check(set(q) == {"months", "unit", "geo", "labels"} and isinstance(data, dict),
          "expected one comparable monthly series family")
    months(q["months"])
    text(q["geo"])
    text(q["unit"])
    unique(q["labels"])
    check(set(data) == set(q["labels"]), "missing series or new classification")
    result = {}
    for label, v in data.items():
        check(isinstance(v, list) and len(v) == 3, "invalid monthly cells")
        for n in v:
            if n is not None:
                number(n, 0, 10000)
        result[label] = (dict(status="hold", missing=[m for m, x in zip(q["months"], v) if x is None])
                         if None in v else dict(status="observed", **trend([Fraction(x, 100) for x in v])))
    return dict(series=result, scope="Provider-defined proportions. No cross-series pooling.")


def views(snap, q, data):
    check(set(q) == {"project", "article", "access", "agent", "start", "end"}
          and isinstance(data, dict), "expected daily pageviews")
    for field in q.values():
        text(field)
    start, end = (date.fromisoformat(q[k]) for k in ("start", "end"))
    check(0 < (end - start).days <= 3660, "invalid half-open interval")
    grouped = defaultdict(list)
    for i in range((end - start).days):
        day = (start + timedelta(days=i)).isoformat()
        grouped[day[:7]].append(day)
    check(data.keys() <= {d for days in grouped.values() for d in days}, "unexpected date")
    rows = []
    for month, days in grouped.items():
        valid = [data[d] for d in days if data.get(d) is not None]
        for x in valid:
            number(x, 0)
        full = len(days) == len(valid)
        rows.append(dict(month=month, expected_days=len(days), days=len(valid),
                         missing=[d for d in days if data.get(d) is None],
                         total=sum(valid) if full else None,
                         per_day=sum(valid) / len(days) if full else None))
    return dict(months=rows, scope="Requested days only. Views are not unique readers or impressions.",
                choice_rate=None, independence="same provider as clickstream")


METHODS = {"topics": topics, "research": research, "regions": regions,
           "series": series, "paths": paths, "traffic": traffic, "views": views}


def run(db, request, *, coverage=None):
    check(isinstance(request, dict) and set(request) == {
        "kind", "source", "revision", "artifacts", "question", "data", "data_id"}, "invalid request")
    for name in ("source", "revision", "kind"):
        text(request[name])
    k, src, rev = (request[key] for key in ("kind", "source", "revision"))
    q, data, files = (request[key] for key in ("question", "data", "artifacts"))
    check(k in METHODS and isinstance(q, dict) and isinstance(files, dict), "unknown method or schema")
    check(request["data_id"] == digest(data), "changed comparison input")
    if k != "topics":
        check(files, "missing external evidence")
    for name, sha in files.items():
        text(name)
        text(sha)
        check(len(sha) == 64 and set(sha) <= set("0123456789abcdef"), "invalid evidence digest")
    snap = ledger.require_snapshot(db, src, rev) if k in ("research", "topics") else None
    check(k == "research" or coverage is None, "unexpected coverage for this method")
    result = research(snap, q, data, coverage=coverage) if k == "research" else METHODS[k](snap, q, data)
    axes = dict(zip(("topic", "action", "actor", "goal_set_by"), AXES[k]))
    record = dict(format=FORMAT, source=src, revision=rev, kind=k, axes=axes,
                  analysis="exploratory", question=q, question_id=digest([src, k, q]),
                  release_id=revision_digest(snap) if snap else None,
                  source_artifacts=snap["artifacts"] if snap else {}, artifacts=files,
                  data_id=request["data_id"], import_trust="imported_unverified", result=result)
    return {**record, "result_id": digest(record)}
