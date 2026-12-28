"""Pinned source identities for offline editorial rehearsals. No source discovery or network."""
from datetime import date, datetime, timedelta
from hashlib import file_digest
import os
from pathlib import Path
from urllib.parse import urlsplit

from editions import fingerprint, string, token
from editorial import Desk, desk_reference
from model import check, digest, number, utc


def file_id(source_id, kind, url, version, checksum, size):
    # No analytical results or editorial choices belong in a file receipt.
    return digest(["agent-watch.file.v1", source_id, kind, url, version, checksum, size])


def witness(source_id, document, path, expected):
    """Bind an independently pinned local file to one News Watch extract."""
    token(source_id)
    fingerprint(expected)
    observed = desk_reference(document)
    check(observed, "unknown publication date or version")
    with Path(path).open("rb") as f:
        checksum = file_digest(f, "sha256").hexdigest()
        size = os.fstat(f.fileno()).st_size
    check(size > 0 and checksum == expected, "original file differs from its pin")
    return dict(source_id=source_id, **observed,
                file_id=file_id(source_id, "original", observed["url"], observed["version"],
                                checksum, size))


def registry(sources):
    """All assignments and exact version locators are in the externally pinned journal."""
    check(type(sources) is dict and sources, "missing source register")
    owners, versions = {}, {}
    for name, spec in sources.items():
        token(name)
        check(type(spec) is dict and set(spec) == {"issue", "kind", "releases"}
              and spec["kind"] in ("original", "listing", "normalized", "analysis")
              and type(spec["releases"]) is list and spec["releases"], "invalid source")
        issue = token(spec["issue"])
        bound = False
        for rank, release in enumerate(spec["releases"]):
            check(type(release) is dict and set(release) - {"bulletin"} == {"version", "url"},
                  "invalid release")
            if rank:
                check(bound == ("bulletin" in release), "mixed bulletin policy")
            bound = "bulletin" in release
            url, version = string(release["url"]), string(release["version"])
            split = urlsplit(url)
            check(split.scheme == "https" and split.hostname and "@" not in split.netloc
                  and not any(c in url for c in ("?", "#", "\\")) and not any(c.isspace() for c in url),
                  "expected an exact HTTPS locator")
            check(owners.setdefault(url, name) == name and (name, version) not in versions,
                  "ambiguous source or revision")
            versions[name, version] = dict(issue=issue, kind=spec["kind"], url=url, rank=rank)
            if bound:
                pin = release["bulletin"]
                check(spec["kind"] == "original" and type(pin) is dict
                      and set(pin) == {"analysis", "extract"}, "invalid bulletin")
                versions[name, version]["bulletin"] = {k: fingerprint(v) for k, v in pin.items()}
    return versions


class SourceDesk(Desk):
    """The source-aware journal keeps file, analysis and approval identities separate."""

    def __init__(self, roles, sources):
        super().__init__(roles)
        self.versions = registry(sources)
        self.active = {}
        self.pending = {}
        self.seen = {}
        self.quarantined = set()
        self.editorial_holds = set()

    def receive(self, issue, source_id, version, url, complete, checksum, size, formula,
                proofs, previous, actor):
        self.authorize(actor, "editor")
        key = token(source_id), string(version)
        spec = self.versions.get(key)
        check(spec and spec["issue"] == issue and spec["url"] == url, "unregistered source revision")
        check(type(complete) is bool and type(proofs) is dict, "invalid delivery")
        current = self.active.get(source_id)
        prior = current["receipt"] if current else None
        if source_id in self.quarantined:
            return dict(status="hold", revisit={})
        if not complete:
            check(previous == prior and not proofs and checksum is size is formula is None,
                  "expected a pending review without results")
            check(not current or spec["rank"] >= current["rank"], "stale source revision")
            check(source_id not in self.pending or self.pending[source_id] == version,
                  "finish the pending review first")
            self.pending[source_id] = version
            self.incomplete.add(key)
            return dict(status="incomplete", revisit={})
        fingerprint(checksum)
        fingerprint(formula)
        number(size, 1)
        for name, value in proofs.items():
            fingerprint(name)
            fingerprint(value)
            check(self.origins.get(name, source_id) == source_id, "proof belongs to another source")
        check(proofs or current, "empty first release")
        file = file_id(source_id, spec["kind"], url, version, checksum, size)
        old = self.receipts.get(key)
        if old and old != file:
            self.quarantined.add(source_id)
            return dict(status="conflict", revisit={})
        analysis = digest([file, formula, proofs])
        if "bulletin" in spec:
            check(analysis == spec["bulletin"]["analysis"], "unexpected bulletin analysis")
        if current and analysis == current["analysis"]:
            if self.pending.get(source_id) == version and previous == prior:
                self.finish(key)
            return dict(status="duplicate", receipt=prior, file_id=file, revisit={})
        check(previous == prior, "analysis predecessor changed")
        check(not current or spec["rank"] >= current["rank"], "stale source revision")
        check(self.pending.get(source_id, version) == version, "finish the pending review first")
        # A return to an earlier result must not reactivate that generation's approval.
        receipt = digest(["agent-watch.analysis.v1", analysis, prior])
        before = {k for k, v in self.proofs.items() if v["source_id"] == source_id}
        changed = {k for k in before | proofs.keys()
                   if self.proofs.get(k, {}).get("result") != proofs.get(k)
                   or self.proofs.get(k, {}).get("formula") != formula}
        for k in before - proofs.keys():
            del self.proofs[k]
        for k in changed & proofs.keys():
            self.proofs[k] = dict(result=proofs[k], receipt=receipt, issue=issue,
                                  source_id=source_id, formula=formula)
        for k in proofs:
            self.origins[k] = source_id
            self.attested[k, version] = self.proofs[k]["receipt"]
        self.finish(key)
        self.receipts[key] = file
        self.active[source_id] = dict(receipt=receipt, analysis=analysis, rank=spec["rank"], file_id=file)
        outcome = self.record_receipt(issue, receipt, changed)
        if old:
            outcome["status"] = "analysis_update"
        return dict(outcome, file_id=file)

    def finish(self, key):
        self.pending.pop(key[0], None)
        self.incomplete.discard(key)

    def pins(self, issue, claims):
        pins = super().pins(issue, claims)
        for row in claims:
            for k in row["depends"]:
                name = pins[k]["source_id"]
                check(name not in self.pending and name not in self.quarantined,
                      "pending or quarantined source")
                spec = self.versions[name, row["revision"]]
                check(spec["url"] == row["source"], "wrong citation locator")
                if "bulletin" in spec:
                    file = self.receipts[name, row["revision"]]
                    check(any(m["file_id"] == file for m in self.cases[spec["issue"]]["matches"]),
                          "unmatched bulletin")
        return pins

    def ready(self, issue):
        # Pending sources are checked individually by pins(), including cross-issue claims.
        check(issue in self.cases and issue not in self.blocked, "unresolved event")

    def permitted(self, record):
        return super().permitted(record) and all(
            p["source_id"] not in self.pending and p["source_id"] not in self.quarantined
            for p in self.proposals[record["proposal"]]["pins"].values())

    def reaffirming(self, issue, action):
        # Rejecting a correction never restores the earlier text automatically.
        ident = self.latest[issue]
        return (action == "reaffirm" and issue in self.editorial_holds
                and self.proposals[ident]["action"] in ("correct", "reaffirm")
                and self.decisions.get(ident, {}).get("verdict") == "reject")

    def pending_bulletin(self, issue, action):
        prior = self.latest.get(token(issue))
        if not prior or not any(
                v["issue"] == issue and "bulletin" in v for v in self.versions.values()):
            return None
        draft = self.proposals[prior]
        vote = self.decisions.get(prior)
        if (draft["number"] <= len(self.history.get(issue, []))
                or vote and (vote["verdict"] != "accept" or "cancelled" in vote)):
            return None
        # A withdrawal supersedes text edits and remains pending even if rights change.
        if draft["action"] == "withdraw":
            return prior
        if action == "withdraw" or draft["terms"] != self.rights.get(issue):
            return None
        for key, pin in draft["pins"].items():
            if (self.proofs.get(key, {}).get("receipt") != pin["receipt"]
                    or pin["terms"] != self.rights.get(pin["issue"])):
                return None
        return prior

    def propose(self, issue, action, claims, note, actor):
        # Retrying a pending intent under another event ID must not replace a review.
        prior = self.pending_bulletin(issue, action)
        if prior:
            self.authorize(actor, "editor")
            draft = self.proposals[prior]
            check((action, claims, note) == (draft["action"], draft["claims"], draft["note"]),
                  "review the pending bulletin first")
            self.current(prior)
            return prior
        ident = super().propose(issue, action, claims, note, actor)
        if action in ("correct", "withdraw"):
            self.editorial_holds.add(issue)
        return ident

    def approve(self, proposal, decision, actor):
        seal = super().approve(proposal, decision, actor)
        self.editorial_holds.discard(self.proposals[proposal]["issue"])
        return seal

    def status(self, issue):
        if issue in self.editorial_holds:
            return "hold"
        return super().status(issue)

    def meaning(self, rows):
        # A newly attested locator with identical inputs cannot alone produce a correction.
        claims = super().meaning(rows)
        for row in claims.values():
            del row["source"]
        return claims

    def match(self, issue, document, receipt):
        observed = desk_reference(document)
        if not observed or type(receipt) is not dict or document.get("status") == "uncertain":
            return "unconfirmed"
        source_id = receipt.get("source_id")
        if not isinstance(source_id, str) or source_id not in self.active:
            return "unconfirmed"
        key = source_id, observed["version"]
        spec = self.versions.get(key)
        current = self.active[source_id]["file_id"]
        if (not spec or spec["issue"] != issue or spec["kind"] != "original"
                or spec["url"] != observed["url"] or source_id in self.quarantined or self.closed(issue)
                or source_id in self.pending or self.receipts.get(key) != current
                or receipt != dict(source_id=source_id, **observed, file_id=current)):
            return "unconfirmed"
        if ("bulletin" in spec and
                observed["extract"] != "sha256:" + spec["bulletin"]["extract"]):
            return "unconfirmed"
        # Mirror the News Watch calendar. A receipt clock cannot supply a publication date.
        seen = utc(document["seen"])
        day = date.fromisoformat(document["published"])
        if seen > self.now or day > (datetime.fromisoformat(seen) + timedelta(hours=9)).date():
            return "unconfirmed"
        observation = observed["observation"]
        check(self.seen.get(observation, receipt) == receipt, "reused observation identity")
        self.seen[observation] = receipt
        matches = self.cases[issue]["matches"]
        if any(m["file_id"] == current and m["extract"] == observed["extract"] for m in matches):
            return "duplicate"
        matches.append(receipt)
        return "shared_receipt"
