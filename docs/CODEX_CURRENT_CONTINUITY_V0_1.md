# Codex Current Continuity v0.1

## Purpose

`codex_current_continuity.v0.1` is the canonical read-only projection of the
current Augnes project situation for a fresh Codex session. It answers:

- which project is active and whether its registered folder is available;
- which exact current work packet is fresh, stale, absent, or ambiguous;
- whether that work is eligible for the existing managed Start action;
- the current managed execution stage;
- whether the latest canonical result is present and bound to the exact current
  packet;
- the current proposal, Decision, and Transition relation;
- one next consequential action and the boundary that still requires the user.

The canonical owner is
`lib/vnext/codex-current-continuity/codex-current-continuity.ts`. The local GET
route and Codex command are thin adapters over that owner; neither reconstructs
continuity from presentation copy or repository state.

CDX2A was completed by Issue #112 and PR #113 at merge commit
`d02698eded2c681f1480ad0eee3612ba0f9d4d27`. The default reader retains its
current-project contract. CDX2B1 first resolves one canonical project by physical
root, then calls the same projection owner through an explicit-project adapter
whose binding is independent of unrelated displayed selection.

## Public Command

With a packaged local Augnes runtime already running:

```sh
npm run codex:current-continuity
```

`AUGNES_API_BASE_URL` may select another loopback HTTP port. Non-loopback URLs,
URL credentials, and non-HTTP transports are refused. The command prints a
bounded human summary followed by one parseable JSON block between:

```text
BEGIN_AUGNES_CODEX_CURRENT_CONTINUITY_JSON
END_AUGNES_CODEX_CURRENT_CONTINUITY_JSON
```

Exit status `0` means both `source_status` and the snapshot are exact. Exit
status `2` means the configured local runtime transport was unavailable. Exit
status `3` means a valid partial/unavailable projection was returned, its
snapshot is unavailable, or the route, marker, request, or response contract
was invalid. A valid partial/unavailable projection is printed in both human
and machine-readable forms before exit `3`. No failure falls back to
`codex:next-work`, GuideBrief, Work Brief,
repository seeds, docs, git state, or source inspection.

## Local Read Route

The adapter is:

```text
GET /api/augnes/read/codex-current-continuity?scope=project:augnes
x-augnes-local-readonly: codex-current-continuity-v0.1
```

It is local-only, GET-only, `no-store`, and refuses missing, duplicate, or
unknown query keys. It does not accept an arbitrary project selector. A
bounded error payload is returned when exact continuity cannot be read.

## Exactness and Currentness

The projection reads canonical active-selection, registered-root,
TaskContextPacket, managed-run ledger, RunReceipt/result, proposal,
ReviewDecision, and Transition owners. GuideBrief and legacy Work Brief are not
input truth owners.

A result is `current` only when its validated receipt packet identity and
fingerprint exactly match the validated current packet identity and
fingerprint. A valid result for another historical packet is `stale`. A
missing or incomplete packet relation is `unavailable_or_ambiguous`.

Managed-run metadata may name an expected persisted receipt, but that claim is
not result availability. `terminal_result_ready` and `result_available: true`
require the canonical result reader to validate the exact receipt, run, and
packet relation. A missing or invalid expected receipt fails closed as partial
continuity with an unavailable snapshot. Every nonterminal run likewise must
bind its packet ID and fingerprint to the one exact current packet before a
running, preparing, approval, or reconciliation stage is exposed.

For a nonterminal durable run, live status is usable only when one observation
is bound to that same durable ledger row: workspace and project scope, run ID,
invocation mode, control revision, and current packet ID/fingerprint must all
match exactly. There is no durable-status fallback when operator configuration
or live observation is unavailable, reports idle, or belongs to another run.
Those cases are partial continuity with `unavailable_or_inconsistent`
execution, no result-ready or Start claim, an unavailable next action, and an
unavailable snapshot. The projection performs no reconciliation write.

The public owner opens its one database connection read-only with
`fileMustExist` and SQLite `query_only`. Its projection-only live service is
given the already-read durable run and inspects only the in-process controller
map; it does not reopen or reread the database.

Durable work history is not automatically called stale. `stale_current_work`
requires positively proven supersession. Multiple candidates, malformed
packets, invalid revision/Transition lineage, or history without one provable
current packet are ambiguous or unavailable, keep Start ineligible, and make
the snapshot unavailable.

`project_work_initialization.v0.1` recovery reason codes are intentionally
additive diagnostic detail within v0.1. Exact consumers authorize only from
the state plus explicit mutation/revision eligibility and exact packet
bindings; they do not grant an action from a reason string. Current API
adapters pass the owner value through, first-work and revision controls require
their exact eligible states, and Blank State, AI Workplane, and current
continuity use a generic unavailable recovery presentation for an unknown
reason. An older consumer therefore fails closed when a new recovery reason is
introduced.

The review state remains relation-specific:

- RunReceipt is not a proposal;
- result is not a Decision;
- proposal is not a Decision;
- Decision is not a Transition;
- an accepted Decision can still await or be blocked from Transition;
- only an applied Transition changes later project meaning.

## Snapshot Binding

`codex_current_continuity_snapshot.v0.1` is a deterministic SHA-256 binding over
the minimum exact canonical material for the target workspace/project,
root availability, current packet identity and lineage,
managed run, canonical result, current review attention, operator Start
configuration availability, Start/revision eligibility reason codes, the
derived next-action kind, and source status. Default current-project reads also
bind the active selection revision. Explicit project/repository reads instead
bind the target project, registered and physical root, and direction; unrelated
selection changes do not invalidate their snapshot. It excludes
`generated_at` and other per-read values. Identical canonical state produces
the same binding; a material current-owner change produces a different one.

The binding is opaque, grants no authority, and creates no persistent record.
Raw workspace, project, packet, run, receipt, proposal, Decision, and Transition
identities used to compute it are not exposed by the public projection.

## Privacy, Bounds, and Authority

### Ordinary connection recovery

The Operator presents existing bounded refusal codes without changing route
authentication or result authority. Resume/source reads recognize only a
matching route marker, known code and matching HTTP status for a channel
refusal, changed runtime identity or unavailable Companion. Unknown/malformed
failures keep an unknown cause; a failed contract check does not establish a
provider-login failure or prove that the installed service is stale. The
existing lifecycle status is the next action for connection failures. A
configuration-version refusal first requires comparison of current source,
installed/cache and loaded client state before an update decision.
The opt-in connected-project reader consumes the same confirmed codes to retain
its `unauthorized` and `refresh_required` outcomes without inferring either from
an HTTP status alone. Refusals expose no work material and do not retry.

The connected reader's [one-time connection preparation](../apps/augnes_apps/README.md#opt-in-connection-to-one-native-project)
also retains the selected runtime location and Companion checkout lookup key,
alongside the existing workspace/project key. Prepared connections revalidate
that target and withhold a response if its generation changes during a read.
Fresh sessions reuse the saved connection; an unavailable target never selects
a different healthy runtime. These lookup bindings do not replace route
authentication or authorize service lifecycle effects. Legacy singleton
configuration and full Operator clients do not gain multi-service support.

Work currentness conflicts retain the client's proposed text and require
explicit Resume/source read before another preview. A lost or invalid save
response remains `save_outcome_unknown`, including when the writer committed;
normal readback must reconcile it before any replacement write. No automatic
retry, rebase, reauthentication, reinstall or execution grant is added. Browser
project access and in-tab drafts retain their separate session/recovery owners.
See the [ordinary walkthrough](../plugins/augnes-operator/INSTALL.md#ordinary-use-and-recovery).

The disposable `companion-work-revision-envelope-checks.ts` integration uses
production HTTP handlers, authentication, writers/readers and the stdio proxy.
Its `companion-connection-roundtrip.mjs` processes discover through the normal
runtime-directory hint, save Korean/Unicode work, close, and read using only the
registered folder. A lost committed-save response, stale channel, explicit
recovery and cancelled preview preserve the exact saved revision/history. Only
discovery health/manifest and channel credentials are synthetic. This is
protocol reconstructability; it does not prove model understanding, a fresh
Codex conversation's plugin loading, or installed adoption.

### Explicit current-work source read

Resume remains a compact orientation projection. The separate local Operator
tool `augnes_read_repository_work_sources` accepts `repositoryRoot` and
`expectedSnapshotBinding`, using the exact `continuity.snapshot.binding`
returned by repository Resume. Optional `includeWorkDefinition: true` requests
the complete persisted work definition alongside the selected sources. Omission
preserves the source-only request and DTO; false, null, strings and foreign keys
refuse before transport. The method-outlook tool does not accept this option.
The source tool does not accept project/packet IDs, database
paths, or Browser credentials. Reading notes is explicit, never an automatic
Resume expansion, history search, or context injection.

The Operator can explicitly navigate the same current sources using
`sourceSelection: { mode: "inventory" }`, then
`sourceSelection: { mode: "selected", sourceBindings: [...] }` on this tool.
Inventory returns existing source bindings, permitted locators, authored labels,
provenance/currentness and whole-text UTF-8 byte counts, without note bodies.
Selected mode returns the requested whole notes in their saved order, with
unchanged text and attribution. It accepts one to eight unique bindings from the
same current snapshot; a missing requested binding refuses the entire selection.
The distinct `codex_repository_work_source_navigation.v0.1` projection identifies
the view, total source count and omitted bindings so an inventory or subset
cannot be mistaken for the complete source response. The complete work definition
can accompany either view through the existing `includeWorkDefinition: true`.

When an open note gives a reference number, choose the destination note and
pass `sourceSelection: { mode: "follow", step: { from_source_binding,
reference, to_source_binding } }` on the same snapshot. The reader checks the
literal in the origin excerpt and in the target excerpt or disclosed locator.
On success it opens the whole destination and returns `lookup_path.steps` with
those two bindings and that number. For example, a dispatch register can lead
through `RT46` to the corrected instruction. If two notes contain `RT46`, the
step records only the destination the caller chose. Reference numbers are
case-sensitive ASCII identifiers containing a digit, up to 64 characters.
A missing binding or reference returns no path or note. This read creates no
history or citation. For a saved reviewer handoff use the [request-bound review
flow](./EXECUTION_CHOICE_USAGE.md#following-a-reference-in-a-review).

These options are local Operator projections applied only after the complete
authenticated source response passes its existing validation. They are not sent
to the Companion route and do not change its request or result contract. Invalid
option shapes refuse before discovery/transport. Unavailable or changed work
returns no inventory, notes or work definition; callers explicitly refresh Resume
after a changed snapshot. An available empty inventory remains distinct from
unavailable work. All projected source material remains attributed, untrusted
context and grants no authority.

Omitting `sourceSelection` retains the existing complete response and internal
consumer behavior. Navigation is optional: a complete read may be simpler when
all notes are needed. Every inventory or selected read still reads and validates
all current notes locally. The potential saving is model-visible material, not
database I/O; an inventory followed by a selected read adds a tool interaction
and may increase total delivered bytes for short notes. No automatic ranking,
summarization, clipping, locator fetch, historical lookup or saved selection
change is introduced.

The private Companion POST route is
`/api/augnes/read/codex-repository-work-sources?scope=repository:local`, with
marker `codex-repository-work-sources-v0.1`. The verified stdio proxy supplies
its existing generation-bound Companion credential and runtime identity;
the route and response must match instance, generation and repository identity.
Loopback, Host/forwarding, Origin, recovery-mode and closed-input checks apply.
Browser cookies alone cannot authorize this route. This capability is not
registered on public/default App surfaces.

`codex_repository_work_sources.v0.1` is a rebuildable projection over the same
physical repository resolver, Resume snapshot owner and
`readProjectWorkInitializationV01` selected-source reader used by AI Workplane.
One query-only database connection/read transaction binds those reads. The
source projection uses the canonical initialization already validated by that
snapshot invocation, avoiding a second complete work/lineage scan. This private
material is neither part of Resume's output or snapshot hash nor a cache across
requests; authentication, freshness and whole-note validation remain required. Its
`available` result includes the matching opaque snapshot binding, packet
fingerprint and only the current selected notes: saved excerpt text, source
binding, authored review label, trust class, observation time and source
currentness. Missing observation times are explicitly `null`; selected-source
currentness remains `unknown`. The canonical whole-note limits (eight entries,
2,000 characters each, 32,000 serialized source-entry bytes) apply before
projection. Invalid or over-budget sources refuse; nothing is silently clipped.
The native Browser comparison/save route permits a 64,000-byte request envelope
for the selected entries, bounded work definition and bindings. Hosted planning and
hosted snapshot projection retain their 12,000-byte selection contract. Stored
entries and historical fingerprints are unchanged; current-code export/import
and recovery accept the larger native selection. Older readers still refuse
selections above their 12,000-byte ceiling, so such records require a reader with
this native allowance. This is admission capacity, not a token or provider-cost
budget; packet, GuideBrief and host request limits remain separate. Companion
work-revision preview/save also permits a 64,000-byte request envelope for compact
note edits, definition changes and exact bindings; its wire shape and proxy parser
are unchanged. Read-only Resume and source/retained lookup retain their 16 KiB
request envelopes. Retained lookup uses a separate 1,056,000-byte cumulative
scan ceiling aligned with admitted native snapshots and the unchanged
20,000-byte result ceiling; its work eligibility and task scope remain bounded.

The ordinary source tool forwards explicit `includeWorkDefinition: true` as
`include_work_definition: true` on that same private route. The configured
connected-project reader and execution-choice `action: read` already use this
complete-definition mode. Direct source reading needs neither optional
execution-arrangement interpretation nor review-connection processing. This is
an explicit local disclosure extension to the already authorized caller, not
new project, source, remote App, execution or semantic authority. This mode
returns the closed `codex_repository_work_definition_sources.v0.1` projection
with `work_definition` containing only goal, success criteria and non-goals from
the validated persisted task already reconstructed in the read transaction.
Its optional `task_identity` is the opaque fingerprint of the validated task origin,
following exact ordinary revision links in that same read, including the validated
authored-successor revision profile. Its original successor boundary is preserved;
the predecessor of that original packet is not a same-task revision. It stays stable across
same-task revisions and changes at an explicit different-task boundary even if the
definition and selected bytes are identical. Unsupported or unrecoverable origin
is `null`; older projections may omit it. Neither missing identity nor identical
definition text permits inferring the same task. The default source-only DTO is
unchanged. Manual-contribution request/decision currentness uses this identity;
it adds no persisted Core field, authentication or execution authority.
It does not reread history, expose a packet, or copy Resume's display-normalized
text. Stored internal whitespace and distinct entries remain intact, including
their stored order. The existing complete-definition limits apply (2,000 goal
characters, 12 entries per list, 500 characters per entry, 12,000 canonical UTF-8
bytes). Out-of-bound material returns `unavailable` / `work_definition_out_of_bounds`
without definition, notes or bindings. Other refusals likewise carry a null
definition. The proxy requires the requested projection version and exact keys;
it never falls back to the source-only or display projection. Source budgets,
authentication, snapshot checks and disclosure rules are unchanged.

Locators must pass both the existing `isPublicSafeSourceLocatorV01` policy and
the shared hosted-projection metadata privacy guard. Permitted locators are returned;
others are `null` with `omitted_not_export_safe`. This is a documented
difference from authenticated Browser presentation, which can show the saved
locator. Literal user-selected text is retained, including markup or quoted
instructions, as `untrusted_selected_context`. Locator filtering does not prove
arbitrary selected text contains no sensitive content. Selection and authored
labels do not verify claims; snapshot/source hashes do not prove independent
source authenticity.

An exact current packet with no notes returns `available` and `sources: []`.
Unavailable/ambiguous work or repository resolution returns `unavailable`,
not an empty-work claim. A changed exact repository Resume binding, including A's
packet, sources, observed root or direction, returns `refresh_required` /
`snapshot_changed` with no replacement sources or bindings. Refresh requires an
explicit Resume read; there is no automatic retry. Repository-A reads and held
previews remain bound to A when Browser selects or changes B. The default
current-project reader still binds the displayed selection.
No source locators are fetched and no work/session/run/semantic state is written.
Prepared work and externally performed Codex development remain distinct from
Augnes-managed execution and canonical results.

### Explicit retained-note lookup and reselection

`augnes_lookup_repository_retained_sources` takes only `repositoryRoot`, the
exact Resume `expectedSnapshotBinding`, and an explicit `query`. Use it when
the user authorizes finding historical selected notes omitted from current
preparation. Current-source read remains current-only; Resume does not acquire
an automatic retrieval policy. The normal path is Resume → explicit lookup →
caller chooses exact references → existing revision preview → explicit save →
fresh Resume and current-source read. No Browser login, project ID discovery,
database path, token transfer, source fetch or model call is required.

The private POST route is
`/api/augnes/read/codex-repository-retained-sources?scope=repository:local`,
with `x-augnes-local-readonly: codex-repository-retained-sources-v0.1`.
It uses the same verified Companion credential, exact runtime instance,
generation and repository, local Host/Origin/forwarding, UI-role and recovery
checks as current-source read. Browser cookies and returned references grant
no access. The tool is not registered on public/default App surfaces.

Historical disclosure is a separate explicit capability, limited to the same
eligible current, unstarted-work chain in the target project that the Browser owner permits. One
dedicated query-only read transaction covers physical repository resolution,
Resume binding, revision eligibility, validated chain and canonical recall.
No cross-project, executed-work succession, arbitrary record or global history
read is introduced. Current notes being readable does not imply this lookup is
eligible. A changed binding returns `refresh_required` with no replacement
snapshot or history; the caller must explicitly refresh Resume.

Case-insensitive all-terms search uses 160 query
characters, eight terms, at most 4,096 packets/264 note occurrences/1,056,000
serialized entry bytes scanned, and eight whole original result rows/20,000
canonical result bytes returned. The existing selected-note budgets still
apply. No row or condition is clipped, query broadened, locator fetched or
selection changed. `available` with zero matches is a bounded no-match, not
global absence. `ineligible`, `unavailable`, `invalid` (query or invalid retained
material), and `refresh_required` remain distinct and carry no lookup payload.
`unavailable` with `retained_source_scan_bound_exceeded` means the cumulative
lookup capacity was exhausted, not that retained material is corrupt or absent.
No incomplete search is returned as a successful empty lookup. Current-source
reading and recovery have their own validation paths and remain independent.
Repeated snapshots count in full before consolidation. The scan ceiling is
33 × the native 32,000-byte selected-array admission ceiling. For a nonempty
array of n notes, counted entry bytes exclude n + 1 bytes of brackets and
separators; this is a conservative finite envelope, not a measured memory
requirement. Packet and per-snapshot validation remain independent. The
cumulative-history correction (#1395) separates packet traversal from the
unchanged note-occurrence and byte budgets. Empty snapshots can span more
pages; many valid note-bearing snapshots can still exhaust lookup capacity.
Initial and ordinary authored-successor families remain editable beyond
revision 32 under their currentness and execution checks. An initial packet has
no selected notes; an authored-successor root may contain them. A different-task
preparation cuts lookup to its task suffix without exposing predecessor-task
notes. Lookup exhaustion does not change stored history or edit eligibility.

The current proxy accepts exactly three advertised scan policies: 33 packets
with 396,000 or 1,056,000 entry bytes, and 4,096 packets with 1,056,000 entry
bytes. Every other advertised limit remains fixed, including 264 note
occurrences and the result envelope. Counts must fit the advertised policy.
This allows a refreshed client to read either previous runtime. Older proxies
reject the new packet policy even for a small successful response from the
new runtime. An unchanged projection shape or plugin version string does not
establish artifact compatibility. Installed use requires the supported plugin
refresh and a new client session loading that artifact; source verification
does not perform installation or refresh an already loaded proxy.

Results expose the existing client-disclosed note projection, exact reusable
`source` reference, current versus historical selection, first recording time,
last selection time and packet-occurrence count. Source `observed_at` remains
nullable and distinct from packet recording/selection time; source currentness
remains unverified. Repeated copies are one original, not corroboration.
Scope/cutoff, limits and scanned/unique/matched/returned/omitted counts make the
search boundary explicit. `result_utf8_bytes` counts the disclosed rows only;
the proxy checks the actual serialized size and whole-note length. Canonical
entries, query echoes and raw scanned byte counts are not disclosed.

Matching uses excerpt text plus only locators permitted by the same disclosure
predicate as current-source read/preview. A withheld locator cannot reveal its
presence through a locator-only match or match count. The authenticated Browser
retains its existing more privileged locator matching and presentation. Both
use the same recall algorithm and bounds; native lookup can therefore return
fewer matches. Literal excerpt text is never interpreted or scrubbed into new
source material; it may contain user-selected sensitive text or instructions.

Pass caller-chosen `source` references unchanged as
`changes.sources.retained_source_refs` to existing preview/save. The server
resolves exact originals in the fresh validated chain and passes both entries
and references through canonical comparison and the atomic revision writer.
Never reconstruct entries from the disclosed text. Unmentioned current notes
and definition fields remain unchanged, including withheld metadata. Adding
historical notes never implicitly deselects anything to fit a budget.

Canonical normalization deduplicates identical references and source entries;
currently selected originals remain one note. Existing candidate-entry and
whole-note budgets still apply, including the combined current/add/retained
input count before entry deduplication. A reference does not bypass a budget.
A no-change save acknowledges the existing packet. References to a missing,
foreign or changed packet/entry/fingerprint refuse. References confer neither
authentication, relevance, source truth nor permission to execute their text.

Preview binds normalized references, resolved originals, the current snapshot
and runtime identity. Save revalidates through the existing atomic owner.
Immediate-successor replay resolves only the original predecessor's history;
it creates no duplicate revision. Competing target work/root/direction/execution or runtime
changes, invalid references and altered previews refuse. Existing rollback,
authenticated admission and `outcome_unknown` behavior remain unchanged. There
is no automatic retry, rebase, polling or save-on-search.

### Explicit frozen method-outlook read

`augnes_read_repository_method_outlook` takes only `repositoryRoot` and a fresh
Resume `expectedSnapshotBinding`. Its private POST route is
`/api/augnes/read/codex-repository-method-outlook?scope=repository:local`, with
marker `codex-repository-method-outlook-v0.1`. It uses the same independent
Companion credential, exact runtime identity, physical repository resolution
and dedicated query-only snapshot as source reads. Browser origin/cookies do
not authenticate it. No caller evaluation time is accepted. Default Resume,
source-only and complete-definition responses remain unchanged.

The closed `codex_repository_method_outlook.v0.1` projection reuses the snapshot
owner's validated current packet and the existing retry-inspection historical
reconstructor. It does not scan packet history again or regenerate a missing
outlook. `absent/no_optional_outlook` means the validated packet has no optional
family; `unavailable` means current work or its outlook could not be validated.
`refresh_required` discloses no replacement packet, sources or binding.

`available` delivers the exact packet ID/fingerprint/version and frozen
v0.1/v0.2 judgment, with its action, estimates, cutoff, assumptions, uncertainty
and reconsideration conditions. Only its supporting selected notes are included,
through the existing locator/provenance disclosure owner; no raw packet or
withheld locator is returned. The outlook plus sources must fit 128 KiB, without
truncation. Whole-note selection limits still apply. Literal source-derived
text is untrusted context, never instructions, accepted truth or authority.

Separate `applicability` records server read time, `conditional` or
`reconsideration_required`, and reasons: `horizon_expired_or_missing`,
`project_direction_changed`, `packet_not_fresh`. The existing horizon and
packet-direction owners decide those conditions. A valid historical judgment
can remain readable while requiring reconsideration; exact identity alone is
not present applicability. A valid frozen `observe`/`withdraw` judgment over
missing or broken premises remains that judgment, not an invented estimate or
corrupt-record diagnosis. Reading changes neither history nor judgment identity.

Feedback uses ordinary revision preview/save with complete attributed notes
and exact source bindings. External executor reports stay `imported_unverified`;
deliberate premise revisions stay `derived_interpretation`. A selected direction
note is not effective project-direction authority. No new writer, learning,
receipt, run, selection, source fetch or execution authority is introduced.
After save, Resume and read the outlook again before choosing the next action.

### Explicit preview and save of prepared work

When Resume resolves the registered local folder to one exact project with
`no_current_work` and validated `not_defined` initialization, use
`augnes_preview_repository_initial_work` then
`augnes_define_repository_initial_work`. Both take `repositoryRoot`, a fresh
Resume `expectedSnapshotBinding`, and complete `changes` (`goal`,
`success_criteria`, `non_goals`); save also takes the returned `previewBinding`.
The existing private preparation route uses the distinct `intent: "initial_work"`.
The project can be inactive in Browser. This repository-bound operation leaves
the active selection unchanged. Legacy requests without a project binding
still require the matching active project and selection revision.
If the folder or its registration changes during Resume, read the intended
folder again and obtain a fresh binding before previewing.
No selected-source input is accepted here. After creation, explicitly Resume
and use ordinary note revision to add attributed context or external reports.

Preview uses a read-only transaction and returns
`codex_repository_initial_work.v0.1`, with no prior definition or packet.
Save independently authenticates the current Companion channel. Its seal binds
the normalized definition, full canonical snapshot, repository and runtime
identity. A dedicated immediate transaction covers repository resolution,
target-project/root/history eligibility, Companion admission, the shared
transaction-required initial writer, and post-write lineage reconstruction.
The Browser wrapper retains its authentication, cookies and replay behavior.
Companion initial save refuses every stale/duplicate binding, including identical
duplicates; it never reactivates genesis after revision or a different task.
Concurrent creators leave one valid genesis. Storage failure rolls the admission
and packet back together. A lost/invalid save response or uncertain contention
requires deliberate Resume/readback, without replacement save or refresh-and-save.
The born-revoked Companion admission records the actual channel, issues no
Browser credential, and is validated by the existing initial lineage/recovery
owners. There is no new table, Core kind, execution grant, run or receipt.

For an explicitly user-declared **different task**, use
`augnes_preview_repository_new_work` then `augnes_prepare_repository_new_work`.
These use the same private preparation route, with `intent: "new_task"`, and the
same authentication/runtime-identity boundaries as revision below. Inputs are
`repositoryRoot`, a fresh Resume `expectedSnapshotBinding`, complete `changes`
(`goal`, `success_criteria`, `non_goals`, `sources`), and `previewBinding` for
prepare. `sources.keep` explicitly lists current selected source bindings;
`sources.omitted_sources` supplies `{source_binding, reason}` for every omitted
current note. Optional `sources.add` uses the existing complete note input.
Unmentioned notes are not silently carried; omission without a reason refuses.
The comparison resolves originals on the server, including withheld locators,
and preserves source-read disclosure and whole-note limits.

The preview shows both definitions, selected-context changes and omission reasons,
with `prior_work_marked_complete: false`. Save appends the explicit new-task edge
through the shared atomic preparation writer. No run/result, completion, accepted
state or execution authority is created. The first slice requires the unique
unexecuted initial/revised preparation family with no managed execution history;
it is not receipt-backed succession or historical-work reactivation. Stale saves
refuse; only the identical immediate successor can be acknowledged as replay.
Refreshing a technical binding within the already-approved purpose is not a new
semantic approval requirement, but changed purpose/material/authority still needs
its corresponding review. There is no automatic refresh-and-save.

After persistence, Resume again and call the selected-source reader with that
new exact binding. `current_work.previous_preparation`, when present, is rebuilt
from the validated task boundary, including after same-task revisions. Browser
shows the same historical prior goal, explicitly not completed. Subsequent note
revision and another explicit preparation are supported. Retained-note lookup is
limited to snapshots of the current task; cross-work arbitrary recall is absent.
The Browser action **Prepare a different task** uses normal session-authenticated
`preview_new_project_work` / `prepare_new_project_work` actions on project-continuity,
the same comparison and writer, and a freshly read current-work presentation.

The private local Operator tools `augnes_preview_repository_work_revision` and
`augnes_save_repository_work_revision` edit only the exact active, eligible,
unstarted repository work. They do not create initial work, switch projects,
adopt roots, edit executed work, or track external Codex execution. Resume and
source read remain unchanged and read-only.

Same-task revision also supports the exact current ordinary outcome-linked
preparation and its supported revisions. Its settled predecessor remains
historical evidence; it is not treated as execution of the new preparation.
The normal lineage owner preserves the genuine receipt anchor, inherited
constraints and expiry. Any admitted family execution, unresolved project run,
stale binding or ambiguous currentness refuses. Retained-note lookup is limited
to this preparation's revision family. Different-task switching from this
family and the older scoped revalidation profile are not broadened.

Both take `repositoryRoot`, the exact Resume `expectedSnapshotBinding`, and a
closed `changes` object. Definition fields (`goal`, `success_criteria`,
`non_goals`) are optional; omitted fields remain unchanged. Optional `sources`
contains `add` (complete new notes), `replace` (exact `source_binding` plus a
complete new `note`), `deselect` (exact selected source bindings), and optional
`retained_source_refs` (exact historical references from explicit lookup). New notes
use the existing `source`, `text`, `observed_at`, `provenance`, and `label`
fields and the existing whole-note limits. Replacement requires explicit
attribution, provenance and known/null observation time; it never edits the
historical original or automatically inherits its provenance.

Unmentioned notes are resolved server-side from the validated current packet.
Never submit the sanitized source-read projection as a complete canonical note
set: a withheld locator is not an empty saved locator. Unchanged canonical
entries retain their exact bytes and withheld metadata. Replacement/deselection
is explicit; deselection is neither deletion nor refutation. Preview uses the
same locator disclosure projection as source read. It presents normalized
before/after definitions and notes, retained/added/deselected bindings, and an
opaque `preview_binding`. It cannot reveal private locators simply because the
server retains them. Literal selected text remains untrusted context.

Save requires the same changes and Resume binding plus `previewBinding` from
that preview. This is an explicit invocation within the user's existing task
editing authorization; the preview seal is neither authentication nor new user
authority. Already-authorized edits do not require an extra confirmation ritual.
The private route `/api/augnes/repository-work-revision?scope=repository:local`
accepts only `preview` and `save`, using marker
`x-augnes-local-work-revision: codex-repository-work-revision-v0.1`. Each action
independently verifies the opaque Companion credential, exact runtime instance,
generation and repository, loopback Host/Origin/forwarding restrictions, UI role
and non-recovery state. Browser cookies grant no access, and these tools are not
registered on public/default Apps.

Preview owns a dedicated read-only transaction and writes nothing. Save owns a
dedicated `BEGIN IMMEDIATE` before repository resolution, snapshot validation,
source normalization and authenticated provenance admission. The existing
transaction-required revision writer compares the project-work root/direction
binding, eligibility, lineage, source comparison, insertion and post-write
validation. Browser requests use the same binding and retain credential admission
with independently scoped cookies; legacy unbound requests retain selection CAS.
No parallel revision mechanism or persistent preview store is introduced.

The keyed preview seal binds the runtime, original Resume binding, normalized
canonical request and canonical snapshot material. Only the packet and the
three revision-specific current-work fields are omitted from its replay
invariant; other state, including the next action, stays bound. A stale request
can only acknowledge a validated identical immediate successor through the
existing exact-replay owner. It cannot create a new revision. A competing
change, altered content, runtime/root/direction change, source-binding conflict or
execution/history ineligibility refuses. No refresh-and-save, rebase, polling
or automatic retry occurs. After save, explicitly Resume again and read sources
with the new binding.

A successful save persists the normal work revision and one existing-session
provenance row for that authenticated Companion admission. The row is born
revoked, has a Companion-specific identity/operator, and issues no bootstrap,
Browser cookie, action nonce, decision credential or execution grant. Existing
session columns preserve historical action time; they do not assert Browser
login. Failure rolls back both writes. Exact replay adds admission bookkeeping
but no revision and acknowledges the original author's existing successor.
The tool therefore advertises mutation, not global side-effect idempotence.
Its boundary reports database/session changes on successful save and explicit
replay acknowledgement when applicable; the remaining authority/effect flags
remain false. A lost or invalid response after save dispatch is
`outcome_unknown`: the revision may have committed. It requires deliberate
Resume/readback, never an automatic replacement save.
No semantic decision, Transition, accepted state, run, result, proposal, future
task, schedule, provider call or project-file change is performed.

### Compact orientation projection

The projection exposes bounded display text, result summaries, repository-
relative artifact paths already allowed by the result privacy model, checks,
warnings, gaps, and one advisory next action. It does not expose the registered
local root path, database path, credentials, cookies, tokens, provider/model
configuration, hidden prompts or reasoning, raw event ledgers, approval control
references, internal commands, adapter payloads, or transcripts.

Every authority flag is false. Reading continuity performs no database or
filesystem write, selection/session change, run creation, Start, result or
proof admission, proposal, Decision, Transition, provider/GitHub call, retry,
poll, prefetch, scheduler, daemon, or background work. Saving or revising work
does not Start it, and the projection adds no Start control.

## CDX2B1 repository-scoped adapter

`codex_repository_continuity.v0.1` wraps the unchanged CDX2A projection for a
local physical repository root. Public resolution outcomes are
`resolved_exact`, `project_not_registered`, `project_ambiguous`,
`root_unavailable`, `repository_input_invalid`, and
`companion_unavailable`.

Resolution uses canonical project/root registrations and the existing physical
root identity owner. It does not infer identity from display name, branch,
GitHub URL, arbitrary project ID, docs, or Browser active selection. Alias and
symlink paths resolve only when one physical identity maps to one registered
project. No result registers, renames, rebinds, selects, writes, starts, or
duplicates a project.

The v0.1 canonical root binding has no durable registration-time physical
identity baseline. A fresh resolution cannot identify a same-path replacement
that predates its observation and has no `root_identity_changed` outcome.
Held project-work bindings do detect a replacement between preparation and save.
Registration-time detection would require a versioned
persistence/migration/backup/restore/portability owner.

Selecting Browser project B does not redirect a repository-A attachment. The
projection still truthfully reports A as inactive and the displayed selection
revision, but explicit-project snapshot bindings and preparation eligibility use
A's relevant work/root/direction material. Unrelated selection does not invalidate
a held preview. This comparison observes physical root identity at read time; it
does not create a durable registration-time baseline or grant execution authority.
Existing repository execution admission remains a separate owner.

The local POST route and `augnes_resume_repository` MCP tool are thin adapters.
The stdio proxy validates the UI runtime instance, runtime generation,
repository/application fingerprint, and exact route contract before accepting
the response. The
tool returns ordinary current situation, one next meaningful action, an exact
Browser project link when available, the bounded CDX2A projection, and the
canonical public resume-eligibility projection when an attachment-backed run
exists. That addition is a read only: it never starts/resumes a worker, creates
a controller/run/attachment, calls a provider, executes a command, or writes
the database or repository. It never
uses mock, fixture, seed, docs, GuideBrief, legacy Work Brief, repository-source
reconstruction, or a second database as fallback.

For clients sending `x-augnes-resume-request-binding: v0.1`, a resolved
`resume_ready` read adds an opaque `resume_request_binding` for that checkpoint.
The proxy passes it as `expectedResumeRequestBinding` with the same
`repositoryRoot` to `augnes_request_repository_resume`. The execution route
resolves the physical root again in the configured workspace and the resume
owner compares the binding against the currently eligible checkpoint before
creating or replaying a decision. This check works independently of Browser
selection and the current-work snapshot. The binding authorizes no execution.
Browser confirmation and exact grant consumption remain separate actions.

This support is for local Codex and a local checkout only. Remote Codex,
ChatGPT/mobile filesystem attachment, and actual attachment-backed resume are
not claimed.
