"""Single private workspace, append-only through this API. No services or network."""
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import os
import shutil
import sqlite3
import tempfile

from model import (KEY, META, check, comparison, digest, encode, key, normalize,
                   period, revision_digest, text, utc)

SCHEMA = """
PRAGMA user_version = 1;
PRAGMA application_id = 1096230705;
CREATE TABLE releases (
    id TEXT PRIMARY KEY, source TEXT NOT NULL, revision TEXT NOT NULL,
    sequence INTEGER NOT NULL, kind TEXT NOT NULL, available_at TEXT,
    verified_at TEXT NOT NULL, metadata TEXT NOT NULL,
    UNIQUE(source, revision), UNIQUE(source, sequence)
) STRICT;
CREATE TABLE facts (
    release TEXT REFERENCES releases(id), identity TEXT, data TEXT NOT NULL,
    PRIMARY KEY (release, identity)
) WITHOUT ROWID, STRICT;
CREATE TABLE results (
    id TEXT PRIMARY KEY, question TEXT NOT NULL, release TEXT NOT NULL REFERENCES releases(id),
    recorded_at TEXT NOT NULL, data TEXT NOT NULL
) STRICT;
CREATE TABLE citations (
    reference TEXT PRIMARY KEY, result TEXT NOT NULL REFERENCES results(id),
    issued_at TEXT NOT NULL
) STRICT;
"""


@contextmanager
def connect(path, *, write=False):
    """Opening an absent or unrelated DB must never initialize it."""
    uri = Path(path).resolve().as_uri() + ("?mode=rw" if write else "?mode=ro")
    with closing(sqlite3.connect(uri, uri=True)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("PRAGMA trusted_schema = OFF")
        check(db.execute("PRAGMA application_id").fetchone()[0] == 1096230705 and
              db.execute("PRAGMA user_version").fetchone()[0] in (1, 2), "unknown ledger format")
        with db:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield db


@contextmanager
def new_file(target):
    """Build privately and install once. A failed or racing writer cannot replace an existing file."""
    target = Path(target)
    with tempfile.TemporaryDirectory(dir=target.parent) as directory:
        temp = Path(directory) / "ledger.db"
        temp.touch(mode=0o600)
        yield temp
        os.link(temp, target)


def initialize(target):
    with new_file(target) as temp:
        with closing(sqlite3.connect(temp)) as db:
            db.executescript(SCHEMA)


def ingest(db, packet, *, managed=False):
    snap = normalize(packet)
    check(snap["verified_at"] <= utc(datetime.now(timezone.utc).isoformat()),
          "future verification time")
    release = revision_digest(snap)
    source, rev = snap["source"], snap["revision"]
    old = db.execute("SELECT id FROM releases WHERE source=? AND revision=?", (source, rev)).fetchone()
    if old:
        check(old["id"] == release, "conflicting revision")
        snapshot(db, source, revision=rev)  # Verify stored facts even on a replay.
        return dict(id=release, inserted=0)
    if not managed and db.execute("PRAGMA user_version").fetchone()[0] == 2:
        check(not db.execute("SELECT 1 FROM batches WHERE source=?", (source,)).fetchone(),
              "use refresh for this source")
    check(not db.execute("SELECT 1 FROM releases WHERE source=? AND kind<>?",
                         (source, snap["kind"])).fetchone(), "source kind changed")
    # Store original offsets and precision. Use normalized times for indexing and calculations.
    meta = {k: packet[k] for k in META}
    db.execute("INSERT INTO releases VALUES (?,?,?,?,?,?,?,?)",
               (release, source, rev, snap["sequence"], snap["kind"],
                snap["available_at"], snap["verified_at"], encode(meta)))
    db.executemany("INSERT INTO facts VALUES (?,?,?)",
                   ((release, encode(key(snap["kind"], r)), encode(r)) for r in packet["rows"]))
    return dict(id=release, inserted=len(snap["rows"]))


def snapshot(db, source, *, revision=None, as_of=None, lens="verified", original_times=False):
    """Supplier order breaks ties and prevents late older releases from replacing newer ones."""
    check(lens in ("available", "verified"), "unknown clock")
    sql, args = "SELECT * FROM releases WHERE source=?", [source]
    if revision is not None:
        sql += " AND revision=?"
        args.append(revision)
    if lens == "available":
        sql += " AND available_at IS NOT NULL"
        if as_of is None:
            as_of = datetime.now(timezone.utc).isoformat()
    if as_of is not None:
        sql += " AND " + lens + "_at<=?"
        args.append(utc(as_of))
    info = db.execute(sql + " ORDER BY sequence DESC LIMIT 1", args).fetchone()
    if lens == "available":
        # An accepted manifest can establish later access to exactly the same rows.
        # Never backfill the earlier revision or change the verified-data timeline.
        from refresh import available_alias
        alias = available_alias(db, source, revision, utc(as_of),
                                info["sequence"] if info else 0, original_times)
        if alias:
            return alias
    if not info:
        return None
    meta = json.loads(info["metadata"])
    rows = []
    for identity, data in db.execute("SELECT identity,data FROM facts WHERE release=? ORDER BY identity",
                                     (info["id"],)):
        row = json.loads(data)
        check(identity == encode(key(meta["kind"], row)), "altered fact identity")
        rows.append(row)
    raw = {**meta, "rows": rows}
    snap = normalize(raw)
    check(all(info[k] == snap[k] for k in ("source", "revision", "sequence", "kind",
                                           "available_at", "verified_at")), "altered metadata")
    check(revision_digest(snap) == info["id"], "altered snapshot")
    return raw if original_times else snap


def require_snapshot(db, source, revision):
    snap = snapshot(db, source, revision=revision)
    check(snap is not None, "unknown release")
    return snap


def evaluate(snap, question, threshold_bp=0):
    """Pin a two-month question independently of revision, measurement basis and formula."""
    check(snap["kind"] == "monthly", "expected monthly data")
    check(type(question) is dict and question.keys() == {"product", "geo", "metric",
          "topic_id", "start", "end"}, "unexpected question fields")
    for value in question.values():
        text(value)
    check(period(question["start"]) < period(question["end"]), "invalid question interval")
    series = tuple(question[k] for k in KEY["monthly"][:-1])
    rows = [r for r in snap["rows"] if key("monthly", r)[:-1] == series
            and r["month"] in (question["start"], question["end"])]
    check(len(rows) == 2, "missing question input")
    answer = comparison(*rows, threshold_bp=threshold_bp)
    return dict(question_id=digest([snap["source"], question]), question=question,
                source=snap["source"], revision=snap["revision"], release_id=revision_digest(snap),
                input_id=digest(rows), inputs=rows, procedure="difference-bp-v1",
                threshold_bp=threshold_bp, answer=answer)


def record(db, source, revision, question, threshold_bp=0):
    snap = require_snapshot(db, source, revision)
    result = evaluate(snap, question, threshold_bp)
    ident = digest(result)
    now = utc(datetime.now(timezone.utc).isoformat())
    check(now >= snap["verified_at"], "result precedes verification")
    db.execute("INSERT INTO results VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
               (ident, result["question_id"], result["release_id"], now, encode(result)))
    return {"id": ident, **result}


def history(db, question_id, as_of=None):
    sql = "SELECT id, recorded_at, data FROM results WHERE question=?"
    args = [question_id]
    if as_of is not None:
        sql += " AND recorded_at<=?"
        args.append(utc(as_of))
    return [{"id": i, "recorded_at": t, **json.loads(data)} for i, t, data in
            db.execute(sql + " ORDER BY recorded_at,id", args)]


def cite(db, reference, result_id, issued_at):
    """Optional local record of an existing citation. No grant, write to a feed or automatic link."""
    text(reference)
    stamp = utc(issued_at)
    row = db.execute("SELECT recorded_at FROM results WHERE id=?", (result_id,)).fetchone()
    check(row and row[0] <= stamp <= utc(datetime.now(timezone.utc).isoformat()),
          "citation must refer to a prior result")
    db.execute("INSERT INTO citations VALUES (?,?,?)", (reference, result_id, stamp))


def citations(db, as_of):
    return [dict(row) for row in db.execute(
        "SELECT * FROM citations WHERE issued_at<=? ORDER BY issued_at,reference", (utc(as_of),))]


def verify(db):
    """Replay all retained analysis inputs, including superseded editions."""
    check(db.execute("PRAGMA integrity_check").fetchall()[0][0] == "ok", "broken SQLite file")
    check(db.execute("PRAGMA foreign_key_check").fetchone() is None, "broken reference")
    manifest = []
    for src, rev in db.execute("SELECT source, revision FROM releases ORDER BY source,sequence"):
        raw = snapshot(db, src, revision=rev, original_times=True)
        manifest.append(digest(raw))
        snap = normalize(raw)
        release = revision_digest(snap)
        for row in db.execute("SELECT * FROM results WHERE release=? ORDER BY id", (release,)):
            result = json.loads(row["data"])
            replay = evaluate(snap, result["question"], result["threshold_bp"])
            check(row["id"] == digest(replay) and row["question"] == replay["question_id"]
                  and row["data"] == encode(replay) and utc(row["recorded_at"]) >= snap["verified_at"],
                  "analysis replay failed")
            manifest.append(digest(dict(row)))
    for row in db.execute("SELECT c.*,r.recorded_at FROM citations c JOIN results r "
                          "ON c.result=r.id ORDER BY c.reference"):
        check(utc(row["issued_at"]) >= row["recorded_at"], "invalid citation time")
        manifest.append(digest(dict(row)))
    counts = {table: db.execute("SELECT count(*) FROM " + table).fetchone()[0]
              for table in ("releases", "facts", "results", "citations")}
    result = {**counts, "manifest": digest(manifest)}
    if db.execute("PRAGMA user_version").fetchone()[0] == 2:
        from refresh import audit
        result["intake_manifest"] = audit(db)
    return result


def file_hash(path):
    with Path(path).open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def backup(path, target):
    with new_file(target) as temp:
        with connect(path) as db, closing(sqlite3.connect(temp)) as dest:
            expected = verify(db)
            db.backup(dest)
        with connect(temp) as copy:
            check(expected == verify(copy), "backup mismatch")
        return {**expected, "sha256": file_hash(temp)}


def restore(archive, target, sha256):
    with new_file(target) as temp:
        shutil.copyfile(archive, temp)
        check(file_hash(temp) == sha256, "backup digest mismatch")
        with connect(temp) as copy:
            return verify(copy)
