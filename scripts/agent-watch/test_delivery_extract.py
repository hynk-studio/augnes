"""Use synthetic full-format deliveries. Nothing here fetches provider data."""
import csv
from hashlib import sha256
from io import BytesIO, StringIO
import json
import unittest
from unittest.mock import patch

import delivery_extract as delivery
from model import digest
import release_update as update
import support_source as supplier


class Stream:
    """Only support bounded, forward reads."""
    def __init__(self, raw):
        self.data = BytesIO(raw)

    def readline(self, size):
        if size != 65537:
            raise AssertionError("expected a bounded readline")
        return self.data.readline(size)


def encode(rows):
    out = StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(supplier.SCHEMA)
    writer.writerows(rows)
    return out.getvalue().encode()


class DeliveryExtractTest(unittest.TestCase):
    def setUp(self):
        roster = {f"00000000-0000-0000-0000-{i:012d}": f"Topic, {i}" for i in range(20)}
        self.enterContext(patch.object(update, "ROSTER", digest(roster)))
        self.months = update._calendar("2026-10")
        self.rows = []
        for month in self.months:
            start = month + "-01"
            for topic, label in roster.items():
                self.rows.append([start, supplier._exclusive_end(start), "GLOBAL", "global",
                                  "request", "2", "pct", "1.2", label, topic])

    def receipt(self, raw, count):
        files = {name: dict(sha256=sha256(raw).hexdigest(), rows=count) for name in delivery.LIMITS}
        files["README.md"] = dict(sha256=supplier.GUIDE)
        doc = dict(release="2026-10", version="1.0", data_through="2026-10-31",
                   schema=supplier.SCHEMA, primary_key=supplier.PRIMARY_KEY, files=files,
                   enums=dict(source_id=sorted(update.SOURCES.values()),
                              geo_level=["country", "global", "subregion"],
                              category_name=["onet", "overall", "request", "soc_occupation"]),
                   provenance=dict(release="2026-10", methodology_commit=supplier.METHOD,
                                   onet_version="30.2"))
        return update._manifest(json.dumps(doc).encode(), "a" * 40)

    def test_all_products_match_the_review_input_format(self):
        other = self.rows[0].copy()
        other[2:4] = ["KOR", "country"]
        other[8] = "irrelevant\r\nvalue"
        old = ["2024-04-01", "2024-05-01", *self.rows[0][2:]]
        rows = [old, other, *reversed(self.rows)]
        raw = encode(rows)
        receipt = self.receipt(raw, len(rows))
        parts = []
        for filename in delivery.LIMITS:
            data = delivery.extract(Stream(raw), filename, receipt)
            self.assertEqual(len(data.splitlines()), 141)
            self.assertNotIn(b"irrelevant", data)
            self.assertNotIn(b"2024", data)
            self.assertIn(b'"Topic, 0",1.20', data)
            parts.append(data if not parts else data.split(b"\n", 1)[1])
        groups = update._selection(b"".join(parts), receipt, self.months)
        for source in update.SOURCES.values():
            self.assertEqual(list(groups[source]), self.months)
            self.assertEqual(groups[source]["2026-04"][self.rows[0][-1]], ["Topic, 0", 120])

    def test_exact_bytes_including_skipped_rows_and_row_count(self):
        other = self.rows[0].copy()
        other[6] = "count"
        raw = encode([*self.rows, other])
        for data, count in [(raw.replace(b"count", b"other"), 141), (raw, 140), (raw, 142),
                            (raw.replace(b"\r\n", b"\n"), 141), (raw[:-80], 141)]:
            with self.assertRaises(ValueError):
                delivery.extract(Stream(data), "claude_ai.csv", self.receipt(raw, count))

    def test_shape_calendar_roster_and_values_with_matching_digests(self):
        for column, value in [(0, "2026-04-02"), (1, "2026-04-30"), (2, "KOR"), (3, "country"),
                              (4, "overall"), (5, "1"), (6, "count"), (7, "0.005"),
                              (7, "100"), (8, "Reassigned"), (9, self.rows[1][-1]),
                              (9, "ffffffff-ffff-ffff-ffff-ffffffffffff")]:
            changed = self.rows[0].copy()
            changed[column] = value
            raw = encode([changed, *self.rows[1:]])
            with self.subTest(column=column, value=value), self.assertRaises(ValueError):
                delivery.extract(Stream(raw), "1p_api.csv", self.receipt(raw, 140))
        gap = self.rows[:20] + self.rows[40:] + [self.rows[0][:2] + ["USA"] + self.rows[0][3:]] * 20
        for rows in [gap, [*self.rows, self.rows[0]], [*self.rows, ["bad"]],
                     [*self.rows, ["2026-11-01", "2026-12-01", *self.rows[0][2:]]]]:
            raw = encode(rows)
            with self.assertRaises(ValueError):
                delivery.extract(Stream(raw), "claude_code.csv", self.receipt(raw, len(rows)))

    def test_record_and_delivery_bounds(self):
        raw = encode(self.rows)
        receipt = self.receipt(raw, len(self.rows))
        with self.assertRaises(ValueError):
            delivery.extract(Stream(raw), "../1p_api.csv", receipt)
        for oversized in [b"x" * 65537, b'"' + (b"x" * 32000 + b"\n") * 3 + b'"']:
            with self.assertRaisesRegex(ValueError, "input limits"):
                delivery.extract(Stream(raw + oversized), "claude_ai.csv", receipt)
        with patch.dict(delivery.LIMITS, {"claude_code.csv": (200, len(raw) - 1)}):
            with self.assertRaisesRegex(ValueError, "input limits"):
                delivery.extract(Stream(raw), "claude_code.csv", receipt)
