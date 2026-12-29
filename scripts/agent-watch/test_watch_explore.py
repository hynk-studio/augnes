"""Exercise the private question view with synthetic, locally verified editions."""
from calendar import monthrange
from dataclasses import replace
from hashlib import sha256
from io import BytesIO
import json
import re
import tempfile
import unittest
from unittest.mock import patch

from vintage_archive import Archive, SOURCES
from vintage_model import Point
from watch_explore import project, render


def point(month, value, **attrs):
    start = f"2026-{month:02d}-"
    end = monthrange(2026, month)[1]
    return replace(Point("kr-practical", "Guidance", start + "01", start + str(end),
                         value, "messages", "v1", f"row {month}"), **attrs)


class QuestionViewTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.archive = Archive(tmp.name)
        self.enterContext(patch.dict(SOURCES))

    def add(self, name, *points):
        raw = name.encode()
        SOURCES[name] = replace(SOURCES[name], size=len(raw), sha256=sha256(raw).hexdigest(),
                                extract=lambda path: list(points))
        self.archive.ingest(name, BytesIO(raw))

    def test_unavailable_current_edition_never_promotes_history(self):
        empty = project(self.archive)
        self.assertEqual(empty["editions"], {})
        self.assertEqual(empty["revisions"], [])
        self.add("api-june", point(4, "7.33", series="global-support"))
        self.add("api-v1", point(4, "7.84", series="global-support"))
        self.add("signals-v3", point(1, "9.2"))
        self.archive.raw("api-v1").write_bytes(b"broken")
        data = project(self.archive)
        self.assertIn("api-v1", data["unavailable"])
        self.assertEqual(set(data["editions"]), {"api-june", "signals-v3"})
        self.assertEqual(data["revisions"], [])
        self.assertEqual(data["editions"]["signals-v3"]["rows"][0]["value"], "9.2")

    def test_alternate_capture_has_its_own_citation_and_one_logical_slot(self):
        self.add("signals-chart", point(1, "1.2"))
        self.add("signals-chart-2", point(1, "1.2"))
        self.add("signals-v3", point(1, "1.2", method="v2"))
        first = project(self.archive)
        self.assertEqual(set(first["editions"]), {"signals-chart", "signals-v3"})
        ref = first["editions"]["signals-chart"]["rows"][0]["citation"]
        self.archive.raw("signals-chart").unlink()
        second = project(self.archive)
        self.assertNotIn("signals-chart", second["unavailable"])
        revision, = second["revisions"]
        self.assertEqual(revision["prior"], "signals-chart-2")
        self.assertEqual(revision["counts"], {"metadata": 1})
        other = second["editions"]["signals-chart-2"]["rows"][0]["citation"]
        self.assertNotEqual(ref, other)
        self.assertEqual(self.archive.resolve(other)["source"]["source"], "signals-chart-2")
        with self.assertRaises(ValueError):
            self.archive.resolve(ref)

    def test_precision_and_comparison_boundaries_are_local_to_each_series(self):
        self.add("signals-v3", point(1, "0.375"), point(2, "0.323"),
                 point(3, "0.320", method="v2"), point(5, "0.321", method="v2"),
                 point(1, "2.0", series="kr-writing"), point(2, "2.0", series="kr-writing"))
        rows = project(self.archive)["editions"]["signals-v3"]["rows"]
        self.assertEqual([r["delta_pp"] for r in rows], [None, "-0.052", None, None, None, "0.0"])
        self.assertEqual([r["direction"] for r in rows], [None, "down", "hold", "hold", None, "flat"])
        self.assertEqual(rows[2]["reasons"], ["method"])
        self.assertEqual(rows[3]["reasons"], ["nonadjacent"])

    def test_flips_require_both_adjacent_comparisons_and_apply_rounding_margin(self):
        self.add("signals-chart", point(1, "1.2"), point(2, "1.3"), point(3, "1.7"),
                 point(4, "1.8"), point(5, "1.7"))
        self.add("signals-v3", point(1, "1.7"), point(2, "1.5"), point(3, "1.2"),
                 point(4, "1.0", coverage="partial"), point(5, "1.8"))
        revision, = project(self.archive)["revisions"]
        self.assertEqual(revision["comparable"], 2)
        self.assertEqual([f["start"] for f in revision["flips"]], ["2026-01-01", "2026-02-01"])
        self.assertEqual(revision["beyond_rounding"], 1)

    def test_cross_edition_denominator_change_excludes_apparent_flip(self):
        self.add("signals-chart", point(1, "1.2"), point(2, "1.6"))
        self.add("signals-v3", point(1, "2.0", denominator="people"),
                 point(2, "1.0", denominator="people"))
        revision, = project(self.archive)["revisions"]
        self.assertEqual(revision["comparable"], 0)
        self.assertEqual(revision["flips"], [])

    def test_static_and_embedded_records_preserve_the_same_evidence(self):
        label = "응대 </script><test-tag>"
        self.add("signals-v3", point(1, "0.375", label=label))
        data = project(self.archive)
        html = render(data)
        self.assertNotIn("<test-tag>", html)
        evidence, = re.findall(r'<script\b[^>]*id="evidence"[^>]*>(.*?)</script>', html, re.S)
        self.assertEqual(json.loads(evidence), data)
        static = html.replace(evidence, "")
        self.assertIn("응대 &lt;/script&gt;&lt;test-tag&gt;", static)
        self.assertIn("0.375%", static)
        self.assertIn(data["editions"]["signals-v3"]["rows"][0]["citation"], static)
