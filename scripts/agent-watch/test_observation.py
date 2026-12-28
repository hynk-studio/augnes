"""Separate HTML and JSON reads through the coordinator, with synthetic inputs."""
from copy import deepcopy
from html.parser import HTMLParser
import json
import unittest

import catalog
import channel
import coordinator
from model import digest
import observation
import test_channel


class Table(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.rows = []
        self.cell = False
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.rows.append([])
        if tag in ("td", "th"):
            self.cell = True
        if tag == "link" and dict(attrs).get("rel") == "alternate":
            self.alternate = dict(attrs)["href"]

    def handle_endtag(self, tag):
        if tag in ("td", "th"):
            self.cell = False

    def handle_data(self, text):
        if self.cell:
            self.rows[-1].append(text)


class ObservationTest(unittest.TestCase):
    def setUp(self):
        self.host = test_channel.ChannelTest()
        self.addCleanup(self.host.doCleanups)
        self.host.setUp()
        self.case = self.host.case
        self.item = self.host.item
        analysis = self.item["sources"]["example"]["releases"][0]["bulletin"]["analysis"]
        self.profile = dict(id=self.item["observation_id"], analysis_sha256=analysis, file="part.csv",
                            records=[1, 2], selector="Row by topic & month", excludes="Duplicates",
                            sampling="Sampled tickets", limits="No counts <available>.", recheck="Next file")
        self.case.bundle["context"].update(observation=self.profile, note="SECRET")

    def get(self, route=observation.CURRENT, method="GET"):
        return channel.response(*self.host.args, route, method)

    def record(self):
        return json.loads(self.get(observation.CURRENT + ".json")["body"])

    def test_opt_in_requires_the_reviewed_inputs(self):
        del self.case.bundle["context"]["observation"]
        self.host.begin()
        self.assertEqual(self.get("/agent-watch")["status"], 200)
        for suffix in ("", ".json"):
            self.assertEqual(self.get(observation.CURRENT + suffix)["status"], 404)

    def test_refuse_unbound_description(self):
        coordinator.initialize(self.host.db, dict(initial=self.case.inbox))
        self.case.accept()
        coordinator.activate(self.host.db, self.item, self.case.pin, anchor="demo")
        for change in (dict(id="api-support"), dict(analysis_sha256=digest("wrong")),
                       dict(file="other.csv"), dict(records=[1, 1]), dict(reviewer="SECRET"), dict(records=[True, 2])):
            self.case.bundle["context"]["observation"] = dict(self.profile, **change)
            with self.assertRaises(ValueError):
                self.host.advance()
        self.assertEqual(self.get()["status"], 503)

    def test_context_drift_suspends_only_the_related_view(self):
        from reading_room import render
        head = self.host.begin()
        record = self.record()
        pinned = observation.path(record)
        original = self.get(pinned)
        node, = self.case.graph["nodes"]
        url = catalog.PATHS["news"]
        self.assertIn("Different method", self.get(url)["body"])
        for nodes in ([dict(node, title="New title")], [], [node, node]):
            self.case.graph["nodes"] = nodes
            self.assertEqual(self.get(pinned), original)
            self.assertEqual(self.record(), record)
            for suffix in ("", ".json"):
                closed = self.get(url + suffix)
                self.assertEqual(closed["status"], 503)
                self.assertNotIn(node["url"], closed["body"])
                self.assertNotIn("Different method", closed["body"])
                self.assertEqual(self.get(url + suffix, "HEAD"), dict(closed, body=""))
            self.assertEqual(json.loads(closed["body"])["status"], "context_hold")
            state, pages = channel.read(*self.host.args)
            self.assertEqual(state, "available")
            self.assertNotIn("news", pages)
            self.assertNotIn('href="#news"', render(pages))
            for name in ("overview", "article", "evidence"):
                self.assertNotIn("news", pages[name]["links"])
                html = self.get(catalog.PATHS[name])
                self.assertEqual(html["status"], 200)
                self.assertNotIn(f'href="{url}"', html["body"])
        self.case.graph["nodes"] = [node, dict(node, id="other")]
        self.assertIn("Different method", self.get(url)["body"])
        self.case.graph["nodes"] = []
        self.case.issue("withdraw", [])
        self.host.advance(head)
        self.closed(pinned, 410)
        self.assertEqual(self.get(url)["status"], 410)

    def test_context_hold_does_not_relax_admission_or_legacy_reads(self):
        node, = self.case.graph["nodes"]
        self.case.graph["nodes"] = []
        with self.assertRaisesRegex(ValueError, "changed context record"):
            self.host.begin()
        self.assertEqual(self.get()["status"], 503)
        self.case.graph["nodes"] = [node]
        del self.case.bundle["context"]["observation"]
        self.host.advance()
        self.case.graph["nodes"] = []
        self.assertEqual(self.get("/agent-watch")["status"], 503)

    def test_display_rounds_once(self):
        values = observation._values(dict(published_bp=[202, 202], delta_bp=0),
                                     [9885, 9900], 2, "bp", "ratio")
        self.assertEqual(f'{values["within_pct"][0]:.3f}', "2.044")

    def test_parity_and_no_preview_or_review_material(self):
        self.host.begin()
        data = self.record()
        self.assertEqual(data["record_sha256"], digest({k: v for k, v in data.items() if k != "record_sha256"}))
        self.assertEqual(data["edition_sha256"], self.case.seal)
        self.assertEqual(data["id"], self.item["observation_id"])
        self.assertEqual(data["values"]["published_bp"], [2000, 1800])
        self.assertEqual(data["values"]["displayed_total_bp"], [10000, 6000])
        self.assertEqual(data["values"]["within_pct"], [20, 30])
        pinned = observation.path(data)
        self.assertIn(pinned, self.get("/agent-watch")["body"])
        for route in (observation.CURRENT, pinned):
            html, raw = self.get(route), self.get(route + ".json")
            self.assertEqual(json.loads(raw["body"]), data)
            self.assertEqual(html["alternate"], pinned + ".json")
            page = Table(html["body"])
            self.assertEqual(page.alternate, html["alternate"])
            self.assertEqual(page.rows, [
                ["Measure", "2023-01", "2023-02", "Δ (pp)"],
                ["Full sample", "20.00%", "18.00%", "−2.000"],
                ["Sum of 2 shares", "100.00%", "60.00%", "−40.00"],
                ["Within 2 topics", "20.000%", "30.000%", "+10.000"]])
            self.assertIn("No counts &lt;available&gt;.", html["body"])
            for suffix, result in (("", html), (".json", raw)):
                self.assertEqual((result["status"], result["cache"]), (200, "no-store"))
                self.assertEqual(self.get(route + suffix, "HEAD"), dict(result, body=""))
                self.assertEqual(self.get(route + suffix, "POST")["status"], 405)
                for secret in ("SECRET", "PRIVATE", "private_baseline", "intent_ids", "reviewer",
                               "alice", "bob", "A two-point decline.", "demo", "Orders", "claims"):
                    self.assertNotIn(secret, result["body"])

    def closed(self, pinned, status):
        for route in (observation.CURRENT, pinned):
            for suffix in ("", ".json"):
                r = self.get(route + suffix)
                self.assertEqual((r["status"], r["cache"]), (status, "no-store"))
                for term in ("20.000%", "Repairs", "published_bp", "part.csv", self.item["observation_id"]):
                    self.assertNotIn(term, r["body"])

    def test_no_substitution_after_correction_or_withdrawal(self):
        head = self.host.begin()
        old = self.record()
        path = observation.path(old)
        self.case.issue("correct", [dict(self.case.claim, statement="PRIVATE replacement text")])
        self.case.bundle["edition_sha"] = self.case.seal
        head = self.host.advance(head)
        new = self.record()
        self.assertEqual(old["values"], new["values"])
        self.assertNotEqual(new["record_sha256"], old["record_sha256"])
        self.assertEqual(new["revision"], 2)
        self.assertNotIn("PRIVATE", self.get()["body"])
        notice = self.get(path)
        self.assertEqual((notice["status"], notice["mime"], notice["cache"]), (404, "text/html", "no-store"))
        self.assertIn(f'href="{observation.CURRENT}"', notice["body"])
        self.assertEqual(self.get(path, "HEAD"), dict(notice, body=""))
        self.assertEqual(self.get(path + ".json")["body"], "")
        for record in (old, new):
            for secret in (record["record_sha256"], record["id"], "Repairs", "20.000%", "PRIVATE"):
                self.assertNotIn(secret, notice["body"])
        for stale in (path, path.replace(old["id"], "aw-" + "0" * 64), path + "?latest=1",
                      observation.path(new).replace(new["id"], "aw-" + "f" * 64)):
            for suffix in ("", ".json"):
                self.assertEqual(self.get(stale + suffix)["status"], 404)
        self.case.issue("withdraw", [])
        self.host.advance(head)
        self.closed(observation.path(new), 410)

    def test_next_gap_preserves_pin_but_peer_drift_closes_both_views(self):
        head = self.host.begin()
        saved = self.record()
        path = observation.path(saved)
        packet = dict(deepcopy(self.case.bundle["packet"]), revision="green", sequence=2,
                      verified_at="2023-04-05T00:00:00Z")
        self.case.graph["nodes"] = []
        result = channel.compare(self.host.db, test_channel.ISSUE, head, packet, digest(packet), "2023-03")
        self.assertEqual(result["next"]["status"], "hold")
        self.assertEqual(json.loads(self.get(path + ".json")["body"]), saved)
        packet.update(revision="amber", sequence=3)
        packet["rows"][-1]["value_bp"] += 1
        changed = channel.compare(self.host.db, test_channel.ISSUE, result["checkpoint"], packet, digest(packet))
        self.assertTrue(changed["reading_held"])
        self.closed(path, 503)
