"""Small synthetic supplier files. No fixture needs a network connection."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import support_source as source


REV = "a" * 40
TOPIC = "12345678-abcd-5678-abcd-123456789abc"
ROW = f'2026-09-01,2026-10-01,GLOBAL,global,request,2,pct,1.2,"Help, please",{TOPIC}'


class SupportSourceTest(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.csv, self.manifest = folder / "data.csv", folder / "manifest.json"

    def delivery(self, *rows):
        raw = ("\r\n".join([",".join(source.SCHEMA), *rows]) + "\r\n").encode()
        self.csv.write_bytes(raw)
        return dict(release="2026-11", version="1.1", data_through="2026-11-30",
                    files={"1p_api.csv": dict(sha256=sha256(raw).hexdigest(), rows=len(rows)),
                           "README.md": dict(sha256="b" * 64)},
                    schema=source.SCHEMA, primary_key=source.PRIMARY_KEY,
                    provenance=dict(release="2026-11", methodology_commit="c" * 40))

    def test_initial_selection_is_pinned_and_keeps_non_support_rows(self):
        data = f'1p_api,2026-09,GLOBAL,request,{TOPIC},"Example, topic",2.34\n'.encode()
        self.csv.write_bytes(data)
        with patch.object(source.initial, "SELECTION", sha256(data).hexdigest()):
            b = source.baseline(self.csv)
            self.assertEqual(b["months"], {"2026-09": {TOPIC: ["Example, topic", 234]}})
            self.csv.write_bytes(data + b" ")
            with self.assertRaises(ValueError):
                source.baseline(self.csv)

    def test_partial_history_and_new_roster_reach_comparison(self):
        peer = TOPIC.replace("1", "9")
        new = ROW.replace("09-01", "11-01").replace("10-01", "12-01").replace(TOPIC, peer)
        doc = self.delivery(ROW, ROW.replace("request,2", "request,1"), new.replace("1.2,", "0,"))
        raw = json.dumps(doc).encode()
        self.manifest.write_bytes(raw)
        meta = source.metadata(self.manifest, REV)
        self.assertEqual(meta, dict(revision=REV, sha256=doc["files"]["1p_api.csv"]["sha256"],
                                    rows=3, release="2026-11", version="1.1", method="c"*40, guide="b"*64))
        self.assertEqual(source.metadata(raw, REV), meta)
        del meta["rows"]
        expected = dict(meta, months={"2026-09": {TOPIC: ["Help, please", 120]},
                                      "2026-11": {peer: ["Help, please", 0]}})
        self.assertEqual(source.ingest(self.csv, raw, REV), expected)
        self.assertEqual(source.ingest(self.csv, self.manifest, REV), expected)

    def test_bad_delivery_even_with_matching_manifest(self):
        for rows in [(ROW, ROW), (ROW + ",",), (ROW.replace(TOPIC, "x"),),
                     (ROW.replace("2026-10-01", "2026-09-30"),),
                     (ROW.replace("2026-09-01", "2026-12-01").replace("2026-10-01", "2027-01-01"),),
                     *((ROW.replace("1.2,", v + ","),) for v in ("", "2.001", "-1", "100.01", "inf"))]:
            raw = json.dumps(self.delivery(*rows)).encode()
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                source.ingest(self.csv, raw, REV)

    def test_bad_manifest_and_unmatched_bytes_or_row_count(self):
        doc = self.delivery(ROW)
        for change in [dict(release="2026-13"), dict(data_through="2026-11-29"), dict(primary_key=[]),
                       dict(provenance={"release": "2026-10", "methodology_commit": REV}),
                       dict(schema={}), dict(files={}), dict(version="1.01"), dict(version="0.1")]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                source.metadata(json.dumps(dict(doc, **change)).encode(), REV)
        raw = json.dumps(doc).encode()
        for payload, commit in [(raw, REV.upper()), (b'{"release":"2026-11",' + raw[1:], REV),
                                (raw + b" " * source.MAX_MANIFEST, REV)]:
            with self.assertRaises(ValueError):
                source.metadata(payload, commit)
        for rows in (True, 2, 0):
            doc["files"]["1p_api.csv"]["rows"] = rows
            with self.assertRaises(ValueError):
                source.ingest(self.csv, json.dumps(doc).encode(), REV)
        self.csv.write_bytes(self.csv.read_bytes().replace(b"1.2,", b"1.3,"))
        with self.assertRaisesRegex(ValueError, "does not match"):
            source.ingest(self.csv, raw, REV)
