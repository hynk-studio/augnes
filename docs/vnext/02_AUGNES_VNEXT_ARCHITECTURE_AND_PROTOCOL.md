# Augnes vNext Architecture and Protocol
## Sole Semantic Authority for Core, Protocol, Persistence, Decisions, and Temporal Lineage

> **Document status:** Sole active repository authority for Core and protocol
> semantics.
>
> **Product authority:** Product identity, continuity, and surface
> responsibilities belong to
> [`01_AUGNES_VNEXT_MASTERPLAN.md`](./01_AUGNES_VNEXT_MASTERPLAN.md).
>
> **Implementation truth:** Checked-in schemas, migrations, types, validators,
> and runtime behavior determine what is implemented. Older SSOT bundles and
> schema archives are compatibility/history unless an active versioned
> implementation contract explicitly consumes them.
>
> **Change boundary:** This document defines meaning. It does not itself
> authorize a schema, migration, API, route, product projection, or runtime
> behavior change.

---

## 0. Architectural Goals

vNext 아키텍처는 다음을 동시에 만족해야 한다.

1. ChatGPT Work와 Codex를 기본 사용처로 최적화한다.
2. OpenAI API를 기본 programmatic reasoning backend로 지원한다.
3. 다른 API, 오픈 모델, 로컬 모델과 agent host를 adapter로 추가할 수 있다.
4. Core의 temporal state, evidence, claims와 decisions는 provider에 종속되지 않는다.
5. 모델 없이도 Core read/write/decision/restore 경로가 동작한다.
6. UI 이름이 권한을 결정하지 않는다.
7. 실행 결과와 프로젝트의 의미적 승인을 분리한다.
8. workflow 단계마다 새 table과 panel을 만드는 구조를 피한다.
9. 기존 repo 기록과 ID를 삭제하지 않고 compatibility projection으로 읽는다.
10. 모든 derived view는 source와 time lineage로 역추적 가능하다.

---

## Companion lifecycle identity boundary

Companion configuration schema 2 separates durable checkout enrollment from
current filesystem/mount observations, process/runtime generation, and source
or execution authority. The Darwin adapter enrolls an exact canonical path with
a descriptor-observed persistent volume/object identity and birth witness;
status, discovery and login do not manufacture missing legacy evidence. An
explicit local, quiescent, material-bound enrollment is the legacy transition.
Current operation/preservation witnesses remain strict even when a separate
lifecycle observation recognizes durable continuity. Stopped intent is retained.
The [implementation and operating contract](../COMPANION_CHECKOUT_IDENTITY.md)
defines platform support, clone/snapshot limits, diagnostics and recovery.
Existing Core state, native-host physical-root contracts, historical receipts,
credentials and execution grants retain their meanings; none are promoted or
revived by directory continuity.

---

## 1. Logical Components

### 1.1 Augnes Core

Core는 다음 bounded contexts를 포함한다.

```text
Project Identity
Temporal State
Evidence Registry
Claim Registry
Work and Runs
Deltas and Proposals
Decisions and Grants
Perspective and Reviewed Memory
Tensions and Knowledge Gaps
Policies and Audit
```

Core는 provider 호출이나 native worker 실행을 직접 소유하지 않는다. adapter와 gateway를 통해 요청하거나 결과를 수신한다.

### 1.2 Augnes Protocol

Protocol은 transport와 provider를 넘어 유지되는 의미 계약이다.

```text
TaskContextPacket
RunReceipt
EpisodeDeltaProposal
ReviewDecision
AutomationPolicy
ExternalRef
CapabilityGrant
StateTransitionReceipt
```

MCP, hooks, HTTP와 file inbox는 이 계약을 운반하는 transport다.

### 1.3 Integration Kit

```text
Host Adapter
Worker Adapter
Model Adapter
Scheduler Adapter
External Actuator Adapter
Model Gateway
Transport Bindings
```

Integration Kit는 Core approval을 우회하지 않는다.

### 1.4 Product projections do not create Core authority

Product responsibilities, navigation, and cross-surface meaning belong to
[`01_AUGNES_VNEXT_MASTERPLAN.md`](./01_AUGNES_VNEXT_MASTERPLAN.md). Current
implementation and compatibility names belong to the roadmap and checked-in
runtime. This section owns only their Core/protocol boundary.

The [web planning host envelope](../../apps/web_planning/README.md#data-and-access-contract)
persists authored definition and selected-source material under one independent
workspace authority. It reuses portable normalization, source representation and
fingerprint semantics; it is not a Core record, native work admission, accepted
state, execution grant or local/cloud synchronization. Its save/reconstruct
handlers cannot admit material through a native decision or Transition owner.

DT-001 A's optional Story & Worldbuilding presentation remains inside that Web
file contract. Its small versioned presentation file and original UTF-8 writing
use the existing scoped file/revision envelope, fingerprints, permissions and
atomic empty-store reconstruction. No Core record or synchronization authority
is introduced. A readable HTML history is a derived escaped reading copy; only
the existing complete export is a recovery input. Unknown presentation versions
must remain unavailable without reinterpreting or rewriting original material.

DT-001 B's [scene notebook](../../apps/web_planning/README.md#scene-integrity-capacity-and-compatibility)
is a scoped fictional-authorship artifact in that same v0.3 envelope. It separates
author facts, character knowledge/beliefs, public/narrator assertions and author
intentions from their proposed/adopted/undecided/rejected dispositions. Adopting an
intention does not assert that its event happened. Fictional event positions and
reveal order are independent of the envelope's actual revision time. One work is
one fictional scope; B introduces no alternate-branch or shared-world contract.

A draft binds persisted source revision/file identities and cannot adopt material.
A grouped review binds the exact saved scene/proposals, current revision, scope,
authorized author, selected dispositions and reason. Existing sealed previews,
expected-head SQL append, atomic file writes and original-request resolution own
admission, concurrency and replay. Generic file replacement cannot bypass this
writer. Earlier originals, drafts and decisions remain attributed history. Recovery
validates domain transitions before its existing atomic import; imported attribution
is still unverified attestation. Older readers retain opaque bytes but cannot
interpret this domain version. Presentation changes neither erase its history nor
expand authority. Generated context is a bounded, rebuildable source-linked view,
not a replacement master, empirical Evidence, native Core Transition, publication
or execution grant. Single-owner viewpoint selection is not access isolation.

DT-001 C adds a bounded [primary/alternate contract](../../apps/web_planning/README.md#alternate-continuation--increment-c-1455)
to the same writers. A v2 scene notebook copies the named origin's scenes as
immutable inherited context and copies current authored-file bytes into an
independent work. Historical source/review identities remain in the primary's
retained chain, with explicit unavailable-source refusal for complete preparation.
Inherited adoption is not a newly performed alternate review. Local drafts and
reviews affect only their work. Explicit `revises` links represent retroactive
reinterpretation at the same fictional event/reveal positions, retaining earlier
text, actor and decisions; they are not later events or empirical corrections.

A target selection records exact current source and target, configured author,
reason and per-proposal dispositions. Only explicitly adopted source proposals
can be adopted by transfer. Required original files and declared proposal links
must be available; unrepresented natural-language dependence remains unknown.
Unselected proposals do not revoke prior adoption or transfer source prose.
Retaining an exact current target adoption preserves its content, source files,
original review and scope; it does not reinterpret its superseded basis again.
Prerequisites still apply, and a superseded unit cannot be reactivated by retention.
The existing no-change acknowledgement requires the same source version, units,
dispositions, reason and author; adding a new valid selection appends one decision
without rewriting the retained unit's earlier attribution or history. Live review
and reconstruction apply the same distinction between retained and new adoption.
The original sealed-request replay/unknown-outcome contract remains authoritative.
A versioned two-work recovery closure includes both complete histories and bytes;
all local transitions and cross-work references validate before one empty-store
transaction. A single-work export cannot claim this closure. Older notebook
readers refuse v2 semantics; old A/B bytes and hashes are never rewritten. This
adds no Core Transition, shared-world engine, synchronization or execution grant.

A Blank State projection, AI Workplane projection, timeline, relationship view,
GuideBrief, Inspector, host-native card, attention queue, evidence pack, run
trace, or integration-health view is a client or rebuildable projection over
Core meaning. Its presence does not create a new Core object, lifecycle,
current-head selector, persistence requirement, or authority principal.

Product projections may:

- read project-scoped Core records;
- compose source-linked, time-bounded views;
- present uncertainty, candidate material, and exact lineage;
- submit bounded intent to an existing decision, grant, execution, or
  Transition gate.

They may not:

- establish truth or accept Evidence, Claim, Perspective, or state;
- turn recommendation into `ReviewDecision`;
- turn execution completion into verified task success;
- turn a candidate into accepted state;
- apply a Transition, authorize execution, expand a capability grant, or select
  later context merely by rendering or recommending;
- create a new protocol record because product doctrine names a responsibility.

GuideBrief remains contextual, source-anchored, conversational, and
non-authoritative. Inspector remains read-only exact detail. Research engines
may explore, compare, challenge, infer, predict, and propose, but their output
is not truth, accepted Perspective, user decision, Transition, execution
authority, or authority expansion.

The canonical interaction meaning remains:

```text
bounded task context
→ native-host execution
→ operational receipt
→ source-linked, non-authoritative assessment/comparison
→ proposal candidate
→ user or explicitly authorized decision
→ separately authorized Transition
→ later context and outcome feedback
```

This meaning does not require every stage to appear in the UI and does not
authorize a new schema, API, route, surface, or implementation plan.

### 1.5 Augnes Lab

Lab의 code와 data는 Core의 Evidence·Claim·Decision authority와 분리한다.
`Lab Diagnostic ≠ Evidence`이며 Lab output은 Claim을 accept하거나 ReviewDecision
또는 Transition을 만들지 않는다. Lab code, data와 model output은 Core의
source-linked proposal, review, authorization과 persistence boundary를 우회할 수
없다.

---

## 2. Identity Model

### 2.1 canonical identities

Core가 소유하는 ID:

```text
workspace_id
project_id
work_id
run_id
claim_id
evidence_id
artifact_id
delta_id
proposal_id
decision_id
grant_id
policy_id
perspective_id
memory_item_id
tension_id
```

### 2.2 ExternalRef

공급자나 외부 시스템의 식별자는 canonical state key가 아니다.

```yaml
ExternalRef:
  ref_id: string
  ref_type: string
  provider: string|null
  host: string|null
  external_id: string
  canonical_url_ref: string|null
  observed_at: timestamp|null
  source_event_id: string|null
  trust_class: string
```

예시:

```text
ChatGPT project ID
Codex task/session ID
Claude Code session ID
Gemini run ID
GitHub repository/PR/commit ID
Scheduled Task ID
CI run ID
```

### 2.3 workspace와 project

```text
Workspace
= 사용자가 소유한 Augnes 실행·저장 경계

Project
= state, evidence, claims, decisions와 Perspective의 격리 단위

Repository
= 프로젝트가 참조하는 외부 code history source
```

하나의 project가 여러 repository를 가질 수 있고, 하나의 repository가 다른 project에서 서로 다른 의미로 참조될 수 있다.

### 2.4 project isolation invariants

- 모든 durable record는 명시적 `project_id` 또는 equivalent scope를 가진다.
- context compilation은 같은 project의 record만 기본 선택한다.
- cross-project reuse는 explicit source project와 policy를 기록한다.
- grant와 automation policy는 project 범위를 벗어나지 않는다.
- export, archive, restore와 delete rehearsal은 project별로 검증한다.

### Project-bound client operation

Ordinary work preparation targets an authenticated project independently of the
workspace's displayed/default selection (#1430). Browser tabs pin their project
in the URL and select a project-specific HttpOnly session cookie. The public
project selector grants nothing: the server checks the credential's immutable
workspace/project/operator scope, expiry, revocation and mutation nonce.

Semantic-transition preview cookies use the same project namespace, derived from
the authenticated scope. Preview issuance and confirmation cleanup affect only
that project's pending review, including when responses arrive out of order.
Signed session, proposal, decision, digest, expiry and current-state checks still
apply. The former unscoped preview cookie is never a fallback; an old pending
preview requires explicit re-review. Successful preview or confirmation expires
that legacy cookie without selecting or deleting another project's scoped preview.

Initial work, supported unstarted revisions and different-task preparation use
a server-derived project-work comparison binding over the registered root,
observed physical root and effective direction. Revision/source writers also
compare the exact packet, lineage and source comparison; preview seals and atomic
writers retain stale-state and immediate-replay refusal. Legacy unbound requests
retain their selection checks. Historical packet bytes are not rewritten.
Repository-bound Companion snapshots exclude unrelated displayed selection while
the default current-project reader remains selection-bound.

A recoverable Browser refusal keeps entered definition text and selected notes in
memory in the original project/operator editor. Refresh displays the current
saved work; adopting it as the revision base is explicit and requires another
source comparison. Unavailable authorization hides the draft until the same
project/operator is authenticated again. Drafts are not persisted across closing
or reloading a tab. Execution already in progress still forbids ordinary edits.

Native work preparation (#1599) locks accepted definition, source-note and omission
inputs during its pending preview/save. An acknowledgement applies only to the
submitted editor and its owner; it cannot clear later accepted authorship, label
it saved or authorize it with an older preview. Unfinished note fields must be
added to the selection or explicitly cleared before preview/save. Disposed-editor
responses cannot mutate or revoke access for a replacement editor/project.
Starting a source selection or comparison invalidates the enclosing preparation's
previous comparison immediately. Preview/save waits for the accepted selection
and its explicit current comparison; an earlier save cannot overtake that input.

Meaningful unsaved preparation is compared with its initial values in that same
memory-only editor. Destructive Native document navigation and browser-supported
reload/close use the browser's stay/leave dialog; client-router departures ask
before replacing the editor. Staying retains the exact draft, including unfinished
notes, selections and omission reasons. Clean/unchanged editors, same-document
navigation, confirmed saves and explicit discard do not add redundant prompts.
Leaving discards only local authorship: it neither saves nor cancels or rolls back
a pending writer. Unknown/malformed save responses retain uncertainty and use
existing current-state readers, with no automatic resubmission, replacement
revision or execution. Fresh-basis/source comparison remains explicit.

The lifetime remains workspace/project/operator-bound memory in one document.
No draft browser storage, cookie, file, log, export, record or cross-tab channel is
introduced. Access loss hides private material while a generic departure guard
may still protect it. No durable autosave, crash recovery or browser-forced-exit
guarantee follows; retained text grants no authority and changes no writer,
project/root, packet, lineage, source, preview or execution-state enforcement.

Existing interactive and policy-run controllers retain project/run targeting,
physical-root, packet, grant and control-revision checks. Display selection is
not execution permission and does not cancel another project's run. Opening an
inactive project remains read-only and side-effect-free; its explicit protected
work link authenticates that project without making it the default selection.
This does not add an execution mode or qualify parallel source verification.

### Parallel Companion target boundaries

The target design preserves a simple single-service default while permitting
optional, explicitly targeted parallel Companion services. This is a design
requirement, not a claim of implemented multi-service support or a change to
verification policy. Service topology remains an implementation choice.

Installation/source identity, the existing workspace execution/storage boundary,
live runtime instance/generation, and project/work/run identity have distinct
lifetimes. A service's application checkout is not the work repository supplied
by its client. These distinctions do not introduce Core records, required fields
or endpoints, nor require one service or database per participant.

Participants may read, explore and propose concurrently within a workspace,
including contributions to the same canonical project. That project's accepted
state remains governed by the existing proposal, authorized decision and Transition
owners, with their applicable current-head, idempotency and conflict checks. A
separate process, branch or copied database does not automatically acquire authority
to advance the same accepted state. Parallel proposals do not require a global
serial workflow; conflicting durable effects use the relevant writer.

Lifecycle, maintenance and recovery coordination follow actual shared mutable
resources and current ownership, including physical overlap through path aliases.
Shared data/runtime or source/build/dependency resources and aggregate host
capacity retain their applicable owners; a new process does not itself create
authority or replenish an aggregate budget. Independent targets should remain usable when
another target is unavailable, except where an affected shared dependency prevents
the operation. Retained generations and completed recovery records remain
history, not renewed credentials, grants or active ownership; unresolved current
ownership cannot be dismissed as historical to permit an effect. History is
preserved without becoming an indefinite global lock.

The current [connected-project reader](../../apps/augnes_apps/README.md#opt-in-connection-to-one-native-project)
can bind a prepared read-only connection to one target. Legacy two-value
configurations retain singleton discovery.

In a future supported multi-service mode, read, write, delegation and lifecycle
routes must resolve their enrolled service and workspace before checking scoped
uniqueness and identity, even when only one service is live. Each route still
enforces its own credential, generation, liveness, project and authority checks.
A connection can establish the binding once and revalidate it on use.

Before activating a second production service in that mode, participating
services and readers must enforce the binding and refuse unbound requests, or
exclude unsupported client paths. Missing, ambiguous or unsupported selection refuses
the affected operation without silently choosing another service, changing
canonical scope or transferring credentials. Multi-service use does not downgrade
to an implicit legacy fallback when only one runtime happens to remain live.

### 2.5 canonical project identity and mutable display label

Native registered-project discovery (#1399) reads the existing canonical identity
and root registry. Recent membership, browser selection and project direction are
separate. Human discovery returns at most 20 entries / 1 MiB per request, with an
explicit continuation over the captured identity range. A mandatory SQL summary
and lookahead distinguish completion from partial observation. Changed selection,
missing results or changed returned identity/root refuse the page; refresh starts
a new observation. Missing roots remain discoverable and cannot be rebound by a
read or ordinary open. The #1399 slice did not add archive or erasure.

The #1512 increment adds reversible local organization through the same native
management boundary. One lifecycle row per canonical project holds
`working | archived`, an opaque per-project `organization:` revision and a
workspace-local change sequence. It is neither a second registry nor semantic
history. Archive/unarchive compares exact project, organization revision and
current selection atomically. Every state change rotates the project revision;
archive → unarchive → archive cannot revive an earlier action. An inactive
project's organization changes without rotating selection, so a separately bound
current client keeps its unrelated authorized operations.

Archive removes that project's recent shortcut and clears selection only if it
names that project. Unarchive changes organization alone; opening is a separate
deliberate action. Ordinary open refuses an archived target. Exact-project reads,
root recovery and existing capability-scoped reads/writes keep their original
authority. Repeated registration and root reconnection retain archive state and
do not select an archived target. Their committing transactions still compare
the prepared expected selection project and revision for every organization
state; only recency/selection writes depend on working state. A late selection
change rolls back root, baseline, decision/session and repository-association
effects. UI exact reads label it archived; capability
discovery includes organization without treating archive as absence, paused
direction, completed work or stopped execution. No agent organization mutation
right is added. Identity, root, files, Core/source history, grants, credentials,
creation accounting and unresolved obligations are unchanged.

`GET /api/vnext/projects?view=registered` retains its complete **all-registered**
scope. Explicit `organization=working|archived` selects a scoped list; responses
name `organization_scope`. All scopes retain the 20-entry/1-MiB bound, summary
and lookahead. A cursor binds scope, identity range, selection and the latest
organization change sequence/revision. Changing organization during traversal
or asynchronous root observation refuses the page; it never silently omits a
changed archive while claiming completion. Missing identity companions or
incomplete rows also refuse. Filesystem availability is an observation, not a
root-binding decision. On an uncertain mutation response, the Browser reads the
exact project, reports the saved state without attributing an unconfirmed write,
and requires refreshed management controls before another action.

The existing explicit migration/bootstrap owner seeds every predecessor project
as working, including nonrecent and missing-root projects. New identities receive
the same default. Reads neither migrate nor repair a missing lifecycle row.
Supported native recovery retains classification and immutable history, then
refreshes every organization revision in the unpublished stage along with
selection observations. Repeated restore cannot revive held management requests;
stage failure preserves the prior live image and checkpoint bytes. Credential
suspension, unknown-effect refusal and rollback remain recovery-owned. Older
binaries refuse the new structural schema. Portable v0.1 retains its export
eligibility and excludes local organization: fresh import starts working; exact
replay does not overwrite a destination classification or select an archived
project. Full native backup remains the supported classification-preserving path.

`active_project_selection.v0.2` retains a row when selection becomes empty and
uses an opaque `selection:` revision. Every select or active clear replaces that
durable revision. Selection-dependent mutations compare both project (including
null) and revision atomically, including related identity/recency effects. The
forward migration assigns fresh revisions to all existing workspaces, preserving
the selected project or empty state. Old counters were discarded on clear, so
neither old numeric observations nor pre-upgrade empty observations can authorize
current writes. Historical packets retain their numeric observations, original
request references, bytes and fingerprints; reconstruction accepts both forms.
Resuming an unexecuted finite terminal or linked work packet compares its saved
definition independently of that historical observation. It preserves exact
historical replay keys and packet reconstruction, then binds the new write to
today's selection: terminal authorship uses its existing preview fingerprint;
linked preparation requires the observation returned by the current read.
Missing, numeric, or changed live observations refuse. Root, source, direction,
predecessor and unresolved-effect checks still apply; this grants no execution
permission and changes no historical material.
Existing prepared selections and clients must refresh after upgrade. Older
binaries cannot consume the new store schema; recovery uses the existing backup
and staged migration owner, not a backward rewrite of history.
An explicit recovery restore gives every workspace a fresh selection observation
in its owned unpublished stage, including selected, cleared and never-selected
states. Restoring the same backup again cannot revive a held management request.
The selected project and selection time are preserved; backup bytes, Core history,
roots, grants and direction accounting are unchanged by this invalidation. The
existing reader validation and atomic publication/rollback still own restore.
Portable import likewise creates a fresh local selection revision and therefore
a different live continuity snapshot. The existing RC1 exact comparer retains
that difference as `non_conformant`; it does not normalize it into exact equality.
Canonical historical bytes and the separate relational comparison remain
independently checked. This does not transfer source selection authority.

The prospective RC1 `reconstruction_conformance_report.v0.2` profile
`preserved_history_fresh_selection.v0.1` qualifies preserved history **and** an
independent fresh local observation. It embeds the unchanged v0.1 report and
verdict. Its only live differences are `continuity.project.selection_revision`,
`continuity.snapshot.binding`, and the private snapshot material's
`selection_revision`. Selection must still name the same active project in the
same workspace; destination and source observations must differ. Snapshot
version, algorithm, exactness, project/root/work identity, execution, result,
review, currentness, next action and every other field remain exact. The profile
does not grant a general environmental normalization exception.

The bounded read-only collector opens each independent database, checks complete
canonical history against counted storage pages and the portable owner, and
invokes the actual current-continuity private snapshot reader and binding owner.
It independently reads Project Verify, requires RC1's lineage from an applied
Transition to a later packet, and reads unresolved feedback. Empty or irrelevant lineage query
collections do not qualify. It checks the
durable selection against the private material and public projection, then
rereads at capture to refuse changes between collection and use. Missing,
partial, unknown-shaped or failed observations cannot qualify conformance.
Process-local opaque captures keep private material internal and prevent caller
JSON or a self-consistent fabricated hash from posing as a reader invocation.
They are bounded local evidence, not remote attestation or execution authority.
Pure replay remains deterministic for identical captured inputs; it makes no
claim about later live state. A new current evaluation requires a new capture.

This profile covers the source-authenticated RC1 active-project portable chain
and recovery of that imported chain, including its pending feedback. It does not
silently qualify excluded personal history, absent work, cleared selection or
never-selected workspaces. Those restore states retain their existing selection
safety contract and recovery tests. No database migration, projection cache,
selection writer, credential renewal or historical rewrite is introduced.
Explicit hosted snapshot exports carry the opaque observation under the local
projection contract. The prior numeric fictional fixture stays byte-identical;
earlier private Site qualification does not qualify this new field shape. Hosted
consumer compatibility remains a separate, unperformed qualification.

Agent rediscovery reuses project-direction authentication and the exact existing
project scope check in one database snapshot. It considers only explicit project
IDs, exact continuations and attributable decisions for the current grant. The
existing four-project, two-continuation, two-creation-slot and twenty-mutation
bounds make this a complete catalog of at most eight candidates, with a 256 KiB
project response bound; incomplete observations refuse. A missing decision or
revocation row in the existing direction reader cannot prove current scope or
continued authority. Its mandatory count preserves the existing 512-record
direction-history refusal bound. Credential expiry,
revocation, principal, direction/parent currentness, mutation sequence and budgets
remain independent. Reading an exhausted write capability does not replenish it.
Discovery changes no selection, recency, creation-slot consumption, direction,
Core state, execution permission or automation.

`ProjectIdentityV01`의 canonical identity는 `workspace_id`, `project_id`,
`project_identity_version`, `identity_kind`, `identity_source`, `created_at`으로
구성되며 이 필드들은 immutable이다. 기존
`vnext_project_identities.display_name`은 같은 project를 사용자가 알아보기 쉽게
부르는 mutable local label이다. Label 변경은 새 project, profile, semantic record,
activity event, Decision 또는 Transition을 만들지 않는다.

Display-name 변경은 exact workspace/project, expected current display name과 current
active-project selection revision에 bind된 명시적 compare-and-set operation으로만
수행한다. 같은 normalized name은 exact replay이고 stale name 또는 active-selection
drift는 fail closed한다. 변경은 project ID, local root/folder, external refs, recent 또는
active selection, continuity/Pinned/Core record, TaskContextPacket, RunReceipt, Evidence,
Claim, proposal, ReviewDecision, Transition, feedback와 어떤 authority도 수정하지 않는다.

Local root registration replay는 root binding으로 기존 project를 식별하고 저장된 local
display name을 유지한다. Portable package는 export 시 현재 display name을 포함하고 새
import의 초기 label로 사용하지만, 이미 존재하는 project의 package replay는 immutable
identity와 project-scoped record/integrity 검증을 exact하게 유지하면서 local mutable
label 차이만 conflict 또는 overwrite로 취급하지 않는다.

Native folder picker와 사용자가 직접 선언한 absolute local path는 서로 다른 selection
origin을 유지한 채 하나의 process-local prepared selection owner와 하나의 canonical
onboarding transaction으로 수렴한다. 선언 문자열은 shell, provider, model, MCP 또는
외부 서비스에 전달하지 않으며 expansion이나 command 해석을 하지 않는다. Canonical
path normalizer와 physical-root identity owner가 inspection 및 confirmation 시점마다 실제
지원 여부와 동일 물리 객체를 다시 판정한다. Pending selection은 project truth가 아니며
process restart 후 다시 review해야 한다.

Project 생성 전 declared-path confirmation은 project-scoped repository execution decision이
아닌 `local_project_onboarding_decision.v0.1` 경계가 소유한다. 이 경계는 loopback
same-origin Browser, HttpOnly 및 SameSite=Strict cookie, server-side credential hash,
candidate/display-name/expected-selection bound one-time challenge를 함께 요구한다. 성공한
동일 transport replay는 process-local committed result를 반환하고 두 번째 project,
baseline 또는 active-selection mutation을 만들지 않는다. 실패, expiry, abandonment 또는
process loss는 fresh inspection과 confirmation material을 요구한다. Candidate, credential,
nonce, private fingerprint와 raw path는 portable export나 public protocol output이 아니다.

Unavailable local root recovery는 같은 picker/declared-path parser와 process-local prepared
selection owner를 재사용하되 candidate purpose를 exact target project와 old root/baseline,
active-selection expected state에 server-side로 bind한다. New-project candidate는 rebind
preview/commit에 사용할 수 없고 recovery candidate는 onboarding confirmation에 사용할 수
없다. Recovery inspection은 pre-project onboarding decision을 만들지 않는다. Consequential
**Use this folder** activation은 기존 project-scoped `rebind_root` Browser decision과 atomic
root/baseline rebind transaction만 사용하며 prepared attachment staleness와 durable
run/result/semantic history 보존도 그 기존 owner를 따른다. Exact current root 또는 그 물리
alias는 root/baseline을 rewrite하지 않고 active-selection CAS로 기존 project만 연다.

---

## 3. Actor, Capability and Coverage Model

### 3.1 actor classes

| Actor | 역할 | durable semantic authority |
|---|---|---:|
| `user_operator` | 목표와 지속 가능한 결정을 승인 | 승인 주체 |
| `augnes_core` | gate 검증과 승인된 record 저장 | scoped store |
| `agent_host` | native task UX, sandbox와 permission | 없음 |
| `reasoning_backend` | bounded candidate 생성 | 없음 |
| `worker_runtime` | 허용된 workspace에서 실행 | 없음 |
| `external_actuator` | 별도 gate 이후 외부 side effect | action-specific |
| `observability_surface` | derived view 표시 | 없음 |

### 3.2 CapabilityManifest

```yaml
CapabilityManifest:
  manifest_version: string
  actor_ref: string
  declared_capabilities: [string]
  configured_capabilities: [string]
  environment_capabilities: [string]
  coverage:
    <capability>:
      level: enforced|observed|advisory|outside_coverage
      notes: [string]
  filesystem_scope: [string]
  network_targets: [string]
  external_side_effects: [string]
  expires_at: timestamp|null
```

### 3.3 CapabilityGrant

CapabilityGrant는 manifest 전체가 아니라 특정 work/run에 허용된 부분집합이다.

```yaml
CapabilityGrant:
  grant_id: string
  project_id: string
  work_id: string|null
  grantee_ref: string
  allowed_capabilities: [string]
  forbidden_capabilities: [string]
  resource_scope: object
  budget: object
  stop_conditions: [object]
  approved_by: string|null
  approved_at: timestamp|null
  expires_at: timestamp|null
```

### 3.4 authority coverage

각 adapter와 host는 capability별로 다음을 선언한다.

```text
enforced
= Augnes 또는 연결된 gate가 실제로 실행을 차단할 수 있음

observed
= 신뢰 가능한 receipt로 실행을 관찰하지만 차단하지 못함

advisory
= context 또는 경고만 제공함

outside_coverage
= 현재 Augnes가 보거나 통제하지 못함
```

coverage를 과장하는 것은 protocol violation으로 취급한다.

---

## 4. Semantic Taxonomy

| 용어 | 의미 |
|---|---|
| `Observation` | 직접 또는 간접으로 관찰된 사건 |
| `Attestation` | actor가 사건이 발생했다고 보고한 기록 |
| `Evidence` | 특정 Claim이나 판단의 근거로 검토 가능한 자료 |
| `Claim` | 참·거짓 또는 프로젝트 유효성을 검토할 수 있는 명제 |
| `Artifact` | 파일, 문서, diff, 보고서, dataset 등 산출물 |
| `Delta` | 의미적으로 무엇이 달라질 수 있는지 표현 |
| `Proposal` | 검토를 요청하는 변경 후보 |
| `Decision` | 후보에 대한 권한 있는 판단 |
| `Transition` | 결정에 따라 durable state가 실제로 바뀐 사건 |
| `Perspective` | accepted state·claims·gaps 위의 현재 해석 projection 또는 reviewed state |
| `Memory` | 향후 재사용 가치가 검토된 프로젝트 지식 |
| `Diagnostic` | review와 실험을 돕는 비권위적 신호 |

공통 lifecycle은 가능한 범위에서 다음을 사용한다.

```text
draft
pending_review
accepted
rejected
deferred
superseded
retracted
applied
archived
```

도메인별 status가 필요하면 이 lifecycle과의 mapping을 문서화한다.

---

## 5. Protocol Contract Summaries

### 5.1 TaskContextPacket

#### 목적

작업 시작 전에 필요한 최소 reviewed context를 제공한다.

#### 의미 구조

```yaml
TaskContextPacket:
  packet_version: string
  packet_id: string
  workspace_id: string
  project_id: string
  work_ref: string|null
  generated_at: timestamp
  expires_at: timestamp|null
  task:
    goal: string
    success_criteria: [string]
    non_goals: [string]
  current_projection:
    perspective_ref: string|null
    bounded_summary: string
  selected_context:
    accepted_state_refs: [string]
    memory_refs: [string]
    evidence_refs: [string]
    claim_refs: [string]
    artifact_refs: [string]
  exclusions:
    excluded_refs: [object]
  tensions_and_gaps: [object]
  constraints:
    required_checks: [string]
    forbidden_actions: [string]
    data_classification: string
    context_budget: object
  capability_grant: object|null
  return_contract: object
  authority_summary: object
  source_status: object
```

#### 불변식

- Current Working Perspective를 canonical state로 표현하지 않는다.
- selected context마다 inclusion rationale과 freshness를 보존한다.
- missing source를 추측하여 채우지 않는다.
- packet은 durable transition을 수행하지 않는다.
- provider-specific rendering은 adapter가 담당한다.

#### historical compatibility inputs

```text
Legacy Work Brief / handoff records
Codex Memory Brief
Perspective Memory Reuse Packet
GuideBrief
```

These are data-mapping inputs only. They are not packet export/copy surfaces or
native-host transport paths. The normal R5 path admits the exact persisted
`TaskContextPacket` server-side.

#### Request-bound external review context (#1433)

A bounded review request links an authenticated originating principal, an
explicitly permitted reviewer/destination, native project/work material identity,
and question. The material identity binds one validated TaskContextPacket with
its project/root/direction binding; display selection and unrelated database
activity are not its version. The request and attributed response are adapter
linkage, not another work store or accepted Core records. ChatGPT is one consumer
adapter; no provider or host becomes a Core authority.

Disclosure and response persistence recheck current access and exact material.
The initial adapter refuses changed/unavailable material without substitution;
already saved responses can be shown as historical. Atomic exact retries do not
duplicate responses, and conflicting replies do not overwrite them. Configured
capability possession supplies attribution, while model/tier identity remains
unverified. Response saved, readback served, and deliberate attributed use through
ordinary source-note revision are separate observations. None grants semantic,
execution, external-effect, or repository authority. Event acknowledgement is
only transport receipt, and reply persistence cannot request another review.
External review prose enters ordinary selected excerpts as `imported_unverified`,
with deliberate use recorded as `derived_interpretation`. It is not an operator
outcome report or RunReceipt and cannot bypass the reviewed-outcome owner's exact
expectation/attempt/report/receipt/packet/author-session checks.

The explicit `historical_v1` receipt mode (#1486) extends this default without
rebasing a response. A previously issued original read binding, current scoped
access, unchanged project/root/direction and a validated original packet in the
same eligible unstarted ordinary-task segment are required. Existing historical
packet/source owners reconstruct the complete original disclosure, including
sources no longer selected. Missing, corrupt, ambiguous or over-budget proof,
new-task boundaries, started/managed and semantic work refuse. No retained-material
schema or second store is introduced; legacy rows are usable only with this proof.

Historical receipt and current applicability are separate. An authorized origin
reassessment exposes both bases and factual source changes, then binds the exact
response to a fresh current snapshot. Explicit use/partial-use/revise/defer/reject
reasoning prepares the existing imported response and derived interpretation
notes; it saves nothing. Ordinary preview and explicit save own current edits,
budgets and atomic stale refusal. The original answer, source basis and previous
packets survive selective use and non-use. No automatic semantic classification,
execution authority or accepted Core state follows from the preparation.

Callback enrollment is an optional adapter egress policy, separate from the
credential-bound connection and native review linkage. Authenticated scoped
subscription ingress may record only a bounded pending origin/filter, without
network activity. An exact local operator decision pins principal, project,
connection, origin/port, filter, policy generation/revision and finite expiry; neither a
model argument nor a reviewer tool can grant it. Informed scoped approval is a
supported basis, without claiming independently verified service ownership.
Approval does not turn an already refused subscription into success: a fresh
ordinary protocol request must pass current permission and signed callback
verification. Recheck before persistence and each delivery. Revocation/restore
invalidate permission; unsubscribe/local stop require no new egress permission.
Each supported restore mints a fresh server-owned policy generation in the
unpublished recovery stage, including repeated restoration of the same backup.
Local approve/reject/revoke/stop decisions and callback verification tokens bind
that generation as well as current revisions. Restored counters alone do not
establish decision freshness. Connection configuration and native review linkage
remain unchanged; fresh inspection, explicit approval and verified subscription
are required to resume egress. An explicit upgrade of the earlier enrollment
schema invalidates its generation-less permissions through the lifecycle owner.
These controls do not guarantee exactly-once inference or cancel external work.

The [bounded adapter contract](../../apps/augnes_apps/README.md#opt-in-request-bound-review-1433)
defines limits, revocation, callback security, lifecycle preparation and current
live-acceptance gaps. Native work, source provenance and continuation owners
remain authoritative for their existing records and refusal paths.

#### Scoped external-response adapter (#1453)

`augnes.external-response.v1` is a bounded adapter contract, not a Core kind,
`RunReceipt`, accepted semantic state, review decision or execution grant.
The [ordinary entry and exact action shapes](../EXTERNAL_RESPONSE_LOCAL.md)
connect native project purpose/source bindings to selected workspace sharing,
explicit local effects, complete material and attributable continuation.

The additive persistence owner has four tables: immutable
`vnext_external_records` journals, immutable complete-byte
`vnext_external_materials`, withdrawable `vnext_external_shares` and aggregate
`vnext_external_envelopes` consumption/suspension. Every journal and material is
workspace/project scoped and content addressed over its version, scope and
original payload. Existing records, hashes and meaning are not rewritten.
Only explicit lifecycle migration prepares these tables; ordinary opens refuse
older/unprepared stores. Recovery validates reference order, scope, terms,
materials, shares, stream/capacity bounds and consumption against retained sends,
then suspends effects. Serialized binding/counters do not become live authority.
Project portability refuses when scoped external records/material would be lost;
full recovery backup is the supported preservation route.

The producer explicitly selects disclosed current sources, material and permitted
targets. Discovery filters current access before matching or metadata projection.
Material access requires own scope or a currently readable declared share;
common workspace ownership is insufficient. Manifests retain name, version,
size, SHA-256, source, applicability and declared dependencies. Complete BLOB
bytes and response attribution commit atomically. No filesystem locator,
private archive or success flag substitutes for a successful bounded byte read.
Withdrawing access affects future reads and cannot recall already copied bytes.
Missing declared bytes, unavailable inspection and refused private access remain
distinct without exposing withheld metadata.

Work preserves native purpose/basis, uncertain identity associations through
selected experience, expected result, reconsideration conditions, owners, terms,
input and exact deadline. Preparation, sent reservation, accepted terms,
response, independent check, output use and closure retain separate facts.
`experience_refs` admits only currently accessible experience records, matching
the retained/recovery contract. A readable correction is a separate attributable
record, not an experience or permission to read its target. Admission checks
access before kind in the same atomic preparation; invalid input leaves the
operation key, work, attempt, material and envelope state unchanged. Offline
historical validation does not consult today's sharing configuration.
The local configuration is a private live capability owned by the operator.
Only its exact loopback destination, incarnation, project keys, permitted hashes,
operation, expiry and aggregate limits permit egress; every call rechecks them.
Changing an association does not merge identities, inherit grants or reset budget.
Amendment requires actual proposed format feedback, preserves the original scope
and deadline, and is not accepted until the counterpart acknowledges exact terms.

A sent reservation commits before egress. A crash, timeout, lost response or
failed response commit leaves an unresolved obligation. Query the same request
receipt before repetition; only explicit absence from the same receipt owner
removes that reconciliation prerequisite; retransmission still needs independent
current send authority and every existing send condition. No local transaction claims exactly-once external
execution. Late material retains original identity and requires deliberate
current applicability review. Local closure retains unfinished reconciliation
and neither confirms external cancellation nor revokes a credential.

For the expiry/exhaustion increment (#1597), an operator may add
`receipt_observations` to the **unchanged original envelope**. Each entry has
exact `work_ref`, `attempt_ref`, finite `expires_at` and `max_queries` (1–16).
The content-addressed work and attempt bind the original workspace/project,
input, immutable terms and envelope binding; the latter still binds the exact
endpoint, counterpart incarnation, credential and project admission. Only a
previously sent attempt is eligible. A prepared attempt, tool argument, copied
history, local closure or missing receipt cannot supply authority. Configuration
must remain present and relevant bindings unchanged; only send expiry or its
consumed allowance is bypassed for this specific receipt GET. Removal/rebinding,
project/authentication loss, recovery suspension, expired/exhausted/withdrawn
observation permission and changed original material refuse. Unrelated valid
configuration edits do not revoke this exact binding. An otherwise authorized
local reader retains the obligation and current confirmation eligibility/reason
without egress or consumption.

Each query atomically appends an ordinary `sent` reservation with its exact
`receipt_observation` snapshot before egress. That append is its consumption,
including timeout, lost reply, invalid response or failed response commit. The
allowance is counted across all reservations for that original attempt, never by
session, operation-key or authorization label. After its first reservation the
permission's expiry and ceiling cannot be replaced to reset or enlarge usage.
Withdrawal remains effective; re-presenting the identical permission retains
all consumption. Exact operation replay makes no query, concurrent admission
uses the existing stream CAS, and current project, envelope, suspension, input
and observation bindings are checked again before egress and response commit.
Expiry during a query leaves the reservation unresolved. These are bounded
observations at the enforcing boundaries, not detection of transient changes
between them or exactly-once remote execution.

Legacy sends and envelope-authorized queries retain their original aggregate
`calls`/`input_bytes` accounting. Separate observation reservations do not change
those counters; their retained journal snapshots reconstruct their own usage.
No schema migration or rewriting of old record identities is introduced. Offline
recovery validates both forms and their original issued-attempt lineage, then
suspends the same envelope owner, including observation. Historical snapshots
never become live permission. A reader predating this increment rejects the new
reservation payload during recovery; live downgrade of a store containing it
is unsupported. Preserve the full backup and newer journal when rolling source
back, and use a pre-increment backup for an older runtime.

Observation cannot send, amend, replace work, change input/terms, renew the
original deadline, reopen work or reset an allowance. An absent receipt is
evidence only. Returned material retains its original identity/basis and existing
late-result reconsideration/check/use requirements. Confirmation after local
closure preserves closure and check/use refusal. The positive GET claim applies
only to the supported owned receipt-query contract; GET is not generally free
or effectless. Post-withdrawal cleanup, cancellation and settlement remain
unsupported, separately authorized responsibilities.

For prospective confirmation after execution-binding withdrawal (#1610), a new
work additionally retains `receipt_owner:{endpoint,instance}` from its actual
configured preparation. Its content address and the original issued attempt
bind workspace/project, input, terms and native material basis. The production
POST conveys that nonsecret composite identity to the exact loopback counterpart,
which stores it with its real receipt. No execution secret is retained or
reconstructed. Existing record hashes are unchanged; legacy work lacking the
original owner is unsupported by this route, and preparation replay never
backfills it. A prepared but never-issued attempt remains ineligible.

An optional top-level private `receipt_permissions` entry carries the complete
original `receipt` identity, a distinct receipt-only `secret`, finite
`expires_at`, `max_queries` (1–16) and bounded `timeout_ms`. It must match
the immutable work/attempt and currently admitted project exactly. It can
authorize only the original receipt GET while the sending envelope is absent.
The owned counterpart issues this credential only by explicit operator action
after retaining the real request, and enforces its request/identity, method,
expiry and finite query bound. A restarted counterpart, reused endpoint or
replacement envelope cannot supply the original incarnation or credential.
Local binding removal makes no claim of remote secret revocation or cancellation.

Both legacy and separate observation permissions use the same original attempt's
`sent.receipt_observation` ledger and first-reservation expiry/ceiling. Moving
configuration, replacing a credential or changing routes neither resets nor
enlarges consumption. An existing explicit reservation cannot fall back to legacy
call allowance. Admission, egress and commit check the currently selected
authority, original identity, input integrity, project/root, authentication and
runtime admission; in-flight authority changes refuse and retain the consumed
reservation. This route reuses the original retained envelope's suspension owner
without needing its live execution configuration. Restored history/configuration
does not become permission. New preparation metadata is recovery-validated;
older validators/configuration readers refuse the additive representation.
Live downgrade is unsupported: retain the complete newer backup and use a
pre-increment backup for an older runtime. No Core kind or tool registry is added.
New-work POSTs require the updated owned counterpart; its older strict reader
rejects `receipt_identity`. Legacy work retains its original wire shape.

Ordinary reads retain unresolved responsibility without contact or consumption
when separate receipt authority is absent. Returned bytes enter the existing
material/reconsider/check/use owners; closure, deadlines, execution withdrawal
and remaining obligations preserve their meaning. This bounded receipt path
does not grant sending, amendment, retransmission, replacement, reopening,
cancellation or settlement.

Checks and use are attributed consumer statements. The consumer must actually
read bytes and independently verify identity, scope, correctness and limitations;
the use record requires a current passing check and an output material dependency.
The integrated example separately inspects the resulting report calculation.
A new correction names one producer-owned experience. Scoped dependency reads
find direct affected work and accessible corrections; inaccessible dependencies
produce an honest limitation. Explicit retain/stop reconsideration preserves
prior judgment. Source links do not entail truth, discover all copied dependents
or automatically invalidate unrelated work. Pure bounds/hash/state rules remain
separate from SQL, native project resolution and effect transport.

The [selective reporting example](../EXTERNAL_RESPONSE_LOCAL.md#selective-correction-in-a-later-reporting-task-p31--p52)
interprets one explicit upstream lineage and replacement chain from existing
experience conditions and complete materials. It obtains each share independently,
preserves the original check, and records current applicability separately from
new output bytes. Its bounded content profiles do not add adapter actions or
persisted Core semantics. Direct `affected_work` remains direct. A dependency
arrow confers neither logical sufficiency nor access; independent invoice support
is a consumer-specific premise. Read-time coherence is not an atomic observation
across projects or permission for an external effect.

#### Read-only operating-profile input and preview (#1518)

`OperatingProfile.v0.1` is a provisional local JSON input contract. The supported
source entry is `node scripts/operating-profile.mjs <profile.json>` with optional
`--format text|json` (text by default). It validates one explicitly selected
regular file and emits `OperatingProfilePreview.v0.1`; it adds no Core kind,
store, source reader, role registry or execution owner. The synthetic
`examples/operating-profiles/defensive-observe-recommend.json` and
`direct-work.json` are complete authoring examples, not deployment presets.
The source module re-exports the same pure validator shipped inside the Operator
plugin, so standalone and installed-plugin consumers share one implementation.

The input has these required, closed fields; unknown fields are refused:

| Field | Declared meaning |
| --- | --- |
| `version`, `name`, `mode` | Exact version, display name, and `observe_recommend` only. |
| `work` | Existing goal/success-criteria/non-goals shape and bounds, retaining authored list order; no work admission or persistence normalization. |
| `scope` | Environment, selected target descriptions and authored applicability conditions. No condition is inferred true. |
| `accountability`, `roles` | Nullable owner/sponsor role references; role responsibilities, nullable executor/principal labels and counterpart assumptions. These are separate concepts, not authenticated bindings. |
| `inputs` | Local ID, purpose, required flag, declared availability, source identity/revision/observation and event times, supplied content and limitations. Locators remain opaque strings. |
| `explanations` | Authored alternatives, local input references and uncertainties. No inference or probability assignment occurs. |
| `steps` | Observe/recommend purpose, contribution role, required input IDs, prerequisite step IDs, return description and nullable check/use roles. |
| `arrangements`, `separation` | Direct, existing-asset, delegated or non-use alternatives with assumptions; explicitly required principal separation and its reason. No alternative is selected. |
| `requested_permissions` | Inert permission descriptions linked to local step IDs. No permission availability, grant or lease is established. |
| `budget`, `reconsider_when`, `revision_basis` | Finite declared step/observation/round/minute ceilings, reasons to reconsider, and nullable prior input fingerprint plus revision reason. No execution counter or policy activation. |

IDs are unique within their local collection and references must resolve inside
this document. They are never project, grant, receipt or retained-evidence IDs.
The preview reuses the current canonical JSON/digest primitives; its fingerprint
covers the entire validated input, including version, conditions and revision
basis. Object keys are sorted, while array order and exact string values remain
meaningful. This binding proves neither authorship, freshness nor operational
trust. JSON formatting and object-key order do not change it. Existing project
work, selected-source/material/correction, execution-choice, external-response
and save/authority owners retain their meanings and behavior; this entry does
not invoke them or manufacture a current authenticated packet.

All availability states are **supplied declarations**: `observed` (including
successful empty content), `checked_absent`, `channel_unavailable`, `conflicting`
or `not_supplied`. `checked_absent`, `channel_unavailable` and `not_supplied`
carry null content; conflicting input carries an authored account
of the disagreement. Source identity, revision and canonical UTC ISO timestamps
may independently be null. The preview retains these fields, lists null
provenance fields, distinguishes declared absence/conflict from unavailable or
unsupplied input, and leaves actual availability, requirement satisfaction and
current applicability `not_checked`. A successful negative observation can
answer a task; absence is not automatically a missing or inadequate observation.
Null provenance does not imply every timestamp is required for every input.

Executor and principal labels are nullable and unverified. Same declared
principal strings do not satisfy a separation requirement; a null principal
remains unresolved. Different strings yield `declared_distinct_unverified`,
never established independence. Owner/sponsor references do not create authority.
One executor may fill compatible contribution/check/use responsibilities; the
direct-work example claims no independent checking. Requested permissions remain
`not_granted_or_checked`, and `execution_ready` is always false.

Prerequisite steps must be acyclic, with no unknown or duplicate references.
Bounded investigation is represented separately by `max_rounds` and explicit
reconsideration conditions; it is not an executable edge back into the graph.
The preview executes no investigation or recovery loop. Budgets permit at most
128 steps, 128 observations, 8 rounds and 1,440 minutes, and must at least cover
the declared single-round steps/observations. Later execution and recovery would
need their own supported current owners and limits. Defend/Incident Command,
command/import/include fields and fabricated authority fields are refused.
Instruction-like text in ordinary content remains data.

The byte boundary is 65,536 input bytes and 196,608 output bytes. Parsing allows
depth 12 from the root, 4,096 values, at most 32 members/items per object/array and
4,096 Unicode characters per string; narrower field/work limits are enforced by
the contract implementation. Duplicate keys (including escaped aliases), invalid
Unicode/UTF-8, noncanonical integer numeric lexemes, unsafe integers, unsupported
versions/modes and unsupported fields refuse explicitly. Numeric fields are
integer budgets; fraction/exponent and negative-zero spellings are rejected
before numeric conversion can round them. Nothing is silently truncated or
filled with an invented default. Invalid input yields exit 2 and a bounded JSON
reason on stderr, with no preview on stdout. Successful text starts with a
decision-oriented overview and then includes every field of the same machine
projection; rendered authored strings stay quoted.

File reading requires `O_NOFOLLOW`, refuses a final-component symlink and
non-regular file, bounds the read, and checks the opened file's identity/size/
timestamps before and after. This is a local Linux/macOS source entry, not an
arbitrary-host or hostile-filesystem isolation guarantee; Windows support is not
claimed. Only stdout/stderr are written. No provider/model, remote include,
reference fetch, dynamic payload loading, application write, worker, grant,
schedule or accepted-state effect occurs. Do not put secrets in a profile.
Focused fresh-process/instrumented checks concern this exercised parser/CLI
boundary, not live security, model understanding, semantic succession, usefulness,
installed adoption or exact-source Mac Canonical qualification. Status and
evaluation remain owned by 03/04.

#### Execution-choice preparation and result-linked assessment (#1443)

The native preparation entry composes the existing exact work/source reader,
request-bound review and ordinary source revision writer. Its small
`augnes.execution-choice.v0.1` profile is a **derived selected-note interpretation**,
not a Core kind, role registry, direction grant or execution arrangement engine.
No schema migration or new persistence writer is introduced. Existing packet
reconstruction, source budgets, authentication, preview/save seals, atomicity,
replay and recovery continue to own the stored notes. Older readers can retain
and display the ordinary notes without interpreting this optional profile.

The choice note binds the original packet, definition fingerprint, exact selected
source bindings and preparation cutoff. It preserves the present arrangement,
relevant alternatives, recommendation and chosen label separately, expected result,
qualitative preparation/waiting/execution/coordination/integration/switching burden,
uncertainty, horizon and reconsideration condition. Unknown burden is explicit
text, never an implicit numeric zero. An option may name one configured review
connection; configuration does not prove availability, competence or execution.

An alternative may instead explicitly select `manual_contribution: true`, mutually
exclusive with `review_connection`. The optional `augnes.manual-contribution.v0.1`
ordinary-note profile joins one request, original return, separate decision and
feedback under that choice. It introduces no Core kind, writer, transport or
authenticated participant. The request retains complete deliberately selected
excerpt bytes, source/choice/definition identities and authored purpose,
question, expected return, check/use owner, manual methods and next conditions.
Only the separate delivery projection is for manual relay; locators, hidden notes
and repository paths are excluded. Selected text still requires disclosure review.
The original bounded text and declared revision/excerpt/actor/assistance remain
`imported_unverified`; they never become native review replies or read witnesses.

The manual decision is a separate `derived_interpretation` with scoped checks,
applicability, reason, uncertainty, remaining obligations, next action and conditions.
Positive use/partial use/RETAIN requires selected downstream material beyond the
original support and profile notes; its bytes/identity are retained in the decision.
This linkage is not an independent correctness oracle. Requests and decisions bind
the ordinary reader's validated task-origin fingerprint, stable through same-task
revisions, including ordinary authored-successor source/profile revisions, but
different for an explicit new task even with identical text/material. The original
authored successor remains distinct from its predecessor; only validated same-task
revision edges are traversed.
Missing legacy or unrecoverable task identity stays unknown: history is readable,
but cannot establish current applicability or permit current feedback. Changed
original work needs explicit fresh reassessment; changed decision task/support prevents current feedback
preparation. Feedback resolves its exact immutable decision/return/request through
the existing bounded eligible-history reader, including after deselection. Current
selection, prepared feedback, actual manual relay and observed readback stay distinct.
Successful manual preparation retains the work/arrangement view and identifies its
stage in public text and structured content; saved dispositions remain authored judgments.
Unavailable/ambiguous history refuses; deselection is never proof of no prior use.
All notes retain existing 2,000-character/eight-note bounds, preview/save atomicity
and replay ownership; overflow refuses without truncation or eviction. The configured
review and #1453 aggregate-service domains retain their original semantics.

For #1523, manual `participation` may explicitly include
`operating_profile: {json, step_id}`. The raw JSON string uses the standalone
duplicate-key, integer-lexeme, Unicode and structural validator before any
canonicalization. Exactly one existing step is selected. The **complete validated
profile**, canonicalized with unchanged array order and exact strings, must fit
one ordinary 2,000-character note. This is a smaller consumer domain than the
standalone 65,536-byte input allowance. Over-budget profiles refuse; no digest,
external locator, truncated input, shared-limit increase or unrelated-note
eviction substitutes for the original context. Request-envelope and aggregate
eight-note/native-byte limits still apply independently.

Preparation adds the request and full imported/unverified profile to the same
ordinary preview/save revision, or reuses an already selected exact canonical
profile note. The request binds its whole-profile semantic fingerprint and step
ID alongside the existing actual task, definition, choice and permitted material.
The profile's goal never replaces actual work. Local input IDs, evidence claims,
roles, principals and requested permissions remain declarations. Missing input
can be the object of a request; preparation does not assert prerequisite
satisfaction, independent checking, available capability or granted authority.

Manual delivery includes the entire profile and selected step, including authored
source claims and conditions, separately from the actual permitted excerpts.
All this text requires disclosure review. Nothing resolves or executes its
instruction-like text, paths or URLs. The exact request/return/decision linkage
continues to own later use. The ordinary reader recovers that pinned full profile
from current selection or one exact eligible retained-note lookup; unavailable,
ambiguous, malformed or fingerprint-mismatched originals refuse. No latest-file
selection, recursive lookup or cross-task history expansion is added. A later
profile/step revision needs a new explicit request selection and preview; it
cannot rewrite the earlier request or return. Deliberate deselection retains
the original under the existing history owner and is reported on read. Profile
notes cannot count as downstream result material. Direct/asset/non-use and
non-profile manual/configured-review workflows remain available unchanged.

For a different registered project in the same workspace, the existing external
`put_material`/`publish` and selected-source corpus owners provide a distinct
explicit route. Share selected complete bytes to a configured target and recheck
current access/binding before use; native task-local source bindings are not
portable input to that project's writer. The consumer creates its own source
notes and current judgment. [The #1595 example](../../examples/native-method-use/README.md)
exercises this composition without adding semantics: restriction scope,
commissioning, compensation and method applicability remain source-bound authored
terms, not enforced policy or settlement. Withdrawal stops new shared reads,
without recalling earlier copies or transferring authority.

The #1532 same-project continuation composes these owners without a new contract.
An eligible origin explicitly resolves and reselects the linked choice, complete
profile, request, return, decision and selected feedback before the existing
different-task writer keeps those exact source entries. `keep` preserves their
bytes and provenance; no imported judgment is promoted to local authorship.
Explicit omissions and the new purpose/inputs belong to that writer's ordinary
preview/save. The recipient cannot retrieve origin-only deselected dependencies:
retained lookup is scoped to its own task segment. Copied historical decisions
retain the origin task binding and cannot count as current. A separate recipient
assessment requires explicit reassessment and current downstream material; prior
obligations remain historical unless deliberately adopted. Ordinary revision
preserves recipient task identity, while all eight-note, per-note and aggregate
limits remain intact. This composition does not use or broaden receipt-backed
WorkHandoff eligibility, authenticate an actor or grant execution authority.

Configured-review participation preparation checks the retained definition/support and horizon,
resolves that project's currently permitted connection, and pins the existing
request to the exact inspected packet. The request question binds the choice and
the consumer's purpose, checks, dependency order, required excerpt bindings and
return/recheck conditions. Its actual work definition and complete selected
excerpts are delivered by the existing review reader. Locators are never fetched;
binary or larger executable material still needs the existing artifact/delivery
owners. The bounded text reply is not a universal artifact format. Preparation
is read-only: request, response, readback and ordinary revision remain separate
explicit actions with their existing operation-boundary authority checks.

A later assessment note links the choice, subsequent packet, exact selected
result material, optional original request, disposition and observed review
status to a continue/end-role decision, next action, reconsideration condition
and unfinished obligations. A used/partly-used review requires the existing
attributed-use projection and downstream material beyond the response/use notes
and original support. These are provenance links, not proof that an authored
interpretation or output is correct; executable/artifact checks own that evidence.
The original expectation is never rewritten. Deselecting result material is
reported as historical-not-selected, not silently reconstructed or declared absent.

One selected choice and at most one linked assessment constitute this bounded
loop. A next loop uses ordinary explicit source revision/selection, retaining
earlier packets and worthwhile obligations; ambiguous selections refuse.
For #1498, optional `reconsider` preparation supports one result-informed next
choice after an assessed returned review. It requires selected prior choice,
assessment and result references, unchanged definition, and the original
review owner's eligible unstarted task segment and project/registered-root/
physical-root/effective-direction checks. The optional `previous` member in a
choice stores two exact note-content fingerprints and authored transition reason.
It is not a new Core relationship or independent proof of an interpretation.
Existing single-choice notes remain valid.

Preparation resolves the two exact notes through bounded retained-source lookup
and the request through original-basis/current reassessment. It prepares ordinary
deselection of only that prior pair plus addition of the next choice; all other
selected material stays selected. Explicit preview/save owns the mutation.
Reading the new choice resolves its two saved predecessors and shows their
selection status, original assessment, unfinished obligations and request/response
separately from the current arrangement. No recursive lookup, history sweep,
limit increase or implicit reselection occurs. Missing, malformed, ambiguous,
stale or unavailable linkage refuses without manufacturing a replacement basis.
The linked choice cannot prepare a second linked transition in this increment.

Retaining the suitable arrangement, direct work and an existing asset remain
valid next choices. A replacement request carries the predecessor assessment,
authored reason and prior unfinished obligations plus explicitly selected usable
material. A late original participant response retains its old request/choice
and cannot satisfy the replacement request. New checked work and explicit
assessment are required to settle an obligation; the transition itself does not.
Changed definitions, missing original support or elapsed horizons require
reconsideration before preparing a request. Default first-reply/current-material
rules remain unchanged; the explicit historical receipt/reassessment above is a
separate bounded path. An unavailable reviewer permits an
explicit deferred/declined arrangement assessment with actual observation material;
it does not manufacture a result. Request lookup is bounded to 100 rows with an
explicit incomplete result. Logical role closure never withdraws credentials,
cancels external work, discharges unknown effects or changes project direction.
The saturated direction-withdrawal contracts remain independently owned.

#### Initial-work packet and lineage boundary

`project_work_initialization.v0.1` is the shared deterministic, project-scoped,
zero-model read owner for a project's work-initialization status. It returns
`not_defined` only when the registered target project has an available local
root and exact reads prove that no TaskContextPacket, managed delegated run,
RunReceipt, EpisodeDeltaProposal, ReviewDecision, StateTransitionReceipt,
semantic-state projection, semantic target head, or other owned current
run/result source exists. Durable history without a usable current packet is
`existing_history_without_current_packet`; a failed source read or unavailable
project/root is `unavailable`. Neither state permits genesis creation.

`defineInitialProjectWorkV01` is the authenticated operator mutation for the
one allowed genesis definition. Its bounded request binds the exact workspace,
project, server-derived project/root/physical-root/direction binding, expected
`not_defined` state, normalized user goal, success criteria, and optional non-goals.
New bound clients retain the observed selection only as provenance; it may be null
for a never-selected project. Legacy unbound requests retain their selection CAS. The
owner revalidates those facts in one immediate transaction and inserts exactly
one existing `task_context_packet` Core record. The same normalized logical
definition is `exact_replay`; a different later definition or concurrent state
change refuses. Validation, session, root, database, or packet failure leaves
no partial record.

The compiler contract
`augnes.vnext.initial-work-context-compiler.v0.1` uses the canonical
TaskContextPacket builder and validator. It maps only the authenticated user
declaration into task fields and a projection-only active-goal summary. Its
selected context contains exact `user_declaration` and admitted
`direct_local_observation` provenance, no accepted-state refs, no fabricated
Evidence, Claim, risk, check, artifact, permission, or semantic state. The
packet remains private user-authored project context, has a null capability
grant, carries no absolute root, credential, transcript, provider material, or
automatic expiry, and grants no execution, semantic, or external-effect
authority.

Executable packet lineage is an explicit union:

```text
initial_user_defined
  → exact first-work definition ref
  → exact authenticated operator-action provenance
  → no prior packet and no StateTransitionReceipt

semantic_transition
  → exact prior TaskContextPacket
  → exact applied StateTransitionReceipt
  → existing full-chain and semantic-currentness validation
```

NativeHostRequest v0.1 admits this additive lineage union without overloading a
transition-named field. Initial lineage must omit a source Transition receipt;
transition lineage retains its existing exact relation unchanged. The initial
packet is current only while it is the one genesis packet, no later
transition-compiled packet supersedes it, and no semantic state/head drift
requires a later compiler result. A later normal semantic Transition may use
the initial packet as its prior packet, after which the existing persisted
compiler produces the successor and full-chain validation remains exact.

Saving first work does not start a host run, invoke a provider/model, write the
project root, or create a proposal, ReviewDecision, Transition, semantic state,
or RunReceipt. The existing separately authenticated `Start Codex work`
activation supplies execution authority and may admit a current initial packet
through the same authenticated target-project, root, packet-fingerprint,
approval, idempotency, cancellation, reconciliation, and cleanup gates used by
transition-compiled packets. Result and proposal lineage may reference the
initial definition truthfully; they may not fabricate a Transition receipt.

Portable project v0.1 preserves the existing TaskContextPacket plus the exact
initial-definition and operator-action provenance rows. A new import remains
`defined_initial_work`, requires a new local operator action before execution,
and transports no source-machine root or credentials. This additive
interpretation requires neither a schema migration nor a TaskContextPacket,
NativeHostRequest, or portable-project version bump.

The private Companion first-work ingress (#1417) uses the same ordinary initial
compiler and transaction-required writer as Browser authorship. Its distinct
`initial_work` intent accepts only a complete definition for an already registered,
empty project. Preview is read-only; independently authenticated save
binds the exact repository/runtime, target project/root, snapshot and normalized
definition before atomically admitting existing Companion provenance and the
initial packet. The historical `initial_user_defined` lineage name describes the
ordinary authored-work family; the actual author is reconstructed from its
Companion-specific born-revoked session, without inventing Browser login or a
human actor. Existing initial lineage and recovery validation remain unchanged.
Stale/duplicate initial saves refuse; explicit readback reconciles uncertainty.
No schema, Core kind, managed receipt, completion, execution grant or direction
bearer entitlement is added. Selected notes and different-task preparation remain
separate existing operations; external reports remain `imported_unverified` and
their interpretation `derived_interpretation`.

#### Pre-execution user revision boundary

`project_work_revision_eligibility.v0.1` is the single deterministic owner for
revising defined work before execution. It binds the exact current packet ID
and fingerprint, current lineage kind, linear revision count, target-project
binding, root availability, and a bounded eligibility reason. Active selection
remains display information and does not decide bound-client eligibility. It composes the existing
initialization owner with the fail-closed managed-run-history owner. In the
initial/pre-execution preparation family, any exact
project run row, blocking Core work history, semantic state/head, semantic
successor, ambiguous or invalid lineage, unavailable
source or unavailable root blocks revision. Historical revision
count is not an eligibility condition. Canonical Evidence support material and existing work-expectation
records may coexist with the validated preparation chain. Evidence is read through
its canonical owner, including scope, payload/envelope integrity and reserved
producer-source authentication; malformed or forged material fails closed. This
exception selects no worker context and accepts no Claim or Evidence. Claims,
relations, proposals, decisions, execution and Transition records remain blocking.
The same rule applies at each historical revision cutoff and current admission.

`revisePreExecutionProjectWorkV01` is an authenticated compare-and-set mutation.
It reuses the initial-work normalizer and all code-point, list, control-character,
UTF-8, and packet-budget limits. In one immediate transaction it revalidates
session admission, target-project/root/direction binding, exact current packet identity,
lineage, no execution or blocking work history, and exact revision order. An unchanged
normalized definition is `exact_replay` with no write. An identical concurrent
successor may replay; any different stale request refuses.

Bound initial/revision packets carry a `project_work_binding` reference that
reconstructs the exact request without storing an absolute root or adding an
authority ledger. Earlier packets keep their original selection observations and
remain readable. Recovery and portability validate both shapes; restoring or
importing data never makes its historical binding current write authority.

The append-only compiler contract
`augnes.vnext.pre-execution-work-revision-compiler.v0.1` creates one ordinary
`task_context_packet` record. It never updates or replaces a prior packet. The
packet carries the revised task, a projection-only current summary, exact
revision-definition/request/operator-action refs, the immediate prior packet
binding, and the one initial-definition origin. It has no accepted-state ref,
capability grant, Evidence, Claim, proposal, Decision, Transition, semantic
state, execution authority, or external-effect authority.

Executable packet lineage therefore also includes:

```text
pre_execution_user_revision
  → exact revision definition and request refs
  → exact authenticated operator-action provenance
  → exact immediate prior packet ID and fingerprint
  → linear ancestry to exactly one initial_user_defined packet
  → no StateTransitionReceipt
```

The latest valid linear revision tip remains the current preparation. Blocking
work history closes revision; a normal semantic Transition compiles its successor. Branches, cycles,
missing packets, fingerprint drift, duplicate revision identity, timestamp
inversion, invalid provenance, and ambiguous tips fail closed. NativeHostRequest
uses an additive revision lineage branch and a new packet-bound run identity;
the historical semantic-transition shape and semantic/initial identities remain
unchanged. Portable project v0.1, backup, restore, and recovery preserve and
canonically revalidate the entire chain without a schema or portable-contract
version bump. The Evidence exception is a reconstruction-rule correction: no packet,
fingerprint, source selection or historical row is rewritten. Older readers retain
their broader refusal and cannot reconstruct revisions preceded by Evidence;
rollback preserves the data but needs an updated reader to use those chains.

#### Explicit different-task preparation before execution

Within the initial/pre-execution preparation family, an authenticated explicit
`prepare_new_project_work` declaration may replace currentness with a different
unexecuted task. This is distinct from `revise_pre_execution_project_work`, which
continues to mean an edit of the same task. Identical wording does not make two
declared tasks the same, and changing prose alone does not declare a new task.

The shared revision-family writer appends a TaskContextPacket with the additive
`augnes.vnext.pre-execution-new-work-compiler.v0.1` contract and
`pre_execution_new_task` lineage. It retains the revision-family marker so an
older validator sees an unsupported family member rather than overlooking a
superseding packet. New definition/request references bind the explicit action,
exact prior packet, authenticated operator/session, target-project and registered
root binding, reviewed definition, complete selected-source comparison and
omission reasons. The original first-work ancestor remains unique. Both
same-task revisions and new-task edges retain monotonically ordered safe integer
identities without a fixed lifetime revision ceiling.
There is no table, mutable current-work pointer, new Core record kind or migration.

A preview shows both definitions (goal, success criteria and non-goals), selected
context, omissions and their reasons, and that the old work is not marked
complete. It writes nothing. Save requires the reviewed comparison and independent
authentication. `BEGIN IMMEDIATE` covers admission, exact target-project/root/
current-packet checks, no managed-run/blocking-work/semantic-history eligibility,
insertion and reconstruction. A run admitted after preview blocks save; invalid
or ambiguous history, changed material or stale bindings refuse atomically.
Only an identical immediate successor can be acknowledged as replay; a later
switch never reactivates an old packet. Authentication bookkeeping is separate
from product idempotency.

Only explicitly reviewed notes are carried. Existing selected-source bytes,
provenance, unknown observation times/currentness, corrections and whole-note
budgets retain their meaning. Every omitted current note has a declared reason
in the existing `excluded_context` envelope; its original stays in the prior
packet. The new definition does not inherit old task-specific instructions.
Mandatory packet checks/forbidden actions remain constraints; capability grants
are null and prior approvals confer no authority. Selected source text, including
quoted approval, remains untrusted context.

Currentness is the unique validated chain tip, not a timestamp. Ordinary note
revision remains available on the new task, followed by another explicit new-task
preparation. Readers reconstruct the most recent task boundary through intervening
same-task revisions. The prior preparation stays historical: it was not executed
or completed, and its unresolved matters are not discharged. No result, receipt,
cancellation, ReviewDecision, Transition or accepted state is fabricated.
Retained-note lookup remains within the current task's preparation snapshots,
starting at its new-task edge; this does not add arbitrary cross-work recall.

Current-code recovery validates the unchanged envelopes and complete lineage,
including old initial/revision records, and reconstructs work after reopen and
backup restore. Older runtimes do not support the new contract; backward
readability of new packets is not promised. First-work `not_defined` admission,
receipt-backed authored succession, semantic Transitions and independent execution
admission remain separate and unchanged. Preparation neither configures nor starts
a provider, and does not require Managed Start readiness.

#### Project retry-inspection working outlook

`augnes.retry-inspection-outlook.v0.2` is an opt-in, source-bound derived view
inside the existing immutable TaskContextPacket projection. It connects one
decision family, optional inspection versus direct retry work, to the existing
local Codex task-start consumer. It is neither accepted project state nor a new
Core kind, store, grant, scheduler or learned capability. CapabilityManifest and
CapabilityGrant still describe environment/authority, not competence.

The authenticated pre-execution revision, ordinary successor and successor
revision compilers read explicitly selected whole notes and freeze the derived
judgment at their server-owned packet time. Project direction is a separate
user-declaration note, never inferred from the current task objective. Its purpose
can include an exploratory interest or open question. A task edit leaves that
direction intact; omitting it leaves the direction unknown. Semantic acceptance
and goal changes retain their existing owners. Input interpretations and returned
reports do not rewrite their underlying evidence.

The small native input profile uses the existing source-note comparison, preview
and authenticated save paths. Each note's source locator, observation time,
provenance and complete text retain their normal meaning and bounds. To opt in,
select one JSON note per role with `profile: "augnes.retry-inspection-input.v0.1"`:

| Role | Additional fields and meaning |
|---|---|
| `direction` | `purpose` (up to 400 characters), `priority` (`reduce_work` or `learn_inspection`); requires `user_declaration` provenance. This is selected working direction, not semantic acceptance. |
| `workflow` | `attempt`, `verification`, `repair` (integer costs 0–1,000,000), `direct_success`, `stationary` (true/false/null), `unit`, `valid_until`, `support_refs`. |
| `inspection` | `cost` (same unit/bound), `success`, `available` (true/false/null), `preparation`, `valid_until`, `support_refs`. |

A probability is `{ "numerator": 3, "denominator": 4 }` or `null` for unknown;
denominators are 1–10,000 and numerators 0–denominator. Horizons are ISO timestamps.
Each support list contains up to four exact fingerprints of other selected notes;
all declared dependencies must remain present at the cutoff. These references
prove selected content identity, not external truth or independent corroboration.
Conflicting role notes, malformed inputs, future observations, missing dependencies
and expired premises cannot silently select a preferred method. Keep the earlier
version in its original packet rather than treating two competing versions as
one current input. Ordinary free-text notes continue to work without this profile.

The rule applies only to a stationary retry workflow until one completion:
attempt and mandatory verification, then repair on failure; optional inspection
and its preparation cost recur before each attempt. It uses exact integer/rational
renewal counting, `(attempt + verification + inspection + (1-p)*repair)/p`.
This simpler closed form suffices for this family; it does not wrap or broaden
#1376's separate exact linear solver. Success rates are supplied assumptions or
attributed estimates, never learned from completion labels. Zero success is
non-completing, not zero work or a finite comparison. Missing observations remain
unknown. Nonstationarity withdraws this cost judgment without requiring a new
theory. Independent surviving baseline support remains visible when an inspection
premise is unavailable. One-off setup, waiting opportunity cost and unmeasured
performance remain limitations, not invented numerical benefits.

For `reduce_work`, completion feasibility precedes a finite cost comparison:
choose the supported completing option when the other is known non-completing.
Do not assign non-completion a finite or infinite work value. When neither option
completes, withdraw both completion recommendations; when an unknown estimate can
affect the choice, request a bounded observation. Among completing options, retain
direct work unless inspection is strictly cheaper. Only a relevant inspection
choice makes unavailable resources a preparation action or unknown availability
an observation action. A dominated alternative's resource limitation remains
visible without displacing direct work. `learn_inspection` deliberately prioritizes
a bounded inspection observation, with its resource prerequisites, even when the
cost comparison favors direct work; it does not establish a completion forecast.

The frozen projection includes direction/source identity, baseline and alternative,
why now, preparation or targeted observation, horizon, uncertainty and revision
conditions. Repeated unchanged conditions retain the judgment identity; priorities
can change selection without changing the factual inputs or earlier snapshots.
Native task-start GuideBrief presents this source-bound result and checks its
horizon at admission; it performs no inference, write or execution. The exact
packet is delivered separately. A recommendation does not waive mandatory checks,
authorize a retry of failed deciding verification or grant execution permission.

The normal receipt binds the delivered packet. Result-to-successor preparation
offers its bounded host report with the original judgment/packet/cutoff reference,
explicitly distinguishing our work's consequences from external observations.
Whole-note overflow remains unavailable, never clipped. Explicit source selection
can carry that result into a later input's dependencies; the next ordinary writer
recomputes the affected judgment. This first slice needs authored input updates,
not automatic empirical rate estimation. There is no extra confirmation for the
derived interpretation beyond the existing source/task save and execution gates.
Original packets remain immutable. New writers use v0.2's corrected selection rule;
historical reconstruction dispatches on the recorded outlook version, retaining
v0.1's original judgments and identities, including its earlier selection errors.
An ordinary new preparation or revision can produce a corrected judgment; reading
or replaying an unchanged saved packet does not upgrade it. A packet without the
outlook marker retains its prior projection. Mixed, unknown or substituted versions
cannot silently pass reconstruction. Older compilers cannot reconstruct the new
projection and must not silently treat it as an older preparation.

The explicit ordinary Companion
[method-outlook read](../CODEX_CURRENT_CONTINUITY_V0_1.md#explicit-frozen-method-outlook-read)
delivers this same frozen judgment without a managed run or raw packet access.
Its fresh Resume binding and dedicated read snapshot preserve exact current work;
separate read-time applicability uses the horizon and effective packet-direction
owners. Expired, direction-historical or stale work requires reconsideration even
when the stored judgment remains valid. Existing default reader DTOs are unchanged.
External executor observations and deliberately revised interpretations use the
existing ordinary revision writer, not receipt-backed outcome authority. The next
packet retains the old history and recomputes through this producer; there is no
new calculator, empirical rate learner, direction decision or execution grant.

WorkExpectation below remains an operator-authored prediction about one exact
criterion/attempt. This broader conditional outlook neither creates nor updates
one, changes its chronology, or claims match/mismatch from a missing outcome.

#### Effective project direction and bounded decision roles (#1382)

`project_direction.v0.1` is additive project planning state, not a new accepted
Core goal or a Personal Perspective inference. The
[shared direction owner](../../lib/vnext/runtime/project-direction.ts) appends
immutable, content-bound decisions with scope, chronology, prior revision,
principal, reason and optional delegation. Existing creation attribution remains
unknown rather than being backfilled. A newly authorized agent creation records
its actual logical role separately from direction and execution authority. Its
immutable genesis also records the issued grant/slot, created project and time,
and qualified creation root/physical identity. Later decisions preserve this
attribution. Recovery checks it against the immutable grant and project creation,
including single consumption of each slot, without consulting a mutable current
root binding. Canonical root rebind remains independently owned and cannot free
a slot. Pre-correction draft agent genesis without this proof remains byte-preserved
and readable through the direct historical direction reader. This is not supported
application-startup compatibility: database inspection, normal startup and recovery
run canonical history validation. They publicly refuse with
`database_canonical_invariant_failed`; `project_direction_creation_attribution_missing`
is the internal direction-validation error, not the public diagnostic. One such
genesis refuses the whole database, including otherwise valid human-directed and
no-direction projects in that database. Those ordinary histories retain their
startup/recovery path in a database without this unsupported legacy agent history.
No historical authorization is invented from its present path or bypassed to start
the application. The bounded retained-data observation belongs to
[the implementation status](./03_AUGNES_VNEXT_TRANSITION_ROADMAP.md).

One effective working direction exists per project. A short outcome or open
question is sufficient. Accepted Core goals keep their existing review/Transition
owners; working direction does not overwrite or resolve a conflict with them.
Readers explicitly say that this relationship needs separate review. A task edit
does not edit direction. A new packet's sidecar records the exact authenticated
direction projection actually selected by the packet, including an older revision
when retained as history. An agenda must refer to that same projection. The
reader classifies this consumed basis as current, historical, or unconfigured;
stamping a sidecar cannot establish reconsideration. Existing packets, selected notes, forecasts,
receipts and factual support remain byte-preserved. No-direction work remains
eligible under its existing rules. Pending work under a superseded, paused or
unavailable direction/delegation needs reconsideration before admission. A claimed
run retains its original basis and existing reconciliation/cancellation rules.
Successors and task revisions that retain an old direction/agenda remain
historical and cannot enter new ordinary or preparation execution. Current
GuideBrief/Start guidance requests reconsideration rather than recommending the
old agenda. Explicit preparation replaces the selected direction and agenda and
rechecks its expected revision in the packet-creation transaction. The ordinary
successor preview carries an expected direction reference that the authenticated
writer rechecks atomically. Earlier sidecars remain intact but confer no exemption
from the consumed-source check. Retained observations can still support a method
after explicit reconsideration; an old receipt is not completion of a new agenda.

The existing project UI and `GET/POST /api/vnext/operator/project-direction`
share the authenticated local session and action-nonce mutation owner. This proves
possession of the bounded local credential, not external human identity. Direction
editing is restricted to the designated human principal. `authorize_agent` issues
one local, random bearer capability for a provider-neutral `role:…` principal,
with up to four explicitly allowed direction contents, up to two exact physical
local creation roots, a maximum twenty aggregate mutations and at most one hour.
The normal UI initially offers eight mutations and one creation slot. An optional
parent delegation records its exact revision, why separation is needed, intended
contribution and question/result to return. An independent agent project needs no
parent. Neither creation nor direction conveys execution/resources or external
effects. Creating on an existing human project's behalf cannot acquire its north
star: existing-root creation and principal changes are refused.
Proposal review exposes all proposed content. Acceptance resets purpose, criteria
and constraints from the canonical response. A refreshed prop or explicit refresh
updates a clean editor; a dirty editor retains its original revision and values,
discloses a conflict and requires explicit discard/load before another save.

`GET/POST /api/vnext/agent/project-direction` is the supported local shared agent
interface. It requires that bearer capability, refuses human-session cookie
substitution, and checks loopback/request boundaries. GET takes `project_id` and
returns the validated direction/history and next sequence. POST takes `sequence`,
`project_id` (null only for creation), and `operation`: `create_project` with a
policy slot/content/reason; `decide` with exact prior reference/content/reason/status;
`propose`; or source-bound `return_result`/`return_proposal`. Input shapes are
strictly owned by the linked implementation, not caller actor labels. Sequence
consumption, current revision and mutation budget share one immediate transaction.
An agent can revise or pause its own project within policy without another human
confirmation. Outside-policy content stays a proposal. Returned child receipts
must exist in that child's scope; returned proposals are explicitly not findings.
Neither becomes a parent decision or accepted fact automatically.

The ordinary project direction budget covers the first 512 immutable records.
The complete store admits up to 1,024 records and reserves a row for the
issuer's first withdrawal of each outstanding grant (#1448). Within the
unreserved space, a human owner may explicitly record the next working decision
or select a continued decision as a task's basis. Agent permissions and ordinary
grant issuance or renewal keep their existing limits.

A continued decision retains its project, principal and predecessor. Its
`prior_history_ref` is the SHA-256 of the UTF-8 domain
`augnes.direction-history.v1`, one zero byte, and all preceding fixed-width
`sha256:…` record references in ascending project insertion order. Its time
must follow every record in that prefix. An adopted proposal must precede it
in the same project and match both the prior decision and proposed content.
Readers check the whole stored history, the reserved withdrawal capacity and
all continuation fingerprints before projecting any time cutoff. A task's
earlier basis is available for reconsideration until the task explicitly
selects a new one. Older readers refuse a continued history. The SQLite schema
and all preexisting record formats and references are preserved.

Bearer mutations observe trusted current time after acquiring their immediate
transaction and recheck authority there. Earlier prepared/authenticated requests
cannot retain a pre-revocation cutoff; already committed effects are not erased.
Human readback exposes the actual revocation, separate from inactive/expired
status. A committed withdrawal whose response read fails is explicitly reported
as committed with unavailable readback, not rolled back; a fresh authorized read
resolves an uncertain acknowledgement. See the detailed
[accounting and recovery contract](../DATABASE_ACCESS_LIFECYCLE.md#accumulated-native-history-refusal-and-preservation-1439).

Direction projection, packet interpretation, parent traversal and direction-history
recovery reuse validated rows only inside their synchronous read invocation and
SQLite snapshot. They retain caller-owned transactions and otherwise open a read
transaction; human and agent GET authenticate and read in the same transaction.
Complete row and overflow checks still precede historical filtering, while
decision-chain checks use the requested inclusive cutoff. The private reader
loads only histories required by the existing traversal and does not memoize its
visited set. It is discarded before returning: another read, including withdrawal
readback after commit, reads fresh state. No persisted checkpoint or cross-request
cache is introduced, and the existing history limits remain unchanged.

The issuer can also explicitly renew selected existing projects for
the same logical role. Renewal ends the old capability, retains history, specifies
current exact child/parent revisions and issues a new bounded credential; the
agent then decides the reconsidered revision through its own owner. Credentials
are returned once, kept out of durable records/logs, and stored only as hashes.
Recovery backups retain/validate history but erase credential hashes and suspend
access. Fresh explicit authorization is required after restore. Portable project
export currently refuses projects with direction state rather than dropping
history or exporting partial cross-project authority; full recovery backup is the
supported preservation path for this initial local slice. Legacy portable exports
remain unchanged. No installed daemon, shared memory, general IAM, automatic
project proliferation or reuse registry is added. Web Planning branches remain
host-owned planning data; they are not delegated subprojects.

The UI's optional source-inspection preparation accepts ordinary top-level file
names and literal checks, computes bounded source identities, and calls the normal
work revision writer. A direction projection records its real human/agent
provenance; admission reconstructs it against the effective durable owner. Historical
selected user-declaration direction notes retain their meaning for projects without
configured direction. Authenticated authorization/arming remains the separate
#1381 path below, now resolving either the existing pilot session or Companion
review session for the exact project. The project UI
explicitly offers “Authorize and inspect”: after grant and arm, authenticated
`run_inspection` borrows the existing foreground host for at most fifteen seconds
and always settles its owned service. The worker retains its ten-second budget.
Arming alone does not run anything, and interrupted/uncertain execution is never
automatically retried. No internal reference or command is typed by the user. This supported case consumes a general freeform purpose without
claiming general goal optimization. Future decisions/results cannot affect an
earlier judgment or its evidence; a direction-only change preserves support and
method conditions. GuideBrief and Start projections expose the same reconsideration
boundary without acquiring mutation or execution rights.

#### Stateless bounded source review (#1384)

The opt-in `stateless_source_review.v0.1` product profile composes existing
ordinary work revision, immutable capability grants, Planner Gateway, autonomy
ledger, bounded local reading and structured RunReceipt admission. It is distinct
from the zero-model prospective inspection profile and P4.6 research permission.
The project surface prepares a question and one or two exact UTF-8 file ranges
as a selected whole note on ordinary null-grant work. Preparation binds full-file
hashes and selected line ranges, preserving the task and other selected sources.
Every reader or mutation request binds the displayed project ID to the immutable
session scope; selection or a stale cookie cannot retarget it.
Only the local authenticated authorization route can issue the separate
`stateless_source_review_grant.v0.1` Core capability record and one ledger run.
No recommendation, selected note, working direction or research budget grants
execution authority.

Both stateless judgments can consume the explicitly selected ordinary whole notes
through `stateless_selected_work_notes.v0.1`. This bounded projection retains each
note's identity/fingerprint, source locator, observation time, provenance, label,
complete text and any reviewed-outcome source binding. It excludes the separately
bound question/inventory note, unselected history and unselected predecessor
reports. Notes are attributed context, not instructions, established facts,
accepted state or execution authority. Their delivery does not establish their
truth or a model's correct use of them.

Ordinary preparation/readback shows this exact projection without enabling
automation. The finite preview binds its fingerprint in `selected_notes_ref`,
alongside the existing packet/source/control/cost bindings. New authenticated
issuance requires that explicit current binding. Historical grants without it
remain readable and retain their original input projection, which omitted these
notes; they cannot silently gain transmission scope. No historical record is
rewritten. Each complete model input still obeys the existing 8,192-byte message
bound and 16,384-byte serialized-request cap. Overflow stops before the affected
dispatch, without truncation or omission; already observed earlier stages remain
saved. Preparation or preview does not promise that a future observation and
judgment will fit together within those unchanged limits.

One authorization covers choose → observe/non-use → conclude in a finite foreground
request, with no per-step copy or “next”. The closed first choices are
`read_selected_sources`, `no_action`, `defer`, and `stop`; the second choices are
`use_observation`, `decline_observation`, `defer`, and `stop`. First-stage stop ends
work immediately. Only the allowlisted read is executable. The supplied normalized
judgment and exact observation become this work's next input; they do not change
accepted state, direction, or another work item. A model's claimed use is recorded
separately from mechanical delivery and does not prove semantic validity.

The grant binds project, packet, source inventory, physical root, host, current
control revision, provider/model cost snapshot and an expiry of at most ten minutes.
The legacy ceilings are two model requests, 16,384 input bytes and 1,024 output tokens
per request, fifteen seconds per invocation, one read bundle of at most two regular
files / 65,536 bytes, 4,096 excerpt bytes, ten seconds per read, and forty-five
seconds per foreground host call. Local file deadlines are checked before and
after bounded synchronous file operations; they cannot forcibly interrupt a blocked
OS filesystem call. Local preparation, authorization and first-step
version checks each read at most 65,536 bytes separately; these are preparation
costs, not extra completed action bundles. No command execution, retry or provider
failover is available. Pricing rates and provenance are explicit operator inputs;
the Gateway checks the quote, route and per-call ceiling, while actual cost remains
unknown unless reported. Missing credentials or rates do not authorize fallback.

The explicitly configured OpenAI Planner route `gpt-6.1-sol` adds one bounded
alternative: `reasoning.effort=low`, `reasoning.mode=standard`, 4,096 total output
tokens per request (reasoning plus public output), sixty seconds per invocation
and 150 seconds per attempt from its first persisted claim, including restart.
It stays within the existing shared Gateway/capability ceilings. The public
judgment rationale remains limited to 1,200 UTF-8 bytes; source, input, action,
call-count and no-retry limits do not increase. A provider may exhaust that token
allowance before producing any public answer. This is a finite trial profile,
not a guarantee of completion or a model-adequacy finding.

The ordinary preview displays and binds this exact configuration and limits.
Its versioned descriptor fingerprint is part of the existing model reference,
cost authority and immutable grant, and the serializer binds it in its route
fingerprint. The public non-invocable Gateway contract owns descriptor validation;
product callers neither import the private OpenAI adapter boundary nor acquire
its session. Provider serialization remains adapter-owned. Changing effort, mode,
route or limits requires fresh authority.
Historical grants remain readable with their original limits/projection; an old
unbound model reference cannot authorize the new configured route. Other model
routes retain their prior behavior. There is no model registry, automatic
fallback or implicit follow-on allowance. Responses use `store:false`, no
previous-response chain and no explicit service tier.

For a returned incomplete Planner response, retain only allowlisted status,
incomplete reason, public-output-presence and bounded request/schema attribution
through the existing diagnostic/ledger/review path. Preserve reported usage when
valid, including an optional `reasoning_tokens` count no greater than reported
output tokens. Hidden reasoning and raw provider bodies are never retained. An
incomplete `max_output_tokens` result is `returned_incomplete`, a resource-limit
failure rather than a task judgment; it has no successful RunReceipt and cannot
retry. Content filtering and unknown reasons stay distinct. Failure-receipt
usage/cost semantics remain unchanged; reported incomplete/over-budget counts
are separate evidence, not measured cost or successful execution. Missing legacy
counts/diagnostics remain unavailable. These Gateway failures do not gain the
host-rejected terminal-authorship exception below.

Existing ledger steps own unissued, claimed/outcome-unknown, stored-result, and
second-judgment attribution. Every claim commits before dispatch. Permission,
current direction/source, scope, remaining stage budget and generation are checked
at admission and immediately before model egress. A claimed step cannot be replayed.
After a stored observation, a fresh process can construct the next request from
SQLite and its registered project alone, even if the original file is unavailable.
It consumes historical exact bytes with their time, digest and availability. No
provider thread, previous-response chain, Codex process, hidden transcript or
private controller memory is needed. A returned result commits before receipt
projection. Cancellation stops new stages but retains already returned results;
timeout or transport loss after dispatch retains unknown cost/effect. A stale
controller cannot settle another generation; its returned receipt can be retained
as a quarantined ledger event without resolving the outstanding claim.

The ordinary review preview can explicitly request `pause_after_observation`.
This optional choice is part of the immutable finite grant; omission keeps the
uninterrupted foreground path. The observation (including justified non-use) and
paused state commit together before any conclude claim. Authenticated readback
exposes the exact saved boundary: run/revision, grant, packet, choose/result and
observation fingerprints and observation generation. This is saved local progress,
not provider settlement, cancellation or a new execution allowance.

An authenticated Continue consumes that exact boundary atomically, revalidates
current authority and the original attempt deadline, and issues a local controller
generation. Only that controller may claim conclude. A newer continuation fences
an older unclaimed controller; an active claim, cancellation, expired authority,
recovery suspension or reconciliation obligation cannot be relabelled as resumable.
Runtime shutdown and a fresh session do not renew the grant, reset the clock,
re-read completed material or replay a model call. The remaining request uses the
persisted observation and first public judgment. The original grant expiry and
total attempt clock include downtime. This supports explicit interruption exercises
without requiring a person to advance each stage of ordinary uninterrupted work.

#### Source-bound unfinished-work handoff

`source_bound_work_handoff.v0.1` is a bounded imported snapshot carried by an
existing TaskContextPacket selected entry, not a new Core record/table, project
restore image, run store or authority. An authenticated source reader exports an
explicit unexecuted ordinary successor and one linked completed stateless
observation. It validates current packet/selection/root, receipt/run lineage and
local unsettled/disposition/history owners. It transfers the task and criteria,
explicitly selected whole notes, actual saved excerpt bytes and digests, receipt
verification status, source identities, mandatory unknown/returned-attempt
provenance and recorded omission reasons. Full reports, hidden reasoning, sessions,
controller credentials and executable grants are not exported. Historical grant
and generation identifiers are attribution only. Expired historical dates remain
unchanged and confer no current authority.

The complete canonical snapshot is capped at 24,576 UTF-8 bytes, eight existing
bounded notes, two files and 4,096 excerpt bytes. Overflow, missing bytes, digest
mismatch, foreign note/evidence scope or malformed required lineage refuses;
nothing is silently shortened. Its digest binds reviewed bytes, not source
authenticity: an imported or deliberately resealed document is not independently
attested by an unavailable source database. Receiving labels remain
`imported_unverified`; neither its self-declared source nor its prose establishes
accepted state. Original note identity/provenance remains in the immutable
snapshot; destination-selected notes acquire destination identities and imported
trust without changing their text. The destination locator binds the snapshot and
original entry; selected-note projection exposes its original source/provenance
only when the complete selected entry still matches the imported entry. Locally
edited notes retain their own attribution, even when their locator is unchanged.

The authenticated review UI uploads/reviews this material and previews ordinary
first-work authorship in a fresh selected project. The existing atomic writer
binds the exact task/snapshot, destination physical root, selection revision,
effective direction and local authenticated action. It creates a normal initial
packet with null grant and leaves automation unchanged. A conflicting/stale request
refuses; an exact duplicate can acknowledge only the unchanged immediate initial
work. No source DB or runtime is consulted by the receiver. An explicit bounded
read can compare current destination files with the transferred historical bytes;
absence/change cannot be reported as verified current material. Ordinary different-
task comparison/preview and revision carry the mandatory snapshot, while optional
notes follow existing explicit selection/omission rules. A new stateless run must
prepare current local material and obtain its own current control, finite preview
and grant. Its model inputs receive compact imported operational obligations plus
only the currently selected notes, not automatically the historical observation
or report. Existing input/output/cost limits still refuse overflow before dispatch.

This first consumer supports one completed stateless observation and ordinary
unexecuted successor, without effective source direction, accepted semantic state,
reviewed-outcome pairs or nested handoffs. Those require separate contracts rather
than lossy export. Native execution remains refused for imported handoff packets.
Whole-project export retains the stateless-grant and direction refusals and also
refuses these imported packets. Recovery validates the existing packet lineage;
its stateless execution suspension is unchanged. This is explicit new authorship
with historical context, not restoration of execution eligibility, external-effect
settlement or a claim of cross-device/cloud qualification.

Project unsettled-run guards remain conservative by default, excluding only this
run when admitting its own next step through the shared ledger owner. Terminal
status alone is not
settlement: malformed metadata or a present reconciliation flag other than false
remains unresolved; the existing legacy omission allowance is unchanged.
Readback uses the authenticated project reader and normal structured result owner.
Completed reviews persist explicit reconciliation completion and the existing
registered-root and separate physical-root bindings. Their results can enter the
ordinary result preparation, explicit source selection, preview and authenticated
successor writer as imported, unverified context. The successor is a new null-grant
packet; the preceding grant supplies no permission for it. Existing historical
records lacking these bindings are not repaired or given inferred attribution.
Gateway refusal after a normalized response retains a bounded received-result
observation and reported usage in the ledger alongside the failure receipt. This
distinguishes returned-invalid from pre-egress refusal and dispatched-unknown;
the v0.2 failure receipt and its unavailable-cost semantics are unchanged. No
classification grants retry or semantic acceptance.

After Gateway success, host rejection retains the normalized public Planner
recommendations separately from an applied step judgment. The existing failed
step or quarantined ledger event owns `stateless_model_failure.v0.1`: an
allowlisted code, actual layer/stage, bounded predicate facts, and exact
project/run/step/invocation/generation, packet/grant, input, review, selected-note,
observation and receipt fingerprints. Host rationale, choice, cardinality,
source-anchor and observation-availability checks remain enforced. Gateway
refusal, unknown dispatch, host validation, result persistence, receipt projection
and generation/disposition fencing are distinct. A receipt-projection failure
keeps the already committed steps; a failed result commit retains returned
evidence as unapplied. Neither manufactures a completed RunReceipt or permits
continuation/retry. If storage itself cannot persist failure evidence, the
original claim remains unreplayed; retention cannot promise database availability.

The public projection retains only planner identity and the normalized title,
rationale, closed choice, priority and source anchors, at most five recommendations
and 8,192 canonical UTF-8 bytes. Larger complete public content is explicitly
omitted with its byte/count/fingerprint metadata; no shortened text is presented
as complete. The entire evidence record is bounded to 16,384 canonical UTF-8
bytes with bounded local identity fields; inability to retain it is marked
unavailable. Raw provider payloads, exception messages/stacks, prompts, credentials,
hidden reasoning and transcripts are excluded. This changes neither provider
transmission authority nor existing call/input/output/cost limits.

The ordinary authenticated saved-review reader and UI expose these records as
non-authoritative evidence, including quarantined late public results under the
original attempt. Fencing still prevents application, stage advancement or effects
on replacement work. Invalid or missing legacy evidence remains unavailable;
historical receipts and omitted responses are never reconstructed. A terminal
review without a RunReceipt cannot use completed-result successor preparation or
unknown-outcome disposition, and its admission still prevents pre-execution
revision.

`stateless_returned_attempt_successor.v0.1` provides separate explicit authorship
for a stopped bounded source-review run with one failed model
step, a completed/live-success Gateway receipt, no running
step or RunReceipt, and valid same-project packet, finite grant, invocation,
generation and failure-history bindings. The host-rejection path requires
`returned_invalid` and new records identifying host validation; legacy records
may lack public failure evidence. A legacy generic
label proves neither semantic invalidity nor the exact failing predicate; a
persistence failure remains possible. The new packet carries that unavailability,
never reconstructed diagnostics.

#1408 also admits `result_persistence_failed_no_retry` / `returned_unapplied`
at either model judgment, only with the exact dispatch claim and available,
consistent `result_persistence` / `result_persistence_failed` evidence. The
result publication must not have committed; its failed claim and stopped status
are committed together, with no applied judgment, committed result, completion
event or outstanding running claim. The existing terminal/generation fences
prevent another controller from publishing or replaying it. Missing classification
cannot borrow legacy host-rejection compatibility. Bounded public content may
remain unavailable, and is never selected automatically. Authorship neither
commits the missing judgment nor repairs receipts or settles provider effects.
Receipt-projection failure, Gateway rejection, unknown dispatch, active work and other
profiles remain outside this contract.

Historical receipt verification derives invocation lineage from the validated
original grant, including its original limits, scope, control revision and dates.
It uses the same derivation as execution, so eligible first- and final-judgment
returned failures retain both mini and configured Sol compatibility. Current route
settings and elapsed expiry do not replace that authority or renew permission;
exact grant, receipt and cost-authority checks remain required. Supported older
grants keep their original optional-field omissions and evidence availability.

Terminal preparation inspection returns a discriminated read result through the
authenticated saved-review route: `available` carries the validated preparation;
`not_applicable` requires positive validation of completed-result work;
`blocked` identifies a known prerequisite or unavailable required record; and
`failed` means eligibility could not be established by reading or validation.
Missing grants, packets or receipts differ from present-but-mismatched history.
Neither a caught exception nor missing evidence establishes inapplicability.
Known validation refusals remain distinct from unexpected exceptions. Failures
carry an opaque diagnostic reference correlated with a bounded, fixed-shape
observation in the existing supervisor-owned child stderr stream; exception
messages, SQL, paths, credentials and stacks are excluded. That stream is a
local diagnostic aid with bounded retention, not a durable evidence record.

The same inspection owner reads checkpoint authority and the recorded completion
receipt. The saved-review host reuses those validated values, without an
independent checkpoint-grant read before classification or a second receipt read
afterward. The existing disposition owner retains its separate admission reads. Additive
`history_reads` status distinguishes an available checkpoint/receipt, validated
checkpoint inapplicability or no recorded receipt, and an unavailable inspection.
A null field paired with `unavailable` never establishes absence; it supplies no
checkpoint continuation ticket. A receipt is exposed only after validation of
its run and packet bindings. A preparation-related read failure stays within its
review projection, so other readable reviews remain available in the same GET.
Authentication, base-run project validation and all writers retain their owners.

`available` describes historical inspection, not permission to act. Restored
preparation retains its recovery-suspended flag and readable evidence while
comparison, preview, authorship and execution remain refused. Read-again guidance
only repeats inspection; it never repairs history, retries a provider, renews a
grant or saves work. A temporary unavailable/failed inspection retains the
project/predecessor-bound draft, disables its preparation actions and invalidates
pending comparisons/previews. Recovery requires fresh explicit comparison and
preview before the separately authorized writer can save.

Authenticated saved review → source comparison → authorship preview → explicit
writer creates an immutable new work/packet with a null grant. The preview binds
the entire historical run snapshot, failed step/generation/revision, packet/grant/
receipt fingerprints, current active selection revision, physical root, effective
selected direction, task definition and newly read source digests. The atomic
writer revalidates these bindings, persists the packet and its direction binding,
and verifies lineage/currentness together. An exact duplicate can acknowledge only
the unchanged immediate, unadmitted result. Conflicting or stale requests leave no
partial packet/binding. Expired predecessor dates remain historical; the new work
receives the ordinary later-packet lifetime. No automation, route lookup, provider
credential, grant, run or provider request is needed for authorship.

Mandatory operational lineage contains bounded predecessor identities and evidence
availability, separately from explicitly selected substantive notes. The compiler
retains all inherited unknown-effect obligations. Existing comparison/omission
rules govern optional notes; rejected answers are reviewable under the old run
and are never selected automatically. At most eight terminal predecessor bindings
and 12,000 canonical UTF-8 bytes are retained; authored material is limited to
48,000 bytes and existing packet/selected-source bounds still apply. Overflow
refuses without truncation. Both later stateless judgments receive the operational
warning/bindings, subject to unchanged message/request caps and fresh finite
data/spend authorization; unused historical allowance is not reused. Completed
result successors and their revisions preserve this mandatory lineage. Native
execution, shared unsettled admission, portability refusal and recovery suspension
remain conservative; restored history is readable but does not restore execution
or new-authorship eligibility. Historical runs, steps, receipts and grants are
unchanged by the new writer, with no successful RunReceipt manufactured.

Transport exceptions may retain a bounded diagnostic observation alongside the
unchanged failure receipt: fixed transport phase, allowlisted error name and
error/direct-cause codes, and the observed abort flag. Messages, stacks, headers,
credentials, URLs and request/response bodies are excluded. These local diagnostics
do not establish provider delivery, billing or outcome, settle an unknown claim,
or authorize replay. Historical failures without them remain unchanged.

The same authenticated review surface can explicitly **end further work** on an
unknown model request in this profile's choose or conclude stage. This records
`stateless_model_request_disposition.v0.1` in the existing ledger metadata and
events. It is a local work decision, not provider settlement, remote cancellation,
success, non-delivery or zero cost. It applies neither to an unknown local read
nor to native execution, commands or other effect classes. A valid historical
failure receipt needs no newer optional diagnostic observation. Missing evidence
is not backfilled. A new in-flight controller records its bounded model-request
claim immediately before transport; that local claim also does not prove delivery.

The writer authenticates the exact project and compares the historical run,
step generation, packet/grant/failure evidence and current run revision inside
one immediate transaction. Identical resubmission acknowledges the original
decision; a stale or competing binding refuses. Automation permission, grant
expiry, current source bytes/root availability and model-route availability are
not gates on ending work. It keeps the reconciliation obligation and original
claim evidence. The commit generation is fenced, with the original generation
retained explicitly; even an older generation-only result writer cannot complete
that abandoned claim. A late controller can retain a bounded invocation receipt
and reported usage under the original run, without applying a judgment, advancing
stages, settling uncertainty or affecting replacement work.

**Prepare linked work** is a separate explicit authenticated authoring action.
It creates a `stateless_source_review_replacement.v0.1` packet in the same project,
with a new question/current source versions, inherited success criteria/non-goals,
validated predecessor/disposition lineage and an attributed unresolved-effect
warning. It does not revise the issued packet, impersonate a completed result,
enable automation, create a run/grant or invoke a provider. It requires the exact
current predecessor; duplicate preparation can acknowledge only its identical
immediate replacement. At most eight unresolved predecessors are retained in this
bounded chain; exceeding the bound refuses without truncation.
The ordinary insertion creates the binding for the direction actually selected
by the new packet, then validates its currentness in the same transaction. A
changed or incorrectly selected direction rolls back both packet and binding.

Only this profile's linked authoring, finite admission, completed-result successor
writer and that successor's zero-model ordinary revision may use the disposition
exception. They read the shared conservative unsettled predicate and validate
every relevant disposition against authenticated historical
provenance, unchanged claim evidence and the packet's exact links. Missing,
malformed, unrelated or undisposed records still block; no arbitrary old run ID,
terminal status or reconciliation reset supplies admission. Generic/native paths
retain their prior refusal and cannot execute a packet carrying this uncertainty.
Fresh execution still requires current source/direction/root/control validation,
a new finite preview, explicit data/spend authorization and a distinct grant/run.
The predecessor's unknown cost is neither zero nor refunded allowance. A completed
replacement reaches ordinary result selection and null-grant successor authorship;
the unresolved predecessor warning remains separate from selectable result prose.
Subsequent question/file preparation preserves that mandatory entry and its exact
links through compilation, lineage reconstruction, fresh readback and recovery.
An admitted run on the current successor still prevents revision. Preparation
issues no grant; executing the revised packet requires a new preview and grant.

Recovery retains grants, results and unknown claims but
suspends this profile's execution eligibility. Portable project export refuses a
project containing its grants until unfinished-work transfer has its own supported
contract; it cannot silently drop the ledger or inherit authority. Existing
zero-model Core, prospective and Codex Start/Resume paths keep their contracts.

#### Prospective preparation and local re-entry (#1380)

The opt-in `augnes.prospective-input.v0.1` profile uses the existing selected
whole-note writer and source identity. One `agenda` refers to a separately selected
user-declared direction (or an exact authenticated direction projection under #1382); its interpretation remains a source-attributed candidate.
Up to two `method` notes retain conditional actions, context cues, essential
premises, support and conflict references. Explicit `observation` notes distinguish
not yet observed, observed, checked absent, conflicting and channel unavailable.
Unknown/future observation times cannot supply an earlier decision. Result
observations are cutoff-filtered before determining completion or adding evidence
references; adding only future results leaves the entire current judgment unchanged.
A separately available, attributed completion report can still prevent repetition.
The bounded
[input and judgment implementation](../../lib/vnext/prospective-agenda.ts) is the
field-level contract; ordinary notes and historical retry-inspection packets retain
their existing meanings. No model call or accepted Core fact is created by parsing.

Temporal meanings remain separate: `premise_until` bounds applicability;
`event_window` is a contingent earliest/latest range or unknown; `deadline` is a
declared commitment or unknown; `preparation_ms` is a supported minimum/maximum
duration or unknown; `not_before` is a controllable preparation prerequisite;
`recheck_at` and optional `event_key` specify reconsideration. The preparation
target is the declared deadline, otherwise the event window's earliest time,
otherwise the recheck time. Its start subtracts the maximum preparation duration
and respects `not_before`. Unknown duration defers scheduling. Passing a deadline
is recorded, never repaired by shifting it; an unstarted missed preparation is
deferred. A due check never proves event occurrence or absence. A contingent event
can remain unobserved forever. This is bounded eligibility, not an STNU solver or
a dynamic-controllability guarantee.

The same conditional rule explains past selection and projects the next action.
Observed context A → B → A can select a still-supported A method again without
overwriting it. A conflicting result survives context relabelling; a known broken
essential premise withdraws that method even without a replacement. Independent
support survives. Missing/noisy/unavailable information defers or requests a
discriminating observation. Incompatible actions are never numerically averaged.
The two-observation bundle is considered together without a one-observation utility
threshold. Descriptive preparation, waiting, execution and opportunity costs may
remain explicitly unknown. A declared exploratory interest may justify the bundle;
it does not supply calibrated probabilities, expected utility or causal validation.

`selected_source_inspection.v0.1` is one additional server-owned work profile in
the existing bounded automation cycle. It reads at most two explicitly selected
top-level UTF-8 project text/code files, at most 65,536 bytes in total, through the
admitted physical root. Paths, expected SHA-256 content versions and bounded literal
checks are selected inputs. Symlinks, hard links, hidden paths, directory traversal,
unsupported file types, overflow and unavailable channels refuse useful observation.
A version mismatch is a conflict; an inaccessible/missing expected file is channel
unavailable, not checked absence. Only inspection of the exact version can report
literal absence. No source contents, commands, network calls or models are produced
by this worker. The existing native result/receipt writer binds its bounded report
to the exact packet, work, root, grant and run.

Ordinary initial, revised and successor packets keep `capability_grant: null`.
With the existing project policy explicitly enabled, the authenticated local
`GET /api/vnext/operator/prospective-reentry?agenda_ref=<ref>&preview=authorization`
returns reviewable authorization material. Preview grants nothing. The operator
explicitly posts `{ "action": "authorize", "authorization": <preview> }` to the
same route. Normal loopback/same-origin/session admission and a transactionally
consumed action nonce bind this opt-in to the exact workspace/project, source
packet/fingerprint, agenda, inspection work profile, qualified host, registered
root, policy revision and expiry. Expiry cannot exceed one hour, the premise
lifetime or the packet lifetime. The fixed budget is one work item, one active run,
one attempt, ten seconds, two files/65,536 bytes, zero commands/models and no network.
The `prospective_inspection_authorization.v0.1` subtype uses the existing immutable
Core `capability_grant` store and exact readers; it never rewrites a source packet.

Next, authenticated `POST { "action": "arm", "agenda_ref": "sha256:...",
"authorization_ref": { "grant_id": "...", "grant_fingerprint": "sha256:..." } }`
queues that preparation and records its local eligibility. Arming rechecks the
current source and all authorization bindings; policy/root/source changes and
expiry invalidate admission. Legacy packets with an enforced embedded grant retain
their existing arm route. Null-grant work without explicit authorization still
refuses. `POST { "action": "cancel", "agenda_ref": "sha256:..." }` cancels eligibility;
authenticated GET with `agenda_ref` reads history. None of these HTTP actions starts
a host. A previously executed source task can supply context
for this distinct preparation; the original task is not retried. The immutable
work identity, one-attempt budget and agenda binding prevent repeating preparation.
The compiled execution packet has distinct `bounded_preparation` lineage. Its
reader reconstructs the exact packet from the authored source, queued work, explicit
authorization and final work-bound grant; it does not invent a semantic Transition
or require prior semantic-transition history. Continuity, native result attribution,
inspection and recovery recognize this lineage. Historical compiler markers and
existing packet bytes remain compatible. This prepared packet is executable only
through the authorized host wake, without expanding ordinary Start/Resume authority.

The explicit foreground host command is:

```sh
node --import tsx scripts/prospective-reentry-host.ts <agenda-ref> <duration-ms>
```

It uses the existing local operator configuration (`AUGNES_DB_PATH`, workspace,
project and operator IDs), qualifies the local macOS arm64 host and this zero-model
adapter, and runs for at most one hour. It installs nothing. One project/agenda/host
may be active in this database. The operational `vnext_prospective_reentry` table
retains packet/work bindings, due time, event references and bounded judgment
history; it is neither a Core record nor semantic truth. Wake checks reconstruct
current context and recheck source, project selection, control revision, grant,
premises, stop conditions and the single-attempt budget. SQLite admission atomically
claims eligibility, the existing final grant/packet/work and native run. Concurrent
or overdue delivery coalesces rather than producing catch-up work. A cancelled
agenda closes further admission; an already begun read-only attempt can settle once.
Its retained queued source is excluded from later eligibility selection. An
authenticated cancellation can also close a suspended restored agenda and release
its active slot; it never re-arms the agenda or retries its work.

The host observes durable receipt arrival and performs result re-entry without
another user “next”. Reopening the same database retains eligibility; an uncertain
claimed run requires reconciliation and is never automatically retried or resumed.
An unavailable channel closes further scheduled observation. Recovery backups keep
history but suspend all agenda eligibility; portable project export does not copy
this machine-local table or activate a host. Zero-model Core continuity/recovery
and the existing native Start/Resume contracts remain usable and unchanged.

The normal result-to-successor writer exposes the structured inspection report as
an attributed selected source. For this exact work profile only, a terminal
`needs_review` run with completed execution may supply a new explicitly authored
successor while its proposal stays pending. This does not claim verified task
success or accept the proposal. The bounded source packet becomes predecessor
lineage, not a competing current task. The successor's GuideBrief consumes the
selected observations and derives the revised, retained or withdrawn judgment;
its execution grant remains null. Original packets, source versions, dates,
judgments and receipts are preserved.

#### Optional pre-outcome expectation

`work_expectation_record.v0.1` adds one non-authoritative record kind to the
existing immutable, project-scoped Core ledger. Its three shapes are an
operator-authored `expectation`, a server-owned `attempt_binding`, and an
operator-attested `outcome_report`. Existing packets and expected/observed
previews cannot preserve prospective chronology without exposing the prediction
as task context. The separate record preserves that distinction; it is not an
Evidence acceptance, Claim, Decision, Transition or new authority principal.

The protected `/api/vnext/operator/work-expectations` route resolves the current
workspace/project, active selection, packet ID/fingerprint, criterion ID/text and
source snapshot from normal preparation/read owners. The author supplies only a
predicted satisfied/unsatisfied outcome, short reason and applicability
conditions. The server records operator/session provenance, time, information
cutoff, source-currentness limits and exposure. External knowledge and external
source currentness are unknown. Revision is an explicit append with a predecessor
ref and compare-and-set admission, never replacement. The scope is one criterion
on the first upcoming interactive attempt of an initial preparation, an ordinary
outcome-linked preparation, or their supported same-task revisions. Packet
changes retain the earlier record and require a newly authored expectation for
the exact changed packet, even when the criterion text is unchanged. History is
bounded to 32 versions per packet and 256 records per project; this does not add
a Start or review action requirement.

Prospective saves use the same immediate transaction, authenticated mutation and
managed-run-history/currentness owners as pre-start work revision. Start freezes
the exact latest eligible version inside its run-creation transaction, recording
the immutable binding ID/fingerprint in local run metadata. A save racing with or
following admitted execution refuses. Client timestamps cannot establish an
earlier commitment. The binding does not change the packet, worker-rendered
instructions, task criteria, verification plan, grant or execution admission.
Absent, invalid, unavailable or capacity-exhausted optional material neither
grants nor blocks an otherwise eligible Start. Canonical execution safety checks
remain binding. Prospective authoring reserves a slot for the attempt binding;
if another legitimate optional record consumes it, Start proceeds without one.
No expectation is automatically selected for worker or later context. The
operator can see it; the workflow is not blinded, and attention/copying remain
unknown.

Initial-family bindings retain the chronology marker
`same_transaction_as_first_local_interactive_run` and its zero-project-history
meaning. Ordinary successors use the additive marker
`same_transaction_as_first_local_interactive_ordinary_preparation_attempt.v0.1`.
Its reader validates the immutable ordinary preparation family and genuine
result anchor; its Start binder also requires the exact fresh current tip,
active project, physical root, complete conflict checks and no admission or
binding for that family. Settled predecessor runs and their separate forecasts
do not consume the successor's first attempt. A final valid revision may receive
an expectation after the packet revision budget is exhausted; this does not
permit another packet revision or enlarge expectation budgets. Older scoped
successor, revalidation, operational continuation and automated execution
profiles are not admitted by this extension. Retries do not acquire another
prospective binding. Normal restart rereads the existing immutable binding.

The fixed rule `exact_criterion_or_operator_report.v0.1` compares only the bound
attempt's exact result. A supported typed criterion plan retains its existing
CriterionAssessment outcome and observed/attested/mixed/insufficient basis;
reports cannot override it. An unplanned natural-language criterion needs an
explicit source-linked operator report. Overall completion and worker summaries
are not criterion proof. A conclusive comparison also requires an operator
attestation that the recorded applicability conditions held. Report corrections
append provenance-preserving versions tied to the same expectation, attempt and
receipt; they do not change the forecast, receipt, assessment or accepted state.

Run disposition, actual criterion outcome/basis, local comparison eligibility and
match/mismatch remain separate. Cancelled, blocked, failed, timed-out or unexecuted
windows receive no match/mismatch. Missing, skipped, conflicting or insufficient
evidence remains unknown; non-observation is not a failed prediction or successful
avoidance. A prediction of criterion failure may match while the requirement
remains unmet. Foreign packets, changed criteria and later retries cannot settle
the original expectation. Normal result review shows the original version,
history, uncertainty and exact packet/source navigation without creating an
obligation, warning campaign or automatic perspective update.

The existing ledger constraint upgrade, recovery validator and portable-project
record registry admit the additive kind. Historical records are unchanged.
Backup/restore retain the records and local run linkage; portable export/import
retain records and public author provenance while imported sessions remain
revoked. Imported timestamps/bindings alone never qualify as locally established
pre-execution chronology: comparison also needs the exact local run metadata
written during Start. No local run ledger is reconstructed by import. Older
readers that do not support the kind refuse the new material. Pins and generic
Inspector targets do not promote the record; the protected result consumer owns
its presentation. There is no new database, scheduler, model call, registry
service or approval workflow.

#### Explicit post-execution task authorship

The local `augnes.authored-successor-task.v0.1` compiler appends a new task
definition after an exact settled result. `defineAuthoredSuccessorTaskV01`
uses normal operator authentication and compare-and-set current packet,
latest receipt, active project selection, and original root bindings. It
creates a new work-definition identity and TaskContextPacket, not a new Core
record kind, Decision, Transition, execution window, or allowance. Failed
criterion verification does not invalidate completed execution evidence.
Authorship requires the actual settled local run. Recovery and portable readers
revalidate the retained receipt and authenticated authorship without rebuilding
a machine-local run or granting execution on a different root.

The additive local `augnes.authored-successor-revalidation.v0.1` request profile
also permits an exact latest **failed run / failed terminal receipt** when the
local ledger confirms terminal persistence and no reconciliation is required.
It does not broaden eligibility to other terminal statuses or import execution
authority from a portable receipt. Failure, verification, proposals and consumed
allowances remain unchanged. The legacy scoped request still requires completed
execution and a fresh predecessor, and still inherits its expiry. Ordinary
selected-context authorship follows the durable-work boundary below.

Explicit revalidation distinguishes historical task-envelope expiry from current
authorship admission. Normal current selection, accepted-state lineage, registered
physical root, and the predecessor's exact material roles/hashes and ordered
instruction hashes are rechecked at the authenticated action. Only packet expiry
may be historical; independent validation errors, supersession, changed inputs,
unresolved runs and stale context refuse. The request supplies a new finite
`expires_at`, later than the action and no later than the existing eight-hour
later-packet limit or the authorizing session's expiry. No read, handoff or
execution renews it. The new packet binds this profile and authenticated request;
historical timestamps, input cutoff and fingerprints are retained. Compatible
readers reconstruct that provenance, while older strict request readers refuse
the new material. There is no schema migration or automatic recovery grant.

Accepted context retains its original Transition lineage; the latest settled
result remains evidence and its proposal remains unreviewed. Current goal,
criteria/check identifiers and stop conditions come from the explicit authored
definition. Prior task instructions remain historical references, not current
commands. The normal semantic compiler still preserves the task while updating
context; accepted-state prose never implicitly authors another task.

This bounded read-only profile declares exact task-data and historical-material
paths/hashes plus approved host-instruction hashes. Only task data enters its
snapshot. Source inventory/currentness still covers retained historical files.
Normal request admission requires a genuine scope-bound adapter and checks the
declared roles before recording a run claim; the ordinary whole-root route
refuses this profile. Definition consistency is structural, not comprehensive
natural-language contradiction detection. The authored handoff requires exact
user review, and execution requires separate authority. A native-completed
result missing a required comparison check is not verified task completion.

#### Explicit outcome-linked working context

The additive `augnes.authored-successor-context.v0.1` profile connects normal
result review to ordinary next-work preparation through the same authenticated
authored-successor writer. It requires the exact latest completed local run and
receipt, exact current packet, server-verified target-project/direction binding
and physical root. Read, source comparison, preview and save retain that target
while another project is selected. Legacy requests retain their selection CAS. Failed or
unsettled runs, superseded context, independent validation errors, stale previews
and competing saves refuse. Historical envelope expiry alone may be crossed by
explicit durable authorship; the scoped revalidation profile remains separate.
Read, comparison and preview are zero-write. Explicit save appends one packet;
execution still requires its independent normal admission.
The ordinary save checks the complete project ledger for nonterminal or
unresolved runs inside its atomic transaction, returning only an existence
result. Retained terminal history alone imposes no run-count ceiling. Unknown
statuses, malformed metadata and invalid reconciliation flags refuse; legacy
terminal rows without a reconciliation flag remain supported. Scoped revalidation
uses this same complete conservative conflict predicate; its finite lifetime,
local-result, file/instruction inventory and execution restrictions remain.

The existing source-note editor carries only explicitly selected whole notes,
with original provenance, source time and unknown currentness. The result report
is an optional attributed source, not verified truth. A reviewer can preserve an
original interpretation alongside a correction, retention rationale or deferred
question with its conditions. The full receipt and predecessor stay immutable;
every omitted predecessor note has an explicit reason. Existing accepted-state
context retains its independent semantic lineage. Selection does not accept a
judgment, apply a Transition or create a grant. The existing fresh source reader
and native-host request consume the saved selection.

The private Companion result-work ingress (#1561) connects these same owners
to repository-bound read, compare, preview and explicit save. It resolves the
latest local result and exact project/work/root bindings server-side from the
Resume snapshot. Preparation and preview bindings identify material; they are
not authentication. The existing runtime channel and Companion admission owner
record actual Companion authorship in the same transaction as the canonical
successor append. The Browser wrapper retains its separate authentication.
Protected source locators remain projected through the existing disclosure owner.
An uncertain save is reconciled by explicit Resume and definition/source readback;
this path adds no replay acknowledgement, automatic retry or persistence ledger.

This profile uses the normal task definition with no scoped file inventory or
approved-instruction hashes. The older authored read-only profile still requires
its exact scoped adapter and inventory; it cannot fall through to whole-root
execution. Older readers refuse the new request/definition. No Core kind, store,
migration, model call, remote transport or automatic selection is added.

##### HTTP packet-budget diagnostics and explicit repair

`POST /api/vnext/operator/project-continuity` keeps its existing strict request
and response shapes by default. An authenticated caller may add the outer field
`"include_packet_budget_diagnostics": true` to `preview_result_work` or
`prepare_result_work`. This field is not part of the inner authored request,
saved definition, packet, fingerprint or receipt. Other values or actions refuse
as invalid fields; successful responses are unchanged.

For an applicable compiler budget refusal, the existing HTTP 409 and
`successor_task_packet_max_characters_exceeded` or
`successor_task_packet_max_estimated_tokens_exceeded` code remain. The opt-in
response additionally contains `packet_budget` with `budget`, `unit`, `observed`,
`limit` and `overage` (`observed - limit`). `max_characters` measures UTF-16 code
units of the compiler's canonical serialized complete packet, not visible
characters or UTF-8 bytes. `max_estimated_tokens` reports the compiler's existing
estimate, not a provider tokenizer count. It uses the canonical packet before
the final packet ID/fingerprint, with the estimate field null, divided by four
UTF-16 code units and rounded up. Character admission is checked first; a
reported failure does not establish that another constraint passed. A null input
cap is not zero: the builder retains its existing default-cap normalization.
Diagnostics report only the applicable measured failure. No rejected packet or source text is
returned. Authentication, authority, binding, stale-state and invalid-input
refusals expose no budget diagnostic; unexpected exceptions remain sanitized.

Preview compiles the complete prospective packet with the same canonical root
representation as save and performs no write. Save still rechecks current state,
authority, physical root and the complete ledger in its atomic transaction.
Preview cannot promise acceptance after a state change.

After refusal, retain the original draft and full plan file unchanged. An author
may explicitly propose a different representation: a compact goal, required
checks and non-goals; retained validation, rollback, correction history and
unresolved conditions; and an attributed selected note containing a scoped file
reference and digest for the complete plan. Record what changed and any deliberate
deselection. The overage is not an instruction to delete that many visible
characters: repeated and escaped material affects complete-packet size. Nothing
automatically truncates, summarizes, deselects, retries, saves or executes.

Use the ordinary `read_result_work_preparation` → `compare_result_work_sources`
→ `preview_result_work` → explicit `prepare_result_work` sequence for the new
candidate. Freshly GET project continuity and compare the exact saved definition,
selected sources, packet identity and artifact reference. A subsequent consumer
must actually read the referenced file and check its digest before claiming full
artifact use; a locator alone proves neither retrieval nor preservation. File
availability and interpretation remain separate obligations. This workflow adds
no artifact store, portable storage guarantee, execution authority or semantic
acceptance. The deterministic catalogue fixture demonstrates coordinator-authored
representation and scripted consumption only, not model understanding or general
lossless summarization.

#### Explicit reuse of a saved outcome review

The additive `augnes.reviewed-outcome-source.v0.1` provenance profile projects
the exact result reader's latest applicable operator report and its original
expectation into two coherent selected-source notes. The report version, time,
author, literal observation, outcome and applicability remain distinct from the
original requirement, forecast reason and conditions. Exact report/forecast,
packet, attempt and receipt identities remain attached. This is an attributed
historical snapshot, not a host claim, typed assessment, derived comparison,
verified truth or new prospective forecast. Unknown conditions stay unknown;
matching a prediction does not establish task success.

Both notes are unselected by default. Selection reuses the normal comparison,
preview and authenticated successor save. The writer validates literal content
and exact saved bindings; inside the existing immediate transaction it also
requires the selected report to remain latest. A correction racing with save
refuses atomically. Unselected optional report changes impose no new gate.
After save, reconstruction validates the exact historical records without a
latest-version check or a new local chronology claim. Later corrections neither
rewrite nor invalidate the selected snapshot. Eligible same-task revision can
remove it or explicitly reselect it from its original preparation snapshot.
Retained-source lookup matches either member and discloses the complete exact
historical group. Both notes are shown before explicit group selection; their
actual count and serialized bytes consume the existing limits. Result bounds
omit whole groups rather than splitting them. Selection checks the complete
combined context budget before adding the pair; comparison and save still
validate both exact retained references. A later report is not substituted.

Generated notes carry a distinct compatibility reference. Changing their text
cannot retain saved-report provenance; the editor offers an explicitly newly
authored note instead. Revision accepts generated entries only from its already
validated preparation family. Initial/scoped preparation is not broadened.
The native eight-entry, 2,000-character and 32,000-byte selection limits apply
to the complete grouping. Unavailable chronology, malformed optional material or
overflow produces an honest local disposition without clipping or preventing
otherwise eligible preparation without it. Manual attributed notes and the
separate host-report source remain available. Current-code restore/import keeps
literal historical identity without inventing local execution; older source
readers refuse the new provenance shape. No store, migration, Core kind, model
call, source auto-selection or semantic/execution authority is added.

#### Revising an unexecuted outcome-linked preparation

The additive `augnes.authored-successor-revision.v0.1` compatibility profile
extends the existing authenticated same-task revision writer to the exact
current ordinary outcome-linked preparation and its revision tip. A settled
historical predecessor does not prevent editing. Browser reopening and the
repository-bound revision/source readers use the same validated family. The
older initial preparation, different-task and scoped revalidation contracts
retain their existing eligibility boundaries. Optional expectations for this
ordinary family use the separately bounded pre-outcome expectation contract above.

Each save appends one immutable TaskContextPacket with the immediate prior
packet, original preparation, genuine predecessor receipt, source/root bindings
and authenticated revision request. Reconstruction follows one ordered tip;
branches, malformed lineage and ambiguous currentness refuse independently of
historical revision count. Historical reads remain valid after legitimate execution and restore,
without manufacturing a local run. A later ordinary successor binds the revised
tip's actual result through the existing result writer.

Revision preserves accepted-context lineage, mandatory checks and forbidden
actions, classification, return contract and context limits. Historical compiler
material also preserves its original inherited expiry. New ordinary revisions
use the durable-work boundary below. Only selected notes enter the revised
consumer; omitted originals
remain in immutable history. Retained-note lookup stays within this same-task
family and requires explicit reselection. Selection never verifies a report,
accepts an interpretation or erases its underlying observation.

The atomic save checks the complete project ledger for unresolved runs and
admission of any family packet, including terminal admission and conflicts
outside earlier listing windows. Later or undated project execution also
refuses conservatively. Settled historical and foreign-project run counts do
not impose a lifetime ceiling. Selection, physical root, fresh current packet,
source comparison and concurrent-save checks remain inside the save boundary.
An unchanged request or exact immediate replay appends no packet. Successful
saves add only the packet and normal session bookkeeping; refusals roll back
both. There is no grant, Decision, Transition, semantic acceptance, execution,
new Core kind, database, migration or automatic activation of historical work.

#### Cumulative native work history (#1395)

Initial preparation (including explicit different-task edges) and ordinary
outcome-linked revisions have no fixed 32-revision lifetime ceiling. The same
compiler fields, safe integer ordering, fingerprints and immutable envelopes
remain authoritative; no migration, counter reset, compaction or new Core kind
is involved. Current readers reconstruct mixed old and extended chains through
recovery and supported portable import. Older readers retain their historical
bounds and cannot be promised to use an extended chain; rollback preserves its
bytes but requires a current reader for continuation.

Required packet history uses the existing indexed 64-row keyset iterator inside
a synchronous read snapshot. A complete successor-edge index replaces the
256-row listing test. An incomplete page is never absence. Initial revision
history validates each Core row at its first applicable cutoff and checks run
absence through the final cutoff. Ordinary revision families are walked
iteratively; batch currentness and recovery readers reuse their validated family
within that read only. No cached authority or validation survives a mutation,
request, database or project boundary. Missing, malformed, cyclic, branched,
foreign or contradictory required ancestry fails closed.

Resource limits remain explicit and separate from the stored revision number:
current project reads retain their 4,096-record operation budget, packet history
also has a 16 MiB serialized payload budget, and preparation admission binds its
packet-ID set as one SQLite JSON parameter with a 1 MiB input budget. Exhaustion
means unavailable required evidence, never an empty history or an invalidated
historical packet. Retained-note search keeps its original 264-occurrence and
1,056,000-byte scan budgets, eight-result/20,000-byte response limits and exact
current-task scope; more empty preparation snapshots do not consume note bytes.
An incomplete note scan refuses rather than returning an apparent no-match.
Other context, request, expectation, delegated mutation, active-run and portable
package limits are unchanged. The separate operator review projection retains
its 128-record budgets for run receipts and context-use reviews. These are
bounded local reads, not unlimited-scale support or hosted Web Planning parity.

The human work editor and authenticated repository-agent writer share unchanged
selection, direction, physical-root, source comparison, exact replay and atomic
concurrency checks. Revision never renews a session, grant, deadline, controller,
automation or recovery credential. Historical finite packets and durable #1393
packets keep their compiler distinctions and unresolved obligations. The #1392
handoff/export scope is unchanged.

Retained-source Companion disclosure advertises the new packet traversal budget
with the unchanged note/result budgets. Its closed parser accepts that exact
policy and both historical policies for client-first refresh; arbitrary limits
still refuse. Older installed proxies need a refreshed artifact and fresh client
session before using the updated runtime. Source verification does not install
or activate that client; the bounded wire owner is the
[current-continuity contract](../CODEX_CURRENT_CONTINUITY_V0_1.md#explicit-retained-note-lookup-and-reselection).

#### Durable local authored work (#1393)

Initial work already has no automatic expiry. New ordinary result successors,
their same-task revisions, returned-attempt terminal authorship and linked work
after an explicit unknown-attempt disposition now author `expires_at: null` with
`capability_grant: null`. Their authenticated compiler material carries the
additive `augnes.durable-authored-work.v0.1` lifetime distinction. Reconstruction
without that distinction uses the historical compiler's exact inherited or
eight-hour lifetime, including already-null predecessors. Old timestamps, packet
bytes, fingerprints and session provenance are never rewritten. Older strict
readers refuse the new material; no schema or portable envelope migration occurs.

Reads and previews remain zero-write. An otherwise current finite ordinary
preparation can be saved through the existing revision writer, including an
unchanged definition, to append one durable revision. An exact settled result
can likewise author its next ordinary task after historical envelope expiry.
The separate scoped finite revalidation, execution/preparation profiles and
time-sensitive premises retain their own contracts.

For an unadmitted finite terminal/linked preparation, its existing writer can
append the same preparation with an exact `resumes_packet` reference. Its task,
selection, original failed/unknown attempt and unresolved obligations remain
bound; changed material, selection/root/direction, admission or recovery
suspension refuses. Only the immediate unchanged result can acknowledge replay.
The existing history and revision bounds are unchanged.
The source-review panel loads the saved preparation and offers **Resume saved
work**, using that writer's exact saved material without form reentry or a new
content-review ceremony. Reading this action does not append work. Authorization
review remains unavailable until the explicit resumption has succeeded.

The human revision editor and authenticated repository revision channel share
the ordinary revision owner. The agent reader reports an expired envelope as
stale, with Start blocked, while the validated authorship eligibility can permit
editing. Exact source, semantic lineage, physical root, selection, direction,
session/channel identity and concurrent-write checks remain independent. An
ordinary save does not renew a grant, attempt deadline, controller lease,
preparation ticket, cancellation, automation or authentication. Normal nonce
bookkeeping and a separately authenticated new session remain their existing
operations. Historical selected observations retain their own currentness.

Terminal and result authorship still use their existing operator routes; this
change adds no corresponding Companion tool or delegation. Portable and recovery
readers reconstruct supported ordinary history; stateless and imported-handoff
export refusals and stateless recovery suspension remain in force. The #1392
handoff scope, attribution and mandatory unknown effects are unchanged.

#### Trusted-local read-only input snapshots

An explicitly selected local host profile may execute independent copies of
approved input files. `trusted_local_read_snapshot.v0.1` distinguishes the
registered source root from the separately observed execution root. It does not
change canonical project identity, TaskContextPacket/GuideBrief lineage, cutoff,
expiry, or execution authority. Normal admission constructs the producing
request against the original source; a local binding joins that exact request,
source physical identity, approved relative paths/hashes, and the validated
execution inventory. Neither a worker nor an HTTP body can supply this binding.

The controller finishes exclusive regular-file copies, closes writers, and
verifies the staged inventory and hashes before granting worker access. Only
snapshot task-data paths are granted; source, held material and evidence are
not added. The native boundary must deny worker writes, escapes and delegated
tool/IPC paths to an out-of-scope writer. Filesystem mode bits are hygiene, not
proof of immutable backing. Snapshots remain owned until all consumers settle;
unsettled cleanup or a replaced execution root requires reconciliation instead
of deletion or mutable-source fallback.

This profile trusts the controller/lifecycle manager, reviewed runtime and OS.
Model output, task material, worker commands, subprocesses and accessible
services remain untrusted. Independent non-cooperating host writers, a
compromised controller/runtime/account/OS, OS-enforced immutable backing and
cold isolation are excluded. Those exclusions never permit a supported worker
path to disclose private data. Integrity checks detect observed corruption;
they cannot undo disclosure or establish immunity to transient hostile changes.

Results describe the approved input snapshot. Later source changes cannot
refresh it. Existing source-currentness checks remain; observed drift uses the
stop/refusal path and prevents completion as current-source evidence while
retaining valid frozen-input observations separately. A local receipt
observation retains the producing request/snapshot binding and the distinct
integrity/currentness disposition, using existing observation/reference fields.
No Core migration or provider-specific Core record is introduced. This opt-in
does not restrict repository-editing delegation, zero-model continuity,
ordinary native-only operation or other host integrations. Platform support
and study-specific file/tool/time limits belong to the implemented profile's
[execution card](../verification/P51_SCOPED_NATIVE_HOST_EXECUTION_CARD.md).

#### RepositoryExecutionAttachment and managed delegation v0.1

Repository identity, local root binding, node-local physical-root baseline,
Browser active selection, execution attachment, and managed-run binding are
independent meanings. `repository_execution_attachment.v0.1` immutably binds
the canonical workspace/project, node scope, baseline/root binding, current
TaskContextPacket and work semantics, project-scoped admission, bounded Git
worktree, managed-run absence, and freshness. Browser project ID and selection
revision are excluded.

The physical observation is a versioned platform union. Existing Darwin/Linux
records retain `native_host_physical_root_identity.v0.1` realpath/device/inode
semantics and serialization. The CDX2B3A Windows candidate uses
`physical_root_identity.windows.v0.1`: canonical final-target-path fingerprint,
volume serial identity, stable file ID, and supported filesystem family. Its
node scope binds installation identity, platform, x64 architecture, and the
physical-identity contract version. Machine-local POSIX or Windows identifiers
never become canonical project identity or portable truth.

The Windows owner obtains final target, volume serial, and file ID from one
opened directory target handle through a narrow reviewed Win32 helper, then
admits Windows 10 Pro 22H2 build 19045 or newer and Windows 11 build 22000 or
newer on x64 local fixed NTFS. It has no shell, network, runtime download,
elevation, or path-only fallback. The source-runtime owner has exact Windows 10
Pro 22H2 build 19045.6456 proof at checkpoint
`374a582b766a10616667633eb911d3df2d49b85e` and exact Windows 11 Home 25H2
build 26200.8875 proof at pre-integration checkpoint
`567c9bbbad5d35e6803ad740adfac1b881983912`, both x64 local fixed NTFS. A later
integrated head is not Windows 10 exact-head verified without a fresh run
there. Packaged Windows remains unsupported. Unsupported platforms and package modes remain fail-closed even
though the parser, schema, and attachment contracts have platform-neutral
coverage. Windows package support is not claimed.

CDX2B2B adds `repository_execution_envelope.v0.1` and the explicit
`repository_attachment` NativeHost run mode. One Browser-confirmed start grant
is bound to one prepared attachment, its complete expected database state, the
physical/worktree fingerprints, adapter/capability versions, timeout/budgets,
and envelope fingerprint. An immediate transaction validates and consumes the
grant, prepares and admits one existing NativeHost claim, changes the
attachment to `consumed` with its exact run ID, and creates one queued managed
run. These writes commit all or none. Post-commit physical/worktree observation
precedes the final database read, and NativeHost delivery repeats the gate
before invocation. Drift blocks the same run and never un-consumes the
attachment. Exact replay returns the same run and creates no duplicate
controller or effect.

The execution envelope pre-authorizes bounded reversible work inside the exact
verified macOS Git root or verified Windows 11 x64 source-runtime Git root on
local fixed NTFS: reads, file creation/edit, tracked deletion, local
repository checks/builds, Git inspection, and bounded local branch/commit work.
Arbitrary command network, dependency downloads, push/GitHub, external posting,
release/deploy/publish, injected Browser/Companion/provider/database/runtime
or OS credentials, outside-root secret material or writes, OS persistence,
destructive pre-existing untracked-data mutation, semantic
approval, Decision, Transition, accepted state, and work closure are not
pre-authorized. Existing run-operation approval, cancellation, result
normalization, RunReceipt, and proposal review owners remain authoritative and
separate from Start.

Repository read scope is path-based, not content-classified: a potentially
sensitive file already inside the exact root can be read as repository
material. The protocol therefore does not claim arbitrary in-repository secret
content is unreadable. It continues to omit Browser/Companion/provider/runtime
credentials from delegated inputs, block system and other outside-root secret
sources, minimize the child environment, refuse command-network egress, and
keep file contents and secret-detection results out of MCP projections.

Repository-delegation cancellation is a separate risk-reducing control. It
validates only the immutable consumed attachment/run binding and exact live
controller ownership, never current packet/work/root/baseline/worktree or
Browser selection. Queued cancellation atomically cancels the planned step and
run. An owned active or approval-waiting controller receives one signal.
Missing ownership projects paused/disconnected reconciliation and never
launches or resumes a worker. Exact terminal/cancelling replay performs no new
signal. Exact Start replay likewise uses the exact run projection for ordinary
state text; `worker_started` records only a worker newly started by that
specific request.

The managed-Start product boundary covers a verified local macOS filesystem
and the verified Windows 11 x64 source-runtime lane on local fixed NTFS. Linux
has no separate product filesystem/runtime proof in v0.1. Windows 10,
packaged Windows, non-Git, remote, network, virtual, unsupported, unavailable,
and ambiguous roots create no start decision consumption, attachment
consumption, or run. CDX2B3B changes only the Windows platform admission gate;
the attachment, envelope, run, explicit Resume, cancellation, result, and
semantic authority owners remain unchanged.
A durable nonterminal run without its exact live controller projects
disconnected/paused and is never automatically resumed in this phase.

CDX2B4A adds one private node-local
`repository_run_resume_checkpoint.v0.1` history owner. It does not redefine the
consumed attachment: that record remains the immutable start snapshot. A safe
checkpoint instead binds one exact declared-not-started boundary or one exact
terminal operation observation (`completed`, `failed`, or `cancelled`) to the
same run, step, controller generation, attachment, execution envelope,
provider resume binding, monotonic event/step/effect high-water marks, and a
fresh post-boundary physical-root and bounded-worktree observation. Raw command
text/output, provider bodies, environment, credentials, absolute paths,
transcripts, and unbounded file lists are excluded.

Admission follows terminal event persistence, physical-root observation,
bounded-worktree observation, then one immediate compare-and-swap transaction
and final consistency read. A later start, conflicting terminal, old
controller generation, high-water regression, approval ambiguity, or expected
state drift refuses the checkpoint. Event or result persistence remains
truthful if checkpoint persistence fails, but the run cannot become
resume-ready.

`repository_run_resume_eligibility.v0.1` is the single pure read projection for
`active_owned`, `terminal`, `approval_pending`, `resume_ready`,
`reconciliation_required`, `stale`, `unsupported`, or `unavailable`. It
compares the current repository with the latest safe checkpoint rather than
the consumed attachment, excludes Browser selection from binding material,
and exposes only bounded ordinary language plus all-false mutation authority.
CDX2B4A never calls `thread/resume`, creates a controller generation, or changes
the existing attachment-backed resume refusal. Historical interactive and
policy-triggered resume remain on their existing owner.

CDX2B4B adds `repository_managed_resume_preparation.v0.1` and one Browser-only
`resume_repository_managed_delegation` decision. Resume eligibility is not
Resume authority: only exact `resume_ready` material produces a request, and
the Start grant cannot be reused. Resume decision is not operation approval.
MCP may request the decision and submit its already issued exact grant, but it
cannot bootstrap the HttpOnly decision session or obtain/issue the Browser
challenge, nonce, cookie, or grant.

`repository_managed_resume_attempt.v0.1` is private machine-local history. One
immediate transaction consumes the exact grant, rechecks the selected run,
consumed attachment, latest checkpoint/high-water marks, packet/current work,
root/baseline, bounded worktree, execution envelope, adapter/capability,
provider binding, approval absence, and controller absence; preserves the run,
attachment, envelope, and provider thread; and advances the controller
generation exactly once. Same run does not mean new run.

The immutable attempt is distinct from the mutable
`repository_managed_resume_runtime_claim.v0.1`. A verified replacement
Companion runtime may transfer that claim with one immediate exact CAS only
while the attempt is `admitted_not_invoked`, the invocation marker is absent,
and every admission relation still matches. Transfer changes only the claim
revision and supervised runtime binding; it cannot consume the decision again
or create another attempt, run, attachment, controller generation, event
lifecycle, or provider thread. A stale claimant fails closed, and a surviving
invocation marker forbids transfer.

After commit, the launch gate observes physical root, bounded worktree,
adapter/capability, controller absence, then canonical database state. It
durably changes the attempt from `admitted_not_invoked` to
`provider_resume_invocation_started` before adapter delivery. A crash before
that marker can replay the same admitted attempt and launch once. A surviving
marker without controller/result is conservatively reconciliation-required
and cannot call the provider again. `thread/resume` is not `thread/start`.
Later operations use the resumed generation and the existing checkpoint owner;
old-generation lifecycle events fail closed.

Cancellation remains risk-reducing and attachment/run bound. It may cancel an
admitted-not-invoked attempt atomically with zero provider calls or signal only
the exact resumed controller after invocation. When the controller is lost or
provider stop cannot be confirmed,
`repository_managed_resume_cancellation.v0.1` records the exact intent and
forbids later claim reacquisition without pretending that the provider stopped.
Result normalization,
RunReceipt, and at-most-one proposal remain shared owners. Run completion is
not semantic acceptance. Historical interactive and policy-triggered resume
retain their existing identity and active-selection compatibility contract.

---

### 5.2 RunReceipt

#### 목적

서로 다른 host, worker와 model의 실제 실행과 결과를 공통 provenance로 기록한다.

#### 의미 구조

```yaml
RunReceipt:
  receipt_version: string
  receipt_id: string
  workspace_id: string
  project_id: string
  run_id: string
  work_ref: string|null
  reporter_ref: string
  observer_ref: string|null
  host_ref: object|null
  worker_ref: object|null
  model_invocations: [object]
  execution_environment: object
  started_at: timestamp|null
  finished_at: timestamp|null
  observations: [object]
  attestations: [object]
  changed_artifacts: [object]
  commands: [object]
  checks: [object]
  skipped_checks: [object]
  external_refs: [object]
  bounded_result_summary: string
  blockers: [object]
  privacy_and_egress: object
  cost_and_usage: object
  coverage: object
  trust_classification: object
  source_refs: [string]
  artifact_refs: [string]
  idempotency_key: string
```

#### 직접 관찰과 해석 분리

```text
명령 실행과 exit code
= observation 가능

파일 hash 변화
= observation 가능

GitHub merge event 조회
= verified external observation 가능

"이 설계가 안전하다"
= candidate Claim

"프로젝트 방향이 바뀌었다"
= inferred delta candidate
```

#### 불변식

- hidden reasoning과 raw prompt를 기본 저장하지 않는다.
- skipped check를 pass로 계산하지 않는다.
- changed file을 requirement completion으로 자동 해석하지 않는다.
- provider report와 직접 관찰을 같은 trust level로 두지 않는다.
- receipt 기록은 semantic state commit이 아니다.

The offline Pi file-patch profile records delivery of only the approved bytes
to the isolated local worker. Pi reports the staged-file check. After the
worker exits, Augnes compares its output with the approved input plus one LF
and records a `checked_file_patch` observation. The patch can be recovered
from the originating work's result. The project file itself stays read-only
and the profile makes zero model calls.

#### Operational residue to semantic assessment boundary

R6는 다음의 semantic meaning boundary를 반드시 보존한다.

```text
TaskContextPacket task goal와 success criteria
+
RunReceipt observations, attestations, checks, skipped checks,
changed artifacts, gaps와 uncertainty
→ source-linked, non-authoritative semantic assessment/comparison
→ possible EpisodeDeltaProposal candidate
```

이 boundary는 rebuildable projection, pure builder 또는 동등한 non-durable
mechanism으로 구현할 수 있다. `semantic assessment/comparison projection`은 설명을
위한 working name이며 이 문서만으로 canonical protocol record, durable aggregate,
DB table, API 또는 UI를 승인하지 않는다. 각 success criterion은 `satisfied`,
`unsatisfied`, `unknown` 또는 `not_applicable`로 비교하고, basis는 `observed`,
`attested`, `mixed` 또는 `insufficient`를 구분한다. 각 판단은 observation,
attestation, check, skipped-check, artifact, gap과 uncertainty의 구체 ref를 보존하며
support가 부족하면 `unknown`을 기본값으로 사용한다.

이 assessment/comparison은 `RunReceipt.execution.status: completed`를 task success로
해석하지 않는다. canonical state가 아니며 Evidence나 Claim을 accept하지 않고,
ReviewDecision을 만들거나 Transition을 수행하지 않으며, later TaskContextPacket을
직접 변경하지 않는다. host-proposed next step도 advisory로 남는다. 다만 concrete
source anchor를 가진 EpisodeDeltaProposal 준비에는 사용할 수 있다.

R6 assessment boundary는 모든 task에 필수인 `criterion_assessment`와,
source-bound base strategy가 있는 task에만 적용할 수 있는 optional bounded
`strategic_advantage_transfer` profile을 구분한다. 이 이름은 현재 working
semantic convention이지 새 durable protocol type이 아니다. Strategic profile은
required criterion assessment를 대체하지 않으며 host completion을 task success로
올리거나 criterion status, assessment basis와 residue provenance/trust를 합치지
않는다.

```text
criterion status
= satisfied | unsatisfied | unknown | not_applicable

criterion assessment basis
= observed | attested | mixed | insufficient

residue provenance/trust
= direct_local_observation | verified_external_observation | host_attestation
| provider_report | user_declaration | imported_unverified | derived_interpretation
```

Strategic profile은 global winner, consensus 또는 average strategy를 만드는 engine이
아니다. bounded challenger strategy/lens를 만들고 rival의 local advantage와 적용
조건을 찾은 뒤 source-linked patch candidate와 regression review material을
준비한다. Strategic lens는 ephemeral task-analysis material이며 Perspective,
Perspective Actor, persona, durable identity 또는 authority principal이 아니다.

Profile admission은 다음 exact working frame을 필수로 bind한다.

- `TaskContextPacket` ID와 fingerprint
- applicable `RunReceipt` ID와 fingerprint
- base-strategy concrete source refs와 fingerprint
- exact workspace/project, task goal와 success criteria
- profile/version, bounded call/work budget와 stop reason

base strategy, packet, receipt, source 또는 frame이 바뀌면 이전 patch candidate는 stale로
무효화한다. 하나의 transferable advantage는 최소한 source strategy, target/base
strategy, local advantage, applicability condition, expected effect, transfer cost, concrete
source refs, falsifier, uncertainty와 introduced/transferred risks를 보존한다. 이 material은
ephemeral lens, strategy candidate, advantage claim, transfer assessment, patch candidate,
regression finding과 bounded stop/budget reason을 구분하며 각 항목의 source,
basis, limitation을 잃지 않는다.

support가 부족하면 `unknown`을 보존하고 persuasive model interpretation을
계획이나 Perspective 변경으로 직접 promotion하지 않는다. unsupported strategic
suggestion은 기본적으로 `research_delta` 또는 `validation_delta` candidate로
downgrade하고, 별도 source와 review 없이 `agent_plan_delta` 또는
`perspective_delta`로 보내지 않는다.

```text
Strategic Lens ≠ Perspective
Strategic Challenger ≠ Perspective Actor
Strategy Candidate ≠ Accepted Strategy
Advantage Claim ≠ Verified Benefit
Strategy Patch ≠ ReviewDecision
Regression Finding ≠ Verification
Competition Result ≠ Automatic Promotion
Model Diversity ≠ Evidence Diversity
Model Agreement ≠ Verification
Assessment ≠ Decision
Decision ≠ Transition
```

#### 기존 compatibility inputs

```text
Codex Result Report
Return Binding
Runner DeltaBatch
Autohunt Result Intake
action/work/evidence proof records
CI/GitHub receipts
```

---

### 5.3 EpisodeDeltaProposal

#### 목적

작업 결과가 프로젝트 의미에 제안하는 변화를 reviewable하게 표현한다.

```yaml
EpisodeDeltaProposal:
  proposal_version: string
  proposal_id: string
  project_id: string
  run_receipt_refs: [string]
  observed: [object]
  attested: [object]
  inferred: [object]
  proposed_deltas: [object]
  contradicted_claim_refs: [object]
  missing: [object]
  validation_summary: object
  authority_boundary: object
  created_at: timestamp
  status: draft|pending_review|accepted|rejected|deferred|superseded|retracted
```

`AugnesDelta`를 공통 의미적 변화 단위로 사용한다.

```text
perspective_delta
memory_delta
artifact_delta
code_delta
research_delta
world_state_delta
agent_plan_delta
validation_delta
user_decision_delta
coordination_delta
```

R6 assessment material이 proposal으로 admission될 때는 기존 proposal material lane과
`basis_material_ids`를 재사용한다. 다음 `material_kind` 이름은 working semantic
convention이며, 나중 implementation PR이 enum의 필요를 증명하기 전에는 새
approved enum이 아니다.

```text
criterion_assessment
strategic.base_strategy
strategic.challenger_strategy
strategic.advantage_claim
strategic.transfer_assessment
strategic.regression_finding
```

Strategic change candidate는 새 delta family를 만들지 않고 의미에 따라 기존
type에 mapping한다.

| 변경 의미 | 기존 delta type |
|---|---|
| execution strategy | `agent_plan_delta` |
| frame 또는 assumption | `perspective_delta` |
| 추가 test 또는 falsification work | `validation_delta` |
| 추가 evidence gathering | `research_delta` |
| responsibility 또는 dependency | `coordination_delta` |

Normalized proposal item은 supporting, opposing, missing ref와 stale/base-binding status를
보존한다. host/model이 제안한 patch, next step 또는 regression 해석은
advisory candidate이며 proposal admission을 거쳐도 사용자 ReviewDecision과 authorized
Transition 전에는 accepted strategy가 아니다.

#### 불변식

- proposal status 자체가 state commit을 의미하지 않는다.
- expected-vs-observed 비교는 learning signal이며 validation approval이 아니다.
- 모델 confidence는 delta scoring authority가 아니다.
- stale source에 의존하면 fresh review requirement를 표시한다.
- 각 semantic delta item은 observation, attestation, check, artifact 또는 기존
  Evidence, Claim, accepted-state ref 같은 concrete source anchor를 가진다.
- summary-only semantic delta, source-less Claim, completion-only success judgment,
  model-confidence-only promotion과 host-proposed next step의 automatic promotion을
  허용하지 않는다.

---

### 5.4 ReviewDecision

#### 목적

사용자 또는 명시적으로 권한 있는 actor의 판단을 candidate lifecycle과 연결한다.

```yaml
ReviewDecision:
  decision_version: string
  decision_id: string
  project_id: string
  candidate_ref: string
  decision: accept|reject|defer|supersede|retract
  target_class: string
  actor_ref: string
  basis_refs: [string]
  rationale: string|null
  decided_at: timestamp
  expiry_or_revisit: object|null
  requested_transition: object|null
```

#### StateTransitionReceipt

`StateTransitionReceiptV01`은 이미 적용되어 durable record로 관찰된 semantic state
transition을 표현한다. 이 contract의 builder와 validator는 transition을 적용하거나
DB에 기록하지 않으며, ExternalRef의 authenticity를 스스로 증명하지 않는다.

```yaml
StateTransitionReceiptV01:
  transition_receipt_version: state_transition_receipt.v0.1
  transition_receipt_id: deterministic string
  idempotency_key: deterministic sha256
  workspace_id: string
  project_id: string
  source_proposal: { proposal_id, proposal_fingerprint }
  source_decision: { decision_id, decision_fingerprint }
  source_candidate: { candidate_id, candidate_fingerprint }
  requested_transition_intent:
    { intent_id, transition_kind, target_refs }
  transition_scope: semantic_state
  receipt_status: applied
  atomicity:
    { mode: all_or_nothing, all_effects_applied: true, partial_application: false }
  effects:
    - effect_id: deterministic string
      target_ref: ExternalRefV01
      operation: create|replace|supersede|retract
      before_state: { presence: absent|present, state_ref, state_fingerprint }
      after_state: { presence: absent|present, state_ref, state_fingerprint }
      before_state_observation_ref: ExternalRefV01
      after_application_observation_ref: ExternalRefV01
      durable_record_ref: ExternalRefV01
      source_refs: [ExternalRefV01]
  applied_at: timestamp
  recorded_at: timestamp
  applied_by_ref: ExternalRefV01
  semantic_commit_gate:
    { status: authorized, evaluation_ref, evaluated_at, expires_at }
  eligibility_precondition_fingerprint: sha256
  source_refs: [ExternalRefV01]
  compatibility: object
  material_boundary: object
  authority_summary: object
  integrity: object
```

`absent` snapshot은 `state_ref`와 `state_fingerprint`가 모두 null이고, `present`
snapshot은 둘 다 명시한다. `create`는 absent → present, `replace`와 `supersede`는
서로 다른 present → present, `retract`는 present → absent다. before-state observation,
after-application observation, durable-record와 semantic commit gate evaluation ref는
`direct_local_observation` 또는 `verified_external_observation`이어야 한다.

Idempotency key는 exact decision fingerprint, requested intent ID와 kind, canonical target
set, workspace/project identity에 결합한다. eventual after-state 결과는 key에 포함하지
않으므로 같은 authorized intent의 retry identity는 유지되고, receipt ID와 integrity
fingerprint는 실제 effect와 after-state 결과를 포함한다.

Pure transition eligibility evaluator는 proposal, decision, exact relation, 모든 target의
current-state observation, semantic commit gate evaluation을 함께 검증한다. denied,
unknown, expired gate와 missing/unknown current state는 receipt가 아니라 ineligible 또는
blocked eligibility result다. relation validator는 eligibility를 다시 계산해 receipt의
intent, target set, operation, before snapshot, gate ref와 precondition fingerprint를
검증하지만 receipt를 만들거나 state를 적용하지 않는다.

`retract`와 `supersede`의 v0.1 eligibility는 strict same-target applied-lineage path로
제한한다. ID/fingerprint reference만으로는 충분하지 않으며, input은 independently
valid한 complete prior `accept` `ReviewDecisionV01` payload와 그 decision에 exact하게
결합된 `receipt_status: applied` `StateTransitionReceiptV01` payload를 함께 제공해야 한다.
현재 decision, prior accept와 prior receipt는 같은 project와 source proposal
ID/fingerprint를 보존하고, 현재 decision이 대상으로 삼은 source candidate
ID/fingerprint와 각 target ExternalRef도 일치해야 한다. `supersede`의 superseding
candidate는 별도 candidate일 수 있지만, v0.1에서는 prior applied target과 exact same
target set일 때만 eligible하다. 각 current-state observation은 대응 prior receipt effect의
`presence: present` after-state ref/fingerprint와 exact하게 같아야 한다. missing,
cross-target, non-applied 또는 honestly drifted lineage는 새 receipt eligibility로
승격되지 않는다.

Canonical prior decision `{ decision_id, decision_fingerprint }`와 prior receipt
`{ transition_receipt_id, fingerprint, idempotency_key }` binding은 eligibility
precondition fingerprint에 포함된다. Resolved prior receipt의 exact lineage ref는 expected
effect와 새 receipt/effect의 `source_refs`에도 보존되어야 한다. 이 lineage 검증은 prior
payload나 현재 상태를 조회하거나 transition을 실행하는 authority가 아니다.

Semantic commit gate evaluation은 target과 transition kind만 승인하지 않는다.
`authorized_applier_ref`와 canonical `authorized_effects`를 함께 명시하고, 각 effect는
operation과 exact after-state content fingerprint를 승인한다. Present after-state ref는
관찰 provenance를 미리 꾸미지 않는 exact ExternalRef identity template 또는 provider-free
writer-allocation rule로 제한한다. Retract는 exact absent after-state만 승인할 수 있다.
이 outcome material은 eligibility precondition fingerprint와 expected effects에 포함되며,
receipt relation은 actual after-state와 `applied_by_ref`를 다시 exact하게 검증한다.

각 applied effect의 application-result fingerprint는 canonical target, operation,
before/after snapshot과 `applied_at`을 결합한다. After-application observation과
durable-record ref는 모두 이 exact fingerprint를 `source_ref`로 보존해야 한다. Pure replay
compatibility helper는 같은 idempotency key와 같은 normalized applied result를 exact
replay로, 같은 key와 다른 result를 conflicting result로 분류하며 retry나 replay를
실행하지 않는다.

Low-level `validateTaskContextPacketTransitionRelationV01`은 applied receipt와 later
`TaskContextPacket` 사이의 postcondition-only relation을 검증한다. Exact receipt lineage,
present after-state selection, retired before-state exclusion과 project isolation은
검증하지만 transition eligibility를 다시 계산하거나 receipt가 decision과 gate에 따라
적용되었다고 증명하지 않는다. Composed `validateSemanticTransitionFullChainV01`은 먼저
proposal, decision, current state, gate와 prior applied lineage에서 eligibility를 다시
계산하고 receipt를 그 eligibility에 대해 검증한 뒤 packet postcondition을 검증해야 한다.
어느 validation도 packet을 자동 생성하거나 mutation하는 runtime Context Compiler
path가 아니다.

#### 불변식

- Decision과 Transition을 한 레코드로 뭉개지 않는다.
- `accept`가 모든 target에 동일한 write를 의미하지 않는다.
- failed, denied 또는 planned attempt를 applied receipt로 기록하지 않는다.
- gate가 승인하지 않은 after-state, result proof 또는 applier를 receipt로 채택하지 않는다.
- 같은 idempotency key 아래 서로 다른 applied result를 독립 성공으로 취급하지 않는다.
- retract와 supersede는 ref-only history나 non-applied receipt를 prior state로 채택하지 않는다.
- low-level packet relation 성공을 authorized full-chain transition proof로 취급하지 않는다.
- receipt가 represented fact를 담더라도 future transition authority를 부여하지 않는다.
- external publish와 semantic state apply는 별도 transition이다.

#### M3C durable local commit boundary

M3C의 local Core path는 세 개의 bounded additive SQLite storage shape를 사용한다.
`vnext_core_records`는 proposal, decision, semantic commit gate, immutable semantic-state
version, `StateTransitionReceipt`, `TaskContextPacket`, `RunReceipt` payload를 exact
ID/fingerprint와 project identity로 보존하는 immutable ledger다. 같은 canonical identity와
exact payload는 replay할 수 있지만, 같은 identity나 idempotency key에 다른 payload 또는
applied result가 오면 conflict로 닫힌다. `vnext_semantic_state_entries`는
workspace/project/target별 현재 accepted semantic state만 보존하는 projection이다. Absent
state는 row로 표현하지 않고 retract는 current row를 제거하며, immutable history는 ledger와
transition receipt에 남는다.
`vnext_semantic_target_heads`는 present projection과 분리된 monotonic target generation이다.
Never-transitioned target만 row 없는 revision 0으로 해석하며, create, replace, supersede,
retract 모두 revision을 증가시킨다. Retract 뒤에도 absent head와 latest receipt lineage를 남겨
absence가 과거 generation-zero absence와 다시 같아지는 ABA를 막는다. Present projection은
head와 exact revision, content fingerprint, source receipt를 일치시켜야 하고 immutable
semantic-state record와 source receipt가 함께 검증되기 전에는 direct-local current-state
observation으로 승격되지 않는다. 이 storage shape들은 legacy state table과 dual-write하지 않는다.
Canonical schema와 additive migration만 이 세 shape를 설치한다. Generic `openDatabase` read/open
path는 vNext schema를 생성하거나 migration하지 않으며, durable runtime entrypoint는 required
table/index/trigger가 없으면 `vnext_durable_semantic_store_schema_uninitialized`로 fail closed한다.
따라서 local writer 사용 전 explicit `db:init`, `db:migrate` 또는 bounded Core storage-init가 필요하다.

첫 durable state material은 arbitrary JSON이 아니라 review된 candidate에서 deterministic하게
도출한 bounded accepted-candidate content다. Content fingerprint는 content version, canonical
target identity, candidate `delta_type`, `proposed_state_summary`를 포함한다. Acceptance,
observation, recording timestamp, state-ref allocation, application/durable-record provenance와
compatibility warning은 content fingerprint에서 제외하고 별도 lineage로 보존한다. 따라서
ExternalRef provenance나 timestamp만 달라졌다는 이유로 semantic replacement를 만들 수 없다.

`prepareVNextSemanticCommitPreviewV01`은 persisted proposal/decision relation과 현재 projection을
읽어 exact target, operation, before/after content fingerprint와 expected revision을 담은
confirmation digest를 계산하지만 write나 authority grant를 하지 않는다. Confirmation digest는
exact authorized applier identity와 bounded gate TTL도 포함하므로, 향후 authenticated confirmation
surface가 누구의 apply를 얼마 동안 허용했는지 모호하게 남기지 않는다.
`recordVNextSemanticCommitAuthorizationV01`은 exact digest, decision actor binding, local
confirmation observation, expiry와 authorized applier를 요구하고 immutable gate record만
기록한다. Local Core가 digest 제출을 직접 관찰했다는 사실은 actor ref 뒤의 실제 사람
identity를 인증했다는 뜻이 아니다.

`commitVNextSemanticTransitionV01`은 explicit store dependency 안에서 immediate transaction을
열고 proposal, decision, gate, prior applied lineage와 current projection을 다시 읽는다. Caller가
제공한 current-state observation을 authority로 받지 않고 DB read에서 direct-local observation을
재구성한 뒤 M3B eligibility를 다시 계산한다. Monotonic target-head revision, latest receipt
lineage, present projection revision과 content fingerprint의 compare-and-swap,
all-target atomicity, exact gate outcome과 authorized applier가 모두 맞을 때만 immutable state
version, current projection과 receipt를 함께 기록한다. Exact same intent/result/current state
replay는 stored receipt를 반환하고, 다른 result나 drifted current state는 conflict다. 어느
failure injection이나 validation failure도 partial state 또는 applied receipt를 남기지 않는다.

Preview observation, preview, confirmation, gate evaluation, eligibility evaluation, application,
recording, packet compilation과 local probe observation timestamp는 모두 explicit
`VNextLocalRuntimeClockV01` dependency에서 생성한다. Local default는 system clock이고 deterministic
fixture는 injected fixed/manual clock을 사용한다. Caller-supplied historical timestamp로 새 apply를
backdate할 수 없으며, writer는 immediate transaction 안에서 clock을 다시 읽어 expiry를 검사한다.
Gate expiry 뒤의 새 apply는 거부하지만 이미 persisted된 exact receipt replay는 새 write가 아니므로
stored receipt를 그대로 반환한다. 같은 idempotency key의 conflicting result는 expiry와 무관하게
계속 conflict다. Direct-local refs도 해당 runtime이 실제로 읽은 clock time을 보존한다.

`compileTaskContextPacketFromPersistedSemanticStateV01`은 명시적으로 호출될 때만 exact persisted
receipt와 project-scoped current projection을 읽어 later packet을 구성한다. Existing
`TaskContextPacket` builder와 full proposal → decision → eligibility → receipt → packet relation을
검증한 다음에만 packet ledger record를 쓴다. Scheduler, background trigger 또는 receipt 존재만으로
packet을 자동 mutation하는 path는 없다. `runLocalContextUseProbeV01`은 persisted later packet,
receipt lineage와 current state resolution을 실제 local read로 확인하고 기존 `RunReceiptV01`로
기록하는 bounded adapter다. Direct-local trust는 probe가 수행한 read에만 적용되며, 이 receipt는
context usefulness, outcome improvement, approval, Evidence acceptance 또는 work closure를
증명하지 않는다.

Canonical accepted state is complete independently of a task's selected context.
The persisted compiler validates current projection/head presence, immutable state
and exact applied Transition lineage even for an unselected state. Every selected
local accepted-state reference must match its current persisted snapshot and source
provenance. Omission from `selected_context` is neither retraction nor invalidity;
`excluded_context` budget entries describe working-context selection only.

For this compiler, present effects of the bound Transition and carried non-state
context are mandatory selections. The task goal, required checks, forbidden
actions, capability/authority, return contract and source bindings remain separate
packet material and are preserved. Unrelated accepted-state selections are optional
under the selected-entry budget: mandatory entries are reserved first, then the
existing canonical ordering deterministically fills the remaining slots. Each drop
retains exact budget-exclusion metadata. Mandatory selection overflow refuses with
`task_context_mandatory_selection_budget_exceeded`; character/token overflow also
refuses under the existing builder bounds. No budget is silently increased.

The packet relation verifies that same bounded selection and exact exclusions.
Before-state legitimacy comes from current-state observation and applied lineage in
full-chain eligibility, not uninterrupted prior packet selection. An exact persisted
Transition whose effects remain current can explicitly reselect its state for later
context without applying it again. Newly bound Transition refs cannot be substituted
with carried historical receipts.
Before persistence, every referenced Transition candidate is source-validated and
the compiler refuses if another candidate also satisfies the full-chain relation.
An unchanged reselection is supported only when its Transition remains unique.
Historical packets remain immutable; obsolete budget exclusions are removed only
from a newly built packet when their state is reselected or retired. Continuity
checks the currentness of selected states and the
bound Transition without treating sparse selection as a missing canonical snapshot.
Current-work selection uses validated immediate packet succession to exclude old
work candidates; disconnected current candidates remain ambiguous.

이 local path는 explicit temporary database smoke에서 transaction, reopen, rollback, backup/restore,
packet compilation과 context resolution을 관찰할 수 있다. Synthetic proposal, decision, actor와
semantic task가 실제 사용자 authorization이나 product/user database transition으로 승격되지는
않는다. Context Compiler는 transition gate가 아니고 local probe는 approver가 아니다. 어느
helper도 legacy writer, proof/Evidence writer, Perspective/memory promotion, publication, provider,
network 또는 external actuator를 호출하지 않는다.

Production `npm run build`는 caller environment의 default `data/augnes.db`를 열지 않는다. Build
wrapper는 OS-temporary database를 explicit initialize하고 `AUGNES_DB_PATH`로 inject한 뒤 Next build를
실행하며, seeded DB sentinel이 `.next/server` output에 정적으로 포함되지 않았음을 검사한다. Injected
existing-default guard의 file hash, SQLite schema objects와 row hash 또는 injected absent-default
guard의 non-creation도 검증하고 temporary DB와 side file을 제거한다. 이는 build-time data access를
허용하는 authority가 아니라 default product/user DB access를 차단하는 isolation boundary다.

#### M3D opt-in operator and reviewed reuse boundary

M3D는 M3C durable Core 위에 disabled-by-default local operator boundary를 둔다. Pilot은 explicit
enable flag, absolute non-default DB path와 exact workspace/project/operator scope를 모두 요구한다.
Bootstrap token은 one-time으로만 전달하고 hash만 저장한다. Bootstrap consumption은 rotated opaque
session token과 one-time action nonce를 발급하며 DB에는 hash, expiry, consumption/revocation timestamp만
남긴다. HttpOnly SameSite=Strict cookie, loopback host, exact same-origin, forwarded-header refusal와
nonce CAS는 local secret possession을 검증한다. 이는 legal identity, OS account, organization membership,
external provider identity 또는 remote multi-user authentication이 아니다.

Next local runtime은 실제 literal Host와 별도로 internal request URL을 normalize하고 forwarding metadata를
추가한다. M3D boundary는 그 metadata를 authority로 신뢰하지 않는다. Complete runtime set의 source가
loopback이고 `x-forwarded-host`가 literal Host와, forwarded port가 Host port와, forwarded protocol이
`http`와 exact match할 때만 canonical loopback URL을 재구성한다. Partial, remote, comma-separated,
protocol-upgraded 또는 host-mismatched forwarded material은 모두 fail closed한다.

`vnext_local_operator_sessions`는 mutable security/runtime table 하나다. Session은 semantic state,
Evidence, memory, Perspective, `ReviewDecision` 또는 work record가 아니다. Bootstrap 이후 인증된 모든
mutating pilot action은 immediate transaction 안에서 nonce를 consume/rotate하고 semantic write와 함께
commit하거나 함께 rollback한다. Concurrent nonce reuse는 최대 한 action만 받아들이며 plaintext
bootstrap, session token과 nonce는 DB payload, HTML, log, snapshot 또는 fixture anchor에 남기지 않는다.

Semantic Workbench의 M3D flow는 다음 boundary를 합치지 않는다.

```text
persisted proposal/source lineage read
→ explicit ReviewDecision
→ read-only semantic commit preview
→ exact operator confirmation and gate persistence
→ separate durable commit and StateTransitionReceipt review
→ separate later TaskContextPacket compilation
→ persisted packet admission to the shared native-host lifecycle
→ automatic structured result normalization and canonical RunReceipt
→ project-scoped Project Home / Workbench / Inspector review
```

Decision actor는 configured local operator의 `user_declaration`이고 local session action ref는 별도
`direct_local_observation` authentication basis다. UI 선택이나 GET은 decision을 생성하지 않는다.
Preview는 exact target head, operation, before/after fingerprint, revision, applier, TTL과 confirmation
digest를 표시하지만 write하지 않는다. Confirmation은 gate만 기록한다. Commit은 caller timestamp,
current-state observation 또는 after-state JSON을 받지 않고 기존 M3C writer를 호출한다. Packet compile은
receipt inspection 뒤 별도 POST로만 실행되며 commit 성공이 자동 compiler trigger가 되지 않는다.

A persisted applying ReviewDecision retains its original actor and session-action
provenance. Later revocation or expiry of that session does not invalidate an
action recorded inside its valid lifetime. The authenticated local operator may
use a fresh session in the same workspace/project/operator scope to preview,
confirm and apply that exact still-current Decision. This path creates no second
Decision. Read-only actionability requires an authenticated action context and
the effective candidate Decision; historical validity alone grants no action.

Preview and confirmation remain bound to one current session secret. Application
requires that same confirmation session; a third session cannot consume its gate.
For a distinct Decision/confirmation session pair, the gate's separate
`local_operator_session_action` basis uses
`augnes.vnext.fresh-confirmation-session.v0.1`; its source binding includes that
profile and the exact Decision/digest/operator scope. The gate's operator actor
remains the original Decision actor. Legacy
`augnes.vnext.local-operator-session.v0.1` confirmation bases retain their original
same-session interpretation and byte identity. Older strict pilot readers refuse
the new namespace. No ReviewDecision, gate or Transition record family, table,
secret persistence, review-window limit or execution authority is added. Current
state, target generation, proposal/candidate/Decision identity, original session
history, fresh credential, preview and gate checks remain independent refusals.
Portable export retains the public histories referenced by both the Decision
and confirmation gate. Import reconstructs those histories as revoked sessions;
it does not transfer credentials or current action authority.

초기 real-pilot admission policy는 one enrolled project, one candidate, one target, `accept/create`, observed
absent state로 제한한다. Replace, supersede, retract와 multi-target behavior는 M3C Core conformance에 남지만
M3D product pilot route가 허용하지 않는다. Direct route call도 동일 policy를 다시 검사한다.

Project Home은 pending proposal/decision, latest applied transition, current accepted state와 target-head
revision, latest compiled packet/currentness, active native-host run과 latest canonical receipt를 읽는 bounded
projection을 제공한다. Commit/reject/gate action은 없다. Start action은 exact persisted packet의
ID/fingerprint, freshness, project binding과 lineage를 server-side로 검증하고 shared lifecycle에 전달한다.
사용자 packet copy/download 또는 internal ID 입력은 없다.

Native-host completion은 provider-neutral `NativeHostResult`를 complete receipt normalizer와 canonical
`RunReceipt` admission 하나로 전달한다. Caller-reported changed files, artifacts, actions, checks, errors와
uncertainty는 receipt의 trust/coverage classification을 보존하며 independent observation, requirement
completion 또는 helpfulness로 자동 승격되지 않는다. Completion은 proposal, decision, transition,
Evidence, work closure 또는 next context를 자동 생성하지 않는다. Historical valid receipts remain
readable without replaying or reconstructing their former raw prose source.

`ContextUseReviewV01`은 provider-neutral Level 1 contract다. Exact workspace/project, prior/later packet,
source transition receipt와 later-task `RunReceipt`, local operator reviewer와 separate authentication basis,
reviewed time, presented/use declaration, assessment, corrections, bounded metrics와 authority boundary를
deterministic ID/fingerprint로 보존한다. Runtime은 reviewer와 timestamp를 caller body에서 받지 않고
session/clock에서 도출하며 exact lineage를 다시 읽은 뒤 immutable ledger에 기록한다. 같은 logical
relation과 같은 normalized review는 exact replay이고 다른 assessment/result는 conflict다. Negative,
misleading 또는 stale review도 state retract, correction proposal, Evidence acceptance, Perspective/memory
mutation, work closure 또는 rollback을 자동 실행하지 않는다.

`vnext_core_records`의 allowed kind에 `context_use_review`를 추가하는 migration은 old CHECK table을 한
immediate transaction에서 copy/rebuild하고 row count, payload, index와 immutable trigger를 보존한다.
Generic DB open은 migration하지 않고 old schema는 explicit migrate 전 fail closed한다. M3D는 legacy
state와 dual-write하지 않으며 default DB, provider/model, network, GitHub, publication 또는 external
actuator를 자동 호출하지 않는다.

Isolated temp-DB/HTTP/browser verification은 session, nonce, route policy, SQLite persistence, packet/result
relation과 review mechanics의 `real_local_observation`을 만들 수 있다. Proposal, decision, configured
operator와 task meaning은 `synthetic_fixture`다. 이 PR만으로 actual operator decision, product/user
transition, actual packet use, context usefulness, Level 3 Observed Use, Level 4 Reviewed Reuse 또는 outcome
improvement를 주장할 수 없다.

---

### 5.5 AutomationPolicy

#### 목적

반복·자율 작업의 범위와 중단 조건을 provider-neutral하게 표현한다.

```yaml
AutomationPolicy:
  policy_version: string
  policy_id: string
  project_id: string
  trigger_conditions: [object]
  allowed_work_classes: [string]
  allowed_actions: [string]
  forbidden_actions: [string]
  provider_constraints: object
  filesystem_scope: [string]
  network_scope: [string]
  budget: object
  approval_checkpoints: [object]
  stop_conditions: [object]
  result_contract: object
  retry_policy: object
  external_actuation_policy: object
```

#### 불변식

- scheduler ID는 ExternalRef다.
- policy는 execution 자체가 아니다.
- result return과 RunReceipt를 필수로 한다.
- semantic commit을 자동 포함하지 않는다.

---

## 6. Provenance and Trust Model

### 6.1 trust classes

| Trust class | 의미 | 기본 사용 |
|---|---|---|
| `direct_local_observation` | Augnes-controlled adapter가 로컬 결과를 직접 관찰 | 높은 실행 telemetry 신뢰 |
| `verified_external_observation` | GitHub/CI 등 외부 source API에서 검증 | 외부 사건 observation |
| `host_attestation` | native host가 실행 결과를 보고 | 추가 검증 필요 가능 |
| `provider_report` | 모델/provider가 자기 결과를 보고 | candidate basis |
| `user_declaration` | 사용자가 직접 선언 | 명시적 source, 별도 사실 검증 가능 |
| `imported_unverified` | 외부에서 가져왔으나 검증되지 않음 | review 필요 |
| `derived_interpretation` | 규칙·모델·projection이 도출 | Evidence 아님 |

### 6.2 observer와 reporter

모든 receipt는 가능한 한 다음을 분리한다.

```text
reporter
= 사건이 발생했다고 말한 actor

observer
= 사건 또는 artifact를 직접 확인한 actor/adapter

verifier
= 독립 check 또는 source로 확인한 actor
```

### 6.3 tamper evidence

초기에는 blockchain 같은 분산 합의가 필요하지 않다. 다음이면 충분하다.

- content hash
- adapter version과 code hash
- idempotency key
- optional local HMAC 또는 signing key
- append-only event hash linkage
- backup checksum과 restore rehearsal

---

## 7. Temporal Model

### 7.1 time dimensions

```text
event_time
= 실제 사건이 발생한 시각

observed_time
= Augnes 또는 source가 사건을 관찰한 시각

recorded_time
= Augnes에 기록된 시각

valid_from / valid_until
= Claim 또는 state가 의미상 유효한 기간
```

### 7.2 required queries

```text
current(project)
valid_at(project, t)
known_at(project, t)
recorded_between(project, t1, t2)
lineage_of(entity)
superseded_by(claim)
contradictions_for(claim)
perspective_basis_at(project, t)
```

For a continuity projection, distinguish the time a decision applied from the
information available on the reading path at its cutoff. Evidence received
later can establish a past decision without showing that an earlier reader
could know it. The supported path, a source actually consulted, and the use
made of it are distinct claims. Existing work, revision, source, review and
effect records can supply those relationships.

Resolve the question against the evidence and rules that could apply. When
consistent interpretations disagree, keep the affected claim conditional.
When none is consistent, the conflict supplies no factual conclusion or
action authority on that basis. Independent work with its own adequate basis
can proceed. An action permitted under uncertainty may still have an unknown
outcome. A newer source revision or a matching digest alone establishes
neither a change of meaning nor adoption by the receiving project.

### 7.3 bitemporal/tri-temporal posture

초기 구현은 모든 aggregate를 완전한 temporal DB로 재작성하지 않아도 된다. 그러나 API와 event envelope는 시간 차원을 잃지 않아야 하며, projection은 과거 snapshot과 lineage를 재구성할 수 있어야 한다.

---

## 8. Claim and Evidence Model

### 8.1 Claim

```yaml
Claim:
  claim_id: string
  project_id: string
  proposition: string
  claim_kind: string
  status: string
  valid_from: timestamp|null
  valid_until: timestamp|null
  created_at: timestamp
  source_refs: [string]
  evidence_relations: [object]
  relation_refs: [object]
```

### 8.2 Claim relations

```text
supports
contradicts
revises
supersedes
narrows
broadens
depends_on
```

Structured comparison이나 multi-perspective review가 제안한 relation은 source,
scope, epistemic basis, limitations와 revision status를 가진 candidate relation
assertion이다. relation structure나 model agreement는 verified relation 또는 truth를
만들지 않는다.

### 8.3 Evidence relation

Evidence는 단독으로 truth가 아니다. 특정 Claim과의 관계를 가진다.

```yaml
EvidenceRelation:
  evidence_ref: string
  claim_ref: string
  relation: supports|contradicts|contextualizes|tests|insufficient
  strength: string|null
  reviewer_ref: string|null
  reviewed_at: timestamp|null
```

### 8.4 generated views

요약과 모델 해석은 `generated_view=true` 또는 equivalent metadata를 가져야 한다. source refs가 없으면 durable Evidence나 accepted memory로 승격할 수 없다.

---

## 9. Storage Model

### 9.1 세 층

```text
Common Event Envelope
+
Stable Domain Aggregates
+
Rebuildable Projections
```

### 9.2 common event envelope

```yaml
EventEnvelope:
  event_id: string
  workspace_id: string
  project_id: string
  entity_type: string
  entity_id: string
  event_type: string
  schema_version: string
  actor_ref: string|null
  host_ref: string|null
  provider_ref: string|null
  external_refs: [object]
  event_time: timestamp|null
  observed_time: timestamp|null
  recorded_time: timestamp
  source_refs: [string]
  artifact_refs: [string]
  payload: object
  fingerprint: string
  idempotency_key: string|null
```

### 9.3 stable aggregates

초기 목표 집합:

```text
projects
work_items
runs
claims
evidence_records
artifacts
deltas
proposals
decisions
grants
policies
perspectives
memory_items
tensions
external_refs
```

M3C local pilot은 위 domain separation을 세 bounded storage shape로 구현한다.
`vnext_core_records`는 여러 vNext Core record kind의 immutable ledger이고,
`vnext_semantic_state_entries`는 current accepted semantic-state projection이다. 이는 workflow
stage마다 table을 하나씩 추가하는 모델이 아니며, projection row가 삭제되더라도 immutable
semantic-state version과 transition lineage는 ledger에 남는다.
`vnext_semantic_target_heads`는 target가 absent인 동안에도 latest durable transition lineage와
revision을 보존한다. 이 head는 current accepted-state content가 아니라 stale-gate와 replay
compatibility를 판정하는 project-scoped monotonic concurrency boundary다.

### 9.4 projections

```text
current_working_perspective
attention_queue
evidence_pack
run_trace
project_timeline
delta_projection
integration_health
constellation
continuity_metrics
```

Criterion assessment와 strategic advantage-transfer result는 기본적으로 pure builder,
rebuildable projection 또는 동등한 non-durable mechanism이다. Strategic profile은 새
aggregate, actor, session 또는 debate-turn store를 추가하지 않는다. 적용 가능한
normalized canonical output만 기존 `ModelInvocationReceipt`,
`EpisodeDeltaProposal`, `ReviewDecision`, `StateTransitionReceipt`, later
`TaskContextPacket`과 `ContextUseReview`로 보존한다. ephemeral lens, raw debate turn,
hidden reasoning, raw challenger/provider output과 internal score는 저장하지 않는다.

`vnext_semantic_state_entries`는 `workspace_id + project_id + target_key`로 격리되고 present
state만 보유한다. Later `TaskContextPacket`은 이 projection을 명시적으로 읽어 만드는 consumer
output이며 projection 자체도, target head도, packet compiler도 transition authorization source가
아니다. Compiler와 local probe는 projection, immutable state record, target head와 exact source
receipt lineage가 모두 맞을 때만 local current-state read를 사용한다.

### 9.5 export, restore and projection rebuild

Portable export와 recovery restore는 canonical durable record의 exact authority,
lifecycle, source anchor와 lineage를 보존한다. Import 또는 restore는 새
ReviewDecision이나 Transition을 만들지 않는다. 아직 canonical runtime record가
아닌 semantic concept를 exportable canonical truth로 약속하지 않는다.

Current Working Perspective rendering, semantic assessment/comparison projection,
ephemeral strategic lens, Workbench strategic comparison/transfer summary, attention
ranking, Inspector grouping/layout, graph coordinates, search ranking, display badge와
recommendation ordering은 rebuildable projection이다.
cache하거나 export하더라도 `derived`, `non-authoritative`, `rebuildable`,
`source-bound`임을 명시해야 한다.

Portable export가 strategic material을 포함할 때는 이미 canonical proposal에 normalized된
material과 각 implemented record의 exact lifecycle/epistemic/authority classification,
base/source anchor, decision, Transition, later packet와 feedback lineage만 보존한다.
Import, restore 또는 projection rebuild는 candidate를 accepted로 바꾸거나 새 strategy
Decision/Transition을 만들지 않으며 raw strategic reasoning을 수집하지 않는다.

### 9.6 table 생성 기준

새 table 또는 aggregate는 다음을 모두 만족할 때만 고려한다.

1. 독립적인 장기 lifecycle이 있다.
2. 고유한 query·integrity 요구가 있다.
3. 둘 이상의 consumer가 있다.
4. event 또는 projection으로 재생성할 수 없는 canonical 의미가 있다.
5. 기존 aggregate에 자연스럽게 포함할 수 없다.

preflight, readiness, metric calculation, relay recommendation 같은 중간 결과는 기본적으로 event, artifact 또는 projection으로 처리한다.

---

## 10. Model Gateway and Reasoning Plane

### 10.1 deterministic first

모델 없이 처리할 것:

```text
hashing
schema validation
source lookup
diff parsing
check result parsing
policy validation
budget validation
freshness
idempotency
```

모델이 맡을 수 있는 것:

```text
bounded extraction
synthesis
trade-off analysis
contradiction candidate
specialist interpretation
criterion-assessment enrichment candidate
bounded challenger and advantage candidate
applicability/cost/falsifier/patch/regression candidate
```

### 10.2 Model Gateway

모든 remote model call은 공통 Gateway를 통과한다.

```yaml
ModelInvocationEnvelope:
  invocation_id: string
  project_id: string
  role: extract|synthesize|critique|classify|other
  provider: string
  endpoint_ref: string
  model_identifier: string
  model_revision: string|null
  adapter_version: string
  prompt_contract_version: string
  bounded_input_refs: [string]
  data_classification: string
  redaction_result: object
  retention_class: string
  token_budget: object
  cost_budget: object
  timeout_retry_policy: object
```

Gateway는 호출 후 usage, cost, latency, failure와 fallback을 RunReceipt의 model subrecord로 반환한다.

The [implementation ownership map](../../lib/vnext/model-gateway/README.md)
separates common invocation enforcement and Responses transport from the closed
purpose-specific codec composition. Existing public Gateway and adapter exports,
synchronous projections, method identities and receipt meaning remain compatible;
the internal composition seam grants no execution or semantic authority.

첫 production shape은 하나의 bounded semantic-assessment capability에 required
criterion-review와 optional strategic-advantage-transfer profile을 둔다. Core는 provider-neutral하고,
Gateway는 exact bounded input refs, normalized output, provider/model provenance, timeout,
cancellation, budget와 invocation receipt를 보존한다. 하나의 provider/model path와
deterministic 또는 unavailable fallback으로 시작하며 multi-provider router를 요구하지
않는다. Strategic enrichment failure는 criterion assessment, zero-model proposal review
또는 Core transition path를 비활성화해서는 안 된다.

Reasoning backend은 strategy, advantage, patch와 regression candidate를 제안할 수
있지만 strategy를 accept하거나 Perspective를 mutate하지 않는다. Transition을
authorize/apply하거나 later context를 선택하지 않고, budget, retry 또는
authority scope를 스스로 늘리지 않는다.

### 10.3 local/private model

로컬 모델도 자동으로 private로 간주하지 않는다. network attempt, telemetry, logs, model provenance와 retention을 검증해야 `local_private_verified` 같은 표시를 사용할 수 있다.

### 10.4 independent critic

critic agreement는 proof가 아니다.

```text
primary model output
→ candidate

critic output
→ contradiction / missing assumption candidate

deterministic checks + source evidence
→ verification basis

user
→ final semantic judgment
```

---

## 11. Adapter Architecture

### 11.1 Adapter interface

모든 adapter는 최소한 다음 기능 중 지원 범위를 선언한다.

```text
negotiate_capabilities
render_task_context
open_run
append_observation
close_run
normalize_receipt
request_decision
map_external_refs
health_check
```

### 11.2 Adapter Trust Manifest

```yaml
AdapterTrustManifest:
  adapter_id: string
  version: string
  code_hash: string|null
  publisher: string|null
  supported_protocol_versions: [string]
  declared_capabilities: [string]
  filesystem_scope: [string]
  network_targets: [string]
  data_egress_classes: [string]
  events_observed: [string]
  events_enforced: [string]
  known_blind_spots: [string]
  retention_behavior: string
```

### 11.3 reference adapters

#### OpenAI Integrated Adapter

- ChatGPT Work plugin/app
- Codex skill
- MCP resources/tools
- lifecycle hooks
- Scheduled Task mapping
- compact context/review card
- RunReceipt collector

#### Generic CLI Adapter

- stdin/stdout JSON
- file inbox/outbox
- HTTP callback
- vendor SDK 없는 conformance reference

Generic CLI adapter가 있어야 provider-neutral claim을 실제로 검증할 수 있다.

### 11.4 conformance

adapter는 versioned fixtures와 negative fixtures를 통과해야 한다.

```text
manifest validation
TaskContextPacket rendering
RunReceipt completeness
trust/coverage honesty
idempotency
cross-project isolation
raw secret refusal
protocol version negotiation
```

---

## 12. Core, Personal and Lab Separation

### 12.1 Project Core

```text
project state
Evidence
Claims
work and run history
Decisions
Perspective
reviewed project memory
```

### 12.2 Perspective scope distinctions

```text
Project Perspective
= one project's accepted claims, goals, tensions and reviewed interpretation

Personal Perspective
= opt-in workspace-level self-and-world continuity candidate

Current Working Perspective
= current project/task-start projection

Task context selection
= bounded material selected for one task
```

Personal Perspective는 identity, personality, values, world models, aspiration,
decision principles와 persistent tensions를 포함할 수 있지만 Project Perspective나
Core project truth가 아니다. Current Working Perspective는 Personal Perspective의
별칭이 아니고, lower-scope project/task choice는 higher-scope personal identity를
자동 수정하지 않는다.

### 12.3 Personal Vault candidate

Personal continuity가 필요하면 별도 opt-in Personal Vault 경계로 둔다.

- local encryption과 explicit retention
- selective per-project sharing decision
- item-level revision, retraction, deletion과 expiry
- source, counterexample와 decision lineage
- project Evidence 또는 accepted state 자동 승격 금지
- identity, affect, personality와 preference 추론의 automatic durable write 금지

workspace-level continuity를 `project:user`, `project:personal`, `project:global` 같은
fake project로 표현하지 않는다. 이 문서는 Personal Vault implementation이나
canonical Personal Perspective persistence를 승인하지 않는다.

### 12.4 Task context selection

Personal Perspective는 모든 task에 자동 관련되지 않는다. accepted item도 task
relevance, scope, freshness, sharing consent, data classification와 `why_included` 없이
TaskContextPacket에 들어가지 않는다. contested, model-inferred, retracted 또는 deleted
personal item을 silently inject하지 않는다. `Context ≠ Truth`를 그대로 적용한다.

### 12.5 Required future architecture decision

Personal Perspective persistence 전에 personal subject/principal identity, ownership,
workspace-scoped proposal, review, authorization, Decision/Transition, retention,
deletion, selective project sharing, context inclusion, remote egress, backup/restore,
cross-project isolation, shared-workspace와 multi-user isolation을 함께 다루는 별도
architecture decision이 필요하다. 이 목록은 runtime identity contract를 도입하지
않는다. 현재 PR은 새 protocol type, production TypeScript contract, DB table, API
route, state-transition path 또는 TaskContextPacket field를 승인하지 않는다.

### 12.6 Lab Diagnostics

SelfModel, DriveState, EES, Sidecar 같은 내부 신호는 Lab 또는 Control/View다. Evidence Registry와 혼합하지 않는다.

---

## 13. Privacy, Egress and Retention

### 13.1 data classification

```text
public_safe
private
local_only
secret
```

### 13.2 retention classes

```text
none
hash_only
bounded_summary
encrypted_local
public_safe_artifact
explicit_exception
```

### 13.3 기본 금지

- raw hidden reasoning 저장
- secret 전송
- raw transcript 자동 수집
- provider response 전체 기본 보관
- native memory 자동 import
- source 없는 accepted memory

### 13.4 artifact posture

원문이 필요하면 semantic DB가 아니라 별도 artifact store를 고려한다.

```text
artifact hash
media type
size
storage ref
encryption class
retention
source ref
```

원본 삭제나 접근 상실은 tombstone과 projection invalidation event를 발생시켜야 한다.

---

### 13.5 Explicit selected-source corpus projection (#1468)

The [selected-source reader](../../lib/vnext/selected-source-retrieval.mjs)
interprets an explicitly selected `augnes.selected-source-corpus.v1` JSON
material through the existing external experience/material owner. It adds no
table, Core kind, identity, deletion policy or accepted-state semantics. The
immutable manifest binds its consumer project key and at most 16 exact
experience references, with supplied source identity, revision, work/session
grouping, source/event/valid times, meaning, adoption label and original-context
availability. These remain declarations; unknowns stay explicit. The original
experience's `created_at` is ingestion time, separate from supplied time.

Selection uses existing explicit `put_material`/`publish` operations and their
source/project checks. Prior shared experiences additionally require existing
configured, unwithdrawn shares. Possessing a corpus reference grants no access.
A changed source set is a new deliberately selected immutable manifest. The
explicit #1478 collection below can retain its selection across additions;
ordinary corpus references have no implicit latest-corpus subscription. Earlier
manifests and outputs remain historical. Withdrawal/configuration removal refuses
new reads through old manifests; already delivered copies cannot be recalled. Missing declared bytes
refuse without reconstruction. Existing backup/restore retains these materials.

Read-only `inspect_corpus` and `retrieve_sources` operate inside the external
owner's database snapshot. Each request revalidates access, original bytes and
every explicit correction through the existing dependency reader. Inaccessible
correction context refuses the selected corpus. Inspection supplies an exact
binding required by retrieval; changed basis refuses. This observation does not
reserve permissions after delivery. Retrieval returns whole groups, never
splitting conditions/corrections, inferring supersession from time/similarity,
searching locators, executing source instructions or claiming global absence.
Current-work recall and Resume remain unchanged. Retrieval persists no derived
search index or cache. The [usage contract](../SELECTED_SOURCE_RETRIEVAL.md) specifies
bounds, source owners, workflow and lifecycle limits.

#### Explicit incremental selection and lexical questions (#1478)

`collect_sources` records an append-only `source_collection` stream in the existing
external store. Its first record is the stable, project-local collection reference.
Each event binds the name, predecessor, added immutable corpus references, resulting
merged corpus and current native material basis. Existing transactions, operation
keys and expected-head checks own atomicity, replay and concurrency refusal.
Identical selected experiences deduplicate; conflicting supplied context refuses.
Original bytes, attribution, revisions, times and group boundaries remain unchanged.
The existing eight-input, 64-event, 16-group, material, scan and storage bounds apply.
Acknowledgement requires current access and individually deliverable whole groups.
No table, index, share, Core acceptance or execution grant is introduced.

The existing readers accept either an immutable corpus or an explicitly selected
collection. A collection read resolves its current head and validates source access
and connected corrections; its binding includes that head. A changed head or source
context refuses stale use. History is retained and recovery validates each merged
snapshot from its retained input corpora. Removing a source requires deliberate
new selection; withdrawal/configuration removal retains existing refusal semantics.

The optional `question` and `korean` modes are zero-model lexical projections.
Both remove fixed English function words, match any retained word and order
distinct word overlap before stable identity. Only `korean` applies NFC and
the [bounded Hangul particle rule](../SELECTED_SOURCE_RETRIEVAL.md#korean-word-matching)
to query and searchable text. Both expose interpreted terms and retain the same
original groups and output bounds. Literal query semantics are unchanged. Neither ranking,
recency nor similarity declares applicability, supersession or absence beyond the
selection. Unresolved statements/corrections remain consumer review material.

### Project-scoped file requests and returns

A receiving Web owner can separately judge a particular file occurrence in a
return. A positive decision binds the original request basis, request, return,
file position and manifest, observed source head, and the destination revision’s
actual selected output. An unchanged copy retains the original bytes; an
adaptation retains newly authored bytes. A recorded check is an attributed
report, not verification. Deferral or non-use records reasons on the original
without manufacturing downstream work. Source inspection and previews are
read-only. The source view of use derives from committed destination revisions;
unknown saves do not constitute use. A destination retains its own bytes and
attribution when its source is unavailable. These are scoped Web revision
semantics, not a new Core kind or execution grant.

Within the existing private Web workspace, a file request binds the exact task
revision, selected original bytes and author-attributed question. A return
binds the request's immutable work/revision/fingerprint and retains the edited
file, response and next action. A later save or task switch cannot substitute a
different basis. Web revision history owns both events and their file bodies.
A Web read, an attributed review, local use and an applied native decision have
different writers and evidence. Local execution and the existing selected-source
admission remain independently scoped. The [Web contract](../../apps/web_planning/README.md#ask-for-work-on-files-and-collect-the-return)
owns wire formats, replay, retention, erasure and recovery.

#### Consumer-current return reassessment (#1593)

An existing positive returned-file use can acquire an independent current judgment
in its consuming work. The author explicitly selects an exact saved evidence
occurrence and reads it alongside the original use/request basis/output and current
consumer context. Recency, names and similarity never establish correction or
supersession. A missing original remains unavailable while the destination owns
its saved history; unavailable selected evidence cannot authorize a fresh save.

The consumer may retain, update/adapt, defer judgment or end current use, with
reason, limits, current context and next action. An update changes actual output
bytes or current context; judgment alone needs no new file. The current projection
selects this use's latest judgment and distinguishes selected, ended and no-longer-
selected output. Earlier bytes/decisions, unrelated useful material and other
consumers remain independent. The original request owner's defer/decline contract
is unchanged. No private destination context or new disposition enters participant
feedback through this writer.

A v0.9 record on the committing revision binds the existing use, prior current
judgment, exact evidence/observed source head and resulting output selection.
Browser and authenticated owner client share the existing scoped, CAS/atomic
revision/file writer. Reads/previews are read-only; exact operation reconciliation
precedes replacement after unknown saves, and late results cannot clear another
operation's recovery body. Ordinary editor replacement locks consumer authoring
through acknowledgement or exact unknown-save settlement, including failed
resolution reads. Unsaved edited/prepared consumer decisions participate in the
existing browser unload warning; this is not durable tab-session recovery.
Access loss disposes the private view while non-DOM operation flags still settle;
cleanup cannot replace the primary access denial or reactivate removed controls.
Authoring stays locked while the exact reassessment body enters its durable
journal. A late journal completion checks the current access/work/view lifetime
before dispatch; its original bytes remain available only through explicit
authenticated recovery.
Earlier formats/exports, attribution, one-answer and
restricted participant scope remain intact. Reconstruction preserves destination
history without reactivating grants. These are Web consumer semantics, not global
rejection, a dependency graph, native acceptance or execution authority. The
[ordinary Web guide](../../apps/web_planning/README.md#reconsider-an-existing-returned-file-use-1593)
owns bounded API/client use, compatibility and rollback.

#### Request-scoped Web participation (#1589)

An opt-in operational grant binds a separately verified ingress email to one
immutable Web request, selected original file occurrences, disclosed brief and
return conditions, observed save base and finite expiry. Possession of a link or
setup is not authorization. Every participant operation rechecks identity,
request/material/action scope and current access; the atomic return INSERT also
checks grant expiry/revocation and the frozen base. Later revisions never
substitute a newly selected basis. Stale writes refuse; permitted original reads
remain historical. The existing exchange writer owns one-answer, idempotency,
exact bytes and atomic persistence, independently of native stores.

The Web storage author and contributor are distinct: new return revisions retain
a grant ID, hashed normalized email reference and actual authentication class.
Email control does not establish a named human, model identity or independent
judgment. Deliberate downstream use retains the contributor attestation and
exact source identities. New attributed returns/use and optional shared feedback
use v0.8; earlier revision/export bytes remain unchanged.

A return-use decision may include a deliberately shared explanation and next
action. The participant projection derives disposition and these fields only
from the authoritative committed decision, including a private destination's
commit. It excludes destination identifiers/titles/files, private reasons,
reported checks and unrelated notes; pagination must not disclose these either.
Unshared or unavailable feedback is not rejection. Feedback reads write no
readback, use or acceptance state. Revocation/expiry preserves committed history
while stopping server access. Source erasure does not erase a separate
destination's output and attribution. Exports omit access grants and credentials;
supported reconstruction revokes any retained grants atomically and never
reactivates them. Imported attribution is attestation, not renewed access or
independent verification. The [Web operational contract](../../apps/web_planning/README.md#request-scoped-participants-and-shared-feedback-1589)
owns activation, local recovery, ingress and rollback details.


An authenticated original recipient may use a recovery-only entry after expiry,
revocation or source erasure to download an existing browser-local pending return.
This exposes no server request, file, feedback or save outcome, performs no write,
and grants no renewed access. Unknown submission status remains unknown.

#### Selectively published real-project requests (#1641)

An optional operational publication binds an explicitly authored public summary
to one saved Web request, the observed work head and an existing scoped recipient
grant. The authenticated owning project supplies issuer attribution. Publication
creation atomically checks ownership, exact request/current basis, live response
authority and erasure. A retained publication UUID reconciles uncertain creation;
identical replay returns the same publication, altered replay refuses, and a
read-only absent observation neither creates nor cancels an effect.

Anonymous HTML and JSON expose the same allowlisted public material and source
reference, never a full work envelope, private file bytes or recipient identity.
Publication is an authored claim, not verified truth or universal actor identity.
Public reading and URL possession grant no participation, execution, contact,
spending or commitment authority. The linked existing recipient path retains
its own authentication, exact request-bound return and origin check/use/feedback.

The disclosed snapshot never silently tracks newer private text. Current reads
distinguish active, stale and answered requests; an answer is not checked use.
Withdrawal, expiry, erased source or unavailable response authority removes the
selected material from service. It does not recall outside copies. Operational
records remain outside revision exports; reconstruction revokes the selected
project's publications with its existing grants. No Core kind, accepted state,
new work-revision format or native synchronization is introduced. The
[Web public-request guide](../../apps/web_planning/README.md#selected-public-project-requests-1641)
owns bounded APIs, activation, source retention and rollback.

#### Applications to an existing public request

An owner may open intake for a selected publication backed by an existing
recipient grant. The optional intake descriptor points to a verified applicant
entry. Application identity binds only an offer, its exact publication material
and its own status. It confers no project membership or source disclosure.
Each applicant has one durable record per publication. The owner controls
intake with versioned operations and reviews offers within that publication.

Approval freezes an individually selected disclosure in a new ordinary
recipient grant. The decision and grant commit together while the publication,
original grant, owner mapping, request, expected head, application expiry and
answer state still permit it. The first committed answer consumes the one
response opportunity shared by all grants for the request. The owner can
pause intake while independently issued grants continue under their own
expiry and revocation. Exact operation reconciliation never renews authority.

Application and decision records belong to operational storage. Revision
exports carry the authored work and file history. Reconstruction invalidates
the selected project's actionable applications and revokes its grants while
retaining decision history. The [participation application guide](../../apps/web_planning/README.md#apply-to-participate-in-a-public-request)
defines the bounded cohort, reader and owner actions, and activation controls.

#### Independent private Web projects (#1627)

An explicitly enabled admitted-principal entry separates the installation's
configured legacy owner from ownership of newly created private Web projects.
Verified ingress identity and an admission list precede creation/selection;
the default remains the legacy owner-only deployment. Each mapping retains its
own stable author reference and immutable scope. The authenticated principal
must own the selected project on every ordinary read/write. A page/client carries
an explicit project selection, while CSRF, signed tickets and downloaded task
setups bind the same scope; selection cannot retarget a pending operation.

Project creation commits its mapping and an ordinary initial planning work in
one transaction. Its purpose, source-attributed interpretation, unresolved work
and next action use existing definition/selected-note owners. The mapping's
continuation pointer opens that work's current revision; subsequent edits,
history, source reuse, exports and uncertainty reconciliation remain ordinary
Web operations. No parallel current-state record, new Core kind, accepted-state
semantics or native synchronization is introduced. An erased continuation stays
unavailable. Initial source labels are authored attribution, not proof that an
external source was inspected or verified.

Fresh sessions of the same currently admitted authenticated principal use the
stored project author reference, never a new executor identity. Historical
authors are not rewritten. A different principal's delegated succession remains
outside this slice. W1 separately resolves the exact request grant and verified
recipient to its source project; that grant, return or decline does not own the
recipient's independent project lifecycle.

Schema 5 preserves the existing mapping and every sealed revision/file byte
while admitting multiple mappings. Reconstruction's atomic empty-store guard and
retained-grant revocation are now selected-project scoped; populated unrelated
projects neither prevent recovery nor lose data/access. Erasure tombstones still
prevent resurrection. Exports retain their formats and exclude the operational
directory and grants; recovery also needs the independently retained matching
mapping/author. The [Web guide](../../apps/web_planning/README.md#independent-private-projects-opt-in)
owns entry/API/client limits, quiesced migration, backup requirements and the
non-destructive owner-only rollback posture. This is the first W2 entry slice,
not whole-W2, delegated succession or independently hosted adoption acceptance.

#### Cross-project Web contribution ownership (#1630)

An active request grant resolves source project A independently of the
recipient's selected project. B must be owned by the same authenticated
recipient and distinct from A. Neither a caller-supplied project/work identifier
nor a downloaded setup retargets that grant. The existing participant and
exchange writer remains the authority for disclosure, expiry/revocation,
immutable source basis, cumulative one-answer admission and exact replay.

B may deliberately retain selected disclosed originals as its own ordinary work.
The first v0.11 revision seals A's original project author/request, disclosure
fingerprint, brief, conditions, expiry and selected file occurrences alongside
exact copied bytes. This is historical provenance, not a live grant or evidence
that the source is still available, current or accepted. The INSERT rechecks the
active source grant and source existence. B's later authored revisions preserve
the initial record while permitting its own judgment, material and next action.
No source correction silently replaces previously retained material.

B deliberately returns selected files from one exact current saved revision.
The same atomic exchange writer rechecks A's frozen base and grant and B's source
head; it retains project author/work/revision/file-selection attribution without
copying private B notes, definitions or other files. These return/use records
use v0.11 while older seals remain unchanged. The existing checked-use writer
records A's reported checking, saved output/adaptation and disposition distinctly.
Only deliberately shared disposition/explanation/next action enter feedback;
private destination identifiers, titles, files, checks and reasoning do not.

Unknown retention/return delivery must reconcile the original operation before
replacement. Readback is not another write or allowance. B's independent work and
already committed source/destination bytes survive non-use or grant expiry and
revocation, which stop future source access. Exports/reconstruction preserve
historical attribution but never recreate an operational grant. No new Core
kind, native synchronization, execution authority, grant table or migration is
introduced. The [Web contract](../../apps/web_planning/README.md#cross-project-contributions-1630)
owns the ordinary browser/client surface, retained-file limits and rollback.

#### Scoped Web work succession (#1628)

The first successor role, `continue-work-v1`, delegates a bounded read/append
surface for one existing work to a separately authenticated, already admitted
principal. The immutable operational grant binds workspace, project, work,
issuer, recipient, unresolved obligation, expiry and cumulative update limit.
The owner explicitly discloses that work's full history and attachments, including
recorded reference metadata. Related work IDs do not grant access to their source
histories or files. Changing a browser, model or session cannot renew the grant.

A successor reads the existing purpose, attributed sources, selected materials,
prior updates and outstanding obligation, then records a report and next action.
The new v0.10 envelope copies the prior definition, sources, relations and files
exactly and adds `continuation` attribution. Project ownership and the stable
project `author_ref` remain distinct from the executing `principal_ref`, issuer
and grant ID. Neither earlier authorship nor earlier envelope bytes change.
Reported findings remain claims; this grants no Core acceptance, native sync,
model call, external effect, subdelegation, erasure or editing of selected work.

Both Browser and agent/client writers use the same exact predecessor and request
identity. Unknown delivery is reconciled by reading committed effects; another
session must not infer failure or a renewed allowance. The INSERT atomically
checks live grant scope, revocation, expiry and remaining updates, including when
revocation races a previously admitted request. Reads recheck access before
returning data. Revocation removes future disclosure/write rights, preserving
committed contributions and obligations for authorized readers. Expiry or an
exhausted update allowance is not a judgment that the work is complete.

Operational schema 6 retains existing data bytes and adds only the grants. Full
v0.10 work exports carry historical attribution but no live grants or credentials.
Selected-project reconstruction revokes existing grants as part of the same
transaction. Imported attribution is not live permission. The
[Web guide](../../apps/web_planning/README.md#scoped-work-succession-1628) owns
ordinary entry, bounded API/client operations and compatible rollback.

### 13.6 Explicit portable Web source admission (#1475)

The [local handoff](../WEB_EXPORT_NATIVE_HANDOFF.md) directly reuses the Web v0.3
export validator before admitting explicitly selected current-revision UTF-8
text into an exact registered/configured native project. One existing external
transaction stores original-byte materials, an attributed experience and a
selected-source corpus, including operation replay and whole-group bound checks.
No Core state, native work, table/index or cross-project share is created.
Web work/revision/export/file bindings and supplied author/source time remain
attribution; native ingestion time is separate and meaning/adoption stay unknown.
Conflicting operation reuse and stale Web/native bindings refuse atomically.
Later Web changes do not recall already downloaded/imported bytes; this adds no
mirroring, reverse synchronization or erasure guarantee. Existing native access,
correction, withdrawal, retrieval and recovery owners retain their meaning.

## 14. Zero-Model Mode

다음 path는 모델 없이 테스트되고 지원되어야 한다.

```text
project creation/read
state and Claim query
Evidence registration
RunReceipt write
proposal creation
ReviewDecision
StateTransitionReceipt
Current Working Perspective deterministic projection
timeline and lineage
portable export
recovery backup/restore
```

모델 호출 불가 시 candidate enrichment만 비활성화하고 Core continuity는 유지한다.

### Recovery control and exact observations

Recovery product v2 separates admission/status from full validation. Authenticated
local admission binds a caller-retained UUID and server epoch to application
scope, fixed operation kind, exact request material, and (for verification) the
selected backup identity/binding. A private bounded `augnes.recovery-requests.v1`
sidecar records acceptance before dispatch. It is operational metadata, not an
application Core record, work receipt, execution grant or semantic acceptance.
The 64-entry history does not automatically evict or redispatch requests. Exact
replay returns the original operation; changed material, unknown epochs and
unavailable history refuse. Capacity exhaustion requires separate reviewed
history maintenance, not automatic deletion or epoch rotation.

An active-operation or changed-target refusal may record `not_admitted` only
after checking the current epoch and absence of an earlier exact request ID.
It occupies the same bounded history, with no acceptance time, worker or result.
Exact replay preserves the refusal. A normal status read must match its retained
request material before the page permits a deliberate new request using current
choices; reload follows that same read. Generic refusal, ID/material conflict,
uncertain persistence and missing history do not prove non-admission. This path
does not confirm a checkpoint or authorize restore/update.

One supervisor-owned child executes complete backup creation or exact existing
backup verification. It uses the existing validators, publication, retention and
bookkeeping owners. Its 120-second deadline is separate from the unchanged
five-second HTTP deadline (the incident's historical complete span was 34.672s,
not measured subphases). Owned-tree settlement precedes terminal recording;
publication alone, missing output and incomplete bookkeeping cannot be success.
An independent child watchdog bounds orphan execution. Startup checks retained
worker identity/group settlement before classifying interruption; it never
replays an unfinished request. Existing backup-journal reconciliation stays with
its explicit lifecycle owner.

Packaged admission verifies the bounded bootstrap bytes against the running
build's manifest and hands those bytes to a fixed child trampoline. It does not
execute the mutable worker path before preflight. The child still performs the
complete fresh package/native preflight and loads the verified in-memory
supervisor/validator. Bootstrap hashing is launch integrity, not cached backup
validation. Pre-capability package manifests remain valid without the additive
worker files; they do not thereby acquire the new operation capability.

Status reads bounded metadata only, including historical observations. They do
not inspect databases, reconcile, adopt, retain/delete backups or clean operation
write residue. A completed exact result identifies the operation, target,
verification time and available validator/runtime provenance; source SHA
attestation is not invented. Target metadata binds handoff and detects ordinary
replacement/change, but is not a verification verdict or perpetual freshness
claim. A new Verify request always runs complete validation. Restore/update
remain separately authorized and revalidate their selected target at execution;
metadata-only inventory and accepted/running requests do not unlock them.

Existing backup manifests and historical operation records keep their v1 meaning.
Older runtimes do not support correlated v2 admission/results; no backward
consumer compatibility is claimed. Installation, a fresh real verification and
operational adoption remain separate from disposable candidate-runtime tests.

---

## 15. Compatibility and Versioning

### 15.1 independent versions

```text
Core Protocol vN
DB Schema vN
OpenAI Adapter vN
Generic CLI Adapter vN
Inspector vN
Lab Experiment vN
```

전부 하나의 `Augnes v0.1` 버전으로 묶지 않는다.

### 15.2 compatibility mapping

기존 objects는 다음처럼 mapping할 수 있다.

```text
Historical Work Brief / handoff record
→ TaskContextPacket data-mapping input only

Historical canonical RunReceipt
→ provider-neutral read compatibility only

ExpectedObservedDelta / Reuse Outcome
→ EpisodeDeltaProposal subrecord 또는 feedback event

Operator Review Decision
→ ReviewDecision

Autonomy Contract / Autohunt grant
→ AutomationPolicy compatibility view
```

### 15.3 fail-closed

- 알 수 없는 protocol version
- capability mismatch
- expired context or grant
- source project mismatch
- unclassified egress
- secret-shaped material
- duplicate conflicting receipt

은 명시적인 blocked result를 반환한다.

---

## 16. Technical Invariant Checklist

- [ ] Core canonical schema에 vendor-specific 필수 field가 없다.
- [ ] 모든 durable record는 project identity를 가진다.
- [ ] ExternalRef는 canonical state key가 아니다.
- [ ] check/read/preview path는 durable write를 하지 않는다.
- [ ] proof 기록은 committed project state를 만들지 않는다.
- [ ] RunReceipt는 approval을 만들지 않는다.
- [ ] criterion assessment는 필수이고 strategic advantage transfer는 optional이며,
      둘 다 non-authoritative R6 assessment boundary에 남는다.
- [ ] strategic base/patch는 exact project, packet, applicable receipt, source
      fingerprint와 frame에 bind되고 stale-base reuse를 거부한다.
- [ ] source-less 또는 insufficient strategic material이 plan, Perspective 또는
      later context로 직접 올라가지 않는다.
- [ ] Decision과 Transition이 분리된다.
- [ ] projection은 source refs와 time basis를 가진다.
- [ ] adapter는 coverage를 과장하지 않는다.
- [ ] 모델 없이 Core closed loop의 핵심 경로가 동작한다.
- [ ] raw secret, transcript와 hidden reasoning은 기본 저장되지 않는다.
- [ ] duplicate event/receipt가 idempotent하다.
- [ ] backup과 restore가 checksum·refs를 보존한다.
