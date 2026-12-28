"""Read a private Agent Watch index via an injected local GET. No network client."""
from html.parser import HTMLParser
import json
import re

from editions import fingerprint
from model import check, digest, text
from relations import reading_pin


def _path(path):
    # Accept only root-relative, unencoded route segments, with no dot segments.
    text(path)
    check(re.fullmatch(r"(?:/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)+", path),
          "expected a local path")
    return path


class _Alternate(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == "link":
            link = dict(attrs)
            check(len(attrs) == len(link), "ambiguous link attributes")
            if ("alternate" in (link.get("rel") or "").lower().split()
                    and (link.get("type") or "").lower() == "application/json"):
                self.links.append(link.get("href"))


def _unique(pairs):
    obj = dict(pairs)
    check(len(obj) == len(pairs), "duplicate JSON key")
    return obj


def _get(get, path):
    reply = get(_path(path))
    check(reply["status"] == 200, f'read failed ({reply["status"]})')
    body = reply["body"]
    check(isinstance(body, (str, bytes)), "missing response body")
    return body.decode() if isinstance(body, bytes) else body


def _document(raw, name):
    doc = json.loads(raw, object_pairs_hook=_unique)
    schemas = {f"augnes.agent-watch.{name}.v1"}
    if name == "observation":
        schemas.add("augnes.agent-watch.observation.v2")
    check(type(doc) is dict and doc.get("simulation") is True and doc.get("publication") is False
          and doc.get("schema") in schemas, f"expected private {name}")
    return doc


def _citation(record, href, links):
    reading = reading_pin(record)
    for key in ("record_sha256", "edition_sha256", "analysis_sha256", "source_sha256"):
        fingerprint(reading[key])
    version = record["schema"].rsplit(".", 1)[1]
    period_key = "periods" if version == "v2" else "months"
    fields = ("source", "sample", period_key, "revision", "values", "limits", "recheck")
    return dict(schema=f"augnes.agent-watch.citation.{version}", simulation=True, publication=False,
                href=href, changes=_path(links["changes"]), relations=_path(links["relations"]),
                reading=reading, **{k: record[k] for k in fields})


def find(get, entry, topic):
    """Follow advertised links only. Select a unique topic ID or exact display label."""
    text(topic)
    raw = _get(get, entry)
    if raw.lstrip().startswith("<"):
        index, = _Alternate(raw).links
        # Offline overviews link to a sibling file. Keep the same restricted
        # path grammar after resolving a single filename in that directory.
        if isinstance(index, str) and "/" not in index and index.endswith(".json"):
            index = entry.rsplit("/", 1)[0] + "/" + index
    else:
        index = _document(raw, "entry")["agent_watch"]
    links = _document(_get(get, index), "preview").get("discovery")
    check(type(links) is dict and type(links.get("observations")) is list,
          "no observation directory")
    matches = [item for item in links["observations"]
               if topic == item["topic_id"] or topic.casefold() == item["label"].casefold()]
    check(len(matches) == 1, "missing or ambiguous topic")
    item = matches[0]
    locator = _document(_get(get, item["href"]), "locator")
    href = locator["href"]
    record = _document(_get(get, href), "observation")
    # In a source collection the change and method feeds belong to the selected
    # item. A single-issue desk keeps its original directory-wide endpoints.
    feeds = links
    if "changes" in item or "relations" in item:
        check(all(key in item and item[key] == locator.get(key) for key in ("changes", "relations")),
              "inconsistent source feeds")
        feeds = item
    citation = _citation(record, href, feeds)
    check(digest(citation["reading"]) == digest(locator["reading"])
          and all(record[k] == item[k] for k in ("id", "record_sha256"))
          and all(record["sample"][k] == item[k] for k in ("topic_id", "label")),
          "inconsistent discovery chain")
    return citation


def verify(get, citation):
    """Re-read only the saved edition. Never substitute the current edition."""
    href = citation["href"]
    record = _document(_get(get, href), "observation")
    check(digest(_citation(record, href, citation)) == digest(citation), "changed citation")
    return record


def poll(get, citation):
    """Read change notices without replacing a saved citation or opening a new edition."""
    report = _document(_get(get, citation["changes"]), "changes")
    state = report["state"]
    check(state in ("available", "hold", "withdrawn") and report["next"] in
          ("ready", "hold", "not_requested"), "unknown change state")
    check(type(report["events"]) is list, "expected change events")
    for event in report["events"]:
        text(event["kind"])
    if state != "available":
        check("record_sha256" not in report, "unavailable reading leaked a pin")
        return dict(report, replaced=False)
    current = fingerprint(report["record_sha256"])
    return dict(report, replaced=current != fingerprint(citation["reading"]["record_sha256"]))
