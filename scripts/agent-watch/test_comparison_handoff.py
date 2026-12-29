"""Synthetic fixtures for the offline comparison handoff. No grants or network."""
from calendar import monthrange
from copy import deepcopy
from datetime import date, timedelta
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import comparison_handoff as relay


def fixture(api=True, cut=9):
    origin = relay.API if api else relay.CENSUS
    src = dict(credit="Fixture", edition="test", unit="percent", sha256="a" * 64,
               transformation="none", url="https://source.invalid/")
    rule = dict(as_of="2026-12-01", private_note="RULE-ONLY")
    manifest = dict(src, conditions=rule, publish=False)
    owner = dict(state="metric", publish=False, rule=rule, pins={origin: "b" * 64})
    doc = dict(source=dict(src, source=origin), digest="b" * 64, rows=[])
    reader = dict(schema="agent-watch.questions.5", unavailable=[], editions={origin: doc},
                  partition=dict(approved_for_release=False),
                  review=dict(approved_for_release=False, sources=[owner]))
    metrics = dict(schema="agent-watch.review-artifact.1", layer="metrics",
                   approved_for_release=False, sources={origin: manifest}, records=[])
    topics = ["global-support"] + [f"global-topic-{n}" for n in range(19)]
    for key in topics if api else ["us-business"]:
        for i in range(7 if api else 28):
            if api:
                start = date(2026, i + 4, 1)
                end = start.replace(day=monthrange(start.year, start.month)[1])
                method = "a" if start.month < cut else "b"
            else:
                start = date(2025, 11, 3) + timedelta(days=i * 14)
                end = start + timedelta(days=13)
                method = "b" if 7 <= i < 21 else "a"
            partial = api and i == 0
            boundary = start.month == cut if api else i in (7, 21)
            point = dict(label=key, series=key, denominator="requests", method=method,
                         start=start.isoformat(), end=end.isoformat(), se=None, published=None,
                         coverage="partial" if partial else "full",
                         citation=f"aw1:{origin}:{doc['digest']}:{key}:{start}",
                         location="PRIVATE-LOCATION" if partial else "cell",
                         value="PRIVATE-VALUE" if partial else "1.00")
            reasons = ["coverage"] if api and i == 1 else ["method"] if boundary else []
            doc["rows"].append(dict(point, reasons=reasons, note="RESEARCH-ONLY",
                                    direction=None if not i else "hold" if reasons else "flat",
                                    delta_pp=None if not i or reasons else "0.00"))
            if not partial:
                metrics["records"].append(dict(point, origin=origin, note="NOT-SELECTED"))

    previous = dict(revision="1" * 40, sha256=src["sha256"], editions={})
    for m in range(5, 11):
        end = f"2026-{m:02}"
        obj = dict(revision=previous["revision"], sha256=src["sha256"], support=[100, 100],
                   pool=[2000, 2000], supersedes=[])
        if m != 10:
            obj.update(source=dict(release="2026-10", version="1.0"), months=[f"2026-{m-1:02}", end])
        previous["editions"][end] = relay._fingerprint("support", relay.compact(obj))
    return metrics, reader, previous


class HandoffTest(unittest.TestCase):
    def test_uses_archive_not_constant_months_and_preserves_neighbors(self):
        for cut in (7, 9, 10):
            with self.subTest(cut=cut):
                metrics, reader, previous = fixture(cut=cut)
                metrics["records"].reverse()
                out = relay._join(metrics, reader, relay.API)
                view = relay._preview(out, previous)
                self.assertFalse(out["approved_for_release"])
                self.assertEqual((len(out["points"]), len(out["comparisons"])), (120, 120))
                self.assertEqual(sum(e["direction"] == "hold" for e in out["comparisons"]), 40)
                self.assertEqual(sum(None in e["citations"] for e in out["comparisons"]), 20)
                raw = relay.compact([out, view])
                for marker in ("PRIVATE-", "RULE-ONLY", "RESEARCH-ONLY", "NOT-SELECTED",
                               "AGENT_WATCH_", ":2026-04-01"):
                    self.assertNotIn(marker, raw)
                rows = json.loads(view["series"])["series"]
                topics = json.loads(view["topics"])
                self.assertEqual(topics["series"], relay._fingerprint("series", view["series"]))
                for i, (row, pair) in enumerate(zip(rows, topics["pairs"], strict=True), 5):
                    if i in (5, cut):
                        self.assertEqual(set(row), {"months", "hold"})
                        self.assertEqual(row["hold"], [previous["editions"][f"2026-{i:02}"]])
                        self.assertIsNone(pair)
                    else:
                        self.assertEqual(pair, [[100] * 20] * 2)
                        self.assertEqual("months" in row, i != 10)

    def test_census_business_only_preserves_all_points_but_not_all_changes(self):
        metrics, reader, _ = fixture(api=False)
        for rows in (metrics["records"], reader["editions"][relay.CENSUS]["rows"]):
            rows.append(dict(origin=relay.CENSUS, series="us-generative", value="HIDDEN-Q8"))
        result = relay._join(metrics, reader, relay.CENSUS)
        self.assertEqual(len(result["points"]), 28)
        self.assertEqual(len(result["comparisons"]), 27)
        held = [e for e in result["comparisons"] if e["direction"] == "hold"]
        self.assertEqual(len(held), 2)
        self.assertTrue(all(e["delta_pp"] is None and all(e["citations"]) for e in held))
        self.assertNotIn("HIDDEN-Q8", relay.compact(result))

    def test_mixed_topic_eligibility_never_reweights_a_partial_vector(self):
        metrics, reader, previous = fixture()
        packet = relay._join(metrics, reader, relay.API)
        packet["comparisons"][1].update(direction="hold", delta_pp=None, reasons=["label"])
        preview = relay._preview(packet, previous)
        self.assertEqual(json.loads(preview["series"])["series"][1]["hold"],
                         [previous["editions"]["2026-06"]])
        self.assertIsNone(json.loads(preview["topics"])["pairs"][1])
        self.assertIsNotNone(json.loads(preview["topics"])["pairs"][2])

    def test_selected_points_and_archive_must_match(self):
        for fault in ("missing", "duplicate", "edited", "promoted", "partial", "source", "pin"):
            metrics, reader, _ = fixture()
            rows = metrics["records"]
            if fault == "missing":
                rows.pop()
            elif fault == "duplicate":
                rows.append(rows[0])
            elif fault == "edited":
                rows[0]["value"] = "1.01"
            elif fault == "promoted":
                metrics["approved_for_release"] = True
            elif fault == "partial":
                rows.append(dict(reader["editions"][relay.API]["rows"][0], origin=relay.API))
            elif fault == "source":
                metrics["sources"][relay.API]["sha256"] = "z" * 64
            else:
                reader["editions"][relay.API]["digest"] = "c" * 64
            with self.subTest(fault=fault), self.assertRaises(ValueError):
                relay._join(metrics, reader, relay.API)

    def test_does_not_reconnect_a_gap_or_accept_a_stale_decision(self):
        metrics, reader, _ = fixture()
        rows = reader["editions"][relay.API]["rows"]
        for updates in (dict(direction="up"), dict(delta_pp="0.01"), dict(reasons=["method"])):
            with self.assertRaises(ValueError):
                relay._edge(rows[1], dict(rows[2], **updates))
        with self.assertRaises(ValueError):
            relay._edge(rows[1], rows[3])
        gap = dict(rows[3], direction="hold", reasons=["nonadjacent"], delta_pp=None)
        self.assertEqual(relay._edge(rows[1], gap)["direction"], "hold")
        with self.assertRaises(ValueError):
            relay._edge(rows[2], rows[2])
        with self.assertRaises(ValueError):
            relay._edge(rows[1], dict(rows[2], denominator="other"))
        with self.assertRaises(ValueError):
            relay._edge(rows[0], dict(rows[1], direction="up", reasons=[], delta_pp="1"))

    def test_unknown_or_stale_history_cannot_issue_an_edition(self):
        metrics, reader, previous = fixture()
        packet = relay._join(metrics, reader, relay.API)
        for key in ("revision", "sha256", "2026-06", "2026-05"):
            bad = deepcopy(previous)
            if key in bad:
                bad[key] = "0" * len(bad[key])
            elif key == "2026-05":
                del bad["editions"][key]
            else:
                bad["editions"][key] = "f" * 64
            with self.subTest(fault=key), self.assertRaises(ValueError):
                relay._preview(packet, bad)

    def test_loader_rejects_any_changed_input_before_output(self):
        metrics, reader, history = fixture()
        html = relay.MARKER + relay.compact(reader) + "</script>"
        with TemporaryDirectory() as temp:
            files = [Path(temp) / name for name in ("metrics", "reader", "history")]
            for path, payload in zip(files, (relay.compact(metrics), html, relay.compact(history))):
                path.write_bytes(payload.encode())
            pins = {p.name.upper(): sha256(p.read_bytes()).hexdigest() for p in files}
            with patch.multiple(relay, **pins):
                self.assertIn("preview", relay.build(*files))
                for path in files:
                    original = path.read_bytes()
                    path.write_bytes(original + b" ")
                    with self.assertRaisesRegex(ValueError, "unrecognized input"):
                        relay.build(*files)
                    path.write_bytes(original)


if __name__ == "__main__":
    unittest.main()
