"""Compare the selected history, keeping later periods outside the cited pair."""
import json
from hashlib import sha256

from model import check, period
from public_support import MONTHS, SUPPORT


def edition(raw):
    return sha256(("augnes.agent-watch.support.v1\n" + raw).encode()).hexdigest()


def _values(group, roster):
    return dict(support_bp=group[SUPPORT][1] if SUPPORT in group else None,
                pool_bp=sum(row[1] for row in group.values()) if group.keys() == roster else None)


def descriptor(source, prior=None):
    """Serialize in Worker field order. Only the host constructs citation lineage."""
    months = [source["months"][month] for month in MONTHS]
    chain = [] if prior is None else json.loads(prior)["supersedes"] + [edition(prior)]
    data = dict(revision=source["revision"], sha256=source["sha256"],
                support=[group[SUPPORT][1] for group in months],
                pool=[sum(row[1] for row in group.values()) for group in months],
                supersedes=chain)
    if prior is not None:
        data["source"] = dict(release=source["release"], version=source["version"])
    return json.dumps(data, separators=(",", ":"))


def _difference(before, after, roster):
    shared = before.keys() & after.keys()
    changed = sorted(k for k in shared if before[k][1] != after[k][1])
    old, new = _values(before, roster), _values(after, roster)
    return dict(before=old, after=new, missing=sorted(before.keys() - after.keys()),
                added=sorted(after.keys() - before.keys()),
                relabeled=sorted(k for k in shared if before[k][0] != after[k][0]),
                changes_bp={k: [before[k][1], after[k][1]] for k in changed},
                support_changed=SUPPORT in changed,
                peers_changed=any(k != SUPPORT for k in changed),
                pool_changed=None if new["pool_bp"] is None or old["pool_bp"] is None
                else old["pool_bp"] != new["pool_bp"])


def compare(active, latest, source, raw, held, observed=()):
    """Diff the cited months against approval, later ones against the last receipt."""
    old, seen, new = (s["months"] for s in (active, latest, source))
    roster = old[MONTHS[0]].keys()
    check(len(roster) == 20 and SUPPORT in roster and old[MONTHS[1]].keys() == roster,
          "invalid approved comparison")
    check(period(source["release"]) - period(MONTHS[0]) < 120, "outside review horizon")
    historical, blockers = {}, []
    for month in MONTHS:
        group = new.get(month, {})
        if old[month] == group:
            continue
        delta = historical[month] = _difference(old[month], group, roster)
        if delta["missing"] or delta["added"] or delta["relabeled"]:
            blockers.append(month + ":topic_definition_or_coverage")
        elif not 0 < delta["after"]["pool_bp"] <= 10000:
            blockers.append(month + ":unsupported_total")
    if source["method"] != active["method"]:
        blockers.append("methodology")
    guide_changed = source["guide"] != active["guide"]
    later = {}
    for i in range(period(MONTHS[-1]), period(source["release"])):
        month = f"{i // 12:04d}-{i % 12 + 1:02d}"
        group = new.get(month, {})
        if not group:
            later[month] = dict(kind="absent")
        elif group != seen.get(month):
            kind = "revision" if month in seen else "restored" if month in observed else "new_period"
            later[month] = dict(kind=kind, **_values(group, roster),
                                same_topics=group.keys() == roster and all(
                                    row[0] == old[MONTHS[-1]][k][0] for k, row in group.items()))
    candidate = None
    if held or historical or blockers or guide_changed:
        if not blockers:
            candidate = descriptor(source, raw) if historical or guide_changed else raw
            if len(candidate) > 4096:
                blockers.append("descriptor_capacity")
                candidate = None
        if blockers:
            action = "resolve_basis"
        else:
            action = "review_correction" if candidate != raw else "review_resume"
    else:
        action = "separate_comparison" if later else "keep_citation"
    # Both readings share one edition, even when only the peer sum changes.
    pause = bool(held or historical or blockers or guide_changed)
    citation = dict(months=list(MONTHS), bases=["sample", "topics"],
                    on_submit="hold" if pause else "current",
                    saved_citation="stop_reuse_both_bases" if pause else "recheck_before_reuse",
                    after_replacement="recite_both_bases_from_current_edition",
                    later_periods="outside_this_citation_require_separate_comparison")
    return dict(action=action, historical=historical, later=later, guide_changed=guide_changed,
                citation=citation, blockers=blockers,
                candidate_edition=edition(candidate) if candidate else None)
