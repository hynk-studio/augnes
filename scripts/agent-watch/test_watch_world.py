"""Synthetic aggregate, provenance and isolation checks for the private reader."""
import unittest

from test_world_reader import row
from watch_world import project
from world_reader import build, digest, encode


def example():
    first = row(1, inspect=3, proof=[10, 5, 7, 1], edit=4, article="hidden text", answer="up")
    rows = [dict(r, series="world", reader="hidden reader", member="hidden path")
            for r in (first, row(2, False), row(3))]
    rows.append(row(1, keys=("trial", "alternative")))
    return build(rows, {"test": {"name": "hidden.zip", "sha256": "a"*64}},
                 {"world": {"a": {"ko": "질문", "en": "Question"}}})


class WatchWorld(unittest.TestCase):
    def test_keeps_original_citations_without_private_records_or_trials(self):
        doc = example()
        result = project(doc)
        self.assertEqual(list(result), ["a"])
        self.assertNotIn("hidden", encode(result))
        self.assertEqual(result["a"]["ko"], "질문")
        self.assertEqual(result["a"]["en"], "Question")
        points = result["a"]["points"]
        original = doc["series"]["world"]["questions"]["a"]["points"]
        self.assertEqual([p["citation"] for p in points], [p["citation"] for p in original])
        self.assertEqual(points[0]["answers"], {"up": 1, "down": 0, "equal": 0})
        self.assertNotIn("records", points[0])
        self.assertEqual(points[1]["counts"]["opened"], 0)
        self.assertIsNone(points[1]["interest_ended"])
        self.assertEqual(points[2]["counts"]["returned"], 1)

        self.assertEqual([p["return_eligible"] for p in points], [0, 0, 1])

    def test_gap_opportunity_includes_nonreturn_but_not_new_reader_or_missing_offer(self):
        rows = [dict(row(t, opened=t == 1), series="world") for t in range(1, 4)]
        rows += [dict(row(t, reader="missing"), series="world") for t in (1, 3)]
        rows.append(dict(row(3, reader="new"), series="world"))
        doc = build(rows, {"test": {"name": "test", "sha256": "a"*64}}, {})
        p = project(doc)["a"]["points"][-1]
        self.assertEqual((p["return_eligible"], p["counts"]["returned"]), (1, 0))

    def test_rejects_changed_edition_or_issue(self):
        doc = example()
        with self.assertRaises(ValueError):
            project(dict(doc, edition_sha256="f"*64))
        for name, value in (("issue", 0), ("citation", "wrong"), ("source_sha256", {})):
            doc = example()
            doc["series"]["world"]["questions"]["a"]["points"][0][name] = value
            doc.pop("edition_sha256")
            doc["edition_sha256"] = digest(doc)
            with self.assertRaises(ValueError):
                project(doc)

    def test_recompute_counts_even_if_all_digests_match(self):
        doc = example()
        q = doc["series"]["world"]["questions"]["a"]
        p = q["points"][0]
        p["counts"]["opened"] = True
        p.pop("citation")
        p["citation"] = "aw:world:a:1:" + digest(["world", "a", q["title"], q["ko"], q["en"], p])
        doc.pop("edition_sha256")
        doc["edition_sha256"] = digest(doc)
        with self.assertRaises(ValueError):
            project(doc)


if __name__ == "__main__":
    unittest.main()
