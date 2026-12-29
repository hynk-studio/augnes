import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";

import { POST as repository } from "../../app/api/augnes/repository-execution/route";
import { GET, POST } from "../../app/api/vnext/operator/host-round-trip/route";
import type { LiveNativeHostRunServiceV01 as Service } from "../../lib/vnext/runtime/live-native-host-run-service";
import { openVNextLocalOperatorDatabaseV01 } from "../../lib/vnext/runtime/local-operator-session";
import { createDrainControlFixture } from "./codex-drain-controls";
import { project } from "./codex-enrolled-routes";

// Each enrolled process owns a real loopback listener and a private synthetic
// client. Only phase markers cross the fixture boundary, never credentials.
export function drainServerFixture(prefix: string) {
  const adapter = createDrainControlFixture();
  const options = { adapter_factory: adapter.adapter_factory, open_database: openVNextLocalOperatorDatabaseV01 };
  const token = randomUUID();
  Object.assign(process.env, {
    AUGNES_RUNTIME_INSTANCE_ID: randomUUID(), AUGNES_RUNTIME_GENERATION_ID: randomUUID(),
    AUGNES_RUNTIME_REPOSITORY_FINGERPRINT: "sha256:" + "1".repeat(64),
    AUGNES_COMPANION_PROXY_TOKEN: token,
  });

  async function exercise(host: Service, deadline: number) {
    function activate(name: string) {
      const session = project(name);
      const { config } = session;
      Object.assign(process.env, {
        AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: config.workspace_id,
        AUGNES_VNEXT_OPERATOR_PROJECT_ID: config.project_id, AUGNES_VNEXT_OPERATOR_ID: config.operator_id,
        AUGNES_DB_PATH: config.database_path,
      });
      return session;
    }
    let session = activate(prefix);
    const signal = (name: string) => writeFileSync(prefix + "." + name, "");
    const stopping = Symbol();
    async function wait(name: string, check = () => existsSync(prefix + "." + name)) {
      while (!check()) {
        if (existsSync(prefix + ".stop")) throw stopping;
        assert(performance.now() < deadline, name);
        await delay(10);
      }
    }

    const path = "/api/vnext/operator/host-round-trip";
    const repositoryPath = "/api/augnes/repository-execution";
    const server = createServer(async (input, output) => {
      const companion = input.url === repositoryPath && input.method === "POST";
      if (!companion && (input.url !== path || (input.method !== "GET" && input.method !== "POST"))) {
        output.writeHead(404).end();
        return;
      }
      try {
        const headers = new Headers();
        for (let i = 0; i < input.rawHeaders.length; i += 2) headers.append(input.rawHeaders[i]!, input.rawHeaders[i + 1]!);
        const init: RequestInit & { duplex: "half" } = { method: input.method, headers, duplex: "half" };
        if (input.method === "POST") init.body = Readable.toWeb(input) as ReadableStream<Uint8Array>;
        const request = new Request("http://127.0.0.1:" + input.socket.localPort + input.url, init);
        const response = await (companion ? repository : input.method === "GET" ? GET : POST)(request);
        output.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
      } catch { output.destroy(); }
    });
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      assert(address && typeof address !== "string");
      const origin = "http://127.0.0.1:" + address.port;
      const start = { action: "start_live" };
      async function call(code: number, body?: Record<string, unknown>) {
        const response = await fetch(origin + path, {
          method: body ? "POST" : "GET", body: body && JSON.stringify(body),
          headers: { origin, cookie: code === 401 ? "" : session.cookie, "content-type": "application/json", connection: "close" },
          signal: AbortSignal.timeout(1_500),
        });
        const value = await response.json();
        assert.equal(response.status, code, value.error_code);
        const rotated = response.headers.get("set-cookie")?.split(";")[0];
        if (body && response.ok) {
          assert(rotated && rotated !== session.cookie);
          session.cookie = rotated;
        } else assert(!response.headers.has("set-cookie"));
        if (code === 503) assert.equal(value.error_code, "live_host_draining");
        return value;
      }
      async function repositoryClosed() {
        for (const body of [{ action: "start" }, { action: "resume_run" }, { action: "managed_task", task_action: "start" }]) {
          const response = await fetch(origin + repositoryPath, {
            method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(1_500),
            headers: {
              origin, connection: "close", "content-type": "application/json", "x-augnes-companion-proxy": token,
              "x-augnes-repository-execution": "repository-execution-attachment-v0.1",
              "x-augnes-runtime-instance": process.env.AUGNES_RUNTIME_INSTANCE_ID!,
              "x-augnes-runtime-generation": process.env.AUGNES_RUNTIME_GENERATION_ID!,
              "x-augnes-runtime-repository": process.env.AUGNES_RUNTIME_REPOSITORY_FINGERPRINT!,
            },
          });
          const { error } = await response.json();
          assert.equal(response.status, 503, body.action);
          assert.equal(error.code, body.action === "managed_task" ? "task_operation_unconfirmed" : "live_host_draining");
          assert(!response.headers.has("set-cookie"));
        }
      }
      async function idle() {
        const { live_run } = await call(200);
        assert.equal(live_run.status, "idle");
        assert.equal(live_run.run_ref, null);
      }
      await call(401);
      signal("online");
      await wait("probeclosed");
      await call(503, start);
      await call(503, { action: "resume", run_ref: "missing", control_revision: 0 });
      await call(503, {});
      await repositoryClosed();
      await idle();
      assert.deepEqual(adapter.invocations, []);
      // Start reading a mutation while only the external gate is closed.
      // Its body completes after explicit opening, in the same local epoch.
      const body = Promise.withResolvers<void>();
      const delayed = POST(new Request(origin + path, {
        method: "POST", duplex: "half",
        headers: { origin, host: address.address + ":" + address.port, cookie: session.cookie, "content-type": "application/json" },
        body: new ReadableStream({
          async start(stream) {
            await body.promise;
            stream.enqueue(new TextEncoder().encode(JSON.stringify(start)));
            stream.close();
          },
        }),
      } as RequestInit));
      signal("closed");
      try { await wait("startwork"); }
      finally {
        body.resolve();
        const stale = await delayed;
        assert.equal(stale.status, 503);
        assert.equal((await stale.json()).error_code, "live_host_draining");
        assert(!stale.headers.has("set-cookie"));
        assert.deepEqual(adapter.invocations, []);
      }
      const run = (await call(202, start)).live_run.run_ref;
      const { control, result } = adapter.active;
      const approve = await adapter.reportRunning(run);
      async function read(status: string) {
        const { live_run } = await call(200);
        assert.equal(live_run.run_ref, run);
        assert.equal(live_run.status, status);
        return live_run.control_revision;
      }
      await read("running");
      signal("active");
      await wait("paused");
      await call(503, start);
      await read("running");
      const cancel = prefix.endsWith(".a");
      const terminal = cancel ? "cancelled" : "completed";
      async function finish() {
        assert.equal(control.cancellation_signal.aborted, cancel);
        adapter.release();
        assert.equal((await result).outcome, terminal);
        await wait(terminal, () => host.read(session.config).status === terminal);
        await read(terminal);
      }
      if (cancel) {
        await approve(async body => {
          const { live_run, status } = await call(200, body);
          assert.equal(live_run.run_ref, run);
          if (body) assert.equal(status, "decision_admitted");
          return live_run;
        });
        const revision = await read("running");
        const ack = await call(200, { action: "cancel", run_ref: run, control_revision: revision });
        assert.equal(ack.status, "cancellation_admitted");
        await finish();
      }
      signal("checked");
      await wait("finish");
      if (cancel) await read(terminal);
      else {
        await read("running");
        await finish();
      }
      signal("settled");
      await wait("localonly");
      await call(503, start);
      await read(terminal);
      assert.deepEqual(adapter.invocations, [run]);
      signal("blocked");
      await wait("reopened");
      const replay = await call(200, start);
      assert.equal(replay.status, "exact_replay");
      assert.equal(replay.live_run.run_ref, run);
      assert.deepEqual(adapter.invocations, [run]);
      signal("verified");
      // Exact replay cannot prove that a fresh invocation was prevented. Use
      // independent work and retain the same credential across refusal/retry.
      session = activate(prefix + ".fresh");
      signal("prepared");
      await wait("skew");
      await call(503, start);
      await idle();
      assert.deepEqual(adapter.invocations, [run]);
      signal("skewheld");
      await wait("restored");
      const accepted = await call(202, start);
      assert.equal(accepted.status, "accepted");
      const fresh = accepted.live_run.run_ref;
      assert(fresh && fresh !== run);
      assert.deepEqual(adapter.invocations, [run, fresh]);
      await wait("fresh completion", () => host.read(session.config).status === "completed");
      const completed = (await call(200)).live_run;
      assert.equal(completed.run_ref, fresh);
      assert.equal(completed.status, "completed");
      session = activate(prefix + ".partial");
      signal("positive");
      await wait("lost");
      await call(503, start);
      await idle();
      assert.deepEqual(adapter.invocations, [run, fresh]);
      signal("held");
      await wait("stop");
    } catch (error) {
      if (error !== stopping) throw error;
    } finally {
      adapter.release();
      const closed = new Promise<void>(resolve => server.close(() => resolve()));
      server.closeAllConnections();
      await closed;
    }
  }
  return { options, exercise };
}
