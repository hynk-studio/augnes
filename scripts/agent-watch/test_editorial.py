"""No live sources or identities. The case ledger stays in temporary memory."""
from copy import deepcopy
from pathlib import Path
import json
import tempfile
import unittest

from editorial import Desk, replay, rehearsal
import impact
import ledger
from model import digest
from test_contrast import basket


ROLES = {"editor": "writer", "reviewer": "reader", "publisher": "owner"}
Q = digest("count")
URL = "https://example.org/sheet"


def fixture():
    return dict(roles=ROLES, events=[])


def append(desk, journal, op, **args):
    event = dict(id="e" + str(len(journal["events"])), op=op, at="2025-01-02T00:00:00Z", args=args)
    result = desk.step(event)
    journal["events"].append(event)
    return result


def receipt(revision="r1", value=7):
    return dict(issue="note", url=URL, version=revision, checksum=digest(value),
                proofs={Q: digest(["count", value])}, complete=True, actor="writer")


def claim(revision="r1", statement="Seven <items> & one warning"):
    return dict(id="reading", statement=statement, revision=revision, depends=[Q],
                period="January", unit="reports", source="Fictional sample",
                limit="Local fixture", next="Check February")


def prepare(desk, journal):
    append(desk, journal, "receive", **receipt())
    append(desk, journal, "terms", issue="note", terms_id=digest("terms"), permitted=True, actor="owner")
    return append(desk, journal, "propose", actor="writer", issue="note", action="initial",
                  claims=[claim()], note="PRIVATE")


class TraceTests(unittest.TestCase):
    def test_direct_and_denominator_impact(self):
        packet, request = basket()
        q = dict(request["question"], months=["2023-01", "2023-02"])
        other = deepcopy(packet)
        other.update(sequence=2, revision="green")
        other["rows"][1]["value_bp"] += 1
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "trial.db"
            ledger.initialize(path)
            with ledger.connect(path, write=True) as db:
                for s in (packet, other):
                    ledger.ingest(db, s)
            before = ledger.file_hash(path)
            with ledger.connect(path) as db:
                v = impact.trace(db, dict(source="example", before="blue", after="green", question=q))
            self.assertEqual(before, ledger.file_hash(path))
        by_key = {(r["series"]["basis"], r["series"]["topic_id"]): r for r in v["results"]}
        touched = {k for k, r in by_key.items() if r["recalculated"]}
        self.assertEqual(touched, {("published", "a"), ("retained", "a"), ("retained", "b")})
        self.assertNotEqual(by_key["retained", "b"]["after"], by_key["retained", "b"]["before"])
        self.assertEqual(by_key["published", "b"]["before"], by_key["published", "b"]["after"])

    def test_hold_and_recovery_are_not_numerical_changes(self):
        old, req = basket()
        q = dict(req["question"], months=["2023-01", "2023-02"])
        for patch in (dict(coverage="partial"), *(dict(status=s, value_bp=None)
                      for s in ("missing", "withheld", "not_applicable"))):
            new = deepcopy(old)
            new.update(sequence=2, revision="red")
            new["rows"][1].update(patch)
            for a, b in ((old, new), (new, dict(old, sequence=3, revision="restored"))):
                rows = impact.compare(a, b, q)["results"]
                self.assertEqual(sum(x["status_changed"] for x in rows), 3)
                self.assertFalse(any(x["direction_changed"] or x["displayed_value_changed"] for x in rows))

    def test_redefined_topic_propagates_to_shared_denominator(self):
        old, req = basket()
        q = dict(req["question"], months=["2023-01", "2023-02"])
        new = deepcopy(old)
        new.update(sequence=2, revision="red")
        for r in new["rows"][:2]:
            r["label"] = "other"
        new["rows"][1]["value_bp"] = 25
        rows = impact.compare(old, new, q)["results"]
        self.assertEqual(sum(x["basis_changed"] for x in rows), 3)
        self.assertFalse(any(x["direction_changed"] or x["displayed_value_changed"]
                             or x["status_changed"] for x in rows))

    def test_basis_hold_and_exact_reuse(self):
        old, req = basket()
        q = dict(req["question"], months=["2023-01", "2023-02"])
        self.assertFalse(any(r["recalculated"] for r in impact.compare(old, old, q)["results"]))
        new = deepcopy(old)
        new.update(sequence=2, revision="red")
        new["rows"][0]["method"] = "new"
        changed = [r for r in impact.compare(old, new, q)["results"] if r["recalculated"]]
        self.assertEqual(len(changed), 3)
        self.assertTrue(all("method" in v["after"]["reasons"] for v in changed))
        with self.assertRaises(ValueError):
            impact.compare(new, old, q)


class EditorialTests(unittest.TestCase):
    def setUp(self):
        self.desk, self.journal = Desk(ROLES), fixture()
        self.proposal = prepare(self.desk, self.journal)

    def event(self, op, **kw):
        return append(self.desk, self.journal, op, **kw)

    def review(self, p=None, verdict="accept"):
        return self.event("review", proposal=p or self.proposal, actor="reader",
                          verdict=verdict, reason="PRIVATE REVIEW")

    def approve(self, decision, p=None):
        return self.event("approve", proposal=p or self.proposal, decision=decision, actor="owner")

    def propose(self, action, rows):
        return self.event("propose", issue="note", action=action, claims=rows, note="PRIVATE", actor="writer")

    def test_projections_and_replay(self):
        self.assertEqual(self.desk.read("/index.json")["status"], 404)
        vote = self.review()
        self.assertEqual(self.desk.read("/note/1.json")["status"], 404)
        sha = self.approve(vote)
        restored = replay(self.journal, digest(self.journal))
        page = restored.read("/note/1.html")
        self.assertIn("&lt;items&gt; &amp;", page["body"])
        packet = restored.read("/note/1.json")
        self.assertEqual(packet["cache"], "no-store")
        self.assertEqual(sha, digest(json.loads(packet["body"])))
        self.assertEqual(restored.read("/note/1.json", "HEAD")["body"], "")
        self.assertEqual(restored.read("/note/1.json", "POST")["status"], 405)
        for word in ("PRIVATE", "depends", "writer", "reader", "owner", URL, self.proposal):
            self.assertNotIn(word, page["body"] + packet["body"] + restored.read("/index.json")["body"])
        self.assertFalse(rehearsal(self.journal, digest(self.journal))["publication"])
        self.assertEqual(restored.step(self.journal["events"][-1]), sha)
        self.assertEqual(len(restored.history["note"]), 1)
        with self.assertRaises(ValueError):
            replay(self.journal, digest("old"))
        with self.assertRaises(ValueError):
            restored.step(dict(self.journal["events"][-1], op="cancel"))

    def test_separate_roles_and_stale_votes(self):
        with self.assertRaises(ValueError):
            Desk(dict(ROLES, publisher="writer"))
        with self.assertRaises(ValueError):
            self.event("review", actor="writer", proposal=self.proposal, verdict="accept", reason="self")
        with self.assertRaises(ValueError):
            self.approve("absent")
        vote = self.review()
        with self.assertRaises(ValueError):
            self.event("approve", actor="reader", proposal=self.proposal, decision=vote)
        p = self.propose("initial", [claim(statement="Replacement")])
        with self.assertRaises(ValueError):
            self.approve(vote)
        with self.assertRaises(ValueError):
            self.approve(vote, p)
        rejected = self.review(p, "reject")
        with self.assertRaises(ValueError):
            self.approve(rejected, p)
        self.assertEqual(self.desk.decisions[p]["verdict"], "reject")
        self.assertEqual(self.desk.read("/note/1.json")["status"], 404)

    def test_unchanged_delay_and_stopped(self):
        self.approve(self.review())
        self.assertEqual(self.event("receive", **receipt("r2"))["status"], "unchanged")
        for condition in ("complete", "unchanged", "delayed", "stopped"):
            self.event("check_source", url=URL, condition=condition,
                       observed_through="2025-01-01T00:00:00Z" if condition == "complete" else None,
                       missing=["next"] if condition in ("delayed", "stopped") else [])
        health = self.desk.coverage[URL]
        self.assertLess(health["observed_through"], health["checked_at"])
        self.assertIsNone(health["trend"])
        self.assertEqual(health["missing"], ["next"])
        with self.assertRaises(ValueError):
            self.propose("correct", [claim()])
        self.assertEqual(self.desk.status("note"), "available")
        self.assertEqual(len(self.desk.history["note"]), 1)

    def test_prior_citation_and_withdrawal(self):
        self.approve(self.review())
        old = self.desk.read("/note/1.json")
        seen = self.event("receive", **receipt("r2", 8))
        self.assertEqual(seen["revisit"], {"note": ["reading"]})
        self.assertEqual(self.desk.read("/note/1.json")["status"], 410)
        with self.assertRaises(ValueError):
            self.propose("correct", [claim()])
        p = self.propose("correct", [claim("r2", "Eight")])
        self.approve(self.review(p), p)
        self.assertEqual(self.desk.read("/note/1.json"), old)
        self.assertIn("Eight", self.desk.read("/note/2.json")["body"])
        p = self.propose("withdraw", [])
        decision = self.review(p)
        self.approve(decision, p)
        for i in (1, 2, 3):
            for fmt in ("json", "html"):
                answer = self.desk.read(f"/note/{i}.{fmt}")
                self.assertEqual(answer["status"], 410)
                self.assertEqual(answer["cache"], "no-store")
                self.assertNotIn("Eight", answer["body"])
        self.assertEqual(self.desk.index()["issues"][0]["revisions"], [])
        self.assertIn("withdrawn", self.desk.read("/index.json")["body"])
        with self.assertRaises(ValueError):
            self.propose("correct", [claim()])
        with self.assertRaises(ValueError):
            self.event("cancel", proposal=p, decision=decision, actor="reader")

    def test_cancelled_or_revoked(self):
        vote = self.review()
        self.event("cancel", proposal=self.proposal, decision=vote, actor="reader")
        with self.assertRaises(ValueError):
            self.approve(vote)
        p = self.propose("initial", [claim()])
        vote = self.review(p)
        self.approve(vote, p)
        self.event("cancel", proposal=p, decision=vote, actor="reader")
        self.assertEqual(self.desk.status("note"), "hold")
        self.assertNotIn("Seven", self.desk.read("/note/1.json")["body"])

    def test_rights_and_evidence_revert_require_review(self):
        vote = self.review()
        for terms in ("revised", "terms"):
            self.event("terms", issue="note", terms_id=digest(terms), permitted=True, actor="owner")
        with self.assertRaises(ValueError):
            self.approve(vote)
        self.proposal = self.propose("initial", [claim()])
        vote = self.review()
        for rev, n in (("r2", 8), ("r3", 7)):
            self.event("receive", **receipt(rev, n))
        with self.assertRaises(ValueError):
            self.approve(vote)

    def test_shared_receipt_and_conflict(self):
        event = self.journal["events"][0]
        ticket = self.desk.step(event)["receipt"]
        doc = dict(url=URL, version="r1", id="d:1", versionKnown=True,
                   published="2025-01-01", fact="excerpt", locator="p1")
        doc["revision"] = "sha256:" + digest([URL, "r1", "2025-01-01", "p1", "excerpt"])
        def link(ticket):
            return self.event("match", issue="note", document=doc, receipt=ticket)
        self.assertEqual(link(None), "unconfirmed")
        self.assertEqual(link(doc["revision"]), "unconfirmed")
        self.assertEqual(link(ticket), "shared_receipt")
        self.assertEqual(link(ticket), "duplicate")
        self.assertEqual(len(self.desk.cases), 1)
        self.assertEqual(self.event("receive", **dict(receipt("r2"), complete=False))["status"], "incomplete")
        with self.assertRaises(ValueError):
            self.review()
        self.event("receive", **receipt("r2"))
        vote = self.review()
        self.assertEqual(self.event("receive", **receipt("r2", 99))["status"], "conflict")
        with self.assertRaises(ValueError):
            self.approve(vote)
        self.assertEqual(link(ticket), "unconfirmed")
        doc["fact"] = "different"
        with self.assertRaises(ValueError):
            link(ticket)

    def test_changed_and_stable_inputs_share_correction(self):
        sibling = digest("sibling")
        bundle = {Q: digest("a"), sibling: digest("b")}
        self.event("receive", **dict(receipt("r2"), proofs=bundle))
        p = self.propose("initial", [dict(claim("r2"), depends=[Q, sibling])])
        self.approve(self.review(p), p)
        prior = self.desk.read("/note/1.json")
        self.event("receive", **dict(receipt("r3"), proofs={Q: digest("c"), sibling: digest("b")}))
        self.assertEqual(self.desk.status("note"), "hold")
        with self.assertRaises(ValueError):
            self.propose("correct", [dict(claim("r2"), depends=[Q, sibling])])
        p = self.propose("correct", [dict(claim("r3", "Corrected"), depends=[Q, sibling])])
        self.approve(self.review(p), p)
        self.assertEqual(prior, self.desk.read("/note/1.json"))
        self.event("receive", **dict(receipt("r4"), proofs={Q: digest("c"), sibling: digest("b")}))
        with self.assertRaises(ValueError):
            self.propose("correct", [dict(claim("r4", "Corrected"), depends=[Q, sibling])])

    def test_omitted_proof_cannot_be_reassigned(self):
        self.event("receive", **dict(receipt("r2"), proofs={digest("other"): digest("only")}))
        with self.assertRaises(ValueError):
            self.event("receive", **dict(receipt(), issue="another", url=URL + "/other"))
        self.event("receive", **receipt("r3"))
        self.assertTrue(self.propose("initial", [claim("r3")]))

    def test_failed_completion_does_not_unlock_pending_review(self):
        other = {digest("other"): digest("second")}
        self.event("receive", **dict(receipt(), issue="another", url=URL + "/b", proofs=other))
        vote = self.review()
        self.event("receive", **dict(receipt("r2"), complete=False, proofs={}))
        with self.assertRaises(ValueError):
            self.event("receive", **dict(receipt("r2"), proofs=other))
        with self.assertRaises(ValueError):
            self.approve(vote)
        self.event("receive", **receipt("r2"))
        self.assertTrue(self.approve(vote))

    def test_dependent_rights_and_unrelated_claims(self):
        other_key = digest("other")
        dep = dict(receipt(), issue="another", url=URL + "/b", proofs={other_key: digest("value")})
        self.event("receive", **dep)
        self.event("terms", issue="another", terms_id=digest("rules"), permitted=True, actor="owner")
        p = self.propose("initial", [claim(), dict(claim(), id="second", depends=[other_key])])
        self.approve(self.review(p), p)
        self.event("terms", issue="another", terms_id=digest("revoke"), permitted=False, actor="owner")
        self.assertEqual(self.desk.status("note"), "hold")
        self.assertEqual(self.desk.read("/note/1.html")["status"], 410)
        self.assertEqual(self.desk.index()["issues"][0]["revisions"], [])
