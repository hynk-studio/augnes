import assert from "node:assert/strict";
import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  inspectInterruptedLaunchV01 as inspect, readLauncherEnrollmentV01 as read,
} from "../../lib/vnext/native-host/codex-retirement-enrollment";
import { CodexRetirementOwnersV01 as Owners } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { assessCodexProcessRetirementForTestV01 as assess } from "../../lib/vnext/native-host/codex-runtime-retirement";
import { locations } from "./codex-retirement-enrollment";
import type { withLauncher } from "./codex-retirement-supervision";

const slots = ["ui", "peer"];

// The old supervisor only receives the verifier. Leave one service staged
// while a second service in the same reservation is fully registered.
export async function interruptAdmission(file: string, database: string, recoveryPublicKey: string, launch: typeof withLauncher) {
  const dirs = locations(file + ".edge");
  const owners = Owners.reserveLaunchers(slots, database, { ...dirs, recoveryPublicKey }, "provision");
  function held(present: number, admitted: number) {
    assert.deepEqual(inspect(dirs, database, slots), { status: "retain", supervisor_absent: false,
      present, admitted, staged: 1, missing: 1 - admitted });
    assert.throws(() => owners.snapshot());
    assert.throws(() => read(dirs, database, slots));
  }
  await launch(file, file + ".edge", async child => {
    await owners.observeLaunch("ui", child);
    held(1, 0);
    await launch(file, file + ".peer", async peer => {
      await owners.register("peer", peer);
      held(2, 1);
      await assert.rejects(owners.register("ui", peer));
    });
    held(1, 1);
  });
  held(0, 1);
}

type Args = Parameters<typeof assess>;

export async function verifyRecovery(file: string, key: KeyObject, input: Args[0], offline: Args[2],
  bytes: number, launch: typeof withLauncher) {
  const database = input.inventory.databases[0]!.path;
  const dirs = locations(file + ".edge");
  const view = inspect(dirs, database, slots);
  assert(view.status === "review" && view.supervisor_absent && view.present === 0 && !view.missing &&
    view.admitted === 1 && view.staged === 1);
  assert.equal(inspect(dirs, database, ["ui"]).status, "unavailable");
  assert.throws(() => Owners.reserveLaunchers(slots, database, dirs, "resume"));
  const approve = (binding: string, signer: KeyObject) => ({
    binding, signature: sign(null, Buffer.from(binding), signer).toString("base64"),
  });
  const recover = (permit: ReturnType<typeof approve>) => Owners.recoverLaunchers(slots, database, dirs, permit);
  const other = generateKeyPairSync("ed25519");
  const wrong = approve(view.binding, other.privateKey);
  assert.throws(() => recover(wrong), /approval_required/);
  assert.throws(() => recover(approve(view.binding + "x", key)), /approval_required/);
  assert.throws(() => Owners.recoverLaunchers(slots, database, {
    ...dirs, recoveryPublicKey: other.publicKey.export({ type: "spki", format: "der" }).toString("base64"),
  }, wrong));
  const permit = approve(view.binding, key);
  const record = path.join(dirs.records, "registrations.json");
  const saved = readFileSync(record);
  writeFileSync(record, "{}");
  try {
    assert.equal(inspect(dirs, database, slots).status, "unavailable");
    assert.throws(() => recover(permit));
  } finally { writeFileSync(record, saved); }
  assert.deepEqual(inspect(dirs, database, slots), view);
  const next = recover(permit);
  assert.throws(() => recover(permit));
  assert.throws(() => next.snapshot());
  assert.throws(() => read(dirs, database, slots));
  await launch(file, file + ".replacement", async child => {
    await next.observeLaunch("ui", child);
    assert.throws(() => next.snapshot());
    const first = await next.register("ui", child);
    assert.throws(() => next.snapshot());
    await launch(file, file + ".replacement-peer", async peer => {
      const second = await next.register("peer", peer);
      assert.deepEqual(read(dirs, database, slots).expected, [first, second]);
      const hosts = [first, second];
      const result = await assess({ ...input, inventory: { ...input.inventory, hosts } }, next, offline);
      assert.equal(result.disposition, "review");
      assert.equal(result.review_bytes, bytes);
      assert.equal(result.hosts, 2);
      assert.equal(result.databases, input.inventory.databases.length);
      assert.equal(result.stores, input.inventory.stores.length);
    });
  });
  assert.equal(inspect(dirs, database, slots).status, "retain");
  assert.throws(() => Owners.reserveLaunchers(slots, database, dirs, "resume"), /previous_owner_present/);
  return { mixed_cohort_held: true, live_supervisor_held: true, smaller_roster_refused: true,
    ordinary_resume_refused: true, wrong_signer_refused: true, changed_binding_refused: true,
    verifier_substitution_refused: true, damaged_record_refused: true, replay_refused: true,
    empty_reservation: true, complete_roster_required: true, live_supervisor_restart_refused: true,
    fresh_hosts: 2, databases: input.inventory.databases.length, stores: input.inventory.stores.length,
    fresh_review_bytes: bytes };
}
