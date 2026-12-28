"""Fixed synthetic release, a peer denominator, and a secondary series."""
from copy import deepcopy
import unittest

import ledger
from model import digest, normalize
from revisions import assess
from test_ledger import QUESTION, monthly


class RevisionTest(unittest.TestCase):
    def setUp(self):
        old = monthly()
        a, b = old["rows"]
        old["rows"] += [dict(r, topic_id="r2", label="Orders", value_bp=8000) for r in (a, b)]
        old["rows"] += [dict(r, metric="escalated", denominator="repairs") for r in (a, b)]
        old["row_count"] = 6
        old = normalize(old)
        result = ledger.evaluate(old, QUESTION)
        proofs = {result["question_id"]: digest(old["rows"])}
        self.bundle = dict(packet=old, context=dict(topic_count=2, supporting={"escalated": "Rate"}),
                           bulletin=dict(assessment=result, arrival=dict(proofs=proofs)))
        self.pin = digest(self.bundle)
        self.new = dict(deepcopy(old), sequence=2, revision="green", row_count=9,
                        available_at=None, received_at=None, verified_at="2023-04-01T00:00:00Z",
                        artifacts={"part.csv": "b" * 64})
        self.new["rows"] += [dict(r, month="2023-03", value_bp=7) for r in old["rows"]
                             if r["month"] == "2023-02"]

    def run_check(self, month="2023-03"):
        return assess(self.bundle, self.pin, self.new, digest(self.new), month)

    def cell(self, month="2023-02", topic="r2", metric="requests"):
        return next(r for r in self.new["rows"] if r["month"] == month
                    and r["topic_id"] == topic and r["metric"] == metric)

    def test_unchanged_history_and_next_month(self):
        report = self.run_check()
        self.assertFalse(report["requires_review"])
        self.assertEqual(report["counts"], dict(same=6, added=0, absent=0, changed=0))
        self.assertEqual(report["next"], dict(status="ready", reasons=[], delta_bp=4, direction="up",
                                             months=["2023-02", "2023-03"], displayed_total_bp=[8003, 14]))
        self.assertEqual(self.run_check(None)["next"]["status"], "not_requested")
        self.new["rows"].reverse()
        self.assertEqual(report, self.run_check())

    def test_history_includes_denominator_peers_and_secondary_inputs(self):
        self.cell()["value_bp"] += 1
        self.cell("2023-01", "r1", "escalated").update(method="other", value_bp=12)
        report = self.run_check()
        self.assertTrue(report["requires_review"])
        self.assertEqual(report["changed_fields"], {"value_bp": 2, "method": 1})
        self.assertEqual(report["counts"]["changed"], 2)
        self.assertEqual(report["next"]["status"], "hold")
        self.assertNotIn("delta_bp", report["next"])

    def test_constant_count_does_not_mask_scope_change(self):
        self.cell().update(topic_id="r3")
        report = self.run_check()
        self.assertEqual(report["counts"], dict(same=5, changed=0, absent=1, added=1))
        self.assertTrue(report["requires_review"])
        self.assertEqual({x["action"] for x in report["events"]}, {"absent", "added"})

    def test_next_month_hold_is_independent_of_prior_review(self):
        for patch, reason in ((dict(method="new"), "method"), (dict(topic_id="r3"), "added_series"),
                              (dict(status="withheld", value_bp=None), "unobserved"),
                              (dict(coverage="partial"), "coverage")):
            with self.subTest(patch=patch):
                original = deepcopy(self.new)
                self.cell("2023-03").update(patch)
                report = self.run_check()
                self.assertFalse(report["requires_review"])
                self.assertEqual(report["next"]["status"], "hold")
                self.assertIn(reason, report["next"]["reasons"])
                self.assertNotIn("delta_bp", report["next"])
                self.new = original
        self.cell("2023-03", "r1", "escalated")["method"] = "new"
        self.assertIn("method", self.run_check()["next"]["reasons"])

    def test_incomplete_or_empty_next_period(self):
        self.assertIn("period_gap", self.run_check("2023-05")["next"]["reasons"])
        with self.assertRaises(ValueError):
            self.run_check("2023-13")
        self.new["verified_at"] = "2023-03-30T00:00:00Z"
        self.assertIn("unfinished_month", self.run_check()["next"]["reasons"])
        self.new["verified_at"] = "2023-04-02T00:00:00Z"
        for row in self.new["rows"]:
            if row["month"] == "2023-03":
                row["value_bp"] = 0
        self.assertIn("zero_displayed_total", self.run_check()["next"]["reasons"])
        self.new["rows"].pop()
        self.new["row_count"] -= 1
        self.assertIn("missing_series", self.run_check()["next"]["reasons"])

    def test_release_identity_and_pins(self):
        for bad in (dict(source="other"), dict(revision="blue"), dict(sequence=1)):
            packet = dict(self.new, **bad)
            with self.assertRaises(ValueError):
                assess(self.bundle, self.pin, packet, digest(packet))
        new_pin = digest(self.new)
        self.cell()["value_bp"] += 1
        with self.assertRaises(ValueError):
            assess(self.bundle, self.pin, self.new, new_pin)
        self.bundle["bulletin"]["arrival"]["proofs"] = {}
        with self.assertRaises(ValueError):
            self.run_check()
        self.pin = digest(self.bundle)
        with self.assertRaises(ValueError):
            self.run_check()
