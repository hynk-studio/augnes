# Agent Watch offline ledger

This private research tool compares reviewed snapshots and preserves the inputs
behind a judgment. It has no service entry point, network client, scheduled job,
project write, publication action or production database dependency.

Use Python 3.11+ with SQLite 3.37+ and a local filesystem supporting hard links.
Keep input files, output, logs and backups in a private directory outside the
checkout. The tool creates owner-only database files on POSIX. The contents
are plaintext. Run with a trusted local account and protect the directory.

## Try synthetic data

From the repository root, run `python3 -B -m unittest discover -v -s scripts/agent-watch`.
This example uses the synthetic fixtures from that suite. The temporary
directory is removed on exit.

```sh
(
  set -eu
  cd scripts/agent-watch
  d=$(mktemp -d)
  trap 'rm -rf -- "$d"' EXIT
  python3 -B - "$d" <<'PY'
from pathlib import Path
import json, sys
from test_ledger import monthly, studies, QUESTION
for name, obj in [("one", monthly()), ("two", studies()), ("question", QUESTION)]:
    (Path(sys.argv[1]) / name).write_text(json.dumps(obj), encoding="utf-8")
PY
  db="$d/watch.db"
  python3 -B watch.py "$db" init
  python3 -B watch.py "$db" load "$d/one"
  python3 -B watch.py "$db" load "$d/one"
  python3 -B watch.py "$db" load "$d/two"
  python3 -B watch.py "$db" show example --as-of 2023-03-02T00:00:00Z
  python3 -B watch.py "$db" show example --lens available --as-of 2023-03-02T00:00:00Z
  python3 -B watch.py "$db" assess example blue "$d/question" --threshold-bp 5
  python3 -B watch.py "$db" activity journal 2023-02-02T00:00:00Z 2023-02-03T00:00:00Z
  python3 -B watch.py "$db" verify
  python3 -B watch.py "$db" backup "$d/copy.db" > "$d/receipt"
  sha=$(python3 -B -c 'import json,sys; print(json.load(sys.stdin)["sha256"])' < "$d/receipt")
  python3 -B watch.py "$d/restored.db" restore "$d/copy.db" "$sha"
)
```

The repeat inserts zero facts. At the cutoff the verified view is `null` and
the available view returns the first release. The recorded change of three
basis points falls below five. One debut and one revision fall inside the
activity window. Verification and recovery should report the same manifest.

## Input contract

Load one complete UTF-8 JSON object at a time. The functions `monthly()`,
`studies()` and `QUESTION` in [the tests](test_ledger.py) show all fields.
The operator checks the upstream files, coverage, rights, method boundaries
and time evidence before preparing a packet. The loader checks its shape,
digests' format, declared row count and internal consistency. It cannot
establish authenticity or detect omitted inputs from a self-consistent subset.

- A `source` has one `kind` and an explicit positive integer `sequence` per
  `revision` in source order. Every release contains a complete `rows` list,
  its `row_count` and `artifacts` mapping logical names to SHA-256 hex digests.
  Use a new revision for a corrected snapshot. Reusing a revision with changed
  evidence or assigning two revisions the same sequence fails atomically.
- `announced_at`, `available_at` for these exact files and `received_at` may be
  `null`. Supply an evidenced `verified_at`. Use ISO timestamps with seconds,
  a known offset and at most six fractional digits. Leave uncertain instants
  unknown. `show SOURCE --original-times` preserves input offsets and precision.
  Comparisons use UTC. Repeated delivery preserves the first stored receipt.
- `monthly` keys are product, geography, metric, topic ID and month. Use
  `value_bp` for integer shares in basis points, including an observed zero.
  Missing, withheld and inapplicable values require `null` with their own status.
  `pairs SOURCE` holds gaps, incomplete coverage, unavailable observations
  and changes in label, taxonomy, population, unit, denominator or method.
  Different IDs remain separate even with matching labels.
- `activity` keys are project and consecutive version starting at 1. Include
  occurrence time, group ID, a marker (0, 1 or `null`) and its rule identifier.
  `activity SOURCE START END` counts recorded versions in [START, END), with
  debuts and revisions separate. Marker rules must agree in that window.
  An empty window cannot establish source coverage or zero underlying activity.

## History and recovery

`show`, `pairs` and `activity` accept `--revision`, `--as-of` (inclusive)
and `--lens verified|available`. The highest eligible sequence wins.
An unavailable revision returns `null`. `diff SOURCE BEFORE AFTER` counts
added, absent and changed facts and lists changes by field. Field counts
can overlap. A revision comparison alone says nothing about comparability
between adjacent months.

`assess SOURCE REVISION QUESTION_FILE` stores both inputs, release, procedure,
threshold and answer. `history QUESTION_ID [--as-of TIME]` follows the same
question across revisions and thresholds by recording time. `citations TIME`
reads separately recorded references to previously issued material. A local
reference can be added through `ledger.cite`. No assessment creates one.

`verify` checks SQLite integrity, references, snapshot identity and analysis
replay. `backup FILE` verifies the copy. Keep the receipt separately and use
its trusted SHA-256 with `restore FILE SHA256` on a new destination. Compare
the restored manifest with the receipt. Initialization, backup and restore
refuse existing destinations. The API appends records. A user with direct
filesystem access can still alter or delete the database and local receipts.
Keep the original packets and evidence separately for audit or reconstruction.

## Manual refresh

Use `refresh` for subsequent reviewed snapshots. The first intake or source
status entry upgrades a private v1 file to v2 in one transaction. Back up v1
first if an older reader is still needed. The new CLI reads both versions.
Once a source has an intake contract, `load` can only replay existing releases
for that source. Keep the backup file and both verification digests together
with your protected local records.

Start from a trusted manifest for one complete source revision. Freeze the
contract and verify it against the supplier's expected files and calendar
before submitting any part. Supply local paths explicitly. The CLI never
fetches a path or URL from the manifest. It reads small normalized inputs
into memory. Large raw archives stay upstream of this step.

| Field | Meaning |
| --- | --- |
| `header` | All snapshot metadata except `received_at` and `verified_at`. Include the declared row count and original artifact digests. The new receipt and verification clocks are assigned at completion. |
| `required` | Logical name to SHA-256 of each mandatory UTF-8 JSON array of rows. Parts must be nonempty and disjoint. |
| `optional` | Name to SHA-256 of supporting files. These never supply rows or replace mandatory inputs. An empty object is valid. |
| `policy` | The reviewed `rules` and `terms` digests. Include methodology, classifier and source use conditions in those records. |
| `gaps` | Sorted list of expected monthly keys absent from the source, each in product, geography, metric, topic ID and month order. Include trailing delays and carry open gaps until accounted for. Interior holes require a declaration. Use an empty list for activity. |

For example, run this from the repository root to interrupt and resume a
synthetic delivery. The first attempt exits 2 after saving its progress.

```sh
(
  set -eu
  cd scripts/agent-watch
  d=$(mktemp -d)
  trap 'rm -rf -- "$d"' EXIT
  python3 -B - "$d" <<'PY'
from pathlib import Path
import json, sys
from test_refresh import delivery, edition
folder = Path(sys.argv[1])
manifest, parts = delivery(edition(1))
(folder / "plan").write_text(json.dumps(manifest), encoding="utf-8")
for name, body in parts.items():
    (folder / name).write_bytes(body)
PY
  db="$d/local.db"
  python3 -B watch.py "$db" init
  python3 -B watch.py "$db" refresh "$d/plan" --part "a=$d/a" || test "$?" = 2
  python3 -B watch.py "$db" refresh "$d/plan" --part "b=$d/b"
  python3 -B watch.py "$db" refresh "$d/plan"
  python3 -B watch.py "$db" receipts example
  python3 -B watch.py "$db" verify
)
```

- Inspect `status`. `waiting` lists the missing parts. A missing or unreadable
  required file can be supplied later. `optional_unavailable` reports absent
  or mismatched optional proof for this attempt. A mismatch in required bytes,
  invalid snapshot or conflicting declaration quarantines the attempt and
  preserves digest evidence. The previous release stays available. Correct a
  quarantined pending batch under a fresh revision and sequence.
- A manifest-only check can identify a `repeat` or an `identical` later commit
  when the required hashes, artifacts and gaps match. These and a `matched`
  legacy release produce no new comparisons. Rechecking a manifest establishes
  only what the operator verified upstream. `unavailable SOURCE delayed` or
  `unavailable SOURCE stopped` records a source condition without changing data.
- Changes to rules or terms require a separate private check. Retain the old
  contract and give the new one a distinct revision. After reviewing the
  change, resubmit with `--reviewed-policy` and the exact `challenge` from the
  pending receipt. This acknowledges that local check only. A token cannot
  authorize public use. `waiting`, `policy_review` and `quarantined` exit 2.
- An `applied` receipt groups the changed facts, new or corrected adjacent
  comparisons and affected saved result IDs. For a gap, inspect the events.
  The tool never compares across it. A newly filled declared gap counts as
  late, while historical additions outside declared gaps count as expanded
  scope. Availability of an earlier baseline determines those labels. On the
  first snapshot counts describe the initial inventory.
- `receipts SOURCE [--revision REVISION]` includes check times, digests,
  attempts and new review counts. These are local review candidates.
  `verify` returns a separate `intake_manifest` for v2 so the original evidence
  manifest can remain stable across checks. Backups include pending parts.
  Restore a backup to a new file and compare both digests before resuming.
