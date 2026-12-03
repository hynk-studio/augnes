import {
  closeSync, constants, fsyncSync, lstatSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, realpathSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { digest } from "./local-canonical-inputs.mjs";
import { verifyReceiptIntegrity } from "./local-canonical-receipt.mjs";
import {
  assertInterruptionAuthorization, assertTaskCapacity, INTERRUPTION_BOOT_SCHEMA, INTERRUPTION_SCHEMA, isInterruptedSuccessor,
  usesTaskDelegation, validInterruptionGrant, validInterruptionProof, verificationTask,
} from "./local-canonical-interruption-authority.mjs";
import {
  inspectInterruptionOriginals, inspectInterruptionWitness, resolveInterruptionPredecessorRoot,
  inspectPriorBootInterruptionOriginals, inspectPriorBootInterruptionWitness,
} from "./local-canonical-interruption-witness.mjs";
import { withVerificationRecordLock } from "./local-canonical-slot-recovery.mjs";

const edgeContract = "augnes.local-canonical-interruption-edge.v1";
const fail = code => { throw Object.assign(new Error(code), { code }); };
const stat = name => lstatSync(name, { throwIfNoEntry: false });
const same = (left, right) => digest(left) === digest(right);
const time = value => typeof value === "string" ? Date.parse(value) : NaN;
const sha = value => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);

export function eligibleInterruptionPredecessor(record) {
  const p = record?.source_correction;
  return p === null || isInterruptedSuccessor(p) ||
    (((p?.schema === "augnes.local-canonical-source-correction.v1" && p.kind === undefined) ||
      (p?.schema === "augnes.local-canonical-source-correction.v2" && ["source_revision", "verifier_correction", "accepted_main_integration"].includes(p.kind))) &&
     !Object.hasOwn(p, "commission") && !Object.hasOwn(p, "integration_case"));
}

// This is a per-family, kernel-released mutex. The empty lock file sits outside
// the immutable attempt inventory, and carries no evidence or retry authority.
export function underFamilyMutation(familyRoot, work, waitMillis = 0) {
  if (typeof process.getuid !== "function") return work(); // The boot witness supports macOS and Linux.
  const locks = path.join(path.dirname(path.dirname(familyRoot)), "family-locks");
  mkdirSync(locks, { recursive: true, mode: 0o700 });
  const s = lstatSync(locks);
  if (!s.isDirectory() || realpathSync(locks) !== locks || s.uid !== process.getuid() || (s.mode & 0o022))
    fail("attempt_family_lock_unsafe");
  return withVerificationRecordLock(path.join(locks, path.basename(familyRoot) + ".sqlite"), work,
    { busyCode: "attempt_family_mutation_busy", unsafeCode: "attempt_family_lock_unsafe", waitMillis });
}

function syncDirectory(dir) {
  const fd = openSync(dir, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

// Call only with the predecessor-family mutex held. Stage on the same device
// outside the family inventory, then publish one complete file by rename.
function publish(familyRoot, name, value) {
  const file = path.join(familyRoot, name);
  if (stat(file)) fail("attempt_candidate_superseded");
  const artifact = path.dirname(path.dirname(familyRoot));
  const staging = mkdtempSync(path.join(artifact, ".attempt-stage-"));
  const staged = path.join(staging, "record.json");
  try {
    writeFileSync(staged, JSON.stringify(value) + "\n", { flag: "wx", mode: 0o600, flush: true });
    renameSync(staged, file);
    syncDirectory(familyRoot);
  } finally { rmSync(staging, { recursive: true, force: true }); }
}

export function isInterruptionEdge(edge) {
  return edge?.contract === edgeContract && edge.kind === "interruption_successor";
}

export function hasInterruptionMarker(attempt) {
  return Boolean(attempt && (Object.hasOwn(attempt, "interruption_grant") ||
    [INTERRUPTION_SCHEMA, INTERRUPTION_BOOT_SCHEMA].includes(attempt.source_correction?.schema) ||
    attempt.source_correction?.kind === "interruption_successor"));
}

export function validInterruptionAttempt(attempt) {
  const proof = attempt?.source_correction, grant = attempt?.interruption_grant;
  const authority = usesTaskDelegation(proof) ? grant === undefined :
    validInterruptionGrant(proof, grant) && Object.keys(grant).sort().join(",") === "author_id,created_at,grant_fingerprint,grant_id" &&
    time(grant.created_at) <= time(attempt.started_at);
  return validInterruptionProof(proof) && authority &&
    sha(attempt.family_id) && sha(attempt.contract_fingerprint) &&
    (attempt.mac_scope_sha256 === undefined || sha(attempt.mac_scope_sha256)) &&
    (attempt.consumer_settlement_sha256 === undefined || sha(attempt.consumer_settlement_sha256)) &&
    /^[A-Za-z0-9_-]{1,160}$/u.test(attempt.attempt_id ?? "") &&
    attempt.number === 1 && attempt.branch === proof.branch && attempt.head === proof.head && attempt.tree === proof.tree &&
    (attempt.selection_sha256 ?? null) === proof.selection_sha256 && attempt.recovery === null &&
    attempt.prior_attempt_id === proof.prior_attempt_id && attempt.prior_receipt_fingerprint === null &&
    same(attempt.budget ?? null, { initial: 1, recovery: 0 }) &&
    Number.isFinite(time(attempt.started_at));
}

function verifyPredecessor(proof, previous, spent, task, next) {
  if (!validInterruptionProof(proof) || !eligibleInterruptionPredecessor(previous) ||
      previous.family_id !== proof.prior_family_id || previous.number !== proof.prior_number ||
      previous.attempt_id !== proof.prior_attempt_id || previous.branch !== proof.branch ||
      proof.consumed_attempts !== spent) fail("interruption_predecessor_mismatch");
  if (previous.head === next.head && previous.tree === next.tree &&
      (previous.mac_scope_sha256 ?? null) !== (next.mac_scope_sha256 ?? null)) fail("interruption_mac_scope_changed");
  assertTaskCapacity(task, spent);
  if (usesTaskDelegation(proof) && (!task || !same(verificationTask(proof, task.scope), task) ||
      (task.scope === "exact" && (previous.head !== proof.head || previous.tree !== proof.tree)) ||
      (previous.source_correction !== null && !usesTaskDelegation(previous.source_correction))))
    fail("interruption_outside_verification_task");
}

function observed(anchorRoot, repositoryRoot, proof, previous, historical = false) {
  const context = { anchorRoot, repositoryRoot, previous, proof, historical };
  let witness;
  if (proof.schema === INTERRUPTION_BOOT_SCHEMA) {
    witness = inspectPriorBootInterruptionWitness(context);
    if (witness.anchor_fingerprint !== proof.anchor_fingerprint || witness.prior_boot_seconds !== proof.prior_boot_seconds)
      fail("interruption_predecessor_changed");
  } else {
    context.predecessorRoot = resolveInterruptionPredecessorRoot(anchorRoot, proof.prior_checkout_fingerprint);
    witness = inspectInterruptionWitness(context);
    if (witness.checkout_fingerprint !== proof.prior_checkout_fingerprint) fail("interruption_predecessor_changed");
  }
  if (witness.attempt_sha256 !== proof.prior_reservation_sha256) fail("interruption_predecessor_changed");
  return { context, witness };
}

function terminalOriginals(context) {
  return context.proof.schema === INTERRUPTION_BOOT_SCHEMA
    ? inspectPriorBootInterruptionOriginals(context) : inspectInterruptionOriginals(context);
}

function verifyLateOriginals(context, edge, stockReceipt) {
  const { previous, proof } = context;
  const { receipt, completion } = terminalOriginals(context);
  if (receipt === null && completion === null) return;
  if (!receipt || !completion || !verifyReceiptIntegrity(receipt) ||
      receipt.run?.id !== previous.attempt_id || receipt.repository?.head_sha !== previous.head ||
      receipt.repository?.tree_sha !== previous.tree || !same(receipt.attempt ?? null, previous) ||
      (proof.schema === INTERRUPTION_BOOT_SCHEMA
        ? receipt.verification_context?.anchor_fingerprint !== edge.witness.anchor_fingerprint
        : receipt.checkout_ownership?.checkout_fingerprint !== edge.witness.checkout_fingerprint) ||
      completion.contract !== previous.contract || completion.attempt_id !== previous.attempt_id ||
      completion.receipt_fingerprint !== receipt.integrity.content_fingerprint ||
      completion.disposition !== receipt.outcome?.disposition || completion.cleanup_complete !== receipt.cleanup?.completed ||
      !(time(previous.started_at) <= time(receipt.run.finished_at) &&
        time(receipt.run.finished_at) <= time(completion.finished_at) && time(completion.finished_at) <= time(edge.reservation.started_at)))
    fail("interruption_late_originals_unreconciled");
  if (stockReceipt?.outcome?.disposition === "completed_success" && completion.disposition === "product_failure" &&
      stockReceipt.repository?.head_sha === previous.head && stockReceipt.repository?.tree_sha === previous.tree) {
    const failed = receipt.phases?.filter(row => row.status === "failure") ?? [];
    // Some old originals attribute failure only to the run. In that case the
    // narrower phase-level attribution is unavailable, so compare recorded scope.
    const affected = failed.length ? failed : receipt.phases;
    if (!Array.isArray(affected) || !affected.length || stockReceipt.phases?.some(row => affected.some(old => old.id === row.id)))
      fail("receipt_interruption_conflicting_product_failure");
  }
}

export function interruptionReservation({ anchorRoot, repositoryRoot, root, candidateRoot, proof, observation,
  previous, spent, task, record, assertCurrent, pinEvidence }) {
  verifyPredecessor(proof, previous, spent, task, record);
  const grant = assertInterruptionAuthorization(proof, observation);
  if (!validInterruptionAttempt(record) || record.attempt_id === previous.attempt_id ||
      !same(grant, record.interruption_grant ?? null) || time(record.started_at) < time(previous.started_at) ||
      (grant && !(time(previous.started_at) <= time(grant.created_at))))
    fail("interruption_reservation_invalid");
  return underFamilyMutation(root, () => {
    // A boot-bound grant uses the live kernel boundary at the final admission
    // check. Existing checkout-bound grants keep their original check order.
    const postBoot = proof.schema === INTERRUPTION_BOOT_SCHEMA;
    if (postBoot) assertCurrent();
    const { context, witness } = observed(anchorRoot, repositoryRoot, proof, previous);
    if (!postBoot) assertCurrent();
    assertInterruptionAuthorization(proof, observation);
    const {receipt, completion} = terminalOriginals(context);
    if (receipt !== null || completion !== null) fail("interruption_original_present");
    if (stat(path.join(root, "correction-successor.json")) || stat(path.join(root, "attempt-" + (previous.number + 1) + ".json")) ||
        stat(path.join(candidateRoot, "attempt-1.json"))) fail("attempt_candidate_superseded");
    const edge = { contract: edgeContract, kind: proof.kind, family_id: record.family_id,
      predecessor_outcome: "unknown", witness, reservation: record };
    pinEvidence();
    // The edge consumes the approved invocation even if this process dies
    // before the derived target copy is published or the first phase starts.
    publish(root, "correction-successor.json", edge);
    publish(candidateRoot, "attempt-1.json", record);
  });
}

export function readInterruptionEdge({anchorRoot, repositoryRoot, previous, spent, task, edge, candidateId, stockReceipt}) {
  const next = edge.reservation, proof = next?.source_correction;
  verifyPredecessor(proof, previous, spent, task, next);
  if (!isInterruptionEdge(edge) || Object.keys(edge).sort().join(",") !== "contract,family_id,kind,predecessor_outcome,reservation,witness" ||
      edge.predecessor_outcome !== "unknown" ||
      !validInterruptionAttempt(next) || !sha(next.family_id) || edge.family_id !== next.family_id ||
      candidateId(proof.branch, proof) !== edge.family_id || next.attempt_id === previous.attempt_id ||
      !Number.isFinite(time(previous.started_at)) || time(next.started_at) < time(previous.started_at) ||
      (next.interruption_grant && time(next.interruption_grant.created_at) < time(previous.started_at)))
    fail("interruption_edge_invalid");
  const { context, witness } = observed(anchorRoot, repositoryRoot, proof, previous, true);
  if (!same(witness, edge.witness)) fail("interruption_predecessor_changed");
  if (stockReceipt && proof.schema === INTERRUPTION_BOOT_SCHEMA &&
      stockReceipt.verification_context?.anchor_fingerprint !== witness.anchor_fingerprint)
    fail("interruption_receipt_anchor_mismatch");
  verifyLateOriginals(context, edge, stockReceipt);
  return next;
}

// A repair materializes exactly the already-spent reservation. It never
// creates the in-process execution capability returned only by first admission.
export function restoreInterruptionMirror(previousRoot, candidateRoot, record) {
  return underFamilyMutation(previousRoot, () => {
    const edge = JSON.parse(readFileSync(path.join(previousRoot, "correction-successor.json"), "utf8"));
    if (!isInterruptionEdge(edge) || !same(edge.reservation, record)) fail("interruption_edge_invalid");
    const file = path.join(candidateRoot, "attempt-1.json"), current = stat(file);
    if (!current) publish(candidateRoot, "attempt-1.json", record);
    else if (!current.isFile() || current.nlink !== 1 || current.size > 64 * 1024 || realpathSync(file) !== file ||
        !same(JSON.parse(readFileSync(file, "utf8")), record)) fail("interruption_reservation_changed");
  });
}
