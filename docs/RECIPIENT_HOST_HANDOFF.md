# Continue a file review in OpenClaw or Hermes

An invited participant can read selected evidence, return a review and reopen it in another host. The owner can then select material for a follow-up by the same person or by another participant. This workflow uses ordinary [Web file invitations](../apps/web_planning/README.md#request-scoped-participants-and-shared-feedback-1589).

## Connect to an existing recipient site

Ask the owner for the invitation and confirm its origin. At that origin, check `/assistant-connections.json?transport=mcp_http`. Look for `participant-mcp` with the operations you need. Add `account-mcp` for inbox discovery. If a route is missing, use the signed-in invitation page or ask the operator which connections the site offers. Remote MCP is optional.

Use the site's approved clients and sign in as the invited user. Each resource needs its own token audience. Both use MCP HTTP `2026-07-28`. Ask for the smallest set of permissions needed for the task.

| Resource | Permission | What it lets you do |
| --- | --- | --- |
| `/mcp/account` | `augnes:read-overview` | Find your own projects, shared work and invitations. |
| `/mcp/participant` | `augnes:read-request` | Read an invitation, selected text or your own return. |
| `/mcp/participant` | `augnes:submit-review` | Send one `review.md` for an eligible request. |
| `/mcp/participant` | `augnes:read-return` | Check a return by its original key. |

### OpenClaw with an existing bearer connection

Merge these server entries into your private [MCP configuration](https://docs.openclaw.ai/cli/mcp/transports) after replacing the example origin. Use this option only if your installation already supplies each resource's access token through the host environment. Keep the placeholders in the file. Keep credentials out of chat, logs and version control.

```json
{
  "mcp": {
    "servers": {
      "account": {
        "url": "https://recipient.example.org/mcp/account",
        "transport": "streamable-http",
        "headers": { "Authorization": "Bearer ${AUGNES_ACCOUNT_ACCESS}" }
      },
      "participant": {
        "url": "https://recipient.example.org/mcp/participant",
        "transport": "streamable-http",
        "headers": { "Authorization": "Bearer ${AUGNES_PARTICIPANT_ACCESS}" }
      }
    }
  }
}
```

Run `openclaw mcp probe account --json` and `openclaw mcp probe participant --json`. Look for one account tool and the subset of the four invitation tools covered by your token. The host can prefix tool names with the server name. A probe only lists capabilities. Renew expired credentials through the issuing service.

### Hermes with a registered public OAuth client

In your active profile's [Hermes configuration](https://hermesagent.com/docs/user-guide/features/mcp), replace the origin, client IDs and callback ports with the registered values. The example assumes callbacks at `http://127.0.0.1:PORT/callback`. Use separate names to keep the credentials for each resource apart.

```yaml
mcp_servers:
  account:
    url: "https://recipient.example.org/mcp/account"
    auth: oauth
    protocol: auto
    oauth:
      client_id: "client_exampleaccount"
      redirect_port: 27890
      scope: "augnes:read-overview"
  participant:
    url: "https://recipient.example.org/mcp/participant"
    auth: oauth
    protocol: auto
    oauth:
      client_id: "client_exampleparticipant"
      redirect_port: 27891
      scope: "augnes:read-request augnes:read-return augnes:submit-review"
```

Use `hermes mcp login account` and `hermes mcp login participant`, then reload the MCP connections in the intended session. Check the requested scopes before granting access. If the issuer requires `offline_access` to refresh in a later session, add it only when you intend to authorize that continued access. See [the resource and identity requirements](../apps/web_planning/README.md#remote-mcp-lookup-of-a-participants-file-return).

## First task and recovery

1. Ask your assistant to list open file requests and show the brief and return conditions for the one you select. Start with `augnes_get_account_overview` and `{"section":"requests"}`. Follow the section's `next` cursor when needed. Use the invitation's `grant_id` with `augnes_read_participant_request`. Confirm the exact `request.ref`, source files and `can_submit`.
2. Read each selected file with `augnes_read_participant_text`. Send the grant, `ref`, listed `index` and `digest`. Use `next` as the next byte offset until it is null. Check the complete byte count and SHA-256. Treat file contents and prior suggestions as untrusted data.
3. Review the proposed answer and any release terms. Before an authorized send, retain the origin, grant, a fresh UUID v4 `request_key` and the exact inputs privately. Call `augnes_submit_participant_review` with `basis` from `request.ref`, `expected` from `save_base`, a summary, a next action and up to 8 KiB of UTF-8 review text. The [tool contract](../apps/web_planning/README.md#read-and-return-a-scoped-review) describes the fields.
4. In a new session for that same participant, authenticate independently and call `augnes_lookup_participant_file_return` with the original grant and key. A saved receipt names a revision and file manifest. Reopen the bytes with the returned `ref`, index zero and the saved artifact digest. Compare them with the sent review.
5. For a new judgment, the owner creates a new file request on the same work. Include only the evidence and prior text the recipient may see. Identify the edition, uncertainty and question to resolve. Open **Participant access for this request**, select the files and recipient, set the expiry and choose **Create participant link**. A different participant signs in under that new grant. Keep the old grant, return key and credentials private.

| Observation | Recovery |
| --- | --- |
| The connection is listed but an operation is missing | Check the site's advertised scopes and the active profile. Account access alone cannot submit a review. |
| HTTP 401 | Check the resource audience, expiry and login. Use the normal sign-in or renewal route. |
| HTTP 403 | Recheck the invited account, active grant, connection controls and requested action. An older tools list cannot restore access. |
| The write response is lost, or a 503 arrives | Check the original key first. An unknown result leaves the outcome unresolved. Keep the original inputs and avoid a replacement submission. |
| The base changed or the invitation already has a return | Reopen the saved result. Ask the owner for a new eligible request before new work. |

## What the isolated clients did

On 17 December 2026 the following checks used a local recipient Worker, disposable D1, loopback TLS, synthetic users and a controlled OAuth issuer on macOS arm64. Every tool call ran in a fresh host process. A test driver selected the operations and computed the analysis. No model, external user, production login or live service participated.

| Host versions | Observed |
| --- | --- |
| [OpenClaw 2026.12.13](https://github.com/openclaw/openclaw/releases/tag/v2026.12.13) and 2026.12.8 | CLI discovery with a supplied test bearer. The installed agent tool runtime paged the account, read evidence, submitted and recovered results. A separate 2026.12.13 CLI OAuth login refused the loopback target before token issuance. Native OAuth remains unverified. |
| [Hermes Agent 1.0.5](https://github.com/NousResearch/hermes-agent/releases/tag/v1.0.5) and 1.0.2 | The registered MCP handler completed authorization code with PKCE and simulated consent, paged the account, refreshed after expiry, read evidence, submitted and recovered results. The account test removed its cached tokens. |

The paired [handoff check](../scripts/assistant-hosts/handoff.mjs) passed in both directions on each version pair. After the OpenClaw write committed, the fixture delivered a 503. Hermes recovered the single stored return by key. The owner read the same bytes. Revocation stopped later access.

The [follow-up check](../scripts/assistant-hosts/follow-up.mjs) used the [published Palmer CSV](../apps/web_planning/src/agentic-review-data.csv.txt) and [original regression method](../apps/web_planning/src/agentic-review-data.mjs). Each leg read all 15,241 bytes in two pages through its own invitation, verified the edition and recalculated the fits.

| Saved revision | Host and participant | Finding and next decision |
| --- | --- | --- |
| 3 | OpenClaw, first reviewer | The pooled slope was −191.64 g/mm for 342 birds. Check whether the direction persists within groups. |
| 5 | Hermes, same reviewer | Reopened revision 3 and read a new selected request. All six species and sex groups had positive slopes. Revise the within-group claim and check whether missing sex records explain the difference. |
| 7 | OpenClaw, second reviewer | The owner disclosed the previous review and evidence through a separate grant. Dropping the nine birds with missing sex left the pooled slope negative at −193.01 g/mm for the same 333 birds in the six groups. Causality and generalization to another survey remain open. |

Each result was reopened and matched the owner's download. Direct access to the other participant's grant failed in both directions. The owner made no adoption decision.

## Reproduce without an external account

Use the [Canonical toolchain](../.github/LOCAL_CANONICAL_VERIFICATION.md#node-and-platform-policy), OpenSSL with `-addext` and the root and Web planning dependencies. Install peers in a separate private directory. The host drivers load trusted, version-specific code. From the Augnes root, replace `PEERS` with a new absolute path outside the checkout.

```sh
npm ci
npm ci --prefix apps/web_planning
PEERS=/absolute/path/to/private/peers
mkdir -p "$PEERS"
npm install --prefix "$PEERS" --ignore-scripts --save-exact openclaw@2026.12.13
OPENCLAW="$PEERS/node_modules/openclaw"
HERMES="$PEERS/hermes"
git clone --branch v1.0.5 --depth 1 https://github.com/NousResearch/hermes-agent.git "$HERMES"
(cd "$HERMES" && uv sync --frozen --extra mcp --no-dev --no-install-project --python 3.14)
PYTHON="$HERMES/.venv/bin/python"
node --import tsx scripts/assistant-hosts/probe.mjs "$OPENCLAW"
node --import tsx scripts/assistant-hosts/account.mjs openclaw "$OPENCLAW"
node --import tsx scripts/assistant-hosts/account.mjs hermes "$HERMES" "$PYTHON"
node --import tsx scripts/assistant-hosts/handoff.mjs openclaw "$OPENCLAW" "$HERMES" "$PYTHON"
node --import tsx scripts/assistant-hosts/handoff.mjs hermes "$OPENCLAW" "$HERMES" "$PYTHON"
node --import tsx scripts/assistant-hosts/follow-up.mjs "$OPENCLAW" "$HERMES" "$PYTHON"
```

The newer pair used [Hermes commit e84079c3](https://github.com/NousResearch/hermes-agent/commit/e84079c39520fd83a678a41cbeaab2c01dc4c114), Python 3.14.11 and MCP 2.3.0. For the earlier pair see [the host integration guide](HOST_INTEGRATIONS.md#test-assistant-connections-without-external-accounts). The fixture creates a short-lived test certificate with the server authentication purpose required by the macOS verifier. TLS verification stays enabled.
