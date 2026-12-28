"""Offline approval and outbox for enrolled local intakes.

The host owns enrollment, workspace identity, approval pins, withdrawals, time
and acknowledgements. Only one coordinator is authoritative. SQLite serializes
these decisions on one host. Intake reads are fresh snapshots, not multi-store
transactions. Nothing here performs I/O to an external journal or grants spend.
"""
from contextlib import closing, contextmanager
from datetime import datetime
import json
from pathlib import Path
import sqlite3

from editions import fingerprint, string, token
import intake
from ledger import new_file
from model import check, digest, encode, utc


APP = 0x41574331
SCHEMA = f"""
PRAGMA application_id = {APP};
PRAGMA user_version = 1;
CREATE TABLE offices (name TEXT PRIMARY KEY, inbox TEXT UNIQUE NOT NULL) STRICT;
CREATE TABLE approvals (
    pin TEXT PRIMARY KEY, issue TEXT NOT NULL, source TEXT NOT NULL, revision TEXT NOT NULL,
    observation TEXT UNIQUE NOT NULL, anchor TEXT, previous TEXT REFERENCES approvals(pin),
    withdrawn INTEGER NOT NULL DEFAULT 0, superseded INTEGER NOT NULL DEFAULT 0,
    UNIQUE(issue, revision)
) STRICT;
CREATE UNIQUE INDEX current_issue ON approvals(issue) WHERE superseded = 0;
CREATE TABLE readings (
    issue TEXT PRIMARY KEY, pin TEXT NOT NULL REFERENCES approvals(pin),
    spec TEXT NOT NULL, checkpoint TEXT NOT NULL, state TEXT NOT NULL, candidate TEXT, outlook TEXT
) STRICT;
CREATE TABLE outbox (
    pin TEXT PRIMARY KEY REFERENCES approvals(pin), origin TEXT NOT NULL REFERENCES offices(name),
    packet TEXT NOT NULL, receipt TEXT NOT NULL UNIQUE, acknowledged INTEGER NOT NULL DEFAULT 0
) STRICT;
"""


def initialize(path, offices):
    """Install once. The trusted host binds office names to distinct intake files."""
    check(type(offices) is dict and offices, "expected enrolled workspaces")
    paths = {}
    for name, inbox in offices.items():
        file = Path(inbox).resolve(strict=True)
        check(not any(file.samefile(p) for p in paths.values()), "duplicate workspace")
        intake.inspect(file)
        paths[token(name)] = str(file)
    with new_file(path) as temp, closing(sqlite3.connect(temp)) as db, db:
        db.executescript(SCHEMA)
        db.executemany("INSERT INTO offices VALUES (?,?)", paths.items())


@contextmanager
def _open(path, write=False):
    uri = Path(path).resolve().as_uri() + ("?mode=rw" if write else "?mode=ro")
    with closing(sqlite3.connect(uri, uri=True)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA trusted_schema = OFF")
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        check(db.execute("PRAGMA application_id").fetchone()[0] == APP
              and db.execute("PRAGMA user_version").fetchone()[0] == 1, "unknown coordinator")
        yield db


def _latest(db, issue):
    return db.execute("SELECT * FROM approvals WHERE issue=? AND superseded=0",
                      (token(issue),)).fetchone()


def _accepted(db, pin):
    """At least one acceptance. Any explicit rejection or withdrawal vetoes this pin."""
    eligible = set()
    for office in db.execute("SELECT * FROM offices"):
        for item in intake.inspect(office["inbox"]):
            if item["pin"] != pin:
                continue
            if item["state"] in ("withdrawn", "rejected"):
                return set()
            if item["state"] == "accepted":
                eligible.add(office["name"])
    return eligible


def activate(path, bulletin, pin, previous=None, *, anchor=None):
    """Trusted independent approval. A News Watch hold requires a reviewed anchor."""
    item = json.loads(encode(bulletin))
    check(digest(item) == fingerprint(pin), "unrecognized approval")
    arrival = item["arrival"]
    issue, source = token(arrival["issue"]), token(arrival["source_id"])
    revision, observation = string(arrival["version"]), token(item["observation_id"])
    if anchor is not None:
        token(anchor)
    with _open(path, True) as db:
        old = _latest(db, issue)
        check(_accepted(db, pin), "no current acceptance")
        if old and old["pin"] == pin:
            check(not old["withdrawn"] and old["anchor"] == anchor, "closed or changed approval")
            return "duplicate"
        check((old is None and previous is None) or
              (old and old["pin"] == previous and old["source"] == source),
              "stale predecessor")
        check(not db.execute("SELECT 1 FROM approvals WHERE observation=? OR (issue=? AND revision=?)",
                             (observation, issue, revision)).fetchone(), "reused approval")
        if old:
            db.execute("UPDATE approvals SET superseded=1 WHERE pin=?", (previous,))
        db.execute("""INSERT INTO approvals(pin,issue,source,revision,observation,anchor,previous)
                      VALUES (?,?,?,?,?,?,?)""",
                   (pin, issue, source, revision, observation, anchor, previous))
        return "active"


def withdraw(path, issue, pin):
    """Close the current approval and any unconsumed requests without forgetting their keys."""
    with _open(path, True) as db:
        row = _latest(db, issue)
        check(row and row["pin"] == fingerprint(pin), "stale withdrawal")
        if row["withdrawn"]:
            return "duplicate"
        db.execute("UPDATE approvals SET withdrawn=1 WHERE pin=?", (pin,))
        return "withdrawn"


def current_pin(db, issue):
    """Use the caller's existing coordinator snapshot for both checks."""
    row = _latest(db, issue)
    if row and not row["withdrawn"] and _accepted(db, row["pin"]):
        return row["pin"]
    return None


def current(path, issue):
    """Return the currently eligible bulletin digest or None."""
    with _open(path) as db:
        return current_pin(db, issue)


def _packet(item, anchor, at):
    """Simulated journal contract for a single document in a poll with its observation ID."""
    check(anchor, "missing reviewed anchor")
    utc(at)
    check(datetime.fromisoformat(at).isoformat(timespec="milliseconds").replace("+00:00", "Z") == at,
          "expected UTC milliseconds")
    obs = item["observation_id"]
    ids = {op: op + "-" + obs for op in ("screen", "hold")}
    check(ids == item["intent_ids"], "unrecognized intent keys")
    reference = obs + ":1"
    screen = dict(id=ids["screen"], op="screen", at=at, docs=[reference],
                  disposition="investigate", reason="Simulated accounting.")
    hold = dict(id=ids["hold"], op="propose", at=at, actor="simulated", anchors=[anchor],
                evidence=[reference], action="hold", change="Hold for review only.",
                counterexample="No real relation inferred.")
    return dict(document=item["document"], observation_id=obs, intent_ids=ids, at=at,
                events=[screen, hold])


def _available(db, row):
    """A registered editorial channel may further restrict the approved intake."""
    reading = db.execute("SELECT * FROM readings WHERE issue=?", (row["issue"],)).fetchone()
    if not reading:
        return True
    reading_spec(reading)
    return reading["pin"] == row["pin"] and reading["state"] == "available"


def enqueue(path, workspace, bulletin, at):
    """Client payloads cannot select a different key, anchor or role. First commit freezes both events."""
    item = json.loads(encode(bulletin))
    pin = digest(item)
    with _open(path, True) as db:
        row = _latest(db, item["arrival"]["issue"])
        check(row and not row["withdrawn"] and row["pin"] == pin, "inactive bulletin")
        check(_available(db, row), "unavailable reading")
        check(token(workspace) in _accepted(db, pin), "ineligible workspace")
        if db.execute("SELECT 1 FROM outbox WHERE pin=?", (pin,)).fetchone():
            return "duplicate"
        packet = _packet(item, row["anchor"], at)
        db.execute("INSERT INTO outbox(pin,origin,packet,receipt) VALUES (?,?,?,?)",
                   (pin, workspace, encode(packet), digest(packet)))
        return "queued"


def _delivery(db, issue):
    row = db.execute("""SELECT * FROM approvals JOIN outbox USING(pin)
                        WHERE issue=? AND superseded=0 AND withdrawn=0""",
                     (token(issue),)).fetchone()
    if row and _available(db, row) and row["origin"] in _accepted(db, row["pin"]):
        check(digest(json.loads(row["packet"])) == row["receipt"], "damaged outbox")
        return row
    return None


def pending(path, issue):
    """Replay the frozen pair until confirmed. The receiver must deduplicate by event ID."""
    with _open(path) as db:
        row = _delivery(db, issue)
        if row and not row["acknowledged"]:
            return json.loads(row["packet"])
        return None


def acknowledge(path, issue, receipt):
    """Trusted host only, after confirming both events in the same downstream journal."""
    with _open(path, True) as db:
        row = _delivery(db, issue)
        check(row and row["receipt"] == fingerprint(receipt), "stale acknowledgement")
        if row["acknowledged"]:
            return "duplicate"
        db.execute("UPDATE outbox SET acknowledged=1 WHERE pin=?", (row["pin"],))
        return "acknowledged"


def reading_spec(row):
    check(row, "missing reading")
    spec = json.loads(row["spec"])
    check(digest([spec, row["state"], row["candidate"], row["outlook"]]) == row["checkpoint"]
          and digest(spec["bundle"]["bulletin"]) == row["pin"]
          and spec["bundle"]["bulletin"]["arrival"]["issue"] == row["issue"], "damaged reading")
    return spec
