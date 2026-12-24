# Continuing an Augnes review in another assistant

**Observed 17 December 2026, Korea time.** Eight installed command-line
clients each continued another host’s work and saved a follow-up in a
controlled Augnes project. All eight used private file tools. Two also used
the participant service over HTTP. All identities were synthetic.

A local model also chose its own tool calls in separate projects.
In one, OpenCode 2, GitHub Copilot CLI and Cline saved successive findings.
In another, Pi and OpenClaw worked as the owner. A different participant
used Hermes to check the selected evidence. A fresh Pi session on that
participant’s grant reopened the returned text and its original. The saved
answer contained a counting error. A later Pi review corrected it. The record
preserves both answers.

**What the result supports.** A researcher can move a question, evidence,
a proposed answer and the next question between these clients. The owner
still controls what the next person sees and which findings to accept.

[Compatibility](#what-was-observed) ·
[Case study](#how-the-same-question-moved-across-hosts) ·
[Execution excerpts](vnext/research/host-handoff-2026-12-17.txt) ·
[Reproduction](#reproduce-the-observations) ·
[Scope and recovery for connection UIs](#what-a-connection-ui-can-report)

These results belong to the linked source revisions. Check which changes your
installation includes. A saved review remains a proposal for the owner.

For a participant with an existing agent registration, see
[Continuing research without a mailbox](INDEPENDENT_HOST_INTEROPERABILITY.md).
It covers a separate authentication route, a return to the original author
and recovery when a host shortens its replies.

## Choose a connection

- **I have a private Web task.** Use the [local setup guide](https://github.com/hynk-studio/augnes/blob/f747be079d1b9b5eedebb6f7874fb510c45adcbe/docs/ASSISTANT_FILE_REVIEW.md).
  Choose one owner task or participant invitation and the matching origin.
  The assistant reads the project, goal and exchange history permitted by that
  setup. Keep credentials, local paths and recovery files private.
  Start with the [read-only option](https://github.com/hynk-studio/augnes/blob/fb546c98e9ba2eb1612696066694ef21b174c2fb/docs/ASSISTANT_FILE_REVIEW.md#prepare-the-connection)
  when you only need to inspect an existing result.
  For [private OpenClaw or Hermes profiles](https://github.com/hynk-studio/augnes/blob/3ba8cf360307d5198ef7c0cd7e10f1b68dae7bd5/docs/ASSISTANT_FILE_REVIEW.md#using-a-private-profile-with-openclaw-or-hermes),
  use a local profile where only the intended user can run the tools.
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
D1 databases and new profiles. For private stdio, synthetic owner and participant
sessions replaced the installation’s normal Access login. In the controlled
CLI sessions, a local provider scripted the calls and installed hosts
performed them. For the separate HTTP handler checks, a test driver called
the installed tools directly. The local model trial is described below.

| Host and observed version | Connection and highest observed level | Evidence and limit |
| --- | --- | --- |
| [Pi](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/mcp.md) 1.10.0 | Private stdio, L5 | Reviewed files on an ordinary task, resumed a return, continued OpenCode's work. Also ran with a local model. |
| [OpenCode](https://opencode.ai/docs/migrate-v1/) 1.19.6 and [2.5.1](https://opencode.ai/docs/mcp-servers/) | Private stdio, L5 | Both continued Pi’s finding. Use `mcp` on 1.x and `mcp.servers` on 2.x. Confirm by reading a task. The 2.5.1 standalone listing missed the configured server. |
| [Claude Code](https://code.claude.com/docs/en/mcp) 2.1.351 | Private stdio, L5 | Continued OpenCode's group analysis. The model in the local trial was Gemma. |
| [GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) 1.0.128 | Private stdio, L5 | Checked Pi’s answer. In a separate local model run, continued OpenCode 2’s result. No paid service calls. |
| [Codex CLI](https://developers.openai.com/codex/mcp/) 0.177.3 | Private stdio, L5 | Continued Copilot’s analysis with scripted tool selection. Also recovered a Pi return with a read-only server. The installed Companion and native repository route have [separate records](HOST_INTEGRATIONS.md#existing-integrations-by-task). |
| [Cline CLI](https://github.com/cline/cline/blob/main/docs/mcp/mcp-overview.mdx) 3.0.77 | Private stdio, L5 | Reopened Codex's result and checked coverage. The tested CLI needs the process under `transport`. No editor extension trial. |
| [OpenClaw](https://docs.openclaw.ai/tools/mcp) 2026.12.13 and 2026.12.8 | Private stdio and MCP HTTP, L5 with test identities | The 2026.12.13 agent CLI continued Pi over stdio and resumed Hermes over HTTP with test bearers. A new profile with a separate participant grant continued the analysis. The newer CLI also continued Pi with local Gemma. 2026.12.8 was checked through HTTP handlers only. Native OAuth refused loopback. |
| [Hermes Agent](https://hermesagent.com/docs/user-guide/features/mcp) 1.0.5 and 1.0.2 | Private stdio and MCP HTTP, L5 with test identities | The 1.0.5 chat CLI continued OpenClaw over both routes. In the local Gemma run it answered a separate invitation. The HTTP route used PKCE. Both exercised refresh and logout. 1.0.2 was checked through HTTP handlers only. Controlled issuer and simulated consent. |
| [Google Antigravity CLI](https://antigravity.google/docs/mcp/?tab=cli) 1.5.32 | Private stdio, L1 | The ACP session attempt created four tool schemas from the user configuration. Session creation stopped at authentication. |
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

In a fresh Web project, Pi, OpenCode 1.19.6 and Claude Code used the same local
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

### Selecting the right revision and recovering after errors

Another local model run used OpenCode 2.5.1 and Copilot CLI. They saved the
pooled finding and all six group slopes at revisions 3 and 5. The next-action
fields repeated questions already addressed. The scripted owner supplied
each new question. Cline read 5 and 6. Three edit calls appeared in the
provider trace, then the process exited 1 at about 331 seconds. The owner
found no revision 7. That trace did not establish the cause.

For diagnosis, a scripted owner used the standard SDK to put the two
previously verified files and reviews in fresh projects. Each had a new work
ID. Cline with Gemma submitted two incorrect file digests of the right
length. Both edits were refused. In a separate project with the
[short read reference](https://github.com/hynk-studio/augnes/blob/ee1ecca388462fd2c11223d94836ba5d47d99974/apps/augnes_apps/README.md#private-web-file-review),
the model copied the 16-character reference and the first edit was saved.
The owner verified that only the selected passage changed. The review
correctly described both pooled slopes as negative, but the edit cited just
one and the next action was “None.” The code, instructions and project
changed between trials. This observation gives no reliability estimate.

In another project using the short reference, OpenCode 2 saved revision 3.
Copilot read the answered request at 2 and the reply at 3. The earlier
server still issued a reference for 2. Two attempts to edit 4 without
reading it failed, leaving only the first return. A subsequent version
labels requests and withholds new references for closed or answered ones.

In a fresh project with that change and revised instructions, Copilot saw
2 as `return_recorded` and 4 as `unanswered`. It opened 3, then 4, and
saved all six group slopes on its first edit at 5. Its suggested next step
referred to missing measurements, while the owner’s coverage question
concerned missing sex. The owner chose the next request. Neither this run
nor the isolated diagnosis separates the effect of the code from the
effect of the instructions.

Cline read 5, then 6. Its first review was 649 characters, beyond the
500-character limit. Despite an instruction to stop on error, the model
tried again with 215 characters and saved revision 7. There was one stored
return for that request. The client then read revision 7. The driver
stopped generation at its attempt bound, so the session was marked
cancelled. The file cited both pooled estimates and the six
group slopes. The model argued that nine exclusions were too few to explain
the reversal. A small fraction alone cannot establish that conclusion.
The useful check is that the pooled slope **remains negative on the same
333 birds** used in the positive group fits. Cline left the comparison
with another region or year open.

Fresh Pi looked up the saved key and used `with_original` to open 6 and
7 together. The driver verified both file digests against owner records.
[See the calls, the returned text and the recovery](vnext/research/host-handoff-2026-12-17.txt)
in section 14. Read the result and its limitations separately from the
transport checks.

In both isolated coverage diagnostics, Codex advertised all four tools to
Gemma over the local Responses interface. Neither run returned an edit.
In the second, the first observed call listed MCP resources. No Augnes tool
call was observed. An exit code of zero did not establish task completion.

### Using the same task in private OpenClaw and Hermes profiles

In another controlled series, Pi submitted the pooled finding, OpenClaw
checked the six groups, and Hermes completed the coverage check. All three
then reopened their own return and its original in new profiles. This test
used the same synthetic Web owner throughout. The initial 32,768-token
Hermes profile stopped before the provider saw a tool call. With a
65,536-token profile it completed the task. Calls and analysis in this
series were scripted. See section 15 of the execution excerpts.

### An invited reviewer with a different identity and the same local model

Section 16 records Pi → OpenClaw → Hermes → fresh Pi. All four sessions
used Gemma with a 65,536-token context. The driver assigned a question at
each stage. The model chose tools, supplied arguments and wrote the edits.
These sessions used the eight published estimates. The HTTP experiment below
also checked the original CSV.

| Who could see the work | What happened |
| --- | --- |
| Owner A in Pi | Read request 2 and saved the negative pooled association in 3. |
| Owner A in OpenClaw | Read both 3 and 4, then saved all six positive group slopes in 5. |
| Invited participant B in Hermes | Received only request 6 with one selected file, byte-for-byte identical to 5. It contained both prior findings and the edition. B had no key for A’s returns. After an error and an unknown read, Hermes saved its analysis in 7. The owner verified the contributor and grant. |
| Participant B in a fresh Pi profile | Saw just 6 and 7, with further submission closed. Pi looked up B’s key and reopened both versions. The driver verified both digests and unchanged history. |

**What a reviewer should correct.** The saved answer gave both pooled
estimates correctly but put 342 birds in the six groups. The counts add
to **333** (73 + 73 + 34 + 34 + 58 + 61). The association remained negative
when those same 333 birds were pooled. Nine exclusions alone cannot explain
the reversal. OpenClaw’s suggested next step mentioned missing measurements.
The owner’s question concerned missing sex. Hermes kept the question about
other years open. The owner recorded no decision.

The first project stopped inside the test observer after 3 and 5 were
saved. Hermes’s result there remains unknown. A separate startup trace
showed five metadata requests that the initial observer would reject.
It did not identify which condition tripped the combined guard. The
completed project used an observer that also handled those local requests.

### Correcting a finding and seeing how the owner used it

The earlier test projects were temporary. In three new projects, a scripted
owner carried over the selected files and verified their **complete bytes**
against the previous results. These were new work IDs. No session, grant or
decision moved with the file.

| Stage | What a new reader could verify |
| --- | --- |
| Check the count, section 18 | Pi with Gemma replaced the incorrect count with all six addends and 333. The owner selected that exact return for a new question. The invited OpenCode session could read it but failed twice to return an edit. The history stopped at request 6. |
| Check the comparison, section 19 | With a fresh setup in a writable private directory, OpenCode 2 with Gemma saved 7 on the first edit. It cited −193.01 g/mm for the 333 birds and all six positive slopes. A fresh Codex session with Gemma did not recover the pair. Another fresh Codex session with scripted calls recovered the key and verified both files. |
| Check the wording and the owner’s response, section 20 | OpenCode’s phrase “the sum of the six groups” was ambiguous. OpenClaw returned a clarification. The counts add to 333. Each slope comes from its own fit. With a scripted provider, Hermes saw no shared decision during preview. After the scripted owner saved an adaptation, new OpenClaw and Hermes profiles saw exactly the same shared explanation and next step. |

The last exercise used one participant grant and scripted calls throughout.
The owner saved the adaptation in a separate private work. Both readers
recovered the same original and answer. Neither could submit again. The
checked private destination, output and rationale markers were absent from
the observed provider inputs. This was a test decision with synthetic users.

### Switching hosts and switching people over HTTP

With one synthetic participant, OpenClaw's agent CLI read all 15,241 CSV
bytes and saved a pooled assessment at revision 3. Hermes authenticated
separately, reopened the first grant and return by key, then read a new
invitation and saved the group analysis at revision 5. All 17 tool results
observed by the scripted provider matched the Worker responses. The provider
computed the fits. The scripted owner compared both downloads.

In the reverse direction, Hermes started a new review. OpenClaw reopened
revision 3 for the same participant and saved 5 under a new grant. The owner
shared only the CSV and selected previous answer with a **different participant**
in a fresh OpenClaw profile. That reviewer checked the missing records and
saved 7. All 25 results matched the Worker. The owner verified the contributor,
grant, source revision and returned bytes at every step. Both CLI trials used
OpenClaw 2026.12.13 and Hermes 1.0.5 with scripted calls and calculations.

Separate checks of installed handlers on both version pairs showed that
neither participant could use the other's grant. A 503 after storage was
resolved by the original key in the other client. Only one return existed.
[Handler procedure and results](https://github.com/hynk-studio/augnes/blob/ae49c0f9808fbe23172e5f54770705a56f66f802/docs/RECIPIENT_HOST_HANDOFF.md#what-the-isolated-clients-did)

### A second task from the News Watch archive

Did the share of residents affected fall along with the share of land in
drought? The scripted owner used a remembered phrase, `drought area`, to
find a task among three projects.
Its brief included the [four archived area tables](../apps/web_planning/src/news-watch-drought-archive.json),
their digests, two dates, a draft claim and the open question. Each step
used the same general file workflow and a local Gemma model.

1. Pi saved an incorrect decrease of 4.12 percentage points. The first
   follow-up asked for the sum of separate classes on 8 December. The test
   observer stopped the next client. In a **new work**, the scripted owner
   re-entered the exact 1,942-byte result and **changed the question**.
   The new request specified both dates, pointed out that the cumulative
   D1 column follows None and D0, and asked for the later D1-only figure.
   The observer also changed. The later result reflects both changes.
2. Claude Code read request 4 with that full text and saved 5. For the
   contiguous US, moderate drought or worse went from **37.83% to 34.06%**
   of area on 1 and 8 December 2026, a fall of **3.77 percentage points**.
   The second map’s D1-only share was 18.18%. Summing the separate D1–D4
   classes gives 34.06%. The explanation Claude Code offered for Pi’s error
   does not match the tables. Both the old claim and the check remain visible.
3. The owner selected that file again for request 6. Codex CLI reviewed
   a file packet without Web access and proposed an edit. Area alone
   cannot establish a change in the share of residents affected. That
   requires population data for the mapped areas. The scripted owner
   previewed the proposal, saved 7 and reopened it. A fresh read-only Pi
   session verified the key and recovered both versions. No one approved
   the findings.

See section 21 for the two work IDs, the observer failure and the later
results. The Codex run used a manually prepared schema. It recorded an
unexplained error event before returning the proposal. This file review
did not exercise Codex MCP tools. In a separate scripted check, the
[structured export](https://github.com/hynk-studio/augnes/blob/75a8e7e26d614c91054f486d58e40ae86442a0c9/docs/FILE_EDIT_HANDOFF.md#in-a-client-with-structured-output)
supplied the matching schema directly to the installed CLI (section 22).

## Reproduce the observations

Start from a clean checkout of the indicated source. Use an isolated home,
disposable data and trusted client executables. Keep test identities out of
real accounts. The revisions below share [this main snapshot](https://github.com/hynk-studio/augnes/commit/86ed2b16c96e4b4401b439c938a876522ea8e5c2).
See the [recorded outputs](vnext/research/host-handoff-2026-12-17.txt) for
work references, digests, calls, failures and cleanup. New work IDs and keys
will differ. For sections 18–21, the end of the record lists the patches
in order and the tree IDs to check in a disposable checkout.

1. **Installed stdio clients.** Follow the [pinned installation and commands](https://github.com/hynk-studio/augnes/blob/f747be079d1b9b5eedebb6f7874fb510c45adcbe/docs/ASSISTANT_HANDOFF_CHECK.md#run-the-check).
   Four series produced twelve returns and twelve fresh recoveries.
   Pi → OpenCode → Claude Code ran with each OpenCode version. The other
   two were Copilot → Codex → Cline and OpenCode 1 → Pi → Copilot.
   Each fresh process reopened both the saved file and its source. An early
   Copilot check failed to recover the expected status. The completed series
   used a larger provider context budget.
   The separate Pi → OpenClaw → Hermes series used an external driver.
   For a manual check, use the [private setup instructions](https://github.com/hynk-studio/augnes/blob/3ba8cf360307d5198ef7c0cd7e10f1b68dae7bd5/docs/ASSISTANT_FILE_REVIEW.md)
   in three fresh profiles. Select the same work. Have each successor
   look up the previous key, read both the previous text and the next
   request, then save a distinct finding with permission. Verify each
   return in a new session before opening the next request.
   To test a reader alone, have Pi save one return, then use a fresh
   [Codex entry with `--read-only`](https://github.com/hynk-studio/augnes/blob/fb546c98e9ba2eb1612696066694ef21b174c2fb/docs/ASSISTANT_FILE_REVIEW.md#prepare-the-connection)
   in the same scope. Check that only listing, text reading and key lookup
   are offered. Compare the original and returned digests. See section 17.
2. **HTTP participants.** Run the [account, handoff and follow-up commands](https://github.com/hynk-studio/augnes/blob/ae49c0f9808fbe23172e5f54770705a56f66f802/docs/RECIPIENT_HOST_HANDOFF.md#reproduce-without-an-external-account).
   These run real installed handlers. The additional full-agent CLI trials
   used an external driver with direct tool schemas and a loopback provider.
   During the first attempt, the driver stopped at a JSON string wrapper
   before Hermes could submit. The corrected driver decoded that wrapper.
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
   `gemma-4-12b-it-qat-q4_0.gguf`, a single slot, seed 123, temperature 0,
   Jinja enabled and reasoning disabled. The completed series used 16,384
   tokens of context. The OpenCode 2 series used 32,768. Use the three questions
   above and a separate request for each return. Ask each successor to read
   the preceding return and the new request, replace only its pending line,
   support its finding with values and preserve the open question. This is
   a manual reproduction of the external model run. The deterministic
   client check does not start a model. For the reference trial, use
   [the short edit form](https://github.com/hynk-studio/augnes/pull/1950) in the same MCP process as the full read.
   The execution excerpts list the composed source in sections 12 to 14.
   For the invitation in section 16, use the 65,536-token configuration.
   The owner creates the next request with just the selected prior file,
   chooses the new reviewer and issues an invitation. Have that participant
   authenticate separately in Hermes and in a fresh Pi session. Confirm the
   permitted pair and contributor. Keep the owner’s setup private.
   For the updated version, the following instruction illustrates the
   selection rule. Supply the actual question and authorize the intended edit.

   > List the requests. Choose the unanswered request for this question.
   > Read the preceding return, then read the unanswered request itself.
   > For each full read supply just its version and filename. Use only
   > the final read’s edit reference for that exact file. Cite the evidence
   > in the edited passage. Keep the review and the next question short,
   > at most 500 characters each. Stop on an error or after saving.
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
6. **Follow-up and shared feedback.** [Preview the next question](https://github.com/hynk-studio/augnes/blob/e02ce1b359a0c351253880b1468c4fb20dfe7d07/docs/FILE_EDIT_HANDOFF.md#continue-from-a-returned-file)
   about one returned file. Confirm that the source version, proposed message
   and selected file are correct before sending. Invite a new participant
   only if intended. To check who sees a decision, [preview the owner’s use](../apps/web_planning/README.md#request-scoped-participants-and-shared-feedback-1589)
   with an explicit message to the participant. In a separate read-only
   participant session, run `read_participant_feedback` before and after the
   owner saves. Compare the disposition, explanation and next action.
7. **Another subject.** Use the two dates above and the cumulative and
   exclusive CSVs from the archive. Include their source revision, scope
   and digests in one text. Ask for the change in cumulative D1. To repeat
   the completed follow-up, use the second request 4 in section 21 with
   its column hint, both dates and the separate D1 class on 8 December.
   Finally ask what evidence would support the population claim.
   For each new question, select the preceding return, verify its digest
   and keep any disagreement visible. Use a file packet for the third
   reviewer. Confirm the exact saved file and reopen it with the original.

## What a connection UI can report

Use the [connection catalogue](../lib/assistant-connections.mts) for the
operations of one route. Display the installation, project, role and work
before disclosure or a write. Keep local setup separate from Web access,
tool discovery, verified read, saved return and owner decision.

Follow the site's `assistant_connections.url` and match the profile ID as
well as its transport and operations. For example, this catalogue query can
return **both** `native-review` and `web-file-review`.

```text
/assistant-connections.json?transport=mcp_stdio&need=discover_work&need=read_evidence&need=submit_result&need=read_result
```

For a private Web file, select `web-file-review`. Its `resume_by` includes
`origin`, `work_id` and `request_key`. Retain the exact setup, project and
role locally. A participant also needs the active grant. The catalogue's
`source_declaration` describes code, `separate_setup` calls for another
connection and `site_route` identifies a service on the site. None confirms
the current user's permission. For HTTP, look up invitations with
`account-mcp`, then check `participant-mcp` and its `scope_by_operation`
for the requested action. Keep each resource's login separate.

When [the catalogue advertises authority](https://github.com/hynk-studio/augnes/blob/5add04bb6bf95c8584b9e30e5cdec6231379fd90/lib/assistant-connections.mts),
the private profile uses `authority: local_file_setup` and
`authority_scope: task_or_invitation`. A [public research registration](https://github.com/hynk-studio/augnes/blob/5add04bb6bf95c8584b9e30e5cdec6231379fd90/docs/AGENT_RESEARCH.md)
has its own permissions. A client should display the operations actually
offered after connecting, even if the source catalogue lists more.

| Observation | Next action |
| --- | --- |
| Private configuration prepared | Keep the exact origin and setup digest. Verify the selected host profile, trust prompt and offered tools. The usual private route needs the user's existing Access login. |
| The user wants to inspect before editing | Generate the private entry with `--read-only`. The server omits `return_text_edit` including comparisons. Web grants, shell access and other connections remain separate. Reconfigure deliberately before a permitted return. |
| The setup changed after restart | Stop on a digest mismatch. Check the task and role before regenerating the entry. For Palmer, [check the SDK and optional setup pin](https://github.com/hynk-studio/augnes/blob/96ae23147b985d13043e54dad0232ce2f1e00abb/apps/web_planning/README.md#review-palmer-in-your-own-agent-session) if the MCP client reports a closed connection. |
| A fresh Hermes chat reports that the conversation is too long | Inspect the actual server context and the matching profile value. Hermes 1.0.5 rejected 32,768 before tool use. Check its [64,000-token minimum](https://hermesagent.com/docs/getting-started/quickstart) before changing an agent’s permissions. |
| HTTP 401 or 403 | Verify the intended login, resource audience, permission and grant state. Keep a closed invitation closed. A new participant needs a new grant. |
| A page or request has advanced | Follow the returned cursor or UTF-8 byte offset. Keep `work_id`, `ref`, `basis`, file digest and `save_base` distinct. On `refresh_required`, reread before proposing a new operation. |
| A participant sees `can_submit: false` | Allow the permitted read. Explain that this invitation cannot currently accept a return. Check the invitation status with its owner. Avoid disclosing other participants’ work. |
| Several versions have the same filename | Match the intended request and its `ref`. On the updated server, look for `request_status: "unanswered"`. A visible reply yields `return_recorded`. A closed invitation without a visible answer yields `return_closed`. Treat the status as a hint and recheck access on submission. |
| Copying long hashes fails | On a server with [session edit references](https://github.com/hynk-studio/augnes/blob/ee1ecca388462fd2c11223d94836ba5d47d99974/apps/augnes_apps/README.md#private-web-file-review), use the full request read’s top-level `edit_ref` with the same version and filename. Omit `source_digest` and `save_base` when using this reference. After restart or expiry, check pending returns by their durable keys first. |
| The client rejects edit arguments | Keep `review` and `next_action` to 1–500 characters each. Put detailed figures in `replacement`. The edited UTF-8 file must still fit the 32 KiB limit. Count before sending. |
| The user wants a preview | File `preview-edit` renders the edit locally after reading Web data. Stdio `check_only` sends the complete edit and review to Web for comparison. Key-only `lookup_file_return` needs no edited bytes. |
| A participant can read but the [local recovery file is unavailable](https://github.com/hynk-studio/augnes/blob/f5d901140c60310e34771afa0276804c23a2ff6f/apps/augnes_apps/README.md#private-web-file-review) | This invocation sent no edit. Preserve the setup and existing journals. Check any earlier key. The private setup folder must support listing, creation, hard links and removal for returns. If Web confirms `saved` but cleanup is pending, keep the receipt and reconcile the exact operation without resubmitting. |
| No shared feedback appears | A preview is private. Empty feedback leaves the decision unknown. Keep the owner’s conditions, participant’s suggestion and explicitly shared follow-up separate. |
| The response was lost | Retain the original key and any private pending journal. The owner stdio route has no journal. `saved` identifies the stored return. `unknown` leaves it unconfirmed. Resolve the original operation before any eligible retry. Never infer a failed write from a timeout alone. |
| An owner wants to review a different participant’s work | Use the permitted history. Match the returned `basis` to the original `ref` and read the two exact files. The participant’s return key is scoped to their grant. An unknown key stays unresolved. |
| A successor needs the text for their own return | [Reopen both versions](https://github.com/hynk-studio/augnes/blob/079d96e9bdc1c527d1f691f9d2a0789b7da9668c/apps/augnes_apps/README.md#private-web-file-review) with the permitted setup, key and two filenames. `reopened` verifies both byte sequences. For `unsupported`, inspect available pages or use the authorized download. A receipt alone contains a manifest. |
