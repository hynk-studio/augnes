import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";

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
  Object.assign(process.env, {
    AUGNES_RUNTIME_INSTANCE_ID: randomUUID(), AUGNES_RUNTIME_GENERATION_ID: randomUUID(),
    AUGNES_RUNTIME_REPOSITORY_FINGERPRINT: "sha256:" + "1".repeat(64),
  });

  async function exercise(host: Service, deadline: number) {
    const session = project(prefix);
    const { config } = session;
    Object.assign(process.env, {
      AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: config.workspace_id,
      AUGNES_VNEXT_OPERATOR_PROJECT_ID: config.project_id, AUGNES_VNEXT_OPERATOR_ID: config.operator_id,
      AUGNES_DB_PATH: config.database_path,
    });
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
    const server = createServer(async (input, output) => {
      if (input.url !== path || (input.method !== "GET" && input.method !== "POST")) {
        output.writeHead(404).end();
        return;
      }
      try {
        const headers = new Headers();
        for (let i = 0; i < input.rawHeaders.length; i += 2) headers.append(input.rawHeaders[i]!, input.rawHeaders[i + 1]!);
        const init: RequestInit & { duplex: "half" } = { method: input.method, headers, duplex: "half" };
        if (input.method === "POST") init.body = Readable.toWeb(input) as ReadableStream<Uint8Array>;
        const request = new Request("http://127.0.0.1:" + input.socket.localPort + path, init);
        const response = await (input.method === "GET" ? GET : POST)(request);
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
        } else assert(!rotated);
        if (code === 503) assert.equal(value.error_code, "live_host_draining");
        return value;
      }
      await call(401);
      signal("online");
      await wait("startwork");
      const run = (await call(202, start)).live_run.run_ref;
      const { control, result } = adapter.active;
      await control.lifecycle_sink!.report_event({ event_id: "native-host-event:roster-running",
        run_id: run, state: "running", event_kind: "thread_status_changed", observed_at: new Date().toISOString(),
        coverage: "observed", host_refs: [], bounded_metadata: {} });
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
      const revision = await read("running");
      const cancel = prefix.endsWith(".a");
      const terminal = cancel ? "cancelled" : "completed";
      async function finish() {
        assert.equal(control.cancellation_signal.aborted, cancel);
        adapter.release();
        assert.equal((await result).outcome, terminal);
        await wait(terminal, () => host.read(config).status === terminal);
        await read(terminal);
      }
      if (cancel) {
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
      await wait("reopened");
      const replay = await call(200, start);
      assert.equal(replay.status, "exact_replay");
      assert.equal(replay.live_run.run_ref, run);
      assert.deepEqual(adapter.invocations, [run]);
      signal("verified");
      await wait("lost");
      await call(503, start);
      await read(terminal);
      assert.deepEqual(adapter.invocations, [run]);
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
