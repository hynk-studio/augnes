import { createHash } from "node:crypto";
import {
  closeSync, constants, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync,
  readFileSync, realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import {
  assertCheckoutVerificationOwnership, checkoutVerificationFingerprint,
  CHECKOUT_OWNER_FILE, inspectCheckoutVerificationMarker,
} from "./local-canonical-checkout-ownership.mjs";
import { ensureBoundedLocalDirectory, LOCAL_ARTIFACT_DIRECTORY } from "./local-canonical-environment.mjs";
import { verificationAnchorRoot } from "./local-canonical-verification-context.mjs";

const require = createRequire(import.meta.url);
const contract = "augnes.verification-slot-settlement.v1";
const idPattern = /^[0-9a-f]{32}$/u;
const noFollow = constants.O_NOFOLLOW | constants.O_NONBLOCK;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const fail = code => { throw Object.assign(new Error(code), { code }); };
const stat = file => lstatSync(file, { bigint: true, throwIfNoEntry: false });
const sameFile = (a, b) => a && b && a.dev === b.dev && a.ino === b.ino;
const markerIdentity = s => [s.dev, s.ino, s.birthtimeNs, s.mtimeNs].map(String);

function safeDirectory(root, directory, create = false) {
  const resolved = ensureBoundedLocalDirectory(root, directory, { create });
  if (!resolved) return null;
  for (let entry = directory; entry !== root; entry = path.dirname(entry)) {
    const s = stat(entry);
    if (!s?.isDirectory() || s.uid !== BigInt(process.getuid()) || (s.mode & 0o022n) !== 0n)
      fail("verification_slot_recovery_directory_unsafe");
  }
  return resolved;
}

function readOriginal(file, maximum, { sync = false } = {}) {
  const before = stat(file);
  if (!before?.isFile() || before.nlink !== 1n || before.uid !== BigInt(process.getuid()) ||
      (before.mode & 0o022n) !== 0n || before.size <= 0n || before.size > BigInt(maximum))
    fail("verification_slot_recovery_original_unsafe");
  const fd = openSync(file, constants.O_RDONLY | noFollow);
  try {
    const pinned = fstatSync(fd, { bigint: true });
    if (!sameFile(before, pinned)) fail("verification_slot_recovery_original_changed");
    const bytes = readFileSync(fd);
    if (sync) fsyncSync(fd);
    const after = stat(file);
    if (!sameFile(pinned, after) || after.ctimeNs !== before.ctimeNs || BigInt(bytes.length) !== before.size)
      fail("verification_slot_recovery_original_changed");
    return { bytes, stat: after };
  } finally { closeSync(fd); }
}

function syncDirectory(directory) {
  const fd = openSync(directory, constants.O_RDONLY | constants.O_DIRECTORY | noFollow);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

function recordPaths(root, ownershipId) {
  if (!idPattern.test(ownershipId)) fail("verification_slot_recovery_owner_invalid");
  const markerDir = path.join(root, LOCAL_ARTIFACT_DIRECTORY);
  const records = path.join(markerDir, "recoveries");
  const directory = path.join(records, ownershipId);
  return { markerDir, marker: path.join(markerDir, CHECKOUT_OWNER_FILE), records, directory,
    witness: path.join(directory, "settlement.json"), archive: path.join(directory, "original-owner.json") };
}

// Unlike an ordinary release, an interrupted release needs durable positive
// evidence for every acquired obligation. Setup can throw with a rollback
// report before returning its handle.
export function recoveryConsumersSettled({
  cleanupComplete, serviceLifecycleRestored, checkoutConsumersSettled, phaseReceipts,
  maintenanceAttempted, dependencyMaintenance, dependencyMaintenanceRelease,
  isolatedResources, isolatedResourceCleanup, historicalInputs, historicalInputCleanup,
}) {
  return cleanupComplete === true && serviceLifecycleRestored === true && checkoutConsumersSettled === true &&
    phaseReceipts.every(phase => phase.status === "not_run" || (
      phase.cleanup?.completed === true && phase.cleanup.exit_observed === true &&
      phase.cleanup.streams_closed === true && phase.cleanup.remaining_owned_processes === 0
    )) &&
    ((maintenanceAttempted === false && !dependencyMaintenance) ||
      (dependencyMaintenance?.acquired === false && dependencyMaintenance.lease === null) ||
      (dependencyMaintenance?.acquired === true && dependencyMaintenanceRelease?.released === true)) &&
    ((!isolatedResources && !isolatedResourceCleanup) ||
      (isolatedResourceCleanup?.completed === true && isolatedResourceCleanup.failure_count === 0)) &&
    ((!historicalInputs && !historicalInputCleanup) ||
      (historicalInputCleanup?.completed === true && historicalInputCleanup.unchanged === true));
}

export function recoveryObligationsSettled(state) {
  return state.checkoutOwnership.acquired === true && state.checkoutOwnership.released === true &&
    recoveryConsumersSettled(state);
}

// Only the holder of the in-process capability can seal a release. Capture the
// physical original before unlink. The caller has already settled its consumers.
export function recordSlotSettlement({ root, owner, lease }) {
  assertCheckoutVerificationOwnership(owner, root);
  const marker = readOriginal(path.join(root, LOCAL_ARTIFACT_DIRECTORY, CHECKOUT_OWNER_FILE), 4096);
  if (!marker.bytes.equals(Buffer.from(JSON.stringify(owner.metadata) + "\n")) ||
      owner.metadata.ownership_id !== lease.ownership_id || !idPattern.test(lease.invocation_id) ||
      owner.metadata.capacity_invocation_id !== lease.invocation_id)
    fail("verification_slot_recovery_original_changed");
  const paths = recordPaths(root, lease.ownership_id);
  safeDirectory(root, paths.records, true);
  mkdirSync(paths.directory, { mode: 0o700 });
  const proof = {
    contract, slot: lease.slot, invocation_id: lease.invocation_id,
    ownership_id: lease.ownership_id, consumers_settled: true,
    marker_identity: markerIdentity(marker.stat), marker_sha256: digest(marker.bytes),
    marker_base64: marker.bytes.toString("base64"),
  };
  const bytes = Buffer.from(JSON.stringify(proof) + "\n");
  const pending = path.join(paths.directory, "settlement.pending");
  const fd = openSync(pending, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | noFollow, 0o600);
  try { writeFileSync(fd, bytes); fsyncSync(fd); } finally { closeSync(fd); }
  syncDirectory(paths.records);
  syncDirectory(paths.markerDir);
  renameSync(pending, paths.witness);
  syncDirectory(paths.directory);
  return { root, paths, bytes, identity: stat(paths.witness) };
}

export function discardReleasedSlotSettlement(record) {
  const { root, paths, bytes, identity } = record;
  if (!safeDirectory(root, paths.directory)) fail("verification_slot_recovery_original_changed");
  const saved = readOriginal(paths.witness, 16384);
  if (!sameFile(saved.stat, identity) || !saved.bytes.equals(bytes)) fail("verification_slot_recovery_original_changed");
  unlinkSync(paths.witness);
  rmdirSync(paths.directory);
}

function loadSettlement(root, paths, slot, ownershipId, durable = false) {
  if (!safeDirectory(root, paths.directory) || !stat(paths.witness))
    fail("verification_slot_settlement_not_observed");
  const { bytes } = readOriginal(paths.witness, 16384, { sync: durable });
  if (durable) syncDirectory(paths.directory);
  let proof, markerBytes, owner;
  try {
    proof = JSON.parse(bytes);
    markerBytes = Buffer.from(proof.marker_base64, "base64");
    owner = JSON.parse(markerBytes);
  } catch { fail("verification_slot_settlement_invalid"); }
  if (proof.contract !== contract || proof.slot !== slot || proof.ownership_id !== ownershipId ||
      !idPattern.test(proof.invocation_id) || proof.consumers_settled !== true ||
      !Array.isArray(proof.marker_identity) || proof.marker_identity.length !== 4 ||
      !proof.marker_identity.every(v => typeof v === "string" && /^\d+$/u.test(v)) ||
      markerBytes.toString("base64") !== proof.marker_base64 || digest(markerBytes) !== proof.marker_sha256 ||
      owner?.ownership_id !== ownershipId || owner.capacity_invocation_id !== proof.invocation_id ||
      owner.checkout_fingerprint !== checkoutVerificationFingerprint(root))
    fail("verification_slot_settlement_invalid");
  return { proof, markerBytes };
}

function matchesSettlement(original, proof, markerBytes) {
  return original.bytes.equals(markerBytes) &&
    markerIdentity(original.stat).every((value, i) => value === proof.marker_identity[i]);
}

// The zero-byte SQLite file coordinates writers of the same record.
// Process exit releases its lock even if the protected mutation was interrupted.
export function withVerificationRecordLock(file, work, { busyCode, unsafeCode, waitMillis = 0 }) {
  const fd = openSync(file, constants.O_RDWR | constants.O_CREAT | noFollow, 0o600);
  let db;
  try {
    const pinned = fstatSync(fd, { bigint: true });
    if (!pinned.isFile() || pinned.nlink !== 1n || pinned.uid !== BigInt(process.getuid()) ||
        (pinned.mode & 0o077n) !== 0n || !sameFile(pinned, stat(file)) || pinned.size !== 0n ||
        ["-journal", "-wal", "-shm"].some(suffix => stat(file + suffix)))
      fail(unsafeCode);
    const { DatabaseSync } = require("node:sqlite");
    db = new DatabaseSync(file);
    // This database holds no data. Keep SQLite's rollback journal in memory so
    // process death cannot leave a hot sidecar that blocks the next recovery.
    try {
      if (waitMillis) db.exec("PRAGMA busy_timeout=" + waitMillis);
      db.exec("PRAGMA journal_mode=MEMORY; BEGIN IMMEDIATE");
    }
    catch (error) {
      if ([5, 6].includes(error.errcode)) fail(busyCode);
      throw error;
    }
    if (!sameFile(pinned, stat(file))) fail(unsafeCode);
    return work();
  } finally {
    try { db?.close(); } finally { closeSync(fd); }
  }
}

function withRecoveryLock(directory, work) {
  return withVerificationRecordLock(path.join(directory, "recovery-lock.sqlite"), work, {
    unsafeCode: "verification_slot_recovery_lock_unsafe", busyCode: "verification_slot_recovery_busy",
  });
}

export function recoverVerificationSlot({ context, slot, ownershipId }) {
  if (![1, 2].includes(slot) || !idPattern.test(ownershipId)) fail("verification_slot_recovery_target_invalid");
  const anchor = verificationAnchorRoot(context);
  const root = safeDirectory(anchor, path.join(anchor, LOCAL_ARTIFACT_DIRECTORY, "capacity", "slot-" + slot));
  if (!root || realpathSync(root) !== root) fail("verification_slot_settlement_not_observed");
  const paths = recordPaths(root, ownershipId);
  // Missing evidence never creates a directory or changes any ownership.
  loadSettlement(root, paths, slot, ownershipId);
  return withRecoveryLock(paths.records, () => {
    const { proof, markerBytes } = loadSettlement(root, paths, slot, ownershipId, true);
    const result = { slot, ownership_id: ownershipId, invocation_id: proof.invocation_id,
      archive: path.relative(anchor, paths.archive), marker_sha256: proof.marker_sha256 };
    if (stat(paths.archive)) {
      if (!matchesSettlement(readOriginal(paths.archive, 4096), proof, markerBytes))
        fail("verification_slot_recovery_archive_changed");
      syncDirectory(paths.directory);
      syncDirectory(paths.markerDir);
      return { ...result, status: "already_recovered" };
    }
    const observed = inspectCheckoutVerificationMarker(root);
    if (!observed || observed.metadata.ownership_id !== ownershipId || !observed.bytes.equals(markerBytes))
      fail("verification_slot_recovery_owner_changed");
    if (observed.state !== "quarantined") fail("verification_slot_recovery_owner_live");
    const original = readOriginal(paths.marker, 4096);
    if (!matchesSettlement(original, proof, markerBytes)) fail("verification_slot_recovery_owner_changed");
    // Admissions only claim an absent marker. The stale owner cannot unlink it;
    // recovery is serialized and this atomic move preserves the original inode.
    renameSync(paths.marker, paths.archive);
    syncDirectory(paths.directory);
    syncDirectory(paths.markerDir);
    if (!matchesSettlement(readOriginal(paths.archive, 4096), proof, markerBytes))
      fail("verification_slot_recovery_archive_changed");
    return { ...result, status: "recovered" };
  });
}
