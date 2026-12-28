"""Sensitivity to exposure to publication opportunities and changing lab mix."""
from collections import Counter
from datetime import date, timedelta
from fractions import Fraction
from math import comb

from model import check, digest, number, require_window, text


def matched(n, hits, draws):
    # Chance of seeing the marker at least once after equalizing the two sample sizes.
    return 1 - Fraction(comb(n - hits, draws), comb(n, draws))


def panel(counts, hits, labs):
    n, m = ({i: c[i] for i in sorted(labs) if c[i]} for c in counts)
    if not n or not m:
        return dict(status="hold", reason="empty_panel", n=[sum(n.values()), sum(m.values())])
    a, b = hits
    common = sorted(n.keys() & m.keys())
    side, means, matched_means = [], [], []
    for totals, yes in ((n, a), (m, b)):
        size = sum(totals.values())
        y = sum(yes[i] for i in totals)
        rates = [Fraction(yes[i], total) for i, total in totals.items()]
        means.append(100 * sum(rates) / len(totals))
        matched_means.append(sum(matched(totals[i], yes[i], min(n[i], m[i])) for i in common))
        side.append(dict(n=size, hit=y, labs=len(totals), active=sum(rate > 0 for rate in rates),
                         pct=100 * y / size, equal_pct=float(means[-1]),
                         matched_active=float(matched_means[-1]) if common else None))
    left, right = side
    result = dict(status="observed", periods=side, paired=len(common),
                  change_pp=float(100 * (Fraction(right["hit"], right["n"])
                                         - Fraction(left["hit"], left["n"]))),
                  equal_change_pp=float(means[1] - means[0]),
                  matched_change=float(matched_means[1] - matched_means[0]) if common else None,
                  matched_draws=sum(min(n[i], m[i]) for i in common),
                  entered=sum(not a[i] and b[i] > 0 for i in m),
                  stayed=sum(a[i] > 0 and b[i] > 0 for i in common),
                  exited=sum(a[i] > 0 and not b[i] for i in n))
    if n.keys() == m.keys():
        # Exact two-period identity: rate change and volume mix, each at midpoint weights.
        within = mix = 0
        for i in common:
            x, y = Fraction(a[i], n[i]), Fraction(b[i], m[i])
            u, v = Fraction(n[i], left["n"]), Fraction(m[i], right["n"])
            within += 50 * (y - x) * (u + v)
            mix += 50 * (v - u) * (x + y)
        result.update(within_pp=float(within), mix_pp=float(mix))
    return result


def compare_panels(counts, hits):
    groups = counts[0].keys() | counts[1].keys()
    common = counts[0].keys() & counts[1].keys()
    combined = counts[0] + counts[1]
    largest = max(combined.values(), default=0)
    top = sorted(i for i in groups if combined[i] == largest)
    panels = {"all": panel(counts, hits, groups), "common": panel(counts, hits, common)}
    for name, ids in (("without_top", groups), ("common_without_top", common)):
        panels[name] = (panel(counts, hits, ids - set(top)) if len(top) == 1
                        else dict(status="hold", reason="no_unique_largest_group"))
    reasons = [name for name, r in panels.items() if r["status"] == "hold" or r["change_pp"] <= 0]
    fixed = panels["common_without_top"]
    if fixed["status"] == "observed":
        x, y = fixed["periods"]
        if fixed["equal_change_pp"] <= 0:
            reasons.append("lab_equal")
        if y["active"] <= x["active"]:
            reasons.append("breadth")
        if fixed["matched_change"] <= 0:
            reasons.append("matched_breadth")
        if fixed["entered"] < 2:
            reasons.append("new_lt_2")
    return dict(panels=panels, largest=top, common_group_id=digest(sorted(common)),
                screening="hold" if reasons else "candidate", reasons=reasons)


def research(snap, q, data, *, coverage=None):
    check(snap["kind"] == "activity" and isinstance(data, dict)
          and set(q) == {"start", "days", "markers", "primary", "rule"}, "invalid research query")
    number(q["days"], 2, 3660)
    text(q["start"])
    start = date.fromisoformat(q["start"])
    labels = q["markers"]
    check(isinstance(labels, list) and labels, "missing marker set")
    for name in labels + [q["primary"], q["rule"]]:
        text(name)
    check(len(set(labels)) == len(labels) and q["primary"] in labels, "invalid marker set")
    first = [r for r in snap["rows"] if r["version"] == 1]
    check(data.keys() == {r["project"] for r in first}, "classification coverage mismatch")
    check(all(r["rule"] == q["rule"] and r["marker"] is not None for r in snap["rows"]),
          "unknown or changed primary marker")
    last = {r["project"]: r for r in snap["rows"]}  # Ledger orders versions ascending.
    sizes = Counter()
    for r in first:
        row = data[r["project"]]
        check(isinstance(row, dict) and set(row) == {"title", "title_or_abs", "latest"},
              "expected three label sets per study")
        for tags in row.values():
            check(isinstance(tags, list) and all(isinstance(x, str) for x in tags)
                  and len(set(tags)) == len(tags) and set(tags) <= set(labels), "invalid labels")
        check(set(row["title"]) <= set(row["title_or_abs"]), "title lost from union")
        for key, event in (("title", r), ("latest", last[r["project"]])):
            check((q["primary"] in row[key]) == event["marker"], "label and ledger disagree")
        sizes[len(row["title"])] += 1
    d = q["days"]
    windows = {"main": (0, d, 2*d), "shift_minus": (-1, d-1, 2*d-1),
               "shift_plus": (1, d+1, 2*d+1), "cut_minus": (0, d-1, 2*d),
               "cut_plus": (0, d+1, 2*d)}
    # Check the union, including shifts on both ends, before emitting any comparison.
    limits = [start + timedelta(days=i) for offsets in windows.values() for i in offsets]
    require_window(snap, min(limits).isoformat() + "T00:00:00Z",
                   max(limits).isoformat() + "T00:00:00Z", coverage)
    samples = {}
    for name, offsets in windows.items():
        limits = [(start + timedelta(days=j)).isoformat() for j in offsets]
        pair = [[r for r in first if lo <= r["occurred_at"][:10] < hi]
                for lo, hi in zip(limits, limits[1:])]
        counts = [Counter(r["group_id"] for r in side) for side in pair]
        samples[name] = (limits, pair, counts)
    # The common sample can change identity even when its size never changes.
    fixed = set.intersection(*(set(c) for _, _, counts in samples.values() for c in counts))
    main = samples["main"][2]
    volume = main[0] + main[1]
    maximum = max(volume.values(), default=0)
    largest = {i for i in volume if volume[i] == maximum}
    trials = []
    for name, (limits, pair, counts) in samples.items():
        for field in (("title", "latest", "title_or_abs") if name == "main" else ("title",)):
            for tag in labels:
                hits = [Counter(r["group_id"] for r in side if tag in data[r["project"]][field])
                        for side in pair]
                frozen = panel(counts, hits, fixed)
                minus = (panel(counts, hits, fixed - largest) if len(largest) == 1 else
                         dict(status="hold", reason="no_unique_largest_group"))
                baseline = compare_panels(counts, hits)
                results = [*baseline["panels"].values(), frozen, minus]
                signs = [r[k] for r in results if r["status"] == "observed"
                         for k in ("change_pp", "equal_change_pp")]
                trials.append(dict(window=name, bounds_utc=limits, field=field, marker=tag,
                                   fixed_across_windows=frozen, fixed_without_main_top=minus,
                                   direction_reversal=bool(signs and min(signs) < 0 < max(signs)),
                                   **baseline))
    stable = [tag for tag in labels if all(r["screening"] == "candidate"
                                          for r in trials if r["marker"] == tag)]
    return dict(scope="Recorded first releases. Labels overlap. Windows overlap. No adoption inference.",
                projects=len(first), revisions=len(snap["rows"]) - len(first),
                assignments=sum(k * v for k, v in sizes.items()), untagged=sizes[0],
                multiple=len(first) - sizes[0] - sizes[1], trials=trials,
                fixed_group_id=digest(sorted(fixed)), fixed_group_count=len(fixed),
                candidates_across_specs=stable, independent_replications=None,
                generalization="hold")
