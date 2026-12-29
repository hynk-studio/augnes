"""Offline, immutable delivery archive. Evidence for review only, with no current pointer."""
from contextlib import nullcontext
from dataclasses import asdict
from datetime import date, datetime, timezone
from decimal import Decimal
from hashlib import file_digest, sha256
import json
from pathlib import Path
import re

from editions import fingerprint, token
from ledger import new_file
from model import check, digest, encode, text, utc
from vintage_model import Point
from vintage_sources import SOURCES


def _day(value):
    day = date.fromisoformat(value)
    check(day.isoformat() == value, "expected ISO day")
    return day


def _validate(points):
    check(0 < len(points) <= 20000, "unexpected number of observations")
    ends = {}
    for p in points:
        token(p.series)
        for v in (p.label, p.denominator, p.method, p.location):
            text(v)
        start, end = _day(p.start), _day(p.end)
        check(ends.get(p.series, date.min) < start <= end, "overlapping or out-of-order observations")
        ends[p.series] = end
        if p.published is not None:
            check(_day(p.published) >= end, "publication precedes observation")
        check(p.coverage in ("full", "partial", "unknown"), "invalid coverage")
        for value in [p.value] if p.se is None else [p.value, p.se]:
            check(re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,12})?", value)
                  and Decimal(value) <= 100, "invalid percentage")


def _descriptor(name):
    s = SOURCES[name]
    return dict(schema="agent-watch.vintage.1", source=name, family=s.family, order=s.order,
                edition=s.edition, url=s.url, credit=s.credit, size=s.size, sha256=s.sha256,
                unit="percent", transformation="selected periods and categories; shares expressed as percentages")


def _verify(raw, source):
    check(raw.is_file() and not raw.is_symlink() and raw.stat().st_size == source.size,
          "absent or incomplete original")
    with raw.open('rb') as f:
        check(file_digest(f, "sha256").hexdigest() == source.sha256, "original digest mismatch")


def _copy(stream, path, source):
    remaining = source.size
    h = sha256()
    with (path.open("wb") if path else nullcontext()) as out:
        while b := stream.read(min(remaining + 1, 1024**2)):
            remaining -= len(b)
            check(remaining >= 0, "delivery larger than reviewed extent")
            if out is not None:
                out.write(b)
            h.update(b)
    check(not remaining and h.hexdigest() == source.sha256, "unreviewed or incomplete delivery")


class Archive:
    """One trusted private directory. A single hard-link install commits each record."""

    def __init__(self, root):
        self.root = Path(root)
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        for directory in (self.root, self.root / "raw", self.root / "records"):
            directory.mkdir(mode=0o700, exist_ok=True)
            check(not directory.is_symlink() and not directory.stat().st_mode & 0o077,
                  "need a private archive directory")

    def raw(self, name):
        return self.root / "raw" / SOURCES[name].sha256

    def record(self, name):
        check(name in SOURCES, "unknown delivery")
        return self.root / "records" / (name + ".json")

    def read(self, name):
        path = self.record(name)
        check(path.is_file() and not path.is_symlink() and path.stat().st_size <= 16 * 1024**2,
              "absent or invalid edition")
        raw = path.read_bytes()
        doc = json.loads(raw)
        check(isinstance(doc, dict) and set(doc) == {"receipt", "digest", "snapshot"}
              and raw == encode(doc).encode(), "malformed edition")
        snap = doc["snapshot"]
        check(isinstance(snap, dict) and set(snap) == {"source", "rows"}
              and doc["digest"] == digest(snap) and snap["source"] == _descriptor(name),
              "edition integrity mismatch")
        rec = doc["receipt"]
        check(isinstance(rec, dict) and set(rec) == {"archived_at", "via", "etag"}
              and utc(rec["archived_at"]) == rec["archived_at"] and rec["via"] in ("local", "https")
              and (rec["etag"] is None or rec["via"] == "https" and valid_etag(rec["etag"])),
              "invalid receipt")
        _validate([Point(**r) for r in snap["rows"]])
        _verify(self.raw(name), SOURCES[name])
        return doc

    def ingest(self, name, stream=None, *, via="local", etag=None):
        """Supply exact bytes or re-index an already stored, pinned original."""
        source, raw = SOURCES[name], self.raw(name)
        check(via in ("local", "https"), "invalid acquisition method")
        if etag is not None:
            check(via == "https" and valid_etag(etag), "invalid validator")
        if stream is not None and raw.exists():
            _copy(stream, None, source)
        elif stream is not None:
            try:
                with new_file(raw) as temp:
                    _copy(stream, temp, source)
            except FileExistsError:
                pass
        target = self.record(name)
        if not target.exists():
            _verify(raw, source)
            points = sorted(source.extract(raw), key=lambda p: (p.series, p.start))
            _validate(points)
            snap = dict(source=_descriptor(name), rows=[asdict(p) for p in points])
            receipt = dict(via=via, archived_at=utc(datetime.now(timezone.utc).isoformat()), etag=etag)
            payload = encode(dict(receipt=receipt, snapshot=snap, digest=digest(snap))).encode()
            check(len(payload) <= 16 * 1024**2, "oversized edition")
            try:
                with new_file(target) as temp:
                    temp.write_bytes(payload)
            except FileExistsError:
                pass
        return self.read(name)

    def status(self, names):
        out = {}
        for name in names:
            try:
                out[name] = summary(self.read(name))
            except (ValueError, OSError, KeyError, TypeError, AttributeError, OverflowError, RecursionError):
                out[name] = dict(state="hold", reason="missing_or_invalid_edition")
        return out

    def resolve(self, citation):
        version, name, expected, series, start = citation.split(":")
        check(version == "aw1", "unknown citation format")
        doc = self.read(name)
        check(fingerprint(expected) == doc["digest"], "citation edition mismatch")
        return select(doc, series, start)


def summary(doc):
    s = doc["snapshot"]
    return dict(state="archived", source=s["source"]["source"], edition=s["source"]["edition"],
                sha256=s["source"]["sha256"], observations=len(s["rows"]),
                digest=doc["digest"], receipt=doc["receipt"])


def valid_etag(value):
    return isinstance(value, str) and re.fullmatch(r'(?:W/)?"[!#-~]{0,256}"|0x[0-9A-F]{1,32}', value) is not None


def reference(doc, point):
    return ":".join(("aw1", doc["snapshot"]["source"]["source"], doc["digest"],
                     point["series"], point["start"]))


def select(doc, series, start):
    snap = doc["snapshot"]
    for p in snap["rows"]:
        if (p["series"], p["start"]) == (series, start):
            return dict(citation=reference(doc, p), source=snap["source"], point=p)
    raise ValueError("observation absent in this edition")
