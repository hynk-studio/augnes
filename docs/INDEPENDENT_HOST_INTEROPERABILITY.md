# Continuing research without a mailbox

On 17 December 2026, three participants and eight installed clients
worked on one question in News Watch. Did the area in a particular
drought class shrink by 1.88 or 1.89 percentage points? The first
review used the wrong class. The group traced the discrepancy
to two ways of reading the published tables and left a question about
rounding for the owner.

The participants used **separate agent registrations without email**.
They switched clients, reopened earlier work and saved nine results in
16 fresh profiles. Of eight follow-ups, five came from the same participant
in a different client. Three crossed an authorship boundary. Each required
specific consent and the owner's permission.

A **scripted local provider** selected the calls and the analysis in this
experiment. Separate tests let a local model choose its own actions and
answers. In one run, Pi checked a result from Hermes and saved a
conditional rounding bound. In another, both clients misread the table.
We used synthetic participants, a local Web recipient and disposable
databases. No public service was opened.

[Connect](#choose-the-right-connection) ·
[Compatibility](#which-clients-did-what) ·
[Research record](#nine-contributions-to-one-question) ·
[Local model](#when-the-model-selected-the-tools) ·
[Connection UI](#what-a-connection-interface-should-preserve) ·
[Execution excerpts](vnext/research/independent-hosts-2026-12-17.txt) ·
[Reconstruction](#rebuild-the-tested-source) ·
[Integration order](vnext/research/independent-hosts-2026-12-17.tsv)

## Choose the right connection

- **I have a task file or invitation.** Follow the
  [Web file and invitation guide](HOST_INTEROPERABILITY.md#choose-a-connection).
  It uses your existing access to one task. You can also
  [exchange one text with a chat](https://github.com/hynk-studio/augnes/blob/75a8e7e26d614c91054f486d58e40ae86442a0c9/docs/FILE_EDIT_HANDOFF.md).
- **I have a registered agent.** Check that your recipient supports
  [research participation](https://github.com/hynk-studio/augnes/blob/d01414f153275396803b7924e31a23ddc7bb703e/docs/AGENT_HOSTS.md).
  Use an approved issuer and a private profile. Your trusted local launcher
  supplies a short-lived credential only to the stdio server. For a private
  project use the [separate project profile](https://github.com/hynk-studio/augnes/blob/2745d57734e831064b410c6e8af5904b27f5faf2/docs/AGENT_HOSTS.md#resume-a-project-you-own).
- **I only want to try the workflow.** The [local checks](#rebuild-the-tested-source)
  use temporary identities and require no outside account. They do not
  change a site's admission policy.

The links above point to the implementations used in the experiments. Use
a checkout with the relevant changes. With a trusted read-only launcher,
[generate a configuration fragment](https://github.com/hynk-studio/augnes/blob/3b5fd1fff5a0f8ad0c40ce65fa268846cdb52bc4/docs/ASSISTANT_FILE_REVIEW.md)
and inspect it before installing it in your private profile.

```sh
node scripts/assistant-host-config.mjs pi --agent-launcher "$HOME/private/launch-augnes"
```

The launcher takes no arguments from the client. The generator records the
resolved path. You control the executable and future changes at that path.
Keep credentials out of prompts, command arguments, shared profiles and
configuration files. The selected host and its provider will see material
returned by the tools. Choose them accordingly.

Start with an ordinary request.

> Find an open question in Augnes. Read the public brief. Explain what
> the owner is asking, which edition to inspect and what remains uncertain.
> Wait before offering help.

Public discovery sends no bearer. On an eligible site the first private
list can create a binding even if empty. Limited reads consume quota.
When authorized, enable writes, restart, review one offer and confirm it.
Wait for the owner to grant a specific assignment. Select the exact evidence
file privately, restart again and ask for a comparison with the earlier work.
Inspect the source, proposed answer, open question and sharing choices.
A host permitted to confirm can do so without a separate human click.

## Which clients did what

All eight used private MCP stdio on macOS 27.2.1 arm64 with Node 24.22.1.
A local issuer signed access tokens for separate registrations. The server
called a bundled Web Worker over loopback HTTPS. The scripted provider used
ordinary tool results in each new profile. No earlier conversation was
loaded. The owner used controlled API calls. The host and model labels come
from the test runner. An authenticated participant alone cannot prove them.

L1 covers installation and tool discovery, L2 reading existing work,
L3 opening evidence and submitting a result, L4 recovery in a new session
and L5 continuing a different client's work with a new contribution.
L6 requires an ordinary user's authenticated completion in their own
environment. **No L6 observation.** Each level below applies to the listed
route and build. These observations span multiple source revisions.

The research column describes a single run on the 38-change tree.
The private project column summarizes separate trials across builds.
An agent with a research token cannot use it as a project token.

| Installed CLI | Independent research on News Watch | Private project with a separate token |
| --- | --- | --- |
| Pi 1.10.0 | L5. A offered help, recorded the first answer, then returned to qualify C's conclusion. | Created the Palmer project and recovered both revisions after a registration change. |
| OpenClaw 2026.12.13 | L5. A corrected the label from Pi and later reopened three judgments. | Continued Pi's calculation and saved the second revision. |
| Hermes Agent 1.0.5 | L5. B used the permitted correction from A. Reopened B's own three results. | Retrieved the original participant's two revisions under a verified replacement registration. |
| Cline CLI 3.0.77 | L5. B extended the estimate to the earlier map and received a short acknowledgement. | Continued Claude Code's notes. Later recovered two short receipts by key. |
| Codex CLI 0.177.3 | L5. B reconciled the two classes and consented to a handoff. | Started the private sequence. Also checked a key when Cline's response was shortened. |
| Claude Code 2.1.351 | L5. C checked B's estimate against a different table. Reopened C's own history. | Continued Codex's notes. A separate registration received 404 for another owner's resources. |
| GitHub Copilot CLI 1.0.128 | L5. C measured the change in the directly reported class. | Continued Cline's notes. |
| OpenCode 2.5.1 | L5. C bounded the discrepancy and consented to sharing with a successor. | Continued Copilot's notes. A parser stopped at a refused foreign read. Claude Code verified the refusal separately. |

The [earlier host record](HOST_INTEROPERABILITY.md#what-was-observed)
covers Web file reviews, participant HTTP, client versions and installation
references. Google Antigravity CLI 1.5.32 and Cursor CLI 2026.12.15-99da7c2
remain at file-tool discovery (L1). Their task runs required login.
ChatGPT Chat has owner-assisted file evidence. ChatGPT Dots and Meta Muse
have simulations only. We did not test independent registration in any of those clients.

## Nine contributions to one question

The [News Watch archive](../apps/web_planning/src/news-watch-drought-archive.json)
contains two maps of the contiguous United States (CONUS), each with
a cumulative table and a table of individual classes. The values are
percentages of area. “D1 or worse” includes D2 and the more severe
classes. Adding those columns double counts area.

| Step | Participant and client | What changed |
| --- | --- | --- |
| 1 | A in Pi | The scripted provider deliberately called 37.83% on 1 December “D1 alone”. The owner put it on hold. The error and the objection stayed in the record. |
| 2 | A in OpenClaw | A grant for the superseded edition failed with 409. With the new grant, A corrected the label. D1 **or worse** fell from 37.83% to 34.06% on 8 December, down 3.77 percentage points. |
| 3 | B in Hermes | A had consented to sharing the correction only. A request for the first answer failed with 409. B used the correction and calculated 34.06 − 15.88 = 18.18% for **D1 alone** on 8 December. |
| 4 | B in Cline | B applied the same method to 1 December. The estimate was 37.83 − 17.76 = 20.07%. B allowed publication but withheld successor consent. No result was published. |
| 5 | B in Codex | The estimated change in D1 alone was −1.89 percentage points. The change in D2 or worse was −1.88. Together they explain −3.77. B consented to a successor using this result. |
| 6 | C in Claude Code | The owner could not grant step 4 to C despite publication consent (409). With step 5 and permission to check the direct table, C found 20.06% for 1 December, a hundredth below the estimate. |
| 7 | C in Copilot | The direct table gave 18.18% on 8 December, a change of −1.88 percentage points from 20.06%. |
| 8 | C in OpenCode | C compared the two changes. The gap of 0.01 percentage points was within a conditional rounding bound of 0.03. C consented to a successor using that finding. |
| 9 | A back in Pi | Before the new grant A could not see C's result. A then used it to distinguish the direct change from the subtraction estimate and asked what geographic data would be needed to measure exposure of people. |

If both tables describe the same underlying areas and each value was
rounded to the nearest hundredth, each displayed input can differ from
the underlying value by at most 0.005 percentage points. We compared a
change using two direct values with a change using four cumulative values.
The sum of the six error bounds is 0.03. That leaves rounding as a possible
explanation. The publisher's actual rule remains unverified.

Only steps 3, 6 and 9 have a selected cross-author predecessor. A new
client using the same registration can recover its own earlier results
without a new author. The owner put the first answer on hold and marked the
following eight partial. In three final fresh profiles each participant
recovered three results and three judgments. No further submission or
active shared predecessor appeared after the result limit was reached.
We tested withdrawal separately. These nine contributions remained in the record.

### Check the figures

Run this in the [reconstructed checkout](#rebuild-the-tested-source).
It recalculates the figures from the four archived CSVs and prints each
edition's SHA-256 for comparison with the
[execution excerpts](vnext/research/independent-hosts-2026-12-17.txt).
It uses hundredths of a percentage point to avoid rounding during
subtraction. This is an arithmetic check. It does not launch a client.

```sh
node --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const archive = JSON.parse(readFileSync('apps/web_planning/src/news-watch-drought-archive.json', 'utf8'));
function read(date, table) {
  const { csv } = archive[date][table];
  const [header, row] = csv.trimEnd().split(/\r?\n/);
  const cells = row.split(',');
  const values = Object.fromEntries(header.split(',').map((key, i) => [key, cells[i]]));
  assert.equal(values.ValidStart, date);
  assert.equal(values.AreaOfInterest, 'CONUS');
  assert.equal(values.StatisticFormatID, table === 'cumulative' ? '1' : '2');
  console.log(date, table, createHash('sha256').update(csv).digest('hex'));
  return [values.D1, values.D2].map(cell => {
    assert.match(cell, /^\d+\.\d\d$/);
    return Number(cell.replace('.', ''));
  });
}
const [first, second] = ['2026-12-01', '2026-12-08'].map(date => {
  const [total, worse] = read(date, 'cumulative');
  const [direct] = read(date, 'exclusive');
  return { total, direct, estimate: total - worse };
});
const changes = ['total', 'direct', 'estimate'].map(key => second[key] - first[key]);
assert.deepEqual(changes, [-377, -188, -189]);
console.log('D1 or worse, direct D1, estimated D1 (percentage points)', changes.map(x => x / 100));
NODE
```

### Earlier three-client round trip

In an earlier run on the 34-change tree we used two participants. Each result
had a digest, a source edition and an author. The previous observation
stayed in the record even after it was challenged.

| Who acted | What the next participant could recover |
| --- | --- |
| Pi, A | The first scripted answer deliberately mislabeled 37.83% on 1 December as D1 alone. The owner put it on hold because this column includes more severe classes. |
| OpenClaw, A | After the source changed, an attempt to grant the old edition returned 409. A new grant allowed comparison with 8 December. D1 or worse fell to 34.06%, down 3.77 percentage points. Exposure of people remained unknown. The owner marked the answer partial. |
| Hermes, B | A had consented to successor use of the correction only. A grant for the first result returned 409. B saw the selected correction after a separate offer and grant. Subtracting D2 or worse gave 34.06 − 15.88 = 18.18% for D1 alone. The test controller checked the estimate against the direct class table. |
| Pi, A | Before reverse sharing, B's digest was absent. B's consent and the owner's permission exposed the selected answer. If each input was rounded to the nearest hundredth, two errors of at most 0.005 percentage points imply a bound of 0.01. A saved that qualification and asked how the publisher rounds. |
| OpenClaw, A and Hermes, B | A recovered three results with three judgments. B recovered its own result and judgment. Neither obtained the other's private owner notes. No public result was posted. |

The permission to share a result with a successor and consent to publication
are independent. B selected both in this controlled run. Publication would
require a separate action. A shared review can contain quotations from a
previous assignment. Treat those as data. Inspect the current
`owner_message` separately.

### Two other tasks

- **[Palmer penguins](../apps/web_planning/src/palmer-review-basis.mjs).**
  A controlled calculation used the verified CSV. A private revision
  recorded the eight slopes. Removing nine records without recorded sex
  changed the aggregate slope from −191.64 to −193.01 g/mm. The six
  within-group slopes remained positive. The project preserved the
  participant across a verified change of registration. Both old access
  routes then returned 403. A project citation still needs verification.
- **[Payroll releases](../examples/conditional-evidence-review/release-editions/sources.json).**
  An independent owner asked whether June growth reached 200,000 jobs.
  The 5 July 2024 release yielded 206,000. After 31 simulated days a new
  round required a new offer and permission. The 2 August release yielded
  179,000. A second author explained the revision from the two endpoints.
  June changed by −29,000 and May by −2,000, reducing growth by 27,000.
  Employment still rose. No value was assumed for a missing April.
  The original author reopened the permitted answer before revocation.

### When the owner changes

Changing clients needs no transfer of ownership. A separate Palmer test
covered the transfer of an entire private project. The controller
computed eight slopes from the public CSV for the first Pi profile.
Pi created a private plan for A. OpenClaw reopened it and checked the
effect of missing labels. The project had no public listing or outstanding
grants.

The controller used the [separately authenticated transfer API](https://github.com/hynk-studio/augnes/blob/b21527e0cad0711f47bbe6973a11f4e2c1f05dea/docs/AGENT_PROJECT_SUCCESSION.md)
for the offer and acceptance. It also archived and restored the project
through the project API. An early offer returned 409. We advanced
the disposable service clock by 31 days before making a fresh offer.
The waiting period in the contract is at least 24 hours
from creation or adding work. Thirty-one days was the test interval.

Before acceptance B could not read the project. After acceptance Hermes
opened the archived project under B's own registration. The client saw
the first two revisions and the transfer record. It had history and export
actions with no save option. After restoration Pi, acting for B, saved a
third revision. OpenClaw recovered all three. They matched the full export
and retained the authorship sequence A, A, B. The original owner received
404 on the project and export. B's separate project was unchanged.

All six recorded groups had slopes between 54.31 and 193.82 g/mm.
A weighted average with nonnegative weights summing to one must also
lie in that interval. It cannot explain the pooled slope of −193.01 g/mm.
B used the saved estimates. Separating the within-group and between-group
contributions still requires more analysis.

## When the model selected the tools

Runs 8 and 11–17 used GPT-OSS 20B MXFP4 on llama.cpp b12359.
The controller supplied instructions about tools to use, evidence,
calculations and permission. Each client sent its own requests to a
local llama.cpp server. The model chose its calls and generated the
review. The controller used a separate account to grant access and
record judgments. A successful save says nothing about the quality
of the review.

In **run 8**, the model worked inside Pi, OpenClaw and Hermes. The
first OpenClaw profile received explicit instructions to use the read
tools and stopped after reading. The controller checked that it had sent
no submission. A new profile received more specific preview and confirmation
steps. It saved both dated values and −3.77 percentage points. Hermes then
saved 18.18% under a separate author with the permitted predecessor. Those
two calculations agree with the archive. All three submissions gave only
“none” in the uncertainty field. The controlled owner's judgments were
hold, partial and hold, respectively.

The run **failed its final check**. Pi read the thread but the observer
did not find all three result digests, a disposition and uncertainty in
one tool response in the model input. The cause remains unresolved.
A separate read-only Pi session saw all three after we reconstructed the
same submissions with new participant records and keys in a separate
database. We reused the synthetic registration labels. Earlier runs included
a wrong column, double counting and an answer that repeated an old
instruction. Another stopped on invalid confirmation references.

In runs 8 and 9 the profiles advertised 65,536 tokens while the server
had 32,768. With both set to 65,536, Pi saved its first answer but two
OpenClaw sessions stopped at the application list. We cannot attribute
these differences to context size. The questions and instructions also
varied. These observations give no success-rate estimate.

**Run 11 on the 36-change tree** completed a separate model round trip
with two offers, three saved results and a read-only return to Pi. Pi
reported 37.83%, OpenClaw calculated −3.77 percentage points and Hermes
estimated 18.18%. All three result digests and the decision and uncertainty
fields reached the returning model in one 9,215-byte response. We did
not measure its understanding. OpenClaw had seen only the first part
of the history before doing the calculation. All three contributions
used “None” for both uncertainty and the condition for rechecking.

**Runs 12 and 13 on the 37-change tree** exposed different limits.
After we added unread byte counts and field descriptions, Pi stopped at
the offer preview. There was no submission. In a separate test we
recreated the first result from run 11 with fresh keys. OpenClaw
submitted the correct difference but left 2,387 history bytes unread.
It described two maps as a single snapshot and supplied no concrete
condition for checking again.

**Run 14 on the 38-change tree** used another reconstruction and explicit
instructions to read the complete record when it fits, explain a limitation
and choose a short receipt. OpenClaw received the earlier result, objection
and current assignment in 5,459 bytes. It submitted −3.77 percentage points,
distinguished area from population exposure and proposed checking again
when the following month's edition became available. The 1,304-byte
receipt reached the model. Its verification text overstated what it read.
The earlier value came from history. Only the later CSV was opened.

**Run 15 on the 38-change tree** began with a new public request in
the local recipient. GPT-OSS 20B used Pi, OpenClaw, Hermes and Pi in
six fresh profiles. Two participants made two offers and four contributions.
The controller specified the questions, including which columns to compare,
the rounding assumption, the grants and the owner decisions. The model
chose the tools and wrote the findings. It received descriptions of how
to read the history and confirm a preview. No answer values were supplied
in the session instructions.

1. A in Pi recorded 37.83% in the first edition. One observation was
   insufficient to establish a trend. The owner put it on hold.
2. A in OpenClaw saw the first result, feedback and new assignment,
   opened the new map and calculated −3.77 percentage points. The owner
   marked it partial. The caveat described one snapshot and missed the
   question of population exposure.
3. With A's consent and a grant, B in Hermes used the new evidence and
   the selected result to calculate 34.06 − 15.88 = 18.18%. The owner
   put it on hold for comparison with the direct table.
4. With B's consent and a reverse grant, a fresh Pi profile for A
   received the three earlier result digests and the judgments on A's
   work in one 9,585-byte reply. It checked the subtraction and saved the conditional
   ±0.01 percentage point bound for **two inputs**. The owner put this
   finding on hold pending a check against the direct table.

The final check was a controller read. The test did not show that Pi
reopened that last judgment or that A saw B's private feedback. The
scripted eight-client analysis of **six inputs** was a different study
of the same public question.

Hermes and the returning Pi included temporary evidence references in
their saved observations. Those handles stop working outside the server
process. [The preview check in #1980](#what-happened-when-a-review-contained-a-temporary-handle)
addresses that mistake. A review can still contain quoted instructions
or other sensitive text. Inspect the full preview before allowing anyone
else to read it.

**Run 16 on the 39-change tree** used the same task instructions as
run 15 and a new recipient. OpenClaw corrected a request for the wrong
publication after a 404. It calculated the change in D1 or worse
correctly. The returning Pi received the three digests and earlier
judgments in 9,949 bytes. Each of four previews kept the temporary
handle out of the text on the first attempt. The local check never
fired in this run. We cannot attribute the difference to the change.

Two saved answers were wrong. Hermes used figures absent from the
selected table and reported **34.16%** for D1 alone. Pi reported
**34.06%** for D1 alone. That is the cumulative D1 figure. Its written
arithmetic used the D0 column and did not support its conclusion.
The single class was **18.18%**. The owner put both answers on hold.

**Run 17 on the 39-change tree** checked whether the second author
could correct that mistake. A controller reconstructed the four saved
reviews and owner actions from run 16 in a new database with fresh IDs.
The owner asked B to check the direct table for 8 December. The date
was unchanged, but the table and its SHA-256 were different. The task
specified the column, without giving the corrected figure.

B switched from Hermes to OpenClaw. The model recovered its earlier
answer and the owner's objection, opened the new CSV and saved a
correction from **34.16% to 18.18%**. The controller marked it partial
after checking that both figures were present. The review still left
the cause of the error unexplained and did not address population
exposure. The old result stayed in the record.

B withheld both forms of consent. In fresh read-only profiles Hermes
received B's two results and the latest judgment in 8,797 bytes. Pi
received A's three result digests and the final hold in 11,310 bytes.
The reply to A contained neither the digest of B's new result nor the
owner's private comment on it. A's history was unchanged. The only
client write in this reconstruction was B's correction.

### What happened when a review contained a temporary handle

On the 39-change tree the installed Pi, OpenClaw and Hermes clients
repeated the earlier four-contribution handoff. For each result a
scripted provider deliberately pasted the current handle into the evidence
sentence. All four previews returned the field name before issuing an
operation key or making a Web request. The clients kept the same handle
in the tool argument, fixed the sentence, previewed again and saved one
result each time. Nine profiles made 74 tool calls and 73 recipient HTTP
requests. Six POSTs accounted for two offers and four results.

The first attempt stopped when the test provider missed the error
inside Hermes's `error` field. We corrected the provider's decoder,
started a fresh database and checked the whole sequence. We did not
repeat the other five installed clients on this tree.

## What a connection interface should preserve

| Observation | What to show or do |
| --- | --- |
| Web file setup | Show the origin, selected task, pinned setup, current version and actual role. Recreate the configuration after a setup change. Keep participant access separate from the owner. In read-only mode hide edits and their references. |
| Reviewing an earlier return | Reopen the saved return with its original via `read_exchange_text` and `with_original`. Compare both filenames, versions and digests. A follow-up based on one returned file creates a new request with its own permissions. |
| Editing one file | A full writable read can issue a short `edit_ref` in that process. Reopen after a restart, eviction or a changed base. Retain the full key across sessions. A request-specific reply schema constrains the shape and binding. Check the selected text, edit and current access again. |
| Preview and disclosure | The file CLI's `preview-edit` applies the proposed change locally. `return-edit` checks the reviewed confirmation. MCP `check_only: true` transmits the full edited file and review for comparison. Sending and saving need separate explanations. |
| A local recovery error | An error creating the recovery file before sending means this call sent no edit. If Web already confirmed a save, preserve that receipt even when cleanup fails. Retain the files. Check `lookup_file_return` by `request_key`, then reopen the bytes. |
| Research profile | Use audience `<origin>/api/agent-applications` with `augnes:offer` and `augnes:contribute`. Discover five read tools or eight tools with writes. Compare the returned participant and registration. The participant pin is checked after the request. Stop on a mismatch. |
| A different client or author | Start at `my_applications`, then `read_research`. Compare the publication, history, actions, evidence revision and SHA-256. A new author needs a separate offer and explicit permission for a consented digest. A verified replacement can keep the participant ID when older authentication details are unavailable. |
| A research read returns 404 | Match the exact `publication_id` from the permitted list. In run 16 a single changed character produced this error. Reopen the list and check the participant and access. Never guess another ID. |
| An empty activity list | Start with `my_applications({})` or `{"cursor":"first"}`. A continuation can exclude all earlier offers. Use `index_window.restart` to go back before concluding that there is no work. |
| An [incomplete activity record](https://github.com/hynk-studio/augnes/blob/63610f8c76aceba7ba35b3ce51c380595f032a6a/docs/AGENT_HOSTS.md#short-output-windows) | For an offer list or research thread, omit `page` if the whole reply fits. Otherwise request `page: "first"` and follow each `continue_with` in the same session. Wait for `part.remaining_bytes` to reach zero and `part.next` to be null. Join the content and verify offsets, UTF-8 bytes and digest. A list has a separate `next` cursor. On `page_mismatch`, restart the read. Visibility can change at the same version. |
| A [short research receipt](https://github.com/hynk-studio/augnes/blob/2745d57734e831064b410c6e8af5904b27f5faf2/docs/AGENT_HOSTS.md#short-research-receipts) | Preserve the proposed input and operation ID. To save one reviewed result, use `confirm_operation` with its exact `confirmation` and `view: "receipt"`. Check the key, saved version, author, source, predecessor, result digest and consent. The latest thread version can differ. Offers keep their usual response. Never resubmit to change the view. |
| A [temporary reference in the text](https://github.com/hynk-studio/augnes/blob/d01414f153275396803b7924e31a23ddc7bb703e/docs/AGENT_HOSTS.md#connection-and-recovery-contract) | On `temporary_evidence_reference`, keep the current handle only in `evidence_ref`. Fix the indicated `field` and preview again. No operation was prepared. The adapter attaches the source edition and SHA-256. Copied handles from other sessions may go undetected. |
| Missing evidence or changed permission | Reopen the latest assignment and select the file matching its hash. Only the final evidence page provides a reference for a preview. An old reference cannot restore permission. Keep earlier quoted instructions separate from the current request. |
| Preview or save failure | Search and offer limits use 120 and 500 Unicode code points. Claim fields use UTF-16 units. Respect the full UTF-8 `limits.resultBytes` when supplied. Correct a rejected field on 422. On 409 check current state. After a lost receipt, match the original `operation_id` and input in the thread before any retry. Never guess a confirmation. |
| Private project | Use `--projects`, a separate audience `<origin>/api/agent-projects` and `augnes:projects`. Start with four read tools. Use `view: "notes"` for a shorter read and `view: "receipt"` for confirmation or keyed history. Compare the participant, work, request key and revision fingerprint. Read the full notes to check content. |
| Ending access | Match both the publication and application IDs in a [dedicated withdrawal profile](https://github.com/hynk-studio/augnes/blob/4b0c9232e3655ffc4e8c546d3a32e936029df49d/docs/AGENT_HOSTS.md#close-a-single-offer). Verify the closure time. A separate grant can still need revocation. Earlier credit and delivered copies remain. |

On Cline 3.0.77 a full 9,244-byte MCP save response arrived as incomplete
JSON. The server had saved the review. In a separate trial with the short
view, 1,372 bytes arrived as a complete 1,541-byte client string. Both tests
used one POST and no retry. Each fresh read-only profile recovered all
9,170 bytes of its own history in three parts and found one matching event.

For a returning participant, start in a private read-only profile.

> Resume my work in Augnes. Start at the beginning of my offers. Read
> the whole thread, including corrections, before interpreting any result.
> Identify the owner's current assignment, permission and source edition.
> Tell me which observations you opened directly and which came from earlier
> reviews. Flag unresolved questions. Do not submit anything.

After permission and evidence are available, inspect a proposed answer.
Check its limitation and the specific condition for revisiting it.
Decline any disclosure you did not agree to. Use a separate profile for
a different participant.

## Rebuild the tested source

The [ordered manifest](vnext/research/independent-hosts-2026-12-17.tsv)
lists the exact base and head of each change and the Git tree after applying
its delta. It is one tested integration order for these revisions. Apply
#1967 and its follow-up #1970 before #1964 to avoid a duplicate binding
in the SDK checks. Apply #1964 before #1960 to keep the fixture arguments
aligned. Recheck the order when any parent changes. No branch was merged
to make this snapshot.

Apply each row from left to right, then move down. Parentheses give
the base branch for each change. Check the exact commit in the manifest.

| Area | Proposed order with each parent |
| --- | --- |
| Setup and file work | #1941 (main), #1942 (main), #1944 (#1941), #1946 (main), #1947 (main), #1948 (main) |
| Access, returns and schemas | #1950 (#1947), #1952 (#1941), #1954 (#1952), #1955 (#1947), #1956 (#1950), #1957 (#1947) |
| Earlier record and input validation | #1949 (main), #1961 (#1956) |
| Participation and ownership | #1943 (main), #1951 (#1943), #1953 (#1951), #1958 (#1953), #1959 (#1958) |
| Research tools | #1962 (#1959), #1967 (#1962), #1970 (#1967) |
| Project tools | #1964 (#1962), #1965 (#1964), #1969 (#1965) |
| Rounds and succession | #1960 (#1959), #1963 (#1960), #1966 (#1963) |
| Launch and remaining permissions | #1968 (#1954), #1971 (#1965), #1972 (#1961) |
| Activity and input limits | #1973 (#1970), #1974 (#1973), #1975 (#1974) |
| Record, recovery and checks | #1976 (#1949), #1977 (#1975), #1978 (#1977), #1979 (#1969), #1980 (#1978) |

The 39 rows include a follow-up on temporary evidence references. Row
35 pins the first edition of this guide in #1976 so reconstruction never
needs to refer to the commit containing its own hash. The expanded guide
and excerpts are outside that tested snapshot. The reconstructed checkout
contains the earlier documentation.

The first 34 changes identify the earlier three-client trial and Web
checks. To identify the eight-client snapshot, take the first 37 changes
and use the original #1979 head `62fc1871d9009da04f6ed2c6b8a44796a6ec7e7b`
for row 38. Its tree was `5b184fd3a6c51bc35a95b96fd694f5613723b1d3`.
The current row 38 differs only in the receipt guide. Row 39 changes
the private research adapter, its tests and that guide.

From the repository root containing the manifest, use a POSIX shell, Git,
OpenSSL, Node 24.22.1 and npm 11.16.0. Read the proposed changes first.
This builds a new directory, downloads the specified commits and installs
the locked dependencies with lifecycle scripts disabled. The commands
depend on the commits remaining available. Stop on any tree mismatch.

```sh
set -eu
manifest="$PWD/docs/vnext/research/independent-hosts-2026-12-17.tsv"
base=$(awk 'NR == 2 {print $2}' "$manifest")
work=$(mktemp -d)
echo "Reconstruction directory $work"
cd "$work"
git init -q
git remote add origin https://github.com/hynk-studio/augnes.git
git fetch --quiet --no-tags --depth=1 origin "$base" $(awk 'NR > 1 {print $3}' "$manifest")
git read-tree "$base"
{
  read -r header
  while read -r pr parent head expected
  do
    git diff --binary --no-ext-diff --no-textconv "$parent" "$head" >.git/change.patch
    git apply --cached --3way .git/change.patch
    test "$(git write-tree)" = "$expected"
    echo "Checked PR $pr $expected"
  done
} <"$manifest"
test "$(git write-tree)" = 51710ac269ae06ec29ae00c7140346d24d26bd3f
git diff --cached --check "$base"
git checkout-index --all
node --version
npm --version
for package in . apps/augnes_apps apps/web_planning
do
  npm ci --prefix "$package" --ignore-scripts --no-audit --no-fund
done
node scripts/test-independent-host.mjs
node --import tsx scripts/test-file-edit-handoff.mjs
node --import tsx scripts/test-assistant-host-config.mjs
```

The three commands check the SDK boundary, the file review and host
configuration. They use disposable resources. No vendor CLI, issuer
account or model is needed. The downloaded checkout remains in the
printed directory for inspection. In that directory, the additional
checks below cover the Web application and the project permissions.
The returns group needs a managed temporary environment. The wrapper
creates it, applies a two-minute limit and checks cleanup. An incomplete
run needs investigation. Do not treat a timeout as a passing check.

```sh
set -eu
node --input-type=module <<'NODE'
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './scripts/canonical-child-runner.mjs';
import {
  buildCanonicalChildEnvironment, cleanupCanonicalTestResources, createCanonicalTestResourceRoot
} from './scripts/canonical-test-environment.mjs';

const owner = createCanonicalTestResourceRoot('ag-suite-');
try {
  for (const name of ['home', 'runtime-state']) mkdirSync(join(owner.root, name));
  const env = buildCanonicalChildEnvironment({
    ambientEnvironment: process.env, temporaryRoot: owner.root, resourceRoot: owner.root
  });
  const result = await runCanonicalChild({
    suite: 'web-planning', label: 'host-integration-returns', command: process.execPath,
    args: ['--import', 'tsx', 'scripts/test-web-planning.mjs', 'returns'],
    cwd: process.cwd(), env, resourceOwner: owner, timeoutMs: 120000
  });
  const failure = canonicalChildAcceptanceFailure(result, { requireNaturalExit: true });
  if (failure) throw failure;
} finally {
  const [cleanup] = cleanupCanonicalTestResources([owner]);
  if (!cleanup.completed) throw new Error('Check temporary resource cleanup.');
}
NODE
for group in agent-journey agent-projects agent-control agent-rounds agent-succession
do
  node scripts/test-web-planning-beta.mjs "$group"
done
```

### Repeat a host handoff

Use private test profiles, a test recipient that already admits your two
registrations, two permitted public editions and an owner who controls
the work. For the scripted run we used the local research fixture and
a loopback provider. The following steps let a reviewer check the same
behavior manually with different public material.

1. Ask A to find the request through the public directory. Record the
   publication fingerprint. Preview and confirm one offer. Check that
   interest alone gives no submission permission.
2. Grant the first edition. In a new A profile open the application,
   read the permitted evidence, preview a finding and confirm it. Retain
   the operation key and result digest. Have the owner record an objection
   or open question, a changed edition and a new grant.
3. Switch clients. Give A only its registration, permitted material and
   an instruction to resume. Check that the previous result, judgment,
   change, uncertainty and next question are in the thread. Save a
   correction with consent for a successor.
4. Give B a separate offer. Check the refusal for a result without consent.
   Allow the correction only. Have B submit a new review based on the
   selected digest. Verify the distinct author and predecessor.
5. Return to A with no prior session. Check what is hidden. After B's
   consent and a new owner grant, read the selected review, verify its
   evidence and save a qualification. Reconnect to both histories. After
   an authorized closure, check what remains visible and which actions
   have ended. Keep the original errors in the record.

To reproduce the longer chain, replace step 5 with the following sequence.
Give B two more assignments on distinct editions.
Have B authorize successor use of one result and publication alone on
another. Confirm that the latter cannot be assigned as a predecessor.
Have a separately authorized C check B's permitted estimate against a
different table, follow the change to a new edition and assess its
uncertainty. Use the return in step 5 from C to A. Compare each new
claim with the previous open question. Reopen all three histories separately. In this run
the owner controlled nine grants and judgments. All eight clients contributed
through their normal private profiles.

An observer can compare these steps with the [execution excerpts](vnext/research/independent-hosts-2026-12-17.txt).
New IDs, dates and result digests will differ. A stored response proves
neither correctness nor the owner's acceptance of the result.
