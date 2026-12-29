"""Offline, private World analysis of adjacent choices in a bounded session series.

The caller verifies the session mapping, invitation and candidate screens against
the archived protocol. Scope is one experimental series and one stable case map.
A candidate denotes the same reviewed question across editions, not a topic tag,
an action verb or a position. A subject denotes one continuous conversation,
never a seat shared by replacement readers. Use None when identity is unknown.
Only include candidates actually offered and actionable at the start of a visit.

An invitation can allow a free choice of case. It never proves spontaneous entry.
If the next visit cannot be evaluated, keep its reason rather than treating the
absence of evidence as rejection or looking ahead for a favorable outcome.
"""

from collections import Counter
from dataclasses import dataclass


@dataclass(frozen=True)
class Visit:
    series: str
    subject: str | None
    edition: int
    menu: tuple[str, ...]
    opened: tuple[str, ...]
    limit: int
    # Only "free" means no assigned case, no automatic opening and exit allowed.
    choice: str
    complete: bool

    def __post_init__(self):
        labels = (self.series,) if self.subject is None else (self.series, self.subject)
        for items in (labels, self.menu, self.opened):
            if type(items) is not tuple or any(
                type(v) is not str or not v.strip() or v != v.strip() for v in items
            ):
                raise ValueError("expected nonempty labels in immutable sequences")
        if type(self.edition) is not int or self.edition < 1:
            raise ValueError("expected a positive sequential edition")
        if type(self.limit) is not int or self.limit < 0 or len(self.opened) > self.limit:
            raise ValueError("invalid choice budget")
        if type(self.complete) is not bool or self.choice not in ("free", "assigned", "unknown"):
            raise ValueError("invalid visit status")
        if any(len(set(seq)) != len(seq) for seq in (self.menu, self.opened)):
            raise ValueError("duplicate candidate or opening within one visit")
        if not set(self.opened).issubset(self.menu):
            raise ValueError("opened outside the verified menu")

    def restriction(self):
        if not self.complete:
            return "incomplete"
        if self.subject is None:
            return "identity_unknown"
        if self.choice != "free":
            return self.choice
        if self.limit == 0 or len(self.menu) < 2:
            return "no_competing_choice"
        return None


def assess(previous: Visit, following: Visit | None, case: str) -> str:
    """Classify one earlier opening at the immediately following edition."""
    if case not in previous.opened:
        raise ValueError("no earlier selection of this case")
    if reason := previous.restriction():
        return "prior_" + reason
    if following is None:
        return "no_followup"
    if following.series != previous.series:
        return "other_series"
    if following.edition != previous.edition + 1:
        return "nonadjacent"
    if following.subject is None:
        return "identity_unknown"
    if following.subject != previous.subject:
        return "different_subject"
    if reason := following.restriction():
        return reason
    if case not in following.menu:
        return "not_offered"
    return "reselected" if case in following.opened else "not_selected"


def first_followups(visits, case: str) -> dict:
    """One first observed free selection per known subject for one case.

    Unlinked or restricted openings have no subject-level denominator.
    A branch with a new subject must be tracked under its own ID. A changed
    protocol or case map needs a separate series and a separate result.
    """
    if type(case) is not str or not case or case != case.strip():
        raise ValueError("expected a reviewed case identifier")
    by_subject = {}
    skipped = Counter()
    series = None
    for v in visits:
        if series is None:
            series = v.series
        if series != v.series:
            raise ValueError("mixed series")
        if case in v.opened and (reason := v.restriction()):
            skipped[reason] += 1
        if v.subject is None:
            continue
        timeline = by_subject.setdefault(v.subject, {})
        if v.edition in timeline:
            raise ValueError("duplicate subject and edition")
        timeline[v.edition] = v

    states = Counter()
    for timeline in by_subject.values():
        for t in sorted(timeline):
            v = timeline[t]
            if case in v.opened and v.restriction() is None:
                states[assess(v, timeline.get(t + 1), case)] += 1
                break

    n = states.pop("reselected", 0)
    eligible = n + states.pop("not_selected", 0)
    return {
        "reselected": n,
        "eligible": eligible,
        "share": n / eligible if eligible else None,
        "excluded_followups": dict(sorted(states.items())),
        "restricted_openings": dict(sorted(skipped.items())),
    }
