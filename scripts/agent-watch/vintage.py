"""Inspect fixed public aggregate releases privately. This command makes no requests."""
import argparse
from pathlib import Path
import sys

from model import encode
from vintage_archive import Archive, select, summary
from vintage_read import difference, render, trend
from vintage_sources import SOURCES


def execute(args):
    store = Archive(args.directory)
    if args.command == "ingest":
        if args.path:
            with Path(args.path).open("rb") as f:
                return summary(store.ingest(args.delivery, f))
        return summary(store.ingest(args.delivery))
    if args.command == "status":
        return store.status(args.names or SOURCES)
    if args.command == "resolve":
        return store.resolve(args.citation)
    doc = store.read(args.delivery)
    if args.command == "diff":
        return difference(doc, store.read(args.later))
    if args.command == "browse":
        return dict(summary(doc), series=sorted({r["series"] for r in doc["snapshot"]["rows"]}),
                    rows=doc["snapshot"]["rows"])
    if args.command == "cite":
        return select(doc, args.series, args.start)
    return trend(doc, args.series, args.start, args.following)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory")
    sub = parser.add_subparsers(dest="command", required=True)
    for cmd in ("ingest", "status", "browse", "cite", "resolve", "diff", "trend"):
        p = sub.add_parser(cmd)
        if cmd == "status":
            p.add_argument("names", nargs="*")
        elif cmd == "resolve":
            p.add_argument("citation")
        else:
            p.add_argument("delivery", choices=SOURCES)
        if cmd == "ingest":
            p.add_argument("path", nargs="?")
        if cmd in ("cite", "trend"):
            p.add_argument("series")
            p.add_argument("start")
        if cmd == "trend":
            p.add_argument("following")
        if cmd == "diff":
            p.add_argument("later", choices=SOURCES)
        if cmd in ("cite", "resolve", "trend"):
            p.add_argument("--html", action="store_true")
    args = parser.parse_args()
    try:
        result = execute(args)
        print(render(result) if getattr(args, "html", False) else encode(result))
    except (OSError, ValueError, KeyError, TypeError, AttributeError, OverflowError, RecursionError) as exc:
        print(encode(dict(state="hold", error=type(exc).__name__, operation=args.command)), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
