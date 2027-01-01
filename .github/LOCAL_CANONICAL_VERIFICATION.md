# Local Canonical verification policy

## Purpose and authority

Augnes keeps its complete Canonical test capability in the repository. GitHub
remains source control, pull-request, review, and history infrastructure only.
GitHub Actions execution is intentionally absent. No pull request, push,
schedule, dispatch, reusable workflow, status fabrication, or other repository
event may start or impersonate verification compute.

For every change, the accepted-base plan determines what must be verified.
The affected production behavior and its dependencies determine where to verify it.
When the required observations can be made elsewhere, contributors must exempt
the change from registered Mac verification. Close PR verification with adequate
exact-target evidence from the applicable environment. This rule applies to
every subsystem, including executable, data, authority, dependency and packaging
changes. See [Choosing the verification environment](#choosing-the-verification-environment).

Pure documentation-only
changes are exempt from Local Canonical deciding execution and receipt
requirements after source/consumer review establishes their explanatory
responsibility. Markdown extensions alone do not establish that responsibility.
They still require
ordinary source review and any lightweight static documentation checks warranted
by the edited content. This policy records the Canonical environment and its
limitations. It does not claim that local evidence is stronger than independent
reproduction. Local Canonical does not publish evidence or write GitHub state;
any separately authorized repository action remains outside verification.

For changes confined to verification tooling, review the affected behavior on
the exact diff. This includes a change to the selector itself. Use the accepted
base to establish the workload and check the proposed classifier against
representative changes. Check existing product and packaging consumers in both
trees before treating a script as verification-only. Use the registered host for claims about its kernel,
sockets, installed services or shared resources. A product Full run is
appropriate when a product effect or an existing grant requires its coverage.

The registered Mac receipt preserves the established evidence vocabulary:

- exact repository identity
- exact base SHA
- declared base-to-head ancestry and, when available, authenticated current-main observation
- exact head SHA
- dirty-worktree status
- operating system and architecture
- Node and npm versions
- root, Apps and web-planning lockfile fingerprints
- selected plan
- selected responsibility owners and bounded phase inventory, when targeted
- each selected command and result
- finite duration
- cleanup and remaining-process result
- final pass or failure

A registered Mac observation describes that shared local host.
GitHub remains source control, pull-request, review, and history infrastructure only.

Explicitly user-authorized isolated Codex Cloud checkouts may inspect source,
implement changes, run focused development tests and static documentation
checks, and create branches, commits, pushes, and Draft pull requests within
task scope. An authorized cloud checkout may also supply deciding evidence
for the behavior it can exercise. Claims about the actual Mac installation
require observation there. The installed runtime and the default Mac execution
context use `/Users/hynk/code/augnes`. A registered worktree on that Mac can
qualify for verification only. The registered Windows host uses its own
authorized checkout. Inspecting a workload on Linux needs neither checkout.

## Repository-owned entry points

Quick runs feedback in an admitted checkout. To inspect Changed or Full for
an ordinary PR, set `PR` to its number and `BASE` and `HEAD` to the exact
40-character commit SHAs. With the dependency policy on the accepted base,
Changed and Full report the routing decision on Linux and macOS. On registered
Windows, a resolved product workload proceeds to native execution.

```bash
npm run verify:local:quick
npm run verify:local:changed -- --pull-request "$PR" --base "$BASE" --head "$HEAD"
npm run verify:local:full -- --pull-request "$PR" --base "$BASE" --head "$HEAD"
```

Routing precedes Mac admission. For a Mac-dependent check, supply the changed
path, observation and check IDs described in [Choosing the verification environment](#choosing-the-verification-environment).
Authority or contract changes and documentation dispositions use the applicable
static checks. Ordinary prose may use the documentation validator as feedback.

A successful Changed or Full execution on a registered host requires its
authorized checkout context and exact `origin`, locally available lowercase
base and head commit SHAs, and the following:

- the explicitly requested base is an ancestor of the distinct exact requested head;
- current `HEAD` equals the requested head;
- the worktree is clean before and after execution;
- the current host satisfies the Canonical platform and resource policy;
- the exact Canonical Node version is active through both the running process
  and `PATH`;
- every phase in the admitted execution scope completes in finite time with
  successful cleanup and zero remaining owned processes.

It never silently tests another commit. It never stashes, resets, cleans,
discards, or moves user source changes.

The ordinary PR lane observes `main` before responsibility planning through
`scripts/github-main-branch-transport.mjs`: a bounded authenticated `gh api`
GET, pinned to `github.com`, the canonical repository and `main`, without a
cached-response request. New integration-base v2 records qualify the declared
base/head range: a different or unavailable current main is informational and
does not block execution or fresh receipt validation. This does not claim that
an untested combination with newer main has passed. Local tracking refs do not
substitute for an authenticated main observation. Identical commits, unavailable
local commits and unproven ancestry still refuse before planning or phases.
Retained integration-base v1 records keep their original current-main admission
and stock requirements; historical receipts are never upgraded to v2. Existing
route-specific accepted-main authority bindings remain unchanged. No automatic
fetch, source integration, retry, or GitHub write is performed.

Admission and later receipt validation are observations at recorded times.
Validation re-observes current `main` when available and rechecks declared ancestry.
For v2 it reports differing/unobserved main as applicability information, separate
from validity of the exact tested range. Neither read reserves
the base or proves the eventual GitHub merge result: `main` may move after the
last read, and the later merge-time TOCTOU boundary remains unclosed here.

## Isolated verification on the authorized Mac

For an approved Mac observation, create a task-owned Git worktree registered
to `/Users/hynk/code/augnes` from the intended candidate. Set `MAC_PATH` to
the exact changed path, `MAC_OBSERVATION` to what the Mac must demonstrate
and `MAC_CHECKS` to the comma-separated registered check IDs that exercise it.
Run the worktree's own executor:

```bash
npm run verify:local:changed -- --pull-request "$PR" --checkout-context isolated-worktree \
  --base "$BASE" --head "$HEAD" --mac-dependency "$MAC_PATH" \
  --mac-observation "$MAC_OBSERVATION" --mac-checks "$MAC_CHECKS"
```

If the planner reports review obligations, inspect them and pass the exact
resolution with `--selection "$SELECTION"` when the review establishes product
checks. The same explicit checkout context is supported by Quick, Full and
receipt validation. There is no caller-supplied canonical anchor or arbitrary path
qualification. Admission resolves the physical checkout, exact origin, common
Git directory, registered worktree entry and backlink to the authorized Mac
checkout. Nested roots, path aliases, unregistered clones and non-Mac isolated
contexts fail closed. Exact clean head, declared base ancestry, Canonical Node,
host policy, and the applicable planner remain mandatory. Current `main` is
reported separately from exact-range validity for ordinary integration-base v2.
Retained v1 receipts and routes with their own accepted-base authority keep
their original requirements. The context is rechecked before each phase and
after execution.

Each lane owns its checkout and its three installed dependency trees, generated
build state, logs and receipts. Before mutation, the executor refuses aliased
mutable roots, external symbolic links, hard links not fully contained in audited mutable paths, and local
`.env` overrides (the checked-in `.env.example` remains allowed). Internal npm
binary symbolic links and fully accounted native-binary hard links within the lane
are permitted. The outer invocation receives a
private HOME, temp root, npm download/node-gyp caches, disposable database and
runtime state through the existing child-resource owner. Child tests retain their
own nested resources, browser profiles, loopback listeners and verified process
trees. On macOS the outer resource owner uses the system short temporary root,
keeping nested Unix-domain IPC paths within the existing platform limit. No
writable dependency or build tree is borrowed from another lane.

When the authority phase is selected, the executor copies only its five existing
migrated historical runs and their two authorization-consumption directories
from the accepted checkout's archive.
Copies have their own files and read-only permissions at the existing historical
reader paths. The original archive is read only; neither active state nor old
receipts are copied. An existing destination archive, aliases or missing inputs
refuse preparation. The existing resource owner removes only this invocation's
copy after child settlement. Receipts bind its source and content fingerprints,
invocation, unchanged before/after contents and cleanup. Historical assertions
and input provenance remain unchanged; this is fixture provision, not runtime
adoption or new historical evidence.

The isolated executor only observes the accepted Companion through its supported
read-only inspector before and after the run. Its private HOME prevents nested
build/suite wrappers from discovering or maintaining the installed service. An
isolated lane never pauses, restarts, reconfigures or adopts that service. A
changed observed service identity/lifecycle refuses successful qualification.
The inspector is loaded from the admitted accepted checkout, whose identity is
bracketed by that observation. Candidate-only source files and runtime floors
therefore do not require an installed adoption merely to inspect preservation.
The isolated inspector brackets one health/ownership probe round with the same
scoped service materials and loaded-job identity. Only the manager heartbeat
update timestamp is excluded from coherence comparison. Lifecycle, process,
runtime generation/instance, ownership and configuration changes remain refusals;
there is no retry, favorable-sample selection or grace period. A non-secret
observation diagnostic accompanies each lifecycle projection in the receipt.
Invalid/unavailable or incoherent evidence cannot establish preservation, even
when the coarse service fingerprint matches. Original receipts remain immutable;
new observations and a new candidate's complete run do not repair earlier runs.
The default canonical path retains supported maintenance/restoration for actual
installed-checkout mutation. Cooperating tasks must still coordinate production
handoffs and other shared mutable targets; this is not hostile same-user sandboxing.

Git objects/worktree registration, the read-only Canonical Node and browser
executables, operating-system resources and the host capacity directory remain
shared. Worktree creation, source integration and installed adoption are outside
the executor. No shared writable npm cache, browser profile, generated tree or
production database is a phase input. Never remove another task's checkout or
owner artifact to gain capacity.

## Node and platform policy

The Mac deciding profile uses the exact Node 24 release in
[.node-version](../.node-version) and the exact `CANONICAL_NPM_VERSION` in
[the environment check](../scripts/local-canonical-environment.mjs) on macOS arm64.
The executor fingerprints both files. It checks the Node on PATH, the executing
Node and the npm version independently. Run this from the checkout to see the pair.

```sh
node --input-type=module -e 'import { CANONICAL_NODE_VERSION, CANONICAL_NPM_VERSION } from "./scripts/local-canonical-environment.mjs"; console.log(CANONICAL_NODE_VERSION, CANONICAL_NPM_VERSION)'
```

[The source ranges](../package.json) cover patched Node 22 and 24 releases
with npm 10 or 11. Other compatible pairs can provide compatibility feedback.
A deciding run requires the exact pair before long phases.

The policy does not install a version manager, switch the system runtime,
invoke Homebrew, or modify global settings. For reproducible common-code checks, the prepared Linux x64 configuration
uses the same Node/npm pins. Record the actual runtime and any dependency
versions material to the claim in other environments.

For a toolchain update, change the exact pins that moved. When a security fix
raises a supported line's minimum, also update [the security floors](../plugins/augnes-operator/mcp/node-runtime-policy.mjs)
and corresponding package engines and locks. Review Node's bundled Undici
separately from installed packages. Companion accepts only supported Node 24
and retains its exact resolved path and v-prefixed version binding. Task-owned
binaries may be selected through PATH. Global replacement and installed
Companion adoption require separate authority.

When the selected Mac workload includes the Unit suite's Companion output observer,
the executor checks the active Node and its matching sibling `include/node`, then
compiles the candidate observer into a disposable directory with the fixture's
Clang arguments and five-second limit. Unit launches that Companion child with
the same physical Node even if npm adds another Node to its script PATH.
Preparation happens before taking a Mac slot, reserving an attempt or starting
service maintenance. For a missing or mismatched
header tree, prepare the matching Node distribution at the path reported by the
executor. With valid headers, inspect any compiler diagnostic against the candidate.
The probe supplies no phase coverage. The selected Unit suite still builds and
exercises the observer itself.

### Choosing the verification environment

Start with the accepted diff, its consumers and the applicable check inventory.
Use the existing PR to identify what each material change must demonstrate.
Reuse original evidence for the exact target. For portable work a reproducible
Linux checkout is the usual choice. Windows filesystem behavior needs the
applicable Windows filesystem. The registered Windows x64 executor runs its
ordinary Changed or Full command on that host, including the native helper
when selected. Hosted authentication or revocation needs the
actual service integration. A package or lockfile edit needs macOS coverage
only if a changed native ABI, installation path, platform-specific dependency
or other material behavior calls for it. A new module or file needs no
enrollment in a platform-exemption list.

The PR can finish once its review obligations and required coverage are met.
Use the original observed result, exact revision, actual environment and
what the check exercised. A product floor or explicit Full commission still
requires its coverage. For mixed changes, combine evidence by affected
behavior and reuse common results. Inspect conditional children and skips.
A green Linux suite cannot establish a Darwin-only path. Conversely, a suite
which bundles an unrelated Darwin check does not make the common behavior
Mac-dependent. Account for the required applicable children and identify any
platform-specific case excluded and why. Retain a real assertion failure or a
missing applicable observation as an open item. Investigate an uncertain
dependency before scheduling the affected work.

An optional recorder runs one existing Node or npm test in a separate clean
candidate checkout. Run its entry from the accepted base, with both commits
available and their tracked files fully materialized and visible to Git.
Use a receipt path outside both checkouts and take the fingerprint
from the original execution. For example:

```bash
node scripts/local-canonical-portable-check.mjs run BASE HEAD CANDIDATE scripts/test-bounded-file-signal.mjs RECEIPT
node scripts/local-canonical-portable-check.mjs validate BASE HEAD scripts/test-bounded-file-signal.mjs RECEIPT RUN_FINGERPRINT
```

The record binds one command, target, observed host, exit, output digests and
cleanup. Review its actual assertions and skips. Existing original logs,
validated receipts and observations on other applicable hosts can close the
same obligations without rerunning a command to create this record. The
overall PR decision belongs in its existing review.

For an accepted base with `environment_policy: affected-dependency-v1`,
`changed` and explicit `full` return the required coverage before taking Mac
ownership. In a Linux checkout or on the Mac, exit 2 with
`use_applicable_environment_evidence` directs the
contributor to that evidence. `use_static_evidence` directs documentation to
its validator. `review_required` carries unresolved source questions.
These routes execute zero Mac phases and consume zero Mac attempts.

Request a Mac execution only for an observation that genuinely requires macOS
or that installation. Identify the affected file (either side of the exact
diff), the dependency and observable consequence, and the registered phase
IDs that can demonstrate it. The corresponding install phase can establish
whether a Darwin install of a changed lockfile or manifest completes. If the
claim is that an optional native module is present and usable, observe the
module loading or exercising its native behavior as well. For example, a
change to the Companion service can require inspection of its consumers.
Record that review in the PR and set `SELECTION` to its exact-target file
selecting `operability`. That phase exercises Darwin LaunchAgent recovery
using a task-owned service:

```bash
npm run verify:local:changed -- --pull-request "$PR" --base "$BASE" --head "$HEAD" \
  --selection "$SELECTION" --mac-dependency scripts/augnes-companion-service.mjs \
  --mac-observation "Observe launchd restoring the test service after its manager exits" \
  --mac-checks operability
```

When the change includes verification tooling and a separate product
workload identified by the planner or by source review, inspect both the
tooling and its consumers. Record the
evidence in the PR and pass the exact-target `--selection` resolving the
reported obligations. Changed retains its minimum product coverage. Explicit
Full retains the complete workload.

Use comma-separated IDs for a Mac observation that requires multiple checks.
For mixed work the same command in Linux reports `use_focused_mac_evidence`
and the remaining checks. On the admitted Mac it runs the named checks and
their prerequisites under the existing checkout, capacity, service and attempt
controls. Successful execution exits 0 for the work performed. Its receipt
binds the Mac observation and actual phase inventory. A separate receipt
validation exits 2 with `valid_scoped_evidence: true`, `observed_checks` and
`other_checks` for a valid partial result. Combine that result with the other
observations in the PR. If a narrower existing test already establishes the needed behavior
within its normal resource controls, its original result can be reused.
A whole Mac run requires a dependency that covers its full workload.

Apply this rule to new assignments on adoption. Existing receipts, consumed
attempts and already authorized in-flight commissions retain their original
target, budget and reader. A base predating adoption keeps its historical
executor behavior. Its ability to start an old Mac command does not justify
a new commission.

## Mode selection

### Quick

`quick` is rapid Codex/developer feedback. It uses the installed dependency
trees and runs:

- typecheck;
- local executor identity/scheduling contracts;
- local receipt integrity/staleness contracts;
- the existing local Canonical lifecycle contract.

It does not install dependencies or run build, package, runtime, integration,
operability, or browser lanes. It may run on a dirty tree or noncanonical Node,
but its receipt is always `deciding=false` and `transferable=false`.
Typecheck runs `next typegen`, which writes shared generated state and consumes
installed dependencies. Quick therefore owns the same checkout boundary for its
phase sequence; it does not acquire production Companion maintenance or remove
the generated build tree. Read-only receipt validation and dependency-light
documentation/operating-policy phases do not acquire this checkout owner.

### Changed

`changed` invokes the existing planner with the exact pull-request base and
head:

```bash
node scripts/canonical-change-planner.mjs \
  --event pull_request \
  --base <exact-base-sha> \
  --head <exact-head-sha>
```

A `documentation-only` planner result requires no Local Canonical deciding
run and no receipt. Review the exact diff and run only content-appropriate
lightweight checks when useful (for example Markdown/link/private-path
validation). The existing validator remains available for optional feedback:

```bash
node scripts/validate-canonical-docs-change.mjs \
  --base <exact-base-sha> \
  --head <exact-head-sha>
```

It does not install dependencies or run unrelated runtime suites. If planning
fails or the exact range exceeds its input bounds, Changed stops before taking
a slot. Resolve the reported error or review the range before choosing checks.

Document responsibilities are distinct from runtime qualification:

| Responsibility | Selected scope and review |
|---|---|
| Ordinary explanatory documentation | `documentation-only`; exact diff and content review, optional standalone validator, no deciding run or receipt. Source search is a refusal screen, not proof of absent consumers. |
| Authority/contract documentation | `operating-policy-only`; exact-tree references and actual machine-consumed interfaces. Review material authority changes explicitly. No runtime Full Canonical merely for wording, file count, or delegation from another document. |
| Proven documentation disposition (path or anchor) | Incoming-reference validation against the proposed tree, plus owner/consumer/retention review. An anchor removal is reported even in an otherwise ordinary edit. No runtime PASS is claimed. |
| Unresolved consumer or disposition | `consumer-review` identifies the source to inspect and retains independently established product checks. Resolve each use before accepting the change. |

The existing change-owner manifest records audited documentation consumers and
one reference-safe supporting-analysis disposition family. Root `AGENTS.md`,
README, verification/reduction policy, and PR-template combinations retain
reference and interface checks. The root agent-instruction marker has real
hook/installer consumers and must remain intact. Document wording, heading style,
historical identifiers, and template length are not machine contracts. Tests
must exercise implemented security and authority behavior rather than assert
that explanatory prose contains prescribed phrases. vNext owners, including
the architecture owner, retain meaning review and reference checks.
The manifest identifies authority documents. A link from one of them receives
the ordinary exact-tree reference check. Unregistered dispositions, changes of
file type or mode, and unresolved readers are reported for review.

For some readers the manifest records the exact document and the reviewed Git
blob of the source that mentions it. A reader may fingerprint the document or
use the same filename for a fixture or generated output. The planner checks the
reader in both trees. If its implementation changes, review its use of the
document before updating the recorded blob. For example, the Web planning
integration test uses a section of the nested Web README as input, while edits
to the root README can take the static route.

For an authority/contract edit, run the standalone validator with
`--plan operating-policy-only`. It reads the exact Git tree and checks links,
anchors, private-path additions, and the documented commands and instruction
marker with actual consumers. Document meaning remains a review responsibility.
Do not require the repository-wide verification-code contract or unrelated
runtime tests for this static document edit. These checks need neither dependency
installation nor canonical-machine availability. An older, explicitly commissioned Local Canonical
operating-policy execution runs only this document validator. Its receipt describes static document feedback, not product runtime
qualification. Tests of the planner, executor, receipt, and verification code
remain in their own behavioral verification owners.

For a `documentation-only` path/anchor disposition, run the standalone validator
and record the owner/consumer findings. It checks unchanged incoming Markdown
links (including relative/reference-style links and anchors), changed outgoing
links, and private-path additions using exact Git trees. Unrelated pre-existing
broken links are reported separately. Locally available commit-pinned historical
links are checked at their pinned tree; unavailable pinned commits are reported
unverified, never rewritten to current source. Remote availability, unsupported
reference syntax, semantic correctness, dynamic use and retained external
consumers remain review questions. Unresolved material obligations block the
exemption; absence of a text match is insufficient. No permanent audit report,
new approval ritual, dependency install or runtime suite is required for this
reference proof.

The change planner considers every path in the exact base-to-head diff. An
`owner-targeted` plan requires a bounded responsibility for every runtime
change. The [owner manifest](../scripts/local-canonical-change-owners.v1.json)
defines the ordinary floors. Its first phase independently rechecks the plan,
runs `git diff --check`, and validates changed Markdown. The selected checks then prepare the dependency trees they use with sequential `npm ci` phases.

For edits confined to verification tooling and its planning rules,
`verification-review` asks for evidence of the affected verifier behavior.
An unresolved consumer yields `consumer-review` with the relevant source or
package command. Both results return `review_required` (exit 2) from Changed
before reserving an attempt. Mixed changes report their known product checks in `required_product_plan`. Inspect the sources in both revisions. A path in
an evidence record calls for checking that reference. A reader, product
command or packaged input calls for checks of the behavior that consumes it.
Record the resolved obligation and evidence in the PR. The standalone Markdown
validator accepts either plan for the static part of this review.

When the proposal changes the selector, its inputs or the verification entry
point, run the planner command above from a clean checkout of the accepted
base with both Git commits available. Confirm that checkout's HEAD equals the
accepted base before invoking Node. This starts the decision in trusted code.
A candidate-side preview may forward to the base after it loads its own
modules. Use that preview for development only. A base that predates a new
rule keeps its own result. Mixed product changes retain their product obligations.

#### Choosing checks for a reviewed change

A contributor or AI may read the diff, identify a failure that would change
acceptance, and nominate the smallest registered checks that exercise it. Use
the ordinary planner with no proposal when it already covers the change.
For an optional proposal, preview the result with
`node scripts/canonical-change-planner.mjs --event pull_request --base BASE --head HEAD --selection FILE`.
Changed accepts the proposal with `--selection FILE`. On a base with the
dependency policy, explicit Full also accepts `--selection FILE` when it
resolves the exact reported review obligations. Full retains the complete
workload.

Keep the file outside the checkout. The complete UTF-8 JSON file, including
whitespace, must fit in 4,096 bytes. Both formats use these six fields.

| Field | Value |
| --- | --- |
| `schema` | `augnes.verification-selection.v1` for ordinary or inline proposals, `augnes.verification-selection.v2` for compact review |
| `base`, `head`, `tree` | Exact commit SHAs and the head tree from `git rev-parse 'HEAD^{tree}'` |
| `checks` | One or more behavioral IDs from the manifest's `targeted_phase_order` |
| `reason` | A public-safe sentence describing the observed risk and what the checks establish |

The proposal selects from repository-owned commands. The planner adds every
applicable floor and counts an enclosing suite once. An independent source
review still checks that changed assertions exercise the intended behavior.
No model call occurs during execution or fresh receipt validation. Static
documentation retains its ordinary validator. Submit a runtime proposal only
when reviewing a runtime change.

The first additional responsibilities are recipient presentation and the
GuideBrief interaction component's registered Unit test. The former selects
web TypeScript, the recipient production bundle in a disposable directory,
the client's actual integration-test export, and the real succession Browser
journey. All four have distinct rows when run directly. Unit contains web
TypeScript, Integration contains the build and client check, and Project
Experience contains the same Browser operation. The GuideBrief regression
retains Unit alongside its product owner's checks.

Changes to the mixed recipient page or client need a reviewer to inspect the
exact diff for changes to transport, grants, storage and reconciliation. The
planner reports these paths together with the four registered product checks.

Read every entry in the unselected planner's `review_obligations` array.
Inspect the consumers, record the conclusion and coverage in the existing PR
and explain the relevant checks in `reason`. Then use one of these forms.

| Format | Value of `resolved_review_obligations` |
| --- | --- |
| v1 | Copy the entire array. Omit the field for an ordinary proposal with no review to resolve. |
| v2 | Copy the planner's `review_obligations_binding` object with exactly `count` and `sha256`. This field is required. |

Use v2 when the inline list would exceed the file limit. The planner and the
Changed and Full review reports show the binding alongside the full list for
eligible changes. Keep the exact base, head and tree. Any change to the
target requires a fresh comparison. Never shorten the list to fit.

For independent implementations, `count` is the positive number of distinct
obligations. The lowercase SHA-256 hex digest covers the UTF-8 bytes of
`JSON.stringify([schema, base, head, tree, review_obligations])` with the v2
schema string. Use the complete planner array in ascending UTF-16 code unit
order, without whitespace between JSON tokens or a trailing newline.
The planner reconstructs that array from Git before applying proposed checks.
It still requires the complete review to fit its 64 KiB summary. At that
boundary it may omit the optional binding from the display to preserve the
list. An older accepted planner retains its own formats and limits.

The binding records the scope of a review. It cannot establish that inspection
occurred, grant authority, waive separate verifier review, supply missing
accepted inputs or remove a registered product check. Changes confined to
the registered recipient tests may use an ordinary proposal for their four
checks. Explicit Full retains all seven permanent Browser phases. If the
accepted planner cannot represent the review, record it and the original
results in the PR and identify any outstanding required execution.

The original receipt binds the normalized proposal, executable phase
definitions and observed rows to the frozen inputs. A fresh validator derives
them again from the recorded proposal and exact Git trees. Ordinary recovery
retains the original selection under the same grant and attempt limits. Record
the selected count and outcomes separately from the unselected checks.
Private review and host evidence follow the usual PR handoff.

The six exact files registered to the explicit reuse-hook and operator-plugin
setup owners select three named checks: `codex-companion-discovery`,
`augnes-operator-plugin-setup`, and `codex-user-hook-migration`. These reuse the
complete existing unit children, including Apps SDK discovery/parsing and the
plugin test's hook consumers, through the same isolated runner and cleanup.
Each check has its own phase and receipt row; this is not an aggregate unit
PASS. These children use the root runner and Apps SDK, so prepare root and Apps. Full unit
retains all of these checks; a mixed owner requiring unit subsumes the named
checks. Shared hooks/configuration, MCP implementation, package changes,
renames, deletions, and unmatched paths retain their applicable classification.
For changes to verification machinery or selection, apply the accepted-base
review rule above; mixed product changes retain their product obligations.

Changed combines the checks of known product owners. Independent Browser
journeys contribute their own phases. An explicit composition mapping adds
Golden. Unknown paths, name-only risk matches, unsupported file changes and
unresolved document readers report their paths for review. For a mixed edit,
the review result also reports any established product floor, including Full
when an explicit shared product boundary requires it. Changed returns before
reserving a slot. The reviewer resolves the open obligation and arranges the
reported product checks under the task's grant.

An ordinary document adds no Browser phases. Full retains all nine non-Browser
phases and its applicable Browser inventory. Pull-request and push events
classify the same two exact trees.

The exact project-experience verification family has a separate targeted owner:
its Browser executable, private fixture builder, keyed result contract,
hydration boundary, and their focused tests. It retains typecheck, unit,
**authority**, and `e2e-project-experience` after the fixed validator and all three
clean dependency installations. Authority remains necessary because its
verification-policy contract consumes the Browser executable and enforces
fixture and lifecycle boundaries. This admission does not cover arbitrary
Browser scripts, shared fixture/lifecycle helpers, or owner manifests. The
[verification architecture audit](../docs/verification/VERIFICATION_OWNERSHIP_AUDIT.md)
records consumers, exclusions, comparative plans, and retained responsibilities.

The exact research sources for `hypothesis-cache-study` select Unit. Unit
registers the study test directly with a 10-second deadline and requires a
natural exit. Historical fixture witnesses still bind
`scripts/canonical-research-tests.v1.json` as an input to those witnesses.

For an executable deletion, copy, rename or mode change, inspect the old and
new consumers, packaging and compatibility. An unknown Browser owner records
the unassigned path and retains known journeys and the non-Browser product
floor. A path alone cannot expand an unresolved change to all seven journeys.

Invalid or unavailable SHAs and identical base/head are identity failures, not
permission to run another plan.

### Full

`full` selects the complete workload even if Changed would select fewer
checks. The exact planner still identifies any source review needed before
execution. Under the accepted dependency policy on Linux or macOS, the
command without a Mac requirement reports the route. A mixed change can
require Full coverage across environments while the Mac executes only its
named checks and their prerequisites.

The complete Full inventory uses the following commands. On registered Windows
it also builds the native identity helper with `npm run build:native:windows-identity`
after the installs and before typecheck.

```bash
npm ci --no-audit --no-fund
npm --prefix apps/augnes_apps ci --no-audit --no-fund
npm --prefix apps/web_planning ci --no-audit --no-fund
npm run typecheck
npm run build
npm test
npm run test:authority
npm run test:integration
npm run test:operability
node scripts/run-canonical-test-suite.mjs e2e-project-experience
node scripts/run-canonical-test-suite.mjs e2e-operator-review-control
node scripts/run-canonical-test-suite.mjs e2e-operator-native-host-execution
node scripts/run-canonical-test-suite.mjs e2e-operator-work-expectation
node scripts/run-canonical-test-suite.mjs e2e-operator-multi-candidate
node scripts/run-canonical-test-suite.mjs e2e-continuity
node scripts/run-canonical-test-suite.mjs e2e-golden
```

The executor represents each nested install by running npm with that app as its
working directory. The web-planning lock isolates Miniflare and workerd from the
native application's graph and historical package-reuse fixture. Its dedicated
dependency phase runs before consumers under the same checkout/maintenance
owner, has a finite bound, and is included in exact lock/receipt validation.
Existing test deadlines and historical fixture inputs remain unchanged.

Explicitly registered shared product boundaries retain their Full obligation.
Path fragments identify a review question about the affected responsibility.
For changes to the planner, owner
manifests, executor, receipt, evidence projection or their integrity contracts,
apply the accepted-base Changed rules above.

Focused integration and operability commands remain available:

```bash
npm run test:integration:operator
npm run test:integration:supporting
npm run test:operability:fast
npm run test:operability:recovery-validator
npm run test:operability:recovery-storage
npm run test:operability:supervisor
npm run test:operability:runtime-reconciliation
npm run test:operability:package
```

## Dependency and generated-state policy

The Next configuration explicitly disables `experimental.agentUpgrade`. Next
16.4 otherwise starts an advisory request during development startup even with
telemetry disabled. Managed source runtime startup retains its zero-network
behavior; dependency maintenance and agent invocation remain separately
authorized actions. Recovery and package checks keep their network guards and
zero-attempt assertions intact.

Package builds set `AUGNES_PACKAGE_BUILD=1` for the Next build only. The serialized
standalone config disables `experimental.isrFlushToDisk`, preserving Next's
bounded memory cache without promoting route seeds into the immutable package
inventory. Ordinary source builds retain their default cache behavior. Package
Start/recovery/Stop and handoff checks still require the complete file inventory;
runtime-generated route-cache files are not excluded from integrity validation.

### Historical package dependency preparation

Before a package handoff that uses the R8A fixture, or a registered execution
that includes Unit or Operability, run
`npm run prepare:historical-package-dependencies` in the task-owned checkout
under the exact Canonical Node/npm. This separate, bounded preparation installs
the merged #1118 root and Apps dependencies from four byte-pinned Git source
files. It retains an isolated historical artifact in
`.augnes-local-verification/fixtures/merged-r8a-dependencies/`; an existing
destination refuses instead of being overwritten. npm download/node-gyp caches,
HOME and children are disposable. A temporary npm configuration records exact
approvals for the historical install-script packages; historical source and
locks are never edited.

Integration uses the distinct durable-work predecessor `d9b6b56`. For an
execution that includes Integration, prepare its exact root graph with
`npm run prepare:historical-work-dependencies` under the
same Canonical Node/npm. Its two original source hashes and original tree are
fixed separately in `.augnes-local-verification/fixtures/durable-work-dependencies/`.
This is neither the R8A graph nor a current dependency superset. The historical
producer uses an independently copied, exact-lock view, with its own source and
installed-material checks before and after execution. Its provision manifest is
also an executor/stock execution input. Both preparation commands refuse an
existing destination; neither historical lock or product source is rewritten.
The executor reuses the provision readers after acquiring its checkout owner and
before service/build mutation or attempt reservation: R8A for unit/operability,
durable-work for integration. Missing or invalid preparation refuses without
starting phases or consuming an attempt; it never triggers automatic installation.

The R8A provision manifest binds the original commit/tree, four source hashes,
actual Node/npm/platform/ABI and complete installed-file identities. The
executor and separate stock reader bind this manifest as an execution input.
The package scenario revalidates source bytes, installed resolution, native
platform material, bins and file identities before copying disjoint historical
dependencies and again after the historical package build. The later genuine
old-to-current handoff separately validates the produced package and runtime.
No current package is relabelled as historical. The original strict normalizer and single-leaf
reuse rule remain unchanged; arbitrary supersets still refuse.

Package building and handoff retain their zero-network guards and existing
timeouts/assertions. Preparation is not handoff evidence. The generated artifact
is retained with the task's review checkout and original receipt while stock
validation needs it; it is not committed, uploaded or adopted. Remove it only
after its consumers settle and the corresponding review retention is released.

Current graphs record exact approvals for their currently resolved install-script
packages in `allowScripts`, including SQLite, esbuild and workerd. Review
these entries against the lockfile before installation. The pinned npm
requires `strict-allow-scripts` to default-deny unlisted scripts.

Before Quick, owner-targeted, Full, or any isolated-context phases, the executor atomically acquires
`.augnes-local-verification/checkout-owner.json` with exclusive creation. This
checkout owner is independent of Companion installed/live/stopped/absent state.
It spans dependency use/replacement, generated-state cleanup, and Companion
restoration. Companion maintenance still owns service pause/restoration and is
not the checkout exclusion mechanism.

Authoritative generated-state baselines are observed only after checkout
acquisition and, for canonical owner-targeted/Full, successful Companion maintenance
admission. Isolated contexts acquire private outer resources instead. The maintenance owner's own `before` observation defines the lifecycle
to restore. Root `.next` and generated Windows-helper cleanup use these in-owner
observations; unobserved/refused baselines remain `null`, not an asserted absence.
Both generated-state cleanup steps precede service restoration, and final shared
state is captured before checkout release.

The owner records only the contract, repository identity, opaque physical-checkout
fingerprint, random invocation identity, PID, hashed process birth identity, and
acquisition time. The executor retains an open file identity and a process-local
capability. Each phase and shared-state removal must still own that exact file;
finally cleanup verifies ownership before unlinking it. A contender cannot remove
another invocation's build state or lock, and failed acquisition remains failure
evidence. No broad process signalling, daemon, global machine lock, or path supplied
by lock metadata is used. Symlink, non-regular, redirected, replaced, oversized,
malformed, foreign-checkout, or unverifiable ownership artifacts fail closed.

A live owner's second invocation is refused immediately. Stale ownership is also
refused and retained for explicit bounded inspection/recovery; age or a missing/
reused parent PID alone cannot prove that all its children have stopped. There is
no automatic stale deletion or takeover. This is cooperative local exclusion,
not isolation against a hostile same-user process replacing filesystem entries.
Ordinary phase failure still releases ownership after bounded child settlement
and cleanup. If child settlement is unproven, generated state and the lock
artifact are retained, Companion maintenance is not released, and checkout
release is reported failed; a successor cannot replace
the inputs of possibly surviving children. Concurrent attempts use distinct
random-suffixed receipt/log names, including failed acquisitions.

Quick treats installed dependencies as feedback inputs only. Documentation-only
changes require no Local Canonical execution. Operating-policy-only changed
execution does not consult or replace installed dependencies.
Executing the complete Full workload replaces the root, Apps and web-planning
installed trees through sequential `npm ci` operations against their committed
lockfiles. A Mac running a subset prepares the trees required by the named
checks. Targeted checks take the union of their required trees. The reuse
family needs root and Apps. Standalone Web typecheck and build need root and Web. The deterministic
client check uses Node built-ins and tracked source and needs no install. The shared suites and Browser retain all three. The clean preparation phases precede every
dependency-consuming targeted owner, are recorded in the fixed planner phase
inventory, and must pass for the receipt to be deciding. A stale, foreign,
locally polluted, reused, incomplete, reordered, or unattested installed tree
is not deciding input. The planner's explicitly registered package, build
and distribution inputs, including the root, Apps and web-planning manifests
and lockfiles, retain their Full workload. A Darwin-specific installation can be observed with
the install phase for the changed project. The remaining checks still need
evidence in their applicable environments.

Canonical-checkout npm download-cache reuse is permitted to avoid unnecessary transfer;
isolated invocations use private disposable caches. Neither caches nor pre-existing
installed trees are deciding authority. Dependency
preparation failure is a verification failure. Root and nested lockfile SHA-256
fingerprints are recorded in every receipt.

The ignored root `.next` directory is repository-owned generated build state,
not exact-head source evidence. Before both Full Canonical and owner-targeted
execution, the executor accepts only the exact bounded root `.next` directory
and removes any pre-existing entry before a deciding phase runs. A symlink,
non-directory entry, or path outside that boundary fails closed without
following or modifying the external target. After phases and before Companion
maintenance release, the executor removes any newly generated `.next` while it
still owns the checkout and applicable runtime-maintenance boundaries and verifies that the path is absent
at that execution-cleanup boundary. Removal failure or residual state makes the
run non-deciding and invalidates its receipt. The executor then restores the
exact prior Companion lifecycle. A previously live or starting exact-checkout
Companion may create fresh exact-head runtime `.next` state after successful
restoration to `live`; the receipt records that final observation separately,
and it is not input to or
residue from a deciding phase. Optional documentation validation and
operating-policy-only execution remain dependency-light and do not touch
`.next`. The executor never
uses broad `git clean` or deletes unrelated files. Existing Canonical children
continue to own their bounded OS-temporary resources; the executor does not
create another checkout or Git working copy.

Next.js also owns the ignored root `next-env.d.ts`. `npm run typecheck` runs
`next typegen` before `tsc --noEmit`, so a fresh tree receives the required
generated declarations. Development and production generation may refer to
different internal route-type paths under `.next/dev/types` and `.next/types`;
both remain included by `tsconfig.json`. The generated declaration is not
exact-head source evidence and is not committed. This does not relax identity
checking: any unrelated tracked mutation still makes deciding verification
fail after execution.

The distributable-package compatibility guard compares the root and nested
dependency graphs with their merged baseline. At `packages[""]`, it retains an
explicit allowlist of dependency-bearing declarations, including dependencies,
development/optional/peer dependency declarations and metadata, bundled
dependencies, and workspaces. Root application version and unrelated root
toolchain-policy metadata such as `engines` are not dependency-graph identity.
All non-root package entries—including resolved versions, integrity,
optionality, and platform metadata—remain exact.

## Shared-Mac scheduling and resources

The Mac is a shared development and verification host. Independent admitted
checkouts may overlap; within each invocation the existing scheduling remains:

- all outer phases run sequentially;
- dependency, build, database, package, recovery, supervisor, runtime
  reconciliation, listener-port, process, and browser ownership never overlaps
  on the same mutable target;
- core and continuity E2E never run concurrently within one invocation;
- the existing integration runner alone retains its proven maximum-two isolated
  groups, `operator-process` and `supporting-serial`;
- after an observed child acceptance failure or runner error, integration admits
  no further child or group. Already-started work settles under its existing
  deadlines and cleanup owners, retaining secondary failures. The group log and
  failure inventory distinguish selected, started, settled, completed, failed,
  and unstarted children; unstarted children are never successful results.
  Completed means a structurally complete returned result, not accepted success
  or complete cleanup. Rejection proves settlement only. Every selected child
  must complete and pass the shared acceptance owner for a successful run;
- each Canonical child keeps its own HOME, temp root, database, and runtime
  state;
- existing measured child timeouts, heartbeats, zero-network guards, process
  tree termination, stream closure, and exact cleanup assertions remain owned
  by the current runners.

Full and owner-targeted invocations on the Mac acquire a bounded host-capacity
slot before publishing their physical-checkout owner, so a refused contender
cannot briefly disrupt existing lanes as an unaccounted canonical owner. At least 10 logical CPUs and
24 GiB physical memory admit at most two heavy lanes; smaller supported hosts
admit one. Current free disk must cover the existing 15 GiB budget per admitted
lane. The slot uses the same exclusive file, physical identity and process-birth
owner as checkout exclusion; it is not a queue or a throughput guarantee. A live owner and a validated marker whose process birth identity is no longer
present each occupy one slot. Admission may exclusively acquire another free
slot within the same host budget. It retains existing markers, including those
with unsettled consumers. An unreadable or mismatched marker refuses admission
in either slot order. A canonical-checkout owner not accounted for by a capacity slot
(such as an older executor or a runtime handoff) also refuses concurrent admission.
If an owner releases between an exclusive-open collision and inspection, the
allocator may try the confirmed empty name once more and continue to another
enabled slot. A replacement with a different physical identity requires a fresh
admission decision.
Quick and static feedback do not consume a heavy slot, but still obey applicable
checkout ownership. Uncontrolled outside host load can still fail fixed timing
gates; no deadline or assertion changes are permitted to obtain a parallel pass.

On the registered Mac, `npm run verify:local:slots -- inspect` reports each
physical slot, counts for the enabled slots, disk headroom, and whether the
canonical checkout owner is accounted for. A refusal identifies its scope and
reason. Inspection is read-only. Its free count is a snapshot. Admission still
has to acquire a slot exclusively. For a verification-only worktree, append
`--checkout-context isolated-worktree` to either slot command.

After its consumers and resources settle, the canonical verifier records
the original marker bytes, file identity, slot and invocation before releasing
its marker. If the owner exits during this final step and leaves the marker in
place, inspect the slot and run
`npm run verify:local:slots -- recover --slot N --owner OWNERSHIP_ID`.
Recovery requires both the named owner's settlement record and its matching
physical marker with a verifiably departed owner. It atomically archives that
marker and reports the archive location. Repeating the command verifies the
existing archive even if a successor has acquired the slot. A mid-run exit or
an older marker without settlement evidence remains quarantined. Recovery
operates only on the named slot. Checkout ownership, originals, attempts and
receipts retain their independent disposition.

SIGINT/SIGTERM cancellation stops new phase admission and invokes existing bounded
verified-process-tree settlement for the current phase. A cancelled run stays
failed. Its cleanup cannot touch another checkout, capacity slot or child resource.
Unknown settlement retains resource and ownership artifacts and records failed
cleanup; a successor must not infer release from process age or disappearance.

Browser preferred-port allocation is a bounded loopback probe, not a runtime
reservation. It keeps at most 20 probes and three distinct role ports within
the supervisor's accepted preferred-port range. When the OS returns one of the
upper 20 ports, the next probe explicitly binds that candidate minus 20; merely
transforming an unprobed number does not establish availability. That probe
consumes the same budget. An occupied fallback remains unavailable; independent
probe and cleanup errors fail closed. Every probe closes before launch, and the
existing supervisor still owns later runtime collisions. No delay, Browser retry
or enlarged search budget is introduced.

The sanitized `browser_port_allocation.v1` diagnostic retains probe order,
requested/observed port numbers, selection or rejection reason, failure stage,
allowlisted error codes and cleanup outcomes. It excludes raw errors, paths and
environment material. Allocator-owned evidence survives initialization failure
before a lifecycle is returned, including in navigation-diagnostic child output.
Secondary cleanup failure must not replace the primary failure or be reported
as complete cleanup. Allocation failure remains distinct from navigation or
later launch failure. A new local reproduction or deterministic control does not
reconstruct an unavailable historical candidate sequence.

The full surface and every owner-targeted plan require
at least two logical CPUs, 8 GiB physical memory, and 15 GiB free
repository-volume disk before dependency or long phases. Quick,
documentation-only, and operating-policy-only execution require at least 1 GiB.
The receipt records
logical CPUs, physical and observed free memory, and disk before and after.
Resource, thermal, process, memory, disk, or cleanup failure is not suppressed.

macOS `caffeinate` availability is recorded, but this version does not invoke
it. No background service or global sleep setting is created.

## Local receipts and logs

The executor writes its JSON receipt at run finalization under:

```text
.augnes-local-verification/receipts/
```

Planning and review routes return their decision before opening a receipt or
phase log. Detailed logs from executed phases remain local under:

```text
.augnes-local-verification/logs/
```

Both locations are gitignored. Phase logs are limited to 2 MiB each; ordinarily
five log-run directories and twenty receipt files are retained. Active runs and
explicitly pinned review evidence are exceptions to these ordinary bounds and
are never evicted to make room. Every deciding attempt family pins its original
run. Pinning is checkout-owned and records only a run identifier and reason;
unsafe pin files or aliases refuse pruning. Pins are not an archival service or
permission to remove historical evidence. The harness
creates only real directories inside the authorized repository and refuses
symlink redirection. Generated receipts and logs are not committed because
they are execution artifacts, may become stale, and are not source authority.
Retention pruning runs only while holding the checkout owner; refused contenders
and dependency-light feedback never prune an active owner's artifacts. The next
checkout-owned invocation applies the existing retention bounds.
The current run's log directory is explicitly protected regardless of mtime and
counts toward the five-directory bound; only the remaining slots use newest-first
retention. Refused checkout acquisition creates no phase-log directory and still
writes a failed-attempt receipt.

The public-safe receipt includes:

- schema and receipt version;
- receipt version 4 verification context (canonical or admitted isolated worktree),
  physical checkout/anchor/common-Git fingerprints, invocation-bound phases,
  capacity ownership and private-resource cleanup;
- integration-base admission: requested base/tested head,
  authenticated repository/branch/SHA observation, observation/check times,
  equality/ancestry results, and refusal reason;
- checkout ownership requirement, acquisition/release results and times, opaque
  checkout/invocation identities, and failure reason;
- repository identity, exact origin, base/head, branch or detached state, and
  clean/dirty state before and after;
- selected mode, planner event/result, selected plan, responsibility owners,
  targeted and Browser phase inventories, and deciding/transferability state.
  A scoped Mac receipt also identifies the Mac requirement and records the
  phases it actually executed.
- operating system and version, macOS build on Darwin, architecture, and
  required and observed Node/npm versions.
- a random local pseudonymous machine fingerprint stored independently of
  hostname, username, serial number, hardware UUID, or account path; isolated
  contexts use the authorized anchor's machine identity, not a newly invented host;
- bounded CPU, memory, disk, browser-availability, and sleep-prevention facts;
- root, Apps and web-planning lockfile SHA-256 fingerprints and dependency policy;
- executor version, source-file inventory, and source SHA-256 fingerprint;
- versioned execution-input classification, source tree and selected-input
  bindings, bounded observations, first fault and separate outcome dimensions;
- append-only attempt lineage and any substantiated infrastructure repair;
- actual Browser executable identity at launch/settlement and agreeing owned
  HTTP/CDP runtime version for every actual consumer, including integration and
  nested navigation controls; exact counts are frozen and availability is not use evidence;
- every selected phase, public command, start/finish timestamps, finite
  duration, exit status, timeout state, cleanup state, and remaining owned
  process count;
- final cleanup, result, reason codes, and limitations.

It excludes absolute private paths, usernames, hostnames, serial numbers,
hardware UUIDs, environment dumps, credentials, tokens, prompts, model output,
raw command output, database contents, provider material, and hidden reasoning.

The receipt is serialized with recursively sorted JSON keys. SHA-256 over the
receipt excluding its `integrity` member provides a deterministic content
fingerprint. This proves content integrity for the local artifact and binds its
claimed local provenance. It is not a signature and provides no independent
trust or third-party attestation.

## Validation and staleness

### Classified inputs and outcome dimensions (receipt version 4)

The [consumer map](../docs/LOCAL_CANONICAL_INPUT_CONTRACT.md) identifies the
controller, authenticated transport, dependency, suite, native-fixture and
Browser boundaries. The executor freezes `augnes.local-canonical-inputs.v3`
before the first phase. Its fingerprint binds declared source/tree, executor,
selected environment and phase inventory. Isolated children still use the
existing strict environment filter and private HOME/temp/cache/database/runtime.
Neither private HOME nor a configuration key's name alone establishes exclusion.

Execution inputs, safety resources, proven non-consumed ambient context and
unknown relevance have different dispositions. On the audited isolated
model-free path, the shared developer `~/.codex/config.toml` is observed but
not consumed by the selected controller, phases or descendants. Version 3
therefore binds its location, presence, regular-file/single-link resolution,
device, mode, owner/group and ACL/file-flag/extended-attribute identity; its
content hash, size, inode and timestamps remain diagnostic observations. This
includes non-preference remainder changes: no lost historical edit or writer
is inferred. Preparation/admission, monitoring and stock reconstruction use the
same effective identity, including the existing incidental executable metadata
rule. The complete raw observations remain separately bound in each receipt.
No other ambient or unknown resource receives this exclusion. Consuming and
unknown paths remain conservative; task-owned configuration, instructions,
credentials, transport, source, tools, workload, Browser and Companion protections
remain binding. Source changes introducing a consumer require renewed review
of the consumer map and its controls. No rule authorizes writing preferences,
copying credentials, launching a model or changing installed services.

For the audited isolated inventory, a newly declared `git-config` resource may
carry `gitTracking.policy = isolated-current-branches-v1`. This versioned role
binds both actual checkout branches and all remaining configuration bytes while
excluding only a complete, unique foreign branch section containing the two
plain upstream-tracking entries. All remotes, current/anchor branch settings,
credentials/transport, hooks/filters and mixed changes remain protected. Actual
effective configuration origins and both branches are reobserved; external
system/global inputs and path/permission identity remain binding. An existing
worktreeConfig extension additionally binds each checkout's complete worktree
configuration, including absence; this reader never enables or edits it. Includes,
conditional includes, unknown extensions, environment overrides, ambiguous
syntax/origins or incomplete observations cannot acquire the projection. The
consumer map defines its finite tested scope; broad/unknown consumers retain
whole-file protection. Earlier declarations without this resource marker keep
their original comparison and recorded failures. This adds neither a retry nor
a proof kind, and never authorizes changing the shared configuration.

The current stock reader for material-source v7 receipts explicitly selects
`complete-git-config-current-stock-v1` when comparing complete v3 isolated Git
observations under that resource marker. Only `inode`, `mtime_ns` and `ctime_ns`
may differ. Complete file SHA-256 and byte length, location, resource role and
protected branches, projection and scope, mode/owner/group/device/link count,
and permission identity remain exact. Every other resource keeps its existing
inventory identity. Unsupported versions, incomplete or unknown Git shapes and
unsafe or racing acquisition receive no relaxation. The reader reports its
comparison version and both raw inventory hashes separately from the receipt.
Historical proof/receipt/ledger pins and raw inventory verification stay exact;
preparation and deciding admission do not use this current-stock equivalence.
It neither makes an incomplete receipt pass nor renews an allowance.

Version 2 material retains its original raw preparation/admission hash and
preference-only comparison (leading `model`, `model_reasoning_effort` and
`service_tier` values; remainder changes refuse). Version 3 never reinterprets
an old refusal, receipt, proof or consumed allowance as successful. The version
is an interpretation discriminator, not an input-ignore option or new proof kind.

Configuration contents are hashed in memory. Receipts contain safe identities
(and the historical version 2 preference projection), never complete configuration or credential
contents. Auth locations are observed through metadata only. Excluded-file
content-equivalent replacement may be recorded without cancellation; changed
type, permissions, ownership, unsafe aliases or relevant input identity refuse.
An existing read-only Browser executable may have shared hard links. Its
resolved location, device/inode, mode, owner/group, ACL/file-flag fingerprint, size, mtime and content remain
bound. Complete observations differing only in link count/ctime are recorded as
incidental executable metadata; a changed metadata hint forces a content read.
Missing/incoherent evidence, unsafe resolution, content or consumed/safety
identity changes still refuse. The observer, Browser-use reader and stock reader
share this role rule. It is never a write or cleanup target. This does not relax the single-link requirement
for configuration, mutable resources, evidence or cleanup paths.
Integer nanosecond metadata stays exact. Observation intervals are not exact
write times, writer attribution is separate, and polling cannot prove absence
of transient writes between observations. Large executables use exact metadata
as a polling hint and are rehashed at closeout. This is cooperative same-user
resource protection, not a hostile-user sandbox.

The first relevant fault latches. The executor aborts through its existing
controller and owned-child settlement path, never by a foreign PID. Observer
failure, source/input invalidation, safety faults, cancellation, missing coverage
and incomplete cleanup cannot yield PASS. Raw phase statuses remain intact.
Receipt inspection reports execution/coverage, historical integrity, evidence
validity, safety and current merge applicability separately. For retained v1
integration-base records, later main movement blocks current applicability.
New v2 records retain valid evidence for the declared range and report differing
or unobserved main separately. Exact-head, ancestry and context gates remain;
no historical receipt is rewritten or promoted.

### Time budgets and timeout triage

Keep the meaning and owner of each time bound distinct:

- A caller's wait or polling interval is an observation boundary, not evidence
  that the owned process terminated. Inspect the existing execution before
  launching another one.
- A fixture or suite watchdog bounds the complete registered test workload,
  including setup, witnesses and fresh readers. It is not a product latency
  requirement. Its outer owner also needs the existing bounded settlement and
  cleanup allowance; changing the outer wait alone cannot rescue an inner kill.
- A product deadline or explicit performance requirement remains a correctness
  condition for its declared environment and workload. Do not relax it as test
  harness maintenance.
- A task's cumulative resource budget and invocation grant limit authority,
  not program speed. An adjusted fixture allowance does not replenish either.

The synthetic `reviewedRevisionSteps` controls use one fixed permissive policy:
a 60-minute complete-fixture watchdog and a 65-minute enclosing control, with
five minutes reserved for termination and cleanup. Ordinary child, Git and
readiness waits in the reviewed-revision fixture, and the Canonical revision
reader's Git subprocess, use the same 60-minute operation ceiling; the complete
fixture remains bounded as a whole. This adopts the largest
built-in [Bazel test timeout, `eternal` (3,600 seconds)](https://bazel.build/reference/test-encyclopedia#how-tests-are-executed).
The authority phase has an independent six-hour resource ceiling, matching the
[GitHub Actions default job timeout](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idtimeout-minutes).
It may stop an incomplete serial workload; it does not guarantee every child
its worst-case allowance. These are hang protection, not latency acceptance
criteria or incident-by-incident measured-time-plus-margin calibrations. Keep
natural exits, substantive assertions, deliberate timeout experiments, product
deadlines and process cleanup intact. Historical results retain the bounds and
outcomes actually observed. Historical admission readers retain their old finite
scope; inspecting current registrations does not admit them. A changed watchdog
grants no deciding invocation and changes no receipt or consumed authority.

Use retained results to identify the failing owner, its configured bound, last
completed stage, exit/signal and cleanup before choosing a check. A natural
failing parent can contain a timed-out child. Keep both observations and the raw
receipt classification; do not infer a hang, product regression or infrastructure
cause from elapsed time alone. Report incomplete coverage separately from an
observed assertion failure. Existing task notes suffice; no new report schema or
blanket instrumentation is required.

Before collecting expensive correction witnesses, confirm that the current
source's evidence reader supports the selected owner, failure and required
bindings. Successful ordinary focused execution is not admission evidence for
an unsupported owner. Reuse valid source review and observations within scope,
then obtain the applicable final-target verification; do not repeat a workload
merely to repair its report or seek a favorable sample. Where practical,
coordinate known base-moving work around a long exact-target run and final
stock read. This is scheduling advice, not a base reservation or permission to
block another owner. Existing freshness, attempt and cleanup gates are unchanged.

### Attempt families and bounded operational recovery

A task starts an append-only family at the authorized anchor,
keyed by repository and branch, not by wrapper PID, checkout or commit. It
consumes one initial complete invocation only after admission. A pre-admission
refusal records no executed coverage. A started but unsettled attempt blocks
automatic admission. The [interrupted-attempt procedure](#interrupted-attempts-without-a-terminal-receipt)
governs continuation under the recorded task delegation or a previously issued grant. Original attempt and completion
records are never overwritten.

At most one explicit recovery invocation is available for the same frozen
head/tree, only after a substantiated infrastructure cause is corrected and a
task-owned focused probe demonstrates the remedy. This increment admits the
directly observed child-spawn failure class (`ENOENT`, `EAGAIN`, `EMFILE`,
`ENFILE`, `ENOSPC`), with immutable prior receipt linkage, cause, remedy and proof
identities. It does not automatically classify network/assertion failures or
timeouts as infrastructure. Use `--recovery-proof` with a repository-relative
local repair record only after that evidence exists; there is no automatic retry.
Product/unknown/safety failures, cosmetic commits, wrapper restart and a third
same-candidate attempt refuse. A genuinely changed reviewed candidate uses an
explicit `--source-correction-proof` record, not an infrastructure recovery or
branch-family reset. Legacy source-correction v1 records retain their original
interpretation. Candidate succession v2 additionally retains the original
receipt, exact source-review delta/path inventory and one immutable successor
reservation on the latest settled predecessor.

Existing source-correction contracts bind the specific prior receipt, changed
inputs, authorized delta and remaining allowance. Use the [recorded source
and workload rules](https://github.com/hynk-studio/augnes/blob/125957ca366055e9177e675a56c47d555e44477e/.github/LOCAL_CANONICAL_VERIFICATION.md#attempt-families-and-bounded-operational-recovery)
when reading or continuing one of those commissions.

#### Interrupted attempts without a terminal receipt

Preserve each run and the allowance it consumed. A missing terminal receipt
leaves its result unknown. An ordinary task may continue when its earlier
writer and children can no longer interfere, its branch history identifies
one latest reservation, and the authorized cumulative budget covers another
invocation. The successor supplies all of its own planner-selected results and
passes the usual fresh-process receipt check. An interrupted predecessor
supplies no passing coverage. A recorded failure keeps its existing correction
and recovery rules.

For an ordinary delegated PR task, pass `--pull-request N` to Changed or Full
with the exact base, head and intended selection. On the first admission, record
`--maximum-total-attempts TOTAL` if the assignment specifies a count. The
executor binds the PR, branch, base, head, tree and ordered checks to the first
reservation by default. Keep that default for a single approved candidate and use
`--task-scope pull-request` at first admission only to record a delegation that
already covers later revisions of the same PR and their planned checks.
Each successor qualifies its own exact range and workload under the same
cumulative allowance. A task without a count still runs within its assigned time, cost
and resource limits. The operator accounts for those limits and any stop or
withdrawal before each launch. A run with its own one-use grant keeps that limit.

After an interruption, use the same command in a fresh detached worktree with
`--checkout-context isolated-worktree`. The executor reads the task and the
spent reservations from the shared branch ledger. It checks the current PR
and the exact workload. One contender can reserve the successor. No additional
approval message or proof file is needed. A change of scope, a spent explicit
ceiling or conflicting evidence needs a separate decision.

Preserve any available originals. A later kernel boot on the registered host
can fence the old execution using the original reservation and host anchor.
For a settled writer on the same boot, pass `--previous-checkout PATH` so the
observer can inspect its checkout and child settlement. A free slot, a missing
PID or a timeout alone leaves ownership unresolved. Reconcile any recovered
receipt with its own reservation. An overlapping original product failure
on identical code remains visible when reading a successful successor.

Older admissions keep their recorded authority. For a previously issued
comment-bound grant, the executor accepts `--interruption-successor PATH`
and `--interruption-grant COMMENT_ID` and checks its original scope, author,
consumption and fence. A historical reservation alone supplies no new
delegation. The [previous admission procedure](https://github.com/hynk-studio/augnes/blob/125957ca366055e9177e675a56c47d555e44477e/.github/LOCAL_CANONICAL_VERIFICATION.md#interrupted-attempts-without-a-terminal-receipt)
documents that format.

When a later decision delegates one corrected head after a recorded PR task
has settled, supply its ordinary v2 source or verifier correction proof with
`--source-correction-proof PATH --pull-request N --maximum-total-attempts TOTAL`.
Set TOTAL to the number already consumed plus one. This records the decision on
the exact successor with its own workload and preserves the original task and
its ceiling. The existing source review, predecessor receipt and regression
witnesses still qualify a defect correction.

A delegated v2 `source_revision` can also correct product code that wrote a
tracked configuration file during execution. Require a settled source
invalidation with one matching declared execution input, its original Git
bytes restored, and no other input fault. Bind the review to the recorded
input fault and reproduce the product defect before and after the fix.
Keep the invalidated receipt and all consumed attempts. The new head must
supply its own required coverage. Safety violations remain ineligible.

For an exact accepted-main
integration, use the existing v2 `accepted_main_integration` proof. The
candidate must descend from the settled predecessor and declared base and
match the complete reviewed diff. Preserve published PR history with ordinary
fast-forward publication. Neither first-parent position nor edits to the same
file decide eligibility. Review any substantive merge resolution in the actual
diff. This can follow a cleanly settled failure or timeout without claiming
that integration repaired it. The original receipt and settlement must agree
and remain unchanged. Older proofs without a PR-task delegation retain their
original merge-shape check.

Older reservations may lack the current PR-task field. When the current PR
and its branch authenticate normally, the executor can corroborate the old
head's same-PR association using GitHub's commit-to-PR read, record only that
association on the successor, and retain the old consumption. Missing or
different attribution refuses. The exact new task and cumulative ceiling still
come from the operator's real delegation, not from the association. The
candidate review binds the full changed-path inventory and diff digest within
the existing bounded file reader, without a fixed path-count cutoff.

### Existing verification commissions

Ordinary work uses the current verification and interruption routes. Closed or
spent cases supply historical evidence. Their procedures confer no new
authority. The executor closes new commissions for reviewed revisions v7–v10,
reviewed v2 integrations and incident-specific v2 maintenance when this policy
first enters the first-parent history of accepted main. An authenticated grant
issued earlier may finish on its original open PR within its existing scope
and remaining allowance. Ordinary v1/v2 corrections, reusable improvement and
general maintenance keep their existing contracts. Historical inspection reads
the original records independently of admission.

<a id="one-candidate-product-replacement-disposition-1430--1608"></a>
<a id="combined-native-qualification-after-the-git-fixture-repair-1430--1608"></a>
<a id="prospective-behavior-preserving-improvement-source-correction-v2"></a>
<a id="separately-commissioned-maintenance-source-correction-v2"></a>
<a id="reviewed-ordinary-watchdog-integration-successor"></a>
<a id="reviewed-integration-after-the-companion-recovery-matrix-watchdog"></a>
<a id="submitting-an-adopted-fixture-correction-at-its-merge-commit"></a>
<a id="one-prospective-maintenance-after-a-reproduced-root-installation"></a>
<a id="reviewed-source-and-execution-input-revision-source-correction-v7"></a>
<a id="explicit-prospective-requalification-after-a-settled-watchdog-failure"></a>
<a id="prospective-acquisition-correction-after-a-spent-basic-v7-observation-race"></a>
<a id="terminal-reviewed-revision-workload-correction"></a>
<a id="exceptional-post-terminal-git-successor-workload-correction"></a>
<a id="prospective-serial-aggregate-budget-correction-from-v2"></a>
<a id="reusable-prospective-material-source-correction"></a>
<a id="selective-integration-fixture-workload-correction"></a>
<a id="ordinary-initial-runtime-settlement-preparation"></a>
<a id="measured-external-response-integration-allowance"></a>
<a id="prospective-identity-contracts-allowance"></a>
<a id="controlled-fixture-validity-window-correction"></a>
<a id="generated-declaration-stock-lifecycle-correction"></a>
<a id="focused-prerequisites-and-registered-dependency-preparation"></a>
<a id="verifier-lifecycle-correction"></a>
<a id="settled-ordinary-browser-input-source-correction-v8"></a>
<a id="source-correction-after-the-first-reviewed-browser-execution-source-correction-v9"></a>
<a id="corrected-source-after-a-protected-git-observation-interruption-source-correction-v10"></a>
<a id="proposed-stable-protected-git-input-target-within-v10"></a>
<a id="directly-observed-protected-git-input-interruption-within-v10"></a>
<a id="whole-file-git-invalidation-during-integration"></a>
<a id="completed-source-correction-routes-v3-v6"></a>
<a id="completed-browser-input-replacement-receipt-version-5"></a>

The [pinned policy and commission history](https://github.com/hynk-studio/augnes/blob/125957ca366055e9177e675a56c47d555e44477e/.github/LOCAL_CANONICAL_VERIFICATION.md#one-candidate-product-replacement-disposition-1430--1608)
preserve the original instructions, source references and receipt interpretation.

### Private review export

The sanitized `augnes.local-canonical-private-review.v1` derivative links the
original local receipt fingerprint, schema/policy, source and input identities,
actual toolchain/Browser observations, phases, attempt lineage, cleanup and
limitations. It excludes configuration projections, environment values and raw
logs. Its own fingerprint detects modification, not authorship. Off-host
structural review is not local qualification or independent attestation. The
original context-bound stock validator remains required; legacy receipt bytes
and dispositions are preserved.

Create that private derivative with `npm run verify:local:export -- --receipt
.augnes-local-verification/receipts/<receipt>.json`. It writes a new file in
`.augnes-local-verification/review/` without overwriting an existing export or
making a deciding claim. The stock local validator also checks the immutable
attempt/completion records and current declared inputs; an export cannot replace
those records or be copied back as an original receipt.

For a verifier change, compare the candidate with acceptance conditions from
the accepted base. Check the behavior it can change, including refusals and
historical reading where affected. The review identifies any host-dependent
claim or explicit workload still outstanding. When product runtime or packaging
consumes the changed code, verify that responsibility under its product plan.

Validate a receipt against the current repository:

```bash
npm run verify:local:receipt -- \
  --receipt .augnes-local-verification/receipts/<receipt>.json
```

For an isolated receipt, include `--checkout-context isolated-worktree` and run
validation from its original admitted checkout. Copying a receipt to another lane
cannot qualify that lane, even when source commits match.

Read the exit status together with the validator's JSON result.

| Exit | What the original receipt establishes |
| --- | --- |
| 0 | `valid_deciding_evidence: true` for the complete workload selected for this target. |
| 2 | `valid_scoped_evidence: true` for the Mac checks in `observed_checks`. The checks in `other_checks` still need evidence. |
| 1 | Neither result qualifies. Inspect the reported issues. Quick or dirty-tree feedback cannot qualify as deciding evidence. |

The fresh validator checks the receipt against its expected execution scope.
Reasons a receipt fails to qualify include the following:

- current `HEAD`, origin, branch/detached state, worktree cleanliness, or environment identity differs;
- current declared base-to-head ancestry cannot be established; for retained
  integration-base v1 receipts, the fresh authenticated `main` observation is
  also required to match the recorded base;
- integration-base provenance is missing, inconsistent, wrongly timed, or
  tampered; historical version 1/2 receipts remain historical and are not upgraded
  into newer evidence; version 3 keeps its original interpretation and is never
  rewritten or promoted into version 4;
- integration-base v2 appears in a historical version 3 receipt, its recorded
  check falls outside the run, or its fresh local-source check predates settlement;
- required checkout ownership was not acquired/released for the phase lifetime,
  failed, or belongs to another physical checkout;
- the admitted context, physical checkout, receipt filename/run identity,
  invocation, capacity lifetime or isolated-resource cleanup differs or is invalid;
- isolated evidence acquired production maintenance or observed a changed service;
- any lockfile fingerprint differs;
- executor source fingerprint or selected plan differs;
- content integrity or required fields are invalid;
- a phase required for this receipt's execution scope is missing, skipped,
  failed, timed out, non-finite, or has incomplete cleanup or remaining owned processes;
- the final result is not pass;
- the Canonical Node policy does not match.

Each registered Mac receipt qualifies its recorded head and scope. If a later
commit requires a registered Mac result for that head, apply the dependency
rule to its exact change. Ordinary documentation and bounded static
documentation checks require no receipt. An optional
`documentation-only` executor receipt is always non-deciding.

## Pull-request evidence

Use the existing PR to identify the exact target, the checks and environment
used, their results, and any material gap. A canonical run already records its
phase inventory, timing, cleanup and environment. Reference its validated
receipt instead of transcribing it. Other reviews can cite their applicable
checks and original results directly. Reuse prior observations within their
scope. Independent review can examine the same evidence.

The PR body is review material, not a machine-published status. Local Canonical
has no pull-request comment, status, check-run, deployment, review, label,
merge, Ready, auto-merge, or repository-setting write path.

## Repository execution and transfer boundary

`.github/workflows` must remain empty. Do not add a dummy workflow, reusable
action solely for hosted execution, GitLab or another CI provider, a
self-hosted GitHub runner, launchd service, Docker/VM requirement, background
automation, or automatic publication.

The repository is a temporary development location. Harness commits use Augnes
product names, repository-relative source paths, ordinary Git history, and no
repository-specific product identity. This keeps the history suitable for a
later separately authorized transfer. The current hard repository root/origin
gate must be deliberately reviewed in separate work for the eventual
destination; this repository does not contact or modify that destination.

## Retired qualification routes

Keep original receipts, logs, authority and consumed ledger entries. Historical
inspection uses the reader for the recorded version in a separate read-only
context. Current admission refuses retired routes and mixed chains carrying
their markers. A historical success cannot grant a new execution.

| Retired route | Last supported reader |
| --- | --- |
| Reviewed workload and terminal Git successor | [d72c0f3](https://github.com/hynk-studio/augnes/tree/d72c0f3dc5b224c02a44033d9ed83eb3eb5af3fb) |
| Closeout and Companion readiness | [f958187](https://github.com/hynk-studio/augnes/tree/f9581878dc36d189c48edcdd494cc500f91f1b30) |
| Operating profile and settled successor budget | [df920cd](https://github.com/hynk-studio/augnes/tree/df920cd3f5c35774ad2743500a6f3657e4ecb95e) |
| Observer repair, corrected timeout, condition/GuideBrief correction and Browser replacement | [b057069](https://github.com/hynk-studio/augnes/tree/b057069e2ebbafe36acaa84736e9742b19c32547) |

The [prior policy and retirement inventory](https://github.com/hynk-studio/augnes/blob/125957ca366055e9177e675a56c47d555e44477e/.github/LOCAL_CANONICAL_VERIFICATION.md#retired-qualification-routes) describe record reconstruction and the historical evidence for each retirement.
