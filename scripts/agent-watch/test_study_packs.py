"""Synthetic field selections, independent of the private archive."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from model import encode
from study_packs import disclosures, read, resolve, studies
from watch_explore import render


class FieldTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.file = self.folder / "dev.json"
        point = dict(label="<test>", value="42", unit="%", detail="21/50", locator="p.1")
        group = dict(question="Question", base="50", note="Limits", title="Test",
                     windows=[dict(time="period", rows=[point], source=0)])
        raw = encode(dict(id="dev", headline="42%", title="Title", tag="Tag", credit="Credit",
                          period="date", groups=[group], sources=[dict(title="Test", url="https://example.org")]))
        self.file.write_bytes(raw.encode())
        digest = sha256(raw.encode()).hexdigest()
        self.ref = f"field1:dev:{digest}:0:0:0"
        pins = patch.dict("study_packs.PACKS", {"dev": ("Test", digest)})
        pins.start()
        self.addCleanup(pins.stop)

    def test_exact_row_and_source(self):
        r = resolve(self.folder, self.ref)
        self.assertEqual(r["observation"]["citation"], self.ref)
        self.assertEqual((r["source"]["title"], r["period"], r["population"]), ("Test", "period", "50"))

    def test_noncanonical_or_moved_references(self):
        for ref in (self.ref.replace("dev", "invalid"), self.ref.replace("field1", "aw1"),
                    self.ref + "0", self.ref[:-1] + "-1", self.ref[:-1] + "1",
                    self.ref.replace(":dev:", ":dev:0")):
            with self.subTest(ref=ref), self.assertRaises((ValueError, IndexError)):
                resolve(self.folder, ref)

    def test_missing_and_corrupt_are_isolated(self):
        (self.folder / "router.json").write_bytes(self.file.read_bytes())
        self.assertEqual([x["key"] for x in studies(self.folder) if x["study"]], ["dev"])
        self.file.write_bytes(self.file.read_bytes() + b" ")
        self.assertFalse(any(x["study"] for x in studies(self.folder)))
        with self.assertRaises(ValueError):
            resolve(self.folder, self.ref)

    def test_link_is_held(self):
        dest = self.file.rename(self.folder / "real.json")
        self.file.symlink_to(dest)
        with self.assertRaises(ValueError):
            read(self.folder, "dev")

    def test_opt_in_and_static_escape(self):
        base = dict(editions={}, unavailable=[], revisions=[])
        self.assertNotIn('href="#field"', render(base))
        selections = studies(self.folder)
        self.assertIn('href="#field"', render(dict(base, studies=selections)))
        html = "".join(disclosures(selections))
        self.assertIn(self.ref, html)
        self.assertIn("&lt;test&gt;", html)
        self.assertNotIn("<test>", html)
