"""Replay individually reviewed local extracts as a private, multi-source directory."""
import argparse
from datetime import date
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

from editions import fingerprint
from ledger import new_file
from model import check, digest, encode, number, text
import reading_index as index
from refresh import sha, unique_object
from relations import reading_pin
from series_extract import extract


LICENSES = {"api_support": "CC BY", "signals_kr": "CC BY 4.0",
            "x402": "CC BY 4.0", "wiki_ko": "CC0 1.0"}
BY = "https://creativecommons.org/licenses/by/4.0/"
ZERO = "https://creativecommons.org/publicdomain/zero/1.0/"
LIMIT = 8 * 1024 * 1024  # A selected aggregate, never a full provider dump.


def _review(kind, spec, expected):
    check(digest(spec) == fingerprint(expected) and spec["kind"] == kind and
          spec["scope"] == "private_replay", "missing independent review")
    terms = spec["terms"]
    check(set(terms) == {"license", "license_url", "terms_url", "attribution", "changes",
                         "access", "checked_on"}, "incomplete use conditions")
    check(terms["license"] == LICENSES[kind], "unreviewed license")
    for value in terms.values():
        text(value)
    date.fromisoformat(terms["checked_on"])
    # The Economic Index guide identifies CC BY without specifying a version.
    expected_link = {"CC BY": terms["terms_url"], "CC BY 4.0": BY, "CC0 1.0": ZERO}
    check(terms["license_url"] == expected_link[terms["license"]], "wrong license reference")
    for url in (terms["terms_url"], spec["original"]):
        parts = urlsplit(url)
        check(parts.scheme == "https" and parts.hostname and "@" not in parts.netloc
              and "\\" not in url
              and not any(c.isspace() for c in url), "invalid reference")
    for key in ("revision", "file"):
        text(spec[key])
    for key in ("sha256", "extract_sha256"):
        fingerprint(spec[key])
    number(spec["bytes"], 1)
    if kind == "api_support":
        fingerprint(spec["record_sha256"])
    else:
        number(spec["edition"], 1)


def _project(kind, spec, raw):
    if kind == "api_support":
        record = json.loads(raw, object_pairs_hook=unique_object)
        pin = reading_pin(record)
        check(record["schema"] == "augnes.agent-watch.observation.v1" and
              pin["record_sha256"] == spec["record_sha256"] and
              all(record["source"][k] == spec[k] for k in ("sha256", "revision", "original", "bytes")),
              "wrong monthly reading")
        return record

    periods = spec["periods"]
    result = extract(kind, raw, periods)
    sample = result["sample"]
    source = {k: spec[k] for k in ("revision", "original", "sha256", "bytes", "file", "extract_sha256")}
    source.update(spec["terms"])
    source.update(records=result["records"], row_count=result["row_count"], extract_bytes=len(raw),
                  record_unit="Reviewed extract CSV data row, starting at 1 after its header")
    sample["frequency"] = "quarter" if kind == "signals_kr" else "day"
    identity = [kind, sample["topic_id"], periods]
    analysis = digest([identity, sample, result["values"], source["sha256"], source["extract_sha256"]])
    body = dict(schema="augnes.agent-watch.observation.v2", simulation=True, publication=False,
                id="aw-" + digest(identity), revision=spec["edition"], edition_sha256=digest(spec),
                analysis_sha256=analysis, periods=periods, sample=sample, source=source,
                values=result["values"], limits=result["limits"], recheck=result["recheck"])
    return dict(body, record_sha256=digest(body))


def _remember(cache, record):
    """Create once. The cache is evidence of past reads, never a fallback for missing input."""
    path = cache / (fingerprint(record["record_sha256"]) + ".json")
    body = encode(record).encode()
    try:
        if not path.exists():
            with new_file(path) as temp:
                temp.write_bytes(body)
            return "added"
    except FileExistsError:
        pass  # A concurrent writer won. Check its exact content.
    check(not path.is_symlink() and path.stat().st_size == len(body) and path.read_bytes() == body,
          "stored record mismatch")
    return "repeat"


def _one(kind, spec, path, cache, context):
    with Path(path).open("rb") as f:
        raw = f.read(LIMIT + 1)
    check(len(raw) <= LIMIT and sha(raw) == spec["extract_sha256"], "unexpected extract")
    record = _project(kind, spec, raw)
    if kind == "api_support":
        docs = index.frozen(record, spec["record_sha256"], **context)
    else:
        docs = index.documents(record, {}, snapshot=True)
    item, = docs.pop(index.INDEX)["discovery"]["observations"]
    docs.pop(index.ENTRY)
    item.update(provider=kind, terms=spec["terms"])
    for key, path in (("changes", index.CHANGES), ("relations", index.RELATIONS)):
        target = path if kind == "api_support" else path.replace("/agent-watch/", f"/agent-watch/{kind}/")
        docs[target] = docs.pop(path)
        item[key] = target
        docs[item["href"]][key] = target
    status = _remember(cache, record)
    return docs, item, dict(status=status, input_bytes=len(raw),
                            rows=record["source"].get("row_count", 1))


def collect(cache, reviews, pins, inputs, *, context=None):
    """Pins and input paths come from the host. Review files cannot name files to open."""
    cache = Path(cache)
    check(cache.is_dir() and not cache.is_symlink(), "expected an existing private cache directory")
    check(type(pins) is dict and pins and pins.keys() <= LICENSES.keys(), "unknown sources")
    check(type(inputs) is dict and inputs.keys() <= pins.keys(), "unexpected input")
    docs, items, receipts = {}, [], {}
    invalid = (ValueError, KeyError, IndexError, TypeError, AttributeError, OverflowError)
    for kind in sorted(pins):
        try:
            spec = json.loads(encode(reviews[kind]))
            _review(kind, spec, pins[kind])
        except invalid:
            receipts[kind] = dict(status="policy_hold")
            continue
        if kind not in inputs:
            receipts[kind] = dict(status="unavailable")
            continue
        try:
            pages, item, receipt = _one(kind, spec, inputs[kind], cache, context or {"graph": {}})
            check(pages.keys().isdisjoint(docs), "ambiguous record")
        except OSError:
            receipts[kind] = dict(status="unavailable")
        except invalid:
            receipts[kind] = dict(status="quarantined")
        else:
            receipts[kind] = receipt
            items.append(item)
            docs.update(pages)
    docs[index.ENTRY] = index._document("entry", agent_watch=index.INDEX)
    docs[index.INDEX] = index._document("preview", page="collection", discovery=dict(observations=items),
                                        unavailable=[k for k, r in receipts.items()
                                                     if r["status"] not in ("added", "repeat")])
    return dict(documents=docs, receipts=receipts)


def response(collection, path):
    doc = collection["documents"].get(path)
    return dict(status=200 if doc else 404, cache="no-store", mime="application/json",
                body=encode(doc) if doc else "")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache")
    parser.add_argument("reviews")
    parser.add_argument("pins")
    parser.add_argument("--input", action="append", default=[], metavar="KIND=PATH")
    output = parser.add_mutually_exclusive_group()
    output.add_argument("--bundle", type=Path, help="write a new private HTML and JSON ZIP")
    output.add_argument("--topic", help="return one citation instead of all documents")
    args = parser.parse_args()
    paths = {}
    try:
        if args.topic is not None:
            text(args.topic)
        for value in args.input:
            kind, sep, path = value.partition("=")
            check(sep and path and kind not in paths, "expected unique KIND=PATH")
            paths[kind] = path
        reviews, pins = (json.loads(Path(p).read_bytes(), object_pairs_hook=unique_object)
                         for p in (args.reviews, args.pins))
        result = collect(args.cache, reviews, pins, paths)
        if args.bundle is not None:
            from collection_reader import write_bundle
            write_bundle(result, args.bundle)
        elif args.topic is not None:
            import discover
            print(encode(discover.find(lambda p: response(result, p), index.ENTRY, args.topic)))
        else:
            print(encode(result))
        if result["documents"][index.INDEX]["unavailable"]:
            return 2
    except (ValueError, OSError, KeyError, TypeError) as exc:
        parser.exit(1, f"Agent Watch: {exc}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
