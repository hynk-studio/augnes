"""Independent opt-ins for frozen source comparisons. No fetching or journal writes."""
import csv
from decimal import Decimal
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path

import public_support
import series_extract
import support_source
from model import check
from support_series import _compact, _pin


# Identity checks only. Neither an input pin nor a topic grant approves a new view.
TOPICS = "22c4755801a54783b3a02b6fa997bdb39ddde53021ff09858f30f8973a951d5d"
SIGNALS = "3b1499481313462b0f0bf7e8d95df461f060eb929074412eca9bccc26d85fb7e"
MONTHS = tuple(f"2026-{n:02d}" for n in range(4, 11))
PRODUCTS = {"code": "claude_code", "chat": "claude_ai"}


def _roster(env):
    topics = env.get("AGENT_WATCH_TOPICS")
    support = env.get("AGENT_WATCH_SUPPORT")
    if not (isinstance(topics, str) and isinstance(support, str)
            and max(len(topics), len(support)) <= 65536
            and env.get("AGENT_WATCH_TOPICS_REVIEW") == "sha256:" + TOPICS
            and sha256(("augnes.agent-watch.topics.v1\n" + topics).encode()).hexdigest() == TOPICS):
        return None
    # The exact topic digest already binds the reviewed roster and its parent series.
    doc = json.loads(topics)
    if env.get("AGENT_WATCH_REVIEW") == "sha256:" + doc["series"] and _pin(support) == doc["series"]:
        return doc["ids"]


def _selection(path, limit, expected):
    raw = support_source._read(Path(path), limit)
    check(sha256(raw).hexdigest() == expected, "unknown extract")
    return raw


def _matrix(rows, source, ids):
    groups = {}
    for product, month, region, kind, code, label, percent in rows:
        if month in MONTHS and (product, region, kind) == (source, "GLOBAL", "request"):
            support_source._add(groups, month, code, label, percent)
    vectors = []
    for month in MONTHS:
        group = groups.get(month, {})
        check(sorted(group) == ids, "incomplete matching roster")
        vector = [group[code][1] for code in ids]
        check(0 < sum(vector) <= 10000, "invalid source total")
        vectors.append(vector)
    return vectors


def _korea(rows, signals):
    # Only the two complete quarters. Keep the monthly values separate.
    months = MONTHS[:6]
    monthly = {}
    for product, month, region, kind, code, label, percent in rows:
        if month in months and (product, region, kind, code) == (
                "claude_ai", "KOR", "iwa", series_extract.IWA):
            check(month not in monthly, "duplicate activity")
            monthly[month] = Decimal(percent) * 100
    check(len(monthly) == len(months), "missing activity")
    raw = _selection(signals, 65536, SIGNALS)
    values = series_extract.extract("signals_kr", raw, ["2026-04-01", "2026-07-01"])["values"]
    quarterly = [Decimal(share) * 100000 for share in values["source_shares"]]
    check(all(x == int(x) and 0 <= x <= 10000 for x in monthly.values())
          and all(x == int(x) for x in quarterly), "unrepresentable source share")
    return [[int(monthly[m]) for m in months], list(map(int, quarterly))]


def _candidates(env, economic_path, signals_path):
    try:
        ids = _roster(env)
        if not ids or economic_path is None:
            return {}
        raw = _selection(economic_path, 2 * 1024 * 1024, public_support.SELECTION)
        rows = list(csv.reader(StringIO(raw.decode()), strict=True))
        views = {key: _matrix(rows, product, ids) for key, product in PRODUCTS.items()}
    except (OSError, ValueError, csv.Error):
        return {}
    if signals_path is not None:
        try:
            views["korea"] = _korea(rows, signals_path)
        except (OSError, ValueError, csv.Error):
            pass  # An unavailable regional comparison does not invalidate the global panels.
    result = {}
    for key, values in views.items():
        raw = _compact(dict(topics=TOPICS, source=key, values=values))
        result[key] = raw, sha256(("augnes.agent-watch.source.v1\n" + raw).encode()).hexdigest()
    return result


def source_editions(env, economic_path, signals_path=None):
    """Return available candidate digests for independent review."""
    return {key: pin for key, (_, pin) in _candidates(env, economic_path, signals_path).items()}


def source_bindings(env, economic_path, approvals, signals_path=None):
    """Extend the current topic bindings with independently approved bare digests."""
    grants = approvals or {}
    result = dict(env)
    candidates = _candidates(env, economic_path, signals_path) if grants else {}
    for key in (*PRODUCTS, "korea"):
        data = "AGENT_WATCH_" + key.upper()
        review = data + "_REVIEW"
        result.pop(data, None)
        result.pop(review, None)
        grant = grants.get(key)
        if grant is None or env.get("AGENT_WATCH_REVIEW") == "withdrawn":
            continue
        if key in candidates and grant == candidates[key][1]:
            result[data] = candidates[key][0]
            result[review] = "sha256:" + grant
        else:
            result[review] = "withdrawn" if grant == "withdrawn" else "hold"
    return result
