"""Synthetic originals, no network or publication."""
from dataclasses import replace
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from model import encode
from vintage_archive import Archive, SOURCES, select
from vintage_model import Point
from vintage_read import difference, render, trend

SPEC = spec_from_file_location("acquire", Path(__file__).resolve().parents[1] / "agent-watch-acquire.py")
client = module_from_spec(SPEC)
SPEC.loader.exec_module(client)


def point(month, value, **kw):
    day = f"2026-{month:02d}"
    end = [31, 28, 31, 30, 31][month - 1]
    p = Point("kr-work", "A <topic>", day + "-01", f"{day}-{end}", value,
              "work messages", "A", f"row {month}")
    return replace(p, **kw)


def source(data, points, seq):
    return replace(SOURCES["signals-v3"], size=len(data), order=seq, sha256=sha256(data).hexdigest(),
                   extract=lambda path: points)


class Network:
    def __init__(self, data=None, validator='"v1"'):
        self.data = data
        self.validator = validator
        self.calls = []

    def open(self, request, timeout):
        self.calls.append(dict(request.header_items()))
        headers = {"ETag": self.validator}
        if self.data is None:
            raise HTTPError(request.full_url, 304, "Not modified", headers, BytesIO())
        stream = BytesIO(self.data)
        stream.status = 200
        stream.headers = headers
        return stream


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.archive = Archive(tmp.name)
        old = [point(1, "0.375"), point(3, "0"), point(4, "2")]
        new = [point(1, "0.323"), point(2, "0.33"), point(3, "0.00", method="B"),
               point(5, "7"), point(1, "7", series="new")]
        sources = {"first": source(b"old", old, 1), "second": source(b"new", new, 2)}
        p = patch.dict(SOURCES, sources)
        p.start()
        self.addCleanup(p.stop)

    def test_delivery_and_conflict_are_atomic(self):
        a = self.archive
        for payload in [b"ol", b"bad", b"old!"]:
            with self.assertRaises(ValueError):
                a.ingest("first", BytesIO(payload))
            self.assertFalse(a.record("first").exists() or a.raw("first").exists())
        doc = a.ingest("first", BytesIO(b"old"))
        with patch("vintage_archive.new_file", side_effect=AssertionError):
            self.assertEqual(doc, a.ingest("first", BytesIO(b"old")))
            with self.assertRaises(ValueError):
                a.ingest("first", BytesIO(b"bad"))
        self.assertEqual(doc, a.read("first"))

    def test_two_editions_restore_exact_citation_and_do_not_imply_a_trend(self):
        a = self.archive
        old = a.ingest("first", BytesIO(b"old"))
        original = select(old, "kr-work", "2026-01-01")
        new = a.ingest("second", BytesIO(b"new"))
        change = difference(old, new)
        self.assertEqual(change["counts"], dict(revised=1, new_period=1, new_series=1,
                                                backfill=1, metadata=1, absent=1))
        revised = next(c for c in change["changes"] if c["kind"] == "revised")
        self.assertEqual(revised["prior"], original["citation"])
        self.assertEqual(a.resolve(revised["current"])["point"]["value"], "0.323")
        self.assertEqual(Archive(a.root).resolve(revised["prior"]), original)
        with self.assertRaises(ValueError):
            a.resolve(revised["prior"].replace(":first:", ":second:"))
        with self.assertRaises(ValueError):
            difference(new, old)
        with self.assertRaises(ValueError):
            difference(old, old)
        html = render(original)
        self.assertIn("A &lt;topic&gt;", html)
        self.assertEqual(json.loads(html.split('id="evidence">')[1].split("</script>")[0]), original)

    def test_comparison_guards_and_precision(self):
        new = self.archive.ingest("second", BytesIO(b"new"))
        def compare(i, j):
            return trend(new, "kr-work", f"2026-0{i}-01", f"2026-0{j}-01")
        self.assertEqual(compare(1, 2)["delta_pp"], "0.007")
        self.assertIn("Up 0.007 percentage points", render(compare(1, 2)))
        self.assertEqual(compare(2, 3)["reasons"], ["method"])
        self.assertIn("The measurement method changed.", render(compare(2, 3)))
        self.assertIsNone(compare(3, 5)["delta_pp"])
        self.assertIn("nonadjacent", compare(3, 5)["reasons"])
        for attr in ("coverage", "denominator", "label"):
            new = self.archive.read("second")
            new["snapshot"]["rows"][0][attr] = "partial"
            self.assertEqual(compare(1, 2)["reasons"], [attr])

    def test_failures_are_confined_to_source(self):
        a = self.archive
        a.ingest("first", BytesIO(b"old"))
        b = a.ingest("second", BytesIO(b"new"))
        a.raw("first").write_bytes(b"bad")
        status = a.status(["first", "second", "missing"])
        self.assertEqual([r["state"] for r in status.values()], ["hold", "archived", "hold"])
        self.assertEqual(b, a.read("second"))
        a.raw("first").unlink()
        with self.assertRaises(ValueError):
            a.read("first")
        doc = a.read("second")
        doc["receipt"]["etag"] = "unexpected"
        a.record("second").write_text(encode(doc))
        self.assertEqual(a.status(["second"])["second"]["state"], "hold")
        a.record("second").write_bytes(b"{}")
        self.assertEqual(a.status(["second"])["second"]["state"], "hold")

    def test_explicit_budget_conditional_read_and_bad_responses(self):
        a = self.archive
        first = Network(b"old")
        with self.assertRaises(ValueError):
            client.acquire(a, "first", 2, opener=first)
        self.assertFalse(first.calls)
        with self.assertRaises(ValueError):
            client.acquire(a, "first", 3, opener=Network())
        before = client.acquire(a, "first", 3, opener=first)
        second = Network()
        after = client.acquire(a, "first", 3, opener=second)
        self.assertEqual(second.calls[0]["If-none-match"], '"v1"')
        self.assertEqual(after["received_bytes"], 0)
        self.assertEqual(before["digest"], after["digest"])
        for response in [Network(validator='"v2"'), Network(b"new"), Network(b"old!")]:
            with self.assertRaises(ValueError):
                client.acquire(a, "first", 3, opener=response)
        self.assertEqual(before["digest"], a.read("first")["digest"])
        a.raw("first").unlink()
        with self.assertRaises(ValueError):
            client.acquire(a, "first", 3, opener=second)
        self.assertEqual(len(second.calls), 1)

    def test_unreviewed_redirect_is_refused(self):
        with self.assertRaises(ValueError):
            client.SourceRedirect("cdn.openai.com").redirect_request(
                None, None, 302, "moved", {}, "https://other.invalid/archive")
