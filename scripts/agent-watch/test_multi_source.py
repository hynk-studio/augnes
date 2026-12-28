"""Independent private input checks with synthetic hosts and rows."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import discover
from model import digest, encode
import multi_source as multi
import reading_index as index
from refresh import sha
import test_observation
from test_series_extract import PAGEVIEWS, PAYMENTS, SIGNALS


class CollectionTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.cache = self.root / "store"
        self.cache.mkdir()
        self.specs, self.paths = {}, {}
        for kind, data, periods in [
            ("wiki_ko", PAGEVIEWS + b"2024040100,3\n2024040200,2\n", ["2024-04-01", "2024-04-02"]),
            ("signals_kr", SIGNALS + b"2024-01-01,KR,4.A.4.a.8.I03,0.00455\n"
                                     b"2024-04-01,KR,4.A.4.a.8.I03,0.00312\n",
             ["2024-01-01", "2024-04-01"]),
            ("x402", PAYMENTS + b"2026-11-22,1,2,0,,,,,,\n2026-11-23,1,2,9,,,,,,\n",
             ["2026-11-21", "2026-11-22"])
        ]:
            self.paths[kind] = path = self.root / kind
            path.write_bytes(data)
            terms = dict(license=multi.LICENSES[kind], access="Synthetic", checked_on="2026-12-28",
                         license_url=multi.ZERO if kind == "wiki_ko" else multi.BY,
                         attribution="Example", terms_url="https://example.org/terms", changes="Selected")
            self.specs[kind] = dict(kind=kind, scope="private_replay", revision="one", edition=1,
                                    file=kind + ".csv", original="https://example.org/data", bytes=1000,
                                    periods=periods, terms=terms, sha256=digest(kind), extract_sha256=sha(data))
        self.pins = {k: digest(v) for k, v in self.specs.items()}

    def collect(self, specs=None):
        return multi.collect(self.cache, self.specs if specs is None else specs, self.pins, self.paths)

    def read(self, run):
        get = lambda path: multi.response(run, path)
        result = {}
        for item in run["documents"][index.INDEX]["discovery"]["observations"]:
            cite = discover.find(get, index.ENTRY, item["topic_id"])
            record = discover.verify(get, cite)
            self.assertEqual(record["sample"]["topic_id"], item["topic_id"])
            notice = discover.poll(get, cite)
            self.assertFalse(notice["replaced"])
            self.assertEqual(notice["coverage"]["scope"], "frozen_snapshot")
            self.assertEqual(notice["coverage"]["provider_history"], "unknown")
            self.assertEqual(run["documents"][cite["relations"]]["reading"], cite["reading"])
            self.assertEqual(cite["source"]["attribution"], item["terms"]["attribution"])
            result[item["provider"]] = cite
        return result

    def test_no_shared_feeds_and_no_duplicate_editions(self):
        first = self.collect()
        citations = self.read(first)
        self.assertEqual(len({c["changes"] for c in citations.values()}), 3)
        self.assertEqual(citations["signals_kr"]["values"]["delta"], -0.143)
        self.assertEqual(citations["wiki_ko"]["periods"], ["2024-04-01", "2024-04-02"])
        self.assertEqual(citations["x402"]["values"]["observed"], [0, 9])
        second = self.collect()
        self.assertEqual(second["documents"], first["documents"])
        self.assertEqual({r["status"] for r in second["receipts"].values()}, {"repeat"})
        self.assertEqual(len(list(self.cache.iterdir())), 3)
        self.specs["wiki_ko"]["periods"].reverse()
        self.specs["wiki_ko"]["terms"]["attribution"] = "Replaced"
        self.assertEqual(self.read(first), citations)
        self.assertEqual(self.collect()["receipts"]["wiki_ko"]["status"], "policy_hold")

    def test_swapped_source_feeds_are_not_cited(self):
        run = self.collect()
        items = run["documents"][index.INDEX]["discovery"]["observations"]
        items[0]["changes"] = items[1]["changes"]
        with self.assertRaisesRegex(ValueError, "inconsistent source feeds"):
            discover.find(lambda p: multi.response(run, p), index.ENTRY, items[0]["topic_id"])

    def test_missing_bytes_do_not_use_cache_and_recovery_is_a_repeat(self):
        saved = self.read(self.collect())
        path = self.paths.pop("x402")
        self.paths["signals_kr"].write_bytes(b"edited")
        run = self.collect()
        self.assertEqual(self.read(run), {"wiki_ko": saved["wiki_ko"]})
        self.assertEqual(run["receipts"]["x402"]["status"], "unavailable")
        self.assertEqual(run["receipts"]["signals_kr"]["status"], "quarantined")
        for key in ("x402", "signals_kr"):
            for field in ("changes", "relations", "href"):
                self.assertEqual(multi.response(run, saved[key][field])["status"], 404)
        self.paths["x402"] = path
        run = self.collect()
        self.assertEqual(run["receipts"]["x402"]["status"], "repeat")
        self.assertEqual(self.read(run)["x402"], saved["x402"])

    def test_review_before_open_and_cache_conflict(self):
        saved = self.read(self.collect())
        key = "wiki_ko"
        for field, new in [("license_url", multi.BY), ("attribution", ""),
                           ("terms_url", "https://:example@example.org/")]:
            altered = deepcopy(self.specs)
            altered[key]["terms"][field] = new
            self.pins[key] = digest(altered[key])
            self.assertEqual(self.collect(altered)["receipts"][key]["status"], "policy_hold")
        self.pins[key] = digest(self.specs[key])
        cache = self.cache / (saved[key]["reading"]["record_sha256"] + ".json")
        cache.write_bytes(b"conflict")
        run = self.collect()
        self.assertEqual(run["receipts"][key]["status"], "quarantined")
        self.assertEqual(cache.read_bytes(), b"conflict")
        self.assertEqual(len(self.read(run)), 2)

    def test_single_issue_citation_round_trip_in_a_collection(self):
        t = test_observation.ObservationTest()
        self.addCleanup(t.doCleanups)
        t.setUp()
        t.host.begin()
        original = discover.find(t.get, index.ENTRY, "Repairs")
        data = encode(t.record()).encode()
        src = original["source"]
        kind = "api_support"
        self.paths[kind] = self.root / "monthly"
        self.paths[kind].write_bytes(data)
        spec = {k: src[k] for k in ("file", "original", "sha256", "revision", "bytes")}
        spec.update(scope="private_replay", kind=kind, extract_sha256=sha(data),
                    record_sha256=original["reading"]["record_sha256"],
                    terms=dict(license="CC BY", access="Synthetic", checked_on="2026-12-28",
                               license_url="https://example.org/terms", terms_url="https://example.org/terms",
                               attribution=src["attribution"], changes="Selected"))
        self.specs[kind] = spec
        self.pins[kind] = digest(spec)
        run = self.collect()
        self.assertEqual(self.read(run)[kind], original)
        self.assertEqual(discover.verify(lambda p: multi.response(run, p), original), t.record())
        mixed = multi.collect(self.cache, self.specs, self.pins, self.paths,
                              context=dict(graph={}, outlook=dict(status="ready", sequence=1)))
        self.assertEqual(mixed["receipts"][kind]["status"], "quarantined")
        self.assertEqual(set(self.read(mixed)), set(self.specs) - {kind})
        spec["sha256"] = digest("different upstream data")
        self.pins[kind] = digest(spec)
        self.assertEqual(self.collect()["receipts"][kind]["status"], "quarantined")
