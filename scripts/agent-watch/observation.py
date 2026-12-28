"""One opt-in reading from the current local desk. No journal or draft serialization."""
from fractions import Fraction
import re

from editions import fingerprint, string, token
from model import check, digest, number

CURRENT = "/agent-watch/observation"
PINNED = re.compile(r"/agent-watch/observations/aw-[0-9a-f]{64}/[0-9a-f]{64}")


def path(record):
    return f'/agent-watch/observations/{record["id"]}/{record["record_sha256"]}'


def _values(topic, totals, count, units, formula):
    # The legacy overview rounded ratios to six places. Start with the integers
    # so a subsequent display rounding cannot move a value across a boundary.
    shares = topic["published_bp"]
    first, last = (Fraction(100 * n, d) for n, d in zip(shares, totals))
    return dict(published_bp=shares, delta_bp=topic["delta_bp"],
                within_pct=[float(first), float(last)], within_delta_pp=float(last - first),
                displayed_total_bp=totals, total_delta_bp=totals[1] - totals[0],
                topic_count=count, units=units,
                within_denominator="Sum of all published topic shares before filtering",
                formula=formula, change="Later minus earlier, before display rounding")


def project(bundle, pages):
    """Called only after the current reading, source and both reviews match."""
    # The host reviews these descriptors with the spec, separately from private copy.
    spec = bundle["context"]["observation"]
    check(type(spec) is dict and set(spec) == {
        "id", "analysis_sha256", "file", "selector", "records", "excludes",
        "sampling", "limits", "recheck"}, "invalid observation description")
    item, packet = bundle["bulletin"], bundle["packet"]
    arrival = item["arrival"]
    source = arrival["source_id"]
    analysis = item["sources"][source]["releases"][0]["bulletin"]["analysis"]
    check(spec["id"] == item["observation_id"] and spec["analysis_sha256"] == analysis
          and source == packet["source"] and arrival["version"] == packet["revision"]
          and packet["artifacts"].get(string(spec["file"])) == arrival["checksum"],
          "observation does not match the reviewed inputs")
    records = spec["records"]
    check(type(records) is list and len(records) == 2 and records[0] != records[1],
          "expected two distinct CSV data records")
    for row in records:
        number(row, 1)

    view = pages["overview"]
    citation, overview = view["citation"], view["data"]
    evidence = pages["evidence"]["data"]
    docs = evidence["sources"]
    primary = item["assessment"]["inputs"][0]
    topic, = (t for t in overview["topics"] if t["featured"])
    check(topic["topic"] == primary["topic_id"] and topic["published_bp"] == evidence["published_bp"],
          "unmatched featured row")
    sample = {k: primary[k] for k in ("product", "geo", "metric", "topic_id", "label", "unit",
                                      "population", "method", "taxonomy", "status", "denominator")}
    sample.update(excludes=string(spec["excludes"]), sampling=string(spec["sampling"]))
    provenance = {k: docs[k] for k in ("original", "release", "definitions", "attribution",
                                       "revision", "sha256", "bytes")}
    provenance.update(series=citation["series"], published=citation["published"], file=spec["file"],
                      selector=string(spec["selector"]), records=records,
                      record_unit="CSV data record, starting at 1 after the header",
                      received_at=packet["received_at"], verified_at=packet["verified_at"])
    values = _values(topic, overview["displayed_total_bp"], evidence["count"],
                     overview["units"], evidence["formula"])
    record = dict(schema="augnes.agent-watch.observation.v1", simulation=True, publication=False,
                  id=token(item["observation_id"]), revision=citation["revision"],
                  edition_sha256=fingerprint(citation["edition_sha256"]),
                  analysis_sha256=fingerprint(analysis), months=overview["months"],
                  sample=sample, source=provenance, values=values, limits=string(spec["limits"]),
                  recheck=string(spec["recheck"]))
    # An editorial seal alone does not identify the source descriptors or reading schema.
    return dict(record, record_sha256=digest(record))
