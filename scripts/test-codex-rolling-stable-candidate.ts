import { EXPECTED_ORDINARY_PIN, HISTORICAL_CODEX_REGISTRY } from "./fixtures/codex-runtime-expectations";
import assert from "node:assert/strict";
import { parse as parseToml } from "smol-toml";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import {
  classifyCodexRollingDeltaV01, codexRollingFingerprintV01, codexRollingProbeProfileV01, freezeCodexRollingIdentityV01,
  isNewerCodexRollingStableV01, runCodexRollingCheapGateV01, runCodexRollingCandidateGatesV01, runCodexRollingStableCandidateV01, runCodexReviewedCandidateReentryV01,
} from "../lib/vnext/native-host/codex-rolling-stable-candidate";
import { extractDiscoveredCodexCandidateArchiveV01 } from "../lib/vnext/native-host/codex-managed-runtime-store";
import { codexCredentialFreeServerArgsV01 } from "../lib/vnext/native-host/codex-ordinary-runtime-candidate";
import { assertCodexScopedRuntimeArtifactV01 } from "../lib/vnext/native-host/codex-scoped-task";
import { prepareCodexOrdinaryStartupV01 } from "../lib/vnext/native-host/codex-app-server-adapter";
import { codexBoundAccountProfileForReviewV01, codexRuntimeSelectionHasImplementedCompatibilityV01 } from "../lib/vnext/native-host/codex-runtime-implementation-binding";
import { CODEX_QUALIFIED_RUNTIME_REGISTRY_V01, selectPinnedCodexQualifiedRuntimeV01, validateCodexQualifiedRuntimeRegistryV01 } from "../lib/vnext/native-host/codex-qualified-runtime-registry";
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
const pass = () => ({ state: "compatible_exact" as const, observed_cli_version: "9.8.7", cli_reported_version: "9.8.7",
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
async function checkPersistentStartup() {
  const release = metadata("0.180.0");
  const native_executable_sha256 = reviewed0180(release);
  const artifact = { ...freezeCodexRollingIdentityV01(release), native_executable_sha256 };
  // Check the implementation without creating a qualified record for this build.
  const registry = HISTORICAL_CODEX_REGISTRY;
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
  for (const mutation of [
    { tagged_source_commit: "0".repeat(40) },
    { qualified_provenance_asset: { ...artifact.qualified_provenance_asset, digest: hash(tar()) } },
    { native_executable_sha256: hash(tar()) },
  ]) assert(!codexRuntimeSelectionHasImplementedCompatibilityV01({
    lane: "ordinary_chatgpt_auth", compatibility_profile: proposed,
    artifact: { ...artifact, ...mutation, compatibility_profile_id: proposed.profile_id,
      compatibility_profile_fingerprint: proposed.fingerprint },
  }));
  for (const mutation of [{ version: "0.181.0" }, { platform: "linux" }, { architecture: "x64" }] as const) {
    for (const profile of [baseline, proposed])
      assert(!codexRuntimeSelectionHasImplementedCompatibilityV01({ lane: "ordinary_chatgpt_auth", compatibility_profile: profile,
        artifact: { ...artifact, ...mutation, compatibility_profile_id: profile.profile_id,
          compatibility_profile_fingerprint: profile.fingerprint } }));
  }
  assert(!supported(proposed, "strict_agent_identity"));
  assert.throws(() => assertCodexScopedRuntimeArtifactV01({
    ...artifact, compatibility_profile_fingerprint: proposed.fingerprint,
  }), /runtime_extension_unqualified/);
  assert(!supported({ ...proposed, semantics: baseline.semantics }));
  assert.throws(() => codexBoundAccountProfileForReviewV01(proposed), /baseline_profile_mismatch/);
  assert.throws(() => validateCodexQualifiedRuntimeRegistryV01({ ...registry, compatibility_profiles: [
    baseline, { ...proposed, semantics: { ...proposed.semantics, required_app_server_methods: baseline.semantics.required_app_server_methods } },
  ] }), /lane_contract_invalid/);
  const env = { CODEX_HOME: root };
  const init = { platformFamily: "unix", platformOs: "macos", codexHome: root };
  const policy = () => prepareCodexOrdinaryStartupV01(artifact, env, "read-only")!;
  const prior = registry.artifacts.find(a => a.version === "0.153.4")!;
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
    check0180Probe();
    await checkPersistentStartup();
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
    assert.equal(production.artifact.version, EXPECTED_ORDINARY_PIN.version);
    assert.equal(production.artifact.lanes.strict_agent_identity.status, "hold");
    assert.equal(CODEX_QUALIFIED_RUNTIME_REGISTRY_V01.artifacts.find((entry) => entry.version === "0.153.2")!.lanes.ordinary_chatgpt_auth.status, "candidate");
  } finally { globalThis.fetch = originalFetch; rmSync(root, { recursive: true, force: false }); }
  assert.equal(existsSync(root), false);
  console.log(JSON.stringify({ status: "passed", contract: "codex_rolling_stable_candidate.v0.1", synthetic_only: true, live_candidate_attempts: 0,
    provider_model_calls: 0, external_network_calls: 0, owned_process_residue: 0, disposable_state_removed: true, production: `${EXPECTED_ORDINARY_PIN.version} pinned_exact` }));
}
async function fullFailureAndReplay(): Promise<void> {
  const archive = tar(); // Deliberately non-runnable synthetic Mach-O; never an upstream release.
  let reads: string[] = [];
  let selectedVersion = "9.8.7", latestVersion = selectedVersion;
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
      latestVersion = "9.8.8";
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
  assert.equal(first.receipt.candidate.version, "9.8.7");
  assert.equal(latestVersion, "9.8.8");
  assert.equal(reads.filter((url) => url.endsWith("/releases/latest")).length, 1);
  assert.equal(first.receipt.disposition, "HOLD_PROVIDER_FREE_CONTRACT");
  assert.equal(first.receipt.attempts.length, 2);
  assert.equal(first.receipt.delta, null); assert.equal(first.receipt.authenticated_canary, "not_reached");
  assert.deepEqual(first.receipt.cleanup, { disposable_staging_removed: true, process_settled: true, streams_closed: true });
  assert.equal(reads.filter((url) => url.includes("/releases/download/")).length, 1);
  assert.equal(reads.some((url) => url.includes("9.8.8")), false);
  const { receipt_fingerprint, ...material } = first.receipt;
  assert.equal(receipt_fingerprint, codexRollingFingerprintV01(material));
  assert.equal(JSON.parse(readFileSync(first.receipt_path, "utf8")).receipt_fingerprint, receipt_fingerprint);
  await testCodexCandidateCanaryBindingV01(root, first.receipt, archive);
  selectedVersion = "0.153.4";
  await testCodexNativeCandidateCanaryV01(root, { ...first.receipt, candidate: freezeCodexRollingIdentityV01(metadata(selectedVersion, archive)) }, archive);
  selectedVersion = "9.8.7";
  // Distinct explicit review after a consumed terminal canary. Synthetic
  // evidence only; the deliberately non-runnable native makes the new cheap
  // gate HOLD. No historical file, claim, or follow_stable policy is changed.
  const historyRoot = path.join(root, "reviewed-history"); mkdirSync(historyRoot, { mode: 0o700 });
  const history = path.join(historyRoot, "rust-v9.8.7-darwin-arm64.json");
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
  for (const olderVersion of ["0.1.0", "0.153.2", "9.8.6"]) {
    selectedVersion = latestVersion = olderVersion; reads = []; releaseReads = commitReads = 0;
    const older = await runCodexRollingStableCandidateV01(input);
    assert.equal(older.receipt.disposition, "NO_NEWER_STABLE"); assert.equal(older.receipt.attempts.length, 0);
    assert.equal(reads.some((url) => url.includes("/releases/download/")), false);
    const { receipt_fingerprint: olderHash, ...olderMaterial } = older.receipt;
    assert.equal(olderHash, codexRollingFingerprintV01(olderMaterial));
  }
  selectedVersion = "9.8.7";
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
