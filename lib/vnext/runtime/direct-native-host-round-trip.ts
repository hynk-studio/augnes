import {
  assertInteractiveRuntimeV01, confirmInteractiveRecoveryV01, interactiveOwnerMetadataV01, interactiveReleaseV01, ownsInteractiveRunV01,
  type InteractiveOwnerV01,
} from "./live-interactive-owner";
import { handoffEntries } from "../work-handoff";
import { statelessTerminalEntries } from "../stateless-work";
import { statelessUnresolvedEntries } from "./stateless-review-disposition";
import { assertPacketDirectionCurrent, readPacketDirectionInterpretation } from "../persistence/project-direction-store";
import { bindWorkExpectationToAttempt } from "@/lib/vnext/persistence/work-expectation-store";
import { AUTHORED_SUCCESSOR_TASK_V01 } from "@/lib/vnext/authored-successor-task";
import { AUTHORED_SUCCESSOR_CONTEXT_V01 } from "@/types/vnext/project-work-initialization";
import { createHash } from "node:crypto";
import { lstat } from "node:fs/promises";

import type Database from "better-sqlite3";
import { readAgendaInput, judgeAgenda, SELECTED_SOURCE_INSPECTION, PROSPECTIVE_PREPARATION_PACKET } from "../prospective-agenda";
import { WORKFLOW_COST_ADAPTER, WORKFLOW_COST_PROFILE, WORKFLOW_COST_CHECKS } from "../workflow-cost-verifier";
import { readReentry } from "../persistence/prospective-reentry-store";
import { readSelectedWorkSources } from "@/lib/intake/selected-work-source-comparison";

import {
  appendAutonomyRunLedgerEvent,
  buildAutonomyRunEventRecord,
  insertAutonomyRunLedgerRecord,
  readAutonomyRunLedgerRecord,
  updateAutonomyRunLedgerFields,
  updateAutonomyRunStepLedgerFields,
} from "@/lib/autonomy/runner-ledger";
import {
  AUTONOMY_RUNNER_TERMINAL_STATUSES,
  buildDefaultRunnerAuthorityBoundary,
  buildDefaultRunnerBudgetSnapshot,
  buildDefaultRunnerSourceRefs,
  isTerminalRunnerStatus,
} from "@/lib/autonomy/runner-state";
import { inspectLocalProjectRootV01 } from "@/lib/vnext/onboarding/local-project-onboarding";
import {
  admitStructuredRunReceiptV01,
} from "@/lib/vnext/persistence/structured-run-receipt-admission";
import {
  listProjectExternalRefsV01,
  readCanonicalProjectWithRootV01,
} from "@/lib/vnext/persistence/project-identity-registry";
import {
  readActiveProjectSelectionV01,
} from "@/lib/vnext/persistence/project-lifecycle-registry";
import {
  canonicalizeProtocolValueV01,
  createProtocolSha256V01,
  normalizeProtocolTextV01,
  parseStrictIsoTimestampV01,
} from "@/lib/vnext/protocol-primitives";
import { buildRunReceiptV01, validateRunReceiptV01 } from "@/lib/vnext/run-receipt";
import {
  validateExternalRefV01,
  validateTaskContextPacketV01,
} from "@/lib/vnext/task-context-packet";
import {
  DETERMINISTIC_CODEX_ADAPTER_VERSION_V01,
  createDeterministicCodexAdapterV01,
} from "@/lib/vnext/native-host/deterministic-codex-adapter";
import {
  NativeHostContractErrorV01,
  NativeHostReconciliationRequiredErrorV01,
  assertNativeHostResultV01,
  isObservedNativeHostTransportCoverageV01,
} from "@/lib/vnext/native-host/native-host-contract";
import {
  NativeHostResultNormalizationErrorV01,
  normalizeNativeHostCapabilityCoverageV01,
  normalizeNativeHostResultResidueV01,
} from "@/lib/vnext/native-host/native-host-result-normalization";
import {
  deriveBoundedAutomationCycleIdV01,
  validateBoundedAutomationCapabilityGrantV01,
} from "@/lib/vnext/bounded-automation-cycle";
import { readProjectAutomationControlV01 } from "@/lib/vnext/persistence/project-control-store";
import {
  createAutomationWorkRefV01,
  createBoundedAutomationGrantRefV01,
  readBoundedAutomationCapabilityGrantV01,
  readCurrentVNextAutomationWorkSnapshotV01,
  transitionVNextAutomationWorkV01,
} from "@/lib/vnext/persistence/bounded-automation-authority";
import { validateProjectAutomationPolicyV01 } from "@/lib/vnext/project-controls/project-controls";
import {
  admitVNextLocalOperatorMutationInsideTransactionV01,
  authenticateVNextLocalOperatorSessionV01,
  type VNextLocalOperatorPilotConfigV01,
  type VNextLocalOperatorSecretSourceV01,
  type VNextLocalOperatorSessionCredentialV01,
  type VNextLocalOperatorSessionMutationAdmissionV01,
} from "@/lib/vnext/runtime/local-operator-session";
import type { VNextLocalRuntimeClockV01 } from "@/lib/vnext/runtime/local-runtime-clock";
import type { CodexScopedTaskV01 } from "@/lib/vnext/native-host/codex-scoped-task";
import {
  buildNativeHostBoundaryTerminalResultV01 as buildBoundaryTerminalResult,
  type NativeHostInputSnapshotValidationV01,
} from "@/lib/vnext/native-host/native-host-boundary-result";
import { bindNativeHostRoundTripExecutionV01, readOfflineFilePatchEvidenceV01 } from "@/lib/vnext/native-host/native-host-execution-composition";
import {
  buildTaskStartGuideBriefCodexProjectionV02,
  unavailableGuideBriefCodexProjectionV02,
} from "@/lib/vnext/guide-brief/project-guide-brief";
import { VNEXT_OPERATOR_PILOT_LATER_RESULT_INTAKE_CONTRACT_V01 } from "@/lib/vnext/runtime/operator-pilot-context-use-contract";
import {
  inspectVNextOperatorPilotPacketLineageV01,
  projectVNextOperatorPilotContinuityV01,
} from "@/lib/vnext/runtime/operator-pilot-project-continuity";
import {
  NativeHostApprovalResidueErrorV01,
  readNativeHostApprovalDecisionResidueV01,
  readNativeHostApprovalRequestResidueV01,
} from "@/lib/vnext/runtime/native-host-approval-residue";
import {
  fingerprintNativeHostProjectRootScopeV01,
  fingerprintNativeHostPhysicalRootIdentityV01,
  inspectNativeHostPhysicalRootIdentityV01,
} from "@/lib/vnext/native-host/project-root-identity";
import {
  deriveNativeHostDeliveryAuthorityV01,
  nativeHostDeliveryScopeV01,
  type NativeHostDeliveryScopeV01,
} from "@/lib/vnext/native-host/native-host-delivery-authority";
import {
  NATIVE_HOST_APPROVAL_VERSION_V01,
  NATIVE_HOST_REQUEST_VERSION_V01,
  NATIVE_HOST_RESULT_RETURN_VERSION_V01,
  NATIVE_HOST_RESULT_VERSION_V01,
  PI_FILE_PATCH_CHECKS,
  type NativeHostAdapterV01,
  type NativeHostAutomationContextV01,
  type NativeHostInvocationV01,
  type NativeHostLifecycleSinkV01,
  type NativeHostRequestV01,
  type NativeHostRepositoryDelegationContextV01,
  type NativeHostRepositoryResumeContextV01,
  type NativeHostResultV01,
  type NativeHostResumeBindingV01,
  type NativeHostRootScopeV01,
  type NativeHostRunModeV01,
  type NativeHostTerminalOutcomeV01,
} from "@/types/vnext/native-host-adapter";
import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import type {
  AutonomyRunEventRecord,
  AutonomyRunRecord,
  AutonomyRunStepRecord,
  AutonomyRunSummary,
  AutonomyRunnerStatus,
} from "@/types/autonomy-runner-execution";
import type {
  RunReceiptAttestationV01,
  RunReceiptHostApprovalV01,
  RunReceiptObservationV01,
  RunReceiptV01,
} from "@/types/vnext/run-receipt";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import type {
  RunAssessmentProposalAdmissionDependenciesV01,
} from "@/lib/vnext/runtime/run-assessment-proposal-admission";

export const DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01 =
  "direct_native_host_round_trip.v0.1" as const;
export const PERSISTED_HOST_PACKET_ADMISSION_VERSION_V01 =
  "persisted_host_packet_admission.v0.1" as const;

const HOST_CAPABILITY = "project_scoped_structured_task_round_trip.v0.1";
const MAX_RESULT_BYTES = 128 * 1024;
const MAX_CHANGED_FILES = 128;
const MAX_ARTIFACTS = 128;
const MAX_COMMANDS = 128;
const MAX_CHECKS = 128;
const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_STOP_SETTLE_TIMEOUT_MS = 5_000;

export class DirectNativeHostRoundTripErrorV01 extends Error {
  readonly run_receipt: RunReceiptV01 | null;

  constructor(
    readonly code: string,
    readonly status = 400,
    runReceipt: RunReceiptV01 | null = null,
  ) {
    super(
      runReceipt
        ? `${code}:${validateRunReceiptV01(runReceipt).errors
            .map((issue) => issue.code)
            .join(",")}`
        : code,
    );
    this.name = "DirectNativeHostRoundTripErrorV01";
    this.run_receipt = runReceipt;
  }
}

export interface PersistedHostPacketAdmissionV01 {
  admission_version: typeof PERSISTED_HOST_PACKET_ADMISSION_VERSION_V01;
  packet: TaskContextPacketV01;
  packet_ref: ExternalRefV01;
  work_ref: ExternalRefV01;
  task_ref: ExternalRefV01;
  packet_lineage:
    | { lineage_kind: "bounded_preparation"; immediate_prior_packet_ref: ExternalRefV01 }
    | { lineage_kind: "stateless_review_replacement"; immediate_prior_packet_ref: ExternalRefV01 }
    | { lineage_kind: "stateless_review_terminal_successor"; immediate_prior_packet_ref: ExternalRefV01 }
    | {
        lineage_kind: "authored_successor_task";
        successor_definition_ref: ExternalRefV01;
        operator_action_ref: ExternalRefV01;
        immediate_prior_packet_ref: ExternalRefV01;
        predecessor_receipt_ref: ExternalRefV01;
      }
    | {
        lineage_kind: "semantic_transition";
        source_transition_receipt_ref: ExternalRefV01;
      }
    | {
        lineage_kind: "initial_user_defined";
        first_work_definition_ref: ExternalRefV01;
        first_work_request_ref: ExternalRefV01;
        operator_action_ref: ExternalRefV01;
      }
    | {
        lineage_kind: "pre_execution_user_revision" | "pre_execution_new_task";
        work_definition_revision_ref: ExternalRefV01;
        work_revision_request_ref: ExternalRefV01;
        operator_action_ref: ExternalRefV01;
        immediate_prior_packet_ref: ExternalRefV01;
        origin_first_work_definition_ref: ExternalRefV01;
      }
    | {
        lineage_kind: "source_linked_operational_continuation";
        operational_continuation_admission_ref: ExternalRefV01;
        operational_continuation_materialization_ref: ExternalRefV01;
        immediate_prior_packet_ref: ExternalRefV01;
      };
  root_scope: NativeHostRootScopeV01;
}

export interface PreparedNativeHostRunClaimV01 {
  run_id: string;
  request_id: string;
  idempotency_key: string;
  packet_id: string;
  packet_fingerprint: string;
  adapter_version: string;
  capability_version: string;
  root_physical_identity_fingerprint: string;
  claimed_at: string;
  repository_attachment_id: string | null;
  repository_execution_envelope_fingerprint: string | null;
}

export interface DirectNativeHostRoundTripResultV01 {
  round_trip_version: typeof DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01;
  status: "inserted" | "exact_replay";
  mode: NativeHostRunModeV01;
  request_id: string;
  run_id: string;
  receipt: RunReceiptV01;
  host_result: NativeHostResultV01 | null;
  session_admission: VNextLocalOperatorSessionMutationAdmissionV01 | null;
  packet_copy_actions: 0;
  handoff_paste_actions: 0;
  result_paste_actions: 0;
  internal_id_entry_actions: 0;
  proposal:
    | {
        status: "available";
        proposal_id: string;
        proposal_fingerprint: string;
        proposal_status: "pending_review";
        admission_status: "inserted" | "exact_replay";
      }
    | {
        status: "failed";
        error_code: string;
        retryable: boolean;
        failure_recorded: boolean;
        failure_recording_error_code: string | null;
      };
  proposal_created: boolean;
  decision_created: false;
  transition_created: false;
  evidence_accepted: false;
  work_closed: false;
  semantic_state_changed: false;
}

export interface DirectNativeHostRoundTripDependenciesV01 {
  adapter?: NativeHostAdapterV01;
  now?: () => string;
  timeout_ms?: number;
  stop_settle_timeout_ms?: number;
  schedule_timeout?: NativeHostTimeoutSchedulerV01;
  cancellation_signal?: AbortSignal;
  lifecycle_sink?: NativeHostLifecycleSinkV01;
  lifecycle_mode?: "synchronous" | "managed_live";
  resume_binding?: NativeHostResumeBindingV01 | null;
  resume_existing_run?: boolean;
  interactive_owner?: InteractiveOwnerV01;
  interactive_recovery_snapshot?: string;
  confirm_interactive_assignment?: () => void;
  confirm_live_admission?: () => void;
  on_unconfirmed_stop?: () => void;
  interactive_start_packet?: Readonly<{ packet_id: string; packet_fingerprint: string }>;
  live_host_egress_authorized?: boolean;
  pre_admitted_run_claim?: {
    claim: PreparedNativeHostRunClaimV01;
    session_admission: VNextLocalOperatorSessionMutationAdmissionV01 | null;
  };
  pre_admitted_repository_resume_claim?: {
    run_id: string;
    packet_id: string;
    packet_fingerprint: string;
    attachment_id: string;
    attachment_binding_fingerprint: string;
    execution_envelope_fingerprint: string;
    checkpoint_step_id: string;
    resumed_controller_generation: number;
    admitted_run_control_revision: number;
    admitted_step_control_revision: number;
    attempt_fingerprint: string;
    runtime_claim_revision: number;
    runtime_instance_fingerprint: string;
    runtime_generation_fingerprint: string;
  };
  repository_delegation_context?: NativeHostRepositoryDelegationContextV01 | null;
  repository_resume_context?: NativeHostRepositoryResumeContextV01 | null;
  before_adapter_invoke?: (request: NativeHostRequestV01) => Promise<void>;
  /** Trusted local input profile, never accepted from the operator HTTP body. */
  scoped_task?: CodexScopedTaskV01;
  on_adapter_invocation_started?: (request: NativeHostRequestV01) => void;
  proposal_admission?: RunAssessmentProposalAdmissionDependenciesV01;
  on_invocation_admitted?: (input: {
    request: NativeHostRequestV01;
    session_admission: VNextLocalOperatorSessionMutationAdmissionV01 | null;
  }) => void;
  resolve_packet_selection?: (
    db: Database.Database,
    input: { config: VNextLocalOperatorPilotConfigV01; evaluated_at: string },
  ) => { packet_id: string; packet_fingerprint: string };
}

export type NativeHostTimeoutSchedulerV01 = (input: {
  timeout_ms: number;
  on_timeout: () => void;
}) => () => void;

export async function admitPersistedHostTaskContextPacketV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    packet_id: string;
    packet_fingerprint: string;
    evaluated_at: string;
    require_active_project?: boolean;
  },
): Promise<PersistedHostPacketAdmissionV01> {
  const lineage = inspectVNextOperatorPilotPacketLineageV01(db, input);
  const packet = lineage.packet;
  const validation = validateTaskContextPacketV01(packet, {
    evaluated_at: input.evaluated_at,
  });
  if (validation.status !== "valid") {
    refuse(
      validation.errors.some((issue) => issue.code === "packet_expired")
        ? "direct_host_packet_expired"
        : "direct_host_packet_invalid",
      validation.errors.some((issue) => issue.code === "packet_expired")
        ? 409
        : 422,
    );
  }
  if (!lineage.projection_current) {
    refuse("direct_host_packet_stale", 409);
  }
  const continuity = projectVNextOperatorPilotContinuityV01(db, {
    config: input.config,
    clock: { now: () => input.evaluated_at },
  });
  if (
    !continuity.latest_compiled_packet ||
    continuity.latest_compiled_packet.packet_id !== packet.packet_id ||
    continuity.latest_compiled_packet.packet_fingerprint !==
      packet.integrity.fingerprint
  ) {
    refuse("direct_host_packet_superseded", 409);
  }
  if (continuity.packet_currentness !== "fresh") {
    refuse(
      continuity.packet_currentness === "expired"
        ? "direct_host_packet_expired"
        : "direct_host_packet_stale",
      409,
    );
  }
  if (
    packet.workspace_id !== input.config.workspace_id ||
    packet.project_id !== input.config.project_id ||
    packet.packet_id !== input.packet_id ||
    packet.integrity.fingerprint !== input.packet_fingerprint
  ) {
    refuse("direct_host_packet_scope_mismatch", 409);
  }
  const rootScope = await inspectPersistedHostProjectRootV01(db, input);
  const workRef = resolveWorkRef(packet, input.evaluated_at);
  const taskFingerprint = createProtocolSha256V01(
    canonicalizeProtocolValueV01(packet.task),
  );
  return {
    admission_version: PERSISTED_HOST_PACKET_ADMISSION_VERSION_V01,
    packet,
    packet_ref: localRef(
      "task_context_packet",
      packet.packet_id,
      packet.generated_at,
      packet.integrity.fingerprint,
      packet.packet_version,
    ),
    work_ref: workRef,
    task_ref: localRef(
      "task_definition",
      `${packet.packet_id}:task`,
      packet.generated_at,
      taskFingerprint,
      packet.packet_version,
    ),
    packet_lineage:
      (lineage.lineage_kind === "stateless_review_replacement" || lineage.lineage_kind === "stateless_review_terminal_successor")
        ? { lineage_kind: lineage.lineage_kind, immediate_prior_packet_ref: packet.compatibility.source_refs.find(ref => ref.ref_type === "task_context_packet" && ref.external_id === lineage.prior_packet.packet_id)! }
        : lineage.lineage_kind === "bounded_preparation"
        ? { lineage_kind: "bounded_preparation", immediate_prior_packet_ref: packet.compatibility.source_refs.find(ref =>
          ref.ref_type === "task_context_packet" && ref.external_id === lineage.prior_packet.packet_id &&
          ref.source_ref === lineage.prior_packet.packet_fingerprint && ref.compatibility_namespace === "vnext_bounded_automation_context_compiler.v0.1")! }
        : lineage.lineage_kind === "authored_successor_task"
        ? { lineage_kind: "authored_successor_task", successor_definition_ref: lineage.successor_definition_ref,
            operator_action_ref: lineage.operator_action_ref, immediate_prior_packet_ref: lineage.immediate_prior_packet_ref,
            predecessor_receipt_ref: lineage.predecessor_receipt_ref }
        : lineage.lineage_kind === "semantic_transition"
        ? {
            lineage_kind: "semantic_transition",
            source_transition_receipt_ref: localRef(
              "state_transition_receipt",
              lineage.source_transition_receipt.transition_receipt_id,
              packet.generated_at,
              lineage.source_transition_receipt
                .transition_receipt_fingerprint,
              "augnes.vnext.state-transition-receipt.v0.1",
            ),
          }
        : lineage.lineage_kind === "initial_user_defined"
          ? {
              lineage_kind: "initial_user_defined",
              first_work_definition_ref: lineage.first_work_definition_ref,
              first_work_request_ref: lineage.first_work_request_ref,
              operator_action_ref: lineage.operator_action_ref,
            }
          : ("revision_definition_ref" in lineage)
            ? {
                lineage_kind: lineage.lineage_kind,
                work_definition_revision_ref:
                  lineage.revision_definition_ref,
                work_revision_request_ref: lineage.revision_request_ref,
                operator_action_ref: lineage.operator_action_ref,
                immediate_prior_packet_ref:
                  lineage.immediate_prior_packet_ref,
                origin_first_work_definition_ref:
                  lineage.origin_first_work_definition_ref,
              }
            : {
                lineage_kind: "source_linked_operational_continuation",
                operational_continuation_admission_ref:
                  lineage.operational_continuation_admission_ref,
                operational_continuation_materialization_ref:
                  lineage.operational_continuation_materialization_ref,
                immediate_prior_packet_ref: lineage.immediate_prior_packet_ref,
              },
    root_scope: rootScope,
  };
}

/** Canonical root-reference representation; construction alone grants no authority. */
export function buildPersistedHostProjectRootScopeRefV01(input: {
  project_id: string; evaluated_at: string; root_fingerprint: string;
}): ExternalRefV01 {
  return localRef("project_root_scope", input.project_id, input.evaluated_at,
    input.root_fingerprint, PERSISTED_HOST_PACKET_ADMISSION_VERSION_V01);
}

/** Current registered/physical root inspection only. This does not admit a
 * packet or grant execution; authorship revalidation uses the same root owner. */
export async function inspectPersistedHostProjectRootV01(db: Database.Database, input: {
  config: VNextLocalOperatorPilotConfigV01; evaluated_at: string; require_active_project?: boolean;
}): Promise<NativeHostRootScopeV01> {
  const registration = readCanonicalProjectWithRootV01(db, input.config);
  if (!registration) refuse("direct_host_project_scope_missing", 409);
  if (input.require_active_project !== false) {
    const active = readActiveProjectSelectionV01(
      db,
      input.config.workspace_id,
    );
    if (active?.project_id !== input.config.project_id) {
      refuse("direct_host_project_not_active", 409);
    }
  }
  const inspection = await inspectLocalProjectRootV01(
    registration.root_binding.local_root.normalized_path,
    {
      db,
      workspace_id: input.config.workspace_id,
      now: () => input.evaluated_at,
    },
  );
  if (
    canonicalizeProtocolValueV01(inspection.local_root) !==
    canonicalizeProtocolValueV01(registration.root_binding.local_root)
  ) {
    refuse("direct_host_root_scope_mismatch", 409);
  }
  const rootFingerprint = fingerprintNativeHostProjectRootScopeV01(registration.root_binding);
  const rootKind = await resolveRootKind(
    registration.root_binding.local_root.normalized_path,
    inspection.folder_kind,
  );
  const physicalRootIdentity =
    await inspectNativeHostPhysicalRootIdentityV01(
      registration.root_binding.local_root.normalized_path,
    );
  const repositoryRef =
    listProjectExternalRefsV01(db, input.config)
      .map((binding) => binding.external_ref)
      .find((ref) => ref.ref_type === "repository_remote") ??
    inspection.repository_ref;
  const rootScopeRef = buildPersistedHostProjectRootScopeRefV01({ project_id: input.config.project_id,
    evaluated_at: input.evaluated_at, root_fingerprint: rootFingerprint });
  return {
    canonical_root: registration.root_binding.local_root.normalized_path,
    path_flavor: registration.root_binding.local_root.path_flavor,
    root_kind: rootKind,
    root_fingerprint: rootFingerprint,
    physical_root_identity: physicalRootIdentity,
    root_scope_ref: rootScopeRef,
    repository_ref: repositoryRef ?? null,
    selected_worktree_ref:
      rootKind === "git_worktree"
        ? localRef(
            "repository_worktree",
            rootFingerprint,
            input.evaluated_at,
            rootFingerprint,
            PERSISTED_HOST_PACKET_ADMISSION_VERSION_V01,
          )
        : null,
  };
}


/**
 * Resolves the exact packet/root/host identity while the caller owns the
 * operator mutation transaction. No run row is written until the caller has
 * also admitted the final grant, packet, and work claim.
 */
export async function prepareNativeHostRunClaimInsideTransactionV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    mode: "policy_triggered" | "repository_attachment";
    automation_context: NativeHostAutomationContextV01 | null;
    repository_delegation_context: NativeHostRepositoryDelegationContextV01 | null;
    packet_id: string;
    packet_fingerprint: string;
    claimed_at: string;
    adapter: NativeHostAdapterV01;
    timeout_ms: number;
  },
): Promise<{
  claim: PreparedNativeHostRunClaimV01;
  admission: PersistedHostPacketAdmissionV01;
}> {
  if (!db.inTransaction) refuse("direct_host_transaction_required", 500);
  nativeHostDeliveryScopeV01(input.adapter);
  if (input.mode === "policy_triggered") {
    if (!input.automation_context || input.repository_delegation_context) {
      refuse("direct_host_automation_context_required");
    }
    assertBoundedHostContractV01({
      automation_context: input.automation_context,
      adapter: input.adapter,
      timeout_ms: input.timeout_ms,
    });
  } else if (!input.repository_delegation_context || input.automation_context) {
    refuse("direct_host_repository_delegation_context_required");
  }
  const admission = await admitPersistedHostTaskContextPacketV01(db, {
    config: input.config,
    packet_id: input.packet_id,
    packet_fingerprint: input.packet_fingerprint,
    evaluated_at: input.claimed_at,
    // Admission binds the authenticated project, exact packet and physical root;
    // the workspace display selection is not an execution credential.
    require_active_project: false,
  });
  if (handoffEntries(admission.packet).length || statelessUnresolvedEntries(admission.packet).length) refuse("direct_host_unresolved_stateless_effects");
  assertPacketDirectionCurrent(db, admission.packet, input.claimed_at);
  if (admission.packet.compatibility.source_contracts.includes(PROSPECTIVE_PREPARATION_PACKET) && input.mode !== "policy_triggered") refuse("prospective_wake_owner_required", 403);
  revalidateAdmissionInsideTransaction(db, {
    config: input.config,
    admission,
    evaluated_at: input.claimed_at,
    automation_context: null,
    run_id: "preparing",
    require_active_project: false,
  });
  const identity = buildDirectNativeHostRunIdentityV01({
    config: input.config,
    mode: input.mode,
    admission,
    adapter: input.adapter,
    automation_context: input.automation_context,
    repository_delegation_context: input.repository_delegation_context,
  });
  return {
    claim: {
      ...identity,
      packet_id: admission.packet.packet_id,
      packet_fingerprint: admission.packet.integrity.fingerprint,
      adapter_version: input.adapter.adapter_version,
      capability_version: input.adapter.capability_version,
      root_physical_identity_fingerprint:
        fingerprintNativeHostPhysicalRootIdentityV01(
          admission.root_scope.physical_root_identity,
        ),
      claimed_at: input.claimed_at,
      repository_attachment_id:
        input.repository_delegation_context?.attachment_id ?? null,
      repository_execution_envelope_fingerprint:
        input.repository_delegation_context?.execution_envelope_fingerprint ?? null,
    },
    admission,
  };
}

/** Admit the initial queued run claim after the exact work claim exists. */
export function admitPreparedNativeHostRunClaimInsideTransactionV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    mode: "policy_triggered" | "repository_attachment";
    automation_context: NativeHostAutomationContextV01 | null;
    repository_delegation_context: NativeHostRepositoryDelegationContextV01 | null;
    prepared: {
      claim: PreparedNativeHostRunClaimV01;
      admission: PersistedHostPacketAdmissionV01;
    };
    adapter: NativeHostAdapterV01;
  },
): void {
  if (!db.inTransaction) refuse("direct_host_transaction_required", 500);
  const existing = readAutonomyRunLedgerRecord(input.prepared.claim.run_id, { db });
  if (existing) {
    assertPreparedRunClaimMatchesV01(existing, input.prepared.claim);
    return;
  }
  revalidateAdmissionInsideTransaction(db, {
    config: input.config,
    admission: input.prepared.admission,
    evaluated_at: input.prepared.claim.claimed_at,
    automation_context: input.automation_context,
    run_id: input.prepared.claim.run_id,
    transition_bounded_work: false,
    require_active_project: false,
  });
  createRunLedgerRecord(db, {
    input: {
      config: input.config,
      mode: input.mode,
      automation_context: input.automation_context,
      repository_delegation_context: input.repository_delegation_context,
    },
    admission: input.prepared.admission,
    request_id: input.prepared.claim.request_id,
    run_id: input.prepared.claim.run_id,
    started_at: input.prepared.claim.claimed_at,
    adapter: input.adapter,
    lifecycle_mode: "managed_live",
    initial_claim_only: true,
  });
}

export async function runDirectNativeHostRoundTripV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    mode: NativeHostRunModeV01;
    automation_context?: NativeHostAutomationContextV01 | null;
    repository_delegation_context?: NativeHostRepositoryDelegationContextV01 | null;
    repository_resume_context?: NativeHostRepositoryResumeContextV01 | null;
    operator_mutation?: {
      credential: VNextLocalOperatorSessionCredentialV01;
      clock?: VNextLocalRuntimeClockV01;
      secret_source?: VNextLocalOperatorSecretSourceV01;
    };
  },
  dependencies: DirectNativeHostRoundTripDependenciesV01 = {},
): Promise<DirectNativeHostRoundTripResultV01> {
  const now = dependencies.now ?? (() => new Date().toISOString());
  const adapter =
    dependencies.adapter ?? createDeterministicCodexAdapterV01({ now });
  const deliveryScope = nativeHostDeliveryScopeV01(adapter);
  if (deliveryScope === "local_offline_worker" && (
    input.mode !== "interactive" || !input.operator_mutation || dependencies.resume_existing_run ||
    dependencies.resume_binding || dependencies.scoped_task || dependencies.lifecycle_mode === "managed_live"
  )) {
    refuse("pi_patch_operator_approval_required", 403);
  }
  const timeoutMs = dependencies.timeout_ms ?? DEFAULT_TIMEOUT_MS;
  const stopSettleTimeoutMs =
    dependencies.stop_settle_timeout_ms ?? DEFAULT_STOP_SETTLE_TIMEOUT_MS;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 900_000) {
    refuse("direct_host_timeout_invalid");
  }
  if (
    !Number.isSafeInteger(stopSettleTimeoutMs) ||
    stopSettleTimeoutMs < 1 ||
    stopSettleTimeoutMs > 60_000
  ) {
    refuse("direct_host_stop_settle_timeout_invalid");
  }
  if (
    input.mode === "policy_triggered" &&
    !validAutomationContext(input.automation_context)
  ) {
    refuse("direct_host_automation_context_required");
  }
  if (input.automation_context?.bounded_cycle) {
    assertBoundedHostContractV01({
      automation_context: input.automation_context,
      adapter,
      timeout_ms: timeoutMs,
    });
  }
  if (input.mode === "interactive" && input.automation_context) {
    refuse("direct_host_automation_context_forbidden");
  }
  if (
    input.mode === "repository_attachment"
      ? !input.repository_delegation_context || Boolean(input.automation_context)
      : Boolean(input.repository_delegation_context)
  ) {
    refuse("direct_host_repository_delegation_context_invalid");
  }
  const managedLive = dependencies.lifecycle_mode === "managed_live";
  const interactiveOwner = dependencies.interactive_owner;
  if (interactiveOwner && (!managedLive || input.mode !== "interactive" || dependencies.scoped_task)) {
    refuse("direct_host_run_conflict", 409);
  }
  if (input.mode === "interactive" && (dependencies.resume_existing_run || dependencies.resume_binding) &&
      (!interactiveOwner || !input.operator_mutation || !dependencies.resume_binding ||
       !dependencies.resume_existing_run || !dependencies.interactive_recovery_snapshot)) {
    refuse("direct_host_run_conflict", 409);
  }
  const preAdmitted = dependencies.pre_admitted_run_claim ?? null;
  const preAdmittedResume =
    dependencies.pre_admitted_repository_resume_claim ?? null;
  if (
    input.mode === "repository_attachment" &&
    (!managedLive || (!preAdmitted && !preAdmittedResume) ||
      !dependencies.before_adapter_invoke)
  ) {
    refuse("direct_host_repository_start_owner_required", 403);
  }
  if (input.mode === "repository_attachment") {
    const context = input.repository_delegation_context!;
    const fingerprints = [
      context.attachment_id,
      context.attachment_binding_fingerprint,
      context.execution_envelope_fingerprint,
      context.start_decision_request_fingerprint,
      context.protected_untracked_paths_fingerprint,
    ];
    if (
      context.context_version !== "native_host_repository_delegation_context.v0.1" ||
      fingerprints.some((value) => !/^sha256:[a-f0-9]{64}$/u.test(value)) ||
      context.protected_untracked_paths.length > 4_096 ||
      context.protected_untracked_paths.some(
        (value, index, values) =>
          value.length < 1 ||
          value.includes("\0") ||
          value.startsWith("/") ||
          value.startsWith("../") ||
          (index > 0 && values[index - 1] >= value),
      ) ||
      createProtocolSha256V01(
        canonicalizeProtocolValueV01(context.protected_untracked_paths),
      ) !== context.protected_untracked_paths_fingerprint
    ) {
      refuse("direct_host_repository_delegation_context_invalid", 422);
    }
  }
  if (
    Boolean(input.repository_resume_context) !== Boolean(preAdmittedResume) ||
    (input.repository_resume_context &&
      (input.repository_resume_context.context_version !==
          "native_host_repository_resume_context.v0.1" ||
        [
          input.repository_resume_context.attempt_fingerprint,
          input.repository_resume_context.checkpoint_fingerprint,
          input.repository_resume_context.expected_state_fingerprint,
        ].some((value) => !/^sha256:[a-f0-9]{64}$/u.test(value)) ||
        input.repository_resume_context.resumed_controller_generation !==
          input.repository_resume_context.prior_controller_generation + 1))
  ) {
    refuse("direct_host_repository_resume_context_invalid", 422);
  }
  if ((preAdmitted || preAdmittedResume) && input.operator_mutation) {
    refuse("direct_host_pre_admitted_mutation_conflict", 409);
  }
  if (managedLive && adapter.provider_egress === "native_host_managed") {
    assertLiveHostEgressAdmissionV01({
      mode: input.mode,
      packet: null,
      automation_context: input.automation_context ?? null,
      evaluated_at: null,
      interactive_authorized: dependencies.live_host_egress_authorized === true,
      repository_delegation_context: input.repository_delegation_context ?? null,
    });
  }
  if (input.operator_mutation) {
    authenticateVNextLocalOperatorSessionV01(db, {
      config: input.config,
      credential: input.operator_mutation.credential,
      clock: input.operator_mutation.clock,
    });
  }
  const prevalidatedAt = strictTimestamp(now());
  const selection = preAdmitted
    ? {
        packet_id: preAdmitted.claim.packet_id,
        packet_fingerprint: preAdmitted.claim.packet_fingerprint,
      }
    : preAdmittedResume
      ? {
          packet_id: preAdmittedResume.packet_id,
          packet_fingerprint: preAdmittedResume.packet_fingerprint,
        }
      : (dependencies.resolve_packet_selection ?? resolveLatestPacketSelection)(db, {
          config: input.config,
          evaluated_at: prevalidatedAt,
        });
  const admitted = await admitPersistedHostTaskContextPacketV01(db, {
    config: input.config,
    ...selection,
    evaluated_at: prevalidatedAt,
    require_active_project: false,
  });
  if (admitted.packet.compatibility.source_contracts.includes(PROSPECTIVE_PREPARATION_PACKET) && input.mode !== "policy_triggered") refuse("prospective_wake_owner_required", 403);
  if (managedLive && adapter.provider_egress === "native_host_managed") {
    assertLiveHostEgressAdmissionV01({
      mode: input.mode,
      packet: admitted.packet,
      automation_context: input.automation_context ?? null,
      evaluated_at: prevalidatedAt,
      interactive_authorized: dependencies.live_host_egress_authorized === true,
      repository_delegation_context: input.repository_delegation_context ?? null,
    });
  }
  const scopedBinding = bindNativeHostRoundTripExecutionV01(dependencies.scoped_task);
  if (admitted.packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_TASK_V01) &&
    !admitted.packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_CONTEXT_V01)) {
    // This explicit read-only task profile must not silently take the desktop's
    // whole-root route. Authoring and readiness never manufacture an allowance.
    if (!dependencies.scoped_task || input.mode !== "interactive" || dependencies.resume_existing_run)
      refuse("direct_host_authored_successor_scope_required", 403);
    await scopedBinding!.assertAuthoredSuccessor(adapter, admitted.packet, admitted.root_scope);
  }
  let taskStartGuide: NativeHostRequestV01["guide_brief"];
  if (shouldAttachNativeHostTaskStartGuideV01({
    adapter,
    resume_existing_run: dependencies.resume_existing_run === true,
  })) {
    try {
      const registration = readCanonicalProjectWithRootV01(db, input.config);
      taskStartGuide = buildTaskStartGuideBriefCodexProjectionV02({
        packet: admitted.packet,
        project_name: registration?.project.display_name ?? null,
        evaluated_at: prevalidatedAt,
        presealed_scope: Boolean(scopedBinding),
        direction: readPacketDirectionInterpretation(db, admitted.packet, prevalidatedAt),
      });
    } catch {
      taskStartGuide = unavailableGuideBriefCodexProjectionV02(
        admitted.packet,
        "current_project_guide_unavailable",
      );
    }
  }
  const identity = buildDirectNativeHostRunIdentityV01({
    config: input.config,
    mode: input.mode,
    admission: admitted,
    adapter,
    automation_context: input.automation_context ?? null,
    repository_delegation_context: input.repository_delegation_context ?? null,
  });
  if (
    preAdmitted &&
    (preAdmitted.claim.run_id !== identity.run_id ||
      preAdmitted.claim.request_id !== identity.request_id ||
      preAdmitted.claim.idempotency_key !== identity.idempotency_key ||
      preAdmitted.claim.adapter_version !== adapter.adapter_version ||
      preAdmitted.claim.capability_version !== adapter.capability_version ||
      preAdmitted.claim.root_physical_identity_fingerprint !==
        fingerprintNativeHostPhysicalRootIdentityV01(
          admitted.root_scope.physical_root_identity,
        ) ||
      preAdmitted.claim.repository_attachment_id !==
        (input.repository_delegation_context?.attachment_id ?? null) ||
      preAdmitted.claim.repository_execution_envelope_fingerprint !==
        (input.repository_delegation_context?.execution_envelope_fingerprint ?? null))
  ) {
    refuse("direct_host_pre_admitted_run_claim_conflict", 409);
  }
  if (
    preAdmittedResume &&
    (preAdmittedResume.run_id !== identity.run_id ||
      preAdmittedResume.attachment_id !==
        input.repository_delegation_context?.attachment_id ||
      preAdmittedResume.attachment_binding_fingerprint !==
        input.repository_delegation_context?.attachment_binding_fingerprint ||
      preAdmittedResume.execution_envelope_fingerprint !==
        input.repository_delegation_context?.execution_envelope_fingerprint ||
      preAdmittedResume.attempt_fingerprint !==
        input.repository_resume_context?.attempt_fingerprint)
  ) {
    refuse("direct_host_pre_admitted_repository_resume_conflict", 409);
  }
  if (db.inTransaction) refuse("direct_host_nested_transaction", 409);
  let sessionAdmission: VNextLocalOperatorSessionMutationAdmissionV01 | null =
    preAdmitted?.session_admission ?? null;
  const startedAt = strictTimestamp(now());
  dependencies.confirm_live_admission?.();
  db.exec("BEGIN IMMEDIATE");
  try {
    if (input.operator_mutation) {
      sessionAdmission = admitVNextLocalOperatorMutationInsideTransactionV01(
        db,
        {
          config: input.config,
          credential: input.operator_mutation.credential,
          clock: input.operator_mutation.clock,
          secret_source: input.operator_mutation.secret_source,
        },
      );
    }
    revalidateAdmissionInsideTransaction(db, {
      config: input.config,
      admission: admitted,
      evaluated_at: startedAt,
      automation_context: input.automation_context ?? null,
      run_id: identity.run_id,
      require_active_project: false,
    });
    const existingReceipt = readReceiptForRun(db, {
      workspace_id: input.config.workspace_id,
      project_id: input.config.project_id,
      run_id: identity.run_id,
    });
    if (existingReceipt) {
      // Another controller may have finalized while this launch was being
      // admitted. A replay cannot resolve a live controller's ownership waiter.
      if (interactiveOwner) refuse("direct_host_run_conflict", 409);
      assertReceiptBindsAdmission(existingReceipt, admitted, identity.run_id);
      dependencies.confirm_live_admission?.();
      db.exec("COMMIT");
      return settleRoundTripResultV01(
        db,
        {
          config: input.config,
          status: "exact_replay",
          mode: input.mode,
          request_id: identity.request_id,
          run_id: identity.run_id,
          receipt: existingReceipt,
          host_result: null,
          session_admission: sessionAdmission,
        },
        dependencies.proposal_admission,
      );
    }
    const selectedPacket = dependencies.interactive_start_packet;
    if (selectedPacket && (!interactiveOwner || dependencies.resume_binding ||
        selectedPacket.packet_id !== admitted.packet.packet_id ||
        selectedPacket.packet_fingerprint !== admitted.packet.integrity.fingerprint)) {
      refuse("direct_host_runtime_packet_changed", 409);
    }
    if (selectedPacket) dependencies.confirm_interactive_assignment?.();
    if (interactiveOwner) assertInteractiveRuntimeV01(interactiveOwner, adapter);
    const existingRun = readAutonomyRunLedgerRecord(identity.run_id, { db });
    if (existingRun) {
      if (preAdmittedResume) {
        assertPreAdmittedRepositoryResumeMatchesV01(
          existingRun,
          preAdmittedResume,
        );
        dependencies.confirm_live_admission?.();
        db.exec("COMMIT");
      } else if (preAdmitted) {
        assertPreparedRunClaimMatchesV01(existingRun, preAdmitted.claim);
        startPreparedRunInsideTransactionV01(db, {
          run: existingRun,
          admission: admitted,
          automation_context: input.automation_context!,
          repository_delegation_context:
            input.repository_delegation_context ?? null,
          mode:
            input.mode === "interactive"
              ? refuse("direct_host_pre_admitted_mode_invalid", 409)
              : input.mode,
          observed_at: startedAt,
        });
        dependencies.confirm_live_admission?.();
        db.exec("COMMIT");
      } else if (
        dependencies.resume_existing_run === true &&
        managedLive &&
        (existingRun.status === "paused" || !!interactiveOwner) &&
        existingRun.metadata.invocation_origin === input.mode &&
        existingRun.metadata.control_revision === dependencies.resume_binding?.control_revision &&
        existingRun.metadata.packet_id === admitted.packet.packet_id &&
        existingRun.metadata.packet_fingerprint ===
          admitted.packet.integrity.fingerprint &&
        existingRun.metadata.root_fingerprint ===
          admitted.root_scope.root_fingerprint &&
        dependencies.resume_binding
      ) {
        if (interactiveOwner && (
          existingRun.metadata.adapter_version !== adapter.adapter_version ||
          existingRun.metadata.capability_version !== adapter.capability_version ||
          existingRun.metadata.adapter_execution_profile !== adapter.execution_profile ||
          existingRun.metadata.adapter_provider_egress !== adapter.provider_egress
        )) refuse("direct_host_run_conflict", 409);
        const recovery = interactiveOwner ? confirmInteractiveRecoveryV01(
          existingRun, input.config.database_path, interactiveOwner,
          dependencies.interactive_recovery_snapshot, dependencies.resume_binding, adapter,
        ) : null;
        resumeManagedLiveRunInsideTransactionV01(db, {
          run: existingRun,
          interactive_owner: interactiveOwner,
          recovery,
          observed_at: startedAt,
        });
        dependencies.confirm_live_admission?.();
        db.exec("COMMIT");
      } else {
        refuse("direct_host_run_conflict", 409);
      }
    } else {
      if (dependencies.resume_existing_run || dependencies.resume_binding) {
        refuse("direct_host_run_conflict", 409);
      }
      if (preAdmitted || preAdmittedResume) {
        refuse("direct_host_pre_admitted_run_claim_missing", 409);
      }
      if (deliveryScope === "local_offline_worker") {
        // Reserve the worker in the same write transaction as the run. A busy
        // worker leaves the other approval and its session credential reusable.
        const terminal = AUTONOMY_RUNNER_TERMINAL_STATUSES;
        const active = db.prepare(`SELECT 1 FROM autonomy_runs
          WHERE json_extract(metadata_json, '$.adapter_execution_profile') = 'offline_file_patch'
          AND status NOT IN (${terminal.map(() => "?").join(", ")}) LIMIT 1`).get(...terminal);
        if (active) refuse("pi_patch_worker_busy", 409);
      }
      const finiteReviews = db.prepare("SELECT status FROM autonomy_runs WHERE scope=? AND json_extract(metadata_json,'$.stateless_review.version')='stateless_source_review.v0.1' LIMIT 4097").all(input.config.project_id) as Array<{ status: AutonomyRunnerStatus }>;
      if (finiteReviews.length > 4096 || finiteReviews.some(r => !isTerminalRunnerStatus(r.status))) refuse("direct_host_run_conflict", 409);
      if (statelessTerminalEntries(admitted.packet).length) refuse("direct_host_stateless_terminal_lineage_unsupported");
      if (handoffEntries(admitted.packet).length || statelessUnresolvedEntries(admitted.packet).length) refuse("direct_host_unresolved_stateless_effects");
      assertPacketDirectionCurrent(db, admitted.packet, startedAt);
      createRunLedgerRecord(db, {
        input,
        admission: admitted,
        request_id: identity.request_id,
        run_id: identity.run_id,
        started_at: startedAt,
        adapter,
        lifecycle_mode: dependencies.lifecycle_mode ?? "synchronous",
        interactive_owner: interactiveOwner,
      });
      dependencies.confirm_live_admission?.();
      db.exec("COMMIT");
    }
  } catch (error) {
    if (db.inTransaction) db.exec("ROLLBACK");
    throw error;
  }

  const request = buildNativeHostRequest({
    config: input.config,
    mode: input.mode,
    automation_context: input.automation_context ?? null,
    repository_delegation_context: input.repository_delegation_context ?? null,
    repository_resume_context: input.repository_resume_context ?? null,
    admission: admitted,
    request_id: identity.request_id,
    run_id: identity.run_id,
    idempotency_key: identity.idempotency_key,
    timeout_ms: timeoutMs,
    stop_settle_timeout_ms: stopSettleTimeoutMs,
    live_host: managedLive,
    adapter,
    guide_brief: taskStartGuide,
  });
  let snapshotValidation: NativeHostInputSnapshotValidationV01 | undefined;
  if (scopedBinding) {
    // Construct the source-to-execution binding from the real admitted request.
    // The source root and packet are not rewritten to impersonate the snapshot.
    try { await scopedBinding.bindRequest(request); }
    catch {
      markRunLaunchGateBlockedV01(db, { run_id: identity.run_id, admission: admitted,
        observed_at: strictTimestamp(now()), reason: "scoped_snapshot_admission_changed" });
      throw new DirectNativeHostRoundTripErrorV01("direct_host_scoped_snapshot_admission_changed", 409);
    }
  }
  dependencies.on_invocation_admitted?.({
    request,
    session_admission: sessionAdmission,
  });
  if (dependencies.before_adapter_invoke) {
    try {
      await dependencies.before_adapter_invoke(request);
    } catch (error) {
      markRunLaunchGateBlockedV01(db, {
        run_id: identity.run_id,
        admission: admitted,
        observed_at: strictTimestamp(now()),
        reason:
          error instanceof Error && "code" in error && typeof error.code === "string"
            ? error.code
            : "repository_delegation_launch_gate_changed",
      });
      throw new DirectNativeHostRoundTripErrorV01(
        "direct_host_repository_launch_gate_blocked",
        409,
      );
    }
  }
  let hostResult: NativeHostResultV01;
  let adapterInvocationStarted = false;
  let resultFromAdapter = false;
  try {
    const terminal = await invokeAdapterBounded(adapter, request, {
      timeout_ms: timeoutMs,
      stop_settle_timeout_ms: stopSettleTimeoutMs,
      schedule_timeout: dependencies.schedule_timeout,
      cancellation_signal: dependencies.cancellation_signal,
      lifecycle_sink: dependencies.lifecycle_sink,
      resume_binding: dependencies.resume_binding,
      now,
      on_invocation_started: () => {
        adapterInvocationStarted = true;
        dependencies.on_adapter_invocation_started?.(request);
      },
    });
    if ("result" in terminal) {
      const result = assertNativeHostResultV01(request, terminal.result);
      hostResult = { ...result, host_refs: result.host_refs.filter(isReportedExternalRef) };
      resultFromAdapter = true;
    } else {
      const boundary = assertNativeHostResultV01(request, buildBoundaryTerminalResult({ request, adapter, now, ...terminal }));
      hostResult = withSettledCancellationObservations(request, adapter, boundary, terminal.stopped_result);
    }
  } catch (error) {
    if (
      error instanceof NativeHostInvocationUnsettledErrorV01 ||
      error instanceof NativeHostReconciliationRequiredErrorV01
    ) {
      if (error instanceof NativeHostInvocationUnsettledErrorV01) dependencies.on_unconfirmed_stop?.();
      markRunStopUnconfirmedV01(db, {
        run_id: identity.run_id,
        admission: admitted,
        observed_at: strictTimestamp(now()),
        reason: error.code,
        interactive_owner: interactiveOwner,
        adapter_settled: error instanceof NativeHostReconciliationRequiredErrorV01,
      });
      throw new DirectNativeHostRoundTripErrorV01(
        error instanceof NativeHostReconciliationRequiredErrorV01
          ? "direct_host_reconciliation_required"
          : "direct_host_stop_unconfirmed",
        503,
      );
    }
    hostResult = assertNativeHostResultV01(
      request,
      buildBoundaryTerminalResult({
        request,
        adapter,
        outcome: "failed",
        reason:
          error instanceof NativeHostContractErrorV01
            ? error.code
            : "native_host_adapter_failed",
        now,
      }),
    );
  }
  if (scopedBinding) {
    const normalized = await scopedBinding.normalizeResult({ request, adapter, result: hostResult, now });
    hostResult = normalized.result;
    snapshotValidation = normalized.snapshot_validation;
    if (!snapshotValidation.valid) resultFromAdapter = false;
  }
  const requiredCheckIds = requiredCheckIdsForAdapterV01(adapter, deliveryScope, admitted.packet.constraints.required_checks);
  let synthesizedSkippedCheckIds = new Set<string>();
  try {
    if (hostResult.adapter_version !== adapter.adapter_version || hostResult.capability_version !== adapter.capability_version) {
      throw new NativeHostResultNormalizationErrorV01("native_host_result_adapter_binding_mismatch");
    }
    if (deliveryScope === "local_offline_worker" && hostResult.outcome === "completed" &&
        !hostResult.checks.some(check => readOfflineFilePatchEvidenceV01(request.request_id, check))) {
      throw new NativeHostResultNormalizationErrorV01("native_host_checked_patch_missing");
    }
    hostResult = materializeValidatedPacketDeliveryCheckV01({
      adapter,
      result: hostResult,
      adapter_invocation_started: adapterInvocationStarted,
    });
    // A pre-connection terminal response can have no host ID. Once a transfer
    // or task result exists, closing the run requires an attributable source.
    if (resultFromAdapter && deliveryScope !== "local_in_process" && hostResult.host_refs.length === 0 &&
        (hostResult.outcome === "completed" || hostResult.checks.length > 0 || hostResult.commands.length > 0 ||
          hostResult.artifacts.length > 0 || hostResult.changed_files.length > 0)) {
      throw new NativeHostResultNormalizationErrorV01("native_host_task_report_source_missing");
    }
    const normalized = normalizeNativeHostResultResidueV01({
      result: hostResult,
      required_check_ids: requiredCheckIds,
    });
    hostResult = normalized.result;
    synthesizedSkippedCheckIds = new Set(
      normalized.synthesized_skipped_check_ids,
    );
  } catch (error) {
    resultFromAdapter = false;
    const rejectedResult = hostResult;
    hostResult = assertNativeHostResultV01(
      request,
      buildBoundaryTerminalResult({
        request,
        adapter,
        outcome: "failed",
        reason:
          error instanceof NativeHostResultNormalizationErrorV01
            ? error.code
            : "native_host_result_normalization_failed",
        prior_result: rejectedResult,
        now,
      }),
    );
    hostResult = materializeValidatedPacketDeliveryCheckV01({
      adapter,
      result: hostResult,
      adapter_invocation_started: adapterInvocationStarted,
    });
    const normalized = normalizeNativeHostResultResidueV01({
      result: hostResult,
      required_check_ids: requiredCheckIds,
    });
    hostResult = normalized.result;
    synthesizedSkippedCheckIds = new Set(
      normalized.synthesized_skipped_check_ids,
    );
  }
  const terminal = lifecycleForOutcome(hostResult.outcome);
  const terminalStopAbandonsPendingApproval =
    hostResult.outcome === "cancelled" || hostResult.outcome === "timed_out";
  let receipt!: RunReceiptV01;
  db.exec("BEGIN IMMEDIATE");
  try {
    revalidateRunBeforeFinalization(
      db,
      identity.run_id,
      admitted,
      false,
      terminalStopAbandonsPendingApproval,
      interactiveOwner,
    );
    const current = readAutonomyRunLedgerRecord(identity.run_id, { db });
    const step = current?.steps[0];
    if (!current || !step || isTerminalRunnerStatus(current.status)) {
      refuse("direct_host_run_conflict", 409);
    }
    receipt = buildDirectHostRunReceipt({
      snapshot_validation: snapshotValidation,
      result_from_adapter: resultFromAdapter,
      required_check_ids: requiredCheckIds,
      request,
      result: hostResult,
      admission: admitted,
      run: current,
      adapter,
      adapter_invocation_started: adapterInvocationStarted,
      synthesized_skipped_check_ids: synthesizedSkippedCheckIds,
    });
    const write = admitStructuredRunReceiptV01(db, receipt);
    if (write.status !== "inserted") {
      refuse("direct_host_run_conflict", 409);
    }
    const pendingApprovalAbandoned =
      terminalStopAbandonsPendingApproval &&
      current.metadata.pending_approval != null;
    updateAutonomyRunStepLedgerFields(
      step.step_id,
      {
        status: terminal.step_status,
        finished_at: hostResult.finished_at,
        output: {
          outcome: hostResult.outcome,
          changed_file_count: hostResult.changed_files.length,
          artifact_count: hostResult.artifacts.length,
          command_count: hostResult.commands.length,
          check_count: hostResult.checks.length,
          model_invocation_receipt_ref_count:
            hostResult.model_invocation_receipt_refs.length,
          raw_output_persisted: false,
        },
        error_message: null,
        updated_at: hostResult.finished_at,
      },
      { db },
    );
    updateAutonomyRunLedgerFields(
      identity.run_id,
      {
        status: terminal.run_status,
        finished_at: hostResult.finished_at,
        updated_at: hostResult.finished_at,
        stop_reason: terminal.stop_reason,
        metadata: {
          ...current.metadata,
          run_receipt_id: receipt.receipt_id,
          run_receipt_fingerprint: receipt.integrity.fingerprint,
          host_outcome: hostResult.outcome,
          public_reason: hostResult.public_stop_reason,
          terminal_receipt_persisted: true,
          reconciliation_required: false,
          pending_approval: null,
          pending_approval_abandoned_by_terminal_stop:
            pendingApprovalAbandoned,
          control_revision:
            typeof current.metadata.control_revision === "number"
              ? current.metadata.control_revision + 1
              : 1,
          semantic_state_changed: false,
        },
      },
      { db },
    );
    appendAutonomyRunLedgerEvent(
      buildAutonomyRunEventRecord({
        run_id: identity.run_id,
        step_id: step.step_id,
        event_type: terminal.step_event_type,
        status: terminal.step_status,
        message: "Project-scoped host adapter reached a bounded terminal state.",
        payload: {
          outcome: hostResult.outcome,
          run_receipt_id: receipt.receipt_id,
          pending_approval_abandoned: pendingApprovalAbandoned,
          raw_output_persisted: false,
        },
        created_at: hostResult.finished_at,
      }),
      { db },
    );
    appendAutonomyRunLedgerEvent(
      buildAutonomyRunEventRecord({
        run_id: identity.run_id,
        event_type: terminal.run_event_type,
        status: terminal.run_status,
        message: "Direct native-host round trip reached a terminal state.",
        payload: {
          stop_reason: terminal.stop_reason,
          semantic_state_changed: false,
          work_closed: false,
        },
        created_at: hostResult.finished_at,
      }),
      { db },
    );
    db.exec("COMMIT");
  } catch (error) {
    if (db.inTransaction) db.exec("ROLLBACK");
    throw error;
  }
  return settleRoundTripResultV01(
    db,
    {
      config: input.config,
      status: "inserted",
      mode: input.mode,
      request_id: identity.request_id,
      run_id: identity.run_id,
      receipt,
      host_result: hostResult,
      session_admission: sessionAdmission,
    },
    dependencies.proposal_admission,
  );
}

function resolveLatestPacketSelection(
  db: Database.Database,
  input: { config: VNextLocalOperatorPilotConfigV01; evaluated_at: string },
): { packet_id: string; packet_fingerprint: string } {
  const continuity = projectVNextOperatorPilotContinuityV01(db, {
    config: input.config,
    clock: { now: () => input.evaluated_at },
  });
  if (!continuity.latest_compiled_packet) {
    refuse("direct_host_packet_missing", 404);
  }
  return {
    packet_id: continuity.latest_compiled_packet.packet_id,
    packet_fingerprint:
      continuity.latest_compiled_packet.packet_fingerprint,
  };
}

function revalidateAdmissionInsideTransaction(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    admission: PersistedHostPacketAdmissionV01;
    evaluated_at: string;
    automation_context: NativeHostAutomationContextV01 | null;
    run_id: string;
    transition_bounded_work?: boolean;
    require_active_project?: boolean;
  },
): void {
  const registration = readCanonicalProjectWithRootV01(db, input.config);
  const active = readActiveProjectSelectionV01(
    db,
    input.config.workspace_id,
  );
  if (
    !registration ||
    (input.require_active_project !== false &&
      active?.project_id !== input.config.project_id) ||
    registration.root_binding.local_root.normalized_path !==
      input.admission.root_scope.canonical_root ||
    registration.root_binding.local_root.path_flavor !==
      input.admission.root_scope.path_flavor
  ) {
    refuse("direct_host_root_scope_mismatch", 409);
  }
  const exact = inspectVNextOperatorPilotPacketLineageV01(db, {
    config: input.config,
    packet_id: input.admission.packet.packet_id,
    packet_fingerprint: input.admission.packet.integrity.fingerprint,
  });
  if (
    !exact.projection_current ||
    validateTaskContextPacketV01(exact.packet, {
      evaluated_at: input.evaluated_at,
    }).status !== "valid" ||
    canonicalizeProtocolValueV01(exact.packet) !==
      canonicalizeProtocolValueV01(input.admission.packet)
  ) {
    refuse("direct_host_packet_stale", 409);
  }
  const continuity = projectVNextOperatorPilotContinuityV01(db, {
    config: input.config,
    clock: { now: () => input.evaluated_at },
  });
  if (
    continuity.packet_currentness !== "fresh" ||
    continuity.latest_compiled_packet?.packet_id !== exact.packet.packet_id ||
    continuity.latest_compiled_packet.packet_fingerprint !==
      exact.packet.integrity.fingerprint
  ) {
    refuse("direct_host_packet_superseded", 409);
  }
  if (input.automation_context?.bounded_cycle) {
    revalidateBoundedAutomationContextInsideTransactionV01(db, {
      ...input,
      automation_context: input.automation_context,
      transition_work: input.transition_bounded_work !== false,
    });
  }
}

function revalidateBoundedAutomationContextInsideTransactionV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    admission: PersistedHostPacketAdmissionV01;
    evaluated_at: string;
    automation_context: NativeHostAutomationContextV01;
    run_id: string;
    transition_work: boolean;
  },
): void {
  const cycle = input.automation_context.bounded_cycle;
  if (!cycle) refuse("direct_host_automation_context_invalid", 409);
  const control = readProjectAutomationControlV01(db, input.config);
  const grant = cycle.grant;
  const packetGrant = input.admission.packet.capability_grant;
  const policyFingerprint = control
    ? createProtocolSha256V01(canonicalizeProtocolValueV01(control.policy))
    : null;
  const evaluatedAt = parseStrictIsoTimestampV01(input.evaluated_at);
  const expiresAt = parseStrictIsoTimestampV01(grant.expires_at);
  const expectedCycleId = deriveBoundedAutomationCycleIdV01({
    grant,
    packet: input.admission.packet,
  });
  const persistedGrant = readBoundedAutomationCapabilityGrantV01(db, {
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    grant_id: grant.grant_id,
    grant_fingerprint: grant.grant_fingerprint,
  });
  const work = readCurrentVNextAutomationWorkSnapshotV01(db, {
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    work_id: grant.work_source_ref.external_id,
  });
  const expectedGrantRef = createBoundedAutomationGrantRefV01(grant);
  const expectedWorkRef = work ? createAutomationWorkRefV01(work.source) : null;
  if (grant.work_operation_profile === SELECTED_SOURCE_INSPECTION) {
    const agenda = readAgendaInput(readSelectedWorkSources(input.admission.packet), input.evaluated_at);
    const eligibility = agenda ? readReentry(db, { ...input.config, agenda_ref: agenda.source_ref }) : null;
    if (!agenda || !eligibility || eligibility.phase !== "claimed" || eligibility.work_id !== work?.source.work_id ||
      eligibility.work_fingerprint !== work.source.work_fingerprint || eligibility.control_revision !== grant.control_revision ||
      judgeAgenda(agenda, input.evaluated_at).action !== "prepare") refuse("prospective_execution_eligibility_changed", 409);
  }
  if (
    !control ||
    !control.enabled ||
    control.paused ||
    control.revision !== input.automation_context.control_revision ||
    !validateProjectAutomationPolicyV01(control.policy, input.config).valid ||
    policyFingerprint !== grant.policy_fingerprint ||
    canonicalizeProtocolValueV01(input.automation_context.policy_ref) !==
      canonicalizeProtocolValueV01(grant.policy_ref) ||
    cycle.cycle_id !== expectedCycleId ||
    cycle.attempt !== 1 ||
    cycle.trigger_ref.external_id !==
      `${input.config.project_id}:${expectedCycleId}` ||
    cycle.trigger_ref.trust_class !== "direct_local_observation" ||
    !packetGrant?.grant_external_ref ||
    canonicalizeProtocolValueV01(packetGrant.grant_external_ref) !==
      canonicalizeProtocolValueV01(expectedGrantRef) ||
    canonicalizeProtocolValueV01(input.automation_context.capability_grant_ref) !==
      canonicalizeProtocolValueV01(expectedGrantRef) ||
    canonicalizeProtocolValueV01(input.admission.work_ref) !==
      canonicalizeProtocolValueV01(expectedWorkRef) ||
    canonicalizeProtocolValueV01(persistedGrant) !==
      canonicalizeProtocolValueV01(grant) ||
    !work ||
    !["claimed", "running", "review_needed"].includes(work.status) ||
    grant.workspace_id !== input.config.workspace_id ||
    grant.project_id !== input.config.project_id ||
    grant.control_revision !== control.revision ||
    grant.policy_ref.source_ref !== grant.policy_fingerprint ||
    grant.policy_ref.external_id !==
      `${input.config.project_id}:${control.revision}` ||
    grant.work_source_ref.external_id !== work.source.work_id ||
    grant.work_source_fingerprint !== work.source.work_fingerprint ||
    grant.work_source_ref.source_ref !== work.source.work_fingerprint ||
    work.cycle_binding?.cycle_id !== cycle.cycle_id ||
    work.cycle_binding.run_id !== input.run_id ||
    work.cycle_binding.final_grant_ref.external_id !== grant.grant_id ||
    work.cycle_binding.final_grant_ref.source_ref !== grant.grant_fingerprint ||
    work.cycle_binding.packet_ref.external_id !== input.admission.packet.packet_id ||
    work.cycle_binding.packet_ref.source_ref !== input.admission.packet.integrity.fingerprint ||
    grant.expires_at !== packetGrant.expires_at ||
    grant.root_fingerprint !== input.admission.root_scope.root_fingerprint ||
    !validateBoundedAutomationCapabilityGrantV01(grant) ||
    evaluatedAt === null ||
    expiresAt === null ||
    expiresAt <= evaluatedAt ||
    grant.budget.max_work_items !== 1 ||
    grant.budget.max_active_runs !== 1 ||
    grant.budget.max_attempts !== 1 ||
    grant.budget.max_augnes_model_invocations !== 0 ||
    grant.budget.max_augnes_model_tokens !== 0 ||
    grant.budget.max_augnes_model_cost_units !== 0 ||
    grant.budget.native_host_model_scope !== "none" ||
    grant.host_execution_profile !== "deterministic_zero_model" ||
    grant.host_provider_egress !== "forbidden" ||
    grant.budget.network_access !== "denied" ||
    grant.grants_semantic_authority !== false ||
    grant.grants_external_action_authority !== false ||
    grant.grants_credential_access !== false ||
    grant.can_merge !== false ||
    grant.can_publish !== false ||
    grant.can_deploy !== false ||
    grant.can_expand_authority !== false
  ) {
    refuse("direct_host_bounded_automation_binding_conflict", 409);
  }
  if (work.status === "claimed" && input.transition_work) {
    transitionVNextAutomationWorkV01(db, {
      workspace_id: input.config.workspace_id,
      project_id: input.config.project_id,
      work_id: work.source.work_id,
      expected_work_fingerprint: work.source.work_fingerprint,
      expected_status: "claimed",
      status: "running",
      cycle_binding: { ...work.cycle_binding, run_id: input.run_id },
      status_reason: "native_host_run_admitted",
      observed_at: input.evaluated_at,
    });
  } else if (
    work.status === "running" &&
    work.cycle_binding.run_id !== input.run_id
  ) {
    refuse("direct_host_bounded_automation_run_binding_conflict", 409);
  }
}

function revalidateRunBeforeFinalization(
  db: Database.Database,
  runId: string,
  admission: PersistedHostPacketAdmissionV01,
  allowPaused = false,
  allowPendingApproval = false,
  owner?: InteractiveOwnerV01,
): void {
  const run = readAutonomyRunLedgerRecord(runId, { db });
  if (
    !run ||
    ![
      "starting",
      "running",
      "waiting_for_approval",
      "cancelling",
      ...(allowPaused ? ["paused"] : []),
    ].includes(run.status) ||
    (owner && !ownsInteractiveRunV01(run, owner)) ||
    (!allowPendingApproval && run.metadata.pending_approval != null) ||
    run.metadata.packet_id !== admission.packet.packet_id ||
    run.metadata.packet_fingerprint !== admission.packet.integrity.fingerprint ||
    run.metadata.root_fingerprint !== admission.root_scope.root_fingerprint
  ) {
    refuse("direct_host_run_conflict", 409);
  }
}

function markRunLaunchGateBlockedV01(
  db: Database.Database,
  input: {
    run_id: string;
    admission: PersistedHostPacketAdmissionV01;
    observed_at: string;
    reason: string;
  },
): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    const current = readAutonomyRunLedgerRecord(input.run_id, { db });
    const step = current?.steps[0];
    if (!current || !step) refuse("direct_host_run_conflict", 409);
    if (isTerminalRunnerStatus(current.status) || current.status === "paused") {
      db.exec("COMMIT");
      return;
    }
    if (
      current.metadata.packet_id !== input.admission.packet.packet_id ||
      current.metadata.packet_fingerprint !==
        input.admission.packet.integrity.fingerprint
    ) {
      refuse("direct_host_run_conflict", 409);
    }
    updateAutonomyRunStepLedgerFields(
      step.step_id,
      {
        status: "blocked",
        finished_at: input.observed_at,
        updated_at: input.observed_at,
        error_message: input.reason,
      },
      { db },
    );
    updateAutonomyRunLedgerFields(
      current.run_id,
      {
        status: "blocked",
        finished_at: input.observed_at,
        updated_at: input.observed_at,
        stop_reason: input.reason,
        metadata: {
          ...current.metadata,
          public_reason: input.reason,
          repository_launch_gate_passed: false,
          worker_invoked: false,
          reconciliation_required: false,
        },
      },
      { db },
    );
    appendAutonomyRunLedgerEvent(
      buildAutonomyRunEventRecord({
        run_id: current.run_id,
        event_type: "run_blocked",
        status: "blocked",
        message:
          "The attachment-backed launch gate changed before the worker was invoked.",
        payload: {
          reason: input.reason,
          worker_invoked: false,
          attachment_remains_consumed: true,
        },
        created_at: input.observed_at,
      }),
      { db },
    );
    db.exec("COMMIT");
  } catch (error) {
    if (db.inTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

function markRunStopUnconfirmedV01(
  db: Database.Database,
  input: {
    run_id: string;
    admission: PersistedHostPacketAdmissionV01;
    observed_at: string;
    reason: string;
    interactive_owner?: InteractiveOwnerV01;
    adapter_settled: boolean;
  },
): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    revalidateRunBeforeFinalization(
      db,
      input.run_id,
      input.admission,
      true,
      true,
      input.interactive_owner,
    );
    const current = readAutonomyRunLedgerRecord(input.run_id, { db });
    const step = current?.steps[0];
    if (!current || !step || step.status !== "running") {
      refuse("direct_host_run_conflict", 409);
    }
    updateAutonomyRunStepLedgerFields(
      step.step_id,
      {
        output: {
          ...step.output,
          stop_requested: true,
          stop_settlement_confirmed: false,
          terminal_receipt_persisted: false,
        },
        error_message: null,
        updated_at: input.observed_at,
      },
      { db },
    );
    updateAutonomyRunLedgerFields(
      input.run_id,
      {
        status: "paused",
        updated_at: input.observed_at,
        stop_reason: "native_host_stop_unconfirmed",
        metadata: {
          ...current.metadata,
          // invokeAdapterBounded propagates reconciliation only after local
          // settlement. A stop timeout or failed settlement conveys no release.
          ...(input.interactive_owner && input.adapter_settled
            ? { interactive_owner_released: interactiveReleaseV01(current) }
            : {}),
          stop_settlement_confirmed: false,
          terminal_receipt_persisted: false,
          reconciliation_required: true,
        },
      },
      { db },
    );
    appendAutonomyRunLedgerEvent(
      buildAutonomyRunEventRecord({
        run_id: input.run_id,
        event_type: "run_paused",
        status: "paused",
        message:
          "Native-host stop settlement was not confirmed; terminal receipt admission is withheld.",
        payload: {
          reason: input.reason,
          terminal_receipt_persisted: false,
          reconciliation_required: true,
        },
        created_at: input.observed_at,
      }),
      { db },
    );
    db.exec("COMMIT");
  } catch (error) {
    if (db.inTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

function buildNativeHostRequest(input: {
  config: VNextLocalOperatorPilotConfigV01;
  mode: NativeHostRunModeV01;
  automation_context: NativeHostAutomationContextV01 | null;
  repository_delegation_context: NativeHostRepositoryDelegationContextV01 | null;
  repository_resume_context: NativeHostRepositoryResumeContextV01 | null;
  admission: PersistedHostPacketAdmissionV01;
  request_id: string;
  run_id: string;
  idempotency_key: string;
  timeout_ms: number;
  stop_settle_timeout_ms: number;
  live_host: boolean;
  adapter: NativeHostAdapterV01;
  guide_brief: NativeHostRequestV01["guide_brief"];
}): NativeHostRequestV01 {
  const packet = input.admission.packet;
  const offline = input.adapter.execution_profile === "offline_file_patch";
  return {
    request_version: NATIVE_HOST_REQUEST_VERSION_V01,
    request_id: input.request_id,
    run_id: input.run_id,
    idempotency_key: input.idempotency_key,
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    work_ref: input.admission.work_ref,
    task_ref: input.admission.task_ref,
    task_context_packet_ref: input.admission.packet_ref,
    packet,
    guide_brief: input.guide_brief,
    packet_lineage:
      input.admission.packet_lineage.lineage_kind === "authored_successor_task" ||
      input.admission.packet_lineage.lineage_kind === "bounded_preparation" ||
      input.admission.packet_lineage.lineage_kind === "stateless_review_replacement" ||
      input.admission.packet_lineage.lineage_kind === "stateless_review_terminal_successor"
        ? { ...input.admission.packet_lineage, packet_source_refs: packet.compatibility.source_refs,
            selected_context_refs: packet.selected_context.flatMap(e => e.external_ref ? [e.external_ref] : []) }
        : input.admission.packet_lineage.lineage_kind === "semantic_transition"
        ? {
            source_transition_receipt_ref:
              input.admission.packet_lineage.source_transition_receipt_ref,
            packet_source_refs: packet.compatibility.source_refs,
            selected_context_refs: packet.selected_context.flatMap((entry) =>
              entry.external_ref ? [entry.external_ref] : [],
            ),
          }
        : input.admission.packet_lineage.lineage_kind ===
              "initial_user_defined"
          ? {
              lineage_kind: "initial_user_defined",
              first_work_definition_ref:
                input.admission.packet_lineage.first_work_definition_ref,
              first_work_request_ref:
                input.admission.packet_lineage.first_work_request_ref,
              operator_action_ref:
                input.admission.packet_lineage.operator_action_ref,
              packet_source_refs: packet.compatibility.source_refs,
              selected_context_refs: packet.selected_context.flatMap((entry) =>
                entry.external_ref ? [entry.external_ref] : [],
              ),
            }
          : ("work_definition_revision_ref" in input.admission.packet_lineage)
            ? {
                lineage_kind: input.admission.packet_lineage.lineage_kind,
                work_definition_revision_ref:
                  input.admission.packet_lineage.work_definition_revision_ref,
                work_revision_request_ref:
                  input.admission.packet_lineage.work_revision_request_ref,
                operator_action_ref:
                  input.admission.packet_lineage.operator_action_ref,
                immediate_prior_packet_ref:
                  input.admission.packet_lineage.immediate_prior_packet_ref,
                origin_first_work_definition_ref:
                  input.admission.packet_lineage
                    .origin_first_work_definition_ref,
                packet_source_refs: packet.compatibility.source_refs,
                selected_context_refs: packet.selected_context.flatMap(
                  (entry) =>
                    entry.external_ref ? [entry.external_ref] : [],
                ),
              }
            : {
                lineage_kind: "source_linked_operational_continuation",
                operational_continuation_admission_ref:
                  input.admission.packet_lineage
                    .operational_continuation_admission_ref,
                operational_continuation_materialization_ref:
                  input.admission.packet_lineage
                    .operational_continuation_materialization_ref,
                immediate_prior_packet_ref:
                  input.admission.packet_lineage.immediate_prior_packet_ref,
                packet_source_refs: packet.compatibility.source_refs,
                selected_context_refs: packet.selected_context.flatMap((entry) =>
                  entry.external_ref ? [entry.external_ref] : [],
                ),
              },
    mode: input.mode,
    root_scope: input.admission.root_scope,
    requested_capability: HOST_CAPABILITY,
    allowed_operation_categories: [
      "read_validated_task_context",
      "return_bounded_structured_result",
      ...(input.mode === "repository_attachment"
        ? [
            "repository_file_read",
            "repository_file_change_inside_exact_root",
            "bounded_local_repository_command",
            "local_git_inspection_branch_and_commit",
            "bounded_correction_attempt",
          ]
        : offline
          ? ["prepare_one_approved_offline_file_patch"]
          : input.adapter.execution_profile === "native_host_managed_model"
          ? [
            "project_scoped_command_with_approval",
            "project_scoped_file_change_with_approval",
          ]
          : []),
    ],
    forbidden_operation_categories: [
      "filesystem_outside_selected_project_root",
      ...(input.adapter.provider_egress === "native_host_managed"
        ? []
        : ["network_egress", "provider_or_model_call"]),
      "external_state_mutation",
      "git_push_or_remote_branch_creation",
      "github_api_or_pull_request_mutation",
      "release_deployment_or_publication",
      "arbitrary_project_command_network_access",
      "dependency_download_or_installation",
      "credential_secret_or_browser_profile_access",
      "destructive_preexisting_untracked_data_mutation",
      "semantic_commit",
      "raw_output_return",
      ...packet.constraints.forbidden_actions,
    ],
    packet_capability_grant: packet.capability_grant,
    execution_grant_ref:
      input.automation_context?.capability_grant_ref ?? null,
    automation_context: input.automation_context,
    repository_delegation_context: input.repository_delegation_context,
    ...(input.repository_resume_context
      ? { repository_resume_context: input.repository_resume_context }
      : {}),
    policy: {
      filesystem: offline ? "selected_file_copy_only" : "selected_project_root_only",
      network:
        input.adapter.provider_egress === "native_host_managed"
          ? "exact_grant_only"
          : "forbidden",
      commands: offline ? "approved_offline_file_patch"
        : input.adapter.execution_profile === "native_host_managed_model"
        ? "approval_required"
        : "forbidden_in_deterministic_adapter",
      model: offline ? "forbidden" : input.adapter.execution_profile === "native_host_managed_model"
        ? "native_host_managed"
        : "forbidden_in_deterministic_adapter",
      host_egress: offline ? "approved_file_to_local_worker" : input.adapter.provider_egress === "native_host_managed"
        ? input.mode === "interactive"
          ? "explicit_interactive_start"
          : input.mode === "repository_attachment"
            ? "explicit_interactive_start"
            : "bounded_capability_grant"
        : "forbidden",
      max_changed_files: offline ? 0 : MAX_CHANGED_FILES,
      max_artifacts: offline ? 1 : MAX_ARTIFACTS,
      max_commands: offline ? 2 : input.automation_context?.bounded_cycle?.grant.budget.max_commands ?? MAX_COMMANDS,
      max_checks: offline ? PI_FILE_PATCH_CHECKS.length : MAX_CHECKS,
      timeout_ms: input.timeout_ms,
      stop_settle_timeout_ms: input.stop_settle_timeout_ms,
      stop_conditions: [
        "timeout",
        "cancellation_requested",
        "packet_or_project_scope_conflict",
        ...(packet.capability_grant?.stop_conditions ?? []),
      ],
    },
    result_return: {
      return_version: NATIVE_HOST_RESULT_RETURN_VERSION_V01,
      structured_result_required: true,
      legacy_result_text_allowed: false,
      raw_output_allowed: false,
      max_result_bytes: MAX_RESULT_BYTES,
    },
  };
}

function createRunLedgerRecord(
  db: Database.Database,
  input: {
    input: {
      config: VNextLocalOperatorPilotConfigV01;
      mode: NativeHostRunModeV01;
      automation_context?: NativeHostAutomationContextV01 | null;
      repository_delegation_context?: NativeHostRepositoryDelegationContextV01 | null;
    };
    admission: PersistedHostPacketAdmissionV01;
    request_id: string;
    run_id: string;
    started_at: string;
    adapter: NativeHostAdapterV01;
    lifecycle_mode: "synchronous" | "managed_live";
    initial_claim_only?: boolean;
    interactive_owner?: InteractiveOwnerV01;
  },
): void {
  const packet = input.admission.packet;
  const managedLive = input.lifecycle_mode === "managed_live";
  const initialClaimOnly = input.initial_claim_only === true;
  const run: AutonomyRunSummary = {
    run_id: input.run_id,
    scope: input.input.config.project_id,
    autonomy_contract_ref: DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
    title: "Project-scoped native-host round trip",
    status: initialClaimOnly ? "queued" : managedLive ? "starting" : "running",
    scheduled_for: null,
    started_at: initialClaimOnly ? null : input.started_at,
    finished_at: null,
    created_at: input.started_at,
    updated_at: input.started_at,
    stop_reason: null,
    source_refs: buildDefaultRunnerSourceRefs({
      runner_refs: [DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01],
    }),
    authority_boundary: {
      ...buildDefaultRunnerAuthorityBoundary({
        notes: [
          input.adapter.execution_profile === "offline_file_patch" ? "Only the approved file copy and fixed offline edit and check are admitted."
          : managedLive
            ? "One explicitly started local native host may receive the admitted packet; approvals remain separately bounded."
            : "The deterministic host adapter receives one validated packet and cannot call a provider, GitHub, or external network.",
          "The resulting receipt is operational history, not approval, proof, accepted Evidence, semantic state, or work closure.",
        ],
      }),
      can_execute_codex:
        managedLive && input.adapter.execution_profile === "native_host_managed_model",
    },
    budget_snapshot: buildDefaultRunnerBudgetSnapshot({
      budget_id: `native-host-budget:${input.run_id}`,
      max_iterations: 1,
      max_tool_calls: input.adapter.execution_profile === "offline_file_patch" ? 2 : 0,
      max_codex_tasks:
        input.adapter.execution_profile === "native_host_managed_model" ? 1 : 0,
      notes: [
        input.adapter.execution_profile === "offline_file_patch" ? "One isolated worker, two fixed commands and zero provider calls."
        : managedLive
          ? "One local Codex App Server thread and turn are allowed; no automatic retry or GitHub action is granted."
          : "One deterministic in-process host task is allowed; provider calls and external actions remain zero.",
      ],
    }),
    metadata: {
      invocation_origin: input.input.mode,
      workspace_id: input.input.config.workspace_id,
      project_id: input.input.config.project_id,
      work_ref_type: input.admission.work_ref.ref_type,
      work_ref_id: input.admission.work_ref.external_id,
      task_ref_id: input.admission.task_ref.external_id,
      packet_id: packet.packet_id,
      packet_fingerprint: packet.integrity.fingerprint,
      source_transition_receipt_id:
        sourceTransitionReceiptRefV01(input.admission)?.external_id ?? null,
      source_transition_receipt_fingerprint:
        sourceTransitionReceiptRefV01(input.admission)?.source_ref ?? null,
      packet_lineage_kind: input.admission.packet_lineage.lineage_kind,
      first_work_definition_id:
        input.admission.packet_lineage.lineage_kind === "initial_user_defined"
          ? input.admission.packet_lineage.first_work_definition_ref.external_id
          : null,
      first_work_definition_fingerprint:
        input.admission.packet_lineage.lineage_kind === "initial_user_defined"
          ? input.admission.packet_lineage.first_work_definition_ref.source_ref
          : null,
      work_definition_revision_id:
        ("work_definition_revision_ref" in input.admission.packet_lineage)
          ? input.admission.packet_lineage.work_definition_revision_ref
              .external_id
          : null,
      work_definition_revision_fingerprint:
        ("work_definition_revision_ref" in input.admission.packet_lineage)
          ? input.admission.packet_lineage.work_definition_revision_ref
              .source_ref
          : null,
      root_kind: input.admission.root_scope.root_kind,
      root_fingerprint: input.admission.root_scope.root_fingerprint,
      root_physical_identity_fingerprint:
        fingerprintNativeHostPhysicalRootIdentityV01(
          input.admission.root_scope.physical_root_identity,
        ),
      request_id: input.request_id,
      adapter_version: input.adapter.adapter_version,
      capability_version: input.adapter.capability_version,
      adapter_execution_profile: input.adapter.execution_profile,
      adapter_provider_egress: input.adapter.provider_egress,
      policy_ref_id:
        input.input.automation_context?.policy_ref.external_id ?? null,
      policy_ref: input.input.automation_context?.policy_ref ?? null,
      capability_grant_ref_id:
        input.input.automation_context?.capability_grant_ref.external_id ?? null,
      capability_grant_ref:
        input.input.automation_context?.capability_grant_ref ?? null,
      automation_control_revision:
        input.input.automation_context?.control_revision ?? null,
      automation_context: input.input.automation_context ?? null,
      repository_attachment_id:
        input.input.repository_delegation_context?.attachment_id ?? null,
      repository_attachment_binding_fingerprint:
        input.input.repository_delegation_context?.attachment_binding_fingerprint ?? null,
      repository_execution_envelope_fingerprint:
        input.input.repository_delegation_context?.execution_envelope_fingerprint ?? null,
      repository_start_decision_request_fingerprint:
        input.input.repository_delegation_context?.start_decision_request_fingerprint ?? null,
      repository_protected_untracked_paths_fingerprint:
        input.input.repository_delegation_context?.protected_untracked_paths_fingerprint ?? null,
      repository_protected_untracked_paths:
        input.input.repository_delegation_context?.protected_untracked_paths ?? [],
      bounded_automation_cycle_id:
        input.input.automation_context?.bounded_cycle?.cycle_id ?? null,
      bounded_automation_attempt:
        input.input.automation_context?.bounded_cycle?.attempt ?? null,
      bounded_automation_grant:
        input.input.automation_context?.bounded_cycle?.grant ?? null,
      automatic_retry: false,
      semantic_mutation_authorized: false,
      raw_packet_persisted_in_ledger: false,
      absolute_root_persisted_in_ledger: false,
      lifecycle_mode: input.lifecycle_mode,
      control_revision: managedLive ? 1 : 0,
      ...(input.interactive_owner ? interactiveOwnerMetadataV01(input.run_id, input.interactive_owner) : {}),
      reconciliation_required: false,
      terminal_receipt_persisted: false,
      approval_requests: [],
      approval_decisions: [],
    },
  };
  const step: AutonomyRunStepRecord = {
    step_id: `${input.run_id}.step.host-adapter`,
    run_id: input.run_id,
    step_index: 1,
    action_kind: "invoke_project_scoped_host_adapter",
    status: initialClaimOnly ? "planned" : "running",
    title: "Invoke project-scoped native-host adapter",
    summary:
      "Deliver one exact admitted packet and receive one bounded structured result.",
    started_at: initialClaimOnly ? null : input.started_at,
    finished_at: null,
    output: {},
    error_message: null,
    created_at: input.started_at,
    updated_at: input.started_at,
  };
  const events: AutonomyRunEventRecord[] = [
    buildAutonomyRunEventRecord({
      run_id: input.run_id,
      event_type: "run_created",
      status: managedLive ? "queued" : "running",
      message: "Direct native-host run record created after packet admission.",
      payload: {
        workspace_id: input.input.config.workspace_id,
        project_id: input.input.config.project_id,
        packet_id: packet.packet_id,
        root_fingerprint: input.admission.root_scope.root_fingerprint,
      },
      created_at: input.started_at,
    }),
    ...(managedLive
      ? [
          buildAutonomyRunEventRecord({
            run_id: input.run_id,
            event_type: "run_queued",
            status: "queued",
            message: "Live native-host run durably queued after packet admission.",
            payload: { control_revision: 0 },
            created_at: input.started_at,
          }),
        ]
      : []),
    ...(!initialClaimOnly
      ? [
          buildAutonomyRunEventRecord({
            run_id: input.run_id,
            event_type: managedLive ? "run_starting" : "run_started",
            status: managedLive ? "starting" : "running",
            message: managedLive
              ? "The admitted live run is ready for registered invocation ownership."
              : "Direct native-host round trip started.",
            payload: { mode: input.input.mode, automatic_retry: false },
            created_at: input.started_at,
          }),
          buildAutonomyRunEventRecord({
            run_id: input.run_id,
            step_id: step.step_id,
            event_type: "step_started",
            status: "running",
            message: "Project-scoped host adapter step started.",
            payload: { capability: HOST_CAPABILITY },
            created_at: input.started_at,
          }),
        ]
      : []),
  ];
  const expectationBinding = bindWorkExpectationToAttempt(db, { ...input.input.config, packet, run_id: input.run_id, started_at: input.started_at, mode: input.input.mode });
  if (expectationBinding) {
    run.metadata.work_expectation_binding_id = expectationBinding.record_id;
    run.metadata.work_expectation_binding_fingerprint = expectationBinding.integrity.fingerprint;
  }
  insertAutonomyRunLedgerRecord(run, [step], events, { db });
}

function assertPreparedRunClaimMatchesV01(
  run: AutonomyRunRecord,
  claim: PreparedNativeHostRunClaimV01,
): void {
  if (
    run.run_id !== claim.run_id ||
    run.metadata.request_id !== claim.request_id ||
    run.metadata.packet_id !== claim.packet_id ||
    run.metadata.packet_fingerprint !== claim.packet_fingerprint ||
    run.metadata.adapter_version !== claim.adapter_version ||
    run.metadata.capability_version !== claim.capability_version ||
    run.metadata.root_physical_identity_fingerprint !==
      claim.root_physical_identity_fingerprint ||
    (run.metadata.repository_attachment_id ?? null) !==
      claim.repository_attachment_id ||
    (run.metadata.repository_execution_envelope_fingerprint ?? null) !==
      claim.repository_execution_envelope_fingerprint ||
    run.created_at !== claim.claimed_at
  ) {
    refuse("direct_host_pre_admitted_run_claim_conflict", 409);
  }
}

function assertPreAdmittedRepositoryResumeMatchesV01(
  run: AutonomyRunRecord,
  claim: NonNullable<
    DirectNativeHostRoundTripDependenciesV01["pre_admitted_repository_resume_claim"]
  >,
): void {
  const step = run.steps.find(
    (candidate) => candidate.step_id === claim.checkpoint_step_id,
  );
  if (
    run.run_id !== claim.run_id ||
    run.status !== "starting" ||
    run.metadata.packet_id !== claim.packet_id ||
    run.metadata.packet_fingerprint !== claim.packet_fingerprint ||
    run.metadata.repository_attachment_id !== claim.attachment_id ||
    run.metadata.repository_attachment_binding_fingerprint !==
      claim.attachment_binding_fingerprint ||
    run.metadata.repository_execution_envelope_fingerprint !==
      claim.execution_envelope_fingerprint ||
    run.metadata.repository_resume_attempt_fingerprint !==
      claim.attempt_fingerprint ||
    run.metadata.repository_resume_runtime_claim_revision !==
      claim.runtime_claim_revision ||
    run.metadata.runtime_instance_fingerprint !==
      claim.runtime_instance_fingerprint ||
    run.metadata.runtime_generation_fingerprint !==
      claim.runtime_generation_fingerprint ||
    run.metadata.controller_generation !== claim.resumed_controller_generation ||
    run.metadata.control_revision !== claim.admitted_run_control_revision ||
    !step ||
    step.output.control_revision !== claim.admitted_step_control_revision
  ) {
    refuse("direct_host_pre_admitted_repository_resume_conflict", 409);
  }
}

function startPreparedRunInsideTransactionV01(
  db: Database.Database,
  input: {
    run: AutonomyRunRecord;
    admission: PersistedHostPacketAdmissionV01;
    automation_context: NativeHostAutomationContextV01 | null;
    repository_delegation_context: NativeHostRepositoryDelegationContextV01 | null;
    mode: "policy_triggered" | "repository_attachment";
    observed_at: string;
  },
): void {
  const step = input.run.steps[0];
  if (
    input.run.status !== "queued" ||
    input.run.started_at !== null ||
    !step ||
    step.status !== "planned" ||
    step.started_at !== null ||
    input.run.metadata.packet_id !== input.admission.packet.packet_id ||
    input.run.metadata.packet_fingerprint !==
      input.admission.packet.integrity.fingerprint ||
    canonicalizeProtocolValueV01(input.run.metadata.automation_context) !==
      canonicalizeProtocolValueV01(input.automation_context) ||
    (input.run.metadata.repository_attachment_id ?? null) !==
      (input.repository_delegation_context?.attachment_id ?? null) ||
    (input.run.metadata.repository_execution_envelope_fingerprint ?? null) !==
      (input.repository_delegation_context?.execution_envelope_fingerprint ?? null)
  ) {
    refuse("direct_host_pre_admitted_run_claim_conflict", 409);
  }
  updateAutonomyRunStepLedgerFields(
    step.step_id,
    {
      status: "running",
      started_at: input.observed_at,
      updated_at: input.observed_at,
    },
    { db },
  );
  updateAutonomyRunLedgerFields(
    input.run.run_id,
    {
      status: "starting",
      started_at: input.observed_at,
      updated_at: input.observed_at,
      metadata: {
        ...input.run.metadata,
        host_invocation_started_at: input.observed_at,
      },
    },
    { db },
  );
  appendAutonomyRunLedgerEvent(
    buildAutonomyRunEventRecord({
      run_id: input.run.run_id,
      event_type: "run_starting",
      status: "starting",
      message: "The exact admitted run claim entered host invocation.",
      payload: { mode: input.mode, automatic_retry: false },
      created_at: input.observed_at,
    }),
    { db },
  );
  appendAutonomyRunLedgerEvent(
    buildAutonomyRunEventRecord({
      run_id: input.run.run_id,
      step_id: step.step_id,
      event_type: "step_started",
      status: "running",
      message: "Project-scoped host adapter step started.",
      payload: { capability: HOST_CAPABILITY },
      created_at: input.observed_at,
    }),
    { db },
  );
}

function assertBoundedHostContractV01(input: {
  automation_context: NativeHostAutomationContextV01;
  adapter: NativeHostAdapterV01;
  timeout_ms: number;
}): void {
  const grant = input.automation_context.bounded_cycle?.grant;
  if (
    !grant ||
    grant.host_adapter_version !== input.adapter.adapter_version ||
    grant.host_capability_version !== input.adapter.capability_version ||
    grant.host_execution_profile !== input.adapter.execution_profile ||
    grant.host_provider_egress !== input.adapter.provider_egress ||
    input.timeout_ms > grant.budget.max_runtime_ms ||
    (grant.work_operation_profile === SELECTED_SOURCE_INSPECTION ? 0 : MAX_COMMANDS) > grant.budget.max_commands
  ) {
    refuse("direct_host_bounded_automation_budget_or_host_conflict", 409);
  }
}

function resumeManagedLiveRunInsideTransactionV01(
  db: Database.Database,
  input: {
    run: AutonomyRunRecord;
    observed_at: string;
    interactive_owner?: InteractiveOwnerV01;
    recovery: "adapter_settled" | "process_group_exited" | null;
  },
): void {
  const step = input.run.steps[0];
  if (!step || isTerminalRunnerStatus(input.run.status)) {
    refuse("direct_host_run_conflict", 409);
  }
  const controlRevision =
    typeof input.run.metadata.control_revision === "number"
      ? input.run.metadata.control_revision + 1
      : 1;
  updateAutonomyRunStepLedgerFields(
    step.step_id,
    {
      status: "running",
      error_message: null,
      updated_at: input.observed_at,
    },
    { db },
  );
  updateAutonomyRunLedgerFields(
    input.run.run_id,
    {
      status: "starting",
      stop_reason: null,
      updated_at: input.observed_at,
      metadata: {
        ...input.run.metadata,
        control_revision: controlRevision,
        controller_generation:
          (typeof input.run.metadata.controller_generation === "number"
            ? input.run.metadata.controller_generation
            : 0) + 1,
        ...(input.interactive_owner ? interactiveOwnerMetadataV01(input.run.run_id, input.interactive_owner) : {}),
        reconciliation_required: false,
        terminal_receipt_persisted: false,
      },
    },
    { db },
  );
  appendAutonomyRunLedgerEvent(
    buildAutonomyRunEventRecord({
      run_id: input.run.run_id,
      event_type: "run_resumed",
      status: "starting",
      message: "Known live native-host run entered bounded reconnect.",
      payload: { control_revision: controlRevision, automatic_retry: false,
        ...(input.recovery ? { recovery_basis: input.recovery } : {}) },
      created_at: input.observed_at,
    }),
    { db },
  );
}

function assertLiveHostEgressAdmissionV01(input: {
  mode: NativeHostRunModeV01;
  packet: TaskContextPacketV01 | null;
  automation_context: NativeHostAutomationContextV01 | null;
  repository_delegation_context: NativeHostRepositoryDelegationContextV01 | null;
  evaluated_at: string | null;
  interactive_authorized: boolean;
}): void {
  if (input.mode === "interactive") {
    if (!input.interactive_authorized) {
      refuse("direct_host_live_egress_permission_required", 403);
    }
  } else if (input.mode === "repository_attachment") {
    if (!input.repository_delegation_context || !input.interactive_authorized) {
      refuse("direct_host_repository_start_grant_required", 403);
    }
  } else if (!input.packet) {
    return;
  }
  if (!input.packet) return;
  if (
    input.packet.constraints.data_classification === "secret" ||
    input.packet.constraints.data_classification === "local_only"
  ) {
    refuse("direct_host_live_data_classification_refused", 403);
  }
  if (input.mode === "policy_triggered") {
    const grant = input.packet.capability_grant;
    const automationGrant = input.automation_context?.capability_grant_ref;
    if (
      !grant ||
      !automationGrant ||
      grant.coverage !== "enforced" ||
      (grant.grant_external_ref?.external_id !== automationGrant.external_id &&
        grant.grant_ref !== automationGrant.external_id) ||
      (grant.expires_at !== null &&
        input.evaluated_at !== null &&
        Date.parse(grant.expires_at) <= Date.parse(input.evaluated_at)) ||
      !grant.allowed_capabilities.some((capability) =>
        [HOST_CAPABILITY, "codex_native_host"].includes(capability),
      ) ||
      grant.forbidden_capabilities.some((capability) =>
        [HOST_CAPABILITY, "codex_native_host"].includes(capability),
      ) ||
      !grant.resource_scope.includes(input.packet.project_id)
    ) {
      refuse("direct_host_live_capability_grant_required", 403);
    }
  }
}

export function materializeValidatedPacketDeliveryCheckV01(input: {
  adapter: Pick<
    NativeHostAdapterV01,
    "adapter_version" | "execution_profile" | "provider_egress"
  >;
  result: NativeHostResultV01;
  adapter_invocation_started: boolean;
}): NativeHostResultV01 {
  const authority = deriveNativeHostDeliveryAuthorityV01(input);
  const existing = input.result.checks.filter(
    (check) => check.check_id === "validated_packet_delivery",
  );
  if (!authority.validated_packet_delivery_observed) {
    if (existing.some((check) => check.status === "passed")) {
      throw new NativeHostResultNormalizationErrorV01(
        "native_host_packet_delivery_relation_conflict",
      );
    }
    return input.result;
  }
  return {
    ...input.result,
    checks: [
      ...input.result.checks.filter(
        (check) => check.check_id !== "validated_packet_delivery",
      ),
      {
        check_id: "validated_packet_delivery",
        required: true,
        status: "passed",
        summary:
          authority.delivery_scope === "local_in_process"
            ? "The local orchestration boundary presented the exact admitted packet to the in-process adapter."
            : "The local orchestration boundary observed transfer of the exact admitted packet across the configured native-host boundary.",
      },
    ],
  };
}

function buildDirectHostRunReceipt(input: {
  result_from_adapter: boolean;
  required_check_ids: string[];
  snapshot_validation?: NativeHostInputSnapshotValidationV01;
  request: NativeHostRequestV01;
  result: NativeHostResultV01;
  admission: PersistedHostPacketAdmissionV01;
  run: AutonomyRunRecord;
  adapter: NativeHostAdapterV01;
  adapter_invocation_started: boolean;
  synthesized_skipped_check_ids: ReadonlySet<string>;
}): RunReceiptV01 {
  const { request, result, admission, run } = input;
  const deliveryAuthority = deriveNativeHostDeliveryAuthorityV01({
    adapter: input.adapter,
    result,
    adapter_invocation_started: input.adapter_invocation_started,
  });
  const offline = deliveryAuthority.delivery_scope === "local_offline_worker";
  const managedReport = input.result_from_adapter && deliveryAuthority.delivery_scope !== "local_in_process";
  const residueBasis = managedReport ? "attested" : "observed";
  const reporterRef = localRef(
    "native_host_orchestrator",
    DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
    result.finished_at,
    null,
    DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
  );
  const runRef = localRef(
    "automation_run",
    request.run_id,
    result.finished_at,
    null,
    DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
  );
  const adapterRef = localRef(
    "native_host_adapter_version",
    input.adapter.adapter_version,
    result.finished_at,
    null,
    DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
  );
  const capabilityRef = localRef(
    "native_host_capability_version",
    input.adapter.capability_version,
    result.finished_at,
    null,
    DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
  );
  const hostRef = result.host_refs[0] ?? null;
  // The received report and the observed connection have distinct provenance.
  const reportSource = managedReport
    ? localRef("native_host_result_attestation", request.request_id, result.finished_at, null,
        DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01, "host_attestation")
    : reporterRef;
  const artifacts = managedReport ? result.artifacts.map(artifact => ({
    ...artifact, artifact_ref: hostReportedRef(artifact.artifact_ref),
  })) : result.artifacts;
  const modelRefs = managedReport ? result.model_invocation_receipt_refs.map(hostReportedRef) : result.model_invocation_receipt_refs;
  const deliveryCheckObserved = (id: string) =>
    deliveryAuthority.validated_packet_delivery_observed &&
    (id === "validated_packet_delivery" ||
      (deliveryAuthority.delivery_scope === "local_in_process" && id === "deterministic_packet_delivery"));
  const checks: RunReceiptV01["checks"] = result.checks.map(check => {
    const observed = deliveryCheckObserved(check.check_id) || (offline && managedReport && Boolean(readOfflineFilePatchEvidenceV01(request.request_id, check)));
    return { ...check, basis: observed ? "observed" : residueBasis, source_refs: [observed ? reporterRef : reportSource] };
  });
  const skippedChecks: RunReceiptV01["skipped_checks"] = result.skipped_checks.map(check => {
    const synthesized = input.synthesized_skipped_check_ids.has(check.check_id);
    return { ...check, basis: synthesized ? "observed" : residueBasis, source_refs: [synthesized ? reporterRef : reportSource] };
  });
  const artifactRefs = result.changed_files.map((changed) =>
    repositoryArtifactRef(
      changed.repository_relative_path,
      result.finished_at,
      managedReport ? "host_attestation" : "direct_local_observation",
    ),
  );
  const hostApprovals = hostApprovalResidueForReceiptV01({
    run,
    request,
    admission,
    reporter_ref: reporterRef,
    recorded_at: result.finished_at,
  });
  const sourceRefs = uniqueRefs([
    reporterRef,
    runRef,
    adapterRef,
    capabilityRef,
    admission.packet_ref,
    admission.work_ref,
    admission.task_ref,
    ...admissionLineageRefsV01(admission),
    admission.root_scope.root_scope_ref,
    admission.root_scope.repository_ref,
    admission.root_scope.selected_worktree_ref,
    ...request.packet_lineage.packet_source_refs,
    ...request.packet_lineage.selected_context_refs,
    ...result.host_refs,
    ...modelRefs,
    ...hostApprovals.flatMap((approval) => approval.source_refs),
  ]);
  const verification = verificationForResult(result, input.required_check_ids, checks, skippedChecks);
  const mainObservationId = `observation:host-boundary:${request.request_id}`;
  const packetObservationId = `observation:packet-binding:${request.request_id}`;
  const mainAttestationId = `attestation:host-result:${request.request_id}`;
  const actionInput = { result, run_ref: runRef, adapter_ref: adapterRef, reporter_ref: reporterRef };
  const actionObservations = input.result_from_adapter
    ? projectDirectNativeHostActionObservationsV01({ ...actionInput, adapter: input.adapter })
    : localActionObservations(actionInput);
  const checkedPatches: RunReceiptObservationV01[] = [];
  if (offline && managedReport) {
    for (const check of result.checks) {
      const patch = readOfflineFilePatchEvidenceV01(request.request_id, check);
      if (!patch) continue;
      const summary = canonicalizeProtocolValueV01(patch);
      const ref = localRef("checked_file_patch", createProtocolSha256V01(summary), result.finished_at,
        request.packet.integrity.fingerprint, input.adapter.adapter_version);
      checkedPatches.push({
        observation_id: `observation:checked-file-patch:${request.request_id}`, observation_kind: "checked_file_patch",
        summary, event_at: result.finished_at, observed_at: result.finished_at, observer_ref: reporterRef,
        trust_class: "direct_local_observation", source_refs: [runRef, admission.packet_ref, admission.root_scope.root_scope_ref],
        related_command_ids: [], related_check_ids: [check.check_id], related_artifact_refs: [ref],
      });
    }
  }
  const observations: RunReceiptObservationV01[] = [
    ...checkedPatches,
    ...(input.snapshot_validation ? [{
      observation_id: `observation:input-snapshot:${request.request_id}`,
      observation_kind: "source_bound_input_snapshot",
      summary: `Input profile ${input.snapshot_validation.profile}; snapshot valid: ${input.snapshot_validation.valid}; original source current at return: ${input.snapshot_validation.source_current}; host outcome before input validation: ${input.snapshot_validation.native_outcome}. The result concerns frozen inputs, not continuously current source.`,
      event_at: result.finished_at, observed_at: result.finished_at,
      observer_ref: reporterRef, trust_class: "direct_local_observation" as const,
      source_refs: [runRef, admission.packet_ref, admission.root_scope.root_scope_ref,
        localRef("native_host_input_snapshot", input.snapshot_validation.fingerprint, result.finished_at, null, DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01),
        localRef("native_host_input_request_binding", input.snapshot_validation.request_binding, result.finished_at, null, DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01)],
      related_command_ids: [], related_check_ids: [], related_artifact_refs: [],
    }] : []),
    {
      observation_id: mainObservationId,
      observation_kind: input.result_from_adapter ? "structured_host_result_received" : "local_terminal_result_constructed",
      summary: input.result_from_adapter
        ? "The local orchestration boundary received one bounded versioned structured host result."
        : "The local orchestration boundary constructed the terminal result.",
      event_at: result.finished_at,
      observed_at: result.finished_at,
      observer_ref: reporterRef,
      trust_class: "direct_local_observation",
      source_refs: [runRef, admission.packet_ref, adapterRef],
      related_command_ids: managedReport
        ? []
        : result.commands.map((command) => command.command_id),
      related_check_ids: [
        ...(!managedReport ? checks.map(check => check.check_id) : []),
        ...skippedChecks.filter(check => input.synthesized_skipped_check_ids.has(check.check_id)).map(check => check.check_id),
      ],
      related_artifact_refs: managedReport ? [] : artifactRefs,
    },
    {
      observation_id: packetObservationId,
      observation_kind: "validated_packet_and_root_binding",
      summary:
        "Packet identity, fingerprint, current lineage, authorized project scope, and canonical root scope were validated before adapter start.",
      event_at: result.started_at,
      observed_at: result.started_at,
      observer_ref: reporterRef,
      trust_class: "direct_local_observation",
      source_refs: uniqueRefs([
        admission.packet_ref,
        runRef,
        adapterRef,
        request.execution_grant_ref,
        ...admissionLineageRefsV01(admission),
        admission.root_scope.root_scope_ref,
        ...request.packet_lineage.packet_source_refs,
        ...request.packet_lineage.selected_context_refs,
      ]),
      related_command_ids: [],
      related_check_ids: result.checks.filter(check => deliveryCheckObserved(check.check_id)).map(check => check.check_id),
      related_artifact_refs: [],
    },
    ...(!managedReport
      ? artifacts.map(
          (artifact): RunReceiptObservationV01 => ({
            observation_id: stableResidueIdV01(
              "observation:artifact",
              artifact,
            ),
            observation_kind: "native_host_artifact_reported",
            summary: artifact.summary,
            event_at: result.finished_at,
            observed_at: result.finished_at,
            observer_ref: reporterRef,
            trust_class: "direct_local_observation",
            source_refs: [runRef, artifact.artifact_ref],
            related_command_ids: [],
            related_check_ids: [],
            related_artifact_refs: [artifact.artifact_ref],
          }),
        )
      : []),
    ...actionObservations,
  ];
  const attestations: RunReceiptAttestationV01[] = [
    ...(managedReport
      ? [
          {
            attestation_id: mainAttestationId,
            attestation_kind: "bounded_native_host_result",
            summary: result.summary,
            reported_at: result.finished_at,
            reporter_ref: reportSource,
            trust_class: "host_attestation" as const,
            source_refs: uniqueRefs([reportSource, adapterRef, ...result.host_refs]),
            subject_refs: uniqueRefs([
              admission.packet_ref,
              runRef,
              ...artifactRefs,
              ...artifacts.map((artifact) => artifact.artifact_ref),
            ]),
          },
          ...artifacts.map(
            (artifact): RunReceiptAttestationV01 => ({
              attestation_id: stableResidueIdV01(
                "attestation:artifact",
                artifact,
              ),
              attestation_kind: "native_host_artifact_report",
              summary: artifact.summary,
              reported_at: result.finished_at,
              reporter_ref: reportSource,
              trust_class: "host_attestation",
              source_refs: uniqueRefs([reportSource, artifact.artifact_ref]),
              subject_refs: [artifact.artifact_ref],
            }),
          ),
          ...result.observed_actions.map(
            (action): RunReceiptAttestationV01 => ({
              attestation_id: stableResidueIdV01(
                "attestation:action",
                action,
              ),
              attestation_kind: "native_host_action_report",
              summary: action,
              reported_at: result.finished_at,
              reporter_ref: reportSource,
              trust_class: "host_attestation",
              source_refs: [reportSource],
              subject_refs: [runRef],
            }),
          ),
        ]
      : []),
    ...result.proposed_next_steps.map(
      (nextStep): RunReceiptAttestationV01 => ({
        attestation_id: stableResidueIdV01(
          "attestation:proposed-next-step",
          nextStep,
        ),
        attestation_kind: "proposed_next_step",
        summary: nextStep,
        reported_at: result.finished_at,
        reporter_ref: reportSource,
        trust_class: "derived_interpretation",
        source_refs: [reportSource],
        subject_refs: [runRef],
      }),
    ),
  ];
  const receipt = buildRunReceiptV01({
    workspace_id: request.workspace_id,
    project_id: request.project_id,
    run_id: request.run_id,
    work_ref: admission.work_ref,
    task_context_packet_ref: admission.packet_ref,
    recorded_at: result.finished_at,
    started_at: result.started_at,
    finished_at: result.finished_at,
    execution: {
      status: receiptExecutionStatus(result.outcome),
      basis: managedReport ? "mixed" : "observed",
      source_refs:
        managedReport ? [reporterRef, reportSource] : [reporterRef],
    },
    verification,
    reporter_ref: reporterRef,
    observer_refs: [reporterRef],
    verifier_refs: verification.basis === "observed" || verification.basis === "mixed" ? [reporterRef] : [],
    host_ref: hostRef,
    worker_ref: null,
    model_invocations: [],
    execution_environment: {
      environment_kind: "local",
      host_ref: hostRef,
      worker_ref: null,
      operating_system: null,
      runtime_labels: [
        "native_host_adapter",
        request.mode,
        admission.root_scope.root_kind,
      ],
      source_refs: [reporterRef, admission.root_scope.root_scope_ref],
    },
    observations,
    attestations,
    changed_artifacts: result.changed_files.map((changed, index) => ({
      artifact_ref: artifactRefs[index]!,
      change_kind: changed.change_kind,
      before_hash: changed.before_hash,
      after_hash: changed.after_hash,
      basis: residueBasis,
      related_observation_ids: managedReport ? [] : [mainObservationId],
      related_attestation_ids: managedReport ? [mainAttestationId] : [],
      source_refs: [reportSource],
    })),
    commands: result.commands.map((command) => ({
      ...command,
      basis: residueBasis,
      source_refs: [reportSource],
      raw_output_included: false as const,
    })),
    checks,
    skipped_checks: skippedChecks,
    host_approvals: hostApprovals,
    external_refs: uniqueRefs([
      // The result reader resolves these version types from the selected adapter.
      ...[...result.host_refs, ...artifacts.map(artifact => artifact.artifact_ref), ...modelRefs]
        .filter(isReportedExternalRef),
      ...admissionLineageRefsV01(admission),
      admission.root_scope.repository_ref,
      admission.root_scope.selected_worktree_ref,
      adapterRef,
      capabilityRef,
      ...hostApprovals.flatMap((approval) => [
        approval.approval_ref,
        approval.host_thread_ref,
        approval.host_turn_ref,
        approval.host_item_ref,
        approval.host_request_ref,
        ...approval.resource_refs,
      ]),
    ]),
    result_summary: {
      summary: result.summary,
      outcome: result.outcome,
      limitations: [
        ...result.uncertainty,
        ...result.gaps,
        "This operational receipt is not task acceptance, semantic approval, Evidence acceptance, or work closure.",
      ],
    },
    blockers: [
      ...(result.outcome === "completed"
        ? []
        : [
            {
              code: result.public_stop_reason ?? `native_host_${result.outcome}`,
              summary:
                "The native-host adapter returned a non-success terminal outcome.",
              source_refs: result.host_refs,
            },
          ]),
      ...checks
        .filter((check) => check.required && check.status === "failed")
        .map((check) => ({
          code: `required_check_failed:${check.check_id}`,
          summary: check.summary,
          source_refs: check.source_refs,
        })),
    ],
    warnings: result.uncertainty.map((summary, index) => ({
      code: `native_host_uncertainty_${index + 1}`,
      summary,
      source_refs: result.host_refs,
    })),
    gaps: [
      ...result.gaps.map((summary, index) => ({
        code: `native_host_gap_${index + 1}`,
        summary,
        source_refs: result.host_refs,
      })),
      ...(modelRefs.length
        ? [
            {
              code: "native_host_model_invocation_receipt_unresolved",
              summary:
                "The native host referenced model-invocation residue that is not resolved as an Augnes-owned R4 receipt.",
              source_refs: modelRefs,
            },
          ]
        : []),
    ],
    privacy_egress: {
      data_classification: admission.packet.constraints.data_classification,
      egress_status: deliveryAuthority.privacy_or_external_egress_occurred
        ? "occurred"
        : "did_not_occur",
      basis: "observed",
      destination_refs:
        deliveryAuthority.privacy_or_external_egress_occurred && hostRef
          ? [hostRef]
          : [],
      redaction_status:
        deliveryAuthority.privacy_or_external_egress_occurred
          ? "unknown"
          : "not_needed",
      retention_class: offline ? "bounded_structured_receipt_only" : deliveryAuthority.privacy_or_external_egress_occurred
        ? "native_host_managed_or_unknown"
        : deliveryAuthority.delivery_scope === "local_in_process"
          ? "bounded_structured_local_receipt_only"
          : "bounded_structured_receipt_only",
      raw_prompt_persisted: false,
      raw_output_persisted: false,
      raw_transcript_persisted: false,
      secret_material_persisted: false,
      source_refs: [reporterRef],
      notes: [
        offline ? (deliveryAuthority.privacy_or_external_egress_occurred
          ? "The selected file was offered to an isolated local worker. The full packet, model providers and network were outside its scope."
          : "The selected file did not enter the offline worker.")
          : deliveryAuthority.packet_presented_to_adapter
          ? deliveryAuthority.delivery_scope === "local_in_process"
            ? "The exact admitted packet was presented to the in-process adapter; no external privacy boundary was crossed."
            : deliveryAuthority.privacy_or_external_egress_occurred
              ? "Packet transfer to the configured native-host boundary was directly observed; native-host retention is managed or unknown."
              : "The native-host adapter received the request, but packet transfer across its managed boundary was not observed."
          : "Adapter invocation did not begin, so packet presentation was not observed.",
        "No prompt, transcript, hidden reasoning, environment dump, provider payload, stdout, stderr, credential, or absolute root path is persisted.",
        ...(deliveryAuthority.provider_or_model_egress_occurred
          ? [
              "Native-host-internal model activity is outside Augnes-owned R4 Model Gateway invocation coverage.",
            ]
          : []),
      ],
    },
    cost_usage: {
      cost_basis: "unknown",
      cost_amount: null,
      currency: null,
      usage: {
        basis: "unknown",
        input_units: null,
        output_units: null,
        total_units: null,
        unit: null,
      },
      source_refs: [],
    },
    capability_coverage: result.capability_coverage.map(coverage => {
      const hostClaim = managedReport && !isObservedNativeHostTransportCoverageV01(request.request_id, coverage);
      return {
        capability: coverage.capability,
        coverage_level: coverage.coverage === "unsupported" ? "outside_coverage"
          : hostClaim || coverage.coverage === "host_attested" ? "advisory" : coverage.coverage,
        source_ref: hostClaim ? reportSource : coverage.source_ref,
        notes: [...coverage.notes, `Native-host coverage class: ${coverage.coverage}.`],
      };
    }),
    source_refs: sourceRefs,
    artifact_refs: uniqueRefs([
      ...artifactRefs,
      ...artifacts.map((artifact) => artifact.artifact_ref),
      ...checkedPatches.flatMap(observation => observation.related_artifact_refs),
    ]),
    compatibility: {
      source_contracts: [
        DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
        NATIVE_HOST_REQUEST_VERSION_V01,
        NATIVE_HOST_RESULT_VERSION_V01,
        result.adapter_version,
        result.capability_version,
        ...(admission.packet_lineage.lineage_kind === "semantic_transition" ||
          admission.packet_lineage.lineage_kind ===
            "source_linked_operational_continuation"
          ? [VNEXT_OPERATOR_PILOT_LATER_RESULT_INTAKE_CONTRACT_V01]
          : []),
        ...(hostApprovals.length ? ["native_host_approval.v0.1"] : []),
      ],
      unmapped_fields: modelRefs.length
        ? [
            {
              source_field: "model_invocation_receipt_refs",
              reason:
                "Refs are retained without fabricating unresolved ModelInvocationReceipt payloads.",
            },
          ]
        : [],
      warnings: [],
      external_refs: [admission.task_ref, admission.root_scope.root_scope_ref],
    },
    authority_notes: [
      "This receipt records one bounded host result and grants no execution, external side effect, semantic commit, approval, merge, publication, or work-closing authority.",
      "Host completion does not establish correctness, acceptance, or durable semantic truth.",
    ],
  });
  const validation = validateRunReceiptV01(receipt);
  if (validation.status !== "valid") {
    const issue = validation.errors[0]?.code
      ?.replace(/[^a-z0-9_]/giu, "_")
      .toLowerCase();
    refuse(
      issue
        ? `direct_host_receipt_invalid_${issue}`
        : "direct_host_receipt_invalid",
      500,
      receipt,
    );
  }
  return receipt;
}

function isReportedExternalRef(ref: ExternalRefV01): boolean {
  const type = normalizeProtocolTextV01(ref.ref_type);
  return type !== "native_host_adapter_version" && type !== "native_host_capability_version";
}

function hostReportedRef(ref: ExternalRefV01): ExternalRefV01 {
  return ref.trust_class === "direct_local_observation" || ref.trust_class === "verified_external_observation"
    ? { ...ref, trust_class: "host_attestation" } : ref;
}

interface ActionObservationInput {
  result: NativeHostResultV01;
  run_ref: ExternalRefV01;
  adapter_ref: ExternalRefV01;
  reporter_ref: ExternalRefV01;
}

export function projectDirectNativeHostActionObservationsV01(input: ActionObservationInput & {
  adapter?: NativeHostAdapterV01;
}): RunReceiptObservationV01[] {
  const { adapter, result } = input;
  if (!adapter || adapter.adapter_version !== result.adapter_version || adapter.capability_version !== result.capability_version ||
      nativeHostDeliveryScopeV01(adapter) !== "local_in_process") return [];
  return localActionObservations(input);
}

function localActionObservations(input: ActionObservationInput): RunReceiptObservationV01[] {
  return input.result.observed_actions.map(
    (action): RunReceiptObservationV01 => ({
      observation_id: stableResidueIdV01("observation:action", action),
      observation_kind: "native_host_action",
      summary: action,
      event_at: input.result.finished_at,
      observed_at: input.result.finished_at,
      observer_ref: input.reporter_ref,
      trust_class: "direct_local_observation",
      source_refs: [input.run_ref, input.adapter_ref],
      related_command_ids: [],
      related_check_ids: [],
      related_artifact_refs: [],
    }),
  );
}

function withSettledCancellationObservations(request: NativeHostRequestV01, adapter: NativeHostAdapterV01,
  boundary: NativeHostResultV01, stopped?: NativeHostResultV01): NativeHostResultV01 {
  if (boundary.outcome !== "cancelled" || stopped?.outcome !== "cancelled" ||
      stopped.adapter_version !== adapter.adapter_version || stopped.capability_version !== adapter.capability_version ||
      !Array.isArray(stopped.capability_coverage) || stopped.capability_coverage.length > 64) return boundary;
  const observations = stopped.capability_coverage.filter(entry =>
    isObservedNativeHostTransportCoverageV01(request.request_id, entry, "retain_on_settled_cancellation"));
  if (!observations.length) return boundary;
  try {
    assertNativeHostResultV01(request, stopped);
    const coverage = normalizeNativeHostCapabilityCoverageV01([
      ...boundary.capability_coverage,
      ...observations,
    ]);
    return assertNativeHostResultV01(request, { ...boundary, capability_coverage: coverage });
  } catch {
    // A malformed report or conflicting witness cannot replace a confirmed cancellation.
    return boundary;
  }
}

async function invokeAdapterBounded(
  adapter: NativeHostAdapterV01,
  request: NativeHostRequestV01,
  input: {
    timeout_ms: number;
    stop_settle_timeout_ms: number;
    schedule_timeout?: NativeHostTimeoutSchedulerV01;
    cancellation_signal?: AbortSignal;
    lifecycle_sink?: NativeHostLifecycleSinkV01;
    resume_binding?: NativeHostResumeBindingV01 | null;
    now: () => string;
    on_invocation_started?: () => void;
  },
): Promise<{ result: NativeHostResultV01 } | { outcome: "cancelled" | "timed_out" | "failed"; reason: string; stopped_result?: NativeHostResultV01 }> {
  const controller = new AbortController();
  let cancelTimeout: (() => void) | null = null;
  let cancelListener: (() => void) | null = null;
  let invocation: NativeHostInvocationV01;
  try {
    invocation = adapter.invoke(request, {
      cancellation_signal: controller.signal,
      timeout_ms: input.timeout_ms,
      stop_settle_timeout_ms: input.stop_settle_timeout_ms,
      lifecycle_sink: input.lifecycle_sink,
      resume_binding: input.resume_binding,
    });
  } catch {
    return { outcome: "failed", reason: "native_host_adapter_failed" };
  }
  const observedResultOutcome: {
    value:
      | { status: "fulfilled"; result: NativeHostResultV01 }
      | { status: "rejected"; error: unknown }
      | null;
  } = { value: null };
  const resultOutcome = Promise.resolve(invocation.result).then(
    (result) => {
      observedResultOutcome.value = { status: "fulfilled", result };
      return observedResultOutcome.value;
    },
    (error: unknown) => {
      observedResultOutcome.value = { status: "rejected", error };
      return observedResultOutcome.value;
    },
  );
  const settledOutcome = Promise.resolve(invocation.settled).then(
    () => true,
    () => false,
  );
  const completion = Promise.all([resultOutcome, settledOutcome]).then(
    ([result, settled]) => ({
      kind: "completion" as const,
      result,
      settled,
    }),
  );
  let controlRequested = false;
  let stopOutcome: Promise<boolean> | null = null;
  let resolveControl!: (value: {
    kind: "control";
    outcome: "cancelled" | "timed_out";
    reason: string;
  }) => void;
  const control = new Promise<{
    kind: "control";
    outcome: "cancelled" | "timed_out";
    reason: string;
  }>((resolve) => {
    resolveControl = resolve;
  });
  const requestControl = (
    outcome: "cancelled" | "timed_out",
    reason: string,
  ) => {
    if (controlRequested) return;
    controlRequested = true;
    controller.abort(reason);
    try {
      stopOutcome = Promise.resolve(
        invocation.request_stop({
          reason: outcome === "timed_out" ? "timeout" : "cancellation_requested",
        }),
      ).then(
        () => true,
        () => false,
      );
    } catch {
      stopOutcome = Promise.resolve(false);
    }
    resolveControl({ kind: "control", outcome, reason });
  };
  try {
    // The adapter has already started. A failing ownership write or timer
    // setup must not detach it from the controller and certify a false drain.
    try {
      input.on_invocation_started?.();
      cancelTimeout = (
        input.schedule_timeout ?? scheduleNativeHostTimeoutV01
      )({
        timeout_ms: input.timeout_ms,
        on_timeout: () =>
          requestControl("timed_out", "native_host_timeout"),
      });
    } catch {
      requestControl("cancelled", "native_host_setup_failed");
      const stopped = await confirmInvocationStopSettledV01({
        stop_outcome: stopOutcome ?? Promise.resolve(false),
        settled_outcome: settledOutcome,
        timeout_ms: input.stop_settle_timeout_ms,
      });
      if (!stopped) throw new NativeHostInvocationUnsettledErrorV01("native_host_stop_settlement_unconfirmed");
      return { outcome: "failed", reason: "native_host_adapter_failed" };
    }
    if (input.cancellation_signal) {
      cancelListener = () =>
        requestControl("cancelled", "native_host_cancelled");
      if (input.cancellation_signal.aborted) cancelListener();
      else
        input.cancellation_signal.addEventListener("abort", cancelListener, {
          once: true,
        });
    }
    const first = await Promise.race([completion, control]);
    if (first.kind === "completion") {
      if (!first.settled) {
        requestControl("cancelled", "native_host_settlement_unconfirmed");
        await confirmInvocationStopSettledV01({
          stop_outcome: stopOutcome ?? Promise.resolve(false),
          settled_outcome: settledOutcome,
          timeout_ms: input.stop_settle_timeout_ms,
        });
        throw new NativeHostInvocationUnsettledErrorV01(
          "native_host_settlement_unconfirmed",
        );
      }
      if (first.result.status === "fulfilled") return { result: first.result.result };
      if (first.result.error instanceof NativeHostReconciliationRequiredErrorV01) throw first.result.error;
      return { outcome: "failed", reason: "native_host_adapter_failed" };
    }
    const stopConfirmed = await confirmInvocationStopSettledV01({
      stop_outcome: stopOutcome ?? Promise.resolve(false),
      settled_outcome: settledOutcome,
      timeout_ms: input.stop_settle_timeout_ms,
    });
    if (!stopConfirmed) {
      throw new NativeHostInvocationUnsettledErrorV01(
        "native_host_stop_settlement_unconfirmed",
      );
    }
    await Promise.resolve();
    const stoppedResult = observedResultOutcome.value;
    if (
      stoppedResult?.status === "fulfilled" &&
      (stoppedResult.result.outcome === "completed" ||
        (adapter.execution_profile === "offline_file_patch" && stoppedResult.result.outcome === first.outcome))
    ) {
      return { result: stoppedResult.result };
    }
    if (
      stoppedResult?.status === "rejected" &&
      stoppedResult.error instanceof NativeHostReconciliationRequiredErrorV01
    ) {
      throw stoppedResult.error;
    }
    return { outcome: first.outcome, reason: first.reason,
      stopped_result: first.outcome === "cancelled" && stoppedResult?.status === "fulfilled" ? stoppedResult.result : undefined };
  } finally {
    cancelTimeout?.();
    if (input.cancellation_signal && cancelListener) {
      input.cancellation_signal.removeEventListener("abort", cancelListener);
    }
  }
}

export const scheduleNativeHostTimeoutV01: NativeHostTimeoutSchedulerV01 = ({
  timeout_ms,
  on_timeout,
}) => {
  const timeout = setTimeout(on_timeout, timeout_ms);
  return () => clearTimeout(timeout);
};

class NativeHostInvocationUnsettledErrorV01 extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "NativeHostInvocationUnsettledErrorV01";
  }
}

async function confirmInvocationStopSettledV01(input: {
  stop_outcome: Promise<boolean>;
  settled_outcome: Promise<boolean>;
  timeout_ms: number;
}): Promise<boolean> {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  const confirmation = Promise.all([
    input.stop_outcome,
    input.settled_outcome,
  ]).then(([stopCompleted, settled]) => stopCompleted && settled);
  const expired = new Promise<false>((resolve) => {
    timeout = setTimeout(() => resolve(false), input.timeout_ms);
  });
  try {
    return await Promise.race([confirmation, expired]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export function shouldAttachNativeHostTaskStartGuideV01(input: {
  adapter: Pick<NativeHostAdapterV01, "provider_egress">;
  resume_existing_run: boolean;
}): boolean {
  return (
    input.adapter.provider_egress === "native_host_managed" &&
    !input.resume_existing_run
  );
}

export function buildDirectNativeHostRunIdentityV01(input: {
  config: VNextLocalOperatorPilotConfigV01;
  mode: NativeHostRunModeV01;
  admission: PersistedHostPacketAdmissionV01;
  adapter: Pick<NativeHostAdapterV01, "adapter_version" | "capability_version">;
  automation_context: NativeHostAutomationContextV01 | null;
  repository_delegation_context?: NativeHostRepositoryDelegationContextV01 | null;
}) {
  const lineageMaterial =
    (input.admission.packet_lineage.lineage_kind === "bounded_preparation" ||
      input.admission.packet_lineage.lineage_kind === "stateless_review_replacement" ||
      input.admission.packet_lineage.lineage_kind === "stateless_review_terminal_successor")
      ? { bounded_preparation: input.admission.packet_lineage }
      : input.admission.packet_lineage.lineage_kind === "authored_successor_task"
      ? { authored_successor: input.admission.packet_lineage }
      : input.admission.packet_lineage.lineage_kind === "semantic_transition"
      ? {
          source_transition_receipt_ref:
            input.admission.packet_lineage.source_transition_receipt_ref,
        }
      : input.admission.packet_lineage.lineage_kind === "initial_user_defined"
        ? {
            initial_work_definition_ref:
              input.admission.packet_lineage.first_work_definition_ref,
            initial_work_request_ref:
              input.admission.packet_lineage.first_work_request_ref,
            initial_operator_action_ref:
              input.admission.packet_lineage.operator_action_ref,
          }
        : ("work_definition_revision_ref" in input.admission.packet_lineage)
          ? {
              revised_work_definition_ref:
                input.admission.packet_lineage.work_definition_revision_ref,
              revised_work_request_ref:
                input.admission.packet_lineage.work_revision_request_ref,
              revision_operator_action_ref:
                input.admission.packet_lineage.operator_action_ref,
              immediate_prior_packet_ref:
                input.admission.packet_lineage.immediate_prior_packet_ref,
              origin_first_work_definition_ref:
                input.admission.packet_lineage.origin_first_work_definition_ref,
            }
          : {
              operational_continuation_admission_ref:
                input.admission.packet_lineage
                  .operational_continuation_admission_ref,
              operational_continuation_materialization_ref:
                input.admission.packet_lineage
                  .operational_continuation_materialization_ref,
              immediate_prior_packet_ref:
                input.admission.packet_lineage.immediate_prior_packet_ref,
            };
  const material = canonicalizeProtocolValueV01({
    contract: DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    mode: input.mode,
    packet_id: input.admission.packet.packet_id,
    packet_fingerprint: input.admission.packet.integrity.fingerprint,
    work_ref: input.admission.work_ref,
    task_ref: input.admission.task_ref,
    ...lineageMaterial,
    root_fingerprint: input.admission.root_scope.root_fingerprint,
    root_physical_identity: input.admission.root_scope.physical_root_identity,
    root_kind: input.admission.root_scope.root_kind,
    adapter_version: input.adapter.adapter_version,
    capability_version: input.adapter.capability_version,
    automation_context: input.automation_context,
    ...(input.repository_delegation_context
      ? { repository_delegation_context: input.repository_delegation_context }
      : {}),
  });
  const digest = createHash("sha256").update(material).digest("hex");
  return {
    run_id: `host-run:${digest.slice(0, 24)}`,
    request_id: `host-request:${digest.slice(0, 24)}`,
    idempotency_key: `sha256:${digest}`,
  };
}

function sourceTransitionReceiptRefV01(
  admission: PersistedHostPacketAdmissionV01,
): ExternalRefV01 | null {
  return admission.packet_lineage.lineage_kind === "semantic_transition"
    ? admission.packet_lineage.source_transition_receipt_ref
    : null;
}

function admissionLineageRefsV01(
  admission: PersistedHostPacketAdmissionV01,
): ExternalRefV01[] {
  return (admission.packet_lineage.lineage_kind === "bounded_preparation" || (admission.packet_lineage.lineage_kind === "stateless_review_replacement" || admission.packet_lineage.lineage_kind === "stateless_review_terminal_successor"))
    ? [admission.packet_lineage.immediate_prior_packet_ref]
    : admission.packet_lineage.lineage_kind === "authored_successor_task"
    ? [admission.packet_lineage.successor_definition_ref, admission.packet_lineage.operator_action_ref,
        admission.packet_lineage.immediate_prior_packet_ref, admission.packet_lineage.predecessor_receipt_ref]
    : admission.packet_lineage.lineage_kind === "semantic_transition"
    ? [admission.packet_lineage.source_transition_receipt_ref]
    : admission.packet_lineage.lineage_kind === "initial_user_defined"
      ? [
          admission.packet_lineage.first_work_definition_ref,
          admission.packet_lineage.first_work_request_ref,
          admission.packet_lineage.operator_action_ref,
        ]
      : ("work_definition_revision_ref" in admission.packet_lineage)
        ? [
            admission.packet_lineage.work_definition_revision_ref,
            admission.packet_lineage.work_revision_request_ref,
            admission.packet_lineage.operator_action_ref,
            admission.packet_lineage.immediate_prior_packet_ref,
            admission.packet_lineage.origin_first_work_definition_ref,
          ]
        : [
            admission.packet_lineage.operational_continuation_admission_ref,
            admission.packet_lineage
              .operational_continuation_materialization_ref,
            admission.packet_lineage.immediate_prior_packet_ref,
          ];
}

function readReceiptForRun(
  db: Database.Database,
  input: { workspace_id: string; project_id: string; run_id: string },
): RunReceiptV01 | null {
  const rows = db
    .prepare(
      `SELECT payload_json FROM vnext_core_records
       WHERE workspace_id = ? AND project_id = ?
         AND record_kind = 'run_receipt'
         AND json_extract(payload_json, '$.run_id') = ?
       ORDER BY created_at, record_id LIMIT 2`,
    )
    .all(input.workspace_id, input.project_id, input.run_id) as Array<{
    payload_json: string;
  }>;
  if (rows.length > 1) refuse("direct_host_run_conflict", 409);
  if (!rows[0]) return null;
  let receipt: unknown;
  try {
    receipt = JSON.parse(rows[0].payload_json);
  } catch {
    refuse("direct_host_run_conflict", 409);
  }
  if (validateRunReceiptV01(receipt).status !== "valid") {
    refuse("direct_host_run_conflict", 409);
  }
  return receipt as RunReceiptV01;
}

function assertReceiptBindsAdmission(
  receipt: RunReceiptV01,
  admission: PersistedHostPacketAdmissionV01,
  runId: string,
): void {
  if (
    receipt.run_id !== runId ||
    receipt.workspace_id !== admission.packet.workspace_id ||
    receipt.project_id !== admission.packet.project_id ||
    canonicalizeProtocolValueV01(receipt.work_ref) !==
      canonicalizeProtocolValueV01(admission.work_ref) ||
    receipt.task_context_packet_ref?.external_id !== admission.packet.packet_id ||
    receipt.task_context_packet_ref.source_ref !==
      admission.packet.integrity.fingerprint ||
    !admissionLineageRefsV01(admission).every((lineageRef) =>
      receipt.source_refs.some(
        (ref) =>
          ref.ref_type === lineageRef.ref_type &&
          ref.external_id === lineageRef.external_id &&
          ref.source_ref === lineageRef.source_ref,
      ),
    ) ||
    !receipt.source_refs.some(
      (ref) =>
        ref.ref_type === "project_root_scope" &&
        ref.source_ref === admission.root_scope.root_fingerprint,
    )
  ) {
    refuse("direct_host_run_conflict", 409);
  }
}

function hostApprovalResidueForReceiptV01(input: {
  run: AutonomyRunRecord;
  request: NativeHostRequestV01;
  admission: PersistedHostPacketAdmissionV01;
  reporter_ref: ExternalRefV01;
  recorded_at: string;
}): RunReceiptHostApprovalV01[] {
  let requests;
  let decisions;
  try {
    requests = readNativeHostApprovalRequestResidueV01(
      input.run.metadata.approval_requests,
    );
    decisions = readNativeHostApprovalDecisionResidueV01(
      input.run.metadata.approval_decisions,
    );
  } catch (error) {
    refuse(
      error instanceof NativeHostApprovalResidueErrorV01
        ? `direct_host_receipt_${error.code}`
        : "direct_host_receipt_approval_residue_invalid",
      409,
    );
  }
  const decisionsByApproval = new Map<
    string,
    (typeof decisions)[number]
  >();
  for (const decision of decisions) {
    const prior = decisionsByApproval.get(decision.approval_id);
    if (
      prior &&
      canonicalizeProtocolValueV01(prior) !==
        canonicalizeProtocolValueV01(decision)
    ) {
      refuse("direct_host_receipt_approval_decision_conflict", 409);
    }
    decisionsByApproval.set(decision.approval_id, decision);
  }
  const runThreadRef = protocolExternalRefMetadataV01(
    input.run.metadata.host_thread_ref,
  );
  const runTurnRef = protocolExternalRefMetadataV01(
    input.run.metadata.host_turn_ref,
  );
  if (requests.length > 0 && (!runThreadRef || !runTurnRef)) {
    refuse("direct_host_receipt_approval_host_binding_missing", 409);
  }
  const recordedAt = parseStrictIsoTimestampV01(input.recorded_at);
  return requests.map((request) => {
    const issuedAt = parseStrictIsoTimestampV01(request.issued_at);
    if (
      request.workspace_id !== input.request.workspace_id ||
      request.project_id !== input.request.project_id ||
      request.run_id !== input.request.run_id ||
      request.packet_id !== input.admission.packet.packet_id ||
      request.packet_fingerprint !==
        input.admission.packet.integrity.fingerprint ||
      (runThreadRef &&
        canonicalizeProtocolValueV01(runThreadRef) !==
          canonicalizeProtocolValueV01(request.host_thread_ref)) ||
      (runTurnRef &&
        canonicalizeProtocolValueV01(runTurnRef) !==
          canonicalizeProtocolValueV01(request.host_turn_ref)) ||
      issuedAt === null ||
      recordedAt === null ||
      issuedAt > recordedAt
    ) {
      refuse("direct_host_receipt_approval_binding_conflict", 409);
    }
    const decision = decisionsByApproval.get(request.approval_id) ?? null;
    if (
      decision &&
      (decision.idempotency_fingerprint !== request.idempotency_fingerprint ||
        parseStrictIsoTimestampV01(decision.decided_at) === null ||
        parseStrictIsoTimestampV01(decision.decided_at)! > recordedAt)
    ) {
      refuse("direct_host_receipt_approval_fingerprint_conflict", 409);
    }
    const approvalRef = localRef(
      "native_host_approval",
      request.approval_id,
      request.issued_at,
      request.idempotency_fingerprint,
      NATIVE_HOST_APPROVAL_VERSION_V01,
    );
    const resourceRefs = uniqueRefs([
      ...request.repository_relative_paths.map((relativePath) =>
        repositoryArtifactRef(
          relativePath,
          request.issued_at,
          "direct_local_observation",
        ),
      ),
      ...request.network_resources.map((resource) =>
        localRef(
          "native_host_network_resource",
          resource,
          request.issued_at,
          createProtocolSha256V01(resource),
          NATIVE_HOST_APPROVAL_VERSION_V01,
        ),
      ),
      ...(request.repository_relative_paths.length === 0 &&
      request.network_resources.length === 0
        ? [input.admission.root_scope.root_scope_ref]
        : []),
    ]);
    const decisionFingerprint = decision
      ? createProtocolSha256V01(
          canonicalizeProtocolValueV01({
            approval_id: decision.approval_id,
            idempotency_fingerprint: decision.idempotency_fingerprint,
            decision: decision.decision,
            decision_source: decision.decision_source,
            decided_at: decision.decided_at,
            control_revision: decision.control_revision,
          }),
        )
      : null;
    return {
      approval_ref: approvalRef,
      host_thread_ref: request.host_thread_ref,
      host_turn_ref: request.host_turn_ref,
      host_item_ref: request.host_item_ref,
      host_request_ref: request.host_request_ref,
      operation_class: request.operation_class,
      resource_summary: request.resource_summary,
      resource_refs: resourceRefs,
      command_fingerprint: request.command_fingerprint,
      request_fingerprint: request.idempotency_fingerprint,
      decision: decision?.decision ?? null,
      decision_source: decision?.decision_source ?? null,
      decision_fingerprint: decisionFingerprint,
      issued_at: request.issued_at,
      decided_at: decision?.decided_at ?? null,
      expires_at: request.expires_at,
      coverage:
        decision?.decision_source === "bounded_capability_grant" ||
        decision?.decision_source === "run_cancellation"
          ? "enforced"
          : "observed",
      source_refs: uniqueRefs([
        input.reporter_ref,
        input.admission.packet_ref,
        input.admission.root_scope.root_scope_ref,
        approvalRef,
        request.host_thread_ref,
        request.host_turn_ref,
        request.host_item_ref,
        request.host_request_ref,
        ...resourceRefs,
      ]),
      semantic_approval_created: false,
    };
  });
}

function protocolExternalRefMetadataV01(value: unknown): ExternalRefV01 | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    validateExternalRefV01(value).status !== "valid"
  ) {
    return null;
  }
  return value as ExternalRefV01;
}

function requiredCheckIdsForAdapterV01(
  adapter: NativeHostAdapterV01,
  deliveryScope: NativeHostDeliveryScopeV01,
  packetRequiredCheckIds: string[],
): string[] {
  if (deliveryScope === "local_offline_worker") return [...new Set([...PI_FILE_PATCH_CHECKS, ...packetRequiredCheckIds])].sort();
  const deliveryCheckId = deliveryScope === "native_host_managed"
    ? "validated_packet_delivery" : adapter.required_local_delivery_check ?? "deterministic_packet_delivery";
  // This fixed profile owns its obligations before candidate data is read.
  // Missing checks are synthesized as skipped by the existing normalizer.
  const fixed = adapter.adapter_version === WORKFLOW_COST_ADAPTER && adapter.capability_version === WORKFLOW_COST_PROFILE
    ? WORKFLOW_COST_CHECKS : [];
  return [...new Set([deliveryCheckId, ...packetRequiredCheckIds, ...fixed])].sort();
}

function verificationForResult(
  result: NativeHostResultV01,
  requiredCheckIds: string[],
  checks: RunReceiptV01["checks"],
  skippedChecks: RunReceiptV01["skipped_checks"],
): RunReceiptV01["verification"] {
  const evidence = [...checks, ...skippedChecks];
  const hasHostResidue = evidence.some(check => check.basis === "attested");
  const hasObservedResidue = evidence.some(check => check.basis === "observed");
  const basis =
    hasHostResidue && hasObservedResidue
      ? ("mixed" as const)
      : hasHostResidue
        ? ("attested" as const)
        : hasObservedResidue
          ? ("observed" as const)
          : ("unknown" as const);
  const sourceRefs = uniqueRefs(evidence.flatMap(check => check.source_refs));
  const required = new Set(requiredCheckIds);
  const requiredChecks = result.checks.filter((check) =>
    required.has(check.check_id),
  );
  const requiredSkipped = result.skipped_checks.filter((check) =>
    required.has(check.check_id),
  );
  const anyFailed = result.checks.some((check) => check.status === "failed");
  const requiredNonpassing = requiredChecks.some(
    (check) => check.status !== "passed",
  );
  const allRequiredPassed = requiredCheckIds.every((checkId) =>
    requiredChecks.some(
      (check) => check.check_id === checkId && check.status === "passed",
    ),
  );
  let status: RunReceiptV01["verification"]["status"];
  if (anyFailed || requiredNonpassing) {
    status = "failed";
  } else if (
    result.checks.length === 0 &&
    result.skipped_checks.length === 0
  ) {
    status = result.outcome === "completed" ? "unknown" : "not_run";
  } else if (
    result.outcome === "completed" &&
    allRequiredPassed &&
    requiredSkipped.length === 0 &&
    !result.checks.some((check) =>
      ["blocked", "unknown"].includes(check.status),
    ) &&
    result.skipped_checks.length === 0
  ) {
    status = "passed";
  } else {
    status = "partial";
  }
  return {
    status,
    basis,
    required_check_ids: requiredCheckIds,
    source_refs: sourceRefs,
  };
}

function lifecycleForOutcome(outcome: NativeHostTerminalOutcomeV01): {
  run_status: AutonomyRunnerStatus;
  step_status: "completed" | "blocked" | "failed" | "cancelled";
  stop_reason: string;
  run_event_type:
    | "run_completed"
    | "run_blocked"
    | "run_failed"
    | "run_cancelled"
    | "run_timed_out";
  step_event_type:
    | "step_completed"
    | "step_blocked"
    | "step_failed"
    | "step_cancelled";
} {
  if (outcome === "completed") {
    return {
      run_status: "completed",
      step_status: "completed",
      stop_reason: "native_host_completed",
      run_event_type: "run_completed",
      step_event_type: "step_completed",
    };
  }
  if (outcome === "blocked" || outcome === "unavailable") {
    return {
      run_status: "blocked",
      step_status: "blocked",
      stop_reason: `native_host_${outcome}`,
      run_event_type: "run_blocked",
      step_event_type: "step_blocked",
    };
  }
  if (outcome === "cancelled") {
    return {
      run_status: "cancelled",
      step_status: "cancelled",
      stop_reason: "native_host_cancelled",
      run_event_type: "run_cancelled",
      step_event_type: "step_cancelled",
    };
  }
  if (outcome === "timed_out") {
    return {
      run_status: "timed_out",
      step_status: "cancelled",
      stop_reason: "native_host_timed_out",
      run_event_type: "run_timed_out",
      step_event_type: "step_cancelled",
    };
  }
  return {
    run_status: "failed",
    step_status: "failed",
    stop_reason: "native_host_failed",
    run_event_type: "run_failed",
    step_event_type: "step_failed",
  };
}

function receiptExecutionStatus(
  outcome: NativeHostTerminalOutcomeV01,
): RunReceiptV01["execution"]["status"] {
  if (outcome === "completed") return "completed";
  if (outcome === "cancelled" || outcome === "timed_out") return "cancelled";
  if (outcome === "blocked" || outcome === "unavailable") return "blocked";
  return "failed";
}

async function settleRoundTripResultV01(
  db: Database.Database,
  input: Omit<
    DirectNativeHostRoundTripResultV01,
    | "round_trip_version"
    | "packet_copy_actions"
    | "handoff_paste_actions"
    | "result_paste_actions"
    | "internal_id_entry_actions"
    | "proposal"
    | "proposal_created"
    | "decision_created"
    | "transition_created"
    | "evidence_accepted"
    | "work_closed"
    | "semantic_state_changed"
  > & {
    config: VNextLocalOperatorPilotConfigV01;
  },
  proposalAdmission: RunAssessmentProposalAdmissionDependenciesV01 | undefined,
): Promise<DirectNativeHostRoundTripResultV01> {
  const { config, ...result } = input;
  const { settleRunAssessmentProposalV01 } = await import(
    "@/lib/vnext/runtime/run-assessment-proposal-admission"
  );
  const settlement = settleRunAssessmentProposalV01(
    db,
    {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
      receipt: input.receipt,
    },
    proposalAdmission,
  );
  return roundTripResult({
    ...result,
    proposal:
      settlement.status === "available"
        ? {
            status: "available",
            proposal_id: settlement.proposal.proposal_id,
            proposal_fingerprint: settlement.proposal.integrity.fingerprint,
            proposal_status: "pending_review",
            admission_status: settlement.admission_status,
          }
        : settlement,
    proposal_created:
      settlement.status === "available" &&
      settlement.admission_status === "inserted",
  });
}

function roundTripResult(
  input: Omit<
    DirectNativeHostRoundTripResultV01,
    | "round_trip_version"
    | "packet_copy_actions"
    | "handoff_paste_actions"
    | "result_paste_actions"
    | "internal_id_entry_actions"
    | "decision_created"
    | "transition_created"
    | "evidence_accepted"
    | "work_closed"
    | "semantic_state_changed"
  >,
): DirectNativeHostRoundTripResultV01 {
  return {
    round_trip_version: DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
    ...input,
    packet_copy_actions: 0,
    handoff_paste_actions: 0,
    result_paste_actions: 0,
    internal_id_entry_actions: 0,
    decision_created: false,
    transition_created: false,
    evidence_accepted: false,
    work_closed: false,
    semantic_state_changed: false,
  };
}

function resolveWorkRef(
  packet: TaskContextPacketV01,
  observedAt: string,
): ExternalRefV01 {
  if (packet.work_ref && typeof packet.work_ref === "object") {
    return packet.work_ref;
  }
  if (typeof packet.work_ref === "string" && packet.work_ref.length > 0) {
    return localRef(
      "work",
      packet.work_ref,
      observedAt,
      null,
      packet.packet_version,
      "derived_interpretation",
    );
  }
  refuse("direct_host_work_scope_missing", 409);
}

async function resolveRootKind(
  root: string,
  inspectedKind: "plain_folder" | "git_repository",
): Promise<NativeHostRootScopeV01["root_kind"]> {
  if (inspectedKind === "plain_folder") return "plain_folder";
  try {
    const gitMarker = await lstat(`${root}/.git`);
    return gitMarker.isFile() ? "git_worktree" : "git_repository";
  } catch {
    refuse("direct_host_root_scope_mismatch", 409);
  }
}

function repositoryArtifactRef(
  relativePath: string,
  observedAt: string,
  trustClass: ExternalRefV01["trust_class"] = "host_attestation",
): ExternalRefV01 {
  return {
    ref_version: "external_ref.v0.1",
    ref_type: "repository_relative_artifact",
    external_id: relativePath,
    observed_at: observedAt,
    source_ref: createProtocolSha256V01(relativePath),
    compatibility_namespace: DIRECT_NATIVE_HOST_ROUND_TRIP_VERSION_V01,
    trust_class: trustClass,
  };
}

function stableResidueIdV01(kind: string, value: unknown): string {
  return `${kind}:${createProtocolSha256V01(
    canonicalizeProtocolValueV01(value),
  )}`;
}

function localRef(
  refType: string,
  externalId: string,
  observedAt: string,
  sourceRef: string | null,
  namespace: string,
  trustClass: ExternalRefV01["trust_class"] = "direct_local_observation",
): ExternalRefV01 {
  return {
    ref_version: "external_ref.v0.1",
    ref_type: refType,
    external_id: externalId,
    observed_at: observedAt,
    source_ref: sourceRef,
    compatibility_namespace: namespace,
    trust_class: trustClass,
  };
}

function uniqueRefs(
  refs: Array<ExternalRefV01 | null | undefined>,
): ExternalRefV01[] {
  const seen = new Set<string>();
  return refs.filter((ref): ref is ExternalRefV01 => {
    if (!ref) return false;
    const key = canonicalizeProtocolValueV01({
      scope: ref.compatibility_namespace
        ? `namespace:${ref.compatibility_namespace}`
        : `provider:${ref.provider ?? ""}|host:${ref.host ?? ""}`,
      ref_type: ref.ref_type,
      external_id: ref.external_id,
    });
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function validAutomationContext(
  value: NativeHostAutomationContextV01 | null | undefined,
): value is NativeHostAutomationContextV01 {
  const validBase = Boolean(
    value &&
      value.automatic_retry_allowed === false &&
      value.scheduler_started === false &&
      value.policy_ref?.ref_version === "external_ref.v0.1" &&
      value.capability_grant_ref?.ref_version === "external_ref.v0.1" &&
      (value.control_revision === null ||
        (Number.isSafeInteger(value.control_revision) &&
          value.control_revision! >= 0)),
  );
  if (!validBase || !value?.bounded_cycle) return validBase;
  const cycle = value.bounded_cycle;
  return Boolean(
    cycle.profile === "bounded_autohunt_review_needed.v0.1" &&
      cycle.cycle_id.length > 0 &&
      cycle.attempt === 1 &&
      cycle.trigger_ref?.ref_version === "external_ref.v0.1" &&
      cycle.grant?.grant_version ===
        "bounded_automation_capability_grant.v0.1" &&
      cycle.grant.profile === cycle.profile &&
      validateBoundedAutomationCapabilityGrantV01(cycle.grant) &&
      value.capability_grant_ref.external_id === cycle.grant.grant_id &&
      value.capability_grant_ref.source_ref === cycle.grant.grant_fingerprint &&
      cycle.cycle_id.startsWith("bounded-cycle:"),
  );
}

function strictTimestamp(value: string): string {
  if (parseStrictIsoTimestampV01(value) === null) {
    refuse("direct_host_clock_invalid", 500);
  }
  return value;
}

function refuse(
  code: string,
  status = 400,
  receipt: RunReceiptV01 | null = null,
): never {
  throw new DirectNativeHostRoundTripErrorV01(code, status, receipt);
}
