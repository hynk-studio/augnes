# Offline successor tool-value audit

This bounded QA follow-up implements
[#1784](https://github.com/hynk-studio/augnes/issues/1784), using the completed
local successor study under
[#1527](https://github.com/hynk-studio/augnes/issues/1527). It checks whether a
submitted endpoint agrees with the value actually delivered by a recorded
component invocation for the same case, goal, field and revision. It does not
change the original study's scores or records.

## Running the audit

The [auditor](../../../scripts/audit-successor-tool-values.py) uses Python's
standard library. Give it the original study ZIP and its independently retained
SHA-256. It reads members in memory, verifies every manifest entry, and writes a
new JSON report to standard output. It neither extracts nor executes archived
code. Keep the report and its input in the authorized private evidence area.

```text
python3 -B scripts/audit-successor-tool-values.py /private/frozen-study.zip --expected-sha256 <retained-sha256> > /private/new-audit.json
python3 -B scripts/test-successor-tool-values.py
```

Exit 0 means the audit completed, including when it found contradictions.
Exit 2 refuses malformed or changed input and produces no report. Neither exit
status is a model pass, a runtime warning, a deployment gate or execution
authority. No model call, account access or product state is involved.

## What is compared

The frozen study's configuration binds each numbered C session to its family,
goal and treatment. The cell record must agree with that assignment. The audit
then validates each actual call's owner, ordinal, returned state and input hash,
and checks that the next input contains the preceding input, exact assistant
response and one new result message. A cell's recorded read or invocation alone
does not establish delivery.

For each actual component invocation, the requested revisions must match the
delivered output. The result message must also occur unchanged in the final
answer's input. Each field row records the request member, result delivery
member, final-input member, their hashes and pointers, the submitted value and
the exact value comparison. Saved action/final/run records are reconciled with
the transcript; the cell's correctness booleans do not decide agreement.

| Field verdict | Meaning |
| --- | --- |
| `agreement` | One usable exact value was delivered for this binding, and the submitted string is identical. |
| `contradiction` | A usable bound value was delivered, and the submitted string differs. |
| `no_usable_tool_result` | No applicable delivered value exists, the tool result is unusable, or applicable results conflict. |
| `absent_or_ambiguous_submission` | A usable value exists, but the answer omits the field or does not supply one nonempty string. |

The report retains tool availability and submitted-value availability
separately. Thus a missing result and an absent answer remain two gaps even when
the field's main verdict is `no_usable_tool_result`. It does not trim strings,
strip apparent prefixes, select among alternatives or interpret free prose.
An answer is contradictory if any requested field contradicts its result;
otherwise an unresolved field prevents whole-answer agreement.

The pure comparison rejects a result from a different case, family, goal, field,
revision or answer input. Explicit historical and superseded observations stay
separate from applicable observations. A later call does not silently supersede
an earlier conflicting value. In this frozen study, both `before` and `after`
endpoints are explicitly requested for audit. The name `before` therefore does
not make that field inapplicable. Which revisions may serve traffic is a
separate input to the test-plan question.

The archived plan assessment is carried as an attributed, unrecomputed field.
It cannot change the value verdict. Agreement with a tool result is not by
itself proof that the tool result or the selected plan is correct.

## Reconciliation of the frozen study

On 2026-12-05, the original ZIP and all 87 manifest members were checked. The
auditor evaluated the 12 C sessions in the two code-present conditions. The six
sessions without a component were explicitly excluded from this comparison.
Original source bytes and scores were preserved; new model calls were zero.

| Comparison unit | Agreement | Contradiction | No usable result | Absent or ambiguous submission |
| --- | ---: | ---: | ---: | ---: |
| Twelve answers | 6 | 6 | 0 | 0 |
| Twenty-four requested fields | 14 | 10 | 0 | 0 |

Each code-present condition contained three agreeing and three contradictory
answers. These counts reconcile with the earlier six-mismatch observation;
the auditor does not contain that count or any case's expected endpoint.

A separate automated reviewer derived the result from the frozen calls before
reading the new auditor. It independently resolved all 24 endpoint values from
the entry/link files actually delivered in those conversations, and enumerated
the catalog's test sets under each goal. Its source bindings and per-field
results matched the auditor. Plan correctness was 4/12, separately: four
answers agreed with their tool values but chose an incorrect plan, and two
chose the correct plan while contradicting a tool value. The private report
contains the per-case evidence; no original transcripts or private artifacts
are committed here.

The [synthetic controls](../../../scripts/test-successor-tool-values.py) exercise
matching and genuinely different values, missing or ambiguous submissions,
wrong bindings, undelivered results, explicit history/supersession, conflicting
applicable results, changed archive/member identity and rewritten transcript
history. They also verify that changing a saved score cannot manufacture value
agreement and that CLI execution leaves the input bytes intact.

This is one model, six distinct tasks and two code-present conditions from one
synthetic study. The paired conditions had identical actual model inputs and
answers, so twelve conversations do not constitute twelve distinct task
replications. The audit establishes a bounded discrepancy count. It does not
estimate a general model failure rate or show that a warning, experience memo
or automatic correction would improve a decision. Runtime integration and any
new model experiment remain outside this follow-up.
