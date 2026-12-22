import { hasInterruptionMarker, validInterruptionAttempt } from "./local-canonical-interruption-ledger.mjs";
import { isInterruptedSuccessor } from "./local-canonical-interruption-authority.mjs";
import { isMaintenance, hasMaintenanceMarker, validMaintenanceAttempt } from "./local-canonical-maintenance.mjs";
import { isProspectiveRequalification, hasProspectiveRequalificationMarker } from "./local-canonical-prospective-requalification.mjs";
import { hasSerialAccounting } from "./local-canonical-serial-aggregate.mjs";
import { validProjectExperienceAccounting } from "./project-experience-serial-budget.mjs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { CANONICAL_REPOSITORY_ID } from "./canonical-repository-identity.mjs";
import { INTEGRATION_BASE_CONTRACT, LEGACY_INTEGRATION_BASE_CONTRACT, validAdmittedIntegrationBase } from "./local-canonical-integration-base.mjs";
import { requiresCheckoutVerificationOwnership } from "./local-canonical-checkout-ownership.mjs";
import { RECIPIENT_BROWSER, RECIPIENT_CHECK_IDS, RECIPIENT_CHECKS, targetedDependencies, hasResolvedReview, selectionDigest } from "./canonical-verification-selection.mjs";
import { CODEX_REUSE_OWNER_IDS, CODEX_REUSE_PHASE_IDS } from "./codex-reuse-verification-ownership.mjs";
import { VERIFICATION_CONTEXT_CONTRACT } from "./local-canonical-verification-context.mjs";
import { VERIFICATION_CAPACITY_CONTRACT, verificationCapacityLimit } from "./local-canonical-capacity.mjs";
import { HISTORICAL_INPUT_CONTRACT } from "./local-canonical-historical-inputs.mjs";
import { supportedInputContract, digest, deriveOperationalDisposition, nonFaultInputChange, classifyInputChange, effectiveInputObservation, inputEventIdentity, validObservationDiagnostic, validInputFailureDiagnostics, validCanonicalRuntimeInputs, preparedDependencyIdentity, comparePreparedDependencyInputs } from "./local-canonical-inputs.mjs";
import { ATTEMPT_CONTRACT, REVIEWED_REVISION_SCHEMA, REVIEWED_REVISION_PHASES, isReviewedRevision, validReviewedRevisionAttempt, hasRetiredQualificationMarker, supportsSourceCorrection, isReviewedIntegration, hasReviewedIntegrationMarker, validReviewedIntegrationAttempt } from "./local-canonical-attempts.mjs";
import { isBrowserRevision, browserBindingMatches } from "./local-canonical-browser-revision.mjs";
import { validBrowserUse, validPhaseBrowserUse } from "./local-canonical-browser-identity.mjs";
import { isMaterialSourceRevision } from "./local-canonical-git-observation.mjs";

export const LOCAL_CANONICAL_RECEIPT_SCHEMA =
  "augnes.local-canonical-receipt.v1";
export const LOCAL_CANONICAL_RECEIPT_VERSION = 4;
export const LOCAL_CANONICAL_EXECUTOR_VERSION = 4;
export const MAX_RECEIPT_BYTES = 512 * 1024;

const SHA_PATTERN = /^[0-9a-f]{40}$/u;
const SHA256_PATTERN = /^[0-9a-f]{64}$/u;
const OWNER_TARGETED_DEPENDENCY_PHASES = Object.freeze([
  {
    id: "dependencies-root",
    command: "npm ci --no-audit --no-fund",
    cwd_scope: "root",
  },
  {
    id: "dependencies-nested",
    command: "npm ci --no-audit --no-fund",
    cwd_scope: "nested-app",
  },
  {
    id: "dependencies-web-planning",
    command: "npm ci --no-audit --no-fund",
    cwd_scope: "web-planning-app",
  },
]);
const PRIVATE_PATH_PATTERNS = Object.freeze([
  /\/Users\/[^/]+\//u,
  /\/home\/(?!user\/|username\/|example\/)[^/]+\//u,
  /[A-Za-z]:\\Users\\[^\\]+\\/u,
  /file:\/\/\/(?:Users|home)\//u,
]);
const SECRET_PATTERNS = Object.freeze([
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{8,}\b/u,
  /\bgh[pousr]_[A-Za-z0-9_]{8,}\b/u,
  /\bgithub_pat_[A-Za-z0-9_]{8,}\b/u,
  /\bBearer\s+[A-Za-z0-9._~+/-]{8,}/iu,
]);
const FORBIDDEN_FIELD_NAMES = new Set([
  "credentials",
  "database_content",
  "database_contents",
  "environment_dump",
  "env",
  "hostname",
  "model_output",
  "prompt",
  "raw_command_output",
  "raw_output",
  "secret",
  "secrets",
  "stderr",
  "stdout",
  "token",
  "tokens",
  "username",
]);

export function canonicalSerialize(value) {
  return JSON.stringify(sortCanonicalValue(value));
}

export function fingerprintCanonicalValue(value) {
  return createHash("sha256").update(canonicalSerialize(value)).digest("hex");
}

export function finalizeReceipt(receipt) {
  const withoutIntegrity = structuredClone(receipt);
  delete withoutIntegrity.integrity;
  assertPublicSafeReceipt(withoutIntegrity);
  const fingerprint = fingerprintCanonicalValue(withoutIntegrity);
  const finalized = {
    ...withoutIntegrity,
    integrity: {
      algorithm: "sha256",
      canonicalization: "json-sorted-keys-v1",
      content_fingerprint: fingerprint,
      trust_boundary:
        "content integrity and local provenance only; no independent attestation",
    },
  };
  assertPublicSafeReceipt(finalized);
  return finalized;
}

export function verifyReceiptIntegrity(receipt) {
  if (
    receipt?.integrity?.algorithm !== "sha256" ||
    receipt?.integrity?.canonicalization !== "json-sorted-keys-v1" ||
    !/^[0-9a-f]{64}$/u.test(
      receipt?.integrity?.content_fingerprint ?? "",
    )
  ) {
    return false;
  }
  const withoutIntegrity = structuredClone(receipt);
  const expected = withoutIntegrity.integrity.content_fingerprint;
  delete withoutIntegrity.integrity;
  return fingerprintCanonicalValue(withoutIntegrity) === expected;
}

export function assertPublicSafeReceipt(receipt) {
  assertSafeFieldNames(receipt);
  const serialized = canonicalSerialize(receipt);
  if (Buffer.byteLength(serialized, "utf8") > MAX_RECEIPT_BYTES) {
    throw receiptError(
      "receipt_exceeds_size_bound",
      "local canonical receipt exceeds its public-safe size bound",
    );
  }
  for (const pattern of [...PRIVATE_PATH_PATTERNS, ...SECRET_PATTERNS]) {
    if (pattern.test(serialized)) {
      throw receiptError(
        "receipt_contains_private_material",
        "local canonical receipt contains forbidden private material",
      );
    }
  }
}

export function inspectReceiptForDecision(receipt, options = {}) {
  const {
    currentInputStateValid = null,
    currentAttemptRecordsValid = null,
    historicalMaterialIntegrationPrefix = false,
    historicalProspectiveIntegrationPrefix = false,
    integrationCurrentIssues = ["receipt_integration_current_authorization_unverified"],
    maintenanceCurrentIssues = ["receipt_maintenance_current_authorization_unverified"],
    improvementCurrentIssue = "receipt_improvement_current_authorization_unverified",
    interruptionConflict = null,
    currentIdentity = null,
    currentLocks = null,
    currentExecutorFingerprint = null,
    expectedSelectedPlan = null,
    currentEnvironment = null,
    expectedPhaseIds = null,
    expectedSelection = null,
    expectedDefinitions = null,
    expectedMacRoute = null,
    expectedBrowserPhaseIds = null,
    expectedOwnerIds = null,
    expectedTargetedPhaseIds = null,
    currentIntegrationBase = null,
    currentCheckoutFingerprint = null,
    currentVerificationContext = null,
    expectedRunId = null,
  } = options ?? {};
  const issues = [];
  if (hasInterruptionMarker(receipt?.attempt)) {
    const attempt = receipt.attempt;
    if (!validInterruptionAttempt(attempt) || receipt.receipt_version !== 4 ||
        !["changed", "full"].includes(receipt.evidence?.mode) || receipt.verification_context?.kind !== "isolated-worktree" ||
        receipt.repository?.detached !== true || receipt.repository.branch !== null ||
        receipt.repository.base_sha !== attempt.source_correction.base ||
        !Array.isArray(receipt.phases) || digest(receipt.phases.map(phase => phase?.id)) !== digest(attempt.source_correction.phase_ids))
      issues.push("receipt_interruption_successor_invalid");
  }
  if(isReviewedIntegration(receipt?.attempt?.source_correction))issues.push(...integrationCurrentIssues);
  if(hasReviewedIntegrationMarker(receipt)&&!validReviewedIntegrationAttempt(receipt?.attempt))issues.push("receipt_integration_invalid");
  if(isMaintenance(receipt?.attempt?.source_correction))issues.push(...maintenanceCurrentIssues);
  if(hasMaintenanceMarker(receipt)&&!validMaintenanceAttempt(receipt?.attempt))issues.push("receipt_maintenance_invalid");
  if (isImprovement(receipt?.attempt?.source_correction) && improvementCurrentIssue) issues.push(improvementCurrentIssue);
  if (interruptionConflict === "receipt_interruption_conflicting_product_failure") issues.push(interruptionConflict);
  if (hasImprovementMarker(receipt) && !validImprovementAttempt(receipt?.attempt)) issues.push("receipt_improvement_invalid");
  if (hasRetiredQualificationMarker(receipt)) issues.push("receipt_qualification_route_retired");
  if (hasProspectiveRequalificationMarker(receipt) && (!isProspectiveRequalification(receipt?.attempt?.source_correction) ||
      !validReviewedRevisionAttempt(receipt?.attempt))) issues.push("receipt_prospective_requalification_invalid");
  if (receipt?.attempt?.source_correction && (!supportsSourceCorrection(receipt.attempt.source_correction) || receipt.receipt_version !== 4))
    issues.push("receipt_source_correction_invalid");
  try {
    assertPublicSafeReceipt(receipt);
  } catch (error) {
    issues.push(error?.code ?? "receipt_public_safety_failed");
  }
  if (receipt?.schema !== LOCAL_CANONICAL_RECEIPT_SCHEMA) {
    issues.push("receipt_schema_mismatch");
  }
  if (![3, 4].includes(receipt?.receipt_version)) {
    issues.push("receipt_version_mismatch");
  }
  if (!verifyReceiptIntegrity(receipt)) {
    issues.push("receipt_integrity_mismatch");
  }
  for (const field of [
    "repository",
    "integration_base",
    "checkout_ownership",
    "verification_context",
    "capacity_ownership",
    "evidence",
    "environment",
    "dependencies",
    "executor",
    "phases",
    "run",
    "cleanup",
    "final",
  ]) {
    if (!(field in (receipt ?? {}))) issues.push(`receipt_missing_${field}`);
  }
  if (
    !SHA_PATTERN.test(receipt?.repository?.base_sha ?? "") ||
    !SHA_PATTERN.test(receipt?.repository?.head_sha ?? "") ||
    typeof receipt?.repository?.repository_id !== "string" ||
    typeof receipt?.repository?.origin !== "string" ||
    typeof receipt?.repository?.detached !== "boolean" ||
    !(
      receipt?.repository?.branch === null ||
      typeof receipt?.repository?.branch === "string"
    )
  ) {
    issues.push("receipt_git_identity_invalid");
  }
  if (
    !SHA256_PATTERN.test(
      receipt?.dependencies?.root_lock_sha256 ?? "",
    ) ||
    !SHA256_PATTERN.test(
      receipt?.dependencies?.nested_lock_sha256 ?? "",
    ) ||
    !SHA256_PATTERN.test(
      receipt?.dependencies?.web_planning_lock_sha256 ?? "",
    ) ||
    !SHA256_PATTERN.test(
      receipt?.executor?.source_fingerprint ?? "",
    )
  ) {
    issues.push("receipt_source_identity_invalid");
  }
  if (
    !/^[0-9a-f]{32}$/u.test(
      receipt?.environment?.machine_fingerprint ?? "",
    )
  ) {
    issues.push("receipt_machine_identity_invalid");
  }
  const mode = receipt?.evidence?.mode;
  const selectedPlan = receipt?.evidence?.selected_plan;
  const evidence = receipt?.evidence ?? {};
  const scoped = evidence.mac_scope_only === true;
  const expectedScope = expectedMacRoute?.status === "use_focused_mac_evidence";
  if (expectedMacRoute || Object.hasOwn(evidence, "mac_requirement") || Object.hasOwn(evidence, "mac_scope_only") ||
      receipt?.inputs?.binding?.mac_requirement_sha256 !== undefined) {
    const requirement = expectedMacRoute?.mac_requirement;
    if (!requirement || (expectedMacRoute.status && !expectedScope) || scoped !== expectedScope ||
        Object.hasOwn(evidence, "mac_scope_only") !== expectedScope ||
        receipt?.receipt_version !== 4 || !["changed", "full"].includes(mode) ||
        receipt?.environment?.operating_system !== "macOS" || receipt.environment.architecture !== "arm64" ||
        digest(evidence.mac_requirement ?? null) !== digest(requirement) ||
        receipt.inputs?.binding?.mac_requirement_sha256 !== digest(requirement)) {
      issues.push("receipt_mac_dependency_invalid");
    }
  }
  const context = receipt?.verification_context;
  const isolated = context?.kind === "isolated-worktree";
  if (context?.contract !== VERIFICATION_CONTEXT_CONTRACT ||
      !["canonical", "isolated-worktree"].includes(context?.kind) ||
      context?.repository_id !== CANONICAL_REPOSITORY_ID ||
      context?.admission !== (isolated ? "registered_worktree_of_authorized_mac" : "fixed_canonical_root") ||
      ![context?.anchor_fingerprint, context?.checkout_fingerprint, context?.git_common_fingerprint].every(value => SHA256_PATTERN.test(value ?? "")) ||
      (isolated && (context.checkout_fingerprint === context.anchor_fingerprint || receipt?.environment?.operating_system !== "macOS"))) {
    issues.push("receipt_verification_context_invalid");
  }
  if (!currentVerificationContext || canonicalSerialize(context) !== canonicalSerialize(currentVerificationContext))
    issues.push("receipt_stale_verification_context");
  if (!/^[0-9a-f]{32}$/u.test(receipt?.run?.invocation_id ?? "") ||
      !Array.isArray(receipt?.phases) || receipt.phases.some(phase => phase?.invocation_id !== receipt.run.invocation_id))
    issues.push("receipt_invocation_identity_invalid");
  if (typeof receipt?.run?.id !== "string" || !/^[A-Za-z0-9_-]{1,160}$/u.test(receipt.run.id) ||
      (expectedRunId !== null && expectedRunId !== receipt.run.id)) issues.push("receipt_run_identity_invalid");
  if (selectedPlan === "documentation-only") issues.push("documentation_feedback_not_deciding");
  if (mode === "changed" || mode === "full") {
    const declaredBase = receipt?.integration_base?.contract === INTEGRATION_BASE_CONTRACT;
    if ((declaredBase && receipt?.receipt_version !== 4) ||
        !validAdmittedIntegrationBase(receipt?.integration_base, receipt?.repository) ||
        Date.parse(receipt.integration_base?.checked_at) < Date.parse(receipt?.run?.started_at) ||
        (receipt.integration_base?.observation && Date.parse(receipt.integration_base.observation.observed_at) < Date.parse(receipt?.run?.started_at)) ||
        Date.parse(receipt.integration_base?.checked_at) > Date.parse(receipt?.run?.finished_at)) {
      issues.push("receipt_integration_base_provenance_invalid");
    }
    if (declaredBase) {
      if (currentIntegrationBase?.contract !== INTEGRATION_BASE_CONTRACT ||
          !validAdmittedIntegrationBase(currentIntegrationBase, receipt?.repository) ||
          Date.parse(currentIntegrationBase?.checked_at) < Date.parse(receipt?.run?.finished_at) ||
          (currentIntegrationBase?.observation && Date.parse(currentIntegrationBase.observation.observed_at) < Date.parse(receipt?.run?.finished_at)))
        issues.push("receipt_current_integration_base_invalid");
    } else if (!currentIntegrationBase?.observation) {
      issues.push("receipt_current_integration_base_unavailable");
    } else if (currentIntegrationBase.observation.sha !== receipt?.repository?.base_sha) {
      issues.push("receipt_stale_integration_base");
    } else if (currentIntegrationBase.contract !== receipt?.integration_base?.contract ||
        !validAdmittedIntegrationBase(currentIntegrationBase, receipt?.repository) ||
        Date.parse(currentIntegrationBase.observation.observed_at) < Date.parse(receipt?.run?.finished_at) ||
        Date.parse(currentIntegrationBase.checked_at) < Date.parse(receipt?.run?.finished_at)) {
      issues.push("receipt_current_integration_base_invalid");
    }
    if (Array.isArray(receipt?.phases) && receipt.phases.some((phase) =>
      Date.parse(phase?.started_at) < Date.parse(receipt?.integration_base?.checked_at))) {
      issues.push("receipt_phases_precede_base_admission");
    }
  }
  const ownership = receipt?.checkout_ownership;
  const ownershipRequired = requiresCheckoutVerificationOwnership(selectedPlan) || isolated || ([4, 5].includes(receipt?.receipt_version) && mode !== "quick" && receipt?.phases?.length > 0);
  if (ownership?.required !== ownershipRequired || (ownershipRequired && (
    ownership?.acquired !== true || ownership?.released !== true || ownership?.failure_code !== null ||
    !SHA256_PATTERN.test(ownership?.checkout_fingerprint ?? "") ||
    !/^[0-9a-f]{32}$/u.test(ownership?.ownership_id ?? "") ||
    !isIsoTimestamp(ownership?.acquired_at) || !isIsoTimestamp(ownership?.released_at) ||
    Date.parse(ownership.acquired_at) < Date.parse(receipt?.run?.started_at) ||
    Date.parse(ownership.released_at) < Date.parse(ownership.acquired_at) ||
    Date.parse(ownership.released_at) > Date.parse(receipt?.run?.finished_at) ||
    (Array.isArray(receipt?.phases) && receipt.phases.some((phase) =>
      Date.parse(phase?.started_at) < Date.parse(ownership.acquired_at) ||
      Date.parse(phase?.finished_at) > Date.parse(ownership.released_at)))
  ))) {
    issues.push("receipt_checkout_ownership_invalid");
  }
  if (ownershipRequired && ownership?.checkout_fingerprint !== currentCheckoutFingerprint) {
    issues.push("receipt_stale_checkout_identity");
  }
  const capacity = receipt?.capacity_ownership;
  const capacityRequired = receipt?.environment?.operating_system === "macOS" && ["full-canonical", "owner-targeted"].includes(selectedPlan);
  if (capacity?.required !== capacityRequired || (capacityRequired && (
    capacity?.contract !== VERIFICATION_CAPACITY_CONTRACT || capacity?.acquired !== true || capacity?.released !== true ||
    capacity?.failure_code !== null || ![1, 2].includes(capacity?.limit) ||
    capacity.limit !== verificationCapacityLimit(receipt?.environment?.resources ?? {}) ||
    !Number.isSafeInteger(capacity?.slot) || capacity.slot < 1 || capacity.slot > capacity.limit ||
    capacity?.invocation_id !== receipt?.run?.invocation_id ||
    !SHA256_PATTERN.test(capacity?.checkout_fingerprint ?? "") || !/^[0-9a-f]{32}$/u.test(capacity?.ownership_id ?? "") ||
    !isIsoTimestamp(capacity?.acquired_at) || !isIsoTimestamp(capacity?.released_at) ||
    Date.parse(capacity.acquired_at) < Date.parse(receipt?.run?.started_at) ||
    Date.parse(capacity.released_at) > Date.parse(receipt?.run?.finished_at) ||
    Date.parse(capacity.released_at) < Date.parse(capacity.acquired_at) ||
    (Array.isArray(receipt?.phases) && receipt.phases.some(phase =>
      Date.parse(phase?.started_at) < Date.parse(capacity.acquired_at) || Date.parse(phase?.finished_at) > Date.parse(capacity.released_at)))
  ))) issues.push("receipt_capacity_ownership_invalid");
  const isolatedResources = receipt?.cleanup?.isolated_resources;
  if (isolatedResources?.required !== isolated || (isolated && (
    isolatedResources?.prepared !== true || isolatedResources?.completed !== true ||
    isolatedResources?.failure_count !== 0 || !Array.isArray(isolatedResources?.failures) || isolatedResources.failures.length !== 0 ||
    isolatedResources?.invocation_id !== receipt?.run?.invocation_id ||
    !SHA256_PATTERN.test(isolatedResources?.fingerprint ?? "") ||
    isolatedResources?.policy !== "private_outer_home_temp_cache_database_runtime"
  ))) issues.push("receipt_isolated_resource_provenance_invalid");
  const historical = receipt?.historical_inputs;
  const historicalRequired = isolated && Array.isArray(receipt?.phases) && receipt.phases.some(phase => phase?.id === "authority");
  if (historical?.required !== historicalRequired || (historicalRequired && (historical?.prepared !== true ||
    historical?.contract !== HISTORICAL_INPUT_CONTRACT || historical?.invocation_id !== receipt?.run?.invocation_id ||
    historical?.anchor_fingerprint !== receipt?.verification_context?.anchor_fingerprint ||
    !SHA256_PATTERN.test(historical?.source_fingerprint ?? "") || !SHA256_PATTERN.test(historical?.content_fingerprint ?? "") ||
    !Number.isSafeInteger(historical?.file_count) || historical.file_count < 1 ||
    !Number.isSafeInteger(historical?.byte_count) || historical.byte_count < 1 ||
    historical?.unchanged !== true || historical?.completed !== true ||
    !Array.isArray(historical?.failures) || historical.failures.length !== 0)))
    issues.push("receipt_historical_input_provenance_invalid");
  const service = receipt?.cleanup?.companion_service;
  if (isolated && ["before", "after"].some(side => {
    const state = service?.[side], observation = service?.observations?.[side];
    return state?.preservation_valid !== true || !SHA256_PATTERN.test(state?.preservation_binding ?? "") ||
      !["augnes.companion-preservation-observation.v1", "augnes.companion-preservation-observation.v2"].includes(observation?.contract) ||
      (observation?.contract === "augnes.companion-preservation-observation.v2" &&
        (!SHA256_PATTERN.test(observation.repository_binding_before ?? "") || observation.repository_binding_before !== observation.repository_binding_after ||
          observation.repository_observation_before !== "observed" || observation.repository_observation_after !== "observed")) ||
      observation?.samples !== 1 || observation?.coherent !== true || observation?.live_identity_valid !== true ||
      observation?.before_binding !== state.preservation_binding || observation?.after_binding !== state.preservation_binding ||
      !Number.isFinite(Date.parse(observation?.started_at)) || !Number.isFinite(Date.parse(observation?.finished_at)) ||
      Date.parse(observation.finished_at) < Date.parse(observation.started_at);
  })) issues.push("receipt_companion_observation_invalid");
  if (service?.scope !== (isolated ? "accepted_checkout_read_only" : "installed_checkout_lifecycle") ||
      (isolated && (service.maintenance_acquired !== false || service.before == null ||
        canonicalSerialize(service.before) !== canonicalSerialize(service.after))))
    issues.push("receipt_companion_scope_invalid");
  if (
    !["quick", "changed", "full"].includes(mode) ||
    (mode === "quick" && selectedPlan !== "quick-feedback") ||
    (mode === "changed" &&
      ![
        "documentation-only",
        "operating-policy-only",
        "owner-targeted",
        "full-canonical",
      ].includes(selectedPlan)) ||
    (mode === "full" && selectedPlan !== "full-canonical")
  ) {
    issues.push("receipt_mode_or_plan_invalid");
  }
  const plannerOwnerIds = receipt?.evidence?.planner_owner_ids;
  const plannerTargetedPhaseIds =
    receipt?.evidence?.planner_targeted_phase_ids;
  if (
    !Array.isArray(plannerOwnerIds) ||
    (mode !== "quick" && plannerOwnerIds.length === 0) ||
    new Set(plannerOwnerIds).size !== plannerOwnerIds.length ||
    plannerOwnerIds.some(
      (ownerId) =>
        typeof ownerId !== "string" ||
        !/^[a-z0-9][a-z0-9-]{0,79}$/u.test(ownerId),
    ) ||
    !Array.isArray(plannerTargetedPhaseIds) ||
    new Set(plannerTargetedPhaseIds).size !== plannerTargetedPhaseIds.length
  ) {
    issues.push("receipt_planner_ownership_invalid");
  }
  if (
    (mode === "quick" &&
      receipt?.evidence?.planner_event !== "local_quick") ||
    ((mode === "changed" || mode === "full") &&
      receipt?.evidence?.planner_event !== "pull_request")
  ) {
    issues.push("receipt_planner_event_invalid");
  }
  if (
    !isIsoTimestamp(receipt?.run?.started_at) ||
    !isIsoTimestamp(receipt?.run?.finished_at) ||
    !Number.isFinite(receipt?.run?.duration_ms) ||
    receipt.run.duration_ms < 0
  ) {
    issues.push("receipt_run_timing_invalid");
  }

  const phases = Array.isArray(receipt?.phases) ? receipt.phases : [];
  if (phases.length === 0) issues.push("receipt_missing_phases");
  if (
    expectedPhaseIds &&
    JSON.stringify(phases.map((phase) => phase?.id ?? null)) !==
      JSON.stringify(expectedPhaseIds)
  ) {
    issues.push("receipt_phase_inventory_mismatch");
  }
  if (
    selectedPlan === "owner-targeted" && !scoped &&
    JSON.stringify(phases.map((phase) => phase?.id ?? null)) !==
      JSON.stringify(plannerTargetedPhaseIds)
  ) {
    issues.push("receipt_targeted_phase_inventory_mismatch");
  }
  const selection = receipt?.evidence?.verification_selection;
  const frozenSelection = receipt?.inputs?.binding?.selection_sha256;
  const recipientRows = phases.filter(phase => RECIPIENT_CHECK_IDS.includes(phase?.id));
  if (selection || frozenSelection || expectedSelection || recipientRows.length) {
    const reviewedFull = mode === "full" && selectedPlan === "full-canonical" && hasResolvedReview(expectedSelection);
    if ((mode !== "changed" && !reviewedFull) || receipt?.receipt_version !== 4 || !selection || !expectedSelection ||
        digest(selection) !== digest(expectedSelection) || frozenSelection !== selectionDigest(expectedSelection) ||
        !Array.isArray(expectedDefinitions) || receipt.inputs?.binding?.phase_inventory !== digest(expectedDefinitions) ||
        digest(receipt.evidence.planner_browser_phase_ids ?? null) !==
          digest(scoped ? expectedBrowserPhaseIds : expectedDefinitions?.filter(row => row.browser).map(row => row.id) ?? null) ||
        phases.length !== expectedDefinitions?.length ||
        phases.some((row, index) => row?.command !== expectedDefinitions?.[index]?.display)) {
      issues.push("receipt_verification_selection_mismatch");
    }
    for (const phase of recipientRows) {
      const check = RECIPIENT_CHECKS[phase.id];
      if (phase.command !== [check.npm ? "npm" : "node", ...check.args].join(" ") ||
          phase.cwd_scope !== "root" || phase.exclusive !== true || phase.browser !== (phase.id === RECIPIENT_BROWSER) ||
          phase.cleanup?.termination_reason !== "natural_exit" || phase.cleanup?.exit_observed !== true ||
          phase.cleanup?.streams_closed !== true) issues.push("receipt_recipient_check_execution_invalid");
    }
  }
  if (scoped) {
    // The stock reader reconstructs the full plan and the Mac portion from the
    // accepted revisions. Verify the actual commands, setup and recorded inputs.
    const prepared = expectedDefinitions?.some(phase => phase.id.startsWith("dependencies-"));
    if (!expectedScope || !expectedDefinitions?.length || phases.length !== expectedDefinitions.length ||
        receipt.inputs?.binding?.phase_inventory !== digest(expectedDefinitions) ||
        digest(evidence.planner_browser_phase_ids ?? null) !== digest(expectedBrowserPhaseIds) ||
        receipt.dependencies?.policy !== "mac_scoped_clean_npm_ci_for_selected_checks" ||
        receipt.dependencies?.installed_trees !== (prepared ? "replaced_from_lockfiles_by_npm_ci" : "no_dependency_tree_required") ||
        receipt.dependencies?.download_cache !== (isolated ? "invocation_private_cache_not_authoritative" : "npm_cache_reuse_permitted_not_authoritative") ||
        phases.some((row, index) => {
          const def = expectedDefinitions[index];
          return row?.id !== def.id || row.command !== def.display || row.cwd_scope !== def.cwdScope ||
            row.exclusive !== def.exclusive || row.browser !== def.browser ||
            row.cleanup?.termination_reason !== "natural_exit" || row.cleanup?.exit_observed !== true ||
            row.cleanup?.streams_closed !== true;
        })) issues.push("receipt_mac_scope_inventory_invalid");
  }
  if (selectedPlan === "owner-targeted" && !scoped) {
    const reusePhases = phases.filter((phase) => CODEX_REUSE_PHASE_IDS.includes(phase?.id));
    const requiresReuseChecks = Array.isArray(plannerOwnerIds) &&
      plannerOwnerIds.some((id) => CODEX_REUSE_OWNER_IDS.includes(id));
    const hasAggregateUnit = phases.some((phase) => phase?.id === "unit");
    if ((requiresReuseChecks && !hasAggregateUnit) || reusePhases.length > 0) {
      if (hasAggregateUnit ||
          JSON.stringify(reusePhases.map((phase) => phase.id)) !== JSON.stringify(CODEX_REUSE_PHASE_IDS)) {
        issues.push("receipt_codex_reuse_inventory_invalid");
      }
      for (const phase of reusePhases) {
        if (phase.command !== `node scripts/run-canonical-test-suite.mjs ${phase.id}` ||
            phase.cwd_scope !== "root" || phase.exclusive !== true || phase.browser !== false ||
            phase.cleanup?.termination_reason !== "natural_exit" ||
            phase.cleanup?.exit_observed !== true || phase.cleanup?.streams_closed !== true) {
          issues.push("receipt_codex_reuse_execution_invalid");
        }
      }
    }
    const legacy = receipt?.dependencies?.policy === "owner_targeted_clean_npm_ci_root_and_nested";
    const behavior = phases.slice(1).map(phase => phase?.id)
      .filter(id => !OWNER_TARGETED_DEPENDENCY_PHASES.some(row => row.id === id));
    const scopes = targetedDependencies(behavior);
    const needed = legacy ? OWNER_TARGETED_DEPENDENCY_PHASES :
      OWNER_TARGETED_DEPENDENCY_PHASES.filter(row => scopes.includes(row.id));
    const dependencyPhases = phases.filter(phase => typeof phase?.id === "string" && phase.id.startsWith("dependencies-"));
    const dependencyPreparationValid = behavior.length > 0 &&
      (legacy || receipt?.dependencies?.policy === "owner_targeted_clean_npm_ci_for_selected_checks") &&
      receipt?.dependencies?.download_cache ===
        (isolated ? "invocation_private_cache_not_authoritative" : "npm_cache_reuse_permitted_not_authoritative") &&
      receipt?.dependencies?.installed_trees ===
        (needed.length ? "replaced_from_lockfiles_by_npm_ci" : "no_dependency_tree_required") &&
      dependencyPhases.length === needed.length &&
      dependencyPhases.every((phase, index) => {
        const expected = needed[index];
        return (
          phases[index + 1] === phase && phase?.id === expected.id &&
          phase?.command === expected.command &&
          phase?.cwd_scope === expected.cwd_scope &&
          phase?.exclusive === true &&
          phase?.browser === false
        );
      });
    if (!dependencyPreparationValid) {
      issues.push("receipt_targeted_dependency_provenance_invalid");
    }
  }
  if (
    selectedPlan === "owner-targeted" ||
    selectedPlan === "full-canonical"
  ) {
    const generatedNext = receipt?.cleanup?.generated_next;
    const generatedNextProvenanceValid =
      typeof generatedNext?.present_before === "boolean" &&
      typeof generatedNext?.removed_before_execution === "boolean" &&
      typeof generatedNext?.removed_after_execution === "boolean" &&
      generatedNext?.present_after_execution_cleanup === false &&
      typeof generatedNext?.present_after === "boolean" &&
      generatedNext.removed_before_execution ===
        generatedNext.present_before &&
      (generatedNext.present_after === false ||
        (["live", "starting"].includes(
          receipt?.cleanup?.companion_service?.before?.status,
        ) &&
          receipt?.cleanup?.companion_service?.after?.status === "live" &&
          receipt?.cleanup?.companion_service?.restored === true));
    if (!generatedNextProvenanceValid) {
      issues.push("receipt_generated_next_provenance_invalid");
    }
  }
  for (const phase of phases) {
    const browserLifecycleInvalid =
      phase?.browser === true &&
      (phase?.base_sha !== receipt?.repository?.base_sha ||
        phase?.head_sha !== receipt?.repository?.head_sha ||
        phase?.cleanup?.termination_reason !== "natural_exit" ||
        phase?.cleanup?.exit_observed !== true ||
        phase?.cleanup?.streams_closed !== true ||
        phase?.cleanup?.listener_residue_count !== 0);
    if (
      phase?.status !== "pass" ||
      phase?.exit_status !== 0 ||
      phase?.timed_out !== false ||
      phase?.cleanup?.completed !== true ||
      phase?.cleanup?.remaining_owned_processes !== 0 ||
      !Number.isFinite(phase?.duration_ms) ||
      phase.duration_ms < 0 ||
      !isIsoTimestamp(phase?.started_at) ||
      !isIsoTimestamp(phase?.finished_at) ||
      browserLifecycleInvalid
    ) {
      issues.push(`phase_not_passing:${safeIdentifier(phase?.id)}`);
    }
  }
  if (
    receipt?.cleanup?.completed !== true ||
    receipt?.cleanup?.remaining_owned_processes !== 0
  ) {
    issues.push("receipt_cleanup_incomplete");
  }
  if (
    receipt?.cleanup?.companion_service?.restored !== true ||
    receipt?.cleanup?.companion_service?.maintenance_released !== true
  ) {
    issues.push("receipt_companion_service_not_restored");
  }
  if (
    receipt?.final?.result !== "pass" ||
    receipt?.final?.exit_status !== 0
  ) {
    issues.push("receipt_final_result_not_pass");
  }
  if (
    receipt?.environment?.node?.canonical_match !== true ||
    receipt?.environment?.node?.actual_version !==
      receipt?.environment?.node?.canonical_version
  ) {
    issues.push("receipt_canonical_node_mismatch");
  }
  if (
    evidence.deciding !== !scoped ||
    evidence.transferable !== !scoped
  ) {
    issues.push("receipt_non_deciding");
  }
  if (
    receipt?.repository?.worktree_before !== "clean" ||
    receipt?.repository?.worktree_after !== "clean"
  ) {
    issues.push("receipt_dirty_worktree");
  }

  if (currentIdentity) {
    if (receipt?.repository?.head_sha !== currentIdentity.head_sha) {
      issues.push("receipt_stale_head");
    }
    if (currentIdentity.worktree_dirty) {
      issues.push("receipt_current_worktree_dirty");
    }
    if (receipt?.repository?.origin !== currentIdentity.origin) {
      issues.push("receipt_stale_origin");
    }
    if (
      receipt?.repository?.branch !== currentIdentity.branch ||
      receipt?.repository?.detached !== currentIdentity.detached
    ) {
      issues.push("receipt_stale_branch_state");
    }
  }
  if (currentLocks) {
    if (
      receipt?.dependencies?.root_lock_sha256 !== currentLocks.root ||
      receipt?.dependencies?.nested_lock_sha256 !== currentLocks.nested ||
      receipt?.dependencies?.web_planning_lock_sha256 !== currentLocks.webPlanning
    ) {
      issues.push("receipt_stale_lockfiles");
    }
  }
  if (
    currentExecutorFingerprint &&
    receipt?.executor?.source_fingerprint !== currentExecutorFingerprint
  ) {
    issues.push("receipt_stale_executor");
  }
  if (
    expectedSelectedPlan &&
    receipt?.evidence?.selected_plan !== expectedSelectedPlan
  ) {
    issues.push("receipt_stale_plan");
  }
  if (
    expectedOwnerIds &&
    JSON.stringify(plannerOwnerIds) !== JSON.stringify(expectedOwnerIds)
  ) {
    issues.push("receipt_stale_owners");
  }
  if (
    expectedTargetedPhaseIds &&
    JSON.stringify(plannerTargetedPhaseIds) !==
      JSON.stringify(expectedTargetedPhaseIds)
  ) {
    issues.push("receipt_stale_targeted_phases");
  }
  if (currentEnvironment) {
    for (const [receiptPath, currentValue] of [
      ["machine_fingerprint", currentEnvironment.machine_fingerprint],
      ["operating_system", currentEnvironment.operating_system],
      [
        "operating_system_version",
        currentEnvironment.operating_system_version,
      ],
      [
        "operating_system_build",
        currentEnvironment.operating_system_build,
      ],
      ["architecture", currentEnvironment.architecture],
      ["npm_version", currentEnvironment.npm_version],
    ]) {
      if (receipt?.environment?.[receiptPath] !== currentValue) {
        issues.push("receipt_stale_environment");
      }
    }
    if (
      receipt?.environment?.node?.actual_version !==
        currentEnvironment.node.actual_version ||
      receipt?.environment?.node?.path_version !==
        currentEnvironment.node.path_version ||
      receipt?.environment?.node?.canonical_version !==
        currentEnvironment.node.canonical_version ||
      receipt?.environment?.node?.compatibility_range !==
        currentEnvironment.node.compatibility_range
    ) {
      issues.push("receipt_stale_environment");
    }
  }

  if (receipt?.receipt_version === 4) {
    inspectClassifiedEvidence(receipt, issues);
    if (currentAttemptRecordsValid !== true) issues.push("receipt_attempt_records_unverified");
    if (currentInputStateValid !== true) issues.push("receipt_current_inputs_unverified");
  }
  const materialPrefix=historicalMaterialIntegrationPrefix===true&&currentAttemptRecordsValid===true&&receipt.receipt_version===4&&isMaterialSourceRevision(receipt.attempt?.source_correction);
  const prospectivePrefix=historicalProspectiveIntegrationPrefix===true&&currentAttemptRecordsValid===true&&receipt.receipt_version===4&&isProspectiveRequalification(receipt.attempt?.source_correction);
  const historicalPrefix=materialPrefix||prospectivePrefix;
  if(materialPrefix)issues.push("receipt_historical_material_integration_prefix");
  if(prospectivePrefix)issues.push("receipt_historical_prospective_integration_prefix");
  const applicabilityCodes = new Set(["receipt_historical_failed_maintenance_prefix", "receipt_historical_failed_integration_prefix", "receipt_historical_material_integration_prefix", "receipt_integration_current_applicability_refused", "receipt_integration_current_inputs_invalid", "receipt_stale_integration_base", "receipt_current_integration_base_unavailable", "receipt_current_integration_base_invalid", "receipt_stale_head", "receipt_current_worktree_dirty", "receipt_stale_branch_state", "receipt_current_inputs_unverified", "receipt_improvement_current_applicability_refused", "receipt_improvement_current_runtime_invalid", "receipt_maintenance_current_applicability_refused", "receipt_maintenance_current_runtime_invalid", "receipt_maintenance_current_inputs_invalid"]);
  // The physical owner alone reports this validated historical prefix. Keep all
  // issue codes and the false deciding result; current drift is not corruption
  // of its original successful evidence. Other routes retain their semantics.
  applicabilityCodes.add("receipt_historical_prospective_integration_prefix");
  if(historicalPrefix)
    for(const code of ["receipt_stale_verification_context","receipt_stale_checkout_identity","receipt_stale_origin","receipt_stale_lockfiles",
      "receipt_stale_executor","receipt_stale_plan","receipt_stale_owners","receipt_stale_targeted_phases","receipt_stale_environment"])
      applicabilityCodes.add(code);
  const currentAuthorityCodes=new Set(["receipt_integration_current_authorization_unverified","receipt_improvement_current_authorization_unverified","receipt_maintenance_current_authorization_unverified"]);
  return {
    valid_deciding_evidence: !scoped && issues.length === 0,
    ...(scoped ? { valid_scoped_evidence: issues.length === 0,
      ...(issues.length === 0 ? { observed_checks: expectedMacRoute.mac_requirement.checks,
        other_checks: expectedMacRoute.other_checks } : {}) } : {}),
    status: issues.length ? "non_deciding_or_stale" : scoped ? "valid_for_mac_scope" : "valid",
    issues: [...new Set(issues)].sort(),
    dimensions: {
      execution: phases.every(p => p?.status === "pass" && p?.exit_status === 0 && !p?.timed_out) && phases.length > 0 ? "complete_pass" : "incomplete_or_failed",
      historical_integrity: verifyReceiptIntegrity(receipt) ? "intact" : "invalid",
      evidence_validity: issues.filter(code => !applicabilityCodes.has(code) && !currentAuthorityCodes.has(code)).length === 0 ? "valid_in_recorded_context" : "invalid_or_incomplete",
      safety: [4, 5].includes(receipt?.receipt_version) ? receipt?.outcome?.safety ?? "unknown" : "legacy_recorded_scope",
      current_merge_applicability: issues.some(code => applicabilityCodes.has(code)) ? "blocked" : scoped ? "requires_other_evidence" :
        receipt?.integration_base?.contract === INTEGRATION_BASE_CONTRACT && !currentIntegrationBase?.observation
          ? "current_main_unobserved" :
          receipt?.integration_base?.contract === INTEGRATION_BASE_CONTRACT &&
          currentIntegrationBase?.observation?.sha !== receipt?.repository?.base_sha
            ? "different_current_main" : "matches_observed_context",
      ...((isReviewedIntegration(receipt?.attempt?.source_correction)||isImprovement(receipt?.attempt?.source_correction)||isMaintenance(receipt?.attempt?.source_correction)) ? {current_authorization:issues.some(code=>currentAuthorityCodes.has(code))?"unverified":"authenticated"}:{}),
    },
    content_fingerprint:
      receipt?.integrity?.content_fingerprint ?? null,
  };
}

// Incident readers may explain exact missing coverage after independently proving
// interruption. The ordinary stock caller supplies no explanation and stays strict.
export function inspectClassifiedEvidence(receipt, issues, incomplete = null) {
  const input = receipt.inputs;
  if (!input || !supportedInputContract(input.contract) || !Array.isArray(input.resources) || !Array.isArray(input.events) ||
      !input.resources.every(r => r && typeof r === "object") || !input.events.every(e => e && typeof e === "object") ||
      !Array.isArray(receipt.phases) || !receipt.phases.every(p => p && typeof p === "object")) {
    issues.push("receipt_input_contract_missing"); return;
  }
  const declaration = { contract: input.contract, path_kind: input.path_kind, binding: input.binding, resources: input.resources };
  if (input.fingerprint !== digest(declaration) || input.binding?.head !== receipt.repository.head_sha ||
      input.binding?.tree !== receipt.repository.tree_sha || !SHA_PATTERN.test(receipt.repository.tree_sha ?? "") ||
      input.binding?.executor_fingerprint !== receipt.executor.source_fingerprint || (!Number.isSafeInteger(input.checks) || input.checks < 1) ||
      !["isolated-model-free-v1", "canonical-conservative-v1"].includes(input.path_kind) ||
      (input.path_kind === "isolated-model-free-v1" && receipt.verification_context.kind !== "isolated-worktree")) issues.push("receipt_input_binding_invalid");
  if (input.first_fault || input.events.some(e => !nonFaultInputChange(e.disposition))) issues.push("receipt_input_observation_blocked");
  if (!validInputFailureDiagnostics(input) ||
      ((input.first_fault?.diagnostic !== undefined || receipt.outcome?.first_fault?.diagnostic !== undefined) &&
       digest(input.first_fault ?? null) !== digest(receipt.outcome?.first_fault ?? null))) issues.push("receipt_input_diagnostic_invalid");
  for (const event of input.events) {
    const resource = input.resources.find(r => r.id === event.resource);
    const prepared = Array.isArray(input.prepared_dependencies) ? input.prepared_dependencies.find(record => record?.phase_id === event.resource) : null;
    const observedFailure = event.disposition === "observer_failure" && event.after === null && validObservationDiagnostic(event.diagnostic);
    const observedUnsafeDependency = !resource && prepared && event.disposition === "safety_violation" && event.after === null && event.diagnostic === undefined &&
      ["dependency_input_root_unsafe", "dependency_input_entry_unsafe", "dependency_input_link_escape", "dependency_input_path_alias", "dependency_input_cache_unsafe", "dependency_input_generated_unsafe", "dependency_input_external_hardlink"].includes(prepared.error);
    const classification = resource?.classification ?? (prepared ? "execution" : null);
    const prerequisiteFailure = event.prerequisite_sha256 !== undefined && prepared?.prerequisite &&
      event.prerequisite_sha256 === digest(prepared.prerequisite) && digest(prepared.before) === digest(event.after);
    const comparison = observedFailure || observedUnsafeDependency ? null : prepared && !resource ? comparePreparedDependencyInputs(prerequisiteFailure ? prepared.prerequisite : prepared.before, event.after) :
      resource ? classifyInputChange(resource.before, event.after, resource, input) : null;
    if ((!resource && !prepared) || event.prerequisite_sha256 !== undefined && !prerequisiteFailure || event.classification !== classification ||
        (!observedFailure && !observedUnsafeDependency && (!event.after || event.diagnostic !== undefined || comparison !== event.disposition)) ||
        event.identity !== inputEventIdentity(event)) issues.push("receipt_input_event_invalid");
  }
  if (input.resources.some(r => r.readOnlyExecutable && (r.classification !== "execution" || r.metadataOnly || r.excludePreferences))) issues.push("receipt_input_role_invalid");
  try { for (const resource of input.resources) effectiveInputObservation(resource.before, resource, input); }
  catch { issues.push("receipt_input_role_invalid"); }
  const environments = input.binding?.phase_environment_fingerprints;
  if (!Array.isArray(environments) || !environments.every(e => e && typeof e === "object") || environments.length !== receipt.phases.length ||
      new Set(environments.map(e => e.id)).size !== environments.length || receipt.phases.some(p => !environments.some(e =>
        e.id === p.id && SHA256_PATTERN.test(e.fingerprint ?? "") && (e.fingerprint === p.environment_fingerprint || incomplete && p.status === "not_run" && !Object.hasOwn(p, "environment_fingerprint")))))
    issues.push("receipt_phase_environment_binding_invalid");
  if (input.resources.some(r => r.excludePreferences && (input.path_kind !== "isolated-model-free-v1" || r.classification !== "ambient"))) issues.push("receipt_input_exclusion_invalid");
  if (new Set(input.resources.map(r => r.id)).size !== input.resources.length ||
      ["codex-preferences", "user-instructions", "auth-location", "git-config", "node-executable"].some(id => !input.resources.some(r => r.id === id))) issues.push("receipt_input_inventory_invalid");
  const attempt = receipt.attempt;
  const revisionLane = isReviewedIntegration(attempt?.source_correction) || isMaintenance(attempt?.source_correction) || isImprovement(attempt?.source_correction) || (attempt?.source_correction?.schema === REVIEWED_REVISION_SCHEMA) || attempt?.source_correction?.kind === "reviewed_revision" || attempt?.revision_authority || attempt?.reviewed_revision_consumed;
  const browserRevision = isBrowserRevision(attempt?.source_correction);
  const browser = input.binding?.runtime_inputs?.browser;
  if (browserRevision ? !browser || !browserBindingMatches(input, browser) :
      browser !== undefined || input.resources.some(r => r.id === "browser-installation" || r.protectedInstallation !== undefined))
    issues.push("receipt_browser_installation_invalid");
  if (revisionLane || input.prepared_dependencies !== undefined) {
    const phaseLocks = { "dependencies-root": "root_lock_sha256", "dependencies-nested": "nested_lock_sha256", "dependencies-web-planning": "web_planning_lock_sha256" };
    const selected = receipt.phases.filter(phase => Object.hasOwn(phaseLocks, phase.id) && phase.status === "pass").map(phase => phase.id).sort();
    const records = input.prepared_dependencies;
    let valid = Boolean(revisionLane) && Array.isArray(records) && records.length === selected.length &&
      new Set(records.map(record => record?.phase_id)).size === records.length &&
      digest(records.map(record => record?.phase_id).sort()) === digest(selected);
    if (valid) for (const record of records) {
      try {
        const before = preparedDependencyIdentity(record.before), after = preparedDependencyIdentity(record.after);
        valid &&= Object.keys(record).sort().join(",") === `after,before,error,phase_id,${record.prerequisite === undefined ? "" : "prerequisite,"}unchanged` && record.unchanged === true && record.error === null &&
          (record.prerequisite === undefined || comparePreparedDependencyInputs(record.prerequisite, record.before) === "unchanged") &&
          before.phase_id === record.phase_id && after.phase_id === record.phase_id && digest(before) === digest(after) &&
          before.sources.find(source => source.name === "package-lock.json").sha256 === receipt.dependencies?.[phaseLocks[record.phase_id]];
      } catch { valid = false; }
    }
    if (!valid) issues.push("receipt_prepared_dependency_inputs_invalid");
  }
  if ((attempt?.source_correction?.schema === REVIEWED_REVISION_SCHEMA) || attempt?.source_correction?.kind === "reviewed_revision" || attempt?.revision_authority || attempt?.reviewed_revision_consumed) {
    if (receipt.receipt_version !== 4 || !validReviewedRevisionAttempt(attempt) || receipt.evidence.mode !== "full" ||
        receipt.verification_context.kind !== "isolated-worktree" || attempt.source_correction.base !== receipt.repository.base_sha ||
        digest(receipt.phases.map(p => p.id)) !== digest(REVIEWED_REVISION_PHASES)) issues.push("receipt_reviewed_revision_invalid");
    const runtime = input.binding?.runtime_inputs;
    const headers = input.resources.find(r => r.id === "node-headers");
    const node = input.resources.find(r => r.id === "node-executable");
    if (!validCanonicalRuntimeInputs(runtime) || !headers?.nodeHeaders || headers.classification !== "execution" ||
        digest(headers.before ?? null) !== digest(runtime?.headers?.observation ?? null) || headers.location_fingerprint !== runtime?.headers?.location_fingerprint ||
        node?.location_fingerprint !== runtime?.node?.location_fingerprint || node?.readOnlyExecutable !== true || digest(node?.before ?? null) !== digest(runtime?.node?.observation ?? null) ||
        attempt.source_correction?.inputs?.identity_sha256 !== digest(runtime) ||
        !["AUGNES_CANONICAL_NODE_HEADERS", "AUGNES_CANONICAL_NODE_HEADERS_FINGERPRINT", "npm_config_nodedir"].every(key => input.binding?.environment_keys?.includes(key))) issues.push("receipt_reviewed_revision_runtime_invalid");
  }
  if (receipt.evidence.mode !== "quick" && (attempt?.contract !== ATTEMPT_CONTRACT || ![1, 2].includes(attempt.number) ||
      attempt.attempt_id !== receipt.run.id || attempt.head !== receipt.repository.head_sha || attempt.tree !== receipt.repository.tree_sha ||
      attempt.contract_fingerprint !== input.fingerprint || attempt.budget?.initial !== 1 || attempt.budget?.recovery !== (isInterruptedSuccessor(attempt.source_correction) || isReviewedIntegration(attempt.source_correction) || isReviewedRevision(attempt.source_correction) || isImprovement(attempt.source_correction) || isMaintenance(attempt.source_correction) ? 0 : 1) ||
      (attempt.number === 1 && ((!isInterruptedSuccessor(attempt.source_correction) && attempt.prior_attempt_id !== null) || attempt.recovery !== null)) ||
      (attempt.number === 2 && (!SHA256_PATTERN.test(attempt.prior_receipt_fingerprint ?? "") || !attempt.recovery)))) issues.push("receipt_attempt_lineage_invalid");
  if (hasSerialAccounting(attempt?.source_correction) && receipt.phases.some(p => p.id === "e2e-project-experience" && p.status === "pass" && !validProjectExperienceAccounting(p.serial_budget)))
    issues.push("receipt_serial_budget_invalid");
  if (isImprovement(attempt?.source_correction) && (receipt.receipt_version !== 4 || !validImprovementAttempt(attempt) ||
      !["full","changed"].includes(receipt.evidence.mode) || receipt.evidence.selected_plan !== "full-canonical" || receipt.verification_context.kind !== "isolated-worktree" || attempt.source_correction.base !== receipt.repository.base_sha ||
      digest(receipt.phases.map(p=>p.id)) !== digest(REVIEWED_REVISION_PHASES) || !validCanonicalRuntimeInputs(input.binding?.runtime_inputs) ||
      receipt.phases.some(p=>p.cleanup?.termination_reason!=="natural_exit" || p.cleanup?.exit_observed!==true || p.cleanup?.streams_closed!==true))) issues.push("receipt_improvement_contract_invalid");
  if(isReviewedIntegration(attempt?.source_correction) && (!validReviewedIntegrationAttempt(attempt) || receipt.receipt_version!==4 || !["changed","full"].includes(receipt.evidence.mode) || receipt.evidence.selected_plan!=="full-canonical" || receipt.verification_context.kind!=="isolated-worktree" || attempt.source_correction.base!==receipt.repository.base_sha || digest(receipt.phases.map(p=>p.id))!==digest(REVIEWED_REVISION_PHASES) || !validCanonicalRuntimeInputs(input.binding?.runtime_inputs) || receipt.phases.some(p=>p.status==="pass"&&(p.cleanup?.termination_reason!=="natural_exit"||p.cleanup?.exit_observed!==true||p.cleanup?.streams_closed!==true))))issues.push("receipt_integration_lane_invalid");
  if(isMaintenance(attempt?.source_correction)) {
    if(receipt.receipt_version!==4 || !validMaintenanceAttempt(attempt) || !["full","changed"].includes(receipt.evidence.mode) || receipt.evidence.selected_plan!=="full-canonical" ||
      receipt.verification_context.kind!=="isolated-worktree" || attempt.source_correction.base!==receipt.repository.base_sha ||
      digest(receipt.phases.map(p=>p.id))!==digest(REVIEWED_REVISION_PHASES) || !validCanonicalRuntimeInputs(input.binding?.runtime_inputs) ||
      receipt.phases.some(p=>p.status==="pass"&&(p.cleanup?.termination_reason!=="natural_exit"||p.cleanup?.exit_observed!==true||p.cleanup?.streams_closed!==true)))issues.push("receipt_maintenance_contract_invalid");
    for(const phase of ["dependencies-root","dependencies-nested","dependencies-web-planning"]) {
      const record=input.prepared_dependencies?.find(r=>r.phase_id===phase);
      if(receipt.phases.some(p=>p.id===phase&&p.status==="pass")&&(!record?.prerequisite||comparePreparedDependencyInputs(record.prerequisite,record.before)!=="unchanged"))issues.push("receipt_maintenance_prerequisite_invalid");
    }
  }
  const expectedBrowser = input.resources.find(r => r.id === "browser-executable");
  let actualVersion = browserRevision ? browser?.actual_version : null;
  for (const phase of receipt.phases) {
    if (phase.status === "not_run") {
      if (phase.browser_use?.length) issues.push(`receipt_browser_identity_invalid:${safeIdentifier(phase.id)}`);
      continue;
    }
    const expected = expectedBrowser ? { ...expectedBrowser, actual_version: actualVersion } : null;
    const records = phase.browser_use ?? [];
    const partial = incomplete && phase.id === incomplete.phase;
    const valid = partial ? expected && Array.isArray(records) &&
      records.length === Object.values(incomplete.consumers).reduce((a,b) => a+b,0) &&
      records.every(r => Object.hasOwn(incomplete.consumers,r.consumer) && validBrowserUse(r,expected)) &&
      Object.entries(incomplete.consumers).every(([c,n]) => records.filter(r => r.consumer === c).length === n) &&
      new Set(records.map(r => r.actual_version)).size <= 1 : validPhaseBrowserUse(phase, records, expected);
    if (!valid)
      issues.push(`receipt_browser_identity_invalid:${safeIdentifier(phase.id)}`);
    actualVersion ??= phase.browser_use?.[0]?.actual_version ?? null;
  }
  const disposition = deriveOperationalDisposition({ phases: receipt.phases, admitted: true,
    fault: input.first_fault, cleanup: receipt.cleanup.completed });
  if (receipt.outcome?.disposition !== disposition || disposition !== (incomplete ? "unclassified_timeout" : "completed_success") ||
      receipt.outcome?.validity !== "valid_within_observed_scope" || receipt.outcome?.safety !== "preserved_within_observed_scope") issues.push("receipt_classified_outcome_not_passing");
}

function isIsoTimestamp(value) {
  return (
    typeof value === "string" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}

export function readReceiptFile(receiptPath) {
  const source = readFileSync(receiptPath, "utf8");
  if (Buffer.byteLength(source, "utf8") > MAX_RECEIPT_BYTES + 1) {
    throw receiptError(
      "receipt_exceeds_size_bound",
      "local canonical receipt file exceeds its size bound",
    );
  }
  return JSON.parse(source);
}

function sortCanonicalValue(value) {
  if (Array.isArray(value)) return value.map(sortCanonicalValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort(compareCodeUnits)
        .map((key) => [key, sortCanonicalValue(value[key])]),
    );
  }
  return value;
}

function assertSafeFieldNames(value) {
  if (Array.isArray(value)) {
    value.forEach(assertSafeFieldNames);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_FIELD_NAMES.has(key.toLowerCase())) {
      throw receiptError(
        "receipt_contains_forbidden_field",
        "local canonical receipt contains a forbidden field",
      );
    }
    assertSafeFieldNames(child);
  }
}

function receiptError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function safeIdentifier(value) {
  return typeof value === "string" && /^[a-z0-9_-]{1,80}$/u.test(value)
    ? value
    : "unknown";
}

function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}
import { isImprovement, hasImprovementMarker, validImprovementAttempt } from "./local-canonical-improvement.mjs";
