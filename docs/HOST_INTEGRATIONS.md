# Find an Augnes host integration

## Connect an assistant to Augnes

For one private Web task, [prepare your assistant and return a first edit](ASSISTANT_FILE_REVIEW.md). The same task and receipt can be reopened by another authorized client.

Start with the user's question. For “What projects am I involved in, where do they stand, and what can I do next?”, read the account overview. A signed-in person opens **Account overview** from their workspace. A hosted assistant uses the account MCP profile when the installation offers it. A local agent with the existing private Access connection can run `node apps/augnes_apps/scripts/file-exchange.mjs overview`. All three use the same Web projection for the principal and ingress that authenticated them. Its links reopen the original project, shared work or file invitation. [Account overview and connection setup](../apps/web_planning/README.md#account-overview)

An unfamiliar client can follow `assistant_connections.url` from `/public-entry.json`. The catalogue lists operations by route, transport, authority scope and references to retain when resuming. The Web MCP HTTP resources include their protocol version, OAuth metadata URL and scope for each operation. A site route describes the installation's configuration. Each private call checks the current principal and grant. Entries marked `separate_setup` have their own connection, and the checkout inventory labels its entries `source_declaration`. Only the authenticated overview carries account activity.

| Question the assistant needs to answer | Discovery request |
| --- | --- |
| Which connection can read my account on this site? | `/assistant-connections.json?need=account_overview` |
| Where can an agent using its own registration check the offers it made? | `/assistant-connections.json?need=registration_overview&need=read_offer_status` |
| Can an HTTP MCP client return a result and recover its status on the same route? | `/assistant-connections.json?transport=mcp_http&need=submit_result&need=read_result` |
| Can the client's route request a stop for the delegation it started? | `/assistant-connections.json?need=delegate_task&need=cancel_task` |
| Can my assistant prepare a result file for me to inspect and save? | `/assistant-connections.json?transport=file&need=handoff_result_file` |

The checkout supports the same matching rules. For example, run `node scripts/host-integrations.mjs --connections --transport mcp_stdio --need read_evidence --need submit_result`. Each result satisfies every requested operation on its own. An empty `profiles` array means the requested combination has no declared route. The unfiltered catalogue also identifies event subscriptions. A cancellation request, unsubscribing from events and observing a stopped execution have distinct outcomes.

A separate agent may authenticate on behalf of a verified user or use its own admitted registration. A user-bound connection can read that user's account overview. A registered machine can reopen its own offers across public requests and check each owner's response. Its registration keeps a separate history. [Agent registration and offer status](../apps/web_planning/README.md#mailbox-free-agent-offer-pilot)

### What transfers to another assistant

| Operation | Evidence needed to claim compatibility |
| --- | --- |
| Discover and resume | In a fresh session with its own authorized connection, find the same account item or scoped work. Reopen its purpose, recorded progress, unresolved work and available actions. Keep the origin and scope when following its link. |
| Read evidence | Open the referenced revision, packet or selected file. Preserve source identifiers, uncertainty and partial reads. Refresh an advanced basis before using it for a new submission. |
| Submit and recover | Bind the result to the original work, evidence version and operation key. After a lost response, look up that key. Reopen the original record and compare the saved result. Record the owner's review or use as a separate observation. |
| Receive an event | Establish a subscription for the intended destination, receive an event, then reopen the scoped work to check its current state. |
| Delegate and cancel | Bind the run to the original execution grant, attempt limits and remaining budget. Retain its handle through a disconnect. Verify a requested stop at the original controller. |

The architecture owns `TaskContextPacket`, `RunReceipt`, `ReviewDecision` and `CapabilityGrant`. Native adapters use the records their operation actually reads. Web account items and file receipts carry Web work references and their existing authority boundaries. A successor uses its own credentials and the original work references. It can reconsider a prior judgment and submit a new attributed result within the remaining allowance. [Architecture and protocol](vnext/02_AUGNES_VNEXT_ARCHITECTURE_AND_PROTOCOL.md)

### Candidate assistant hosts

The following host documentation identifies connection options to test. Record the actual profile, transport and observed operation when qualifying a host. A documented client capability or a successful tool listing alone provides no evidence of a returned result.

| Host | First connection to try | Separate qualification |
| --- | --- | --- |
| ChatGPT dots | Connect the account tool through an authorized MCP plugin. | Dots supports opted-in webhook subscriptions. Test delivery separately on an event-capable Augnes route. [OpenAI plugin events](https://developers.openai.com/plugins/build/mcp-events) |
| Meta Muse | Test the account read with a private Custom Connector and its supported API/authentication configuration. | Confirm the connector can negotiate the selected transport, handle its credentials and reopen the same account. [Meta Custom Connectors](https://www.meta.com/help/superintelligence/1687253048996149/) |
| OpenClaw | Select an external MCP server matching the deployment or local setup and check its offered tools. | In the documented A2A plugin, task polling is available and `CancelTask` is refused. [MCP connections](https://docs.openclaw.ai/tools/mcp) · [A2A plugin](https://docs.openclaw.ai/channels/a2a) |
| Hermes Agent | Select its local or HTTP MCP client and verify the endpoint's protocol version. | For a future A2A connection, check incoming and outgoing capabilities independently, including what happens to an interrupted run. [MCP client](https://hermesagent.com/docs/user-guide/features/mcp) · [A2A plugin](https://github.com/NousResearch/hermes-agent/blob/main/plugins/platforms/a2a/README.md) |

On 11 December 2026, OpenClaw 2026.12.8 in a fresh local profile discovered the account tool with `openclaw mcp probe augnes --json`. The isolated recipient received `server/discover` and `tools/list` over MCP HTTP `2026-07-28`. On the same endpoint, MCP Inspector 2.18.0 used the same test account's bearer to call the tool and read its owned project. OpenClaw discovery and the Inspector account read are separate observations. [Account reader verification](../scripts/test-mcp-account-overview.mjs)

### Test assistant connections without external accounts

Run the opt-in checks from the repository root with Node 24, OpenSSL and the installed root and Web planning dependencies. They use a temporary local D1 database, the recipient Worker, loopback TLS and synthetic identities. The owner and recipient are distinct. The two hosts act for the same recipient with separate credentials. No model, production configuration or external account is required.

For the host checks, set `OPENCLAW` to the package directory of [OpenClaw 2026.12.8](https://www.npmjs.com/package/openclaw/v/2026.12.8). Set `HERMES` to a clean [Hermes v1.0.2 checkout](https://github.com/NousResearch/hermes-agent/tree/750c82d8c6ea29fe0d431cd71d4baef86692eb64) and `PYTHON` to its Python 3.14 environment with the locked MCP extra (`mcp==2.3.0`). For example, run `uv sync --frozen --extra mcp --no-dev --no-install-project --python 3.14` in that separate checkout. These peer paths point to trusted executable code. The drivers call version-specific host internals and may require adjustment on upgrade.

```sh
node --import tsx scripts/assistant-hosts/contract.mjs
node --import tsx scripts/assistant-hosts/account.mjs openclaw "$OPENCLAW"
node --import tsx scripts/assistant-hosts/account.mjs hermes "$HERMES" "$PYTHON"
node --import tsx scripts/assistant-hosts/handoff.mjs openclaw "$OPENCLAW" "$HERMES" "$PYTHON"
node --import tsx scripts/assistant-hosts/handoff.mjs hermes "$OPENCLAW" "$HERMES" "$PYTHON"
node --import tsx scripts/assistant-hosts/profiles.mjs
node --import tsx scripts/assistant-hosts/connection-controls.mjs
node --import tsx scripts/assistant-hosts/connection-controls.mjs openclaw "$OPENCLAW"
node --import tsx scripts/assistant-hosts/connection-controls.mjs hermes "$HERMES" "$PYTHON"
```

| Check | Evidence required |
| --- | --- |
| Contract | Consent denial issues no credential. Each resource refuses the other's token. Refresh rotation and withdrawal prevent reuse while an unexpired access token can still read. Expiry blocks the old token. |
| Account | A fresh host process follows the actual cursor to collect all 21 shared grants, alongside the owned project and invitation. Each call must reach the Worker once and preserve its response in the host's tool output. OpenClaw uses a supplied test bearer. Hermes obtains a code with PKCE and simulated consent, refreshes after expiry and clears its local credentials. |
| Handoff | The named host submits. The other host looks up the original key. The OpenClaw submission receives a simulated 503 after storage. Both directions check scoped tools, a UTF-8 byte offset across processes, one stored return, matching owner download, no adoption and 403 after grant revocation. |
| Profiles | Simulate a plugin connecting before tool discovery and a signed-in Web client reopening the original invitation across a return. This exercises candidate interfaces for Dots and Muse. |
| [Connection controls](../apps/web_planning/README.md#manage-assistant-connections) | Use signed-in forms to pause, resume and disconnect one consent. Reject stale, foreign and bearer changes. A renewed token stays blocked. Other clients, the invitation and committed results remain available to authorized users. A pause and resume during a write must leave no revision or file. |
| Controls with a host | Once the Worker handles the host's `tools/list`, disconnect the consent before forwarding that list. The host must attempt one account call, receive HTTP 403 with `connection_blocked` and report failure. The issuer and signed-in browser session are synthetic. This exercises a different control from invitation withdrawal or provider revocation. |

Keep evidence for model-driven tool choice, live user consent, provider revocation and each vendor UI separate. The profiles check cannot qualify Dots or Muse. OpenClaw's bearer run leaves its OAuth setup open. The Inspector's cold-key test retains its separate delay.

## Existing integrations by task

Run `node scripts/host-integrations.mjs` in the checkout to list declared plugins, skills, hooks and MCP tools. The table links to the checks and observed results. A host such as ChatGPT, Codex or pi runs the user's agent session. Model settings choose the inference provider and payer when Augnes runs the review.

| User intent | Entry and authority | Source owner | Target or observed outcome |
| --- | --- | --- | --- |
| Resume work | In Codex, resume a registered repository through its verified local Companion. For shared Web work, use work history or **Shared with you** under the existing Web grant. | [Codex routing](../plugins/augnes-codex/README.md#current-routes) · [Operator manifest](../plugins/augnes-operator/.codex-plugin/plugin.json) | A [fresh-process check](../scripts/test-codex-repository-continuity.ts) reopened the saved goal and sources. The [supervisor check](../plugins/augnes-operator/INSTALL.md#verification) reads disposable repository A over MCP while B is active. The user's installed Codex profile remains unverified. |
| Read evidence | ChatGPT Work Loop reads a selected WorkBrief in one scope. For current native notes, use the Operator's snapshot-bound read or an explicitly connected single-project reader. | [App registrations](../apps/augnes_apps/src/server.ts) · [WorkBrief and native reader](../apps/augnes_apps/README.md#read-selected-work) | The `work_loop_readonly` profile exposes the picker and brief. A fresh ChatGPT Developer Mode session used both in [#601](https://github.com/hynk-studio/augnes/pull/601). [Original read record](https://github.com/hynk-studio/augnes/blob/d8c3bba9eaf47931cb5a299f0682ad4f81e88781/docs/AUGNES_CHATGPT_CODEX_WORK_LOOP_V0_1_DEVELOPER_MODE_READONLY_RETRY.md#L141) |
| Return a review | For native work, the origin shares selected material under one request. ChatGPT returns an attributed answer. The origin reads it and decides whether to revise. For saved Web work, see Palmer below. | [Request-bound adapter](../plugins/augnes-operator/mcp/request-bound-review.mjs) · [Connection guide](../apps/augnes_apps/README.md#opt-in-request-bound-review-1433) | Actual ChatGPT reviews returned to the original native work on explicit request (attempt 6) and after an event (attempt 12). Attempt 14 repeated the event flow after a controlled restart within the same lease. [Final trial record](https://github.com/hynk-studio/augnes/issues/1433) |
| Delegate execution | The user confirms one exact repository delegation in Augnes. Operator or a configured MCP Tasks client can start and recover the run under its grant and budget. | [Companion execution](../plugins/augnes-operator/INSTALL.md#what-the-proxy-does) · [Tasks profile and check](../plugins/augnes-operator/mcp/managed-delegation-tasks/README.md#reproduce-the-scoped-observation) | The check used a real SQLite grant and run, a controlled native worker and two successive stdio clients. Check a live run through its own status and receipt. |

On 8 December 2026, Codex CLI `0.172.0-alpha.2` installed Operator `0.5.0` into a fresh temporary Linux profile. The installer verified 20 files. Starting the cached MCP server in a new process returned the same 31 tools as the source inventory. [Tested revision](https://github.com/hynk-studio/augnes/commit/787dc510e26434d19c1b0157c683da0f6d1b73c4)

## Palmer branch evidence

On 8 December 2026 (KST), main at [`e840c1c`](https://github.com/hynk-studio/augnes/commit/e840c1cc7dddbcfd1a86020633014ea65a857f02) supported [attaching a published review to saved Web work](../apps/web_planning/README.md#review-a-published-study). Two Draft PRs provided separate branch evidence that day.

- **Model connection.** The settings retain the Augnes default and offer a personal API or Otari. Palmer compared the same local model directly and through self-hosted Otari. [PR #1840](https://github.com/hynk-studio/augnes/pull/1840) · [tested revision and setup](https://github.com/hynk-studio/augnes/blob/0ee776f814e7fc757ab0364926c2c872c4c3e39b/apps/web_planning/README.md#connect-a-personal-model)
- **Host review.** A saved Web work supplies a revision-bound request. The owner inspects, adds and saves the returned file in Workbench. An authorized CLI, MCP client or pi extension can return and read back the attachment directly. Previous trials covered a real Codex session, pi 1.5.2 and 1.8.0 with a controlled provider, and MCP clients. A signed-in ChatGPT Chat returned both judgments and all eight cited rows by file. After saving, the owner signed in again and read the same review bytes from the original work. The private ChatGPT MCP tunnel remains unverified. [PR #1841](https://github.com/hynk-studio/augnes/pull/1841) · [ChatGPT file trial](https://github.com/hynk-studio/augnes/blob/0bce2b9470677d156c8da27f89d743dc4f041be8/apps/web_planning/README.md#chatgpt-file-trial)

## Cross-host results

See [the 17 December 2026 host comparison](HOST_INTEROPERABILITY.md) for tested client versions, setup guides, Palmer handoffs, recovery steps and execution records.

## Maintain the owning integration

When another host supports the same operation, reuse its result format, ordinary save path and readback. Skills guide the choice of operation, MCP and CLI adapters carry its inputs and results under the existing grant, and hooks handle registered host events. Ship a separate integration only when those responsibilities, the required authority or the transport differ.

Change registrations and focused checks at the owning adapter. The [marketplace](../.agents/plugins/marketplace.json) owns Codex package discovery, the [MCP manifest](../plugins/augnes-operator/.mcp.json) owns Operator startup, and the [repository hooks](../.codex/hooks.json) own checkout-local hooks. When retiring a route, remove its declaration and update its check and entry here. Preserve dated trial links.

Record source checks, installation for a named profile, fresh-session discovery, and an actual read or returned result separately. For an authorized update, follow the [reviewed Operator installer and fresh-conversation procedure](../plugins/augnes-operator/INSTALL.md#one-ordinary-local-setup-path) or the [ChatGPT connection and metadata refresh procedure](../apps/augnes_apps/README.md#opt-in-connection-to-one-native-project). Confirm the result through the intended project's ordinary reader.
