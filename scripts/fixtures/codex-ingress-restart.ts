import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import Database from "better-sqlite3";
import { CodexRetirementOwnersV01 as Owners } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { locations } from "./codex-retirement-enrollment";
import type { withLauncher } from "./codex-retirement-supervision";

async function waitFor(check: () => boolean, name: string, limit = 3_000) {
  const deadline = performance.now() + limit;
  while (!check()) {
    assert(performance.now() < deadline, name);
    await delay(10);
  }
}

async function cohort(file: string, database: string, recoveryPublicKey: string, launch: typeof withLauncher,
  mode: "provision" | "resume") {
  const base = file + ".ingress-restart";
  const prefix = base + (mode === "provision" ? ".old" : ".new");
  const dirs = locations(base);
  const slots = ["ui"];
  const owners = Owners.reserveLaunchers(slots, database, { ...dirs, recoveryPublicKey }, mode);
  const db = new Database(database, { readonly: true, fileMustExist: true });
  try { await db.backup(prefix + ".db"); } finally { db.close(); }
  await launch(file, prefix, async child => {
    await owners.register("ui", child);
    await owners.permitLaunch("ui");
    await waitFor(() => existsSync(prefix + ".online"), "ingress application online");
    assert(await owners.checkRosterReadiness());
    if (mode === "provision") {
      assert.equal(await owners.openRosterAdmission(), true);
      const drain = await owners.beginRosterDrain();
      assert.equal(drain.initial.status, "drained");
      return; // Leave the drain in place when the original supervisor exits.
    }
    // The request must happen after fresh readiness, on the replacement listener.
    writeFileSync(prefix + ".probeclosed", "");
    await waitFor(() => existsSync(prefix + ".closed"), "resumed ingress refused start");
    assert.equal(await owners.openRosterAdmission(), true);
    writeFileSync(prefix + ".startwork", "");
    await waitFor(() => existsSync(prefix + ".active"), "resumed ingress started work");
  }, "coordinated", 10_000, { database, locations: dirs, slots });
}

export async function runIngressPredecessor(file: string, database: string, recoveryPublicKey: string, launch: typeof withLauncher) {
  await cohort(file, database, recoveryPublicKey, launch, "provision");
}

export async function checkIngressRestart(file: string, database: string, launch: typeof withLauncher, recoveryPublicKey: string) {
  const prior = fork(file, ["ingress-predecessor", database, recoveryPublicKey], {
    execArgv: [], stdio: ["ignore", "pipe", "pipe", "ipc"],
    env: { NODE_ENV: "test", AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE: "1",
      TMPDIR: path.dirname(file), NODE_PATH: path.resolve("node_modules") },
  });
  prior.stdout!.resume();
  prior.stderr!.pipe(process.stderr, { end: false });
  let failure: Error | undefined;
  prior.on("error", error => { failure = error; });
  const exited = () => prior.exitCode !== null || prior.signalCode !== null;
  const settled = () => exited() && !prior.connected && prior.stdout!.closed && prior.stderr!.closed;
  try {
    await waitFor(settled, "ingress predecessor exit and stream cleanup", 7_000);
    assert.ifError(failure);
    assert.equal(prior.exitCode, 0);
  } finally {
    if (!settled()) {
      writeFileSync(file + ".ingress-restart.old.stop", "");
      const kill = setTimeout(() => { if (!exited()) prior.kill("SIGKILL"); }, 3_000);
      try { await waitFor(settled, "failed ingress predecessor cleanup", 4_000); } finally { clearTimeout(kill); }
    }
  }
  await cohort(file, database, recoveryPublicKey, launch, "resume");
  return { servers: 2, drained_predecessor_exited: true, resume_and_readiness_held: true, explicit_open_started_work: true };
}
