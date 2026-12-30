"""Private aggregate view of a reviewed World edition.

Call only after approving the local input. Replaying the saved menus checks
internal consistency. The caller owns source identity and correction status.
"""

import re

from world_reader import CLOSED, build, encode, require


def _replay(document):
    # Invert the question index to recover the actual menu of each visit.
    # Reuse the original eligibility, evidence, count and citation rules.
    visits, labels = {}, {}
    for series, section in document["series"].items():
        labels[series] = section["questions"]
        for key, question in section["questions"].items():
            for point in question["points"]:
                for r in point["records"]:
                    ident = (series, point["issue"], r["reader"])
                    if ident not in visits:
                        visits[ident] = dict(series=series, issue=point["issue"], reader=r["reader"],
                                             source=r["source"], member=r["member"], entry=r["entry"],
                                             arm=r["arm"], limit=r["limit"], items=[])
                    visits[ident]["items"].append(dict(r, key=key, title=question["title"]))
    for row in visits.values():
        row["items"].sort(key=lambda item: item["position"])
    replay = build(visits.values(), document["sources"], labels)
    # Canonical JSON distinguishes booleans from numeric counts. This also
    # checks every pin and rejects extra fields in points and summaries.
    require(encode(replay) == encode(document), "World replay mismatch")
    return replay["series"]["world"]["questions"]


def _point(p):
    require(all(re.fullmatch("[A-Za-z0-9_-]+", k) for k in p["source_sha256"]), "bad source ID")
    answers = {d: sum(r["answer"] == d for r in p["records"]) for d in CLOSED}
    # last_open is overwritten by the current opening. For those readers the
    # replayed return flag already certifies an uninterrupted gap of offers.
    # For non-openers last_open still points to the earlier opening, if any.
    eligible = sum(1 for r in p["records"] if r["returned"] or
                   (not r["open"] and r["last_open"] is not None and r["last_open"] < p["issue"] - 1))
    return dict(issue=p["issue"], counts=p["counts"], answers=answers, interest_ended=None,
                return_eligible=eligible,
                citation=p["citation"], source_sha256=p["source_sha256"])


def project(document):
    """Keep all offered points of ever-opened questions, including zero openings."""
    try:
        result = {}
        for key, q in _replay(document).items():
            if any(p["counts"]["opened"] for p in q["points"]):
                names = {field: q[field] for field in ("title", "ko", "en")}
                require(all(isinstance(v, str) and v.strip() for v in names.values()), "bad title")
                result[key] = dict(**names, points=[_point(p) for p in q["points"]])
        return result
    except (ValueError, TypeError, LookupError, AttributeError, OverflowError):
        raise ValueError("invalid private World edition") from None
