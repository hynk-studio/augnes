# Project studies (environment B)

Use this command when you want to see whether a successor changes a decision
or a deliverable after reading earlier work. Each new directory holds one
private SQLite database, one synthetic owner and one continuing Augnes project.
Run the commands from the repository root with Node 24 (see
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
- `resume DIR` returns the goal, current notes, selected files, native head and
  next steps. `history DIR` lists the selections at every revision.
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
  file bodies. The database remains the resumable copy. After writers exit,
  keep the directory with the checkout commit and study protocol. Reopen
  with the same checkout. The migration journal check catches schema drift
  but cannot establish code identity.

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
