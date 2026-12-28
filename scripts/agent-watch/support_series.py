"""Offline approval of adjacent customer-support comparisons as one consistent set."""
from contextlib import closing, contextmanager
from hashlib import sha256
import json
from pathlib import Path
import secrets
import sqlite3

from editions import token
from ledger import new_file
from model import check, digest, period
from public_support import MONTHS, SUPPORT
from support_delta import _difference, _values, descriptor, edition
from support_review import _authorize, _meta, _record
import support_source as supplier


FIRST = "2026-04"
APP = 1096230714


def baseline(selection):
    return dict(supplier.baseline(Path(selection), first=FIRST), rows=1006430)


def _calendar(last):
    start, stop = period(FIRST), period(last)
    check(period(MONTHS[-1]) <= stop < start + 120, "unsupported series span")
    return [f"{i // 12:04d}-{i % 12 + 1:02d}" for i in range(start - 1, stop)]


def _compact(value):
    return json.dumps(value, separators=(",", ":"))


def _pin(raw):
    return sha256(("augnes.agent-watch.series.v1\n" + raw).encode()).hexdigest()


def _end(entry):
    return entry.get("months", MONTHS)[1]


def _entry(source, months, previous):
    prior = _compact(previous) if previous else None
    if tuple(months) == MONTHS:
        return json.loads(descriptor(source, prior))
    groups = [source["months"][month] for month in months]
    return dict(revision=source["revision"], sha256=source["sha256"],
                support=[group[SUPPORT][1] for group in groups],
                pool=[sum(v for _, v in group.values()) for group in groups],
                supersedes=previous["supersedes"] + [edition(prior)] if previous else [],
                source=dict(release=source["release"], version=source["version"]), months=months)


def _assess(source, active=None, raw=None, held=()):
    # Only a changed constituent or a changed interpretation replaces a pair.
    # A new file alone must not invalidate every historical edition.
    calendar = _calendar(source["release"])
    rows = source["months"]
    before = active["months"] if active else {}
    roster = (before or rows).get(FIRST, {})
    labels = {k: row[0] for k, row in roster.items()}
    check(len(labels) == 20 and SUPPORT in labels, "unrecognized baseline")
    prev = {_end(v): v for v in json.loads(raw)["series"]} if raw else {}
    blockers, changed = [], []
    if source["method"] != supplier.METHOD:
        blockers.append("methodology")
    guide_changed = bool(active and source["guide"] != active["guide"])
    for month in calendar:
        group = rows.get(month, {})
        if {k: row[0] for k, row in group.items()} != labels:
            blockers.append(month + ":coverage_or_definition")
        elif not 0 < sum(v for _, v in group.values()) <= 10000:
            blockers.append(month + ":unsupported_total")
        if month in before and before[month] != group:
            changed.append(month)

    entries, affected, added = [], [], []
    for start, end in zip(calendar, calendar[1:]):
        previous = prev.get(end)
        if previous is None:
            added.append(end)
        elif start in changed or end in changed or guide_changed or source["method"] != supplier.METHOD:
            affected.append(end)
        else:
            entries.append(previous)
            continue
        if not blockers:
            entry = _entry(source, [start, end], previous)
            if len(_compact(entry)) > 4096:
                blockers.append(end + ":citation_history_capacity")
            entries.append(entry)
    candidate = _compact(dict(series=entries))
    if len(candidate) > 65536:
        blockers.append("series_capacity")
    delta = dict(changed=changed, added=added, affected=affected, held=sorted(set(held).union(affected)),
                 guide_changed=guide_changed, blockers=blockers,
                 historical={m: _difference(before[m], rows.get(m, {}), labels.keys()) for m in changed},
                 later={m: _values(rows.get(m, {}), labels.keys()) for m in added},
                 candidate_edition=None if blockers else _pin(candidate))
    return delta, None if blockers else candidate


def initial_edition(selection):
    """Offer the complete series pin for independent review before opt-in."""
    report, _ = _assess(baseline(selection))
    check(not report["blockers"], "invalid baseline")
    return report["candidate_edition"]


def initialize(path, selection, original_edition, approved_series, *, agent, reviewer, owner):
    """Fresh opt-in from the original comparison only. Never overwrite a review journal."""
    roles = dict(agent=token(agent), reviewer=token(reviewer), owner=token(owner))
    check(len(set(roles.values())) == 3, "distinct roles required")
    source = baseline(selection)
    report, raw = _assess(source)
    check(raw and original_edition == edition(descriptor(source)) and
          approved_series == report["candidate_edition"], "initial edition mismatch")
    with new_file(path) as temp:
        with closing(sqlite3.connect(temp)) as db, db:
            db.executescript(f"""PRAGMA application_id={APP};
                CREATE TABLE journal (seq INTEGER PRIMARY KEY, pin TEXT UNIQUE NOT NULL,
                                      entry TEXT NOT NULL) STRICT;""")
            return _record(db, None, "initialize", owner, roles=roles, nonce=secrets.token_hex(16),
                           source=source, raw=raw, state="current", held=[])


@contextmanager
def _journal(path, expected=None, *, write=False):
    uri = Path(path).resolve().as_uri() + ("?mode=rw" if write else "?mode=ro")
    with closing(sqlite3.connect(uri, uri=True)) as db, db:
        db.execute("PRAGMA trusted_schema=OFF")
        check(db.execute("PRAGMA application_id").fetchone()[0] == APP, "unknown series journal")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        s = dict(checkpoint=None, revisions=set(), files=set(), report=None)
        for pin, line in db.execute("SELECT pin, entry FROM journal ORDER BY seq"):
            e = json.loads(line)
            check(e["parent"] == s["checkpoint"] and digest(e) == pin, "broken series journal")
            s.update(checkpoint=pin, state=e["state"])
            for field in ("roles", "held", "report"):
                if field in e:
                    s[field] = e[field]
            if "source" in e:
                s["latest"] = e["source"]
                s["revisions"].add(e["source"]["revision"])
                s["files"].add(e["source"]["sha256"])
            if "raw" in e:
                s.update(raw=e["raw"], active=s["latest"])
        check(s["checkpoint"] and (s["checkpoint"] == expected or not write and expected is None),
              "stale checkpoint")
        yield db, s


def inspect(path):
    with _journal(path) as (_, s):
        return dict(checkpoint=s["checkpoint"], state=s["state"], edition=_pin(s["raw"]),
                    held=s["held"], last_report=s["report"])


def _preview(s, manifest, manifest_sha, revision, csv_path):
    check(s["state"] != "withdrawn", "withdrawn")
    data = supplier._read(Path(manifest), supplier.MAX_MANIFEST)
    check(sha256(data).hexdigest() == manifest_sha, "manifest pin mismatch")
    meta = supplier.metadata(data, revision)
    previous = _meta(s["latest"])
    result = dict(checkpoint=s["checkpoint"], state=s["state"], edition=_pin(s["raw"]),
                  manifest_sha=manifest_sha, source=meta)
    same = meta == dict(previous, revision=revision)
    if not same or revision != previous["revision"]:
        check(revision not in s["revisions"], "revision conflict or replay")
    check(meta["release"] >= previous["release"] and
          tuple(map(int, meta["version"].split("."))) >= tuple(map(int, previous["version"].split("."))),
          "source rollback")
    if same and s["state"] != "paused":
        if csv_path is not None:
            supplier.ingest(Path(csv_path), data, revision, first=FIRST)
        return dict(result, kind="unchanged"), None
    if csv_path is None:
        return dict(result, kind="needs_csv"), None
    source = dict(supplier.ingest(Path(csv_path), data, revision, first=FIRST), rows=meta["rows"])
    delta, raw = _assess(source, s["active"], s["raw"], s["held"])
    if meta["sha256"] != previous["sha256"] and meta["sha256"] in s["files"]:
        check(s["state"] != "current" and raw == s["raw"], "previously superseded file")
    report = dict(result, kind="proposal", **delta)
    return dict(report, proposal_id=digest(report)), source


def preview(path, manifest, manifest_sha, revision, csv_path=None):
    with _journal(path) as (_, s):
        return _preview(s, manifest, manifest_sha, revision, csv_path)[0]


def submit(path, actor, checkpoint, proposal_id, manifest, manifest_sha, revision, csv_path):
    with _journal(path, checkpoint) as (_, s):
        _authorize(s, "agent", actor)
        report, source = _preview(s, manifest, manifest_sha, revision, csv_path)
        check(source and report["proposal_id"] == proposal_id, "proposal mismatch")
    with _journal(path, checkpoint, write=True) as (db, _):
        return _record(db, checkpoint, "submit", actor, source=source, report=report,
                       held=report["held"], state="pending")


def review(path, actor, checkpoint, proposal_id, *, accept):
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "reviewer", actor)
        check(s["state"] == "pending" and s["report"]["proposal_id"] == proposal_id
              and type(accept) is bool, "expected pending proposal")
        check(not accept or s["report"]["candidate_edition"], "unresolved series")
        return _record(db, checkpoint, "review", actor, state="reviewed" if accept else "declined")


def approve(path, actor, checkpoint, expected_edition):
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "owner", actor)
        check(s["state"] == "reviewed", "review required")
        report, raw = _assess(s["latest"], s["active"], s["raw"], s["held"])
        check(raw and report["candidate_edition"] == expected_edition == s["report"]["candidate_edition"],
              "edition mismatch")
        return _record(db, checkpoint, "approve", actor, state="current", raw=raw, held=[])


def pause(path, actor, checkpoint):
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "owner", actor)
        held = [_end(e) for e in json.loads(s["raw"])["series"]]
        return _record(db, checkpoint, "pause", actor, state="paused", held=held, report=None)


def withdraw(path, actor, checkpoint):
    with _journal(path, checkpoint, write=True) as (db, s):
        _authorize(s, "owner", actor)
        return _record(db, checkpoint, "withdraw", actor, state="withdrawn")


def _projection(path, trusted_checkpoint, *, topics):
    """Build both views from one checkpoint and the same filtered pairs."""
    check(trusted_checkpoint, "missing checkpoint")
    with _journal(path, trusted_checkpoint) as (_, s):
        if s["state"] == "withdrawn":
            return {"AGENT_WATCH_REVIEW": "withdrawn"}, None, None
        view = json.loads(s["raw"])
        for i, entry in enumerate(view["series"]):
            if _end(entry) in s["held"]:
                view["series"][i] = dict(months=entry.get("months", list(MONTHS)),
                                         hold=[edition(_compact(entry)), *entry["supersedes"]])
        raw = _compact(view)
        pin = _pin(raw)
        env = {"AGENT_WATCH_SUPPORT": raw, "AGENT_WATCH_REVIEW": "sha256:" + pin}
        if not topics:
            return env, None, None

        # The latest delivery can still be under review. Only the approved
        # source has passed the baseline roster and monthly coverage checks.
        groups = s["active"]["months"]
        ids = sorted(groups[FIRST])
        pairs = []
        for entry in view["series"]:
            if "hold" in entry:
                pairs.append(None)
            else:
                pairs.append([[groups[m][k][1] for k in ids] for m in entry.get("months", MONTHS)])
        data = _compact(dict(series=pin, ids=ids, pairs=pairs))
        digest = sha256(("augnes.agent-watch.topics.v1\n" + data).encode()).hexdigest()
        return env, data, digest


def bindings(path, trusted_checkpoint):
    """Apply the whole reviewed set or its filtered hold view in one host update."""
    return _projection(path, trusted_checkpoint, topics=False)[0]


def topic_edition(path, trusted_checkpoint):
    """Offer a digest for independent review, or None after withdrawal."""
    return _projection(path, trusted_checkpoint, topics=True)[2]


def topic_bindings(path, trusted_checkpoint, approved_topics):
    """Replace all bindings together. A stale opt-in must never suppress a hold."""
    env, data, pin = _projection(path, trusted_checkpoint, topics=True)
    if pin and approved_topics == pin:
        env.update(AGENT_WATCH_TOPICS=data, AGENT_WATCH_TOPICS_REVIEW="sha256:" + pin)
    elif pin and approved_topics:
        # A stale grant cannot publish data. Existing topic citations should
        # signal review, rather than disappearing during the handover.
        env["AGENT_WATCH_TOPICS_REVIEW"] = "hold"
    return env
