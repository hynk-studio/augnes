"""Two independent SQLite intakes and one trusted local outbox."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

import bulletin
import coordinator as hub
import intake
import ledger
from model import digest, encode
from test_intake import ROLES, race
from test_ledger import monthly, QUESTION


AT = "2023-03-05T02:01:01.000Z"
LATER = "2023-03-05T04:02:00.000Z"
ISSUE = "repairs"


class CoordinatorTest(unittest.TestCase):
    def setUp(self):
        box = TemporaryDirectory()
        self.addCleanup(box.cleanup)
        root = Path(box.name)
        self.db = root / "coordinator"
        self.offices = {name: root / name for name in ("east", "west")}
        ledger.initialize(root / "ledger")
        data = root / "part.csv"
        self.items = []
        with ledger.connect(root / "ledger", write=True) as db:
            for n, color in enumerate(["blue", "green"], 1):
                data.write_bytes(color.encode())
                checksum = sha256(data.read_bytes()).hexdigest()
                packet = dict(monthly(), revision=color, sequence=n, artifacts={data.name: checksum})
                packet["rows"][1]["value_bp"] = n
                profile = dict(source="example", issue=ISSUE, checksum=checksum, artifact=data.name,
                               published="2023-03-01", question=QUESTION, url="https://example.org/" + color,
                               publication_evidence=digest("notice"), method=digest("procedure"),
                               release_id=ledger.ingest(db, packet)["id"])
                self.items.append(bulletin.prepare(db, profile, digest(profile), data))
        self.blue, self.green = self.items
        self.pin, self.next = map(digest, self.items)
        for file in self.offices.values():
            intake.initialize(file, ROLES, [self.pin, self.next])
        hub.initialize(self.db, self.offices)

    def vote(self, name, item, verdict="accept"):
        file = self.offices[name]
        slot = intake.submit(file, "a", item)["slot"]
        intake.review(file, "r", slot, digest(item), verdict)
        return slot

    def start(self):
        for name in self.offices:
            self.vote(name, self.blue)
        self.assertEqual(hub.activate(self.db, self.blue, self.pin, anchor="demo"), "active")

    def test_shared_queue_and_lost_acknowledgement(self):
        self.start()
        first, second = race(lambda: hub.enqueue(self.db, "east", self.blue, AT),
                             lambda: hub.enqueue(self.db, "west", self.blue, LATER))
        self.assertCountEqual([first, second], ["duplicate", "queued"])
        packet = hub.pending(self.db, ISSUE)
        self.assertEqual(packet["at"], AT if first == "queued" else LATER)
        screen, hold = packet["events"]
        for name, event in (("screen", screen), ("hold", hold)):
            self.assertEqual(event["at"], packet["at"])
            self.assertEqual(event["id"], self.blue["intent_ids"][name])
        self.assertEqual(screen["docs"], hold["evidence"])
        self.assertEqual(hold["anchors"], ["demo"])
        self.assertEqual(hub.enqueue(self.db, "east", self.blue, LATER), "duplicate")
        self.assertEqual(hub.pending(self.db, ISSUE), packet)
        with self.assertRaisesRegex(ValueError, "stale"):
            hub.acknowledge(self.db, ISSUE, digest(screen))
        self.assertEqual(hub.acknowledge(self.db, ISSUE, digest(packet)), "acknowledged")
        self.assertEqual(hub.acknowledge(self.db, ISSUE, digest(packet)), "duplicate")
        self.assertEqual(hub.enqueue(self.db, "west", self.blue, LATER), "duplicate")
        self.assertIsNone(hub.pending(self.db, ISSUE))
        self.assertEqual(hub.current(self.db, ISSUE), self.pin)

    def test_enrollment_and_host_pin(self):
        self.assertIsNone(hub.current(self.db, ISSUE))
        with self.assertRaisesRegex(ValueError, "acceptance"):
            hub.activate(self.db, self.blue, self.pin)
        self.vote("east", self.blue)
        with self.assertRaisesRegex(ValueError, "approval"):
            hub.activate(self.db, self.blue, self.next)
        hub.activate(self.db, self.blue, self.pin, anchor="demo")
        with self.assertRaisesRegex(ValueError, "changed"):
            hub.activate(self.db, self.blue, self.pin, anchor="other")
        for name in ("west", "unenrolled"):
            with self.assertRaisesRegex(ValueError, "workspace"):
                hub.enqueue(self.db, name, self.blue, AT)
        for change in ("hold", "screen"):
            forged = deepcopy(self.blue)
            forged["intent_ids"][change] = "separate-intent"
            with self.assertRaisesRegex(ValueError, "inactive"):
                hub.enqueue(self.db, "east", forged, AT)
        with self.assertRaisesRegex(ValueError, "milliseconds"):
            hub.enqueue(self.db, "east", self.blue, "2023-03-05T05:05:05Z")
        self.assertIsNone(hub.pending(self.db, ISSUE))
        self.vote("west", self.blue, "reject")
        self.assertIsNone(hub.current(self.db, ISSUE))

    def test_withdrawal_suppresses_both_offices_and_stale_ack(self):
        self.start()
        hub.enqueue(self.db, "east", self.blue, AT)
        packet = hub.pending(self.db, ISSUE)
        self.assertEqual(hub.withdraw(self.db, ISSUE, self.pin), "withdrawn")
        self.assertEqual(hub.withdraw(self.db, ISSUE, self.pin), "duplicate")
        self.assertIsNone(hub.current(self.db, ISSUE))
        self.assertIsNone(hub.pending(self.db, ISSUE))
        with self.assertRaisesRegex(ValueError, "closed"):
            hub.activate(self.db, self.blue, self.pin, anchor="demo")
        with self.assertRaisesRegex(ValueError, "inactive"):
            hub.enqueue(self.db, "west", self.blue, LATER)
        with self.assertRaisesRegex(ValueError, "stale"):
            hub.acknowledge(self.db, ISSUE, digest(packet))

    def test_local_withdrawal_vetoes_pending_delivery(self):
        self.start()
        hub.enqueue(self.db, "east", self.blue, AT)
        west = self.offices["west"]
        intake.withdraw(west, "owner", intake.inspect(west)[0]["slot"], self.pin)
        self.assertIsNone(hub.current(self.db, ISSUE))
        self.assertIsNone(hub.pending(self.db, ISSUE))
        with self.assertRaisesRegex(ValueError, "workspace"):
            hub.enqueue(self.db, "east", self.blue, LATER)

    def test_checkpoint_hold_and_damage_cannot_be_bypassed_by_retry(self):
        self.start()
        hub.enqueue(self.db, "east", self.blue, AT)
        receipt = digest(hub.pending(self.db, ISSUE))
        spec = dict(bundle=dict(bulletin=self.blue))
        checkpoint = digest([spec, "hold", None, None])
        with hub._open(self.db, True) as db:
            db.execute("""INSERT INTO readings(issue,pin,spec,checkpoint,state)
                          VALUES (?,?,?,?, 'hold')""", (ISSUE, self.pin, encode(spec), checkpoint))
        self.assertIsNone(hub.pending(self.db, ISSUE))
        with self.assertRaisesRegex(ValueError, "unavailable reading"):
            hub.enqueue(self.db, "west", self.blue, LATER)
        with self.assertRaisesRegex(ValueError, "stale"):
            hub.acknowledge(self.db, ISSUE, receipt)
        with hub._open(self.db, True) as db:
            db.execute("UPDATE readings SET state='available' WHERE issue=?", (ISSUE,))
        with self.assertRaisesRegex(ValueError, "damaged reading"):
            hub.pending(self.db, ISSUE)
        with self.assertRaisesRegex(ValueError, "damaged reading"):
            hub.enqueue(self.db, "west", self.blue, LATER)
        with self.assertRaisesRegex(ValueError, "damaged reading"):
            hub.acknowledge(self.db, ISSUE, receipt)

    def test_only_successor_can_replace_pending_delivery(self):
        self.start()
        hub.enqueue(self.db, "east", self.blue, AT)
        old_receipt = digest(hub.pending(self.db, ISSUE))
        self.vote("west", self.green)
        with self.assertRaisesRegex(ValueError, "predecessor"):
            hub.activate(self.db, self.green, self.next)
        hub.activate(self.db, self.green, self.next, self.pin, anchor="demo")
        self.assertEqual(hub.current(self.db, ISSUE), self.next)
        self.assertIsNone(hub.pending(self.db, ISSUE))
        self.assertEqual(hub.enqueue(self.db, "west", self.green, LATER), "queued")
        with self.assertRaisesRegex(ValueError, "stale"):
            hub.acknowledge(self.db, ISSUE, old_receipt)
        with self.assertRaisesRegex(ValueError, "stale"):
            hub.withdraw(self.db, ISSUE, self.pin)
        with self.assertRaisesRegex(ValueError, "reused"):
            hub.activate(self.db, self.blue, self.pin, self.next)
        with self.assertRaisesRegex(ValueError, "inactive"):
            hub.enqueue(self.db, "east", self.blue, LATER)
        self.assertEqual(hub.pending(self.db, ISSUE)["document"], self.green["document"])

    def test_no_unchecked_anchor_or_accidental_file_creation(self):
        self.vote("east", self.blue)
        hub.activate(self.db, self.blue, self.pin)
        with self.assertRaisesRegex(ValueError, "reviewed anchor"):
            hub.enqueue(self.db, "east", self.blue, AT)
        with self.assertRaisesRegex(ValueError, "unknown coordinator"):
            hub.current(self.offices["east"], ISSUE)
        with self.assertRaises(FileExistsError):
            hub.initialize(self.db, self.offices)
        missing = self.db.with_name("missing")
        with self.assertRaisesRegex(ValueError, "duplicate workspace"):
            hub.initialize(missing, {"east": self.offices["east"], "west": self.offices["east"]})
        with self.assertRaises(sqlite3.OperationalError):
            hub.current(missing, ISSUE)
        self.assertFalse(missing.exists())
