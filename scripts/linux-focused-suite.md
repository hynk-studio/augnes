# Coordinating heavy Linux development checks

Use this optional launcher when multiple development sessions share a Linux
host and contend for CPU or memory. It admits one participating suite at a
time across worktrees with the same UID and local `/tmp`. Other users,
containers with private temporary filesystems, and ordinary test commands
can still run concurrently. On independent CPUs, serialization can cost
throughput. Choose the launcher for known contention.

Run from the checkout with its supported Node and dependencies, procfs, and
util-linux `/usr/bin/flock`. Keep stdout and stderr drained. For example,

```sh
node scripts/run-linux-focused-suite.mjs integration --external-response-only
node scripts/run-linux-focused-suite.mjs --wait-seconds 60 authority
node scripts/test-linux-focused-suite.mjs
```

The arguments after the optional wait select the existing suite.

| Suite | Optional focus |
| --- | --- |
| `authority` | `--reviewed-revision-only` |
| `integration` | `--project-work-only` or `--external-response-only` |
| `integration-supporting` | none |

Use plain `authority` to include the maintenance reader and budget fixtures
(51 and 52 on this base). The reviewed-revision focus excludes both. The
external-response focus runs only that single child.

The default is one nonblocking attempt. An explicit wait of 0–600 whole
seconds applies only to admission. Budget for that wait inside any external
deadline. No queue position is promised. A busy lane or expired wait emits
`not_started` on stderr and returns 75. Invalid input, an unavailable lock
or an unsettled predecessor returns 2 before the suite starts. After admission
the same process loads the existing suite once, including its child limits,
service coordination, internal concurrency, verdicts and cleanup. No retry
is performed. No Local Canonical slot, approval or receipt is issued.

## Reading the diagnostics

Each launcher line on stderr has a `linux_focused` object. Keep each run's
streams together in a separate log. `admitted` records the run ID and wait.
Elapsed time starts after admission. Compare `start`, five-second samples
and `end` with the runner's child labels, progress, timeout and cleanup lines.
The end of observation alone cannot establish success.

- `available_kib` and the `oom_kill` counter are host observations.
  `oom_delta` counts changes since the previous sample. A change cannot
  identify the victim. Container quotas can be tighter than these readings.
- `idle_pct` is interval idle time across the launcher's allowed logical
  CPUs. `tmp_free_mib` describes the filesystem of the shared lane.
  Neither reading reserves resources or changes an outcome.
- `spawn`, `exit` and `close` follow direct asynchronous children by local
  ordinal in order of successful spawn. A failed spawn has no ordinal.
  Check the runner's own logs for spawn errors, group overlap and settlement. CPU ticks cover the process (`getconf CLK_TCK` per second).
  RSS is in KiB. Runtime and scheduler wait in milliseconds are cumulative
  for the main thread. Descendants are excluded. Missing readings can be
  null, and disabled scheduler accounting can report zero. A final signal
  or a gap between samples can leave the cause unknown.

## Interrupted or failed runs

The stable directory `/tmp/augnes-focused-verification-<uid>` is private
(mode 0700). Keep it in place, including when empty. Replacing it can split
the lock. Only use a shared local filesystem with a stable namespace.
The kernel releases the lock when its last descriptor closes. A separate
empty `running-<run_id>` directory remains after a failure or interruption
because detached processes or incomplete cleanup may outlive the owner.

The owner must first establish the original outcome, account for children
and finish any required cleanup. Retain the failure evidence and original
attempt limits. If ownership or settlement is unclear, leave the marker
in place. Once settled, the owner can lock the same directory, verify the
exact ID against the original admission log and remove only its empty marker.
For example, with `run_id` set to that recorded UUID,

```sh
lane="/tmp/augnes-focused-verification-$(id -u)"
( /usr/bin/flock -n 3 && rmdir -- "$lane/running-${run_id:?}" ) 3<"$lane"
```

Never use a wildcard, a PID or elapsed time to reclaim a lane. Clearing the
marker does not authorize a new attempt.
