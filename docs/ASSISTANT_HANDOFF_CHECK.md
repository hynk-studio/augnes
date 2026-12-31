# Reproduce a review across local assistants

Use [the connection guide](ASSISTANT_FILE_REVIEW.md) to work on your own request.
This optional developer check runs installed clients against a disposable local
Web project. It never needs an account or a paid model.

## What moves between hosts

The first reviewer opens the task and reads eight rounded slopes from the
[published Palmer analysis](../apps/web_planning/src/palmer-review-basis.mjs).
It reports the pooled estimate and leaves a question for the next reviewer.
The owner creates a new request on the **same work**, with the previous returned
file as its input. The next host recovers the saved return by key, opens both
files and checks the six species and sex groups. A third host checks the effect
of dropping observations without recorded sex.

Each host runs twice, once to contribute and once with a new home, connection
and process to recover its result. The second invocation gets the selected
task and a request to reopen it. It gets no return key, answer or conversation
history from the first invocation.

A deterministic local HTTP server supplies tool calls through each client's
model interface. It sees the tools advertised by that client, parses the
actual replies and computes the review from them. The clients launch the real
Augnes stdio adapter. The Web Worker, temporary D1 database, file hashes and
version checks are real. The owner and login are synthetic. All sessions use
the same owner's authority. This check measures host interoperability.
Model judgment, separate participants and normal service login need their
own evidence.

## Run the check

Use a clean trusted checkout with the [Canonical toolchain](../.github/LOCAL_CANONICAL_VERIFICATION.md#node-and-platform-policy). Install the
repository dependencies and **only the clients you want to test**. The
examples use the native Apple silicon executables observed on macOS.
A package launcher may start an updater or need a separate runtime. Use the
actual executable from a trusted distribution. Check the package version
before running. Never use an existing profile or a production setup file.

```sh
npm ci
npm ci --prefix apps/augnes_apps
npm ci --prefix apps/web_planning
PEERS="$(mktemp -d)"
npm install --prefix "$PEERS" --ignore-scripts --save-exact \
  @earendil-works/pi-coding-agent@1.10.0 opencode-ai@1.19.6 \
  @anthropic-ai/claude-code@2.1.351
P="$PEERS/node_modules"
PI="$P/.bin/pi"
OPENCODE="$P/opencode-darwin-arm64/bin/opencode"
CLAUDE="$P/@anthropic-ai/claude-code-darwin-arm64/claude"
RUN=scripts/assistant-hosts/stdio/handoff.mjs
node --import tsx "$RUN" "pi=$PI" "opencode=$OPENCODE" "claude-code=$CLAUDE"
```

The second example uses a trusted standalone Codex CLI 0.177.3 installation.
Set `CODEX` to its absolute executable path.

```sh
npm install --prefix "$PEERS" --ignore-scripts --save-exact \
  @github/copilot@1.0.128 cline@3.0.77
COPILOT="$P/@github/copilot-darwin-arm64/copilot"
CLINE="$P/@cline/cli-darwin-arm64/bin/cline"
node --import tsx "$RUN" "copilot=$COPILOT" "codex=$CODEX" "cline=$CLINE"
node --import tsx "$RUN" "opencode=$OPENCODE" "pi=$PI" "copilot=$COPILOT"
```

To test [OpenCode 2](https://opencode.ai/docs/) with the first example's Pi
and Claude Code clients, install its native package in **a different
directory**. The two releases use the same command name and can otherwise
share a profile. The test selects the [V2 provider](https://opencode.ai/docs/providers/),
`mcp.servers` and [ordered permissions](https://opencode.ai/docs/permissions/).
It uses [standalone mode](https://opencode.ai/docs/cli/) to avoid a shared
background service. Two releases of OpenCode count as one kind of host.

```sh
V2_PEER="$(mktemp -d)"
npm install --prefix "$V2_PEER" --ignore-scripts --save-exact @opencode/cli@2.5.1
OPENCODE_V2="$V2_PEER/node_modules/@opencode/cli-darwin-arm64/bin/opencode"
node --import tsx "$RUN" "pi=$PI" "opencode-v2=$OPENCODE_V2" "claude-code=$CLAUDE"
```

Supply one to three distinct clients. A single client exercises the first
request and recovery. Two exercise the first handoff. The check prints the
SHA-256 of each executable, the tool sequence, work and version references,
return key, verified digest, review, open question and child cleanup status.
Work IDs, fingerprints and keys vary with each new project.

On macOS the runners use `sandbox-exec` to restrict client writes and allow
loopback connections. A Linux runner requires a disposable container with
only the loopback interface, trusted preinstalled binaries and no mounted
credentials. Linux execution has not been verified. The test clears its
temporary profiles, Worker and database. Remove your private peer directory
after reviewing the results if you no longer need the packages.

## Interpret the record

For three clients expect six sessions and three owner-confirmed returns.
Each submission checks the proposed edit, then uses the same key to send it.
The test compares the returned bytes with the owner's download. A fresh
session reopens the return and its original version. It must leave all
versions and decisions unchanged.

| Revision | Evidence | Question left open |
| --- | --- | --- |
| 3 | The pooled slope for 342 birds is −191.64 g/mm. | Does the sign persist in each group? |
| 5 | All six group slopes are positive. | Could excluding missing sex records explain the difference? |
| 7 | The comparable 333 birds still have a negative pooled slope of −193.01 g/mm. | Does this generalize to another region or year? |

This exercise uses the published measurements. It does not refit the CSV or
establish causality. For a different project, keep the same practical steps.
Give each new request its precise version, selected evidence, the previous
judgment, what is uncertain and a question that could change the decision.
A separate participant needs an invitation that discloses only the intended
material.
