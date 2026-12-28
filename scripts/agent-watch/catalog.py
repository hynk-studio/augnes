"""One reviewed monthly comparison, projected into private HTML and JSON views."""
from datetime import date
from urllib.parse import urlsplit

import intake
import ledger
from contrast import cell
from editions import fingerprint, string, token
from editorial import replay
from model import BASIS, check, comparison, digest, encode, normalize, number


PATHS = {"overview": "/agent-watch", "article": "/agent-watch/article",
         "evidence": "/agent-watch/evidence", "news": "/agent-watch/news"}


def link(value):
    parts = urlsplit(string(value))
    check(parts.scheme == "https" and parts.hostname and "@" not in parts.netloc
          and "\\" not in value and not any(c.isspace() for c in value), "invalid citation")
    return value


def measures(packet, question, count):
    """Two equal topic sets, same observation basis. Retain the exact sums in basis points."""
    number(count, 2, 200)
    months = (question["start"], question["end"])
    groups = {m: {} for m in months}
    bases = set()
    for row in packet["rows"]:
        if any(row[k] != question[k] for k in ("metric", "product", "geo")):
            continue
        if row["month"] in groups:
            groups[row["month"]][row["topic_id"]] = row
            bases.add(tuple(row[k] for k in BASIS if k != "label"))
    left, right = groups.values()
    check(len(bases) == 1 and len(left) == count and left.keys() == right.keys(),
          "incomplete or mixed comparison pool")
    pairs = {k: comparison(left[k], right[k]) for k in left}
    check(all(not p["reasons"] for p in pairs.values()), "incomparable topic")
    totals = [sum(r["value_bp"] for r in pool.values()) for pool in groups.values()]
    check(all(totals), "no displayed total")
    out = []
    for key in left:
        a, b = left[key], right[key]
        x, y = [cell(pool[key]["value_bp"], total,
                     [v["value_bp"] for k, v in pool.items() if k != key])
                for pool, total in zip(groups.values(), totals)]
        change = y[0] - x[0]
        delta = pairs[key]["delta_bp"]
        flip = change * delta < 0
        out.append(dict(topic=key, label=a["label"], published_bp=[a["value_bp"], b["value_bp"]],
                        delta_bp=delta, within_pct=[round(float(z[0]), 6) for z in (x, y)],
                        within_delta_pp=round(float(change), 6), reverses=flip,
                        survives_rounding=flip and abs(delta) > 1 and (x[2] < y[1] or y[2] < x[1]),
                        featured=key == question["topic_id"]))
    return dict(months=list(months), displayed_total_bp=totals,
                topics=sorted(out, key=lambda r: (-r["published_bp"][1], r["topic"])))


def context_record(meta, graph, *, allow_hold=False):
    node_id = token(meta["record_id"])
    expected = fingerprint(meta["record_digest"])
    nodes = graph.get("nodes") if isinstance(graph, dict) else None
    rows = []
    if isinstance(nodes, list) and all(isinstance(x, dict) and "id" in x for x in nodes):
        rows = [x for x in nodes if x["id"] == node_id]
    if len(rows) != 1 or digest(rows[0]) != expected:
        check(allow_hold, "changed context record")
        return None
    node = rows[0]
    return dict(id=node_id, date=date.fromisoformat(node["date"]).isoformat(),
                title=string(node["title"]), source=string(node["source"]), url=link(node["url"]),
                summary=string(node["summary"]), relation="method_context",
                explanation=string(meta["relation"]), html="/news-watch/ai-history#" + node_id,
                json="/news-watch/ai-history.json")


def project(inbox, bundle, pin, journal, journal_pin, graph, *, allow_context_hold=False):
    """Pins are host-supplied. Check both independent decisions on every read."""
    check(digest(bundle) == fingerprint(pin), "unrecognized reading bundle")
    item = bundle["bulletin"]
    desk = replay(journal, journal_pin)
    records = [r for r in intake.inspect(inbox) if r["pin"] == digest(item)]
    if len(records) != 1 or records[0]["state"] != "accepted":
        return None
    a = item["arrival"]
    issue, source = a["issue"], a["source_id"]
    if (not desk.history.get(issue) or desk.status(issue) != "available"
            or not hasattr(desk, "versions")):
        return None
    current = desk.history[issue][-1]
    if current["seal"] != fingerprint(bundle["edition_sha"]):
        return None
    spec = desk.versions.get((source, a["version"]), {})
    if (spec.get("bulletin") != item["sources"][source]["releases"][0]["bulletin"]
            or desk.active[source]["analysis"] != spec["bulletin"]["analysis"]):
        return None
    observation = records[0]["observation_id"]
    check(observation == item["observation_id"] == "aw-" + spec["bulletin"]["extract"],
          "unmatched observation")
    if not any(m["file_id"] == desk.active[source]["file_id"]
               and m["extract"] == "sha256:" + spec["bulletin"]["extract"]
               for m in desk.cases[issue]["matches"]):
        return None
    packet = normalize(bundle["packet"])
    assessment = item["assessment"]
    q = assessment["question"]
    check(ledger.evaluate(packet, q) == assessment and not assessment["answer"]["reasons"]
          and assessment["question_id"] in desk.proposals[current["proposal"]]["pins"]
          and a["proofs"] == {assessment["question_id"]: digest(packet["rows"])},
          "different comparison or supporting rows")
    edition = current["edition"]
    check(all(c["source"] == a["url"] and c["revision"] == a["version"]
              for c in edition["claims"]), "unrelated article")
    meta = bundle["context"]
    data = measures(packet, q, meta["topic_count"])
    docs = dict(release=link(meta["release_url"]), definitions=link(meta["definitions_url"]),
                original=link(a["url"]), sha256=fingerprint(a["checksum"]), bytes=a["size"],
                revision=a["version"], attribution=string(meta["attribution"]))
    primary = assessment["inputs"][0]
    supporting = []
    for metric, label in meta.get("supporting", {}).items():
        extra = ledger.evaluate(packet, dict(q, metric=metric))
        check(not extra["answer"]["reasons"], "incomparable supporting series")
        supporting.append(dict(metric=string(metric), label=string(label),
                               denominator=extra["inputs"][0]["denominator"],
                               values_bp=[row["value_bp"] for row in extra["inputs"]]))
    citation = dict(series=string(meta["series"]), scope=string(meta["scope"]),
                    published=date.fromisoformat(item["document"]["published"]).isoformat(),
                    months=data["months"], issue=issue, revision=edition["revision"],
                    edition_sha256=current["seal"])
    citation.update(action=edition["action"], issued=edition["issued"])
    if "checked_on" in meta:
        checked = date.fromisoformat(meta["checked_on"]).isoformat()
        check(checked >= citation["published"], "check precedes release")
        citation["source_checked"] = checked
    if edition["action"] == "correct":
        prior = desk.history[issue][-2]["edition"]
        changed = {k for c in edition["claims"] for k in c
                   if not any(p["id"] == c["id"] and p.get(k) == c[k] for p in prior["claims"])}
        if [c["id"] for c in prior["claims"]] != [c["id"] for c in edition["claims"]]:
            changed.add("sections")
        citation.update(replaces=prior["revision"], changed_fields=sorted(changed))
    links = {k: dict(html=v, json=v + ".json") for k, v in PATHS.items()}
    data.update(units="bp = 0.01 percentage point, pct = percent, pp = percentage points",
                rounding="Vary each published input independently by ±0.005 pp.",
                basis="Within percentages use the sum of all displayed topics before filtering.")
    context = context_record(meta, graph, allow_hold=allow_context_hold)
    parts = dict(overview=data, article=dict(claims=edition["claims"]),
                 evidence=dict(months=data["months"], sources=docs, label=primary["label"], metric=q["metric"], topic=q["topic_id"],
                               unit=primary["unit"], denominator=primary["denominator"], supporting=supporting,
                               published_bp=[r["value_bp"] for r in assessment["inputs"]],
                               displayed_total_bp=data["displayed_total_bp"],
                               count=len(data["topics"]), formula="100 * published_bp / displayed_total_bp",
                               rounding="Each displayed input varies by 0.005 percentage points. "
                                        "This does not measure sampling or classification error."),
                 news=dict(observation=dict(id=observation, kind="private_baseline",
                                            fact=string(item["document"]["fact"]), url=docs["release"]),
                           context=context))
    if context is None:
        del parts["news"], links["news"]
    return {page: dict(schema="augnes.agent-watch.preview.v1", page=page, simulation=True,
                       publication=False, citation=citation, links=links, data=payload)
            for page, payload in parts.items()}


def response(path, method, inbox, bundle, pin, journal, journal_pin, graph, shell=None):
    """Local request model only. The host must supply the current journal and its pin."""
    def result(status, body="", mime="application/json", alternate=None):
        return dict(status=status, cache="no-store", mime=mime, alternate=alternate,
                    body="" if method == "HEAD" else body)

    if method not in ("GET", "HEAD"):
        return result(405)
    key = next((k for k, url in PATHS.items() if path in (url, url + ".json")), None)
    if not key:
        return result(404)
    pages = project(inbox, bundle, pin, journal, journal_pin, graph)
    if not pages:
        return result(410, encode({"status": "unavailable", "publication": False}))
    if path.endswith(".json"):
        return result(200, encode(pages[key]))
    from reading_room import render
    return result(200, render(pages, key, shell), "text/html", path + ".json")
