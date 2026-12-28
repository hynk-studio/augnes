"""Offline UI and discovery share one authorized in-memory collection."""
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

import collection_reader as reader
import discover
from model import digest, encode
import multi_source
import test_multi_source
import test_observation


class ReaderTest(TestCase):
    def setUp(self):
        self.t = test_multi_source.CollectionTest()
        self.addCleanup(self.t.doCleanups)
        self.t.setUp()
        self.dest = self.t.root / "candidate.zip"

    def test_both_languages_resolve_the_same_fixed_records(self):
        run = self.t.collect()
        reader.write_bundle(run, self.dest)
        with self.assertRaises(FileExistsError):
            reader.write_bundle(run, self.dest)
        with ZipFile(self.dest) as z:
            self.assertEqual(len(z.namelist()), len(set(z.namelist())))
            get = lambda p: dict(status=200, body=z.read(p[1:]))
            for name, document in run["documents"].items():
                self.assertEqual(json.loads(z.read(name[1:])), document)
            for kind, cite in self.t.read(run).items():
                for ko in [False, True]:
                    actual = discover.find(get, "/" + reader.home(ko), cite["sample"]["topic_id"])
                    self.assertEqual(actual, cite)
                    fixed = discover.verify(get, actual)
                    html = z.read("agent-watch/editions/" + reader.filename(cite, ko)).decode()
                    self.assertIn(f'data-record="{fixed["record_sha256"]}"', html)
                    self.assertIn(f'href="{Path(cite["href"]).name}"', html)
                    self.assertIn(fixed["source"]["sha256"], html)
                    self.assertIn(fixed["source"]["extract_sha256"], html)
                    self.assertNotIn("<script", html)

    def test_selected_monthly_denominator_is_explicit_in_both_languages(self):
        host = test_observation.ObservationTest()
        self.addCleanup(host.doCleanups)
        host.setUp()
        host.host.begin()
        c = discover.find(host.get, "/public-entry.json", "Repairs")
        terms = dict(attribution="Example", changes="Selected", license="CC BY",
                     license_url="https://example.org/terms")
        for ko in (False, True):
            for basis in (0, 1):
                label = c["values"]["within_denominator"] if basis else c["sample"]["denominator"]
                html = reader.article(c, terms, ko, basis)
                self.assertIn(f'data-basis="{basis}"', html)
                self.assertIn(f' · {label}</p>', html)
                self.assertIn(reader.filename(c, not ko, basis), html)

    def test_partial_export_does_not_package_earlier_copies_or_unreviewed_sources(self):
        first = self.t.read(self.t.collect())
        del self.t.paths["wiki_ko"]
        self.t.specs["x402"]["terms"]["attribution"] = "DRAFT"
        run = self.t.collect()
        reader.write_bundle(run, self.dest)
        with ZipFile(self.dest) as z:
            all_text = "".join(z.read(name).decode() for name in z.namelist())
            self.assertNotIn("DRAFT", all_text)
            for key in ("wiki_ko", "x402"):
                self.assertNotIn(first[key]["reading"]["record_sha256"], all_text)
                self.assertIn(key, z.read(reader.home(False)).decode())

    def test_links_and_content_are_bounded(self):
        terms = self.t.specs["wiki_ko"]["terms"]
        terms["attribution"] = '<b title="private">Example</b>'
        self.t.pins["wiki_ko"] = digest(self.t.specs["wiki_ko"])
        run = self.t.collect()
        key = self.t.read(run)["wiki_ko"]["href"]
        reader.write_bundle(run, self.dest)
        with ZipFile(self.dest) as z:
            article = z.read(key[1:-5] + ".html").decode()
            self.assertIn("&lt;b", article)
            self.assertNotIn(terms["attribution"], article)
        second = self.dest.with_name("other.zip")
        run["documents"]["/internal"] = {"note": "unrelated"}
        with self.assertRaises(ValueError):
            reader.write_bundle(run, second)
        del run["documents"]["/internal"]
        run["documents"][key]["values"]["delta"] += 2
        with self.assertRaises(ValueError):
            reader.write_bundle(run, second)
        self.assertFalse(second.exists())

    def test_cli_empty_collection_has_no_record_or_cache_data(self):
        self.t.collect()
        reviews, pins = self.t.root / "review", self.t.root / "pins"
        reviews.write_text(encode(self.t.specs))
        pins.write_text(encode(self.t.pins))
        cmd = ["multi_source.py", str(self.t.cache), str(reviews), str(pins), "--bundle", str(self.dest)]
        with patch.object(sys, "argv", cmd), redirect_stdout(StringIO()) as out:
            self.assertEqual(multi_source.main(), 2)
            self.assertEqual(out.getvalue(), "")
        with ZipFile(self.dest) as z:
            self.assertEqual(set(z.namelist()), {"index.html", "index.ko.html", "public-entry.json",
                                                  "agent-watch.json"})
