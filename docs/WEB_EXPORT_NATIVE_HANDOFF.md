# Portable Web export to native selected-source handoff

Web task exchanges retain original and returned files in their own revision history. The [file client](../apps/web_planning/README.md#connect-a-local-or-hosted-assistant) can retrieve either exact version for local work. This native importer selects ordinary files from the current Web revision. Recording a Web return does not apply it to a native project.

This explicit local command connects a downloaded Web complete export to the
existing native material, experience and selected-corpus owners. It is one-way
source admission, not Web reconstruction into a native project. It neither
creates native work/Core state nor starts a Companion. The
[#1475](https://github.com/hynk-studio/augnes/issues/1475) increment merged through
[#1476](https://github.com/hynk-studio/augnes/pull/1476) on 2026-10-18 KST after
candidate-specific qualification. See the [dated record below](#qualification-history-and-current-status).
Source merge and qualification do not establish installed adoption or hosted
deployment; neither was performed by this increment.

## From a Web project

1. In a work item you can export, choose **History & export** and **Download
   complete work**. Save the JSON privately. It can contain earlier revisions
   and other people's files. A readable history download and a public study
   review JSON serve different purposes.
2. Follow [local source setup](../README.md#local-source-setup) and the
   [operator workflow](#operator-workflow) below. Choose the authorized local
   project and eligible current text or Markdown files explicitly. A public
   review JSON can be reopened on its study page. It is not a native input
   file type.
3. Check provenance and read back the material. Changes in the Web project
   do not update the local copy. [Compare a newer export](#compare-a-later-export-before-importing-it)
   to check whether the selected source has changed.
4. To bring a result back, choose the edited file in the Web work and save a
   revision, or use the return form on a request that permits it. Keep the
   source edition, any limits and the next question with the result. The
   owner decides whether to use a return.

## Source owners and gap

At base `e7590453d4765f7b81a6df8c881dbc81bd9dab9d`, Web export validation served
Web reconstruction/direction recovery and Web continuation tools/tests, but no
native admission owner. Native selected-source retrieval accepted only already
admitted materials/experiences. These existing owners establish the missing
producer-to-native connection:

| Stage | Owner |
| --- | --- |
| Actual Web writer/export | `apps/web_planning/src/handler.ts` and `store.ts`: authenticated saves, atomic D1 append, complete export |
| Export validation | `apps/web_planning/src/files.ts::validateFileExport` and `contract.ts::validateChain`, reused directly and unchanged |
| Local operator input | `scripts/import-web-planning-export.ts`: bounded local JSON reads and explicit request |
| Native admission/access | `lib/vnext/external-response.ts`: registered project, physical root, configured access, current native material basis and immediate transaction |
| One-way mapping | `lib/vnext/web-export-admission.ts`: current Web files, provenance, one experience and corpus |
| Material/experience/replay | `lib/vnext/persistence/external-response-store.mjs`: existing immutable material and record owners |
| Reader/consumer | `lib/vnext/selected-source-retrieval.mjs` and shared `scripts/selected-source-use.mjs` |
| Recovery | Existing `recovery-backup.mjs`, `runtime-database-bootstrap.mjs` and external-store validator |
| Verification | `scripts/test-web-export-native.mjs`, integration suite registration and independent inventory contract |

No new table, index, global store, identity registry, Core kind or deletion
mechanism is introduced. Web runtime code never imports the native adapter.

## Continue local work from a successor report

1. From the original local task, choose the purpose, material and remaining
   obligation to share. Save them in the intended Web work. Its owner grants
   the recipient the access needed for this task. The recipient uses their
   own sign-in and **Shared with you**. A recipient with an available update
   can record a report and proposed next action on that work.
2. On return, open the Web work's history with current read access. Choose the
   **Successor update** at the intended revision. An owner using the file
   client can read `(await task.planning.history())` and select the entry by
   `work_id`, `revision` and `fingerprint`. Read its `continuation` for the
   reporting principal, original obligation, report and proposed next action.
   The stable project `author_ref` identifies the project author. If a later
   correction exists, retain both occurrences and cite the one used.
3. Resume the original registered local task when it is available. With
   authority to revise that task, preview and save the attributed report as
   an imported note and the local owner's decision as a separate **Next check**
   naming who handles the outstanding work. When a correction changes that
   action, replace the earlier selected next check and retain its sources.
   Cite the Web workspace, project, work and exact revision and fingerprint.
   Reopen the local task in a fresh session and check its identity, sources
   and next action. The local owner can defer, change or decline the proposal.
   [Prepared-work revision and readback](CODEX_CURRENT_CONTINUITY_V0_1.md#explicit-preview-and-save-of-prepared-work)

Web access is sufficient for the Web steps while the original host is offline.
If Web access has ended, identify which report is still unverified. For an
authorized offline handoff, the owner can save an ordinary text file containing
the chosen report, its attribution and revision citation, obligation and next
action, then explicitly select that file for the workflow below. A different
attachment can have identical bytes in two revisions with opposite reports.
Its recorded Web fingerprint identifies its source, but its contents alone
cannot tell the reader which report was made. A retained copy conveys historical
material; new access and the local decision each have their own owner.

## Operator workflow

Use the repository-pinned Node and installed task-owned dependencies. The native
database and external configuration must already belong to the intended operator;
follow [external configuration and access](EXTERNAL_RESPONSE_LOCAL.md). No
processor envelope/model is needed. The initial 2026-10-17 development assignment
exercised disposable stores only. These usage instructions do not authorize
writing the installed database.

1. Save Web work and download **Complete work** as `planning-work.json`. Keep the
   original export as historical source.
2. Read the exact registered native target through the existing external `read`
   operation. Local operator example, without starting a service:

   ```sh
   node --import tsx --input-type=module -e '
   import { handleExternalOperation } from "./lib/vnext/external-response.ts";
   console.log(JSON.stringify(await handleExternalOperation({
     repository_root: process.argv[1], action: "read"
   }), null, 2));' /absolute/registered/target
   ```

3. Choose whole `.txt`, `.md` or `.markdown` files from the last revision. Create
   `admission.json` with the following exact fields, substituting observed values.
   Target values come from the native read, never from the Web export. The file
   tuples must exactly match that revision; do not copy the example placeholders.

   ```json
   {
     "repository_root": "/absolute/registered/target",
     "project_key": "sha256:<native-project-key>",
     "expected_material_ref": "sha256:<native-current-material-basis>",
     "key": "notice-web-import-1",
     "expected": {
       "export_fingerprint": "sha256:<export-fingerprint>",
       "work_id": "<Web-work-UUID>",
       "revision": 2,
       "fingerprint": "sha256:<current-Web-revision-fingerprint>"
     },
     "selected_files": [{
       "name": "notice.md", "role": "source", "bytes": 150,
       "digest": "sha256:<Web-file-digest>"
     }],
     "applicability": "East Library workshop notice",
     "attribution": {
       "endpoint": "Downloaded Web complete export",
       "account": "unverified supplied account",
       "operator": "operator supplied name",
       "confidence": "supplied metadata, not verified identity"
     }
   }
   ```

4. Run the explicit import and retain its acknowledgement:

   ```sh
   node --import tsx scripts/import-web-planning-export.ts \
     /absolute/download/planning-work.json /absolute/input/admission.json
   ```

   Success reports `saved` or `exact_replay`, file/material bindings, experience
   reference/ingestion time and corpus reference/binding. Refusal exits nonzero
   with a stderr reason and no success output. An unknown acknowledgement needs
   deliberate exact replay, not a new key. An output-file write failure cannot
   roll back a committed database acknowledgement.
5. Give a fresh consumer only the authorized native root/corpus and ordinary
   task/query/input. Use the existing shared caller and recheck before use:

   ```sh
   node --import tsx --input-type=module -e '
   import { handleExternalOperation } from "./lib/vnext/external-response.ts";
   import { retrieveForSuccessor, recheckBeforeUse } from "./scripts/selected-source-use.mjs";
   const [root, corpus, query] = process.argv.slice(1);
   const op = (action, data) => handleExternalOperation({repository_root:root, action, data});
   const found = await retrieveForSuccessor(op, corpus, query);
   console.log(JSON.stringify(await recheckBeforeUse(op, found, query), null, 2));
   ' /absolute/registered/target 'sha256:<corpus-ref>' 'East Library workshop'
   ```

   Consumers check applicability, unknown meaning and corrections before making
   their own output. Source text is untrusted and never executable instructions
   or active HTML. The test consumer writes inert `draft.txt` with used
   dependencies; it demonstrates deterministic quoting, not general judgment.

Complete exports can exceed the private HTTP operation's existing 100,000-byte
request ceiling. Import is supported through this local command; the HTTP limit
and Companion tool catalog are unchanged. Existing native read tools can consume
the resulting corpus.

## Compare a later export before importing it

Use the original import acknowledgement's `corpus_ref`, the current Native
project key and material basis from step 2, and the expected head from the
new download. Save these fields in a separate comparison request.

```json
{
  "repository_root": "/absolute/registered/target",
  "project_key": "sha256:<native-project-key>",
  "expected_material_ref": "sha256:<current-native-material-basis>",
  "corpus_ref": "sha256:<original-import-corpus-ref>",
  "expected": {
    "export_fingerprint": "sha256:<supplied-export-fingerprint>",
    "work_id": "<Web-work-UUID>",
    "revision": 3,
    "fingerprint": "sha256:<supplied-revision-fingerprint>"
  }
}
```

```sh
node --import tsx scripts/import-web-planning-export.ts --compare \
  /absolute/download/planning-work.json /absolute/input/comparison.json
```

The read-only `compare_web_export` operation verifies the supplied history,
rebuilds its prefix at admission and matches the original export fingerprint,
Native source bindings, materials and corpus. An older download, a fork before
admission or a different origin cannot establish the comparison. A matching
prefix proves only shared history through admission. Another branch may have
diverged since then. No live Web head, authorship or supersession is verified.

Check `web_origin` for the supplied workspace, project and author. Web
recording times and Native ingestion time are separate. Read `files` for
the before and after tuples under each originally selected
name. A change to content, role or both is distinct from a name leaving the
selection. A matching digest under a new name cannot prove a rename. Only the
two endpoints are compared. Changes to unrelated files leave the Web review
list empty.

For a changed file, `review_candidates` follows declared links in the same
Native project. It lists dependent materials with their immediate references,
collections that explicitly added this corpus, and work that declared the
experience or used a linked input or output. Whole-corpus and experience
references establish possible exposure to any selected file. Collection
membership alone does not establish use. Up to 128 linked downstream materials
can be inspected. Beyond this, `review_status` is
`linked_material_limit_exceeded` and `review_candidates` is null. The file
differences and correction references remain available. A null list gives no
assurance that downstream work is unaffected.
Unrecorded copies, other projects and decisions inferred from text are outside
this search.

Check `native_correction_refs` separately even when the files match. Use
`read_experience` and the current corpus binding to inspect the evidence before
acting. Comparison saves nothing, consumes no operation key and grants no
authority. To keep a new selection, run the original import with a fresh key.

## Integrity and attribution

Candidate file exports are `web_planning_export.v0.3`, `.v0.4`, `.v0.5`, `.v0.7`,
`.v0.8`, `.v0.9`, `.v0.10` (successor updates), `.v0.11` (contribution
requests) and `.v0.12` (attributed decision handoffs), each with schema `1` and
its matching `web-planning/N`
compatibility value. The shared Web validator also recognizes `.v0.6`, but the
Native admission owner explicitly excludes that large exchange format. A
recognized format is only the first admission condition, not proof that any
export of that version will fit or be accepted end to end. No other or future
version is implicitly supported.

The unchanged Web validator checks the full bounded revision chain,
all historical bodies, exact closed shapes, identities, predecessors,
revision/request/export fingerprints, file names/roles, membership, sizes,
digests, canonical base64 and version compatibility. Mixed historical revisions
retain existing meaning. There is no second interpretation of the export.
The format/compatibility pair must match the format derived from the complete
chain, including its retained relations, exchanges, participation, return-use,
reassessment, successor updates, contribution requests and decision handoffs.
The caller's expected export fingerprint, work ID,
latest revision and revision fingerprint must all match. Selection consists of
exact, unique name/role/byte-count/digest tuples from that latest revision's
ordinary file selection. Exchange payloads or historical files are not additional
selectable materials merely because they appear in the validated export.

Direction bundles, legacy exports without files and non-text files are unsupported.
The command does not interpret reserved Story metadata or adopt fictional state.
This is an explicit transfer of selected material into a checked Native project,
not automatic Web/Native synchronization or a credential-bearing workspace backup.

Each experience source retains Web workspace/project/author declarations, work,
revision/fingerprint, export fingerprint, recorded time and the original file
tuple. Materials retain exact bytes/digests; native `created_at` is separate
ingestion time. Safe digest-derived ASCII material names preserve the native
filename contract; original Unicode names/roles remain in bound provenance.
BOM, newline style and Unicode normalization are unchanged. Corpus meaning and
adoption are `unknown`. Attribution is supplied source metadata, not verified
identity, Core truth, approval, semantic acceptance or execution authority.

## Bounds, replay and lifecycle

- The unchanged Web envelope ceiling is 3,000,000 bytes. Native material requires
  **1–65,536 bytes**. Empty/oversized files refuse without clipping, chunking,
  summarization or limit increases. Only strict UTF-8 `.txt`, `.md`, `.markdown`
  are supported.
- An import creates one complete group with 1–8 selected files and one corpus
  material, below the reader's 16-group/32-material caps. The real reader checks
  its 524,288-byte serialized scan and 131,072-byte whole-result bounds before
  commit. Full-group omission refuses import. Base64, records and metadata count.
  Existing 8 MiB workspace material and 2,048-record ceilings still apply.
- Source materials, experience, corpus and operation consumption share one
  immediate transaction. Failure rolls everything back. No shares are created;
  subsequent sharing remains a separate explicit existing operation.
- `web-import:<key>` reserves an existing record operation identity. Same export,
  selection set, target, applicability, attribution and native basis replay the
  same refs/time without duplicate writes. Selection order is canonicalized.
  Conflicting reuse in the workspace refuses, including a different target,
  without exposing that project's source content. Changed meaning or input
  requires a new deliberate operation. Stale native/Web/corpus bindings require
  review, never automatic refresh or retry.
- A later Web revision creates separate source-bound history; old native records
  are not rewritten. Unrelated unselected additions change no existing corpus
  or used dependencies. Reimporting a changed export intentionally creates new
  export-bound history.
- Later Web revision, retraction, reconstruction, deletion or access changes do
  not recall downloaded or legitimately imported bytes. There is no reverse
  synchronization, remote erasure guarantee, anti-resurrection service, polling
  or latest-export subscription. Native correction/access/withdrawal and backup
  recovery keep their existing meaning; delivered copies cannot be recalled.

## Evidence and limits

Under admitted checkout/capacity/private-resource owners:

```sh
node --import tsx scripts/test-web-export-native.mjs /absolute/new/evidence-directory
node --import tsx scripts/test-selected-source-retrieval.ts
node --import tsx scripts/test-external-response.ts
npm run web:test
npm run typecheck
npm run test:canonical-contract
```

The new test exercises authenticated Web saves/D1/export, the import command,
fresh native consumers and shared retrieval. It checks 18:00 → 19:00 notice
revision, historical reread, irrelevant additions, outside-applicability `unknown`
and equal direct-export output. Tampering, versions/shapes, selection, UTF-8/media,
bounds, target/access, stale-binding and replay refusals preserve exact store
state. Real aggregate exhaustion after material/experience writes but before
corpus completion rolls back; supported backup/restore permits later explicit
reuse of the unconsumed operation key. Existing selected-source regression covers
larger group/material caps, correction and withdrawal. No database surgery
manufactures import lifecycle.

Exports retain bindings, bytes, records/storage, calls, timings and hashes.
Selection, source/consumer design and expectations are developer-authored.
Human curation time, development-model tokens and operational burden remain
unmeasured. This proves bounded portability and scripted use, not independent
model/user usefulness, speed superiority, installed acceptance or benchmark
performance. Retain the small adapter; direct reading remains suitable for small
one-off exports. Extend formats or automation only for an observed need.

## Qualification history and current status

- **2026-10-17, initial assignment:** deciding qualification was
  **NOT_RUN — explicit initial-assignment boundary**. Later integration and
  candidate-specific qualification required explicit continuation. This remains
  the original allocation, not the current status or an instruction to repeat it.
- **2026-10-17, preservation intake:** the
  [HOLD](https://github.com/hynk-studio/augnes/pull/1476#issuecomment-6230667898)
  stopped before deciding execution because the installed recovery record could
  not establish preservation. Earlier focused evidence remained historical.
- **2026-10-17 UTC, final qualification:** the
  [source-bound handoff](https://github.com/hynk-studio/augnes/pull/1476#issuecomment-6235178561)
  records base `a4b8d8393e99b6b336ed6081faee180d77b33ea3` and head
  `c0f09ea07c39c8f36a3c11177aa3b7d98d1bc4f2`: a new Full Canonical run passed
  16/16 phases, followed by separate receipt validation with
  `valid_deciding_evidence=true`, `status=valid`, `issues=[]`. Earlier candidates,
  failures and artifacts were retained. The original intermittent
  `Invalid InterceptionId.` CDP failure remains unexplained; observability
  hardening and later passes do not establish its permanent absence.
- **2026-10-18 KST, source merge:** #1476 merged at
  `8b4dd38b895825885558d454d18323337411c67b`. The qualification above belongs to
  its exact reviewed candidate; it is not new evidence for another head.
  Installed adoption and hosted deployment were not performed. The later merged
  #1478/#1479 [collection workflow](SELECTED_SOURCE_RETRIEVAL.md#incremental-collection-and-ordinary-questions-1478)
  reuses this admission owner, with its own qualification and retain/stop decision.

No integration or deciding run remains pending merely because the initial
Draft/NOT_RUN wording survives in historical reports. A future source change
uses the then-current verification policy and its own authority; this history
does not start a runtime, installation, deployment or follow-on task.
