"""Build a private, offline question reader from reviewed World visit archives.

A series is a closed run of invited, free-choice visits. Its adapter must verify
subject continuity, question identity, actual menus, action order, edit meaning
and permissions. A key is a question, not a recycled candidate or a topic tag.
Never feed the output to a public release pipeline. No network or server.
"""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re

from reselection import RateBounds, Visit, assess, direction_evidence


SCHEMA = "augnes.agent-watch.world.v1"
ITEM_FIELDS = ("candidate", "key", "title", "cue", "open", "inspect", "edit", "watch",
               "article", "note", "proof", "listed", "answer")
CLOSED = ("up", "equal", "down")


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(",", ":"))


def digest(obj):
    return sha256((SCHEMA + "\n" + encode(obj)).encode()).hexdigest()


def require(valid, message):
    if not valid:
        raise ValueError(message)


def visit(row):
    require(row["series"] and row["reader"] and row["limit"] > 0, "incomplete visit")
    require(re.fullmatch(r"[0-9a-f]{64}", row["entry"]), "missing screen digest")
    items = row["items"]
    codes = [x["candidate"] for x in items]
    require(len(codes) == len(set(codes)), "duplicate candidate")
    opens = sorted((i["open"], i["key"]) for i in items if i["open"] is not None)
    seq = [i[k] for i in items for k in ("open", "inspect", "edit", "watch") if i[k] is not None]
    require(all(type(n) is int and n > 1 for n in seq) and len(seq) == len(set(seq)), "event order")
    v = Visit(row["series"], row["reader"], row["issue"], tuple(i["key"] for i in items),
              tuple(key for _, key in opens), row["limit"], "free", True)
    require(v.restriction() is None, "missing competing choice")
    return v


def rate(x):
    return RateBounds(*x) if x is not None else None


def evidence(v, x):
    shown, proof = rate(x["listed"]), rate(x["proof"])
    require(not x["edit"] or shown or (x["open"] and x["open"] < x["edit"]), "unseen edit")
    require(not x["inspect"] or (x["open"] and x["open"] < x["inspect"]), "unopened inspection")
    require(not proof or x["inspect"], "unseen outcome")
    require(bool(x["article"]) == bool(x["edit"]), "missing edit provenance")
    require(bool(x["note"]) == bool(x["watch"]), "missing note provenance")
    require(not x["watch"] or (x["open"] and x["open"] < x["watch"]), "unopened note")
    if shown:
        r = direction_evidence(v, x["key"], listed=shown, inspected=proof)
        require(r["excluded"] is None, "invalid listing protocol")
    at_edit = proof if x["edit"] and proof and x["inspect"] < x["edit"] else shown
    if x["answer"] is not None:
        require(x["edit"] and at_edit and at_edit.direction() == x["answer"], "unsupported answer")
    seen = proof or shown
    return seen.direction() if seen else None


def counts(records):
    def count(field):
        return sum(bool(r[field]) for r in records)
    return dict(offered=len(records), opened=count("open"), inspected=count("inspect"),
                edited=count("edit"), noted=count("watch"),
                eligible=sum(r["reselected"] is not None for r in records),
                reselected=count("reselected"), returned=count("returned"),
                evaluated=count("direction"),
                pending=sum(r["direction"] == "open" for r in records),
                held=sum(r["answer"] == "open" for r in records),
                resolved=sum(r["answer"] in CLOSED for r in records),
                new_direction=count("new_direction"),
                from_list=sum(r["answer"] in CLOSED and not r["open"] for r in records),
                exact=sum(bool(r["proof"] and r["proof"][3] == 0) for r in records))


def project(series_id, rows, sources, labels):
    """One point per offered question and issue. Absence never becomes a zero."""
    previous, history, titles = {}, {}, {}
    grouped = defaultdict(list)
    issues = set()
    for row in sorted(rows, key=lambda r: (r["issue"], r["reader"])):
        v = visit(row)
        issues.add(v.edition)
        old = previous.get(v.subject)
        if old:
            require(old.edition < v.edition, "duplicate visit")
        previous[v.subject] = v
        for pos, item in enumerate(row["items"], 1):
            x = {field: item[field] for field in ITEM_FIELDS}
            k, title = x.pop("key"), x.pop("title")
            require(re.fullmatch("[A-Za-z0-9_-]+", k) and title and title == titles.setdefault(k, title),
                    "question identity changed")
            prior = history.get((v.subject, k))
            adjacent = prior and prior["issue"] + 1 == v.edition
            opened = k in v.opened
            reselected = None
            if adjacent and k in old.opened:
                result = assess(old, v, k)
                require(result in ("reselected", "not_selected"), "ineligible followup")
                reselected = result == "reselected"
            # A return requires documented opportunities during the break.
            last = prior["last_open"] if adjacent else None
            before = prior["direction"] if adjacent else None
            direction = evidence(v, item)
            if before and direction:
                a = rate(prior["proof"] or prior["listed"])
                b = rate(x["listed"] or x["proof"])
                require((a.total, a.reference) == (b.total, b.reference)
                        and a.successes <= b.successes and a.upper >= b.upper,
                        "non-comparable cumulative series")
            x.update(reader=v.subject, issue=v.edition, source=row["source"], member=row["member"],
                     entry=row["entry"], arm=row["arm"], limit=v.limit, candidates=len(v.menu),
                     position=pos, rank=v.opened.index(k)+1 if opened else None,
                     previous_watch=bool(prior["watch"]) if adjacent else None,
                     reselected=reselected, returned=bool(last and opened and last < v.edition-1),
                     last_open=v.edition if opened else last, direction=direction,
                     new_direction=before == "open" and direction in CLOSED,
                     gained_on_inspection=bool(x["listed"] and x["proof"]
                                               and rate(x["listed"]).direction() == "open"
                                               and direction in CLOSED) if x["listed"] and x["inspect"] else None)
            history[v.subject, k] = x
            grouped[k, v.edition].append(x)
    questions = {}
    for (k, issue), records in sorted(grouped.items()):
        names = labels.get(k, {})
        q = questions.setdefault(k, dict(title=titles[k], ko=names.get("ko", titles[k]),
                                         en=names.get("en", titles[k]), points=[]))
        summary = counts(records)
        ids = sorted({r["source"] for r in records})
        point = dict(issue=issue, records=records, counts=summary,
                     state="active" if summary["opened"] else "no_opening",
                     interest_ended=None, source_sha256={i:sources[i]["sha256"] for i in ids})
        token = digest([series_id, k, q["title"], q["ko"], q["en"], point])
        point["citation"] = f"aw:{series_id}:{k}:{issue}:{token}"
        q["points"].append(point)
    return dict(issues=sorted(issues), questions=questions)


def build(rows, sources, labels):
    grouped = defaultdict(list)
    for row in rows:
        require(re.fullmatch("[A-Za-z0-9_-]+", row["series"]), "invalid series")
        require(re.fullmatch("[0-9a-f]{64}", sources[row["source"]]["sha256"]), "unpinned source")
        grouped[row["series"]].append(row)
    require(grouped, "no verified observations")
    series = {k:project(k, v, sources, labels.get(k, {})) for k, v in grouped.items()}
    result = dict(schema=SCHEMA, visibility="private", scope="invited_simulation",
                  corrections="offline_unchecked", series=series, sources=sources,
                  counts_unit="one reader offered one question in one issue",
                  bounds_fields=["total", "reference", "observed", "pending"])
    return dict(result, edition_sha256=digest(result))


def render(document, language="en"):
    """Use the very same JSON values for the file, the screen and the excerpt."""
    require(language in ("en", "ko") and document["visibility"] == "private", "private reader only")
    here = Path(__file__).parent
    template = (here / "world.html").read_text(encoding="utf-8")
    data = encode(document).replace("<", "\\u003c")
    return (template.replace("@@lang@@", language)
            .replace("@@css@@", (here / "world.css").read_text(encoding="utf-8"))
            .replace("@@js@@", (here / "world.js").read_text(encoding="utf-8"))
            .replace("@@data@@", data))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("reviewed", type=Path)
    p.add_argument("destination", type=Path)
    p.add_argument("--lang", choices=("en", "ko"), default="en")
    args = p.parse_args()
    src = json.loads(args.reviewed.read_bytes())
    doc = build(src["visits"], src["sources"], src["labels"])
    page = render(doc, args.lang)
    args.destination.mkdir(mode=0o700, parents=True, exist_ok=False)
    (args.destination / "index.html").write_text(page, encoding="utf-8")
    (args.destination / "world.json").write_text(encode(doc), encoding="utf-8")


if __name__ == "__main__":
    main()
