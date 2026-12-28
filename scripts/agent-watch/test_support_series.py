"""Offline series rehearsal. All measurements and source revisions here are synthetic."""
from calendar import monthrange
from contextlib import closing
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import public_support
import support_series as host
import support_source as supplier
from support_delta import edition


OCT, NOV = "2026-10", "2026-11"
SUPPORT = public_support.SUPPORT
PEER = "00000000-0000-0000-0000-000000000000"


def compact(data):
    return json.dumps(data, separators=(",", ":"))


class SeriesTest(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.db, self.selection = folder / "series", folder / "selection.csv"
        self.rows = {}
        selection = ["source,month,region,kind,code,label,percent"]
        for i in range(4, 11):
            month = f"2026-{i:02d}"
            group = {f"00000000-0000-0000-0000-{n:012d}": ["Peer", 400] for n in range(19)}
            group[SUPPORT] = ["Customer Support & Service Operations", 600+i]
            self.rows[month] = group
            selection.extend(f"1p_api,{month},GLOBAL,request,{k},{label},{n/100}"
                             for k, (label, n) in group.items())
        self.selection.write_text("\n".join(selection))
        self.enterContext(patch.object(public_support, "SELECTION", sha256(self.selection.read_bytes()).hexdigest()))
        self.pin = edition(compact(public_support.compile_support(self.selection)))
        self.series = host.initial_edition(self.selection)
        self.roles = dict(agent="finder", reviewer="editor", owner="owner")
        self.head = host.initialize(self.db, self.selection, self.pin, self.series, **self.roles)
        self.initial = self.entries()
        self.rows[NOV] = deepcopy(self.rows[OCT])

    def entries(self):
        env = host.bindings(self.db, self.head)
        raw = env["AGENT_WATCH_SUPPORT"]
        pin = sha256(("augnes.agent-watch.series.v1\n" + raw).encode()).hexdigest()
        self.assertEqual(env["AGENT_WATCH_REVIEW"], "sha256:" + pin)
        return json.loads(raw)["series"]

    def files(self, n, *, method=supplier.METHOD, release=NOV):
        csv, manifest = self.db.with_suffix(".csv"), self.db.with_suffix(".json")
        lines = [",".join(supplier.SCHEMA)]
        for month, group in self.rows.items():
            if month <= release:
                start = month + "-01"
                end = supplier._exclusive_end(start)
                lines.extend(f"{start},{end},GLOBAL,global,request,2,pct,{value/100},{label},{k}"
                             for k, (label, value) in group.items())
        csv.write_text("\n".join(lines))
        last = monthrange(*map(int, release.split("-")))[1]
        doc = dict(release=release, data_through=f"{release}-{last}", version="1.1",
                   schema=supplier.SCHEMA, provenance=dict(methodology_commit=method),
                   files={"README.md": dict(sha256=supplier.GUIDE),
                          "1p_api.csv": dict(rows=len(lines)-1, sha256=sha256(csv.read_bytes()).hexdigest())})
        manifest.write_text(compact(doc))
        return manifest, sha256(manifest.read_bytes()).hexdigest(), f"{n:040x}", csv

    def submit(self, n, **options):
        args = self.files(n, **options)
        report = host.preview(self.db, *args)
        self.head = host.submit(self.db, "finder", self.head, report["proposal_id"], *args)
        return report

    def approve(self, report):
        pending = self.entries()
        self.head = host.review(self.db, "editor", self.head, report["proposal_id"], accept=True)
        self.assertEqual(self.entries(), pending)
        self.head = host.approve(self.db, "owner", self.head, report["candidate_edition"])
        return self.entries()

    def test_original_pin_and_separate_month_approval(self):
        self.assertEqual(len(self.initial), 6)
        self.assertEqual(edition(compact(self.initial[-1])), self.pin)
        for i, row in enumerate(self.initial[:5], 4):
            self.assertEqual(row["months"], [f"2026-{i:02d}", f"2026-{i+1:02d}"])
        self.assertEqual(host.preview(self.db, *self.files(1)[:3])["kind"], "needs_csv")
        report = self.submit(1)
        self.assertEqual(self.entries(), self.initial)
        self.assertEqual((report["affected"], report["added"]), ([], [NOV]))
        current = self.approve(report)
        self.assertEqual(current[:-1], self.initial)
        self.assertEqual(current[-1]["months"], [OCT, NOV])
        self.assertEqual(host.preview(self.db, *self.files(1))["kind"], "unchanged")
        self.assertEqual(len({edition(compact(row)) for row in current}), 7)

    def test_shared_denominator_then_numerator_keep_independent_chains(self):
        first = self.approve(self.submit(1))
        self.rows[OCT][PEER][1] += 4
        report = self.submit(2)
        self.assertEqual(report["held"], [OCT, NOV])
        self.assertTrue(report["historical"][OCT]["pool_changed"])
        self.assertFalse(report["historical"][OCT]["support_changed"])
        held = self.entries()
        self.assertEqual(held[:-2], first[:-2])
        for row, prior in zip(held[-2:], first[-2:]):
            self.assertEqual(row, dict(months=prior.get("months", list(public_support.MONTHS)),
                                       hold=[edition(compact(prior))]))
        second = self.approve(report)
        self.rows[OCT][SUPPORT][1] -= 6
        third = self.approve(self.submit(3))
        for i in (-2, -1):
            self.assertEqual(third[i]["supersedes"], [edition(compact(a[i])) for a in [first, second]])
        self.assertNotIn("months", third[-2])
        self.assertEqual(third[-2]["support"][1], third[-1]["support"][0])
        self.assertEqual(third[:-2], first[:-2])

    def test_simultaneous_period_and_correction_decline_then_restore(self):
        self.rows["2026-07"][PEER][1] -= 16
        report = self.submit(1)
        self.assertEqual(report["affected"], ["2026-07", "2026-08"])
        self.assertEqual(report["added"], [NOV])
        self.head = host.review(self.db, "editor", self.head, report["proposal_id"], accept=False)
        self.rows["2026-07"][PEER][1] += 16
        restored = self.submit(2)
        self.assertEqual(restored["held"], report["affected"])
        self.assertEqual(self.approve(restored)[:-1], self.initial)

    def test_no_gap_bridging_or_approval_of_redefined_inputs(self):
        del self.rows["2026-07"]
        r = self.submit(1)
        self.assertEqual(r["held"], ["2026-07", "2026-08"])
        self.assertIsNone(r["historical"]["2026-07"]["after"]["pool_bp"])
        self.assertEqual(len(self.entries()), 6)
        with self.assertRaises(ValueError):
            host.review(self.db, "editor", self.head, r["proposal_id"], accept=True)
        self.rows["2026-07"] = deepcopy(self.rows[OCT])
        self.rows["2026-07"][PEER][0] = "Changed"
        self.assertIsNone(self.submit(2)["candidate_edition"])
        r = self.submit(3, method="c"*40)
        self.assertIn("methodology", r["blockers"])
        self.assertTrue(all("hold" in item for item in self.entries()))

    def test_cross_year_and_missing_new_month(self):
        self.rows["2027-01"] = deepcopy(self.rows[NOV])
        self.assertIsNone(self.submit(1, release="2027-01")["candidate_edition"])
        self.assertEqual(self.entries(), self.initial)
        self.rows["2026-12"] = deepcopy(self.rows[OCT])
        final = self.approve(self.submit(2, release="2027-01"))
        self.assertEqual(final[-1]["months"], ["2026-12", "2027-01"])
        with self.assertRaises(ValueError):
            host.preview(self.db, *self.files(3))

    def test_stale_approval_bad_inputs_and_terminal_withdrawal(self):
        with self.assertRaises(ValueError):
            host.initialize(self.db.parent / "other", self.selection, self.pin, "a"*64, **self.roles)
        args = self.files(1)
        report = host.preview(self.db, *args)
        args[-1].write_bytes(b"changed")
        with self.assertRaises(ValueError):
            host.submit(self.db, "finder", self.head, report["proposal_id"], *args)
        old = self.head
        r = self.submit(1)
        with self.assertRaises(ValueError):
            host.review(self.db, "finder", self.head, r["proposal_id"], accept=True)
        with self.assertRaises(ValueError):
            host.approve(self.db, "owner", self.head, r["candidate_edition"])
        self.head = host.pause(self.db, "owner", self.head)
        self.assertTrue(all("hold" in v for v in self.entries()))
        with self.assertRaises(ValueError):
            host.bindings(self.db, old)
        self.head = host.withdraw(self.db, "owner", self.head)
        self.assertEqual(host.bindings(self.db, self.head), {"AGENT_WATCH_REVIEW": "withdrawn"})
        with self.assertRaises(ValueError):
            host.preview(self.db, *self.files(1))
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("DELETE FROM journal WHERE seq=2")
        with self.assertRaises(ValueError):
            host.bindings(self.db, self.head)
