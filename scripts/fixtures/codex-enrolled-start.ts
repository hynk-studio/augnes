import assert from "node:assert/strict";
import { existsSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Writable } from "node:stream";
import Database from "better-sqlite3";
import { CodexRetirementOwnersV01 as Owners } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { locations } from "./codex-retirement-enrollment";
import type { withLauncher } from "./codex-retirement-supervision";

async function outcome(prefix: string, expected: "started" | "denied") {
  const deadline = performance.now() + 3_000;
  while (!existsSync(prefix + "." + expected)) {
    assert(performance.now() < deadline, "service start outcome");
    await delay(10);
  }
  assert.equal(existsSync(prefix + ".entered"), expected === "started");
  assert(!existsSync(prefix + (expected === "started" ? ".denied" : ".started")));
}

// Intercept only the supervisor's own one-shot write. Keep the frame in memory.
async function intercept(pipe: Writable, send: () => Promise<unknown>, change: (frame: Buffer) => Buffer) {
  const original = pipe.end;
  pipe.end = new Proxy(original, {
    apply(target, receiver, args) {
      assert(typeof args[0] === "string" || Buffer.isBuffer(args[0]));
      args[0] = change(Buffer.from(args[0]));
      return Reflect.apply(target, receiver, args);
    },
  });
  try { await send(); } finally { pipe.end = original; }
}

export async function checkEnrolledStart(file: string, database: string, launch: typeof withLauncher, recoveryPublicKey: string) {
  const reserve = (prefix: string, slots = ["ui"]) => Owners.reserveLaunchers(slots, database,
    { ...locations(prefix), recoveryPublicKey }, "provision");
  const ui = file + ".gate", peer = ui + ".peer";
  const owners = reserve(ui, ["ui", "peer"]);
  const permit = () => owners.permitLaunch("ui");
  let replay: Buffer | undefined;
  await launch(file, ui, async child => {
    await owners.observeLaunch("ui", child);
    await assert.rejects(permit);
    await owners.register("ui", child);
    await assert.rejects(permit);
    await launch(file, peer, async other => {
      await owners.register("peer", other);
      const record = path.join(locations(ui).records, "registrations.json");
      renameSync(record, record + ".saved");
      try { await assert.rejects(permit); } finally { renameSync(record + ".saved", record); }
      // Simulate the gated switch appearing only among a service's arguments.
      child.spawnargs.splice(2, 0, "--codex-retirement-ipc-v1");
      try { await assert.rejects(permit); } finally { child.spawnargs.splice(2, 1); }
      assert(!existsSync(ui + ".entered") && !existsSync(peer + ".entered"));
      await intercept(child.stdin!, permit, frame => { replay = frame; return frame; });
      await outcome(ui, "started");
      await assert.rejects(permit);
      assert(!existsSync(peer + ".entered"));
      await owners.permitLaunch("peer");
      await outcome(peer, "started");
    }, true);
  }, true);

  for (const fault of ["replay", "truncated", "extra", "split", "disconnect", "deadline"]) {
    const prefix = ui + "." + fault;
    const next = reserve(prefix);
    await launch(file, prefix, async child => {
      if (fault === "disconnect") {
        await next.register("ui", child);
        child.disconnect(); // leave the independent pipe open
      } else if (fault === "split") {
        const dirs = locations(prefix);
        const db = new Database(path.join(dirs.inventory, "owners.sqlite"), { fileMustExist: true });
        try {
          db.exec("CREATE TRIGGER interrupt BEFORE INSERT ON enrollment BEGIN SELECT RAISE(ABORT, 'start_interrupted'); END");
        } finally { db.close(); }
        await assert.rejects(next.observeLaunch("ui", child), /start_interrupted/);
        const saved = JSON.parse(readFileSync(path.join(dirs.records, "registrations.json"), "utf8"));
        assert.equal(saved.recovery.pending.length, 1);
        await assert.rejects(next.permitLaunch("ui"));
        child.stdin!.end();
      } else if (fault !== "deadline") {
        await next.register("ui", child);
        if (fault === "replay") {
          assert(replay?.length);
          child.stdin!.end(replay);
        } else {
          await intercept(child.stdin!, () => next.permitLaunch("ui"), frame =>
            fault === "truncated" ? frame.subarray(0, -1) : Buffer.concat([frame, frame]));
        }
      }
      await outcome(prefix, "denied");
    }, true, fault === "deadline" ? 600 : 10_000);
    assert(!existsSync(prefix + ".started"));
  }
  return { launcher_count: 8, staged_held: true, partial_held: true, missing_record_held: true,
    misplaced_switch_refused: true, independent_permits: true, duplicate_refused: true, replay_refused: true, truncation_refused: true,
    trailing_refused: true, disconnect_refused: true, deadline_refused: true, operator_authority_preserved: true,
    split_write_held: true, authorized_starts: 2 };
}
