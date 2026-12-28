"""The public feed and editorial roles below are local fixtures."""
from copy import deepcopy
import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import bulletin
import ledger
from model import digest
from sources import SourceDesk, registry, witness
from test_ledger import QUESTION, monthly


class BulletinTest(unittest.TestCase):
    def setUp(self):
        box = TemporaryDirectory()
        self.addCleanup(box.cleanup)
        self.csv = Path(box.name) / "part.csv"
        self.csv.write_bytes(b"example")
        self.sha = hashlib.sha256(self.csv.read_bytes()).hexdigest()
        self.path = Path(box.name) / "data"
        ledger.initialize(self.path)
        self.db = self.enterContext(ledger.connect(self.path, write=True))
        self.q = deepcopy(QUESTION)
        self.packet = dict(monthly(), artifacts={"part.csv": self.sha})
        self.spec = dict(source="example", issue="story", checksum=self.sha,
                         artifact="part.csv", published="2023-03-01", question=self.q,
                         url="https://example.org/blue", publication_evidence=digest("notice"),
                         method=digest("reviewed calculation"))

    def build(self):
        self.spec["release_id"] = ledger.ingest(self.db, self.packet)["id"]
        return bulletin.prepare(self.db, self.spec, digest(self.spec), self.csv)

    def desk(self, data):
        self.d = SourceDesk(dict(editor="e", reviewer="r", publisher="p"), data["sources"])
        self.d.now = "2023-03-05T00:00:00.000000Z"
        self.d.terms("story", digest("terms"), True, "p")

    def join(self, doc, ident="event:1"):
        ref = "sha256:" + digest([doc[k] for k in ("url", "version", "published", "locator", "fact")])
        item = dict(doc, id=ident, revision=ref, versionKnown=True, seen=self.d.now, status="baseline")
        file = self.csv if doc["version"] == "blue" else self.updated
        sha = self.sha if doc["version"] == "blue" else self.spec["checksum"]
        return self.d.match("story", item, witness("example", item, file, sha))

    def propose(self, data, sentence="Draft"):
        a = data["arrival"]
        row = dict(id="repairs", statement=sentence, unit="tickets", period="two months",
                   limit="sample only", next="more data", source=a["url"], revision=a["version"],
                   depends=list(a["proofs"]))
        return self.d.propose("story", "initial", [row], "private", "e")

    def test_projection_repeats_without_clock_or_prose(self):
        b = self.build()
        self.packet.update(verified_at="2023-03-06T00:00:00Z")
        self.assertEqual(self.build(), b)
        self.assertEqual(b["intent_ids"]["hold"], "hold-" + b["observation_id"])
        self.assertNotEqual(b["intent_ids"]["screen"], b["intent_ids"]["hold"])
        self.assertIn("2023-01 0.00%, 2023-02 0.03%", b["document"]["fact"])
        reviewed = digest(self.spec)
        for key in ("url", "published", "method", "publication_evidence", "release_id", "question"):
            with self.assertRaisesRegex(ValueError, "profile"):
                bulletin.prepare(self.db, dict(self.spec, **{key: "different"}), reviewed, self.csv)
        self.csv.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "pin"):
            self.build()

    def test_wrong_file_or_day(self):
        for field, value in (("checksum", digest("other")), ("published", "2023-02-28"),
                             ("published", "2023-03-07"), ("published", None),
                             ("artifact", "other"), ("publication_evidence", "")):
            with self.subTest(field=field, value=value):
                original = self.spec[field]
                self.spec[field] = value
                with self.assertRaises(ValueError):
                    self.build()
                self.spec[field] = original

    def test_old_profile_and_held_input(self):
        self.build()
        self.packet.update(sequence=2, revision="next")
        self.packet["rows"][1]["method"] = "new rules"
        ledger.ingest(self.db, self.packet)
        with self.assertRaisesRegex(ValueError, "latest"):
            bulletin.prepare(self.db, self.spec, digest(self.spec), self.csv)
        with self.assertRaisesRegex(ValueError, "incomparable"):
            self.build()

    def test_new_extract_cannot_vouch_for_itself(self):
        b = self.build()
        self.desk(b)
        with self.assertRaisesRegex(ValueError, "analysis"):
            self.d.receive(**dict(b["arrival"], formula=digest("substitution")), previous=None, actor="e")
        self.d.receive(**b["arrival"], previous=None, actor="e")
        doc = b["document"]
        for field, value in (("fact", "false 97%"), ("published", "2023-03-02"),
                             ("locator", "different group"), ("url", "https://example.org/alias")):
            self.assertEqual(self.join(dict(doc, **{field: value})), "unconfirmed")
        with self.assertRaisesRegex(ValueError, "unmatched"):
            self.propose(b)
        self.assertEqual(self.join(doc), "shared_receipt")
        self.assertEqual(self.join(doc, "repeat:1"), "duplicate")
        self.assertEqual(len(self.d.cases["story"]["matches"]), 1)

    def test_single_pending_draft_until_review(self):
        b = self.build()
        self.desk(b)
        self.d.receive(**b["arrival"], previous=None, actor="e")
        self.join(b["document"])
        proposal = self.propose(b)
        self.d.now = "2023-03-05T00:00:01.000000Z"
        self.assertEqual(self.propose(b), proposal)
        with self.assertRaisesRegex(ValueError, "pending"):
            self.propose(b, "Restatement")
        self.assertEqual(len(self.d.proposals), 1)
        self.d.review(proposal, "r", "revise", "add limit")
        revised = self.propose(b, "Revised")
        decision = self.d.review(revised, "r", "accept", "ok")
        self.assertEqual(self.propose(b, "Revised"), revised)
        self.d.approve(revised, decision, "p")
        with self.assertRaisesRegex(ValueError, "action"):
            self.propose(b)

    def test_corrected_source_supersedes_unapproved_draft(self):
        b = self.build()
        self.packet.update(sequence=2, revision="red")
        self.spec["url"] = "https://example.org/red"
        self.packet["rows"][1]["value_bp"] += 1
        self.updated = self.csv.with_name("red.csv")
        self.updated.write_bytes(b"edited")
        self.spec["checksum"] = self.packet["artifacts"]["part.csv"] = hashlib.sha256(b"edited").hexdigest()
        self.spec["release_id"] = ledger.ingest(self.db, self.packet)["id"]
        newer = bulletin.prepare(self.db, self.spec, digest(self.spec), self.updated)
        releases = b["sources"]["example"]["releases"]
        releases.extend(newer["sources"]["example"]["releases"])
        self.desk(b)
        first = self.d.receive(**b["arrival"], previous=None, actor="e")
        self.join(b["document"])
        old = self.propose(b)
        self.d.receive(**newer["arrival"], previous=first["receipt"], actor="e")
        self.assertEqual(self.join(b["document"]), "unconfirmed")
        self.assertEqual(self.join(newer["document"], "update:1"), "shared_receipt")
        self.assertNotEqual(self.propose(newer), old)
        with self.assertRaisesRegex(ValueError, "stale"):
            self.d.review(old, "r", "accept", "ok")
        del releases[1]["bulletin"]
        with self.assertRaisesRegex(ValueError, "mixed"):
            registry(b["sources"])

    def test_pending_withdrawal_survives_retries_and_new_copy(self):
        b = self.build()
        self.desk(b)
        self.d.receive(**b["arrival"], previous=None, actor="e")
        self.join(b["document"])
        first = self.propose(b)
        self.d.approve(first, self.d.review(first, "r", "accept", "ok"), "p")
        rows = deepcopy(self.d.proposals[first]["claims"])
        rows[0]["statement"] = "Edited"
        self.d.propose("story", "correct", rows, "new", "e")
        stop = self.d.propose("story", "withdraw", [], "hold", "e")
        ok = self.d.review(stop, "r", "accept", "ok")
        self.assertEqual(self.d.propose("story", "withdraw", [], "hold", "e"), stop)
        with self.assertRaisesRegex(ValueError, "pending"):
            self.d.propose("story", "correct", rows, "new", "e")
        self.d.terms("story", digest("lapsed"), False, "p")
        self.d.approve(stop, ok, "p")
        self.assertEqual(self.d.status("story"), "withdrawn")
