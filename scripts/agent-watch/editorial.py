"""Replay one private, externally pinned simulation. Never fetch, schedule, send or publish."""
from copy import deepcopy
from hashlib import sha256
import json

from editions import Editions, fingerprint, token, string
from model import check, digest, encode, utc


def desk_reference(doc):
    """A News Watch extract digest identifies an observation, never the complete file."""
    check(isinstance(doc, dict), "missing desk observation")
    key = [doc[k] for k in ("url", "version", "published", "locator", "fact")]
    raw = json.dumps(key, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    check(doc["revision"] == "sha256:" + sha256(raw).hexdigest(), "changed desk extract")
    if doc["versionKnown"] is not True or not doc["version"] or not doc["published"]:
        return None
    return dict(url=string(doc["url"]), version=string(doc["version"]),
                observation=string(doc["id"]), extract=doc["revision"])


class Desk(Editions):
    def __init__(self, roles):
        super().__init__(roles)
        self.events = {}
        self.receipts = {}
        self.owners = {}
        self.origins = {}
        self.coverage = {}
        self.incomplete = set()
        self.cases = {}

    def check_source(self, url, condition, observed_through, missing):
        string(url)
        check(condition in ("complete", "unchanged", "delayed", "stopped"), "unknown source condition")
        check(isinstance(missing, list), "declare every missing period")
        for period in missing:
            string(period)
        previous = self.coverage.get(url, {})
        last = previous.get("observed_through")
        if condition == "complete":
            last_seen = utc(observed_through)
            check(last_seen <= self.now and (not last or last_seen >= last), "invalid observation cutoff")
            last = last_seen
        else:
            check(observed_through is None, "only complete coverage can advance the observation cutoff")
        self.coverage[url] = dict(condition=condition, checked_at=self.now, observed_through=last,
                                  missing=missing, trend=None)
        return "no_issue_created"

    def receive(self, issue, url, version, checksum, complete, proofs, actor):
        self.authorize(actor, "editor")
        token(issue)
        key = (string(url), string(version))
        fingerprint(checksum)
        check(type(complete) is bool and isinstance(proofs, dict), "invalid arrival")
        if not complete:
            self.incomplete.add((issue, key))
            return dict(status="incomplete", revisit={})
        check(proofs, "missing result bindings")
        for name, value in proofs.items():
            fingerprint(name)
            fingerprint(value)
        receipt = digest([url, version, checksum, issue, proofs])
        old = self.receipts.get(key)
        if old and old["id"] != receipt:
            self.blocked.update((issue, old["issue"]))
            return dict(status="conflict", revisit={})
        if issue in self.blocked:
            return dict(status="hold", revisit={})
        if old:
            self.incomplete.discard((issue, key))
            return dict(status="duplicate", receipt=receipt, revisit={})
        check(self.owners.get(url, issue) == issue, "source object already mapped to another event")
        for name in proofs:
            check(self.origins.get(name, url) == url, "result belongs to another object")
        # Each input is the whole reviewed slice for this object. An omitted claim loses its pin.
        before = {k for k, v in self.proofs.items() if v["url"] == url}
        changed = {k for k in before | proofs.keys() if self.proofs.get(k, {}).get("result") != proofs.get(k)}
        self.incomplete.discard((issue, key))
        for k in before - proofs.keys():
            del self.proofs[k]
        for k in changed & proofs.keys():
            self.proofs[k] = dict(result=proofs[k], receipt=receipt, issue=issue, url=url)
        # Unchanged inputs are still attested by this version. Keep the original
        # generation so a correction can cite both stable and changed evidence.
        for k in proofs:
            self.origins[k] = url
            self.attested[k, version] = self.proofs[k]["receipt"]
        self.owners[url] = issue
        self.receipts[key] = dict(id=receipt, issue=issue, checksum=checksum)
        return self.record_receipt(issue, receipt, changed)

    def record_receipt(self, issue, receipt, changed):
        new = issue not in self.cases
        case = self.cases.setdefault(issue, {"receipts": [], "matches": []})
        case["receipts"].append(receipt)
        revisit = {}
        for other, proposal in self.latest.items():
            checks = {proposal}
            if self.history.get(other):
                checks.add(self.history[other][-1]["proposal"])
            affected = {c["id"] for ident in checks for c in self.proposals[ident]["claims"]
                        if changed.intersection(c["depends"])}
            if affected:
                revisit[other] = sorted(affected)
        state = "new_event" if new else "join_event" if changed else "unchanged"
        return dict(status=state, receipt=receipt, revisit=revisit)

    def match(self, issue, document, receipt):
        token(issue)
        observed = desk_reference(document)
        if not observed or receipt is None:
            return "unconfirmed"
        key = (observed["url"], observed["version"])
        saved = self.receipts.get(key)
        if (not saved or saved["issue"] != issue or saved["id"] != receipt or issue in self.blocked
                or (issue, key) in self.incomplete):
            return "unconfirmed"
        matches = self.cases[issue]["matches"]
        if observed in matches:
            return "duplicate"
        matches.append(observed)
        return "shared_receipt"

    def ready(self, issue):
        check(not any(owner == issue for owner, key in self.incomplete), "incomplete receipt")
        check(issue in self.cases and issue not in self.blocked, "unresolved event")

    def pins(self, issue, claims):
        pins = super().pins(issue, claims)
        for owner in {v["issue"] for v in pins.values()}:
            self.ready(owner)
        return pins

    def step(self, event):
        check(isinstance(event, dict) and set(event) == {"id", "at", "op", "args"}
              and isinstance(event["args"], dict), "bad rehearsal event")
        key = token(event["id"])
        event_digest = digest(event)
        if key in self.events:
            check(self.events[key]["digest"] == event_digest, "conflicting event replay")
            return deepcopy(self.events[key]["outcome"])
        at = utc(event["at"])
        check(not self.now or at >= self.now, "out-of-order event")
        op = event["op"]
        check(op in ("receive", "match", "terms", "propose", "review", "approve", "cancel",
                     "check_source"), "unsupported rehearsal action")
        previous = self.now
        self.now = at
        try:
            result = getattr(self, op)(**deepcopy(event["args"]))
        except Exception:
            self.now = previous
            raise
        self.events[key] = dict(digest=event_digest, outcome=deepcopy(result))
        return result


def replay(scenario, expected):
    check(isinstance(scenario, dict) and set(scenario) - {"sources"} == {"roles", "events"}
          and isinstance(scenario["events"], list) and digest(scenario) == fingerprint(expected),
          "unrecognized rehearsal log")
    if "sources" in scenario:
        from sources import SourceDesk
        desk = SourceDesk(scenario["roles"], scenario["sources"])
    else:
        desk = Desk(scenario["roles"])
    for event in scenario["events"]:
        desk.step(event)
    return desk


def rehearsal(scenario, expected):
    desk = replay(scenario, expected)
    # Editorial receipts and history stay in this private result. Only read() models a public response.
    result = dict(simulation=True, journal=expected, publication=False, coverage=desk.coverage,
                  cases=desk.cases, blocked=sorted(desk.blocked), pending=len(desk.incomplete),
                  results=desk.events, decisions=desk.decisions, index=desk.index())
    if "sources" in scenario:
        result.update(quarantined_sources=sorted(desk.quarantined),
                      editorial_holds=sorted(desk.editorial_holds))
    return result
