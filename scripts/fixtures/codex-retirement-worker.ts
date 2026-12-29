import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { createCodexInteractiveRuntimePolicyForTestV01 } from "../../lib/vnext/native-host/codex-interactive-runtime-policy";
import { serveCodexRetirementOwnerV01 } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { LiveNativeHostRunServiceV01 } from "../../lib/vnext/runtime/live-native-host-run-service";
import type { NativeHostInteractiveRuntimeV01 } from "../../types/vnext/native-host-adapter";
import { reserveAndWait, runLaunchedFixture, runSuccessor } from "./codex-retirement-supervision";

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

if (process.argv[2] === "service") {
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
