import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../protocol-primitives";
import type { CodexScopedRuntimeArtifactV01 } from "./codex-scoped-task";
import type { CodexRollingReceiptV01 } from "./codex-rolling-stable-candidate";
import {
  CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01,
  CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_ID_V01,
} from "./codex-runtime-implementation-binding";

const fingerprint = (value: unknown) => createProtocolSha256V01(canonicalizeProtocolValueV01(value));

// This contract is shared by ordinary startup and canary review. Keep the
// account check before getAuthStatus. Neither response is review material.
export const ORDINARY_LOGIN_V01 = Object.freeze({
  id: "ordinary_chatgpt_login.v0.1",
  account: Object.freeze({ refreshToken: false }),
  status: Object.freeze({ includeToken: false, refreshToken: false }),
  account_type: "chatgpt",
  auth_method: "chatgpt",
  requires_openai_auth: true,
  auth_token: null,
});

export function matchesOrdinaryAccountV01(type: unknown, requiresOpenaiAuth: unknown): boolean {
  return type === ORDINARY_LOGIN_V01.account_type && requiresOpenaiAuth === ORDINARY_LOGIN_V01.requires_openai_auth;
}
export function matchesOrdinaryAuthStatusV01(status: Record<string, unknown>): boolean {
  return status.authMethod === ORDINARY_LOGIN_V01.auth_method &&
    status.requiresOpenaiAuth === ORDINARY_LOGIN_V01.requires_openai_auth &&
    status.authToken === ORDINARY_LOGIN_V01.auth_token;
}

const native = Object.freeze({
  profile: "native_ordinary_context_canary.v0.1",
  authentication: "official_AuthManager_same_as_production", credential_extraction: false,
  state: "existing_coherent_CODEX_HOME_and_SQLite", native_refresh_and_cache_writes: true,
  task: "fresh_ephemeral_fixed_non_tool", instructions: "exact_approved_sources",
  controls: "named_permissions_ambient_off_closed_command_environment",
  model: "gpt-6-astra", effort: "max", timeout_ms: 60_000,
});
const profiles = Object.freeze({
  native: Object.freeze({ ...native, writeback: "host_owned", cleanup: "disposable_artifact_and_task_only" }),
  broker: Object.freeze({
    profile: "brokered_private_home_ordinary_canary.v0.1",
    authentication: "ordinary_file_token_projection", state: "private_home_and_SQLite",
    refresh: "private_only", writeback: false, cleanup: "entire_private_tree",
  }),
});
export type CodexCandidateAuthRouteV01 = keyof typeof profiles;

// Exact native projection reviews are independent of scoped task eligibility,
// the production pin and which credential-free probe ran. Preserve the old
// fingerprint format for the original review and its consumed receipt.
const originalNativeBuild = Object.freeze({
  version: "0.153.4", source: "3d2ee51ca2d5db578f328aa75e20aa22c0197c9a",
  native_sha256: "sha256:b973d440acac501fd2594a43e7ca9ce41e0a65b9dfb28d0d7a7837c99e1261e3",
});
const nativeReviews = [Object.freeze({
  build: originalNativeBuild,
  release_id: 383061770, asset_id: 545043537, size_bytes: 87323149, native_size: 220584000,
  archive: "sha256:8cf911ea676523bfb2121ec561848d2aba564890ad536db4d8a3353f2b9850b1",
  tree: "c527c7a5f5f199231dc0d819264e9e2180eb126a",
  compatibility: "sha256:a4cfb0e38fd6a2af0d29a467c2c5db2579cdc784e93a820f3482fa2c8a1d663a",
})] as const;

export function codexCandidateNativeAuthProfileFingerprintV01(): string {
  return fingerprint({ ...native, ...originalNativeBuild });
}

export function reviewedNativeCanaryV01(runtime: CodexScopedRuntimeArtifactV01) {
  return nativeReviews.find(({ build, compatibility }) =>
    build.version === runtime.version && build.native_sha256 === runtime.native_executable_sha256 &&
    build.source === runtime.tagged_source_commit && compatibility === runtime.compatibility_profile_fingerprint &&
    compatibility === CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01);
}

export function candidateRuntimeV01(receipt: CodexRollingReceiptV01): CodexScopedRuntimeArtifactV01 {
  if (!receipt.native) throw new Error("codex_candidate_canary_native_identity_mismatch");
  return {
    version: receipt.candidate.version, tagged_source_commit: receipt.candidate.tagged_source_commit,
    native_executable_sha256: receipt.native.native_executable_sha256,
    compatibility_profile_fingerprint: receipt.compatibility_profile_fingerprint,
  };
}

/** Pure review inputs. The contract can be compared across releases. The
 * binding also changes with source, probe, registry, build or instruction
 * approval. Neither value is a capability or evidence of a successful login. */
export function codexCandidateAuthEvidenceV01(receipt: CodexRollingReceiptV01,
  route: CodexCandidateAuthRouteV01, approved: readonly Readonly<{ path: string; sha256: string }>[] = []) {
  const runtime = candidateRuntimeV01(receipt);
  const candidate = receipt.candidate;
  const review = reviewedNativeCanaryV01(runtime);
  const asset = candidate.qualified_provenance_asset;
  const supportedTarget = candidate.platform === "darwin" && candidate.architecture === "arm64" &&
    candidate.upstream_target_triple === "aarch64-apple-darwin" && candidate.release_tag === "rust-v" + runtime.version &&
    asset.acquisition_route === "standalone_release_tarball" && asset.asset_name === "codex-aarch64-apple-darwin.tar.gz" &&
    asset.digest_mechanism === "official_github_release_asset_digest_sha256" &&
    receipt.native?.archive_member_name === "codex-aarch64-apple-darwin";
  const implemented = runtime.compatibility_profile_fingerprint === CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01;
  const contract = fingerprint({ login: ORDINARY_LOGIN_V01, state: profiles[route] });
  const binding = fingerprint({
    contract, receipt: receipt.receipt_fingerprint, source: receipt.augnes_source, registry: receipt.registry_fingerprint,
    candidate, native: receipt.native, adapter: CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_ID_V01,
    compatibility: runtime.compatibility_profile_fingerprint, approved_instruction_files: approved,
  });
  return Object.freeze({
    contract, binding, adapter_implemented: implemented, supported_target: supportedTarget,
    native_profile_fingerprint: route === "native" && supportedTarget && review &&
      review.tree === candidate.source_tree && review.archive === asset.digest &&
      review.release_id === candidate.release_id && review.asset_id === asset.asset_id &&
      review.size_bytes === asset.size_bytes && review.native_size === receipt.native?.extracted_native_size_bytes
      ? fingerprint({ ...native, ...review.build }) : null,
  });
}
