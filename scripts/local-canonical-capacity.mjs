import path from "node:path";
import {
  acquireCheckoutVerificationOwnership, assertCheckoutVerificationOwnership,
  releaseCheckoutVerificationOwnership, inspectCheckoutVerificationMarker, inspectCheckoutVerificationOwner,
} from "./local-canonical-checkout-ownership.mjs";
import { ensureBoundedLocalDirectory, LOCAL_ARTIFACT_DIRECTORY } from "./local-canonical-environment.mjs";
import { verificationAnchorRoot } from "./local-canonical-verification-context.mjs";
import { recordSlotSettlement, discardReleasedSlotSettlement } from "./local-canonical-slot-recovery.mjs";

export const VERIFICATION_CAPACITY_CONTRACT = "augnes.local-canonical-capacity.v1";
const leases = new WeakMap();
const fail = code => { throw Object.assign(new Error(code), { code }); };
const SLOT_DISK_BYTES = 15 * 1024 ** 3;

// Admission bounds, not a throughput claim or a queue. Leave one host budget
// for the installed runtime/user. Existing per-phase deadlines stay unchanged.
export function verificationCapacityLimit(host) {
  return host.logical_cpu_count >= 10 && host.physical_memory_bytes >= 24 * 1024 ** 3 ? 2 : 1;
}

function slotRoots(anchor) {
  const capacity = path.join(anchor, LOCAL_ARTIFACT_DIRECTORY, "capacity");
  return [path.join(capacity, "slot-1"), path.join(capacity, "slot-2")];
}

function hostRefusal(host, limit) {
  if (![host.logical_cpu_count, host.physical_memory_bytes].every(n => Number.isSafeInteger(n) && n > 0) ||
      !Number.isSafeInteger(host.disk_free_bytes_at_start) || host.disk_free_bytes_at_start < 0) {
    return "verification_capacity_host_unverified";
  }
  return host.disk_free_bytes_at_start < limit * SLOT_DISK_BYTES ? "verification_capacity_disk_insufficient" : null;
}

function sameProcess(left, right) {
  return left.owner_pid === right.owner_pid && left.owner_process_identity === right.owner_process_identity;
}

function assertCanonicalOwnerAccounted(anchor, roots) {
  const canonical = inspectCheckoutVerificationOwner(anchor);
  if (canonical && !roots.some(root => {
    const slot = inspectCheckoutVerificationOwner(root);
    return slot && sameProcess(slot, canonical);
  })) fail("verification_unaccounted_canonical_owner");
}

// Counts describe enabled physical positions at observation. A host-scoped
// refusal still blocks admission when a marker elsewhere cannot be accounted for.
export function inspectVerificationCapacity({ context, host }) {
  const anchor = verificationAnchorRoot(context);
  const limit = verificationCapacityLimit(host);
  const counts = { live: 0, quarantined: 0, free: 0, unverified: 0 };
  const owners = [];
  const slots = slotRoots(anchor).map((slotPath, index) => {
    const slot = { slot: index + 1, enabled: index < limit, state: "free" };
    try {
      const root = ensureBoundedLocalDirectory(anchor, slotPath, { create: false });
      const marker = root && inspectCheckoutVerificationMarker(root);
      if (marker) {
        owners.push(marker.metadata);
        slot.state = marker.state;
        slot.ownership_id = marker.metadata.ownership_id;
      }
    } catch (error) {
      slot.state = "unverified";
      slot.reason = error.code ?? "checkout_owner_ambiguous";
    }
    if (slot.enabled) counts[slot.state]++;
    return slot;
  });
  let canonicalOwner = "absent", canonicalFailure = null;
  try {
    const canonical = inspectCheckoutVerificationOwner(anchor);
    if (canonical) {
      canonicalOwner = owners.some(owner => sameProcess(owner, canonical)) ? "accounted" : "unaccounted";
      if (canonicalOwner === "unaccounted") canonicalFailure = "verification_unaccounted_canonical_owner";
    }
  } catch (error) {
    canonicalOwner = "unverified";
    canonicalFailure = error.code ?? "checkout_owner_ambiguous";
  }
  const unknown = slots.find(slot => slot.state === "unverified");
  const outside = slots.some(slot => !slot.enabled && slot.state !== "free");
  const hostFailure = hostRefusal(host, limit) ?? unknown?.reason ??
    (outside ? "verification_capacity_limit_conflict" : canonicalFailure);
  let refusal = null;
  if (hostFailure) refusal = { scope: "host", code: hostFailure };
  else if (counts.free === 0) refusal = { scope: "capacity", code: "verification_capacity_busy" };
  return {
    limit, disk_free_bytes: host.disk_free_bytes_at_start, disk_required_bytes: limit * SLOT_DISK_BYTES,
    counts, slots, canonical_owner: canonicalOwner, refusal,
  };
}

export function acquireVerificationCapacity({ context, host, invocationId }) {
  const anchor = verificationAnchorRoot(context);
  if (typeof invocationId !== "string" || !/^[0-9a-f]{32}$/u.test(invocationId)) fail("verification_capacity_invocation_invalid");
  const limit = verificationCapacityLimit(host);
  const roots = slotRoots(anchor);
  let selected;
  try {
    const policyFailure = hostRefusal(host, limit);
    if (policyFailure) fail(policyFailure);
    for (const root of roots) ensureBoundedLocalDirectory(anchor, root);
    if (limit === 1 && inspectCheckoutVerificationOwner(roots[1])) fail("verification_capacity_limit_conflict");
    // An old checkout-only executor may run in this very process. Its existing
    // ownership must be accounted for before a new slot could appear to explain it.
    assertCanonicalOwnerAccounted(anchor, roots);
    let changing = false;
    let candidates = roots.slice(0, limit).map((_, index) => index);
    for (let scan = 0; scan < 2; scan++) {
      const occupied = [];
      for (const index of candidates) {
        const root = roots[index];
        try {
          const owner = acquireCheckoutVerificationOwnership({ repositoryRoot: root, capacityInvocationId: invocationId });
          selected = { owner, root, slot: index + 1 };
          break;
        } catch (error) {
          if (error.code === "checkout_owner_changing") changing = true;
          else if (error.code === "checkout_owner_busy" || error.code === "checkout_owner_stale_refused") occupied.push(index);
          else throw error;
        }
      }
      const status = inspectVerificationCapacity({ context, host });
      if (status.refusal?.scope === "host") fail(status.refusal.code);
      if (selected) break;
      // A holder we could positively identify can also release after our
      // collision read. Revisit only a position subsequently observed empty.
      candidates = occupied.filter(index => status.slots[index].state === "free");
      if (scan === 1 || candidates.length === 0)
        fail(changing || status.counts.free > 0 ? "verification_capacity_changing" : "verification_capacity_busy");
    }
    assertCheckoutVerificationOwnership(selected.owner, selected.root);
  } catch (error) {
    if (selected) releaseCheckoutVerificationOwnership(selected.owner, selected.root);
    // Inspect after rolling back our provisional claim so the displayed counts
    // never include a lease that this failed call has already given back.
    error.capacity_status = inspectVerificationCapacity({ context, host });
    throw error;
  }
  const lease = Object.freeze({
    contract: VERIFICATION_CAPACITY_CONTRACT, limit, slot: selected.slot,
    invocation_id: invocationId, ownership_id: selected.owner.metadata.ownership_id,
    acquired_at: selected.owner.metadata.acquired_at,
    checkout_fingerprint: selected.owner.metadata.checkout_fingerprint,
  });
  leases.set(lease, { ...selected, roots, anchor });
  return lease;
}

export function assertVerificationCapacity(lease) {
  const state = leases.get(lease);
  if (!state) fail("verification_capacity_not_owned");
  if (state.settlement) fail("verification_capacity_release_prepared");
  assertCheckoutVerificationOwnership(state.owner, state.root);
  // A pre-upgrade executor or handoff does not participate in these budgets.
  // Never infer it is idle or steal its owner: refuse unknown concurrent use.
  assertCanonicalOwnerAccounted(state.anchor, state.roots);
  return true;
}

export function prepareVerificationCapacityRelease(lease, { consumersSettled }) {
  const state = leases.get(lease);
  if (!state) fail("verification_capacity_not_owned");
  if (consumersSettled !== true) fail("checkout_owner_consumers_unsettled");
  state.settlement ??= recordSlotSettlement({ root: state.root, owner: state.owner, lease });
}

export function releaseVerificationCapacity(lease, { consumersSettled, recoveryEligible = false }) {
  const state = leases.get(lease);
  if (!state) fail("verification_capacity_not_owned");
  let warning;
  if (consumersSettled === true && recoveryEligible === true) {
    try { prepareVerificationCapacityRelease(lease, { consumersSettled }); }
    catch (error) { warning = error.code ?? "verification_slot_settlement_unavailable"; }
  }
  // A healthy owner still uses its original capability. A journal I/O failure
  // cannot authorize orphan recovery or prevent this verified normal release.
  const result = releaseCheckoutVerificationOwnership(state.owner, state.root, { consumersSettled: consumersSettled === true });
  leases.delete(lease);
  if (state.settlement) {
    try { discardReleasedSlotSettlement(state.settlement); }
    catch (error) { warning = error.code ?? "verification_slot_settlement_retained"; }
  }
  if (warning) result.settlement_warning = warning;
  return result;
}
