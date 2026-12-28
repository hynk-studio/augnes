"""Compare local Economic Index manifests and optional host-selected extracts.

The operator verifies extract provenance against the original deliveries. This
private diff binds both selections but cannot authenticate their derivation.
It has no journal, host binding, publication action or network client.
"""
import csv
from fractions import Fraction
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path

from editions import fingerprint
from model import check, digest, number, period
from source_projection import PRODUCTS
from support_series import FIRST
import support_source as supplier


SOURCES = {"api": "1p_api", **PRODUCTS}
# Digest of the reviewed mapping from the 20 global request IDs to source labels.
ROSTER = "8135fd26e029ed02198be68aa35e732ee07cec407db3cdfb6a632dcce986d668"
HEADER = ["source", "month", "region", "kind", "code", "label", "percent"]


def _read(value, limit):
    raw = value if isinstance(value, bytes) else supplier._read(Path(value), limit)
    check(len(raw) <= limit, "oversize input")
    return raw


def _manifest(value, revision):
    raw = _read(value, supplier.MAX_MANIFEST)
    meta = supplier.metadata(raw, revision)  # also rejects duplicate keys
    doc = json.loads(raw)
    try:
        check(meta["version"] == "1.0" and doc["primary_key"] == supplier.PRIMARY_KEY
              and meta["method"] == supplier.METHOD and meta["guide"] == supplier.GUIDE
              and doc["provenance"]["onet_version"] == "30.2"
              and doc["provenance"]["release"] == meta["release"]
              and doc["enums"] == dict(source_id=sorted(SOURCES.values()),
                                       geo_level=["country", "global", "subregion"],
                                       category_name=["onet", "overall", "request", "soc_occupation"]),
              "unsupported release definition")
        files = doc["files"]
        check(set(files) == {s + ".csv" for s in SOURCES.values()} | {"README.md"},
              "unexpected delivery files")
        for name in SOURCES.values():
            item = files[name + ".csv"]
            fingerprint(item["sha256"])
            number(item["rows"], 1)
        return dict(release=meta["release"], revision=revision, files=files,
                    manifest_sha256=sha256(raw).hexdigest(), normalized_sha256=digest(doc))
    except (KeyError, TypeError, AttributeError) as exc:
        raise ValueError("invalid delivery manifest") from exc


def _calendar(last):
    start, end = period(FIRST), period(last)
    check(end - start < 120, "unsupported review horizon")
    return [f"{i // 12:04d}-{i % 12 + 1:02d}" for i in range(start - 1, end)]


def _selection(value, receipt, months):
    raw = _read(value, 16 * 1024 * 1024)
    receipt["extract_sha256"] = sha256(raw).hexdigest()
    groups = {s: {} for s in SOURCES.values()}
    try:
        rows = csv.reader(StringIO(raw.decode(), newline=""), strict=True)
        check(next(rows, None) == HEADER, "unexpected extract columns")
        for source, month, region, kind, topic, label, share in rows:
            if (region, kind) != ("GLOBAL", "request"):
                continue
            period(month)
            check(source in groups and month <= months[-1], "unexpected source or future row")
            if month >= FIRST:
                supplier._add(groups[source], month, topic, label, share)
    except csv.Error as exc:
        raise ValueError("malformed extract") from exc
    for source, history in groups.items():
        check(len(months) * 20 <= receipt["files"][source + ".csv"]["rows"],
              "selection exceeds declared rows")
        for month in months:
            group = history.get(month, {})
            check(digest({k: v[0] for k, v in group.items()}) == ROSTER,
                  "incomplete period or changed topic roster")
            check(0 < sum(v[1] for v in group.values()) <= 10000, "invalid topic total")
    return groups


def _diff(report, before, after, months):
    report.update(added=[], corrections=[], affected_pairs=[])
    for product, source in SOURCES.items():
        old, new = before[source], after[source]
        changed, pools = set(), set()
        for month in months:
            for key, (_, value) in sorted(new[month].items()):
                cell = dict(product=product, month=month, topic_id=key, after_bp=value)
                if month not in old:
                    report["added"].append(cell)
                elif old[month][key][1] != value:
                    report["corrections"].append(dict(cell, before_bp=old[month][key][1]))
                    changed.add(month)
            if month in changed:
                check(source + ".csv" in report["changed_files"], "conflicting extract")
                if sum(v[1] for v in old[month].values()) != sum(v[1] for v in new[month].values()):
                    pools.add(month)
        for start, end in zip(months, months[1:]):
            if end in old and changed.intersection((start, end)):
                report["affected_pairs"].append(dict(product=product, start=start, end=end,
                                                     pool_changed=bool(pools.intersection((start, end)))))


# The same gaps as the reviewed product pages. Incoming periods are only
# rehearsals under the pinned guide. Eligibility still needs host review.
BREAKS = {"api": {"2026-08"}, "code": {"2026-05", "2026-09"}, "chat": set()}


def _interval(history, product, start, end, topic, basis):
    def share(month):
        group = history[month]
        total = 10000 if basis == "sample" else sum(v[1] for v in group.values())
        return Fraction(group[topic][1], total)

    left, right = share(start), share(end)
    delta = right - left
    gap = end in BREAKS[product]
    # Integer thousandths of a percentage point, half away from zero.
    units = int(abs(delta) * 100000 + Fraction(1, 2))
    result = dict(change_milli_pp=None if gap else (-units if delta < 0 else units),
                  direction=None if gap else "up" if delta > 0 else "down" if delta < 0 else "flat",
                  sampling_break=gap)
    return (left, right), result


def _impact(selection, before, after, months, prior):
    check(type(selection) is dict and set(selection) == {"topic_ids", "since", "basis"},
          "expected watchlist conditions")
    ids, since, basis = selection["topic_ids"], selection["since"], selection["basis"]
    check(type(ids) is list and 1 <= len(ids) <= 20
          and all(type(k) is str and k in before["1p_api"][FIRST] for k in ids)
          and len(set(ids)) == len(ids), "invalid topic selection")
    check(since in prior[2:] and basis in ("sample", "topics"), "invalid checkpoint or basis")
    result = dict(topic_ids=list(ids), since=since, basis=basis, additions=[], revisions=[])
    for start, end in zip(months, months[1:]):
        for topic in ids:
            for product, source in SOURCES.items():
                values, step = _interval(after[source], product, start, end, topic, basis)
                row = dict(topic_id=topic, product=product, start=start, end=end, candidate=step)
                if end not in before[source]:
                    result["additions"].append(row)
                    continue
                earlier, old = _interval(before[source], product, start, end, topic, basis)
                # A denominator-only change may be invisible after rounding.
                if earlier != values:
                    result["revisions"].append(dict(row, before=old, through_checkpoint=end <= since))
    return result


def compare(previous_manifest, incoming_manifest, *, previous_revision, incoming_revision,
            previous_extract=None, incoming_extract=None, watchlist=None, reviewed=None):
    """Accept bytes or trusted paths. Recompute the same inputs to rehearse review.

    added_months describes expected coverage. Cell lists remain null until both
    extracts pass. The proposal digest covers both receipts and the entire diff.
    """
    prior = _manifest(previous_manifest, previous_revision)
    latest = _manifest(incoming_manifest, incoming_revision)
    same = prior["normalized_sha256"] == latest["normalized_sha256"]
    check(same or previous_revision != incoming_revision, "conflicting immutable revision")
    check(latest["release"] >= prior["release"], "release rollback")
    earlier, months = _calendar(prior["release"]), _calendar(latest["release"])
    added = months[len(earlier):]
    changed = []
    for source in SOURCES.values():
        name = source + ".csv"
        a, b = prior["files"][name], latest["files"][name]
        if a["sha256"] != b["sha256"]:
            changed.append(name)
        else:
            check(not added and a["rows"] == b["rows"], "inconsistent file coverage")
    report = dict(schema="augnes.agent-watch.release-update.v1", scope="private_rehearsal",
                  previous=prior, incoming=latest, changed_files=changed, added_months=added,
                  corrections=None, added=None, affected_pairs=None, proposal=None,
                  state="unchanged" if same else "needs_extracts")
    check((previous_extract is None) == (incoming_extract is None), "supply both extracts")
    check(watchlist is None or previous_extract is not None, "watchlist requires selections")
    if previous_extract is not None:
        before = _selection(previous_extract, prior, earlier)
        after = _selection(incoming_extract, latest, months)
        _diff(report, before, after, months)
        if watchlist is not None:
            report["watchlist"] = _impact(watchlist, before, after, months, earlier)
        if not same:
            report["state"] = "pending"
            report["proposal"] = digest(report)
    if reviewed is not None:
        check(fingerprint(reviewed) == report["proposal"], "stale or unavailable proposal")
        report["state"] = "reviewed_preview"
    return report
