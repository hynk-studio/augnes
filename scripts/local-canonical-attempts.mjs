import { assertExistingLegacyGrant } from "./local-canonical-legacy-admission.mjs";
import {
  assertInterruptionAuthorization, assertTaskCapacity, isInterruptedSuccessor, validInterruptionProof, verificationTask,
} from "./local-canonical-interruption-authority.mjs";
import { prepareInterruptionConsumerSettlement } from "./local-canonical-interruption-witness.mjs";
import { pinVerificationEvidence } from "./local-canonical-evidence-retention.mjs";
import {
  eligibleInterruptionPredecessor, hasInterruptionMarker, interruptionReservation, isInterruptionEdge, readInterruptionEdge,
  restoreInterruptionMirror, underFamilyMutation, validInterruptionAttempt,
} from "./local-canonical-interruption-ledger.mjs";
import { ORDINARY_INITIAL_PREPARATION, isOrdinaryInitialPreparationRevision, ordinaryInitialProofShape, readOrdinaryInitialPreparationEvidence, verifyOrdinaryInitialCurrent } from "./local-canonical-initial-preparation.mjs";
import { isMaintenance, hasMaintenanceMarker, validateMaintenanceProof, readMaintenanceEvidence, inspectMaintenanceInputs, assertMaintenanceAuthorization, validateMaintenanceAuthorityRecords, validMaintenanceAttempt, maintenanceTarget, externalUtc, strictlyAfter } from "./local-canonical-maintenance.mjs";
import { isFailedIntegrationFixture, isIntegrationMaintenance, isReproducedRootLayout, followsReproducedRootLayout, assertReproducedRootMask } from "./local-canonical-failed-integration-fixture.mjs";
import {isFailedMaintenanceReader,isMaintenanceAggregateAllowance,isSelectedMaintenanceIncident} from "./local-canonical-maintenance-reader-incident.mjs";
import { VERIFIER_LIFECYCLE_REPAIR, VERIFIER_LIFECYCLE_CLAIM, VERIFIER_LIFECYCLE_GRANT, verifyVerifierLifecyclePredecessor } from "./local-canonical-verifier-lifecycle-witness.mjs";
import { readVerifierLifecycleDelegation, verifierLifecycleAuthorityScope } from "./local-canonical-git-observation.mjs";
import { PREPARED_ELIGIBILITY_REPAIR, PREPARED_ELIGIBILITY_CLAIM, PREPARED_ELIGIBILITY_GRANT, PREPARED_ELIGIBILITY_PHASE, verifyPreparedEligibilityPredecessor } from "./local-canonical-prepared-eligibility-witness.mjs";
import { readPreparedEligibilityDelegation, preparedEligibilityAuthorityScope } from "./local-canonical-git-observation.mjs";
import { SERIAL_AGGREGATE_ROUTE, isSerialAggregateRevision, serialReviewTarget, serialAuthorityScope, readSerialAggregateIncident, verifySerialAggregateRemedy, validSerialInheritance, serialInheritanceFrom, inheritedSerialAuthorityScope, verifyInheritedSerialConnection } from "./local-canonical-serial-aggregate.mjs";
import { PROJECT_EXPERIENCE_COMMITMENT } from "./project-experience-serial-budget.mjs";
import { mkdirSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DECLARED_CONFIG_FILES, assertInputContractBinding, digest, validNodeHeaders, classifyInputChange, nonFaultInputChange, inputEventIdentity, comparePreparedDependencyInputs, preparedDependencyIdentity, observePreparedDependencyInputs, PREPARED_DEPENDENCY_CONTRACT } from "./local-canonical-inputs.mjs";
import { assertCheckoutVerificationOwnership } from "./local-canonical-checkout-ownership.mjs";
import { CANONICAL_NODE_VERSION, HISTORICAL_REVISION_NODE_VERSION } from "./local-canonical-environment.mjs";


import { BROWSER_RUNTIME_INPUTS, validCanonicalRuntimeInputs } from "./local-canonical-inputs.mjs";
import { isBrowserRevision, isBrowserSuccessor, browserPredecessorEvidence, browserReviewTarget, verifyBrowserRemedy, verifyBrowserRevisionPreservation, verifyRecordedBrowserPreservation, verifyReviewedBrowserFailure, verifySettledPhaseFailure } from "./local-canonical-browser-revision.mjs";
import { GIT_ACQUISITION_REPAIR, isGitAcquisitionRevision, gitAcquisitionIncident, isGitObservationRevision, isGitObservationSuccessor, isInventoryBoundRevision, usesGitInventory, gitObservationIncident, gitReviewTarget, permitsFinalDependencySuccessor, delegatesGitRevisionGrant, delegatesProspectiveCommission, verifyGitRevisionFailure, verifyGitRevisionSuccess, readPostPassDecision, permitsPostPassReview, verifyGitSourceRepair } from "./local-canonical-git-observation.mjs";
import { createGitHubObserverAuthorizationTransport } from "./github-main-branch-transport.mjs";
import {MATERIAL_SOURCE_CORRECTION, MATERIAL_HISTORY_BOUNDARY, isMaterialSourceRevision, delegatesMaterialSourceCommission,
  readIntegrationBudgetDelegation, integrationBudgetAuthorityScope, INTEGRATION_BUDGET_GRANT,
  readGeneratedStockDelegation, generatedStockAuthorityScope,
  selectiveFixtureWorkloadAuthorityScope, maintenanceFixtureAuthorityScope,
  identityBudgetAuthorityScope, IDENTITY_BUDGET_GRANT,
  fixtureValidityWindowAuthorityScope, FIXTURE_VALIDITY_WINDOW_GRANT } from "./local-canonical-git-observation.mjs";
import { REPOSITORY_TYPECHECK, observeTypecheckCompiler, observeGeneratedTypeInputs } from "./local-canonical-typecheck-witness.mjs";
import { REGISTERED_FIXTURE_BUDGET, REGISTERED_INTEGRATION_BUDGET, fixtureBudgetEvidenceClaim, fixtureBudgetFailurePhase,
  REGISTERED_IDENTITY_BUDGET, inspectCurrentIdentityBudgetInputs,
  inspectCurrentFixtureBudgetInputs, inspectCurrentIntegrationBudgetInputs, isMaintenanceFixtureBudget, MAINTENANCE_FIXTURE_GRANT,
  SELECTIVE_FIXTURE_WORKLOAD, SELECTIVE_FIXTURE_WORKLOAD_CLAIM, selectiveFixtureWorkloadIncident,
  inspectCurrentSelectiveFixtureWorkloadInputs, withLineageRegistrationAnalysis } from "./local-canonical-fixture-budget-witness.mjs";
import { GENERATED_STOCK_REPAIR, GENERATED_STOCK_CLAIM, GENERATED_STOCK_GRANT, GENERATED_STOCK_PHASE,
  inspectGeneratedStockBrowserInputs } from "./local-canonical-stock-lifecycle-witness.mjs";
import { verifyReceiptIntegrity } from "./local-canonical-receipt.mjs";
import { usesDeclaredIntegrationBase } from "./local-canonical-integration-base.mjs";
import { artifactReader, isImprovement, hasImprovementMarker, ordinaryV2SourceModule, parseImprovementJSON, readImprovementEvidence,
  assertImprovementAuthorization, validateImprovementAuthorityRecords, validImprovementAttempt } from "./local-canonical-improvement.mjs";
import { checkoutVerificationFingerprint } from "./local-canonical-checkout-ownership.mjs";
import { REPOSITORY_PURE_CONTRACT, inspectCurrentPureContractInputs } from "./local-canonical-pure-contract-witness.mjs";
import { MATERIAL_COMMON_DRIVER, inspectCurrentCommonDriverInputs } from "./local-canonical-common-driver.mjs";
import { GIT_CONFIG_STOCK_VERIFIER_REPAIR, MATERIAL_COMMON_STOCK_VERIFIER } from "./local-canonical-stock-verifier-witness.mjs";
import { isStockVerifierRevision, verifyStockVerifierPredecessor } from "./local-canonical-material-stock-predecessor.mjs";
import { STOCK_VERIFIER_CLAIM, STOCK_VERIFIER_GRANT, stockVerifierAuthorityScope } from "./local-canonical-git-observation.mjs";
import { REGISTERED_FIXTURE_VALIDITY_WINDOW, FIXTURE_VALIDITY_WINDOW_CLAIM } from "./local-canonical-fixture-validity-witness.mjs";
import { isProspectiveRequalification, hasProspectiveRequalificationMarker, PROSPECTIVE_REQUALIFICATION, PROSPECTIVE_REQUALIFICATION_GRANT,
  delegatesProspectiveRequalification, prospectiveRequalificationAuthorityScope, validProspectiveRequalificationOwner,
  verifyProspectiveRequalification, prospectiveHistoricalRuntime } from "./local-canonical-prospective-requalification.mjs";
import { WHOLE_FILE_GIT_GRANT, isWholeFileGitRevision } from "./local-canonical-whole-file-git.mjs";
import {isDirectGitInputRevision, isSingleUseGitInputRevision, gitInputHistoryBoundary, isGitInputRevision, verifyGitInputRemedy, verifyGitInputPublication, visibleDelegationParagraphs,
  GIT_CURRENT_STOCK_COMPARISON, gitRevisionInventory, gitRevisionStockComparison} from "./local-canonical-git-observation.mjs";
import { ADOPTED_FIXTURE_MERGE, ORDINARY_WATCHDOG_INTEGRATION, readOrdinaryWatchdogIntegrationPredecessor } from "./local-canonical-ordinary-watchdog-integration.mjs";
import { COMPANION_MATRIX_INTEGRATION, readCompanionMatrixPredecessor } from "./local-canonical-companion-matrix-integration.mjs";

export const ATTEMPT_CONTRACT = "augnes.local-canonical-attempt-family.v1";
const fail = code => Object.assign(new Error(code), { code });
const sha = value => /^[0-9a-f]{64}$/u.test(value ?? "");
const capabilities = new WeakMap();
export const REVIEWED_REVISION_SCHEMA = "augnes.local-canonical-source-correction.v7";
export const REVIEWED_REVISION_PHASES = Object.freeze(["dependencies-root", "dependencies-nested", "dependencies-web-planning", "typecheck", "build", "unit", "authority", "integration", "operability", "e2e-project-experience", "e2e-operator-review-control", "e2e-operator-native-host-execution", "e2e-operator-work-expectation", "e2e-operator-multi-candidate", "e2e-continuity", "e2e-golden"]);
export const isReviewedRevision = proof => (proof?.schema === REVIEWED_REVISION_SCHEMA && proof.kind === "reviewed_revision") || isBrowserRevision(proof) || isGitObservationRevision(proof);
export const ORDINARY_INITIAL_PREPARATION_GRANT = "Authorize one NEW prospective v7 reviewed_revision commission for an ordinary initial runtime settlement.";
export const ORDINARY_INITIAL_PREPARATION_HISTORY = "Original ordinary initial consumption remains 1 and recovery remains 0; original safety_violation, aggregate cleanup false, 8 PASS / 1 FAIL / 7 NOT_RUN and all 17 false stock issues remain unchanged; historical unobserved causes remain UNKNOWN.";
export const ORDINARY_INITIAL_LAUNCH_CONDITION = "Before launch, confirm an effective service-stable arrangement with affected owners for this exact target through Full, cleanup, fresh-process stock and resource release. Preparation acknowledgments are not an active deciding window or a global lease. Fresh current live identity and foreign-owner checks remain mandatory.";
export function ordinaryInitialPreparationDelegation(p) {
  return [
    "Authorize non-reserving ordinary-initial runtime-settlement preparation on " + p.branch + " in Draft PR #" + p.pull_request + " under " + ORDINARY_INITIAL_PREPARATION + ".",
    "Predecessor: " + p.prior_family_id + " / " + p.prior_attempt_id + " / " + p.prior_receipt_fingerprint + ".",
    ORDINARY_INITIAL_PREPARATION_HISTORY,
    "Prepare and independently review the complete support-only admission delta, byte-identical full runtime relocation, launcher resolution, settled retained live Companion and source coordination. This delegation grants preparation only; it grants no accepted review, reservation, execution, retry, recovery, installation, merge or deployment. A separate independent exact-target acceptance and genuinely new immutable maintainer commission are required before reservation. Full remains all 16 phases followed by separate fresh-process stock and independent result audit."
  ].join("\n\n");
}
function delegatesOrdinaryInitialPreparation(body,p) {
  return typeof body === "string" && body.replaceAll("\r\n","\n").trim() === ordinaryInitialPreparationDelegation(p);
}
export function ordinaryInitialPreparationGrant(p) {
  const url = (kind,id) => `https://github.com/hynk-studio/augnes/pull/${p.pull_request}#${kind}-${id}`;
  return [ORDINARY_INITIAL_PREPARATION_GRANT,
    "Target: " + [p.schema,p.branch,p.base,p.head,p.tree,gitReviewTarget(p),p.inputs.inventory_sha256,p.inputs.identity_sha256,p.settlement.sha256,ORDINARY_INITIAL_PREPARATION].join(" / ") + ".",
    "Predecessor: " + p.prior_family_id + " / " + p.prior_attempt_id + " / " + p.prior_receipt_fingerprint + ".",
    "Delegation: " + url("issuecomment",p.commission.delegation.id) + "\nAcceptance: " + url("pullrequestreview",p.accepted.review.id),
    ORDINARY_INITIAL_PREPARATION_HISTORY,
    ORDINARY_INITIAL_LAUNCH_CONDITION,
    "Exactly one admitted deciding invocation total; reservation/interruption consumes it. No ordinal two, recovery or unchanged-target retry under this commission. Require fresh safe admission observations and complete planner-selected Full coverage of all 16 phases, separate fresh-process stock and independent result audit. A consumed failure is terminal under this commission; no replacement commission is implied."
  ].join("\n\n");
}
function ordinaryInitialAuthorityScope(p,review,grant) {
  return grant.body.replaceAll("\r\n","\n").trim() === ordinaryInitialPreparationGrant(p) &&
    [ORDINARY_INITIAL_PREPARATION,ORDINARY_INITIAL_PREPARATION_HISTORY,p.inputs.inventory_sha256,p.inputs.identity_sha256,p.settlement.sha256].every(value => review.body.includes(value));
}
const revisionCapabilities = new WeakMap();
const usesRevisionInventory = p => usesGitInventory(p) || isSerialAggregateRevision(p);
// These are separate evidence bases. Sharing one-use accounting must never
// turn a prospective timing decision into a demonstrated material repair.
const isSingleInvocationRevision = p => isMaterialSourceRevision(p) || isProspectiveRequalification(p);

// One call owns its validation and continuation. Nothing validated is exported
// as a reusable token or cached across calls. The transitive material/lineage
// reads are sealed before awaiting the real current observer and reread at use.
const revisionReadScope = new AsyncLocalStorage();
const fileIdentity = s => [s.dev, s.ino, s.mode, s.uid, s.gid, s.nlink, s.size, s.mtimeNs, s.ctimeNs].map(String);
function pathPresent(file) {
  try { lstatSync(file); return true; } catch (e) { if (e.code === "ENOENT") return false; throw e; }
}
function rememberRevisionFile(file, bytes) {
  const scope = revisionReadScope.getStore();
  if (!scope) return;
  const s = lstatSync(file, { bigint: true });
  if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1n || (s.mode & 0o022n) || realpathSync(file) !== file)
    throw fail("revision_validated_material_unsafe");
  const identity = { path: file, stat: fileIdentity(s), sha256: digest(bytes) };
  if (scope.files.has(file) && digest(scope.files.get(file)) !== digest(identity)) throw fail("revision_material_changed_during_validation");
  scope.files.set(file, identity);
}
function revisionDirectoryEntries(root) {
  const s = lstatSync(root, { bigint: true });
  if (!s.isDirectory() || s.isSymbolicLink() || realpathSync(root) !== root || (s.mode & 0o022n)) throw fail("attempt_unsafe_directory");
  const entries = readdirSync(root).sort(), scope = revisionReadScope.getStore();
  if (scope) {
    const identity = { path: realpathSync(root), stat: [s.dev, s.ino, s.mode, s.uid, s.gid].map(String), entries };
    if (scope.directories.has(root) && digest(scope.directories.get(root)) !== digest(identity)) throw fail("revision_material_changed_during_validation");
    scope.directories.set(root, identity);
  }
  return entries;
}
function afterRevisionValidation(observe, validate, finish) {
  const scope = { files: new Map(), directories: new Map(), absent: new Set(), evidence: new Map(),
    maintenance: { active: true, entries: new Map(), bytes: 0 } };
  let prepared;
  try { prepared = revisionReadScope.run(scope, validate); }
  finally {
    // Historical material may repeat during initial synchronous validation.
    // The observer and every continuation still reopen all maintenance data.
    scope.maintenance.active = false;
    scope.maintenance.entries.clear();
    scope.maintenance.bytes = 0;
  }
  if (prepared === false) return false;
  let consumed = false;
  const assertUnchanged = () => {
    for (const [file, expected] of scope.files) {
      const s = lstatSync(file, { bigint: true });
      if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1n || realpathSync(file) !== expected.path ||
          digest(fileIdentity(s)) !== digest(expected.stat) || digest(readFileSync(file)) !== expected.sha256)
        throw fail("revision_validated_material_changed");
    }
    for (const [root, expected] of scope.directories) {
      const s = lstatSync(root, { bigint: true });
      if (!s.isDirectory() || s.isSymbolicLink() || realpathSync(root) !== expected.path ||
          digest([s.dev,s.ino,s.mode,s.uid,s.gid].map(String)) !== digest(expected.stat) ||
          digest(readdirSync(root).sort()) !== digest(expected.entries)) throw fail("revision_validated_lineage_changed");
    }
    if ([...scope.absent].some(pathPresent)) throw fail("revision_validated_lineage_changed");
  };
  const complete = current => {
    if (consumed) throw fail("revision_validation_already_used");
    consumed = true;
    // Synchronous finish may read transitive originals after the observation.
    // Keep those reads in the same seal through the last pre-append boundary.
    return revisionReadScope.run(scope,()=>finish(prepared, current, assertUnchanged));
  };
  return typeof observe === "function" ? Promise.resolve().then(observe).then(complete) : complete(null);
}

// Closed qualification routes are historical evidence, never fresh authority.
// The pinned pre-retirement revision owns historical interpretation; this guard
// also catches a downgraded schema that still carries a retired kind or marker.
const RETIRED_QUALIFICATION_SCHEMAS = new Set([
  "augnes.local-canonical-source-correction.v3",
  "augnes.local-canonical-source-correction.v4",
  "augnes.local-canonical-source-correction.v5",
  "augnes.local-canonical-source-correction.v6",
  "augnes.local-canonical-closeout.v1",
  "augnes.local-canonical-closeout-continuation.v1",
  "augnes.local-canonical-operating-profile-succession.v1",
  "augnes.local-canonical-successor-budget-succession.v1",
]);
export function hasRetiredQualificationMarker(value) {
  return value?.receipt_version === 5 ||
    (Array.isArray(value?.phases) && value.phases.some(phase =>
      Array.isArray(phase?.browser_use) && phase.browser_use.some(use =>
        use?.contract === "augnes.local-canonical-browser-use.v3" || Object.hasOwn(use ?? {}, "browser_input_fingerprint")))) ||
    (Array.isArray(value?.inputs?.resources) && value.inputs.resources.some(resource =>
      resource !== null && typeof resource === "object" && (Object.hasOwn(resource, "browserBundle") || ["browser-bundle", "browser-binding", "browser-reference"].includes(resource.id)))) ||
    [value, value?.source_correction, value?.recovery, value?.attempt,
      value?.attempt?.source_correction, value?.attempt?.recovery, value?.inputs?.binding].some(record =>
    record !== null && typeof record === "object" && (
      RETIRED_QUALIFICATION_SCHEMAS.has(record.schema) ||
      Object.hasOwn(record.commission ?? {}, "reviewed_workload") ||
      ["augnes.local-canonical-browser-replacement.v1", "augnes.local-canonical-browser-authorization.v1"].includes(record.contract) ||
      record.kind === "browser_input_replacement" ||
      ["observer_repair", "corrected_timeout", "condition_requalification", "guide_cancellation_correction"].includes(record.kind) ||
      record.kind === "companion_readiness_timeout" ||
      record.kind === "operating_profile_efficiency" ||
      record.kind === "settled_successor_budget" ||
      (typeof record.kind === "string" && record.kind.startsWith("issue_1559_")) ||
      Object.keys(record).some(key => /^(?:closeout_|companion_timeout_)/u.test(key) ||
        ["profile_authority", "operating_profile_consumed", "budget_authority", "successor_budget_consumed",
          "observer_authority", "observer_repair_consumed", "timeout_authority", "corrected_timeout_consumed",
          "condition_authority", "condition_requalification_consumed", "guide_authority", "guide_correction_consumed",
          "browser_replacement", "browser_authority", "input_replacement_consumed", "browser_input_path", "browser_input_sha256",
          "browser_input", "browser_guard"].includes(key))
    ));
}

// Schema v7 is shared with the live reviewed_revision route. Retirement is
// identified above by the old route, not by its schema version. Dispatch is
// separate from evidence/authority validation: unknown corrections cannot fall
// through to ordinary or legacy receipt handling.
export function supportsSourceCorrection(proof) {
  return proof !== null && typeof proof === "object" && !Array.isArray(proof) && !hasRetiredQualificationMarker(proof) &&
    (!hasProspectiveRequalificationMarker(proof) || isProspectiveRequalification(proof)) &&
    (!Object.hasOwn(proof.commission ?? {},"preparation_revision") || isOrdinaryInitialPreparationRevision(proof) && !hasProspectiveRequalificationMarker(proof) &&
      !Object.hasOwn(proof.commission ?? {}, "source_revision")) &&
    (!hasReviewedIntegrationMarker(proof) || isReviewedIntegration(proof)) &&
    (!hasMaintenanceMarker(proof) || isMaintenance(proof) && !Object.hasOwn(proof,"maintenance_authority") && !Object.hasOwn(proof,"evidence_kind")) &&
    (!hasImprovementMarker(proof) || isImprovement(proof) && !Object.hasOwn(proof,"improvement_authority") && !Object.hasOwn(proof,"evidence_kind")) && (
    proof.schema === "augnes.local-canonical-source-correction.v1" ||
    (proof.schema === "augnes.local-canonical-source-correction.v2" && ["source_revision", "verifier_correction", "accepted_main_integration", "behavior_preserving_improvement", "prospective_maintenance"].includes(proof.kind)) ||
    isReviewedRevision(proof) || validInterruptionProof(proof));
}


function directory(parent, name) {
  const target = path.join(parent, name);
  try { mkdirSync(target, { mode: 0o700 }); } catch (e) { if (e.code !== "EEXIST") throw e; }
  const s = lstatSync(target);
  if (!s.isDirectory() || s.isSymbolicLink() || realpathSync(target) !== target || (s.mode & 0o022)) throw fail("attempt_unsafe_directory");
  return target;
}
function read(file, maximum = 64 * 1024) {
  const s = lstatSync(file);
  if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1 || s.size > maximum) throw fail("attempt_unsafe_record");
  const bytes = readFileSync(file);
  rememberRevisionFile(file, bytes);
  return JSON.parse(bytes.toString("utf8"));
}
function append(root, name, value) {
  const publish = () => writeFileSync(path.join(root, name), JSON.stringify(value) + "\n", { flag: "wx", mode: 0o600 });
  return name === "correction-successor.json" ? underFamilyMutation(root, publish) : publish();
}

// Family lives at the physical anchor, keyed by repository and branch (not
// commit, wrapper process or checkout). There is no CLI family-id reset knob.
export function beginAttempt(options) {
  if (options.interruption) return beginInterruptedSuccessor(options);
  if ([options.sourceCorrection, options.recoveryProof].some(proof => hasInterruptionMarker({source_correction:proof})))
    throw fail("interruption_requires_separate_admission");
  return afterRevisionValidation(options.observeRevision, () => prepareAttempt(options), (finish, current, check) => finish(current, check));
}

// Corrections can repair a missing executable or choose another checkout.
// The admitted observation and phase inventory still identify the same work.
function macScopeDigest(binding) {
  if (binding?.mac_requirement_sha256 === undefined) return null;
  if (!sha(binding.mac_requirement_sha256) || !Array.isArray(binding.phase_environment_fingerprints) ||
      !binding.phase_environment_fingerprints.length) throw fail("attempt_mac_scope_invalid");
  return digest({ requirement: binding.mac_requirement_sha256, phase_ids: binding.phase_environment_fingerprints.map(row => row.id) });
}

// A separately delegated correction admits one exact successor on the same
// ledger. Its ordinal includes every earlier reservation, including failures.
export function assertCorrectionTask(prior, spent, task, proof, previous, predecessorPr = null) {
  const samePr = prior ? task?.pull_request === prior.pull_request && !predecessorPr :
    predecessorPr?.pull_request === task?.pull_request &&
    predecessorPr?.head === previous?.head && predecessorPr?.branch === previous?.branch &&
    predecessorPr?.source === "github-associated-pull-request" && predecessorPr?.repository === "hynk-studio/augnes";
  if (!samePr || !task || task.scope !== "exact" ||
      task.maximum_total_attempts !== spent + 1 || proof?.schema !== "augnes.local-canonical-source-correction.v2" ||
      !["source_revision", "verifier_correction", "accepted_main_integration"].includes(proof.kind) ||
      !eligibleInterruptionPredecessor({source_correction:proof}))
    throw fail("verification_correction_task_invalid");
}

function beginInterruptedSuccessor({anchorRoot, repositoryRoot, checkoutOwner, branch, head, tree, runId, contractFingerprint,
  inputContract, acceptedMain, interruption, assertCurrent, recoveryProof, sourceCorrection, observeRevision}) {
  const { proof, observation } = interruption;
  if (sourceCorrection || recoveryProof || observeRevision || branch !== null || typeof assertCurrent !== "function" ||
      !validInterruptionProof(proof) || !/^[A-Za-z0-9_-]{1,160}$/u.test(runId) ||
      proof.head !== head || proof.tree !== tree || proof.base !== acceptedMain) throw fail("interruption_target_mismatch");
  const grant = assertInterruptionAuthorization(proof, observation);
  assertInputContractBinding(inputContract, contractFingerprint);
  const bound = inputContract.snapshot().binding;
  const macScope = macScopeDigest(bound);
  if (bound.head !== head || bound.tree !== tree || (bound.selection_sha256 ?? null) !== proof.selection_sha256 ||
      digest(bound.phase_environment_fingerprints?.map(row => row.id) ?? null) !== digest(proof.phase_ids))
    throw fail("interruption_plan_mismatch");
  const boundary = () => {
    assertCheckoutVerificationOwnership(checkoutOwner, repositoryRoot);
    if (assertCurrent()?.then) throw fail("revision_boundary_must_be_synchronous");
    assertInputContractBinding(inputContract, contractFingerprint);
  };
  boundary();
  const lineage = {anchorRoot, repositoryRoot, branch:proof.branch};
  let history = inspectAttemptHistory(lineage);
  if (history.reservation_copy_missing) {
    const previousRoot = path.join(anchorRoot, ".augnes-local-verification", "families", history.previous.source_correction.prior_family_id);
    const candidateRoot = path.join(anchorRoot, ".augnes-local-verification", "families", history.family_id);
    restoreInterruptionMirror(previousRoot, candidateRoot, history.previous);
    history = inspectAttemptHistory(lineage);
  }
  if (history.family_id !== proof.prior_family_id || history.number !== proof.prior_number || history.attempt_id !== proof.prior_attempt_id ||
      history.consumed_attempts !== proof.consumed_attempts || history.prior_reservation_sha256 !== proof.prior_reservation_sha256 ||
      history.restricted_history || (grant && history.used_grants.includes(grant.grant_id)) || history.completion_present)
    throw fail("interruption_latest_unsettled_required");
  const artifact = directory(anchorRoot, ".augnes-local-verification"), families = directory(artifact, "families");
  const familyId = candidateFamilyId(proof.branch, proof), root = directory(families, familyId);
  if (readdirSync(root).length) throw fail("attempt_candidate_superseded");
  const consumerCommitment = prepareInterruptionConsumerSettlement({repositoryRoot, checkoutOwner, runId});
  const record = {contract:ATTEMPT_CONTRACT, family_id:familyId, attempt_id:runId, number:1, branch:proof.branch,
    head, tree, contract_fingerprint:contractFingerprint, started_at:new Date().toISOString(),
    ...(bound.selection_sha256 ? {selection_sha256:bound.selection_sha256} : {}),
    ...(macScope ? {mac_scope_sha256:macScope} : {}),
    ...(consumerCommitment ? {consumer_settlement_sha256:consumerCommitment} : {}),
    prior_attempt_id:history.attempt_id, prior_receipt_fingerprint:null, recovery:null,
    source_correction:structuredClone(proof), ...(grant ? {interruption_grant:structuredClone(grant)} : {}), budget:{initial:1,recovery:0}};
  interruptionReservation({anchorRoot, repositoryRoot, root:path.join(families,history.family_id), candidateRoot:root,
    proof, observation, previous:history.previous, spent:history.consumed_attempts, task:history.verification_task, record, assertCurrent:boundary,
    pinEvidence: () => pinVerificationEvidence({root:repositoryRoot, checkoutOwner, runId, reason:"attempt_family"})});
  const capability = Object.freeze({...record});
  capabilities.set(capability, {root, repositoryRoot, checkoutOwner, record, dependencyPrerequisites:null, inputContract, correctionFingerprint:digest(proof)});
  return capability;
}

const isAcceptedMainIntegration = proof => proof?.schema === "augnes.local-canonical-source-correction.v2" && proof.kind === "accepted_main_integration";
export const isReviewedIntegration = proof => isAcceptedMainIntegration(proof) && proof.integration_case === "reviewed";
export const REVIEWED_INTEGRATION_DELIVERY = "accounted-verifier-chain-v1";
export const isAdoptedFixtureMerge = proof => isReviewedIntegration(proof) &&
  proof.integration?.delivery_revision === ADOPTED_FIXTURE_MERGE &&
  [ORDINARY_WATCHDOG_INTEGRATION, COMPANION_MATRIX_INTEGRATION].includes(proof.integration.predecessor_basis);
const isAccountedReviewedIntegration = proof => isReviewedIntegration(proof) &&
  proof.integration?.delivery_revision === REVIEWED_INTEGRATION_DELIVERY;
export const isOrdinaryWatchdogIntegration = proof => (isAccountedReviewedIntegration(proof) || isAdoptedFixtureMerge(proof)) &&
  proof.integration?.predecessor_basis === ORDINARY_WATCHDOG_INTEGRATION;
const isCompanionMatrixIntegration = proof => (isAccountedReviewedIntegration(proof) || isAdoptedFixtureMerge(proof)) &&
  proof.integration.predecessor_basis === COMPANION_MATRIX_INTEGRATION;
const isWatchdogIntegration = proof => isOrdinaryWatchdogIntegration(proof) || isCompanionMatrixIntegration(proof);
export const hasReviewedIntegrationMarker = value => [value,value?.source_correction,value?.attempt,value?.attempt?.source_correction]
  .some(v => v && (Object.hasOwn(v,"integration_case") || Object.hasOwn(v,"integration_authority") ||
    ["delivery_revision","adjustments","adjustment_delta_sha256","correction_chain","predecessor_basis"].some(key=>Object.hasOwn(v.integration??{},key))));
const followsSuccessfulMaintenance = (prior, completion, proof) =>
  isAcceptedMainIntegration(proof) && validMaintenanceAttempt(prior) &&
  completion.disposition === "completed_success" && completion.cleanup_complete === true;

// This is only a shape/ledger screen. The integration reader below also replays
// the original proof, authenticated records, complete Full and retained stock.
const integrationRevisionBasis = (priorProof, proof) => isMaterialSourceRevision(priorProof) ||
  isAccountedReviewedIntegration(proof) && isProspectiveRequalification(priorProof) && validProspectiveRequalificationOwner(priorProof);
const followsSuccessfulReviewedIntegration = (prior, completion, proof) =>
  isReviewedIntegration(proof) && integrationRevisionBasis(prior?.source_correction,proof) &&
  validReviewedRevisionAttempt(prior) && prior.source_correction.commission.ordinal === 1 &&
  prior.source_correction.commission.maximum_invocations === 1 &&
  completion?.contract === ATTEMPT_CONTRACT && completion.attempt_id === prior.attempt_id &&
  completion.disposition === "completed_success" && completion.cleanup_complete === true &&
  completion.infrastructure_code === null;

// A selected ordinary watchdog failure is negative evidence, not recovery or
// functional RED. The integration reader replays its full evidence below.
const followsOrdinaryWatchdogIntegration = (prior, completion, proof) =>
  isOrdinaryWatchdogIntegration(proof) && prior?.contract === ATTEMPT_CONTRACT && prior.number === 1 &&
  prior.source_correction === null && prior.recovery === null &&
  prior.prior_attempt_id === null && prior.prior_receipt_fingerprint === null &&
  completion?.contract === ATTEMPT_CONTRACT && completion.attempt_id === prior.attempt_id &&
  completion.disposition === "product_failure" && completion.cleanup_complete === true && completion.infrastructure_code === null;

function followsWatchdogIntegration(prior, completion, proof) {
  if (!isCompanionMatrixIntegration(proof)) return followsOrdinaryWatchdogIntegration(prior, completion, proof);
  const correction = prior?.source_correction;
  return prior?.contract === ATTEMPT_CONTRACT && prior.number === 1 && prior.recovery === null &&
    prior.prior_attempt_id === null && prior.prior_receipt_fingerprint === null &&
    correction?.schema === "augnes.local-canonical-source-correction.v2" && correction.kind === "source_revision" &&
    correction.head === prior.head && correction.tree === prior.tree && correction.branch === prior.branch &&
    completion?.contract === ATTEMPT_CONTRACT && completion.attempt_id === prior.attempt_id &&
    completion.disposition === "product_failure" && completion.cleanup_complete === true && completion.infrastructure_code === null;
}

// Shape screen only: the maintenance reader below replays the exact incident,
// original integration proof, authenticated records and physical predecessor.
const followsFailedIntegrationMaintenance = (prior, completion, proof) =>
  (isFailedIntegrationFixture(proof) && completion?.disposition === "product_failure" ||
    followsReproducedRootLayout(proof,prior,completion)) && validReviewedIntegrationAttempt(prior) &&
  completion?.contract === ATTEMPT_CONTRACT && completion.attempt_id === prior.attempt_id &&
  completion.cleanup_complete === true && completion.infrastructure_code === null;

const followsFailedReaderMaintenance = (prior,completion,proof) =>
  (isFailedMaintenanceReader(proof) && isFailedIntegrationFixture(prior?.source_correction) ||
    isMaintenanceAggregateAllowance(proof) && (isFailedMaintenanceReader(prior?.source_correction)||isMaintenanceAggregateAllowance(prior?.source_correction))) && validMaintenanceAttempt(prior) &&
  completion?.contract === ATTEMPT_CONTRACT && completion.attempt_id === prior.attempt_id &&
  completion.disposition === "product_failure" && completion.cleanup_complete === true && completion.infrastructure_code === null;
const followsSelectedMaintenance = (prior,completion,proof) =>
  followsFailedIntegrationMaintenance(prior,completion,proof) || followsFailedReaderMaintenance(prior,completion,proof);

const historicalGrant = attempt => {
  const a=attempt.integration_authority?.observations??attempt.maintenance_authority?.observations??attempt.improvement_authority?.observations;
  const grant=a?.prospective_grant??attempt.revision_authority?.execution_commission;
  return grant ? {kind:attempt.source_correction.kind,family_id:attempt.family_id,attempt_id:attempt.attempt_id,head:attempt.head,
    grant:structuredClone(grant),acceptance:structuredClone(a?.accepted_integration??a?.accepted_maintenance??a?.accepted_improvement??attempt.revision_authority.accepted_revision),
    commission:structuredClone(attempt.source_correction.commission??null),budget:structuredClone(attempt.budget),consumed:1} : null;
};

// The same eligibility reader as admission, without an edge, attempt, ownership
// lease or capability. This does not authenticate the review or grant execution.
export function prepareAcceptedMainIntegrationCandidate({anchorRoot,repositoryRoot,proof,acceptedMain,runtimeInputs=null,live=null}) {
  if (!isAcceptedMainIntegration(proof)) throw fail("candidate_integration_unproven");
  return afterRevisionValidation(typeof live === "function" ? live : null, () => {
    const tip = reconstructAttemptTip({anchorRoot,repositoryRoot,branch:proof.branch});
    const root=path.join(anchorRoot,".augnes-local-verification/families",tip.family_id);
    const material=followsSuccessfulReviewedIntegration(read(path.join(root,`attempt-${tip.number}.json`)),read(path.join(root,`completion-${tip.number}.json`)),proof);
    if (tip.family_id !== proof.prior_family_id || tip.number !== proof.prior_number || tip.attempt_id !== proof.prior_attempt_id || tip.reviewed_revision_consumed && !material || tip.improvement_consumed)
      throw fail("attempt_latest_tip_required");
    if(material && proof.authorization && tip.revision_grants.includes(proof.authorization.grant_comment_id))throw fail("integration_grant_reused");
    return prepareSourceCorrection({anchorRoot,repositoryRoot,branch:proof.branch,head:proof.head,tree:proof.tree,
      proof,acceptedMain,reserve:false,preparing:true});
  }, (finish, current, check) => {
    finish({assertCurrent:check,revisionInputs:runtimeInputs,revisionLive:typeof live === "function" ? current : live});
    const review=readCandidateReview(path.join(repositoryRoot,proof.local_relative_path),proof);
    const prepared=isReviewedIntegration(proof)&&(review.material_predecessor||review.revision_predecessor||review.ordinary_watchdog_predecessor||review.companion_matrix_predecessor)?{preparation_sha256:review.preparation.sha256,runtime_inputs_sha256:digest(runtimeInputs),
      inventory_sha256:(typeof live === "function" ? current : live).inventory,
      commitment:digest({target:integrationTarget(proof),preparation_sha256:review.preparation.sha256})}:{};
    return {eligible_evidence:true,authorized:false,reserved:false,head:proof.head,tree:proof.tree,
      accepted_main:acceptedMain,predecessor:proof.prior_receipt_fingerprint,
      budget:isReviewedIntegration(proof)?proof.budget:{initial:1,recovery:1},
      ...(isReviewedIntegration(proof)?{missing:["authenticated_candidate_acceptance","prospective_explicit_budget_commission"]}:{}),...prepared};
  });
}

function prepareAttempt({ anchorRoot, repositoryRoot, checkoutOwner, branch, head, tree, runId, contractFingerprint, inputContract = null, recoveryProof = null, sourceCorrection = null, acceptedMain = null, task = null, predecessorPr = null, revisionAuthorization = null, revisionInputs = null, revisionLive = null, observeRevision = null, assertCurrent = null, ...retiredOptions }) {
  if (["browserReplacement", "browserAuthorization", "browserLive", "observerAuthorization", "timeoutAuthorization", "conditionAuthorization", "guideAuthorization"].some(key => Object.hasOwn(retiredOptions, key))) throw fail("qualification_route_retired");
  assertCheckoutVerificationOwnership(checkoutOwner, repositoryRoot);
  if (hasRetiredQualificationMarker(sourceCorrection) || hasRetiredQualificationMarker(recoveryProof)) throw fail("qualification_route_retired");
  if (hasReviewedIntegrationMarker(sourceCorrection) && !isReviewedIntegration(sourceCorrection) || hasReviewedIntegrationMarker(recoveryProof)) throw fail("integration_mixed_route");
  if (hasMaintenanceMarker(sourceCorrection) && !isMaintenance(sourceCorrection) || hasMaintenanceMarker(recoveryProof)) throw fail("maintenance_mixed_route");
  if (hasImprovementMarker(sourceCorrection) && !isImprovement(sourceCorrection) || hasImprovementMarker(recoveryProof)) throw fail("improvement_mixed_route");
  if (!branch || !/^[0-9a-f]{40}$/u.test(head) || !/^[0-9a-f]{40}$/u.test(tree) || !sha(contractFingerprint)) throw fail("attempt_identity_invalid");
  if ([recoveryProof, sourceCorrection].filter(Boolean).length > 1) throw fail("attempt_mixed_successor_kind");
  const familyId = candidateFamilyId(branch, sourceCorrection);
  const artifact = directory(anchorRoot, ".augnes-local-verification");
  const initialRoot = path.join(artifact,"families",candidateFamilyId(branch));
  if (pathPresent(initialRoot)) {
    const currentTip = inspectAttemptHistory({anchorRoot,repositoryRoot,branch});
    if (task && sourceCorrection) {
      if (!currentTip.completion_present || currentTip.restricted_history) throw fail("verification_correction_predecessor_invalid");
      assertCorrectionTask(currentTip.verification_task, currentTip.consumed_attempts, task, sourceCorrection, currentTip.previous, predecessorPr);
    } else if (predecessorPr) {
      throw fail("verification_correction_task_invalid");
    } else {
      assertTaskCapacity(currentTip.verification_task, currentTip.consumed_attempts);
      if (task) throw fail("verification_task_already_started");
    }
    if (currentTip.improvement_consumed && !isMaintenance(sourceCorrection)) throw fail("improvement_terminal");
    // Eligibility is checked against the immutable successful predecessor below;
    // selecting this kind alone cannot reopen a spent maintenance commission.
    if (currentTip.maintenance_consumed && !isMaintenance(sourceCorrection) && !isAcceptedMainIntegration(sourceCorrection)) throw fail("maintenance_terminal");
  }
  if (sourceCorrection && read(path.join(anchorRoot, ".augnes-local-verification", "families", sourceCorrection.prior_family_id, `attempt-${sourceCorrection.prior_number}.json`)).branch !== branch) throw fail("source_correction_predecessor_invalid");
  if (sourceCorrection) {
    const tip = reconstructAttemptTip({ anchorRoot, repositoryRoot, branch });
    const proof = sourceCorrection;
    const revision = isReviewedRevision(sourceCorrection);
    if (tip.family_id !== proof.prior_family_id || tip.number !== proof.prior_number || tip.attempt_id !== proof.prior_attempt_id ||
          (revision ? !revisionFollows(proof, tip.reviewed_revision_consumed ?? 0, tip.revision_commission, tip.revision_grants ?? [],
            read(path.join(anchorRoot,".augnes-local-verification/families",tip.family_id,`attempt-${tip.number}.json`)).source_correction?.commission?.maximum_invocations) :
          tip.reviewed_revision_consumed && !followsSuccessfulReviewedIntegration(
            read(path.join(anchorRoot,".augnes-local-verification/families",tip.family_id,`attempt-${tip.number}.json`)),
            read(path.join(anchorRoot,".augnes-local-verification/families",tip.family_id,`completion-${tip.number}.json`)),proof) && !followsSelectedMaintenance(
            read(path.join(anchorRoot,".augnes-local-verification/families",tip.family_id,`attempt-${tip.number}.json`)),
            read(path.join(anchorRoot,".augnes-local-verification/families",tip.family_id,`completion-${tip.number}.json`)),proof))) throw fail("attempt_latest_tip_required");
    if(isReviewedIntegration(proof) && tip.revision_grants?.includes(proof.authorization?.grant_comment_id))throw fail("integration_grant_reused");
    if(isSelectedMaintenanceIncident(proof) && tip.historical_grants?.some(row=>row.grant.id===proof.authorization?.grant_comment_id))throw fail("maintenance_grant_reused");
  }
  if (isReviewedIntegration(sourceCorrection) && (typeof observeRevision !== "function" || typeof assertCurrent !== "function" || recoveryProof)) throw fail("integration_authenticated_authority_required");
  if (observeRevision && (!(isReviewedIntegration(sourceCorrection) || isReviewedRevision(sourceCorrection) || isImprovement(sourceCorrection) || isMaintenance(sourceCorrection)) || typeof observeRevision !== "function" || typeof assertCurrent !== "function")) throw fail("revision_observer_invalid");
  if ((requiresPreparedEligibility(sourceCorrection) || isReproducedRootLayout(sourceCorrection)) && inputContract === null) throw fail("input_contract_owner_invalid");
  if (inputContract !== null) assertInputContractBinding(inputContract, contractFingerprint);
  const frozenBinding = inputContract?.snapshot().binding;
  const selectionHash = frozenBinding?.selection_sha256 ?? null;
  const macScope = macScopeDigest(frozenBinding);
  if (task && (recoveryProof || !inputContract)) throw fail("verification_task_initial_required");
  const taskRecord = task && verificationTask({ ...task, branch, base:acceptedMain, head, tree, selection_sha256:selectionHash,
    phase_ids:inputContract.snapshot().binding.phase_environment_fingerprints.map(phase => phase.id) }, task.scope);
  if (task && digest(taskRecord) !== digest(task)) throw fail("verification_task_target_mismatch");
  if (selectionHash !== null && !sha(selectionHash)) throw fail("attempt_selection_invalid");
  const binding = digest({ sourceCorrection, branch, head, tree, acceptedMain, revisionInputs });
  let dependencyPrerequisites = null;
  if (predecessorPr && (!taskRecord || !sourceCorrection || !pathPresent(initialRoot))) throw fail("verification_correction_task_invalid");
  const correction = sourceCorrection ? prepareSourceCorrection({ anchorRoot, repositoryRoot, branch, head, tree, proof: sourceCorrection, acceptedMain, reserve: true,
    delegatedCorrection: Boolean(taskRecord),
    retainDependencyPrerequisites: value => { dependencyPrerequisites = structuredClone(value); } }) : null;
  if (isReviewedIntegration(sourceCorrection) || isReviewedRevision(sourceCorrection) || isImprovement(sourceCorrection) || isMaintenance(sourceCorrection)) {
    const candidate = path.join(artifact,"families",familyId);
    if (pathPresent(candidate)) {
      if (isReviewedIntegration(sourceCorrection) || isImprovement(sourceCorrection) || isMaintenance(sourceCorrection) || revisionDirectoryEntries(candidate).length) throw fail("attempt_candidate_superseded");
    } else revisionReadScope.getStore()?.absent.add(candidate);
  }
  return (current, assertUnchanged) => {
  if (digest({ sourceCorrection, branch, head, tree, acceptedMain, revisionInputs }) !== binding) throw fail("source_correction_identity_invalid");
  assertCheckoutVerificationOwnership(checkoutOwner, repositoryRoot);
  if (observeRevision) {
    if (!current || !Object.hasOwn(current,"authorization") || !Object.hasOwn(current,"live")) throw fail("revision_observer_invalid");
    revisionAuthorization = current.authorization;
    revisionLive = current.live;
  }
  const historicalCommission = isReviewedRevision(sourceCorrection) || isReviewedIntegration(sourceCorrection) ||
    (isMaintenance(sourceCorrection) && Object.hasOwn(sourceCorrection, "incident_case"));
  const boundary = () => {
    assertCheckoutVerificationOwnership(checkoutOwner, repositoryRoot);
    if (assertCurrent?.()?.then) throw fail("revision_boundary_must_be_synchronous");
    assertCheckoutVerificationOwnership(checkoutOwner, repositoryRoot);
    if (historicalCommission) {
      const records = revisionAuthorization?.observations;
      const currentMain = revisionCapabilities.get(revisionAuthorization)?.currentMain ??
        revisionAuthorization?.records?.pull_request?.base?.sha;
      assertExistingLegacyGrant(repositoryRoot, currentMain,
        (records?.execution_commission ?? records?.prospective_grant)?.timestamp);
    }
    assertUnchanged();
  };
  if ((isReviewedIntegration(sourceCorrection) || isImprovement(sourceCorrection) || isMaintenance(sourceCorrection)) && Buffer.byteLength(JSON.stringify({contract:ATTEMPT_CONTRACT,family_id:familyId,attempt_id:runId,number:1,branch,head,tree,
      contract_fingerprint:contractFingerprint,started_at:new Date().toISOString(),prior_attempt_id:null,prior_receipt_fingerprint:null,recovery:null,source_correction:sourceCorrection,
      [isReviewedIntegration(sourceCorrection)?"integration_authority":"improvement_authority"]:{observations:revisionAuthorization?.observations,records:revisionAuthorization?.records},budget:{initial:1,recovery:0}}))+1>64*1024)
    throw fail("improvement_attempt_unbounded");
  if (correction) correction({ revisionAuthorization, revisionInputs, revisionLive, assertCurrent: boundary });
  else boundary();
  const root = directory(directory(artifact, "families"), familyId);
  const entries = readdirSync(root);
  if (entries.some(name => !/^(attempt|completion)-[12]\.json$/u.test(name) && name !== "correction-successor.json")) throw fail("attempt_unknown_record");
  const previous = entries.includes("attempt-1.json") ? read(path.join(root, "attempt-1.json")) : null;
  let number = 1, prior = null;
  if (previous) {
    if (task) throw fail("verification_task_already_started");
    const tip = reconstructAttemptTip({ anchorRoot, repositoryRoot, branch });
    if (tip.family_id !== familyId || tip.reviewed_revision_consumed) throw fail("attempt_candidate_superseded");
    if (entries.includes("correction-successor.json")) throw fail("attempt_candidate_superseded");
    if (entries.includes("attempt-2.json") || !entries.includes("completion-1.json") || isInterruptedSuccessor(previous.source_correction))
      throw fail("attempt_budget_or_unsettled");
    if ((previous.selection_sha256 ?? null) !== selectionHash) throw fail("attempt_recovery_selection_changed");
    if ((previous.mac_scope_sha256 ?? null) !== macScope) throw fail("attempt_recovery_mac_scope_changed");
    prior = read(path.join(root, "completion-1.json"));
    if (prior.attempt_id !== previous.attempt_id || prior.disposition !== "infrastructure_interruption" || prior.cleanup_complete !== true ||
        previous.head !== head || previous.tree !== tree || !sha(prior.receipt_fingerprint) ||
        !validRecoveryProof(recoveryProof, prior)) throw fail("attempt_recovery_not_supported");
    number = 2;
  } else if (recoveryProof || entries.length) throw fail("attempt_missing_predecessor");
  const consumerCommitment = eligibleInterruptionPredecessor({source_correction:sourceCorrection})
    ? prepareInterruptionConsumerSettlement({repositoryRoot,checkoutOwner,runId}) : null;
  const record = { contract: ATTEMPT_CONTRACT, family_id: familyId, attempt_id: runId, number, branch,
    ...(taskRecord ? { verification_task:taskRecord } : {}),
    ...(predecessorPr ? { predecessor_pr:predecessorPr } : {}),
    ...(consumerCommitment ? {consumer_settlement_sha256:consumerCommitment} : {}),
    head, tree, contract_fingerprint: contractFingerprint, started_at: new Date().toISOString(),
    ...(selectionHash ? { selection_sha256: selectionHash } : {}),
    ...(macScope ? {mac_scope_sha256:macScope} : {}),
    prior_attempt_id: prior?.attempt_id ?? null, prior_receipt_fingerprint: prior?.receipt_fingerprint ?? null,
    recovery: number === 2 ? recoveryProof : null, source_correction: sourceCorrection,
    ...(isReviewedRevision(sourceCorrection) ? { revision_authority: revisionAuthorization.observations } : {}),
    ...(isMaintenance(sourceCorrection) ? { maintenance_authority: {observations:revisionAuthorization.observations,records:revisionAuthorization.records} } : {}),
    ...(isImprovement(sourceCorrection) ? { improvement_authority: {observations:revisionAuthorization.observations,records:revisionAuthorization.records} } : {}),
    ...(isReviewedIntegration(sourceCorrection) ? {integration_authority:{observations:revisionAuthorization.observations,records:revisionAuthorization.records}} : {}),
    budget: { initial: 1, recovery: isReviewedIntegration(sourceCorrection) || isReviewedRevision(sourceCorrection) || isImprovement(sourceCorrection) || isMaintenance(sourceCorrection) ? 0 : 1 } };
  pinVerificationEvidence({root:repositoryRoot, checkoutOwner, runId, reason:"attempt_family"});
  append(root, `attempt-${number}.json`, record);
  const capability = Object.freeze({ ...record });
  capabilities.set(capability, { root, repositoryRoot, checkoutOwner, record,
    dependencyPrerequisites, inputContract, correctionFingerprint: digest(sourceCorrection) });
  return capability;
  };
}

// Only an admitted attempt can supply the immutable focused prerequisite to
// its registered preparation. This capability is invocation-local; a label,
// proof argument or caller-provided observation cannot acquire it.
export function prepareAttemptDependencies(attempt, { repositoryRoot, inputs, phaseId }) {
  const current = capabilities.get(attempt);
  if (!current || current.repositoryRoot !== repositoryRoot || current.inputContract !== inputs ||
      digest(attempt.source_correction) !== current.correctionFingerprint) throw fail("attempt_dependency_owner_invalid");
  assertCheckoutVerificationOwnership(current.checkoutOwner, repositoryRoot);
  assertInputContractBinding(inputs, attempt.contract_fingerprint);
  const prerequisite = current.dependencyPrerequisites?.observations.find(value => value.phase_id === phaseId) ?? null;
  if (current.dependencyPrerequisites?.process_umask !== undefined &&
      current.dependencyPrerequisites.process_umask !== process.umask()) throw fail("revision_dependency_process_settings_changed");
  return inputs.prepareDependencies({ repositoryRoot, phaseId, prerequisite });
}

export function validRecoveryProof(proof, prior) {
  return !hasProspectiveRequalificationMarker(proof) && proof?.schema === "augnes.local-canonical-infrastructure-repair.v1" &&
    proof.prior_attempt_id === prior.attempt_id && proof.prior_receipt_fingerprint === prior.receipt_fingerprint &&
    proof.cause === "child_spawn_failure" && proof.observed_code === prior.infrastructure_code &&
    ["ENOENT", "EAGAIN", "EMFILE", "ENFILE", "ENOSPC"].includes(proof.observed_code) &&
    typeof proof.remedy === "string" && /^[a-z0-9_-]{1,80}$/u.test(proof.remedy) &&
    sha(proof.evidence_sha256) && proof.probe?.exit_status === 0 && proof.probe?.cleanup_complete === true &&
    sha(proof.probe?.artifact_sha256) && Number.isFinite(Date.parse(proof.probe?.finished_at)) &&
    Date.parse(proof.probe.finished_at) > Date.parse(prior.finished_at) && proof.scope === "task_owned";
}

export function finishAttempt(capability, { receiptFingerprint, disposition, cleanupComplete, infrastructureCode = null }) {
  const state = capabilities.get(capability);
  if (!state || !sha(receiptFingerprint)) throw fail("attempt_capability_invalid");
  // The executor has settled and released its resource lease before finalizing
  // a receipt. This in-process capability only appends that attempt's completion;
  // it cannot acquire resources or alter any earlier record.
  if (realpathSync(state.root) !== state.root || !lstatSync(state.root).isDirectory()) throw fail("attempt_unsafe_directory");
  const original = read(path.join(state.root, `attempt-${state.record.number}.json`));
  if (JSON.stringify(original) !== JSON.stringify(state.record)) throw fail("attempt_record_changed");
  const terminal = { contract: ATTEMPT_CONTRACT,
    attempt_id: state.record.attempt_id, receipt_fingerprint: receiptFingerprint, disposition,
    cleanup_complete: cleanupComplete, infrastructure_code: infrastructureCode, finished_at: new Date().toISOString() };
  const publish = () => append(state.root, `completion-${state.record.number}.json`, terminal);
  if (eligibleInterruptionPredecessor(state.record)) {
    try { underFamilyMutation(state.root, publish, 5000); }
    catch (error) {
      // Production writes the genuine run receipt before calling finishAttempt.
      // Its presence already excludes interruption admission. Preserve a real
      // completion even when a very slow observer still holds the family lock.
      if (error.code !== "attempt_family_mutation_busy") throw error;
      const originalFile = path.join(state.repositoryRoot, ".augnes-local-verification", "receipts", state.record.attempt_id + ".json");
      const receipt = read(originalFile, 16 * 1024 * 1024);
      if (!verifyReceiptIntegrity(receipt) || receipt.integrity.content_fingerprint !== receiptFingerprint ||
          receipt.run?.id !== state.record.attempt_id || digest(receipt.attempt) !== digest(state.record)) throw error;
      publish();
    }
  } else publish();
  capabilities.delete(capability);
}

export function readRecoveryProof(file) {
  const proof = read(file);
  if (hasInterruptionMarker({source_correction:proof})) throw fail("interruption_requires_separate_admission");
  if (hasProspectiveRequalificationMarker(proof)) throw fail("prospective_requalification_mixed_route");
  if (hasMaintenanceMarker(proof)) throw fail("maintenance_mixed_route");
  if (hasImprovementMarker(proof)) throw fail("improvement_mixed_route");
  if (hasRetiredQualificationMarker(proof)) throw fail("qualification_route_retired");
  if (hasReviewedIntegrationMarker(proof)) throw fail("integration_mixed_route");
  for (const [key, expected] of [["cause_artifact", proof.evidence_sha256], ["probe_artifact", proof.probe?.artifact_sha256]]) {
    const name = proof[key];
    if (typeof name !== "string" || !/^[a-z0-9_-]+\.json$/u.test(name) || !sha(expected)) throw fail("attempt_repair_evidence_missing");
    const artifact = path.join(path.dirname(file), name);
    read(artifact); // type/link/size checks before hashing
    if (digest(readFileSync(artifact)) !== expected) throw fail("attempt_repair_evidence_changed");
  }
  const cause = read(path.join(path.dirname(file), proof.cause_artifact));
  const probe = read(path.join(path.dirname(file), proof.probe_artifact));
  if (cause.prior_receipt_fingerprint !== proof.prior_receipt_fingerprint || cause.spawn_error_code !== proof.observed_code ||
      probe.exit_code !== 0 || probe.timed_out !== false || probe.cancelled !== false || probe.cleanup_completed !== true ||
      probe.remaining_owned_processes !== 0 || probe.streams_closed !== true || probe.termination_reason !== "natural_exit") throw fail("attempt_repair_evidence_invalid");
  return proof;
}

export function inspectAttemptRecords(options) {
  const refused = error => {
    if (error?.code === "receipt_interruption_conflicting_product_failure") options.onInterruptionConflict?.(error.code);
    return false;
  };
  if (usesGeneratedStockWitness(options.receipt?.attempt?.source_correction) && !verifyReceiptIntegrity(options.receipt)) return false;
  try {
    let historicalPrefix = false;
    const observer = typeof options.observeRevision === "function" ? () => historicalPrefix ? null : options.observeRevision() : null;
    const result = afterRevisionValidation(observer, () => prepareAttemptInspection({...options,markHistoricalPrefix:()=>{historicalPrefix=true;}}),
      (finish, current, check) => typeof finish === "function" ? finish(current, check) : finish);
    return result?.then ? result.catch(refused) : result;
  } catch (error) { return refused(error); }
}

function prepareAttemptInspection({ anchorRoot, repositoryRoot = anchorRoot, receipt, interruptionAuthorization = null, revisionAuthorization = null, revisionInputs = null, revisionLive = null, observeRevision = null, assertCurrent = null, gitCurrentStockContract = null, markHistoricalPrefix = () => {}, onHistoricalPrefix = () => {} }) {
    const binding = digest(receipt);
    const attempt = receipt.attempt;
    if (hasRetiredQualificationMarker(receipt)) return false;
    if (hasMaintenanceMarker(receipt) && !validMaintenanceAttempt(attempt)) return false;
    if (hasImprovementMarker(receipt) && !validImprovementAttempt(attempt)) return false;
    if (hasReviewedIntegrationMarker(receipt) && !validReviewedIntegrationAttempt(attempt)) return false;
    if (hasInterruptionMarker(attempt) && !validInterruptionAttempt(attempt)) return false;
    const interrupted = isInterruptedSuccessor(attempt.source_correction);
    const branch = interrupted ? attempt.source_correction.branch : receipt.repository.branch ?? (attempt.verification_task && attempt.branch);
    if (attempt.verification_task && (attempt.number !== 1 || interrupted ||
        (!receipt.repository.branch && receipt.repository.detached !== true) ||
        digest(verificationTask({ ...attempt.verification_task, branch, base:receipt.repository.base_sha,
          head:receipt.repository.head_sha, tree:receipt.repository.tree_sha, selection_sha256:attempt.selection_sha256 ?? null,
          phase_ids:receipt.phases.map(phase => phase.id) }, attempt.verification_task.scope)) !== digest(attempt.verification_task))) return false;
    if (interrupted && (!validInterruptionAttempt(attempt) || receipt.repository.branch !== null ||
        receipt.repository.detached !== true || receipt.repository.base_sha !== attempt.source_correction.base ||
        digest(receipt.phases?.map(row=>row.id) ?? null) !== digest(attempt.source_correction.phase_ids) ||
        digest(assertInterruptionAuthorization(attempt.source_correction,interruptionAuthorization)) !== digest(attempt.interruption_grant ?? null))) return false;
    const familyId = candidateFamilyId(branch, attempt.source_correction);
    if (attempt.family_id !== familyId || ![1, 2].includes(attempt.number)) return false;
    let correction = null, historicalPrefix = false, historicalPrefixKind = null;
    if (attempt.source_correction) {
      const lineage = { anchorRoot, repositoryRoot, branch };
      // Check the immutable history up to this receipt before reading source artifacts.
      // A later successor does not invalidate an ordinary historical receipt.
      const prefix = readAttemptLineage(lineage, attempt, false, receipt);
      if (prefix.family_id !== familyId || prefix.attempt_id !== attempt.attempt_id || prefix.number !== attempt.number) return false;
      if (isReviewedRevision(attempt.source_correction)) {
        if (receipt.receipt_version !== 4 || !validReviewedRevisionAttempt(attempt)) return false;
        const tip = reconstructAttemptTip(lineage);
        if (tip.family_id !== familyId || tip.attempt_id !== attempt.attempt_id) {
          // Only the explicit reviewed integration can supersede a successful
          // material-v7 receipt. Replay the actual edge and its bound originals;
          // never invent a historical current-PR projection or live grant.
          const root=path.join(anchorRoot,".augnes-local-verification/families",familyId),edge=read(path.join(root,"correction-successor.json"));
          const next=read(path.join(anchorRoot,".augnes-local-verification/families",edge.family_id,"attempt-1.json"));
          const completion=read(path.join(root,`completion-${attempt.number}.json`));
          if (!followsSuccessfulReviewedIntegration(attempt,completion,next.source_correction) || !validReviewedIntegrationAttempt(next)) return false;
          const material=readReviewedIntegration(repositoryRoot,next.source_correction,attempt,completion);
          if (digest(material.reviewedPredecessor.receipt)!==digest(receipt)) return false;
          historicalPrefix=true;
          if(isProspectiveRequalification(attempt.source_correction))historicalPrefixKind="successful_prospective_integration";
          markHistoricalPrefix();
        } else if (tip.reviewed_revision_consumed !== attempt.source_correction.commission.ordinal) return false;
      }
      if(isReviewedIntegration(attempt.source_correction)) {
        const tip=reconstructAttemptTip(lineage);
        if(tip.family_id!==familyId||tip.attempt_id!==attempt.attempt_id) {
          const root=path.join(anchorRoot,".augnes-local-verification/families",familyId),edge=read(path.join(root,"correction-successor.json"));
          const next=read(path.join(anchorRoot,".augnes-local-verification/families",edge.family_id,"attempt-1.json")),completion=read(path.join(root,`completion-${attempt.number}.json`));
          if(!followsSelectedMaintenance(attempt,completion,next.source_correction)||!validMaintenanceAttempt(next))return false;
          const evidence=maintenanceMaterial(repositoryRoot,next.source_correction);verifyMaintenanceOriginals(anchorRoot,repositoryRoot,next.source_correction,evidence);
          if(digest(evidence.receipt)!==digest(receipt))return false;
          historicalPrefix=true;historicalPrefixKind="failed_reviewed_integration";markHistoricalPrefix();
        }
      }
      if(isSelectedMaintenanceIncident(attempt.source_correction)) {
        const tip=reconstructAttemptTip(lineage);
        if(tip.family_id!==familyId||tip.attempt_id!==attempt.attempt_id) {
          const root=path.join(anchorRoot,".augnes-local-verification/families",familyId),edge=read(path.join(root,"correction-successor.json"));
          const next=read(path.join(anchorRoot,".augnes-local-verification/families",edge.family_id,"attempt-1.json")),completion=read(path.join(root,`completion-${attempt.number}.json`));
          if(isFailedMaintenanceReader(next.source_correction)||isMaintenanceAggregateAllowance(next.source_correction)) {
            if(!followsFailedReaderMaintenance(attempt,completion,next.source_correction)||!validMaintenanceAttempt(next))return false;
            const evidence=maintenanceMaterial(repositoryRoot,next.source_correction);verifyMaintenanceOriginals(anchorRoot,repositoryRoot,next.source_correction,evidence);
            if(digest(evidence.receipt)!==digest(receipt))return false;
            historicalPrefix=true;historicalPrefixKind="failed_maintenance_reader";markHistoricalPrefix();
          }
        }
      }
      if (!historicalPrefix && !interrupted) correction = prepareSourceCorrection({ anchorRoot, repositoryRoot, branch,
        head: attempt.head, tree: attempt.tree, proof: attempt.source_correction, acceptedMain: receipt.repository.base_sha, reserve: false,
        stockReceipt: receipt, gitCurrentStockContract });
    }
    const root = path.join(anchorRoot, ".augnes-local-verification", "families", familyId);
    if (realpathSync(root) !== root || !lstatSync(root).isDirectory()) return false;
    const successorFile = path.join(root, "correction-successor.json");
    if (pathPresent(successorFile) && isInterruptionEdge(read(successorFile))) return false;
    const original = read(path.join(root, `attempt-${attempt.number}.json`));
    const completion = read(path.join(root, `completion-${attempt.number}.json`));
    if (original.contract !== ATTEMPT_CONTRACT || completion.contract !== ATTEMPT_CONTRACT || !Number.isFinite(Date.parse(completion.finished_at)) ||
        digest(original) !== digest(attempt) || completion.attempt_id !== receipt.run.id ||
        completion.receipt_fingerprint !== receipt.integrity.content_fingerprint ||
        completion.disposition !== receipt.outcome.disposition || completion.cleanup_complete !== receipt.cleanup.completed) return false;
    if ((attempt.selection_sha256 ?? null) !== (receipt.inputs?.binding?.selection_sha256 ?? null)) return false;
    if ((attempt.mac_scope_sha256 ?? null) !== macScopeDigest(receipt.inputs?.binding)) return false;
    if (attempt.number === 2) {
      const first = read(path.join(root, "attempt-1.json"));
      if (hasRetiredQualificationMarker(first) || (first.selection_sha256 ?? null) !== (attempt.selection_sha256 ?? null) ||
          (first.mac_scope_sha256 ?? null) !== (attempt.mac_scope_sha256 ?? null)) return false;
      const prior = read(path.join(root, "completion-1.json"));
      if (prior.disposition !== "infrastructure_interruption" || !validRecoveryProof(attempt.recovery, prior)) return false;
    }
    return (current, assertUnchanged) => {
      if (digest(receipt) !== binding) return false;
      if (historicalPrefix) { assertUnchanged(); onHistoricalPrefix(historicalPrefixKind); return true; }
      if (observeRevision) {
        if (!current || !Object.hasOwn(current,"authorization") || !Object.hasOwn(current,"live")) return false;
        revisionAuthorization = current.authorization;
        revisionLive = current.live;
      }
      if (isReviewedRevision(attempt.source_correction) && digest(attempt.revision_authority) !== digest(revisionAuthorization?.observations)) return false;
      const boundary = () => {
        if (assertCurrent?.()?.then) throw fail("revision_boundary_must_be_synchronous");
        if (digest(receipt) !== binding) throw fail("revision_stock_receipt_changed");
        assertUnchanged();
      };
      if (correction) correction({revisionAuthorization,revisionInputs,revisionLive,assertCurrent:boundary});
      else boundary();
      return true;
    };
}

function candidateFamilyId(branch, correction) {
  return digest([ATTEMPT_CONTRACT, "hynk-studio/augnes", branch,
    ...(correction ? [isInterruptedSuccessor(correction) ? "interruption_successor" : "verified_source_correction", correction.prior_attempt_id, correction.head, correction.tree] : [])]);
}

export function improvementMaterial(repositoryRoot, proof, { authorizationRequired = true } = {}) {
  const {local_relative_path:relative,...raw}=proof;
  if (!revisionPath(relative) || !relative.startsWith(".augnes-local-verification/") || !relative.endsWith(".json")) throw fail("improvement_proof_path_invalid");
  const file=path.join(repositoryRoot,relative);
  const stored=read(file);
  parseImprovementJSON(readFileSync(file));
  if (digest(stored)!==digest(raw)) throw fail("improvement_proof_changed");
  return readImprovementEvidence(file,raw,repositoryRoot,{remember:rememberRevisionFile,authorizationRequired});
}

function verifyImprovementOriginals(anchorRoot,repositoryRoot,proof,evidence) {
  const root=path.join(anchorRoot,".augnes-local-verification","families",proof.prior_family_id);
  const entries=revisionDirectoryEntries(root);
  if (entries.includes(`attempt-${proof.prior_number+1}.json`)) throw fail("improvement_latest_tip_required");
  for (const kind of ["attempt","completion"]) {
    const file=path.join(root,`${kind}-${proof.prior_number}.json`); read(file);
    if (digest(readFileSync(file))!==evidence.campaign.originals[kind].sha256) throw fail("improvement_original_ledger_changed");
  }
  const file=path.join(repositoryRoot,proof.prior_receipt_path);read(file,512*1024);
  if (digest(readFileSync(file))!==evidence.campaign.originals.receipt.sha256) throw fail("improvement_original_receipt_changed");
  const phase=evidence.receipt.phases?.find(p=>p.status==="failure");
  const relative=phase?.log?.relative_path;
  if(typeof relative!=="string"||relative!==`.augnes-local-verification/logs/${proof.prior_attempt_id}/${phase.id}.log`||!/^[a-z0-9-]+$/u.test(phase.id)) throw fail("improvement_original_log_invalid");
  const log=path.join(repositoryRoot,relative),stat=lstatSync(log);
  if(realpathSync(log)!==log||!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||(stat.mode&0o022)||stat.size>2*1024*1024||stat.size!==phase.log.bytes) throw fail("improvement_original_log_unsafe");
  const bytes=readFileSync(log);rememberRevisionFile(log,bytes);
  if(!evidence.campaign.originals.logs.some(ref=>ref.sha256===digest(bytes))) throw fail("improvement_original_log_changed");
  return root;
}

function validImprovementEdge(edge,p,family) {
  return digest(Object.keys(edge).sort())===digest(["contract","kind","family_id","head","tree","proof_fingerprint","grant_comment_id","grant_sha256","reserved_at"].sort()) &&
    edge.contract==="augnes.local-canonical-successor.v2" && edge.kind===p.kind && edge.family_id===family && edge.head===p.head && edge.tree===p.tree &&
    edge.proof_fingerprint===digest(p) && edge.grant_comment_id===p.authorization.grant_comment_id && edge.grant_sha256===p.authorization.grant_comment_sha256 &&
    Number.isFinite(Date.parse(edge.reserved_at)) && Date.parse(edge.reserved_at)<=Date.now();
}

// Committed-artifact/physical-tip preparation only, without authority or reservation.
// The caller separately observes the live clean identity, main and planner;
// eligible_evidence does not assert current-checkout applicability.
export function prepareImprovementCandidate({anchorRoot,repositoryRoot,proof}) {
  const evidence=improvementMaterial(repositoryRoot,proof,{authorizationRequired:false});
  verifyImprovementOriginals(anchorRoot,repositoryRoot,proof,evidence);
  const tip=reconstructAttemptTip({anchorRoot,repositoryRoot,branch:proof.branch});
  if (tip.family_id!==proof.prior_family_id || tip.number!==proof.prior_number || tip.attempt_id!==proof.prior_attempt_id || tip.improvement_consumed || tip.reviewed_revision_consumed)
    throw fail("improvement_latest_tip_required");
  if (pathPresent(path.join(anchorRoot,".augnes-local-verification","families",candidateFamilyId(proof.branch,proof)))) throw fail("improvement_target_exists");
  if (evidence.campaign.target.checkout_fingerprint!==checkoutVerificationFingerprint(repositoryRoot)) throw fail("improvement_checkout_changed");
  return {eligible_evidence:true,admission:false,reserved:false,missing:proof.authorization===null?["authenticated_candidate_acceptance","prospective_one_shot_grant"]:[],
    campaign_sha256:digest(evidence.campaign),review_sha256:digest(evidence.review)};
}

export function maintenanceMaterial(repositoryRoot,proof,{authorizationRequired=true}={}) {
  const {local_relative_path:relative,...raw}=proof;
  if(!revisionPath(relative)||!relative.startsWith(".augnes-local-verification/")||!relative.endsWith(".json"))throw fail("maintenance_proof_path_invalid");
  return readMaintenanceMaterials(path.join(repositoryRoot,relative),raw,repositoryRoot,{authorizationRequired});
}
const maintenanceMaterialMemoLimits = Object.freeze({ entries: 32, bytes: 8 * 1024 * 1024 });
function readMaintenanceMaterials(file,proof,repositoryRoot,{authorizationRequired=true}={}) {
  // Always reobserve the owning proof, including on a memo hit. All transitive
  // original seals remain with the existing scope and pre-result/append check.
  const stored=read(file),canonical=parseImprovementJSON(readFileSync(file));
  if(digest(stored)!==digest(proof)||digest(canonical)!==digest(proof))throw fail("maintenance_proof_changed");
  validateMaintenanceProof(proof,{authorizationRequired});
  const memo=revisionReadScope.getStore()?.maintenance;
  const key=memo?.active?digest({kind:"prospective_maintenance",repositoryRoot,file,proof,authorizationRequired}):null;
  const copy=snapshot=>({...JSON.parse(snapshot),read:artifactReader(path.dirname(file),rememberRevisionFile)});
  if(key!==null&&memo.entries.has(key))return copy(memo.entries.get(key));
  const evidence=readMaintenanceEvidence(file,proof,repositoryRoot,{remember:rememberRevisionFile,authorizationRequired});
  if(key===null||memo.entries.size>=maintenanceMaterialMemoLimits.entries)return evidence;
  let snapshot;
  try { const {read:reader,...data}=evidence;snapshot=JSON.stringify(data); }
  catch { return evidence; }
  if(typeof snapshot!=="string")return evidence;
  const bytes=Buffer.byteLength(snapshot);
  if(memo.bytes+bytes>maintenanceMaterialMemoLimits.bytes)return evidence;
  memo.entries.set(key,snapshot);memo.bytes+=bytes;
  return copy(snapshot);
}
function verifyMaintenanceOriginals(anchorRoot,repositoryRoot,proof,evidence) {
  const root=path.join(anchorRoot,".augnes-local-verification/families",proof.prior_family_id);
  if(revisionDirectoryEntries(root).includes(`attempt-${proof.prior_number+1}.json`))throw fail("maintenance_latest_tip_required");
  for(const kind of ["attempt","completion"]){const file=path.join(root,`${kind}-${proof.prior_number}.json`);read(file);if(digest(readFileSync(file))!==evidence.evidence.originals[kind].sha256)throw fail("maintenance_original_ledger_changed");}
  const file=path.join(repositoryRoot,proof.prior_receipt_path);read(file,512*1024);
  if(digest(readFileSync(file))!==evidence.evidence.originals.receipt.sha256)throw fail("maintenance_original_receipt_changed");
  if(isSelectedMaintenanceIncident(proof)) {
    if(!followsSelectedMaintenance(evidence.prior,evidence.completion,proof))throw fail("maintenance_predecessor_invalid");
    const prior=evidence.prior,p=prior.source_correction;
    if(digest(readSourceCorrectionProof(path.join(repositoryRoot,p.local_relative_path),repositoryRoot))!==digest(p))throw fail(isIntegrationMaintenance(proof)?"maintenance_original_integration_changed":"maintenance_original_maintenance_changed");
    // Replay the stored historical authority and source without asking a spent
    // grant to authorize today's PR or inventing an old current-PR response.
    prepareSourceCorrection({anchorRoot,repositoryRoot,branch:prior.branch,head:prior.head,tree:prior.tree,proof:p,
      acceptedMain:evidence.receipt.repository.base_sha,reserve:false,stockReceipt:evidence.receipt,
      replayRootPredecessor:isReproducedRootLayout(proof)})({assertCurrent:null});
  }
  return root;
}
// No admission capability, ledger append, or setup mutation. Evidence and live
// input readiness are separate results so unsafe retained stock cannot vanish.
export function prepareMaintenanceCandidate({anchorRoot,repositoryRoot,proof,runtimeInputs=null,live=null}) {
  return afterRevisionValidation(typeof live==="function"?live:null,()=>{
  const evidence=maintenanceMaterial(repositoryRoot,proof,{authorizationRequired:false});
  verifyMaintenanceOriginals(anchorRoot,repositoryRoot,proof,evidence);
  const tip=reconstructAttemptTip({anchorRoot,repositoryRoot,branch:proof.branch});
  if(tip.family_id!==proof.prior_family_id||tip.number!==proof.prior_number||tip.attempt_id!==proof.prior_attempt_id||!(tip.improvement_consumed||tip.maintenance_consumed||followsSelectedMaintenance(evidence.prior,evidence.completion,proof))||
    tip.reviewed_revision_consumed&&!followsSelectedMaintenance(evidence.prior,evidence.completion,proof))throw fail("maintenance_latest_tip_required");
  if(isSelectedMaintenanceIncident(proof)&&tip.historical_grants?.some(row=>row.grant.id===proof.authorization?.grant_comment_id))throw fail("maintenance_grant_reused");
  if(pathPresent(path.join(anchorRoot,".augnes-local-verification/families",candidateFamilyId(proof.branch,proof))))throw fail("maintenance_target_exists");
  let liveInputIssue=null;try{inspectMaintenanceInputs(repositoryRoot,evidence);}catch(error){liveInputIssue=error.code??error.message;}
  return (current,check)=>{
    const observed = typeof live === "function" ? current : live;
    if(evidence.fixture)assertIntegrationPreparedInputs(repositoryRoot,proof,evidence.fixture.preparation,runtimeInputs,observed);
    check();
    if(isReproducedRootLayout(proof))assertRootLaunch(evidence,observed);
    return {eligible_evidence:true,live_inputs_ready:liveInputIssue===null,live_input_issue:liveInputIssue,admission:false,reserved:false,
      missing:proof.authorization===null?["authenticated_candidate_acceptance","prospective_maintenance_commission"]:[],evidence_sha256:digest(evidence.evidence),review_sha256:digest(evidence.review),
      ...(evidence.fixture?{preparation_sha256:evidence.fixture.preparation_sha256,inventory_sha256:evidence.fixture.preparation.inventory_sha256,
        commitment:digest({target:maintenanceTarget(proof),preparation_sha256:evidence.fixture.preparation_sha256}),historical_grants:tip.historical_grants}: {})};
  };
  },(finish,current,check)=>finish(current,check));
}

export function reconstructAttemptTip(context) {
  return readAttemptLineage(context);
}

export function inspectAttemptHistory(options) {
  if (options.allowMissing && !pathPresent(path.join(options.anchorRoot, ".augnes-local-verification", "families", candidateFamilyId(options.branch)))) return null;
  return readAttemptLineage(options, null, true);
}

function readAttemptLineage(context, throughAttempt = null, includeHistory = false, stockReceipt = null) {
  return withLineageRegistrationAnalysis(() => scanAttemptLineage(context, throughAttempt, includeHistory, stockReceipt));
}

function scanAttemptLineage({ anchorRoot, repositoryRoot = null, branch }, throughAttempt, includeHistory, stockReceipt) {
  let consumed = 0, prescribed = null, restricted = false, task = null;
  const interruptionGrants = [];
  let familyId = candidateFamilyId(branch), revisionCount = 0, revisionCommission = null, revisionMaximum = 0;
  let materialIntegrationEdge = false, selectedMaintenanceEdge = false, integrationHistory = false;
  let ordinaryWatchdogHistory = null;
  const seen = new Set(), revisionGrants = [], historicalGrants = [];
  const accounting=()=>({...((revisionCount)?{reviewed_revision_consumed:revisionCount,revision_commission:revisionCommission,revision_grants:[...revisionGrants]}:{}),
    ...(integrationHistory?{historical_grants:structuredClone(historicalGrants)}:{}),
    ...(ordinaryWatchdogHistory?{ordinary_watchdog_history:structuredClone(ordinaryWatchdogHistory)}:{})});
  // Bound reads by the physical inventory, with cycle detection. This is not a
  // hidden total allowance across separately authorized exact-target grants.
  const familyCount = readdirSync(path.join(anchorRoot,".augnes-local-verification/families")).filter(name=>/^[a-f0-9]{64}$/u.test(name)).length;
  for (let depth = 0; depth < familyCount; depth++) {
    if (seen.has(familyId)) throw fail("attempt_lineage_cycle");
    seen.add(familyId);
    const root = path.join(anchorRoot, ".augnes-local-verification", "families", familyId);
    if (realpathSync(root) !== root) throw fail("attempt_unsafe_directory");
    const entries = revisionDirectoryEntries(root);
    if (entries.some(name => !/^(attempt|completion)-[12]\.json$/u.test(name) && name !== "correction-successor.json")) throw fail("attempt_unknown_record");
    const reachedReceipt = throughAttempt?.family_id === familyId;
    const number = reachedReceipt ? throughAttempt.number : entries.includes("attempt-2.json") ? 2 : 1;
    if (number === 2 && hasRetiredQualificationMarker(read(path.join(root, "attempt-1.json")))) throw fail("qualification_route_retired");
    const attemptFile = path.join(root, `attempt-${number}.json`);
    const missingCopy = prescribed !== null && number === 1 && !entries.includes("attempt-1.json");
    const attempt = missingCopy ? prescribed : read(attemptFile);
    if (depth === 0) {
      const first = number === 1 ? attempt : read(path.join(root, "attempt-1.json"));
      task = first.verification_task ?? null;
    }
    if (prescribed && (number !== 1 || digest(attempt) !== digest(prescribed))) throw fail("interruption_reservation_changed");
    prescribed = null;
    consumed += number;
    if (!eligibleInterruptionPredecessor(attempt)) restricted = true;
    if (hasInterruptionMarker(attempt)) {
      if (!validInterruptionAttempt(attempt)) throw fail("interruption_reservation_invalid");
      if (attempt.interruption_grant) interruptionGrants.push(attempt.interruption_grant.grant_id);
    }
    const history = () => includeHistory ? {consumed_attempts:consumed, verification_task:task, previous:attempt, used_grants:[...interruptionGrants],
      restricted_history:restricted, reservation_copy_missing:missingCopy,
      prior_reservation_sha256:digest(missingCopy ? JSON.stringify(attempt) + "\n" : readFileSync(attemptFile)),
      completion_present:entries.includes(`completion-${number}.json`)} : {};
    if (hasMaintenanceMarker(attempt) && !validMaintenanceAttempt(attempt)) throw fail("maintenance_attempt_invalid");
    if (hasImprovementMarker(attempt) && !validImprovementAttempt(attempt)) throw fail("improvement_attempt_invalid");
    if (hasReviewedIntegrationMarker(attempt) && !validReviewedIntegrationAttempt(attempt)) throw fail("integration_attempt_invalid");
    if (hasRetiredQualificationMarker(attempt)) throw fail("qualification_route_retired");
    if (attempt.contract !== ATTEMPT_CONTRACT || attempt.branch !== branch || attempt.family_id !== familyId || attempt.number !== number ||
        (attempt.source_correction && !supportsSourceCorrection(attempt.source_correction))) throw fail("attempt_lineage_identity_invalid");
    const revision = isReviewedRevision(attempt.source_correction);
    if (revisionCount && !revision && !(materialIntegrationEdge && isReviewedIntegration(attempt.source_correction)) &&
        !(selectedMaintenanceEdge && isSelectedMaintenanceIncident(attempt.source_correction))) throw fail("attempt_revision_commission_terminal");
    if (revision) {
      if (!validReviewedRevisionAttempt(attempt) || !revisionFollows(attempt.source_correction, revisionCount, revisionCommission, revisionGrants, revisionMaximum)) throw fail("attempt_revision_commission_invalid");
      if (attempt.source_correction.commission.ordinal === 1 || usesFreshRevisionGrant(attempt.source_correction))
        revisionGrants.push(attempt.source_correction.authorization.grant_comment_id);
      revisionCount = attempt.source_correction.commission.ordinal; revisionCommission = revisionCommissionIdentity(attempt.source_correction);
      revisionMaximum = attempt.source_correction.commission.maximum_invocations;
    }
    const typedGrant=historicalGrant(attempt);
    if(typedGrant){
      historicalGrants.push(typedGrant);
    }
    if(isReviewedIntegration(attempt.source_correction))integrationHistory=true;
    const edgeFile = path.join(root, "correction-successor.json");
    const terminal = isImprovement(attempt.source_correction) || isMaintenance(attempt.source_correction);
    if (terminal) {
      const prefix=isMaintenance(attempt.source_correction)?"maintenance":"improvement";
      if (entries.some(name=>!["attempt-1.json","completion-1.json","correction-successor.json"].includes(name))) throw fail(prefix+"_terminal");
      if (!entries.includes("completion-1.json")) throw fail(prefix+"_reserved_unsettled");
      const completion=read(path.join(root,"completion-1.json"));
      if(completion.contract!==ATTEMPT_CONTRACT || completion.attempt_id!==attempt.attempt_id || !sha(completion.receipt_fingerprint)) throw fail(prefix+"_completion_invalid");
      if(reachedReceipt || !entries.includes("correction-successor.json"))return {family_id:familyId,number:1,attempt_id:attempt.attempt_id,[prefix+"_consumed"]:true,...accounting(),...history()};
      if(read(edgeFile).kind!=="prospective_maintenance" && !isMaintenance(attempt.source_correction))throw fail(prefix+"_terminal");
    }
    if (reachedReceipt || !entries.includes("correction-successor.json")) return { family_id: familyId, number, attempt_id: attempt.attempt_id,...accounting(),...history() };
    const edge = read(edgeFile), revisionEdge = edge.kind === "reviewed_revision", improvementEdge = edge.kind === "behavior_preserving_improvement", maintenanceEdge = edge.kind === "prospective_maintenance";
    if (hasRetiredQualificationMarker(edge)) throw fail("qualification_route_retired");
    if (isInterruptionEdge(edge)) {
      if (restricted || !repositoryRoot || interruptionGrants.includes(edge.reservation?.interruption_grant?.grant_id))
        throw fail("interruption_predecessor_mismatch");
      prescribed = readInterruptionEdge({anchorRoot, repositoryRoot, previous:attempt, spent:consumed, task, edge, candidateId:candidateFamilyId, stockReceipt});
      familyId = prescribed.family_id;
      continue;
    }
    const completion = read(path.join(root, `completion-${number}.json`));
    const edgeKeys = edge.contract === undefined ? ["family_id", "head", "tree", "proof_fingerprint"] : ["contract", "kind", "family_id", "head", "tree", "proof_fingerprint", ...((improvementEdge||maintenanceEdge)?["grant_comment_id","grant_sha256","reserved_at"]:[])];
    if (completion.contract !== ATTEMPT_CONTRACT || completion.attempt_id !== attempt.attempt_id || !sha(completion.receipt_fingerprint) || !sha(edge.family_id) || !sha(edge.proof_fingerprint) ||
        digest(Object.keys(edge).sort()) !== digest(edgeKeys.sort()) ||
        (edge.contract !== undefined && (edge.contract !== "augnes.local-canonical-successor.v2" || !revisionEdge && !improvementEdge && !maintenanceEdge))) throw fail("attempt_lineage_edge_invalid");
    if ((improvementEdge || maintenanceEdge) && !pathPresent(path.join(anchorRoot,".augnes-local-verification","families",edge.family_id,"attempt-1.json"))) throw fail("improvement_reserved_unsettled");
    const next = read(path.join(anchorRoot, ".augnes-local-verification", "families", edge.family_id, "attempt-1.json"));
    if (hasRetiredQualificationMarker(next)) throw fail("qualification_route_retired");
    const proof = next.source_correction;
    if (next.verification_task) {
      if (restricted) throw fail("verification_correction_predecessor_invalid");
      assertCorrectionTask(task, consumed, next.verification_task, proof, attempt, next.predecessor_pr ?? null);
      if (next.predecessor_pr) task = next.verification_task;
    } else {
      if (next.predecessor_pr) throw fail("verification_correction_task_invalid");
      assertTaskCapacity(task, consumed);
    }
    materialIntegrationEdge=followsSuccessfulReviewedIntegration(attempt,completion,proof);
    selectedMaintenanceEdge=followsSelectedMaintenance(attempt,completion,proof);
    if(materialIntegrationEdge && revisionGrants.includes(proof.authorization?.grant_comment_id))throw fail("integration_grant_reused");
    if (revisionCount && !revisionEdge && !materialIntegrationEdge && !selectedMaintenanceEdge) throw fail("attempt_revision_commission_terminal");
    if (isReviewedIntegration(proof) || terminal && !maintenanceEdge || next.verification_task && proof?.kind === "accepted_main_integration") {
      if (edge.contract !== undefined || !repositoryRoot || terminal && !followsSuccessfulMaintenance(attempt, completion, proof)) throw fail("maintenance_terminal");
      // Cold traversal and receipt inspection must enforce the same exact
      // review, original receipt and pure-merge bindings as admission.
      let ordinaryHistory=null;
      prepareSourceCorrection({anchorRoot,repositoryRoot,branch,head:next.head,tree:next.tree,proof,
        acceptedMain:proof.accepted_main,reserve:false,stockReceipt:{attempt:next}, delegatedCorrection: Boolean(next.verification_task),
        onOrdinaryWatchdogHistory:value=>{ordinaryHistory=value;}})({assertCurrent:null});
      if(ordinaryHistory){
        // The old ordinary grant was external to its attempt record. Preserve
        // the validated accounting without inventing revision authority or a
        // physical connection to its separately retained legacy family.
        historicalGrants.push({kind:"ordinary_initial",family_id:attempt.family_id,attempt_id:attempt.attempt_id,head:attempt.head,
          grant:structuredClone(ordinaryHistory.commission),acceptance:null,commission:{maximum_invocations:1,recovery:0},
          budget:structuredClone(attempt.budget),consumed:1});
        ordinaryWatchdogHistory={family_id:attempt.family_id,attempt_id:attempt.attempt_id,
          mapping_sha256:ordinaryHistory.manifest.mapping.sha256,settlement_sha256:ordinaryHistory.manifest.settlement.sha256,
          grants:structuredClone(ordinaryHistory.rows),amendment_ids:ordinaryHistory.amendments.map(x=>x.id),
          original_consumed:1,original_remaining:0,original_disposition:completion.disposition,cause:"UNKNOWN"};
      }
    }
    if (maintenanceEdge !== isMaintenance(proof) || hasMaintenanceMarker(next) && !validMaintenanceAttempt(next)) throw fail("maintenance_mixed_edge");
    if (maintenanceEdge) {
      if ((!terminal && !selectedMaintenanceEdge) || !repositoryRoot || !validMaintenanceAttempt(next)) throw fail("maintenance_predecessor_invalid");
      if(isSelectedMaintenanceIncident(proof)&&historicalGrants.some(row=>row.grant.id===proof.authorization?.grant_comment_id))throw fail("maintenance_grant_reused");
      const evidence=maintenanceMaterial(repositoryRoot,proof);
      verifyMaintenanceOriginals(anchorRoot,repositoryRoot,proof,evidence);
      const observations=validateMaintenanceAuthorityRecords(proof,evidence,next.maintenance_authority.records,{current:false});
      if(digest(observations)!==digest(next.maintenance_authority.observations) || !validImprovementEdge(edge,proof,next.family_id) || Date.parse(edge.reserved_at)<=Date.parse(observations.prospective_grant.timestamp) || Date.parse(edge.reserved_at)>Date.parse(next.started_at))throw fail("maintenance_edge_invalid");
    }
    if (improvementEdge !== isImprovement(proof)) throw fail("improvement_mixed_edge");
    if (improvementEdge) {
      if (!repositoryRoot || !validImprovementAttempt(next)) throw fail("improvement_attempt_invalid");
      const evidence = improvementMaterial(repositoryRoot,proof);
      verifyImprovementOriginals(anchorRoot,repositoryRoot,proof,evidence);
      const observations = validateImprovementAuthorityRecords(proof,evidence,next.improvement_authority.records,{current:false});
      if (digest(observations)!==digest(next.improvement_authority.observations) || !validImprovementEdge(edge,proof,next.family_id) ||
          Date.parse(edge.reserved_at) <= Date.parse(observations.prospective_grant.timestamp) || Date.parse(edge.reserved_at) > Date.parse(next.started_at)) throw fail("improvement_edge_invalid");
    }
    // The ordinary safety edge is never inferred from a disposition alone.
    // Replay its original evidence during reconstruction, also for earlier edges.
    const browserEdge = isBrowserRevision(proof);
    const gitEdge = isGitObservationRevision(proof);
    if (isBrowserRevision(attempt.source_correction) && !isBrowserSuccessor(proof) ||
        !validGitRevisionEdge(attempt.source_correction, proof)) throw fail("attempt_lineage_edge_invalid");
    if (browserEdge || gitEdge || isInventoryBoundRevision(proof) || isSerialAggregateRevision(proof)) {
      if (!repositoryRoot || !validReviewedRevisionAttempt(next) || !revisionEdge ||
          (!isInventoryBoundRevision(proof) && revisionCount !== proof.commission.ordinal - 1))
        throw fail("attempt_lineage_edge_invalid");
      if (isBrowserSuccessor(proof) || usesRevisionInventory(proof)) verifyStoredRevisionProof(repositoryRoot, proof);
      readReviewedRevisionEvidence(path.join(repositoryRoot, proof.local_relative_path), proof, repositoryRoot);
      verifyRevisionOriginals(anchorRoot, repositoryRoot, proof);
    }
    if (completion.cleanup_complete !== true) {
      const accounted = repositoryRoot && revisionEdge && validReviewedRevisionAttempt(next) && proof?.commission.ordinal === 1 && proof.settlement &&
        readReviewedRevisionEvidence(path.join(repositoryRoot, proof.local_relative_path), proof, repositoryRoot);
      if (completion.cleanup_complete !== false || !(revisionCount === 2 && accounted?.externalSettlement || revisionCount === 0 && accounted?.ordinaryInitial))
        throw fail("attempt_lineage_edge_invalid");
    }
    if (!proof || proof.prior_family_id !== familyId || proof.prior_number !== number || proof.prior_attempt_id !== attempt.attempt_id || proof.prior_receipt_fingerprint !== completion.receipt_fingerprint ||
        digest(proof) !== edge.proof_fingerprint || next.head !== edge.head || next.tree !== edge.tree ||
        candidateFamilyId(branch, next.source_correction) !== edge.family_id ||
        revisionEdge !== isReviewedRevision(next.source_correction) ||
        (revisionEdge && (!validReviewedRevisionAttempt(next) || !revisionFollows(proof, revisionCount, revisionCommission, revisionGrants, revisionMaximum) ||
          (!["product_failure", "input_invalidation"].includes(completion.disposition) &&
            !(completion.disposition === "unclassified_timeout" && isSerialAggregateRevision(proof)) &&
            !(completion.disposition === "unknown_relevance" && (gitEdge || isGitAcquisitionRevision(proof) && proof.commission.ordinal === 1)) &&
            !(completion.disposition === "completed_success" && isInventoryBoundRevision(proof) && revisionCount === 1 && proof.commission.ordinal === 2 && proof.commission.forward_decision) &&
            !(completion.disposition === "safety_violation" && (browserEdge && !isBrowserSuccessor(proof) || isInventoryBoundRevision(proof) && revisionCount === 1 && proof.commission.forward_decision || revisionCount === 2 && proof.commission.ordinal === 1 || revisionCount === 0 && isOrdinaryInitialPreparationRevision(proof)))) ||
          (proof.commission.ordinal === 1 && (proof.authorization.grant_comment_id === attempt.source_correction?.authorization?.grant_comment_id ||
            Date.parse(next.revision_authority.execution_commission.timestamp) <= Date.parse(completion.finished_at)))))) throw fail("attempt_lineage_edge_invalid");
    familyId = edge.family_id;
  }
  throw fail("attempt_lineage_bound");
}

// The Web handler concatenates these four raw scripts for GET /client.js.
const WEB_PLANNING_CLIENT_MODULES = new Set([
  "apps/web_planning/src/client.js.txt",
  "apps/web_planning/src/exchange-client.js.txt",
  "apps/web_planning/src/history-client.js.txt",
  "apps/web_planning/src/search-client.js.txt",
]);

export function isWebPlanningClientRevision(proof) {
  return proof?.schema === "augnes.local-canonical-source-correction.v2" &&
    proof.kind === "source_revision" && WEB_PLANNING_CLIENT_MODULES.has(proof.source_module);
}

// A real source correction is a new candidate, never an infrastructure retry.
// It requires the same finite regression to fail on the old module and pass on
// the corrected module. Proof artifacts and Git objects remain independently
// inspectable. This is local evidence, not independent attestation.
export function readSourceCorrectionProof(file, repositoryRoot) {
  return readSourceCorrectionMaterial(file, repositoryRoot).proof;
}

function readSourceCorrectionMaterial(file, repositoryRoot) {
  const relative = path.relative(repositoryRoot, file).split(path.sep).join("/");
  if (!/^\.augnes-local-verification\/[a-zA-Z0-9_./-]+\.json$/u.test(relative) || relative.split("/").includes("..") || realpathSync(file) !== file)
    throw fail("source_correction_unsafe_path");
  const proof = read(file);
  if (hasInterruptionMarker({source_correction:proof})) throw fail("interruption_requires_separate_admission");
  if (hasProspectiveRequalificationMarker(proof) && !isProspectiveRequalification(proof)) throw fail("prospective_requalification_mixed_route");
  if (hasReviewedIntegrationMarker(proof) && !isReviewedIntegration(proof)) throw fail("integration_mixed_route");
  if (hasRetiredQualificationMarker(proof)) throw fail("qualification_route_retired");
  if (hasMaintenanceMarker(proof) && !isMaintenance(proof)) throw fail("maintenance_mixed_route");
  if (isMaintenance(proof)) {
    const evidence=readMaintenanceMaterials(file,proof,repositoryRoot);
    return {proof:{...proof,local_relative_path:relative},evidence};
  }
  if (hasImprovementMarker(proof) && !isImprovement(proof)) throw fail("improvement_mixed_route");
  if (isImprovement(proof)) {
    parseImprovementJSON(readFileSync(file));
    const evidence = readImprovementEvidence(file,proof,repositoryRoot,{remember:rememberRevisionFile});
    return {proof:{...proof,local_relative_path:relative},evidence};
  }
  if (isReviewedRevision(proof)) {
    const evidence = readReviewedRevisionEvidence(file, proof, repositoryRoot);
    return { proof: { ...proof, local_relative_path: relative }, evidence };
  }
  const version2 = proof.schema === "augnes.local-canonical-source-correction.v2";
  const review = version2 ? readCandidateReview(file, proof) : null;
  if (version2 && proof.kind === "accepted_main_integration") {
    if (isReviewedIntegration(proof)) parseImprovementJSON(readFileSync(file));
    else if (Object.hasOwn(proof,"integration_case")) throw fail("candidate_integration_unproven");
    return { proof: { ...proof, local_relative_path: relative } };
  }
  const sourceModule = proof.source_module ?? "";
  const nativePreparationRevision = version2 && proof.kind === "source_revision" &&
    sourceModule === "components/workbench/semantic-review/selected-work-source-editor.tsx";
  const modulePattern = version2 ? /^(?:next\.config\.ts|components\/blank-state\/blank-state-client\.tsx|(?:scripts|app|lib|plugins|apps|src)\/[a-zA-Z0-9_./-]+\.(?:mjs|cjs|js|ts|tsx))$/u : /^scripts\/[a-z0-9_/-]+\.mjs$/u;
  if ((!version2 && proof.schema !== "augnes.local-canonical-source-correction.v1") ||
      (version2 ? !ordinaryV2SourceModule(proof) : !modulePattern.test(sourceModule)) || sourceModule.split("/").includes("..") ||
      !/^[a-z][a-z0-9_-]{0,79}$/u.test(proof.defect ?? "") || !sha(proof.fixture_sha256) ||
      !sha(proof.prior_family_id) || ![1, 2].includes(proof.prior_number) || !sha(proof.prior_receipt_fingerprint)) throw fail("source_correction_proof_invalid");
  if (!/^[a-z0-9_-]+\.mjs$/u.test(proof.fixture_artifact ?? "") || !sha(proof.environment_fingerprint)) throw fail("source_correction_fixture_missing");
  const fixture = path.join(path.dirname(file), proof.fixture_artifact), fixtureStat = lstatSync(fixture);
  if (!fixtureStat.isFile() || fixtureStat.isSymbolicLink() || fixtureStat.nlink !== 1 || fixtureStat.size > 64 * 1024 ||
      digest(readFileSync(fixture)) !== proof.fixture_sha256) throw fail("source_correction_fixture_changed");
  for (const [key, expectedExit] of [["before", 1], ["after", 0]]) {
    const witness = proof[key];
    if (!witness || !/^[a-z0-9_-]+\.json$/u.test(witness.artifact ?? "") || !sha(witness.sha256)) throw fail("source_correction_witness_missing");
    const location = path.join(path.dirname(file), witness.artifact), record = read(location);
    if (digest(readFileSync(location)) !== witness.sha256 || record.fixture_sha256 !== proof.fixture_sha256 || record.environment_fingerprint !== proof.environment_fingerprint ||
        record.source_sha256 !== witness.source_sha256 || !sha(witness.source_sha256) || record.result?.exit_code !== expectedExit ||
        record.result?.cancelled !== false || record.result?.timed_out !== false || record.result?.cleanup_completed !== true ||
        record.result?.exit_observed !== true || record.result?.streams_closed !== true || record.result?.remaining_owned_processes !== 0 ||
        record.result?.termination_reason !== "natural_exit" || record.node_version !== CANONICAL_NODE_VERSION ||
        !Number.isFinite(Date.parse(record.finished_at)) || Date.parse(record.finished_at) > Date.now()) throw fail("source_correction_witness_invalid");
    if (key === "after" && Date.parse(record.finished_at) <= Date.parse(read(path.join(path.dirname(file), proof.before.artifact)).finished_at)) throw fail("source_correction_witness_order_invalid");
  }
  if (proof.before.source_sha256 === proof.after.source_sha256) throw fail("source_correction_no_functional_delta");
  return { proof: { ...proof, local_relative_path: relative.split(path.sep).join("/") } };
}

function assertRootLaunch(evidence,live) {
  assertReproducedRootMask();
  verifyBrowserRevisionPreservation(evidence.receipt.cleanup.companion_service.after,live?.service,{requireSameBinding:true});
}

function prepareSourceCorrection({ anchorRoot, repositoryRoot, branch, head, tree, proof, acceptedMain, reserve, stockReceipt = null, retainDependencyPrerequisites = null, preparing = false, gitCurrentStockContract = null, onOrdinaryWatchdogHistory = null, replayRootPredecessor = false, delegatedCorrection = Boolean(stockReceipt?.attempt?.verification_task) }) {
  const { proof: reread, evidence } = readSourceCorrectionMaterial(path.join(repositoryRoot, proof.local_relative_path ?? ""), repositoryRoot);
  if (digest(reread) !== digest(proof) || proof.branch !== branch || proof.head !== head || proof.tree !== tree ||
      !/^[0-9a-f]{40}$/u.test(head) || !/^[0-9a-f]{40}$/u.test(tree)) throw fail("source_correction_identity_invalid");
  if (isMaintenance(proof)) {
    const priorRoot=verifyMaintenanceOriginals(anchorRoot,repositoryRoot,proof,evidence);
    if(acceptedMain!==proof.base || digest(evidence.planner.phases)!==digest(REVIEWED_REVISION_PHASES))throw fail("maintenance_current_target_invalid");
    const rootLayout = isReproducedRootLayout(proof);
    if(reserve && !rootLayout)inspectMaintenanceInputs(repositoryRoot,evidence);
    retainDependencyPrerequisites?.({observations:evidence.dependencies,...(rootLayout?{process_umask:0o022}:{})});
    return ({revisionAuthorization,revisionInputs,revisionLive,assertCurrent})=>{
      if(reserve){
        assertMaintenanceAuthorization(proof,evidence,revisionAuthorization);if(digest(revisionInputs)!==digest(evidence.runtime))throw fail("maintenance_current_runtime_invalid");
        if(evidence.fixture && !rootLayout)assertIntegrationPreparedInputs(repositoryRoot,proof,evidence.fixture.preparation,revisionInputs,revisionLive);
      }
      else {
        if(!validMaintenanceAttempt(stockReceipt.attempt))throw fail("maintenance_attempt_invalid");
        const stored=stockReceipt.attempt.maintenance_authority;
        if(digest(validateMaintenanceAuthorityRecords(proof,evidence,stored.records,{current:false}))!==digest(stored.observations))throw fail("maintenance_historical_authority_invalid");
        for(const expected of evidence.dependencies){
          const record=stockReceipt.inputs?.prepared_dependencies?.find(x=>x.phase_id===expected.phase_id);
          // Failed/incomplete runs retain their history; a passing stock still
          // requires all dependency phases and prerequisites in the receipt owner.
          if(record && (!record.prerequisite || comparePreparedDependencyInputs(expected,record.prerequisite)!=="unchanged"))throw fail("maintenance_prerequisite_invalid");
        }
        if(evidence.fixture&&stockReceipt.inputs&&(stockReceipt.checkout_ownership?.checkout_fingerprint!==evidence.fixture.preparation.checkout_fingerprint||
            digest(stockReceipt.inputs.binding?.runtime_inputs)!==digest(evidence.fixture.preparation.runtime_inputs)||
            gitRevisionInventory(stockReceipt.inputs)!==evidence.fixture.preparation.inventory_sha256))throw fail("maintenance_recorded_preparation_changed");
        if(rootLayout && stockReceipt.inputs)verifyRecordedBrowserPreservation(evidence.receipt.cleanup.companion_service.after,stockReceipt);
      }
      const fresh=maintenanceMaterial(repositoryRoot,proof);verifyMaintenanceOriginals(anchorRoot,repositoryRoot,proof,fresh);
      if(reserve){
        assertMaintenanceAuthorization(proof,fresh,revisionAuthorization);
        // The combined preparation reader below observes all three dependencies.
        if(!rootLayout)inspectMaintenanceInputs(repositoryRoot,fresh);
        if(fresh.fixture)assertIntegrationPreparedInputs(repositoryRoot,proof,fresh.fixture.preparation,revisionInputs,revisionLive);
      }
      if(assertCurrent?.()?.then)throw fail("revision_boundary_must_be_synchronous");
      if(reserve && rootLayout)assertRootLaunch(fresh,revisionLive);
      if(reserve)append(priorRoot,"correction-successor.json",{contract:"augnes.local-canonical-successor.v2",kind:proof.kind,family_id:candidateFamilyId(branch,proof),head,tree,proof_fingerprint:digest(proof),grant_comment_id:proof.authorization.grant_comment_id,grant_sha256:proof.authorization.grant_comment_sha256,reserved_at:new Date().toISOString()});
      if(!validImprovementEdge(read(path.join(priorRoot,"correction-successor.json")),proof,candidateFamilyId(branch,proof)))throw fail("maintenance_edge_invalid");
    };
  }
  if (isImprovement(proof)) {
    const priorRoot = verifyImprovementOriginals(anchorRoot,repositoryRoot,proof,evidence);
    if (acceptedMain !== proof.base || evidence.campaign.target.checkout_fingerprint !== checkoutVerificationFingerprint(repositoryRoot)) throw fail("improvement_current_target_invalid");
    return ({revisionAuthorization,revisionInputs,assertCurrent}) => {
      if (reserve) assertImprovementAuthorization(proof,evidence,revisionAuthorization);
      else {
        if (!validImprovementAttempt(stockReceipt.attempt)) throw fail("improvement_attempt_invalid");
        const stored=stockReceipt.attempt.improvement_authority;
        if (digest(validateImprovementAuthorityRecords(proof,evidence,stored.records,{current:false})) !== digest(stored.observations)) throw fail("improvement_historical_authority_invalid");
      }
      if (reserve && digest(revisionInputs)!==digest(evidence.runtime)) throw fail("improvement_current_runtime_invalid");
      // All physical originals and nested artifacts are reread after observation.
      const fresh=improvementMaterial(repositoryRoot,proof);
      verifyImprovementOriginals(anchorRoot,repositoryRoot,proof,fresh);
      if (reserve) assertImprovementAuthorization(proof,fresh,revisionAuthorization);
      const reservation=path.join(priorRoot,"correction-successor.json");
      // This is the final synchronous boundary, after every expensive read.
      if (assertCurrent?.()?.then) throw fail("revision_boundary_must_be_synchronous");
      if (reserve) append(priorRoot,"correction-successor.json",{contract:"augnes.local-canonical-successor.v2",kind:proof.kind,
        family_id:candidateFamilyId(branch,proof),head,tree,proof_fingerprint:digest(proof),grant_comment_id:proof.authorization.grant_comment_id,
        grant_sha256:proof.authorization.grant_comment_sha256,reserved_at:new Date().toISOString()});
      if (!validImprovementEdge(read(reservation),proof,candidateFamilyId(branch,proof))) throw fail("improvement_edge_invalid");
    };
  }
  if (isReviewedRevision(proof)) {
    if(evidence.stockVerifier) retainDependencyPrerequisites?.({observations:evidence.stockVerifier.prepared_dependencies.map(row=>row.after)});
    if (evidence.integrationBudget) retainDependencyPrerequisites?.({
      observations: [evidence.integrationBudget.after.dependencies,
        ...(evidence.generatedStockBrowser ? [evidence.generatedStockBrowser] : [])],
      ...(evidence.preparedEligibility ? { process_umask: evidence.integrationBudget.process_umask } : {}),
    });
    if (evidence.selectiveWorkload) retainDependencyPrerequisites?.({ observations: [evidence.selectiveWorkload.after.dependencies] });
    if (evidence.identityBudget) retainDependencyPrerequisites?.({ observations: [evidence.identityBudget.dependencies_after] });
    const priorRoot = verifyRevisionOriginals(anchorRoot, repositoryRoot, proof);
    const successor = { contract: "augnes.local-canonical-successor.v2", kind: "reviewed_revision",
      family_id: candidateFamilyId(branch, proof), head, tree, proof_fingerprint: digest(proof) };
    return ({ revisionAuthorization, revisionInputs, revisionLive, assertCurrent = null }) => {
    if (digest(reread) !== digest(proof)) throw fail("source_correction_identity_invalid");
    verifyGitInputPublication(proof,evidence.original,args=>execFileSync("git",["--no-replace-objects",...args],{cwd:repositoryRoot,timeout:10000,stdio:["ignore","pipe","pipe"]}));
    const capability = revisionCapabilities.get(revisionAuthorization);
    if (!capability || capability.proof !== digest(proof) || capability.observations !== digest(revisionAuthorization.observations) ||
        !revisionEqual(revisionInputs, evidence.inputs) || acceptedMain !== proof.base ||
        (Date.parse(revisionAuthorization.observations.execution_commission.timestamp) <= Date.parse(evidence.completion.finished_at) ||
         !isReviewedRevision(evidence.prior.source_correction) && Date.parse(revisionAuthorization.observations.accepted_revision.timestamp) <= Date.parse(evidence.completion.finished_at)) && proof.commission.ordinal === 1 ||
        isBrowserRevision(proof) && Date.parse(revisionAuthorization.observations.contract_review.timestamp) <=
          Math.max(Date.parse(evidence.focused.finished_at), Date.parse(evidence.source.reviewed_at), Date.parse(evidence.completion.finished_at)) ||
        evidence.dependencySafety && !capability.prospectiveDependencySafety ||
        !!evidence.postPass !== !!capability.prospectivePostPass ||
        evidence.externalSettlement && (!capability.prospectiveSettlement ||
          Date.parse(revisionAuthorization.observations.settlement_review.timestamp) <= Date.parse(evidence.externalSettlement.restored.diagnostics.finished_at)))
      throw fail("revision_authenticated_authority_required");
    const liveBinding = digest(revisionLive);
    if (usesRevisionInventory(proof)) {
      if (isWholeFileGitRevision(proof) && (gitRevisionInventory(revisionLive?.inputInventory) !== proof.inputs.inventory_sha256 ||
          stockReceipt && gitRevisionInventory(stockReceipt.inputs) !== proof.inputs.inventory_sha256))
        throw fail("revision_git_target_unverified");
      const sourceDecision = isInventoryBoundRevision(proof) && proof.commission.ordinal === 2
        ? revisionAuthorization.observations.contract_review : revisionAuthorization.observations.accepted_revision;
      let inventoryMatches = revisionLive?.inventory === proof.inputs.inventory_sha256;
      if (!reserve && stockReceipt?.receipt_version === 4 && isSingleInvocationRevision(proof) &&
          gitCurrentStockContract === GIT_CURRENT_STOCK_COMPARISON) {
        // First seal both raw identities. Compatibility concerns current
        // applicability only; the receipt/proof pin remains byte-for-byte exact.
        inventoryMatches = gitRevisionInventory(stockReceipt.inputs) === proof.inputs.inventory_sha256 &&
          gitRevisionInventory(revisionLive?.inputInventory) === revisionLive?.inventory &&
          gitRevisionStockComparison(stockReceipt.inputs, revisionLive.inputInventory, gitCurrentStockContract).equivalent;
      }
      if (!inventoryMatches ||
          (evidence.retainedObservation || evidence.postPass) && Date.parse(revisionAuthorization.observations.forward_decision.timestamp) <= Date.parse(evidence.completion.finished_at) ||
          isGitObservationSuccessor(proof) && Date.parse(revisionAuthorization.observations.task_delegation.timestamp) <= Date.parse(evidence.completion.finished_at) ||
          // This acceptance covers the complete ordinary settlement, whose
          // final record is later than the focused/source material alone.
          Date.parse(sourceDecision.timestamp) <= Math.max(Date.parse(evidence.source.reviewed_at), Date.parse(evidence.focused.finished_at),
            ...(evidence.ordinaryInitial ? [Date.parse(evidence.ordinaryInitial.record.recorded_at)] : [])))
        throw fail("revision_git_target_unverified");
    }
    // The historical blocked receipt is never reclassified. Admission after it
    // requires fresh, physically safe preparation under the corrected owner.
    // This is a current-input gate, not a pre-install dependency freeze.
    if (reserve && evidence.retainedObservation) verifyRetainedWebInput(repositoryRoot,evidence.retainedObservation);
    if (reserve && evidence.dependencySafety) for (const expected of evidence.focused.prospective_dependencies) {
      const current = observePreparedDependencyInputs({ repositoryRoot, phaseId: expected.phase_id });
      if (comparePreparedDependencyInputs(expected, current) !== "unchanged") throw fail("revision_prospective_dependencies_changed");
    }
    if (evidence.integrationBudget) inspectCurrentIntegrationBudgetInputs(repositoryRoot, evidence.integrationBudget, stockReceipt);
    if (evidence.selectiveWorkload) inspectCurrentSelectiveFixtureWorkloadInputs(repositoryRoot, evidence.selectiveWorkload, stockReceipt);
    if (evidence.identityBudget) inspectCurrentIdentityBudgetInputs(repositoryRoot, evidence.identityBudget, stockReceipt);
    if (evidence.generatedStockBrowser) inspectGeneratedStockBrowserInputs(repositoryRoot, evidence.generatedStockBrowser);
    if (evidence.stockVerifier) {
      inspectCurrentCommonDriverInputs(repositoryRoot,evidence.stockVerifier);
      if(stockReceipt)for(const row of evidence.stockVerifier.prepared_dependencies){
        const actual=stockReceipt.inputs?.prepared_dependencies?.find(value=>value.phase_id===row.phase_id);
        if(!actual?.prerequisite||comparePreparedDependencyInputs(row.after,actual.prerequisite)!=="unchanged")throw fail("revision_stock_verifier_inputs_changed");
      }
    }
    if (evidence.preparedEligibility) {
      if (process.umask() !== evidence.integrationBudget.process_umask) throw fail("revision_dependency_process_settings_changed");
      if (stockReceipt) for (const expected of [evidence.integrationBudget.after.dependencies, evidence.generatedStockBrowser]) {
        const observed = stockReceipt.inputs.prepared_dependencies.find(value => value.phase_id === expected.phase_id);
        if (!observed || !revisionEqual(observed.prerequisite, expected) || comparePreparedDependencyInputs(expected, observed.before) !== "unchanged")
          throw fail("revision_prepared_dependency_eligibility_unverified");
      }
    }
    // Mutable tree/ownership/input checks may block. Freshness is evaluated
    // after them, immediately before the exclusive append, never before them.
    if (assertCurrent?.()?.then) throw fail("revision_boundary_must_be_synchronous");
    if (capability.proof !== digest(proof) || capability.observations !== digest(revisionAuthorization.observations) ||
        !revisionEqual(revisionInputs,evidence.inputs) || digest(revisionLive) !== liveBinding) throw fail("revision_authenticated_authority_required");
    if (evidence.externalSettlement) assertReviewedRevisionLiveSettlement(evidence.externalSettlement, revisionLive);
    if (evidence.ordinaryInitial) verifyOrdinaryInitialCurrent(evidence.ordinaryInitial,revisionLive);
    if (usesRevisionInventory(proof) || isBrowserRevision(proof))
      verifyBrowserRevisionPreservation(isProspectiveRequalification(proof) ? evidence.prospective.current.companion : evidence.original.cleanup.companion_service.after,
        usesRevisionInventory(proof) ? revisionLive?.service : revisionLive, {requireSameBinding:isInventoryBoundRevision(proof) || isSerialAggregateRevision(proof)});
    if (reserve) append(priorRoot, "correction-successor.json", successor);
    if (!revisionEqual(read(path.join(priorRoot, "correction-successor.json")), successor)) throw fail("revision_successor_already_bound");
    return;
    };
  }
  // Validate the immutable material before the asynchronous current observer.
  // The existing read scope seals it through the final input/append boundary.
  let preparedMaterialIntegration=null;
  if(isReviewedIntegration(proof)){
    const root=path.join(anchorRoot,".augnes-local-verification/families",proof.prior_family_id);
    const prior=read(path.join(root,`attempt-${proof.prior_number}.json`)),completion=read(path.join(root,`completion-${proof.prior_number}.json`));
    if(integrationRevisionBasis(prior.source_correction,proof)||followsWatchdogIntegration(prior,completion,proof)){
      preparedMaterialIntegration=readReviewedIntegration(repositoryRoot,proof,prior,completion,anchorRoot,reserve||preparing);
      if (isCompanionMatrixIntegration(proof)) {
        const originalProof = readSourceCorrectionProof(path.join(repositoryRoot,prior.source_correction.local_relative_path),repositoryRoot);
        integrationRequire(digest(originalProof) === digest(prior.source_correction),"predecessor_proof_changed");
        prepareSourceCorrection({anchorRoot,repositoryRoot,branch,head:prior.head,tree:prior.tree,proof:originalProof,
          acceptedMain:preparedMaterialIntegration.reviewedPredecessor.receipt.repository.base_sha,reserve:false})({});
      } else if (prior.source_correction) verifyRevisionOriginals(anchorRoot,repositoryRoot,prior.source_correction);
    }
  }
  return ({ assertCurrent = null, revisionAuthorization = null, revisionInputs = null, revisionLive = null }) => {
  const priorRoot = path.join(anchorRoot, ".augnes-local-verification", "families", proof.prior_family_id);
  if (realpathSync(priorRoot) !== priorRoot) throw fail("source_correction_unsafe_predecessor");
  const prior = read(path.join(priorRoot, `attempt-${proof.prior_number}.json`));
  const completion = read(path.join(priorRoot, `completion-${proof.prior_number}.json`));
  const materialIntegration=followsSuccessfulReviewedIntegration(prior,completion,proof);
  const watchdogIntegration=followsWatchdogIntegration(prior,completion,proof);
  const sourceInvalidation = delegatedCorrection && proof.schema === "augnes.local-canonical-source-correction.v2" &&
    proof.kind === "source_revision" && completion.disposition === "input_invalidation" && !VERIFIER_MODULES.includes(proof.source_module);
  // A separately delegated integration is reviewed by its exact diff and
  // ancestry. Its merge shape does not prove or disprove a prior repair.
  const settledIntegration = delegatedCorrection && proof.kind === "accepted_main_integration" &&
    eligibleInterruptionPredecessor(prior) && eligibleInterruptionPredecessor({source_correction:proof});
  if (isReviewedRevision(prior.source_correction) && !materialIntegration) throw fail("attempt_revision_commission_terminal");
  if (hasMaintenanceMarker(prior) && !followsSuccessfulMaintenance(prior, completion, proof)) throw fail("maintenance_terminal");
  if (hasImprovementMarker(prior)) throw fail("improvement_terminal");
  if (hasRetiredQualificationMarker(prior)) throw fail("qualification_route_retired");
  if (prior.branch !== branch || prior.attempt_id !== proof.prior_attempt_id || prior.head === head || prior.tree === tree ||
      completion.attempt_id !== prior.attempt_id || completion.receipt_fingerprint !== proof.prior_receipt_fingerprint ||
      completion.cleanup_complete !== true ||
      readdirSync(priorRoot).includes(`attempt-${proof.prior_number + 1}.json`) ||
      !sourceInvalidation && !(proof.schema === "augnes.local-canonical-source-correction.v2" ?
        (proof.kind === "verifier_correction" ? ["safety_violation", "input_invalidation"] : proof.kind === "accepted_main_integration" ? (watchdogIntegration?["product_failure"]:settledIntegration?["completed_success", "product_failure", "unclassified_timeout"]:["completed_success"]) : ["completed_success", "product_failure", "user_cancellation"]) :
        ["product_failure", "user_cancellation"]).includes(completion.disposition)) throw fail("source_correction_predecessor_invalid");
  const git = args => execFileSync("git", args, { cwd: repositoryRoot, timeout: 10000, maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  git(["merge-base", "--is-ancestor", prior.head, head]);
  if (git(["rev-parse", `${head}^{tree}`]).toString().trim() !== tree) throw fail("source_correction_source_mismatch");
  if (proof.schema === "augnes.local-canonical-source-correction.v2") {
    const proofFile = path.join(repositoryRoot, proof.local_relative_path);
    const review = readCandidateReview(proofFile, proof);
    const originalFile = path.join(repositoryRoot, proof.prior_receipt_path);
    if (realpathSync(originalFile) !== originalFile) throw fail("candidate_prior_receipt_unsafe");
    const original = read(originalFile, 512 * 1024), originalValue = { ...original }; delete originalValue.integrity;
    if (hasRetiredQualificationMarker(original)) throw fail("qualification_route_retired");
    if ((settledIntegration || sourceInvalidation) && (!verifyReceiptIntegrity(original) || digest(original.attempt ?? null) !== digest(prior) ||
        original.repository?.repository_id !== "hynk-studio/augnes" ||
        original.repository?.origin !== "https://github.com/hynk-studio/augnes.git"))
      throw fail("candidate_review_binding_invalid");
    if (digest(originalValue) !== proof.prior_receipt_fingerprint || original.integrity?.content_fingerprint !== proof.prior_receipt_fingerprint ||
        original.run?.id !== prior.attempt_id || original.repository?.head_sha !== prior.head || original.repository?.tree_sha !== prior.tree ||
        original.outcome?.disposition !== completion.disposition || original.cleanup?.completed !== true ||
        review.predecessor_head !== prior.head || review.predecessor_tree !== prior.tree ||
        Date.parse(review.reviewed_at) <= Date.parse(completion.finished_at) ||
        review.delta_sha256 !== digest(git(["diff", "--binary", "--no-ext-diff", "--no-textconv", prior.head, head, "--"])) ||
        digest(review.changed_paths) !== digest(candidateChangedPaths(git, prior.head, head)))
      throw fail("candidate_review_binding_invalid");
    if (sourceInvalidation) {
      // The source observer can stop the phase before the input monitor records the file.
      // Only a single, restored execution input can use ordinary product correction.
      const inputs = original.inputs, fault = inputs?.first_fault;
      const file = DECLARED_CONFIG_FILES.find((_, i) => fault?.resource === `declared-config-${i}`);
      const resource = inputs?.resources?.find(r => r.id === fault?.resource);
      const events = inputs?.events?.filter(e => !nonFaultInputChange(e.disposition));
      const change = events?.[0];
      if (!file || original.outcome.first_fault?.resource !== "source" ||
          original.outcome.first_fault.disposition !== completion.disposition || original.cleanup.remaining_owned_processes !== 0 ||
          inputs.secondary_faults?.length !== 0 || events?.length !== 1 || change.resource !== fault.resource ||
          change.observed_at !== fault.observed_at || change.monotonic_ns !== fault.monotonic_ns ||
          change.classification !== "execution" || resource?.classification !== "execution" ||
          change.identity !== inputEventIdentity(change) || change.disposition !== completion.disposition ||
          classifyInputChange(resource.before, change.after, resource, inputs) !== completion.disposition ||
          !sha(change.after?.sha256) || change.after.sha256 === resource.before.sha256 ||
          digest(git(["show", `${prior.head}:${file}`])) !== resource.before.sha256 ||
          git(["diff", "--raw", "--no-renames", prior.head, head, "--", file]).length !== 0)
        throw fail("candidate_source_invalidation_unproven");
    }
    if (proof.kind === "verifier_correction" && !VERIFIER_MODULES.includes(proof.source_module))
      throw fail("candidate_guard_correction_unproven");
    if ((sourceInvalidation || proof.kind === "verifier_correction") &&
        (original.inputs?.first_fault?.disposition !== completion.disposition || review.addresses_disposition !== completion.disposition ||
        review.prior_fault_fingerprint !== digest(original.inputs.first_fault) || review.addresses_resource !== original.inputs.first_fault.resource))
      throw fail("candidate_guard_correction_unproven");
    if (proof.kind === "accepted_main_integration") {
      if (!/^[0-9a-f]{40}$/u.test(acceptedMain ?? "") || proof.accepted_main !== acceptedMain || original.repository.base_sha === acceptedMain ||
          (!isReviewedIntegration(proof) && (Object.hasOwn(proof,"integration_case") ||
          // Keep the old interpretation for historical proofs without a PR
          // delegation. For an exact delegated target, the full reviewed
          // diff above and ancestry on both sides are the binding.
          !settledIntegration && (git(["show", "-s", "--format=%P", head]).toString().trim() !== `${prior.head} ${acceptedMain}` ||
          !matchesReadOnlyMergeTree(git, prior.head, acceptedMain, head)))))
        throw fail("candidate_integration_unproven");
      git(["merge-base", "--is-ancestor", acceptedMain, head]);
      if (isReviewedIntegration(proof)) {
        const material=preparedMaterialIntegration??readReviewedIntegration(repositoryRoot,proof,prior,completion,anchorRoot);
        if(isOrdinaryWatchdogIntegration(proof))onOrdinaryWatchdogHistory?.(material.ordinaryPredecessor.accounting);
        if (materialIntegration||watchdogIntegration) {
          retainDependencyPrerequisites?.({observations:material.preparation.dependencies});
          if (reserve || preparing) assertIntegrationPreparedInputs(repositoryRoot,proof,material.preparation,revisionInputs,revisionLive);
          else if (stockReceipt?.inputs) {
            integrationRequire(digest(stockReceipt.inputs.binding?.runtime_inputs)===digest(material.preparation.runtime_inputs)&&
              gitRevisionInventory(stockReceipt.inputs)===material.preparation.inventory_sha256,"recorded_preparation_changed");
            for (const expected of material.preparation.dependencies) {
              const observed=stockReceipt.inputs.prepared_dependencies?.find(x=>x.phase_id===expected.phase_id);
              if(observed)integrationRequire(observed.prerequisite&&comparePreparedDependencyInputs(expected,observed.prerequisite)==="unchanged","recorded_prerequisite_changed");
            }
          }
          if(watchdogIntegration){
            const preserved=material.reviewedPredecessor.receipt.cleanup.companion_service.after;
            if(reserve||preparing)verifyBrowserRevisionPreservation(preserved,revisionLive?.service,{requireSameBinding:true});
            else if(replayRootPredecessor || isCompanionMatrixIntegration(proof) && stockReceipt?.inputs)verifyRecordedBrowserPreservation(preserved,stockReceipt);
            else if(stockReceipt?.inputs)verifyBrowserRevisionPreservation(preserved,{state:stockReceipt.cleanup?.companion_service?.after,
              diagnostics:stockReceipt.cleanup?.companion_service?.observations?.after},{requireSameBinding:true});
          }
        }
        if (!preparing) {
          if (reserve) assertIntegrationAuthorization(proof,material,revisionAuthorization);
          else if (!validReviewedIntegrationAttempt(stockReceipt?.attempt) ||
            digest(validateIntegrationAuthorityRecords(proof,material,stockReceipt.attempt.integration_authority.records,{current:false,executionAt:stockReceipt.attempt.started_at})) !== digest(stockReceipt.attempt.integration_authority.observations))
            throw fail("integration_historical_authority_invalid");
        }
      }
    }
  }
  if (!(proof.schema === "augnes.local-canonical-source-correction.v2" && proof.kind === "accepted_main_integration")) {
    const beforeWitness = read(path.join(path.dirname(path.join(repositoryRoot, proof.local_relative_path)), proof.before.artifact));
    if (Date.parse(beforeWitness.finished_at) <= Date.parse(completion.finished_at)) throw fail("source_correction_witness_predates_settlement");
    if (digest(git(["show", `${prior.head}:${proof.source_module}`])) !== proof.before.source_sha256 ||
        digest(git(["show", `${head}:${proof.source_module}`])) !== proof.after.source_sha256) throw fail("source_correction_source_mismatch");
  }
  const successor = { family_id: candidateFamilyId(branch, proof), head, tree, proof_fingerprint: digest(proof) };
  const reservation = path.join(priorRoot, "correction-successor.json");
  if (assertCurrent?.()?.then) throw fail("revision_boundary_must_be_synchronous");
  if (preparing) {
    if (pathPresent(reservation) || pathPresent(path.join(anchorRoot,".augnes-local-verification/families",successor.family_id)))
      throw fail("attempt_candidate_superseded");
    return;
  }
  // Source/ownership/input observers above may block. Recheck this selected
  // finite commission after the last mutable boundary, immediately before wx.
  if(reserve&&watchdogIntegration)assertIntegrationAuthorization(proof,preparedMaterialIntegration,revisionAuthorization);
  if (reserve) {
    append(priorRoot, "correction-successor.json", successor);
  }
  if (digest(read(reservation)) !== digest(successor)) throw fail("source_correction_successor_already_bound");
  };
}

const VERIFIER_MODULES = Object.freeze([
  "scripts/local-canonical-inputs.mjs", "scripts/local-canonical-browser-identity.mjs",
  "scripts/local-canonical-attempts.mjs", "scripts/local-canonical-receipt.mjs",
  "scripts/run-local-canonical-verification.mjs",
]);

// A retained source-review record is an auditable scope/input binding, not a
// signature, semantic proof, independent attestation or grant of authority.
// All actual permission still comes from the task. No hash-only reset exists.
function verifyRevisionOriginals(anchorRoot, repositoryRoot, proof, materialFile = null) {
  const priorRoot = path.join(anchorRoot, ".augnes-local-verification", "families", proof.prior_family_id);
  if (realpathSync(priorRoot) !== priorRoot || revisionDirectoryEntries(priorRoot).includes(`attempt-${proof.prior_number + 1}.json`)) throw fail("revision_latest_settled_required");
  if (hasMaintenanceMarker(read(path.join(priorRoot,`attempt-${proof.prior_number}.json`)))) throw fail("maintenance_terminal");
  if (hasImprovementMarker(read(path.join(priorRoot,`attempt-${proof.prior_number}.json`)))) throw fail("improvement_terminal");
  for (const kind of ["attempt", "completion"]) {
    const actual = path.join(priorRoot, `${kind}-${proof.prior_number}.json`); read(actual);
    if (digest(readFileSync(actual)) !== proof.originals[kind].sha256) throw fail("revision_original_ledger_changed");
  }
  const receiptFile = path.join(repositoryRoot, ".augnes-local-verification", "receipts", `${proof.prior_attempt_id}.json`);
  read(receiptFile, 512 * 1024);
  if (digest(readFileSync(receiptFile)) !== proof.originals.receipt.sha256) throw fail("revision_original_receipt_changed");
  if (isWholeFileGitRevision(proof)) {
    const folder = path.dirname(materialFile ?? path.join(repositoryRoot, proof.local_relative_path));
    const { whole_file_change: change } = JSON.parse(revisionArtifact(folder, proof.focused));
    const name = "verify-local-receipt.log";
    const locations = [`.augnes-local-verification/logs/${proof.prior_attempt_id}/${name}`, "../evidence/" + name];
    if (!locations.includes(change?.stock_capture)) throw fail("revision_original_stock_path_invalid");
    for (const relative of locations) {
      const capture = path.resolve(repositoryRoot, relative);
      if (relative === change.stock_capture || pathPresent(capture))
        revisionArtifact(path.dirname(capture), {artifact: name, sha256: proof.originals.stock.sha256});
    }
  }
  if (isOrdinaryInitialPreparationRevision(proof)) {
    const folder=path.dirname(materialFile ?? path.join(repositoryRoot,proof.local_relative_path));
    const focused=JSON.parse(revisionArtifact(folder,proof.focused)),original=JSON.parse(revisionArtifact(folder,proof.originals.receipt));
    const phase=original.phases.find(value=>value.id==="operability"),relative=phase.log?.relative_path;
    if(relative!==`.augnes-local-verification/logs/${proof.prior_attempt_id}/operability.log` ||
        !/^\.augnes-local-verification\/logs\/[A-Za-z0-9_-]+\/operability\.log$/u.test(relative))
      throw fail("revision_ordinary_initial_original_log_invalid");
    const file=path.join(repositoryRoot,relative),before=lstatSync(file,{bigint:true});
    if(realpathSync(file)!==file || !before.isFile() || before.isSymbolicLink() || before.nlink!==1n ||
        (before.mode&0o022n) || before.uid!==BigInt(process.getuid()) || before.size>2n*1024n*1024n || before.size!==BigInt(phase.log.bytes))
      throw fail("revision_ordinary_initial_original_log_unsafe");
    const content=readFileSync(file),after=lstatSync(file,{bigint:true});
    if(!revisionEqual(fileIdentity(before),fileIdentity(after)) || content.length!==phase.log.bytes ||
        !content.equals(revisionArtifact(folder,focused.native_failure.log,2*1024*1024)))
      throw fail("revision_ordinary_initial_original_log_changed");
    rememberRevisionFile(file,content);
  }
  if (isSerialAggregateRevision(proof)) {
    const folder=path.dirname(materialFile ?? path.join(repositoryRoot,proof.local_relative_path));
    const incident=JSON.parse(revisionArtifact(folder,proof.incident));
    const relative=incident.log_identity?.relative_path;
    if (!/^\.augnes-local-verification\/logs\/[A-Za-z0-9_-]+\/e2e-project-experience\.log$/u.test(relative ?? "")) throw fail("serial_original_log_unsafe");
    const file=path.join(repositoryRoot,relative), stat=lstatSync(file);
    if (realpathSync(file)!==file || !stat.isFile() || stat.isSymbolicLink() || stat.nlink!==1 || (stat.mode & 0o022) || stat.size>4*1024*1024 ||
        stat.size!==incident.log_identity.bytes)
      throw fail("serial_original_log_changed");
    const logBytes=readFileSync(file);
    if(logBytes.length!==stat.size || digest(logBytes)!==incident.log_identity.sha256) throw fail("serial_original_log_changed");
    rememberRevisionFile(file,logBytes);
    if (incident.capture) {
      // The complete capture may predate preparation outside the checkout.
      // Bind that exact regular local original, not just a copied excerpt.
      const capture=incident.capture_identity, original=capture?.path;
      if (typeof original!=="string" || !path.isAbsolute(original) || !original.endsWith(".log")) throw fail("serial_original_capture_unsafe");
      const info=lstatSync(original);
      if (realpathSync(original)!==original || !info.isFile() || info.isSymbolicLink() || info.nlink!==1 || (info.mode & 0o022) || info.size>8*1024*1024 ||
          info.size!==capture.bytes || capture.sha256!==incident.capture.sha256)
        throw fail("serial_original_capture_changed");
      const captureBytes=readFileSync(original);
      if(captureBytes.length!==info.size || digest(captureBytes)!==capture.sha256) throw fail("serial_original_capture_changed");
      rememberRevisionFile(original,captureBytes);
    }
  }
  const budgetPhase = fixtureValidityWindowEvidence(proof) || isProspectiveRequalification(proof) ? "unit" : verifierLifecycleEvidence(proof) ? "authority" : preparedEligibilityEvidence(proof) ? PREPARED_ELIGIBILITY_PHASE : generatedStockEvidence(proof) ? GENERATED_STOCK_PHASE : fixtureBudgetFailurePhase(proof.commission?.evidence_kind);
  if (budgetPhase) {
    const folder=path.dirname(materialFile??path.join(repositoryRoot,proof.local_relative_path));
    const focused=JSON.parse(revisionArtifact(folder,proof.focused));
    const incident=(isProspectiveRequalification(proof) ? focused.prospective : focused.regression)?.incident,relative=incident?.log_identity?.relative_path;
    if(relative!==`.augnes-local-verification/logs/${proof.prior_attempt_id}/${budgetPhase}.log`)throw fail("revision_fixture_budget_original_log_invalid");
    const file=path.join(repositoryRoot,relative),stat=lstatSync(file);
    if(realpathSync(file)!==file||!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||(stat.mode&0o022)||stat.size>2*1024*1024||
      stat.size!==incident.log_identity.bytes||incident.log.sha256!==incident.log_identity.sha256)
      throw fail("revision_fixture_budget_original_log_changed");
    const logBytes=readFileSync(file);
    if(logBytes.length!==stat.size || digest(logBytes)!==incident.log.sha256) throw fail("revision_fixture_budget_original_log_changed");
    rememberRevisionFile(file,logBytes);
  }
  if(stockVerifierEvidence(proof)){
    const folder=path.dirname(materialFile??path.join(repositoryRoot,proof.local_relative_path));
    const focused=JSON.parse(revisionArtifact(folder,proof.focused)),incident=focused.predecessor;
    const relative=incident?.native_log?.relative_path;
    if(relative!==`.augnes-local-verification/logs/${proof.prior_attempt_id}/e2e-project-experience.log`)
      throw fail("revision_stock_original_log_invalid");
    // Match the actual retained originals as well as the packaged copies. The
    // existing validation scope seals them across every asynchronous observer.
    for(const [original,ref,size,maximum]of [
      [path.join(repositoryRoot,relative),incident.native_log.artifact,incident.native_log.bytes,2*1024*1024],
      [incident.outer_capture.original_path,incident.outer_capture.artifact,incident.outer_capture.bytes,5*1024*1024],
    ]){
      if(typeof original!=="string"||!path.isAbsolute(original)||!original.endsWith(".log"))throw fail("revision_stock_original_log_invalid");
      const before=lstatSync(original,{bigint:true});
      if(realpathSync(original)!==original||!before.isFile()||before.isSymbolicLink()||before.nlink!==1n||
        (before.mode&0o022n)||before.uid!==BigInt(process.getuid())||before.size>BigInt(maximum)||before.size!==BigInt(size))
        throw fail("revision_stock_original_log_unsafe");
      const content=readFileSync(original),after=lstatSync(original,{bigint:true});
      if(!revisionEqual(fileIdentity(before),fileIdentity(after))||content.length!==size||digest(content)!==ref.sha256||
        !content.equals(revisionArtifact(folder,ref,maximum)))throw fail("revision_stock_original_log_changed");
      rememberRevisionFile(original,content);
    }
  }
  return priorRoot;
}

// Name-only output with NUL framing is a Git tree inventory, not a
// shell argument or a local filesystem path. Do not rely on Git's display
// quoting or exclude normal paths such as Next's [projectId] segments.
function candidateChangedPaths(git, from, to) {
  const paths = new TextDecoder("utf-8", { fatal:true, ignoreBOM:true }).decode(git(["diff", "--name-only", "-z", from, to, "--"]));
  return paths.split("\0").slice(0, -1).sort();
}

function validCandidateReviewPath(value) {
  return typeof value === "string" && !/[\u0000-\u001f\u007f\\]/u.test(value) &&
    value.split("/").every(part => part && part !== "." && part !== "..");
}

function readCandidateReview(file, proof) {
  if (!["source_revision", "verifier_correction", "accepted_main_integration"].includes(proof.kind) ||
      !sha(proof.prior_family_id) || ![1, 2].includes(proof.prior_number) || !sha(proof.prior_receipt_fingerprint) ||
      !/^\.augnes-local-verification\/receipts\/[A-Za-z0-9_-]+\.json$/u.test(proof.prior_receipt_path ?? "") ||
      !/^[a-z0-9_-]+\.json$/u.test(proof.review?.artifact ?? "") || !sha(proof.review?.sha256)) throw fail("candidate_review_missing");
  const location = path.join(path.dirname(file), proof.review.artifact), review = read(location);
  if (digest(readFileSync(location)) !== proof.review.sha256 || review.schema !== "augnes.local-canonical-candidate-review.v1" ||
      review.head !== proof.head || review.tree !== proof.tree || review.kind !== proof.kind ||
      review.source_review !== "complete" || !sha(review.delta_sha256) ||
      !Array.isArray(review.changed_paths) || review.changed_paths.length === 0 ||
      !review.changed_paths.every(validCandidateReviewPath) ||
      typeof review.authority_reference !== "string" || !/^https:\/\/github\.com\/hynk-studio\/augnes\/(?:issues|pull)\/[0-9]+(?:#[A-Za-z0-9_-]+)?$/u.test(review.authority_reference) ||
      !Number.isFinite(Date.parse(review.reviewed_at)) || Date.parse(review.reviewed_at) > Date.now()) throw fail("candidate_review_invalid");
  return review;
}

// The explicitly selected integration case reads existing immutable objects.
// Content comparisons and the optional policy text merge do not write objects.
export const INTEGRATION_ACCEPT = "Accept this reviewed integration candidate and its complete source delivery.";
export const INTEGRATION_GRANT = "Commission one qualification of this reviewed integration with an explicit budget.";
const integrationCapabilities = new WeakMap();
const integrationRequire = (ok,code) => {if(!ok)throw fail("integration_"+code);};
const integrationKeys = (v,keys) => integrationRequire(v && typeof v === "object" && !Array.isArray(v) &&
  digest(Object.keys(v).sort())===digest(keys.split(" ").sort()),"shape_invalid");
export const integrationTarget = p => ({repository:"hynk-studio/augnes",origin:"https://github.com/hynk-studio/augnes.git",
  ...Object.fromEntries("pull_request branch base head tree prior_family_id prior_number prior_attempt_id prior_receipt_fingerprint".split(" ").map(k=>[k,p[k]])),
  integration_sha256:digest(p.integration)});
const integrationGit = root => args => execFileSync("git",["--no-replace-objects",...args],
  {cwd:root,timeout:10000,maxBuffer:16*1024*1024,stdio:["ignore","pipe","pipe"]});
const integrationPaths = (git,a,b) => git(["diff","--name-only","--no-renames",a,b,"--"]).toString().trim().split("\n").filter(Boolean).sort();
const integrationDelta = (git,a,b,paths=[]) => digest(git(["diff","--binary","--no-ext-diff","--no-textconv","--no-renames",a,b,"--",...paths]));
const treeEntries = (git,ref) => new Map(git(["ls-tree","-rz","--full-tree",ref]).toString().split("\0").filter(Boolean).map(row=>{
  const split=row.indexOf("\t");return [row.slice(split+1),row.slice(0,split)];
}));

// New deliveries explicitly select complete verifier-integration accounting.
// Existing absent-selector proofs retain their strict union/single correction.
const verifierIntegrationPath = name => name === ".github/LOCAL_CANONICAL_VERIFICATION.md" ||
  /^scripts\/(?:(?:local-canonical|canonical|test-local-canonical|test-canonical|prepare-local-canonical|run-local-canonical)-[A-Za-z0-9_-]+|run-canonical-test-suite|fixtures\/local-canonical-[A-Za-z0-9_-]+)\.mjs$/u.test(name);
const verifierIntegrationEntries = entries => entries.length<=200 && entries.every(row=>verifierIntegrationPath(row.path) &&
  Object.entries(row).every(([key,value])=>key==="path" || value===null || /^100(?:644|755) blob [a-f0-9]{40}$/u.test(value)));

// Read-only capture and validation share the existing Git owner. Every supplied
// entry/delta is still compared with these immutable objects at each boundary.
export function observeReviewedIntegrationSource(root,{predecessor,acceptedMain,commit,head,deliveryRevision=REVIEWED_INTEGRATION_DELIVERY}) {
  const git=integrationGit(root),identity=ref=>git(["rev-parse",ref+"^{tree}"]).toString().trim();
  const adoptedMerge = deliveryRevision === ADOPTED_FIXTURE_MERGE;
  integrationRequire(adoptedMerge ? head === commit : deliveryRevision === REVIEWED_INTEGRATION_DELIVERY, "delivery_invalid");
  integrationRequire([predecessor,acceptedMain,commit,head].every(x=>/^[a-f0-9]{40}$/u.test(x??"")),"topology_invalid");
  integrationRequire(git(["show","-s","--format=%P",commit]).toString().trim()===`${predecessor} ${acceptedMain}`,"topology_invalid");
  const mergeBases = git(["merge-base", ...(adoptedMerge ? ["--all"] : []), predecessor, acceptedMain]).toString().trim().split("\n");
  if (adoptedMerge) integrationRequire(mergeBases.length === 1, "fixture_merge_base_ambiguous");
  const [mergeBase] = mergeBases;
  const base=treeEntries(git,mergeBase),previous=treeEntries(git,predecessor),main=treeEntries(git,acceptedMain),actual=treeEntries(git,commit);
  const overlaps=[],adjustments=[];
  for(const name of [...new Set([...base.keys(),...previous.keys(),...main.keys(),...actual.keys()])].sort()){
    const b=base.get(name),a=previous.get(name),m=main.get(name),value=actual.get(name);
    if(a!==b&&m!==b&&a!==m)overlaps.push({path:name,base:b??null,predecessor:a??null,main:m??null,result:value??null});
    else {const expected=a===b?m:a;if(expected!==value)adjustments.push({path:name,expected:expected??null,result:value??null});}
  }
  integrationRequire(verifierIntegrationEntries(overlaps)&&verifierIntegrationEntries(adjustments),"verifier_scope_invalid");
  if (adoptedMerge) {
    integrationRequire(mergeBase !== predecessor && mergeBase !== acceptedMain && adjustments.length === 0, "fixture_merge_not_adopted");
    // The original Native integration had a clean, two-sided edit to the
    // verification policy. Reconstruct its text without writing Git objects.
    for (const row of overlaps) {
      const entries = [row.predecessor, row.base, row.main, row.result];
      integrationRequire(row.path === ".github/LOCAL_CANONICAL_VERIFICATION.md" &&
        entries.every(entry => typeof entry === "string" && /^100644 blob [a-f0-9]{40}$/u.test(entry)), "fixture_merge_overlap_invalid");
      const [previousBlob, baseBlob, mainBlob, resultBlob] = entries.map(entry => entry.split(" ")[2]);
      const merged = git(["merge-file", "--stdout", "--object-id", previousBlob, baseBlob, mainBlob]);
      integrationRequire(merged.equals(git(["cat-file", "blob", resultBlob])), "fixture_merge_overlap_invalid");
    }
  }
  const chain=[];
  for(let cursor=head;cursor!==commit;){
    integrationRequire(chain.length<16,"correction_chain_unbounded");
    const parents=git(["show","-s","--format=%P",cursor]).toString().trim().split(" ");
    integrationRequire(parents.length===1&&/^[a-f0-9]{40}$/u.test(parents[0]),"correction_chain_invalid");
    const parent=parents[0],paths=integrationPaths(git,parent,cursor),before=treeEntries(git,parent),after=treeEntries(git,cursor);
    const entries=paths.map(name=>({path:name,before:before.get(name)??null,result:after.get(name)??null}));
    integrationRequire(entries.length>0&&verifierIntegrationEntries(entries),"verifier_scope_invalid");
    chain.push({commit:cursor,parent,parent_tree:identity(parent),tree:identity(cursor),delta_sha256:integrationDelta(git,parent,cursor),paths,entries});
    cursor=parent;
  }
  integrationRequire(adoptedMerge || chain.length>0,"correction_chain_invalid");
  const overlapNames=overlaps.map(x=>x.path),adjustmentNames=adjustments.map(x=>x.path);
  return {delivery_revision:deliveryRevision,commit,tree:identity(commit),merge_base:mergeBase,overlaps,adjustments,
    delta_sha256:integrationDelta(git,predecessor,commit),
    resolution_delta_sha256:overlapNames.length?integrationDelta(git,predecessor,commit,overlapNames):digest(Buffer.alloc(0)),
    adjustment_delta_sha256:adjustmentNames.length?integrationDelta(git,predecessor,commit,adjustmentNames):digest(Buffer.alloc(0)),
    correction_chain:chain.reverse(),correction_delta_sha256:integrationDelta(git,commit,head),correction_paths:integrationPaths(git,commit,head)};
}

function materialIntegrationAuthority(prior,value) {
  integrationKeys(value,"records observations");
  const r=value.records,p=prior.source_correction;
  integrationRequire((isMaterialSourceRevision(p)||isProspectiveRequalification(p)&&validProspectiveRequalificationOwner(p))&&validReviewedRevisionAttempt(prior),"material_predecessor_invalid");
  integrationKeys(r,"review grant permissions settlement_review contract_review delegation forward");
  integrationKeys(r.permissions,Object.keys(prior.revision_authority).join(" "));
  const observations=validateReviewedRevisionAuthorityEvidence(p,r.review,r.grant,r.permissions,
    r.settlement_review,r.contract_review,r.delegation,r.forward);
  integrationRequire(digest(observations)===digest(prior.revision_authority)&&digest(observations)===digest(value.observations),"material_authority_changed");
  return observations;
}

// GET-only collection of the original records. In particular, there is no
// historical PR assembled from today's source or substituted publication state.
export async function observeMaterialIntegrationPredecessorAuthority(prior,{transport}={}) {
  integrationRequire(isMaterialSourceRevision(prior?.source_correction)&&validReviewedRevisionAttempt(prior),"material_predecessor_invalid");
  return observeReviewedIntegrationPredecessorAuthority(prior,{transport});
}
export async function observeReviewedIntegrationPredecessorAuthority(prior,{transport}={}) {
  const basis=prior?.source_correction;
  integrationRequire((isMaterialSourceRevision(basis)||isProspectiveRequalification(basis)&&validProspectiveRequalificationOwner(basis))&&
    validReviewedRevisionAttempt(prior),"material_predecessor_invalid");
  const p=prior.source_correction,api=transport??createGitHubObserverAuthorizationTransport(p.pull_request);
  const records={review:await api.review(p.accepted.review.id),grant:await api.grant(p.authorization.grant_comment_id),permissions:{},
    settlement_review:null,contract_review:null,delegation:await api.grant(p.commission.delegation.id),forward:null};
  if(p.authorization.settlement_review)records.settlement_review=await api.review(p.authorization.settlement_review.id);
  if(p.authorization.contract_review){const ref=p.authorization.contract_review;
    records.contract_review=await (ref.pull_request===p.pull_request?api:createGitHubObserverAuthorizationTransport(ref.pull_request)).review(ref.id);}
  if(p.commission.forward_decision)records.forward=await api.grant(p.commission.forward_decision.id);
  for(const [role,record]of [["accepted_revision",records.review],["execution_commission",records.grant],["task_delegation",records.delegation],
    ["settlement_review",records.settlement_review],["contract_review",records.contract_review],["forward_decision",records.forward]])
    if(record)records.permissions[role]=await api.permission(record.user?.login);
  const observations=validateReviewedRevisionAuthorityEvidence(p,records.review,records.grant,records.permissions,
    records.settlement_review,records.contract_review,records.delegation,records.forward);
  const value={records,observations};materialIntegrationAuthority(prior,value);return value;
}

function readMaterialIntegrationPredecessor(root,p,prior,completion,reader,review) {
  integrationRequire(followsSuccessfulReviewedIntegration(prior,completion,p),"material_predecessor_invalid");
  const references=isAccountedReviewedIntegration(p)?review.revision_predecessor:review.material_predecessor;
  integrationKeys(references,"stock authority");
  const original=read(path.join(root,p.prior_receipt_path),512*1024);
  integrationRequire(verifyReceiptIntegrity(original)&&digest(original.attempt)===digest(prior)&&
    original.integrity.content_fingerprint===p.prior_receipt_fingerprint&&completion.receipt_fingerprint===p.prior_receipt_fingerprint,
    "material_original_invalid");
  const proof=prior.source_correction;
  verifyStoredRevisionProof(root,proof);
  const evidence=readReviewedRevisionEvidence(path.join(root,proof.local_relative_path),proof,root);
  const stock=reader(references.stock,{canonical:false,maximum:512*1024});
  verifyGitRevisionSuccess(original,stock,evidence.inputs,REVIEWED_REVISION_PHASES,isAccountedReviewedIntegration(p)?p:null);
  const authority=reader(references.authority,{maximum:256*1024});
  materialIntegrationAuthority(prior,authority);
  integrationRequire(Date.parse(prior.started_at)>Date.parse(authority.observations.execution_commission.timestamp)&&
    Date.parse(completion.finished_at)>=Date.parse(original.run.finished_at),"material_chronology_invalid");
  return {receipt:original,stock,authority};
}

function readIntegrationPreparation(root,p,reader,review) {
  const v=reader(review.preparation,{maximum:256*1024});
  integrationKeys(v,"schema target checkout_fingerprint runtime_inputs input_inventory inventory_sha256 dependencies");
  integrationRequire(v.schema==="augnes.local-canonical-integration-preparation.v1"&&digest(v.target)===digest(integrationTarget(p))&&
    sha(v.checkout_fingerprint)&&validCanonicalRuntimeInputs(v.runtime_inputs)&&
    gitRevisionInventory(v.input_inventory)===v.inventory_sha256&&
    digest(v.dependencies?.map(x=>x.phase_id))===digest(["dependencies-root","dependencies-nested","dependencies-web-planning"])&&
    v.dependencies.every(x=>x.contract===PREPARED_DEPENDENCY_CONTRACT&&preparedDependencyIdentity(x)),"preparation_invalid");
  for(const [role,id]of [["node","node-executable"],["headers","node-headers"]]){
    const observed=v.input_inventory.resources.find(x=>x.id===id);
    integrationRequire(observed?.location_fingerprint===v.runtime_inputs[role].location_fingerprint&&
      digest(observed.before)===digest(v.runtime_inputs[role].observation),"preparation_runtime_unbound");
  }
  return v;
}

function assertIntegrationPreparedInputs(root,p,v,runtime,live) {
  integrationRequire(v.checkout_fingerprint===checkoutVerificationFingerprint(root)&&digest(runtime)===digest(v.runtime_inputs)&&
    live?.inventory===v.inventory_sha256&&gitRevisionInventory(live?.inputInventory)===v.inventory_sha256,"prepared_inputs_changed");
  const git=integrationGit(root);
  integrationRequire(git(["rev-parse","HEAD"]).toString().trim()===p.head&&git(["symbolic-ref","--short","HEAD"]).toString().trim()===p.branch&&
    !git(["status","--porcelain=v1"]).length,"prepared_source_changed");
  for(const expected of v.dependencies)
    integrationRequire(comparePreparedDependencyInputs(expected,observePreparedDependencyInputs({repositoryRoot:root,phaseId:expected.phase_id}))==="unchanged","prepared_dependencies_changed");
}

export function readReviewedIntegration(root,p,prior,completion,anchorRoot=root,verifyUpstreamOriginals=false) {
  const {local_relative_path:relative,...raw}=p;
  integrationKeys(raw,"schema kind integration_case branch base accepted_main head tree pull_request prior_family_id prior_number prior_attempt_id prior_receipt_fingerprint prior_receipt_path integration planner review budget authorization");
  const ordinaryWatchdog=isOrdinaryWatchdogIntegration(p), companionMatrix=isCompanionMatrixIntegration(p);
  const watchdog=ordinaryWatchdog || companionMatrix;
  integrationRequire(isReviewedIntegration(p) && p.base===p.accepted_main && Number.isSafeInteger(p.pull_request) && p.pull_request>0 &&
    digest(p.budget)===digest({initial:1,recovery:0}) &&
    (watchdog?followsWatchdogIntegration(prior,completion,p):completion.disposition==="completed_success") && completion.cleanup_complete===true,"target_invalid");
  if(p.authorization!==null){
    integrationKeys(p.authorization,"acceptance_review_id acceptance_review_sha256 grant_comment_id grant_comment_sha256");
    integrationRequire([p.authorization.acceptance_review_id,p.authorization.grant_comment_id].every(x=>Number.isSafeInteger(x)&&x>0) &&
      p.authorization.acceptance_review_id!==p.authorization.grant_comment_id && [p.authorization.acceptance_review_sha256,p.authorization.grant_comment_sha256].every(sha),"authorization_invalid");
  }
  const i=p.integration;
  const accounted=Object.hasOwn(i??{},"delivery_revision");
  integrationKeys(i,"commit tree merge_base overlaps delta_sha256 resolution_delta_sha256 correction_delta_sha256 correction_paths"+
    (accounted?" delivery_revision adjustments adjustment_delta_sha256 correction_chain":"")+(watchdog?" predecessor_basis":""));
  const git=integrationGit(root), identity=ref=>git(["rev-parse",ref+"^{tree}"]).toString().trim();
  if(accounted){
    integrationRequire((isAccountedReviewedIntegration(p)||isAdoptedFixtureMerge(p))&&identity(p.head)===p.tree,"topology_invalid");
    const observed=observeReviewedIntegrationSource(root,{predecessor:prior.head,acceptedMain:p.base,commit:i.commit,head:p.head,deliveryRevision:i.delivery_revision});
    integrationRequire(digest(i)===digest(watchdog?{...observed,predecessor_basis:i.predecessor_basis}:observed),"complete_accounting_invalid");
  }else{
  integrationRequire([i.commit,i.tree,i.merge_base,p.base,p.head,p.tree].every(x=>/^[a-f0-9]{40}$/u.test(x??"")) &&
    git(["show","-s","--format=%P",i.commit]).toString().trim()===`${prior.head} ${p.base}` && identity(i.commit)===i.tree && identity(p.head)===p.tree &&
    git(["show","-s","--format=%P",p.head]).toString().trim()===i.commit && git(["merge-base",prior.head,p.base]).toString().trim()===i.merge_base,"topology_invalid");
  const base=treeEntries(git,i.merge_base), previous=treeEntries(git,prior.head), main=treeEntries(git,p.base), actual=treeEntries(git,i.commit), expected=new Map(), overlaps=[];
  for(const name of [...new Set([...base.keys(),...previous.keys(),...main.keys(),...actual.keys()])].sort()){
    const b=base.get(name),a=previous.get(name),m=main.get(name),value=actual.get(name);
    if(a!==b && m!==b && a!==m){
      overlaps.push({path:name,base:b??null,predecessor:a??null,main:m??null,result:value??null});
    } else {const v=a===b?m:a;if(v!==undefined)expected.set(name,v);}
  }
  const names=overlaps.map(x=>x.path), union=new Map(actual);for(const name of names)union.delete(name);
  integrationRequire(digest(i.overlaps)===digest(overlaps) && union.size===expected.size && [...expected].every(([k,v])=>union.get(k)===v),"overlap_accounting_invalid");
  integrationRequire(i.delta_sha256===integrationDelta(git,prior.head,i.commit) &&
    i.resolution_delta_sha256===(names.length?integrationDelta(git,prior.head,i.commit,names):digest(Buffer.alloc(0))) &&
    i.correction_delta_sha256===integrationDelta(git,i.commit,p.head) &&
    Array.isArray(i.correction_paths) && i.correction_paths.length>0 && digest(i.correction_paths)===digest(integrationPaths(git,i.commit,p.head)),"complete_delta_invalid");
  }
  const reader=artifactReader(path.dirname(path.join(root,relative)),rememberRevisionFile);
  const review=reader(p.review),planner=reader(p.planner);
  const material=isMaterialSourceRevision(prior.source_correction);
  integrationKeys(review,"schema kind head tree predecessor_head predecessor_tree source_review delta_sha256 changed_paths authority_reference reviewed_at integration_sha256 planner_sha256 reviewer implementation_actor no_write disposition judgments report"+
    (companionMatrix?" companion_matrix_predecessor preparation":ordinaryWatchdog?" ordinary_watchdog_predecessor preparation":accounted?" revision_predecessor preparation":material?" material_predecessor preparation":""));
  integrationKeys(review.judgments,"complete_integration complete_overlaps complete_corrections verifier_policy_adjustments_only affected_consumers authority_and_lineage no_weakened_contract"+
    (accounted?" complete_nonoverlap_adjustments complete_correction_chain":"")+
    (watchdog?" settled_watchdog_evidence adopted_watchdog_conditions":accounted?" successful_predecessor_evidence":""));
  integrationRequire(review.integration_sha256===digest(i) && review.planner_sha256===p.planner.sha256 &&
    typeof review.reviewed_at==="string" && Number.isFinite(Date.parse(review.reviewed_at)) && new Date(review.reviewed_at).toISOString()===review.reviewed_at && Date.parse(review.reviewed_at)<=Date.now() &&
    typeof review.reviewer==="string" && review.reviewer.length>0 && review.reviewer!==review.implementation_actor && typeof review.implementation_actor==="string" && review.implementation_actor.length>0 &&
    review.no_write===true && review.disposition==="accept" && Object.values(review.judgments).every(x=>x===true),"independent_review_required");
  // The ordinary reader also binds the complete predecessor-to-final diff,
  // paths and chronological source review, before this reader is reached.
  const report=reader(review.report,{json:false,maximum:128*1024});
  integrationRequire([p.head,p.tree,digest(i),review.delta_sha256].every(x=>report.includes(x)) && planner.base===p.base && planner.head===p.head &&
    planner.selected_plan==="full-canonical" && digest(planner.phases)===digest(REVIEWED_REVISION_PHASES) && Array.isArray(planner.owners) && planner.owners.length>0,"review_or_planner_unbound");
  const preparation=material||accounted?readIntegrationPreparation(root,p,reader,review):null;
  const reviewedPredecessor=companionMatrix?readCompanionMatrixPredecessor({root,anchorRoot,p,prior,completion,
    reader,review,git,phases:REVIEWED_REVISION_PHASES,preparation,remember:rememberRevisionFile,verifyUpstreamOriginals}):
    ordinaryWatchdog?readOrdinaryWatchdogIntegrationPredecessor(root,p,prior,completion,reader,review,git,REVIEWED_REVISION_PHASES,{remember:rememberRevisionFile,anchorRoot}):
    material||accounted?readMaterialIntegrationPredecessor(root,p,prior,completion,reader,review):null;
  return {review,planner,completion,materialPredecessor:material?reviewedPredecessor:null,reviewedPredecessor,preparation,
    ...(ordinaryWatchdog?{ordinaryPredecessor:reviewedPredecessor}:{})};
}

export function integrationMaterial(repositoryRoot,p,anchorRoot=repositoryRoot) {
  const file=path.join(repositoryRoot,p.local_relative_path);
  const reader=artifactReader(path.dirname(file),rememberRevisionFile),review=readCandidateReview(file,p);
  const completion=read(path.join(anchorRoot,".augnes-local-verification/families",p.prior_family_id,`completion-${p.prior_number}.json`));
  return {review,planner:reader(p.planner),
    completion,
    ...(isOrdinaryWatchdogIntegration(p)?{ordinaryPredecessor:readOrdinaryWatchdogIntegrationPredecessor(repositoryRoot,p,
      read(path.join(anchorRoot,".augnes-local-verification/families",p.prior_family_id,`attempt-${p.prior_number}.json`)),
      completion,reader,review,integrationGit(repositoryRoot),REVIEWED_REVISION_PHASES,{remember:rememberRevisionFile,anchorRoot})}:{}),
    ...(review.preparation?{preparation:readIntegrationPreparation(repositoryRoot,p,reader,review)}:{})};
}

const integrationObservation=(r,role)=>({id:r.id,author:r.user?.login,author_id:r.user?.id,body_sha256:digest(r.body),timestamp:role==="prospective_grant"?r.created_at:r.submitted_at,role,commit_id:role==="prospective_grant"?null:r.commit_id});
// A prospective window may end in the future. Authenticated observation times
// still use externalUtc, whose past-only check is correct for those records.
const integrationWindowUtc=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===(value.length===20?value.slice(0,-1)+".000Z":value);
export function validateIntegrationAuthorityRecords(p,e,records,{current=true,executionAt=null}={}) {
  integrationKeys(records,"acceptance grant acceptance_permission grant_permission pull_request");
  integrationRequire(p.authorization!==null,"authenticated_authority_required");
  const {acceptance:a,grant:g}=records;
  const body=(r,prefix,fields)=>{integrationRequire(typeof r.body==="string"&&r.body.startsWith(prefix+"\n"),"operative_authority_required");const v=parseImprovementJSON(r.body.slice(prefix.length+1));integrationKeys(v,fields);return v;};
  const av=body(a,INTEGRATION_ACCEPT,"target review_sha256 independent_report_sha256 scope");
  const ordinaryWatchdog=isOrdinaryWatchdogIntegration(p);
  const gv=body(g,INTEGRATION_GRANT,"target review_sha256 acceptance_sha256 planner_sha256 maximum_invocations recovery unchanged_retry stop_on_failure_or_interruption fresh_validation independent_result_audit owned_cleanup cumulative_cost_and_timing_risk"+
    (isWatchdogIntegration(p)?" starts_at expires_at":""));
  if(ordinaryWatchdog)integrationRequire(Array.isArray(e.ordinaryPredecessor?.accounting.grants)&&!e.ordinaryPredecessor.accounting.grants.includes(g.id),"grant_reused");
  if(isWatchdogIntegration(p)){
    integrationRequire(integrationWindowUtc(gv.starts_at)&&integrationWindowUtc(gv.expires_at)&&Date.parse(g.created_at)<=Date.parse(gv.starts_at)&&
      strictlyAfter(gv.expires_at,gv.starts_at),"grant_window_invalid");
    const observed=executionAt??(current?new Date().toISOString():null);
    integrationRequire(externalUtc(observed)&&Date.parse(observed)>=Date.parse(gv.starts_at)&&Date.parse(observed)<Date.parse(gv.expires_at),"grant_window_invalid");
  }
  const observations={accepted_integration:integrationObservation(a,"accepted_integration"),prospective_grant:integrationObservation(g,"prospective_grant")};
  integrationRequire([av,gv].every(v=>digest(v.target)===digest(integrationTarget(p))&&v.review_sha256===p.review.sha256) && av.scope==="reviewed_integration" && av.independent_report_sha256===e.review.report.sha256 &&
    gv.acceptance_sha256===digest(observations.accepted_integration) && gv.planner_sha256===p.planner.sha256 && gv.maximum_invocations===1 && gv.recovery===p.budget.recovery && gv.unchanged_retry===0 &&
    gv.stop_on_failure_or_interruption===true && gv.fresh_validation===true && gv.independent_result_audit===true && gv.owned_cleanup===true && gv.cumulative_cost_and_timing_risk==="accept_once_under_unchanged_bounds","authority_binding_invalid");
  const url="https://api.github.com/repos/hynk-studio/augnes";
  integrationRequire(a.id===p.authorization.acceptance_review_id && g.id===p.authorization.grant_comment_id && a.id!==g.id && a.commit_id===p.head && a.pull_request_url===`${url}/pulls/${p.pull_request}` &&
    ["COMMENTED","APPROVED"].includes(a.state) && g.issue_url===`${url}/issues/${p.pull_request}` && g.created_at===g.updated_at &&
    [a,g].every(r=>r.user?.type==="User"&&Number.isSafeInteger(r.user.id)&&r.user.id>0&&/^[A-Za-z0-9-]{1,39}$/u.test(r.user.login)&&["OWNER","MEMBER","COLLABORATOR"].includes(r.author_association)) &&
    externalUtc(a.submitted_at) && externalUtc(g.created_at) && strictlyAfter(a.submitted_at,e.review.reviewed_at) && strictlyAfter(g.created_at,a.submitted_at) && strictlyAfter(g.created_at,e.completion.finished_at) &&
    digest(observations.accepted_integration)===p.authorization.acceptance_review_sha256 && digest(observations.prospective_grant)===p.authorization.grant_comment_sha256,"authenticated_record_invalid");
  for(const [r,permission]of [[a,records.acceptance_permission],[g,records.grant_permission]])integrationRequire(permission.user?.login===r.user.login&&permission.user?.id===r.user.id&&["admin","maintain"].includes(permission.permission),"permission_invalid");
  const pr=records.pull_request;
  integrationRequire(pr.number===p.pull_request&&pr.base?.repo?.full_name==="hynk-studio/augnes"&&pr.head?.repo?.full_name==="hynk-studio/augnes"&&pr.head.sha===p.head&&pr.head.ref===p.branch&&pr.base.sha===p.base&&pr.base.ref==="main"&&pr.state==="open"&&pr.draft===true&&pr.auto_merge===null,current?"current_applicability_refused":"historical_target_invalid");
  return observations;
}
export async function observeIntegrationAuthority(p,e,transport=createGitHubObserverAuthorizationTransport(p.pull_request),{executionAt=null}={}) {
  integrationRequire(p.authorization!==null,"authenticated_authority_required");
  const a=await transport.review(p.authorization.acceptance_review_id),g=await transport.grant(p.authorization.grant_comment_id);
  const records={acceptance:a,grant:g,acceptance_permission:await transport.permission(a.user?.login),grant_permission:await transport.permission(g.user?.login),pull_request:await transport.pullRequest()};
  const observations=validateIntegrationAuthorityRecords(p,e,records,{executionAt}),user=u=>({login:u.login,id:u.id,type:u.type});
  const project=(v,grant)=>({id:v.id,user:user(v.user),body:v.body,author_association:v.author_association,...(grant?{issue_url:v.issue_url,created_at:v.created_at,updated_at:v.updated_at}:{state:v.state,commit_id:v.commit_id,pull_request_url:v.pull_request_url,submitted_at:v.submitted_at})});
  records.acceptance=project(a,false);records.grant=project(g,true);
  for(const k of ["acceptance_permission","grant_permission"])records[k]={permission:records[k].permission,user:user(records[k].user)};
  const pr=records.pull_request,branch=v=>({sha:v.sha,ref:v.ref,repo:{full_name:v.repo.full_name}});
  records.pull_request={number:pr.number,state:pr.state,draft:pr.draft,auto_merge:pr.auto_merge,base:branch(pr.base),head:branch(pr.head)};
  integrationRequire(Buffer.byteLength(JSON.stringify(records))<=16*1024,"authority_unbounded");return Object.freeze({records,observations});
}
export async function authorizeIntegration(p,e,transport){const v=await observeIntegrationAuthority(p,e,transport);integrationCapabilities.set(v,{proof:digest(p),value:digest(v)});return v;}
function assertIntegrationAuthorization(p,e,v){const c=integrationCapabilities.get(v);integrationRequire(c&&c.proof===digest(p)&&c.value===digest(v)&&digest(validateIntegrationAuthorityRecords(p,e,v.records))===digest(v.observations),"authenticated_capability_required");
  integrationRequire(strictlyAfter(new Date().toISOString(),v.observations.prospective_grant.timestamp),"grant_must_precede_admission");
}
export function validReviewedIntegrationAttempt(a){
  try{
    integrationRequire(isReviewedIntegration(a?.source_correction)&&a.number===1&&digest(a.budget)===digest({initial:1,recovery:0})&&digest(a.source_correction.budget)===digest(a.budget)&&a.recovery===null&&a.prior_attempt_id===null&&a.prior_receipt_fingerprint===null&&
      !["maintenance_authority","improvement_authority","revision_authority"].some(k=>Object.hasOwn(a,k)),"attempt_invalid");
    integrationKeys(a.integration_authority,"records observations");integrationKeys(a.integration_authority.observations,"accepted_integration prospective_grant");
    for(const [role,o]of Object.entries(a.integration_authority.observations)){
      integrationKeys(o,"id author author_id body_sha256 timestamp role commit_id");
      integrationRequire(o.role===role&&Number.isSafeInteger(o.id)&&o.id>0&&Number.isSafeInteger(o.author_id)&&o.author_id>0&&sha(o.body_sha256)&&externalUtc(o.timestamp)&&
        typeof o.author==="string"&&/^[A-Za-z0-9-]{1,39}$/u.test(o.author)&&(role==="prospective_grant"?o.commit_id===null:o.commit_id===a.head),"attempt_observation_invalid");
    }
    integrationRequire(externalUtc(a.started_at)&&new Date(a.started_at).toISOString()===a.started_at&&
      strictlyAfter(a.integration_authority.observations.prospective_grant.timestamp,a.integration_authority.observations.accepted_integration.timestamp)&&
      strictlyAfter(a.started_at,a.integration_authority.observations.prospective_grant.timestamp),"attempt_chronology_invalid");
    return true;
  }catch{return false;}
}

// Stock validation must not run a merge command or write Git objects. Resolve a
// bounded non-overlapping (or identical-overlap) merge from existing tree entries.
// Other conflict/resolution cases require an explicit behavioral correction proof.
function matchesReadOnlyMergeTree(git, predecessor, main, head) {
  const base = git(["merge-base", predecessor, main]).toString().trim();
  const entries = ref => new Map(git(["ls-tree", "-rz", "--full-tree", ref]).toString().split("\0").filter(Boolean).map(row => {
    const split = row.indexOf("\t"); return [row.slice(split + 1), row.slice(0, split)];
  }));
  const ancestor = entries(base), prior = entries(predecessor), accepted = entries(main), actual = entries(head), expected = new Map();
  for (const name of new Set([...ancestor.keys(), ...prior.keys(), ...accepted.keys()])) {
    const b = ancestor.get(name), p = prior.get(name), m = accepted.get(name);
    if (p !== b && m !== b && p !== m) return false;
    const value = p === b ? m : p;
    if (value !== undefined) expected.set(name, value);
  }
  return actual.size === expected.size && [...expected].every(([name, value]) => actual.get(name) === value);
}

// Reviewed revisions share the existing proof, authenticated transport and
// exclusive edge. The commission's root and ordinal are reconstructed from
// those append-only edges; there is no resettable allowance or approval ledger.
const revisionEqual = (a, b) => a !== undefined && b !== undefined && digest(a) === digest(b);
const revisionKeys = (value, names) => value && typeof value === "object" && !Array.isArray(value) && revisionEqual(Object.keys(value).sort(), [...names].sort());
const revisionCommit = value => /^[0-9a-f]{40}$/u.test(value ?? "");
const revisionTime = value => typeof value === "string" && Number.isFinite(Date.parse(value)) && Date.parse(value) <= Date.now();
const revisionId = value => Number.isSafeInteger(value) && value > 0;
const revisionRef = value => value && sha(value.sha256);
const revisionPath = value => typeof value === "string" && /^[A-Za-z0-9_.\/-]+$/u.test(value) && !value.startsWith("/") && !value.split("/").some(p => !p || p === "." || p === "..");

function verifyStoredRevisionProof(root, proof) {
  const { local_relative_path: relative, ...recorded } = proof;
  if (!revisionPath(relative) || !relative.startsWith(".augnes-local-verification/") || !relative.endsWith(".json"))
    throw fail("revision_original_proof_changed");
  const file = path.join(root, relative);
  if (realpathSync(file) !== file || !revisionEqual(read(file), recorded)) throw fail("revision_original_proof_changed");
}

export function reviewedRevisionAuthorityObservation(record, role) {
  return { id: record.id, author: record.user?.login, author_id: record.user?.id,
    body_sha256: digest(record.body), timestamp: record.updated_at ?? record.submitted_at ?? record.created_at,
    role, commit_id: isCommentRole(role) ? null : record.commit_id };
}

const isCommentRole = role => ["execution_commission", "task_delegation", "forward_decision"].includes(role);
const usesFreshRevisionGrant = p => isBrowserSuccessor(p) || isGitObservationSuccessor(p);

// Once this boundary is crossed the optional v7 inventory cannot be dropped.
function validGitRevisionEdge(previous, next) {
  if (isWholeFileGitRevision(next)) return previous === null;
  if (isOrdinaryInitialPreparationRevision(previous)) return false;
  if (isOrdinaryInitialPreparationRevision(next)) return previous === null && ordinaryInitialProofShape(next);
  if (isReviewedIntegration(next) && integrationRevisionBasis(previous,next))
    return previous.commission.ordinal === 1 && previous.commission.maximum_invocations === 1;
  if (ordinaryBudgetSuccessor(next)) return previous?.schema === "augnes.local-canonical-source-correction.v2" &&
    previous.kind === "source_revision" && !Object.hasOwn(previous,"commission") &&
    isMaterialSourceRevision(next) && next.commission.ordinal === 1 && next.commission.maximum_invocations === 1 &&
    !Object.hasOwn(next.commission,"inherited_serial") && !Object.hasOwn(next.commission,"input_acquisition");
  if (isSingleInvocationRevision(next)) return (usesGitInventory(previous) || isSerialAggregateRevision(previous)) &&
    previous.commission.ordinal === previous.commission.maximum_invocations &&
    next.commission.ordinal === 1 && next.commission.maximum_invocations === 1 &&
    previous.commission.input_acquisition === next.commission.input_acquisition &&
    revisionEqual(next.commission.inherited_serial ?? null, serialInheritanceFrom(previous,next));
  if (isSerialAggregateRevision(previous)) return false;
  if (isSerialAggregateRevision(next)) return previous?.schema === "augnes.local-canonical-source-correction.v2" &&
    previous.kind === "source_revision" && next.commission.ordinal === 1 && next.commission.maximum_invocations === 1;
  if (isGitObservationSuccessor(next) &&
      (previous?.commission?.input_revision ?? null) !== (next.commission.input_revision ?? null)) return false;
  if (isSingleInvocationRevision(previous)) return false;
  if (isGitAcquisitionRevision(next)) {
    if (next.commission.ordinal === 1) return previous?.schema === REVIEWED_REVISION_SCHEMA &&
      previous.kind === "reviewed_revision" && previous.commission?.ordinal === 2 && !usesGitInventory(previous) && !previous.settlement;
    return isGitAcquisitionRevision(previous) && previous.commission.ordinal === 1 && next.commission.ordinal === 2;
  }
  if (isGitAcquisitionRevision(previous)) return false;
  if (isInventoryBoundRevision(next)) {
    if (previous?.commission?.ordinal === 2 && usesGitInventory(previous)) return next.commission?.ordinal === 1;
    return isInventoryBoundRevision(previous) && previous.commission.ordinal === 1 && next.commission?.ordinal === 2;
  }
  if (isInventoryBoundRevision(previous)) return false;
  return isGitObservationRevision(previous) === isGitObservationSuccessor(next);
}

function revisionCommissionIdentity(proof) {
  // Accounting stays with the source decision and grant on the physical first attempt.
  return digest({ pull_request: proof.pull_request, branch: proof.branch,
    accepted: isGitObservationSuccessor(proof) ? proof.commission.initial_accepted : proof.accepted,
    authorization: isInventoryBoundRevision(proof)
      ? { grant_comment_id: proof.authorization.grant_comment_id, grant_sha256: proof.authorization.grant_sha256 }
      : usesFreshRevisionGrant(proof) ? proof.commission.initial_authorization : proof.authorization,
    root_family_id: proof.commission.root_family_id,
    root_number: proof.commission.root_number, root_attempt_id: proof.commission.root_attempt_id,
    root_receipt_fingerprint: proof.commission.root_receipt_fingerprint,
    maximum_invocations: proof.commission.maximum_invocations,
    ...(isOrdinaryInitialPreparationRevision(proof) ? {preparation_revision:proof.commission.preparation_revision,settlement:proof.settlement} : {}),
    ...(isSerialAggregateRevision(proof) ? { route:proof.commission.route, envelope_sha256:proof.commission.envelope_sha256, incident:proof.incident, inputs:proof.inputs, source:proof.source, focused:proof.focused } : {}),
    ...(isGitInputRevision(proof) ? {input_revision: proof.commission.input_revision} : {}),
    ...(isGitAcquisitionRevision(proof) ? {input_acquisition: proof.commission.input_acquisition} : {}),
    ...(isSingleInvocationRevision(proof) ? {source_revision: proof.commission.source_revision,
      ...(isProspectiveRequalification(proof) && Object.hasOwn(proof.commission,"registered_owner") ? {registered_owner:proof.commission.registered_owner} : {}),
      ...(proof.commission.evidence_kind ? {evidence_kind:proof.commission.evidence_kind} : {}),
      ...(proof.commission.allowance_case ? {allowance_case:proof.commission.allowance_case} : {}),
      ...(proof.commission.inherited_serial ? {inherited_serial:proof.commission.inherited_serial} : {})} : {}) });
}

// A different authenticated grant can follow a spent commission only at its
// settled latest edge. Grant IDs, including all earlier commissions, are read
// from the append-only chain; changing a head, root or body cannot reset one.
function revisionFollows(proof, count, commission, grants, previousMaximum) {
  if (!revisionShape(proof)) return false;
  if (isOrdinaryInitialPreparationRevision(proof)) return count === 0 && !commission && proof.commission.ordinal === 1 && !grants.includes(proof.authorization.grant_comment_id);
  if (isSerialAggregateRevision(proof)) return count === 0 && proof.commission.ordinal === 1 && !grants.includes(proof.authorization.grant_comment_id);
  if (ordinaryBudgetSuccessor(proof)) return count === 0 && !commission &&
    proof.commission.ordinal === 1 && !grants.includes(proof.authorization.grant_comment_id);
  if (isSingleInvocationRevision(proof)) return count > 0 && count === previousMaximum &&
    proof.commission.ordinal === 1 && revisionCommissionIdentity(proof) !== commission &&
    !grants.includes(proof.authorization.grant_comment_id);
  if (usesFreshRevisionGrant(proof)) return count === 1 && revisionCommissionIdentity(proof) === commission &&
    grants.includes(proof.commission.initial_authorization.grant_comment_id) && !grants.includes(proof.authorization.grant_comment_id);
  if (count && revisionCommissionIdentity(proof) === commission) return proof.commission.ordinal === count + 1;
  return (!count || count === 2) && proof.commission.ordinal === 1 && !grants.includes(proof.authorization.grant_comment_id);
}

function browserAuthorizationShape(a) {
  const ref = a?.contract_review;
  return revisionKeys(a, ["grant_comment_id", "grant_sha256", "contract_review"]) &&
    revisionId(a.grant_comment_id) && sha(a.grant_sha256) && revisionKeys(ref, ["pull_request", "id", "sha256", "head"]) &&
    revisionId(ref.pull_request) && revisionId(ref.id) && sha(ref.sha256) && revisionCommit(ref.head);
}

function revisionMaterialShape(p, preparing = false) {
  const c = p?.commission;
  const successor = isBrowserSuccessor(p), gitSuccessor = isGitObservationSuccessor(p);
  return isReviewedRevision(p) && !hasRetiredQualificationMarker(p) && typeof p.branch === "string" && p.branch.length > 0 && p.branch.length <= 200 &&
    [p.head, p.tree, p.base, p.accepted?.head, p.accepted?.tree, p.accepted?.base].every(revisionCommit) &&
    revisionId(p.pull_request) && sha(p.prior_family_id) && [1, 2].includes(p.prior_number) && typeof p.prior_attempt_id === "string" &&
    sha(p.prior_receipt_fingerprint) && revisionKeys(c, ["root_family_id", "root_number", "root_attempt_id", "root_receipt_fingerprint", "ordinal", "maximum_invocations", ...(isSerialAggregateRevision(p) ? ["route", "envelope_sha256"] : []),
      ...(successor || gitSuccessor ? ["initial_authorization"] : []), ...(gitSuccessor ? ["initial_accepted", "delegation"] : isInventoryBoundRevision(p) ? ["delegation", ...(c.forward_decision ? ["forward_decision"] : []), ...(c.input_acquisition !== undefined ? ["input_acquisition"] : []), ...(c.source_revision !== undefined ? ["source_revision"] : [])] : []),
      ...(Object.hasOwn(c, "preparation_revision") ? ["preparation_revision"] : []), ...(Object.hasOwn(c, "input_revision") ? ["input_revision"] : []), ...(Object.hasOwn(c,"registered_owner") ? ["registered_owner"] : []), ...(Object.hasOwn(c,"inherited_serial") ? ["inherited_serial"] : []), ...(Object.hasOwn(c,"evidence_kind") ? ["evidence_kind"] : []), ...(Object.hasOwn(c,"allowance_case") ? ["allowance_case"] : [])]) &&
    (!Object.hasOwn(c,"preparation_revision") || isOrdinaryInitialPreparationRevision(p) && ordinaryInitialProofShape(p)) &&
    (!Object.hasOwn(c,"registered_owner") || isProspectiveRequalification(p) && validProspectiveRequalificationOwner(p)) &&
    (!Object.hasOwn(c,"allowance_case") || isMaterialSourceRevision(p) && isMaintenanceFixtureBudget(p)) &&
    (!Object.hasOwn(c,"evidence_kind") || isMaterialSourceRevision(p) && materialEvidenceClaim(c.evidence_kind) !== null) &&
    (!Object.hasOwn(c,"inherited_serial") || isSingleInvocationRevision(p) && validSerialInheritance(c.inherited_serial)) &&
    (!Object.hasOwn(c, "input_revision") || isGitInputRevision(p)) &&
    (!isSerialAggregateRevision(p) || c.route === SERIAL_AGGREGATE_ROUTE && c.envelope_sha256 === PROJECT_EXPERIENCE_COMMITMENT && revisionRef(p.incident) && !p.settlement && p.accepted.head === p.head && p.accepted.tree === p.tree && p.accepted.base === p.base && sha(p.inputs?.inventory_sha256)) &&
    (c.input_acquisition === undefined || isGitAcquisitionRevision(p) && c.input_acquisition === GIT_ACQUISITION_REPAIR && !c.forward_decision) &&
    (c.source_revision === undefined || (isMaterialSourceRevision(p) && c.source_revision === MATERIAL_SOURCE_CORRECTION ||
      isProspectiveRequalification(p) && c.source_revision === PROSPECTIVE_REQUALIFICATION) &&
      !c.forward_decision) &&
    (!isBrowserRevision(p) || c.ordinal === (successor ? 2 : 1) && p.settlement === undefined) &&
    (!isGitObservationRevision(p) || !p.settlement && p.accepted.head === p.head && p.accepted.tree === p.tree && p.accepted.base === p.base && sha(p.inputs?.inventory_sha256)) &&
    (!isInventoryBoundRevision(p) || (!p.settlement || isOrdinaryInitialPreparationRevision(p)) && validReviewRef(c.delegation) && (!c.forward_decision || c.ordinal === 2 && validReviewRef(c.forward_decision) && c.forward_decision.id !== c.delegation.id) && sha(p.inputs.inventory_sha256) &&
      (c.ordinal !== 1 || p.accepted.head === p.head && p.accepted.tree === p.tree && p.accepted.base === p.base)) &&
    (!gitSuccessor || revisionKeys(c.initial_accepted, ["head", "tree", "base", "review"]) &&
      [c.initial_accepted.head, c.initial_accepted.tree, c.initial_accepted.base].every(revisionCommit) &&
      validReviewRef(c.initial_accepted.review) && validReviewRef(c.delegation) &&
      revisionKeys(c.initial_authorization, ["grant_comment_id", "grant_sha256"]) &&
      revisionId(c.initial_authorization.grant_comment_id) && sha(c.initial_authorization.grant_sha256) &&
      c.delegation.id !== c.initial_authorization.grant_comment_id && c.initial_accepted.head !== p.head) &&
    (!successor || browserAuthorizationShape(c.initial_authorization) && c.initial_authorization.contract_review.head !== p.head) &&
    sha(c.root_family_id) && [1, 2].includes(c.root_number) && typeof c.root_attempt_id === "string" && sha(c.root_receipt_fingerprint) &&
    (isOrdinaryInitialPreparationRevision(p) || isSingleInvocationRevision(p) || isSerialAggregateRevision(p) || isSingleUseGitInputRevision(p) ? c.ordinal === 1 && c.maximum_invocations === 1 : [1, 2].includes(c.ordinal) && c.maximum_invocations === 2) &&
    (c.ordinal === 1 ? c.root_family_id === p.prior_family_id && c.root_number === p.prior_number && c.root_attempt_id === p.prior_attempt_id && c.root_receipt_fingerprint === p.prior_receipt_fingerprint :
      c.root_family_id !== p.prior_family_id && c.root_attempt_id !== p.prior_attempt_id) && (preparing && (isSerialAggregateRevision(p) || isGitObservationRevision(p) || isInventoryBoundRevision(p) && c.ordinal === 1) ? !Object.hasOwn(p.accepted, "review") : revisionId(p.accepted.review?.id) && revisionRef(p.accepted.review)) &&
    ["receipt", "attempt", "completion", "stock"].every(k => revisionRef(p.originals?.[k])) &&
    revisionRef(p.source) && revisionRef(p.focused) && revisionRef(p.inputs?.current) && sha(p.inputs?.identity_sha256) && sha(p.inputs?.predecessor_sha256);
}

const validReviewRef = ref => revisionKeys(ref, ["id", "sha256"]) && revisionId(ref.id) && sha(ref.sha256);

function revisionShape(p) {
  const c = p?.commission;
  return revisionMaterialShape(p) &&
    revisionKeys(p.authorization, ["grant_comment_id", "grant_sha256", ...(isBrowserRevision(p) || isInventoryBoundRevision(p) && c.ordinal === 2 ? ["contract_review"] : p.authorization?.settlement_review ? ["settlement_review"] : [])]) &&
    (!isBrowserRevision(p) || (browserAuthorizationShape(p.authorization) &&
      p.authorization.contract_review.id !== p.accepted.review.id && p.authorization.contract_review.head === p.head)) &&
    (!isInventoryBoundRevision(p) || !p.authorization.settlement_review && p.authorization.grant_comment_id !== c.delegation.id &&
      (c.ordinal === 1 || browserAuthorizationShape(p.authorization) && p.authorization.contract_review.pull_request === p.pull_request &&
        p.authorization.contract_review.head === p.head && p.authorization.contract_review.id !== p.accepted.review.id)) &&
    (!isBrowserSuccessor(p) || (p.authorization.grant_comment_id !== c.initial_authorization.grant_comment_id &&
      p.authorization.contract_review.id !== c.initial_authorization.contract_review.id)) &&
    (!isGitObservationSuccessor(p) || p.accepted.review.id !== c.initial_accepted.review.id &&
      ![c.initial_authorization.grant_comment_id, c.delegation.id].includes(p.authorization.grant_comment_id)) &&
    (!p.authorization.settlement_review || revisionKeys(p.authorization.settlement_review, ["id", "sha256", "head"]) &&
      revisionId(p.authorization.settlement_review.id) && sha(p.authorization.settlement_review.sha256) && revisionCommit(p.authorization.settlement_review.head)) &&
    (!isGitObservationRevision(p) || !p.authorization.settlement_review) &&
    (p.settlement === undefined || revisionRef(p.settlement) && (isOrdinaryInitialPreparationRevision(p) || p.authorization.settlement_review) && c.ordinal === 1) &&
    revisionId(p.authorization.grant_comment_id) && sha(p.authorization.grant_sha256);
}

export function validReviewedRevisionAttempt(attempt) {
  const p = attempt?.source_correction;
  const roles = ["accepted_revision", "execution_commission", ...(p?.authorization?.contract_review ? ["contract_review"] : p?.authorization?.settlement_review ? ["settlement_review"] : []),
    ...(isGitObservationSuccessor(p) || isInventoryBoundRevision(p) ? ["task_delegation"] : []), ...(p?.commission?.forward_decision ? ["forward_decision"] : [])];
  if (!revisionShape(p) || attempt.number !== 1 || attempt.recovery || hasRetiredQualificationMarker(attempt) ||
      !revisionEqual(attempt.budget, { initial: 1, recovery: 0 }) || p.branch !== attempt.branch || p.head !== attempt.head || p.tree !== attempt.tree ||
      !revisionKeys(attempt.revision_authority, roles)) return false;
  return roles.every(role => {
    const o = attempt.revision_authority[role], ref = role === "accepted_revision" ? p.accepted.review : role === "contract_review" ? p.authorization.contract_review : role === "settlement_review" ? p.authorization.settlement_review : role === "task_delegation" ? p.commission.delegation : role === "forward_decision" ? p.commission.forward_decision : { id: p.authorization.grant_comment_id, sha256: p.authorization.grant_sha256 };
    return revisionKeys(o, ["id", "author", "author_id", "body_sha256", "timestamp", "role", "commit_id"]) && o.role === role &&
      revisionId(o.author_id) && /^[A-Za-z0-9-]{1,39}$/u.test(o.author ?? "") && sha(o.body_sha256) && revisionTime(o.timestamp) &&
      o.id === ref.id && digest(o) === ref.sha256 && o.commit_id === (role === "accepted_revision" ? p.accepted.head : isCommentRole(role) ? null : ref.head);
  }) && (!isInventoryBoundRevision(p) || (
    (!p.commission.forward_decision || Date.parse(attempt.revision_authority.execution_commission.timestamp) < Date.parse(attempt.revision_authority.forward_decision.timestamp) &&
      Date.parse(attempt.revision_authority.forward_decision.timestamp) < Date.parse(attempt.revision_authority.contract_review.timestamp)) &&
    Date.parse(attempt.revision_authority.task_delegation.timestamp) < Date.parse(attempt.revision_authority.accepted_revision.timestamp) &&
    (p.commission.ordinal === 1 || Date.parse(attempt.revision_authority.contract_review.timestamp) > Date.parse(attempt.revision_authority.execution_commission.timestamp)))) &&
    Date.parse(attempt.revision_authority.execution_commission.timestamp) > Math.max(Date.parse(attempt.revision_authority.accepted_revision.timestamp),
    isBrowserRevision(p) ? Date.parse(attempt.revision_authority.contract_review.timestamp) : 0);
}

export function validateReviewedRevisionAuthorityRecords(p, review, grant, permissions, pr, settlementReview = null, contractReview = null, delegation = null, forward = null, publicationOriginal = null) {
  const observations = validateReviewedRevisionAuthorityEvidence(p, review, grant, permissions, settlementReview, contractReview, delegation, forward);
  assertRevisionPublication(p, pr, publicationOriginal);
  return observations;
}

// Historical provenance has no current-PR projection. Authenticate the original
// immutable records against their physical reservation observations and all
// original scope/order checks. Prospective publication is checked separately by
// validateReviewedRevisionAuthorityRecords and prepareMaterialSourceRevision.
export function validateSelectiveFixtureHistoricalAuthority(prior, review, grant, permissions) {
  const proof = prior?.source_correction;
  if (!isDirectGitInputRevision(proof) || proof.commission.ordinal !== 1 || proof.commission.maximum_invocations !== 1 ||
      !validReviewedRevisionAttempt(prior)) throw fail("revision_selective_historical_authority_invalid");
  const observations = validateReviewedRevisionAuthorityEvidence(proof, review, grant, permissions);
  if (!revisionEqual(observations, prior.revision_authority)) throw fail("revision_selective_historical_authority_changed");
  return observations;
}

export function validateSelectiveFixtureBaselineAuthority(p, baseline, received, permission, completedAt, delegationAt) {
  if (received?.id !== baseline.receiving_review.id || received.user?.type !== "User" ||
      !revisionId(received.user?.id) || !/^[A-Za-z0-9-]{1,39}$/u.test(received.user?.login ?? "") ||
      !["OWNER","MEMBER","COLLABORATOR"].includes(received.author_association) ||
      !["COMMENTED","APPROVED"].includes(received.state) || received.commit_id !== baseline.head ||
      received.pull_request_url !== `https://api.github.com/repos/hynk-studio/augnes/pulls/${p.pull_request}` ||
      typeof received.body !== "string" || Buffer.byteLength(received.body) > 64 * 1024 ||
      received.body.split(/\r?\n/u)[0] !== "Independent fixture-correction review: ACCEPT / RETAIN. Qualification remains HOLD." ||
      ![baseline.head,baseline.tree].every(value => received.body.includes(value)) ||
      !(Date.parse(completedAt) < Date.parse(received.submitted_at) && Date.parse(received.submitted_at) < Date.parse(delegationAt)) ||
      digest(reviewedRevisionAuthorityObservation(received,"accepted_revision")) !== baseline.receiving_review.sha256)
    throw fail("revision_selective_fixture_baseline_invalid");
  if (permission?.user?.login !== received.user.login || !["admin","maintain"].includes(permission.permission))
    throw fail("revision_authority_permission_invalid");
  return reviewedRevisionAuthorityObservation(received,"accepted_revision");
}

async function authenticateSelectiveFixtureHistory(p, evidence, delegation, transport) {
  const proof = evidence.prior.source_correction;
  const review = await transport.review(proof.accepted.review.id);
  const grant = await transport.grant(proof.authorization.grant_comment_id);
  const permissions = {
    accepted_revision: await transport.permission(review?.user?.login),
    execution_commission: await transport.permission(grant?.user?.login),
  };
  const historical = validateSelectiveFixtureHistoricalAuthority(evidence.prior, review, grant, permissions);
  const baseline = evidence.focused.regression.accepted_baseline;
  const received = await transport.review(baseline.receiving_review.id);
  validateSelectiveFixtureBaselineAuthority(p, baseline, received, await transport.permission(received?.user?.login),
    evidence.completion.finished_at, delegation.created_at);
  return historical;
}

function validateReviewedRevisionAuthorityEvidence(p, review, grant, permissions, settlementReview = null, contractReview = null, delegation = null, forward = null) {
  if (!revisionShape(p)) throw fail("revision_authority_missing");
  const observations = {};
  for (const [record, role, ref] of [[review, "accepted_revision", p.accepted.review], [grant, "execution_commission", { id: p.authorization.grant_comment_id, sha256: p.authorization.grant_sha256 }],
    ...(isGitObservationSuccessor(p) || isInventoryBoundRevision(p) ? [[delegation, "task_delegation", p.commission.delegation]] : []),
    ...(p.commission.forward_decision ? [[forward, "forward_decision", p.commission.forward_decision]] : []),
    ...(p.authorization.contract_review ? [[contractReview, "contract_review", p.authorization.contract_review]] : []),
    ...(p.authorization.settlement_review ? [[settlementReview, "settlement_review", p.authorization.settlement_review]] : [])]) {
    if (record?.id !== ref.id || record.user?.type !== "User" || !revisionId(record.user?.id) || !/^[A-Za-z0-9-]{1,39}$/u.test(record.user?.login ?? "") ||
        !["OWNER", "MEMBER", "COLLABORATOR"].includes(record.author_association) || typeof record.body !== "string" || Buffer.byteLength(record.body) > 64 * 1024)
      throw fail("revision_authority_identity_invalid");
    if (!isCommentRole(role) ? record.pull_request_url !== `https://api.github.com/repos/hynk-studio/augnes/pulls/${role === "contract_review" ? ref.pull_request : p.pull_request}` ||
      !["COMMENTED", "APPROVED"].includes(record.state) || record.commit_id !== (role === "accepted_revision" ? p.accepted.head : ref.head) :
      record.issue_url !== `https://api.github.com/repos/hynk-studio/augnes/issues/${p.pull_request}`) throw fail("revision_authority_source_invalid");
    const o = reviewedRevisionAuthorityObservation(record, role);
    if (!revisionTime(o.timestamp) || digest(o) !== ref.sha256) throw fail("revision_authority_changed");
    if (permissions[role]?.user?.login !== record.user.login || !["admin", "maintain"].includes(permissions[role]?.permission)) throw fail("revision_authority_permission_invalid");
    observations[role] = o;
  }
  // These generic scope clauses distinguish a prospective bounded commission
  // from an accepted historical repair or an ordinary approval comment. The
  // exact authenticated body hash remains binding, including all limitations.
  const grantText = grant.body.replaceAll("*", "").replaceAll("`", "").replace(/\s+/gu, " ");
  const legacyScope = [p.accepted.head, p.accepted.tree, p.branch, `https://github.com/hynk-studio/augnes/pull/${p.pull_request}#pullrequestreview-${p.accepted.review.id}`].every(s => grant.body.includes(s)) &&
    /reviewed source\/execution-input revision/iu.test(grantText) && /two admitted deciding invocations for this entire commission/iu.test(grantText) &&
    /materially corrected/iu.test(grantText) && /focused checks/iu.test(grantText) && /no additional recovery allowance/iu.test(grantText) && /Interrupted reservations consume/iu.test(grantText);
  const measuredIntegration = p.commission.evidence_kind === REGISTERED_INTEGRATION_BUDGET;
  const identityBudget = identityBudgetEvidence(p);
  const fixtureValidityWindow = fixtureValidityWindowEvidence(p);
  const generatedStock = generatedStockEvidence(p);
  const preparedEligibility = preparedEligibilityEvidence(p);
  const verifierLifecycle = verifierLifecycleEvidence(p);
  const selectiveWorkload = selectiveFixtureWorkloadEvidence(p);
  const maintenanceFixture = isMaintenanceFixtureBudget(p);
  const stockVerifier = stockVerifierEvidence(p);
  const ordinaryInitial = isOrdinaryInitialPreparationRevision(p);
  const requalification = isProspectiveRequalification(p);
  const typedMaterial = ordinaryInitial || fixtureValidityWindow || selectiveWorkload || stockVerifier || maintenanceFixture || identityBudget || measuredIntegration || generatedStock || preparedEligibility || verifierLifecycle;
  const prospectiveScope = ordinaryInitial ? ordinaryInitialAuthorityScope(p,review,grant) : requalification ? prospectiveRequalificationAuthorityScope(p,review,grant,gitReviewTarget(p)) : fixtureValidityWindow ? fixtureValidityWindowAuthorityScope(p,review,grant) : identityBudget ? identityBudgetAuthorityScope(p,review,grant) : selectiveWorkload ? selectiveFixtureWorkloadAuthorityScope(p,review,grant) : stockVerifier ? stockVerifierAuthorityScope(p,review,grant) : maintenanceFixture ? maintenanceFixtureAuthorityScope(p,review,grant) : verifierLifecycle ? verifierLifecycleAuthorityScope(p,review,grant) : preparedEligibility ? preparedEligibilityAuthorityScope(p,review,grant) : measuredIntegration ? integrationBudgetAuthorityScope(p,review,grant) :
    generatedStock ? generatedStockAuthorityScope(p,review,grant) :
    [p.branch, String(p.accepted.review.id), p.commission.root_receipt_fingerprint].every(s => grant.body.includes(s)) &&
    /NEW.*commission/iu.test(grantText) && /v7 reviewed_revision/iu.test(grantText) && /old commission remains spent/iu.test(grantText) &&
    (isMaterialSourceRevision(p) ? /exactly one admitted deciding invocation total/iu.test(grantText) : /at most two admitted deciding invocations total/iu.test(grantText)) && /demonstrated material.*correction.*focused support/iu.test(grantText) &&
    /zero extra recovery/iu.test(grantText) && /Reservation\/interruption consumes/iu.test(grantText);
  const settlementScope = !!p.authorization.settlement_review &&
    [p.branch, String(p.authorization.settlement_review.id), p.authorization.settlement_review.head, p.commission.root_receipt_fingerprint].every(s => grant.body.includes(s)) &&
    /new prospective authority/iu.test(grantText) && /active v7 reviewed_revision/iu.test(grantText) &&
    /fully accounted-for external shared-state incident with later verified restoration/iu.test(grantText) &&
    /Preserve the original false\/blocked\/invalid/iu.test(grantText) && /fresh safe admission observations/iu.test(grantText) &&
    /at most two admitted deciding invocations for this entire new commission/iu.test(grantText) &&
    /material in-scope defect\/input problem is corrected and relevant focused/iu.test(grantText) &&
    /No unchanged-target retry or extra recovery/iu.test(grantText) && /Interrupted reservations consume/iu.test(grantText) &&
    /Old commissions remain spent/iu.test(grantText) &&
    settlementReview.body.includes(p.commission.root_receipt_fingerprint) && /ACCEPT.*coordination\/restoration/isu.test(settlementReview.body) &&
    /not blanket approval/iu.test(settlementReview.body) &&
    Date.parse(observations.execution_commission.timestamp) > Date.parse(observations.settlement_review.timestamp);
  const reviewedContract = p.authorization.contract_review;
  const recordUrls = grantText.match(/https:\/\/github\.com\/hynk-studio\/augnes\/pull\/\d+#(?:issuecomment|pullrequestreview)-\d+(?=$|[\s)>.,;])/gu) ?? [];
  const linkedGrant = !isBrowserSuccessor(p) || (
    recordUrls.includes(`https://github.com/hynk-studio/augnes/pull/${p.pull_request}#issuecomment-${p.commission.initial_authorization.grant_comment_id}`) &&
    recordUrls.includes(`https://github.com/hynk-studio/augnes/pull/${reviewedContract.pull_request}#pullrequestreview-${reviewedContract.id}`) &&
    [p.commission.root_receipt_fingerprint, p.prior_receipt_fingerprint].every(s => grant.body.includes(s)));
  const browserScope = isBrowserRevision(p) && legacyScope && linkedGrant &&
    [p.head, p.tree, p.base, browserReviewTarget(p), "ACCEPT / RETAIN"].every(s => contractReview.body.includes(s)) &&
    /ACCEPT \/ RETAIN browser execution-input/iu.test(contractReview.body) &&
    [p.schema, p.head, p.tree, p.base, browserReviewTarget(p),
      `https://github.com/hynk-studio/augnes/pull/${reviewedContract.pull_request}#pullrequestreview-${reviewedContract.id}`].every(s => grant.body.includes(s)) &&
    /zero unchanged-target retry/iu.test(grantText) && grant.created_at === grant.updated_at &&
    Date.parse(observations.execution_commission.timestamp) > Date.parse(observations.contract_review.timestamp);
  // The acceptance here belongs to the published corrected source. A negative
  // review on the predecessor cannot stand in for it or for prospective authority.
  // Only a first-line decision is operative. An example in prose, a quote or
  // fenced code is not the reviewer's decision or the maintainer's commission.
  const firstLine = body => body.split(/\r?\n/u).find(line => line.trim().length);
  const recordUrl = (kind, id) => `https://github.com/hynk-studio/augnes/pull/${p.pull_request}#${kind}-${id}`;
  const gitSuccessor = isGitObservationSuccessor(p);
  const linkedGitGrant = !gitSuccessor || (
    [recordUrl("issuecomment", p.commission.initial_authorization.grant_comment_id), recordUrl("issuecomment", p.commission.delegation.id),
      recordUrl("pullrequestreview", p.accepted.review.id)].every(url => recordUrls.includes(url)) &&
    [revisionCommissionIdentity(p), p.commission.root_receipt_fingerprint].every(s => grant.body.includes(s)) &&
    delegation.created_at === delegation.updated_at && delegatesGitRevisionGrant(delegation.body, p.branch, p.pull_request) &&
    [p.branch, p.prior_attempt_id, p.prior_receipt_fingerprint, p.commission.root_receipt_fingerprint, revisionCommissionIdentity(p),
      recordUrl("issuecomment", p.commission.initial_authorization.grant_comment_id)].every(s => delegation.body.includes(s)) &&
    Date.parse(delegation.created_at) < Date.parse(review.submitted_at));
  const gitScope = isGitObservationRevision(p) && linkedGitGrant && firstLine(review.body) === "Source review decision: ACCEPT / RETAIN for prospective qualification." &&
    [gitReviewTarget(p), p.prior_receipt_fingerprint].every(s => review.body.includes(s)) &&
    firstLine(grant.body) === (gitSuccessor ? "Authorize ordinal two of the original reviewed Git-observation commission." : isWholeFileGitRevision(p) ? WHOLE_FILE_GIT_GRANT : isDirectGitInputRevision(p) ?
      "Authorize one prospective Mac qualification of this direct Git-input target." : isGitInputRevision(p) ?
      "Authorize prospective Mac qualification of this stable Git-input target." :
      "Authorize prospective Mac qualification of this reviewed Git-observation successor.") &&
    (!isGitInputRevision(p) || [review.body, grant.body].every(body => body.includes(p.commission.input_revision) && body.includes(gitInputHistoryBoundary(p)))) &&
    (!isWholeFileGitRevision(p) || [review.body, grant.body].every(body => visibleDelegationParagraphs(body).length > 0)) &&
    (!isSingleUseGitInputRevision(p) || /exactly one admitted deciding invocation total/iu.test(grantText) &&
      /Reservation\/interruption consumes/iu.test(grantText) && /zero unchanged-target retry/iu.test(grantText) && /zero extra recovery/iu.test(grantText)) &&
    [p.schema, p.head, p.tree, p.base, p.branch, p.prior_receipt_fingerprint, gitReviewTarget(p),
      `https://github.com/hynk-studio/augnes/pull/${p.pull_request}#pullrequestreview-${p.accepted.review.id}`].every(s => grant.body.includes(s)) &&
    grant.created_at === grant.updated_at;
  let commissionedScope = false;
  if (isInventoryBoundRevision(p)) {
    const first = p.commission.ordinal === 1;
    const currentReview = first ? review : contractReview;
    const decision = "Source review decision: ACCEPT / RETAIN for prospective qualification.";
    const target = gitReviewTarget(p);
    commissionedScope = (!p.commission.forward_decision || forward.created_at === forward.updated_at &&
      Date.parse(forward.created_at) > Date.parse(grant.created_at) && Date.parse(currentReview.submitted_at) > Date.parse(forward.created_at) &&
      currentReview.body.split(/\s+/u).includes(recordUrl("issuecomment",forward.id)) &&
      (permitsFinalDependencySuccessor(forward.body,p,revisionCommissionIdentity(p)) ||
        readPostPassDecision(forward.body,p,revisionCommissionIdentity(p)) && permitsPostPassReview(currentReview.body,p,revisionCommissionIdentity(p)))) && prospectiveScope && firstLine(review.body) === decision && firstLine(currentReview.body) === decision &&
      [p.base, p.head, p.tree, target, p.prior_receipt_fingerprint].every(s => currentReview.body.includes(s)) &&
      firstLine(grant.body) === (ordinaryInitial ? ORDINARY_INITIAL_PREPARATION_GRANT : requalification ? PROSPECTIVE_REQUALIFICATION_GRANT : fixtureValidityWindow ? FIXTURE_VALIDITY_WINDOW_GRANT : identityBudget ? IDENTITY_BUDGET_GRANT : stockVerifier ? STOCK_VERIFIER_GRANT : maintenanceFixture ? MAINTENANCE_FIXTURE_GRANT : verifierLifecycle ? VERIFIER_LIFECYCLE_GRANT : preparedEligibility ? PREPARED_ELIGIBILITY_GRANT : measuredIntegration ? INTEGRATION_BUDGET_GRANT : generatedStock ? GENERATED_STOCK_GRANT : isMaterialSourceRevision(p) ?
        "Authorize one NEW prospective v7 reviewed_revision commission for a material source correction." : isGitAcquisitionRevision(p) ?
        "Authorize a NEW prospective v7 reviewed_revision commission for a Git acquisition correction." :
        "Authorize a NEW prospective v7 reviewed_revision commission.") &&
      (!isGitAcquisitionRevision(p) || isSingleInvocationRevision(p) || [grant.body,review.body].every(body => body.includes(
        "Historical window remains UNKNOWN; old false stock and both spent ordinals remain unchanged."))) &&
      (!isMaterialSourceRevision(p) || [grant.body,review.body].every(body=>body.includes(MATERIAL_HISTORY_BOUNDARY) && inheritedSerialAuthorityScope(p,body) &&
        (!p.commission.evidence_kind || body.includes(p.commission.evidence_kind) && body.includes(materialEvidenceClaim(p.commission.evidence_kind)))) &&
        /No ordinal two, recovery or unchanged-target retry under this commission\./u.test(grantText)) &&
      [p.accepted.head, p.accepted.tree, p.accepted.base, p.schema].every(s => grant.body.includes(s)) &&
      (!first || grant.body.includes(target)) && (typedMaterial || requalification || /zero unchanged-target retry/iu.test(grantText)) &&
      grant.created_at === grant.updated_at && delegation.created_at === delegation.updated_at &&
      (ordinaryInitial ? delegatesOrdinaryInitialPreparation(delegation.body,p) : requalification ? delegatesProspectiveRequalification(delegation.body,p) &&
        [grant.body,review.body].every(body=>inheritedSerialAuthorityScope(p,body)) :
        isMaterialSourceRevision(p) ? delegatesMaterialSourceCommission(delegation.body,p) : delegatesProspectiveCommission(delegation.body, p.branch, p.pull_request)) &&
      [recordUrl("issuecomment", p.commission.delegation.id), recordUrl("pullrequestreview", p.accepted.review.id)].every(url => recordUrls.includes(url)) &&
      Date.parse(delegation.created_at) < Date.parse(review.submitted_at) &&
      (first || Date.parse(currentReview.submitted_at) > Date.parse(grant.created_at));
  }
  if (![p.accepted.head, p.accepted.tree, p.accepted.base, "ACCEPT / RETAIN"].every(s => review.body.includes(s)) ||
      !(isSerialAggregateRevision(p) ? serialAuthorityScope(p,review,grant) : isInventoryBoundRevision(p) ? commissionedScope : isGitObservationRevision(p) ? gitScope : isBrowserRevision(p) ? browserScope : settlementScope || (legacyScope || prospectiveScope) && /zero unchanged-target retry/iu.test(grantText)) ||
      !/separate fresh-process stock/iu.test(grantText) || !/independent.*(?:audit|judgment|decision)/iu.test(grantText)) throw fail("revision_authority_scope_invalid");
  if (Date.parse(observations.execution_commission.timestamp) <= Date.parse(observations.accepted_revision.timestamp)) throw fail("revision_authority_order_invalid");
  return observations;
}

export async function authorizeReviewedRevision(p, { transport = createGitHubObserverAuthorizationTransport(p.pull_request), reviewTransport = null, repositoryRoot = process.cwd() } = {}) {
  if (!revisionShape(p)) throw fail("revision_authority_missing");
  const review = await transport.review(p.accepted.review.id), grant = await transport.grant(p.authorization.grant_comment_id);
  const permissions = { accepted_revision: await transport.permission(review?.user?.login), execution_commission: await transport.permission(grant?.user?.login) };
  const settlementReview = p.authorization.settlement_review ? await transport.review(p.authorization.settlement_review.id) : null;
  if (settlementReview) permissions.settlement_review = await transport.permission(settlementReview.user?.login);
  const ref = p.authorization.contract_review;
  const contractReview = ref ? await (reviewTransport ?? (ref.pull_request === p.pull_request ? transport : createGitHubObserverAuthorizationTransport(ref.pull_request))).review(ref.id) : null;
  if (contractReview) permissions.contract_review = await transport.permission(contractReview.user?.login);
  let delegation = null;
  if (isGitObservationSuccessor(p)) {
    const c = p.commission;
    const firstReview = await transport.review(c.initial_accepted.review.id), firstGrant = await transport.grant(c.initial_authorization.grant_comment_id);
    if (!firstReview || !firstGrant || digest(reviewedRevisionAuthorityObservation(firstReview, "accepted_revision")) !== c.initial_accepted.review.sha256 ||
        digest(reviewedRevisionAuthorityObservation(firstGrant, "execution_commission")) !== c.initial_authorization.grant_sha256 ||
        !["APPROVED", "COMMENTED"].includes(firstReview.state) || firstGrant.created_at !== firstGrant.updated_at)
      throw fail("revision_initial_authority_changed");
  }
  if (isGitObservationSuccessor(p) || isInventoryBoundRevision(p)) {
    delegation = await transport.grant(p.commission.delegation.id);
    permissions.task_delegation = await transport.permission(delegation?.user?.login);
  }
  const forward = p.commission.forward_decision ? await transport.grant(p.commission.forward_decision.id) : null;
  if (forward) permissions.forward_decision = await transport.permission(forward.user?.login);
  // The selected fixture route reuses the material reader's validated receipt;
  // an evidence-kind string alone cannot relax current-main comparison.
  const publicationEvidence = fixtureValidityWindowEvidence(p) || isProspectiveRequalification(p) || isOrdinaryInitialPreparationRevision(p)
    ? readReviewedRevisionEvidence(path.join(repositoryRoot,p.local_relative_path),p,repositoryRoot) : null;
  const currentPr = await transport.pullRequest();
  const observations = validateReviewedRevisionAuthorityRecords(p, review, grant, permissions, currentPr, settlementReview, contractReview, delegation, forward, publicationEvidence?.original);
  if (isSingleInvocationRevision(p) || isOrdinaryInitialPreparationRevision(p)) {
    const evidence = publicationEvidence ?? readReviewedRevisionEvidence(path.join(repositoryRoot,p.local_relative_path),p,repositoryRoot);
    if (Date.parse(delegation.created_at) <= Date.parse(evidence.completion.finished_at) ||
        delegation.id === evidence.prior.source_correction?.commission?.delegation?.id ||
        delegation.id === evidence.prior.source_correction?.authorization?.grant_comment_id)
      throw fail("revision_material_fresh_authority_required");
    if (selectiveFixtureWorkloadEvidence(p)) await authenticateSelectiveFixtureHistory(p,evidence,delegation,transport);
    if (measuredIntegrationEvidence(p)) await verifyIntegrationBudgetDelegation(p,delegation,evidence,repositoryRoot,transport);
    if (generatedStockEvidence(p)) await verifyGeneratedStockDelegation(p, delegation, evidence, repositoryRoot, transport);
    if (preparedEligibilityEvidence(p)) await verifyPreparedEligibilityDelegation(p, delegation, evidence, repositoryRoot, transport);
    if (verifierLifecycleEvidence(p)) await verifyVerifierLifecycleDelegation(p, delegation, evidence, repositoryRoot, transport);
  }
  const postPass = forward && readPostPassDecision(forward.body,p,revisionCommissionIdentity(p));
  if (postPass) {
    const git=args=>execFileSync("git",["--no-replace-objects",...args],{cwd:repositoryRoot,encoding:"utf8",timeout:10000}).trim();
    if (git(["rev-parse",postPass.head+"^{tree}"]) !== postPass.tree) throw fail("revision_forward_source_invalid");
    for (const [a,b] of [[postPass.head,p.head],[postPass.base,p.base]]) git(["merge-base","--is-ancestor",a,b]);
  }
  const capability = Object.freeze({ observations });
  const grantText = grant.body.replaceAll("*", "").replaceAll("`", "").replace(/\s+/gu, " ");
  revisionCapabilities.set(capability, { proof: digest(p), observations: digest(observations), currentMain: currentPr.base.sha,
    prospectiveSettlement: !!observations.settlement_review, prospectivePostPass: !!postPass,
    prospectiveDependencySafety: grant.body.includes(p.commission.root_receipt_fingerprint) &&
      /Preserve the original safety_violation \/ blocked receipt/iu.test(grantText) && /clean prospective dependency preparation and current safety checks/iu.test(grantText) });
  return capability;
}

export function revisionArtifact(folder, reference, maximum = 512 * 1024, ownerOnly = false) {
  if (!revisionKeys(reference, ["artifact", "sha256"]) || !/^[a-z0-9_-]+\.(?:json|log)$/u.test(reference.artifact ?? "") || !sha(reference.sha256)) throw fail("revision_artifact_invalid");
  const file = path.join(folder, reference.artifact), s = lstatSync(file);
  if (realpathSync(file) !== file || !s.isFile() || s.isSymbolicLink() || s.nlink !== 1 || s.size > maximum || (s.mode & 0o022) ||
      (ownerOnly && (s.uid !== process.getuid() || (s.mode & 0o077)))) throw fail("revision_artifact_unsafe");
  const bytes = readFileSync(file);
  if (digest(bytes) !== reference.sha256) throw fail("revision_artifact_changed");
  rememberRevisionFile(file, bytes);
  return bytes;
}

function revisionPriorInputs(receipt) {
  return isReviewedRevision(receipt.attempt?.source_correction) ? receipt.attempt.source_correction.inputs.identity_sha256 :
    digest(receipt.inputs.resources.filter(resource => ["node-executable", "node-headers"].includes(resource.id)));
}

function knownInputInvalidation(receipt, dependencySafety = false) {
  const input = receipt.inputs, roles = new Set(["node-executable", "node-headers", "dependencies-root", "dependencies-nested", "dependencies-web-planning"]);
  const disposition = dependencySafety ? "safety_violation" : "input_invalidation";
  if (receipt.outcome?.disposition !== disposition || receipt.outcome.safety !== "blocked" ||
      !input || !Array.isArray(input.resources) || !revisionEqual(input.first_fault, receipt.outcome.first_fault) || !Array.isArray(input.events) || input.events.length >= 64 ||
      !Array.isArray(input.secondary_faults) || input.secondary_faults.length >= 16 || !input.first_fault ||
      ![input.first_fault, ...input.secondary_faults].every(f => f.disposition === disposition && roles.has(f.resource) && (!dependencySafety || f.resource.startsWith("dependencies-")) && f.diagnostic === undefined)) return false;
  const faults = [];
  for (const event of input.events) {
    const resource = input.resources.find(r => r.id === event.resource);
    const prepared = !resource && isReviewedRevision(receipt.attempt?.source_correction) && Array.isArray(input.prepared_dependencies) ?
      input.prepared_dependencies.filter(r => r?.phase_id === event.resource) : [];
    const dependency = prepared.length === 1 && roles.has(event.resource) && event.resource.startsWith("dependencies-") && prepared[0].error === `dependency_input_${disposition}` &&
      prepared[0].unchanged === false && revisionEqual(prepared[0].after, event.after) && receipt.phases?.some(phase => phase.id === event.resource && phase.status === "pass") ? prepared[0] : null;
    // An incomplete v1 layout/security observation stays blocked. Content and
    // source equality only identify the bounded old fault, never prove safety.
    if (dependencySafety && dependency && (dependency.before?.contract !== "augnes.local-canonical-prepared-dependencies.v1" ||
        dependency.after?.contract !== dependency.before.contract || dependency.before.content_sha256 !== dependency.after.content_sha256 ||
        dependency.before.bytes !== dependency.after.bytes || dependency.before.location_fingerprint !== dependency.after.location_fingerprint ||
        !revisionEqual(dependency.before.sources, dependency.after.sources))) return false;
    const comparison = resource ? classifyInputChange(resource.before, event.after, resource, input) :
      dependency ? comparePreparedDependencyInputs(dependency.before, event.after) : null;
    if ((!resource && !dependency) || event.diagnostic !== undefined || event.classification !== (resource?.classification ?? "execution") ||
        event.identity !== inputEventIdentity(event) || comparison !== event.disposition ||
        (!nonFaultInputChange(event.disposition) && (event.disposition !== disposition || !roles.has(event.resource) || dependencySafety && !dependency))) return false;
    if (event.disposition === disposition) faults.push(event);
  }
  return faults.length > 0 && [input.first_fault, ...input.secondary_faults].every(f => faults.some(e =>
    e.resource === f.resource && e.observed_at === f.observed_at && e.monotonic_ns === f.monotonic_ns));
}

// Interpret only the installed-service safety event emitted by the retained
// writer. This does not change that event's classification or stock validity.
function settledServiceIncident(receipt) {
  const input = receipt.inputs, service = receipt.cleanup?.companion_service;
  if (receipt.outcome?.disposition !== "safety_violation" || receipt.outcome.safety !== "blocked" ||
      receipt.cleanup?.completed !== false || service?.restored !== false || service.maintenance_acquired !== false ||
      service.maintenance_released !== true || service.scope !== "accepted_checkout_read_only" ||
      !revisionEqual(receipt.cleanup.failure_codes, ["companion_service_not_restored"]) ||
      !revisionEqual(receipt.final?.reason_codes, ["companion_service_not_restored"]) ||
      service.before?.status !== "installed_stopped" || service.after?.status !== "live" ||
      ![service.before, service.after].every(s => s.checkout_relation === "exact" && s.preservation_valid === true && sha(s.preservation_binding)) ||
      service.before.service_identity !== service.after.service_identity ||
      ![service.observations?.before, service.observations?.after].every(o => o?.coherent === true && o.live_identity_valid === true) ||
      !Array.isArray(receipt.phases) || !receipt.phases.length || receipt.phases.some(p => p.status !== "pass" || p.cleanup?.completed !== true || p.cleanup.remaining_owned_processes !== 0) ||
      !input || !Array.isArray(input.events) || input.events.length >= 64 || !revisionEqual(input.secondary_faults, []) ||
      !revisionEqual(input.first_fault, receipt.outcome.first_fault)) return false;
  let safetyEvent = null;
  for (const event of input.events) {
    if (event.resource === "installed_service_change") {
      const value = { ...event }; delete value.identity;
      if (safetyEvent || !revisionKeys(value, ["resource", "classification", "disposition", "observed_at", "monotonic_ns", "after"]) ||
          value.classification !== "safety" || value.disposition !== "safety_violation" || value.after !== null ||
          event.identity !== digest(value) || !revisionTime(event.observed_at) || !/^\d+$/u.test(event.monotonic_ns)) return false;
      safetyEvent = event;
    } else {
      const resource = input.resources?.find(r => r.id === event.resource);
      if (!resource || event.identity !== inputEventIdentity(event) || event.diagnostic !== undefined ||
          event.classification !== resource.classification || !nonFaultInputChange(event.disposition) ||
          classifyInputChange(resource.before, event.after, resource, input) !== event.disposition) return false;
    }
  }
  return !!safetyEvent && revisionEqual(input.first_fault, {
    resource: safetyEvent.resource, disposition: safetyEvent.disposition,
    observed_at: safetyEvent.observed_at, monotonic_ns: safetyEvent.monotonic_ns,
  });
}

function safeStoppedObservation(observation, identity) {
  const { state, diagnostics: d } = observation ?? {};
  return state?.status === "installed_stopped" && state.checkout_relation === "exact" && state.preservation_valid === true &&
    state.service_identity === identity && sha(state.preservation_binding) && d?.contract === "augnes.companion-preservation-observation.v2" &&
    d.coherent === true && d.live_identity_valid === true && d.loaded_job === null && revisionTime(d.finished_at) &&
    d.before_binding === state.preservation_binding && d.after_binding === state.preservation_binding &&
    d.material_states?.maintenance_lease_path === "missing" && d.material_states.runtime_manifest_path === "missing" &&
    d.material_states.runtime_token_path === "missing" && d.material_states.runtime_access_path === "missing" && d.material_states.runtime_lock_path === "missing";
}

function readRevisionSettlement(p, original, completion, parse, bytes) {
  const s = parse(p.settlement);
  if (!revisionKeys(s, ["prior_receipt_fingerprint", "authority", "target", "recorded_at", "responsible_owner", "stop", "consumers", "managed_consumers", "restored_observation", "start_original"]))
    throw fail("revision_settlement_invalid");
  const owner = parse(s.responsible_owner), stop = parse(s.stop),
    consumers = parse(s.consumers), managed = parse(s.managed_consumers), restored = parse(s.restored_observation);
  bytes(s.start_original); // The authenticated receiving audit supplies attribution.
  const identity = original.cleanup.companion_service.before.service_identity, restoration = owner.restoration;
  if (s.prior_receipt_fingerprint !== p.prior_receipt_fingerprint || !revisionEqual(s.authority, p.authorization) ||
      !revisionEqual(s.target, { base: p.base, head: p.head, tree: p.tree, runtime_inputs_sha256: p.inputs.identity_sha256 }) ||
      !revisionTime(s.recorded_at) || Date.parse(s.recorded_at) <= Date.parse(completion.finished_at) ||
      !revisionTime(original.run?.started_at) || !revisionTime(original.run?.finished_at) ||
      owner.service_identity !== identity || !revisionTime(owner.recorded_at) ||
      !revisionTime(owner.start?.enclosing_cell_started_at) || !revisionTime(owner.start?.enclosing_cell_completed_at) ||
      Date.parse(owner.start.enclosing_cell_started_at) < Date.parse(original.run.started_at) ||
      Date.parse(owner.start.enclosing_cell_completed_at) > Date.parse(original.run.finished_at) ||
      restoration?.command?.exit_code !== 0 || !revisionTime(restoration.command.started_at) || !revisionTime(restoration.command.finished_at) ||
      Date.parse(restoration.command.started_at) <= Date.parse(completion.finished_at) ||
      Date.parse(restoration.command.finished_at) < Date.parse(restoration.command.started_at) ||
      restoration.command.result_sha256 !== s.stop.sha256 || restoration.supported_stop_only !== true ||
      !revisionEqual(restoration.before, original.cleanup.companion_service.after) ||
      stop.command !== "stop" || !["changed", "unchanged"].includes(stop.result) ||
      stop.service?.status !== "installed_stopped" || stop.service.checkout_relation !== "exact" || stop.service.service_identity !== identity ||
      !safeStoppedObservation(restored, identity) || !revisionEqual(restoration.after, restored.state) || restoration.loaded_job_after !== null ||
      Date.parse(restored.diagnostics.finished_at) < Date.parse(restoration.command.finished_at) ||
      Date.parse(s.recorded_at) < Date.parse(restored.diagnostics.finished_at) ||
      !revisionTime(consumers.observed_at) || Date.parse(consumers.observed_at) <= Date.parse(completion.finished_at) ||
      Date.parse(consumers.observed_at) > Date.parse(restoration.command.started_at) ||
      !revisionEqual(consumers.registered_checkout_owners, []) || !revisionEqual(consumers.verification_processes, []) ||
      !revisionTime(managed.generated_at) || Date.parse(managed.generated_at) <= Date.parse(completion.finished_at) ||
      Date.parse(managed.generated_at) > Date.parse(restoration.command.started_at) ||
      managed.managed_execution?.stage !== "no_run" || managed.managed_execution.attention_required !== false ||
      managed.managed_execution.reconciliation_required !== false) throw fail("revision_settlement_invalid");
  return { identity, record: s, restored };
}

export function assertReviewedRevisionLiveSettlement(settlement, live) {
  if (!live || !revisionTime(live.observed_at) || Date.now() - Date.parse(live.observed_at) > 60_000 ||
      !revisionEqual(live.foreign_checkout_owners, []) || !safeStoppedObservation(live.service, settlement.identity) ||
      Date.now() - Date.parse(live.service.diagnostics.finished_at) > 60_000 ||
      Date.parse(live.service.diagnostics.finished_at) < Date.parse(settlement.record.recorded_at))
    throw fail("revision_current_settlement_unsafe");
}

// Recheck the retained physical tree before review and exclusive reservation.
// Replay instead uses the immutable witnesses; the successor runs a fresh npm ci.
function verifyRetainedWebInput(repositoryRoot, expected) {
  const current = observePreparedDependencyInputs({repositoryRoot,phaseId:"dependencies-web-planning"});
  if (!revisionEqual(current,expected)) throw fail("revision_prospective_dependencies_changed");
}

// A review packet deliberately has NO authorization section. It can read
// material, never mint the authenticated capability required by beginAttempt.
export const inspectBrowserRevisionPreparation = args => inspectRevisionPreparation(args, isBrowserRevision);
export const inspectGitRevisionPreparation = args => inspectRevisionPreparation(args, usesGitInventory);
export async function prepareWholeFileGitRevision(args, { transport } = {}) {
  const p = read(args.file);
  if (!isWholeFileGitRevision(p)) throw fail("revision_preparation_invalid");
  const publication = transport ?? createGitHubObserverAuthorizationTransport(p.pull_request);
  assertRevisionPublication(p, await publication.pullRequest());
  const prepared = await inspectGitRevisionPreparation(args);
  if (prepared.target !== gitReviewTarget(p)) throw fail("revision_preparation_target_changed");
  return { ...prepared, published_head_checked: true };
}
export const inspectSerialAggregatePreparation = args => inspectRevisionPreparation(args, isSerialAggregateRevision);
// Current publication is checked only here and at authenticated admission.
// Retrospective physical replay uses the recorded source and authority instead.
export async function prepareSerialAggregateRevision(args, { transport } = {}) {
  const p=read(args.file);
  const pr=await (transport ?? createGitHubObserverAuthorizationTransport(p.pull_request)).pullRequest();
  assertRevisionPublication(p,pr);
  return {...await inspectSerialAggregatePreparation(args),published_head_checked:true};
}
function usesOrdinaryDeclaredBase(p,original) {
  return isOrdinaryInitialPreparationRevision(p) && verifyReceiptIntegrity(original) &&
    original.integrity.content_fingerprint === p.prior_receipt_fingerprint && p.base === original.repository.base_sha && usesDeclaredIntegrationBase(original);
}
function assertRevisionPublication(p,pr,original=null) {
  // Full material validation already establishes source ancestry and physical
  // lineage. Bind its intact admitted-v2 receipt here, without a caller flag or
  // another material read. The observed live-main SHA remains informational.
  const declaredBaseCase = fixtureValidityWindowEvidence(p) || isProspectiveRequalification(p);
  const verifiedDeclaredBase = declaredBaseCase &&
    original?.integrity?.content_fingerprint === p.prior_receipt_fingerprint &&
    verifyReceiptIntegrity(original) && usesDeclaredIntegrationBase(original);
  const declaredOrdinary = usesOrdinaryDeclaredBase(p,original);
  if (declaredBaseCase && !verifiedDeclaredBase ||
      pr?.number!==p.pull_request || pr.state!=="open" || pr.draft!==true || pr.merged!==false || pr.auto_merge!==null ||
      pr.head?.repo?.full_name!=="hynk-studio/augnes" || pr.base?.repo?.full_name!=="hynk-studio/augnes" ||
      pr.head.sha!==p.head || pr.head.ref!==p.branch || !(isMaintenanceFixtureBudget(p)||stockVerifierEvidence(p)||verifiedDeclaredBase||declaredOrdinary) && pr.base.sha!==p.base ||
      (stockVerifierEvidence(p)||verifiedDeclaredBase||declaredOrdinary) && !revisionCommit(pr.base.sha) || pr.base.ref!=="main")
    throw fail("revision_published_source_invalid");
}

const selectiveFixtureWorkloadEvidence = p => p?.commission?.evidence_kind === SELECTIVE_FIXTURE_WORKLOAD;
const measuredIntegrationEvidence = p => p?.commission?.evidence_kind === REGISTERED_INTEGRATION_BUDGET;
const identityBudgetEvidence = p => p?.commission?.evidence_kind === REGISTERED_IDENTITY_BUDGET;
const fixtureValidityWindowEvidence = p => isMaterialSourceRevision(p) && p.commission.evidence_kind === REGISTERED_FIXTURE_VALIDITY_WINDOW;
// Only these closed budget owners may follow an ordinary-v2 source revision
// without inheriting a pre-existing material commission. They still require a
// fresh exact-target delegation, review and one-use authenticated commission.
const ordinaryBudgetSuccessor = p => isMaintenanceFixtureBudget(p) || identityBudgetEvidence(p);
const generatedStockEvidence = p => p?.commission?.evidence_kind === GENERATED_STOCK_REPAIR;
const preparedEligibilityEvidence = p => p?.commission?.evidence_kind === PREPARED_ELIGIBILITY_REPAIR;
const verifierLifecycleEvidence = p => p?.commission?.evidence_kind === VERIFIER_LIFECYCLE_REPAIR;
const stockVerifierEvidence = isStockVerifierRevision;
const requiresPreparedEligibility = p => preparedEligibilityEvidence(p) || verifierLifecycleEvidence(p);
const usesGeneratedStockWitness = p => measuredIntegrationEvidence(p) || generatedStockEvidence(p) || requiresPreparedEligibility(p);
const materialEvidenceClaim = kind => kind === REGISTERED_FIXTURE_VALIDITY_WINDOW ? FIXTURE_VALIDITY_WINDOW_CLAIM : kind === SELECTIVE_FIXTURE_WORKLOAD ? SELECTIVE_FIXTURE_WORKLOAD_CLAIM : kind === GIT_CONFIG_STOCK_VERIFIER_REPAIR ? STOCK_VERIFIER_CLAIM : kind === VERIFIER_LIFECYCLE_REPAIR ? VERIFIER_LIFECYCLE_CLAIM : kind === PREPARED_ELIGIBILITY_REPAIR ? PREPARED_ELIGIBILITY_CLAIM : kind === GENERATED_STOCK_REPAIR ? GENERATED_STOCK_CLAIM : fixtureBudgetEvidenceClaim(kind);
async function verifyIntegrationBudgetDelegation(p,delegation,evidence,repositoryRoot,transport) {
  const scope = readIntegrationBudgetDelegation(delegation.body,p), prior = evidence.prior.source_correction;
  const baseline = evidence.focused.regression.accepted_baseline;
  if (!scope || realpathSync(repositoryRoot) !== scope.worktree ||
      !["base","head","tree"].every(key => scope[key] === baseline[key]) ||
      scope.reviewId !== baseline.receiving_review.id ||
      scope.previousCommission !== revisionCommissionIdentity(prior) ||
      scope.spent !== prior.commission.maximum_invocations)
    throw fail("revision_integration_budget_delegation_invalid");
  const received = await transport.review(scope.reviewId);
  if (received?.id !== scope.reviewId || received.user?.type !== "User" ||
      !["OWNER","MEMBER","COLLABORATOR"].includes(received.author_association) ||
      !["COMMENTED","APPROVED"].includes(received.state) || received.commit_id !== baseline.head ||
      received.pull_request_url !== `https://api.github.com/repos/hynk-studio/augnes/pulls/${p.pull_request}` ||
      !/^R[1-9]\d* receiving audit: SOURCE \/ DEVELOPMENT EVIDENCE ACCEPT \/ RETAIN\. QUALIFICATION HOLD \/ DO NOT MERGE\.(?:\r?\n|$)/u.test(received.body) ||
      !(Date.parse(evidence.completion.finished_at) < Date.parse(received.submitted_at) &&
        Date.parse(received.submitted_at) < Date.parse(delegation.created_at)) ||
      digest(reviewedRevisionAuthorityObservation(received,"accepted_revision")) !== baseline.receiving_review.sha256)
    throw fail("revision_integration_budget_baseline_invalid");
  const permission = await transport.permission(received.user.login);
  if (permission?.user?.login !== received.user.login || !["admin","maintain"].includes(permission.permission))
    throw fail("revision_authority_permission_invalid");
}
async function verifyGeneratedStockDelegation(p, delegation, evidence, repositoryRoot, transport) {
  const scope = readGeneratedStockDelegation(delegation.body, p), prior = evidence.prior.source_correction;
  const baseline = evidence.focused.regression.accepted_baseline;
  const statuses = ["pass", "failure", "not_run"].map(status => evidence.original.phases.filter(phase => phase.status === status).length);
  if (!scope || realpathSync(repositoryRoot) !== scope.worktree || !["base", "head", "tree"].every(key => scope[key] === baseline[key]) ||
      scope.reviewId !== baseline.receiving_review?.id || scope.previousCommission !== revisionCommissionIdentity(prior) ||
      !revisionEqual(scope.counts, [...statuses, evidence.stock.issues.length])) throw fail("revision_generated_stock_delegation_invalid");

  const oldFolder = path.dirname(path.join(repositoryRoot, prior.local_relative_path));
  const originalSpent = JSON.parse(revisionArtifact(oldFolder, prior.originals.attempt));
  if (scope.originalCommission !== revisionCommissionIdentity(originalSpent.source_correction) ||
      originalSpent.source_correction.commission.ordinal !== 2 || originalSpent.source_correction.commission.maximum_invocations !== 2)
    throw fail("revision_generated_stock_delegation_invalid");

  const received = await transport.review(scope.reviewId);
  if (received?.commit_id !== baseline.head || !["COMMENTED", "APPROVED"].includes(received.state) ||
      received.body?.split(/\r?\n/u)[0] !== `## R${scope.precedingRevision} receiving audit — source revision required; failed evidence retained` ||
      !received.body.includes(p.prior_receipt_fingerprint) ||
      !(Date.parse(evidence.completion.finished_at) < Date.parse(received.submitted_at) &&
        Date.parse(received.submitted_at) < Date.parse(delegation.created_at)))
    throw fail("revision_generated_stock_baseline_invalid");

  const originals = [
    [received, "accepted_revision", baseline.receiving_review],
    [await transport.review(prior.accepted.review.id), "accepted_revision", prior.accepted.review],
    [await transport.grant(prior.authorization.grant_comment_id), "execution_commission",
      { id: prior.authorization.grant_comment_id, sha256: prior.authorization.grant_sha256 }],
    [await transport.grant(prior.commission.delegation.id), "task_delegation", prior.commission.delegation],
  ];
  for (const [record, role, ref] of originals) {
    const review = role === "accepted_revision";
    if (record?.id !== ref.id || record.user?.type !== "User" || !revisionId(record.user?.id) ||
        !["OWNER", "MEMBER", "COLLABORATOR"].includes(record.author_association) ||
        (review ? record.pull_request_url !== `https://api.github.com/repos/hynk-studio/augnes/pulls/${p.pull_request}` ||
          record.commit_id !== prior.head || !["COMMENTED", "APPROVED"].includes(record.state) :
          record.issue_url !== `https://api.github.com/repos/hynk-studio/augnes/issues/${p.pull_request}` || record.created_at !== record.updated_at) ||
        digest(reviewedRevisionAuthorityObservation(record, role)) !== ref.sha256)
      throw fail("revision_generated_stock_baseline_invalid");
    const permission = await transport.permission(record.user.login);
    if (permission?.user?.login !== record.user.login || !["admin", "maintain"].includes(permission.permission))
      throw fail("revision_authority_permission_invalid");
  }
}
async function verifyPreparedEligibilityDelegation(p, delegation, evidence, repositoryRoot, transport) {
  const scope = readPreparedEligibilityDelegation(delegation.body, p), prior = evidence.prior.source_correction;
  const baseline = evidence.focused.regression.accepted_baseline;
  const statuses = ["pass", "failure", "not_run"].map(status => evidence.original.phases.filter(phase => phase.status === status).length);
  if (!scope || realpathSync(repositoryRoot) !== scope.worktree || !["base", "head", "tree"].every(key => scope[key] === baseline[key]) ||
      scope.reviewId !== baseline.receiving_review?.id || scope.preparation !== gitReviewTarget(prior) ||
      !revisionEqual(scope.counts, [...statuses, evidence.stock.issues.length])) throw fail("revision_prepared_eligibility_delegation_invalid");
  const received = await transport.review(scope.reviewId);
  if (received?.commit_id !== baseline.head || !["COMMENTED", "APPROVED"].includes(received.state) ||
      !received.body.includes(p.prior_receipt_fingerprint) || !received.body.includes("SOURCE REVISE") ||
      !(Date.parse(evidence.completion.finished_at) < Date.parse(received.submitted_at) && Date.parse(received.submitted_at) < Date.parse(delegation.created_at)))
    throw fail("revision_prepared_eligibility_baseline_invalid");
  const records = [
    [received, "accepted_revision", baseline.receiving_review],
    [await transport.review(prior.accepted.review.id), "accepted_revision", prior.accepted.review],
    [await transport.grant(prior.authorization.grant_comment_id), "execution_commission", { id: prior.authorization.grant_comment_id, sha256: prior.authorization.grant_sha256 }],
    [await transport.grant(prior.commission.delegation.id), "task_delegation", prior.commission.delegation],
  ];
  for (const [record, role, ref] of records) {
    const review = role === "accepted_revision";
    if (record?.id !== ref.id || record.user?.type !== "User" || !revisionId(record.user?.id) ||
        !["OWNER", "MEMBER", "COLLABORATOR"].includes(record.author_association) ||
        (review ? record.pull_request_url !== `https://api.github.com/repos/hynk-studio/augnes/pulls/${p.pull_request}` ||
          record.commit_id !== prior.head || !["COMMENTED", "APPROVED"].includes(record.state) :
          record.issue_url !== `https://api.github.com/repos/hynk-studio/augnes/issues/${p.pull_request}` || record.created_at !== record.updated_at) ||
        digest(reviewedRevisionAuthorityObservation(record, role)) !== ref.sha256) throw fail("revision_prepared_eligibility_baseline_invalid");
    const permission = await transport.permission(record.user.login);
    if (permission?.user?.login !== record.user.login || !["admin", "maintain"].includes(permission.permission)) throw fail("revision_authority_permission_invalid");
  }
}
async function verifyVerifierLifecycleDelegation(p, delegation, evidence, repositoryRoot, transport) {
  const scope = readVerifierLifecycleDelegation(delegation.body, p), baseline = evidence.focused.regression.accepted_baseline;
  const prior = evidence.prior.source_correction;
  const counts = ["pass", "failure", "not_run"].map(status => evidence.original.phases.filter(phase => phase.status === status).length);
  if (!scope || realpathSync(repositoryRoot) !== scope.worktree || !["base", "head", "tree"].every(key => scope[key] === baseline[key]) ||
      scope.reviewId !== baseline.receiving_review?.id || !revisionEqual(scope.counts, [...counts, evidence.stock.issues.length]))
    throw fail("revision_verifier_lifecycle_delegation_invalid");
  const received = await transport.review(scope.reviewId);
  if (received?.commit_id !== baseline.head || !["COMMENTED", "APPROVED"].includes(received.state) ||
      !received.body.includes(p.prior_receipt_fingerprint) || !received.body.includes("SOURCE REVISE") ||
      !(Date.parse(evidence.completion.finished_at) < Date.parse(received.submitted_at) && Date.parse(received.submitted_at) < Date.parse(delegation.created_at)))
    throw fail("revision_verifier_lifecycle_baseline_invalid");
  const records = [
    [received, "accepted_revision", baseline.receiving_review],
    [await transport.review(prior.accepted.review.id), "accepted_revision", prior.accepted.review],
    [await transport.grant(prior.authorization.grant_comment_id), "execution_commission", { id: prior.authorization.grant_comment_id, sha256: prior.authorization.grant_sha256 }],
    [await transport.grant(prior.commission.delegation.id), "task_delegation", prior.commission.delegation],
  ];
  for (const [record, role, ref] of records) {
    const review = role === "accepted_revision";
    if (record?.id !== ref.id || record.user?.type !== "User" || !revisionId(record.user?.id) ||
        !["OWNER", "MEMBER", "COLLABORATOR"].includes(record.author_association) ||
        (review ? record.pull_request_url !== `https://api.github.com/repos/hynk-studio/augnes/pulls/${p.pull_request}` ||
          record.commit_id !== prior.head || !["COMMENTED", "APPROVED"].includes(record.state) :
          record.issue_url !== `https://api.github.com/repos/hynk-studio/augnes/issues/${p.pull_request}` || record.created_at !== record.updated_at) ||
        digest(reviewedRevisionAuthorityObservation(record, role)) !== ref.sha256) throw fail("revision_verifier_lifecycle_baseline_invalid");
    const permission = await transport.permission(record.user.login);
    if (permission?.user?.login !== record.user.login || !["admin", "maintain"].includes(permission.permission)) throw fail("revision_authority_permission_invalid");
  }
}
// Development delegation is conditional. Preparation reads it, but obtains no
// execution capability and never supplies an accepted review or a grant.
export const prepareMaterialSourceRevision = (args, options) =>
  prepareSingleInvocationRevision(args, options, p => isMaterialSourceRevision(p) || isOrdinaryInitialPreparationRevision(p));
export const prepareProspectiveRequalification = (args, options) =>
  prepareSingleInvocationRevision(args, options, isProspectiveRequalification);
async function prepareSingleInvocationRevision(args,{transport}={}, accepts) {
  const p=read(args.file);
  if (!accepts(p) || Object.hasOwn(p,"authorization") || !revisionMaterialShape(p,true))
    throw fail("revision_preparation_invalid");
  const api=transport??createGitHubObserverAuthorizationTransport(p.pull_request);
  const published=await api.pullRequest();
  const publicationEvidence=fixtureValidityWindowEvidence(p)||isProspectiveRequalification(p)||isOrdinaryInitialPreparationRevision(p)?readRevisionMaterials(args.file,p,args.repositoryRoot,false):null;
  assertRevisionPublication(p,published,publicationEvidence?.original);
  const evidence=publicationEvidence??readRevisionMaterials(args.file,p,args.repositoryRoot,false);
  const delegation=await api.grant(p.commission.delegation.id), permission=await api.permission(delegation?.user?.login);
  if (!delegation || typeof delegation.body!=="string") throw fail("revision_material_fresh_authority_required");
  const observation=reviewedRevisionAuthorityObservation(delegation,"task_delegation");
  if (delegation?.id!==p.commission.delegation.id || delegation.user?.type!=="User" || !revisionId(delegation.user?.id) ||
      !/^[A-Za-z0-9-]{1,39}$/u.test(delegation.user?.login??"") || Buffer.byteLength(delegation.body)>64*1024 || !revisionTime(observation.timestamp) ||
      !["OWNER","MEMBER","COLLABORATOR"].includes(delegation.author_association) ||
      delegation.issue_url!==`https://api.github.com/repos/hynk-studio/augnes/issues/${p.pull_request}` ||
      permission?.user?.login!==delegation.user.login || !["admin","maintain"].includes(permission.permission) ||
      typeof delegation.body!=="string" || !(isOrdinaryInitialPreparationRevision(p) ? delegatesOrdinaryInitialPreparation(delegation.body,p) : isProspectiveRequalification(p) ? delegatesProspectiveRequalification(delegation.body,p) : delegatesMaterialSourceCommission(delegation.body,p)) ||
      digest(observation)!==p.commission.delegation.sha256 || delegation.created_at!==delegation.updated_at ||
      !(Date.parse(delegation.created_at)>Date.parse(evidence.completion.finished_at)) ||
      delegation.id===evidence.prior.source_correction?.commission?.delegation?.id ||
      delegation.id===evidence.prior.source_correction?.authorization?.grant_comment_id)
    throw fail("revision_material_fresh_authority_required");
  if (measuredIntegrationEvidence(p)) await verifyIntegrationBudgetDelegation(p,delegation,evidence,args.repositoryRoot,api);
  if (generatedStockEvidence(p)) await verifyGeneratedStockDelegation(p, delegation, evidence, args.repositoryRoot, api);
  if (preparedEligibilityEvidence(p)) await verifyPreparedEligibilityDelegation(p, delegation, evidence, args.repositoryRoot, api);
  if (verifierLifecycleEvidence(p)) await verifyVerifierLifecycleDelegation(p, delegation, evidence, args.repositoryRoot, api);
  if (selectiveFixtureWorkloadEvidence(p)) await authenticateSelectiveFixtureHistory(p,evidence,delegation,api);
  const checkCurrentInputs=()=>{
  if (evidence.selectiveWorkload) inspectCurrentSelectiveFixtureWorkloadInputs(args.repositoryRoot,evidence.selectiveWorkload);
  if (evidence.identityBudget) inspectCurrentIdentityBudgetInputs(args.repositoryRoot,evidence.identityBudget);
  if (evidence.focused.regression?.kind===REPOSITORY_TYPECHECK) {
    const witness=JSON.parse(revisionArtifact(path.dirname(args.file),evidence.focused.regression.after));
    if (!revisionEqual(observeTypecheckCompiler(args.repositoryRoot),{compiler_version:witness.compiler_version,compiler:witness.compiler,entrypoints:witness.entrypoints,overrides:witness.overrides}))
      throw fail("revision_typecheck_compiler_changed");
    if (!revisionEqual(observeGeneratedTypeInputs(args.repositoryRoot),witness.generated)) throw fail("revision_typecheck_generated_changed");
  }
  if (evidence.focused.regression?.kind===REPOSITORY_PURE_CONTRACT)
    inspectCurrentPureContractInputs(args.repositoryRoot,JSON.parse(revisionArtifact(path.dirname(args.file),evidence.focused.regression.after)));
  if ([MATERIAL_COMMON_DRIVER,MATERIAL_COMMON_STOCK_VERIFIER].includes(evidence.focused.regression?.attribution))
    inspectCurrentCommonDriverInputs(args.repositoryRoot,JSON.parse(revisionArtifact(path.dirname(args.file),evidence.focused.regression.after)));
  if (evidence.focused.regression?.kind===REGISTERED_FIXTURE_BUDGET)
    for (const ref of isMaintenanceFixtureBudget(p) ? [evidence.focused.regression.after] : [evidence.focused.regression.after,evidence.focused.regression.registration])
      inspectCurrentFixtureBudgetInputs(args.repositoryRoot,JSON.parse(revisionArtifact(path.dirname(args.file),ref)));
  };
  // The observer can yield while generated/compiler/loader inputs change.
  // Recheck these adopted owners after that yield, before final freshness.
  const live=typeof args.live === "function" ? async()=>{
    const current=await args.live();checkCurrentInputs();return current;
  } : args.live;
  if (typeof args.live !== "function") checkCurrentInputs();
  const prepared = await inspectGitRevisionPreparation({...args,live});
  if (prepared.target !== gitReviewTarget(p)) throw fail("revision_preparation_target_changed");
  return {...prepared,published_head_checked:true,delegation:observation,
    ...(p.commission.inherited_serial ? {inherited_serial:p.commission.inherited_serial} : {})};
}
function inspectRevisionPreparation(options, accepts) {
  return afterRevisionValidation(typeof options.live === "function" ? options.live : null,
    () => prepareRevisionInspection(options, accepts), (finish, current, check) => finish(current, check));
}
function prepareRevisionInspection({ file, repositoryRoot, predecessorRoot, anchorRoot, runtimeInputs, live }, accepts) {
  const p = read(file);
  if (!accepts(p) || Object.hasOwn(p, "authorization") || !revisionMaterialShape(p, true)) throw fail("revision_preparation_invalid");
  const evidence = readRevisionMaterials(file, p, repositoryRoot, false);
  const tip = reconstructAttemptTip({ anchorRoot, repositoryRoot: predecessorRoot, branch: p.branch });
  if (tip.family_id !== p.prior_family_id || tip.number !== p.prior_number || tip.attempt_id !== p.prior_attempt_id ||
      (tip.reviewed_revision_consumed ?? 0) !== (isOrdinaryInitialPreparationRevision(p) || ordinaryBudgetSuccessor(p) ? 0 : isSingleInvocationRevision(p) ? evidence.prior.source_correction.commission.maximum_invocations : isInventoryBoundRevision(p) && p.commission.ordinal === 1 ? 2 : p.commission.ordinal - 1) ||
      (usesFreshRevisionGrant(p) && tip.revision_commission !== revisionCommissionIdentity(p)) ||
      !revisionEqual(runtimeInputs, evidence.inputs)) throw fail("revision_preparation_target_changed");
  verifyRevisionOriginals(anchorRoot, predecessorRoot, p, file);
  return (current, assertUnchanged) => {
  if (typeof live === "function") live = current;
  if (!revisionEqual(runtimeInputs, evidence.inputs)) throw fail("revision_preparation_target_changed");
  if (isWholeFileGitRevision(p) && gitRevisionInventory(live?.inputInventory) !== p.inputs.inventory_sha256)
    throw fail("revision_preparation_target_changed");
  if (evidence.retainedObservation) verifyRetainedWebInput(repositoryRoot,evidence.retainedObservation);
  if (evidence.integrationBudget) inspectCurrentIntegrationBudgetInputs(repositoryRoot,evidence.integrationBudget);
  if (evidence.selectiveWorkload) inspectCurrentSelectiveFixtureWorkloadInputs(repositoryRoot,evidence.selectiveWorkload);
  if (evidence.identityBudget) inspectCurrentIdentityBudgetInputs(repositoryRoot,evidence.identityBudget);
  if (evidence.generatedStockBrowser) inspectGeneratedStockBrowserInputs(repositoryRoot, evidence.generatedStockBrowser);
  if (evidence.preparedEligibility && process.umask() !== evidence.integrationBudget.process_umask) throw fail("revision_dependency_process_settings_changed");
  if (isBrowserSuccessor(p) || usesRevisionInventory(p)) {
    const git = args => execFileSync("git", args, { cwd: repositoryRoot, encoding: "utf8", timeout: 10000 }).trim();
    verifyGitInputPublication(p,evidence.original,git);
    if (git(["rev-parse", "HEAD"]) !== p.head || git(["symbolic-ref", "--short", "HEAD"]) !== p.branch ||
        (usesRevisionInventory(p) && (!isMaintenanceFixtureBudget(p) &&
          !(isSingleInvocationRevision(p) && usesDeclaredIntegrationBase(evidence.original) || usesOrdinaryDeclaredBase(p,evidence.original)) && git(["rev-parse", "refs/remotes/origin/main"]) !== p.base ||
          git(["status", "--porcelain=v1"]) || live?.inventory !== p.inputs.inventory_sha256)))
      throw fail("revision_preparation_target_changed");
  }
  assertUnchanged();
  if (evidence.ordinaryInitial) verifyOrdinaryInitialCurrent(evidence.ordinaryInitial,live);
  verifyBrowserRevisionPreservation(isProspectiveRequalification(p) ? evidence.prospective.current.companion : evidence.original.cleanup.companion_service.after,
    usesRevisionInventory(p) ? live?.service : live, {requireSameBinding:isInventoryBoundRevision(p) || isSerialAggregateRevision(p)});
  return { target: isSerialAggregateRevision(p) ? serialReviewTarget(p) : usesGitInventory(p) ? gitReviewTarget(p) : browserReviewTarget(p), predecessor: p.prior_receipt_fingerprint, runtime_inputs: p.inputs.identity_sha256,
    head: p.head, tree: p.tree, authorized: false, reserved: false,
    ...(isSerialAggregateRevision(p) ? {route:SERIAL_AGGREGATE_ROUTE,logical_root_family_id:candidateFamilyId(p.branch),consumed:tip.reviewed_revision_consumed ?? 0,issued_limit:1,envelope_sha256:PROJECT_EXPERIENCE_COMMITMENT,incident:evidence.serialIncident} : {}),
    ...(isInventoryBoundRevision(p) ? { root_receipt: p.commission.root_receipt_fingerprint, consumed: tip.reviewed_revision_consumed ?? 0,
      ...(isOrdinaryInitialPreparationRevision(p) ? {preparation_revision:ORDINARY_INITIAL_PREPARATION,issued_limit:1,original_consumed:evidence.ordinaryInitial.record.history.original_consumed,
        recovery_consumed:evidence.ordinaryInitial.record.history.recovery_consumed,missing:["authenticated_candidate_acceptance","prospective_explicit_execution_grant"]} : {}),
      predecessor_commission: tip.revision_commission, ordinal: p.commission.ordinal } : {}),
    ...(usesFreshRevisionGrant(p) ? { root_receipt: p.commission.root_receipt_fingerprint, consumed: tip.reviewed_revision_consumed,
      ordinal: p.commission.ordinal, initial_grant_comment_id: p.commission.initial_authorization.grant_comment_id } : {}) };
  };
}

export function readReviewedRevisionEvidence(file, p, repositoryRoot) {
  if (!revisionShape(p)) throw fail("revision_proof_invalid");
  return readRevisionMaterials(file, p, repositoryRoot, true);
}

function readRevisionMaterials(file, p, repositoryRoot, authorizedShape) {
  const scope = revisionReadScope.getStore(), proof = {...p}; delete proof.local_relative_path;
  const key = digest({file,repositoryRoot,proof,authorizedShape});
  if (scope?.evidence.has(key)) return scope.evidence.get(key);
  const evidence = validateRevisionMaterials(file,p,repositoryRoot,authorizedShape);
  scope?.evidence.set(key,evidence);
  return evidence;
}

function validateRevisionMaterials(file, p, repositoryRoot, authorizedShape) {
  const stored = { ...p }; delete stored.local_relative_path;
  const boundedV7 = isInventoryBoundRevision(p);
  const serial = isSerialAggregateRevision(p);
  const reviewPending = !authorizedShape && (serial || isGitObservationRevision(p) || boundedV7 && p.commission.ordinal === 1);
  if (!revisionKeys(stored, ["schema", "kind", "branch", "base", "head", "tree", "prior_family_id", "prior_number", "prior_attempt_id", "prior_receipt_fingerprint", "pull_request", "commission", "accepted", ...(authorizedShape ? ["authorization"] : []), "originals", "inputs", "source", "focused", ...(serial ? ["incident"] : []), ...(p.settlement ? ["settlement"] : [])]) ||
      !revisionKeys(p.accepted, ["head", "tree", "base", ...(reviewPending ? [] : ["review"])]) || (!reviewPending && !revisionKeys(p.accepted.review, ["id", "sha256"])) ||
      !revisionKeys(p.originals, ["receipt", "attempt", "completion", "stock"]) || !revisionKeys(p.inputs, ["predecessor_sha256", "identity_sha256", "current", ...(usesRevisionInventory(p) ? ["inventory_sha256"] : [])])) throw fail("revision_proof_invalid");
  const bytes = (ref, maximum) => revisionArtifact(path.dirname(file), ref, maximum), parse = ref => JSON.parse(bytes(ref));
  const original = parse(p.originals.receipt), prior = parse(p.originals.attempt), completion = parse(p.originals.completion), inputs = parse(p.inputs.current);
  if (hasRetiredQualificationMarker(original) || hasRetiredQualificationMarker(prior)) throw fail("qualification_route_retired");
  const stockLines = bytes(p.originals.stock).toString("utf8").split("\n").filter(line => line.startsWith("{"));
  if (stockLines.length !== 1) throw fail("revision_predecessor_stock_invalid");
  const stock = JSON.parse(stockLines[0]);
  // A validation reads the same immutable commit blobs through several owners.
  // Reuse only their bounded raw bytes in this call. Mutable queries, failures
  // and later validations still use the original Git caller independently.
  const sourceBlobs = new Map(); let sourceBlobBytes = 0;
  const sourceHeads = new Set([p.head,p.base,p.accepted.head,prior.head]);
  const sourceGit = (args,maxBuffer=16*1024*1024) => {
    const spec=args.length===2&&args[0]==="show"?args[1]:null;
    const cacheable=typeof spec==="string"&&spec.length>41&&spec.length<=4137&&spec[40]===":"&&
      /^[a-f0-9]{40}$/u.test(spec.slice(0,40))&&sourceHeads.has(spec.slice(0,40))&&Number.isSafeInteger(maxBuffer)&&maxBuffer>0;
    const key=cacheable?maxBuffer+":"+spec:null;
    if(key&&sourceBlobs.has(key))return Buffer.from(sourceBlobs.get(key));
    const bytes=execFileSync("git", ["--no-replace-objects",...args], {cwd:repositoryRoot,timeout:10000,maxBuffer,stdio:["ignore","pipe","pipe"]});
    if(key&&Buffer.isBuffer(bytes)&&sourceBlobs.size<128&&sourceBlobBytes+bytes.length<=16*1024*1024){
      sourceBlobs.set(key,Buffer.from(bytes));sourceBlobBytes+=bytes.length;
    }
    return bytes;
  };
  const originalGit = args => sourceGit(args);
  if (isOrdinaryInitialPreparationRevision(p)) {
    // This inventory-bound v7 route retains the existing non-Browser runtime
    // contract; Browser remains covered by the complete invocation inventory.
    if (inputs?.contract !== "augnes.local-canonical-runtime-inputs.v1") throw fail("revision_inputs_invalid");
    return readOrdinaryInitialPreparationEvidence(p,{
      original,prior,completion,stock,inputs,source:parse(p.source),parse,bytes,git:originalGit,phases:REVIEWED_REVISION_PHASES});
  }
  const serialIncident = serial ? readSerialAggregateIncident(p,original,prior,completion,{parse,bytes,git:originalGit,phases:REVIEWED_REVISION_PHASES,stock}) : null;
  const browser = isBrowserRevision(p), successor = isBrowserSuccessor(p);
  const gitSuccessor = isGitObservationSuccessor(p);
  if (isBrowserRevision(prior.source_correction) !== successor) throw fail("revision_browser_lineage_invalid");
  if (!validGitRevisionEdge(prior.source_correction, p)) throw fail("revision_git_lineage_invalid");
  const gitIncident = isGitObservationRevision(p) && !gitSuccessor ? gitObservationIncident(original, prior, completion, stock, REVIEWED_REVISION_PHASES, p.commission.input_revision ?? null) : null;
  const acquisitionIncident = isGitAcquisitionRevision(p) && !isSingleInvocationRevision(p) && p.commission.ordinal === 1 ?
    gitAcquisitionIncident(original, prior, completion, stock, REVIEWED_REVISION_PHASES) : null;
  if (isSingleInvocationRevision(p) && (completion.disposition !== "product_failure" || original.final?.reason_codes?.includes("interrupted")))
    throw fail("revision_material_predecessor_invalid");
  const browserIncident = browser && !successor ? browserPredecessorEvidence(original, prior, completion, stock) : null;
  let retainedBefore = null;
  const postPass=boundedV7 && p.commission.ordinal===2 && !!p.commission.forward_decision && original.outcome?.disposition==="completed_success";
  if (gitSuccessor || boundedV7) {
    verifyStoredRevisionProof(repositoryRoot, prior.source_correction);
    if (postPass) {
      verifyGitRevisionSuccess(original,stock,inputs,REVIEWED_REVISION_PHASES);
      if (p.accepted.head!==prior.head || p.accepted.tree!==prior.tree || p.accepted.base!==original.repository.base_sha) throw fail("revision_positive_predecessor_invalid");
    } else if (ordinaryBudgetSuccessor(p)) {
      const {contract,path_kind,binding,resources}=original.inputs;
      if (digest({contract,path_kind,binding,resources}) !== original.inputs.fingerprint) throw fail("revision_git_predecessor_invalid");
      // Identity can stop before the integration Browser consumers. Retain its
      // valid observed prefix and exact false stock; final coverage is unchanged.
      verifySettledPhaseFailure(original,stock,inputs,REVIEWED_REVISION_PHASES,resources.find(r=>r.id==="browser-executable"),identityBudgetEvidence(p),1,false,true,identityBudgetEvidence(p));
    } else if (!acquisitionIncident) {
      const stockPredecessor=stockVerifierEvidence(p)?verifyStockVerifierPredecessor(p,prior,parse(p.focused),{original,stock,parse,bytes,git:originalGit,
        inventory:gitRevisionInventory,stockComparison:gitRevisionStockComparison,stockContract:GIT_CURRENT_STOCK_COMPARISON}):null;
      // A prospective assignment authenticates the historical failure with its
      // own sealed runtime; current inputs remain fully bound and re-observed.
      const validateFailure = observedStock => verifyGitRevisionFailure(original, observedStock, prospectiveHistoricalRuntime(p, original, inputs), REVIEWED_REVISION_PHASES,
        isSingleInvocationRevision(p) ? prior.source_correction.commission.ordinal : boundedV7 && p.commission.ordinal === 1 ? 2 : 1,
        !!p.commission.forward_decision, isSingleInvocationRevision(p) && isSerialAggregateRevision(prior.source_correction), generatedStockEvidence(p), isSingleInvocationRevision(p),stockPredecessor);
      if (selectiveFixtureWorkloadEvidence(p)) {
        selectiveFixtureWorkloadIncident(p, prior, parse(p.focused).regression, { git: originalGit, bytes, original, completion, stock });
        verifyGitRevisionFailure(original, stock, inputs, REVIEWED_REVISION_PHASES, 1, false, false, false, false, null, SELECTIVE_FIXTURE_WORKLOAD);
      }
      else if (verifierLifecycleEvidence(p)) verifyVerifierLifecyclePredecessor(p, prior, parse(p.focused), { original, stock, parse, bytes, git: originalGit, validateFailure });
      else if (preparedEligibilityEvidence(p)) verifyPreparedEligibilityPredecessor(p, prior, parse(p.focused), { original, stock, parse, validateFailure });
      else retainedBefore = validateFailure(stock);
    }
    if (completion.infrastructure_code !== null || !(Date.parse(completion.finished_at) >= Date.parse(original.run.finished_at)) ||
        (gitSuccessor && (!revisionEqual(p.commission.initial_accepted, prior.source_correction.accepted) ||
          !revisionEqual(p.commission.initial_authorization, prior.source_correction.authorization))) ||
        (boundedV7 && p.commission.ordinal === 2 && (!revisionEqual(p.accepted, prior.source_correction.accepted) ||
          !revisionEqual(p.commission.delegation, prior.source_correction.commission.delegation))))
      throw fail("revision_git_predecessor_invalid");
  }
  if (successor) {
    verifyStoredRevisionProof(repositoryRoot, prior.source_correction);
    verifyReviewedBrowserFailure(original, stock, inputs, REVIEWED_REVISION_PHASES);
    if (completion.infrastructure_code !== null || !(Date.parse(completion.finished_at) >= Date.parse(original.run.finished_at)))
      throw fail("revision_browser_failure_invalid");
  }
  if (browserIncident && (p.accepted.head !== prior.head || p.accepted.tree !== prior.tree || p.accepted.base !== original.repository.base_sha))
    throw fail("revision_browser_accepted_source_invalid");
  const content = { ...original }; delete content.integrity;
  const inputInvalidation = knownInputInvalidation(original), previousRevision = isReviewedRevision(prior.source_correction);
  const newCommission = !isSingleInvocationRevision(p) && previousRevision && prior.source_correction.commission.ordinal === 2 && p.commission.ordinal === 1 &&
    p.authorization?.grant_comment_id !== prior.source_correction.authorization.grant_comment_id;
  const dependencySafety = newCommission && knownInputInvalidation(original, true);
  const externalSettlement = newCommission && p.settlement && settledServiceIncident(original) &&
    revisionEqual(p.accepted, prior.source_correction.accepted) && p.authorization.settlement_review?.head === prior.head
    ? readRevisionSettlement(p, original, completion, parse, bytes) : null;
  if (p.settlement && !externalSettlement) throw fail("revision_settlement_predecessor_invalid");
  if (original.receipt_version !== 4 || hasRetiredQualificationMarker(original) || original.integrity?.content_fingerprint !== digest(content) ||
      !revisionEqual(original.attempt, prior) || prior.attempt_id !== p.prior_attempt_id || prior.family_id !== p.prior_family_id || prior.number !== p.prior_number ||
      prior.branch !== p.branch || original.integrity.content_fingerprint !== p.prior_receipt_fingerprint ||
      original.repository?.head_sha !== prior.head || original.repository.tree_sha !== prior.tree ||
      completion.contract !== ATTEMPT_CONTRACT || completion.attempt_id !== prior.attempt_id || completion.receipt_fingerprint !== p.prior_receipt_fingerprint ||
      !revisionTime(completion.finished_at) || completion.cleanup_complete !== (externalSettlement ? false : true) || completion.disposition !== original.outcome?.disposition ||
      (completion.disposition === "input_invalidation" ? !(inputInvalidation || isSingleUseGitInputRevision(p) && gitIncident) : completion.disposition === "safety_violation" ? !(dependencySafety || externalSettlement || browserIncident || retainedBefore) :
        completion.disposition === "unclassified_timeout" ? !serialIncident :
        completion.disposition === "unknown_relevance" ? !(gitIncident || acquisitionIncident) :
        completion.disposition === "completed_success" ? !postPass :
        completion.disposition !== "product_failure" || original.outcome.safety !== "preserved_within_observed_scope") ||
      original.cleanup?.completed !== (externalSettlement ? false : true) || original.cleanup.remaining_owned_processes !== 0 || original.checkout_ownership?.released !== true || original.capacity_ownership?.released !== true ||
      original.cleanup.companion_service?.restored !== (externalSettlement ? false : true) || original.cleanup.isolated_resources?.completed !== true ||
      original.inputs?.resources?.filter(r => r.id === "node-executable").length !== 1 || p.inputs.predecessor_sha256 !== (serialIncident ? digest(serialIncident) : gitIncident ? digest(gitIncident) : browserIncident ? digest(browserIncident) : revisionPriorInputs(original))) throw fail("revision_predecessor_invalid");
  if (stock.content_fingerprint !== p.prior_receipt_fingerprint || stock.dimensions?.historical_integrity !== "intact" || stock.dimensions?.safety !== original.outcome.safety ||
      stock.valid_deciding_evidence !== postPass) throw fail("revision_predecessor_stock_invalid");
  const c = p.commission;
  if (previousRevision ? !validReviewedRevisionAttempt(prior) ||
      (boundedV7 && authorizedShape && c.ordinal === 1 && p.authorization.grant_comment_id === prior.source_correction.commission.initial_authorization?.grant_comment_id) ||
      (boundedV7 && !authorizedShape ? !validGitRevisionEdge(prior.source_correction, p) ||
        (c.ordinal === 2 && !["root_family_id", "root_number", "root_attempt_id", "root_receipt_fingerprint"].every(k => c[k] === prior.source_correction.commission[k])) :
        usesFreshRevisionGrant(p) ? revisionCommissionIdentity(p) !== revisionCommissionIdentity(prior.source_correction) :
        !revisionFollows(p, prior.source_correction.commission.ordinal, revisionCommissionIdentity(prior.source_correction),
          [prior.source_correction.authorization.grant_comment_id], prior.source_correction.commission.maximum_invocations)) :
      c.ordinal !== 1 || c.root_family_id !== p.prior_family_id || c.root_number !== p.prior_number || c.root_attempt_id !== p.prior_attempt_id || c.root_receipt_fingerprint !== p.prior_receipt_fingerprint ||
      prior.source_correction?.authorization && p.authorization?.grant_comment_id === prior.source_correction.authorization.grant_comment_id) throw fail("revision_commission_lineage_invalid");
  if (digest(inputs) !== p.inputs.identity_sha256 || (browser ? inputs?.contract !== BROWSER_RUNTIME_INPUTS || !validCanonicalRuntimeInputs(inputs) : inputs?.contract !== "augnes.local-canonical-runtime-inputs.v1") || !sha(inputs.node?.location_fingerprint) ||
      inputs.node?.observation?.present !== true || !sha(inputs.node.observation.sha256) || !sha(inputs.headers?.location_fingerprint) ||
      !validNodeHeaders(inputs.headers?.observation)) throw fail("revision_inputs_invalid");
  const source = parse(p.source), focused = parse(p.focused);
  if (Object.hasOwn(focused, "whole_file_change") !== isWholeFileGitRevision(p)) throw fail("revision_whole_file_git_remedy_invalid");
  // Evidence bases are closed: omitting or mixing the prospective marker must
  // refuse, not route the same disclosure through a generic repair reader.
  if (Object.hasOwn(focused, "prospective") !== isProspectiveRequalification(p) ||
      isProspectiveRequalification(p) && Object.hasOwn(focused, "regression")) throw fail("revision_prospective_basis_invalid");
  const git = sourceGit;
  verifyInheritedSerialConnection(p,git);
  const delta = (a, b) => { const d = git(["diff", "--binary", "--full-index", "--no-ext-diff", "--no-textconv", a, b, "--"]); return { bytes: d.length, sha256: digest(d), paths: git(["diff", "--name-only", a, b, "--"]).toString().trim().split("\n").filter(Boolean).sort() }; };
  const initial = gitSuccessor ? p.commission.initial_accepted : p.accepted;
  for (const [a, b] of [[initial.head, p.head], [initial.base, p.base], [p.base, p.head], [prior.head, p.head]]) git(["merge-base", "--is-ancestor", a, b]);
  for (const t of [p, p.accepted]) if (git(["rev-parse", `${t.head}^{tree}`]).toString().trim() !== t.tree) throw fail("revision_source_identity_invalid");
  if (source.schema !== "augnes.local-canonical-reviewed-revision-source.v1" || source.basis !== "implementation_owner_not_independent_review" ||
      !revisionEqual(source.accepted_to_final, delta(initial.head, p.head)) || !revisionEqual(source.predecessor_to_final, delta(prior.head, p.head)) ||
      !revisionEqual(source.main_to_final, delta(p.base, p.head)) || !revisionTime(source.reviewed_at) || Date.parse(source.reviewed_at) <= Date.parse(completion.finished_at)) throw fail("revision_source_delta_invalid");
  const changedCode = source.predecessor_to_final.paths.filter(name => /\.(?:[cm]?[jt]sx?)$/u.test(name) || gitIncident && WEB_PLANNING_CLIENT_MODULES.has(name) || isMaterialSourceRevision(p) && /^apps\/web_planning\/src\/(?:client|[a-z-]+-client)\.js\.txt$/u.test(name));
  // Metadata-only replacement/touching and proof reformatting cannot buy a
  // second invocation. Full identities still bind admission and stock; material
  // input repair requires an actual consumed path or content change.
  const materialInputs = value => ({ node: { location: value.node.location_fingerprint, sha256: value.node.observation.sha256 },
    headers: { location: value.headers.location_fingerprint, sha256: value.headers.observation.content_sha256 } });
  if (previousRevision && digest(original.inputs.binding?.runtime_inputs) !== prior.source_correction.inputs.identity_sha256) throw fail("revision_prior_runtime_binding_invalid");
  const legacyNode = original.inputs.resources.find(r => r.id === "node-executable");
  if (browserIncident) {
    const probe = focused.consumers;
    if (!revisionEqual(focused.input_remedy_resources, ["browser-executable"]) || !revisionKeys(probe, ["phase", "logs", "installation"]) ||
        !Array.isArray(probe.logs) || !probe.logs.length || probe.logs.length > 8 || new Set(probe.logs.map(ref => ref.sha256)).size !== probe.logs.length)
      throw fail("revision_browser_remedy_invalid");
    const reference = probe.installation;
    if (!revisionKeys(reference, ["record", "field"]) || !Array.isArray(reference.field) || reference.field.length > 8 ||
        reference.field.some(k => typeof k !== "string" || !/^[a-z][a-z0-9_]{0,79}$/u.test(k)))
      throw fail("revision_browser_focused_installation_invalid");
    const witness = reference.field.reduce((v,k) => v && Object.hasOwn(v,k) ? v[k] : null, parse(reference.record));
    verifyBrowserRemedy(browserIncident, inputs.browser, probe.phase, probe.logs.map(ref => revisionArtifact(path.dirname(file), ref, 2 * 1024 * 1024)), witness);
  }
  const gitInputRemedy = gitIncident && isGitInputRevision(p)
    ? verifyGitInputRemedy(p, original, gitIncident, source, focused, {parse, git,
      privateBytes: (ref, maximum) => revisionArtifact(path.dirname(file), ref, maximum, true)}) : null;
  const changedInputs = browserIncident || gitInputRemedy ? true : previousRevision ? !revisionEqual(materialInputs(inputs), materialInputs(original.inputs.binding.runtime_inputs)) :
    inputs.node.location_fingerprint !== legacyNode.location_fingerprint || inputs.node.observation.sha256 !== legacyNode.before.sha256;
  if (!isProspectiveRequalification(p) && !changedCode.length && !changedInputs) throw fail("revision_material_remedy_required");
  if (gitSuccessor) verifyGitSourceRepair(p, prior, focused, { git, parse, bytes, completedAt: completion.finished_at, repositoryRoot });
  if (gitIncident && !gitInputRemedy) {
    if (!revisionEqual(focused.input_remedy_resources, []) || prior.head === p.head || prior.tree === p.tree ||
        !Array.isArray(focused.implicated_paths) || !focused.implicated_paths.some(name =>
          changedCode.includes(name) && !name.startsWith("scripts/") && git(["diff","--ignore-all-space","--ignore-blank-lines",prior.head,p.head,"--",name]).length))
      throw fail("revision_material_remedy_required");
    const red = parse(focused.regression?.before), green = parse(focused.regression?.after);
    const fixture = focused.regression?.path;
    if (!revisionPath(fixture) || !/\.mjs$/u.test(fixture) || !changedCode.includes(fixture)) throw fail("revision_git_regression_invalid");
    const fixtureHash = digest(git(["show",`${p.head}:${fixture}`]));
    const modules = focused.implicated_paths.filter(name => !name.startsWith("scripts/"));
    if (!modules.length || typeof green.command !== "string" || !green.command.trim() || green.command.length > 2000 ||
        !focused.commands?.some(c => c.command === green.command && c.tested_source_head === p.head))
      throw fail("revision_git_regression_invalid");
    for (const [witness, head, code] of [[red,prior.head,1],[green,p.head,0]]) {
      if (witness.head !== head || witness.tested_source_head !== head || !revisionEqual(witness.modules, modules.map(name => ({path:name,sha256:digest(git(["show", `${head}:${name}`]))}))) ||
          witness.fixture_sha256 !== fixtureHash || !sha(witness.environment) || witness.environment !== red.environment ||
          witness.node_version !== HISTORICAL_REVISION_NODE_VERSION || witness.command !== green.command ||
          witness.result.exit_code !== code || witness.result.timed_out !== false || witness.result.cancelled !== false ||
          witness.result.cleanup_completed !== true || witness.result.remaining_owned_processes !== 0 || witness.result.termination_reason !== "natural_exit" ||
          witness.result.exit_observed !== true || witness.result.streams_closed !== true || !revisionTime(witness.finished_at))
        throw fail("revision_git_regression_invalid");
      if (!revisionArtifact(path.dirname(file),witness.stdout,2*1024*1024).length) throw fail("revision_git_regression_invalid");
    }
    if (red.stdout.sha256 === green.stdout.sha256 || Date.parse(red.finished_at) <= Date.parse(completion.finished_at) || Date.parse(green.finished_at) <= Date.parse(red.finished_at) ||
        Date.parse(green.finished_at) > Date.parse(focused.finished_at)) throw fail("revision_git_regression_invalid");
  }
  if (inputInvalidation || dependencySafety) {
    const affected = [...new Set([original.inputs.first_fault, ...original.inputs.secondary_faults].map(f => f.resource))].sort();
    const runtimeAffected = affected.filter(id => ["node-executable", "node-headers"].includes(id));
    const dependenciesAffected = affected.filter(id => id.startsWith("dependencies-"));
    if (!revisionEqual(focused.input_remedy_resources, affected) || runtimeAffected.some(id => {
      const role = id === "node-executable" ? "node" : "headers", resource = original.inputs.resources.find(r => r.id === id);
      const before = { location: resource.location_fingerprint, sha256: role === "node" ? resource.before.sha256 : resource.before.content_sha256 };
      return !changedInputs || revisionEqual(before, materialInputs(inputs)[role]);
    }) || (dependenciesAffected.length && (!changedCode.length || !Array.isArray(focused.implicated_paths) || !focused.implicated_paths.length)))
      throw fail("revision_input_remedy_required");
    if (dependencySafety && (!changedCode.includes("scripts/local-canonical-inputs.mjs") ||
        !focused.implicated_paths.includes("scripts/local-canonical-inputs.mjs") || !Array.isArray(focused.prospective_dependencies) ||
        !revisionEqual(focused.prospective_dependencies.map(v => v.phase_id).sort(), dependenciesAffected) ||
        focused.prospective_dependencies.some(v => v.contract !== PREPARED_DEPENDENCY_CONTRACT || !preparedDependencyIdentity(v))))
      throw fail("revision_prospective_dependencies_required");
  }
  // Locks and pinned package declarations are stable execution inputs for this
  // continuation; normal npm preparation produces dependencies separately.
  const pinnedPaths = ["package.json", "package-lock.json", "apps/augnes_apps/package.json", "apps/augnes_apps/package-lock.json",
    "apps/web_planning/package.json", "apps/web_planning/package-lock.json", ".node-version", ".nvmrc"];
  if (git(["diff", "--name-only", boundedV7 || serial || isSingleUseGitInputRevision(p) ? prior.head : initial.head, p.head, "--", ...pinnedPaths]).length) throw fail("revision_pinned_inputs_changed");
  if (focused.schema !== "augnes.local-canonical-reviewed-revision-focused.v1" || focused.basis !== "implementation_owner_not_independent_review" ||
      focused.predecessor_receipt_fingerprint !== p.prior_receipt_fingerprint || focused.runtime_inputs_sha256 !== p.inputs.identity_sha256 ||
      !revisionTime(focused.finished_at) || Date.parse(focused.finished_at) <= Date.parse(completion.finished_at) ||
      typeof focused.remedy !== "string" || focused.remedy.length < 20 || focused.remedy.length > 4000 ||
      !Array.isArray(focused.implicated_paths) || !focused.implicated_paths.every(revisionPath) ||
      !focused.implicated_paths.every(name => changedCode.includes(name)) || (!isProspectiveRequalification(p) && !focused.implicated_paths.length && !changedInputs) ||
      !Array.isArray(focused.source_files) || !focused.source_files.length || focused.source_files.length > 128 ||
      new Set(focused.source_files.map(f => f.path)).size !== focused.source_files.length ||
      focused.source_files.some(f => {
        if (!revisionPath(f.path) || !sha(f.sha256) || !Number.isSafeInteger(f.byte_size) || f.byte_size < 0) return true;
        const blob = git(["show", `${p.head}:${f.path}`]);
        return blob.length !== f.byte_size || digest(blob) !== f.sha256;
      }) ||
      focused.implicated_paths.some(name => !focused.source_files.some(f => f.path === name)) ||
      !Array.isArray(focused.commands) || !focused.commands.length || focused.commands.length > 32 || focused.commands.some(c =>
        typeof c.command !== "string" || !c.command.length || c.command.length > 2000 || c.result?.exit_code !== 0 || c.result.timed_out !== false ||
        c.result.cancelled !== false || c.result.cleanup_completed !== true || c.result.remaining_owned_processes !== 0 ||
        c.result.exit_observed !== true || c.result.streams_closed !== true || c.result.termination_reason !== "natural_exit")) throw fail("revision_focused_remedy_invalid");
  const materialSource = isMaterialSourceRevision(p) ? verifyGitSourceRepair(p,prior,focused,{git,parse,bytes,completedAt:completion.finished_at,original,stock,completion,repositoryRoot}) : null;
  const prospective = isProspectiveRequalification(p) ? verifyProspectiveRequalification(p,prior,focused,
    {git,parse,bytes,completedAt:completion.finished_at,original,stock,completion,repositoryRoot}) : null;
  let testedFinalSource = false;
  for (const command of focused.commands) {
    const record = parse(command.record);
    if (!revisionEqual(record.result ?? record, command.result) || !revisionRef(command.stdout)) throw fail("revision_focused_original_invalid");
    revisionArtifact(path.dirname(file), command.stdout, 2 * 1024 * 1024);
    if ((successor || gitIncident || gitSuccessor || boundedV7 || serial) && (command.tested_source_head === p.head ||
        materialSource && revisionEqual(command.record,focused.regression.after) && command.tested_source_head === materialSource)) {
      if (record.tested_source_head !== command.tested_source_head || record.command !== command.command || !revisionTime(record.finished_at) ||
          Date.parse(record.finished_at) <= Date.parse(completion.finished_at) || Date.parse(record.finished_at) > Date.parse(focused.finished_at))
        throw fail("revision_focused_remedy_invalid");
      testedFinalSource = true;
    }
  }
  if ((gitIncident || gitSuccessor || boundedV7 || serial) && !testedFinalSource) throw fail("revision_focused_remedy_invalid");
  if (boundedV7 && (changedInputs || !revisionEqual(focused.input_remedy_resources, []) ||
      !prospective && !focused.implicated_paths.some(name => /^@@ /mu.test(git(["diff", "--no-ext-diff", "--no-textconv", "--ignore-all-space",
        "--ignore-blank-lines", prior.head, p.head, "--", name]).toString()))))
    throw fail("revision_material_remedy_required");
  if (boundedV7 && !materialSource && !prospective) verifyGitSourceRepair(p, prior, focused, { git, parse, bytes, completedAt: completion.finished_at, retainedBefore, postPass, acquisition: !!acquisitionIncident });
  if (successor && (!testedFinalSource || !revisionEqual(focused.input_remedy_resources, []) ||
      !git(["diff", "--ignore-all-space", "--ignore-blank-lines", "--no-ext-diff", "--no-textconv", prior.head, p.head, "--", ...focused.implicated_paths]).length))
    throw fail("revision_focused_remedy_invalid");
  if (previousRevision && ((inputInvalidation || externalSettlement || retainedBefore || postPass ? focused.failed_phase !== null : !original.phases?.some(phase => phase.id === focused.failed_phase && phase.status === "failure")) ||
      typeof focused.diagnosis !== "string" || focused.diagnosis.length < 20 || focused.diagnosis.length > 4000)) throw fail("revision_failure_remedy_required");
  if (serial) verifySerialAggregateRemedy(p,prior,focused,{parse,bytes,git});
  if (serial && (changedInputs || !revisionEqual(focused.input_remedy_resources, []) ||
      !["scripts/project-experience-serial-budget.mjs","scripts/run-canonical-test-suite.mjs","scripts/run-local-canonical-verification.mjs"].every(name => focused.implicated_paths.includes(name)) ||
      focused.serial_envelope_sha256 !== PROJECT_EXPERIENCE_COMMITMENT || focused.failed_phase !== "e2e-project-experience"))
    throw fail("serial_focused_contract_invalid");
  const integrationBudget = usesGeneratedStockWitness(p) ? parse(focused.regression.after) : null;
  return { serialIncident, original, prior, completion, stock, inputs, source, focused, dependencySafety, externalSettlement, browserIncident, postPass, acquisitionIncident, prospective,
    stockVerifier:stockVerifierEvidence(p)?parse(focused.regression.after):null,
    integrationBudget, identityBudget: identityBudgetEvidence(p) ? parse(focused.regression.after) : null,
    selectiveWorkload: selectiveFixtureWorkloadEvidence(p) ? parse(focused.regression.after) : null, preparedEligibility: requiresPreparedEligibility(p),
    generatedStockBrowser: generatedStockEvidence(p) || requiresPreparedEligibility(p) ? integrationBudget.after.web_dependencies : null,
    retainedObservation: retainedBefore && JSON.parse(bytes(parse(focused.regression.after).stdout)) };
}
