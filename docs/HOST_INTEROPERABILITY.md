# Continuing an Augnes review in another assistant

**Observed 17 December 2026, Korea time.** Six installed command-line clients
exchanged reviews through the same private Augnes file tools. Two more used
the participant service over HTTP. Each of the eight picked up another
host's work and saved a follow-up in at least one controlled run. All eight
used test identities. In a separate run, one local model used three of those
clients to check a published research claim.

[Execution excerpts](vnext/research/host-handoff-2026-12-17.txt) ·
[Reproduction](#reproduce-the-observations) ·
[Scope and recovery for connection UIs](#what-a-connection-ui-can-report)

These results belong to the linked source revisions. Check which changes your
installation includes. A saved review remains a proposal for the owner.

## Choose a connection

- **I have a private Web task.** Use the [local setup guide](https://github.com/hynk-studio/augnes/blob/a1463c4b438899079587bd36cf2fc85e66cf14ef/docs/ASSISTANT_FILE_REVIEW.md).
  Choose one owner task or participant invitation and the matching origin.
  The assistant reads the project, goal and exchange history permitted by that
  setup. Keep credentials, local paths and recovery files private.
- **I have an invitation.** Use your own login on its original site. The
  [HTTP guide](https://github.com/hynk-studio/augnes/blob/ae49c0f9808fbe23172e5f54770705a56f66f802/docs/RECIPIENT_HOST_HANDOFF.md)
  covers inbox discovery, participant access and two client configurations.
- **I can exchange files with a chat.** [Export one selected text](https://github.com/hynk-studio/augnes/blob/621542b1ff9da7bf6c4522dac0da68406c450560/docs/FILE_EDIT_HANDOFF.md),
  inspect what it discloses, and share it only with a permitted provider.
  Preview the reply locally and submit the exact edit you choose. Keep the
  setup and login outside the chat.

If you remember only a phrase, use the private owner's existing
[Web file CLI](../apps/web_planning/README.md#connect-a-local-or-hosted-assistant)
to find the work **before** configuring a host. Choose a project from
`projects`, set `AUGNES_WEB_PROJECT_ID`, then use `search`, `inspect-match`
and `select-match`. Confirm the matched version and current head separately.
For an invitation, take the narrower participant setup from its page.

## What was observed

L1 means installed and tools discovered. L2 adds reading the selected project
and existing work. L3 adds opening evidence and saving a result. L4 adds
recovery in a fresh session. L5 adds continuing another kind of host's work
and saving a follow-up. L6 requires an ordinary user to authenticate and
complete work in their real environment. **No L6 result was measured.**

The CLI runs used macOS 27.2.1 arm64, Node 24.22.1, local Workers, disposable
D1 databases and new profiles. For private stdio, a synthetic Web owner
session replaced the installation's normal Access login. In the controlled
CLI sessions, a local provider scripted the calls and installed hosts
performed them. For the separate HTTP handler checks, a test driver called
the installed tools directly. The local model trial is described below.

| Host and observed version | Connection and highest observed level | Evidence and limit |
| --- | --- | --- |
| [Pi](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/mcp.md) 1.10.0 | Private stdio, L5 | Reviewed files on an ordinary task, resumed a return, continued OpenCode's work. Also ran with a local model. |
| [OpenCode](https://opencode.ai/docs/migrate-v1/) 1.19.6 | Private stdio, L5 | Continued Pi's finding. The [V2 configuration](https://opencode.ai/docs/mcp-servers/) has separate syntax and no client run here. |
| [Claude Code](https://code.claude.com/docs/en/mcp) 2.1.351 | Private stdio, L5 | Continued OpenCode's group analysis. The model in the local trial was Gemma. |
| [GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) 1.0.128 | Private stdio, L5 | Started one series and checked Pi's answer in another. No paid service calls. |
| [Codex CLI](https://developers.openai.com/codex/mcp/) 0.177.3 | Private stdio, L5 | Continued Copilot's analysis. The installed Companion and native repository route have [separate records](HOST_INTEGRATIONS.md#existing-integrations-by-task). |
| [Cline CLI](https://cline.bot/cli) 3.0.77 | Private stdio, L5 | Reopened Codex's result and checked coverage. The tested CLI needs the process under `transport`. No editor extension trial. |
| [OpenClaw](https://docs.openclaw.ai/tools/mcp) 2026.12.13 and 2026.12.8 | MCP HTTP, L5 via installed handlers with test bearers | Both versions checked the handoff to a different participant. The 2026.12.13 agent CLI started the review and reopened its own return. Native OAuth refused the loopback destination. |
| [Hermes Agent](https://hermesagent.com/docs/user-guide/features/mcp) 1.0.5 and 1.0.2 | MCP HTTP, L5 via installed handlers with PKCE | Controlled issuer and simulated consent. Both versions checked lookup, review, refresh and logout. The 1.0.5 chat CLI continued the OpenClaw result. |
| [Google Antigravity CLI](https://antigravity.google/docs/cli/mcp/) 1.5.32 | Private stdio, L1 | The ACP session attempt created four tool schemas from the user configuration. Session creation stopped at authentication. |
| [Cursor CLI](https://cursor.com/guides/coding-agent-mcp) 2026.12.15-99da7c2 | Private stdio, L1 | Four tools listed after profile approval. The task prompt required a Cursor login. No editor trial. |
| [ChatGPT Chat](HOST_INTEGRATIONS.md#palmer-branch-evidence), hosted version unrecorded | Owner-assisted file review outside the host scale | On 8 December a signed-in chat returned both judgments and eight citations. The owner saved and reopened the review. The new one-file path has local evidence only. |
| [ChatGPT Dots](https://developers.openai.com/plugins/build/mcp-events) and [Meta Muse](https://www.meta.com/help/superintelligence/1687253048996149/) | Unrated | Candidate plugin and connector behavior was simulated. No installed version, vendor session, event delivery or tool invocation was verified. |

## How the same question moved across hosts

The original question was whether birds with deeper bills had higher or lower
body mass in the [Palmer penguin data](../apps/web_planning/src/agentic-review-data.csv.txt).
The [published record](../apps/web_planning/src/palmer-review-basis.mjs)
binds edition `8957207b78d6ccd1b4654a9dd9c9041b657478ab`, the CSV digest,
the regression method and eight rounded slopes. The owner supplied a
versioned file with the question, two draft claims, data, limitations and
unfinished work. Each next request explicitly included the preceding result
on the same Web work. No conversation history was forwarded.

### Same owner, three clients, one local model

In a fresh Web project, Pi, OpenCode and Claude Code used the same local
Gemma 4 12B model. The task instructions named the permitted tools and the
question for each stage. The model generated calls, arguments and edits.
A driver selected the hosts, checked the stored bytes and opened the next
request. The clients interpreted the eight measured rows.

| Request → return | Contribution to the same analysis |
| --- | --- |
| 2 → 3, Pi | Reported the negative pooled slope of −191.64 g/mm among 342 measured birds. |
| 4 → 5, OpenCode | Reopened 3 and read 4. Rejected the draft's within-group claim. All six species and sex groups had positive slopes, ranging from 54.31 to 193.82 g/mm. |
| 6 → 7, Claude Code | Reopened 5 and read 6. Excluding the nine birds without recorded sex still left a negative pooled slope of −193.01 g/mm for 333 birds. Exclusion alone cannot explain the sign reversal. |

The final file retained the survey limitation and the question of whether
this pattern recurs in another region or year. The model speculated about
an interaction. This exercise established neither causation nor statistical
significance. The owner made no adoption decision.

A smaller LFM3 1.7B model also saved three results, including incorrect claims
about the subgroup signs. Qwen2.5 7B timed out without a save. In an earlier
Gemma run, OpenCode exceeded its 155-second bound after saving revision 5.
Claude Code timed out without saving revision 7. The completed run used
clarified instructions and a 360-second limit per client. Check the saved
record independently of the process outcome, then assess the reasoning.

### Switching hosts and switching people

With one synthetic participant, OpenClaw's agent CLI read all 15,241 CSV
bytes and saved a pooled assessment at revision 3. Hermes authenticated
separately, reopened the first grant and return by key, then read a new
invitation and saved the group analysis at revision 5. All 17 tool results
observed by the scripted provider matched the Worker responses. The provider
computed the fits. The scripted owner compared both downloads.

Both version pairs continued further through their installed tool handlers.
The owner shared the CSV and selected previous answer with a **different
participant** in OpenClaw. That reviewer saved the coverage check at revision 7. The
participants could not use each other's grants. In a separate interruption
check, a 503 after storage was resolved by the original key in the other
client. Only one return existed. [Handler procedure and results](https://github.com/hynk-studio/augnes/blob/ae49c0f9808fbe23172e5f54770705a56f66f802/docs/RECIPIENT_HOST_HANDOFF.md#what-the-isolated-clients-did)

## Reproduce the observations

Start from a clean checkout of the indicated source. Use an isolated home,
disposable data and trusted client executables. Keep test identities out of
real accounts. The revisions below share [this main snapshot](https://github.com/hynk-studio/augnes/commit/86ed2b16c96e4b4401b439c938a876522ea8e5c2).
See the [recorded outputs](vnext/research/host-handoff-2026-12-17.txt) for
work references, digests, calls, failures and cleanup. New work IDs and keys
will differ.

1. **Installed stdio clients.** Follow the [pinned installation and commands](https://github.com/hynk-studio/augnes/blob/a1e5037976b6adb941f054f70b429c45b1121467/docs/ASSISTANT_HANDOFF_CHECK.md#run-the-check).
   Pi → OpenCode → Claude Code, Copilot → Codex → Cline and OpenCode → Pi →
   Copilot produced nine returns and nine fresh recoveries. Each fresh
   process reopened both the saved file and its source. An early Copilot
   check failed to recover the expected status. The completed series used a
   larger provider context budget.
2. **HTTP participants.** Run the [account, handoff and follow-up commands](https://github.com/hynk-studio/augnes/blob/ae49c0f9808fbe23172e5f54770705a56f66f802/docs/RECIPIENT_HOST_HANDOFF.md#reproduce-without-an-external-account).
   These run real installed handlers. The additional full-agent CLI trace
   used an external driver with direct tool schemas and a loopback provider.
   Its first attempt stopped at the Hermes JSON response wrapper before
   submission. The corrected driver decoded that wrapper.
3. **Discovery only.** Use [the exercised configuration](https://github.com/hynk-studio/augnes/blob/b5c71a886a6559a24abe32110cfc5ddae35dad45/scripts/assistant-host-config.mjs)
   in empty profiles. After inspection, run `agent mcp enable augnes` and
   `agent mcp list-tools augnes` for Cursor. In Antigravity, put the entry in
   `~/.gemini/config/mcp_config.json`, start `agy acp --disable-telemetry`,
   initialize ACP and request a session. Check the generated schemas and
   session response separately. The workspace-only attempt found no tools.
4. **Local inference.** Use the [private file adapter](https://github.com/hynk-studio/augnes/blob/a1463c4b438899079587bd36cf2fc85e66cf14ef/apps/augnes_apps/scripts/file-review-stdio.mjs)
   and an approved local model in each client. The observed
   [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/docs/function-calling.md)
   server was build 12359, commit `b1b770d90`. It used
   `gemma-4-12b-it-qat-q4_0.gguf`, a 16,384-token context, a single slot,
   seed 123, temperature 0, Jinja and reasoning off. Use the three questions
   above and a separate request for each return. Ask each successor to read
   the preceding return and the new request, replace only its pending line,
   support its finding with values and preserve the open question. This is
   a manual reproduction of the external model run. The deterministic
   client check does not start a model.
5. **File to Pi.** The owner searched by phrase, inspected the match,
   selected the task and exported revision 2. Local Gemma returned a
   five-field JSON edit and a scripted owner checked the preview and saved it
   once. Fresh Pi with Gemma used the key and `with_original` to reopen both
   texts. To repeat, combine the [configuration](https://github.com/hynk-studio/augnes/pull/1941),
   [file](https://github.com/hynk-studio/augnes/pull/1947) and
   [paired read](https://github.com/hynk-studio/augnes/pull/1946) changes.
   The actual temporary tree `18e42981872ac6459748409cb0b4138dc6923bad`
   also contained the two test changes in [#1942](https://github.com/hynk-studio/augnes/pull/1942)
   and [#1944](https://github.com/hynk-studio/augnes/pull/1944). It had no
   remote branch. No ChatGPT client participated in this trial.

## What a connection UI can report

Use the [connection catalogue](../lib/assistant-connections.mts) for the
operations of one route. Display the installation, project, role and work
before disclosure or a write. Keep local setup separate from Web access,
tool discovery, verified read, saved return and owner decision.

| Observation | Next action |
| --- | --- |
| Private configuration prepared | Keep the exact origin and setup digest. Verify the selected host profile, trust prompt and offered tools. The usual private route needs the user's existing Access login. |
| A different task is selected after restart | Stop on a digest mismatch. Check the task and role before regenerating the entry. For Palmer, [check the SDK and optional setup pin](https://github.com/hynk-studio/augnes/blob/96ae23147b985d13043e54dad0232ce2f1e00abb/apps/web_planning/README.md#review-palmer-in-your-own-agent-session) if the MCP client reports a closed connection. |
| HTTP 401 or 403 | Verify the intended login, resource audience, permission and grant state. Keep a closed invitation closed. A new participant needs a new grant. |
| A page or request has advanced | Follow the returned cursor or UTF-8 byte offset. Keep `work_id`, `ref`, `basis`, file digest and `save_base` distinct. On `refresh_required`, reread before proposing a new operation. |
| A user wants a preview | File `preview-edit` renders the edit locally after reading Web data. Stdio `check_only` sends the complete edit and review to Web for comparison. Key-only `lookup_file_return` needs no edited bytes. |
| The response was lost | Retain the original key and any private pending journal. The owner stdio route has no journal. `saved` identifies the stored return. `unknown` leaves it unconfirmed. Resolve the original operation before any eligible retry. Never infer a failed write from a timeout alone. |
| A successor needs the text | [Reopen both versions](https://github.com/hynk-studio/augnes/blob/079d96e9bdc1c527d1f691f9d2a0789b7da9668c/apps/augnes_apps/README.md#private-web-file-review) with the permitted setup, key and two filenames. `reopened` verifies both byte sequences. For `unsupported`, inspect available pages or use the authorized download. A receipt alone contains a manifest. |
