# AGENTS.md

## Purpose and collaboration

This file is the small, durable repository constitution for Augnes. It owns
repository identity, collaboration, development, authority, safety, and
verification principles. Product doctrine, Core/protocol meaning,
implementation status, and evaluation belong to their active owners;
temporary program history belongs to supporting historical records.

- Task owners define the goal, acceptance criteria, scope, non-goals, invariants,
  authority, required evidence, total budget, and stopping conditions at a scale
  appropriate to the task. Reviewers independently audit source and evidence.
- Contributors own current-source inspection, implementation search, file,
  function, and test choice, implementation, verification, and Draft
  pull-request creation within their authorized scope.
- Issues and pull requests constrain outcomes and invariants. Proposed methods,
  files, and tests are revisable on evidence unless an explicit scope limit,
  current compatibility contract, or authority boundary fixes them.
- Implementation and verification do not grant user-decision, repository
  approval, or merge authority.

These responsibilities apply to human and automated contributors. Versioned
repository contracts remain the reference for development and review.

## Repository and workspace identity

- The sole current repository is `hynk-studio/augnes`. The registered reference
  installation and deciding verification host are defined by the
  [Local Canonical policy](.github/LOCAL_CANONICAL_VERIFICATION.md).
  Verification-only linked worktrees require explicit admission under that
  policy; they do not change installed-production identity or grant adoption
  authority.
- Use the checkout authorized for the task. Isolated development, including
  authorized Codex Cloud work, may inspect source, implement changes, run
  focused development tests, and create branches, commits, pushes, and Draft
  pull requests within scope. Development feedback is not actual reference-host
  integration evidence or a Local Canonical receipt; checkout access grants no
  additional production, provider, deployment, or merge authority.
- Historical repositories and retired workspaces, including
  `hynk-studio/augnes-perspective-lab`, remain provenance and rollback material
  only. They grant no current development, project, execution, verification,
  provider, or GitHub-write authority.
- Before repository work and again before deciding verification, resolve the
  exact repository root, origin, branch, `HEAD`, base, and clean/dirty
  worktree state. Stop on a mismatch.
- Preserve unrelated user work. Do not reset, stash, discard, overwrite, or
  relocate it to make a task or verification pass.
- New development, issues, pull requests, and verification target only the
  current repository. Historical links remain historical and must not be
  blanket-retargeted.
- Checked-in source and runtime behavior are the truth for what is implemented.
  Git history is the primary archive.

## Active authority owners

Read only the owners relevant to the task. Start with the
[authority map](docs/vnext/00_AUGNES_VNEXT_DOCUMENT_INDEX.md) when ownership is
unclear.

- [README.md](README.md) owns the product entry and supported usage.
- [Product and continuity doctrine](docs/vnext/01_AUGNES_VNEXT_MASTERPLAN.md)
  owns product identity, cross-surface meaning, complexity compression, and the
  product feature-change test.
- [Architecture and protocol](docs/vnext/02_AUGNES_VNEXT_ARCHITECTURE_AND_PROTOCOL.md)
  is the sole semantic owner for Core records, persistence, lineage, evidence,
  proposals, decisions, Transitions, execution authority, and provider-neutral
  protocol boundaries.
- [Implementation and sequence](docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md)
  owns completed, current, next, later, research, and compatibility status.
- [Evaluation and maturity](docs/vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md)
  owns correctness, product-continuity, maturity, outcome, and usefulness
  evaluation.
- The [reduction policy](docs/REPOSITORY_REDUCTION_SCOPE.md) applies only to an
  explicitly authorized retention, reduction, or deletion task.

Implementation contracts, operator manuals, research, compatibility material,
fixtures, closeouts, and historical plans may constrain their bounded surfaces.
They do not silently override an active owner or create current authority. An
unknown conflict fails closed: preserve current behavior and data, record the
uncertainty, and obtain separate authority before changing semantics,
compatibility, or runtime behavior.

## Development operating model

- Inspect current source before choosing an implementation. Prefer the active
  owner and current behavior over stale file, function, or phase prescriptions.
- Keep changes bounded, reversible, reviewable, and attributable. Do not widen a
  task because adjacent cleanup is convenient.
- Preserve current user data, behavior, compatibility, and recovery until an
  explicitly authorized replacement proves parity and rollback.
- Independent source-first audit, review, verification, investigation, and
  claim checking do not automatically require continuity priming.
- Resuming a registered local repository uses the
  repository-owned [current-continuity contract](docs/CODEX_CURRENT_CONTINUITY_V0_1.md)
  and [Companion tooling](docs/CODEX_MCP_AUGNES_BRIDGE_USAGE_V0_1.md).
  For a specified Web project or shared Web work, use its authenticated Web
  entry and the signed-in participant's permitted role. A handoff can use both
  routes in sequence; an unavailable source stays unavailable on its own route.

### Joint method improvement

For a method change or a claim of improved quality, capability, cost, latency,
reliability, or user burden, connect: observed loss or improvement opportunity
→ hypothesis → allowed change surface and resource boundary → development
iteration → observed behavioral/result change → next decision. An approved new
capability or simpler path can justify improvement without inventing a defect;
vague possibility alone cannot expand scope. Scale this to the task, without a
research form for ordinary fixes or documentation or universal search counts.

- Task owners and reviewers distinguish observation from interpretation,
  implementation or method failure, insufficient observation, and negative
  evidence. Contributors diagnose the actual path and may challenge a proposed
  cause, choose a simpler method, or find that no implementation is needed.
  Explain the expected behavioral effect and the evidence for continuing or
  stopping. Method exploration does not expand scope, authority, or resources.
- Keep development iteration, exact-source correctness verification, and fixed
  usefulness evaluation distinct. Read the
  [method-improvement evidence guidance](docs/vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md#method-improvement-evidence)
  for comparisons, exposure, burden, and next-decision reporting; existing
  verification, provenance, and deciding-run refusal rules still apply.

### Task delegation and execution accounting

Delegate the goal, allowed effects and cumulative budget. Contributors choose
methods, repair task-owned setup, test and open a Draft PR within that scope.
A different method, candidate, delegate or round carries the same consumption.
Count outstanding reservations once. Preserve exact grants, explicit limits and
stop instructions. A timeout leaves the outcome unknown. For an interrupted
run, preserve the reservation and fence the old writer before spending any
remaining authority. Resolve duplicate requests against the shared ledger.

### Bounded completion and problem response

Hold the affected action when evidence, authority or budget is missing. Continue
independent work within scope. Add a check when its answer could change the
decision. A shared verification change needs a recurring cost, a material
integrity defect or an unreliable required check. Count the work of diagnosis,
repair, verification and review in that judgment.

### Practical review and closure

Review the exact change, the observed result and its material effects. Use the
existing PR to share evidence across contributors. The task determines who
reviews it. An additional reviewer, sign-off or repeat run needs a question the
existing evidence leaves open. For a blocker, give its evidence, consequence
and resolution condition. Revisit accepted evidence when a change affects it.
Close review when the objective and applicable contracts are satisfied.
Acceptance and authority to merge remain separate.

## Durable technical principles

- Keep Core semantics provider-neutral. Provider-specific behavior belongs in
  adapters.
- Preserve zero-model continuity, review, decision, Transition, restore, and
  recovery paths. Model unavailability may remove enrichment, not Core
  correctness.
- Preserve project isolation; source and temporal lineage; idempotency and
  replay/stale-state refusal; credential safety; and migration, backup, restore,
  and recovery.
- Recommendation is not decision. Execution completion is not verified success.
  Candidate, projection, assessment, and research output are not accepted state,
  truth, a Core record, or authority. `ReviewDecision` is not an applied
  Transition.
- Semantic, execution, external-effect, and repository merge authority remain
  distinct.
- Automation operates only within its approved scope and grant. It may not
  expand budget, capability, semantic authority, execution authority, or
  external-effect authority.
- Do not persist raw prompts, hidden reasoning, raw provider payloads, broad
  transcripts, or secrets as durable product state by default.
- Retire current material only through a separately authorized, consumer-audited,
  proof-backed change.

## Authority and safety

- Never fabricate tests, evidence, IDs, receipts, observations, state changes,
  or pull-request state.
- Durable semantic changes and irreversible external effects require exact user
  authority. Host permission, model confidence, agreement, formalization, or
  execution completion never expands authority.
- Evidence is review material, not approval, publication authority, or merge
  authority.
- Do not merge, mark Ready, enable auto-merge, release, deploy, publish evidence,
  or change repository settings without exact user authority for that action.

## Verification

- Run focused checks owned by the changed behavior or documentation contract.
  Report exact commands and results, plus concrete reasons for skipped checks.
- Ordinary explanatory documentation needs exact diff review and appropriate
  content checks, not Local Canonical execution or a receipt. Authority/contracts and
  dispositions follow the documentation responsibilities in the policy below.
- Do not make explanatory wording, heading style, or PR-template length a test
  contract. Test executable behavior and actual machine-consumed interfaces;
  review document meaning directly. A documentation link alone does not require
  runtime verification or tests of unrelated implementation.
- For changes requiring deciding pull-request verification, ask the Local
  Canonical planner for the final exact head and follow the
  [Local Canonical verification policy](.github/LOCAL_CANONICAL_VERIFICATION.md).
- For a `verification-review` plan, choose evidence for the affected verifier
  behavior using the accepted base and the exact candidate. Use the reference
  host when the conclusion depends on its process, filesystem or installed
  state. Record the result in the PR. An explicit task or grant can prescribe
  a broader workload.
- A plan of `operating-policy-only` calls for the standalone document validator.
  For runtime changes, you may [propose registered checks for the risk in the diff](.github/LOCAL_CANONICAL_VERIFICATION.md#choosing-checks-for-a-reviewed-change).
- Deciding evidence binds the exact clean repository, origin, base, head,
  environment, selected plan, and completed cleanup. It does not transfer to a
  different source head or environment.
- Repository-owned process tests must use bounded lifecycle and cleanup owners
  and leave no owned process, port, database, runtime-state, or temporary-file
  residue.
- Do not retry a failed exact-head deciding run merely to obtain a pass. A
  source change creates a new verification target; when deciding execution is
  applicable, it requires a new deciding run. The Local Canonical policy permits
  at most one linked recovery invocation for a frozen candidate only after a
  substantiated infrastructure cause has been corrected and verified. Product
  failures, unknown timeouts, safety violations and cosmetic commits do not
  reset or acquire that allowance. The policy's separately authenticated
  [prospective-requalification path](.github/LOCAL_CANONICAL_VERIFICATION.md#explicit-prospective-requalification-after-a-settled-watchdog-failure)
  can authorize a new bounded verification decision after a supported settled
  watchdog failure without claiming a repair. It neither replenishes recovery
  nor changes the historical result, required evidence or issued grant limits.
- Repeated focused checks can diagnose intermittent behavior within the task
  budget. Retain the outcome of every run and report the series together.
  An admitted run interrupted before its terminal receipt remains spent with
  an unknown outcome. The [interrupted-attempt procedure](.github/LOCAL_CANONICAL_VERIFICATION.md#interrupted-attempts-without-a-terminal-receipt)
  can admit a separately authorized successor after the old execution is fenced.

## Pull requests

Use the user-authorized branch, stage only intended files, and keep the pull
request Draft unless the user explicitly authorizes otherwise. Report the
changed files, user/workflow and authority impact, data/Core/execution/
compatibility impact, focused checks, planner-selected exact-head verification
when applicable (otherwise state why it is not applicable),
skipped checks, and unresolved risks. Ready, merge, and auto-merge remain subject
to the explicit authority requirements above.
