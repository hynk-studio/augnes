"""Private customer support review. The CLI can inspect and draft, never authorize."""
import argparse
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import secrets
import sqlite3

from editions import token
from ledger import new_file
from model import check, digest, encode
from support_delta import compare, descriptor, edition
import support_source as supplier


APP = 1096230713


def _record(db, parent, action, actor, **fields):
    entry = dict(parent=parent, action=action, actor=actor,
                 at=datetime.now(timezone.utc).isoformat(), **fields)
    pin = digest(entry)
    db.execute("INSERT INTO journal (pin, entry) VALUES (?, ?)", (pin, encode(entry)))
    return pin


def initialize(path, selection, approved_edition, *, agent, reviewer, owner):
    """Bootstrap only from a host-confirmed existing citation and role assignments."""
    roles = dict(agent=token(agent), reviewer=token(reviewer), owner=token(owner))
    check(len(set(roles.values())) == 3, "distinct roles required")
    source = dict(supplier.baseline(selection), rows=1006430)
    raw = descriptor(source)
    check(edition(raw) == approved_edition, "initial citation mismatch")
    with new_file(path) as temp:
        with closing(sqlite3.connect(temp)) as db, db:
            db.executescript(f"""PRAGMA application_id={APP};
                CREATE TABLE journal (seq INTEGER PRIMARY KEY, pin TEXT UNIQUE NOT NULL,
                                      entry TEXT NOT NULL) STRICT;""")
            return _record(db, None, "initialize", owner, roles=roles, nonce=secrets.token_hex(16),
                           source=source, raw=raw)


@contextmanager
def _journal(path, expected=None, *, write=False):
    uri = Path(path).resolve().as_uri() + ("?mode=rw" if write else "?mode=ro")
    with closing(sqlite3.connect(uri, uri=True)) as db, db:
        db.execute("PRAGMA trusted_schema=OFF")
        check(db.execute("PRAGMA application_id").fetchone()[0] == APP, "unknown review journal")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        head, revisions, files, months = None, set(), set(), set()
        active = latest = raw = roles = report = None
        for pin, line in db.execute("SELECT pin, entry FROM journal ORDER BY seq"):
            e = json.loads(line)
            check(e["parent"] == head and digest(e) == pin, "broken review journal")
            head = pin
            if "source" in e:
                latest = e["source"]
                revisions.add(latest["revision"])
                files.add(latest["sha256"])
                months.update(latest["months"])
            if "raw" in e:
                active, raw = latest, e["raw"]
            if e["action"] == "initialize":
                roles, state = e["roles"], "current"
            else:
                state = e["state"]
                if "report" in e:
                    report = e["report"]
        check(head and (expected == head or expected is None and not write), "stale checkpoint")
        yield db, dict(checkpoint=head, state=state, active=active, latest=latest, raw=raw,
                       roles=roles, report=report, revisions=revisions, files=files, months=months)


def _status(s):
    return dict(checkpoint=s["checkpoint"], state=s["state"], edition=edition(s["raw"]),
                last_report=s["report"])


def inspect(path):
    with _journal(path) as (_, s):
        return _status(s)


def _meta(source):
    return {k: v for k, v in source.items() if k != "months"}


def _assess(s, manifest, manifest_sha, revision, csv_path):
    check(s["state"] != "withdrawn", "withdrawn")
    with Path(manifest).open("rb") as stream:
        data = stream.read(supplier.MAX_MANIFEST + 1)
    check(sha256(data).hexdigest() == manifest_sha, "manifest pin mismatch")
    meta = supplier.metadata(data, revision)
    previous = _meta(s["latest"])
    result = dict(checkpoint=s["checkpoint"], state=s["state"], edition=edition(s["raw"]),
                  manifest_sha=manifest_sha, source=meta)
    # Unrelated repository commits alone cannot create a correction.
    same = meta == dict(previous, revision=revision)
    if not same or revision != previous["revision"]:
        check(revision not in s["revisions"], "revision conflict or replay")
    if same and s["state"] != "paused":
        if csv_path is not None:
            supplier.ingest(Path(csv_path), data, revision)
        return dict(result, kind="unchanged"), None
    old_file = meta["sha256"] != previous["sha256"] and meta["sha256"] in s["files"]
    check(not old_file or s["state"] != "current", "previously superseded file")
    check(meta["release"] >= previous["release"] and
          tuple(map(int, meta["version"].split("."))) >= tuple(map(int, previous["version"].split("."))),
          "source rollback")
    if csv_path is None:
        return dict(result, kind="needs_csv"), None
    source = dict(supplier.ingest(Path(csv_path), data, revision), rows=meta["rows"])
    delta = compare(s["active"], s["latest"], source, s["raw"], s["state"] != "current", s["months"])
    # Fresh revisions can restore known bytes only to resume the approved pair.
    check(not old_file or delta["action"] == "review_resume", "previously superseded file")
    report = dict(result, kind="proposal", **delta)
    return dict(report, proposal_id=digest(report)), source


def preview(path, manifest, manifest_sha, revision, csv_path=None):
    """Use pinned host inputs. A report has no decision or publication capability."""
    with _journal(path) as (_, state):
        return _assess(state, manifest, manifest_sha, revision, csv_path)[0]


def _authorize(s, role, actor):
    check(s["state"] != "withdrawn", "withdrawn")
    check(s["roles"][role] == actor, "wrong role")


def submit(path, actor, checkpoint, proposal_id, manifest, manifest_sha, revision, csv_path):
    """Reconstruct the proposal from the host's files before a short serialized write."""
    with _journal(path, checkpoint) as (_, s):
        _authorize(s, "agent", actor)
        report, source = _assess(s, manifest, manifest_sha, revision, csv_path)
        check(source and report["proposal_id"] == proposal_id, "proposal mismatch")
        state = report["citation"]["on_submit"]
    with _journal(path, checkpoint, write=True) as (db, _):
        return _record(db, checkpoint, "submit", actor, state=state, source=source, report=report)


def review(path, actor, checkpoint, proposal_id, *, accept):
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "reviewer", actor)
        report = s["report"]
        check(s["state"] == "hold" and report["proposal_id"] == proposal_id
              and type(accept) is bool, "expected pending proposal")
        check(not accept or report["candidate_edition"], "unresolved comparison")
        return _record(db, checkpoint, "review", actor, state="reviewed" if accept else "declined")


def approve(path, actor, checkpoint, expected_edition):
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "owner", actor)
        check(s["state"] == "reviewed", "review required")
        raw = s["raw"] if s["report"]["action"] == "review_resume" else descriptor(s["latest"], s["raw"])
        check(edition(raw) == expected_edition == s["report"]["candidate_edition"], "edition mismatch")
        return _record(db, checkpoint, "approve", actor, state="current", raw=raw)


def withdraw(path, actor, checkpoint):
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "owner", actor)
        return _record(db, checkpoint, "withdraw", actor, state="withdrawn")


def pause(path, actor, checkpoint):
    """Suspend reuse even when the host cannot parse a changed delivery."""
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "owner", actor)
        return _record(db, checkpoint, "pause", actor, state="paused", report=None)


def bindings(path, trusted_checkpoint):
    """For the host only. Require its independent durable head even on a read."""
    check(trusted_checkpoint, "missing checkpoint")
    with _journal(path, trusted_checkpoint) as (_, s):
        if s["state"] != "current":
            return {"AGENT_WATCH_REVIEW": "withdrawn" if s["state"] == "withdrawn" else "hold"}
        return {"AGENT_WATCH_SUPPORT": s["raw"], "AGENT_WATCH_REVIEW": "sha256:" + edition(s["raw"])}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("journal", type=Path)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("status")
    proposal = commands.add_parser("preview")
    proposal.add_argument("manifest", type=Path)
    proposal.add_argument("manifest_sha")
    proposal.add_argument("revision")
    proposal.add_argument("--csv", type=Path)
    args = parser.parse_args()
    try:
        report = inspect(args.journal) if args.command == "status" else preview(
            args.journal, args.manifest, args.manifest_sha, args.revision, args.csv)
        print(encode(report))
    except (ValueError, OSError, sqlite3.Error) as exc:
        parser.exit(1, f"Agent Watch: {exc}\n")


if __name__ == "__main__":
    main()
