"""Private, single-workspace intake for reviewed bulletin projections.

The trusted host assigns simulated actors and freezes reviewed pins separately
from deliveries. Acceptance exposes stable rehearsal keys only. No external I/O
or publication authority. Anyone with direct file access can change this state.
"""
from contextlib import closing, contextmanager
import json
from pathlib import Path
import sqlite3

from editions import fingerprint, string, token
from ledger import new_file
from model import check, digest, encode


APP = 0x41574931
SCHEMA = f"""
PRAGMA application_id = {APP};
PRAGMA user_version = 1;
CREATE TABLE actors (actor TEXT PRIMARY KEY, role TEXT NOT NULL) STRICT;
CREATE TABLE approved (pin TEXT PRIMARY KEY) STRICT;
CREATE TABLE inbox (
    slot TEXT PRIMARY KEY, pin TEXT UNIQUE NOT NULL REFERENCES approved(pin),
    observation_id TEXT UNIQUE NOT NULL, collector TEXT NOT NULL REFERENCES actors(actor),
    reviewer TEXT REFERENCES actors(actor), verdict TEXT CHECK(verdict IN ('accept','reject')),
    withdrawn_by TEXT REFERENCES actors(actor),
    CHECK ((reviewer IS NULL) = (verdict IS NULL)), CHECK (reviewer <> collector)
) STRICT;
"""


def initialize(path, roles, approved):
    """Install once. Supply digests of reviewed bulletin.prepare results."""
    check(type(roles) is dict and set(roles.values()) == {"collector", "reviewer", "publisher"},
          "assign distinct intake roles")
    check(type(approved) is list and approved and len(set(approved)) == len(approved),
          "expected distinct reviewed pins")
    with new_file(path) as temp, closing(sqlite3.connect(temp)) as db, db:
        db.executescript(SCHEMA)
        db.executemany("INSERT INTO actors VALUES (?,?)", [(token(a), r) for a, r in roles.items()])
        db.executemany("INSERT INTO approved VALUES (?)", [(fingerprint(p),) for p in approved])


@contextmanager
def _connect(path, actor=None, role=None):
    uri = Path(path).resolve().as_uri() + ("?mode=rw" if role else "?mode=ro")
    with closing(sqlite3.connect(uri, uri=True)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA trusted_schema = OFF")
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("BEGIN IMMEDIATE" if role else "BEGIN")
        check(db.execute("PRAGMA application_id").fetchone()[0] == APP
              and db.execute("PRAGMA user_version").fetchone()[0] == 1, "unknown intake file")
        if role:
            check(db.execute("SELECT 1 FROM actors WHERE actor=? AND role=?",
                             (token(actor), role)).fetchone(), "wrong intake role")
        yield db


def _intents(observation):
    return {op: op + "-" + observation for op in ("screen", "hold")}


def submit(path, actor, bulletin):
    """One slot per source, supplier revision and primary question, across writers."""
    # Freeze before comparing the review pin and deriving the identities.
    data = json.loads(encode(bulletin))
    pin = digest(data)
    with _connect(path, actor, "collector") as db:
        check(db.execute("SELECT 1 FROM approved WHERE pin=?", (pin,)).fetchone(),
              "unreviewed bulletin")
        result, doc = data["assessment"], data["document"]
        source, version = token(result["source"]), string(result["revision"])
        question = digest([source, result["question"]])
        slot = digest(["agent-watch.intake.v1", source, version, question])
        observation = "aw-" + digest([doc[k] for k in ("url", "version", "published", "locator", "fact")])
        check(version == doc["version"] and result["question_id"] == question
              and data["observation_id"] == observation and data["intent_ids"] == _intents(observation),
              "unexpected bulletin identity")
        old = db.execute("SELECT pin FROM inbox WHERE slot=? OR observation_id=?",
                         (slot, observation)).fetchall()
        if old:
            check(len(old) == 1 and old[0]["pin"] == pin, "conflicting bulletin")
            return dict(status="duplicate", slot=slot, pin=pin)
        db.execute("INSERT INTO inbox(slot,pin,observation_id,collector) VALUES (?,?,?,?)",
                   (slot, pin, observation, actor))
        return dict(status="queued", slot=slot, pin=pin)


def _item(db, slot, pin):
    row = db.execute("SELECT * FROM inbox WHERE slot=? AND pin=?",
                     (fingerprint(slot), fingerprint(pin))).fetchone()
    check(row, "unknown or stale bulletin")
    return row


def review(path, actor, slot, pin, verdict):
    check(verdict in ("accept", "reject"), "unknown verdict")
    with _connect(path, actor, "reviewer") as db:
        row = _item(db, slot, pin)
        check(row["withdrawn_by"] is None and row["collector"] != actor, "unavailable for review")
        if row["reviewer"]:
            check((actor, verdict) == (row["reviewer"], row["verdict"]), "already reviewed")
            return "duplicate"
        db.execute("UPDATE inbox SET reviewer=?, verdict=? WHERE slot=?", (actor, verdict, slot))
        return "accepted" if verdict == "accept" else "rejected"


def withdraw(path, actor, slot, pin):
    """Suppress further handoff, preserving the original vote and submission."""
    with _connect(path, actor, "publisher") as db:
        row = _item(db, slot, pin)
        if row["withdrawn_by"]:
            check(row["withdrawn_by"] == actor, "already withdrawn")
            return "duplicate"
        check(row["verdict"] != "reject", "already rejected")
        db.execute("UPDATE inbox SET withdrawn_by=? WHERE slot=?", (actor, slot))
        return "withdrawn"


def inspect(path):
    """Private snapshot. A consumer must recheck eligibility before using intents."""
    items = []
    with _connect(path) as db:
        for row in db.execute("SELECT * FROM inbox ORDER BY slot"):
            state = {None: "pending", "accept": "accepted", "reject": "rejected"}[row["verdict"]]
            if row["withdrawn_by"]:
                state = "withdrawn"
            intents = _intents(row["observation_id"]) if state == "accepted" else {}
            items.append(dict(row, state=state, intent_ids=intents))
    return items
