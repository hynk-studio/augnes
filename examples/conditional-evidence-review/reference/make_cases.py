"""Deterministic interventions on the two-file Palmer control source; no candidate imports."""

import argparse
import csv
import hashlib
import io
import json
from fractions import Fraction
from itertools import combinations
from pathlib import Path


HERE = Path(__file__).resolve().parent
DEFAULT_CSV = HERE.parents[2] / "apps/web_planning/src/agentic-review-data.csv.txt"
SOURCE_SHA = "f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93"
X = "bill_depth_mm"
Y = "body_mass_g"
SPECIES = ("Adelie", "Chinstrap", "Gentoo")
SEXES = ("female", "male")


def valid_pair(row):
    return row[X] != "NA" and row[Y] != "NA"


def known(row):
    return valid_pair(row) and row["sex"] in SEXES


def first(rows, predicate):
    return next(row for row in rows if predicate(row))


def known_group(rows, species, sex, year=None):
    return [
        row for row in rows
        if known(row) and row["species"] == species and row["sex"] == sex
        and (year is None or row["year"] == year)
    ]


def export_csv(header, rows):
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=header, lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return buffer.getvalue()


def swap_pair(left, right):
    for field in (X, Y):
        left[field], right[field] = right[field], left[field]


def mass_permutation(rows, decreasing):
    ordered = sorted(rows, key=lambda row: Fraction(row[X]))
    masses = sorted((row[Y] for row in rows), key=Fraction, reverse=decreasing)
    for row, mass in zip(ordered, masses, strict=True):
        row[Y] = mass


def make_cases(source_text):
    reader = csv.DictReader(io.StringIO(source_text, newline=""))
    original = list(reader)
    header = reader.fieldnames
    cases = []

    def fresh():
        return [row.copy() for row in original]

    def add(id_, before, after, rows=None):
        cases.append({
            "id": id_, "before_year": before, "after_year": after,
            "after_csv": source_text if rows is None else export_csv(header, rows),
        })

    add("p01", None, None)
    add("p02", "2008", "2008", reversed(original))

    rows = fresh()
    known_group(rows, "Adelie", "female", "2007")[0][X] = "NA"
    add("p03", "2007", "2007", rows)

    rows = fresh()
    known_group(rows, "Gentoo", "male", "2009")[0][Y] = "NA"
    add("p04", "2009", "2009", rows)

    rows = fresh()
    incomplete = [row for row in rows if row[X] == "NA" and row[Y] == "NA"]
    incomplete[0][X] = "18.3"
    incomplete[0]["sex"] = "female"
    incomplete[1][Y] = "4500"
    incomplete[1]["sex"] = "male"
    add("p05", None, None, rows)

    rows = fresh()
    missing = first(rows, lambda r: r[X] == "NA" and r[Y] == "NA" and r["sex"] == "NA")
    missing[X], missing[Y] = "17.3", "3975"
    add("p06", None, None, rows)

    rows = fresh()
    known_group(rows, "Chinstrap", "female")[0]["sex"] = "NA"
    first(rows, lambda r: valid_pair(r) and r["sex"] == "NA" and r["species"] == "Adelie")["sex"] = "male"
    add("p07", None, None, rows)

    rows = fresh()
    group = known_group(rows, "Gentoo", "female", "2008")
    left, right = next((a, b) for a, b in combinations(group, 2) if a[X] != b[X] and a[Y] != b[Y])
    swap_pair(left, right)
    add("p08", "2008", "2008", rows)

    for id_, within_same_group in (("p09", True), ("p10", False)):
        rows = fresh()
        eligible = [r for r in rows if known(r)]
        for left, right in combinations(eligible, 2):
            same_group = (left["species"], left["sex"]) == (right["species"], right["sex"])
            if left[X] == right[X] and same_group == within_same_group and left[Y] != right[Y]:
                # A shift by 1 g cannot swap the original masses on this edition's grid.
                left[Y], right[Y] = str(int(left[Y]) + 1), str(int(right[Y]) - 1)
                break
        else:
            raise ValueError("Expected matched depths for " + id_)
        add(id_, None, None, rows)

    rows = fresh()
    swap_pair(known_group(rows, "Gentoo", "male")[0], known_group(rows, "Adelie", "female")[0])
    add("p11", None, None, rows)

    rows = fresh()
    item = known_group(rows, "Chinstrap", "male", "2009")[0]
    rows.extend((item.copy(), item.copy()))
    add("p12", "2009", "2009", rows)

    rows = fresh()
    rows.remove(known_group(rows, "Gentoo", "female", "2007")[0])
    add("p13", None, None, rows)
    add("p14", None, None, original + original)

    add("p15", "2007", "2009")
    add("p16", None, "2008")

    rows = fresh()
    known_group(rows, "Chinstrap", "male", "2009")[0][Y] = "4200"
    add("p17", "2008", None, rows)

    rows = fresh()
    rows.remove(known_group(rows, "Chinstrap", "female", "2009")[0])
    rows.append(known_group(rows, "Adelie", "male", "2008")[0].copy())
    add("p18", "2007", "2007", rows)

    rows = fresh()
    known_group(rows, "Adelie", "female", "2008")[0]["year"] = "2009"
    known_group(rows, "Gentoo", "male", "2007")[0]["year"] = "2008"
    add("p19", "2008", "2008", rows)

    rows = fresh()
    for row in known_group(rows, "Chinstrap", "female", "2008"):
        row[X] = "18.0"
    add("p20", "2008", "2008", rows)

    rows = fresh()
    for row in known_group(rows, "Adelie", "male", "2007")[1:]:
        row[Y] = "NA"
    add("p21", "2007", "2007", rows)

    add("p22", "2009", "2009", [r for r in original if r["year"] != "2009"])

    rows = fresh()
    for row in known_group(rows, "Gentoo", "male", "2009"):
        row[Y] = "5100"
    add("p23", "2009", "2009", rows)

    rows = fresh()
    mass_permutation(known_group(rows, "Adelie", "female"), decreasing=True)
    add("p24", None, None, rows)

    rows = fresh()
    mass_permutation([row for row in rows if valid_pair(row)], decreasing=False)
    add("p25", None, None, rows)

    rows = fresh()
    for species in SPECIES:
        for sex in SEXES:
            mass_permutation(known_group(rows, species, sex), decreasing=True)
    add("p26", None, None, rows)

    for id_, known_increasing in (("p27", False), ("p28", True)):
        rows = []
        for species in SPECIES:
            for sex in SEXES:
                template = known_group(original, species, sex, "2007")[0]
                masses = ("4350", "4400") if known_increasing else ("4400", "4350")
                for depth, mass in zip(("16", "18"), masses, strict=True):
                    rows.append(dict(template, bill_depth_mm=depth, body_mass_g=mass))
        template = first(original, lambda r: valid_pair(r) and r["year"] == "2007" and r["sex"] == "NA")
        masses = ("5500", "3000") if known_increasing else ("3000", "5500")
        for depth, mass in zip(("14", "20"), masses, strict=True):
            rows.append(dict(template, bill_depth_mm=depth, body_mass_g=mass))
        add(id_, "2007", "2007", rows)

    rows = fresh()
    included = [r for r in rows if valid_pair(r)]
    mean_x = sum(Fraction(r[X]) for r in included) / len(included)
    closest_unsexed = min(
        (r for r in included if r["sex"] == "NA" and Fraction(r[X]) != mean_x),
        key=lambda r: abs(Fraction(r[X]) - mean_x),
    )
    closest_unsexed[Y] = str(int(closest_unsexed[Y]) + 1)
    add("p29", None, None, rows)

    rows = fresh()
    group = known_group(rows, "Adelie", "female")
    mean_x = sum(Fraction(r[X]) for r in group) / len(group)
    mass = str(round(sum(int(r[Y]) for r in group) / (25 * len(group))) * 25)
    for row in group:
        row[Y] = mass
    closest_above = min((r for r in group if Fraction(r[X]) > mean_x), key=lambda r: Fraction(r[X]) - mean_x)
    closest_above[Y] = str(int(mass) + 1)
    add("p30", None, None, rows)

    rows = fresh()
    row = known_group(rows, "Adelie", "male", "2008")[0]
    row["bill_length_mm"], row["flipper_length_mm"] = "40.7", "197"
    row["island"] = "Dream" if row["island"] == "Biscoe" else "Biscoe"
    add("p31", "2008", "2008", rows)

    rows = fresh()
    for row in rows:
        if valid_pair(row):
            depth, dot, frac = row[X].partition(".")
            row[X] = depth + "." + (frac if dot else "") + "00"
            row[Y] += ".00"
    add("p32", None, None, rows)

    add("p33", None, "2007", [r for r in original if r["sex"] == "NA"])
    return cases


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=DEFAULT_CSV)
    parser.add_argument("--output", type=Path, default=HERE / "cases.json")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    raw = args.csv.read_bytes()
    if hashlib.sha256(raw).hexdigest() != SOURCE_SHA:
        raise SystemExit("Unexpected source CSV edition")
    cases = make_cases(raw.decode("utf-8"))
    serialized = (json.dumps(cases, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if args.check:
        if args.output.read_bytes() != serialized:
            raise SystemExit("Case bundle differs from the deterministic source reconstruction")
        print(f"Verified {len(cases)} reproducible case inputs.")
    else:
        args.output.write_bytes(serialized)
        print(f"Wrote {len(cases)} case inputs.")


if __name__ == "__main__":
    main()
