import {
  codexRuntimeCompatibilityProfileFingerprintV01,
  type CodexQualifiedRuntimeSelectionV01,
  type CodexRuntimeCompatibilityProfileV01,
} from "./codex-qualified-runtime-registry";

export const CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_ID_V01 =
  "codex_app_server_augnes_operator.v0.1" as const;
export const CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01 =
  "sha256:a4cfb0e38fd6a2af0d29a467c2c5db2579cdc784e93a820f3482fa2c8a1d663a" as const;

const BOUND_PROFILE_ID = "codex_app_server_augnes_operator.v0.2";
const BOUND_PROFILE_FINGERPRINT = "sha256:afcc77b36c84299994a7894c1874ddc6986b2270d446fd57e66425550aa98516";

// Construct review material without adding an artifact or a selectable
// profile to the registry. The same semantics can cover multiple releases.
export function codexBoundAccountProfileForReviewV01(
  baseline: CodexRuntimeCompatibilityProfileV01,
): CodexRuntimeCompatibilityProfileV01 {
  if (codexRuntimeCompatibilityProfileFingerprintV01(baseline) !== CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01)
    throw new Error("codex_ordinary_baseline_profile_mismatch");
  const original = baseline.semantics;
  const disabled = "remoteControl/status/changed";
  const methods = [
    { method: "initialize", request_contract: "exact_client_info_with_permission_and_route_visibility",
      response_contract: "exact_user_agent_platform_home_and_disabled_remote_control" },
    { method: "account/read", request_contract: "refresh_token_false", response_contract: "chatgpt_owner_and_workspace_route" },
    { method: "config/read", request_contract: "effective_project_settings", response_contract: "file_auth_local_state_and_migration_limits" },
    { method: "configRequirements/read", request_contract: "no_parameters", response_contract: "compatible_managed_login_and_permissions" },
    { method: "getAuthStatus", request_contract: "no_token_or_forced_refresh", response_contract: "chatgpt_without_token_then_recheck_owner_and_route" },
  ];
  const semantics = {
    ...original,
    required_app_server_methods: [...methods, ...original.required_app_server_methods.slice(2)],
    lane_auth_contracts: { ...original.lane_auth_contracts, ordinary_chatgpt_auth: {
      ...original.lane_auth_contracts.ordinary_chatgpt_auth,
      required_methods_after_initialized: methods.slice(1).map(entry => entry.method),
      account_contract: "same_run_user_home_workspace_before_and_after_auth_status",
    } },
    notifications: {
      ...original.notifications,
      required: [...original.notifications.required, disabled],
      bounded_observed_optional: ["account/updated", "item/mcpToolCall/progress"],
      lifecycle_supported: [...original.notifications.lifecycle_supported, disabled],
      ignored_optional: original.notifications.ignored_optional.filter(name =>
        ![disabled, "account/updated", "configWarning", "model/rerouted"].includes(name)),
    },
  };
  const profile = { profile_id: BOUND_PROFILE_ID, profile_schema_version: baseline.profile_schema_version, semantics };
  return { ...profile, fingerprint: codexRuntimeCompatibilityProfileFingerprintV01(profile) };
}

export function codexRuntimeSelectionHasImplementedCompatibilityV01(
  selection: Pick<CodexQualifiedRuntimeSelectionV01, "lane" | "compatibility_profile"> & {
    artifact: Parameters<typeof codexOrdinaryStartupPolicyV01>[0] &
      Pick<CodexQualifiedRuntimeSelectionV01["artifact"], "compatibility_profile_id" | "compatibility_profile_fingerprint">;
  },
): boolean {
  const { compatibility_profile: profile, artifact } = selection;
  if (artifact.compatibility_profile_id !== profile.profile_id ||
      artifact.compatibility_profile_fingerprint !== profile.fingerprint ||
      codexRuntimeCompatibilityProfileFingerprintV01(profile) !== profile.fingerprint) return false;
  try {
    const startup = codexOrdinaryStartupPolicyV01(artifact);
    if (!startup) return false;
    if (startup === "bound_account")
      return selection.lane === "ordinary_chatgpt_auth" && profile.profile_id === BOUND_PROFILE_ID &&
        profile.fingerprint === BOUND_PROFILE_FINGERPRINT;
    return profile.profile_id === CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_ID_V01 &&
      profile.fingerprint === CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01;
  } catch {
    return false;
  }
}

// The ordinary startup restriction relies on an internal switch of this exact build.
// Matching the three identities authorizes neither qualification nor execution.
export function assertCodex0180IdentityV01(source: string, archive: string, native: string): void {
  if (source !== "cc8ab2ea5654c15673ca3095fee461c88429a0c3" ||
      archive !== "sha256:831d567bcae971710c6f8ea876dc25c386d25b1f4c9149fad421e506ab5ade8a" ||
      native !== "sha256:80203a1d83c9e8ec14ae4089f33adc3cd0d9df1007498cb129f14b2fe811316c")
    throw new Error("codex_candidate_0180_identity_mismatch");
}

// Only the reviewed startup behavior is selected here. Qualification,
// managed-byte verification and adoption stay with their existing owners.
export function codexOrdinaryStartupPolicyV01(
  artifact: Pick<CodexQualifiedRuntimeSelectionV01["artifact"], "version" | "tagged_source_commit" |
    "native_executable_sha256" | "qualified_provenance_asset" | "platform" | "architecture">,
): "legacy" | "bound_account" | null {
  if (artifact.platform !== "darwin" || artifact.architecture !== "arm64") return null;
  if (artifact.version === "0.152.1" || artifact.version === "0.153.4") return "legacy";
  if (artifact.version !== "0.180.0") return null;
  assertCodex0180IdentityV01(artifact.tagged_source_commit, artifact.qualified_provenance_asset.digest, artifact.native_executable_sha256);
  return "bound_account";
}
