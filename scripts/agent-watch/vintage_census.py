"""Read the reviewed national BTOS workbook. No Excel execution or link resolution."""
from datetime import date, timedelta
from decimal import Decimal
import re
from xml.etree import ElementTree as ET
import zipfile
import zlib

from model import check
from vintage_model import Point


SHEETS = {1: "Response Estimates", 2: "Response Standard Errors",
          5: "Collection and Reference Dates"}
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
HEAD = {"A": "Question ID", "B": "Question", "C": "Answer ID", "D": "Answer"}
DATES = {"D": "Smpdt", "E": "Collection Start", "F": "Col End", "G": "Reference Period Start",
         "H": "Ref End", "I": "Publication Date"}
# The current headers describe the whole table, including earlier wording.
# Treat a new question or new examples as a method review.
QUESTIONS = {
    "7": ("In the last two weeks, did this business use Super Intelligence or SI (formerly "
          "referred to as Artificial Intelligence or AI) in any of its business functions? "
          "(Examples of SI use include: SI-powered data analysis; generative SI for marketing, "
          "product design, or coding; virtual SI agents for customer service; SI-powered "
          "forecasting or pricing; SI-driven computer vision for quality control, etc.)"),
    "8": ("In the last two weeks, did this business’s employees use Generative Super Intelligence "
          "or SI (formerly referred to as Artificial Intelligence or AI) to assist in any "
          "work-related tasks? (Generative SI is a type of Super Intelligence that uses prompts "
          "or other inputs to create text, images, music, videos, or code. Some examples of "
          "Generative SI include ChatGPT, Gemini, Copilot, Claude, Grok, Dall E, MidJourney, "
          "and GitHub Copilot.)"),
}


def _xml(book, name):
    data = book.read("xl/" + name)
    check(b"<!" not in data and b"\x00" not in data, "unexpected BTOS XML declaration")
    return ET.fromstring(data)


def _table(sheet):
    grid = {}
    for row in sheet.find("{*}sheetData"):
        key = row.get("r", "")
        check(re.fullmatch("[1-9][0-9]{0,3}", key) and key not in grid, "invalid BTOS row")
        values = grid[key] = {}
        for cell in row.findall("{*}c"):
            match = re.fullmatch("([A-Z]{1,3})" + key, cell.get("r", ""))
            check(match and match[1] not in values and cell.find("{*}f") is None,
                  "invalid BTOS cell")
            kind = cell.get("t")
            check(kind in ("n", "inlineStr"), "unexpected BTOS cell type")
            field = "{*}v" if kind == "n" else "{*}is/{*}t"
            values[match[1]] = cell.findtext(field, "")
    return grid


def _tables(book):
    members = book.infolist()
    check(len(set(book.namelist())) == len(members) <= 64 and
          all(m.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)
              and m.file_size <= 2 * 1024**2 for m in members), "unexpected BTOS zip layout")
    workbook = _xml(book, "workbook.xml")
    check(workbook.find("{*}workbookPr").get("date1904", "0") in ("0", "false"),
          "unexpected BTOS calendar")
    tabs = workbook.findall("{*}sheets/{*}sheet")
    links = _xml(book, "_rels/workbook.xml.rels")
    for n, title in SHEETS.items():
        tab, = [t for t in tabs if t.get("name") == title]
        link, = [r for r in links if r.get("Id") == tab.attrib[f"{{{REL}}}id"]]
        name = f"worksheets/sheet{n}.xml"
        check(link.get("Target") == f"/xl/{name}" and link.get("Type") == REL + "/worksheet",
              "unexpected BTOS worksheet")
        yield _table(_xml(book, name))


def _percent(value):
    check(re.fullmatch(r"[0-9]{1,3}\.[0-9]{1,2}%", value) and Decimal(value[:-1]) <= 100,
          "invalid BTOS percentage")
    return value[:-1]


def _dates(sample, row):
    check(all(re.fullmatch("[0-9]{5}", row[k]) for k in "EFGHI"), "missing BTOS date")
    collected, closed, start, end, published = (
        date(1899, 12, 30) + timedelta(days=int(row[k])) for k in "EFGHI")
    year, week, weekday = collected.isocalendar()
    # National.xlsx dictionary: collection fortnight 26 absorbs ISO week 53.
    check(weekday == 1 and week % 2 == 1 and week <= 51 and sample == f"{year}{(week + 1) // 2:02}"
          and end + timedelta(days=1) == collected and closed < published,
          "inconsistent BTOS sample calendar")
    days = (end - start).days + 1
    check(days == (21 if sample == "202701" else 14) and
          (closed - collected).days == (20 if sample == "202626" else 13), "invalid BTOS duration")
    return start.isoformat(), end.isoformat(), published.isoformat(), days


def _points(estimate, error, calendar):
    check(estimate["1"] == error["1"] and HEAD.items() <= estimate["1"].items()
          and DATES.items() <= calendar["1"].items(), "BTOS headers changed")
    dates = {}
    for row in calendar.values():
        code = row.get("D", "")
        if re.fullmatch("[0-9]{6}", code):
            check(code not in dates, "duplicate BTOS calendar period")
            dates[code] = row
    columns = {k: s for k, s in estimate["1"].items() if k not in HEAD}
    check(len(columns) == len(set(columns.values())) and set(columns.values()) <= dates.keys(),
          "unmatched BTOS sample")
    for q, series, label, first in (
        ("7", "us-business", "Businesses using AI or SI in any business function", "202524"),
        ("8", "us-generative", "Businesses with employees using generative SI at work", "202622"),
    ):
        numbers = []
        for table in (estimate, error):
            number, = [i for i, row in table.items() if row.get("A") == q and row.get("C") == "1"]
            numbers.append(number)
            row = table[number]
            check(row.keys() == table["1"].keys() and
                  [row[k] for k in "ABCD"] == [q, QUESTIONS[q], "1", "Yes"], "BTOS question changed")
        check(numbers[0] == numbers[1], "BTOS question rows differ")
        for col, sample in columns.items():
            value, se = estimate[number][col], error[number][col]
            if value == se == ".":
                continue
            check(first <= sample < "202702", "review BTOS questionnaire for this period")
            start, end, published, days = _dates(sample, dates[sample])
            panel = "sample4" if sample < "202616" else "sample5"
            wording = "ai" if sample < "202622" else "si"
            yield Point(series, label, start, end, _percent(value), "US employer businesses in BTOS",
                        f"btos-q{q}-{panel}-{wording}-{days}d",
                        f"Response Estimates!{col}{number} (BTOS {sample})",
                        coverage="full" if days == 14 else "unknown", published=published,
                        se=_percent(se))


def extract(path):
    """Preserve the actual reference period, sampling break, publication date and SE."""
    check(path.stat().st_size <= 2 * 1024**2, "oversized BTOS workbook")
    try:
        with zipfile.ZipFile(path) as book:
            points = list(_points(*_tables(book)))
    except (AttributeError, LookupError, TypeError, RuntimeError, ET.ParseError,
            zipfile.BadZipFile, zlib.error, EOFError) as exc:
        raise ValueError("invalid BTOS workbook") from exc
    check(points, "no published BTOS observations")
    return sorted(points, key=lambda p: (p.start, p.series))
