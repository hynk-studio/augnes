# AGENTS.md

## Purpose and collaboration

This file is the small, durable repository constitution for Augnes. It owns
repository identity, collaboration, development, authority, safety, and
verification principles. Product doctrine, Core/protocol meaning,
implementation status, and evaluation belong to their active owners;
temporary program history belongs to supporting historical records.

- The task owner sets the outcome and grants the scope and resources it needs.
  Contributors choose methods and checks within that scope and may revise them
  as evidence changes. Honor explicit limits and existing contracts.
- Implementation, review and a passing check each carry only their assigned
  authority. A user decision or a merge requires its own authorization.

These responsibilities apply to human and automated contributors. Versioned
repository contracts remain the reference for development and review.

## Repository and workspace identity

- The sole current repository is `hynk-studio/augnes`. The registered reference
  installation and the deciding environments for each scope are defined by the
  [Local Canonical policy](.github/LOCAL_CANONICAL_VERIFICATION.md).
  On the registered Mac, a linked worktree used for Canonical execution needs
  explicit admission. Admission grants verification access only. The
  registered checkout retains its installed-production identity.
- Use the checkout authorized for the task. Isolated development, including
  authorized Codex Cloud work, may inspect source, implement changes, run
  focused development tests, and create branches, commits, pushes, and Draft
  pull requests within scope. A qualified checkout can supply deciding evidence
  for the behavior it actually exercises. Checkout access grants no additional
  production, provider, deployment, or merge authority.
- Historical repositories and retired workspaces, including
  `hynk-studio/augnes-perspective-lab`, remain provenance and rollback material
  only. They grant no current development, project, execution, verification,
  provider, or GitHub-write authority.
- Work against the intended repository and revision. Resolve a mismatch before
  editing that checkout or relying on its evidence.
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

Contributors may change the method within the task's scope and budget. Before
an experiment, name the decision it could change and check that the task can
distinguish the claim from a plausible alternative. When claiming improvement,
compare the relevant behavior, cost or user outcome. Record what changed,
what was verified and what remains undecided. Reuse existing evidence and
match [the evaluation](docs/vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md#designing-an-experiment-around-a-decision)
to the claim. The [method-improvement guidance](docs/vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md#method-improvement-evidence)
governs formal usefulness comparisons.

### Task delegation and execution accounting

Delegate the goal, allowed effects and cumulative budget. Contributors choose
methods, repair task-owned setup, test and open a Draft PR within that scope.
A different method, candidate, delegate or round carries the same consumption.
Count outstanding reservations once. Preserve exact grants, explicit limits and
stop instructions. A timeout leaves the outcome unknown. For an interrupted
run, preserve the reservation and fence the old writer before spending any
remaining authority. Contributors decide whether another run can change the
acceptance decision within that delegation. Seek a new decision when the work
would exceed its scope or an explicit limit.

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
  Report the result and any coverage gap that could change acceptance.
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
- Exempt every Mac-independent change from registered Mac verification. Close
  with sufficient evidence for the exact target in the applicable environment.
  Before requesting Mac time, identify the affected dependency, the observation
  that needs it and the relevant checks. For a mixed PR, reuse portable results
  and verify just the Mac-dependent behavior there. Resolve uncertain
  dependencies in source review. Full specifies the workload, not the host.
- For a `verification-review` plan, including changes to the selector, choose
  evidence for the affected verifier behavior using the accepted base and the exact candidate. Use the reference
  host when the conclusion depends on its process, filesystem or installed
  state. Record the result in the PR. An explicit task or grant can prescribe
  a broader workload.
- A plan of `operating-policy-only` calls for the standalone document validator.
  For runtime changes, you may [propose registered checks for the risk in the diff](.github/LOCAL_CANONICAL_VERIFICATION.md#choosing-checks-for-a-reviewed-change).
- Keep each original result bound to the revision, environment and checks it
  actually exercised. Show how it covers the exact candidate when reusing it.
  An admitted Canonical run also binds the clean checkout, origin, base, head,
  plan and completed cleanup in its receipt.
- Repository-owned process tests must use bounded lifecycle and cleanup owners
  and leave no owned process, port, database, runtime-state, or temporary-file
  residue.
- Do not retry a failed exact-head deciding run merely to obtain a pass. After
  a source change, check which observations still apply to the new target and
  run the checks needed to establish the missing evidence. An applicable Mac
  deciding run requires its own exact-head receipt. The Local Canonical policy permits
  a linked recovery for a settled infrastructure failure with a demonstrated
  remedy. Preserve product failures and explicit grant limits.
- Repeated focused checks can diagnose intermittent behavior within the task
  budget. Retain the outcome of every run and report the series together.
  An admitted run interrupted before its terminal receipt remains spent with
  an unknown outcome. The [interrupted-attempt procedure](.github/LOCAL_CANONICAL_VERIFICATION.md#interrupted-attempts-without-a-terminal-receipt)
  can admit another run under the original task delegation after the old execution is fenced.

## Pull requests

Use the authorized branch and stage the intended changes. Open a Draft PR with
the outcome and the evidence for accepting it. Include material effects or
unresolved questions relevant to that decision. Ready, merge and auto-merge
require explicit authorization.

The host that received the user’s instruction owns the transition. Match the
repository, PR, requested action and any conditions against that instruction.
Draft creation, a PR comment and passing checks confer no transition authority.
Use the host’s authenticated, structured GitHub action as the entry point.
If it is unavailable, continue the review and report the outstanding action.
Respect a permission refusal across transports.

Read the PR before acting. If the requested state already holds, report it.
For a merge, verify the applicable conditions and repository protections for
the current head, supply that SHA to the merge action, then read back the PR.
A changed head requires re-evaluating the applicable evidence before any new
attempt within the original delegation. Ready and merge are distinct grants.
Ready operates on the PR: check its head and state before and after. If the
user bound Ready to one exact commit, use a host action with an atomic head
condition or report that the available action cannot enforce it.
