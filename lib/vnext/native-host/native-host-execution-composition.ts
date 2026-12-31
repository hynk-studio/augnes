import type { AutonomyRunSummary } from "@/types/autonomy-runner-execution";
import { parseStrictIsoTimestampV01 } from "@/lib/vnext/protocol-primitives";
import type { CodexFeasibilityWindowV01, CodexScopedTaskV01 } from "./codex-scoped-task";
import type { NativeHostAccountBindingV01, NativeHostAdapterV01, NativeHostObservedCheckV01, NativeHostRequestV01, NativeHostRunModeV01 } from "@/types/vnext/native-host-adapter";
import type { DirectNativeHostRoundTripDependenciesV01, NativeHostTimeoutSchedulerV01 } from "@/lib/vnext/runtime/direct-native-host-round-trip";

/** Compatibility input owned by this static host composition, never an HTTP,
 * persisted or environment-selectable execution extension. */
export interface NativeHostExecutionCompositionOptionsV01 {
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
    const options = Object.freeze({ ...input, scoped_task: Object.freeze({ ...input.scoped_task }) });
    const { composeCodexScopedLiveExecutionV01 } = require("./codex-live-host-composition") as typeof import("./codex-live-host-composition");
    return { options, execution: composeCodexScopedLiveExecutionV01(options, defaults) };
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
      createAdapter,
      currentAdapter: createAdapter,
      roundTripDependencies: () => ({}),
      release: async () => {},
    },
  };
}

export function readNativeHostAccountBindingV01(
  metadata: Readonly<Record<string, unknown>>,
): NativeHostAccountBindingV01 | undefined {
  const { host_owner_fingerprint, host_route_fingerprint } = metadata;
  const digest = /^sha256:[a-f0-9]{64}$/u;
  if (typeof host_owner_fingerprint !== "string" || !digest.test(host_owner_fingerprint) ||
      typeof host_route_fingerprint !== "string" || !digest.test(host_route_fingerprint)) return undefined;
  return { host_owner_fingerprint, host_route_fingerprint };
}

/** A reconnect spends the original wall-clock allowance, including time
 * disconnected. A different service can impose a smaller cap, never renew it. */
export function remainingNativeHostRunMsV01(
  run: Pick<AutonomyRunSummary, "started_at" | "updated_at" | "metadata">,
  observedAt: string,
): number {
  const limit = run.metadata.host_timeout_ms;
  const start = parseStrictIsoTimestampV01(run.started_at);
  const last = parseStrictIsoTimestampV01(run.updated_at);
  const now = parseStrictIsoTimestampV01(observedAt);
  if (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1 || limit > 900_000 ||
      start === null || last === null || now === null || now < start || now < last) return 0;
  return Math.max(0, limit - (now - start));
}

/** Check the durable observation against the selected ordinary build without
 * opening a host, reading its configuration or acquiring an executable. */
export function matchesNativeHostResumeRuntimeV01(
  adapter: Pick<NativeHostAdapterV01, "adapter_version" | "capability_version">,
  metadata: Readonly<Record<string, unknown>>,
): boolean {
  const { CODEX_APP_SERVER_CLIENT_VERSION_V01 } = require("@/types/vnext/codex-isolated-auth-projection") as typeof import("@/types/vnext/codex-isolated-auth-projection");
  if (metadata.adapter_version !== adapter.adapter_version ||
      metadata.capability_version !== adapter.capability_version) return false;
  if (adapter.adapter_version !== CODEX_APP_SERVER_CLIENT_VERSION_V01) return true;
  try {
    const { selectPinnedCodexQualifiedRuntimeV01 } = require("./codex-qualified-runtime-registry") as typeof import("./codex-qualified-runtime-registry");
    const { codexStoreArtifactFingerprintV01 } = require("./codex-managed-runtime-store") as typeof import("./codex-managed-runtime-store");
    const { artifact } = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
    const { codexOrdinaryStartupPolicyV01 } = require("./codex-runtime-implementation-binding") as typeof import("./codex-runtime-implementation-binding");
    const policy = codexOrdinaryStartupPolicyV01(artifact);
    const session = metadata.host_session_ref as { ref_type?: unknown; external_id?: unknown } | null;
    return policy !== null && metadata.host_cli_version === artifact.version &&
      metadata.host_runtime_fingerprint === codexStoreArtifactFingerprintV01(artifact) &&
      (policy === "legacy" || (!!readNativeHostAccountBindingV01(metadata) &&
        session?.ref_type === "host_session" && typeof session.external_id === "string" && !!session.external_id.trim()));
  } catch {
    return false;
  }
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
