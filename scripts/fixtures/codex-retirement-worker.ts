import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { createCodexInteractiveRuntimePolicyForTestV01 } from "../../lib/vnext/native-host/codex-interactive-runtime-policy";
import { setTimeout as delay } from "node:timers/promises";
import { bindEnrolledServiceReadinessV01, serveCodexRetirementOwnerV01, startCoordinatedCodexApplicationV01, startEnrolledCodexApplicationV01, startEnrolledCodexServiceV01 } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { getLiveNativeHostRunServiceV01, LiveNativeHostRunServiceV01 } from "../../lib/vnext/runtime/live-native-host-run-service";
import type { NativeHostInteractiveRuntimeV01 } from "../../types/vnext/native-host-adapter";
import { runIngressPredecessor } from "./codex-ingress-restart";
import { reserveAndWait, runLaunchedFixture, runSuccessor, withLauncher } from "./codex-retirement-supervision";

// The fixture parent owns the fork, deadline and exit checks.
assert(process.connected && process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE === "1");
function start(input: {
  init: true;
  registry: unknown;
  target: NativeHostInteractiveRuntimeV01;
  mode: "withdrawn" | "assignable";
}) {
  assert(input.init === true && (input.mode === "withdrawn" || input.mode === "assignable"));
  const forbidden = (): never => { throw new Error("retirement_worker_observation_only"); };
  const service = new LiveNativeHostRunServiceV01({
    open_database: forbidden,
    adapter_factory: forbidden,
    interactive_runtimes: createCodexInteractiveRuntimePolicyForTestV01({
      recovery_only: input.mode === "withdrawn" ? [input.target] : [],
      for_new_task: forbidden,
      retained_adapter: forbidden,
    }, input.registry),
  });
  process.once("disconnect", async () => {
    await service.shutdown();
    if (process.argv[2] === "service") writeFileSync(process.argv[3] + ".shutdown", "");
  });
  serveCodexRetirementOwnerV01(service);
}

async function gatedService(prefix: string, timeout: number) {
  const forbidden = (): never => { throw new Error("execution_forbidden"); };
  const began = performance.now();
  const coordinated = process.argv[2] === "coordinated";
  const routes = coordinated ? (await import("./codex-drain-server")).drainServerFixture(prefix) : prefix.endsWith(".gate")
    ? (await import("./codex-enrolled-routes")).applicationFixture(prefix) : undefined;
  const pending = coordinated && routes
    ? startCoordinatedCodexApplicationV01(routes.options, JSON.parse(process.argv[5]!), timeout)
    : routes ? startEnrolledCodexApplicationV01(routes.options, timeout)
    : startEnrolledCodexServiceV01({ open_database: forbidden, adapter_factory: forbidden }, timeout);
  const held = () => assert.throws(() => getLiveNativeHostRunServiceV01(),
    { code: "live_host_dispatch_unavailable", status: 503 });
  if (routes) held();
  writeFileSync(prefix + ".ready", "");
  let host: LiveNativeHostRunServiceV01;
  try {
    host = await pending;
  } catch (error) {
    assert(error instanceof Error && error.message === "codex_service_start_refused");
    if (prefix.endsWith(".deadline")) assert(performance.now() - began >= timeout - 1);
    writeFileSync(prefix + ".denied", "");
    return;
  }
  try {
    if (routes) held();
    // Startup must leave the ordinary interactive authority check intact.
    writeFileSync(prefix + ".entered", "");
    const config = { workspace_id: "isolated", project_id: "gated" } as Parameters<typeof host.start>[0]["config"];
    await assert.rejects(host.start({ mode: "interactive", config }),
      { code: "live_host_operator_authority_required", status: 401 });
    // The application installs its predicate only after the ordinary
    // interactive handler has answered. Registration alone cannot answer.
    bindEnrolledServiceReadinessV01(host, () => {
      if (existsSync(prefix + ".broken")) throw new Error("fixture_handler_unavailable");
      return !existsSync(prefix + ".busy") && !host.readRepositoryControllerObservationV01(config, "probe").owned;
    });
    assert.throws(() => bindEnrolledServiceReadinessV01(host, () => true));
    writeFileSync(prefix + ".started", "");
    const deadline = performance.now() + 10_000;
    if (routes) await routes.exercise(host, deadline);
    while (!existsSync(prefix + ".stop")) {
      assert(performance.now() < deadline, "missing fixture cleanup");
      await delay(10);
    }
  } finally {
    const closed = host.shutdown();
    if (routes) held();
    await closed;
    if (process.connected) process.disconnect?.();
  }
}

if (process.argv[2] === "ingress-predecessor") {
  void runIngressPredecessor(__filename, process.argv[3]!, process.argv[4]!, withLauncher).finally(() => {
    if (process.connected) process.disconnect?.();
  });
} else if (process.argv[2] === "gated" || process.argv[2] === "coordinated") {
  void gatedService(process.argv[3]!, Number(process.argv[4]));
} else if (process.argv[2] === "service") {
  runLaunchedFixture(__filename, process.argv[3]!, ({ input, registry }) =>
    start({ init: true, registry, mode: "withdrawn", target: input.target }));
} else if (process.argv[2] === "interrupt") {
  reserveAndWait(__filename);
} else if (process.argv[2] === "successor") {
  void runSuccessor(__filename, process.argv[3]!).finally(() => {
    if (process.connected) process.disconnect?.();
  });
} else {
  process.once("message", (input: Parameters<typeof start>[0]) => {
    start(input);
    process.send!({ ready: true });
  });
}
