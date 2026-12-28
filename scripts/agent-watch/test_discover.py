"""Exercise the consumer against relocated links and a synthetic coordinator reading."""
from copy import deepcopy
import unittest

import discover
from model import digest, encode
from relations import reading_pin
import test_observation


def doc(name, **data):
    return dict(schema=f"augnes.agent-watch.{name}.v1", publication=False, simulation=True, **data)


class DiscoveryTest(unittest.TestCase):
    def setUp(self):
        host = test_observation.ObservationTest()
        self.addCleanup(host.doCleanups)
        host.setUp()
        host.host.begin()
        self.record = record = host.record()
        self.item = dict(id=record["id"], record_sha256=record["record_sha256"], href="/pick",
                         topic_id=record["sample"]["topic_id"], label=record["sample"]["label"])
        self.links = dict(observations=[self.item], changes="/alerts", relations="/context")
        self.docs = {
            "/entry.json": doc("entry", agent_watch="/index"),
            "/page": '<link type="application/json" rel="alternate" href="/index">',
            "/index": doc("preview", discovery=self.links),
            "/pick": doc("locator", reading=reading_pin(record), href="/fixed/edition.json"),
            "/fixed/edition.json": record,
            "/alerts": doc("changes", state="available", record_sha256=record["record_sha256"],
                           events=[], next="not_requested")
        }
        self.reads = []

    def get(self, path):
        self.reads.append(path)
        data = self.docs[path]
        return dict(status=200, body=data if isinstance(data, str) else encode(data).encode())

    def test_relocated_links_and_saved_citation(self):
        citation = discover.find(self.get, "/page", "repairs")
        self.assertEqual(self.reads, ["/page", "/index", "/pick", "/fixed/edition.json"])
        self.assertEqual(citation, discover.find(self.get, "/entry.json", self.item["topic_id"]))
        self.assertEqual(citation["reading"], reading_pin(self.record))
        self.assertEqual(citation["values"]["published_bp"], [2000, 1800])
        self.reads.clear()
        self.assertEqual(discover.verify(self.get, citation), self.record)
        self.assertEqual(self.reads, ["/fixed/edition.json"])
        citation["values"]["published_bp"][0] += 1
        with self.assertRaisesRegex(ValueError, "changed citation"):
            discover.verify(self.get, citation)

    def test_alternate_sibling_stays_in_the_same_directory(self):
        page = self.docs["/page"]
        self.docs["/folder/index.json"] = self.docs["/index"]
        self.docs["/folder/page"] = page.replace('href="/index"', 'href="index.json"')
        self.assertEqual(discover.find(self.get, "/folder/page", "Repairs")["href"], "/fixed/edition.json")
        for invalid in ("../index.json", "index.json?x", "x%2f.json", "index", ""):
            self.docs["/folder/page"] = page.replace('href="/index"', f'href="{invalid}"')
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                discover.find(self.get, "/folder/page", "Repairs")

    def test_unique_local_links_and_topic(self):
        for path in ("https://example.org/x", "//other", "/a/../b", "/a/%2e", "/x?latest", "/x#y"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                discover.find(self.get, path, "Repairs")
        self.assertEqual(self.reads, [])
        self.docs["/page"] *= 2
        with self.assertRaises(ValueError):
            discover.find(self.get, "/page", "Repairs")
        self.links["observations"].append(dict(self.item, topic_id="r2"))
        for query in ("Repairs", "Unknown"):
            with self.assertRaises(ValueError):
                discover.find(self.get, "/entry.json", query)
        self.docs["/pick"]["href"] = "//other"
        with self.assertRaises(ValueError):
            discover.find(self.get, "/entry.json", self.item["topic_id"])
        self.assertNotIn("//other", self.reads)

    def test_no_guessing_if_the_directory_is_absent_or_ambiguous(self):
        self.docs["/index"] = doc("preview")
        with self.assertRaisesRegex(ValueError, "no observation directory"):
            discover.find(self.get, "/entry.json", "Repairs")
        self.docs["/entry.json"] = '{"agent_watch":"/first","agent_watch":"/second"}'
        with self.assertRaisesRegex(ValueError, "duplicate JSON key"):
            discover.find(self.get, "/entry.json", "Repairs")
        self.assertEqual(self.reads, ["/entry.json", "/index", "/entry.json"])

    def test_inconsistent_links_or_unreadable_record_never_fall_back(self):
        citation = discover.find(self.get, "/entry.json", "Repairs")
        for obj, key in ((self.item, "id"), (self.item, "label"),
                         (self.docs["/pick"]["reading"], "edition_sha256"),
                         (self.record["source"], "sha256")):
            original, obj[key] = obj[key], digest("other")
            with self.subTest(key=key), self.assertRaises(ValueError):
                discover.find(self.get, "/entry.json", self.item["topic_id"])
            obj[key] = original
        for status in (404, 410, 503):
            with self.assertRaises(ValueError):
                discover.verify(lambda p: dict(self.get(p), status=status), citation)
        self.record["revision"] += 1
        self.record.pop("record_sha256")
        self.record["record_sha256"] = digest(self.record)
        with self.assertRaises(ValueError):
            discover.verify(self.get, citation)

    def test_poll_does_not_rewrite_citation(self):
        citation = discover.find(self.get, "/entry.json", "Repairs")
        saved = deepcopy(citation)
        self.reads.clear()
        report = self.docs["/alerts"]
        report["events"] = [dict(kind="method_change", scope="relation", month=None)]
        self.assertFalse(discover.poll(self.get, citation)["replaced"])
        report["record_sha256"] = digest("other")
        self.assertTrue(discover.poll(self.get, citation)["replaced"])
        report.pop("record_sha256")
        for state in ("hold", "withdrawn"):
            report.update(state=state, events=[])
            self.assertEqual(discover.poll(self.get, citation), dict(report, replaced=False))
        self.assertEqual(self.reads, ["/alerts"] * 4)
        self.assertEqual(citation, saved)
