import { readProjectWorkBindingV01, projectBoundRequestIdentityV01 } from "./project-work-binding";
import { isHistoricalProjectSelectionRevision } from "@/lib/vnext/project-selection";
import type { ProjectSelectionRevision } from "@/lib/vnext/project-selection";
import { readProjectWorkPacketHistoryV01 } from "./project-work-packet-history";
import { statelessMandatoryEntries } from "../stateless-work";
import { assertStatelessUnsettledAdmission, statelessUnresolvedEntries } from "./stateless-review-disposition";
import { assertExpectedPacketDirection, effectiveDirection, readPacketDirectionInterpretation } from "../persistence/project-direction-store";
import { PROSPECTIVE_INPUT, SELECTED_SOURCE_INSPECTION } from "../prospective-agenda";
import { SELECTED_SOURCE_RESULT } from "../native-host/selected-source-inspection-adapter";
import { isOrdinarySuccessorRevisionV01, inspectOrdinarySuccessorRevisionV01, ordinarySuccessorRevisionMaterialV01, ordinarySuccessorRevisionIdempotencyKeyV01 } from "./authored-successor-revision";
import { RETRY_INSPECTION_OUTLOOK_V02, retryInspectionOutlookVersion, retryInspectionProjectionItemsV01, retryInspectionResultContextV01, type RetryInspectionOutlookVersion } from "../retry-inspection-outlook";
import { AUTHORED_SUCCESSOR_TASK_V01, AUTHORED_SUCCESSOR_REVALIDATION_V01, AUTHORED_SUCCESSOR_CONTEXT_V01, DURABLE_AUTHORED_WORK_V01, type ProjectWorkInitializationV01 } from "@/types/vnext/project-work-initialization";
import { buildSelectedWorkSourceEntry, compareSelectedWorkSources, normalizeNativeSelectedWorkSources, SelectedWorkSourceError } from "@/lib/intake/selected-work-source-comparison";
import { REVIEWED_OUTCOME_SOURCE_V01, type SelectedWorkSourceSelection, type ReviewedOutcomeSourceRefV01 } from "@/types/vnext/project-work-revision";
import { assertReviewedOutcomeSelectionV01, readReviewedOutcomeReuseV01 } from "@/lib/vnext/persistence/reviewed-outcome-source";
import { reviewedOutcomeSourceRef, readSelectedWorkSources, selectedWorkSourceInput } from "@/lib/intake/selected-work-source-comparison";
import { VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01 } from "./persisted-semantic-context-compiler";
import type Database from "better-sqlite3";
import { VNEXT_OPERATOR_PILOT_LATER_PACKET_TTL_MS_V01 } from "./operator-pilot-semantic-transition";
import { hasUnsettledAutonomyRunLedgerRecords, listAutonomyRunLedgerRecords } from "@/lib/autonomy/runner-ledger";
import { AuthoredSuccessorTaskErrorV01, equalSuccessorV01 as equal, normalizeAuthoredSuccessorTaskV01,
  readAuthoredSuccessorDefinitionV01, requireSuccessorV01 as check, successorDigestV01 as digest,
  type AuthoredSuccessorTaskDefinitionV01 } from "@/lib/vnext/authored-successor-task";
import { canonicalizeProtocolValueV01, parseStrictIsoTimestampV01 } from "@/lib/vnext/protocol-primitives";
import { buildTaskContextPacketV01, validateTaskContextPacketV01, TaskContextPacketBudgetErrorV01 } from "@/lib/vnext/task-context-packet";
import { insertVNextCoreRecordV01 } from "@/lib/vnext/persistence/durable-semantic-store";
import { readCanonicalProjectWithRootV01 } from "@/lib/vnext/persistence/project-identity-registry";
import { readActiveProjectSelectionV01 } from "@/lib/vnext/persistence/project-lifecycle-registry";
import { admitVNextLocalOperatorMutationInsideTransactionV01, readVNextLocalOperatorSessionHistoryV01,
  type VNextLocalOperatorPilotConfigV01, type VNextLocalOperatorSessionCredentialV01,
  type VNextLocalOperatorSecretSourceV01 } from "./local-operator-session";
import { readVNextLocalRuntimeClockNowV01, type VNextLocalRuntimeClockV01 } from "./local-runtime-clock";
import { readProjectRunResultSourceBindingV01 } from "./project-run-result-read-model";
import { admitPersistedHostTaskContextPacketV01, inspectPersistedHostProjectRootV01, buildPersistedHostProjectRootScopeRefV01 } from "./direct-native-host-round-trip";
import { inspectVNextOperatorPilotPacketLineageV01, projectVNextOperatorPilotContinuityV01, type VNextOperatorPilotPacketLineageInspectionV01 } from "./operator-pilot-project-continuity";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import { buildTaskStartGuideBriefCodexProjectionV02 } from "@/lib/vnext/guide-brief/project-guide-brief";
import { fingerprintNativeHostPhysicalRootIdentityV01 } from "@/lib/vnext/native-host/project-root-identity";
import { createCodexScopedTaskV01, inspectCodexScopedTaskSourceV01 } from "@/lib/vnext/native-host/codex-scoped-task";
import { readProjectWorkInitializationV01 } from "./project-work-initialization";
import { normalizeInitialProjectWorkDefinitionV01, workDefinitionNonGoalGaps } from "./initial-project-work-context";
import { STATELESS_WORK } from "../stateless-work";

const ACTION = "define_authored_successor_task";
const MATERIAL = `${AUTHORED_SUCCESSOR_TASK_V01}:source`;
export type ResultWorkBindingV01 = Pick<DefineAuthoredSuccessorTaskRequestV01,
  "expected_current_packet_id" | "expected_current_packet_fingerprint" | "expected_latest_receipt_id" |
  "expected_latest_receipt_fingerprint" | "expected_active_selection_revision" | "expected_root_fingerprint" | "expected_project_work_binding">;

/** Read the current settled predecessor. This does not make a preparation current. */
function isSettledInspectionResult(r: ReturnType<typeof readProjectRunResultSourceBindingV01>) {
  const grant = r.run?.metadata.bounded_automation_grant as { work_operation_profile?: string } | undefined;
  return r.packet?.compatibility.source_contracts.includes(SELECTED_SOURCE_INSPECTION) === true &&
    grant?.work_operation_profile === SELECTED_SOURCE_INSPECTION && r.run?.status === "needs_review" &&
    r.receipt.execution.status === "completed";
}

export function readResultWorkPreparationV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; receipt_id: string; clock?: VNextLocalRuntimeClockV01;
}) {
  const r = readProjectRunResultSourceBindingV01(db, { ...input.config, receipt_id: input.receipt_id });
  // The handle and its currentness describe the same observation. A later
  // save must still re-evaluate both at its own mutation admission.
  const at = readVNextLocalRuntimeClockNowV01(input.clock, "successor_result_preparation");
  const initialization = readProjectWorkInitializationV01(db, input.config, { evaluated_at: at });
  const continuity = projectVNextOperatorPilotContinuityV01(db, { config: input.config, clock: { now: () => at } });
  const roots = r.receipt.source_refs.filter(v => v.ref_type === "project_root_scope");
  check(r.packet && r.run && roots.length === 1 && roots[0]!.source_ref &&
    initialization.project_work_binding != null &&
    initialization.current_packet?.packet_id === r.packet.packet_id &&
    initialization.current_packet.packet_fingerprint === r.packet.integrity.fingerprint &&
    ["fresh", "expired"].includes(continuity.packet_currentness) && (r.run.status === "completed" || isSettledInspectionResult(r)) && r.receipt.execution.status === "completed" &&
    r.run.metadata.terminal_receipt_persisted === true && r.run.metadata.reconciliation_required === false &&
    listAutonomyRunLedgerRecords({ db, scope: input.config.project_id, limit: 1 })[0]?.run_id === r.run.run_id,
  "preparation_unavailable");
  const binding: ResultWorkBindingV01 = {
    expected_current_packet_id: r.packet.packet_id, expected_current_packet_fingerprint: r.packet.integrity.fingerprint,
    expected_latest_receipt_id: r.receipt.receipt_id, expected_latest_receipt_fingerprint: r.receipt.integrity.fingerprint,
    expected_project_work_binding: initialization.project_work_binding!,
    expected_active_selection_revision: initialization.active_selection_revision, expected_root_fingerprint: roots[0]!.source_ref!,
  };
  const reviewed_outcome = readReviewedOutcomeReuseV01(db, { ...input.config, packet: r.packet, receipt: r.receipt, assessment: r.criterion_assessment });
  return { initialization, binding, result_source: buildResultWorkSourceV01(r), reviewed_outcome };
}

export function buildResultWorkSourceV01(r: ReturnType<typeof readProjectRunResultSourceBindingV01>) {
  if (!r.packet) return null;
  // The receipt records a report, not verification of the report's prose.
  // Whole-note limits apply; a long report is never silently truncated.
  try {
    let preparationReport: { version?: string; agenda_ref?: string; observations?: unknown[] } | null = null;
    try { preparationReport = JSON.parse(r.receipt.result_summary.summary); } catch { /* Ordinary prose report. */ }
    return buildSelectedWorkSourceEntry(r.packet, {
      source: `${r.receipt.receipt_id} ${r.receipt.integrity.fingerprint}`, observed_at: r.receipt.recorded_at,
      provenance: "imported_unverified", label: "Unclassified / needs review",
      text: isSettledInspectionResult(r) && preparationReport?.version === SELECTED_SOURCE_RESULT
        ? canonicalizeProtocolValueV01({ profile: PROSPECTIVE_INPUT, kind: "inspection_result", agenda_ref: preparationReport.agenda_ref,
          receipt_id: r.receipt.receipt_id, receipt_fingerprint: r.receipt.integrity.fingerprint, observations: preparationReport.observations })
        : `Recorded execution: ${r.receipt.execution.status}; verification: ${r.receipt.verification.status}.\nHost report (not independently verified): ${r.receipt.result_summary.summary}${retryInspectionResultContextV01(r.packet)}`,
    });
  } catch (error) {
    if (!(error instanceof SelectedWorkSourceError)) throw error;
    // The reviewer can select a bounded attributed excerpt instead.
    return null;
  }
}

export function compareResultWorkSourcesV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; binding: ResultWorkBindingV01; notes: unknown[]; clock?: VNextLocalRuntimeClockV01;
}) {
  const current = readResultWorkPreparationV01(db, { ...input, receipt_id: input.binding.expected_latest_receipt_id });
  check(equal(projectBoundRequestIdentityV01(current.binding), projectBoundRequestIdentityV01(input.binding)), "preparation_changed");
  const r = readProjectRunResultSourceBindingV01(db, { ...input.config, receipt_id: input.binding.expected_latest_receipt_id });
  return compareSelectedWorkSources(r.packet!, input.notes.flatMap(note => {
    if (note && typeof note === "object" && "saved_source_id" in note) {
      check(equal(Object.keys(note), ["saved_source_id"]), "source_selection_invalid");
      const entries = readSelectedWorkSources(r.packet!);
      const selected = entries.find(e => e.entry_id === note.saved_source_id);
      check(selected, "source_selection_invalid");
      const review = reviewedOutcomeSourceRef(selected);
      return review ? entries.filter(e => reviewedOutcomeSourceRef(e)?.record_id === review.record_id) : [selected];
    }
    if (note && typeof note === "object" && "reviewed_outcome_ref" in note) {
      check(equal(Object.keys(note), ["reviewed_outcome_ref"]) && current.reviewed_outcome.status === "available" &&
        equal((note as { reviewed_outcome_ref: ReviewedOutcomeSourceRefV01 }).reviewed_outcome_ref, current.reviewed_outcome.binding), "reviewed_outcome_changed");
      return current.reviewed_outcome.entries;
    }
    return [buildSelectedWorkSourceEntry(input.config, note)];
  }));
}

export function previewResultWorkV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; session_id: string; binding: ResultWorkBindingV01; definition: unknown;
  selected_sources: DefineAuthoredSuccessorTaskRequestV01["selected_sources"]; clock?: VNextLocalRuntimeClockV01;
  include_compiled_packet?: true;
}) {
  const at = readVNextLocalRuntimeClockNowV01(input.clock, "successor_packet_preview");
  const before = readResultWorkPreparationV01(db, { ...input, clock: { now: () => at }, receipt_id: input.binding.expected_latest_receipt_id });
  check(equal(projectBoundRequestIdentityV01(before.binding), projectBoundRequestIdentityV01(input.binding)) && input.selected_sources, "preparation_changed");
  check(input.definition && typeof input.definition === "object" && !Array.isArray(input.definition) &&
    equal(Object.keys(input.definition).sort(), ["goal", "non_goals", "success_criteria"]), "definition_fields");
  const d = normalizeInitialProjectWorkDefinitionV01(input.definition as { goal: unknown; success_criteria: unknown; non_goals: unknown });
  const request = parseRequest({ action: ACTION, ...input.binding, expected_direction_ref: effectiveDirection(db, input.config, at)?.ref ?? null, selected_sources: input.selected_sources,
    definition: { objective: d.goal, checks: d.success_criteria.map((criterion, index) => ({ check_id: `criterion_${index + 1}`, criterion })),
      stop_conditions: d.non_goals, materials: [], approved_instruction_hashes: [] } });
  const predecessor = source(db, input.config, request, { latest: true });
  const rootRef = buildPersistedHostProjectRootScopeRefV01({ project_id: input.config.project_id,
    root_fingerprint: request.expected_root_fingerprint, evaluated_at: at });
  const physicalRootFingerprint = predecessor.run?.metadata.root_physical_identity_fingerprint;
  check(typeof physicalRootFingerprint === "string" && /^sha256:[a-f0-9]{64}$/u.test(physicalRootFingerprint), "local_predecessor_binding");
  // Compile the whole prospective packet, including repeated request material
  // and inherited lineage. Note-array admission alone cannot establish this.
  // Use the current root owner's canonical representation, including its
  // compatibility namespace even when the historical receipt omitted it.
  // Preview uses the settled root binding and current authenticated session;
  // save still re-inspects the physical root and all live state in its transaction.
  const built = build({ prior: predecessor.packet, receipt: predecessor.receipt, operator_id: input.config.operator_id, at,
    material: { request, work_lifetime: DURABLE_AUTHORED_WORK_V01, source_root_ref: rootRef,
      physical_root_fingerprint: physicalRootFingerprint, session_id: input.session_id } });
  check(validateTaskContextPacketV01(built.packet, { evaluated_at: at }).status === "valid", "packet_invalid");
  materialFrom(built.packet);
  return { request, before: before.initialization.current_work, after: d,
    sources_before: before.initialization.selected_source_context ?? [], sources_after: request.selected_sources!.selected_source_context,
    omitted_sources: request.selected_sources!.omitted_sources, writes: 0 as const,
    ...(input.include_compiled_packet ? { compiled_packet: built.packet } : {}) };
}
export interface DefineAuthoredSuccessorTaskRequestV01 {
  action: typeof ACTION;
  expected_current_packet_id: string;
  expected_current_packet_fingerprint: string;
  expected_latest_receipt_id: string;
  expected_latest_receipt_fingerprint: string;
  expected_active_selection_revision: ProjectSelectionRevision | null;
  expected_project_work_binding?: string;
  expected_root_fingerprint: string;
  expected_direction_ref?: string | null;
  definition: AuthoredSuccessorTaskDefinitionV01;
  /** Explicit ordinary preparation; incompatible with the scoped read-only profile. */
  selected_sources?: SelectedWorkSourceSelection & { omitted_sources: Array<{ source_binding: string; reason: string }> };
  /** Explicit authenticated authorship only; not a packet refresh or grant. */
  revalidation?: { profile: typeof AUTHORED_SUCCESSOR_REVALIDATION_V01; expires_at: string };
}
interface SourceMaterial {
  work_lifetime?: typeof DURABLE_AUTHORED_WORK_V01;
  request: DefineAuthoredSuccessorTaskRequestV01;
  source_root_ref: ExternalRefV01;
  physical_root_fingerprint: string;
  session_id: string;
}
export interface AuthoredSuccessorPacketLineageV01 {
  lineage_kind: "authored_successor_task";
  prepared_from_result?: ProjectWorkInitializationV01["prepared_from_result"];
  packet: TaskContextPacketV01;
  prior_packet: { packet_id: string; packet_fingerprint: string };
  inherited_context_current: boolean;
  projection_current: boolean;
  source_transition_receipt: null;
  successor_definition_ref: ExternalRefV01;
  operator_action_ref: ExternalRefV01;
  immediate_prior_packet_ref: ExternalRefV01;
  predecessor_receipt_ref: ExternalRefV01;
}
function parseRequest(value: unknown): DefineAuthoredSuccessorTaskRequestV01 {
  check(value && typeof value === "object" && !Array.isArray(value), "request_invalid");
  const r = value as DefineAuthoredSuccessorTaskRequestV01;
  check(equal(Object.keys(r).sort(), ["action", "definition", "expected_active_selection_revision", "expected_current_packet_fingerprint",
    "expected_current_packet_id", "expected_latest_receipt_fingerprint", "expected_latest_receipt_id", "expected_root_fingerprint", ...(r.expected_project_work_binding !== undefined ? ["expected_project_work_binding"] : []), ...(r.expected_direction_ref !== undefined ? ["expected_direction_ref"] : []), ...(r.revalidation !== undefined ? ["revalidation"] : []), ...(r.selected_sources !== undefined ? ["selected_sources"] : [])].sort()), "request_fields");
  check(r.expected_direction_ref === undefined || r.expected_direction_ref === null || /^sha256:[a-f0-9]{64}$/u.test(r.expected_direction_ref), "direction_binding_invalid");
  check(r.expected_project_work_binding === undefined || (typeof r.expected_project_work_binding === "string" && /^sha256:[a-f0-9]{64}$/u.test(r.expected_project_work_binding)), "project_binding_invalid");
  check(r.action === ACTION && (isHistoricalProjectSelectionRevision(r.expected_active_selection_revision) || (r.expected_project_work_binding !== undefined && r.expected_active_selection_revision === null)) &&
    /^task-context-packet:[a-f0-9]+$/u.test(r.expected_current_packet_id) && /^run-receipt:[a-f0-9]+$/u.test(r.expected_latest_receipt_id) &&
    [r.expected_current_packet_fingerprint, r.expected_latest_receipt_fingerprint, r.expected_root_fingerprint].every(v => /^sha256:[a-f0-9]{64}$/u.test(v)), "request_binding");
  if (r.revalidation !== undefined) check(r.revalidation &&
    equal(Object.keys(r.revalidation).sort(), ["expires_at", "profile"]) &&
    r.revalidation.profile === AUTHORED_SUCCESSOR_REVALIDATION_V01 &&
    typeof r.revalidation.expires_at === "string" && parseStrictIsoTimestampV01(r.revalidation.expires_at) !== null, "revalidation_invalid");
  if (r.selected_sources !== undefined) {
    const s = r.selected_sources;
    check(!r.revalidation && s && equal(Object.keys(s).sort(), ["expected_source_comparison", "omitted_sources", "selected_source_context"]) &&
      /^sha256:[a-f0-9]{64}$/u.test(s.expected_source_comparison) && Array.isArray(s.omitted_sources) && s.omitted_sources.length <= 8 &&
      s.omitted_sources.every(row => row && equal(Object.keys(row).sort(), ["reason", "source_binding"]) &&
        /^sha256:[a-f0-9]{64}$/u.test(row.source_binding) && typeof row.reason === "string" && row.reason.trim().length > 0 &&
        [...row.reason].length <= 500 && !/[\u0000-\u001f\u007f]/u.test(row.reason)), "source_selection_invalid");
  }
  return { ...structuredClone(r), definition: normalizeAuthoredSuccessorTaskV01(r.definition, r.selected_sources !== undefined) };
}
function ref(type: string, id: string, fingerprint: string, at: string, trust: ExternalRefV01["trust_class"] = "direct_local_observation"): ExternalRefV01 {
  return { ref_version: "external_ref.v0.1", ref_type: type, external_id: id, source_ref: fingerprint,
    observed_at: at, trust_class: trust, compatibility_namespace: AUTHORED_SUCCESSOR_TASK_V01 };
}
function source(db: Database.Database, config: VNextLocalOperatorPilotConfigV01, request: DefineAuthoredSuccessorTaskRequestV01,
  review: { latest?: boolean; selected_at?: string } = {}) {
  const r = readProjectRunResultSourceBindingV01(db, { ...config, receipt_id: request.expected_latest_receipt_id });
  check(r.packet && r.receipt.integrity.fingerprint === request.expected_latest_receipt_fingerprint &&
    r.packet.packet_id === request.expected_current_packet_id && r.packet.integrity.fingerprint === request.expected_current_packet_fingerprint &&
    (!r.run || ((r.run.status === r.receipt.execution.status || (request.selected_sources && isSettledInspectionResult(r))) && r.run.metadata.reconciliation_required === false &&
      r.run.metadata.terminal_receipt_persisted === true)) &&
    (r.receipt.execution.status === "completed" || (request.revalidation && r.receipt.execution.status === "failed")) &&
    r.receipt.source_refs.some(v => v.ref_type === "project_root_scope" && v.source_ref === request.expected_root_fingerprint), "predecessor_unsettled_or_mismatched");
  if (request.revalidation) {
    const priorDefinition = readAuthoredSuccessorDefinitionV01(r.packet);
    check(equal(priorDefinition.materials, request.definition.materials) &&
      equal(priorDefinition.approved_instruction_hashes, request.definition.approved_instruction_hashes), "reviewed_inputs_changed");
  }
  let omittedSources: NonNullable<ProjectWorkInitializationV01["prepared_from_result"]>["omitted_sources"] = [];
  if (request.selected_sources) {
    const selection = request.selected_sources;
    const comparison = compareSelectedWorkSources(r.packet, selection.selected_source_context);
    check(comparison.fingerprint === selection.expected_source_comparison, "source_comparison_changed");
    check(equal([...selection.omitted_sources.map(row => row.source_binding)].sort(),
      comparison.unselected_previous.map(row => row.source_ref!).sort()), "source_omissions_invalid");
    omittedSources = selection.omitted_sources.map(row => {
      const note = comparison.unselected_previous.find(entry => entry.source_ref === row.source_binding)!;
      const name = selectedWorkSourceInput(note).source;
      switch (note.compatibility_source_ref?.ref_type) {
        case "reviewed_outcome_expectation": return { ...row, source: `Historical forecast (${name})` };
        case "reviewed_outcome_report": return { ...row, source: `Reviewed outcome report (${name})` };
        default: return { ...row, source: name };
      }
    });
    assertReviewedOutcomeSelectionV01(db, { ...config, packet: r.packet, receipt: r.receipt, assessment: r.criterion_assessment,
      entries: comparison.entries, ...review });
  }
  return { ...r, packet: r.packet, run: r.run, omittedSources };
}
function assertNewLifetime(request: DefineAuthoredSuccessorTaskRequestV01, at: string, sessionExpiresAt?: string): void {
  if (!request.revalidation) return;
  const expires = parseStrictIsoTimestampV01(request.revalidation.expires_at), now = parseStrictIsoTimestampV01(at);
  check(expires !== null && now !== null && expires > now && expires - now <= VNEXT_OPERATOR_PILOT_LATER_PACKET_TTL_MS_V01 &&
    (!sessionExpiresAt || expires <= Date.parse(sessionExpiresAt)), "lifetime_invalid");
}
function assertRevalidatedHistoryCurrent(db: Database.Database, config: VNextLocalOperatorPilotConfigV01,
  request: DefineAuthoredSuccessorTaskRequestV01, at: string) {
  const lineage = inspectVNextOperatorPilotPacketLineageV01(db, { config,
    packet_id: request.expected_current_packet_id, packet_fingerprint: request.expected_current_packet_fingerprint });
  // Evaluate NOW, preserving every independent error. Only the predecessor
  // envelope's expiry may be historical; it is never executable admission.
  const validation = validateTaskContextPacketV01(lineage.packet, { evaluated_at: at });
  check(validation.errors.every(e => e.code === "packet_expired") && lineage.projection_current, "historical_context_stale_or_invalid");
  const continuity = projectVNextOperatorPilotContinuityV01(db, { config, clock: { now: () => at } });
  check(continuity.latest_compiled_packet?.packet_id === request.expected_current_packet_id &&
    continuity.latest_compiled_packet.packet_fingerprint === request.expected_current_packet_fingerprint &&
    ["fresh", "expired"].includes(continuity.packet_currentness), "current_packet_changed");
  return lineage;
}
function build(input: Parameters<typeof buildUnchecked>[0]) {
  try { return buildUnchecked(input); }
  catch (error) {
    if (error instanceof TaskContextPacketBudgetErrorV01) throw new AuthoredSuccessorTaskErrorV01(
      `successor_task_packet_${error.budget}_exceeded`, error.diagnostic);
    throw error;
  }
}
function buildUnchecked(input: { prior: TaskContextPacketV01; receipt: ReturnType<typeof source>["receipt"];
  material: SourceMaterial; operator_id: string; at: string; outlook_version?: RetryInspectionOutlookVersion | null }) {
  const { prior, receipt, material, at } = input, definition = material.request.definition;
  const selected = material.request.selected_sources
    ? normalizeNativeSelectedWorkSources(prior, material.request.selected_sources.selected_source_context) : [];
  const outlookVersion = input.outlook_version === undefined ? RETRY_INSPECTION_OUTLOOK_V02 : input.outlook_version;
  const outlookItems = retryInspectionProjectionItemsV01(selected, at, outlookVersion);
  const fingerprint = digest({ compiler: AUTHORED_SUCCESSOR_TASK_V01, workspace: prior.workspace_id, project: prior.project_id, material });
  const definitionRef = ref("authored_successor_task", `successor-task:${fingerprint.slice(7, 31)}`, fingerprint, at, "user_declaration");
  const priorRef = ref("task_context_packet", prior.packet_id, prior.integrity.fingerprint, prior.generated_at);
  const receiptRef = ref("run_receipt", receipt.receipt_id, receipt.integrity.fingerprint, receipt.recorded_at);
  const operatorRef = ref("local_operator_session_action", material.session_id,
    digest({ action: ACTION, operator_id: input.operator_id, material, at }), at);
  const refs = [definitionRef, operatorRef, priorRef, receiptRef, material.source_root_ref];
  const currentness = { status: "fresh" as const, as_of: at, basis: "Authenticated explicit successor task; no execution or semantic acceptance authority.", source_ref: definitionRef };
  const entries = [
    { entry_id: AUTHORED_SUCCESSOR_TASK_V01, entry_kind: "work_ref" as const, source_ref: fingerprint, external_ref: definitionRef,
      why_included: material.request.selected_sources ? "Explicit next-work definition. Selected notes remain attributed working context, not verified facts or instructions." : "Current instructions are packet.task only. task_data files are comparison inputs; historical_material files are excluded from worker material.",
      bounded_summary: canonicalizeProtocolValueV01(definition), trust_class: "user_declaration" as const, currentness, compatibility_source_ref: operatorRef },
    { entry_id: MATERIAL, entry_kind: "source_ref" as const, source_ref: digest(material), external_ref: priorRef,
      why_included: "Exact authored request and source lineage, not additional task instructions or an execution grant.",
      bounded_summary: canonicalizeProtocolValueV01(material), trust_class: "direct_local_observation" as const, currentness, compatibility_source_ref: definitionRef },
    { entry_id: `successor-predecessor:${receipt.receipt_id}`, entry_kind: "evidence_ref" as const, source_ref: receipt.integrity.fingerprint, external_ref: receiptRef,
      why_included: "Retains the latest settled result as evidence without accepting its proposal or repeating its task.",
      bounded_summary: `${material.request.revalidation || receipt.compatibility.source_contracts.includes(STATELESS_WORK) ? "Recorded execution" : "Native execution"}: ${receipt.execution.status}; verification: ${receipt.verification.status}. No proposal acceptance is implied.`,
      trust_class: "direct_local_observation" as const, currentness, compatibility_source_ref: priorRef },
  ];
  const packet = buildTaskContextPacketV01({ workspace_id: prior.workspace_id, project_id: prior.project_id, work_ref: definitionRef,
    generated_at: at, expires_at: material.work_lifetime ? null : material.request.revalidation?.expires_at ?? prior.expires_at,
    task: { goal: definition.objective, success_criteria: definition.checks.map(c => c.criterion), non_goals: definition.stop_conditions },
    current_projection: { projection_kind: "current_working_perspective", projection_only: true, canonical_state: false,
      perspective_ref: null, bounded_summary: definition.objective, as_of: at,
      items: [...outlookItems, { item_kind: "active_goal", summary: definition.objective, source_refs: [fingerprint], external_refs: [definitionRef], currentness }],
      source_refs: [fingerprint], external_refs: [definitionRef], currentness, warnings: ["Explicit user-authored task, not an inference from accepted context."] },
    selected_context: [...prior.selected_context.filter(e => e.entry_kind === "accepted_state_ref"), ...statelessMandatoryEntries(prior), ...entries, ...selected],
    excluded_context: prior.selected_context.filter(e => e.entry_kind !== "accepted_state_ref" && !statelessMandatoryEntries(prior).some(note => note.entry_id === e.entry_id) && !selected.some(note => note.entry_id === e.entry_id)).map(e => ({ entry_id: e.entry_id,
      source_ref: e.source_ref, external_ref: e.external_ref, why_excluded: material.request.selected_sources?.omitted_sources.find(row => row.source_binding === e.source_ref)?.reason ?? "Historical predecessor context; not an active successor instruction.", currentness: e.currentness })),
    tensions: [], risks: [], gaps: workDefinitionNonGoalGaps(definition.stop_conditions, definitionRef),
    constraints: { required_checks: definition.checks.map(c => c.check_id).sort(), forbidden_actions: definition.stop_conditions,
      data_classification: prior.constraints.data_classification, context_budget: { max_selected_entries: 24, max_projection_items: 4,
        max_characters: 76_000, max_estimated_tokens: 19_000 } },
    capability_grant: null,
    return_contract: { return_kind: "bounded_result", required_fields: ["status", "summary", "checks"], expected_artifacts: [],
      required_checks: definition.checks.map(c => c.check_id).sort(), return_ref: null, compatibility_only: false },
    source_status: { status: prior.source_status.status, currentness, source_refs: [...prior.source_status.source_refs, ...refs.map(r => r.source_ref!)],
      external_refs: [...prior.source_status.external_refs, ...refs], warnings: ["The predecessor remains immutable; file reads and comparison results retain their actual evidence basis."] },
    compatibility: { source_contracts: [AUTHORED_SUCCESSOR_TASK_V01, ...(material.request.selected_sources ? [AUTHORED_SUCCESSOR_CONTEXT_V01] : []),
      ...(material.work_lifetime ? [DURABLE_AUTHORED_WORK_V01] : []),
      ...(outlookItems.length ? [outlookVersion!] : []),
      ...(selected.some(e => reviewedOutcomeSourceRef(e)) ? [REVIEWED_OUTCOME_SOURCE_V01] : []), ...(material.request.revalidation ? [AUTHORED_SUCCESSOR_REVALIDATION_V01] : [])], legacy_scope_ref: null,
      source_refs: [...prior.compatibility.source_refs, ...refs], unmapped_fields: [], warnings: [] },
  }, { required_selected_entry_ids: [...prior.selected_context.filter(e => e.entry_kind === "accepted_state_ref"), ...statelessMandatoryEntries(prior), ...entries, ...selected].map(e => e.entry_id) });
  return { packet, successor_definition_ref: definitionRef, operator_action_ref: operatorRef,
    immediate_prior_packet_ref: priorRef, predecessor_receipt_ref: receiptRef };
}
function materialFrom(packet: TaskContextPacketV01): SourceMaterial {
  readAuthoredSuccessorDefinitionV01(packet);
  const entries = packet.selected_context.filter(e => e.entry_id === MATERIAL);
  check(entries.length === 1 && typeof entries[0]!.bounded_summary === "string" && Buffer.byteLength(entries[0]!.bounded_summary!) <= 24_576, "source_material_missing");
  let m: SourceMaterial;
  try { m = JSON.parse(entries[0]!.bounded_summary!); } catch { check(false, "source_material_invalid"); }
  check(m! && equal(Object.keys(m!).sort(), ["physical_root_fingerprint", "request", "session_id", "source_root_ref", ...(m!.work_lifetime !== undefined ? ["work_lifetime"] : [])].sort()) &&
    (m!.work_lifetime === undefined || (m!.work_lifetime === DURABLE_AUTHORED_WORK_V01 && !!m!.request.selected_sources && !m!.request.revalidation)), "source_material_invalid");
  return { ...m!, request: parseRequest(m!.request) };
}

/** Authenticated, compare-and-set, append-only task authorship. The latest
 * result may have failed verification; its execution must actually be settled.
 * No continuation coordinator, disposition, semantic writer or worker is used. */
export async function defineAuthoredSuccessorTaskV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; credential: VNextLocalOperatorSessionCredentialV01; request: unknown;
  clock?: VNextLocalRuntimeClockV01; secret_source?: VNextLocalOperatorSecretSourceV01;
  approved_instruction_files?: readonly { path: string; sha256: string }[];
}) {
  const request = parseRequest(input.request);
  const at = readVNextLocalRuntimeClockNowV01(input.clock, "successor_task_authorship_time");
  const expectedDirection = request.expected_direction_ref === undefined ? effectiveDirection(db, input.config, at)?.ref ?? null : request.expected_direction_ref;
  assertNewLifetime(request, at);
  if (request.revalidation) check(readProjectRunResultSourceBindingV01(db, { ...input.config,
    receipt_id: request.expected_latest_receipt_id }).run, "local_predecessor_required");
  const instructionFiles = structuredClone(input.approved_instruction_files ?? []);
  const root = request.revalidation || request.selected_sources
    ? await inspectPersistedHostProjectRootV01(db, { config: input.config, evaluated_at: at, require_active_project: request.expected_project_work_binding === undefined })
    : (await admitPersistedHostTaskContextPacketV01(db, { config: input.config,
      packet_id: request.expected_current_packet_id, packet_fingerprint: request.expected_current_packet_fingerprint,
      evaluated_at: at, require_active_project: true })).root_scope;
  check(root.root_fingerprint === request.expected_root_fingerprint, "root_changed");
  if (request.revalidation) {
    // Reject a mismatched predecessor or reviewed input before reconstructing
    // unrelated semantic history. This is preflight only: the transaction
    // below still revalidates both source and currentness after filesystem I/O.
    source(db, input.config, request);
    assertRevalidatedHistoryCurrent(db, input.config, request, at);
    check(equal(instructionFiles.map(f => f.sha256), request.definition.approved_instruction_hashes), "instruction_hashes_changed");
    const inventory = (role: "task_data" | "historical_material") => request.definition.materials.filter(m => m.role === role)
      .map(({ relative_path, sha256 }) => ({ relative_path, sha256 }));
    const inspected = await inspectCodexScopedTaskSourceV01({ stage: 2, canonical_root: root.canonical_root,
      packet_id: request.expected_current_packet_id, packet_fingerprint: request.expected_current_packet_fingerprint,
      guide_brief_fingerprint: digest(request.definition), files: inventory("task_data"), historical_files: inventory("historical_material"),
      approved_instruction_files: instructionFiles });
    check(equal(inspected.physical, root.physical_root_identity), "root_changed");
  }
  check(!db.inTransaction, "transaction_conflict");
  db.exec("BEGIN IMMEDIATE");
  try {
    const auth = admitVNextLocalOperatorMutationInsideTransactionV01(db, input);
    const result = defineAuthoredSuccessorTaskInsideTransactionV01(db, {
      config: input.config, request, root, admission: auth, expected_direction_ref: expectedDirection,
    });
    db.exec("COMMIT");
    return { ...result, session_admission: auth };
  } catch (error) { if (db.inTransaction) db.exec("ROLLBACK"); throw error; }
}

/** Canonical append-only write shared by authenticated Browser and Companion
 * ingress. The caller owns its transaction, real admission and inspected root;
 * no credential, preview or transport assertion is accepted from a request. */
export function defineAuthoredSuccessorTaskInsideTransactionV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; request: unknown;
  root: Awaited<ReturnType<typeof inspectPersistedHostProjectRootV01>>;
  admission: { session: { session_id: string; expires_at: string }; action_observed_at: string };
  expected_direction_ref: string | null;
}) {
  check(db.inTransaction, "transaction_required");
  const request = parseRequest(input.request), root = input.root, auth = input.admission;
  const expectedDirection = input.expected_direction_ref;
  check(root.root_fingerprint === request.expected_root_fingerprint, "root_changed");
  assertExpectedPacketDirection(db, input.config, expectedDirection, auth.action_observed_at);
  const selection = readActiveProjectSelectionV01(db, input.config.workspace_id);
  if (request.expected_project_work_binding !== undefined) check(request.expected_project_work_binding === readProjectWorkBindingV01(db, input.config, auth.action_observed_at), "project_binding_changed");
  else check(selection?.project_id === input.config.project_id && selection.selection_revision === request.expected_active_selection_revision, "selection_changed");
  if (request.revalidation || request.selected_sources) assertRevalidatedHistoryCurrent(db, input.config, request, auth.action_observed_at);
  else {
    const continuity = projectVNextOperatorPilotContinuityV01(db, { config: input.config, clock: { now: () => auth.action_observed_at } });
    check(continuity.latest_compiled_packet?.packet_id === request.expected_current_packet_id &&
      continuity.latest_compiled_packet.packet_fingerprint === request.expected_current_packet_fingerprint && continuity.packet_currentness === "fresh", "current_packet_changed");
  }
  assertNewLifetime(request, auth.action_observed_at, auth.session.expires_at);
  const predecessor = source(db, input.config, request, { latest: true, selected_at: auth.action_observed_at });
  // Authorship requires the live ledger's settled predecessor. A portable
  // receipt alone can be read as history, but cannot authorize this writer.
  check(predecessor.run, "local_predecessor_required");
  check(listAutonomyRunLedgerRecords({ db, scope: input.config.project_id, limit: 1 })[0]?.run_id === predecessor.run.run_id, "latest_run_changed");
  if (request.revalidation || request.selected_sources) {
    if (request.selected_sources) {
      if (predecessor.receipt.compatibility.source_contracts.includes(STATELESS_WORK)) assertStatelessUnsettledAdmission(db, input.config, predecessor.packet);
      else check(!hasUnsettledAutonomyRunLedgerRecords({ db, scope: input.config.project_id }), "conflicting_run");
    } else {
      // Historical terminal count is not a conflict. Keep malformed or
      // unresolved history conservative, including matches beyond a page.
      check(!hasUnsettledAutonomyRunLedgerRecords({ db, scope: input.config.project_id }), "conflicting_run");
    }
    check(predecessor.run.finished_at !== null && predecessor.run.finished_at === predecessor.receipt.finished_at &&
      predecessor.run.metadata.pending_approval == null &&
      predecessor.run.metadata.run_receipt_id === predecessor.receipt.receipt_id &&
      predecessor.run.metadata.run_receipt_fingerprint === predecessor.receipt.integrity.fingerprint &&
      predecessor.run.metadata.root_physical_identity_fingerprint === fingerprintNativeHostPhysicalRootIdentityV01(root.physical_root_identity), "local_predecessor_binding");
  }
  check(Date.parse(auth.action_observed_at) > Date.parse(predecessor.packet.generated_at) &&
    Date.parse(auth.action_observed_at) >= Date.parse(predecessor.receipt.recorded_at), "authorship_time");
  const built = build({ prior: predecessor.packet, receipt: predecessor.receipt, operator_id: input.config.operator_id,
    at: auth.action_observed_at, material: { request, ...(request.selected_sources ? { work_lifetime: DURABLE_AUTHORED_WORK_V01 } : {}),
      source_root_ref: root.root_scope_ref, physical_root_fingerprint: fingerprintNativeHostPhysicalRootIdentityV01(root.physical_root_identity), session_id: auth.session.session_id } });
  const validation = validateTaskContextPacketV01(built.packet, { evaluated_at: auth.action_observed_at });
  check(validation.status === "valid", "packet_invalid");
  const write = insertVNextCoreRecordV01(db, { record_kind: "task_context_packet", record_id: built.packet.packet_id,
    workspace_id: input.config.workspace_id, project_id: input.config.project_id, fingerprint: built.packet.integrity.fingerprint,
    idempotency_key: digest({ action: ACTION, prior: predecessor.packet.integrity.fingerprint, request }), payload: built.packet, created_at: built.packet.generated_at });
  check(inspectAuthoredSuccessorPacketV01(db, { config: input.config, packet: built.packet }).projection_current, "compiled_packet_stale");
  return { status: write.status, packet: built.packet, execution_authority_granted: false as const, semantic_transition_created: false as const };
}

export function inspectAuthoredSuccessorPacketV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; packet: TaskContextPacketV01;
}): AuthoredSuccessorPacketLineageV01 {
  if (isOrdinarySuccessorRevisionV01(input.packet)) return inspectOrdinarySuccessorRevisionV01(db, input);
  return db.transaction(() => reconstructAuthoredSuccessorV01(db, input,
    prior => inspectVNextOperatorPilotPacketLineageV01(db, { config: input.config, ...prior }),
    id => hasAuthoredSuccessorOfPacketV01(db, input.config, id)))();
}

/** Rebuild one standalone task. Both lookups belong to the enclosing
 * inspector's snapshot, including when the predecessor is itself authored. */
export function reconstructAuthoredSuccessorV01(
  db: Database.Database,
  input: { config: VNextLocalOperatorPilotConfigV01; packet: TaskContextPacketV01 },
  inspectPrior: (prior: AuthoredSuccessorPacketLineageV01["prior_packet"]) => VNextOperatorPilotPacketLineageInspectionV01,
  hasSuccessor: (id: string) => boolean,
): AuthoredSuccessorPacketLineageV01 {
  // Recovery/portable readers retain durable receipt and authenticated task
  // provenance without reconstructing a machine-local run or execution grant.
  const packet = input.packet, material = materialFrom(packet), prior = source(db, input.config, material.request, { selected_at: packet.generated_at });
  check(packet.workspace_id === input.config.workspace_id && packet.project_id === input.config.project_id &&
    Date.parse(packet.generated_at) > Date.parse(prior.packet.generated_at) && Date.parse(packet.generated_at) >= Date.parse(prior.receipt.recorded_at), "source_scope_or_order");
  const session = readVNextLocalOperatorSessionHistoryV01(db, { session_id: material.session_id });
  const at = Date.parse(packet.generated_at);
  check(session && session.workspace_id === input.config.workspace_id && session.project_id === input.config.project_id &&
    session.bootstrap_consumed_at && at >= Date.parse(session.issued_at) && at >= Date.parse(session.bootstrap_consumed_at) &&
    at <= Date.parse(session.expires_at) && (!session.revoked_at || at <= Date.parse(session.revoked_at)), "operator_provenance");
  assertNewLifetime(material.request, packet.generated_at, session.expires_at);
  check(/^sha256:[a-f0-9]{64}$/u.test(material.physical_root_fingerprint) &&
    (!prior.run || material.physical_root_fingerprint === prior.run.metadata.root_physical_identity_fingerprint) &&
    material.source_root_ref.ref_type === "project_root_scope" && material.source_root_ref.source_ref === material.request.expected_root_fingerprint &&
    prior.receipt.source_refs.some(r => r.ref_type === "project_root_scope" && r.source_ref === material.source_root_ref.source_ref && r.external_id === material.source_root_ref.external_id), "root_lineage");
  const lineage = inspectPrior({ packet_id: prior.packet.packet_id, packet_fingerprint: prior.packet.integrity.fingerprint });
  const expected = build({ prior: prior.packet, receipt: prior.receipt, material, operator_id: session.operator_id, at: packet.generated_at,
    outlook_version: retryInspectionOutlookVersion(packet) });
  check(equal(expected.packet, packet), "compiler_binding");
  // An authored predecessor is historical as soon as its successor exists.
  // Inherit its independently revalidated context, not that task-supersession
  // flag. The first non-authored ancestor still checks actual semantic state
  // through the common lineage owner on every read.
  const inheritedContextCurrent = lineage.lineage_kind === "authored_successor_task"
    ? lineage.inherited_context_current : lineage.projection_current;
  return { ...expected, lineage_kind: "authored_successor_task", prior_packet: { packet_id: prior.packet.packet_id, packet_fingerprint: prior.packet.integrity.fingerprint },
    ...(material.request.selected_sources ? { prepared_from_result: {
      goal: prior.packet.task.goal,
      receipt_id: prior.receipt.receipt_id,
      recorded_at: prior.receipt.recorded_at,
      execution_status: prior.receipt.execution.status,
      verification_status: prior.receipt.verification.status,
      prepared_at: packet.generated_at,
      omitted_sources: prior.omittedSources,
    } } : {}),
    inherited_context_current: inheritedContextCurrent,
    projection_current: inheritedContextCurrent && !hasSuccessor(packet.packet_id), source_transition_receipt: null };
}

export function hasAuthoredSuccessorOfPacketV01(db: Database.Database, config: Pick<VNextLocalOperatorPilotConfigV01, "workspace_id" | "project_id">, packetId: string): boolean {
  return db.transaction(() => readAuthoredSuccessorPredecessorIdsV01(db, config).has(packetId))();
}

/** Complete snapshot-local edge index. Invalid observations never become an
 * empty successor set. Compiler/provenance validation stays with lineage. */
export function readAuthoredSuccessorPredecessorIdsV01(db: Database.Database, config: Pick<VNextLocalOperatorPilotConfigV01, "workspace_id" | "project_id">) {
  return indexAuthoredSuccessorPredecessorsV01(readProjectWorkPacketHistoryV01(db, config));
}

export function indexAuthoredSuccessorPredecessorsV01(records: ReadonlyArray<{ packet: TaskContextPacketV01 }>) {
  const predecessors = new Set<string>();
  for (const { packet } of records) {
    if (!isStandaloneAuthoredSuccessorV01(packet)) continue;
    const request = (isOrdinarySuccessorRevisionV01(packet) ? ordinarySuccessorRevisionMaterialV01(packet) : materialFrom(packet)).request;
    check(!predecessors.has(request.expected_current_packet_id), "successor_branch_invalid");
    predecessors.add(request.expected_current_packet_id);
  }
  return predecessors;
}

/** Trusted local preparation for this authored read-only profile. No window is
 * created or renewed. The caller still needs separately authorized execution.
 * Legacy X-only packets refuse here, before a scope, Start or adapter exists. */
export async function prepareAuthoredSuccessorHandoffV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; packet_id: string; packet_fingerprint: string;
  approved_instruction_files?: readonly { path: string; sha256: string }[];
  clock?: VNextLocalRuntimeClockV01;
}) {
  const admission = await admitPersistedHostTaskContextPacketV01(db, { ...input,
    evaluated_at: readVNextLocalRuntimeClockNowV01(input.clock, "successor_task_handoff_time"), require_active_project: false });
  check(!admission.packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_CONTEXT_V01), "scoped_profile_required");
  check(admission.packet_lineage.lineage_kind === "authored_successor_task" ||
    (admission.packet_lineage.lineage_kind === "semantic_transition" && admission.packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_TASK_V01)), "authored_definition_required");
  const d = readAuthoredSuccessorDefinitionV01(admission.packet), m = materialFrom(admission.packet);
  check(admission.root_scope.root_fingerprint === m.request.expected_root_fingerprint &&
    fingerprintNativeHostPhysicalRootIdentityV01(admission.root_scope.physical_root_identity) === m.physical_root_fingerprint, "root_changed");
  check(equal((input.approved_instruction_files ?? []).map(f => f.sha256), d.approved_instruction_hashes), "instruction_hashes_changed");
  const inventory = (role: "task_data" | "historical_material") => d.materials.filter(m => m.role === role).map(({ relative_path, sha256 }) => ({ relative_path, sha256 }));
  const project = readCanonicalProjectWithRootV01(db, input.config);
  check(project, "project_missing");
  const guide = buildTaskStartGuideBriefCodexProjectionV02({ packet: admission.packet, project_name: project.project.display_name,
    presealed_scope: true, direction: readPacketDirectionInterpretation(db, admission.packet, readVNextLocalRuntimeClockNowV01(input.clock, "successor_direction_guidance")) });
  const scope = await createCodexScopedTaskV01({ stage: 2, canonical_root: admission.root_scope.canonical_root,
    packet_id: admission.packet.packet_id, packet_fingerprint: admission.packet.integrity.fingerprint,
    guide_brief_fingerprint: digest(guide), files: inventory("task_data"), historical_files: inventory("historical_material"),
    approved_instruction_files: input.approved_instruction_files });
  return { admission, guide, scope, execution_authority_granted: false as const, execution_window_created: false as const };
}

export function authoredSuccessorPacketIdempotencyKeyV01(packet: TaskContextPacketV01): string | null {
  if (!isStandaloneAuthoredSuccessorV01(packet)) return null;
  if (isOrdinarySuccessorRevisionV01(packet)) return ordinarySuccessorRevisionIdempotencyKeyV01(packet);
  const request = materialFrom(packet).request;
  return digest({ action: ACTION, prior: request.expected_current_packet_fingerprint, request });
}

export function isStandaloneAuthoredSuccessorV01(packet: TaskContextPacketV01): boolean {
  return packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_TASK_V01) &&
    !packet.compatibility.source_contracts.includes(VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01);
}

/** The ordinary revision compiler inherits these exact bindings without copying old notes. */
export function readOrdinarySuccessorRootBindingV01(packet: TaskContextPacketV01) {
  check(packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_CONTEXT_V01) && !isOrdinarySuccessorRevisionV01(packet), "ordinary_preparation_required");
  const { source_root_ref, physical_root_fingerprint } = materialFrom(packet);
  return { source_root_ref, physical_root_fingerprint };
}
