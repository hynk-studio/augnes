"""Private host transactions over tiny synthetic deliveries. No external authority."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from model import encode
from public_support import MONTHS, SUPPORT
import support_review as host
from support_delta import compare, descriptor, edition
import support_source as supplier


SEP, OCT = MONTHS
NOV = "2026-11"
PEERS = [f"00000000-0000-0000-0000-{n:012d}" for n in range(19)]
P, Q = PEERS[:2]


def sample():
    group = {p: ["Example", 400] for p in PEERS}
    group[SUPPORT] = ["Support", 700]
    return dict(revision="0" * 40, sha256="0" * 64, version="1.0", release=OCT,
                guide=supplier.GUIDE, method=supplier.METHOD,
                months={m: deepcopy(group) for m in MONTHS})


class CompareTest(unittest.TestCase):
    def setUp(self):
        self.old, self.new = sample(), sample()
        self.new["revision"] = "1" * 40
        self.group = self.new["months"][OCT]

    def diff(self, prior=None):
        return compare(self.old, self.old, self.new, prior or descriptor(self.old), False)

    def test_new_month_and_offsetting_corrections_do_not_mask_each_other(self):
        self.new["release"] = NOV
        self.new["months"][NOV] = deepcopy(self.group)
        self.assertEqual(self.diff()["action"], "separate_comparison")
        self.group[P][1] += 1
        self.group[Q][1] -= 1
        report = self.diff()
        self.assertEqual(report["later"][NOV]["kind"], "new_period")
        self.assertTrue(report["historical"][OCT]["peers_changed"])
        self.assertFalse(report["historical"][OCT]["pool_changed"])
        self.assertEqual(report["action"], "review_correction")
        self.group[SUPPORT][1] += 10
        self.group[P][1] -= 10
        delta = self.diff()["historical"][OCT]
        self.assertTrue(delta["support_changed"])
        self.assertFalse(delta["pool_changed"])

    def test_absence_roster_swap_labels_method_and_impossible_total_block(self):
        del self.new["months"][SEP]
        gap = self.diff()["historical"][SEP]["after"]
        self.assertEqual(gap, dict(support_bp=None, pool_bp=None))
        self.new["months"][SEP] = self.old["months"][SEP]
        row = self.group.pop(P)
        self.group["replacement"] = row
        self.assertIsNone(self.diff()["candidate_edition"])
        self.group[P] = self.group.pop("replacement")
        row[0] = "Different"
        self.assertTrue(self.diff()["blockers"])
        row[0], row[1] = "Example", 4000
        self.assertIn(OCT + ":unsupported_total", self.diff()["blockers"])
        row[1] = 400
        self.new["method"] = "e" * 40
        self.assertEqual(self.diff()["blockers"], ["methodology"])
        self.new["method"] = self.old["method"]
        self.new["guide"] = "a" * 64
        self.assertEqual(self.diff()["action"], "review_correction")

    def test_never_truncate_older_citation_checks(self):
        raw = json.loads(descriptor(self.old))
        raw["supersedes"] = [f"{i:064x}" for i in range(60)]
        self.group[P][1] += 1
        self.assertEqual(self.diff(encode(raw))["blockers"], ["descriptor_capacity"])


class ReviewTest(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.path = folder / "journal"
        self.old = sample()
        self.pin = edition(descriptor(self.old))
        self.enterContext(patch.object(supplier, "baseline", return_value=self.old))
        self.roles = dict(agent="finder", reviewer="reader", owner="publisher")
        self.head = host.initialize(self.path, None, self.pin, **self.roles)
        self.initial = host.bindings(self.path, self.head)

    def delivery(self, n, change=0, release=OCT, method=supplier.METHOD, version="1.1"):
        data = sample()["months"]
        data[OCT][P][1] += change
        if release == NOV:
            data[NOV] = deepcopy(data[SEP])
        base = self.path.parent / str(n)
        csv = base.with_suffix(".csv")
        rows = [",".join(supplier.SCHEMA)]
        for m, group in data.items():
            for topic, (label, bp) in group.items():
                end = f"2026-{int(m[-2:])+1:02d}-01"
                rows.append(f"{m}-01,{end},GLOBAL,global,request,2,pct,{bp/100},{label},{topic}")
        csv.write_text("\n".join(rows) + "\n")
        doc = dict(release=release, version=version, schema=supplier.SCHEMA,
                   provenance=dict(methodology_commit=method),
                   data_through=release + ("-30" if release == NOV else "-31"),
                   files={"README.md": dict(sha256=supplier.GUIDE),
                          "1p_api.csv": dict(sha256=sha256(csv.read_bytes()).hexdigest(), rows=len(rows)-1)})
        manifest = base.with_suffix(".json")
        manifest.write_text(encode(doc))
        return manifest, sha256(manifest.read_bytes()).hexdigest(), f"{n:040x}", csv

    def propose(self, args):
        r = host.preview(self.path, *args)
        self.head = host.submit(self.path, "finder", self.head, r["proposal_id"], *args)
        return r

    def approve(self, r):
        self.head = host.review(self.path, "reader", self.head, r["proposal_id"], accept=True)
        self.assertEqual(host.bindings(self.path, self.head), {"AGENT_WATCH_REVIEW": "hold"})
        self.head = host.approve(self.path, "publisher", self.head, r["candidate_edition"])
        return host.bindings(self.path, self.head)

    def test_later_only_never_moves_saved_citation_or_changes_historical_scope(self):
        args = self.delivery(1, release=NOV)
        self.assertEqual(host.preview(self.path, *args[:3])["kind"], "needs_csv")
        self.assertEqual(self.propose(args)["action"], "separate_comparison")
        self.assertEqual(host.bindings(self.path, self.head), self.initial)
        self.assertEqual(host.preview(self.path, *args)["kind"], "unchanged")
        self.assertEqual(host.preview(self.path, *args[:2], "c"*40)["kind"], "unchanged")
        self.assertEqual(self.propose(self.delivery(2, 5, NOV))["later"], {})
        with self.assertRaisesRegex(ValueError, "rollback"):
            host.preview(self.path, *self.delivery(3, 7))

    def test_wrong_role_wrong_pin_or_bytes_never_reach_approval(self):
        args = self.delivery(1, 10)
        r = host.preview(self.path, *args)
        with self.assertRaises(ValueError):
            host.initialize(self.path.parent/"wrong", None, self.pin, **dict(self.roles, owner="finder"))
        with self.assertRaises(ValueError):
            host.initialize(self.path.parent/"wrong", None, "f"*64, **self.roles)
        with self.assertRaises(ValueError):
            host.preview(self.path, args[0], "0"*64, *args[2:])
        with self.assertRaises(ValueError):
            host.submit(self.path, "finder", self.head, r["proposal_id"], *self.delivery(2, 9))
        r = self.propose(args)
        self.assertEqual(r["citation"]["saved_citation"], "stop_reuse_both_bases")
        self.assertFalse(r["historical"][OCT]["support_changed"])
        self.assertTrue(r["historical"][OCT]["pool_changed"])
        for role in ["publisher", "finder"]:
            with self.assertRaises(ValueError):
                host.review(self.path, role, self.head, r["proposal_id"], accept=True)
        with self.assertRaises(ValueError):
            host.approve(self.path, "publisher", self.head, r["candidate_edition"])
        self.head = host.review(self.path, "reader", self.head, r["proposal_id"], accept=True)
        with self.assertRaises(ValueError):
            host.approve(self.path, "reader", self.head, r["candidate_edition"])
        with self.assertRaises(ValueError):
            host.approve(self.path, "publisher", self.head, self.pin)
        args[-1].write_bytes(b"changed")
        with self.assertRaises(ValueError):
            host.preview(self.path, *args)
        self.assertEqual(host.inspect(self.path)["checkpoint"], self.head)

    def test_decline_does_not_reopen_and_restored_active_bytes_need_new_decisions(self):
        self.approve(self.propose(self.delivery(1, 4)))
        active = host.bindings(self.path, self.head)
        r = self.propose(self.delivery(2, 6))
        self.head = host.review(self.path, "reader", self.head, r["proposal_id"], accept=False)
        self.assertEqual(host.bindings(self.path, self.head), {"AGENT_WATCH_REVIEW": "hold"})
        with self.assertRaises(ValueError):
            host.preview(self.path, *self.delivery(1, 4))
        restored = self.propose(self.delivery(3, 4))
        self.assertEqual(restored["action"], "review_resume")
        self.assertEqual(self.approve(restored), active)

    def test_changed_basis_and_stale_reviews_fail_closed(self):
        r = self.propose(self.delivery(1, 4))
        reviewed = self.head = host.review(self.path, "reader", self.head, r["proposal_id"], accept=True)
        blocked = self.propose(self.delivery(2, 5, method="f"*40))
        self.assertEqual(blocked["action"], "resolve_basis")
        with self.assertRaises(ValueError):
            host.approve(self.path, "publisher", reviewed, r["candidate_edition"])
        with self.assertRaises(ValueError):
            host.review(self.path, "reader", self.head, blocked["proposal_id"], accept=True)
        self.assertEqual(host.preview(self.path, *self.delivery(2, 5, method="f"*40))["state"], "hold")
        with self.assertRaises(ValueError):
            host.preview(self.path, *self.delivery(2, 6))
        with self.assertRaises(ValueError):
            host.preview(self.path, *self.delivery(3, 7, version="1.0"))

    def test_new_period_then_correction_then_restored_file(self):
        self.propose(self.delivery(1, release=NOV))
        self.propose(self.delivery(2, 20, NOV))
        restore = self.propose(self.delivery(3, release=NOV))
        self.assertEqual(restore["action"], "review_resume")
        self.assertEqual(self.approve(restore), self.initial)

    def test_owner_pause_requires_reverification_even_after_an_unchanged_manifest(self):
        delivery = self.delivery(1, release=NOV)
        self.propose(delivery)
        with self.assertRaises(ValueError):
            host.pause(self.path, "finder", self.head)
        self.head = host.pause(self.path, "publisher", self.head)
        self.assertEqual(host.bindings(self.path, self.head), {"AGENT_WATCH_REVIEW": "hold"})
        self.assertEqual(host.preview(self.path, *delivery[:3])["kind"], "needs_csv")
        resumed = self.propose(delivery)
        self.assertEqual(resumed["action"], "review_resume")
        self.assertEqual(self.approve(resumed), self.initial)

    def test_two_replacements_withdrawal_and_journal_integrity(self):
        first = self.propose(self.delivery(1, 4))
        self.approve(first)
        latest = self.approve(self.propose(self.delivery(2, 5)))
        data = json.loads(latest["AGENT_WATCH_SUPPORT"])
        self.assertEqual(data["supersedes"], [self.pin, first["candidate_edition"]])
        self.assertEqual(data["pool"], [8300, 8305])
        self.assertNotIn("reader", str(latest))
        with self.assertRaises(ValueError):
            host.preview(self.path, *self.delivery(3, 4))
        terminal = host.withdraw(self.path, "publisher", self.head)
        self.assertEqual(host.bindings(self.path, terminal), {"AGENT_WATCH_REVIEW": "withdrawn"})
        for old in [None, self.head]:
            with self.assertRaises(ValueError):
                host.bindings(self.path, old)
        with self.assertRaises(ValueError):
            host.preview(self.path, *self.delivery(4, 7))
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("DELETE FROM journal WHERE seq=2")
        with self.assertRaisesRegex(ValueError, "broken"):
            host.bindings(self.path, terminal)

    def test_concurrent_duplicate_submissions_make_one_transition(self):
        args = self.delivery(1, 5)
        r = host.preview(self.path, *args)

        def submit(_):
            try:
                host.submit(self.path, "finder", self.head, r["proposal_id"], *args)
                return True
            except ValueError as exc:
                self.assertIn("stale checkpoint", str(exc))
                return False

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sum(pool.map(submit, range(2))), 1)
