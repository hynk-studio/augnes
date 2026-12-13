import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { tsImport } from "tsx/esm/api";
import { FileAugnesCoreAdapter } from "../src/adapters/file-core.js";
import { HttpAugnesCoreAdapter } from "../src/adapters/http-core.js";
import { MockAugnesCoreAdapter } from "../src/adapters/mock-core.js";
import { StateRuntimeHttpAdapter } from "../src/adapters/state-runtime-http.js";
import { config } from "../src/lib/config.js";
import type { WorkBrief } from "../src/lib/state-runtime-types.js";
import { AUGNES_BRIDGE_TOOL_NAMES, AUGNES_WORK_READ_TOOL_NAMES, PUBLIC_TOOL_NAMES, createMcpAppServer } from "../src/server.js";
import { resolveCompletionProofScope } from "./codex-record-completion-proof.js";
import { requestHealthz } from "./health-fixture.js";
import { assertWorkReadWidgetProjection } from "./widget-bridge-fixture.js";

function structured(result: Record<string, unknown>): Record<string, unknown> {
  assert.ok(result.structuredContent && typeof result.structuredContent === "object");
  return result.structuredContent as Record<string, unknown>;
}

const rootImport = (specifier: string) => tsImport(specifier, {
  parentURL: import.meta.url,
  tsconfig: fileURLToPath(new URL("../../../tsconfig.json", import.meta.url)),
});

// Only the explicitly enabled local bridge may dispatch event writes.
async function assertWorkEventScope(workId: string) {
  const eventRoute = await rootImport("../../../app/api/work/[work_id]/events/route.ts");
  const { openDatabase } = await rootImport("../../../lib/db.ts");
  const originalFetch = globalThis.fetch;
  const runtime = new StateRuntimeHttpAdapter({ apiBaseUrl: "http://127.0.0.1:1" });
  const server = createMcpAppServer(new MockAugnesCoreAdapter(), runtime, {
    toolSurface: "public", enableAgentBridge: true,
  });
  const client = new Client({ name: "work-event-scope", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const record = runtime.recordWorkEvent;
  const args = { workId, summary: "Scoped note" };
  const other = "project:other";
  const name = "augnes_record_work_event";
  const dispatched: string[] = [];
  const sent: string[] = [];
  const db = openDatabase();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    db.prepare("INSERT INTO work_items (scope, work_id, title) VALUES (?, ?, 'Other')").run(other, workId);
    const counts = () => db.prepare(`SELECT (SELECT count(*) FROM work_events) AS work,
      (SELECT count(*) FROM coordination_events) AS trace`).get();
    runtime.recordWorkEvent = (input) => {
      dispatched.push(input.scope);
      return record.call(runtime, input);
    };
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init);
      assert.equal(request.method, "POST");
      assert.equal(request.url, `http://127.0.0.1:1/api/work/${workId}/events`);
      sent.push((await request.clone().json()).scope);
      return eventRoute.POST(request, { params: Promise.resolve({ work_id: workId }) });
    };

    const before = counts();
    assert.equal(resolveCompletionProofScope({}), "project:augnes");
    assert.equal(resolveCompletionProofScope({ AUGNES_SCOPE: ` ${other} ` }), other);
    assert.equal(resolveCompletionProofScope({ CODEX_SCOPE: ` ${other} `, AUGNES_SCOPE: "project:augnes" }), other);
    for (const scope of ["   ", "", "\t\n", "\u3000"]) {
      const result = await client.callTool({ name, arguments: { ...args, scope } });
      assert.equal(result.isError, true);
      await assert.rejects(record.call(runtime, { ...args, scope }), /work scope is required/);
      assert.throws(() => resolveCompletionProofScope({ CODEX_SCOPE: scope, AUGNES_SCOPE: other }), /scope/i);
      assert.throws(() => resolveCompletionProofScope({ AUGNES_SCOPE: scope }), /scope/i);
    }
    assert.deepEqual(dispatched, []);
    assert.deepEqual(sent, []);
    assert.deepEqual(counts(), before);
    for (const [input, expected] of [[args, "project:augnes"], [{ ...args, scope: ` ${other} ` }, other]] as const) {
      const result = await client.callTool({ name, arguments: input });
      assert.notEqual(result.isError, true);
      const receipt = structured(result).eventResult as { event: { scope: string } };
      assert.equal(receipt.event.scope, expected);
    }
    assert.deepEqual(dispatched, ["project:augnes", other]);
    await record.call(runtime, { ...args, scope: ` ${other} ` });
    assert.deepEqual(sent, ["project:augnes", other, other]);
    assert.deepEqual(counts(), { work: before.work + 3, trace: before.trace + 3 });
  } finally {
    globalThis.fetch = originalFetch;
    db.close();
    await client.close();
    await server.close();
  }
}

// Local MCP protocol + real route/producer contracts over disposable demo data.
// The HTTP boundary is intercepted; this is not connected-client evidence.
export async function assertWorkReadContract() {
  const root = await mkdtemp(join(tmpdir(), "augnes-work-read-"));
  const databasePath = join(root, "work.db");
  const previousDatabasePath = process.env.AUGNES_DB_PATH;
  const previousFetch = globalThis.fetch;
  const previousProfile = config.appProfile;
  const previousCoreMode = config.coreMode;
  let disposition: "routes" | "unavailable" | "malformed" | "legacy-empty" = "routes";
  const requests: URL[] = [];
  let substitutedResponse: unknown;

  try {
    process.env.AUGNES_DB_PATH = databasePath;
    await rootImport("../../../scripts/demo-seed.mjs");
    const listRoute = await rootImport("../../../app/api/work/route.ts");
    const workRoute = await rootImport("../../../app/api/work/[work_id]/route.ts");
    const briefRoute = await rootImport("../../../app/api/work/[work_id]/brief/route.ts");
    const legacyFallback = await rootImport("../../../lib/empty-runtime-startup-fallback.ts");
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      assert.equal(url.origin, "http://127.0.0.1:1");
      assert.equal(request.method, "GET");
      requests.push(url);
      if (substitutedResponse !== undefined) return Response.json(substitutedResponse);
      if (disposition === "unavailable") throw new Error("Fixture transport unavailable");
      if (disposition === "malformed") return Response.json({ scope: "project:augnes" });
      if (disposition === "legacy-empty") {
        const scope = url.searchParams.get("scope");
        return Response.json({ scope, work_items: [], ...legacyFallback.buildEmptyRuntimeStartupFallbackMetadata({
          route: "GET /api/work", scope, missingTables: ["work_items"],
        }) });
      }
      if (url.pathname === "/api/work") return listRoute.GET(request);
      const match = url.pathname.match(/^\/api\/work\/([^/]+)\/brief$/);
      assert.ok(match, "work reads must use the existing route owner");
      return briefRoute.GET(request, {
        params: Promise.resolve({ work_id: decodeURIComponent(match[1]) }),
      });
    };

    const runtime = new StateRuntimeHttpAdapter({ apiBaseUrl: "http://127.0.0.1:1" });
    const server = createMcpAppServer(new MockAugnesCoreAdapter(), runtime, {
      toolSurface: "public", enableAgentBridge: false,
    });
    const client = new Client({ name: "work-read-contract", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const tools = (await client.listTools()).tools;
      assert.deepEqual(tools.map((tool) => tool.name), PUBLIC_TOOL_NAMES);
      for (const name of AUGNES_WORK_READ_TOOL_NAMES) {
        const tool = tools.find((entry) => entry.name === name)!;
        assert.deepEqual(tool.annotations, {
          readOnlyHint: true, destructiveHint: false, openWorldHint: true,
        });
      }
      const listed = await client.callTool({ name: "augnes_list_work_items", arguments: {} });
      assert.notEqual(listed.isError, true);
      const list = listed.structuredContent as {
        scope: string; workItems: Array<{ work_id: string; scope: string; status: string }>;
      };
      assert.ok(list.workItems.length > 0, "the normal demo writer must provide work");
      assert.equal(list.scope, "project:augnes");
      const selected = list.workItems[0];
      const opened = await client.callTool({
        name: "augnes_get_work_brief",
        arguments: { scope: list.scope, workId: selected.work_id },
      });
      assert.notEqual(opened.isError, true);
      const brief = (opened.structuredContent as { brief: WorkBrief }).brief;
      assert.equal(brief.work_id, selected.work_id);
      assert.equal(brief.scope, list.scope);
      assert.equal(brief.work.status, selected.status);
      assert.match(brief.framing.work_id, /not canonical project state/);
      assert.deepEqual(opened._meta, opened.structuredContent);
      assert.deepEqual(listed._meta, listed.structuredContent);
      assert.ok(JSON.stringify(opened.content).includes(selected.work_id));

      const normalized = await client.callTool({
        name: "augnes_get_work_brief",
        arguments: { scope: ` ${list.scope} `, workId: ` ${selected.work_id.toLowerCase()} ` },
      });
      assert.equal((structured(normalized).brief as WorkBrief).work_id, selected.work_id);
      assert.equal(requests.at(-1)?.searchParams.get("scope"), list.scope);
      const omitted = await client.callTool({
        name: "augnes_get_work_brief", arguments: { workId: selected.work_id },
      });
      assert.equal((structured(omitted).brief as WorkBrief).scope, list.scope);
      assert.equal((await runtime.getWorkBrief(` ${list.scope} `, selected.work_id)).scope, list.scope);

      const empty = await client.callTool({
        name: "augnes_list_work_items", arguments: { scope: "project:empty-fixture" },
      });
      assert.notEqual(empty.isError, true);
      assert.deepEqual(structured(empty).workItems, []);
      assert.equal(structured(empty).recommended_work_id, null);

      const missingDatabasePath = join(root, "missing.db");
      process.env.AUGNES_DB_PATH = missingDatabasePath;
      assert.throws(() => listRoute.GET(new Request("http://127.0.0.1:1/api/work")),
        (error: unknown) => error instanceof Error && "code" in error && error.code === "database_missing");
      const missing = await client.callTool({ name: "augnes_list_work_items", arguments: {} });
      process.env.AUGNES_DB_PATH = databasePath;
      assert.equal(missing.isError, true);
      assert.equal(structured(missing).workItems, undefined);
      assert.match(JSON.stringify(missing.content), /work list endpoint is unavailable/);
      assert.equal(existsSync(missingDatabasePath), false, "ordinary work reads must not create storage");

      // Preserve the existing legacy wire-envelope refusal independently of
      // current storage admission; a missing store no longer emits that envelope.
      disposition = "legacy-empty";
      const fallback = await client.callTool({ name: "augnes_list_work_items", arguments: {} });
      assert.equal(structured(fallback).workItems, undefined,
        "a missing-table runtime fallback must not become a successful empty work list");
      assert.match(JSON.stringify(fallback.content), /unavailable.*missing_optional_runtime_table/);
      assert.equal(fallback.isError, true);
      await assertWorkReadWidgetProjection({
        listed: structured(listed), opened: structured(opened),
        empty: structured(empty), failed: structured(fallback),
      });
      disposition = "routes";

      for (const args of [
        { scope: list.scope, workId: "MISSING-WORK-FIXTURE" },
        { scope: "project:empty-fixture", workId: selected.work_id },
      ]) {
        const result = await client.callTool({ name: "augnes_get_work_brief", arguments: args });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /status 404/);
        assert.equal(structured(result).brief, undefined);
      }
      const beforeInvalid = requests.length;
      for (const args of [{}, { workId: "" }, { workId: "   " }, { workId: selected.work_id, scope: "" }]) {
        const result = await client.callTool({ name: "augnes_get_work_brief", arguments: args });
        assert.equal(result.isError, true, "MCP input validation must reject invalid arguments");
      }
      for (const scope of ["", " ", "\t\n", "\u3000"]) {
        for (const name of AUGNES_WORK_READ_TOOL_NAMES) {
          const result = await client.callTool({ name, arguments: { scope, workId: selected.work_id } });
          assert.equal(result.isError, true);
        }
        await assert.rejects(runtime.listWorkItems(scope), /work scope is required/);
        await assert.rejects(runtime.getWorkBrief(scope, selected.work_id), /work scope is required/);
        const query = `?scope=${encodeURIComponent(scope)}`;
        const path = "http://127.0.0.1:1/api/work";
        const params = Promise.resolve({ work_id: selected.work_id });
        assert.equal(listRoute.GET(new Request(path + query)).status, 400);
        assert.equal((await workRoute.GET(new Request(`${path}/${selected.work_id}${query}`), { params })).status, 400);
        assert.equal((await briefRoute.GET(new Request(`${path}/${selected.work_id}/brief${query}`), { params })).status, 400);
      }
      assert.equal(requests.length, beforeInvalid);

      // Valid payload shapes from another scope or work must never reach the
      // picker, brief, narrative or widget, even when the backend returns 200.
      const other = "project:other";
      const wrongWork = "OTHER-WORK";
      for (const response of [
        { scope: other, work_items: [] },
        { scope: list.scope, work_items: [{ ...brief.work, scope: other }] },
        { scope: list.scope, work_items: [{ ...brief.work, work_id: " " }] },
        { scope: list.scope, work_items: [{ ...brief.work, work_id: "lowercase-alias" }] },
      ]) {
        substitutedResponse = response;
        await assert.rejects(runtime.listWorkItems(list.scope), /invalid work list payload/);
      }
      for (const fields of [
        { scope: other }, { work_id: wrongWork },
        { work: { ...brief.work, scope: other } }, { work: { ...brief.work, work_id: wrongWork } },
        { recent_events: [{ id: "1", actor: "codex", event_type: "note", summary: "", created_at: "",
          scope: other, work_id: selected.work_id }] },
        { coordination_events: [{ scope: list.scope, work_id: wrongWork }] },
        { codex_handoff: { ...brief.codex_handoff, work_event_template: { scope: list.scope, work_id: wrongWork } } },
      ]) {
        substitutedResponse = { ...brief, ...fields };
        await assert.rejects(runtime.getWorkBrief(list.scope, selected.work_id), /invalid work brief payload/);
      }
      substitutedResponse = undefined;

      const { listWorkItems, getWorkBrief } = runtime;
      try {
        runtime.listWorkItems = async () => [{ ...brief.work, scope: other }];
        runtime.getWorkBrief = async () => ({ ...brief, work_id: wrongWork });
        for (const name of AUGNES_WORK_READ_TOOL_NAMES) {
          const result = await client.callTool({ name, arguments: { workId: selected.work_id } });
          assert.equal(result.isError, true);
          assert.doesNotMatch(JSON.stringify(result), /project:other|OTHER-WORK/);
        }
      } finally {
        Object.assign(runtime, { listWorkItems, getWorkBrief });
      }

      for (const mode of ["unavailable", "malformed"] as const) {
        disposition = mode;
        for (const name of AUGNES_WORK_READ_TOOL_NAMES) {
          const result = await client.callTool({ name, arguments: { workId: selected.work_id } });
          assert.equal(result.isError, true);
          assert.equal(structured(result).workItems, undefined);
          assert.equal(structured(result).brief, undefined);
          assert.match(JSON.stringify(result.content), mode === "unavailable" ? /unavailable/ : /invalid .* payload/);
        }
      }
      disposition = "routes";

      // Registration, bridge enablement, presentation and legacy backing are
      // independent axes. Exercise actual SDK discovery AND rejected dispatch;
      // a readOnlyHint or health mode is not the capability boundary.
      config.coreMode = "mock";
      const writeNames = new Set<string>([
        ...AUGNES_BRIDGE_TOOL_NAMES.slice(1, 13),
        "augnes_observe", "augnes_record_action_result", "augnes_record_work_event",
      ]);
      for (const profile of ["public", "chrono_lab"] as const) {
        config.appProfile = profile;
        for (const enableAgentBridge of [false, true]) {
          for (const [legacy, toolSurface, enabledNames] of [
            [new MockAugnesCoreAdapter(), "public", [...PUBLIC_TOOL_NAMES, ...AUGNES_BRIDGE_TOOL_NAMES]],
            [new FileAugnesCoreAdapter({}), "work_loop_readonly", AUGNES_WORK_READ_TOOL_NAMES],
            [new HttpAugnesCoreAdapter({ apiBaseUrl: "http://127.0.0.1:1" }), "companion_repository_readonly", ["augnes_resume_repository", ...AUGNES_WORK_READ_TOOL_NAMES]],
            [new MockAugnesCoreAdapter(), "companion_repository_attachment", [...AUGNES_BRIDGE_TOOL_NAMES.slice(0, 13), ...AUGNES_WORK_READ_TOOL_NAMES]],
          ] as const) {
            const options = { toolSurface, enableAgentBridge };
            const expected = enableAgentBridge ? enabledNames : toolSurface === "public" ? PUBLIC_TOOL_NAMES : AUGNES_WORK_READ_TOOL_NAMES;
            const gatedServer = createMcpAppServer(legacy, runtime, options);
            const gatedClient = new Client({ name: "work-read-surface", version: "1.0.0" });
            const [readTransport, toolTransport] = InMemoryTransport.createLinkedPair();
            try {
              await gatedServer.connect(toolTransport);
              await gatedClient.connect(readTransport);
              const registered = (await gatedClient.listTools()).tools;
              assert.deepEqual(registered.map((tool) => tool.name).sort(), [...expected].sort());
              const writes = registered.filter((tool) => tool.annotations?.readOnlyHint !== true);
              const expectedWrites = expected.filter((name) => writeNames.has(name));
              assert.deepEqual(writes.map((tool) => tool.name).sort(), expectedWrites.sort());
              const response = await requestHealthz(options);
              assert.equal(response.statusCode, 200);
              const health = JSON.parse(response.body);
              assert.equal(health.mode, "mock");
              assert.equal(health.profile, profile);
              assert.equal(health.toolSurface, toolSurface);
              assert.equal(health.agentBridgeEnabled, enableAgentBridge);
              assert.equal(health.readOnly, writes.length === 0);
              const beforeRefusals = requests.length;
              for (const name of ["augnes_list_review_requests", "augnes_read_review_request", "augnes_reply_to_review", "augnes_review_repository_work"]) {
                const refused = await gatedClient.callTool({ name, arguments: { request_ref: "forged", answer: "not authorized" } });
                assert.equal(refused.isError, true, `${profile}/${toolSurface}/${enableAgentBridge} must not expose ${name}`);
              }
              assert.equal(requests.length, beforeRefusals, "unknown review tools must refuse before any runtime access");
              const result = await gatedClient.callTool({ name: "augnes_list_work_items", arguments: {} });
              assert.deepEqual(structured(result).workItems, list.workItems);
              assert.equal(structured(result).profile, profile);
              disposition = "unavailable";
              const unavailable = await gatedClient.callTool({ name: "augnes_list_work_items", arguments: {} });
              assert.equal(unavailable.isError, true, "legacy mock/file/HTTP must not supply fallback work");
              disposition = "routes";
            } finally {
              await gatedClient.close();
              await gatedServer.close();
            }
          }
        }
      }
      await assertWorkEventScope(selected.work_id);
      console.log("Work contract passed: disposable demo writer/routes, MCP list/call, empty/unavailable/404, 16 profile/surface/bridge catalogs matched to /healthz, review-write refusal, widget contrasts and local event scope; zero external calls.");
    } finally {
      await client.close();
      await server.close();
    }
  } finally {
    globalThis.fetch = previousFetch;
    config.appProfile = previousProfile;
    config.coreMode = previousCoreMode;
    if (previousDatabasePath === undefined) delete process.env.AUGNES_DB_PATH;
    else process.env.AUGNES_DB_PATH = previousDatabasePath;
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await assertWorkReadContract();
}
