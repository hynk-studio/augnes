"""Synthetic, offline intake tests. Each worker opens its own SQLite connection."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Barrier
import unittest

import bulletin
import intake
import ledger
from model import digest
from test_ledger import monthly, QUESTION


ROLES = dict(a="collector", b="collector", r="reviewer", s="reviewer", owner="publisher")


def race(*jobs):
    start = Barrier(len(jobs), timeout=5)

    def run(job):
        start.wait()
        try:
            return job()
        except ValueError as error:
            return str(error)

    with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
        return list(pool.map(run, jobs))


class IntakeTest(unittest.TestCase):
    def setUp(self):
        box = TemporaryDirectory()
        self.addCleanup(box.cleanup)
        self.path = Path(box.name) / "inbox"
        self.ledger = self.path.with_name("ledger")
        data = self.path.with_name("example.csv")
        data.write_bytes(b"fixture")
        checksum = sha256(data.read_bytes()).hexdigest()
        ledger.initialize(self.ledger)
        with ledger.connect(self.ledger, write=True) as db:
            packet = dict(monthly(), artifacts={"example.csv": checksum})
            release = ledger.ingest(db, packet)["id"]
            profile = dict(source="example", issue="repairs", checksum=checksum,
                           artifact="example.csv", published="2023-03-01", question=QUESTION,
                           url="https://example.org/blue", publication_evidence=digest("notice"),
                           method=digest("procedure"), release_id=release)
            self.bundle = bulletin.prepare(db, profile, digest(profile), data)
            alias = dict(profile, url="https://example.org/mirror")
            self.alias = bulletin.prepare(db, alias, digest(alias), data)
        self.pin = digest(self.bundle)
        intake.initialize(self.path, ROLES, [self.pin, digest(self.alias)])

    def submit(self, actor="a"):
        return intake.submit(self.path, actor, self.bundle)

    def test_two_collectors_one_slot_and_one_pair_of_keys(self):
        first, second = race(lambda: self.submit("a"), lambda: self.submit("b"))
        self.assertCountEqual([first["status"], second["status"]], ["queued", "duplicate"])
        self.assertEqual(first["slot"], second["slot"])
        row, = intake.inspect(self.path)
        self.assertEqual(row["collector"], "a" if first["status"] == "queued" else "b")
        self.assertEqual((row["state"], row["intent_ids"]), ("pending", {}))
        review = (self.path, "r", row["slot"], self.pin, "accept")
        self.assertEqual(intake.review(*review), "accepted")
        self.assertEqual(intake.review(*review), "duplicate")
        self.assertEqual(self.submit("b")["status"], "duplicate")
        approved, = intake.inspect(self.path)
        self.assertEqual(approved["intent_ids"], self.bundle["intent_ids"])
        self.assertEqual(approved["collector"], row["collector"])
        with self.assertRaisesRegex(ValueError, "conflicting"):
            intake.submit(self.path, "b", self.alias)
        self.assertEqual(intake.inspect(self.path), [approved])

    def test_changed_inputs_or_keys_rejected_before_intake(self):
        for key, name, value in (("document", "published", "2023-03-02"),
                                 ("document", "fact", "Different number"),
                                 ("assessment", "answer", {"delta_bp": 700}),
                                 ("intent_ids", "hold", "new-key"),
                                 ("arrival", "actor", "owner")):
            changed = deepcopy(self.bundle)
            changed[key][name] = value
            with self.assertRaisesRegex(ValueError, "unreviewed"):
                intake.submit(self.path, "a", changed)
        self.assertEqual(intake.inspect(self.path), [])

    def test_roles_are_assigned_outside_the_delivery(self):
        slot = self.submit()["slot"]
        for actor in ("r", "owner", "unknown"):
            with self.assertRaisesRegex(ValueError, "role"):
                self.submit(actor)
        for actor in ("a", "b", "owner", "unknown"):
            with self.assertRaisesRegex(ValueError, "role"):
                intake.review(self.path, actor, slot, self.pin, "accept")
        with self.assertRaisesRegex(ValueError, "role"):
            intake.withdraw(self.path, "r", slot, self.pin)
        with self.assertRaisesRegex(ValueError, "stale"):
            intake.review(self.path, "r", slot, digest(self.alias), "accept")
        self.assertEqual(intake.inspect(self.path)[0]["state"], "pending")

    def test_independent_votes_cannot_overwrite_one_another(self):
        slot = self.submit()["slot"]
        a, b = race(lambda: intake.review(self.path, "r", slot, self.pin, "accept"),
                    lambda: intake.review(self.path, "s", slot, self.pin, "reject"))
        item, = intake.inspect(self.path)
        self.assertCountEqual([a, b], [item["state"], "already reviewed"])
        self.assertEqual(item["reviewer"], "r" if a == "accepted" else "s")

    def test_rejection_and_withdrawal_remain_closed(self):
        slot = self.submit()["slot"]
        alt = self.path.with_name("other")
        intake.initialize(alt, ROLES, [self.pin])
        self.assertEqual(intake.inspect(alt), [])
        intake.submit(alt, "a", self.bundle)
        self.assertEqual(intake.review(alt, "r", slot, self.pin, "reject"), "rejected")
        intake.review(self.path, "r", slot, self.pin, "accept")
        self.assertEqual(intake.withdraw(self.path, "owner", slot, self.pin), "withdrawn")
        self.assertEqual(intake.withdraw(self.path, "owner", slot, self.pin), "duplicate")
        for path, state in ((alt, "rejected"), (self.path, "withdrawn")):
            with self.assertRaises(ValueError):
                intake.review(path, "r", slot, self.pin, "accept")
            self.assertEqual(intake.submit(path, "b", self.bundle)["status"], "duplicate")
            item, = intake.inspect(path)
            self.assertEqual((item["state"], item["intent_ids"]), (state, {}))

    def test_no_implicit_creation_or_replacement(self):
        with self.assertRaises(FileExistsError):
            intake.initialize(self.path, ROLES, [digest("replacement")])
        with self.assertRaisesRegex(ValueError, "unknown intake"):
            intake.submit(self.ledger, "a", self.bundle)
        missing = self.path.with_name("absent")
        with self.assertRaises(sqlite3.OperationalError):
            intake.submit(missing, "a", self.bundle)
        self.assertFalse(missing.exists())
        self.assertEqual(self.submit()["status"], "queued")
