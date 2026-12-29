"""Join selected points to archived comparison decisions for private offline review."""
import argparse
from collections import defaultdict
from datetime import date
from decimal import Decimal
from hashlib import sha256
from itertools import pairwise
import json
from pathlib import Path
import re


# Input identities only. No review grant, publication state or remote reader.
METRICS = "acdc2c77dd6146171e55e2afb3790a792475fb686d7025e67eb26211d8f0e54b"
READER = "2a4c258b2bdeb46e76dbf29a6afadb1f71d4491075cd504eb2d7743fd1942bba"
HISTORY = "746f3ec23355f18635c1b9ab2f3f5bc72562b88f326e710e39f396fa4567a761"
MARKER = '<script id="evidence" type="application/json">'
API, CENSUS = "api-v1", "census-202625"
SUPPORT = "61600610-d9a1-5a50-bb9d-a036200a56d4"
POINT = "citation series label start end value denominator se method location published coverage".split()
SOURCE = "credit edition unit sha256 transformation url".split()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def compact(obj):
    return json.dumps(obj, separators=(",", ":"), allow_nan=False)


def pinned(path, expected):
    with path.open("rb") as stream:
        raw = stream.read(2_000_001)
    require(len(raw) <= 2_000_000 and sha256(raw).hexdigest() == expected, "unrecognized input")
    return raw.decode("utf-8")


def _edge(left, right):
    """Cross-check the archive decision. Never infer across missing candidates."""
    gap = (date.fromisoformat(right["start"]) - date.fromisoformat(left["end"])).days
    require(gap > 0, "overlap or duplicate")
    reasons = [k for k in ("label", "denominator", "method", "coverage") if left[k] != right[k]]
    if gap != 1:
        reasons.append("nonadjacent")
    if "coverage" not in reasons and any(p["coverage"] != "full" for p in (left, right)):
        reasons.append("coverage")
    delta, direction = None, "hold"
    if not reasons:
        change = Decimal(right["value"]) - Decimal(left["value"])
        delta = format(change, "f")
        direction = "up" if change > 0 else "down" if change < 0 else "flat"
    require((right["direction"], right["delta_pp"], right["reasons"]) == (direction, delta, reasons),
            "comparison decision mismatch")
    # A partial endpoint contributes its period and reason only.
    return dict(series=left["series"], starts=[p["start"] for p in (left, right)],
                citations=[p["citation"] if p["coverage"] == "full" else None for p in (left, right)],
                direction=direction, delta_pp=delta, reasons=reasons)


def _join(metrics, reader, origin):
    require(origin in (API, CENSUS) and metrics["schema"] == "agent-watch.review-artifact.1"
            and metrics["layer"] == "metrics" and metrics["approved_for_release"] is False
            and reader["schema"] == "agent-watch.questions.5" and not reader["unavailable"]
            and reader["partition"]["approved_for_release"] is False
            and reader["review"]["approved_for_release"] is False, "expected private inputs")
    doc, source = reader["editions"][origin], metrics["sources"][origin]
    owner, = [s for s in reader["review"]["sources"] if origin in s["pins"]]
    require(doc["source"]["source"] == origin and doc["source"]["unit"] == "percent"
            and owner["publish"] is source["publish"] is False and owner["state"] == "metric"
            and owner["rule"] == source["conditions"] and owner["pins"][origin] == doc["digest"]
            and all(source[k] == doc["source"][k] for k in SOURCE), "source or review mismatch")

    def wanted(row):
        return origin == API or row["series"] == "us-business"

    selected = [r for r in metrics["records"] if r["origin"] == origin and wanted(r)]
    candidates = {r["citation"]: r for r in selected}
    require(len(candidates) == len(selected), "duplicate candidate")
    groups = defaultdict(list)
    points = []
    for row in doc["rows"]:
        if not wanted(row):
            continue
        key, start = row["series"], row["start"]
        ref = f"aw1:{origin}:{doc['digest']}:{key}:{start}"
        require(row["citation"] == ref and row["coverage"] in ("full", "partial")
                and date.fromisoformat(start) <= date.fromisoformat(row["end"]), "invalid point")
        groups[key].append(row)
        if row["coverage"] == "partial":
            require(ref not in candidates, "partial point in selection")
            continue
        candidate = candidates.pop(ref, None)
        require(candidate and all(candidate[k] == row[k] for k in POINT), "candidate mismatch")
        require(re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,2})?", candidate["value"])
                and Decimal(candidate["value"]) <= 100, "invalid percentage")
        points.append({k: candidate[k] for k in POINT})

    count, length = (20, 7) if origin == API else (1, 28)
    require(not candidates and len(groups) == count and all(len(v) == length for v in groups.values()),
            "incomplete or unexpected series")
    edges = []
    for rows in groups.values():
        first = rows[0]
        require(first["direction"] is first["delta_pp"] is None and first["reasons"] == [],
                "unexpected initial comparison")
        edges.extend(_edge(a, b) for a, b in pairwise(rows))
    return dict(schema="agent-watch.comparison-handoff.1", approved_for_release=False,
                origin=origin, edition_digest=doc["digest"], source={k: source[k] for k in SOURCE},
                conditions_as_of=source["conditions"]["as_of"], points=points, comparisons=edges)


def _topic(series):
    return SUPPORT if series == "global-support" else series.removeprefix("global-")


def _fingerprint(domain, raw):
    return sha256(f"augnes.agent-watch.{domain}.v1\n{raw}".encode()).hexdigest()


def _preview(packet, history):
    """Rebuild v1 input bytes from selected points. Never emit host review settings."""
    require(packet["origin"] == API and history["sha256"] == packet["source"]["sha256"],
            "wrong historical source")
    windows = defaultdict(dict)
    for edge in packet["comparisons"]:
        months = tuple(d[:7] for d in edge["starts"])
        topic = _topic(edge["series"])
        require(topic not in windows[months], "duplicate topic")
        windows[months][topic] = edge
    require(len(windows) == 6, "unexpected series span")
    ids = sorted(next(iter(windows.values())))
    require(len(ids) == 20 and SUPPORT in ids and all(sorted(group) == ids for group in windows.values()),
            "changed topic set")
    pins = history["editions"]
    require(set(pins) == {end for _, end in windows} and len(set(pins.values())) == len(windows),
            "incomplete citation history")
    bp = {p["citation"]: int(Decimal(p["value"]) * 100) for p in packet["points"]}
    support = ids.index(SUPPORT)
    entries, pairs = [], []
    for months, group in sorted(windows.items()):
        end = months[1]
        # Both v1 denominators require a complete common topic vector.
        if any(e["direction"] == "hold" for e in group.values()):
            entries.append(dict(months=months, hold=[pins[end]]))
            pairs.append(None)
            continue
        vectors = [[bp[group[t]["citations"][i]] for t in ids] for i in (0, 1)]
        pool = [sum(v) for v in vectors]
        require(all(0 < n <= 10000 for n in pool), "invalid topic total")
        entry = dict(revision=history["revision"], sha256=history["sha256"],
                     support=[v[support] for v in vectors], pool=pool, supersedes=[])
        # The original Sep-Oct citation predates the monthly series envelope.
        if end != "2026-10":
            entry.update(source=dict(release="2026-10", version="1.0"), months=months)
        require(_fingerprint("support", compact(entry)) == pins[end], "changed historical edition")
        entries.append(entry)
        pairs.append(vectors)
    series = compact(dict(series=entries))
    topics = compact(dict(series=_fingerprint("series", series), ids=ids, pairs=pairs))
    return dict(series=series, topics=topics)


def build(metrics, reader, history=None):
    """Choose Q7 alone or the API comparison with its separately pinned citation index."""
    raw = pinned(reader, READER)
    require(raw.count(MARKER) == 1, "missing or ambiguous evidence")
    data = json.loads(raw.split(MARKER)[1].split("</script>", 1)[0])
    packet = _join(json.loads(pinned(metrics, METRICS)), data, API if history else CENSUS)
    packet["inputs"] = dict(metrics=METRICS, reader=READER)
    if history:
        packet["preview"] = _preview(packet, json.loads(pinned(history, HISTORY)))
        packet["inputs"]["history"] = HISTORY
    return packet


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("metrics", type=Path, help="private B8 metrics JSON")
    parser.add_argument("reader", type=Path, help="private B9 reader HTML")
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--api-history", type=Path, help="frozen stage 39 citation index")
    target.add_argument("--census-q7", action="store_true", help="BTOS business use only")
    args = parser.parse_args()
    try:
        print(compact(build(args.metrics, args.reader, args.api_history)))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.exit(1, f"Comparison handoff refused: {exc}\n")
