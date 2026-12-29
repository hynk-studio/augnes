import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import {
  readLauncherEnrollmentV01 as read, reserveLauncherEnrollmentV01 as reserve,
} from "../../lib/vnext/native-host/codex-retirement-enrollment";
import type { LauncherRegistrationV01 as Registration } from "../../lib/vnext/native-host/codex-retirement-launchers";
import { CodexRetirementOwnersV01 as Owners } from "../../lib/vnext/native-host/codex-retirement-ipc";

export function locations(file: string) {
  return { inventory: file + ".inventory", records: file + ".records" };
}
const recordPath = (file: string) => path.join(locations(file).records, "registrations.json");
const inventoryPath = (file: string) => path.join(locations(file).inventory, "owners.sqlite");

// Storage-level probes reuse observed coordinates without creating a service
// or granting an assessment. Test the incomplete cohort and both write orders.
export function checkPartial(file: string, database: string, row: Registration) {
  const slots = ["ui", "peer"];
  const dirs = locations(file + ".multi");
  const writer = reserve(dirs, database, slots, "provision");
  writer.record(row);
  assert(!writer.current(true));
  assert.throws(() => writer.record(row));
  assert.throws(() => writer.record({ ...row, slot: "peer" }));
  assert.throws(() => writer.record({ ...row, slot: "peer", scope: "wrong" }));
  assert.throws(() => read(dirs, database, ["ui"]));
  assert.throws(() => read(dirs, database, slots));
  assert.throws(() => reserve(dirs, database, slots, "resume"));

  // Force failure after the separate record is synced but before the
  // inventory can commit. A complete-looking file must still be refused.
  const split = file + ".split";
  const other = reserve(locations(split), database, ["ui"], "provision");
  const db = new Database(inventoryPath(split), { fileMustExist: true });
  try {
    db.exec("CREATE TRIGGER interrupt BEFORE INSERT ON enrollment BEGIN SELECT RAISE(ABORT, 'fixture_interrupted'); END");
  } finally { db.close(); }
  assert.throws(() => other.record(row), /fixture_interrupted/);
  assert.equal(JSON.parse(readFileSync(recordPath(split), "utf8")).registrations.length, 1);
  assert.throws(() => read(locations(split), database, ["ui"]));
  assert.throws(() => reserve(locations(split), database, ["ui"], "resume"));
}

export function copies(file: string) {
  return { record: readFileSync(recordPath(file)), inventory: readFileSync(inventoryPath(file)) };
}

export async function checkChangedHistory(file: string, database: string, old: ReturnType<typeof copies>,
  duringReply: (alter: () => void) => Promise<void>, held: () => Promise<void>) {
  const record = recordPath(file), inventory = inventoryPath(file);
  const current = copies(file);
  function invalid() {
    assert.throws(() => read(locations(file), database, ["ui"]));
    assert.throws(() => Owners.reserveLaunchers(["ui"], database, locations(file), "resume"));
  }
  for (const name of [record, inventory]) {
    renameSync(name, name + ".saved");
    try {
      invalid();
      await held();
      assert(!existsSync(name));
    } finally { renameSync(name + ".saved", name); }
  }
  for (const [name, altered, restored] of [
    [record, Buffer.from("{"), current.record],
    [inventory, old.inventory, current.inventory],
  ] as const) {
    writeFileSync(name, altered);
    try { invalid(); await held(); } finally { writeFileSync(name, restored); }
  }
  const duplicate = path.join(locations(file).inventory, JSON.parse(old.record.toString()).epoch + ".epoch");
  writeFileSync(duplicate, "", { flag: "wx", mode: 0o600 });
  try { invalid(); await held(); } finally { renameSync(duplicate, file + ".parked"); }
  // Restoring both prior file contents cannot restore the independently
  // advanced generation marker in the trusted inventory directory.
  writeFileSync(inventory, old.inventory);
  writeFileSync(record, old.record);
  try { invalid(); await held(); } finally {
    writeFileSync(inventory, current.inventory);
    writeFileSync(record, current.record);
  }
  let replayed = false;
  try {
    await duringReply(() => { writeFileSync(record, old.record); replayed = true; });
    assert(replayed);
    invalid();
  } finally { writeFileSync(record, current.record); }
}

// A separate supervisor reserves the next generation and is killed before
// it can fork. It has no descendants. A second writer must never infer idle.
export async function interruptSupervisor(file: string, database: string, env: NodeJS.ProcessEnv) {
  const saved = copies(file);
  const child = fork(file, ["interrupt"], { execArgv: [], env, stdio: ["ignore", "ignore", "inherit", "ipc"] });
  const exit = once(child, "exit");
  const disconnected = once(child, "disconnect");
  const deadline = AbortSignal.timeout(4_000);
  try {
    const [event] = await once(child, "message", { signal: deadline });
    assert.equal(event, "reserved");
    assert.throws(() => Owners.reserveLaunchers(["ui"], database, locations(file), "resume"));
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    const [code, signal] = await exit;
    await disconnected;
    assert.equal(code, null);
    assert.equal(signal, "SIGKILL");
  }
  const pending = readFileSync(recordPath(file));
  assert.equal(JSON.parse(pending.toString()).registrations.length, 0);
  for (const data of [pending, saved.record]) {
    writeFileSync(recordPath(file), data);
    assert.throws(() => read(locations(file), database, ["ui"]));
    assert.throws(() => Owners.reserveLaunchers(["ui"], database, locations(file), "resume"));
  }
  writeFileSync(recordPath(file), pending);
}
