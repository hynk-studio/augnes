# Codex Augnes repository hooks

## Current ownership

The reviewed `augnes-operator` plugin bundles skills and the Companion MCP
proxy, but no auto-discovered lifecycle hook configuration. The trusted checkout
owns two project-local hooks in `.codex/hooks.json`:

- `SessionStart` loads a compact repository operating reminder.
- Bash-only `PreToolUse` refuses a narrow set of direct high-confidence
  authority and secret-read violations.

No `Stop` hook is registered. No project-default `UserPromptSubmit` hook is
registered.

## Source-first and continuity boundary

The SessionStart reminder preserves the durable distinction:

- ordinary audit, review, investigation, verification, and implementation begin
  from current source without continuity or memory priming;
- resuming registered local work delegates to the reviewed Companion lifecycle
  and repository-continuity owner. Shared Web work uses the recipient's
  authenticated Web entry and current grant;
- exact repository identity, unrelated user work, skipped reasons, and
  planner-selected exact-head verification remain visible.

The hooks do not run Perspective-memory intake, GuideBrief/Work Brief intake,
proof closeout, evidence recording, provider/model calls, MCP tools, GitHub
writes, runtime startup, or repository commands.

## Ready and merge

The host handling the user’s request selects the authenticated GitHub action
specified by [the repository PR procedure](../AGENTS.md#pull-requests). Reuse
an existing grant while its target, action and conditions still apply. A
request to review leaves the PR state alone. An explicit request to mark it
Ready authorizes that transition alone. A request to merge when checks pass
requires verifying the current head and sending it as the merge precondition.
Read the result back on the original PR. Auto-merge and protection overrides
each require separate authority and remain subject to repository protections.

The Bash hook sees the command, without a trusted record of the user’s grant.
It denies the direct PR commands it recognizes even if their input claims
approval. A shell-only host can still inspect the PR and report the pending
operation. A permission refusal applies across transports. A change
of head invalidates evidence specific to the old commit.

GitHub’s [merge action](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request)
accepts an expected head SHA. The [Ready action](https://docs.github.com/en/graphql/reference/pulls#markpullrequestreadyforreviewinput)
accepts the PR identity. Reading before and after Ready can detect a changed
head. Those reads cannot make Ready conditional on an exact commit.

## Skill ownership

`AGENTS.md` owns general repository scope, authority, safety, verification,
and PR rules. The repository-local skill surface contains only the user-facing
`augnes-codex` router. Specialized Companion continuity, GuideBrief handoff,
evidence, proof, and surface-operation procedures remain with the reviewed
operator plugin or their command/contract owner.

This avoids maintaining duplicate generic authority and implementation-slice
skills while preserving the specialized commands themselves.

## Verification

```bash
npm run test:augnes-operator-plugin-setup
npm run test:codex-user-hook-migration
npm run test:canonical-contract
```

The plugin setup test verifies that the plugin contributes no default hook
configuration, the checkout registers exactly the two current hook events,
generic source-first prompts receive no reuse context, the reviewed plugin cache
matches the approved release, and a missing or changed runtime dependency prevents
that cache from passing verification. The source inventory and installed/live
evidence for each user task are listed in [host integrations](HOST_INTEGRATIONS.md).

Hooks are guardrails, not complete enforcement or authority. They do not grant
approval, publication, execution, state, or merge authority.
