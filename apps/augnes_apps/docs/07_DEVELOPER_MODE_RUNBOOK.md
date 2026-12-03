# Developer Mode Runbook

Use this runbook when acceptance depends on ChatGPT discovering the tools,
rendering the widget or applying its CSP. For an App source change, start with
the [local checks](../README.md#local-run).

## Preconditions

- The default public app exposes the nine legacy read-only tools and the two
  work-read tools listed in the [public app profile](../AGENTS.md#public-app-profile).
- Confirm the local typecheck, smoke and registration invariants for this
  candidate. Reuse applicable results.

## Local Server

Run from `apps/augnes_apps` for a fresh checkout.

```bash
npm ci --no-audit --no-fund
npm run typecheck
node --import tsx scripts/smoke.ts
node --import tsx scripts/invariants.ts
npm run dev
```

Confirm health:

```bash
curl http://localhost:8787/healthz
```

Default mode is `mock`. Use `AUGNES_USE_MOCK=false` only when validating against a reachable read-only Augnes Core backend.

## Live Agent Bridge Checklist

Use this checklist only for local Developer Mode validation of the ChatGPT App coordination layer. The public default app remains read-only unless `AUGNES_ENABLE_AGENT_BRIDGE=true` is set.

1. Start the Augnes runtime from the repository root on port `3000`.

```bash
npm run dev -- --port 3000
```

Confirm the runtime state brief responds:

```bash
curl "http://localhost:3000/api/state/brief?scope=project:augnes"
```

2. Start the MCP bridge from `apps/augnes_apps` on port `8787` with the agent bridge enabled.

```bash
AUGNES_ENABLE_AGENT_BRIDGE=true AUGNES_API_BASE_URL=http://localhost:3000 npm run dev
```

Confirm bridge health:

```bash
curl http://localhost:8787/healthz
```

3. Expose the local bridge through an HTTPS tunnel for ChatGPT Developer Mode.

```text
https://<tunnel-host>/mcp
```

4. Add the HTTPS `/mcp` endpoint in ChatGPT Developer Mode and confirm the bridge-only tools appear, including `augnes_get_state_brief` and `augnes_record_action_result`.

5. Call `augnes_get_state_brief` with:

```json
{
  "scope": "project:augnes"
}
```

6. Ask ChatGPT for a state summary and verify it answers from the read-only
   `structuredContent.brief` fields without exposing `agent_handoff` or packet
   transport material.

7. Use Project Home for native-host execution. The exact persisted
   `TaskContextPacket` is delivered automatically and the structured result is
   admitted as one project-scoped `RunReceipt`.

8. Do not use Developer Mode, `augnes_record_action_result`, clipboard text, or
   free-form prose to transport a native-host packet or return a native-host
   result. `augnes_record_action_result` remains a generic action-trace tool;
   it is not a `RunReceipt` writer.

## HTTPS Exposure

Expose the local MCP endpoint through an HTTPS tunnel such as ngrok or Cloudflare Tunnel.

The Developer Mode endpoint should be:

```text
https://<tunnel-host>/mcp
```

Do not expose any additional write-capable profile from this app during submission validation.

## Developer Mode Checks

1. Add the HTTPS `/mcp` endpoint in ChatGPT Developer Mode.
2. Confirm the app registers without extra tools.
3. For a full public-surface check, invoke all eleven tools. For the two work
   reads, list items in the intended scope, then open a returned work ID in
   that scope. Record a missing fixture if the intended work cannot be opened.
4. Confirm widget-backed tools render in the Augnes console shell.
5. Confirm model-only tools return useful text and structured content.
6. Confirm no tool offers create, update, delete, send, job, action, promote, apply, or automation behavior.
7. Save screenshots or notes under `validation/` if evidence is needed; do not commit transient validation artifacts unless intentionally requested.

## Failure Handling

- If a tool fails in HTTP mode, confirm the returned error is sanitized and does not include provider/session/auth/debug values.
- If the widget fails to render, first recheck tunnel HTTPS, CSP origins, and `AUGNES_APP_DOMAIN`.
- If Developer Mode shows an unexpected tool, stop and fix the registered tool surface before continuing.
