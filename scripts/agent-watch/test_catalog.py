"""Synthetic monthly ledger, source desk and independent intake roles."""
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import bulletin
import catalog
import intake
import ledger
from model import digest, encode
from sources import SourceDesk, witness
from test_editorial import ROLES, URL, append, claim, fixture
from test_ledger import QUESTION, monthly


class CatalogTest(unittest.TestCase):
    def setUp(self):
        box = self.enterContext(TemporaryDirectory())
        source, db, self.inbox = (Path(box) / name for name in ("part.csv", "db", "inbox"))
        source.write_bytes(b"synthetic table")
        checksum = sha256(source.read_bytes()).hexdigest()
        packet = dict(monthly(), artifacts={source.name: checksum}, row_count=4)
        a, b = packet["rows"]
        a["value_bp"], b["value_bp"] = 2000, 1800
        packet["rows"] += [dict(r, label="Orders", topic_id="r2", value_bp=n)
                           for r, n in ((a, 8000), (b, 4200))]
        ledger.initialize(db)
        with ledger.connect(db, write=True) as conn:
            profile = dict(source="example", issue="repairs", artifact=source.name,
                           url=URL, checksum=checksum, published="2023-03-01", question=QUESTION,
                           method=digest("test"), publication_evidence=digest("release note"),
                           release_id=ledger.ingest(conn, packet)["id"])
            item = bulletin.prepare(conn, profile, digest(profile), source)
        self.pin = digest(item)
        intake.initialize(self.inbox, dict(alice="collector", bob="reviewer", sue="publisher"),
                          [self.pin])
        self.slot = intake.submit(self.inbox, "alice", item)["slot"]
        self.journal = dict(fixture(), sources=item["sources"])
        self.desk = SourceDesk(ROLES, item["sources"])
        self.step("receive", **item["arrival"], previous=None, actor="writer")
        doc = dict(item["document"], id="delivery:1", status="baseline", seen=self.desk.now,
                   versionKnown=True, revision="sha256:" + item["observation_id"][3:])
        self.step("match", issue="repairs", document=doc,
                  receipt=witness("example", doc, source, checksum))
        self.step("terms", issue="repairs", terms_id=digest("license"), permitted=True, actor="owner")
        self.claim = dict(claim("blue", "A two-point decline."), title="Repair tickets",
                          depends=list(item["arrival"]["proofs"]), source=URL)
        self.issue("initial", [self.claim])
        node = dict(id="demo", title="Survey", url=URL + "/survey", summary="Methods",
                    source="Lab", date="2022-12-01", internal="PRIVATE")
        self.graph = dict(nodes=[node])
        meta = dict(record_id="demo", record_digest=digest(node), relation="Different method",
                    release_url=URL + "/release", definitions_url=URL + "/doc", topic_count=2,
                    series="Helpdesk", scope="World", attribution="Sample")
        self.bundle = dict(context=meta, packet=packet, bulletin=item, edition_sha=self.seal)

    def step(self, op, **args):
        return append(self.desk, self.journal, op, **args)

    def issue(self, action, rows):
        proposal = self.step("propose", issue="repairs", actor="writer", claims=rows,
                             action=action, note="PRIVATE")
        if action != "initial":
            self.closed()
        vote = self.step("review", proposal=proposal, actor="reader", verdict="accept", reason="PRIVATE")
        self.seal = self.step("approve", actor="owner", proposal=proposal, decision=vote)

    def args(self):
        return (self.inbox, self.bundle, digest(self.bundle),
                self.journal, digest(self.journal), self.graph)

    def accept(self):
        intake.review(self.inbox, "bob", self.slot, self.pin, "accept")

    def closed(self):
        for path in catalog.PATHS.values():
            for suffix in ("", ".json"):
                reply = catalog.response(path + suffix, "GET", *self.args())
                self.assertEqual((reply["status"], reply["cache"]), (410, "no-store"))
                self.assertNotIn("Repairs", reply["body"])
                self.assertNotIn("two-point", reply["body"])

    def test_separate_intake_gate_and_withdrawal(self):
        with self.assertRaises(ValueError):
            intake.review(self.inbox, "alice", self.slot, self.pin, "accept")
        self.closed()
        self.accept()
        self.assertIsNotNone(catalog.project(*self.args()))
        intake.withdraw(self.inbox, "sue", self.slot, self.pin)
        self.closed()

    def test_current_journal_required_before_and_after_approval(self):
        self.accept()
        approval = self.journal["events"].pop()
        self.closed()
        self.journal["events"].append(approval)
        old_pin = self.args()
        self.step("terms", issue="repairs", terms_id=digest("lapsed"), permitted=False, actor="owner")
        self.closed()
        with self.assertRaises(ValueError):
            catalog.project(*old_pin)

    def test_correction_replaces_edition_without_reopening_prior_bundle(self):
        self.accept()
        self.issue("correct", [dict(self.claim, statement="Clarification.")])
        self.closed()
        self.bundle["edition_sha"] = self.seal
        article = catalog.project(*self.args())["article"]
        self.assertEqual(article["data"]["claims"][0]["statement"], "Clarification.")
        self.issue("withdraw", [])
        self.closed()

    def test_projection_links_units_and_private_fields(self):
        self.accept()
        pages = catalog.project(*self.args())
        overview = pages["overview"]["data"]
        self.assertEqual(overview["displayed_total_bp"], [10000, 6000])
        focus, = [x for x in overview["topics"] if x["featured"]]
        self.assertEqual((focus["delta_bp"], focus["within_delta_pp"]), (-200, 10))
        self.assertTrue(focus["reverses"] and focus["survives_rounding"])
        self.assertEqual(pages["news"]["data"]["context"]["html"], "/news-watch/ai-history#demo")
        for private in ("PRIVATE", "alice", "bob", "intent_ids", "depends", "reviewer"):
            self.assertNotIn(private, encode(pages))
        for name, links in pages["overview"]["links"].items():
            path = links["json"]
            reply = catalog.response(path, "GET", *self.args())
            self.assertEqual((reply["status"], reply["cache"]), (200, "no-store"))
            self.assertEqual(json.loads(reply["body"]), pages[name])
            self.assertFalse(pages[name]["publication"])
            self.assertTrue(pages[name]["simulation"])
            self.assertEqual(pages[name]["citation"]["edition_sha256"], self.seal)
            self.assertEqual(catalog.response(path, "HEAD", *self.args())["body"], "")
            self.assertEqual(catalog.response(path, "POST", *self.args())["status"], 405)
        self.assertEqual(catalog.response("/unknown", "GET", *self.args())["status"], 404)

    def test_changed_pins_rejected(self):
        self.accept()
        original = self.args()
        self.bundle["packet"]["rows"][-1]["value_bp"] += 1
        for args in (original, self.args()):
            with self.assertRaises(ValueError):
                catalog.project(*args)
        self.bundle["packet"]["rows"][-1]["value_bp"] -= 1
        self.graph["nodes"][0]["title"] = "Replaced"
        with self.assertRaises(ValueError):
            catalog.project(*self.args())

    def test_invalid_citations_and_incomparable_pool(self):
        self.accept()
        for url in ("file:///notes", "https://person@example.org/a", "javascript:void(0)"):
            with self.assertRaises(ValueError):
                catalog.link(url)
        for change in (None, dict(method="other"), dict(status="withheld", value_bp=None),
                       dict(coverage="partial"), dict(label="New category")):
            packet = deepcopy(self.bundle["packet"])
            if change:
                packet["rows"][-1].update(change)
            else:
                packet["rows"].pop()
            with self.assertRaises(ValueError):
                catalog.measures(packet, QUESTION, 2)

    def test_html_views_and_snapshot(self):
        from reading_room import render
        self.accept()
        pages = catalog.project(*self.args())
        snapshot = render(pages)
        self.assertIn('data-mode="single"', snapshot)
        self.assertIn('percentage points.', snapshot)
        for key, path in catalog.PATHS.items():
            self.assertIn(f'href="#{key}"', snapshot)
            reply = catalog.response(path, "GET", *self.args())
            self.assertEqual((reply["status"], reply["mime"]), (200, "text/html"))
            self.assertIn(f'href="{path}.json"', reply["body"])
            self.assertEqual(dict(reply, body=""), catalog.response(path, "HEAD", *self.args()))
            for private in ("PRIVATE", "alice", "bob", "intent_ids", "depends"):
                self.assertNotIn(private, reply["body"])
                self.assertNotIn(private, snapshot)
