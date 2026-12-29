"""Synthetic complete months for both Economic Index publication formats."""
import csv
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from model import digest
from public_support import SUPPORT
import release_update
from series_extract import IWA
import support_source as supplier
from vintage_economic import extract_api, extract_chat


class EconomicVintageTest(unittest.TestCase):
    def setUp(self):
        self.path = Path(self.enterContext(TemporaryDirectory())) / "input.csv"
        roster = {SUPPORT: "Test support"}
        roster.update({f"00000000-0000-0000-0000-{n:012d}": f"Test, {n}" for n in range(19)})
        self.enterContext(patch.object(release_update, "ROSTER", digest(roster)))
        self.api = []
        self.chat = []
        for y in range(2024, 2027):
            for m in range(1, 13):
                start = f"{y}-{m:02d}-01"
                if "2024-04-01" <= start <= "2026-10-01":
                    dates = [start, supplier._exclusive_end(start)]
                    self.chat.append(dates + ["KOR", "country", "onet", "2", "pct", "0",
                                              "Respond to customer problems or inquiries.", IWA])
                    if y == 2026 and m >= 4:
                        self.api.extend(dates + ["GLOBAL", "global", "request", "2", "pct",
                                                 "2.5", label, code] for code, label in roster.items())

    def write(self, rows):
        with self.path.open("w", encoding="utf-8", newline="") as out:
            writer = csv.writer(out)
            writer.writerow(supplier.SCHEMA)
            writer.writerows(rows)
        return self.path

    def test_api_uses_sample_percentage_and_flags_partial_month_and_filter(self):
        points = extract_api(self.write(reversed(self.api)))
        self.assertEqual(len(points), 140)
        support = [p for p in points if p.series == "global-support"]
        self.assertEqual(len(support), 7)
        self.assertEqual((support[0].start, support[0].end), ("2026-04-01", "2026-04-30"))
        self.assertEqual((support[0].value, support[0].location), ("2.50", "CSV record 141"))
        self.assertEqual([p.coverage for p in support], ["partial"] + ["full"] * 6)
        self.assertNotEqual(support[3].method, support[4].method)
        self.assertEqual(support[4].method, support[6].method)
        june = extract_api(self.write(self.api[:40]), legacy=True)
        self.assertEqual(len(june), 40)
        self.assertNotEqual(june[0].method, points[0].method)

    def test_chat_zero_is_observed_and_each_sampling_change_starts_a_new_segment(self):
        points = extract_chat(self.write(self.chat))
        self.assertEqual(len(points), 31)
        self.assertEqual((points[0].value, points[0].series), ("0.00", "kr-chat"))
        self.assertEqual([b.start for a, b in zip(points, points[1:]) if a.method != b.method],
                         ["2024-06-01", "2026-04-01", "2026-09-01", "2026-10-01"])
        self.assertEqual([p.start for p in points if p.coverage == "partial"], ["2026-04-01"])
        june = extract_chat(self.write(self.chat[-7:-5]), legacy=True)
        self.assertEqual(len(june), 2)
        self.assertNotEqual(june[0].method, points[-7].method)

    def test_incomplete_mixed_or_duplicate_delivery_is_refused(self):
        for fn, sample in [(extract_chat, self.chat), (extract_api, self.api)]:
            for rows in [sample[1:], sample + [sample[0]], sample + [["short"]]]:
                with self.subTest(fn=fn, count=len(rows)), self.assertRaises(ValueError):
                    fn(self.write(rows))
            with self.assertRaises(ValueError):
                fn(self.write(sample), legacy=True)
            for column, val in [(0, "2026-04-02"), (1, "2026-04-30"), (2, "USA"),
                                (7, "NaN"), (7, "100.01"), (7, "0.001"), (8, "changed")]:
                changed = sample[0].copy()
                changed[column] = val
                with self.subTest(fn=fn, val=val), self.assertRaises(ValueError):
                    fn(self.write([changed, *sample[1:]]))
