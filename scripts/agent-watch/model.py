"""Normalized private snapshots. No provider logic, fetching or publication."""
import hashlib
import json
import re
from datetime import date, datetime, timezone

# The first columns identify a fact within a full snapshot. A label is never an ID.
MONTH_KEY = ("product", "geo", "metric", "topic_id", "month")
BASIS = ("label", "taxonomy", "population", "unit", "denominator", "method")
MONTHLY = MONTH_KEY + BASIS + ("coverage", "status", "value_bp")
EVENT_KEY = ("project", "version")
ACTIVITY = EVENT_KEY + ("occurred_at", "group_id", "marker", "rule")
KEY = {"monthly": MONTH_KEY, "activity": EVENT_KEY}
FIELDS = {"monthly": MONTHLY, "activity": ACTIVITY}
META = ("source", "revision", "sequence", "kind", "announced_at", "available_at",
        "received_at", "verified_at", "artifacts", "row_count")


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"),
                      allow_nan=False)


def digest(value):
    return hashlib.sha256(encode(value).encode()).hexdigest()


def check(ok, message):
    if not ok:
        raise ValueError(message)


def text(value):
    check(isinstance(value, str) and value and value.strip() == value
          and value.isprintable(), "expected nonempty text")


def number(value, low, high=2**63 - 1):
    check(type(value) is int and low <= value <= high, "integer outside allowed range")


def utc(value):
    text(value)
    check(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)", value)
          and not value.endswith("-00:00"), "expected timestamp with known offset")
    offset = value[-6:]
    if offset[0] in "+-":
        check(int(offset[1:3]) < 24 and int(offset[4:]) < 60, "invalid offset")
    stamp = datetime.fromisoformat(value).astimezone(timezone.utc)
    return stamp.isoformat(timespec="microseconds").replace("+00:00", "Z")


def period(month):
    text(month)
    check(re.fullmatch(r"\d{4}-\d\d", month), "expected YYYY-MM")
    day = date.fromisoformat(month + "-01")
    return day.year * 12 + day.month


def key(kind, row):
    return tuple(row[k] for k in KEY[kind])


def fact(kind, raw):
    check(type(raw) is dict and raw.keys() == set(FIELDS[kind]), "unexpected fact fields")
    row = raw.copy()
    if kind == "monthly":
        for name in MONTH_KEY + BASIS:
            text(row[name])
        period(row["month"])
        check(row["coverage"] in ("full", "partial", "unknown"), "unknown coverage")
        if row["status"] == "observed":
            number(row["value_bp"], 0, 10000)
        else:
            check(row["status"] in ("missing", "withheld", "not_applicable")
                  and row["value_bp"] is None, "invalid missing data")
    else:
        for name in ("project", "group_id", "rule"):
            text(row[name])
        number(row["version"], 1)
        if row["marker"] is not None:
            number(row["marker"], 0, 1)
        row["occurred_at"] = utc(row["occurred_at"])
    return row


def cutoff(meta):
    # Publication does not establish coverage. A file cannot contain a later observation.
    return min(utc(meta[k]) for k in ("available_at", "received_at", "verified_at") if meta[k])


def check_observation(kind, row, limit):
    if kind == "activity":
        check(row["occurred_at"] <= limit, "event after snapshot cutoff")
    else:
        check(row["month"] <= limit[:7], "future observation")


def normalize(packet):
    """Validate a complete, already reviewed input. Do not infer missing times."""
    check(type(packet) is dict and packet.keys() == {*META, "rows"}, "unexpected snapshot fields")
    meta = {k: packet[k] for k in META}
    for name in ("source", "revision", "kind"):
        text(meta[name])
    kind = meta["kind"]
    check(kind in FIELDS, "unknown snapshot kind")
    number(meta["sequence"], 1)
    number(meta["row_count"], 1)
    check(type(packet["rows"]) is list and len(packet["rows"]) == meta["row_count"],
          "incomplete snapshot")
    check(type(meta["artifacts"]) is dict and meta["artifacts"], "missing source digests")
    for name, sha in meta["artifacts"].items():
        text(name)
        check(isinstance(sha, str) and re.fullmatch("[0-9a-f]{64}", sha),
              "invalid source digest")
    for name in ("announced_at", "available_at", "received_at", "verified_at"):
        if meta[name] is not None or name == "verified_at":
            meta[name] = utc(meta[name])
    # An announcement can precede or follow access. Both observation clocks must be credible.
    if meta["received_at"]:
        check(meta["received_at"] <= meta["verified_at"], "verification precedes receipt")

    limit = cutoff(meta)
    rows = sorted((fact(kind, r) for r in packet["rows"]), key=lambda r: key(kind, r))
    previous = None
    for row in rows:
        if previous:
            check(key(kind, row) != key(kind, previous), "duplicate fact")
        if kind == "activity":
            same = previous and previous["project"] == row["project"]
            check(row["version"] == (previous["version"] + 1 if same else 1),
                  "incomplete version chain")
            if same:
                check(previous["occurred_at"] <= row["occurred_at"], "reversed version times")
        check_observation(kind, row, limit)
        previous = row
    return {**meta, "rows": rows}


def revision_digest(snapshot):
    # Delivery times belong to the original receipt. Repeating delivery cannot backdate it.
    return digest({k: v for k, v in snapshot.items() if k not in ("received_at", "verified_at")})


def compare_revisions(old, new):
    """Diff facts by identity. Absence is reported, never converted to zero."""
    check(old["source"] == new["source"] and old["kind"] == new["kind"], "different sources")
    kind = old["kind"]
    left, right = ({key(kind, r): r for r in s["rows"]} for s in (old, new))
    counts = dict(same=0, changed=0, added=0, absent=0)
    changes, fields = [], {}
    for k in sorted(left.keys() | right.keys()):
        a, b = left.get(k), right.get(k)
        if a == b:
            counts["same"] += 1
            continue
        action = "added" if not a else "absent" if not b else "changed"
        counts[action] += 1
        if a and b:
            for field in FIELDS[kind]:
                if a[field] != b[field]:
                    fields[field] = fields.get(field, 0) + 1
        changes.append(dict(key=k, action=action, before=a, after=b))
    return {"counts": counts, "changed_fields": fields, "changes": changes}


def comparison(first, second, threshold_bp=0):
    """Evaluate comparability independently of whether either input was revised."""
    check(key("monthly", first)[:-1] == key("monthly", second)[:-1], "different series")
    number(threshold_bp, 0, 10000)
    reasons = [k for k in BASIS if first[k] != second[k]]
    if period(second["month"]) - period(first["month"]) != 1:
        reasons.append("period_gap")
    if any(r["coverage"] != "full" for r in (first, second)):
        reasons.append("coverage")
    if any(r["status"] != "observed" for r in (first, second)):
        reasons.append("unobserved")
    if reasons:
        return dict(direction="hold", reasons=reasons, delta_bp=None)
    delta = second["value_bp"] - first["value_bp"]
    direction = "flat" if delta == 0 else "up" if delta > 0 else "down"
    if 0 < abs(delta) < threshold_bp:
        direction = "below_threshold"
    return dict(direction=direction, reasons=[], delta_bp=delta)


def adjacent(snapshot):
    check(snapshot["kind"] == "monthly", "expected monthly data")
    rows = snapshot["rows"]
    for a, b in zip(rows, rows[1:]):
        if key("monthly", a)[:-1] == key("monthly", b)[:-1]:
            yield {"series": key("monthly", b)[:-1], "from": a["month"], "to": b["month"],
                   **comparison(a, b)}


def require_window(snapshot, start, end, coverage):
    """Validate the reviewed interval independently of the event and release clocks."""
    check(snapshot["kind"] == "activity", "expected activity data")
    check(type(coverage) is dict and set(coverage) == {
        "release_id", "observed_from", "observed_until", "evidence_sha256"
    }, "hold: reviewed activity coverage required")
    # Identical-file availability is a view over the original rows, never an extension.
    anchor = snapshot.get("row_source")
    release = anchor["release_id"] if anchor else revision_digest(snapshot)
    limit = min(cutoff(snapshot), cutoff(anchor)) if anchor else cutoff(snapshot)
    check(coverage["release_id"] == release, "hold: coverage for another release")
    proof = coverage["evidence_sha256"]
    check(isinstance(proof, str) and re.fullmatch("[0-9a-f]{64}", proof),
          "hold: missing coverage evidence digest")
    lo, hi = utc(coverage["observed_from"]), utc(coverage["observed_until"])
    check(lo < hi <= limit, "hold: invalid coverage interval")
    start, end = utc(start), utc(end)
    check(lo <= start < end <= hi, "hold: window outside reviewed coverage")
    return start, end


def activity(snapshot, start, end, *, coverage=None):
    """UTC half-open interval. Only v1 is a debut, even in a later window."""
    start, end = require_window(snapshot, start, end, coverage)
    rows = [r for r in snapshot["rows"] if start <= r["occurred_at"] < end]
    first = [r for r in rows if r["version"] == 1]
    rules = sorted({r["rule"] for r in rows})
    check(len(rules) <= 1, "mixed marker definitions")
    return dict(start=start, end=end, scope="recorded_versions_only", rule=rules[0] if rules else None,
                projects=len({r["project"] for r in rows}), groups=len({r["group_id"] for r in rows}),
                versions=len(rows), debuts=len(first), revisions=len(rows) - len(first),
                tagged=sum(r["marker"] == 1 for r in rows),
                tagged_debuts=sum(r["marker"] == 1 for r in first),
                unclassified=sum(r["marker"] is None for r in rows))
