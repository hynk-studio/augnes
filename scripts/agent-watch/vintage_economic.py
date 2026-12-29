"""Select monthly cells from the reviewed June and December Economic Index files.

The archive binds each product to its upstream file digest. The global CSV
schema by itself cannot distinguish first-party requests from Claude Code.
"""
from datetime import date, timedelta
from decimal import Decimal
from hashlib import sha256
import re

import delivery_extract
from model import check, digest
from public_support import SUPPORT
import release_update
from series_extract import IWA
import support_source as supplier
from vintage_model import Point


def _calendar(first, legacy):
    start = "2026-04-01" if legacy else first
    last = "2026-05-01" if legacy else "2026-10-01"
    windows = {}
    while start <= last:
        windows[start] = supplier._exclusive_end(start)
        start = windows[start]
    return windows


def _records(path, filename, windows):
    max_rows, max_bytes = delivery_extract.LIMITS[filename]
    with path.open("rb") as stream:
        records = delivery_extract._rows(stream, sha256(), max_bytes)
        check(next(records, None) == list(supplier.SCHEMA), "unexpected Economic Index columns")
        for n, row in enumerate(records, 2):
            check(n <= max_rows + 1 and len(row) == len(supplier.SCHEMA), "invalid delivery row")
            check(windows.get(row[0]) == row[1], "unexpected Economic Index period")
            yield n, row


def _end(exclusive):
    return (date.fromisoformat(exclusive) - timedelta(days=1)).isoformat()


def extract_api(path, *, legacy=False):
    """Keep the reported sample share for each major topic, without rescaling."""
    windows = _calendar("2026-04-01", legacy)
    groups, locations = {}, {}
    for n, row in _records(path, "1p_api.csv", windows):
        start, _, geo, level, category, depth, metric, value, label, topic = row
        check(geo == "GLOBAL" and level == "global", "expected worldwide API delivery")
        if (category, depth, metric) == ("request", "2", "pct"):
            supplier._add(groups, start, topic, label, value)
            locations[start, topic] = f"CSV record {n}"

    points = []
    for start, stop in windows.items():
        group = groups.get(start, {})
        check(len(group) == 20 and digest({k: v[0] for k, v in group.items()}) == release_update.ROSTER,
              "incomplete or changed API topic roster")
        check(0 < sum(v[1] for v in group.values()) <= 10000, "invalid API topic total")
        method = "aei-june-api" if legacy else (
            "aei-v1-api" if start < "2026-08-01" else "aei-v1-api-background-filter")
        for topic, (label, bp) in sorted(group.items()):
            points.append(Point(
                "global-support" if topic == SUPPORT else "global-" + topic,
                label, start, _end(stop), f"{bp // 100}.{bp % 100:02d}",
                "Sampled first-party API requests worldwide, excluding Claude Code",
                method, locations[start, topic],
                coverage="partial" if start == "2026-04-01" else "full"))
    return points


def _chat_method(start, legacy):
    if legacy:
        return "aei-june-chat"
    if start < "2024-06-01":
        return "aei-v1-chat-lower-location-coverage"
    if start < "2026-04-01":
        return "aei-v1-chat"
    if start < "2026-09-01":
        return "aei-v1-chat-cowork"
    if start < "2026-10-01":
        return "aei-v1-chat-cross-midnight"
    return "aei-v1-chat-joint-sampling"


def extract_chat(path, *, legacy=False):
    """Select the Korean IWA from all sampled Claude.ai use, including non-work."""
    windows = _calendar("2024-04-01", legacy)
    points = {}
    for n, row in _records(path, "claude_ai.csv", windows):
        if row[2] != "KOR" or row[9] != IWA or row[3:7] != ["country", "onet", "2", "pct"]:
            continue
        start, stop, value, label = row[0], row[1], row[7], row[8]
        check(start not in points, "duplicate Korean customer activity")
        check(label == "Respond to customer problems or inquiries.", "changed activity label")
        check(re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,2})?", value) and Decimal(value) <= 100,
              "invalid Korean activity share")
        points[start] = Point(
            "kr-chat", label, start, _end(stop), f"{Decimal(value):.2f}",
            "Sampled Claude.ai use in South Korea, including non-work",
            _chat_method(start, legacy), f"CSV record {n}",
            coverage="partial" if start == "2026-04-01" else "full")
    check(points.keys() == windows.keys(), "missing Korean customer activity")
    return [points[start] for start in windows]
