"""Private reading copies of two ledger questions. All project writes stay in the regular UI."""
from datetime import datetime, timedelta
from pathlib import Path
import re
import tempfile

import ledger
from model import (BASIS, activity, check, digest, encode, key, period, revision_digest,
                   text, utc)

FORMAT = "agent-watch.private.v1"
TRUST = "imported_unverified"
COMMON = {"source", "revision", "question", "publisher", "reference", "limit"}
MONTHLY = {"geo", "metric", "topic_id", "products", "start", "end"}
ACTIVITY = {"start", "split", "end", "marker", "next_check"}


def plain(value):
    # The three News Watch excerpts are plain text. Never accept extra headings or active markup.
    text(value)
    check(not re.match(r"^(?:#{1,6}(?:\s|$)|~{3})", value), "unexpected Markdown structure")
    check(not re.search(r"[<>\[\]`\\]", value), "unexpected markup in excerpt")
    return value


def validate(kind, spec):
    fields = MONTHLY if kind == "monthly" else ACTIVITY
    check(type(spec) is dict and set(spec) == COMMON | fields, "unexpected question fields")
    for name in set(spec) - {"products"}:
        plain(spec[name])
    question = spec["question"]
    check(len(question.encode("utf-16-le")) <= 500 and " ".join(question.split()) == question,
          "invalid article title")
    check(spec["revision"] in spec["reference"], "reference must identify the pinned revision")
    if kind == "monthly":
        check(period(spec["end"]) == period(spec["start"]) + 1, "adjacent months required")
        products = spec["products"]
        check(type(products) is dict and 1 <= len(products) <= 3, "select one to three products")
        for product, label in products.items():
            plain(product)
            plain(label)
        check(len(set(products.values())) == len(products), "ambiguous product labels")


def month_after(month):
    day = datetime.fromisoformat(month + "-01")
    return (day.replace(day=28) + timedelta(days=4)).date().isoformat()[:7]


def monthly(snap, spec, start, end):
    index = {key("monthly", row) for row in snap["rows"]}
    products = []
    for product, label in sorted(spec["products"].items()):
        series = (product, spec["geo"], spec["metric"], spec["topic_id"])
        question = dict(zip(("product", "geo", "metric", "topic_id"), series))
        question.update(start=start, end=end)
        missing = [m for m in (start, end) if series + (m,) not in index]
        if missing:
            result = dict(question=question, question_id=digest([snap["source"], question]),
                          inputs=[], missing=missing,
                          answer=dict(direction="waiting", delta_bp=None, reasons=["absent_month"]))
        else:
            result = ledger.evaluate(snap, question)
        products.append(dict(label=label, result_id=digest(result), **result))
    return products


def windows(snap, spec, *, coverage=None):
    start, split, end = (utc(spec[k]) for k in ("start", "split", "end"))
    points = [datetime.fromisoformat(t) for t in (start, split, end)]
    check(points[1] - points[0] == points[2] - points[1] and
          all(t.hour == t.minute == t.second == t.microsecond == 0 for t in points),
          "use equal windows ending at UTC midnight")
    results = [activity(snap, a, b, coverage=coverage) for a, b in ((start, split), (split, end))]
    check(results[0]["rule"] and results[0]["rule"] == results[1]["rule"],
          "missing or incompatible marker rules")
    return results


def make_case(snap, kind, spec, *, coverage=None):
    check(snap["kind"] == kind, "wrong snapshot kind")
    case = dict(kind=kind, question=spec["question"], publisher=spec["publisher"],
                reference=spec["reference"], limit=spec["limit"], import_trust=TRUST,
                source=snap["source"], revision=snap["revision"], release_id=revision_digest(snap),
                available_at=snap["available_at"], verified_at=snap["verified_at"],
                artifacts=snap["artifacts"], start=spec["start"], end=spec["end"])
    if kind == "monthly":
        start, end = spec["start"], spec["end"]
        rows = monthly(snap, spec, start, end)
        check(all(r["inputs"] for r in rows), "missing baseline input")
        follow = month_after(end)
        targets = monthly(snap, spec, end, follow)
        case.update(rows=rows, procedure="difference-bp-v1",
                    next_period=[end, follow], next_rows=targets,
                    next_check=f"Recheck {end} and {follow} together within the next confirmed "
                    "release for each product. Wait for both months. Hold comparisons if the "
                    "sample, unit, denominator or coverage changes.")
        scope = [r["question_id"] for r in rows]
    else:
        case.update(rows=windows(snap, spec, coverage=coverage), procedure="recorded-versions-v1",
                    marker=spec["marker"],
                    next_check=spec["next_check"])
        scope = [spec["start"], spec["split"], spec["end"], spec["marker"]]
    case["question_id"] = digest([kind, snap["source"], spec["question"], scope])
    case["finding"] = finding(case)
    return dict(case, result_id=digest(case))


def build(db, request, *, coverage=None):
    check(type(request) is dict and set(request) == {"monthly", "activity"}, "expected two cases")
    cases = {}
    for kind in ("monthly", "activity"):
        spec = request[kind]
        validate(kind, spec)
        snap = ledger.require_snapshot(db, spec["source"], spec["revision"])
        cases[kind] = make_case(snap, kind, spec, coverage=coverage)
    return dict(format=FORMAT, request=request, cases=cases)


def share(row):
    if row["status"] != "observed":
        return row["status"].replace("_", " ")
    return f'{row["value_bp"] / 100:.2f}%'


def decision(answer):
    if answer["direction"] in ("hold", "waiting"):
        label = "Hold" if answer["direction"] == "hold" else "Waiting"
        return label + " · " + ", ".join(k.replace("_", " ") for k in answer["reasons"])
    return f'{answer["delta_bp"] / 100:+.2f} pp'


def span(row):
    return f'{row["start"][:10]} to {row["end"][:10]}'


def finding(case):
    if case["kind"] == "monthly":
        counts = [row["answer"]["direction"] for row in case["rows"]]
        return "  ·  ".join(f"{counts.count(k)} {label}" for k, label in
                            [("up", "up"), ("down", "down"), ("flat", "unchanged"), ("hold", "on hold")]
                            if k in counts)
    a, b = case["rows"]
    change = b["tagged_debuts"] - a["tagged_debuts"]
    return (f'{b["tagged"] - a["tagged"]:+d} matching versions  ·  '
            f'{change:+d} matching first release' + ("" if abs(change) == 1 else "s"))


def excerpts(case):
    lines = [case["publisher"] + " · " + case["reference"]]
    lines.append(case["finding"])
    if case["kind"] == "monthly":
        lines.append(f'{case["start"]} to {case["end"]} · share within each product. '
                     'Changes are in percentage points (pp).')
        for item in case["rows"]:
            a, b = item["inputs"]
            units = " → ".join(dict.fromkeys(plain(x["unit"]) for x in (a, b)))
            lines.append(f'{item["label"]} · {share(a)} → {share(b)} · {decision(item["answer"])}. '
                         f'Unit · {units}.')
        states = [r["answer"]["direction"] for r in case["next_rows"]]
        if all(s == "waiting" for s in states):
            lines.append("The next comparison is waiting for data.")
        else:
            lines.append("Following period · " + " to ".join(case["next_period"]))
            lines.extend(f'{r["label"]} · {decision(r["answer"])}' for r in case["next_rows"])
    else:
        lines.append(case["marker"] + ". UTC windows exclude the end date. Counts cover recorded versions.")
        for row in case["rows"]:
            lines.append(f'{span(row)} · {row["tagged"]} of {row["versions"]} versions matched, '
                         f'including {row["tagged_debuts"]} of {row["debuts"]} first releases. '
                         f'{row["unclassified"]} unclassified.')
    lines.extend([case["limit"], "Revision " + case["revision"],
                  "Question ID " + case["question_id"], "Result ID " + case["result_id"],
                  "Private research. Imported excerpts remain unverified."])
    source = "\n".join(lines)
    check(len(source) <= 2000 and len(case["next_check"]) <= 2000, "News Watch excerpt too long")
    return dict(question=case["question"], source=source, trigger=case["next_check"])


def markdown(case):
    parts = excerpts(case)
    fields = (("Reporting question", "question"), ("First source", "source"), ("Next check", "trigger"))
    return "# News Watch · Edition 1\n\n" + "\n\n".join(
        f"## {title}\n\n{parts[k]}" for title, k in fields) + "\n"


def export(db, request, destination, *, coverage=None):
    from reader import page
    bundle = build(db, request, coverage=coverage)
    files = {kind + ".md": markdown(case) for kind, case in bundle["cases"].items()}
    files["observations.json"] = encode(bundle) + "\n"
    files["Agent-Watch.html"] = page(bundle["cases"])
    root = Path(destination)
    check(not root.exists() and not root.is_symlink(), "use a new private folder")
    with tempfile.TemporaryDirectory(dir=root.parent) as scratch:
        folder = Path(scratch)
        for name, content in files.items():
            path = folder / name
            path.touch(mode=0o600)
            path.write_bytes(content.encode())
        # An existing destination, including an empty folder, is never a target.
        root.mkdir(mode=0o700)
        try:
            for name in files:
                (root / name).hardlink_to(folder / name)
        except BaseException:
            for name in files:
                target = root / name
                if target.exists() and target.samefile(folder / name):
                    target.unlink()
            root.rmdir()
            raise
    return {name: ledger.file_hash(root / name) for name in files}


def follow_up(saved, current):
    """Distinguish a correction from a new measurement of the same series key."""
    if not current["inputs"]:
        return current  # Waiting for one or both months. Never bridge a gap.
    before, after = saved["inputs"][-1], current["inputs"][0]
    check(key("monthly", before) == key("monthly", after), "wrong overlap month")
    changed = [k for k in BASIS if before[k] != after[k]]
    if not changed:
        return current
    # Preserve the calculation within the new release without attributing it to the old question.
    result = {k: v for k, v in current.items() if k not in ("label", "result_id")}
    result.update(procedure="follow-up-basis-v1", prior_result_id=saved["result_id"],
                  basis_changes=changed, within_release=dict(result_id=current["result_id"],
                                                            answer=current["answer"]),
                  answer=dict(direction="hold", delta_bp=None, reasons=["basis_changed", *changed]))
    return dict(label=current["label"], result_id=digest(result), **result)


def resume(db, bundle, original, *, coverage=None):
    """Rebuild against the pinned source before looking separately at any newer evidence."""
    check(type(bundle) is dict and bundle.get("format") == FORMAT, "wrong reading format")
    expected = build(db, bundle["request"], coverage=coverage)
    check(encode(bundle) == encode(expected), "reading copy differs from the ledger")
    matches = [case for case in expected["cases"].values() if markdown(case).encode() == original]
    check(len(matches) == 1, "use the unchanged Markdown attachment")
    case = matches[0]
    spec = expected["request"][case["kind"]]
    latest = ledger.snapshot(db, case["source"])
    update = dict(revision=latest["revision"], different_release=latest["revision"] != case["revision"])
    if case["kind"] == "monthly":
        prior = monthly(latest, spec, case["start"], case["end"])
        update["changed_products"] = [a["label"] for a, b in zip(case["rows"], prior)
                                      if a["inputs"] != b["inputs"]]
        targets = monthly(latest, spec, *case["next_period"])
        update["next_rows"] = [follow_up(a, b) for a, b in zip(case["rows"], targets)]
    elif update["different_release"]:
        update["review"] = "Recheck the marker rule, versions and study coverage before comparison."
    return dict(saved=case, current=update, import_trust=TRUST)
