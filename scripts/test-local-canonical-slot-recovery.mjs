import assert from "node:assert/strict";
import { execFile, execFileSync, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from "./canonical-test-environment.mjs";
import { acquireVerificationCapacity, assertVerificationCapacity, prepareVerificationCapacityRelease, releaseVerificationCapacity } from "./local-canonical-capacity.mjs";
import { acquireCheckoutVerificationOwnership, CHECKOUT_OWNER_FILE, releaseCheckoutVerificationOwnership } from "./local-canonical-checkout-ownership.mjs";
import { LOCAL_ARTIFACT_DIRECTORY } from "./local-canonical-environment.mjs";
import { recoverVerificationSlot, recoveryObligationsSettled } from "./local-canonical-slot-recovery.mjs";
import { admitVerificationContext } from "./local-canonical-verification-context.mjs";
import { readProcessBirthIdentity } from "./local-process-ownership.mjs";

const self = fileURLToPath(import.meta.url);
const execFileAsync = promisify(execFile);
const host = { logical_cpu_count: 10, physical_memory_bytes: 24 * 1024 ** 3, disk_free_bytes_at_start: 40 * 1024 ** 3 };
const timeout = 10_000;
const crashAfterArchive = 43;
const crashBeforeUnlink = 44;
const crashBeforePublication = 45;

function fixtureContext(root) {
  return admitVerificationContext({ repositoryRoot: path.join(root, "checkout"), canonicalRoot: path.join(root, "anchor"), platform: "darwin", kind: "isolated-worktree" });
}
function slotRoot(root, slot) {
  return path.join(root, "anchor", LOCAL_ARTIFACT_DIRECTORY, "capacity", `slot-${slot}`);
}
function marker(root, slot) {
  return path.join(slotRoot(root, slot), LOCAL_ARTIFACT_DIRECTORY, CHECKOUT_OWNER_FILE);
}
function acquire(context) {
  return acquireVerificationCapacity({ context, host, invocationId: randomBytes(16).toString("hex") });
}
function release(lease) {
  return releaseVerificationCapacity(lease, { consumersSettled: true });
}
function fileIdentity(file) {
  const stat = fs.lstatSync(file, { bigint: true });
  return { dev: stat.dev, ino: stat.ino, bytes: fs.readFileSync(file) };
}
async function waitForFile(file) {
  const deadline = Date.now() + timeout;
  while (!fs.existsSync(file)) {
    if (Date.now() >= deadline) throw new Error(`fixture timed out waiting for ${path.basename(file)}`);
    await delay(10);
  }
}

// Child roles share only this disposable Git worktree and their fixture coordination files.
async function runParticipant(role, argument) {
  const root = fs.realpathSync(".");
  assert.match(path.basename(root), /^ag-resource-test-/u);
  if (role === "consumer") {
    fs.writeFileSync("consumer.ready", JSON.stringify({ pid: process.pid, parent: process.ppid, birth: readProcessBirthIdentity(process.pid) }));
    await waitForFile("consumer.finish");
    return;
  }
  const context = fixtureContext(root);
  if (role === "legacy-owner") {
    acquireCheckoutVerificationOwnership({ repositoryRoot: slotRoot(root, 1) });
    return;
  }
  if (role === "auxiliary-release") {
    const lease = acquire(context);
    const unlink = fs.unlinkSync;
    fs.unlinkSync = file => {
      if (file === marker(root, lease.slot)) process.exit(crashBeforeUnlink);
      return unlink(file);
    };
    syncBuiltinESMExports();
    release(lease);
    throw new Error("auxiliary release did not reach the owner unlink boundary");
  }
  if (role === "pending-settlement") {
    const lease = acquire(context);
    const record = path.join(path.dirname(marker(root, lease.slot)), "recoveries", lease.ownership_id);
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (from === path.join(record, "settlement.pending") && to === path.join(record, "settlement.json"))
        process.exit(crashBeforePublication);
      return rename(from, to);
    };
    syncBuiltinESMExports();
    releaseVerificationCapacity(lease, { consumersSettled: true, recoveryEligible: true });
    throw new Error("eligible release did not reach the settlement publication boundary");
  }
  if (role === "settled-owner" || role === "unsettled-owner") {
    const lease = acquire(context);
    if (role === "unsettled-owner") {
      // Inherited stdout stays open until the surviving consumer exits. The
      // parent test waits for that close before cleaning the fixture root.
      const consumer = spawn(process.execPath, [self, "consumer"], { stdio: ["ignore", "inherit", "inherit"] });
      consumer.unref();
      await waitForFile("consumer.ready");
      assert.throws(() => prepareVerificationCapacityRelease(lease, { consumersSettled: false }));
    } else {
      prepareVerificationCapacityRelease(lease, { consumersSettled: true });
      assert.throws(() => assertVerificationCapacity(lease));
      console.log(lease.invocation_id);
    }
    // End the real owner's process while its marker is still present.
    return;
  }
  const target = { context, slot: 1, ownershipId: argument };
  if (role === "crash-after-archive") {
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      rename(from, to);
      if (from === marker(root, 1)) process.exit(crashAfterArchive);
    };
    syncBuiltinESMExports();
    recoverVerificationSlot(target);
    throw new Error("recovery did not reach the marker archive boundary");
  }
  assert.ok(role === "left" || role === "right");
  fs.writeFileSync(`${role}.ready`, "");
  await waitForFile(role === "left" ? "right.ready" : "left.ready");
  try {
    console.log(JSON.stringify(recoverVerificationSlot(target)));
  } catch (error) {
    if (error.code !== "verification_slot_recovery_busy") throw error;
    console.log(JSON.stringify({ status: "busy" }));
  }
}

function setup(root) {
  const anchor = path.join(root, "anchor"), checkout = path.join(root, "checkout");
  fs.mkdirSync(anchor);
  const git = (...args) => execFileSync("git", ["-C", anchor, ...args], { timeout, stdio: "pipe" });
  git("init", "--initial-branch=main");
  git("remote", "add", "origin", "https://github.com/hynk-studio/augnes.git");
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-m", "fixture");
  git("worktree", "add", "--detach", checkout, "HEAD");
  for (const relative of ["apps/augnes_apps", "apps/web_planning"]) fs.mkdirSync(path.join(checkout, relative), { recursive: true });
  return fixtureContext(root);
}

function orphan(root, role = "settled-owner") {
  const invocationId = execFileSync(process.execPath, [self, role], { cwd: root, timeout, encoding: "utf8" }).trim();
  const bytes = fs.readFileSync(marker(root, 1));
  return { invocationId, ownershipId: JSON.parse(bytes).ownership_id };
}

async function competingRecovery(root, context) {
  const { ownershipId, invocationId } = orphan(root);
  const target = { context, slot: 1, ownershipId };
  const file = marker(root, 1), original = fileIdentity(file);
  const recordDirectory = path.join(path.dirname(file), "recoveries", ownershipId);
  const archive = path.join(recordDirectory, "original-owner.json");
  const witness = path.join(recordDirectory, "settlement.json"), originalWitness = fileIdentity(witness);
  const proof = JSON.parse(originalWitness.bytes);
  assert.equal(proof.invocation_id, invocationId);
  proof.invocation_id = (invocationId[0] === "0" ? "1" : "0") + invocationId.slice(1);
  fs.writeFileSync(witness, JSON.stringify(proof) + "\n");
  try {
    assert.throws(() => recoverVerificationSlot(target));
    assert.deepEqual(fileIdentity(file), original);
    assert.equal(fs.existsSync(archive), false);
  } finally { fs.writeFileSync(witness, originalWitness.bytes); }

  const held = file + ".fixture-original";
  fs.renameSync(file, held);
  fs.writeFileSync(file, original.bytes, { mode: 0o600, flag: "wx" });
  const replacement = fileIdentity(file);
  assert.notEqual(replacement.ino, original.ino);
  assert.throws(() => recoverVerificationSlot(target));
  assert.deepEqual(fileIdentity(file), replacement);
  fs.unlinkSync(file);
  const otherOwner = acquire(context);
  try {
    assert.equal(otherOwner.slot, 1);
    const active = fileIdentity(file);
    assert.throws(() => recoverVerificationSlot(target));
    assert.deepEqual(fileIdentity(file), active);
    assertVerificationCapacity(otherOwner);
  } finally { release(otherOwner); }
  fs.renameSync(held, file);
  assert.throws(() => recoverVerificationSlot({ ...target, slot: 2 }));
  assert.deepEqual(fileIdentity(file), original);

  const children = await Promise.allSettled(["left", "right"].map(role =>
    execFileAsync(process.execPath, [self, role, target.ownershipId], { cwd: root, timeout: timeout * 2 })));
  const records = children.map(child => {
    if (child.status === "rejected") throw child.reason;
    return JSON.parse(child.value.stdout);
  });
  const recovered = records.filter(record => record.status === "recovered");
  assert.equal(recovered.length, 1);
  assert.ok(records.every(record => ["recovered", "already_recovered", "busy"].includes(record.status)));
  assert.equal(recovered[0].archive, path.relative(path.join(root, "anchor"), archive));
  assert.equal(recovered[0].ownership_id, ownershipId);
  assert.equal(recovered[0].invocation_id, invocationId);
  assert.deepEqual(fileIdentity(archive), original);
  assert.equal(fs.existsSync(file), false);
  const successor = acquire(context);
  try {
    assert.equal(successor.slot, 1);
    assert.notEqual(successor.invocation_id, invocationId);
    const active = fileIdentity(file);
    assert.equal(recoverVerificationSlot(target).status, "already_recovered");
    assert.deepEqual(fileIdentity(file), active);
    assert.deepEqual(fileIdentity(archive), original);
    assert.deepEqual(fileIdentity(witness), originalWitness);
    assertVerificationCapacity(successor);
  } finally { release(successor); }
}

function interruptedRecovery(root, context) {
  const { ownershipId, invocationId } = orphan(root);
  const target = { context, slot: 1, ownershipId }, file = marker(root, 1);
  const original = fileIdentity(file);
  const interrupted = spawnSync(process.execPath, [self, "crash-after-archive", target.ownershipId], { cwd: root, timeout, encoding: "utf8" });
  assert.equal(interrupted.status, crashAfterArchive, interrupted.stderr);
  assert.equal(fs.existsSync(file), false);
  const successor = acquire(context);
  try {
    const active = fileIdentity(file);
    const result = recoverVerificationSlot(target);
    assert.equal(result.status, "already_recovered");
    assert.equal(result.invocation_id, invocationId);
    assert.deepEqual(fileIdentity(path.join(root, "anchor", result.archive)), original);
    assert.deepEqual(fileIdentity(file), active);
    assertVerificationCapacity(successor);
  } finally { release(successor); }
}

async function missingEvidence(root, context) {
  const { ownershipId } = orphan(root, "legacy-owner");
  const oldMarker = fileIdentity(marker(root, 1));
  assert.throws(() => recoverVerificationSlot({ context, slot: 1, ownershipId }));

  const runner = spawn(process.execPath, [self, "unsettled-owner"], { cwd: root, timeout, stdio: ["ignore", "pipe", "pipe"] });
  let errors = "";
  runner.stderr.on("data", chunk => { errors += chunk; });
  runner.stdout.resume();
  const closed = once(runner, "close");
  try {
    const [exit] = await once(runner, "exit");
    assert.equal(exit, 0, errors);
    const consumer = JSON.parse(fs.readFileSync(path.join(root, "consumer.ready")));
    assert.equal(consumer.parent, runner.pid);
    assert.equal(consumer.birth.state, "present");
    assert.deepEqual(readProcessBirthIdentity(consumer.pid), consumer.birth);
    const file = marker(root, 2), original = fileIdentity(file);
    const owner = JSON.parse(original.bytes);
    assert.equal(owner.owner_pid, runner.pid);
    assert.throws(() => recoverVerificationSlot({ context, slot: 2, ownershipId: owner.ownership_id }));
    assert.deepEqual(fileIdentity(file), original);
  } finally {
    fs.writeFileSync(path.join(root, "consumer.finish"), "");
    await closed;
  }
  assert.deepEqual(fileIdentity(marker(root, 1)), oldMarker);
}

function checkObligations() {
  const cleanup = { completed: true, exit_observed: true, streams_closed: true, remaining_owned_processes: 0 };
  const pass = { status: "pass", cleanup };
  const settled = {
    cleanupComplete: true, checkoutConsumersSettled: true, serviceLifecycleRestored: true,
    maintenanceAttempted: false, phaseReceipts: [pass, { status: "not_run" }],
    checkoutOwnership: { acquired: true, released: true },
  };
  assert.equal(recoveryObligationsSettled(settled), true);
  assert.equal(recoveryObligationsSettled({ ...settled, maintenanceAttempted: true,
    dependencyMaintenance: { acquired: false, lease: null },
  }), true, "maintenance observed an already stopped companion");
  assert.equal(recoveryObligationsSettled({ ...settled,
    phaseReceipts: [{ status: "failure", cleanup }],
    maintenanceAttempted: true, dependencyMaintenance: { acquired: true }, dependencyMaintenanceRelease: { released: true },
    isolatedResources: {}, isolatedResourceCleanup: { completed: true, failure_count: 0 },
    historicalInputs: {}, historicalInputCleanup: { completed: true, unchanged: true },
  }), true);
  for (const [reason, changes] of [
    ["prior cleanup failed", { cleanupComplete: false }],
    ["consumers unsettled", { checkoutConsumersSettled: false }],
    ["companion state unverified", { serviceLifecycleRestored: false }],
    ["earlier phase retained its streams", { phaseReceipts: [{ status: "failure", cleanup: { ...cleanup, streams_closed: false } }, pass] }],
    ["checkout unobserved", { checkoutOwnership: { acquired: false, released: false } }],
    ["checkout retained", { checkoutOwnership: { acquired: true, released: false } }],
    ["maintenance unobserved", { maintenanceAttempted: true, dependencyMaintenance: null }],
    ["maintenance retained", { maintenanceAttempted: true, dependencyMaintenance: { acquired: true }, dependencyMaintenanceRelease: null }],
    ["isolated setup rollback failed without a handle", { isolatedResourceCleanup: { completed: false, failure_count: 1 } }],
    ["history setup rollback failed without a handle", { historicalInputCleanup: { completed: false, unchanged: false } }],
    ["isolated cleanup reported a failure", { isolatedResources: {}, isolatedResourceCleanup: { completed: true, failure_count: 1 } }],
    ["history retained", { historicalInputs: {}, historicalInputCleanup: { completed: false, unchanged: true } }],
    ["history changed", { historicalInputs: {}, historicalInputCleanup: { completed: true, unchanged: false } }],
  ]) assert.equal(recoveryObligationsSettled({ ...settled, ...changes }), false, reason);
}

function unfinishedReleases(root, context) {
  for (const [role, slot, exit] of [["auxiliary-release", 1, crashBeforeUnlink], ["pending-settlement", 2, crashBeforePublication]]) {
    const child = spawnSync(process.execPath, [self, role], { cwd: root, timeout, encoding: "utf8" });
    assert.equal(child.status, exit, child.stderr);
    const file = marker(root, slot), original = fileIdentity(file);
    const { ownership_id: ownershipId } = JSON.parse(original.bytes);
    const record = path.join(path.dirname(file), "recoveries", ownershipId);
    const pending = path.join(record, "settlement.pending");
    assert.equal(fs.existsSync(path.join(record, "settlement.json")), false);
    assert.equal(fs.existsSync(pending), role === "pending-settlement");
    const saved = fs.existsSync(pending) ? fileIdentity(pending) : null;
    if (saved) assert.equal(JSON.parse(saved.bytes).ownership_id, ownershipId);
    assert.throws(() => recoverVerificationSlot({ context, slot, ownershipId }));
    assert.deepEqual(fileIdentity(file), original);
    if (saved) assert.deepEqual(fileIdentity(pending), saved);
  }
}

async function checkOwners(root, context) {
  const checkout = path.join(root, "checkout");
  const checkoutOwner = acquireCheckoutVerificationOwnership({ repositoryRoot: checkout });
  try {
    const live = acquire(context);
    try {
      prepareVerificationCapacityRelease(live, { consumersSettled: true });
      assert.throws(() => recoverVerificationSlot({ context, slot: live.slot, ownershipId: live.ownership_id }));
    } finally { release(live); }
    const retainedFiles = [
      path.join(path.dirname(marker(root, 1)), "prior-slot.fixture-preserved"),
      path.join(root, "anchor", LOCAL_ARTIFACT_DIRECTORY, "families", "fixture", "attempt-1.json"),
      path.join(checkout, LOCAL_ARTIFACT_DIRECTORY, "receipts", "fixture.json"),
    ];
    for (const file of retainedFiles) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "fixture evidence\n", { mode: 0o600 });
    }
    retainedFiles.push(path.join(checkout, LOCAL_ARTIFACT_DIRECTORY, CHECKOUT_OWNER_FILE));
    const originals = retainedFiles.map(fileIdentity);
    await competingRecovery(root, context);
    interruptedRecovery(root, context);
    await missingEvidence(root, context);
    assert.deepEqual(retainedFiles.map(fileIdentity), originals);
  } finally { releaseCheckoutVerificationOwnership(checkoutOwner, checkout); }
}

async function withFixture(check) {
  const owner = createCanonicalTestResourceRoot("ag-resource-test-");
  try {
    await check(owner.root, setup(owner.root));
  } finally {
    assert.ok(cleanupCanonicalTestResources([owner]).every(result => result.completed));
  }
}

if (process.argv.length > 2) await runParticipant(process.argv[2], process.argv[3]);
else {
  checkObligations();
  await withFixture(unfinishedReleases);
  await withFixture(checkOwners);
  console.log(JSON.stringify({ test: "local-canonical-slot-recovery", status: "pass" }));
}
