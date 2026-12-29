import type { CodexFeasibilityWindowV01, CodexScopedTaskV01 } from "./codex-scoped-task";
import type { NativeHostAdapterV01, NativeHostInteractiveRuntimeV01, NativeHostObservedCheckV01, NativeHostRequestV01, NativeHostRunModeV01 } from "@/types/vnext/native-host-adapter";
import type { DirectNativeHostRoundTripDependenciesV01, NativeHostTimeoutSchedulerV01 } from "@/lib/vnext/runtime/direct-native-host-round-trip";

export interface InteractiveTaskIdentityV01 {
  readonly workspace_id: string;
  readonly project_id: string;
  readonly packet_id: string;
  readonly packet_fingerprint: string;
}

export type InteractiveRuntimeRouteV01 =
  | { kind: "start"; task: InteractiveTaskIdentityV01 }
  | { kind: "resume"; runtime: NativeHostInteractiveRuntimeV01 };

/** Supplied only at trusted host composition. A selection may narrow the
 * executor within one contract. It cannot change the contract or grant access. */
export interface InteractiveRuntimePolicyV01 {
  /** Read the actual assignment fence without consulting a task or an executor. */
  recoveryOnly(runtime: NativeHostInteractiveRuntimeV01): boolean;
  readonly pin: NativeHostInteractiveRuntimeV01;
  bind(route: InteractiveRuntimeRouteV01, ordinary: NativeHostAdapterV01): {
    readonly adapter: NativeHostAdapterV01;
    /** Last check of new-task assignment under the admission write lock. */
    readonly confirm_assignment?: () => void;
  };
}

/** Compatibility input owned by this static host composition, never an HTTP,
 * persisted or environment-selectable execution extension. */
export interface NativeHostExecutionCompositionOptionsV01 {
  interactive_runtimes?: InteractiveRuntimePolicyV01;
  adapter_factory?: (scope?: CodexScopedTaskV01) => NativeHostAdapterV01;
  scoped_task?: Readonly<{ scope: CodexScopedTaskV01; window: CodexFeasibilityWindowV01 }>;
  timeout_ms?: number;
  stop_settle_timeout_ms?: number;
}

export interface NativeHostExecutionTimeoutsV01 {
  timeout_ms: number;
  stop_settle_timeout_ms: number;
}

/** Only the composition can associate an attempt with concrete host material.
 * The lifecycle sees bounded scheduling and settlement responsibilities. */
export interface NativeHostExecutionAttemptV01 extends NativeHostExecutionTimeoutsV01 {
  before_invoke(request: NativeHostRequestV01): Promise<void>;
  schedule(scheduler: NativeHostTimeoutSchedulerV01): NativeHostTimeoutSchedulerV01;
  finish(completed: boolean): void;
}

export interface NativeHostExecutionCompositionV01 {
  timeouts(): NativeHostExecutionTimeoutsV01;
  begin(mode: NativeHostRunModeV01): NativeHostExecutionAttemptV01 | undefined;
  assertReplayAllowed(attempt: NativeHostExecutionAttemptV01 | undefined): void;
  assertResumeAllowed(): void;
  interactive_runtimes?: InteractiveRuntimePolicyV01;
  fixedInteractivePin?(): NativeHostInteractiveRuntimeV01 | undefined;
  createAdapter(attempt?: NativeHostExecutionAttemptV01): NativeHostAdapterV01;
  currentAdapter(): NativeHostAdapterV01;
  roundTripDependencies(attempt?: NativeHostExecutionAttemptV01): Pick<DirectNativeHostRoundTripDependenciesV01, "scoped_task">;
  release(): Promise<void>;
}

/** Fixed trusted composition: an explicit unscoped adapter never resolves the
 * concrete Codex constructor through this boundary. Keep synchronous readers
 * synchronous; these literal requires are lazy, not a module/plugin registry. */
export function composeNativeHostExecutionV01<T extends NativeHostExecutionCompositionOptionsV01>(
  input: T,
  defaults: NativeHostExecutionTimeoutsV01,
): { options: T; execution: NativeHostExecutionCompositionV01 } {
  if (input.scoped_task) {
    if (input.interactive_runtimes) throw new Error("scoped_interactive_runtime_policy_refused");
    const options = Object.freeze({ ...input, scoped_task: Object.freeze({ ...input.scoped_task }) });
    const { composeCodexScopedLiveExecutionV01 } = require("./codex-live-host-composition") as typeof import("./codex-live-host-composition");
    return { options, execution: composeCodexScopedLiveExecutionV01(options, defaults) };
  }
  const interactive_runtimes = input.interactive_runtimes;
  if (interactive_runtimes !== undefined) {
    const { assertCodexInteractiveRuntimePolicyV01 } = require("./codex-interactive-runtime-policy") as typeof import("./codex-interactive-runtime-policy");
    assertCodexInteractiveRuntimePolicyV01(interactive_runtimes);
  }
  const createAdapter = () => {
    const injected = input.adapter_factory?.(undefined);
    if (injected != null) return injected;
    const { createCodexAppServerAdapterV01 } = require("./codex-app-server-adapter") as typeof import("./codex-app-server-adapter");
    return createCodexAppServerAdapterV01({ scoped_task: undefined });
  };
  return {
    options: input,
    execution: {
      timeouts: () => ({
        timeout_ms: input.timeout_ms ?? defaults.timeout_ms,
        stop_settle_timeout_ms: input.stop_settle_timeout_ms ?? defaults.stop_settle_timeout_ms,
      }),
      begin: () => undefined,
      assertReplayAllowed: () => {},
      assertResumeAllowed: () => {},
      interactive_runtimes,
      fixedInteractivePin() {
        if (interactive_runtimes || input.adapter_factory) return undefined;
        const { selectPinnedCodexQualifiedRuntimeV01 } = require("./codex-qualified-runtime-registry") as typeof import("./codex-qualified-runtime-registry");
        const { codexInteractiveRuntimeV01 } = require("./codex-managed-runtime-store") as typeof import("./codex-managed-runtime-store");
        return codexInteractiveRuntimeV01(selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" }));
      },
      createAdapter,
      currentAdapter: createAdapter,
      roundTripDependencies: () => ({}),
      release: async () => {},
    },
  };
}

/** Compatibility scope enters only this fixed host-owned binding. The common
 * round trip cannot accept replacement validators from its callers. */
export function bindNativeHostRoundTripExecutionV01(scope?: CodexScopedTaskV01):
  ReturnType<typeof import("./codex-native-host-round-trip-binding").createCodexNativeHostRoundTripBindingV01> | null {
  if (!scope) return null;
  const { createCodexNativeHostRoundTripBindingV01 } = require("./codex-native-host-round-trip-binding") as typeof import("./codex-native-host-round-trip-binding");
  return createCodexNativeHostRoundTripBindingV01(scope);
}

/** Resolve the private byte witness only for a selected offline result. Other
 * round trips need neither the Pi controller nor its subprocess machinery. */
export function readOfflineFilePatchEvidenceV01(requestId: string, check: NativeHostObservedCheckV01) {
  const controller = require("./pi-file-patch-adapter") as typeof import("./pi-file-patch-adapter");
  return controller.readVerifiedPiFilePatch(requestId, check);
}
