import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { POST } from "../app/api/augnes/repository-execution/route.ts";
import { connectTaskRequester } from "../plugins/augnes-operator/mcp/managed-delegation-tasks/requester-fixture.mjs";

const entry = fileURLToPath(new URL("../plugins/augnes-operator/mcp/managed-delegation-tasks/server.mjs", import.meta.url));
const toolName = "augnes_start_managed_delegation";

// The isolated process fixture supplies one real SQLite grant and a controlled native adapter.
// Requests from both stdio processes use the production Companion client and execution route.
export async function observeTaskClient({ binding, config, invoke, finish, counters }) {
  const dir = await mkdtemp(path.join(tmpdir(), "augnes-task-stdio-"));
  const file = path.join(dir, "grant.json");
  const repository = randomBytes(32).toString("hex");
  const token = randomBytes(32).toString("hex");
  const ids = { instance_id: "test-tasks", generation_id: "generation-one", repository_fingerprint: repository };
  const health = { ok: true, runtime_instance_id: ids.instance_id, runtime_generation_id: ids.generation_id,
    runtime_repository_fingerprint: repository };
  const server = createServer(async (request, response) => {
    try {
      if (request.url === "/healthz" || request.url === "/api/healthz") {
        const status = request.url === "/healthz" ? { name: "augnes-console", mode: "http", live_core_status: "ready" } :
          { service: "augnes-ui", status: "ready", recovery_mode: false };
        response.setHeader("Content-Type", "application/json");
        return response.end(JSON.stringify({ ...health, ...status }));
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const url = "http://127.0.0.1:" + server.address().port + request.url;
      const result = await POST(new Request(url, { method: request.method, headers: request.headers, body: Buffer.concat(chunks) }));
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(await result.text());
    } catch {
      response.writeHead(500).end();
    }
  });
  const peers = new Set();
  try {
    await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    const origin = "http://127.0.0.1:" + port;
    const manifest = { schema_version: 2, contract: "augnes-local-runtime-supervisor-v1", generation_version: 1, ...ids };
    const write = (name, value) => writeFile(path.join(dir, name), JSON.stringify(value), { mode: 0o600 });
    await write("runtime.json", { ...manifest, supervisor_pid: process.pid, lifecycle_state: "ready", database_state: "ready",
      effective_url: origin, ui_port: port, bridge_port: port,
      children: ["ui", "bridge"].map(role => ({ role, pid: process.pid, port, state: "ready" })) });
    await write("companion-access.json", { ...manifest, access_version: "augnes-companion-proxy-access.v0.1", proxy_token: token });
    await write("grant.json", { ...binding, repository_fingerprint: repository });
    Object.assign(process.env, { AUGNES_COMPANION_PROXY_TOKEN: token, AUGNES_RUNTIME_CHILD_ROLE: "ui",
      AUGNES_RUNTIME_INSTANCE_ID: ids.instance_id, AUGNES_RUNTIME_GENERATION_ID: ids.generation_id,
      AUGNES_RUNTIME_REPOSITORY_FINGERPRINT: repository, AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1",
      AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: config.workspace_id, AUGNES_VNEXT_OPERATOR_PROJECT_ID: config.project_id,
      AUGNES_VNEXT_OPERATOR_ID: config.operator_id });
    const env = { AUGNES_RUNTIME_STATE_DIR: dir, AUGNES_MCP_TASK_BINDING_FILE: file, AUGNES_MCP_TASK_MODE: "observe" };
    async function connect() {
      const peer = await connectTaskRequester([entry], env);
      peers.add(peer);
      return peer;
    }
    const headers = { "content-type": "application/json", "x-augnes-repository-execution": "repository-execution-attachment-v0.1",
      "x-augnes-runtime-instance": ids.instance_id, "x-augnes-runtime-repository": repository,
      "x-augnes-runtime-generation": ids.generation_id, "x-augnes-companion-proxy": token };
    const post = (overrides, body) => fetch(origin + "/api/augnes/repository-execution", { method: "POST",
      headers: { ...headers, ...overrides }, body: JSON.stringify(body) });
    const start = { action: "managed_task", task_action: "start", ...binding };
    const unauthenticated = await post({ "x-augnes-companion-proxy": "invalid" }, start);
    assert.equal(unauthenticated.status, 403);
    const stale = await post({ "x-augnes-runtime-generation": "retired" }, start);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).error.code, "task_runtime_changed");
    assert.equal(counters.invocations, 0);

    const recover = { ...start, task_action: "recover" };
    assert.equal((await post({}, recover)).status, 404);
    assert.equal((await post({}, { ...recover, task_id: "unexpected" })).status, 400);
    assert.equal(counters.invocations, 0);

    // Simulate losing the response after original admission. Only the supported-host
    // fixture starts work. Both requester processes can only observe the run.
    const original = await invoke({ kind: "start" });
    assert.equal(original.status, "working");
    assert.equal((await (await post({}, recover)).json()).taskId, original.taskId);
    const first = await connect();
    const execution = await first.session.callTool(toolName, {});
    let reference;
    await execution.handoff(value => { reference = structuredClone(value); });
    await execution.result(); // Drain the handed-off local observer before closing its SDK session.
    assert.equal(reference.taskId, original.taskId);
    await write("reference.json", reference);
    await first.close();
    peers.delete(first);

    const second = await connect();
    const saved = JSON.parse(await readFile(path.join(dir, "reference.json"), "utf8"));
    assert.equal((await second.session.task(saved.taskId).snapshot()).status, "working");
    const restored = await second.session.resumeTask(saved);
    await finish();
    const terminal = await restored.result();
    assert.equal(terminal.status, "completed");
    assert.equal(terminal.result.isError, false);
    assert.equal(counters.invocations, 1);
    const repeated = await second.session.task(saved.taskId).snapshot();
    assert.equal(repeated.status, "completed");

    // Another local operator and a different grant cannot recover this handle.
    process.env.AUGNES_VNEXT_OPERATOR_ID = config.operator_id + "-other";
    const get = { ...start, task_action: "get", task_id: saved.taskId };
    const wrongOperator = await post({}, get);
    assert.equal(wrongOperator.status, 404);
    assert.equal((await post({}, start)).status, 404);
    assert.equal((await post({}, recover)).status, 404);
    process.env.AUGNES_VNEXT_OPERATOR_ID = config.operator_id;
    const wrongGrant = await post({}, { ...get, decision_grant_fingerprint: "sha256:" + "0".repeat(64) });
    assert.equal(wrongGrant.status, 404);
    assert.equal((await post({}, { ...recover, decision_grant_fingerprint: "sha256:" + "0".repeat(64) })).status, 404);
    assert.equal(counters.invocations, 1);
    assert.equal(counters.cancellation_signals, 0);
    console.log(JSON.stringify({ observation: "mcp_tasks_companion_reconnect", requester_processes: 2,
      real_grant: true, controlled_worker_invocations: counters.invocations, working_after_reconnect: true,
      completed_after_reconnect: true, wrong_operator: wrongOperator.status, wrong_grant: wrongGrant.status }));
  } finally {
    try { await Promise.allSettled([...peers].map(peer => peer.close())); }
    finally {
      if (server.listening) {
        const stopped = new Promise(resolve => server.close(resolve));
        server.closeAllConnections();
        await stopped;
      }
      await rm(dir, { recursive: true, force: true });
    }
  }
}
