import assert from "node:assert/strict";
import { appendFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { connectTaskRequester } from "./requester-fixture.mjs";
import { serveManagedDelegationTasks } from "./server.mjs";

const revision = "2026-07-28";
const versionKey = "io.modelcontextprotocol/protocolVersion";
const capsKey = "io.modelcontextprotocol/clientCapabilities";
const serverKey = "io.modelcontextprotocol/serverInfo";
const capability = { extensions: { "io.modelcontextprotocol/tasks": {} } };
const metadata = { [versionKey]: revision, [capsKey]: capability };
const toolName = "augnes_start_managed_delegation";
const task = {
  taskId: "bound-operation-1", status: "working", createdAt: "2026-07-28T12:00:00Z",
  lastUpdatedAt: "2026-07-28T12:00:00Z", ttlMs: 60000, pollIntervalMs: 25,
};
const completed = { resultType: "complete", content: [{ type: "text", text: "Review complete" }] };

// A controlled operation owner persists independently of either stdio
// process. A cancel records a request; only the owner sets a terminal state.
async function fixtureAction(file, action) {
  const state = JSON.parse(await readFile(file, "utf8"));
  await appendFile(file + ".actions", JSON.stringify(action) + "\n");
  if (state.refusal) throw Object.assign(new Error(state.refusal), { code: state.code });
  if (action.kind === "start" && !state.started) {
    state.started = true;
    await writeFile(file, JSON.stringify(state));
  } else if (action.kind !== "start" && (!state.started || action.taskId !== state.task.taskId)) {
    return null;
  } else if (action.kind === "cancel") {
    state.cancelRequested = true;
    await writeFile(file, JSON.stringify(state));
  }
  return state.task;
}

async function withWire(invoke, check, mode) {
  const input = new PassThrough(), output = new PassThrough();
  const lines = createInterface({ input: output });
  const replies = lines[Symbol.asyncIterator]();
  const server = serveManagedDelegationTasks(invoke, input, output, mode);
  let sequence = 0;
  async function rpc(method, params) {
    input.write(JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params }) + "\n");
    const reply = JSON.parse((await replies.next()).value);
    assert.equal(reply.id, sequence);
    return reply;
  }
  try {
    await check(rpc);
  } finally {
    await server.close();
    lines.close();
    input.destroy();
    output.destroy();
  }
}

if (process.argv[2] === "--serve-fixture") {
  serveManagedDelegationTasks(action => fixtureAction(process.argv[3], action));
} else if (process.argv[2] === "--serve-pending") {
  serveManagedDelegationTasks(() => new Promise(() => {}));
} else {
  test("published requester hands off, reconnects, requests cancellation and reads the owner result", { timeout: 15000 }, async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "augnes-task-requester-"));
    const file = path.join(directory, "owner.json");
    const args = [fileURLToPath(import.meta.url), "--serve-fixture", file];
    const attachment = path.join(directory, "requester-reference.json");
    const readState = async () => JSON.parse(await readFile(file, "utf8"));
    try {
      await writeFile(file, JSON.stringify({ task }));
      const first = await connectTaskRequester(args);
      try {
        assert.equal(first.client.getNegotiatedProtocolVersion(), revision);
        assert.deepEqual(first.client.getServerCapabilities().extensions, capability.extensions);
        assert.deepEqual((await first.client.listTools()).tools.map(t => t.name), [toolName]);
        const execution = await first.session.callTool(toolName, {});
        assert.equal(execution.kind, "task");
        assert.equal(execution.handle.taskId, task.taskId);
        await execution.handoff(reference => writeFile(attachment, JSON.stringify(reference)));
        // Requester 0.2.3 removes the detached observer from its active set
        // when its local result settles. Closing the session earlier can cancel it.
        await execution.result();
        const creation = first.traffic.find(packet => packet.request.method === "tools/call");
        assert.equal(creation.response.result.resultType, "task");
        assert.deepEqual(creation.request.params._meta[capsKey], capability);
      } finally {
        await first.close();
      }
      const saved = JSON.parse(await readFile(attachment, "utf8"));
      assert.deepEqual(saved, {
        endpointId: "augnes-managed-delegation-stdio", generation: "v2", taskId: task.taskId, originalOperation: "tools/call",
      });
      assert.equal((await readState()).cancelRequested, undefined);
      const next = await connectTaskRequester(args);
      try {
        const observer = next.session.task(saved.taskId);
        assert.equal((await observer.snapshot()).status, "working");
        await observer.cancel();
        const ack = next.traffic.find(packet => packet.request.method === "tasks/cancel");
        assert.deepEqual(Object.keys(ack.response.result).sort(), ["_meta", "resultType"]);
        assert.equal(ack.response.result.resultType, "complete");
        assert.equal((await observer.snapshot()).status, "working");
        const state = await readState();
        assert.equal(state.cancelRequested, true);
        // Completion wins a race with the cancellation request in this fixture.
        state.task = { ...task, status: "completed", result: completed };
        await writeFile(file, JSON.stringify(state));
        const restored = await next.session.resumeTask(saved);
        const outcome = await restored.result();
        assert.equal(outcome.status, "completed");
        assert.deepEqual(outcome.result, completed);
        const reads = next.traffic.filter(packet => packet.request.method === "tasks/get");
        assert(reads.length > 0);
        assert(reads.every(packet => packet.request.params.taskId === saved.taskId &&
          packet.request.params._meta[versionKey] === revision && packet.response.result.resultType === "complete"));
        assert(!next.traffic.some(packet => packet.request.method === "tools/call"));
      } finally {
        await next.close();
      }
      const actions = (await readFile(file + ".actions", "utf8")).trim().split("\n").map(line => JSON.parse(line));
      assert.equal(actions.filter(action => action.kind === "start").length, 1);
      assert.equal(actions.filter(action => action.kind === "cancel").length, 1);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test("a lost response settles on its deadline, caller abort, or stdio close", { timeout: 6000 }, async () => {
    const peer = await connectTaskRequester([fileURLToPath(import.meta.url), "--serve-pending"]);
    const request = { method: "tasks/get", params: { taskId: task.taskId, _meta: metadata } };
    try {
      await assert.rejects(peer.rawDispatch(request, { context: { requestTimeoutMs: 50 } }), /timed out/);
      const controller = new AbortController();
      const aborted = assert.rejects(peer.rawDispatch(request, { signal: controller.signal }), /Stopped observing/);
      controller.abort(new Error("Stopped observing"));
      await aborted;
      const disconnected = assert.rejects(peer.rawDispatch(request), /disconnected/);
      await peer.close();
      await disconnected;
    } finally {
      await peer.close();
    }
  });

  test("the actual entrypoint requires an operator binding before starting or accessing a task", { timeout: 6000 }, async () => {
    const entry = fileURLToPath(new URL("./server.mjs", import.meta.url));
    const peer = await connectTaskRequester([entry], { AUGNES_MCP_TASK_BINDING_FILE: "" });
    try {
      for (const [method, params] of [["tools/call", { name: toolName }], ["tasks/get", { taskId: task.taskId }]]) {
        const response = await peer.rawDispatch({ method, params: { ...params, _meta: metadata } });
        assert.deepEqual(response, { kind: "error", error: { code: -32602, message: "task_binding_unavailable" } });
      }
    } finally {
      await peer.close();
    }
  });

  test("discovery is modern-only and each task request supplies its own revision and capability", { timeout: 5000 }, async () => {
    const actions = [];
    await withWire(action => { actions.push(action); return task; }, async rpc => {
      const legacy = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "legacy", version: "1" } });
      assert.equal(legacy.error.code, -32022);
      assert.deepEqual(legacy.error.data, { supported: [revision], requested: "2025-11-25" });
      for (const method of ["server/discover", "tools/list"]) {
        const { result } = await rpc(method, { _meta: { ...metadata, [capsKey]: {} } });
        assert.equal(result.resultType, "complete");
        assert.equal(result.ttlMs, 0);
        assert.equal(result.cacheScope, "private");
        assert.equal(result._meta[serverKey].name, "augnes-managed-delegation-tasks");
        if (method === "server/discover") {
          assert.deepEqual(result.supportedVersions, [revision]);
          assert.deepEqual(result.capabilities, { tools: {}, ...capability });
        } else {
          assert.equal(result.tools.length, 1);
          assert.equal(result.tools[0].name, toolName);
          assert.deepEqual(result.tools[0].inputSchema, { type: "object", properties: {}, additionalProperties: false });
        }
      }
      const operations = [
        ["tools/call", { name: toolName }], ["tasks/get", { taskId: task.taskId }],
        ["tasks/update", { taskId: task.taskId, inputResponses: {} }], ["tasks/cancel", { taskId: task.taskId }],
        ["subscriptions/listen", { notifications: { taskIds: [task.taskId] } }],
      ];
      for (const [method, params] of operations) {
        for (const caps of [{}, { extensions: { "io.modelcontextprotocol/tasks": { unexpected: true } } }]) {
          const { error } = await rpc(method, { ...params, _meta: { ...metadata, [capsKey]: caps } });
          assert.equal(error.code, -32021);
          assert.deepEqual(error.data, { requiredCapabilities: capability });
        }
        const unsupported = await rpc(method, { ...params, _meta: { ...metadata, [versionKey]: "2099-01-01" } });
        assert.equal(unsupported.error.code, -32022);
        assert.deepEqual(unsupported.error.data, { supported: [revision], requested: "2099-01-01" });
        for (const meta of [undefined, {}, { ...metadata, [capsKey]: null }, { ...metadata, [versionKey]: 1 }]) {
          assert.equal((await rpc(method, { ...params, _meta: meta })).error.code, -32602);
        }
      }
      for (const args of [null, false, 1, [], { taskId: "chosen-by-caller" }, { authority: "approve" }]) {
        assert.equal((await rpc("tools/call", { _meta: metadata, name: toolName, arguments: args })).error.code, -32602);
      }
      assert.equal((await rpc("tools/call", { _meta: metadata, name: "unlisted" })).error.code, -32602);
      assert.equal((await rpc("tools/call", { _meta: metadata, name: toolName, task: {} })).error.code, -32602);
      for (const method of ["tasks/get", "tasks/cancel", "tasks/update"]) {
        for (const id of [null, "", "  ", 3]) {
          assert.equal((await rpc(method, { _meta: metadata, taskId: id, inputResponses: {} })).error.code, -32602);
        }
      }
      assert.equal((await rpc("tasks/update", { _meta: metadata, taskId: task.taskId })).error.code, -32602);
      for (const method of ["tasks/list", "tasks/result", "prompts/list"]) {
        assert.equal((await rpc(method, { _meta: metadata })).error.code, -32601);
      }
      assert.deepEqual(actions, []);
      assert.equal((await rpc("tools/call", { _meta: metadata, name: toolName })).result.resultType, "task");
      assert.deepEqual(actions, [{ kind: "start" }]);
    });
  });

  test("the launch mode separates starting, observing and stopping a run", { timeout: 5000 }, async () => {
    assert.throws(() => serveManagedDelegationTasks(() => task, undefined, undefined, "typo"), /invalid_task_mode/);
    for (const mode of ["observe", "detached"]) {
      const actions = [];
      await withWire(action => { actions.push(action); return task; }, async rpc => {
        const params = { taskId: task.taskId, _meta: metadata };
        const call = { name: toolName, arguments: {}, _meta: metadata };
        assert.equal((await rpc("tools/call", { ...call, arguments: { mode: "control" } })).error.code, -32602);
        assert.equal((await rpc("tools/call", call)).result.taskId, task.taskId);
        assert.deepEqual((await rpc("tasks/cancel", params)).error,
          { code: -32602, message: "task_control_not_enabled" });
        if (mode === "observe") assert.equal((await rpc("tasks/update", { ...params, inputResponses: {} })).error.message,
          "task_control_not_enabled");
        assert.equal((await rpc("tasks/get", params)).result.status, "working");
        assert.deepEqual(actions, [{ kind: mode === "observe" ? "recover" : "start" }, { kind: "get", taskId: task.taskId }]);
      }, mode);
    }
  });

  test("task details, processing errors, tool errors and acknowledgements follow the owner's state", { timeout: 5000 }, async () => {
    let observation = task;
    const actions = [];
    await withWire(action => {
      actions.push(action);
      if (action.taskId && action.taskId !== task.taskId) return null;
      if (observation instanceof Error) throw observation;
      return observation;
    }, async rpc => {
      const call = (method, params = { taskId: task.taskId }) => rpc(method, { ...params, _meta: metadata });
      for (const method of ["tasks/get", "tasks/update", "tasks/cancel"]) {
        const reply = await call(method, { taskId: "foreign", inputResponses: {} });
        assert.deepEqual(reply.error, { code: -32602, message: "managed_task_unavailable" });
      }
      for (const [method, params, kind] of [
        ["tasks/update", { taskId: task.taskId, inputResponses: { unsolicited: { action: "accept" } } }, "update"],
        ["tasks/cancel", { taskId: task.taskId }, "cancel"],
      ]) {
        const reply = await call(method, params);
        assert.deepEqual(Object.keys(reply.result).sort(), ["_meta", "resultType"]);
        assert.equal(reply.result.resultType, "complete");
        assert.deepEqual(actions.at(-1), { kind, taskId: task.taskId });
        assert.equal((await call("tasks/get")).result.status, "working");
      }
      for (const terminal of [
        { status: "completed", result: { ...completed, isError: true } },
        { status: "failed", error: { code: -32603, message: "Execution interrupted" } }, { status: "cancelled" },
      ]) {
        observation = { ...task, ...terminal, privateOwnerData: "private" };
        const created = (await call("tools/call", { name: toolName })).result;
        assert.equal(created.resultType, "task");
        assert.equal(created.status, terminal.status);
        assert.equal(created.result, undefined);
        assert.equal(created.error, undefined);
        const detailed = (await call("tasks/get")).result;
        assert.equal(detailed.resultType, "complete");
        assert.equal(detailed.status, terminal.status);
        assert.deepEqual(detailed.result, terminal.result);
        assert.deepEqual(detailed.error, terminal.error);
        assert.equal(detailed.privateOwnerData, undefined);
      }
      for (const [reason, code] of [["managed_task_expired", -32602], ["managed_task_grant_unattributed", -32602], ["task_binding_unavailable", -32602],
        ["task_runtime_changed", -32602], ["managed_task_cancellation_unconfirmed", -32603]]) {
        observation = Object.assign(new Error(reason), { code });
        assert.deepEqual((await call("tasks/cancel")).error, { code, message: reason });
      }
      observation = Object.assign(new Error("repository_delegation_attachment_not_prepared"), { code: -32602 });
      assert.deepEqual((await call("tools/call", { name: toolName })).error, {
        code: -32602, message: "repository_delegation_attachment_not_prepared",
      });
      for (observation of [new Error("/private/operator/home"), Object.assign(new Error("secret"), { code: -32602 }),
        { ...task, taskId: "different-binding" }, { ...task, status: "completed" },
        { ...task, status: "input_required", inputRequests: {} },
        { ...task, status: "completed", result: { content: [] } }]) {
        assert.deepEqual((await call("tasks/get")).error, { code: -32603, message: "task_service_unavailable" });
      }
    });
  });
}
