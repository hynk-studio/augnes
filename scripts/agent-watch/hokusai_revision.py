"""Agent Watch 39-C: one offline revision case, outside the monthly time series.

Run python3 -B hokusai_revision.py OLD.json NEW.json on private manifest copies.
Hokusai (2026), Rework Risk, https://hokus.ai/rework-risk/data
CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Augnes selected aggregate fields and calculated shares and a revision difference.
"""
import argparse
import json
from fractions import Fraction
from pathlib import Path

from model import check, digest, encode

SOURCE = "https://hokus.ai/rework-risk/data"
# SHA-256 over model.encode(parsed manifest), not the provider's CSV checksums.
PINS = (
    "0d8443d87a11f333dc2a8f522d72554e9e147b7fea3941bb5a1250cc39c137d8",
    "337d5e3f138620a3e80bc44c6d4c6fcb6fe88a4c57937dbac9855e55a3c984d3",
)


def _unique(pairs):
    obj = dict(pairs)
    check(len(obj) == len(pairs), "duplicate manifest key")
    return obj


def _edition(manifest):
    counts = manifest["counts"]
    release = manifest["release"]
    return {
        "release": release, "method": manifest["method_version"],
        "attribution_version": manifest.get("attribution_version"),
        "source": f"{SOURCE}/{release}/manifest.json",
        "export_sha256": manifest["export_sha256"],
        "named": counts["named_agent_eligible_30"], "eligible": counts["eligible_30"],
    }


def _percent(value):
    return round(float(100 * value), 6)


def compare(previous, replacement):
    """Only this reviewed pair is accepted. A future revision needs separate review."""
    check((digest(previous), digest(replacement)) == PINS,
          "expected reviewed 2026-12 and 2026-12.1 manifests in that order")
    old, new = map(_edition, (previous, replacement))
    before = Fraction(old["named"], old["eligible"])
    after = Fraction(new["named"], new["eligible"])
    return {
        "case": "atlas:X01", "kind": "same_snapshot_revision",
        "snapshot": previous["snapshot"], "window": previous["window"],
        "labels_as_of": previous["labels_as_of"], "label": previous["label_definition"],
        "repos": previous["counts"]["repos"], "merged_prs": previous["counts"]["prs"],
        "replaces": replacement["replaces"],
        "metric": "named_agent_share_of_eligible_30",
        "previous": dict(old, percent=_percent(before)),
        "replacement": dict(new, percent=_percent(after)),
        "revision_delta_pp": _percent(after - before),
        "named_delta": new["named"] - old["named"],
        "eligible_delta": new["eligible"] - old["eligible"],
        "temporal_delta_pp": None, "direction": None, "trend_status": "hold",
        "reason": "same merge window, revised method and eligible population",
        "individual_transitions": None, "evidence": "provider_manifests_only",
        "credit": "Hokusai (2026), Rework Risk, CC BY 4.0. Augnes computed shares.",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
    }


def replay(old_path, new_path):
    return compare(*(json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=_unique)
                     for path in (old_path, new_path)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("replacement", type=Path)
    args = parser.parse_args()
    print(encode(replay(args.previous, args.replacement)))
