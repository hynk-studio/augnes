"""One private release check. A caller supplies the transport. No host or publication writes."""
from contextlib import closing, contextmanager
import csv
from hashlib import sha256
from http.client import HTTPException
from io import StringIO
import json
from pathlib import Path
import sqlite3

import delivery_extract
from editions import fingerprint
from ledger import new_file
from model import check, digest, encode, number
import public_support
import release_update as update

# Identity of the complete normalized manifest used with the approved selection.
BASE = "ad962cd18becdd1821ed815948950b7220d1f516acdfe7efee7a7f772d334268"
APP = 1096230718
FILES = tuple(s + ".csv" for s in update.SOURCES.values())
SCHEMA = f"""
PRAGMA application_id = {APP};
PRAGMA user_version = 1;
CREATE TABLE runs (
    id INTEGER PRIMARY KEY, started TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    state TEXT NOT NULL, report TEXT
) STRICT;
CREATE TABLE deliveries (revision TEXT PRIMARY KEY, checksum TEXT NOT NULL) STRICT;
CREATE TABLE parts (
    id TEXT PRIMARY KEY, checksum TEXT NOT NULL, selected BLOB NOT NULL
) STRICT;
CREATE TABLE reviews (
    proposal TEXT PRIMARY KEY, disposition TEXT NOT NULL,
    recorded TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
"""


@contextmanager
def _open(path):
    path = Path(path)
    if not path.exists():
        try:
            with new_file(path) as temp, closing(sqlite3.connect(temp)) as db:
                db.executescript(SCHEMA)
        except FileExistsError:
            pass
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=rw", uri=True)) as db:
        check(db.execute("PRAGMA application_id").fetchone() == (APP,) and
              db.execute("PRAGMA user_version").fetchone() == (1,), "unexpected inbox database")
        yield db


@contextmanager
def _writer(db, ticket):
    # A slow or interrupted poll may never publish a result over a newer check.
    with db:
        db.execute("BEGIN IMMEDIATE")
        check(db.execute("SELECT MAX(id) FROM runs").fetchone() == (ticket,), "superseded check")
        yield


def _combine(baseline, replacements):
    out = StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(update.HEADER)
    for name in FILES:
        rows = csv.reader(StringIO(replacements.get(name, baseline).decode(), newline=""), strict=True)
        check(next(rows, None) == update.HEADER, "invalid selection")
        writer.writerows(row for row in rows if row[0] == name[:-4] and row[2:4] == ["GLOBAL", "request"])
    return out.getvalue().encode()


def _collect(db, ticket, hub, report, candidate, sizes, budget):
    replacements = {}
    for name in report["changed_files"]:
        item = candidate["files"][name]
        size = sizes[name]
        number(size, 1, delivery_extract.LIMITS[name][1])
        key = digest([name, candidate["release"], item, size])
        hit = db.execute("SELECT selected,checksum FROM parts WHERE id=?", (key,)).fetchone()
        if hit and digest([key, sha256(hit[0]).hexdigest()]) == hit[1]:
            replacements[name] = hit[0]
            report["cached"].append(name)
            continue
        if size > budget:
            report["missing"].append(name)
            continue
        budget -= size
        report["requested"].append(name)
        with hub.stream(candidate["revision"], name, size) as source:
            data = delivery_extract.extract(source, name, candidate)
        with _writer(db, ticket):
            db.execute("INSERT OR REPLACE INTO parts VALUES (?,?,?)",
                       (key, digest([key, sha256(data).hexdigest()]), data))
        replacements[name] = data
        report["collected"].append(name)
    return replacements


def _inspect(db, ticket, hub, baseline, selection, budget, watchlist, report):
    report["step"] = "baseline"
    base = update._manifest(baseline, public_support.REVISION)
    check(base["normalized_sha256"] == BASE and sha256(selection).hexdigest() == public_support.SELECTION,
          "unexpected baseline")
    report["step"] = "supplier_metadata"
    revision, raw, sizes = hub.inspect()
    report["revision"] = revision
    report["step"] = "release_definition"
    meta = update.supplier.metadata(raw, revision)
    report["observed_release"] = meta["release"]
    with _writer(db, ticket):
        checksum = sha256(raw).hexdigest()
        db.execute("INSERT OR IGNORE INTO deliveries VALUES (?,?)", (revision, checksum))
        check(db.execute("SELECT checksum FROM deliveries WHERE revision=?", (revision,)).fetchone()
              == (checksum,), "repository revision changed")
    if meta["guide"] != update.supplier.GUIDE or meta["method"] != update.supplier.METHOD:
        report.update(state="definition_review", guide_digest=meta["guide"], method=meta["method"])
        return
    candidate = update._manifest(raw, revision)
    refs = dict(previous_revision=public_support.REVISION, incoming_revision=revision)
    spec = update.compare(baseline, raw, **refs)
    report.update(release=candidate["release"], manifest=candidate["normalized_sha256"],
                  added_months=spec["added_months"], changed_files=spec["changed_files"])
    if spec["state"] == "unchanged":
        report["state"] = "unchanged"
        return
    report["bytes_by_file"] = {k: sizes[k] for k in spec["changed_files"]}
    report["step"] = "delivery"
    parts = _collect(db, ticket, hub, report, candidate, sizes, budget)
    if report["missing"]:
        report["state"] = "awaiting_collection"
        return
    report["step"] = "comparison"
    proposal = update.compare(baseline, raw, **refs, previous_extract=selection,
                              incoming_extract=_combine(selection, parts), watchlist=watchlist)
    check(proposal["state"] == "pending", "expected a release proposal")
    report.update(state="review_pending", proposal=proposal["proposal"], comparison=proposal)


def run(path, hub, baseline, selection, *, budget=0, watchlist=None, decision=None):
    """Recheck current metadata on every call. Decisions never trigger file downloads."""
    number(budget, 0, sum(limit for _, limit in delivery_extract.LIMITS.values()))
    if decision is not None:
        action, pin = decision
        check(action in ("reviewed_preview", "dismissed") and budget == 0, "invalid review action")
        fingerprint(pin)
    with _open(path) as db:
        with db:
            ticket = db.execute("INSERT INTO runs(state) VALUES ('checking')").lastrowid
        report = dict(schema="augnes.agent-watch.inbox.v1", run=ticket, scope="private",
                      publication_authorized=False, requested=[], collected=[], cached=[], missing=[])
        try:
            _inspect(db, ticket, hub, baseline, selection, budget, watchlist, report)
            report.pop("step")
        except (OSError, HTTPException) as exc:
            # Never record the transport exception, which might contain a signed URL.
            report.update(state="interrupted", retry_after_seconds=getattr(exc, "wait_seconds", None))
        except (ValueError, KeyError, TypeError, IndexError, csv.Error, RecursionError):
            report.update(state="hold", reason="Check release definition, source integrity and baseline.")
        with _writer(db, ticket):
            proposal = report.get("proposal")
            if proposal:
                row = db.execute("SELECT disposition FROM reviews WHERE proposal=?", (proposal,)).fetchone()
                if row:
                    report["state"] = row[0]
            if decision is not None:
                if proposal != pin or report["state"] not in ("review_pending", action):
                    report["decision"] = "refused"
                else:
                    db.execute("INSERT OR IGNORE INTO reviews VALUES (?, ?, CURRENT_TIMESTAMP)", (pin, action))
                    report.update(state=action, decision="matched")
            # Keep an audit receipt, not another copy of all selected values.
            receipt = {k: v for k, v in report.items() if k != "comparison"}
            db.execute("UPDATE runs SET state=?,report=? WHERE id=?", (report["state"], encode(receipt), ticket))
        return report
