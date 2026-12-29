"""Build one private review artifact from the frozen 39-B7 reader. No publishing."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import sys

from model import check, encode
from watch_checks import FILES
from watch_explore import render

BASE = "d48869d5a27c9cb8d71058c6425ea164fccdb967f6b5157a2d97ae75b666116d"
INPUTS = {
    "kr": ("kr/compare.json", "b9bba30f74d2aed328c027fd50f56c878608b09c360ab1440575f69623da37f6"),
    "oecd": ("oecd/result.json", "de5489df3b47c9a35c4d7a09295e2094624e88d973e2c2314a72b285c39668fd"),
    "dev": ("dev/result.json", "eeda8dde092553f5a9810b6a23a3b3dc6b9ab0555254618136f7fb959a28dfc0"),
    "support": ("support/evidence.json", "4497c6905ede42672713a13f433825a21ba5fdf2cd57c34c5fdafc17148dd3f8"),
    "notice": ("dev/DATA_LICENSE", "3e435e7e29379e36756418d9930bff15353dd405f88e9e55cacb49a76dd3a782"),
}
CURRENT = {"census-202625": "census", "signals-v3": "openai",
           "api-v1": "anthropic", "chat-v1": "anthropic"}
OLD = {"api-june": "anthropic", "chat-june": "anthropic", "signals-chart-2": "openai"}
STUDIES = {"dev": "aggregate", "kr": "hold", "router": "hold",
           "taobao": "hold", "qje": "noncommercial"}
METRIC = "citation series label start end value denominator se method location published coverage"
AGG = ("citation label locator unit value eligible merged repos before after prior_pct "
       "current_pct common sum_before sum_after")
OUTPUTS = ("metrics", "aggregates", "research")


def read_pinned(path, digest):
    with path.open("rb") as stream:
        raw = stream.read(2_000_001)
    check(len(raw) <= 2_000_000 and sha256(raw).hexdigest() == digest, "wrong input: " + path.name)
    return raw.decode("utf-8")


def baseline(path):
    html = read_pinned(path, BASE)
    marker = '<script id="evidence" type="application/json">'
    check(html.count(marker) == 1, "ambiguous reader")
    return json.loads(html.split(marker)[1].split("</script>", 1)[0])


def pick(obj, names):
    return {k: obj[k] for k in names.split() if k in obj}


def routes(key, row, policy):
    if key in CURRENT or key in OLD:
        check(row["coverage"] in ("partial", "full") and policy == "metric", "metric policy")
        if key in OLD:
            return "research", "previous"
        if row["coverage"] == "partial":
            return "research", "partial"
        return "metrics", "selected"
    check(key in STUDIES and STUDIES[key] == policy, "study policy")
    return ("aggregates", "derived") if key == "dev" else ("research", "restricted")


def partition(data, output=None):
    """Audit all citations, materializing only the requested records in CLI use."""
    review = data["review"]
    sources = review["sources"]
    check(data["schema"] == "agent-watch.questions.3" and not data["unavailable"]
          and review["approved_for_release"] is False, "incomplete review")
    check(sha256(encode([s["rule"] for s in sources]).encode()).hexdigest()
          == review["rights_digest"] == FILES["rights"], "unreviewed rights")
    studies = {p["key"]: p["study"] for p in data["studies"]}
    check(set(studies) == set(STUDIES) and len(studies) == len(data["studies"])
          and set(data["editions"]) == set(CURRENT) | set(OLD), "source set")
    groups = {name: dict(schema="agent-watch.review-artifact.1", layer=name,
                         approved_for_release=False, sources={}, records=[])
              for name in OUTPUTS if output is None or output == name}
    seen, counts, reasons, totals = set(), Counter(), Counter(), Counter()

    def add(key, source, row, context):
        name, reason = routes(key, row, source["state"])
        ref = row["citation"]
        check(ref and ref not in seen, "duplicate observation")
        seen.add(ref)
        counts[source["key"]] += 1
        reasons[reason] += 1
        totals[name] += 1
        if name not in groups:
            return
        target = groups[name]
        if name == "research":
            payload = dict(row, reason=reason)
        elif name == "metrics":
            payload = pick(row, METRIC)
        else:
            payload = pick(row, AGG)
        target["records"].append(dict(payload, origin=key, **context))
        if key not in target["sources"]:
            if key in studies:
                doc = studies[key]
                info = dict(credit=doc["credit"], references=[
                    pick(v, "title url commit sha256 scope") for v in doc["sources"]])
            else:
                info = pick(data["editions"][key]["source"],
                            "credit edition unit sha256 transformation url")
            if key == "dev":
                info["transformation"] = (
                    "Monthly PR cohorts in public repositories with over 100 stars. "
                    "Merged within [0, 168) hours of creation. Changes in percentage points.")
            target["sources"][key] = dict(info, conditions=source["rule"], publish=False)

    for s in sources:
        owner = s["key"]
        check(s["publish"] is False and owner == s["rule"]["key"]
              and s["state"] == s["rule"]["state"], "unexpected status")
        for key, digest in s["pins"].items():
            if key in studies:
                doc = studies[key]
                check(owner == key == doc["id"] and doc["digest"] == digest, "study pin")
                for group in doc["groups"]:
                    for win in group["windows"]:
                        for row in win["rows"]:
                            add(key, s, row, dict(group=group["title"], period=win["time"],
                                                  source_index=win["source"]))
            else:
                doc = data["editions"][key]
                check((CURRENT | OLD)[key] == owner and doc["digest"] == digest, "edition pin")
                for row in doc["rows"]:
                    add(key, s, row, {})
        check(counts[owner] == s["count"], "incomplete source")
    check(reasons == dict(selected=378, derived=119, previous=210, partial=21,
                          restricted=284), "unreviewed split")
    manifest = dict(schema="agent-watch.partition.1", approved_for_release=False,
                    total=len(seen), reasons=dict(reasons),
                    counts=dict(totals))
    return groups, manifest


def comparison(folder, data):
    result = {}
    for key, (file, digest) in INPUTS.items():
        raw = read_pinned(folder / file, digest)
        result[key] = raw if key == "notice" else json.loads(raw)
    studies = {p["key"]: p["study"] for p in data["studies"]}
    nia = [(int(w["time"][:4]), r["value"], r["estimated"], r["population"], r["ci95"])
           for g in studies["kr"]["groups"] for w in g["windows"] for r in w["rows"]]
    rows = result["kr"]["rows"]
    check(nia == [(r["year"], r["nia"], r["users"], r["population"], r["nia_ci95"])
                  for r in rows], "NIA mismatch")
    pct = {(r["year"], r["code"]): r["nia"] for r in rows}
    check(all(pct[r["year"], r["code"]] == r["nia"] for r in result["oecd"]["rows"]),
          "OECD mapping")
    ref = [(w["time"][:7], r["merged"], r["eligible"])
           for w in studies["dev"]["groups"][1]["windows"] for r in w["rows"]
           if r["label"] == "Copilot"]
    dev = result["dev"]
    check(ref == [(m["month"], m["aid"]["n"], m["aid"]["d"]) for m in dev["months"]],
          "Copilot baseline mismatch")
    for m in [dev["total"], *dev["months"]]:
        for full, only in (("aid", "a_only"), ("logs", "b_only")):
            for field in ("n", "d"):
                check(m[full][field] == m["joint"][field] + m[only][field], "PR residual")
    support = result["support"]
    check(support["trend"] == "hold" and support["direct_matches"] == 0
          and support["delta_pp"] is None and support["overlapping_months"] == [9, 6],
          "incompatible service windows")
    return result


def build(path, output, evidence=None):
    data = baseline(path)
    groups, manifest = partition(data, output)
    if output in ("metrics", "aggregates", "manifest"):
        check(evidence is None, "comparison inputs disallowed for this output")
        return encode(manifest if output == "manifest" else groups[output])
    check(output in ("reader", "research") and evidence is not None, "need --evidence")
    extra = comparison(evidence, data)
    if output == "research":
        return encode(dict(groups["research"], comparison=extra))
    return render(dict(data, schema="agent-watch.questions.4",
                       comparison=extra, partition=manifest))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("--output", required=True, choices=(*OUTPUTS, "reader", "manifest"))
    parser.add_argument("--evidence", type=Path)
    args = parser.parse_args()
    try:
        result = build(args.baseline, args.output, args.evidence)
    except (OSError, ValueError, KeyError, TypeError, IndexError) as exc:
        parser.error(str(exc))
    sys.stdout.buffer.write((result + "\n").encode())


if __name__ == "__main__":
    main()
