# Using the local Augnes workspace

For online work, see the [first visit guide](START_HERE.md). A local project
uses a folder on the computer running Augnes. It has its own history and
access controls. To bring selected Web material into it, use the
[export and handoff guide](WEB_EXPORT_NATIVE_HANDOFF.md).

[Start locally](#local-source-setup) · [Connect a folder](#connect-a-folder) ·
[Use Codex](#resume-in-codex) · [Find a project](#find-or-archive-a-project) ·
[Backups](#backups-and-recovery) · [Platform limits](#managed-runs-and-platform-support)

## Local source setup

Use the [recommended Node.js version](../.node-version) with npm 10 or 11.
The source checkout supports the patched Node 22 and 24 releases listed in
[package.json](../package.json). Companion requires a supported Node 24.
Local Canonical uses an [exact Node.js and npm pair](../.github/LOCAL_CANONICAL_VERIFICATION.md#node-and-platform-policy).

Install both dependency sets from the root of the Augnes checkout.

```bash
npm install
npm --prefix apps/augnes_apps install
```

### Foreground development

Start the development server from the same checkout on macOS, Linux or Windows.

```bash
npm run dev
```

Keep that terminal open. Skip to [Connect a folder](#connect-a-folder)
to find the running app and select a project.

### Installed macOS Companion

For a persistent service on a supported Mac, use this path in place of
foreground development. Install once from the same checkout after installing
the dependencies.

```bash
npm run augnes:service:install
```

This explicit action installs a user-session LaunchAgent for this physical
checkout, selects and pins one patched Node 24 binary, and starts the existing
supervised UI/Core and bridge. It stores no secret in the service definition,
survives the installing terminal, starts at login, and recovers unexpected
runtime failure. It grants no repository execution, managed-run Resume,
provider, semantic, external-effect, publication, or merge authority. Stop or
remove it reversibly with `npm run augnes:service:stop` or
`npm run augnes:service:uninstall`. The supported Linux and Windows source
development path is foreground-only.

Normal startup prepares the application-owned local database and does not
reset or seed operator data. Ordinary reads and writes then connect only to that
prepared store. Missing or incompatible storage is refused without implicit
creation or repair. See [database lifecycle ownership](DATABASE_ACCESS_LIFECYCLE.md). `npm run augnes:service:status` returns bounded
lifecycle state without exposing service paths, Node paths, PIDs, ports,
tokens, manifests, or database paths.

## Connect a folder

To find the running UI address, read runtime status from the application
checkout. Use another terminal for foreground development.

```bash
npm run augnes -- status
```

When the runtime is ready and verified, open the returned `effective_url` in
your browser. The address is selected at startup. Do not assume a fixed port.
If no verified address is returned, check the foreground terminal's startup
result or, for an installed service, run `npm run augnes:service:status` and
follow its supported recovery action. Service lifecycle status alone does not
return the UI address.

Select **Choose a folder**, review the selection and confirm **Connect
project**. If the picker is unavailable, select **Enter the folder path
instead** and enter the absolute path on the computer running Augnes.
Connecting a folder leaves the files on that computer, makes no changes
to them and starts no Codex work. A new project starts with no review
history.

### Unlock local review

To establish local review access for the connected project, open another
terminal in this source checkout and run the access command.

```bash
npm run augnes -- access
```

On a healthy installed Companion with first-work access support, the command
checks the running service and prints an expiring token for the selected
project. Paste it only into that project's browser unlock form. Use a separate
token for each project. Keep it out of project files, prompts, issues and logs.

This grants local review access only. You can read, save a first work definition,
look up retained notes and revise selected source notes and definitions while
the current revision remains unexecuted. Other actions, including execution,
keep their existing authorization checks.

The supported installed service stays running. If it lacks access support,
the command refuses without changing or repairing it. A standalone source
or pilot runtime still uses the stop, issue and project-scoped restart path.

<details>
<summary>Access-failure diagnostics and safe next steps</summary>

If access fails, read the additive `diagnostic.stage`, `diagnostic.category`,
and `diagnostic.next_action` fields. Existing result/exit semantics and known
public refusal reasons are preserved. The stages distinguish installed-service,
runtime-binding and access-profile verification from issuer launch, process
completion and response validation. Categories report only the current attempt.

| Diagnostic category | Evidence and safe next step |
| --- | --- |
| `local_review_access_source_runtime_required`, `operator_pilot_disabled` | Access configuration refused before service inspection. Review the existing entry point or explicit disabled setting without enabling or replacing it automatically. |
| `local_review_companion_not_live`, `local_review_companion_binding_mismatch`, `local_review_companion_profile_unavailable` | The corresponding installed-access check refused. Read `npm run augnes:service:status` and review the existing binding and profile. This check cannot repair them. |
| `installed_verification_unknown` | Verification raised an unrecognized error. Share the public service status and diagnostic for review. |
| `issuer_launch_failed`, `issuer_signal_terminated`, `issuer_process_error_unknown`, `issuer_process_outcome_unknown` | The process result identifies a launch failure, termination, process error, or no normal exit. It does not establish a dependency, permission, ABI, or database cause. |
| `issuer_refused` | A nonzero exit supplied a recognized structured refusal. Missing active project means use the normal project selector. For an unavailable project or root, inspect the existing registration and folder. Other allowlisted prerequisites carry their own review action. |
| `issuer_nonzero_exit_unknown`, `issuer_exception_unknown` | A nonzero exit lacked a recognized explanation, or the issuer explicitly reported an unexpected exception. The cause remains unknown. |
| `issuer_output_empty`, `issuer_output_malformed`, `issuer_output_invalid` | The issuer exited zero but its success response was empty, invalid JSON, or missing/invalid required fields. |

For unidentified issuer failures, read `node --version` and `npm --version` in
the same terminal and provide those versions and the sanitized diagnostic for
review. Do not repeat issuance merely to diagnose it. Failure diagnostics omit
raw output, arbitrary error text, tokens, cookies, private paths and database
contents. `credential_issuance: "unknown"` means no valid token was returned.
A credential may already have been written. Reporting adds no issuance,
revocation, rollback, retry, or service lifecycle action. A successful explicit
access command still returns its one-time token through the normal channel.

</details>

## Resume in Codex

Follow the [Operator setup](../plugins/augnes-operator/INSTALL.md) on the
Mac running Companion. Install the reviewed plugin from the Augnes checkout
with `npm run augnes:plugin:install`. Then open a fresh Codex session in
the registered project folder.

```text
Resume this repository with Augnes and read the saved notes.
```

The Operator checks service status, starts an already-installed matching
service at most once when offered and performs one read-only Resume through
the verified Companion. It never installs the service from MCP. The private
channel needs no fixed port, open browser tab, browser token or managed run.

Check the project name and revision. Ask for a preview before an authorized
save. Resume in another session and check the saved notes directly. If
the reply was lost, read the current state before considering another write.
Keep unsaved drafts in the original client until saved or copied.
[Ordinary use and recovery](../plugins/augnes-operator/INSTALL.md#ordinary-use-and-recovery)

### Choose how to do the work

For an existing ordinary task, ask **“Compare how to do this work, use a
contribution only if it helps, and revisit the arrangement after the result.”**
The native `augnes_prepare_repository_execution_choice` entry reads the current
goal and selected material, prepares a choice for explicit preview/save, and
supports direct work, a delivered asset, or a configured bounded reviewer. It
shows the requested contribution and returned result before connection details.
After actual downstream work, save the result-linked continue/end-role judgment
and its reconsideration condition. Ending a role does not withdraw access or
cancel a process. See [the supported sequence and limits](EXECUTION_CHOICE_USAGE.md).
This source capability needs ordinary plugin/runtime adoption separately.
Reading or preparing a choice neither installs nor activates anything.

For a reviewer who already read an earlier revision of the same unstarted task,
the [explicit late-review path](EXECUTION_CHOICE_USAGE.md#explicit-late-review-and-current-reassessment-1486)
retains the original answer and basis. Inspect it against fresh current work,
record selective use or non-use, then preview and explicitly save current edits.
Receipt alone never applies historical material. Default reply/use stays current-only.

A configured contributor can [inspect its exact review's status](EXECUTION_CHOICE_USAGE.md#contributor-status-after-the-origin-advances-1506)
with `augnes_get_review_status`, including after the origin advances. The saved
response and authored current-use reasoning match its existing reviewer list.
Inspection grants no material-read witness, origin revision or execution authority.

## Find or archive a project

- **Find saved projects** in local project settings lists **Working projects**,
  including projects created by an authorized agent. **Load more saved projects**
  continues the list. Refresh to include changes. **Remove from recents** removes
  a shortcut and preserves the saved project, its data and its files.
- **Archive project** asks you to confirm the named project, removes it from
  recents and the working list and clears the selection if it was current.
  Other projects keep their selection. **Archived projects** also lists projects
  with missing folders. Select **Unarchive project**, then **Make current and
  open** or **Locate folder**. Opening an old link keeps the project archived.
  If confirmation is missing, refresh and inspect the saved state before acting.
- **Locate folder** lets you choose the folder or enter its absolute path.
  On confirmation, **Use this folder** replaces the local root and physical
  baseline together while preserving the project name and history. Selecting
  the same physical folder reopens the project with the saved root intact.
  Recovery leaves Codex and project files alone.

Archiving retains identity, folder binding, files, work, history and outstanding
obligations. Direction, workers, access and history limits remain in effect.
This choice survives restarts and supported native backup and restore. Backups
exclude project files. Portable v0.1 keeps the destination's organization on
exact replay and starts a fresh import in the working list. Export eligibility
stays the same. Web erasure is a separate operation.

## Compare recent activity

In the active Native project, open **Compare recent activity** under **Recent
and next**. Review the entries, then choose **Mark this view as checked**.
Reload the project later and ask GuideBrief “What changed since I last
looked?” The comparison covers saved results, review decisions and applied
changes. Each view contains up to five entries. A partial comparison can miss
changes outside those views.

The point belongs to this browser profile, workspace, project and configured
operator. Anyone sharing that profile and scope shares the point. Only the
view time, opaque identifiers and a history limit flag are saved locally.
Opening a page or asking a question leaves the point unchanged. **Clear
comparison point** removes it. Neither control approves work or changes the
project.

## Work in two projects

Select **Open protected work for this project** for each project. Authenticate
each tab with the corresponding local review token. Tabs keep separate project
sessions in the same browser profile. Opening a project leaves the default
workspace selection unchanged.

If the folder or saved work changes while you edit, the tab retains the
draft and refuses the save. Refresh, inspect the latest work, choose the
revision to build on and compare your selected sources again. Reconnect the
folder or authenticate the original project if needed.

Finish or clear each unfinished note and compare any pending source selection
before previewing or saving. Preparation fields pause while a preview or save
is pending. You can still monitor and control supported work in its project.
Starting work requires execution authority.

Keep the tab open until saving or copying your draft. Supported navigation,
reload and close actions warn about unsaved changes, including forecasts and
result observations. Leaving discards the draft without cancelling a pending
write. After a lost reply, read back the work to see if the save completed.
There is no autosave or recovery after a crash or forced close.

## Project direction and role access

Authenticated local project-direction clients can read
`GET /api/vnext/agent/project-direction` without a project ID to rediscover only
projects readable under that capability. The complete bounded response includes
current direction, local organization, permission, sequence and remaining mutation budget. Reading
does not change browser focus or recents, consume a mutation, renew credentials,
or grant execution. Continue through the existing permitted operations. Expiry
or revocation requires separately authorized fresh authentication.

In **Project direction → Authorize a bounded agent role**, the issuer can use
**Revoke role access** even when ordinary direction history is full. Refresh
direction to see the saved issuer, time and reason. A saved withdrawal prevents
subsequent use of that credential, including on its existing child projects.
Earlier committed work stays in history. If a response is lost, refresh to inspect
the actual outcome, reopening protected project review if the session is stale.
This does not free space for decisions, grants or renewals. See the
[history and recovery contract](DATABASE_ACCESS_LIFECYCLE.md#accumulated-native-history-refusal-and-preservation-1439).

Once ordinary direction history fills, open **Project direction → Review or
change direction**. For a human-owned direction, the editor shows how many
records are available after reserving room for outstanding role withdrawals.
Use **Save next direction** to record a decision on the same project and keep
its earlier decisions available. Pending work that cites the earlier direction
can use **Prepare a source inspection** to select the new decision and its
supporting files. That step uses one more record. Use a version that supports
continued decisions to reopen or restore this history.

## Backups and recovery

Open **Backups and recovery** to see the inventory. Choose **Create backup**
or **Verify selected backup** to start a request. The page retains the request
identifier. Use **Refresh status** to follow that same request, even after a
lost reply or reload. A status read performs no validation or retry.

Only a completed validation confirms the named backup at the recorded time.
Check the available validator and build information. A source build's identity
can remain unconfirmed. Replacement or changed metadata makes a result stale.
You can verify an existing backup again independently of the original request.
Restore and update each require explicit action and fresh validation of the
target. Keep an interrupted operation unresolved until you can check it.

<details>
<summary>Companion lifecycle and recovery boundaries</summary>

New installations enroll a descriptor-observed persistent
Darwin volume/object identity. Benign device renumbering between lifecycle
observations does not require reinstallation. See the [identity and explicit
legacy enrollment guide](COMPANION_CHECKOUT_IDENTITY.md).

Uninstall also has one destruction-only fail-closed path for an exact stored
service with conflicting checkout identity at the same logical repository root.
Legacy device/inode drift is insufficient continuity evidence, not proof of
physical replacement. The uninstall path authenticates the stored service,
LaunchAgent, desired state, maintenance state, and owned processes before
removal. It never starts or resumes the stale service. A moved root or changed
logical repository fingerprint remains refused and requires separate operator
recovery rather than being inferred from remote equality.
Explicit Stop remains stopped across a later login or LaunchAgent reload. Only
an explicit Start returns that exact service to running. Install/update preserves
an existing stopped intent. One
production Companion service may be installed per local user session, so setup
or Start for another checkout refuses without changing the existing service.

</details>

## Other local integrations

For an experimental llama.cpp connection, prepare a private MCP configuration
for an existing local Companion or a permitted hosted Web file task using the
[llama.cpp connection guide](LLAMA_CPP_CONNECTIONS.md). Setup does not
install a model, log in, start work or establish real-model compatibility. The
hosted route runs on the participant's own executor. It does not require control
of the project owner's Mac.

For explicit local verification of a selected workflow-cost 1.0.0 JSON report
against an independently selected numeric basis, use the documented
[fixed workflow-cost operator handler](WORKFLOW_COST_FIXED_VERIFICATION_V1.md).
It persists source-bound results without Codex, model or provider execution.

### Use selected experience with a local service

The Operator tool `augnes_external_repository_work` connects selected experience
from one project to another project's permitted local request and actual report.
Start with `read`, deliberately publish/share current sources and exact material,
then prepare/send, respond to real format feedback, read/check returned bytes and
record their use in an output. A fresh process reads the same entry and reconciles
an unanswered request before continuing. Sharing does not transfer authority.
Late material and relevant corrections require current applicability review.

The [local workflow and setup](EXTERNAL_RESPONSE_LOCAL.md) describe the
finite operator envelope, every action, the reusable report consumer and the
controlled two-project example. The supported path is explicit and local. Its
source/mechanism tests do not establish model use, installed adoption or economic
benefit. #1433 Events and #1447 public distribution remain separate.

### Preview an operating profile

From a source checkout with the repository's supported Node runtime, supply a
local `OperatingProfile.v0.1` JSON file to the read-only preview.

```text
node scripts/operating-profile.mjs examples/operating-profiles/defensive-observe-recommend.json
node scripts/operating-profile.mjs examples/operating-profiles/defensive-observe-recommend.json --format json
node scripts/operating-profile.mjs examples/operating-profiles/direct-work.json
```

The text entry opens with the purpose, next observations, supplied/missing input,
executor/principal and permission gaps, return/check/use responsibilities and
arrangement alternatives. Both formats preserve the complete same input and
review. Copy either example to author a profile. Identifiers only connect items
inside that document. The direct-work example uses one executor without a team.

All observations, bindings and explanations are authored declarations. The entry
does not inspect source locators, determine current applicability, grant access,
save application state or start work. The defensive example is synthetic
Observe/Recommend. Defend and Incident Command are unavailable. Do not supply
secrets. Use one UTF-8 regular file of at most 64 KiB. Symlinks are refused and
`O_NOFOLLOW` support is required. Linux/macOS is the source target. Windows and
installed-host adoption are not claimed by this entry. The provisional contract
and limits are in [02](vnext/02_AUGNES_VNEXT_ARCHITECTURE_AND_PROTOCOL.md#read-only-operating-profile-input-and-preview-1518).

## Managed runs and platform support

`OPENAI_API_KEY` is optional. Supported paths retain deterministic local
fallbacks without it. A locally installed and authenticated Codex CLI with App
Server support is required only for live Codex work.

Repository-scoped Codex continuity, trusted local execution preparation, and
one attachment-backed managed run are
documented in [Repository execution attachment v0.1](REPOSITORY_EXECUTION_ATTACHMENT_V0_1.md).
Preparation binds canonical project, physical root, current work, and bounded
Git worktree content state without starting a run or depending on Browser
active selection. Legacy adoption, intentional rebind, and revocation use one
same-origin Browser confirmation backed by a separate HttpOnly decision session
and a request-bound one-time nonce. Forged request headers and MCP literals are
insufficient. Ordinary exact preparation remains silent. Starting consumes one
exact attachment only after one Browser confirmation, then permits bounded
reversible local repository work within its deterministic envelope. Later
operation approval and semantic result review remain separate. The
default managed worker currently targets macOS arm64. Windows 11 x64
source-runtime tests cover local fixed NTFS attachment and injected adapters.
Managed Start and Resume require a compatible pinned worker before a new
decision or consumption. The current default worker cannot run on Windows.
Linux has no separate product filesystem/runtime proof. CDX2B3A source-runtime attachment
admission has exact Windows 10 Pro 22H2 build 19045.6456 proof at checkpoint
`374a582b766a10616667633eb911d3df2d49b85e` and exact Windows 11 Home 25H2
build 26200.8875 proof at pre-integration checkpoint
`567c9bbbad5d35e6803ad740adfac1b881983912`, both x64 local fixed NTFS. A later
integrated head is not Windows 10 exact-head verified without a fresh run
there, so Windows 10 managed Start and Resume remain unavailable. The existing
package builder still refuses Windows, so packaged Windows admission, Start,
and Resume remain unavailable. CDX2B3B enables Browser-confirmed Start and
explicit same-run Resume only through the existing attachment, run, checkpoint,
envelope, cancellation, result, and semantic-review owners. It adds no Windows
runner and no automatic Resume.

Cancellation remains available from the immutable consumed attachment/run
binding even when current packet, work, root, baseline, worktree, or Browser
selection has drifted. Exact Start replay reports the persisted run's actual
queued, active, approval, disconnected, blocked, or terminal state and never
starts another worker. Browser, Companion, provider, database, runtime, and OS
credentials are not injected into the worker, and outside-root material stays
blocked. Files already inside the exact repository are nevertheless within the
repository read scope. Augnes does not claim content-based secret unreadability
for those files.

Attachment-backed managed runs retain one private exact safe-operation
checkpoint history and expose one bounded read-only resume-eligibility status
through repository continuity, Browser, Apps MCP, and the Augnes Operator.
This distinguishes the immutable consumed start attachment from the latest
confirmed post-operation repository state. Exact `resume_ready` material may
now create one expiring Browser-only Resume decision and one atomic same-run,
same-attachment, same-thread attempt. The provider uses `thread/resume`.
Ambiguous effects require reconciliation and pending
operation approval remains separate. Resume completion does not create a
ReviewDecision, Transition, accepted state, or work closure, and Companion
startup never resumes automatically.

## Local capabilities

The checked-in runtime supports the following capabilities.

- local workspace/project onboarding and project isolation
- supervised startup, persistence, migration, backup, restore, recovery, and
  run reconciliation
- a two-zone product shell with Blank State and AI Workplane
- project-scoped deterministic and live native-host/Codex work
- structured receipts, source-linked criterion assessment, reviewable
  proposals, explicit decisions, authorized Transitions, later context, and
  bounded feedback
- GuideBrief v0.2 projections across current Browser, ChatGPT/MCP, and Codex
  paths
- contextual, read-only Exact details
- bounded interactive and policy-triggered execution
- compatible portability and recovery paths
- limited project-scoped Personal Perspective controls and bounded research
  capabilities where runtime/tests prove them.

Exact current status and sequencing belong to the
[current implementation roadmap](vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md).
Current code remains the source of truth for exact routes, schemas, commands,
records, and behavior.

[Back to the repository](../README.md) · [Companion and Operator installation](../plugins/augnes-operator/INSTALL.md)
