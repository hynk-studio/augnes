import assert from "node:assert/strict";
import { parse as parseToml } from "smol-toml";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { codexBoundAccountProfileForReviewV01, codexRuntimeSelectionHasImplementedCompatibilityV01 } from "../lib/vnext/native-host/codex-runtime-implementation-binding";
import {
  inspectCodexRollingStableV01, reviewCodexRollingReceiptV01, reviewCodexProbeSupplementV01, type CodexRollingReceiptV01, prepareCodexFirstNativeReviewV01, prepareCodexCandidateCanaryV01, CODEX_ROLLING_CANDIDATE_VERSION_V01,
  classifyCodexRollingDeltaV01, codexRollingFingerprintV01, codexRollingProbeProfileV01, freezeCodexRollingIdentityV01,
  isNewerCodexRollingStableV01, runCodexRollingCheapGateV01, runCodexRollingCandidateGatesV01, runCodexRollingStableCandidateV01, runCodexReviewedCandidateReentryV01,
} from "../lib/vnext/native-host/codex-rolling-stable-candidate";
import { extractDiscoveredCodexCandidateArchiveV01 } from "../lib/vnext/native-host/codex-managed-runtime-store";
import { prepareCodexOrdinaryStartupV01, rehearseCodexFirstNativeStartupV01 } from "../lib/vnext/native-host/codex-app-server-adapter";
import { FIRST_LOGIN_ARGS, FRESH_PERSONAL_SCOPE, firstNativeEnvironment, reserveFirstLogin } from "../lib/vnext/native-host/codex-first-native-login";
import { CODEX_0180_PROBE_ARGS_V01, codexFirstNativeServerArgsV01, codexCredentialFreeServerArgsV01 } from "../lib/vnext/native-host/codex-ordinary-runtime-candidate";
import { CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01, CODEX_QUALIFIED_RUNTIME_REGISTRY_V01, selectPinnedCodexQualifiedRuntimeV01, validateCodexQualifiedRuntimeRegistryV01 } from "../lib/vnext/native-host/codex-qualified-runtime-registry";
import { testCodexCandidateCanaryBindingV01, testCodexFirstNativeAdapterV01, testCodexNativeCandidateCanaryV01 } from "./test-codex-candidate-canary-binding";

import { testCodexRollingHistoryV01 } from "./test-codex-rolling-history";
import { testCodexRollingCheckoutV01 } from "./test-codex-rolling-checkout.mjs";

const hash = (bytes: Buffer) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "augnes-rolling-test-")));
const originalFetch = globalThis.fetch;
const originalRegistry = JSON.stringify(CODEX_QUALIFIED_RUNTIME_REGISTRY_V01);
const protocol = "codex-rs/app-server-protocol/schema/json/codex_app_server_protocol.schemas.json";
const baseEntries = [{ path: protocol, type: "blob", mode: "100644", sha: "a".repeat(40) },
  { path: "codex-rs/app-server/src/lib.rs", type: "blob", mode: "100644", sha: "b".repeat(40) }];
function metadata(version = "0.179.7", archive = tar()) {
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
const pass = () => ({ state: "compatible_exact" as const, observed_cli_version: "0.179.7", cli_reported_version: "0.179.7",
  observed_policy_fingerprint: `sha256:${"1".repeat(64)}`, runtime_exercised_methods: ["initialize", "initialized", "account/read", "config/read"],
  observed_notifications: [], executable_fingerprint: `sha256:${"2".repeat(64)}`, private_environment_observed: true,
  account_disposition: "unauthenticated_empty_state" as const, process_settled: true, streams_closed: true, cleanup_completed: true, observed_at: "2026-09-05T00:00:00Z" });
const fail = () => ({ ...pass(), state: "unavailable" as const, runtime_exercised_methods: ["initialize"] });
function reviewed0180(release: ReturnType<typeof metadata>) {
  const native = "sha256:80203a1d83c9e8ec14ae4089f33adc3cd0d9df1007498cb129f14b2fe811316c";
  release.tag.object.sha = release.commit.sha = "cc8ab2ea5654c15673ca3095fee461c88429a0c3";
  release.release.assets[0]!.digest = release.latest.assets[0]!.digest =
    "sha256:831d567bcae971710c6f8ea876dc25c386d25b1f4c9149fad421e506ab5ade8a";
  return native;
}
function check0180Probe() {
  const release = metadata("0.180.0");
  const native = reviewed0180(release);
  const exact = freezeCodexRollingIdentityV01(release);
  for (const wrong of [{ ...exact, tagged_source_commit: "0".repeat(40) },
    { ...exact, qualified_provenance_asset: { ...exact.qualified_provenance_asset, digest: hash(tar()) } }])
    assert.throws(() => codexRollingProbeProfileV01(wrong, native), /identity_mismatch/);
  assert.throws(() => codexRollingProbeProfileV01(exact, hash(tar())), /identity_mismatch/);
  const profile = codexRollingProbeProfileV01(exact, native);
  const older = codexRollingProbeProfileV01(freezeCodexRollingIdentityV01(metadata()), hash(tar()));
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
async function checkFirstReview() {
  const selected = selectPinnedCodexQualifiedRuntimeV01().artifact;
  const scope = { userId: "fixture-user", workspaceRouting: { chatgptAccountId: "fixture-workspace",
    backendOrigin: "https://example.invalid", accountRoutingOverride: "NO_CONSTRAINT" } };
  const profileIds = new Set(), buildIds = new Set(), reviews = new Set();
  const methods = ["initialize", "initialized", "account/read", "getAuthStatus", "config/read", "configRequirements/read"];
  for (const version of ["0.180.0", "0.180.1", "0.181.0", "1.0.0"]) {
    const m = metadata(version);
    const native = version === "0.180.0" ? reviewed0180(m) : hash(Buffer.from(version));
    const candidate = freezeCodexRollingIdentityV01(m);
    const replies = [m.latest, m.release, m.ref, m.tag, m.commit];
    const urls: string[] = [];
    let reads = 0;
    globalThis.fetch = async url => {
      assert.ok(String(url).startsWith("https://api.github.com/repos/openai/codex/"));
      urls.push(String(url));
      return Response.json(replies[reads++ % replies.length]);
    };
    const preview = await inspectCodexRollingStableV01();
    assert.equal(reads, 5);
    assert.deepEqual(preview.required_methods, methods);
    assert.equal(preview.launch_authorized, false);
    assert.equal(preview.candidate_fingerprint, codexRollingFingerprintV01(candidate));
    await assert.rejects(inspectCodexRollingStableV01(hash(tar())), /preview_changed/);
    assert.deepEqual(codexRollingProbeProfileV01(candidate, native).args, CODEX_0180_PROBE_ARGS_V01);
    const successful = { ...pass(), observed_cli_version: version, cli_reported_version: version,
      executable_fingerprint: native, runtime_exercised_methods: methods };
    assert.equal((await runCodexRollingCheapGateV01(async () => successful)).disposition, "PASS");
    const snapshot = { ...successful, observed_notifications: ["remoteControl/status/changed"],
      notification_review: { phase: "startup", status: "disabled", count: 1, reason: "accepted" } as const };
    assert.equal((await runCodexRollingCheapGateV01(async () => snapshot)).disposition, "PASS");
    for (const change of [{ runtime_exercised_methods: pass().runtime_exercised_methods },
      { observed_notifications: snapshot.observed_notifications }, { notification_review: snapshot.notification_review },
      { ...snapshot, notification_review: { ...snapshot.notification_review, phase: "after_account" } },
      { ...snapshot, observed_notifications: [...snapshot.observed_notifications, ...snapshot.observed_notifications] },
      { observed_notifications: ["account/updated"] }, { private_environment_observed: "false" }]) {
      let n = 0;
      const gate = await runCodexRollingCheapGateV01(async () => {
        n++; return { ...successful, ...change } as typeof successful;
      });
      assert.equal(gate.disposition, "HOLD_PROVIDER_FREE_CONTRACT"); assert.equal(n, 1);
    }

    const material = {
      receipt_version: CODEX_ROLLING_CANDIDATE_VERSION_V01, observed_at: successful.observed_at,
      augnes_source: { base_commit: "0".repeat(40), head_commit: "1".repeat(40), head_tree: "2".repeat(40) },
      registry_fingerprint: CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01,
      compatibility_profile_fingerprint: selected.compatibility_profile_fingerprint,
      production_selection: { mode: "pinned_exact", lane: "ordinary_chatgpt_auth", entry_id: selected.entry_id, version: selected.version },
      authority: { candidate_evidence_only: true, qualified: false, production_adoption: false, provider_turn_authorized: false },
      candidate, native: { native_executable_sha256: native, extracted_native_size_bytes: 32, archive_member_name: "codex-aarch64-apple-darwin" },
      attempts: [successful], disposition: "HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED", failure_reason: null,
      authenticated_canary: "not_reached", cleanup: { disposable_staging_removed: true, process_settled: true, streams_closed: true },
      delta: { classification: "behavior_bearing_review_required", baseline_source_commit: selected.tagged_source_commit,
        candidate_source_commit: candidate.tagged_source_commit, baseline_tree: "4".repeat(40), candidate_tree: candidate.source_tree,
        changed_paths: ["codex-rs/core/src/lib.rs"], reason: "synthetic" },
    };
    const receipt_path = path.join(root, candidate.release_tag + "-darwin-arm64.json");
    const receipt_fingerprint = codexRollingFingerprintV01(material);
    writeFileSync(receipt_path, JSON.stringify({ ...material, receipt_fingerprint }), { mode: 0o600 });
    const input = { receipt_path, receipt_fingerprint, model: "gpt-6.3-astra", effort: "medium",
      account_scope_fingerprint: codexRollingFingerprintV01(scope), state_review_fingerprint: hash(Buffer.from("fixture")) } as const;
    const review = prepareCodexFirstNativeReviewV01(input);
    if (version === "0.180.0") checkSupplement(JSON.parse(readFileSync(receipt_path, "utf8")));
    const directory = mkdtempSync(path.join(root, "offline-review-"));
    const file = path.join(directory, path.basename(receipt_path));
    const paths = ["codex-rs/app-server-protocol/schema/v2", "codex-rs/config/src/lib.rs",
      "codex-rs/core/src/thread.rs", "codex-rs/login/src/auth.rs", "codex-rs/state/src/lib.rs",
      "codex-rs/tools/src/approval.rs", "unknown/path"];
    const evidence = selected.qualification_evidence;
    assert.equal(evidence.kind, "reviewed_exact_ordinary_qualified_v0_1");
    const delta = { ...material.delta, classification: "incompatible_or_unclear",
      baseline_tree: evidence.source_schema_review.candidate.source_tree, changed_paths: paths };
    const disposition = "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA";
    const write = (change = {}) => {
      const source = { ...material, delta, disposition, ...change };
      const receipt_fingerprint = codexRollingFingerprintV01(source);
      writeFileSync(file, JSON.stringify({ ...source, receipt_fingerprint }), { mode: 0o600 });
      return receipt_fingerprint;
    };
    const before = reads;
    const original = write();
    const offline = () => reviewCodexRollingReceiptV01(file, preview.candidate_fingerprint);
    const impact = offline();
    assert.equal(impact.receipt_fingerprint, original);
    assert.equal(impact.changed_paths, paths.length);
    assert.equal(impact.impact.length, 6);
    assert.equal(impact.unclassified_paths, 1);
    assert.equal(impact.original_disposition, disposition);
    assert.equal(impact.proposed_ordinary_profile?.profile_id, version === "0.180.0" ? "codex_app_server_augnes_operator.v0.2" : undefined);
    assert.equal(impact.launch_authorized || impact.qualified || impact.production_adoption, false);
    assert.equal(impact.remaining_attempts, "unknown");
    assert.deepEqual(readdirSync(directory), [path.basename(file)]);
    assert.throws(() => reviewCodexRollingReceiptV01(file, hash(tar())), /binding_invalid/);
    for (const change of [{ delta: { ...delta, baseline_tree: "0".repeat(40) } }, { delta: { ...delta, changed_paths: ["../"] } },
      { registry_fingerprint: hash(tar()) }, { disposition: "AUTHENTICATED_CANARY_REQUIRED" },
      { delta: { ...delta, classification: "compatible_irrelevant_delta" }, disposition: "AUTHENTICATED_CANARY_REQUIRED" },
      { delta: { ...delta, classification: "behavior_bearing_review_required" }, disposition: material.disposition },
      { cleanup: { ...material.cleanup, streams_closed: false } }]) {
      write(change);
      assert.throws(offline);
    }
    writeFileSync(file, "malformed-private-value");
    assert.throws(offline, /^Error: codex_candidate_canary_receipt_invalid$/);
    write();
    writeFileSync(file + ".ordinary-canary-claimed", original + "\n", { mode: 0o600 });
    assert.equal(offline().observed_markers.ordinary_claim, true);
    writeFileSync(file + ".ordinary-canary-claimed", "wrong\n");
    assert.throws(offline, /existing_evidence_invalid/);
    assert.equal(reads, before);
    const legacy = { ...material, attempts: [{ ...successful, runtime_exercised_methods: pass().runtime_exercised_methods }] };
    const oldDigest = codexRollingFingerprintV01(legacy);
    writeFileSync(receipt_path, JSON.stringify({ ...legacy, receipt_fingerprint: oldDigest }));
    assert.throws(() => prepareCodexFirstNativeReviewV01({ ...input, receipt_fingerprint: oldDigest }), /evidence_or_review_invalid/);
    writeFileSync(receipt_path, JSON.stringify({ ...material, receipt_fingerprint }));
    profileIds.add(review.profile_fingerprint); buildIds.add(review.candidate_fingerprint); reviews.add(review.review_fingerprint);
    assert.equal(review.launch_authorized, false); assert.equal(review.qualified, false);
    assert.equal(review.profile.allowProviderModelFallback, false);
    assert.equal(JSON.stringify(review).includes("fixture-user"), false);
    assert.notEqual(review.review_fingerprint, prepareCodexFirstNativeReviewV01({ ...input, effort: "high" }).review_fingerprint);
    for (const key of ["state_review_fingerprint", "account_scope_fingerprint", "receipt_fingerprint", "model", "effort"])
      assert.throws(() => prepareCodexFirstNativeReviewV01({ ...input, [key]: "invalid" }));
    await assert.rejects(prepareCodexCandidateCanaryV01({ receipt_path, archive_bytes: tar(), review: {
      decision: "COMPATIBLE_PROFILE_REUSE_SUPPORTED", receipt_fingerprint, config_policy_fingerprint: successful.observed_policy_fingerprint,
      credential_profile_fingerprint: input.state_review_fingerprint, compatibility_profile_fingerprint: selected.compatibility_profile_fingerprint,
    } }), /authenticated_profile_unreviewed/);
    if (version === "0.180.0") {
      assert.equal(review.profile.state, "disposable_home_sqlite");
      const evidence = readFileSync(receipt_path);
      await testCodexFirstNativeAdapterV01(input, review.review_fingerprint);
      assert.deepEqual(readFileSync(receipt_path), evidence);
    }
    const claim = receipt_path + ".ordinary-canary-claimed";
    assert.equal(existsSync(claim), false);
    writeFileSync(claim, "spent", { flag: "wx" });
    assert.throws(() => prepareCodexFirstNativeReviewV01(input), /already_attempted/);
    assert.equal(reads, 10);
    urls.length = 0;
    assert.deepEqual(await inspectCodexRollingStableV01(preview.candidate_fingerprint, candidate.release_tag), preview);
    assert.ok(urls[0]!.endsWith("/releases/tags/" + candidate.release_tag));
    assert.ok(urls[1]!.endsWith("/releases/" + candidate.release_id));
    assert.equal(urls.some(url => url.endsWith("/latest")), false);
    await assert.rejects(inspectCodexRollingStableV01(hash(tar()), candidate.release_tag), /preview_changed/);
    await assert.rejects(inspectCodexRollingStableV01(undefined, "rust-v0.180.0-beta"), /release_invalid/);
    assert.equal(reads, 20);
    await assert.rejects(inspectCodexRollingStableV01(undefined, "rust-v0.182.3"), /preview_changed/);
    if (version === "0.180.0") checkRouting(review, scope);
  }
  assert.deepEqual([profileIds.size, buildIds.size, reviews.size], [1, 4, 4]);
}

function checkSupplement(receipt: CodexRollingReceiptV01) {
  const { receipt_fingerprint, ...material } = receipt;
  const failed = { ...material, disposition: "HOLD_PROVIDER_FREE_CONTRACT" as const, delta: null,
    attempts: [{ ...material.attempts[0]!, state: "unavailable" as const }] };
  const prior = { ...failed, receipt_fingerprint: codexRollingFingerprintV01(failed) };
  const source = { ...prior.augnes_source, head_commit: "5".repeat(40), head_tree: "6".repeat(40) };
  const review = { prior_receipt_fingerprint: prior.receipt_fingerprint, review_fingerprint: codexRollingFingerprintV01("review") };
  assert.deepEqual(reviewCodexProbeSupplementV01(prior, source, review), review);
  assert.throws(() => reviewCodexProbeSupplementV01(prior, prior.augnes_source, review));
  assert.throws(() => reviewCodexProbeSupplementV01(prior, source, { ...review, prior_receipt_fingerprint: receipt_fingerprint }));
  assert.throws(() => reviewCodexProbeSupplementV01(prior, source, { ...review, review_fingerprint: "" }));
  for (const changed of [
    { attempts: [] }, { attempts: receipt.attempts }, { probe_supplement: review },
    { attempts: [{ ...prior.attempts[0]!, state: "executable_mismatch" as const }] },
    { cleanup: { ...receipt.cleanup, streams_closed: false } }, { authenticated_canary: "separate_authorization_required" as const },
    { disposition: "HOLD_INTERRUPTED_OR_INCOMPLETE" as const },
  ]) assert.throws(() => reviewCodexProbeSupplementV01({ ...prior, ...changed }, source, review));
}

function checkRouting(review: ReturnType<typeof prepareCodexFirstNativeReviewV01>, scope: { workspaceRouting: object }) {
  const args = codexFirstNativeServerArgsV01(review.profile.model, review.profile.effort);
  assert.equal(codexRollingFingerprintV01(args), review.profile.server_args_fingerprint);
  const config = parseToml(args.slice(0, -4).filter((_, index) => index > 0 && index % 2 === 0).join("\n"));
  const initial = {
    account: { ...scope, account: { type: "chatgpt" }, requiresOpenaiAuth: true },
    status: { authMethod: "chatgpt", authToken: null, requiresOpenaiAuth: true },
    requirements: { requirements: { allowedLoginMethods: ["chatgpt"] } },
    configuration: { config: { ...config, forced_login_method: args.at(-1) } },
  };
  const event = { method: "account/updated", params: { authMode: "chatgpt", reason: "workspaceRoutingReady" } };
  const thread = { model: review.profile.model, reasoningEffort: "medium", modelProvider: "openai",
    instructionSources: [], activePermissionProfile: null,
    approvalPolicy: "never", approvalsReviewer: "user", sandbox: { type: "readOnly", networkAccess: false },
    thread: { modelProvider: "openai", cliVersion: review.version, ephemeral: true, turns: [] } };
  const valid = { initial, notifications: [event], after_routing: structuredClone(initial), thread_start_response: thread };
  const { review_fingerprint: _, ...material } = { ...review, account_scope_fingerprint: FRESH_PERSONAL_SCOPE };
  const fresh = { ...material, review_fingerprint: codexRollingFingerprintV01(material) };
  const personal = { ...initial, account: { ...initial.account, account: { type: "chatgpt", planType: "pro" },
    workspaceRouting: { ...scope.workspaceRouting, backendOrigin: "https://chatgpt.com" } } };
  const browserReview = { ...valid, initial: personal, after_routing: structuredClone(personal) };
  rehearseCodexFirstNativeStartupV01(fresh, browserReview);
  for (const change of [{ userId: "different" }, { account: { type: "chatgpt", planType: "business" } },
    { account: { type: "chatgpt" } }, { workspaceRouting: { ...personal.account.workspaceRouting, chatgptAccountId: "other" } }])
    assert.throws(() => rehearseCodexFirstNativeStartupV01(fresh, { ...browserReview,
      after_routing: { ...personal, account: { ...personal.account, ...change } } }));
  assert.throws(() => rehearseCodexFirstNativeStartupV01(fresh, { ...browserReview,
    initial: { ...personal, account: { ...personal.account, workspaceRouting: scope.workspaceRouting } } }));
  const run = (change: Partial<Parameters<typeof rehearseCodexFirstNativeStartupV01>[1]>) =>
    rehearseCodexFirstNativeStartupV01(review, { ...valid, ...change });
  run({}); run({ notifications: [], after_routing: undefined });
  const disabled = { method: "remoteControl/status/changed",
    params: { status: "disabled", serverName: "fixture", installationId: "fixture", environmentId: null } };
  run({ notifications: [disabled, event] });
  run({ notifications: [disabled], after_routing: undefined });
  assert.throws(() => run({ notifications: [event, disabled] }));
  assert.throws(() => run({ notifications: [disabled, disabled, event] }));
  assert.throws(() => run({ notifications: [{ ...disabled, params: { ...disabled.params, status: "connected" } }, event] }));
  assert.throws(() => rehearseCodexFirstNativeStartupV01({ ...review, native_sha256: hash(tar()) }, valid));
  for (const override of [{ web_search: "live" }, { approval_policy: "on-request" }, { cli_auth_credentials_store: "keyring" },
    { mcp_oauth_credentials_store: "auto" },
    { plugins: { unwanted: {} } }, { mcp_servers: { unwanted: {} } }, { sandbox_mode: "workspace-write" },
    { model_providers: { custom: {} } }, { sqlite_home: "/elsewhere" }, { openai_base_url: "https://example.invalid" }]) {
    const altered = { ...initial, configuration: { config: { ...initial.configuration.config, ...override } } };
    assert.throws(() => run({ initial: altered, after_routing: structuredClone(altered) }));
  }
  assert.throws(() => run({ after_routing: undefined }));
  assert.throws(() => run({ notifications: [event, event] }));
  assert.throws(() => run({ notifications: [{ method: "model/rerouted", params: {} }] }));
  for (const reason of [null, "unknown", undefined])
    assert.throws(() => run({ notifications: [{ ...event, params: { authMode: "chatgpt", reason } }] }));
  for (const change of [
    { account: { ...initial.account, userId: "other" } }, { account: { ...initial.account, workspaceRouting: null } },
    { account: { ...initial.account, workspaceRouting: { ...scope.workspaceRouting, chatgptAccountId: "other" } } },
    { status: { ...initial.status, authMethod: "apikey" } }, { status: { ...initial.status, authToken: "unexpected" } },
    { requirements: { requirements: { allowedLoginMethods: ["chatgpt", "api"] } } },
    { configuration: { config: { ...initial.configuration.config, cloud: undefined } } },
    { configuration: { config: { ...initial.configuration.config, additionalRestriction: true } } },
  ]) assert.throws(() => run({ after_routing: { ...initial, ...change } }));
  for (const change of [{ instructionSources: ["unexpected"] }, { instructionSources: undefined },
    { activePermissionProfile: { id: "other" } }, { model: "gpt-6-astra" }, { reasoningEffort: "max" },
    { thread: { ...thread.thread, cliVersion: "0.153.4" } }, { sandbox: { type: "readOnly", networkAccess: true } }])
    assert.throws(() => run({ thread_start_response: { ...thread, ...change } }));
}

async function checkPersistentStartup() {
  const release = metadata("0.180.0");
  const native_executable_sha256 = reviewed0180(release);
  const artifact = { ...freezeCodexRollingIdentityV01(release), native_executable_sha256 };
  // Check the implementation without creating a qualified record for this build.
  const registry = CODEX_QUALIFIED_RUNTIME_REGISTRY_V01;
  const baseline = registry.compatibility_profiles[0]!;
  const proposed = codexBoundAccountProfileForReviewV01(baseline);
  const checked = validateCodexQualifiedRuntimeRegistryV01({
    ...registry, compatibility_profiles: [...registry.compatibility_profiles, proposed],
  });
  assert.deepEqual(checked.production_selection, registry.production_selection);
  assert.deepEqual(checked.artifacts, registry.artifacts);
  const supported = (profile: typeof proposed, lane: "ordinary_chatgpt_auth" | "strict_agent_identity" = "ordinary_chatgpt_auth") =>
    codexRuntimeSelectionHasImplementedCompatibilityV01({ lane, compatibility_profile: profile,
      artifact: { ...artifact, compatibility_profile_id: profile.profile_id, compatibility_profile_fingerprint: profile.fingerprint } });
  assert(supported(proposed));
  assert(!supported(baseline));
  for (const mutation of [{ version: "0.181.0" }, { platform: "linux" }, { architecture: "x64" }] as const) {
    for (const profile of [baseline, proposed])
      assert(!codexRuntimeSelectionHasImplementedCompatibilityV01({ lane: "ordinary_chatgpt_auth", compatibility_profile: profile,
        artifact: { ...artifact, ...mutation, compatibility_profile_id: profile.profile_id,
          compatibility_profile_fingerprint: profile.fingerprint } }));
  }
  assert(!supported(proposed, "strict_agent_identity"));
  assert(!supported({ ...proposed, semantics: baseline.semantics }));
  assert.throws(() => codexBoundAccountProfileForReviewV01(proposed), /baseline_profile_mismatch/);
  assert.throws(() => validateCodexQualifiedRuntimeRegistryV01({ ...registry, compatibility_profiles: [
    baseline, { ...proposed, semantics: { ...proposed.semantics, required_app_server_methods: baseline.semantics.required_app_server_methods } },
  ] }), /lane_contract_invalid/);
  const env = { CODEX_HOME: root };
  const init = { platformFamily: "unix", platformOs: "macos", codexHome: root };
  const policy = () => prepareCodexOrdinaryStartupV01(artifact, env, "read-only")!;
  const prior = CODEX_QUALIFIED_RUNTIME_REGISTRY_V01.artifacts.find(a => a.version === "0.153.4")!;
  assert.equal(prepareCodexOrdinaryStartupV01(prior, env, "read-only"), null);
  assert.throws(() => prepareCodexOrdinaryStartupV01({ ...artifact, version: "0.181.0" }, env, "read-only"), /runtime_mismatch/);
  assert.throws(() => prepareCodexOrdinaryStartupV01(artifact, { ...env, CODEX_SQLITE_HOME: "/other" }, "read-only"), /policy_drift/);
  assert.throws(() => prepareCodexOrdinaryStartupV01({ ...artifact, native_executable_sha256: hash(tar()) }, env, "read-only"), /identity_mismatch/);
  const startup = policy();
  assert.deepEqual(startup.environment, { CODEX_INTERNAL_APP_SERVER_REMOTE_CONTROL_DISABLED: "1" });
  assert.deepEqual(startup.args, ["-c", 'model_provider="openai"', "-c", "features.background_paginated_rollout_migration=false",
    "--disable", "rollout_image_blobs", "app-server", "--stdio", "--forced-login-method", "chatgpt"]);
  const method = "remoteControl/status/changed";
  const snapshot = { status: "disabled", serverName: "fixture", installationId: "fixture", environmentId: null };
  const routing = { authMode: "chatgpt", reason: "workspaceRoutingReady" };
  for (const count of [0, 2]) assert.throws(() => policy().notify(method, snapshot, count), /policy_drift/);
  for (const change of [{ status: "connected" }, { environmentId: "other" }, { serverName: null }])
    assert.throws(() => policy().notify(method, { ...snapshot, ...change }, 1), /policy_drift/);
  const duplicate = policy();
  duplicate.notify(method, snapshot, 1);
  assert.throws(() => duplicate.notify(method, snapshot, 1), /policy_drift/);
  const features = { background_paginated_rollout_migration: false, rollout_image_blobs: false };
  const config = { forced_login_method: "chatgpt", model_provider: "openai", features };
  const methods = ["account/read", "config/read", "configRequirements/read"];
  const owner = { account: { type: "chatgpt" }, userId: "owner", requiresOpenaiAuth: true };
  const destination = { chatgptAccountId: "workspace", backendOrigin: "https://chatgpt.com", accountRoutingOverride: "us" };
  const run = async (guard: typeof startup, change: Record<string, unknown> = {}, reread = false,
    route: unknown = destination, resume: Parameters<typeof startup.verify>[3] = null,
    calls: string[] = [], runId = "run-a", initialization = init) => {
    let reads = 0;
    const binding = await guard.verify({
      failure: null, async settleNotifications() {},
      async request(name, params) {
        calls.push(name);
        if (name === "account/read") {
          reads++;
          assert.deepEqual(params, { refreshToken: false });
        }
        if (name === "getAuthStatus") assert.deepEqual(params, { includeToken: false, refreshToken: false });
        if (name === "config/read") assert.deepEqual(params, { includeLayers: false, cwd: root });
        const responses: Record<string, unknown> = {
          "account/read": { ...owner, workspaceRouting: route },
          getAuthStatus: { authMethod: "chatgpt", requiresOpenaiAuth: true, authToken: null },
          "config/read": { config },
          "configRequirements/read": { requirements: { allowedLoginMethods: ["chatgpt"] } },
        };
        if (name === "account/read" && calls.includes("getAuthStatus") && Object.hasOwn(change, "afterRefresh"))
          return change.afterRefresh;
        return (!reread || reads > 1) && Object.hasOwn(change, name) ? change[name] : responses[name];
      },
    }, root, runId, resume, initialization);
    assert.deepEqual(calls, [...(reread ? methods : []), ...methods, "getAuthStatus", "account/read"]);
    return binding;
  };
  await assert.rejects(run(policy()), /policy_drift/);
  startup.notify(method, snapshot, 1);
  const account_binding = await run(startup);
  const thread = { cliVersion: artifact.version, ephemeral: false, cwd: root, sessionId: "session" };
  startup.assertPersistentThread(thread, false);
  assert.throws(() => startup.assertPersistentThread(thread, true), /policy_drift/);
  const localEnv = { environmentId: "local", cwd: root, runtimeWorkspaceRoots: [root] };
  const loaded = { ...thread, environments: [localEnv] };
  startup.assertPersistentThread(loaded, true);
  for (const change of [{ cliVersion: "0.153.4" }, { ephemeral: true }, { ephemeral: undefined }, { sessionId: null }, { cwd: null },
    { environments: [{ ...localEnv, environmentId: "remote" }] }, { environments: [localEnv, localEnv] },
    { environments: [{ ...localEnv, runtimeWorkspaceRoots: [root, "/other"] }] }])
    assert.throws(() => startup.assertPersistentThread({ ...loaded, ...change }, true), /policy_drift/);
  assert.throws(() => startup.notify(method, snapshot, 8), /policy_drift/);
  assert.throws(() => startup.notify("account/updated", routing, 8), /policy_drift/);
  const initialized = () => {
    const guard = policy();
    guard.notify(method, snapshot, 1);
    return guard;
  };
  const routed = () => {
    const guard = initialized();
    guard.notify("account/updated", routing, 2);
    return guard;
  };
  const resume = { account_binding };
  const ready = { "account/read": { ...owner, workspaceRouting: destination } };
  const beforeRefresh = async (change: Record<string, unknown>) => {
    const calls: string[] = [];
    await assert.rejects(run(initialized(), change, false, destination, resume, calls), /policy_drift/);
    assert(!calls.includes("getAuthStatus"));
  };
  for (const invalid of [
    ...["keyring", "auto", "ephemeral"].map(cli_auth_credentials_store => ({ cli_auth_credentials_store })),
    { sqlite_home: "/other" }, { chatgpt_base_url: "https://other.invalid/" }, { forced_chatgpt_workspace_id: ["other"] },
    { approvals_reviewer: "auto_review" }, { approval_policy: "never" }, { default_permissions: "other" },
    { hooks: { before: ["unreviewed"] } },
    ...["use_agent_identity", "secret_auth_storage", "chatgpt_account_switching"].map(key => ({ features: { ...features, [key]: true } })),
  ]) await beforeRefresh({ "config/read": { config: { ...config, ...invalid } } });
  for (const invalid of [
    { cliAuthCredentialsStore: "keyring" }, { modelProvider: "other" }, { allowedModelProviders: [] },
    { sqliteHome: "/other" }, { chatgptBaseUrl: "https://other.invalid" }, { allowedSandboxModes: ["workspace-write"] },
    { allowLocal: false }, { featureRequirements: { rollout_image_blobs: true } },
    { hooks: {} }, { network: {} }, { autoReview: { requiredOnModels: ["other"] } },
    { allowedApprovalPolicies: ["never"] }, { allowedApprovalsReviewers: ["auto_review"] },
    { defaultPermissions: ":danger-full-access" }, { allowedPermissionProfiles: {} },
  ]) await beforeRefresh({ "configRequirements/read": { requirements: { allowedLoginMethods: ["chatgpt"], ...invalid } } });
  await assert.rejects(run(initialized(), {}, false, destination, resume, [], "run-a", { ...init, codexHome: "/other" }), /policy_drift/);
  const movedHome = prepareCodexOrdinaryStartupV01(artifact, { CODEX_HOME: "/other" }, "read-only")!;
  movedHome.notify(method, snapshot, 1);
  await assert.rejects(run(movedHome, {}, false, destination, resume, [], "run-a", { ...init, codexHome: "/other" }), /account_mismatch/);
  for (const changed of [{ userId: "other" }, { workspaceRouting: null }, { workspaceRouting: { ...destination, chatgptAccountId: "other" } }]) {
    const calls: string[] = [];
    await assert.rejects(run(initialized(), { afterRefresh: { ...ready["account/read"], ...changed } }, false, destination, resume, calls),
      /account_mismatch|policy_drift/);
    assert.deepEqual(calls.slice(-2), ["getAuthStatus", "account/read"]);
  }
  const write = prepareCodexOrdinaryStartupV01(artifact, env, "workspace-write")!;
  write.notify(method, snapshot, 1);
  const limits = { exclude_tmpdir_env_var: true, exclude_slash_tmp: true, network_access: false, writable_roots: [] };
  await run(write, { "config/read": { config: { ...config, cli_auth_credentials_store: "file",
    forced_chatgpt_workspace_id: ["workspace"], sandbox_workspace_write: limits } } });
  const sandbox = { type: "workspaceWrite", networkAccess: false, writableRoots: [root], excludeTmpdirEnvVar: true, excludeSlashTmp: true };
  const location = { cwd: root, runtimeWorkspaceRoots: [root] };
  write.assertPermissions({ ...location, sandbox }, root);
  write.assertPermissions({ ...location, sandbox, activePermissionProfile: { id: ":workspace", extends: null } }, root);
  assert.throws(() => write.assertPermissions({ ...location, sandbox, runtimeWorkspaceRoots: [root, "/other"] }, root), /policy_drift/);
  write.assertPermissions({ ...location, sandbox: { ...sandbox, writableRoots: [] } }, root);
  for (const delta of [{ type: "readOnly" }, { networkAccess: true }, { writableRoots: [root, "/other"] },
    { excludeTmpdirEnvVar: false }, { excludeSlashTmp: undefined }])
    assert.throws(() => write.assertPermissions({ ...location, sandbox: { ...sandbox, ...delta } }, root), /policy_drift/);
  assert.throws(() => write.assertPermissions({ ...location, sandbox, activePermissionProfile: { id: "other" } }, root), /policy_drift/);
  assert.equal(write.capabilities.experimentalApi, true);
  const command = "item/commandExecution/requestApproval", permission = "item/permissions/requestApproval";
  const local = { cwd: root, environmentId: "local", command: "pwd", availableDecisions: ["accept", "cancel"] };
  assert.deepEqual(write.approvalOptions(command, local), ["approve_once", "cancel_run"]);
  for (const change of [{ additionalPermissions: {} }, { environmentId: "other" }, { networkApprovalContext: {} },
    { cwd: "file:///tmp" }, { availableDecisions: ["acceptForSession", "cancel"] }, { availableDecisions: null }])
    assert.throws(() => write.approvalOptions(command, { ...local, ...change }), /policy_drift/);
  const entry = { access: "write", path: { type: "path", path: root } };
  const request = (change = {}) => ({ cwd: root, permissions: { fileSystem: { write: [root], entries: [entry], ...change } } });
  assert.deepEqual(write.approvalOptions(permission, request()), ["approve_once", "decline", "cancel_run"]);
  assert.throws(() => startup.approvalOptions(permission, request()), /policy_drift/);
  for (const change of [{ write: ["file:///tmp"] }, { entries: [{ ...entry, access: "read" }] },
    { entries: [{ path: { type: "special" } }] }, { entries: [{ ...entry, access: ["write"] }] },
    { entries: [] }, { write: null }, { globScanMaxDepth: 2 }])
    assert.throws(() => write.approvalOptions(permission, request(change)), /policy_drift/);
  assert.throws(() => write.approvalOptions("item/fileChange/requestApproval", { grantRoot: root }), /policy_drift/);
  const readOnly = { type: "readOnly", networkAccess: false };
  startup.assertPermissions({ ...location, sandbox: readOnly }, root);
  assert.throws(() => startup.assertPermissions({ ...location, sandbox: { ...readOnly, writableRoots: [root] } }, root), /policy_drift/);
  assert.deepEqual(await run(routed(), {}, true, destination, resume), account_binding);
  assert.deepEqual(await run(routed(), ready, true, null, resume), account_binding);
  const otherRun = await run(initialized(), {}, false, destination, null, [], "run-b");
  for (const key of ["host_owner_fingerprint", "host_route_fingerprint"] as const) {
    assert.match(account_binding[key], /^sha256:[a-f0-9]{64}$/);
    assert.notEqual(otherRun[key], account_binding[key]);
  }
  await assert.rejects(run(initialized(), {}, false, destination, {}), /account_binding_missing/);
  await assert.rejects(run(initialized(), {}, false, destination, { account_binding: otherRun }), /account_mismatch/);
  for (const changed of [
    { ...owner, userId: "other", workspaceRouting: destination },
    { ...owner, userId: "other", workspaceRouting: null },
    { ...owner, workspaceRouting: { ...destination, chatgptAccountId: "other" } },
    { ...owner, workspaceRouting: { ...destination, accountRoutingOverride: "us_cr" } },
    { ...owner, account: { type: "chatgpt", email: owner.userId }, userId: null, workspaceRouting: destination },
  ]) {
    const calls: string[] = [];
    await assert.rejects(run(initialized(), { "account/read": changed }, false, destination, resume, calls),
      /account_mismatch|account_unconfirmed/);
    assert.deepEqual(calls, ["account/read"]);
  }
  for (const original of [null, resume]) {
    const calls: string[] = [];
    await assert.rejects(run(routed(), {}, true, null, original, calls), /account_unconfirmed/);
    assert.equal(calls.filter(name => name === "account/read").length, 2);
    assert(!calls.includes("getAuthStatus"));
  }
  await assert.rejects(run(routed(), { "account/read": {
    ...owner, workspaceRouting: { ...destination, chatgptAccountId: "other" },
  } }, true, destination), /policy_drift/);
  for (const change of [
    { "account/read": { ...owner, userId: "other" } },
    { "account/read": { ...owner, workspaceRouting: { ...destination, backendOrigin: "https://other.invalid" } } },
    { getAuthStatus: { authMethod: "chatgpt", requiresOpenaiAuth: true, authToken: "unexpected" } },
    { "configRequirements/read": { requirements: { allowedLoginMethods: ["chatgpt", "api"] } } },
    ...[{ forced_login_method: "api" }, { model_provider: "other" }, { features: {} },
      { openai_base_url: "https://other.invalid" }, { model_providers: { openai: {} } },
      { features: { ...features, rollout_image_blobs: true } }, { features: { ...features, background_paginated_rollout_migration: true } },
    ].map(drift => ({ "config/read": { config: { ...config, ...drift } } })),
  ]) await assert.rejects(run(routed(), change, true), /policy_drift|chatgpt_auth_required|login_methods_mismatch/);
}

async function main(): Promise<void> {
  try {
    assert.deepEqual(Object.keys(firstNativeEnvironment(root)).sort(),
      ["CODEX_HOME", "CODEX_SQLITE_HOME", "HOME", "NODE_ENV", "NO_COLOR", "PATH", "TMPDIR"]);
    assert.equal(FIRST_LOGIN_ARGS.at(-1), "login");
    assert.ok(!FIRST_LOGIN_ARGS.includes("--strict-config") && FIRST_LOGIN_ARGS.includes('cli_auth_credentials_store="file"'));
    const marker = path.join(root, "private-test-claim");
    const check = reserveFirstLogin(marker, hash(tar()));
    assert.throws(() => reserveFirstLogin(marker, hash(tar())), { code: "EEXIST" });
    check();
    writeFileSync(marker, "changed");
    assert.throws(check, /reservation_changed/);
    rmSync(marker);
    testCodexRollingHistoryV01(root);
    testCodexRollingCheckoutV01();
    check0180Probe();
    await checkPersistentStartup();
    await checkFirstReview();
    const frozen = freezeCodexRollingIdentityV01(metadata());
    assert.equal(frozen.version, "0.179.7");
    assert.equal(Object.isFrozen(frozen), true);
    assert.equal(Object.isFrozen(frozen.qualified_provenance_asset), true);
    assert.equal(isNewerCodexRollingStableV01("0.153.3", "0.152.1"), true);
    assert.equal(isNewerCodexRollingStableV01("0.152.1", "0.152.1"), false);
    assert.equal(isNewerCodexRollingStableV01("0.9.0", "0.10.0"), false);
    assert.throws(() => isNewerCodexRollingStableV01("1.0.0-beta", "0.1.0"));
    for (const mutate of [
      (m: ReturnType<typeof metadata>) => { m.latest.tag_name = "rust-v0.179.8"; },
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
      }, true);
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
        confirmLegacyFailure: true, probe: async () => sequence[probes++]!,
        compare: async () => { comparisons++; return classify(); },
      });
      assert.equal(comparisons, sequence.length === 1 ? 1 : 0);
      assert.equal(result.disposition, sequence.length === 1 ? "AUTHENTICATED_CANARY_REQUIRED" :
        sequence[1]!.state === "compatible_exact" ? "HOLD_NONDETERMINISTIC_GATE" : "HOLD_PROVIDER_FREE_CONTRACT");
    }


    if (process.platform === "darwin" && process.arch === "arm64") {
      for (const [name, archive] of [["traversal", tar("../codex")], ["symlink-member", tar(undefined, "2")], ["wrong-native", tar(undefined, "0", false)]] as const) {
        const destination = path.join(root, name); mkdirSync(destination, { mode: 0o700 });
        assert.throws(() => extractDiscoveredCodexCandidateArchiveV01({ artifact: freezeCodexRollingIdentityV01(metadata("0.179.7", archive)), archive_bytes: archive, destination }));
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
    shared_profile_builds: 4, darwin_arm64_paths: process.platform === "darwin" && process.arch === "arm64",
    provider_model_calls: 0, external_network_calls: 0, owned_process_residue: 0, disposable_state_removed: true, production: "0.153.4 pinned_exact" }));
}
async function fullFailureAndReplay(): Promise<void> {
  const archive = tar(); // Deliberately non-runnable synthetic Mach-O; never an upstream release.
  let reads: string[] = [];
  let selectedVersion = "0.179.7", latestVersion = selectedVersion;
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
      latestVersion = "0.179.8";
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
  assert.equal(first.receipt.candidate.version, "0.179.7");
  assert.equal(latestVersion, "0.179.8");
  assert.equal(reads.filter((url) => url.endsWith("/releases/latest")).length, 1);
  assert.equal(first.receipt.disposition, "HOLD_PROVIDER_FREE_CONTRACT");
  assert.equal(first.receipt.attempts.length, 2);
  assert.equal(first.receipt.delta, null); assert.equal(first.receipt.authenticated_canary, "not_reached");
  assert.deepEqual(first.receipt.cleanup, { disposable_staging_removed: true, process_settled: true, streams_closed: true });
  assert.equal(reads.filter((url) => url.includes("/releases/download/")).length, 1);
  assert.equal(reads.some((url) => url.includes("0.179.8")), false);
  const { receipt_fingerprint, ...material } = first.receipt;
  assert.equal(receipt_fingerprint, codexRollingFingerprintV01(material));
  assert.equal(JSON.parse(readFileSync(first.receipt_path, "utf8")).receipt_fingerprint, receipt_fingerprint);
  await testCodexCandidateCanaryBindingV01(root, first.receipt, archive);
  selectedVersion = "0.153.4";
  await testCodexNativeCandidateCanaryV01(root, { ...first.receipt, candidate: freezeCodexRollingIdentityV01(metadata(selectedVersion, archive)) }, archive);
  selectedVersion = "0.179.7";
  // Distinct explicit review after a consumed terminal canary. Synthetic
  // evidence only; the deliberately non-runnable native makes the new cheap
  // gate HOLD. No historical file, claim, or follow_stable policy is changed.
  const historyRoot = path.join(root, "reviewed-history"); mkdirSync(historyRoot, { mode: 0o700 });
  const history = path.join(historyRoot, "rust-v0.179.7-darwin-arm64.json");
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
  latestVersion = selectedVersion;
  const wrong = first.receipt_path + ".ordinary-canary-claimed";
  writeFileSync(wrong, "wrong\n", { mode: 0o600 });
  await assert.rejects(runCodexRollingStableCandidateV01(input), /existing_evidence_invalid/);
  rmSync(wrong);
  assert.equal(reads.some((url) => url.includes("/releases/download/")), false);
  assert.equal(reads.some((url) => url.includes("0.153.2")), false);
  for (const olderVersion of ["0.1.0", "0.153.2", "0.179.6"]) {
    selectedVersion = latestVersion = olderVersion; reads = []; releaseReads = commitReads = 0;
    const older = await runCodexRollingStableCandidateV01(input);
    assert.equal(older.receipt.disposition, "NO_NEWER_STABLE"); assert.equal(older.receipt.attempts.length, 0);
    assert.equal(reads.some((url) => url.includes("/releases/download/")), false);
    const { receipt_fingerprint: olderHash, ...olderMaterial } = older.receipt;
    assert.equal(olderHash, codexRollingFingerprintV01(olderMaterial));
  }
  selectedVersion = "0.179.7";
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
