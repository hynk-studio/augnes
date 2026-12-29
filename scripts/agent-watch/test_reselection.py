"""Synthetic regressions for the offline research measure."""

from dataclasses import replace
from unittest import TestCase, main

from reselection import Visit, assess, first_followups


class ReselectionTests(TestCase):
    def setUp(self):
        self.a = Visit("one", "editor", 1, ("a", "b", "c"), ("a", "b"), 2, "free", True)
        self.b = replace(self.a, edition=2, menu=("c", "b", "a"), opened=("c", "a"))

    def test_case_identity_not_order_or_action(self):
        self.assertEqual(assess(self.a, self.b, "a"), "reselected")
        self.assertEqual(assess(self.a, self.b, "b"), "not_selected")
        with self.assertRaises(ValueError):
            assess(self.a, self.b, "c")

    def test_same_role_or_similar_case_is_insufficient(self):
        for changes, reason in (
            ({"subject": "successor"}, "different_subject"),
            ({"subject": None}, "identity_unknown"),
            ({"series": "parallel"}, "other_series"),
            ({"edition": 3}, "nonadjacent"),
            ({"edition": 1}, "nonadjacent"),
            ({"complete": False}, "incomplete"),
            ({"choice": "assigned"}, "assigned"),
            ({"choice": "unknown"}, "unknown"),
            ({"menu": ("a",), "opened": ("a",)}, "no_competing_choice"),
            ({"limit": 0, "opened": ()}, "no_competing_choice"),
            ({"menu": ("c", "d"), "opened": ("c",)}, "not_offered"),
        ):
            with self.subTest(changes=changes):
                self.assertEqual(assess(self.a, replace(self.b, **changes), "a"), reason)

    def test_prior_assignment_is_not_direct_choice(self):
        self.assertEqual(assess(replace(self.a, choice="assigned"), self.b, "a"), "prior_assigned")
        r = first_followups([replace(self.a, choice="assigned"), self.b], "a")
        self.assertEqual(r["restricted_openings"], {"assigned": 1})
        self.assertEqual(r["excluded_followups"], {"no_followup": 1})
        self.assertIsNone(r["share"])

    def test_no_observation_is_not_a_negative(self):
        r = first_followups([self.a, replace(self.b, subject=None)], "a")
        self.assertEqual(r["restricted_openings"], {"identity_unknown": 1})
        self.assertEqual(r["eligible"], 0)
        self.assertIsNone(r["share"])
        ended = first_followups([self.a, replace(self.b, opened=())], "a")
        self.assertEqual(ended["eligible"], 1)
        self.assertEqual(ended["share"], 0)

    def test_no_cherry_picking_past_a_gap(self):
        later = replace(self.b, edition=3)
        for middle in ([], [replace(self.b, complete=False)], [replace(self.b, choice="assigned")]):
            self.assertIsNone(first_followups([self.a, *middle, later], "a")["share"])

    def test_subject_denominator_uses_first_followup_only(self):
        visits = [self.a, self.b, replace(self.b, edition=3),
                  replace(self.a, subject="two"), replace(self.b, subject="two", opened=("b",)),
                  replace(self.a, subject="three")]
        self.assertEqual(first_followups(reversed(visits), "a"), {
            "eligible": 2, "reselected": 1, "share": 0.5,
            "excluded_followups": {"no_followup": 1}, "restricted_openings": {}})

    def test_unavailable_followup_is_not_an_observed_rejection(self):
        absent = replace(self.b, menu=("d", "c"), opened=("c",))
        unavailable = replace(self.b, limit=0, opened=())
        for other, expected in ((absent, "not_offered"), (unavailable, "no_competing_choice")):
            result = first_followups([self.a, other], "a")
            self.assertEqual(result["excluded_followups"], {expected: 1})
            self.assertIsNone(result["share"])
        with self.assertRaises(ValueError):
            first_followups([self.a], "")

    def test_invalid_records_fail_closed(self):
        for changes in ({"series": ""}, {"subject": " "}, {"edition": True},
                        {"complete": 1}, {"menu": ("a", "b", "b")}, {"opened": ("a", "a")},
                        {"opened": ("d",)}, {"limit": 1}, {"choice": "automatic"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                replace(self.a, **changes)
        for v in (self.a, replace(self.b, series="two")):
            with self.assertRaises(ValueError):
                first_followups([self.a, v], "a")


if __name__ == "__main__":
    main()
