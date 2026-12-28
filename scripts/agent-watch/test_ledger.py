"""Synthetic inputs only. Run with python3 -B -m unittest discover -s scripts/agent-watch."""
from contextlib import redirect_stdout
from copy import deepcopy
from io import StringIO
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

import ledger
import model
import watch


def monthly():
    first = dict(product="desk", geo="world", metric="requests", topic_id="r1",
                 month="2023-01", label="Repairs", taxonomy="a", population="sample",
                 unit="ticket", denominator="sampled tickets", method="fixed",
                 coverage="full", status="observed", value_bp=0)
    return dict(source="example", revision="blue", sequence=1, kind="monthly",
                announced_at="2023-03-01T00:00:00Z", available_at="2023-03-02T00:00:00Z",
                received_at="2023-03-03T00:00:00Z", verified_at="2023-03-04T00:00:00Z",
                artifacts={"part.csv": "a" * 64}, row_count=2,
                rows=[first, dict(first, month="2023-02", value_bp=3)])


def studies():
    first = dict(project="A", version=1, group_id="lab", marker=1, rule="v1",
                 occurred_at="2023-02-01T00:00:00Z")
    return dict(monthly(), source="journal", kind="activity", row_count=3,
                rows=[first, dict(first, version=2, occurred_at="2023-02-02T00:00:00Z"),
                      dict(first, project="B", marker=None, occurred_at="2023-02-02T00:00:00Z")])


def reviewed(snapshot=None):
    return dict(release_id=model.revision_digest(snapshot or model.normalize(studies())),
                observed_from="2023-01-31T00:00:00Z", observed_until="2023-02-10T00:00:00Z",
                evidence_sha256=model.digest("synthetic review"))


QUESTION = dict(product="desk", geo="world", metric="requests", topic_id="r1",
                start="2023-01", end="2023-02")


class LedgerTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.path = self.root / "private.db"
        ledger.initialize(self.path)
        self.packet = monthly()

    def add(self, packet):
        with ledger.connect(self.path, write=True) as db:
            return ledger.ingest(db, packet)

    def test_replay_and_conflict(self):
        original = self.add(self.packet)
        self.assertEqual(original["inserted"], 2)
        repeat = dict(self.packet, rows=self.packet["rows"][::-1],
                      verified_at="2024-03-02T09:00:00+09:00")
        self.assertEqual(self.add(repeat), dict(original, inserted=0))
        unsafe = deepcopy(repeat)
        unsafe["rows"][0]["value_bp"] = 42
        with self.assertRaisesRegex(ValueError, "conflicting"):
            self.add(unsafe)
        with self.assertRaises(sqlite3.IntegrityError):
            self.add(dict(self.packet, revision="ambiguous"))
        with ledger.connect(self.path) as db:
            self.assertEqual(ledger.snapshot(db, "example"), model.normalize(self.packet))
            self.assertEqual(ledger.verify(db)["facts"], 2)

    def test_clocks_and_late_receipt(self):
        green = dict(self.packet, sequence=2, revision="green", announced_at=None,
                     available_at="2023-04-01T00:00:00Z", received_at=None,
                     verified_at="2023-04-08T00:00:00Z")
        self.add(green)
        self.add(dict(self.packet, verified_at="2023-05-01T00:00:00Z"))
        with ledger.connect(self.path) as db:
            cutoff = "2023-04-01T09:00:00+09:00"
            self.assertEqual(ledger.snapshot(db, "example", lens="available",
                                             as_of=cutoff)["revision"], "green")
            self.assertIsNone(ledger.snapshot(db, "example", as_of=cutoff))
            self.assertEqual(ledger.snapshot(db, "example")["revision"], "green")
            self.assertIsNone(ledger.snapshot(db, "example", revision="blue", lens="available",
                                              as_of="2023-03-01T23:59:59Z"))
            self.assertEqual(ledger.citations(db, "2023-06-01T00:00:00Z"), [])

    def test_unknown_access_is_not_announcement(self):
        self.add(dict(self.packet, available_at=None))
        with ledger.connect(self.path) as db:
            self.assertIsNone(ledger.snapshot(db, "example", lens="available"))

    def test_receipt_bounds_known_observations(self):
        for packet, last, early in [
            (monthly(), "2023-02-01T09:00:00+09:00", "2023-02-01T08:59:59+09:00"),
            (studies(), "2023-02-02T09:00:00+09:00", "2023-02-02T08:59:59.999999+09:00"),
        ]:
            with self.assertRaises(ValueError):
                self.add(dict(packet, received_at=early, available_at=None))
            self.assertEqual(self.add(dict(packet, received_at=last))["inserted"], packet["row_count"])

    def test_observation_interval_is_independent_of_access_and_event_times(self):
        snap = model.normalize(studies())
        start, end = "2023-02-03T00:00:00Z", "2023-02-04T00:00:00Z"
        bounds = dict(reviewed(snap), observed_from=start, observed_until=end)
        self.assertEqual(model.activity(snap, start, end, coverage=bounds)["versions"], 0)
        for bad in (None, {}, dict(bounds, release_id="f" * 64), dict(bounds, evidence_sha256=""),
                    dict(bounds, observed_from=start.replace("00Z", "00.000001Z")),
                    dict(bounds, observed_until="2023-02-04T08:59:59.999999+09:00"),
                    dict(bounds, observed_until=snap["verified_at"])):
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, "hold"):
                model.activity(snap, start, end, coverage=bad)

    def test_original_clocks_survive_normalization(self):
        p = studies()
        p["verified_at"] = "2023-03-04T09:00:00.000+09:00"
        p["rows"][0]["occurred_at"] = "2023-02-01T09:00:00+09:00"
        self.add(p)
        self.assertEqual(self.add(studies())["inserted"], 0)
        with ledger.connect(self.path) as db:
            self.assertEqual(ledger.snapshot(db, "journal", original_times=True), p)
            self.assertEqual(ledger.snapshot(db, "journal"), model.normalize(studies()))

    def test_future_evidence(self):
        future = "9999-12-01T00:00:00Z"
        with self.assertRaisesRegex(ValueError, "future verification"):
            self.add(dict(self.packet, verified_at=future))
        with self.assertRaisesRegex(ValueError, "future observation"):
            self.add(dict(self.packet, available_at="2023-01-31T23:59:59Z"))
        with self.assertRaisesRegex(ValueError, "cutoff"):
            self.add(dict(studies(), available_at="2023-02-01T23:59:59Z"))
        self.add(dict(self.packet, available_at=future))
        with ledger.connect(self.path) as db:
            self.assertIsNone(ledger.snapshot(db, "example", lens="available"))
            self.assertIsNotNone(ledger.snapshot(db, "example", lens="verified"))

    def test_abort_discards_partial_import(self):
        self.add(self.packet)
        with self.assertRaises(RuntimeError):
            with ledger.connect(self.path, write=True) as db:
                ledger.ingest(db, dict(self.packet, sequence=2, revision="green"))
                with ledger.connect(self.path) as reader:
                    self.assertEqual(ledger.snapshot(reader, "example")["revision"], "blue")
                raise RuntimeError("interrupt")
        with ledger.connect(self.path) as db:
            self.assertEqual(ledger.verify(db)["releases"], 1)

    def test_invalid_data(self):
        first, second = self.packet["rows"]
        for bad in (dict(self.packet, row_count=1), dict(self.packet, rows=[first, first]),
                    dict(self.packet, received_at="2023-03-06T00:00:00Z"),
                    dict(self.packet, available_at="2023-01-01"), dict(self.packet, sequence=True),
                    dict(self.packet, artifacts={}), dict(self.packet, extra="unrecognized")):
            with self.assertRaises(ValueError):
                self.add(bad)
        for change in (dict(month="2023-14"), dict(value_bp=True), dict(value_bp=10001),
                       dict(status="withheld"), dict(value_bp=None), dict(value_bp=0.1)):
            with self.assertRaises(ValueError):
                self.add(dict(self.packet, rows=[first, dict(second, **change)]))

    def test_adjacent_is_separate_from_revision(self):
        original = self.packet
        self.assertEqual(list(model.adjacent(original))[0]["delta_bp"], 3)
        first, second = original["rows"]
        for k in model.BASIS:
            other = dict(original, rows=[first, {**second, k: "changed"}])
            self.assertEqual(model.compare_revisions(other, other)["changes"], [])
            self.assertEqual(list(model.adjacent(other))[0]["reasons"], [k])
        for status in ("missing", "withheld", "not_applicable"):
            other = dict(second, value_bp=None, status=status)
            self.assertIsNone(model.comparison(first, other)["delta_bp"])
        for change in (dict(coverage="partial"), dict(coverage="unknown"), dict(month="2023-04")):
            self.assertEqual(model.comparison(first, dict(second, **change))["direction"], "hold")
        renamed = dict(original, rows=[first, dict(second, topic_id="new")])
        self.assertEqual(list(model.adjacent(renamed)), [])
        self.assertEqual(model.compare_revisions(original, renamed)["counts"],
                         dict(same=1, added=1, absent=1, changed=0))

    def test_changed_fields_can_overlap(self):
        a, b = self.packet["rows"]
        new = dict(self.packet, rows=[dict(a, method="v2"), dict(b, method="v2", value_bp=0)])
        diff = model.compare_revisions(self.packet, new)
        self.assertEqual(diff["counts"]["changed"], 2)
        self.assertEqual(diff["changed_fields"], {"method": 2, "value_bp": 1})

    def test_version_chain_and_half_open_window(self):
        packet = studies()
        self.add(packet)
        with ledger.connect(self.path) as db:
            data = ledger.snapshot(db, "journal")
        s = model.activity(data, "2023-02-02T00:00:00Z", "2023-02-03T00:00:00Z", coverage=reviewed(data))
        self.assertEqual((s["versions"], s["debuts"], s["tagged_debuts"], s["unclassified"]),
                         (2, 1, 0, 1))
        self.assertEqual(s["scope"], "recorded_versions_only")
        mixed = deepcopy(data)
        mixed["rows"][-1]["rule"] = "other"
        with self.assertRaisesRegex(ValueError, "mixed marker"):
            model.activity(mixed, "2023-02-02T00:00:00Z", "2023-02-03T00:00:00Z", coverage=reviewed(mixed))
        self.assertEqual(model.activity(data, "2023-02-01T00:00:00Z",
                                        "2023-02-02T00:00:00Z", coverage=reviewed(data))["versions"], 1)
        for edit in (dict(version=3), dict(version=1), dict(occurred_at="2023-01-31T18:00:00Z")):
            bad = deepcopy(packet)
            bad["rows"][1].update(edit)
            with self.assertRaises(ValueError):
                model.normalize(bad)

    def test_result_identity_and_restore(self):
        self.add(self.packet)
        self.add(studies())
        next_packet = dict(deepcopy(self.packet), sequence=2, revision="green")
        next_packet["rows"][1]["value_bp"] = 4
        self.add(next_packet)
        with ledger.connect(self.path, write=True) as db:
            first = ledger.record(db, "example", "blue", QUESTION)
            again = ledger.record(db, "example", "blue", QUESTION)
            updated = ledger.record(db, "example", "green", QUESTION)
            policy = ledger.record(db, "example", "green", QUESTION, 5)
            self.assertEqual(again, first)
            self.assertEqual(first["question_id"], policy["question_id"])
            self.assertNotEqual(first["input_id"], updated["input_id"])
            self.assertEqual(updated["input_id"], policy["input_id"])
            self.assertNotEqual(updated["id"], policy["id"])
            self.assertEqual(policy["answer"]["direction"], "below_threshold")
            stamp = ledger.history(db, first["question_id"])[-1]["recorded_at"]
            ledger.cite(db, "example-only", first["id"], stamp)
            expected = ledger.verify(db)
        target = self.root / "clean"
        target.mkdir()
        archive = self.root / "archive"
        result = ledger.backup(self.path, archive)
        path = target / "restored.db"
        with self.assertRaises(ValueError):
            ledger.restore(archive, path, "0" * 64)
        self.assertFalse(path.exists())
        self.assertEqual(ledger.restore(archive, path, result["sha256"]), expected)
        with ledger.connect(path) as db:
            self.assertEqual(len(ledger.history(db, first["question_id"])), 3)
            self.assertEqual(ledger.history(db, first["question_id"], "2022-01-01T00:00:00Z"), [])
            self.assertEqual(ledger.citations(db, stamp)[0]["result"], first["id"])
        with self.assertRaises(FileExistsError):
            ledger.initialize(path)
        with self.assertRaises(FileExistsError):
            ledger.restore(archive, path, result["sha256"])

    def test_altered_fact_fails_verification(self):
        self.add(self.packet)
        with ledger.connect(self.path, write=True) as db:
            db.execute("UPDATE facts SET data=json_set(data,'$.value_bp',7)")
        with ledger.connect(self.path) as db, self.assertRaisesRegex(ValueError, "altered"):
            ledger.verify(db)

    def test_cli(self):
        def call(*args):
            with patch.object(sys, "argv", ["watch", str(self.path), *args]), redirect_stdout(StringIO()) as buf:
                watch.main()
                return json.loads(buf.getvalue())

        path = self.root / "item.json"
        path.write_text(model.encode(self.packet))
        self.assertEqual(call("load", str(path))["inserted"], 2)
        self.assertIsNone(call("show", "no-source"))
        self.assertEqual(call("pairs", "example")[0]["delta_bp"], 3)
        self.assertEqual(call("diff", "example", "blue", "blue")["changes"], [])
        path.write_text(model.encode(QUESTION))
        result = call("assess", "example", "blue", str(path))
        self.assertEqual(call("history", result["question_id"])[0]["id"], result["id"])
        path.write_text('{"a":1,"a":2}')
        with self.assertRaisesRegex(ValueError, "duplicate"):
            watch.read_json(path)
