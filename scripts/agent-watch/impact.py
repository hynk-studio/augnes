"""Two adjacent months. Revisit precisely the shares whose inputs changed."""
from fractions import Fraction

import ledger
from contrast import series_status, unique
from model import BASIS, check, digest, period, revision_digest, text


def basket(rows, members, normalized):
    """The source revision is provenance. Identical slices can reuse a prior calculation."""
    selected = {i: rows[i] for i in sorted(members)}
    reasons, bases = set(), set()
    for series in selected.values():
        problems, fields = series_status(series)
        reasons.update(problems)
        bases.update(fields)
    if normalized and len(bases) > 1:
        reasons.add("mixed_basis")
    totals = [10000, 10000]
    if normalized and not reasons:
        totals = [sum(pair[j]["value_bp"] for pair in selected.values()) for j in (0, 1)]
        if not all(totals):
            reasons.add("zero_denominator")
    return digest(selected), sorted(reasons), totals


def calculate(pair, dependency, ident):
    inputs, reasons, totals = dependency
    result = dict(input_id=inputs, reasons=reasons, status="hold" if reasons else "observed")
    if not reasons:
        fractions = [Fraction(100 * row["value_bp"], base) for row, base in zip(pair, totals)]
        delta = fractions[1] - fractions[0]
        result.update(values_pct=[str(x) for x in fractions], denominator_bp=totals,
                      display_pct=[f"{float(x):.2f}" for x in fractions],
                      direction="up" if delta > 0 else "down" if delta < 0 else "flat")
    return dict(result, result_id=digest(["adjacent-shares-v1", ident, result]))


def grid(snapshot, q, product):
    check(snapshot["kind"] == "monthly", "expected monthly source")
    points = {(r["topic_id"], r["month"]): r for r in snapshot["rows"]
              if (r["product"], r["geo"], r["metric"]) == (product, q["geo"], q["metric"])
              and r["month"] in q["months"]}
    check(all(i in q["topics"] for i, m in points), "unreviewed topic outside the basket")
    return {i: [points.get((i, m)) for m in q["months"]] for i in q["topics"]}


def compare(old, new, q):
    check(set(q) == {"products", "geo", "metric", "months", "topics", "exclude"},
          "invalid impact scope")
    for name in ("products", "topics", "months", "exclude"):
        unique(q[name])
    for name in ("geo", "metric"):
        text(q[name])
    check(len(q["months"]) == 2 and period(q["months"][1]) == period(q["months"][0]) + 1,
          "expected adjacent months")
    check(old["source"] == new["source"] and
          (old["sequence"] < new["sequence"] or revision_digest(old) == revision_digest(new)),
          "expected ordered releases of the same source")
    topics, excluded = set(q["topics"]), set(q["exclude"])
    check(excluded < topics, "expected reviewed exclusions")
    results = []
    for product in q["products"]:
        left, right = (grid(s, q, product) for s in (old, new))
        changed = {i for i in topics if left[i] != right[i]}
        redefined = {i for i in changed if any(a and b and any(a[k] != b[k] for k in BASIS)
                     for a, b in zip(left[i], right[i]))}
        for mode, members in (("published", topics), ("retained", topics - excluded)):
            scaled = mode == "retained"
            if scaled:
                original = basket(left, members, True)
                revised = basket(right, members, True) if changed & members else original
            for topic in sorted(members):
                depends = members if scaled else {topic}
                dirty = bool(changed & depends)
                series = dict(source=old["source"], product=product, geo=q["geo"], metric=q["metric"],
                              months=q["months"], topic_id=topic, basis=mode, inputs=sorted(depends))
                ident = digest(series)
                prior = calculate(left[topic], original if scaled else basket(left, depends, False), ident)
                if dirty:
                    after = calculate(right[topic], revised if scaled else basket(right, depends, False), ident)
                else:
                    after = prior
                basis_changed = bool(redefined & depends)
                comparable = prior["status"] == after["status"] == "observed" and not basis_changed
                display = comparable and prior["display_pct"] != after["display_pct"]
                direction = comparable and prior["direction"] != after["direction"]
                results.append(dict(series=series, question_id=ident, before=prior, after=after,
                                    recalculated=dirty, causes=sorted(changed & depends),
                                    status_changed=prior["status"] != after["status"],
                                    basis_changed=basis_changed,
                                    displayed_value_changed=display, direction_changed=direction))
    return dict(format="agent-watch.impact.v1", source=old["source"], before=revision_digest(old),
                after=revision_digest(new), results=results)


def trace(db, request):
    check(isinstance(request, dict) and set(request) == {"source", "before", "after", "question"}
          and isinstance(request["question"], dict), "expected a pinned comparison")
    for field in ("source", "before", "after"):
        text(request[field])
    a, b = (ledger.require_snapshot(db, request["source"], request[name]) for name in ("before", "after"))
    return compare(a, b, request["question"])
