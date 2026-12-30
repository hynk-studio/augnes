"""Synthetic regressions for the offline research measure."""

from dataclasses import replace
from unittest import TestCase, main

from reselection import (
    RateBounds, Visit, assess, direction_evidence, first_followups, opening_evidence,
    single_slot_choice,
)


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


class OpeningEvidenceTests(TestCase):
    def setUp(self):
        self.a = Visit("one", "editor", 1, ("a", "b", "c"), ("a", "b"), 2, "free", True)
        self.b = replace(self.a, edition=2, menu=("b", "c", "a"))
        self.kw = dict(notes=("a",), matched_updates=True, matched_costs=True)

    def test_actual_positions_and_previous_order_are_separate(self):
        self.assertEqual(opening_evidence(self.a, self.b, **self.kw), {
            "excluded": None, "noted": "a", "previous_first": "a",
            "noted_position": 3, "other_position": 1, "first": "a",
            "noted_first": True, "noted_reselected": True,
        })
        r = opening_evidence(self.a, self.b, **dict(self.kw, notes=("b",)))
        self.assertNotEqual(r["noted"], r["previous_first"])
        self.assertFalse(r["noted_first"])
        self.assertTrue(r["noted_reselected"])

    def test_first_means_first_over_the_whole_menu_and_exit_counts(self):
        for seq in (("c", "a"), ("c",), ("b", "a"), ()):
            r = opening_evidence(self.a, replace(self.b, opened=seq), **self.kw)
            self.assertIsNone(r["excluded"])
            self.assertEqual(r["first"], seq[0] if seq else None)
            self.assertFalse(r["noted_first"])
            self.assertEqual(r["noted_reselected"], "a" in seq)

    def test_unmatched_unknown_and_ambiguous_are_excluded(self):
        for key, value, reason in (
            ("notes", (), "no_unique_note"), ("notes", ("a", "b"), "no_unique_note"),
            ("notes", None, "notes_unknown"), ("matched_updates", None, "updates_unknown"),
            ("matched_updates", False, "updates_unmatched"), ("matched_costs", None, "costs_unknown"),
            ("matched_costs", False, "costs_unmatched"),
        ):
            r = opening_evidence(self.a, self.b, **{**self.kw, key: value})
            self.assertEqual(r, {"excluded": reason})

    def test_both_opportunities_must_be_observed_and_linked(self):
        for v, reason in (
            (None, "no_followup"), (replace(self.b, complete=False), "incomplete"),
            (replace(self.b, subject="other"), "different_subject"),
            (replace(self.b, menu=("a", "c"), opened=("a",)), "not_offered"),
            (replace(self.b, choice="assigned"), "assigned"),
            (replace(self.b, edition=3), "nonadjacent"),
        ):
            self.assertEqual(opening_evidence(self.a, v, **self.kw), {"excluded": reason})
        for v, reason in (
            (replace(self.a, choice="assigned"), "prior_assigned"),
            (replace(self.a, opened=("a",)), "prior_not_pair"),
        ):
            self.assertEqual(opening_evidence(v, self.b, **self.kw), {"excluded": reason})

    def test_bad_metadata_never_counts(self):
        for change in (dict(notes="a"), dict(notes=("c",)), dict(notes=("a", "a")),
                       dict(matched_updates=1), dict(matched_costs="yes")):
            with self.assertRaises(ValueError):
                opening_evidence(self.a, self.b, **{**self.kw, **change})


class SingleSlotTests(TestCase):
    def setUp(self):
        self.before = Visit("one", "editor", 1, ("b", "a"), ("a", "b"), 2, "free", True)
        self.after = replace(self.before, edition=2, opened=("b",), limit=1)
        self.kw = dict(matched_updates=True, matched_costs=True)

    def test_switch_uses_actual_opening_order(self):
        r = single_slot_choice(self.before, self.after, **self.kw)
        self.assertEqual(r, dict(excluded=None, previous_first="a", alternative="b",
                                alternative_opened_before=True, alternative_position=1,
                                chosen="b", switched=True))
        swapped = replace(self.after, menu=("a", "b"))
        self.assertEqual(single_slot_choice(self.before, swapped, **self.kw),
                         dict(r, alternative_position=2))

    def test_prior_second_opening_is_not_an_inclusion_criterion(self):
        r = single_slot_choice(replace(self.before, opened=("a",)), self.after, **self.kw)
        self.assertTrue(r["switched"])
        self.assertFalse(r["alternative_opened_before"])

    def test_exit_is_observed_and_distinct_from_staying(self):
        for opened in ((), ("a",)):
            r = single_slot_choice(self.before, replace(self.after, opened=opened), **self.kw)
            self.assertIsNone(r["excluded"])
            self.assertFalse(r["switched"])
            self.assertEqual(r["chosen"], "a" if opened else None)

    def test_rejects_unmatched_opportunities(self):
        for changes, reason in (
            (dict(limit=2), "not_single_slot"),
            (dict(menu=("c", "a"), opened=("c",)), "different_menu"),
            (dict(menu=("c", "a", "b")), "different_menu"),
            (dict(complete=False), "incomplete"), (dict(subject="new"), "different_subject"),
            (dict(choice="assigned"), "assigned"), (dict(edition=3), "nonadjacent"),
        ):
            r = single_slot_choice(self.before, replace(self.after, **changes), **self.kw)
            self.assertEqual(r, {"excluded": reason})
        self.assertEqual(single_slot_choice(self.before, None, **self.kw), {"excluded": "no_followup"})

    def test_initial_choice_and_verified_terms_are_required(self):
        for changes, reason in (
            (dict(opened=()), "no_initial_choice"), (dict(choice="assigned"), "prior_assigned"),
            (dict(opened=("a",), limit=1), "prior_not_open_pair"),
            (dict(menu=("b", "a", "c")), "prior_not_open_pair"),
        ):
            r = single_slot_choice(replace(self.before, **changes), self.after, **self.kw)
            self.assertEqual(r, {"excluded": reason})
        for delta, reason in ((dict(matched_costs=False), "costs_unmatched"),
                              (dict(matched_updates=None), "updates_unknown")):
            r = single_slot_choice(self.before, self.after, **{**self.kw, **delta})
            self.assertEqual(r, {"excluded": reason})
        with self.assertRaises(ValueError):
            single_slot_choice(self.before, self.after, matched_updates=1, matched_costs=True)


class DirectionEvidenceTests(TestCase):
    def setUp(self):
        self.v = Visit("one", "editor", 2, ("a", "b"), ("b",), 1, "free", True)
        self.menu = RateBounds(20, 10, 7, 6)

    def test_tie_possible_at_either_endpoint(self):
        for lo, left, result in ((7, 2, "down"), (7, 3, "open"), (10, 1, "open"),
                                 (10, 0, "equal"), (11, 3, "up")):
            self.assertEqual(RateBounds(20, 10, lo, left).direction(), result)

    def test_same_counts_can_have_different_value(self):
        r = direction_evidence(self.v, "a", listed=replace(self.menu, reference=6),
                               inspected=None)
        self.assertEqual(r, dict(excluded=None, opened=False, listed_direction="up",
                                 inspected_direction=None, gained_direction=False))
        for lo, left, answer in ((7, 1, "down"), (10, 0, "equal"), (11, 2, "up"),
                                 (9, 1, "open")):
            r = direction_evidence(self.v, "b", listed=self.menu,
                                   inspected=RateBounds(20, 10, lo, left))
            self.assertEqual(r["inspected_direction"], answer)
            self.assertEqual(r["gained_direction"], answer != "open")

    def test_precision_and_opening_alone_do_not_add_direction(self):
        final = replace(self.menu, successes=11, pending=0)
        known = replace(self.menu, successes=11, pending=2)
        for start, end in ((known, final), (self.menu, None)):
            r = direction_evidence(self.v, "b", listed=start, inspected=end)
            self.assertTrue(r["opened"])
            self.assertFalse(r["gained_direction"])
        r = direction_evidence(replace(self.v, opened=()), "b", listed=self.menu, inspected=None)
        self.assertFalse(r["opened"])
        self.assertIsNone(r["excluded"])

    def test_reject_unseen_or_incompatible_evidence(self):
        for case, observed in (("a", self.menu), ("b", replace(self.menu, total=21)),
                               ("b", replace(self.menu, reference=11)),
                               ("b", replace(self.menu, successes=6)),
                               ("b", replace(self.menu, pending=7))):
            with self.assertRaises(ValueError):
                direction_evidence(self.v, case, listed=self.menu, inspected=observed)
        for changes in (dict(pending=-1), dict(successes=True), dict(total=0),
                        dict(reference=21), dict(pending=14)):
            with self.assertRaises(ValueError):
                replace(self.menu, **changes)
        with self.assertRaises(ValueError):
            direction_evidence(self.v, "b", listed=None, inspected=None)

    def test_restrictions_stay_visible(self):
        for changes, case, reason in ((dict(complete=False), "b", "incomplete"),
                                      (dict(choice="assigned"), "b", "assigned"),
                                      (dict(limit=2), "b", "not_single_slot"),
                                      ({}, "other", "not_offered")):
            r = direction_evidence(replace(self.v, **changes), case, listed=self.menu,
                                   inspected=None)
            self.assertEqual(r, {"excluded": reason})


if __name__ == "__main__":
    main()
