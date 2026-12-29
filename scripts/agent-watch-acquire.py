"""Manual HTTPS acquisition for one reviewed public file. Never scheduled or imported by the reader."""
import argparse
from http.client import HTTPException
from pathlib import Path
import sys
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

sys.path.insert(0, str(Path(__file__).resolve().with_name("agent-watch")))
from model import check, encode, number
from vintage_archive import Archive, summary, valid_etag
from vintage_sources import SOURCES


class SourceRedirect(HTTPRedirectHandler):
    def __init__(self, host):
        self.host = host

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        dst = urlsplit(newurl)
        host = dst.hostname or ""
        hub = self.host == "huggingface.co" and host.endswith((".huggingface.co", ".hf.co"))
        check(dst.scheme == "https" and dst.port in (None, 443) and dst.username is None
              and (host == self.host or hub), "unreviewed redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def acquire(store, name, budget, *, opener=None):
    src = SOURCES[name]
    number(budget, src.size)
    headers = {"User-Agent": "Augnes-Agent-Watch/1.0 (+https://github.com/hynk-studio/augnes)"}
    tag = None
    if store.record(name).exists():
        original = store.read(name)
        tag = original["receipt"]["etag"]
        if valid_etag(tag):
            headers["If-None-Match"] = tag
        else:
            return dict(summary(original), transport="verified_local_copy", received_bytes=0)
    client = opener or build_opener(SourceRedirect(urlsplit(src.url).hostname))
    try:
        response = client.open(Request(src.url, headers=headers), timeout=60)
    except HTTPError as exc:
        with exc:
            if exc.code == 304 and valid_etag(tag) and exc.headers.get("ETag", tag) == tag:
                return dict(summary(store.read(name)), transport="not_modified", received_bytes=0)
            raise ValueError(f"HTTP {exc.code}, no collection") from None
    with response:
        check(response.status == 200 and response.headers.get("Content-Encoding", "identity") == "identity",
              "expected a complete, unencoded file")
        length = response.headers.get("Content-Length")
        check(length is None or length == str(src.size), "unreviewed size")
        validator = response.headers.get("ETag")
        doc = store.ingest(name, response, via="https", etag=validator if valid_etag(validator) else None)
    return dict(summary(doc), transport="downloaded", received_bytes=src.size)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("directory")
    p.add_argument("delivery", choices=SOURCES)
    p.add_argument("--max-bytes", type=int, required=True)
    args = p.parse_args()
    try:
        print(encode(acquire(Archive(args.directory), args.delivery, args.max_bytes)))
    except (OSError, ValueError, KeyError, TypeError, OverflowError, HTTPException, RecursionError) as exc:
        # Do not echo redirects, signed query strings, response content or local paths.
        print(encode(dict(state="hold", source=args.delivery, error=type(exc).__name__)))
        return 1


if __name__ == "__main__":
    sys.exit(main())
