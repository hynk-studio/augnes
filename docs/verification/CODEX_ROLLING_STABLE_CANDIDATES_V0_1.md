# Codex rolling stable candidates v0.1

Phase 5 of CDX4 is a manual, bounded candidate pipeline. Its owner is
`lib/vnext/native-host/codex-rolling-stable-candidate.ts`; its entry point is
`scripts/run-codex-rolling-stable-candidate.ts`. It is separate from the
checked-in qualified-runtime registry and production selection.

## Assignment after qualification

A probe or canary cannot enter ordinary execution. The default host continues
to use the production pin. To opt in at trusted host composition, pass the
result of `createCodexInteractiveRuntimePolicyV01` to the live service as
`interactive_runtimes`. There is no HTTP, environment or automatic latest
selector. No alternate production adapter is installed by this change.

- `for_new_task` reads an exact assignment keyed by workspace, project, packet
  ID and fingerprint. Return null for the pin, or the exact registry ID of a
  newer reviewed, qualified build. Keep the lookup synchronous and read-only.
  Admission checks the same packet and assignment again after preflight.
- `retained_adapter` returns a stable, already authorized adapter instance for
  a non-default build. Each executor owns its isolation, executable checks and
  launch authority. Neither lookup can supply a path, install or start a build.
  Missing material or incompatible contracts stop admission without fallback.
- Withdraw new assignments by returning null. Preserve the original binding
  across service restarts and pin changes. Recovery resolves the recorded build
  and checks current eligibility. Revocation, expiry, a failed security floor
  or removal of direct native support also block recovery.
- Automatic store pressure preserves the pin and reviewed ordinary builds.
  `assessInteractiveRuntimeRetentionV01` checks one database across all projects.
  Retain unresolved builds. A review result allows an operator to examine
  other databases, active hosts, the pin and rollback obligations before a
  separately authorized retirement. It never removes a file or grants execution.

### Retirement review for a shared ordinary store

Before withdrawing a build, enrol the physical databases and stores with
`bindRetirementLocationV01` and record each service's
`retirementHostFingerprint` in an independently maintained inventory. A new
service generation requires a new enrolment. Never reconstruct the expected
list from the hosts that happen to respond.

Set `recovery_only` to the exact withdrawn identities when composing each
replacement service. Keep their executors available for recovery. A stale
packet assignment cannot override this fence. A service restricted to the
fixed pin can only assign that pin. Unknown injected executors fail closed.

Call `assessCodexRuntimeRetirementV01` from trusted maintenance code with
the target identity, entry ID, inventory and live service objects. This
synchronous review checks locally accessible files and service instances in
the same process. Remote or unobserved owners remain outstanding. The caller
owns completeness across installations. Do not run full artifact reads on a
request path. No host discovery, network operation, CLI probe or file removal
is part of the assessment.

- Retain if any owner can assign or is using the target, any ledger is
  unresolved, a source changes during collection, or the ordinary production
  pin and its independent recorded fallback cannot both be verified.
- A review result measures the logical bytes of each target's ordinary files.
  It grants no authority to retire a build. It does not measure reclaimed disk
  blocks, cover other lanes or prove that a host will stay idle. Recheck all
  owners and stores before any separately authorized change.
- `scripts/test-project-client-runs.ts` exercises withdrawal, recovery and
  reversible quarantine with two local services, a delayed database copy and
  a disposable synthetic store. It never touches the installed runtime.

### Direct child services sharing the same local files

For a trusted supervisor that owns the service processes directly, use
`assessCodexProcessRetirementV01(input, owners)`. Keep local services in
`input.hosts`. Include both their fingerprints and the separately registered
child identities in `input.inventory.hosts`.

1. Declare every expected child slot in `CodexRetirementOwnersV01` before
   collection. Keep this roster for the supervisor's lifetime. Each child
   runs one service and calls `serveCodexRetirementOwnerV01(service)` once
   on its dedicated inherited IPC channel. The supervisor owns the child,
   startup, error handling, shutdown and exit verification.
2. At startup, call `owners.register(slot, child)` with the direct Node child
   handle and save the returned identity in the inventory. It binds the slot,
   registration generation and service. Block replacement until exit is
   observed. A disconnect or a kill request alone leaves the slot occupied.
   After restart, explicitly enrol the replacement and update the inventory.
   A failed registration leaves that generation unavailable.
3. Await the assessment. Each child must answer two fresh challenges about
   the same build over its original channel. The default deadline is two
   seconds per exchange. Missing, stale or inconsistent evidence retains the
   build. The check spans both rounds with the same read-only SQLite handles,
   compares admissions and rechecks store evidence and database versions.

The trust boundary is the supervisor's choice of code and child handle.
There is no discovery, remote attestation or persistent reconnect. A launcher
that starts another service process cannot answer for that service. Keep
the build if any owner is outside the inventory, including after supervisor
loss. The installed supervisor still uses the default launch path.

The project run test also forks two services and replaces one. It exercises
a real assignment fence, delayed ledger and disconnect, and injects dropped,
replayed and altered messages at the receiving end of the test channels.

### A service behind one detached launcher

On Linux and macOS a trusted supervisor may opt into the observation relay.
Fork `scripts/runtime-child-launcher.mjs` with a dedicated IPC channel in a
detached process group and pass `--codex-retirement-ipc-v1` before the service
arguments. The direct service must own the run service and serve the protocol
above. The private ownership listener only proves the launcher is alive.
The relay forwards bounded, correlated observations. It has no lifecycle
commands. The default launch still gives the service no IPC channel.

Use `CodexRetirementOwnersV01.forLaunchers(slots, database, history)` and
register the launcher handle for each slot. Include the local database in
the ledger inventory. Each identity binds the slot, service, generation,
launcher and service process IDs, local host and physical database. Verify
the direct parent and group at registration and during both observation
rounds. Keep the build on any unavailable or inconsistent observation.

- Only a lifecycle owner that has established a fresh installation with no
  earlier owners can supply `{ kind: "initial" }`. Persist the complete
  `launcherRegistrations()` privately and keep the returned identities in
  an independently trusted inventory.
- A successor supplies `{ kind: "restart", previous, expected }` from these
  two sources. Require every old group and service PID to be absent before
  enrolling replacements. Obtain new identities and reassess all stores,
  ledgers and services. Channel loss never proves a prior owner has exited.
- With the caller-managed route the caller owns durable enrollment and
  roster completeness. Missing or
  uncertain history, an interrupted handoff, an untracked owner or a service
  behind another fork must keep the build. This helper cannot detect a
  caller that omits an entire slot from both sources or falsely claims first
  installation. No installed service opts in here.

The project test exercises the real launcher and a fresh supervisor process
in an isolated fixture. The first supervisor drops its channel and stays to
reap the old group. The test verifies a surviving service, a stalled service
and service shutdown while the launcher still answers ownership requests.
Only a complete fresh assessment can return a byte count for human review.

### Durable enrollment across supervisor restarts

For an isolated, trusted lifecycle owner, reserve the full service roster
**before the first fork** with `CodexRetirementOwnersV01.reserveLaunchers`.
Use a canonical database path, a fixed ordered list of expected slots and
two dedicated absolute paths under trusted parents. Keep the inventory
outside the ordinary registration backup. Neither location is a product
database. No installed startup path selects this mode.

1. Use `"provision"` once, only after independently establishing that the
   installation has no prior owners. Both private directories must be new.
   For ordinary replacement use `"resume"`. The reservation checks the existing
   generation, slot list, physical scope, service identities and old process
   groups and PIDs before it allows the next supervisor to launch anything.
2. A successful reservation persists an empty cohort first. Start one
   detached launcher per slot. Register each handle once. A failed first
   attempt consumes that slot even if the channel was already closed.
   Never fork a replacement under the same reservation.
3. Each successful registration persists private process coordinates in
   the records directory. The separate SQLite inventory stores expected
   identities and the record digest. Its directory holds one current
   generation marker. An immediate transaction serializes writers. The
   writer checks its predecessor and syncs the new record before committing
   the inventory. No transaction spans an IPC wait.
4. Read the complete set with `readLauncherEnrollmentV01` and include its
   identities in the independent runtime inventory. Reassess using the
   live owners. The snapshot rechecks both records and the current marker
   across the observation rounds. A restored record grants no IPC channel,
   service authority or cleanup permission.

Any missing slot, split write, ambiguous generation or failed reservation
keeps the build. Stop further launches for that roster. Preserve both
locations and reconcile outstanding processes with the lifecycle owner.
There is no time-based reset. Do not fall back to the caller-managed
`forLaunchers` route or provision a new inventory on restart. Replaying
both old files still fails against the current marker. Rolling back the
trusted directory itself together with all local evidence, or omitting
a service at initial enrollment, is outside the proof.

The packaged UI starts a standalone server. Development via `next dev`
introduces another worker that can be replaced. The HTTP bridge calls the UI
and does not prove ownership of the UI service. Enrol the actual service
instances. Keep the build when an intermediate fork or additional instance
remains unverified. The integration fixture exercises a separate successor
with no inherited IDs, interrupts a reservation before fork and injects
a failed inventory commit after the record write.

### Recovery after observation and before admission

To opt in at provisioning, include `recoveryPublicKey` in the locations.
Use canonical base64 of the lifecycle approver's Ed25519 SPKI DER public
key. Keep signing authority outside the supervisor and observation path.
An existing installation cannot adopt or replace a verifier during resume.
This protocol assumes trusted launch code, one fork per declared slot,
one host and PID namespace, and protected local evidence. There is no
installed signer or automatic recovery job.

1. Call `observeLaunch` on the actual detached handle. A fresh response
   from the direct service binds its host, generation and process pair.
   The supervisor writes a pending entry and advances the private marker.
   The service has no admitted identity yet. Call `register` on that same
   handle for a second challenge and durable admission. In this mode
   calling `register` directly performs both steps.
2. After an interruption use `inspectInterruptedLaunchV01` with the original
   roster and paths. Its counts convey observation only. A positive count
   of live pairs confirms survivors. Zero alone cannot establish exit.
   A missing slot, including death between fork and the first durable
   observation, stays blocked even after every known process exits.
   An invalid record or unsupported history returns `unavailable`.
3. Only a complete union of admitted and pending entries with at least
   one pending entry can reach `review`. The old supervisor, every launcher
   PID, launcher group and service PID must all be absent. Unknown results
   and PID reuse block recovery. Ordinary resume of a complete cohort in
   this mode also requires its previous supervisor to be gone.
4. After independent review, sign the exact UTF-8 `binding` for this
   reservation action and checkpoint. Supply it and the base64 signature
   to `recoverLaunchers`. The writer verifies the decision and rechecks
   absence under the inventory lock. The signature has no clock expiry.
   Its first successful use replaces the checkpoint and invalidates replay.
   Recovery grants an empty reservation only. Register fresh services and
   repeat the full retirement assessment. No step signals a process to
   stop, removes an artifact or authorizes a version change.

### Hold the direct service until registration commits

A dedicated service can opt into a startup barrier on Linux or macOS.
This uses the recoverable enrollment above. The installed supervisor,
the legacy observation relay and the development server do not select it.

1. Reserve every slot before launching. Fork `scripts/runtime-child-launcher.mjs`
   with `execArgv: []`, a detached process group, piped stdin, a dedicated
   IPC channel and `--codex-enrolled-start-v1` as the first launcher argument.
   The supervisor must exclusively own the input writer. The launcher
   forwards the socket directly to the service and closes its own copy.
2. In the dedicated child, await `startEnrolledCodexServiceV01(options)`
   before exposing any work handler. Use only the returned service.
   It answers registration challenges while the instance is still private.
   Do not start a second instance or expose an independent singleton.
   Finish the entrypoint on refusal. The default wait is ten seconds.
3. Register every launcher using the durable supervisor. Then call
   `owners.permitLaunch(slot)` once per child. A synchronous check requires
   current committed records, live services and a clear predecessor.
   Each socket carries one fixed-length digest of the startup action,
   service identity, generation and process pair followed by EOF. The
   socket conveys authority. The digest correlates this particular launch.
   Observation messages cannot grant startup.
4. A missing, truncated, extra or mismatched frame, lost connection
   before permission or expired deadline leaves the service unavailable.
   A completed write alone cannot establish that the application is ready.
   Treat any interrupted send as a possible start. Check the existing
   service and its group before considering a successor.

A permit releases one service. It confers no operator, provider, recovery
or retirement authority. A granted service can survive supervisor loss.
Keep the previous build while its owners remain uncertain. A missing first
record still blocks recovery even if the waiting child exited. This relies
on trusted entrypoints and handles. It does not constrain other services
or code that starts work independently of the gated instance.

### Confirm application readiness after permission

Use a complete roster of gated launchers. Keep registration, the attempt
to send a permit and a live application response separate.

1. Before sending any permit, the supervisor commits an intent for that
   slot to the existing private enrollment. A failed commit stops the
   write. The first intent initializes the roster's receipt history.
2. After the dedicated entrypoint releases the service and the application
   installs its work handler, call `bindEnrolledServiceReadinessV01` once
   with that same instance and a synchronous, read-only predicate. Return
   true only while the handler can accept work. An absent, throwing or
   closed handler cannot confirm readiness. This contract trusts the
   application's predicate and does not probe the model or user data.
3. Call `owners.checkLaunchReadiness(slot)` for a permitted slot.
   The gated relay carries a fresh observation challenge to the service.
   Check the generation, challenge, host, actual process pair and complete
   enrollment before recording the first positive response. A false
   response leaves the application unready. A missing or invalid response
   leaves the outcome unknown and the call rejects. Probe again without
   reissuing a permit. Use `owners.checkRosterReadiness()` for a fresh
   round across the roster. A positive sample is not a lease.
4. On supervisor loss, use `inspectEnrolledStartupV01` with the original
   locations, database and ordered slots. Each receipt records history
   for that exact cohort. `unissued` means this supervisor recorded no
   attempt for the slot. `unconfirmed` means an attempt was committed and
   delivery or readiness may be unknown. `acknowledged` means a positive
   response was recorded at least once. None establishes current readiness.
   Before the first intent and for older or inconsistent records this
   inspection returns `unavailable`.

Check the separately reported process evidence. A partial start, an old
positive receipt or an unanswered challenge cannot authorize another
launch. A `restartable` observation requires the supervisor, every launcher,
group and direct service to be absent. Ordinary `resume` checks again before
reserving an empty cohort. The successor inherits neither an IPC channel
nor a permission to adopt, terminate or issue more work to a survivor.

### Route live requests to the enrolled application

For a trusted dedicated application with one JavaScript global object,
use `startEnrolledCodexApplicationV01(options)` in place of the private
service entrypoint. Call it before anything resolves the default live
host. An existing singleton prevents startup. Await permission, install
the application handler and bind its readiness predicate as above. Keep
the HTTP listener private until the application has finished initializing.

The reservation prevents lazy construction while waiting and remains
in place during shutdown or failed startup. End the dedicated process
on refusal. To revert, settle the old owner under the existing lifecycle
rules and launch a fresh process with the previous entrypoint.

The default live lookup checks object identity on every resolution.
A replacement or missing singleton makes new probes negative and
refuses resolution. Even a handler with an explicit override must use
the enrolled object. A matching generation, adapter or prior receipt
cannot substitute for the same instance. In a shared realm, separately
bundled handlers recognize typed refusals from the registered owner
by constructor identity. They never infer a public error from its fields.

- Repository managed operations and live host round trips share this
  lookup. Continuity readers also use it and may have no live observation
  when the owner is unavailable. Existing session and grant checks apply.
- The predicate samples availability. A busy owner can still receive
  requests, including reads and cancellation. The application controls
  new admissions and draining. A probe grants no authority and cannot
  revoke references that a request already holds.
- The empty-body compatibility path, bounded automation with its own
  local verification adapter and prospective re-entry stay separate.
  A positive live-host sample says nothing about those roles.

The project test exercises the actual exported route handlers with
disposable operator state and a deterministic adapter, including a
separate route bundle. This does not establish coverage of a listener,
another global object, a worker pool or an installed build. The ordinary
entrypoint and installed supervisor do not opt in.

### Pause admission without interrupting existing controls

Use `beginEnrolledApplicationDrainV01(host)` on the bound application
owner before a planned change. This is a local lifecycle operation.
The observation channel can sample readiness but cannot initiate, undo
or complete a drain. Starting one makes fresh readiness negative without
rewriting the launch receipt, revoking authorization or calling shutdown.

- Live starts and resumes, including managed repository work, stop at
  admission. The route captures the owner and admission epoch before
  reading the request body. A rejected live start returns HTTP 503.
  Existing task and recovery responses retain their own error contracts.
- The owner checks again before committing a session change, grant
  consumption or runtime transfer. An interrupted transaction rolls back.
  An admitted repository handoff already committed here remains counted
  across its launch checks. Admission does not replace those checks.
- Keep the original owner reachable for authenticated reads, approval
  decisions and cancellation. Wait for the invocation to settle and the
  controller to release its resources, including after cancellation.
  A result alone cannot establish cleanup.

Call `inspect()` on the returned handle. Counts cover in-flight requests
and controllers and can overlap. They are not a count of distinct runs.
While `draining`, wait or use `abort()` to reopen the same owner. A fresh
request is required after reopening. A stale handle has no authority.
An unknown owner or unconfirmed stop yields `hold`. Resolve uncertainty
under the existing recovery rules. A timeout never authorizes replacement.

Only `drained` permits `seal()`, which rechecks the state and permanently
closes local live admission for this owner. Sealing does not replace the
process, withdraw a runtime or change a pin. Before any replacement,
coordinate listeners and other owners separately, including durable
recovery and retirement checks. Empty-body compatibility, dedicated
automation and other processes remain outside this live-work decision.

### Coordinate a reversible pause across enrolled applications

On Linux or macOS, opt in as a complete roster. The supervisor owns
admission at each enrolled application's request boundary. Keep existing
controls reachable throughout. Use the recoverable startup sequence with
these changes.

1. Fork each launcher with `--codex-coordinated-start-v1` first,
   `execArgv: []`, its own detached group and
   `stdio: ["pipe", "pipe", "pipe", "ipc", "pipe"]`. The launcher passes
   fd 4 directly to the service and closes its copy. The supervisor
   exclusively owns the opposite endpoint. The observation relay and
   one-shot stdin retain their separate roles.
2. In each trusted service use
   `startCoordinatedCodexApplicationV01(options, { database, locations, slots })`
   with the supervisor's exact enrollment database, private locations and
   ordered slots. The service needs read access to the enrollment. The
   coordinated startup digest uses v2 so an older service cannot accept
   this permit. Register the entire roster, then permit each member once.
   Let each service bind its unconfirmed receipt and install the readiness
   predicate before the next intent write. A missing or inconsistent
   binding refuses startup. Never reissue a permit.
3. Every reservation starts closed, including resume and recovery.
   Readiness probes alone leave this unchanged. To admit new work, await
   `owners.openRosterAdmission()` and require `true`. The supervisor probes
   every handler afresh, checks the original process pairs and channels,
   then commits one open revision for all slots. Keep any upstream
   listener closed to new work until this succeeds.
4. Await `owners.beginRosterDrain()` once. It invalidates pending opens and
   commits closure before sending the first pause. Examine `initial` and
   use `inspect()` on that handle for fresh, ordered results. Allow existing
   authorized controls while work settles. Only a complete current round
   can report `drained`. Keep the separate process and durable inventory
   checks. There is no distributed seal, shutdown or version change.
5. To abandon a change, await `abort()` on the same handle. This preflights
   all participants. A member might reopen locally before another receives
   the command. External admission stays closed even after `reopened`.
   For a missing reply, inspect the same cycle without resending. Only
   after confirmed `reopened` may the supervisor explicitly open admission
   again. A successor starts a fresh enrollment after the existing
   predecessor checks. It cannot inherit the handle or an open revision.

Each work request captures the local epoch and shared revision before
reading the body and checks them again at admission. The operator live
start, resume, empty-body compatibility round trip and repository work
entries use this gate. Reads, approval decisions and cancellation retain
their ordinary authentication and original controller. Already admitted
work may finish. A request check and a project commit use separate
databases, so always wait for drain completion before further action.

Missing or inconsistent evidence refuses new work. Observed loss of a
lifecycle channel closes the local gate and prompts the supervisor to
close the shared revision. If publishing a transition fails, the
supervisor disconnects the cohort's lifecycle sockets to keep a restored
old revision from reviving it. Preserve the running build on uncertainty.
Process and socket failure detection takes time.

The checks use local HTTP listeners, disposable sessions and a replacement
supervisor. The gate requires trusted local enrollment storage and adds
synchronous reads to request handling. It does not configure public
network ingress, cover independent services or change the installed
supervisor.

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

The pipeline borrows the existing candidate isolation/config policy and exact
app-server probe. It exercises only `--version`, `initialize`, `initialized`,
`account/read` with refresh disabled, and `config/read`. It does not load the
user's Codex home or use their globally installed binary. No authenticated
canary, thread, turn, provider request, production registry mutation, or Strict
Agent Identity operation is available through the rolling cycle command.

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
configuration and command-environment checks. The native-profile authenticated
canary subsequently completed as recorded in the execution card. Registry and
managed adoption still require review; the default selection remains 0.152.1.
The old 0.153.4 HOLD and consumed claim remain historical. The retained
post-adoption diagnostic is a distinct, unexecuted allowance.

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
