"""Synthetic receipts, recovery and changes. All work stays inside temporary directories."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import ledger
from model import activity, digest, encode, key
import refresh
from test_ledger import monthly, reviewed, studies, QUESTION


def delivery(packet, *, gaps=()):
    """Build a test manifest from known complete data before simulating the transfer."""
    rows = packet["rows"]
    blobs = dict(a=encode(rows[:1]).encode(), b=encode(rows[1:]).encode())
    spec = dict(header={k: packet[k] for k in refresh.HEADER},
                required={k: refresh.sha(v) for k, v in blobs.items()},
                optional={"note": refresh.sha(b"context")},
                policy={"rules": digest("method"), "terms": digest("terms")},
                gaps=sorted(list(k) for k in gaps))
    return spec, blobs


def edition(n, rows=None):
    p = monthly()
    return dict(p, revision=f"v{n}", sequence=n, available_at="2024-01-01T00:00:00Z",
                rows=rows or p["rows"], row_count=len(rows or p["rows"]))


class IntakeTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "ledger.db"
        ledger.initialize(self.path)
        self.rows = monthly()["rows"]
        self.a, self.b = self.rows
        self.c = dict(self.b, month="2023-03", value_bp=6)
        self.d = dict(self.b, month="2023-04", value_bp=1)

    def send(self, spec, parts, reviewed=None):
        with ledger.connect(self.path, write=True) as db:
            return refresh.receive(db, spec, parts, reviewed)

    def load(self, packet, **kwargs):
        return self.send(*delivery(packet, **kwargs))

    def current(self):
        with ledger.connect(self.path) as db:
            return ledger.snapshot(db, "example")["revision"]

    def test_resume_after_restore_and_atomic_interruption(self):
        self.load(edition(1))
        spec, blobs = delivery(edition(2, self.rows + [self.c]))
        first = self.send(spec, {"a": blobs["a"], "b": None})
        self.assertEqual((first["status"], first["missing"], first["reviews"]), ("waiting", ["b"], 0))
        self.assertEqual(self.current(), "v1")
        backup = self.path.with_name("backup")
        receipt = ledger.backup(self.path, backup)
        self.path = self.path.with_name("fresh")
        restored = ledger.restore(backup, self.path, receipt["sha256"])
        self.assertEqual(receipt["intake_manifest"], restored["intake_manifest"])
        with patch.object(refresh, "receipt", side_effect=RuntimeError("stop")):
            with self.assertRaisesRegex(RuntimeError, "stop"):
                self.send(spec, {"b": blobs["b"]})
        self.assertEqual(self.current(), "v1")
        final = self.send(spec, {"b": blobs["b"], "note": b"wrong"})
        self.assertEqual((final["status"], final["inserted"], final["reviews"]), ("applied", 3, 1))
        self.assertEqual(final["optional_unavailable"], ["note"])
        self.assertEqual(self.current(), "v2")
        repeat = self.send(spec, {"note": b"context"})
        self.assertEqual((repeat["status"], repeat["reviews"], repeat["optional_unavailable"]),
                         ("repeat", 0, []))
        with ledger.connect(self.path) as db:
            self.assertEqual(len(refresh.history(db, "example", "v2")), 3)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM parts").fetchone()[0], 0)

    def test_legacy_adoption_and_pinned_questions(self):
        with ledger.connect(self.path, write=True) as db:
            ledger.ingest(db, monthly())
            old = ledger.record(db, "example", "blue", QUESTION)
            manifest = ledger.verify(db)["manifest"]
        self.assertEqual(self.load(monthly())["status"], "matched")
        with ledger.connect(self.path, write=True) as db:
            self.assertEqual(ledger.verify(db)["manifest"], manifest)
            with self.assertRaisesRegex(ValueError, "use refresh"):
                ledger.ingest(db, edition(2))
        result = self.load(edition(2, [self.a, dict(self.b, value_bp=4), self.c]))
        self.assertEqual(result["affected_results"], [old["id"]])
        self.assertEqual(result["counts"], {"correction": 1, "new_period": 1})
        self.assertEqual([p["delta_bp"] for p in result["comparisons"]], [4, 2])
        with ledger.connect(self.path) as db:
            self.assertEqual(ledger.history(db, old["question_id"])[0]["answer"]["delta_bp"], 3)

    def test_definition_change_takes_priority_over_value_correction(self):
        self.load(edition(1))
        revised = dict(self.b, method="new", value_bp=20)
        result = self.load(edition(2, [self.a, revised]))
        self.assertEqual(result["counts"], {"basis_change": 1})
        self.assertEqual(result["events"][0]["fields"], ["method", "value_bp"])
        self.assertEqual(result["comparisons"][0]["direction"], "hold")

    def test_identical_has_its_own_access_clock_but_no_new_facts(self):
        self.load(dict(edition(1), available_at=None))
        spec, _ = delivery(edition(2))
        accepted = self.send(spec, {})
        self.assertEqual(accepted["status"], "identical")
        self.assertEqual(self.send(spec, {})["status"], "repeat")
        bad, _ = delivery(dict(edition(3), available_at="2023-01-31T00:00:00Z"))
        self.assertEqual(self.send(bad, {})["reason"], "invalid_snapshot")
        with ledger.connect(self.path) as db:
            def available(**kw):
                return ledger.snapshot(db, "example", lens="available", **kw)

            self.assertIsNone(available(as_of="2023-12-31T23:59:59Z"))
            found = available(as_of="2024-01-01T09:00:00+09:00")
            self.assertEqual(found["revision"], "v2")
            self.assertIsNone(found["received_at"])
            self.assertEqual(found["verified_at"], accepted["checked_at"])
            self.assertEqual(available(revision="v2"), found)
            self.assertIsNone(available(revision="v1"))
            self.assertIsNone(available(revision="v3"))
            self.assertIsNone(ledger.snapshot(db, "example", revision="v2"))
            self.assertEqual(ledger.snapshot(db, "example")["revision"], "v1")
            self.assertEqual(ledger.verify(db)["facts"], 2)
        self.load(edition(4, [self.a, self.b, self.c]))
        with ledger.connect(self.path) as db:
            self.assertEqual(ledger.snapshot(db, "example", lens="available")["revision"], "v4")
            self.assertEqual(ledger.snapshot(db, "example", lens="available", revision="v2"), found)

    def test_later_access_does_not_extend_original_coverage(self):
        stamp = "2023-02-02T01:00:00.000000Z"
        with patch.object(refresh, "now", return_value=stamp):
            original = self.load(dict(studies(), available_at=None))
        self.send(delivery(dict(studies(), revision="red", sequence=2))[0], {})
        with ledger.connect(self.path) as db:
            alias = ledger.snapshot(db, "journal", lens="available")
            self.assertEqual(alias["row_source"]["received_at"], stamp)
            self.assertEqual(alias["row_source"]["release_id"], original["anchor"])
            proof = dict(reviewed(), release_id=original["anchor"])
            start, end = "2023-02-01T00:00:00Z", "2023-02-02T00:00:00Z"
            with self.assertRaisesRegex(ValueError, "invalid coverage"):
                activity(alias, start, end, coverage=proof)
            count = activity(alias, start, end, coverage=dict(proof, observed_until=end))
            self.assertEqual(count["versions"], 1)

    def test_pending_part_cannot_acquire_a_later_receipt_on_retry(self):
        for data, early in ((monthly(), "2023-01-31T23:59:59.000000Z"),
                            (studies(), "2023-02-01T23:59:59.000000Z")):
            spec, parts = delivery(data)
            with patch.object(refresh, "now", return_value=early):
                self.assertEqual(self.send(spec, {"b": parts["b"]})["status"], "waiting")
            self.assertEqual(self.send(spec, {"b": parts["b"]})["status"], "waiting")
            self.assertEqual(self.send(spec, parts)["reason"], "invalid_snapshot")
        with ledger.connect(self.path) as db:
            self.assertEqual(ledger.verify(db)["facts"], 0)

    def test_identical_commits_and_changed_terms(self):
        self.load(edition(1))
        spec, blobs = delivery(edition(2))
        alias = self.send(spec, {})
        self.assertEqual((alias["status"], alias["inserted"], alias["reviews"]), ("identical", 0, 0))
        self.assertEqual(self.send(spec, blobs)["status"], "repeat")
        amended, _ = delivery(edition(3))
        amended["policy"]["terms"] = digest("new terms")
        pending = self.send(amended, {})
        self.assertEqual((pending["status"], pending["reviews"]), ("policy_review", 1))
        self.assertEqual(self.send(amended, {}, "other")["reviews"], 0)
        self.assertEqual(self.send(amended, {}, pending["challenge"])["status"], "identical")
        self.assertEqual(self.current(), "v1")
        changed, blobs = delivery(edition(4, self.rows + [self.c]))
        changed["policy"] = {**amended["policy"], "rules": digest("revised")}
        check = self.send(changed, blobs)
        self.assertEqual(check["changed_policy"], ["rules"])
        self.assertEqual(self.current(), "v1")
        self.assertEqual(self.send(changed, {}, check["challenge"])["inserted"], 3)

    def test_quarantine_keeps_both_digests(self):
        spec, blobs = delivery(edition(1))
        self.send(spec, blobs)
        bad = self.send(spec, {"a": b"conflict"})
        self.assertEqual((bad["status"], bad["reviews"]), ("quarantined", 1))
        altered = deepcopy(spec)
        altered["required"]["a"] = digest("swapped")
        another = self.send(altered, {})
        self.assertEqual(another["reviews"], 0)
        with ledger.connect(self.path) as db:
            first, second, third = refresh.history(db, "example")
            self.assertEqual(first["received"]["a"], spec["required"]["a"])
            self.assertEqual(second["received"]["a"], refresh.sha(b"conflict"))
            self.assertNotEqual(third["plan"], third["incoming"])
            self.assertEqual(ledger.verify(db)["releases"], 1)
        later, files = delivery(edition(2, self.rows + [self.c]))
        self.send(later, {"a": files["a"]})
        self.assertEqual(self.send(later, {"a": b"wrong"})["status"], "quarantined")
        self.assertEqual(self.send(later, files)["status"], "quarantined")
        self.assertEqual(self.current(), "v1")

    def test_same_revision_policy_change_and_expected_gaps(self):
        self.load(edition(1))
        spec, parts = delivery(edition(1))
        spec["policy"]["rules"] = digest("new")
        flagged = self.send(spec, parts)
        self.assertEqual((flagged["status"], flagged["reviews"]), ("policy_review", 1))
        self.assertEqual(self.send(spec, {})["reviews"], 0)
        self.assertEqual(self.load(edition(2, self.rows + [self.d]))["status"], "quarantined")
        self.load(edition(3), gaps=[key("monthly", self.c)])
        unresolved = self.load(edition(4))
        self.assertEqual(unresolved["reason"], "unaccounted_gap")
        self.assertEqual(self.current(), "v3")

    def test_older_adoption_cannot_alias_newer_content(self):
        with ledger.connect(self.path, write=True) as db:
            ledger.ingest(db, edition(1))
            ledger.ingest(db, edition(2, self.rows + [self.c]))
        self.assertEqual(self.load(edition(1))["status"], "matched")
        spec, _ = delivery(edition(3))
        self.assertEqual(self.send(spec, {})["status"], "waiting")
        self.assertEqual(self.current(), "v2")

    def test_new_month_repeat_then_reversal(self):
        self.load(edition(1))
        new = edition(2, self.rows + [self.c])
        first = self.load(new)
        repeat = self.load(new)
        second = self.load(edition(3, self.rows + [self.c, self.d]))
        self.assertEqual([p["direction"] for p in first["comparisons"]], ["up"])
        self.assertEqual((repeat["comparisons"], repeat["reviews"]), ([], 0))
        self.assertEqual([(p["from"], p["to"], p["direction"]) for p in second["comparisons"]],
                         [("2023-03", "2023-04", "down")])

    def test_late_scope_and_gap_repair(self):
        self.load(edition(1))
        gap = key("monthly", self.c)
        skipped = self.load(edition(2, self.rows + [self.d]), gaps=[gap])
        self.assertEqual(skipped["counts"], {"gap": 1, "new_period": 1})
        self.assertEqual(skipped["comparisons"], [])
        added = dict(self.a, topic_id="new")
        repaired = self.load(edition(3, self.rows + [self.c, self.d, added]))
        self.assertEqual(repaired["counts"], {"late": 1, "expanded_scope": 1})
        self.assertEqual([p["direction"] for p in repaired["comparisons"]], ["up", "down"])
        before = self.current()
        with ledger.connect(self.path, write=True) as db:
            for reason in ("delayed", "stopped"):
                self.assertEqual(refresh.unavailable(db, "example", reason)["reviews"], 0)
        self.assertEqual(before, self.current())

    def test_pending_corruption_and_late_old_batch(self):
        spec, blobs = delivery(edition(1))
        self.send(spec, {"a": blobs["a"]})
        self.load(edition(2, self.rows + [self.c]))
        self.assertEqual(self.send(spec, blobs)["status"], "quarantined")
        self.assertEqual(self.current(), "v2")
        next_spec, files = delivery(edition(3, self.rows + [self.c, self.d]))
        self.send(next_spec, {"a": files["a"]})
        with ledger.connect(self.path, write=True) as db:
            db.execute("UPDATE parts SET body=x'00'")
        with ledger.connect(self.path) as db, self.assertRaisesRegex(ValueError, "damaged pending"):
            ledger.verify(db)

    def test_activity_and_invalid_contract(self):
        self.assertEqual(self.load(studies())["counts"], {"debut": 2, "revision": 1})
        spec, blobs = delivery(edition(1))
        with self.assertRaisesRegex(ValueError, "undeclared"):
            self.send(spec, {"surprise": b"other"})
        spec["header"]["row_count"] = 3
        self.assertEqual(self.send(spec, blobs)["status"], "quarantined")
        with ledger.connect(self.path) as db:
            self.assertIsNone(ledger.snapshot(db, "example"))

    def test_calendar_rollover_and_declared_late_product(self):
        def row(month, value):
            return dict(self.a, month="2023-" + month, value_bp=value)
        oct_row = row("10", 10)
        nov_row = row("11", 12)
        dec_row = row("12", 9)
        control = dict(oct_row, product="other")
        self.load(edition(1, [control, oct_row]))
        nov = edition(2, [control, oct_row, nov_row])
        self.assertEqual(self.load(nov)["comparisons"][0]["direction"], "up")
        self.assertEqual(self.load(nov)["reviews"], 0)
        dec = self.load(edition(3, [control, oct_row, nov_row, dec_row]))
        self.assertEqual([(p["from"], p["to"], p["direction"]) for p in dec["comparisons"]],
                         [("2023-11", "2023-12", "down")])
        gap = self.load(edition(4, [control, oct_row, dec_row]), gaps=[key("monthly", nov_row)])
        self.assertEqual(gap["comparisons"], [])
        fixed = self.load(edition(5, [control, oct_row, nov_row, dec_row]))
        self.assertEqual(fixed["counts"], {"late": 1})
        self.assertEqual(len(fixed["comparisons"]), 2)
