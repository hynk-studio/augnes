"""Read-only Palmer research trial. All returned observations belong to the selected input."""

import csv
import hashlib
import io
import json
import math
from collections import Counter
from decimal import Decimal
from fractions import Fraction
from functools import lru_cache
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
PUBLIC_CSV = ROOT / "apps/web_planning/src/agentic-review-data.csv.txt"
SOURCE_SHA = "f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93"
METHOD = "palmer-ols.v1"
HEADER = "species,island,bill_length_mm,bill_depth_mm,flipper_length_mm,body_mass_g,sex,year".split(",")
SPECIES = ("Adelie", "Chinstrap", "Gentoo")
SEXES = ("female", "male")
POOLED = ("all-birds", "recorded-sex")
WITHIN = tuple(f"{s.lower()}-{sex}" for s in SPECIES for sex in SEXES)
GROUPS = POOLED + WITHIN


def published_bytes():
    raw = PUBLIC_CSV.read_bytes()
    if hashlib.sha256(raw).hexdigest() != SOURCE_SHA:
        raise ValueError("The source does not match the published Palmer edition.")
    return raw


@lru_cache(maxsize=2048)
def measurement(text):
    # Decimal strings in the research CSV represent exact quantities in mm and g.
    return Fraction(Decimal(text))


def project(raw, year):
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8"), newline=""), strict=True)
    if reader.fieldnames != HEADER:
        raise ValueError("Unknown columns or units for this method.")
    groups = {key: [] for key in GROUPS}
    for row in reader:
        if None in row or None in row.values():
            raise ValueError("Incomplete CSV record.")
        if year is not None and row["year"] != year:
            continue
        if "NA" in (row["bill_depth_mm"], row["body_mass_g"]):
            continue
        pair = (measurement(row["bill_depth_mm"]), measurement(row["body_mass_g"]))
        groups["all-birds"].append(pair)
        if row["sex"] == "NA":
            continue
        if row["species"] not in SPECIES or row["sex"] not in SEXES:
            raise ValueError("The sample includes a group outside the six published groups.")
        groups["recorded-sex"].append(pair)
        groups[f'{row["species"].lower()}-{row["sex"]}'].append(pair)
    return groups


def fit(pairs):
    """OLS with an intercept. Use exact integer sums after common-denominator scaling."""
    n = len(pairs)
    if n < 2:
        return n, None
    x_scale = math.lcm(*(x.denominator for x, _ in pairs))
    y_scale = math.lcm(*(y.denominator for _, y in pairs))
    sx = sy = xx = xy = 0
    for x, y in pairs:
        xi = x.numerator * (x_scale // x.denominator)
        yi = y.numerator * (y_scale // y.denominator)
        sx += xi
        sy += yi
        xx += xi * xi
        xy += xi * yi
    spread = n * xx - sx * sx
    slope = Fraction(x_scale * (n * xy - sx * sy), y_scale * spread) if spread else None
    return n, slope


def same_inputs(left, right):
    return left == right or (len(left) == len(right) and Counter(left) == Counter(right))


def claim_status(fits, keys, direction):
    slopes = [fits[key][1] for key in keys]
    if any(slope is not None and direction * slope <= 0 for slope in slopes):
        return "counterexample"
    if any(slope is None for slope in slopes):
        return "undetermined"
    return "supported"


def summarize_claims(fits):
    # These are the saved reviewed sentences: the second is the proposed positive revision.
    return {
        "pooled-trend": claim_status(fits, POOLED, -1),
        "within-group-trend": claim_status(fits, WITHIN, 1),
    }


class ReviewedSample:
    def __init__(self, raw, year=None):
        self.groups = project(raw, year)
        self.fits = {key: fit(pairs) for key, pairs in self.groups.items()}
        self.sha256 = hashlib.sha256(raw).hexdigest()
        self.year = year

    def compare(self, raw, year=None, method=METHOD):
        if method != METHOD:
            raise ValueError("The method changed. Establish the new calculation before reusing fits.")
        current = project(raw, year)
        digest = hashlib.sha256(raw).hexdigest()
        recheck = [key for key in GROUPS if not same_inputs(self.groups[key], current[key])]
        fits = self.fits.copy()
        for key in recheck:
            fits[key] = fit(current[key])
        statuses = summarize_claims(fits)
        claims = []
        for claim, keys, sign in (("pooled-trend", POOLED, -1), ("within-group-trend", WITHIN, 1)):
            missing = [key for key in keys if fits[key][1] is None]
            contrary = [key for key in keys if fits[key][1] is not None and sign * fits[key][1] <= 0]
            if contrary:
                observations = [f"{key} ({float(fits[key][1]):.2f} g/mm, n={fits[key][0]})" for key in contrary]
                reason = "Opposite or zero slope in " + ", ".join(observations) + "."
            elif missing:
                reason = "Insufficient variation or observations in " + ", ".join(missing) + "."
            else:
                direction = "negative" if sign < 0 else "positive"
                reason = f"All {len(keys)} cited fits have a {direction} slope in this sample."
            affected = [key for key in keys if key in recheck]
            action = "recheck" if affected else "carry"
            if year != self.year:
                action = "review_scope"
            claims.append({"id": claim, "status": statuses[claim], "reason": reason,
                           "action": action, "changed_evidence": affected})
        same_basis = digest == self.sha256 and year == self.year
        return fits, {
            "year": year, "target_sha256": digest,
            "carry": [key for key in GROUPS if key not in recheck], "recheck": recheck,
            "claims": claims,
            "reason": "The source and survey scope match the reviewed basis." if same_basis else
                      "This is a separate comparison for the selected scope and edition. "
                      "Only fits with the same measured pairs and multiplicities carry over.",
        }


def workbench_views():
    raw = published_bytes()
    basis = ReviewedSample(raw)
    views = []
    for year in (None, "2007", "2008", "2009"):
        view = basis.compare(raw, year)[1]
        views.append({**view, "key": year or "all", "label": year or "All survey years"})
    # Deliberate counterfactual on the first record, shown as a separate edition.
    original = b"Adelie,Torgersen,39.1,18.7,181,3750,male,2007\n"
    assert raw.count(original) == 1
    altered = raw.replace(original, original.replace(b",male,", b",female,"))
    view = basis.compare(altered)[1]
    views.append({**view, "key": "synthetic-sex", "label": "Hypothetical edit to one Adélie sex record"})
    return {"source_sha256": basis.sha256, "method_revision": METHOD, "baseline_year": None, "views": views}


if __name__ == "__main__":
    print(json.dumps(workbench_views(), indent=2))
