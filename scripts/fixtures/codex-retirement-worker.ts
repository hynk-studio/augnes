import assert from "node:assert/strict";
import { createCodexInteractiveRuntimePolicyForTestV01 } from "../../lib/vnext/native-host/codex-interactive-runtime-policy";
import { serveCodexRetirementOwnerV01 } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { LiveNativeHostRunServiceV01 } from "../../lib/vnext/runtime/live-native-host-run-service";
import type { NativeHostInteractiveRuntimeV01 } from "../../types/vnext/native-host-adapter";

// The fixture parent owns the fork, deadline and exit checks.
assert(process.connected && process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE === "1");
process.once("message", (input: {
  init: true;
  registry: unknown;
  target: NativeHostInteractiveRuntimeV01;
  mode: "withdrawn" | "assignable";
}) => {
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
  process.once("disconnect", async () => { await service.shutdown(); });
  serveCodexRetirementOwnerV01(service);
  process.send!({ ready: true });
});
