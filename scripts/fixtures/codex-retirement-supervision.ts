import assert from "node:assert/strict";
import { ChildProcess, fork } from "node:child_process";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { CodexRetirementOwnersV01 as Owners } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { launcherGroupGoneV01, launcherRegistrationGoneV01 } from "../../lib/vnext/native-host/codex-retirement-launchers";
import { assessCodexProcessRetirementForTestV01 as assess } from "../../lib/vnext/native-host/codex-runtime-retirement";
import { readLauncherEnrollmentV01 as read, type EnrolledAdmissionScopeV01 } from "../../lib/vnext/native-host/codex-retirement-enrollment";
import { checkChangedHistory, checkPartial, copies, interruptSupervisor, locations } from "./codex-retirement-enrollment";
import { checkEnrolledStart } from "./codex-enrolled-start";
import { checkIngressRestart } from "./codex-ingress-restart";
import { checkRosterDrain } from "./codex-roster-drain";
import { interruptAdmission, verifyRecovery } from "./codex-retirement-recovery";

type Args = Parameters<typeof assess>;
type Material = { input: Args[0]; registry: unknown; observed_at: string };

async function waitFor(check: () => boolean, name: string, limit = 4_000) {
  const start = performance.now();
  while (!check()) {
    assert(performance.now() - start < limit, name);
    await delay(10);
  }
}

function environment(file: string): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE: "1",
    TMPDIR: path.dirname(file), NODE_PATH: path.resolve("node_modules") };
}

// Use the packaged launcher's real ownership listener and separate process
// group. The fixture's stop file is outside the observation protocol.
export async function withLauncher(file: string, prefix: string, body: (
  child: ReturnType<typeof fork>, checkOwnership: () => Promise<void>,
) => Promise<void>, gated: boolean | "coordinated" = false, timeoutMs = 10_000, ingress?: EnrolledAdmissionScopeV01) {
  if (gated === "coordinated") assert(ingress);
  const token = randomUUID();
  const child = fork(path.resolve("scripts/runtime-child-launcher.mjs"),
    gated === "coordinated" ? ["--codex-coordinated-start-v1", file, "coordinated", prefix, String(timeoutMs), JSON.stringify(ingress)] :
    gated ? ["--codex-enrolled-start-v1", file, "gated", prefix, String(timeoutMs)] :
      ["--codex-retirement-ipc-v1", file, "service", prefix], {
      detached: true, execArgv: [], stdio: gated === "coordinated" ? ["pipe", "pipe", "pipe", "ipc", "pipe"] :
        [gated ? "pipe" : "ignore", "pipe", "pipe", "ipc"],
      env: { ...environment(file), AUGNES_RUNTIME_OWNERSHIP_TOKEN: token, AUGNES_RUNTIME_CHILD_ROLE: "ui" },
    });
  child.stdout!.resume();
  child.stderr!.pipe(process.stderr, { end: false });
  let port = 0, failure: Error | undefined;
  // Explicit IPC disconnect can omit "close". Check every owned handle.
  const settled = () => !child.connected && child.exitCode !== null &&
    child.stdout!.closed && child.stderr!.closed && (!gated || child.stdin!.closed) &&
    (gated !== "coordinated" || child.stdio[4]?.destroyed === true);
  child.on("error", error => { failure = error; });
  child.once("message", value => {
    const ready = value as { type: string; pid: number; port: number };
    if (ready.type === "augnes-runtime-child-ownership-ready" && ready.pid === child.pid) port = ready.port;
  });
  async function checkOwnership() {
    const result = await fetch(`http://127.0.0.1:${port}/v1/ownership`, {
      headers: { "x-augnes-child-ownership": token, connection: "close" }, signal: AbortSignal.timeout(1_000),
    });
    const proof = await result.json();
    assert(proof.ownership_verified && proof.process_pid === child.pid);
  }
  try {
    await waitFor(() => port > 0 && existsSync(prefix + ".ready"), "service startup");
    await checkOwnership();
    await body(child, checkOwnership);
  } finally {
    writeFileSync(prefix + ".stop", "");
    if (child.stdin?.writable) child.stdin.end();
    const kill = setTimeout(() => {
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        try { process.kill(-child.pid, "SIGKILL"); } catch { /* checked below */ }
      }
    }, 2_500);
    try { await waitFor(settled, "launcher and stream cleanup"); } finally { clearTimeout(kill); }
    assert.ifError(failure);
    assert.equal(child.exitCode, 0);
    assert(launcherGroupGoneV01(child.pid!));
  }
}

function fixture(file: string): Material {
  return JSON.parse(readFileSync(file + ".json", "utf8"));
}

export function runLaunchedFixture(file: string, prefix: string, start: (material: Material) => void) {
  start(fixture(file));
  writeFileSync(prefix + ".ready", "");
  const end = performance.now() + 15_000;
  const tick = setInterval(() => {
    if (existsSync(prefix + ".stop") || performance.now() > end) {
      clearInterval(tick);
      if (process.connected) process.disconnect?.();
    } else if (existsSync(prefix + ".ping") && !existsSync(prefix + ".alive")) {
      writeFileSync(prefix + ".alive", "");
    } else if (existsSync(prefix + ".stall") && !existsSync(prefix + ".stalled")) {
      writeFileSync(prefix + ".stalled", "");
      const flag = new Int32Array(new SharedArrayBuffer(4));
      const deadline = performance.now() + 3_000;
      while (!existsSync(prefix + ".release") && !existsSync(prefix + ".stop") && performance.now() < deadline)
        Atomics.wait(flag, 0, 0, 20);
      writeFileSync(prefix + ".awake", "");
    } else if (process.connected && existsSync(prefix + ".detach")) {
      process.disconnect?.();
    }
  }, 10);
}

export function reserveAndWait(file: string) {
  const database = fixture(file).input.inventory.databases[0]!.path;
  Owners.reserveLaunchers(["ui"], database, locations(file), "resume");
  const deadline = setTimeout(() => { throw new Error("interruption_expected"); }, 6_000);
  process.once("disconnect", () => clearTimeout(deadline));
  process.send!("reserved");
}

// A fresh supervisor receives neither a previous identity nor a child handle.
export async function runSuccessor(file: string, publicKey: string) {
  const { input, registry, observed_at } = fixture(file);
  const database = input.inventory.databases[0]!.path;
  const dirs = locations(file);
  const { previous, expected: [expected] } = read(dirs, database, ["ui"]);
  const old = copies(file);
  assert.throws(() => Owners.reserveLaunchers(["ui"], database, dirs, "resume"), /retirement_previous_owner_present/);
  writeFileSync(file + ".held", "");
  await waitFor(() => existsSync(file + ".cleared"), "prior group settlement");
  assert(launcherRegistrationGoneV01(previous[0]!));
  assert(!launcherRegistrationGoneV01({ ...previous[0]!, service: process.pid }));
  const owners = Owners.reserveLaunchers(["ui"], database, dirs, "resume", 600);
  // Simulate a handle already disconnected on delivery. The real, healthy
  // launcher below cannot replace this failed admission in the same epoch.
  const failed = Owners.reserveLaunchers(["ui"], database, locations(file + ".failed"), "provision");
  await assert.rejects(failed.register("ui", new ChildProcess()));
  assert.throws(() => read(dirs, database, ["ui"]));
  const offline = { observed_at, dependencies: { registry, platform: "darwin" as const, architecture: "arm64",
    inspect_native: () => true, read_cli_version(): never { throw new Error("unexpected_version_probe"); } } };
  function inspect(id: string) {
    return assess({ ...input, inventory: { ...input.inventory, hosts: [id] } }, owners, offline);
  }
  const prefix = file + ".new";
  await withLauncher(file, prefix, async (child, ownership) => {
    assert.equal((await inspect(expected!)).disposition, "retain");
    await assert.rejects(failed.register("ui", child), /retirement_owner_unavailable/);
    const id = await owners.register("ui", child);
    assert.notEqual(id, expected);
    assert.deepEqual(read(dirs, database, ["ui"]).expected, [id]);
    assert.equal((await inspect(expected!)).reason, "inventory");
    async function held() {
      const result = await inspect(id);
      assert.equal(result.disposition, "retain");
      assert.equal(result.review_bytes, 0);
    }
    await checkChangedHistory(file, database, old, async alter => {
      child.once("message", alter);
      await held();
    }, held);
    const live = await inspect(id);
    assert.equal(live.disposition, "review");
    writeFileSync(prefix + ".stall", "");
    await waitFor(() => existsSync(prefix + ".stalled"), "blocked leaf");
    await ownership();
    assert.equal((await inspect(id)).reason, "host_unavailable");
    assert(!existsSync(prefix + ".awake"));
    writeFileSync(prefix + ".release", "");
    await waitFor(() => existsSync(prefix + ".awake"), "service recovery");
    assert.equal((await inspect(id)).disposition, "review");
    writeFileSync(prefix + ".detach", "");
    await waitFor(() => !child.connected && existsSync(prefix + ".shutdown"), "service shutdown");
    await ownership();
    assert.deepEqual(await inspect(id), { disposition: "retain", review_bytes: 0, reason: "host_unavailable" });
    writeFileSync(file + ".observed", String(live.review_bytes));
  });
  await interruptAdmission(file, database, publicKey, withLauncher);
}

export async function rehearseLaunchedOwners(file: string, input: Args[0], offline: Args[2], registry: unknown) {
  if (process.platform !== "linux" && process.platform !== "darwin") return { supported: false };
  const signer = generateKeyPairSync("ed25519");
  const publicKey = signer.publicKey.export({ type: "spki", format: "der" }).toString("base64");
  const old = file + ".old";
  const database = input.inventory.databases[0]!.path;
  writeFileSync(file + ".json", JSON.stringify({ input, observed_at: offline.observed_at, registry }), { mode: 0o600 });
  let successor: ReturnType<typeof fork> | undefined;
  let closed = false, failed: Error | undefined;
  try {
    const dirs = locations(file);
    const owners = Owners.reserveLaunchers(["ui"], database, dirs, "provision");
    assert.throws(() => Owners.reserveLaunchers(["ui"], database, dirs, "provision"));
    assert.throws(() => Owners.reserveLaunchers(["ui"], database, dirs, "resume"));
    await withLauncher(file, old, async (child, ownership) => {
      const identity = await owners.register("ui", child);
      const previous = owners.launcherRegistrations();
      assert.notEqual(previous[0]!.service, child.pid);
      const history = { kind: "restart" as const, expected: [identity], previous };
      assert.throws(() => Owners.forLaunchers(["ui"], database, { ...history, previous: [] }));
      assert.throws(() => Owners.forLaunchers(["ui"], database, { ...history, kind: "initial" }));
      assert.throws(() => Owners.forLaunchers(["ui"], database, {
        ...history, previous: [{ ...previous[0]!, launcher: process.pid }],
      }));
      assert.throws(() => Owners.forLaunchers(["ui"], input.inventory.databases[1]!.path, history));
      assert.deepEqual(read(dirs, database, ["ui"]), history);
      assert.throws(() => read(dirs, input.inventory.databases[1]!.path, ["ui"]));
      assert.throws(() => read(dirs, database, ["peer"]));
      await assert.rejects(Owners.forLaunchers(["ui"], database, history).register("ui", child));
      checkPartial(file, database, previous[0]!);
      child.disconnect();
      // The former supervisor remains only as a reaper for this test.
      successor = fork(file, ["successor", publicKey], { env: environment(file), execArgv: [],
        stdio: ["ignore", "ignore", "inherit", "ipc"] });
      successor.once("error", e => { failed = e; });
      successor.once("exit", () => { closed = true; });
      await waitFor(() => existsSync(file + ".held"), "successor refused live predecessor");
      await ownership();
      writeFileSync(old + ".ping", "");
      await waitFor(() => existsSync(old + ".alive"), "old service still answering");
    });
    writeFileSync(file + ".cleared", "");
    await waitFor(() => closed, "successor exit", 7_000);
    assert.ifError(failed);
    assert.equal((successor as ReturnType<typeof fork> | undefined)?.exitCode, 0);
    const bytes = Number(readFileSync(file + ".observed", "utf8"));
    assert(bytes > 0);
    const recovery = await verifyRecovery(file, signer.privateKey, input, offline, bytes, withLauncher);
    const startup = await checkEnrolledStart(file, database, withLauncher, publicKey);
    const coordination = await checkRosterDrain(file, database, withLauncher, publicKey);
    const restart = await checkIngressRestart(file, database, withLauncher, publicKey);
    await interruptSupervisor(file, database, environment(file));
    return { supported: true, durable: {
      disk_only_restart: true, reprovision_refused: true, partial_held: true, smaller_roster_held: true,
      failed_slot_held: true, duplicate_service_held: true, ambiguous_epoch_held: true, paired_replay_held: true,
      split_write_held: true, missing_record_held: true, missing_inventory_held: true,
      corrupt_record_held: true, previous_inventory_held: true, mid_round_replay_held: true,
      second_writer_held: true, killed_after_reservation_held: true, replay_after_kill_held: true,
    }, recovery, startup, coordination, restart, launcher_count: 6 + startup.launcher_count + coordination.servers + restart.servers, separate_successor: true, survivor_confirmed: true,
      missing_history_refused: true, relabeled_history_refused: true, changed_group_refused: true, wrong_database_refused: true,
      prior_group_held: true, live_pid_held: true, old_identity_held: true,
      live_launcher_stalled_service_held: true, live_launcher_service_shutdown_held: true,
      lost_service_channel_held: true, fresh_review_bytes: bytes, groups_cleared: true };
  } finally {
    if (successor && !closed) {
      for (const slot of ["new", "edge", "peer"]) writeFileSync(file + "." + slot + ".stop", "");
      await waitFor(() => closed, "failed successor cleanup", 7_000);
    }
  }
}
