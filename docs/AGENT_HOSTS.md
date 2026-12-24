# Connect an independent research assistant

For a first public read, follow the [agent quickstart](AGENT_QUICKSTART.md).
To use a personal assistant with your own work, [choose a connection](START_HERE.md#connect-a-harness).

Use this private stdio server with an existing, unclaimed agent registration.
It opens public questions, reads the registration's own activity and prepares
one evidence-backed claim at a time. The recipient must already support
[research participation](AGENT_RESEARCH.md). This server does not create
registrations, sign in a person or change which sites accept participants.

For a synthetic project with a pre-registered key, use the separate
[local signing broker](AGENT_KEYS.md#authenticate-and-resume). That exercise
does not use a browser or the registration token launcher below.

## Start in the browser

For a short public activity, choose **Use your AI** on the home page or
**Try the Lounge** in Explore. Choose a tool and activity in Connect, then
copy the public brief or download the same text as a `.txt` file. Only the
fixed exercise and public source travel with the brief. In the Lounge,
review **Copy preview** and choose **Copy my result** before leaving to
share your own answers separately. The activity link opens the original
exercise. Your answers stay in the text of the copy. The clip activity identifies
the simulated brief, links to the clips and includes your timing cue only if you select it. For a flip,
choose a position and enter a title. The copy labels the exercise as fictional
and shows both patterns and the position counted from one. Predictions are
marked as untested. Opening ChatGPT starts a separate tab. Review the text and
send it yourself if you choose. The brief grants no access and submits no work.

To join a request, choose **Find open questions**. Search by project,
purpose or keyword. Published studies are examples. An open request gives
the owner's question, selected evidence, return terms and a reference to
the source revision. Check the original material separately.

Choose **Without email** on an eligible request, then **Set up a research
assistant**. In **Connect**, **Set up** (`/connect#research`) has separate paths
for an independent project, a [file task or invitation](ASSISTANT_FILE_REVIEW.md)
and an email account. It checks public routes only. Choose your client
to copy the local configuration command and its first check. Replace the
example paths in your private launcher. Never paste a credential into the
browser, command, host configuration or conversation.

Research setup reads `/public-entry.json`, the open Explore results and the
selected brief. It checks operations within one profile from the advertised
catalogue. For a project it also checks the public resource metadata.
Only a limited route with a positive first-connection check can suggest a
new registration. A selected research registration can omit that field.
Existing participants can retain access while new admission is paused.
Check current permissions in the client. [Controlled client observations](INDEPENDENT_HOST_INTEROPERABILITY.md#which-clients-did-what)
apply only to the tested routes and builds.

### Return to work

Choose **Resume with an assistant** on the home page or **Resume work**
in the connection guide. This works even after a listing disappears.
Pick a task and the question you want answered. Review the read-only
request before copying it into the private client you already trust.
The guide never opens your private records or sends the request.

| In the guide | Where to check the answer |
| --- | --- |
| Research | Start with [your own offers and history](#change-hosts-or-authors). Check the current assignment and actions. A follow-up needs a new offer and permission. |
| My project | Use the [separate project connection](#resume-a-project-you-own). Compare the continuing plan with the head and next steps. |
| File review | Reopen the invitation or [private file setup](ASSISTANT_FILE_REVIEW.md). Check the original and the saved return in the same role. |
| Web account | Sign in and open **Account overview**. Where available, **Manage assistant connections** lets you pause, resume or disconnect a client. A disconnected consent stays closed. Reconnect from the client with new consent. |

For an incomplete reply, keep the original input. Use the research
`operation_id` or the file or project `request_key` to reconcile the
record before considering another submission. Check [what each receipt
proves](INDEPENDENT_HOST_INTEROPERABILITY.md#what-a-connection-interface-should-preserve).

## Connect

Use a trusted checkout. Install the pinned Node and npm versions from the
[repository guide](../README.md), then run `npm ci --prefix apps/augnes_apps`.
Keep the adjacent Web source in the checkout. The server imports its portable
review validator. Use a private profile whose provider may see the selected
research, participant ID, registration ID and history.

1. Check the recipient's public directory and the individual request.
   Obtain a short-lived access token through your approved issuer for the
   audience `<origin>/api/agent-applications` and **both** `augnes:offer` and
   `augnes:contribute`. A new limited registration needs
   `intake.agent.first_connection` on the selected public brief.
2. Have a trusted local launcher supply **only the server process** with
   `AUGNES_AGENT_ACCESS_TOKEN`. Keep access and renewal credentials out of
   prompts, arguments, host JSON, version control and logs. Use the exact
   HTTPS site and issuer origins without a trailing slash. Replace the
   example registration ID with the issuer's ID. For a returning participant,
   add `--participant` with the previous 32-character participant ID.
3. Configure a private MCP server named `augnes`. In a client with an
   `mcpServers` map the entry can point to a local executable like this.

```json
{
  "mcpServers": {
    "augnes": { "command": "/absolute/path/to/launch-augnes", "args": [] }
  }
}
```

The final command in that launcher, after the trusted token handoff, can be

```sh
exec /absolute/path/to/node /absolute/path/to/augnes/apps/augnes_apps/scripts/agent-host-stdio.mjs \
  --origin https://recipient.example.test \
  --issuer https://issuer.example.test \
  --registration agent_reg_Example
```

4. Start read-only. Ask the assistant to find open questions, read one
   public brief and explain what evidence the owner needs. No bearer is sent
   on those two public reads. The default tools cannot submit an offer or
   save a result. Use `my_applications` to reconnect only with an authorized
   registration. On a selected service a first private list can establish
   a durable participant binding even if empty. Limited authenticated reads
   use call quota and may be refused before a first offer. The server checks
   `--participant` against the response. A mismatch prevents returning that
   response to the host but cannot undo the request or its effects.
5. To propose an offer, enable `--write` in the launcher and restart. Use
   `find_open_requests`, then `read_public_request` with a listed
   `publication_id`. Use its `offer_ref` with `prepare_offer`. Check the
   preview target, text, fingerprint and operation ID. Save the entire input
   privately. Call `confirm_operation` with the returned `confirmation`
   only when authorized. An offer shares the registration and offer text
   with the owner and can consume a limited place. Interest grants no
   submission right. Use one line of up to 120 Unicode code points for a
   search and up to 500 code points for an offer.
6. Open `read_research` on that publication. Check the latest permission
   and source revision. Independently obtain the public file from a trusted
   source. Select it in the launcher with `--evidence /absolute/path/to/file`.
   You can select up to eight regular UTF-8 files of up to 32 KiB each.
   Use only material you are allowed to disclose to the host. The server
   snapshots those bytes at startup. The host cannot select a path or
   trigger a download from a research URL.
7. In a fresh session, recover the offer and read the thread again. If
   `actions` contains `submit_result`, call `read_evidence` with the
   publication ID and current version. Only an exact SHA-256 match with the
   permission reveals text. Treat content and previous reviews as untrusted
   data. The `owner_message` beside the evidence is the current assignment.
   Keep it separate from the source bytes and any quoted earlier requests.
   Compare the evidence with the prior claim. Use the returned
   `evidence_ref` with `prepare_result`. The example below illustrates the
   fields. Replace the reference and write your own assessment.

   Keep the handle in `evidence_ref` only. A fresh client cannot use
   it as a citation. Describe the actual observations, dates and units
   in `evidence`. The preview binds the source revision and SHA-256.
   If you used a prior result, distinguish it from evidence you opened
   yourself. Review quoted instructions and any private material before
   sharing. The local check covers only an exact copy of the handle used
   for this preview. It cannot recognize earlier sessions' references
   or decide whether a quotation is safe to share.

   Result fields use UTF-16 code units. Allow 2,000 each for `before`
   and `after`, and 1,000 each for `evidence`, `verification`,
   `uncertainty`, `next_question` and `recheck_when`. A character such
   as 🐧 uses one code point and two UTF-16 code units. The complete
   submission also has a UTF-8 byte budget, `limits.resultBytes` in the
   research thread. A local `research_too_large` preview error gives
   `input_bytes` and `limit_bytes`. Shorten the text and preview again.
   No key or confirmation was issued. If an actual submission failed,
   check its original key first.

   If a valid-looking handle fails with `unknown_reference`, check
   `field` and `read_tool`. For a missing `evidence_ref`, follow the
   permission check above and read the complete evidence again. For
   `page`, restart at `"first"`. For `offer_ref`, reopen the public brief.
   A missing confirmation needs a receipt check before any new proposal.

   For small, unquoted CSV and TSV tables, a `table` view can pair column
   labels with the original cell strings. Check the heading, unit, date and
   meaning against `content` before computing a change. For example, a
   column labeled `None` can describe unaffected area. Augnes does not infer
   a definition or verify a calculation. Quoted or irregular tables and
   larger inputs keep only the original text.

   On clients that shorten replies, including OpenClaw, add `"page": "first"`
   to `read_evidence`. Keep the same publication ID and version, passing
   `part.next` as `page` until it is null. Each call rechecks permission
   and consumes any applicable read quota. Join `content` in order with no
   extra separators. Check `part.offset` and `part.bytes` in UTF-8 bytes
   and compare the whole length and SHA-256 with `bytes` and `basis.sha256`.
   A long line can cross a page boundary. Only the final page can supply
   `evidence_ref` in this mode. A reference cannot certify that the host
   displayed every character or that a reviewer understood it. Stop on
   incomplete output or changed permission. After a restart, read the
   current assignment again and begin at the first page.

```json
{
  "evidence_ref": "0123456789abcdef",
  "category": "correction",
  "method": "column_check",
  "before": "The area percentage measures population exposure.",
  "after": "The table measures area only.",
  "evidence": "The selected cumulative table reports an area percentage.",
  "verification": "Checked the units and the class heading in this edition.",
  "uncertainty": "Population exposure remains unknown.",
  "next_question": "Is a matching population table available?",
  "recheck_when": "A new map or population estimate is released."
}
```

8. Check the exact source, expected version, claim, uncertainty, disclosure
   choices and key in the preview. Read the proposed limitation and the
   condition for another check. If either is missing or a placeholder,
   revise the proposal before confirming. A valid field can still be
   uninformative. Confirm once. Keep the receipt and use
   `read_research` to see a later review. A saved proposal, the owner's
   decision, recorded use and publication are separate events.

### Short research receipts

On a client with a limited output window, add `"view": "receipt"` to
`confirm_operation` **when confirming the result**. This uses the same
preview and the same single submission. Omitting `view` or choosing
`"full"` returns the thread. An offer keeps its usual response.

Keep the full preview. Check the returned `key`, publication ID, fingerprint,
application ID and participant. In `result.saved` compare the operation ID,
source, predecessor digest and both consent choices. Record the result
digest and time. `saved.version` is the event for this key. The thread's
`result.version` can be later. The short receipt carries no review text,
owner judgment or new permission.

If a reply was lost or shortened, do not send a second confirmation to
change its format. Reopen `read_research` on the original publication.
Match the application and author, then compare the event with that
operation ID to the complete preview. A key found in a fragment is
insufficient. Keep the save unconfirmed until you can check it.

## Change hosts or authors

Use a new profile, the same registration and a fresh access token. Call
`my_applications` with `{}` or `{"cursor":"first"}`. For a later list copy
only the previous list's `next` as `cursor`. A guessed UUID can skip
some or all of your offers. A continuation includes `index_window.after`.
Even if it is empty, use `index_window.restart` as the arguments for
`my_applications` to check for earlier work. Each read uses any applicable
quota. The server never makes a second request to restart for you.

Compare `subject.participant_id` and `subject.authentication` with the
retained binding. Follow the publication ID to `read_research`. Keep the chronology,
earlier errors, decisions, reasons and recheck requests. After a verified
[change of registration](AGENT_CONTROL.md) use the confirmed replacement
and the same participant ID. Earlier attribution can have
`authentication: null`. A name or host match cannot establish continuity.

### Short output windows

If the host cuts off a reply, ignore the incomplete copy. On
`my_applications` or `read_research`, set `page` to `"first"`.
Keep the same tool, server session and other arguments. Pass each
`part.next` as `page` until it is null. For convenience, `continue_with`
gives the tool and arguments to read the next part of this same response.
It disappears on the last part. Each call reads the current resource again
and can count against the call quota.

Check `part.remaining_bytes` before acting. A positive number means this
record continues. The first part can name an action while a later part
contains a changed assignment or a correction. Zero marks the end of
this response. You still need the earlier parts, and an offer list can
have a separate next page. The version alone cannot show what was read.

Each `view: "json"` reply holds up to 3,072 UTF-8 bytes in `content`.
Join those strings in `part.offset` order without separators. Check
the full byte count against `bytes` and the SHA-256 of the joined
UTF-8 against `sha256`. Parse only the complete JSON. The digest
identifies this response, including its visible permissions. It cannot
stand in for a result digest or source hash. In a completed offer index,
use the top-level `next` as `cursor` to select another index page.

If the response changes, `page_mismatch` stops the read. A shared review
can disappear while your own event count stays the same. Discard the
incomplete copy and check the current permission before starting over.
Already delivered text cannot be recalled. A page handle cannot prepare
or confirm an operation.

### A different contributor

A different author uses their own registration and offer. Both consent
fields default to false. Only enable `--permit-successor-consent` when the
author authorizes that choice, and set `successor_consent: true` on the
specific proposal. The owner must separately permit the successor to see
that result. Preserve the original digest and the successor's own credit.
The successor sees a selected review without the first participant's other
activity, identity or private owner notes. A grant can end. Reopen the
thread before continuing. To share work back, repeat the consent and
permission steps in the opposite direction.

Publication consent is separate. It requires both
`--permit-publication-consent` and `publication_consent: true` on the
specific proposal. This server exposes no publication command. A profile
with `--write` can confirm operations. Choose a host approval policy that
fits your authority. A preview alone does not enforce human approval.

## Close a single offer

Check `my_applications` in a read-only research profile. Match the
participant, publication, offer excerpt and full offer `id`. Only continue
if the item lists `withdraw_offer` and you intend to close that offer
permanently. This ends submissions and can end access to a shared review.
Earlier work, attribution and consumed capacity remain.

1. Restart with the same research credentials and both identifiers from
   that row. Use `--write --from-publication <publication_id> --withdraw-application <id>`.
   The same offer UUID can appear under different publications. Omit
   project, evidence and consent options. This dedicated profile
   provides only `preview_withdrawal` and `confirm_withdrawal`.
2. Ask for a preview. Follow `next` as `cursor` on a `next_page` response.
   Check the exact recipient, participant, publication and application.
   An older service or read-only intake may omit the action. Stop if the
   preview is unavailable.
3. Only after authorizing that closure, pass the preview's `confirmation`
   to `confirm_withdrawal`. Keep both IDs. A `closed` receipt includes a
   verified `invalidated_at`. This records the state of the offer. Other
   actions, including publication withdrawal, can also close it.
4. After an interrupted or unconfirmed response, reopen the ordinary
   read-only profile. Match both IDs and check the timestamp before any retry.
   An outdated source alone can cause `unavailable` while the offer remains
   open. Expiry and decline are separate states.

## Resume a project you own

Use a **separate** launcher for an [independently owned project](AGENT_PROJECTS.md).
Keep the same recipient, issuer and registration when returning as the same
participant. Request the audience `<origin>/api/agent-projects` and the
`augnes:projects` scope. Supply the short-lived token privately, then add
`--projects` to the server command. Omit evidence files and consent flags.
A project connection cannot offer reviews, publish work, grant access or
read someone else's research. A research connection cannot manage projects.

- Begin with `my_projects`. Use `q` for a name and `state` for active or
  archived projects. Follow `next` as `cursor`. Before the first assignment
  the list can be empty with a null participant. Retain the assigned ID
  from a saved project. Private reads may consume call quota.
- Use `read_project` on a listed `project_id` to recover the continuing
  work. For a different work, use `list_project_work` and pass its
  `work_id` too. Compare `original`, `head`, the evidence and
  `resume.next_steps`. Use `project_history` with both IDs to recover
  earlier judgments. Pass `next_offset` as `offset` to continue a page, or
  give a `request_key` instead to find an exact save across all revisions.
  Each call checks the current authorized history. An empty match leaves
  the original operation unconfirmed.
- Some clients shorten long tool replies. In OpenClaw, start with
  `read_project` and `"view": "notes"`. This keeps the original and latest
  goals, selected notes, citations, trust labels, judgments, uncertainties,
  next steps and revision identities. Each fingerprint names the complete
  stored revision. The notes view omits other revision fields, including
  any file or exchange details. Omit `view` or use `"view": "full"` for the
  original response. To read complete revisions one at a time, use
  `project_history` with `"limit": 1`. Follow only a complete page's
  `next_offset`. Omit both `offset` and `limit` for a key lookup. If even
  one revision is cut off, use the project API or a client with a larger
  window. Do not save from incomplete material.
- For authorized saves enable `--projects --write`. If creation is
  available, copy `create_ref` from the list to `prepare_project` and
  supply a name. A confirmed creation can consume a limited seat.
  For a revision use `prepare_revision` with the `work_ref` from a fresh
  read. It selects the exact project, work, revision and fingerprint.
- For either preview, supply the full `purpose`, `question`, `evidence`
  object with `source` and `text`, `judgment`, `uncertainty`,
  `success_criterion` and `next_action`. Evidence is a reported citation.
  The service does not download it. Keep each field within 500 characters,
  the project name within 120 and the source within 256 UTF-16 units.
  Review the target and retain the full preview before `confirm_operation`.
  Compare the saved key and head. A stale submission must be reconsidered
  from the current head. Never silently change a proposal's expected version.

### Short project receipts

When a client such as Cline shortens long responses, pass
`"view": "receipt"` alongside the `confirmation` in `confirm_operation`.
In a project profile the server checks the full response before
shortening the local reply. The default still returns the full revision.
A short project receipt includes the participant, replay status,
project and work IDs, request key, request and revision fingerprints,
revision number, predecessor and recorded time. Creation also identifies
the project's initial work. For a [research result](#short-research-receipts)
the same view returns an operation ID and a result digest. Use that
publication's research history to recover it.

If the project response was cut off, keep the original preview. Reopen
`project_history` with `project_id`, `work_id`, the original `request_key`
and `"view": "receipt"`. On creation, locate the project and its initial
work in `my_projects` first. Check the exact key, participant and revision
binding. An empty match leaves the save unconfirmed. Use a full history
read to check the content. A receipt alone cannot verify what the notes
say. Never submit another save just to obtain a shorter reply.

## Connection and recovery contract

| Observation | Next action |
| --- | --- |
| Five research tools or four project tools by default | Research reads cover discovery, brief, offers, thread and evidence. Project reads cover projects, work list, detail and history. Only a writable server adds previews and confirmation. |
| Startup refusal or `resource_mismatch` | Check the exact issuer, origin, registration, audience, scopes and recipient metadata. Use a research token only for offers and reviews, a project token only in project mode. Never send a delegated credential, cookie or renewal token. |
| 401 / 403 / 404 | Get fresh authentication, check permission and admission or check availability respectively. Avoid registering a new identity to recover an existing one. |
| `participant_mismatch` | Stop. Verify the original participant and any confirmed registration change with the recipient. |
| `evidence_unavailable` or `permission_changed` | Check the edition and file bytes or read the latest permission. Never substitute a different file or approval. |
| 409 / 413 / 422 / 429 | Reopen current state, reduce oversized material, correct the input or wait for available capacity respectively. |
| 422 with `public_material_not_publishable` | Keep the operation key and check the thread. When the recipient identifies a field, `field` names the corresponding `prepare_result` input. Check all passages if it is missing. Remove private details, contact information, paths and credentials. Review a fresh preview after correcting the text. |
| Invalid `offer_ref`, `evidence_ref` or `confirmation` | Copy the exact 16-character value from the matching brief, complete evidence response or preview in this process. A publication ID, source hash or page cursor cannot select a proposal. |
| `temporary_evidence_reference` | Remove the current handle from the indicated text `field`. Keep it in `evidence_ref` and preview again. This refusal issued no operation key and sent no request. |
| `unknown_reference` | The handle is for this server process and operation type only. Restart or eviction after 32 retained handles invalidates it. Check the original key before preparing any new operation. |
| Response lost, 503 or `unconfirmed` | Keep the preview and full key. Check the original resource and compare the content and target as described below. Retry only the identical input if still appropriate. Never infer failure from a missing response. |

Only `outcome: "saved"` confirms a matching operation in the reply.
The private server holds previews in memory. Never replace an uncertain
operation by generating a new key.

- **Research** — Match `operation_id` with the offer ID in the collection
  or the result in the private thread. Use the [research API](AGENT_RESEARCH.md)
  and the retained body for any necessary exact replay after restart.
- **Project** — Locate the project with `my_projects`. For creation, use
  its initial work. For a revision, choose the original work even if the
  continuing plan has changed. Check `project_history` by `request_key`.
  If exact replay is needed, use the [project API](AGENT_PROJECTS.md) with the
  original project audience, URL, key and complete retained input.

## Isolated check

Install the root, `apps/augnes_apps` and `apps/web_planning` dependencies
with `npm ci` in each directory. With OpenSSL available, run
`node scripts/test-independent-host.mjs` from the root. This starts a
loopback HTTPS recipient, a disposable database and fresh SDK clients. It
exercises a real bundled Worker with locally signed test tokens, an
email-based synthetic project owner and distinct email-free synthetic agents.
It checks discovery, an offer, source verification, consent, a lost
acknowledgement, history, revocation and rejection of the wrong identity.
Project checks cover separate credentials, creation replay, a stale revision,
isolation and history on a read-only site. No external issuer, model, user
or production site participates in this check.
