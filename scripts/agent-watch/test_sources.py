"""Regression cases for registered, private rehearsals. All receipts use synthetic files."""
from copy import deepcopy
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from editorial import rehearsal, replay
from model import digest
from sources import SourceDesk, witness
from test_editorial import Q, ROLES, URL, append, claim, fixture

S = digest("sibling")
PROOFS = {Q: digest("one"), S: digest("two")}
RAW = b"fixture rows\n"
SHA = hashlib.sha256(RAW).hexdigest()


def source(issue="note", kind="original", base=URL):
    return dict(issue=issue, kind=kind, releases=[
        dict(version=v, url=base + "/" + v) for v in ("r1", "r2", "r3")])


def example():
    return dict(fixture(), sources={"survey": source(), "second": source("other", base=URL + "/other")})


def delivery(version="r1", previous=None, **changes):
    args = dict(issue="note", source_id="survey", version=version, url=URL + "/" + version,
                complete=True, checksum=SHA, size=len(RAW), formula=digest("formula"), proofs=PROOFS,
                previous=previous, actor="writer")
    return {**args, **changes}


def row(v="r1", **changes):
    return {**claim(v), "source": URL + "/" + v, **changes}


def document():
    data = [URL + "/r1", "r1", "2025-01-01", "Table 3", "Seven items"]
    return dict(zip(("url", "version", "published", "locator", "fact"), data),
                id="demo:1", revision="sha256:" + digest(data), versionKnown=True,
                seen="2025-01-01T00:00:00.000Z", status="baseline")


class SourceTests(unittest.TestCase):
    def setUp(self):
        self.j = example()
        self.d = SourceDesk(ROLES, self.j["sources"])
        self.first = self.event("receive", **delivery())
        self.prior = self.first["receipt"]
        self.event("terms", issue="note", terms_id=digest("rights"), permitted=True, actor="owner")

    def event(self, op, **args):
        return append(self.d, self.j, op, **args)

    def proposal(self, rows, action="initial", issue="note"):
        return self.event("propose", actor="writer", issue=issue, action=action, claims=rows, note="PRIVATE")

    def approve(self, p):
        vote = self.event("review", proposal=p, actor="reader", verdict="accept", reason="checked")
        self.event("approve", proposal=p, actor="owner", decision=vote)

    def test_locator_moves_same_file_no_spurious_correction(self):
        self.approve(self.proposal([row(depends=[Q, S])]))
        result = self.event("receive", **delivery("r2", self.prior))
        self.assertEqual(result["status"], "unchanged")
        self.assertNotEqual(self.first["file_id"], result["file_id"])
        self.assertEqual(self.d.status("note"), "available")
        for v in ("r1", "r2"):
            with self.assertRaisesRegex(ValueError, "no editorial change"):
                self.proposal([row(v, depends=[S, Q])], "correct")
        for bad in (dict(issue="other"), dict(url=URL + "/foreign"), dict(source_id="unknown"),
                    dict(source_id="second", issue="other", url=URL + "/other/r1")):
            with self.assertRaises(ValueError):
                self.event("receive", **delivery(**bad))
        self.assertEqual(len(self.d.history["note"]), 1)

    def test_pending_then_correction_and_historical_citation(self):
        self.approve(self.proposal([row()]))
        old = self.d.read("/note/1.json")
        self.event("receive", **delivery("r2", self.prior, complete=False, checksum=None,
                                         size=None, proofs={}, formula=None))
        self.assertEqual(self.d.read("/note/1.json")["status"], 410)
        self.assertEqual(self.d.index()["issues"][0]["revisions"], [])
        self.event("receive", **delivery())
        self.assertEqual(self.d.status("note"), "hold")
        changed = delivery("r2", self.prior, proofs={Q: digest(8), S: PROOFS[S]}, checksum=digest(8))
        seen = self.event("receive", **changed)
        self.assertEqual(seen["revisit"], {"note": ["reading"]})
        for bad in (row(), row("r2", source=URL + "/r1")):
            with self.assertRaises(ValueError):
                self.proposal([bad], "correct")
        p = self.proposal([row("r2", statement="Eight")], "correct")
        self.assertEqual(self.d.status("note"), "hold")
        self.approve(p)
        self.assertEqual(self.d.read("/note/1.json"), old)
        self.assertIn("Eight", self.d.read("/note/2.json")["body"])
        self.assertEqual(replay(self.j, digest(self.j)).index(), self.d.index())
        self.assertFalse(rehearsal(self.j, digest(self.j))["publication"])
        with self.assertRaisesRegex(ValueError, "stale source revision"):
            self.event("receive", **delivery(previous=seen["receipt"]))
        self.approve(self.proposal([], "withdraw"))
        self.assertTrue(all(self.d.read(f"/note/{i}.html")["status"] == 410 for i in (1, 2, 3)))

    def test_same_byte_recalculation_and_reversion_do_not_restore_approval(self):
        p = self.proposal([row()])
        vote = self.event("review", proposal=p, actor="reader", verdict="accept", reason="ok")
        change = delivery(previous=self.prior, formula=digest("updated"))
        update = self.event("receive", **change)
        self.assertEqual(update["status"], "analysis_update")
        self.assertEqual(update["file_id"], self.first["file_id"])
        self.assertEqual(self.event("receive", **change)["status"], "duplicate")
        with self.assertRaisesRegex(ValueError, "predecessor"):
            self.event("receive", **delivery())
        restored = self.event("receive", **delivery(previous=update["receipt"]))
        self.assertNotEqual(restored["receipt"], self.prior)
        with self.assertRaises(ValueError):
            self.event("approve", proposal=p, actor="owner", decision=vote)
        self.assertFalse(self.d.blocked)

    def test_only_changed_dependencies_hold_and_raw_conflict_blocks(self):
        self.approve(self.proposal([row()]))
        other = digest("other")
        self.event("receive", **delivery(source_id="second", issue="other", url=URL + "/other/r1",
                                         proofs={other: digest(13)}))
        self.event("terms", issue="other", terms_id=digest("terms"), permitted=True, actor="owner")
        self.approve(self.proposal([row(source=URL + "/other/r1", depends=[other]),
                                    row(id="stable", depends=[S])], issue="other"))
        updated = self.event("receive", **delivery(previous=self.prior,
                                                   proofs={S: PROOFS[S], Q: digest(8)}))
        self.assertEqual(updated["status"], "analysis_update")
        self.assertEqual(updated["revisit"], {"note": ["reading"]})
        self.assertEqual(self.d.status("note"), "hold")
        self.assertEqual(self.d.status("other"), "available")
        self.assertEqual(self.event("receive", **delivery(checksum=digest(90)))["status"], "conflict")
        self.assertEqual(self.d.status("other"), "hold")

    def test_pending_text_change_remains_hidden_until_approval(self):
        self.approve(self.proposal([row()]))
        p = self.proposal([row(statement="Check the sample")], "correct")
        self.event("review", proposal=p, actor="reader", verdict="revise", reason="unclear")
        self.assertEqual(self.d.read("/note/1.json")["status"], 410)
        p = self.proposal([row(statement="Revised sample")], "correct")
        vote = self.event("review", proposal=p, actor="reader", verdict="accept", reason="ok")
        self.assertEqual(self.d.read("/note/1.html")["status"], 410)
        self.event("approve", proposal=p, actor="owner", decision=vote)
        self.assertEqual(self.d.status("note"), "available")
        self.proposal([], "withdraw")
        self.assertEqual(self.d.status("note"), "hold")

    def test_rejected_correction_needs_explicit_fresh_reaffirmation(self):
        self.approve(self.proposal([row()]))
        with self.assertRaises(ValueError):
            self.proposal([row()], "reaffirm")
        p = self.proposal([row(statement="Wrong")], "correct")
        self.event("review", proposal=p, actor="reader", verdict="reject", reason="incorrect")
        with self.assertRaisesRegex(ValueError, "changed reaffirmation"):
            self.proposal([row(statement="Changed")], "reaffirm")
        p = self.proposal([row()], "reaffirm")
        self.assertEqual(self.d.status("note"), "hold")
        self.approve(p)
        self.assertEqual(self.d.status("note"), "available")
        self.assertEqual(self.d.history["note"][-1]["edition"]["action"], "reaffirm")

    def test_quarantine_is_scoped_to_the_file_source(self):
        self.j = example()
        self.j["sources"]["third"] = source(base=URL + "/third")
        self.d = SourceDesk(ROLES, self.j["sources"])
        self.event("receive", **delivery())
        self.event("terms", issue="note", terms_id=digest("rights"), permitted=True, actor="owner")
        self.approve(self.proposal([row()]))
        t = digest("third")
        other = delivery(source_id="third", url=URL + "/third/r1", proofs={t: digest(3)})
        self.event("receive", **other)
        self.assertEqual(self.event("receive", **dict(other, checksum=digest(4)))["status"], "conflict")
        self.assertEqual(self.d.status("note"), "available")
        self.assertEqual(self.event("receive", **other)["status"], "hold")
        with self.assertRaisesRegex(ValueError, "quarantined"):
            self.proposal([row(source=other["url"], depends=[t])], "correct")
        self.assertEqual(rehearsal(self.j, digest(self.j))["quarantined_sources"], ["third"])

    def test_incomplete_registry_does_not_fall_back(self):
        for specs in ({}, None, {"a": source(), "b": source("other")}):
            bad = dict(self.j, sources=specs)
            with self.assertRaises(ValueError):
                replay(bad, digest(bad))
        for base in ("http://example.org", "https://user@example.org", URL + "?key=secret"):
            with self.assertRaises(ValueError):
                SourceDesk(ROLES, {"a": source(base=base)})

    def test_witness_is_for_one_extract_and_one_full_file(self):
        doc = document()
        with TemporaryDirectory() as root:
            path = Path(root) / "original"
            path.write_bytes(RAW)
            w = witness("survey", doc, path, SHA)
            with self.assertRaises(ValueError):
                witness("survey", doc, path, digest("wrong"))
        for bad in (self.prior, self.first["file_id"], None, dict(w, extract=SHA),
                    dict(w, file_id=digest("wrong")), dict(w, observation="other")):
            self.assertEqual(self.event("match", issue="note", document=doc, receipt=bad), "unconfirmed")
        for bad in (dict(doc, versionKnown=False), dict(doc, status="uncertain"),
                    dict(doc, seen="2025-01-03T00:00:00Z")):
            self.assertEqual(self.event("match", issue="note", document=bad, receipt=w), "unconfirmed")
        with self.assertRaises(ValueError):
            self.event("match", issue="note", document=dict(doc, fact="eight"), receipt=w)
        self.assertEqual(self.event("match", issue="note", document=doc, receipt=w), "shared_receipt")
        for ident in (doc["id"], "other:1"):
            self.assertEqual(self.event("match", issue="note", document=dict(doc, id=ident),
                                        receipt=dict(w, observation=ident)), "duplicate")
        self.assertEqual(len(self.d.cases["note"]["matches"]), 1)
        self.assertFalse(self.d.proposals)
        self.event("receive", **delivery("r2", self.prior))
        self.assertEqual(self.event("match", issue="note", document=doc, receipt=w), "unconfirmed")
        for kind in ("normalized", "listing", "analysis"):
            register = {"survey": source(kind=kind)}
            desk, j = SourceDesk(ROLES, register), dict(fixture(), sources=register)
            file = append(desk, j, "receive", **delivery())["file_id"]
            self.assertEqual(append(desk, j, "match", issue="note", document=doc,
                                    receipt=dict(w, file_id=file)), "unconfirmed")

    def test_projection_and_journal_integrity(self):
        self.approve(self.proposal([row(title="<One & two> " + "a" * 160)]))
        html = self.d.read("/note/1.html")["body"]
        self.assertIn("&lt;One &amp; two&gt;", html)
        self.assertIn("<wbr>", html)
        for hidden in ("PRIVATE", self.prior, SHA, "formula", "source_id", "file_id"):
            self.assertNotIn(hidden, html + self.d.read("/note/1.json")["body"])
        altered = deepcopy(self.j)
        altered["sources"]["survey"]["kind"] = "analysis"
        with self.assertRaises(ValueError):
            replay(altered, digest(self.j))
        self.assertEqual(json.loads(self.d.read("/note/1.json")["body"])["revision"], 1)
