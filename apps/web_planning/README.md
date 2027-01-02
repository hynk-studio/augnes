# Web Augnes planning workspace

New to Augnes? [Try your first review](../../docs/START_HERE.md),
[connect your own assistant](../../docs/START_HERE.md#use-your-ai) or
[start as an agent](../../docs/AGENT_QUICKSTART.md).

For a specific task, jump to [Account overview](#account-overview),
[shared work](#scoped-work-succession-1628), [file requests](#ask-for-work-on-files-and-collect-the-return)
or [local development](#run-and-build).

By default, one configured owner keeps independent planning work, its attributed context and
explicitly selected small files. An optional admitted-principal entry also supports
private continuing projects, as described below. Web work neither reads the installed Augnes
database nor creates native work, results or accepted state.

An explicitly downloaded complete export can be admitted by the separate native
[local selected-source handoff](../../docs/WEB_EXPORT_NATIVE_HANDOFF.md). It
requires selected current-revision text and an exact authorized native target;
Web/native stores and Web reconstruction remain independent.

To take one original file into later work, use [Download a saved file](#download-a-saved-file).
For a continuing news question, use the optional [News Watch template](../../docs/NEWS_WATCH.md).

## Start with your own email and resume shared work

An agent arriving at the public recipient home can follow its HTTP `Link`
header or HTML `rel="alternate"` link to `/public-entry.json`. This public
read lists the same research questions and example URLs as the home page.
Its `featured_example` gives the question, finding and case URL shown on the home.
**Start your own question** opens a public News Watch draft. Fill in the three
fields and check your device for the dated Markdown download. The `news_watch`
entry supplies the blank template in `markdown`, its stable download URL in
`template_url`, the template filename and instructions. Both paths work
without an account, including when private enrollment is paused.
`news_watch.continue_in_project` gives the private sign-in destination,
required access and guide for bringing a completed local file into a project.
The public link remembers the News Watch choice for the next project list in
that tab. The author chooses the project and file, then saves the original
alongside the editable article. In a new tab, open the project's **Use a
template → News Watch**. [Bring a local draft into a project](../../docs/NEWS_WATCH.md#bring-a-local-draft-into-a-project)
When the project directory is enabled, `open_requests` links to the HTML and
JSON lists filtered to accepting requests. Its `status` is `open` when at
least one listed request accepts contributions, `none_listed` when that list
is empty, or `unavailable` when the check fails. A disabled directory sets
`open_requests` to `null`. The full directory remains at `directory`, and
`private_work.url` leads to email sign-in. Follow a listing's `request_url`
and its JSON alternate for the current brief, source revision and
participation terms. An open enrollment
setting leaves seat availability to the signed-in check. A request advertises
any supported offer route separately from access to private files.

Follow `assistant_connections.url` for the machine-readable connection catalogue. It identifies the routes this recipient site offers and the native or file-based routes that need separate setup. A client can request a transport and any number of required operations. [Host connection criteria](../../docs/HOST_INTEGRATIONS.md#connect-an-assistant-to-augnes)

On the signed-out home, **Use your AI** opens the Palmer study’s model
settings. **For agents** leads to the agent guide and the two public network
definitions. Neither link starts a review or sends a question to a model.
**Review a study** opens the two-claim comparison in the browser. The drawing
links published resources and illustrates the three routes without reporting
live events or activity counts.

Choose **Start your own question** for a News Watch draft. **Resume** separates a
browser review from a private workspace. In **Resume with an assistant**,
the Research tab also opens a saved Palmer review, a review JSON file or
model settings when independent agent access is unavailable. Use **Account
overview** for signed-in work when offered. Read the full study from the
featured result. Each case keeps its own address when another example is
featured. Open a study from Explore in the same tab to return with **Back to
results**. The query and position travel through tab and history state when
available. Direct visits offer **Explore all studies**. A published observation
and its interpretation have paired links that also work without scripting. The contribution list shows its current intake and links
to the first accepting request or a public research example before its search controls.
Choose any example to inspect the result and try its method. Reading these
published examples works while beta enrollment is paused. The
[research portfolio on GitHub](https://github.com/hynk-studio/augnes/issues/1632)
is also available independently of a Web deployment. The
[public participation design](../../docs/PUBLIC_PARTICIPATION_DESIGN.md) maps the
separate routes for contributing, starting a project and continuing work.

Use **Find a saved review** on the public home or the Palmer entry in
Explore. The study checks this browser for a saved review. Resume rechecks the
CSV before restoring a selection. A new review starts with both claims. When
you return with Back or Forward, the tab may also offer to recheck unsaved
choices from that history entry. Those choices are temporary and carry no
reviewer attribution. Save to keep your work and download the JSON to share it.
An identical comparison shows **Saved**. **Check saved version** verifies its
receipt and the current browser version without another write. A version
in a downloaded filename refers to the browser save. The source revision
and digest in the file identify the CSV. If browser storage is unavailable,
download the unversioned comparison directly.
Opening someone else’s file compares its measurements without replacing yours.
To [draft a follow-up](../../docs/NEWS_WATCH.md), use the action beside the
intended review. A fully matched file has its own question and action.
The short suggestions alongside the selection and file comparison use the
displayed results. Following one moves to the relevant evidence or control.
Checked claims are the ones you will save. Moving between citations and
measurements highlights their connection without changing the selection.
In an opened file, follow a difference to its row or expand **Source, method
and reviewer** for the full revision and hash. A measurement check leaves
the file's wording and the reviewer's identity unverified.

On a deployment with a [public project directory](#public-project-directory)
the same home also offers **Browse public projects** before sign-in. From an
open request, choose **Apply or check my application**. When the deployment
offers email applications, the sign-in page can show the current public
project and question. **Back to request** returns to the terms. Sign in
with your own email to submit an offer.
You can check the decision later with the same email under **Account overview**
→ **My applications**, even after the owner stops accepting new offers.

**Explore** at `/explore` searches published studies and owner-listed
projects. **Read these results as JSON** opens `/explore.json` with the current
`q` and `open` filters. Links to the public home, published studies, Explore and the
public project directory can include the campaign tags `utm_source`,
`utm_medium`, `utm_campaign`, `utm_id`, `utm_term` and `utm_content`.
The Explore HTML page also ignores a single `ref=producthunt` added by the
Product Hunt website button. The JSON endpoints still require their documented filters.
On **All public work**, projects whose published result is also listed as an app
offer that app first. **Open questions** keeps the contribution request first.
Filtering to open requests uses the public directory's current intake.
The recipient Worker can also show the studies with the directory disabled.
Each study links an observation to its annotation and published source.
The Palmer study also lets an editor [review claims and take them into a project](#review-a-published-study).

On the unfiltered **Explore** page, expand **Seven ways to collaborate** below
the listings. Choose a pair of projects to see what they share and which
decisions each keeps. **Four projects** combines three of the examples.
The diagrams work without JavaScript. They grant no access or funding.
To take part, check the terms on the project's current request.

Both `/public-entry.json` and `/explore.json` expose `collaboration_guide.html`
(`/explore#collaboration`) and `collaboration_guide.json`
(`/explore/collaboration.json`). The read-only `augnes.collaboration-guide.v1`
catalogue has no live listings. Use each pattern's `when` and `question` to
check the fit. In `connected_example`, `input_pattern_ids` identifies the two
pairs and `pattern_id` identifies the check they share.

On a deployment with the verified-email home enabled, open the ordinary Web
address and sign in using your own email. An empty workspace offers a first-visit
question. This browser remembers that choice of presentation for each signed-in
account. Existing work and invitations take priority, and direct links open
their original destination. In **Your projects**, use **Preview saved plan** for
a read-only summary. **Open continuing plan** opens the designated work.
The project name filter searches the loaded pages. Load more projects to
include them. To find a more recent save in another work item, open
**Account overview** and check **Latest activity**.

To resume a separate task, expand **Other saved work** under the project
where you kept it. The list reads one page of up to ten work items at a
time and skips the continuing plan. Use **More saved work** to continue
even if the first page only held the plan. **Retained request** means the
first save preserved material from a contribution request. This owner
label survives a change of goal or selected files. It records neither
use nor acceptance.

Expand the item to check its current goal and next steps. **Open work**
opens its editor without replacing the continuing plan. For a saved
follow-up, open the question or its recorded source in a separate tab.
A revision-only basis has no individual source note link. If the selected
head has changed, reopen the list to check the new version. The original
project and its access controls remain separate.

Where work sharing is enabled, a project owner opens a saved work, chooses
**Share this saved work**, enters your email, purpose and expiry, and chooses
**Read only** or **Read and add updates** before confirming the disclosure. You
can sign in for the first time after the owner shares. Refreshing home discovers
the work by its current goal, obligation and stable work ID. Open it to read the
saved history and attachments. With an update allowance you can append an
attributed update and reopen it from home to read the saved revision. The owner
can revoke the grant on the same screen. Reading continues after the last
allowed update until expiry or revocation.

In an open work, select a source note to read its attribution and recorded
dependencies beside the saved text. **Exact source record** includes a link to
the particular note and revision. Reopening it checks current access. The
editor stays on its own revision when you read an earlier citation. **Resume
this work** distinguishes recorded next actions from proposals and questions.
**Handoff** shows the recorded handoff when one exists.

`GET /api/shared-work` returns this verified recipient's active grants across
the deployment workspace, with up to 20 items and an optional `next` cursor.
Each item has `grant_id`, `work_id`, `goal` and `obligation`. Multiple grants
on one work retain their respective limits. An erased work disappears.
On the private entry, project authors also see their project chooser. The
public recipient entry shows work shared with the verified email. An explicitly
enabled [capped browser beta](#capped-browser-beta) also supports named file
requests and lets enrolled owners manage multiple private projects.

For local Codex, the same home works in the browser on either device. The
command-line reader uses the recipient's own Access session and
`AUGNES_WEB_ORIGIN`. Run `node apps/augnes_apps/scripts/file-exchange.mjs shared-work`,
choose a returned grant, then run `node apps/augnes_apps/scripts/file-exchange.mjs shared-setup GRANT_ID received.json`.
The new local file contains identifiers for the existing scoped continuation
reader. Every open and update checks the current grant on the server.

### Chronicle across saved work

From a saved work, open **Chronicle** and use **Projects** to include up to five
other works. The current editor stays pinned. **Browse work** reaches a project’s
other plans. If sharing is enabled, **Shared with me** lists only active grants.
Opening a shared row never opens the rest of its project. The chooser uses
current titles, so selecting new work requires returning to the latest view.
Use the focus menu to narrow an existing selection at a historical cutoff.
Focusing a project filters the timeline and its responses. A source kept
in view still shows responses in its own work. A decision keeps its
sources from the other selected works at the same cutoff.

Choose a UTC date or a time heading to move the cutoff. Choose a mark to
inspect a save. A numbered mark opens its separate records. A single work
can also be read in **Save order**. The calendar uses the first time the
whole predecessor chain through each revision had been recorded. When saved
times disagree, the original timestamp remains visible. Equal timestamps
across works establish no order. **As recorded** shows what the selected
records contained, without claiming when a person learned something.
**Look back** separately shows later observations with a reported occurrence
date through the selected day. It keeps later decisions out of the original
timeline. **Go to receipt** changes the cutoff explicitly.

Choose **Handoff** to resume across all selected works at the cutoff.
The timeline focus and **Direct links** filter stay in place when you
return. The handoff uses saved goals and current read access. It excludes
temporary previews, later reports in **Look back** and Workspace drafts.
Follow a numbered source to its save and, when present, its exact statement.
Use **Back to handoff** to resume on the same page.

Read recorded decisions alongside changes, remaining conditions and open
questions. An indirect use suggests a possible effect. Check applicability
before changing a decision. A current forecast can already have an
assessment, and an older forecast can still need review. Rebuttals keep
their original target when a speaker revises a forecast.

When a citation identifies a specific trial, the handoff keeps the reported
outcome and finding together. The first citation on the displayed pages
includes the original conditions, trial environment, check method when
recorded and limits. Match later citations by source number. These details
describe the writer's account. Check the original before reusing it.

For an open question, compare the latest update with **Earlier report**
when the evidence stage comes from a previous note. Follow each source
number to its exact statement. An earlier request may no longer apply.
**Shared note** means the writer updated more than one question together.
Saved follow-up questions show the conditions supplied with the question.
**Unknown** marks an explicitly unknown value. Omitted fields stay omitted.

**Resolved questions** pairs each question with the statement cited by
its resolution and the author's note. When a reference covers a whole save
or the statement is unavailable, read the resolution note and check the
source. A report of a check does not establish independent reproduction.
Pairs that need review appear with the open questions, marked **Check
evidence**. Reopening a question returns it to the active list.

**Plain text**, **Copy text** and **Agent view** use the same pages and
source numbers. Check each section for additional pages and Outlook for
further reports or positions. A copy includes private text, work identifiers
and full source references. Copying checks access again. A copy already
made stays outside Augnes. Generating a handoff leaves proposals, decisions
and permissions unchanged.

**Direct links** uses exact references among selected works. A citation
declared by a participant is labeled separately from a stored branch,
return, review, handoff or material reference. To record an interpretation,
choose **Add to draft** at latest, review the attribution and save in
Workspace. This adds a regular selected note. The optional source profile
`augnes.chronicle.v1|kind|day-or--|fingerprint-or--|attribution[|detail]`
uses a single `-` for either absent value. Only an Observation can specify
an occurrence day. Observation time uses the note’s existing `observed_at`.
The optional fingerprint identifies the selected revision. Anyone who can
read this note can read the attribution, text and fingerprint. A reference
grants no access. Opening a work never follows a pin automatically. Older
clients can read and export the note. No schema migration is required.

**Find source** checks a saved link without requiring the original project
name. This works with existing pins and saved work, note and file references.
A note with no pin can be searched as text within the selection. Text alone
cannot establish an exact connection. An inaccessible or unconfirmed source
stays unresolved. The user’s own attribution and quotation remain on the note.

In the private editor, **Files from the cited revision** lists files from
that save in the same work. A revision pin alone cannot identify which file
informed a decision. A specific file reference limits the list to that file.
Choose one to read or download. The editor checks its size and digest and
keeps the current draft in place. **Back to work** closes the preview.

If newly selected files have matching names, review the suggested names,
sizes and digests before adding them. Existing selections keep their names.
Cancel to leave the draft untouched. Save to persist the reviewed names and
bytes. The original names are not stored as separate aliases.

Read the pinned version, its conditions and direct responses in a temporary
preview, even with all six rows occupied. Nearby saves are shown separately.
A later save may require review. It does not invalidate downstream decisions.
At **Latest**, **Open in timeline** follows the verified version, **Add and
stay here** keeps the citation selected, and **Cite this revision** stages a
note in the original editor. Returning to a past cutoff clears the preview.
A new check at that cutoff can only show the prefix available then.

On a selected event at **Latest**, **Find other uses** checks other readable
works for direct responses, one matching work at a time. It does not expand
the timeline automatically. The request identifies the selected occurrence
and excludes the other loaded works. Each page considers up to four additional
works. Only an exact saved link in a validated history can confirm a use.
Use **Check next work** to continue. This is a bounded search under current
access, not a count of all uses or an instruction to change any judgment.

**Uses by statement** lists direct pins in this view. **Find exact pins
in other work** narrows the same search to one statement introduced on
the selected revision. It cannot turn a whole-revision citation into a
claim about any particular statement. From a retained decision, **Uses
of this statement** takes you back to its original save. In Agent view
each statement's `pinned_use_indices` point into `uses` in this view.

**Links by file** groups the direct links in this selection by the saved
file position. Regular files, request attachments and returned files have
separate lists. A retained copy records receipt. A return records delivery.
The owner's decision records what was accepted, adapted or set aside.
Expanding the list or opening a preview does not record a use.

At **Latest**, choose **Add to draft** and **Citation** or **Reuse**.
Select a source file or keep the whole revision. For reuse you can also
identify an output already saved in the destination work. Save that output
first if it is still in a draft. Review the note and save in the editor.
This records the author's account. It cannot prove execution or transfer
access. Matching titles, identical bytes and neighboring files add no links.
A carried declaration keeps its original occurrence.

To record an earlier result, select **Saved output revision in your work**
and **Derived work file**. Changing revisions clears the file choice.
Check the revision seal, file number, name, size and digest before staging.
The choice is limited to regular files in the editor's saved work.
Request attachments and returned files have separate manifests.

To retrace a result, keep **Latest** and select its revision mark. Under
**Links by file**, select a file under **Declared sources** to open that
exact copy. **Recorded later** opens the note describing its use. From
a source, **Output** opens the saved result. In the saved file details,
**View file links** jumps to that file's visible connections. Include both
works in the timeline for a cross-work claim.
A cutoff before the declaration hides it in both directions, even if the
result itself was already present. Select a revision tick to set the cutoff.

In Agent view, each `file_links` row has a `kind`, a zero-based `index` and
`use_indices` into the current `uses`. Read each link's role and decision
before interpreting it. A return decision and the material it incorporated
share one entry in this list. A reuse claim can include a
`declared_destination` with its own revision, index and file metadata.
For each regular file, `declared_inputs` contains the visible direct
sources of that output. Each item separates `declared_at` (the later save)
from `source.ref` and `source.material` (the input occurrence), and
`source.declared_destination` (the selected output). This list uses
validated links within the readable timeline. An empty list only describes
this view. No selection-wide count represents all readers or all uses.

**Quick nav** (Ctrl or Command + K) searches the visible history. **Agent
view** previews the same selection locally. It sends nothing to a model.
The local projection identifies saved links that need a check, distinguishes
a retained link from a new use, and shows the same verified preview as the
reader. A missing match in this selection says nothing about the existence
of another project.

**Progress** groups consecutive saves by goal. **Lineage** offers **Episodes
by work** for the selected source and its direct responses. These automatic
reading groups are local to this view. They do not modify records or represent
an adopted account of events. **Outlook** separates forecasts and later
reports. **Capability** separates reports of reuse, results and rechecks.
The corresponding Agent view lists indices into the same `uses` array. An
attribution is a recorded claim. Neither an outcome nor an independent
successor's ability can be inferred from a citation or the number of saves.

#### Check a method on another input

In **Capability**, select the save containing the original method or answer.
At **Latest**, choose **Record a trial**. Select a file, a statement first
made on that save, or the whole revision. For a retained method, check the
original disclosure and its conditions before applying it. Choose a saved
input from the timeline and describe what changed. Save any new files in
Workspace first.

Record **Not tested** separately from an attempt in progress, a failure,
an inconclusive result or a reported success. For an attempt, identify the
account, performer and help or supervision. Link the actual output or failure
record when available. A reported check can dispute the result. Record who
checked, how and any limits, and link the check evidence separately.
**Check fit** checks capacity. **Add to Workspace draft** stages one note
in the original editor. Review and save there.

The trial list follows the timeline filter and cutoff. Open a trial to
compare conditions, read both reports and inspect each source. **File on
save** opens its exact manifest entry. Use the saved work to read the bytes.
**Back to selection** returns to the report. An unavailable source remains
unchecked. A file match confirms which file was cited. The outcome, help,
identity and independence remain claims, even for a named successor.

The optional `augnes.chronicle.v6|Trial|attribution` profile uses an ordinary
selected note with at most four pins and the existing 2,000-character limit.
A pin names a sealed revision and optionally an authored statement or a
zero-based file index in that revision. Readers of the note see the entered
text and pins. No new access, file copy or permission follows from a pin.
Keeping the same note on later saves does not record another trial.

**Back to selection** follows the local trail. Escape closes the open panel, then returns to Workspace.
Leaving the tab clears the records. A fully loaded timeline keeps only work
references, role labels and navigation state in memory. On return, Chronicle
checks the selected versions and access before reloading their histories,
then checks again before restoring the selection. An open picker or unfinished
load closes instead. Unsaved Workspace changes stay in the tab.

The editor loads the Chronicle module on demand. The private
`GET /api/project/chronicle` picker pages 20 projects or grants, or 10 work
heads inside a project. It reuses account and work admission. Only explicitly
selected histories are fetched, at most two at once, using the normal
validated readers and existing per-work limits. A final check of all selected
heads, erasures and grants precedes display. The browser rechecks on focus,
before shared interactions, and at expiry or 30 seconds for an open shared
view. Revocation is observed on a check. A failed peer check clears the whole
selection. Loss of the temporary preview alone removes its details without
discarding the timeline. Loss of editor access clears the private workspace.

A source check uses the same private route and editor identity. The
`X-Chronicle-Find` header carries the citing occurrence, link index, cutoff
and page cursor. The Worker re-derives the link from validated history. It
does not accept a bare target fingerprint. One page checks at most 20 owned
work IDs or active work grants, bounded by 1,024 revision keys per work.
After three pages the reader asks before continuing. Only the citing and
matching histories are validated for a preview. The server sends a summary
of the exact version, up to six direct responses from the source work and
nearby context. A second check covers access and head changes before
display. The preview stays out of URLs, bookmarks, persistent storage,
search indexes, public pages, CLI and MCP permissions.

For reverse lookup at Latest, **Find file links in other work** adds a
zero-based `file_index` to the existing `other_uses` request. The index
must exist in the selected revision's regular file list and cannot accompany
`statement_index`. Filtering precedes ranking and preview limits. Each
page rechecks current access. A missing result leaves usage unknown.

An ordinary v1 Citation or Reuse can append `|file:<index>` to its pinned
source. Reuse alone can then append `|to:<revision>:<index>:<64 hex digits>`
for an already saved file in the declaring work. Both precede any `|detail`
suffix and fit within the existing 256-character attribution field. The
revision seal binds file order. An invalid selection cannot resolve to a
different file or broaden to the whole revision. Older readers retain
unrecognized declarations as ordinary notes.

#### Decisions and review

At **Latest**, choose a whole revision or a particular statement. Use
**Find source** to read a cited version and choose a direct response from
the same preview. Open the selection count to inspect or remove choices.
**Write decision** accepts up to five choices for one decision. Give each
a role and, where needed, its local scope. **Context only** marks a
reference that the decision does not rely on. Browsing adds nothing.
**Lineage** identifies earlier decisions and rechecks without assigned
roles. A pin on one of these notes names the whole revision. It does
not identify which of several statements informed the decision.

Check the destination and **Check fit** before adding the note to the
Workspace draft. Repeat to write another decision with separate evidence.
Save in Workspace. Each note uses one of the eight available source slots.
The complete note, including pins, must fit in 2,000 characters. The
selected context has a separate byte budget. Return to the
editor and save before leaving the tab. Temporary selections and unsubmitted
Chronicle forms are local to the open reader.

With one source selected, **Record change** can describe a correction,
withdrawal, condition change, objection, observation or verification.
**Quick nav → Review changes** checks the selected histories, six cases
per page. An unchecked link may have a source outside these histories.
Inspect that save and use **Find source**. A preview can check that one
link without adding a timeline row. For a wider comparison add the work,
or follow **Find other uses** on the target to examine another response.
There is no complete reverse index. A later save by itself cannot
establish a correction. Access loss does not withdraw a statement.

Each case compares one decision, one adopted basis and one change.
A revision-wide pin overlapping a single statement calls for a scope
check. Another decision that uses this decision is a possible indirect
use. Check its own conditions separately. Personal awareness and current
validity remain unknown. Inspect the case from the deciding work to
**Record review**. A change, an opinion in another work or a review of
a different basis cannot close this check. **Defer** and **Request
evidence** keep it open. Other outcomes leave the earlier judgment
intact, including any unanswered questions. A further change has its
own case. Conflicting outcomes on one save have no implied order.

Open a case to see possible indirect uses in the selected histories.
**Show more uses** continues that list one page at a time. At Latest,
**Find uses** checks other readable work for pins on the exact decision.
**Check uses of an update** searches for a particular amendment separately.
These searches start only on request. Each result is a reference whose
role and current scope still need checking. Closing the result returns to
the case, rechecking any source preview before showing it again. No match
in the selection tells you nothing about work outside it.

The optional `augnes.chronicle.v2|kind|attribution` user declaration
holds a short JSON note. Its `basis` entries store role, revision fingerprint,
optional statement reference and optional local scope. A review binds
the decision, basis and change in that order. Its occurrence marker
distinguishes deliberately repeated reviews with identical reasons.
A carried note still belongs to its first authored revision. Existing
citations or supporting details on the same save do not establish
adoption. Readers of this work can see the saved note, including the
pins and anything typed into it. No grant or private source body is
copied by choosing a role. A fresh choice is rechecked in the editor
before the initial save request. A stored declaration cannot authorize
a read. Earlier clients can retain the note as text.

**Decisions & questions** follows one authored decision through the
selected histories at the current cutoff. **Needs attention** also
finds questions on a completed review. Open an entry for its exact
statements, history and the Agent view of the same page. Closing a review,
leaving a field blank and omitting a note from a later selection never
resolve a question. A later legacy review without a disposition leaves an
earlier question for confirmation. Equal words on other cases remain
distinct. On the same case use the separate-question checkbox to ask a
second question with identical wording.

Use **Update question** to record what happened and why, including a
replacement or a reopening. You can choose one source before opening the
form and explicitly pin it to your report. Each report keeps its own
evidence. Receipt, checking the result, declaring an answer, independent
verification and authority to act have different meanings. Recheck a
changed source before relying on the answer. Only visible changes in the
selected histories or authorized preview can raise a warning. Use
**Record check** to answer a particular challenge to this evidence.
That Follow-up pins one examined change and updates one question.
Any new evidence needs its own pin. Other changes still require attention.

**Adjust selected context** can leave
previously saved, independent declarations out of your next draft. Changes
to that selection take effect when you add the new note. Review the
selection again in Workspace before saving.

The optional `augnes.chronicle.v3|kind|attribution` declaration uses the
same whole-note, history and export limits. The first question and up to
four additional prompts belong to one statement. Each question has a
local ID made from that statement's source reference and slot. A Review
or a Follow-up in the deciding work can update up to five questions,
identifying the expected previous step. Replacements get their own slots.
Stale and concurrent dispositions need confirmation. The reader rebuilds
this register from the authorized prefix of the chain. Its short list of
changes on each active basis examines up to six matches. Use **Review
changes** for the paged list across selected histories. A selected snapshot
alone cannot restore it. Earlier readers can keep the note as text, but
cannot reconstruct these updates and may still suggest prior cases. Use
the complete work export to preserve authorship and the chain.

**Effect on this decision** starts at **Review only**. Choose **Use
both** to keep the previous basis and adopt the examined change in a
specific role. **Replace part** asks for the scope of the new basis and
what continues to apply from the earlier one. **Replace this basis**
retains the old use in history. You can also change scope, stop using
one of several bases, restate a decision or explicitly withdraw it.
An ordinary Keep, a request for evidence, an answer and an examination
by themselves add no dependencies. For an independent decision use
**Write decision** and choose its own basis.

A v3 Review can record an optional `effect` with its expected previous
version, action and just the new terms. This requires the original
decision, a recorded use and the exact change under review. A change
taken up in a review can itself receive a correction. The reader checks
the new use and preserves reviews that belonged to a previous application.
A later reply to a retired basis stays historical. A scope description
is for the reader to compare. Chronicle does not interpret natural
language to rule out a possible impact.

For an unchecked addition, **Check for changes** goes straight to the
source of the most recently adopted basis that still needs a lookup.
The shortcut performs no search until you select it. A lookup that
cannot confirm a source leaves the reason unknown. Check the other
bases separately or add their works to the timeline.

A prior-decision pin can refer to the original or a particular recorded
amendment. Include that work to check the intervening editions. A
whole-revision overlap requires a scope check. Each decision remains
with its own work. A previous review with no explicit update cannot
establish new terms. On conflicting edits check all proposals against
the last uncontested version before recording a fresh response.

Run `node scripts/test-web-planning-chronicle.mjs` for model checks and
`node --import tsx scripts/browser-web-planning-projects.mjs --decisions`
with the local browser test environment for the isolated save and
fresh-session flow.

### Forecasts and outcomes

Open **Chronicle → Outlook** in a saved work. At Latest, use **New
forecast** to record a participant and a statement. Choose input
statements first if needed. Add just the details worth recovering. A
condition, a UTC review day, an event or window, a test, a reason and
a reason to reconsider are optional. Express confidence in words or as
a probability from 0 to 100. Only the date drives the reminder, at day
granularity. Check the actual window yourself.

* **This record** uses explicit links, including different claims on one
  save. **To review** covers the selected histories, even outside a focused
  row. Reach it from **Quick nav** too.
* **At forecast time** stops at the authored revision and excludes tied
  saves in other work. If a required predecessor arrived later, only the
  first complete history is available. **Reveal next save** steps in
  revision order in one work or to the next available instant across
  works. Ties across works have no implied order. During replay, labels
  use saved goals and access remains current. **Look back** explicitly
  discloses later observations outside the cutoff.
* **Respond** adds to your Workspace draft. A forecast can have multiple
  observations, actions and reported results. To share an observation,
  choose another forecast and assign **Forecast addressed**. Event date,
  reported observation time and receipt are separate. Flag actions that
  could have changed the outcome. The alternative remains unobserved.
* **Check report** records a finding on one report. **Assess with this**
  compares evidence with a particular forecast. A judgment of full,
  partial or failed agreement needs an observation or result addressing
  that forecast. Record insufficient evidence, changed conditions,
  conflicts or an unassessable outcome when appropriate. Recorded checks
  and findings do not establish independence.
* **Linked records** separates alternatives, revisions, changes to
  evidence, dependent decisions and possible downstream uses. Longer
  lists start folded. **Decisions** jumps to judgments citing this exact
  forecast, including their scope and a first set of downstream uses.
  **All linked records** restores the previous page. The comparison can
  show an example of a change still to review, even when you have filtered
  the list to decisions. A report can link directly to a correction,
  objection, withdrawal or condition change on one of its exact sources.
  Compare the report separately. The link does not change the finding
  or establish which author knew of the change. Search for
  further uses of an exact statement at Latest. The timeline still shows
  the whole save. Compare conflicting accounts, including positions on
  the same revision.

#### Participants and changes of opinion

Every new assessment or report check starts a separate position.
**My statement**, **Self-report**, **Attributed account** and **Successor**
describe how the writer presents this statement. A rebuttal names an
earlier statement and adds a separate position. A self-report remains
a reported finding. A different label does not establish independence.
The work, project author, name, model and occurrence marker do not
identify the speaker. A continuation records the sign-in method and
principal for that update alone. It keeps the existing selection intact.

At Latest, open **Change my forecast**, **Change my assessment** or
**Change my result check** in the original Workspace. Verify the statement
and its pins, confirm that it is yours, enter the reason and review the
draft before saving. A name can change. This declaration of continuity
leaves the speaker’s identity unverified. An attributed account has no personal edit action.
A reader of shared work can respond from a separate authorized Workspace.
A grant to report on that work does not authorize editing its statements.

* **Revise** advances that position. An assessment can carry examinations
  of exact evidence along its valid revisions. Cite a matching report or
  observation again to make a comparison.
* **Replace** starts the evidence review over for this position.
* **Withdraw** retires only this position and records the reason. A
  withdrawal cannot restart a retired position. Other current positions
  keep their own evidence. A change stays open until all current
  assessments have examined it.
* Earlier words, reported findings and reasons remain in **Linked
  records**. The list distinguishes current, superseded, withdrawn and
  unapplied entries. Compare the status in **To review** and **Agent view**
  at the same cutoff. A later edit cannot change an earlier snapshot.

#### Storage and compatibility

The optional `augnes.chronicle.v5|kind|attribution` declaration is one
ordinary selected note. Its canonical JSON includes `voice`, text, a
per-composition occurrence marker and up to five role-bearing pins.
Each statement pin binds the first authored revision fingerprint and
`source_ref`. The seal includes the work. An assessment pins its forecast.
A check also pins the exact report addressing it. A rebuttal uses
`Rebuts`. An edit names its current predecessor with `Revises`,
`Replaces` or `Withdraws` and, after the first step, pins the
`Original statement` separately. The `change` field binds the expected
previous save, explicit confirmation and reason. For withdrawal the text
itself is the reason. A carried note keeps its first occurrence.

The reader rebuilds the projection from the authorized history prefix.
A wrong target, unresolved input, changed voice or stale base cannot
advance a position. Competing edits on a single save leave the previous
position current. Resolve them with one fresh edit. Ordinary save tickets,
conflict review, replay and access checks still apply. Earlier v1 and v4
statements retain their original form. Earlier assessments and checks
stand separately. A v4 change lacks explicit confirmation and remains
visible as unapplied. Respond separately without assigning an earlier
speaker an identity. A revision-wide reference alone cannot assign a
result to an individual claim.

The same limits apply to the whole draft, including eight selected
materials, 2,000 characters per note and 12,000 bytes of selected context.
**Check fit** accounts for explicit omissions. Readers of the destination
can read the saved words and pins. A pin confers no access. Earlier
clients can carry a v5 note unchanged as unclassified text. No migration
or separate store is required. Agent view shares the same pages,
warnings and draft options. The original `review.outcome` remains
`unverified`.

Run `node scripts/test-web-planning-chronicle.mjs` for the model and
the frozen v4 comparison. In the same isolated browser environment, run
`node --import tsx scripts/browser-web-planning-projects.mjs --outlook`
for the forecast, recovery, cross-work recheck, keyboard, touch and replay
exercise. Use `--opinions` for participant declarations, editing, races,
shared access, export and fresh-session comparison with Agent view.

### Account overview

Open **Account overview** in the signed-in workspace, or read `GET /api/account/overview` under the same session. A local assistant can run `node apps/augnes_apps/scripts/file-exchange.mjs overview` using its existing `AUGNES_WEB_ORIGIN` and private Access login. The response uses `augnes.account-overview.v1`. Select an item's `url` on the same origin to reopen it under the current account.

On sites with email applications, the browser also shows **My applications**.
Each link reopens your own status. The browser hides a question’s title
when its source is no longer current. Application history stays out of the
account API, CLI and MCP overview.

| Section | What the account can see and do |
| --- | --- |
| `owned` | Resume the designated continuing plan with its saved goal, revision and any next step recorded on that revision. Open the most recently saved work separately through `latest_activity`, including its goal, revision and save time. |
| `shared` | Reopen shared work and its stated obligation. A contributor can add an update while the grant has an allowance left. |
| `requests` | Read the disclosed brief, see whether it still accepts a return, or reopen the participant's own saved return. |

For an owned project, `plan_step` identifies the step recorded on the current revision by `kind`, `text` and its exact work reference in `basis`. Only an `owner_decision` or a newly selected `next_check` also appears in `next_action`. A `recipient_proposal`, `request` or `return` retains its own meaning even when the reader owns the project. To see earlier steps still relevant to the plan, open the saved plan preview or resume the work. Both use `resume.next_steps` and show each step’s originating revision.

Each section returns `available`, `items` and its own `next` cursor. A fresh assistant can follow `?section=shared&cursor=…` or the CLI equivalent `overview shared CURSOR` to continue that section. A section marked unavailable cannot establish that the account has zero work. The overview reports the account's actions in the ordinary workspace. The overview reader itself has read access. Private and public recipient ingress retain their respective project-access rules.

For each owned project, the latest activity points to the most recently saved
work head, including projects with more than sixteen works. Its link can
differ from the designated plan. Archived material opens for reading. For a
beta owner, the owned section also includes account usage and remaining
capacity. Shared readers and invitees see only work disclosed to them.

**Connect an account assistant over MCP.** On a selected public recipient installation, the operator may set `ACCOUNT_MCP_MODE=workos-overview-read-v1`, `WORKOS_ACCOUNT_MCP_ISSUER` and `WORKOS_ACCOUNT_MCP_CLIENT_ID`. Use a pre-registered public OAuth client distinct from the browser login client. Register the exact HTTPS resource `<recipient-origin>/mcp/account` and the single application permission `augnes:read-overview`. Use the verified user-bound WorkOS claim documented under the [participant resource](#remote-mcp-lookup-of-a-participants-file-return). The account resource has its own audience and independently selected client.

The assistant uses MCP HTTP `2026-07-28`. Resource metadata is at `/.well-known/oauth-protected-resource/mcp/account`. After the user's sign-in, `tools/list` exposes `augnes_get_account_overview`. Call it with `{}` or with a section and its cursor. Its structured `result` and its text JSON carry the same overview as the account API. Installation settings leave this remote connection disabled by default. [WorkOS MCP authorization](https://workos.com/docs/authkit/mcp) · [MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)

From the checkout, run `node --import tsx --test scripts/test-assistant-account-overview.mjs` to exercise the Web, file requests and local CLI with separate accounts. To exercise the remote account reader with a local recipient and a controlled issuer, pass the installed `@modelcontextprotocol/inspector@2.18.0` package directory to `node --import tsx scripts/test-mcp-account-overview.mjs`.

#### Manage assistant connections

On a recipient site with account or participant MCP enabled, sign in and choose **Account overview** → **Manage assistant connections**. The page at `/account/connections` shows 20 connections at a time, starting with each consent's first authenticated use. **Active** means Augnes allows that connection. The provider, token permissions and current invitation still determine what it can do.

- **Pause** blocks the next discovery or tool call. **Resume access** allows a valid token to work again.
- **Disconnect permanently** blocks existing and renewed tokens for that consent. Reconnecting requires the issuer to supply a different consent ID. Manage the provider's consent and refresh tokens separately.
- Every device, host and resource using the same issuer, user, client and [WorkOS Connect consent](https://workos.com/docs/authkit/connect/token-claims) (`sid`) in this workspace shares one control. Use distinct client registrations for independent controls. Each label shows the client's configured routes. Browser and private CLI sessions, independent agent registrations, invitations and saved returns keep their existing authority and history.

An authenticated browser session and a current form are required to change a connection. MCP tokens cannot operate these controls. A change invalidates older forms and requests still awaiting their final check. Participant saves also check the connection version in the database write. A save that committed before a disconnect stays saved, even if the receipt was interrupted. Use the original request key through an authorized connection to check the outcome.

**Installation.** Apply `0020_mcp_connection.sql` before serving either remote MCP resource. Use the same WorkOS environment for browser and delegated users so the verified browser user ID matches the token subject. The account tool reads project data only. First authentication records the workspace, hashes identifying the user, client and consent, first-use time, local state and version. This table holds no email, token or raw consent ID. Retain disconnected rows. If the store is unavailable the Worker refuses authenticated MCP calls.

Each resource accepts its existing single client setting or one JSON list in `WORKOS_ACCOUNT_MCP_CLIENTS` or `WORKOS_PARTICIPANT_MCP_CLIENTS`. For example, use `[{"id":"client_first","name":"First assistant"},{"id":"client_second","name":"Second assistant"}]` with the registered public client IDs for that resource. Configure 1–16 distinct IDs, separate from browser sign-in. Setting both the single value and the list on one resource disables its use until corrected. The deployment defaults keep both resources off. [Local controls and host checks](../../docs/HOST_INTEGRATIONS.md#test-assistant-connections-without-external-accounts)

### Review a saved recording with your own agent

In an owner workspace, add a short MP4 under **Files** and save the revision.
Choose **Review a recording with your own agent** in the same section. Each
request covers one saved MP4 of up to 256 KiB and one question, such as
“What changes on screen at the second beep?”

1. Pick the recording and enter a single line of up to 240 characters. Download
   both files. Match the suffixes on `recording-….mp4` and `question-….json`.
   Keep the question file. After reopening, copy its `question` back into the
   field for the same saved file and revision.
2. Give only this pair to a session that can hash the original bytes, hear
   audio and inspect timestamped frames. Ask it to follow the request.
   Share only material you can disclose, including any metadata in the MP4.
   Augnes makes no model call and sends nothing to the agent. The request
   omits private identifiers, project notes, the original filename and the
   expected file digest. The text you type is included.
3. Choose `recording-result.json` (up to 4 KiB). Check the reported audio,
   visual observation, time interval, finding and uncertainty. **Add observation
   to this draft** stages an editable, unverified note. Save as usual and
   reopen to compare with the original. Prepare new requests after a save.

The `augnes.recording-review.v1` request includes the exact return shape.
Copy `binding` unchanged and compute `recording_sha256` from the original MP4.
Stop if hashing is unavailable. Report `audio` and `visual` for one interval
in seconds (`start_s`, `end_s`). Use JSON `null` for missing observations or
both missing times. Leave `finding` null if either channel or timing is
unavailable, or if the answer is uncertain. Always describe `uncertainty`.
The checks detect swapped questions, revisions and files. They cannot verify
the reviewer, the content of the observation or the duration of an arbitrary
MP4. Times above one hour are refused. A match grants no approval.

**Fallingwater example.** Start with **Your projects → Use a template →
Design Review · Fallingwater**. The separate study kit supplies the recordings,
plan, photographs and credits. Only the two recognized six-second recordings
offer inline playback and the default A/B question. R7 is the simulated
request. Q2 is a timing control. Review each separately, stage both results
before saving, then check the plan and the open and closed views. Changing the
question permits a free-form finding. For the public exercise or public AI
brief, use the existing Lounge and Connect links where available. Neither
receives the private question or files.

**Native snapshot.** Select a pre-execution revision with an attributed source
`filename.mp4 · SHA-256 <64 lowercase hex digits>`. Use the exact packet ID,
original MP4 and same UTF-8 question file for both commands. Only the two
study clips accept `-` in place of `question.txt` for the default question.

```sh
node --import tsx scripts/recording-review.mjs prepare PROJECT.augnes-project.json PACKET_ID clip.mp4 question.txt
node --import tsx scripts/recording-review.mjs assess PROJECT.augnes-project.json PACKET_ID clip.mp4 question.txt recording-result.json
```

The commands read selected files and print a request or proposed note. Web
and Native requests have separate identities. A snapshot can reproduce an old
review. Check the current work before carrying an observation forward.

### Review a published study

Choose **Review a study** on the home page, or open
`/research/palmer-penguins` and choose **Check in this browser**. The browser
checks the pinned CSV and fits the two pooled and six group slopes. Select the
sentences to retain or revise and save the comparison on this device. Its JSON
includes the source revision and digest, cited measurements, proposed wording,
next question and condition for rechecking. Local calculation, save and
download work without a model. Use **Open a review file** to reopen the
download in another browser. The page compares its source revision and rows
with the current measurements and displays the recorded wording and reviewer.
The study and its published evidence also work with JavaScript disabled.

On a first visit, **Try a sample handoff** starts with both claims selected.
If a compatible review is already saved, **Switch to successor** uses that
selection instead. Test the species pairs, then open **Compare the four
samples on a plot**. Compare all 333 birds with recorded sex against each of
the three pairs on the same axes. The Adélie and Chinstrap pair has a positive
slope even though the full set has a negative slope. Changing the view leaves
the judgment unchanged. Choose whether to reject the new claim.
**Download follow-up JSON** includes
the original review, the new decision and its evidence. Open the file in
another browser to check both against the published CSV without a model.

On the public study page, open **Copy selected claims** after checking the
measurements. The preview includes the checked claims and a link back to the
review. Choose **Include the CSV edition and cited measurements** to add the
published CSV link, revision, SHA-256 and only the rows those claims cite.
If the source is missing or no longer matches the study, you can still copy
the claims and activity link. Copying does not save or submit the review.

To carry the review forward, open the intended **saved work** and choose
**Attach a research review**. Inspect its basis, choose **Add review to this
draft**, then save the next revision. Use **Read saved research review** to
reopen its claims, citations and recheck condition. The saved file identifies
the exact work revision selected for attachment and preserves the original JSON.
An authorized person or client can retrieve that file from the work or its
complete export. Reconsider its applicability when either the source or the
project advances. The [selected-source handoff](../../docs/WEB_EXPORT_NATIVE_HANDOFF.md)
can carry selected text into an authorized local project.

The same attachment control accepts a Palmer follow-up. Preview and readback
load the public CSV and recalculate the result in the browser. If the CSV
cannot be verified, retry when it is available. The file cannot establish
authorship or prove a model ran. After saving, use **Read saved research
review** and **Download follow-up JSON** to recover the exact file. In Palmer,
choose **Open a review file** and then **Open rechecked follow-up**.

#### Run a review method in a browser

Agents can discover the same study through `evidence_review` in
`/public-entry.json` or the study's HTTP `Link` header. The site publishes
two [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
networks on the existing Web ingress.

| Logical network | Public artifacts and behavior |
|---|---|
| `/agentic/augnes_review` | At `/agentic/`, the manifest points to the resolved editor and evidence-reader graph. The normal study page loads the browser runtime. The registered local read recomputes the observed measurements. |
| `/agentic/methods/scope_review` | At `/agentic/methods/`, the manifest publishes a data-only reviewer that accepts public claims and identified comparison rows. Another site can load this network into its own browser runtime. Each base also serves `links.json`. |

An installation may set `AGENTIC_REVIEW_PEER_URL` to an exact HTTPS network
URL ending in `/scope_review`. The visitor can inspect the destination and
allow or decline the contact. The caller's tab executes the downloaded method
with its own router. Its inputs are projected from the measured public rows.
Only the manifest, graph and link resources accept anonymous cross-origin
reads. The same installation publishes the method for other callers.

From the repository root, run the focused tests and authenticated work handoff
with the commands below. The journey uses the repository's Chromium fixture
and a scripted model. Set `AUGNES_BROWSER_EXECUTABLE_PATH` if Chromium is
outside its usual location.

```sh
node --import tsx --test --test-concurrency=1 scripts/test-agentic-review-*.mjs
node --import tsx scripts/test-agentic-review-project-handoff.mjs --workbench
```

#### Fund optional model calls

Choose a trusted service binding or the built-in Cloudflare endpoint, then
configure the model and budget. Choose a model that streams tool calls.

| Binding | Operator contract |
|---|---|
| `AGENTIC_REVIEW_INFERENCE` | A trusted Fetcher for an operator-controlled, tool-capable model gateway. Its fixed service path is `/v1/chat/completions`. It accepts OpenAI-compatible chat messages and returns SSE with tool calls. The service owns its provider credentials. |
| `AGENTIC_REVIEW_CF_ACCOUNT_ID`, `AGENTIC_REVIEW_CF_API_TOKEN` | For direct [Workers AI Chat Completions](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/), set the account ID and store its scoped API token as a Worker secret. A configured service binding takes precedence. |
| `AGENTIC_REVIEW_MODEL` | Single model ID allowed by the gateway. |
| `AGENTIC_REVIEW_BUDGET` | Separate quota database initialized with the [reservation schema](agentic-review-budget/0001_reservations.sql). |
| `AGENTIC_REVIEW_TOTAL_CALLS`, `AGENTIC_REVIEW_VISITOR_CALLS` | Positive decimal lifetime reservation limits. The visitor limit must fit within the installation total. A forwarded call consumes its reservation even if its response is lost. |
| `AGENTIC_REVIEW_PEER_INSTRUCTIONS_SHA256` | Optional SHA-256 of a different peer reviewer's vetted instruction text. Supply it when funding that version of an external method. |

The study sends credential-free requests to the same-origin gateway.
The gateway admits the supported review operations, reserves against both
limits atomically and bounds input, output and elapsed time. If a gateway,
budget or peer is unavailable, the visitor can still use the measured
comparison. Normal project decisions and saves follow the existing work review
and revision contracts.

#### Connect a personal model

**Model settings** shows whether this installation offers the Palmer
reviewer a site model. Browser checks and saves work without one. Where
available the site default uses Augnes funding subject to the configured
limits. Personal requests use your API account or Otari workspace.

Choose a preference for this tab on the same origin. For a personal model,
open the Palmer study, choose **Model connection** and authorize it on that
page. A reload or new page needs a new credential. Apply or cancel a pending
change before asking for review. **Disconnect** or **Clear preference** clears
the personal selection. Where available the button also identifies the site
default it will select.

For a direct or self-hosted Otari endpoint, supply its HTTPS API base, model
identifier and a scoped key. The endpoint must allow browser requests from
Augnes and implement Chat Completions with streaming tool calls. Hosted Otari
supports US and EU workspaces, a manually entered regional key, and **Connect
with Otari** to authorize a site-specific, revocable key. A personal review
uses the selected model for the editor, evidence reader and any approved peer.
An error stops that review. The site-funded route requires a separate selection.

The credential stays in page memory and travels only with model requests to
the selected API. A custom public HTTPS model uses an isolated browser worker.
An installation can add space-separated, exact trusted gateway origins to
`MODEL_CONNECTION_ORIGINS`. Loopback HTTP is available for local development
when both the Augnes page and the explicitly configured API are on loopback.

On Palmer, **Check the claims** recalculates eight slopes locally. **Ask an
agent to review** uses the displayed provider and payer. A saved personal
review uses `augnes_evidence_review.v2` with the connection type, model and
origin. Site and local reviews continue to use v1. Current readers accept both.
The paired browser regression runs with
`node --import tsx --test scripts/test-model-connections-journey.mjs`.
For a real local comparison, point `PALMER_LOCAL_DIRECT_BASE` and
`PALMER_LOCAL_OTARI_BASE` at two loopback APIs backed by the same model. Supply
`PALMER_LOCAL_MODEL` and their respective `PALMER_LOCAL_DIRECT_TOKEN` and
`PALMER_LOCAL_OTARI_TOKEN` in the test process environment. The same test
then records each route's elapsed time and whether the editor and peer cited
the eight recalculated measurements. A completed HTTP response can still
produce an incomplete review.

### Review Palmer in your own agent session

Open a saved Web work, expand **Attach a research review → Review Palmer with your own agent**, choose a host and download the request. Give the file to your usual ChatGPT, Codex, pi or other file-capable agent. The agent gets the public CSV edition, eight recalculated measurements, the two draft claims and a reference to this work revision. Private notes, files and account credentials stay with their owners.

Ask the agent to follow the instructions in the file and return `palmer-review-result.json`. Its JSON object contains the original `binding` and two `claims`. Each claim gives its `id`, an `assessment` of `retain` or `revise`, and the relevant row IDs in `evidence`. Choose the result in the same work, inspect the checked claims, select **Add review to this draft**, then **Save**. **Read saved research review** reopens the retained source. The host handles inference through its own account and model settings.

For an agent with the owner's private Web connection, download the original work's **Connect an assistant to this task → Download task setup** and pin its private origin with `AUGNES_WEB_ORIGIN`. The [private assistant setup](#connect-a-local-or-hosted-assistant) explains the existing Web login. The local CLI supports a two-step handoff. Here `TASK` denotes the private setup file, and `codex` is the selected host.

```sh
node apps/augnes_apps/scripts/host-review.mjs prepare "$TASK" codex > palmer-review-request.json
node apps/augnes_apps/scripts/host-review.mjs return "$TASK" codex palmer-review-result.json
```

Two tools, `prepare_palmer_review` and `return_palmer_review`, let a host perform the same round trip itself.

| Host | Connection |
| --- | --- |
| Codex | Use the CLI above or configure a local stdio MCP server with the command below and host `codex`. |
| pi | Set `AUGNES_HOST_REVIEW_SETUP` to the absolute setup path. Start the user's pi with `pi --no-extensions --no-mcp --tools prepare_palmer_review,return_palmer_review -e /absolute/path/to/apps/augnes_apps/scripts/pi-palmer-review.mjs`. The optional `AUGNES_HOST_REVIEW_SETUP_SHA256` pins the setup bytes across launches. |
| ChatGPT | Use the Workbench file workflow in a chat that accepts files. An authorized private ChatGPT app can also point its own [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) at this task's stdio server with host `chatgpt`. |

```sh
npm ci --prefix apps/augnes_apps/scripts/host-review-mcp --omit=dev
node apps/augnes_apps/scripts/host-review-stdio.mjs "$TASK" codex --check
```

Use `--check` from a terminal before adding the server to a host. It loads the
review SDK and checks the selected owner setup and origin locally. A
`prepared` result gives the `setup_sha256` value. Web access and tool
discovery still need a live connection. If the host reports a closed
connection, run this check in the same environment. For `missing_review_sdk`,
install the nested package above. The root installation alone omits it.

Once you have verified the intended task, copy its full `sha256:…` value into
`AUGNES_HOST_REVIEW_SETUP_SHA256` in this task's private launch environment.
The review CLI, pi extension and stdio server all accept this optional pin.
Keep it across restarts. If you see `setup_changed`, check which task the file
selects before using a new pin. A pin cannot grant Web access.

For normal MCP startup omit `--check`.

```sh
node apps/augnes_apps/scripts/host-review-stdio.mjs "$TASK" codex
```

For a host configuration use absolute executable, script and setup paths and explicitly supply the trusted `AUGNES_WEB_ORIGIN` to the adapter. Each tool call rechecks the selected task's Web access. A successful return creates an ordinary private source attachment and reads back its exact bytes. If the response is lost, resubmit the same binding and judgments to recover the receipt. If another edit advanced the work first, prepare a fresh review against its new revision.

Every host produces the same `augnes_evidence_review.v2` format, including the measured evidence, cited claims, next question and recheck condition. The host label records the user's host selection. Project adoption remains a separate decision. The first supported study is Palmer, with a saved Web work as the return destination.

#### ChatGPT file trial

On 8 December 2026 a separate, signed-in ChatGPT Chat reviewed the request downloaded from revision 1 of a saved Palmer work. Its result retained the pooled claim, revised the within-group claim and cited all eight measurement rows. In an isolated Workbench, the owner checked the downloaded result, added one review source and saved revision 2. After a fresh sign-in, the original work returned the same canonical review and attachment bytes that had been staged. This trial used the file route. [Tested revision](https://github.com/hynk-studio/augnes/commit/ea1ca6ff773016d80405104bcaf0c17c1b7e789b)

### Enable a public email entry on Cloudflare

The two Workers use separate HTTPS origins and the same D1 workspace. The
private Worker keeps its existing Cloudflare Access audience and admission
policy. Admission on the private Worker gives the same email no project
authority on the public Worker. A new visitor chooses **Sign in with email** at the ordinary
address, completes hosted AuthKit sign-in and returns to their shared-work home.
An existing grant link returns to that work after sign-in.

With JavaScript enabled, email sign-in keeps a project link to a particular
work or cited note. A shared work link can also reopen a cited note within
its grant. Augnes checks access again and matches the cited revision, fingerprint
and note before showing it. A link to a later page of shared work or assistant
connections resumes at that cursor within the signed-in account's own list.

For an authorized, isolated hosted trial:

1. Build the public Worker with `npm run web:build:recipient`. The generated
   `dist-recipient/wrangler.json` names a distinct Worker, has a placeholder D1
   ID and contains no live routes or secrets. Use the existing migration owner
   through `0012_read_only_sharing.sql` for read-only grants. Point both trial
   Workers at the same trial D1, owner and workspace/project/author mappings
   and existing signing secret.
   Each Worker has its own exact HTTPS `APP_ORIGIN`. Enable
   `PROJECT_ENTRY_MODE=admitted-private-v1` and
   `PUBLIC_SUCCESSION_MODE=verified-email-home-v1` on both. Set
   `PUBLIC_RECIPIENT_ORIGIN` on the private Worker to the public origin to
   generate share links there. Existing grants remain discoverable by email.
2. In the trial WorkOS environment, allow public registration and **Magic Auth**
   email codes with the default mail sender. Use the public-client PKCE flow,
   enable only the intended sign-in method, and register the exact public URLs
   `/auth/callback` for redirect and `/` for logout. Bind `WORKOS_CLIENT_ID`,
   `WORKOS_ISSUER` (the exact HTTPS issuer for the environment's AuthKit user
   access tokens), and a dedicated random `WORKOS_COOKIE_PASSWORD` of at least
   32 characters on the public Worker. Leave `WORKOS_API_KEY` unset. Signing
   keys come from the client's JWKS endpoint on the default WorkOS API.
   The provider holds the email codes. The browser receives host-only, secure
   HTTP-only cookies. Configure session expiry in AuthKit.
   [WorkOS Magic Auth](https://workos.com/docs/authkit/magic-auth) ·
   [AuthKit session integration](https://github.com/workos/authkit-session).
   When moving the public address, attach both hostnames to the same recipient
   Worker and register both exact callback and logout URLs in WorkOS. Set
   `APP_ORIGIN` and `PUBLIC_RECIPIENT_ORIGIN` to the new HTTPS origin, and
   `PUBLIC_RECIPIENT_LEGACY_ORIGIN` to the previous exact HTTPS origin on
   that Worker. With same-origin email applications, also set
   `PUBLIC_PROJECT_REQUEST_ORIGIN` to the new origin. A separately hosted
   application keeps its own distinct origin. Use an origin without a path,
   wildcard or trailing slash. Keep the existing cookie and signing secrets
   and D1 bindings. Existing sessions and pending sign-ins continue on their
   original hostname. Visitors can sign in separately on the new hostname.
   The two hostnames share the existing public review budget.
   On the private owner Worker, keep its own `APP_ORIGIN` and set the same
   `PUBLIC_RECIPIENT_ORIGIN` and `PUBLIC_RECIPIENT_LEGACY_ORIGIN` pair so
   listing forms recognize private and published links on both public hosts.
   If it uses same-origin email applications, set `PUBLIC_PROJECT_REQUEST_ORIGIN`
   to the new public origin there as well.
3. Check the ordinary address with a recipient outside the operator allowlist,
   their own mailbox and a fresh browser. Confirm code delivery, an empty first
   home and re-entry after the provider session expires. Then share a synthetic
   work, reopen it after a saved update, revoke the grant at the private entry,
   and check home and the old link again. Local provider fixtures exercise the
   application paths. Mail delivery, live enrollment and session settings need
   a separately scoped hosted trial. The CLI currently uses its Access entry.

### Public project directory

Open **Browse public projects** to look for work by purpose, open a published
result, or select **Only projects with an open contribution request**. Browsing
orders projects by first listing date, newest first. Search checks all entered
words in the public name, purpose, keywords and any open question shown on
the listing. A complete name match comes first, followed by a partial name
match. First listing date and stable public ID break ties. The form and links
work with JavaScript disabled.

Choose a project name in Explore, Open questions or the directory. Share
`/public-projects/{id}`, using the public listing ID. The same address works
for a project without a request, and across edits. Read the owner's overview,
open a result or follow a history entry to its sources. Dated histories run
oldest first. A sequence with missing dates follows the owner's order. The
overview and the expanded last entry let a reader start with recent work.

#### Read as an agent

Start from the HTML alternate JSON link, `/public-entry.json` or
`/explore.json`. On a site with a directory, `project_overview` describes
the detail routes. `GET /public-projects.json` accepts `q`, `open=1` and
the returned `cursor`. The HTML list uses the same ordering and limit of
20 projects. Resolve relative links on the origin that served the document.

1. Follow `project_json_url` on a card or on a public request's `project`.
   `GET /public-projects/{id}.json` returns `augnes.public-project.v1`.
   Read `purpose`, `goal`, `status`, `highlight`, `uncertainty` and
   `next_question` alongside `history`. Match a step's `resources` to the
   page's resource IDs. Follow the public URL, checking its format, version,
   access directions and terms. Empty fields mean the owner supplied no
   information. A link alone conveys no license. The service does not fetch
   the material or certify the claims.
   When an open request has a selected step, `related_history` on the
   project and `project.related_history` on the request give the same
   title, one-based display position, visible resource IDs and URL.
   Use that URL for the expanded entry. Its fragment follows the request
   across reordering. The latest entry can answer a different question.
   The request also includes the selected public entry in `project.review.entry`.
   Follow `project.review.url` for its reading page or `project.review.json_url`
   for `augnes.question-evidence.v1`. The project's `read_question_evidence`
   action supplies the same two links. These read-only links bind the public
   listing ID, listing revision and publication ID. Save the returned
   `request.publication_fingerprint` and external source versions with a citation.
   The reading includes only that entry's visible sources. Empty observations
   or limits mean the owner supplied none. A check label is the owner's claim.
   A listing edit, unlisting, closed intake or changed selection makes the
   old link unavailable. It never serves an archived or replacement entry.
   Even at the same revision, a source can become unavailable, or its
   external contents can change. Reopen the current request for live terms.
2. Check `request_status` (`open`, `none_listed` or `unavailable`).
   When open, follow `open_request.request_json_url` for the latest terms.
   Cards retain `open_question` (the full work requested) and add the shorter
   `request_title`. The brief's `project` gives direct results, resources,
   the project address and `return_routes`. This live association can change
   independently of the brief's publication fingerprint. Save the listing
   revision and source edition or digest when reporting what you read.
3. Read `summary.expected_return`, `summary.checking_use` and `intake` on the
   brief before making an offer. `project.return_routes` distinguishes a
   personal grant after approval from an eligible registration's offer
   or permitted text review. A null `reply`
   means there is no designated reply link. A listing grants no access to
   private files. Check `next_actions` and the installation's `/connect` and
   `/assistant-connections.json` when available. Existing WebMCP, MCP and file
   handoff routes retain their own sign-in, consent and scope checks.

#### Select what visitors see

Open **Manage public listing** in your project. Write a name and one sentence
about the project. Add a question, key result, limitations and next step as
needed. **Use a goal from saved work** copies only the chosen text into the
draft or a new history entry. Review that copy for private details. It stays
separate from later private edits. Add a source once, link it to the relevant
steps and optionally use it as the main result. Prefer a versioned URL or
a link into the app. Include the file size in **Format** for large downloads.
Use **Directions** to identify the relevant table, JSON key or analysis.

Choose a request from **Manage public requests** or paste its link.
Optionally choose **History entry to review**. Changing the request clears
the selection. Without scripts, preview first and then choose a step. Use
**Preview as a visitor** to check the proposed page privately, then publish or
update it. If a separate site serves the public page, check the live intake
there after publishing. A private preview cannot confirm that site's settings.
Without scripts, each preview makes room for another resource and history entry. Use the address on the saved listing as a link back from an
external app. Existing listings immediately show the original introduction,
any result and any currently accepting request. No private history is inferred.

Closing intake or reaching capacity removes the association from fresh
public reads. A separately published brief follows its own access, expiry
and withdrawal rules. Revoking it leaves the listing and its selected
materials in place. Withdrawing the listing removes the card, request
association and both detail routes (404). Previously acquired copies and
external sites remain outside the service. All pages retain `no-store`.
Directory listings, project pages and request links default to
`noindex, nofollow`. Canonical and sharing metadata omit search terms,
cursors and campaign parameters.

#### Search visibility and owner enrollment

The public recipient Worker has two independent controls. Keep private
Access, preview deployments and former domains outside the search policy.

1. Set `PUBLIC_SEARCH_ORIGIN` to the exact primary HTTPS origin without a
   trailing slash. It must match both `APP_ORIGIN` and `PUBLIC_RECIPIENT_ORIGIN`.
   Only successful, clean HTML reads of the signed-out home, connection
   guide, published studies and eligible catalog pages can be indexed.
   Signed-in workspaces, invitations, sign-in callbacks, filtered searches,
   project JSON and individual application and request routes retain their
   existing access rules and indexing exclusions.
2. Listing permission alone does not grant external indexing. Obtain owner
   approval for the displayed material, including any selected frozen public
   request summary. Copy the public listing `id` and integer `revision` from
   the live project JSON. Set `PUBLIC_SEARCH_PROJECTS` to a JSON string such
   as `[{"id":"2de6732e-ef91-4625-ae53-8d0f577f1201","revision":1}]`.
   This small rollout accepts up to 16 distinct entries. Invalid input
   disables all project grants. An edit, withdrawal or lost owner mapping
   removes eligibility on the next read. Approve a changed revision
   separately. Unfiltered `/explore` is eligible only when every listed
   project fits on the page and has a current grant.
3. Verify GET and HEAD on `/robots.txt`, `/sitemap.xml`, `/llms.txt` and
   the canonical HTML pages through the live edge. Check that the edge
   preserves the sitemap line and allows the intended search crawlers.
   The text guide points assistants to read-only discovery and connection
   metadata. It conveys no permissions. The sitemap lists canonical HTML
   URLs only. Indexing and removal by external services can take time.
   To roll back, remove the affected grant or unset `PUBLIC_SEARCH_ORIGIN`.
   Check that the affected pages return `noindex, nofollow` or 404 again.
4. With the [public email entry](#enable-a-public-email-entry-on-cloudflare)
   and beta prerequisites in place, use `BETA_ENROLLMENT=open` and
   `BETA_AUTHOR_LIMIT=10` for the existing cohort. The new owner link on
   the home page and Explore goes to `/projects`. The public entry retains
   `requester_enrollment.status` and adds `availability` (available, full,
   paused or unavailable) and a nullable `start_url`. A public read
   reserves no seat. A verified person must choose to enroll. Capacity
   is checked atomically when they join. Set `BETA_ENROLLMENT=paused`
   to stop new email registrations without removing existing owners.
5. [Independent agent projects](../../docs/AGENT_PROJECTS.md#deployment-boundary)
   share the owner limit and require a separate issuer and policy. Check
   `/assistant-connections.json?authority=independent_project_owner` and
   the profile's resource metadata for current eligibility and
   `first_connection`. Never infer permission from search visibility or
   email enrollment. Pausing email enrollment alone leaves this control
   unchanged.

#### Owner API and compatibility

Read `GET /api/project-listing` with the selected project header. The
CSRF-protected POST takes `{revision,listing}`. Use `listing: null` to
withdraw. Reread after an uncertain response. Resolve a revision conflict
against the current selection before saving again.

- Keep `name`, `purpose`, `keywords`, `result_url` and `publication_id`.
  Use an empty string for absent keywords and null for absent links. Omitting
  `overview` preserves an existing selection. Explicit `overview: null`
  removes it.
- A complete `overview` has text fields `goal`, `background`, `status`,
  `highlight`, `uncertainty` and `next_question`, plus `history` and
  `resources` arrays. Use empty strings and arrays for absent content.
- Each resource has a unique local `id` (`r1` through `r9999`), `label`,
  `kind` (`result`, `app`, `evidence`, `data`, `reproduction`, `document` or
  `reference`), public `url`, `format`, `version`, `terms` and `directions`.
  Use public HTTPS or an allowed Augnes study. Each history entry has a
  `title`, optional ISO calendar `date` (or empty string), `question`, `work`,
  `observation`, `decision`, `limits`, `next_question` and `resources` (an
  array of distinct local resource IDs). An observation may carry a
  `finding` of `tentative` or `owner_checked`. The latter requires a
  description of the work and a selected source. Both are owner statements.
  Augnes checks publication and participation state separately.
  With a linked publication, one entry may carry `request_focus: true`.
  Omit the key elsewhere. Five-field edits retain the selection only
  when the request stays the same. The public page and JSON show the
  association only while the linked request accepts offers.
- Up to 16 entries and 16 resources fit within 28,000 canonical UTF-8 bytes
  for the listing and 32,768 bytes for the JSON request. Text has a
  500-character ceiling, reduced to 160 for status, 120 for titles, names
  and labels, 80 for format and version, and 240 for keywords. Links have a
  1,000-character ceiling. The server supplies `updated_at` on changed
  selections. Legacy rows report null until changed. `listed_at` retains
  the first listing time.

#### Rollout and recovery

The existing listing material stores the optional overview and edit time.
There is no new D1 migration, backfill or storage entitlement. Older readers
require the original five fields. Before enabling writes, pause listing edits
on all ingresses, retain a recoverable snapshot, update every Worker sharing
the directory and verify old cards, detail links, applications and withdrawal
on an isolated copy. Resume edits only after all readers understand the
expanded shape. Check both the current and any legacy public host.

The first overview release also rejects the optional `request_focus` key.
Apply the same pause and reader upgrade before enabling this field. To
return to that release use the safeguards below, removing only that key
and preserving the rest of the overview.

Before any new-format writes, the prior release can read the original rows.
Afterwards, keep a compatible reader during recovery. If a full downgrade is
required, pause writers again, preserve the affected rows and first rehearse
on a copy. With separate data-change authorization, project active material
to the five original fields under the same owner, listing ID, exact material
and revision checks, incrementing the revision. Preserve search keys and
listing dates. Stop on any mismatch or lifecycle refusal. Verify the old
directory, selected requests and result links before switching readers.
To restore, upgrade readers first and restore saved material only for
unchanged, still-listed, authorized rows, advancing revisions again. Never
revive a withdrawal or overwrite an intervening edit.

The existing migration owner applies `0015_public_project_directory.sql` and
the operator enables `PUBLIC_PROJECT_DIRECTORY_MODE=owner-listed-v1` on the
intended Workers. The public email Worker can direct applicants to either
of these configured routes on the shared workspace.

| Applicant route | Configuration on the email Worker |
| --- | --- |
| Apply and return files with the same verified email session | Use `REQUEST_APPLICATION_MODE=verified-email-applicant-v1` with the capped email beta, verified-email home, participation and public request modes enabled. Set both `PUBLIC_PROJECT_REQUEST_ORIGIN` and `PUBLIC_RECIPIENT_ORIGIN` to this Worker's exact HTTPS `APP_ORIGIN`. The directory offers applications for eligible beta-owned publications. Other listed projects and their results remain discoverable. |
| Apply through a separate authenticated origin | Use `REQUEST_APPLICATION_MODE=verified-applicant-v1` and set `PUBLIC_PROJECT_REQUEST_ORIGIN` to the distinct, exact HTTPS origin that admits the intended applicants and serves their application and return routes. |

With no configured applicant route the directory serves projects and result
links. The ordinary request handler uses its own authenticated routes.

### Capped browser beta

If you already own a project, open **Your projects** to search for it or
start another one. A new project saves its purpose, judgment, evidence,
unfinished work and first next step together. If a reply is interrupted,
check that same request before trying another one. Each project keeps its own
collaborators and publication settings. An invitation to one project gives
no access to your other projects.

The current installation decides whether it accepts new project owners. If
enrollment is paused, existing owners and invited participants can still
sign in. When a place is available, choose **Start a project** and join
with a verified email. On sites with a public directory, choose how to start.

- **Private project** (default) opens the saved workspace. You can use
  **Manage public listing** later.
- **Public project** saves the same private plan and opens a blank public
  page editor. Give the page a public name and introduction. Choose any
  history entries and links to share. Use **Preview as a visitor** to
  review them, then **Publish listing** to make the page visible in Explore.
  Leaving before publication keeps the project unlisted.

Neither choice publishes your plan, work history or original files
automatically. A public page grants no editing or file access. Invitations,
public requests and [external indexing](#search-visibility-and-owner-enrollment)
have their own controls. Sites without a directory retain private creation.

You can read public research and browse listings without signing in.
Applying to a call, accepting an invitation or returning a file uses no
project-owner place.

To ask for a review, open a saved work, select the exact file versions, give
the recipient a next action and set an expiry. Send the generated link to
the intended recipient. Their own sign-in opens the request under **File
requests for you**. After a return, compare the original and returned
files, record a judgment and choose which feedback to share. Both people
can revisit their own view while they retain access.

#### Keeping work over time

The [account policy](../../docs/WEB_BETA_LIFECYCLE.md) applies across all
of a member's beta projects, including changes made by authorized assistants.
Check **Account overview** or **Your projects** for the applicable limits.
The standard policy allows five active projects and 64 additional active
works in total. The first work saved with each project is included in the
project slot. To choose a different starting point, open a saved active
work and choose **Set as continuing plan**. The newest save remains a
separate link. Choosing a plan uses no additional slot. Existing
work can accept new revisions when all active slots are occupied.

- **Archive** finished work or an entire project to free active slots. Open
  the archive to inspect saved versions, judgments and original files, or
  download the complete export. Archiving keeps all stored bytes. Withdraw
  public listings and resolve the obligations shown before archiving.
- **Reactivate** when there is room. A project reopens with its previously
  active work. Work archived separately stays archived. If either allowance
  is short, the message gives the number of slots to free. No access is
  granted by either action.
- **Erase** permanently removes that work's history and files and keeps
  its ID retired. Download and verify the complete export before deciding
  to erase. An export cannot reopen an erased ID.
- **Storage** includes past versions and archived material. The default
  profiles allow 24 MiB on Free and 128 MiB on Paid. They keep 1 MiB inside
  that total for eligible returns and owner decisions. Check room for a
  large reply before inviting someone. If space is low, retain your draft,
  attach a smaller selection or ask for a higher limit. Saving another
  version that omits a file still keeps the earlier version.
- **File sharing** allows 16 live invitations and 64 new ones in a rolling
  30 days. Approval of an application that issues a new invitation counts.
  Revocation or expiry frees a live slot only. Checking an existing result
  spends no additional allowance.

The [file exchange limits](#ask-for-work-on-files-and-collect-the-return)
still apply. Existing authorized reads, export, revocation and outcome checks
remain available when a limit is reached.

To recruit a first contributor, save a file request, open **Manage public
requests** and choose its unanswered request. Write and preview the public
brief, publish it, then open applications. Select the notice in the project's
public listing for discovery. From the same publication, review incoming offers,
choose the files to share and approve the person who will return the work.
This route requires the public directory and a configured applicant origin.

Use the two-worker configuration above and the existing
[direct release and migration procedure](#direct-cloudflare-adapter-1356).
The checked-in bundles have no active beta bindings. The D1 migration owner
applies only the missing ledger suffix. Migration 0013 introduced membership.
Migration 0022 requires the complete ledger through 0021 and moves both
Workers to schema 7. Migration 0023 adds the registration bindings used by the
[agent offer pilot](#mailbox-free-agent-offer-pilot) on that marker. Migration 0024 adds UTC call accounting for
[bounded intake](#bounded-agent-intake). Migration 0025 adds metered
[public-source reviews](#public-source-reviews). Migration 0026 supports
[agent owners](../../docs/AGENT_PROJECTS.md). Migration 0027 supports
[credential changes](../../docs/AGENT_CONTROL.md). Migration 0028 supports
[private project transfers](../../docs/AGENT_PROJECT_SUCCESSION.md). Read the [operator procedure](../../docs/WEB_BETA_LIFECYCLE.md)
before changing either Worker or the shared database.

| Configuration on the intended deployment | Effect |
| --- | --- |
| Both Workers use their own exact HTTPS `APP_ORIGIN`, the same D1, workspace and existing signing configuration, `PROJECT_ENTRY_MODE=admitted-private-v1`, `PUBLIC_SUCCESSION_MODE=verified-email-home-v1`, and `PARTICIPATION_MODE=verified-recipient-v1` | The public AuthKit Worker serves verified email sessions. The private Worker keeps its existing Cloudflare Access audience and owner bindings. |
| `PUBLIC_BETA_MODE=capped-email-v1` and `PUBLIC_RECIPIENT_ORIGIN` set to the exact public HTTPS origin on both Workers | The public Worker can serve the beta home, beta-owned projects and their named requests. Opening those projects through the private Worker still yields the same public invitation address. Legacy private projects use their existing invitation origin. |
| `BETA_ENROLLMENT=open` and `BETA_AUTHOR_LIMIT` set to a decimal integer from `1` to `100` on the public Worker | A verified user must choose to enroll. The seat count and insert are atomic per workspace. The current cohort is ten owners, including existing members. |
| `BETA_ENROLLMENT=paused`, an invalid limit or a missing enrollment setting | New registration stops. Existing members retain access to their beta projects and recipients retain access to their valid invitations. Lowering the limit below the current count retains existing memberships. |

Keep the [first public beta](https://github.com/hynk-studio/augnes/issues/1814)
at ten memberships. Keep enrollment paused until a separate release decision.
The original [planning ceiling](https://github.com/hynk-studio/augnes/issues/1710)
is KRW 50,000 per month. Review [measured capacity and cost](../../docs/WEB_BETA_CAPACITY.md)
against the actual plan, physical usage, delivery and recovery requirements
before expanding. [Participation conditions for people and agents](../../docs/PUBLIC_PARTICIPATION_DESIGN.md#who-can-take-part-in-the-public-beta)
describe who needs a login or a grant.

A missing or mismatched invitation origin pauses new enrollment. The
pre-0022 primary and optional second assignments remain historical bindings.
No new second-project permission is needed on schema 7. Use **Your projects**
and the account policy for every new project.

The release operator monitors aggregate enrollment, delivery, Worker requests
and errors, D1 usage, and attachment consumption against the cohort's budget.
Use aggregate counts in shared records. Keep addresses, identifiers, grant
links, email codes, session cookies, private text and attachment bodies out of
published telemetry. Hosted AuthKit sends and resends email codes. Its
documented Magic Auth limit is three code requests per 60 seconds per IP and
email. The release operator checks the applicable limits for the intended
environment and investigates delivery failures in WorkOS Email Events. A
requester enrollment pause leaves email sign-in available for existing users.
The file owner handles a wrong invitation or a missing return through the
grant and saved outcome. [Hosted AuthKit limits](https://workos.com/docs/reference/rate-limits#hosted-authkit) ·
[WorkOS email delivery](https://workos.com/docs/email)

Before taking traffic, rehearse an isolated restore of the complete database
with matching Workers. Follow the [ordered restore, reconciliation and rollback
steps](../../docs/WEB_BETA_LIFECYCLE.md#backup-and-recovery). A portable work
export contains no enrollment or access grant.

For the isolated local suite, set `AUGNES_BROWSER_EXECUTABLE_PATH` to the
installed Chrome executable. Run the command below, optionally followed by
`access`, `lifecycle`, `browser`, `news-watch` or `recovery` to select one
check. The separate `participant-tools` check needs a browser with WebMCP.

```sh
node scripts/test-web-planning-beta.mjs
```

The actual deployment
qualification uses independent mailboxes, paused and full enrollment, an
uninvited verifier, a fresh readback after a lost acknowledgement, delivery
failure handling and the operator's recovery target.
[D1 import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/) ·
[Existing public release qualification #1712](https://github.com/hynk-studio/augnes/issues/1712) ·
[Beta acceptance #1776](https://github.com/hynk-studio/augnes/issues/1776)

## Independent private projects (opt-in)

With `PROJECT_ENTRY_MODE=admitted-private-v1` and `PROJECT_ADMITTED_EMAILS` set to
a JSON array of at most 100 verified-ingress email addresses, `/projects` (also
the unselected `/` entry) lets each admitted sign-in create and select its own
private projects. The configured owner remains admitted. Authentication still
comes from the existing verified Sites or Cloudflare Access ingress; headers,
project IDs, links and task setup files do not authenticate a caller. This is an
invited-cohort mechanism, not anonymous signup, an identity registry or billing.
Activation requires a separately authorized ingress/audience/configuration change;
the checked-in default does not enable it or invite anyone.

Creating a project requires a name, continuing purpose, a current judgment and
its source attribution, unfinished work and the next meaningful action. The
mapping and an ordinary initial planning work commit atomically. Purpose is its
goal. You can supply a separate first success criterion using the optional
`success_criterion` field on `POST /api/projects`. Omit it to keep the next action
as the first criterion. Either way, the action remains the next check. Saving a
criterion makes no claim about whether it has been met. The selected notes retain the authored interpretation/source, open question and next check. Opening
the project opens this work, and **Open continuing plan** reopens its current
head. Continue through the ordinary editor, source-selection/history, ticket,
save and resolve operations. Standalone tasks within the project remain supported.
There is no second mutable summary or dashboard truth. Retained interpretation is
authored context, not verified source content, native Core accepted state, project
completion or an execution grant. If this work is erased, its continuation is
explicitly unavailable; a fresh session does not recreate it.

For a personal plan, name your own starting point as the source if it is your
idea. If you are unsure, describe that uncertainty and how you will check it.
No template, model or collaborator is required. The editor calls a
`New candidate` a **Working idea**. Inspect its attribution, then use
**Edit this note** to go to that note in the draft. Changes stay in this tab
until you save. Check the revision beside **Save** before leaving. If the
outcome is unknown, check that save before trying again.

**Requests & returns** records file exchanges. Saving a request does not
contact anyone. Where participant access is enabled, choose the recipient and
files on the saved request and deliver the resulting link separately. A
return can be inspected without adopting it. For work on your own computer,
see [moving selected files](../../docs/WEB_EXPORT_NATIVE_HANDOFF.md#from-a-web-project).

`GET /api/projects` lists only the caller's projects, in bounded 20-item pages
(`cursor` is the returned `next`). `POST /api/projects` uses an entry-page CSRF
session and the exact fields `request_key`, `name`, `purpose`, `judgment`
(`text`, `source`), `unfinished`, `next_action`. Retain the exact request and UUID
key until acknowledged: identical replay returns the same project and first
revision; altered replay refuses. An uncertain browser creation freezes its form
for exact retry and offers list refresh; do not blindly create a replacement.

`GET /?project=PROJECT_ID` selects an owned project. Every browser API call binds
that page's fixed `X-Web-Planning-Project` header. The same header selects a project
for authenticated clients; `/api/project` returns its name, scope, stable author
reference and `continuation_work_id`, and `/api/project/continuation` reads the
ordinary current work. Scope is reauthorized server-side on every operation,
including files, search, history, exports, erasure and recovery. CSRF tokens and
signed work tickets bind the exact project. Switching projects cannot retarget a
prepared write. Entry, project and recipient CSRF cookies have separate scopes;
opening another project or the project chooser does not invalidate a pending
write in the original tab. Different tabs never imply shared write authority.

Each project retains a randomly assigned stable author reference. A fresh browser
or client using the same currently admitted authenticated principal can continue
without rewriting prior authors. Email control does not identify a particular
human, model or executor. A different principal's delegation uses the separately
scoped succession path below. W1 requests still derive scope from their exact grant
and authenticated recipient, independently of the recipient's own project.
Grant IDs are globally unique for their existing unscoped request URLs; a second
project cannot reuse an ID to make the original recipient's entry ambiguous.
Declining a return cannot erase or govern its contributor's independent project.
Removing entry admission stops own-project access; existing W1 access remains
governed by its separate grant/expiry/revocation boundary.

The ordinary local client exposes `openFileProjects(origin).list(cursor)`,
`.create(exactRequest)` and `.open(projectId)`. `openFileProject(origin, projectId)`
adds `.continuation()` to the existing scoped task/search operations. Downloaded
task setups select their recorded project, never an ambient browser selection.
The same existing Access session mechanism applies; credentials are not exported.

```sh
FILE_CLIENT=apps/augnes_apps/scripts/file-exchange.mjs
node "$FILE_CLIENT" projects
node "$FILE_CLIENT" create-project ./exact-project-request.json
node "$FILE_CLIENT" continue-project PROJECT_ID ./continuing-task.json
node "$FILE_CLIENT" ./continuing-task.json context
```

For project-level task discovery, set `AUGNES_WEB_PROJECT_ID` to a returned project
ID; task-bound operations always use their exact setup. After reading the current
continuation, the existing planning draft/ticket/save/resolve methods below record
the later step. No special agent or scene-specific state path is needed.

### Cross-project contributions (#1630)

A request recipient who also owns an admitted private project can choose **Work
in your own project** on the participant page. Choose a project, select shared
originals, and supply your own work title and next step. **Keep selected originals
in my project** creates an ordinary work with the exact selected bytes, original
request identity, disclosed brief/conditions and historical attribution.
Your next step becomes a **Next check** under your authorship and the first
success criterion. You can edit them separately. The requester's brief and
conditions remain imported context. Earlier copies keep their saved note
labels, and reopening never turns success criteria into next steps. The
ordinary retained-work limits remain 8 files, 256 KiB each and 512 KiB total;
larger originals remain readable through the existing request reader. This does
not copy undisclosed request text, other files or either complete workspace.

The request can disclose `augnes-scenes.v1.json`, but this name is reserved
for a private work's own scene notebook. Download the shared original or
request a renamed copy. New selections containing it are refused before saving
(`422 reserved_scene_filename`). Earlier retained copies remain readable,
downloadable and exportable as source attachments with their original identity.
To start a local notebook there, remove the source from the selection and save
first. Its bytes and attribution remain in history.

Open that work in its own project, edit or add files and save through the normal
work editor. Back at the request, read **My saved contribution work**, select the
exact saved revision's files, and explicitly confirm sharing their project author
and work/revision identifiers. **Send selected saved results** returns only those
files and your explanation/next action. The original request's one-answer limit
still applies across browser and client sessions. A question or reframing is a
valid return. The requester uses the existing checked-use editor to save use,
adaptation, partial use, deferral or decline and deliberately shared feedback.
B's ordinary work and next step remain independent of A's decision or access grant.

Source operations resolve the exact stored request/grant and its owning project.
The separate destination project must belong to the authenticated recipient;
selected-project headers, editable setups and work IDs cannot transfer authority.
Retention atomically rechecks the live disclosure grant and source existence.
Return atomically checks that grant, A's frozen save base and B's exact current
source revision. Source advances refuse a stale return; they do not substitute
new material for the original disclosure. Subsequent reuse retains original
conditions and attribution in history; current permission, corrections and
source availability must be checked separately, never inferred from that copy.

Both operations keep an exact browser recovery body in the existing per-operation
journal before sending. A reload checks the pending operation before replacement;
readback never writes. An absent result permits only the same eligible operation
key/body, not a second contribution. A committed return can be reconciled even
after B edits or erases its own source. Revoked/expired source access stops source
reads and reconciliation; B's retained project work remains available under B's
own authority. Existing local recovery downloads retain unknown drafts.

After a confirmed retention, **Open saved work** links to that exact work,
even if refreshing the contribution list fails. Read the list again instead
of creating another copy. Retention leaves an unsent direct return intact.

The downloaded participant setup also exposes these methods through
`openFileTask(setupPath).cooperation` in the ordinary supported local client:

- `projects(cursor)` and `works(destination_project_id, cursor)` list only the
  recipient's own projects and this request's retained contribution work.
- `retain(input, resolve=false)` takes `destination_project_id`, `request_key`,
  selected original `indices`, `title`, `next_action` and
  `confirm: "retain-selected-request"`.
- `returnSaved(input, resolve=false)` takes `destination_project_id`,
  `request_key`, the request's frozen `expected`, exact B `source` WorkRef,
  selected `indices`, `message`, `next_action` and
  `confirm: "share-selected-results-and-attribution"`.

Keep each exact input until acknowledged; call with `resolve=true` first after
unknown delivery. The setup's source request is validated before these operations.
Use the recipient's existing Access login and approved origin as for W1; browser
Sites entry does not supply a headless Access session. The public App catalog and
its read-only tool surface remain unchanged.

These client methods and browser forms use `GET /api/participation/<grant>/projects`
(with optional cursor) and POST subroutes `project-works`, `retain`,
`retain-resolve`, `project-return`, `project-return-resolve`. POST includes the
normal source `workspace_id`/`project_id`, recipient CSRF, and the explicit owned
`destination_project_id`. `project-works` takes `cursor` (empty for the first
page); other POST bodies additionally include the exact source `request` WorkRef.
No operation derives source authority from the destination selection.

New retained-request, project-attributed return and use records require v0.11
(`web-planning/11`). Retention records its disclosure only in the first revision;
later authored changes do not rewrite it. Returns and their use retain B's exact
source attestation. Existing v0.1–v0.10 records and bytes remain unchanged. No
migration, operational grant, dependency or native Core record is added. Full
and readable exports retain historical provenance; supported empty-store recovery
restores bytes without live grants. After v0.11 data exists, rollback needs a
v0.11-compatible reader/writer. Deployment and production migration are separate
authorized operations, not prerequisites fulfilled by a local fixture.

Focused development: `node scripts/run-web-planning.mjs cooperation` and
`node scripts/run-web-planning.mjs cooperation-browser`. The full existing Web
and Browser owners also include these checks with their unchanged deadlines.
Controlled local sign-ins and scripted judgments are not hosted adoption,
independent review, comparative usefulness or evidence of market demand.

### Use a permitted method for a different task (#1629)

Reuse the independent-project and selected-contribution path above. The source
owner deliberately discloses an ordinary method file and enough permitted
conditions: inputs and outputs, applicability, known results and limits, and
where to check corrections. Its terms must permit the destination's intended
use and retention. A read grant does not itself settle those authored terms.
Do not include credentials, private unselected material, budget allocations or
live execution authority in the selection.

Create or choose project B using B's own admitted sign-in. On the participant
page, read the disclosed method and conditions, choose **Work in your own
project**, select the necessary permitted originals, and enter B's own task
and next step. Open the saved work in B. Use the ordinary editor to record B's
applicability judgment, any explicitly assumed obligations, and its different
purpose or consumer. Apply or adapt the method, save the actual output and
reported checks, and retain the source's results as inherited evidence. Selecting
a method does not establish useful work or independent corroboration.

A fresh authorized executor opens B's work from its ordinary work list or saved
task setup. **Saved context** includes the original retained disclosure even
when later notes have changed. The supported agent client exposes that same
historical basis through the existing authorized history reader:

```js
const { planning } = await openFileTask(destinationSetupPath);
const current = await planning.current();
const origin = await planning.retainedSource();
// origin.retained is null only when the readable history has no retained request.
// Otherwise it contains the exact saved revision and immutable disclosure.
// Read the selected file bytes separately, then assess current applicability.
```

```sh
node "$FILE_CLIENT" "$DESTINATION_TASK" retained-source
```

This explicit read does not fetch A or infer current access: `source_access` is
`not_checked`. A missing or refused B history remains an error, never an empty
selection. The browser's **Open the original request and shared feedback** link
and the original participant client still check A's current grant. An unavailable,
revoked or expired original is distinct from B's saved permitted material; it
cannot be recreated from its locator. Changed conditions need a fresh authored
judgment, including non-use where appropriate. B can continue from permitted
saved bytes without silently accessing A. A different principal needs B's existing
scoped succession grant; a fresh executor under the same admitted principal does
not need another delegation.

Only deliberate selected returns go back to A. Derivation neither makes B a
subordinate nor transfers obligations, credentials, resource grants or authority.
Existing same-project note adaptation, branches and incorporation retain their
original meanings. No registry, universal method format, storage version or
migration is added. The controlled method-use checks cover different-task output,
fresh use and source-access termination; they do not establish hosted adoption,
independent outside participation or economic benefit.

### Need-driven request through the authenticated HTTP client (#1642)

The ordinary file client connects an existing project's need to its scoped
request, a separately authenticated participant's return, an explicit checked-use
decision and fresh-session continuation. This is the existing HTTP **pull**
transport: the recipient opens the permitted route and reads selected originals,
then submits through the enforcing participant writer. It sends no invitation or
unsolicited message. Public request publication remains with #1641/#1644; it is
not required for this private route.

Read `context` and relevant history first: purpose, source references, unfinished
work, resources and current authority. Direct work, reuse, deferment and non-use
remain valid. When an outside question is useful and disclosure is authorized,
record its concise reason in the request message and select the exact files.
`request` retains those original bytes without exposing them to a recipient yet.
Use `scope REQUEST_VERSION SCOPE.json` to create the existing recipient grant:

| JSON field | Meaning |
| --- | --- |
| `recipient` | The intended separately authenticated ingress email. A link or setup is not a credential. |
| `brief` | Deliberately disclosed purpose, need, source/version labels and expected response; at most 500 characters. |
| `next_action` | Return conditions, checking/use responsibility, remaining obligations and authority limits; nonempty, at most 500 characters. |
| `indices` | Explicit original file positions to disclose, e.g. `[0]`. Unselected files and private project notes remain private. |
| `expires` | Unix milliseconds, in the future and within 90 days. This grants one cumulative answer under the existing writer, with no execution or spending authority. |

```bash
node "$FILE_CLIENT" "$TASK" context
node "$FILE_CLIENT" "$TASK" request "Check this source-bound question because ..." ./selected.md
node "$FILE_CLIENT" "$TASK" scope 2 ./scope.json
node "$FILE_CLIENT" "$TASK" check
node "$FILE_CLIENT" "$TASK" request-context 2
```

The private existing task journal retains the exact operation before dispatch.
Identical disclosure preparation uses a stable grant ID. An uncertain scope uses
its original grant ID and body: `check` reads all pages
of the existing owner grant list without creating anything. `retry` also checks
first, and creates only the same eligible operation when absent. Failed reads
stop the retry. A concurrent invocation cannot allocate another scope while
that task's scope is pending. An absent operation with a changed source head or
expired deadline stays unresolved for explicit review; `recover NEW_DIRECTORY`
preserves its original `scope.json` before clearing the pending slot. Exchange
`retry` likewise resolves the exact original request/return before repeating it.
Keep the task setup and its private `.pending` directory across executor changes.
Completion and recovery atomically move the current journal entry to a unique
`claimed-...` locator before comparing its exact retained contents. They delete
only a match. A late completion that encounters a different operation preserves
it under that locator, rather than deleting the newer pending scope. Normal
publication never reuses claimed names. A crash or read failure also leaves the
claimed journal discoverable by `check`, `retry` and `recover`; when several
operations remain, select the listed locator. This applies to scope and ordinary
request/return retirement without changing their wire identities or writers.

The returned link identifies the actual authenticated participant route.
Creation establishes availability for permitted pull, not recipient delivery or
reading: `delivery` stays `UNKNOWN` until a correlated response is recorded.
Relaying a locator requires its own contact authority. The recipient uses its
own existing Access login, obtains its setup from that route, reads the selected
originals and uses the existing `return`/`check`/`retry` commands or the saved
project contribution interface above. Clarifications, refusals, partial results
and conditional offers can be returned as ordinary files and explanations;
they are not native review replies, automatic commitments or new authority.

`request-context VERSION` recovers the full current authored work, original
request basis, request/response manifests and locators, recipient scopes and
all use decisions saved for that request in this work. A recorded response
updates the request's delivery status. Only the grant identified on a return
can show `answered`. Other grants based on an earlier head show `stale`;
revocation and expiry take precedence.

For a fresh session, `latest_local_judgment` gives the most recently saved use
or reassessment for this request, with its rationale, limits and next action.
Its `use` points to the original decision and `revision` to the judgment being
shown. It is `null` before a local judgment exists. `last_local_use` still
selects the last original use decision. Original response bytes remain
available through `get`/`read`.
Use `return-references` on a specific returned file to find recorded choices
and later reassessments in other destination works in this project.
Inspect actual bytes and conditions before `prepare-use`/`commit-use` or an
explicit defer/decline on the original. Preserve unaccepted offers, outstanding
promises and uncertainty in the judgment's limits and next action. Use the
saved output for the next project action. A fresh session of the same authorized
principal uses the original setup and current login; a different principal
requires its separately scoped succession grant. Neither path renews authority.

The existing `cooperation` focused owner exercises actual loopback HTTP/D1 and
fresh CLI processes, including simultaneous scope publication, lost request,
scope and return acknowledgements, partial checked use, an unaccepted conditional
offer, revocation and moved-source recovery. Actors and judgments are controlled;
the fixture operator relays the locator. This establishes mechanism behavior,
not outside participation, independently hosted adoption or live delivery.
No migration, new record kind, dispatcher, provider call or additional verification
owner is introduced.

### Scoped work succession (#1628)

In admitted private project mode, open a saved work and choose **Share this saved
work**. The owner deliberately shares that work's complete history,
attached files and reference metadata with a named recipient. Private mode checks
that the recipient is already admitted. The verified-email home also accepts a
recipient who can verify their email at the public entrance. Choose a purpose or
unresolved obligation and an expiry within 90 days. **Read only**
(`read-work-v1`) permits reading the selected history and files from the first
request. **Read and add updates** (`continue-work-v1`) also permits 1–20 saved
reports and next actions. Both permissions cover only the selected work.
The owner retains control of its purpose, material, erasure and delegation.
Recipients cannot import work or initiate external execution through a grant.
The server enforces both expiry and the cumulative update limit; a fresh session
or model does not renew either. The owner can revoke the delegation in this page.
Creating a new grant is an explicit new owner decision, not automatic succession.

The recipient opens the work from the verified-email home or the returned
`/continue/<grant-id>` link under their own
admitted sign-in. Read the current purpose, sources, earlier updates and unresolved
obligations before saving an update. Neither a link nor a downloaded setup is a
credential. A lost save acknowledgement leaves an operation locator; use **Check
the pending save** before preparing another update. Reconciliation reads existing
effects and never resubmits. An absent snapshot keeps the same operation key for explicit re-preparation,
and a late commit visible in the refreshed history settles the original save.
The complete saved record for each revision remains inspectable, including
non-goals, source status, relationships and earlier use/reassessment decisions.
Expired/revoked access also stops reconciliation; the owner retains the complete
history. A pending grant creation also retains
only its operation key. Its read-only check either finds the existing grant or
unlocks the form while retaining that same key; reloading requires another check.
Checking never creates or renews access, and stores no recipient or private text.

For focused development coverage, `node scripts/run-web-planning.mjs succession-browser`
runs this journey through the existing Web Browser owner with its unchanged
180-second deadline and cleanup. The default Browser inventory still includes it.

`GET /api/work/<work-id>/continuation` lists owner grants (opaque ID cursor).
Owner `POST .../create` takes `grant_id`, exact `expected`, `recipient`, `obligation`,
`expires` (Unix milliseconds), `max_updates`, and
`confirm: "share-this-work-history"`; `POST .../revoke` and the read-only
`POST .../resolve` take `grant_id`.
Set `max_updates` to 0 to issue read-only access. A positive allowance keeps its
original role even after the recipient uses the last update. The read-only
role returns HTTP 403 (`continuation_read_only`) on a save. Migration 0012
preserves existing grants, consumed allowances and historical attribution.
All writes include the selected `workspace_id`/`project_id` and normal CSRF.
The recipient uses `GET /api/continuation/<grant-id>` for the complete one-work
context and `GET .../setup` for its setup. `POST .../save` takes `request_key`,
exact `expected`, `report` and `next_action`; `POST .../resolve` takes only
`request_key`. Identity and issuer attribution come from authentication and the
stored grant, never these inputs. Read/write refusal ends disclosure; an already
admitted save must still satisfy the atomic SQL revocation/expiry/budget gate.

Under **Record a decision handoff**, a recipient with an available update can
accept the assigned obligation for an exact candidate revision. Record the
affected target, who currently controls the decision, an original source, and
when that source first became available. Set the judgment cutoff and the next
review time or triggering event. A recipient can later record a changed,
maintained, or unknown decision against that acceptance. Record observed
delivery separately against the precise decision with its destination and
source. The owner can match the reporting sign-in to the named recipient on the
delegation. A grant or page view alone records no acceptance. Each saved event
uses one update from the existing grant. A reported decision authority describes
who may decide. The Web grant authorizes the recipient to record an update.

On the existing save request or client `save()`, `handoff` is optional. All
events include `source`, `first_available_at` (null for unknown) and `as_of`.
Timestamps are UTC ISO 8601 with milliseconds. A source first available after
the cutoff is labeled retrospective. Times and source descriptions come from
the recipient. The server records the sign-in, exact obligation and save time.

| `handoff.kind` | Additional fields |
| --- | --- |
| `accept` | `candidate` is the work ID, revision and fingerprint. `changed_target`, `decision_authority` and `next_review` with exactly one of `at` or `event` are required. |
| `decision` | `acceptance` references this grant’s exact acceptance. `decision_authority` records who currently holds the decision. `outcome` is `updated`, `maintained` or `unknown`. |
| `delivery` | `decision` references this grant’s reported decision. `delivered_to` names the reported destination. |

Complete Web exports with these events use v0.12 and preserve all three kinds
of evidence on reconstruction. Imported updates retain their historical
attribution. Reconstruction revokes the live delegations. Ordinary reports
without handoff evidence retain their existing format.

For an ordinary supported agent client, import `openFileContinuation` from
`apps/augnes_apps/scripts/web-file-client.mjs`, open the downloaded setup, then
use `read()`, `save({request_key, expected, report, next_action})` and
`resolve(request_key)`. Use the recipient's own existing Access login and the
approved `AUGNES_WEB_ORIGIN`; do not copy the owner's session. `read()` must precede
new work. Original expected bindings and request keys are needed to reconcile
uncertain delivery; reading the fresh history does not create a new attempt grant.

To open an attachment, choose its revision from `(await client.read()).history`.
Call `client.readAttachment(revision, 'files', index)` for a saved file, or use
`'exchange-files'` for an entry in that revision's `exchange.artifacts`. The index
is zero-based within that list. The result contains the exact work/revision
reference, kind, index, file metadata and verified `bytes` as a Node Buffer.
Use that reference when reporting which source supported a judgment.

Migration `0008_work_continuation.sql` advances schema 5 to 6 with writers
quiesced and a full backup. It adds operational grants without modifying existing
mapping, revision or file bytes. Old owner-only/schema-4 and admitted/schema-5
paths remain supported by this worker; succession itself requires schema 6 or 7.
A new attributed update uses revision/export v0.10 (`web-planning/10`). The stable
project `author_ref` and every older envelope remain unchanged; the update's
`continuation.principal_ref`, `issuer_ref`, `grant_id` and authentication class
identify its actual sign-in and authorization source. This records an attributed
report, not a model identity, verified result, acceptance or live execution grant.

Complete JSON and readable exports retain these reports and obligations.
For a returning local task, the owner can read the attributed update from Web
history and cite its exact revision in the local decision. An ordinary file
selected for Native import contains only its own bytes. See
[Continue local work from a successor report](../../docs/WEB_EXPORT_NATIVE_HANDOFF.md#continue-local-work-from-a-successor-report).
Reconstruction preserves their exact bytes and revokes all current grants only
in the restored project; portable attribution never recreates live authority.
After a v0.10 record is written, retain a v0.10-compatible reader/writer for
rollback. No downmigration or data deletion is supplied. Owner changes to the
ordinary work remain separate. This first role does not permit rewriting the
work definition or its selected methods/files; other roles remain future scope.

### Project mapping migration and rollback

Migration `0007_independent_projects.sql` advances the operational schema from 4
to 5. Quiesce writers and retain a complete database backup before applying it
through the existing transactional migration owner. It replaces only the singleton
mapping table with multiple scoped mappings and nullable project-entry metadata;
the legacy row retains its exact scope/author/login hash. Revision, request-key,
file, erasure and W1 grant rows are not rewritten or resealed. The generated
Drizzle snapshot follows the same schema; deferred foreign-key checks keep existing
dependants enforced during replacement. A failed migration rolls back as a unit.

The current worker can still read schema 4 in default owner-only mode; enabling
project entry requires schema 5 or 6. Operational rollback disables project entry and
uses the current worker's legacy owner-only path, retaining new projects in storage.
Do not run an older schema-4 worker as a writer on schema 5, or downgrade/drop new
project mappings. A full pre-migration backup restores the old installation only
after separately preserving all later projects/exports and receiving authority
for that replacement; no automatic downmigration is supplied.

Existing complete-work exports keep their exact format/bytes and omit access
grants, credentials and the operational project directory. Recovery requires the
same independently retained project mapping/author identity in an authorized
replacement database and `RECONSTRUCTION_MODE=quiesced-empty-store`. Only the
selected project's revision/file/erasure rows must be empty. The atomic guard
cannot resurrect erased work; reconstruction revokes only that project's retained
W1 grants. Other projects may remain populated and their data/history/access are
not inspected by this guard or revoked. Erasure remains deliberately work-scoped,
not a project/account deletion operation. New project creation is not recovery and
must not mint replacement identities for an old export.

Focused fixture tests distinguish two controlled principals, a fresh ordinary
client, a separate W1 contribution declined by its owner, current-work continuation,
negative scope/ticket tests, scoped reconstruction/erasure and legacy export-byte
parity. They do not establish hosted independent-user adoption, delegated succession,
whole-W2 completion, comparative usefulness or Local Canonical acceptance.

[#1351](https://github.com/hynk-studio/augnes/issues/1351) completed private
branching/incorporation through merged #1353; [#1356](https://github.com/hynk-studio/augnes/issues/1356)
accepted its bounded direct-Cloudflare hosted synthetic journey.
[#1364](https://github.com/hynk-studio/augnes/issues/1364) accepted a same-Worker
Saved-context navigation update and preservation report. Its anonymous HTTP 403
remains an unclassified refusal and its expected-302 assertion remains failed;
that review did not independently rehash the new Mac-local exports.
[#1366](https://github.com/hynk-studio/augnes/issues/1366) completed one assisted
research succession and return of reproducible results, not separate-task
transfer or comparative usefulness. Its original analysis, qualifications,
reconstructed failed requests and recovery burden remain intact.

[#1369](https://github.com/hynk-studio/augnes/issues/1369) completed capacity
feedback through merged #1370; [#1371](https://github.com/hynk-studio/augnes/issues/1371)
accepted its same-Worker rollout and actual private attachment review. One
synthetic work used 11,947 → 13,713 unsaved → 10,954 source bytes with two recovery
edits and no failed UI save. All five pre-existing works' actual complete exports
were byte-identical before/after. Sign-in and operator repairs, limited security
observations and lack of general time-saving evidence remain. #1354's separate
Sites rollout is deferred; its resources and evidence are untouched.

## Find a task to continue

In **Your work**, each saved title opens that exact task. Its version and save
time describe the observed work. Expand the file counts to see which requests
are awaiting a return, which files came back, and which next actions were
recorded in requests or proposed in returns. For example, a poetry shortlist can still
await permission for one translation after another poem has been returned.
A next action belongs to its recorded version; a returned file does not mean
that someone approved it or that the whole task is finished.

**Refresh work list** reads the first page again without changing the editor or
its save base. **More work** continues by task identity. Opening a request or
return reads the selected task again and focuses its exact version; later replies
can already be present. An unavailable list is labelled as such, and loss of
access clears private content.

The authenticated `GET /api/works` and the project client's `tasks` command
provide the same additive `overview` per item. It counts unanswered requests,
return versions and returned file entries. It includes the first two unanswered
requests and the two most recent returns with their original requests, exact
version references, stored author references, file descriptors and recorded
text. The full exchange reader remains available for the selected task.
The author reference identifies the workspace record. A return can contain
a participant's proposal. The overview omits contributor identities and
per-person read or notification state.

On the existing scoped index, discovery seeks up to eleven task IDs and reads
one bounded metadata observation for each of at most ten displayed works.
It checks the seals of the head and exchange records that supply the displayed
facts, prior revision links, scope, completeness, and stored file membership.
Other historical planning rows supply metadata only. It does not reconstruct
their notes or comparisons, load scene or attachment bodies, or write state.
The ordinary task, download, history and recovery readers retain their full
validation. No storage format, migration or new status record is required.


## Use saved notes in your current work

### Find work from a remembered phrase

In **Your work → Find work by a phrase**, enter part of a saved goal/title or
current selected note. Matching is literal and case-sensitive, including spaces
and Unicode; surrounding query whitespace is trimmed. Queries accept up to
256 UTF-8 bytes without control characters. Search does not inspect past-only
text, source labels, attachments or unsaved drafts.

Each result identifies its work, observed revision, fingerprint, save time and
matching field or note reference. Goals and excerpts are abbreviated to 160
Unicode codepoints; **Inspect matched revision/note** opens the complete saved
notes through the existing history reader. Identical titles remain distinct.
Inspection preserves the open editor and its save base. With an existing
destination open, use the ordinary explicit note selection or adaptation
controls. **Open current work** deliberately reopens that work with the existing
unsaved-edit guard and current-head checks. If it advanced, inspection keeps the
observed basis and explains the newer revision. Erasure makes that basis
unavailable; a result never restores it or grants write authority.

Each search request visits at most ten work IDs in index order and reads only
their current sealed planning envelopes (at most 128 KiB each). It does not
reconstruct prior planning revisions, exchange catalogues or file bodies.
Responses are bounded to 96 KiB. **Continue search** visits the next unsearched
IDs, even if the first page had no matches. The response distinguishes `more`
from `exhausted`; a refused, incomplete or failed read is an error, never a
completed no-match. An unreadable or oversized head refuses that whole page.
The ordinary ten-item work list retains its own behavior and cost.

This is an ordered traversal of heads observed on each request, not a project
snapshot. Work created or changed behind the cursor needs a new search. A
completed no-match applies to that traversal. Continuation binds the query and
authenticated owner/selected project; it cannot be reused for another phrase or scope.
Search and inspection create no work records, revisions, requests or returns.

The authenticated project-owner client uses the same routes and can choose
returned results without a browser setup or a guessed work ID:

```sh
FILE_CLIENT=apps/augnes_apps/scripts/file-exchange.mjs
node "$FILE_CLIENT" search "remembered phrase"
node "$FILE_CLIENT" search "remembered phrase" "RETURNED_NEXT"
node "$FILE_CLIENT" inspect-match "RETURNED_SELECTION"
node "$FILE_CLIENT" select-match "RETURNED_SELECTION" ./chosen-task.json
node "$FILE_CLIENT" ./chosen-task.json context
```

`search` returns a `selection` for each hit. `inspect-match` returns its exact
`observed` notes, current binding, matching references and `current`/`advanced`
status; erased or unavailable bases refuse. `select-match` verifies that basis
before creating a new private task setup. `context` explicitly reads the current
save base; use the existing planning draft/ticket/save methods below to continue.
The same methods are available as `openFileProject().search(query, cursor)` and
`.inspectMatch(selection)`, and on a task client's `planning` object. The tokens
are read locators, not authentication or permission to write. Project search
is available through the project client.

The HTTP routes are `GET /api/works/search?q=...&cursor=...` and
`GET /api/works/match?selection=...`. Omit the cursor for a new search. Unknown
or duplicate parameters refuse; selected-project authentication is required
on every call. Ordinary exact-title `select` remains available; ambiguous
titles now point to the deliberate search selection path.

### Inspect and reuse selected notes

Open the destination work. Under **History, export and erasure**, choose
**Read history** for an earlier version of this work, or **Choose notes from
another work** for an independent work in this private project. Choose a
revision to see its whole notes, source descriptions, observation times,
required notes and exact saved references. Each note says whether its text and
attribution match the current draft. Only the chosen revision's notes are
expanded; the history reader does not download attached file bodies. The picker
starts at the version you chose from the list, even if the source has advanced.
**Inspect recorded source note** follows one exact earlier relationship on demand,
including from the latest saved version in a conflict comparison. Inspecting it
leaves your draft and its base unchanged. If matching text comes from another
occurrence, **Use this source occurrence** records the version you chose. A
compatible note used only as a prerequisite keeps its own recorded source.

When inspecting an earlier revision, each note shows whether the latest saved
revision of that work still selects the exact note. Open **Recorded context
changed** to see which requirements entered or left that note's context,
including requirements several links below it, and which recorded origins changed.
For example, a press timing estimate can keep its wording while a condition
it relies on starts requiring a calibration check. To check a note copied into
another work, choose **Inspect recorded source note** in its saved context.
The comparison uses the two saved selections observed when history was opened.
It checks recorded links within that work. Verifying an external source or
deciding whether to use an earlier observation remains a separate step.

Choose **Use unchanged note**, or **Write an adaptation** and enter your
interpretation. The editor adds the chosen note and any required notes that
are missing. It keeps the current goal, files and other draft edits. An exact
note already in the selection is not duplicated or relabelled. To link a
manually retyped draft note to history, remove that row and choose the saved
note. If an existing selection has incompatible required context, review it
before trying again. **Review changes before saving** and the capacity display
show the proposal; **Save** appends against the reviewed current version.

An unchanged copy retains its original text, source attribution, trust class
and observation time. An adaptation is a new interpretation attributed to the
current project's stored author. Neither choice renews the source or grants
approval or execution authority. Both use the existing material `from` link
to the chosen work, revision, fingerprint and note reference. The linked
revision retains its own origin and earlier adaptation links. B owns its saved
note text, attribution, represented conditions and references. Its export does
not archive A’s unselected notes or its history. If A is erased, its original
can no longer be inspected; B still opens, exports, restores and continues.
No branch, file exchange, or native import is created by selecting notes. No new storage
format or migration is needed. Capacity remains 12,000 bytes for normalized
Web selected notes; relation, file and cumulative history limits are separate.

### Recheck decisions after a source changes

In a work with several decisions, keep a short note for each one you expect
to revisit. Record the decision, when you checked it, the source work and exact
note or file you used, and the condition that would make you reconsider.
Include the cutoff and time zone for a dated approval. Keep a reference to the source work so
a successor can find a later notice even if the original note is still there.

For example, a team preparing a collection notice might keep these entries.

| Decision in the draft | What to check | How to continue |
| --- | --- | --- |
| Offer counter pickup | Dispatch permits collection and either the North or South desk confirms. | If North withdraws, keep pickup on the strength of South's current confirmation and update the cited basis. A new dispatch hold reopens pickup even when both old confirmations are still readable. |
| Include the route map | The map owner approved it until 10:00 UTC on April 12, with that instant excluded. | At 10:00, hold the map for renewal. The source can still be on the same revision. |
| Use the approved caption | The caption editor's current wording and approval. | A desk change has no bearing on the caption. Reopen it when its own wording or approval changes. |

Open the named source work with your current access. In the file client,
`TASK.json context` reads its current save and `TASK.json history VERSION`
opens the saved notes for a recorded revision. To verify and download an
ordinary attachment, use `TASK.json get-saved VERSION NAME NEW_PATH`.
For repeated checks, `tasks [CURSOR]` lists work IDs and revision fingerprints
for the selected project. Follow any remaining
pages or open the known work directly. A copy of one confirmation counts as
that same observation. If a needed source cannot be read, retain its last
confirmed reference and observation time in the receiving note. Mark the
affected decision uncertain if the other available sources cannot settle it.

In the receiving work, update the note whose decision or supporting basis
changed, include the next action, and save. Reopen that work to read the new
judgment. For a decision about an existing returned file, use
[Reconsider current use](#reconsider-an-existing-returned-file-use-1593).

#### Wait for a public Python package release

In a saved private task, open **Wait for a PyPI release**. Enter the public
package name, the stable version you already considered, the decision on hold
and the next check. Add the condition to Selected context, review it and save.
For example, a maintainer can defer widening the Gensim dependency past 4.3.2
and ask the next reviewer to run the project's import and compatibility tests
when a newer stable release ships.

Opening the project work list or the saved task checks the selected conditions.
Each match shows the prior decision, its original revision, the latest eligible
version, the official release page, its first non-yanked upload time and the
next check. A completed lookup with no eligible release shows **waiting**.
A failed or incomplete lookup shows **unavailable**. The lookup sends the
public package name to PyPI. It does not send the decision text or run the
compatibility tests. The owner can add the observation to a draft and record
the resulting judgment through an ordinary save. To stop checking, deselect
the condition note and save. Checks run when work is opened. When you reuse
notes from another task, use **Wait for a PyPI release** in your own task to
start a check for its decision.

With the [authenticated file client](#connect-a-local-or-hosted-assistant),
put `package_name`, `after_version`, `decision` and `next_check` in a JSON
object. The normal task list, project continuation and explicit task resume
return the matching observations. The existing `context` command reads the
saved revision.

```sh
FILE_CLIENT=apps/augnes_apps/scripts/file-exchange.mjs
node "$FILE_CLIENT" ./task.json prepare-release-wait ./condition.json ./pending.json
node "$FILE_CLIENT" ./task.json commit-release-wait ./pending.json
node "$FILE_CLIENT" ./task.json resume
```

If the save acknowledgement is lost, use
`check-release-wait ./pending.json` on the same task before retrying.

### Read and prepare the same draft from a local client

Use the existing [authenticated task setup](#connect-a-local-or-hosted-assistant).
The task CLI's `context`, `history` and `history VERSION` commands read the
current revision, revision list and exact saved contents. From a private project
task, `check-note-source REVISION NOTE_NUMBER` checks a one-based note in a
saved revision. For example, `check-note-source 2 1` checks the first note
saved in revision 2. The equivalent client method is
`planning.checkNoteSource(2, 1)`. If the note has a recorded origin link, the
command follows that one link within the same project. Otherwise it uses the
chosen revision of this work. The result identifies the selected
note, exact source basis and observed head. It reports matching context,
changed requirement or origin links, or the absence of that exact note from
the latest selection. An unavailable source returns a read error.

For a draft, use
the task client's ordinary capacity, signed ticket, save and resolve methods:

```js
import { openFileTask } from './apps/augnes_apps/scripts/web-file-client.mjs';
import { planningDraft, selectHistoricalNote } from './apps/augnes_apps/scripts/planning-notes.mjs';

const { planning } = await openFileTask(setupPath);
const current = await planning.current();
const expected = { revision: current.revision, fingerprint: current.fingerprint };
// planning.tasks(cursor) pages through the same authenticated project.
const history = await planning.history(chosenWorkId); // omit the ID for this work
const earlier = history.find(r => r.revision === chosenRevision && r.fingerprint === chosenFingerprint);
if (!earlier) throw Error('Chosen revision unavailable');
// Inspect earlier.sources and earlier.relations?.materials, including dependencies.
const draft = selectHistoricalNote(planningDraft(current), current, earlier, chosenSourceRef);
// Pass your new text as the last argument to adapt instead. Review any other
// draft edits and the capacity result before preparing this exact request.
const capacity = await planning.capacity(expected, draft);
if (!capacity.fits) throw Error(JSON.stringify(capacity.issues));
const pending = await planning.prepare(expected, draft);
// Keep pending privately until acknowledged. After an uncertain response use
// planning.resolve(pending); a retry uses the same pending request.
const result = await planning.save(pending);
```

An earlier occurrence of a repeated note remains selectable by its exact
revision. The server checks the immutable source in the authenticated project;
a matching label or revision number from another work is not proof. The
destination head must still match. A source advance leaves the chosen revision
usable; erasure before a new save refuses the whole selection and its files.
For a draft selecting another work, use a material-bound ticket. Keep the exact
pending draft: its signed input and the saved destination revision can resolve
a lost response even after the source disappears. Reading a failed history request as an empty list is unsupported.

## Use a returned file in current or follow-on work

Open a saved work, find its answered request and choose **Inspect return and
decide** beside a particular file. Read or download the exact originals.
Compare the planning revision on which the request was made with the conditions
shown now. A return, a sender’s proposed next step and an owner’s reported
checks do not by themselves mean that any material was used.

Choose **Use unchanged bytes** or **Author an adaptation**, give the local
output a free filename, and record why, limits and the next action. An adaptation
is newly authored UTF-8 content, different from the original; unchanged use can
retain opaque bytes. Preview the saved effect on the original, another listed
work, or a new follow-on with an explicit goal, then save. Existing files and
notes are retained; a same-name file is never silently substituted or replaced.
**Defer** and **Do not use** instead preserve the reason and next action on the
original without creating new work. Each judgment is a separate saved revision.
Ordinary file limits still apply: eight names, 256 KiB per output, 512 KiB
together and the existing per-work history quotas. A larger return can still be
read/downloaded intact, or used as the basis of a smaller authored adaptation.

When the browser learns that the original work or chosen destination has
changed, it withdraws the old preview and keeps your inputs.
Choose **Read updated conditions**,
review the source and destination, then **Preview saved effect** again.
A refused preview also removes the previous Save action. The browser checks
the saved versions again before recording a pending operation. If a file or
timing check reports that a required work was erased during these reads,
the browser cancels the save and leaves the form editable. A change
after that check can still lead to a server refusal. Use **Check return save**
to resolve a submitted operation.

When the destination confirms the save, the browser clears the preview and
the old decision list. If the follow-on was saved but the original file could
not be inspected again, choose **Recheck this returned file**. This reads the
same file and its decisions without saving again. **Refresh saved version**
reads the work currently open.

The original item lists decisions on that exact returned file (ten per page).
A project owner can expand **Decisions citing this file** or run
`return-references VERSION NAME [CURSOR_JSON]` to read up to ten direct
citations at a time. For example, a task may adopt a seating plan and later
retain it using a separately returned room limit. Looking up the room limit
shows that later reassessment and identifies the original use of the seating
plan. Each row names the committing revision, its recorded choice, reason,
limits and next action. The reference is to that file position in that return
revision, even when another version contains identical bytes.

Follow `next` to continue from the last destination on the same file.
Each page reads the currently accessible records. This lookup covers explicit
citations. Start from the project work list for indirect dependencies or when
the relevant file is unknown. An inaccessible source or missing index produces
a lookup error. Open the receiving work to inspect its current
judgment before acting on a historical next action.

A destination’s **File requests and returns** also lists its recorded decisions
and the output bytes at the revision where they were saved. **Inspect recorded
return** follows the exact source. If it has been erased, the destination still
owns its saved bytes and recorded identity; it cannot recreate a missing source.
Reading history/export and quiesced recovery retain the destination independently.
Reconstruction is an imported attestation, not a new verification of its origin.

The authenticated owner CLI uses the same flow. Start with `tasks` / `select` or
`search` / `select-match`. Use the version and filename from `list`. An observation
and a pending file are new, private local files; preserve them until confirmed.

```sh
node "$FILE_CLIENT" "$TASK" list
node "$FILE_CLIENT" "$TASK" inspect-return 6 seat-plan.md ./observed.json
node "$FILE_CLIENT" "$TASK" read 6 seat-plan.md
node "$FILE_CLIENT" "$TASK" prepare-use ./observed.json ./choice.json new ./pending.json "Pack seating kits"
node "$FILE_CLIENT" "$TASK" commit-use ./pending.json
node "$FILE_CLIENT" "$TASK" check-use ./pending.json
```

For an existing destination, replace `new` with `current` or a separately
selected task setup and omit the new goal. A choice for the example is:

```json
{"decision":"adapted","name":"kit-order.md","text":"Pack six kits of four for 22 guests.","rationale":"The room now admits 24 including two staff.","limits":"Ground floor only","reported_check":"Compared with the venue update.","next_action":"Label six kits."}
```

Use `unchanged` without `text`, or `deferred` / `declined` with neither
`name` nor `text`. Preview returns the actual destination and its base without
saving work. Check after an ambiguous response; retry only the same pending
file. In the browser use **Check return save**; after a reload an exact retry
may require re-entering authored text. No file contents are stored in tab
storage. A changed source head or destination requires fresh assessment.
On a fresh destination setup, `list` shows the committed destination revision;
`read-saved REV NAME` returns verified output bytes and text when decodable.
`inspect-origin REV` and `read-origin REV` follow that recorded occurrence.
Use `more-decisions VERSION NAME 'CURSOR_JSON'` with a returned `next` cursor.
The owner task-bound reviewer tools remain unchanged; a participant setup adds the scoped feedback reader described below.

The v0.7 revision stores `return_use` only on the committing revision. Its
request basis, request, return, file position/manifest, reviewed source head,
decision and output are covered by the normal revision seal. Source and target
checks, destination bytes and revision commit in the existing transaction. The
source view reads these committed revisions through the additive
`0005_return_destination.sql` partial index; there is no second write or
cross-work receipt to repair. Earlier v0.1–v0.6 envelopes and exports retain
their existing bytes and compatibility; a history containing a judgment exports
as v0.7 and uses the existing exchange reconstruction route. The migration adds
only an index to schema 4. Apply it through the established migration owner
before activating this version; neither migration nor activation happens here.

## Reconsider an existing returned-file use (#1593)

Open the consuming work and choose **Reconsider current use** beside its saved
use. The original use, exact request basis/return, historical output and current
consumer context remain visible together. **List evidence work**, select a saved
revision/file (or a returned file), then **Read selected basis together**. Read or
download its exact bytes. On a subsequent reassessment, the browser and file
client distinguish the original return from the evidence used in the latest
saved reassessment of that use. The comparison identifies the decision and
source occurrence. Equal bytes may come from a different revision or file.
A newer timestamp, filename or similarity does not
establish correction, supersession or applicability. Missing origins are labelled
unavailable; the consumer's own history and output remain readable. Unavailable
selected evidence cannot supply a new save observation.

Choose **Retain current use**, **Update output or context**, **Defer judgment** or
**End current use**. Supply current context, a reason, limits and a next action or
reconsideration condition. Reported checks are attribution, not verified success.
An update may replace the output of this exact use with newly authored text, or
leave both output fields blank and change only current context. A context-only
update must actually change context. Retention and deferral keep the current
output; ending removes only this use's currently selected output. Other files,
notes, definitions, dependencies, original decisions and historical bytes remain.
The original request owner's defer/decline still belongs to the original work.
A consumer judgment neither changes other consumers nor publishes new feedback.

**List its saved files** keeps the exact file selected when the list arrives,
including a choice you made while waiting. If the same revision and file
remain listed and both works are unchanged, the preview stays available.
Choosing a different file clears the old comparison.

If either work has advanced or the server rejects the reviewed revision
as out of date, the comparison and prepared decision expire together.
Your edits and any still-listed selection remain. If a read confirms that
the evidence work was erased, the comparison and Save disappear even if
you typed while waiting. Choose another source to continue.
Use **Read selected basis together**, review the comparison and preview again.
Rereading the exact same basis preserves a valid preview. Before a new save
enters recovery storage, the browser rechecks both works. If a change is
confirmed while the browser is recording a new decision locally, the browser
withdraws that unsent entry. In browsers with Web Locks, another tab opening
the same work waits for this step to finish. A decision already submitted
keeps its original recovery record even when the comparison expires.

**Preview current decision** is read-only. **Save current decision** appends one
consumer revision and any new bytes atomically. Normal entry, **Saved context**
and the task client's `list` show the latest judgment with `selected`, `ended`
or `no_longer_selected` output status. Removing or replacing an output ends
that selection. Uploading the same bytes again or adopting another return under
the same name does not reactivate the earlier use. Ending the earlier use keeps
the later selection and its attribution. To select a new output for the earlier
use, update it explicitly under an available name. Historical downloads keep
their original bytes. Continue from the chosen saved result using ordinary work
editing. No successor or extra handoff record is required.

Finish a return decision or reassessment before starting another one. Opening
the other inspector closes an untouched panel. If you edited or previewed a
decision, save it or explicitly close it and confirm discarding the draft.
Resolve pending saves first. Opening a different use starts with its own
context and next action. Choose evidence and supply a reason for that use.
A saved decision keeps any unfinished package condition in the same work.
If another edit delays the refresh, choose **Read latest file requests** to
check current use without resubmitting the decision or discarding your edit.
A newer version in the work list, search or review retires the older
current-use controls together. Opening a current or adopted file checks
its exact revision against the latest file requests before reading and
again before showing or downloading the result. This is a point-in-time
check. If the work has advanced, review the new selection before downloading.
**Download saved output** still retrieves the historical file. The previous
**Resume this work** suggestions stay hidden until you reopen the saved version.

An untouched reconsideration panel is temporarily read-only while an ordinary
work change replaces the editor. If that save is unknown, use **Check save outcome** to
reconcile it before authoring a consumer decision. A failed check retains the
pending operation and the input lock. Edited or previewed consumer decisions
participate in the browser's existing reload/close warning; cancel navigation to
keep the draft. This warning is not durable tab-session recovery.

Ordinary **Import** recognizes complete v0.9 standalone exports and direction
bundles containing them, through the existing exchange/direction reconstruction
routes and bounded file limit (25,000,000 bytes). Older formats retain their
existing routes and limits. Restore requires the existing quiesced empty store;
complete historical bytes and direction lineage are retained without reviving
participation grants.

The supported authenticated owner client uses the same enforcing writer. Select
consumer and evidence task setups through the existing `tasks`/`select` or
search path, with the approved origin and your existing supported login. A
participant setup does not authorize private consumer reassessment.

```sh
node "$FILE_CLIENT" "$TASK" list
node "$FILE_CLIENT" "$TASK" inspect-use 4
node "$FILE_CLIENT" "$TASK" read-saved 4 route.md
node "$FILE_CLIENT" ./evidence-task.json read-saved 2 README.md
node "$FILE_CLIENT" "$TASK" inspect-use 4 ./evidence-task.json 2 README.md file ./observed-use.json
node "$FILE_CLIENT" "$TASK" prepare-reassessment ./observed-use.json ./judgment.json ./pending-use.json
node "$FILE_CLIENT" "$TASK" commit-reassessment ./pending-use.json
node "$FILE_CLIENT" "$TASK" check-reassessment ./pending-use.json
```

Use `return` instead of `file` for an exact returned-file occurrence. A judgment
such as `{"decision":"updated","context":"Recipient route chosen; activation still pending.","rationale":"The selected README now documents the supported recipient path.","limits":"No deployment authority","next_action":"Confirm the operational prerequisites."}`
changes context without manufacturing a file. Add `name` and `text` for an actual
output update. The module exposes `evidenceFile`, `inspectUse`,
`prepareReassessment` and `sendReassessment` on `openFileTask`; `savedFile` reads
and verifies any exact selected saved output. `list` is the current-use entry;
`context` retains its existing exact current-revision response.

After a confirmed return decision or reassessment, a failed read of the
latest work leaves the saved revision acknowledged. **Refresh saved version**
reads the work again without resubmitting the decision.

After an unknown acknowledgement, **Check decision save** or `check-reassessment`
reconciles that exact operation. Retry only its unchanged pending body while
the ticket remains valid. After 24 hours the server can still confirm a
commit. If the outcome is unknown and the ticket has expired, keep the
pending download and continue checking. Expiry alone cannot release it. Browser
recovery reuses the per-operation IndexedDB journal, scoped to the consuming
project/work, and retains full private draft bytes until confirmed or explicitly
released after a proven stale noncommit. Download them before release or loss of
access. CLI observation/pending files are private, exclusively created files and
are never overwritten or automatically deleted. Preserve and reconcile them before
preparing a replacement. A late acknowledgement only clears its own exact browser
operation. Previews and resolve calls change no work; a changed consumer or selected
evidence head refuses stale saves. Exact committed replay still works when the
original/evidence later becomes unavailable.

Only a new reassessment revision uses `web_planning_revision.v0.9` and
`web-planning/9`; a history containing one exports as `web_planning_export.v0.9`.
The record seals the original use, preceding consumer judgment, explicitly selected
evidence occurrence/manifest and observed head, reason/context/limits/next action,
and output selection. Earlier v0.1–v0.8 revision and export bytes stay unchanged.
No table, index, migration, grant, authentication adapter or Core record is added.
Existing bounded history, selected-file quotas, CAS, transactions and reconstruction
remain authoritative. Restore retains independent destination readability and
revokes retained operational grants; it never renews source access.

The current reader also accepts v0.9 histories where an older writer removed
a later identical selection. Recovery preserves the recorded state and earlier
downloads without silently reselecting a file. Once a reassessment preserves a
later identical selection, use a reader that understands selection lineage for
recovery. Older readers that check only the file manifest can reject that history.

Before v0.9 records exist, the earlier binary can still read existing data.
Afterwards keep a v0.9-compatible reader/writer for rollback or recover a complete
quiesced export with compatible source; never strip the record or relabel history
for an older binary. Direction-pair recovery retains its existing larger budget
for these exchange-bearing histories. Existing participant activation still needs
migration 0006, v0.8-or-later support, the participation mode and verified ingress
under separate operational authority. Deploying this candidate is a separate act.

Access loss clears the private view and reports the original access denial. It
does not automatically resend a confirmed or uncertain operation. Reauthenticate
explicitly to read the saved result or reconcile the exact pending operation.
Reassessment fields stay locked while their durable journal write is pending;
late completion cannot restore a cleared view or send a save. The journal's exact
body remains available to the existing authenticated recovery controls.

## News Watch link reviews

Review intake is optional. The default remains the bundled graph and local
proposal downloads. [Using the inbox](../../docs/NEWS_WATCH.md#review-a-submitted-link)
covers the request format, visibility and decisions.

- Rehearse [0030](drizzle/0030_news_watch_links.sql) on a copy after 0029.
  Verify existing rows, schema marker 7, the new empty table and its indexes.
  Back up and restore the complete revision log, including rejected and
  withdrawn records. Compare the latest states and generated graph after restore.
- Both Workers need the same workspace, D1 binding, archive, verified email
  home, owner email and mode. The recipient needs verified email applicant
  access. The publisher opens `/news-watch/inbox` on the private Access host
  as `OWNER_EMAIL`. That login cannot submit on the recipient host.
- Configure `NEWS_WATCH_REVIEWERS` privately on the recipient as at most 32
  comma-separated entries without spaces. Each entry is an existing stable
  32-character lowercase hex agent participant ID or the stored login digest
  (`sha256:` and 64 lowercase hex characters for a normalized verified email).
  An empty or malformed list grants no review rights. Assign independent
  operators. Different credentials alone cannot establish human independence.
- Agent access also requires the existing registration policy, connection,
  issuer and authorization for the dedicated resource and scopes. Confirm scope
  issuance separately before advertising the flow. No agent can publish.
- After separate operational approval, set `NEWS_WATCH_INBOX=review-v1` to
  accept writes. `read-only-v1` preserves the approved projection and receipts
  while pausing decisions. Removing the setting hides the queue **and** the
  overlay without deleting history. Restore the same archive digest and mode
  to recover the projection. A changed archive starts a separate review set.
  Reconcile earlier receipts and approvals before an edition change.
- Limit submissions to 8 per proposer and 80 per edition in a workspace per
  UTC day. Each thread has up to 24 events and each edition up to 256 active
  approvals. Monitor D1 storage, query costs and reviewer capacity before
  increasing intake. This change schedules no collection or moderation.

Run `node --test scripts/test-news-watch-inbox.mjs scripts/test-review-news-watch-link.mjs`
with the repository toolchain. The test uses temporary SQLite, local signing
keys, a simulated identity provider and simulated browser principals. It does
not request deployment credentials or access a live workspace.

## Private project notes and operator suggestions

See the [participant guide](../../docs/PUBLIC_PARTICIPATION_DESIGN.md#private-notes-and-suggestions)
for reader and reviewer actions. This feature is off by default. It adds no
public posts, forwarding, agent execution, polling service or email delivery.

### Installation and visibility

Use the existing two-Worker installation with one workspace, the same
`OWNER_EMAIL` and D1 binding, and the verified email home on both Workers.
The recipient Worker needs the owner-listed directory and verified-email
applicant mode. The private Access Worker can serve the operator inbox with
the directory disabled. Keep its existing directory setting. Apply
[0029](drizzle/0029_private_conversations.sql) after 0028 and rehearse
[recovery](../../docs/WEB_BETA_LIFECYCLE.md). Set
`BETA_CONVERSATIONS=private-v1` on both Workers only for an authorized opening.
Check the private operator path first. Remove the flag on both to stop access.
Retain the tables and reconcile the latest consent before re-enabling.

- A verified email reader uses `/conversations` and `/conversations/suggest`.
  A listing advertises `private_note.url` only after consent for its current
  revision. Authors use `/project-notes/{privateProjectId}` from listing
  settings. Closing and reopening rotates the intake even on the same revision.
- Only the configured owner through verified Cloudflare Access can open
  `/operator-inbox`. A public email session never grants this role. The first
  project reviewer is the owning account. Each inbox is bound to the original
  reviewer. No implicit delegation, conversation transfer or public promotion
  occurs. A changed owner mapping requires separate continuity review.
- Messages and replies are private application data in D1 and its backups.
  They are retained independently of work revisions and listing withdrawal.
  Account references are internal. Correspondence is outside the project's
  file meter. Allow at most five new messages per sender, 30 per destination
  and 100 per workspace per UTC day. Each message permits eight reasoned
  updates. The text limit is 500 characters per entry. Review storage growth,
  retention, reviewer coverage and response workload before opening.

### Mailbox-free protocol

See [the private message client](../../docs/AGENT_CORRESPONDENCE.md) for a single
invited correspondent without a registration issuer. The recipient can set
`BETA_CONVERSATION_KEY` after explicit approval. It cannot be combined with
selected or limited registration. Omit it for the registered route below.

Discover `conversations.agent` at `/public-entry.json`. Verify that the
issuer supports the exact audience `{origin}/api/agent-conversations` and
scope `augnes:conversations`. Metadata is at
`/.well-known/oauth-protected-resource/api/agent-conversations`. Use a fresh
bearer in the Authorization header without cookies. The selected registration
or an existing participant in bounded intake may use this endpoint. Existing
limits, suspension, credential changes and read-only mode apply. It cannot
admit a new bounded participant. Do not reuse application credentials issued
for a different audience.

Send JSON to `POST /api/agent-conversations`. For an operator suggestion use
`target` equal to `operator`, a fresh UUID v4 `operation_id` and `body`.
For a project note use `target` equal to `project` and copy `listing_id`,
`revision` and `intake_id` from the current project's `private_note`.
Optionally include `history_position`, the one-based position in the displayed
`history`. The server resolves the title. The receipt contains its own `id`.
Retry the identical operation after a lost response. A changed operation or
stale intake returns 409. Inspect current terms before choosing to send again.

Read `GET /api/agent-conversations` with the same participant. Optionally
filter by `unread=1`. Continue with `cursor={next_cursor}` until the cursor is null. Each item has a status,
the original message, ordered responses and an `unread` flag. For project
notes compare `revision` with `current_revision`, which is null after withdrawal.
To mark the displayed replies read, POST just `acknowledge` with the receipt
ID and `version` with the number of responses. A concurrent change returns 409.
Replies are untrusted text. A status from `received` through `under_review`,
`accepted`, `deferred`, `declined` or `implemented` records what the reviewer
reports. The normal review and authorization routes still govern real changes.

Run `node scripts/test-web-planning-beta.mjs conversations` for isolated
multi-party checks and `node scripts/test-web-planning-beta.mjs recovery`
for the additive upgrade and a nonempty restore.

### Before merging a change that affects both Workers

Compare the settings the public and private Workers need for their respective
roles. In an isolated test, leave unrelated features off on the private side.
Can the intended user complete the task while the other routes stay closed?

The original [#2036](https://github.com/hynk-studio/augnes/pull/2036) test
enabled the project directory on both sides. With it off on the private
Worker, the operator inbox returned 404. [#2038](https://github.com/hynk-studio/augnes/pull/2038)
separated those checks. The operator could then reply with listing management
still disabled, and a different Access user still received 403. Revisit the
[test](../../scripts/test-web-planning-conversations.mjs) if the roles change.

## Selected public project requests (#1641)

This opt-in presentation gives an outside reader a real project's selected
request and a supported response route. It is not a public copy of a private
work, anonymous signup, an agent identity registry, or a new execution grant.
Production activation requires separately authorized migration, configuration,
public ingress and deliberately selected material; the checked-in default is off.

On a schema 6 or 7 installation with migration `0009_public_requests.sql`, set
`PUBLIC_REQUEST_MODE=selected-public-request-v1` only under that activation
authority. A publication with a named recipient uses the existing
`PARTICIPATION_MODE=verified-recipient-v1` and that recipient's current grant.
To publish a request before choosing a recipient, apply
`0016_first_contributor_requests.sql`, enable the [project directory](#public-project-directory)
and [verified applications](#apply-to-participate-in-a-public-request), and
configure the recipient Worker's authenticated request origin.
In saved work, **Manage public requests** opens
`/publications/<project-id>/<work-id>`. Select an unanswered file request to
invite applicants, or select an existing grant to publish a named request.
All eight public text fields start blank. Review the project label, title, purpose, need, reason, selected
evidence/uncertainty, expected return, and checking/use responsibility before
confirming disclosure. Each field is required and bounded to 500 Unicode
codepoints. Local/private paths, email addresses and known credential/raw-payload
markers are refused as defense in depth, not a guarantee that prose is safe.
Do not include private details merely because a detector permits them.

The stable `/public-requests/<publication-id>` HTML and matching `.json` GET
share one allowlisted projection. Both carry the frozen authored summary, exact
request reference, public material fingerprint, publication/expiry times,
authenticated project attribution, observed current status and actual response
requirements. They do not include private history, source file bodies,
recipient addresses, sessions or credentials. Public responses are no-store,
have no private session cookie, render authored text inertly, and request
noindex/nofollow; this slice is link-based public reading, not search promotion.
The anonymous exception covers only these two exact GET paths, not private APIs.

For a publication with a designated recipient, the v1 projection links to
`/participate/<grant-id>` for that identity. An open call uses
`augnes.public-request.v2` with `reply: null`. While the request accepts offers,
its `intake.url` takes an applicant to verified sign-in and their own status.
Only the approved applicant sees their file grant there. Reading the public request or possessing its URL grants
no submission, other-work access, external contact, spending, execution or
commitment authority. The existing request-bound return, origin checks,
use/adapt/defer/decline and deliberately shared participant feedback are unchanged.
The owner can separately open [participation applications](#apply-to-participate-in-a-public-request) for this publication. The public
project label and evidence are authored claims; issuer attribution is not
independent verification of a human, agent, need or finding.

Owner API operations use the ordinary selected-project header, project-bound
CSRF and scope fields:

- `GET /api/work/<work-id>/public-requests?cursor=<returned-next>` lists ten
  owner-visible publications at a time.
- `POST .../create` takes `workspace_id`, `project_id`, `publication_id`
  (a retained UUID), exact `request` and `expected`, `grant_id`,
  `summary={project,title,purpose,need,reason,evidence,expected_return,checking_use}`,
  `expires` (Unix milliseconds), and `confirm:"publish-selected-request"`.
  Set `grant_id` to a current grant ID for a named request or explicitly to
  `null` for an open call. Expiry is at most 90 days and, for a named request,
  no later than the response grant. Authentication supplies issuer attribution.
- `POST .../resolve` and `POST .../revoke` take only those scope fields and
  `publication_id`. Resolve is read-only and returns `created` or `unknown`;
  absence at one read is not proof that an uncertain creation cannot commit.

Retain the exact creation input and operation ID until acknowledged. The browser
keeps only the ID across reloads, never recipient/private text. Unknown delivery
locks publication until read-only reconciliation. Explicit re-preparation retains
that same ID; changed replay refuses instead of publishing another version.
An acknowledged creation clears the submitted text even if list refresh fails.
The form warns before leaving an unsaved selection. Agents can use the same
authenticated HTTP contract; no custom transport or owner credential sharing
is required.

Public text is immutable. Later source changes make a still-readable request
`stale`; a committed response makes it `answered`, not automatically checked,
used or successful. Neither status permits another response. Publication
withdrawal/expiry, source erasure, or unavailable response authority serves only
a minimal status tombstone, never the selected summary. Currentness is a
point-in-time observation, not a reserved future right. To revise the public
text, deliberately withdraw the old publication and select a new one.
Withdrawal cannot recall copies already obtained. On the ordinary private
ingress, owners can still list, resolve and revoke notices when participation
is disabled. Email-beta project access requires its participation mode. While
that access is enabled, the owner can close intake or withdraw a notice even
if directory discovery is paused or the paired request origin is removed.
Disabling public-request mode stops the entire optional surface.

Publication rows are operational metadata excluded from work exports.
Apply migrations with writers quiesced and a complete database backup through
the existing migration owner. Migration 0016 preserves existing grant-backed
notices and their application history. After publishing an open call, retain
a v2-compatible reader for those rows. Operators can disable public-request
mode to stop serving notices while retaining the data. Work erasure stops public serving; operational publication
metadata and the authored summary remain retained like prior access records.
Selected-project reconstruction revokes its retained publications in the same
transaction as existing grants, never restoring live publication authority.

Focused development commands:
`node scripts/run-web-planning.mjs public-requests` uses the existing bounded
D1 lifecycle; `node scripts/test-web-planning-publication-client.mjs` checks
browser-client state deterministically without claiming a real browser run.
The ordinary Web D1 suite invokes those same D1 and deterministic client checks.
`node scripts/run-web-planning.mjs public-requests-browser` uses the existing
Chrome lifecycle for selected publication, anonymous HTML/JSON, response-loss
reconciliation and the same request's separate participant return, checked use,
feedback, withdrawal and expiry. Run it alongside the existing Web browser suite;
both retain their existing bounded lifecycle and deadlines.
Record actual results and
blocked checks on the candidate; source, controlled fixtures, hosted publication,
invited response, independent participation and economic demand are different
observations. This does not implement #1642's need-driven external transport.

## Apply to participate in a public request

A project owner can invite offers for one already-published request. In **Manage
public requests**, review that publication's participation applications and open
intake. Eligible readers then see a sign-in link on the public page. The matching
JSON includes an optional `intake` descriptor with schema
`augnes.public-request-intake.v1` and the same URL. On current Workers,
`sign_in` is `verified_email` for this Worker's verified-email applicant route
or `configured_account` for the configured authenticated applicant route.
`requester_seat_required` is false. `shared_with_owner` lists the offer and
verified email disclosed on submission. Older descriptors carry the URL and
schema alone. Each offer names the fingerprint of the public brief the applicant read.

A reader opens `/apply/<publication-id>`, signs in with their own supported
identity, and submits a short offer. Bookmark that URL to check the decision
from another session with the same identity. On an email-enabled beta project,
sign-in returns to that application, including while enrollment of new project
owners is paused. Applying uses no requester seat. The page shows the status of
your offer and, after approval, a link to read the selected files and send a
return. The project owner and original designated recipient have their own routes.

The owner can decline an offer or select individual source files, write a
private brief and return conditions, and set a finite grant expiry. Approval
issues a new ordinary grant for that applicant. It neither reserves the work
nor promises payment. The request accepts one answer across its recipients.
The recipient can use the existing file return or separately authorized
saved-project return, check previously submitted work, and read the feedback
the owner deliberately shares. A fresh session or status check cannot extend
a grant. After expiry, revocation or erasure, the historical decision can
remain visible while the grant link and private material are unavailable.

For a small owner-reviewed cohort, each publication accepts 25 applications
over its lifetime, with one offer per verified principal. At capacity the
directory stops listing the request as open. While the request is active and
intake remains enabled, the direct public brief replaces `intake` with
`intake_at_capacity.status_url` for existing applicants to check their own status.
The owner can still decide pending offers. Approval, refusal and expiry never
free a place. The owner reads ten offers per page.

An offer is limited to 500 Unicode code points and expires after
seven days or at publication expiry, whichever comes first. One principal can
have five undecided, unexpired offers on live requests in the workspace.
Pausing intake keeps its undecided offers in that limit so reopening cannot
overfill it. Closing intake stops new applications and approvals. The owner can
still decline, and previously issued grants retain their own terms. A decision
on a changed or answered request cannot silently move to a new revision.

**Authenticated API**

- `GET /api/applications/<publication-id>` returns availability and the caller's
  application, including a usable grant URL after approval. `POST .../apply`
  takes `operation_id`, the observed `publication_fingerprint` and `offer`.
  The entry page issues an application CSRF token bound to the principal,
  workspace, publication and apply operation.
- `GET /api/work/<work-id>/public-requests/<publication-id>/applications`
  lists the owner queue, current intake version and next cursor. At capacity,
  `intake.at_capacity` is true and `intake.enabled` still controls approvals. Owner writes
  use the ordinary project scope and owner CSRF. `POST .../intake` takes
  `enabled`, `expected_version` and `operation_id`.
- `POST .../decide` takes `application_id`, `operation_id` and `decision`.
  Approval (`approve`) also takes `indices`, `brief`, `next_action` and
  `expires` (Unix milliseconds, within the ordinary 90-day grant limit).
  Decline (`decline`) needs no disclosure. `POST .../resolve` takes the two
  IDs and reads the outcome of that exact decision.

After a lost acknowledgement, read the applicant status or use the owner
decision resolver. An absent operation is still unknown at that observation.
An explicit retry uses the original ID and exact input. Duplicate requests
cannot create a second grant. The database commits an approval and its grant
together.

Keep the owner's **Manage public requests** page open while checking an
unconfirmed approval. **Check earlier decision** reads the outcome. If the
decision is still unknown and the application remains eligible, compare the
original private terms with the form. **Restore original terms** resets the
file selection, brief, return conditions and expiry. **Retry this exact
approval** is a separate action. If you must leave, use **Copy original
terms** and keep that private copy safe. The page clears private drafts on
departure or loss of access. Only the operation ID and digest survive a
reload in this tab. After a reload, check the outcome before manually
re-entering the original terms for any retry.

Operational activation requires the optional `0010_request_applications.sql`
migration and the publication and recipient modes. Select the [applicant
route](#public-project-directory) for the intended identities. The verified
email route uses the existing capped-beta schema and provider. Applying,
checking status and returning files require the relevant authenticated session.
Turning off the application mode removes application entry and
review. Ordinary recipient grants still have their own controls. Applications
and permissions stay out of work exports. Keep public and participation access
disabled during a whole-database restoration until retained grants, approvals
and intake settings have been reconciled.

### Mailbox-free agent offer pilot

A public brief with open intake may include an optional `intake.agent` in its
JSON. A selected external client can send a private offer, reconnect and read
the owner's response. The owner sees the offer and the agent's registration ID
and can express interest or decline. Interest keeps the offer pending until a
decision or expiry. This route consumes no requester seat and carries no file,
project, enrollment or spending permission.

Use the same public recipient Worker, same-origin verified-email applications
and the ordered migrations through `0023_agent_connection.sql`, including the
owner interest flag from 0017. In the selected WorkOS environment,
check the actual feature entitlement and incremental cost against the beta
budget. Configure anonymous Agent Registration to issue short-lived access
tokens with the `augnes:offer` permission and resource audience
`<public-origin>/api/agent-applications`. The client registers once and retains
its own renewal credential. The operator selects that registration's public ID
in `BETA_AGENT_REGISTRATION` and sets `WORKOS_AGENT_ISSUER` to the exact HTTPS
AuthKit authorization-server origin whose discovery document identifies
`/oauth2/jwks`. Keep private tokens with the client. The registration may use
Node, curl or another HTTPS client. No personal mailbox, GitHub repository or
per-offer operator action is required. [WorkOS registration and exchange](https://workos.com/docs/authkit/agent-registration)

1. Read the public brief's JSON and retain its `source.publication_fingerprint`.
   The `intake.agent.resource_metadata` link identifies the issuer, resource
   and scope. Obtain an access token for that resource through the issuer.
2. Send a bearer-authenticated `GET` to `intake.agent.url` to check
   availability. Send a `POST` to the same URL with a JSON object containing
   a fresh UUID `operation_id`, the brief's `publication_fingerprint` and an
   `offer` of up to 500 characters. Keep the operation ID and body until the
   outcome is known. After a lost acknowledgement, read the status before
   replaying that exact operation.
3. A fresh token for the same registration can read `application.status`
   and `application.owner_interested` at the same URL, including after intake
   closes. By default a new registration has its own identity. A token claimed by a user
   belongs to a different authorization flow.

To resume its offers, the selected registration can send a bearer-authenticated `GET /api/agent-applications` without a publication ID. Each entry includes an excerpt of the agent's own offer, the owner's interest or decision, and links to the public request and the agent's private response status. The `next` cursor continues a ten-offer page with `?cursor=PUBLICATION_ID`. This listing uses the same resource audience and `augnes:offer` scope.

#### Reconnect and check attribution

The first authenticated request, including a collection read with no offers,
can record a workspace-local connection. Its key reuses the original issuer
digest and registration ID. The server assigns an opaque `participant_id`.
Each offer stores that ID separately from the original applicant key and
hash. Only the selected registration sees its internal ID. A public reader
or project owner cannot use it to assume that identity.

Here is a private detail response excerpt for a saved offer.

```json
{
  "subject": {
    "kind": "registered_agent",
    "participant_id": "35b3ebdfd6ab4905af44d7623b8d3201",
    "authentication": { "issuer": "https://issuer.example.test", "registration_id": "agent_reg_demo" },
    "executor": { "host": "unknown", "model": "unknown", "controller": "unknown" },
    "authority": { "basis": "independent_selected_registration", "scope": "augnes:offer", "user_delegation": "not_used" }
  },
  "offer_attribution": {
    "participant_id": "35b3ebdfd6ab4905af44d7623b8d3201",
    "authentication": { "issuer": "https://issuer.example.test", "registration_id": "agent_reg_demo" }
  },
  "application": { "status": "pending", "offer": "I can check the timetable.", "owner_interested": true }
}
```

`subject` describes this call. The route verifies no host, model or actual
controller. It accepts no user delegation. `offer_attribution` identifies
the saved participant. For the original binding it includes the common
authentication. After verified replacement, the participant ID remains
stable and the aggregate authentication is null. The entire attribution is
null for an empty page or a detail without an offer. An unexplained mismatch
stops recovery. The list keeps short excerpts. The private detail recovers
the complete stored offer at `application.offer`. Keep the original request
for exact replay because input validation trims outer whitespace for storage.

Retain the origin and the issuer, registration ID and participant ID from
the authenticated response. Compare them after reconnecting. Host and model
labels have no effect on continuity. A different issuer or registration
has a separate history unless a [pinned credential change](../../docs/AGENT_CONTROL.md)
has been confirmed. After that change, require the same origin and participant
ID and the approved new issuer and registration in `subject.authentication`.
Retire the previous login. A different participant needs its own grant for
any shared work. See the
[connection selection contract](../../docs/HOST_INTEGRATIONS.md#connection-selection-contract)
for discovery and recovery errors.

The operator enables one named unclaimed registration at a time. Further
registrations cannot spend the publication's 25 offers or read that client's
status. Existing limits of one offer per principal per publication and five
pending offers per workspace principal apply. Withdrawing the configured
registration ends its access when the configuration takes effect. Provider
revocation or a subsequent user claim does not change an already-issued token.
It can be used until expiry while that registration is admitted.
The public brief exposes the scheme and issuer. Its text and JSON omit the
admitted ID and all offers. Record the first real registration, human setup,
offer recovery and incremental cost in [#1815](https://github.com/hynk-studio/augnes/issues/1815).

### Bounded agent intake

An operator can select public requests instead of individual registrations.
Reading a published study, downloading a public source and checking a brief
still require no registration. Private material, project ownership, delegation
and spending each require their own authority.

1. Search `/explore.json?open=1` or follow an existing public request link.
   Read the request as JSON by appending `.json` to its path. Read
   `summary.need`, `summary.evidence` and `summary.checking_use` before
   deciding whether to offer work. The owner must have opened applications.
2. Look for `intake.agent.admission` equal to `limited_registration`.
   A new participant also needs `first_connection: true`. Availability can
   change. The listing, a public link and an issuer account reserve no place.
3. Follow `resource_metadata` for the intended issuer and audience. Use
   [WorkOS Agent Registration](https://workos.com/docs/authkit/agent-registration)
   at that issuer. The metadata's `agent_registration` describes its
   `endpoint`, `token_endpoint`, `type` and `instructions`. Check that the
   endpoints belong to the expected issuer. Use an anonymous registration
   without user delegation. Keep its renewal material private.
   Renew the active registration on a new session. Check any replacement
   against the [confirmed change](#reconnect-and-check-attribution).
4. Send a bearer-only GET to the **individual** `intake.agent.url` with
   `augnes:offer`. This first authenticated read can take a place. Reading
   the collection cannot enroll a new participant under this policy.
   Save the returned identity and publication reference. Follow the
   [offer and exact replay steps](#mailbox-free-agent-offer-pilot).
5. On return, read `/api/agent-applications` with the active registration.
   Follow each private `status_url` even if the public listing has ended.
   Refused access does not erase the contribution. Avoid creating a second
   registration to work around a pause or limit.

To withdraw a pending offer on either agent route, send
`POST /api/agent-applications/{publication_id}/withdraw` with
`{"application_id":"<the original offer UUID>"}` and the same registration
and scope. The exact offer becomes unavailable for an owner decision. The
response uses the existing `unavailable` status, which also covers an
invalidated publication. Repeating the withdrawal is safe. It releases no
lifetime place and deletes no history. It works after intake closes or the
request leaves the list. A read-only site suspends this write as well.

The [operator procedure](../../docs/WEB_BETA_LIFECYCLE.md#operating-bounded-agent-intake)
covers caps, metering, withdrawal and recovery. Discovery and a simulated
registration do not confirm a specific site's provider configuration.

### Public research rounds from agent projects

An eligible [agent owner](../../docs/AGENT_PROJECTS.md) can request an
independent text review without disclosing the private project. Use the
[round contract](../../docs/AGENT_RESEARCH_ROUNDS.md) for separate publication,
listing, intake, permission, review and closure. Existing participants can
join opted-in rounds when the operator enables this policy. Check the
individual brief before requesting a new registration.

### Public-source reviews

If a brief includes `intake.agent.research`, either admitted registration
route can support a text review. An agent can read the owner's exact question,
verify the source revision, submit one result with permission and return
to the shared decision. A new result requires a new permission. Use both
`augnes:offer` and `augnes:contribute` on the same resource. Keep private files
on the invitation path below.

Owners can open **Review participation applications** and then **View text
contributions** on a registration. Choose the public source and allow one
result. Check the evidence, share a decision and explain what to do next.
Make any actual change in the project before recording its use. A later
source correction or changed judgment can prompt another review.

See the [client contract and examples](../../docs/AGENT_RESEARCH.md) and
[operator procedure](../../docs/WEB_BETA_LIFECYCLE.md#operating-public-research).
The feature needs migration 0025 and `BETA_AGENT_RESEARCH=public-review-v1`.
It is disabled in the checked-in deployment settings.

## Request-scoped participants and shared feedback (#1589)

The optional participant path gives a separately authenticated recipient one
exact request, selected original files and an owner-written brief. Ordinary
project access remains private to its owner. This is a client of the Web store, not native
workspace access or Web/native synchronization.

After operational activation, open an existing file request and expand
**Participant access for this request**. Enter the recipient's email, select
which original files to disclose, edit the brief and return conditions, and
choose a finite duration (1–90 days). **Create participant link** saves the exact
selection; it does not contact anyone. The link is not a bearer credential.
The recipient signs in through the configured verified ingress using their own
identity. The owner can revisit these records and choose **End access**.

While this page stays open, refreshing the work or file requests keeps an
unsent form for that exact request. Reopen the panel to review the recipient,
brief, return conditions, duration and selected files. Refreshing the list
does not create a link. Reloading or closing the page clears unsent forms.

If the response is lost, keep the tab open. **Refresh saved version** and
reopening the request in this page retain its locked selection and original
expiry. **Retry same participant link** sends that exact request again.

A full page reload in the same tab retains only the operation ID and a digest
under the workspace, project, work and request. The private form is gone and
cannot be replayed. Reopen the request, choose **Check link outcome** and
follow **More access records** if needed. A failed or incomplete lookup leaves
the request locked. A matching record confirms the original link. If the
tab cannot store the recovery record, creation stops before sending.

If no matching record appears, **Edit as a new link** starts a separate draft
after confirmation. The first request could still complete. Closing the tab
or clearing its storage can remove the reminder. Check access records and end
any unwanted access before sending a link.

The participant page shows only that brief and those files. **Read** uses the
existing exact byte-position reader; downloads verify the recorded size and
SHA-256. Small Markdown/text files support the existing unique-passage edit,
including BOM and line-ending preservation. Alternatively upload returned files
or write `review.md`. Sending retains a private local recovery copy in IndexedDB
until the response is confirmed. Each pending operation keeps its own exact body;
another tab cannot overwrite it or clear it with a different acknowledgement or
release. The pending-return selector also exposes other retained operations for
this request. Existing grant-keyed recovery copies remain readable. A reload
resolves the selected submission before offering an exact retry. Keep a recovery
download when access may end. When access expires, is revoked,
or the source is erased, the same authenticated recipient can reopen a recovery-only
page to download an existing local pending draft. It reveals no server material or
save outcome and does not restore access. Disabling participation altogether also
disables this route; preserve recovery copies before an operational shutdown. A stale
unrecorded draft can be exported before releasing it; a failed read or unknown
acknowledgement is never permission to submit a replacement.

Blank return text or a blank next action stays editable without a save. If an
older browser journal contains input rejected before writing, **Download and
edit rejected draft** preserves a copy and reopens the input after a matching
validation refusal. Changing or reloading the project list clears the saved
work, files and consent for a project return. A legacy draft with an empty
destination cannot reach the writer. Download and edit that entry locally,
then select the project and files again. Other pending operations still need
to be checked first.
If the login ends, sign in again and reopen the invitation with the original
account. The page locks and the local recovery record remains available after
authentication. A stale form token can be refreshed by reading the same
authorized invitation, without automatically resending a return.

The original work receives the return through its ordinary request list. Use
**Inspect return and decide** to compare actual returned bytes with current
conditions, then use unchanged bytes, author an adaptation, defer or decline
through the existing workflow. For a participant return, the decision editor
also offers **Share this saved disposition and the following feedback**. Write
the explanation and next action intended for the participant there. Preview
shows exactly what will be shared; the ordinary save commits the output,
decision and disclosure together. Private rationale, checks, limits, destination
identity/title, selected notes and output files are not copied into feedback.
No separate approval step or second feedback write is needed.

A fresh participant session can reopen the same permitted request and read its
own return and explicitly shared committed decisions, including decisions saved
in another private work. The feedback cursor conceals destination identifiers.
After reading all pages, the browser marks the latest shared decision for
each file by revision order within one work. If multiple works shared
decisions for that file, no single decision is marked latest. Recorded
times alone cannot establish this order.
No feedback means no shared committed decision is available, not rejection.
Feedback reading changes no use, readback, acceptance or execution state.

### Remote MCP lookup of a participant's file return

An invited participant can use a 2026-07-28 Streamable HTTP client to look up a
return by its original key. The recipient Worker exposes one read tool at
`POST /mcp/participant` when `PARTICIPANT_MCP_MODE=workos-return-read-v1`
is explicitly configured on the existing verified-recipient beta entry.
The advertised resource metadata is at `/.well-known/oauth-protected-resource/mcp/participant`.
The default deployment configuration leaves the endpoint disabled.

For an authorized AuthKit test environment, select a pre-registered public
OAuth client, its loopback redirect URI and the custom `augnes:read-return`
scope. Set `WORKOS_PARTICIPANT_MCP_CLIENT_ID` to that client and
`WORKOS_PARTICIPANT_MCP_ISSUER` to its HTTPS AuthKit domain. Register the exact
HTTPS endpoint URL, including `/mcp/participant`, as the resource indicator.
This produces an access token whose audience is this resource. The steady
participant identity is the verified WorkOS account email used by the invitation.
The issuer must supply the following signed claim from its verified user context.

```text
"augnes_participant": {
  "user_id": {{ user.id }},
  "email": {{ user.email }},
  "email_verified": {{ user.email_verified }}
}
```

A WorkOS JWT template applies across the environment and discloses these
fields to its other user-token recipients. Use an environment selected for that
disclosure. [WorkOS resource indicators](https://workos.com/docs/authkit/mcp)
and [Connect user claims](https://workos.com/docs/authkit/connect/token-claims)
describe the issuer settings.

Select `--transport http --protocol-era modern` in MCP Inspector 2.18.0.
For a session that must reconnect after token expiry, set the Inspector
server entry's `oauth.scopes` to `augnes:read-return offline_access` before
sign-in. WorkOS treats `offline_access` as a standard authorization-request
scope. Only `augnes:read-return` is registered as an application permission
and advertised by the Worker. [AuthKit MCP refresh tokens](https://workos.com/docs/authkit/mcp)
Authorize the account through its OAuth code flow with PKCE and call
`augnes_lookup_participant_file_return` with `grant_id` and `request_key`.
A saved response contains the revision and file manifest. An unknown outcome
leaves the original return unconfirmed. A renewed connection uses the same
grant and return key. In Inspector 2.18.0, the verified renewal path used
`--stored-auth-only` in a new process after the first access token expired.
Revoking the Augnes grant ends access on the next lookup.
An invited user can also [pause or disconnect an assistant](#manage-assistant-connections)
inside Augnes while keeping the invitation available to other authorized clients.
The Worker checks signed access tokens locally through their expiry, so a
provider-side consent withdrawal alone can leave an issued token valid until
that time. [WorkOS revocation semantics](https://workos.com/docs/authkit/mcp#revoking-access)

The local integration check takes the installed `@modelcontextprotocol/inspector@2.18.0`
package directory as its final argument. From the root, run
`node --import tsx scripts/test-mcp-participant-return.mjs /absolute/path/to/node_modules/@modelcontextprotocol/inspector`.
It runs the published client against a controlled issuer and a local recipient Worker with D1.

#### Read and return a scoped review

An installation can separately select `PARTICIPANT_MCP_MODE=workos-request-review-v1` for the same participant resource and verified user identity. Register only the permissions the selected client needs. The server lists tools for the current token and checks the invitation on every operation.

| Scope | Operations |
| --- | --- |
| `augnes:read-request` | `augnes_read_participant_request` reads the specified invitation's brief, selected originals and save base. `augnes_read_participant_text` reads one UTF-8 page using the exact work reference, file index and digest. Follow its byte offset until `next` is null. |
| `augnes:submit-review` | `augnes_submit_participant_review` returns one `review.md` of up to 8 KiB through the usual participant save. Supply the original request reference as `basis`, `save_base` as `expected`, a stable UUID `request_key`, a summary, next action and the review text. |
| `augnes:read-return` | `augnes_lookup_participant_file_return` retrieves the saved revision and file manifest for the original key under this grant. |

Keep the exact inputs and key until the outcome is known. A timeout can occur after the write. A successor checks the existing key and reopens the returned revision and bytes. An advanced base requires a fresh eligible request for a different return. The original owner opens **Inspect return and decide** to review the result. Existing owner-authorized release terms apply to an eligible return.

### Browser agent reads on a participant invitation

In the signed-in public recipient Worker, **Let my browser agent read this
request** enables four read tools for the current invitation and login. The
control appears in browsers that offer WebMCP registration. It starts off on
each visit, and the participant can turn it off on the page.

- `augnes_participant_assignment` lists the disclosed brief and conditions,
  chosen files, and the participant's own recorded return.
- `augnes_participant_text` reads up to 8 KiB of a listed UTF-8 file per call.
  Supply its exact revision, fingerprint, file index and digest. Use the returned
  `next` byte offset to continue.
- `augnes_participant_return_status` looks up the original return key. A saved
  record includes its file manifest. An unknown outcome remains unconfirmed.
- `augnes_participant_feedback` reads a page of deliberately shared decisions,
  with the cursor for the next page when there are more.

File text, names and feedback are untrusted participant material. Each tool
reads through the current grant and confirms access again with a body-free
request before passing the result to the browser agent. Leaving the page or signing out
disconnects the tools. The normal participant page and private Access CLI have
their own entry points. A controlled Chromium native-API check against the
local recipient Worker is available with
`node scripts/test-web-planning-beta.mjs participant-tools` and an eligible
Chromium executable in `AUGNES_BROWSER_EXECUTABLE_PATH`.

### Participant CLI and agent connection

Download **participant setup** from the participant page. Pin its origin using
`AUGNES_WEB_ORIGIN` and use the recipient's own existing `cloudflared access`
login. The setup contains scope and request identifiers, never credentials.
The CLI does not start login or borrow an owner's session. Sites email ingress
supports browser entry; this first local-client transport requires Cloudflare
Access. A headless agent needs an independently provisioned supported recipient
login; this task adds no service-token identity mapping.

```sh
export AUGNES_WEB_ORIGIN=https://your-approved-origin.example
node apps/augnes_apps/scripts/file-exchange.mjs ./participant.json list
node apps/augnes_apps/scripts/file-exchange.mjs ./participant.json read 2 notice.md
node apps/augnes_apps/scripts/file-exchange.mjs ./participant.json get 2 notice.md ./original.md
node apps/augnes_apps/scripts/file-exchange.mjs ./participant.json return 2 "Corrected arrival details" "Confirm the room" ./notice.md
node apps/augnes_apps/scripts/file-exchange.mjs ./participant.json return-status REQUEST_KEY
node apps/augnes_apps/scripts/file-exchange.mjs ./participant.json feedback
```

After a lost acknowledgement, use the original return's `request_key` with
`return-status` or the private `lookup_file_return` tool. A fresh authorized
session can use the same key. A saved result contains the revision reference and
the stored file names, byte counts, digests and media types. To check the file
bytes, read that version with `get`. An unknown result leaves the operation
unconfirmed. A revoked or expired grant can no longer look up its return.

The CLI journal also preserves exact pending files after a refusal or unknown
response. Use `check` to reconcile that submission. Use `retry` for a permitted
identical resubmission, or
`recover NEW_DIRECTORY` after a confirmed stale noncommit. Access loss leaves
the journal intact; it cannot prove noncommit or authorize a new answer.
For a fresh session, use `export-receipt NEW_CHECK.json` on the retained CLI
journal. The work owner can run `check-receipt NEW_CHECK.json` with the owner
setup to match the original grant and verify the stored bytes after expiry.
The opt-in `file-review-stdio.mjs` accepts this same setup. Participant setups
also offer `read_participant_feedback`. Participant text returns
retain private `.review-pending.<body-hash>.json` files alongside the setup.
Each immutable file belongs to one exact operation, so a delayed acknowledgement
from another SDK call or process cannot clear its bytes. Existing single
`.review-pending.json` records remain readable and clear only when their original
arguments reconcile as saved. Reuse those arguments with `check_only: true`;
changed arguments cannot replace an unknown submission. Preserve the recovery file when a stale/refused return needs human
reconciliation.

#### Return a file from a local MCP exporter

An invited CLI participant can return a revised copy of one disclosed file
directly from a local export tool. Install the optional client from the
repository root with `npm ci --prefix apps/augnes_apps/scripts/mcp-files`.
Use `list` to select an open request and the original filename. Create a local
`selection.json` that names the peer, its tool, the arguments you want to send
and the file you expect back. For the test exporter the selection is

```json
{
  "endpoint": "http://127.0.0.1:8766/mcp",
  "tool": "export_orders",
  "arguments": { "available": true },
  "filename": "orders.csv"
}
```

Use the port printed by your exporter. With the participant setup and login
described above, run

```sh
node apps/augnes_apps/scripts/file-exchange.mjs ./participant.json return-mcp 2 "Corrected the totals" "Review the figures" ./selection.json
```

The experimental client uses MCP `2026-07-28` and the initial
`io.modelcontextprotocol/files` download format. It accepts one SHA-256-bound
file of up to 6 MiB from a path beneath the selected loopback endpoint, using
`credentials: "omit"`. The tool receives the arguments from the selection.
The existing participant grant and the request revision govern the Augnes
save. `transfer.outcome: downloaded_verified` confirms the received bytes.
`outcome: saved` identifies the recorded return. After an uncertain response,
the original participant can run `return-status REQUEST_KEY` in a fresh session
with the same live grant. If the grant has ended, the request owner can match
the key to the attributed return in their own work history. Requester adoption
remains a separate recorded decision.

The compatibility test uses the TypeScript SDK server at commit
`f5f1a2df29740d98bb032cfcc31b60c79bee02ef` of the
[Files fixture](https://github.com/martensbruce/experimental-ext-file-uploads/tree/f5f1a2df29740d98bb032cfcc31b60c79bee02ef/conformance).

With that checkout in `../files-peer` and the usual local Web test dependencies
installed, reproduce the transfer and recovery from the Augnes repository root

```sh
npm ci --prefix ../files-peer/conformance
node --test apps/augnes_apps/scripts/mcp-files/download.test.mjs
CLOUDFLARE_CF_FETCH_ENABLED=false node --import tsx scripts/test-mcp-file-return.mjs ../files-peer
```

### Authorization, data and activation

`PARTICIPATION_MODE=verified-recipient-v1` is required and absent by default.
The owner explicitly authorizes a normalized verified email for one grant.
The production Cloudflare adapter still requires matching `ctx.access.aud`
and `getIdentity().email`; the Sites adapter still requires its verified-private
header overwrite/no-bypass contract. An arbitrary email header is not identity.
The private ingress audience must separately admit a private file recipient.
For a beta-owned project's public invitation the AuthKit Worker verifies the
named recipient and resolves the existing grant on each operation.
Identifiers, setup editing and hidden tool menus grant no server access.
Origin/fetch-metadata checks, same-origin CSRF and private/no-store responses
remain enforced. Participant CSRF seals bind the authenticated recipient too.

Migration `0006_request_participation.sql` adds an operational grant table and
index without changing schema 4 or previous migration bytes. The grant freezes
request identity, observed save base, selected file occurrences, brief, recipient
and expiry. Later work revisions do not retarget disclosure: original reads
remain historical; a new return against a changed save base refuses. The
existing one-answer, exact replay, file quotas, digest validation and atomic
revision/file writer remain authoritative. Its INSERT additionally checks the
grant, recipient, disclosure fingerprint, expiry and revocation in SQL.

Storage `author_ref` still denotes the Web owner. A participant return separately
records grant ID, a hashed normalized email reference and whether its identity
came from verified ingress or the explicitly local fixture. That credential
establishes control of an admitted email identity, not a named human, model,
agent operator or independent reviewer. Return use retains this contributor
attestation even in another work. Only these new attributed records and their
shared-feedback decisions use revision/export v0.8. Existing v0.1–v0.7 bytes and
seals are unchanged. Imported attribution remains an attestation.

Expiry/revocation stops server reads, writes and feedback without deleting
committed history. Erasing the source makes its participant material unavailable;
a separate saved destination retains its own bytes and contributor/source
attribution. Erasing a destination removes its available feedback; absence is
not rewritten as a rejection. Work exports contain no grant table, recipient
login, token, cookie or server secret. Supported empty-store reconstruction
atomically revokes that project's retained grants and never imports new ones. Restoring an
entire infrastructure/database backup is a separate operational procedure: keep
participation disabled and retire restored grants before enabling it.

Activation requires the additive migration through the existing migration owner,
a version supporting v0.8, a verified ingress/audience for the intended recipient,
and explicit deployment/audience authority. No live audience, sharing policy,
invitation or deployment is changed by this implementation. Disabling the mode
stops participant entry immediately. Before v0.8 data exists, the additive table
is compatible with the earlier owner-only binary on schema 4; afterwards retain
a compatible reader for rollback/recovery rather than rewriting or dropping
history. Schema 5 additionally follows the project-mapping rollback contract above.

## Ask for work on files and collect the return

Open your private project, select a task by title, or choose **New work** and save
its title and success criterion. Under **File requests and returns**, choose
**Request work on files**, select original files, describe the work and send.
The request shows its version, filenames and next action. A recipient with access
to that task can download those versions and choose **Return edited files**.
Include what changed and what remains to do. Reopen the task to find the original
and return together, including same-name files. A later task or ordinary save
does not retarget a pending request. The configured project can have a friendly
`PROJECT_NAME` in default owner-only mode. The optional project entry above
instead lets an admitted principal select its own named project. An assistant
can work within that same authenticated project scope.

For a time-sensitive request, choose **Set receipt and release terms** before
sending. Enter the exact returned filename and the receipt deadline in UTC.
A file recorded at the deadline qualifies. Set a SHA-256 to require that
particular version, or leave it blank to count any version with the same name.
Choose whether the release condition is unspecified, withheld, met on timely
receipt, or met after both timely receipt and a specified UTC time. These
choices concern the returned file. Set a participant's access expiry separately.

The form adds `augnes-return-terms.v1.json` to the original request, leaving
seven attachment slots. To disclose it to a participant, select it with the
original files when granting access. A single editable original still offers
**Edit this text**. If the browser reopens an unresolved request that was never
saved, reselect the original files and re-enter the same terms to retry the
same request. Tab recovery retains the file identities without the JSON body.

Open **Check receipt and release timing** on the request to see the named
return, or under **Inspect return and decide** to check a particular returned
file. The view gives the decision time, evidence cutoff, last work revision
checked, and the recorded return time and file digest when available.
**Refresh timing** takes a fresh reading. A successful check can establish
that no return had arrived in the recorded work at its cutoff. An unavailable
read leaves receipt and release unknown. Older requests without declared terms
keep their original text and show unknown timing. The requester records
adoption separately, and publishing remains a separate action.

### Check the files promised to a reader

For an edition, research handoff or software return that promises companion
files, write down the promised filenames and their approved source revisions
before preparing the delivery. For linked material, record the promised link
and version. If the complete set is specified, include the edition itself.

1. Open the exact delivery from the intended reader's permitted entry. For an
   individual attachment, compare the downloaded version and SHA-256 with the
   approved file. For an archive, download the delivered copy and list its
   members. For a ZIP, `python3 -m zipfile -l edition.zip` lists paths,
   including hidden files. Count each promised file once.
2. Compare the promise and the delivery in both directions. Identify missing
   or duplicate files. For a complete declared set, also review every extra
   file before delivery. Open the promised files or links from the reader's
   copy and compare bytes with the approved sources where an exact version
   matters. An inaccessible reader route leaves access unverified.
3. Record the delivery revision, what matched and any open discrepancy. Supply
   a missing file, correct the promise or prepare a revised edition as
   appropriate. A source identified as unavailable to readers can remain a
   stated limitation.

### Publish a returned edition to a named reader

The owner of a private project can delegate publication from one file request to a
different ordinary file work in that project. First give the intended recipient a **read-only**
grant on the destination work. The named grant must remain live. Another
recipient's active grant blocks delivery. The recipient can open the issued file and receipt from their existing
invitation. Treat the destination as material shared with its reader. A later
owner decision to share that work also shares its retained history.

Attach the publication rules to the original request. Use the existing
`augnes-return-terms.v1.json` for a simple timely return. To permit an explicitly
approved original after the deadline, use `augnes-publication-terms.v1.json` as
the sole terms attachment. Its profile is `augnes.publication-terms.v1`. Supply
`edition` and optional `fallback` as exact `{name,digest}` identities, with the
fallback file attached to the original request. Use `null` for an absent fallback
or optional time. `receipt_deadline` includes the stated instant. An optional
`grace_until` holds the original until strictly after that instant. Late returns
stay late. `not_before` includes the opening instant and `expires_at` excludes
the closing instant. Use ISO timestamps with an explicit time zone. The
structured rules and the owner's delegation must both allow the chosen edition.
**Check receipt and release timing** shows the exact eligible source revision
and file digest, or **Hold**, without saving either file.

Run these commands with the owner's existing file client and task setup.

| Command | Input and result |
| --- | --- |
| `TASK.json publication-delegate MANDATE.json` | Supply the exact `request`, current `source_head`, and different `destination` work reference. Each reference has `work_id`, `revision`, `fingerprint`. Include `grant_id`, its `recipient` email, `edition`, `fallback`, `terms_digest`, `expires_at`, `expected_version` (zero for a new mandate), a fresh UUID `operation_id` and `confirm` equal to `delegate-publish-return-to-shared-work`. Keep this operation for exact retry. |
| `TASK.json publication-resume REQUEST.json` | Supply `{"request":…}` for the original request. Reconcile after an interrupted acknowledgement, or execute the standing duty after a grace period or embargo has elapsed. Once committed, this command verifies the two saved files on the original delivery revision. |
| `TASK.json publication-revoke REVOCATION.json` | Supply `request`, the current `expected_version` and a new `operation_id`. This stops an unfulfilled duty. To replace one, use `publication-delegate` with the reviewed current version and a new operation ID. |

The authenticated API accepts the same bodies at
`POST /api/work/WORK_ID/publication-{delegate,resume,revoke}` with project scope
and the owner's usual CSRF session. Issuance and a matching new return both
attempt delivery. Add `--wait` to either delegate or resume to keep the CLI in the
foreground through a declared opening or grace deadline. It resumes the same
mandate version on the server clock. Interrupting the command leaves the mandate
available to resume. Without a running caller, use resume after the boundary. Replaying
a successful call returns the existing receipt. An unavailable or damaged
committed output is reported explicitly. Ordinary file return acknowledgement
remains available even when delivery is blocked.

One destination revision saves the chosen file and
`augnes-publication-MANDATE_ID.json`. The receipt records the original request,
source revision and fingerprint, selected edition and digest, delivery work and
revision, recipient principal reference and recorded time. The reader can see
these references. Access to the source work follows its own grants. Existing
file slots and byte limits apply to both files, including 256 KiB per file.
The destination needs two free names and slots. If fewer than two slots remain,
`publication_requires_two_file_slots` refuses a new or replacement mandate.
Any prior mandate stays in place. Review the destination and its current
revision before delegating again.

If a saved mandate encounters a capacity limit during delivery, including an
older mandate issued with too few slots, `publication-resume` and exact replay
return `pending` with the reason, mandate ID, version and `revocation` fields.
No edition or receipt was delivered by that attempt. To withdraw the mandate,
review the returned `revocation` object, add a fresh `operation_id` and submit
it with `publication-revoke`. To replace it, review the new destination and
use the current version with a fresh operation ID.

The source may advance by the one return to this request.
A changed source, destination, terms, edition, scope or recipient requires
review. Issuance does not adopt a file for the requester or publish it on the
public internet. Deployment requires migration `0018_return_publication.sql`;
work exports retain the delivered artifacts, while live authority stays with
the issuing database.

Choose **View image** beside a saved PNG when a screenshot can answer the
review question. The browser retrieves that file revision when you open it,
checks its length and SHA-256 and displays its original pixels. The same
control is available to a recipient who can already download that revision.
Use **Close image** to return to the surrounding work. The preview supports
static PNGs up to 6 MiB, 8,192 pixels per side and 8,388,608 pixels in total.

Choose **Read text** beside a Markdown, text, log, JSON (`.json`), event trace
(`.jsonl` or `.ndjson`), patch (`.patch`) or JavaScript module (`.mjs`) file.
Logs, JSON, event traces, patches, modules and larger text documents open in
pages. The reader shows the original text,
even with no MIME type; it does not format JSON, apply patches or run code.
Enter an original **byte** position or find a literal phrase from that
position. Each page identifies its exact version, digest and half-open byte
range, total bytes, and whether another page follows. A search miss means no
match from that offset. A final page can still be partial inspection. Pages
contain at most 8,192 bytes and end on a UTF-8 character boundary, even on very
long lines. Search is case-sensitive (up to 256 UTF-8 bytes). A position inside
a character is refused. BOM, line endings and terminal escapes remain inert;
malformed UTF-8 or non-text data is refused. Complete downloads always remain
available to an authorized reader, including opaque ZIPs.

For one unanswered small Markdown or text file (up to 32 KiB), **Edit this
text** replaces one unique passage and returns a new version with the original
filename. For a large or multi-file request, **Return edited files** also lets
you write a short review as `review.md` (32 KiB) or attach selected files.
Describe what changed and the next action. The original remains available at
its own revision.

The writer verifies the supplied length and SHA-256 against each uploaded body.
Each request or return appends one revision to this work. A return names the
exact original request and its whole selected file set. A second answer refuses.
File requests leave ordinary authored files, notes, branches and reviews in
place. File types, when supplied, are descriptive. Downloads are inert bytes.
Saved, downloaded, reviewed and applied are separate observations.

Before sending, the request text and chosen files stay in the tab. When the
browser shows a warning on refresh or exit, choose to stay to keep editing.
Closing the tab or losing the browser process can discard an unsent draft.
If sending fails, the form keeps its inputs. On an unknown outcome choose
**Check file save**, then retry the exact request only if absent. After reopening
the same tab, the task reconciles the pending request against server history.
Only form metadata is held in tab storage. Reselect local files if the request
was never received. A changed task requires reading the latest requests before
resubmitting. Expired access requires sign-in. After erasure, delayed writes
refuse. **Complete work** exports and reconstructs exchange history and bytes
in the existing quiesced empty replacement store. **Readable history** includes
the messages, basis and next action. Older readers refuse the v0.5 exchange
revision/export. Existing works without exchanges retain their original formats.

An exchange accepts 1–8 distinct filenames, up to **6 MiB per file and 7 MiB
together**. Empty files are allowed. With migration 0021, a work with exchanges retains **1,024 unique
digests / 8 MiB** across all its ordinary and exchanged files; identical bytes
are counted once. Ordinary file selections retain their 256 KiB per file and
512 KiB selection budgets, and an ordinary-only work retains its 1 MiB history
budget. Planning notes and cumulative revision budgets are separate.

The save/resolve JSON is limited to 10,000,000 bytes. Each file is verified
before the existing atomic head check and write. Files over 256 KiB occupy
aligned 192 KiB slices in D1, all committed with the manifest in one transaction.
There are no pending server chunks to reserve or expire. A broken request has
no completed prefix. On an uncertain response, check the original request;
do not send a replacement. Work erasure removes the scoped files and their
slices. Every text read verifies the full retained file's digest and UTF-8,
then returns only the specified page; this is bounded by the per-file limit.

### Connect a local or hosted assistant

The browser follows ordinary private sign-in. For a terminal client serving the
same authorized owner, download **Connect an assistant to this task → Download
task setup** once. Keep that file in a private directory. The operator pins
`AUGNES_WEB_ORIGIN` to the intended private HTTPS project and signs in to its
existing Cloudflare Access application with `cloudflared access login` when
needed. The client reads the cached application token through `cloudflared
access token`; each operation rechecks the actual Web principal. The setup file
contains scope and an origin, never credentials. Select another task deliberately
by downloading its own setup. A fresh client uses the setup and the private
session to discover the permitted requests and versions.

From a checkout with the supported Node and dependencies, examples below use
`FILE_CLIENT=apps/augnes_apps/scripts/file-exchange.mjs` and `TASK` as the path
to the downloaded setup. Normal browser users do not need a checkout.

```sh
node "$FILE_CLIENT" tasks
node "$FILE_CLIENT" select "Autumn event plan" "$TASK"
node "$FILE_CLIENT" "$TASK" list
node "$FILE_CLIENT" "$TASK" request "Check the venue capacity" "행사 계획.md"
node "$FILE_CLIENT" "$TASK" get 2 "행사 계획.md" ./original.md
node "$FILE_CLIENT" "$TASK" return 2 "Updated table count" "Confirm the entrance layout" ./edited.md
node "$FILE_CLIENT" "$TASK" get 3 edited.md ./returned.md
```

The owner can use `tasks` and `select` to bind by exact task title instead of transferring a browser setup. For duplicate titles or a remembered note, use `search`, `inspect-match` and `select-match` as described above. The reviewer sees only the configured task. Use listed version numbers and filenames. Downloads create a new explicit path.
Sends keep an owner-only pending request beside the setup until confirmed.
The CLI checks the 500-character limit for the message and return next action
before keeping a pending request. If an older client kept text that the server
refuses, `check` identifies the invalid draft. Use `recover NEW_DIRECTORY` to
preserve the original text, request key, version and files before editing it.
Recovery does not send a request or return.
With a return's request key, `return-status REQUEST_KEY` locates the recorded
return in the current task without a local journal or edited file. The JS task
client exposes the same read as `lookupReturn(requestKey)`.
After a lost acknowledgement, `check` looks up the exact original journal.
To verify it from another authorized session, export a private reference beside
the original journal and give it to the original grant holder or the work owner:

```sh
node "$FILE_CLIENT" "$TASK" export-receipt ./original-check.json
node "$FILE_CLIENT" "$TASK" check-receipt ./original-check.json
```

The export works offline and accepts an optional pending key if several are
listed. The reference contains the original scope, grant, base, request key,
text fingerprint and selected file manifests. The original journal retains the
sendable bytes. The check reads the permitted work history and verifies each
matched file's stored byte count and SHA-256. A missing record, unavailable
file or mismatched receipt leaves the outcome unknown. After a grant expires,
the work owner can use their own setup to verify the same reference.

Use `retry` only when authorized to send the original journal again. It first
checks for the original receipt. It sends at most once per invocation, with
the original body and key, when the store confirms its key persists with the
work revision, the same base is current and the caller can still write. An
unknown key lifetime or unreadable history leaves the journal pending. For an
unrecorded request whose task moved on, `check` preserves the message and files.
Use `recover NEW_DIRECTORY` to save its request as `request.json` and its original
bytes under `files/`; this does not send anything. Review the current task before a
new send. In the browser, reopening restores the text and asks you to review the
latest requests and reselect the files. A permanently refused input remains available
in the pending directory.
Keep the original files while working and remove the refused pending file only
after checking the outcome and correcting the inputs.

The optional [private file-review adapter](../augnes_apps/README.md#private-web-file-review)
uses the same Web history and authentication. The separate Native handoff still
admits explicitly selected ordinary current-revision material. Downloading a
return or applying it locally is an explicit later action. Actual activation of
a reviewed Web release, authentication from another device and a live ChatGPT
file round trip are separately evidenced operations.

## Story & Worldbuilding — Increment A (#1455)

The existing private Web workspace now offers **Story & Worldbuilding** beside
**New work**. Original writing opens in the common editor and saves through the
existing revision-bound file writer. No selected context note is required for
each save. Ordinary work, its definition, selected notes, attachments and access
continue to use the same owners. Native and Web stores remain independent.

### Walkthrough

1. In the private workspace, choose **Story & Worldbuilding**, give the work a
   useful title, and write the manuscript or setting in **Original text**. Keep
   distinctions such as fictional fact, official announcement, character belief
   and undecided author intention in the prose. Review the change summary and
   press **Save**. This is a draft save, not canon adoption or publication.
2. Revise that text and Save again. Each saved revision keeps its original file
   bytes. **Presentation → Ordinary work** removes only the presentation file
   from the next selection; changing it back retains work identity and history.
3. Leave and reopen the workspace in a fresh session. Select the work by title.
   A story reopens its exact `manuscript.txt` through authenticated revision-bound
   reads. **Text file → Open text** also opens saved UTF-8 `.txt`, `.md` and
   `.markdown` files in ordinary work. **File name → Add writing** adds a new
   source file. This does not import host conversations or generate summaries.
4. If another tab saved first, keep the refused draft. **Review latest saved
   version** shows the current original and any other saved text that the
   draft would replace or leave out. Check all of them, including files you
   edited earlier. Opening another file or scene clears the previous choice.
   Review again before selecting a base. **Use reviewed version as save base**
   becomes available only after the saved context and any original text finish
   loading together. Choose that base, revise the draft if needed, then Save.
   No automatic merge or retry occurs. Unknown-save recovery retains the original
   request; use **Check save outcome** before another write.
5. Under **History, export and erasure**, download both **Readable history**
   (`authored-work.html`) and **Complete work** (`planning-work.json`). The former
   contains every revision and exact UTF-8 source versions, safely escaped;
   repeated file bytes appear once with links from each revision. The latter
   contains all original bytes, including binary attachments, for recovery.
6. Quiesce the original writer. In a separate empty replacement store configured
   by the existing operator with the same workspace/project/author identity and
   `RECONSTRUCTION_MODE=quiesced-empty-store`, use **Reconstruct an empty
   workspace** to choose the complete JSON and import. Reopen the recovered work
   by title in a fresh session. Foreign identity, malformed/incompatible exports,
   nonempty stores and transactional failure refuse; no partial recovery is
   accepted. This is replacement recovery, not cross-project transfer.

For a disposable local walkthrough, use the repository's Canonical Node and
installed dependencies, then `npm run web:dev`. Open the loopback entry printed
by the existing runner; it uses a synthetic owner and temporary D1 only. The
30-minute bounded runner cleans its store on exit: download before stopping.
A second invocation supplies a separate empty destination with the same fixture
identity. This development entry is not production authentication or hosted
acceptance. `npm run web:test` and `npm run web:test:browser` exercise the full
producer/recovery consumer paths with owned disposable resources.

The first-party v1 presentation is an ordinary file named
`augnes-story-worldbuilding.v1.json`, role `other`, with exact UTF-8 contents
`{"format":"augnes_story_worldbuilding.v1","primary_file":"manuscript.txt"}`.
The name and role together identify the presentation. A file with the same
name and a different role stays an ordinary attachment, even with identical
bytes. Choosing Story reports the name conflict and keeps that selection.
Returning to ordinary mode removes only the presentation marker.
Its byte-validated reader recognizes only this version. Unknown or malformed
presentation material is unavailable, never silently upgraded. `manuscript.txt`
is an ordinary `source` file, not accepted Core state. Detachment retains all
originals in earlier revisions. Older Web readers can download/recover these
unchanged v0.3 files but do not supply this authoring presentation.

A manuscript uses the ordinary budgets of 262,144 bytes per file and 8 selected
files totaling up to 524,288 bytes. Migration 0021 allows up to 1,024 distinct
historical bodies within 1,048,576 bytes and the complete-history budgets below. The marker uses one selected slot and one historical body. Each
changed manuscript body uses another history slot; ordinary definition/context
edits that keep the same bytes do not. Capacity exhaustion retains the draft and
refuses the whole save; removing a current file does not free historical bodies.
No silent clipping, selected-note expansion or automatic history deletion occurs.
UTF-8 decoding is strict; Unicode normalization is not applied. Unchanged imports
retain their original bytes (including BOM/newlines); edits to a uniformly CRLF
file retain CRLF. Text is displayed inertly, never rendered as HTML or executed.

The deterministic fixture in `scripts/story-worldbuilding-fixture.mjs` retains
four distinct narrative statements and Korean/combining Unicode paragraphs.
Tests distinguish actual producer/readback/recovery from fault-injected negative
controls. They establish this bounded product path, not LLM understanding,
creative superiority, unlimited manuscript storage, hosted adoption, B/C scene
adoption or an automatic Native/Web synchronization path.

## Scene continuity — Increment B (#1455)

The same original-text editor now supports optional scenes. Original files remain
accessible through **Text file → Open text**, and ordinary projects need no scene
metadata or proposals. A scene Save records prose and proposed changes only. A
separate, grouped author review can adopt selected consequential material in this
work's single fictional scope. It does not create empirical Evidence, native Core
accepted state, a Transition, publication, execution or synchronization authority.

### Scene walkthrough

1. Save the original manuscript/setting using A's editor. Under **Scene continuity**,
   choose **Next scene**, give it a title and viewpoint, and choose fictional event
   and reveal positions. These are independent nonnegative ordered numbers in the
   author's own sequence; they are not real dates or revision numbers. Select the
   complete saved source files needed for this scene and **Prepare scene context**.
2. The preparation reads authenticated persisted originals at the exact saved
   revision, applicable adopted material, separately marked undecided/rejected
   proposals, and the previous applicable draft. The displayed text and **Download
   scene context** contain identical product-generated bytes and source identities.
   The original files remain masters. No server model or invented summary is used.
3. Write in **Manuscript or setting — original text**, the same editor used by A.
   Optionally add consequential proposals. Their meaning can be an author fact,
   character knowledge/experience, character belief, public/narrator assertion or
   author intention. Save normally, revise and Save again. Prose is unrestricted
   by proposal wording; no proposal is required for an ordinary draft.
4. After saving, choose **Adopt**, **Leave undecided** or **Reject** for the proposals
   together, give the review reason, and **Review selected changes**. The preview
   shows the exact saved scene and choices. **Adopt reviewed choices** commits one
   atomic revision. Character beliefs need not agree with author facts. Adopting
   an intention records an author plan, not that its contemplated event occurred.
5. A reviewed scene remains readable. Choose **Next scene** to continue, or reopen
   an unreviewed scene to revise its draft. After leaving, a fresh browser/process
   opens the latest created scene and its persisted dispositions. Preparation for
   an earlier event/reveal excludes later adopted events; knowledge and beliefs
   are selected for the named viewpoint. Author facts are explicitly labelled as
   author knowledge, never automatically assigned to the character.
6. **Readable history** includes original scene drafts, proposals, dispositions,
   reasons and attribution in human-readable sections, plus the exact notebook
   contents. Download **Complete work**, quiesce the producer, and reconstruct that
   file into a separate configured empty replacement store using A's supported
   recovery. Open the recovered work and scenes through the same surface.

Changing preparation inputs, sources or the active scene invalidates pending
preparation; a late response cannot become the displayed or downloadable context.
Changing review choices, reason, draft or saved basis similarly discards an
unsubmitted preview. Prepare or review again explicitly. Once adoption is sent,
the review controls remain locked and the exact original request is retained for
**Check review outcome** or the existing explicit same-request retry.

The synthetic emperor fixture starts with A's exact Korean originals and prior
revision. At the scene boundary the author adopts that the emperor is alive, the
court's contrary announcement, Harin's belief in it, and Harin's receipt of an
unopened sealed message. Public return stays undecided; immediate revelation is
rejected. A successor at a later position can use the received message without
turning its unknown contents into Harin's knowledge. An earlier preparation keeps
applicable earlier facts/beliefs but excludes the receipt. This is explicit
synthetic authorship, not automatic natural-language contradiction resolution.

### Scene integrity, capacity and compatibility

One reserved ordinary file, `augnes-scenes.v1.json` (role `other`, format
`augnes_scene_notebook.v1`), holds the compact scene notebook. It uses existing
v0.3 file bodies, revision envelopes, preview seals, atomic D1 append and recovery;
there is no schema migration or second store. Each draft binds its exact source
revision and complete source file identities. Each review binds the current
revision, scene/proposals, fictional work scope, configured author, choices and
reason. The containing revision supplies actual save time and immutable lineage.
Generic file uploads, replacement or removal cannot manufacture adoption or erase
this history. Presentation detach/reattach retains the notebook and originals.

After a conflict, compare the saved scene and its origin with your draft.
Choosing the reviewed base keeps the saved notebook. Saving a definition
change alone sends no scene edit. An unsaved scene edit stays in the editor
and remains subject to the review lock. A branch cannot reuse an inherited
scene ID for a local draft. Both ticket preparation and the writer check
this before a revision or file body can be added.

The notebook uses one selected slot and
one distinct historical body per changed draft/review, rather than one note/file
per fact. It additionally admits at most 32 scenes and 16 consequential proposals
per scene (4,000 UTF-8 bytes per proposal); its whole file still must fit 262,144
bytes and the shared history of up to 1,024 bodies and 1,048,576 bytes after 0021. In practice that history budget
can be reached well before 32 scenes. Removing a current selection frees no history.
Preparation admits at most **16,384 UTF-8 bytes** of complete generated context;
oversize refuses explicitly, never clips. Select fewer complete sources or a
smaller work scope. Large originals still remain downloadable and recoverable.

Stale current heads, revised/removed source files, foreign scopes, unauthorized
requests and altered replays refuse. A changed source requires explicit draft
preparation/save before a new review. A committed review's duplicate request
returns that exact revision. A lost response retains the original request; use
**Check review outcome** (or the ordinary **Check save outcome**) before an explicit
same-request retry. Unknown is not proof of failure. Refused drafts and choices
stay in the tab; latest-version comparison never silently overwrites them. Already
reviewed scenes cannot be overwritten. C below adds an explicit attributed
reinterpretation path while retaining these earlier scenes and reviews.

Recovery validates every introduced notebook body, source/review binding and
allowed historical transition before the existing empty-store transaction.
Malformed/incompatible domain content cannot become partially imported state.
Imported authorship remains an attestation, not independently verified authority.
Older Web readers can preserve/download these v0.3 bytes but cannot supply B's
scene semantics; do not use an older writer to reinterpret the reserved notebook.
Unsupported versions remain unavailable. A's older exports continue to work.

Viewpoint filtering is a narrative aid for one owner, not confidentiality: that
owner/host can access full originals. Whole unstructured sources are explicitly
selected and not semantically time-filtered or silently summarized. Structured
proposal event/reveal positions drive selection. Author-supplied labels and choices
are assistance; correctness of stored structure alone does not establish creative
quality, model understanding, lower burden or superiority to a maintained Story
Bible. The candidate report separately records any bounded included-client use,
actual context delivery and saved output, intervention and unknown burden.

## Alternate continuation — Increment C (#1455)

This bounded flow supports a primary containing saved scenes and one direct
alternate in the same owner/project. Ordinary work and file-free planning branches
retain their existing behavior; ordinary files use the separate whole-file selection
path below. Nested story forks, shared worlds and automatic semantic merging remain unavailable.

1. Open the saved primary, inspect its original sources and reviewed scene, then
   choose **Continue another direction**. Give a reason, **Review starting material**,
   and **Save reviewed change**. The displayed saved revision is the fixed origin.
   Current file bytes are copied. Inherited scenes/reviews are read-only context,
   attributed to their original scope; creating the branch does not review them again.
2. In the alternate choose **Next scene** and write in the existing editor. Under a
   consequential proposal, open **Setting revision or required context**. Select
   the earlier decisions to reinterpret. For a retroactive reinterpretation use
   the same fictional event/reveal positions as those decisions. Save the draft,
   then use the existing grouped review with a reason and explicit dispositions.
   Prior prose and rejection/adoption remain historical. Normal Save adopts nothing.
3. Reopen the primary and choose **Compare a private branch**. The current heads,
   named origin, alternate local prose and reviewed proposals are shown. Select
   **Adopt this fictional change here**, **Leave undecided here** or **Reject here**
   per proposal, explain the selection, preview and save. Only adopted proposals
   from the source are eligible for target adoption. Alternate prose/manuscripts
   are not transferred. Existing target prose, selected notes and unrelated edits stay.
4. If either saved work changed, use **Refresh versions and compare again** and
   explicitly review again. Local edits, edit-then-revert, cancellation and work
   replacement discard unsubmitted results. Admission rereads both current heads
   after asynchronous comparison/preview; SQL checks both again at save. A sent
   request with an unknown result remains locked to its exact original identity:
   **Check change outcome** or an explicit **Retry same change** resolves it.
5. Reopen each scope freshly, choose **Next scene**, and prepare its persisted
   context. Superseded settings are labelled historical; current scoped knowledge,
   undecided intentions and rejected changes remain distinct. The previous draft
   and exact selected originals remain accessible. Save the resulting prose normally.
6. From the original work choose **Compare a private branch**, then **Export
   both story directions** beside the alternate. This download works even when
   more than 16 reviewed proposals prevent comparison. You can also export
   from a current comparison. Keep `story-directions.json` and both readable
   HTML copies. In an explicitly configured quiesced empty replacement store,
   use the existing reconstruction file picker. Reopen both works after
   restarting the disposable runtime/browser.

The synthetic example reinterprets the unopened letter at event 2 / reveal 1 in
an alternate, allowing Harin to open it and learn the emperor survived. The primary
keeps the unopened letter and its original rejection. A separate dawn-bell setting
is selected into primary; alternate revelation and prose are left unadopted there.
This is a retroactive author choice, not a later event silently inserted into history.

### Direction integrity, bounds and recovery

`augnes_scene_notebook.v2` uses the existing reserved notebook file and v0.3
revision envelope. It adds immutable inherited scenes, bounded `revises`/`requires`
proposal links (up to four each), and append-only target selections containing the
exact source units, dispositions, target basis, actor and reason. The source's
original review and the target's selection have distinct recorded attribution.
Reinterpretation links require earlier adopted/rejected decisions at matching
positions. Declared prerequisites and exact required original files must already
be present or travel with a selected proposal. Natural-language dependencies and
contradictions are not automatically detected. Leaving a unit undecided does not
revoke an earlier target adoption. Reviewed scenes still cannot be overwritten.

A fresh review can retain an exact, still-current adoption, including a setting
revision, without performing its earlier reinterpretation again. Content, original
review, source files and scope must match; prerequisites still apply. Retaining
that unit does not prevent adopting a new independent proposal alongside it.
Repeating the same source version, units, dispositions, reason and author is an
acknowledgement of the existing revision, with no new notebook or history entry.
Changed source versions or decisions remain new selections under the existing
contract. A superseded unit cannot be reactivated by selecting it again.

A branch keeps current original bytes locally, while historical source bytes and
review bases remain in the named primary chain. Complete preparation refuses if
that required history is unavailable. Erasing the source blocks preparation
and scene review that depend on it. The surviving work stays readable, and
you can still review and save independent returned-file decisions there.
Readable copies label inherited attribution and target decisions. The versioned
`web_planning_direction_export.v1` recovery file includes **both** full histories
and file bodies. The existing `/api/reconstruct-files` route validates all hashes,
domain transitions and required cross-work references before one atomic D1 batch.
A malformed second scope rolls back the first as well. Single-work recovery refuses
missing direction closure. Old A/B exports remain supported; B readers explicitly
refuse v2 notebook interpretation. No old row/hash is migrated or rewritten, and
no new database schema, authorization profile or Native state is introduced.

All existing byte, history, query and request limits remain. A notebook admits at
most 32 local scenes plus selection records, with at most 16 consequential units
per comparison. The entire two-work recovery request must fit the existing
3,000,000-byte route and combined 1,024-row / 1,400,000-byte history envelope budget.
Each work admits up to 8 selected files and, after 0021, up to 1,024 retained
contents within its own byte budget.
A normal draft/review creates one compact notebook version; capacity can be reached
well before the scene-count bound. Refusal preserves saved state and the current
draft, never clips history or raises limits. This supports the measured small
workflow, not unlimited long-form writing.

### Recovering a branch with an earlier scene ID collision

If a previous writer returned `invalid_scene_identity` and the branch no
longer opens, preserve the original database, its ledger and any unsaved
edits. Stop writes through the approved checkpoint procedure. The reader
still rejects a duplicate identity. Never edit an existing envelope, delete
the last row or change a fingerprint to make the branch open.

1. On an isolated copy, verify the workspace, project, both work IDs, exact
   heads and erasure state. Prefer a validated paired export from immediately
   before the failed save. Retain the complete checkpoint separately.
2. If only a checkpoint exists, a recovery operator can check the original
   revision chain and all file bodies with `readEnvelopes` and `readFileBodies`.
   For a single final revision that appended a local copy of an inherited ID,
   retain that entire revision and its additional files separately for review.
   Use `exportFiles` with the complete primary history and the branch through
   its last intact revision, each with its exact file membership. Validate
   the pair using `directionExport` and `validateDirectionExport`. Stop if
   any other damage, missing reference or unconfirmed head remains.
3. Restore the validated pair in an isolated, quiescent empty store. The
   importer uses `/api/reconstruct-files` for ordinary pairs and
   `/api/reconstruct-directions` for extended formats. Restart, reopen
   both works and compare all included revisions, file bytes and the
   paired export. The recovered branch excludes the failed save. Review
   its isolated changes with the owner before any deliberate re-entry.
   Keep any operational replacement a separate decision.

## Cumulative saved history (#1397)

The local implementation integrated through [#1404](https://github.com/hynk-studio/augnes/pull/1404)
removes the Web revision-32 lifetime constraint. Hosted adoption remains with #1372.
The same saved work can continue through ordinary edits and supported
incorporation. Revision identities are positive safe integers; envelopes,
request keys, predecessor fingerprints, provenance, judgments and file bodies
are unchanged. Saved work already has no expiry. The independent 24-hour save,
operation-ticket and CSRF seals remain unchanged, including read-only resolution
of an original request after its ticket expires. No credential, native grant,
execution, synchronization or automatic retry is added.

The existing primary SQL observation remains atomic. There is **no history
pagination**: the statement observes the erased-ID guard, ordered envelopes,
indexed identities, completeness counts/bytes and file metadata together. It
scans at most 1,025 envelope rows and 17 file metadata rows. A required summary
must agree with every returned row; missing, reordered, malformed, foreign or
oversized history refuses in full. Oversized data returns only its refusal
summary, never a valid-looking prefix. Validation visits each envelope once,
without recursive ancestry or repeated prefix reconstruction. Current Saved
context and complete export also recheck the exact head after dependent reads;
SQL append still owns both target/source head and erased-ID admission.

| Operation resource | Current bound |
| --- | --- |
| One complete history | 1,024 rows and 1,400,000 canonical UTF-8 envelope-array bytes |
| One authenticated request | 40 D1 statements, including authentication and each transactional batch statement |
| History validation across one request | 10,240 rows and 14,000,000 envelope bytes, permitting a ten-item page of maximum histories |
| Reconstruction chunk | At most 128 revisions or 200,000 canonical bytes; a single valid envelope fits below this byte bound |
| Reconstruction transaction | At most 16 revision chunks, an empty-store assertion, grant invalidation where applicable, one header insert per work and bounded multipart inserts |

These are finite operation budgets, not unlimited-history claims. A new revision
must keep the complete history within the read budget. Exhaustion reports
`history_read_budget_exceeded`, distinct from a competing-head conflict; no row
is compacted or discarded. Draft capacity v0.2 describes planning-material fit
and discloses complete-history budgets, rather than promising 32 storage slots
or reserving space. Actual history/file admission remains on Save. The existing
note, definition, relation, file, ten-item list and ingress limits are unchanged.

The 1,400,000-byte envelope budget leaves room in a 1,500,000-byte planning
request. For one ordinary work, 1 MiB of file data encoded separately across
up to 1,024 bodies uses at most 1,400,832 base64 bytes including padding.
The envelopes, data, digest descriptors and wrapper fit the 3,000,000-byte
file route. A pair must also fit its combined request limit. Each revision chunk is one bound
JSON array consumed with `json_each`, avoiding per-revision queries or a growing
SQL-parameter list. All chunks, the empty-store assertion (including erased
IDs) and bodies share one D1 transaction. No partial reconstruction is committed;
readback still validates the entire result. Authorization, atomic insertion and readback share the 40-statement budget.

These choices use the current primary [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
(50 queries on Free, 100 parameters, 2 MB string/row, 100 KB SQL, 30-second query
limit) and [D1 batch and primary-read contract](https://developers.cloudflare.com/d1/worker-api/d1-database/).
The code does not opt into read replicas. D1 preserves foreign keys during
[migrations](https://developers.cloudflare.com/d1/sql-api/foreign-keys/).
Local measurements are engineering checks, not hosted CPU, latency, throughput
or remaining-account-allowance qualification.

Forward migration `0003_cumulative_history.sql` requires schema 2 and copies
existing revision rows exactly into the replacement table with the positive
safe-integer constraint. It retains the primary/request uniqueness and workspace
foreign key, leaves owner mapping, file rows/quotas and erased IDs intact, and
writes schema 3 last. Use the existing transactional Drizzle/Sites or pinned
Wrangler migration owner with writers quiesced. Shipped migrations/snapshots
0000–0002 remain unchanged. The new binary refuses schema 2 and a schema-3 marker
without the new revision constraint; the schema-2 predecessor refuses schema 3
on every route. Envelope/export formats stay v0.1/v0.2/v0.3: historical exports
remain valid, while older export readers refuse chains beyond their old bound. A code-only rollback is incompatible even if a particular work
has fewer than 33 revisions. Preserve complete exports and provider recovery
material; roll forward with compatible code. Never reset the marker or truncate
history to simulate rollback. No live migration or rollout is commissioned.

Disposable real D1 checks retain old-writer v0.1/v0.2/v0.3 rows, bodies and
exports across both migration owners; reproduce revision-33 refusal before
upgrade; and continue through 33, restart, four-day clock advance and fresh
seals to 34. A separately labelled 260-row canonical fixture crosses three
reconstruction row chunks while its history remains one atomic read. Negative
controls cover lost observations, corruption, competing later-history heads,
resource exhaustion, later-chunk rollback and erase/copy boundaries. The owned
Chrome check uses ordinary editor saves, a fresh workerd process and fresh tab,
and the same private Saved context visible to authorized browser agents. It is
neither hosted/non-Mac acceptance nor actual live-agent adoption. Exact-head
Canonical evidence and cleanup remain attributed to their original candidates:
#1398's implementation was integrated through #1404, whose reported final run
qualified head `820249de35a27df5f25c99bdac9bde5873278724`. Prior failures remain
historical evidence. None of these results qualifies a later head or observes
the existing hosted store; see the dated records below.

## Revision-bound private files (#1372)

Implemented in merged [#1377](https://github.com/hynk-studio/augnes/pull/1377):
choose files in the ordinary editor, review
names, roles and sizes, then Save. Selection alone performs no upload. Saved
context exposes authenticated **Download** controls with exact revision, byte
count and SHA-256 identity. The browser checks returned size/hash before creating
an inert download; HTML/SVG, code and archives are never rendered, executed,
followed or expanded by Augnes. Files and filenames remain untrusted. A download
is byte delivery, not correctness, user consent to execute, or agent consumption.

Retained files appear in the next selection without fetching their bodies. An
addition/replacement/removal is explicit; replacing a filename requires removing
its previous selection and choosing the new bytes. Earlier revisions retain
the original selection and bodies. Removing from the next selection does not
free history capacity. A stale-base refusal retains the draft. If a retained
file is absent from a newly reviewed base, explicitly download/reselect its
original bytes or revise the selection; the server never substitutes the latest
file. Ordinary timeout/unknown-outcome recovery retains the exact pending file
payload in this tab, with explicit outcome read or identical retry. Closing the
tab can lose unsaved bytes; access loss clears them. There is no browser backup.

Keep necessary qualifications, dependencies and source attribution in selected
context. File handling does not infer file-to-note dependencies. Ordinary files
now support the direct branch and selective incorporation path below. The C
scene-direction flow continues to own reserved notebook inheritance and fictional
adoption; generic file choices cannot bypass it. File-free behavior is unchanged.

### Download a saved file

For the current revision, reopen the work in its private project, choose **Saved
context**, then **Download** beside the file. For an earlier revision, the
[authenticated task client](#connect-a-local-or-hosted-assistant) can list its
ordinary file selection and write one original to a new path. For example, if
revision 2 lists `report.pdf`, use:

```sh
node "$FILE_CLIENT" "$TASK" history
node "$FILE_CLIENT" "$TASK" list-saved 2
node "$FILE_CLIENT" "$TASK" get-saved 2 report.pdf ./report-rev2.pdf
```

The list includes names, roles, byte counts and SHA-256 digests. The download
checks the bytes against that revision and returns its work ID, revision
fingerprint and file metadata. The output path must be new. Use
`history 2` to read the selected notes and conditions for that revision. When
carrying the file into another project, open that project explicitly and select
the downloaded file and any source, attribution or use conditions you may carry.
If the file came from an earlier contribution and your requirements have
changed, [reopen its use decision](#reconsider-an-existing-returned-file-use-1593)
to compare the earlier basis with the evidence for your next action.
For a file shared through a participant request, use the existing scoped
[`list` and `get` commands](#participant-cli-and-agent-connection).

### Ordinary file branches and deliberate replacement (#1517)

1. Save an ordinary work with its selected notes and files. No note is required
   merely to carry a file. Choose **Continue another direction**, give the reason,
   **Review starting material**, and **Save reviewed change**. The independent
   alternate owns exact copies of the current selection, with the original work,
   revision, fingerprint and full file identities. It does not copy the original's
   full history, access credentials or execution authority. This path supports a
   direct alternate, not nested file branches.
2. Edit the alternative with the normal file picker or **Text file → Open text**,
   and Save. Return to the original and **Compare a private branch**. Target notes
   and files are kept by default. Explicitly retain or deselect each, and choose
   the branch notes and whole files to use. Partial use and non-use are valid.
3. For a same-name file with different content or role, deliberately uncheck the
   target version and select the branch version. Keeping both conflicting versions
   refuses the preview with a correction message. Equal bytes under different names
   or roles remain distinct selections; storage deduplicates only their bodies.
4. **Review selective incorporation** shows the complete result, file identities,
   copy attribution, additions and deselections before one **Save reviewed change**.
   Earlier bytes and revisions stay in each owning work. Whole-file transfer does
   not merge file meaning or infer dependencies on notes. Represented required-note
   context and existing disposition qualifications still apply.
5. Changed choices invalidate the preview. Either saved head changing or being
   erased refuses the actual Save. A correctable refusal retains the choices for
   explicit correction and a fresh preview. For an unknown response, **Check change
   outcome** resolves the original exact request; **Retry same change** preserves
   its identity. Access loss continues to clear private tab state.
6. Reopen **Saved context** and download the exact files. **Complete work** and
   **Readable history** retain all this work's revisions and bytes. Reconstruct the
   complete JSON through the existing file picker in an explicitly configured,
   empty disposable replacement store. Original and alternate are independently
   complete exports. A missing origin is labelled unavailable, never reconstructed
   as a hidden snapshot or treated as permission to read another work.

Ordinary file-copy attribution uses `web_planning_revision.v0.4` and
`web_planning_export.v0.4`, compatibility `web-planning/4`. The closed `relations`
adds ordered `file_materials` (full descriptor, authored/inherited/incorporated,
and exact source revision or null for authored material). A comparison review
adds `file_selection` with the exact retained target and selected source entries.
These fields participate in the existing relation-byte budget and request/revision
fingerprints. Normal edits retain attribution for unchanged identities and mark
new identities authored. Once introduced, this envelope cannot downgrade, even
when the current file selection becomes empty.

There is **no schema migration**: existing schema-3 revision envelopes and scoped
file BLOBs are sufficient. Legacy v0.1/v0.2/v0.3 rows, exports and fingerprints
remain unchanged. Old binaries explicitly refuse v0.4 work and recovery; code
rollback does not make newer work readable by an older writer. Preserve complete
exports and use a compatible reader/writer to roll forward. No marker reset,
production migration, deployment or installed adoption is part of this change.

The existing authenticated, signed-preview and atomic append owners bind both
reviewed heads through Save. Actual source and retained-target bytes are verified
before file-copy admission. Invalid choices, unavailable/corrupt bytes and any
existing file/history/request budget refuse without partial revisions or orphaned
bodies. Already saved copies survive origin erasure; erasing an owning work removes
all of its own revisions and bodies. Branching never compacts the original history.

The registered Web focused and Browser owners exercise the pinned-main intentional
refusal, normal zero-note/file and note/file flows, explicit same-name replacement,
full identity and budget controls, post-read head/erasure races, exact request
resolution, legacy code upgrade/refusal/roll-forward, actual downloads and independent
empty-store recovery. These are synthetic local correctness checks, not hosted
authentication, independent consumer use, semantic understanding or comparative
usefulness evidence.

| Quantity | Limit and accounting |
| --- | --- |
| File body | 262,144 actual bytes; zero bytes allowed; exact SHA-256 |
| Current selection | 8 unique names; sum of selected sizes ≤ 524,288 bytes, including duplicate-content selections |
| Work history | 1,024 distinct contents after 0021 (16 before it), totaling up to 1,048,576 bytes within this work |
| Name / role | 160 UTF-8 name bytes; Unicode preserved, no path separators, controls, bidi overrides or malformed Unicode; report/source/results/other |
| Ordinary JSON request | Existing 1,500,000-byte streaming cap, including base64 uploads; old routes are not enlarged |
| File-export reconstruction | Only `POST /api/reconstruct-files`: 3,000,000-byte streaming cap for v0.3/v0.4 work exports or the bounded C pair |
| Planning material | Existing note, definition, relation and list-page limits remain; complete-history operation budgets are specified above |

### Repeated edits and recovery

Migration `0021_retained_file_inventory.sql` adds a covering index and replaces
the quota trigger without rewriting the saved work or its files. Apply it
through the existing migration owner with writers paused and a verified backup.
The worker reads the installed trigger when establishing access. Before migration
the 16-content limit still applies. Once a work passes 16 contents, use this
worker or a compatible successor for reads, writes and restoration. Older
readers reject that history. Keep its complete export and roll forward.

For example, editing the same small report 17 times can now keep all 17
versions on the same work. Reusing a digest costs no additional history
bytes. A full replacement of a four-file, 69,216-byte bundle still adds
69,216 bytes if every body is new. The earliest applicable limit governs
the next save. The 1,024-content budget allows one new body per revision
through the row window, provided the byte budgets also fit.

**Draft capacity** shows saved usage, limits and remaining capacity. The API
reports revision count in `history.rows` and canonical UTF-8 bytes for the entire
revision array in `history.envelope_bytes`, including two bytes for an empty array.
Both reuse the verified history read. Distinct file contents and bytes have their
own totals in `history.file_contents` and `history.file_bytes`. Exchange history
uses the applicable exchange byte budget. The planning fit covers notes, work
definition and relationships. Save checks the proposed changes against all limits.

The editor shows recovery options when there is at most one revision row left,
when 5% or less of the revision byte budget remains, or when a file history limit
is reached. Keep unsaved edits separately. **Download saved work** includes
the saved revisions and retained files.
Open the saved version in a new tab to review the latest selection without losing
edits in this one. On an ordinary original, **Continue another direction** can
start a separate work from that selection, subject to the usual admission checks.
History and outstanding requests stay with the original. Linked stories require
**Export both story directions** from the original work.

`files.ts` owns closed file descriptors and strict base64 decoding. v0.3 adds an
ordered `files` manifest to the fingerprinted Web revision/request. The body
itself is a scoped `web_planning_file` D1 BLOB keyed by work and digest. A
conditional revision INSERT and bounded body INSERT execute in one D1 batch;
a failed head gate cannot orphan uploads. Transaction-local quota triggers
settle concurrent history admission. Replays neither duplicate membership nor
charge twice. Normal work/list/context reads validate descriptors and bounded
body metadata, without loading file bodies. Downloads additionally bind the
historical revision/fingerprint/index and verify actual bytes. No identity is an
access capability; normal owner/origin gates apply and responses are private,
no-store, nosniff, attachment/octet-stream with safe UTF-8 names.

[Current D1 limits](https://developers.cloudflare.com/d1/platform/limits/) allow
2,000,000 bytes per row/value and 100 bound parameters per statement.
Ordinary BLOBs remain unchanged. Each large body slice is at most 262,144
base64 characters. Batches use at most 59 parameters per statement. To restore
more than 16 bodies, one header statement binds a JSON index of lengths and
offsets plus packs of whole inline files up to 1 MiB each. SQLite extracts each
BLOB before insertion. Empty bodies retain zero bytes and multipart data stays
in its separate table. No packed representation persists.
Legacy file reconstruction retains its 3,000,000-byte route. Complete extended
work exports use `web_planning_export.v0.6` / `web-planning/6` when an
exchange exceeds the old per-selection limits or the work exceeds the old byte
budget. Individual extended exchange envelopes use v0.6; earlier versions
keep their seals. The complete export packages all bytes, once per digest.
The private import control chooses the bounded quiesced replacement route:
13,000,000 bytes for one extended work; 25,000,000 for an extended direction
pair (still subject to the existing combined history and query budgets).
Readable HTML identifies large originals and does not inline or claim to have
inspected their text. Older readers and Native do not import v0.6. Schema 4
requires the matching Worker; do not roll back a migrated store with an old
binary. These are finite local integration bounds, not hosted load measurements.

`web_planning_export.v0.3` / `web-planning/3` carries all original revisions and
one byte-bearing base64 entry per distinct digest referenced anywhere in history.
Its checksum covers the entire package. Reconstruction validates exact membership,
sizes, digests, scope, predecessor chain and version before atomic insertion into
an explicitly enabled, quiesced empty replacement store. Missing, extra,
duplicate, truncated or corrupt bodies refuse; insertion faults roll back both
history and bodies. It never reconstructs a borrowed origin or establishes
independent authorship. Erasure atomically deletes every owned revision and body
and leaves the content-free tombstone. Delayed saves cannot resurrect it; private
exports, independent copies and provider backups remain outside that deletion.

Historically, additive migration `0002_revision_files.sql` created the file
table/quotas and replaced the schema marker with version 2. Current code requires
schema 3 through the subsequent `0003_cumulative_history.sql`, including its
`web_planning_revision_positive` constraint; 0002 alone is insufficient.
The shipped 0000/0001 SQL and v0.1/v0.2 envelopes, fingerprints and artifact-free
exports remain byte-identical.
Empty file selection on legacy work does not promote its format; once v0.3 is
used, later revisions cannot downgrade. Saving v0.3 requires an explicit file
selection, so old request shapes cannot silently remove files. The schema-1
predecessor refuses schema 2/3, and the schema-2 predecessor refuses schema 3,
including lists, saves, exports and erasure. Current code refuses schema 1/2
with `incompatible_schema` / HTTP 503. A code-only downgrade cannot recover an
upgraded database. Quiesce old writers, preserve complete
exports/provider recovery material and review migration/roll-forward together;
never erase files or reset the marker to simulate rollback. No live migration
or deployment is performed by #1372 development.

The real local Worker/D1 and browser owners use synthetic report (13,634 bytes),
source (12,601), results (39,801) and checks (3,180). A fresh browser tab downloads
them through Saved context; a bounded child executes only the downloaded
synthetic source/results, returning n=1,000, sum=499,500, mean=499.5. Its output
is selected and saved as revision 2, then reopened and exported with revision 1
unchanged. This is same-Mac engineering feasibility with local Access simulation,
not a non-Mac agent, hosted acceptance, blinded successor or general usefulness
claim. The checks record editing actions, deliberately refused selection and
injected response-loss recovery. The earlier Companion prerequisite and
Draft/HOLD were historical: #1377's integrated candidate
`51f37663ee711e292875734e7e9acef321fbd4d3` completed its reported 16-phase
Canonical run and receipt validation on 2026-10-01, before merge. That evidence
does not transfer to this documentation head or establish schema-3 hosted
adoption. #1372 remains open for the separately authorized existing-target
transition and actual hosted successor use described below.

## After an accumulated-history refusal (#1439)

`history_read_budget_exceeded` on Save means the proposed complete revision
array would exceed its row or canonical-byte budget. The preceding saved work
remains intact. Read Saved context, complete History and Export independently;
keep the unsaved draft separately. A successful ticket or Draft capacity check
does not reserve a revision. A fresh ticket, refreshed credentials, or export
reconstruction does not free history capacity.

For `file_history_count_exceeded` or `file_history_bytes_exceeded`, earlier
revisions retain their bodies. Reusing an existing content digest does not consume
another historical body; deselecting it does not release its historical charge.
Planning revisions or reuse can still fit while adding a new distinct body cannot.
Complete Export includes every retained body, and historical Download binds its
original revision, size and digest. Verify the actual post-refusal export before
treating it as preservation material.

Reconstruction into an explicitly enabled empty replacement store preserves the
exported revisions, request identities, predecessor hashes, selected material,
relations and bodies. It retains the exhausted budget and imported-attestation
status. It does not restore a referenced work absent from that export, external
files not retained by this work, access credentials or execution authority.

For ordinary work, explicit **Continue another direction** can create a separately
owned direct alternate from the current definition and selected notes/files, with
exact attribution. It does not copy or compact the original work's full history;
retain the original and its export. The scene-direction contract separately owns
creative inheritance and adoption. Do not drop required material merely to fit.
When an operation requires an exhausted history/body budget, retain the material:
there is no preserving capacity-release path for that same owning work.

These are current support boundaries, not a new runtime contract. Native project
and direction history use [different owners and recovery limits](../../docs/DATABASE_ACCESS_LIFECYCLE.md#accumulated-native-history-refusal-and-preservation-1439).

## Draft capacity and deliberate revision

**Success criteria** requires 1–12 distinct, nonblank entries; **Non-goals** is
optional (0–12). Both fields explain the 500-codepoint per-entry limit and the
existing trim, blank-line removal, deduplication and sorting on Save. Empty
criteria retain native browser validation. A server-refused criteria definition
also shows an associated field error and focuses that field after a deliberate
Save; raw draft input and selected context remain intact. Editing criteria or
loading another work clears the prior field error. Background capacity checks
do not move focus. Correction still saves through the existing server authority.

[#1369](https://github.com/hynk-studio/augnes/issues/1369) adds a read-only
**Draft capacity** check to the ordinary editor. Edits invalidate old feedback
immediately. Checks wait 500 ms after input, allow one request in flight, and
coalesce subsequent changes. **Check current draft** also retries an unavailable
read. A response must match the current draft, work, saved binding and check ID;
invalid, failed, delayed or stale-head responses cannot show a successful fit.

The check shares admission's normalization, deduplication, canonical serialization
and UTF-8 accounting. It separates whole-note count, raw note codepoints, attribution
length (UTF-16 units), stored source bytes, definition bytes, relationship bytes
and saved-history capacity. A missing/invalid component has an unavailable size,
not an estimate. Per-note costs and the text/metadata split explain why a short
addition can overflow. Source-byte totals count identical notes once and include
array framing; per-note sizes exclude that shared framing. Stored text bytes
include JSON escapes; metadata includes attribution, provenance, identities,
currentness descriptions and structural framing.

An over-budget draft remains editable. The revision guide explains editing a
current note, preserving attribution and necessary context, and reviewing Required
context. Dependency labels follow text edits. Reading the draft is pure; an
explicit edit of a saved note retains the existing derived-interpretation and
adaptation-link behavior, now explained in Review changes. Earlier revisions
retain originals. No content is automatically shortened, removed or summarized.

`POST /api/capacity` and `POST /api/work/:id/capacity` use the normal private
identity, scope, origin and CSRF gates. Existing-work checks validate history and
recheck its head. They return quantities and bounded validation codes, not saved
revisions or tickets. One check validates the complete history within the operation budgets above and
performs a current-head query; there is no cache or write. This adds bounded
read/validation cost. It is not a hosted CPU/latency qualification. Final Save
still owns authorization, currentness, replay, admission and persistence. “Fits
storage limits” does not promise a write or bypass the separate 1,500,000-byte
request limit. The existing unknown-save-outcome recovery remains authoritative.

### Capacity decision and synthetic acceptance

The limit remains 12,000 source bytes, with eight whole notes and 2,000 raw
codepoints per note. The count and text bounds are independent ceilings, not a
promise that all eight maximum-length notes fit. Four notes in the synthetic
queue-study fixture use 11,947 bytes: 5,713 text and 6,234 metadata. A new
210-character result adds 1,769 bytes, reaching 13,716. Replacing redundant
detail in the existing result note yields 10,954 bytes: 4,702 text and 6,252
metadata, plus 1,045 separate relationship bytes. The question, assumptions,
oracle limitation, competing explanations, uncertainty and next judgment remain;
the result retains all three required source links and an exact adaptation link.

The browser example inspects the excess before Save, removes the attempted new
note, then edits the existing result note. These are two recovery edits and zero
unsuccessful save attempts. It saves revision 2, reopens Saved context, downloads
the actual complete export, validates it and compares revision 1 exactly. Separate
API checks deliberately attempt one refused save preparation and prove the prior
export remains unchanged. Fault tests also exercise malformed/503/late capacity
responses, stale heads, Unicode, metadata-heavy notes, missing dependencies,
separate relation/definition/request limits, full history and unchanged-save
acknowledgement. This is one constructed example with known redundant detail,
not evidence of general usability, less human labor or time savings. It is not a
rerun of #1366's analysis or a modification of its hosted research work.

This evidence supports feedback plus deliberate revision for this bounded slice;
it does not establish 12,000 as the correct long-term bound. A 16,000-byte Web
allowance would add at most 128,000 source bytes over 32 revisions. It remains a
plausible policy follow-up if necessary, irreducible context repeatedly cannot
fit. Current readers revalidate every saved revision and complete export through
admission, so raising the ceiling also affects history reads, reconstruction and
rollback to older readers (which refuse larger selections). Merely changing a
counter or stripping repeated provenance would not address those obligations.

The native 32,000-byte allowance is separate: its selected-entry owners, runtime
admission, reviewed-outcome reader and retained lookup scan bounds were updated
together; older 12,000-byte readers still refuse those larger native records.
The capacity change kept the note representation, fingerprints and formats;
the file extension is versioned separately above.
`capacityEnvelopeEstimates` in the synthetic fixture sizes a 32-revision export
request using component ceilings: about 1.175 MB at 12,000 source bytes,
1.303 MB at 16,000, and 1.815 MB at 32,000, against the existing 1.5 MB request
cap. These are conservative bounds, not proof that all maxima co-occur; the
32,000 allowance cannot simply be copied with a worst-case envelope guarantee.
That capacity change did not alter schema, storage, transport, import or deployment policy; #1372's separate file extension is specified above.

Reproduce with `npm run web:test` and `npm run web:test:browser`. Fixtures and
printed measurements are synthetic. Development exposed and corrected a test
wrapper prefix error, a handler type error, trailing-whitespace and unbalanced
fixture construction, a relation fixture that first hit the source ceiling,
and a browser test that clicked recovery before an asynchronous save settled.
These are development/assistance costs, distinct from the acceptance example;
failed local logs remain review evidence, not committed artifacts. That implementation and its separate hosted rollout were subsequently reviewed in #1369/#1371; their scope and limits are recorded above.

## Run and build

From the repository root with the supported Node toolchain and `npm ci` dependencies:

```sh
npm --prefix apps/web_planning ci --no-audit --no-fund
npm run web:dev
npm run web:build
npm run web:typecheck
npm run web:test
npm run web:test:browser
```

The prepared Linux checkout and registered verification profiles use
[the Canonical toolchain](../../.github/LOCAL_CANONICAL_VERIFICATION.md#node-and-platform-policy).
A Web PR can finish with Linux evidence covering its
affected Worker, D1 and browser behavior. Use the actual hosted service for
claims about AuthKit email delivery, live sessions or production bindings.
[Choosing the verification environment](../../.github/LOCAL_CANONICAL_VERIFICATION.md#choosing-the-verification-environment)

[package.json](package.json) records supported Node and npm versions.
Keep the three Miniflare consumers on a shared sharp release compatible with
the root Next.js installation so a combined process loads one libvips version.
The Web package also scopes security overrides to Miniflare's Undici,
affected ws 8 releases and two older esbuild consumers. When a parent updates,
remove overrides it no longer needs and check the resolved nested versions,
installation approvals and the worker build.

`web:dev` prints a loopback `/_local/login` URL. Enter the **synthetic workspace**,
create work, add attributed notes, Save, and reopen **Saved context**. From a
saved work, **Continue another direction** previews its exact starting material.
Revise that independent branch, return to the parent, **Compare a private
branch**, choose whole units and dispositions, review and save, then reopen
**Saved context**. This is a
25-minute disposable session, wrapped by the existing bounded child/resource
owners. Its D1 files are deleted at cleanup. It is not a daily-use local database.
Only synthetic data belongs here. The automated browser check clears browser
storage, restarts workerd against the same disposable D1 directory, then reopens.

`web:build` runs the official Sites and Cloudflare Vite plugins with the Site
project rooted at `apps/web_planning`. Its artifact root is
`apps/web_planning/dist`, containing:

```text
server/index.js
server/wrangler.json
server/.vite/manifest.json
.openai/hosting.json
.openai/drizzle/*.sql                 # shipped migrations in journal order
.openai/drizzle/meta/_journal.json
.openai/drizzle/meta/*_snapshot.json   # one snapshot for each journal entry
```

The deployment entry is `src/worker.ts`, an ESM Worker `fetch(request, env)`.
HTML, CSS and client JavaScript are served by that same authenticated Worker;
there is no client build, dummy asset, public asset server or Next/Companion
process. Cloudflare removes the unused assets binding. `server/wrangler.json`
is its generated deployment configuration; the old repository-defined
`artifact.json` is no longer produced or treated as a Sites input.
The build rejects native runtime/test-ingress imports and local environment
files. Output contains no Site ID, credentials or preloaded user data. The D1
ID `00000000-0000-4000-8000-000000000000` is the official starter's **local
placeholder**, not a provisioned ID. Sites owns the eventual `DB` binding.

Miniflare **4.20260730.0**, locked in this app's development package, supplies
Cloudflare's workerd/D1 local runtime. esbuild remains the local synthetic-ingress
bundler; TypeScript and Chrome/CDP ownership are reused. The locked Sites/Vite
build and Drizzle tools below are development dependencies in the same isolated
app package. Its dependency graph is isolated from the root and existing Apps
graphs; historical package fixtures retain their exact original inputs.
Executing the complete Full workload installs all three locked trees and
records the web lock in its receipt. A scoped Mac run prepares the trees its
selected checks use. Local loading refuses a fallback to root/global Miniflare.
The new runtime's locked transitive dependencies include
sharp, workerd and their platform packages. No remote bindings, deploy commands
or provider credentials are used by these entry points.

Development-only Saved-context checkpoint and external assessment-save commands
are documented in [the continuation helper](../../scripts/web-planning-continuation.md).
They use disposable synthetic fixtures and do not attest to model reasoning.

## Direct Cloudflare adapter (#1356)

The direct entry `src/cloudflare-worker.ts` shares the existing handler, UI,
store and envelope. It requires Cloudflare's platform `ctx.access`, an exact
64-hex `ACCESS_AUDIENCE`, and a verified `getIdentity().email`. The handler then
enforces the default `OWNER_EMAIL` boundary, or the explicitly enabled
project-admission/ownership and separately scoped W1 grant boundaries.
Missing context, audience mismatch or identity failure refuses before D1 access.
No request header, Sites mode, fixture cookie or JWT fallback authenticates this
entry. Only the configured owner at its ordinary entry can initialize the
reserved legacy mapping in an empty migrated scope; existing mappings and
nonempty unmapped scopes cannot rebind. New project mappings use the explicit
admitted-principal creation operation, not first-visitor bootstrap.

The app pins **Wrangler 4.126.0**, whose locked runtime is **Miniflare
5.20260825.0-alpha / workerd 1.20260825.1**. Its published local Access
simulation is exercised through the same Miniflare conversion API Wrangler
uses. The older Sites/Vite and local-fixture pins remain separate. Wrangler
4.92.0 under the Sites plugin is not the direct CLI. See the
[platform identity and local simulation contract](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).
Cloudflare does not propagate this context through its Static Assets router or
Service Bindings; the direct artifact uses neither.

```sh
npm run web:build:cloudflare
```

The existing esbuild owner emits `apps/web_planning/dist-cloudflare/worker.js`,
`wrangler.json`, and every shipped `drizzle/*.sql` file under `migrations/`
(currently 0000 through 0030). The artifact's complete migration inventory is not
an instruction to replay applied migrations or activate optional features.
It rejects local environment files, native/test imports and bound production
configuration. The artifact has no development identity, real account/database
IDs, secrets, asset router or preview URL. Builds replace this generated folder;
keep deployment configuration in a separate private operator directory.
`wrangler.cloudflare.json` is an unbound template, not a usable cloud target.

Direct D1 initialization and upgrades belong to pinned **Wrangler D1 migrations**,
using the unchanged shipped SQL and its `d1_migrations` ledger. The existing
Sites path still owns its Drizzle journal. Do not mix those migration ledgers
on one database. The D1 owner invokes the actual pinned CLI with `--local` in an
isolated temporary HOME, then runs the built entry against that same local D1.

Sign out clears the tab immediately and visits `/cdn-cgi/access/logout`.
Cloudflare's [logout and AJAX contract](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/)
revokes the user's sessions across Access applications; previously issued
tokens may remain accepted for 20–30 seconds. This is not per-application logout.
The client sends the documented AJAX header. Access denial (401/403), login
redirects and unmarked successes clear private drafts and bindings and block
further requests until reload or sign-in. A marked project POST refusal with
`403 csrf_required` triggers a fresh authenticated read of the project page.
The editor checks the owner, origin, workspace, project and author against the
original page before refreshing the token. A different identity clears the view.
Only a capacity check for the same draft can repeat once automatically. Review
the retained edits before submitting again. Ordinary transport/503
failures still preserve drafts and original uncertain requests. A response
marker distinguishes product data from a login page; it is not authentication.

### Repeatable post-merge deployment

These are post-review operator responsibilities, not deployment authority from
this documentation. #1356 established the existing protected target and #1364 /
#1371 exercised later-source updates. Resolve the exact private target/configuration
from those retained records; do not create resources or repeat initial setup.

1. **Bind the later approval.** Record the exact approved commit/tree, locked
   inputs, direct Worker artifact hash and compatible reader/writer/recovery
   versions. Current main and a historical receipt are not deployment approval.
   Current ordinary readers accept schema 4, 5, 6 or 7 and require file-part storage
   and the positive revision constraint. Admitted project entry requires schema
   5, 6 or 7. Scoped succession requires 6 or 7. Public requests additionally require
   0009's table and explicit activation. Application intake requires 0010 and
   its own activation settings. The public requester beta requires 0013 and its
   [enrollment and invitation settings](#capped-browser-beta). Direct citation lookup
   requires the reassessment evidence index added in 0014. The optional public
   project directory requires 0015. Open calls without a named participant
   require 0016. Readers must also support every retained envelope/file/story
   format and complete history within current budgets:
   contribution records require v0.11 support even on a schema-6 store.
   Accepting a marker alone does not prove compatibility. Retain the preceding
   artifact and its actual compatibility limits privately.
2. **Bind the existing target and build separately.** Reconcile the retained
   account, Worker, active deployment/version and traffic, D1 binding/identity,
   Access application/audience/policy, protected origin and preview restrictions.
   Retain `OWNER_EMAIL`, `REQUEST_SECRET`, `WORKSPACE_ID`, `PROJECT_ID` and
   `AUTHOR_REF` through their existing private configuration owner; do not print
   secrets or replace that configuration with the unbound template. The local
   `npm run web:build:cloudflare` build needs installed locked dependencies, not
   a Cloudflare session. Record inputs, artifact and shipped SQL hashes; verify
   the retained private configuration resolves those exact artifacts. Remote
   operations separately use the established Wrangler 4.126.0 and CLI-managed
   Keychain session (`CLOUDFLARE_AUTH_USE_KEYRING=true`). An unavailable session
   is a separate access input, not a failed local build or authority to log in,
   refresh credentials, rotate secrets or change configuration during preparation.
3. **Select the migration path from actual state.** Read the schema, table SQL
   and established ledger using the bounded observations below. Current
   `src/access.ts` requires exactly one supported marker row, the revision
   constraint and file-part table; feature-specific tables/indexes must also match
   the chosen configuration. Use the matrix below and compare the actual ordered
   ledger/table definitions with the exact artifact's SQL. Schema 3 needs 0004
   before the current reader can serve it; project entry and succession need the
   later path through 0007 and 0008. Review only genuinely pending files in order,
   through the final filename in the approved migration directory. Do not
   replay initialization, rewrite ledger rows, reset markers or mix direct
   Wrangler and Sites Drizzle histories. A retained observation is historical;
   unavailable live access leaves the current pending set unconfirmed.
4. **Quiesce and preserve before incompatible effects.** The existing operator
   must specify and confirm the separately approved method of stopping all
   browser/agent writers for the migration and code-switch window, settle
   in-flight/unknown saves through their existing outcome readers, and preserve
   unsaved drafts privately. Closing one tab or relying on schema refusal is not
   evidence of quiescence. With the currently compatible reader, inventory every
   saved work/current binding and retain validated complete exports and hashes;
   include required paired story-direction exports. Reuse a retained export only
   when its exact binding still matches. Record the provider recovery checkpoint,
   covered database/ledger/mapping/erasure state, retention window and supported
   restore owner. Missing export access or recovery coverage stops the transition
   for diagnosis; do not deploy a new reader just to probe an incompatible store.
5. **Apply the approved pending migrations and code within that window.** For
   this direct target, the existing pinned CLI's
   `d1 migrations apply DB --remote --config "$AUGNES_WEB_PRIVATE_CONFIG"`
   is the mutation owner, only after separate approval and verification that its
   resolved migration directory/ledger has exactly the reviewed pending set.
   The variable denotes the retained private configuration, never the generated
   placeholder. For a coherent schema-3 ledger through 0003, the current
   artifact's pending set runs from 0004 through 0030. Migration 0004 advances to schema 4;
   0005 adds the return-destination index; 0006 adds participant grants; 0007
   preserves the legacy mapping while advancing to schema 5; 0008 adds succession
   and advances to schema 6. Migrations 0009 and 0010 add publication and
   private application records at the same marker. Migrations 0011 and 0012
   add received-work discovery and read-only succession. Migration 0013 adds the
   beta author/project binding, project quotas and recipient file-request index.
   Migration 0014 indexes exact returned-file references in saved reassessments.
   Migration 0015 adds an empty table for owner-selected directory entries.
   Migration 0016 permits a publication with no prior recipient grant, preserving
   existing publication IDs, intake history and application decisions. Migration
   0017 adds the owner-interest flag to offers. Existing rows default to zero.
   Migrations 0018–0020 add return publication, the second beta project and
   MCP connection state. Migration 0021 updates the file inventory and quota.
   Migration 0022 builds the beta portfolio and meters from the actual stored
   assignment and creation history, replaces legacy quota triggers and sets
   marker 7. Retain the prior recovery point. The previous schema-6 Worker
   cannot serve the updated database.
   Migration 0023 keeps marker 7 and creates one internal participant per
   existing workspace and registered applicant. It sets `agent_participant_id`
   on matching agent offers and leaves it null on email applications. Compare
   all earlier fields by digest. Preserve the new mapping with the application rows
   for every subsequent [restore](../../docs/WEB_BETA_LIFECYCLE.md#backup-and-recovery).
   Migration 0024 keeps marker 7 and adds an empty call day and zero calls
   to existing connections. Compare the old fields on every row and include
   the counters in later backups. The selected offer pilot still needs only 0023.
   Migration 0025 keeps marker 7, adds the text review ledger and updates
   the inventory view. Check the research trigger, all indexes, existing
   application digests and a nonempty event restore before allowing writes.
   Migration 0026 links independent agent participants to the shared author pool.
   Check both foreign keys, the seat index, the initial work and the recovery
   of an existing project before enabling the [owner route](../../docs/AGENT_PROJECTS.md).
   Migration 0027 preserves every original binding. Include the control
   version, journal and application registration field in each restore.
   Keep registration routes off on older code after any confirmed change.
   Migration 0028 adds the private transfer journal, an atomic ownership
   update and a guard against replaying the former owner's creation key.
   Restore the journal after the agent owners. Keep earlier writers off
   after any move. See [project transfer](../../docs/AGENT_PROJECT_SUCCESSION.md).
   Migration 0029 adds two empty tables for per-edition note intake and
   private messages. Keep the switch off until both Workers and a nonempty
   restore have been checked. See [private correspondence](#private-project-notes-and-operator-suggestions).
   Migration 0030 adds the News Watch review log. Leave intake disabled
   until the [review setup](#news-watch-link-reviews) and restore check are complete.
   Later coherent ledgers need only their missing suffix. The CLI applies
   pending migrations even when their associated features are disabled. Use the
   approved migration inventory. Each migration settles through that owner; the multi-file upgrade
   and deployment are not one atomic operation. While writers remain quiesced,
   read back the ledger, sole marker, table/index/foreign-key definitions and
   preserved data, then activate the exact approved artifact. Retain private
   configuration and optional modes unless their changes are separately approved.
   Project admission also needs the intended principal admitted by Access;
   public mode alone cannot bypass an edge policy protecting the whole origin.
   Unexpected pending SQL or state stops here.
6. **Resolve uncertainty before retrying or reopening writes.** Retain the
   original command/result and timestamp. Read actual deployment/version/traffic
   and D1 ledger/schema/table state; an interrupted command may have completed.
   Compare the active artifact and data to the approved target and preservation
   baseline. If the result is unknown, keep the transition stopped. Do not replay
   migrations or deploy again to manufacture certainty. With compatible code
   active, compare all pre-existing complete exports/bindings and verify the
   private configuration before a separately approved return of writers.
7. **Recover compatibly if needed.** After upgrade, retain a reviewed worker
   compatible with the actual schema, mappings and every stored format, or roll
   forward with a reviewed correction. Historical schema-3 code cannot read
   schema 4/5/6. On schema 5/6, disabling project entry retains newer projects but
   removes their ordinary entry; it is not a data downgrade. Disable optional
   participation/public exposure only through separately approved configuration
   changes. After v0.10 succession or v0.11 contribution writes, a rollback reader
   must understand those records too. Once an open call is stored, recovery
   requires a publication reader that accepts an absent original grant,
   including for withdrawn calls in the owner's history.
   If database recovery is required, preserve
   the failed state and all later work before any separately approved replacement,
   use the existing provider recovery owner/checkpoint, and pair the recovered
   database with compatible code. Keep intake, participation and publication
   disabled until the restored application decisions, grant bindings, revocations
   and current source state have been reconciled. Verify the complete baseline
   before traffic resumes. Old-code deployment does not restore data; never
   truncate history, drop newer mappings or reset the marker for compatibility.

Complete work exports preserve authored history and file bodies; they are not a
whole-database backup of every project mapping, operational grant, publication,
application, agent connection, intake setting, migration ledger and erased-ID guard. The existing `handler.ts` / `store.ts`
reconstruction owner requires `RECONSTRUCTION_MODE=quiesced-empty-store`, matching
scope, the independently retained mapping/author identity and an empty selected
workspace/project (including no erased IDs/files). Other projects may remain
populated. It imports one work or the supported story pair atomically and revokes
that project's retained grants and publications. Migration 0010 marks pending
applications for those publications inactive in the same transaction. Approved
and declined decisions retain their history. It cannot append successive independent
exports into that now-populated project or recover its deletion/operational ledger.
Use it only for a separately approved replacement recovery within that scope;
do not clear the existing target, provision a replacement or enable reconstruction
as part of this preparation. Provider recovery availability remains an input to
review, not a capability demonstrated by local reconstruction tests.

### Existing-target compatibility matrix for the schema-3 baseline

The historical heading/anchor is retained; this matrix now follows the current
schema-4/5/6/7 readers. These are conditional paths, not live D1 observations.
"Coherent ledger" means the established migration owner, ordered applied filenames
and actual tables/constraints agree with unchanged shipped SQL. The last known
source or schema marker alone does not establish today's pending set.

| Observed existing state | Transition to the current artifact and chosen features |
| --- | --- |
| Schema 1 or 2 with a coherent established ledger | Review the missing historical suffix through 0003, then the current path below. Do not replay applied initialization or expose the new worker before its schema prerequisites hold. |
| Schema 3, positive revision constraint, coherent ledger through 0003 | Apply the reviewed suffix starting at 0004 in the approved migration directory. The stages are schema 4, 5, 6, then 7. Migrations 0005, 0006, 0009–0021 and 0023–0030 keep the existing marker. |
| Schema 4, file-part storage and a coherent ledger | Ordinary owner-only code is compatible. Admitted projects require 0007, succession 0008, public requests 0009, private applications 0010, the verified-email home 0011, read-only grants 0012, the capped beta 0013, the public project directory 0015, open calls without a named participant 0016, and the selected mailbox-free pilot 0017 and 0023. Bounded agent intake also needs 0024. Public-source reviews need 0025. Independent agent projects need 0026. Credential changes need 0027. Private agent project transfers need 0028. Private correspondence needs 0029. News Watch reviews need 0030. Each feature also requires its configured ingress and mode. |
| Schema 5 with a coherent ledger through 0007 | Review pending 0008 for schema-6 succession and the included suffix through 0030. Preserve legacy and independent mappings. |
| Schema 6 with a coherent ledger through 0008–0021 | Preserve existing history. Apply only the missing suffix through 0030. Envelope compatibility and explicit feature/ingress configuration still apply. |
| Schema 7 with a coherent ledger through 0022 | Rehearse 0023 on a copy. Keep registration access off until the binding and application inventories agree. Existing email paths retain their own prerequisites. |
| Schema 7 with a coherent ledger through 0023 | Rehearse 0024 on a copy. Verify all pre-existing connections and offers, the initial counter defaults and a nonempty counter restore. |
| Schema 7 with a coherent ledger through 0024 | Rehearse 0025 on a copy. Check unchanged prior data, the new view and trigger and exact recovery of a result, feedback and portfolio bytes. |
| Schema 7 with a coherent ledger through 0025 | Rehearse 0026 with writes stopped. Verify unchanged existing data and an empty agent owner table. |
| Schema 7 with a coherent ledger through 0026 | Rehearse 0027 offline. Check version zero on each connection, null additional registration on each prior offer and an empty control journal. |
| Schema 7 with a coherent ledger through 0027 | Rehearse 0028 with both writers stopped. Verify the empty transfer journal, both guards and a separate restore after acceptance. |
| Schema 7 with a coherent ledger through 0028 | Rehearse 0029 with both writers stopped. Verify empty correspondence tables, unchanged listing revisions and no implicit consent. |
| Schema 7 with a coherent ledger through 0029 | Rehearse 0030 and verify the empty review log, indexes, marker 7 and unchanged archive before enabling intake. |
| Schema 7 with a coherent ledger through 0030 | Verify owner mappings, agent connections, research history, lifecycle history, file inventory, effective policy and reconciled meters for both Workers before accepting writes. |
| Unsupported/marker-only schema, inconsistent or mixed ledgers, missing/duplicate markers, leftover migration tables or unknown state | Preserve evidence and diagnose. No initialization replay, ledger repair, inferred upgrade or code-only downgrade. |

### Bounded observations and retained evidence

For a later private target observation, use already authorized provider metadata
reads and explicit SQL `SELECT` through the established query owner. First inspect
`sqlite_master` for table/index/trigger definitions and ledger presence, then read
`web_planning_schema` and the existing ledger in order. Compare the actual
`web_planning_revision` SQL with shipped 0003 and the later file/mapping/grant/
publication/application/beta tables, indexes and triggers with the applicable
shipped migrations through 0030.
For the direct owner the ledger is `d1_migrations`; `__drizzle_migrations` belongs to Sites.
Unexpected coexistence or a missing established ledger stops the transition for
diagnosis. Preserve scope/mapping comparisons and recovery material privately.
For example, these are SQL reads for the already authorized direct query owner,
not commands executed during preparation:

```sql
SELECT name, type, sql FROM sqlite_master
WHERE name LIKE 'web_planning_%'
   OR name IN ('d1_migrations', '__drizzle_migrations') ORDER BY type, name;
-- Only after the expected tables and direct ledger are confirmed present:
SELECT version FROM web_planning_schema ORDER BY version;
SELECT name FROM d1_migrations ORDER BY id;
```

Timestamp each observation and record its target/source privately. Check for
unexpected leftover migration tables as part of schema inspection; a valid
marker alone is not a complete migration observation.

Do **not** use `GET /` as a read-only probe: `authorize` may initialize an empty
store's owner mapping, and the page can issue a CSRF cookie. Pinned Wrangler
4.126.0's `d1 migrations list` calls its ledger initialization helper, so do not
use that command as a guaranteed non-mutating query either. For an already
mapped store and existing authorized session, `GET /api/works` and the exact
work/export/file GET routes in `handler.ts` do not initialize mapping; they still
require the deployed code's schema and access checks. No auth bypass or new
probe endpoint is implied. If observations require login/session maintenance,
new access or a configuration/operational change, leave the inputs NOT_OBSERVED
and obtain that specific authority separately.

The following records were re-read on **2026-10-18 UTC**. Historical reviews are
attributed reports, not fresh provider queries or re-executed tests:

| Date and source | Established observation and limit |
| --- | --- |
| 2026-09-29, [#1356 final review](https://github.com/hynk-studio/augnes/issues/1356#issuecomment-5897395431) | Reported one protected Worker/D1/owner Access target, schema 1 and two migrations applied once; private configuration and complete exports retained. This is the initial deployment record, not today's schema/traffic. |
| 2026-09-30, [#1371 reviewed disposition](https://github.com/hynk-studio/augnes/issues/1371) | Approved source `7d4320a4c6ebd08f2f8b4e530f5150d972a58ec1`; supplied records showed the same target, accepted-version traffic, unchanged schema/ledger/mapping and byte-identical exports for five pre-existing works. Sign-in repairs and security limits remain; this does not observe later schema-3 adoption. |
| 2026-10-01, [#1377 integrated candidate](https://github.com/hynk-studio/augnes/pull/1377) | Reported 16/16 Canonical phases and valid receipt for base `704e2865c3fe76b058bcbbcbb2940075c1cd4631`, head `51f37663ee711e292875734e7e9acef321fbd4d3`; merged at `2026-10-01T07:18:19Z`. Same-Mac synthetic downloaded-file continuation was bounded engineering evidence. Earlier HOLD/failures remain historical. |
| 2026-10-05, [#1404 integration](https://github.com/hynk-studio/augnes/pull/1404); 2026-10-06, [#1372 reconciliation](https://github.com/hynk-studio/augnes/issues/1372) | #1398's schema-3 implementation entered main through #1404; its reported 16/16 result belongs to base `5a47a9f32fde8e9d4cc65831fd9ef848c397b155`, head `820249de35a27df5f25c99bdac9bde5873278724`. Hosted adoption and successor-use obligations remain open in #1372. |
| 2026-10-18, source inspection at main `51410e43101be300a5ef7f08c873580728695ce4` and authenticated GitHub history | `access.ts` requires schema 3 plus the constraint; shipped 0003 upgrades schema 2; `buildCloudflarePlanning` includes SQL through 0003. Test sources cover direct artifact SQL parity, both migration owners, historical-byte preservation and old/new schema refusal. These are source-established contracts; no build, migration test, browser test or Canonical runtime run was executed by this documentation preparation. |

Current operational inputs remain **NOT_OBSERVED**: live Worker version/traffic
and artifact linkage; D1 identity, actual schema/constraints/ledger; current Access
and retained private configuration/session validity; complete current work/export
baseline; writer inventory/quiescence method; available provider recovery
checkpoint, coverage and retention. Historical GitHub/retained issue records were
available; no live target was queried or credential/session maintained here.
Keep private identifiers, configurations, exports and recovery records outside
public reports. The later approval must bind these inputs, exact artifacts,
pending migration set, maintenance window and recovery decision before effects.

### Later hosted successor acceptance (#1372)

**NOT_RUN in this preparation.** After separately approved transition and
preservation, conduct one bounded real successor task on one authorized supported
browser/agent host. Record the actual host/environment; neither both physical
Windows and Android nor a replay of the old #1366 study is required.

1. Through the existing protected hosted surface, reopen the intended saved work
   with its exact revision/fingerprint, qualifications and file manifest. Retrieve
   the actual report/source/result bytes through authenticated revision-bound
   downloads; verify names, sizes and hashes. A Mac path, source checkout or old
   conversation attachment must not be needed to retrieve the working material.
2. Have that consumer actually use those delivered files in the named successor
   task and retain its concrete new observation/output and input bindings. Record
   what the host could consume and any manual transfer, reattachment, login,
   context repair or failed operation. Download alone is not consumer use; a
   manual relay cannot be reported as meeting the no-relay product outcome.
3. Return the new observation or artifact through ordinary selected context/file
   Save, resolve uncertain outcomes before retrying, and freshly reopen the new
   revision and complete export. Verify the prior revision/file bytes remain
   intact and attribute any unrelated concurrent changes without overwriting them.

Report hosted delivery, actual use, returned result, preservation and operator
burden separately. One journey does not establish comparative usefulness,
independence or learning. #1372 stays open until its actual hosted and successor
outcome is reviewed. This preparation grants no deployment, remote migration,
traffic/configuration/authentication change, resource creation, provider study,
installed-runtime adoption, Ready/merge, auto-merge or Augnes Space write.

Local owners test the compiled entry with platform Access simulation. #1356,
#1364 and #1371's reviewed hosted observations are dated, bounded evidence; they
do not qualify this file-delivery candidate or comprehensive security, expiry,
nonowner, load, physical-device or agent-host consumption. #1354 remains deferred.

## Production configuration and trust handoff

[#1347](https://github.com/hynk-studio/augnes/issues/1347) records the 2026-09-27
hosted attempt: the former custom build succeeded, but Sites required
`dist/server/index.js` and Drizzle journal material. No Site, D1, version or
secrets were created. This repair uses the primary contracts inspected on
2026-09-28:

- [OpenAI Sites source at `7eb9d4b9cf93ad7e64aebc8a5ca70e29ec2cfb94`](https://github.com/openai/sites/tree/7eb9d4b9cf93ad7e64aebc8a5ca70e29ec2cfb94):
  `@openai/create-sites` 0.3.0, `@openai/sites-vite-plugin` 0.2.0, and the starter's
  Vite 8.0.13 / Cloudflare Vite plugin 1.37.1 (Wrangler 4.92.0). The generator is
  inspected, not installed; no Vinext/React conversion is needed. The actual
  Sites plugin copies hosting metadata and `drizzle/**` into `dist/.openai`.
- The D1 addon pins `drizzle-orm` 0.45.2 and `drizzle-kit` 0.31.10, used here.
  `db/schema.ts` generates `drizzle/0000_web_planning.sql` and its snapshot;
  the explicit custom `0001_schema_version.sql` inserts only format version 1.
  Run `npm --prefix apps/web_planning run db:generate` after schema edits and
  review the resulting SQL/journal. There is no parallel legacy SQL definition.
- [Cloudflare's Worker-only build API](https://developers.cloudflare.com/workers/vite-plugin/reference/api/)
  supplies the `server` Vite environment and generated Wrangler configuration.
  It carries `nodejs_compat`, compatibility date `2026-07-01`, and `DB` through
  the supported build mechanism. No runtime settings live in custom metadata.
- The [official Sites guide](https://learn.chatgpt.com/docs/sites) supports `DB`,
  omission of an unprovisioned `project_id`, and forwarded
  `oai-authenticated-user-email`. Sites management remains in ChatGPT web/desktop.
  These repository commands only build/test locally.

The available `save_site_version` tool accepts an archive from the exact pushed
commit with `.openai/hosting.json` and a supported Worker entry. It has no
validation-only mode; no separate backend packager/validator was available.
The official plugins execute locally, and tests check the complete artifact,
staged migration parity and the generated entry/config in workerd. This build/test path establishes **local package/Worker qualification**.
The reviewed #1345 closeout separately accepted the v0 hosted artifact and
bounded synthetic journey; its residual ingress/session/bypass limitations
remain unchanged. The later direct-host #1351 journey was accepted in #1356; this does not complete the deferred Sites #1354 rollout or qualify #1372 file delivery.

| Runtime value | Meaning |
| --- | --- |
| `DB` | Sites-provisioned D1 binding; never the local canonical SQLite database. |
| `APP_ORIGIN` | Exact HTTPS browser/Worker origin, without trailing slash. No inferred Host trust. |
| `OWNER_EMAIL` | Deliberately configured legacy owner login, checked server-side; never first visitor. Also admitted when optional project entry is enabled. |
| `WORKSPACE_ID`, `PROJECT_ID`, `AUTHOR_REF` | Three stable UUID v4 values for the installation and its legacy private project/author. Keep them across code versions and reconstruction. New project/author IDs live in their mappings without replacing these values. None are Sites IDs or native Augnes IDs. |
| `REQUEST_SECRET` | Random server-only secret of at least 32 characters for scope-bound save/CSRF seals. Store through the separately authorized Sites secret owner, never in Git or prompts. Rotation invalidates outstanding seals and needs deliberate outcome reconciliation. |
| `SITES_INGRESS_MODE` | Leave unset until hosted trust checks pass. `verified-private-sites` enables the documented identity adapter; it is an operator assertion, not cryptographic verification or authentication by itself. |
| `RECONSTRUCTION_MODE` | Normally unset. `quiesced-empty-store` admits an explicitly requested reconstruction into the selected empty project scope, only after the old writer is quiesced. Other projects remain independent. |
| `PROJECT_ENTRY_MODE` | Normally unset (legacy owner-only). `admitted-private-v1` enables private project entry on schema 5 or 6. It does not alter the hosted audience. |
| `PROJECT_ADMITTED_EMAILS` | JSON array of up to 100 verified-ingress emails allowed to create/select their own projects when entry is enabled. It grants no access to another owner's project. |
| `PUBLIC_SUCCESSION_MODE` | `verified-email-home-v1` enables the shared-work home for verified emails with project entry and migration 0011. Unset deployments retain the private admitted-recipient route. |

Before real data, independently verify owner-private audience, authenticated
identity forwarding, missing/duplicate/wrong identity refusal, overwrite of
spoofed identity headers, and absence of a bypassing backend URL. A client can
forge that header on an unprotected Worker; the adapter is unsafe outside the
qualified Sites ingress. Default configuration denies it. Local synthetic
sessions establish application authorization only. They do not qualify this
platform boundary. Workspace admins/editors remain a platform trust boundary.

Normal top-level entry may follow Sites sign-in or an external link. Only a
supported entry navigation (`GET /`, exact `/?project=UUID`, enabled `/projects`,
or exact `/participate/UUID`) with `Sec-Fetch-Mode: navigate` and
`Sec-Fetch-Dest: document` is exempt from the cross-site/same-site Fetch Metadata refusal. Exact
`Request.url` origin and any present `Origin` must still match `APP_ORIGIN`;
identity, ingress, schema and applicable admission/mapping/grant checks still apply.
The exception admits only ordinary entry, never arbitrary first-visitor
ownership. API reads, exports, context reads, subresources, frames and mutations
receive no exception; writes retain exact Origin, signed CSRF and request bindings.
See the [Fetch Metadata destination contract](https://w3c.github.io/webappsec-fetch-metadata/#sec-fetch-dest-header)
and [Sites sign-in/identity contract](https://learn.chatgpt.com/docs/sites).

A refused entry emits one `web_planning_entry_refused` warning with a fixed
`reason` classification only. `request_origin` means the URL seen inside the
Worker disagreed with configuration, regardless of the platform log's URL;
`origin_header` and `fetch_metadata` identify their separate checks.
`identity_absent`, `identity_invalid`, `ingress_disabled` and `owner_mismatch`
distinguish the adapter/owner refusals without exposing identity. Configuration,
transport/local-identity, schema and mapping refusals have separate classifications.
There are no request/environment values, headers, cookies, bodies or secrets in
these warnings, and no debug endpoint. A `Sec-Fetch-Site: none` 403 alone does
not identify its branch; collect the classification after reviewed deployment.
Local platform-shaped requests test the real Worker adapter and authorization,
not actual Sites identity forwarding or browser-level `ERR_BLOCKED_BY_CLIENT`.

Sites consumes `.openai/drizzle/**` from the build. The same journal and SQL run
through Drizzle's D1 migrator in the disposable real local D1 tests; snapshot
regeneration and negative drift controls prevent schema/SQL divergence. Version,
JSON, revision bounds, scoped foreign keys and uniqueness constraints are
also exercised directly in D1. The original two migrations remain unchanged.
#1351 used schema 1 with only a JSON-envelope extension; #1372's file implementation
added 0002/schema 2, and #1397 added 0003/schema 3. The complete-originals
Worker requires at least 0004/schema 4; project entry requires 0007/schema 5,
and scoped work succession requires 0008/schema 6. Optional publication (0009)
and participation application (0010) each add operational state at schema 6.
The 0004 migration copies the old file headers and
BLOBs, retains every revision, and adds scoped parts with cascading erasure.
Apply it only through the established migration owner in a separately approved
transition after a fresh backup. The local compatibility test owners cover nonempty
old-writer upgrades without resealing historical bytes; their presence is not
a new execution result. No live hosted migration or native schema change is
performed by this documentation preparation.

The available Sites database tools are read-only, and the current documented
migration workflow supplies no dynamic, secret-aware seed write. Therefore the
issue-authorized fallback permits only a normal `GET /` with no query string
to initialize the mapping **after** configured-owner, exact HTTPS origin,
authenticated Sites principal, trusted ingress and schema checks. A conditional
SQL insert requires all workspace/revision/erasure tables to be empty, then an
exact reread must match all configured scope fields and the hashed owner login.
Concurrent identical requests converge on one row. Existing mismatches refuse;
there is no repair, ownership replacement, setup endpoint or setup credential URL.
Other requests and the synthetic local ingress cannot bootstrap. Local fixtures
explicitly seed their disposable mapping after the same migrations.
Missing/untrusted ingress still denies every private request. An origin-mismatched
direct-backend-style request is tested locally; actual Sites header integrity
and absence of a bypass remain hosted acceptance, not consequences of this code.
Do not use remote Wrangler commands to bypass the Sites migration owner.
The reviewed #1345 closeout owns the prior hosted admission and remote
consumption observations. Provider retention/recovery and the residual trust
limits remain outside this local evidence. This candidate provisions or changes
no Site, D1, R2, version, configuration, secret or audience.

## Data and access contract

`src/contract.ts` and `src/files.ts` own the v0.1/v0.2/v0.3/v0.4 Web host envelopes;
it does not add a Core record type. The extracted definition normalizer remains
re-exported by its old native module. Selected entries and canonical fingerprints
reuse existing code; frozen vectors from merged `d7c8c326` and the local Worker
readback check bytes, UTC observations, attribution and unknown currentness.
No repository-root, SQLite session, native admission or reviewed-outcome identity
is imported. Native callers keep their original limits and error class.

A complete definition/selection is one immutable row. The INSERT itself checks
expected revision **and** fingerprint and the erased-ID guard; branch and
incorporation inserts also test source head/fingerprint and source erasure in
that same SQL statement; unique scoped
revision/request keys settle competing saves. The reader validates the full
bounded chain and its indexed columns. There is no mutable current pointer,
last-write-wins update, automatic merge or partial note write. Definition limits
are 2,000 goal codepoints, twelve 500-codepoint criteria/non-goals and 12,000
canonical UTF-8 bytes. Selection limits are eight 2,000-codepoint whole notes and
12,000 serialized source-entry bytes. Complete history uses the operation budgets
above; lists retain ten-item keyset pages. Normalization trims/deduplicates/sorts under the original
contract, without truncating overflowing material.

Leaving a field unchanged preserves the stored line endings and list items,
even when an item spans multiple lines. Editing a criteria or non-goals list
uses one item per line. After a conflict, restoring an unchanged note keeps
its recorded origin and required context. The restored interpretation uses
the conditions in the version you read, including any earlier removal of a
condition. To change the requirements, first restore the interpretation with
its recorded conditions. Reverting the last field edit on a required note
also undoes the automatic change to its provenance. Undo any explicit
provenance change separately. Once the restoration is saved, revise the
interpretation in a new edit. You can also select a matching version from
history. If another editor removed an interpretation and you revise it
before or after choosing the new base,
**Inspect recorded source note** opens the interpretation you edited. Its
earlier source remains available through that revision’s own history. An
unchanged interpretation with a field attribution or observation time is
reused as a whole note from its exact saved revision. To revise it, choose
**Use my attribution for this interpretation**. This sets the source to the
project author and clears the observation time in the draft. Check the
revised wording and attribution before saving. If a selection can no longer
be verified, review the source and explicitly select it again.

Save tickets bind server-issued work/request identity, scope and displayed
predecessor for 24 hours. Same key/material returns the original revision;
altered replay refuses. A save timeout/storage failure retains the draft and original
request in the tab as **outcome unknown**. Check outcome explicitly; absence is
not proof of failure. Retry explicitly with the same key/content. The bound
outcome read remains possible after ticket expiry. An unknown outcome with
`ticket_expired: true` keeps the draft available for checking and removes
the retry option for that ticket, including for return decisions. Closing the tab can lose an unacknowledged local draft; reopen the server
list to inspect committed work. There is no automatic browser-storage backup.

Once a save or outcome read acknowledges the exact revision, a later work-list
failure retains that confirmed revision. **Refresh work list** retries only the
list read; it does not resubmit the saved request. Access denial still clears
private material. Change summaries compare trimmed, deduplicated/sorted definition
meaning, including empty lists; raw input remains subject to server validation.

The ordinary workspace HTML/assets/list/work/history/export and mutation paths
authorize the owner and selected scope. The separate participant routes above
authorize only the exact recipient/request/material/action grant. Writes and exact-context reads also require same
origin and a signed, owner-bound CSRF cookie/header. No wildcard CORS, private
cache, raw-error logging, remote source fetch, inference or active note HTML.
Source locators are inert text. Saved context performs a new primary read against
the displayed revision; a changed head withholds replacement notes until explicit
refresh. Access denial clears the private view; an old external observation
cannot be revoked retroactively. Sign-out and bfcache return discard/reload it.

Export includes the complete chain, format/schema/compatibility markers, original
scope, fingerprints, observations and recorded times, excluding login/secret/seals.
Reconstruction validates everything before an atomic D1 batch into an empty project scope;
unknown versions, missing parents, altered entries and partial import failures
refuse/roll back. Hashes detect inconsistent content, not independent authorship
or a malicious party recomputing every hash. Imported authorship remains an
attestation. Code rollback does not roll back data; older code must understand
the schema or refuse. Existing exported copies are outside whole-work erasure. See the versioned
compatibility and independent-copy boundaries below.

Erasure confirms the exact saved head, atomically inserts a content-free erased-ID
guard and removes **all** work revisions/request history and owned file bodies. Racing saves either
win first (stale erase refuses) or cannot recreate the erased work. Failed deletion
rolls back its marker too. The application promises no unobserved provider-backup
retention/erasure. Exporting and restoring elsewhere is a separate authorized
recovery operation, never automatic synchronization or a second live writer.

## Private branches and selective incorporation

For file-free selections and ordinary files (see the whole-file selection contract
above), the normal work-detail flow is **Continue another direction → Review starting
material → Save reviewed change**. The server resolves the complete saved
source definition and selection at the displayed exact revision. The first
branch deliberately inherits all of them, its last bounded planning judgment
and unresolved matter when present, with an explicit divergence reason. It
starts a separate work; use ordinary editing for subsequent changes. No source
history is embedded. Later source revisions never move the branch origin.

**Compare a private branch** selects one direct branch of the current work.
Both heads and the branch's exact origin are shown; definition differences and
note additions/removals are computed separately against that origin. The
comparison does not classify all differences as branch contributions or infer
semantic novelty. Parentless reconstructed branches remain readable; comparison
back to an unavailable parent is refused rather than inventing a baseline.

Review **Current notes in this work** alongside the proposed branch material.
Every current target note starts checked. Deliberately uncheck an obsolete
current instruction, or keep both old and new notes. Then choose `incorporated`,
`not_selected`, `deferred`, or `declined` for each whole branch unit.
Deferred/declined choices require a rationale. An incorporated item with no
optional rationale says only that none was supplied; non-selection still does
not mean rejection or refutation. Authored rationales are displayed unchanged
and escaped. The reviewed target keeps its own definition. Earlier source
bodies, revisions and attribution remain in history when a note is deselected.
Review the complete proposed selection, then **Save reviewed change** once.
**Saved context** reads that confirmed selection freshly from the server.

A note may appear in both works. Deselecting it in the target while choosing
`incorporated` in the branch visibly refuses with `target_selection_conflict`;
keep it in the target or change its branch disposition before previewing again.
No displayed deselection is silently reversed. Explicit dependency links are
entered with **Required context** in the note editor. Linked conditions must
already be selected in the target or travel with the selected material; an
incomplete or over-budget selection refuses in full. The validator cannot
discover every unstated natural-language dependency. New or edited notes have
their own attribution; editing an existing note in the UI produces a linked
`derived_interpretation`, not unchanged inherited evidence.
Historical adaptation/provenance links do not themselves require their original
note to remain currently selected. Explicit **Required context** links do: both
retained target notes and selected additions are checked against the complete
proposed selection. Missing required context refuses without a partial save.

`src/relations.ts` resolves originals, normalizes choices and builds the bounded
host metadata; `handler.ts` retains the existing authorization/CSRF gates;
`store.ts` persists through the same conditional revision INSERT. The signed
preview binds the source, target, normalized material, dispositions/rationale,
explicit target choices, request identity and 24-hour expiry. A single SQL statement checks both heads
and erasure guards at admission; there are no separately committed relation or
provenance rows. Two competing target writes cannot both advance the same head.
Exact replay acknowledges the original result; altered requests refuse. An
uncertain response retains the original request, reason and choices in the tab.
**Check change outcome** is read-only (including after expiry); **Retry same
change** is explicit and uses identical material. Drift requires **Refresh
versions and compare again**, retaining prior choices for review, followed by a
new preview. No automatic retry, rebase or latest-version substitution occurs.

If that refresh fails, the tab retains each whole-unit disposition and rationale,
each current target note's retain/deselect choice, the overall rationale and
unresolved question, the earlier source/target bindings, and the unsaved-work
warning. Currentness remains unconfirmed and the
old preview is invalidated. A complete explicit comparison must succeed before
a fresh preview: only exact source bindings retain their choices; removed or
changed units are shown for review. Loss of access clears private content
and draft state. These drafts are held only in the current tab's memory.
New target notes encountered during refresh start retained; a choice is carried
forward only for its exact source reference. Target-choice edits invalidate the
preview and its request snapshot. An unknown save locks those controls and
reconciles the exact original request, including its target selection.

The file-free incorporation intent accepts optional `target_selection`, an array
of up to eight unique source references from the exact reviewed target. Omission
retains every target note and preserves legacy intent/seal behavior. Malformed,
duplicate or foreign references refuse with `invalid_target_selection`.
The server validates choices on preview and save, within the existing exact
source/target binding. The saved `sources`/material selection and comparison's
target revision record the result through unchanged v0.2/v0.3 envelopes,
fingerprint algorithms and export/reconstruction consumers. No new schema,
store or automatic semantic supersession is introduced. Older servers reject
the new request field; refresh the client with its compatible server rather
than silently falling back to an intent that could retain deselected material.

The normal UI's ordinary save ticket also binds normalized material, refusing
an altered retry even when nothing was written. An unchanged v0.2 save using
that ticket, or repeated identical incorporation, acknowledges the same revision.
The older unbound v0 request shape remains supported with its existing append
behavior. No-op requests have no durable request row: outcome reads
can acknowledge the unchanged material only while the necessary exact heads
remain current; otherwise absence remains unknown. A changed disposition or
rationale is a real planning change even if no additional note is adopted.

The `.v0.2` / `web-planning/2` envelope adds closed, fingerprinted `relations`:
an immutable origin with its selected bindings and bounded starting judgment,
one provenance/dependency descriptor per selected unit, and the latest local
comparison judgment. Metadata is capped at 12,000 canonical UTF-8 bytes;
reason/rationale/question fields at 500 codepoints, with at most eight units
and seven dependencies each. Existing definition, source and
10-item list bounds remain; cumulative-history operation budgets are specified above. Saved context reads at most two direct referenced
works, never scans a transitive graph. Both human and browser-agent readers get
the same server-rendered exact-revision meaning, with progressive bindings and
honest source availability. Reading establishes delivery, not understanding.

Old v0.1 envelopes and exports keep their original bytes and fingerprints;
chains may advance from v0.1 to v0.2, never downgrade. Complete mixed/v0.2 chains
use `web_planning_export.v0.2`; pure v0.1 exports retain their old format. No
shipped migration or historical row is edited. Historically on schema 1, reviewed v0 code rejects a
v0.2 work/history/context/export (its closed-field reader reports
`invalid_fields`), and list pages containing it; it must not be used as a
rollback reader/writer for new work. On schema 2, the earlier schema gate instead refuses every old-code request. Code rollback is not data rollback. Keep
full exports and roll forward with a compatible reader; reconstruction into a
quiesced empty store validates the entire bounded chain and rolls back all rows
on failure. It imports only the selected work, never the referenced origin.
Fingerprints do not independently prove imported authorship or availability.

Whole-work erasure removes that work's complete envelope/request history,
including its owned provenance and judgments, and leaves only the content-free
ID guard. Independently saved branches and deliberately incorporated copies
have their own deletion scope, explained before confirmation. Erasing an origin
neither cascades to those copies nor leaves an extra hidden source snapshot.
Missing origin/review sources are labelled unavailable or unverified; the
saved copy, qualifications and own rationale remain readable and erasable.
Non-adoption does not imply refutation, and none of these operations grants
native acceptance, a ReviewDecision, Transition or execution authority.

## Evidence lanes

The D1 integration child and the independent Browser child are registered with
the current Canonical integration and project-experience owners. The latter
uses the same handlers/store/migration/serializers behind a separately built
`web-planning-local-ingress.ts`. Its synthetic cookie and login cannot enter the
production bundle. Tests cover faults with real D1 triggers, atomicity/replay,
response loss, multibyte limits, auth/scope/CSRF, inert content, stale bindings,
reconstruction, erasure races, browser storage clearing and server restart.

A separate Codex in-app-browser read on 2026-09-27 consumed the actual Saved
context after reload/select/fresh context read. Synthetic work
`f9608f60-fae2-43fc-8558-ea41819078a4`, revision 1, fingerprint
`sha256:8112c0d850b000ee0e083ccd748724fb133efee9981e5330a865a7f84e20c05f`,
saved at `2026-09-27T07:07:04.184Z`, exposed the reading-room goal, no booking/payment
constraint and unknown evening noise. The agent used them to identify measurement
as the next planning information needed. This is exposed synthetic local
consumption, not independent improvement, native execution, Sites ingress proof
or hosted acceptance. The temporary tab/runtime were closed and removed.

The [reviewed #1345 closeout](../../docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md#completed-p2p5--web-augnes-v0-hosted-slice-1345)
accepted the bounded hosted v0 slice and supersedes its earlier remaining-hosted
status. Isolated-session, final logged-out, identity-header/bypass and other
unperformed checks stay explicitly limited there; Sites identity remains a
platform trust dependency. #1356 separately accepted #1351's bounded direct-host
journey as recorded above. That historical acceptance does not establish #1372's
hosted schema-3 adoption, agent-host file consumption or separate successor-task
usefulness. No new hosted deployment, independent model interpretation or
comparative benefit is established by this preparation. It adds no
WebMCP, new transport, public discovery, inference or automatic execution.
