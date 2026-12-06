# Agentic-web integration development before official contact

**Status:** registered development plan, 2026-12-06; implementation and new
runtime observations are not reported by this document.
**Audited source:** `7b1de6aa5b16718e908d4d5bdef69601898344ad`.

The user selected the integration development below to precede official
standards-community contact. This note records that task sequence under the
existing P2 and client/public-participation owners. It is supporting planning
material; the [active authority map](../00_AUGNES_VNEXT_DOCUMENT_INDEX.md) and
its product, protocol, sequencing and evaluation owners remain authoritative.

[Evidence preparation #1804](https://github.com/hynk-studio/augnes/issues/1804)
and [documentation Draft PR #1805](https://github.com/hynk-studio/augnes/pull/1805)
connect this work to the [dated evidence inventory](./AGENTIC_WEB_STANDARDS_PREPARATION_2026_12_06.md)
and [unsubmitted contribution drafts](./AGENTIC_WEB_CONTRIBUTION_DRAFTS_2026_12_06.md).
The documentation PR does not close the runtime issues.

## Registered work and ownership

### Core development

| Issue | Concrete outcome | Existing owner and relationship |
| --- | --- | --- |
| [#1806](https://github.com/hynk-studio/augnes/issues/1806) — WebMCP output and registration | The existing current-work tool has a schema/serialization contract and observable registration readiness/failure. | P2 #1212; historical actual-host evaluation stays with #1273. |
| [#1807](https://github.com/hynk-studio/augnes/issues/1807) — File-return outcome lookup | A current authorized caller can inspect an existing operation by request key without reconstructing file bytes or an edit. | #1790 participation, #1654 client integration, #1212 interfaces. |
| [#1808](https://github.com/hynk-studio/augnes/issues/1808) — Equivalent-operation result profiles | One or two genuinely identical operations preserve facts, errors and recovery meaning across their selected text/structured consumers. | #1212 and #1654; extract only demonstrated shared responsibilities. |
| [#1809](https://github.com/hynk-studio/augnes/issues/1809) — Participant-page WebMCP reads | The authenticated participant page exposes permitted assignment/files, own return and shared feedback to a supported browser agent. | #1212 and #1790; new-route observations remain distinct from #1273's original campaign. |
| [#1810](https://github.com/hynk-studio/augnes/issues/1810) — Additive modern MCP profile | One named compatible client/transport can use the selected operation through the 2026-07-28 profile alongside existing paths. | #1654 and #1212; SDK and Augnes responsibilities are explicit. |

### Conditional integrations, also tracked

| Issue | Technical entry condition | First bounded delivery |
| --- | --- | --- |
| [#1811](https://github.com/hynk-studio/augnes/issues/1811) — MCP Tasks | A real operation outlives a connection, and a supporting client is selected. | One durable operation handle, authorized status/result retrieval and applicable input/cancellation behavior. |
| [#1812](https://github.com/hynk-studio/augnes/issues/1812) — Experimental MCP files | A real transfer need, supporting client/server pair and pinned draft revision exist. | One file workflow with separate transfer, completion, application-save and recovery observations. |
| [#1813](https://github.com/hynk-studio/augnes/issues/1813) — Remote participant authorization | A concrete remote HTTP MCP client and permitted operation are selected. | Supported identity acquisition, transport validation and existing project/work/file grant enforcement. |

Additional local-model/framework consumption continues under
[#1654](https://github.com/hynk-studio/augnes/issues/1654), using the result and
protocol work when applicable. A broad tool-discovery benchmark remains a later
research candidate; existing selective source reads are already implemented.

## Development order

1. Start #1806 and #1807 as independent bounded changes. They address a current
   browser contract and an application recovery cost respectively.
2. Apply #1808 to an existing equivalent operation pair or the new lookup's
   consumers. A small shared contract can land with its first real consumer;
   neither #1806 nor #1807 waits for a repository-wide refactor.
3. Add the participant-page reads in #1809. Assignment/file/feedback reads can
   use existing readers; a new operation-status tool waits for #1807. Reuse
   relevant output/registration conventions without coupling this Worker to
   the native operator current-work endpoint.
4. Select the compatible client and transport for #1810 and implement the
   corresponding modern profile. This selection can proceed in parallel with
   the earlier work. Actual domain handlers and result contracts are reused.
5. Evaluate #1811–#1813 against their technical entry conditions. Implement a
   selected bounded integration when the real operation/counterpart exists.
   Record missing counterparts or unnecessary capabilities precisely instead
   of manufacturing a workload or silently claiming support.

These relationships are task dependencies, not a new global roadmap. The
conditional items are not permission requests for routine method choices.
Contributors can select methods and focused checks within the assigned scope,
existing authority and cumulative resource limits.

## Source-grounded implementation boundaries

### Current-work output and registration

The [current adapter](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/lib/vnext/adapters/webmcp-current-work.ts)
already owns asynchronous registration disposal, separate invocation signals,
current-binding checks and late-read refusal. Its current descriptor lacks
outputSchema, and its callback returns JSON strings. Registration failures
currently abort the registration without exposing its outcome to the caller.

#1806 adds explicit output and registration observations to that boundary.
Registration itself must not read authenticated work. Existing meaningful
lifecycle tests remain applicable; a new generic lifecycle framework is not
part of the task.

[WebMCP #361](https://github.com/webmachinelearning/webmcp/issues/361) records
a string-encoding discrepancy between specification text and observed Chrome/
WPT behavior. The [Chrome updates](https://developer.chrome.com/docs/ai/webmcp/updates)
also document outputSchema and optional waitForToolsUntil. Match the schema to
the actual callback value and selected runtime encoding, and record the profile
tested. A readiness promise settling does not establish successful registration,
application-data readiness or actual agent consumption.

### Lightweight file-return recovery

[exchange-write.ts](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/exchange-write.ts)
currently reconstructs the full submitted revision, including file data, for
both save and resolve. The [stdio file adapter](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/augnes_apps/scripts/file-review-stdio.mjs)
likewise rebuilds an edit for check_only. Existing recovery works; #1807 makes
the narrower status question callable without the original bytes.

Reuse the existing operation record and grant/principal/work/contributor
binding. Keep the write/replay path's exact-body checks. The response must say
what it actually established: locating a persisted return record does not by
itself establish that every artifact was downloaded and revalidated. Unknown
remains unknown, and an operation key does not grant access or another write.

### Authenticated participant page

The target is apps/web_planning's `/participate/<grant-id>` served through
[recipient-worker.ts](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/recipient-worker.ts),
which supplies the verified public-recipient identity to the existing handler.
This externally reachable page remains authenticated and grant-scoped.

[participation.ts](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/participation.ts)
already has the context, selected-file, own-return and shared-feedback readers.
[handler.ts](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/handler.ts)
rechecks the active grant before returning participant data. Reuse that path.

The bounded text reader uses POST with CSRF/scope checks but performs a read.
Read-only tool semantics therefore do not require every underlying request to
be GET. In contrast,
[participation-client.js.txt](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/participation-client.js.txt)
initialization can reconcile a pending return and access its journal. Tool
handlers must use pure readers, not that initializer or its recovery actions.
Check zero application revisions/grants/returns and no journal changes; normal
authentication-cookie refresh is a separate session effect.

### Protocol and result profiles

[companion-proxy.mjs](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/plugins/augnes-operator/mcp/companion-proxy.mjs)
explicitly supports legacy 2025-06-18 initialization.
[llama-companion-stdio.mjs](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/scripts/llama-companion-stdio.mjs)
adds text presentation without adding version negotiation. SDK-backed Apps
paths retain their own transport responsibility.

The [MCP 2026-07-28 compatibility specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning)
and [changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
define the modern request metadata, discovery, result discriminators, extension
and cache requirements. #1810 implements one real profile; changing a version
string or advertising an unimplemented extension does not complete it.

#1808 shares only equivalent application results. Current-work context,
WorkBrief and source-navigation payloads have different meanings. Preserve
their owners, selected/omitted information, unknown currentness and actual
authority. Existing inventory/selected/follow readers are reusable assets.

The public recipient's WorkOS session and
[web-file-client.mjs](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/augnes_apps/scripts/web-file-client.mjs)'s
private Cloudflare Access credential are different. #1813 connects a selected
remote client through a supported flow, followed by the existing app grant
checks. In-page WebMCP can use its current same-origin session independently.

## Verification and completion evidence

Each implementation PR names its exact candidate, changed responsibility and
the evidence that answers the acceptance questions in its issue. Start portable
contract/server work in Cloud. Use a native browser or actual host only for the
observation that needs it, and retain its exact environment and limitations.
Preserve original failures, allocations, unknown outcomes and cumulative
budgets across handoffs. A method or protocol change does not reset a campaign.

| Evidence | What it establishes |
| --- | --- |
| Schema and renderer checks | The selected operation's important facts and statuses survive the declared output profile. |
| Scoped server/client recovery checks | The intended stored effect can be reconciled under current authorization without another write. |
| Native browser observation | Registration, encoding and invocation in the named native runtime. |
| Actual-host observation | The named host selected and used the returned result in the observed case. |
| Protocol/extension implementation test | The selected version, methods and client/server pair exercised their defined contract. |
| Independent product use | A participant's real task and use/non-use of a result; separately owned by #1776 and related work. |

No row automatically establishes the next. #1273's original current-work
campaign remains fixed and stopped as recorded; it is not expanded with the
new participant tools. A new-route observation keeps a separate scope and
record under the existing evaluation responsibility.

The [Tasks extension](https://tasks.extensions.modelcontextprotocol.io/specification/2026-07-28/tasks)
and [experimental files draft](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/blob/main/specification/draft/file-uploads.md)
keep their own lifecycle and support claims. Task completion, saved effects,
byte-transfer completion, verification and requester use remain distinct.

## Development-first contact boundary

The selected sequence is to complete the five core development items and their
applicable verification before official contact. For each conditional item,
record whether its real client/workload entry condition is met and what follows.
An applicable selected integration is completed within its bounded scope before
making a corresponding support claim. An unmet condition remains an explicit
follow-up, not fabricated compatibility or a reason to invent unnecessary work.

#1804 retains the evidence packet and first-contribution claim decision. Its
earlier observation that a historical implementation question can use existing
evidence is an evidence distinction; it no longer describes a route around the
user's development-first sequence. Before a later contact decision, link actual
completed work, remaining limitations and the conditional-item dispositions.

This registration/documentation pass performs no runtime implementation,
experiment, deployment, membership action, upstream submission or contact.
Runtime PRs remain separate reviewable changes. Merge and external-effect
authority follow the existing user assignments and repository rules.
