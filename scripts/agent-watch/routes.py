"""First moves on assigned tasks, independent of subsequent traffic and exposure."""
from collections import Counter, defaultdict, namedtuple
from statistics import fmean

from model import check, number, period, text

Move = namedtuple("Move", "src k distance match other same_other other_d same_other_d "
                  "exact human_html model_html human_list model_list people_moves agreed hh "
                  "hash_n hash_agreed hash_hh")
Visit = namedtuple("Visit", "src k obs_links obs_ties hseen mseen htop mtop")


def unpack(data, cls):
    check(isinstance(data, dict) and set(data) == {"columns", "rows"}
          and data["columns"] == list(cls._fields) and isinstance(data["rows"], list)
          and data["rows"], "invalid table layout")
    rows = []
    for values in data["rows"]:
        check(isinstance(values, list) and len(values) == len(cls._fields)
              and all(type(v) is int for v in values), "invalid task row")
        r = cls(*values)
        number(r.src, 0)
        number(r.k, 2)
        rows.append(r)
    return rows


def pct(values):
    v = list(values)
    return 100 * fmean(v) if v else None


def controls(rows, distance=False):
    eligible = [r for r in rows if (r.other_d and r.distance > 0 if distance else r.other)]
    actual = pct(r.match for r in eligible)
    baseline = pct((r.same_other_d / r.other_d if distance else r.same_other / r.other)
                   for r in eligible)
    return dict(n=len(eligible), same=sum(r.match for r in eligible), observed_pct=actual,
                baseline_pct=baseline, gap_pp=actual - baseline if eligible else None)


def summarize(rows):
    starts = defaultdict(list)
    for row in rows:
        starts[row.src].append(row.match)
    return dict(n=len(rows), starts=len(starts), same=sum(r.match for r in rows),
                agreement_pct=pct(r.match for r in rows), uniform_pct=pct(1 / r.k for r in rows),
                equal_start_pct=pct(fmean(v) for v in starts.values()),
                other_goal=controls(rows), same_distance=controls(rows, True))


def repeat(rows):
    results = []
    for kind in ("all", "one_per_hash"):
        v = [(r.people_moves, r.agreed, r.hh) if kind == "all"
             else (r.hash_n, r.hash_agreed, r.hash_hh) for r in rows]
        for n, a, hh in v:
            number(n, 1)
            number(a, 0, n)
            number(hh, 0, n * (n - 1))
            check(hh % 2 == 0, "ordered pairs must be symmetric")
        for threshold in (2, 3, 5, 10):
            eligible = [(n, a, hh) for n, a, hh in v if n >= threshold]
            results.append(dict(method=kind, minimum=threshold, tasks=len(eligible),
                                attempts=sum(n for n, _, _ in eligible),
                                human_model_pct=pct(a / n for n, a, _ in eligible),
                                human_human_pct=pct(h / (n * (n - 1)) for n, _, h in eligible)))
    return results


def paths(snap, q, data):
    check(set(q) == {"pool", "available", "exclusions"} and isinstance(q["exclusions"], dict),
          "missing task frame")
    text(q["pool"])
    number(q["available"], 1)
    for reason, n in q["exclusions"].items():
        text(reason)
        number(n, 0)
    rows = unpack(data, Move)
    check(len(rows) + sum(q["exclusions"].values()) == q["available"], "incomplete task frame")
    starts = Counter(r.src for r in rows)
    distances = Counter((r.src, r.distance) for r in rows)
    candidates = {}
    for r in rows:
        check(r.k == candidates.setdefault(r.src, r.k), "candidate set size changed within start")
        check(r.other == starts[r.src] - 1 and r.other_d == distances[r.src, r.distance] - 1,
              "other-goal comparison includes self or omits peers")
        number(r.same_other, 0, r.other)
        number(r.same_other_d, 0, min(r.other_d, r.same_other))
        check(r.same_other - r.same_other_d <= r.other - r.other_d, "invalid controls")
        number(r.match, 0, 1)
        number(r.exact, 0, 1)
        if r.exact:
            for pos in (r.human_html, r.model_html, r.human_list, r.model_list):
                number(pos, 0, r.k - 1)
    order = {}
    exact = [r for r in rows if r.exact]
    for col in ("human_html", "model_html", "human_list", "model_list"):
        order[col] = dict(n=len(exact), first_pct=pct(getattr(r, col) == 0 for r in exact),
                          position_pct=pct(getattr(r, col) / (r.k - 1) for r in exact))
    groups = []
    for low, high in ((2, 5), (6, 10), (11, 20), (21, 50), (51, 100), (101, None)):
        part = [r for r in rows if low <= r.k and (high is None or r.k <= high)]
        groups.append(dict(min_k=low, max_k=high, **summarize(part)))
    flips = []
    for i, left in enumerate(groups):
        for right in groups[i + 1:]:
            a, b = left["other_goal"], right["other_goal"]
            if a["n"] and b["n"] and (a["observed_pct"] - b["observed_pct"]) * (
                    a["gap_pp"] - b["gap_pp"]) < 0:
                flips.append([left["min_k"], right["min_k"]])
    return dict(scope="One valid first move per start and goal. Task repeats are not actor persistence.",
                goal="assigned", candidate_order="archive only", observed_exposure=None,
                abstention=None, opportunity_after_instruction_change=None, persistence=None,
                free_choice_rate=None, all=summarize(rows), groups=groups, order=order,
                raw_vs_gap_reversals_by_min_k=flips, repeated=repeat(rows))


def traffic(snap, q, data):
    check(set(q) == {"month", "project", "pool"}, "expected clickstream context")
    for value in q.values():
        text(value)
    period(q["month"])
    rows = unpack(data, Visit)
    for r in rows:
        number(r.obs_links, 0, r.k)
        number(r.obs_ties, int(r.obs_links > 0), r.obs_links)
        for seen, top in ((r.hseen, r.htop), (r.mseen, r.mtop)):
            number(seen, 0, int(r.obs_links > 0))
            number(top, 0, seen)
    tests = []
    for minimum in (1, 5, 10, 20):
        for both in (False, True):
            part = [r for r in rows if r.obs_links >= minimum and (not both or (r.hseen and r.mseen))]
            tests.append(dict(min_links=minimum, require_both=both, n=len(part),
                              starts=len({r.src for r in part}), ties=sum(r.obs_ties > 1 for r in part),
                              human_top_pct=pct(r.htop for r in part), model_top_pct=pct(r.mtop for r in part)))
    return dict(scope="Overlap with monthly published transitions. Omitted links are not zero traffic.",
                tests=tests, choice_rate=None, attribution=None)
