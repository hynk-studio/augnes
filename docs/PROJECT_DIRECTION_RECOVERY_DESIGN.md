# Recovery design for historical project direction conflicts

This proposal covers parent conflicts and forks from before
[#1900](https://github.com/hynk-studio/augnes/pull/1900), as well as conflicts
introduced by later decisions against earlier task bindings.
The [database lifecycle](DATABASE_ACCESS_LIFECYCLE.md) and the existing
[direction validator](../lib/vnext/persistence/project-direction-store.ts)
remain authoritative. This document introduces no runtime exception, new
record kind, repair command or permission to replace a database.

## Decision to make

Recover a verified earlier checkpoint **in isolation** when one is available.
Preserve the complete conflicting history for review. A successful restore
only establishes that the selected checkpoint can be reopened. An operator
still needs to decide what should govern future work and how to handle all
later changes. An unresolved history can remain on hold indefinitely.

Three conditions require different evidence.

| Condition | What to show | What stays unresolved |
| --- | --- | --- |
| A child references one parent decision but the inclusive historical cutoff now selects a different one | Child ref, original parent ref, applicable grant and slot, conflicting parent ref, both timestamps and insertion positions | Whether to keep the earlier basis for future work or propose a new direction after reviewing affected children |
| Two decisions in one project name the same predecessor and revision | Both immutable refs and their dependencies, including later grants, returns, bindings and resulting work | Which intent, if any, the owner wishes to carry forward |
| A task binding without a `basis` field names a decision that is no longer effective at the packet generation time | Binding ref, packet ID and fingerprint, generation time, original and conflicting decision refs, timestamps and insertion positions in the same project and workspace | Which work relied on the earlier direction and whether future work needs reconsideration |

Neither timestamp nor insertion order determines the owner's choice. A
later decision cannot repair an already invalid historical prefix. Do not
backdate a row, renumber a branch, change a parent link, remove a record,
or transplant a withdrawal into a different history.

## What the synthetic cases establish

The parent and fork cases use the writer at `ec1c79fa` and the reader at `583f3d20`.
Ordinals below are illustrative positions in individual fixtures. A recovery
decision must use the exact scoped content references.

| Case | Earlier checkpoint | Later observations | Consequence |
| --- | --- | --- | --- |
| Parent decision at −1 ms or 0 ms relative to child 5 | Rows 1–5 | Child 5 names parent 1 through grant 4. The inclusive cutoff now selects parent 6. | All six records can be individually valid while the parent history fails. |
| Parent decision at +1 ms | Rows 1–5 | Child 5 still resolves to parent 1. | The normal six-row history passes. A later parent alone is insufficient to flag a conflict. |
| A clock rollback from +40 ms to +20 ms | Rows 1–2 | Decisions 2 and 3 both claim revision 2 with predecessor 1. | Selecting the latest recorded time or last insertion would silently choose a branch. |
| Equal-time conflict followed by a withdrawal | Rows 1–5 | Row 6 conflicts with child 5. Row 7 withdraws grant 2, which authorized **child 3**. | Reviewing only child 5 misses a valid withdrawal elsewhere in the workspace. |

The last case returned success for both operations. Restoring the five-row
checkpoint twice left both old direction credentials suspended with their
token hashes cleared. Neither restored image contained the later withdrawal.
[Renewal](../lib/vnext/runtime/project-direction.ts) issues a fresh grant.
A suspended credential cannot stand in for the missing withdrawal history.

A separate case uses a first decision and task written at `1a07e145`.
After migration, the two direction records and the task packet still match
their original fingerprints. At `ebc3478e`, a new decision dated 1 ms before
or exactly at the binding time displaced the original decision at the
inclusive cutoff. The resulting history failed validation, startup and
manual backup. A decision 1 ms later preserved that history. The write
guard now rejects both conflicting times. Existing conflicts still require
review. Never add a `basis` field to reinterpret an earlier binding.

## Proposed read-only assessment

1. Use a consistent, isolated snapshot with known provenance. Preserve the
   original store and required local files separately. A copy of a live
   SQLite main file alone may omit committed WAL data. Stop if a coherent
   snapshot or the application scope cannot be established.
2. Bind the assessment to the source image digest, schema, validator revision,
   workspace, and the verified checkpoint ID and payload digest if present.
   Inspect every workspace independently. A database replacement affects
   all projects, including those with no direction conflict.
3. In one read transaction, count and enumerate every immutable direction row
   by ordinal. Validate each scoped reference with `readDirectionRecord`.
   Compare counts, exact bodies and references, then apply the existing
   complete-store checks. Keep separate results for individual record
   validity, per-project chains and whole-history validation. An incomplete
   scan, bad binding, missing reference or foreign scope blocks selection.
   A diagnostic may enumerate other findings, but must retain each failure.
4. For every child, compare its named parent, the parent visible when the
   child was appended, and the inclusive cutoff over the final store.
   For a binding without `basis`, verify the packet identity, fingerprint
   and generation time, then compare its named decision to the effective
   decision at that time in the complete scoped history. For a binding with
   `basis: "selected_direction"`, verify the packet's selected source instead.
   Identify forks by workspace, project, predecessor and revision. Follow
   grants, creation slots, continuations, principals, uses, proposals,
   returns, revocations, task bindings and referenced packets in both
   directions. Account for all grants and withdrawals independently of the
   conflict graph. Match by reference even when local ordinals differ.
5. Compare the whole source against the candidate checkpoint. List retained,
   source-only, checkpoint-only, changed and unresolved items by scope.
   Include selection changes, external obligations and the status of local
   file bodies. Separate expected restore-time changes from business data.
   A divergent checkpoint is not a proven prefix. Missing evidence must be
   visible, never represented as a count of zero.

Use existing ownership limits during diagnosis. The ordinary 512-row
allowance, the complete 1,024-row bound, outstanding withdrawal reservations
and continuation prefix checks still apply. Each `prior_history_ref` binds
all preceding references for that project in insertion order. A bounded
diagnostic that cannot account for the complete set reports incomplete.
Keep private references in the local assessment. Exclude credentials,
tokens, raw private content and local paths from shared summaries.

## Review and recovery boundaries

| Step | Required evidence | Allowed outcome |
| --- | --- | --- |
| Preserve | Coherent source, identity and digest | Read-only assessment or hold |
| Verify candidate | Same application scope, verified backup ID and payload, exact comparison | Restore into an empty isolated target, or hold when unavailable |
| Review intent | Source and target digests, exact conflicting refs, affected scopes, current authorities and all later obligations | Record a proposed future intent, defer or reject both. No change to the historical record. |
| Verify recovery | Standard validation, startup preparation, full required reads, new verified backup and a second isolated restore | Record which checkpoint and histories passed and what would be lost |
| Decide separately | Explicit owner decision tied to the reviewed images, exact outstanding differences, rollback evidence and any required separate grants | Consider a replacement or future work in a verified scope. No automatic activation. |

Refresh the assessment if either image, the chosen scope, the owner,
a dependency or an authority changes. A decision about future intent
does not authorize rollback, grant renewal, a new external call, or replay
of an uncertain effect. Keep grants suspended and work isolated until
outstanding withdrawals and unresolved effects are reconciled. If the
owner later wishes to adopt an intent, use the ordinary proposal and
decision path against a valid current predecessor. Preserve evidence of
every branch independently. A fresh decision cannot recreate lost history.

## Acceptance checks for a future implementation

- Reproduce the four rows of cases above. Distinguish a true fork from a
  parent cutoff conflict and from the +1 ms control. Report the unrelated
  withdrawal even if whole-history validation stops at an earlier error.
- Reproduce the earlier task binding across migration. Identify the
  conflicting cutoff at −1 ms and 0 ms. Confirm the +1 ms history remains
  valid, and distinguish explicit selection and packets without a binding.
- Include multiple projects and workspaces, a concurrent change, tampered
  content, missing dependencies, a divergent or absent backup, continuation
  prefix damage, a saturated store and an outstanding withdrawal. Each
  incomplete or ambiguous case must block selection.
- Require unchanged source bytes and backup digests. Compare immutable rows
  after each restore, check suspended grants, and verify that no new decision,
  grant, model call, queued execution or external effect occurred.
- Exercise refusal after a stale assessment or changed selection. Verify
  that each remaining authorization is independent, including when all
  recovery checks pass.
