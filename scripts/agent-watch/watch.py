"""Agent Watch — explicit local paths only. Run with -B to skip bytecode."""
import argparse
import json
from pathlib import Path
import sqlite3

import ledger
import refresh
from model import activity, adjacent, compare_revisions, encode


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"), object_pairs_hook=refresh.unique_object)


def run(args):
    cmd, db = args.command, args.db
    coverage = read_json(args.coverage) if getattr(args, "coverage", None) else None
    if cmd in ("latest", "cite", "check-citation", "poll-citation"):
        import channel
        import discover
        graph = Path(__file__).resolve().parents[2] / "apps/web_planning/src/news-watch-ai-history.json"
        archive = read_json(graph)

        def get(path):
            return channel.response(db, args.issue, archive, path)

        if cmd == "cite":
            return discover.find(get, args.entry, args.topic)
        if cmd == "check-citation":
            return discover.verify(get, read_json(args.citation))
        if cmd == "poll-citation":
            return discover.poll(get, read_json(args.citation))
        return channel.response(db, args.issue, archive, args.path, args.method)
    if cmd == "preview":
        from catalog import response
        from model import check, digest
        spec = read_json(args.spec)
        check(digest(spec) == args.expected, "unrecognized preview input")
        graph = Path(__file__).resolve().parents[2] / "apps/web_planning/src/news-watch-ai-history.json"
        bundle, journal = spec["bundle"], spec["journal"]
        return response(args.path, args.method, db, bundle, digest(bundle),
                        journal, digest(journal), read_json(graph))
    if cmd == "rehearse":
        import editorial
        return editorial.rehearsal(read_json(args.journal), args.expected)
    if cmd == "witness":
        from sources import witness
        return witness(args.source_id, read_json(args.document), args.file, args.expected)
    if cmd == "bulletin":
        from bulletin import prepare
        with ledger.connect(db) as conn:
            return prepare(conn, read_json(args.profile), args.expected, args.file)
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
    if cmd == "refresh":
        spec = read_json(args.manifest)
        refresh.validate(spec)
        paths = {}
        for selected in args.part:
            name, sep, path = selected.partition("=")
            if not sep or not path or name in paths or name not in (spec["required"] | spec["optional"]):
                raise ValueError("expected a unique declared NAME=PATH")
            paths[name] = path
        parts = refresh.read_parts(paths)
        with ledger.connect(db, write=True) as conn:
            return refresh.receive(conn, spec, parts, args.reviewed_policy)
    if cmd == "unavailable":
        with ledger.connect(db, write=True) as conn:
            return refresh.unavailable(conn, args.source, args.reason)
    with ledger.connect(db, write=cmd == "assess") as conn:
        if cmd == "trace":
            import impact
            return impact.trace(conn, read_json(args.request))
        if cmd == "compare":
            import contrast
            return contrast.run(conn, read_json(args.request), coverage=coverage)
        if cmd in ("handoff", "resume"):
            import handoff
            if cmd == "handoff":
                return handoff.export(conn, read_json(args.request), args.directory, coverage=coverage)
            return handoff.resume(conn, read_json(args.bundle), Path(args.original).read_bytes(),
                                  coverage=coverage)
        if cmd == "receipts":
            return refresh.history(conn, args.source, args.revision)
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
            return activity(snap, args.start, args.end, coverage=coverage)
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
    compare = commands.add_parser("compare")
    compare.add_argument("request")
    compare.add_argument("--coverage", help="reviewed coverage JSON for research only")
    commands.add_parser("trace").add_argument("request")
    latest = commands.add_parser("latest", help="read the shared local coordinator checkpoint")
    latest.add_argument("issue")
    latest.add_argument("path")
    latest.add_argument("--method", choices=["GET", "HEAD"], default="GET")
    cite = commands.add_parser("cite", help="find a topic and return its pinned citation")
    cite.add_argument("issue")
    cite.add_argument("topic", help="topic ID or complete label")
    cite.add_argument("--entry", default="/public-entry.json", help="local entry path")
    for action in ("check-citation", "poll-citation"):
        reader = commands.add_parser(action)
        reader.add_argument("issue")
        reader.add_argument("citation", help="local citation JSON file")
    preview = commands.add_parser("preview")
    preview.add_argument("spec")
    preview.add_argument("expected", help="reviewed digest of current bundle and editorial journal")
    preview.add_argument("path", help="local reading path, with optional .json suffix")
    preview.add_argument("--method", choices=["GET", "HEAD"], default="GET")
    rehearsal = commands.add_parser("rehearse")
    rehearsal.add_argument("journal")
    rehearsal.add_argument("expected")
    witness = commands.add_parser("witness")
    witness.add_argument("source_id")
    witness.add_argument("document")
    witness.add_argument("file")
    witness.add_argument("expected", help="independent SHA-256 pin for the original file")
    bulletin = commands.add_parser("bulletin")
    bulletin.add_argument("profile")
    bulletin.add_argument("expected", help="reviewed profile digest")
    bulletin.add_argument("file")
    handoff = commands.add_parser("handoff")
    handoff.add_argument("request")
    handoff.add_argument("directory")
    resume = commands.add_parser("resume")
    resume.add_argument("bundle")
    resume.add_argument("original")
    for p in (handoff, resume):
        p.add_argument("--coverage", required=True, help="reviewed activity coverage JSON")
    intake = commands.add_parser("refresh")
    intake.add_argument("manifest")
    intake.add_argument("--part", action="append", default=[], metavar="NAME=PATH")
    intake.add_argument("--reviewed-policy")
    receipts = commands.add_parser("receipts")
    receipts.add_argument("source")
    receipts.add_argument("--revision")
    unavailable = commands.add_parser("unavailable")
    unavailable.add_argument("source")
    unavailable.add_argument("reason", choices=["delayed", "stopped"])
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
            p.add_argument("--coverage", required=True, help="reviewed activity coverage JSON")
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
        result = run(args)
        print(encode(result))
        if args.command == "refresh" and result["status"] in ("waiting", "policy_review", "quarantined"):
            parser.exit(2)
    except (OSError, sqlite3.Error, ValueError, KeyError, TypeError, OverflowError) as error:
        parser.exit(1, f"Agent Watch: {error}\n")


if __name__ == "__main__":
    main()
