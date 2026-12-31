import type { CodexQualifiedRuntimeSelectionV01 } from "@/lib/vnext/native-host/codex-qualified-runtime-registry";

export const CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_ID_V01 =
  "codex_app_server_augnes_operator.v0.1" as const;
export const CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01 =
  "sha256:a4cfb0e38fd6a2af0d29a467c2c5db2579cdc784e93a820f3482fa2c8a1d663a" as const;

// This inspected build strips additionalPermissions from ordinary approval
// requests with null capabilities. It can be probed in isolation, but cannot
// reuse the implemented approval contract, even under a new release tag.
export const CODEX_RESTRICTED_APPROVAL_BUILD_V01 = Object.freeze({
  version: "0.180.0",
  source: "cc8ab2ea5654c15673ca3095fee461c88429a0c3",
  archive: "sha256:831d567bcae971710c6f8ea876dc25c386d25b1f4c9149fad421e506ab5ade8a",
  native: "sha256:80203a1d83c9e8ec14ae4089f33adc3cd0d9df1007498cb129f14b2fe811316c",
});

export function codexRuntimeSelectionHasImplementedCompatibilityV01(
  selection: CodexQualifiedRuntimeSelectionV01,
): boolean {
  const { artifact } = selection;
  const restricted = CODEX_RESTRICTED_APPROVAL_BUILD_V01;
  return (
    artifact.version !== restricted.version &&
    artifact.tagged_source_commit !== restricted.source &&
    artifact.native_executable_sha256 !== restricted.native &&
    selection.compatibility_profile.profile_id ===
      CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_ID_V01 &&
    selection.compatibility_profile.fingerprint ===
      CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01 &&
    selection.artifact.compatibility_profile_id ===
      selection.compatibility_profile.profile_id &&
    selection.artifact.compatibility_profile_fingerprint ===
      selection.compatibility_profile.fingerprint
  );
}
