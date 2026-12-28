"""Current local reading for one issue. Only the trusted host advances this checkpoint."""
import json
import sqlite3

import catalog
import coordinator
import observation
import reading_index
from editions import fingerprint, token
from editorial import replay
from model import check, digest, encode, normalize
from reading_changes import classify
from revisions import assess


def _row(db, issue):
    return db.execute("SELECT * FROM readings WHERE issue=?", (token(issue),)).fetchone()


def _store(db, spec, state, candidate=None, outlook=None):
    item = spec["bundle"]["bulletin"]
    checkpoint = digest([spec, state, candidate, outlook])
    db.execute("""INSERT INTO readings(issue,pin,spec,checkpoint,state,candidate,outlook) VALUES(?,?,?,?,?,?,?)
                  ON CONFLICT(issue) DO UPDATE SET pin=excluded.pin, spec=excluded.spec,
                  checkpoint=excluded.checkpoint,state=excluded.state,candidate=excluded.candidate,
                  outlook=excluded.outlook""",
               (item["arrival"]["issue"], digest(item), encode(spec), checkpoint, state, candidate, outlook))
    return checkpoint


def _extends(before, after):
    events = before["events"]
    check(after["roles"] == before["roles"] and len(after["events"]) > len(events)
          and after["events"][:len(events)] == events, "journal must extend current history")
    for key, source in before["sources"].items():
        later = after["sources"][key]
        prior = source["releases"]
        check(dict(later, releases=later["releases"][:len(prior)]) == source, "source history changed")


def _pages(db, issue, spec, graph, *, current_read=False):
    bundle, journal = spec["bundle"], spec["journal"]
    pin = digest(bundle["bulletin"])
    current = coordinator._latest(db, issue)
    if not current or current["withdrawn"] or current["pin"] != pin:
        return None
    offices = coordinator._accepted(db, pin)
    if not offices:
        return None
    inbox = db.execute("SELECT inbox FROM offices WHERE name=?", (min(offices),)).fetchone()[0]
    opted_in = "observation" in bundle["context"]
    # Only an already admitted observation can outlive its method reference.
    # Admission and replacement still require a matching, unique context node.
    pages = catalog.project(inbox, bundle, digest(bundle), journal, digest(journal), graph,
                            allow_context_hold=current_read and opted_in)
    if pages and opted_in:
        pages["observation"] = observation.project(bundle, pages)
    return pages


def advance(path, spec, expected, graph, previous=None):
    """Append trusted journal events. The caller cannot supply a different history to readers."""
    spec = json.loads(encode(spec))
    check(set(spec) == {"bundle", "journal"} and digest(spec) == fingerprint(expected),
          "unrecognized input")
    b, j = spec["bundle"], spec["journal"]
    issue = token(b["bulletin"]["arrival"]["issue"])
    desk = replay(j, digest(j))
    state = desk.status(issue)
    with coordinator._open(path, True) as db:
        row = _row(db, issue)
        candidate = outlook = None
        if row:
            prior = coordinator.reading_spec(row)
            check(row["checkpoint"] == previous and row["state"] != "withdrawn", "stale update")
            _extends(prior["journal"], j)
            candidate = row["candidate"]
            if digest(b["bulletin"]) == row["pin"]:
                outlook = row["outlook"]
                check(dict(b, edition_sha=prior["bundle"]["edition_sha"]) == prior["bundle"],
                      "changed reading metadata")
            else:
                check(candidate == digest(normalize(b["packet"])) and state == "available",
                      "release must match the reviewed candidate")
                candidate = None
        else:
            check(previous is None and state == "available", "expected initial approved reading")
        if state == "available":
            check(_pages(db, issue, spec, graph) is not None, "approval or matching edition missing")
            if candidate:
                state = "hold"
        return _store(db, spec, state, candidate, outlook)


def compare(path, issue, previous, packet, expected, next_month=None):
    """Freeze the reading and unconsumed news handoff together when historical inputs drift."""
    packet = json.loads(encode(packet))
    with coordinator._open(path, True) as db:
        row = _row(db, issue)
        spec = coordinator.reading_spec(row)
        # An incomplete historical replacement may itself be superseded. Never reopen
        # an issue here, even if a later packet restores the original numbers.
        replacing = row["state"] == "hold" and row["candidate"] is not None
        check(row["checkpoint"] == previous and (row["state"] == "available" or replacing),
              "stale comparison")
        bundle = spec["bundle"]
        outcome = assess(bundle, digest(bundle), packet, expected, next_month)
        receipt = dict(sequence=packet["sequence"], revision=packet["revision"], pin=expected,
                       month=next_month, status=outcome["next"]["status"])
        if row["outlook"]:
            last = json.loads(row["outlook"])
            # A retry of the same release can populate a pre-discovery receipt.
            if receipt != {k: v for k, v in last.items() if k != "events"}:
                check(packet["sequence"] > last["sequence"] and packet["revision"] != last["revision"],
                      "stale or conflicting comparison")
        if "observation" in bundle["context"]:
            receipt["events"] = classify(bundle, packet, next_month)
        receipt = encode(receipt)
        if outcome["requires_review"] or replacing:
            rows = [r for r in packet["rows"] if r["month"] in outcome["months"]]
            candidate = normalize(dict(packet, rows=rows, row_count=len(rows))) if rows else None
            checkpoint = _store(db, spec, "hold", digest(candidate), receipt)
        else:
            checkpoint = _store(db, spec, "available", outlook=receipt)
        return dict(checkpoint=checkpoint, reading_held=bool(outcome["requires_review"] or replacing),
                    **outcome)


def _snapshot(path, issue, graph, *, notices=False):
    """Read pages and their comparison from one coordinator checkpoint."""
    with coordinator._open(path) as db:
        row = _row(db, issue)
        spec = coordinator.reading_spec(row)
        state = row["state"]
        outlook = json.loads(row["outlook"]) if row["outlook"] else None
        if state != "available":
            # The only content visible across a source hold is the change class.
            # Rights, missing approvals and intake vetoes never expose that detail.
            report = None
            if notices and "observation" in spec["bundle"]["context"]:
                if state == "withdrawn":
                    report = reading_index.changes(state)
                elif (row["candidate"] and outlook and
                      replay(spec["journal"], digest(spec["journal"])).status(issue) == "available" and
                      coordinator.current_pin(db, issue) == row["pin"]):
                    report = reading_index.changes(state, outlook)
            return state, None, report
        pages = _pages(db, issue, spec, graph, current_read=True)
        if pages is None:
            return "hold", None, None
        if outlook:
            for name in catalog.PATHS.keys() & pages.keys():
                pages[name]["citation"]["next_comparison"] = outlook["status"]
        return "available", pages, outlook


def read(path, issue, graph):
    """Read only from the shared host. Never take a journal from the requesting client."""
    state, pages, _ = _snapshot(path, issue, graph)
    return state, pages


def response(path, issue, graph, url, method="GET", shell=None, *, review=None, review_pin=None):
    """Model one no-store request. Keep historical snapshots outside this interface."""
    def reply(status, body="", mime="application/json", alternate=None):
        return dict(status=status, cache="no-store", mime=mime, alternate=alternate,
                    body="" if method == "HEAD" else body)

    if method not in ("GET", "HEAD"):
        return reply(405)
    route = url.removesuffix(".json")
    name = next((k for k, v in catalog.PATHS.items() if route == v), None)
    if route == observation.CURRENT or observation.PINNED.fullmatch(route):
        name = "observation"
    discovery = reading_index.route(url)
    if name is None and not discovery:
        return reply(404)
    try:
        state, pages, detail = _snapshot(path, issue, graph, notices=url == reading_index.CHANGES)
        if pages is None and detail is not None:
            return reply(200, encode(detail))
        if pages is not None and (discovery or url == reading_index.INDEX):
            if "observation" in pages:
                docs = reading_index.documents(pages["observation"], graph, review=review,
                                               review_pin=review_pin, outlook=detail,
                                               context_current="news" in pages)
                if url == reading_index.INDEX:
                    pages[name]["discovery"] = docs[url]["discovery"]
                elif url in docs:
                    return reply(200, encode(docs[url]))
            if discovery:
                return reply(404)
    except (OSError, sqlite3.Error, KeyError, TypeError, ValueError, IndexError):
        state, pages = "unavailable", None
    if pages is not None and name == "news" and "news" not in pages:
        state, pages = "context_hold", None
    if pages is None:
        code = 410 if state == "withdrawn" else 503
        if url.endswith(".json"):
            return reply(code, encode(dict(status=state, publication=False, simulation=True,
                                           usable=False, retry=code == 503)))
        from reading_room import unavailable
        return reply(code, unavailable(state, "" if name == "observation" else url, shell), "text/html")
    if name == "observation":
        record = pages.get(name)
        if not record or route not in (observation.CURRENT, observation.path(record)):
            if record and not url.endswith(".json") and observation.PINNED.fullmatch(route):
                from reading_room import unavailable
                return reply(404, unavailable("missing_edition", ""), "text/html")
            return reply(404)
        if url.endswith(".json"):
            return reply(200, encode(record))
        from reading_room import render_observation
        return reply(200, render_observation(record), "text/html", observation.path(record) + ".json")
    if url.endswith(".json"):
        return reply(200, encode(pages[name]))
    from reading_room import render
    return reply(200, render(pages, name, shell, current=True), "text/html", url + ".json")
