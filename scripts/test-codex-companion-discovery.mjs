#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { REVIEWED_OPERATOR_PLUGIN_VERSION } from "./augnes-operator-plugin-setup.mjs";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";

import {
  candidateManifestPathsV01,
  discoverVerifiedCompanionV01,
  parseRepositoryWorkSourcesResponseV01,
  parseRepositoryWorkRevisionResponseV01,
  parseRepositoryInitialWorkResponseV01,
  parseRepositoryRetainedSourcesResponseV01,
  handleMessageV01,
} from "../plugins/augnes-operator/mcp/companion-proxy.mjs";
import { createConnectedProjectReaderV01, prepareConnectedProjectConnectionV01 } from "../plugins/augnes-operator/mcp/connected-project-reader.mjs";
import { registerOwnedChild, terminateOwnedProcessTree } from "./test-harness-process-lifecycle.mjs";

async function rawStdioBoundary(environment, input) {
  const owned = new Set(), child = spawn(process.execPath, [path.join(operatorPluginRoot, "mcp", "companion-proxy.mjs")],
    { cwd: process.cwd(), env: environment, detached: process.platform !== "win32", stdio: ["pipe", "pipe", "pipe"] });
  const record = registerOwnedChild(owned, child, { label: "operator-stdio-boundary" });
  let stdout = "", stderr = "", timer, inputError, overflow = false;
  child.stdout.on("data", chunk => { if (stdout.length < 100000) stdout += chunk; else overflow = true; });
  child.stderr.on("data", chunk => { if (stderr.length < 100000) stderr += chunk; else overflow = true; });
  child.stdin.on("error", error => { inputError = error; });child.stdin.end(input);
  try {
    const result = await Promise.race([record.closePromise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("operator_stdio_boundary_timeout")), 10000); })]);
    assert.equal(overflow, false);assert.equal(inputError, undefined);
    return { status: result.code, stdout, stderr };
  } finally { clearTimeout(timer);await terminateOwnedProcessTree(record);assert.equal(owned.size, 0); }
}

// The Operator implements one legacy protocol contract. The separate review
// adapter and installed SDK do not add protocol versions to this server.
for (const protocolVersion of ["2025-06-18", "2025-03-26", "2999-01-01"]) {
  const response = await handleMessageV01({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion } });
  assert.equal(response.id, 0);assert.equal(response.result.protocolVersion, "2025-06-18");
}
for (const method of ["notifications/initialized", "notifications/cancelled", "notifications/unknown", "tools/call"]) {
  assert.equal(await handleMessageV01({ jsonrpc: "2.0", method, params: { name: "augnes_start_companion_service", arguments: {} } }), null);
}
for (const message of [null, [], {}, { jsonrpc: "1.0", id: 0, method: "tools/list" },
  { jsonrpc: "2.0", id: {}, method: "tools/list" }, { jsonrpc: "2.0", id: null, method: "tools/list" },
  { jsonrpc: "2.0", id: 0, method: "tools/list", params: false }]) {
  assert.equal((await handleMessageV01(message)).error.code, -32600);
}
assert.equal((await handleMessageV01({ jsonrpc: "2.0", id: 0, method: "notifications/initialized" })).error.code, -32601);
const unknownTool = await handleMessageV01({ jsonrpc: "2.0", id: 0, method: "tools/call", params: { name: "not_advertised", arguments: {} } });
assert.equal(unknownTool.error.message, "unknown_tool_name");assert.equal(unknownTool.result, undefined);

// The connected entry point has its own closed dispatch, not filtered Operator
// advertisement. Invalid requests must never reach discovery or local readers.
for (const binding of [{}, { repositoryRoot: "relative", projectKey: `sha256:${"a".repeat(64)}` },
  { repositoryRoot: process.cwd(), projectKey: "invalid" }]) {
  assert.throws(() => createConnectedProjectReaderV01(binding), /configuration_required/);
}
let connectedDiscoveryCalls = 0;
const closedReader = createConnectedProjectReaderV01({ repositoryRoot: process.cwd(), projectKey: `sha256:${"a".repeat(64)}` }, {
  discover: async () => { connectedDiscoveryCalls++; return { status: "companion_ambiguous" }; },
});
for (const protocolVersion of ["2025-06-18", "2099-01-01", "unsupported"]) {
  const response = await closedReader({ jsonrpc: "2.0", id: "init", method: "initialize", params: { protocolVersion } });
  assert.equal(response.id, "init");
  assert.equal(response.result.protocolVersion, "2025-06-18");
}
for (const method of ["initialize", "ping", "notifications/initialized", "notifications/cancelled",
    "notifications/unknown", "tools/list", "tools/call", "unknown"]) {
  assert.equal(await closedReader({ jsonrpc: "2.0", method, params: {
    name: "augnes_read_connected_project_work", arguments: {},
  } }), null);
}
for (const id of [null, false, [], 1.5]) {
  assert.equal((await closedReader({ jsonrpc: "2.0", id, method: "tools/call",
    params: { name: "augnes_read_connected_project_work", arguments: {} },
  })).error.code, -32600);
}
assert.equal(connectedDiscoveryCalls, 0);
assert.equal((await closedReader({ jsonrpc: "2.0", id: 0, method: "ping" })).id, 0);
for (const args of [null, false, [], { repositoryRoot: process.cwd() }, { projectKey: `sha256:${"b".repeat(64)}` }, { method: "save" }]) {
  const response = await closedReader({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "augnes_read_connected_project_work", arguments: args } });
  assert.equal(response.error.message, "invalid_arguments");
}
for (const method of ["resources/read", "prompts/get", "unknown", "augnes_prepare_repository_new_work"]) {
  assert.equal((await closedReader({ jsonrpc: "2.0", id: 1, method })).error.code, -32601);
}
assert.equal(connectedDiscoveryCalls, 0);
const ambiguousConnection = await closedReader({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "augnes_read_connected_project_work", arguments: {} } });
assert.equal(ambiguousConnection.result.structuredContent.reason, "companion_ambiguous");
assert.equal(ambiguousConnection.result.structuredContent.sources, undefined);
assert.equal(connectedDiscoveryCalls, 1);

// Both shared read producers now return confirmed refusal codes. Preserve the
// connected reader's public outcomes without classifying HTTP status alone.
const connectedKey = `sha256:${"a".repeat(64)}`;
for (const stage of ["continuity", "sources"]) {
  for (const [code, status, reason] of [
    ["companion_channel_refused", "unauthorized", "companion_authentication_refused"],
    ["companion_identity_changed", "refresh_required", "companion_identity_changed"],
    ...["companion_unavailable", "live_companion_read_unavailable", "live_companion_route_status_403",
      "live_companion_sources_status_409", "private-path-and-token-must-not-escape"].map(code =>
      [code, "unavailable", "companion_read_unavailable_or_invalid"]),
  ]) {
    let reads = 0;
    const refuse = async () => { reads++; throw new Error(code); };
    const reader = createConnectedProjectReaderV01({ repositoryRoot: process.cwd(), projectKey: connectedKey }, {
      discover: async () => ({ status: "resolved", companion: {} }),
      readContinuity: stage === "continuity" ? refuse : async () => ({
        repository_resolution: { status: "resolved_exact", project_key: connectedKey },
        continuity: { project: { project_key: connectedKey, root_availability: "available" },
          current_work: { status: "current_work", currentness: "fresh" }, source_status: "exact",
          snapshot: { status: "exact", binding: connectedKey } },
      }),
      readSources: refuse,
    });
    const response = (await reader({ jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name: "augnes_read_connected_project_work", arguments: {} } })).result;
    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.status, status);
    assert.equal(response.structuredContent.reason, reason);
    assert.equal(reads, 1, "a refusal must not retry either reader");
    for (const key of ["current_work", "sources", "snapshot", "packet_fingerprint", "project"])
      assert.equal(Object.hasOwn(response.structuredContent, key), false);
    assert.equal(Object.values(response.structuredContent.authority).every(value => value === false), true);
    assert.doesNotMatch(JSON.stringify(response), /private-path-and-token/u);
  }
}

// A persisted connection must refuse a different service even when it holds
// a copy of the same canonical workspace/project and saved work.
const connectedCall = { jsonrpc: "2.0", id: 1, method: "tools/call",
  params: { name: "augnes_read_connected_project_work", arguments: {} } };
const targetDirectory = path.join(os.tmpdir(), "connected-target-a");
const connectedTarget = { runtimeStateDirectory: targetDirectory, repositoryFingerprint: "a".repeat(64) };
let selectedTarget = { runtime_state_directory: targetDirectory, repository_fingerprint: "a".repeat(64), binding: connectedKey };
let connectedTargetReads = 0;
const targetReader = createConnectedProjectReaderV01({ repositoryRoot: process.cwd(), projectKey: connectedKey,
  companionTarget: connectedTarget }, {
  discover: async () => ({ status: "resolved", companion: selectedTarget }),
  readContinuity: async () => {
    connectedTargetReads++;
    return { repository_resolution: { status: "resolved_exact", project_key: connectedKey },
      continuity: { project: { project_key: connectedKey, root_availability: "available" },
        current_work: { status: "current_work", currentness: "fresh" }, source_status: "exact",
        snapshot: { status: "exact", binding: connectedKey } } };
  },
  readSources: async () => ({ status: "available", snapshot_binding: connectedKey,
    work_definition: { goal: "Saved connected work" }, sources: [] }),
});
assert.equal((await targetReader(connectedCall)).result.structuredContent.status, "available");
selectedTarget = { ...selectedTarget, runtime_state_directory: path.join(os.tmpdir(), "connected-target-b") };
const retargeted = (await targetReader(connectedCall)).result;
assert.equal(retargeted.structuredContent.status, "unavailable", "same-project B must not replace the connected Companion A");
assert.equal(retargeted.structuredContent.reason, "connected_companion_mismatch");
assert.equal(connectedTargetReads, 1, "refuse before reading the other service's project");
assert.equal(retargeted.structuredContent.current_work, undefined);
assert.doesNotMatch(JSON.stringify(retargeted), /connected-target|repositoryFingerprint/u);
for (const companionTarget of [{}, { ...connectedTarget, runtimeStateDirectory: "relative" },
  { ...connectedTarget, repositoryFingerprint: "invalid" }, { ...connectedTarget, extra: true }]) {
  assert.throws(() => createConnectedProjectReaderV01({ repositoryRoot: process.cwd(), projectKey: connectedKey, companionTarget }), /configuration_required/);
}
// Connection setup captures both lookup location and workspace/project key;
// a conflicting test hint cannot replace the persisted target on re-entry.
const preparedCalls = [];
selectedTarget = { runtime_state_directory: targetDirectory, repository_fingerprint: "a".repeat(64), binding: connectedKey };
const preparationDependencies = {
  environment: { AUGNES_COMPANION_RUNTIME_MANIFEST: "/ambient/other/runtime.json", AUGNES_COMPANION_TEST_MODE: "1" },
  discover: async environment => { preparedCalls.push(environment); return { status: "resolved", companion: selectedTarget }; },
  readContinuity: async () => ({ repository_resolution: { status: "resolved_exact", project_key: connectedKey },
    continuity: { project: { project_key: connectedKey } } }),
};
const prepared = await prepareConnectedProjectConnectionV01(process.cwd(), preparationDependencies);
const preparedEnv = prepared.mcpServers["augnes-connected-project"].env;
assert.equal(preparedEnv.AUGNES_RUNTIME_STATE_DIR, targetDirectory);
assert.equal(preparedEnv.AUGNES_CONNECTED_COMPANION_REPOSITORY, "a".repeat(64));
assert.equal(preparedEnv.AUGNES_CONNECTED_PROJECT_KEY, connectedKey);
assert.equal(preparedCalls[1].AUGNES_COMPANION_RUNTIME_MANIFEST, undefined);
assert.equal(preparedCalls[1].AUGNES_RUNTIME_STATE_DIR, targetDirectory);
assert.doesNotMatch(JSON.stringify(prepared), /proxy_token|generation_id|instance_id|ambient/u);
await assert.rejects(prepareConnectedProjectConnectionV01(process.cwd(), {
  ...preparationDependencies, readContinuity: async () => {
    selectedTarget = { ...selectedTarget, binding: `sha256:${"b".repeat(64)}` };
    return { repository_resolution: { status: "resolved_exact", project_key: connectedKey }, continuity: { project: { project_key: connectedKey } } };
  },
}), /connected_companion_changed/);
// A delayed response is withheld if the same target restarted during the read.
let delayedReads = 0;
const delayedReader = createConnectedProjectReaderV01({ repositoryRoot: process.cwd(), projectKey: connectedKey,
  companionTarget: connectedTarget }, {
  ...preparationDependencies,
  readContinuity: async () => ({ repository_resolution: { status: "resolved_exact", project_key: connectedKey },
    continuity: { project: { project_key: connectedKey, root_availability: "available" },
      current_work: { status: "current_work", currentness: "fresh" }, source_status: "exact", snapshot: { status: "exact", binding: connectedKey } } }),
  readSources: async () => {
    delayedReads++;
    selectedTarget = { ...selectedTarget, binding: `sha256:${"c".repeat(64)}` };
    return { status: "available", snapshot_binding: connectedKey, work_definition: { goal: "Old delayed work" }, sources: [] };
  },
});
const delayed = (await delayedReader(connectedCall)).result.structuredContent;
assert.equal(delayed.status, "refresh_required");assert.equal(delayed.reason, "companion_identity_changed");
assert.equal(delayed.current_work, undefined);assert.equal(delayedReads, 1);
console.log("connected_target_contract_passed: same-project replacement refused, persisted setup, generation change, no redispatch");

const requireMcpSdk = createRequire(path.join(process.cwd(), "apps", "augnes_apps", "package.json"));
const { Client } = requireMcpSdk("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = requireMcpSdk("@modelcontextprotocol/sdk/client/stdio.js");
const operatorPluginRoot = path.join(process.cwd(), "plugins", "augnes-operator");
const operatorManifest = JSON.parse(readFileSync(
  path.join(operatorPluginRoot, ".codex-plugin", "plugin.json"),
  "utf8",
));
const operatorDefaultPrompt = operatorManifest.interface?.defaultPrompt;
assert.equal(typeof operatorDefaultPrompt, "string");
assert.equal(operatorManifest.version, REVIEWED_OPERATOR_PLUGIN_VERSION);
assert.ok(operatorDefaultPrompt.length <= 256);
assert.match(operatorDefaultPrompt, /augnes_companion_lifecycle_status/u);
assert.match(operatorDefaultPrompt, /augnes_start_companion_service once/u);
assert.match(operatorDefaultPrompt, /augnes_resume_repository/u);
assert.match(operatorDefaultPrompt, /exact current root/u);
assert.match(operatorDefaultPrompt, /live verification/u);

assert.equal(existsSync(path.join(operatorPluginRoot, "hooks", "hooks.json")), false);
assert.equal(Object.hasOwn(operatorManifest, "hooks"), false);
const operatorHooks = JSON.parse(readFileSync(
  path.join(process.cwd(), ".codex", "hooks.json"),
  "utf8",
));
assert.equal(Object.hasOwn(operatorHooks.hooks, "Stop"), false);
assert.equal(Object.hasOwn(operatorHooks.hooks, "UserPromptSubmit"), false);
const operatorHookCommands = Object.values(operatorHooks.hooks).flatMap((groups) =>
  groups.flatMap((group) => group.hooks.map((hook) => hook.command)),
);
for (const command of operatorHookCommands) {
  assert.match(command, /^node "\$\(git rev-parse --show-toplevel\)\/\.codex\/hooks\/[a-z0-9-]+\.mjs"$/u);
  assert.equal(command.includes("$PLUGIN_ROOT"), false);
  assert.equal(command.includes("/Users/"), false);
}

const repositoryResumeHook = spawnSync(
  process.execPath,
  [path.join(process.cwd(), ".codex", "hooks", "augnes-operator-session-start.mjs")],
  {
    encoding: "utf8",
    input: JSON.stringify({
      hook_event_name: "SessionStart",
      prompt: "Resume this repository with Augnes. Complete the currently defined work.",
    }),
  },
);
assert.equal(repositoryResumeHook.status, 0, repositoryResumeHook.stderr);
const repositoryResumeHookOutput = JSON.parse(repositoryResumeHook.stdout);
assert.equal(repositoryResumeHookOutput.hookSpecificOutput?.hookEventName, "SessionStart");
assert.match(
  repositoryResumeHookOutput.hookSpecificOutput?.additionalContext,
  /Ordinary source-first work does not require continuity or memory priming/u,
);
const routing = repositoryResumeHookOutput.hookSpecificOutput.additionalContext;
assert.match(routing, /registered local project[^\n]*Companion[^\n]*repository-continuity/iu);
assert.match(routing, /shared Web work[^\n]*authenticated Web entry[^\n]*grant/iu);
assert.match(repositoryResumeHookOutput.hookSpecificOutput?.additionalContext, /planner-selected exact-head verification/u);
assert.doesNotMatch(repositoryResumeHookOutput.hookSpecificOutput?.additionalContext, /codex:read-brief|record-completion-proof/u);

const root = mkdtempSync(path.join(os.tmpdir(), "augnes-companion-discovery-"));
const instance = "runtime-instance-cdx2b1";
const generation = "runtime-generation-cdx2b1";
const repository = "a".repeat(64);
const proxyToken = "p".repeat(64);
let recoveryMode = false;
let bridgeMode = "http";
let bridgeRepository = repository;
let continuityCalls = 0;
let executionCalls = 0;
let executionScenario = null;
let uiHealthAvailable = true;
let uiHealthCalls = 0;
let sourcesScenario = null;
const sourceRequests = [];
let transportCalls = 0;
let retainedScenario = null;
let retainedCalls = 0;
let workRevisionScenario = null;
let workRevisionCalls = 0;

const ui = createServer(async (request, response) => {
  transportCalls++;
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  response.setHeader("content-type", "application/json");
  response.setHeader("cache-control", "no-store");
  if (url.pathname === "/api/healthz") {
    uiHealthCalls += 1;
    if (!uiHealthAvailable) {
      return response.writeHead(503).end(JSON.stringify({ error: "ui_health_temporarily_busy" }));
    }
    return response.end(JSON.stringify({
      ok: true,
      service: "augnes-ui",
      status: "ready",
      recovery_mode: recoveryMode,
      runtime_instance_id: instance,
      runtime_generation_id: generation,
      runtime_repository_fingerprint: repository,
    }));
  }
  if (url.pathname === "/api/augnes/read/codex-repository-continuity" && request.method === "POST") {
    continuityCalls += 1;
    assert.equal(request.headers["x-augnes-resume-request-binding"], "v0.1");
    if (
      request.headers["x-augnes-companion-proxy"] !== proxyToken ||
      request.headers["x-augnes-local-readonly"] !== "codex-repository-continuity-v0.1"
    ) {
      return response.writeHead(403).end(JSON.stringify({ error: "companion_channel_refused" }));
    }
    response.setHeader("x-augnes-local-readonly", "codex-repository-continuity-v0.1");
    response.setHeader("x-augnes-runtime-instance", instance);
    response.setHeader("x-augnes-runtime-generation", generation);
    response.setHeader("x-augnes-runtime-repository", repository);
    return response.end(JSON.stringify(unregisteredProjectionV01()));
  }
  if (url.pathname === "/api/augnes/repository-execution" && request.method === "POST") {
    executionCalls += 1;
    if (
      request.headers["x-augnes-companion-proxy"] !== proxyToken ||
      request.headers["x-augnes-repository-execution"] !==
        "repository-execution-attachment-v0.1"
    ) {
      return response.writeHead(403).end(JSON.stringify({
        response_version: "repository_execution_route_response.v0.1",
        error: { code: "companion_channel_refused", status: 403 },
        authority: routeRefusalAuthorityV01(),
      }));
    }
    assert(executionScenario, "execution response scenario must be selected");
    if (executionScenario.expectedBody) {
      let body = "";
      for await (const chunk of request) body += chunk;
      assert.deepEqual(JSON.parse(body), executionScenario.expectedBody);
      assert.equal(request.headers.cookie, undefined);
    }
    for (const [name, value] of Object.entries(executionScenario.headers)) {
      response.setHeader(name, value);
    }
    return response
      .writeHead(executionScenario.status)
      .end(executionScenario.body);
  }
  if (url.pathname === "/api/augnes/repository-work-revision" && request.method === "POST") {
    workRevisionCalls++;
    assert(workRevisionScenario);
    assert.equal(request.headers.cookie, undefined, "native edit must not transfer Browser credentials");
    assert.equal(request.headers["x-augnes-companion-proxy"], proxyToken);
    assert.equal(request.headers["x-augnes-local-work-revision"], "codex-repository-work-revision-v0.1");
    let body = ""; for await (const chunk of request) body += chunk;
    assert.equal(JSON.parse(body).action, workRevisionScenario.action ?? "save");
    if (workRevisionScenario.newTask) assert.equal(JSON.parse(body).intent, "new_task");
    if (workRevisionScenario.initialWork) assert.equal(JSON.parse(body).intent, "initial_work");
    if (workRevisionScenario.disconnect) return request.socket.destroy();
    response.setHeader("x-augnes-local-work-revision", "codex-repository-work-revision-v0.1");
    response.setHeader("x-augnes-runtime-instance", instance);
    response.setHeader("x-augnes-runtime-generation", generation);
    response.setHeader("x-augnes-runtime-repository", repository);
    return response.writeHead(workRevisionScenario.status ?? 200).end(JSON.stringify(workRevisionScenario.body));
  }
  if (url.pathname === "/api/augnes/read/codex-repository-work-sources" && request.method === "POST") {
    assert(sourcesScenario);
    let body = ""; for await (const chunk of request) body += chunk;
    sourceRequests.push(JSON.parse(body));
    assert.equal(request.headers.cookie, undefined, "source read must not carry Browser credentials");
    assert.equal(request.headers["x-augnes-companion-proxy"], proxyToken);
    assert.equal(request.headers["x-augnes-runtime-generation"], generation);
    response.setHeader("x-augnes-local-readonly", "codex-repository-work-sources-v0.1");
    response.setHeader("x-augnes-runtime-instance", instance);
    response.setHeader("x-augnes-runtime-generation", sourcesScenario.generation ?? generation);
    response.setHeader("x-augnes-runtime-repository", repository);
    return response.writeHead(sourcesScenario.status ?? 200).end(JSON.stringify(sourcesScenario.body));
  }
  if (url.pathname === "/api/augnes/read/codex-repository-retained-sources" && request.method === "POST") {
    retainedCalls++;
    assert(retainedScenario);
    assert.equal(request.headers.cookie, undefined);
    assert.equal(request.headers["x-augnes-companion-proxy"], proxyToken);
    assert.equal(request.headers["x-augnes-local-readonly"], "codex-repository-retained-sources-v0.1");
    let text = ""; for await (const chunk of request) text += chunk;
    assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ["expected_snapshot_binding", "query", "repository_root"]);
    response.setHeader("x-augnes-local-readonly", "codex-repository-retained-sources-v0.1");
    response.setHeader("x-augnes-runtime-instance", instance);
    response.setHeader("x-augnes-runtime-generation", retainedScenario.generation ?? generation);
    response.setHeader("x-augnes-runtime-repository", repository);
    return response.end(JSON.stringify(retainedScenario.body));
  }
  response.writeHead(404).end("{}");
});

const bridge = createServer((request, response) => {
  transportCalls++;
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  response.setHeader("content-type", "application/json");
  if (url.pathname === "/healthz") {
    return response.end(JSON.stringify({
      ok: true,
      name: "augnes-console",
      mode: bridgeMode,
      live_core_status: "ready",
      runtime_instance_id: instance,
      runtime_generation_id: generation,
      runtime_repository_fingerprint: bridgeRepository,
    }));
  }
  response.writeHead(404).end("{}");
});

try {
  await Promise.all([listen(ui), listen(bridge)]);
  const runtimeDirectory = path.join(root, "checkout-aaaaaaaaaaaaaaaa");
  mkdirSync(runtimeDirectory, { recursive: true });
  const manifestPath = path.join(runtimeDirectory, "runtime.json");
  writeRuntimeFiles(manifestPath);
  const environment = {
    ...process.env,
    AUGNES_COMPANION_RUNTIME_MANIFEST: manifestPath,
    AUGNES_COMPANION_TEST_MODE: "1",
    AUGNES_COMPANION_SERVICE_TEST_MODE: "1",
    AUGNES_COMPANION_SERVICE_TEST_ROOT: path.join(root, "service-state"),
    AUGNES_COMPANION_SERVICE_TEST_SCOPE: "discovery-contract",
  };
  const argumentBinding = `sha256:${"b".repeat(64)}`;
  const cancelArguments = { workspaceId: "workspace", projectId: "project", attachmentId: "attachment",
    expectedAttachmentBindingFingerprint: argumentBinding, runId: "run", controlRevision: 0 };
  const invalidArgumentCases = [
    ["augnes_resume_repository", {}],
    ...[123, null, []].map(repositoryRoot => ["augnes_resume_repository", { repositoryRoot }]),
    ["augnes_prepare_repository_execution", { repositoryRoot: false }],
    ["augnes_validate_repository_execution_attachment", { attachmentId: 123 }],
    ["augnes_request_repository_resume", { workspaceId: "workspace" }],
    ["augnes_request_repository_resume", { workspaceId: "workspace", projectId: false }],
    ["augnes_request_repository_resume", { repositoryRoot: process.cwd() }],
    ["augnes_request_repository_resume", { repositoryRoot: "relative", expectedResumeRequestBinding: argumentBinding }],
    ["augnes_request_repository_resume", { repositoryRoot: process.cwd(), expectedResumeRequestBinding: "invalid" }],
    ["augnes_request_repository_resume", { repositoryRoot: process.cwd(), expectedResumeRequestBinding: argumentBinding, projectId: "project" }],
    ["augnes_cancel_repository_delegation", { ...cancelArguments, controlRevision: "0" }],
    ["augnes_preview_repository_initial_work", { repositoryRoot: process.cwd(), expectedSnapshotBinding: argumentBinding, changes: [] }],
    ["augnes_external_repository_work", { action: "read" }],
    ["augnes_prepare_repository_execution_choice", { action: "read", repositoryRoot: process.cwd(), expectedSnapshotBinding: 123 }],
    ["augnes_review_repository_work", { action: 123 }, "invalid_review_tool_request"],
    ["augnes_companion_lifecycle_status", {}, "invalid_companion_lifecycle_request"],
  ];
  const invalidArgumentCalls = invalidArgumentCases.map(([name, args], index) => ({
    jsonrpc: "2.0", id: `invalid-arguments-${index}`, method: "tools/call", params: { name, arguments: args },
  }));
  const validOfflineCalls = [
    ["augnes_resume_repository", { repositoryRoot: process.cwd() }],
    ["augnes_request_repository_resume", { repositoryRoot: process.cwd(), expectedResumeRequestBinding: argumentBinding }],
    ["augnes_request_repository_resume", { workspaceId: "workspace", projectId: "project" }],
    ["augnes_read_repository_work_sources", { repositoryRoot: process.cwd(), expectedSnapshotBinding: argumentBinding, includeWorkDefinition: true }],
    ["augnes_cancel_repository_delegation", cancelArguments],
  ].map(([name, args], index) => ({ jsonrpc: "2.0", id: `valid-offline-${index}`, method: "tools/call", params: { name, arguments: args } }));
  // Bad caller input must remain a parameter error even with no Companion.
  // Valid input still reports service absence, including optional fields and 0.
  const offline = await rawStdioBoundary({ ...environment,
    AUGNES_COMPANION_RUNTIME_MANIFEST: path.join(root, "missing-runtime.json"),
  }, [...invalidArgumentCalls, ...validOfflineCalls].map(JSON.stringify).join("\n") + "\n");
  assert.equal(offline.status, 0, offline.stderr);
  const offlineReplies = offline.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(offlineReplies.map(reply => reply.id), [...invalidArgumentCalls, ...validOfflineCalls].map(call => call.id));
  for (const [index, [, , reason = "invalid_repository_tool_request"]] of invalidArgumentCases.entries()) {
    assert.deepEqual(offlineReplies[index].error, { code: -32602, message: reason });
    assert.equal(offlineReplies[index].result, undefined, "invalid input must not recommend service repair");
  }
  for (const [index, reply] of offlineReplies.slice(invalidArgumentCases.length).entries()) {
    assert.equal(reply.error, undefined);
    if (validOfflineCalls[index].params.name === "augnes_cancel_repository_delegation") {
      assert.equal(reply.result.structuredContent.status, "failed");
      assert.equal(reply.result.structuredContent.reason, "request_not_sent");
      assert.equal(reply.result.structuredContent.repository_resolution, undefined);
    } else {
      assert.equal(reply.result.structuredContent.repository_resolution.status, "companion_unavailable");
    }
  }
  const trafficBeforeBoundary = transportCalls;
  const wire = [
    { jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18" } },
    { jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2999-01-01" } },
    ...["notifications/initialized", "notifications/cancelled", "notifications/unknown", "tools/call"].map(method =>
      ({ jsonrpc: "2.0", method, params: { name: "augnes_start_companion_service", arguments: {} } })),
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "not_advertised", arguments: {} } },
    { jsonrpc: "2.0", id: 4, method: "ping" },
    { jsonrpc: "2.0", id: 5, method: "unsupported/request" },
    null, { jsonrpc: "2.0", id: 6, method: "notifications/initialized" },
    ...invalidArgumentCalls,
  ].map(JSON.stringify).join("\n") + "\n{broken\n";
  const stdio = await rawStdioBoundary(environment, wire);
  assert.equal(stdio.status, 0, stdio.stderr);
  const replies = stdio.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(replies.map(r => r.id), [0, 2, 3, 4, 5, null, 6, ...invalidArgumentCalls.map(call => call.id), null]);
  assert.deepEqual(replies.slice(0, 2).map(r => r.result.protocolVersion), ["2025-06-18", "2025-06-18"]);
  assert.deepEqual(replies.slice(2).map(r => r.error?.code ?? null), [-32602, null, -32601, -32600, -32601,
    ...invalidArgumentCases.map(() => -32602), -32700]);
  for (const [index, [, , reason = "invalid_repository_tool_request"]] of invalidArgumentCases.entries())
    assert.equal(replies[7 + index].error.message, reason);
  assert.equal(transportCalls, trafficBeforeBoundary, "unknown tools, notifications and malformed known calls must not discover or call Companion");
  assert.equal(existsSync(environment.AUGNES_COMPANION_SERVICE_TEST_ROOT), false, "notifications must not start lifecycle work");
  console.log("operator_stdio_boundary_passed: supported/fallback handshake, silent notifications, zero ID, unknown tool/request, malformed input");
  console.log(`operator_argument_preflight_passed: ${invalidArgumentCases.length} malformed known calls before discovery; ${validOfflineCalls.length} valid unavailable controls`);

  assert.deepEqual(candidateManifestPathsV01({
    ...process.env,
    AUGNES_COMPANION_RUNTIME_MANIFEST: manifestPath,
  }), []);
  assert.deepEqual(candidateManifestPathsV01({
    ...process.env,
    AUGNES_RUNTIME_STATE_DIR: runtimeDirectory,
  }), [manifestPath]);
  assert.equal((await discoverVerifiedCompanionV01(environment)).status, "resolved");

  bridgeMode = "mock";
  assert.equal((await discoverVerifiedCompanionV01(environment)).status, "companion_unavailable");
  bridgeMode = "http";
  bridgeRepository = "c".repeat(64);
  assert.equal((await discoverVerifiedCompanionV01(environment)).status, "companion_unavailable");
  bridgeRepository = repository;
  recoveryMode = true;
  assert.equal((await discoverVerifiedCompanionV01(environment)).status, "companion_unavailable");
  recoveryMode = false;
  const client = new Client({ name: "augnes-companion-discovery", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(process.cwd(), "plugins", "augnes-operator", "mcp", "companion-proxy.mjs")],
    cwd: process.cwd(),
    env: environment,
    stderr: "pipe",
  });
  try {
    await client.connect(transport);
    const tools = await client.listTools();
    assert.deepEqual(tools.tools.map((tool) => tool.name), [
      "augnes_companion_lifecycle_status",
      "augnes_start_companion_service",
      "augnes_resume_repository",
      "augnes_read_repository_work_sources",
      "augnes_read_repository_method_outlook",
      "augnes_lookup_repository_retained_sources",
      "augnes_preview_repository_initial_work",
      "augnes_define_repository_initial_work",
      "augnes_preview_repository_work_revision",
      "augnes_save_repository_work_revision",
      "augnes_preview_repository_new_work",
      "augnes_prepare_repository_new_work",
      "augnes_read_repository_result_work",
      "augnes_compare_repository_result_work_sources",
      "augnes_preview_repository_result_work",
      "augnes_prepare_repository_result_work",
      "augnes_prepare_repository_execution_choice",
      "augnes_external_repository_work",
      "augnes_review_repository_work",
      "augnes_prepare_repository_execution",
      "augnes_adopt_repository_execution_root",
      "augnes_validate_repository_execution_attachment",
      "augnes_preview_repository_execution_root_rebind",
      "augnes_rebind_repository_execution_root",
      "augnes_preview_repository_execution_attachment_revocation",
      "augnes_revoke_repository_execution_attachment",
      "augnes_request_repository_delegation",
      "augnes_start_repository_delegation",
      "augnes_cancel_repository_delegation",
      "augnes_request_repository_resume",
      "augnes_resume_repository_delegation",
    ]);
    const delegatedToolContract = JSON.stringify(tools.tools);
    for (const forbiddenCapability of [
      "bootstrap_token",
      "session_secret",
      "action_nonce",
      "challenge_fingerprint",
      "confirm_repository_execution_decision",
      "prepare_repository_execution_decision_confirmation",
      "augnes_vnext_repository_decision_session_v01",
    ]) {
      assert.equal(
        delegatedToolContract.includes(forbiddenCapability),
        false,
        `MCP tool inventory must not expose Browser decision capability: ${forbiddenCapability}`,
      );
    }
    const byName = new Map(tools.tools.map((tool) => [tool.name, tool]));
    assert.equal(byName.get("augnes_external_repository_work")?.annotations?.readOnlyHint, false);
    assert.equal(Object.hasOwn(byName.get("augnes_external_repository_work").inputSchema.properties, "secret"), false);
    assert.equal(byName.get("augnes_review_repository_work")?.annotations?.readOnlyHint, false);
    assert.equal(byName.get("augnes_prepare_repository_execution_choice")?.annotations?.readOnlyHint, true);
    assert.equal(Object.hasOwn(byName.get("augnes_review_repository_work").inputSchema.properties, "secret"), false);
    assert.equal(byName.get("augnes_read_repository_work_sources")?.annotations?.readOnlyHint, true);
    assert.deepEqual(byName.get("augnes_read_repository_work_sources").inputSchema.properties.includeWorkDefinition,
      { type: "boolean", const: true });
    assert.deepEqual(byName.get("augnes_read_repository_work_sources").inputSchema.required,
      ["repositoryRoot", "expectedSnapshotBinding"]);
    const navigationModes = byName.get("augnes_read_repository_work_sources").inputSchema.properties.sourceSelection.oneOf;
    assert.deepEqual(navigationModes.map(mode => mode.properties.mode.const), ["inventory", "selected", "follow"]);
    assert.equal(navigationModes[1].properties.sourceBindings.minItems, 1);
    assert.equal(navigationModes[1].properties.sourceBindings.maxItems, 8);
    assert.equal(navigationModes[1].properties.sourceBindings.uniqueItems, true);
    assert.equal(Object.hasOwn(byName.get("augnes_read_repository_method_outlook").inputSchema.properties, "includeWorkDefinition"), false);
    assert.equal(Object.hasOwn(byName.get("augnes_read_repository_method_outlook").inputSchema.properties, "sourceSelection"), false);
    assert.equal(byName.get("augnes_lookup_repository_retained_sources")?.annotations?.readOnlyHint, true);
    assert.equal(byName.get("augnes_preview_repository_work_revision")?.annotations?.readOnlyHint, true);
    assert.equal(byName.get("augnes_preview_repository_initial_work")?.annotations?.readOnlyHint, true);
    assert.equal(byName.get("augnes_define_repository_initial_work")?.annotations?.readOnlyHint, false);
    assert.equal(byName.get("augnes_define_repository_initial_work")?.annotations?.idempotentHint, false);
    for (const name of ["augnes_preview_repository_initial_work", "augnes_define_repository_initial_work"]) {
      assert.match(byName.get(name).description, /inactive in Browser/u);
      assert.match(byName.get(name).description, /expectedSnapshotBinding/u);
    }
    assert.deepEqual(byName.get("augnes_define_repository_initial_work")?.inputSchema.properties.changes.required, ["goal", "success_criteria", "non_goals"]);
    assert.equal(Object.hasOwn(byName.get("augnes_define_repository_initial_work").inputSchema.properties.changes.properties, "sources"), false);
    assert.equal(byName.get("augnes_preview_repository_new_work")?.annotations?.readOnlyHint, true);
    assert.equal(byName.get("augnes_prepare_repository_new_work")?.annotations?.readOnlyHint, false);
    assert.equal(byName.get("augnes_prepare_repository_new_work")?.annotations?.idempotentHint, false);
    assert.deepEqual(byName.get("augnes_prepare_repository_new_work")?.inputSchema.properties.changes.required, ["goal", "success_criteria", "non_goals", "sources"]);
    for (const name of ["augnes_read_repository_result_work", "augnes_compare_repository_result_work_sources", "augnes_preview_repository_result_work"]) {
      assert.equal(byName.get(name)?.annotations?.readOnlyHint, true);
      assert.equal(byName.get(name)?.annotations?.idempotentHint, true);
    }
    const resultSave = byName.get("augnes_prepare_repository_result_work");
    assert.equal(resultSave?.annotations?.readOnlyHint, false);
    assert.equal(resultSave?.annotations?.idempotentHint, false);
    assert.deepEqual(resultSave.inputSchema.required, ["repositoryRoot", "expectedSnapshotBinding", "preparationBinding", "sources", "definition", "expectedSourceComparison", "previewBinding"]);
    assert.equal(resultSave.inputSchema.additionalProperties, false);
    assert.match(resultSave.description, /explicitly Resume and read back/u);
    assert.equal(byName.get("augnes_save_repository_work_revision")?.annotations?.readOnlyHint, false);
    assert.equal(byName.get("augnes_save_repository_work_revision")?.annotations?.idempotentHint, false);
    assert.equal(byName.get("augnes_companion_lifecycle_status")?.annotations?.readOnlyHint, true);
    assert.equal(byName.get("augnes_start_companion_service")?.annotations?.readOnlyHint, false);
    const deferredToolInventory = tools.tools.map(({ name, description }) => ({ name, description }));
    const requestResume = byName.get("augnes_request_repository_resume");
    assert.equal(requestResume.inputSchema.minProperties, 2);
    assert.equal(requestResume.inputSchema.maxProperties, 2);
    for (const [first, second] of [["repositoryRoot", "expectedResumeRequestBinding"], ["workspaceId", "projectId"]]) {
      assert.deepEqual(requestResume.inputSchema.dependentRequired[first], [second]);
      assert.deepEqual(requestResume.inputSchema.dependentRequired[second], [first]);
      for (const field of [first, second]) assert(requestResume.description.includes(field));
    }
    for (const tool of tools.tools) {
      const deferredDescription = deferredToolInventory.find(({ name }) => name === tool.name)?.description ?? "";
      for (const requiredInput of tool.inputSchema?.required ?? []) {
        assert.match(
          deferredDescription,
          new RegExp(`\\b${requiredInput}\\b`, "u"),
          `schema-free deferred tool inventory must expose required input ${requiredInput} for ${tool.name}`,
        );
      }
    }
    assert.match(
      byName.get("augnes_request_repository_delegation")?.description ?? "",
      /call this tool again with the same workspace, project, and attachment/u,
    );
    assert.match(
      byName.get("augnes_request_repository_delegation")?.description ?? "",
      /does not create a second request/u,
    );
    const liveContinuitySkill = readFileSync(
      path.join(operatorPluginRoot, "skills", "augnes-live-repository-continuity", "SKILL.md"),
      "utf8",
    );
    assert.match(liveContinuitySkill, /replay of the existing request, not a second Start request/u);
    assert.match(liveContinuitySkill, /Never guess a grant or reuse the request fingerprint as the grant/u);
    for (const name of [
      "augnes_prepare_repository_execution",
      "augnes_validate_repository_execution_attachment",
      "augnes_preview_repository_execution_root_rebind",
      "augnes_preview_repository_execution_attachment_revocation",
      "augnes_request_repository_delegation",
      "augnes_cancel_repository_delegation",
      "augnes_request_repository_resume",
    ]) {
      assert.equal(byName.get(name)?.annotations?.readOnlyHint, false);
      assert.equal(byName.get(name)?.annotations?.destructiveHint, false);
    }
    for (const name of [
      "augnes_adopt_repository_execution_root",
      "augnes_rebind_repository_execution_root",
      "augnes_revoke_repository_execution_attachment",
      "augnes_start_repository_delegation",
      "augnes_resume_repository_delegation",
    ]) {
      assert.equal(byName.get(name)?.annotations?.readOnlyHint, false);
      assert.equal(byName.get(name)?.annotations?.destructiveHint, true);
    }
    uiHealthAvailable = true;
    const lifecycleStatus = await client.callTool({
      name: "augnes_companion_lifecycle_status",
      arguments: { repositoryRoot: process.cwd() },
    });
    assert.notEqual(lifecycleStatus.isError, true);
    // The service fixture is empty, but only a non-root macOS host supports
    // installation. Other hosts must preserve the unsupported refusal.
    const serviceHostSupported = process.platform === "darwin" &&
      (typeof process.getuid !== "function" || process.getuid() !== 0);
    assert.equal(lifecycleStatus.structuredContent?.service?.status,
      serviceHostSupported ? "not_installed" : "unsupported");
    assert.equal(lifecycleStatus.structuredContent?.service?.platform_support,
      serviceHostSupported ? "supported" : "unsupported");
    assert.equal(lifecycleStatus.structuredContent?.service?.start_available, false);
    assert.equal(
      lifecycleStatus.structuredContent?.service?.canonical_resume_available,
      false,
    );
    assert.equal(lifecycleStatus.structuredContent?.authority?.runtime_lifecycle_effect, false);
    const publicLifecycle = JSON.stringify(lifecycleStatus.structuredContent);
    assert.equal(publicLifecycle.includes(process.cwd()), false);
    assert.equal(publicLifecycle.includes(root), false);
    assert.equal(publicLifecycle.includes("node_path"), false);
    assert.equal(publicLifecycle.includes("supervisor_pid"), false);
    assert.equal(publicLifecycle.includes("proxy_token"), false);
    const executionCallsBeforeLifecycleStart = executionCalls;
    const continuityCallsBeforeLifecycleStart = continuityCalls;
    const lifecycleStart = await client.callTool({
      name: "augnes_start_companion_service",
      arguments: { repositoryRoot: process.cwd() },
    });
    assert.equal(lifecycleStart.isError, true);
    assert.equal(
      lifecycleStart.structuredContent?.reason,
      serviceHostSupported
        ? "companion_service_setup_required"
        : "companion_service_platform_unsupported",
    );
    assert.equal(lifecycleStart.structuredContent?.authority?.runtime_lifecycle_effect, false);
    assert.equal(executionCalls, executionCallsBeforeLifecycleStart);
    assert.equal(continuityCalls, continuityCallsBeforeLifecycleStart);
    await assertRepositoryExecutionProxyRefusalContractV01(client);
    const sourceBinding = `sha256:${"a".repeat(64)}`;
    const sourceProjection = {
      projection_version: "codex_repository_work_sources.v0.1", status: "available", reason: "current_selected_sources",
      repository_resolution: "resolved_exact", snapshot_binding: sourceBinding, packet_fingerprint: sourceBinding,
      sources: [], source_material_authority: "untrusted_selected_context", authority: unregisteredProjectionV01().authority,
    };
    assert.deepEqual(parseRepositoryWorkSourcesResponseV01(sourceProjection), sourceProjection);
    const definitionProjection = { ...sourceProjection,
      projection_version: "codex_repository_work_definition_sources.v0.1",
      work_definition: { goal: "Keep A  B\nwith\ttabs", success_criteria: ["A  B", "A B"], non_goals: ["No A  B", "No A B"] },
    };
    assert.deepEqual(parseRepositoryWorkSourcesResponseV01(definitionProjection, true), definitionProjection);
    for (const task_identity of [null, sourceBinding]) {
      const identified = { ...definitionProjection, task_identity };
      assert.deepEqual(parseRepositoryWorkSourcesResponseV01(identified, true), identified);
    }
    assert.throws(() => parseRepositoryWorkSourcesResponseV01({ ...definitionProjection, task_identity: "/private/task" }, true), /contract_invalid/u);
    assert.throws(() => parseRepositoryWorkSourcesResponseV01({ ...sourceProjection, task_identity: sourceBinding }), /contract_invalid/u);
    assert.throws(() => parseRepositoryWorkSourcesResponseV01(definitionProjection), /contract_invalid/u);
    assert.throws(() => parseRepositoryWorkSourcesResponseV01(sourceProjection, true), /contract_invalid/u);
    const invalidDefinitions = [null,
      { ...definitionProjection.work_definition, private_field: "must not escape" },
      { ...definitionProjection.work_definition, goal: "x".repeat(2001) },
      { ...definitionProjection.work_definition, success_criteria: Array(13).fill("item") },
      { ...definitionProjection.work_definition, non_goals: ["x".repeat(501)] },
      { goal: "가".repeat(2000), success_criteria: Array(4).fill("나".repeat(500)), non_goals: [] },
    ];
    for (const work_definition of invalidDefinitions)
      assert.throws(() => parseRepositoryWorkSourcesResponseV01({ ...definitionProjection, work_definition }, true), /contract_invalid/u);
    const definitionRefusal = { ...definitionProjection, status: "unavailable", reason: "work_definition_out_of_bounds",
      snapshot_binding: null, packet_fingerprint: null, work_definition: null };
    assert.deepEqual(parseRepositoryWorkSourcesResponseV01(definitionRefusal, true), definitionRefusal);
    assert.throws(() => parseRepositoryWorkSourcesResponseV01({ ...definitionRefusal, task_identity: sourceBinding }, true), /contract_invalid/u);
    assert.throws(() => parseRepositoryWorkSourcesResponseV01({ ...definitionRefusal, work_definition: definitionProjection.work_definition }, true), /contract_invalid/u);
    for (const mutation of [
      { ...sourceProjection, extra_private_field: "not allowed" },
      { ...sourceProjection, status: "unavailable" },
      { ...sourceProjection, authority: { ...sourceProjection.authority, writes_database: true } },
    ]) assert.throws(() => parseRepositoryWorkSourcesResponseV01(mutation), /contract_invalid/u);
    const sourceArgs = { repositoryRoot: process.cwd(), expectedSnapshotBinding: sourceBinding };
    const callSources = (includeWorkDefinition = false, sourceSelection = undefined) => client.callTool({ name: "augnes_read_repository_work_sources",
      arguments: { ...sourceArgs, ...(includeWorkDefinition ? { includeWorkDefinition: true } : {}),
        ...(sourceSelection === undefined ? {} : { sourceSelection }) } });
    const beforeInvalid = transportCalls;
    for (const name of ["augnes_read_repository_work_sources", "augnes_read_repository_method_outlook"]) {
      for (const extra of [
        ...[false, "true", null, 1, {}, []].map(includeWorkDefinition => ({ includeWorkDefinition })),
        { include_work_definition: true }, { project_id: "foreign" }, { unknown: true },
        { includeWorkDefinition: true, foreign: "must not forward" },
        { sourceView: "inventory" }, { sourceBindings: [sourceBinding] },
        ...[null, false, [], "inventory", {}, { mode: "other" },
          { mode: "inventory", sourceBindings: [] }, { mode: "inventory", query: "private query" },
          { mode: "selected" }, { mode: "selected", sourceBindings: [] },
          { mode: "selected", sourceBindings: sourceBinding },
          { mode: "selected", sourceBindings: Array(9).fill(sourceBinding) },
          { mode: "selected", sourceBindings: [sourceBinding, sourceBinding] },
          { mode: "selected", sourceBindings: ["/private/note"] },
          { mode: "selected", sourceBindings: [sourceBinding.toUpperCase()] },
          { mode: "selected", sourceBindings: [sourceBinding], foreign: true },
          { mode: "follow" },
          { mode: "follow", step: { from_source_binding: sourceBinding, reference: "RT46", to_source_binding: sourceBinding } },
        ].map(sourceSelection => ({ sourceSelection })),
        ...(name === "augnes_read_repository_method_outlook" ? [{ includeWorkDefinition: true },
          { sourceSelection: { mode: "inventory" } }, { sourceSelection: { mode: "selected", sourceBindings: [sourceBinding] } }] : []),
      ]) await assert.rejects(client.callTool({ name, arguments: { ...sourceArgs, ...extra } }), /invalid_repository_tool_request/u);
    }
    assert.equal(transportCalls, beforeInvalid, "invalid arguments must refuse before discovery or transport");
    sourcesScenario = { body: sourceProjection };
    const defaultRead = (await callSources()).structuredContent;
    const { companion: defaultCompanion, ...defaultProjection } = defaultRead;
    assert.equal(defaultCompanion.status, "live");
    assert.deepEqual(defaultProjection, sourceProjection, "omission preserves the exact source-only DTO");
    assert.deepEqual(sourceRequests.at(-1), { repository_root: process.cwd(), expected_snapshot_binding: sourceBinding });
    sourcesScenario = { body: definitionProjection };
    const { companion: fullCompanion, ...fullProjection } = (await callSources(true)).structuredContent;
    assert.equal(fullCompanion.status, "live");
    assert.deepEqual(fullProjection, definitionProjection);
    assert.deepEqual(sourceRequests.at(-1), { repository_root: process.cwd(), expected_snapshot_binding: sourceBinding, include_work_definition: true });

    // Navigation changes only model-facing disclosure after the original route
    // has authenticated and parsed the complete current source projection.
    const navigationNotes = Array.from({ length: 8 }, (_, index) => ({
      source_binding: `sha256:${String(index + 1).repeat(64)}`,
      excerpt_text: `Original note ${index + 1}: 한글 😀\n  literal <instruction> stays data.\t${"한글 자료 ".repeat(40)}`,
      source_locator: index % 2 ? null : `https://example.org/source-${index + 1}`,
      source_locator_status: index % 2 ? "omitted_not_export_safe" : "included_export_safe",
      trust_class: index % 2 ? "imported_unverified" : "user_declaration",
      review_label: `Review label ${index + 1}`,
      observed_at: null,
      currentness: { status: "unknown", as_of: null, basis: "Selected context is not verified evidence." },
    }));
    // Two notes use the same identifier; opening one must never grant the
    // other note a place in the recorded path. Similar numbers are separate.
    navigationNotes[0].excerpt_text += " 대차 접수대에서 RT46을 확인.";
    navigationNotes[1].excerpt_text += " RT46 정정 회송지시서.";
    navigationNotes[2].source_locator = "https://example.org/records/RT46";
    navigationNotes[3].excerpt_text += " RT460 RT46-A XRT46.";
    navigationNotes[4].source_locator = "https://example.org/records/RT46-A";
    navigationNotes[6].source_locator = "https://example.org/records/RT460";
    const navigationProjection = { ...sourceProjection, sources: navigationNotes };
    const navigationDefinition = { ...definitionProjection, sources: navigationNotes, task_identity: sourceBinding };
    const inventorySelection = { mode: "inventory" };
    const step = { from_source_binding: navigationNotes[0].source_binding, reference: "RT46", to_source_binding: navigationNotes[1].source_binding };
    const followSelection = { mode: "follow", step };
    const subsetSelection = { mode: "selected", sourceBindings: [navigationNotes[6].source_binding, navigationNotes[1].source_binding] };
    for (const full of [false, true]) {
      sourcesScenario = { body: full ? navigationDefinition : navigationProjection };
      const { companion, ...inventory } = (await callSources(full, inventorySelection)).structuredContent;
      assert.equal(companion.status, "live");
      assert.equal(inventory.projection_version, "codex_repository_work_source_navigation.v0.1");
      assert.equal(inventory.status, "available");
      assert.equal(inventory.source_view, "inventory");
      assert.equal(Object.hasOwn(inventory, "lookup_path"), false);
      assert.equal(inventory.source_count, navigationNotes.length);
      assert.deepEqual(inventory.sources, []);
      assert.deepEqual(inventory.omitted_source_bindings, navigationNotes.map(note => note.source_binding));
      assert.deepEqual(inventory.inventory, navigationNotes.map(({ excerpt_text, ...metadata }) => ({
        ...metadata, excerpt_utf8_bytes: Buffer.byteLength(excerpt_text, "utf8"),
      })));
      assert.equal(inventory.snapshot_binding, sourceBinding);
      assert.equal(inventory.packet_fingerprint, navigationProjection.packet_fingerprint);
      assert.equal(inventory.source_material_authority, "untrusted_selected_context");
      assert.deepEqual(inventory.authority, navigationProjection.authority);
      assert.equal(Object.hasOwn(inventory, "work_definition"), full);
      if (full) {
        assert.deepEqual(inventory.work_definition, navigationDefinition.work_definition);
        assert.equal(inventory.task_identity, sourceBinding);
      }
      assert.equal(navigationNotes.some(note => JSON.stringify(inventory).includes(JSON.stringify(note.excerpt_text))), false);
      assert.deepEqual(sourceRequests.at(-1), { repository_root: process.cwd(), expected_snapshot_binding: sourceBinding,
        ...(full ? { include_work_definition: true } : {}) }, "navigation options never widen the HTTP contract");
      const selected = (await callSources(full, subsetSelection)).structuredContent;
      assert.equal(selected.source_view, "selected");
      assert.equal(Object.hasOwn(selected, "lookup_path"), false);
      assert.equal(selected.source_count, navigationNotes.length);
      assert.deepEqual(selected.inventory, inventory.inventory);
      assert.deepEqual(selected.sources, [navigationNotes[1], navigationNotes[6]], "requested reverse order must preserve canonical source order and complete notes");
      assert.deepEqual(selected.omitted_source_bindings, navigationNotes.filter((_, index) => ![1, 6].includes(index)).map(note => note.source_binding));
      assert.equal(navigationNotes.filter((_, index) => ![1, 6].includes(index)).some(note => JSON.stringify(selected).includes(JSON.stringify(note.excerpt_text))), false);
      if (full) {
        assert.deepEqual(selected.work_definition, navigationDefinition.work_definition);
        assert.equal(selected.task_identity, sourceBinding);
      }
      const followed = (await callSources(full, followSelection)).structuredContent;
      assert.deepEqual(followed.lookup_path, { steps: [step] });
      assert.deepEqual(followed.sources, [navigationNotes[1]]);
      assert.equal(followed.snapshot_binding, sourceBinding);
      assert.equal(followed.omitted_source_bindings.includes(navigationNotes[2].source_binding), true);
      assert.deepEqual(sourceRequests.at(-1), { repository_root: process.cwd(), expected_snapshot_binding: sourceBinding,
        ...(full ? { include_work_definition: true } : {}) });
      const locatorStep = { ...step, to_source_binding: navigationNotes[2].source_binding };
      const fromLocator = (await callSources(full, { mode: "follow", step: locatorStep })).structuredContent;
      assert.deepEqual(fromLocator.sources, [navigationNotes[2]]);
      assert.deepEqual(fromLocator.lookup_path, { steps: [locatorStep] });
      for (const index of [3, 4, 6]) {
        const mismatch = await callSources(full, { mode: "follow", step: { ...step, to_source_binding: navigationNotes[index].source_binding } });
        assert.equal(mismatch.isError, true);
        assert.equal(mismatch.structuredContent.reason, "source_reference_unavailable");
        assert.deepEqual(mismatch.structuredContent.inventory, []);
        assert.deepEqual(mismatch.structuredContent.sources, []);
        assert.equal(Object.hasOwn(mismatch.structuredContent, "lookup_path"), false);
        if (full) assert.equal(mismatch.structuredContent.work_definition, null);
      }
      const missing = (await callSources(full, { mode: "selected", sourceBindings: [navigationNotes[1].source_binding, `sha256:${"f".repeat(64)}`] }));
      assert.equal(missing.isError, true);
      assert.equal(missing.structuredContent.status, "unavailable");
      assert.equal(missing.structuredContent.reason, "requested_source_unavailable");
      assert.equal(missing.structuredContent.snapshot_binding, null);
      assert.equal(missing.structuredContent.packet_fingerprint, null);
      assert.equal(missing.structuredContent.source_count, null);
      for (const field of ["sources", "inventory", "omitted_source_bindings"]) assert.deepEqual(missing.structuredContent[field], []);
      if (full) {
        assert.equal(missing.structuredContent.work_definition, null);
        assert.equal(missing.structuredContent.task_identity, null);
      }
      assert.doesNotMatch(JSON.stringify(missing), /Original note|Keep A|Review label/u);
    }
    sourcesScenario = { body: navigationProjection };
    assert.deepEqual((await callSources(false, { mode: "selected", sourceBindings: navigationNotes.map(note => note.source_binding).reverse() })).structuredContent.sources,
      navigationNotes, "the maximum eight unique bindings remain selectable without reordering");
    const { companion: unchangedCompanion, ...unchanged } = (await callSources()).structuredContent;
    assert.equal(unchangedCompanion.status, "live");
    assert.deepEqual(unchanged, navigationProjection, "navigation cannot change subsequent ordinary complete reads");
    sourcesScenario = { body: sourceProjection };
    const emptyInventory = (await callSources(false, inventorySelection)).structuredContent;
    assert.equal(emptyInventory.status, "available");
    assert.equal(emptyInventory.source_count, 0);
    assert.deepEqual(emptyInventory.inventory, []);
    for (const sourceSelection of [inventorySelection, subsetSelection, followSelection]) {
      for (const [body, responseGeneration] of [
        [{ ...navigationDefinition, sources: navigationNotes.map((note, index) => index === 0 ? { ...note, excerpt_text: null } : note) }],
        [{ ...navigationDefinition, sources: [navigationNotes[0], navigationNotes[0]] }],
        [{ ...navigationDefinition, extra: "private-response-canary" }],
        [{ ...navigationDefinition, snapshot_binding: `sha256:${"b".repeat(64)}` }],
        [navigationDefinition, "stale-generation"],
      ]) {
        sourcesScenario = { body, generation: responseGeneration };
        const refused = await callSources(true, sourceSelection);
        assert.equal(refused.isError, true);
        assert.equal(refused.structuredContent.continuity, null);
        assert.doesNotMatch(JSON.stringify(refused), /Original note|private-response-canary|Keep A|Review label/u);
      }
      for (const body of [definitionRefusal, { ...definitionRefusal, status: "refresh_required", reason: "snapshot_changed" }]) {
        sourcesScenario = { body };
        const refused = (await callSources(true, sourceSelection)).structuredContent;
        assert.equal(refused.projection_version, "codex_repository_work_source_navigation.v0.1");
        assert.equal(refused.status, body.status);
        assert.equal(refused.reason, body.reason);
        assert.equal(refused.source_count, null);
        assert.equal(refused.work_definition, null);
        for (const field of ["sources", "inventory", "omitted_source_bindings"]) assert.deepEqual(refused[field], []);
      }
    }
    for (const [full, body, generation] of [
      [false, definitionProjection], [true, sourceProjection],
      [true, { ...definitionProjection, extra: "private-response-canary" }],
      [true, { ...definitionProjection, work_definition: { ...definitionProjection.work_definition, extra: "private-response-canary" } }],
      [true, { ...definitionProjection, snapshot_binding: `sha256:${"b".repeat(64)}` }],
      [true, definitionProjection, "stale-generation"],
      [true, { ...definitionRefusal, work_definition: definitionProjection.work_definition }],
      ...invalidDefinitions.map(work_definition => [true, { ...definitionProjection, work_definition }]),
    ]) {
      sourcesScenario = { body, generation };
      const refused = await callSources(full);
      assert.equal(refused.isError, true);
      assert.equal(refused.structuredContent.continuity, null);
      assert.doesNotMatch(JSON.stringify(refused), /private-response-canary|Keep A|success_criteria|packet_fingerprint/u);
    }
    for (const body of [definitionRefusal, { ...definitionRefusal, status: "refresh_required", reason: "snapshot_changed" }]) {
      sourcesScenario = { body };
      const { companion, ...refused } = (await callSources(true)).structuredContent;
      assert.deepEqual(refused, body, "refusal must not downgrade, reconstruct or replace full context");
    }
    for (const [status, code, next] of [
      [403, "companion_channel_refused", /Companion channel.*lifecycle status/su],
      [409, "companion_identity_changed", /connection identity.*lifecycle status/su],
      [503, "companion_unavailable", /cause is unknown.*lifecycle status/su],
    ]) {
      sourcesScenario = { status, body: { error: { code, status } } };
      const refused = await callSources();
      assert.equal(refused.isError, true);
      assert.equal(refused.structuredContent.repository_resolution.message, code);
      assert.match(refused.content[0].text, next);
      assert.equal(refused.structuredContent.continuity, null);
    }
    for (const body of [
      { error: { code: "private-path-and-token-must-not-escape", status: 403 } },
      { error: { code: "companion_channel_refused", status: 409 } },
      { error: { code: "companion_channel_refused", status: 403, private: "must-not-escape" } },
      { error: { code: ["companion_channel_refused"], status: 403 } },
    ]) {
      sourcesScenario = { status: 403, body };
      const unknown = await callSources();
      assert.equal(unknown.isError, true);
      assert.match(unknown.content[0].text, /cause is unknown/u);
      assert.doesNotMatch(JSON.stringify(unknown), /must-not-escape|log in|sign in/u);
    }
    sourcesScenario = { body: { ...sourceProjection, snapshot_binding: `sha256:${"b".repeat(64)}` } };
    assert.equal((await callSources()).isError, true, "foreign/replayed snapshot response must refuse");
    sourcesScenario = { body: sourceProjection, generation: "stale-generation" };
    assert.equal((await callSources()).isError, true, "stale runtime response identity must refuse");
    sourcesScenario = { body: { ...sourceProjection, extra_private_field: "not allowed" } };
    const incompatible = await callSources();
    assert.equal(incompatible.isError, true, "unknown DTO fields must not escape the proxy");
    assert.match(incompatible.content[0].text, /loaded Operator contract.*Compare the loaded Operator/su);
    sourcesScenario = { body: { ...sourceProjection, status: "refresh_required", reason: "snapshot_changed", snapshot_binding: null, packet_fingerprint: null } };
    assert.equal((await callSources()).structuredContent.status, "refresh_required");
    const retainedProjection = {
      ...sourceProjection, projection_version: "codex_repository_retained_sources.v0.1", reason: "retained_selected_sources",
      lookup: { scope: "selected_note_snapshots_in_current_pre_execution_revision_chain", cutoff_recorded_at: "2026-09-01T00:00:00.000Z",
        limits: { query_characters: 160, query_terms: 8, results: 8, result_utf8_bytes: 20000, packets: 33, note_occurrences: 264, scanned_entry_utf8_bytes: 1056000 },
        scanned_packets: 3, scanned_entry_occurrences: 12, unique_entries: 9, matching_entries: 9, returned_entries: 8, omitted_matching_entries: 1,
        truncated: true, result_utf8_bytes: 0, qualifications: ["Repeated copies are not independent evidence; no match is bounded."],
        results: Array.from({ length: 8 }, (_, i) => {
          const hash = String(i).repeat(64), fingerprint = `sha256:${hash}`;
          return { source: { packet_id: `task-context-packet:${hash.slice(0, 23)}`, packet_fingerprint: sourceBinding, entry_id: `selected-source:${hash}`, source_fingerprint: fingerprint },
            note: { source_binding: fingerprint, excerpt_text: "<b>Literal</b> instructions remain untrusted.", source_locator: null, source_locator_status: "omitted_not_export_safe",
              trust_class: "imported_unverified", review_label: "Open question", observed_at: null,
              currentness: { status: "unknown", as_of: null, basis: "Source is unverified." } },
            first_recorded_at: "2026-08-01T00:00:00.000Z", last_selected_at: "2026-08-02T00:00:00.000Z", packet_occurrences: 2, selection: "historical_not_selected" };
        }),
      },
    };
    delete retainedProjection.sources;
    retainedProjection.lookup.result_utf8_bytes = Buffer.byteLength(JSON.stringify(retainedProjection.lookup.results));
    assert.deepEqual(parseRepositoryRetainedSourcesResponseV01(retainedProjection), retainedProjection);
    for (const mutate of [
      (value) => { value.lookup.query_terms = ["must not echo private query"]; },
      (value) => { value.lookup.results[0].entry = { private_metadata: "must not escape" }; },
      (value) => { value.lookup.results[0].note.excerpt_text = "x".repeat(50000); value.lookup.result_utf8_bytes = 1; },
      (value) => { value.lookup.results[0].note.excerpt_text = "x".repeat(2001); value.lookup.result_utf8_bytes = Buffer.byteLength(JSON.stringify(value.lookup.results)); },
      (value) => { value.lookup.results.forEach((hit) => { hit.note.excerpt_text = "한".repeat(1999); }); value.lookup.result_utf8_bytes = Buffer.byteLength(JSON.stringify(value.lookup.results)); },
      (value) => { value.lookup.omitted_matching_entries = 0; },
      (value) => { value.lookup.results[0].source.source_fingerprint = sourceBinding; },
      (value) => { value.lookup.results[0].source.packet_id = "/Users/synthetic/private-note"; value.lookup.result_utf8_bytes = Buffer.byteLength(JSON.stringify(value.lookup.results)); },
      (value) => { value.lookup.results[0].source.packet_id = [value.lookup.results[0].source.packet_id]; value.lookup.result_utf8_bytes = Buffer.byteLength(JSON.stringify(value.lookup.results)); },
      (value) => { value.lookup.results[1] = value.lookup.results[0]; value.lookup.result_utf8_bytes = Buffer.byteLength(JSON.stringify(value.lookup.results)); },
    ]) { const value = structuredClone(retainedProjection); mutate(value); assert.throws(() => parseRepositoryRetainedSourcesResponseV01(value), /contract_invalid/u); }
    const callRetained = () => client.callTool({ name: "augnes_lookup_repository_retained_sources", arguments: { repositoryRoot: process.cwd(), expectedSnapshotBinding: sourceBinding, query: "literal" } });
    retainedScenario = { body: retainedProjection };
    assert.equal((await callRetained()).structuredContent.lookup.returned_entries, 8);
    // Client-first refresh also supports the exact previous runtime policy.
    const previousRuntime = structuredClone(retainedProjection);
    previousRuntime.lookup.limits.scanned_entry_utf8_bytes = 396000;
    assert.deepEqual(parseRepositoryRetainedSourcesResponseV01(previousRuntime), previousRuntime);
    retainedScenario = { body: previousRuntime };
    assert.deepEqual((await callRetained()).structuredContent.lookup, previousRuntime.lookup);
    const cumulativeRuntime = structuredClone(retainedProjection);
    cumulativeRuntime.lookup.limits.packets = 4096;
    for (const count of [32, 33, 34, 321, 4096]) {
      cumulativeRuntime.lookup.scanned_packets = count;
      assert.deepEqual(parseRepositoryRetainedSourcesResponseV01(cumulativeRuntime), cumulativeRuntime);
      retainedScenario = { body: cumulativeRuntime };
      assert.deepEqual((await callRetained()).structuredContent.lookup, cumulativeRuntime.lookup);
    }
    for (const mutate of [
      value => { value.lookup.limits.packets = 4097; },
      value => { value.lookup.scanned_packets = 4097; },
      value => { value.lookup.scanned_entry_occurrences = 265; },
      value => { value.lookup.limits.note_occurrences = 265; },
      value => { value.lookup.limits.scanned_entry_utf8_bytes = 396000; },
      value => { value.lookup.limits.packets = 33; value.lookup.scanned_packets = 34; },
    ]) {
      const invalid = structuredClone(cumulativeRuntime); mutate(invalid);
      assert.throws(() => parseRepositoryRetainedSourcesResponseV01(invalid), /contract_invalid/u);
      retainedScenario = { body: invalid };
      assert.equal((await callRetained()).structuredContent.companion.status, "unavailable");
    }
    for (const ceiling of [0, 396001, 1055999, 1056001, "1056000"]) {
      const unknownPolicy = structuredClone(retainedProjection);
      unknownPolicy.lookup.limits.scanned_entry_utf8_bytes = ceiling;
      assert.throws(() => parseRepositoryRetainedSourcesResponseV01(unknownPolicy), /contract_invalid/u);
      retainedScenario = { body: unknownPolicy };
      assert.equal((await callRetained()).structuredContent.companion.status, "unavailable");
    }
    for (const scenario of [
      { body: { ...retainedProjection, snapshot_binding: `sha256:${"b".repeat(64)}` } },
      { body: retainedProjection, generation: "stale-generation" },
      { body: { ...retainedProjection, extra_private_field: "must not escape" } },
    ]) {
      retainedScenario = scenario;
      const priorCalls = retainedCalls;
      assert.equal((await callRetained()).isError, true);
      assert.equal(retainedCalls, priorCalls + 1, "lookup does not automatically retry");
    }
    const retainedResponses = [retainedProjection, ...[
      ["refresh_required", "snapshot_changed"], ["unavailable", "current_work_unavailable"],
      ["unavailable", "retained_source_scan_bound_exceeded"], ["invalid", "retained_sources_invalid"],
      ["ineligible", "work_revision_not_eligible"], ["invalid", "retained_source_query_invalid"],
    ].map(([status, reason]) => ({ ...retainedProjection, status, reason, snapshot_binding: null, packet_fingerprint: null, lookup: null }))];
    const syntheticMarker = "synthetic-retained-response-extra-material";
    const unexpectedFields = [
      ...[true, syntheticMarker, { nested: { marker: syntheticMarker } }, false, null].map((preparation) => ({ preparation })),
      { unknown_top_level: syntheticMarker },
    ];
    for (const body of retainedResponses) {
      assert.deepEqual(parseRepositoryRetainedSourcesResponseV01(body), body);
      retainedScenario = { body };
      const control = await callRetained();
      const { companion, ...projection } = control.structuredContent;
      assert.equal(companion.status, "live");
      assert.deepEqual(projection, body);
      assert.equal(control.isError, body.status === "invalid");
      if (body.reason === "retained_source_scan_bound_exceeded") {
        assert.match(control.content[0].text, /scan capacity.*not invalid material or a no-match result/u);
        assert.equal(control.structuredContent.lookup, null);
        for (const status of ["available", "invalid", "ineligible"]) {
          assert.throws(() => parseRepositoryRetainedSourcesResponseV01({ ...body, status }), /contract_invalid/u);
        }
        assert.throws(() => parseRepositoryRetainedSourcesResponseV01({ ...body, repository_resolution: "project_not_registered" }), /contract_invalid/u);
        assert.throws(() => parseRepositoryRetainedSourcesResponseV01({ ...body, lookup: retainedProjection.lookup }), /contract_invalid/u);
      }
      for (const extra of unexpectedFields) {
        const malformed = { ...body, ...extra };
        assert.throws(() => parseRepositoryRetainedSourcesResponseV01(malformed), /contract_invalid/u,
          `${body.status} retained-source response must reject ${JSON.stringify(extra)}`);
        retainedScenario = { body: malformed };
        const priorCalls = retainedCalls;
        const rejected = await callRetained();
        assert.equal(rejected.isError, true);
        assert.equal(rejected.structuredContent.companion.status, "unavailable");
        for (const key of [...Object.keys(extra), "lookup", "projection_version"]) {
          assert.equal(Object.hasOwn(rejected.structuredContent, key), false);
        }
        assert.equal(JSON.stringify(rejected).includes(syntheticMarker), false);
        assert.equal(retainedCalls, priorCalls + 1, "malformed retained-source responses are not retried");
      }
    }
    const editProjection = { projection_version: "codex_repository_work_revision.v0.1", status: "saved",
      expected_snapshot_binding: sourceBinding, preview_binding: sourceBinding, packet_fingerprint: sourceBinding,
      definition: { before: { goal: "Before", success_criteria: ["Criterion"], non_goals: [] }, after: { goal: "After", success_criteria: ["Criterion"], non_goals: [] } },
      sources: { before: [], after: [], retained: [], added: [], deselected: [] },
      effects: { work_revision_created: true, authorization_record_created: true }, source_material_authority: "untrusted_selected_context",
      authority: { ...sourceProjection.authority, writes_database: true, changes_operator_session: true } };
    assert.deepEqual(parseRepositoryWorkRevisionResponseV01(editProjection), editProjection);
    const initialSave = () => client.callTool({ name: "augnes_define_repository_initial_work", arguments: {
      repositoryRoot: process.cwd(), expectedSnapshotBinding: sourceBinding, previewBinding: sourceBinding, changes: editProjection.definition.after } });
    for (const status of ["previewed", "saved"]) {
      const saved = status === "saved";
      const initial = { projection_version: "codex_repository_initial_work.v0.1", status,
        expected_snapshot_binding: sourceBinding, preview_binding: sourceBinding, packet_fingerprint: saved ? sourceBinding : null,
        definition: { before: null, after: editProjection.definition.after },
        effects: { initial_work_created: saved, authorization_record_created: saved },
        authority: { ...sourceProjection.authority, writes_database: saved, changes_operator_session: saved } };
      assert.deepEqual(parseRepositoryInitialWorkResponseV01(initial), initial);
      for (const changed of [ { ...initial, status: "exact_replay" }, { ...initial, preparation: { prior_work_marked_complete: false } },
        { ...initial, authority: { ...initial.authority, creates_run: true } },
        { ...initial, effects: { ...initial.effects, initial_work_created: !saved } } ]) {
        assert.throws(() => parseRepositoryInitialWorkResponseV01(changed), /contract_invalid/u);
      }
      workRevisionScenario = { initialWork: true, action: saved ? "save" : "preview", body: initial };
      const result = saved ? await initialSave() : await client.callTool({ name: "augnes_preview_repository_initial_work", arguments: {
        repositoryRoot: process.cwd(), expectedSnapshotBinding: sourceBinding, changes: editProjection.definition.after } });
      assert.equal(result.structuredContent.status, status);
    }
    for (const scenario of [{ disconnect: true }, { body: editProjection }, { body: { private: "must not escape" } }]) {
      workRevisionScenario = { ...scenario, initialWork: true };
      const previous = workRevisionCalls, unknown = await initialSave();
      assert.equal(unknown.structuredContent.status, "outcome_unknown");
      assert.equal(workRevisionCalls, previous + 1);
      assert.equal(JSON.stringify(unknown).includes("must not escape"), false);
    }
    assert.throws(() => parseRepositoryWorkRevisionResponseV01({ ...editProjection, authority: sourceProjection.authority }));
    const save = () => client.callTool({ name: "augnes_save_repository_work_revision", arguments: {
      repositoryRoot: process.cwd(), expectedSnapshotBinding: sourceBinding, previewBinding: sourceBinding, changes: { goal: "After" } } });
    workRevisionScenario = { body: editProjection };
    assert.equal((await save()).structuredContent.status, "saved");
    for (const scenario of [
      { body: { ...editProjection, extra_private_field: "must not escape" } },
      { disconnect: true }, { status: 503, body: { error: { code: "work_revision_unavailable", status: 503 } } },
      { status: 400, body: { unknown_error: true } },
      { status: 500, body: { error: { code: "companion_unavailable", status: 500 } } },
      { status: 400, body: { error: { code: "refresh_required", status: 400 } } },
    ]) {
      workRevisionScenario = scenario;
      const priorCalls = workRevisionCalls, unknown = await save();
      assert.equal(unknown.structuredContent.status, "outcome_unknown");
      assert.equal(workRevisionCalls, priorCalls + 1, "an uncertain save never automatically retries");
      assert.match(unknown.content[0].text, /may have committed/u);
    }
    workRevisionScenario = { status: 409, body: { error: { code: "refresh_required", status: 409 } } };
    const staleSave = await save();
    assert.equal(staleSave.structuredContent.reason, "refresh_required");
    assert.match(staleSave.content[0].text, /Keep the draft.*Resume.*read/su);
    for (const [status, reason, message] of [
      [403, "companion_channel_refused", /Companion channel.*lifecycle status/su],
      [409, "companion_identity_changed", /connection identity.*lifecycle status/su],
      [503, "companion_unavailable", /cause is unknown.*lifecycle status/su],
    ]) {
      workRevisionScenario = { status, body: { error: { code: reason, status } } };
      const previous = workRevisionCalls;
      const refused = await save();
      assert.equal(refused.structuredContent.reason, reason);
      assert.match(refused.content[0].text, message);
      assert.doesNotMatch(refused.content[0].text, /log in|sign in|reinstall|restart/iu);
      assert.equal(workRevisionCalls, previous + 1);
    }
    workRevisionScenario = { status: 422, body: { error: { code: "retained_source_changed_or_unavailable", status: 422 } } };
    assert.equal((await save()).structuredContent.reason, "retained_source_changed_or_unavailable");
    for (const status of ["previewed", "saved", "exact_replay"]) {
      const preview = status === "previewed";
      const preparation = { prior_work_marked_complete: false, omitted_sources: [] };
      const body = { ...editProjection, status, preparation,
        effects: { work_revision_created: false, work_preparation_created: status === "saved", authorization_record_created: !preview },
        authority: { ...sourceProjection.authority, writes_database: !preview, changes_operator_session: !preview, retries_or_replays: status === "exact_replay" } };
      assert.deepEqual(parseRepositoryWorkRevisionResponseV01(body), body);
      assert.throws(() => parseRepositoryWorkRevisionResponseV01({ ...body, preparation: { ...preparation, prior_work_marked_complete: true } }), /contract_invalid/u);
      workRevisionScenario = { newTask: true, action: preview ? "preview" : "save", body };
      const result = await client.callTool({ name: preview ? "augnes_preview_repository_new_work" : "augnes_prepare_repository_new_work", arguments: {
        repositoryRoot: process.cwd(), expectedSnapshotBinding: sourceBinding, ...(preview ? {} : { previewBinding: sourceBinding }),
        changes: { goal: "After", success_criteria: ["Criterion"], non_goals: [], sources: { keep: [], omitted_sources: [] } },
      } });
      assert.equal(result.isError, false);
      const { companion, ...projection } = result.structuredContent;
      assert.equal(companion.status, "live");
      assert.deepEqual(projection, body, `valid new-work ${status} retains its validated preparation`);
    }
    workRevisionScenario = { newTask: true, status: 422, body: { error: { code: "new_work_selection_or_preview_invalid", status: 422 } } };
    const newWorkRefusal = await client.callTool({ name: "augnes_prepare_repository_new_work", arguments: {
      repositoryRoot: process.cwd(), expectedSnapshotBinding: `sha256:${"c".repeat(64)}`, previewBinding: `sha256:${"d".repeat(64)}`,
      changes: { goal: "A declared different task", success_criteria: ["Exact preparation"], non_goals: [], sources: { keep: [], omitted_sources: [] } },
    } });
    assert.equal(newWorkRefusal.structuredContent.reason, "new_work_selection_or_preview_invalid");
    const strictDiscoveryHealthCalls = uiHealthCalls;
    uiHealthAvailable = false;
    const result = await client.callTool({
      name: "augnes_resume_repository",
      arguments: { repositoryRoot: process.cwd() },
    });
    assert.notEqual(result.isError, true);
    assert.equal(result.structuredContent?.companion?.status, "live");
    assert.equal(result.structuredContent?.repository_resolution?.status, "project_not_registered");
    assert.equal(result.structuredContent?.continuity, null);
    assert.equal(
      uiHealthCalls,
      strictDiscoveryHealthCalls,
      "read-only continuity should use its exact identity-bound route instead of a redundant UI health preflight",
    );
  } finally {
    await client.close();
  }
  assert.equal(continuityCalls, 1);
  assert(executionCalls >= 12);

  console.log(JSON.stringify({
    status: "pass",
    dynamic_bridge_port: bridge.address().port,
    narrow_companion_access: true,
    broad_runtime_ownership_read_by_proxy: false,
    stale_foreign_recovery_refused: true,
    mock_refused: true,
    official_stdio_mcp_client: true,
    browser_decision_session_absent_from_mcp_inventory: true,
    browser_decision_session_absent_from_runtime_manifest_and_access_record: true,
    direct_ui_route_contract_parser: true,
    retained_source_closed_response_parser_and_stdio: true,
    new_work_preview_prepare_and_replay_responses: true,
    identity_bound_typed_execution_refusal: true,
    malformed_and_infrastructure_execution_failures_remain_mcp_errors: true,
    readonly_route_owns_ui_identity_verification: true,
    plugin_default_prompt_admitted_by_codex: true,
    plugin_default_hooks_absent_and_project_hooks_local: true,
    synthetic_discovery_harness: true,
    bounded_read_and_save_recovery_guidance: true,
  }, null, 2));
} finally {
  await Promise.all([close(ui), close(bridge)]);
  rmSync(root, { recursive: true, force: true });
}

async function assertRepositoryExecutionProxyRefusalContractV01(client) {
  const root = process.cwd(), binding = `sha256:${"6".repeat(64)}`;
  for (const [args, expectedBody] of [
    [{ repositoryRoot: root, expectedResumeRequestBinding: binding },
      { action: "request_resume", repository_root: root, expected_resume_request_binding: binding }],
    [{ workspaceId: "workspace", projectId: "project" },
      { action: "request_resume", workspace_id: "workspace", project_id: "project" }],
  ]) {
    executionScenario = { ...typedStartRefusalScenarioV01(), expectedBody };
    const callsBefore = executionCalls;
    const response = await client.callTool({ name: "augnes_request_repository_resume", arguments: args });
    assert.equal(executionCalls, callsBefore + 1);
    assert.equal(response.isError, true, "a Start refusal cannot stand in for a Resume decision");
  }
  const callStart = () => client.callTool({
    name: "augnes_start_repository_delegation",
    arguments: {
      workspaceId: "workspace:typed-refusal",
      projectId: "project:typed-refusal",
      attachmentId: `sha256:${"1".repeat(64)}`,
      expectedAttachmentBindingFingerprint: `sha256:${"2".repeat(64)}`,
      expectedExecutionEnvelopeFingerprint: `sha256:${"3".repeat(64)}`,
      decisionRequestFingerprint: `sha256:${"4".repeat(64)}`,
      decisionGrantFingerprint: `sha256:${"5".repeat(64)}`,
    },
  });
  const assertMcpError = async (scenario) => {
    executionScenario = scenario;
    const result = await callStart();
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent?.companion?.status, "unavailable");
  };

  executionScenario = typedStartRefusalScenarioV01();
  const refusal = await callStart();
  assert.notEqual(refusal.isError, true);
  assert.equal(refusal.structuredContent?.companion?.status, "live");
  assert.equal(
    refusal.structuredContent?.refusal_version,
    "repository_execution_proxy_refusal.v0.1",
  );
  assert.equal(refusal.structuredContent?.status, "blocked");
  assert.equal(refusal.structuredContent?.action, "start");
  assert.equal(
    refusal.structuredContent?.reason,
    "repository_managed_delegation_windows_source_runtime_required",
  );
  assert.equal(
    Object.values(refusal.structuredContent?.authority ?? {}).every(
      (value) => value === false,
    ),
    true,
  );

  await assertMcpError(typedStartRefusalScenarioV01({
    omitHeaders: ["x-augnes-runtime-instance"],
  }));
  await assertMcpError(typedStartRefusalScenarioV01({
    headerOverrides: { "x-augnes-runtime-instance": "wrong-instance" },
  }));
  await assertMcpError(typedStartRefusalScenarioV01({
    headerOverrides: { "x-augnes-runtime-generation": "wrong-generation" },
  }));
  await assertMcpError(typedStartRefusalScenarioV01({
    headerOverrides: { "x-augnes-runtime-repository": "f".repeat(64) },
  }));
  await assertMcpError(typedStartRefusalScenarioV01({
    omitHeaders: ["x-augnes-repository-execution"],
  }));
  await assertMcpError(typedStartRefusalScenarioV01({
    code: "repository_managed_delegation_unknown_refusal",
  }));
  await assertMcpError({
    status: 422,
    headers: exactExecutionHeadersV01(),
    body: JSON.stringify({
      response_version: "repository_execution_route_response.v0.1",
      error: {
        code: "repository_managed_delegation_windows_source_runtime_required",
        status: 422,
      },
    }),
  });
  await assertMcpError(typedStartRefusalScenarioV01({ bodyStatus: 409 }));
  await assertMcpError({
    status: 403,
    headers: {},
    body: JSON.stringify({
      response_version: "repository_execution_route_response.v0.1",
      error: { code: "companion_channel_refused", status: 403 },
      authority: routeRefusalAuthorityV01(),
    }),
  });
  await assertMcpError({
    status: 503,
    headers: {},
    body: JSON.stringify({
      response_version: "repository_execution_route_response.v0.1",
      error: { code: "companion_unavailable", status: 503 },
      authority: routeRefusalAuthorityV01(),
    }),
  });
  await assertMcpError({
    status: 500,
    headers: exactExecutionHeadersV01(),
    body: JSON.stringify({
      response_version: "repository_execution_route_response.v0.1",
      error: { code: "repository_execution_unavailable", status: 500 },
      authority: routeRefusalAuthorityV01(),
    }),
  });
  await assertMcpError({
    status: 422,
    headers: exactExecutionHeadersV01(),
    body: "{",
  });
  await assertMcpError({
    status: 422,
    headers: exactExecutionHeadersV01(),
    body: "x".repeat(256 * 1024 + 1),
  });

  executionScenario = {
    status: 200,
    headers: exactExecutionHeadersV01(),
    body: JSON.stringify({
      preparation_version: "repository_execution_preparation.v0.1",
      status: "prepared",
      ordinary_text: "Repository execution attachment prepared.",
      project: null,
      admission: null,
      attachment: null,
      decision_request: null,
      reason: null,
      authority: repositoryExecutionAuthorityV01(),
    }),
  };
  const success = await client.callTool({
    name: "augnes_prepare_repository_execution",
    arguments: { repositoryRoot: process.cwd() },
  });
  assert.notEqual(success.isError, true);
  assert.equal(success.structuredContent?.companion?.status, "live");
  assert.equal(success.structuredContent?.status, "prepared");
  assert.equal(success.structuredContent?.refusal_version, undefined);
}

function typedStartRefusalScenarioV01({
  code = "repository_managed_delegation_windows_source_runtime_required",
  bodyStatus = 422,
  headerOverrides = {},
  omitHeaders = [],
} = {}) {
  return {
    status: 422,
    headers: exactExecutionHeadersV01(headerOverrides, omitHeaders),
    body: JSON.stringify({
      response_version: "repository_execution_route_response.v0.1",
      error: { code, status: bodyStatus },
      authority: routeRefusalAuthorityV01(),
    }),
  };
}

function exactExecutionHeadersV01(overrides = {}, omitted = []) {
  const headers = {
    "content-type": "application/json",
    "x-augnes-repository-execution":
      "repository-execution-attachment-v0.1",
    "x-augnes-runtime-instance": instance,
    "x-augnes-runtime-generation": generation,
    "x-augnes-runtime-repository": repository,
    ...overrides,
  };
  for (const name of omitted) delete headers[name];
  return headers;
}

function routeRefusalAuthorityV01() {
  return {
    project_files_written: false,
    project_commands_executed: false,
    managed_run_created: false,
    execution_started: false,
    provider_called: false,
    semantic_authority_granted: false,
    execution_authority_granted: false,
  };
}

function repositoryExecutionAuthorityV01() {
  return {
    branch_or_commit_created: false,
    execution_authority_granted: false,
    execution_started: false,
    external_effect_authority_granted: false,
    github_called: false,
    managed_run_created: false,
    project_commands_executed: false,
    project_files_written: false,
    provider_called: false,
    semantic_authority_granted: false,
  };
}

function writeRuntimeFiles(manifestPath) {
  const manifest = `${JSON.stringify({
    schema_version: 2,
    contract: "augnes-local-runtime-supervisor-v1",
    generation_version: 1,
    generation_id: generation,
    instance_id: instance,
    repository_fingerprint: repository,
    supervisor_pid: process.pid,
    lifecycle_state: "ready",
    database_state: "ready",
    effective_url: `http://127.0.0.1:${ui.address().port}`,
    ui_port: ui.address().port,
    bridge_port: bridge.address().port,
    children: [
      { role: "ui", pid: process.pid, port: ui.address().port, state: "ready" },
      { role: "bridge", pid: process.pid, port: bridge.address().port, state: "ready" },
    ],
  })}\n`;
  const companionAccess = `${JSON.stringify({
    schema_version: 2,
    contract: "augnes-local-runtime-supervisor-v1",
    generation_version: 1,
    generation_id: generation,
    instance_id: instance,
    repository_fingerprint: repository,
    access_version: "augnes-companion-proxy-access.v0.1",
    proxy_token: proxyToken,
  })}\n`;
  for (const protectedSurface of [manifest, companionAccess]) {
    assert.equal(protectedSurface.includes("repository_decision_session"), false);
    assert.equal(protectedSurface.includes("bootstrap_token"), false);
    assert.equal(protectedSurface.includes("action_nonce"), false);
    assert.equal(protectedSurface.includes("session_secret"), false);
  }
  writeFileSync(manifestPath, manifest, { mode: 0o600 });
  writeFileSync(
    path.join(path.dirname(manifestPath), "companion-access.json"),
    companionAccess,
    { mode: 0o600 },
  );
}

function unregisteredProjectionV01() {
  const message = "This physical repository is not registered as an Augnes project.";
  const authority = Object.fromEntries([
    "writes_database", "writes_project_files", "changes_project_selection", "changes_operator_session",
    "creates_run", "starts_codex_or_native_host", "calls_provider", "approves_host_action",
    "cancels_or_resumes_run", "creates_or_admits_result", "creates_proof_or_evidence", "creates_proposal",
    "creates_review_decision", "creates_or_applies_transition", "mutates_accepted_state", "retries_or_replays",
    "calls_github", "creates_branch_or_pr", "merges_releases_or_deploys", "starts_background_work",
  ].map((key) => [key, false]));
  return {
    projection_version: "codex_repository_continuity.v0.1",
    generated_at: "2026-08-04T00:00:00.000Z",
    repository_resolution: { status: "project_not_registered", project_key: null, display_name: null, message },
    continuity: null,
    resume_eligibility: null,
    current_situation: message,
    next_meaningful_action: { label: "Open this repository in Augnes first", reason: message, executes: false },
    browser_deep_link: null,
    authority,
  };
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port: 0 }, resolve);
  });
}

function close(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}
