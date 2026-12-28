"""Compare notices to the host's decision on synthetic reviewed packets."""
import unittest

from reading_changes import classify
import test_revisions


class ReadingChangesTest(unittest.TestCase):
    def setUp(self):
        self.case = test_revisions.RevisionTest()
        self.case.setUp()

    def notices(self, month="2023-03", expected="hold"):
        c = self.case
        self.assertEqual(c.run_check(month)["next"]["status"], expected)
        return classify(c.bundle, c.new, month)

    def test_only_requested_complete_successor(self):
        self.assertEqual(self.notices(None, "not_requested"), [])
        self.assertEqual(self.notices(expected="ready"),
                         [dict(month="2023-03", kind="new_period", scope="primary")])
        self.case.new["rows"].reverse()
        self.case.cell("2023-01", "r1")["value_bp"] += 1
        self.case.cell()["value_bp"] += 1
        self.case.cell("2023-02", "r1", "escalated").update(value_bp=2, method="PRIVATE")
        self.assertEqual(self.notices(), [
            dict(month="2023-01", kind="correction", scope="primary"),
            dict(month="2023-02", kind="basis_change", scope="supporting"),
            dict(month="2023-02", kind="correction", scope="denominator"),
            dict(month="2023-03", kind="new_period", scope="primary")])

    def test_missing_inputs_never_mean_zero_or_withdrawal(self):
        for status in ("withheld", "not_applicable", "missing"):
            self.case.cell("2023-03").update(status=status, value_bp=None)
            self.assertEqual(self.notices(), [
                dict(month="2023-03", kind="missing", scope="denominator")])
        self.case.new["rows"].remove(self.case.cell("2023-01", "r1"))
        self.case.new["row_count"] -= 1
        self.assertEqual(self.notices(), [
            dict(month="2023-01", kind="missing", scope="primary"),
            dict(month="2023-03", kind="missing", scope="denominator")])

    def test_shifted_basket_and_partial_coverage(self):
        self.case.cell("2023-03")["topic_id"] = "PRIVATE"
        self.case.cell("2023-03", "r1")["coverage"] = "partial"
        self.assertEqual(self.notices(), [
            dict(month="2023-03", kind="basis_change", scope="primary"),
            dict(month="2023-03", kind="expanded_scope", scope="denominator"),
            dict(month="2023-03", kind="missing", scope="denominator")])

    def test_unfinished_or_empty_period_is_not_a_new_comparison(self):
        self.case.new["verified_at"] = "2023-03-31T00:00:00Z"
        self.assertEqual(self.notices(), [
            dict(month="2023-03", kind="not_comparable", scope="primary")])
        self.case.new["verified_at"] = "2023-04-01T00:00:00Z"
        for topic in ("r1", "r2"):
            self.case.cell("2023-03", topic)["value_bp"] = 0
        self.assertEqual(self.notices(), [
            dict(month="2023-03", kind="not_comparable", scope="denominator")])
