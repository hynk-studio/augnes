"""Agent Watch — explicit local paths only. Run with -B to skip bytecode."""
import argparse
import json
from pathlib import Path
import sqlite3

import ledger
from model import activity, adjacent, compare_revisions, encode


def unique_object(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("duplicate JSON field")
    return obj


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"), object_pairs_hook=unique_object)


def run(args):
    cmd, db = args.command, args.db
    if cmd == "init":
        ledger.initialize(db)
        return {"initialized": True}
    if cmd == "backup":
        return ledger.backup(db, args.archive)
    if cmd == "restore":
        return ledger.restore(args.archive, db, args.sha256)
    if cmd == "load":
        packet = read_json(args.packet)
        with ledger.connect(db, write=True) as conn:
            return ledger.ingest(conn, packet)
    with ledger.connect(db, write=cmd == "assess") as conn:
        if cmd == "verify":
            return ledger.verify(conn)
        if cmd == "citations":
            return ledger.citations(conn, args.as_of)
        if cmd == "history":
            return ledger.history(conn, args.question_id, args.as_of)
        if cmd == "diff":
            return compare_revisions(ledger.require_snapshot(conn, args.source, args.before),
                                     ledger.require_snapshot(conn, args.source, args.after))
        if cmd == "assess":
            return ledger.record(conn, args.source, args.revision, read_json(args.question),
                                 args.threshold_bp)
        snap = ledger.snapshot(conn, args.source, revision=args.revision,
                               lens=args.lens, as_of=args.as_of,
                               original_times=cmd == "show" and args.original_times)
        if snap is None or cmd == "show":
            return snap
        if cmd == "pairs":
            return list(adjacent(snap))
        if cmd == "activity":
            return activity(snap, args.start, args.end)
        raise ValueError("unknown command")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("db", help="private SQLite path outside the checkout")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("init")
    commands.add_parser("verify")
    commands.add_parser("backup").add_argument("archive")
    restore = commands.add_parser("restore")
    restore.add_argument("archive")
    restore.add_argument("sha256")
    commands.add_parser("load").add_argument("packet")
    for cmd in ("show", "pairs", "activity"):
        p = commands.add_parser(cmd)
        p.add_argument("source")
        p.add_argument("--revision")
        p.add_argument("--as-of")
        p.add_argument("--lens", choices=["available", "verified"], default="verified")
        if cmd == "show":
            p.add_argument("--original-times", action="store_true")
        if cmd == "activity":
            p.add_argument("start")
            p.add_argument("end")
    diff = commands.add_parser("diff")
    diff.add_argument("source")
    diff.add_argument("before")
    diff.add_argument("after")
    assess = commands.add_parser("assess")
    assess.add_argument("source")
    assess.add_argument("revision")
    assess.add_argument("question")
    assess.add_argument("--threshold-bp", type=int, default=0)
    history = commands.add_parser("history")
    history.add_argument("question_id")
    history.add_argument("--as-of")
    commands.add_parser("citations").add_argument("as_of")
    args = parser.parse_args()
    try:
        print(encode(run(args)))
    except (OSError, sqlite3.Error, ValueError, KeyError, TypeError, OverflowError) as error:
        parser.exit(1, f"Agent Watch: {error}\n")


if __name__ == "__main__":
    main()
