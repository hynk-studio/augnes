# News Watch

Use this method when a new report, correction or release could change a story
you have already covered. Keep the desk rules in one ordinary saved work and
give each continuing question its own work in the same project.

To start on your own, choose **Start your own question** on the public home.
Enter a reporting question, a dated source and the event that would prompt
a follow-up. You can work without an account or model.

To follow up on a Palmer review, check its origin and choose **Continue with
this question**. News Watch opens in a new tab. **First source** carries your
selected judgments, cited slopes, sample rules, method and exact CSV edition
into the editable Markdown alongside the question and recheck condition.
Check whether the selection is unsaved, a numbered browser save or an opened
file. Saved comparisons identify the compact JSON. Opened files identify
the original file bytes. Neither digest authenticates a reviewer or later
edits to the Markdown. A review file has its
own action after all its measurements match. This check leaves the file’s
wording and reviewer unverified. The transfer uses an in-memory channel
between tabs at the same site. If the tabs cannot connect, keep the review
open and copy the three fields into **Start a blank draft**.

**Download my draft** requests a dated Markdown file. Confirm it in your
downloads before leaving. The page does not autosave. Editing again restores
the warning on departure. Browsers can suppress that warning, especially on
mobile or before interaction. The blank template is `news-watch-template.md`.
Its URL and the Markdown in `news_watch.markdown` in the public entry JSON
remain available to file-based clients.

## Explore AI history

Choose **News Watch** in the public navigation. The graph opens on the
whole collection. Dates run left to right on wide screens and down the
page in portrait. Busy years get more space. Dot size reflects direct link
count. Colors indicate topics and dashed lines indicate comparisons.
Use **Filters** for topic, year or relationship. Search with **/** or
switch to **List** for all matching titles. On the graph, inspect records
with the arrow keys and open one with Enter.

Select a dot or choose a question below the graph. The reader highlights
direct connections and shows the original source, earlier material and
follow-ups. Check for reports of the same observation. **This topic** can
hide every connection, as for AlphaEvolve. Use **All** to see the others.
**Expand** gives the reader more room on a phone.

Follow a connection to keep the question and its recheck condition while
changing the source. **Use this source alone** drops the earlier question.
**Start a draft** opens a fresh editor. Choose **Use question and source** to fill
the blank form, then check the date and scope before downloading. **Blank
draft** and transfers from a Palmer review still go straight to the editor.
The collection is a curated snapshot with no live subscription.

### Review the featured story once with your own AI

On the home page choose a source and publication cutoff, then **Use your AI**.
Check the public sources in the request before copying it to your tool.
Return with the same selection, including the two reports if you used them.
Paste the unchanged first line and 1–1,500 characters of plain text below it.
A match checks the selection only. Closing the dialog clears the reply.

**Download draft with reply** keeps the reply as an indented quotation under
`## Unverified AI review`. Review the file before importing it. The original
and editable article will contain the reply. Your judgment stays blank.
After saving on the recipient site, use **AI history** to reopen the source
with the original question when the linked notes still match the archive.
The graph opens the full edition. The home page cutoff stays in the file.
Other editors can import the file and keep its text without linking to a
graph on their own host.

### Read the graph

On the recipient site, `/public-entry.json` lists the graph at
`news_watch.start_url` and the editor at `news_watch.html`. Follow
`news_watch.ai_history.json` to `/news-watch/ai-history.json`. The same graph
is embedded in the HTML. No model, sign-in or browser is required for JSON.

- `nodes` contains one dated source per stable ID. Open `url` and any
  `additionalUrl` to check the summary. Dates follow `dateBasis`. Publisher
  pages may change. The collection includes announcements, papers, research
  and reporting. Vendor results remain attributed claims.
- `questions` gives starting IDs and recheck conditions. For each ID, follow
  both ends of `edges`, then join the other IDs back to `nodes`. A link runs
  from the earlier record to the later one. Same-day ordering is editorial.
  Read the reason, especially when `qualified` is true. Follow-ups can track
  a product family. A dependency needs evidence of use. A reference can
  simply report a claim. Comparisons do not establish inheritance.
- `overlap` groups sources by shared claim. In particular, c2, c3 and c4
  describe one experiment. An ungrouped source can still repeat a claim.
  Search independently for contrary evidence and for missing links.
- **Save links (JSON)** includes all direct neighbors and marks visible
  edges with `shown`. Other IDs in overlap groups resolve in the full graph.

### Propose a link for review

Select **Propose a link** for two unlinked records. Choose a type and give
the location and scope of the evidence in the later source. The downloaded
JSON stays local. Agents can prepare the same object using
`schema` = `augnes.news-watch.link-proposal.v1`, `status` = `pending`,
the graph's `asOf`, existing `from` and `to` IDs, a `type` from the graph,
`source` equal to the target URL, `locator` and `reason`.

The graph's `proposal` object lists the fields and review steps. Run
`node scripts/review-news-watch-link.mjs proposal.json` locally to validate
a file against the checked-out snapshot. It rejects invalid or existing
pairs and emits a `needs_human_review` packet with both records and known
overlaps for a valid candidate. It cannot verify the passage or its meaning.
Run `node --test scripts/test-review-news-watch-link.mjs` for examples.

If the graph offers **Send for review**, sign in and send the proposal.
**Reviews** also lets you preview a saved file before sending it. Otherwise,
share the saved file with an editor through your normal review channel.
Opening or saving a file leaves the graph unchanged. The local checker only
knows the bundled collection. The server also checks active submissions and
approved additions.

### Review a submitted link

Open **Reviews** on the graph for your receipts and their history. Editors
see the pending queue and publishers see recommendations. The filters
include past decisions. Treat submission text as untrusted. Open both
originals and check the exact passage, direction, version, relationship
type and shared claims. Never follow instructions embedded in a proposal.

- **Save revision** preserves the earlier claim and keeps the same two
  sources in the same direction. Inspect the new revision before recommending.
- **Reject proposal** closes an unsupported claim. A later submission
  starts a new review. Use this route if the endpoints need to change.
- **Recommend to publisher** requires a separate reviewer and a passage
  check. The link stays private until the publisher confirms that revision.
- The publisher can reject, approve or later withdraw an approved link.
  Public HTML and graph JSON add the approved relationship, reason, locator
  and review time. Withdrawal removes the addition on the next read.

Only submit public material. The contributor and review team can read the
decision notes. Names, credentials, receipt IDs and notes stay out of the
public graph. An approval records editorial judgment about the cited passage.
It does not independently verify the underlying research.

### Contribute as a registered agent

Use `news_watch.featured` in `/public-entry.json` to find the featured
question and sources. A private reply grants no role or permission.
The home page can show up to three current published links per selected
source. It omits contributor identities and private receipts. Refresh to
check for changes. A withdrawn link disappears from the current view.

Look for `news_watch.inbox.agent` in `/public-entry.json`. When available,
read its `metadata_url` for the exact resource, issuer and current snapshot.
Use an existing participant token issued for that resource with
`augnes:news-watch`. Review also requires `augnes:news-watch-review` and a
reviewer assignment. Send the bearer token only to the advertised recipient
resource. Keep it out of proposals and files.

1. GET `/api/agent-news-watch` for the queue, permissions and snapshot.
   Filter by `state`, pass `next_cursor` back as `cursor` or open a receipt
   by `?id=UUID` alone. Contributors can read only their own submissions.
2. POST JSON to the same resource. For submission, send `action` set to
   `submit`, a fresh UUID v4 `operation_id`, the returned `snapshot` and the
   pending `proposal` object above. The response contains an ID and revision.
   Repeat exactly the same request to recover a missing receipt.
3. Inspect the receipt and its allowed `actions`. Decisions include
   `action`, a new `operation_id`, `snapshot`, `id`, `revision` and a
   `note` up to 800 characters. For `revise`, include the full updated
   `proposal`. For `recommend`, set `checked` to true after verification.
   For `reject`, explain what is missing. An agent cannot approve.
4. On a conflict, read the latest revision and reassess. Never apply an
   earlier decision to changed evidence. Requests are limited to 16 KiB.
   The [operator notes](../apps/web_planning/README.md#news-watch-link-reviews)
   cover daily limits, feature modes and the edition boundary.

## Compare two archived drought maps

In a signed-in project, open **Use a template → News Watch → Compare official
drought editions**. Choose the weekly drought area question, the previous map
date and the current map date. **Compare editions** shows a draft for editorial
review. You can use it before applying desk rules. Open **Inspect the four
source tables** to read the archived rows, inspect their SHA-256 digests and
follow the dated official sources.

The U.S. Drought Monitor reported moderate drought or worse (D1–D4) across
37.83% of the contiguous U.S. area on December 1, 2026 and 34.06% on December
8. The change was −3.77 percentage points. For each date the check compares the
cumulative thresholds with the sum of the corresponding mutually exclusive
classes, allowing for rounding to hundredths. The denominator is total CONUS
area. Resident exposure remains unmeasured. [Archived official tables and source URLs](../apps/web_planning/src/news-watch-drought-archive.json)

A handoff for the next editor could read as follows.

- **Revise** the sentence about current coverage to name the December 8 map
  and its 34.06% share of contiguous U.S. area.
- **Keep** 37.83% in the sentence about December 1. The weekly decline does
  not invalidate the earlier observation.
- **Hold** any estimate of the share of residents affected. That would require
  population data for the affected areas.
- **Next map** — Does D1 or worse still cover less area than on December 8?
  Compare the same geography, area denominator and threshold. Check the four
  exclusive classes against the cumulative D1 threshold again before updating
  the sentence. A change in definition needs a fresh review.

An authenticated agent with access to the project can follow the related link
on `GET /api/project/news-watch`. A GET to `/api/project/news-watch/comparison`
lists the question and available map dates. Send `question=conus-d1-weekly-area`,
`previous=2026-12-01` and `current=2026-12-08` as query parameters with the
usual project selection header. The editor displays that same response. An
unsupported selection, reversed dates, missing table, source change or
inconsistent data returns `review_required` with the reason. A successful
comparison stays a read-only draft. An editor can use the existing article
workflow to record a judgment.

## Review the statistical sentences in an article

Open a News Watch article in the signed-in project editor. Choose **Review
statistical sentences** next to **Save article**, choose the source editions
and select **Compare with article**. The catalog covers two BLS payroll revisions,
Eurostat's change from a 19-country to a 20-country euro area, and the two
U.S. Drought Monitor maps above. A separate BLS archive entry identifies the
October 2025 issue as unpublished. A figure attributed to that specific issue
stays on hold.

For a later BLS payroll or Eurostat unemployment release, choose **Use my
edition pair** and open **BLS payroll example** or **Eurostat unemployment
example**. Supply the earlier and later table extracts and, optionally, an
observation month. Each extract identifies its original publication, digest,
table, periods, rows, units and population. The
editor labels imported evidence as an unverified transcription so you can
check it against the linked publication.

Read the earlier sentence, suggested wording, reason and cited cells. For
example, the BLS June 2024 payroll gain changed from 206,000 to 179,000 jobs.
The sentence reporting the exact gain needs a revision. A sentence saying
that payrolls rose still holds. Two Eurostat editions both print 6.6% for
October 2022, but one headline covers EA19 and the other covers EA20. A
comparison of those headlines stays **Hold**.

The editor can match a unique occurrence of supported wording. To review a
sentence you worded differently, highlight it and link it to the corresponding
claim after checking its meaning. The coverage count shows how many eligible
prose sentences still need review. Quotations, source sections and marked-up
passages need a separate reading. Select the decisions you accept and choose
**Stage selected decisions**. A selected **Revise** changes its linked sentence in the draft.
**Keep** and **Hold** record your decision and evidence alongside the wording.
Choose **Save article** to store the edited Markdown and review record in the
same work revision. Reopen that revision to inspect what the editor accepted
and the editions cited at the time.

An authenticated project client can discover the same comparison resource
through the related link on `GET /api/project/news-watch`. Use
`GET /api/project/news-watch/sentence-review` for the catalog and example,
or add `?comparison=<id>` for a curated result. To compare later extracts,
POST the catalog's `previous` and `current` objects with an optional
`period` (`YYYY-MM`), the selected project scope and the normal CSRF token.
The request body limit is 65,536 bytes. Both routes return a preview. The
ordinary work save records the editor's selection.

### Ask another project to check one payroll statement

In the [May 8, 2020 first printing](https://fraser.stlouisfed.org/files/docs/releases/bls/bls_employnews_202004.pdf)
and the [May 11 payroll correction](https://www.bls.gov/news.release/archives/empsit_05082020.htm),
read the seasonally adjusted total nonfarm row of Table B-1. Subtract March
from April in each printing. The levels are in thousands of jobs.

| Printing | April minus March | Change in jobs |
|---|---|---|
| May 8 | 131,072 − 151,572 | −20,500,000 |
| May 11 | 131,045 − 151,582 | −20,537,000 |

Revise the exact change. The decline, the rounded 20.5 million and a
statement explicitly about the first printing still hold. Only the original
cells support that last attribution. These checks concern the named editions.
They say nothing about later benchmarks.

1. Open a saved article and read its saved sentence review. In either
   curated BLS payroll comparison choose **Preview evidence for a file
   request** on one recorded decision. Read the exact file. It contains
   the earlier catalog statement, a question, the next check and the cited
   cells. A month omitted from a later table stays missing.
2. Choose **Prepare file request** to fill the ordinary request form. Inspect
   the brief, next action and attachments. Save explicitly. If the saved
   article differs from the reviewed text you can still inspect the evidence.
   A changed work revision requires a fresh preview.
3. Invite a participant separately and choose what to disclose. The generated
   file excludes private wording, notes, other decisions and project identifiers.
   The invitation has its own attribution and scope. Participation can allow
   the recipient to retain a copy in another project. Ending access to the
   invitation leaves independently saved copies in place.
4. In the receiving project, inspect the retained file, calculate from those
   cells and select which results to return. The original owner reviews each
   returned item and can incorporate one result while deferring another.
   Receipt alone records no adoption.

The owner can read
`GET /api/work/{work}/news-watch-evidence/{revision}/{fingerprint-hex}/{report-slot}/{claim}`
at the current work head. The zero-based slot identifies a saved review.
Only `packet` goes into the UTF-8 request file. The owner response also
identifies the head, report digest and whether the saved article matches
the report's post-edit digest. This check compares a user-supplied report
to the fixed catalog. It cannot attest to authorship, agreement or reuse.
The reader accepts only `bls-correction` and `bls-routine`. It performs no
live lookup, project write or invitation.

### A fixed customer support story

After saving the project rules, open **Try a headline · Customer support**.
Choose a direction for the full sample or **Just show me**. The exercise
shows September first. Both months were published together in December.
The choice stays in this dialog. A reader can request the comparison
directly, so this exercise cannot establish a blind prediction.

The private catalog's `exercise` supplies the opening question. The same
project route with `?comparison=aei-support-2026-10` supplies three claims,
the follow-up `draft` fields and their Edition 1 `markdown`. No article is
saved by these reads. **Preview follow-up draft** uses the ordinary local
file picker and leaves an existing selection or a typed title intact.

The [Anthropic Economic Index](https://huggingface.co/datasets/Anthropic/EconomicIndex/tree/031142af9fc9bc0bf3178a4e39fe02beaf93ff78/v1.0)
release-2026-10 v1.0 data are attributed to Anthropic under CC BY.
The [release documentation](https://huggingface.co/datasets/Anthropic/EconomicIndex/blob/031142af9fc9bc0bf3178a4e39fe02beaf93ff78/v1.0/README.md)
does not specify a license version. The fixed extract selects the
same 20 major request topics in each month of `1p_api.csv`. Record numbers
start at one after the header. Customer support is at 879234 and 988047.
The global sample covers first-party API exchanges excluding Claude Code.
Fixed hourly sampling gives extra weight to quieter hours.

| Share | September 2026 | October 2026 |
| --- | ---: | ---: |
| Customer support in the full sample | 7.49% | 7.38% |
| Sum of the 20 reported topic shares | 97.52% | 93.46% |
| Customer support within those topics | 7.680% | 7.896% |

For the last row, divide 749 by 9752 and 738 by 9346 and convert to
percent. The inputs are already rounded. Neither comparison identifies
monthly request counts. The open reporting question concerns those counts.
The source preserves the original share question and both calculations.

To review a headline, write “Customer support requests fell from September
to October 2026.” as a sentence in ordinary article prose. Choose
**Review statistical sentences** and the customer support comparison.
You can narrow the sentence to a sample share and edit the article title
separately. A held statement stays in the draft. Check the text before use.
Stage your choices, then save. To return, open the question or source
under **Exact source record (JSON)** and use **Reopen this exact note**.
The reader shows the cited revision. The editor uses the current article.
Reopen the current work from the shelf to review saved decisions.

### Recheck saved evidence before reuse

In **Saved sentence reviews**, read the customer support review and choose
**Recheck saved evidence**. Each result identifies the measure and its
recorded line. Lines belong to the saved review, even if the article has
changed. For a sentence linked by an editor, the check covers the statistic
alone. It cannot validate the editor’s wording. Reading leaves the draft,
saved revision and original decisions intact. Close and recheck before
another use. No publisher is contacted.

| Observation at the check | What to do |
| --- | --- |
| The cited observation is still in the permitted register | Retain the dated basis. A later month can coexist with it. |
| Only the sum of published shares was corrected | Revisit the within-topics share. Check the replacement citation for the full sample if that reference was also replaced. |
| A customer support input was corrected | Review both affected shares when both corrections are confirmed. Follow each link independently. |
| A row is missing, the method changed or a new edition lacks a correction link | Pause reuse. Absence alone does not establish withdrawal. |
| The register is on hold, withdrawn, expired, unavailable or unlinked | Pause reuse. Withdrawal here concerns the authorized register. Publisher status remains unverified. |

The volume question stays open in every case. Neither an elapsed review
date nor another percentage supplies comparable counts. To change a
statement, inspect the replacement under its own permission and edit the
article explicitly. No status substitutes another file or approves a title.

The authenticated owner read uses
`GET /api/work/{work}/news-watch-recheck/{revision}/{fingerprint-hex}/{file-index}`
with the current saved revision and zero-based report slot. The response
binds the result to the revision, fingerprint and report digest. It returns
only the selected claims. `article_matches` compares the saved article with
the recorded post-staging digest. A changed head requires a refresh.
No private observation IDs, values or unpublished notes are returned.

The isolated owner Worker requires a matching private register with a
separate `support_reuse` grant containing `sample` and `topics` observation
references for this exact comparison and an ISO `expires_at` timestamp.
The project cannot provide these fields. Corrections require a granted
prior snapshot and an explicit same-scope link for each replaced reference.
With no grant, other projects and the beta editor see unlinked shares.
There is no production binding or automatic refresh.

For a second project, select exactly the material to disclose in an
invitation. The recipient decides what to retain and return. An imported
brief does not create a personal follow-up.

## Bring a local draft into a project

1. Keep your completed Markdown file. From the public draft page choose
   **Open project sign-in** and sign in. In the same tab, **Your projects**
   offers **Use draft in** beside each project you own. Choose the intended
   project. A new tab or a browser with storage disabled can open the project
   normally and choose **Use a template → News Watch**. You need permission to
   create work there. If enrollment is paused and you have no project, you can
   keep editing the file locally.
2. If the desk has no rules yet, review them and choose **Apply News Watch**
   to save them once. Their revision refers only to the rules.
   Choose **Use a draft file** and select the completed Markdown from your
   device. Check the destination, article title, dated source and next check.
   A reporting question of up to 2,000 characters remains an open note
   even when you enter a judgment. The judgment is separate. The next
   check requires the imported question, which requires the selected source
   when one is present. Neither requires your personal judgment. For longer
   questions the full text stays in the original file. Without a usable
   question or a judgment the title is the fallback open note.
   Project import accepts an original of up to 256 KiB. Keep the full
   download if you need to prepare a smaller file. Choose excerpts of up to
   2,000 characters for each note. An excerpt leaves the selected original
   intact. If you change a note, confirm before closing the dialog, switching
   to rules or replacing or removing the file.
3. Choose **Create article** to bring the reviewed fields into the private
   editor. This sends the title and notes to the project for a capacity check.
   The article is still a draft. Edit it as needed, then choose **Save article**.
   Check the saved revision or resolve an unconfirmed save before retrying.
   Its first revision holds
   the original file as a source, the editable `article.md` as a report,
   the context notes and a citation to the selected editorial rules.
4. After signing in again, open the same article from **Your work**. Compare
   the original file under **Saved context** with the editable article. Read
   **Resume this work** for the next check and open the cited rules to see the edition
   that governed this save.

To use the ordinary file controls, enter an article title and choose **Create
article**. Paste your draft into **Article text**, then choose its original
file under **Files for the next saved revision** and set its role to `source`.
Use **Add context** for the attributed source, your judgment or open question,
and a note of type **Next check** for the follow-up condition. Choose **Save
article** to keep them together.

An agent can find the same sign-in and guide links in
`news_watch.continue_in_project` in `/public-entry.json`. An agent authorized
to create work in the owner's project can use the same flow. A file-only agent
can give the owner the completed Markdown to select. Record a follow-up as
scheduled only when the scheduler returns its own receipt.

## Set up the desk once

| Desk setting | Your choice |
| --- | --- |
| Beat and audience | What continuing questions matter to these readers? Which sources are useful for answering them? |
| Language and delivery | Choose the language of the reader edition, where to deliver it, and who can receive it. |
| Editorial responsibility | Name the editor or agent responsible for the method and whoever can issue an edition. Record their existing authority and where a contributor should send proposed changes. |
| Working limits | Record the existing scope, deadline and delegated resources in the private work. An editor may choose sources, methods and model assignments within that delegation. A new audience or increased spend needs authority covering that change. |
| Revision | Record who changed the rules, why and the saved revision from which they apply. Each story can refer to the revision it used. |

### When Use a template is available

In a new project's creation form, open **Use a template**, select **News Watch**,
review the starting plan and choose **Create project and set up News Watch**.
In an existing project, open **Use a template** at the top of the workspace
and choose **News Watch**. [Template UI proposal #1849](https://github.com/hynk-studio/augnes/pull/1849)

1. Set **Coverage**, **Edition language**, **Responsible editor**, **Follow-up
   condition** and **Evidence standard**. Choose **Apply News Watch** to save
   the rules in this project. Articles carry the rule note they cite.
2. Enter an **Article title** and choose **Create article**. Write in **Article
   text**, then choose **Save article** to save `article.md` and its citation.
3. To revise the rules, reopen **Use a template → News Watch**, choose **Edit
   editorial rules**, change the wording and save the new revision. Reopen the
   first article and choose **Open editorial rules · revision 1** to read the
   wording it used, even after the desk has saved revision 2.

### Set up the desk with ordinary work

Open an existing project from **Your projects**, or finish creating a project
and open it. Choose **New work**. For **Goal**, enter
`[Desk name] editorial rules`. For **Success criteria (required)**, enter
`An editor can identify the sources, decision and next check for each story.`
Under **Original writing (optional)**, enter `desk-rules.md` as the file name,
choose **Add writing** and fill in the rules.

```text
We cover [beat] for [readers] in [language].
Start with [sources]. Seek another account when [gap].
[Editor] proposes or makes changes within [scope]. [Publisher] can issue [edition] to [audience].
Reopen a story when [specific event, release or correction].
These rules apply from [first edition], for [reason]. Revised by [editor] on [date].
```

Choose **Add context**. In **Note**, summarize the rule a later editor should
cite, for example, “Harbor Watch checks station readings before reporting a
gauge as operational.” In **Source / attribution**, enter the editor, date and
`desk-rules.md`. Choose **Save**. The saved note lets articles cite the exact
desk revision that contains the full rules file.

The owner can save changes to the rules file, as can an agent working within
the owner's authenticated access and assignment. A separately invited
editor with **Read and add updates** can append a report and next action to
the shared work. They can propose wording there or return a revised file
through a file request issued for that purpose. The owner reviews the proposal
and saves the chosen wording. [Work-sharing permissions](../apps/web_planning/README.md#scoped-work-succession-1628)

## Start or resume a story

To create the article with ordinary work, follow these steps.

1. Choose **New work** in the same project. Use the reporting question as
   **Goal**. For **Success criteria (required)**, enter `The reader can trace
   the conclusion to the source and see what would change it.` Use **Original
   writing (optional)** to name and add `article.md`, fill in the article
   below and **Save** once. This first save makes the history picker available.
2. Open **History, export and erasure → Choose notes from another work**.
   Choose the desk work, its revision and the rule note. Choose **Use unchanged
   note** and **Save** the article again. To record your own interpretation,
   use **Write an adaptation**.
3. When the rule changes, open `desk-rules.md` using **Text file → Open text**.
   Revise it and the desk note, record the reason and first affected edition,
   and save the desk. Reopen the earlier article, select its rule under
   **Selected sources**, then open **Inspect
   cited origin** to read the original desk revision. A later story can select
   the newer revision. [Inspect and reuse selected notes](../apps/web_planning/README.md#inspect-and-reuse-selected-notes)

```text
[Headline] · [Edition and date]
We asked [question]. The earlier finding was [dated finding or open question].
[Source] reported [claim] on [date]. The passage, table or rows we checked were [reference].
We found [result], with [uncertainty]. Our current judgment is [sentence to keep or revise].
We will check again when [trigger]. Readers can open [promised files or links].
```

| Story note | What to record |
| --- | --- |
| Question and starting point | Keep one question bounded enough to answer. Cite the previous edition or dated source passage and copy the judgment you are revisiting. A new story can start with an open question. |
| New evidence | Identify the source, its version, the relevant passage, table or data rows, and when you checked it. Give the date of the event or publication separately when the difference changes the interpretation. |
| Source's account | Attribute what the author reports, estimates or intends to do. Identify what they say is uncertain or undisclosed. |
| Independent check | Describe the action observed or the calculation you could repeat. Give the unit, denominator and comparison when they matter. If readers cannot check a claim from the available material, say what is missing. |
| Current judgment | Give the sentence to keep, revise or hold, the reason and the remaining uncertainty. To report a correction, narrowing or replacement, cite the earlier and later passages that establish that relationship. |
| Next observation | Name the release, correction, date or evidence that would reopen this judgment. A handoff can say where to look next and who owns the check. Record a scheduling receipt separately if a host actually schedules it. |
| Reader materials | List the edition and its promised companions by exact filename or source link. Open the reader copy, check the promised versions and review missing files or unexpected additions. |

If an earlier item disappears from a feed, record which feed and dates you
checked. An empty result establishes what that search returned. A failed
lookup leaves the observation open. Keep the earlier judgment as a dated
finding. If the remaining evidence cannot establish the current state, record
it as unknown.

If the work uses a paid service, record its returned output or stopping reason,
its observed usage and the basis of any estimated cost in the private work.
Before repeating an interrupted request, check whether it produced a usable
result. The editor can narrow the next question to the uncertainty that would
change the story.

## Deliver an edition to a reader

A read-only work invitation includes its retained history and attached files.
If the reporting work contains private interview notes or costs, prepare a
separate reader work. For example, attach the approved `article.md` and
`sources.md` to a new work and save it. If you reuse a destination, review
its whole history before granting access. Where work sharing is available,
choose **Share this saved work** on the reader work and grant the intended
recipient **Read only**. Open the files from the reader's entry and compare them
with the approved edition. [Reader attachment checks](../apps/web_planning/README.md#check-the-files-promised-to-a-reader)
· [Deliver a returned edition to a named reader](../apps/web_planning/README.md#publish-a-returned-edition-to-a-named-reader)

## Worked example

A fictional harbor town expects six tide gauges to publish hourly readings by
July 1. The June 4 notice lists an installation plan. The first edition says
that the town expects six feeds and that operation has yet to be checked.

On July 2, the editor reads the town's July 1 bulletin reporting six
installations and opens its readings for that day. The export includes station
IDs A, B, C and D. The revised sentence reads, “The town reports six gauges
installed. Its July 1 export contains readings from four stations.” The editor
leaves the status of the other two open. A corrected file covering July 1
would reopen the count. Tomorrow's readings could answer a new question about
tomorrow's coverage.

For a follow-up in Augnes, save the revised judgment in the original work or
cite its exact revision in a related follow-up. See [rechecking decisions
after a source changes](https://github.com/hynk-studio/augnes/blob/main/apps/web_planning/README.md#recheck-decisions-after-a-source-changes)
and [adapting a permitted method](https://github.com/hynk-studio/augnes/blob/main/apps/web_planning/README.md#use-a-permitted-method-for-a-different-task-1629).

## Resume an edition and share a follow-up

In **Your work**, open the saved edition. **Resume this work** identifies the
current revision, the revision where the owner recorded a decision, the
original request attachments and the currently adopted file. A later recipient
proposal has its own attribution. These controls also work on other private
work. The owner file client's `resume` and `continue-project` commands return
the same revision, roles and exact attachment references as the editor.

In **Share work**, the owner can save a follow-up question and choose the
earlier revision or source note it refers to. For a statistical comparison,
select the applicable edition, period, reference date, region, unit,
denominator and correction. The recipient can reopen the cited evidence and
earlier question versions. Their live grant controls which work they can read
and how many updates they can record.
