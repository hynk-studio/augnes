"""Private, one-issue discovery documents. No registration or remote I/O."""
import re

from editions import fingerprint
from model import check, digest
import relations


ENTRY = "/public-entry.json"
INDEX = "/agent-watch.json"
CHANGES = "/agent-watch/changes.json"
RELATIONS = "/agent-watch/relations.json"
LOCATOR = re.compile(r"/agent-watch/observations/aw-[0-9a-f]{64}\.json")
EDITION = re.compile(r"/agent-watch/editions/[0-9a-f]{64}\.json")


def route(url):
    return url in (ENTRY, CHANGES, RELATIONS) or LOCATOR.fullmatch(url) or EDITION.fullmatch(url)


def _document(name, **fields):
    return dict(schema=f"augnes.agent-watch.{name}.v1", simulation=True, publication=False, **fields)


def changes(state, outlook=None, *, record=None, method_changed=False, method_review=None, snapshot=False):
    """Latest comparison against the approved pair. Never expose a candidate or old pin on hold."""
    fields = {}
    if snapshot:
        check(state == "available" and outlook is None, "a snapshot cannot report a desk comparison")
        fields["coverage"] = dict(
            origin="Augnes", scope="frozen_snapshot", provider_history="unknown",
            note="An empty list only means this copy has no local events. Upstream revisions may exist.")
    events = []
    next_status = "not_requested"
    sequence = None
    if state == "withdrawn":
        events.append(dict(kind="withdrawn", scope="reading", month=None))
    else:
        if outlook:
            next_status = outlook["status"]
            sequence = outlook["sequence"]
            # Older checkpoints carried readiness alone. Never infer a correction.
            events.extend(outlook.get("events", [dict(kind="unclassified", scope="reading", month=None)]))
        if state == "available":
            fields["record_sha256"] = record["record_sha256"]
            fields["method_review"] = method_review
            if method_changed:
                events.append(dict(kind="method_change", scope="method", month=None))
        else:
            check(state == "hold", "unknown reading state")
    report = _document("changes", state=state, events=events, next=next_status, **fields)
    return dict(report, change_id=digest([report, sequence]))


def documents(record, graph, *, review=None, review_pin=None, outlook=None, context_current=True,
              snapshot=False):
    """Project an admitted record. Host review inputs never come from a request URL."""
    pin = relations.reading_pin(record)
    sample = record["sample"]
    locator = f'/agent-watch/observations/{pin["id"]}.json'
    fixed = f'/agent-watch/editions/{pin["record_sha256"]}.json'
    check(LOCATOR.fullmatch(locator) and EDITION.fullmatch(fixed), "invalid discovery target")
    item = dict(id=pin["id"], record_sha256=pin["record_sha256"], topic_id=sample["topic_id"],
                label=sample["label"], href=locator)
    index = dict(observations=[item], changes=CHANGES, relations=RELATIONS)
    link = None
    supplied = review is not None or review_pin is not None
    if context_current and supplied:
        link = relations.resolve(record, graph, review, review_pin)["link"]
    recheck = not context_current or (supplied and not link)
    links = [link] if link else []
    return {
        ENTRY: _document("entry", agent_watch=INDEX),
        INDEX: _document("preview", page="discovery", discovery=index),
        locator: _document("locator", reading=pin, href=fixed),
        fixed: record,
        CHANGES: changes("available", outlook, record=record, method_changed=recheck, snapshot=snapshot,
                         method_review=link["id"] if link else None),
        RELATIONS: _document("relations", reading=pin, links=links, recheck=recheck,
                             evidence=relations.evidence(record, links)),
    }


def frozen(record, expected_sha256, graph, *, review=None, review_pin=None):
    """Project a host-pinned offline copy. No authority to determine current availability."""
    check(relations.reading_pin(record)["record_sha256"] == fingerprint(expected_sha256),
          "unexpected snapshot")
    return documents(record, graph, review=review, review_pin=review_pin, snapshot=True)
