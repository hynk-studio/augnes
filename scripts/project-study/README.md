# Project studies (environment B)

Use this command when you want to see whether a successor changes a decision
or a deliverable after reading earlier work. Each new directory holds one
private SQLite database, one synthetic owner and one continuing Augnes project.
Run the commands from the root of a Git checkout with Node 24 (see
[the pinned version](../../.node-version)). No npm install, model, account,
Companion or running server is needed.

## Try a handoff

The following example uses a new directory outside the checkout. Keep the plan
and any scoring key separate from the project you give the successor.

```sh
study=$(mktemp -d)
project="$study/map"
cli=scripts/project-study/cli.mjs
node "$cli" create "$project" - <<'JSON'
{
  "setup": {
    "name": "Saturday access map",
    "purpose": "Give visitors an accessible route.",
    "judgment": {"source": "Draft map", "text": "Use the north gate."},
    "unfinished": "Is the lift running?",
    "next_action": "Check the service notice."
  },
  "revisions": [{
    "notes": [
      {"kind": "Observation", "source": "Service desk", "text": "The north lift is closed on Saturday.", "basis": 1},
      {"kind": "Next check", "source": "Editor", "text": "Check the south ramp."}
    ],
    "files": [{"name": "notice.txt", "role": "source", "text": "North lift closed Saturday."}]
  }]
}
JSON
node "$cli" environment "$project" > "$study/environment.json"
node "$cli" resume "$project" > "$study/reviewed.json"
cat "$study/reviewed.json"
node "$cli" history "$project"
node "$cli" read "$project" 2 0
```

Give a successor the checkout revision and the project directory. In a real
study the successor chooses what to inspect and records their own conclusion.
Here a scripted successor learns that the south ramp opens from 10 to 16.
The update uses the head they already reviewed.

```sh
node --input-type=module - "$study/reviewed.json" <<'JS' | node "$cli" append "$project" -
import { readFileSync } from 'node:fs';
const reviewed = JSON.parse(readFileSync(process.argv[2], 'utf8'));
console.log(JSON.stringify({
  expected: reviewed.head,
  notes: [
    {kind: 'Observation', source: 'South gate', text: 'Ramp open daily from 10 to 16.'},
    {kind: 'Decision', source: 'Successor', text: 'Route visitors south during those hours.', basis: 2},
    {kind: 'Open question', source: 'Successor', text: 'Which entrance works outside those hours?'}
  ],
  files: [{name: 'map.md', role: 'report', text: 'Saturday 10–16 — use the south ramp.'}]
}));
JS
node "$cli" resume "$project"
node "$cli" export "$project" > "$study/history.json"
```

The third revision should cite revision 2. The original notice is still
readable at revision 2, index 0. To exercise refusals and integrity checks
in disposable directories, run `node scripts/project-study/test.mjs`.

## Study inputs and outputs

- `create NEW_DIR PLAN` requires a new directory under an existing parent.
  The setup creates revision 1. An optional `success_criterion` in setup
  overrides the default derived from `next_action`. Optional `revisions` seed
  a history in order. A failed seed rolls back the study.
- `resume DIR` returns the goal, current notes, selected files and the complete
  Web Planning result in `resume`. The top-level `head` and `next_steps`
  remain available. `history DIR` lists the selections at every revision.
  `read DIR REVISION INDEX` writes the exact file bytes to stdout. Revisions
  start at 1 and file indices at 0. Treat attachments as untrusted data.
- `append DIR UPDATE` takes one complete selection of `notes` and `files`
  plus the reviewed `head` as `expected`. Both input commands accept a JSON
  file or `-` for stdin. Use `files: []` to select no current files.
  To retain a file, include its complete descriptor from the previous head.
  To add one, supply `name`, `role` (source, results, report or other) and
  either UTF-8 `text` or base64 `data`. The CLI never follows attachment paths.
- Use one to eight notes with `kind`, `source`, `text` and optional ISO
  `observed_at`. Use `Next check` and `Open question` for pending work.
  A [Chronicle declaration](../../apps/web_planning/src/chronicle-declarations.cjs)
  such as Observation, Decision, Correction, Reuse or Handoff can cite an
  earlier revision number as `basis`. The stored link uses its fingerprint.
  The initial judgment appears as `New candidate` and belongs in setup.
- `export DIR` emits a validated Web Planning export with all revisions and
  file bodies. After writers exit, keep the database directory for resumption.
  Archive the environment record separately with the protocol, original
  inputs and export. Keep scoring material away from participants.

## Review file names and revisit a cited revision

Run `node scripts/project-study/selection.mjs preview < plan.json` before
`create` or use an update file before `append`. Review each proposed name,
selection index, size and digest. Only new copies receive suggestions.
Retained descriptors and the reviewed head stay fixed.

To accept the names, copy the returned `preview_sha256` into `token` and
run `node scripts/project-study/selection.mjs rename "$token" < plan.json`.
This writes the **complete private JSON with file bodies** to stdout.
Use a new private file or pipe it to the usual `create NEW_DIR -` or
`append DIR -` command when ready to save. A changed input or proposal
requires a fresh preview. The writer checks the saved head, retained files
and remaining limits. Keep the preview privately if the original names matter.

For a decision in revision 3, run
`node scripts/project-study/selection.mjs basis DIR 3`. Each earlier
revision cited by a Chronicle note lists the citing notes and the files
selected then. A citation covers a revision. It does not identify which
attachment someone used. To read only the file at index 1 from a listed revision 2,
copy **that revision’s** fingerprint into `fingerprint` and run
`node scripts/project-study/selection.mjs read DIR 2 1 "$fingerprint"`.
This checks the pinned revision and the file digest before emitting its
bytes. Both commands use read-only access in the study's recorded environment.
Run `node scripts/project-study/test-selection.mjs` for a disposable example.

## Choosing and recovering a version

Start a new study on the latest verified commit of `main`. For a feature study
name the candidate commit. Keep an ongoing comparison on its starting version.
To compare versions, create separate directories from the same plan, hold
the task and budget fixed and record both commits. Preserve the original
directory and checkout for reproduction. Keep the checkout stable during a
command. Use separate worktrees for simultaneous studies at different commits.

`create` records the Git commit, whether relevant files have local changes, source digest,
format, migration journal and SQL digest, Node and SQLite versions, service
coverage and execution conditions. The initial plan digest covers the canonical
JSON input, including seed revisions and attachments. A digest identifies the
plan but cannot recover its contents. Use clean commits for reported studies.
If `modified` is true, preserve the exact working files for that exploratory run.
The tool inspects local files only. It cannot certify which commit is the
latest verified one or observe an external model, budget or instructions.

`environment DIR` reads the stored record without loading Web Planning or
consulting Git. If the checkout, relevant code, schema inputs or runtime
diverge, other commands stop before interpreting or changing the study.
Restore the recorded version in a separate checkout. Use the original
tool for older, unpinned databases. There is no automatic migration.

## Reviewing product changes

For changes to project creation, evidence and decisions, Chronicle, files,
storage, resume or available agent actions, check whether a study participant
can still see and use the affected information. When an existing path changes,
run `node scripts/project-study/test.mjs` on the candidate, or reuse applicable
results. It compares the CLI with the native resume service on the same history
and checks the original basis of a carried step. For a new capability, decide
whether it belongs here and test the affected behavior if added.

Record a remaining gap in the PR and limit claims for the affected studies.
An unsupported research path alone need not delay independent product work.
Unrelated changes require no study run. This check does not measure research
outcomes or require a live model.

## Boundaries

Use trusted local study directories and synthetic or cleared material. The
adapter runs the Web Planning migrations, access checks, project services,
history, attachment and resume code against local SQLite. The study uses a
fixture identity. Source labels describe contributors and do not authenticate
them. Separate directories do not restrict what a process can see. Arrange
independent access controls if the study needs blinding.

A writer takes a SQLite transaction, checks the reviewed head and validates
the stored history and attachment contents before committing. After a lock
conflict, stale head or interrupted command, resume and inspect the outcome
before deciding whether to save. Avoid recording secrets, raw prompts or
private transcripts. This tool does not run agents, serve a public world,
synchronize accounts or exercise the browser or hosted D1.
