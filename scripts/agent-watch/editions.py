"""Private rehearsal only. No route registration, identity provider or publication capability."""
from html import escape
import re

from model import check, digest, encode, text


def token(value):
    text(value)
    check(re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", value), "expected a local identifier")
    return value


def fingerprint(value):
    text(value)
    check(re.fullmatch(r"[0-9a-f]{64}", value), "expected a SHA-256 digest")
    return value


def string(value):
    text(value)
    check(len(value) <= 2000, "expected a short editorial field")
    return value


def project(draft, issued):
    """Construct a new allowlisted object. Never copy the journal or arbitrary input fields."""
    edition = dict(simulation=True, language="en", issue=draft["issue"],
                   revision=draft["number"], issued=issued, action=draft["action"])
    if draft["action"] == "withdraw":
        return dict(edition, notice="Withdrawn. Stop using all editions of this issue.")
    fields = ("id", "statement", "unit", "period", "source", "revision", "limit", "next")
    public = []
    for row in draft["claims"]:
        item = {key: string(row[key]) for key in fields}
        if "title" in row:
            item["title"] = string(row["title"])
        public.append(item)
    return dict(edition, claims=public)


def render(edition):
    def e(value):
        # The reader runs under default-src 'none'. Insert only optional break points,
        # escaping each fragment independently so copying text preserves the original.
        def wrap(s):
            if len(s) < 10 or s.isspace():
                return escape(s, quote=True)
            return "<wbr>".join(escape(s[i:i+8], quote=True) for i in range(0, len(s), 8))

        return "".join(wrap(s) for s in re.split(r"(\s+)", str(value)))

    label = e(edition["issue"]) + " · revision " + e(edition["revision"])
    articles = []
    for claim in edition["claims"]:
        notes = "".join(f"<dt><strong>{label}</strong></dt><dd>{e(claim[key])}</dd>"
                        for key, label in (("unit", "What we counted"), ("period", "Period"),
                                           ("limit", "Limits"), ("next", "Next check"),
                                           ("source", "Source"), ("revision", "Source revision")))
        title = e(claim.get("title", claim["id"]))
        articles.append(f"<article><h2>{title}</h2><p>{e(claim['statement'])}</p>"
                        f"<dl>{notes}</dl></article>")
    return ('<!doctype html><html lang="en"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            "<title>Agent Watch · Private rehearsal</title><body><main><h1>Agent Watch</h1>"
            f"<p>Private rehearsal · {label}</p><hr>"
            + "".join(articles) + "</main></body></html>")


class Editions:
    """A versioned proposal per editorial event, with separate simulated decisions."""

    def __init__(self, roles):
        check(isinstance(roles, dict) and set(roles) == {"editor", "reviewer", "publisher"}
              and len({token(x) for x in roles.values()}) == 3, "distinct fixture roles required")
        self.roles = roles.copy()
        self.proposals = {}
        self.latest = {}
        self.decisions = {}
        self.history = {}
        self.rights = {}
        self.blocked = set()
        self.proofs = {}
        self.attested = {}
        self.now = None

    def authorize(self, actor, role):
        check(actor == self.roles[role], "wrong rehearsal role")

    def terms(self, issue, terms_id, permitted, actor):
        self.authorize(actor, "publisher")
        token(issue)
        fingerprint(terms_id)
        check(type(permitted) is bool, "explicit rights decision required")
        current = self.rights.get(issue)
        if current and (terms_id, permitted) == (current["terms"], current["permitted"]):
            return "unchanged"
        self.rights[issue] = dict(terms=terms_id, permitted=permitted, at=self.now,
                                 generation=current["generation"] + 1 if current else 1)
        return "terms_recorded"

    def pins(self, issue, claims):
        wanted = {name for row in claims for name in row["depends"]}
        check(wanted <= self.proofs.keys(), "missing claim input")
        pinned = {}
        for key in sorted(wanted):
            proof = self.proofs[key]
            owner = proof["issue"]
            terms = self.rights.get(owner)
            check(terms and terms["permitted"] and owner not in self.blocked
                  and not self.closed(owner), "source rights or evidence unavailable")
            pinned[key] = dict(proof, terms=terms)
        check(not claims or any(v["issue"] == issue for v in pinned.values()), "unrelated evidence")
        for row in claims:
            check(all(self.attested.get((k, row["revision"])) == pinned[k]["receipt"]
                      for k in row["depends"]),
                  "claim cites a different source revision")
        return pinned

    def closed(self, issue):
        history = self.history.get(issue)
        return bool(history and history[-1]["edition"]["action"] == "withdraw")

    def meaning(self, rows):
        # The dependency list represents a set. Keep original draft bytes for replay.
        return {r["id"]: dict({k: v for k, v in r.items() if k != "revision"},
                              depends=sorted(r["depends"])) for r in rows}

    def reaffirming(self, issue, action):
        return False

    def propose(self, issue, action, claims, note, actor):
        self.authorize(actor, "editor")
        token(issue)
        history = self.history.get(issue, [])
        check(not self.closed(issue), "closed issue")
        check(isinstance(claims, list) and isinstance(note, str), "invalid proposal")
        withdrawing = action == "withdraw"
        if withdrawing:
            check(history and not claims, "nothing to withdraw")
        else:
            check((action == ("correct" if history else "initial") or
                   (history and self.reaffirming(issue, action))) and claims, "invalid edition action")
            check(issue not in self.blocked and self.rights.get(issue, {}).get("permitted"),
                  "evidence or terms on hold")
        ids = set()
        for row in claims:
            check(isinstance(row, dict) and set(row) - {"title"} == {
                "id", "statement", "depends", "unit", "period", "source", "revision", "limit", "next"},
                "invalid claim fields")
            check(token(row["id"]) not in ids, "duplicate claim")
            ids.add(row["id"])
            for field, value in row.items():
                if field != "depends":
                    string(value)
            refs = row["depends"]
            check(isinstance(refs, list) and refs and len({fingerprint(i) for i in refs}) == len(refs),
                  "expected unique claim dependencies")
        pins = self.pins(issue, claims)
        terms = None if withdrawing else self.rights[issue]
        if history and not withdrawing:
            prior = self.proposals[history[-1]["proposal"]]
            if action == "reaffirm":
                check(self.permitted(history[-1]) and (claims, pins, terms) ==
                      (prior["claims"], prior["pins"], prior["terms"]), "changed reaffirmation")
            else:
                check(not self.permitted(history[-1]) or
                      (self.meaning(claims), pins, terms) !=
                      (self.meaning(prior["claims"]), prior["pins"], prior["terms"]),
                      "no editorial change")
        draft = dict(issue=issue, action=action, number=len(history) + 1, claims=claims, note=note,
                     roles=self.roles, pins=pins, terms=terms, time=self.now, prior=self.latest.get(issue))
        ident = digest(draft)
        self.proposals[ident] = draft
        self.latest[issue] = ident
        return ident

    def current(self, ident):
        draft = self.proposals[ident]
        issue = draft["issue"]
        check(ident == self.latest[issue] and digest(draft) == ident and draft["roles"] == self.roles
              and draft["number"] == len(self.history.get(issue, [])) + 1, "stale proposal")
        if draft["action"] != "withdraw":
            check(issue not in self.blocked and self.rights.get(issue) == draft["terms"]
                  and draft["pins"] == self.pins(issue, draft["claims"]), "stale evidence or rights")
        return draft

    def review(self, proposal, actor, verdict, reason):
        self.authorize(actor, "reviewer")
        self.current(proposal)
        check(proposal not in self.decisions and verdict in ("accept", "revise", "reject", "hold"),
              "new proposal required")
        decision = dict(proposal=proposal, actor=actor, at=self.now, verdict=verdict,
                        reason=string(reason))
        self.decisions[proposal] = decision
        return digest(decision)

    def cancel(self, proposal, decision, actor):
        self.authorize(actor, "reviewer")
        record = self.decisions[proposal]
        draft = self.proposals[proposal]
        check(draft["action"] != "withdraw" or draft["number"] > len(self.history.get(draft["issue"], [])),
              "withdrawal cannot be undone")
        check(digest(record) == decision and record["verdict"] == "accept"
              and "cancelled" not in record, "inactive review")
        record["cancelled"] = self.now
        return "cancelled"

    def approve(self, proposal, decision, actor):
        self.authorize(actor, "publisher")
        draft = self.current(proposal)
        vote = self.decisions.get(proposal)
        check(vote and vote["verdict"] == "accept" and "cancelled" not in vote
              and digest(vote) == decision, "missing or inactive review")
        edition = project(draft, self.now)
        approval = dict(proposal=proposal, decision=decision, actor=actor, edition=edition, seal=digest(edition))
        self.history.setdefault(draft["issue"], []).append(approval)
        return digest(edition)

    def permitted(self, record):
        k = record["proposal"]
        draft = self.proposals[k]
        issue = draft["issue"]
        return (issue not in self.blocked and draft["terms"] == self.rights.get(issue)
                and all(v["issue"] not in self.blocked and not self.closed(v["issue"])
                        and self.rights.get(v["issue"]) == v["terms"] for v in draft["pins"].values())
                and digest(record["edition"]) == record["seal"]
                and digest(self.decisions[k]) == record["decision"] and digest(draft) == k
                and record["edition"] == project(draft, record["edition"]["issued"]))

    def status(self, issue):
        last = self.history[issue][-1]
        draft = self.proposals[last["proposal"]]
        if draft["action"] == "withdraw":
            return "withdrawn"
        if not self.permitted(last) or any(
                self.proofs.get(k, {}).get("receipt") != v["receipt"] for k, v in draft["pins"].items()):
            return "hold"
        return "available"

    def index(self):
        entries = []
        for issue, history in sorted(self.history.items()):
            state = self.status(issue)
            revisions = []
            if state == "available":
                for item in history:
                    if self.permitted(item):
                        e = item["edition"]
                        revisions.append(dict(revision=e["revision"], action=e["action"], issued=e["issued"],
                                              sha256=digest(e)))
            entries.append(dict(issue=issue, state=state, latest=len(history), revisions=revisions))
        return dict(simulation=True, issues=entries)

    def read(self, path, method="GET"):
        """Local response model. Recheck current state even for a previously read revision."""
        mime = "application/json"

        def response(status, content=None):
            raw = ("" if content is None else encode(content) if mime == "application/json" else content)
            return dict(status=status, mime=mime, cache="no-store", body="" if method == "HEAD" else raw)

        if method not in ("GET", "HEAD"):
            return response(405)
        if path == "/index.json" and self.history:
            return response(200, self.index())
        route = re.fullmatch(r"/([A-Za-z0-9_-]{1,80})/([1-9][0-9]{0,8})\.(json|html)", path)
        if not route:
            return response(404)
        issue, number, fmt = route.groups()
        history = self.history.get(issue, [])
        if int(number) > len(history):
            return response(404)
        state = self.status(issue)
        record = history[int(number) - 1]
        if state != "available" or not self.permitted(record):
            return response(410, dict(simulation=True, status=state if state != "available" else "hold",
                                      notice="Stop using this edition. Check the current index."))
        if fmt == "html":
            mime = "text/html"
            return response(200, render(record["edition"]))
        return response(200, record["edition"])
