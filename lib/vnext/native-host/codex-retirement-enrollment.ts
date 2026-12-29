import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import {
  closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { createProtocolSha256V01 as digest } from "../protocol-primitives";
import { interactiveOwnerLocalScopeV01 as localScope } from "../runtime/live-interactive-owner";
import {
  bindLauncherContinuityV01, launchedServicePresentV01, launcherIdentityV01, type LauncherContinuityV01,
  type LauncherRegistrationV01 as Registration,
} from "./codex-retirement-launchers";
import {
  launchOccupantsGoneV01, launchPairGoneV01, observeInterruptedLaunchV01, recoveryVerifierV01, requireLaunchRecoveryApprovalV01,
  type LaunchRecoveryApprovalV01, type LaunchRecoveryV01,
} from "./codex-retirement-recovery";

/** Two private, dedicated locations under independently controlled parents.
 * The inventory is the lifecycle owner's trusted latest state. Neither path
 * is an application database or part of an ordinary runtime backup. */
export type EnrollmentLocationsV01 = Readonly<{ inventory: string; records: string; recoveryPublicKey?: string }>;

export type EnrolledAdmissionScopeV01 = Readonly<{
  database: string; locations: EnrollmentLocationsV01; slots: readonly string[];
}>;

type Receipt = "unissued" | "unconfirmed" | "acknowledged";
type Checkpoint = {
  epoch: string; registrations: readonly Registration[]; recovery?: LaunchRecoveryV01;
  // Indexed by the bound slot order, independent of registration order.
  startup?: readonly Receipt[];
  // All old records and every newly reserved cohort start closed.
  ingressOpen?: true;
};
const markerId = (state: Checkpoint) => state.recovery?.revision ?? state.epoch;
const occupants = (state: Checkpoint) => [...state.registrations, ...(state.recovery?.pending ?? [])];
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
function requireState(valid: unknown): asserts valid {
  if (!valid) throw new Error("retirement_enrollment_unverified");
}

function physical(file: string, directory = false) {
  const s = lstatSync(file, { bigint: true });
  requireState(realpathSync.native(file) === file && s.ino && Number(s.uid) === process.getuid?.() &&
    (Number(s.mode) & 0o077) === 0 && (directory ? s.isDirectory() : s.isFile() && s.nlink === BigInt(1)));
  return [String(s.dev), String(s.ino)];
}

function syncDirectory(dir: string) {
  const fd = openSync(dir, "r");
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

// Only the lifecycle owner provisions both directories, once. No restart
// operation creates files on a missing history or retries a partial install.
function provision(inventory: string, records: string, file: string) {
  for (const dir of [inventory, records]) {
    mkdirSync(dir, { mode: 0o700 });
    syncDirectory(path.dirname(dir));
  }
  closeSync(openSync(file, "wx", 0o600));
  syncDirectory(inventory);
}

function store(locations: EnrollmentLocationsV01, database: string, slots: readonly string[], initial: boolean) {
  const { inventory, records } = locations;
  const file = path.join(inventory, "owners.sqlite");
  const sidecar = path.join(records, "registrations.json");
  const scope = localScope(database);
  requireState(scope && (process.platform === "darwin" || process.platform === "linux") &&
    slots.length > 0 && slots.length <= 256 && new Set(slots).size === slots.length &&
    slots.every(s => typeof s === "string" && /^[a-z][a-z0-9_-]{0,63}$/u.test(s)) &&
    inventory !== records && [inventory, records].every(dir =>
      path.resolve(dir) === dir && realpathSync.native(path.dirname(dir)) === path.dirname(dir)));
  if (initial) provision(inventory, records, file);
  const binding = () => JSON.stringify([localScope(database), physical(inventory, true), physical(records, true), physical(file)]);
  const bound = binding();
  requireState(localScope(database) === scope && localScope(file) !== scope);

  function access<T>(write: boolean, body: (db: Database.Database) => T) {
    requireState(binding() === bound);
    const db = new Database(file, { readonly: !write, fileMustExist: true, timeout: 250 });
    try {
      if (write) db.pragma("synchronous = FULL");
      const run = db.transaction(() => {
        const result = body(db);
        requireState(binding() === bound);
        return result;
      });
      return write ? run.immediate() : run.deferred();
    } finally { db.close(); }
  }

  // The trusted directory carries one generation marker. Replacing both
  // file contents with a matching old pair cannot restore this name.
  const marker = (epoch: string) => path.join(inventory, epoch + ".epoch");

  function validate(rows: readonly Registration[]) {
    const ids = new Set<number>();
    const hosts = new Set<string>(), generations = new Set<string>(), missing = new Set(slots);
    for (const row of rows) {
      requireState(Object.keys(row).sort().join(",") === "generation,host,launcher,scope,service,slot" &&
        missing.delete(row.slot) && row.scope === scope && typeof row.host === "string" &&
        /^sha256:[0-9a-f]{64}$/u.test(row.host) && typeof row.generation === "string" && uuid.test(row.generation));
      hosts.add(row.host);
      generations.add(row.generation);
      ids.add(row.launcher);
      ids.add(row.service);
    }
    requireState(hosts.size === rows.length && generations.size === rows.length && ids.size === rows.length * 2);
  }

  function evidence(value: Checkpoint) {
    return JSON.stringify({ schema: 1, bound, slots, epoch: value.epoch,
      expected: value.registrations.map(launcherIdentityV01), content: digest(JSON.stringify(value)) });
  }

  function load(db: Database.Database) {
    physical(sidecar);
    requireState(lstatSync(sidecar).size <= 256 * 1024);
    const raw = readFileSync(sidecar, "utf8");
    const value: Checkpoint = JSON.parse(raw);
    requireState(JSON.stringify(value) === raw && typeof value.epoch === "string" && uuid.test(value.epoch) &&
      Array.isArray(value.registrations) && value.registrations.length <= slots.length);
    requireState(readdirSync(inventory).filter(name => name.endsWith(".epoch")).length === 1);
    if (value.recovery) {
      const { revision, pending, supervisor, publicKey } = value.recovery;
      requireState(typeof revision === "string" && uuid.test(revision) && Array.isArray(pending) &&
        Number.isSafeInteger(supervisor) && supervisor >= 2 && supervisor <= 0x7fff_ffff);
      recoveryVerifierV01(publicKey);
    }
    if (value.startup !== undefined) {
      requireState(value.recovery && !value.recovery.pending.length && value.registrations.length === slots.length &&
        Array.isArray(value.startup) && value.startup.length === slots.length &&
        value.startup.every(r => r === "unissued" || r === "unconfirmed" || r === "acknowledged") &&
        value.startup.some(r => r !== "unissued"));
    }
    if (value.ingressOpen !== undefined) {
      requireState(value.ingressOpen === true && value.startup?.every(r => r === "acknowledged"));
    }
    physical(marker(markerId(value)));
    validate(occupants(value));
    const saved = db.prepare("SELECT evidence FROM enrollment WHERE id = 1").pluck().get();
    requireState(saved === evidence(value));
    return value;
  }

  // The writer holds BEGIN IMMEDIATE and has compared its exact
  // predecessor. An interruption before SQLite commit leaves a mismatch or
  // an incomplete reservation. Neither can be promoted by a reader.
  function save(db: Database.Database, value: Checkpoint, priorEpoch?: string) {
    validate(occupants(value));
    if (priorEpoch || (initial && !occupants(value).length)) {
      if (priorEpoch) renameSync(marker(priorEpoch), marker(markerId(value)));
      else closeSync(openSync(marker(markerId(value)), "wx", 0o600));
      syncDirectory(inventory);
    }
    const temp = path.join(records, randomUUID() + ".tmp");
    const fd = openSync(temp, "wx", 0o600);
    try { writeFileSync(fd, JSON.stringify(value)); fsyncSync(fd); } finally { closeSync(fd); }
    renameSync(temp, sidecar);
    syncDirectory(records);
    db.prepare("INSERT OR REPLACE INTO enrollment (id, evidence) VALUES (1, ?)").run(evidence(value));
  }

  function complete(value: Checkpoint) {
    requireState(value.registrations.length === slots.length);
    const history = { kind: "restart" as const, previous: value.registrations,
      expected: value.registrations.map(launcherIdentityV01) };
    return { history, route: bindLauncherContinuityV01(slots, database, history) };
  }
  function inspect(value: Checkpoint) {
    requireState(value.recovery);
    return observeInterruptedLaunchV01(value.recovery, value.registrations, slots.length, evidence(value));
  }
  return { access, load, save, complete, evidence, inspect };
}

/** Read-only binding in a coordinated service. The original startup
 * permit, process pair, enrollment and epoch must all agree. A revision
 * captured at request entry cannot survive a close and later reopen. */
export function bindEnrolledAdmissionV01(
  scope: EnrolledAdmissionScopeV01, row: Pick<Registration, "host" | "generation" | "launcher" | "service">,
) {
  const slots = [...scope.slots];
  const s = store(scope.locations, scope.database, slots, false);
  const initial = s.access(false, s.load);
  const member = initial.registrations.find(r => r.launcher === row.launcher && r.service === row.service &&
    r.host === row.host && r.generation === row.generation);
  const attached = () => process.connected && process.ppid === row.launcher && process.pid === row.service;
  requireState(attached() && member && initial.recovery && initial.startup &&
    initial.startup[slots.indexOf(member.slot)] === "unconfirmed");
  const supervisor = initial.recovery.supervisor;
  return (): string | null => {
    try {
      const state = s.access(false, s.load);
      if (!attached() || state.epoch !== initial.epoch || !state.ingressOpen ||
          state.recovery?.supervisor !== supervisor) return null;
      process.kill(supervisor, 0); // Absence veto only. A PID cannot grant admission.
      return state.recovery.revision;
    } catch { return null; }
  };
}

/** Read only the last complete, independently matched cohort. No liveness
 * claim and no authority to spawn, assess retirement or modify either file. */
export function readLauncherEnrollmentV01(
  locations: EnrollmentLocationsV01, database: string, slots: readonly string[],
) {
  const s = store(locations, database, [...slots], false);
  return s.access(false, db => s.complete(s.load(db)).history);
}

/** Read-only. Missing evidence can never authorize a reservation. */
export function inspectInterruptedLaunchV01(
  locations: EnrollmentLocationsV01, database: string, slots: readonly string[],
) {
  try {
    const s = store(locations, database, [...slots], false);
    return s.access(false, db => s.inspect(s.load(db)));
  } catch { return { status: "unavailable" as const }; }
}

/** Historical receipts and present process evidence only. A successor
 * still needs a fresh reservation. An old acknowledgement grants nothing. */
export function inspectEnrolledStartupV01(
  locations: EnrollmentLocationsV01, database: string, slots: readonly string[],
) {
  try {
    const roster = [...slots];
    const s = store(locations, database, roster, false);
    const saved = s.access(false, s.load);
    const { recovery, registrations, startup } = saved;
    requireState(recovery && startup);
    s.complete(saved);
    const gone = () => launchOccupantsGoneV01(registrations, recovery.supervisor);
    const clear = gone();
    const entries = roster.map((slot, index) => {
      const row = registrations.find(item => item.slot === slot)!;
      const process = launchedServicePresentV01(row.launcher, row.service) ? "present" as const :
        launchPairGoneV01(row) ? "absent" as const : "unknown" as const;
      return { slot, receipt: startup[index]!, process };
    });
    // Keep the process probes outside SQLite. Discard a superseded view.
    s.access(false, db => requireState(s.evidence(s.load(db)) === s.evidence(saved)));
    const restartable = clear && entries.every(item => item.process === "absent") && gone();
    return { status: restartable ? "restartable" as const : "retain" as const, slots: entries };
  } catch { return { status: "unavailable" as const }; }
}

/** Internal to the supervisor. Reserve before ANY fork. No SQLite handle or
 * transaction crosses an IPC wait. An unavailable slot blocks the whole set. */
export function reserveLauncherEnrollmentV01(
  locations: EnrollmentLocationsV01, database: string, roster: readonly string[], mode: "provision" | "resume",
) {
  requireState(mode === "provision" || mode === "resume");
  return reserve(locations, database, roster, mode);
}

export function recoverLauncherEnrollmentV01(
  locations: EnrollmentLocationsV01, database: string, roster: readonly string[], approval: LaunchRecoveryApprovalV01,
) {
  return reserve(locations, database, roster, "recover", approval);
}

function reserve(
  locations: EnrollmentLocationsV01, database: string, roster: readonly string[],
  mode: "provision" | "resume" | "recover", approval?: LaunchRecoveryApprovalV01,
) {
  const requestedKey = locations.recoveryPublicKey;
  if (requestedKey !== undefined) recoveryVerifierV01(requestedKey);
  const slots = [...roster];
  const s = store(locations, database, slots, mode === "provision");
  let checkpoint: Checkpoint = { epoch: randomUUID(), registrations: [] };
  let predecessor: { supervisor: number; rows: readonly Registration[] } | undefined;
  const history = s.access(true, (db): LauncherContinuityV01 => {
    let previous: LauncherContinuityV01 = { kind: "initial" };
    let priorEpoch: string | undefined;
    let publicKey = requestedKey;
    if (mode === "provision") {
      db.exec("CREATE TABLE enrollment (id INTEGER PRIMARY KEY CHECK (id = 1), evidence TEXT NOT NULL)");
    } else {
      const saved = s.load(db);
      priorEpoch = markerId(saved);
      publicKey = saved.recovery?.publicKey;
      requireState(requestedKey === undefined || publicKey === requestedKey);
      if (mode === "recover") {
        const review = s.inspect(saved);
        requireState(approval && saved.recovery && review.status === "review");
        requireLaunchRecoveryApprovalV01(approval, review.binding, saved.recovery.publicKey);
        // Only absence evidence carries forward. Staged identities are never admitted.
      } else {
        const prior = s.complete(saved);
        if (!prior.route.clear()) throw new Error("retirement_previous_owner_present");
        previous = prior.history;
      }
      if (saved.recovery) {
        predecessor = { supervisor: saved.recovery.supervisor, rows: occupants(saved) };
        if (!launchOccupantsGoneV01(predecessor.rows, predecessor.supervisor))
          throw new Error("retirement_previous_owner_present");
      }
    }
    if (publicKey !== undefined) {
      requireState(process.pid >= 2);
      checkpoint.recovery = { publicKey, supervisor: process.pid, revision: randomUUID(), pending: [] };
    }
    s.save(db, checkpoint, priorEpoch);
    return previous;
  });
  function verify(db: Database.Database) {
    requireState(s.evidence(s.load(db)) === s.evidence(checkpoint));
    if (predecessor) requireState(launchOccupantsGoneV01(predecessor.rows, predecessor.supervisor));
  }
  function recordStartup(registration: Registration, receipt: "unconfirmed" | "acknowledged") {
    checkpoint = s.access(true, db => {
      verify(db);
      const { recovery, registrations } = checkpoint;
      requireState(recovery && recovery.supervisor === process.pid && !recovery.pending.length &&
        registrations.length === slots.length);
      const row = registrations.find(item => item.slot === registration.slot);
      requireState(row && launcherIdentityV01(row) === launcherIdentityV01(registration) &&
        launchedServicePresentV01(row.launcher, row.service));
      const index = slots.indexOf(row.slot);
      const startup: Receipt[] = checkpoint.startup ? [...checkpoint.startup] : slots.map(() => "unissued");
      if (receipt === "unconfirmed") requireState(startup[index] === "unissued");
      else {
        if (startup[index] === "acknowledged") return checkpoint;
        requireState(startup[index] === "unconfirmed");
      }
      startup[index] = receipt;
      const next = { ...checkpoint, recovery: { ...recovery, revision: randomUUID() }, startup };
      s.save(db, next, recovery.revision);
      return next;
    });
  }
  return {
    history,
    recoverable: !!checkpoint.recovery,
    intent(registration: Registration) { recordStartup(registration, "unconfirmed"); },
    acknowledge(registration: Registration) { recordStartup(registration, "acknowledged"); },
    setAdmission(open: boolean) {
      checkpoint = s.access(true, db => {
        verify(db);
        const { recovery } = checkpoint;
        requireState(recovery && recovery.supervisor === process.pid && !recovery.pending.length &&
          checkpoint.startup?.every(r => r === "acknowledged"));
        if (open === !!checkpoint.ingressOpen) return checkpoint;
        const next: Checkpoint = { ...checkpoint, recovery: { ...recovery, revision: randomUUID() } };
        if (open) next.ingressOpen = true;
        else delete next.ingressOpen;
        s.save(db, next, recovery.revision);
        return next;
      });
    },
    current(complete: boolean) {
      if (complete && checkpoint.registrations.length !== slots.length) return false;
      try { s.access(false, verify); return true; } catch { return false; }
    },
    stage(registration: Registration) {
      const recovery = checkpoint.recovery;
      requireState(recovery && launchedServicePresentV01(registration.launcher, registration.service));
      requireState(!predecessor?.rows.some(row => row.host === registration.host || row.generation === registration.generation));
      const pending = [...recovery.pending, Object.freeze({ ...registration })];
      const next = { ...checkpoint, recovery: { ...recovery, revision: randomUUID(), pending } };
      s.access(true, db => {
        verify(db);
        s.save(db, next, recovery.revision);
      });
      checkpoint = next;
    },
    record(registration: Registration) {
      const rows = [...checkpoint.registrations, Object.freeze({ ...registration })];
      requireState(launchedServicePresentV01(registration.launcher, registration.service));
      const next: Checkpoint = { epoch: checkpoint.epoch, registrations: rows };
      const recovery = checkpoint.recovery;
      if (recovery) {
        const identity = launcherIdentityV01(registration);
        const pending = recovery.pending.filter(row => launcherIdentityV01(row) !== identity);
        requireState(pending.length + 1 === recovery.pending.length);
        next.recovery = { ...recovery, revision: randomUUID(), pending };
      }
      s.access(true, db => {
        verify(db);
        if (rows.length === slots.length) s.complete(next);
        s.save(db, next, recovery?.revision);
      });
      checkpoint = next;
    },
  };
}
