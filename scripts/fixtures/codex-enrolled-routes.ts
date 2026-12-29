import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { POST as repository } from "../../app/api/augnes/repository-execution/route";
import { GET as automation } from "../../app/api/vnext/operator/automation-cycle/route";
import { GET, POST } from "../../app/api/vnext/operator/host-round-trip/route";
import { createVNextOperatorHostRoundTripHandlerV01, createVNextOperatorHostRoundTripReadHandlerV01 } from "../../app/api/vnext/operator/host-round-trip/handlers";
import { beginEnrolledApplicationDrainV01 } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { createDrainControlFixture } from "./codex-drain-controls";
import { LOCAL_PROJECT_VERIFICATION_ADAPTER_VERSION_V01 } from "../../lib/vnext/native-host/local-project-verification-adapter";
import { getOrCreateCanonicalProjectForLocalRootV01, getOrCreateDefaultWorkspaceIdentityV01, normalizeLocalProjectRootRefV01 } from "../../lib/vnext/persistence/project-identity-registry";
import { readActiveProjectSelectionV01, selectActiveProjectV01 } from "../../lib/vnext/persistence/project-lifecycle-registry";
import { getLiveNativeHostRunServiceV01, LiveNativeHostRunServiceV01 as Service } from "../../lib/vnext/runtime/live-native-host-run-service";
import {
  consumeVNextLocalOperatorBootstrapV01, issueVNextLocalOperatorBootstrapV01,
  openVNextLocalOperatorDatabaseV01, VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01,
} from "../../lib/vnext/runtime/local-operator-session";
import { defineInitialProjectWorkV01 } from "../../lib/vnext/runtime/project-work-initialization";

// A disposable project and fresh operator session in the launcher's private
// directory. No real user credentials or provider connections enter this test.
export function project(prefix: string) {
  const database_path = prefix + ".db";
  const db = openVNextLocalOperatorDatabaseV01({ database_path });
  try {
    const { workspace_id } = getOrCreateDefaultWorkspaceIdentityV01(db);
    const root = prefix + ".project";
    mkdirSync(root);
    const { project_id } = getOrCreateCanonicalProjectForLocalRootV01(db, {
      workspace_id, display_name: "Enrolled route",
      local_root: normalizeLocalProjectRootRefV01(root, { base_path: path.dirname(root) }),
    }).project;
    const previous = readActiveProjectSelectionV01(db, workspace_id);
    selectActiveProjectV01(db, { workspace_id, project_id, expected_project_id: previous?.project_id ?? null,
      expected_revision: previous?.selection_revision ?? null, now: new Date().toISOString() });
    const config = { enabled: true as const, workspace_id, project_id, operator_id: "operator:enrolled", database_path };
    const { bootstrap_token } = issueVNextLocalOperatorBootstrapV01(db, { config });
    const { credential } = consumeVNextLocalOperatorBootstrapV01(db, { config, bootstrap_token });
    const work = defineInitialProjectWorkV01(db, { config, credential, request: {
      action: "define_initial_project_work", workspace_id, project_id, expected_active_project_id: project_id,
      expected_active_selection_revision: readActiveProjectSelectionV01(db, workspace_id)!.selection_revision,
      expected_initialization_state: "not_defined", goal: "Verify local dispatch",
      success_criteria: ["Return a deterministic result"], non_goals: ["External effects"],
    } });
    return { config, cookie: VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01 + "=" + work.session_admission.cookie_value };
  } finally { db.close(); }
}

export function applicationFixture(prefix: string) {
  const { invocations, adapter_factory, verify } = createDrainControlFixture();
  const options = {
    adapter_factory,
    open_database: openVNextLocalOperatorDatabaseV01,
  };
  // Both hosts have the same supervisor identity and adapter configuration.
  Object.assign(process.env, {
    AUGNES_RUNTIME_INSTANCE_ID: randomUUID(), AUGNES_RUNTIME_GENERATION_ID: randomUUID(),
    AUGNES_RUNTIME_REPOSITORY_FINGERPRINT: "sha256:" + "1".repeat(64),
  });

  async function exercise(host: Service, deadline: number) {
    async function wait(signal: string) {
      while (!existsSync(prefix + "." + signal)) {
        assert(performance.now() < deadline && !existsSync(prefix + ".stop"), signal);
        await delay(10);
      }
    }
    await wait("exercise");
    const { config, cookie } = project(prefix);
    const token = randomUUID();
    Object.assign(process.env, {
      AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: config.workspace_id,
      AUGNES_VNEXT_OPERATOR_PROJECT_ID: config.project_id, AUGNES_VNEXT_OPERATOR_ID: config.operator_id,
      AUGNES_DB_PATH: config.database_path, AUGNES_COMPANION_PROXY_TOKEN: token,
    });
    const origin = "http://127.0.0.1";
    const request = (method: "GET" | "POST", session = cookie, name = "host-round-trip") =>
      new Request(origin + "/api/vnext/operator/" + name, { method,
        headers: { host: "127.0.0.1", origin, cookie: session, "content-type": "application/json" },
        body: method === "POST" ? JSON.stringify({ action: "start_live" }) : undefined });
    const prepare = () => repository(new Request(origin + "/api/augnes/repository-execution", {
      method: "POST", headers: { "content-type": "application/json", "x-augnes-companion-proxy": token,
        "x-augnes-repository-execution": "repository-execution-attachment-v0.1" },
      body: JSON.stringify({ action: "request_start", workspace_id: config.workspace_id,
        project_id: config.project_id, attachment_id: "missing" }),
    }));
    async function refused(response: Response, code = "live_host_dispatch_unavailable") {
      assert.equal(response.status, 503);
      const result = await response.json();
      assert.equal(result.error_code ?? result.error?.code, code);
      assert(!response.headers.has("set-cookie"));
    }

    const other = new Service(options);
    const reads = mock.method(Service.prototype, "read");
    const starts = mock.method(Service.prototype, "start");
    const capabilities = mock.method(Service.prototype, "readCapabilityContractV01");
    try {
      assert.equal((await GET(request("GET", ""))).status, 401);
      assert(getLiveNativeHostRunServiceV01() === host);
      const injected = { live_service: other };
      await refused(await createVNextOperatorHostRoundTripReadHandlerV01(injected)(request("GET")));
      await refused(await createVNextOperatorHostRoundTripHandlerV01(injected)(request("POST")));
      globalThis.__augnesLiveNativeHostRunServiceV01 = other;
      await refused(await GET(request("GET")));
      await refused(await POST(request("POST")));
      await refused(await prepare());
      writeFileSync(prefix + ".swapped", "");
      await wait("restore");
      globalThis.__augnesLiveNativeHostRunServiceV01 = undefined;
      await refused(await GET(request("GET")));
      assert(globalThis.__augnesLiveNativeHostRunServiceV01 === undefined);
      assert.equal(starts.mock.callCount() + reads.mock.callCount() + invocations.length, 0);
      globalThis.__augnesLiveNativeHostRunServiceV01 = host;
      writeFileSync(prefix + ".restored", "");
      await wait("confirmed");

      // The product automation role must still use its own local adapter.
      assert.equal((await automation(request("GET", cookie, "automation-cycle"))).status, 200);
      assert.equal(capabilities.mock.callCount(), 1);
      const call = capabilities.mock.calls[0]!;
      assert(call.this !== host && call.this !== other);
      assert.equal(call.result?.adapter_version, LOCAL_PROJECT_VERIFICATION_ADAPTER_VERSION_V01);
      assert.equal(call.result?.provider_egress, "forbidden");
      const attachment = await prepare();
      assert.equal(attachment.status, 200);
      assert.equal((await attachment.json()).status, "blocked");

      // The handler and owner can belong to different bundles in one realm.
      // Preserve the owner's exact refusal, never a lookalike from unknown code.
      const separate = require(__filename + ".routes.cjs") as typeof import("../../app/api/vnext/operator/host-round-trip/route");
      const cancel = () => separate.POST(new Request(origin + "/api/vnext/operator/host-round-trip", {
        method: "POST", headers: { host: "127.0.0.1", origin, cookie, "content-type": "application/json" },
        body: JSON.stringify({ action: "cancel", run_ref: "missing", control_revision: 0 }),
      }));
      const missing = await cancel();
      assert.equal(missing.status, 409);
      assert.equal((await missing.json()).error_code, "live_host_run_scope_mismatch");
      const imitation = mock.method(host, "cancel", async () => {
        throw Object.assign(new Error(), { name: "LiveNativeHostRunServiceErrorV01", code: "private", status: 409 });
      });
      try {
        const unknown = await cancel();
        assert.equal(unknown.status, 500);
        assert.equal((await unknown.json()).error_code, "direct_host_round_trip_failed");
        assert.equal(imitation.mock.callCount(), 1);
      } finally { imitation.mock.restore(); }

      // Hold one request across both transitions. A second request enters
      // during the drain and also completes after the owner reopens.
      const barrier = Promise.withResolvers<void>();
      const delayed = (url: string, headers: HeadersInit, action: string) => new Request(url, {
        method: "POST", headers, duplex: "half", body: new ReadableStream({
          async start(stream) {
            await barrier.promise;
            stream.enqueue(new TextEncoder().encode(JSON.stringify({ action })));
            stream.close();
          },
        }),
      } as RequestInit & { duplex: "half" });
      const source = request("POST");
      const first = separate.POST(delayed(source.url, source.headers, "start_live"));
      const drain = beginEnrolledApplicationDrainV01(host);
      assert.deepEqual(drain.inspect(), { status: "draining", requests: 1, controllers: 0 });
      assert.throws(drain.seal);
      const second = repository(delayed(origin + "/api/augnes/repository-execution", {
        "content-type": "application/json", "x-augnes-companion-proxy": token,
        "x-augnes-repository-execution": "repository-execution-attachment-v0.1",
      }, "start"));
      assert.equal(drain.inspect().requests, 2);
      writeFileSync(prefix + ".draining", "");
      await wait("reopen");
      drain.abort();
      assert.equal(drain.inspect().status, "hold");
      barrier.resolve();
      await refused(await first, "live_host_draining");
      await refused(await second, "live_host_draining");
      assert.equal(starts.mock.callCount(), 0);

      // Trigger cutover inside the operator mutation, after credential
      // validation. The original session must still work on a new request.
      let during!: ReturnType<typeof beginEnrolledApplicationDrainV01>;
      const racing = createVNextOperatorHostRoundTripHandlerV01({
        secret_source: { bytes(size) {
          during = beginEnrolledApplicationDrainV01(host);
          assert.equal(during.inspect().controllers, 1);
          assert.throws(during.seal);
          return randomBytes(size);
        } },
      });
      await refused(await racing(request("POST")), "live_host_draining");
      assert.equal(starts.mock.callCount(), 1);
      assert.equal(invocations.length, 0);
      assert.throws(drain.abort);
      assert.equal(during.inspect().status, "drained");
      during.abort();
      starts.mock.resetCalls();
      writeFileSync(prefix + ".reopened", "");
      await wait("retry");

      // Same session and nonce as the refused requests. Inspect actual method
      // receivers and the adapter invocation independently of HTTP status.
      const accepted = await POST(request("POST"));
      const result = await accepted.json();
      assert.equal(accepted.status, 202, result.error_code);
      assert.equal(starts.mock.callCount(), 1);
      assert(starts.mock.calls[0]!.this === host);
      const next = accepted.headers.get("set-cookie")!.split(";")[0]!;
      await refused(await racing(request("POST", next)), "live_host_draining");
      assert.equal(during.inspect().status, "draining");
      during.abort();
      const response = await GET(request("GET", next));
      assert.equal(response.status, 200);
      assert.equal((await response.json()).live_run.run_ref, result.live_run.run_ref);
      assert(reads.mock.callCount() > 0 && reads.mock.calls.every(item => item.this === host));
      assert.deepEqual(invocations, [result.live_run.run_ref]);
      await verify(host, (body, session) => new Request(origin + "/api/vnext/operator/host-round-trip", {
        method: body ? "POST" : "GET",
        headers: { host: "127.0.0.1", origin, cookie: session, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      }), next, result.live_run.run_ref, deadline);
      const final = beginEnrolledApplicationDrainV01(host);
      assert.equal(final.inspect().status, "drained");
      final.seal();
      assert.throws(final.abort);
      assert.throws(() => beginEnrolledApplicationDrainV01(host));
      await refused(await POST(request("POST", next)), "live_host_draining");
      writeFileSync(prefix + ".dispatched", "");
    } finally {
      globalThis.__augnesLiveNativeHostRunServiceV01 = host;
      mock.restoreAll();
      await other.shutdown();
    }
  }
  return { options, exercise };
}
