import type { CodexRollingIdentityV01 } from "./codex-rolling-stable-candidate";

// This is a choice of *unauthenticated test*, never a compatibility range.
// Per-release identity is checked separately against the frozen upstream tuple
// and the native bytes. A failed read-only probe cannot retry a legacy profile.
const firstDedicatedLogin = Object.freeze({
  version: "0.180.0",
  source: "cc8ab2ea5654c15673ca3095fee461c88429a0c3",
  archive: "sha256:831d567bcae971710c6f8ea876dc25c386d25b1f4c9149fad421e506ab5ade8a",
  native: "sha256:80203a1d83c9e8ec14ae4089f33adc3cd0d9df1007498cb129f14b2fe811316c",
});

export const ROLLING_STABLE_VERSION_V01 = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/u;
export function isNewerCodexRollingStableV01(candidate: string, qualified: string): boolean {
  if (typeof candidate !== "string" || typeof qualified !== "string" ||
      !ROLLING_STABLE_VERSION_V01.test(candidate) || !ROLLING_STABLE_VERSION_V01.test(qualified))
    throw new Error("codex_rolling_version_invalid");
  const left = candidate.split(".").map(BigInt), right = qualified.split(".").map(BigInt);
  for (let index = 0; index < 3; index++) if (left[index] !== right[index]) return left[index]! > right[index]!;
  return false;
}

const legacy = Object.freeze({
  id: "legacy_config.v1",
  methods: Object.freeze(["initialize", "initialized", "account/read", "config/read"]),
  serverArgs: Object.freeze(["app-server", "--stdio"]),
});
export const CODEX_READ_ONLY_PROBE_V01 = Object.freeze({
  id: "read_only_dedicated_login.v1",
  notifications: Object.freeze(["configWarning", "deprecationNotice", "warning"]),
  methods: Object.freeze(["initialize", "initialized", "account/read", "getAuthStatus", "config/read", "configRequirements/read"]),
  serverArgs: Object.freeze(["app-server", "--stdio", "--forced-login-method", "chatgpt"]),
});
export function codexRollingProfileV01(version: string) {
  return isNewerCodexRollingStableV01(firstDedicatedLogin.version, version) ? legacy : CODEX_READ_ONLY_PROBE_V01;
}

export function assertRollingProbeIdentityV01(candidate: CodexRollingIdentityV01, native: string): void {
  if (candidate.release_tag !== `rust-v${candidate.version}` || candidate.platform !== "darwin" ||
      candidate.architecture !== "arm64" || candidate.upstream_target_triple !== "aarch64-apple-darwin" ||
      !/^[a-f0-9]{40}$/u.test(candidate.tagged_source_commit) ||
      !/^sha256:[a-f0-9]{64}$/u.test(candidate.qualified_provenance_asset.digest) || !/^sha256:[a-f0-9]{64}$/u.test(native))
    throw new Error("codex_rolling_probe_identity_mismatch");
  // Preserve the previously reviewed anchor even if its official tag moves.
  if (candidate.version === firstDedicatedLogin.version &&
      (candidate.tagged_source_commit !== firstDedicatedLogin.source ||
       candidate.qualified_provenance_asset.digest !== firstDedicatedLogin.archive || native !== firstDedicatedLogin.native))
    throw new Error("codex_candidate_0180_identity_mismatch");
}

export function assertRollingCanaryProfileV01(version: string): void {
  // No candidate may infer broker or native authority from its probe.
  if (codexRollingProfileV01(version) !== legacy)
    throw new Error(version === firstDedicatedLogin.version
      ? "codex_candidate_0180_authenticated_profile_unreviewed"
      : "codex_candidate_authenticated_profile_unreviewed");
}

export function assertRollingAuthStatusV01(status: Record<string, unknown>): void {
  if (status.requiresOpenaiAuth !== true || status.authMethod !== null || status.authToken !== null)
    throw new Error("codex_candidate_unauthenticated_status_mismatch");
}

export function assertRollingLoginRequirementsV01(value: Record<string, unknown>): void {
  const methods = (value.requirements as { allowedLoginMethods?: unknown } | null)?.allowedLoginMethods;
  if (!Array.isArray(methods) || methods.length !== 1 || methods[0] !== "chatgpt")
    throw new Error("codex_candidate_login_methods_mismatch");
}
