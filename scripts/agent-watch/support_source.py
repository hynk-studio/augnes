"""Read the reviewed selection or one bounded local Economic Index delivery."""
from calendar import monthrange
import csv
from datetime import date, timedelta
from functools import lru_cache
from hashlib import sha256
from io import StringIO
import json
import re

from editions import fingerprint
from model import check, number, period, text
import public_support as initial
from refresh import unique_object


SCHEMA = dict(date_start="Date", date_end="Date", geo_id="String", geo_level="String",
              category_name="String", hierarchy_level="Int64", metric_id="String",
              value="Float64", node_name="String", node_external_id="String")
PRIMARY_KEY = ["date_start", "geo_level", "geo_id", "category_name", "hierarchy_level",
               "node_external_id", "metric_id"]
METHOD = "612b55859390db02de947262cca08dd11c0b0c3c"
GUIDE = "098a6b0cb4881711ea42b5af07892bec7a0b78403bd90c72c1a1c372451acf72"
MAX_BYTES = 512 * 1024 * 1024
MAX_ROWS = 4_000_000
MAX_MANIFEST = 65536


def _read(path, limit):
    with path.open("rb") as stream:
        data = stream.read(limit + 1)
    check(len(data) <= limit, "file too large")
    return data


def _add(months, month, topic, label, value):
    check(re.fullmatch(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", topic), "invalid topic")
    text(label)
    check(len(label) <= 512 and re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,2})?", value),
          "invalid topic label or share")
    whole, _, frac = value.partition(".")
    bp = int(whole) * 100 + int(frac.ljust(2, "0"))
    number(bp, 0, 10000)
    group = months.setdefault(month, {})
    check(len(months) <= 120 and len(group) < 256, "unexpected selection size")
    check(topic not in group, "duplicate topic in period")
    group[topic] = [label, bp]


def baseline(path, *, first=initial.MONTHS[0]):
    """Retain all peers from the same byte-pinned selection as the initial compiler."""
    raw = _read(path, 2 * 1024 * 1024)
    check(sha256(raw).hexdigest() == initial.SELECTION, "unrecognized selection")
    months = {}
    for source, month, region, kind, topic, label, value in csv.reader(StringIO(raw.decode()), strict=True):
        if (source, region, kind) == ("1p_api", "GLOBAL", "request") and first <= month <= initial.MONTHS[-1]:
            _add(months, month, topic, label, value)
    return dict(revision=initial.REVISION, sha256=initial.ORIGINAL, release=initial.MONTHS[-1],
                version="1.0", method=METHOD, guide=GUIDE, months=months)


def _nonfinite(token):
    raise ValueError("non-finite manifest value")


def metadata(manifest_path, revision):
    """Accept a host-selected path or its exact pinned bytes. Never follow paths in the file."""
    try:
        raw = manifest_path if isinstance(manifest_path, bytes) else _read(manifest_path, MAX_MANIFEST)
        check(len(raw) <= MAX_MANIFEST, "manifest too large")
        doc = json.loads(raw.decode(), object_pairs_hook=unique_object, parse_constant=_nonfinite)
        release, version = doc["release"], doc["version"]
        period(release)
        first = date.fromisoformat(release + "-01")
        last = first.replace(day=monthrange(first.year, first.month)[1])
        check(release >= initial.MONTHS[0] and doc["data_through"] == last.isoformat(),
              "release does not match coverage")
        check(re.fullmatch(r"[1-9][0-9]*\.(0|[1-9][0-9]*)", version), "invalid release version")
        check(doc["schema"] == SCHEMA and doc.get("primary_key", PRIMARY_KEY) == PRIMARY_KEY,
              "unsupported source schema")
        source, guide = doc["files"]["1p_api.csv"], doc["files"]["README.md"]
        number(source["rows"], 1, MAX_ROWS)
        provenance = doc["provenance"]
        check(provenance.get("release", release) == release, "inconsistent provenance")
        method = provenance["methodology_commit"]
        for commit in (revision, method):
            check(re.fullmatch("[0-9a-f]{40}", commit), "invalid source revision")
        return dict(revision=revision, sha256=fingerprint(source["sha256"]), rows=source["rows"],
                    release=release, version=version, method=method, guide=fingerprint(guide["sha256"]))
    except (KeyError, TypeError, AttributeError, RecursionError) as exc:
        raise ValueError("invalid source manifest") from exc


def _lines(stream, digest):
    size = 0
    while line := stream.readline(65537):
        size += len(line)
        check(size <= MAX_BYTES and len(line) <= 65536, "delivery exceeds input limits")
        digest.update(line)
        yield line.decode()


@lru_cache(maxsize=128)
def _exclusive_end(start):
    day = date.fromisoformat(start)
    check(day.isoformat() == start and day.day == 1, "expected month start")
    return (day + timedelta(days=monthrange(day.year, day.month)[1])).isoformat()


def ingest(csv_path, manifest_path, revision, *, first=initial.MONTHS[0]):
    """Hash the exact CSV bytes being parsed. Keep absent cells and periods absent."""
    source = metadata(manifest_path, revision)
    expected = source.pop("rows")
    digest, months, count = sha256(), {}, 0
    try:
        with csv_path.open("rb") as stream:
            rows = csv.reader(_lines(stream, digest), strict=True)
            check(next(rows, None) == list(SCHEMA), "unexpected supplier columns")
            for count, row in enumerate(rows, 1):
                check(count <= expected, "extra rows")
                start, end, geo, level, category, depth, metric, value, label, topic = row
                check(start[:7] <= source["release"] and end == _exclusive_end(start),
                      "expected a full month in this release with exclusive end")
                if (geo, level, category, depth, metric) != ("GLOBAL", "global", "request", "2", "pct"):
                    continue
                if start[:7] >= first:
                    _add(months, start[:7], topic, label, value)
    except (csv.Error, OverflowError) as exc:
        raise ValueError("malformed supplier CSV") from exc
    check(count == expected and digest.hexdigest() == source["sha256"], "CSV does not match manifest")
    return dict(source, months=months)
