"""Local host, intake and editorial state, including transitions during discovery."""
from copy import deepcopy
import json
import unittest

import channel
import coordinator
import discover
import intake
from model import digest, encode
import observation
import reading_index as index
import test_channel
import test_observation
import test_relations
import relations


class IndexTest(unittest.TestCase):
    def setUp(self):
        self.t = test_observation.ObservationTest()
        self.addCleanup(self.t.doCleanups)
        self.t.setUp()
        self.host = self.t.host
        self.case = self.t.case
        self.get = self.t.get

    def compare(self, checkpoint, packet, month=None):
        return channel.compare(self.host.db, test_channel.ISSUE, checkpoint, packet, digest(packet), month)

    def packet(self, next_month=False):
        new = dict(deepcopy(self.case.bundle["packet"]), sequence=2, revision="PRIVATE-version",
                   verified_at="2023-04-05T00:00:00Z", available_at=None, received_at=None)
        if next_month:
            new["rows"] += [dict(r, month="2023-03") for r in new["rows"] if r["month"] == "2023-02"]
            new["row_count"] = len(new["rows"])
        return new

    def cite(self):
        return discover.find(self.get, index.ENTRY, "Repairs")

    def test_directory_and_equivalent_pins(self):
        self.host.begin()
        record = self.t.record()
        cite = self.cite()
        self.assertEqual(discover.find(self.get, "/agent-watch", "r1"), cite)
        self.assertEqual(discover.verify(self.get, cite), record)
        self.assertEqual(self.get(observation.path(record) + ".json"), self.get(cite["href"]))
        self.assertEqual(discover.poll(self.get, cite)["events"], [])
        locator = json.loads(self.get(index.INDEX)["body"])["discovery"]["observations"][0]["href"]
        for path in (index.ENTRY, locator, cite["href"], cite["changes"], cite["relations"]):
            response = self.get(path)
            self.assertEqual((response["status"], response["cache"], response["mime"]),
                             (200, "no-store", "application/json"))
            self.assertEqual(self.get(path, "HEAD"), dict(response, body=""))
            self.assertEqual(self.get(path, "POST")["status"], 405)
            for secret in ("SECRET", "PRIVATE", "alice", "proposal", "intent_ids", "Orders"):
                self.assertNotIn(secret, response["body"])
            for suffix in ("?latest", "/", ".json"):
                self.assertEqual(self.get(path + suffix)["status"], 404)
        for path in (locator.replace(record["id"], "aw-" + "a"*64),
                     cite["href"].replace(record["record_sha256"], "b"*64)):
            self.assertEqual(self.get(path)["status"], 404)

    def test_same_reading_distinguishes_snapshot_from_desk_without_an_outlook(self):
        self.host.begin()
        record = self.t.record()
        cite = self.cite()
        docs = index.frozen(record, record["record_sha256"], {})
        get = lambda path: dict(status=200, body=encode(docs[path]))
        self.assertEqual(discover.verify(get, cite), record)
        desk = discover.poll(self.get, cite)
        copy = discover.poll(get, cite)
        self.assertEqual(copy["events"], [])
        self.assertEqual(desk["events"], [])
        self.assertNotIn("coverage", desk)
        self.assertEqual(copy["coverage"]["origin"], "Augnes")
        self.assertEqual(copy["coverage"]["scope"], "frozen_snapshot")
        self.assertEqual(copy["coverage"]["provider_history"], "unknown")
        self.assertNotEqual(copy["change_id"], desk["change_id"])
        with self.assertRaisesRegex(ValueError, "desk comparison"):
            index.documents(record, {}, snapshot=True, outlook=self.packet())

    def test_unselected_issue_never_lists_an_observation(self):
        del self.case.bundle["context"]["observation"]
        self.host.begin()
        self.assertNotIn("discovery", json.loads(self.get(index.INDEX)["body"]))
        for path in (index.ENTRY, index.CHANGES, index.RELATIONS):
            self.assertEqual(self.get(path)["status"], 404)

    def test_following_month_is_separate_from_the_citation(self):
        head = self.host.begin()
        citation = self.cite()
        after = self.compare(head, self.packet(), "2023-03")
        gap = discover.poll(self.get, citation)
        self.assertEqual((gap["state"], gap["next"]), ("available", "hold"))
        self.assertEqual({e["kind"] for e in gap["events"]}, {"missing"})
        packet = dict(self.packet(True), sequence=3, revision="other")
        change = self.compare(after["checkpoint"], packet, "2023-03")
        self.assertEqual(self.compare(change["checkpoint"], packet, "2023-03"), change)
        notice = discover.poll(self.get, citation)
        self.assertEqual(notice["events"], [dict(kind="new_period", scope="primary", month="2023-03")])
        self.assertNotEqual(notice["change_id"], gap["change_id"])
        self.assertEqual(notice["next"], "ready")
        self.assertFalse(notice["replaced"])
        self.assertEqual(self.cite(), citation)

    def test_source_hold_and_authority_veto(self):
        head = self.host.begin()
        cite = self.cite()
        packet = self.packet()
        packet["rows"][-1]["value_bp"] += 1
        hold = self.compare(head, packet)
        notices = discover.poll(self.get, cite)
        self.assertEqual(notices["events"], [dict(kind="correction", month="2023-02", scope="denominator")])
        self.assertEqual(notices["state"], "hold")
        for secret in ("PRIVATE", "published_bp", "part.csv", "Orders", "record_sha256", "r2",
                       cite["reading"]["id"], cite["reading"]["record_sha256"]):
            self.assertNotIn(secret, encode(notices))
        for route in (index.ENTRY, index.INDEX, cite["href"], cite["relations"]):
            self.assertEqual(self.get(route)["status"], 503)
        with self.assertRaises(ValueError):
            discover.verify(self.get, cite)
        # The approved version still cannot reopen itself with a newer unchanged candidate.
        self.compare(hold["checkpoint"], dict(self.packet(), sequence=3, revision="repair"))
        self.assertEqual(discover.poll(self.get, cite)["state"], "hold")
        intake.withdraw(self.case.inbox, "sue", self.case.slot, self.case.pin)
        self.assertEqual(self.get(index.CHANGES)["status"], 503)

    def test_all_historical_data_absent_is_not_withdrawal(self):
        head = self.host.begin()
        cite = self.cite()
        packet = self.packet(True)
        packet["rows"] = [r for r in packet["rows"] if r["month"] == "2023-03"]
        packet["row_count"] = len(packet["rows"])
        self.compare(head, packet, "2023-03")
        notice = discover.poll(self.get, cite)
        history = [e for e in notice["events"] if e["month"] != "2023-03"]
        self.assertEqual({e["kind"] for e in history}, {"missing"})
        self.assertEqual(len(history), 4)
        self.assertEqual((notice["state"], notice["next"]), ("hold", "hold"))

    def test_pending_withdrawal_then_terminal_notice(self):
        head = self.host.begin()
        cite = self.cite()
        c = self.case
        proposal = c.step("propose", issue="repairs", actor="writer", claims=[], action="withdraw", note="PRIVATE")
        head = self.host.advance(head)
        self.assertEqual(self.get(index.CHANGES)["status"], 503)
        vote = c.step("review", proposal=proposal, actor="reader", verdict="accept", reason="PRIVATE")
        c.step("approve", actor="owner", proposal=proposal, decision=vote)
        self.host.advance(head)
        notice = discover.poll(self.get, cite)
        self.assertEqual(notice["state"], "withdrawn")
        self.assertEqual(notice["events"], [dict(kind="withdrawn", scope="reading", month=None)])
        self.assertNotIn("record_sha256", notice)
        for path in (index.INDEX, index.ENTRY, cite["relations"], cite["href"]):
            self.assertEqual(self.get(path)["status"], 410)

    def test_changed_method_then_replacement_during_discovery(self):
        head = self.host.begin()
        cite = self.cite()
        old_graph = self.case.graph.pop("nodes")
        self.assertEqual(discover.poll(self.get, cite)["events"][0]["kind"], "method_change")
        self.assertEqual(self.cite(), cite)
        self.assertEqual(json.loads(self.get(index.RELATIONS)["body"])["links"], [])
        self.case.graph["nodes"] = old_graph

        def race(url):
            if index.LOCATOR.fullmatch(url):
                self.case.issue("correct", [dict(self.case.claim, statement="Edited.")])
                self.case.bundle["edition_sha"] = self.case.seal
                self.host.advance(head)
            return self.get(url)

        with self.assertRaises(ValueError):
            discover.find(race, index.ENTRY, "Repairs")
        self.assertTrue(discover.poll(self.get, cite)["replaced"])
        self.assertEqual(self.get(cite["href"])["status"], 404)
        self.assertNotEqual(cite["href"], self.cite()["href"])

    def test_separately_reviewed_method_change_only_moves_the_notice(self):
        self.host.begin()
        record = self.t.record()
        fixture = test_relations.RelationTest()
        fixture.setUp()
        old = dict(fixture.review, reading=relations.reading_pin(record))
        new = dict(old, explanation=dict(old["explanation"], en="More context."))

        def project(review, pin):
            return index.frozen(record, record["record_sha256"], fixture.graph,
                                review=review, review_pin=pin)

        a, b, c = project(old, digest(old)), project(new, digest(old)), project(new, digest(new))
        self.assertEqual(b[index.CHANGES]["coverage"]["provider_history"], "unknown")
        self.assertEqual([e["kind"] for e in b[index.CHANGES]["events"]], ["method_change"])
        self.assertEqual(len({docs[index.CHANGES]["change_id"] for docs in (a, b, c)}), 3)
        self.assertEqual([len(docs[index.RELATIONS]["links"]) for docs in (a, b, c)], [1, 0, 1])
        for path in a.keys() - {index.CHANGES, index.RELATIONS}:
            self.assertEqual(a[path], b[path])
            self.assertEqual(a[path], c[path])
        with self.assertRaises(ValueError):
            index.frozen(record, digest("unapproved"), fixture.graph)

    def test_legacy_receipt_has_unknown_cause_until_rechecked(self):
        self.host.begin()
        packet = self.packet(True)
        legacy = dict(sequence=2, revision=packet["revision"], pin=digest(packet), month="2023-03",
                      status="ready")
        with coordinator._open(self.host.db, True) as db:
            spec = coordinator.reading_spec(channel._row(db, "repairs"))
            head = channel._store(db, spec, "available", outlook=encode(legacy))
        self.assertIn("unclassified", self.get(index.CHANGES)["body"])
        with self.assertRaises(ValueError):
            self.compare(head, dict(packet, revision="wrong"), "2023-03")
        self.compare(head, packet, "2023-03")
        self.assertIn("new_period", self.get(index.CHANGES)["body"])
