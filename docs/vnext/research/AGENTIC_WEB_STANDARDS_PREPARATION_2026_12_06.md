# Agentic-web standards participation: preparation

**Status:** supporting research and pre-contact preparation, 2026-12-06.
**Source baseline:** `hynk-studio/augnes` at
`7b1de6aa5b16718e908d4d5bdef69601898344ad`.

This note prepares a small, evidence-backed contribution about recovering the
outcome of interrupted agent-assisted work. It introduces no runtime capability,
protocol, implementation stage, or execution grant. The
[active authority map](../00_AUGNES_VNEXT_DOCUMENT_INDEX.md) and its owners retain
their responsibilities. New browser, model, or protocol experiments have not
been run for this note.

The preparation is tracked in [#1804](https://github.com/hynk-studio/augnes/issues/1804)
under [P2 #1212](https://github.com/hynk-studio/augnes/issues/1212),
with [public-participation design #1790](https://github.com/hynk-studio/augnes/issues/1790)
as related work. This is a supporting case under those owners, not a second
roadmap. The [companion contribution drafts](./AGENTIC_WEB_CONTRIBUTION_DRAFTS_2026_12_06.md)
are unsubmitted review material.

## Development-first sequence selected on 2026-12-06

The user selected the [integration development plan](./AGENTIC_WEB_INTEGRATION_DEVELOPMENT_2026_12_06.md)
to precede official contact. Core implementation issues #1806–#1810 and
conditional integrations #1811–#1813 are tracked there under the existing
owners. This evidence note supports that work; it does not report those
capabilities as implemented or make its historical-note option a shortcut past
the selected development sequence.

## Intended first contribution

The narrow question is: **after an agent loses a response, how can a later
authorized read distinguish an already committed effect from work that remains
unperformed?** Requester use of the result is a separate observation.

On 2026-12-07 we selected a historical application implementation note as the
proposed first contribution to [WICG Agent Interaction Measurement](https://github.com/WICG/agent-interaction-measurement).
The question is how a later, same-origin observation can confirm an initially unknown
outcome. [Augnes PR #1779](https://github.com/hynk-studio/augnes/pull/1779)
records that sequence for a single file return. Its existing record is
sufficient for this question. A paired browser comparison or a claim about a
protocol implementation would need additional evidence. The MCP files note is
a possible later use of the same case. Both drafts remain unsubmitted.

## Standards snapshot and contribution placement

The statuses below were checked on 2026-12-06. Recheck the selected discussion
before a later submission; these are dated observations.

| Source | Observed status | Preparation use |
| --- | --- | --- |
| [Agentic Web WG draft charter](https://w3c.github.io/charter-drafts/2026/agenticweb-wg.html) and [strategy #576](https://github.com/w3c/strategy/issues/576) | Draft; charter refinement remained open. | Context for browser capabilities, lifecycle and delegation. Do not describe Augnes as participating in an established WG. |
| [WebMCP report](https://webmachinelearning.github.io/webmcp/) | Draft Community Group Report dated 2026-12-04. | Separate page API behavior from the consuming host and application effects. |
| [Agent Interaction Measurement](https://github.com/WICG/agent-interaction-measurement) | Personal draft for proposed incubation. It already separates callback success from user outcomes. | Contribute delayed application confirmation as a concrete case, not the invention of that distinction. |
| [Measurement #1](https://github.com/WICG/agent-interaction-measurement/issues/1), [#2](https://github.com/WICG/agent-interaction-measurement/issues/2), and [WebMCP #398](https://github.com/webmachinelearning/webmcp/issues/398) | Existing discussions of attended/background interactions, asynchronous timing, and invocation correlation. | Explain the remaining application-outcome question and avoid duplicating their proposals. |
| [MCP files draft](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/blob/main/specification/draft/file-uploads.md), [PR #20](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/pull/20), and [PR #16](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/pull/16) | Experimental draft; completion-on-upload and conformance-test PRs were open. | Map the existing application case to transfer acceptance, tool completion and lost-result recovery. Neither PR is an accepted requirement. |
| [WebMCP #299](https://github.com/webmachinelearning/webmcp/issues/299) | Closed as not planned. | Preserve the existing separation between aborting a call and later application-state lookup; do not assume the original promise must deliver a late result. |

The WG draft's browser scope does not encompass all of Augnes's internal
continuity or every MCP transport. The first packet therefore explains one
observable boundary without proposing a general Augnes protocol as a web
standard.

## Evidence inventory and claim limits

The following are existing source or historical observations. The referenced
revision, environment, observer and result remain attached to each record.

| Evidence | Supported statement | Limit to preserve |
| --- | --- | --- |
| [Current-work adapter](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/lib/vnext/adapters/webmcp-current-work.ts) and [page registration](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/components/workbench/semantic-review/current-work-webmcp.tsx) | The Workbench has one native, read-only tool, `augnes_get_current_work_context`, bound to displayed current work and authenticated retrieval. | This page is separate from the public Worker file-return surface. No mutating WebMCP file-return tool is established by this source. |
| [Native qualification](../../verification/P2_3_1_NATIVE_WEBMCP_CURRENT_WORK.md) and [signal compatibility](../../verification/P2_3_1A_WEBMCP_INVOCATION_SIGNAL_COMPATIBILITY.md) | Historical native Chrome and deterministic-client checks exercised registration, discovery, invocation, stale refusal and lifetime behavior. | API availability and scripted invocation do not establish current actual-model selection or returned-result use. |
| [Direct-host evaluation #1273](https://github.com/hynk-studio/augnes/issues/1273) and [post-fix disposition](https://github.com/hynk-studio/augnes/issues/1273#issuecomment-5722823213) | The Desktop campaign selected the site tool, then failed during invocation. A compatibility fix was merged. | The original failure stays failed; the fallback answer is not direct site-tool result use. The actual callback arguments were not captured, and post-fix Desktop success remains unobserved in this record. |
| [File-return PR #1779](https://github.com/hynk-studio/augnes/pull/1779) and [tested browser scenario](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/web-planning-beta-browser.mjs) | A local production-path Worker/D1 test dropped the successful response after commit, then observed one save, one lookup and one attributed FILE return. Requester disposition and fresh-session reads were recorded separately. | Linux, Node 24.22.3, Chrome 158.0.8127.107, AuthKit test provider and controlled identities; `hosted_acceptance: false`. This is neither independent hosted adoption nor MCP files extension conformance. |
| [Hosted work-update #1712](https://github.com/hynk-studio/augnes/issues/1712) | A hosted work UPDATE committed before its response was dropped; the original request was reconciled. | This is a work-update observation, not the file-return test. Retain its own remaining fresh-session/expiry limits. |
| [File-review stdio](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/augnes_apps/scripts/file-review-stdio.mjs) and [file client](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/augnes_apps/scripts/web-file-client.mjs) | Application-specific operation keys, per-operation recovery state and lookup-only recovery exist in source. | These routes do not implement `io.modelcontextprotocol/files`; an operation key is not the draft's `requestState`. |
| [Continuation](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/continuation.ts), [store](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/store.ts), [return use](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/apps/web_planning/src/return-use.ts) and [receipt types](https://github.com/hynk-studio/augnes/blob/7b1de6aa5b16718e908d4d5bdef69601898344ad/types/vnext/run-receipt.ts) | Current grant checks and saved effect, verification basis and requester use have separate responsibilities. | Login attribution does not identify an independent model or human. A receipt is evidence, not approval or proof of usefulness. |
| [Local-model PR #1763](https://github.com/hynk-studio/augnes/pull/1763), owned by [#1654](https://github.com/hynk-studio/augnes/issues/1654) | A 9,594-token Qwen request exceeded an 8,192-token context before generation. Later observations changed several factors. | Later end-to-end success cannot be attributed to one intervention. These are not WebMCP discovery measurements. No new benchmark is required for the first packet. |

One specified response-loss sequence with no duplicate return does not establish
a general exactly-once guarantee. A blind retry using a new operation key can
create another effect while the first outcome is still unknown. Rejecting replay
of consumed continuation state can prevent repeated completion through that
state, but does not itself reconcile the first result or prevent a new logical
operation.

## Reproducing the historical file return

The [original run report](https://github.com/hynk-studio/augnes/pull/1779)
names Linux x64, Node 24.22.3, Chrome 158.0.8127.107, local Workers/D1 and a
WorkOS AuthKit test provider. Its [package manifest](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/package.json#L5-L8) requires npm 10 or 11. Use an
installed Chrome that can run headless and bind to loopback. Set
`AUGNES_BROWSER_EXECUTABLE_PATH` to its absolute executable path. The runner
creates its own temporary database, browser profiles and synthetic identities.
From an Augnes clone with an unused sibling path named `augnes-1779`, run the
following commands. [Dependency setup](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/apps/web_planning/README.md#run-and-build) ·
[Browser setup and suite command](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/apps/web_planning/README.md#capped-browser-beta).

```text
git fetch origin refs/pull/1779/head
git worktree add --detach ../augnes-1779 7fe1524e0743f3c9228fc56e35083ad2d322071f
cd ../augnes-1779
npm ci --no-audit --no-fund
npm --prefix apps/web_planning ci --no-audit --no-fund
node scripts/test-web-planning-beta.mjs
```

The [runner](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/test-web-planning-beta.mjs#L7-L34)
executes `access`, `browser` and `recovery` in order. The PR reports that all
three exited normally and cleaned up. The observations below come from that
run. This documentation review did not rerun it.

| Historical observation | What the original suite checked |
| --- | --- |
| Ordinary save in the local recovery suite | The service returned `saved` for a fixture participant's write. After a local D1 export and restore, the authorized reader recovered the original `Beta original.` and the correction `Beta return.` with its final CRLF byte for byte. A matching ordinary-acknowledgement browser run for the workshop notice was outside this suite. [Save](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/test-web-planning-beta-recovery.mjs#L110-L116) · [Readback](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/test-web-planning-beta-recovery.mjs#L147-L151) |
| Lost acknowledgement in the browser suite | The browser intercepted the participant's save at HTTP 200 and reset the connection. The page showed a pending return. Navigating to the same invitation in that session triggered one lookup. The counter recorded one save and one lookup, and D1 contained one attributed return. [Interception and counters](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/web-planning-beta-browser.mjs#L78-L104) · [Stored revisions](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/web-planning-beta-browser.mjs#L169-L187) |
| Later disposition and fresh reads | The requester deliberately saved a disposition. Across five sign-ins for three fixture accounts, the requester reopened that decision, the participant reopened the 38-byte original and 37-byte correction and saw the shared feedback, and the uninvited account received HTTP 403. [Inputs](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/web-planning-beta-browser.mjs#L12-L22) · [Readback and denial](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/web-planning-beta-browser.mjs#L133-L167) |

The [earlier trial on `a1b6c7d`](https://github.com/hynk-studio/augnes/issues/1776#issuecomment-7400836220)
recorded two entry failures. A first requester could not create a project, and
an invited participant's public session received HTTP 403 at the private owner
origin. Those failures belong to that earlier revision. For #1779 the
injected failure was loss of the response after commit. Its controlled
sessions leave hosted sign-in and mail delivery, independent participant use
and standard-protocol behavior unmeasured. The browser kept the pending
submission, including its file bytes, for the lookup. Recovery with only an
operation key is a separate question under #1807.
[Pending submission](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/apps/web_planning/src/participation-client.js.txt#L105-L112) ·
[Journaled file bytes](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/apps/web_planning/src/participation-client.js.txt#L126-L129).

## Optional standalone comparison

If a later contribution needs a matched browser comparison without the full
product installation, extract a model-free fixture with one synthetic file and
one permitted return. The following table describes future checks.

| Case | Fixed sequence | Required observation |
| --- | --- | --- |
| Normal acknowledgement | Submit one permitted edit and receive the successful response. | One logical submission, one saved revision, expected bytes and a confirmed client outcome. |
| Lost acknowledgement | Commit the same kind of edit, drop its success response, navigate or start a fresh permitted session, and look up the original operation without submitting a new edit. | Client outcome initially unknown; later authorized lookup identifies the original saved revision and bytes. Record save and lookup counts and any unexpected extra effect. |

Record requester use separately after either sequence if it is included. Do not
infer it from the callback, HTTP status, saved revision or agent assessment.

The case package should contain:

1. A pinned source revision, prerequisites and exact local reproduction commands.
2. Fixed input bytes and expected postconditions for the two cases.
3. An event timeline for dispatch, commit, response/drop, subsequent lookup and
   any separate requester decision. Identify the observer and clock for each
   event; do not subtract unsynchronized browser/server timestamps as latency.
4. Request/lookup counts, operation correlation, saved revision and content
   digest or bytes. An old operation key must not bypass current read permission.
5. Original output and failures, plus a short expected-versus-observed table.
   Identify scripted and controlled-identity observations accurately.
6. A statement of what was exercised: application behavior only, a native
   browser API, an actual agent host, or the files extension. A mock or polyfill
   must retain that label.

The first preparation does not add cancellation variants, a full permission
matrix, a model benchmark or a new protocol adapter. Add another case only when
it answers a concrete question that changes the proposed contribution. Existing
authorization, retry limits and consumed attempts stay with their original
campaigns; extracting a case does not reset them.

## Observation-to-proposal mapping

| Application observation | Measurement question | MCP files question |
| --- | --- | --- |
| Caller receives no confirmation after a committed effect | How can later application evidence relate to a completed interaction without retroactively inventing browser knowledge? | What can the client truthfully report if an upload or completion response is lost? |
| A permitted lookup identifies the saved operation | How should a same-origin later interaction refer to the earlier uncertain outcome? | Is application-specific receipt lookup an appropriate recovery example? |
| Requester separately records use, adaptation or non-use | Which application signal can express that distinct outcome, with its limits? | Keep artifact delivery and requester adoption separate. |
| Read/write authority can change before recovery | Correlation is not authorization and should not create cross-origin tracking. | Recovery must enforce current permission; a consumed continuation token is not a new submission grant. |

Any later fixture report needs its own source, commands and observed output.
Extension conformance additionally needs a supporting client/server pair and a
pinned draft revision.

## Existing ownership and deferred work

- [#1273](https://github.com/hynk-studio/augnes/issues/1273) retains actual
  site-tool model selection, non-selection and result-use evaluation. Preserve
  its failed campaign and follow its fresh-fixture/campaign disposition if that
  task resumes. Its completion is not a prerequisite for an application-level
  Measurement or files note that makes no new host-support claim.
- [#1654](https://github.com/hynk-studio/augnes/issues/1654) retains local and
  hosted model/MCP connection work. Controlled discovery comparisons related to
  [WebMCP #357](https://github.com/webmachinelearning/webmcp/issues/357) and
  [#255](https://github.com/webmachinelearning/webmcp/issues/255) are possible
  later research, outside this preparation.
- [#1790](https://github.com/hynk-studio/augnes/issues/1790) retains public
  participation design; [#1776](https://github.com/hynk-studio/augnes/issues/1776)
  retains independent usefulness and reuse evidence. Public deployment,
  recruitment and hosted acceptance do not move into this task.

## Review before a later external action

After the core development and applicable verification, review the selected
historical claim against its evidence and the conditional integration
dispositions. Recheck the target discussion and its contribution process. A
project representative can then decide what to submit and under whose name.

This note does not create a membership, endorsement, legal-agreement or
external-contact decision. It does not authorize publishing upstream, changing
runtime behavior, deploying, merging, or resuming an existing experiment. The
repository issue and Draft PR make the preparation reviewable.
