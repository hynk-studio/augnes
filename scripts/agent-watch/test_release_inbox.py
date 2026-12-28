"""Bounded transport and interrupted local intake. No supplier or host access."""
from contextlib import closing
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import runpy
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from model import digest
import release_inbox as inbox
import support_source
import test_release_update
from test_delivery_extract import encode


class LocalHub:
    def __init__(self, meta, streams):
        self.meta = meta
        self.streams = streams
        self.calls = []
        self.revision = "b" * 40
        self.fail = None

    def inspect(self):
        sizes = {k: len(v) for k, v in self.streams.items()}
        return self.revision, json.dumps(self.meta).encode(), sizes

    def stream(self, rev, name, size):
        self.calls.append(name)
        if name == self.fail:
            raise OSError("signed URL must not be recorded")
        return BytesIO(self.streams[name])


class InboxTest(unittest.TestCase):
    def setUp(self):
        self.db = Path(self.enterContext(TemporaryDirectory())) / "inbox.db"
        fixture = test_release_update.ReleaseUpdateTest()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        self.base = json.dumps(fixture.base).encode()
        self.csv = fixture.first
        self.enterContext(patch.object(inbox, "BASE", digest(fixture.base)))
        self.enterContext(patch.object(inbox.public_support, "SELECTION", sha256(self.csv).hexdigest()))
        fixture.revise("1p_api", "2026-09", 0, "3.15")
        fixture.append()
        streams = {}
        for name in inbox.FILES:
            rows = []
            for line in fixture.inputs["incoming_extract"].decode().splitlines()[1:]:
                product, month, _, _, topic, label, share = line.split(",")
                if product == name[:-4]:
                    start = month + "-01"
                    rows.append([start, support_source._exclusive_end(start), "GLOBAL", "global",
                                 "request", "2", "pct", share, label, topic])
            streams[name] = encode(rows)
            fixture.latest["files"][name] = dict(rows=len(rows), sha256=sha256(streams[name]).hexdigest())
        self.hub = LocalHub(fixture.latest, streams)
        self.size = sum(map(len, streams.values()))

    def poll(self, **kw):
        return inbox.run(self.db, self.hub, self.base, self.csv, **kw)

    def test_no_csv_without_budget_and_resume_across_processes(self):
        first = self.poll()
        self.assertEqual(first["state"], "awaiting_collection")
        self.assertFalse(self.hub.calls)
        first_size = len(self.hub.streams[inbox.FILES[0]])
        partial = self.poll(budget=first_size)
        self.assertEqual(partial["collected"], list(inbox.FILES[:1]))
        self.assertNotIn("proposal", partial)
        self.hub.fail = inbox.FILES[-1]
        result = self.poll(budget=self.size)
        self.assertEqual(result["state"], "interrupted")
        self.assertNotIn("signed", json.dumps(result))
        self.assertNotIn("proposal", result)
        self.hub.fail = None
        done = self.poll(budget=len(self.hub.streams[inbox.FILES[-1]]))
        self.assertEqual(done["cached"], list(inbox.FILES[:2]))
        self.assertEqual(done["collected"], list(inbox.FILES[-1:]))
        self.assertEqual(done["state"], "review_pending")
        self.assertEqual(len(done["comparison"]["added"]), 60)
        self.assertEqual(len(done["comparison"]["corrections"]), 1)
        self.assertEqual(self.poll()["proposal"], done["proposal"])
        self.assertEqual(len(self.hub.calls), 4)

    def test_disposition_rechecks_receipt_and_cannot_publish(self):
        initial = self.poll(budget=self.size)
        pin = initial["proposal"]
        check = ("reviewed_preview", pin)
        result = self.poll(decision=check)
        self.assertEqual(result["state"], "reviewed_preview")
        self.assertFalse(result["publication_authorized"])
        self.assertEqual(self.poll()["state"], "reviewed_preview")
        self.assertEqual(self.poll(decision=("dismissed", pin))["decision"], "refused")
        self.hub.revision = "c" * 40
        other = self.poll(decision=check)
        self.assertEqual(other["decision"], "refused")
        self.assertEqual(other["state"], "review_pending")
        self.assertNotEqual(other["proposal"], pin)
        self.assertEqual(self.poll(decision=("dismissed", other["proposal"]))["state"], "dismissed")
        self.assertEqual(len(self.hub.calls), 3)
        with self.assertRaises(ValueError):
            self.poll(decision=check, budget=1)

    def test_tampering_hold_and_cache_repair(self):
        name = inbox.FILES[0]
        original = self.hub.streams[name]
        self.hub.streams[name] = original.replace(b"3.14", b"3.16", 1)
        self.assertEqual(self.poll(budget=self.size)["state"], "hold")
        self.hub.streams[name] = original
        proposal = self.poll(budget=self.size)["proposal"]
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE parts SET selected=x'ff'")
        self.assertEqual(self.poll()["state"], "awaiting_collection")
        self.assertEqual(self.poll(budget=self.size)["proposal"], proposal)
        self.hub.meta["provenance"]["notes"] = "different bytes at same revision"
        self.assertEqual(self.poll()["state"], "hold")

    def test_changed_guide_needs_review_before_data(self):
        self.hub.meta["files"]["README.md"]["sha256"] = "d" * 64
        result = self.poll(budget=self.size)
        self.assertEqual(result["state"], "definition_review")
        self.assertEqual(result["observed_release"], "2026-11")
        self.assertFalse(self.hub.calls)

    def test_newer_check_fences_in_flight_result(self):
        original = self.hub.inspect
        def overlap():
            self.hub.inspect = original
            self.poll()
            return original()
        self.hub.inspect = overlap
        with self.assertRaisesRegex(ValueError, "superseded"):
            self.poll(budget=self.size)
        self.assertFalse(self.hub.calls)

    def test_hub_metadata_mismatch_or_new_version_stops_intake(self):
        adapter = runpy.run_path(str(Path(__file__).resolve().parent.parent / "agent-watch-hub.py"))
        info = dict(id=adapter["NAME"], sha="a"*40, siblings=[dict(rfilename="v1.0/manifest.json")])
        tree = [dict(path="v1.0/"+name, size=1, lfs=dict(size=1, oid="a"*64))
                for name in (*inbox.FILES, "README.md", "manifest.json")]
        hub = adapter["Hub"]()
        with patch.object(hub, "_read", side_effect=map(test_release_update.raw, [info, tree, self.hub.meta])):
            with self.assertRaisesRegex(ValueError, "identity"):
                hub.inspect()
        info["siblings"].append(dict(rfilename="v2.0/manifest.json"))
        with patch.object(hub, "_read", return_value=json.dumps(info).encode()):
            with self.assertRaisesRegex(ValueError, "layout"):
                hub.inspect()
        self.assertEqual(adapter["Unavailable"]({"RateLimit": '"resolvers";r=0;t=23'}).wait_seconds, 23)
