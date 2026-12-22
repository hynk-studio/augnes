#!/usr/bin/env node

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ATTEMPT_CONTRACT, hasRetiredQualificationMarker, supportsSourceCorrection, beginAttempt, finishAttempt, readSourceCorrectionProof, reconstructAttemptTip, inspectAttemptRecords } from "./local-canonical-attempts.mjs";
import { acquireCheckoutVerificationOwnership, releaseCheckoutVerificationOwnership } from "./local-canonical-checkout-ownership.mjs";
import { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } from "./canonical-test-environment.mjs";
import { createPrivateReviewExport, inspectPrivateReviewExport } from "./local-canonical-review-export.mjs";
import { digest, freezeInputContract } from "./local-canonical-inputs.mjs";
import { beginBrowserUse } from "./local-canonical-browser-identity.mjs";
import { RECIPIENT_CHECK_IDS, reviewObligationsBinding, selectionDigest } from "./canonical-verification-selection.mjs";
import { buildPhasePlan } from "./run-local-canonical-verification.mjs";

import { CODEX_REUSE_PHASE_IDS } from "./codex-reuse-verification-ownership.mjs";

import {
  LOCAL_CANONICAL_RECEIPT_SCHEMA,
  LOCAL_CANONICAL_RECEIPT_VERSION,
  assertPublicSafeReceipt,
  canonicalSerialize,
  finalizeReceipt,
  inspectReceiptForDecision,
  verifyReceiptIntegrity,
} from "./local-canonical-receipt.mjs";

import { baseReceipt, validContext, policyPhaseIds } from "./fixtures/local-canonical-receipt-v3.mjs";
import { INTEGRATION_BASE_CONTRACT } from "./local-canonical-integration-base.mjs";

assert.equal(
  canonicalSerialize({ z: 1, a: { d: 2, c: 3 } }),
  '{"a":{"c":3,"d":2},"z":1}',
);
const finalized = finalizeReceipt(baseReceipt);
assert.equal(verifyReceiptIntegrity(finalized), true);
assert.match(finalized.integrity.content_fingerprint, /^[0-9a-f]{64}$/u);
assert.doesNotThrow(() => assertPublicSafeReceipt(finalized));
const tampered = structuredClone(finalized);
tampered.final.result = "failure";
assert.equal(verifyReceiptIntegrity(tampered), false);
assert(
  inspectReceiptForDecision(tampered).issues.includes(
    "receipt_integrity_mismatch",
  ),
);


assert.deepEqual(inspectReceiptForDecision(finalized, validContext), {
  valid_deciding_evidence: true,
  status: "valid",
  issues: [],
  content_fingerprint: finalized.integrity.content_fingerprint,
  dimensions: { execution: "complete_pass", historical_integrity: "intact", evidence_validity: "valid_in_recorded_context", safety: "legacy_recorded_scope", current_merge_applicability: "matches_observed_context" },
});
assert.deepEqual(finalized.integration_base, baseReceipt.integration_base);
const mixedBaseContract = structuredClone(baseReceipt);
mixedBaseContract.integration_base.contract = INTEGRATION_BASE_CONTRACT;
assert(inspectReceiptForDecision(finalizeReceipt(mixedBaseContract), validContext).issues.includes("receipt_integration_base_provenance_invalid"),
  "historical v3 receipts cannot acquire declared-base v2 semantics");
for (const mutate of [
  (value) => { value.requested_base_sha = "9".repeat(40); },
  (value) => { value.tested_head_sha = "9".repeat(40); },
  (value) => { value.observation.sha = "9".repeat(40); },
  (value) => { value.observation.repository_id = "other/repository"; },
  (value) => { value.observation.branch = "other"; },
  (value) => { value.observation.source = "local_tracking_ref"; },
  (value) => { value.base_matches_current_main = false; },
  (value) => { value.base_is_ancestor_of_head = false; },
  (value) => { value.status = "refused"; },
  (value) => { value.reason_code = "integration_base_mismatch"; },
  (value) => { value.observation.observed_at = "2026-07-23T00:00:00.000Z"; },
  (value) => { value.checked_at = "2026-07-25T00:00:00.000Z"; },
]) {
  const candidate = structuredClone(baseReceipt);
  mutate(candidate.integration_base);
  assert(inspectReceiptForDecision(finalizeReceipt(candidate), validContext).issues.includes("receipt_integration_base_provenance_invalid"));
}
const tamperedBase = structuredClone(finalized);
tamperedBase.integration_base.observation.sha = "9".repeat(40);
assert.equal(verifyReceiptIntegrity(tamperedBase), false);
const lateAdmission = structuredClone(baseReceipt);
lateAdmission.integration_base.checked_at = "2026-07-24T00:00:00.500Z";
assert(inspectReceiptForDecision(finalizeReceipt(lateAdmission), validContext).issues.includes("receipt_phases_precede_base_admission"));
const historical = structuredClone(baseReceipt);
historical.receipt_version = 1;
delete historical.integration_base;
delete historical.checkout_ownership;
const historicalResult = inspectReceiptForDecision(finalizeReceipt(historical), validContext);
assert(historicalResult.issues.includes("receipt_version_mismatch"));
assert(historicalResult.issues.includes("receipt_integration_base_provenance_invalid"));
assert.equal(historical.integration_base, undefined, "validation never upgrades historical evidence");
for (const [current, issue] of [
  [null, "receipt_current_integration_base_unavailable"],
  [{ ...validContext.currentIntegrationBase, status: "refused", observation: null }, "receipt_current_integration_base_unavailable"],
  [{ ...validContext.currentIntegrationBase, observation: { ...validContext.currentIntegrationBase.observation, sha: "9".repeat(40) } }, "receipt_stale_integration_base"],
  [{ ...validContext.currentIntegrationBase, base_is_ancestor_of_head: false }, "receipt_current_integration_base_invalid"],
  [{ ...validContext.currentIntegrationBase, contract: INTEGRATION_BASE_CONTRACT }, "receipt_current_integration_base_invalid"],
  [{ ...validContext.currentIntegrationBase, checked_at: "2026-07-23T00:00:00.000Z" }, "receipt_current_integration_base_invalid"],
]) {
  assert(inspectReceiptForDecision(finalized, { ...validContext, currentIntegrationBase: current }).issues.includes(issue));
}

const documentationFeedback = structuredClone(baseReceipt);
documentationFeedback.evidence.selected_plan = "documentation-only";
documentationFeedback.evidence.planner_plan = "documentation-only";
assert(inspectReceiptForDecision(finalizeReceipt(documentationFeedback), {
  ...validContext, expectedSelectedPlan: "documentation-only",
}).issues.includes("documentation_feedback_not_deciding"), "static documentation feedback cannot impersonate deciding evidence even with a forged deciding flag");

const operatingPolicyReceipt = structuredClone(baseReceipt);
operatingPolicyReceipt.evidence.planner_plan = "operating-policy-only";
operatingPolicyReceipt.evidence.planner_reason =
  "exact_safe_agents_operating_policy_change";
operatingPolicyReceipt.evidence.planner_changed_paths = ["AGENTS.md"];
operatingPolicyReceipt.evidence.planner_owner_ids = [
  "repository-operating-policy",
];
operatingPolicyReceipt.evidence.selected_plan = "operating-policy-only";
operatingPolicyReceipt.dependencies.policy =
  "operating_policy_only_no_dependency_install";
const operatingPolicyPhaseIds = [
  "operating-policy-validator",
];
operatingPolicyReceipt.phases = operatingPolicyPhaseIds.map((id) => ({
  ...structuredClone(baseReceipt.phases[0]),
  id,
}));
const finalizedOperatingPolicyReceipt = finalizeReceipt(operatingPolicyReceipt);
assert.deepEqual(
  inspectReceiptForDecision(finalizedOperatingPolicyReceipt, {
    ...validContext,
    expectedSelectedPlan: "operating-policy-only",
    expectedOwnerIds: ["repository-operating-policy"],
    expectedPhaseIds: operatingPolicyPhaseIds,
  }),
  {
    valid_deciding_evidence: true,
    status: "valid",
    issues: [],
    content_fingerprint:
      finalizedOperatingPolicyReceipt.integrity.content_fingerprint,
    dimensions: { execution: "complete_pass", historical_integrity: "intact", evidence_validity: "valid_in_recorded_context", safety: "legacy_recorded_scope", current_merge_applicability: "matches_observed_context" },
  },
);

const targetedReceipt = structuredClone(baseReceipt);
targetedReceipt.checkout_ownership = {
  required: true,
  acquired: true,
  released: true,
  checkout_fingerprint: validContext.currentCheckoutFingerprint,
  ownership_id: "d".repeat(32),
  acquired_at: baseReceipt.run.started_at,
  released_at: baseReceipt.run.finished_at,
  failure_code: null,
};
targetedReceipt.capacity_ownership = {
  contract: "augnes.local-canonical-capacity.v1", required: true,
  acquired: true, released: true, failure_code: null, limit: 2, slot: 1,
  invocation_id: targetedReceipt.run.invocation_id, ownership_id: "e".repeat(32),
  checkout_fingerprint: "e".repeat(64), acquired_at: baseReceipt.run.started_at, released_at: baseReceipt.run.finished_at,
};
const targetedPhaseIds = [
  "targeted-change-validator",
  "dependencies-root",
  "dependencies-nested",
  "dependencies-web-planning",
  "unit",
];
targetedReceipt.evidence.planner_plan = "owner-targeted";
targetedReceipt.evidence.planner_reason =
  "all_changes_have_owner_complete_targeted_coverage";
targetedReceipt.evidence.planner_changed_paths = [
  "scripts/augnes-codex-user-reuse-hook.mjs",
];
targetedReceipt.evidence.planner_owner_ids = ["codex-user-reuse-hook"];
targetedReceipt.evidence.planner_targeted_phase_ids = targetedPhaseIds;
targetedReceipt.evidence.selected_plan = "owner-targeted";
targetedReceipt.dependencies.policy =
  "owner_targeted_clean_npm_ci_root_and_nested";
targetedReceipt.dependencies.installed_trees =
  "replaced_from_lockfiles_by_npm_ci";
targetedReceipt.phases = [
  {
    ...structuredClone(baseReceipt.phases[0]),
    id: "targeted-change-validator",
    browser: false,
  },
  {
    ...structuredClone(baseReceipt.phases[0]),
    id: "dependencies-root",
    label: "root clean dependency installation",
    command: "npm ci --no-audit --no-fund",
    cwd_scope: "root",
    exclusive: true,
    browser: false,
  },
  {
    ...structuredClone(baseReceipt.phases[0]),
    id: "dependencies-nested",
    label: "nested application clean dependency installation",
    command: "npm ci --no-audit --no-fund",
    cwd_scope: "nested-app",
    exclusive: true,
    browser: false,
  },
  {
    ...structuredClone(baseReceipt.phases[0]),
    id: "dependencies-web-planning",
    label: "isolated web planning clean development dependency installation",
    command: "npm ci --no-audit --no-fund",
    cwd_scope: "web-planning-app",
    exclusive: true,
    browser: false,
  },
  {
    ...structuredClone(baseReceipt.phases[0]),
    id: "unit",
    browser: false,
  },
];
const finalizedTargetedReceipt = finalizeReceipt(targetedReceipt);
const reuseReceipt = structuredClone(targetedReceipt);
reuseReceipt.evidence.planner_targeted_phase_ids = [
  ...targetedPhaseIds.slice(0, 4), ...CODEX_REUSE_PHASE_IDS,
];
reuseReceipt.phases = [
  ...reuseReceipt.phases.slice(0, 4),
  ...CODEX_REUSE_PHASE_IDS.map((id) => ({
    ...structuredClone(baseReceipt.phases[0]), id,
    label: `Canonical ${id} check`,
    command: `node scripts/run-canonical-test-suite.mjs ${id}`,
    cwd_scope: "root", exclusive: true, browser: false,
    cleanup: { completed: true, remaining_owned_processes: 0,
      termination_reason: "natural_exit", exit_observed: true, streams_closed: true },
  })),
];
const reuseContext = {
  ...validContext, expectedSelectedPlan: "owner-targeted",
  expectedOwnerIds: ["codex-user-reuse-hook"],
  expectedTargetedPhaseIds: reuseReceipt.evidence.planner_targeted_phase_ids,
  expectedPhaseIds: reuseReceipt.evidence.planner_targeted_phase_ids,
};
assert.equal(inspectReceiptForDecision(finalizeReceipt(reuseReceipt), reuseContext).valid_deciding_evidence, true);
// Old receipts keep all three installs. A current pure reuse owner needs root
// and Apps. Removing Apps is invalid even with a self-consistent phase list.
const scopedReuse = structuredClone(reuseReceipt);
scopedReuse.dependencies.policy = "owner_targeted_clean_npm_ci_for_selected_checks";
scopedReuse.phases = scopedReuse.phases.filter(phase => phase.id !== "dependencies-web-planning");
for (const missing of [null, "dependencies-nested"]) {
  const sample = structuredClone(scopedReuse);
  sample.phases = sample.phases.filter(phase => phase.id !== missing);
  const ids = sample.phases.map(phase => phase.id);
  sample.evidence.planner_targeted_phase_ids = ids;
  const result = inspectReceiptForDecision(finalizeReceipt(sample), { ...reuseContext, expectedTargetedPhaseIds: ids, expectedPhaseIds: ids });
  assert.equal(result.valid_deciding_evidence, missing === null);
  if (missing) assert(result.issues.includes("receipt_targeted_dependency_provenance_invalid"));
}
for (const mutate of [
  (r) => r.phases.pop(),
  (r) => r.phases.push(structuredClone(r.phases.at(-1))),
  (r) => r.phases.splice(4, 3, ...r.phases.slice(4).reverse()),
  (r) => { r.phases[4].id = "foreign-check"; },
  (r) => { r.phases[4].command = "node scripts/unrelated-test.mjs"; },
  (r) => { r.phases[4].command = "npm test"; },
  (r) => { r.phases[4].cwd_scope = "nested-app"; },
  (r) => { r.phases[4].exclusive = false; },
  (r) => { r.phases[4].status = "not_run"; },
  (r) => { r.phases[4].cleanup.exit_observed = false; },
  (r) => { r.phases[4].cleanup.streams_closed = false; },
  (r) => { r.phases[4].cleanup.termination_reason = "timeout"; },
]) {
  const candidate = structuredClone(reuseReceipt);
  mutate(candidate);
  assert.equal(inspectReceiptForDecision(finalizeReceipt(candidate), reuseContext).valid_deciding_evidence, false);
}
// A self-consistent shortened claim is still incomplete for this owner.
const incompleteReuse = structuredClone(reuseReceipt);
incompleteReuse.phases.pop();
incompleteReuse.evidence.planner_targeted_phase_ids.pop();
assert(inspectReceiptForDecision(finalizeReceipt(incompleteReuse)).issues.includes("receipt_codex_reuse_inventory_invalid"));
const targetedContext = {
  ...validContext,
  expectedSelectedPlan: "owner-targeted",
  expectedOwnerIds: ["codex-user-reuse-hook"],
  expectedTargetedPhaseIds: targetedPhaseIds,
  expectedPhaseIds: targetedPhaseIds,
};
const isolatedReceipt = structuredClone(targetedReceipt);
Object.assign(isolatedReceipt.verification_context, {
  kind: "isolated-worktree", admission: "registered_worktree_of_authorized_mac", checkout_fingerprint: "c".repeat(64),
});
isolatedReceipt.dependencies.download_cache = "invocation_private_cache_not_authoritative";
isolatedReceipt.cleanup.companion_service.scope = "accepted_checkout_read_only";
isolatedReceipt.cleanup.companion_service.observations = {};
for (const side of ["before", "after"]) {
  Object.assign(isolatedReceipt.cleanup.companion_service[side], {preservation_valid:true,preservation_binding:"b".repeat(64)});
  isolatedReceipt.cleanup.companion_service.observations[side] = {
    contract:"augnes.companion-preservation-observation.v1",samples:1,coherent:true,live_identity_valid:true,
    before_binding:"b".repeat(64),after_binding:"b".repeat(64),started_at:isolatedReceipt.run.started_at,finished_at:isolatedReceipt.run.started_at,
  };
}
isolatedReceipt.cleanup.isolated_resources = {
  required: true, prepared: true, completed: true, failure_count: 0, failures: [],
  fingerprint: "f".repeat(64), invocation_id: isolatedReceipt.run.invocation_id,
  policy: "private_outer_home_temp_cache_database_runtime",
};
const isolatedContext = { ...targetedContext, currentVerificationContext: isolatedReceipt.verification_context };
assert.equal(inspectReceiptForDecision(finalizeReceipt(isolatedReceipt), isolatedContext).valid_deciding_evidence, true);
const durableReceipt = structuredClone(isolatedReceipt);
for (const side of ["before", "after"]) Object.assign(durableReceipt.cleanup.companion_service.observations[side], {
  contract: "augnes.companion-preservation-observation.v2", repository_binding_before: "a".repeat(64), repository_binding_after: "a".repeat(64),
  repository_observation_before: "observed", repository_observation_after: "observed",
});
assert.equal(inspectReceiptForDecision(finalizeReceipt(durableReceipt), isolatedContext).valid_deciding_evidence, true);
for (const missingOrChanged of [undefined, "b".repeat(64)]) {
  const changed = structuredClone(durableReceipt);
  changed.cleanup.companion_service.observations.after.repository_binding_after = missingOrChanged;
  assert.equal(inspectReceiptForDecision(finalizeReceipt(changed), isolatedContext).valid_deciding_evidence, false);
}
for (const change of [
  service => { service.after.status = "starting"; },
  service => { service.after.preservation_binding = "c".repeat(64); service.observations.after.before_binding = "c".repeat(64); service.observations.after.after_binding = "c".repeat(64); },
  service => { service.after.preservation_valid = false; },
  service => { service.observations.after.coherent = false; },
  service => { service.observations.after.samples = 2; },
  service => { delete service.observations; },
]) {
  const changed = structuredClone(isolatedReceipt);
  change(changed.cleanup.companion_service);
  assert.equal(inspectReceiptForDecision(finalizeReceipt(changed), isolatedContext).valid_deciding_evidence, false);
}

const historicalReceipt = structuredClone(isolatedReceipt);
historicalReceipt.phases.push({ ...structuredClone(historicalReceipt.phases.at(-1)), id: "authority" });
historicalReceipt.evidence.planner_targeted_phase_ids.push("authority");
const historicalContext = { ...isolatedContext, expectedPhaseIds: [...targetedPhaseIds, "authority"], expectedTargetedPhaseIds: [...targetedPhaseIds, "authority"] };
historicalReceipt.historical_inputs = {
  required: true, prepared: true, contract: "augnes.local-canonical-historical-inputs.v1",
  invocation_id: historicalReceipt.run.invocation_id,
  anchor_fingerprint: historicalReceipt.verification_context.anchor_fingerprint,
  source_fingerprint: "d".repeat(64), content_fingerprint: "e".repeat(64), file_count: 5, byte_count: 500,
  unchanged: true, completed: true, failures: [],
};
assert.equal(inspectReceiptForDecision(finalizeReceipt(historicalReceipt), historicalContext).valid_deciding_evidence, true);
for (const mutate of [
  r => { delete r.historical_inputs; },
  r => { r.historical_inputs.invocation_id = "9".repeat(32); },
  r => { r.historical_inputs.anchor_fingerprint = "9".repeat(64); },
  r => { r.historical_inputs.content_fingerprint = null; },
  r => { r.historical_inputs.unchanged = false; },
  r => { r.historical_inputs.completed = false; },
  r => { r.historical_inputs.failures.push("resource_consumers_unsettled"); },
]) {
  const candidate = structuredClone(historicalReceipt); mutate(candidate);
  const result = inspectReceiptForDecision(finalizeReceipt(candidate), historicalContext);
  assert.equal(result.valid_deciding_evidence, false);
  assert(result.issues.includes("receipt_historical_input_provenance_invalid"));
}
for (const [label, mutate, issue] of [
  ["copied checkout", (_r, c) => { c.currentVerificationContext.checkout_fingerprint = "9".repeat(64); }, "receipt_stale_verification_context"],
  ["copied host", (_r, c) => { c.currentVerificationContext.anchor_fingerprint = "9".repeat(64); }, "receipt_stale_verification_context"],
  ["copied receipt filename", (_r, c) => { c.expectedRunId = "another-invocation"; }, "receipt_run_identity_invalid"],
  ["foreign phase invocation", r => { r.phases[0].invocation_id = "9".repeat(32); }, "receipt_invocation_identity_invalid"],
  ["foreign capacity invocation", r => { r.capacity_ownership.invocation_id = "9".repeat(32); }, "receipt_capacity_ownership_invalid"],
  ["unacquired capacity", r => { r.capacity_ownership.acquired = false; }, "receipt_capacity_ownership_invalid"],
  ["unreleased capacity", r => { r.capacity_ownership.released = false; }, "receipt_capacity_ownership_invalid"],
  ["replaced capacity", r => { r.capacity_ownership.failure_code = "checkout_owner_identity_changed"; }, "receipt_capacity_ownership_invalid"],
  ["invented capacity", r => { r.capacity_ownership.limit = 3; }, "receipt_capacity_ownership_invalid"],
  ["invalid capacity timing", r => { r.capacity_ownership.released_at = r.run.started_at; }, "receipt_capacity_ownership_invalid"],
  ["foreign resources", r => { r.cleanup.isolated_resources.invocation_id = "9".repeat(32); }, "receipt_isolated_resource_provenance_invalid"],
  ["unsettled resource", r => { r.cleanup.isolated_resources.completed = false; }, "receipt_isolated_resource_provenance_invalid"],
  ["resource cleanup failure", r => { r.cleanup.isolated_resources.failures.push("resource_consumers_unsettled"); }, "receipt_isolated_resource_provenance_invalid"],
  ["production maintenance", r => { r.cleanup.companion_service.maintenance_acquired = true; }, "receipt_companion_scope_invalid"],
  ["changed production", r => { r.cleanup.companion_service.after.status = "installed_stopped"; }, "receipt_companion_scope_invalid"],
  ["legacy context fallback", r => { delete r.verification_context; }, "receipt_verification_context_invalid"],
  ["legacy v2", r => { r.receipt_version = 2; }, "receipt_version_mismatch"],
]) {
  const candidate = structuredClone(isolatedReceipt), context = structuredClone(isolatedContext);
  mutate(candidate, context);
  const result = inspectReceiptForDecision(finalizeReceipt(candidate), context);
  assert.equal(result.valid_deciding_evidence, false, label); assert(result.issues.includes(issue), `${label}: ${result.issues}`);
}
// A fully passing synthetic v4 receipt for the new workload, then independent
// stock against missing, stale, mislabelled and interrupted evidence.
{
  const receipt = structuredClone(targetedReceipt);
  receipt.receipt_version = 4;
  const tree = receipt.repository.tree_sha = "7".repeat(40);
  const base = receipt.repository.base_sha, head = receipt.repository.head_sha;
  const selection = { schema: "augnes.verification-selection.v1", base, head, tree,
    checks: ["web-succession-browser"], reason: "Verify the recipient draft." };
  const ids = [...targetedPhaseIds.slice(0, 4), ...RECIPIENT_CHECK_IDS];
  const definitions = buildPhasePlan({ mode: "changed", selectedPlan: "owner-targeted", baseSha: base, headSha: head,
    targetedPhaseIds: ids, selection });
  const ownerIds = ["reviewed-recipient-presentation"];
  Object.assign(receipt.evidence, { verification_selection: selection, planner_targeted_phase_ids: ids,
    planner_owner_ids: ownerIds, planner_browser_phase_ids: ["web-succession-browser"] });
  const resourcesOwner = createCanonicalTestResourceRoot("ag-resource-test-");
  try {
    const file = path.join(resourcesOwner.root, "fixture-browser");
    writeFileSync(file, "fixture browser observation\n", { mode: 0o700 });
    const use = beginBrowserUse(file, { consumer: "web-planning", env: {}, emit() {} });
    use.version("Fixture/1.0"); use.version("Fixture/1.0", "cdp");
    const observation = use.finish();
    const phaseRow = def => ({ ...structuredClone(baseReceipt.phases[0]), id: def.id,
      command: def.display, cwd_scope: def.cwdScope, exclusive: def.exclusive, browser: def.browser,
      base_sha: def.base_sha, head_sha: def.head_sha, environment_fingerprint: "a".repeat(64),
      browser_use: def.browser ? [observation] : [], cleanup: { completed: true, remaining_owned_processes: 0,
        termination_reason: "natural_exit", exit_observed: true, streams_closed: true, listener_residue_count: def.browser ? 0 : null } });
    receipt.phases = definitions.map(phaseRow);
    const resources = ["codex-preferences", "user-instructions", "auth-location", "git-config", "node-executable", "browser-executable"]
      .map(id => ({ id, file, classification: "execution", ...(id === "browser-executable" ? { readOnlyExecutable: true } : {}) }));
    const inputs = freezeInputContract({ pathKind: "canonical-conservative-v1", resources, binding: {
      head, tree, executor_fingerprint: receipt.executor.source_fingerprint, selection_sha256: selectionDigest(selection),
      phase_inventory: digest(definitions), phase_environment_fingerprints: ids.map(id => ({ id, fingerprint: "a".repeat(64) })) } });
    inputs.check(); receipt.inputs = inputs.snapshot();
    receipt.attempt = { contract: ATTEMPT_CONTRACT, number: 1, attempt_id: receipt.run.id, head, tree,
      contract_fingerprint: receipt.inputs.fingerprint, selection_sha256: selectionDigest(selection),
      prior_attempt_id: null, recovery: null, budget: { initial: 1, recovery: 1 } };
    receipt.outcome = { disposition: "completed_success", execution: "complete_pass", validity: "valid_within_observed_scope", safety: "preserved_within_observed_scope" };
    const context = { ...targetedContext, expectedPhaseIds: ids, expectedTargetedPhaseIds: ids, expectedOwnerIds: ownerIds,
      expectedDefinitions: definitions, expectedSelection: selection, currentAttemptRecordsValid: true, currentInputStateValid: true };
    const inspect = value => inspectReceiptForDecision(finalizeReceipt(value), context);
    assert.deepEqual(inspect(receipt).issues, []);
    for (const mutate of [
      r => { delete r.evidence.verification_selection; }, r => { r.evidence.verification_selection.reason += " altered"; },
      r => { r.inputs.binding.phase_inventory = "a".repeat(64); }, r => { r.phases.pop(); },
      r => { r.phases.at(-1).browser_use = []; }, r => { r.phases.at(-1).browser = false; },
      r => { r.phases.at(-1).command = "npm test"; }, r => { r.phases.at(-1).cleanup.streams_closed = false; },
      r => { r.evidence.planner_browser_phase_ids = []; }, r => { r.phases.at(-1).status = "not_run"; },
    ]) {
      const copy = structuredClone(receipt); mutate(copy);
      assert.equal(inspect(copy).valid_deciding_evidence, false);
    }
    // A scoped receipt binds the commands actually run and keeps every
    // remaining obligation in the planner. Neither receipt mode can upgrade it.
    const obligations = ["inspect_recipient_view_transport_and_grants:apps/web_planning/src/continuation-client.js.txt"];
    const inline = { ...selection, resolved_review_obligations: obligations };
    const compact = { ...selection, schema: "augnes.verification-selection.v2",
      resolved_review_obligations: reviewObligationsBinding({ baseSha: base, headSha: head, treeSha: tree }, obligations) };
    for (const [mode, proposal] of [["changed", selection], ["changed", compact], ["full", null], ["full", inline], ["full", compact]]) {
      const full = mode === "full";
      const sample = structuredClone(receipt);
      const check = full ? "dependencies-root" : "web-continuation-client";
      const plan = buildPhasePlan({ mode, selectedPlan: full ? "full-canonical" : "owner-targeted",
        baseSha: base, headSha: head, targetedPhaseIds: full ? [] : ids, selection: proposal });
      const observed = plan.filter(def => def.id === check || def.id === "targeted-change-validator");
      const requirement = { changed_path: full ? "package-lock.json" : "apps/web_planning/src/continuation-client.js.txt",
        observation: full ? "Observe the Darwin native package installation" : "Check the installed client integration on macOS",
        checks: [check] };
      const browserIds = plan.filter(def => def.browser).map(def => def.id);
      Object.assign(sample.evidence, { mode, selected_plan: full ? "full-canonical" : "owner-targeted", mac_scope_only: true,
        mac_requirement: requirement, deciding: false, transferable: false, planner_browser_phase_ids: browserIds,
        planner_targeted_phase_ids: full ? [] : ids });
      if (proposal) sample.evidence.verification_selection = structuredClone(proposal);
      else delete sample.evidence.verification_selection;
      sample.dependencies.policy = "mac_scoped_clean_npm_ci_for_selected_checks";
      sample.dependencies.installed_trees = full ? "replaced_from_lockfiles_by_npm_ci" : "no_dependency_tree_required";
      sample.phases = observed.map(phaseRow);
      const binding = { ...receipt.inputs.binding, mac_requirement_sha256: digest(requirement),
        phase_inventory: digest(observed), phase_environment_fingerprints: observed.map(def => ({ id: def.id, fingerprint: "a".repeat(64) })) };
      if (proposal) binding.selection_sha256 = selectionDigest(proposal);
      else delete binding.selection_sha256;
      const scopedInputs = freezeInputContract({ pathKind: "canonical-conservative-v1", resources, binding });
      scopedInputs.check();
      sample.inputs = scopedInputs.snapshot();
      sample.attempt.contract_fingerprint = sample.inputs.fingerprint;
      sample.attempt.mac_scope_sha256 = digest({ requirement: binding.mac_requirement_sha256,
        phase_ids: observed.map(def => def.id) });
      sample.attempt.selection_sha256 = binding.selection_sha256 ?? null;
      const other = plan.filter(def => def.id !== "targeted-change-validator" && !def.id.startsWith("dependencies-") && def.id !== check).map(def => def.id);
      const expectedMacRoute = { status: "use_focused_mac_evidence", mac_requirement: requirement, other_checks: other };
      const scopeContext = { ...context, expectedMacRoute, expectedBrowserPhaseIds: browserIds,
        expectedSelection: proposal, expectedSelectedPlan: sample.evidence.selected_plan,
        expectedTargetedPhaseIds: sample.evidence.planner_targeted_phase_ids,
        expectedDefinitions: observed, expectedPhaseIds: observed.map(def => def.id) };
      const read = (value, options = scopeContext) => inspectReceiptForDecision(finalizeReceipt(value), options);
      const result = read(sample);
      assert.deepEqual(result.issues, []);
      assert.equal(result.valid_scoped_evidence, true);
      assert.equal(result.valid_deciding_evidence, false);
      assert.deepEqual(result.observed_checks, [check]);
      assert.deepEqual(result.other_checks, other);
      assert.equal(result.dimensions.current_merge_applicability, "requires_other_evidence");
      if (proposal === compact) {
        const altered = structuredClone(sample);
        altered.evidence.verification_selection.resolved_review_obligations.count++;
        assert(read(altered).issues.includes("receipt_verification_selection_mismatch"));
        assert(read(sample, { ...scopeContext, expectedSelection: inline }).issues.includes("receipt_verification_selection_mismatch"));
      }
      for (const mutate of [value => { delete value.evidence.mac_scope_only; },
        value => { value.evidence.deciding = value.evidence.transferable = true; },
        value => { value.evidence.mac_requirement.observation += " altered"; },
        value => { value.phases.at(-1).command = "npm test"; }, value => { value.phases.pop(); },
        value => { value.capacity_ownership.released = false; }]) {
        const copy = structuredClone(sample);
        mutate(copy);
        const rejected = read(copy);
        assert.equal(rejected.valid_deciding_evidence, false);
        assert.notEqual(rejected.valid_scoped_evidence, true);
      }
      assert.equal(read(sample, { ...scopeContext, expectedMacRoute: null }).valid_scoped_evidence, false);
    }
  } finally { assert(cleanupCanonicalTestResources([resourcesOwner])[0].completed); }
}
assert.deepEqual(
  inspectReceiptForDecision(finalizedTargetedReceipt, targetedContext),
  {
    valid_deciding_evidence: true,
    status: "valid",
    issues: [],
    content_fingerprint:
      finalizedTargetedReceipt.integrity.content_fingerprint,
    dimensions: { execution: "complete_pass", historical_integrity: "intact", evidence_validity: "valid_in_recorded_context", safety: "legacy_recorded_scope", current_merge_applicability: "matches_observed_context" },
  },
);
for (const mutate of [
  (value) => { value.required = false; },
  (value) => { value.acquired = false; },
  (value) => { value.released = false; },
  (value) => { value.ownership_id = null; },
  (value) => { value.failure_code = "checkout_owner_busy"; },
  (value) => { value.acquired_at = "2026-07-24T00:00:00.500Z"; },
  (value) => { value.released_at = "2026-07-24T00:00:00.500Z"; },
]) {
  const candidate = structuredClone(targetedReceipt);
  mutate(candidate.checkout_ownership);
  assert(inspectReceiptForDecision(finalizeReceipt(candidate), targetedContext).issues.includes("receipt_checkout_ownership_invalid"));
}
assert(inspectReceiptForDecision(finalizedTargetedReceipt, {
  ...targetedContext, currentCheckoutFingerprint: "e".repeat(64),
}).issues.includes("receipt_stale_checkout_identity"));
const targetedPhaseTamper = structuredClone(targetedReceipt);
targetedPhaseTamper.phases.reverse();
assert(
  inspectReceiptForDecision(
    finalizeReceipt(targetedPhaseTamper),
    targetedContext,
  ).issues.includes("receipt_targeted_phase_inventory_mismatch"),
);
const targetedOwnerTamper = structuredClone(targetedContext);
targetedOwnerTamper.expectedOwnerIds = ["different-owner"];
assert(
  inspectReceiptForDecision(
    finalizedTargetedReceipt,
    targetedOwnerTamper,
  ).issues.includes("receipt_stale_owners"),
);
for (const mutate of [
  (receipt) => {
    receipt.dependencies.policy =
      "owner_targeted_existing_trees_with_exact_lock_fingerprints";
  },
  (receipt) => {
    receipt.dependencies.installed_trees =
      "used_without_replacement_not_independent_dependency_attestation";
  },
  (receipt) => {
    receipt.phases[1].command = "npm test";
  },
  (receipt) => {
    receipt.phases[2].cwd_scope = "root";
  },
  (receipt) => {
    receipt.phases[3].cwd_scope = "root";
  },
]) {
  const candidate = structuredClone(targetedReceipt);
  mutate(candidate);
  assert(
    inspectReceiptForDecision(
      finalizeReceipt(candidate),
      targetedContext,
    ).issues.includes("receipt_targeted_dependency_provenance_invalid"),
  );
}
const targetedMissingPreparation = structuredClone(targetedReceipt);
targetedMissingPreparation.phases.splice(1, 1);
targetedMissingPreparation.evidence.planner_targeted_phase_ids =
  targetedMissingPreparation.phases.map((phase) => phase.id);
assert(
  inspectReceiptForDecision(
    finalizeReceipt(targetedMissingPreparation),
    {
      ...targetedContext,
      expectedTargetedPhaseIds:
        targetedMissingPreparation.evidence.planner_targeted_phase_ids,
      expectedPhaseIds:
        targetedMissingPreparation.evidence.planner_targeted_phase_ids,
    },
  ).issues.includes("receipt_targeted_dependency_provenance_invalid"),
);
const targetedFailedPreparation = structuredClone(targetedReceipt);
targetedFailedPreparation.phases[1].status = "failure";
targetedFailedPreparation.phases[1].exit_status = 1;
assert(
  inspectReceiptForDecision(
    finalizeReceipt(targetedFailedPreparation),
    targetedContext,
  ).issues.includes("phase_not_passing:dependencies-root"),
);
assert(
  inspectReceiptForDecision(finalizedTargetedReceipt, {
    ...targetedContext,
    currentLocks: { ...targetedContext.currentLocks, webPlanning: "7".repeat(64) },
  }).issues.includes("receipt_stale_lockfiles"),
);
const missingWebLock = structuredClone(targetedReceipt);
delete missingWebLock.dependencies.web_planning_lock_sha256;
assert(inspectReceiptForDecision(finalizeReceipt(missingWebLock), targetedContext).issues.includes("receipt_source_identity_invalid"));
assert(
  inspectReceiptForDecision(finalizedTargetedReceipt, {
    ...targetedContext,
    currentLocks: {
      ...targetedContext.currentLocks,
      root: "7".repeat(64),
    },
  }).issues.includes("receipt_stale_lockfiles"),
);
const targetedPreexistingGeneratedState = structuredClone(targetedReceipt);
const targetedUnobservedGeneratedState = structuredClone(targetedReceipt);
targetedUnobservedGeneratedState.cleanup.generated_next.present_before = null;
assert(
  inspectReceiptForDecision(
    finalizeReceipt(targetedUnobservedGeneratedState),
    targetedContext,
  ).issues.includes("receipt_generated_next_provenance_invalid"),
  "an unobserved/refused pre-execution baseline is not evidence of absence",
);
targetedPreexistingGeneratedState.cleanup.generated_next.present_before = true;
targetedPreexistingGeneratedState.cleanup.generated_next.removed_before_execution =
  false;
assert(
  inspectReceiptForDecision(
    finalizeReceipt(targetedPreexistingGeneratedState),
    targetedContext,
  ).issues.includes("receipt_generated_next_provenance_invalid"),
);
targetedPreexistingGeneratedState.cleanup.generated_next.removed_before_execution = true;
assert.equal(
  inspectReceiptForDecision(finalizeReceipt(targetedPreexistingGeneratedState), targetedContext).valid_deciding_evidence,
  true,
  "the authoritative present-and-removed baseline survives finalization and validation",
);
const targetedGeneratedStateSurvived = structuredClone(targetedReceipt);
targetedGeneratedStateSurvived.cleanup.generated_next.present_after_execution_cleanup =
  true;
assert(
  inspectReceiptForDecision(
    finalizeReceipt(targetedGeneratedStateSurvived),
    targetedContext,
  ).issues.includes("receipt_generated_next_provenance_invalid"),
);
const targetedGeneratedCleanupFailure = structuredClone(targetedReceipt);
targetedGeneratedCleanupFailure.cleanup.generated_next.present_after_execution_cleanup =
  true;
targetedGeneratedCleanupFailure.cleanup.completed = false;
const targetedGeneratedCleanupFailureResult = inspectReceiptForDecision(
  finalizeReceipt(targetedGeneratedCleanupFailure),
  targetedContext,
);
assert.equal(
  targetedGeneratedCleanupFailureResult.valid_deciding_evidence,
  false,
);
assert(
  targetedGeneratedCleanupFailureResult.issues.includes(
    "receipt_generated_next_provenance_invalid",
  ),
);
assert(
  targetedGeneratedCleanupFailureResult.issues.includes(
    "receipt_cleanup_incomplete",
  ),
);
const targetedRestoredServiceGeneratedState = structuredClone(targetedReceipt);
targetedRestoredServiceGeneratedState.cleanup.companion_service.before.status =
  "starting";
targetedRestoredServiceGeneratedState.cleanup.companion_service.after.status =
  "live";
targetedRestoredServiceGeneratedState.cleanup.generated_next.present_after =
  true;
assert.equal(
  inspectReceiptForDecision(
    finalizeReceipt(targetedRestoredServiceGeneratedState),
    targetedContext,
  ).valid_deciding_evidence,
  true,
);
const targetedUnownedFinalGeneratedState = structuredClone(targetedReceipt);
targetedUnownedFinalGeneratedState.cleanup.generated_next.present_after = true;
assert(
  inspectReceiptForDecision(
    finalizeReceipt(targetedUnownedFinalGeneratedState),
    targetedContext,
  ).issues.includes("receipt_generated_next_provenance_invalid"),
);

const browserReceipt = structuredClone(baseReceipt);
browserReceipt.phases = [
  {
    ...browserReceipt.phases[0],
    id: "e2e-golden",
    browser: true,
    base_sha: browserReceipt.repository.base_sha,
    head_sha: browserReceipt.repository.head_sha,
    cleanup: {
      ...browserReceipt.phases[0].cleanup,
      exit_observed: true,
      listener_residue_count: 0,
    },
  },
];
const browserContext = {
  ...validContext,
  expectedPhaseIds: ["e2e-golden"],
};
assert.equal(
  inspectReceiptForDecision(finalizeReceipt(browserReceipt), browserContext)
    .valid_deciding_evidence,
  true,
);
for (const mutate of [
  (phase) => {
    phase.base_sha = "9".repeat(40);
  },
  (phase) => {
    phase.head_sha = "9".repeat(40);
  },
  (phase) => {
    phase.cleanup.termination_reason = "exited_with_descendant_cleanup";
  },
  (phase) => {
    phase.cleanup.exit_observed = false;
  },
  (phase) => {
    phase.cleanup.streams_closed = false;
  },
  (phase) => {
    phase.cleanup.listener_residue_count = 1;
  },
]) {
  const candidate = structuredClone(browserReceipt);
  mutate(candidate.phases[0]);
  assert.equal(
    inspectReceiptForDecision(finalizeReceipt(candidate), browserContext).issues.includes(
      "phase_not_passing:e2e-golden",
    ),
    true,
  );
}

for (const [name, mutate, issue] of [
  [
    "stale-head",
    (receipt) => {
      receipt.repository.head_sha = "6".repeat(40);
    },
    "receipt_stale_head",
  ],
  [
    "dirty-current-tree",
    (_receipt, context) => {
      context.currentIdentity.worktree_dirty = true;
    },
    "receipt_current_worktree_dirty",
  ],
  [
    "stale-lock",
    (_receipt, context) => {
      context.currentLocks.root = "7".repeat(64);
    },
    "receipt_stale_lockfiles",
  ],
  [
    "stale-branch-state",
    (_receipt, context) => {
      context.currentIdentity.branch = null;
      context.currentIdentity.detached = true;
    },
    "receipt_stale_branch_state",
  ],
  [
    "stale-executor",
    (_receipt, context) => {
      context.currentExecutorFingerprint = "8".repeat(64);
    },
    "receipt_stale_executor",
  ],
  [
    "stale-plan",
    (_receipt, context) => {
      context.expectedSelectedPlan = "full-canonical";
    },
    "receipt_stale_plan",
  ],
  [
    "stale-environment",
    (_receipt, context) => {
      context.currentEnvironment.operating_system_version = "26.6";
    },
    "receipt_stale_environment",
  ],
  [
    "phase-skipped",
    (receipt) => {
      receipt.phases[0].status = "not_run";
      receipt.phases[0].exit_status = null;
    },
    "phase_not_passing:operating-policy-validator",
  ],
  [
    "phase-timeout",
    (receipt) => {
      receipt.phases[0].timed_out = true;
    },
    "phase_not_passing:operating-policy-validator",
  ],
  [
    "phase-failed",
    (receipt) => {
      receipt.phases[0].status = "failure";
      receipt.phases[0].exit_status = 1;
    },
    "phase_not_passing:operating-policy-validator",
  ],
  [
    "phase-cleanup-incomplete",
    (receipt) => {
      receipt.phases[0].cleanup.completed = false;
      receipt.phases[0].cleanup.remaining_owned_processes = 1;
    },
    "phase_not_passing:operating-policy-validator",
  ],
  [
    "final-cleanup-incomplete",
    (receipt) => {
      receipt.cleanup.completed = false;
      receipt.cleanup.remaining_owned_processes = 1;
    },
    "receipt_cleanup_incomplete",
  ],
  [
    "node-mismatch",
    (receipt) => {
      receipt.environment.node.actual_version = "25.9.0";
      receipt.environment.node.canonical_match = false;
    },
    "receipt_canonical_node_mismatch",
  ],
  [
    "non-deciding",
    (receipt) => {
      receipt.evidence.deciding = false;
      receipt.evidence.transferable = false;
    },
    "receipt_non_deciding",
  ],
  [
    "dirty-receipt",
    (receipt) => {
      receipt.repository.worktree_before = "dirty";
    },
    "receipt_dirty_worktree",
  ],
]) {
  const candidate = structuredClone(baseReceipt);
  const context = structuredClone(validContext);
  mutate(candidate, context);
  const result = inspectReceiptForDecision(finalizeReceipt(candidate), context);
  assert.equal(result.valid_deciding_evidence, false, name);
  assert.equal(result.issues.includes(issue), true, name);
}

const missingPhases = structuredClone(baseReceipt);
missingPhases.phases = [];
const missingPhaseResult = inspectReceiptForDecision(
  finalizeReceipt(missingPhases),
  validContext,
);
assert(missingPhaseResult.issues.includes("receipt_missing_phases"));
assert(
  missingPhaseResult.issues.includes("receipt_phase_inventory_mismatch"),
);

const quickDirty = structuredClone(baseReceipt);
quickDirty.evidence.mode = "quick";
quickDirty.evidence.selected_plan = "quick-feedback";
quickDirty.evidence.deciding = false;
quickDirty.evidence.transferable = false;
quickDirty.evidence.worktree_policy = "quick_dirty_feedback_only";
quickDirty.repository.worktree_before = "dirty";
quickDirty.repository.worktree_after = "dirty";
const quickResult = inspectReceiptForDecision(
  finalizeReceipt(quickDirty),
  null,
);
assert.equal(quickResult.valid_deciding_evidence, false);
assert(quickResult.issues.includes("receipt_non_deciding"));
assert(quickResult.issues.includes("receipt_dirty_worktree"));

for (const unsafe of [
  { private_path: "/Users/private/project/file" },
  { username: "private-user" },
  { hostname: "private-host" },
  { environment_dump: { PRIVATE_VALUE: "hidden" } },
  { credentials: "hidden" },
  { token: "hidden" },
  { raw_output: "command output" },
  { prompt: "hidden prompt" },
  { model_output: "hidden model text" },
  { database_content: "private row" },
  { credential_value: "sk-proj-1234567890abcdef" },
]) {
  assert.throws(() => assertPublicSafeReceipt(unsafe));
}

for (const requiredField of [
  "schema",
  "repository",
  "evidence",
  "environment",
  "dependencies",
  "executor",
  "phases",
  "run",
  "cleanup",
  "final",
  "integrity",
]) {
  assert.equal(requiredField in finalized, true, requiredField);
}
for (const requiredField of [
  "repository",
  "evidence",
  "environment",
  "dependencies",
  "executor",
  "phases",
  "run",
  "cleanup",
  "final",
]) {
  const incomplete = structuredClone(baseReceipt);
  delete incomplete[requiredField];
  const result = inspectReceiptForDecision(
    finalizeReceipt(incomplete),
    validContext,
  );
  assert.equal(result.valid_deciding_evidence, false, requiredField);
  assert(
    result.issues.includes(`receipt_missing_${requiredField}`),
    requiredField,
  );
}

const invalidNestedIdentity = structuredClone(baseReceipt);
delete invalidNestedIdentity.executor.source_fingerprint;
assert(
  inspectReceiptForDecision(
    finalizeReceipt(invalidNestedIdentity),
    validContext,
  ).issues.includes("receipt_source_identity_invalid"),
);


// A retired route is data, not a legacy admission capability. These small
// controls replace the removed issue-specific proof/replay fixture families.
const completedSourceKinds = ["browser_input_replacement", "observer_repair", "corrected_timeout", "condition_requalification", "guide_cancellation_correction"];
const completedSourceMarkers = ["browser_replacement", "browser_authority", "input_replacement_consumed", "browser_input_path", "browser_input_sha256", "observer_authority", "observer_repair_consumed", "timeout_authority", "corrected_timeout_consumed",
  "condition_authority", "condition_requalification_consumed", "guide_authority", "guide_correction_consumed"];
const retiredProofs = [
  ...["spent-acquisition-reviewed-workload-v1", "spent-terminal-git-successor-workload-v1", false, null].flatMap(reviewed_workload =>
    [undefined, "augnes.local-canonical-source-correction.v1", "augnes.local-canonical-source-correction.v2", "augnes.local-canonical-source-correction.v7"].map(schema =>
      ({ schema, kind: "reviewed_revision", commission: { reviewed_workload } }))),
  ...["augnes.local-canonical-browser-replacement.v1", "augnes.local-canonical-browser-authorization.v1"].map(contract =>
    ({ schema: "augnes.local-canonical-source-correction.v2", kind: "source_revision", contract })),
  ...[3, 4, 5, 6].flatMap(version => [undefined, "wrong", "source_revision", "reviewed_revision"].map(kind =>
    ({ schema: `augnes.local-canonical-source-correction.v${version}`, kind }))),
  ...completedSourceKinds.flatMap(kind => [undefined, "augnes.local-canonical-source-correction.v1", "augnes.local-canonical-source-correction.v7"].map(schema => ({ schema, kind }))),
  ...completedSourceMarkers.flatMap(key => [false, null, {}].map(value =>
    ({ schema: "augnes.local-canonical-source-correction.v7", kind: "reviewed_revision", [key]: value }))),
  { schema: "augnes.local-canonical-source-correction.v7", kind: "companion_readiness_timeout" },
  { schema: "augnes.local-canonical-closeout.v1", kind: "issue_1559_closeout" },
  { schema: "augnes.local-canonical-closeout-continuation.v1", kind: "issue_1559_scope_fixture_preparation_correction" },
  { schema: "augnes.local-canonical-source-correction.v2", kind: "issue_1559_closeout" },
  { schema: "augnes.local-canonical-source-correction.v2", kind: "source_revision", closeout_consumed: false },
  { schema: "augnes.local-canonical-source-correction.v2", kind: "source_revision", companion_timeout_consumed: false },
  { schema: "augnes.local-canonical-source-correction.v7", kind: "reviewed_revision", companion_timeout_authority: {} },
  { schema: "augnes.local-canonical-closeout.v1", kind: "reviewed_revision" },
  ...["augnes.local-canonical-operating-profile-succession.v1", "augnes.local-canonical-successor-budget-succession.v1"].flatMap(schema =>
    [undefined, "wrong", "reviewed_revision", "source_revision"].map(kind => ({ schema, kind }))),
  ...["operating_profile_efficiency", "settled_successor_budget"].flatMap(kind =>
    [undefined, "augnes.local-canonical-source-correction.v1", "augnes.local-canonical-source-correction.v7"].map(schema => ({ schema, kind }))),
  ...["profile_authority", "operating_profile_consumed", "budget_authority", "successor_budget_consumed"].flatMap(key =>
    [false, null, {}].map(value => ({ schema: "augnes.local-canonical-source-correction.v7", kind: "reviewed_revision", [key]: value }))),
];
for (const value of [null, undefined, {}, [], 0, "", { schema: "augnes.local-canonical-source-correction.v7", kind: "reviewed_revision" }])
  assert.equal(hasRetiredQualificationMarker(value), false);
for (const proof of retiredProofs) {
  assert(hasRetiredQualificationMarker(proof));
  assert.equal(supportsSourceCorrection(proof), false);
  assert(hasRetiredQualificationMarker({ source_correction: proof }));
  for (const receiptVersion of [3, 4, 5]) {
    const receipt = finalizeReceipt({ ...structuredClone(baseReceipt), receipt_version: receiptVersion, attempt: { source_correction: proof } });
    const original = JSON.stringify(receipt);
    const inspection = inspectReceiptForDecision(receipt, validContext);
    assert.equal(inspection.valid_deciding_evidence, false);
    assert(inspection.issues.includes("receipt_qualification_route_retired"));
    assert.equal(verifyReceiptIntegrity(receipt), true);
    assert.throws(() => createPrivateReviewExport(receipt), /review_export_retired_route_use_historical_revision/);
    assert.equal(JSON.stringify(receipt), original, "retirement preserves original bytes and outcome");
    assert.equal(inspectAttemptRecords({ anchorRoot: "/not-read", receipt }), false);
  }
}
// Version 5 is retired even without its old attempt/proof, and hidden
// binding markers cannot enter through a downgraded receipt/export schema.
for (const marker of [{ receipt_version: 5 },
  ...["browser_input", "browser_guard"].flatMap(key => [false, null].map(value => ({ [key]: value }))),
  { inputs: { binding: { browser_input: false } } }, { inputs: { resources: [{ browserBundle: null }] } },
  { inputs: { resources: [{ id: "browser-binding" }] } },
  { attempt: { recovery: { observer_authority: false } } },
  ...[{ contract: "augnes.local-canonical-browser-use.v3" }, { browser_input_fingerprint: null }].map(use =>
    ({ phases: baseReceipt.phases.map((phase, index) => index ? phase : { ...phase, browser_use: [use] }) }))]) {
  const receipt = finalizeReceipt({ ...structuredClone(baseReceipt), ...marker });
  const before = JSON.stringify(receipt);
  assert(inspectReceiptForDecision(receipt, validContext).issues.includes("receipt_qualification_route_retired"));
  assert.throws(() => createPrivateReviewExport(receipt), /review_export_retired_route_use_historical_revision/);
  assert.equal(inspectAttemptRecords({ anchorRoot: "/not-read", receipt }), false);
  assert.equal(JSON.stringify(receipt), before);
}
assert.equal(inspectReceiptForDecision(finalized, validContext).valid_deciding_evidence, true,
  "ordinary legacy evidence still uses its existing rules");
const ordinaryExport = createPrivateReviewExport(finalized);
assert.equal(inspectPrivateReviewExport(ordinaryExport).structurally_valid, true);
const markedExport = structuredClone(ordinaryExport);
markedExport.attempt = { source_correction: retiredProofs[0] };
delete markedExport.export_fingerprint;
markedExport.export_fingerprint = digest(canonicalSerialize(markedExport));
assert.equal(inspectPrivateReviewExport(markedExport).structurally_valid, false,
  "rehashed retired export cannot pass a generic structural fallback");

const retirementResource = createCanonicalTestResourceRoot("ag-resource-test-");
const retirementRoot = retirementResource.root;
let retirementOwner;
try {
  retirementOwner = acquireCheckoutVerificationOwnership({ repositoryRoot: retirementRoot });
  const artifact = path.join(retirementRoot, ".augnes-local-verification");
  const file = path.join(artifact, "retired-proof.json");
  for (const proof of retiredProofs) {
    writeFileSync(file, JSON.stringify(proof), { mode: 0o600 });
    const original = readFileSync(file);
    assert.throws(() => readSourceCorrectionProof(file, retirementRoot), error => error.code === "qualification_route_retired");
    assert.throws(() => beginAttempt({ anchorRoot: retirementRoot, repositoryRoot: retirementRoot,
      checkoutOwner: retirementOwner, branch: "synthetic-retired", head: "a".repeat(40), tree: "b".repeat(40),
      runId: "synthetic-retired", contractFingerprint: "c".repeat(64), sourceCorrection: proof,
    }), error => error.code === "qualification_route_retired");
    assert.deepEqual(readFileSync(file), original);
    assert(!existsSync(path.join(artifact, "families")), "refusal cannot create or reserve a family");
  }
  for (const key of ["browserReplacement", "browserAuthorization", "browserLive", "observerAuthorization", "timeoutAuthorization", "conditionAuthorization", "guideAuthorization"]) for (const value of [false, null]) {
    assert.throws(() => beginAttempt({ anchorRoot: retirementRoot, repositoryRoot: retirementRoot,
      checkoutOwner: retirementOwner, branch: "synthetic-retired", head: "a".repeat(40), tree: "b".repeat(40),
      runId: "synthetic-retired", contractFingerprint: "c".repeat(64), [key]: value,
    }), { code: "qualification_route_retired" });
    assert(!existsSync(path.join(artifact, "families")), "retired options cannot create a family");
  }
  const branch = "synthetic-retired", family = digest([ATTEMPT_CONTRACT, "hynk-studio/augnes", branch]);
  const familyRoot = path.join(artifact, "families", family);
  mkdirSync(familyRoot, { recursive: true, mode: 0o700 });
  const attemptFile = path.join(familyRoot, "attempt-1.json"), edgeFile = path.join(familyRoot, "correction-successor.json");
  const plain = { contract: ATTEMPT_CONTRACT, branch, family_id: family, number: 1, attempt_id: "synthetic-original", source_correction: null };
  for (const marker of [...retiredProofs.map(source_correction => ({ source_correction })),
    ...["closeout_consumed", "companion_timeout_consumed", "profile_authority", "operating_profile_consumed", "budget_authority", "successor_budget_consumed", ...completedSourceMarkers].map(key => ({ [key]: false }))]) {
    writeFileSync(attemptFile, JSON.stringify({ ...plain, ...marker }), { mode: 0o600 });
    const original = readFileSync(attemptFile);
    assert.throws(() => reconstructAttemptTip({ anchorRoot: retirementRoot, branch }), error => error.code === "qualification_route_retired");
    assert.deepEqual(readFileSync(attemptFile), original);
    assert.deepEqual(readdirSync(familyRoot), ["attempt-1.json"]);
  }
  writeFileSync(attemptFile, JSON.stringify(plain), { mode: 0o600 });
  writeFileSync(path.join(familyRoot, "completion-1.json"), "{}", { mode: 0o600 });
  for (const kind of ["issue_1559_closeout", "companion_readiness_timeout", "operating_profile_efficiency", "settled_successor_budget", ...completedSourceKinds]) {
    writeFileSync(edgeFile, JSON.stringify({ kind }), { mode: 0o600 });
    const original = readFileSync(edgeFile);
    assert.throws(() => reconstructAttemptTip({ anchorRoot: retirementRoot, branch }), error => error.code === "qualification_route_retired");
    assert.deepEqual(readFileSync(edgeFile), original, "consumed historical edges are never reset");
  }
  const retiredEdge = readFileSync(edgeFile), retiredAttempt = readFileSync(attemptFile);
  const ordinaryBranch = "unrelated-live-branch";
  const ordinary = beginAttempt({ anchorRoot: retirementRoot, repositoryRoot: retirementRoot, checkoutOwner: retirementOwner,
    branch: ordinaryBranch, head: "a".repeat(40), tree: "b".repeat(40), runId: "unrelated-live", contractFingerprint: "c".repeat(64) });
  finishAttempt(ordinary, { receiptFingerprint: "d".repeat(64), disposition: "completed_success", cleanupComplete: true });
  assert.equal(reconstructAttemptTip({ anchorRoot: retirementRoot, branch: ordinaryBranch }).attempt_id, ordinary.attempt_id);
  assert.deepEqual(readFileSync(edgeFile), retiredEdge);
  assert.deepEqual(readFileSync(attemptFile), retiredAttempt);
  assert.throws(() => reconstructAttemptTip({ anchorRoot: retirementRoot, branch }), /qualification_route_retired/);

  // Removing retired markers or renaming a kind is not an evidence/authority
  // validator. reviewed_revision goes to its complete owner, never legacy.
  for (const proof of [
    { schema: "augnes.local-canonical-source-correction.v7", kind: "reviewed_revision" },
    { schema: "augnes.local-canonical-source-correction.v7", kind: "unknown" },
    { schema: "augnes.local-canonical-source-correction.v7" },
    { schema: "augnes.local-canonical-source-correction.v2", kind: "reviewed_revision" },
  ]) {
    assert.equal(hasRetiredQualificationMarker(proof), false);
    writeFileSync(file, JSON.stringify(proof), { mode: 0o600 });
    assert.throws(() => readSourceCorrectionProof(file, retirementRoot));
    const legacy = finalizeReceipt({ ...structuredClone(baseReceipt), attempt: { source_correction: proof } });
    assert(inspectReceiptForDecision(legacy, validContext).issues.includes("receipt_source_correction_invalid"));
    assert.throws(() => createPrivateReviewExport(legacy));
    const malformedExport = structuredClone(ordinaryExport);
    malformedExport.attempt = { source_correction: proof };
    delete malformedExport.export_fingerprint;
    malformedExport.export_fingerprint = digest(canonicalSerialize(malformedExport));
    assert.equal(inspectPrivateReviewExport(malformedExport).structurally_valid, false);
    if (!supportsSourceCorrection(proof)) {
      const proposal = { ...proof, branch: ordinaryBranch, head: "e".repeat(40), tree: "f".repeat(40),
        prior_family_id: ordinary.family_id, prior_number: 1, prior_attempt_id: ordinary.attempt_id,
        prior_receipt_fingerprint: "d".repeat(64) };
      writeFileSync(file, JSON.stringify(proposal), { mode: 0o600 });
      assert.throws(() => beginAttempt({ anchorRoot: retirementRoot, repositoryRoot: retirementRoot, checkoutOwner: retirementOwner,
        branch: ordinaryBranch, head: proposal.head, tree: proposal.tree, runId: "disguised", contractFingerprint: "c".repeat(64),
        sourceCorrection: { ...proposal, local_relative_path: ".augnes-local-verification/retired-proof.json" } }),
      /source_correction_proof_invalid|candidate_review_missing/);
      assert(!existsSync(path.join(artifact, "families", ordinary.family_id, "correction-successor.json")));
    }
    assert.deepEqual(readFileSync(edgeFile), retiredEdge);
  }
} finally {
  if (retirementOwner) releaseCheckoutVerificationOwnership(retirementOwner, retirementRoot);
  assert(cleanupCanonicalTestResources([retirementResource])[0].completed);
  assert(!existsSync(retirementRoot));
}

console.log(
  JSON.stringify(
    {
      test: "local-canonical-receipt",
      status: "pass",
      deterministic_canonical_serialization: true,
      content_integrity_verified: true,
      integration_base_provenance_bound_and_reobserved: true,
      historical_receipts_not_upgraded: true,
      retired_qualification_routes_refused_without_mutation: true,
      checkout_ownership_and_phase_lifetime_validated: true,
      required_fields_verified: true,
      private_material_excluded: true,
      stale_head_lock_executor_and_plan_refused: true,
      operating_policy_plan_deciding_and_validated: true,
      owner_targeted_plan_deciding_and_validated: true,
      owner_targeted_inventory_and_owner_drift_refused: true,
      owner_targeted_stale_tampered_and_unattested_dependencies_refused: true,
      owner_targeted_stale_and_residual_generated_next_refused: true,
      owner_targeted_generated_next_cleanup_failure_refused: true,
      restored_service_generated_next_separate_from_execution_provenance: true,
      incomplete_failed_timed_out_and_cleanup_incomplete_refused: true,
      documentation_feedback_cannot_be_deciding: true,
      quick_dirty_explicitly_non_deciding: true,
      canonical_node_mismatch_refused: true,
      scoped_mac_receipt_preserves_other_obligations: true,
    },
    null,
    2,
  ),
);
