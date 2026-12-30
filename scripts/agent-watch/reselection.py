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


def _offer_gap(matched_updates, matched_costs):
    if any(x is not None and type(x) is not bool for x in (matched_updates, matched_costs)):
        raise ValueError("expected verified comparison flags or None")
    for name, matched in (("updates", matched_updates), ("costs", matched_costs)):
        if matched is not True:
            return name + ("_unknown" if matched is None else "_unmatched")
    return None


def single_slot_choice(
    previous: Visit, following: Visit | None, *,
    matched_updates: bool | None, matched_costs: bool | None,
) -> dict:
    """Track a change of first choice when a pair now competes for one slot.

    Use the full verified menus. Keep a completed exit in the denominator.
    Do not condition inclusion on a note or on inspecting both cases. Moving
    to a previously unopened alternative is distinguishable from reselecting
    the other case. This measures actions, not preference or decision quality.
    """
    gap = _offer_gap(matched_updates, matched_costs)
    if reason := previous.restriction():
        return {"excluded": "prior_" + reason}
    if len(previous.menu) != 2 or previous.limit < 2:
        return {"excluded": "prior_not_open_pair"}
    if not previous.opened:
        return {"excluded": "no_initial_choice"}
    first = previous.opened[0]
    status = assess(previous, following, first)
    if status not in ("reselected", "not_selected"):
        return {"excluded": status}
    if set(previous.menu) != set(following.menu):
        return {"excluded": "different_menu"}
    if following.limit != 1:
        return {"excluded": "not_single_slot"}
    if gap:
        return {"excluded": gap}
    other = next(k for k in previous.menu if k != first)
    chosen = following.opened[0] if following.opened else None
    return {
        "excluded": None,
        "previous_first": first,
        "alternative": other,
        "alternative_opened_before": other in previous.opened,
        "alternative_position": following.menu.index(other) + 1,
        "chosen": chosen,
        "switched": chosen == other,
    }


def opening_evidence(
    previous: Visit, following: Visit | None, *,
    notes: tuple[str, ...] | None,
    matched_updates: bool | None,
    matched_costs: bool | None,
) -> dict:
    """Describe the first opening when two prior cases compete again.

    Menus and openings must be in actual presentation and action order.
    Supply explicit notes from the immediately preceding visit (None if
    unknown). The caller verifies both cases have comparable update cues
    and the same access cost. Two different notices do not match merely
    because both signal change. No result identifies the cause of a choice.
    """
    gap = _offer_gap(matched_updates, matched_costs)
    if notes is not None and (
        type(notes) is not tuple
        or any(type(k) is not str or k not in previous.opened for k in notes)
        or len(set(notes)) != len(notes)
    ):
        raise ValueError("notes must identify distinct prior openings")

    if reason := previous.restriction():
        return {"excluded": "prior_" + reason}
    if len(previous.opened) != 2:
        return {"excluded": "prior_not_pair"}
    if following is None:
        return {"excluded": "no_followup"}
    for case in previous.opened:
        status = assess(previous, following, case)
        if status not in ("reselected", "not_selected"):
            return {"excluded": status}
    if notes is None:
        return {"excluded": "notes_unknown"}
    if len(notes) != 1:
        return {"excluded": "no_unique_note"}
    if gap:
        return {"excluded": gap}

    noted = notes[0]
    other = next(k for k in previous.opened if k != noted)
    first = following.opened[0] if following.opened else None
    return {
        "excluded": None,
        "noted": noted,
        "previous_first": previous.opened[0],
        "noted_position": following.menu.index(noted) + 1,
        "other_position": following.menu.index(other) + 1,
        "first": first,
        "noted_first": first == noted,
        "noted_reselected": noted in following.opened,
    }


@dataclass(frozen=True)
class RateBounds:
    """Same denominator, fixed reference count and irrevocable outcomes."""

    total: int
    reference: int
    successes: int
    pending: int

    def __post_init__(self):
        values = (self.total, self.reference, self.successes, self.pending)
        if any(type(v) is not int or v < 0 for v in values):
            raise ValueError("expected nonnegative integer counts")
        if not self.total or max(self.reference, self.upper) > self.total:
            raise ValueError("counts exceed the common denominator")

    @property
    def upper(self):
        return self.successes + self.pending

    def direction(self) -> str:
        if self.successes > self.reference:
            return "up"
        if self.upper < self.reference:
            return "down"
        return "open" if self.pending else "equal"


def direction_evidence(
    visit: Visit, case: str, *, listed: RateBounds, inspected: RateBounds | None,
) -> dict:
    """Measure what the menu already answers and what inspection adds.

    Use for a reviewed single-slot protocol with counts shown before choice.
    The caller checks case, edition, metric, timing and screen provenance.
    Never substitute an unseen final ledger or a later correction. None
    means no observed inspection. This does not grade an editor's output.
    """
    if reason := visit.restriction():
        return {"excluded": reason}
    if visit.limit != 1:
        return {"excluded": "not_single_slot"}
    if case not in visit.menu:
        return {"excluded": "not_offered"}
    if not isinstance(listed, RateBounds):
        raise ValueError("expected the counts visible before choice")

    opened = case in visit.opened
    before = listed.direction()
    after = None
    if inspected is not None:
        if not opened or not isinstance(inspected, RateBounds):
            raise ValueError("inspection requires an observed opening and counts")
        if (listed.total, listed.reference) != (inspected.total, inspected.reference):
            raise ValueError("changed denominator or reference")
        if inspected.successes < listed.successes or inspected.upper > listed.upper:
            raise ValueError("confirmed outcomes cannot be reversed")
        after = inspected.direction()

    return {
        "excluded": None,
        "opened": opened,
        "listed_direction": before,
        "inspected_direction": after,
        "gained_direction": before == "open" and after not in (None, "open"),
    }
