# Augnes Operator plugin install

## One ordinary local setup path

These steps set up the Operator and Companion on macOS. For Linux or Windows
source development, use the
[foreground source setup](../../README.md#local-source-setup).

1. From this repository root, register the repo-local marketplace and install
   the reviewed plugin once:

   ```bash
   npm run augnes:plugin:install
   ```

2. Explicitly install the Companion service for this checkout once on macOS:

   ```bash
   npm install
   npm --prefix apps/augnes_apps install
   npm run augnes:service:install
   ```

   From that same application checkout, read the running UI address:

   ```bash
   npm run augnes -- status
   ```

   When the runtime is ready and verified, open its returned `effective_url`.
   The port is selected at startup; service lifecycle status alone does not
   return this address. If no verified address is returned, run
   `npm run augnes:service:status` and use the
   [ordinary recovery guidance](#ordinary-use-and-recovery).

   Connect the intended local project in the Browser. If you want to use its
   protected Browser editors, run `npm run augnes -- access` from another
   terminal in the service checkout. For an installed healthy Companion with
   first-work access support, it verifies the existing service and prints one
   expiring token for that project's Browser unlock form **without stopping or
   restarting the runtime**. Unavailable access support refuses without repair
   or a lifecycle change. Only the separate standalone source/pilot path retains
   the historical stop, issue and project-scoped restart sequence. This token
   is local project review access, not execution or semantic authority. Do not
   place it in project files, prompts, issue comments, or verification evidence.
   Ordinary Operator reads and preparation below do not require this Browser
   token.

3. From Codex in a registered local repository, ask:

   ```text
   Resume this repository with Augnes.
   ```

The service setup is local user-session infrastructure for this exact physical
checkout. It starts only the existing supervised UI/Core and bridge, contains
no secret, grants no repository execution or semantic authority, and never
starts or resumes a managed run. Explicit stop and uninstall are reversible:

```bash
npm run augnes:service:stop
npm run augnes:service:uninstall
```

Explicit Stop is durable across login and LaunchAgent reload; only an explicit
Start returns the exact service to running; install/update preserves an existing
stopped intent. Augnes permits one
production Companion service per local user session. Installing or starting a
different checkout refuses without stopping, adopting, rewriting, or removing
the existing checkout service.

The guarded plugin setup uses the reviewed CLI `plugin marketplace list/add`
and `plugin add` surface (originally verified with Codex CLI `0.147.0`). The host
CLI version, Operator package version and Companion protocol/configuration
versions are separate identities. The installer checks the package manifest against its approved release
before changing the selected profile. Setup refreshes an already-installed local plugin
and verifies the cached manifest/proxy/service core/skills as one
reviewed copy, rejects a retained default `hooks/hooks.json`, and refuses any
silently retained older cache. The
plugin and checkout service installs are explicit setup actions. No fixed bridge URL or copied
user-level MCP config is required. The plugin manifest points to `.mcp.json`,
which starts `mcp/companion-proxy.mjs` as a per-session stdio server. Current
Codex plugin/MCP support recognizes the reviewed `mcpServers` manifest pointer
and the standard `command`, `args`, and `cwd` server fields used here.

The plugin intentionally bundles no automatically discovered
`hooks/hooks.json` and declares no manifest hook entry. Installing it globally
therefore provides only its skills, MCP server, and default prompt. The trusted
Augnes checkout owns its operator hooks in `.codex/hooks.json`; their commands
resolve scripts from `git rev-parse --show-toplevel` and contain no user-local
absolute path. `PreToolUse` observes only shell commands and denies a small set
of direct high-confidence authority violations. No `Stop` hook is registered,
so an automatic continuation cannot replace or condense the assistant's
final answer.

When shipping changed proxy or skill content, bump the manifest version and
the reviewed version in `scripts/augnes-operator-plugin-setup.mjs` together.
Equal version labels alone do not prove equal cached bytes or a loaded client's
tool inventory. A supported runtime schema difference alone is not a defect;
the existing compatibility checks decide. When adopting a reviewed update,
use the normal installer and start a new Codex conversation so
the proxy, skill, and default prompt all come from the same reviewed version;
the trusted checkout supplies project-local hooks separately. Setup
verification fails closed if another cached version or a cached default hook config remains
effective. These are explicit setup/update steps, not a remedy to repeat for
every connection failure. An existing conversation may still hold its old proxy
and skills after the cache changes. Candidate source tests do not establish
that a new Codex conversation loaded the candidate.

## Ordinary use and recovery

With the host already authenticated and the service/plugin set up:

1. Ask **“Resume this repository with Augnes and read the saved notes.”** Use
   the intended registered project folder. Operator resolves the project and
   obtains its current snapshot through ordinary readers.
2. Ask for a specific permitted change. Inspect the preview, save within that
   authorization, then Resume and read the saved definition and selected notes.
   This does not start another model or managed worker.
3. Reopen the same project in a new conversation and ask to Resume/read again.
   Check the project name, saved text and revision. Do not paste old bindings
   or reconstruct missing work from conversation memory.
4. On a connection problem, preserve the result and use the supported action
   below. If a save may have committed, reconnect and Resume/read the saved
   outcome **before any replacement write**. Preview again only after an
   explicit decision based on that readback; never silently rebase or retry.

| Observed result | Meaning and one supported next action |
| --- | --- |
| Operator tools absent from this client's inventory | The client has no callable Operator entry; this says nothing about model login or Companion health. Check the host's installed/enabled Augnes Operator entry. If setup is missing, use the one-time setup above; after a verified reviewed refresh, open a new conversation. |
| No verified Companion, generic transport failure, or `companion_unavailable` | The cause is unknown. Read `augnes_companion_lifecycle_status` for the application/service checkout (or `npm run augnes:service:status` there) and follow its one offered action. Do not infer a login failure. |
| `companion_channel_refused` | The private Augnes channel was refused, independently of host model login. Read the service's lifecycle status; do not substitute a Browser token or copy credentials. |
| `companion_identity_changed` | The connection's runtime identity changed. Read lifecycle status before an explicit fresh Resume; preserve any pending save for readback. |
| `companion_service_configuration_version_stale` or an invalid/incompatible response | The loaded reader cannot establish compatibility. Compare current source status with the installed/cache/loaded client before choosing a reviewed update. A stale reader is not proof the service needs reinstallation. |
| Browser `operator_session_scope_mismatch` or expired/revoked local access | Keep the original project tab and its draft. Unlock that exact project through the normal local review access flow. Another project's token cannot authorize it. |
| `refresh_required`, `preview_changed`, or a source-currentness conflict | Keep the draft. Resume/read the current saved work and explicitly compare it before preparing another preview. |
| `save_outcome_unknown` | A write may already have committed. Resume/read to reconcile the actual saved outcome; do not send a replacement save. |
| Explicit managed-run `codex_not_authenticated` | The managed adapter actually observed missing host authentication. Sign in through the supported Codex host login flow before a separately authorized managed run. This is not a prerequisite for ordinary Operator reads or preparation. |

Browser drafts are retained in their owning tab's memory while access is
unavailable; keep the tab open or copy the text. Cancelling recovery grants no
access and saves nothing. The Operator does not own a durable unsaved draft:
retain the proposed text in the current client. Saved history remains in Augnes.
Managed execution still requires its separate attachment, Browser confirmation
and execution grant. Connection recovery creates none of these permissions.

## What the proxy does

The per-session proxy exposes `augnes_companion_lifecycle_status` even when no
Companion exists. It returns bounded service and exact-checkout relation state.
For one already-installed exact startable service,
`augnes_start_companion_service` may perform one reversible runtime start and
wait for exactly one verified Companion. It cannot install or rewrite a
service, accept a command/label/executable, run repository commands, write
project files, create work, start or resume a managed run, call a provider, or
change semantic state. The fresh flow is status, at most one start, then at
most one `augnes_resume_repository` call; no loop or fallback reconstruction is
allowed.

The proxy scans only application-owned Augnes runtime-manifest locations (or a
single explicit test manifest), then verifies:

- a regular bounded manifest and its separate generation-bound
  `companion-access.json` channel record;
- supervisor and child process liveness;
- runtime contract, generation, instance, and repository/application identity;
- bridge `mode=http` and `live_core_status=ready`.

Exactly one verified live Companion is required. Zero or multiple candidates,
stale/foreign identity, recovery mode, mock mode, or a changed port/owner fails
closed. Mutating Operator tools additionally require public UI health outside
recovery mode before using their exact route. For the read-only
`augnes_resume_repository` tool, the proxy instead calls the strict UI/Core
repository-continuity route directly; that route owns UI identity and recovery
validation. The proxy validates its runtime identity headers and exact response
contract and formats the MCP tool result. It does not act as a partial HTTP MCP
client or treat a temporarily busy redundant health preflight as continuity
unavailability. The supported supervisor
`AUGNES_RUNTIME_STATE_DIR` override is
forwarded as a path hint and receives the same verification. The proxy is not a
daemon, supervisor, database owner, or fallback data source.

The explicit `augnes_read_repository_work_sources` tool uses that same private
Companion channel to read the current packet's selected notes. Supply
`repositoryRoot` and `expectedSnapshotBinding` from repository Resume. No
Browser login/token is required for this read; Browser authentication and
mutation controls are unchanged. See the
[source-read contract](../../docs/CODEX_CURRENT_CONTINUITY_V0_1.md#explicit-current-work-source-read).
To choose which current notes to open, use the same tool with
`sourceSelection: { mode: "inventory" }`. It returns source metadata and text
sizes without note bodies. Then pass
`sourceSelection: { mode: "selected", sourceBindings: ["<returned source_binding>"] }`
with the same Resume binding to open exact whole notes. Both views support
`includeWorkDefinition: true`. Omit `sourceSelection` for the existing complete
read when every note is useful. The response identifies its coverage; inventory
metadata is not a substitute for reading the relevant source. Each call still
validates all notes locally, so compare both calls when assessing delivery cost.
For a numbered reference, `sourceSelection: { mode: "follow", step: {
from_source_binding, reference, to_source_binding } }` returns the chosen whole
note and its lookup path. See [saving a path with a reviewer’s citations](../../docs/EXECUTION_CHOICE_USAGE.md#following-a-reference-in-a-review).
If the loaded client lacks this tool, compare it with the reviewed installed
package before an explicit update. The Companion UI must support the requested
contract through its normal lifecycle. Candidate qualification in a disposable runtime does not
update the installed production plugin/service or establish rollout.

The separately authorized `augnes_preview_repository_work_revision` and
`augnes_save_repository_work_revision` tools add only bounded prepared-work
editing over that authenticated channel. Preview does not write; save invokes
the existing atomic revision owner with exact snapshot/content binding. No
Browser token is issued or transferred. See the
[revision contract](../../docs/CODEX_CURRENT_CONTINUITY_V0_1.md#explicit-preview-and-save-of-prepared-work).
Only an explicitly adopted reviewed update changes an installed client's tools.
Testing candidate code never refreshes the production installation implicitly.

The same verified Companion exposes the CDX2B2A tools
`augnes_prepare_repository_execution`,
`augnes_validate_repository_execution_attachment`,
`augnes_adopt_repository_execution_root`,
`augnes_preview_repository_execution_root_rebind`,
`augnes_rebind_repository_execution_root`, and
`augnes_preview_repository_execution_attachment_revocation`,
`augnes_revoke_repository_execution_attachment`. They persist only node-local
trust and attachment metadata. They never Start a host, create or consume a
managed run, run repository commands as product behavior, or write project
files. Legacy adoption, root rebind, and revocation require exact expected
state and a one-time grant produced by an explicit same-origin Augnes Browser
confirmation. The Browser uses a bootstrap-derived HttpOnly decision session
and an exact request-bound one-time nonce; the MCP proxy, runtime manifest, and
Companion access record do not expose either capability. Forged Browser-shaped
headers, a model-supplied literal, or a tool annotation cannot issue a grant.

For a client that uses the 2026-07-28 MCP Tasks extension, the
[managed delegation Tasks profile](mcp/managed-delegation-tasks/README.md)
exposes one Browser-granted repository run over a dedicated stdio connection.

CDX2B2B adds `augnes_request_repository_delegation`,
`augnes_start_repository_delegation`, and
`augnes_cancel_repository_delegation`. Request creates one exact start decision
but no run. For `decision_required`, the user confirms the exact request in
the Browser-only decision session. Repeating the same request returns the
same fingerprint and reports `granted` in both the preparation and its
`decision_request`. Verify those fields before calling Start separately.
The `next_action` field identifies the next step. Only a new request sets
`authority.decision_request_created`. A changed target requires fresh
confirmation.
Start atomically consumes that grant and one prepared attachment into one
managed run, then rechecks physical root, worktree, database state, adapter,
capability, and execution envelope before the first worker invocation. Exact
replay returns the same run and launches nothing twice. Cancellation is bound
to the exact attachment/run and creates no semantic decision. Use
`augnes_resume_repository` for current status, result, receipt, and review
continuity. For attachment-backed runs it also returns the one canonical
read-only resume-eligibility projection and last confirmed operation summary.
`resume_ready` allows an explicit same-run request. A fresh session needs
only the registered folder. No attachment preparation or Browser project
switch is needed.

1. Read `augnes_resume_repository` with the absolute `repositoryRoot`. For
   `resume_ready`, pass that same `repositoryRoot` and the returned
   `resume_request_binding` as `expectedResumeRequestBinding` to
   `augnes_request_repository_resume`. The binding identifies the exact
   checkpoint and grants no authority. Existing callers with both
   `workspaceId` and `projectId` can still use that pair alone.
2. Have the user confirm the exact Resume card in Browser. Repeat the same
   request and verify that `decision_request.request_fingerprint` is unchanged
   and both `status` and `decision_request.status` are `granted`.
   Stop if the binding is absent,
   stale or refused, or if the request changed. Refresh the folder read before
   requesting a new decision.
3. Call `augnes_resume_repository_delegation` using the confirmed response.
   Use `decision_request.workspace_id`, `project_id`, `request_fingerprint`
   and `grant_fingerprint` from that decision, plus the returned run,
   attachment, attachment binding, expected state, controller generation and
   run control revision. The MCP proxy cannot issue or confirm a grant.

Resume preserves the same run, consumed attachment, execution envelope and
provider thread via `thread/resume`.
Exact replay starts no second controller. Pending approval remains
`approval_pending`, and uncertain effects remain `reconciliation_required`.

The start decision permits bounded reversible local work inside the exact
repository root. It does not grant arbitrary command network access,
dependency downloads, push/GitHub, injected Browser/Companion/provider/
database/runtime/OS credentials, outside-root secret material,
release/deployment, publication, or semantic result acceptance. Files already
inside the repository remain in repository read scope; no content-based secret
unreadability is claimed. A later NativeHost operation
approval is separate from Start; ReviewDecision and Transition are separate
from both.

Cancellation uses the immutable consumed attachment/run binding rather than
current execution eligibility. It can still signal the exact owned controller
after packet, work, root, baseline, worktree, or Browser-selection drift. If
the controller is absent it reports disconnected reconciliation and does not
start or resume anything. Exact Start replay reports the run's actual state;
`worker_started` is true only when that specific request started the worker.

## Supported and unsupported surfaces

Supported: local Codex, local filesystem checkout, installed Augnes Operator,
and the existing local supervised Companion.

Not claimed: automatic plugin installation, remote Codex filesystem access,
ChatGPT/mobile repository attachment, remote nodes, current-session workers,
automatic resume after controller loss or Companion startup,
continuous/multi-agent automation,
Linux product filesystem/runtime proof, Windows 10 managed delegation, or Windows
packaging. PR #117 is filesystem-verified on macOS; Linux has adapter contract
coverage only. CDX2B3A source-runtime attachment admission has exact Windows 10
proof at checkpoint `374a582b` and exact Windows 11 proof at pre-integration
checkpoint `567c9bbb`, both on x64 local fixed NTFS. The integrated head is not
claimed as Windows 10 exact-head verified without a rerun there. The current
package builder refuses Windows, so packaged Windows preparation remains
fail-closed. CDX2B3B verifies the Windows 11 x64 source attachment path.
Start and explicit same-run Resume also require a matching worker target.
The current production pin is macOS arm64, so Windows cannot start or
resume a managed worker. Windows tests with an injected adapter cover
the execution contract only. A Codex
build without plugin `mcpServers` support
must be upgraded or use an explicitly configured direct test connection; the
product docs do not pretend that limitation is solved.

CDX2B2A's node-local baseline detects same-path directory replacement, and its
separate admission/attachment remain bound to repository A when Browser selects
B. The unchanged CDX2A projection still reports A inactive and closes its own
Start eligibility. The Windows candidate never turns a path-only or mocked
observation into readiness and does not expose volume serials or file IDs.
Windows 10 and packaged Windows managed Start remain unavailable.

## Security and authority

Do not add secrets to plugin files. The narrow proxy credential is generated by
the existing supervisor, is not a supervisor control or child-ownership token,
and is never returned by the tool. Results exclude database
paths, ownership tokens, credentials, cookies, provider configuration, private
controller material, and unrelated projects.

Continuity is read-only. Attachment preparation writes only canonical local
metadata. An explicitly Browser-confirmed CDX2B2B Start may create/control one
exact managed run and its envelope-bounded local repository effects. It cannot
change Browser selection, call GitHub, push, merge, release, deploy, publish,
create semantic approval/Decision/Transition, accept state, or close work.

## Verification

```bash
npm run test:codex-companion-discovery
npm run test:augnes-operator-plugin-setup
npm run test:codex-repository-continuity
npm run test:windows-physical-root-identity
npm run test:repository-managed-delegation
npm run test:operability:supervisor
npm --prefix apps/augnes_apps run typecheck
```

`test:windows-physical-root-identity` is platform-neutral parser, native-source,
failure, migration, and privacy coverage; it explicitly is not deciding
Windows filesystem evidence. `test:codex-companion-discovery` is a synthetic
discovery/contract harness.
`test:operability:supervisor` is the real source-runtime test: it starts the
actual supervised UI/Core and bridge, invokes the actual stdio proxy with the
official MCP stdio client, registers disposable repositories through canonical
onboarding, defines and revises work through the production work owners, and
uses the real Browser session/challenge/grant routes. It proves the revised
binding refreshes, consumes one exact attachment, starts one managed
deterministic worker while Browser selects B, performs one bounded fixture edit
and check in A, records the RunReceipt and pending-review proposal, returns the
same run on exact replay, and cleans every owned process and port. Provider and
proxy request counts remain zero. Neither test is described as a genuine
model-mediated Codex conversation. The current
Codex CLI has no provider-free direct `tools/call` command, so automating that
final conversation would require a separately configured model/provider
invocation.

Explicit different-task preparation adds `augnes_preview_repository_new_work`
and `augnes_prepare_repository_new_work` on the same private mutation channel.
The complete definition and explicit kept/omitted/new notes are reviewed before
atomic save; no predecessor execution, completion, approval or grant is inferred.
Normal Resume/source read and Browser reconstruct the resulting task, and normal
note revision remains available. See the same preparation contract above. These
tools require the matching merged runtime/plugin and separately authorized
installation; candidate tests do not install or change production work.
