# Agent Watch offline ledger

This private research tool compares reviewed snapshots and preserves the inputs
behind a judgment. It has no service entry point, network client, scheduled job,
project write, publication action or production database dependency.

For the separate private archive of reviewed public aggregates, see
[Source editions and citations](SOURCE_ARCHIVE.md). It includes an optional
manual acquisition command outside this offline ledger.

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
from test_ledger import monthly, reviewed, studies, QUESTION
for name, obj in [("one", monthly()), ("two", studies()), ("question", QUESTION),
                  ("coverage", reviewed())]:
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
  python3 -B watch.py "$db" activity journal 2023-02-02T00:00:00Z 2023-02-03T00:00:00Z --coverage "$d/coverage"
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
  Each event must fall at or before every known access, receipt and verification
  clock. A month cannot follow the month of any such clock. The announcement
  date does not establish availability or the last complete observation.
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

## Reviewed activity interval

Pass `--coverage FILE` to `activity`, `handoff`, `resume` and research
comparisons. The file is a separate private JSON object. Keep it alongside
the source evidence, including for replay of older reading copies.

| Field | What the reviewer records |
| --- | --- |
| `release_id` | The data release digest returned as `id` by load, `anchor` by refresh or `release_id` in a pinned reading case. |
| `observed_from` | First included UTC instant of the reviewed interval. |
| `observed_until` | First excluded UTC instant. Use an explicit time zone for both bounds. |
| `evidence_sha256` | Lowercase SHA-256 of the retained coverage evidence. |

Review the provider's time span, gaps and the extraction before choosing a
continuous interval. Use a narrower interval if needed. Verify the evidence
hash independently and retain a trusted digest of the review file. The tool
checks the digest format, release identity, clocks and bounds. It does not
read external evidence or authenticate a review. Neither the last event nor
the file date proves coverage. If coverage is unknown, leave the window on
hold. An invalid or absent review stops the calculation before output. This
check preserves the original ledger, question IDs and calculated file bytes.

## History and recovery

`show`, `pairs` and `activity` accept `--revision`, `--as-of` (inclusive)
and `--lens verified|available`. The highest eligible sequence wins.
An unavailable revision returns `null`. `diff SOURCE BEFORE AFTER` counts
added, absent and changed facts and lists changes by field. Field counts
can overlap. A revision comparison alone says nothing about comparability
between adjacent months.

With `--lens available`, a confirmed identical-file revision can supply its
own availability. In this view `row_source` identifies the original release
and clocks. The top-level verification time is the manifest check. There is
no inferred second delivery. Pass the original data release's coverage file.
Both clocks constrain the window. Verified queries, stored results and
citations still refer to the original rows.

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
  At assembly each staged part is checked against its first matching receipt.
  Older receipts that lack a separate intake time provide only their check
  time as an upper bound. A retry or policy review cannot reset that clock.
  If both the measured value and definition change, inspect the changed
  fields under `basis_change` before interpreting the revision.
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

## Private reading and project handoff

`watch.py DB handoff REQUEST NEW_DIRECTORY --coverage FILE` reads two explicitly pinned
revisions. A single small request describes both questions. Run this example
from the repository root to prepare and resume the synthetic cases.

```sh
(
  set -eu
  cd scripts/agent-watch
  d=$(mktemp -d)
  trap 'rm -rf -- "$d"' EXIT
  python3 -B - "$d" <<'PY'
from pathlib import Path
import json, sys
from test_handoff import example, seed
from test_ledger import reviewed
folder = Path(sys.argv[1])
seed(folder / "private.db")
(folder / "coverage.json").write_text(json.dumps(reviewed()), encoding="utf-8")
(folder / "request.json").write_text(json.dumps(example()), encoding="utf-8")
PY
  python3 -B watch.py "$d/private.db" handoff "$d/request.json" "$d/notes" --coverage "$d/coverage.json"
  python3 -B watch.py "$d/private.db" resume "$d/notes/observations.json" "$d/notes/monthly.md" --coverage "$d/coverage.json"
  python3 -B watch.py "$d/private.db" resume "$d/notes/observations.json" "$d/notes/activity.md" --coverage "$d/coverage.json"
)
```

Use [the example request](test_handoff.py) as a starting point. Supply the
source, exact revision, question, publisher, reference containing the revision
and limitation for each case. Keep all descriptive fields on one plain-text
line. Check the source attribution, labels, disclosure rights and limitations
before sharing anything. The reader does not access or authenticate links.

- `monthly` selects one topic, geography and metric across one to three named
  products. Supply adjacent baseline months. The next comparison takes the
  second month and its successor from a single release. Missing inputs wait.
  Method breaks and incomplete observations retain their hold reasons.
- `activity` counts recorded versions and first releases in two equal UTC
  windows, each inclusive of its start and exclusive of its end. Use midnight
  boundaries. The reader requires the same marker rule in both windows.
  Explain the marker and when to check it next. Counts do not prove coverage.

Open `Agent-Watch.html` locally. It has no script or remote resource.
`observations.json` contains the request, source and result identifiers,
structured values, procedures, limitations and next checks. Keep the JSON,
original output hashes and trusted private ledger for replay.

In a private News Watch project, choose either `monthly.md` or `activity.md`
as a draft file. Review the suggested title, first source and next check.
Create an article and use the normal save action. Each draft is one work.
Reopen the work and select the original source attachment. The editable
article may have changed. Imported quotations retain `imported_unverified`.
The period travels in the text. No single observation timestamp is invented.

`resume` requires the JSON and the byte-exact original Markdown, including
line endings. It reconstructs both cases from pinned releases, checks the
attachment and returns `saved` separately from `current`. For a monthly case,
`current` includes product names with changed baseline inputs and a fresh
answer or waiting state for the next pair. A change in the shared month's
label, taxonomy, population, unit, denominator or method holds the original
follow-up. Inspect `basis_changes` and `within_release` for the distinct
calculation under the new definition. A value-only correction can proceed.
The question ID identifies the request. Reproduction confers no approval.
Keep an independent trusted digest to detect wholesale replacement.

The optional browser check uses the repository's local recipient Worker,
a fixture identity provider, disposable D1 and a synthetic pre-existing graph
link. With root and Web Planning dependencies and a supported browser installed,
run `node --import tsx scripts/agent-watch/test-project.mjs DIRECTORY` from
the repository root, where `DIRECTORY` is an exported folder. It exercises
the normal browser import, save and fresh sign-in flow on loopback. Test
projects are removed on exit. Keep the test output private.

## Check how a conclusion depends on the comparison

`watch.py DB compare REQUEST` reads a single frozen question and writes JSON
to stdout. The database is read-only. Run one request per source and definition.
The output includes separate topic, action, actor and goal-setting fields.
A null field means the observation cannot answer that question. All results
are exploratory. Screening candidates have no publication or verification
authority. This command does not update saved judgments.

Here is a synthetic example with a change of denominator. Run from the
repository root. The share of topic A rises among all requests. It falls
among the two retained topics.

```sh
(
  set -eu
  cd scripts/agent-watch
  d=$(mktemp -d)
  trap 'rm -rf -- "$d"' EXIT
  python3 -B - "$d" <<'PY'
import sys
from pathlib import Path
from test_contrast import basket
from model import encode

packet, request = basket()
for name, obj in (("batch", packet), ("query", request)):
    (Path(sys.argv[1]) / name).write_text(encode(obj), encoding="utf-8")
PY
  python3 -B watch.py "$d/db" init
  python3 -B watch.py "$d/db" load "$d/batch"
  python3 -B watch.py "$d/db" compare "$d/query"
)
```

### Inputs and replay

Use the [synthetic request builders](test_contrast.py). Each request has
`kind`, `source`, `revision`, `question`, `data`, `data_id` and `artifacts`.
Use `model.digest(data)` for the normalized data ID, including for null data.
Record the SHA-256 of every external input in the artifacts map. Store the
request, original inputs, code revision and trusted digest separately.
An operator checks the original files, completeness, classifications, rights,
units and measurement breaks before supplying a slice. The tool cannot
authenticate an external source or detect an omitted row from a self-consistent
declaration. A new method, marker rule or series definition needs a new
question. Each output binds the question, evidence revision and result.
Compare a preselected follow-up only on new observations.

### Methods

- `topics` uses a pinned monthly ledger release and null data. Select a
  geography, metric, products, three consecutive months, the full list of
  topic IDs and a strict subset to exclude. Check published shares, shares
  normalized to the sum of all listed categories and shares normalized to the
  retained categories. The selected categories must be mutually exclusive.
  A break or unknown cell holds that series and dependent sums and ranks.
  The half-basis-point stress range assumes rounding to two decimal places
  in percent. It does not measure sampling error. Ranks use exact ratios.
- `research` uses a pinned activity release and requires `--coverage FILE`
  for the union of all windows, including both one-day shifts.
  Data maps every project to the
  overlapping labels from its first title, latest title and first title or
  abstract. Reconcile the primary marker with the ledger. Supply a start
  date, number of days per half, marker names, primary key and ledger rule.
  UTC windows exclude the end date. Count only first releases. The alternate
  text definitions reclassify the same first-release cohort retrospectively.
  Different versions and overlapping windows are not independent samples.
- `regions` takes an activity code, unit and reference year. Each geography
  supplies four integer thousandths of a percentage point in Q2, Q3 order
  for the previous and reference years. A missing quarter is null. Each
  complete geography has one vote. The 0.1 point tolerance is descriptive.
- `series` reports a provider-defined unit and geography over three comparable
  months. Data maps the declared labels to three shares in basis points,
  with null for missing cells. Keep classifications and provider denominators
  separate. Never pass through a known break as a complete series.
- `paths` takes one assigned task pool, original size and disjoint exclusion
  counts. The [input layout](routes.py) uses one row per unique start and
  target after eligibility checks. Preserve the full comparison pool. For
  each row, supply the number of other targets at the same start, and how
  often their first human move matched this model move. The distance variant
  also fixes shortest distance. Compute the mean of task-level rates on the
  eligible subset. HTML and list positions are zero-based archived order.
  Exclude directly linked goals and report the exclusion count. Supply
  distance -1 when unknown. The list positions must reproduce agreement
  and other-goal counts. Inexact HTML may omit a candidate (-1) or include
  extra links. Its ranks are excluded. Check task uniqueness upstream.
  Repeated attempts use ordered pairs of distinct paths per task. The second
  sensitivity uses the first valid path per anonymized key. No identity
  data is needed. Repeats cannot establish a later chance to choose again
  after a goal change.
- `traffic` takes a project, month and task pool. Each row describes the
  published transitions among that start's candidate links, ties at the
  maximum and presence and top-match flags for the two earlier moves.
  `views` takes a project, article, access and agent classes and a half-open
  date window. Supply a date to daily integer count map. A missing requested
  day withholds that month's total and daily mean. These aggregates provide
  neither impressions nor a way to identify who initiated a visit.

### Reading the research panels

The original screen requires a positive share change in four samples
(all groups, common groups, excluding the largest, common excluding the
largest). In the last sample it also requires positive equal-group change,
more active groups, an increase after matching publication counts within
group and at least two newly active groups. Matched activity sums the
probabilities of at least one hit in a sample without replacement of the
smaller count in each pair. Ties for largest block that exclusion.
`candidates_across_specs` requires the original screen in all five title
windows and the two alternate text definitions at the main dates.

Additional diagnostics hold membership fixed across all windows, with
and without the largest group from the main window. For matched groups
the pooled change equals the sum of within-group changes weighted by mean
volume shares and volume-share changes weighted by mean within-group rates.
A reversal across samples or weights is reported independently of screening.
A screen cannot establish diffusion or a cause.

## Private editorial rehearsal

`watch.py DB trace REQUEST` compares two ordered releases in the ledger
without writing. The JSON request has `source`, `before`, `after` (revision
names) and a `question` with the same fields as the topics question above,
using **two** adjacent months. Supply the entire reviewed topic list. A
published share depends on its own pair of cells. Every retained share in
one product depends on every retained pair for that product. Compare
`recalculated`, `status_changed` and `basis_changed` separately. The flags
`displayed_value_changed` and `direction_changed` require observed results
on both sides and consistent definitions throughout the dependency set.
A hold or recovery alone changes status. The trace checks both snapshots and reuses
unchanged results within the run. It does not schedule incremental updates.

`watch.py DB rehearse JOURNAL EXPECTED` verifies the canonical JSON digest
of one private journal and replays it in memory. DB is an unused positional
argument here. Pin the digest separately from trusted inputs. The journal
and all CLI output are private. This synthetic example ends before review
so the simulated index must be empty.

```sh
(
  set -eu
  cd scripts/agent-watch
  d=$(mktemp -d)
  trap 'rm -rf -- "$d"' EXIT
  pin=$(python3 -B - "$d" <<'PY'
from pathlib import Path
import sys
from test_editorial import fixture, prepare
from editorial import Desk
from model import digest, encode
j = fixture()
prepare(Desk(j["roles"]), j)
(Path(sys.argv[1]) / "journal").write_text(encode(j), encoding="utf-8")
print(digest(j))
PY
  )
  python3 -B watch.py "$d/unused" rehearse "$d/journal" "$pin"
)
```

- Use distinct editor, reviewer and publisher labels. Each event has an
  `id`, a nondecreasing UTC `at`, an `op` and named `args`. Exact retries
  return the saved result. See [the fixtures](test_editorial.py) for shapes.
- `receive` groups documents by assigned issue. Submit complete reviewed
  slices in source order with URL, version, full checksum and a map from
  question IDs to result IDs. Omissions retire previous bindings. A
  conflict puts the issue on hold. `match` checks a News Watch observation
  against an explicitly shared receipt. An extract digest alone cannot
  establish that two files match. Use `check_source` for coverage gaps,
  delays and stops. These checks generate neither editions nor trends.
- Record fixture `terms` for each issue. A `propose` event binds each
  statement to its inputs and a revision attesting all of them. Spell out
  cross-issue dependencies. A new proposal needs a new `review` and
  `approve`. Preserve rejections. Test `cancel`, corrections and full
  withdrawal independently. Feed only publication-safe text to display
  fields. The rehearsal cannot detect sensitive text in those fields.
- [The response model](editions.py) projects allowlisted fields on local
  reads of `/index.json` and `/ISSUE/N.json` or `/ISSUE/N.html`. Unknown
  editions return 404. Held or withdrawn editions return 410. Reads use
  `no-store`. Corrected editions retain separately addressable historical
  revisions when permitted. A withdrawal closes that issue.

The operator supplies provenance, order, complete dependencies, rights
and decisions. This exercise does not authenticate people, check licenses,
discover missing sources or purge stored copies. No route is installed.

### New rehearsals with reviewed sources

Use a journal with `roles`, `sources` and `events` for new work. The older
two-field journal above retains its original URL-based replay semantics.
Do not transfer its simulated matches into a new journal as file evidence.
Pin the entire new journal, including the reviewed source register. Never
derive source identity by stripping a version from an incoming URL.

Each key in `sources` is a stable local source ID. Its entry names the owning
`issue`, a `kind` (`original`, `listing`, `normalized` or `analysis`) and a
nonempty ordered `releases` list. Each release has an exact `version` and
public HTTPS `url` without credentials, query or fragment. Keep the register
history and append new releases in provider order. A URL may stay fixed or
change between versions of one source. Review each new locator independently.

For `receive`, supply the editor, issue, source ID, version and URL using
the [example event fields](test_sources.py). The first `previous` is null.
Subsequent updates name the latest accepted analysis `receipt` for that
source. Exact retries can use the same event ID and original event.

- While reviewing an incoming correction, submit `complete: false`, empty
  `proofs` and null `size`, `checksum` and `formula`. This immediately holds
  readings with that source. Finish the same registered version. Failed or
  unregistered submissions create no new review state.
- A complete input includes byte length, SHA-256 of those bytes, a separate
  SHA-256 of the calculation specification and the complete question-to-result
  digest map. The `file_id` covers the source, locator, version, kind, length
  and bytes. A recalculation using the same bytes can change the analysis
  receipt. A file conflict for one version quarantines its source for the
  rehearsal. Resolve conflicts separately before trusting that source again.
- A claim's `source` and `revision` must match the pinned locator and version
  for every dependency. Supply separate claims for different locators. An
  optional `title` is visible to readers. Changing only dependency order
  or moving an unchanged claim to an equivalent locator cannot create a
  new edition. A text correction holds that article until fresh approval.
  After a rejected correction, `reaffirm` requires the exact prior claims,
  permissions and evidence plus separate review and approval. It creates
  a new numbered record. Withdrawal remains final.

For a News Watch match, run `watch.py DB witness SOURCE_ID DOCUMENT FILE SHA256`
on a locally selected original file. DB is unused. DOCUMENT is one News Watch
observation with its known version, publication date, observation ID, extract
digest, locator and fact. Use a trusted independent file checksum. Keep the
output private and supply it as `receipt` with `issue` and `document` in
`match`. Only a current original can match. A second observation of the
same extract and file is a duplicate. A match records shared evidence only.
It does not register a story, spend a screening budget or authorize release.

Run the following example from the repository root. All files and decisions
are synthetic. The last command returns a private replay with one match.

```sh
(
  set -eu
  cd scripts/agent-watch
  d=$(mktemp -d)
  trap 'rm -rf -- "$d"' EXIT
  sha=$(python3 -B - "$d" <<'PY'
from pathlib import Path
import sys
from model import encode
from test_sources import RAW, SHA, document
d = Path(sys.argv[1])
(d / "file").write_bytes(RAW)
(d / "doc").write_text(encode(document()), encoding="utf-8")
print(SHA)
PY
  )
  python3 -B watch.py "$d/unused" witness survey "$d/doc" "$d/file" "$sha" > "$d/receipt"
  pin=$(python3 -B - "$d" <<'PY'
from pathlib import Path
import json, sys
from model import digest, encode
from sources import SourceDesk
from test_sources import append, delivery, document, example
d = Path(sys.argv[1])
j = example()
desk = SourceDesk(j["roles"], j["sources"])
append(desk, j, "receive", **delivery())
outcome = append(desk, j, "match", issue="note", document=document(),
                 receipt=json.loads((d / "receipt").read_bytes()))
assert outcome == "shared_receipt"
(d / "journal").write_text(encode(j), encoding="utf-8")
print(digest(j))
PY
  )
  python3 -B watch.py "$d/unused" rehearse "$d/journal" "$pin"
)
```

### One reviewed monthly observation for both desks

Use `python3 -B scripts/agent-watch/watch.py DB bulletin PROFILE PIN ORIGINAL`
for a private projection. It reads the latest verified monthly slice for
one source and one original file. It emits JSON only. It cannot transfer
an event to a desk, spend a budget or publish. Use one reviewed profile
per source, release and primary comparison. Group supporting metrics into
that slice. The News Watch journal tracks a single latest extract per URL.

PROFILE is a JSON object. Supply PIN separately as the SHA-256 of the
canonical JSON bytes (`model.digest`) from review. Do not derive trust from
an incoming profile or from the proposed text. A reviewer must establish
the following before pinning the object.

- `source` and `issue` are local identifiers. `release_id` is the snapshot
  digest from the ledger. Its revision is the canonical file version.
  Use the reviewed stable `url` even when an identical download is found
  elsewhere. The adapter does not infer which publishers or aliases agree.
- `artifact` is the snapshot's original file key and `checksum` is the
  independently confirmed SHA-256 of those bytes. `published` is the
  documented release day (YYYY-MM-DD) after the last complete month.
  `publication_evidence` pins the external record confirming that day.
  A receipt time or the latest repository change cannot supply it.
- `question` has the six fields used by `assess`. `method` is the digest
  of the reviewed extraction and calculation rules, including secondary
  denominators. Check the original-to-slice conversion separately. The
  projection verifies the pins and evaluates the monthly pair. It does
  not parse an arbitrary supplier file or certify an editor's interpretation.

Pass only `document` to the private News Watch adapter. Preserve the
journal's poll identifiers. For a separate baseline use `observation_id`.
The optional `intent_ids` identify one first screening and one hold for
this extract. Persist the exact event including its time before retrying it.
A changed event with an existing ID is a conflict. Never turn a retry
into a new charge by issuing another ID. Unrelated manual events outside
this adapter remain the responsibility of the News Watch operator.

Use the emitted `sources` in the separately pinned Agent Watch journal.
For corrections keep older entries and append the new release. Supply
`arrival` with the editor and prior receipt to `receive`. Check the
returned News Watch document with `witness` and pass that receipt to
`match` before proposing an article. For a registered bulletin the
approved extract and calculation must both match. A draft retry returns
its existing ID. Resolve a pending draft before replacing its wording.
A withdrawal can supersede it and stays in effect during review.
Previously pinned journals keep their original file-level contract.
Avoid mixing those journals with a source registered for bulletins.

## Reading one reviewed issue in private

Use a separate, fresh SQLite file outside the checkout. From the scripts
directory a trusted local host can use the following sequence. Supply
`approved_pin` from a prior review of the exact output of `bulletin.prepare`.
Actor names are simulated roles, with no login, network or external authority.

```python
import intake

roles = {"first": "collector", "second": "collector",
         "reader": "reviewer", "curator": "publisher"}
intake.initialize(inbox, roles, [approved_pin])
item = intake.submit(inbox, "first", bulletin)
intake.submit(inbox, "second", bulletin)  # identical, returns duplicate
intake.review(inbox, "reader", item["slot"], approved_pin, "accept")
```

Two processes sharing that file serialize writes. Only one approved
digest can occupy a source/revision/question slot. A conflicting extract
or reassignment requires separate investigation. Review or reject the
exact slot and pin. Withdrawal by the publisher closes eligibility.
`intake.inspect` is private. Recheck the current verdict before using any
intent keys. This rehearsal provides no downstream transaction or
distributed deduplication across workspaces.

Independently supply a reviewed JSON object with keys `bundle` and
`journal`. The latter is the latest editorial journal for the issue.
The bundle contains the exact `bulletin`, normalized `packet`, approved
`edition_sha` and a curated `context` as shown in `test_catalog.py`.
The context pins a methods node in the local News Watch graph and declares
the topic count, source and definition links, attribution, sample scope
and optional supporting metric labels. Keep the expected `model.digest`
of this complete JSON object independently. A caller who controls the file
and pin can replay old approvals. The host must enforce freshness.

Run `python3 -B watch.py INBOX preview SPEC EXPECTED /agent-watch.json`
for a local response envelope. The HTML paths are `/agent-watch` and
its `/article`, `/evidence` and `/news` subpaths. Append `.json` for
each data view. Use `--method HEAD` for metadata. No routes are installed.
The reader checks approval, the matching source and calculation, rights
and the edition at read time. Unavailable issues return 410. Invalid
inputs fail validation. A downloaded snapshot cannot be recalled.

All topic comparisons use two complete monthly sets. Share values in
basis points use 100 units per percentage point. Rebased shares use the
full displayed total, even during search. The rounding check only varies
the displayed inputs. Context describes methodology and makes no causal
claim. `reading_room.render(pages)` creates a standalone private snapshot.
For local UI tests only, `node preview-shell.cjs NEW_FILE` uses the
checkout's web planning dependencies to render Explore, styles and the
News Watch graph in memory. Supply the result to `reading_room.explore`
and `catalog.response` as a fixture outside the checkout.

## Shared current reading and corrections

For local release rehearsals, keep the standalone preview command for
replaying old fixtures. Give readers only the coordinator-backed
`python3 -B watch.py COORDINATOR latest ISSUE /agent-watch.json`
interface. It serves the same four paths and methods without accepting a
journal from the reader. Both commands run locally and return a response
envelope. Neither changes a live route, source, scheduler or account.

Start from independently approved bulletin pins and one or more fresh
intake files as above. Enroll the offices once. The host owns those paths,
the canonical office identities, current source register and reviewer
decisions. An example for one local rehearsal follows.

```python
import channel
import coordinator

coordinator.initialize(path, {"east": east_inbox, "west": west_inbox})
coordinator.activate(path, reviewed_item, approved_pin, anchor=reviewed_node_id)
head = channel.advance(path, reviewed_spec, spec_pin, graph)
coordinator.enqueue(path, "east", reviewed_item, first_delivery_utc)
result = channel.compare(path, issue, head, next_packet, next_pin, next_month)
head = result["checkpoint"]
```

- Use a separate issue per two-month comparison. A candidate is an independently
  normalized slice with those months and optionally the next month. All prior
  inputs count, including other topics in the denominator and the supporting
  series. The successor must advance sequence and revision. A ready next pair
  still requires a separate editorial decision. A next-only gap keeps the old
  issue readable.
- An altered historical input pauses all current HTML, JSON and pending
  handoffs for the issue. A later release may replace an incomplete candidate
  while that pause stays in force. Check `reading_held` separately from
  `next.status`. Use the reviewed candidate's metadata and only its normalized
  historical rows to rebuild a corrected bulletin. Register and activate
  the new approved bulletin with the previous bulletin pin. Append the new
  source release and events to the existing editorial journal. Advance the
  corrected spec with the new independent pin and the last checkpoint.
  A text-only correction cannot clear an input change.
- For editorial proposals, rights changes and decisions, call
  `channel.advance(path, spec, pin, graph, previous=head)` with each new
  reviewed journal prefix, retaining the returned checkpoint. The checkpoint
  covers the materialized reading and most recent comparison receipt.
  No older or forked journal can replace it. A review hold or unavailable
  authority returns 503. An approved withdrawal is terminal and returns 410.
  Neither returns the previous content. A local press copy cannot be recalled.
- An intake must be accepted, and rejection or withdrawal at any enrolled
  intake vetoes that pin. Queueing a simulated pair requires an independently
  reviewed anchor and a UTC timestamp with milliseconds. The first write
  freezes event IDs, timestamp and body. Read `coordinator.pending(path, issue)`
  just before use. Acknowledge the exact packet digest only after verifying
  both events in the same downstream journal. A crash before acknowledgment
  can resend the events. The receiver must deduplicate them by ID.
- One trusted local SQLite authority serializes these operations. Individual
  intake snapshots are separate reads. No cross-host transaction, authenticated
  sender, guaranteed downstream delivery or rollback protection against a
  restored database is implied. Older downloads, open tabs and manual News
  Watch actions remain outside immediate recall. Connected previews recheck
  their edition on return to the tab. Host enrollment and local access controls
  remain separate from the editorial checks.

## A shared observation for HTML and JSON

The local coordinator can expose one selected comparison without copying
the private reading desk. A host opts in when preparing the initial reviewed
spec for an issue. Without that selection the four private views still work,
and the new paths return 404. This feature registers no public route.

In the reviewed bundle, set `context.observation` to an object with exactly
these fields. Use the source-audited CSV selection and independently checked
description before pinning the spec.

- `id` matches the bulletin's observation ID. `analysis_sha256` matches the
  analysis in its registered source release. A replacement source needs its
  own matching descriptor.
- `file` identifies the packet artifact matching the original file digest.
  `selector` describes how to find the rows. `records` holds the two CSV
  data record numbers in month order, starting at one after the header.
- `excludes`, `sampling`, `limits` and `recheck` are reader-facing text.
  Check them, the row locations, attribution and source URLs during host
  review. The local reader validates pins and structure. It cannot verify
  the prose or reparse a remote CSV.

Read `/agent-watch/observation` or `/agent-watch/observation.json` with the
same `watch.py COORDINATOR latest ISSUE PATH` command as above. The HTML
alternate points to `/agent-watch/observations/{id}/{record_sha256}.json`.
Remove the last extension for that exact HTML. The reading digest covers
the sorted compact UTF-8 object encoded by `model.encode`, excluding the
digest itself. It includes the source, measurement conditions, analysis and
editorial edition. Both ratios use the full pre-filter totals. Recompute
from integer basis points before rounding for display.

A pin is a condition on the current reading. Unknown and superseded pins
never fall through to the new edition. Holds and withdrawals suppress both
representations through the same checkpoint. A gap confined to the following
month leaves the old pair and digest intact. Treat downloaded copies as
frozen. The local simulation flags confer no publication authority. Keep
private notes, the source baseline, drafts and simulated decisions outside
this projection and outside the repository.

## Reopen a selection in the private reader

Run `python3 -B scripts/agent-watch/build_reader.py INPUT NEW_DIRECTORY`
from the repository root. Use the extracted stage 21 QA folder as INPUT and
a new path in an existing private directory. The builder checks the exact
overview, observation HTML and observation JSON before writing the reader.
It applies the navigation and table controls to that reviewed template only.
A new template needs a separate review of the pins and integration points.
No copy of the private data or generated HTML belongs in this directory.

Open `Augnes-Agent-Watch-22.html` with both companion files in the same
folder. Choose a language, view and conditions. Use the slider or click the
chart to select a point. Hovering only previews a value. Payment dates refer
to collection. A full preceding UTC day is shown only after the cutoff change.
Quarterly comparisons have a region selector. The table and chart highlight
the same region. Source buttons focus the corresponding citation heading.

Copy link records the edition, language and controls for the current view
in the URL fragment. It omits search text, clipboard history and other
views. If the browser denies writing, copy the selected address manually.
A file URL contains a local path. Keep it private. On another device, use
the same files and append the part starting at # to the new reader address.
A bare legacy view link still opens the view without a saved selection.
Invalid conditions and links to another edition show a recovery message.
The edition label identifies the pinned template. It does not verify files
after extraction or update a downloaded copy when a reading changes.

Run `node --test scripts/agent-watch/test-view-links.cjs` for synthetic
round trips and invalid links. The private QA package carries the browser
checks for the actual edition. The News Watch navigation link opens its
existing index. This reader creates no news relationship or service route.

## Follow one reviewed method reference

This private workflow connects the customer support reading to research
record `c8` in a read-only copy of News Watch. The direct API sample counts
request and response pairs and excludes Claude Code. The study measures
elapsed time per Claude Code turn. This helps explain what the share cannot
measure. Both denominators use one file. Visiting the study adds one method
reference and zero independent confirmations. Graph nodes and edges retain
their original identifiers and counts.

Run the following from the repository root with a private working directory
outside the checkout. INPUT is the extracted stage 22 QA folder. OUTPUT is
a new directory. Keep the review file and output private.

```sh
python3 -B scripts/agent-watch/build_context.py INPUT REVIEW EXPECTED OUTPUT
```

REVIEW is one host-supplied JSON decision. EXPECTED is the separately
reviewed `model.digest` of that object. A caller with control of both can
replace the decision. These checks provide no authentication or authority
to publish. The test in `test_relations.py` gives the field structure.

- Use schema `augnes.agent-watch.method-review.v1`, status `reviewed`,
  kind `method_context`, the review date and a short explanation in Korean
  and English. The two descriptions must explain the difference in units.
- Bind the reading ID, analysis, edition, record, original file and CSV
  record numbers with `relations.reading_pin`. The news end names the exact
  node ID, its `model.digest`, the publisher URL and passage locator. Check
  the passage separately. The builder does not fetch the publisher's page.
- The builder checks the stage 22 input set, archive and graph templates.
  A different input set requires a reviewed build. On recognized inputs a
  missing match, unreviewed decision or different relation type yields
  readers without the cross-link. No proposal or draft is submitted.

In `Augnes-Agent-Watch-23.html` open customer support from the API table
or the analysis note. Follow the method reference from the detail or the
evidence page. In `Augnes-News-Watch-23.html#c8` the link returns to the
same edition, language, basis, sort and detail. Opening the bare news
record starts in English with the full sample. The archive itself uses
its original English interface. Return addresses accept only local view
fields. The reader omits search text. Keep the HTML files and observation
JSON together. Copies do not receive corrections, holds or withdrawals.

For a coordinator reading already admitted with `context.observation`,
a changed, missing or duplicated method node hides news links and returns
503 with `context_hold` on the two news paths. The original observation
and its analysis stay available under their existing pins. A corrected
measurement or a changed denominator still pauses the affected reading.
Withdrawal takes precedence. Initial admission, replacement and legacy
previews retain their existing checks. A changed node needs its own review.
A newly reviewed relation can be evaluated against the same reading with
`relations.resolve`. It does not rewrite the coordinator's sealed metadata.

## Discover and cite a private reading

Use the same trusted coordinator and issue for all reads. The host must
already have selected an observation as described above. The paths below
exist only in the local response model. This adds no entry to the website.
For example, start with the issue and an exact topic label or topic ID.
Save the citation in a fresh private directory outside the checkout.

```sh
python3 -B watch.py "$db" cite "$issue" "$topic" > "$out/citation.json"
python3 -B watch.py "$db" check-citation "$issue" "$out/citation.json"
python3 -B watch.py "$db" poll-citation "$issue" "$out/citation.json"
```

The programmatic equivalents are `discover.find(get, entry, topic)`,
`discover.verify(get, citation)` and `discover.poll(get, citation)`. Supply
a local GET function bound to `channel.response` for that issue. Each call
reads the current checkpoint. Keep the saved citation and the host binding
trusted. Hashes detect inconsistency and do not authenticate the host.

- Start at `/public-entry.json` or pass `--entry /agent-watch` to follow the
  HTML alternate. The private `/agent-watch.json` preview adds a `discovery`
  section for the selected observation. Follow its advertised locator
  under `/agent-watch/observations/{id}.json` to the exact record at
  `/agent-watch/editions/{record_sha256}.json`. This is an alias of the
  earlier fixed JSON path. The record hash also covers the editorial seal.
  A stale directory or an ambiguous match fails discovery.
- Check a saved citation by following only its fixed link. An unavailable
  edition never redirects to a successor. A new edition makes the old URL
  return 404. Source and editorial holds return 503. An approved editorial
  withdrawal returns 410. Recheck before use. A downloaded file stays frozen.
- Poll the advertised `changes.json` and check the reading's `state`,
  `replaced` and the separate `next` readiness. A stable `change_id` lets a
  client skip repeat notices. The response describes the latest comparison
  against the approved months. A later candidate replaces this summary.
  A client that missed a hold can detect a replaced record but cannot recover
  all intervening causes. After replacement, discover the successor separately.
- A complete requested successor produces `new_period`. Absent, missing or
  withheld cells produce `missing`. A missing next month leaves the approved
  pair readable. A historical `correction`, a past gap or a changed comparison
  pool suspends the affected reading, including changes to denominator peers.
  A source hold returns only change classes, months and scopes through this
  notice. A pending editorial action or an intake veto withholds that summary.
  Only an explicit approved withdrawal emits a terminal `withdrawn` notice.
  A successful notice response does not itself make an edition usable.
  Receipts from older code report `unclassified` until compared again.
- Follow `relations.json` separately. The trusted host can supply `review`
  and `review_pin` to `channel.response` for the c8 relation described above.
  Without that separate decision the list is empty. A missing or mismatched
  reference triggers a method recheck without altering the measurement.
  The CLI has no method approval input. A reviewed method contributes zero
  independent confirmations. For offline reproduction only,
  `reading_index.frozen` builds discovery documents from a separately pinned
  observation. Such copies have no live change detection.
  In frozen copies and local collections, `changes.json` includes a
  `coverage` object with `origin = "Augnes"`, `scope = "frozen_snapshot"`
  and `provider_history = "unknown"`. Empty events only describe the
  local copy. Check the source separately for upstream revisions. Older
  copies without coverage cannot establish source history either.
  Coverage participates in the change ID. It leaves the observation
  and its saved citation intact.

## Replay a collection of reviewed sources

Use `multi_source.py` to check several small, frozen inputs in one private
directory. Each input has its own selection, evidence, terms and change
address. This offline projection has no network client or scheduler. The
existing monthly ledger and coordinator remain the owners of intake
history, source approval, corrections and withdrawal. Recheck access and
the source release before preparing another collection. Never infer live
availability from a frozen copy.

Pass three operator-selected locations followed by explicit local paths.
The cache must be an existing private directory outside the checkout.
For example, a host reviewing just these two series could run

```sh
python3 -B multi_source.py "$cache" "$reviews" "$pins" \
  --input "signals_kr=$kr" --input "wiki_ko=$views"
```

The reviews file is a JSON map keyed by source kind. The separate, trusted
pins file maps each expected kind to the SHA-256 of its reviewed entry
using `model.encode`. Do not accept a pin from a supplier or derive one
from an unreviewed delivery. A review is specific to the intended private
use. The operator checks upstream files, access limits, permitted processing,
required notices, content, dates and transformation before pinning it.
A matching hash cannot establish those facts.

| Kind | Reviewed local input | Interpretation |
| --- | --- | --- |
| `api_support` | Existing selected v1 observation JSON, plus the approved `record_sha256` | Preserve the original months, both denominators, source row references and exact citation. |
| `signals_kr` | Korean work-message IWA extract, including quarter, country, activity and share | Select the customer inquiry code in two successive quarters. Convert fractions to percent before display. |
| `x402` | Joined daily extract with the settlement count and optional listing cells | Use the two transfer counts independently of listings. Only collection dates after the short 2026-11-21 transition represent full previous UTC days. |
| `wiki_ko` | Timestamp and pageview extract for the Korean Wikipedia article 번역 | Preserve daily UTC counts in the all-access user category. Verify the article and filters against the original request before approving the extract. |

- Each entry has `kind`, `scope` set to `private_replay`, upstream `original`
  HTTPS URL, `revision`, `sha256` and `bytes`, logical extract `file` and
  `extract_sha256`. CSV entries also have a positive `edition` and two
  ISO dates in `periods` for quarter starts or measured days. See
  [the extractors](series_extract.py) for exact column order and
  [the tests](test_multi_source.py) for synthetic review examples.
- The `terms` object holds `license`, `license_url`, `terms_url`,
  `attribution`, `changes`, `access` and `checked_on`. Keep contributor
  and taxonomy credit, a link to the original, the applicable license
  and a description of modifications with each reading. Revisit the
  review when conditions or the source definition change.
- A collection reads up to 8 MiB per selected local extract and never
  follows paths from a review. It validates current input even on a repeat.
  Identical records reuse their immutable local copy. Missing input, a
  different review, conflicting bytes or a damaged saved copy omit that
  source from the current view. Existing files are neither served in its
  place nor overwritten. An interrupted run can be repeated with all inputs.
  Exit 2 indicates partial or unavailable coverage. Invalid command input or
  an unresolved `--topic` exits 1. Keep standard output private.
- Read `documents` through `multi_source.response` and the existing
  `discover` client, or select one citation via `--topic`. The v2 record
  uses `periods` and explicit sample frequency, value and delta units.
  The numbered rows refer to the extract, with its own digest. Upstream
  file size and hash are reviewed metadata. The host may separately supply
  the existing c8 graph and review to `collect` for the monthly reading.
  A collection snapshot has no historical event stream or publication grant.

### Read the same snapshot offline

Use `--bundle NEW.zip` in place of `--topic` with the same cache, reviews,
pins and local inputs. The command creates a new private archive and refuses
to overwrite an existing file. Exit 2 still writes an archive with only the
available sources. An earlier archive cannot tell you what is available now.

Extract the archive together and start at `index.html` or `index.ko.html`.
Each detail page has a relative alternate link to its exact JSON record.
Keep the whole HTML address when sharing a comparison inside the review.
The monthly record contains both ratios. Its `.pool` view selects the
published-topic denominator. The language switch keeps the selected basis.

For program access, provide a local GET function rooted at the extracted
archive to `discover.find`. Start at `/index.html`, `/index.ko.html` or
`/public-entry.json`. These paths belong to private replay only. Never mount
the archive over the public application. The snapshot cannot report later
corrections or withdrawals. Recheck the source before reuse.

The separate journal-backed desk can revalidate a saved address. After an
approved correction, an unavailable fixed HTML address returns 404 with a
link to open the current observation separately. The fixed JSON response
remains an empty 404. A review hold returns 503 and withdrawal returns 410.

## Separate recipient reader for customer support

The recipient Worker supports an optional two-month reading for global
first-party API customer support in September and October 2026 and an
opt-in monthly series for that same topic. It has no connection to
the private archive or database. Both host bindings are absent by default.
No deployment configuration is supplied. A local fixture can exercise the
reader with `node --test scripts/test-agent-watch-public.mjs` from the root.

For source review run `python3 -B scripts/agent-watch/public_support.py PATH`
on the preserved stage 04 `economic_selected.csv`. The compiler checks those
exact bytes and the two complete 20-topic groups. It emits only the original
revision and SHA-256, two pairs of integer basis points and a list of earlier
public editions. The original file digest comes from the reviewed upstream
manifest. The compiler does not fetch the original file or authorize release.

The host may supply the single compact line without its trailing newline as
`AGENT_WATCH_SUPPORT`. An independent release decision must bind the reviewed
line in `AGENT_WATCH_REVIEW`. The format is `sha256:` followed by the lower-case
hex digest of UTF-8 `augnes.agent-watch.support.v1`, one LF and the exact line.
The digest identifies the release. It does not grant publication authority.
A mismatch or partial configuration withholds figures. Use `hold` during
review and retain `withdrawn` for a final withdrawal even after removing the
data. Keep withdrawal and approval decisions in the host's durable record.
Never restore earlier bindings over a withdrawal.

For a reviewed correction to the same comparison, preserve all earlier
public edition hex digests in `supersedes` and review the new descriptor
together with that history. The initial compiler emits an empty list.
The offline review below supports later deliveries with the same data
contract. A changed population, method or formula needs separate work.
A later reporting period is a different comparison. This reader has no
scheduler or independent provider history.

Start at Explore or follow `agent_watch.json` from `/public-entry.json`.
Choose `bases.sample` or `bases.topics`, then keep the returned citation.
Before reuse read `citation.check_json` and require HTTP 200, state
`current`, `reusable: true`, the saved edition and the selected basis.
Confirm the fixed JSON still matches. A corrected check explicitly directs
readers to a separate reading. Its old fixed URL returns 404 without
figures. An unknown edition also returns 404 but makes no correction claim.
Review returns 503 and withdrawal returns 410. A failed check cannot
authorize reuse. The check covers only the host's reviewed editions.

## Reviewing a subsequent Economic Index delivery

Use the private host module `support_review.py` for this one comparison.
The host controls the files and authenticates distinct agent, reviewer and
owner identities. Role strings in this local API are assignments, never
credentials. The host supplies the trusted revision and manifest digest
independently of the agent, verifies data rights and meaning, and keeps
the latest journal checkpoint separately to detect restores. Never expose
the journal, Python access or arbitrary file paths through the Worker.

Bootstrap a new private SQLite file with
`initialize(path, selection, approved_edition, agent=..., reviewer=..., owner=...)`.
Use the original selection and the reviewed 64-character edition. Retain
the returned checkpoint. The host can offer these read-only operations
from the repository root with the corresponding paths and pins substituted.

```text
python3 -B scripts/agent-watch/support_review.py JOURNAL status
python3 -B scripts/agent-watch/support_review.py JOURNAL preview MANIFEST SHA256 REVISION
python3 -B scripts/agent-watch/support_review.py JOURNAL preview MANIFEST SHA256 REVISION --csv CSV
```

- `unchanged` compares the API digest, row count, coverage, version,
  methodology and guide against the last receipt. It does not lift a hold.
  `needs_csv` requests the complete local 1p_api.csv from this delivery.
  Only a verified file produces a proposal. No source URL is fetched.
- Compare both months against the last approval. Retain all peers, including
  offsetting changes. Missing rows never become zeros. Record later months
  separately relative to the previous delivery. A new period alone keeps
  the saved edition and needs a different comparison to become citable.
- `submit(path, agent, checkpoint, proposal_id, manifest, manifest_sha, revision, csv_path)`
  reconstructs the proposal and appends one receipt under a write lock.
  Submit only host-selected inputs. Keep the new checkpoint after each
  successful write. The report describes the pre-submit state and the
  effect on both citations. The journal status is authoritative for review.
- Historical changes or a changed guide suspend both readings. The reviewer
  checks the source, guide, calculation and proposed edition. A missing or
  redefined topic, changed method, invalid total or overlong history blocks
  approval. Resolve the input or contract first. Use
  `review(path, reviewer, checkpoint, proposal_id, accept=True)` or decline
  with `accept=False`. Both leave the figures withheld.
- Only `approve(path, owner, reviewed_checkpoint, expected_edition)` can
  adopt the independently reviewed candidate. A replacement appends the
  predecessor to the entire citation history and includes ordered
  `source` fields `release` and `version` for credit and revision-specific
  links. A verified restoration can resume the old edition after review.
- Parsing failures and stale or conflicting inputs do not write. For a
  credible incompatible delivery, call `pause(path, owner, checkpoint)`
  and require a fresh full comparison. Use `withdraw(path, owner, checkpoint)`
  for final withdrawal. No later proposal can reopen that journal.

`bindings(path, trusted_checkpoint)` provides only the approved descriptor
and digest or a withholding instruction. The host must apply the current
pair together under separate authority, propagate holds and withdrawals
promptly, and withhold on missing or conflicting checkpoints. A journal
write alone changes no running Worker. The module provides no scheduler,
authentication service, deployment or publication mechanism.

## Monthly comparisons for the same topic

The optional series uses the same two bindings, with a different envelope
and an independent host approval. When configured, the root reading shows
the latest approved comparison. The selected pair, its source and basis
are the scope of a citation. A line chart and the list of periods provide
live navigation. The first observed month has no previous comparison.

- Choose the ending month on the chart or use Previous, Next or All periods.
  The chart displays up to seven months around the selection. The full
  period list includes older comparisons and identifies reviews in progress.
  The chart starts at zero and keeps one scale per basis across windows.
  An unavailable comparison has no connecting line or active link.
- Use `/agent-watch/customer-support/m/2026-06` for May and June. Append
  `/topics` for the published-topic denominator. Both routes accept `.ko`
  or `.json`. Month links lead to fixed editions and retain the language
  and basis. The HTML around an unchanged citation can show newer months.
- The live JSON at the root and month routes adds `timeline`. Use a point's
  `links.json` and `change_pp` only when present. A point can be visible
  through the next approved comparison while the preceding one is on hold.
  Never derive an unavailable change by subtracting endpoints. A point with
  no approved comparison has a null percentage.
- Save the fixed JSON and the citation's check URL. The fixed JSON omits the
  changing timeline. The September–October identifier and fixed response
  stay compatible with the original projection. A recognized check's
  `current.json` points to the same ending month even after later months
  appear. A correction requires a fresh citation.

### Host opt-in and delivery review

Use `support_series.py` only for a new journal starting from the approved
original edition. A previous pause, correction history or withdrawal must
be retained. This initializer cannot migrate those journals. Keep the
single-comparison path in use in that situation. Never bootstrap over a
later decision.

1. Verify the pinned selection from April through October 2026. Review
   `initial_edition(selection)` independently for all six adjacent pairs.
   Call `initialize(path, selection, original_edition, approved_series,
   agent=..., reviewer=..., owner=...)` with both accepted pins.
2. Use the same host operations, roles, independent checkpoint and input
   verification described above, imported from `support_series`. Supply
   the full delivery starting in April. The proposal identifies added,
   affected and held comparisons by ending month. Their pins are independent.
   A shared input change holds both neighbors. Unrelated readings remain
   available. A changed guide requires review across the series. A changed
   method, missing coverage, unsupported total or topic redefinition blocks
   acceptance. A decline leaves existing holds in place.
3. A new month becomes visible only after review and owner approval of the
   complete candidate digest. Apply one consistent set to prevent conflicting
   values for a shared month. A withdrawal covers the entire series.

The compact ASCII projection is an object with one ordered `series` array.
Only September–October uses the original descriptor format. Other entries
include ordered `source` and `months` fields. Held entries contain only
`months` and `hold` with their recognized pins. The collection digest uses
UTF-8 `augnes.agent-watch.series.v1`, one LF and the exact compact line.
Each reading retains the original support digest domain. Never shorten a
predecessor list. Limits are 120 months, 4096 bytes per entry and 65536
bytes per envelope. These are local validation limits. Deployment capacity
and authorization must be established separately.

## Comparing the 20 published topics

The optional comparison view uses the same reviewed first-party API
sample, period and denominator for all topics. Changes describe shares.
Request counts, the identity of requesters and successful outcomes remain
unknown. The labels for navigation are abbreviated. The detail and source
selector carry the original supplier label and UUID.

- With topic access enabled, follow `agent_watch` on the public entry or
  Explore to `/agent-watch/compare`. Search for a topic and an optional
  month in English or Korean. Open a row to read its history, cite the
  selected pair and check for corrections. The return link selects the
  corresponding topic on the comparison page. Browser back also restores
  the filter URL.
- Use `/agent-watch/compare/m/2026-10/topics/reversals.ko` for September
  to October with the published-topic denominator and a Korean display.
  Omit `/topics` for the full sample. Optional filters are `/up`, `/down`,
  `/flat` and `/reversals`. They survive month and denominator changes.
  A reversal requires two opposing nonzero directions. Counts and bar
  scale refer to the full period even on a filtered page.
- Request `.json` for live comparisons. The response lists available
  periods, denominator and filter links, counts, and the selected rows
  ordered by absolute percentage-point change. Use `direction` and
  `other_direction` for signs before rounding. A displayed change can
  round to zero. Follow each row's `links.json` for its fixed reading.
  The comparison page is live and is not itself a fixed citation.
- The original customer support URLs, schema and identifiers stay in use.
  Other topics follow the same URL structure under their respective slugs.
  They use `augnes.agent-watch.topic-reading.v1` and `sample.topic_bp`.
  Their identifiers hash the UTF-8 domain `augnes.agent-watch.topic.v1`,
  UUID and source pair digest, joined by LF. A replacement of a source
  pair under review affects all 20 topics for that period, including
  those whose own values did not change. Recheck before reusing a citation.

### Separate host approval

An existing series alone leaves the topic comparison off. Use the trusted
checkpoint and the approved inputs from the same series journal. Review
the full source selection and its projected shares independently. Compare
the resulting digest with `support_series.topic_edition(path, checkpoint)`.
Supply the independently approved digest to
`topic_bindings(path, checkpoint, approved_topics)`. Replace the complete
set of bindings atomically. Never copy a digest straight from a candidate
into an authorization. The original `bindings` function still produces
only the support view.

The extra binding `AGENT_WATCH_TOPICS` contains compact ASCII JSON in the
order `series` (the filtered series digest), `ids` (20 sorted UUIDs) and
`pairs` (two integer basis-point vectors per period, or null for a hold).
`AGENT_WATCH_TOPICS_REVIEW` contains `sha256:` followed by the SHA-256 of
`augnes.agent-watch.topics.v1`, LF and the exact JSON. The reader rejects
an inconsistent roster, customer share, total, adjacent vector or hold.
A changed projection needs separate authorization. A stale topic grant
pauses all extra topics while the new filtered series still governs the
support reading. With a reviewed filtered projection, unaffected periods
remain available. Withdrawal supersedes both views. The feature adds no
scheduler, publication or authentication mechanism.

## Trends and ranks

With the same reviewed topic bindings, follow the comparison's `trends`
links or read `/agent-watch/trends.json`. This live entry chooses the
latest available end month and the longest reviewed span ending there.
Use `/agent-watch/trends[/SLUG]/m/YYYY-MM/6m[/topics][/rank]` for a
specific interval. The span can be `1m`, `3m` or `6m` and counts monthly
steps, so six months needs seven observations. Append `.ko` for Korean
or `.json` for structured data. Explicit dates do not fall back. Missing
history returns 404. Any held step blocks its whole interval (503).
Withdrawal supersedes all windows (410).

Rows sort by absolute share change, or by absolute rank movement with
share change breaking ties for `/rank`. Rank is 1 plus the number of
larger shares. Positive movement means a rise in rank. Each compact
chart has its own scale. A steady direction requires at least two
strict steps. Only an interior reversal is a turn. A rise of at least
0.50 percentage points followed by a loss of at least half that rise
is flagged as a spike. These are descriptive rules applied before display
rounding. They do not measure traffic volume or statistical significance.

Read a row's detail and follow each adjacent pair in `evidence` for the
fixed edition and its correction check. The whole window is a live
projection. Its `context` groups dated News Watch archive entries by
month, including empty months. Temporal overlap carries no topical or
causal claim and creates no graph edges or write capability.

## Comparing product samples

For the retained October 2026 release, the optional
`/agent-watch/sources.json` projects changes in the shares of the same
20 global request topics in the first-party API (excluding Claude Code),
Claude Code and Claude.ai. Read the definition for each product. A pair
of API messages, a sampled session window and a conversation are different
units. Only compare the sign of the start-to-end movement within each
product. These three samples have one provider.

Follow `source_comparison` from discovery or a trend view. Dated links
use `/agent-watch/sources[/SLUG]/m/YYYY-MM/6m[/topics][/rank][/split]`
with the same lengths, languages and basis as the API trends. The order
is based on the API. Select `/aligned` for three strict rises or three
strict falls, `/split` for both signs, or `/flat` for the remaining complete
rows with at least one tie. Omit this suffix for all topics. The response
classifies before display rounding. With a missing peer it returns
`incomplete`, suppresses three-way counts and still shows available
observations. If the chosen topic leaves the filter, the return link
opens the full list at that topic.

The `breaks` field names the first observation after each disconnected
segment. Claude Code has only partial April coverage. From August some
background calls are excluded from the API sample. In September Claude
Code changed its treatment of sessions crossing midnight. Changes across
these breaks describe the published endpoints only. For citations the
API detail links to each fixed pair and its check. Additional product
samples have release and projection digests, source locators and credits.
The comparison itself is a live reading.

The optional Korea section matches O*NET activity 4.A.4.a.8.I03, not a
global request category. It preserves April–September Claude.ai monthly
shares and the second and third quarters of OpenAI Signals v3.0 work
messages on personal plans. This context has its own dates and
denominators. Do not average the months, subtract across providers or
include these values in the direction filter.

### Additional approvals

The host calls `source_projection.source_editions` on reviewed topic
bindings and pinned local extracts. Review each proposed edition and its
source terms separately. Pass only independently approved bare digests
under `code`, `chat` and `korea` to `source_bindings`. A caller must not
use the candidate output as automatic approval. This produces optional
`AGENT_WATCH_CODE`, `AGENT_WATCH_CHAT` and `AGENT_WATCH_KOREA` bindings
and their corresponding `_REVIEW` fields. Replace the whole approved
set atomically. No new binding is required for existing API views.

Each grant covers the compact ordered JSON fields `topics`, `source`
and `values`, with SHA-256 over `augnes.agent-watch.source.v1`, LF and
the JSON. The two global arrays store basis points in month and roster
order. Korea stores monthly basis points and quarterly thousandths of
a percent separately. Reviewed input identities, projection identities
and host approval must all agree. A new release or corrected API series
requires a new review and updated identity checks. `hold` and
`withdrawn` suppress a projection. API withdrawal takes precedence.
This integration neither fetches upstream data nor authorizes publication.

## Monthly highlights

Follow `agent_watch.highlights` from public entry, or search Explore for
`highlights` or `주목할 변화`. The dated route is
`/agent-watch/highlights/m/YYYY-MM[/topics][/reversed]`. Use the default
English page, append `.ko` for Korean or `.json` for structured results.
Without the dated portion, the root opens the latest reviewed release.
A month here is the end of two adjacent one-month comparisons. With the
April–October 2026 projections, June through October are eligible.

Both adjacent API comparisons and both global peer approvals are required.
An unavailable input closes the highlights and removes discovery links.
The existing comparison still handles missing peers individually. Korean
activity measures have no effect on this view. There are no new grants,
subscriptions or upstream requests.

For each global topic, evaluate both denominators before rounding. The
default list includes each topic matching at least one rule once. The
filters overlap.

- `/aligned` selects three strict rises or three strict falls in the last step.
- `/reversed` selects at least one product with opposite signs in successive
  steps. A flat step never qualifies.
- `/widening` selects an increase in the number of opposite-sign pairs.
  This count is the number of rising products times the number falling.
  The calculation never subtracts one product's level from another's.
- `/sensitive` shows when the other denominator changes alignment, including
  polarity, the reversing products or the widening decision. This may
  include topics picked only on the other basis. `changed` separately
  identifies all products whose direction changes in either step.

Named topics appear first. Sort by matching rule count, then prefer rows
without sampling flags and then those without denominator sensitivity.
Use absolute current API change and topic ID for remaining ties.
`examples` offers distinct named shortcuts in rule order, preferring
uninterrupted evidence for that rule and lower denominator sensitivity.
For reversals prefer more reversing products before breaking ties by list
position. These are discovery aids, with no tests of statistical significance.

`breaks` identifies affected monthly steps. `sampling_flags` marks alignment
when the current step crosses a break, reversal when a reversing product
crosses a break, and widening when either step does. The month links
`previous` and `current` resolve to the corresponding product details.
Follow those links for provenance and API citation checks. Only expanded
topic IDs are retained for this view in browser history. On return, the
recipient reads the observations and review state again.

## Following monthly highlights

Use `/agent-watch/followups.json` or select an end month and filter, for
example `/agent-watch/followups/m/2026-10/topics/brief.json`. Omit the
suffix for English HTML or use `.ko` for Korean. With no `/topics` the
denominator is each product's own full sample. These links also appear
in public discovery and monthly highlights. They require both global peer
reviews and every monthly API comparison through the chosen month. No
additional network request, new review or stored watchlist is required.

The timeline starts in April 2026. June is the baseline for two-step
highlights. For each topic, `history` lists the events from June through
the selected month. An alignment includes its sign, a reversal includes
the product and new sign, and a widening split means more opposing
product pairs. The summary counts **events** from the previous list,
even if the topic left this month's list. Filter counts use **topics**
and can overlap. A filtered response retains the full summary.

- `/new` finds an event absent from all earlier lists in this window.
  A returning event missed at least one list. June has no firsts.
- `/follow` includes every previous pick. A reversal holds if its new
  sign continues. Alignment holds if the common direction continues.
  A split holds if the number of opposing pairs stays level or increases.
  A sampling boundary in the original evidence or follow-up puts the
  affected event on hold. Only the reversing product matters for a turn.
- `/sustained` requires two or more consecutive strict moves in the same
  direction within one product. A tie or sampling break resets the run.
- `/unusual` requires at least three earlier monthly steps in the same
  uninterrupted segment. The latest absolute change must strictly exceed
  all earlier magnitudes there. Comparisons use unrounded ratios.
- `/brief` selects an earlier product reversal that switched back after
  one step. A tie, a missing comparison or a break cannot qualify.

Open a row for the prior outcomes, sampling boundaries, earlier peaks,
monthly evidence and the corresponding topic on the other denominator.
Use `evidence` for source details and fixed API editions. A gap in a chart
means a change in coverage or sampling. These labels describe a short
reviewed history and do not measure significance or forecast demand.

## Saving a topic watchlist

`/agent-watch/watchlist` opens an example with customer support, education
and software development from September through the latest reviewed
common month. Choose one to twenty distinct slugs in display order, a
checkpoint from June to October 2026 and either denominator. The route
`/agent-watch/watchlist/m/2026-07/education+customer-support/topics.json`
is an example. Drop `/topics` for the full sample. Replace `.json` with
`.ko` for Korean HTML or omit it for English. The recipient exposes
read-only links in public entry, Explore and monthly follow-ups. All
three product samples and the complete comparison history must be
available for the combined list.

- Read `selected`, `since`, `basis` and `end` to restore context. Each
  row includes its baseline evidence and all subsequent monthly updates,
  including months without a new pick. The topic flags reflect any
  qualifying month. Counts overlap. Runs may start before the checkpoint.
  Follow an update's evidence to inspect the monthly product readings.
- Compare endpoint shares within a product before rounding. A single
  month or any sampling change **after** the checkpoint in that product
  yields a null net change and direction. Gaps leave the other products
  readable. A prior finding can remain on hold even when its latest
  step is comparable.
- Save `share` for the same checkpoint including the original pair
  editions from April–May through the checkpoint. Each pin is a full
  edition identifier in chronological order, separated by dots after
  `/v/`. Basis changes and topic edits retain pins. Choosing a month
  starts a fresh view. `advance` constructs a new pinned link through
  the latest reviewed month. Opening a link never marks a month read.
- Check `review.state` before interpreting `summary.corrected`. With
  `untracked` there was no earlier edition to compare. The UI shows a
  dash. The correction count is the number of replaced API pairs, even
  if the topic percentage is identical. Only an explicit supersession
  in the same pair constitutes a correction. Unknown and misplaced pins
  fail closed.
- The value-free `check` link under `/agent-watch/watchlist/check/m/`
  only requires the reviewed API series and topic matrix. It is usable
  when peer projections need renewed review. For each topic, follow
  the namespaced check and current edition links before reusing figures.
  This does not check supplier history or peer-product corrections.

The share link reveals its selected topics to anyone who has it. The
optional browser save holds one relative public path in local storage.
Saving again replaces it. Clear removes that key. The server stores no
personal watchlist. Plain links support selection, sharing and checks
when scripts or persistent storage are unavailable.

## Reading a watchlist by month

Follow `updates.json` from a watchlist, or open
`/agent-watch/watchlist/updates/m/2026-09/customer-support+education.ko`.
The same selection, denominator and optional API pins travel in the URL.
The Worker reads approved projections only. It does not check for new
supplier releases or acknowledge a visit.

- `timeline` starts with the latest reviewed month and stops before the
  checkpoint. Each item compares one adjacent pair in percentage points.
  Follow `evidence` for its readings. A sampling change makes the affected
  product's direction and delta null. `cautions` flags first appearances
  that use a step across such a change.
- `counts.first` counts distinct selected topics in that month. The
  previous, continued and held counts concern prior picks, which can
  overlap on a single topic. The remaining prior picks changed.
- `corrections` covers replaced API pairs through the checkpoint. It is
  null for an unpinned link, empty for matching pins and independent of
  the presence of a later month. Recheck the saved citations via `check`.
  A replacement does not prove a topic value changed. The digest omits
  `advance` as a destination when there is no later month or a correction
  needs attention. Opening a new baseline leaves the browser save intact.
- With a paused combined view use the original pinned API check under
  its own grants. A held response contains no monthly readings.

## Rehearsing a supplier update privately

Use [release_update.py](release_update.py) outside the Worker. Compare
two locally verified v1.0 manifests and their immutable repository
revisions first. A new repository head can have the same delivery.
Metadata alone cannot establish a changed topic value. Verify the
supplier's CSV hashes, extraction, coverage, sampling, rights and
attribution separately. The helper validates selected rows but cannot
establish that they came from the declared original bytes.

```python
from release_update import compare

refs = dict(previous_revision=old_commit, incoming_revision=new_commit)
receipt = compare(old_manifest, new_manifest, **refs)
selection = dict(since=board["since"], basis=board["basis"],
                 topic_ids=[row["id"] for row in board["rows"]])
inputs = dict(**refs, previous_extract=old_csv, incoming_extract=new_csv,
              watchlist=selection)
candidate = compare(old_manifest, new_manifest, **inputs)
```

Use the topic IDs in display order from the existing watchlist JSON.
Both local extracts use the columns `source,month,region,kind,code,label,percent`.
Provide a complete global request series from April 2026 through the
respective release for each of the three products. The reviewed roster,
guide, schema and methodology must still match. Gaps, conflicting
unchanged-file contents and rollback stop the comparison.

The result separates expected months, added cells, corrected cells
and affected earlier pairs. A changed total can move a topic's share
within the twenty topics even when its full-sample percentage is stable.
`watchlist.additions` and `watchlist.revisions` show the effect on the
selection, including older pairs through the checkpoint. Read
`change_milli_pp` as integer thousandths of a percentage point. The
direction uses exact ratios. A known sampling break suppresses both.
Future steps are conditional on the same sampling rules.

For a pending candidate, inspect its proposal digest and all differences.
To rehearse a reviewed result, repeat the same call with
`reviewed=previously_checked_digest`. Changing any bound receipt,
selection or difference invalidates it. This produces a private preview
only. No operation here grants access, changes the reviewed release,
writes a decision or publishes data. New months and corrected peer
projections require separate host review and updated release pins.

## Checking an Economic Index delivery with a private inbox

The separate [manual client](../agent-watch-hub.py) reads the public
Anthropic/EconomicIndex v1.0 distribution over HTTPS. The offline ledger
and recipient Worker never invoke it. There is no scheduled collection.
Use a private directory and the reviewed October manifest and selection.
Each run rechecks the repository revision, tree, guide and manifest.
The first command reads metadata only. Inspect `changed_files` and
`bytes_by_file` before explicitly budgeting any new CSV transfers.

```sh
python3 -B scripts/agent-watch-hub.py "$dir/inbox.sqlite" "$dir/manifest.json" "$dir/economic_selected.csv"
python3 -B scripts/agent-watch-hub.py "$dir/inbox.sqlite" "$dir/manifest.json" "$dir/economic_selected.csv" --collect-bytes "$budget"
```

- `unchanged` can include a new repository commit with identical data.
  `definition_review` requires review of the methodology or guide.
  On `hold`, investigate the failed step and integrity before continuing.
- `awaiting_collection` lists missing files. Each call has a separate
  maximum for the advertised sizes of the CSV files requested. Metadata
  and transport overhead are extra. Respect the cumulative allowance.
  On `interrupted`, wait for the reported backoff where available.
  Rerun manually with the remaining allowance. A partial file restarts
  from its first byte. Completed files reuse verified global request rows
  only while the file identity, release and local checksum still match.
  The SQLite inbox stores selected rows and audit receipts in plaintext.
  Protect it like the other private inputs. Raw downloads are streamed.
- `review_pending` includes a proposal digest and comparison. Optionally
  repeat with `--watchlist "$dir/watchlist.json"` for selection impact.
  Read the changes, missing coverage, units, sampling and attribution.
  Repeat with the same inputs and either `--reviewed-preview "$digest"`
  or `--dismiss "$digest"` in place of collection. The latest proposal
  must still match. A repeat of the same decision is idempotent. A stale
  digest or conflicting decision is refused. Read the outer `state` for
  the disposition. `comparison.state` describes the original proposal.
  Every disposition leaves the host release and grants untouched.

### Source use and credits

Keep each source's units, revision, link, attribution and changes with
its own observation. Check terms again before any new recurring access
or redistribution. The delivery client above supports only the first row.

| Source | Scope and review |
| --- | --- |
| [Anthropic Economic Index](https://huggingface.co/datasets/Anthropic/EconomicIndex/blob/main/README.md) | Credit Anthropic, link the [reviewed v1.0 guide](https://huggingface.co/datasets/Anthropic/EconomicIndex/blob/031142af9fc9bc0bf3178a4e39fe02beaf93ff78/v1.0/README.md), name the release and identify selection, translation, normalization and differences. The data notice says CC BY without a version. MIT covers code. Verify the applicable version and ongoing delivery conditions before expanding redistribution. Respect [Hub limits](https://huggingface.co/docs/hub/rate-limits). |
| [OpenAI Signals v3](https://openai.com/signals/data-download/) | Retain the suggested author citation, [dictionary](https://cdn.openai.com/signals/data-dictionary.pdf), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [O*NET credits](https://www.onetcenter.org/license_db.html) for the selected Korean activity. Keep quarterly work messages separate. Review [access terms](https://openai.com/policies/terms-of-use/) before any automatic retrieval. |
| [Agent Economy Report](https://agenteconomy.report/s/data/) | Limit reuse to the attributed public CC BY 4.0 x402 daily transaction series. Exclude [separate paid ratings and feeds](https://agenteconomy.report/s/terms). |
| [Wikimedia Analytics](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html) | Keep attribution and query provenance for the CC0 aggregate counts. Use an identifiable client and observe the [API guidelines](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines/en). Article text and media have separate terms. |

API comparison and reading pages link to the corresponding product window
and watchlist when the combined view is available. A reading starts a
single-topic watchlist at the prior month where supported. Language and
denominator travel with the links. See `use` and `related` on the selected
timeline point for machine discovery. Keep archived citation JSON unchanged.

## Starting from the public site

A first-time reader can follow Explore from the signed-out home to
Agent Watch. The homepage alternate JSON link leads to the public index.
When a reviewed topic matrix covers the latest interval, follow
`agent_watch.start.html`, `.ko` or `.json` for the overview. Existing
`agent_watch.html` and `.json` consumers still reach the topic comparison.
The overview is served at `/agent-watch`, `/agent-watch.ko` and
`/agent-watch.json`. The same public read, no-store and robots rules apply.

The twenty cells count topics by direction. Each count links to the
matching filter. The two lead observations use the largest increase and
decrease in full-sample share. The denominator example is the largest
absolute full-sample movement with the opposite sign within twenty topics.
Ties follow roster order. A missing sign yields no pick for that sign.
The overview withholds results if the last interval is on hold. Product
comparisons, saved lists and regional context retain their additional grants.

Find a topic in either language, then open a fixed reading. Copy its link
or citation with its denominator and edition. Without clipboard permission
select the displayed text. Plain links work without scripts. Use the check
link before citing. On eligible readings the watchlist starts with one
topic at the start month of that comparison. Move the baseline forward
before saving to track only later changes. The overview can reopen the
public path saved in this browser. The host verifies it on the next read.
No path, visitor identity or selection is sent to an analytics service.

### Separate model access observation

[Epoch AI, Data on AI models](https://epoch.ai/data/ai-models), accessed
29 December 2026 KST, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Augnes selected and grouped the [CSV](https://epoch.ai/data/all_ai_models.csv)
by [publication date and access label](https://epoch.ai/data/ai-models-documentation/records).
The snapshot describes a curated catalogue. Entries may be backfilled,
publication dates may be imputed, and the conditions recorded at collection
may differ from those at release. The metadata license grants no model rights.

[model_access.py](model_access.py) verifies the original digest and the
157-row selection. Each selected model label occurs once. In 2026 Q2,
31/73 entries explicitly offered downloadable weights. In Q3 the count
was 22/84. Include all three open-weight categories (unrestricted,
restricted use and non-commercial). Retain unknowns in the denominator
(three in each quarter). The change of −16.28 percentage points uses
unrounded fractions. Keep this measure separate from Anthropic request
shares, product samples, country activity and topic rankings.

Run from the repository root against the reviewed local snapshot.
The provider updates the CSV. A different digest requires a fresh review.

```sh
python3 -B scripts/agent-watch/model_access.py "$dir/all_ai_models.csv"
python3 -B scripts/agent-watch/model_access.py --selection "$dir/model-access-rows.csv"
```

The second command reproduces arithmetic only. For isolated tests,
capture the first command's `--compact` output without its terminating
newline. `AGENT_WATCH_MODELS` accepts only those exact bytes.
`AGENT_WATCH_MODELS_REVIEW` is a separate host decision. The expected
identity is `sha256:` plus the lowercase SHA-256 of the UTF-8 string
`augnes.agent-watch.model-access.v1`, one LF, and the compact payload.
A digest alone provides no authorization. No production setting is added.

With both inputs absent the model source is off. Incomplete or altered
inputs hold it. A `withdrawn` disposition removes its readings. The
`agent_watch.models` link leads to `/agent-watch/models.json` when both
sources are available. A model-only listing can be found directly through
Explore or the public index. Follow `citation.json` and
`citation.check.json` for the fixed edition and value-free current check.
An API hold leaves an independently reviewed model edition readable.
A model hold removes its values and links from the overview while the
reviewed API data stays available.
