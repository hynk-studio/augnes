import { projectClientHref } from "@/lib/vnext/project-client-href";
import type Database from "better-sqlite3";

import { sanitizeRepositoryRemoteV01 } from "@/lib/vnext/onboarding/local-project-onboarding";
import {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01,
  countVNextSemanticStateEntriesV01,
  deriveVNextSemanticTargetKeyV01,
  listRecentVNextSemanticStateEntriesV01,
  listVNextCoreRecordsV01,
  iterateVNextCoreRecordsV01,
  readVNextCoreRecordV01,
  rebuildVNextPersistedSemanticStateV01,
  type VNextCoreRecordEnvelopeV01,
  type VNextSemanticStateProjectionEntryV01,
} from "@/lib/vnext/persistence/durable-semantic-store";
import {
  listProjectExternalRefsV01,
  readCanonicalProjectIdentityV01,
  readCanonicalProjectWithRootV01,
  readDefaultWorkspaceIdentityV01,
} from "@/lib/vnext/persistence/project-identity-registry";
import { readActiveProjectSelectionV01 } from "@/lib/vnext/persistence/project-lifecycle-registry";
import {
  readProjectAutomationControlV01,
  readPersonalPerspectiveEffectiveScopeV01,
  readProjectAutomationEffectiveStatusV01,
} from "@/lib/vnext/persistence/project-control-store";
import {
  isPersonalPerspectiveSelectedEntryV01,
} from "@/lib/vnext/project-controls/project-controls";
import {
  readBoundedAutomationCycleProjectionV01,
  type BoundedAutomationHostContractV01,
} from "@/lib/vnext/runtime/bounded-automation-cycle";
import {
  CODEX_APP_SERVER_ADAPTER_VERSION_V01,
  CODEX_APP_SERVER_CAPABILITY_VERSION_V01,
} from "@/lib/vnext/native-host/codex-app-server-adapter";
import { DEFAULT_LIVE_TIMEOUT_MS } from "@/lib/vnext/runtime/live-native-host-run-service";
import type { VNextLocalOperatorPilotConfigV01 } from "@/lib/vnext/runtime/local-operator-session";
import {
  canonicalizeProtocolValueV01,
  compareProtocolCodeUnitsV01,
  createProtocolSha256V01,
  parseStrictIsoTimestampV01,
} from "@/lib/vnext/protocol-primitives";
import { validateEpisodeDeltaProposalV01 } from "@/lib/vnext/episode-delta-proposal";
import { readDefaultModelGatewayLocalCapabilityV01 } from "@/lib/vnext/model-gateway/local-capability";
import {
  createEpisodeDeltaCandidateFingerprintV01,
  validateReviewDecisionAgainstEpisodeDeltaProposalV01,
  validateReviewDecisionV01,
} from "@/lib/vnext/review-decision";
import { validateRunReceiptV01 } from "@/lib/vnext/run-receipt";
import {
  assertProjectVerifyLifecycleProposalFullSourceBoundWithReadSessionV01,
  createValidatedVNextSemanticTransitionRelationReadSessionV01,
  loadValidatedVNextSemanticTransitionRelationV01,
  type VNextSemanticTransitionRelationReadSessionV01,
} from "@/lib/vnext/runtime/durable-semantic-transition";
import { inspectVNextOperatorPilotCandidateAdmissionWithReadSessionV01 } from "@/lib/vnext/runtime/operator-pilot-policy";
import {
  inspectVNextOperatorPilotPacketLineageV01,
  projectVNextOperatorPilotContinuityV01,
  resolveVNextOperatorPilotPendingContextUseReviewV01,
} from "@/lib/vnext/runtime/operator-pilot-project-continuity";
import {
  readProjectRunResultDetailV01,
  readProjectRunResultDetailWithTaskV01,
  readProjectRunResultOverviewV01,
} from "@/lib/vnext/runtime/project-run-result-read-model";
import {
  createProjectReviewWorkbenchEntryV01,
  createProposalWorkbenchEntryV01,
  createRunResultWorkbenchEntryV01,
} from "@/lib/vnext/runtime/semantic-workbench-entry";
import { validateTaskContextPacketV01 } from "@/lib/vnext/task-context-packet";
import {
  INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
} from "@/lib/vnext/runtime/initial-project-work-context";
import { VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01 } from "@/lib/vnext/runtime/persisted-semantic-context-compiler";
import { PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01, PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01 } from "@/types/vnext/project-work-revision";
import { createSharedInspectorHrefV01 } from "@/lib/vnext/shared-project-inspector-href";
import { readRootAvailabilityV01 } from "@/lib/vnext/onboarding/local-project-onboarding";
import type { EpisodeDeltaProposalV01 } from "@/types/vnext/episode-delta-proposal";
import type { ReviewDecisionV01 } from "@/types/vnext/review-decision";
import type { RunReceiptV01 } from "@/types/vnext/run-receipt";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import {
  PROJECT_HOME_CAPABILITIES_V01,
  PROJECT_HOME_PROJECTION_VERSION_V01,
  PROJECT_HOME_SECTION_STATE_VERSION_V01,
  type ProjectHomeAcceptedStateSummaryV01,
  type ProjectHomeActivityItemV01,
  type ProjectHomeCapabilitiesSummaryV01,
  type ProjectHomeCapabilityStatusV01,
  type ProjectHomeCapabilityV01,
  type ProjectHomeLineageAnchorV01,
  type ProjectHomeLineageKindV01,
  type ProjectHomeNextMoveV01,
  type ProjectHomePendingAttentionItemV01,
  type ProjectHomePendingAttentionV01,
  type ProjectHomeProjectionV01,
  type ProjectHomeRecentActivityV01,
  type ProjectHomeRunResultsV01,
  type ProjectHomeSectionStateV01,
  type ProjectHomeWorkingProjectionSummaryV01,
} from "@/types/vnext/project-home";
import type { ProjectRootAvailabilityV01 } from "@/types/vnext/project-onboarding";
import type { BoundedAutomationCycleProjectionV01 } from "@/types/vnext/bounded-automation-cycle";
import type { SemanticWorkbenchEntryOriginV01 } from "@/types/vnext/semantic-workbench";

const ACCEPTED_STATE_LIMIT = 5;
const ATTENTION_LIMIT = 5;
const ACTIVITY_LIMIT = 5;
const NEXT_MOVE_LIMIT = 3;
const ATTENTION_RELATION_CACHE_LIMIT = 128;
const ACTIVITY_SCAN_LIMIT = 24;
const SUMMARY_LIMIT = 320;
const TASK_GOAL_LIMIT = 2_000;
const TASK_DETAIL_LIMIT = 6;
const PERSONAL_BASIS_LIMIT = 3;

const DEFAULT_CAPABILITY_SUMMARIES: Record<ProjectHomeCapabilityV01, string> = {
  openai: "No trusted local OpenAI readiness status is available.",
  codex_native_host: "No trusted local Codex or native-host readiness status is available.",
  github: "No trusted local GitHub readiness status is available.",
  mcp: "No trusted local MCP readiness status is available.",
  scheduler: "No trusted local scheduler readiness status is available.",
};

function automationAdmissionFromCycle(
  cycle: BoundedAutomationCycleProjectionV01,
): {
  status: import("@/types/vnext/project-controls").ProjectAutomationAdmissionStatusV01;
  reason: string;
} {
  const status =
    cycle.status === "eligible"
      ? "eligible"
      : cycle.status === "not_configured"
        ? "not_configured"
        : cycle.status === "disabled"
          ? "disabled"
          : cycle.status === "paused"
            ? "paused"
            : cycle.status === "grant_required" ||
                cycle.status === "grant_expired"
              ? "grant_required"
              : cycle.status === "capability_unavailable"
                ? "capability_unavailable"
                : [
                      "starting",
                      "running",
                      "cancellation_requested",
                      "reconciliation_required",
                      "review_needed",
                    ].includes(cycle.status)
                  ? "active_run_limit"
                  : cycle.status === "policy_denied"
                    ? "policy_denied"
                    : "unsupported";
  return { status, reason: cycle.stop_reason };
}

function automationSectionStateV01(
  control: import("@/types/vnext/project-controls").ProjectAutomationEffectiveStatusV01,
  cycle: BoundedAutomationCycleProjectionV01,
): ProjectHomeSectionStateV01 {
  if (control.status === "not_configured") {
    return sectionState(
      "not_configured",
      "Project automation is not configured.",
    );
  }
  if (control.status === "disabled") {
    return sectionState("action_required", "Project automation is disabled.");
  }
  if (control.status === "paused") {
    return sectionState(
      "action_required",
      "Project automation is paused for new policy-triggered work.",
    );
  }
  const requiresAttention = [
    "work_ambiguous",
    "grant_required",
    "grant_expired",
    "capability_unavailable",
    "policy_denied",
    "cancellation_requested",
    "cancelled",
    "timed_out",
    "failed",
    "proposal_settlement_pending",
    "proposal_settlement_failed",
    "reconciliation_required",
    "review_needed",
  ].includes(cycle.status);
  return sectionState(
    requiresAttention ? "action_required" : "available",
    requiresAttention
      ? `Bounded automation requires attention: ${cycle.stop_reason.replaceAll("_", " ")}.`
      : cycle.status === "no_eligible_work"
        ? "Bounded automation is enabled; no eligible work is currently queued."
        : cycle.status === "eligible"
          ? "One bounded automation cycle is eligible to run."
          : "Bounded automation is active within the current project policy.",
  );
}

function boundedAutomationUnavailableV01(
  input: { workspace_id: string; project_id: string },
  control: import("@/types/vnext/project-controls").ProjectAutomationEffectiveStatusV01,
): BoundedAutomationCycleProjectionV01 {
  const status =
    control.status === "not_configured"
      ? "not_configured"
      : control.status === "disabled"
        ? "disabled"
      : control.status === "paused"
          ? "paused"
          : "grant_required";
  return {
    projection_version: "bounded_automation_cycle_projection.v0.1",
    ...input,
    status,
    stop_reason:
      status === "grant_required"
        ? "local_operator_runtime_unavailable"
        : `automation_${status}`,
    retryable: false,
    control_revision: control.control_revision,
    work_source: null,
    grant: null,
    budget: {
      budget_version: "bounded_automation_budget.v0.1",
      max_work_items: 1,
      max_active_runs: 1,
      max_attempts: 1,
      max_runtime_ms: DEFAULT_LIVE_TIMEOUT_MS,
      max_commands: 128,
      max_augnes_model_invocations: 0,
      max_augnes_model_tokens: 0,
      max_augnes_model_cost_units: 0,
      native_host_model_scope: "none",
      host_egress: "local_in_process_only",
      network_access: "denied",
      automatic_retry: false,
    },
    run: null,
    review_proposal_id: null,
    feedback_needed: false,
    feedback_proposal_id: null,
    feedback_href: null,
    next_action:
      status === "not_configured" || status === "disabled"
        ? "enable"
        : status === "paused"
          ? "resume"
          : "none",
    model_calls_allowed: 0,
    semantic_authority_granted: false,
    decision_created: false,
    transition_created: false,
  };
}

export type ProjectHomeCapabilityStatusReaderV01 = () =>
  | readonly ProjectHomeCapabilityStatusV01[]
  | Promise<readonly ProjectHomeCapabilityStatusV01[]>;

export interface ProjectHomeProjectionDependenciesV01 {
  now?: () => string;
  read_root_availability?: (root: string) => Promise<ProjectRootAvailabilityV01>;
  read_capability_statuses?: ProjectHomeCapabilityStatusReaderV01;
  operator_config?: VNextLocalOperatorPilotConfigV01 | null;
  automation_host_contract?: BoundedAutomationHostContractV01;
}

export class ProjectHomeProjectionErrorV01 extends Error {
  constructor(readonly code: "project_not_found" | "project_scope_conflict") {
    super(code);
    this.name = "ProjectHomeProjectionErrorV01";
  }
}

export function readProjectHomeEntryDestinationV01(
  db: Database.Database,
): string {
  const workspace = readDefaultWorkspaceIdentityV01(db);
  if (!workspace) return "/projects";
  const active = readActiveProjectSelectionV01(db, workspace.workspace_id);
  if (!active) return "/projects";
  const project = readCanonicalProjectIdentityV01(db, {
    workspace_id: workspace.workspace_id,
    project_id: active.project_id,
  });
  return project ? projectDestination(project.project_id) : "/projects";
}

function projectHomeEvaluationV01(now: (() => string) | undefined): {
  timestamp: string;
  milliseconds: number;
} {
  const timestamp = (now ?? (() => new Date().toISOString()))();
  const milliseconds = parseStrictIsoTimestampV01(timestamp);
  if (milliseconds === null) {
    throw new Error("project_home_evaluation_timestamp_invalid");
  }
  return { timestamp, milliseconds };
}

function readProjectHomeDatabaseCoreV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  dependencies: ProjectHomeProjectionDependenciesV01,
  options: { strict: boolean },
) {
  const evaluation = projectHomeEvaluationV01(dependencies.now);
  const registration = readCanonicalProjectWithRootV01(db, input);
  if (!registration) throw new ProjectHomeProjectionErrorV01("project_not_found");
  if (registration.project.workspace_id !== input.workspace_id) {
    throw new ProjectHomeProjectionErrorV01("project_scope_conflict");
  }

  const readSection = <Value>(
    reader: () => Value,
    fallback: () => Value,
  ): Value => options.strict ? reader() : readSectionSafely(reader, fallback);
  const activeSelection = readActiveProjectSelectionV01(db, input.workspace_id);
  const repository = readRepositorySummary(db, input);
  const acceptedState = readSection(
    () => readAcceptedState(db, input),
    acceptedStateError,
  );
  const workingProjection = readSection(
    () => readWorkingProjection(db, input, evaluation.timestamp),
    workingProjectionError,
  );
  const taskFrame = readSection(
    () => readTaskFrame(db, input, evaluation.timestamp),
    taskFrameError,
  );
  const proposalAttention = readSection(
    () => readPendingAttention(db, input, evaluation),
    attentionError,
  );
  const operator = dependencies.operator_config?.workspace_id === input.workspace_id &&
    dependencies.operator_config.project_id === input.project_id
      ? dependencies.operator_config
      : null;
  const recentActivity = readSection(
    () => readRecentActivity(db, input, operator?.operator_id ?? null),
    activityError,
  );
  const runResults = readSection(
    () => projectHomeRunResultsV01(db, input),
    runResultsError,
  );
  const effectiveAutomation = readProjectAutomationEffectiveStatusV01(
    db,
    input,
  );
  const automationCycle = operator
      ? readBoundedAutomationCycleProjectionV01(db, {
          config: operator,
          observed_at: evaluation.timestamp,
          host: dependencies.automation_host_contract ?? {
            adapter_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
            capability_version: CODEX_APP_SERVER_CAPABILITY_VERSION_V01,
            timeout_ms: DEFAULT_LIVE_TIMEOUT_MS,
            execution_profile: "native_host_managed_model",
            provider_egress: "native_host_managed",
          },
        })
      : boundedAutomationUnavailableV01(input, effectiveAutomation);
  const effectivePersonalPerspective =
    readPersonalPerspectiveEffectiveScopeV01(db, input);
  const personalPerspectiveTaskBasis = readSection(
    () => readPersonalPerspectiveTaskBasis(db, input, evaluation.timestamp),
    () => null,
  );

  return {
    evaluation,
    registration,
    activeSelection,
    repository,
    acceptedState,
    workingProjection,
    taskFrame,
    proposalAttention,
    recentActivity,
    runResults,
    effectiveAutomation,
    automationCycle,
    effectivePersonalPerspective,
    personalPerspectiveTaskBasis,
  };
}

/**
 * Synchronous, filesystem-free compatibility pass over the exact database
 * readers used by Project Home. Production keeps its bounded section
 * fallbacks; update and recovery staging use strict mode so a derived-reader
 * mismatch is refused before the database can become authoritative.
 */
export function readProjectHomeDatabaseCompatibilityV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  dependencies: Pick<
    ProjectHomeProjectionDependenciesV01,
    "now" | "operator_config" | "automation_host_contract"
  > = {},
): {
  workspace_id: string;
  project_id: string;
  read_compatible: true;
  projection_only: true;
} {
  const core = readProjectHomeDatabaseCoreV01(
    db,
    input,
    dependencies,
    { strict: true },
  );
  if (
    core.registration.project.workspace_id !== input.workspace_id ||
    core.registration.project.project_id !== input.project_id
  ) {
    throw new ProjectHomeProjectionErrorV01("project_scope_conflict");
  }
  return {
    ...input,
    read_compatible: true,
    projection_only: true,
  };
}

export async function readProjectHomeProjectionV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  dependencies: ProjectHomeProjectionDependenciesV01 = {},
): Promise<ProjectHomeProjectionV01> {
  const {
    evaluation,
    registration,
    activeSelection,
    repository,
    acceptedState,
    workingProjection,
    taskFrame,
    proposalAttention,
    recentActivity,
    runResults,
    effectiveAutomation,
    automationCycle,
    effectivePersonalPerspective,
    personalPerspectiveTaskBasis,
  } = readProjectHomeDatabaseCoreV01(db, input, dependencies, {
    strict: false,
  });
  const rootAvailability = await (
    dependencies.read_root_availability ?? readRootAvailabilityV01
  )(registration.root_binding.local_root.normalized_path);
  const capabilities = await readCapabilitiesSafely(
    dependencies.read_capability_statuses,
  );
  const projectSummary = {
    project: registration.project,
    root_binding: registration.root_binding,
    root_availability: rootAvailability,
    repository,
    is_active: activeSelection?.project_id === input.project_id,
    active_selection: activeSelection,
  } satisfies ProjectHomeProjectionV01["project_summary"];
  const automationAdmission = automationAdmissionFromCycle(automationCycle);
  const automationControl = readProjectAutomationControlV01(db, input);
  const automation = {
    state: automationSectionStateV01(effectiveAutomation, automationCycle),
    status: effectiveAutomation.status,
    control_revision: effectiveAutomation.control_revision,
    updated_at: effectiveAutomation.updated_at,
    policy_summary: effectiveAutomation.policy_summary,
    policy_control_eligible:
      effectiveAutomation.policy_triggered_work_allowed_at_control_layer,
    admission_status: automationAdmission.status,
    admission_reason: automationAdmission.reason,
    current_run_summary: automationCycle.run,
    cycle: automationCycle,
    inspector_href: automationCycle.run
      ? projectClientHref(createSharedInspectorHrefV01({
          target_kind: "automation_run",
          run_id: automationCycle.run.run_id,
        }), input.project_id)
      : automationCycle.work_source
        ? projectClientHref(createSharedInspectorHrefV01({
            target_kind: "automation_work_item",
            record_id: automationCycle.work_source.work_id,
            expected_fingerprint: automationCycle.work_source.work_fingerprint,
          }), input.project_id)
        : automationControl
          ? projectClientHref(createSharedInspectorHrefV01({
              target_kind: "automation_policy",
              policy_id: `${input.project_id}:${automationControl.revision}`,
              policy_fingerprint: createProtocolSha256V01(
                canonicalizeProtocolValueV01(automationControl.policy),
              ),
            }), input.project_id)
          : null,
  } satisfies ProjectHomeProjectionV01["automation"];
  const personalPerspective = {
    state: sectionState(
      effectivePersonalPerspective.status === "not_configured"
        ? "not_configured"
        : effectivePersonalPerspective.status === "included"
          ? "available"
          : "action_required",
      effectivePersonalPerspective.explanation,
    ),
    status: effectivePersonalPerspective.status,
    scope_revision: effectivePersonalPerspective.scope_revision,
    updated_at: effectivePersonalPerspective.updated_at,
    effectively_included: effectivePersonalPerspective.effectively_included,
    effective_context_behavior:
      effectivePersonalPerspective.effective_context_behavior,
    explanation: effectivePersonalPerspective.explanation,
    task_selected_count: personalPerspectiveTaskBasis?.selected_count ?? 0,
    task_basis: personalPerspectiveTaskBasis,
  } satisfies ProjectHomeProjectionV01["personal_perspective"];
  const attention = readSectionSafely(
    () =>
      composeProjectAttentionV01({
        db,
        input,
        operator_config:
          dependencies.operator_config?.workspace_id === input.workspace_id &&
          dependencies.operator_config.project_id === input.project_id
            ? dependencies.operator_config
            : null,
        proposal_attention: proposalAttention,
        run_results: runResults,
        automation,
        working_projection: workingProjection,
        evaluation_timestamp: evaluation.timestamp,
      }),
    attentionError,
  );
  const primaryAction = projectSummary.is_active
    ? attention.items.find((item) => item.workbench_entry)?.workbench_entry ??
      runResults.workbench_entry ??
      createProjectReviewWorkbenchEntryV01({
        ...input,
        reason: "Open the project-scoped semantic review queue.",
        review_required: false,
      })
    : null;
  const coordinationState = projectCoordinationStateV01({
    accepted_state: acceptedState.state,
    working_projection: workingProjection.state,
    task_frame: taskFrame.state,
    attention: attention.state,
    recent_activity: recentActivity.state,
    run_results: runResults.state,
    automation: automation.state,
    attention_count: attention.total_count,
  });
  const coordination = {
    state: coordinationState,
    task_frame: taskFrame,
    active_work: {
      current_run_active: runResults.current_run !== null,
      current_run_mode: runResults.current_run?.mode ?? null,
      automation_status: automation.cycle.status,
      automation_work_label: automation.cycle.work_source?.label ?? null,
      latest_result_available: runResults.latest_result !== null,
    },
    attention_count: attention.total_count,
    decision_debt_count:
      attention.decision_debt.pending_candidate_count +
      attention.decision_debt.accepted_awaiting_transition_count +
      attention.decision_debt.deferred_candidate_count,
    tension_count: taskFrame.tensions.length + taskFrame.risks.length,
    gap_count: taskFrame.gaps.length,
    personal_perspective_affected_task: personalPerspective.task_basis !== null,
    primary_action: primaryAction,
    inspector_href: projectClientHref(createSharedInspectorHrefV01({
      target_kind: "project_coordination",
    }), input.project_id),
    projection_only: true,
    semantic_authority_granted: false,
  } satisfies ProjectHomeProjectionV01["coordination"];

  return {
    project_home_projection_version: PROJECT_HOME_PROJECTION_VERSION_V01,
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    generated_at: evaluation.timestamp,
    project_summary: projectSummary,
    accepted_state: acceptedState,
    working_projection: workingProjection,
    coordination,
    attention,
    recent_activity: recentActivity,
    run_results: runResults,
    automation,
    personal_perspective: personalPerspective,
    capabilities,
    next_moves: buildNextMoves({
      project_id: input.project_id,
      root_availability: rootAvailability,
      is_active: projectSummary.is_active,
      accepted_state: acceptedState,
      attention,
      primary_action: primaryAction,
      automation_status: automation.status,
      personal_perspective_status: personalPerspective.status,
    }),
    limits: {
      accepted_state_items: ACCEPTED_STATE_LIMIT,
      attention_items: ATTENTION_LIMIT,
      recent_activity_items: ACTIVITY_LIMIT,
      next_moves: NEXT_MOVE_LIMIT,
    },
  };
}

export async function readProjectHomeCapabilityStatusesV01(
  reader?: ProjectHomeCapabilityStatusReaderV01,
): Promise<ProjectHomeCapabilitiesSummaryV01> {
  const supplied = reader
    ? await reader()
    : [
        {
          capability: "openai" as const,
          ...readDefaultModelGatewayLocalCapabilityV01(),
        },
      ];
  const byCapability = new Map<ProjectHomeCapabilityV01, ProjectHomeCapabilityStatusV01>();
  for (const item of supplied) {
    if (!PROJECT_HOME_CAPABILITIES_V01.includes(item.capability)) continue;
    if (byCapability.has(item.capability)) continue;
    byCapability.set(item.capability, normalizeCapability(item));
  }
  const items = PROJECT_HOME_CAPABILITIES_V01.map(
    (capability): ProjectHomeCapabilityStatusV01 =>
      byCapability.get(capability) ?? {
        capability,
        status: "unavailable",
        summary: DEFAULT_CAPABILITY_SUMMARIES[capability],
        verification: "not_remotely_verified",
      },
  );
  return {
    state: sectionState(
      "available",
      "Capability status is local-only and does not contact external services.",
    ),
    items,
  };
}

function readRepositorySummary(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
) {
  const binding = listProjectExternalRefsV01(db, input).find(
    (item) => item.external_ref.ref_type === "repository_remote",
  );
  if (!binding) return null;
  const display = sanitizeRepositoryRemoteV01(binding.external_ref.external_id);
  if (!display) return null;
  return { display, host: safeRepositoryHost(display) };
}

function readAcceptedState(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
): ProjectHomeAcceptedStateSummaryV01 {
  const totalCount = countVNextSemanticStateEntriesV01(db, input);
  if (totalCount === 0) {
    return {
      state: sectionState(
        "empty",
        "No approved project state has been committed for this project.",
      ),
      total_count: 0,
      items: [],
    };
  }
  const entries = listRecentVNextSemanticStateEntriesV01(db, {
    ...input,
    limit: ACCEPTED_STATE_LIMIT,
  });
  const items = entries.map((entry) => readAcceptedStateItem(db, input, entry));
  return {
    state: sectionState(
      "available",
      totalCount > items.length
        ? `Showing ${items.length} of ${totalCount} approved state entries.`
        : `${totalCount} approved state ${totalCount === 1 ? "entry" : "entries"}.`,
    ),
    total_count: totalCount,
    items,
  };
}

function readAcceptedStateItem(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  entry: VNextSemanticStateProjectionEntryV01,
) {
  const stateRecord = readVNextCoreRecordV01(db, {
    record_kind: "semantic_state",
    record_id: entry.state_ref.external_id,
    ...input,
  });
  if (!stateRecord) throw new Error("project_home_semantic_state_record_missing");
  const state = rebuildVNextPersistedSemanticStateV01(stateRecord.payload);
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01(stateRecord, {
    workspace_id: state.workspace_id,
    project_id: state.project_id,
    fingerprint: state.integrity.fingerprint,
  });
  const transition = loadValidatedVNextSemanticTransitionRelationV01(db, {
    ...input,
    transition_receipt_id: entry.source_transition_receipt_id,
    transition_receipt_fingerprint: entry.source_transition_receipt_fingerprint,
  });
  const effect = transition.receipt.effects.find(
    (item) => deriveVNextSemanticTargetKeyV01(item.target_ref) === entry.target_key,
  );
  if (
    !effect ||
    effect.after_state.presence !== "present" ||
    !effect.after_state.state_ref ||
    canonicalizeProtocolValueV01(effect.after_state.state_ref) !==
      canonicalizeProtocolValueV01(entry.state_ref) ||
    state.semantic_state_record_id !== stateRecord.record_id ||
    state.created_at !== stateRecord.created_at ||
    state.workspace_id !== input.workspace_id ||
    state.project_id !== input.project_id ||
    state.target_key !== entry.target_key ||
    state.state_content_fingerprint !== entry.state_fingerprint ||
    state.bounded_state_summary !== entry.bounded_state_summary ||
    state.source_proposal_id !== transition.proposal.proposal_id ||
    state.source_proposal_fingerprint !== transition.proposal.integrity.fingerprint ||
    state.source_decision_id !== transition.decision.decision_id ||
    state.source_decision_fingerprint !== transition.decision.integrity.fingerprint ||
    entry.updated_at !== transition.receipt.recorded_at
  ) {
    throw new Error("project_home_semantic_state_lineage_mismatch");
  }
  return {
    summary: safeSummary(entry.bounded_state_summary),
    updated_at: entry.updated_at,
    revision: entry.revision,
    lineage: [
      lineage("episode_delta_proposal", transition.proposal.proposal_id, "source_proposal", transition.proposal.created_at),
      lineage("review_decision", transition.decision.decision_id, "decision", transition.decision.decided_at),
      lineage("state_transition_receipt", transition.receipt.transition_receipt_id, "durable_transition", transition.receipt.recorded_at),
      lineage("semantic_state", state.semantic_state_record_id, "accepted_state", state.created_at),
    ],
  };
}

function readWorkingProjection(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  evaluationTimestamp: string,
): ProjectHomeWorkingProjectionSummaryV01 {
  const record = listVNextCoreRecordsV01(db, {
    ...input,
    record_kinds: ["task_context_packet"],
    limit: 1,
  })[0];
  if (!record) return emptyWorkingProjection();
  const packetResult = validatedPacket(record, input, evaluationTimestamp);
  if (packetResult.status === "expired") return expiredWorkingProjection();
  const packet = packetResult.packet;
  if (!initialPacketProjectionCurrentV01(db, input, packet)) {
    return emptyWorkingProjection();
  }
  if (!packet.current_projection) return emptyWorkingProjection();
  return {
    state: sectionState(
      "available",
      "This is selected working context, not approved project state.",
    ),
    projection_kind: "selected_working_context",
    summary: safeSummary(packet.current_projection.bounded_summary),
    generated_at: packet.generated_at,
    source_currentness: packet.current_projection.currentness.status,
    source_perspective_ref: safeOptionalReference(
      packet.current_projection.perspective_ref,
    ),
    source_revision: null,
    lineage: [
      lineage(
        "task_context_packet",
        packet.packet_id,
        "selected_working_context",
        packet.generated_at,
      ),
    ],
  };
}

function readTaskFrame(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  evaluationTimestamp: string,
): ProjectHomeProjectionV01["coordination"]["task_frame"] {
  const record = listVNextCoreRecordsV01(db, {
    ...input,
    record_kinds: ["task_context_packet"],
    limit: 1,
  })[0];
  if (!record) {
    return {
      state: sectionState(
        "empty",
        "No current TaskContextPacket is available for this project.",
      ),
      packet_id: null,
      packet_fingerprint: null,
      goal: null,
      success_criteria: [],
      non_goals: [],
      required_checks: [],
      forbidden_actions: [],
      tensions: [],
      risks: [],
      gaps: [],
      selected_context_count: 0,
      excluded_context_count: 0,
      packet_generated_at: null,
      packet_currentness: null,
    };
  }
  const packetResult = validatedPacket(record, input, evaluationTimestamp);
  const packet = packetResult.packet;
  if (!initialPacketProjectionCurrentV01(db, input, packet)) {
    return {
      ...taskFrameError(),
      state: sectionState(
        "action_required",
        "The initial work packet was superseded or semantic state changed before later context was compiled.",
      ),
    };
  }
  return {
    state: sectionState(
      packetResult.status === "expired" ||
        packet.source_status.currentness.status === "stale"
        ? "action_required"
        : "available",
      packetResult.status === "expired"
        ? "The latest selected working context is expired and must not be treated as current."
        : "Task intent and selected working context are available from the latest exact packet.",
    ),
    packet_id: packet.packet_id,
    packet_fingerprint: packet.integrity.fingerprint,
    goal: safeSummary(packet.task.goal, TASK_GOAL_LIMIT),
    success_criteria: packet.task.success_criteria
      .slice(0, TASK_DETAIL_LIMIT)
      .map((entry) => safeSummary(entry)),
    non_goals: packet.task.non_goals
      .slice(0, TASK_DETAIL_LIMIT)
      .map((entry) => safeSummary(entry)),
    required_checks: packet.constraints.required_checks
      .slice(0, TASK_DETAIL_LIMIT)
      .map((entry) => safeSummary(entry)),
    forbidden_actions: packet.constraints.forbidden_actions
      .slice(0, TASK_DETAIL_LIMIT)
      .map((entry) => safeSummary(entry)),
    tensions: packet.tensions
      .slice(0, TASK_DETAIL_LIMIT)
      .map((item) => safeSummary(item.summary)),
    risks: packet.risks
      .slice(0, TASK_DETAIL_LIMIT)
      .map((item) => safeSummary(item.summary)),
    gaps: packet.gaps
      .slice(0, TASK_DETAIL_LIMIT)
      .map((item) => safeSummary(item.summary)),
    selected_context_count: packet.selected_context.length,
    excluded_context_count: packet.excluded_context.length,
    packet_generated_at: packet.generated_at,
    packet_currentness:
      packetResult.status === "expired"
        ? "stale"
        : packet.source_status.currentness.status,
  };
}

function readPendingAttention(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  evaluation: { timestamp: string; milliseconds: number },
): ProjectHomePendingAttentionV01 {
  return db.transaction(() => readPendingAttentionSnapshot(db, input, evaluation))();
}

function readPendingAttentionSnapshot(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  evaluation: { timestamp: string; milliseconds: number },
): ProjectHomePendingAttentionV01 {
  const proposalsById = new Map<string, EpisodeDeltaProposalV01>();
  const decisionsById = new Map<string, ReviewDecisionV01>();
  const readDecision = (id: string): ReviewDecisionV01 => {
    const cached = decisionsById.get(id);
    if (cached) return cached;
    const record = readVNextCoreRecordV01(db, {
      ...input,
      record_kind: "review_decision",
      record_id: id,
    });
    if (!record) throw new Error("project_home_decision_lineage_invalid");
    const decision = validatedDecision(record, input);
    cacheAttentionRelation(decisionsById, id, decision);
    return decision;
  };
  const readDecisions = function* () {
    for (const record of iterateVNextCoreRecordsV01(db, {
      ...input,
      record_kind: "review_decision",
    })) {
      yield validatedDecision(record, input);
    }
  };
  const transitionReadSession = createValidatedVNextSemanticTransitionRelationReadSessionV01(
    db,
    input,
  );
  // Validate the whole scoped history, including relations on resolved and
  // undisplayed proposals. Page boundaries are not lineage boundaries.
  validateDecisionLineageForProjection(
    db,
    input,
    readDecisions,
    readDecision,
    proposalsById,
    transitionReadSession,
  );
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...input,
    record_kind: "state_transition_receipt",
  })) {
    transitionReadSession({
      transition_receipt_id: record.record_id,
      transition_receipt_fingerprint: record.fingerprint,
    });
  }
  const decisionApplied = (decision: ReviewDecisionV01): boolean => {
    for (const record of iterateVNextCoreRecordsV01(db, {
      ...input,
      record_kind: "state_transition_receipt",
      source_decision_id: decision.decision_id,
    })) {
      const transition = transitionReadSession({
        transition_receipt_id: record.record_id,
        transition_receipt_fingerprint: record.fingerprint,
      });
      if (transition.decision.integrity.fingerprint === decision.integrity.fingerprint) return true;
    }
    return false;
  };
  let pendingCount = 0;
  let deferredCandidateCount = 0;
  let acceptedAwaitingTransitionCount = 0;
  let pendingDecisionCount = 0;
  const items: ProjectHomePendingAttentionItemV01[] = [];
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...input,
    record_kind: "episode_delta_proposal",
  })) {
    const proposal = validatedProposal(record, input);
    if (proposal.status !== "pending_review") continue;
    // Preserve the existing stable sort, including equal-time prior-reference
    // precedence. A pairwise reduction is not equivalent for that comparator.
    // Retain only this proposal's decision IDs; payloads use the bounded cache.
    const decisionIdsByCandidate = new Map<string, string[]>();
    for (const record of iterateVNextCoreRecordsV01(db, {
      ...input,
      record_kind: "review_decision",
      source_proposal_id: proposal.proposal_id,
    })) {
      const decision = validatedDecision(record, input);
      const ids = decisionIdsByCandidate.get(decision.candidate.candidate_id) ?? [];
      ids.push(decision.decision_id);
      decisionIdsByCandidate.set(decision.candidate.candidate_id, ids);
    }
    const evaluated = (() => {
      const candidateEvaluations = proposal.proposed_deltas.map((candidate) => {
        const ids = decisionIdsByCandidate.get(candidate.candidate_id) ?? [];
        ids.sort((left, right) => compareEffectiveDecisions(readDecision(left), readDecision(right)));
        const attention = resolveCandidateAttention(
          ids[0] ? readDecision(ids[0]) : undefined,
          evaluation,
          decisionApplied,
        );
        const admission = inspectVNextOperatorPilotCandidateAdmissionWithReadSessionV01(
          db,
          {
            config: input,
            proposal,
            candidate,
            candidate_fingerprint: createEpisodeDeltaCandidateFingerprintV01(candidate),
          },
          transitionReadSession,
        );
        return { attention, admission };
      });
      const requiringAttention = candidateEvaluations.filter(
        ({ attention }) =>
          attention.state === "requires_attention" ||
          attention.state === "accepted_awaiting_transition",
      );
      const acceptedAwaitingTransition = candidateEvaluations.filter(
        ({ attention }) => attention.state === "accepted_awaiting_transition",
      );
      const transitionBlocked = acceptedAwaitingTransition.filter(
        ({ admission }) => !admission.decision_allowed.accept,
      );
      return {
        proposal,
        origin: proposalWorkbenchOriginV01(db, input, proposal),
        pendingCandidateCount: requiringAttention.length,
        acceptedAwaitingTransitionCount: acceptedAwaitingTransition.length,
        transitionBlockedCount: transitionBlocked.length,
        transitionBlockedByDrift: transitionBlocked.some(
          ({ admission }) => admission.current_state_status === "drifted",
        ),
        deferredCandidateCount: candidateEvaluations.filter(
          ({ attention }) => attention.state === "deferred",
        ).length,
        attentionReason: summarizeAttentionReasons(
          requiringAttention.map(({ attention }) => attention),
        ),
      };
    })();
    deferredCandidateCount += evaluated.deferredCandidateCount;
    acceptedAwaitingTransitionCount += evaluated.acceptedAwaitingTransitionCount;
    pendingDecisionCount +=
      evaluated.pendingCandidateCount - evaluated.acceptedAwaitingTransitionCount;
    if (evaluated.pendingCandidateCount === 0) continue;
    pendingCount += 1;
    const item: ProjectHomePendingAttentionItemV01 = (() => {
      const {
        proposal,
        origin,
        pendingCandidateCount,
        acceptedAwaitingTransitionCount: proposalTransitionDebt,
        transitionBlockedCount,
        transitionBlockedByDrift,
        attentionReason,
      } = evaluated;
      const strategic = Boolean(proposal.strategic_advantage_transfer);
      const unresolvedDecisionCount = pendingCandidateCount - proposalTransitionDebt;
      const entryState =
        unresolvedDecisionCount > 0
          ? ("pending_proposal" as const)
          : transitionBlockedCount > 0
            ? ("transition_blocked" as const)
            : ("decided_proposal" as const);
      const reason =
        unresolvedDecisionCount > 0
          ? `${attentionReason}${proposalTransitionDebt > 0 ? ` ${proposalTransitionDebt} accepted ${proposalTransitionDebt === 1 ? "decision is" : "decisions are"} also awaiting explicit Transition review.` : ""}`
          : transitionBlockedCount > 0
            ? `${transitionBlockedCount} accepted ${transitionBlockedCount === 1 ? "candidate is" : "candidates are"} currently blocked from Transition eligibility by exact server-side admission checks.`
            : `${proposalTransitionDebt} accepted ${proposalTransitionDebt === 1 ? "decision is" : "decisions are"} awaiting an explicit Transition review.`;
      return {
        attention_id: `proposal:${proposal.proposal_id}`,
        proposal_id: proposal.proposal_id,
        summary: safeSummary(proposal.bounded_summary),
        created_at: proposal.created_at,
        pending_candidate_count: pendingCandidateCount,
        priority:
          transitionBlockedCount > 0 ? 15 : proposalTransitionDebt > 0 ? 20 : strategic ? 30 : 40,
        signals: [
          ...(origin === "interactive" || origin === "policy_triggered" ? [origin] : []),
          ...(strategic ? ["strategic" as const] : []),
          ...(proposalTransitionDebt > 0 ? ["decision_debt" as const] : []),
          ...(transitionBlockedCount > 0 ? ["blocked" as const] : []),
          ...(transitionBlockedByDrift ? ["conflict" as const] : []),
        ],
        reason,
        workbench_entry: createProposalWorkbenchEntryV01({
          ...input,
          proposal_id: proposal.proposal_id,
          entry_state: entryState,
          origin,
          reason,
        }),
        action_href: null,
        action_label:
          transitionBlockedCount > 0
            ? "Inspect Transition blockers"
            : unresolvedDecisionCount === 0 && proposalTransitionDebt > 0
              ? "Review consequence"
              : strategic
                ? "Review strategic candidate"
                : "Review candidate",
        lineage: [
          lineage(
            "episode_delta_proposal",
            proposal.proposal_id,
            "source_proposal",
            proposal.created_at,
          ),
        ],
      };
    })();
    items.push(item);
    items.sort(compareAttentionItems);
    if (items.length > ATTENTION_LIMIT) items.pop();
  }
  return {
    state: sectionState(
      pendingCount ? "action_required" : deferredCandidateCount > 0 ? "available" : "empty",
      pendingCount
        ? `${pendingCount} proposal ${pendingCount === 1 ? "needs" : "need"} review attention.${acceptedAwaitingTransitionCount > 0 ? ` ${acceptedAwaitingTransitionCount} accepted ${acceptedAwaitingTransitionCount === 1 ? "decision is" : "decisions are"} awaiting Transition review.` : ""}${deferredCandidateCount > 0 ? ` ${deferredCandidateCount} ${deferredCandidateCount === 1 ? "candidate remains" : "candidates remain"} deferred.` : ""}`
        : deferredCandidateCount > 0
          ? `No immediate decisions need attention. ${deferredCandidateCount} ${deferredCandidateCount === 1 ? "candidate remains" : "candidates remain"} deferred under recorded revisit semantics.`
          : "No project-scoped decisions currently need attention.",
    ),
    total_count: pendingCount,
    decision_debt: {
      pending_candidate_count: pendingDecisionCount,
      accepted_awaiting_transition_count: acceptedAwaitingTransitionCount,
      deferred_candidate_count: deferredCandidateCount,
    },
    items,
  };
}

function compareAttentionItems(
  left: ProjectHomePendingAttentionItemV01,
  right: ProjectHomePendingAttentionItemV01,
): number {
  return (
    left.priority - right.priority ||
    requireStrictTimestamp(right.created_at, "project_home_attention_timestamp_invalid") -
      requireStrictTimestamp(left.created_at, "project_home_attention_timestamp_invalid") ||
    compareProtocolCodeUnitsV01(left.attention_id, right.attention_id)
  );
}

function cacheAttentionRelation<Value>(cache: Map<string, Value>, id: string, value: Value): void {
  if (cache.size >= ATTENTION_RELATION_CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  cache.set(id, value);
}

type CandidateAttentionResolutionV01 = {
  state:
    | "requires_attention"
    | "accepted_awaiting_transition"
    | "deferred"
    | "terminal";
  reason:
    | "undecided"
    | "revisit_due"
    | "expiry_due"
    | "retracted"
    | "transition_pending"
    | "deferred"
    | "terminal";
};

function resolveCandidateAttention(
  effective: ReviewDecisionV01 | undefined,
  evaluation: { timestamp: string; milliseconds: number },
  decisionApplied: (decision: ReviewDecisionV01) => boolean,
): CandidateAttentionResolutionV01 {
  if (!effective) {
    return { state: "requires_attention", reason: "undecided" };
  }
  if (effective.decision === "accept") {
    return decisionApplied(effective)
      ? { state: "terminal", reason: "terminal" }
      : {
          state: "accepted_awaiting_transition",
          reason: "transition_pending",
        };
  }
  if (["reject", "supersede"].includes(effective.decision)) {
    return { state: "terminal", reason: "terminal" };
  }
  if (effective.decision === "retract") {
    return { state: "requires_attention", reason: "retracted" };
  }
  if (effective.decision !== "defer" || !effective.revisit) {
    throw new Error("project_home_effective_decision_invalid");
  }
  const revisitAt = optionalStrictTimestamp(
    effective.revisit.revisit_at,
    "project_home_defer_revisit_timestamp_invalid",
  );
  const expiresAt = optionalStrictTimestamp(
    effective.revisit.expires_at,
    "project_home_defer_expiry_timestamp_invalid",
  );
  if (expiresAt !== null && evaluation.milliseconds >= expiresAt) {
    return { state: "requires_attention", reason: "expiry_due" };
  }
  if (revisitAt !== null && evaluation.milliseconds >= revisitAt) {
    return { state: "requires_attention", reason: "revisit_due" };
  }
  return { state: "deferred", reason: "deferred" };
}

function compareEffectiveDecisions(
  left: ReviewDecisionV01,
  right: ReviewDecisionV01,
): number {
  const leftReferencesRight = decisionReferences(left, right);
  const rightReferencesLeft = decisionReferences(right, left);
  if (leftReferencesRight !== rightReferencesLeft) {
    return leftReferencesRight ? -1 : 1;
  }
  const timeDifference =
    requireStrictTimestamp(right.decided_at, "project_home_decision_timestamp_invalid") -
    requireStrictTimestamp(left.decided_at, "project_home_decision_timestamp_invalid");
  return timeDifference || compareProtocolCodeUnitsV01(right.decision_id, left.decision_id);
}

function validateDecisionLineageForProjection(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  readDecisions: () => Iterable<ReviewDecisionV01>,
  readDecision: (id: string) => ReviewDecisionV01,
  proposalsById: Map<string, EpisodeDeltaProposalV01>,
  transitionReadSession: VNextSemanticTransitionRelationReadSessionV01,
): void {
  for (const decision of readDecisions()) {
    const proposal = resolveDecisionSourceProposalV01(db, input, decision, proposalsById);
    if (
      validateReviewDecisionAgainstEpisodeDeltaProposalV01(decision, proposal).status !== "valid"
    ) {
      throw new Error("project_home_decision_relation_invalid");
    }
    const decidedAt = requireStrictTimestamp(
      decision.decided_at,
      "project_home_decision_timestamp_invalid",
    );
    for (const binding of decision.lineage.prior_decisions) {
      const prior = readDecision(binding.decision_id);
      const priorTimestamp = prior
        ? requireStrictTimestamp(prior.decided_at, "project_home_prior_decision_timestamp_invalid")
        : null;
      const sameCandidateLineage =
        prior?.source_proposal.proposal_id === decision.source_proposal.proposal_id &&
        prior?.candidate.candidate_id === decision.candidate.candidate_id;
      const validLineage = proposal.project_verify_lifecycle
        ? prior !== undefined &&
          projectVerifyLifecycleDecisionReferencesPriorV01(
            db,
            proposal,
            decision,
            prior,
            transitionReadSession,
          )
        : sameCandidateLineage;
      if (
        !prior ||
        prior.integrity.fingerprint !== binding.decision_fingerprint ||
        !validLineage ||
        priorTimestamp === null ||
        priorTimestamp > decidedAt
      ) {
        throw new Error("project_home_decision_lineage_invalid");
      }
    }
  }
  // Every edge above is non-increasing in time, so a cycle can only use
  // equal-time edges. Walk those iteratively; retain only the active path
  // and a bounded cache, not every historical decision or a recursive stack.
  const visited = new Map<string, true>();
  for (const root of readDecisions()) {
    if (visited.has(root.decision_id)) continue;
    const visiting = new Set([root.decision_id]);
    const stack = [{ id: root.decision_id, next: 0 }];
    while (stack.length > 0) {
      const frame = stack.at(-1)!;
      const decision = readDecision(frame.id);
      const binding = decision.lineage.prior_decisions[frame.next++];
      if (!binding) {
        stack.pop();
        visiting.delete(frame.id);
        cacheAttentionRelation(visited, frame.id, true);
        continue;
      }
      const prior = readDecision(binding.decision_id);
      if (Date.parse(prior.decided_at) !== Date.parse(decision.decided_at)) continue;
      if (visiting.has(prior.decision_id)) throw new Error("project_home_decision_lineage_cycle");
      if (!visited.has(prior.decision_id)) {
        visiting.add(prior.decision_id);
        stack.push({ id: prior.decision_id, next: 0 });
      }
    }
  }
}

function resolveDecisionSourceProposalV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  decision: ReviewDecisionV01,
  proposalsById: Map<string, EpisodeDeltaProposalV01>,
): EpisodeDeltaProposalV01 {
  const cached = proposalsById.get(decision.source_proposal.proposal_id);
  const proposal = cached ?? (() => {
    const record = readVNextCoreRecordV01(db, {
      ...input,
      record_kind: "episode_delta_proposal",
      record_id: decision.source_proposal.proposal_id,
    });
    if (!record) throw new Error("project_home_decision_proposal_missing");
    const loaded = validatedProposal(record, input);
    cacheAttentionRelation(proposalsById, loaded.proposal_id, loaded);
    return loaded;
  })();
  if (
    proposal.integrity.fingerprint !==
    decision.source_proposal.proposal_fingerprint
  ) {
    throw new Error("project_home_decision_proposal_conflict");
  }
  return proposal;
}

function projectVerifyLifecycleDecisionReferencesPriorV01(
  db: Database.Database,
  proposal: EpisodeDeltaProposalV01,
  decision: ReviewDecisionV01,
  prior: ReviewDecisionV01,
  transitionReadSession: VNextSemanticTransitionRelationReadSessionV01,
): boolean {
  try {
    if (
      proposal.integrity.fingerprint !==
        decision.source_proposal.proposal_fingerprint ||
      validateReviewDecisionAgainstEpisodeDeltaProposalV01(decision, proposal)
        .status !== "valid"
    ) {
      return false;
    }
    assertProjectVerifyLifecycleProposalFullSourceBoundWithReadSessionV01(
      db,
      proposal,
      transitionReadSession,
    );
    const profile = proposal.project_verify_lifecycle;
    const head = profile?.current_head_expectation;
    const operation = profile?.lifecycle_binding.selected_record_operation_intent;
    const applyingDecision =
      operation === "supersede"
        ? "supersede"
        : operation === "retract"
          ? "retract"
          : "accept";
    if (
      !profile ||
      profile.lifecycle_binding.selected_record_revision < 2 ||
      decision.decision !== applyingDecision ||
      decision.lineage.prior_decisions.length !== 1 ||
      head?.presence !== "present" ||
      !head.source_transition_receipt_id ||
      !head.source_transition_receipt_fingerprint
    ) {
      return false;
    }
    const priorTransition = transitionReadSession({
      transition_receipt_id: head.source_transition_receipt_id,
      transition_receipt_fingerprint:
        head.source_transition_receipt_fingerprint,
    });
    return (
      priorTransition.decision.decision_id === prior.decision_id &&
        priorTransition.decision.integrity.fingerprint ===
          prior.integrity.fingerprint &&
        canonicalizeProtocolValueV01(priorTransition.decision) ===
          canonicalizeProtocolValueV01(prior) &&
        priorTransition.proposal.proposal_id ===
          prior.source_proposal.proposal_id &&
        priorTransition.proposal.integrity.fingerprint ===
          prior.source_proposal.proposal_fingerprint
    );
  } catch {
    return false;
  }
}

function decisionReferences(
  decision: ReviewDecisionV01,
  possiblePrior: ReviewDecisionV01,
): boolean {
  return decision.lineage.prior_decisions.some(
    (binding) =>
      binding.decision_id === possiblePrior.decision_id &&
      binding.decision_fingerprint === possiblePrior.integrity.fingerprint,
  );
}

function summarizeAttentionReasons(
  candidates: CandidateAttentionResolutionV01[],
): string {
  const reasons = new Set(candidates.map((candidate) => candidate.reason));
  if (reasons.has("expiry_due") && reasons.has("revisit_due")) {
    return "Deferred review times or expiries have arrived.";
  }
  if (reasons.has("expiry_due")) {
    return "A deferred review expiry has arrived.";
  }
  if (reasons.has("revisit_due")) {
    return "A deferred review time has arrived.";
  }
  if (reasons.has("retracted")) {
    return "A prior decision was retracted and requires review.";
  }
  const count = candidates.length;
  return `${count} ${count === 1 ? "decision still requires" : "decisions still require"} review.`;
}

function optionalStrictTimestamp(value: string | null, errorCode: string): number | null {
  return value === null ? null : requireStrictTimestamp(value, errorCode);
}

function requireStrictTimestamp(value: string, errorCode: string): number {
  const parsed = parseStrictIsoTimestampV01(value);
  if (parsed === null) throw new Error(errorCode);
  return parsed;
}

function composeProjectAttentionV01(input: {
  db: Database.Database;
  input: { workspace_id: string; project_id: string };
  operator_config: VNextLocalOperatorPilotConfigV01 | null;
  proposal_attention: ProjectHomePendingAttentionV01;
  run_results: ProjectHomeRunResultsV01;
  automation: ProjectHomeProjectionV01["automation"];
  working_projection: ProjectHomeWorkingProjectionSummaryV01;
  evaluation_timestamp: string;
}): ProjectHomePendingAttentionV01 {
  const items = input.proposal_attention.items.map((item) => ({
    ...item,
    signals: [...item.signals],
  }));
  const baseAttentionIds = new Set(items.map((item) => item.attention_id));
  const extraAttentionIds = new Set<string>();
  const automationReviewProposalId =
    input.automation.cycle.review_proposal_id;

  const append = (
    item: ProjectHomePendingAttentionItemV01,
    countAsExtra = true,
  ): void => {
    if (
      baseAttentionIds.has(item.attention_id) ||
      extraAttentionIds.has(item.attention_id)
    ) {
      return;
    }
    if (countAsExtra) extraAttentionIds.add(item.attention_id);
    else baseAttentionIds.add(item.attention_id);
    items.push(item);
  };

  if (automationReviewProposalId) {
    let automationProposal = items.find(
      (item) => item.proposal_id === automationReviewProposalId,
    );
    if (!automationProposal) {
      const record = readVNextCoreRecordV01(input.db, {
        ...input.input,
        record_kind: "episode_delta_proposal",
        record_id: automationReviewProposalId,
      });
      if (!record) {
        throw new Error("project_home_automation_review_proposal_missing");
      }
      const proposal = validatedProposal(record, input.input);
      const reason =
        "Bounded automation stopped at review-needed; no ReviewDecision or Transition was created automatically.";
      const item = {
        attention_id: `proposal:${proposal.proposal_id}`,
        proposal_id: proposal.proposal_id,
        summary: safeSummary(proposal.bounded_summary),
        created_at: proposal.created_at,
        pending_candidate_count: proposal.proposed_deltas.length,
        priority: 25,
        signals: [
          "policy_triggered" as const,
          ...(proposal.strategic_advantage_transfer
            ? (["strategic"] as const)
            : []),
        ],
        reason,
        workbench_entry: createProposalWorkbenchEntryV01({
          ...input.input,
          proposal_id: proposal.proposal_id,
          entry_state: "pending_proposal",
          origin: "policy_triggered",
          reason,
        }),
        action_href: null,
        action_label: "Review automated candidate",
        lineage: [
          lineage(
            "episode_delta_proposal",
            proposal.proposal_id,
            "source_proposal",
            proposal.created_at,
          ),
        ],
      } satisfies ProjectHomePendingAttentionItemV01;
      append(item, false);
      automationProposal = item;
    }
    if (automationProposal) {
      const reason =
        "Bounded automation stopped at review-needed; no ReviewDecision or Transition was created automatically.";
      automationProposal.priority = 25;
      automationProposal.signals = [
        "policy_triggered",
        ...automationProposal.signals.filter(
          (signal) =>
            signal !== "interactive" &&
            signal !== "policy_triggered" &&
            signal !== "feedback",
        ),
      ];
      automationProposal.reason = reason;
      automationProposal.workbench_entry = createProposalWorkbenchEntryV01({
        ...input.input,
        proposal_id: automationReviewProposalId,
        entry_state: "pending_proposal",
        origin: "policy_triggered",
        reason,
      });
      automationProposal.action_label = "Review automated candidate";
    }
  }

  const pendingContextUseReview = input.operator_config
    ? resolveVNextOperatorPilotPendingContextUseReviewV01(input.db, {
        config: input.operator_config,
        continuity: projectVNextOperatorPilotContinuityV01(input.db, {
          config: input.operator_config,
          clock: { now: () => input.evaluation_timestamp },
        }),
      })
    : null;
  if (pendingContextUseReview) {
    const record = readVNextCoreRecordV01(input.db, {
      ...input.input,
      record_kind: "episode_delta_proposal",
      record_id: pendingContextUseReview.proposal_id,
    });
    if (!record) {
      throw new Error("project_home_context_feedback_proposal_missing");
    }
    const proposal = validatedProposal(record, input.input);
    if (
      proposal.integrity.fingerprint !==
      pendingContextUseReview.proposal_fingerprint
    ) {
      throw new Error("project_home_context_feedback_proposal_conflict");
    }
    const laterResult = readProjectRunResultDetailV01(input.db, {
      ...input.input,
      receipt_id: pendingContextUseReview.later_run_receipt_id,
    });
    if (
      laterResult.identity.receipt_fingerprint !==
      pendingContextUseReview.later_run_receipt_fingerprint
    ) {
      throw new Error("project_home_context_feedback_receipt_conflict");
    }
    const origin = laterResult.summary.mode;
    const reason =
      "The applied candidate has exact later-context feedback waiting for explicit review.";
    const workbenchEntry = createProposalWorkbenchEntryV01({
      ...input.input,
      proposal_id: proposal.proposal_id,
      entry_state: "feedback_needed",
      origin,
      reason,
    });
    if (
      input.automation.cycle.feedback_needed &&
      (input.automation.cycle.feedback_proposal_id !== proposal.proposal_id ||
        input.automation.cycle.feedback_href !== workbenchEntry.href)
    ) {
      throw new Error("project_home_automation_feedback_binding_conflict");
    }
    append({
      attention_id: `feedback:${proposal.proposal_id}`,
      proposal_id: proposal.proposal_id,
      summary: safeSummary(proposal.bounded_summary),
      created_at: laterResult.summary.recorded_at,
      pending_candidate_count: 0,
      priority: 10,
      signals: [
        ...(origin === "unknown" ? [] : [origin]),
        "feedback",
      ],
      reason,
      workbench_entry: workbenchEntry,
      action_href: null,
      action_label: "Review later-context feedback",
      lineage: [
        lineage(
          "episode_delta_proposal",
          proposal.proposal_id,
          "source_proposal",
          proposal.created_at,
        ),
        lineage(
          "run_receipt",
          pendingContextUseReview.later_run_receipt_id,
          "run_result",
          laterResult.summary.recorded_at,
        ),
      ],
    });
  }

  const latestResult = input.run_results.latest_result;
  const resultEntry = input.run_results.workbench_entry;
  if (
    latestResult &&
    resultEntry &&
    !items.some((item) => item.workbench_entry?.href === resultEntry.href)
  ) {
    const blocked = [
      "blocked",
      "verification_failed",
      "receipt_unavailable",
      "reconciliation_required",
    ].includes(latestResult.review_attention);
    const conflict = latestResult.review_attention === "reconciliation_required";
    append({
      attention_id: `result:${latestResult.receipt_ref}`,
      proposal_id:
        resultEntry.source.record_kind === "episode_delta_proposal"
          ? resultEntry.source.record_id
          : null,
      summary: safeSummary(latestResult.summary),
      created_at: latestResult.recorded_at,
      pending_candidate_count: 0,
      priority: blocked ? 35 : 55,
      signals: [
        ...(latestResult.mode === "unknown" ? [] : [latestResult.mode]),
        ...(blocked ? (["blocked"] as const) : []),
        ...(conflict ? (["conflict"] as const) : []),
      ],
      reason: safeSummary(resultEntry.reason),
      workbench_entry: resultEntry,
      action_href: null,
      action_label: resultEntry.action_label,
      lineage: [
        lineage(
          "run_receipt",
          latestResult.receipt_ref,
          "run_result",
          latestResult.recorded_at,
        ),
      ],
    });
  }

  if (input.run_results.current_run?.reconciliation_required) {
    append({
      attention_id: `run-reconciliation:${input.run_results.current_run.run_ref}`,
      proposal_id: null,
      summary: "The current native-host run requires bounded reconciliation.",
      created_at: input.run_results.current_run.updated_at,
      pending_candidate_count: 0,
      priority: 12,
      signals: [
        ...(input.run_results.current_run.mode === "unknown"
          ? []
          : [input.run_results.current_run.mode]),
        "blocked",
        "conflict",
      ],
      reason:
        "The recorded host lifecycle and durable run state disagree; review bounded controls before continuing.",
      workbench_entry: null,
      action_href: "#project-controls",
      action_label: "Review run controls",
      lineage: [],
    });
  }

  const automationStatus = input.automation.cycle.status;
  if (
    [
      "proposal_settlement_pending",
      "proposal_settlement_failed",
      "reconciliation_required",
      "grant_required",
      "grant_expired",
      "capability_unavailable",
      "policy_denied",
      "failed",
      "timed_out",
      "cancelled",
    ].includes(automationStatus)
  ) {
    const conflict = automationStatus === "reconciliation_required";
    append({
      attention_id: `automation:${automationStatus}`,
      proposal_id: input.automation.cycle.run?.proposal_id ?? null,
      summary: input.automation.cycle.work_source?.label
        ? safeSummary(input.automation.cycle.work_source.label)
        : "Bounded automation requires attention.",
      created_at: input.evaluation_timestamp,
      pending_candidate_count: 0,
      priority: 18,
      signals: [
        "policy_triggered",
        "blocked",
        ...(conflict ? (["conflict"] as const) : []),
      ],
      reason: safeSummary(input.automation.cycle.stop_reason),
      workbench_entry: null,
      action_href: "#project-controls",
      action_label: input.automation.cycle.retryable
        ? "Review retry eligibility"
        : "Review automation state",
      lineage: [],
    });
  }

  if (
    ["stale", "partial"].includes(
      input.working_projection.source_currentness ?? "",
    )
  ) {
    const reason =
      input.working_projection.source_currentness === "stale"
        ? "Selected working context is stale and should be verified before the next semantic decision."
        : "Selected working context is partial; review its known gaps before deciding.";
    append({
      attention_id: `working-context:${input.working_projection.source_currentness}`,
      proposal_id: null,
      summary: input.working_projection.summary ?? "Selected working context",
      created_at:
        input.working_projection.generated_at ?? input.evaluation_timestamp,
      pending_candidate_count: 0,
      priority: 60,
      signals: ["stale"],
      reason,
      workbench_entry: createProjectReviewWorkbenchEntryV01({
        ...input.input,
        reason,
        review_required: true,
      }),
      action_href: null,
      action_label: "Verify selected context",
      lineage: input.working_projection.lineage,
    });
  }

  items.sort(
    (left, right) =>
      left.priority - right.priority ||
      requireStrictTimestamp(
        right.created_at,
        "project_home_attention_timestamp_invalid",
      ) -
        requireStrictTimestamp(
          left.created_at,
          "project_home_attention_timestamp_invalid",
        ) ||
      compareProtocolCodeUnitsV01(left.attention_id, right.attention_id),
  );
  const totalCount = input.proposal_attention.total_count + extraAttentionIds.size;
  const attentionReadFailed = input.proposal_attention.state.status === "error";
  return {
    state: sectionState(
      attentionReadFailed
        ? "error"
        : totalCount > 0
          ? "action_required"
          : input.proposal_attention.state.status,
      attentionReadFailed
        ? "Some project attention could not be validated safely; independently verified items remain available."
        : totalCount > 0
        ? `${totalCount} project-scoped ${totalCount === 1 ? "item requires" : "items require"} attention, ordered by consequence and currentness.`
        : input.proposal_attention.state.message,
    ),
    total_count: totalCount,
    decision_debt: input.proposal_attention.decision_debt,
    items: items.slice(0, ATTENTION_LIMIT),
  };
}

function projectCoordinationStateV01(input: {
  accepted_state: ProjectHomeSectionStateV01;
  working_projection: ProjectHomeSectionStateV01;
  task_frame: ProjectHomeSectionStateV01;
  attention: ProjectHomeSectionStateV01;
  recent_activity: ProjectHomeSectionStateV01;
  run_results: ProjectHomeSectionStateV01;
  automation: ProjectHomeSectionStateV01;
  attention_count: number;
}): ProjectHomeSectionStateV01 {
  const sections = [
    input.accepted_state,
    input.working_projection,
    input.task_frame,
    input.attention,
    input.recent_activity,
    input.run_results,
    input.automation,
  ];
  if (sections.some((state) => state.status === "error")) {
    return sectionState(
      "error",
      "Some current project coordinates could not be validated safely; verified sections remain read-only.",
    );
  }
  if (
    input.attention_count > 0 ||
    sections.some(
      (state) =>
        state.status === "action_required" || state.status === "unavailable",
    )
  ) {
    return sectionState(
      "action_required",
      "Current project coordinates include attention, stale context, or unavailable material that should be reviewed.",
    );
  }
  return sectionState(
    "available",
    "Current project coordinates are available; no immediate review debt is recorded.",
  );
}

function readRecentActivity(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  operatorId: string | null,
): ProjectHomeRecentActivityV01 {
  const records = listVNextCoreRecordsV01(db, {
    ...input,
    record_kinds: ["state_transition_receipt", "review_decision", "run_receipt"],
    limit: ACTIVITY_SCAN_LIMIT,
  });
  const items = records.map((record): ProjectHomeActivityItemV01 => {
    if (record.record_kind === "state_transition_receipt") {
      const transition = loadValidatedVNextSemanticTransitionRelationV01(db, {
        ...input,
        transition_receipt_id: record.record_id,
        transition_receipt_fingerprint: record.fingerprint,
      });
      const operations = [...new Set(transition.receipt.effects.map((effect) => effect.operation))].join(", ");
      return {
        activity_kind: "accepted_transition",
        summary: safeSummary(`Accepted-state ${operations}: ${transition.proposal.bounded_summary}`),
        occurred_at: transition.receipt.recorded_at,
        outcome: "Applied durable transition",
        workbench_entry: createProposalWorkbenchEntryV01({
          ...input,
          proposal_id: transition.proposal.proposal_id,
          entry_state: "transition_applied",
          origin: "unknown",
          reason:
            "Review the immutable applied Transition and its later-context consequence.",
        }),
        lineage: [
          lineage("episode_delta_proposal", transition.proposal.proposal_id, "source_proposal", transition.proposal.created_at),
          lineage("review_decision", transition.decision.decision_id, "decision", transition.decision.decided_at),
          lineage("state_transition_receipt", transition.receipt.transition_receipt_id, "durable_transition", transition.receipt.recorded_at),
        ],
      };
    }
    if (record.record_kind === "review_decision") {
      const decision = validatedDecision(record, input);
      const proposalRecord = readVNextCoreRecordV01(db, {
        ...input,
        record_kind: "episode_delta_proposal",
        record_id: decision.source_proposal.proposal_id,
      });
      if (!proposalRecord) throw new Error("project_home_decision_proposal_missing");
      const proposal = validatedProposal(proposalRecord, input);
      if (
        validateReviewDecisionAgainstEpisodeDeltaProposalV01(decision, proposal).status !==
        "valid"
      ) {
        throw new Error("project_home_decision_relation_invalid");
      }
      return {
        activity_kind: "review_decision",
        summary: safeSummary(`${decisionLabel(decision.decision)}: ${proposal.bounded_summary}`),
        occurred_at: decision.decided_at,
        outcome: decisionLabel(decision.decision),
        workbench_entry: createProposalWorkbenchEntryV01({
          ...input,
          proposal_id: proposal.proposal_id,
          entry_state: "decided_proposal",
          origin: "unknown",
          reason:
            "Review the recorded decision separately from Transition eligibility and application.",
        }),
        lineage: [
          lineage("episode_delta_proposal", proposal.proposal_id, "source_proposal", proposal.created_at),
          lineage("review_decision", decision.decision_id, "decision", decision.decided_at),
        ],
      };
    }
    const receipt = validatedRunReceipt(record, input);
    return {
      activity_kind: "run_receipt",
      summary: safeSummary(receipt.result_summary.summary),
      occurred_at: receipt.finished_at ?? receipt.recorded_at,
      outcome: `Run ${receipt.execution.status}; verification ${receipt.verification.status}`,
      workbench_entry: createRunResultWorkbenchEntryV01({
        ...input,
        receipt_id: receipt.receipt_id,
        entry_state: "result_only",
        origin: "unknown",
        reason:
          "Open the immutable result and verify its available assessment or candidate state.",
      }),
      lineage: [
        lineage("run_receipt", receipt.receipt_id, "run_result", receipt.recorded_at),
      ],
    };
  });
  // Use immutable record identities. Event times can tie or arrive out of order.
  const scope = createProtocolSha256V01(canonicalizeProtocolValueV01([
    "recent-activity.v1", input.workspace_id, input.project_id, operatorId,
  ]));
  const keys = new Map(items.map((item, index) => {
    const record = records[index]!;
    return [item, createProtocolSha256V01(canonicalizeProtocolValueV01([
      scope, record.record_kind, record.record_id, record.fingerprint,
    ]))] as const;
  }));
  items.sort((left, right) =>
    requireStrictTimestamp(
      right.occurred_at,
      "project_home_activity_timestamp_invalid",
    ) -
      requireStrictTimestamp(
        left.occurred_at,
        "project_home_activity_timestamp_invalid",
      ) ||
    compareProtocolCodeUnitsV01(left.activity_kind, right.activity_kind) ||
    compareProtocolCodeUnitsV01(
      left.lineage[0]!.record_id,
      right.lineage[0]!.record_id,
    ),
  );
  const bounded = items.slice(0, ACTIVITY_LIMIT);
  return {
    state: sectionState(
      bounded.length ? "available" : "empty",
      bounded.length
        ? "Recent decisions, durable transitions, and run results for this project."
        : "No meaningful project activity has been recorded yet.",
    ),
    items: bounded,
    comparison: {
      scope,
      entry_keys: bounded.map((item) => keys.get(item)!),
      has_older: items.length > bounded.length,
    },
  };
}

function buildNextMoves(input: {
  project_id: string;
  root_availability: ProjectRootAvailabilityV01;
  is_active: boolean;
  accepted_state: ProjectHomeAcceptedStateSummaryV01;
  attention: ProjectHomePendingAttentionV01;
  primary_action: ProjectHomeProjectionV01["coordination"]["primary_action"];
  automation_status: ProjectHomeProjectionV01["automation"]["status"];
  personal_perspective_status: ProjectHomeProjectionV01["personal_perspective"]["status"];
}): ProjectHomeNextMoveV01[] {
  const moves: ProjectHomeNextMoveV01[] = [];
  if (input.root_availability !== "available") {
    moves.push({
      move_id: "recover_root",
      label: "Locate the project folder",
      reason: "The saved project root is not currently available.",
      href: "/projects#recent-projects",
      caused_by: [`root_availability:${input.root_availability}`],
    });
  }
  if (input.is_active && input.primary_action) {
    moves.push({
      move_id: "open_workbench",
      label: input.primary_action.action_label,
      reason: input.primary_action.reason,
      href: input.primary_action.href,
      caused_by: [
        `workbench_entry:${input.primary_action.entry_state}`,
        `pending_attention:${input.attention.total_count}`,
      ],
    });
  }
  if (!input.is_active) {
    moves.push({
      move_id: "make_active",
      label: "Make this project active",
      reason: "This deep link is read-only until you explicitly switch projects.",
      href: null,
      caused_by: ["active_project:mismatch"],
    });
  }
  if (input.is_active && input.automation_status === "not_configured") {
    moves.push({
      move_id: "configure_automation",
      label: "Configure project automation",
      reason: "Choose whether this project may reach bounded policy-triggered admission checks.",
      href: "#project-controls",
      caused_by: ["automation:not_configured"],
    });
  }
  if (input.is_active && input.automation_status === "paused") {
    moves.push({
      move_id: "review_paused_automation",
      label: "Review paused automation",
      reason: "New policy-triggered work remains blocked until you explicitly resume or disable it.",
      href: "#project-controls",
      caused_by: ["automation:paused"],
    });
  }
  if (
    input.is_active &&
    input.personal_perspective_status === "not_configured"
  ) {
    moves.push({
      move_id: "choose_personal_perspective_scope",
      label: "Choose Personal Perspective scope",
      reason: "Nothing personal is included until you make an explicit project choice.",
      href: "#project-controls",
      caused_by: ["personal_perspective:not_configured"],
    });
  }
  if (input.accepted_state.total_count > 0) {
    moves.push({
      move_id: "review_current_state",
      label: "Review accepted project state",
      reason: "Resume from the latest approved state and its decision lineage.",
      href: "#accepted-state",
      caused_by: [`accepted_state:${input.accepted_state.total_count}`],
    });
  }
  if (moves.length < NEXT_MOVE_LIMIT) {
    moves.push({
      move_id: "return_to_projects",
      label: "Open project selection",
      reason: "Add, recover, remove, or explicitly switch local projects.",
      href: "/projects",
      caused_by: ["project_lifecycle:available"],
    });
  }
  return moves.slice(0, NEXT_MOVE_LIMIT);
}

function readPersonalPerspectiveTaskBasis(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  evaluationTimestamp: string,
): ProjectHomeProjectionV01["personal_perspective"]["task_basis"] {
  const record = listVNextCoreRecordsV01(db, {
    ...input,
    record_kinds: ["task_context_packet"],
    limit: 1,
  })[0];
  if (!record) return null;
  const packetResult = validatedPacket(record, input, evaluationTimestamp);
  if (packetResult.status === "expired") return null;
  const selected = packetResult.packet.selected_context.filter(
    isPersonalPerspectiveSelectedEntryV01,
  );
  if (selected.length === 0) return null;
  return {
    packet_id: packetResult.packet.packet_id,
    packet_fingerprint: packetResult.packet.integrity.fingerprint,
    packet_generated_at: packetResult.packet.generated_at,
    inspector_href: projectClientHref(createSharedInspectorHrefV01({
      target_kind: "personal_perspective_inclusion",
      packet_id: packetResult.packet.packet_id,
      packet_fingerprint: packetResult.packet.integrity.fingerprint,
    }), input.project_id),
    selected_count: selected.length,
    items: selected.slice(0, PERSONAL_BASIS_LIMIT).map((entry) => ({
      summary:
        entry.bounded_summary === null
          ? null
          : safeSummary(entry.bounded_summary),
      why_included: safeSummary(entry.why_included),
      currentness: entry.currentness.status,
      trust_class: entry.trust_class,
    })),
  };
}

function validatedProposal(
  record: VNextCoreRecordEnvelopeV01,
  input: { workspace_id: string; project_id: string },
): EpisodeDeltaProposalV01 {
  if (record.record_kind !== "episode_delta_proposal" || validateEpisodeDeltaProposalV01(record.payload).status !== "valid") {
    throw new Error("project_home_proposal_invalid");
  }
  const proposal = record.payload as EpisodeDeltaProposalV01;
  assertRecordBinding(record, input, proposal.integrity.fingerprint);
  if (record.record_id !== proposal.proposal_id || record.created_at !== proposal.created_at) {
    throw new Error("project_home_proposal_envelope_mismatch");
  }
  return proposal;
}

function validatedDecision(
  record: VNextCoreRecordEnvelopeV01,
  input: { workspace_id: string; project_id: string },
): ReviewDecisionV01 {
  if (record.record_kind !== "review_decision" || validateReviewDecisionV01(record.payload).status !== "valid") {
    throw new Error("project_home_decision_invalid");
  }
  const decision = record.payload as ReviewDecisionV01;
  assertRecordBinding(record, input, decision.integrity.fingerprint);
  if (record.record_id !== decision.decision_id || record.created_at !== decision.decided_at) {
    throw new Error("project_home_decision_envelope_mismatch");
  }
  return decision;
}

function validatedRunReceipt(
  record: VNextCoreRecordEnvelopeV01,
  input: { workspace_id: string; project_id: string },
): RunReceiptV01 {
  if (record.record_kind !== "run_receipt" || validateRunReceiptV01(record.payload).status !== "valid") {
    throw new Error("project_home_run_receipt_invalid");
  }
  const receipt = record.payload as RunReceiptV01;
  assertRecordBinding(record, input, receipt.integrity.fingerprint);
  if (
    record.record_id !== receipt.receipt_id ||
    record.created_at !== receipt.recorded_at ||
    record.idempotency_key !== receipt.idempotency_key
  ) {
    throw new Error("project_home_run_receipt_envelope_mismatch");
  }
  return receipt;
}

function validatedPacket(
  record: VNextCoreRecordEnvelopeV01,
  input: { workspace_id: string; project_id: string },
  evaluationTimestamp: string,
):
  | { status: "available"; packet: TaskContextPacketV01 }
  | { status: "expired"; packet: TaskContextPacketV01 } {
  if (record.record_kind !== "task_context_packet") {
    throw new Error("project_home_task_context_packet_invalid");
  }
  const validation = validateTaskContextPacketV01(record.payload, {
    evaluated_at: evaluationTimestamp,
  });
  const expiredOnly =
    validation.errors.length === 1 &&
    validation.errors[0]?.code === "packet_expired";
  if (validation.status !== "valid" && !expiredOnly) {
    throw new Error("project_home_task_context_packet_invalid");
  }
  const packet = record.payload as TaskContextPacketV01;
  assertRecordBinding(record, input, packet.integrity.fingerprint);
  if (record.record_id !== packet.packet_id || record.created_at !== packet.generated_at) {
    throw new Error("project_home_task_context_packet_envelope_mismatch");
  }
  return expiredOnly
    ? { status: "expired", packet }
    : { status: "available", packet };
}

function initialPacketProjectionCurrentV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  packet: TaskContextPacketV01,
): boolean {
  if (
    ![
      INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
      PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01,
      PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01,
      VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
    ].some((contract) =>
      packet.compatibility.source_contracts.includes(contract),
    )
  ) {
    return true;
  }
  return inspectVNextOperatorPilotPacketLineageV01(db, {
    config: {
      enabled: true,
      workspace_id: input.workspace_id,
      project_id: input.project_id,
      operator_id: "project-home-read",
      database_path: ":bounded-read:",
    },
    packet_id: packet.packet_id,
    packet_fingerprint: packet.integrity.fingerprint,
  }).projection_current;
}

function assertRecordBinding(
  record: VNextCoreRecordEnvelopeV01,
  input: { workspace_id: string; project_id: string },
  fingerprint: string,
) {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01(record, {
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    fingerprint,
  });
}

function emptyWorkingProjection(): ProjectHomeWorkingProjectionSummaryV01 {
  return {
    state: sectionState(
      "empty",
      "No canonical project-scoped Perspective or selected working projection exists yet.",
    ),
    projection_kind: null,
    summary: null,
    generated_at: null,
    source_currentness: null,
    source_perspective_ref: null,
    source_revision: null,
    lineage: [],
  };
}

function expiredWorkingProjection(): ProjectHomeWorkingProjectionSummaryV01 {
  return {
    state: sectionState(
      "unavailable",
      "The latest selected working context has expired.",
    ),
    projection_kind: null,
    summary: null,
    generated_at: null,
    source_currentness: null,
    source_perspective_ref: null,
    source_revision: null,
    lineage: [],
  };
}

function readSectionSafely<T>(reader: () => T, fallback: () => T): T {
  try {
    return reader();
  } catch {
    return fallback();
  }
}

async function readCapabilitiesSafely(
  reader?: ProjectHomeCapabilityStatusReaderV01,
): Promise<ProjectHomeCapabilitiesSummaryV01> {
  try {
    return await readProjectHomeCapabilityStatusesV01(reader);
  } catch {
    return {
      state: sectionState(
        "error",
        "Capability status could not be read safely. Project continuity is still available.",
      ),
      items: PROJECT_HOME_CAPABILITIES_V01.map((capability) => ({
        capability,
        status: "unavailable",
        summary: DEFAULT_CAPABILITY_SUMMARIES[capability],
        verification: "not_remotely_verified",
      })),
    };
  }
}

function acceptedStateError(): ProjectHomeAcceptedStateSummaryV01 {
  return {
    state: sectionState(
      "error",
      "Approved state could not be verified from its durable lineage.",
    ),
    total_count: 0,
    items: [],
  };
}

function workingProjectionError(): ProjectHomeWorkingProjectionSummaryV01 {
  return {
    ...emptyWorkingProjection(),
    state: sectionState(
      "error",
      "Selected working context could not be validated safely.",
    ),
  };
}

function taskFrameError(): ProjectHomeProjectionV01["coordination"]["task_frame"] {
  return {
    state: sectionState(
      "error",
      "Task intent and selected working context could not be validated safely.",
    ),
    packet_id: null,
    packet_fingerprint: null,
    goal: null,
    success_criteria: [],
    non_goals: [],
    required_checks: [],
    forbidden_actions: [],
    tensions: [],
    risks: [],
    gaps: [],
    selected_context_count: 0,
    excluded_context_count: 0,
    packet_generated_at: null,
    packet_currentness: null,
  };
}

function attentionError(): ProjectHomePendingAttentionV01 {
  return {
    state: sectionState(
      "error",
      "Pending decision records could not be validated safely.",
    ),
    total_count: 0,
    decision_debt: {
      pending_candidate_count: 0,
      accepted_awaiting_transition_count: 0,
      deferred_candidate_count: 0,
    },
    items: [],
  };
}

function activityError(): ProjectHomeRecentActivityV01 {
  return {
    state: sectionState(
      "error",
      "Recent project activity could not be validated safely.",
    ),
    items: [],
  };
}

function projectHomeRunResultsV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
): ProjectHomeRunResultsV01 {
  const overview = readProjectRunResultOverviewV01(db, input);
  const linked = overview.latest_result
    ? readProjectRunResultDetailWithTaskV01(db, {
        ...input,
        receipt_id: overview.latest_result.receipt_ref,
      })
    : null;
  const workbenchEntry = linked
    ? (() => {
        const { detail } = linked;
        const origin = workbenchOrigin(detail.summary.mode);
        return createRunResultWorkbenchEntryV01({
          ...input,
          receipt_id: detail.summary.receipt_ref,
          entry_state:
            detail.criterion_assessment.status === "available"
              ? "assessment"
              : "result_only",
          origin,
          reason:
            detail.automation?.stopped_at_review_needed === true
              ? "Verify the automated result before opening its source-bound candidate; no automatic decision or Transition occurred."
              : detail.criterion_assessment.status === "available"
              ? "Verify the result and its non-authoritative criterion assessment."
              : "Inspect the immutable result before any semantic review is possible.",
        });
      })()
    : null;
  const state = overview.current_run
    ? sectionState(
        overview.current_run.reconciliation_required
          ? "action_required"
          : "available",
        overview.current_run.reconciliation_required
          ? "The current native-host run is paused and requires bounded reconciliation."
          : "The current native-host run is nonterminal; any latest terminal result remains separately reviewable.",
      )
    : overview.latest_result_state === "available"
      ? sectionState(
          "available",
          "The latest immutable terminal RunReceipt is available for review.",
        )
      : overview.latest_result_state === "receipt_unavailable"
        ? sectionState(
            "error",
            "A terminal run references a receipt that could not be read safely.",
          )
        : sectionState(
            "empty",
            "No current native-host run or terminal result is recorded for this project.",
          );
  return {
    state,
    current_run: overview.current_run,
    latest_result: linked && {
      ...linked.detail.summary,
      source_task: linked.task && {
        ...linked.task,
        goal: safeSummary(linked.task.goal, TASK_GOAL_LIMIT),
      },
    },
    latest_result_state: overview.latest_result_state,
    workbench_entry: workbenchEntry,
  };
}

function runResultsError(): ProjectHomeRunResultsV01 {
  return {
    state: sectionState(
      "error",
      "Run and result records could not be validated safely.",
    ),
    current_run: null,
    latest_result: null,
    latest_result_state: "error",
    workbench_entry: null,
  };
}

function workbenchOrigin(
  mode: "interactive" | "policy_triggered" | "unknown",
): SemanticWorkbenchEntryOriginV01 {
  return mode;
}

function proposalWorkbenchOriginV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  proposal: EpisodeDeltaProposalV01,
): SemanticWorkbenchEntryOriginV01 {
  const refs = proposal.source_assessment
    ? [proposal.source_assessment.receipt_ref]
    : proposal.run_receipt_refs;
  if (refs.length === 0) return "unknown";
  const receipts = refs.map((ref) => {
    if (ref.ref_type !== "run_receipt" || !ref.source_ref) {
      throw new Error("project_home_proposal_receipt_binding_invalid");
    }
    const record = readVNextCoreRecordV01(db, {
      ...input,
      record_kind: "run_receipt",
      record_id: ref.external_id,
    });
    if (!record) return null;
    const receipt = validatedRunReceipt(record, input);
    if (receipt.integrity.fingerprint !== ref.source_ref) {
      throw new Error("project_home_proposal_receipt_binding_conflict");
    }
    return receipt;
  });
  if (receipts.some((receipt) => receipt === null)) return "unknown";
  const exactReceipts = receipts.filter(
    (receipt): receipt is RunReceiptV01 => receipt !== null,
  );
  const knownModes = new Set(
    exactReceipts
      .map((receipt) => receiptModeV01(receipt))
      .filter((mode) => mode !== "unknown"),
  );
  if (
    knownModes.size === 1 &&
    exactReceipts.every((receipt) => receiptModeV01(receipt) !== "unknown")
  ) {
    return [...knownModes][0]!;
  }
  const hosts = new Set(
    exactReceipts
      .map((receipt) => receipt.host_ref?.external_id ?? null)
      .filter((value): value is string => value !== null),
  );
  return hosts.size > 1 ? "cross_host" : "unknown";
}

function receiptModeV01(
  receipt: RunReceiptV01,
): "interactive" | "policy_triggered" | "unknown" {
  const label = receipt.execution_environment.runtime_labels.find((value) =>
    value === "interactive" || value === "policy_triggered",
  );
  return label === "interactive" || label === "policy_triggered"
    ? label
    : "unknown";
}

function normalizeCapability(
  value: ProjectHomeCapabilityStatusV01,
): ProjectHomeCapabilityStatusV01 {
  const status = ["available", "action_required", "misconfigured", "unavailable"].includes(value.status)
    ? value.status
    : "unavailable";
  const verification = value.verification === "trusted_local_status"
    ? "trusted_local_status"
    : "not_remotely_verified";
  return {
    capability: value.capability,
    status,
    summary: safeSummary(value.summary),
    verification,
  };
}

function sectionState(
  status: ProjectHomeSectionStateV01["status"],
  message: string,
): ProjectHomeSectionStateV01 {
  return {
    section_state_version: PROJECT_HOME_SECTION_STATE_VERSION_V01,
    status,
    message: safeSummary(message),
  };
}

function lineage(
  recordKind: ProjectHomeLineageKindV01,
  recordId: string,
  role: ProjectHomeLineageAnchorV01["role"],
  occurredAt: string,
): ProjectHomeLineageAnchorV01 {
  return {
    record_kind: recordKind,
    record_id: recordId,
    role,
    occurred_at: occurredAt,
  };
}

function decisionLabel(value: ReviewDecisionV01["decision"]): string {
  return ({
    accept: "Accepted",
    reject: "Rejected",
    defer: "Deferred",
    supersede: "Superseded",
    retract: "Retracted",
  } as const)[value];
}

function safeSummary(value: string, limit = SUMMARY_LIMIT): string {
  const normalized = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!normalized) return "No safe summary is available.";
  if (
    /(?:OPENAI_API_KEY|GITHUB_TOKEN|GH_TOKEN|MCP_CONFIG|SCHEDULER_CONFIG)\s*[:=]/i.test(normalized) ||
    /\b(?:sk-(?:proj-)?|ghp_|github_pat_)[A-Za-z0-9_-]{4,}/i.test(normalized) ||
    /\b(?:password|secret|token|credential|api[_-]?key)\s*[:=]\s*\S+/i.test(normalized) ||
    /(?:file:\/\/|\/Users\/|\/home\/|[A-Za-z]:\\Users\\|https?:\/\/)/i.test(normalized)
  ) {
    return "Summary withheld because it contains private or credential-like material.";
  }
  return normalized.slice(0, limit);
}

function safeOptionalReference(value: string | null): string | null {
  if (value === null) return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > 256) return null;
  const safe = safeSummary(normalized);
  return safe.startsWith("Summary withheld") ? null : safe;
}

function safeRepositoryHost(value: string): string | null {
  try {
    return new URL(value).hostname || null;
  } catch {
    return /^([^:]+):/.exec(value)?.[1] ?? null;
  }
}

function projectDestination(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}`;
}
