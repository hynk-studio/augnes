# A private News Watch editing trial

Use one private, versioned Markdown ledger for one 30-day trial. One editor
owns collection, follow-up and recovery. A different reader can recommend a
change. Only a separately authorized decision can change the public archive.
Keep the source register, preview, ledger, working files and output outside
the repository. Use fictional inputs for tests.

The Node tool reads local UTF-8 files of at most 16 MiB each and writes to
standard output. It has no scheduler, provider, network, inbox, database or
publication step. A register row grants no access. Use only permitted sources.
An independent operator can inspect the ledger after a missed window even if
the editor has stopped. The command itself sends no alerts.

## Start or resume

Use the repository's Node version. In the commands below, `R` is the private
source register, `A` the original preview JSON, `L` the ledger and `B` a JSON
array of proposed events. `START` and `NOW` are UTC instants with milliseconds,
for example `2026-12-27T05:35:00.000Z`. Use the actual observation cutoff.
Keep the Node tool, archive, register and preview together at their pinned
revisions for historical replay.

Before opening a ledger or taking one over, obtain the expected edition and
digest directly from the asset owner through a separate trusted handoff.
Keep them in a private JSON file `PIN` with exactly two string keys, `edition`
and `digest`. The digest format is `sha256:` plus the lowercase SHA-256 hex
of UTF-8 `JSON.stringify(pack)`, preserving key order. Never generate the
expectation from the incoming preview or the ledger being checked. The
operator verifies the origin of the pin. Keep its contents out of Git.

```sh
node scripts/news-watch-desk.mjs open --expect "$PIN" "$R" "$A" "$START"
node scripts/news-watch-desk.mjs inspect --expect "$PIN" "$R" "$A" "$NOW" "$L"
node scripts/news-watch-desk.mjs prepare --expect "$PIN" "$R" "$A" "$NOW" "$L" "$VERSION" "$B"
```

1. For a new ledger, append the output of `open` once. It requires the
   independent record and pins the archive, source plan and verified preview.
   For an existing ledger, start with `inspect --expect` and check for
   `assetCheck` equal to `external`. Stop on any mismatch. Preserve ordinary prose.
   Only exact `news-watch-desk` fences contain machine records, one per line.
2. Read the current file and storage version. Use `inspect` for balances, open
   and closed gaps, source cursors, pending observations, due promises and
   drafts to revisit. Earlier cutoffs show only what had been recorded by
   then. Use its `version` of the entire Markdown as `VERSION`.
3. Use `prepare` against that file. A repeated event ID with identical content
   consumes nothing. A conflicting retry, stale file, partial block, future
   receipt or over-budget batch fails. An empty result needs no write.
4. Append the returned block in the **same file**, conditionally on the storage
   version. Reopen and inspect the saved version. The local digest cannot
   prevent a concurrent remote write. After ambiguous storage or collection,
   check existing IDs, reservations and cursors before doing anything again.
   Keep unresolved work on hold. Never reconstruct a missing receipt from
   an expected run or an unstructured note.

For a previously verified ledger, the existing `inspect` and `prepare`
commands also work without `--expect`. This checks continuity against the
saved header only (`assetCheck` is `ledger` on inspection). It cannot establish
initial trust if the ledger and preview were replaced together.

## Record what actually arrived

The register supplies `source_candidates` with unique `id`, HTTPS `url`,
`stage` and boolean `daily_extra`. The plan selects up to 12 pilot sources
at 06:30 Korea time and up to four of them at 18:30. The arXiv AI feed
represents one watch across cs.AI, cs.CL and cs.LG. Deduplicate by canonical
paper URL and keep the revision separately. If an index or part of the
category union could not be checked, record the gap. Coordinate access with
other collectors. Keep experimental sampling, clocks and omissions separate.

Events have a unique `id` (letters, digits, hyphens or underscores), `op` and
nondecreasing observation time `at`. The trial includes its start and excludes
the endpoint 30 days later. A window closes at the next scheduled time or
the trial endpoint. Use the exact UTC `slot` even if receipt was later.
This synthetic batch assumes a pilot source named `feed0` with evening coverage.

```json
[
  {"op":"reserve","id":"read1","at":"2026-12-27T09:31:00.000Z","opened":1,"deep":1,"minutes":0},
  {"op":"window","id":"w1","at":"2026-12-27T09:33:00.000Z","slot":"2026-12-27T09:30:00.000Z","checks":[
    {"source":"feed0","before":null,"after":"list-r1","result":"complete","reason":null,"docs":[
      {"url":"https://example.org/release","version":"r1","published":"2026-12-26","locator":"Availability","fact":"The vendor plans a desktop release."}
    ]}
  ]}
]
```

A single `poll` puts one check's fields directly beside `slot`. A `window`
batches checks. The sample evidence ID is `w1.1:1` (window, check, document,
one-based). For a single poll or a pre-poll `baseline` the form is `id:1`.
A baseline takes `source` and `docs`. It cannot establish list coverage.

For a baseline or any subsequent poll, record each document's canonical
URL in the usual `docs` entry. Reopen the saved ledger and use `inspect` to
read `documents[].assetNode` and `documents[].references`, even for unscreened
items. The URL must match a source in the pinned preview after standard URL
normalization. An unmatched URL gives null and an empty list. Check aliases
manually. References are rebuilt from the observation and pinned edition on
every replay. Leave the original events intact. No proposal, additional
read reservation or question registration is needed. Unknown source
versions stay unknown.

- Use `complete` only for a verified interval from `before` through `after`.
  The first list establishes a baseline. Subsequent changes to previously
  observed evidence enter the queue, including a return to an older text.
  Use stable short extracts and public canonical URLs without query strings,
  credentials or fragments. Keep unknown version or publication date null.
  An extract digest identifies an observation. It cannot prove page identity.
- Use `unchanged` for a verified prior list, with identical cursors, no documents
  and null reason. For `failed`, `incomplete` or `unverified`, retain the cursor,
  give the missing interval or resume point in `reason` and send an empty
  `docs` array. Resume there in the next authorized window. Missing closed
  checks and two consecutive gaps are visible per source. A successful
  recovery preserves the longest gap.
- Receipt and screening advance separately. A `screen` event takes pending
  `docs` IDs, a `disposition` of `hold`, `exclude` or `investigate` and a
  `reason`. Triage corrections and withdrawals first. A metadata change
  only calls for comparison. Record whether the claim, population, method
  or coverage actually changed before suggesting a correction.
- Record each reservation once, including reviewer reads. The caps are 120
  screened rows and 12 source opens per Korea day, 24 deep reads, eight
  proposals and 50 owner minutes per Monday-based week. Start with four
  proposals, keep two slots in reserve and allow ten minutes for planning.
  Reduce output when rechecks use the reading budget. Balances reflect
  declared work. They cannot meter calls outside the file.

## Revisit a judgment

A `promise` takes an archive `anchor`, one `evidence` ID, `subject`, product
or regional `scope`, `criterion` and a `due` check time or null. Keep the
publisher's wording and actual deadline in the evidence. Reaching a check
time leaves delivery unknown. A `finding` names the `promise` ID, matching
`scope`, `evidence`, `reason`, next check `next` or null and an `outcome`
of `unknown`, `reported`, `observed`, `delayed` or `withdrawn`. A positive
determination requires separate current evidence. Keep reports distinct
from direct observations. Review the attribution yourself.

A `propose` event takes `actor`, archive `anchors`, `evidence` IDs, `change`,
`counterexample` and an `action` of `retain`, `amend`, `hold` or `withdraw`.
The owner of the unpublished assets preview maintains its definitions.
For a comparison, cite each observation in `evidence`. Before review,
inspect the combined references from all anchors and matching citations.
Each claim, check and question appears once by ID and revision. A shared
check alone cannot add a sibling article's claims. A dependency calls for
re-reading. Questions remain proposed and unscored.
A new pack cannot silently replace an old one.

A `review` names another `actor`, the `proposal` ID, a `rationale` and a
`verdict` of `recommend`, `revise`, `reject` or `hold`. Verify real independence
outside the ledger. Actor labels alone cannot authenticate a reviewer.
For a revision use a fresh proposal ID. An `experience` refers to a `proposal`
and stores `condition`, `method`, `result` and `limitation` privately.

## Look beyond the displayed topic

```sh
node scripts/news-watch-desk.mjs edition "$HISTORY"
node scripts/news-watch-desk.mjs discover "$QUERY"
node scripts/news-watch-desk.mjs candidate "$LINK"
node --test scripts/test-news-watch-desk.mjs scripts/test-review-news-watch-link.mjs
```

- Supply `from`, `to` and `versions` of the earlier paper, each with `version`
  and a `submitted` date. Read the latest strictly earlier edition first.
  Check same-day order, actual availability and attribution separately.
- Supply an archive `from`, literal `terms` and `passages` (possibly empty).
  Each passage gives the target `id`, archive `url`, `revision`, `locator`
  and short `text`. Search across all topics and inspect shared origins.
  The tool excludes links in either direction and earlier targets.
- For a proposed relation, deliberately author only `from`, `to`, `type`,
  `locator` and `reason`. The existing validator checks the pending envelope.
  Check those words for private content before any separate handoff. No
  command accepts a relation or changes a saved reader copy.
