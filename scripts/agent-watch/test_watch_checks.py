"""Synthetic regressions for the private review, with no upstream files."""
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from watch_checks import (FILES, classify, clears_rounding, edition_tests, inventory,
                          pinned, resolve, review, routing, timelines)
from watch_explore import render


def point(day, value, **changes):
    row = dict(start=day, end=day, value=value, series="x", label="topic",
               method="sample", coverage="full", denominator="D")
    return dict(row, **changes)


def editions():
    return {"signals-v3": dict(digest="v3", rows=[
        point("2026-01-01", "1.0"), point("2026-01-02", "1.5"), point("2026-01-03", "1.2")])}


class ChecksTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def test_zero_and_rounding(self):
        self.assertEqual(classify(0, -1), "tie")
        self.assertEqual(classify(None, 1), "hold")
        self.assertFalse(clears_rounding(Decimal("0.055"), point("", "1.00"), point("", "1.0")))
        self.assertTrue(clears_rounding(Decimal("-0.056"), point("", "1.00"), point("", "1.0")))

    def test_time_window_and_break(self):
        docs = editions()
        window = timelines(docs)[0]["windows"][0]
        self.assertEqual((window["short"], window["long"], window["status"]), ("-0.3", "0.2", "flip"))
        self.assertTrue(window["beyond_rounding"])
        for key, value in (("coverage", "partial"), ("method", "other"), ("end", "2025-12-29"),
                           ("denominator", "new"), ("label", "changed")):
            docs = editions()
            docs["signals-v3"]["rows"][0][key] = value
            window = timelines(docs)[0]["windows"][0]
            self.assertEqual((window["short"], window["long"], window["status"]), ("-0.3", None, "hold"))

    def test_cross_edition_checks_both_endpoints(self):
        docs = editions()
        docs["signals-chart"] = dict(rows=[point("2026-01-01", "1.3"), point("2026-01-02", "1.0")])
        view = dict(editions=docs, revisions=[dict(prior="signals-chart", current="signals-v3")])
        def test():
            return next(edition_tests(view))["windows"][0]["status"]
        self.assertEqual(test(), "flip")
        for row in docs["signals-chart"]["rows"]:
            row["denominator"] = "other"
            self.assertEqual(test(), "hold")
            row["denominator"] = "D"

    def test_source_counts_include_history_only_once(self):
        docs = editions()
        docs["signals-chart"] = dict(digest="old", rows=[point("2026-01-01", "1.0")])
        docs["api-june"] = dict(digest="old", rows=[point("2026-01-01", "0.5")])
        rows = {s["key"]: s for s in inventory(dict(editions=docs), [])}
        self.assertEqual(rows["openai"]["count"], 4)
        self.assertEqual(rows["openai"]["remaining"], 1)
        self.assertEqual(rows["anthropic"]["questions"], [])
        self.assertEqual(rows["anthropic"]["retained"], 1)
        self.assertTrue(all(s["state"] == "hold" and not s["publish"] for s in rows.values()))

    def test_policy_is_never_release_authority(self):
        view = dict(editions=editions(), revisions=[])
        path = self.dir / "rights.json"
        path.write_text(json.dumps([dict(key="openai", state="metric")]))
        with patch.dict(FILES, rights=sha256(path.read_bytes()).hexdigest()):
            result = review(view, self.dir)
            self.assertFalse(result["approved_for_release"])
            self.assertEqual(result["sources"][1]["state"], "metric")
            self.assertFalse(result["sources"][1]["publish"])
            path.write_bytes(path.read_bytes()+b" ")
            self.assertTrue(all(s["state"] == "hold" for s in review(view, self.dir)["sources"]))

    def test_pinned_comparison_reference(self):
        path = self.dir / "sensitivity.json"
        path.write_text(json.dumps(dict(source={}, pairs=[dict(prior="a", current="b", rows=[1, 2])])))
        digest = sha256(path.read_bytes()).hexdigest()
        with patch.dict(FILES, sensitivity=digest):
            ref = f"stress1:{digest}:0:1"
            self.assertEqual(resolve(self.dir, ref)["selection"], 2)
            for variant in (ref+"0", ref.replace(":0:", ":00:"), ref[:-1]+"-1", ref.replace(digest,"x")):
                with self.assertRaises((ValueError, IndexError)):
                    resolve(self.dir, variant)
            path.write_text("{}")
            self.assertIsNone(pinned(self.dir, "sensitivity"))
            with self.assertRaises(ValueError):
                resolve(self.dir, ref)

    def test_routing_uses_unrounded_changes(self):
        def window(a, b):
            return dict(rows=[dict(label="t", fraction=a), dict(label="g", fraction=b)])
        study = dict(groups=[dict(windows=[window("0.301", "0.5"), window("0.30099", "0.51")])])
        self.assertTrue(routing(study)[0]["mixed"])

    def test_no_optional_inputs(self):
        base = dict(editions={}, revisions=[], unavailable=[])
        self.assertNotIn('href="#review"', render(base))
        result = review(base, self.dir)
        self.assertIsNone(result["development"])
        self.assertFalse(result["time"])
        self.assertIn('href="#review"', render(dict(base, review=result)))
