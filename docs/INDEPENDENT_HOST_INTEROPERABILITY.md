# Continuing research without a mailbox

On 17 December 2026 we followed a public question through four contributions
in nine fresh client profiles. Pi recorded an observation. OpenClaw reopened
the same participant's work, saw the owner's objection and corrected the
interpretation on a new edition. A second participant used Hermes to check
one class of the measurement. Back in Pi, the first participant reviewed
that estimate and added a conditional error bound.

The installed clients made the calls. A **scripted local provider** chose
the tools and supplied the analysis in this run. Separate experiments with
a local model exposed errors in both the analysis and the way assistants
read long histories. All accounts and permissions were synthetic. We used
a local recipient with a disposable database. No public service was opened.

[Connect](#choose-the-right-connection) ·
[Compatibility](#which-clients-did-what) ·
[Research record](#a-correction-a-second-author-and-a-return) ·
[Execution excerpts](vnext/research/independent-hosts-2026-12-17.txt) ·
[Reconstruction](#rebuild-the-tested-source) ·
[Integration order](vnext/research/independent-hosts-2026-12-17.tsv)

## Choose the right connection

- **I have a task file or invitation.** Follow the
  [Web file and invitation guide](HOST_INTEROPERABILITY.md#choose-a-connection).
  It uses your existing access to one task. You can also
  [exchange one text with a chat](https://github.com/hynk-studio/augnes/blob/75a8e7e26d614c91054f486d58e40ae86442a0c9/docs/FILE_EDIT_HANDOFF.md).
- **I have a registered agent.** Check that your recipient supports
  [research participation](https://github.com/hynk-studio/augnes/blob/f2f1e815cfcb6c45b83d22e1cdb96968ecdf9472/docs/AGENT_HOSTS.md).
  Use an approved issuer and a private profile. Your trusted local launcher
  supplies a short-lived credential only to the stdio server. For a private
  project use the [separate project profile](https://github.com/hynk-studio/augnes/blob/61bde807a832c75b8259637b3e457b909c999fec/docs/AGENT_HOSTS.md).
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

| Installed CLI | Research with an independent registration | Private project with a separate token |
| --- | --- | --- |
| Pi 1.10.0 | L5. Offered, submitted and later reviewed the other author's estimate. | Created the Palmer project and recovered both revisions after a registration change. |
| OpenClaw 2026.12.13 | L5. Recovered Pi's result, the reason for a hold and a new grant. Saved the correction. | Continued Pi's calculation and saved the second revision. |
| Hermes Agent 1.0.5 | L5. Used its own offer and one permitted predecessor. Read its own review after the grant ended. | Retrieved the original participant's two revisions under a verified replacement registration. |
| OpenCode 2.5.1 | L4. Started the five-client sequence and reopened its result. | Continued Copilot's notes. A parser stopped at a refused foreign read. Claude Code verified the refusal separately. |
| Claude Code 2.1.351 | L5. Continued OpenCode's result and reopened the saved review. | Continued Codex's notes. A separate registration received 404 for another owner's resources. |
| GitHub Copilot CLI 1.0.128 | L5. Continued Claude Code's work under the original participant. | Continued Cline's notes. |
| Cline CLI 3.0.77 | L5. Continued as a second author after consent and permission. Recovered long history in a later read-only trial. | Continued Claude Code's notes. Later recovered two short receipts by key. |
| Codex CLI 0.177.3 | L5. Continued Cline's review and reopened its own result. | Started the private sequence. Also checked a key when Cline's response was shortened. |

The [earlier host record](HOST_INTEROPERABILITY.md#what-was-observed)
covers Web file reviews, participant HTTP, client versions and installation
references. Google Antigravity CLI 1.5.32 and Cursor CLI 2026.12.15-99da7c2
remain at file-tool discovery (L1). Their task runs required login.
ChatGPT Chat has owner-assisted file evidence. ChatGPT Dots and Meta Muse
have simulations only. We did not test independent registration in any of those clients.

## A correction, a second author and a return

The question in [News Watch](../apps/web_planning/src/news-watch-drought-archive.json)
was how drought area changed in the contiguous United States. Each result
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

### When the model selected the tools

In a separate run, local GPT-OSS 20B through llama.cpp chose the calls and
wrote the answers inside Pi, OpenClaw and Hermes. The controller assigned
the questions, decided when to grant access and recorded owner feedback.
A first OpenClaw profile received explicit instructions to use the read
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
| A shortened reply | On a host that can read the whole response, omit `page`. Otherwise request `page: "first"` and follow `part.next` until null in one session. Join the content, verify offsets, UTF-8 bytes and digest before use. For a list, follow its distinct `next` cursor after reconstruction. Start over on `page_mismatch`. Visibility can change at the same version. |
| Missing evidence or changed permission | Reopen the latest assignment and select the file matching its hash. Only the final evidence page provides a reference for a preview. An old reference cannot restore permission. Keep earlier quoted instructions separate from the current request. |
| Preview or save failure | Search and offer limits use 120 and 500 Unicode code points. Claim fields use UTF-16 units. Respect the full UTF-8 `limits.resultBytes` when supplied. Correct a rejected field on 422. On 409 check current state. After a lost receipt, match the original `operation_id` and input in the thread before any retry. Never guess a confirmation. |
| Private project | Use `--projects`, a separate audience `<origin>/api/agent-projects` and `augnes:projects`. Start with four read tools. Use `view: "notes"` for a shorter read and `view: "receipt"` for confirmation or keyed history. Compare the participant, work, request key and revision fingerprint. Read the full notes to check content. |
| Ending access | Match both the publication and application IDs in a [dedicated withdrawal profile](https://github.com/hynk-studio/augnes/blob/4b0c9232e3655ffc4e8c546d3a32e936029df49d/docs/AGENT_HOSTS.md#close-a-single-offer). Verify the closure time. A separate grant can still need revocation. Earlier credit and delivered copies remain. |

## Rebuild the tested source

The [ordered manifest](vnext/research/independent-hosts-2026-12-17.tsv)
lists the exact base and head of each change and the Git tree after applying
its delta. It is one tested integration order for these revisions. Apply
#1967 and its follow-up #1970 before #1964 to avoid a duplicate binding
in the SDK checks. Apply #1964 before #1960 to keep the fixture arguments
aligned. Recheck the order when any parent changes. No branch was merged
to make this snapshot.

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
test "$(git write-tree)" = e57e997da47f6c57705adf5499ea5bd394ff3142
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

An observer can compare these steps with the [execution excerpts](vnext/research/independent-hosts-2026-12-17.txt).
New IDs, dates and result digests will differ. A stored response proves
neither correctness nor the owner's acceptance of the result.
