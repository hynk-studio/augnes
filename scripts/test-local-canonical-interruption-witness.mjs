import assert from "node:assert/strict";
import childProcess, { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from "./canonical-test-environment.mjs";
import { acquireCheckoutVerificationOwnership, CHECKOUT_OWNER_FILE, checkoutVerificationFingerprint, releaseCheckoutVerificationOwnership } from "./local-canonical-checkout-ownership.mjs";
import { pinVerificationEvidence } from "./local-canonical-evidence-retention.mjs";
import { LOCAL_ARTIFACT_DIRECTORY } from "./local-canonical-environment.mjs";
import { INTERRUPTION_SCHEMA } from "./local-canonical-interruption-authority.mjs";
import { discardInterruptionConsumerSettlement, inspectInterruptionOriginals, inspectInterruptionWitness,
  prepareInterruptionConsumerSettlement, recordInterruptionConsumerSettlement, resolveInterruptionPredecessorRoot } from "./local-canonical-interruption-witness.mjs";
import { readProcessBirthIdentity } from "./local-process-ownership.mjs";

const self = fileURLToPath(import.meta.url);
const familyId = createHash("sha256").update(JSON.stringify(["augnes.local-canonical-attempt-family.v1", "hynk-studio/augnes", "feature/original"])).digest("hex");
const runId = "interrupted-fixture";
const timeout = 8_000;
const errorCode = code => error => error?.code === code;
const write = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value)}\n`, { mode: 0o600, flag: "wx" });

function paths(root) {
  const anchorRoot = path.join(root, "anchor"), predecessorRoot = path.join(root, "old"), repositoryRoot = path.join(root, "new");
  const artifact = path.join(predecessorRoot, LOCAL_ARTIFACT_DIRECTORY);
  const family = path.join(anchorRoot, LOCAL_ARTIFACT_DIRECTORY, "families", familyId);
  return { anchorRoot, predecessorRoot, repositoryRoot, marker: path.join(artifact, CHECKOUT_OWNER_FILE),
    attempt: path.join(family, "attempt-1.json"), completion: path.join(family, "completion-1.json"),
    receipt: path.join(artifact, "receipts", `${runId}.json`), pin: path.join(artifact, "pins", `${runId}.json`),
    seal: path.join(artifact, "consumer-settlements", `${runId}.json`) };
}

async function waitFile(file) {
  const deadline = Date.now() + timeout;
  while (!fs.existsSync(file)) {
    if (Date.now() >= deadline) throw new Error(`interruption fixture timed out at ${path.basename(file)}`);
    await delay(15);
  }
}

function git(root, ...args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout }).trim();
}

async function participant(role) {
  const root = fs.realpathSync(".");
  assert.match(path.basename(root), /^ag-resource-test-/u);
  if (role === "detached-consumer") {
    write("consumer.ready", process.pid);
    await waitFile("consumer.finish");
    write("consumer.done", true);
    return;
  }
  assert.ok(["owner", "settled-owner", "ordinary-completion"].includes(role));
  const files = paths(root);
  const owner = acquireCheckoutVerificationOwnership({ repositoryRoot: files.predecessorRoot });
  const previous = { contract: "augnes.local-canonical-attempt-family.v1", family_id: familyId, number: 1, branch: "feature/original",
    attempt_id: runId, started_at: new Date().toISOString(), head: git(files.predecessorRoot, "rev-parse", "HEAD"),
    tree: git(files.predecessorRoot, "rev-parse", "HEAD^{tree}"), source_correction: null, recovery: null };
  if (role !== "owner") {
    previous.consumer_settlement_sha256 = prepareInterruptionConsumerSettlement({ repositoryRoot: files.predecessorRoot, checkoutOwner: owner, runId });
    assert.match(previous.consumer_settlement_sha256, /^[0-9a-f]{64}$/u);
  }
  write(files.attempt, previous);
  pinVerificationEvidence({ root: files.predecessorRoot, checkoutOwner: owner, runId, reason: "attempt_family" });
  if (role === "owner") {
    // This child has its own process group and outlives the supervisor.
    spawn(process.execPath, [self, "detached-consumer"], { detached: true, stdio: "ignore" }).unref();
  } else {
    const child = spawn(process.execPath, ["-e", ""], { stdio: ["ignore", "pipe", "pipe"] });
    const exited = once(child, "exit"), closed = once(child, "close");
    const [[exit], [close]] = await Promise.all([exited, closed]);
    assert.equal(exit, 0); assert.equal(close, 0);
    assert.equal(readProcessBirthIdentity(child.pid).state, "missing");
    const phase = { status: "pass", cleanup: { completed: true, exit_observed: true, streams_closed: true, remaining_owned_processes: 0 } };
    const state = { repositoryRoot: files.predecessorRoot, checkoutOwner: owner, attempt: previous, checkoutConsumersSettled: true,
      cleanupComplete: true, serviceLifecycleRestored: true, phaseReceipts: [phase, { status: "not_run" }], maintenanceAttempted: false };
    assert.equal(recordInterruptionConsumerSettlement({ ...state, checkoutOwner: {} }), null);
    assert.equal(recordInterruptionConsumerSettlement({ ...state, serviceLifecycleRestored: false }), null);
    assert.equal(recordInterruptionConsumerSettlement({ ...state, phaseReceipts: [ { ...phase, cleanup: { ...phase.cleanup, streams_closed: false } } ] }), null);
    assert.equal(fs.existsSync(files.seal), false);
    const handle = recordInterruptionConsumerSettlement(state);
    assert.ok(handle);
    releaseCheckoutVerificationOwnership(owner, files.predecessorRoot);
    if (role === "ordinary-completion") {
      discardInterruptionConsumerSettlement({});
      assert.equal(fs.existsSync(files.seal), true);
      discardInterruptionConsumerSettlement(handle);
      assert.equal(fs.existsSync(files.seal), false);
    }
  }
  write("owner.ready", process.pid);
  await waitFile("owner.finish");
  // Exit without the owner-only release. This is the lost-supervisor condition.
}

// Override only the OS probe in this disposable process. No host is rebooted or
// aged. The successor, the historical checkout and the independent owner are real.
function simulatedBoot(when, check, unreadablePid = 0) {
  const read = fs.readFileSync, command = childProcess.spawnSync, now = Date.now;
  Date.now = () => Math.max(now(), when * 1000 + 1_000);
  fs.readFileSync = (file, ...args) => {
    if (file === "/proc/stat") return `btime ${when}\n`;
    if (unreadablePid && file === `/proc/${unreadablePid}/stat`) throw Object.assign(new Error("fixture restricted"), { code: "EACCES" });
    return read(file, ...args);
  };
  childProcess.spawnSync = (file, args, options) => {
    if (file === "/usr/sbin/sysctl" && args.join(" ") === "-n kern.boottime") return { status: 0, stdout: `{ sec = ${when}, usec = 0 }\n` };
    if (unreadablePid && file === "/bin/ps" && args.at(-1) === String(unreadablePid)) return { status: 1, stdout: "" };
    return command(file, args, options);
  };
  syncBuiltinESMExports();
  try { return check(); }
  finally { fs.readFileSync = read; childProcess.spawnSync = command; Date.now = now; syncBuiltinESMExports(); }
}

function setup(root) {
  const files = paths(root);
  fs.mkdirSync(files.anchorRoot);
  git(files.anchorRoot, "init", "--initial-branch=main");
  git(files.anchorRoot, "remote", "add", "origin", "https://github.com/hynk-studio/augnes.git");
  git(files.anchorRoot, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-m", "fixture");
  git(files.anchorRoot, "worktree", "add", "-b", "feature/original", files.predecessorRoot, "HEAD");
  git(files.anchorRoot, "worktree", "add", "--detach", files.repositoryRoot, "HEAD");
  fs.mkdirSync(path.dirname(files.attempt), { recursive: true, mode: 0o700 });
  return files;
}

function checkDetachedAndUnsealed(files, previous, past, next) {
  const reservation = fs.readFileSync(files.attempt);
  function observe(candidate, boot) {
    fs.writeFileSync(files.attempt, `${JSON.stringify(candidate)}\n`);
    return simulatedBoot(boot, () => inspectInterruptionWitness({ ...files, previous: candidate }));
  }
  try {
    const unsealed = { ...previous, consumer_settlement_sha256: "d".repeat(64) };
    assert.throws(() => observe(unsealed, past), errorCode("interruption_processes_unsettled"));
    assert.equal(observe(unsealed, next).process_boundary, "prior_boot");
    git(files.predecessorRoot, "switch", "--detach", previous.head);
    assert.throws(() => observe(previous, next), errorCode("interruption_predecessor_checkout_changed"));
    const proof = { schema: INTERRUPTION_SCHEMA, kind: "interruption_successor", pull_request: 10, branch: previous.branch,
      head: previous.head, tree: previous.tree, base: previous.head, selection_sha256: null, phase_ids: ["unit"],
      prior_family_id: "a".repeat(64), prior_number: 1, prior_attempt_id: "prior-fixture", prior_reservation_sha256: "b".repeat(64),
      prior_checkout_fingerprint: "c".repeat(64), consumed_attempts: 1, maximum_total_attempts: 2, grant_comment_id: 123 };
    assert.throws(() => observe({ ...previous, source_correction: { ...proof, branch: "different" } }, next), errorCode("interruption_predecessor_checkout_changed"));
    assert.equal(observe({ ...previous, source_correction: proof }, next).process_boundary, "prior_boot");
  } finally {
    git(files.predecessorRoot, "switch", previous.branch);
    fs.writeFileSync(files.attempt, reservation);
  }
}

async function exercise(root) {
  const files = setup(root);
  const owner = spawn(process.execPath, [self, "owner"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
  const exited = once(owner, "exit");
  const finish = name => fs.writeFileSync(path.join(root, name + ".finish"), "");
  try {
    await waitFile(path.join(root, "owner.ready"));
    await waitFile(path.join(root, "consumer.ready"));
    const options = { ...files, previous: JSON.parse(fs.readFileSync(files.attempt, "utf8")) };
    const originalMarker = fs.readFileSync(files.marker), originalPin = fs.readFileSync(files.pin);
    const fingerprint = checkoutVerificationFingerprint(files.predecessorRoot);
    assert.equal(resolveInterruptionPredecessorRoot(files.anchorRoot, fingerprint), files.predecessorRoot);
    assert.throws(() => resolveInterruptionPredecessorRoot(files.anchorRoot, "e".repeat(64)), errorCode("interruption_predecessor_checkout_unresolved"));
    assert.throws(() => inspectInterruptionWitness({ ...options, repositoryRoot: files.predecessorRoot }), errorCode("interruption_predecessor_checkout_changed"));
    assert.throws(() => inspectInterruptionWitness({ ...options, previous: { ...options.previous, started_at: "1970-01-01T00:00:00.000Z" } }), errorCode("interruption_predecessor_attempt_changed"));
    const past = Math.floor(Date.now() / 1000) - 60, next = past + 180;
    const preserved = { ...options, preservedCheckout: true };
    simulatedBoot(next, () => assert.throws(() => inspectInterruptionWitness(options), errorCode("interruption_predecessor_owner_unsettled")));
    simulatedBoot(next, () => assert.throws(() => inspectInterruptionWitness(options), errorCode("checkout_owner_ambiguous")), owner.pid);
    simulatedBoot(next, () => assert.throws(() => inspectInterruptionWitness(preserved), errorCode("interruption_predecessor_owner_unsettled")));
    simulatedBoot(next, () => assert.throws(() => inspectInterruptionWitness(preserved), errorCode("checkout_owner_ambiguous")), owner.pid);
    finish("owner");
    assert.deepEqual(await exited, [0, null]);
    const orphan = JSON.parse(fs.readFileSync(path.join(root, "consumer.ready"), "utf8"));
    process.kill(orphan, 0);
    simulatedBoot(past, () => assert.throws(() => inspectInterruptionWitness(options), errorCode("interruption_processes_unsettled")));
    const recorded = JSON.parse(originalMarker);
    try {
      for (const visible of [fingerprint, checkoutVerificationFingerprint(files.anchorRoot)]) {
        fs.writeFileSync(files.marker, JSON.stringify({ ...recorded, checkout_fingerprint: visible }));
        simulatedBoot(next, () => assert.throws(() => inspectInterruptionWitness(preserved), errorCode("interruption_original_checkout_registered")));
      }
      fs.writeFileSync(files.marker, JSON.stringify({ ...recorded, checkout_fingerprint: "e".repeat(64) }));
      simulatedBoot(past, () => assert.throws(() => inspectInterruptionWitness(preserved), errorCode("interruption_processes_unsettled")));
      assert.throws(() => inspectInterruptionWitness(options), errorCode("checkout_owner_ambiguous"));
    } finally {
      fs.writeFileSync(files.marker, originalMarker);
    }
    finish("consumer");
    await waitFile(path.join(root, "consumer.done"));
    const observe = extra => simulatedBoot(next, () => inspectInterruptionWitness({ ...options, ...extra }));
    const witness = observe();
    assert.equal(witness.checkout_fingerprint, fingerprint);
    assert.equal(witness.process_boundary, "prior_boot");
    assert.deepEqual(simulatedBoot(next + 10, () => inspectInterruptionWitness(options)), witness);
    assert.deepEqual(fs.readFileSync(files.marker), originalMarker);
    assert.deepEqual(fs.readFileSync(files.pin), originalPin);
    assert.equal(fs.existsSync(path.dirname(files.receipt)), false);
    checkDetachedAndUnsealed(files, options.previous, past, next);
    fs.renameSync(files.pin, files.pin + ".held");
    fs.symlinkSync(files.pin + ".held", files.pin);
    assert.throws(observe, errorCode("interruption_original_unsafe"));
    fs.unlinkSync(files.pin);
    write(files.pin, { schema: "augnes.local-canonical-evidence-pin.v1", run_id: runId, reason: "explicit_review" });
    assert.throws(observe, errorCode("interruption_predecessor_pin_mismatch"));
    fs.unlinkSync(files.pin);
    fs.renameSync(files.pin + ".held", files.pin);
    const before = inspectInterruptionOriginals(options);
    assert.deepEqual(before, { receipt: null, completion: null });
    fs.mkdirSync(path.dirname(files.receipt), { mode: 0o700 });
    write(files.receipt, null);
    assert.throws(observe, errorCode("interruption_original_invalid"));
    fs.unlinkSync(files.receipt);
    const receipt = { run: { id: runId } }, completion = { attempt_id: runId };
    write(files.receipt, receipt);
    assert.throws(observe, errorCode("interruption_predecessor_receipt_present"));
    write(files.completion, completion);
    assert.throws(observe, errorCode("interruption_predecessor_completion_present"));
    assert.deepEqual(observe({ historical: true }), witness);
    assert.deepEqual(inspectInterruptionOriginals(options), { receipt, completion });
    fs.renameSync(files.marker, files.marker + ".held");
    assert.throws(observe, errorCode("interruption_predecessor_completion_present"));
  } finally {
    finish("owner"); finish("consumer");
    await exited;
  }
}

async function observeIssuedSettlement(root) {
  const files = setup(root);
  const owner = spawn(process.execPath, [self, "settled-owner"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
  const exited = once(owner, "exit");
  try {
    await waitFile(path.join(root, "owner.ready"));
    const previous = JSON.parse(fs.readFileSync(files.attempt)), options = { ...files, previous };
    assert.equal(fs.existsSync(files.marker), false);
    assert.throws(() => inspectInterruptionWitness(options), errorCode("interruption_predecessor_owner_unsettled"));
    fs.writeFileSync(path.join(root, "owner.finish"), "");
    assert.deepEqual(await exited, [0, null]);
    const witness = inspectInterruptionWitness(options);
    assert.equal(witness.process_boundary, "owner_settled");
    assert.equal(witness.checkout_fingerprint, checkoutVerificationFingerprint(files.predecessorRoot));
    const later = Math.floor(Date.now() / 1000) + 100;
    assert.deepEqual(simulatedBoot(later, () => inspectInterruptionWitness({ ...options, historical: true })), witness);
    const seal = fs.readFileSync(files.seal), forged = JSON.parse(seal);
    forged.nonce = "0".repeat(64);
    fs.writeFileSync(files.seal, JSON.stringify(forged));
    assert.throws(() => inspectInterruptionWitness(options), errorCode("interruption_predecessor_owner_unsettled"));
    fs.writeFileSync(files.seal, seal);
    const secret = JSON.parse(seal).nonce;
    assert.equal(fs.readFileSync(files.attempt, "utf8").includes(secret), false);
    assert.equal(JSON.stringify(witness).includes(secret), false);
    fs.mkdirSync(path.dirname(files.receipt), { mode: 0o700 });
    write(files.receipt, { recovered: true });
    assert.throws(() => inspectInterruptionWitness(options), errorCode("interruption_predecessor_receipt_present"));
  } finally {
    fs.writeFileSync(path.join(root, "owner.finish"), "");
    await exited;
  }
}

async function discardCompletedRecord(root) {
  setup(root); fs.writeFileSync(path.join(root, "owner.finish"), "");
  const result = childProcess.spawnSync(process.execPath, [self, "ordinary-completion"], { cwd: root, timeout, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
}

if (process.argv[2]) await participant(process.argv[2]);
else if (!["darwin", "linux"].includes(process.platform)) {
  assert.equal(prepareInterruptionConsumerSettlement({ runId }), null);
  assert.throws(() => resolveInterruptionPredecessorRoot(process.cwd(), familyId), errorCode("interruption_host_evidence_unsupported"));
  console.log("interrupted predecessor: unsupported host declines optional settlement evidence");
}
else {
  for (const check of [exercise, observeIssuedSettlement, discardCompletedRecord]) {
    const owner = createCanonicalTestResourceRoot("ag-resource-test-");
    try { await check(owner.root); }
    finally { assert.ok(cleanupCanonicalTestResources([owner]).every(result => result.completed)); }
  }
  console.log("interrupted predecessor: live, ambiguous and detached consumers protected; same-boot settlement and retained originals checked");
}
