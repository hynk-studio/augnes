import assert from "node:assert/strict";
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Writable } from "node:stream";
import Database from "better-sqlite3";
import { CodexRetirementOwnersV01 as Owners } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { launchFrameV01 } from "../../lib/vnext/native-host/codex-enrolled-start";
import { inspectEnrolledStartupV01 as inspect } from "../../lib/vnext/native-host/codex-retirement-enrollment";
import { locations } from "./codex-retirement-enrollment";
import type { withLauncher } from "./codex-retirement-supervision";

async function waitForSignal(prefix: string, name: string) {
  const deadline = performance.now() + 3_000;
  while (!existsSync(prefix + "." + name)) {
    assert(performance.now() < deadline, name);
    await delay(10);
  }
}

async function outcome(prefix: string, expected: "started" | "denied") {
  await waitForSignal(prefix, expected);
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
  const roster = ["ui", "peer"];
  const owners = Owners.reserveLaunchers(roster, database, { ...locations(ui), recoveryPublicKey }, "provision", 900);
  const history = () => inspect(locations(ui), database, roster);
  const receipts = (first: string, second: string) => {
    assert.deepEqual(history(), { status: "retain", slots: [
      { slot: "ui", process: "present", receipt: first },
      { slot: "peer", process: "present", receipt: second },
    ] });
  };
  const permit = () => owners.permitLaunch("ui");
  // The already migrated test database stays untouched by route exercises.
  const source = new Database(database, { readonly: true, fileMustExist: true });
  try { await source.backup(ui + ".db"); } finally { source.close(); }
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
      assert.equal(history().status, "unavailable");
      other.spawnargs.splice(2, 0, "--codex-retirement-ipc-v1");
      try { await assert.rejects(permit); } finally { other.spawnargs.splice(2, 1); }
      await intercept(child.stdin!, permit, frame => {
        receipts("unconfirmed", "unissued"); // committed before the first byte
        replay = frame;
        return frame;
      });
      await outcome(ui, "started");
      await assert.rejects(permit);
      assert(!existsSync(peer + ".entered"));
      assert.equal(await owners.checkRosterReadiness(), false);
      await assert.rejects(owners.checkLaunchReadiness("peer"));
      // Drop the first positive response at the supervisor and replay it
      // during a later probe after the application stops accepting work.
      let delayed: unknown;
      child.prependOnceListener("message", value => {
        assert(value && typeof value === "object" && "result" in value && "protocol" in value);
        assert.equal(value.result, true);
        delayed = structuredClone(value);
        value.protocol = "dropped";
      });
      const probe = () => owners.checkLaunchReadiness("ui");
      await assert.rejects(probe, /retirement_owner_unavailable/);
      assert(delayed);
      await assert.rejects(permit);
      receipts("unconfirmed", "unissued");
      writeFileSync(ui + ".busy", "");
      child.prependOnceListener("message", () => child.emit("message", delayed));
      assert.equal(await probe(), false);
      unlinkSync(ui + ".busy");
      child.prependOnceListener("message", value => {
        assert(value && typeof value === "object" && "generation" in value);
        value.generation = "stale";
      });
      await assert.rejects(probe, /retirement_owner_unavailable/);
      receipts("unconfirmed", "unissued");
      assert(await probe());
      receipts("acknowledged", "unissued");
      assert.equal(await owners.checkRosterReadiness(), false);
      assert.equal(inspect(locations(ui), database, [...roster].reverse()).status, "unavailable");
      await owners.permitLaunch("peer");
      await outcome(peer, "started");
      receipts("acknowledged", "unconfirmed");
      assert(await owners.checkRosterReadiness());
      receipts("acknowledged", "acknowledged");
      const stored = readFileSync(record);
      writeFileSync(ui + ".broken", "");
      assert.equal(await owners.checkRosterReadiness(), false);
      unlinkSync(ui + ".broken");
      assert(await owners.checkRosterReadiness());
      // Sample the same service before, during and after a real route mismatch.
      // The historical acknowledgement is unchanged across all three rounds.
      writeFileSync(ui + ".exercise", "");
      await waitForSignal(ui, "swapped");
      assert.equal(await probe(), false);
      assert.equal(await owners.checkRosterReadiness(), false);
      writeFileSync(ui + ".restore", "");
      await waitForSignal(ui, "restored");
      assert(await owners.checkRosterReadiness());
      writeFileSync(ui + ".confirmed", "");
      await waitForSignal(ui, "draining");
      assert.equal(await probe(), false);
      assert.equal(await owners.checkRosterReadiness(), false);
      writeFileSync(ui + ".reopen", "");
      await waitForSignal(ui, "reopened");
      assert(await probe());
      assert(await owners.checkRosterReadiness());
      writeFileSync(ui + ".retry", "");
      await waitForSignal(ui, "dispatched");
      assert.equal(await probe(), false);
      assert.deepEqual(readFileSync(record), stored);
      assert.equal(child.listenerCount("message"), 0);
    }, true);
  }, true);

  for (const fault of ["wrong_mode", "replay", "truncated", "extra", "split", "intent", "disconnect", "deadline"]) {
    const prefix = ui + "." + fault;
    const next = reserve(prefix);
    await launch(file, prefix, async child => {
      if (fault === "disconnect") {
        await next.register("ui", child);
        child.disconnect(); // leave the independent pipe open
      } else if (fault === "split" || fault === "intent") {
        if (fault === "intent") await next.register("ui", child);
        const dirs = locations(prefix);
        const db = new Database(path.join(dirs.inventory, "owners.sqlite"), { fileMustExist: true });
        try {
          db.exec("CREATE TRIGGER interrupt BEFORE INSERT ON enrollment BEGIN SELECT RAISE(ABORT, 'start_interrupted'); END");
        } finally { db.close(); }
        if (fault === "intent") {
          await assert.rejects(next.permitLaunch("ui"), /start_interrupted/);
          assert(!child.stdin!.writableEnded && !existsSync(prefix + ".entered"));
          assert.equal(inspect(dirs, database, ["ui"]).status, "unavailable");
        } else {
          await assert.rejects(next.observeLaunch("ui", child), /start_interrupted/);
          const saved = JSON.parse(readFileSync(path.join(dirs.records, "registrations.json"), "utf8"));
          assert.equal(saved.recovery.pending.length, 1);
        }
        await assert.rejects(next.permitLaunch("ui"));
        child.stdin!.end();
      } else if (fault !== "deadline") {
        await next.register("ui", child);
        if (fault === "replay") {
          assert(replay?.length);
          child.stdin!.end(replay);
        } else {
          await intercept(child.stdin!, () => next.permitLaunch("ui"), frame =>
            fault === "wrong_mode" ? Buffer.from(launchFrameV01(next.launcherRegistrations()[0]!, true)) :
            fault === "truncated" ? frame.subarray(0, -1) : Buffer.concat([frame, frame]));
        }
      }
      await outcome(prefix, "denied");
    }, true, fault === "deadline" ? 600 : 10_000);
    assert(!existsSync(prefix + ".started"));
  }
  return { launcher_count: 10, coordinated_permit_refused_by_legacy: true, staged_held: true, partial_held: true, missing_record_held: true,
    misplaced_switch_refused: true, independent_permits: true, duplicate_refused: true, replay_refused: true, truncation_refused: true,
    trailing_refused: true, disconnect_refused: true, deadline_refused: true, operator_authority_preserved: true,
    split_write_held: true, authorized_starts: 2, readiness: {
      pre_intent_unavailable: true, mixed_mode_refused: true, intent_before_write: true, failed_intent_held: true,
      lost_reply_held: true, delayed_reply_ignored: true, generation_checked: true, fresh_probe_without_reissue: true,
      partial_roster_held: true, roster_order_checked: true, full_roster_confirmed: true, changed_readiness_held: true,
      repeat_probe_no_rewrite: true,
    }, application: {
      before_permit_held: true, missing_handler_held: true, operator_session_required: true,
      injected_host_refused: true, replaced_host_not_ready: true, missing_host_no_fallback: true,
      repository_dispatch_guarded: true, automation_host_separate: true,
      separate_bundle_refusal_preserved: true, lookalike_error_hidden: true,
      restored_owner_confirmed: true, live_start_and_read_same_owner: true, closed_owner_held: true,
    }, drain: {
      pending_body_held: true, stale_start_refused: true, stale_repository_request_refused: true,
      session_rollback_and_reuse: true, readiness_withdrawn_and_restored: true,
      live_start_and_resume_refused: true, authenticated_read_approval_cancel: true,
      result_before_cleanup_held: true, cancelled_readback: true, one_invocation: true,
      stale_abort_refused: true, sealed_owner_not_ready: true,
    } };
}
