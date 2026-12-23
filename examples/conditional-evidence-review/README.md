# Rechecking a saved judgment when its conditions change

This read-only experiment asks which measurements support a new question and when
a previous procedure can answer it. The first task reopens a saved Palmer review
in Workbench. The second moves a package declaration method to another task.
Both use public or controlled inputs. The opt-in display and evaluator live in
this example. [FormalGen](https://arxiv.org/abs/2611.41809) motivated the check
that an earlier output satisfies the next task's input conditions.

## 1. Recheck the evidence cited by a claim

The saved review cites two pooled regressions and six species-by-sex
regressions. For each regression the trial compares the exact multiset of
bill-depth and body-mass pairs after applying the requested scope and
missing-value rules. Reordered observations and duplicate records retain their
original multiplicity. An affected fit is recalculated using rational
arithmetic. A change of survey period opens a separate assessment of both
sentences. The original review remains attributable to its original study.

| Observation | Result |
| --- | --- |
| 1,017 one-cell edits across the 342 measured birds | Full and selective calculation agreed on all eight sample sizes, exact slopes and both claim states in every case. Recalculated fits fell from 8,136 to 1,674. The directions of the two claims held across these edits. |
| 33 separately authored cases | Of 264 fit comparisons, 125 had changed input pairs and 139 could carry forward. The trial missed zero necessary checks and performed zero extra fit checks against this reference. All 66 claim states matched, including 16 counterexamples and four undetermined results. |
| Input changes with the same apparent answer | Five fits had changed pairs and the same exact sample size and slope. Two further changes in numerical results were invisible at display precision. |
| Change of survey period | The reviewed positive slope in each of six groups holds for the pooled survey. Chinstrap males in 2007 had a slope of −67.29 g/mm (13 birds). Adélie males in 2008 had a slope of −95.01 g/mm (25 birds). All six 2009 sample slopes were positive. |

An AI evaluator using only the published input and basis designed the 33
cases and computed full exact reference values using centered covariance and a
second algebraic identity. The candidate's answers were frozen before their
comparison. The reference covers observation loss and restoration, duplicate
counts, cancellation, year changes, zero or undefined slopes and reversals.
The program replays both sides from the original [Palmer measurements](../../apps/web_planning/src/agentic-review-data.csv.txt).

On one Linux run the interleaved one-cell comparison took 1.41 s for full
calculation and 1.37 s for selective calculation, plus 0.0024 s to prepare
the saved basis. Both paths read the complete proposed CSV. The timings
include parsing and fit evaluation, and exclude authoring, case generation
and review. This small data set establishes a difference in checks required.
Human review time and a general latency benefit remain unmeasured.

### Reading the saved work

Two fresh, authenticated Chromium contexts reopened revision 3 of the same
disposable Work, including its review of revision 2. One used the ordinary
saved-file viewer. In the other, the researcher mounted the opt-in comparison
after the same reader had checked the file descriptor, bytes and review. The
display names reusable measurements, changed citations and the reason for each
claim's assessment. Selecting a hypothetical change to one Adélie sex record
preserved six fits and flagged two. The pooled support carried forward while
the within-group citations required review and still supported the same sign.
This hypothetical comparison has its own source digest.

The reader checked all three annual scopes, the hypothetical edition and the
return to the aggregate. The two viewers returned the same saved attachment
bytes, work revision and clean draft. All 14 observed product tables were
identical before and after viewing. Each viewer issued three bodyless,
same-origin GETs. Selecting a comparison issued zero additional requests.
Three altered inputs were refused for the saved edition, method or target
edition. The prototype receives precomputed local research results.

## 2. Check whether a previous method fits the new task

The ordinary [native method-use example](../native-method-use/README.md) ran
through all seven stages in a disposable workspace. A fresh consumer checked
the new package and target, reproduced its result after a label change and
declined the procedure for a live-runtime question. Its boundary tests
observed a corrected binding and withdrawal of sharing.

The research preview accepts explicit task and sharing conditions. The
controlled cases supply these facts. It can reuse an available past declaration
report with the same manifest bytes, named target and method. A changed input
requires a new observation. Missing inputs, a different method, unavailable
sharing and a request for live-runtime evidence have distinct next actions.
All declaration calculations use the existing [package checker](../native-method-use/check-declarations.mjs).

| Result on 32 independently prepared tasks | Count |
| --- | ---: |
| Carry an existing declaration observation | 4 |
| Apply the method again to current inputs | 11 |
| Resolve permission or shared-source status | 4 |
| Obtain current runtime evidence | 2 |
| Establish applicability of another method version | 2 |
| Supply the missing manifest or target | 5 |
| Select a procedure covering the declaration syntax | 4 |

The suggested action and permitted conclusion matched the separately authored
reference in all 32 tasks. Two fresh AI readers then reviewed the cases
without the answer key or each other's answers. Each saw 16 ordinary packets
and 16 packets with the same evidence plus a suggestion. Each case appeared
once in each condition across readers. Both conditions scored 32/32 for the
action and static conclusion together. This comparison detected no gain in
accuracy. The two readers were controlled AI participants. Human effort and
external adoption are open questions. [Individual decisions](reference/reader-decisions.csv)

## 3. Recheck published statistical editions

A follow-up compares US payroll revisions and Eurostat unemployment tables across a
change in euro-area membership. It scores corrections, justified carry-forward and
holds against a separate source reading, including a release the publisher never
issued. [Results and replay](release-editions/README.md)

## 4. Trace a subtotal, a total and a share back to a CSV

Use [csv_lineage.py](csv_lineage.py) on two complete local snapshots with the
same scope and unit. Each row has a unique stable key, a group, a nonnegative
integer amount, a unit and an inclusion flag (0 or 1). Column order is fixed.
Use one physical line per row. Save this example as `before.csv` and change
the last flag to 1 in `after.csv`.

```csv
key,group,amount,unit,include
a,X,2,kg,1
b,Y,3,kg,1
c,Y,3,kg,0
```

```sh
python3 -B examples/conditional-evidence-review/csv_lineage.py before.csv after.csv --group X --result share
python3 -B examples/conditional-evidence-review/csv_lineage.py before.csv after.csv --group X --key a --key b
python3 -B examples/conditional-evidence-review/test_csv_lineage.py
```

The first command shows each edition's digest, line numbers and input roles.
The numerator stays at 2 kg. Including c raises the denominator from 5 to
8 kg, so X's share changes from 2/5 to 1/4. The second command selects a and b.
All three calculations use at least one selected amount in both editions.
Only the subtotal still has all its amounts selected after c joins. A zero
denominator puts the share on hold even when every amount is selected.

The comparison reads both files in full. It assumes the caller has established
the same question, complete membership, column meanings and key identity across
editions. A group present on only one side has an empty subtotal on the other.
A row absent from a file does not establish a withdrawal. A filter or group
change can affect membership even if no old amount changed. A replacement can
change the supporting keys without changing any value. Use the new digest and
line for current citations even if only the order changed.

The two questions about selected amounts follow [Perera et al., §4](https://dynamicaspects.org/papers/popl22-final.pdf).
The example follows the declared formula with known membership. It does not
infer arbitrary calculations or measure reader effort. The JSON may include
source data. Keep it within the same access scope as the inputs.

## Replay

Run from the repository root with Python 3.10 or newer and the repository's
supported Node toolchain. The first two commands use the standard libraries.

```sh
python3 -B examples/conditional-evidence-review/palmer_trial.py
node examples/conditional-evidence-review/method-trial.mjs
```

The Workbench trial also uses the repository's root and Web Planning
dependencies and a supported Chromium executable. It creates local fixture
accounts, runs the normal saved-host-review journey and opens the extra
comparison only in the experimental browser context. Set
`AUGNES_BROWSER_EXECUTABLE_PATH` if Chromium is installed at a custom path.
The native command uses the normal root and Apps dependencies.

```sh
trial_dir=$(mktemp -d)
python3 -B examples/conditional-evidence-review/palmer.py > "$trial_dir/comparison.json"
node --import tsx examples/conditional-evidence-review/workbench-trial.mjs "$trial_dir/comparison.json"
node --import tsx scripts/test-native-method-use.ts
```

The initial candidate was evaluated against source commit
`3b0fdb3df33a2b5e51517c9fb31b51b4fac994a0`. The candidate predictions
sealed before reading the respective reference results had SHA-256
`1e9de16da821883ead026a83042978d2bc214e8ac575b5dcd0fbb3163b493e5a`
and `bd3ee812e247d1f8877286adebc5ef7be84c0e56008d87f948e84e604bf3a841`.
The replay also checks the resulting claim-level advice. The adoption question
is whether a person can review changed evidence more efficiently while still
catching every material change.
