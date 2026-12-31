# Codex rolling stable candidates v0.1

Phase 5 of CDX4 is a manual, bounded candidate pipeline. Its owner is
`lib/vnext/native-host/codex-rolling-stable-candidate.ts`; its entry point is
`scripts/run-codex-rolling-stable-candidate.ts`. It is separate from the
checked-in qualified-runtime registry and production selection.

## Run boundary

Inspect the current public macOS arm64 release, or inspect the exact stable
tag already under review, from any supported development host.

```sh
node --import tsx scripts/run-codex-rolling-stable-candidate.ts --inspect-stable
node --import tsx scripts/run-codex-rolling-stable-candidate.ts --inspect-release rust-v0.180.0
```

Both commands report the frozen tuple, `candidate_fingerprint`, probe profile
and required methods. Neither downloads an archive, opens a Codex process nor
reserves an attempt. Use a named release for an ongoing review. It resolves
the official tag, exact release ID, tagged source and asset without consulting
`latest`. A new stable release cannot redirect this review.

If a signed-out probe already succeeded, inspect its original private receipt
and sibling history before considering any new execution.

```sh
node --import tsx scripts/run-codex-rolling-stable-candidate.ts \
  --review-receipt <absolute-receipt-path> --expect-candidate <candidate-fingerprint>
```

This offline read requires the same candidate, registry, production selection,
profile, source trees, settled probe and cleanup. It reports the original
Augnes revision and disposition. A mismatched or malformed receipt stops
reuse. Keep failed and interrupted evidence in the history and review it
directly. Marker counts describe only the supplied location. They cannot
reconstruct an authorization or establish any remaining attempts. This
command makes no reservation, downloads nothing and opens no runtime.
Use the [impact guide](#select-regressions-from-the-delta) for the next decision.

For a separately authorized named probe, use Node 24.22.1 on the registered
macOS arm64 host. Supply the approved tag and fingerprint from inspection.
A missing or changed fingerprint stops the probe before reservation.

```sh
node --import tsx scripts/run-codex-rolling-stable-candidate.ts \
  --probe-release rust-v0.180.0 --base <base-commit> \
  --expect-candidate <candidate-fingerprint> --checkout-context isolated-worktree
```

Use a clean linked worktree registered to the [authorized checkout](../../.github/LOCAL_CANONICAL_VERIFICATION.md).
Verify that the fetched `origin/main` represents the reviewed repository.
The declared base must be the unique merge base of that ref and the tested
head. The installed checkout can stay on its existing revision with its
unrelated files intact. The default canonical context still requires a clean
task checkout with local `main` at the declared base. Both contexts use the
same private evidence directory under the registered checkout. Moving to
another worktree cannot replenish the budget. No CLI option accepts an
alternate evidence directory or anchor.

Use `--follow-stable --base <base-commit>` only when the grant covers
discovery of the current release. That mode reads `latest` once and can also
take `--expect-candidate` to decline a changed selection. Both probe modes
recheck the frozen tuple before acquisition. The [release decision policy](#release-decision-policy)
applies. Scheduling and automatic adoption remain outside these commands.

Ordinary discovery uses the highest version already present for this platform in
the reviewed registry or local rolling evidence, regardless of lane outcome.
It does not retry a registry candidate, older release, or locally attempted
release. The existing record for the same version returns its original evidence
without another archive acquisition or runtime attempt. Unreadable or conflicting
records fail closed. The inventory allows at most 1,000 top-level JSON files.
Review evidence retention separately if the limit is exceeded.

Discovery cross-checks latest and exact release metadata, the annotated tag,
its peeled source commit/tree, and the one standalone CLI tarball's asset ID,
size, URL and official SHA-256. Unsupported tag shapes or missing/ambiguous
identity fail closed. No upstream macOS signature is claimed. Downloaded bytes
must match the frozen size/digest before the managed-store owner's bounded tar
parser checks a single regular native member. The native SHA-256, file mode,
Mach-O architecture and CLI version bind the isolated provider-free probe.
The CLI version check executes inside that probe's disposable environment.

The isolated probe checks `--version`, `initialize`, `initialized`,
`account/read` with refresh disabled, and `config/read`. For 0.180.0 and
later stable builds it also checks `getAuthStatus` without requesting tokens
or refresh and `configRequirements/read`. Require a signed-out account,
ChatGPT as the sole permitted login method, read-only access and disabled
cloud skills. Reject unexpected events through shutdown. Never retry with
older settings. Each build keeps its own source, archive, native and probe
evidence.

The dedicated probe accepts at most one initial
`remoteControl/status/changed` between the initialize response and the
account response. Require a well-formed disabled snapshot with no environment
binding and verify `features.remote_control=false` in effective configuration.
Active, unknown, repeated or late status stops the probe. Record only the
phase, status category, bounded count and reason in `notification_review`.
Never persist server names, installation IDs, environment IDs or raw params.
Those observations describe a disposable home. In 0.180.0 the upstream
[feature key is retired](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/features/src/lib.rs#L2961-L2966).
Reading its value back cannot prove how an existing home will start.

The probe does not load the user's Codex home or global binary. No authenticated
canary, thread, turn, provider request, production registry mutation, or Strict
Agent Identity operation is available through the rolling cycle command.

## One reviewed correction to a failed probe

Keep the original outcome and reservation. A new head, a changed default
or an empty worktree grants no new attempt. If a defect in the checker
explains a settled failure, first demonstrate the correction with synthetic
inputs. Record the prior receipt fingerprint, exact candidate, reviewed
change and replacement tree, remaining allowance and separate authorization
in the existing review. Include the reason the new observation can change
the decision. The trusted operator verifies that grant before invoking the
command. The review digest identifies the decision and carries no authority
by itself.

Only for that approved correction, append
`--supplement <prior-receipt-fingerprint> --review <review-fingerprint>`
to the named probe above. The original must be a single, settled
`HOLD_PROVIDER_FREE_CONTRACT` on the dedicated profile with matching
build and registry, no authenticated claim or result and a different
checker tree. A fixed sibling directory ending in `.probe-supplement`
reserves the sole additional observation before acquisition. Interruption
consumes it. Preserve both records, including any failed result. A change
of review, worktree or revision cannot reserve a second supplement.
The old [#1234 procedure](#explicit-reviewed-re-entry-under-1234) remains separate.

An independent diagnostic with no rolling receipt cannot use this option.
Count it against its own allowance. Any first formal probe requires its own
authority and must reference the diagnostic in the review. Never fabricate
a prior receipt or rerun a real-account attempt under this rule.

## First native canary review

Before a Mac probe, check for an existing rolling receipt. If a 0.180.0
receipt records only four methods, preserve it and review the missing
observations separately. The six-method check will reject it. Discovery
cannot renew the attempt or replace the receipt.

`prepareCodexFirstNativeReviewV01` binds the exact build and probe receipt
to the proposed profile, model, reasoning effort, state access and authority
scope. The caller supplies fingerprints for the state review and account
scope. A digest alone cannot establish that access was approved. First
review requires no earlier failed canary and grants no login, provider call
or execution. Only the separate manual entry below admits a real 0.180.0
first trial. Later builds remain closed to it.
Preserve the historical #1234 re-entry records and attempt limits.

The first review binds a private file store and disposable HOME, CODEX_HOME,
SQLite, temporary and task directories. The exact server arguments bind the
model and reasoning effort. They retain the dedicated restrictions with
approval policy `never` for the trial. The credential-free probe still uses
`on-request`. Its digest and its six observations keep their original meaning.

`prepareCodexFirstNativeFixtureV01` builds a single-use test binding for
the pinned zero-network fixture. It uses a temporary marker outside the
receipt directory. It cannot select a CLI, enter the credential broker,
use the historical scoped command check or spend a Mac attempt. The fixture
exercises the normal adapter transport, thread and turn lifecycle. The
offline check and adapter share the following rules.

- Accept at most one disabled remote-control snapshot before the first
  account response, after initialization. Accept one optional ChatGPT
  `account/updated` with reason `workspaceRoutingReady` during the initial
  reads. Check the user, workspace and backend origin before requesting
  authentication status. Require ChatGPT and the reviewed effective settings.
  When readiness arrives, read all four observations again. Stop on missing
  identity, changed scope or settings, repeated or late events, including
  changes received as the process closes.
- Require one fresh ephemeral thread in the empty task directory, no
  instruction sources or named permission profile, read-only sandbox,
  disabled sandbox network, user reviewer and no model fallback. Bind
  model and effort again on the single fixed turn. Refuse resume, tools,
  commands and server requests. Require the fixed success marker and empty
  result arrays. Check settlement and cleanup after the result.

**Before a real trial.** Keep the real binding closed until the operator
has a separately approved login and account scope. Use an official sign-in
inside the same private environment with file storage. Allow for host
authentication traffic, refresh and writes there even with
`refreshToken: false`. Never copy production credentials or open the
production home, keychain or databases. A temporary thread alone cannot
isolate startup migrations. If account identity needs an initial lookup,
authorize that lookup before access. Stop if the account cannot be matched.
Bind any real reservation to the registered shared history and the exact
receipt, source review and grant. A copied receipt, a synthetic pass and a
digest cannot authorize it. Keep the one-attempt, one-turn, 60-second limit.

### Manual 0.180.0 first trial

The original reservation and the separately reviewed follow-up have both
been spent. The command below documents the original procedure. Keep the
first hold and the later local result distinct. No attempt remains.

Use only after reviewing the specific upstream changes and obtaining the
owner's approval for one fresh browser login and one fixed model turn.
The owner must be present and select their personal ChatGPT workspace.
The flag records operator intent. A plan label cannot identify the owner.
Use a clean registered Mac linked worktree at the approved commit and the
existing six-method receipt in the registered checkout. Verify its file
hash and both approved fingerprints before starting.

```sh
node --import tsx scripts/run-codex-first-native-trial.ts --base "$BASE" --head "$HEAD_SHA" --candidate "$CANDIDATE" --receipt "$RECEIPT" --model gpt-6.3-astra --effort medium --owner-browser-login
```

The command checks shared history, revalidates and stages the exact release
and checks private inputs, managed preferences and callback port 1455.
Do not start another login concurrently. With the browser ready, allow the
official client to open the sign-in page automatically. The exclusive
`.ordinary-canary-claimed` marker spends the attempt before login. The 60 s
budget includes browser interaction and the adapter. Cleanup still runs on
timeout. Never retry after reservation, including on cancellation or uncertain
completion. Reconcile the registered history after interruption.

Login and app-server use the same disposable file store, with local MCP OAuth
storage disabled. Strict configuration is specific to app-server. Only the
fixed prompt can reach the model. Host login, routing, refresh and provider
traffic are possible. The sandbox network restriction applies to the task.
The first account response must identify a personal plan and the expected
ChatGPT origin. Pin the user and workspace route in memory across rereads.
The owner controls browser sign-in. Never record URLs, credentials, account
data, or child output. Confirm process settlement and temporary state removal.

Keep the bounded CLI summary with the review outside rolling history.
`turn_started` means an acknowledgement was observed. Its absence cannot
establish zero provider calls. Leave the original source-delta hold intact.
The historical result format describes a different failure. Do not create
a result in that format. A pass does not qualify the runtime or change the
default. No ordinary service, updater or CI job invokes this command.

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
| `HOLD_PROVIDER_FREE_CONTRACT` | The probe failed. On the legacy path, its identical confirmation also failed. |
| `HOLD_NONDETERMINISTIC_GATE` | The legacy probe failed and confirmation passed. The candidate remains HOLD. |
| `HOLD_CLEANUP` | Process/stream settlement or disposable cleanup was incomplete. Confirmation is suppressed after failed settlement. |
| `HOLD_INTERRUPTED_OR_INCOMPLETE` | Acquisition, identity, or invocation did not complete. No automatic retry. |
| `HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED` | Runtime gate passed, but exact upstream runtime source changed. |
| `HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA` | Runtime gate passed, but schema, removed source, unknown scope, incomplete source coverage, or unavailable comparison needs review. |
| `AUTHENTICATED_CANARY_REQUIRED` | Runtime gate passed and complete exact trees establish compatible irrelevant differences. Candidate evidence is ready for review; a separately authorized ordinary canary is required before qualification. |

The first successful provider-free attempt proceeds without repetition.
For 0.180.0 and later, stop at the first failure. Only the legacy path
permits one unchanged confirmation with fresh isolated state after failure.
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
Keep the original disposition. For a proposed trial, review the fields the
adapter consumes and changed behavior affecting authentication, configuration,
state, effects and cleanup. Record that assessment against the exact receipt
and name any unresolved risk that could affect that trial. A generated
schema path count alone cannot determine compatibility. Unused UI changes
need no individual sign-off. A bounded review can support a separate
authorization decision while automatic qualification stays blocked.

## Evidence and lifecycle

Local records live in `.augnes-local-verification/codex-rolling-candidates/`,
keyed by release tag/platform/architecture and bound to the frozen tuple.
The [history reader](../../lib/vnext/native-host/codex-rolling-history.ts)
counts only exact release receipts. A historical ordinary canary result
uses its own fingerprint and must match the original receipt, claim, build
and settled execution. A claim without a result stays consumed. Orphaned,
malformed, pending or inconsistent evidence stops new reservations. Never
rename or delete historical records to make the scan pass.

A changed tuple for that same release cannot create another attempt budget.
Exclusive creation happens before
acquisition. Atomic updates bind the exact Augnes base/head/tree, registry and
profile fingerprints, archive/native identity, bounded probe results, source
classification, and cleanup. A record prevents a new invocation from granting
the same candidate another attempt budget, including after interruption.
Ordinary repeated invocations return existing evidence with its original
source binding. They cannot requalify it for a new head. A registry or
evidence mismatch stops the operation. Local records provide integrity
evidence and grant no adoption authority. Do not delete records to retry a failing release.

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

### Select regressions from the delta

Use the original exact-tree classification first. The offline index groups
changed paths by likely consumers. Groups overlap. An empty group does not
prove absence of an effect. Trace renamed, removed and unclassified code to
the compiled target and the methods Augnes actually uses. Sample by contract
and affected dependency, including shared code behind other clients. Avoid
assigning a separate test to each changed path. Keep unresolved relevant
changes on hold.

| Changed surface | Compare first | Reuse or select |
| --- | --- | --- |
| Packaging, release or store | Tag, commit, target, archive and native bytes, helper and rollback tuple | Registry, production-runtime and managed-store fixtures. Verify new bytes before an authorized launch. |
| Configuration, account or refresh | Effective and managed policy, login, storage, account route, refresh and persistence | Rolling startup fixtures and ordinary-auth cases. New account access or writeback needs a scoped trial. |
| Protocol or permissions | Used request and response fields, notification ordering, opt-ins, local paths, sandbox, decision scope and replies | Rolling and adapter callback fixtures. Refuse hidden grants and change the profile when semantics change. |
| Persistent state | Migrations, rollout formats, media, recovery and effects of opening the home | Reuse the matching state round trip. Exercise only uncovered data formats or settings on disposable state before cutover. |
| Lifecycle | Owner release, same-turn read and resume, approvals, time left, cancellation and cleanup | Project-client runs, operator pilot and repository delegation fixtures. Confirm live continuity separately. |
| Other clients and platforms | Build graph and shared library use | Document why a UI or platform change is outside the selected target. Route shared effects to the appropriate row. |

Use `scripts/test-codex-rolling-stable-candidate.ts` for the common gate.
For changes confined to upstream documentation with an unchanged runtime
and schema, keep applicable protocol and fixture evidence. Record the new
release identity and complete any required build-specific checks. When the
semantics still apply, bind the reviewed build to the existing startup
policy in the [implementation binding](../../lib/vnext/native-host/codex-runtime-implementation-binding.ts).
Confirm the target and profile before downloading or staging. A matching
profile alone cannot select an unknown build. Preserve each earlier
result's inputs, scope, failures and consumption. A different build does
not inherit an authenticated result, a native digest or approval to run.

### Ordinary 0.180.0 launch under review

The [adapter](../../lib/vnext/native-host/codex-app-server-adapter.ts)
prepares these restrictions only for the exact reviewed macOS arm64 build.
They confer no eligibility. Keep the proposed entry outside the registry
until the review is complete. An ordinary qualification must match its
reviewed release tag and source commit and resolve every outstanding delta.

The [proposed v0.2 profile](../../lib/vnext/native-host/codex-runtime-implementation-binding.ts)
is review material outside the registry. The v0.1 profile fixes null client
capabilities. This build needs visibility of experimental fields, including
[workspace routing](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/app-server-protocol/src/protocol/v2/account.rs#L683-L708).
The [transport](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/app-server/src/transport.rs#L178-L185)
can otherwise strip [extra command permissions](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/app-server-protocol/src/protocol/v2/item.rs#L1759-L1786).
Keep the narrow method and effect checks below. A renamed copy of the old
semantics cannot satisfy a new-profile decision.

1. Require the expected absolute home and native file-backed ChatGPT login,
   including the reviewed file default. Check managed requirements and
   effective project configuration. Refuse split SQLite storage, another
   credential backend, account switching, a custom provider or endpoint,
   unreviewed hooks, managed network or auto-review rules, conflicting
   restrictions and broader sandbox settings. Do not
   override a user's credential backend. Suppress background rollout
   conversion and image blob storage for the process. These settings cannot
   prevent every state migration or credential write.
2. Set `CODEX_INTERNAL_APP_SERVER_REMOTE_CONTROL_DISABLED=1` only in
   the child's environment. This [internal CLI switch](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/cli/src/main.rs#L1457-L1468)
   selects ephemeral disablement. Otherwise the [initial disabled snapshot](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/app-server-transport/src/transport/remote_control/controller.rs#L275-L295)
   can precede resolution of saved preferences. Verify the switch again when
   reviewing another build. Require one disabled snapshot after initialization
   and before the first account response. Reject later status changes.
3. On one initial `workspaceRoutingReady`, recheck the same owner, any
   previously observed route and effective policy once. Reject subsequent
   changes. Check timing on the native build. Require a persistent thread
   reporting the selected CLI on start, read and resume.
4. For this build, require a stable ChatGPT user ID and verified workspace
   route before opening a thread. On the first confirmed startup retain only
   per-run fingerprints of the user with the home, and of the route. Both direct and delegated
   recovery take these from the original run. Compare the owner on the first
   account response. Defer `getAuthStatus` until the route is available and
   matches, since the CLI may refresh credentials. Allow the single routing
   reread above. Require a no-token ChatGPT status, then recheck the owner
   and route. Stop on later drift. Missing or conflicting bindings prevent
   `thread/read`. Preserve the task for reconciliation. Never backfill an
   earlier identity from the current login or substitute an email address.
5. Confirm the same session, provider, working directory and one local
   environment and workspace root on start and resume. A disk-only read can
   lack environment details. Require user review on request, disabled network
   and no extra writable roots or temporary directories for workspace writes.
   Accept only representable local path grants for the turn. Refuse command
   permission additions, network or session grants, incompatible path
   entries and settings changes. Offer only supported one-shot decisions.
   Missing confirmation, unexpected messages or an auth recovery during
   execution require settlement before further work.

#### Evidence still needed for persistent work

The native [authentication manager starts before the client checks](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/app-server/src/lib.rs#L604-L618).
Even with both [status flags disabled](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/app-server/src/request_processors/account_processor.rs#L1142-L1168),
the manager [may refresh or return cached state](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/login/src/auth/manager.rs#L2853-L2866)
and [write back tokens](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/login/src/auth/manager.rs#L4016-L4038).
A status reply cannot establish a successful renewal or prove zero writes.

Use one separately authorized, isolated persistent-work trial for the
uncovered questions. Agree on the exact bytes, approved login and workspace,
storage and renewal effects, permitted model and tool, total time, calls,
attempts and cleanup before startup. Use a disposable home and project.
Exclude production state, stores and unrelated integrations. Never copy
credentials into a fixture. Preserve the spent one-shot trial and its
original invocation rules. Before qualification use a reviewed isolated
protocol exercise within that grant. The production selector must continue
to refuse the candidate.

- Confirm startup order, route, policy and state location. Use a bounded
  persistent task with one harmless approval. Observe from a second client,
  settle the decision once and verify release of the first owner.
- Reopen under the same account and build. Read the original thread and
  reconcile its turn with the remaining allowance. Resume only when needed.
  Record completed, interrupted, still active or unknown as observed. Never
  create another turn to replace it. Reopen after a legitimate credential
  renewal and verify only the permitted store changed, without collecting
  secret values. If renewal was not observed, keep it unknown until covered
  by a scoped observation or equivalent evidence for that backend.
- Verify return to A on the disposable data B wrote, including the formats
  actually needed. A signed-out marker round trip and a temporary authenticated
  turn do not cover authenticated history. Verify process and stream settlement
  and authorized cleanup. Use the existing selector with an isolated checkout
  pinned to B only after separate qualification and execution decisions.
  Preserve the production pin throughout the rehearsal.

### Choose a build for one task

Use one eligible `pinned_exact` default. Resolve the qualified artifact and
implemented profile for a new task, recheck managed bytes before spawn and
check the observed CLI identity after startup. The store's `latest_qualified`
ranking can inform a review. It does not assign a runtime to a live task.
Keep a candidate out of production and retain the eligible last-known-good
build for rollback. A withdrawn, revoked, expired or ineligible build cannot
start or recover work. Do not substitute another build, a global executable
or a caller-supplied path.

### Prove continuity before expanding a rollout

Use a separately authorized trial with default A and newer qualified B.

- **Single default during a maintenance window.** Rehearse switching to B
  and back to A in isolation. For either switch, block new admissions across
  all affected hosts and databases. Let existing owners finish. Keep
  admissions blocked through the switch. Just before switching, verify
  that no queued, running, detached, approval-pending, resumable or
  unresolved work remains. Include automated starts and recovery requests.
  Check all affected run ledgers, pending decisions, unsettled resume attempts
  and current runtime claims read-only. A latest-run projection can miss older
  work. Shutdown can cancel work. Neither proves that owners have finished.
  Hold if coverage is uncertain.
- **Same-build continuity.** Prove recovery of a task on B with its original
  build and profile. Disconnect and reconnect the observer. Reading the task
  must leave its owner intact.

Before takeover, require an explicit recovery decision and either confirmed
release or verified exit of the owning process group. After a host restart, resume that task on B
with its original run, thread, turn, packet, root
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

### Protect existing work and the return path

Both cutover and rollback require a separate user decision and reviewed
manifest change. The ordinary adapter reads the current pin on resume.
Before resuming ordinary or delegated Codex work, compare the original
adapter, capability, CLI and managed artifact fingerprint, including native
bytes and profile, with the current selection. For the proposed startup also
require the saved account, route and session bindings. Reads and replayed
starts cannot claim a missing writer or change a live run to paused. A
disconnected view can require reconciliation while the durable owner remains
active. Preserve the run until the owner is known to have exited or released it.

Keep the original run start and timeout through disconnects. Subtract elapsed
wall time, including admission, and apply any tighter current cap. Reject
missing bounds, clock regression, exhausted time, pending approval or
cancellation and changed bindings. Only the owning controller may submit a
new operator decision. A resolved approval cannot be reused after reconnect.
Legacy records without the required evidence stay intact for reconciliation.
The ledger cannot select a different build or renew a grant.

- **Before installation or cleanup**, retain both registry entries and
  verify the managed files and A's eligible last-known-good manifest.
  Cleanup can run even when reusing an installation. For a reviewed pair,
  it protects the installed native-only and helper directories together
  for the active and eligible rollback builds. Each still requires its own
  validation before use. Stop on missing or uncertain rollback evidence.
- **Scoped work** requires a separately supported build. If none is available
  on B, require an explicit decision to pause new scoped work and verify no
  unfinished scoped obligation remains. Otherwise hold the switch. Never
  substitute ordinary permissions or infer helper support from an account test.
- **State** can change at startup. Compare ordinary home, authentication,
  effective migration settings and persistent-thread behavior with the trial.
  In isolation check A can reopen and update the state touched by B, including
  the history and attachment formats actually used. Preserve B's new writes.
  Stop if required data cannot be recovered. Do not restore a stale snapshot
  over new work.

Roll back only the default selection. Hold tasks if A cannot run the requested
model. A default change never migrates a run, reverses a database migration
or restores account state. Retire a build only under separate removal authority after
checking all affected hosts and databases for unfinished work, active
selections and rollback obligations.

## Verification ownership

Synthetic tests cover named releases independent of latest, mixed historical
records, shared worktree reservations, bounded initial notifications,
reviewed correction eligibility, frozen identity conflicts, acquisition,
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
