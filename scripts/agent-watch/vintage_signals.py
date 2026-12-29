"""Korean Signals aggregates from the v3 ZIP and the August 2026 chart."""
import csv
from datetime import date, timedelta
from decimal import Decimal
from hashlib import sha256
from io import StringIO
import json
import re
from zipfile import BadZipFile, ZipFile, ZIP_DEFLATED, ZIP_STORED
import zlib

from model import check
from refresh import unique_object
from series_extract import IWA
from vintage_model import Point


ROOT = "public_release_csv/"
TOPIC = "share_of_messages_by_topic_country_month.csv"
WORK = "share_of_work_related_messages_by_onet_iwa_country_quarter.csv"
GUIDE = "920b7def1a6e531f767f89038e3f941716ac7764a1cac2451e20041bbcc99ba2"
# SHA-256 of the 165 published IWA names including Other IWA, sorted and joined with LF.
ROSTER = "c7871472c2632c6034b62011d676892644ae38622b6a04f5769d63f1dff3c93a"
LOOKUP = {
    "multimedia": ("Multimedia", "kr-multimedia"),
    "other": ("Other/Unknown", "kr-other"),
    "practical_guidance": ("Practical Guidance", "kr-practical"),
    "seeking_information": ("Seeking information", "kr-information"),
    "self_expression": ("Self-expression", "kr-expression"),
    "technical_help": ("Technical help", "kr-technical"),
    "writing": ("Writing", "kr-writing"),
}
TOPICS = dict(LOOKUP.values())
MONTHLY = "All messages on personal ChatGPT plans in Korea"
QUARTERLY = "Work-related messages on personal ChatGPT plans in Korea"


def _advance(day, months):
    years, month = divmod(day.month - 1 + months, 12)
    return date(day.year + years, month + 1, 1)


def _panel(groups, method, *, work=False):
    result = []
    expected = date(2025, 1, 1) if work else date(2024, 7, 1)
    for day, group in sorted(groups.items()):
        check(day == expected, "missing or misaligned Signals period")
        expected = _advance(day, 3 if work else 1)
        end = expected - timedelta(days=1)
        if work:
            check(len(group) == 165 and IWA in group and
                  sha256("\n".join(sorted(group)).encode()).hexdigest() == ROSTER,
                  "review Signals work activity roster")
        else:
            check(group.keys() == TOPICS.keys(), "incomplete Signals topic roster")
        # Each published fraction is rounded independently to 5 or 3 decimal places.
        total = sum(value for value, _ in group.values())
        check(abs(total - 1) <= len(group) * Decimal("0.000005" if work else "0.0005"),
              "invalid Signals share total")
        for key in [IWA] if work else TOPICS:
            value, location = group[key]
            result.append(Point("kr-work" if work else TOPICS[key],
                                "Respond to customer problems or inquiries." if work else key,
                                day.isoformat(), end.isoformat(), format(value * 100, ".3f" if work else ".1f"),
                                QUARTERLY if work else MONTHLY, method, location))
    return result


def _member(archive, name, limit):
    info = archive.getinfo(ROOT + name)
    check(info.compress_type in (ZIP_STORED, ZIP_DEFLATED) and
          not info.flag_bits & 1 and 0 < info.file_size <= limit, "unsupported Signals member")
    with archive.open(info) as stream:
        data = stream.read(limit + 1)
    check(len(data) == info.file_size, "truncated Signals member")
    return data


def _table(archive, name):
    work = name == WORK
    header = ["quarter", "country", "iwa_cleaned"] if work else ["month", "country", "topic"]
    reader = csv.reader(StringIO(_member(archive, name, 8 << 20).decode(), newline=""), strict=True)
    check(next(reader, []) == header + ["share_of_messages"], "unexpected Signals columns")
    periods, groups = set(), {}
    for n, (start, country, label, raw) in enumerate(reader, 2):
        check(re.fullmatch(r"[0-9]{4}-[0-9]{2}-01", start) and re.fullmatch("[A-Z]{2}", country),
              "invalid Signals period or country")
        day = date.fromisoformat(start)
        check(2024 <= day.year <= 2100, "unexpected Signals calendar")
        periods.add(day)
        if country != "KR":
            continue
        group = groups.setdefault(day, {})
        check(label not in group and len(group) < 165, "duplicate or unexpected Signals activity")
        check(re.fullmatch(r"[01]\.[0-9]{5}" if work else r"[01]\.[0-9]{3}", raw)
              and Decimal(raw) <= 1, "invalid Signals fraction")
        group[label] = Decimal(raw), f"{name} row {n}"
    check(groups and groups.keys() == periods, "missing Korean Signals period")
    return _panel(groups, "signals-v3", work=work)


def extract(path):
    """Require the reviewed v3 dictionary, a complete history and a shared quarter end."""
    check(path.stat().st_size <= 16 << 20, "oversized Signals ZIP")
    try:
        with ZipFile(path) as archive:
            names = archive.namelist()
            check(len(set(names)) == len(names) <= 128, "duplicate or excessive Signals members")
            check(sha256(_member(archive, "README.pdf", 2 << 20)).hexdigest() == GUIDE,
                  "review Signals dictionary")
            topics, work = _table(archive, TOPIC), _table(archive, WORK)
    except (BadZipFile, KeyError, RuntimeError, EOFError, zlib.error, csv.Error) as err:
        raise ValueError("invalid Signals ZIP") from err
    check(topics[-1].end == work[-1].end >= "2026-09-30", "incomplete Signals v3 coverage")
    return topics + work


def extract_chart(path):
    """Decode the chart as data. Check the index lookups without executing page code."""
    with path.open("rb") as src:
        raw = src.read((4 << 20) + 1)
    check(len(raw) <= 4 << 20, "oversized Signals chart")
    text = raw.decode()
    marker = '"vegaLiteSpec":{"data":{"values":[{"c":"GLOBAL","m":0,"t":0,'
    escaped = json.dumps(marker)[1:-1]
    check(text.count(escaped) == 1 and "August 6, 2026" in text, "unrecognized Signals chart")
    index = text.index(escaped)
    prefix = '<script>self.__next_f.push([1,'
    start = text.rindex(prefix, 0, index) + len(prefix)
    end = text.index("])</script>", index)
    try:
        payload = json.loads(text[start:end])
        check(type(payload) is str and payload.count(marker) == 1, "unexpected chart container")
        decoder = json.JSONDecoder(parse_float=Decimal, object_pairs_hook=unique_object)
        chart, _ = decoder.raw_decode(payload, payload.index(marker) + len('"vegaLiteSpec":'))
        return _chart_rows(chart)
    except (AttributeError, TypeError, KeyError, RecursionError) as err:
        raise ValueError("invalid Signals chart") from err


def _chart_rows(chart):
    months = [_advance(date(2024, 7, 1), i) for i in range(24)]
    labels = list(LOOKUP)
    transforms = [item for item in chart["transform"]
                  if item.get("as") in ("month", "topic", "share_of_messages", "country")]
    check(transforms == [
        {"as": "month", "calculate": json.dumps([d.isoformat()[:7] for d in months],
                                                 separators=(",", ":")) + "[datum.m]"},
        {"as": "topic", "calculate": json.dumps(labels, separators=(",", ":")) + "[datum.t]"},
        {"as": "share_of_messages", "calculate": "datum.v"},
        {"as": "country", "calculate": "datum.c"}], "review Signals chart definitions")
    groups = {}
    for n, row in enumerate(chart["data"]["values"], 1):
        if row["c"] != "KR":
            continue
        m, t, value = row["m"], row["t"], row["v"]
        check(type(m) is int and 0 <= m < 24 and type(t) is int and 0 <= t < 7,
              "invalid Signals chart index")
        check(type(value) in (int, Decimal) and 0 <= value <= 1 and
              Decimal(value).as_tuple().exponent >= -3, "invalid Signals chart fraction")
        group = groups.setdefault(months[m], {})
        name = LOOKUP[labels[t]][0]
        check(name not in group, "duplicate Signals chart value")
        group[name] = Decimal(value), f"Topic chart data row {n}"
    check(len(groups) == 24, "incomplete Signals chart history")
    return _panel(groups, "signals-chart-2026-08-06")
