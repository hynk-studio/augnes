import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01,
  CODEX_QUALIFIED_RUNTIME_REGISTRY_V01,
  CodexQualifiedRuntimeRegistryErrorV01,
  codexRuntimeCandidateSourceSchemaReviewFingerprintV01,
  codexRuntimeCompatibilityProfileFingerprintV01,
  getPinnedCodexReviewedRuntimeArtifactV01,
  selectCodexQualifiedRuntimeEntryV01,
  legacyExactCodexQualificationEvidenceV01,
  selectPinnedCodexQualifiedRuntimeV01,
  validateCodexQualifiedRuntimeRegistryV01,
} from "@/lib/vnext/native-host/codex-qualified-runtime-registry";
import {
  CodexProductionRuntimeErrorV01,
} from "@/lib/vnext/native-host/codex-production-runtime";
import { assertCodexAppServerCompatibilityImplementedForTestV01 } from "@/lib/vnext/native-host/codex-app-server-adapter";
import {
  CODEX_ISOLATED_AUTH_PRODUCTION_SELECTION_V01,
  CODEX_ISOLATED_AUTH_SEMANTIC_PROFILE_V01,
  assertCodexStrictAgentIdentityProductionEligibilityForTestV01,
} from "@/lib/vnext/native-host/codex-isolated-auth-projection";
import { canonicalizeProtocolValueV01 } from "@/lib/vnext/protocol-primitives";
import { CODEX_ISOLATED_AUTH_PINNED_PRODUCTION_SEMANTIC_PROFILE_FINGERPRINT_V01 } from "@/types/vnext/codex-isolated-auth-projection";

import { EXPECTED_ORDINARY_PIN, HISTORICAL_CODEX_REGISTRY } from "./fixtures/codex-runtime-expectations";

const registry = CODEX_QUALIFIED_RUNTIME_REGISTRY_V01;
const active = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
const historical = selectPinnedCodexQualifiedRuntimeV01({
  registry: HISTORICAL_CODEX_REGISTRY,
  lane: "ordinary_chatgpt_auth",
  observed_at: "2026-09-03T01:17:35.000Z",
});

exactSeedIdentityV01();
reviewedAdoptionAndRollbackIdentityV01();
profileSemanticsAreReusableAndDeterministicV01();
invalidRegistryMutationsFailClosedV01();
qualifiedSourceReviewMustMatchV01();
laneSelectionIsIndependentV01();
implementedProfileBindingRefusesSemanticMutationV01();
revocationExpiryAndSecurityFloorFailClosedV01();
manifestIsReviewControlledAndRuntimeImmutableV01();

console.log(
  JSON.stringify({
    status: "passed",
    contract: "codex_qualified_runtime_registry.v0.1",
    registry_fingerprint: CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01,
    compatibility_profile_id: active.compatibility_profile.profile_id,
    compatibility_profile_fingerprint:
      active.compatibility_profile.fingerprint,
    selected_entry_id: active.artifact.entry_id,
    selected_version: active.artifact.version,
    ordinary_lane: active.artifact.lanes.ordinary_chatgpt_auth.status,
    strict_lane: active.artifact.lanes.strict_agent_identity.status,
    registry_artifact_count: registry.artifacts.length,
    ordinary_qualified_entry_count: registry.artifacts.filter(
      (artifact) => artifact.lanes.ordinary_chatgpt_auth.status === "qualified",
    ).length,
    runtime_manifest_mutation_available: false,
    provider_model_calls: 0,
    strict_agent_identity_registration_attempts: 0,
  }),
);

function exactSeedIdentityV01(): void {
  assert.equal(registry.registry_schema_version, "codex_qualified_runtime_registry.v0.1");
  assert.deepEqual(registry.authority, {
    authority_kind: "checked_in_human_reviewed_manifest",
    runtime_mutation: "forbidden",
    qualification_receipts: "evidence_only",
    production_promotion: "checked_in_reviewed_manifest_change_required",
  });
  assert.deepEqual(registry.production_selection, {
    mode: "pinned_exact",
    lane: "ordinary_chatgpt_auth",
    entry_id: EXPECTED_ORDINARY_PIN.entry_id,
  });
  assert.equal(active.artifact.entry_id, EXPECTED_ORDINARY_PIN.entry_id);
  assert.equal(active.artifact.version, EXPECTED_ORDINARY_PIN.version);
  assert.equal(active.compatibility_profile.profile_id, EXPECTED_ORDINARY_PIN.profile_id);
  assert.equal(active.compatibility_profile.fingerprint, EXPECTED_ORDINARY_PIN.profile_fingerprint);
  assert.equal(active.artifact.lanes.ordinary_chatgpt_auth.status, "qualified");
  assert.equal(active.artifact.lanes.strict_agent_identity.status, "hold");
  const artifact = HISTORICAL_CODEX_REGISTRY.artifacts[0]!;
  assert.equal(artifact.version, "0.152.1");
  assert.equal(artifact.release_tag, "rust-v0.152.1");
  assert.equal(
    artifact.tagged_source_commit,
    "5adb68a49933ae446bf11935662c83dba55a0804",
  );
  assert.equal(artifact.platform, "darwin");
  assert.equal(artifact.architecture, "arm64");
  assert.equal(artifact.upstream_target_triple, "aarch64-apple-darwin");
  assert.deepEqual(artifact.official_release, {
    repository: "openai/codex",
    release_id: 380862087,
    url: "https://github.com/openai/codex/releases/tag/rust-v0.152.1",
  });
  assert.deepEqual(artifact.qualified_provenance_asset, {
    acquisition_route: "standalone_release_tarball",
    asset_id: 540234445,
    asset_name: "codex-aarch64-apple-darwin.tar.gz",
    size_bytes: 86499260,
    digest:
      "sha256:8ddde1fcf5c9842e9baa09c7c108088bb22a39feb86e4344e45dc0986764b9d7",
    digest_mechanism: "official_github_release_asset_digest_sha256",
  });
  assert.equal(
    artifact.native_executable_sha256,
    "sha256:8194ea3181f330e63023b234b0b231855e5874e0331c5ef7cbc490591497a7bf",
  );
  assert.deepEqual(
    artifact.admitted_discovery_launch_shapes.map((shape) => shape.shape),
    ["direct_native", "symlink_to_native", "official_openai_node_launcher"],
  );
  assert.equal(
    artifact.admitted_discovery_launch_shapes[2]!.launcher_sha256,
    "sha256:134063e133f0b4244fa3b251acf973d4fe4b4aeeacbdc135211bf480f59f1477",
  );
  assert.deepEqual(artifact.unsupported_acquisition_routes, [
    {
      route: "codex_package_archive",
      example_asset_name: "codex-package-aarch64-apple-darwin.tar.gz",
      status: "unsupported",
    },
  ]);
  assert.equal(artifact.revocation, null);
  assert.equal(artifact.not_after, null);
  assert.equal(artifact.security_floor, null);
  assert.equal(
    legacyExactCodexQualificationEvidenceV01(artifact)
      .semantic_profile_fingerprint,
    CODEX_ISOLATED_AUTH_PINNED_PRODUCTION_SEMANTIC_PROFILE_FINGERPRINT_V01,
  );
  assert.equal(
    legacyExactCodexQualificationEvidenceV01(artifact)
      .ordinary_deciding_receipt_fingerprint,
    "6382188b98b4cf9388861428adc1219962f586c5e47ecd6c0ab09a9ae4fc1178",
  );
  assert.equal(
    artifact.lanes.ordinary_chatgpt_auth.qualified_at,
    "2026-09-03T01:17:35.000Z",
  );
  assert.equal(
    artifact.lanes.strict_agent_identity.reason,
    "official_agent_identity_registration_non_retryable_http_403",
  );
}

function profileSemanticsAreReusableAndDeterministicV01(): void {
  const profile = historical.compatibility_profile;
  assert.equal(profile.profile_id, "codex_app_server_augnes_operator.v0.1");
  assert.equal(
    profile.fingerprint,
    "sha256:a4cfb0e38fd6a2af0d29a467c2c5db2579cdc784e93a820f3482fa2c8a1d663a",
  );
  assert.notEqual(
    profile.fingerprint,
    CODEX_ISOLATED_AUTH_PINNED_PRODUCTION_SEMANTIC_PROFILE_FINGERPRINT_V01,
  );
  assert.equal(
    CODEX_ISOLATED_AUTH_SEMANTIC_PROFILE_V01.integrity.fingerprint,
    "sha256:795aefcda75d4b169dec3df4db3b3b30fc583c7202f1be7fc9eb6b809a694529",
  );
  assert.equal(
    codexRuntimeCompatibilityProfileFingerprintV01({
      profile_id: profile.profile_id,
      profile_schema_version: profile.profile_schema_version,
      semantics: reverseObjectInsertionOrderV01(profile.semantics),
    }),
    profile.fingerprint,
  );
  const serialized = canonicalizeProtocolValueV01(profile.semantics);
  for (const artifactSpecificValue of [
    "0.152.1",
    "rust-v0.152.1",
    "5adb68a49933ae446bf11935662c83dba55a0804",
    "8194ea3181f330e63023b234b0b231855e5874e0331c5ef7cbc490591497a7bf",
    "codex-aarch64-apple-darwin.tar.gz",
  ])
    assert.equal(serialized.includes(artifactSpecificValue), false);
  assert.deepEqual(
    profile.semantics.initialization.ordering,
    [
      "initialize_request",
      "initialize_response",
      "selected_runtime_user_agent_validation",
      "initialized_notification",
      "lane_account_projection",
    ],
  );
  assert.deepEqual(
    profile.semantics.server_requests.approval_methods,
    [
      "item/commandExecution/requestApproval",
      "item/fileChange/requestApproval",
      "item/permissions/requestApproval",
    ],
  );
  assert.equal(profile.semantics.notifications.unknown_method, "fail_closed");
  assert.deepEqual(profile.semantics.notifications.required, ["turn/completed"]);
  assert.equal(profile.semantics.server_requests.unknown_method, "fail_closed");
  assert.equal(
    profile.semantics.sandbox_tool_effect_contract.danger_full_access,
    "forbidden",
  );
  assert.equal(
    profile.semantics.post_spawn_user_agent_validation.cli_version_binding,
    "selected_artifact_exact_version",
  );
}

function invalidRegistryMutationsFailClosedV01(): void {
  expectRegistryFailureV01((value) => {
    value.artifacts.push(structuredClone(value.artifacts[0]!));
  }, "codex_qualified_runtime_registry_duplicate_entry_id");
  expectRegistryFailureV01((value) => {
    const duplicate = structuredClone(value.artifacts[0]!);
    duplicate.entry_id = "codex-rust-v0.152.1-darwin-arm64-duplicate";
    value.artifacts.push(duplicate);
  }, "codex_qualified_runtime_registry_duplicate_artifact_tuple");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.compatibility_profile_id = "missing-profile";
  }, "codex_qualified_runtime_registry_profile_missing");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.compatibility_profile_fingerprint = `sha256:${"0".repeat(64)}`;
  }, "codex_qualified_runtime_registry_profile_reference_mismatch");
  expectRegistryFailureV01((value) => {
    value.compatibility_profiles[0]!.semantics.notifications.unknown_method =
      "accept";
  }, "codex_runtime_compatibility_profile_notification_invalid");
  expectRegistryFailureV01((value) => {
    value.compatibility_profiles[0]!.semantics.required_app_server_methods[0]
      .response_contract = "object_with_changed_runtime_user_agent";
  }, "codex_runtime_compatibility_profile_fingerprint_mismatch");
  expectRegistryFailureV01((value) => {
    const profile = value.compatibility_profiles[0]!;
    profile.semantics.required_app_server_methods[0].response_contract =
      "object_for_artifact_version_0.153.0";
    profile.fingerprint = codexRuntimeCompatibilityProfileFingerprintV01({
      profile_id: profile.profile_id,
      profile_schema_version: profile.profile_schema_version,
      semantics: profile.semantics,
    });
  }, "codex_runtime_compatibility_profile_artifact_identity_forbidden");
  expectRegistryFailureV01((value) => {
    value.compatibility_profiles[0]!.semantics.response_decoding.required_fields =
      "accept_missing";
  }, "codex_runtime_compatibility_profile_response_decoding_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.native_executable_sha256 = "sha256:not-a-digest";
  }, "codex_qualified_runtime_registry_artifact_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.qualified_provenance_asset.asset_id = 0;
  }, "codex_qualified_runtime_registry_asset_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.official_release.repository = "example/codex";
    value.artifacts[0]!.official_release.url =
      "https://github.com/example/codex/releases/tag/rust-v0.152.1";
  }, "codex_qualified_runtime_registry_release_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.qualified_provenance_asset.asset_name =
      "codex-package-aarch64-apple-darwin.tar.gz";
  }, "codex_qualified_runtime_registry_asset_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.qualified_provenance_asset.acquisition_route =
      "unreviewed_package_archive";
  }, "codex_qualified_runtime_registry_asset_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.provenance_method.method = "invented_signature";
  }, "codex_qualified_runtime_registry_provenance_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.upstream_target_triple = "x86_64-apple-darwin";
  }, "codex_qualified_runtime_registry_platform_invalid");
  expectRegistryFailureV01((value) => {
    value.artifacts[0]!.lanes.ordinary_chatgpt_auth.status = "accepted";
  }, "codex_qualified_runtime_registry_lane_invalid");
  expectRegistryFailureV01((value) => {
    value.production_selection.entry_id = "missing-entry";
  }, "codex_qualified_runtime_registry_selection_missing");
}

function qualifiedSourceReviewMustMatchV01(): void {
  const evidence = historical.artifact.qualification_evidence;
  assert.equal(evidence.kind, "reviewed_exact_ordinary_qualified_v0_1");
  const { fingerprint: _original, ...review } = evidence.source_schema_review;
  const replaceReview = (changes: Partial<typeof review>) => (value: MutableRegistryV01) => {
    const artifact = value.artifacts.find((entry) => entry.entry_id === historical.artifact.entry_id)!;
    const revised = { ...review, ...changes };
    artifact.qualification_evidence.source_schema_review = {
      ...revised,
      fingerprint: codexRuntimeCandidateSourceSchemaReviewFingerprintV01(revised),
    };
  };
  const conflict = "codex_qualified_runtime_registry_source_review_conflict";
  expectRegistryFailureV01(replaceReview({
    candidate: { ...review.candidate, release_tag: review.baseline.release_tag },
  }), conflict);
  expectRegistryFailureV01(replaceReview({
    candidate: { ...review.candidate, tagged_source_commit: review.baseline.tagged_source_commit },
  }), conflict);
  const hold = replaceReview({ compatibility_profile_decision: "hold_unresolved" });
  expectRegistryFailureV01(hold, conflict);
  // Recomputing a review digest cannot make the unchanged baseline
  // profile satisfy a decision that requires a new one.
  const needsProfile = replaceReview({ compatibility_profile_decision: "new_profile_required" });
  expectRegistryFailureV01(needsProfile, conflict);
  expectRegistryFailureV01(value => {
    needsProfile(value);
    const renamed = structuredClone(value.compatibility_profiles[0]!);
    renamed.profile_id = "unchanged_ordinary_semantics";
    renamed.fingerprint = codexRuntimeCompatibilityProfileFingerprintV01(renamed);
    value.compatibility_profiles.push(renamed);
    const artifact = value.artifacts.find(entry => entry.entry_id === historical.artifact.entry_id)!;
    artifact.compatibility_profile_id = renamed.profile_id;
    artifact.compatibility_profile_fingerprint = renamed.fingerprint;
  }, conflict);
  expectRegistryFailureV01(replaceReview({
    compatibility_profile_decision: "new_profile_required",
    deltas: [{ ...review.deltas[0]!, classification: "incompatible_or_unresolved" }],
  }), conflict);
  const pending = mutableRegistryV01();
  hold(pending);
  const ordinary = pending.artifacts.find((entry) => entry.entry_id === historical.artifact.entry_id)!.lanes.ordinary_chatgpt_auth;
  ordinary.status = "hold";
  ordinary.qualified_at = null;
  expectSelectionFailureV01(() => selectPinnedCodexQualifiedRuntimeV01({ registry: pending }),
    "codex_qualified_runtime_registry_lane_not_qualified");
}

function laneSelectionIsIndependentV01(): void {
  assert.equal(historical.artifact.version, "0.153.4");
  assert.equal(historical.artifact.lanes.ordinary_chatgpt_auth.status, "qualified");
  assert.equal(historical.artifact.lanes.strict_agent_identity.status, "hold");
  expectSelectionFailureV01(
    () =>
      selectPinnedCodexQualifiedRuntimeV01({
        lane: "strict_agent_identity",
        observed_at: "2026-09-03T01:17:35.000Z",
      }),
    "codex_qualified_runtime_registry_lane_not_qualified",
  );
  assert.equal(
    CODEX_ISOLATED_AUTH_PRODUCTION_SELECTION_V01.selected_registry_entry_id,
    "codex-rust-v0.152.1-darwin-arm64",
  );
  assert.equal(
    CODEX_ISOLATED_AUTH_PRODUCTION_SELECTION_V01
      .selected_compatibility_profile_fingerprint,
    historical.compatibility_profile.fingerprint,
  );
  assert.equal(
    CODEX_ISOLATED_AUTH_PRODUCTION_SELECTION_V01
      .ordinary_chatgpt_auth_lane_status,
    "qualified",
  );
  assert.equal(
    CODEX_ISOLATED_AUTH_PRODUCTION_SELECTION_V01
      .strict_agent_identity_lane_status,
    "hold",
  );
  assert.equal(
    getPinnedCodexReviewedRuntimeArtifactV01().artifact.entry_id,
    EXPECTED_ORDINARY_PIN.entry_id,
  );
  const candidate = registry.artifacts.find(
    (artifact) => artifact.version === "0.153.2",
  );
  assert.ok(candidate);
  assert.equal(candidate.lanes.ordinary_chatgpt_auth.status, "candidate");
  assert.equal(candidate.lanes.strict_agent_identity.status, "hold");
}

function implementedProfileBindingRefusesSemanticMutationV01(): void {
  const previousRuntimeTestMode =
    process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE;
  const previousIsolatedTestMode =
    process.env.AUGNES_CODEX_ISOLATED_AUTH_TEST_MODE;
  process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE = "1";
  process.env.AUGNES_CODEX_ISOLATED_AUTH_TEST_MODE = "1";
  try {
    const mutations: Array<(semantics: Record<string, any>) => void> = [
      (semantics) => {
        semantics.thread_turn_contract.terminal_statuses = ["done"];
        semantics.thread_turn_contract.nonterminal_status = "working";
      },
      (semantics) => {
        semantics.notifications.lifecycle_supported = [
          ...semantics.notifications.lifecycle_supported,
          "thread/futureLifecycle",
        ];
      },
      (semantics) => {
        semantics.server_requests.resolution_notification =
          "serverRequest/futureResolved";
        semantics.server_requests.approval_policy = "future-reviewed-policy";
      },
      (semantics) => {
        semantics.notifications.bounded_observed_optional = [
          ...semantics.notifications.bounded_observed_optional,
          "future/unsupportedNotification",
        ];
      },
    ];
    for (const mutate of mutations) {
      const value = mutableRegistryV01();
      const profile = value.compatibility_profiles[0]!;
      mutate(profile.semantics);
      profile.fingerprint = codexRuntimeCompatibilityProfileFingerprintV01({
        profile_id: profile.profile_id,
        profile_schema_version: profile.profile_schema_version,
        semantics: profile.semantics,
      });
      for (const artifact of value.artifacts)
        artifact.compatibility_profile_fingerprint = profile.fingerprint;
      const unsupported = selectPinnedCodexQualifiedRuntimeV01({
        registry: value,
        lane: "ordinary_chatgpt_auth",
        observed_at: "2026-09-03T01:17:35.000Z",
      });
      assert.throws(
        () =>
          assertCodexAppServerCompatibilityImplementedForTestV01(unsupported),
        (error: unknown) =>
          error instanceof CodexProductionRuntimeErrorV01 &&
          error.code === "codex_production_runtime_protocol_drift",
      );
    }

    const ordinaryChanged = mutableRegistryV01();
    ordinaryChanged.artifacts[0]!.lanes.ordinary_chatgpt_auth = {
      ...ordinaryChanged.artifacts[0]!.lanes.ordinary_chatgpt_auth,
      status: "unsupported",
      qualified_at: null,
    };
    assert.throws(
      () =>
        assertCodexStrictAgentIdentityProductionEligibilityForTestV01(
          ordinaryChanged,
        ),
      (error: unknown) =>
        error instanceof Error &&
        (error as { code?: string }).code ===
          "codex_isolated_auth_strict_runtime_lane_hold",
    );
  } finally {
    restoreEnvironmentV01(
      "AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE",
      previousRuntimeTestMode,
    );
    restoreEnvironmentV01(
      "AUGNES_CODEX_ISOLATED_AUTH_TEST_MODE",
      previousIsolatedTestMode,
    );
  }
}

function revocationExpiryAndSecurityFloorFailClosedV01(): void {
  const revoked = mutableRegistryV01();
  revoked.artifacts[2]!.revocation = {
    revoked_at: "2026-09-03T02:00:00.000Z",
    reason: "synthetic_registry_test_revocation",
    evidence_refs: ["test:synthetic-revocation"],
  };
  expectSelectionFailureV01(
    () =>
      selectPinnedCodexQualifiedRuntimeV01({
        registry: revoked,
        observed_at: "2026-09-03T02:00:00.000Z",
      }),
    "codex_qualified_runtime_registry_selection_revoked",
  );

  const expired = mutableRegistryV01();
  expired.artifacts[2]!.not_after = "2026-09-03T01:17:35.000Z";
  expectSelectionFailureV01(
    () =>
      selectPinnedCodexQualifiedRuntimeV01({
        registry: expired,
        observed_at: "2026-09-03T01:17:35.000Z",
      }),
    "codex_qualified_runtime_registry_selection_expired",
  );

  const belowFloor = mutableRegistryV01();
  belowFloor.artifacts[2]!.security_floor = {
    floor_id: "synthetic-floor",
    evaluation: "unsatisfied",
    evidence_refs: ["test:synthetic-floor"],
  };
  expectSelectionFailureV01(
    () =>
      selectPinnedCodexQualifiedRuntimeV01({
        registry: belowFloor,
        observed_at: "2026-09-03T01:17:35.000Z",
      }),
    "codex_qualified_runtime_registry_security_floor_unsatisfied",
  );

  const ordinaryHold = mutableRegistryV01();
  ordinaryHold.artifacts[2]!.lanes.ordinary_chatgpt_auth = {
    ...ordinaryHold.artifacts[2]!.lanes.ordinary_chatgpt_auth,
    status: "hold",
    qualified_at: null,
  };
  expectSelectionFailureV01(
    () => selectPinnedCodexQualifiedRuntimeV01({ registry: ordinaryHold }),
    "codex_qualified_runtime_registry_lane_not_qualified",
  );
}

function manifestIsReviewControlledAndRuntimeImmutableV01(): void {
  assert.equal(Object.isFrozen(registry), true);
  assert.equal(Object.isFrozen(registry.artifacts), true);
  assert.equal(Object.isFrozen(registry.artifacts[0]!.lanes), true);
  assert.equal(Object.isFrozen(registry.compatibility_profiles[0]!.semantics), true);
  const before = canonicalizeProtocolValueV01(registry);
  assert.throws(() => {
    (registry.artifacts[0] as { version: string }).version = "0.153.0";
  }, TypeError);
  const qualificationOutput = mutableRegistryV01();
  qualificationOutput.artifacts[0]!.version = "0.153.0";
  assert.equal(canonicalizeProtocolValueV01(registry), before);
  assert.equal(active.artifact.version, EXPECTED_ORDINARY_PIN.version);
  const ownerSource = readFileSync(
    path.join(
      process.cwd(),
      "lib/vnext/native-host/codex-qualified-runtime-registry.ts",
    ),
    "utf8",
  );
  assert.equal(ownerSource.includes("writeFile"), false);
  assert.equal(ownerSource.includes("appendFile"), false);
  assert.equal(
    registry.authority.qualification_receipts,
    "evidence_only",
  );
}

type MutableRegistryV01 = ReturnType<typeof mutableRegistryV01>;

function mutableRegistryV01(): {
  registry_schema_version: string;
  authority: Record<string, unknown>;
  compatibility_profiles: Array<{
    profile_id: string;
    profile_schema_version: string;
    fingerprint: string;
    semantics: Record<string, any>;
  }>;
  artifacts: Array<Record<string, any>>;
  production_selection: Record<string, any>;
} {
  return JSON.parse(JSON.stringify(HISTORICAL_CODEX_REGISTRY));
}

function expectRegistryFailureV01(
  mutate: (registry: MutableRegistryV01) => void,
  code: string,
): void {
  const value = mutableRegistryV01();
  mutate(value);
  assert.throws(
    () => validateCodexQualifiedRuntimeRegistryV01(value),
    (error: unknown) =>
      error instanceof CodexQualifiedRuntimeRegistryErrorV01 &&
      error.code === code,
  );
}

function expectSelectionFailureV01(action: () => unknown, code: string): void {
  assert.throws(
    action,
    (error: unknown) =>
      error instanceof CodexQualifiedRuntimeRegistryErrorV01 &&
      error.code === code,
  );
}

function reverseObjectInsertionOrderV01(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseObjectInsertionOrderV01);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .reverse()
      .map(([key, child]) => [key, reverseObjectInsertionOrderV01(child)]),
  );
}

function restoreEnvironmentV01(key: string, value: string | undefined): void {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function reviewedAdoptionAndRollbackIdentityV01(): void {
  const artifact = historical.artifact;
  assert.equal(artifact.entry_id, "codex-rust-v0.153.4-darwin-arm64");
  assert.equal(artifact.tagged_source_commit, "3d2ee51ca2d5db578f328aa75e20aa22c0197c9a");
  assert.equal(artifact.official_release.release_id, 383061770);
  assert.equal(artifact.qualified_provenance_asset.asset_id, 545043537);
  assert.equal(artifact.qualified_provenance_asset.size_bytes, 87323149);
  assert.equal(artifact.qualified_provenance_asset.digest,
    "sha256:8cf911ea676523bfb2121ec561848d2aba564890ad536db4d8a3353f2b9850b1");
  assert.equal(artifact.native_executable_sha256,
    "sha256:b973d440acac501fd2594a43e7ca9ce41e0a65b9dfb28d0d7a7837c99e1261e3");
  assert.deepEqual(artifact.admitted_discovery_launch_shapes.map((shape) => shape.shape), ["direct_native"]);
  assert.equal(artifact.qualification_evidence.kind, "reviewed_exact_ordinary_qualified_v0_1");
  assert.equal(artifact.qualification_evidence.ordinary_deciding_receipt_fingerprint,
    "47ddc938886a5da308f9fa9d30330730ed4417f4e6b8731b84101591b13a40f5");
  assert.ok(artifact.lanes.ordinary_chatgpt_auth.evidence_refs.includes(
    "native_ordinary_canary_terminal_outcome_fingerprint:sha256:b2abd85cf69105484f07a3209f6e57d68cef0eaaf2a11f26d651fc3d6975dc9d"));
  assert.notEqual(artifact.compatibility_profile_fingerprint,
    "sha256:0e88b70eda8ffd3957f47de7d3661830c4a00130fa68dea1c289abd3f2f291aa");
  const rollback = selectCodexQualifiedRuntimeEntryV01({
    entry_id: "codex-rust-v0.152.1-darwin-arm64", lane: "ordinary_chatgpt_auth",
  });
  assert.equal(rollback.artifact.lanes.ordinary_chatgpt_auth.status, "qualified");
  assert.equal(rollback.artifact.lanes.strict_agent_identity.status, "hold");
  assert.throws(() => legacyExactCodexQualificationEvidenceV01(artifact),
    (error: unknown) => error instanceof CodexQualifiedRuntimeRegistryErrorV01 &&
      error.code === "codex_qualified_runtime_registry_legacy_evidence_unavailable");
}
