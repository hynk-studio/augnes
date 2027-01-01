#!/usr/bin/env node

import assert from "node:assert/strict";
import { NODE_SECURITY_FLOORS } from "../plugins/augnes-operator/mcp/node-runtime-policy.mjs";
import childProcess, { spawn, spawnSync } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { once } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import { mock } from "node:test";
import { assertPublicSafeReceipt } from "./local-canonical-receipt.mjs";
import fs, {
  chmodSync,
  closeSync,
  constants,
  copyFileSync,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  cleanupOwnedProcesses,
  registerOwnedChild,
  waitForOwnedProcessExit,
} from "./test-harness-process-lifecycle.mjs";
import { buildCanonicalChildEnvironment } from "./canonical-test-environment.mjs";
import { runtimeOutputObserverCompiler } from "./local-canonical-companion-observer.mjs";
import { collectFixtureCliResult, fixtureInstallFailureDiagnostic, fixtureProcessIdentity,
  observeFixtureLaunchJob, readFixtureJson, readFixtureManagerObservation, runCompanionFixtureScenario,
} from "./companion-service-fixture-observation.mjs";
import { createServiceContractFamilies } from "./fixtures/companion-service-contract-families.mjs";
import {
  localReviewAccessIssuerFailure,
  resolveRuntimePaths,
  runRuntimeSupervisorCli,
} from "./augnes-runtime-supervisor-core.mjs";

import {
  COMPANION_SERVICE_CONTRACT,
  COMPANION_SERVICE_DESIRED_STATE_CONTRACT,
  COMPANION_SERVICE_DESIRED_STATE_SCHEMA_VERSION,
  COMPANION_SERVICE_PUBLIC_STATES,
  appendCompanionSupervisorAttemptOutput,
  acquireCompanionServiceMaintenance,
  buildLaunchAgentPlist,
  computeServiceSourceFingerprint,
  createCompanionSupervisorAttemptDiagnostics,
  installCompanionService,
  inspectCompanionService,
  inspectCompanionPreservation,
  lifecycleAuthority,
  observeCompanionSupervisorAttemptExit,
  publicCompanionServiceProjection,
  readCompanionSupervisorFailureProvenance,
  resolveCompanionServiceLayout,
  runCompanionServiceManager,
  selectSupportedNode24Binary,
  snapshotCompanionSupervisorFailureProvenance,
  startCompanionService,
  stopCompanionService,
  uninstallCompanionService,
} from "../plugins/augnes-operator/mcp/companion-service-core.mjs";

const repositoryRoot = process.cwd();
const supportsInstalledService = process.platform === "darwin";
async function assertFixtureScenarioSettlement() {
  const events = [];
  let clock = 0, releaseCleanup, cleanupStarted;
  const started = new Promise(resolve => { cleanupStarted = resolve; });
  const cleanup = new Promise(resolve => { releaseCleanup = resolve; });
  const observation = { log: value => events.push(JSON.parse(value)), now: () => clock };
  const fixture = { effects: () => 1, cleanup: async () => { cleanupStarted(); await cleanup; } };
  const pending = runCompanionFixtureScenario("settled", async () => {
    clock = 10; return fixture;
  }, async value => { assert.equal(value, fixture); clock = 25; }, observation);
  await started;
  assert.deepEqual(events.map(value => value.stage), ["scenario_start", "fixture_ready", "action_pass"]);
  assert.deepEqual(events.map(value => value.elapsed_ms), [0, 10, 25]);
  assert(!events.some(value => value.pass === true), "assertions cannot publish success before cleanup");
  clock = 40;
  releaseCleanup();
  await pending;
  assert.deepEqual(events.at(-1), { scenario: "settled", pass: true, effects: 1,
    cleanup_complete: true, elapsed_ms: 40 });

  for (const failure of ["setup", "action", "cleanup"]) {
    events.length = 0;
    let cleaned = false;
    const error = new Error(`fixture-${failure}`);
    await assert.rejects(runCompanionFixtureScenario(failure, async () => {
      if (failure === "setup") throw error;
      return { effects: () => 0, cleanup: async () => {
        cleaned = true;
        if (failure === "cleanup") throw error;
      } };
    }, async () => { if (failure === "action") throw error; }, observation), value => value === error);
    assert.equal(cleaned, failure !== "setup");
    assert(!events.some(value => value.pass === true), `${failure} failure cannot publish success`);
  }
  console.log(JSON.stringify({ case: "fixture-scenario-settlement", status: "passed",
    pass_after_cleanup: true, stage_durations_observed: true, failures_not_promoted: true }));
}

async function assertFixtureInstallationEvidence() {
  const secret = "fixture-one-time-token-do-not-report";
  const refusal = { contract: COMPANION_SERVICE_CONTRACT, result: "refused",
    reason: "companion_service_manager_state_unavailable", extra: secret };
  const result = { status: 1, signal: null, stdout: JSON.stringify({ one_time_local_review_token: secret }),
    stderr: JSON.stringify(refusal), streams_closed: true, spawn_error_code: null };
  assert.equal(fixtureInstallFailureDiagnostic(result, { state: "absent" }).refusal.reason, refusal.reason);
  for (const stderr of [result.stderr, secret, JSON.stringify({ result: "refused", reason: secret }),
    JSON.stringify({ ...refusal, reason: secret }), ""]) {
    assert(!JSON.stringify(fixtureInstallFailureDiagnostic({ ...result, stderr }, { state: "absent" })).includes(secret));
  }
  assert.equal(fixtureInstallFailureDiagnostic({ ...result, stderr: "" }, { state: "invalid" }).refusal.state, "absent");
  const throws = code => () => { throw Object.assign(new Error(secret), { code }); };
  assert.equal(readFixtureManagerObservation("unused", throws("ENOENT")).state, "absent");
  for (const code of ["EACCES", "EPERM", "ELOOP", "unknown"]) {
    assert.equal(readFixtureManagerObservation("unused", throws(code)).state, "unreadable");
  }
  assert.equal(readFixtureJson("unused", () => { throw new SyntaxError(secret); }).state, "invalid");
  assert.equal(readFixtureManagerObservation("unused", () => ({ contract: "wrong" })).state, "invalid");
  const manager = readFixtureManagerObservation("unused", () => ({ contract: COMPANION_SERVICE_CONTRACT,
    manager_pid: 123, status: "starting", secret }));
  assert.equal(manager.state, "available");
  assert(!JSON.stringify(manager).includes(secret));
  assert.equal(observeFixtureLaunchJob("test", () => ({ status: 113 })).state, "absent");
  for (const r of [{ status: 1 }, { status: 113, error: { code: "EACCES" } }, { status: null, signal: "SIGTERM" }])
    assert.equal(observeFixtureLaunchJob("test", () => r).state, "unavailable");
  assert.equal(observeFixtureLaunchJob("test", () => ({ status: 0, stdout: "state = running\npid = 123\nruns = 2\n" })).pid, 123);
  assert.equal(fixtureProcessIdentity(123, () => ({ status: 1, stdout: "", stderr: "" })), null);
  assert.equal(fixtureProcessIdentity(123, () => ({ status: 0, stdout: "birth command\n" })), "birth command");
  fixtureProcessIdentity(123, (_command, _args, options) => {
    assert.deepEqual(options.env, { PATH: "/usr/bin:/bin" });
    return { status: 0, stdout: "birth command" };
  });
  const ownerBirth = spawnSync("/bin/ps", ["-o", "lstart=", "-o", "command=", "-p", String(process.pid)],
    { encoding: "utf8", env: { PATH: "/usr/bin:/bin" }, timeout: 1_500 });
  assert.equal(ownerBirth.status, 0);
  assert.equal(fixtureProcessIdentity(process.pid), ownerBirth.stdout.trim());
  for (const r of [{ status: 1, stderr: secret }, { status: 0, stdout: "" },
    { status: 1, error: { code: "EPERM" } }, { status: null, signal: "SIGTERM" }]) {
    assert.throws(() => fixtureProcessIdentity(123, () => r), /native_process_observation_unavailable/u);
  }
  // The parent exits before its descendant finishes the inherited stderr pipe.
  // Acceptance must include the complete structured refusal, not an early exit snapshot.
  const late = `setTimeout(() => process.stderr.write(${JSON.stringify(JSON.stringify(refusal))}), 150)`;
  const script = `require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(late)}],{stdio:['ignore','ignore',2]}).unref();process.exit(1)`;
  const child = spawn(process.execPath, ["-e", script], { stdio: ["ignore", "pipe", "pipe"] });
  let exitObserved = false;
  child.once("exit", () => { exitObserved = true; });
  const closed = await collectFixtureCliResult(child);
  assert.equal(exitObserved, true);
  assert.equal(closed.status, 1);
  assert.equal(closed.streams_closed, true);
  assert.equal(fixtureInstallFailureDiagnostic(closed, { state: "absent" }).refusal.reason, refusal.reason);
  console.log(JSON.stringify({ case: "native-fixture-installation-evidence", status: "passed",
    late_stderr_retained: true, token_output_excluded: true, unknown_observation_not_absence: true }));
}
const root = mkdtempSync(path.join(os.tmpdir(), "augnes-service-contract-"));
const home = path.join(root, "home");
const environment = {
  ...process.env,
  AUGNES_COMPANION_SERVICE_TEST_MODE: "1",
  AUGNES_COMPANION_SERVICE_TEST_ROOT: path.join(root, "state"),
  AUGNES_COMPANION_SERVICE_TEST_SCOPE: "contract-primary",
};
const options = {
  repositoryRoot,
  environment,
  homeDirectory: home,
  testScope: "contract-primary",
};

// This older lifecycle matrix repeatedly resolves the same immutable directory
// fixtures. Reuse only the helper's fixture result, keyed by current descriptor
// identity/birth. JS path/descriptor checks still execute on every call. The
// dedicated checkout-identity test exercises the real uncached provider and
// enrollment/lifecycle boundaries; no production observation cache is installed.
const durableFixtureResults = new Map();
const originalSpawnSync = childProcess.spawnSync;
// The same immutable process binary is probed repeatedly by this matrix.
// Reuse only its exact successful version subprocess; production realpath,
// lstat and executable checks still run for every service observation.
const fixtureNodeVersion = createFixtureNodeVersionReuse(realpathSync(process.execPath), originalSpawnSync);
const fixtureProvider = mock.method(childProcess, "spawnSync", (command, args, options) => {
  if (command !== "/usr/bin/python3" || args?.at(-1) !== path.join(repositoryRoot, "plugins/augnes-operator/mcp/checkout-identity-darwin.py"))
    return fixtureNodeVersion.run(command, args, options);
  const stat = fstatSync(options.stdio[3], { bigint: true });
  const key = [stat.dev, stat.ino, stat.uid, stat.birthtimeNs].join(":");
  if (!durableFixtureResults.has(key)) durableFixtureResults.set(key, originalSpawnSync(command, args, options));
  return durableFixtureResults.get(key);
});
syncBuiltinESMExports();

// These checks temporarily replace global fetch/console and inspect the whole
// root. Finish them before either independent family is admitted. The shared
// descriptor-identity fixture mock stays installed until both families settle.
const families = createServiceContractFamilies();
const failures = [];
const unsettledFixtureOwners = new Set();
let summary;
try {
  assertFixtureNodeVersionReuse();
  await assertFixtureScenarioSettlement();
  await assertFixtureInstallationEvidence();
  await assertPreservationObservation();
  await assertInstalledAccessDiagnostics();
  summary = await families.run({
    output: assertSupervisorOutputTransport,
    lifecycle: assertServiceLifecycle,
  });
} catch (error) {
  failures.push(error);
} finally {
  try {
    const contentPreserved = fixtureNodeVersion.verify();
    console.log(JSON.stringify({ case: "immutable-fixture-node-version", ...fixtureNodeVersion.counts,
      first_and_final_content_equal: contentPreserved, per_probe_identity_checked: true }));
  } catch (error) {
    failures.push(error);
  }
  try {
    fixtureProvider.mock.restore();
    syncBuiltinESMExports();
  } catch (error) { failures.push(error); }
  try {
    assert.equal(unsettledFixtureOwners.size, 0, "owned fixture cleanup must settle before root removal");
    rmSync(root, { recursive: true, force: true });
  }
  catch (error) { failures.push(error); }
}
if (failures.length) throw new AggregateError(failures, "service contract or cleanup failed");
console.log(JSON.stringify(summary, null, 2));

async function assertServiceLifecycle() {
  await families.checkpoint("lifecycle-start");
  assert.equal(COMPANION_SERVICE_CONTRACT, "augnes-companion-service.v0.1");
  assert.equal(
    COMPANION_SERVICE_DESIRED_STATE_CONTRACT,
    "augnes-companion-service-desired-state.v0.1",
  );
  assert.deepEqual(COMPANION_SERVICE_PUBLIC_STATES, [
    "unsupported",
    "not_installed",
    "installed_stopped",
    "starting",
    "live",
    "maintenance",
    "service_update_required",
    "recovery_required",
    "ambiguous",
  ]);
  const layout = resolveCompanionServiceLayout(options);
  assert.deepEqual(resolveCompanionServiceLayout(options), layout);
  const physicalIdentityOverride = {
    device: layout.repository.device,
    inode: differentCanonicalStatIdentity(layout.repository.inode),
  };
  const overriddenLayout = resolveCompanionServiceLayout({
    ...options,
    testRepositoryPhysicalIdentityOverride: physicalIdentityOverride,
  });
  assert.equal(overriddenLayout.repository.realpath, layout.repository.realpath);
  assert.equal(
    overriddenLayout.repository.repository_fingerprint,
    layout.repository.repository_fingerprint,
  );
  assert.equal(overriddenLayout.service_identity, layout.service_identity);
  assert.equal(overriddenLayout.service_label, layout.service_label);
  assert.equal(overriddenLayout.repository.device, physicalIdentityOverride.device);
  assert.equal(overriddenLayout.repository.inode, physicalIdentityOverride.inode);
  for (const override of [
    { device: "123-changed", inode: "1" },
    { device: "-1", inode: "1" },
    { device: "+1", inode: "1" },
    { device: " 1", inode: "1" },
    { device: "1 ", inode: "1" },
    { device: "device", inode: "1" },
    { device: "", inode: "1" },
    { device: "01", inode: "1" },
    { device: "1", inode: "0" },
    { inode: "1" },
    { device: "1" },
    { device: "1", inode: "2", root: repositoryRoot },
  ]) {
    assert.throws(
      () => resolveCompanionServiceLayout({
        ...options,
        testRepositoryPhysicalIdentityOverride: override,
      }),
      (error) => error?.code ===
        "companion_service_test_physical_identity_override_refused",
    );
  }
  assert.throws(
    () => resolveCompanionServiceLayout({
      repositoryRoot,
      environment: { ...process.env },
      homeDirectory: home,
      testRepositoryPhysicalIdentityOverride: physicalIdentityOverride,
    }),
    (error) => error?.code ===
      "companion_service_test_physical_identity_override_refused",
  );
  await assert.rejects(
    installCompanionService({
      ...options,
      testRepositoryPhysicalIdentityOverride: physicalIdentityOverride,
    }),
    (error) => error?.code === (supportsInstalledService
      ? "companion_service_test_physical_identity_override_refused"
      : "companion_service_platform_unsupported"),
  );
  const otherScope = resolveCompanionServiceLayout({
    ...options,
    environment: {
      ...environment,
      AUGNES_COMPANION_SERVICE_TEST_SCOPE: "contract-secondary",
    },
    testScope: "contract-secondary",
  });
  assert.notEqual(layout.service_label, otherScope.service_label);

  const absent = await inspectCompanionService(options);
  const expectedStatus = supportsInstalledService ? "not_installed" : "unsupported";
  assert.equal(absent.status, expectedStatus);
  const publicAbsent = publicCompanionServiceProjection(absent);
  assert.equal(publicAbsent.start_available, false);
  assert.equal(publicAbsent.canonical_resume_available, false);
  const serialized = JSON.stringify(publicAbsent);
  for (const forbidden of [
    repositoryRoot,
    root,
    "node_path",
    "plist",
    "desired_state",
    "desired-state.json",
    "lifecycle.lock",
    "supervisor_pid",
    "bridge_pid",
    "proxy_token",
    "cookie",
    "nonce",
    "database_path",
  ]) assert.equal(serialized.includes(forbidden), false, forbidden);

  const unsupported = await inspectCompanionService({
    ...options,
    platform: "linux",
  });
  assert.equal(unsupported.status, "unsupported");
  await assert.rejects(
    startCompanionService(options),
    (error) => error?.code === (supportsInstalledService
      ? "companion_service_setup_required"
      : "companion_service_platform_unsupported"),
  );
  const maintenance = await acquireCompanionServiceMaintenance({
    ...options,
    operationId: "contract:no-service",
    allowAcquire: false,
  });
  assert.equal(maintenance.acquired, false);
  assert.equal(maintenance.before.status, expectedStatus);

  const authority = lifecycleAuthority(true);
  assert.equal(authority.runtime_lifecycle_effect, true);
  for (const [key, value] of Object.entries(authority)) {
    if (key !== "runtime_lifecycle_effect") assert.equal(value, false, key);
  }
  await families.checkpoint("node-compatibility");
  const node = selectSupportedNode24Binary({ candidates: [process.execPath] });
  assert.match(node.version, /^v24\./u);
  // Inspect real disposable executable files through the production selector.
  // Below-floor candidates must be skipped without weakening path/version binding.
  for (const version of ["v24.22.1", "v24.18.0", "v" + NODE_SECURITY_FLOORS[22], "v26.0.0", "v" + NODE_SECURITY_FLOORS[24] + "-rc.1"]) {
    await families.checkpoint("node-candidate");
    const candidate = path.join(root, `node-${version}`);
    writeFileSync(candidate, `#!/bin/sh\nprintf '%s\\n' '${version}'\n`, { mode: 0o700 });
    assert.equal(selectSupportedNode24Binary({ candidates: [candidate], environment: {} }).path, node.path);
    if (supportsInstalledService) {
      await assert.rejects(installCompanionService({ ...options, nodePath: candidate }),
        error => error?.code === "companion_service_node24_required");
    }
  }
  const floorCandidate = path.join(root, "node-security-floor");
  writeFileSync(floorCandidate, `#!/bin/sh\nprintf '%s\\n' 'v${NODE_SECURITY_FLOORS[24]}'\n`, { mode: 0o700 });
  assert.equal(selectSupportedNode24Binary({ candidates: [floorCandidate], environment: {} }).path, floorCandidate);

  const installedLifecycle = supportsInstalledService
    ? await assertInstalledLifecycle(node)
    : { installed_lifecycle: "unsupported" };
  await assertServiceSourceAndProjections(layout, node);
  return {
    status: "pass",
    contract: COMPANION_SERVICE_CONTRACT,
    desired_state_contract: COMPANION_SERVICE_DESIRED_STATE_CONTRACT,
    deterministic_checkout_label: true,
    node24_exact_binary_binding: true,
    ...installedLifecycle,
    public_projection_private_fields: 0,
    arbitrary_command_or_label_inputs: 0,
    manager_node_module_imports: 0,
    stale_decommission_helper_isolated_from_user_site: true,
    supervisor_failure_origins_bounded: true,
    supervisor_failure_exit_observation_bounded: true,
    supervisor_failure_attempt_tail_isolated: true,
    supervisor_failure_raw_output_persisted: false,
    supervisor_failure_public_projection_fields: 0,
    lifecycle_authority_flags_false: true,
    real_provider_calls: 0,
  };
}

function stoppedJob(fixture, activity = "active count = 0") {
  const config = fixture.configuration;
  return { status: 0, stdout: [
    `gui/${process.getuid()}/${config.service_label} = {`,
    activity, `path = ${config.launch_agent_path}`, `program = ${config.node_path}`,
    `working directory = ${config.repository_root}`,
    "arguments = {", config.node_path, config.manager_entry_path, "run", "--config",
    config.configuration_path, "}", "resource coalition = {", "active count = 1", "}", "}",
  ].join("\n") };
}

function managerLockFor(record) {
  return { contract: record.contract, schema_version: 1, service_identity: record.service_identity,
    repository_fingerprint: record.repository_fingerprint, manager_id: "fixture-manager",
    owner_pid: record.manager_pid, owner_process_identity: record.manager_process_identity,
    acquired_at: record.updated_at };
}

async function assertCooperativeStop(fixture) {
  const { layout } = fixture;
  const manager = makeHistoricalLiveManagerState(fixture);
  const spawn = childProcess.spawnSync;
  for (const replacement of [false, true]) {
    writeDesiredState(fixture, "running");
    let live = true;
    let loaded = true;
    let lag = true;
    let settle;
    const witness = mock.method(childProcess, "spawnSync", (command, args, opts) => {
      if (command !== "/bin/ps" || args.at(-1) !== String(manager.manager_pid)) return spawn(command, args, opts);
      if (!live) return { status: 1, stdout: "" };
      // The owner can finish on its next turn only if Stop lets it run.
      if (!settle && JSON.parse(readFileSync(layout.desired_state_path)).desired_state === "stopped") {
        settle = setImmediate(() => {
          if (!live) return;
          writeJson(layout.manager_state_path, { ...manager, status: "installed_stopped",
            reason: "companion_service_explicitly_stopped", supervisor_pid: null,
            supervisor_process_identity: null, runtime_ownership: null });
          rmSync(layout.manager_lock_path);
          live = false;
        });
      }
      return { status: 0, stdout: "fixture manager birth" };
    });
    syncBuiltinESMExports();
    try {
      manager.manager_process_identity = currentProcessIdentity(manager.manager_pid);
      writeJson(layout.manager_state_path, manager);
      writeJson(layout.manager_lock_path, managerLockFor(manager));
      const launchctl = ([action]) => {
        if (action === "print") {
          if (!loaded) return { status: 113 };
          if (live) return stoppedJob(fixture, `active count = 1\npid = ${manager.manager_pid}`);
          if (replacement) return stoppedJob(fixture, "active count = 1\npid = 42");
          if (lag) {
            lag = false;
            return stoppedJob(fixture, `active count = 0\npid = ${manager.manager_pid}`);
          }
          return stoppedJob(fixture);
        }
        assert.equal(action, "bootout");
        assert(loaded && !live && !lag && !replacement);
        loaded = false;
        live = false;
        return { status: 0 };
      };
      const stop = stopCompanionService({ ...options, launchctl, waitMs: 1_000 });
      if (replacement) await assert.rejects(stop, { code: "companion_service_stopped_job_unverifiable" });
      else assert.equal((await stop).service.status, "installed_stopped");
      assert.equal(loaded, replacement);
      assert.equal(existsSync(layout.manager_lock_path), false);
      assert.equal(JSON.parse(readFileSync(layout.manager_state_path)).status, "installed_stopped");
    } finally {
      clearImmediate(settle);
      witness.mock.restore();
      syncBuiltinESMExports();
    }
    rmSync(layout.manager_state_path);
  }
}

async function assertStoppedSourceUpdate(fixture) {
  const { layout, configuration } = fixture;
  const stale = { ...configuration, service_source_fingerprint: "0".repeat(64) };
  const run = () => runCompanionServiceManager({ configurationPath: layout.configuration_path, launchEnvironment: environment });
  // Change the source binding after startup validation. A stopped manager with
  // a historical supervisor enters the loop without starting a real child.
  writeDesiredState(fixture, "stopped");
  writeJson(layout.manager_state_path, makeHistoricalLiveManagerState(fixture));
  const rename = renameSync;
  const change = mock.method(fs, "renameSync", (from, to) => {
    rename(from, to);
    if (to === layout.manager_state_path &&
        JSON.parse(readFileSync(to)).reason === "companion_service_manager_started") {
      writeJson(layout.configuration_path, stale);
    }
  });
  syncBuiltinESMExports();
  try {
    assert.equal(await run(), 0, "a completed Stop must not request another launchd run");
    assert.deepEqual(JSON.parse(readFileSync(layout.configuration_path)), stale);
    assert.equal(JSON.parse(readFileSync(layout.manager_state_path)).status, "installed_stopped");
    assert.equal(existsSync(layout.manager_lock_path), false);
    await assert.rejects(run(), { code: "companion_service_configuration_stale" });
  } finally {
    change.mock.restore();
    syncBuiltinESMExports();
    writeJson(layout.configuration_path, configuration);
    rmSync(layout.manager_state_path);
  }
}

async function assertStopJobTransition(fixture) {
  const { layout } = fixture;
  const manager = writeExplicitStoppedManagerState(fixture);
  const pending = stoppedJob(fixture, `active count = 1\npid = ${manager.manager_pid}\nruns = 10`);
  const idle = stoppedJob(fixture, "active count = 0\nruns = 10");
  const changed = stoppedJob(fixture, "active count = 0\nruns = 11");
  const replacement = stoppedJob(fixture, "active count = 1\npid = 42\nruns = 10");
  const foreign = { ...idle, stdout: idle.stdout.replace("program = ", "program = other-") };
  const absent = { status: 113 };
  const stale = { ...fixture.configuration, service_source_fingerprint: "0".repeat(64) };
  writeJson(layout.configuration_path, stale);
  // After the recorded birth is gone, an old PID can still be printed by
  // launchd. Never pick a later idle sample after contradictory evidence.
  for (const [name, timeline, outcome, waitMs = 1_000] of [
    ["delayed idle", [pending, pending, idle], "bootout"],
    ["unloaded", [pending, pending, absent], "absent"],
    ["different PID", [pending, replacement, idle], "launch_job_pid_changed"],
    ["different run", [pending, changed, idle], "launch_job_run_changed"],
    ["different definition", [pending, foreign, idle], "launch_job_definition_changed"],
    ["unknown print", [pending, { status: 1 }, idle], "launch_job_read_failed"],
    ["missing PID", [pending, stoppedJob(fixture, "active count = 1\nruns = 10"), idle], "launch_job_activity_unknown"],
    ["duplicate runs", [pending, stoppedJob(fixture, "active count = 0\nruns = 10\nruns = 10"), idle], "launch_job_activity_unknown"],
    ["no time remaining", [pending], "launch_job_idle_timeout", 0],
  ]) {
    writeDesiredState(fixture, "running");
    let removed = false;
    let sample = 0;
    const launchctl = ([action]) => {
      if (action === "print") {
        if (removed) return absent;
        if (JSON.parse(readFileSync(layout.desired_state_path)).desired_state === "running") return pending;
        return timeline[sample++] ?? timeline.at(-1);
      }
      assert.equal(action, "bootout");
      assert.equal(removed, false);
      assert.equal(timeline[Math.min(sample, timeline.length) - 1], idle, name);
      removed = true;
      return { status: 0 };
    };
    const stop = stopCompanionService({ ...options, launchctl, waitMs });
    if (outcome.startsWith("launch_job_")) {
      await assert.rejects(stop, error => error.code === "companion_service_stopped_job_unverifiable" &&
        error.cause?.message === outcome, name);
    } else {
      assert.equal((await stop).service.status, "service_update_required", name);
    }
    assert.equal(removed, outcome === "bootout", name);
    assert.equal(existsSync(layout.lifecycle_lock_path), false);
  }
  writeJson(layout.configuration_path, fixture.configuration);
  rmSync(layout.manager_state_path);
}

async function assertStopManagerExit(fixture) {
  const { layout } = fixture;
  const manager = writeExplicitStoppedManagerState(fixture);
  const current = currentProcessIdentity();
  const reused = { ...manager, manager_pid: process.pid };
  assert.notEqual(reused.manager_process_identity, current);
  const stop = async (record, waitMs = 0, expectBootout = true) => {
    writeDesiredState(fixture, "running");
    writeJson(layout.manager_state_path, record);
    let loaded = true;
    const launchctl = ([action]) => {
      if (action === "print") return loaded ? stoppedJob(fixture) : { status: 113 };
      assert.equal(action, "bootout");
      assert(loaded, "one bootout");
      loaded = false;
      return { status: 0 };
    };
    try {
      return await stopCompanionService({ ...options, launchctl, waitMs });
    } finally {
      assert.equal(loaded, !expectBootout);
      assert.equal(JSON.parse(readFileSync(layout.desired_state_path)).desired_state, "stopped");
      assert.deepEqual(JSON.parse(readFileSync(layout.manager_state_path)), record);
      assert(!existsSync(layout.lifecycle_lock_path));
    }
  };
  // A different birth at the same PID ends the wait without signalling it.
  assert.equal((await stop(reused, 500)).service.status, "installed_stopped");
  assert.equal(currentProcessIdentity(), current);
  assert.equal((await stop(manager)).service.status, "installed_stopped");
  const timeout = { code: "companion_service_manager_stop_timeout" };
  await assert.rejects(stop({ ...reused, manager_process_identity: current }, 0, false), timeout);
  await assert.rejects(stop({ ...reused, manager_process_identity: [current] }, 0, false),
    { code: "companion_service_stopped_manager_unsettled" });
  const spawn = childProcess.spawnSync;
  const unavailable = mock.method(childProcess, "spawnSync", (command, args, opts) =>
    command === "/bin/ps" && args.at(-1) === String(process.ppid)
      ? { status: 1, stdout: "" } : spawn(command, args, opts));
  syncBuiltinESMExports();
  try {
    await assert.rejects(stop({ ...manager, manager_pid: process.ppid }, 0, false), timeout);
  } finally {
    unavailable.mock.restore();
    syncBuiltinESMExports();
  }

  // Disappearance of the old process never retires the recorded startup or lock.
  const pending = { ...reused, status: "starting", reason: "companion_service_runtime_starting" };
  const lock = managerLockFor(pending);
  writeJson(layout.manager_lock_path, lock);
  await assert.rejects(stop(pending), { code: "companion_service_stopped_manager_unsettled" });
  const unloaded = { ...options, launchctl: () => ({ status: 113 }), waitMs: 0 };
  const blocked = { code: "companion_service_stopped_manager_unsettled" };
  await assert.rejects(stopCompanionService(unloaded), blocked);
  await assert.rejects(startCompanionService(unloaded), blocked);
  await assert.rejects(uninstallCompanionService(unloaded), blocked);
  assert.deepEqual(JSON.parse(readFileSync(layout.manager_lock_path)), lock);
  assert.equal((await inspectCompanionPreservation(unloaded)).state.preservation_valid, false);
  rmSync(layout.manager_lock_path);
  assert.equal((await inspectCompanionService(unloaded)).start_available, false);
  rmSync(layout.manager_state_path);
}

async function assertStoppedEvidence(fixture) {
  const { layout } = fixture;
  const idle = stoppedJob(fixture);
  const active = stoppedJob(fixture, "active count = 1");
  const absent = { status: 113 };
  const readOnly = result => ({ ...options, waitMs: 0, launchctl: ([action]) => {
    assert.equal(action, "print");
    return result;
  } });
  for (const result of [idle, absent]) {
    const saved = await inspectCompanionPreservation(readOnly(result));
    assert.equal(saved.state.status, "installed_stopped");
    assert.equal(saved.state.preservation_valid, true);
  }
  for (const result of [active, stoppedJob(fixture, "active count = 0\npid = 42"),
    stoppedJob(fixture, ""), stoppedJob(fixture, "active count = 0\nactive count = 0"),
    { status: 1 }, { status: 113, error: new Error("unknown") }, { status: null, signal: "SIGTERM" }]) {
    const check = readOnly(result);
    const observed = publicCompanionServiceProjection(await inspectCompanionService(check));
    assert.equal(observed.status, "recovery_required");
    assert.equal(observed.start_available, false);
    assert.equal(observed.canonical_resume_available, false);
    assert.equal((await inspectCompanionPreservation(check)).state.preservation_valid, false);
    await assert.rejects(startCompanionService(check), { code: observed.reason });
    assert.equal(JSON.parse(readFileSync(layout.desired_state_path)).desired_state, "stopped");
  }
  for (const sequence of [[active, idle, idle], [absent, absent, { status: 1 }]]) {
    const saved = await inspectCompanionPreservation({ ...options, launchctl: () => sequence.shift() });
    assert.equal(saved.state.preservation_valid, false, "both outer observations must also be safe");
    assert.equal(sequence.length, 0);
  }
  writeJson(layout.manager_state_path, "malformed");
  assert.equal((await inspectCompanionPreservation(readOnly(absent))).state.preservation_valid, false);
  rmSync(layout.manager_state_path);
  for (const key of ["manager_lock_path", "runtime_manifest_path", "runtime_lock_path",
    "runtime_token_path", "runtime_access_path", "runtime_bridge_environment_path"]) {
    writeJson(layout[key], { residual: true });
    assert.equal((await inspectCompanionService(readOnly(absent))).start_available, false, key);
    assert.equal((await inspectCompanionPreservation(readOnly(absent))).state.preservation_valid, false, key);
    rmSync(layout[key]);
  }
  const foreign = { ...idle, stdout: idle.stdout.replace("program = ", "program = foreign-") };
  for (const result of [foreign, active, { status: 1 }]) {
    await assert.rejects(stopCompanionService(readOnly(result)),
      { code: "companion_service_stopped_job_unverifiable" });
  }
  for (const [exit, remaining] of [[1, active], [0, active], [0, idle], [0, { status: 1 }]]) {
    writeDesiredState(fixture, "running");
    let requested = false;
    const launchctl = ([action]) => {
      if (action === "print") return requested ? remaining : idle;
      assert.equal(action, "bootout");
      assert(!requested);
      requested = true;
      return { status: exit };
    };
    await assert.rejects(stopCompanionService({ ...options, launchctl, waitMs: 0 }),
      { code: "companion_service_stop_failed" });
    assert(requested);
    assert.equal(JSON.parse(readFileSync(layout.desired_state_path)).desired_state, "stopped");
    assert(!existsSync(layout.lifecycle_lock_path));
  }
}

async function assertInstalledLifecycle(node) {
  await families.checkpoint("install-rollback");
  let loaded = false;
  const launchAgentDirectory = path.join(home, "Library", "LaunchAgents");
  mkdirSync(launchAgentDirectory, { recursive: true, mode: 0o755 });
  chmodSync(launchAgentDirectory, 0o755);
  const launchAgentDirectoryMode = statSync(launchAgentDirectory).mode & 0o777;
  const launchctl = (args) => {
    if (args[0] === "bootstrap") loaded = true;
    if (args[0] === "bootout") loaded = false;
    return { status: args[0] === "print" ? (loaded ? 0 : 113) : 0 };
  };
  await assert.rejects(
    installCompanionService({
      ...options,
      nodePath: node.path,
      launchctl,
      waitMs: 1,
    }),
    (error) => error?.code === "companion_service_manager_state_unavailable",
  );
  assert.equal(loaded, false);
  assert.equal(
    statSync(launchAgentDirectory).mode & 0o777,
    launchAgentDirectoryMode,
  );
  assert.equal((await inspectCompanionService(options)).status, "not_installed");

  await families.checkpoint("stopped-maintenance");
  const stoppedFixture = writeInstalledServiceFixture({
    options,
    node,
    desiredState: "stopped",
  });
  await assertCooperativeStop(stoppedFixture);
  await assertStopJobTransition(stoppedFixture);
  await assertStoppedSourceUpdate(stoppedFixture);
  await assertStopManagerExit(stoppedFixture);
  await assertStoppedEvidence(stoppedFixture);
  const stoppedWhileLoaded = await inspectCompanionService({
    ...options,
    launchctl: () => stoppedJob(stoppedFixture),
  });
  assert.equal(stoppedWhileLoaded.status, "installed_stopped");
  assert.equal(stoppedWhileLoaded.desired_state, "stopped");
  assert.equal(stoppedWhileLoaded.runtime.verified, false);
  const stoppedProjection = publicCompanionServiceProjection(stoppedWhileLoaded);
  assert.equal(stoppedProjection.status, "installed_stopped");
  assert.equal(JSON.stringify(stoppedProjection).includes("desired-state.json"), false);
  const stopReplay = await stopCompanionService({ ...options, launchctl });
  assert.equal(stopReplay.result, "exact_replay");
  const stoppedMaintenance = await acquireCompanionServiceMaintenance({
    ...options,
    launchctl,
    operationId: "contract:stopped-service",
    allowAcquire: false,
  });
  assert.equal(stoppedMaintenance.acquired, false);
  assert.equal(stoppedMaintenance.reason, "companion_service_maintenance_not_required");
  assert.equal(existsSync(stoppedFixture.layout.maintenance_lease_path), false);

  const exactStoppedManagerState = writeExplicitStoppedManagerState(
    stoppedFixture,
  );
  const staleConfiguration = {
    ...stoppedFixture.configuration,
    service_source_fingerprint: "f".repeat(64),
  };
  writeJson(stoppedFixture.layout.configuration_path, staleConfiguration);
  const staleStopped = await inspectCompanionService({ ...options, launchctl });
  assert.equal(staleStopped.status, "service_update_required");
  assert.equal(staleStopped.reason, "companion_service_configuration_stale");
  assert.equal(staleStopped.checkout_relation, "exact");
  assert.equal(staleStopped.desired_state, "stopped");
  assert.equal(staleStopped.loaded, false);
  assert.equal(staleStopped.runtime.verified, false);
  const staleStop = await stopCompanionService({ ...options, launchctl });
  assert.equal(staleStop.service.status, "service_update_required");
  writeJson(stoppedFixture.layout.manager_state_path, { ...exactStoppedManagerState, status: "starting" });
  await assert.rejects(stopCompanionService({ ...options, launchctl }),
    { code: "companion_service_stopped_manager_unsettled" });
  writeJson(stoppedFixture.layout.manager_state_path, exactStoppedManagerState);
  const staleStoppedProjection = publicCompanionServiceProjection(staleStopped);
  const incompatibleReader = publicCompanionServiceProjection({ ...staleStopped,
    reason: "companion_service_configuration_version_stale" });
  assert.match(incompatibleReader.next_action, /Compare the loaded Operator client.*service status/u);
  assert.doesNotMatch(incompatibleReader.next_action, /reinstall|restart|log in/iu);
  assert.equal(staleStoppedProjection.status, "service_update_required");
  assert.equal(staleStoppedProjection.reason, "companion_service_configuration_stale");
  assert.equal(staleStoppedProjection.checkout_relation, "exact");
  const staleStoppedSerialized = JSON.stringify(staleStoppedProjection);
  for (const forbidden of [
    repositoryRoot,
    root,
    "desired_state",
    "loaded",
    "manager_pid",
    "supervisor_pid",
    "runtime_ownership",
    "maintenance_lease",
    "OPENAI_API_KEY",
    "provider_response",
    "model_output",
    "stdout",
    "stderr",
  ]) assert.equal(staleStoppedSerialized.includes(forbidden), false, forbidden);
  const staleStoppedMaintenance = await acquireCompanionServiceMaintenance({
    ...options,
    launchctl,
    operationId: "contract:stale-stopped-service",
  });
  assert.equal(staleStoppedMaintenance.acquired, false);
  assert.equal(staleStoppedMaintenance.lease, null);
  assert.equal(
    staleStoppedMaintenance.reason,
    "companion_service_maintenance_not_required",
  );
  assert.deepEqual(staleStoppedMaintenance.before, {
    status: "service_update_required",
    checkout_relation: "exact",
    service_identity: `sha256:${stoppedFixture.layout.service_identity}`,
  });
  assert.equal(existsSync(stoppedFixture.layout.maintenance_lease_path), false);

  writeJson(stoppedFixture.layout.configuration_path, {
    ...stoppedFixture.configuration,
    node_version: node.version === "v24.0.0" ? "v24.0.1" : "v24.0.0",
  });
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stopped-node-binding-stale",
  });
  writeJson(stoppedFixture.layout.configuration_path, staleConfiguration);

  writeDesiredState(stoppedFixture, "running");
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-running-service",
  });
  writeDesiredState(stoppedFixture, "stopped");

  loaded = true;
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-loaded-service",
  });
  loaded = false;

  const verifiedRuntime = await writeVerifiedRuntimeFixture(stoppedFixture);
  try {
    const staleStoppedWithRuntime = await inspectCompanionService({
      ...options,
      launchctl,
    });
    assert.equal(staleStoppedWithRuntime.runtime.verified, true);
    await assertMaintenanceUpdateRequired({
      options,
      launchctl,
      operationId: "contract:stale-stopped-verified-runtime",
    });
  } finally {
    await verifiedRuntime.close();
  }

  for (const [role, file] of [
    ["manifest", stoppedFixture.layout.runtime_manifest_path],
    ["token", stoppedFixture.layout.runtime_token_path],
    ["access", stoppedFixture.layout.runtime_access_path],
    ["lock", stoppedFixture.layout.runtime_lock_path],
    ["bridge-environment", stoppedFixture.layout.runtime_bridge_environment_path],
  ]) {
    writeFileSync(file, "residual-generation-material\n", { mode: 0o600 });
    await assertMaintenanceUpdateRequired({
      options,
      launchctl,
      operationId: `contract:stale-stopped-runtime-${role}-residue`,
    });
    rmSync(file, { force: true });
  }

  rmSync(stoppedFixture.layout.manager_state_path, { force: true });
  await assertMaintenanceNotRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-missing",
  });

  const historicalLiveManagerState = makeHistoricalLiveManagerState(
    stoppedFixture,
  );
  writeJson(
    stoppedFixture.layout.manager_state_path,
    historicalLiveManagerState,
  );
  // Interrupted shutdown can leave only a live record and its matching lock.
  // Without a verified residual runtime even explicit uninstall must preserve both.
  const retained = managerLockFor(historicalLiveManagerState);
  writeJson(stoppedFixture.layout.manager_lock_path, retained);
  for (const command of [stopCompanionService, uninstallCompanionService]) {
    await assert.rejects(command({ ...options, launchctl }), { code: "companion_service_stopped_manager_unsettled" });
    assert.deepEqual(JSON.parse(readFileSync(stoppedFixture.layout.manager_state_path)), historicalLiveManagerState);
    assert.deepEqual(JSON.parse(readFileSync(stoppedFixture.layout.manager_lock_path)), retained);
  }
  rmSync(stoppedFixture.layout.manager_lock_path);
  await assertMaintenanceNotRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-historical-live",
  });

  writeJson(stoppedFixture.layout.manager_state_path, {
    ...exactStoppedManagerState,
    manager_pid: process.pid,
    manager_process_identity: currentProcessIdentity(),
  });
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-current",
  });

  writeJson(stoppedFixture.layout.manager_state_path, {
    ...historicalLiveManagerState,
    supervisor_pid: process.pid,
    supervisor_process_identity: currentProcessIdentity(),
  });
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-supervisor-current",
  });

  await assertOwnedStaleRuntimeMaintenance({
    fixture: stoppedFixture,
    historicalLiveManagerState,
    options,
    launchctl,
  });

  writeFileSync(stoppedFixture.layout.manager_state_path, "not-json\n", {
    mode: 0o600,
  });
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-malformed",
  });
  writeJson(stoppedFixture.layout.manager_state_path, {
    ...exactStoppedManagerState,
    service_identity: "foreign-service",
  });
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-foreign",
  });
  writeJson(stoppedFixture.layout.manager_state_path, {
    ...exactStoppedManagerState,
    status: "starting",
  });
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-conflicting",
  });
  const { manager_process_identity: _omittedIdentity, ...ownershipIncomplete } =
    exactStoppedManagerState;
  writeJson(stoppedFixture.layout.manager_state_path, ownershipIncomplete);
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-ownership-incomplete",
  });
  writeJson(stoppedFixture.layout.manager_state_path, exactStoppedManagerState);

  const managerLock = {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 1,
    service_identity: stoppedFixture.configuration.service_identity,
    repository_fingerprint:
      stoppedFixture.configuration.repository_fingerprint,
    manager_id: "contract-active-manager-lock",
    owner_pid: process.pid,
    owner_process_identity: currentProcessIdentity(),
    acquired_at: new Date().toISOString(),
  };
  writeJson(stoppedFixture.layout.manager_lock_path, managerLock);
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-lock-active",
  });
  writeJson(stoppedFixture.layout.manager_lock_path, {});
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-lock-ambiguous",
  });
  writeJson(stoppedFixture.layout.manager_lock_path, {
    ...managerLock,
    manager_id: "contract-stale-manager-lock",
    owner_pid: 2_147_483_647,
    owner_process_identity: "d".repeat(64),
  });
  await assertMaintenanceNotRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-manager-lock-stale",
  });
  rmSync(stoppedFixture.layout.manager_lock_path, { force: true });

  writeJson(stoppedFixture.layout.maintenance_lease_path, {});
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-maintenance-ambiguous",
  });
  const maintenanceLease = {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 1,
    service_identity: stoppedFixture.configuration.service_identity,
    repository_fingerprint:
      stoppedFixture.configuration.repository_fingerprint,
    operation_id: "contract:stale-stopped-active-maintenance",
    owner_pid: process.pid,
    owner_process_identity: currentProcessIdentity(),
    pre_maintenance_desired_state: "stopped",
    acquired_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
  };
  writeJson(stoppedFixture.layout.maintenance_lease_path, maintenanceLease);
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-maintenance-active",
  });
  writeJson(stoppedFixture.layout.maintenance_lease_path, {
    ...maintenanceLease,
    operation_id: "contract:stale-stopped-maintenance-stale",
    owner_pid: 2_147_483_647,
    owner_process_identity: "a".repeat(64),
  });
  await assertMaintenanceUpdateRequired({
    options,
    launchctl,
    operationId: "contract:stale-stopped-maintenance-stale",
  });
  rmSync(stoppedFixture.layout.maintenance_lease_path, { force: true });

  writeJson(
    stoppedFixture.layout.configuration_path,
    stoppedFixture.configuration,
  );

  rmSync(stoppedFixture.layout.desired_state_path);
  const missingDesired = await inspectCompanionService({ ...options, launchctl });
  assert.equal(missingDesired.status, "ambiguous");
  assert.equal(missingDesired.reason, "companion_service_desired_state_missing");
  writeFileSync(stoppedFixture.layout.desired_state_path, "not-json\n", { mode: 0o600 });
  const malformedDesired = await inspectCompanionService({ ...options, launchctl });
  assert.equal(malformedDesired.status, "ambiguous");
  assert.equal(malformedDesired.reason, "companion_service_desired_state_invalid");
  await assert.rejects(
    uninstallCompanionService({ ...options, launchctl }),
    (error) => error?.code === "companion_service_desired_state_invalid",
  );
  writeFileSync(
    stoppedFixture.layout.desired_state_path,
    `${JSON.stringify({
      ...stoppedFixture.desiredState,
      repository_fingerprint: "f".repeat(64),
    })}\n`,
    { mode: 0o600 },
  );
  const foreignDesired = await inspectCompanionService({ ...options, launchctl });
  assert.equal(foreignDesired.status, "ambiguous");
  assert.equal(foreignDesired.reason, "companion_service_desired_state_conflict");
  writeFileSync(
    stoppedFixture.layout.desired_state_path,
    `${JSON.stringify(stoppedFixture.desiredState)}\n`,
    { mode: 0o600 },
  );
  const uninstalledFixture = await uninstallCompanionService({
    ...options,
    launchctl,
  });
  assert.equal(uninstalledFixture.service.status, "not_installed");
  assert.equal(existsSync(stoppedFixture.layout.desired_state_path), false);

  await families.checkpoint("stale-decommission");
  const staleDecommission = await runStaleCheckoutDecommissionContract({
    root,
    repositoryRoot,
    node,
  });

  await families.checkpoint("singleton");
  const singletonRoot = path.join(root, "singleton");
  const singletonHome = path.join(singletonRoot, "home");
  const repositoryA = makeServiceRepositoryFixture({
    root: singletonRoot,
    name: "repository-a",
    sourceRepository: repositoryRoot,
  });
  const repositoryB = makeServiceRepositoryFixture({
    root: singletonRoot,
    name: "repository-b",
    sourceRepository: repositoryRoot,
  });
  const productionA = {
    repositoryRoot: repositoryA,
    homeDirectory: singletonHome,
    environment: { ...process.env, HOME: singletonHome },
  };
  const productionB = {
    repositoryRoot: repositoryB,
    homeDirectory: singletonHome,
    environment: { ...process.env, HOME: singletonHome },
  };
  const serviceA = writeInstalledServiceFixture({
    options: productionA,
    node,
    desiredState: "running",
  });
  const serviceB = writeInstalledServiceFixture({
    options: productionB,
    node,
    desiredState: "stopped",
  });
  const foreignBefore = serviceMaterialFingerprint(serviceA.layout);
  const refusedCheckoutBefore = serviceMaterialFingerprint(serviceB.layout);
  await assert.rejects(
    installCompanionService({
      ...productionB,
      nodePath: node.path,
      launchctl,
      waitMs: 1,
    }),
    (error) => error?.code === "companion_service_other_checkout_conflict",
  );
  await assert.rejects(
    startCompanionService({ ...productionB, launchctl, waitMs: 1 }),
    (error) => error?.code === "companion_service_other_checkout_conflict",
  );
  assert.equal(serviceMaterialFingerprint(serviceA.layout), foreignBefore);
  assert.equal(
    serviceMaterialFingerprint(serviceB.layout),
    refusedCheckoutBefore,
  );

  writeFileSync(serviceA.layout.desired_state_path, "{}\n", { mode: 0o600 });
  await assert.rejects(
    startCompanionService({ ...productionB, launchctl, waitMs: 1 }),
    (error) => error?.code === "companion_service_other_checkout_ambiguous",
  );
  assert.equal(
    readFileSync(serviceA.layout.desired_state_path, "utf8"),
    "{}\n",
  );
  writeFileSync(
    serviceA.layout.desired_state_path,
    `${JSON.stringify(serviceA.desiredState)}\n`,
    { mode: 0o600 },
  );

  let isolatedLoaded = false;
  const isolatedLaunchctl = (args) => {
    if (args[0] === "bootstrap") isolatedLoaded = true;
    if (args[0] === "bootout") isolatedLoaded = false;
    return { status: args[0] === "print" ? (isolatedLoaded ? 0 : 113) : 0 };
  };
  await assert.rejects(
    installCompanionService({
      ...options,
      homeDirectory: singletonHome,
      nodePath: node.path,
      launchctl: isolatedLaunchctl,
      waitMs: 1,
    }),
    (error) => error?.code === "companion_service_manager_state_unavailable",
  );
  assert.equal(serviceMaterialFingerprint(serviceA.layout), foreignBefore);
  assert.equal(serviceB.desiredState.desired_state, "stopped");

  return {
    install_failure_exact_rollback: true,
    durable_stop_loaded_projection: true,
    desired_state_missing_malformed_and_foreign_refused: true,
    stopped_maintenance_noop: true,
    stale_source_exact_stopped_maintenance_noop: true,
    stale_node_binding_maintenance_refused: true,
    stale_source_running_loaded_runtime_and_residue_refused: true,
    stale_source_missing_and_historical_manager_state_noop: true,
    stale_source_live_and_conflicting_ownership_refused: true,
    stale_source_manager_lock_classified_without_mutation: true,
    stale_source_maintenance_requires_exact_none: true,
    stale_source_public_projection_unchanged: true,
    desired_state_exact_uninstall_cleanup: true,
    stale_checkout_decommission_cases: staleDecommission,
    production_singleton_foreign_install_and_start_refused: true,
    production_singleton_zero_foreign_mutation: true,
    test_scoped_service_singleton_exempt: true,
    existing_launch_agent_directory_mode_preserved: true,
  };
}

async function assertServiceSourceAndProjections(layout, node) {
  const coreSource = readFileSync(
    path.join(repositoryRoot, "plugins", "augnes-operator", "mcp", "companion-service-core.mjs"),
    "utf8",
  );
  for (const forbiddenImport of [
    "better-sqlite3",
    'from "next',
    "apps/augnes_apps",
    "node_modules",
  ]) assert.equal(coreSource.includes(forbiddenImport), false, forbiddenImport);
  assert.equal(
    coreSource.match(
      /"\/usr\/bin\/python3",\s*\[\s*"-I",\s*"-S",\s*"-c"/gu,
    )?.length,
    2,
  );
  const pythonIsolationRoot = path.join(root, "python-isolation");
  const pythonIsolationMarker = path.join(pythonIsolationRoot, "site-loaded");
  mkdirSync(pythonIsolationRoot, { recursive: true, mode: 0o700 });
  writeFileSync(
    path.join(pythonIsolationRoot, "sitecustomize.py"),
    `from pathlib import Path\nPath(${JSON.stringify(pythonIsolationMarker)}).write_text("loaded")\n`,
    { mode: 0o600 },
  );
  const isolatedPython = spawnSync(
    "/usr/bin/python3",
    ["-I", "-S", "-c", "pass"],
    {
      cwd: pythonIsolationRoot,
      encoding: "utf8",
      env: {
        PATH: "/usr/bin:/bin",
        PYTHONPATH: pythonIsolationRoot,
      },
    },
  );
  assert.equal(isolatedPython.status, 0, isolatedPython.stderr);
  assert.equal(existsSync(pythonIsolationMarker), false);
  const sampleConfiguration = {
    service_label: layout.service_label,
    node_path: node.path,
    manager_entry_path: path.join(repositoryRoot, "scripts", "augnes-companion-service.mjs"),
    configuration_path: layout.configuration_path,
    repository_root: repositoryRoot,
  };
  const plist = buildLaunchAgentPlist(sampleConfiguration);
  assert.match(plist, /<key>RunAtLoad<\/key>/u);
  assert.match(plist, /<key>KeepAlive<\/key>/u);
  assert.match(plist, /<key>ThrottleInterval<\/key>/u);
  assert.match(plist, /<key>SuccessfulExit<\/key>/u);
  for (const secretName of ["OPENAI_API_KEY", "token", "cookie", "nonce"]) {
    assert.equal(plist.includes(secretName), false);
  }

  const birthAttempt = createCompanionSupervisorAttemptDiagnostics();
  appendCompanionSupervisorAttemptOutput(birthAttempt, "birth-attempt-output");
  const birthFailure = snapshotCompanionSupervisorFailureProvenance({
    attempt: birthAttempt,
    failureOrigin: "child_birth_identity_unavailable",
    restartCount: 1,
  });
  assert.deepEqual(birthFailure, {
    failure_origin: "child_birth_identity_unavailable",
    child_exit_status: null,
    child_exit_signal_present: false,
    restart_count: 1,
    restart_reason: "companion_service_restart_backoff",
    attempt_tail_sha256: tailFingerprint("birth-attempt-output"),
  });

  const observedExitAttempt = createCompanionSupervisorAttemptDiagnostics();
  appendCompanionSupervisorAttemptOutput(observedExitAttempt, "observed-exit-output");
  observeCompanionSupervisorAttemptExit(observedExitAttempt, 17, null);
  const observedExitFailure = snapshotCompanionSupervisorFailureProvenance({
    attempt: observedExitAttempt,
    failureOrigin: "managed_child_exit_observed",
    restartCount: 2,
  });
  assert.equal(observedExitFailure.failure_origin, "managed_child_exit_observed");
  assert.equal(observedExitFailure.child_exit_status, 17);
  assert.equal(observedExitFailure.child_exit_signal_present, false);

  const observedSignalAttempt = createCompanionSupervisorAttemptDiagnostics();
  observeCompanionSupervisorAttemptExit(observedSignalAttempt, null, "SIGTERM");
  const observedSignalFailure = snapshotCompanionSupervisorFailureProvenance({
    attempt: observedSignalAttempt,
    failureOrigin: "managed_child_exit_observed",
    restartCount: 3,
  });
  assert.equal(observedSignalFailure.child_exit_status, null);
  assert.equal(observedSignalFailure.child_exit_signal_present, true);

  const identityLostAttempt = createCompanionSupervisorAttemptDiagnostics();
  const privateAttemptOutput = [
    "OPENAI_API_KEY=not-a-real-secret",
    "/private/example/home",
    "raw supervisor failure",
  ].join("\n");
  appendCompanionSupervisorAttemptOutput(identityLostAttempt, privateAttemptOutput);
  const identityLostFailure = snapshotCompanionSupervisorFailureProvenance({
    attempt: identityLostAttempt,
    failureOrigin: "managed_child_identity_lost",
    restartCount: 4,
  });
  assert.equal(identityLostFailure.child_exit_status, null);
  assert.equal(identityLostFailure.child_exit_signal_present, false);
  assert.equal(identityLostFailure.attempt_tail_sha256, tailFingerprint(privateAttemptOutput));
  const persistedFailure = JSON.stringify(identityLostFailure);
  for (const forbidden of [
    "OPENAI_API_KEY",
    "not-a-real-secret",
    "/private/example/home",
    "raw supervisor failure",
    "output_tail",
    "exit_observation",
  ]) assert.equal(persistedFailure.includes(forbidden), false, forbidden);

  const separateAttempt = createCompanionSupervisorAttemptDiagnostics();
  appendCompanionSupervisorAttemptOutput(separateAttempt, "separate-attempt-output");
  const separateFailure = snapshotCompanionSupervisorFailureProvenance({
    attempt: separateAttempt,
    failureOrigin: "managed_child_identity_lost",
    restartCount: 5,
  });
  assert.equal(
    separateFailure.attempt_tail_sha256,
    tailFingerprint("separate-attempt-output"),
  );
  assert.notEqual(
    separateFailure.attempt_tail_sha256,
    identityLostFailure.attempt_tail_sha256,
  );
  assert.deepEqual(
    readCompanionSupervisorFailureProvenance({
      unrelated_manager_state_field: true,
      supervisor_failure_provenance: observedExitFailure,
    }),
    observedExitFailure,
  );
  assert.equal(
    readCompanionSupervisorFailureProvenance({
      supervisor_failure_provenance: {
        ...observedExitFailure,
        raw_tail: "forbidden",
      },
    }),
    null,
  );

  await families.checkpoint("public-projection");
  const healthyObservation = {
    status: "live",
    checkout_relation: "exact",
    service_identity: "a".repeat(64),
    start_available: false,
    resume_available: true,
    reason: "companion_service_live",
  };
  assert.deepEqual(
    publicCompanionServiceProjection({
      ...healthyObservation,
      supervisor_failure_provenance: observedExitFailure,
    }),
    publicCompanionServiceProjection(healthyObservation),
  );
  assert.equal(
    JSON.stringify(publicCompanionServiceProjection(healthyObservation))
      .includes("supervisor_failure_provenance"),
    false,
  );
}

function createFixtureNodeVersionReuse(file, run) {
  const counts = { eligible_probes: 0, real_probes: 0, reused_probes: 0 };
  let saved = null, invalid = false;
  const refuse = () => { invalid = true; throw new Error("fixture_node_probe_input_changed"); };
  const identity = stat => {
    if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o111n) === 0n) refuse();
    // Access time changes when these bytes are read; all content, permission,
    // link, birth and inode identity fields remain binding.
    return [stat.dev, stat.ino, stat.mode, stat.nlink, stat.uid, stat.gid, stat.size,
      stat.mtimeNs, stat.ctimeNs, stat.birthtimeNs].join(":");
  };
  const observe = (contents = false) => {
    if (invalid) refuse();
    let fd;
    try {
      if (realpathSync(file) !== file) refuse();
      const before = identity(lstatSync(file, { bigint: true }));
      if (!contents) return { identity: before };
      fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      if (identity(fstatSync(fd, { bigint: true })) !== before) refuse();
      const sha256 = createHash("sha256").update(readFileSync(fd)).digest("hex");
      if (identity(fstatSync(fd, { bigint: true })) !== before || identity(lstatSync(file, { bigint: true })) !== before) refuse();
      return { identity: before, sha256 };
    } catch { refuse(); }
    finally { if (fd !== undefined) closeSync(fd); }
  };
  const exactOptions = options => options && Object.getPrototypeOf(options) === Object.prototype &&
    Object.keys(options).sort().join(",") === "encoding,env,timeout" && options.encoding === "utf8" && options.timeout === 2_000 &&
    options.env && Object.getPrototypeOf(options.env) === Object.prototype && Object.keys(options.env).length === 0;
  return {
    counts,
    run(command, args, options) {
      if (command !== file || !Array.isArray(args) || args.length !== 1 || args[0] !== "--version" || !exactOptions(options))
        return run(command, args, options);
      counts.eligible_probes++;
      if (saved) {
        if (observe().identity !== saved.identity) refuse();
        counts.reused_probes++;
        return structuredClone(saved.result);
      }
      const before = observe(true);
      counts.real_probes++;
      const result = run(command, args, options);
      if (observe().identity !== before.identity) refuse();
      if (!result.error && result.status === 0 && result.signal === null && typeof result.stdout === "string" && /^v[0-9]+\.[0-9]+\.[0-9]+\s*$/u.test(result.stdout))
        saved = { ...before, result: structuredClone(result) };
      return result;
    },
    verify() {
      if (invalid) refuse();
      if (saved) {
        const after = observe(true);
        if (after.identity !== saved.identity || after.sha256 !== saved.sha256) refuse();
      }
      return saved !== null;
    },
  };
}

function assertFixtureNodeVersionReuse() {
  const candidate = path.join(root, "version-probe-fixture"), source = "#!/bin/sh\nprintf 'v24.22.1\\n'\n";
  writeFileSync(candidate, source, { mode: 0o700 });
  const file = realpathSync(candidate);
  const options = { encoding: "utf8", timeout: 2_000, env: {} };
  let calls = 0;
  const reuse = createFixtureNodeVersionReuse(file, (...args) => { calls++; return originalSpawnSync(...args); });
  assert.equal(reuse.run(file, ["--version"], options).status, 0);
  assert.equal(reuse.run(file, ["--version"], options).status, 0);
  assert.equal(calls, 1);
  for (const [args, changedOptions] of [
    [["--version", "extra"], options], [["--version"], { ...options, env: { FIXTURE: "1" } }],
    [["--version"], { ...options, timeout: 1_999 }], [["--version"], { ...options, maxBuffer: 1024 }],
  ]) assert.equal(reuse.run(file, args, changedOptions).status, 0);
  const alias = `${file}-alias`; symlinkSync(file, alias);
  assert.equal(reuse.run(alias, ["--version"], options).status, 0);
  assert.equal(calls, 6); reuse.verify();
  writeFileSync(file, source.replace("24.22.1", "24.22.2"), { mode: 0o700 });
  assert.throws(() => reuse.run(file, ["--version"], options), /fixture_node_probe_input_changed/u);
  assert.throws(() => reuse.verify(), /fixture_node_probe_input_changed/u);
  const replacement = createFixtureNodeVersionReuse(file, originalSpawnSync);
  assert.equal(replacement.run(file, ["--version"], options).status, 0);
  renameSync(file, `${file}-old`); writeFileSync(file, source, { mode: 0o700 });
  assert.throws(() => replacement.run(file, ["--version"], options), /fixture_node_probe_input_changed/u);
  console.log(JSON.stringify({ case: "immutable-fixture-node-version-controls", status: "passed",
    exact_probe_reused: true, other_arguments_options_paths_fresh: true, changed_bytes_and_identity_refused: true }));
}

function writeInstalledServiceFixture({ options: fixtureOptions, node, desiredState }) {
  const layout = resolveCompanionServiceLayout(fixtureOptions);
  const configuration = {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 2,
    manager_version: 1,
    service_label: layout.service_label,
    service_identity: layout.service_identity,
    repository_root: layout.repository.realpath,
    repository_fingerprint: layout.repository.repository_fingerprint,
    repository_device: layout.repository.device,
    repository_inode: layout.repository.inode,
    repository_identity: layout.repository.durable_identity,
    node_path: node.path,
    node_version: node.version,
    manager_entry_path: path.join(
      layout.repository.realpath,
      "scripts",
      "augnes-companion-service.mjs",
    ),
    service_source_fingerprint: computeServiceSourceFingerprint(
      layout.repository.realpath,
    ),
    runtime_state_directory: layout.runtime_directory,
    runtime_home_directory: layout.test
      ? path.join(layout.test.root, "home")
      : layout.home,
    database_path: layout.test
      ? path.join(layout.test.root, "data", "augnes.db")
      : null,
    configuration_path: layout.configuration_path,
    launch_agent_path: layout.launch_agent_path,
    installed_at: new Date().toISOString(),
    test_scope: layout.test?.scope ?? null,
    test_root: layout.test?.root ?? null,
  };
  const desiredStateRecord = {
    contract: COMPANION_SERVICE_DESIRED_STATE_CONTRACT,
    schema_version: COMPANION_SERVICE_DESIRED_STATE_SCHEMA_VERSION,
    service_identity: configuration.service_identity,
    repository_fingerprint: configuration.repository_fingerprint,
    desired_state: desiredState,
    updated_at: new Date().toISOString(),
  };
  mkdirSync(layout.service_directory, { recursive: true, mode: 0o700 });
  mkdirSync(path.dirname(layout.launch_agent_path), {
    recursive: true,
    mode: 0o755,
  });
  writeFileSync(
    layout.configuration_path,
    `${JSON.stringify(configuration)}\n`,
    { mode: 0o600 },
  );
  writeFileSync(
    layout.desired_state_path,
    `${JSON.stringify(desiredStateRecord)}\n`,
    { mode: 0o600 },
  );
  writeFileSync(layout.launch_agent_path, buildLaunchAgentPlist(configuration), {
    mode: 0o600,
  });
  return { layout, configuration, desiredState: desiredStateRecord };
}

async function runStaleCheckoutDecommissionContract({
  root: fixtureRoot,
  repositoryRoot: fixtureRepositoryRoot,
  node,
}) {
  await families.checkpoint("decommission-start");
  const stateRoot = path.join(fixtureRoot, "stale-checkout-decommission");
  const makeOptions = (scope) => ({
    repositoryRoot: fixtureRepositoryRoot,
    homeDirectory: path.join(stateRoot, scope, "home"),
    environment: {
      ...process.env,
      AUGNES_COMPANION_SERVICE_TEST_MODE: "1",
      AUGNES_COMPANION_SERVICE_TEST_ROOT: stateRoot,
      AUGNES_COMPANION_SERVICE_TEST_SCOPE: scope,
    },
    testScope: scope,
  });
  const writeStaleFixture = ({
    scope,
    desiredState = "stopped",
    changed = "inode",
    overrides = {},
  }) => {
    const fixtureOptions = makeOptions(scope);
    const fixture = writeInstalledServiceFixture({
      options: fixtureOptions,
      node,
      desiredState,
    });
    const configuration = {
      ...fixture.configuration,
      schema_version: 1,
      ...(changed === "device"
        ? {
            repository_device: differentCanonicalStatIdentity(
              fixture.configuration.repository_device,
            ),
          }
        : {
            repository_inode: differentCanonicalStatIdentity(
              fixture.configuration.repository_inode,
            ),
          }),
      ...overrides,
    };
    delete configuration.repository_identity;
    writeJson(fixture.layout.configuration_path, configuration);
    return { ...fixture, options: fixtureOptions, configuration };
  };
  const makeLaunchctl = (
    initiallyLoaded = false,
    configuration = null,
    jobOverrides = {},
  ) => {
    let loaded = initiallyLoaded;
    const actions = [];
    return {
      actions,
      launchctl: (args) => {
        actions.push([...args]);
        if (args[0] === "bootout") loaded = false;
        if (args[0] === "bootstrap" || args[0] === "kickstart") loaded = true;
        if (args[0] !== "print") return { status: 0, stdout: "" };
        if (!loaded) return { status: 113, stdout: "" };
        assert.notEqual(configuration, null);
        const job = {
          label: configuration.service_label,
          path: configuration.launch_agent_path,
          program: configuration.node_path,
          arguments: [
            configuration.node_path,
            configuration.manager_entry_path,
            "run",
            "--config",
            configuration.configuration_path,
          ],
          working_directory: configuration.repository_root,
          ...jobOverrides,
        };
        return {
          status: 0,
          stdout: [
            `gui/${process.getuid()}/${job.label} = {`,
            `\tpath = ${job.path}`,
            `\tprogram = ${job.program}`,
            "\targuments = {",
            ...job.arguments.map((value) => `\t\t${value}`),
            "\t}",
            `\tworking directory = ${job.working_directory}`,
            "}",
            "",
          ].join("\n"),
        };
      },
    };
  };
  const assertStaleProjection = async (fixture, launchctl) => {
    const observation = await inspectCompanionService({
      ...fixture.options,
      launchctl,
    });
    assert.equal(observation.status, "recovery_required");
    assert.equal(observation.checkout_relation, "substituted_or_moved");
    assert.equal(
      observation.reason,
      "companion_service_checkout_identity_changed",
    );
    const projection = publicCompanionServiceProjection(observation);
    assert.equal(projection.start_available, false);
    assert.equal(projection.canonical_resume_available, false);
    assert.equal(
      projection.next_action,
      "Decommission the stale Companion service explicitly.",
    );
    const serialized = JSON.stringify(projection);
    for (const forbidden of [
      fixtureRepositoryRoot,
      fixtureRoot,
      fixture.configuration.node_path,
      fixture.configuration.manager_entry_path,
      "repository_device",
      "repository_inode",
      "configuration_path",
      "launch_agent_path",
      "manager_pid",
      "process_identity",
      "proxy_token",
      "OPENAI_API_KEY",
      "provider_response",
    ]) assert.equal(serialized.includes(forbidden), false, forbidden);
  };
  const assertDecommissionRefused = async ({
    fixture,
    launchctl,
    codes = ["companion_service_stale_checkout_decommission_refused"],
  }) => {
    const configurationBefore = existsSync(fixture.layout.configuration_path)
      ? readFileSync(fixture.layout.configuration_path, "utf8")
      : null;
    const plistBefore = existsSync(fixture.layout.launch_agent_path)
      ? readFileSync(fixture.layout.launch_agent_path, "utf8")
      : null;
    await assert.rejects(
      uninstallCompanionService({ ...fixture.options, launchctl }),
      (error) => codes.includes(error?.code),
    );
    if (configurationBefore !== null) {
      assert.equal(
        readFileSync(fixture.layout.configuration_path, "utf8"),
        configurationBefore,
      );
    }
    if (plistBefore !== null) {
      assert.equal(
        readFileSync(fixture.layout.launch_agent_path, "utf8"),
        plistBefore,
      );
    }
  };

  await families.checkpoint("decommission-inodeFixture");
  const inodeFixture = writeStaleFixture({ scope: "stale-inode-success" });
  assert.match(inodeFixture.configuration.repository_device, /^(?:0|[1-9][0-9]*)$/u);
  assert.match(inodeFixture.configuration.repository_inode, /^[1-9][0-9]*$/u);
  assert.equal(
    String(BigInt(inodeFixture.configuration.repository_device)),
    inodeFixture.configuration.repository_device,
  );
  assert.equal(
    String(BigInt(inodeFixture.configuration.repository_inode)),
    inodeFixture.configuration.repository_inode,
  );
  assert.notEqual(
    inodeFixture.configuration.repository_inode,
    inodeFixture.layout.repository.inode,
  );
  const inodeLaunchctl = makeLaunchctl();
  const unrelatedLaunchAgent = path.join(
    path.dirname(inodeFixture.layout.launch_agent_path),
    "com.example.unrelated.plist",
  );
  writeFileSync(unrelatedLaunchAgent, "unrelated\n", { mode: 0o600 });
  await assertStaleProjection(inodeFixture, inodeLaunchctl.launchctl);
  await assert.rejects(
    startCompanionService({
      ...inodeFixture.options,
      launchctl: inodeLaunchctl.launchctl,
      waitMs: 1,
    }),
    (error) => error?.code === "companion_service_recovery_refused",
  );
  await assert.rejects(
    stopCompanionService({
      ...inodeFixture.options,
      launchctl: inodeLaunchctl.launchctl,
      waitMs: 1,
    }),
    (error) => error?.code === "companion_service_stop_refused",
  );
  const inodeResult = await uninstallCompanionService({
    ...inodeFixture.options,
    launchctl: inodeLaunchctl.launchctl,
  });
  assert.equal(inodeResult.result, "changed");
  assert.equal(inodeResult.service.status, "not_installed");
  assert.equal(inodeResult.authority.runtime_lifecycle_effect, true);
  for (const [key, value] of Object.entries(inodeResult.authority)) {
    if (key !== "runtime_lifecycle_effect") assert.equal(value, false, key);
  }
  for (const file of [
    inodeFixture.layout.configuration_path,
    inodeFixture.layout.desired_state_path,
    inodeFixture.layout.manager_state_path,
    inodeFixture.layout.manager_lock_path,
    inodeFixture.layout.lifecycle_lock_path,
    inodeFixture.layout.maintenance_lease_path,
    inodeFixture.layout.launch_agent_path,
    inodeFixture.layout.runtime_manifest_path,
    inodeFixture.layout.runtime_token_path,
    inodeFixture.layout.runtime_access_path,
    inodeFixture.layout.runtime_lock_path,
    inodeFixture.layout.runtime_bridge_environment_path,
  ]) assert.equal(existsSync(file), false, file);
  assert.equal(readFileSync(unrelatedLaunchAgent, "utf8"), "unrelated\n");
  assert.equal(
    inodeLaunchctl.actions.some(([command]) =>
      command === "bootstrap" || command === "kickstart"
    ),
    false,
  );
  const inodeReplay = await uninstallCompanionService({
    ...inodeFixture.options,
    launchctl: inodeLaunchctl.launchctl,
  });
  assert.equal(inodeReplay.result, "exact_replay");

  await families.checkpoint("decommission-deviceFixture");
  const deviceFixture = writeStaleFixture({
    scope: "stale-device-success",
    changed: "device",
  });
  assert.equal(
    String(BigInt(deviceFixture.configuration.repository_device)),
    deviceFixture.configuration.repository_device,
  );
  assert.notEqual(
    deviceFixture.configuration.repository_device,
    deviceFixture.layout.repository.device,
  );
  const deviceLaunchctl = makeLaunchctl();
  await assertStaleProjection(deviceFixture, deviceLaunchctl.launchctl);
  assert.equal(
    (await uninstallCompanionService({
      ...deviceFixture.options,
      launchctl: deviceLaunchctl.launchctl,
    })).service.status,
    "not_installed",
  );

  await families.checkpoint("decommission-unstableSnapshotFixture");
  const unstableSnapshotFixture = writeStaleFixture({
    scope: "stale-live-snapshot-unstable",
  });
  writeExplicitStoppedManagerState(unstableSnapshotFixture);
  const unstableSnapshotLaunchctl = makeLaunchctl(
    true,
    unstableSnapshotFixture.configuration,
  );
  let unstableSnapshotAttempts = 0;
  await assert.rejects(
    uninstallCompanionService({
      ...unstableSnapshotFixture.options,
      launchctl: unstableSnapshotLaunchctl.launchctl,
      testStaleDecommissionStageHook: ({
        stage,
        snapshot_kind: snapshotKind,
      }) => {
        if (
          stage !== "live_snapshot_after_manager_state_a" ||
          snapshotKind !== "initial"
        ) return;
        unstableSnapshotAttempts += 1;
        const managerState = JSON.parse(readFileSync(
          unstableSnapshotFixture.layout.manager_state_path,
          "utf8",
        ));
        writeJson(unstableSnapshotFixture.layout.manager_state_path, {
          ...managerState,
          restart_count: managerState.restart_count + 1,
          updated_at: new Date(Date.now() + unstableSnapshotAttempts).toISOString(),
        });
      },
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused" &&
      error?.cause?.code === "live_snapshot_unstable",
  );
  assert.equal(unstableSnapshotAttempts, 3);
  assert.equal(
    unstableSnapshotLaunchctl.actions.some(([command]) => command === "bootout"),
    false,
  );
  assert.equal(
    existsSync(unstableSnapshotFixture.layout.stale_decommission_path),
    false,
  );
  assert.equal(
    existsSync(unstableSnapshotFixture.layout.configuration_path),
    true,
  );

  await families.checkpoint("decommission-immutableRaceFixture");
  const immutableRaceFixture = writeStaleFixture({
    scope: "stale-immutable-pre-effect-changed",
  });
  writeExplicitStoppedManagerState(immutableRaceFixture);
  const immutableRaceLaunchctl = makeLaunchctl(
    true,
    immutableRaceFixture.configuration,
  );
  await assert.rejects(
    uninstallCompanionService({
      ...immutableRaceFixture.options,
      launchctl: immutableRaceLaunchctl.launchctl,
      testStaleDecommissionStageHook: ({ stage }) => {
        if (stage !== "before_first_effect_revalidation") return;
        const desired = JSON.parse(readFileSync(
          immutableRaceFixture.layout.desired_state_path,
          "utf8",
        ));
        writeJson(immutableRaceFixture.layout.desired_state_path, {
          ...desired,
          updated_at: new Date(Date.now() + 1_000).toISOString(),
        });
      },
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused" &&
      error?.cause?.code === "immutable_material_changed",
  );
  assert.equal(
    immutableRaceLaunchctl.actions.some(([command]) => command === "bootout"),
    false,
  );
  assert.equal(existsSync(immutableRaceFixture.layout.configuration_path), true);
  assert.equal(existsSync(immutableRaceFixture.layout.stale_decommission_path), false);

  await families.checkpoint("decommission-launchJobRaceFixture");
  const launchJobRaceFixture = writeStaleFixture({
    scope: "stale-launch-job-pre-effect-changed",
  });
  writeExplicitStoppedManagerState(launchJobRaceFixture);
  const launchJobRaceBase = makeLaunchctl(
    true,
    launchJobRaceFixture.configuration,
  );
  let launchJobChanged = false;
  const launchJobRaceLaunchctl = (args) => {
    if (launchJobChanged && args[0] === "print") {
      return makeLaunchctl(
        true,
        launchJobRaceFixture.configuration,
        { program: "/usr/bin/false" },
      ).launchctl(args);
    }
    return launchJobRaceBase.launchctl(args);
  };
  await assert.rejects(
    uninstallCompanionService({
      ...launchJobRaceFixture.options,
      launchctl: launchJobRaceLaunchctl,
      testStaleDecommissionStageHook: ({ stage }) => {
        if (stage === "before_first_effect_revalidation") {
          launchJobChanged = true;
        }
      },
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused" &&
      error?.cause?.code === "launch_job_changed",
  );
  assert.equal(
    launchJobRaceBase.actions.some(([command]) => command === "bootout"),
    false,
  );
  assert.equal(existsSync(launchJobRaceFixture.layout.configuration_path), true);
  assert.equal(existsSync(launchJobRaceFixture.layout.stale_decommission_path), false);

  await families.checkpoint("decommission-ownershipRaceFixture");
  const ownershipRaceFixture = writeStaleFixture({
    scope: "stale-process-ownership-pre-effect-changed",
  });
  writeExplicitStoppedManagerState(ownershipRaceFixture);
  const ownershipRaceLaunchctl = makeLaunchctl(
    true,
    ownershipRaceFixture.configuration,
  );
  await assert.rejects(
    uninstallCompanionService({
      ...ownershipRaceFixture.options,
      launchctl: ownershipRaceLaunchctl.launchctl,
      testStaleDecommissionStageHook: ({ stage }) => {
        if (stage !== "before_first_effect_revalidation") return;
        const managerState = JSON.parse(readFileSync(
          ownershipRaceFixture.layout.manager_state_path,
          "utf8",
        ));
        writeJson(ownershipRaceFixture.layout.manager_state_path, {
          ...managerState,
          restart_count: managerState.restart_count + 1,
          updated_at: new Date(Date.now() + 1_000).toISOString(),
        });
      },
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused" &&
      error?.cause?.code === "process_ownership_changed",
  );
  assert.equal(
    ownershipRaceLaunchctl.actions.some(([command]) => command === "bootout"),
    false,
  );
  assert.equal(existsSync(ownershipRaceFixture.layout.configuration_path), true);
  assert.equal(existsSync(ownershipRaceFixture.layout.stale_decommission_path), false);

  const malformedPhysicalIdentities = [
    ["suffix", "repository_device", "123-changed"],
    ["negative", "repository_device", "-1"],
    ["positive-sign", "repository_device", "+1"],
    ["leading-space", "repository_device", " 1"],
    ["trailing-space", "repository_device", "1 "],
    ["nondecimal", "repository_device", "device"],
    ["empty", "repository_device", ""],
    ["leading-zero", "repository_device", "01"],
    ["zero-inode", "repository_inode", "0"],
    ["missing-device", "repository_device", undefined],
    ["missing-inode", "repository_inode", undefined],
  ];
  for (const [name, field, value] of malformedPhysicalIdentities) {
    await families.checkpoint("decommission-malformed-identity");
    const malformedFixture = writeStaleFixture({
      scope: `stale-malformed-physical-${name}`,
      overrides: { [field]: value },
    });
    await assertDecommissionRefused({
      fixture: malformedFixture,
      launchctl: makeLaunchctl().launchctl,
    });
  }

  await families.checkpoint("decommission-loadedFixture");
  const loadedFixture = writeStaleFixture({ scope: "stale-loaded-success" });
  writeExplicitStoppedManagerState(loadedFixture);
  const loadedLaunchctl = makeLaunchctl(
    true,
    loadedFixture.configuration,
  );
  assert.equal(
    (await uninstallCompanionService({
      ...loadedFixture.options,
      launchctl: loadedLaunchctl.launchctl,
    })).service.status,
    "not_installed",
  );
  assert.equal(
    loadedLaunchctl.actions.filter(([command]) => command === "bootout").length,
    1,
  );
  assert.deepEqual(
    loadedLaunchctl.actions.find(([command]) => command === "bootout"),
    ["bootout", `gui/${process.getuid()}/${loadedFixture.configuration.service_label}`],
  );

  await families.checkpoint("decommission-definitionFallbackFixture");
  const definitionFallbackFixture = writeStaleFixture({
    scope: "stale-loaded-definition-fd-fallback",
  });
  writeExplicitStoppedManagerState(definitionFallbackFixture);
  const definitionFallbackBase = makeLaunchctl(
    true,
    definitionFallbackFixture.configuration,
  );
  const definitionFallbackLaunchctl = (args) => {
    if (
      args[0] === "bootout" &&
      args[1] ===
        `gui/${process.getuid()}/${definitionFallbackFixture.configuration.service_label}`
    ) {
      definitionFallbackBase.actions.push([...args]);
      return { status: 64, stdout: "" };
    }
    if (
      args[0] === "bootout" &&
      args[1] === `gui/${process.getuid()}` &&
      typeof args[2] === "string"
    ) {
      const helper = readFileSync(args[2], "utf8");
      assert.equal(
        helper.includes(definitionFallbackFixture.configuration.service_label),
        true,
      );
      assert.equal(
        helper.includes(definitionFallbackFixture.configuration.manager_entry_path),
        false,
      );
      assert.equal(
        helper.includes(definitionFallbackFixture.configuration.repository_root),
        false,
      );
    }
    return definitionFallbackBase.launchctl(args);
  };
  assert.equal(
    (await uninstallCompanionService({
      ...definitionFallbackFixture.options,
      launchctl: definitionFallbackLaunchctl,
    })).service.status,
    "not_installed",
  );
  const definitionFallbackBootouts = definitionFallbackBase.actions.filter(
    ([command]) => command === "bootout",
  );
  assert.equal(definitionFallbackBootouts.length, 2);
  assert.deepEqual(definitionFallbackBootouts[0], [
    "bootout",
    `gui/${process.getuid()}/${definitionFallbackFixture.configuration.service_label}`,
  ]);
  assert.equal(definitionFallbackBootouts[1][0], "bootout");
  assert.equal(definitionFallbackBootouts[1][1], `gui/${process.getuid()}`);
  assert.equal(
    path.dirname(definitionFallbackBootouts[1][2]),
    definitionFallbackFixture.layout.service_directory,
  );
  assert.match(
    path.basename(definitionFallbackBootouts[1][2]),
    /^\.stale-decommission-launch-agent-[a-f0-9-]+\.plist$/u,
  );

  await families.checkpoint("decommission-bootoutRaceFixture");
  const bootoutRaceFixture = writeStaleFixture({
    scope: "stale-loaded-plist-swap-contained",
  });
  writeExplicitStoppedManagerState(bootoutRaceFixture);
  const bootoutRaceLaunchctl = makeLaunchctl(
    true,
    bootoutRaceFixture.configuration,
  );
  const foreignPlist = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<plist version=\"1.0\"><dict>",
    "<key>Label</key><string>com.example.unrelated</string>",
    "<key>ProgramArguments</key><array><string>/usr/bin/false</string></array>",
    "</dict></plist>",
    "",
  ].join("\n");
  const launchctlWithBootoutSwap = (args) => {
    if (args[0] === "bootout") {
      assert.deepEqual(args, [
        "bootout",
        `gui/${process.getuid()}/${bootoutRaceFixture.configuration.service_label}`,
      ]);
      writeFileSync(
        bootoutRaceFixture.layout.launch_agent_path,
        foreignPlist,
        { mode: 0o600 },
      );
    }
    return bootoutRaceLaunchctl.launchctl(args);
  };
  await assert.rejects(
    uninstallCompanionService({
      ...bootoutRaceFixture.options,
      launchctl: launchctlWithBootoutSwap,
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused",
  );
  assert.equal(
    readFileSync(bootoutRaceFixture.layout.launch_agent_path, "utf8"),
    foreignPlist,
  );

  await families.checkpoint("decommission-staleMaintenanceFixture");
  const staleMaintenanceFixture = writeStaleFixture({
    scope: "stale-maintenance-success",
  });
  writeJson(staleMaintenanceFixture.layout.maintenance_lease_path, {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 1,
    service_identity: staleMaintenanceFixture.configuration.service_identity,
    repository_fingerprint:
      staleMaintenanceFixture.configuration.repository_fingerprint,
    operation_id: "contract:stale-decommission-expired-maintenance",
    owner_pid: 2_147_483_647,
    owner_process_identity: "a".repeat(64),
    pre_maintenance_desired_state: "stopped",
    acquired_at: new Date(Date.now() - 120_000).toISOString(),
    expires_at: new Date(Date.now() - 60_000).toISOString(),
  });
  assert.equal(
    (await uninstallCompanionService({
      ...staleMaintenanceFixture.options,
      launchctl: makeLaunchctl().launchctl,
    })).service.status,
    "not_installed",
  );

  await families.checkpoint("decommission-movedRootFixture");
  const movedRootFixture = writeStaleFixture({
    scope: "stale-moved-root-refused",
    overrides: {
      repository_root: path.join(fixtureRoot, "moved-repository"),
      manager_entry_path: path.join(
        fixtureRoot,
        "moved-repository",
        "scripts",
        "augnes-companion-service.mjs",
      ),
    },
  });
  await assertDecommissionRefused({
    fixture: movedRootFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-foreignIdentityFixture");
  const foreignIdentityFixture = writeStaleFixture({
    scope: "stale-foreign-identity-refused",
    overrides: { service_identity: "f".repeat(64) },
  });
  await assertDecommissionRefused({
    fixture: foreignIdentityFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-foreignRepositoryFixture");
  const foreignRepositoryFixture = writeStaleFixture({
    scope: "stale-foreign-repository-refused",
    overrides: { repository_fingerprint: "e".repeat(64) },
  });
  await assertDecommissionRefused({
    fixture: foreignRepositoryFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-modifiedPlistFixture");
  const modifiedPlistFixture = writeStaleFixture({
    scope: "stale-modified-plist-refused",
  });
  writeFileSync(
    modifiedPlistFixture.layout.launch_agent_path,
    `${buildLaunchAgentPlist(modifiedPlistFixture.configuration)}<!-- changed -->\n`,
    { mode: 0o600 },
  );
  await assertDecommissionRefused({
    fixture: modifiedPlistFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-missingConfigurationFixture");
  const missingConfigurationFixture = writeStaleFixture({
    scope: "stale-missing-configuration-refused",
  });
  rmSync(missingConfigurationFixture.layout.configuration_path);
  await assertDecommissionRefused({
    fixture: missingConfigurationFixture,
    launchctl: makeLaunchctl().launchctl,
    codes: ["companion_service_uninstall_refused"],
  });

  await families.checkpoint("decommission-missingDesiredFixture");
  const missingDesiredFixture = writeStaleFixture({
    scope: "stale-missing-desired-refused",
  });
  rmSync(missingDesiredFixture.layout.desired_state_path);
  await assertDecommissionRefused({
    fixture: missingDesiredFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-ambiguousMaintenanceFixture");
  const ambiguousMaintenanceFixture = writeStaleFixture({
    scope: "stale-ambiguous-maintenance-refused",
  });
  writeJson(ambiguousMaintenanceFixture.layout.maintenance_lease_path, {});
  await assertDecommissionRefused({
    fixture: ambiguousMaintenanceFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-activeMaintenanceFixture");
  const activeMaintenanceFixture = writeStaleFixture({
    scope: "stale-active-maintenance-refused",
  });
  writeJson(activeMaintenanceFixture.layout.maintenance_lease_path, {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 1,
    service_identity: activeMaintenanceFixture.configuration.service_identity,
    repository_fingerprint:
      activeMaintenanceFixture.configuration.repository_fingerprint,
    operation_id: "contract:stale-decommission-active-maintenance",
    owner_pid: process.pid,
    owner_process_identity: currentProcessIdentity(),
    pre_maintenance_desired_state: "stopped",
    acquired_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  await assertDecommissionRefused({
    fixture: activeMaintenanceFixture,
    launchctl: makeLaunchctl().launchctl,
    codes: ["companion_service_maintenance_active"],
  });

  await families.checkpoint("decommission-ambiguousManagerFixture");
  const ambiguousManagerFixture = writeStaleFixture({
    scope: "stale-ambiguous-manager-refused",
  });
  writeJson(ambiguousManagerFixture.layout.manager_state_path, {});
  await assertDecommissionRefused({
    fixture: ambiguousManagerFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-ambiguousRuntimeFixture");
  const ambiguousRuntimeFixture = writeStaleFixture({
    scope: "stale-ambiguous-runtime-refused",
  });
  writeJson(ambiguousRuntimeFixture.layout.runtime_manifest_path, {});
  await assertDecommissionRefused({
    fixture: ambiguousRuntimeFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-changedBirthFixture");
  const changedBirthFixture = writeStaleFixture({
    scope: "stale-process-birth-refused",
  });
  writeJson(changedBirthFixture.layout.manager_state_path, {
    ...writeExplicitStoppedManagerState(changedBirthFixture),
    manager_pid: process.pid,
    manager_process_identity: "0".repeat(64),
  });
  await assertDecommissionRefused({
    fixture: changedBirthFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-matchingForeignProcessFixture");
  const matchingForeignProcessFixture = writeStaleFixture({
    scope: "stale-matching-foreign-process-refused",
  });
  const matchingForeignState = writeExplicitStoppedManagerState(
    matchingForeignProcessFixture,
  );
  writeJson(matchingForeignProcessFixture.layout.manager_state_path, {
    ...matchingForeignState,
    manager_pid: process.pid,
    manager_process_identity: currentProcessIdentity(),
  });
  await assertDecommissionRefused({
    fixture: matchingForeignProcessFixture,
    launchctl: makeLaunchctl().launchctl,
  });
  assert.doesNotThrow(() => process.kill(process.pid, 0));

  await families.checkpoint("decommission-foreignLoadedJobFixture");
  const foreignLoadedJobFixture = writeStaleFixture({
    scope: "stale-foreign-loaded-job-refused",
  });
  writeExplicitStoppedManagerState(foreignLoadedJobFixture);
  const foreignLoadedJobLaunchctl = makeLaunchctl(
    true,
    foreignLoadedJobFixture.configuration,
    { program: "/usr/bin/false" },
  );
  await assertDecommissionRefused({
    fixture: foreignLoadedJobFixture,
    launchctl: foreignLoadedJobLaunchctl.launchctl,
  });
  assert.equal(
    foreignLoadedJobLaunchctl.actions.some(([command]) => command === "bootout"),
    false,
  );

  await families.checkpoint("decommission-serviceSymlinkFixture");
  const serviceSymlinkFixture = writeStaleFixture({
    scope: "stale-service-parent-symlink-refused",
  });
  const serviceSymlinkTarget = `${serviceSymlinkFixture.layout.service_directory}-target`;
  renameSync(serviceSymlinkFixture.layout.service_directory, serviceSymlinkTarget);
  symlinkSync(serviceSymlinkTarget, serviceSymlinkFixture.layout.service_directory);
  await assertDecommissionRefused({
    fixture: serviceSymlinkFixture,
    launchctl: makeLaunchctl().launchctl,
  });
  assert.equal(existsSync(path.join(serviceSymlinkTarget, "service.json")), true);

  await families.checkpoint("decommission-runtimeSymlinkFixture");
  const runtimeSymlinkFixture = writeStaleFixture({
    scope: "stale-runtime-parent-symlink-refused",
  });
  const runtimeSymlinkTarget = `${runtimeSymlinkFixture.layout.runtime_directory}-target`;
  mkdirSync(runtimeSymlinkTarget, { recursive: true, mode: 0o700 });
  symlinkSync(runtimeSymlinkTarget, runtimeSymlinkFixture.layout.runtime_directory);
  await assertDecommissionRefused({
    fixture: runtimeSymlinkFixture,
    launchctl: makeLaunchctl().launchctl,
  });

  await families.checkpoint("decommission-launchParentSymlinkFixture");
  const launchParentSymlinkFixture = writeStaleFixture({
    scope: "stale-launch-parent-symlink-refused",
  });
  const launchParent = path.dirname(
    launchParentSymlinkFixture.layout.launch_agent_path,
  );
  const launchParentTarget = `${launchParent}-target`;
  renameSync(launchParent, launchParentTarget);
  symlinkSync(launchParentTarget, launchParent);
  await assertDecommissionRefused({
    fixture: launchParentSymlinkFixture,
    launchctl: makeLaunchctl().launchctl,
  });
  assert.equal(
    existsSync(path.join(
      launchParentTarget,
      path.basename(launchParentSymlinkFixture.layout.launch_agent_path),
    )),
    true,
  );

  const replaySteps = [
    "journal",
    "bootout",
    "configuration",
    "desired_state",
    "launch_agent",
    "manager_state",
    "manager_lock",
    "maintenance_lease",
    "runtime_manifest",
    "runtime_token",
    "runtime_access",
    "runtime_lock",
    "runtime_bridge_environment",
  ];
  for (const [index, step] of replaySteps.entries()) {
    await families.checkpoint("decommission-replay");
    const fixture = writeStaleFixture({
      scope: `stale-replay-${index}-${step.replaceAll("_", "-")}`,
    });
    const fixtureLaunchctl = makeLaunchctl();
    await assert.rejects(
      uninstallCompanionService({
        ...fixture.options,
        launchctl: fixtureLaunchctl.launchctl,
        testFaultAfterStep: step,
      }),
      (error) =>
        error?.code === "companion_service_stale_decommission_test_fault",
    );
    const interrupted = await inspectCompanionService({
      ...fixture.options,
      launchctl: fixtureLaunchctl.launchctl,
    });
    assert.equal(interrupted.status, "recovery_required");
    assert.equal(
      interrupted.reason,
      step === "bootout"
        ? "companion_service_checkout_identity_changed"
        : "companion_service_stale_decommission_incomplete",
    );
    const interruptedProjection = JSON.stringify(
      publicCompanionServiceProjection(interrupted),
    );
    for (const forbidden of [
      fixtureRepositoryRoot,
      fixtureRoot,
      fixture.configuration.node_path,
      fixture.configuration.manager_entry_path,
      "manager_pid",
      "process_identity",
    ]) assert.equal(interruptedProjection.includes(forbidden), false, forbidden);
    await assert.rejects(
      startCompanionService({
        ...fixture.options,
        launchctl: fixtureLaunchctl.launchctl,
        waitMs: 1,
      }),
      (error) => error?.code === "companion_service_recovery_refused",
    );
    const actionsBeforeInstallRefusal = fixtureLaunchctl.actions.length;
    await assert.rejects(
      installCompanionService({
        ...fixture.options,
        nodePath: node.path,
        launchctl: fixtureLaunchctl.launchctl,
        waitMs: 1,
      }),
      (error) => error?.code === (
        step === "bootout"
          ? "companion_service_installation_conflict"
          : "companion_service_stale_decommission_incomplete"
      ),
    );
    assert.equal(
      fixtureLaunchctl.actions
        .slice(actionsBeforeInstallRefusal)
        .some(([command]) => command === "bootstrap" || command === "kickstart"),
      false,
      step,
    );
    const replayed = await uninstallCompanionService({
      ...fixture.options,
      launchctl: fixtureLaunchctl.launchctl,
    });
    assert.equal(replayed.service.status, "not_installed", step);
  }

  await families.checkpoint("decommission-liveMutationReplayFixture");
  const liveMutationReplayFixture = writeStaleFixture({
    scope: "stale-live-mutation-before-journal-replay",
  });
  writeExplicitStoppedManagerState(liveMutationReplayFixture);
  const liveMutationLaunchctl = makeLaunchctl(
    true,
    liveMutationReplayFixture.configuration,
  );
  await assert.rejects(
    uninstallCompanionService({
      ...liveMutationReplayFixture.options,
      launchctl: liveMutationLaunchctl.launchctl,
      testFaultAfterStep: "bootout",
    }),
    (error) =>
      error?.code === "companion_service_stale_decommission_test_fault",
  );
  assert.equal(
    existsSync(liveMutationReplayFixture.layout.stale_decommission_path),
    false,
  );
  writeExplicitStoppedManagerState(liveMutationReplayFixture);
  assert.equal(
    (await uninstallCompanionService({
      ...liveMutationReplayFixture.options,
      launchctl: liveMutationLaunchctl.launchctl,
    })).service.status,
    "not_installed",
  );

  await families.checkpoint("decommission-unlinkSwapFixture");
  const unlinkSwapFixture = writeStaleFixture({
    scope: "stale-unlink-swap-refused",
  });
  const unlinkSwapLaunchctl = makeLaunchctl();
  await assert.rejects(
    uninstallCompanionService({
      ...unlinkSwapFixture.options,
      launchctl: unlinkSwapLaunchctl.launchctl,
      testFaultAfterStep: "journal",
    }),
    (error) =>
      error?.code === "companion_service_stale_decommission_test_fault",
  );
  const originalConfigurationText = readFileSync(
    unlinkSwapFixture.layout.configuration_path,
    "utf8",
  );
  const displacedConfigurationPath = path.join(
    unlinkSwapFixture.layout.service_directory,
    "service-original.json",
  );
  let swapped = false;
  await assert.rejects(
    uninstallCompanionService({
      ...unlinkSwapFixture.options,
      launchctl: unlinkSwapLaunchctl.launchctl,
      testBeforeUnlink: ({ material_key: materialKey, file }) => {
        if (materialKey !== "configuration" || swapped) return;
        swapped = true;
        renameSync(file, displacedConfigurationPath);
        writeFileSync(file, "foreign replacement\n", { mode: 0o600 });
      },
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused",
  );
  assert.equal(swapped, true);
  assert.equal(
    readFileSync(unlinkSwapFixture.layout.configuration_path, "utf8"),
    "foreign replacement\n",
  );
  assert.equal(
    readFileSync(displacedConfigurationPath, "utf8"),
    originalConfigurationText,
  );

  await families.checkpoint("decommission-ancestorSwapFixture");
  const ancestorSwapFixture = writeStaleFixture({
    scope: "stale-ancestor-swap-contained",
  });
  const ancestorSwapLaunchctl = makeLaunchctl();
  await assert.rejects(
    uninstallCompanionService({
      ...ancestorSwapFixture.options,
      launchctl: ancestorSwapLaunchctl.launchctl,
      testFaultAfterStep: "journal",
    }),
    (error) =>
      error?.code === "companion_service_stale_decommission_test_fault",
  );
  const displacedServiceDirectory =
    `${ancestorSwapFixture.layout.service_directory}-displaced`;
  let ancestorSwapped = false;
  await assert.rejects(
    uninstallCompanionService({
      ...ancestorSwapFixture.options,
      launchctl: ancestorSwapLaunchctl.launchctl,
      testBeforeUnlink: ({ material_key: materialKey }) => {
        if (materialKey !== "configuration" || ancestorSwapped) return;
        ancestorSwapped = true;
        renameSync(
          ancestorSwapFixture.layout.service_directory,
          displacedServiceDirectory,
        );
        mkdirSync(ancestorSwapFixture.layout.service_directory, {
          recursive: true,
          mode: 0o700,
        });
        writeFileSync(
          ancestorSwapFixture.layout.configuration_path,
          "foreign ancestor replacement\n",
          { mode: 0o600 },
        );
      },
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused",
  );
  assert.equal(ancestorSwapped, true);
  assert.equal(
    readFileSync(ancestorSwapFixture.layout.configuration_path, "utf8"),
    "foreign ancestor replacement\n",
  );
  assert.equal(
    existsSync(path.join(displacedServiceDirectory, "service.json")),
    false,
  );

  await families.checkpoint("decommission-internalSwapFixture");
  const internalSwapFixture = writeStaleFixture({
    scope: "stale-helper-internal-swap-refused",
  });
  const internalSwapLaunchctl = makeLaunchctl();
  await assert.rejects(
    uninstallCompanionService({
      ...internalSwapFixture.options,
      launchctl: internalSwapLaunchctl.launchctl,
      testFaultAfterStep: "journal",
    }),
    (error) =>
      error?.code === "companion_service_stale_decommission_test_fault",
  );
  await assert.rejects(
    uninstallCompanionService({
      ...internalSwapFixture.options,
      launchctl: internalSwapLaunchctl.launchctl,
      testSwapInsideUnlinkMaterial: "configuration",
    }),
    (error) =>
      error?.code === "companion_service_stale_checkout_decommission_refused",
  );
  assert.equal(
    readFileSync(internalSwapFixture.layout.configuration_path, "utf8"),
    "foreign helper replacement\n",
  );
  assert.equal(
    readdirSync(internalSwapFixture.layout.service_directory).some((name) =>
      name.startsWith(".stale-decommission-quarantine-") &&
      name.endsWith(".expected")
    ),
    true,
  );

  await families.checkpoint("decommission-substitutedJournalFixture");
  const substitutedJournalFixture = writeStaleFixture({
    scope: "stale-substituted-journal-refused",
  });
  await assert.rejects(
    uninstallCompanionService({
      ...substitutedJournalFixture.options,
      launchctl: makeLaunchctl().launchctl,
      testFaultAfterStep: "journal",
    }),
    (error) =>
      error?.code === "companion_service_stale_decommission_test_fault",
  );
  const substitutedJournal = JSON.parse(readFileSync(
    substitutedJournalFixture.layout.stale_decommission_path,
    "utf8",
  ));
  writeJson(substitutedJournalFixture.layout.stale_decommission_path, {
    ...substitutedJournal,
    repository_fingerprint: "d".repeat(64),
  });
  const substitutedJournalObservation = await inspectCompanionService({
    ...substitutedJournalFixture.options,
    launchctl: makeLaunchctl().launchctl,
  });
  assert.equal(substitutedJournalObservation.status, "ambiguous");
  assert.equal(
    substitutedJournalObservation.reason,
    "companion_service_stale_decommission_record_conflict",
  );
  await assert.rejects(
    uninstallCompanionService({
      ...substitutedJournalFixture.options,
      launchctl: makeLaunchctl().launchctl,
    }),
    (error) => error?.code === "companion_service_uninstall_refused",
  );
  assert.equal(
    existsSync(substitutedJournalFixture.layout.configuration_path),
    true,
  );

  await families.checkpoint("decommission-malformedParentJournalFixture");
  const malformedParentJournalFixture = writeStaleFixture({
    scope: "stale-malformed-parent-journal-refused",
  });
  await assert.rejects(
    uninstallCompanionService({
      ...malformedParentJournalFixture.options,
      launchctl: makeLaunchctl().launchctl,
      testFaultAfterStep: "journal",
    }),
    (error) =>
      error?.code === "companion_service_stale_decommission_test_fault",
  );
  const malformedParentJournal = JSON.parse(readFileSync(
    malformedParentJournalFixture.layout.stale_decommission_path,
    "utf8",
  ));
  writeJson(malformedParentJournalFixture.layout.stale_decommission_path, {
    ...malformedParentJournal,
    materials: {
      ...malformedParentJournal.materials,
      configuration: {
        ...malformedParentJournal.materials.configuration,
        parent: {
          ...malformedParentJournal.materials.configuration.parent,
          device: "01",
        },
      },
    },
  });
  const malformedParentObservation = await inspectCompanionService({
    ...malformedParentJournalFixture.options,
    launchctl: makeLaunchctl().launchctl,
  });
  assert.equal(malformedParentObservation.status, "ambiguous");
  assert.equal(
    malformedParentObservation.reason,
    "companion_service_stale_decommission_record_conflict",
  );

  return {
    exact_uninstall_unchanged: true,
    installed_stat_identity_shape_required: true,
    test_only_physical_identity_override_is_closed_and_non_persistent: true,
    malformed_installed_stat_identities_refused: true,
    inode_and_device_replacement_decommissioned: true,
    moved_root_refused: true,
    stale_start_stop_and_resume_authority_denied: true,
    foreign_identity_and_repository_refused: true,
    modified_plist_refused: true,
    missing_configuration_or_desired_state_refused: true,
    active_and_ambiguous_maintenance_refused: true,
    ambiguous_manager_and_runtime_refused: true,
    changed_process_birth_identity_refused: true,
    matching_birth_foreign_process_untouched: true,
    loaded_job_identity_bound_beyond_label: true,
    loaded_job_bootout_uses_authenticated_label_target: true,
    loaded_job_definition_fallback_uses_decommission_only_helper: true,
    service_runtime_and_launch_parent_symlinks_refused: true,
    interrupted_cleanup_replayable_at_every_step: true,
    incomplete_decommission_install_and_start_refused: true,
    pre_journal_live_mutation_remains_replayable: true,
    semantically_changed_live_snapshot_refused_after_three_attempts: true,
    immutable_material_change_refused_before_effect: true,
    launch_job_change_refused_before_effect: true,
    process_ownership_change_refused_before_effect: true,
    descriptor_relative_unlink_swap_refused: true,
    descriptor_relative_ancestor_swap_contained: true,
    helper_internal_swap_foreign_replacement_survives: true,
    substituted_decommission_journal_refused: true,
    malformed_journal_stat_identity_refused: true,
    unrelated_launch_agent_untouched: true,
    no_manager_or_runtime_spawned: true,
    exact_cleanup_and_replay: true,
    public_private_fields: 0,
    execution_semantic_provider_publication_authority: 0,
  };
}

function makeServiceRepositoryFixture({ root: fixtureRoot, name, sourceRepository }) {
  const repository = path.join(fixtureRoot, name);
  const sources = [
    "scripts/augnes-companion-service.mjs",
    "plugins/augnes-operator/mcp/companion-service-core.mjs",
    "plugins/augnes-operator/mcp/checkout-identity.mjs",
    "plugins/augnes-operator/mcp/checkout-identity-darwin.py",
    "plugins/augnes-operator/mcp/node-runtime-policy.mjs",
  ];
  for (const relativePath of sources) {
    const destination = path.join(repository, relativePath);
    mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
    copyFileSync(path.join(sourceRepository, relativePath), destination);
  }
  return realpathSync(repository);
}

async function assertInstalledAccessDiagnostics() {
  // Exercise the command with isolated existing test-owner paths and controlled
  // service/read/process boundaries. No live issuer, service, listener or DB.
  const accessEnvironment = buildCanonicalChildEnvironment({ temporaryRoot: root });
  const paths = resolveRuntimePaths({ environment: accessEnvironment });
  const manifest = { generation_id: "test-generation", effective_url: "http://127.0.0.1:3000" };
  const service = {
    status: "live", checkout_relation: "exact",
    runtime: { verified: true, generation_id: manifest.generation_id },
    configuration: {
      runtime_home_directory: accessEnvironment.HOME,
      runtime_state_directory: paths.directory,
      database_path: paths.local.database_path,
    },
  };
  const sensitive = `test-only-secret-${randomUUID()}`;
  const privateMaterial = `${root}/private-${sensitive}`;
  const valid = {
    ok: true, workspace_id: "workspace:test", project_id: "project:test",
    operator_id: "operator:local-review", bootstrap_token: sensitive,
    expires_at: "2099-01-01T00:00:00.000Z",
  };
  const success = { pid: 123, status: 0, signal: null, stdout: JSON.stringify(valid), stderr: "" };
  const rootBefore = readdirSync(root, { recursive: true }).sort();
  let cases = 0;
  const invoke = async ({ outcome = success, overrides = {}, environmentOverride = {} } = {}) => {
    const calls = [];
    let simulatedCredentialWrites = 0;
    const dependencies = {
      inspectCompanionService: async () => { calls.push("service"); return service; },
      readVerifiedRuntimeStatus: async () => { calls.push("binding"); return { verified: true, manifest }; },
      fetch: async (url, options) => {
        calls.push("profile");
        assert.equal(url, `${manifest.effective_url}/api/vnext/operator/session`);
        assert.equal(options.redirect, "error");
        assert(options.signal instanceof AbortSignal);
        return new Response(null, { status: 401, headers: { "Augnes-Local-Review-Profile": "companion_first_work_v1" } });
      },
      spawnSync: (executable, args, options) => {
        calls.push("issuer");
        assert.equal(executable, process.execPath);
        assert.deepEqual(args, ["--import", "tsx", path.join(repositoryRoot, "scripts/issue-vnext-local-review-access.ts")]);
        assert.equal(options.env.AUGNES_DB_PATH, paths.local.database_path);
        assert.equal(options.maxBuffer, 64 * 1024);
        assert.equal(options.encoding, "utf8");
        // Some failures occur after a credential write. Reporting must neither
        // repeat it nor pretend it was rolled back.
        simulatedCredentialWrites += 1;
        if (outcome instanceof Error) throw outcome;
        return outcome;
      },
      ...overrides,
    };
    const output = [];
    const capture = mock.method(console, "log", line => output.push(JSON.parse(line)));
    let exit;
    try { exit = await runRuntimeSupervisorCli(["access"], { ...accessEnvironment, ...environmentOverride }, dependencies); }
    finally { capture.mock.restore(); }
    assert.equal(output.length, 1, "one command response only");
    assert.equal(simulatedCredentialWrites, calls.includes("issuer") ? 1 : 0, "no additional issuance or credential side effect");
    assert.deepEqual(readdirSync(root, { recursive: true }).sort(), rootBefore, "no runtime, database or lifecycle material created");
    const result = output[0];
    if (exit !== 0) {
      const serialized = JSON.stringify(result);
      for (const forbidden of [sensitive, privateMaterial, root, "bootstrap_token", "authorization", "stdout", "stderr", "stack"]) {
        assert.equal(serialized.includes(forbidden), false, "failure output must be redacted");
      }
      assert.equal(serialized.length < 1600, true, "bounded public failure");
      assert.deepEqual(Object.keys(result).sort(), ["command", "contract", "diagnostic", "reason", "result", "schema_version", "state"]);
    }
    cases += 1;
    return { exit, result, calls };
  };
  const failures = [
    [new Error(privateMaterial), "issuer_launch", "issuer_launch_failed"],
    [{ ...success, pid: 0, status: null, error: new Error(sensitive) }, "issuer_launch", "issuer_launch_failed"],
    [{ ...success, status: null, signal: "SIGTERM" }, "issuer_process", "issuer_signal_terminated"],
    [{ ...success, status: null, signal: sensitive, error: new Error(sensitive) }, "issuer_process", "issuer_signal_terminated"],
    [{ ...success, error: new Error(privateMaterial) }, "issuer_process", "issuer_process_error_unknown"],
    [{ status: null, signal: null, error: new Error(sensitive) }, "issuer_process", "issuer_process_error_unknown"],
    [{ ...success, status: null }, "issuer_process", "issuer_process_outcome_unknown"],
    [{ ...success, status: -1 }, "issuer_process", "issuer_process_outcome_unknown"],
    [null, "issuer_process", "issuer_process_outcome_unknown"],
    [{ ...success, status: 1, stderr: `authorization: ${sensitive}\n${privateMaterial}` }, "issuer_process", "issuer_nonzero_exit_unknown"],
    [{ ...success, status: 1, stderr: "" }, "issuer_process", "issuer_nonzero_exit_unknown"],
    [{ ...success, status: 1, stderr: JSON.stringify({ ok: false, error_code: sensitive, bootstrap_token: sensitive }) }, "issuer_process", "issuer_nonzero_exit_unknown"],
    [{ ...success, status: 1, stderr: JSON.stringify({ ok: false, error_code: "local_review_access_unavailable" }) }, "issuer_process", "issuer_nonzero_exit_unknown"],
    [{ ...success, status: 1, stderr: JSON.stringify({ ok: true, error_code: "local_review_active_project_required" }) }, "issuer_process", "issuer_nonzero_exit_unknown"],
    [{ ...success, status: 1, stderr: JSON.stringify({ ...localReviewAccessIssuerFailure(new Error(sensitive)), stack: privateMaterial }) }, "issuer_response", "issuer_exception_unknown"],
    [{ ...success, stdout: " \n\t", stderr: sensitive }, "issuer_response", "issuer_output_empty"],
    [{ ...success, stdout: `{"bootstrap_token":"${sensitive}"` }, "issuer_response", "issuer_output_malformed"],
    [{ ...success, stdout: null }, "issuer_response", "issuer_output_invalid"],
    ...[null, [], "unexpected", { ...valid, ok: false }, { ...valid, project_id: "" }, { ...valid, expires_at: {} }]
      .map(value => [{ ...success, stdout: JSON.stringify(value) }, "issuer_response", "issuer_output_invalid"]),
  ];
  for (const [outcome, stage, category] of failures) {
    const { exit, result, calls } = await invoke({ outcome });
    assert.equal(exit, 2);
    assert.equal(result.result, "failed");
    assert.equal(result.state, "running");
    assert.equal(result.reason, "local_review_access_unavailable");
    assert.equal(result.diagnostic.stage, stage);
    assert.equal(result.diagnostic.category, category);
    assert.equal(result.diagnostic.credential_issuance, "unknown");
    assert.match(result.diagnostic.next_action, /Cause unknown.*node --version.*npm --version/u);
    assert.deepEqual(calls, ["service", "binding", "profile", "issuer"]);
  }
  const refusals = {
    local_review_workspace_unavailable: /existing workspace/u,
    local_review_active_project_required: /normal Augnes project selector/u,
    local_review_project_unavailable: /existing project registration/u,
    local_review_project_root_unavailable: /registered folder/u,
    local_review_database_path_required: /database binding/u,
    operator_pilot_schema_uninitialized: /schema prerequisite/u,
    operator_session_conflict: /session conflict/u,
  };
  for (const [reason, nextAction] of Object.entries(refusals)) {
    const safe = localReviewAccessIssuerFailure(new Error(reason));
    assert.deepEqual(safe, { ok: false, error_code: reason, failure_kind: "refusal" });
    for (const payload of [safe, { ok: false, error_code: reason }]) {
      const { result, calls } = await invoke({ outcome: { ...success, status: 1, stderr: JSON.stringify({ ...payload, unexpected: sensitive, stack: privateMaterial }) } });
      assert.equal(result.reason, reason);
      assert.equal(result.diagnostic.category, "issuer_refused");
      assert.equal(result.diagnostic.credential_issuance, "unknown");
      assert.match(result.diagnostic.next_action, nextAction);
      assert.deepEqual(calls, ["service", "binding", "profile", "issuer"]);
    }
  }
  for (const error of [new Error("unknown_code_shaped_error"), new Error(sensitive), { message: sensitive, stack: privateMaterial }, sensitive]) {
    assert.deepEqual(localReviewAccessIssuerFailure(error), { ok: false, error_code: "local_review_access_unavailable", failure_kind: "unknown_exception" });
  }
  const issued = await invoke();
  assert.equal(issued.exit, 0);
  assert.equal(issued.result.result, "issued");
  assert.equal(issued.result.state, "running");
  assert.equal(issued.result.one_time_local_review_token === sensitive, true, "successful access still delivers the one-time token");
  assert.equal(issued.result.project_id, valid.project_id);
  assert.equal(issued.result.expires_at, valid.expires_at);
  assert.equal(issued.result.access_profile, "companion_first_work_v1");
  assert.equal(issued.result.runtime_generation_id, manifest.generation_id);
  assert.equal(issued.result.runtime_lifecycle_changed, false);
  assert.equal(issued.result.next_action, "paste_the_token_into_the_visible_augnes_browser");
  assert.equal(issued.result.diagnostic, undefined);
  assert.deepEqual(issued.calls, ["service", "binding", "profile", "issuer"]);

  const disabled = await invoke({ environmentOverride: { AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "0" } });
  assert.equal(disabled.exit, 2);
  assert.equal(disabled.result.state, "disabled");
  assert.equal(disabled.result.reason, "operator_pilot_disabled");
  assert.equal(disabled.result.diagnostic.stage, "access_configuration");
  assert.deepEqual(disabled.calls, []);

  const guards = [
    [{ inspectCompanionService: async () => { throw new Error("local_review_unrecognized_private_code"); } }, "installed_service_verification", "local_review_companion_profile_unavailable"],
    ...["installed_stopped", "service_update_required", "ambiguous", "maintenance"].map(status => [
      { inspectCompanionService: async () => ({ ...service, status }) }, "installed_service_verification", "local_review_companion_not_live",
    ]),
    ...[{ checkout_relation: "different" }, { runtime: { verified: false } }, { configuration: null }].map(value => [
      { inspectCompanionService: async () => ({ ...service, ...value }) }, "installed_service_verification", "local_review_companion_not_live",
    ]),
    ...["database_path", "runtime_state_directory"].map(key => [
      { inspectCompanionService: async () => ({ ...service, configuration: { ...service.configuration, [key]: path.join(root, "mismatched") } }) },
      "runtime_binding_verification", "local_review_companion_binding_mismatch",
    ]),
    ...[{ verified: false, manifest }, { verified: true, manifest: { ...manifest, generation_id: "other" } }].map(value => [
      { readVerifiedRuntimeStatus: async () => value }, "runtime_binding_verification", "local_review_companion_binding_mismatch",
    ]),
    ...[new Response(null, { status: 200 }), new Response(null, { status: 401 })].map(response => [
      { fetch: async () => response }, "access_profile_verification", "local_review_companion_profile_unavailable",
    ]),
    [{ fetch: async () => { throw new Error(privateMaterial); } }, "access_profile_verification", "local_review_companion_profile_unavailable"],
  ];
  for (const [overrides, stage, reason] of guards) {
    const { exit, result, calls } = await invoke({ overrides });
    assert.equal(exit, 2);
    assert.equal(result.result, "refused");
    assert.equal(result.reason, reason);
    assert.equal(result.diagnostic.stage, stage);
    assert.equal(calls.includes("issuer"), false, "installed guards never issue or fall back to standalone lifecycle");
    assert.equal(result.diagnostic.credential_issuance, undefined);
  }
  console.log(JSON.stringify({ case: "installed-access-diagnostics", cases, status: "passed", live_issuance_attempts: 0, live_service_actions: 0 }));
}

function serviceMaterialFingerprint(layout) {
  const material = [
    layout.configuration_path,
    layout.desired_state_path,
    layout.launch_agent_path,
  ].map((file) => readFileSync(file, "utf8"));
  return material.join("\0");
}

function writeExplicitStoppedManagerState(fixture) {
  const state = {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 1,
    service_identity: fixture.configuration.service_identity,
    repository_fingerprint: fixture.configuration.repository_fingerprint,
    status: "installed_stopped",
    reason: "companion_service_explicitly_stopped",
    manager_pid: 2_147_483_647,
    manager_process_identity: "b".repeat(64),
    supervisor_pid: null,
    supervisor_process_identity: null,
    runtime_ownership: null,
    restart_count: 0,
    restart_after: null,
    updated_at: new Date().toISOString(),
  };
  writeJson(fixture.layout.manager_state_path, state);
  return state;
}

function makeHistoricalLiveManagerState(fixture) {
  return {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 1,
    service_identity: fixture.configuration.service_identity,
    repository_fingerprint: fixture.configuration.repository_fingerprint,
    status: "live",
    reason: "companion_service_live",
    manager_pid: 2_147_483_645,
    manager_process_identity: "a".repeat(64),
    supervisor_pid: 2_147_483_644,
    supervisor_process_identity: "b".repeat(64),
    runtime_ownership: makeRuntimeOwnership(),
    restart_count: 0,
    restart_after: null,
    updated_at: new Date().toISOString(),
  };
}

function makeRuntimeOwnership({
  uiGroup = absentProcessGroup(2_147_483_643, "e"),
  bridgeGroup = absentProcessGroup(2_147_483_642, "f"),
} = {}) {
  return {
    generation_id: "contract-historical-generation",
    instance_id: "contract-historical-instance",
    process_groups: [
      { role: "ui", ...uiGroup },
      { role: "bridge", ...bridgeGroup },
    ],
  };
}

function absentProcessGroup(pid, identityCharacter) {
  const identity = identityCharacter.repeat(64);
  return {
    pid,
    identity,
    process_group: pid,
    members: [{ pid, identity }],
  };
}

function writeDesiredState(fixture, desiredState) {
  const record = {
    ...fixture.desiredState,
    desired_state: desiredState,
    updated_at: new Date().toISOString(),
  };
  writeJson(fixture.layout.desired_state_path, record);
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify(value)}\n`, { mode: 0o600 });
}

async function assertMaintenanceUpdateRequired({
  options: fixtureOptions,
  launchctl,
  operationId,
}) {
  await families.checkpoint(operationId);
  await assert.rejects(
    acquireCompanionServiceMaintenance({
      ...fixtureOptions,
      launchctl,
      operationId,
    }),
    (error) => error?.code === "companion_service_update_required",
  );
}

async function assertMaintenanceNotRequired({
  options: fixtureOptions,
  launchctl,
  operationId,
}) {
  await families.checkpoint(operationId);
  const result = await acquireCompanionServiceMaintenance({
    ...fixtureOptions,
    launchctl,
    operationId,
  });
  assert.equal(result.acquired, false);
  assert.equal(result.lease, null);
  assert.equal(result.reason, "companion_service_maintenance_not_required");
}

function currentProcessIdentity(pid = process.pid) {
  const result = spawnSync(
    "/bin/ps",
    ["-o", "lstart=", "-o", "command=", "-p", String(pid)],
    {
      encoding: "utf8",
      timeout: 1_500,
      env: { PATH: "/usr/bin:/bin" },
    },
  );
  assert.equal(result.status, 0);
  const birthMaterial = result.stdout.trim();
  assert.notEqual(birthMaterial, "");
  return createHash("sha256")
    .update(`${process.platform}:${pid}:${birthMaterial}`)
    .digest("hex");
}

async function assertOwnedStaleRuntimeMaintenance({
  fixture, historicalLiveManagerState, options: fixtureOptions, launchctl,
}) {
  const owned = new Set();
  unsettledFixtureOwners.add(owned);
  const observedPids = new Set();
  const failures = [];
  try {
    // Both members wait on their parent IPC channel. Readiness is an event,
    // not a delay or repeated sampling of a system/runner-owned process group.
    const memberSource = `
      process.on("message", () => {});
      process.on("disconnect", () => process.exit(0));
      process.send({ pid: process.pid });
    `;
    const leaderSource = `
      const { spawn } = require("node:child_process");
      process.on("message", () => {});
      process.on("disconnect", () => process.exit(0));
      const member = spawn(process.execPath, ["-e", ${JSON.stringify(memberSource)}], {
        detached: false, stdio: ["ignore", "ignore", "ignore", "ipc"],
      });
      member.once("error", () => process.exit(1));
      member.once("exit", () => process.exit(1));
      member.once("message", (message) => {
        if (message.pid !== member.pid) process.exit(1);
        process.send({ leader_pid: process.pid, member_pid: member.pid });
      });
    `;
    const child = spawn(process.execPath, ["-e", leaderSource], {
      cwd: repositoryRoot,
      env: buildCanonicalChildEnvironment({ ambientEnvironment: process.env, temporaryRoot: root }),
      detached: process.platform !== "win32",
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    const tracked = registerOwnedChild(owned, child, { label: "stale-maintenance-owned-group" });
    observedPids.add(child.pid);
    const [ready] = await once(child, "message", { signal: AbortSignal.timeout(5_000) });
    assert.equal(ready.leader_pid, child.pid);
    assert(Number.isInteger(ready.member_pid) && ready.member_pid > 1);
    observedPids.add(ready.member_pid);
    const exact = currentProcessGroupOwnership(child.pid);
    assert.deepEqual(exact.members.map(member => member.pid), [...observedPids].sort((a, b) => a - b));
    assert.equal(exact.members.length, 2);
    const reversed = { ...exact, members: [...exact.members].reverse() };
    const mismatched = { ...exact, members: exact.members.map(member => member.pid === ready.member_pid
      ? { ...member, identity: (member.identity[0] === "a" ? "b" : "a") + member.identity.slice(1) }
      : member) };
    // Keep the pre-existing changed leader/group identity negative inside this
    // owned lifetime too, rather than referring to a foreign or released group.
    const changedIdentity = (exact.identity[0] === "c" ? "d" : "c") + exact.identity.slice(1);
    const changedGroup = { ...exact, identity: changedIdentity,
      members: [{ pid: exact.pid, identity: changedIdentity }] };
    const readOnlyLaunchctl = (args) => {
      assert.equal(args[0], "print", "Maintenance refusal must not change a launch job");
      return launchctl(args);
    };
    for (const [name, uiGroup, bridgeGroup, expectedCode] of [
      ["same-members-reversed-order", reversed, reversed, "companion_service_runtime_ownership_unverifiable"],
      ["current", exact, exact, "companion_service_update_required"],
      ["mismatched-member-identity", mismatched, exact, "companion_service_runtime_ownership_unverifiable"],
      ["group-changed", changedGroup, exact, "companion_service_runtime_ownership_unverifiable"],
    ]) {
      assert.equal(tracked.exited, false);
      assert.deepEqual(currentProcessGroupOwnership(child.pid), exact);
      writeJson(fixture.layout.manager_state_path, {
        ...historicalLiveManagerState,
        runtime_ownership: makeRuntimeOwnership({ uiGroup, bridgeGroup }),
      });
      const materialBefore = serviceMaterialFingerprint(fixture.layout);
      const managerBefore = readFileSync(fixture.layout.manager_state_path, "utf8");
      const entriesBefore = readdirSync(fixture.layout.service_directory).sort();
      assert.equal(existsSync(fixture.layout.maintenance_lease_path), false);
      await assert.rejects(acquireCompanionServiceMaintenance({
        ...fixtureOptions, launchctl: readOnlyLaunchctl,
        operationId: `contract:stale-stopped-runtime-owner-${name}`,
      }), (error) => error?.code === expectedCode);
      assert.equal(existsSync(fixture.layout.maintenance_lease_path), false);
      assert.equal(serviceMaterialFingerprint(fixture.layout), materialBefore);
      assert.equal(readFileSync(fixture.layout.manager_state_path, "utf8"), managerBefore);
      assert.deepEqual(readdirSync(fixture.layout.service_directory).sort(), entriesBefore);
      assert.equal(tracked.exited, false);
      assert.deepEqual(currentProcessGroupOwnership(child.pid), exact);
      console.log(`stale maintenance owned group: ${JSON.stringify({
        scenario: name, expected_refusal: expectedCode, owned_pids: [...observedPids],
        canonical_members_stable: true, maintenance_lease_created: false, lifecycle_effect: false,
      })}`);
    }
  } catch (error) {
    families.fail(error);
    failures.push(error);
  } finally {
    try {
      await cleanupOwnedProcesses(owned);
      assert.equal(owned.size, 0);
      for (const pid of observedPids) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
      unsettledFixtureOwners.delete(owned);
      console.log("stale maintenance owned group: cleanup completed; all observed owned members absent");
    } catch (error) { families.fail(error); failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, "stale maintenance owned-group fixture or cleanup failed");
}

function currentProcessGroupOwnership(pid) {
  const groupResult = spawnSync(
    "/bin/ps",
    ["-o", "pgid=", "-p", String(pid)],
    {
      encoding: "utf8",
      timeout: 1_500,
      env: { PATH: "/usr/bin:/bin" },
    },
  );
  assert.equal(groupResult.status, 0);
  assert.equal(Number(groupResult.stdout.trim()), pid);
  const membersResult = spawnSync("/bin/ps", ["-axo", "pid=,pgid="], {
    encoding: "utf8",
    timeout: 1_500,
    env: { PATH: "/usr/bin:/bin" },
  });
  assert.equal(membersResult.status, 0);
  const members = membersResult.stdout.split("\n").flatMap((line) => {
    const match = line.trim().match(/^(\d+)\s+(\d+)$/u);
    if (!match || Number(match[2]) !== pid) return [];
    const memberPid = Number(match[1]);
    return [{ pid: memberPid, identity: currentProcessIdentity(memberPid) }];
  }).sort((left, right) => left.pid - right.pid);
  assert.equal(members.some((member) => member.pid === pid), true);
  return {
    pid,
    identity: currentProcessIdentity(pid),
    process_group: pid,
    members,
  };
}

async function writeVerifiedRuntimeFixture(fixture) {
  const generationId = "contract-generation";
  const instanceId = "contract-instance";
  const uiPort = 19_001;
  const bridgePort = 19_002;
  const uiOwnershipPort = 19_003;
  const bridgeOwnershipPort = 19_004;
  const runtime = {
    contract: "augnes-local-runtime-supervisor-v1",
    schema_version: 2,
    generation_version: 1,
    generation_id: generationId,
    instance_id: instanceId,
    repository_fingerprint: fixture.configuration.repository_fingerprint,
    supervisor_pid: process.pid,
    lifecycle_state: "ready",
    database_state: "ready",
    effective_url: `http://127.0.0.1:${uiPort}`,
    ui_port: uiPort,
    bridge_port: bridgePort,
    children: [
      {
        role: "ui",
        state: "ready",
        port: uiPort,
        ownership_port: uiOwnershipPort,
        pid: process.pid,
      },
      {
        role: "bridge",
        state: "ready",
        port: bridgePort,
        ownership_port: bridgeOwnershipPort,
        pid: process.pid,
      },
    ],
  };
  const generation = {
    contract: runtime.contract,
    schema_version: runtime.schema_version,
    generation_version: runtime.generation_version,
    generation_id: generationId,
    instance_id: instanceId,
    repository_fingerprint: runtime.repository_fingerprint,
  };
  writeJson(fixture.layout.runtime_manifest_path, runtime);
  writeJson(fixture.layout.runtime_token_path, {
    ...generation,
    token: "t".repeat(32),
    child_ownership_token: "o".repeat(32),
  });
  writeJson(fixture.layout.runtime_access_path, {
    ...generation,
    access_version: "augnes-companion-proxy-access.v0.1",
    proxy_token: "p".repeat(32),
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    let value;
    if (url.pathname === "/api/healthz") {
      value = {
        ok: true,
        service: "augnes-ui",
        status: "ready",
        recovery_mode: false,
        runtime_instance_id: instanceId,
        runtime_generation_id: generationId,
        runtime_repository_fingerprint: runtime.repository_fingerprint,
      };
    } else if (url.pathname === "/healthz") {
      value = {
        ok: true,
        name: "augnes-console",
        mode: "http",
        live_core_status: "ready",
        runtime_instance_id: instanceId,
        runtime_generation_id: generationId,
        runtime_repository_fingerprint: runtime.repository_fingerprint,
      };
    } else {
      const child = Number(url.port) === uiOwnershipPort
        ? runtime.children[0]
        : runtime.children[1];
      value = runtimeChildOwnership(child, fixture, {
        generationId,
        instanceId,
      });
    }
    return new Response(JSON.stringify(value), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return {
    close: async () => {
      for (const file of [
        fixture.layout.runtime_manifest_path,
        fixture.layout.runtime_token_path,
        fixture.layout.runtime_access_path,
      ]) rmSync(file, { force: true });
      globalThis.fetch = originalFetch;
    },
  };
}

function runtimeChildOwnership(child, fixture, { generationId, instanceId }) {
  return {
    ownership_verified: true,
    contract: "augnes-local-runtime-supervisor-v1",
    schema_version: 2,
    generation_version: 1,
    generation_id: generationId,
    repository_fingerprint: fixture.configuration.repository_fingerprint,
    instance_id: instanceId,
    role: child.role,
    child_root_pid: child.pid,
    process_pid: child.pid,
    loopback_port: child.port,
  };
}

function tailFingerprint(value) {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function differentCanonicalStatIdentity(value) {
  assert.match(value, /^(?:0|[1-9][0-9]*)$/u);
  const changed = String(BigInt(value) + 1n);
  assert.match(changed, /^[1-9][0-9]*$/u);
  assert.equal(String(BigInt(changed)), changed);
  assert.notEqual(changed, value);
  return changed;
}

async function assertSupervisorOutputTransport() {
  const owned = new Set();
  unsettledFixtureOwners.add(owned);
  const failures = [];
  try {
    const outputRoot = path.join(root, "output-transport");
    mkdirSync(outputRoot, { mode: 0o700 });
    const outputEnvironment = buildCanonicalChildEnvironment({
      ambientEnvironment: process.env, temporaryRoot: outputRoot,
    });
    mkdirSync(outputEnvironment.HOME, { recursive: true, mode: 0o700 });
    mkdirSync(outputEnvironment.TMPDIR, { recursive: true, mode: 0o700 });
    const observerPath = path.join(outputRoot, "output-descriptor-observer.node");
    if (process.platform === "darwin") {
      const compiler = runtimeOutputObserverCompiler(process.execPath, observerPath);
      const compiled = spawnSync(compiler.command, compiler.args, {
        cwd: repositoryRoot, encoding: "utf8", timeout: compiler.timeoutMs,
      });
      assert.equal(compiled.status, 0, compiled.stderr);
    }
    for (const scenario of [
      ...(process.platform === "darwin" ? ["reader-paused-nonblocking", "reader-paused"] : []),
      "reader-closed", "reader-closed-coexisting", "attached",
      "invalid-descriptor", "unrelated-stderr",
    ]) {
      await families.checkpoint(`output-${scenario}`);
      const paused = scenario.startsWith("reader-paused");
      const child = spawn(process.execPath, [
        "scripts/fixtures/runtime-output-transport-child.mjs",
        scenario === "reader-closed-coexisting" ? "coexisting" : "plain",
        scenario,
        observerPath,
      ], {
        cwd: repositoryRoot,
        env: {
          ...outputEnvironment,
          // The source validator's esbuild worker inherits stderr on macOS,
          // incidentally clearing its nonblocking mode. Its supported sync
          // alternative avoids that side effect; no descriptor flags are set.
          ...(scenario === "reader-paused-nonblocking" ? { ESBUILD_WORKER_THREADS: "0" } : {}),
        },
        detached: process.platform !== "win32",
        stdio: ["ignore", "pipe", "pipe", "pipe", "ipc"],
      });
      const tracked = registerOwnedChild(owned, child, { label: `output-${scenario}` });
      const send = (message) => { families.throwIfStopped(); child.send(message); };
      let output = "";
      let receivedBytes = 0;
      let observations = "";
      child.stdout.resume();
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk) => {
        receivedBytes += Buffer.byteLength(chunk);
        output = `${output}${chunk}`.slice(-65536);
      });
      if (paused) child.stderr.pause();
      child.stdio[3].setEncoding("utf8");
      child.stdio[3].on("data", (chunk) => { observations = `${observations}${chunk}`.slice(-4096); });
      const waitFor = async (predicate, label) => {
        let timeout;
        let inspect;
        let exited;
        let aborted;
        const event = new Promise((resolve, reject) => {
          inspect = () => { if (predicate()) resolve(); };
          aborted = () => reject(families.signal.reason);
          families.signal.addEventListener("abort", aborted, { once: true });
          exited = () => {
            if (!predicate()) reject(new Error(
              `${scenario}: ${label}; exit=${child.exitCode}; observations=${observations}`,
            ));
          };
          child.stderr.on("data", inspect);
          child.stdio[3].on("data", inspect);
          child.once("exit", exited);
          timeout = setTimeout(() => reject(new Error(`${scenario}: ${label} timeout`)), 5000);
          if (families.signal.aborted) aborted();
          else inspect();
        });
        try { await event; } finally {
          clearTimeout(timeout);
          families.signal.removeEventListener("abort", aborted);
          child.stderr.removeListener("data", inspect);
          child.stdio[3].removeListener("data", inspect);
          child.removeListener("exit", exited);
        }
      };
      if (paused) {
        await waitFor(() => observations.includes('"before-stderr"'), "before stderr initialization");
        const before = JSON.parse(observations.trim()).descriptor;
        send("initialize-stderr");
        await waitFor(() => observations.includes('"armed"'), "armed");
        const armed = observations.trim().split("\n").map(JSON.parse).find((row) => row.event === "armed");
        const after = armed.descriptor;
        console.log(`supervisor output descriptor: ${JSON.stringify({scenario, before, after_getter: armed.descriptor_after_getter, after_write: after, stderr_type: armed.stderr_type})}`);
        if (scenario === "reader-paused-nonblocking") {
          assert.equal(after.nonblocking, true);
          assert.equal(after.socket_nonblocking, true);
        }
        send("paused-input");
        await waitFor(() => observations.includes('"input-complete"'), "finite input while reader remains open and paused");
        const completed = observations.trim().split("\n").map(JSON.parse).find((row) => row.event === "input-complete");
        assert.equal(child.stderr.destroyed, false);
        assert.equal(receivedBytes, 0);
        assert.equal(completed.descriptor.writable, false,
          "must reach actual kernel sink pressure");
        assert.equal(completed.descriptor.terminal_poll_flags, 0);
        assert.equal(completed.descriptor.nonblocking, after.nonblocking);
        assert.equal(completed.descriptor.socket_nonblocking, after.socket_nonblocking);
        assert.equal(completed.inputs, 1024);
        assert.ok(completed.peak_pending_bytes <= 32768);
        assert.equal(completed.tail_characters, 32768);
        assert.ok(completed.dropped_bytes > 0);
        assert.ok(completed.backpressure_errors <= completed.inputs,
          "no automatic retry writes beyond finite fresh input");
        if (scenario === "reader-paused-nonblocking") {
          assert.ok(completed.backpressure_errors > 0, "actual nonblocking write pressure");
        }
        child.stderr.resume();
        send("inspect-drained");
        await waitFor(() => observations.includes('"drained"'), "private writer drains after resume");
        const drained = observations.trim().split("\n").map(JSON.parse).find((row) => row.event === "drained");
        assert.equal(drained.accepted_bytes + drained.dropped_bytes,
          completed.inputs * Buffer.byteLength(`[augnes:ui] ${"x".repeat(32768)}`));
        await waitFor(() => receivedBytes === drained.accepted_bytes + armed.shared_bytes,
          "all accepted bytes reach the reader after resume");
        send("forward");
        await waitFor(() => output.includes("[augnes:ui] attached-marker"), "fresh output after reader resumes");
        console.log(`supervisor output pressure: ${JSON.stringify(completed)}`);
      } else {
        await waitFor(() => observations.includes('"armed"'), "armed");
      }
      if (scenario.startsWith("reader-closed") || scenario === "unrelated-stderr") {
        const closed = once(child.stderr, "close");
        child.stderr.destroy();
        await closed;
        send("forward");
        await waitFor(() => observations.includes('"lost"'), "actual EPIPE callback");
        if (scenario === "unrelated-stderr") {
          send("unrelated-stderr");
          const exit = await waitForOwnedProcessExit(tracked, 5000);
          assert.equal(exit.code, 1);
          assert.match(observations, /"event":"uncaught","code":"EPIPE"/u);
          console.log("supervisor output: unrelated stderr EPIPE remains fatal");
          continue;
        }
        send("after-loss");
        await waitFor(() => observations.includes('"continued"'), "survive lost reader");
      } else if (scenario === "attached") {
        send("forward");
        await waitFor(() => output.includes("[augnes:ui] attached-marker"), "attached output");
        send("burst");
        await waitFor(() => observations.includes('"bounded"'), "bounded burst");
        const bounded = observations.trim().split("\n").map(JSON.parse).find((row) => row.event === "bounded");
        assert.ok(bounded.pending_bytes <= 32768, JSON.stringify(bounded));
      } else if (scenario === "invalid-descriptor") {
        send("invalid-descriptor");
        const exit = await waitForOwnedProcessExit(tracked, 5000);
        assert.equal(exit.code, 1);
        assert.match(observations, /"code":"EBADF"/u);
        console.log("supervisor output: non-EPIPE remains fatal (EBADF)");
        continue;
      }
      send("finish");
      const exit = await waitForOwnedProcessExit(tracked, 5000);
      assert.equal(exit.code, 0, `${scenario}: ${observations}`);
      assert.equal(exit.signal, null);
      if (paused) {
        await waitFor(() => output.includes("shared-after-optional-finish"),
          "shared stderr still writes after optional writer finishes");
      }
      console.log(`supervisor output: ${scenario} passed`);
    }
  } catch (error) {
    families.fail(error);
    failures.push(error);
  } finally {
    try {
      await cleanupOwnedProcesses(owned);
      assert.equal(owned.size, 0);
      unsettledFixtureOwners.delete(owned);
    } catch (error) { families.fail(error); failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, "output transport fixture or cleanup failed");
}

async function assertPreservationObservation() {
  const fixtureOptions = { ...options, testScope: "preservation-observation" };
  const fixture = writeInstalledServiceFixture({
    options: fixtureOptions,
    node: selectSupportedNode24Binary(),
    desiredState: "running",
  });
  const ownedRuntime = await writeVerifiedRuntimeFixture(fixture);
  const identity = currentProcessIdentity();
  let manager = {
    contract: COMPANION_SERVICE_CONTRACT,
    schema_version: 1,
    service_identity: fixture.configuration.service_identity,
    repository_fingerprint: fixture.configuration.repository_fingerprint,
    status: "live",
    reason: "companion_service_live",
    manager_pid: process.pid,
    manager_process_identity: identity,
    supervisor_pid: process.pid,
    supervisor_process_identity: identity,
    restart_count: 0,
    updated_at: new Date().toISOString(),
    runtime_ownership: {
      generation_id: "contract-generation",
      instance_id: "contract-instance",
      process_groups: ["ui", "bridge"].map((role) => ({
        role,
        pid: process.pid,
        identity,
        process_group: process.pid,
        members: [{ pid: process.pid, identity }],
      })),
    },
  };
  const saveManager = () =>
    writeJson(fixture.layout.manager_state_path, manager);
  const config = fixture.configuration;
  let jobPid = process.pid,
    launchCalls = [],
    requests = 0,
    transform = null,
    afterFourth = null;
  const launchctl = (args) => {
    launchCalls.push(args);
    assert.equal(args[0], "print");
    return {
      status: 0,
      stdout: `gui/${process.getuid()}/${config.service_label} = {\npath = ${config.launch_agent_path}\nprogram = ${config.node_path}\nworking directory = ${config.repository_root}\npid = ${jobPid}\narguments = {\n${[config.node_path, config.manager_entry_path, "run", "--config", config.configuration_path].join("\n")}\n}\n}`,
    };
  };
  const fetchFixture = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    requests++;
    let response = await fetchFixture(...args);
    if (transform) response = await transform(response, args);
    if (requests % 4 === 0 && afterFourth) afterFourth();
    return response;
  };
  const read = () =>
    inspectCompanionPreservation({ ...fixtureOptions, launchctl });
  try {
    saveManager();
    const stable = await read();
    assertPublicSafeReceipt(stable);
    if (!supportsInstalledService) {
      // Even a populated fixture must respect the real host's service boundary.
      assert.equal(stable.state.status, "unsupported");
      assert.equal(stable.state.preservation_valid, false);
      assert.equal(stable.diagnostics.reason, "companion_service_platform_unsupported");
      assert.equal(requests, 0);
      return;
    }
    assert.equal(stable.state.status, "live");
    assert.equal(stable.state.preservation_valid, true, JSON.stringify(stable));
    assert.equal(requests, 4);
    assert.equal(launchCalls.length, 3);
    const preservationRequests=requests, preservationLaunchCalls=[...launchCalls];
    const beforeBudgetGate=serviceMaterialFingerprint(fixture.layout);
    await assert.rejects(acquireCompanionServiceMaintenance({...fixtureOptions,launchctl,
      operationId:"contract:serial-no-acquisition",joinAncestorLease:true,allowAcquire:false}),
      error=>error.code==="companion_service_maintenance_ancestor_required");
    assert.equal(serviceMaterialFingerprint(fixture.layout),beforeBudgetGate);
    assert.equal(existsSync(fixture.layout.maintenance_lease_path),false);
    const joinedLease={contract:COMPANION_SERVICE_CONTRACT,schema_version:1,
      service_identity:fixture.configuration.service_identity,repository_fingerprint:fixture.configuration.repository_fingerprint,
      operation_id:"contract:serial-ancestor",owner_pid:process.ppid,owner_process_identity:currentProcessIdentity(process.ppid),
      pre_maintenance_desired_state:"running",acquired_at:new Date().toISOString(),expires_at:new Date(Date.now()+60000).toISOString()};
    writeJson(fixture.layout.maintenance_lease_path,joinedLease);
    try {
      const joined=await acquireCompanionServiceMaintenance({...fixtureOptions,launchctl,
        operationId:"contract:serial-join",joinAncestorLease:true,allowAcquire:false});
      assert.equal(joined.joined,true);assert.equal(joined.acquired,false);assert.equal(joined.lease,null);
      assert.deepEqual(JSON.parse(readFileSync(fixture.layout.maintenance_lease_path,"utf8")),joinedLease);
    } finally {rmSync(fixture.layout.maintenance_lease_path);}
    assert.equal(serviceMaterialFingerprint(fixture.layout),beforeBudgetGate);
    // Subsequent four-request preservation samples retain their existing cadence.
    requests=preservationRequests;launchCalls=preservationLaunchCalls;
    // An ordinary heartbeat is the same state, not another lifecycle sample.
    manager.updated_at = new Date(Date.now() + 1000).toISOString();
    saveManager();
    assert.deepEqual((await read()).state, stable.state);
    const runtimePath = fixture.layout.runtime_manifest_path;
    const originalManifest = readFileSync(runtimePath, "utf8");
    afterFourth = () =>
      writeJson(runtimePath, {
        ...JSON.parse(originalManifest),
        generation_id: "substituted",
      });
    const incoherent = await read();
    assert.equal(incoherent.state.preservation_valid, false);
    assert.equal(incoherent.diagnostics.coherent, false);
    assert.equal(incoherent.diagnostics.samples, 1);
    afterFourth = null;
    writeFileSync(runtimePath, originalManifest);

    // A real live-to-starting observation is never accepted as live.
    manager.status = "starting";
    manager.reason = "companion_service_runtime_starting";
    saveManager();
    transform = async () => {
      throw new TypeError("owned unavailable runtime");
    };
    const starting = await read();
    assert.equal(starting.state.status, "starting");
    assert.equal(starting.state.preservation_valid, false);
    assert.equal(starting.diagnostics.runtime.verified, false);
    assert.equal(starting.diagnostics.runtime.probe_available.ui_health, false);
    assert.notDeepEqual(starting.state, stable.state);
    manager.status = "live";
    manager.reason = "companion_service_live";
    saveManager();
    transform = null;
    transform = async (response) => {
      const body = await response.json();
      return new Response(
        JSON.stringify({
          ...body,
          runtime_generation_id: "wrong",
          generation_id: "wrong",
        }),
        { status: 200 },
      );
    };
    const invalid = await read();
    assert.equal(invalid.state.preservation_valid, false);
    assert.equal(invalid.diagnostics.runtime.verified, false);
    transform = null;
    manager.manager_process_identity = "0".repeat(64);
    saveManager();
    assert.equal((await read()).state.preservation_valid, false);
    manager.manager_process_identity = identity;
    saveManager();
    jobPid = 1;
    assert.equal((await read()).state.preservation_valid, false);
    jobPid = process.pid;

    // Complete generation substitution can be coherent within each sample,
    // but its preservation binding must differ across the deciding run.
    for (const file of [
      fixture.layout.runtime_manifest_path,
      fixture.layout.runtime_token_path,
      fixture.layout.runtime_access_path,
    ]) {
      writeJson(file, {
        ...JSON.parse(readFileSync(file, "utf8")),
        generation_id: "replacement-generation",
      });
    }
    manager.runtime_ownership.generation_id = "replacement-generation";
    saveManager();
    transform = async (response) => {
      const body = await response.json();
      for (const key of ["runtime_generation_id", "generation_id"])
        if (key in body) body[key] = "replacement-generation";
      return new Response(JSON.stringify(body), { status: 200 });
    };
    const replacement = await read();
    assert.equal(
      replacement.state.preservation_valid,
      true,
      JSON.stringify(replacement),
    );
    assert.notEqual(
      replacement.state.preservation_binding,
      stable.state.preservation_binding,
    );
    assert(!JSON.stringify(replacement).includes("p".repeat(32)));
    assert(!JSON.stringify(replacement).includes("o".repeat(32)));
    assert.equal(
      requests,
      32,
      "Eight observations, each with one four-probe round",
    );
    assert(launchCalls.every((args) => args[0] === "print"));
    console.log(
      JSON.stringify({
        test: "companion-preservation-observation",
        stable: true,
        incoherent_refused: true,
        starting_refused: true,
        invalid_runtime_refused: true,
        process_identity_refused: true,
        loaded_job_substitution_refused: true,
        generation_substitution_detected: true,
        samples: 8,
        health_probe_rounds: 8,
        retries: 0,
      }),
    );
  } finally {
    await ownedRuntime.close();
  }
}
