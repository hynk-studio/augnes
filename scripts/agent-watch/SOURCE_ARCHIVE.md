# Agent Watch source editions and citations

This private research archive stores public aggregate releases separately from
the monthly ledger, project state and Worker. A point has inclusive observation
dates and a percentage as a decimal string. This retains shares such as 0.375%
without rounding to a whole basis point. Publication dates, where supplied for
a period, and local archive times have separate fields.

## Local use

Use Python 3.11+ on a trusted local POSIX filesystem supporting hard links.
Keep the owner-only directory outside the checkout. Originals and records are
plaintext. Allow about 2.38 GB for all seven reviewed files, plus scratch space
and backups. The catalog also contains an alternative capture of the same
article. The two small files below total just over 2 MB.

The optional HTTPS command selects one fixed public URL. Set an explicit body
size allowance for each invocation. There is no scheduler, API key, automatic
retry or connection from the offline reader. Run from the repository root.

    umask 077
    dir="$HOME/.augnes-watch-research"
    python3 -B scripts/agent-watch-acquire.py "$dir" census-202625 --max-bytes 104033
    python3 -B scripts/agent-watch-acquire.py "$dir" signals-v3 --max-bytes 2011697

For a previously captured original, use the offline command. Set
`ARTICLE_CAPTURE` to the path of the reviewed HTML. A later live rendering
can have different bytes even when the chart looks unchanged.

    reader=scripts/agent-watch/vintage.py
    python3 -B "$reader" "$dir" ingest signals-chart "$ARTICLE_CAPTURE"
    python3 -B "$reader" "$dir" status
    python3 -B "$reader" "$dir" browse signals-v3
    python3 -B "$reader" "$dir" diff signals-chart signals-v3
    python3 -B "$reader" "$dir" trend signals-chart kr-practical 2026-02-01 2026-03-01 --html > "$dir/earlier.html"
    python3 -B "$reader" "$dir" trend signals-v3 kr-practical 2026-02-01 2026-03-01 --html > "$dir/current.html"
    python3 -B "$reader" "$dir" cite signals-chart kr-practical 2026-02-01 > "$dir/citation.json"
    ref=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["citation"])' < "$dir/citation.json")
    python3 -B "$reader" "$dir" resolve "$ref" --html > "$dir/restored.html"

Omit `--html` for JSON. The standalone HTML contains the same JSON in
`#evidence` and needs no JavaScript. The source URL may change. Keep both
`raw/` and `records/` to restore citations. The citation binds an edition
digest, series and period. Replaying it verifies the original and resolves
the exact recorded point, even after a later edition arrives.

## Explore by question

Generate a Korean review file from the local archive. The command verifies
each included file and embeds only the selected observations and provenance.
Missing or invalid editions remain unavailable independently. The view can
open with any subset of sources, including an empty private directory.

    umask 077
    python3 -B scripts/agent-watch/watch_explore.py "$dir" > "$dir/questions.html"
    python3 -B scripts/agent-watch/watch_explore.py "$dir" --json > "$dir/questions.json"

Open the HTML locally. Business surveys, personal messages and API requests
each have their own overview and dates. The customer inquiry view keeps
quarterly work messages and monthly all-use observations on separate charts.
Lines break where the comparison is held. The revision view compares the
published shares on each side. A reversal requires two adjacent, comparable
changes with strictly opposite signs. For topics rounded to 0.1 percentage
point, the additional count requires both absolute differences to exceed 0.1.
It addresses rounding alone.

Interactive navigation and source filters run entirely inside the file.
Hiding a source is a temporary display choice. All verified selections
stay in the embedded JSON at `#evidence` and in the file. Keep it private.
Without scripts, the summary and native disclosure lists still provide
the dates, original links, percentages, holds and citations. Use `resolve`
against the original archive to recheck a citation.

An article re-fetch on December 29 returned different HTML bytes. The 168
selected Korean values and chart positions matched the earlier capture.
The separately reviewed `signals-chart-2` input uses its own digest and
citations. Both captures have the same logical order. The explorer prefers
`signals-chart` when verified and otherwise can use `signals-chart-2`.
Resolving a saved reference always requires its own original. A missing
current release never falls back to a historical one.

The Python suite uses synthetic data. With a complete December 2026 review
file, Playwright for Python and Chromium, the optional browser checks run
offline with a simulated clipboard and a manual selection fallback.

    python3 -B scripts/agent-watch/qa_questions.py "$dir/questions.html" --chromium "$CHROMIUM_PATH"

## Interpretation

| Reviewed keys | Selected observations | Interpretation |
| --- | --- | --- |
| census-202625 | US BTOS Q7 and Q8, estimates and standard errors | Employer businesses, distinct questions and actual reference periods |
| signals-chart or signals-chart-2, signals-v3 | Seven monthly Korean topics, plus one quarterly activity in v3 | Personal ChatGPT messages for topics, work-related messages for the activity |
| api-june, api-v1 | Twenty worldwide first-party API topics per month | Shares of sampled requests excluding Claude Code |
| chat-june, chat-v1 | Korean customer inquiries, O*NET IWA 4.A.4.a.8.I03 | Sampled Claude.ai usage including non-work |

`diff` compares ordered editions within one family. It distinguishes revised
values, context-only changes, identical observations, backfills, later periods,
new series and missing observations. Counts are per observation. An absent
point stays absent. A revision can reflect changed methodology. Never splice
editions or add different populations to make a market estimate.

`trend` compares adjacent full periods in one series and edition. A change
of label, denominator or measurement method, a gap or incomplete coverage
returns `hold` and a null delta. Otherwise the change in reported percentages
is descriptive. It carries no statistical significance claim.

## Maintenance

[The catalog](vintage_sources.py) pins the source, length, SHA-256, reader
and order. The writer checks incoming bytes before installing a content-addressed
original, then creates a canonical record with a single no-overwrite link.
A rejected extraction can leave a verified original without a record.
Use `ingest NAME` with no path to index such an original. Repeating a successful
import keeps the first receipt. All reads rehash the full original, including
the large Claude.ai CSV. A local digest detects damage under trusted storage.
It does not authenticate an archive supplied by someone else.

With a stored HTTPS ETag, a repeat acquisition sends a conditional GET and
checks the local copy before accepting 304. Without a usable ETag an existing
record is verified locally and upstream freshness stays unknown. A changed
body at a known URL fails closed. Review the new file, dates, schema, sampling
and rights, then add a new catalog key and tests while preserving old keys,
descriptors and readers. No newest-edition pointer is updated. `status` reports
missing or invalid editions individually. Check the process exit code for
failed commands and inspect the per-edition states in a status report.

Run the synthetic tests from the repository root with
`python3 -B -m unittest discover -v -s scripts/agent-watch`.

## Credits

- [U.S. Census Bureau, Business Trends and Outlook Survey](https://www.census.gov/hfp/btos/).
- [OpenAI Signals](https://openai.com/signals/), Aaron Chatterji, Thomas
  Cunningham, David J. Deming, Zoe Hitzig, Drew Johnston, Alex Martin Richmond,
  Christopher Ong, Carl Yan Shan and Kevin Wadman (2026), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Anthropic Economic Index](https://huggingface.co/datasets/Anthropic/EconomicIndex),
  June 2026 and v1.0, CC BY.
- [O*NET® Database](https://www.onetcenter.org/license_db.html), U.S.
  Department of Labor, Employment and Training Administration (USDOL/ETA),
  CC BY 4.0. O*NET® is a trademark of USDOL/ETA. USDOL/ETA has not approved,
  endorsed, or tested these modifications.

The readers select periods and categories, express shares as percentages,
shorten labels and annotate coverage and comparison boundaries.

## Optional private field studies

With a trusted copy of the separately reviewed selections, set `study_dir`
to the extracted `packs` directory. Keep input and output outside the repository.

```sh
python3 -B scripts/agent-watch/watch_explore.py "$dir" --studies "$study_dir" > "$dir/field.html"
python3 -B scripts/agent-watch/study_packs.py "$study_dir" "$ref"
```

The first command adds `studies` to the embedded evidence (questions schema 2).
Omitting the option keeps schema 1. The second resolves a copied `field1` row
against the pinned selection, including the denominator, upstream locator,
credit and limitations. Existing archive references still use the archive
reader. A missing or changed selection is held independently. Local hashes
cover the reviewed aggregates. Full upstream validation needs the acquisition
records and original files. A visibility filter leaves the file intact.

AIDev-pop, OpenRouter, the Korean enterprise survey, the Taobao experiment and
Generative AI at Work have different populations and reporting periods.
Keep them separate. Preserve the citations and source-specific reuse limits
in each selection. The research view has no public distribution approval.

## Review observation sensitivity locally

With the reviewed 39-B7 directory containing `sensitivity.json` and
`rights.json`, run the following from the project root. All inputs and outputs
stay outside the repository.

```sh
reader=scripts/agent-watch/watch_explore.py
python3 -B "$reader" "$dir" --studies "$study_dir" --review "$review_dir" > "$dir/review.html"
python3 -B "$reader" "$dir" --studies "$study_dir" --review "$review_dir" --scope-only
python3 -B scripts/agent-watch/watch_checks.py "$review_dir" "$ref"
```

With `--review`, the private reader uses questions schema 3. The scope-only
command emits a private inventory with source counts, current questions,
selection identities and reuse notes. It grants no publication authority.
Checks are independent. A missing or unrecognized policy file holds every
reuse assessment. An unavailable developer selection or a mismatched
sensitivity file holds the additional repository comparisons.

Source omission removes every edition by the same provider. It does not remove
a tool label measured by a separate study. The developer check compares each
alternative directly with the seven-day baseline. A `stress1` reference
identifies the fixed aggregate file, month pair and condition. The resolver
returns the corresponding inputs and baseline. Original archive and field
references continue to use their own readers.

Time checks compare the latest value in each triple with the previous two
starting points. Both steps must be comparable for a two-step change.
Only mapped topics with matching endpoints qualify for the cross-edition
direction check. Opposite nonzero signs count as a reversal. The rounding
screen uses half the displayed unit per endpoint. It cannot assess sampling
error. Overlapping windows and repeated tests on the same population are
dependent. Keep different routing denominators separate.
## Source comparisons and isolated review files

Use the original private questions v3 HTML from 39-B7 as `snapshot` and the
unpacked 39-B8 evidence folder as `checks`. The reader is a pinned byte
snapshot. A newly rendered or edited document has a different identity.
Run each command in a private directory and keep stderr separate from stdout.

```sh
python3 -B scripts/agent-watch/watch_layers.py "$snapshot" --output manifest
python3 -B scripts/agent-watch/watch_layers.py "$snapshot" --output metrics
python3 -B scripts/agent-watch/watch_layers.py "$snapshot" --output aggregates
python3 -B scripts/agent-watch/watch_layers.py "$snapshot" --output research --evidence "$checks"
python3 -B scripts/agent-watch/watch_layers.py "$snapshot" --output reader --evidence "$checks"
```

Each invocation verifies the baseline, reuse rules and citation partition.
Selection retains complete periods from reviewed current editions. Developer
aggregates have a separate field list. The research layer holds earlier
editions, partial current periods and restricted studies. Additional comparisons
are attachments outside the original observation count. Only research and the
combined private reader accept them. Missing or changed pinned inputs stop that
build before output. All outputs remain private. No command grants release,
copies a file into the app or changes public discovery.

Questions schema 4 opens at `#compare`. Its fixed comparison population is
independent of the exploratory source filter. Copilot views remove either
shared PRs or repositories present in both cohorts over the full interval.
The unit is an observed PR, regardless of how many collections captured it.
Surviving samples may have different composition. The Korean rate table keeps
published rates separate from recomputations using rounded counts and holds
incompatible industry definitions. Service-log shares use overlapping annual
windows. They cannot supply monthly changes or the share of general AI usage
devoted to support. Open `#home` for the existing reader. The standalone
reader embeds all layers and must remain private.
## Upstream provenance and provider omission

Keep the original private 39-B8 questions v4 HTML as `snapshot`. Set
`evidence` to the unpacked 39-B9 review directory. Choose a single private
output. An edited reader or a missing or changed company record stops the
build. The map is for offline inspection and includes restricted evidence.

```sh
python3 -B scripts/agent-watch/watch_origins.py "$snapshot" --evidence "$evidence" --output map
python3 -B scripts/agent-watch/watch_origins.py "$snapshot" --evidence "$evidence" --output reader
```

Questions v5 opens at `#origin`. A route such as
`#origin/anthropic/direct/service` specifies an omitted source, a scope and
a topic. Counts cover all topics. These scenarios use the frozen inventory,
independently of display filters. Source comparisons remain under `#compare`.
The new company observations are private attachments outside the prior
partition. Neither output enters a candidate projection or a public read path.

- Count data products used to answer the selected questions. Collapse releases
  and republications. Keep references with unverified lineage as context only.
- Count identified original recording organizations, with joint surveys as
  one unit and anonymous employers reported separately. Two collections
  covering the same platform events can share a recording organization.
- Count a question as independently corroborated only with a documented
  positive review for comparable definitions, separate samples and independent
  collection. Shared event families, shared owners and unknown owners veto the
  pair. A surviving answer can still have just one path.
- Direct omission removes the selected dataset or its upstream recording
  organization. Broad omission also drops an entire linked path for documented
  tool associations, including separate survey questions. This sensitivity
  assumption can overstate dependence. Unknown tool use is unresolved.

Use an `org1:source:digest:index` reference to find the zero-based row in
`evidence[source].rows` in the map. The digest binds the local evidence JSON.
Individual rows identify original locations and the scope of their source
checksums. Do not combine rates with different denominators or frequencies.
