import {
  CODEX_QUALIFIED_RUNTIME_REGISTRY_V01,
  getCodexReviewedRuntimeArtifactV01,
  validateCodexQualifiedRuntimeRegistryV01,
} from "../../lib/vnext/native-host/codex-qualified-runtime-registry";

// Change this expectation only with a reviewed production pin change.
export const EXPECTED_ORDINARY_PIN = {
  entry_id: "codex-rust-v0.153.4-darwin-arm64",
  version: "0.153.4",
  profile_id: "codex_app_server_augnes_operator.v0.1",
  profile_fingerprint: "sha256:a4cfb0e38fd6a2af0d29a467c2c5db2579cdc784e93a820f3482fa2c8a1d663a",
} as const;

// Keep the original reviewed inputs and ordering for mutation, rollback and
// wrapper fixtures even when the live registry gains entries or changes pin.
export const HISTORICAL_CODEX_REGISTRY = validateCodexQualifiedRuntimeRegistryV01({
  ...CODEX_QUALIFIED_RUNTIME_REGISTRY_V01,
  compatibility_profiles: CODEX_QUALIFIED_RUNTIME_REGISTRY_V01.compatibility_profiles.filter(
    profile => profile.profile_id === "codex_app_server_augnes_operator.v0.1",
  ),
  artifacts: ["0.152.1", "0.153.2", "0.153.4"].map(version =>
    getCodexReviewedRuntimeArtifactV01({ entry_id: `codex-rust-v${version}-darwin-arm64` }).artifact,
  ),
  production_selection: {
    mode: "pinned_exact",
    lane: "ordinary_chatgpt_auth",
    entry_id: "codex-rust-v0.153.4-darwin-arm64",
  },
});
