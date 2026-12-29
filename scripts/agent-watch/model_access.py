"""Reproduce one Epoch AI publication-cohort comparison from local bytes."""
import argparse
from collections import Counter
import csv
from datetime import date
from fractions import Fraction
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path

from model import check


ORIGINAL = "bf8f130106f4a0e99a45f5d69eba9ade3afdd1b904d6fde3c8558593ee0f1052"
SELECTION = "8a16123e0d736b1fbeec25e9f29b5715877a6c8fc2807cb2800b5dabaf2f3024"
HEADER = ["Record", "Publication date", "Model accessibility", "Open model weights?"]
ACCESS = {
    "Open weights (unrestricted)": ("unrestricted", "Yes"),
    "Open weights (restricted use)": ("restricted", "Yes"),
    "Open weights (non-commercial)": ("noncommercial", "Yes"),
    "API access": ("api", "No"),
    "Hosted access (no API)": ("hosted", "No"),
    "Unreleased": ("unreleased", "No"),
    "Limited access": ("limited", ""),
    "": ("blank", ""),
}


def _quarter(day):
    if not day:
        return None
    published = date.fromisoformat(day)
    check(day == published.isoformat(), "expected ISO publication date")
    if published.year == 2026 and 4 <= published.month <= 9:
        return "2026-Q2" if published.month <= 6 else "2026-Q3"
    return None


def _select(data):
    """Project the reviewed CSV onto source record numbers and three fields."""
    rows = csv.reader(StringIO(data.decode(), newline=""), strict=True)
    header = next(rows, [])
    fields = ["Model", *HEADER[1:]]
    check(all(header.count(key) == 1 for key in fields), "missing or duplicate source field")
    indices = [header.index(key) for key in fields]
    cohort = set()
    out = StringIO(newline="")
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(HEADER)
    for pos, row in enumerate(rows, 1):
        check(len(row) == len(header), "invalid source row")
        model, day, access, status = (row[i] for i in indices)
        if _quarter(day):
            name = model.strip().casefold()
            check(name and name not in cohort, "ambiguous model in selected cohorts")
            cohort.add(name)
            writer.writerow([pos, day, access, status])
    return out.getvalue().encode()


def _comparison(data):
    rows = csv.reader(StringIO(data.decode(), newline=""), strict=True)
    check(next(rows, []) == HEADER, "unexpected selection header")
    groups = {"2026-Q2": Counter(), "2026-Q3": Counter()}
    previous = 0
    for record, day, access, status in rows:
        check(int(record) > previous, "duplicate or unordered source record")
        previous = int(record)
        quarter = _quarter(day)
        check(quarter in groups and access in ACCESS, "unrecognized date or access category")
        key, expected = ACCESS[access]
        check(status == expected, "inconsistent weight status")
        groups[quarter][key] += 1
    summary, shares = [], []
    for period, counts in groups.items():
        total = counts.total()
        check(total, "missing publication cohort")
        yes = sum(counts[k] for k, flag in ACCESS.values() if flag == "Yes")
        unknown = counts["limited"] + counts["blank"]
        shares.append(Fraction(yes * 10000, total))
        summary.append(dict(period=period, total=total, downloadable=yes, unknown=unknown,
                            share_bp=round(shares[-1]), counts={k: counts[k] for k, _ in ACCESS.values()}))
    return dict(quarters=summary, change_bp=round(shares[1] - shares[0]))


def verify(path, *, selection=False):
    """Only the original can verify cohort membership. The projection replays arithmetic."""
    with path.open("rb") as source:
        data = source.read((5637 if selection else 6979612) + 1)
    if not selection:
        check(sha256(data).hexdigest() == ORIGINAL, "unreviewed Epoch AI snapshot")
        data = _select(data)
    check(sha256(data).hexdigest() == SELECTION, "unreviewed publication cohorts")
    return dict(source="Epoch AI, Data on AI models", homepage="https://epoch.ai/data/ai-models",
                csv="https://epoch.ai/data/all_ai_models.csv", accessed_kst="2026-12-29",
                license="CC BY 4.0", terms="https://creativecommons.org/licenses/by/4.0/",
                changes="Selected publication quarters and grouped access labels. Unknown stays in the denominator.",
                sha256=ORIGINAL, selection_sha256=SELECTION, **_comparison(data))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    parser.add_argument("--selection", action="store_true", help="replay only the pinned projection")
    parser.add_argument("--compact", action="store_true", help="emit the compact review payload")
    args = parser.parse_args()
    report = verify(args.file, selection=args.selection)
    print(json.dumps(report, separators=(",", ":")) if args.compact else json.dumps(report, indent=2))
