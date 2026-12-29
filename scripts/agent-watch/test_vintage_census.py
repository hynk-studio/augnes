"""Synthetic national workbook. Dates use the BTOS reference and collection calendars."""
from pathlib import Path
import tempfile
import unittest
import zipfile

import vintage_census as census


def sheet(rows):
    xml = ["<worksheet><sheetData>"]
    for n, row in rows.items():
        xml.append(f'<row r="{n}">')
        for col, text in row.items():
            xml.append(f'<c r="{col}{n}" t="inlineStr"><is><t>{text}</t></is></c>')
        xml.append("</row>")
    return "".join(xml) + "</sheetData></worksheet>"


def fixture():
    rels, tabs, files = [], [], {}
    for n, title in census.SHEETS.items():
        tabs.append(f'<sheet name="{title}" r:id="rId{n}"/>')
        rels.append(f'<Relationship Type="{census.REL}/worksheet" Id="rId{n}" '
                    f'Target="/xl/worksheets/sheet{n}.xml"/>')
    files["workbook.xml"] = (f'<workbook xmlns:r="{census.REL}"><workbookPr/><sheets>'
                             + "".join(tabs) + "</sheets></workbook>")
    files["_rels/workbook.xml.rels"] = "<Relationships>" + "".join(rels) + "</Relationships>"
    times = [
        (202615, 46216, 46229, 46202, 46215, 46233),
        (202616, 46230, 46243, 46216, 46229, 46247),
        (202622, 46314, 46327, 46300, 46313, 46331),
        (202626, 46370, 46390, 46356, 46369, 46394),
        (202701, 46391, 46404, 46370, 46390, 46408),
        (202702, 46405, 46418, 46391, 46404, 46422),
    ]
    dates = {i: dict(zip("DEFGHI", vals)) for i, vals in enumerate(times, 2)}
    files["worksheets/sheet5.xml"] = sheet({1: census.DATES, **dates})
    for i, value in [(1, "42.1%"), (2, "0.34%")]:
        grid = {1: {**census.HEAD, **dict(zip("EFGHI", [r[0] for r in times]))}}
        for q, n in [("7", 16), ("8", 19)]:
            early = value if q == "7" else "."
            grid[n] = dict(A=q, B=census.QUESTIONS[q], C=1, D="Yes",
                           E=early, F=early, G=value, H=value, I=value)
        files[f"worksheets/sheet{i}.xml"] = sheet(grid)
    return files


class CensusTest(unittest.TestCase):
    def read(self, files):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "National.xlsx"
            with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as book:
                for name, data in files.items():
                    book.writestr("xl/" + name, data)
            return census.extract(path)

    def test_observed_windows_and_method_boundaries(self):
        rows = self.read(fixture())
        business = [r for r in rows if r.series == "us-business"]
        gen = [r for r in rows if r.series == "us-generative"]
        self.assertEqual((len(business), len(gen)), (5, 3))
        self.assertEqual(len({r.method for r in business[:3]}), 3)
        self.assertEqual(business[2].method, business[3].method)
        self.assertEqual((gen[0].value, gen[0].se), ("42.1", "0.34"))
        self.assertIn("G19", gen[0].location)
        self.assertEqual((gen[1].start, gen[1].end, gen[1].published, gen[1].coverage),
                         ("2026-11-30", "2026-12-13", "2027-01-07", "full"))
        self.assertEqual((gen[2].start, gen[2].end, gen[2].published, gen[2].coverage),
                         ("2026-12-14", "2027-01-03", "2027-01-21", "unknown"))

    def test_suppression_is_not_zero(self):
        files = fixture()
        for i, value in [(1, "42.1%"), (2, "0.34%")]:
            key = f"worksheets/sheet{i}.xml"
            files[key] = files[key].replace(value, ".", 1)
        files["worksheets/sheet1.xml"] = files["worksheets/sheet1.xml"].replace("42.1%", "0.0%", 1)
        rows = self.read(files)
        self.assertEqual(len(rows), 7)
        self.assertEqual((rows[0].start, rows[0].value), ("2026-07-13", "0.0"))

    def test_refuse_mismatched_identity_calendar_units_or_xml(self):
        for number, original, replacement in (
            (1, ">42.1%", ">42.1"), (2, ">0.34%", ">100.1%"), (2, ">0.34%", ">."),
            (1, "two weeks", "six months"), (2, ">Yes<", ">No<"), (2, ">202615<", ">202626<"),
            (1, 'r="F16"', 'r="E16"'), (1, "<is>", "<f>1</f><is>"),
            (5, ">46247<", ">46231<"), (5, ">46215<", ">46216<"),
            (5, ">46370<", ">46372<"), (5, ">202615<", ">202616<"),
        ):
            with self.subTest(change=(number, original, replacement)):
                files = fixture()
                key = f"worksheets/sheet{number}.xml"
                self.assertIn(original, files[key])
                files[key] = files[key].replace(original, replacement, 1)
                with self.assertRaises(ValueError):
                    self.read(files)

    def test_hold_new_instrument_and_oversize(self):
        files = fixture()
        for i in (1, 2):
            key = f"worksheets/sheet{i}.xml"
            files[key] = files[key].replace(">202701<", ">202702<")
        with self.assertRaisesRegex(ValueError, "questionnaire"):
            self.read(files)
        with self.assertRaisesRegex(ValueError, "layout"):
            self.read({**fixture(), "huge.xml": "x" * (2 * 1024**2 + 1)})
