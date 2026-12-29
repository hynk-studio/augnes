import assert from "node:assert/strict";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { Socket } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import Database from "better-sqlite3";
import { CodexRetirementOwnersV01 as Owners } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { locations } from "./codex-retirement-enrollment";
import type { withLauncher } from "./codex-retirement-supervision";

// Withhold one real answer at the supervisor, without changing the service.
async function loseReply<T>(socket: Socket, send: () => Promise<T>, afterPreflight = false) {
  const emit = socket.emit;
  const chunks: Buffer[] = [];
  socket.emit = new Proxy(emit, {
    apply(target, receiver, args) {
      if (args[0] === "data") {
        if (!afterPreflight) { chunks.push(args[1]); return true; }
        if (args[1].includes(10)) afterPreflight = false;
      }
      return Reflect.apply(target, receiver, args);
    },
  });
  try {
    const result = await send();
    const bytes = Buffer.concat(chunks);
    assert(bytes.length && bytes.at(-1) === 10);
    return { result, bytes };
  } finally { socket.emit = emit; }
}

export async function checkRosterDrain(file: string, database: string, launch: typeof withLauncher, recoveryPublicKey: string) {
  const prefix = file + ".roster", a = prefix + ".a", b = prefix + ".b";
  const dirs = locations(prefix);
  const owners = Owners.reserveLaunchers(["ui", "peer"], database, { ...dirs, recoveryPublicKey }, "provision", 700);
  const db = new Database(database, { readonly: true, fileMustExist: true });
  const scope = { database, locations: dirs, slots: ["ui", "peer"] };
  try {
    for (const leaf of [a, b]) {
      for (const suffix of ["", ".fresh", ".partial"]) await db.backup(leaf + suffix + ".db");
    }
  } finally { db.close(); }
  async function both(name: string, signal?: string) {
    if (signal) for (const leaf of [a, b]) writeFileSync(leaf + "." + signal, "");
    const deadline = performance.now() + 3_000;
    while (![a, b].every(leaf => existsSync(leaf + "." + name))) {
      assert(performance.now() < deadline, name);
      await delay(10);
    }
  }
  await launch(file, a, async left => {
    await owners.register("ui", left);
    await assert.rejects(owners.beginRosterDrain());
    await launch(file, b, async (right, ownership) => {
      await owners.register("peer", right);
      await owners.permitLaunch("ui");
      // Let the first service pin its enrollment before the next intent write.
      const deadline = performance.now() + 3_000;
      while (!existsSync(a + ".online")) {
        assert(performance.now() < deadline, "first application online");
        await delay(10);
      }
      await owners.permitLaunch("peer");
      await both("online");
      assert(await owners.checkLaunchReadiness("ui"));
      await assert.rejects(owners.beginRosterDrain());
      assert(await owners.checkRosterReadiness());
      const record = path.join(dirs.records, "registrations.json");
      const checkpoint = () => JSON.parse(readFileSync(record, "utf8"));
      const stored = checkpoint();
      await both("closed", "probeclosed");
      writeFileSync(b + ".busy", "");
      assert.equal(await owners.openRosterAdmission(), false);
      renameSync(b + ".busy", b + ".available");
      assert(await owners.openRosterAdmission());
      assert.equal(checkpoint().ingressOpen, true);
      await both("active", "startwork");
      const socket = right.stdio[4];
      assert(socket instanceof Socket);
      const stale = owners.openRosterAdmission();
      const { result: handle, bytes } = await loseReply(socket, () => owners.beginRosterDrain());
      assert.equal(await stale, false);
      assert.equal(checkpoint().ingressOpen, undefined);
      assert.equal(handle.initial.status, "hold");
      assert.deepEqual(handle.initial.slots.map(s => s.status), ["draining", "hold"]);
      await assert.rejects(owners.beginRosterDrain());
      assert.equal(await owners.checkRosterReadiness(), false);
      const sample = handle.inspect();
      assert.equal((await handle.abort()).status, "hold");
      assert.equal((await sample).status, "draining");
      await both("checked", "paused");
      const partial = await handle.inspect();
      assert.deepEqual(partial.slots.map(s => s.status), ["drained", "draining"]);
      assert.equal(partial.status, "draining");
      await both("settled", "finish");
      const final = handle.inspect();
      socket.emit("data", bytes); // old challenge said draining
      assert.equal((await final).status, "drained");

      // A previous complete answer cannot replace a current enrollment.
      renameSync(record, record + ".saved");
      try { assert.equal((await handle.abort()).status, "hold"); }
      finally { renameSync(record + ".saved", record); }
      assert.equal((await handle.inspect()).status, "drained");
      assert.equal((await handle.abort()).status, "reopened");
      assert(await owners.checkRosterReadiness());
      await both("blocked", "localonly");
      assert(await owners.openRosterAdmission());
      await both("verified", "reopened");
      await both("prepared");
      const retry = await owners.beginRosterDrain();
      const recovery = await loseReply(socket, () => retry.abort(), true);
      assert.equal(recovery.result.status, "hold");
      assert.equal(await owners.checkRosterReadiness(), false);
      assert.equal(await owners.openRosterAdmission(), false);
      assert.match(recovery.bytes.toString(), / abort reopened\n$/u);
      await both("skewheld", "skew");
      assert.equal((await retry.inspect()).status, "reopened");
      assert(await owners.checkRosterReadiness());
      assert(await owners.openRosterAdmission());
      await both("positive", "restored");
      const next = await owners.beginRosterDrain();
      assert.equal(next.initial.status, "drained");
      assert.equal((await handle.abort()).status, "hold");
      socket.write(recovery.bytes.toString().replace("abort reopened", "abort"));
      assert.equal((await next.inspect()).status, "drained");
      // Deliver abort to A, break B's channel before its abort is sent.
      const first = left.stdio[4];
      assert(first instanceof Socket);
      let replies = "", dropped = 0;
      const capture = (chunk: Buffer) => { replies += chunk.toString(); };
      first.on("data", capture);
      const write = socket.write;
      socket.write = new Proxy(write, {
        apply(target, receiver, args) {
          if (String(args[0]).endsWith(" abort\n")) {
            dropped++;
            socket.destroy();
            return false;
          }
          return Reflect.apply(target, receiver, args);
        },
      });
      try { assert.equal((await next.abort()).status, "hold"); }
      finally { first.off("data", capture); socket.write = write; }
      assert.equal(dropped, 1);
      assert.match(replies, / abort reopened\n$/u);
      await ownership();
      assert.equal((await next.inspect()).status, "hold");
      assert.equal((await next.abort()).status, "hold");
      assert.equal(await owners.checkRosterReadiness(), false);
      assert.equal(await owners.openRosterAdmission(), false);
      await assert.rejects(owners.beginRosterDrain());
      await both("held", "lost");
      const finalState = checkpoint();
      assert.equal(finalState.ingressOpen, undefined);
      assert.equal(finalState.epoch, stored.epoch);
      assert.deepEqual(finalState.registrations, stored.registrations);
      assert.deepEqual(finalState.startup, stored.startup);
      assert.notEqual(finalState.recovery.revision, stored.recovery.revision);
      assert.equal(left.listenerCount("message") + right.listenerCount("message"), 0);
    }, "coordinated", 10_000, scope);
  }, "coordinated", 10_000, scope);
  return {
    servers: 2, incomplete_held: true, stale_readiness_held: true, lost_ack_held: true,
    fresh_inspect_without_reissue: true, overlapping_commands_held: true,
    initially_closed: true, delayed_body_held: true, busy_member_held: true, local_reopen_held: true, http_approve_and_cancel: true,
    lost_ack_fresh_starts: 0, recovered_fresh_starts: 2, partial_abort_fresh_starts: 0,
    http_starts_fenced: true, isolated_cancel_and_completion: true, late_reply_ignored: true,
    missing_enrollment_held: true, abort_same_owners: true, exact_replay_without_duplicate: true,
    lost_abort_ack_held_until_inspection: true, stale_abort_held: true, lost_channel_held_with_live_servers: true, receipts_unchanged: true,
  };
}
