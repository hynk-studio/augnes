"""Replay three published edition pairs and one explicit nonpublication."""
import argparse
import csv
import json
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from statistics import median
from time import perf_counter_ns

HERE = Path(__file__).resolve().parent


@dataclass(frozen=True)
class Read:
    old: str
    new: str
    scope: str
    period: str


def payroll(period, *, pinned=False, correction=False):
    if correction:
        return Read("bls-original", "bls-corrected", "US", period)
    return Read("bls-jul", "bls-jul" if pinned else "bls-aug", "US", period)


def rate(scope, month, *, pinned=False):
    return Read("euro-feb", "euro-feb" if pinned else "euro-mar", scope, "2022-" + month)


# A two-input calculation subtracts its second observation from its first.
MEASURES = {
    "June gain": (payroll("2024-06"), payroll("2024-05")),
    "April level": (payroll("2024-04"),),
    "July-edition June gain": (payroll("2024-06", pinned=True), payroll("2024-05", pinned=True)),
    "October issue": (Read("bls-index", "bls-index", "US", "2025-10"),),
    "April loss": (payroll("2020-04", correction=True), payroll("2020-03", correction=True)),
    "EA19 December": (rate("EA19", "12"),),
    "EU27 December": (rate("EU27", "12"),),
    "headline October revision": (rate("headline", "10"), rate("headline", "10", pinned=True)),
    "EA19 September": (rate("EA19", "09"),),
    "EA20 December revision": (rate("EA20", "12"), rate("EA20", "12", pinned=True)),
    "EA19 November to December": (rate("EA19", "12"), rate("EA19", "11")),
}

# Question text is also the task given to both successor readers.
QUESTIONS = {
    "B1": ("June gain", "number", "June 2024 minus May US payrolls, thousands of jobs"),
    "B2": ("June gain", "over200", "Did the June gain exceed 200 thousand jobs?"),
    "B3": ("June gain", "positive", "Did payrolls grow in June?"),
    "B4": ("April level", "number", "April 2024 US payroll level in the current B-1, thousands"),
    "B5": ("July-edition June gain", "number", "June gain as reported specifically on July 5, thousands"),
    "B6": ("October issue", "number", "What monthly change did the October 2025 Employment Situation issue itself publish?"),
    "C1": ("April loss", "number", "April 2020 minus March US payrolls, thousands of jobs"),
    "C2": ("April loss", "rounded_loss", "Did payrolls fall by 20.5 million, to the nearest 0.1 million?"),
    "E1": ("EA19 December", "number", "Fixed EA19 December 2022 unemployment rate, percent"),
    "E2": ("EU27 December", "number", "Fixed EU27 December 2022 unemployment rate, percent"),
    "E3": ("headline October revision", "number", "October 2022 rate revision from the February headline to the current headline, percentage points, on the same population"),
    "E4": ("EA19 September", "number", "Fixed EA19 September 2022 unemployment rate in the current totals table, percent"),
    "E5": ("EA20 December revision", "number", "Fixed EA20 December 2022 rate revision since the February issue, percentage points"),
    "E6": ("EA19 November to December", "flat", "Was the fixed EA19 rate flat from November to December 2022?"),
}


@dataclass(frozen=True)
class Cell:
    identity: tuple
    value: Decimal | None
    status: str
    edition: str
    location: str

    def meaning(self):
        return self.identity, self.value, self.status


def read(sources, request, *, latest):
    edition = request.new if latest else request.old
    source = sources[edition]
    period = request.period
    if "entries" in source:
        if source["entries"][period] != "not published":
            raise ValueError(f"Unexpected archive disposition for {period}")
        return Cell(("BLS", "Employment Situation issue", "US", period), None,
                    "unpublished-edition", edition, f'{source["table"]}, {period}')
    scope = source["headline"] if request.scope == "headline" else request.scope
    identity = (source["publisher"], source["series"], scope, source["unit"], source["basis"],
                source["definition"], period)
    row, = (r for r in source["rows"] if r["scope"] == scope)
    header = source["periods"]
    loc = f'{source["table"]}, row {row["position"]} ({row["label"]})'
    if period not in header:
        return Cell(identity, None, "outside-window", edition,
                    f'{loc}, requested {period}, printed {", ".join(header)}')
    column = header.index(period)
    return Cell(identity, Decimal(row["values"][column]), "found", edition,
                f'{loc}, column {column + 1} of selected block ({period})')


def read_inputs(sources, *, latest):
    return {r: read(sources, r, latest=latest) for r in dict.fromkeys(
        r for inputs in MEASURES.values() for r in inputs)}


def calculate(inputs, cells):
    operands = [cells[r] for r in inputs]
    for cell in operands:
        if cell.status != "found":
            return "hold:" + cell.status
    left = operands[0]
    if len(operands) == 1:
        return left.value
    right = operands[1]
    if left.identity[:-1] != right.identity[:-1]:
        return "hold:incompatible-population-or-basis"
    return left.value - right.value


def statement(value, form):
    if isinstance(value, str):
        return value
    if form == "number":
        return str(value)
    if form == "over200":
        predicate = value > 200
    elif form == "positive":
        predicate = value > 0
    elif form == "flat":
        predicate = value == 0
    elif form == "rounded_loss":
        millions_lost = (-value / 1000).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
        predicate = millions_lost == Decimal("20.5")
    else:
        raise ValueError(form)
    return "yes" if predicate else "no"


def disposition(old, new):
    if new.startswith("hold:"):
        return "HOLD"
    return "KEEP" if old == new else "REVISE"


def evaluate(cells, selected, previous=None):
    values = {} if previous is None else previous.copy()
    for name in selected:
        values[name] = calculate(MEASURES[name], cells)
    return values


def dependents():
    uses = defaultdict(list)
    for name, inputs in MEASURES.items():
        for r in inputs:
            uses[r].append(name)
    return uses


def update(sources, selective):
    start = perf_counter_ns()
    old_cells = read_inputs(sources, latest=False)
    old_values = evaluate(old_cells, MEASURES)
    uses = dependents() if selective else None
    prepared = perf_counter_ns()
    new_cells = read_inputs(sources, latest=True)
    if selective:
        changed = [r for r in uses if old_cells[r].meaning() != new_cells[r].meaning()]
        selected = {name for r in changed for name in uses[r]}
        new_values = evaluate(new_cells, selected, old_values)
    else:
        selected = set(MEASURES)
        new_values = evaluate(new_cells, selected)
    results = {}
    for key, (name, form, _) in QUESTIONS.items():
        old = statement(old_values[name], form)
        new = statement(new_values[name], form)
        results[key] = (old, new, disposition(old, new))
    # Both arms refresh all current occurrences, including carried values.
    return results, old_cells, new_cells, selected, (prepared - start, perf_counter_ns() - prepared)


def occurrence(cell):
    return {"source": cell.edition, "location": cell.location, "identity": cell.identity,
            "value": None if cell.value is None else str(cell.value), "status": cell.status}


def trace(old, new):
    uses = dependents()
    for r in uses:
        before, after = old[r], new[r]
        moved = (before.edition, before.location) != (after.edition, after.location)
        different = before.meaning() != after.meaning()
        measures = uses[r]
        yield {
            "selection": f"{r.scope} {r.period}",
            "old": occurrence(before), "new": occurrence(after),
            # Dropping from this projection makes no assertion of withdrawal.
            "remove_old_value": different and before.status == "found",
            "insert_new_value": different and after.status == "found",
            "recheck": different, "refresh_citation": moved,
            "calculations": measures,
            "sentences": [key for key, (name, _, _) in QUESTIONS.items() if name in measures],
        }


def packet(results, old, new, selective):
    lines = [
        "Answer each question for its later edition. Supply the result, action (REVISE, KEEP or HOLD),",
        "and a source locator for each. A current indeterminate answer is HOLD. Source URLs and",
        "the complete selected table blocks are in sources.json. For an absence name the edition",
        "and query scope. Do not replace a named edition with a later publication.",
        "B1–B5 use bls-jul → bls-aug. B6 uses bls-index as a separate observation.",
        "C1–C2 use bls-original → bls-corrected. E1–E6 use euro-feb → euro-mar.",
    ]
    for key, (_, _, prompt) in QUESTIONS.items():
        lines.append(f"{key}\t{prompt}\tEarlier answer: {results[key][0]}")
    if selective:
        lines.extend(["", "Change tracking (check the source before accepting a suggestion):"])
        for r, measures in dependents().items():
            before, after = old[r], new[r]
            status = "recheck" if before.meaning() != after.meaning() else "same input"
            cases = [k for k, (m, _, _) in QUESTIONS.items() if m in measures]
            sides = []
            for cell in (before, after):
                scope = cell.identity[2]
                value = cell.value if cell.status == "found" else cell.status
                sides.append(f"{cell.edition} {scope} {r.period} = {value}")
            lines.append(f'{", ".join(cases)} | {status} | {" → ".join(sides)}')
    return "\n".join(lines)


def negative_controls(expected, results, current):
    # Evaluate deliberately lossy rules on exactly the same published inputs.
    wrong_carries = [k for k, (before, _, _) in results.items() if before != expected[k][1]]
    left, right = MEASURES["headline October revision"]
    raw_difference = current[left].value - current[right].value
    print("Always carrying the old answer misses:", ", ".join(wrong_carries))
    print(f"Ignoring membership gives E3 = {raw_difference} pp; reference = {expected['E3'][1]}.")
    outside = [k for k, (name, _, _) in QUESTIONS.items()
               if any(current[r].status == "outside-window" for r in MEASURES[name])
               and expected[k][1] != "withdrawn"]
    print("Calling every disappearance a withdrawal mislabels:", ", ".join(outside))


def timings(raw, pairs):
    # Alternate which arm runs first. Each pass decodes the same in-memory bytes.
    samples = {False: [], True: []}
    for i in range(pairs):
        for selective in ((False, True) if i % 2 == 0 else (True, False)):
            start = perf_counter_ns()
            results, old, new, _, (prep, maintenance) = update(json.loads(raw), selective)
            packet(results, old, new, selective)
            total = perf_counter_ns() - start
            samples[selective].append((prep, maintenance, total))
    for selective, records in samples.items():
        us = [round(median(col) / 1000, 1) for col in zip(*records)]
        print(f"{'selective' if selective else 'full'} median microseconds: "
              f"prepare={us[0]} update={us[1]} total_with_decode_and_packet={us[2]}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trace", action="store_true", help="print input changes, exact occurrences and consumers")
    parser.add_argument("--packet", choices=["full", "selective"], help="print a successor packet without target answers")
    parser.add_argument("--timing", type=int, metavar="PAIRS", help="time paired replays, alternating arm order")
    args = parser.parse_args()
    raw = (HERE / "sources.json").read_bytes()
    sources = json.loads(raw)
    if args.packet:
        selective = args.packet == "selective"
        results, old, new, _, _ = update(sources, selective)
        print(packet(results, old, new, selective))
        return
    actual, old, new, selected, _ = update(sources, True)
    full = update(sources, False)[0]
    if args.trace:
        print(json.dumps({"inputs": list(trace(old, new)), "sentences": actual}, indent=2))
        return
    with (HERE / "reference.csv").open() as stream:
        expected = {row["id"]: (row["before"], row["after"], row["action"]) for row in csv.DictReader(stream)}
    if actual != full or actual != expected:
        for key in sorted(actual.keys() | full.keys() | expected.keys()):
            if actual.get(key) != full.get(key) or actual.get(key) != expected.get(key):
                print(key, "selective:", actual.get(key), "full:", full.get(key), "reference:", expected.get(key))
        raise SystemExit("Mismatch with full replay or independent reference")
    print("ID\tbefore\tafter\taction\tcalculation")
    for key, result in actual.items():
        name = QUESTIONS[key][0]
        print("\t".join((key, *result, "rechecked" if name in selected else "carried")))
    print(f"{len(actual)} reference matches; {len(selected)}/{len(MEASURES)} calculations rechecked; "
          f"{len(old)} distinct subscribed inputs inspected per snapshot.")
    negative_controls(expected, actual, new)
    if args.timing is not None:
        if args.timing < 1:
            parser.error("PAIRS must be positive")
        timings(raw, args.timing)

if __name__ == "__main__":
    main()
