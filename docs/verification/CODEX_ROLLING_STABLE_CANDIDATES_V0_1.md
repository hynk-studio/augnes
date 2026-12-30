# Codex rolling stable candidates v0.1

Phase 5 of CDX4 is a manual, bounded candidate pipeline. Its owner is
`lib/vnext/native-host/codex-rolling-stable-candidate.ts`; its entry point is
`scripts/run-codex-rolling-stable-candidate.ts`. It is separate from the
checked-in qualified-runtime registry and production selection.

## Run boundary

Use the canonical clean checkout on a task branch, with local `main` equal to
the authorized exact base, on macOS arm64 with repository-pinned Node 24.22.1:

```sh
node --import tsx scripts/run-codex-rolling-stable-candidate.ts \
  --follow-stable --base <exact-main-commit>
```

`latest` is discovery input only. `discoverCodexRollingStableV01()` reads it
exactly once at cycle start, resolves the selected release's exact tuple, and
freezes both the tuple and its asset object. The cycle continues against that
tuple even if a newer stable appears. Before acquisition, revalidation reads
only the frozen release ID, tag, peeled source and asset metadata; it never
rereads `latest`. Changes to the frozen identity fail closed. A newer stable
is eligible for a later cycle without requiring a patch-specific code change.
There is no scheduler, global Codex import, or automatic production adoption.
Use the [release decision policy](#release-decision-policy) to review a
candidate and to decide what can change for new and existing work.

The skip policy uses the highest version already present for this platform in
the reviewed registry or local rolling evidence, regardless of lane outcome.
It does not retry a registry candidate, older release, or locally attempted
release. The existing record for the same version returns its original evidence
without another archive acquisition or runtime attempt. Unreadable or conflicting
records fail closed. Inventory is bounded at 1,000 previous local records;
reaching that bound needs separate evidence-retention review, not deletion to
reset an attempt budget.

Discovery cross-checks latest and exact release metadata, the annotated tag,
its peeled source commit/tree, and the one standalone CLI tarball's asset ID,
size, URL and official SHA-256. Unsupported tag shapes or missing/ambiguous
identity fail closed. No upstream macOS signature is claimed. Downloaded bytes
must match the frozen size/digest before the managed-store owner's bounded tar
parser checks a single regular native member. The native SHA-256, file mode,
Mach-O architecture and CLI version bind the isolated provider-free probe.
The CLI version check executes inside that probe's disposable environment.

### Read-only preview and probe selection

Use `node --import tsx scripts/run-codex-rolling-stable-candidate.ts --inspect-stable`
to inspect official metadata and see the proposed probe before requesting a
cycle. This command reads five public metadata objects on a successful path.
It does not acquire an archive, execute the CLI, read local attempt history,
create a claim, or write a receipt. Being newer than production says nothing
about eligibility under the skip policy. A later `--follow-stable` cycle resolves
and freezes its own tuple. Compare the two identities before reusing a preview.

The provider-free probe runs `--version` in a disposable environment. The
candidate's numeric version selects the **test to try**. Every artifact still
needs its own provenance, native digest, CLI version and observed behavior.
There is no fallback to weaker arguments or to an installed executable.

| Probe | Invocation and required observations in order |
| --- | --- |
| Earlier than 0.180.0 | Legacy configuration with `initialize`, `initialized`, `account/read`, `config/read`. |
| 0.180.0 and later | Strict read-only settings and `app-server --stdio --forced-login-method chatgpt`. Require `initialize`, `initialized`, `account/read`, `getAuthStatus`, `config/read`, `configRequirements/read`. |

The dedicated-login probe requires an empty account, no token or active method,
required OpenAI authentication, and exactly `["chatgpt"]` as the allowed login
methods. It never asks for a token or refresh. The configuration checks include
read-only sandboxing, user review, disabled shell execution and disabled plugins.
Only `configWarning`, `deprecationNotice` and `warning` notifications are admitted
for this probe. A refused server request or unexpected notification during
shutdown invalidates an otherwise successful probe. Process and stream cleanup
are checked separately. The previously reviewed source, archive and executable
digests for 0.180.0 remain mandatory for that release.

The rolling command has no authenticated canary, thread, turn, provider call,
registry mutation or Strict Agent Identity operation. A successful probe and
an irrelevant upstream delta still yield `HOLD_AUTHENTICATED_PROFILE_UNREVIEWED`
for the dedicated-login profile. Both ordinary and native canary preparation
refuse it before reservation or credential access. A separately reviewed
authenticated profile, scope, account and call budget are prerequisites for
a future live exercise. Keep the existing attempt history intact.

### Review plan and evidence reuse

New receipts record the probe contract and its binding to one complete release
tuple and executable. The `review` output separately reports whether the
provider-free probe applies to this exact Augnes base, head, tree, registry,
production selection and profile. It requires one clean first pass, matching
source comparison, method sequence and notification policy, and completed
cleanup. A historical receipt without this binding stays terminal. A returned
receipt with `reused: true` only means no new attempt ran. Check
`review.reuse_probe` for applicability. A mismatch never renews the attempt
budget. The receipt fingerprint checks consistency and is not a signature.

The plan selects additional portable checks from fixed repository scripts.
No upstream path is interpreted as a command. The plan does not run tests,
authorize a retry, override a HOLD or replace local verification policy.

| Reviewed upstream change | Additional checks selected |
| --- | --- |
| Only files excluded by the standalone-runtime classifier | None |
| Login Rust sources | Ordinary admission and candidate policy |
| Execution or sandbox Rust sources | Ordinary admission, approval callbacks, result admission and production resolver |
| CLI or process-hardening Rust sources | Ordinary admission, production resolver, managed store and candidate policy |
| Mixed recognized changes | Union without duplicates |
| Protocol, build inputs, removed runtime source, unknown scope or other changes | All six |

The profile is reusable across releases. Runtime observations, authenticated
results and adoption authority never transfer to a different artifact.

## Separately authorized ordinary candidate canary binding

Synthetic tests resolve the fixed `scripts/fixtures/fake-codex-app-server.mjs`
through the source-owned fixture validator. Its exact canonical path, regular
single-link file, reviewed byte digest, Node executable, explicit test mode and
single permitted prefix are required. Isolated-auth prefix admission and the
private broker's spawn boundary use the same identity check. A copied fixture,
matching basename, alias, changed bytes or extra argument is not eligible.
The ordinary canary's test-only serialization scan validates the complete fixed
argument sequence before representing that one proven locator symbolically;
every other launch field still passes through the unchanged credential-shape
detector. Embedded synthetic credential rejection and source-home non-leakage
remain tested. This does not grant execution or broaden production launch input.
The fixture's own isolated-auth argv observation uses the same fixed identity
check and a source-owned digest of the exact isolated-auth argument sequence;
the contract test binds that digest to the existing override constants. Only
the proven locator is symbolized, with the executable and all other arguments
still scanned. Extra arguments fail closed.

`prepareCodexCandidateCanaryV01` prepares an opaque single-use adapter binding.
It requires the persisted Phase 5 receipt, a run-scoped
`COMPATIBLE_PROFILE_REUSE_SUPPORTED` decision bound to that receipt and its
profile/config fingerprints, and the exact standalone archive bytes. It
revalidates only frozen official release/tag/source/asset metadata, never
`latest`. The existing managed-store extractor checks archive/native identity
in private qualification-only staging; nothing is published to production.

The adapter's `candidate_canary` option is mutually exclusive with ordinary
launch overrides and Strict Agent Identity. Compatibility semantics still come
from the current implemented qualified profile, while the candidate artifact
is never represented as a qualified selection. Consumption burns both the
in-memory token and an exclusive `.ordinary-canary-claimed` marker beside the
receipt before execution. Do not remove or relocate evidence to renew a budget.
An unused preparation can be disposed without invoking the adapter.

The historical/default invocation uses the #1207 ordinary credential broker to validate a
selected ordinary AuthDotJson and reconstruct only its required TokenData
and optional refresh timestamp inside a private home. Credential values never
leave that owner and refreshed child credentials are not written back. The
source home, configuration and history are not copied. HOME, SQLite, temporary
state, and the empty execution root are private and disposable; PATH is
controlled. Exact CLI/user-agent identity,
ordinary account availability, and `observeCandidateConfigPolicyV01` must pass
before thread creation. The existing candidate overrides, including
`features.shell_snapshot_v2=false`, remain mandatory.
Ambient custom provider definitions and SQLite redirection also fail closed.

Only an ephemeral fresh thread with the exact root, read-only sandbox,
approval policy, and no instruction sources may receive one fixed non-tool
canary prompt. Resume and all server requests are refused. Unexpected effect
items/results fail closed through the existing adapter/transport owners.
Callers must await both result and settlement; cleanup failure is HOLD, even
if a terminal result arrived. Unsettled children retain disposable state for
separate cleanup rather than claiming successful removal. Neither preparation
nor a future successful canary qualifies or adopts a runtime. Actual
authenticated execution always requires separate authority.

## Explicit reviewed re-entry under #1234

`runCodexReviewedCandidateReentryV01` is a trusted local entry in the same
candidate owner. It requires an explicit issue-comment authorization, the exact
historical receipt and failed canary-result fingerprints, a consumed historical
claim, settled cleanup and the same candidate tuple. It does not discover a
different release or change `follow_stable`. It exclusively reserves a new
directory next to the historical receipt, then uses the existing acquisition,
extraction, provider-free gates, source comparison and cleanup. Verified local
archive bytes avoid another download; frozen official metadata is still
revalidated. Interrupted reservations cannot be retried or moved to renew them.

The new receipt retains its predecessor and authorization references. It binds
the fixed `gpt-6-astra` / `max` request to the canary's thread configuration and
turn parameters, with provider fallback disabled and contradictory exposed
model/effort values refused. Unexposed backend identity remains unknown. This
does not change historical/default canary settings, its fixed non-tool prompt,
result schema, read-only policy, exclusive claim or terminal/settlement owners.
The existing smaller execution ceiling is **60,000 ms**, with the existing
10,000 ms RPC and stop-settlement limits; the 180,000 ms authorization does not
increase it. Historical/default candidate canaries cannot combine `scoped_task`,
incident hooks, launch overrides or Strict-lane authority. The native profile
below admits the reviewed local incident hook through its genuine candidate
binding; it does not admit a scoped-task grant or a launch override.

`readCodexCandidateOrdinaryAuthAvailabilityV01` uses the same source resolver
and validator as provisioning. It returns only a closed availability/reason,
route and broker-profile fingerprint. Availability reads the selected source
but is not a grant. Preparation binds opaque source/physical/configuration
metadata; consumption revalidates it and the ordinary material before creating
a private snapshot. No credential-content hash is made.

### Superseded unmerged reader experiment

The original file-only observation remains historical. The earlier follow-up under
[PR #1239 review](https://github.com/hynk-studio/augnes/pull/1239#pullrequestreview-5154321040)
attempted the selected macOS Direct keyring source. Pinned source
`3d2ee51ca2d5db578f328aa75e20aa22c0197c9a` selects this backend when
`features.secret_auth_storage` is false (the macOS default). It uses service
`Codex Auth`, the canonical-home-derived store key, and the User-domain
keychain selected by pinned keyring 3.6.3. A short-lived source-owned native
reader uses the same Security.framework lookup with interaction disabled;
`/usr/bin/security` cannot enforce that no-prompt requirement. Compilation and
read each have a 10-second bound. The reader and all its output remain private
to the broker and are removed before it returns. This does not use Strict
Agent Identity, create/delete keychain entries or expose a public getter.

File selection never queries keyring; keyring selection never falls back to a
stale file. Secrets, auto fallback, ephemeral, selected profiles, custom auth
routes, managed configuration and nonempty workspace restrictions remain
explicit prelaunch refusals. The bounded route does not drop workspace rules
when private AuthManager refreshes. No real source configuration or storage
mode is changed. The old file profile/fingerprints are unchanged; Direct
keyring has a distinct profile. Locked/denied/unavailable reads return a closed
refusal without waiting for OS interaction. No different source is tried.

Only minimum validated ordinary TokenData/optional last_refresh is written to
the owner-only candidate snapshot. Normal child refresh remains private;
source no-writeback, integrity checks, rollback removal and the existing
single-use claim remained mandatory. Its real source prerequisite refused before
consumption. The later native-auth dispatch supersedes this unmerged reader;
its implementation has been removed from this PR. These paragraphs describe the
historical experiment, not a current product prerequisite or setup instruction.

The exact 0.153.4 archive/native passed the scoped credential-free sandbox,
configuration and command-environment checks. When the native-profile canary
completed, the default was still 0.152.1. The
[subsequent adoption](P51_SCOPED_NATIVE_HOST_EXECUTION_CARD.md#exact-01534-adoption-implementation-1234)
changed the ordinary pin to 0.153.4. Preserve the earlier HOLD and consumed
claim. The separate, unexecuted post-adoption diagnostic remains specific
to that build.

## Bounded outcomes

| Disposition | Meaning |
| --- | --- |
| `NO_NEWER_STABLE` | Official stable is not newer than a registered or locally recorded release; no archive or runtime gate runs. |
| `CANDIDATE_STAGED_GATE_PENDING` | Frozen archive/native bytes have been staged; evidence is incomplete. |
| `HOLD_PROVIDER_FREE_CONTRACT` | First gate and its one identical confirmation both failed. No source diagnosis follows. |
| `HOLD_NONDETERMINISTIC_GATE` | First gate failed and confirmation passed. The candidate remains HOLD. |
| `HOLD_CLEANUP` | Process/stream settlement or disposable cleanup was incomplete. Confirmation is suppressed after failed settlement. |
| `HOLD_INTERRUPTED_OR_INCOMPLETE` | Acquisition, identity, or invocation did not complete. No automatic retry. |
| `HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED` | Runtime gate passed, but exact upstream runtime source changed. |
| `HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA` | Runtime gate passed, but schema, removed source, unknown scope, incomplete source coverage, or unavailable comparison needs review. |
| `AUTHENTICATED_CANARY_REQUIRED` | Runtime gate passed and complete exact trees establish compatible irrelevant differences. Candidate evidence is ready for review; a separately authorized ordinary canary is required before qualification. |

The first successful provider-free attempt proceeds without repetition. A first
failure permits at most one unchanged confirmation with fresh isolated state.
There are no request-ID experiments, environment variations, child sampling,
release-specific workarounds, or forensic diagnosis.

Only after a first-attempt PASS does the owner compare complete exact upstream
Git-tree identities against the selected qualified runtime and bind the unchanged
compatibility-profile fingerprint. The comparison covers app-server dispatch,
consumed protocol/schema, account/auth, core thread/turn and effect semantics,
process/lifecycle utilities, and standalone native CLI/build dependencies.
Unrelated documentation and JS SDK/Node-launcher changes are irrelevant to the
standalone native route. Unknown scope still fails closed. This is bounded
change classification; it fetches no exhaustive upstream history or source bodies. A protocol-schema change is conservatively
unclear; merely calling it additive does not establish that it is unused,
bounded, or non-authoritative. This version automatically accepts only proven
irrelevant differences. Review can separately establish safe additive
compatibility; this pipeline does not weaken a profile or accept an external
review assertion as qualification authority. Relevant runtime differences go
to review; unclassified differences, removals and incomplete trees fail closed.
An authenticated ordinary canary remains separately authorized review work
once the provider-free/source gates permit it.

## Evidence and lifecycle

Local records live in `.augnes-local-verification/codex-rolling-candidates/`,
keyed by release tag/platform/architecture and bound to the frozen tuple.
A changed tuple for that same release cannot create another attempt budget. Exclusive creation happens before
acquisition. Atomic updates bind the exact Augnes base/head/tree, registry and
profile fingerprints, archive/native identity, bounded probe results, source
classification, and cleanup. A record prevents a new invocation from granting
the same candidate another attempt budget, including after interruption.
Repeated invocations return existing evidence with its original source binding;
they do not requalify it for a new head. Mismatched registry/evidence fails
closed. A record is local integrity evidence, not signed attestation or a
production adoption grant. Do not delete records to retry a failing release.

Artifacts use a private OS-temporary root and are removed after settlement.
They are not placed in production's immutable managed-store directories.
The existing transport owns bounded shutdown, stream closure and process-tree
settlement. Failed candidates therefore leave the last qualified managed
runtime available. The registry and selection owners remain unchanged.

The historical 0.153.2 registry candidate is not a rolling work queue. Its
terminal-HOLD normalization, if desired, is a separate reviewed change. Phase 5
does not retry it, alter its evidence, or modify historical PR #1206.

## Release decision policy

Apply these rules to each managed Codex release under
[#1199](https://github.com/hynk-studio/augnes/issues/1199). The
[roadmap](../vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md#codex-continuity-ownership-and-production-target)
distinguishes available behavior from the proposed routing of new tasks.
Automation may perform discovery, provenance checks, credential-free probes
and targeted regression checks only to the extent an existing grant permits.
The manual command has no scheduler. This policy grants no account access,
model calls, installation, automatic resumption or production change.

### Review one exact build

1. **Identify the candidate.** Freeze the release, source, platform, archive
   and native identities above. Check prior attempts and unresolved cleanup
   before spending any remaining allowance. A local installation or a newer
   version number can only suggest a candidate.
2. **Select the checks.** Keep the credential-free probe, authenticated
   account and state handling, and adapter compatibility separately versioned.
   Reuse a reviewed profile across releases only where its assumptions still
   hold. Bind observations to the actual build, Augnes revision, registry,
   profile and environment. Reuse applicable checks and explain their coverage.
   Changed or uncertain authentication, protocol, sandbox, approvals, effects
   or settlement require review before proceeding. Do not retry a failed
   profile with weaker settings.
3. **Review authentication.** Before reserving an authenticated attempt or
   accessing credentials, require a reviewed profile for the login method,
   effective managed settings, credential source, state isolation, refresh,
   writeback and cleanup. Verify the actual method during the authorized
   startup. An account type alone is insufficient. Keep credentials and
   session data out of the artifact store and review record. A new method
   or broader exposure requires a separate decision before access.
4. **Keep the canary single-use.** The [ordinary canary](#separately-authorized-ordinary-candidate-canary-binding)
   needs an explicit grant covering the exact build, account scope, permitted
   effects, model, cumulative budget, attempt limit and stop conditions.
   Preserve its fresh thread, fixed non-tool request and ban on resume.
   On timeout, preserve the unknown outcome and establish what ran before
   considering any further action. Handoffs carry reservations and consumption
   forward. A successful canary provides evidence only for that run.
5. **Qualify by lane.** Review source and behavior, the actual authentication
   result, settlement and applicable verification evidence before proposing a
   change to the [reviewed registry](../../lib/vnext/native-host/codex-qualified-runtime-registry.v1.json).
   Only a reviewed repository change can qualify the exact entry. Keep
   `ordinary_chatgpt_auth`, `strict_agent_identity` and scoped-task support
   independent. Registering a build does not grant a task permission to run.
   No local receipt can change the registry or the default.

### Choose a build for one task

The following rules constrain a future opt-in for ordinary interactive work.
Keep the production pin and its checks. An approved rollout specifies the
eligible builds, tasks, exposure, budget and withdrawal conditions. Resolve
the preference once per new task, then enforce the exact choice.

| Decision | Rule |
| --- | --- |
| New task without an assignment | Use the exact approved default (`pinned_exact`). Stop if it is ineligible. |
| New task within an approved rollout | Prefer the unique newest eligible build (`latest_qualified`) within the approved set for this task. A non-default offer must be newer than the pin. Stop on ambiguity or an empty set. |
| Bind the choice | Bind one exact registry entry and profile to the workspace, project, packet ID and fingerprint. Require a separately authorized, resumable adapter for that build. Recheck the assignment before committing admission. A changed or withdrawn choice stops this attempt. |
| Explicit recovery | Use the recorded build and profile, even after a default change. Check current eligibility and resume authority again. Never run the new-task selector or create a replacement turn. |
| Withdrawal | Remove the offer for future starts. Retain the executor and bytes needed by existing work. |
| Revocation, expiry or failed security floor | Block starts and recovery on that build. Preserve the run for reconciliation. Retention grants no right to launch. |

Filter for current lane qualification, platform, architecture, validity,
security floor, implemented profile, available adapter and verified managed
bytes before ranking. Recheck eligibility and executable identity immediately
before spawn and the observed CLI identity after startup. Refuse a missing or
changed binding without silently substituting another build, a global
executable or a caller-supplied path.

### Prove continuity before expanding a rollout

Use a separately authorized trial with default A and newer qualified B.
Assign one new task to B. Withdraw B for new starts. The next unassigned
task must use A. Disconnect and reconnect the observer. Reading the first
task must leave its owner intact. Before takeover, require an explicit
recovery decision and either confirmed release or verified exit of the
owning process group. After a host restart,
resume the first task on B with its original run, thread, turn, packet, root
and remaining budget. Block recovery if ownership or an in-flight decision
is uncertain. Check for zero replacement turns, duplicate approval decisions
and false cancellation receipts. Repeat the decision with B revoked or
missing using a fixture. Expect refusal and an unchanged run.

Record the exact target, reused evidence, actual calls, attempts, time,
remaining budget, settlement and unresolved questions in the existing review.
Report unobservable provider activity as unknown.
Distinguish observed incompatibility from missing access or an unknown outcome.
Simulations exercise control flow. A live continuity claim needs observations
from the exact executor.

Changing the default requires a separate user decision and reviewed manifest
change. Before activation, verify the managed installation and an eligible
rollback target. Apply the same checks to rollback. Changing the default
never migrates an existing run or restores account state. Retire a build
only under separate removal authority after checking all affected hosts and
databases for unfinished work, active selections and rollback obligations.

## Verification ownership

Synthetic tests cover one-time freeze, later latest drift, frozen identity
conflicts, supported acquisition,
archive safety, first-pass/two-failure/fail-pass outcomes, cleanup refusal,
replay budgets, conservative source classification, and production isolation.
The rolling test also invokes `scripts/test-codex-candidate-canary-binding.ts`
for synthetic candidate admission, pre-thread gates, refusal, replay, and
descendant cleanup. Its fixture substitution is test-only and cannot select an
arbitrary executable or access ordinary authentication state.
They acquire no upstream runtime and cannot produce live qualification.
The existing candidate responsibility owner includes the rolling files; the
new process-owning integration child uses the existing bounded Canonical
runner. The manual live candidate command is never called by Canonical.
Changes to Canonical registration itself still select full Canonical under the
[existing policy](../../.github/LOCAL_CANONICAL_VERIFICATION.md).


## Prospective native ordinary-context profile (#1239)

Explicit `native_auth` preparation selects a new `native_ordinary_context_canary.v0.1`
profile, not an exemption to the historical private-home profile. It uses official
Codex AuthManager with the normal adapter's bounded environment and the existing
coherent native home/SQLite context; no Augnes credential reader or snapshot runs.
The exact 0.153.4 artifact and reviewed re-entry are required. Account availability
is checked natively during the single counted startup, never as an authenticated
rehearsal. Missing native login, policy drift or settlement failure remains HOLD.

Shared restriction projection suppresses ambient sources before launch and validates
named permissions, source-bound instructions, auth-policy readback and the closed
command environment. The candidate task root is empty; no prior thread or history
is replayed. Native token refresh and compatible incidental state/cache writes are
host-owned effects. Cleanup does not roll them back or remove the ordinary home.
No cold-isolation or Strict qualification is claimed. See the
[execution-card connection](P51_SCOPED_NATIVE_HOST_EXECUTION_CARD.md#pr-1239-prospective-native-auth-canary-connection)
for capture and adoption boundaries. Historical claims, profile fingerprints and
receipts are not rewritten or reused.
