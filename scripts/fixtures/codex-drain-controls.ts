import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import { GET, POST } from "../../app/api/vnext/operator/host-round-trip/route";
import { beginEnrolledApplicationDrainV01 } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { createDeterministicCodexAdapterV01 } from "../../lib/vnext/native-host/deterministic-codex-adapter";
import type { LiveNativeHostRunServiceV01 as Service } from "../../lib/vnext/runtime/live-native-host-run-service";
import type { ExternalRefV01 } from "../../types/vnext/external-ref";
import type {
  NativeHostAdapterV01, NativeHostInvocationControlV01, NativeHostInvocationV01, NativeHostRequestV01,
} from "../../types/vnext/native-host-adapter";

// Keep the result and the adapter's resource settlement independently observable.
export function createDrainControlFixture() {
  const base = createDeterministicCodexAdapterV01();
  const stopped = Promise.withResolvers<void>();
  const cleanup = Promise.withResolvers<void>();
  const invocations: string[] = [];
  let active: { task: NativeHostRequestV01; control: NativeHostInvocationControlV01; result: NativeHostInvocationV01["result"] };
  let stops = 0;
  const adapter_factory = (): NativeHostAdapterV01 => ({
    ...base,
    invoke(task, control) {
      invocations.push(task.run_id);
      const result = stopped.promise.then(() => base.invoke(task, control).result);
      active = { task, control, result };
      return {
        result,
        request_stop: async () => { stops++; stopped.resolve(); },
        settled: Promise.all([result, cleanup.promise]).then(() => {}),
      };
    },
  });

  async function reportRunning(run: string) {
    const { task, control } = active;
    const sink = control.lifecycle_sink!;
    const now = () => new Date().toISOString();
    const ref = (kind: string): ExternalRefV01 => ({
      ref_version: "external_ref.v0.1", ref_type: kind, external_id: kind + ":drain",
      provider: "codex", host: "app_server", observed_at: now(), trust_class: "direct_local_observation",
      compatibility_namespace: "client-runs-test.v0.1",
    });
    const host_refs = [ref("host_thread"), ref("host_turn")];
    assert.equal(task.run_id, run);
    await sink.report_event({ event_id: "native-host-event:drain-running", run_id: run, state: "running",
      event_kind: "thread_status_changed", observed_at: now(), coverage: "observed", host_refs, bounded_metadata: {} });
    return async function approve(route: (body?: Record<string, unknown>) => Promise<ReturnType<Service["read"]>>) {
      const approval_id = "native-host-approval:drain", fingerprint = "sha256:" + "3".repeat(64);
      const decision = sink.request_approval({
        approval_version: "native_host_approval.v0.1", approval_id, idempotency_fingerprint: fingerprint,
        workspace_id: task.workspace_id, project_id: task.project_id, run_id: run,
        packet_id: task.packet.packet_id, packet_fingerprint: task.packet.integrity.fingerprint,
        host_thread_ref: host_refs[0]!, host_turn_ref: host_refs[1]!, host_item_ref: ref("host_item"),
        host_request_ref: ref("host_approval_request"), operation_class: "command_execution",
        repository_relative_paths: [], network_resources: [], command_summary: "Inspect the project",
        command_fingerprint: null, resource_summary: "This project only", public_reason: "Check the existing request",
        public_risk_summary: "The deterministic adapter runs no commands", budget_impact: null,
        available_decisions: ["approve_once", "decline", "cancel_run"], issued_at: now(), expires_at: null, coverage: "observed",
      });
      const waiting = await route();
      assert.equal(waiting.status, "waiting_for_approval");
      assert(waiting.pending_approval);
      assert.equal(waiting.pending_approval.approval_ref, approval_id);
      await route({ action: "approve_once", run_ref: run, approval_ref: approval_id,
        control_revision: waiting.pending_approval.control_revision });
      assert.equal((await decision).decision, "approve_once");
      await sink.report_event({ event_id: "native-host-event:drain-resolved", run_id: run, state: "running",
        event_kind: "approval_resolved", observed_at: now(), coverage: "observed", host_refs,
        bounded_metadata: { approval_id, approval_fingerprint: fingerprint } });
    };
  }

  async function verify(host: Service, request: (body: Record<string, unknown> | undefined, cookie: string) => Request,
    cookie: string, run: string, deadline: number) {
    const { control, result } = active;
    const route = async (body?: Record<string, unknown>) => {
      const response = await (body ? POST : GET)(request(body, cookie));
      const value = await response.json();
      assert.equal(response.status, 200, value.error_code);
      assert.equal(value.live_run.run_ref, run);
      if (body) {
        const rotated = response.headers.get("set-cookie")?.split(";")[0];
        assert(rotated && rotated !== cookie, "control should rotate the operator nonce");
        cookie = rotated;
      }
      return value.live_run;
    };
    try {
      const approve = await reportRunning(run);
      const drain = beginEnrolledApplicationDrainV01(host);
      assert.equal(drain.inspect().status, "draining");
      const live = await route();
      assert.equal(live.status, "running");
      for (const body of [{ action: "start_live" }, { action: "resume", run_ref: run, control_revision: live.control_revision }]) {
        const response = await POST(request(body, cookie));
        assert.equal(response.status, 503);
        assert.equal((await response.json()).error_code, "live_host_draining");
        assert(!response.headers.has("set-cookie"));
      }

      await approve(route);
      const running = await route();
      assert.equal(running.status, "running");
      assert(!control.cancellation_signal.aborted);
      const cancelling = await route({ action: "cancel", run_ref: run, control_revision: running.control_revision });
      assert.equal(cancelling.status, "cancelling");
      assert(control.cancellation_signal.aborted);
      assert.equal(stops, 1);
      assert.equal((await result).outcome, "cancelled");
      await tick();
      assert.equal(drain.inspect().status, "draining");
      assert.equal(drain.inspect().controllers, 1);
      cleanup.resolve();
      while (drain.inspect().status === "draining") {
        assert(performance.now() < deadline, "controller must settle before the worker deadline");
        await tick();
      }
      assert.equal(drain.inspect().status, "drained");
      assert.equal((await route()).status, "cancelled");
      assert.deepEqual(invocations, [run]);
      drain.abort();
      assert.throws(() => drain.abort());
    } finally {
      stopped.resolve();
      cleanup.resolve();
    }
  }
  return {
    adapter_factory, verify, invocations, reportRunning,
    get active() { return active; },
    release() { stopped.resolve(); cleanup.resolve(); },
  };
}
