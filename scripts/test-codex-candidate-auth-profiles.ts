import assert from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { codexCandidateOrdinaryBrokerProfileFingerprintV01 } from "../lib/vnext/native-host/codex-credential-broker";
import { assertCodexScopedRuntimeArtifactV01, prepareCodexNativeCanaryLaunchV01 } from "../lib/vnext/native-host/codex-scoped-task";
import { codexCandidateAuthEvidenceV01, reviewedNativeCanaryV01 } from "../lib/vnext/native-host/codex-ordinary-auth-profile";
import { CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01, getCodexReviewedRuntimeArtifactV01, selectPinnedCodexQualifiedRuntimeV01 } from "../lib/vnext/native-host/codex-qualified-runtime-registry";
import {
  CODEX_ROLLING_CANDIDATE_VERSION_V01, codexCandidateNativeAuthProfileFingerprintV01,
  codexRollingFingerprintV01, prepareCodexCandidateCanaryV01, type CodexRollingReceiptV01,
} from "../lib/vnext/native-host/codex-rolling-stable-candidate";

// Portable review checks run even where the Mach-O fixture cannot execute.
// Stop a valid broker review at the first mocked frozen-release lookup.
export async function testCodexCandidateAuthProfilesV01(root: string, identity: CodexRollingReceiptV01["candidate"]): Promise<void> {
  const selected = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
  const pin = selected.artifact;
  const config = codexRollingFingerprintV01("synthetic-config"), sha = (c: string) => c.repeat(40);
  const nativeDigest = pin.native_executable_sha256;
  const sample: CodexRollingReceiptV01 = {
    receipt_version: CODEX_ROLLING_CANDIDATE_VERSION_V01, observed_at: identity.release_published_at,
    augnes_source: { base_commit: sha("0"), head_commit: sha("1"), head_tree: sha("2") },
    registry_fingerprint: CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01,
    compatibility_profile_fingerprint: selected.compatibility_profile.fingerprint,
    production_selection: { mode: "pinned_exact", entry_id: pin.entry_id, version: pin.version, lane: "ordinary_chatgpt_auth" },
    candidate: identity, native: { native_executable_sha256: nativeDigest, extracted_native_size_bytes: 32,
      archive_member_name: "codex-aarch64-apple-darwin" },
    attempts: [{ state: "compatible_exact", observed_cli_version: identity.version, cli_reported_version: identity.version,
      observed_policy_fingerprint: config, observed_at: identity.release_published_at, observed_notifications: [],
      runtime_exercised_methods: ["initialize", "initialized", "account/read", "config/read"],
      private_environment_observed: true, executable_fingerprint: nativeDigest, account_disposition: "unauthenticated_empty_state",
      process_settled: true, streams_closed: true, cleanup_completed: true }],
    delta: { classification: "compatible_irrelevant_delta", baseline_source_commit: pin.tagged_source_commit,
      candidate_source_commit: identity.tagged_source_commit, baseline_tree: sha("4"), candidate_tree: identity.source_tree,
      changed_paths: [], reason: "synthetic" },
    disposition: "AUTHENTICATED_CANARY_REQUIRED", authenticated_canary: "separate_authorization_required", failure_reason: null,
    cleanup: { disposable_staging_removed: true, process_settled: true, streams_closed: true },
    authority: { candidate_evidence_only: true, qualified: false, production_adoption: false, provider_turn_authorized: false },
    receipt_fingerprint: "",
  };
  const seal = (r: CodexRollingReceiptV01) => {
    const { receipt_fingerprint: _, ...material } = r;
    return { ...material, receipt_fingerprint: codexRollingFingerprintV01(material) };
  };
  const legacy = seal(sample);
  const scoped = getCodexReviewedRuntimeArtifactV01({ entry_id: "codex-rust-v0.152.1-darwin-arm64" }).artifact;
  assertCodexScopedRuntimeArtifactV01(scoped);
  assert.equal(reviewedNativeCanaryV01(scoped), undefined);
  assert.throws(() => prepareCodexNativeCanaryLaunchV01({ root, fingerprint: config, approved_instruction_files: [] },
    { NODE_ENV: "test" }, scoped), /native_canary_inputs_invalid/);
  assert.equal(pin.qualification_evidence.kind, "reviewed_exact_ordinary_qualified_v0_1");
  const prior = pin.qualification_evidence.source_schema_review.candidate;
  const historical = seal({ ...sample, candidate: { ...identity, version: pin.version, release_tag: pin.release_tag,
    release_id: pin.official_release.release_id, release_published_at: prior.release_published_at,
    tagged_source_commit: pin.tagged_source_commit, source_tree: prior.source_tree,
    qualified_provenance_asset: { ...identity.qualified_provenance_asset, asset_id: pin.qualified_provenance_asset.asset_id,
      size_bytes: pin.qualified_provenance_asset.size_bytes, digest: pin.qualified_provenance_asset.digest } },
    native: { ...sample.native!, extracted_native_size_bytes: prior.extracted_native_size_bytes } });
  const evidence = codexCandidateAuthEvidenceV01(historical, "native");
  assert.equal(evidence.native_profile_fingerprint, "sha256:0e88b70eda8ffd3957f47de7d3661830c4a00130fa68dea1c289abd3f2f291aa");
  assert.equal(evidence.native_profile_fingerprint, codexCandidateNativeAuthProfileFingerprintV01());
  assert.equal(codexCandidateOrdinaryBrokerProfileFingerprintV01(), "sha256:00fc8ac374128518207717ab18f29949b5ec776f0eca38398a47a57f9a6bbc85");
  assert.notEqual(evidence.contract, codexCandidateAuthEvidenceV01(historical, "broker").contract);
  const changed = codexRollingFingerprintV01("different");
  assert.notEqual(evidence.binding, codexCandidateAuthEvidenceV01(historical, "native",
    [{ path: "/synthetic/AGENTS.md", sha256: "a".repeat(64) }]).binding);
  const h = historical.candidate;
  for (const change of [
    { candidate: { ...h, version: "0.153.5", release_tag: "rust-v0.153.5" } },
    { candidate: { ...h, release_tag: "rust-v0.152.1" } },
    { candidate: { ...h, release_id: h.release_id + 1 } },
    { candidate: { ...h, architecture: "x64" as never } },
    { candidate: { ...h, platform: "linux" as never } },
    { candidate: { ...h, tagged_source_commit: sha("e") } },
    { candidate: { ...h, source_tree: sha("e") } },
    { candidate: { ...h, qualified_provenance_asset: { ...h.qualified_provenance_asset, digest: changed } } },
    { native: { ...historical.native!, extracted_native_size_bytes: 32 } },
    { native: { ...historical.native!, native_executable_sha256: changed } },
    { compatibility_profile_fingerprint: changed },
  ]) {
    const other = codexCandidateAuthEvidenceV01({ ...historical, ...change }, "native");
    assert.equal(other.contract, evidence.contract);
    assert.notEqual(other.binding, evidence.binding);
    assert.equal(other.native_profile_fingerprint, null);
  }
  const dir = path.join(root, "review-only");
  mkdirSync(dir, { mode: 0o700 });
  const fetch = globalThis.fetch;
  const lookups: string[] = [];
  globalThis.fetch = async input => { lookups.push(String(input)); throw new Error("synthetic_frozen_lookup"); };
  try {
    const prepare = (receipt: CodexRollingReceiptV01, route: "native" | "broker", binding?: string) => {
      const receipt_path = path.join(dir, receipt.candidate.release_tag + "-darwin-arm64.json");
      writeFileSync(receipt_path, JSON.stringify(receipt), { mode: 0o600 });
      return prepareCodexCandidateCanaryV01({ receipt_path, archive_bytes: Buffer.alloc(0),
        ...(route === "native" ? { native_auth: { approved_instruction_files: [] } } : {}),
        review: { decision: "COMPATIBLE_PROFILE_REUSE_SUPPORTED", receipt_fingerprint: receipt.receipt_fingerprint,
          config_policy_fingerprint: config, compatibility_profile_fingerprint: receipt.compatibility_profile_fingerprint,
          credential_profile_fingerprint: route === "native" ? codexCandidateNativeAuthProfileFingerprintV01() : codexCandidateOrdinaryBrokerProfileFingerprintV01(),
          auth_binding_fingerprint: binding ?? codexCandidateAuthEvidenceV01(receipt, route).binding } });
    };
    const bindings = new Set<string>();
    for (const version of ["0.180.0", "0.180.1", "0.181.0", "1.0.0"]) {
      const candidate = { ...identity, version, release_tag: "rust-v" + version };
      const next = seal({ ...sample, candidate, attempts: [{ ...sample.attempts[0]!, observed_cli_version: version, cli_reported_version: version }] });
      const auth = codexCandidateAuthEvidenceV01(next, "native");
      assert.equal(auth.contract, evidence.contract);
      assert.equal(auth.native_profile_fingerprint, null);
      bindings.add(auth.binding);
      for (const route of ["native", "broker"] as const)
        await assert.rejects(prepare(next, route), /authenticated_profile_unreviewed/);
    }
    assert.equal(bindings.size, 4);
    const broker = codexCandidateAuthEvidenceV01(legacy, "broker");
    await assert.rejects(prepare(legacy, "native"), /authenticated_profile_unreviewed/);
    await assert.rejects(prepare(legacy, "broker", codexCandidateAuthEvidenceV01(legacy, "native").binding), /evidence_or_review_invalid/);
    const moved = seal({ ...legacy, augnes_source: { ...legacy.augnes_source, head_tree: sha("f") } });
    await assert.rejects(prepare(moved, "broker", broker.binding), /evidence_or_review_invalid/);
    for (const change of [
      { registry_fingerprint: changed },
      { compatibility_profile_fingerprint: changed }, { cleanup: { ...legacy.cleanup, streams_closed: "false" as never } },
      { attempts: [{ ...legacy.attempts[0]!, private_environment_observed: "false" as never }] },
      { attempts: [{ ...legacy.attempts[0]!, cleanup_completed: false }] },
    ]) {
      // Recompute both fingerprints so a stale binding cannot mask a bad flag.
      await assert.rejects(prepare(seal({ ...legacy, ...change }), "broker"), /evidence_or_review_invalid/);
    }
    assert.deepEqual(lookups, []);
    await assert.rejects(prepare(legacy, "broker"), /synthetic_frozen_lookup/);
    assert.deepEqual(lookups, ["https://api.github.com/repos/openai/codex/releases/" + identity.release_id]);
    assert(readdirSync(dir).every(name => name.endsWith("-darwin-arm64.json")));
    console.log("Candidate review passed with 4 unreviewed releases, 2 routes, no claims and one mocked lookup");
  } finally { globalThis.fetch = fetch; }
}
