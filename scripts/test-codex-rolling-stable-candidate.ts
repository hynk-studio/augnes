import assert from "node:assert/strict";
import { parse as parseToml } from "smol-toml";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import {
  CODEX_ROLLING_CANDIDATE_VERSION_V01, codexRollingReviewChecksV01, inspectCodexRollingStableV01,
  planCodexRollingReviewV01, prepareCodexCandidateCanaryV01, type CodexRollingReceiptV01,
  classifyCodexRollingDeltaV01, codexRollingFingerprintV01, codexRollingProbeProfileV01, freezeCodexRollingIdentityV01,
  isNewerCodexRollingStableV01, runCodexRollingCheapGateV01, runCodexRollingCandidateGatesV01, runCodexRollingStableCandidateV01, runCodexReviewedCandidateReentryV01,
} from "../lib/vnext/native-host/codex-rolling-stable-candidate";
import { extractDiscoveredCodexCandidateArchiveV01 } from "../lib/vnext/native-host/codex-managed-runtime-store";
import { codexCredentialFreeServerArgsV01 } from "../lib/vnext/native-host/codex-ordinary-runtime-candidate";
import { assertRollingAuthStatusV01, assertRollingLoginRequirementsV01 } from "../lib/vnext/native-host/codex-rolling-profile";
import { CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01, CODEX_QUALIFIED_RUNTIME_REGISTRY_V01, selectPinnedCodexQualifiedRuntimeV01 } from "../lib/vnext/native-host/codex-qualified-runtime-registry";
import { testCodexCandidateCanaryBindingV01, testCodexNativeCandidateCanaryV01 } from "./test-codex-candidate-canary-binding";

const hash = (bytes: Buffer) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "augnes-rolling-test-")));
const originalFetch = globalThis.fetch;
const originalRegistry = JSON.stringify(CODEX_QUALIFIED_RUNTIME_REGISTRY_V01);
const protocol = "codex-rs/app-server-protocol/schema/json/codex_app_server_protocol.schemas.json";
const baseEntries = [{ path: protocol, type: "blob", mode: "100644", sha: "a".repeat(40) },
  { path: "codex-rs/app-server/src/lib.rs", type: "blob", mode: "100644", sha: "b".repeat(40) }];
function metadata(version = "9.8.7", archive = tar()) {
  const tagName = `rust-v${version}`;
  const release = { id: 123, tag_name: tagName, draft: false, prerelease: false,
    published_at: "2026-09-05T00:00:00Z", html_url: `https://github.com/openai/codex/releases/tag/${tagName}`,
    assets: [{ id: 456, name: "codex-aarch64-apple-darwin.tar.gz", size: archive.length, digest: hash(archive),
      browser_download_url: `https://github.com/openai/codex/releases/download/${tagName}/codex-aarch64-apple-darwin.tar.gz` }] };
  return { latest: structuredClone(release), release,
    ref: { ref: `refs/tags/${tagName}`, object: { type: "tag", sha: "1".repeat(40) } },
    tag: { sha: "1".repeat(40), tag: tagName, object: { type: "commit", sha: "2".repeat(40) } },
    commit: { sha: "2".repeat(40), tree: { sha: "3".repeat(40) } } };
}
function tar(name = "codex-aarch64-apple-darwin", type = "0", native = true): Buffer {
  const data = Buffer.alloc(32);
  if (native) { data.set([0xcf, 0xfa, 0xed, 0xfe]); data.writeUInt32LE(0x0100000c, 4); data.writeUInt32LE(2, 12); }
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "ascii");
  header.write("0000755\0", 100, 8, "ascii");
  header.write("0000000\0", 108, 8, "ascii"); header.write("0000000\0", 116, 8, "ascii");
  header.write(`${data.length.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
  header.write("00000000000\0", 136, 12, "ascii"); header.fill(32, 148, 156);
  header.write(type, 156, 1, "ascii"); header.write("ustar\0", 257, 6, "ascii"); header.write("00", 263, 2, "ascii");
  header.write(`${header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0")}\0 `, 148, 8, "ascii");
  return gzipSync(Buffer.concat([header, data, Buffer.alloc(512 - data.length), Buffer.alloc(1024)]));
}
const pass = () => ({ state: "compatible_exact" as const, observed_cli_version: "0.154.1", cli_reported_version: "0.154.1",
  observed_policy_fingerprint: `sha256:${"1".repeat(64)}`, runtime_exercised_methods: ["initialize", "initialized", "account/read", "config/read"],
  observed_notifications: [], executable_fingerprint: `sha256:${"2".repeat(64)}`, private_environment_observed: true,
  account_disposition: "unauthenticated_empty_state" as const, process_settled: true, streams_closed: true, cleanup_completed: true, observed_at: "2026-09-05T00:00:00Z" });
const fail = () => ({ ...pass(), state: "unavailable" as const, runtime_exercised_methods: ["initialize"] });
function check0180Probe() {
  const native = "sha256:80203a1d83c9e8ec14ae4089f33adc3cd0d9df1007498cb129f14b2fe811316c";
  const release = metadata("0.180.0");
  release.tag.object.sha = release.commit.sha = "cc8ab2ea5654c15673ca3095fee461c88429a0c3";
  release.release.assets[0]!.digest = release.latest.assets[0]!.digest =
    "sha256:831d567bcae971710c6f8ea876dc25c386d25b1f4c9149fad421e506ab5ade8a";
  const exact = freezeCodexRollingIdentityV01(release);
  for (const wrong of [{ ...exact, tagged_source_commit: "0".repeat(40) },
    { ...exact, qualified_provenance_asset: { ...exact.qualified_provenance_asset, digest: hash(tar()) } }])
    assert.throws(() => codexRollingProbeProfileV01(wrong, native), /identity_mismatch/);
  assert.throws(() => codexRollingProbeProfileV01(exact, hash(tar())), /identity_mismatch/);
  const profile = codexRollingProbeProfileV01(exact, native);
  const older = codexRollingProbeProfileV01(freezeCodexRollingIdentityV01(metadata("0.154.1")), hash(tar()));
  assert.equal(profile.args[0], "--strict-config");
  assert(!profile.args.some(arg => arg.startsWith("orchestrator.skills.")));
  const probe = { executable_identity_class: "qualification_candidate_rolling_stable",
    expected_cli_version: exact.version, config_override_args: profile.args };
  const args = codexCredentialFreeServerArgsV01(probe);
  assert.deepEqual(args, [...profile.args, "app-server", "--stdio", "--forced-login-method", "chatgpt"]);
  assert.equal(args.filter(arg => arg === "--forced-login-method").length, 1);
  assert(!profile.args.some(arg => arg.includes("forced_login_method")));
  for (const override of [older.args, [...profile.args, "-c", 'forced_login_method="api"'],
    profile.args.map(arg => arg === 'approval_policy="on-request"' ? 'approval_policy="never"' : arg)])
    assert.throws(() => codexCredentialFreeServerArgsV01({ ...probe, config_override_args: override }), /probe_args_mismatch/);
  assert.deepEqual(codexCredentialFreeServerArgsV01({
    ...probe, expected_cli_version: "0.153.4", config_override_args: older.args,
  }), [...older.args, "app-server", "--stdio"]);
  assert(older.args.includes('forced_login_method="chatgpt"'));
  const config = parseToml(profile.args.filter((_, i) => i > 0 && i % 2 === 0).join("\n"));
  assert.throws(() => profile.observe({ config }), /config_policy_mismatch/);
  const response = { ...config, forced_login_method: args.at(-1), features: config.features as Record<string, unknown> };
  assert.match(profile.observe({ config: response }), /^sha256:[a-f0-9]{64}$/);
  assert.throws(() => older.observe({ config: response }), /config_policy_mismatch/);
  for (const change of [
    { cloud: undefined, orchestrator: { mcp: { enabled: false }, skills: { enabled: false } } },
    { cloud: { skills: { enabled: true } } }, { skills: {} }, { agents: { enabled: true } },
    { forced_login_method: "api" }, { approvals_reviewer: "auto_review" }, { approval_policy: "never" },
    { sandbox_mode: "workspace-write" }, { default_permissions: "other" }, { model_providers: { openai: {} } },
    { features: { ...response.features, shell_tool: true } }, { features: { ...response.features, hooks: true } },
    { mcp_servers: { unexpected: {} } }, { analytics: { enabled: true } },
  ]) assert.throws(() => profile.observe({ config: { ...response, ...change } }), /config_policy_mismatch/);
}
async function checkRollingProfiles(): Promise<void> {
  const status = { requiresOpenaiAuth: true, authToken: null, authMethod: null };
  assertRollingAuthStatusV01(status);
  for (const update of [{ requiresOpenaiAuth: false }, { authToken: "unexpected" }, { authToken: undefined }, { authMethod: "chatgpt" }])
    assert.throws(() => assertRollingAuthStatusV01({ ...status, ...update }), /unauthenticated_status_mismatch/);
  assertRollingLoginRequirementsV01({ requirements: { allowedLoginMethods: ["chatgpt"] } });
  for (const methods of [null, undefined, [], ["api"], ["chatgpt", "api"], "chatgpt"])
    assert.throws(() => assertRollingLoginRequirementsV01({ requirements: { allowedLoginMethods: methods } }), /login_methods_mismatch/);

  const production = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
  const source = { base_commit: "1".repeat(40), head_commit: "2".repeat(40), head_tree: "3".repeat(40) };
  const contracts = new Set<string>(), bindings = new Set<string>();
  const methods = ["initialize", "initialized", "account/read", "getAuthStatus", "config/read", "configRequirements/read"];
  for (const version of ["0.180.1", "0.181.0", "1.0.0"]) {
    const candidate = freezeCodexRollingIdentityV01(metadata(version));
    const preview = inspectCodexRollingStableV01(candidate);
    assert.equal(preview.metadata_only, true);
    assert.equal(preview.authenticated_route, "unreviewed");
    assert.equal(preview.qualified, false);
    assert.deepEqual(preview.required_methods, methods);
    const native = hash(tar());
    const profile = codexRollingProbeProfileV01(candidate, native);
    contracts.add(profile.evidence.contract);
    bindings.add(profile.evidence.binding);
    assert.notEqual(codexRollingProbeProfileV01(candidate, hash(Buffer.from("other"))).evidence.binding, profile.evidence.binding);
    const input = { executable_identity_class: "qualification_candidate_rolling_stable", expected_cli_version: version };
    const args = codexCredentialFreeServerArgsV01({ ...input, config_override_args: profile.args });
    assert.deepEqual(args.slice(-4), ["app-server", "--stdio", "--forced-login-method", "chatgpt"]);
    assert(args.includes('sandbox_mode="read-only"') && args.includes("features.shell_tool=false"));
    assert.throws(() => codexCredentialFreeServerArgsV01({ ...input, config_override_args: profile.args.slice(0, -2) }), /probe_args_mismatch/);
    const probe = { ...pass(), observed_cli_version: version, cli_reported_version: version,
      runtime_exercised_methods: methods, executable_fingerprint: native };
    const deltaFor = (...names: string[]) => classifyCodexRollingDeltaV01({
      baseline_source_commit: production.artifact.tagged_source_commit, candidate_source_commit: candidate.tagged_source_commit,
      baseline_tree: { sha: "4".repeat(40), truncated: false, tree: baseEntries },
      candidate_tree: { sha: candidate.source_tree, truncated: false, tree: [...baseEntries,
        ...names.map(path => ({ path, type: "blob", mode: "100644", sha: "6".repeat(40) }))] },
    });
    const login = "codex-rs/login/src/lib.rs", sandbox = "codex-rs/sandboxing/src/lib.rs";
    for (const [names, expected] of [
      [["docs/new.md"], 0], [[login], 2], [[sandbox], 4], [[login, sandbox], 5],
      [["codex-rs/login/Cargo.toml"], 6], [[login, "codex-rs/exec/build.rs"], 6],
      [["codex-rs/cli/src/main.rs"], 4], [["unrecognized.rs"], 6], [["codex-rs/app-server/src/new.rs"], 6],
    ] as const) {
      const checks = codexRollingReviewChecksV01(deltaFor(...names));
      assert.equal(checks.length, expected);
      assert.equal(new Set(checks.map(check => check.join(" "))).size, expected);
      assert(checks.every(check => check[0].startsWith("scripts/test-codex-") && existsSync(check[0])));
    }
    const delta = deltaFor("docs/new.md");
    const gate = await runCodexRollingCandidateGatesV01({ probe: async () => probe, compare: async () => delta });
    assert.equal(gate.disposition, "HOLD_AUTHENTICATED_PROFILE_UNREVIEWED");
    for (const partial of [pass().runtime_exercised_methods, methods.slice(0, -1), [...methods].reverse()]) {
      const stopped = await runCodexRollingCandidateGatesV01({ probe: async () => ({ ...probe, runtime_exercised_methods: partial }),
        compare: async () => assert.fail("must not compare after a partial probe") });
      assert.equal(stopped.disposition, "HOLD_PROVIDER_FREE_CONTRACT");
    }
    const receipt: CodexRollingReceiptV01 = {
      receipt_version: CODEX_ROLLING_CANDIDATE_VERSION_V01, observed_at: probe.observed_at,
      augnes_source: source, registry_fingerprint: CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01,
      compatibility_profile_fingerprint: production.compatibility_profile.fingerprint,
      production_selection: { mode: "pinned_exact", entry_id: production.artifact.entry_id, version: production.artifact.version, lane: "ordinary_chatgpt_auth" },
      candidate, native: { native_executable_sha256: native, extracted_native_size_bytes: 32, archive_member_name: "codex-aarch64-apple-darwin" },
      attempts: [probe], probe_profile: profile.evidence, delta, disposition: gate.disposition,
      authenticated_canary: "not_reached", failure_reason: null, receipt_fingerprint: "",
      cleanup: { process_settled: true, streams_closed: true, disposable_staging_removed: true },
      authority: { candidate_evidence_only: true, qualified: false, production_adoption: false, provider_turn_authorized: false },
    };
    function seal(changes: Partial<CodexRollingReceiptV01>) {
      const { receipt_fingerprint: _, ...material } = { ...receipt, ...changes };
      return { ...material, receipt_fingerprint: codexRollingFingerprintV01(material) };
    }
    const valid = seal({});
    const plan = planCodexRollingReviewV01(valid, source);
    assert(plan.reuse_probe && !plan.retry_authorized && !plan.provider_turn_authorized && !plan.qualified && !plan.production_adoption);
    assert.equal(plan.checks.length, 0);
    assert(planCodexRollingReviewV01(seal({ attempts: [{ ...probe, observed_notifications: ["warning", "deprecationNotice"] }] }), source).reuse_probe);
    const changed = planCodexRollingReviewV01(seal({ delta: deltaFor(login), disposition: "HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED" }), source);
    assert(changed.reuse_probe && changed.checks.length === 2);
    assert(!planCodexRollingReviewV01(valid, { ...source, head_tree: "f".repeat(40) }).reuse_probe);
    assert(!planCodexRollingReviewV01(receipt, source).reuse_probe);
    for (const changes of [
      { registry_fingerprint: "stale" }, { compatibility_profile_fingerprint: "other" }, { attempts: [fail(), probe] },
      { cleanup: { ...receipt.cleanup, streams_closed: false } }, { failure_reason: "interrupted" },
      { cleanup: { ...receipt.cleanup, streams_closed: "false" as never } },
      { attempts: [{ ...probe, process_settled: "false" as never }] },
      { attempts: [{ ...probe, private_environment_observed: "false" as never }] },
      { attempts: [{ ...probe, observed_notifications: ["turn/started"] }] },
      { attempts: [{ ...probe, observed_notifications: ["error"] }] },
      { attempts: [{ ...probe, executable_fingerprint: hash(Buffer.from("other")) }] },
      { probe_profile: { ...profile.evidence, contract: "other" } }, { disposition: "AUTHENTICATED_CANARY_REQUIRED" as const },
      { delta: { ...delta, candidate_tree: "5".repeat(40) } }, { delta: { ...delta, changed_paths: [login] } },
    ]) assert(!planCodexRollingReviewV01(seal(changes), source).reuse_probe);
    const historical = structuredClone(valid);
    delete historical.probe_profile;
    const { receipt_fingerprint: _, ...oldMaterial } = historical;
    historical.receipt_fingerprint = codexRollingFingerprintV01(oldMaterial);
    assert(!planCodexRollingReviewV01(historical, source).reuse_probe);
    const receipt_path = path.join(root, candidate.release_tag + "-darwin-arm64.json");
    writeFileSync(receipt_path, JSON.stringify(valid), { mode: 0o600, flag: "wx" });
    const before = readdirSync(root);
    for (const nativeAuth of [false, true]) {
      await assert.rejects(prepareCodexCandidateCanaryV01({ receipt_path, review: {} as never,
        archive_bytes: Buffer.alloc(0), ...(nativeAuth ? { native_auth: { approved_instruction_files: [] } } : {}) }),
      /authenticated_profile_unreviewed/);
      assert.deepEqual(readdirSync(root), before);
    }
  }
  assert.equal(contracts.size, 1);
  assert.equal(bindings.size, 3);
}

async function main(): Promise<void> {
  try {
    check0180Probe();
    await checkRollingProfiles();
    const frozen = freezeCodexRollingIdentityV01(metadata());
    assert.equal(frozen.version, "9.8.7");
    assert.equal(Object.isFrozen(frozen), true);
    assert.equal(Object.isFrozen(frozen.qualified_provenance_asset), true);
    assert.equal(isNewerCodexRollingStableV01("0.153.3", "0.152.1"), true);
    assert.equal(isNewerCodexRollingStableV01("0.152.1", "0.152.1"), false);
    assert.equal(isNewerCodexRollingStableV01("0.9.0", "0.10.0"), false);
    assert.throws(() => isNewerCodexRollingStableV01("1.0.0-beta", "0.1.0"));
    for (const mutate of [
      (m: ReturnType<typeof metadata>) => { m.latest.tag_name = "rust-v9.8.8"; },
      (m: ReturnType<typeof metadata>) => { m.latest.prerelease = true; },
      (m: ReturnType<typeof metadata>) => { m.release.draft = true; },
      (m: ReturnType<typeof metadata>) => { m.release.id++; },
      (m: ReturnType<typeof metadata>) => { m.release.assets[0]!.digest = "sha256:" + "0".repeat(64); },
      (m: ReturnType<typeof metadata>) => { m.release.assets[0]!.name = "codex-package-aarch64-apple-darwin.tar.gz"; },
      (m: ReturnType<typeof metadata>) => { m.release.assets[0]!.name = "codex-app-server-aarch64-apple-darwin.tar.gz"; },
      (m: ReturnType<typeof metadata>) => { m.release.assets.push(m.release.assets[0]!); },
      (m: ReturnType<typeof metadata>) => { m.tag.object.sha = "9".repeat(40); },
      (m: ReturnType<typeof metadata>) => { m.tag.tag = "rust-v1.1.1"; },
      (m: ReturnType<typeof metadata>) => { m.ref.object.type = "commit"; },
    ]) { const m = metadata(); mutate(m); assert.throws(() => freezeCodexRollingIdentityV01(m)); }

    for (const [sequence, expected] of [
      [[pass()], "PASS"], [[fail(), fail()], "HOLD_PROVIDER_FREE_CONTRACT"],
      [[fail(), pass()], "HOLD_NONDETERMINISTIC_GATE"],
      [[{ ...fail(), process_settled: false }], "HOLD_CLEANUP"],
      [[{ ...pass(), streams_closed: false }], "HOLD_CLEANUP"],
      [[fail(), { ...pass(), cleanup_completed: false }], "HOLD_CLEANUP"],
    ] as const) {
      let calls = 0;
      const result = await runCodexRollingCheapGateV01(async () => {
        assert.ok(calls < sequence.length, "no third or unnecessary attempt");
        return structuredClone(sequence[calls++]!);
      });
      assert.equal(result.disposition, expected); assert.equal(calls, sequence.length);
    }
    const before = { sha: "4".repeat(40), truncated: false, tree: baseEntries };
    function classify(entries = baseEntries) {
      return classifyCodexRollingDeltaV01({ baseline_source_commit: "1".repeat(40), candidate_source_commit: "2".repeat(40),
        baseline_tree: before, candidate_tree: { sha: "5".repeat(40), truncated: false, tree: entries } });
    }
    assert.equal(classify().classification, "compatible_irrelevant_delta");
    assert.equal(classify([...baseEntries, { path: "docs/new.md", type: "blob", mode: "100644", sha: "6".repeat(40) }]).classification, "compatible_irrelevant_delta");
    assert.equal(classify(baseEntries.map((e) => e.path === protocol ? e : { ...e, sha: "6".repeat(40) })).classification, "behavior_bearing_review_required");
    assert.equal(classify(baseEntries.map((e) => e.path === protocol ? { ...e, sha: "6".repeat(40) } : e)).classification, "incompatible_or_unclear");
    assert.equal(classify([...baseEntries, { path: "unknown-launcher.js", type: "blob", mode: "100644", sha: "6".repeat(40) }]).classification, "incompatible_or_unclear");
    assert.throws(() => classifyCodexRollingDeltaV01({ baseline_source_commit: "1".repeat(40), candidate_source_commit: "2".repeat(40), baseline_tree: before, candidate_tree: { ...before, truncated: true } }));
    assert.throws(() => classify([]));
    for (const sequence of [[pass()], [fail(), fail()], [fail(), pass()]]) {
      let probes = 0, comparisons = 0;
      const result = await runCodexRollingCandidateGatesV01({
        probe: async () => sequence[probes++]!,
        compare: async () => { comparisons++; return classify(); },
      });
      assert.equal(comparisons, sequence.length === 1 ? 1 : 0);
      assert.equal(result.disposition, sequence.length === 1 ? "AUTHENTICATED_CANARY_REQUIRED" :
        sequence[1]!.state === "compatible_exact" ? "HOLD_NONDETERMINISTIC_GATE" : "HOLD_PROVIDER_FREE_CONTRACT");
    }


    if (process.platform === "darwin" && process.arch === "arm64") {
      for (const [name, archive] of [["traversal", tar("../codex")], ["symlink-member", tar(undefined, "2")], ["wrong-native", tar(undefined, "0", false)]] as const) {
        const destination = path.join(root, name); mkdirSync(destination, { mode: 0o700 });
        assert.throws(() => extractDiscoveredCodexCandidateArchiveV01({ artifact: freezeCodexRollingIdentityV01(metadata("9.8.7", archive)), archive_bytes: archive, destination }));
      }
      const destination = path.join(root, "digest"); mkdirSync(destination, { mode: 0o700 });
      assert.throws(() => extractDiscoveredCodexCandidateArchiveV01({ artifact: frozen, archive_bytes: Buffer.from("corrupt"), destination }));
      assert.deepEqual(readdirSync(destination), []);
      const redirected = path.join(root, "redirected"); symlinkSync(destination, redirected);
      assert.throws(() => extractDiscoveredCodexCandidateArchiveV01({ artifact: frozen, archive_bytes: tar(), destination: redirected }));
      await fullFailureAndReplay();
    }
    assert.equal(JSON.stringify(CODEX_QUALIFIED_RUNTIME_REGISTRY_V01), originalRegistry);
    const production = selectPinnedCodexQualifiedRuntimeV01();
    assert.equal(production.artifact.version, "0.153.4");
    assert.equal(production.artifact.lanes.strict_agent_identity.status, "hold");
    assert.equal(CODEX_QUALIFIED_RUNTIME_REGISTRY_V01.artifacts.find((entry) => entry.version === "0.153.2")!.lanes.ordinary_chatgpt_auth.status, "candidate");
  } finally { globalThis.fetch = originalFetch; rmSync(root, { recursive: true, force: false }); }
  assert.equal(existsSync(root), false);
  console.log(JSON.stringify({ status: "passed", contract: "codex_rolling_stable_candidate.v0.1", synthetic_only: true, live_candidate_attempts: 0,
    modern_synthetic_versions: ["0.180.1", "0.181.0", "1.0.0"], darwin_arm64_paths: process.platform === "darwin" && process.arch === "arm64",
    provider_model_calls: 0, external_network_calls: 0, owned_process_residue: 0, disposable_state_removed: true, production: "0.153.4 pinned_exact" }));
}
async function fullFailureAndReplay(): Promise<void> {
  const archive = tar(); // Deliberately non-runnable synthetic Mach-O; never an upstream release.
  let reads: string[] = [];
  // Exercise the existing synthetic legacy canary before the dedicated-login boundary.
  let selectedVersion = "0.154.1", latestVersion = selectedVersion;
  let releaseReads = 0, commitReads = 0;
  let conflict: "none" | "release_tag" | "source_tree" | "tag_peel" | "asset" | "bytes" = "none";
  globalThis.fetch = async (input) => {
    const url = String(input); reads.push(url);
    const m = metadata(selectedVersion, archive);
    if (url === "https://api.github.com/repos/openai/codex/releases/latest")
      return new Response(JSON.stringify(metadata(latestVersion, archive).latest));
    if (url === "https://api.github.com/repos/openai/codex/releases/123") {
      releaseReads++;
      if (releaseReads > 1 && conflict === "release_tag") m.release.tag_name = "rust-v1.1.1";
      if (releaseReads > 1 && conflict === "asset") m.release.assets[0]!.digest = "sha256:" + "9".repeat(64);
      return new Response(JSON.stringify(m.release));
    }
    if (url === `https://api.github.com/repos/openai/codex/git/commits/${m.commit.sha}`) {
      commitReads++;
      // The next stable appears after discovery's exact tuple resolves. It must never be reread in this cycle.
      latestVersion = "0.154.2";
      if (commitReads > 1 && conflict === "source_tree") m.commit.tree.sha = "9".repeat(40);
      return new Response(JSON.stringify(m.commit));
    }
    if (releaseReads > 1 && conflict === "tag_peel") m.tag.object.sha = "9".repeat(40);
    const responses = new Map<string, unknown>([
      [`https://api.github.com/repos/openai/codex/git/ref/tags/rust-v${selectedVersion}`, m.ref],
      [`https://api.github.com/repos/openai/codex/git/tags/${m.tag.sha}`, m.tag],
    ]);
    if (responses.has(url)) return new Response(JSON.stringify(responses.get(url)));
    if (url === m.release.assets[0]!.browser_download_url)
      return new Response(new Uint8Array(conflict === "bytes" ? Buffer.from("invalid") : archive));
    throw new Error("test_unexpected_network_or_post_failure_source_comparison");
  };
  const evidence = path.join(root, "evidence"); mkdirSync(evidence, { mode: 0o700 });
  const input = { augnes_source: { base_commit: "0".repeat(40), head_commit: "1".repeat(40), head_tree: "2".repeat(40) }, evidence_directory: evidence };
  const first = await runCodexRollingStableCandidateV01(input);
  assert.equal(first.receipt.candidate.version, "0.154.1");
  assert.equal(latestVersion, "0.154.2");
  assert.equal(reads.filter((url) => url.endsWith("/releases/latest")).length, 1);
  assert.equal(first.receipt.disposition, "HOLD_PROVIDER_FREE_CONTRACT");
  assert.equal(first.receipt.attempts.length, 2);
  assert.equal(first.receipt.delta, null); assert.equal(first.receipt.authenticated_canary, "not_reached");
  assert.deepEqual(first.receipt.cleanup, { disposable_staging_removed: true, process_settled: true, streams_closed: true });
  assert.equal(reads.filter((url) => url.includes("/releases/download/")).length, 1);
  assert.equal(reads.some((url) => url.includes("0.154.2")), false);
  const { receipt_fingerprint, ...material } = first.receipt;
  assert.equal(receipt_fingerprint, codexRollingFingerprintV01(material));
  assert.equal(JSON.parse(readFileSync(first.receipt_path, "utf8")).receipt_fingerprint, receipt_fingerprint);
  await testCodexCandidateCanaryBindingV01(root, first.receipt, archive);
  selectedVersion = "0.153.4";
  await testCodexNativeCandidateCanaryV01(root, { ...first.receipt, candidate: freezeCodexRollingIdentityV01(metadata(selectedVersion, archive)) }, archive);
  selectedVersion = "0.154.1";
  // Distinct explicit review after a consumed terminal canary. Synthetic
  // evidence only; the deliberately non-runnable native makes the new cheap
  // gate HOLD. No historical file, claim, or follow_stable policy is changed.
  const historyRoot = path.join(root, "reviewed-history"); mkdirSync(historyRoot, { mode: 0o700 });
  const history = path.join(historyRoot, "rust-v0.154.1-darwin-arm64.json");
  const prior = { ...first.receipt, attempts: [pass()], disposition: "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA" as const };
  const { receipt_fingerprint: _prior, ...priorMaterial } = prior; void _prior;
  prior.receipt_fingerprint = codexRollingFingerprintV01(priorMaterial);
  const resultMaterial = { candidate_receipt_fingerprint: prior.receipt_fingerprint, candidate: prior.candidate, native: prior.native,
    disposition: "HOLD_AUTHENTICATED_CANARY_CONTRACT", binding_consumed: true, adapter_settlement_passed: true,
    disposable_state_removed: true, owned_processes_remaining: 0 };
  const result = { ...resultMaterial, fingerprint: codexRollingFingerprintV01(resultMaterial) };
  const historicalFiles = new Map([[history, JSON.stringify(prior)],
    [`${history}.ordinary-canary-claimed`, `${prior.receipt_fingerprint}\n`],
    [`${history}.ordinary-canary-result.json`, JSON.stringify(result)]]);
  for (const [file, value] of historicalFiles) writeFileSync(file, value, { mode: 0o600 });
  const reentry = { augnes_source: input.augnes_source, historical_receipt_path: history,
    authorization_ref: "https://github.com/hynk-studio/augnes/issues/1234#issuecomment-123",
    prior_receipt_fingerprint: prior.receipt_fingerprint, prior_canary_result_fingerprint: result.fingerprint, archive_bytes: archive };
  for (const changed of [{ authorization_ref: "worker-supplied" }, { prior_receipt_fingerprint: "wrong" }, { prior_canary_result_fingerprint: "wrong" }])
    await assert.rejects(runCodexReviewedCandidateReentryV01({ ...reentry, ...changed }));
  writeFileSync(`${history}.ordinary-canary-claimed`, "unconsumed\n");
  await assert.rejects(runCodexReviewedCandidateReentryV01(reentry), /history_invalid/);
  writeFileSync(`${history}.ordinary-canary-claimed`, historicalFiles.get(`${history}.ordinary-canary-claimed`)!);
  reads = []; releaseReads = commitReads = 0;
  const entered = await runCodexReviewedCandidateReentryV01(reentry);
  assert.equal(entered.receipt.reviewed_reentry?.prior_receipt_fingerprint, prior.receipt_fingerprint);
  assert.equal(entered.receipt.reviewed_reentry?.requested_model, "gpt-6-astra");
  assert.equal(entered.receipt.disposition, "HOLD_PROVIDER_FREE_CONTRACT");
  assert.equal(entered.receipt.authority.qualified, false);
  assert.equal(reads.some(url => url.endsWith("/latest") || url.includes("/releases/download/")), false);
  const count = reads.length;
  await assert.rejects(runCodexReviewedCandidateReentryV01(reentry), /EEXIST/);
  assert.equal(reads.length, count);
  for (const [file, value] of historicalFiles) assert.equal(readFileSync(file, "utf8"), value);
  reads = []; latestVersion = selectedVersion; releaseReads = commitReads = 0;
  const replay = await runCodexRollingStableCandidateV01(input);
  assert.equal(replay.reused, true); assert.deepEqual(replay.receipt, first.receipt);
  assert.equal(reads.some((url) => url.includes("/releases/download/")), false);
  assert.equal(reads.some((url) => url.includes("0.153.2")), false);
  for (const olderVersion of ["0.1.0", "0.153.2", "0.154.0"]) {
    selectedVersion = latestVersion = olderVersion; reads = []; releaseReads = commitReads = 0;
    const older = await runCodexRollingStableCandidateV01(input);
    assert.equal(older.receipt.disposition, "NO_NEWER_STABLE"); assert.equal(older.receipt.attempts.length, 0);
    assert.equal(reads.some((url) => url.includes("/releases/download/")), false);
    const { receipt_fingerprint: olderHash, ...olderMaterial } = older.receipt;
    assert.equal(olderHash, codexRollingFingerprintV01(olderMaterial));
  }
  selectedVersion = "0.154.1";
  for (const mutation of ["release_tag", "source_tree", "tag_peel", "asset", "bytes"] as const) {
    conflict = mutation; latestVersion = selectedVersion; reads = []; releaseReads = commitReads = 0;
    const isolated = path.join(root, `conflict-${mutation}`); mkdirSync(isolated, { mode: 0o700 });
    const result = await runCodexRollingStableCandidateV01({ ...input, evidence_directory: isolated });
    assert.equal(result.receipt.disposition, "HOLD_INTERRUPTED_OR_INCOMPLETE", mutation);
    assert.equal(result.receipt.attempts.length, 0, mutation);
    assert.equal(result.receipt.authority.qualified, false);
    assert.equal(result.receipt.authority.production_adoption, false);
    assert.equal(result.receipt.cleanup.disposable_staging_removed, true);
    assert.equal(reads.filter((url) => url.includes("/releases/download/")).length, mutation === "bytes" ? 1 : 0);
    assert.equal(reads.filter((url) => url.endsWith("/releases/latest")).length, 1);
  }
}
main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
