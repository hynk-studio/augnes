"""Manual read-only Hub intake. Never invoked by the Worker or offline ledger."""
import argparse
from contextlib import contextmanager
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

sys.path.insert(0, str(Path(__file__).resolve().with_name("agent-watch")))
from model import check, number
import release_inbox
from support_source import MAX_MANIFEST, _read, unique_object

ROOT = "https://huggingface.co"
NAME = "Anthropic/EconomicIndex"
API = ROOT + "/api/datasets/" + NAME
FILES = ROOT + "/datasets/" + NAME + "/resolve/"
PIN = re.compile("[a-f0-9]{40}")


class Redirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        dest = urlsplit(newurl)
        host = dest.hostname or ""
        check(dest.scheme == "https" and dest.port in (443, None) and dest.username is None and
              (host == "huggingface.co" or host.endswith((".huggingface.co", ".hf.co"))),
              "unexpected download host")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Unavailable(OSError):
    def __init__(self, headers):
        seconds = headers.get("Retry-After", "")
        delay = re.search(r"\bt=(\d{1,9})\b", headers.get("RateLimit", ""))
        self.wait_seconds = int(seconds) if re.fullmatch("[0-9]{1,9}", seconds) else (
            int(delay[1]) if delay else None)
        super().__init__("Hub unavailable")


class Hub:
    def __init__(self):
        self.opener = build_opener(Redirects())

    def _open(self, url):
        req = Request(url, headers={"User-Agent": "Augnes-Agent-Watch/1.0 (+https://github.com/hynk-studio/augnes)"})
        try:
            return self.opener.open(req, timeout=45)
        except HTTPError as err:
            err.close()
            raise Unavailable(err.headers) from None

    def _read(self, url, maximum=1024**2):
        with self._open(url) as stream:
            raw = stream.read(maximum + 1)
            check(stream.status == 200 and len(raw) <= maximum, "unexpected metadata response")
            return raw

    def inspect(self):
        info = json.loads(self._read(API), object_pairs_hook=unique_object)
        revision = info["sha"]
        check(info["id"] == NAME and PIN.fullmatch(revision), "unknown repository revision")
        versions = {item["rfilename"].split("/")[0] for item in info["siblings"]
                    if item["rfilename"].endswith("/manifest.json")}
        check(versions == {"v1.0"}, "review release layout")
        tree = json.loads(self._read(API + "/tree/" + revision + "/v1.0"), object_pairs_hook=unique_object)
        entries = {item["path"]: item for item in tree}
        expected = {"v1.0/" + name for name in (*release_inbox.FILES, "README.md", "manifest.json")}
        check(set(entries) == expected and len(entries) == len(tree), "unexpected release files")
        raw = self._read(FILES + revision + "/v1.0/manifest.json", MAX_MANIFEST)
        files = json.loads(raw, object_pairs_hook=unique_object)["files"]
        sizes = {}
        for name in release_inbox.FILES:
            item = entries["v1.0/" + name]
            number(item["size"], 1)
            check(item["lfs"]["oid"] == files[name]["sha256"] and
                  item["lfs"]["size"] == item["size"], "inconsistent delivery identity")
            sizes[name] = item["size"]
        guide = self._read(FILES + revision + "/v1.0/README.md")
        check(sha256(guide).hexdigest() == files["README.md"]["sha256"], "unverified guide")
        return revision, raw, sizes

    @contextmanager
    def stream(self, revision, name, size):
        check(PIN.fullmatch(revision) and name in release_inbox.FILES, "invalid file request")
        with self._open(FILES + revision + "/v1.0/" + name) as response:
            check(response.status == 200 and response.headers.get("Content-Length") in (None, str(size)),
                  "unexpected delivery size")

            class Limited:
                left = size

                def readline(self, length):
                    data = response.readline(min(length, self.left + 1))
                    self.left -= len(data)
                    check(self.left >= 0 and (data or not self.left), "incorrect delivery length")
                    return data
            yield Limited()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inbox", type=Path)
    parser.add_argument("baseline", type=Path, help="reviewed October manifest")
    parser.add_argument("selection", type=Path, help="reviewed October economic_selected.csv")
    parser.add_argument("--watchlist", type=Path, help="optional saved watchlist JSON for impact only")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--collect-bytes", type=int, default=0, help="maximum new CSV bytes for this call")
    action.add_argument("--reviewed-preview", metavar="DIGEST")
    action.add_argument("--dismiss", metavar="DIGEST")
    args = parser.parse_args()
    watch = decision = None
    if args.watchlist:
        board = json.loads(_read(args.watchlist, 4 * 1024**2), object_pairs_hook=unique_object)
        check(board["schema"] == "augnes.agent-watch.watchlist.v1", "expected watchlist")
        watch = dict(since=board["since"], basis=board["basis"], topic_ids=[r["id"] for r in board["rows"]])
    if args.reviewed_preview is not None:
        decision = ("reviewed_preview", args.reviewed_preview)
    if args.dismiss is not None:
        decision = ("dismissed", args.dismiss)
    result = release_inbox.run(args.inbox, Hub(), _read(args.baseline, MAX_MANIFEST),
                               _read(args.selection, 2 * 1024**2), budget=args.collect_bytes,
                               watchlist=watch, decision=decision)
    print(json.dumps(result, indent=2))
    return int(result.get("decision") == "refused" or result["state"] in ("hold", "interrupted", "definition_review"))


if __name__ == "__main__":
    sys.exit(main())
