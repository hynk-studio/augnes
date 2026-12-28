"""Manual, resumable intake of reviewed local snapshots. No URL or path comes from a manifest."""
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re

import ledger
from changes import impact
from model import (FIELDS, META, check, check_observation, digest, encode, fact, key,
                   normalize, number, period, revision_digest, text, utc)

# Keep pending parts in the same SQLite transaction and backup as the confirmed releases.
TABLES = (
    """CREATE TABLE batches (
        source TEXT, revision TEXT, spec TEXT NOT NULL, state TEXT NOT NULL,
        anchor TEXT REFERENCES releases(id), PRIMARY KEY(source,revision)
    ) STRICT""",
    """CREATE TABLE parts (
        source TEXT, revision TEXT, name TEXT, body BLOB NOT NULL,
        PRIMARY KEY(source,revision,name),
        FOREIGN KEY(source,revision) REFERENCES batches(source,revision)
    ) STRICT""",
    """CREATE TABLE receipts (
        id INTEGER PRIMARY KEY, source TEXT NOT NULL, revision TEXT, checked_at TEXT NOT NULL,
        issue TEXT UNIQUE, data TEXT NOT NULL, checksum TEXT NOT NULL,
        FOREIGN KEY(source,revision) REFERENCES batches(source,revision)
    ) STRICT""",
)
HEADER = set(META) - {"received_at", "verified_at"}


def now():
    return utc(datetime.now(timezone.utc).isoformat())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def version(db):
    return db.execute("PRAGMA user_version").fetchone()[0]


def enable(db):
    if version(db) == 1:
        for statement in TABLES:
            db.execute(statement)
        db.execute("PRAGMA user_version = 2")


def hashes(values):
    check(type(values) is dict, "expected a hash map")
    for name, value in values.items():
        text(name)
        check(isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value),
              "expected SHA-256")


def validate(spec):
    check(type(spec) is dict and set(spec) == {"header", "required", "optional", "policy", "gaps"},
          "invalid intake manifest")
    h = spec["header"]
    check(type(h) is dict and set(h) == HEADER, "invalid release header")
    text(h["source"])
    text(h["revision"])
    text(h["kind"])
    check(h["kind"] in FIELDS, "unknown kind")
    for t in ("announced_at", "available_at"):
        if h[t] is not None:
            utc(h[t])
    number(h["sequence"], 1)
    number(h["row_count"], 1)
    for values in (h["artifacts"], spec["required"], spec["optional"], spec["policy"]):
        hashes(values)
    check(h["artifacts"] and spec["required"] and set(spec["policy"]) == {"rules", "terms"},
          "incomplete contract")
    check(spec["required"].keys().isdisjoint(spec["optional"]), "ambiguous file role")
    gaps = spec["gaps"]
    check(type(gaps) is list and (not gaps or h["kind"] == "monthly"), "invalid gaps")
    for k in gaps:
        check(type(k) is list and len(k) == 5, "expected monthly gap key")
        for field in k:
            text(field)
        period(k[-1])
    check(gaps == sorted(gaps) and len(gaps) == len(set(map(tuple, gaps))), "sort unique gaps")
    return (h["source"], h["revision"])


def content(spec):
    h = spec["header"]
    return digest([h["kind"], h["artifacts"], h["row_count"], spec["required"], spec["gaps"]])


def history(db, source, revision=None):
    if version(db) == 1:
        return []
    sql, args = "SELECT * FROM receipts WHERE source=?", [source]
    if revision is not None:
        sql += " AND revision=?"
        args.append(revision)
    return [unpack(r) for r in db.execute(sql + " ORDER BY id", args)]


def unpack(row):
    data = json.loads(row["data"])
    check(row["checksum"] == digest(data) and all(row[k] == data[k] for k in
          ("source", "revision", "checked_at", "issue")), "damaged intake receipt")
    return data


def receipt(db, event, issue=None):
    token = digest([event["source"], issue]) if issue else None
    if token and db.execute("SELECT 1 FROM receipts WHERE issue=?", (token,)).fetchone():
        token = None
    data = dict(event, issue=token, reviews=int(token is not None), checked_at=now())
    db.execute("INSERT INTO receipts(source,revision,checked_at,issue,data,checksum) "
               "VALUES(?,?,?,?,?,?)", (data["source"], data["revision"], data["checked_at"],
                                        token, encode(data), digest(data)))
    return data


def unavailable(db, source, reason):
    text(source)
    check(reason in ("delayed", "stopped"), "unknown source condition")
    enable(db)
    return receipt(db, dict(source=source, revision=None, status=reason, inserted=0))


def read_parts(paths):
    """Read explicitly selected small normalized shards. Missing files can be retried."""
    parts = {}
    for name, path in paths.items():
        try:
            data = Path(path).read_bytes()
        except OSError:
            data = None
        parts[name] = data
    return parts


def unique_object(items):
    obj = dict(items)
    check(len(obj) == len(items), "duplicate JSON field")
    return obj


def first_receipts(db, spec, staged):
    """Recover pending files' original clocks, even after retry, review or restore."""
    if not staged:
        return {}
    h = spec["header"]
    stamps = {}
    plan = digest(spec)
    for attempt in history(db, h["source"], h["revision"]):
        if attempt["status"] not in ("waiting", "policy_review") or attempt["incoming"] != plan:
            continue
        for name in staged:
            if attempt["received"].get(name) == spec["required"][name]:
                stamps.setdefault(name, utc(attempt.get("received_at", attempt["checked_at"])))
    check(stamps.keys() == staged.keys(), "missing staged receipt")
    return stamps


def assemble(spec, blobs, stamp, staged_at):
    rows = []
    for name in sorted(spec["required"]):
        body = blobs[name]
        check(sha(body) == spec["required"][name], "damaged pending part")
        chunk = json.loads(body.decode("utf-8"), object_pairs_hook=unique_object)
        check(type(chunk) is list and chunk, "empty or invalid part")
        if name in staged_at:
            kind = spec["header"]["kind"]
            for row in chunk:
                check_observation(kind, fact(kind, row), staged_at[name])
        rows.extend(chunk)
    completed = max(staged_at.get(name, stamp) for name in spec["required"])
    packet = dict(spec["header"], rows=rows, received_at=completed, verified_at=now())
    snap = normalize(packet)
    if snap["kind"] == "monthly":
        keys = {key("monthly", r) for r in snap["rows"]}
        check(keys.isdisjoint(map(tuple, spec["gaps"])), "gap overlaps observation")
        calendar = sorted(keys.union(map(tuple, spec["gaps"])))
        for left, right in zip(calendar, calendar[1:]):
            if left[:-1] == right[:-1]:
                check(period(right[-1]) == period(left[-1]) + 1, "undeclared interior gap")
    return packet, snap


def latest_spec(db, source, old):
    # A commit with identical files still advances the checked source sequence.
    if not old:
        return None
    rows = db.execute("SELECT spec FROM batches WHERE source=? AND anchor=?",
                      (source, revision_digest(old)))
    return max((json.loads(r[0]) for r in rows), default=None, key=lambda s: s["header"]["sequence"])


def available_alias(db, source, revision, as_of, floor, original_times):
    """Resolve a later availability record without materializing another release."""
    if version(db) == 1:
        return None
    best = None
    for batch in db.execute("SELECT * FROM batches WHERE source=? AND state='identical'", (source,)):
        if revision is not None and revision != batch["revision"]:
            continue
        spec = json.loads(batch["spec"])
        check(validate(spec) == (source, batch["revision"]), "invalid alias identity")
        h = spec["header"]
        if h["sequence"] > floor and h["available_at"] and utc(h["available_at"]) <= as_of:
            best = spec, batch["anchor"]
            floor = h["sequence"]
    if not best:
        return None
    spec, anchor = best
    h = spec["header"]
    accepted = [r for r in history(db, source, h["revision"]) if r["status"] == "identical"]
    check(len(accepted) == 1 and accepted[0]["anchor"] == anchor and
          accepted[0]["plan"] == digest(spec), "unconfirmed availability")
    base = db.execute("SELECT revision FROM releases WHERE id=? AND source=?", (anchor, source)).fetchone()
    check(base is not None, "missing alias source")
    original = ledger.snapshot(db, source, revision=base["revision"], original_times=True)
    normalized = normalize(original)
    check(revision_digest(normalized) == anchor, "wrong availability anchor")
    # This receipt verifies a manifest. It does not establish another file delivery.
    raw = dict(h, rows=original["rows"], received_at=None, verified_at=accepted[0]["checked_at"])
    snap = normalize(raw)
    clocks = original if original_times else normalized
    origin = {k: clocks[k] for k in ("revision", "available_at", "received_at", "verified_at")}
    return dict(raw if original_times else snap, row_source=dict(origin, release_id=anchor))


def receive(db, spec, parts, reviewed=None):
    """One attempt in a ledger.connect(write=True) transaction. Rejections leave a receipt."""
    ident = validate(spec)
    source, revision = ident
    h, required, optional = spec["header"], spec["required"], spec["optional"]
    check(parts.keys() <= (required.keys() | optional.keys()), "undeclared part")
    enable(db)
    db.execute("INSERT INTO batches VALUES(?,?,?,'waiting',NULL) "
               "ON CONFLICT(source,revision) DO NOTHING", (*ident, encode(spec)))
    batch = db.execute("SELECT * FROM batches WHERE source=? AND revision=?", ident).fetchone()
    original = json.loads(batch["spec"])
    received = {k: sha(v) if v is not None else None for k, v in parts.items()}
    event = dict(source=source, revision=revision, plan=digest(original), incoming=digest(spec),
                 received=received, bytes_read=sum(len(v) for v in parts.values() if v is not None),
                 optional_unavailable=sorted(k for k in optional if received.get(k) != optional[k]),
                 inserted=0, comparisons=[], counts={}, affected_results=[])
    stamp = now()

    def set_state(state, anchor=None):
        db.execute("UPDATE batches SET state=?,anchor=? WHERE source=? AND revision=?",
                   (state, anchor, *ident))
        if state not in ("waiting", "policy_review"):
            db.execute("DELETE FROM parts WHERE source=? AND revision=?", ident)

    def reject(reason):
        # Pin both digests. Discard untrusted payloads. An already accepted release stays intact.
        if batch["anchor"] is None:
            set_state("quarantined")
        event.update(status="quarantined", reason=reason, attempted=spec, expected=original["required"])
        return receipt(db, event, ["conflict", revision])

    if original != spec:
        if (dict(original, policy=spec["policy"]) == spec and
                all(k not in required or v is None or v == required[k] for k, v in received.items())):
            return receipt(db, dict(event, status="policy_review", reason="use_new_revision",
                                    prior_policy=original["policy"], proposed_policy=spec["policy"]),
                           ["policy", revision, spec["policy"]])
        return reject("different_manifest")
    if any(k in required and v is not None and v != required[k] for k, v in received.items()):
        return reject("different_bytes")
    if batch["state"] == "quarantined":
        return reject("previous_conflict")
    if batch["anchor"]:
        return receipt(db, dict(event, status="repeat", anchor=batch["anchor"]))

    old = ledger.snapshot(db, source)
    prior = latest_spec(db, source, old)
    same = old if old and old["revision"] == revision else ledger.snapshot(db, source, revision=revision)
    if old and h["kind"] != old["kind"]:
        return reject("different_kind")
    high = max(old["sequence"] if old else 0, prior["header"]["sequence"] if prior else 0)
    if not same and h["sequence"] <= high:
        return reject("stale_or_reused_sequence")

    # Only persist payloads that have to outlive this command. Complete submissions go
    # straight to the confirmed ledger without growing the DB by a temporary second copy.
    staged = dict(db.execute("SELECT name,body FROM parts WHERE source=? AND revision=?", ident))
    supplied = {k: parts[k] for k in required if parts.get(k) is not None}
    if supplied:
        event["received_at"] = stamp

    def save_pending():
        db.executemany("INSERT INTO parts VALUES(?,?,?,?)",
                       ((*ident, k, v) for k, v in supplied.items() if k not in staged))

    missing = sorted(required.keys() - staged.keys() - supplied.keys())
    alias = not same and prior and content(prior) == content(spec)
    if missing and not alias:
        save_pending()
        return receipt(db, dict(event, status="waiting", missing=missing))

    if prior and prior["policy"] != spec["policy"] and not same:
        challenge = digest([prior, spec])
        if reviewed != challenge:
            save_pending()
            set_state("policy_review")
            return receipt(db, dict(event, status="policy_review", challenge=challenge,
                                    changed_policy=sorted(k for k in spec["policy"]
                                                          if prior["policy"][k] != spec["policy"][k])),
                           ["policy", challenge])
        event["reviewed_policy"] = challenge
    if alias:
        try:
            normalize(dict(h, rows=old["rows"], received_at=None, verified_at=stamp))
        except (ValueError, OverflowError):
            return reject("invalid_snapshot")
        anchor = revision_digest(old)
        set_state("identical", anchor)
        return receipt(db, dict(event, status="identical", anchor=anchor))

    try:
        packet, snap = assemble(spec, supplied | staged, stamp, first_receipts(db, spec, staged))
    except (KeyError, TypeError, ValueError, OverflowError):
        return reject("invalid_snapshot")
    anchor = revision_digest(snap)
    if same:
        if anchor != revision_digest(same):
            return reject("existing_release_conflict")
        set_state("matched", anchor)
        return receipt(db, dict(event, status="matched", anchor=anchor))

    gaps = set(map(tuple, spec["gaps"]))
    previous_gaps = set(map(tuple, prior["gaps"])) if prior else set()
    if previous_gaps - gaps - {key(snap["kind"], r) for r in snap["rows"]}:
        return reject("unaccounted_gap")
    details = impact(db, old, snap, gaps, previous_gaps)
    event.update(details)
    result = ledger.ingest(db, packet, managed=True)
    set_state("applied", anchor)
    event.update(status="applied", anchor=anchor, inserted=result["inserted"])
    return receipt(db, event, ["update", anchor] if details["events"] else None)


def audit(db):
    """Bind staged bytes, declarations and attempts into backup and restore verification."""
    entries = []
    for batch in db.execute("SELECT * FROM batches ORDER BY source,revision"):
        spec = json.loads(batch["spec"])
        ident = validate(spec)
        check(ident == (batch["source"], batch["revision"]), "invalid batch identity")
        if batch["anchor"]:
            check(db.execute("SELECT 1 FROM releases WHERE id=? AND source=?",
                             (batch["anchor"], ident[0])).fetchone(), "wrong source")
        entries.append(digest(dict(batch)))
        for name, body in db.execute("SELECT name,body FROM parts WHERE source=? AND revision=? "
                                     "ORDER BY name", ident):
            check(not batch["anchor"] and sha(body) == spec["required"][name],
                  "damaged pending part")
            entries.append(digest([ident, name, sha(body)]))
    for row in db.execute("SELECT * FROM receipts ORDER BY id"):
        event = unpack(row)
        if row["revision"]:
            plan = db.execute("SELECT spec FROM batches WHERE source=? AND revision=?",
                              (row["source"], row["revision"])).fetchone()
            check(digest(json.loads(plan[0])) == event["plan"], "altered intake manifest")
        entries.append(row["checksum"])
    return digest(entries)
