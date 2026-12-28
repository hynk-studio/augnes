"""Small private examples. No live graph, URL requests or publication."""
from copy import deepcopy
import unittest

from model import digest
import relations


class RelationTest(unittest.TestCase):
    def setUp(self):
        value = dict(schema="augnes.agent-watch.observation.v1", publication=False, simulation=True,
                     id="aw-" + digest("topic"), analysis_sha256=digest("analysis"),
                     edition_sha256=digest("1"),
                     values=dict(published_bp=[112, 135], displayed_total_bp=[9900, 9850]),
                     source=dict(records=[1, 4], sha256=digest("data")))
        self.record = dict(value, record_sha256=digest(value))
        self.node = dict(id="c8", title="A different unit", url="https://example.org/study")
        self.graph = dict(nodes=[self.node])
        self.review = dict(schema="augnes.agent-watch.method-review.v1", reviewed_on="2026-12-28",
                           status="reviewed", kind="method_context",
                           reading=relations.reading_pin(self.record),
                           explanation=dict(ko="표본 차이", en="Different samples"),
                           news=dict(id="c8", node_sha256=digest(self.node), url=self.node["url"],
                                     locator="Figure 1"))
        self.pin = digest(self.review)

    def resolve(self, **changes):
        inputs = dict(record=self.record, graph=self.graph, review=self.review, expected=self.pin)
        return relations.resolve(**(inputs | changes))

    def test_two_views_one_reference_no_new_confirmation(self):
        link = self.resolve()["link"]
        self.assertEqual(link["id"], self.pin)
        self.assertEqual(link["news"]["node_sha256"], digest(self.node))
        self.assertEqual(link["reading"]["records"], [1, 4])
        before = relations.evidence(self.record, [])
        for links in ([link], [link, deepcopy(link), None, link]):
            self.assertEqual(relations.evidence(self.record, links),
                             dict(before, method_references=[self.pin]))
        self.assertEqual(len(before["source_files"]), 1)
        self.assertEqual(before["independent_confirmations_added"], 0)

    def test_only_a_separately_pinned_method_review_can_display(self):
        changes = [dict(kind=k) for k in relations.KINDS if k != "method_context"]
        changes += [dict(status="pending"), dict(status="rejected"), dict(reviewed_on="tomorrow"),
                    dict(note="SECRET"), dict(explanation=dict(en="one language")),
                    dict(news=dict(self.review["news"], url="https://example.org/other")),
                    dict(news=dict(self.review["news"], locator=""))]
        for changeset in changes:
            candidate = dict(self.review, **changeset)
            with self.subTest(changeset=changeset):
                result = self.resolve(review=candidate, expected=digest(candidate))
                self.assertIsNone(result["link"])
                self.assertEqual(result["recheck"], ["relation"])
        changed = dict(self.review, explanation=dict(ko="변경", en="Edited"))
        self.assertIsNone(self.resolve(review=changed)["link"])
        self.assertIsNone(self.resolve(expected=digest("another review"))["link"])

    def test_context_changes_do_not_retract_the_observation(self):
        for nodes in ([], [self.node, self.node], [dict(self.node, title="New")],
                      [dict(self.node, id="alternative")], [None]):
            result = self.resolve(graph=dict(nodes=nodes))
            self.assertEqual(result["recheck"], ["relation"])
            self.assertIsNone(result["link"])
        unrelated = dict(nodes=[dict(self.node, id="other"), self.node])
        self.assertEqual(self.resolve(graph=unrelated), self.resolve())

    def test_a_new_methods_review_can_keep_the_same_reading(self):
        changed = dict(self.node, title="Updated methods")
        graph = dict(nodes=[changed])
        review = dict(self.review, news=dict(self.review["news"], node_sha256=digest(changed)))
        self.assertIsNone(self.resolve(graph=graph, review=review)["link"])
        replacement = self.resolve(graph=graph, review=review, expected=digest(review))["link"]
        self.assertEqual(replacement["reading"], self.review["reading"])
        self.assertNotEqual(replacement["id"], self.pin)
        self.assertIsNone(self.resolve(review=review, expected=digest(review))["link"])

    def test_corrections_cannot_inherit_an_old_relationship(self):
        self.assertEqual(self.resolve(record=None)["recheck"], ["analysis", "relation"])
        for k in ("published_bp", "displayed_total_bp", "analysis_sha256", "edition_sha256", "source"):
            revised = deepcopy(self.record)
            if k in revised["values"]:
                revised["values"][k][0] += 1
            elif k == "source":
                revised[k]["records"][0] += 1
            else:
                revised[k] = digest("replacement")
            for repin in (False, True):
                if repin:
                    del revised["record_sha256"]
                    revised["record_sha256"] = digest(revised)
                result = self.resolve(record=revised)
                self.assertIsNone(result["link"])
                self.assertEqual(result["recheck"], ["analysis", "relation"])
