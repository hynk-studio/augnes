"""Boundary checks for the read-only CSV example. Run directly with Python 3.10+."""
import csv
import hashlib
import unittest
from itertools import combinations

from csv_lineage import RESULTS, read_csv, review

HEADER = "key,group,amount,unit,include\n"
ROWS = ["a,X,2,kg,1", "b,Y,3,kg,1", "c,Y,3,kg,0"]


def raw(rows):
    return (HEADER + "\n".join(rows) + "\n").encode()


def compare(rows, **opts):
    return review(read_csv(raw(ROWS)), read_csv(raw(rows)), "X", **opts)


class TestLineage(unittest.TestCase):
    def test_backward_keeps_roles_and_exclusions(self):
        out = compare(ROWS, result="share")["before"]
        self.assertEqual(out["sha256"], hashlib.sha256(raw(ROWS)).hexdigest())
        self.assertEqual(out["values"], {"subtotal": 2, "total": 5, "share": "2/5"})
        self.assertEqual([(r["line"], r["key"], r["roles"]) for r in out["rows"]],
                         [(2, "a", ["subtotal", "total"]), (3, "b", ["total"]), (4, "c", [])])

    def test_forward_and_backward_agree_for_every_subset(self):
        # Separate membership check. All filter decisions are known, amounts need not be.
        expected = {"subtotal": {"a"}, "total": {"a", "b"}, "share": {"a", "b"}}
        for size in range(4):
            for keys in combinations("abc", size):
                view = compare(ROWS, keys=keys)["after"]
                for result, required in expected.items():
                    self.assertEqual(result in view["uses_selected_amounts"], bool(required.intersection(keys)))
                    self.assertEqual(result in view["all_amounts_selected"], required.issubset(keys))

    def test_filter_entry_and_exit(self):
        joined = compare([*ROWS[:2], "c,Y,3,kg,1"], keys=["c"])
        self.assertEqual(joined["before"]["uses_selected_amounts"], [])
        self.assertEqual(joined["after"]["uses_selected_amounts"], ["total", "share"])
        self.assertEqual(joined["after"]["values"]["share"], "1/4")
        self.assertEqual(joined["by_role"]["total"]["entered"], ["c"])
        swapped = compare([ROWS[0], "b,Y,3,kg,0", "c,Y,3,kg,1"])
        self.assertEqual(swapped["changed_values"], [])
        self.assertEqual(swapped["changed_inputs"], ["total", "share"])
        self.assertEqual(swapped["by_role"]["total"]["left"], ["b"])

    def test_reassignment_changes_only_the_numerator_role(self):
        out = compare([ROWS[0], "b,X,3,kg,1", ROWS[2]])
        self.assertEqual(out["changed_inputs"], ["subtotal", "share"])
        self.assertEqual(out["changed_values"], ["subtotal", "share"])
        self.assertEqual(out["after"]["values"]["share"], "1")

    def test_values_can_cancel_or_scale_together(self):
        offset = compare(["a,X,3,kg,1", "b,Y,2,kg,1", ROWS[2]])
        self.assertEqual(offset["changed_values"], ["subtotal", "share"])
        self.assertEqual(offset["by_role"]["total"]["revised"], ["a", "b"])
        scaled = compare(["a,X,4,kg,1", "b,Y,6,kg,1", ROWS[2]])
        self.assertEqual(scaled["changed_inputs"], list(RESULTS))
        self.assertEqual(scaled["changed_values"], ["subtotal", "total"])

    def test_reorder_rebinds_only_locations(self):
        out = compare(ROWS[::-1], keys=["a"])
        self.assertTrue(out["refresh_edition"])
        self.assertEqual(out["moved"], ["a", "c"])
        self.assertEqual(out["before"]["rows"][0]["line"], 2)
        self.assertEqual(out["after"]["rows"][0]["line"], 4)
        self.assertEqual(out["changed_inputs"], [])
        self.assertFalse(compare(ROWS)["refresh_edition"])

    def test_insert_delete_and_unrelated_edits(self):
        out = compare([ROWS[0], "d,Y,3,kg,1", ROWS[2]], keys=["b", "d"])
        self.assertEqual((out["added"], out["removed"]), (["d"], ["b"]))
        self.assertEqual(out["changed_values"], [])
        self.assertEqual(out["changed_inputs"], ["total", "share"])
        excluded = compare([*ROWS[:2], "c,Y,9,kg,0"])
        self.assertEqual(excluded["changed_inputs"], [])
        self.assertTrue(excluded["refresh_edition"])

    def test_zero_is_not_a_defined_ratio(self):
        for rows in (["a,X,0,kg,1"], ["a,X,2,kg,0"]):
            out = compare(rows)["after"]
            self.assertIsNone(out["values"]["share"])
            self.assertEqual(out["hold"], "zero denominator")

    def test_invalid_or_ambiguous_data_are_refused(self):
        for rows in ([], ROWS + [ROWS[0]], ["a,X,2,kg,2"], ["a,X,,kg,1"],
                     ["a,X,-1,kg,1"], ["a,X,2,kg"], ["a,X,2,kg,1,extra"],
                     ['"a\na",X,2,kg,1'], ["a,X,2,kg,1", "b,Y,3,g,1"], ['"a,X,2,kg,1']):
            with self.subTest(rows=rows), self.assertRaises((ValueError, csv.Error)):
                read_csv(raw(rows))
        with self.assertRaises(ValueError):
            read_csv(b"amount,group,key,unit,include\n2,X,a,kg,1\n")
        with self.assertRaises(ValueError):
            compare(["a,X,2,g,1"])
        with self.assertRaises(ValueError):
            compare(ROWS, keys=["unknown"])
        with self.assertRaises(ValueError):
            review(read_csv(raw(ROWS)), read_csv(raw(ROWS)), "Z")

    def test_csv_quotes_and_exact_large_amounts(self):
        number = 10**25 + 3
        out = compare([f'"a,1",X,{number},kg,1', "b,Y,1,kg,1"], keys=["a,1"])["after"]
        self.assertEqual(out["rows"][0]["line"], 2)
        self.assertEqual(out["values"]["share"], f"{number}/{number+1}")


if __name__ == "__main__":
    unittest.main()
