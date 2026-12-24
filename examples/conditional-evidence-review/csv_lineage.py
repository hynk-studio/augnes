"""Trace a group's subtotal, the overall total and their ratio in two CSV editions.

Each file has the header key,group,amount,unit,include. Use stable unique keys,
non-negative integer amounts, one unit and 0/1 inclusion flags. The row number
is a locator within one edition only. No files are written.
"""

import argparse
import csv
import hashlib
import io
import json
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

HEADER = ["key", "group", "amount", "unit", "include"]
RESULTS = ("subtotal", "total", "share")


@dataclass(frozen=True)
class Row:
    key: str
    group: str
    amount: int
    included: bool
    line: int


@dataclass(frozen=True)
class Edition:
    sha256: str
    unit: str
    rows: tuple[Row, ...]


def read_csv(raw: bytes) -> Edition:
    reader = csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    if next(reader, None) != HEADER:
        raise ValueError("Expected columns " + ",".join(HEADER))
    seen = set()
    units = set()
    rows = []
    for fields in reader:
        if len(fields) != len(HEADER) or any(not f or f != f.strip() or "\n" in f or "\r" in f
                                             for f in fields):
            raise ValueError(f"Expected five non-empty, single-line fields on line {reader.line_num}")
        key, group, amount, unit, flag = fields
        if key in seen:
            raise ValueError(f"Duplicate key on line {reader.line_num}")
        if not (amount.isascii() and amount.isdecimal()) or flag not in ("0", "1"):
            raise ValueError(f"Invalid amount or inclusion flag on line {reader.line_num}")
        seen.add(key)
        units.add(unit)
        rows.append(Row(key, group, int(amount), flag == "1", reader.line_num))
    if len(units) != 1:
        raise ValueError("An edition needs records with one common unit")
    return Edition(hashlib.sha256(raw).hexdigest(), units.pop(), tuple(rows))


def evaluate(edition, group):
    total = {r.key: r.amount for r in edition.rows if r.included}
    part = {r.key: r.amount for r in edition.rows if r.included and r.group == group}
    numerator, denominator = sum(part.values()), sum(total.values())
    values = {
        "subtotal": numerator,
        "total": denominator,
        "share": str(Fraction(numerator, denominator)) if denominator else None,
    }
    return values, {"subtotal": part, "total": total}


def review(before: Edition, after: Edition, group: str, *, result=None, keys=None):
    """Recompute both editions. A dependency is a use, not a predicted value change."""
    if before.unit != after.unit:
        raise ValueError("Cannot compare different units")
    if not group or group.strip() != group:
        raise ValueError("Specify an exact group")
    if result is not None and (result not in RESULTS or keys is not None):
        raise ValueError("Select either one result or a set of keys")
    old = {r.key: r for r in before.rows}
    new = {r.key: r for r in after.rows}
    if not any(r.group == group for edition in (before, after) for r in edition.rows):
        raise ValueError("Unknown group in both editions")
    selected = set(keys or ())
    if selected - old.keys() - new.keys():
        raise ValueError("Unknown key in both editions")

    def describe(edition):
        values, parts = evaluate(edition, group)
        # A ratio uses both roles. The numerator rows are a subset of the denominator.
        inputs = {**parts, "share": parts["total"]}
        view = {
            "sha256": edition.sha256,
            "values": values,
            "hold": "zero denominator" if values["share"] is None else None,
        }
        if keys is not None:
            view["uses_selected_amounts"] = [k for k in RESULTS if selected.intersection(inputs[k])]
            view["all_amounts_selected"] = [k for k in RESULTS if selected.issuperset(inputs[k])]
        if result is not None or keys is not None:
            # Keep exclusions visible: a flag change can introduce a new input.
            view["rows"] = [
                {"key": r.key, "line": r.line, "group": r.group, "include": r.included,
                 "amount": r.amount,
                 "roles": [role for role, amounts in parts.items()
                           if (result in (None, "share", role)) and r.key in amounts]}
                for r in edition.rows if keys is None or r.key in selected
            ]
        return view, parts

    previous, left = describe(before)
    current, right = describe(after)
    changed = [role for role in left if left[role] != right[role]]
    input_changes = {}
    for role in changed:
        a, b = left[role], right[role]
        input_changes[role] = {
            "entered": sorted(b.keys() - a.keys()),
            "left": sorted(a.keys() - b.keys()),
            "revised": sorted(k for k in a.keys() & b.keys() if a[k] != b[k]),
        }
    return {
        "group": group, "unit": before.unit, "result": result,
        "selected_keys": sorted(selected) if keys is not None else None,
        "before": previous, "after": current,
        "by_role": input_changes,
        "changed_inputs": changed + (["share"] if changed else []),
        "changed_values": [name for name in RESULTS if previous["values"][name] != current["values"][name]],
        "refresh_edition": before.sha256 != after.sha256,
        "added": sorted(new.keys() - old.keys()),
        "removed": sorted(old.keys() - new.keys()),
        "moved": sorted(k for k in old.keys() & new.keys() if old[k].line != new[k].line),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("--group", required=True)
    focus = parser.add_mutually_exclusive_group()
    focus.add_argument("--result", choices=RESULTS, help="show all rows with their roles in this result")
    focus.add_argument("--key", action="append", help="trace selected amounts (repeat for a set)")
    args = parser.parse_args()
    try:
        output = review(read_csv(args.before.read_bytes()), read_csv(args.after.read_bytes()),
                        args.group, result=args.result, keys=args.key)
    except (OSError, ValueError, csv.Error) as error:
        parser.error(str(error))
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
