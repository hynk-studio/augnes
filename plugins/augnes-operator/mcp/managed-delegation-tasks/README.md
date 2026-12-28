# Managed repository delegation over MCP Tasks

An operator can give a Tasks client one already approved repository delegation. The
client can start it, disconnect, and recover its result under the same operator and
current work. The [Tasks extension, revision 2026-07-28](https://tasks.extensions.modelcontextprotocol.io/specification/2026-07-28/tasks)
and [TypeScript requester](https://tasks.extensions.modelcontextprotocol.io/typescript/) define the wire contract.

## Connect one granted operation

1. Prepare the repository attachment, request its delegation and confirm the exact
   start in Augnes as the configured operator. The [Companion guide](../../INSTALL.md)
   describes these controls. The operation retains its existing host requirements and budgets.
2. Outside the repository, create a private JSON file with the following fields. Copy the
   identifiers from that one preparation and its confirmed grant. Use the repository
   fingerprint from the selected Companion runtime manifest.

   | Fields | Source |
   | --- | --- |
   | `repository_fingerprint` | Selected Companion's 64-character repository fingerprint |
   | `workspace_id`, `project_id`, `attachment_id` | The granted attachment |
   | `expected_attachment_binding_fingerprint`, `expected_execution_envelope_fingerprint` | Attachment binding and prepared execution envelope |
   | `decision_request_fingerprint`, `decision_grant_fingerprint` | Same Browser-confirmed start decision |

3. Install this directory's locked dependencies with `npm ci`. Set
   `AUGNES_MCP_TASK_BINDING_FILE` to the file's absolute path in the client launch configuration.
   Launch `node` with the absolute path to this directory's `server.mjs`. Use the modern
   stdio profile and declare `io.modelcontextprotocol/tasks` in each task request.
   `tools/list` exposes `augnes_start_managed_delegation`. It takes an empty argument object.

The profile verifies the live Companion and repository identity on each invocation.
After a lost start response, the worker might already be running. Use an observer
with the same binding to look up the handle before deciding whether a start is
still warranted. Changing the binding requires a fresh stdio process.
Earlier grants that lack a confirming-operator fingerprint retain their original
native path. Tasks reports `managed_task_grant_unattributed` for those grants.

## Choose how the client can control the run

Set `AUGNES_MCP_TASK_MODE` when launching this stdio process. Tool arguments
cannot change the mode. Unknown values stop startup.

| Mode | Calling the tool | A cancellation from this client |
| --- | --- | --- |
| `control` (default) | Start or recover | Request a real stop, as before |
| `detached` | Start or recover | Refuse the request and let the run continue |
| `observe` | Recover an existing run only | Refuse the request and let the run continue |

Use `detached` for a requester that might cancel tasks when it stops waiting.
To reconnect without the original task ID, launch in `observe` mode and call the
same tool with empty arguments. An unused grant cannot start a run in this mode.
The operator, current work, grant, original deadlines and result checks still apply.
An unavailable observation does not prove it is safe to start another run.

Both restricted modes return `task_control_not_enabled` for `tasks/cancel`.
The observer also rejects `tasks/update`. For a deliberate stop, use the
existing Augnes run control or a trusted control client, then verify the terminal
status. Process configuration limits this integration only. It does not revoke
the original operator's authority.

## Read or cancel

Persist the requester's endpoint and task reference before disconnecting. With
requester 0.2.3, await `execution.handoff(persist)` and then `execution.result()`
to drain the local observer before closing the session. A new requester can call
`session.resumeTask(reference)` on the same endpoint and read the recorded outcome.
The handle expires at the earlier of the original grant and attachment deadlines.
Expiry limits Tasks access. The existing Augnes run retains its history.

`tasks/get` checks the current packet, repository binding and original grant.
A terminal tool result records the run status and whether a receipt exists.
A failed or timed-out repository run yields `completed` with `isError: true`.
Verification of the work and adoption by a requester remain separate observations.
`tasks/cancel` acknowledges a cancellation request. Read `tasks/get` to learn
whether the original controller observed a stop or completion. Paused runs and
pending approvals keep their existing Augnes controls. This profile issues no
mid-flight input requests.

## Reproduce the scoped observation

From the repository root with root and profile dependencies installed, run:

```text
npm --prefix plugins/augnes-operator/mcp/managed-delegation-tasks test
node --import tsx scripts/test-repository-managed-delegation.ts --mcp-task-only
node --import tsx scripts/test-repository-managed-delegation.ts --mcp-task-client
```

The last check uses a real SQLite approval and run, a controlled native worker,
the production Companion execution route, and two successive stdio processes.
