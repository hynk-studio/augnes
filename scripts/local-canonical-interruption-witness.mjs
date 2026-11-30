import { spawnSync } from "node:child_process";
import { isUtf8 } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import {
  closeSync, constants, fstatSync, fsyncSync, lstatSync, openSync, readFileSync, readSync, realpathSync, unlinkSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { CANONICAL_ORIGIN_URL } from "./canonical-repository-identity.mjs";
import {
  assertCheckoutVerificationOwnership, CHECKOUT_OWNER_FILE, checkoutVerificationFingerprint, inspectCheckoutVerificationMarker,
} from "./local-canonical-checkout-ownership.mjs";
import { ensureBoundedLocalDirectory, LOCAL_ARTIFACT_DIRECTORY } from "./local-canonical-environment.mjs";
import { validInterruptionProof } from "./local-canonical-interruption-authority.mjs";
import { MAX_RECEIPT_BYTES } from "./local-canonical-receipt.mjs";
import { recoveryConsumersSettled } from "./local-canonical-slot-recovery.mjs";
import { physicalFingerprint } from "./local-canonical-verification-context.mjs";
import { readProcessBirthIdentity } from "./local-process-ownership.mjs";

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const stat = file => lstatSync(file, { bigint: true, throwIfNoEntry: false });
const fail = code => { throw Object.assign(new Error(code), { code }); };
const authorizedMode = value => value.uid === BigInt(process.getuid()) && (value.mode & 0o022n) === 0n;
const sameFile = (a, b) => a && b && a.dev === b.dev && a.ino === b.ino && a.ctimeNs === b.ctimeNs;
const lifecycleContract = "augnes.local-canonical-consumers-settled.v1";
const issuers = new WeakMap();
const publishedSeals = new WeakMap();
const ownerPath = `${LOCAL_ARTIFACT_DIRECTORY}/${CHECKOUT_OWNER_FILE}`;
const sealPath = runId => `${LOCAL_ARTIFACT_DIRECTORY}/consumer-settlements/${runId}.json`;

function checkedDirectory(directory) {
  const info = stat(directory);
  if (!info?.isDirectory() || !authorizedMode(info) || realpathSync(directory) !== directory)
    fail("interruption_directory_unsafe");
  return info;
}

// Read without creating paths or following a relocated parent or final link.
// An absent optional file and an unreadable or changing file have distinct outcomes.
function original(root, relative, maximum, { optional = false } = {}) {
  const parts = relative.split("/");
  const fileName = parts.pop();
  let directory = root;
  const ancestors = [[directory, checkedDirectory(directory)]];
  for (const part of parts) {
    directory = path.join(directory, part);
    if (!stat(directory) && optional) return null;
    ancestors.push([directory, checkedDirectory(directory)]);
  }
  const file = path.join(directory, fileName);
  const before = stat(file);
  if (!before) return optional ? null : fail("interruption_original_missing");
  if (!before.isFile() || !authorizedMode(before) || before.nlink !== 1n || before.size <= 0n || before.size > BigInt(maximum))
    fail("interruption_original_unsafe");
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!sameFile(before, fstatSync(fd, { bigint: true }))) fail("interruption_original_changed");
    const bytes = Buffer.alloc(Number(before.size) + 1);
    if (readSync(fd, bytes, 0, bytes.length, 0) !== Number(before.size) || !sameFile(before, stat(file)) ||
        ancestors.some(([name, held]) => {
          const current = stat(name);
          return !current?.isDirectory() || !authorizedMode(current) || current.dev !== held.dev || current.ino !== held.ino;
        })) fail("interruption_original_changed");
    return { bytes: bytes.subarray(0, Number(before.size)), stat: before };
  } finally { closeSync(fd); }
}

function git(gitDirectory, args) {
  const result = spawnSync("git", ["--no-replace-objects", "--no-optional-locks", "--git-dir", gitDirectory, ...args],
    { encoding: "utf8", timeout: 10_000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_NO_LAZY_FETCH: "1" } });
  if (result.status !== 0 || result.signal || result.error) fail("interruption_worktree_unverifiable");
  return result.stdout;
}

function worktrees(anchorRoot) {
  if (typeof process.getuid !== "function" || !["darwin", "linux"].includes(process.platform))
    fail("interruption_host_evidence_unsupported");
  checkedDirectory(anchorRoot);
  const common = path.join(anchorRoot, ".git");
  checkedDirectory(common);
  if (git(common, ["remote", "get-url", "origin"]).trimEnd() !== CANONICAL_ORIGIN_URL)
    fail("interruption_worktree_origin_invalid");
  return git(common, ["worktree", "list", "--porcelain", "-z"]).split("\0\0").filter(Boolean).map(record => {
    const rows = record.split("\0");
    if (!rows[0].startsWith("worktree ")) fail("interruption_worktree_unverifiable");
    return { root: rows[0].slice(9), head: rows.find(line => line.startsWith("HEAD "))?.slice(5), detached: rows.includes("detached"),
      branch: rows.find(line => line.startsWith("branch refs/heads/"))?.slice(18) };
  });
}

function registeredLink(anchorRoot, root, rows) {
  const matches = rows.filter(entry => entry.root === root);
  if (matches.length !== 1 || root === anchorRoot || root.startsWith(anchorRoot + path.sep) || anchorRoot.startsWith(root + path.sep))
    fail("interruption_worktree_unregistered");
  const entry = original(root, ".git", 4096).bytes.toString("utf8").trimEnd();
  if (!entry.startsWith("gitdir: ")) fail("interruption_worktree_unregistered");
  const gitDir = path.resolve(root, entry.slice(8));
  if (path.dirname(gitDir) !== path.join(anchorRoot, ".git", "worktrees")) fail("interruption_worktree_unregistered");
  const adminPath = name => original(anchorRoot, path.relative(anchorRoot, path.join(gitDir, name)), 4096).bytes.toString("utf8").trimEnd();
  if (path.resolve(gitDir, adminPath("gitdir")) !== path.join(root, ".git") ||
      path.resolve(gitDir, adminPath("commondir")) !== path.join(anchorRoot, ".git")) fail("interruption_worktree_unregistered");
  return matches[0];
}

export function resolveInterruptionPredecessorRoot(anchorRoot, fingerprint) {
  if (!/^[0-9a-f]{64}$/u.test(fingerprint)) fail("interruption_checkout_fingerprint_invalid");
  const rows = worktrees(anchorRoot);
  const found = rows.filter(({ root }) => {
    if (root === anchorRoot || !stat(root)?.isDirectory() || realpathSync(root) !== root) return false;
    return checkoutVerificationFingerprint(root) === fingerprint;
  });
  if (found.length !== 1) fail("interruption_predecessor_checkout_unresolved");
  registeredLink(anchorRoot, found[0].root, rows);
  return found[0].root;
}

function ledgerFiles(previous) {
  if (!previous || !/^[0-9a-f]{64}$/u.test(previous.family_id) || ![1, 2].includes(previous.number) ||
      !/^[A-Za-z0-9_-]{1,160}$/u.test(previous.attempt_id) || !/^[0-9a-f]{40}$/u.test(previous.head) ||
      !/^[0-9a-f]{40}$/u.test(previous.tree) || typeof previous.branch !== "string" || !previous.branch ||
      !Number.isFinite(Date.parse(previous.started_at))) fail("interruption_predecessor_invalid");
  const family = `${LOCAL_ARTIFACT_DIRECTORY}/families/${previous.family_id}`;
  return { attempt: `${family}/attempt-${previous.number}.json`, completion: `${family}/completion-${previous.number}.json`,
    receipt: `${LOCAL_ARTIFACT_DIRECTORY}/receipts/${previous.attempt_id}.json`, pin: `${LOCAL_ARTIFACT_DIRECTORY}/pins/${previous.attempt_id}.json` };
}

function parse(bytes) {
  if (!isUtf8(bytes)) fail("interruption_original_invalid");
  let record;
  try { record = JSON.parse(bytes.toString("utf8")); }
  catch { fail("interruption_original_invalid"); }
  if (!record || typeof record !== "object" || Array.isArray(record)) fail("interruption_original_invalid");
  return record;
}

function terminalFiles(anchorRoot, predecessorRoot, files) {
  const completion = original(anchorRoot, files.completion, 64 * 1024, { optional: true });
  const receipt = original(predecessorRoot, files.receipt, MAX_RECEIPT_BYTES + 1, { optional: true });
  return { receipt: receipt && parse(receipt.bytes), completion: completion && parse(completion.bytes) };
}

// Stock must validate the recovered pair itself. Finding JSON at either path is
// sufficient to refuse ordinary interruption admission, never to assert an outcome.
export function inspectInterruptionOriginals({ anchorRoot, predecessorRoot, previous }) {
  registeredLink(anchorRoot, predecessorRoot, worktrees(anchorRoot));
  return terminalFiles(anchorRoot, predecessorRoot, ledgerFiles(previous));
}

function registeredTerminalFiles(anchorRoot, repositoryRoot, files, rows) {
  const completion = original(anchorRoot, files.completion, 64 * 1024, { optional: true });
  const roots = new Map([[anchorRoot, null], [repositoryRoot, null]]);
  for (const row of rows) {
    if (roots.has(row.root)) continue;
    // An exact run filename can survive a branch change. Avoid opening another
    // checkout or requiring it to be mounted when there is no such evidence.
    let seen;
    try {
      seen = stat(path.join(row.root, files.receipt));
    } catch (error) {
      if (["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code)) continue;
      throw error;
    }
    if (!seen) continue;
    registeredLink(anchorRoot, row.root, rows);
    roots.set(row.root, seen);
  }
  let receiptBytes;
  for (const [root, seen] of roots) {
    const receipt = original(root, files.receipt, MAX_RECEIPT_BYTES + 1, { optional: !seen });
    if (!receipt) continue;
    if (seen && !sameFile(seen, receipt.stat)) fail("interruption_original_changed");
    if (receiptBytes && !receiptBytes.equals(receipt.bytes)) fail("interruption_receipts_conflict");
    receiptBytes = receipt.bytes;
  }
  return { receipt: receiptBytes ? parse(receiptBytes) : null, completion: completion && parse(completion.bytes) };
}

export function inspectPriorBootInterruptionOriginals({ anchorRoot, repositoryRoot = anchorRoot, previous }) {
  const rows = worktrees(anchorRoot);
  if (repositoryRoot !== anchorRoot) registeredLink(anchorRoot, repositoryRoot, rows);
  return registeredTerminalFiles(anchorRoot, repositoryRoot, ledgerFiles(previous), rows);
}

function currentBootStart() {
  let seconds;
  if (process.platform === "darwin") {
    const result = spawnSync("/usr/sbin/sysctl", ["-n", "kern.boottime"],
      { encoding: "utf8", timeout: 2_000, maxBuffer: 2048, stdio: ["ignore", "pipe", "pipe"] });
    if (result.status === 0 && !result.error) seconds = Number(result.stdout.match(/^\s*\{\s*sec\s*=\s*(\d+),/u)?.[1]);
  } else if (process.platform === "linux") {
    seconds = Number(readFileSync("/proc/stat", "utf8").match(/^btime (\d+)$/mu)?.[1]);
  }
  if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds * 1000 > Date.now()) fail("interruption_boot_unverifiable");
  return BigInt(seconds) * 1_000_000_000n;
}

// A later kernel boot fences every writer of an earlier reservation, including
// detached consumers. The registered anchor retains that reservation even when
// the historical checkout and all its local artifacts have been removed.
export function inspectPriorBootInterruptionWitness({ anchorRoot, repositoryRoot, previous, proof = null, historical = false }) {
  const files = ledgerFiles(previous), rows = worktrees(anchorRoot);
  if (!historical || repositoryRoot !== anchorRoot) registeredLink(anchorRoot, repositoryRoot, rows);
  const fingerprint = physicalFingerprint(anchorRoot);
  const reservation = original(anchorRoot, files.attempt, 64 * 1024);
  if (!isDeepStrictEqual(parse(reservation.bytes), previous)) fail("interruption_predecessor_attempt_changed");
  const attemptHash = sha256(reservation.bytes);
  if (proof && (proof.prior_reservation_sha256 !== attemptHash || proof.anchor_fingerprint !== fingerprint))
    fail("interruption_predecessor_changed");
  if (!historical) {
    const { receipt, completion } = registeredTerminalFiles(anchorRoot, repositoryRoot, files, rows);
    if (completion !== null) fail("interruption_predecessor_completion_present");
    if (receipt !== null) fail("interruption_predecessor_receipt_present");
  }
  const currentSeconds = Number(currentBootStart() / 1_000_000_000n);
  // A cold reader may be on a later boot. Reproduce the boundary bound in the
  // prospective grant, while admission must observe that exact live boot.
  const seconds = proof ? proof.prior_boot_seconds : currentSeconds;
  if ((historical && !proof) || !Number.isSafeInteger(seconds) || seconds <= 0 ||
      (historical ? seconds > currentSeconds : seconds !== currentSeconds)) fail("interruption_boot_changed");
  const boundary = BigInt(seconds) * 1_000_000_000n;
  if (reservation.stat.ctimeNs >= boundary || reservation.stat.mtimeNs >= boundary ||
      BigInt(Date.parse(previous.started_at)) * 1_000_000n >= boundary) fail("interruption_processes_unsettled");
  if (physicalFingerprint(anchorRoot) !== fingerprint) fail("interruption_predecessor_changed");
  return { schema: "augnes.local-canonical-interruption-witness.v2", process_boundary: "prior_boot",
    attempt_sha256: attemptHash, anchor_fingerprint: fingerprint, prior_boot_seconds: seconds };
}

function ownershipSubject(metadata, file) {
  return { checkout_fingerprint: metadata.checkout_fingerprint, owner_id: metadata.ownership_id,
    owner_pid: metadata.owner_pid, owner_process_identity: metadata.owner_process_identity, acquired_at: metadata.acquired_at,
    owner_sha256: sha256(file.bytes), owner_dev: String(file.stat.dev), owner_ino: String(file.stat.ino) };
}

function commitment(runId, subject, nonce) {
  return sha256(JSON.stringify([lifecycleContract, runId, subject.checkout_fingerprint, subject.owner_id, subject.owner_pid,
    subject.owner_process_identity, subject.acquired_at, subject.owner_sha256, subject.owner_dev, subject.owner_ino, nonce]));
}

// The original owner retains the random preimage in memory only. Its reservation
// fixes both the physical ownership subject and the one-time disclosure value.
// Optional instrumentation cannot prevent a normally valid verification.
export function prepareInterruptionConsumerSettlement({ repositoryRoot, checkoutOwner, runId }) {
  if (!["darwin", "linux"].includes(process.platform) || !/^[A-Za-z0-9_-]{1,160}$/u.test(runId)) return null;
  try {
    assertCheckoutVerificationOwnership(checkoutOwner, repositoryRoot);
    const existing = issuers.get(checkoutOwner);
    if (existing) return existing.runId === runId ? existing.commitment : null;
    const file = original(repositoryRoot, ownerPath, 4096);
    if (!isDeepStrictEqual(parse(file.bytes), checkoutOwner.metadata)) return null;
    const subject = ownershipSubject(checkoutOwner.metadata, file), nonce = randomBytes(32).toString("hex");
    const issuer = { runId, subject, nonce, commitment: commitment(runId, subject, nonce) };
    issuers.set(checkoutOwner, issuer);
    return issuer.commitment;
  } catch { return null; }
}

function publishConsumerSettlement({ repositoryRoot, checkoutOwner, attempt, ...obligations }) {
  const issuer = issuers.get(checkoutOwner);
  if (!issuer || !attempt || attempt.attempt_id !== issuer.runId || attempt.consumer_settlement_sha256 !== issuer.commitment ||
      !obligations.phaseReceipts?.some(phase => ["pass", "failure"].includes(phase.status)) || !recoveryConsumersSettled(obligations)) return null;
  assertCheckoutVerificationOwnership(checkoutOwner, repositoryRoot);
  const marker = original(repositoryRoot, ownerPath, 4096);
  if (!isDeepStrictEqual(ownershipSubject(checkoutOwner.metadata, marker), issuer.subject)) fail("interruption_predecessor_owner_changed");
  const relative = sealPath(issuer.runId), file = path.join(repositoryRoot, relative), directory = path.dirname(file);
  ensureBoundedLocalDirectory(repositoryRoot, directory);
  checkedDirectory(directory);
  const bytes = Buffer.from(`${JSON.stringify({ schema: lifecycleContract, run_id: issuer.runId, owner: issuer.subject, nonce: issuer.nonce })}\n`);
  const fd = openSync(file, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
  let published;
  try { writeFileSync(fd, bytes); fsyncSync(fd); published = fstatSync(fd, { bigint: true }); } finally { closeSync(fd); }
  const dir = openSync(directory, constants.O_DIRECTORY | constants.O_RDONLY | constants.O_NOFOLLOW);
  try { fsyncSync(dir); } finally { closeSync(dir); }
  if (!sameFile(published, stat(file))) return null;
  const handle = Object.freeze({});
  publishedSeals.set(handle, { root: repositoryRoot, relative, bytes, stat: published });
  return handle;
}

export function recordInterruptionConsumerSettlement(options) {
  try { return publishConsumerSettlement(options); }
  catch { return null; } // Ordinary checkout release and terminal writes always continue.
}

export function discardInterruptionConsumerSettlement(handle) {
  const state = publishedSeals.get(handle);
  if (!state) return;
  try {
    const saved = original(state.root, state.relative, 4096);
    if (saved.bytes.equals(state.bytes) && sameFile(saved.stat, state.stat)) unlinkSync(path.join(state.root, state.relative));
  } catch { /* Terminal evidence takes precedence; retain anything ambiguous. */ }
  finally { publishedSeals.delete(handle); }
}

function disclosedOwner(root, previous) {
  if (!/^[0-9a-f]{64}$/u.test(previous.consumer_settlement_sha256 ?? "")) return null;
  // Incomplete optional publication (e.g. a crash during the exclusive write)
  // cannot attest settlement. The older independent kernel-boot proof still applies.
  try {
    const stored = original(root, sealPath(previous.attempt_id), 4096, { optional: true });
    if (!stored) return null;
    const record = parse(stored.bytes), s = record.owner;
    if (record.schema !== lifecycleContract || record.run_id !== previous.attempt_id || !/^[0-9a-f]{64}$/u.test(record.nonce) ||
        !s || !Number.isSafeInteger(s.owner_pid) || s.owner_pid <= 0 || !/^[0-9a-f]{64}$/u.test(s.owner_process_identity) ||
        !/^[0-9a-f]{32}$/u.test(s.owner_id) || !/^[0-9a-f]{64}$/u.test(s.owner_sha256) || !/^\d+$/u.test(s.owner_dev) || !/^\d+$/u.test(s.owner_ino) ||
        s.checkout_fingerprint !== checkoutVerificationFingerprint(root) || !Number.isFinite(Date.parse(s.acquired_at)) ||
        Date.parse(s.acquired_at) > Date.parse(previous.started_at) || commitment(record.run_id, s, record.nonce) !== previous.consumer_settlement_sha256) return null;
    return s;
  } catch { return null; }
}

export function inspectInterruptionWitness({ anchorRoot, predecessorRoot, repositoryRoot, previous, historical = false }) {
  const files = ledgerFiles(previous), rows = worktrees(anchorRoot);
  const predecessor = registeredLink(anchorRoot, predecessorRoot, rows);
  registeredLink(anchorRoot, repositoryRoot, rows);
  const priorProof = previous.source_correction;
  const priorDetached = predecessor.detached && validInterruptionProof(priorProof) && priorProof.branch === previous.branch &&
    priorProof.head === previous.head && priorProof.tree === previous.tree;
  if (repositoryRoot === predecessorRoot || repositoryRoot.startsWith(predecessorRoot + path.sep) || predecessorRoot.startsWith(repositoryRoot + path.sep) ||
      predecessor.head !== previous.head || (predecessor.branch !== previous.branch && !priorDetached) ||
      git(path.join(anchorRoot, ".git"), ["rev-parse", `${previous.head}^{tree}`]).trimEnd() !== previous.tree)
    fail("interruption_predecessor_checkout_changed");
  const reservation = original(anchorRoot, files.attempt, 64 * 1024);
  if (!isDeepStrictEqual(parse(reservation.bytes), previous)) fail("interruption_predecessor_attempt_changed");
  const originals = terminalFiles(anchorRoot, predecessorRoot, files);
  if (!historical && originals.completion !== null) fail("interruption_predecessor_completion_present");
  if (!historical && originals.receipt !== null) fail("interruption_predecessor_receipt_present");

  const pin = original(predecessorRoot, files.pin, 2048);
  if (!isDeepStrictEqual(parse(pin.bytes), { schema: "augnes.local-canonical-evidence-pin.v1", run_id: previous.attempt_id, reason: "attempt_family" }))
    fail("interruption_predecessor_pin_mismatch");
  const inspected = inspectCheckoutVerificationMarker(predecessorRoot);
  if (inspected && inspected.state !== "quarantined") fail("interruption_predecessor_owner_unsettled");
  const marker = inspected && original(predecessorRoot, ownerPath, 4096);
  if (marker && (!marker.bytes.equals(inspected.bytes) || String(marker.stat.dev) !== inspected.identity.dev || String(marker.stat.ino) !== inspected.identity.ino ||
      Date.parse(inspected.metadata.acquired_at) > Date.parse(previous.started_at))) fail("interruption_predecessor_owner_changed");
  const observed = marker && ownershipSubject(inspected.metadata, marker), settled = disclosedOwner(predecessorRoot, previous);

  if (settled) {
    if (observed && !isDeepStrictEqual(observed, settled)) fail("interruption_predecessor_owner_changed");
    // The owner may still be writing its terminal receipt after releasing its
    // checkout marker. Even a genuine disclosed settlement cannot race that writer.
    const writer = readProcessBirthIdentity(settled.owner_pid);
    if (writer.state !== "missing" && (writer.state !== "present" || writer.identity === settled.owner_process_identity))
      fail("interruption_predecessor_owner_unsettled");
  } else {
    if (!marker) fail("interruption_predecessor_owner_unsettled");
    // A dead parent and a scan of its current process tree cannot exclude children
    // already reparented by the OS. Legacy reservations have no durable census.
    // As in Companion startup recovery, a later kernel boot excludes the old
    // processes. This observation leaves all resources in their original place.
    const boot = currentBootStart();
    if ([reservation, pin, marker].some(file => file.stat.ctimeNs >= boot || file.stat.mtimeNs >= boot) ||
        BigInt(Date.parse(previous.started_at)) * 1_000_000n >= boot) fail("interruption_processes_unsettled");
  }
  const subject = settled ?? observed;
  return { schema: "augnes.local-canonical-interruption-witness.v1", checkout_fingerprint: subject.checkout_fingerprint,
    attempt_sha256: sha256(reservation.bytes), pin_sha256: sha256(pin.bytes), owner_sha256: subject.owner_sha256,
    owner_dev: subject.owner_dev, owner_ino: subject.owner_ino, owner_id: subject.owner_id, process_boundary: settled ? "owner_settled" : "prior_boot" };
}
