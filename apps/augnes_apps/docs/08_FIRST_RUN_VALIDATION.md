# First Run Validation

Use these checks for the first run of the default public App. For a PR, select
the checks that cover the changed behavior. [Local checks and PR policy](../README.md#local-run)

## Commands

Run the local checks from `apps/augnes_apps` with its locked dependencies installed.

```bash
npm run typecheck
node --import tsx scripts/smoke.ts
node --import tsx scripts/invariants.ts
```

Expected results:

- TypeScript exits cleanly.
- Smoke checks pass for config, sanitizer, mock adapter reads, public tool names, and HTTP adapter unavailable errors.
- Invariants confirm the nine legacy read-only tools and the two work-read
  tools match the [public app profile](../AGENTS.md#public-app-profile).

## Read-Only Contract

Confirm every public tool has:

- `readOnlyHint: true`
- `destructiveHint: false`
- task/job execution forbidden

Check `openWorldHint` by tool. The nine legacy reads set it to `false`.
The two work reads use the state-runtime adapter and set it to `true`.

The app must not add write, commit, action, automation, job, promote, apply, create, update, or delete tools.

## Sanitizer Contract

Confirm provider/session/auth/debug keys are stripped from returned payloads while Augnes IDs are preserved, including:

- `evidenceId`
- `claimId`
- `boundaryId`
- `casefileId`
- `snapshotId`
- `repoNodeId`
- `augnesId`
- `continuityId`

## Manual Developer Mode check

Use an authorized ChatGPT connection when testing host registration or rendering.

1. Start the app with `npm run dev`.
2. Open `http://localhost:8787/healthz`.
3. Confirm `readOnly` is `true`.
4. Connect Developer Mode to the HTTPS tunnel `/mcp` endpoint.
5. Confirm that the public catalog includes all eleven read-only tools. Exercise
   the affected calls and confirm that their responses are review-safe.

If any step exposes raw provider/session/auth/debug data or an unexpected tool, treat the run as failed.
