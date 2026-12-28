"""Small, synthetic counterexamples to unsafe readings of observational data."""
from collections import Counter
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import contrast
import ledger
from model import digest
from panels import compare_panels, panel
from routes import Move, Visit
from test_ledger import monthly, reviewed, studies


def request(kind, query, data=None):
    return dict(kind=kind, source="example", revision="blue", question=query, data=data,
                data_id=digest(data), artifacts={} if kind == "topics" else {"slice": "a" * 64})


def example():
    return request("regions", dict(activity_code="repairs", year=2025, unit="message"),
                   {"North": [1000, 700, 1100, 900], "South": [1000, 1200, 800, 900],
                    "Islands": [1000, 1000, 900, None]})


def basket():
    packet = monthly()
    rows = [dict(packet["rows"][0], topic_id=i, label=i, value_bp=value, month="2023-0" + str(m))
            for i, cells in (("a", (100, 150, 200)), ("b", (100, 250, 400)), ("c", (700, 500, 300)))
            for m, value in enumerate(cells, 1)]
    q = dict(products=["desk"], months=["2023-01", "2023-02", "2023-03"],
             geo="world", metric="requests", topics=["a", "b", "c"], exclude=["c"])
    return dict(packet, rows=rows, row_count=len(rows)), request("topics", q)


def table(cls, rows):
    return {"columns": list(cls._fields), "rows": [list(r) for r in rows]}


def move(src, k, human, model, other_match):
    agree = int(human == model)
    return Move(src, k, 2, agree, 1, other_match, 1, other_match, 1, human, model, human, model,
                1, agree, 0, 1, agree, 0)


class ComparisonTests(unittest.TestCase):
    def test_read_only_and_pin(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp) / "evidence"
            ledger.initialize(p)
            raw, query = basket()
            with ledger.connect(p, write=True) as db:
                ledger.ingest(db, raw)
            before = ledger.file_hash(p)
            with ledger.connect(p) as db:
                first = contrast.run(db, query)
                self.assertEqual(first, contrast.run(db, deepcopy(query)))
                self.assertEqual(first["import_trust"], "imported_unverified")
                self.assertEqual(first["analysis"], "exploratory")
                with self.assertRaises(ValueError):
                    contrast.run(db, dict(query, revision="missing"))
                changed = example()
                result = contrast.run(db, changed)
                changed["data"]["North"][0] += 1
                with self.assertRaises(ValueError):
                    contrast.run(db, changed)
                changed["data_id"] = digest(changed["data"])
                updated = contrast.run(db, changed)
                self.assertEqual(result["question_id"], updated["question_id"])
                self.assertNotEqual(result["result_id"], updated["result_id"])
            self.assertEqual(before, ledger.file_hash(p))

    def test_renormalization_and_perturbation(self):
        raw, query = basket()
        q = query["question"]
        tables = contrast.topics(raw, q, None)["tables"]
        self.assertEqual(tables[0]["rows"][0]["path"], "up_both")
        self.assertEqual(tables[2]["rows"][0]["path"], "down_both")
        self.assertTrue(tables[2]["rows"][0]["reverse_vs_published"])
        self.assertTrue(tables[0]["rows"][0]["strict_up_under_rounding"])
        raw["rows"][2]["value_bp"] += 1
        changed = contrast.topics(raw, q, None)["tables"]
        self.assertNotEqual(changed[2]["rows"][1]["delta_pp"], tables[2]["rows"][1]["delta_pp"])
        self.assertEqual(changed[0]["rows"][1]["delta_pp"], tables[0]["rows"][1]["delta_pp"])

    def test_break_held_even_if_values_match(self):
        raw, query = basket()
        q = query["question"]
        raw["rows"][-1]["method"] = "revised"
        published, all_rows, kept = contrast.topics(raw, q, None)["tables"]
        self.assertIn("method", published["rows"][-1]["reasons"])
        self.assertNotIn("rank", published["rows"][0])
        self.assertTrue(all(r["status"] == "hold" for r in all_rows["rows"]))
        self.assertTrue(all(r["status"] == "observed" for r in kept["rows"]))
        raw["rows"].pop()
        self.assertIn("absent_cell", contrast.topics(raw, q, None)["tables"][1]["rank_hold"])
        with self.assertRaises(ValueError):
            contrast.topics(raw, dict(q, topics=["a", "c"]), None)
        with self.assertRaises(ValueError):
            contrast.topics(raw, dict(q, months=["2023-01", "2023-03", "2023-04"]), None)
        raw["rows"][0]["value_bp"] = raw["rows"][3]["value_bp"] = 0
        self.assertIn("zero_denominator", contrast.topics(raw, q, None)["tables"][2]["rank_hold"])

    def test_regional_questions_differ(self):
        x = contrast.run(None, example())["result"]
        self.assertEqual(x["current_up_and_larger"], 0)
        self.assertEqual([z["up"] for z in x["counts"]], [1, 1, 1, 0, 1, 0])
        self.assertEqual(x["incomplete"], {"Islands": [3]})
        self.assertEqual(x["changes_milli_pp"]["North"]["difference"], 100)

    def test_topic_and_activity_axes(self):
        q = dict(months=["2023-01", "2023-02", "2023-03"], geo="A", unit="work", labels=["x"])
        report = contrast.run(None, request("series", q, {"x": [0, None, 1]}))
        self.assertEqual(report["result"]["series"]["x"]["status"], "hold")
        self.assertIsNone(report["axes"]["actor"])
        with self.assertRaises(ValueError):
            contrast.run(None, request("series", q, {"x": [0, True, 1]}))

    def test_fixed_group_reversal_and_no_arbitrary_tie_break(self):
        counts = [Counter(a=90, b=10), Counter(a=10, b=90)]
        hits = [Counter(a=18, b=9), Counter(a=1, b=72)]
        z = panel(counts, hits, {"a", "b"})
        self.assertAlmostEqual(z["change_pp"], 46)
        self.assertAlmostEqual(z["within_pp"], -10)
        self.assertAlmostEqual(z["mix_pp"], 56)
        self.assertAlmostEqual(z["equal_change_pp"], -10)
        self.assertEqual(z["matched_draws"], 20)
        self.assertEqual(compare_panels(counts, hits)["panels"]["without_top"]["status"], "hold")
        self.assertEqual(panel(counts, hits, set())["status"], "hold")

    def test_multiple_tags_and_unobserved_marker(self):
        packet = studies()
        q = dict(start="2023-02-01", days=2, markers=["x", "y"], primary="x", rule="v1")
        data = {"A": dict(title=["x", "y"], latest=["x"], title_or_abs=["x", "y"]),
                "B": dict(title=[], latest=[], title_or_abs=[])}
        with self.assertRaises(ValueError):
            contrast.research(packet, q, data, coverage=reviewed(packet))
        packet["rows"][-1]["marker"] = 0
        z = contrast.research(packet, q, data, coverage=reviewed(packet))
        self.assertEqual((z["assignments"], z["multiple"], z["untagged"]), (2, 1, 1))
        self.assertEqual(len(z["trials"]), 14)
        self.assertFalse(z["candidates_across_specs"])
        for bounds in (None, dict(reviewed(packet), observed_from=q["start"] + "T00:00:00Z"),
                       dict(reviewed(packet), observed_until="2023-02-05T00:00:00Z")):
            with self.assertRaisesRegex(ValueError, "hold"):
                contrast.research(packet, q, data, coverage=bounds)
        with self.assertRaises(ValueError):
            contrast.research(packet, dict(q, days=20), data, coverage=reviewed(packet))
        with self.assertRaises(ValueError):
            contrast.research(packet, dict(q, rule="different"), data, coverage=reviewed(packet))
        data["B"]["latest"] = ["x"]
        with self.assertRaises(ValueError):
            contrast.research(packet, q, data, coverage=reviewed(packet))

    def test_same_panel_size_can_hide_turnover(self):
        packet = studies()
        seed = packet["rows"][0]
        q = dict(start="2023-02-01", days=4, markers=["x"], primary="x", rule="v1")
        events, data = [], {}
        for group, days in {"steady": (2, 7), "early": (1, 6), "late": (3, 9)}.items():
            for day in days:
                key = group + str(day)
                events.append(dict(seed, group_id=group, project=key,
                                   occurred_at=f"2023-02-{day:02d}T00:00:00Z"))
                data[key] = dict(title=["x"], title_or_abs=["x"], latest=["x"])
        packet.update(rows=events, row_count=len(events))
        report = contrast.research(packet, q, data, coverage=reviewed(packet))
        trials = {t["window"]: t for t in report["trials"] if t["field"] == "title"}
        a, b = trials["main"], trials["shift_plus"]
        self.assertEqual(a["panels"]["common"]["paired"], b["panels"]["common"]["paired"])
        self.assertNotEqual(a["common_group_id"], b["common_group_id"])
        self.assertEqual(report["fixed_group_count"], 1)
        self.assertEqual(a["fixed_across_windows"]["paired"], 1)

    def test_matched_subset_and_opposite_ranking(self):
        v = [move(1, 4, 0, 0, 1), move(1, 4, 0, 0, 1),
             move(2, 130, 0, 0, 0), move(2, 130, 1, 2, 0)]
        q = dict(pool="main", available=5, exclusions={"direct": 1})
        r = contrast.run(None, request("paths", q, table(Move, v)))["result"]
        self.assertEqual(r["raw_vs_gap_reversals_by_min_k"], [[2, 101]])
        self.assertIsNone(r["groups"][1]["other_goal"]["observed_pct"])
        self.assertIsNone(r["persistence"])
        self.assertIsNone(r["free_choice_rate"])
        self.assertIsNone(r["repeated"][0]["human_human_pct"])
        v[0] = v[0]._replace(other=2)
        with self.assertRaises(ValueError):
            contrast.run(None, request("paths", q, table(Move, v)))

    def test_first_moves_and_peer_counts_must_reconcile(self):
        q = dict(pool="main", available=2, exclusions={})
        a = move(1, 4, 0, 0, 1)
        b = move(1, 4, 0, 1, 0)
        for changes in (dict(match=0), dict(human_html=2), dict(human_html=2, model_html=2),
                        dict(same_other=0, same_other_d=0), dict(same_other_d=0),
                        dict(agreed=0), dict(hash_n=2), dict(people_moves=2, agreed=2, hh=0),
                        dict(people_moves=2, agreed=1, hh=2)):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                contrast.paths(None, q, table(Move, [a._replace(**changes), b]))
        with self.assertRaises(ValueError):
            contrast.paths(None, q, table(Move, [a, b._replace(model_html=0)]))
        with self.assertRaises(ValueError):
            contrast.paths(None, q, table(Move, [a._replace(k=2), b._replace(k=2, people_moves=2)]))

    def test_inexact_html_preserves_list_identity(self):
        q = dict(pool="main", available=1, exclusions={})
        row = move(1, 3, 0, 1, 0)._replace(other=0, other_d=0, distance=-1, exact=0,
                                         human_html=-1, model_html=4)
        for other in (4, -1):
            result = contrast.paths(None, q, table(Move, [row._replace(model_html=other)]))
            self.assertEqual(result["all"]["same"], 0)
            self.assertEqual(result["order"]["human_html"]["n"], 0)
        for changes in (dict(match=1), dict(model_list=3), dict(human_html=-2), dict(exact=1)):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                contrast.paths(None, q, table(Move, [row._replace(**changes)]))

    def test_views_and_clickstream_have_no_exposure_denominator(self):
        q = dict(project="paper", article="desk", access="all", agent="user",
                 start="2023-01-31", end="2023-02-03")
        data = {"2023-01-31": 0, "2023-02-01": 3}
        jan, feb = contrast.views(None, q, data)["months"]
        self.assertEqual(jan["total"], 0)
        self.assertIsNone(feb["total"])
        rows = table(Visit, [Visit(1, 5, 3, 1, 1, 0, 1, 0)])
        click = contrast.traffic(None, dict(pool="main", project="paper", month="2023-02"), rows)
        self.assertEqual(click["tests"][0]["n"], 1)
        self.assertIsNone(click["tests"][1]["model_top_pct"])
        self.assertIsNone(click["choice_rate"])
