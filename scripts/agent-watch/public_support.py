"""Compile one reviewed CSV selection for inspection. No fetch or publication."""
import argparse
import csv
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import re

from model import check


# The stage 04 economic_selected.csv digest is checked here. The original
# 1p_api.csv digest and revision come from the separate source review.
SELECTION = "00010c4b9fa306d61905410ef5c461056905d5db662c79813c4060f8ad77ccc8"
ORIGINAL = "2896100089f7f78dd4f2f4ffc98fac3c3e8b4ea988aa30b4c559af4a1aa18ba8"
REVISION = "031142af9fc9bc0bf3178a4e39fe02beaf93ff78"
SUPPORT = "61600610-d9a1-5a50-bb9d-a036200a56d4"
MONTHS = ("2026-09", "2026-10")


def compile_support(path):
    check(path.suffix == ".csv", "expected a CSV selection")
    with path.open("rb") as stream:
        raw = stream.read(2 * 1024 * 1024 + 1)
    check(len(raw) <= 2 * 1024 * 1024 and sha256(raw).hexdigest() == SELECTION, "unrecognized selection")
    rows = csv.reader(StringIO(raw.decode("utf-8"), newline=""), strict=True)
    check(next(rows, None) == ["source", "month", "region", "kind", "code", "label", "percent"],
          "unexpected selection columns")
    months = {m: {} for m in MONTHS}
    for source, month, region, kind, topic, label, percent in rows:
        if month not in months or (source, region, kind) != ("1p_api", "GLOBAL", "request"):
            continue
        check(topic and topic not in months[month], "missing or duplicate topic")
        if topic == SUPPORT:
            check(label == "Customer Support & Service Operations", "changed topic")
        check(re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,2})?", percent), "invalid basis points")
        whole, _, fraction = percent.partition(".")
        months[month][topic] = int(whole) * 100 + int(fraction.ljust(2, "0"))
    first, second = months.values()
    check(len(first) == 20 and SUPPORT in first and first.keys() == second.keys(),
          "expected two complete matching topic sets")
    pool = [sum(values.values()) for values in months.values()]
    check(all(0 < total <= 10000 for total in pool), "invalid topic totals")
    return dict(revision=REVISION, sha256=ORIGINAL, support=[first[SUPPORT], second[SUPPORT]],
                pool=pool, supersedes=[])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("selection", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(compile_support(args.selection), separators=(",", ":")))
    except (OSError, ValueError, csv.Error) as exc:
        parser.exit(1, f"Agent Watch: {exc}\n")


if __name__ == "__main__":
    main()
