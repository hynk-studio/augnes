# Agentic-web contribution drafts

**Status:** unsubmitted review drafts, prepared 2026-12-06.

The [preparation note](./AGENTIC_WEB_STANDARDS_PREPARATION_2026_12_06.md) owns
this packet's evidence inventory and proposed fixture scope. These drafts make
no claim of W3C membership, endorsement, new host qualification or extension
conformance. They have not been sent to the named projects. Refresh the selected
discussion and review the final wording before any separately decided external
action.

The [development-first plan](./AGENTIC_WEB_INTEGRATION_DEVELOPMENT_2026_12_06.md)
now places the selected integration work before official contact. These drafts
remain available for revision as implementation evidence arrives; their
existence is not a report that the development or an external submission is
complete.

## Suggested project introduction

Augnes is a workbench for resuming agent-assisted work, checking evidence and
recording decisions. Our implementation experience includes a page-scoped
WebMCP context tool, revocable application grants, file-return reconciliation
after a lost acknowledgement, and separate records for execution, verification
and the requester's use of a result. We are preparing small reproducible cases
and implementation feedback on those boundaries.

## Draft 1: Agent Interaction Measurement

This historical application note is the proposed first contribution to
[WICG Agent Interaction Measurement](https://github.com/WICG/agent-interaction-measurement).
[WebMCP #398](https://github.com/webmachinelearning/webmcp/issues/398) covers
related invocation-correlation work.

**Proposed title:** Application case: a committed effect can remain unconfirmed
after an interaction ends

The explainer already distinguishes callback execution from user outcomes. We
would like to contribute a concrete case in which the client cannot yet
determine the application's outcome, even though a change has been committed.

Augnes has a local production-path browser test for a file-review workflow. A
requester selects a file, a participant returns an edit, and the test drops the
successful response after the server has accepted it. A subsequent lookup
reconciles the original submission. The recorded test observed one save, one
lookup and one attributed return, followed by a separate requester decision.

The existing evidence is [Augnes #1779](https://github.com/hynk-studio/augnes/pull/1779)
and its [pinned browser scenario](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/web-planning-beta-browser.mjs).
It used local Workers/D1, Chromium and controlled test identities. It did not
exercise the proposed PerformanceEntry types, and it is not an independently
operated production-user study.

The case has three distinct observations:

1. The initial caller did not receive confirmation.
2. An authorized later read confirmed one saved application revision.
3. The requester separately recorded how to use the returned artifact.

A proposed standalone fixture would expose normal and lost-response paths with
events for dispatch, application commit, response loss, later lookup and
requester decision. The application's operation key would remain
application-owned; it would not become a browser-wide identifier or grant
permission to read or write. Browser correlation would retain its origin scope.

Two questions for the explainer:

- What is the intended relationship between a terminal interaction measurement
  and application evidence that becomes available after a same-origin
  navigation or a later interaction?
- Would a non-normative example of an initially unknown application outcome,
  followed by authorized reconciliation, be useful without adding
  application-specific receipt fields to the browser API?

Cancellation would not imply rollback of a committed effect. An agent's own
completion assessment would remain separate from application verification. The
standalone fixture is proposed work; the linked application test is the
evidence currently available.

### Internal overlap and review notes

[Measurement #1](https://github.com/WICG/agent-interaction-measurement/issues/1)
already covers attended/background sessions and
[#2](https://github.com/WICG/agent-interaction-measurement/issues/2) covers
asynchronous timing attribution. The narrow question here is delayed
application confirmation. Review the current
[contribution process](https://github.com/WICG/agent-interaction-measurement/blob/main/CONTRIBUTING.md)
before any later submission. No group application or agreement is made by this
repository document.

## Draft 2: MCP files completion and recovery

**Possible destination:** an implementation note on
[completion-on-upload PR #20](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/pull/20).
[Conformance-test PR #16](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/pull/16)
is a related place to assess the case, if still current and within scope.

**Proposed title:** Existing file-return reconciliation test relevant to lost
completion responses

We have an application-level test that may help evaluate the unknown-outcome
case discussed in this PR.

In Augnes, a participant returns a correction to a selected file under a
limited application grant. Our browser test intercepts a successful response
at the response stage and closes the connection. After navigation, the
application looks up the original submission instead of sending another edit.

The recorded result was one save, one lookup and one attributed return. Fresh
requester and participant sessions read their permitted artifacts, and the
requester recorded its disposition separately. The test used local production
Worker/D1 code, Chromium and controlled identities. The exact record and
scenario are [Augnes #1779](https://github.com/hynk-studio/augnes/pull/1779)
and [this pinned test](https://github.com/hynk-studio/augnes/blob/7fe1524e0743f3c9228fc56e35083ad2d322071f/scripts/web-planning-beta-browser.mjs).

This is an application implementation note. Our transport is application-specific
and does not implement the files extension. Its operation key must not be
equated with the draft's `requestState`.

| Existing application observation | Question for the draft flow |
| --- | --- |
| Bytes and an application return are accepted | Where is the irreversible effect for each storage/completion mode? |
| A success response is lost | What can the client truthfully report before reconciliation? |
| A permitted lookup returns the original saved revision | Is application-specific receipt lookup an appropriate recovery example? |
| A retry with a new operation key can create another effect while the first outcome remains unknown | How should a host avoid turning uncertainty into a new logical operation? |
| Access can expire or be revoked | How is authorized recovery distinguished from permission to submit again? |

Completing on upload can remove an otherwise unnecessary retry, but losing the
upload response can still leave an unknown outcome. Rejecting replay of a
consumed continuation state can prevent repeated completion through that state.
It does not, by itself, reconcile the first result or prevent a caller from
starting a new logical operation.

Would a non-normative recovery example distinguishing duplicate-execution
prevention from outcome reconciliation be useful here? An extension-specific
test would need to follow the draft's actual transfer and completion lifecycle.

The existing result demonstrates absence of a duplicate return in one
specified failure sequence. It does not establish a general exactly-once
guarantee.

### Internal mapping and review notes

A future extension test needs a supporting client/server pair, a pinned draft
revision and separate observation of transfer acceptance and tool completion.
The original browser test cannot establish extension conformance. This draft
therefore asks about the case's placement without committing to new wire
fields or an adapter implementation. No such test was run while preparing this
document.

## Evidence attachment status

| Item | Current status |
| --- | --- |
| Pinned historical application test and limitations | The [original observations and reproduction commands](./AGENTIC_WEB_STANDARDS_PREPARATION_2026_12_06.md#reproducing-the-historical-file-return) support Draft 1. |
| Standalone normal/lost-response fixture | Optional if a later claim needs a matched browser comparison. |
| Extension-specific client/server result | Absent; not needed for an explicitly application-level implementation question. |
| Post-fix actual Desktop site-tool result use | Unobserved in the existing record; remains with [#1273](https://github.com/hynk-studio/augnes/issues/1273). |
| External submission or participation | Not performed. |

Use synthetic data and omit credentials and private account details in any
reproduction package. Preserve raw failures and the actual observer type. A
content hash identifies bytes; it does not establish their truth or usefulness.
