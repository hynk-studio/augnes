import manifest from "../../lib/vnext/native-host/codex-qualified-runtime-registry.v1.json";
import { validateCodexQualifiedRuntimeRegistryV01 } from "../../lib/vnext/native-host/codex-qualified-runtime-registry";

// Read the declaration independently of the selector under test.
export const EXPECTED_ORDINARY_PIN = manifest.artifacts.find(
  artifact => artifact.entry_id === manifest.production_selection.entry_id,
)!;

// Mutation tests use this fixed ordering. New releases and profiles must not
// silently change the input of historical wrapper, failure or rollback cases.
export const HISTORICAL_CODEX_REGISTRY = validateCodexQualifiedRuntimeRegistryV01({
  ...manifest,
  compatibility_profiles: manifest.compatibility_profiles.filter(
    profile => profile.profile_id === "codex_app_server_augnes_operator.v0.1",
  ),
  artifacts: ["0.152.1", "0.153.2", "0.153.4"].map(version =>
    manifest.artifacts.find(artifact => artifact.entry_id === `codex-rust-v${version}-darwin-arm64`),
  ),
  production_selection: {
    mode: "pinned_exact",
    lane: "ordinary_chatgpt_auth",
    entry_id: "codex-rust-v0.153.4-darwin-arm64",
  },
});
