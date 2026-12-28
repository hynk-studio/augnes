"""Produce one repeatable monthly extract for the two private desks. No writes."""
from datetime import date, datetime, timedelta
from hashlib import file_digest
from pathlib import Path

import ledger
from editions import fingerprint, string, token
from model import check, digest, period, revision_digest
from sources import file_id, registry


def prepare(db, profile, expected, original):
    """The external review covers the normalized snapshot and the original's publication day."""
    check(type(profile) is dict and digest(profile) == fingerprint(expected),
          "unrecognized bulletin profile")
    check(set(profile) == {"source", "issue", "release_id", "artifact", "checksum", "url",
                           "published", "publication_evidence", "question", "method"},
          "unexpected bulletin fields")
    source, issue = token(profile["source"]), token(profile["issue"])
    fingerprint(profile["publication_evidence"])
    method = fingerprint(profile["method"])
    snap = ledger.snapshot(db, source)
    check(snap and revision_digest(snap) == fingerprint(profile["release_id"]),
          "expected latest reviewed snapshot")
    checksum = fingerprint(profile["checksum"])
    check(snap["artifacts"].get(string(profile["artifact"])) == checksum, "wrong original")
    answer = ledger.evaluate(snap, profile["question"])
    check(answer["answer"]["direction"] != "hold", "incomparable readings")
    a, b = answer["inputs"]
    published = string(profile["published"])
    day = date.fromisoformat(published)
    local = datetime.fromisoformat(snap["verified_at"]) + timedelta(hours=9)
    check(day.isoformat() == published and period(published[:7]) > period(b["month"])
          and day <= local.date(), "invalid publication day")
    version = string(snap["revision"])
    url = string(profile["url"])
    with Path(original).open("rb") as stream:
        actual = file_digest(stream, "sha256").hexdigest()
        size = stream.seek(0, 2)
    check(size and actual == checksum, "original file differs from its pin")

    # Only these five fields enter the News Watch adapter. No timestamps, draft wording
    # or alternate download URLs from the delivery belong in the identity.
    locator = " / ".join(a[k] for k in ("product", "geo", "metric", "topic_id"))
    fact = (f'{a["label"]} ({a["denominator"]}). '
            f'{a["month"]} {a["value_bp"] / 100:.2f}%, {b["month"]} {b["value_bp"] / 100:.2f}%.')
    check(len(locator) <= 180 and len(fact) <= 700 and len(version) <= 150
          and len(url) <= 1500, "extract too long")
    document = dict(url=url, version=version, published=published, locator=locator, fact=fact)
    extract = digest([url, version, published, locator, fact])
    # A bulletin has one main pair. Secondary denominators and other supporting
    # series must be inside the same reviewed slice and participate in re-review.
    formula = digest(["agent-watch.monthly.v1", answer["procedure"], method])
    proofs = {answer["question_id"]: digest(snap["rows"])}
    file = file_id(source, "original", url, version, checksum, size)
    binding = dict(extract=extract, analysis=digest([file, formula, proofs]))
    release = dict(url=url, version=version, bulletin=binding)
    sources = {source: dict(issue=issue, kind="original", releases=[release])}
    registry(sources)
    arrival = dict(issue=issue, source_id=source, url=url, version=version, checksum=checksum,
                   size=size, complete=True, formula=formula, proofs=proofs)
    observation_id = "aw-" + extract
    # Only a first screen and a first hold. A retry reuses the entire frozen event,
    # including its time. These keys do not request either action.
    intents = {op: op + "-" + observation_id for op in ("screen", "hold")}
    return dict(document=document, sources=sources, arrival=arrival, intent_ids=intents,
                observation_id=observation_id, profile=expected, assessment=answer)
