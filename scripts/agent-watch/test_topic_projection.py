"""Synthetic host data only. No provider calls or deployment."""
from hashlib import sha256
import json
import unittest

import support_series as host
import test_support_series as fixture


class TopicProjectionTest(unittest.TestCase):
    def setUp(self):
        self.f = fixture.SeriesTest()
        self.addCleanup(self.f.doCleanups)
        self.f.setUp()
        self.pin = self.candidate()

    def candidate(self):
        return host.topic_edition(self.f.db, self.f.head)

    def project(self, approval):
        return host.topic_bindings(self.f.db, self.f.head, approval)

    def support_only(self, approval):
        base = host.bindings(self.f.db, self.f.head)
        self.assertNotIn("AGENT_WATCH_TOPICS", base)
        self.assertNotIn("AGENT_WATCH_TOPICS_REVIEW", base)
        if approval:
            base["AGENT_WATCH_TOPICS_REVIEW"] = "hold"
        self.assertEqual(self.project(approval), base)

    def test_independent_approval_and_canonical_pair_order(self):
        f = self.f
        for approval in (None, f.series, f.pin, "sha256:" + self.pin):
            self.support_only(approval)
        env = self.project(self.pin)
        months = sorted(f.rows)[:-1]  # November is not approved yet.
        ids = sorted(f.rows[months[0]])
        vectors = [[f.rows[m][k][1] for k in ids] for m in months]
        pairs = [[a, b] for a, b in zip(vectors, vectors[1:])]
        raw = fixture.compact(dict(series=f.series, ids=ids, pairs=pairs))
        self.assertEqual(env["AGENT_WATCH_TOPICS"], raw)
        self.assertEqual(sha256(("augnes.agent-watch.topics.v1\n" + raw).encode()).hexdigest(), self.pin)
        self.assertEqual(env["AGENT_WATCH_TOPICS_REVIEW"], "sha256:" + self.pin)
        self.assertEqual(host.inspect(f.db)["checkpoint"], f.head)

    def test_pending_addition_does_not_expose_new_values(self):
        f = self.f
        before = self.project(self.pin)
        f.rows[fixture.NOV][fixture.PEER][1] = 0
        report = f.submit(1)
        self.assertEqual(self.project(self.pin), before)
        f.approve(report)
        self.support_only(self.pin)
        approved = json.loads(self.project(self.candidate())["AGENT_WATCH_TOPICS"])
        self.assertEqual(len(approved["pairs"]), 7)
        self.assertEqual(approved["pairs"][-1][1][0], 0)

    def test_offsetting_peer_edits_hold_both_pairs_and_require_a_new_pin(self):
        f = self.f
        self.assertEqual(f.rows[fixture.OCT][fixture.PEER][1], 400)
        f.approve(f.submit(1))
        prior = self.candidate()
        before = json.loads(self.project(prior)["AGENT_WATCH_TOPICS"])
        f.rows[fixture.OCT][fixture.PEER][1] += 17
        f.rows[fixture.OCT][before["ids"][1]][1] -= 17
        report = f.submit(2)
        self.support_only(prior)
        held = self.candidate()
        env = self.project(held)
        partial = json.loads(env["AGENT_WATCH_TOPICS"])
        self.assertEqual(partial["series"], env["AGENT_WATCH_REVIEW"][7:])
        self.assertEqual(partial["pairs"], before["pairs"][:-2] + [None, None])
        f.approve(report)
        self.support_only(prior)
        self.support_only(held)
        after = json.loads(self.project(self.candidate())["AGENT_WATCH_TOPICS"])
        self.assertEqual(after["pairs"][:-2], before["pairs"][:-2])
        self.assertEqual(after["pairs"][-2][1], after["pairs"][-1][0])
        self.assertEqual(after["pairs"][-1][0][:2], [417, 383])

    def test_pause_and_withdrawal_take_precedence_over_topic_approval(self):
        f = self.f
        old = f.head
        f.head = host.pause(f.db, "owner", f.head)
        for checkpoint in (None, old):
            with self.assertRaises(ValueError):
                host.topic_edition(f.db, checkpoint)
            with self.assertRaises(ValueError):
                host.topic_bindings(f.db, checkpoint, self.pin)
        self.support_only(self.pin)
        paused = self.candidate()
        self.assertEqual(json.loads(self.project(paused)["AGENT_WATCH_TOPICS"])["pairs"], [None] * 6)
        f.head = host.withdraw(f.db, "owner", f.head)
        self.assertIsNone(self.candidate())
        for pin in (self.pin, paused, None):
            self.assertEqual(self.project(pin), {"AGENT_WATCH_REVIEW": "withdrawn"})
