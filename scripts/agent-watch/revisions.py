"""Private review of a new monthly release against one pinned, two-month reading."""
import catalog
import ledger
from editions import fingerprint
from model import (check, compare_revisions, comparison, cutoff, digest, key,
                   normalize, period, revision_digest)


def _pair(packet, start, end):
    """Match the entire article slice, including secondary calculation inputs."""
    left, right = ({key("monthly", r)[:-1]: r for r in packet["rows"] if r["month"] == month}
                   for month in (start, end))
    reasons = set()
    if left.keys() - right.keys():
        reasons.add("missing_series")
    if right.keys() - left.keys():
        reasons.add("added_series")
    for k in left.keys() & right.keys():
        reasons.update(comparison(left[k], right[k])["reasons"])
    return reasons


def _following(packet, question, count, month, drift):
    if month is None:
        return dict(status="not_requested", months=[], reasons=[])
    anchor = question["end"]
    reasons = set()
    if period(month) != period(anchor) + 1:
        reasons.add("period_gap")
    if month >= cutoff(packet)[:7]:
        reasons.add("unfinished_month")
    if drift:
        reasons.add("prior_inputs_changed")
    else:
        reasons.update(_pair(packet, anchor, month))
    scope = ("product", "geo", "metric")
    displayed = (r["value_bp"] for r in packet["rows"] if r["month"] == month
                 and all(r[k] == question[k] for k in scope))
    if not reasons and not any(displayed):
        reasons.add("zero_displayed_total")
    months = [anchor, month]
    if reasons:
        return dict(status="hold", reasons=sorted(reasons), months=months)
    # Both sides must come from the new packet. Return no estimate on a hold.
    q = dict(question, start=anchor, end=month)
    view = catalog.measures(packet, q, count)
    answer = ledger.evaluate(packet, q)["answer"]
    return dict(status="ready", months=months, displayed_total_bp=view["displayed_total_bp"],
                **answer)


def assess(bundle, bundle_pin, packet, packet_pin, next_month=None):
    """Check a new independently reviewed input. Readiness never approves an article.

    Use the same bounded extraction for both releases. Every row in the original
    slice participates in its proof, even when the UI only displays a subset.
    """
    check(digest(bundle) == fingerprint(bundle_pin) and digest(packet) == fingerprint(packet_pin),
          "unexpected release pin")
    old, new = normalize(bundle["packet"]), normalize(packet)
    check(old["kind"] == new["kind"] == "monthly" and old["source"] == new["source"],
          "expected the same monthly source")
    check(new["sequence"] > old["sequence"] and new["revision"] != old["revision"],
          "expected a newer release")
    item, context = bundle["bulletin"], bundle["context"]
    result = item["assessment"]
    q, count = result["question"], context["topic_count"]
    check(ledger.evaluate(old, q) == result and item["arrival"]["proofs"] == {
        result["question_id"]: digest(old["rows"])}, "unmatched original reading")
    months = [q["start"], q["end"]]
    check({r["month"] for r in old["rows"]} == set(months) and not _pair(old, *months),
          "expected a complete two-month slice")
    catalog.measures(old, q, count)
    for metric in context.get("supporting", {}):
        ledger.evaluate(old, dict(q, metric=metric))

    overlap = [r for r in new["rows"] if r["month"] in months]
    diff = compare_revisions(old, dict(new, rows=overlap, row_count=len(overlap)))
    events = []
    for change in diff["changes"]:
        a, b = change["before"], change["after"]
        events.append(dict(key=list(change["key"]), action=change["action"],
                           fields=sorted(k for k in a if a[k] != b[k]) if a and b else [],
                           before_bp=a and a["value_bp"], after_bp=b and b["value_bp"]))
    return dict(previous_revision=old["revision"], revision=new["revision"],
                release_id=revision_digest(new), months=months, counts=diff["counts"],
                changed_fields=diff["changed_fields"], events=events, requires_review=bool(events),
                next=_following(new, q, count, next_month, bool(events)))
