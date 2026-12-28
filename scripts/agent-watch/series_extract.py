"""Two adjacent periods from a host-reviewed CSV extract. No network or file access."""
import csv
from datetime import date, timedelta
from decimal import Decimal
from io import StringIO
import re

from model import check, number


HEADERS = {
    "signals_kr": "quarter,country,iwa_cleaned,share_of_messages",
    "x402": "day,usd,gross,tx,resources,hosts,listed,listed_hosts,resources_gap,hosts_gap",
    "wiki_ko": "timestamp,views",
}
IWA = "4.A.4.a.8.I03"
TRANSITION = date(2026, 11, 21)


def _date(value):
    check(isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value),
          "expected ISO calendar date")
    return date.fromisoformat(value)


def _quarter(value):
    day = _date(value)
    check(day.day == 1 and day.month in (1, 4, 7, 10), "expected quarter start")
    return day


def _count(value):
    check(re.fullmatch(r"[0-9]+", value), "expected nonnegative count")
    count = int(value)
    number(count, 0)
    return count


def _cell(kind, row):
    if kind == "signals_kr":
        start, country, topic, raw = row
        check(country == "KR" and (topic == "Other IWA" or
              re.fullmatch(r"4\.[A-Z]\.[0-9]+\.[a-z]\.[0-9]+\.I[0-9]{2}", topic)),
              "unexpected geography or activity")
        # The extract also uses scientific notation for small shares.
        check(re.fullmatch(r"[0-9]{1,6}(?:\.[0-9]{1,12})?(?:[eE]-?[0-9]{1,2})?", raw),
              "invalid message share")
        share = Decimal(raw)
        check(0 <= share <= 1, "share outside [0, 1]")
        return _quarter(start), topic, share
    if kind == "x402":
        # A missing directory listing says nothing about the settlement count.
        return _date(row[0]), None, _count(row[3])
    stamp, views = row
    check(re.fullmatch(r"[0-9]{8}00", stamp), "expected daily pageview timestamp")
    return date.fromisoformat(stamp[:8]), None, _count(views)


def _select(kind, raw, keys):
    check(isinstance(raw, bytes), "expected CSV bytes")
    reader = csv.reader(StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    header = HEADERS[kind].split(",")
    seen, selected = set(), {}
    try:
        check(next(reader, None) == header, "unexpected extract columns")
        for n, row in enumerate(reader, start=1):
            check(len(row) == len(header), "invalid record length")
            day, topic, value = _cell(kind, row)
            key = day, topic
            check(key not in seen, "duplicate observation")
            seen.add(key)
            if key in keys:
                selected[key] = n, value, row[-1]
    except csv.Error as exc:
        raise ValueError("malformed CSV") from exc
    check(len(selected) == 2, "missing selected observation")
    return [selected[k] for k in keys], len(seen)


def extract(kind, raw, periods):
    """Dates identify quarter starts or measured UTC days. Rows exclude the header."""
    check(isinstance(kind, str) and kind in HEADERS, "unsupported extract")
    check(type(periods) is list and len(periods) == 2, "expected two periods")
    quarterly = kind == "signals_kr"
    first, last = map(_quarter if quarterly else _date, periods)
    if quarterly:
        check((last.year - first.year) * 12 + last.month - first.month == 3,
              "expected adjacent quarters")
        keys = [(day, IWA) for day in (first, last)]
    else:
        check(last - first == timedelta(days=1), "expected adjacent days")
        if kind == "x402":
            check(first >= TRANSITION and last < date.max, "outside full settlement windows")
            keys = [(day + timedelta(days=1), None) for day in (first, last)]
        else:
            keys = [(day, None) for day in (first, last)]

    cells, count = _select(kind, raw, keys)
    a, b = (cell[1] for cell in cells)
    if quarterly:
        sample = dict(topic_id=IWA, label="Handling customer inquiries · KR work messages",
                      product="ChatGPT personal plans", geo="KR", metric="message-share",
                      population="Work-related messages on personal plans in KR",
                      excludes="Enterprise and Codex", sampling="Published quarterly aggregates",
                      taxonomy="O*NET IWA", method="OpenAI Signals v3.0",
                      denominator="Work-related personal-plan messages in KR for that quarter")
        values = dict(observed=[float(a * 100), float(b * 100)], unit="percent",
                      delta=float((b - a) * 100), delta_unit="percentage points",
                      source_shares=[cell[2] for cell in cells])
        limits = "The country code does not identify message language or unique people."
        recheck = "Check quarter coverage, IWA mapping and the work-message denominator."
    elif kind == "x402":
        sample = dict(topic_id="x402-transfers", label="x402 settlement transfers",
                      product="x402", geo="network", metric="settlement-count",
                      population="Observed x402 transfers", excludes="Short transition window",
                      sampling="Daily settlement totals", taxonomy="Agent Economy Report",
                      method="Collection after 2026-11-21 covers the preceding UTC day",
                      denominator="One complete UTC day")
        values = dict(observed=[a, b], unit="transfers", delta=b - a, delta_unit="transfers",
                      collection_days=[day.isoformat() for day, _ in keys])
        limits = "Transfers do not identify autonomous buyers or reveal their tasks."
        recheck = "Check collection windows, coverage and any recomputed settlement totals."
    else:
        sample = dict(topic_id="ko-pageviews-translation", label="Korean Wikipedia · 번역",
                      product="ko.wikipedia.org", geo="all", metric="pageviews",
                      population="All-access user-classified pageviews of 번역",
                      excludes="Requests classified as automated or spider",
                      sampling="Daily aggregate", taxonomy="Wikimedia Pageviews",
                      method="Per-article, all-access, user, daily", denominator="One UTC day")
        values = dict(observed=[a, b], unit="pageviews", delta=b - a, delta_unit="pageviews")
        limits = "Pageviews do not count distinct readers. Undetected automation may remain."
        recheck = "Check article moves, redirects, access filters and complete daily coverage."
    sample.update(status="observed", unit=values["unit"])
    values["periods"] = list(periods)
    return dict(sample=sample, values=values, records=[cell[0] for cell in cells],
                row_count=count, limits=limits, recheck=recheck)
