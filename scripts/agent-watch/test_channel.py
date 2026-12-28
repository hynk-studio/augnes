"""Read the trusted checkpoint from an independent intake and a synthetic source desk."""
from contextlib import closing
from copy import deepcopy
from hashlib import sha256
import json
import sqlite3
import unittest

import bulletin
import catalog
import channel
import coordinator
from editorial import replay
import intake
import ledger
from model import digest
from sources import witness
import test_catalog


ISSUE = "repairs"
AT = "2025-01-02T01:00:00.000Z"


class ChannelTest(unittest.TestCase):
    def setUp(self):
        self.case = c = test_catalog.CatalogTest()
        self.addCleanup(c.doCleanups)
        c.setUp()
        self.db = c.inbox.with_name("channel")
        self.item = c.bundle["bulletin"]
        self.args = self.db, ISSUE, c.graph

    def advance(self, previous=None):
        spec = dict(bundle=self.case.bundle, journal=self.case.journal)
        return channel.advance(self.db, spec, digest(spec), self.case.graph, previous)

    def begin(self, **extra):
        coordinator.initialize(self.db, dict(initial=self.case.inbox, **extra))
        self.case.accept()
        coordinator.activate(self.db, self.item, self.case.pin, anchor="demo")
        checkpoint = self.advance()
        coordinator.enqueue(self.db, "initial", self.item, AT)
        self.assertIsNotNone(coordinator.pending(self.db, ISSUE))
        return checkpoint

    def closed(self, state="hold"):
        self.assertEqual(channel.read(*self.args), (state, None))
        self.assertIsNone(coordinator.pending(self.db, ISSUE))
        for path in catalog.PATHS.values():
            r = channel.response(*self.args, path + ".json")
            retry = state != "withdrawn"
            self.assertEqual((r["status"], r["cache"]), (503 if retry else 410, "no-store"))
            self.assertEqual(json.loads(r["body"]), dict(status=state, usable=False, retry=retry,
                                                         simulation=True, publication=False))

    def test_pins_local_acceptance_and_missing_authority(self):
        c = self.case
        coordinator.initialize(self.db, {"initial": c.inbox})
        with self.assertRaises(ValueError):
            self.advance()
        c.accept()
        with self.assertRaises(ValueError):
            self.advance()
        coordinator.activate(self.db, self.item, c.pin, anchor="demo")
        with self.assertRaises(ValueError):
            channel.advance(self.db, dict(bundle=c.bundle, journal=c.journal), digest("other"), c.graph)
        self.assertEqual(channel.response(*self.args, "/agent-watch.json")["status"], 503)
        self.advance()
        self.assertEqual(channel.response(*self.args, "/agent-watch.json")["status"], 200)
        coordinator.enqueue(self.db, "initial", self.item, AT)
        intake.withdraw(c.inbox, "sue", c.slot, c.pin)
        self.closed()

    def test_reject_stale_update_and_independently_valid_fork(self):
        c = self.case
        head = self.begin()
        before = deepcopy(c.journal)
        c.step("terms", issue=ISSUE, terms_id=digest("expired"), permitted=False, actor="owner")
        held = self.advance(head)
        self.closed()
        c.journal, c.desk = before, replay(before, digest(before))
        c.issue("correct", [dict(c.claim, statement="Fork.")])
        c.bundle["edition_sha"] = c.seal
        for predecessor in (head, held, None):
            with self.assertRaises(ValueError):
                self.advance(predecessor)
            self.closed()

    def test_pending_correction_and_approved_replacement(self):
        c = self.case
        head = self.begin()
        proposal = c.step("propose", issue=ISSUE, actor="writer", claims=[
            dict(c.claim, statement="Revised reading.")], action="correct", note="PRIVATE")
        held = self.advance(head)
        self.closed()
        vote = c.step("review", proposal=proposal, actor="reader", verdict="accept", reason="PRIVATE")
        seal = c.step("approve", actor="owner", proposal=proposal, decision=vote)
        with self.assertRaises(ValueError):
            self.advance(held)  # stale edition, valid history
        self.closed()
        c.bundle["edition_sha"] = seal
        self.advance(held)
        for path in catalog.PATHS.values():
            payload = json.loads(channel.response(*self.args, path + ".json")["body"])
            citation = payload["citation"]
            self.assertEqual((citation["edition_sha256"], citation["replaces"]), (seal, 1))
            self.assertIn("statement", citation["changed_fields"])
        current = channel.read(*self.args)[1]["article"]["data"]
        self.assertEqual(current["claims"][0]["statement"], "Revised reading.")
        self.assertIsNotNone(coordinator.pending(self.db, ISSUE))

    def test_damaged_checkpoint_blocks_reading_and_pending_delivery(self):
        self.begin()
        with closing(sqlite3.connect(self.db)) as local, local:
            local.execute("UPDATE readings SET checkpoint=? WHERE issue=?", (digest("wrong"), ISSUE))
        reply = channel.response(*self.args, "/agent-watch/article.json")
        self.assertEqual(reply["status"], 503)
        self.assertEqual(json.loads(reply["body"])["status"], "unavailable")
        with self.assertRaises(ValueError):
            coordinator.pending(self.db, ISSUE)

    def test_next_month_independent_from_current_reading(self):
        head = self.begin()
        old = self.case.bundle["packet"]
        new = dict(deepcopy(old), revision="green", sequence=2, row_count=6,
                   verified_at="2023-04-05T00:00:00Z")
        new["rows"].extend(dict(r, month="2023-03") for r in old["rows"] if r["month"] == "2023-02")
        new["rows"][-1].update(status="withheld", value_bp=None)
        result = channel.compare(self.db, ISSUE, head, new, digest(new), "2023-03")
        self.assertFalse(result["requires_review"])
        self.assertEqual(result["next"]["status"], "hold")
        self.assertNotEqual(result["checkpoint"], head)
        for page in channel.read(*self.args)[1].values():
            self.assertEqual(page["citation"]["next_comparison"], "hold")
            self.assertEqual(page["citation"]["months"], ["2023-01", "2023-02"])
        self.assertIsNotNone(coordinator.pending(self.db, ISSUE))

    def test_newer_comparison_cannot_be_rolled_back_or_overwritten(self):
        head = self.begin()
        old = self.case.bundle["packet"]
        second = dict(deepcopy(old), revision="green", sequence=2, row_count=6,
                      verified_at="2023-04-05T00:00:00Z")
        second["rows"].extend(dict(r, month="2023-03") for r in old["rows"] if r["month"] == "2023-02")
        third = dict(deepcopy(second), revision="amber", sequence=3)
        third["rows"][-1]["value_bp"] += 1  # Same readiness, different supporting data.

        def compare(previous, packet):
            return channel.compare(self.db, ISSUE, previous, packet, digest(packet), "2023-03")

        earlier = compare(head, second)
        latest = compare(earlier["checkpoint"], third)
        self.assertEqual(earlier["next"]["status"], latest["next"]["status"])
        self.assertNotEqual(earlier["checkpoint"], latest["checkpoint"])
        checkpoint = latest["checkpoint"]
        for bad in (second, dict(second, sequence=3, revision="purple"),
                    dict(second, sequence=3, revision="amber"), dict(third, sequence=4)):
            with self.assertRaises(ValueError):
                compare(checkpoint, bad)
        self.assertEqual(compare(checkpoint, third), latest)

    def test_pending_withdrawal_and_terminal_removal(self):
        c = self.case
        head = self.begin()
        proposal = c.step("propose", issue=ISSUE, actor="writer", claims=[], action="withdraw", note="PRIVATE")
        held = self.advance(head)
        self.closed()
        vote = c.step("review", proposal=proposal, actor="reader", verdict="accept", reason="PRIVATE")
        c.step("approve", actor="owner", proposal=proposal, decision=vote)
        terminal = self.advance(held)
        c.step("terms", issue=ISSUE, terms_id=digest("renewed"), permitted=True, actor="owner")
        with self.assertRaises(ValueError):
            self.advance(terminal)
        self.closed("withdrawn")

    def test_peer_change_requires_new_source_and_editorial_review(self):
        c = self.case
        source = c.inbox.with_name("green.csv")
        source.write_bytes(b"updated synthetic table")
        checksum = sha256(source.read_bytes()).hexdigest()
        packet = dict(deepcopy(c.bundle["packet"]), sequence=2, revision="green",
                      artifacts={source.name: checksum})
        packet["rows"][-1]["value_bp"] += 100  # Orders, outside the primary pair
        with ledger.connect(c.inbox.with_name("db"), write=True) as conn:
            profile = dict(source="example", issue=ISSUE, artifact=source.name, checksum=checksum,
                           url="https://example.org/green", published="2023-03-01",
                           question=self.item["assessment"]["question"], method=digest("test"),
                           publication_evidence=digest("notice"), release_id=ledger.ingest(conn, packet)["id"])
            new = bulletin.prepare(conn, profile, digest(profile), source)
        pin = digest(new)
        second = c.inbox.with_name("second")
        intake.initialize(second, dict(one="collector", two="reviewer", three="publisher"), [pin])
        head = self.begin(other=second)
        report = channel.compare(self.db, ISSUE, head, packet, digest(packet))
        self.assertTrue(report["requires_review"])
        held = report["checkpoint"]
        self.closed()
        with self.assertRaises(ValueError):
            channel.compare(self.db, ISSUE, head, packet, digest(packet))
        c.issue("correct", [dict(c.claim, statement="Text-only update.")])
        c.bundle["edition_sha"] = c.seal
        held = self.advance(held)
        self.closed()  # approval of the old release cannot lift the comparison hold

        slot = intake.submit(second, "one", new)["slot"]
        intake.review(second, "two", slot, pin, "accept")
        coordinator.activate(self.db, new, pin, previous=c.pin, anchor="demo")
        self.closed()
        c.journal = deepcopy(c.journal)
        c.journal["sources"]["example"]["releases"].extend(new["sources"]["example"]["releases"])
        c.desk = replay(c.journal, digest(c.journal))
        previous = c.desk.active["example"]["receipt"]
        c.step("receive", **new["arrival"], previous=previous, actor="writer")
        doc = dict(new["document"], id="green:1", status="baseline", seen=c.desk.now,
                   versionKnown=True, revision="sha256:" + new["observation_id"][3:])
        c.step("match", issue=ISSUE, document=doc, receipt=witness("example", doc, source, checksum))
        c.issue("correct", [dict(c.claim, revision="green", source=profile["url"])])
        c.bundle.update(bulletin=new, packet=packet, edition_sha=c.seal)
        self.advance(held)
        pages = channel.read(*self.args)[1]
        self.assertEqual(pages["overview"]["data"]["displayed_total_bp"], [10000, 6100])
        self.assertEqual(pages["news"]["data"]["observation"]["id"], new["observation_id"])
        self.assertIsNone(coordinator.pending(self.db, ISSUE))

    def test_newer_packet_can_supersede_missing_history_without_reopening(self):
        head = self.begin()
        old = self.case.bundle["packet"]
        partial = dict(deepcopy(old), sequence=2, revision="missing", row_count=3)
        partial["rows"].pop()
        held = channel.compare(self.db, ISSUE, head, partial, digest(partial))
        self.assertTrue(held["reading_held"])
        self.closed()
        repaired = dict(deepcopy(old), sequence=3, revision="restored")
        new = channel.compare(self.db, ISSUE, held["checkpoint"], repaired, digest(repaired))
        self.assertTrue(new["reading_held"])
        self.assertNotEqual(new["checkpoint"], held["checkpoint"])
        with self.assertRaises(ValueError):
            channel.compare(self.db, ISSUE, new["checkpoint"], partial, digest(partial))
        self.closed()

    def test_closed_html_has_no_old_copy_and_a_safe_exit(self):
        head = self.begin()
        self.case.issue("withdraw", [])
        self.advance(head)
        for url in catalog.PATHS.values():
            reply = channel.response(*self.args, url, shell={"unused": True})
            self.assertEqual((reply["status"], reply["mime"], reply["cache"]),
                             (410, "text/html", "no-store"))
            self.assertIn('href="/explore"', reply["body"])
            self.assertNotIn("A two-point decline.", reply["body"])
            self.assertNotIn(self.item["observation_id"], reply["body"])
            self.assertEqual(dict(reply, body=""), channel.response(*self.args, url, "HEAD",
                                                                     shell={"unused": True}))
