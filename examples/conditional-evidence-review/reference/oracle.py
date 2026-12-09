"""Read the frozen Palmer source and case bundle. Compute exact independent controls."""

import argparse
import csv
import hashlib
import io
import json
import re
from collections import Counter
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path


HERE = Path(__file__).resolve().parent
DEFAULT_SOURCE = HERE.parents[2] / "apps/web_planning/src"
CSV_HASH = "f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93"
BASIS_HASH = "7fcf725fcd6d75107030dc68ab3457cb0d4475846586acd13d48d79b28ecca97"
HEADER = (
    "species", "island", "bill_length_mm", "bill_depth_mm",
    "flipper_length_mm", "body_mass_g", "sex", "year",
)
SPECIES = ("Adelie", "Chinstrap", "Gentoo")
SEXES = ("female", "male")
YEARS = ("2007", "2008", "2009")
POOLED = ("all-birds", "recorded-sex")
GROUPS = tuple(species.lower() + "-" + sex for species in SPECIES for sex in SEXES)
IDS = POOLED + GROUPS
CLAIMS = ("pooled-trend", "within-group-trend")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def frozen_text(path, digest):
    data = path.read_bytes()
    require(hashlib.sha256(data).hexdigest() == digest, "Wrong pinned input: " + path.name)
    return data.decode("utf-8")


def parse_csv(text):
    reader = csv.DictReader(io.StringIO(text, newline=""))
    require(tuple(reader.fieldnames or ()) == HEADER, "Wrong CSV header")
    rows = list(reader)
    for row in rows:
        require(None not in row and None not in row.values(), "Wrong number of CSV columns")
        require(row["species"] in SPECIES, "Unknown species")
        require(row["sex"] in (*SEXES, "NA"), "Unknown sex code")
        require(row["year"] in YEARS, "Unknown source year")
    return rows


def make_projection(rows, year):
    require(year is None or year in YEARS, "Unknown scope")
    projections = {identifier: Counter() for identifier in IDS}
    for row in rows:
        if year is not None and row["year"] != year:
            continue
        depth, mass = row["bill_depth_mm"], row["body_mass_g"]
        if depth in ("", "NA") or mass in ("", "NA"):
            continue
        pair = Fraction(depth), Fraction(mass)
        projections["all-birds"][pair] += 1
        if row["sex"] in SEXES:
            projections["recorded-sex"][pair] += 1
            projections[row["species"].lower() + "-" + row["sex"]][pair] += 1
    known_from_groups = Counter()
    for identifier in GROUPS:
        known_from_groups.update(projections[identifier])
    require(known_from_groups == projections["recorded-sex"], "Recorded-sex union mismatch")
    require(projections["recorded-sex"] <= projections["all-birds"], "Pooled membership mismatch")
    return projections


def two_places(value):
    """Round a rational to nearest 0.01, with ties away from zero and neutral zero."""
    scaled = abs(value) * 100
    cents, remainder = divmod(scaled.numerator, scaled.denominator)
    cents += 2 * remainder >= scaled.denominator
    prefix = "-" if value < 0 and cents else ""
    return f"{prefix}{cents // 100}.{cents % 100:02d}"


def sign(value):
    if value is None:
        return "unestimable"
    if value == 0:
        return "zero"
    return "positive" if value > 0 else "negative"


def fit(identifier, pairs):
    n = pairs.total()
    slope = None
    reason = None
    if n < 2:
        reason = "no_complete_pairs" if n == 0 else "one_complete_pair"
    else:
        sum_x = sum(k * x for (x, _), k in pairs.items())
        sum_y = sum(k * y for (_, y), k in pairs.items())
        avg_x, avg_y = sum_x / n, sum_y / n
        centered_xx = sum(k * (x - avg_x) ** 2 for (x, _), k in pairs.items())
        if centered_xx == 0:
            reason = "constant_depth"
        else:
            centered_xy = sum(k * (x - avg_x) * (y - avg_y) for (x, y), k in pairs.items())
            slope = centered_xy / centered_xx

        # Check the centered calculation against the normal equations without division
        # by a mean. Every value in both calculations remains an exact rational.
        sum_xx = sum(k * x * x for (x, _), k in pairs.items())
        sum_xy = sum(k * x * y for (x, y), k in pairs.items())
        denominator = n * sum_xx - sum_x * sum_x
        numerator = n * sum_xy - sum_x * sum_y
        require(
            (denominator == 0 and slope is None)
            or (denominator > 0 and slope is not None and slope * denominator == numerator),
            "OLS identity failed at " + identifier,
        )
    return {
        "id": identifier,
        "n": n,
        "slope_exact": str(slope) if slope is not None else None,
        "slope_2dp": two_places(slope) if slope is not None else None,
        "sign": sign(slope),
        "unestimable_reason": reason,
    }


def universal_support(signs, target):
    # A known counterexample refutes a universal statement even if another fit is absent.
    if any(value not in (target, "unestimable") for value in signs):
        return "contradicted"
    if "unestimable" in signs:
        return "undetermined"
    return "supported"


def claim_state(by_id, identifiers, published_target):
    signs = {identifier: by_id[identifier]["sign"] for identifier in identifiers}
    distinct = set(signs.values())
    if len(distinct) == 1:
        direction = next(iter(distinct))
    elif "unestimable" in distinct:
        direction = "incomplete"
    else:
        direction = "mixed"
    opposite = "negative" if published_target == "positive" else "positive"
    if direction == published_target:
        review = "published_direction"
    elif direction == opposite:
        review = "opposite_direction"
    else:
        review = "withhold_common_direction"
    return {
        "signs": signs,
        "common_direction": direction,
        "published_support": universal_support(signs.values(), published_target),
        "draft_support": universal_support(signs.values(), "negative"),
        "review": review,
    }


@dataclass
class Snapshot:
    projection: dict
    record: dict


def snapshot(rows, year):
    projection = make_projection(rows, year)
    fits = [fit(identifier, projection[identifier]) for identifier in IDS]
    by_id = {row["id"]: row for row in fits}
    return Snapshot(projection, {
        "scope": year,
        "rows": fits,
        "claims": {
            "pooled-trend": claim_state(by_id, POOLED, "negative"),
            "within-group-trend": claim_state(by_id, GROUPS, "positive"),
        },
    })


def compare(id_, before, after):
    transitions = [
        (prev["id"], prev, new)
        for prev, new in zip(before.record["rows"], after.record["rows"], strict=True)
    ]

    def changed(fields):
        return [
            identifier for identifier, prev, new in transitions
            if any(prev[field] != new[field] for field in fields)
        ]

    deltas = {}
    for identifier in IDS:
        old, new = before.projection[identifier], after.projection[identifier]
        if new != old:
            deltas[identifier] = {
                "added_pair_uses": (new - old).total(),
                "removed_pair_uses": (old - new).total(),
            }

    prior, next_ = before.record["claims"], after.record["claims"]
    return {
        "id": id_,
        "before": before.record,
        "after": after.record,
        "projection_changed": list(deltas),
        "projection_deltas": deltas,
        "result_changed": changed(("n", "slope_exact")),
        "sample_count_changed": changed(("n",)),
        "slope_changed": changed(("slope_exact",)),
        "displayed_result_changed": changed(("n", "slope_2dp")),
        "claim_sign_evidence_changed": [
            name for name in CLAIMS if prior[name]["signs"] != next_[name]["signs"]
        ],
        "claim_published_support_changed": [
            name for name in CLAIMS if prior[name]["published_support"] != next_[name]["published_support"]
        ],
        "claim_draft_support_changed": [
            name for name in CLAIMS if prior[name]["draft_support"] != next_[name]["draft_support"]
        ],
        "claim_review_changed": [
            name for name in CLAIMS if prior[name]["review"] != next_[name]["review"]
        ],
        "withheld_after": [
            name for name in CLAIMS if next_[name]["review"] == "withhold_common_direction"
        ],
    }


def check_baseline(snap, basis):
    published = basis.split("const measured = [", 1)[1].split("];", 1)[0]
    measurements = re.findall(r"\['([a-z-]+)','[^']+',(\d+),(-?\d+(?:\.\d+)?)\]", published)
    expected = [(identifier, int(n), Fraction(slope)) for identifier, n, slope in measurements]
    observed = [(r["id"], r["n"], Fraction(r["slope_2dp"])) for r in snap.record["rows"]]
    require(len(expected) == 8 and observed == expected, "Original fit counts or two-place slopes differ")
    require(
        f"export const sourceHash = '{CSV_HASH}';" in basis,
        "Published basis does not identify the frozen CSV",
    )


def check_design(records):
    """Verify the advertised interventions actually span distinct behaviors on this edition."""
    results = {c["id"]: c for c in records}

    def c(id_):
        return results[id_]

    for id_ in ("p01", "p02", "p05", "p08", "p18", "p31", "p32"):
        require(not c(id_)["projection_changed"], "Supposedly invariant input projection changed in " + id_)
    for id_ in ("p03", "p04", "p12", "p13"):
        require(len(c(id_)["sample_count_changed"]) == 3, "Incomplete or duplicate row coverage in " + id_)
    require(c("p06")["sample_count_changed"] == ["all-birds"], "Restored unsexed observation coverage")
    require(
        "all-birds" not in c("p07")["projection_changed"] and "recorded-sex" in c("p07")["projection_changed"],
        "Sex-change intervention coverage",
    )
    require(c("p09")["projection_changed"] and not c("p09")["result_changed"], "Cancellation coverage")
    require(
        all(x in c("p10")["projection_changed"] and x not in c("p10")["result_changed"] for x in POOLED)
        and c("p10")["result_changed"],
        "Across-group cancellation coverage",
    )
    require(not set(c("p11")["projection_changed"]) & set(POOLED), "Across-group permutation coverage")
    require(len(c("p14")["sample_count_changed"]) == 8 and not c("p14")["slope_changed"], "Multiplicity coverage")
    require(all(c(id_)["projection_changed"] for id_ in ("p15", "p16", "p17", "p19")), "Period coverage")

    def rows(id_):
        return c(id_)["after"]["rows"]

    for id_, reason in (("p20", "constant_depth"), ("p21", "one_complete_pair")):
        require(any(r["unestimable_reason"] == reason for r in rows(id_)), "Undefined fit coverage in " + id_)
    require(all(r["n"] == 0 and r["slope_exact"] is None for r in rows("p22")), "Empty scope coverage")
    require(any(r["sign"] == "zero" and r["slope_exact"] == "0" for r in rows("p23")), "Zero fit coverage")
    require(
        any(r["sign"] == "negative" for r in rows("p24")[2:])
        and any(r["sign"] == "positive" for r in rows("p24")[2:]), "Mixed-group coverage",
    )
    require(
        c("p25")["after"]["claims"]["pooled-trend"]["review"] == "opposite_direction"
        and c("p26")["after"]["claims"]["within-group-trend"]["review"] == "opposite_direction",
        "Empirical sign reversal coverage",
    )
    orientations = [tuple(r["sign"] for r in rows(id_)[:2]) for id_ in ("p27", "p28")]
    require(set(orientations) == {("positive", "negative"), ("negative", "positive")}, "Mixed pooled orientations")
    require(c("p29")["slope_changed"] and not c("p29")["displayed_result_changed"], "Sub-display change coverage")
    require(
        any(r["sign"] == "positive" and r["slope_2dp"] == "0.00" for r in rows("p30")[2:]),
        "Signed sub-display fit coverage",
    )
    require(
        rows("p33")[0]["slope_exact"] is not None and all(r["n"] == 0 for r in rows("p33")[1:]),
        "Unknown-sex-only scope coverage",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--cases", type=Path, default=HERE / "cases.json")
    parser.add_argument("--output", type=Path, default=HERE / "expected.json")
    parser.add_argument("--check", action="store_true", help="Recalculate and compare the existing expected bytes")
    args = parser.parse_args()
    raw = frozen_text(args.source_dir / "agentic-review-data.csv.txt", CSV_HASH)
    basis = frozen_text(args.source_dir / "palmer-review-basis.mjs", BASIS_HASH)
    original = parse_csv(raw)
    baseline = {year: snapshot(original, year) for year in (None, *YEARS)}
    check_baseline(baseline[None], basis)
    cases = json.loads(args.cases.read_bytes())
    require(isinstance(cases, list) and cases, "Missing cases")
    require(len({case["id"] for case in cases}) == len(cases), "Duplicate case identifiers")
    expected = []
    for case in cases:
        require(set(case) == {"id", "before_year", "after_year", "after_csv"}, "Wrong case fields")
        before = baseline[case["before_year"]]
        year = case["after_year"]
        after = baseline[year] if case["after_csv"] == raw else snapshot(parse_csv(case["after_csv"]), year)
        expected.append(compare(case["id"], before, after))
    check_design(expected)
    serialized = (json.dumps(expected, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if args.check:
        require(args.output.read_bytes() == serialized, "Expected output differs from this reconstruction")
        print(f"Verified {len(expected)} control cases, eight fits per side, source edition, OLS identities, and fixture coverage.")
    else:
        args.output.write_bytes(serialized)
        print(f"Wrote {len(expected)} exact control records.")


if __name__ == "__main__":
    main()
