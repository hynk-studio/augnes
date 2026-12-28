"""Describe a reviewed candidate relative to the pinned two-month reading."""
from changes import monthly
from model import comparison, cutoff, key, period


def classify(bundle, packet, next_month=None):
    """Call after revisions.assess verifies the same inputs and their pins.

    Each notice describes a change to a class of inputs. It never publishes
    the changed values, identifies another topic or authorizes a replacement.
    """
    old = bundle["packet"]
    q = bundle["bulletin"]["assessment"]["question"]
    group = tuple(q[k] for k in ("product", "geo", "metric"))

    def scope(series):
        if series[:3] != group:
            return "supporting"
        return "primary" if series[3] == q["topic_id"] else "denominator"

    history = [r for r in packet["rows"] if r["month"] in (q["start"], q["end"])]
    events, _, _ = monthly(old, {"rows": history}, set(), set())
    notices = set()
    for event in events:
        k, kind = event["key"], event["kind"]
        if kind in ("absent", "withheld", "not_applicable"):
            kind = "missing"
        notices.add((k[-1], kind, scope(k)))

    if next_month is not None:
        # Compare against the original basket even if historical cells in
        # this delivery have changed. Readiness remains a separate decision.
        expected, found = ({key("monthly", r)[:-1]: r for r in rows if r["month"] == m}
                           for rows, m in ((old["rows"], q["end"]), (packet["rows"], next_month)))
        issues = set()
        for series in expected.keys() | found.keys():
            if series not in found or found[series]["status"] != "observed":
                issues.add(("missing", scope(series)))
            elif series not in expected:
                issues.add(("expanded_scope", scope(series)))
            elif set(comparison(expected[series], found[series])["reasons"]) - {"period_gap"}:
                issues.add(("basis_change", scope(series)))
        if (period(next_month) != period(q["end"]) + 1 or next_month >= cutoff(packet)[:7]):
            issues.add(("not_comparable", "primary"))
        if not issues and not any(r["value_bp"] for s, r in found.items() if s[:3] == group):
            issues.add(("not_comparable", "denominator"))
        for kind, target in issues or {("new_period", "primary")}:
            notices.add((next_month, kind, target))

    return [dict(month=m, kind=kind, scope=target) for m, kind, target in sorted(notices)]
