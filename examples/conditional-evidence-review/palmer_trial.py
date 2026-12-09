"""Replay one-cell edits and compare each preview with a full recalculation."""

import json
from collections import Counter
from time import perf_counter

from palmer import GROUPS, POOLED, WITHIN, ReviewedSample, fit, project, published_bytes, summarize_claims
from reference import make_cases, oracle


def edits(raw):
    # The published bytes use an unquoted CSV with one record per line.
    lines = raw.decode().splitlines(keepends=True)
    for index, line in enumerate(lines[1:], start=1):
        fields = line.rstrip("\n").split(",")
        if fields[3] == "NA" or fields[5] == "NA":
            continue
        species, sex = fields[0].lower(), fields[6]
        mass_keys = {"all-birds"}
        changes = []
        if sex != "NA":
            other = {"male": "female", "female": "male"}[sex]
            changes.append(("sex", 6, other, {f"{species}-{sex}", f"{species}-{other}"}))
            mass_keys.update(("recorded-sex", f"{species}-{sex}"))
        changes.append(("mass-" + ("unknown-sex" if sex == "NA" else "known-sex"),
                        5, str(int(fields[5]) + 100), mass_keys))
        if fields[4] != "NA":
            changes.append(("flipper", 4, str(int(fields[4]) + 1), set()))
        for name, col, value, expected in changes:
            new = fields.copy()
            new[col] = value
            lines[index] = ",".join(new) + "\n"
            yield name, "".join(lines).encode(), expected
        lines[index] = line


def trial():
    raw = published_bytes()
    start = perf_counter()
    basis = ReviewedSample(raw)
    prepare_s = perf_counter() - start
    baseline_claims = summarize_claims(basis.fits)
    counts = Counter()
    seconds = Counter()
    for i, (kind, proposed, expected) in enumerate(edits(raw)):
        def full():
            groups = project(proposed, None)
            fits = {key: fit(values) for key, values in groups.items()}
            return fits, summarize_claims(fits)

        def selective():
            return basis.compare(proposed)

        actions = [("full", full), ("selective", selective)]
        if i % 2:
            actions.reverse()
        result = {}
        for name, action in actions:
            start = perf_counter()
            result[name] = action()
            seconds[name] += perf_counter() - start
        fits, summary = result["selective"]
        expected_fits, expected_claims = result["full"]
        assert fits == expected_fits
        assert {item["id"]: item["status"] for item in summary["claims"]} == expected_claims
        assert set(summary["recheck"]) == expected
        assert set(summary["carry"]) == set(GROUPS) - expected
        counts[kind] += 1
        counts["cases"] += 1
        counts["full_fits"] += len(GROUPS)
        counts["selective_fits"] += len(expected)
        counts["claim_state_changes"] += sum(baseline_claims[k] != v for k, v in expected_claims.items())
    assert counts["cases"] == 1017
    print(json.dumps({"counts": counts, "seconds": seconds, "prepare_seconds": prepare_s,
                      "timing": "Local machine time, interleaved; excludes fixture generation and user review."}, indent=2))


def heldout_trial():
    raw = published_bytes()
    original = raw.decode()
    cases = make_cases.make_cases(original)
    baseline = {}
    references = {}
    for year in (None, *oracle.YEARS):
        baseline[year] = ReviewedSample(raw, year)
        references[year] = oracle.snapshot(oracle.parse_csv(original), year)
    oracle.check_baseline(references[None], oracle.frozen_text(
        oracle.DEFAULT_SOURCE / "palmer-review-basis.mjs", oracle.BASIS_HASH))
    totals = Counter()
    full_records = []
    for case in cases:
        before, after = case["before_year"], case["after_year"]
        text = case["after_csv"]
        new_reference = references[after] if text == original else oracle.snapshot(oracle.parse_csv(text), after)
        ref = oracle.compare(case["id"], references[before], new_reference)
        full_records.append(ref)
        fits, view = baseline[before].compare(text.encode(), after)
        changed = set(ref["projection_changed"])
        assert set(view["recheck"]) == changed
        assert set(view["carry"]) == set(GROUPS) - changed
        value_changes = {key for key in GROUPS if fits[key] != baseline[before].fits[key]}
        assert value_changes == set(ref["result_changed"])
        for row in ref["after"]["rows"]:
            n, slope = fits[row["id"]]
            assert n == row["n"] and (None if slope is None else str(slope)) == row["slope_exact"]
            totals["fits"] += 1
        for claim in view["claims"]:
            key = claim["id"]
            support = ref["after"]["claims"][key]["published_support"]
            expected_status = "counterexample" if support == "contradicted" else support
            assert claim["status"] == expected_status
            citations = POOLED if key == "pooled-trend" else WITHIN
            relevant = changed.intersection(citations)
            assert set(claim["changed_evidence"]) == relevant
            assert claim["action"] == ("review_scope" if before != after else "recheck" if relevant else "carry")
            totals[expected_status] += 1
        totals["rechecked"] += len(changed)
        totals["carried"] += len(GROUPS) - len(changed)
        totals["changed_inputs_equal_result"] += len(changed - value_changes)
        totals["changes_hidden_at_display_precision"] += len(value_changes - set(ref["displayed_result_changed"]))
    oracle.check_design(full_records)
    print(json.dumps({"heldout_cases": len(cases), "independent_reference_matches": totals}, indent=2))


if __name__ == "__main__":
    trial()
    heldout_trial()
