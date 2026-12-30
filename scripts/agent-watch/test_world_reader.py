"""Synthetic regression cases. No participant or archived example is included."""
import json
import unittest

from world_reader import build, digest, render


def row(issue, opened=True, reader="r", keys=("a", "b"), **fields):
    items = [dict(key=k, title=k, candidate=k, cue="", open=None, inspect=None, edit=None,
                  watch=None, note="", article="", answer=None, listed=None, proof=None)
             for k in keys]
    items[0].update(open=2 if opened else None, **fields)
    return dict(series="run", issue=issue, reader=reader, limit=1, items=items, arm="",
                source="test", member="menu", entry="0"*64)


def reader(*rows):
    return build(rows, {"test": {"name": "test", "sha256": "a"*64}}, {})


def points(*rows):
    return reader(*rows)["series"]["run"]["questions"]["a"]["points"]


class World(unittest.TestCase):
    def test_gap_is_not_adjacent_and_zero_is_not_disappearance(self):
        p = points(row(3), row(2, False), row(1), row(3, reader="new"), row(4))
        self.assertEqual((p[1]["counts"]["eligible"], p[1]["counts"]["opened"]), (1, 0))
        self.assertIsNone(p[1]["interest_ended"])
        self.assertEqual((p[2]["counts"]["eligible"], p[2]["counts"]["returned"]), (0, 1))
        self.assertEqual(p[3]["counts"]["reselected"], 1)

    def test_missing_visit_or_offer_does_not_confirm_a_return(self):
        for middle in ([], [row(2, keys=("c", "b"))]):
            p = points(row(1), *middle, row(3))
            self.assertEqual([x["issue"] for x in p], [1, 3])
            self.assertIsNone(p[-1]["records"][0]["reselected"])
            self.assertEqual(p[-1]["counts"]["returned"], 0)

    def test_pending_evidence_is_distinct_from_explicit_deferral(self):
        early = row(1, inspect=3, proof=[10, 5, 3, 6], edit=4, article="range")
        late = row(2, False, listed=[10, 5, 6, 1], edit=2, article="higher", answer="up")
        before, after = points(early, late)
        self.assertEqual((before["counts"]["pending"], before["counts"]["held"]), (1, 0))
        self.assertEqual((after["counts"]["from_list"], after["counts"]["new_direction"]), (1, 1))
        self.assertIsNone(after["records"][0]["gained_on_inspection"])
        self.assertEqual(after["counts"]["exact"], 0)

    def test_no_later_or_unseen_proof(self):
        for r in [row(1, proof=[10, 5, 6, 0]), row(1, False, inspect=2),
                  row(1, edit=3, article="up", answer="up", listed=[10, 5, 2, 7],
                      inspect=4, proof=[10, 5, 7, 0])]:
            with self.assertRaises(ValueError):
                reader(r)

    def test_no_silent_change_of_question_or_reference(self):
        early = row(1, inspect=3, proof=[10, 5, 2, 7])
        for later in [row(2, inspect=3, proof=[10, 4, 6, 0]),
                      row(2, inspect=3, proof=[10, 5, 1, 0]), row(2, title="different")]:
            with self.assertRaises(ValueError):
                reader(early, later)
        with self.assertRaises(ValueError):
            reader(early, early)

    def test_point_and_snapshot_have_different_scope(self):
        a = reader(row(1))
        b = reader(row(1, cue="correction"))
        self.assertNotEqual(a["edition_sha256"], b["edition_sha256"])
        for k in ("a", "b"):
            before, after = [d["series"]["run"]["questions"][k]["points"][0] for d in (a, b)]
            self.assertEqual(before["citation"] == after["citation"], k == "b")
            payload = dict(after)
            ref = payload.pop("citation")
            self.assertEqual(ref, "aw:run:"+k+":1:"+digest(["run", k, k, k, k, payload]))

    def test_embed_only_private_projection(self):
        d = reader(row(1, cue="</script>", unseen_value=123))
        page = render(d)
        text = page.split('id="document">')[1].split("</script>")[0]
        self.assertEqual(json.loads(text), d)
        self.assertNotIn("unseen_value", text)
        with self.assertRaises(ValueError):
            render(dict(d, visibility="public"))


if __name__ == "__main__":
    unittest.main()
