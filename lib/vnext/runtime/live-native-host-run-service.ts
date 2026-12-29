import type { LiveAdmissionV01, LiveHostDrainV01 } from "./live-host-drain";
import {
  assertInteractiveRuntimeV01, createInteractiveOwnerV01, interactiveRecoveryBasisV01, interactiveRecoverySnapshotV01,
  ownsInteractiveRunV01, recordedInteractiveRuntimeV01, type InteractiveOwnerV01,
} from "./live-interactive-owner";
import { fingerprintNativeHostPhysicalRootIdentityV01 } from "@/lib/vnext/native-host/project-root-identity";
import type Database from "better-sqlite3";
import { randomUUID } from "node:crypto";

import {
  appendAutonomyRunLedgerEvent,
  buildAutonomyRunEventRecord,
  readLatestManagedLiveAutonomyRunSummaryV01,
  readAutonomyRunLedgerRecord,
  updateAutonomyRunLedgerFields,
  updateAutonomyRunStepLedgerFields,
} from "@/lib/autonomy/runner-ledger";
import { isTerminalRunnerStatus } from "@/lib/autonomy/runner-state";
import { assertNativeHostPublicTextV01 } from "@/lib/vnext/native-host/native-host-contract";
import { composeNativeHostExecutionV01, type NativeHostExecutionAttemptV01, type NativeHostExecutionCompositionV01, type NativeHostExecutionCompositionOptionsV01 } from "@/lib/vnext/native-host/native-host-execution-composition";
import { LiveNativeHostRunServiceErrorV01 } from "./live-native-host-run-error";
export { LiveNativeHostRunServiceErrorV01 } from "./live-native-host-run-error";
import { scheduleNativeHostTimeoutV01 } from "@/lib/vnext/runtime/direct-native-host-round-trip";
import { createCanonicalRepositoryDelegationTestAdapterV01 } from "@/lib/vnext/native-host/canonical-repository-delegation-test-adapter";
import { canonicalizeRepositoryRelativePathV01 } from "@/lib/vnext/repository-relative-path";
import { validateExternalRefV01 } from "@/lib/vnext/task-context-packet";
import {
  canonicalizeProtocolValueV01,
  createProtocolSha256V01,
  parseStrictIsoTimestampV01,
} from "@/lib/vnext/protocol-primitives";
import { readCanonicalProjectWithRootV01 } from "@/lib/vnext/persistence/project-identity-registry";
import {
  readRepositoryManagedResumeAttemptV01,
  insertRepositoryManagedResumeCancellationInsideTransactionV01,
  markRepositoryManagedResumeCancellationSignalInsideTransactionV01,
  markRepositoryManagedResumeCancellationStopConfirmedInsideTransactionV01,
  readRepositoryManagedResumeCancellationV01,
  readRepositoryManagedResumeRuntimeClaimV01,
  readRepositoryExecutionAttachmentV01,
  readRepositoryRunResumeCheckpointV01,
  transitionRepositoryManagedResumeAttemptInsideTransactionV01,
  transitionRepositoryManagedResumeRuntimeClaimInsideTransactionV01,
} from "@/lib/vnext/persistence/repository-execution-store";
import {
  reconcileManagedResumeInsideTransactionV01,
  resumeClockOrderedV01,
} from "@/lib/vnext/repository-execution/repository-managed-resume-clock";
import { admitRepositoryRunResumeCheckpointV01 } from "@/lib/vnext/repository-execution/repository-run-resume";
import type { RepositoryExecutionDependenciesV01 } from "@/lib/vnext/repository-execution/repository-execution";
import {
  admitPreparedNativeHostRunClaimInsideTransactionV01,
  admitPersistedHostTaskContextPacketV01,
  DirectNativeHostRoundTripErrorV01,
  prepareNativeHostRunClaimInsideTransactionV01,
  runDirectNativeHostRoundTripV01,
  type DirectNativeHostRoundTripDependenciesV01,
  type NativeHostTimeoutSchedulerV01,
  type PersistedHostPacketAdmissionV01,
  type PreparedNativeHostRunClaimV01,
} from "@/lib/vnext/runtime/direct-native-host-round-trip";
import {
  admitVNextLocalOperatorMutationV01,
  admitVNextLocalOperatorMutationInsideTransactionV01,
  authenticateVNextLocalOperatorSessionV01,
  openVNextLocalOperatorDatabaseV01,
  VNextLocalOperatorSessionErrorV01,
  type VNextLocalOperatorPilotConfigV01,
  type VNextLocalOperatorSecretSourceV01,
  type VNextLocalOperatorSessionCredentialV01,
  type VNextLocalOperatorSessionMutationAdmissionV01,
} from "@/lib/vnext/runtime/local-operator-session";
import type { VNextLocalRuntimeClockV01 } from "@/lib/vnext/runtime/local-runtime-clock";
import { projectVNextOperatorPilotContinuityV01, VNextOperatorPilotContinuityErrorV01 } from "@/lib/vnext/runtime/operator-pilot-project-continuity";
import {
  appendNativeHostApprovalDecisionResidueV01,
  appendNativeHostApprovalRequestResidueV01,
} from "@/lib/vnext/runtime/native-host-approval-residue";
import type {
  AutonomyRunRecord,
  AutonomyRunSummary,
} from "@/types/autonomy-runner-execution";
import {
  NATIVE_HOST_APPROVAL_VERSION_V01,
  type NativeHostAdapterV01,
  type NativeHostApprovalDecisionKindV01,
  type NativeHostApprovalDecisionV01,
  type NativeHostApprovalRequestV01,
  type NativeHostAutomationContextV01,
  type NativeHostLifecycleEventV01,
  type NativeHostLifecycleSinkV01,
  type NativeHostRequestV01,
  type NativeHostRepositoryDelegationContextV01,
  type NativeHostRepositoryResumeContextV01,
  type NativeHostResumeBindingV01,
  type NativeHostRunModeV01,
} from "@/types/vnext/native-host-adapter";
import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import type { RepositoryManagedResumeAttemptV01 } from "@/types/vnext/repository-managed-resume";
import { REPOSITORY_MANAGED_RESUME_CANCELLATION_VERSION_V01 } from "@/types/vnext/repository-managed-resume";
import { validateBoundedAutomationCapabilityGrantV01 } from "@/lib/vnext/bounded-automation-cycle";
import { readBoundedAutomationCapabilityGrantV01 } from "@/lib/vnext/persistence/bounded-automation-authority";

export const LIVE_NATIVE_HOST_RUN_SERVICE_VERSION_V01 =
  "live_native_host_run_service.v0.1" as const;

export const DEFAULT_LIVE_TIMEOUT_MS = 15 * 60 * 1_000;
const DEFAULT_STOP_SETTLE_TIMEOUT_MS = 10_000;
const MAX_EVENT_FINGERPRINTS = 128;

type PendingApprovalProjectionV01 = NativeHostApprovalRequestV01 & {
  control_revision: number;
  decision_submitted: boolean;
};

export interface LiveNativeHostRunProjectionV01 {
  service_version: typeof LIVE_NATIVE_HOST_RUN_SERVICE_VERSION_V01;
  status:
    | "idle"
    | "queued"
    | "starting"
    | "running"
    | "waiting_for_approval"
    | "cancelling"
    | "paused"
    | "blocked"
    | "completed"
    | "failed"
    | "cancelled"
    | "timed_out";
  run_ref: string | null;
  mode: NativeHostRunModeV01 | null;
  control_revision: number;
  reconciliation_required: boolean;
  public_reason: string | null;
  capability: {
    status:
      | "not_checked"
      | "checking"
      | "available"
      | "unavailable"
      | "disconnected";
    adapter_version: string | null;
    capability_version: string | null;
    cli_version: string | null;
    public_reason: string | null;
  };
  pending_approval: null | {
    approval_ref: string;
    operation_class: NativeHostApprovalRequestV01["operation_class"];
    resource_summary: string;
    public_reason: string;
    public_risk_summary: string;
    command_summary: string | null;
    repository_relative_paths: string[];
    network_resources: string[];
    available_decisions: NativeHostApprovalDecisionKindV01[];
    expires_at: string | null;
    control_revision: number;
    decision_submitted: boolean;
  };
  receipt: null | {
    receipt_ref: string;
    receipt_fingerprint: string;
    outcome: string | null;
  };
  packet_copy_actions: 0;
  handoff_paste_actions: 0;
  result_paste_actions: 0;
  internal_id_entry_actions: 0;
  semantic_authority_granted: false;
}

export interface LiveNativeHostStartResultV01 {
  status: "accepted" | "exact_replay";
  projection: LiveNativeHostRunProjectionV01;
  session_admission: VNextLocalOperatorSessionMutationAdmissionV01 | null;
}

export interface LiveNativeHostRunServiceOptionsV01 extends NativeHostExecutionCompositionOptionsV01 {
  open_database?: (
    config: VNextLocalOperatorPilotConfigV01,
  ) => Database.Database;
  now?: () => string;
  timeout_ms?: number;
  stop_settle_timeout_ms?: number;
  schedule_timeout?: NativeHostTimeoutSchedulerV01;
  test_only_allow_unauthenticated_interactive?: boolean;
  runtime_instance_fingerprint?: string;
  runtime_generation_fingerprint?: string;
  repository_execution_dependencies?: RepositoryExecutionDependenciesV01;
}

function supervisedRuntimeFingerprintsV01(
  environment: NodeJS.ProcessEnv,
): {
  runtime_instance_fingerprint: string;
  runtime_generation_fingerprint: string;
} | null {
  const instanceId = environment.AUGNES_RUNTIME_INSTANCE_ID?.trim();
  const generationId = environment.AUGNES_RUNTIME_GENERATION_ID?.trim();
  const repositoryFingerprint =
    environment.AUGNES_RUNTIME_REPOSITORY_FINGERPRINT?.trim();
  if (!instanceId || !generationId || !repositoryFingerprint) return null;
  return {
    runtime_instance_fingerprint: createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        owner: "verified_companion_runtime_instance",
        instance_id: instanceId,
        repository_fingerprint: repositoryFingerprint,
      }),
    ),
    runtime_generation_fingerprint: createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        owner: "verified_companion_runtime_generation",
        instance_id: instanceId,
        generation_id: generationId,
        repository_fingerprint: repositoryFingerprint,
      }),
    ),
  };
}

export class LiveNativeHostRunServiceV01 {
  private readonly controllers = new Map<string, LiveRunControllerV01>();
  private readonly execution: NativeHostExecutionCompositionV01;
  private readonly openDatabase: NonNullable<
    LiveNativeHostRunServiceOptionsV01["open_database"]
  >;
  private readonly now: () => string;
  private readonly runtimeInstanceFingerprint: string;
  private readonly runtimeGenerationFingerprint: string;
  // Multiple services can share a supervisor. A new service needs a new slot
  // in the trusted inventory, even if the supervisor generation did not change.
  readonly #retirementHostFingerprint: string;
  get retirementHostFingerprint() { return this.#retirementHostFingerprint; }
  private admissions = 0;
  // Present only in an explicitly enrolled single-realm application.
  declare readonly liveWorkV01?: LiveHostDrainV01;

  constructor(private readonly options: LiveNativeHostRunServiceOptionsV01 = {}) {
    const composed = composeNativeHostExecutionV01(options, {
      timeout_ms: DEFAULT_LIVE_TIMEOUT_MS,
      stop_settle_timeout_ms: DEFAULT_STOP_SETTLE_TIMEOUT_MS,
    });
    this.options = composed.options;
    this.execution = composed.execution;
    this.openDatabase = options.open_database ?? openVNextLocalOperatorDatabaseV01;
    this.now = options.now ?? (() => new Date().toISOString());
    const supervised = supervisedRuntimeFingerprintsV01(process.env);
    this.runtimeInstanceFingerprint = options.runtime_instance_fingerprint ??
      supervised?.runtime_instance_fingerprint ??
      createProtocolSha256V01(`live-native-host-runtime:${randomUUID()}`);
    this.runtimeGenerationFingerprint = options.runtime_generation_fingerprint ??
      supervised?.runtime_generation_fingerprint ??
      createProtocolSha256V01(`live-native-host-generation:${randomUUID()}`);
    this.#retirementHostFingerprint = createProtocolSha256V01(canonicalizeProtocolValueV01({
      instance: this.runtimeInstanceFingerprint, generation: this.runtimeGenerationFingerprint,
      service: randomUUID(),
    }));
  }

  /** Synchronous local evidence only. Never construct an adapter or inspect
   * caller credentials. Include pre-admission controllers lacking a run ID. */
  observeInteractiveRetirementV01(runtime: NonNullable<InteractiveOwnerV01["runtime"]>, challenge: string) {
    const evidence = {
      host: this.#retirementHostFingerprint, challenge, admissions: this.admissions,
      target: runtime.fingerprint,
    };
    for (const controller of this.controllers.values()) {
      if (!controller.completionSettled && controller.mayUseRuntime(runtime.fingerprint))
        return { ...evidence, state: "in_use" as const };
    }
    try {
      const policy = this.execution.interactive_runtimes;
      if (policy) return { ...evidence, pin: policy.pin.fingerprint,
        state: policy.recoveryOnly(runtime) ? "withdrawn" as const : "assignable" as const };
      const fixed = this.execution.fixedInteractivePin?.();
      if (fixed) return { ...evidence, pin: fixed.fingerprint,
        state: fixed.fingerprint === runtime.fingerprint ? "assignable" as const : "withdrawn" as const };
    } catch { /* An unverifiable binding cannot prove withdrawal. */ }
    return { ...evidence, state: "unknown" as const };
  }

  readRepositoryControllerObservationV01(
    config: VNextLocalOperatorPilotConfigV01,
    runId: string,
  ): {
    owned: boolean;
    controller_generation: number | null;
    runtime_instance_fingerprint: string | null;
    runtime_generation_fingerprint: string | null;
    mode: NativeHostRunModeV01 | null;
    workspace_id: string | null;
    project_id: string | null;
    attachment_id: string | null;
    attachment_binding_fingerprint: string | null;
    attempt_fingerprint: string | null;
    checkpoint_fingerprint: string | null;
    expected_state_fingerprint: string | null;
    admitted_run_control_revision: number | null;
    admitted_step_control_revision: number | null;
  } {
    const controller = this.controllers.get(projectKeyV01(config));
    const owned = Boolean(
      controller &&
        !controller.completionSettled &&
        controller.runId === runId,
    );
    const request = owned ? controller!.request : null;
    const delegationContext = request?.repository_delegation_context ??
      (owned ? controller!.repositoryDelegationContext : null);
    const resumeContext = request?.repository_resume_context ??
      (owned ? controller!.repositoryResumeContext : null);
    return {
      owned,
      controller_generation: owned ? controller!.controllerGeneration : null,
      runtime_instance_fingerprint: owned
        ? controller!.runtimeInstanceFingerprint
        : null,
      runtime_generation_fingerprint: owned
        ? controller!.runtimeGenerationFingerprint
        : null,
      mode: owned ? controller!.mode : null,
      workspace_id: request?.workspace_id ??
        (owned ? controller!.workspaceId : null),
      project_id: request?.project_id ??
        (owned ? controller!.projectId : null),
      attachment_id: delegationContext?.attachment_id ?? null,
      attachment_binding_fingerprint:
        delegationContext?.attachment_binding_fingerprint ?? null,
      attempt_fingerprint: resumeContext?.attempt_fingerprint ?? null,
      checkpoint_fingerprint: resumeContext?.checkpoint_fingerprint ?? null,
      expected_state_fingerprint:
        resumeContext?.expected_state_fingerprint ?? null,
      admitted_run_control_revision:
        resumeContext?.admitted_run_control_revision ?? null,
      admitted_step_control_revision:
        resumeContext?.admitted_step_control_revision ?? null,
    };
  }

  supportsRepositoryWorkerV01(platform: NodeJS.Platform, architecture = process.arch): boolean {
    try {
      const adapter = this.currentAdapterContract();
      return !adapter.supports_repository_worker || adapter.supports_repository_worker(platform, architecture);
    } catch {
      return false;
    }
  }

  readCapabilityContractV01(): {
    adapter_version: string;
    capability_version: string;
    timeout_ms: number;
    stop_settle_timeout_ms: number;
    execution_profile: NativeHostAdapterV01["execution_profile"];
    provider_egress: NativeHostAdapterV01["provider_egress"];
    provider_resume_binding_version: "native_host_resume_binding.v0.1";
    resumable_after_detach: boolean;
  } {
    const adapter = this.currentAdapterContract();
    return {
      adapter_version: adapter.adapter_version,
      capability_version: adapter.capability_version,
      ...this.execution.timeouts(),
      execution_profile: adapter.execution_profile,
      provider_egress: adapter.provider_egress,
      provider_resume_binding_version:
        adapter.resume_capability?.binding_version ??
        "native_host_resume_binding.v0.1",
      resumable_after_detach:
        adapter.resume_capability?.resumable_after_detach === true,
    };
  }

  readRepositoryResumeRuntimeClaimV01(): {
    runtime_instance_fingerprint: string;
    runtime_generation_fingerprint: string;
    capability: ReturnType<LiveNativeHostRunServiceV01["readCapabilityContractV01"]>;
  } {
    return {
      runtime_instance_fingerprint: this.runtimeInstanceFingerprint,
      runtime_generation_fingerprint: this.runtimeGenerationFingerprint,
      capability: this.readCapabilityContractV01(),
    };
  }

  async preparePolicyTriggeredRunClaimInsideTransactionV01(
    db: Database.Database,
    input: {
      config: VNextLocalOperatorPilotConfigV01;
      automation_context: NativeHostAutomationContextV01;
      packet_id: string;
      packet_fingerprint: string;
      claimed_at: string;
    },
  ) {
    if (this.liveWorkV01) refuseV01("live_host_policy_owner_required", 403);
    return prepareNativeHostRunClaimInsideTransactionV01(
      db,
      {
        ...input,
        mode: "policy_triggered",
        repository_delegation_context: null,
        adapter: this.currentAdapterContract(),
        timeout_ms: this.options.timeout_ms ?? DEFAULT_LIVE_TIMEOUT_MS,
      },
    );
  }

  admitPolicyTriggeredRunClaimInsideTransactionV01(
    db: Database.Database,
    input: {
      config: VNextLocalOperatorPilotConfigV01;
      automation_context: NativeHostAutomationContextV01;
      prepared: Awaited<
        ReturnType<
          LiveNativeHostRunServiceV01["preparePolicyTriggeredRunClaimInsideTransactionV01"]
        >
      >;
    },
  ): void {
    if (this.liveWorkV01) refuseV01("live_host_policy_owner_required", 403);
    admitPreparedNativeHostRunClaimInsideTransactionV01(db, {
      ...input,
      mode: "policy_triggered",
      repository_delegation_context: null,
      adapter: this.currentAdapterContract(),
    });
  }

  async prepareRepositoryDelegationRunClaimInsideTransactionV01(
    db: Database.Database,
    input: {
      config: VNextLocalOperatorPilotConfigV01;
      repository_delegation_context: NativeHostRepositoryDelegationContextV01;
      packet_id: string;
      packet_fingerprint: string;
      claimed_at: string;
    },
  ) {
    return prepareNativeHostRunClaimInsideTransactionV01(db, {
      ...input,
      mode: "repository_attachment",
      automation_context: null,
      adapter: this.currentAdapterContract(),
      timeout_ms: this.options.timeout_ms ?? DEFAULT_LIVE_TIMEOUT_MS,
    });
  }

  admitRepositoryDelegationRunClaimInsideTransactionV01(
    db: Database.Database,
    input: {
      config: VNextLocalOperatorPilotConfigV01;
      repository_delegation_context: NativeHostRepositoryDelegationContextV01;
      prepared: Awaited<
        ReturnType<
          LiveNativeHostRunServiceV01["prepareRepositoryDelegationRunClaimInsideTransactionV01"]
        >
      >;
    },
  ): void {
    admitPreparedNativeHostRunClaimInsideTransactionV01(db, {
      ...input,
      mode: "repository_attachment",
      automation_context: null,
      adapter: this.currentAdapterContract(),
    });
  }

  async startAdmittedRepositoryDelegationV01(input: {
    admission?: LiveAdmissionV01;
    config: VNextLocalOperatorPilotConfigV01;
    repository_delegation_context: NativeHostRepositoryDelegationContextV01;
    claim: PreparedNativeHostRunClaimV01;
    before_adapter_invoke: (request: NativeHostRequestV01) => Promise<void>;
  }): Promise<LiveNativeHostStartResultV01> {
    this.liveWorkV01?.checkHandoff(input.admission);
    const key = projectKeyV01(input.config);
    const active = this.controllers.get(key);
    if (active && !active.completionSettled) {
      if (active.runId !== input.claim.run_id || active.mode !== "repository_attachment") {
        refuseV01("live_host_start_conflict", 409);
      }
      return {
        status: "exact_replay",
        projection: this.read(input.config),
        session_admission: null,
      };
    }
    const existing = this.readLatestManagedRun(input.config);
    if (existing && existing.run_id === input.claim.run_id) {
      if (existing.status !== "queued") {
        return {
          status: "exact_replay",
          projection: projectionFromRunV01(existing),
          session_admission: null,
        };
      }
    } else if (existing && !isTerminalRunnerStatus(existing.status)) {
      refuseV01("live_host_start_conflict", 409);
    }
    return this.launch({
      config: input.config,
      mode: "repository_attachment",
      automation_context: null,
      repository_delegation_context: input.repository_delegation_context,
      resume_binding: null,
      resume_existing: false,
      pre_admitted_run_claim: {
        claim: input.claim,
        session_admission: null,
      },
      before_adapter_invoke: input.before_adapter_invoke,
    });
  }

  async launchAdmittedRepositoryResumeV01(input: {
    admission?: LiveAdmissionV01;
    config: VNextLocalOperatorPilotConfigV01;
    repository_delegation_context: NativeHostRepositoryDelegationContextV01;
    repository_resume_context: NativeHostRepositoryResumeContextV01;
    resume_binding: NativeHostResumeBindingV01;
    claim: NonNullable<
      DirectNativeHostRoundTripDependenciesV01["pre_admitted_repository_resume_claim"]
    >;
    before_adapter_invoke: (request: NativeHostRequestV01) => Promise<void>;
  }): Promise<LiveNativeHostStartResultV01> {
    this.liveWorkV01?.checkHandoff(input.admission);
    const key = projectKeyV01(input.config);
    const active = this.controllers.get(key);
    if (active && !active.completionSettled) {
      if (
        active.runId !== input.claim.run_id ||
        active.mode !== "repository_attachment" ||
        active.workspaceId !== input.config.workspace_id ||
        active.projectId !== input.config.project_id ||
        active.controllerGeneration !== input.claim.resumed_controller_generation ||
        active.runtimeInstanceFingerprint !==
          input.claim.runtime_instance_fingerprint ||
        active.runtimeGenerationFingerprint !==
          input.claim.runtime_generation_fingerprint ||
        canonicalizeProtocolValueV01(active.repositoryResumeContext) !==
          canonicalizeProtocolValueV01(input.repository_resume_context) ||
        canonicalizeProtocolValueV01(active.repositoryDelegationContext) !==
          canonicalizeProtocolValueV01(input.repository_delegation_context)
      ) {
        refuseV01("live_host_repository_resume_controller_conflict", 409);
      }
      return {
        status: "exact_replay",
        projection: this.readExactRepositoryDelegationProjectionV01(
          input.config,
          input.claim.run_id,
        ),
        session_admission: null,
      };
    }
    return this.launch({
      config: input.config,
      mode: "repository_attachment",
      automation_context: null,
      repository_delegation_context: input.repository_delegation_context,
      repository_resume_context: input.repository_resume_context,
      resume_binding: input.resume_binding,
      resume_existing: true,
      controller_generation: input.claim.resumed_controller_generation,
      pre_admitted_repository_resume_claim: input.claim,
      before_adapter_invoke: input.before_adapter_invoke,
    });
  }

  blockAdmittedRepositoryDelegationV01(input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_id: string;
    reason: string;
  }): LiveNativeHostRunProjectionV01 {
    const db = this.openDatabase(input.config);
    try {
      const run = this.requireRunV01(db, input.config, input.run_id);
      if (!isRepositoryAttachmentRunV01(run)) {
        refuseV01("live_host_repository_run_binding_mismatch", 409);
      }
      if (!isTerminalRunnerStatus(run.status) && run.status !== "paused") {
        this.transitionRunV01(db, run, {
          status: "blocked",
          event_type: "run_blocked",
          message:
            "The attachment-backed post-commit launch gate changed before worker invocation.",
          observed_at: this.now(),
          metadata: {
            public_reason: input.reason,
            repository_launch_gate_passed: false,
            worker_invoked: false,
            attachment_remains_consumed: true,
          },
        });
      }
    } finally {
      db.close();
    }
    return this.read(input.config);
  }

  async startAdmittedPolicyTriggeredV01(input: {
    config: VNextLocalOperatorPilotConfigV01;
    automation_context: NativeHostAutomationContextV01;
    claim: PreparedNativeHostRunClaimV01;
    session_admission: VNextLocalOperatorSessionMutationAdmissionV01 | null;
  }): Promise<LiveNativeHostStartResultV01> {
    if (this.liveWorkV01) refuseV01("live_host_policy_owner_required", 403);
    const key = projectKeyV01(input.config);
    const active = this.controllers.get(key);
    if (active && !active.completionSettled) {
      refuseV01("live_host_start_conflict", 409);
    }
    return this.launch({
      config: input.config,
      mode: "policy_triggered",
      automation_context: input.automation_context,
      repository_delegation_context: null,
      resume_binding: null,
      resume_existing: false,
      pre_admitted_run_claim: {
        claim: input.claim,
        session_admission: input.session_admission,
      },
      before_adapter_invoke: undefined,
    });
  }

  async start(input: {
    config: VNextLocalOperatorPilotConfigV01;
    mode: NativeHostRunModeV01;
    automation_context?: NativeHostAutomationContextV01 | null;
    operator_mutation?: {
      credential: VNextLocalOperatorSessionCredentialV01;
      clock?: VNextLocalRuntimeClockV01;
      secret_source?: VNextLocalOperatorSecretSourceV01;
    };
  }): Promise<LiveNativeHostStartResultV01> {
    if (!this.liveWorkV01) return this.startRequest(input);
    const admission = this.liveWorkV01.request();
    try {
      return await this.startRequest(input, admission);
    } finally { admission.finish(); }
  }

  private async startRequest(input: Parameters<LiveNativeHostRunServiceV01["start"]>[0], admission?: LiveAdmissionV01): Promise<LiveNativeHostStartResultV01> {
    let executionAttempt = admission ? undefined : this.execution.begin(input.mode);
    try {
      if (input.mode === "repository_attachment") {
        refuseV01("live_host_repository_start_owner_required", 403);
      }
      if (
        input.mode === "interactive" &&
        !input.operator_mutation &&
        this.options.test_only_allow_unauthenticated_interactive !== true
      ) {
        refuseV01("live_host_operator_authority_required", 401);
      }
      if (admission) {
        admission.check();
        executionAttempt = this.execution.begin(input.mode);
      }
      const key = projectKeyV01(input.config);
      const active = this.controllers.get(key);
      if (active && !active.completionSettled) {
        const activeRun = this.readLatestManagedRun(input.config);
        if (
          !activeRun ||
          activeRun.run_id !== active.runId ||
          activeRun.metadata.adapter_version !== active.adapter.adapter_version ||
          activeRun.metadata.capability_version !== active.adapter.capability_version ||
          !active.matchesStart(input.mode, input.automation_context ?? null)
        ) {
          refuseV01("live_host_start_conflict", 409);
        }
        await this.assertRunStillBindsCurrentProject(input.config, activeRun);
        admission?.check();
        return {
          status: "exact_replay",
          projection: this.read(input.config),
          session_admission: this.admitReplayMutation(
            input.config,
            input.operator_mutation,
            admission,
          ),
        };
      }

      const existing = this.readLatestManagedRun(input.config);
      if (existing && !isTerminalRunnerStatus(existing.status)) {
        this.execution.assertReplayAllowed(executionAttempt);
        if (
          !startMaterialMatchesRunV01(
            existing,
            input.mode,
            input.automation_context ?? null,
            this.currentAdapterContract(),
          )
        ) {
          refuseV01("live_host_start_conflict", 409);
        }
        await this.assertRunStillBindsCurrentProject(input.config, existing);
        admission?.check();
        return {
          status: "exact_replay",
          projection: this.read(input.config),
          session_admission: this.admitReplayMutation(
            input.config,
            input.operator_mutation,
            admission,
          ),
        };
      }
      if (
        existing &&
        isTerminalRunnerStatus(existing.status) &&
        (await this.isExactCurrentStartReplay(
          input.config,
          existing,
          input.mode,
          input.automation_context ?? null,
        ))
      ) {
        this.execution.assertReplayAllowed(executionAttempt);
        admission?.check();
        await this.retryTerminalProposalAdmissionV01(input.config, existing);
        admission?.check();
        const refreshed = this.readLatestManagedRun(input.config) ?? existing;
        return {
          status: "exact_replay",
          projection: projectionFromRunV01(refreshed),
          session_admission: this.admitReplayMutation(
            input.config,
            input.operator_mutation,
            admission,
          ),
        };
      }
      if (existing && isTerminalRunnerStatus(existing.status)) {
        const currentPacket = this.currentPacketIdentity(input.config);
        if (
          !currentPacket ||
          (currentPacket.packet_id === existing.metadata.packet_id &&
            currentPacket.packet_fingerprint ===
              existing.metadata.packet_fingerprint)
        ) {
          refuseV01("live_host_start_conflict", 409);
        }
      }

      return this.launch({
        ...input,
        admission,
        repository_delegation_context: null,
        resume_binding: null,
        resume_existing: false,
        before_adapter_invoke: undefined,
        execution_attempt: executionAttempt,
      }).catch(error => { executionAttempt?.finish(false); throw error; });
    } catch (error) { executionAttempt?.finish(false); throw error; }
  }

  read(config: VNextLocalOperatorPilotConfigV01): LiveNativeHostRunProjectionV01 {
    return this.readLatestProjectionOnlyV01(config);
  }

  // Only inspect the supplied snapshot and this instance's controller.
  // An observer cannot conclude that a different owner has stopped.
  readProjectionOnlyV01(
    config: VNextLocalOperatorPilotConfigV01,
    run: AutonomyRunSummary,
  ): LiveNativeHostRunProjectionV01 {
    const projection = projectionFromRunV01(run);
    const controller = this.controllers.get(projectKeyV01(config));
    const controllerOwnsRun = Boolean(
      controller &&
        !controller.completionSettled &&
        controller.ownsRun(run) && controller.mode === projection.mode,
    );
    if (projection.mode === "interactive" && !isTerminalRunnerStatus(run.status) &&
        (!controllerOwnsRun || run.status === "paused")) {
      if (run.status === "paused") return { ...projection, pending_approval: null };
      return {
        ...projection,
        status: "paused",
        reconciliation_required: true,
        pending_approval: null,
        public_reason: "live_host_owner_unconfirmed",
        capability: { ...projection.capability, status: "disconnected", public_reason: "live_host_owner_unconfirmed" },
      };
    }
    if (!controllerOwnsRun && !isTerminalRunnerStatus(run.status) && run.status !== "paused") {
      return {
        ...projection,
        status: "paused",
        reconciliation_required: true,
        public_reason: "live_host_controller_disconnected",
        capability: {
          ...projection.capability,
          status: "disconnected",
          public_reason: "live_host_controller_disconnected",
        },
      };
    }
    return projection;
  }

  /** Observe the latest durable run without reconciling it. */
  readLatestProjectionOnlyV01(
    config: VNextLocalOperatorPilotConfigV01,
  ): LiveNativeHostRunProjectionV01 {
    const run = this.readLatestManagedRun(config);
    return run ? this.readProjectionOnlyV01(config, run) : idleProjectionV01();
  }

  /**
   * Read one exact attachment-backed run without revalidating current packet,
   * root, worktree, baseline, or Browser selection. A queued claim is still a
   * truthful queued replay before launch; any other nonterminal run without
   * its exact controller is projected as paused/disconnected without a write.
   */
  readExactRepositoryDelegationProjectionV01(
    config: VNextLocalOperatorPilotConfigV01,
    runRef: string,
  ): LiveNativeHostRunProjectionV01 {
    const db = this.openDatabase(config);
    try {
      const run = this.requireRunV01(db, config, runRef);
      if (!isRepositoryAttachmentRunV01(run)) {
        refuseV01("live_host_repository_run_binding_mismatch", 409);
      }
      if (run.status === "queued") return projectionFromRunV01(run);
      return this.readProjectionOnlyV01(config, run);
    } finally {
      db.close();
    }
  }

  private async retryTerminalProposalAdmissionV01(
    config: VNextLocalOperatorPilotConfigV01,
    run: AutonomyRunSummary,
  ): Promise<void> {
    if (run.metadata.run_assessment_proposal_status === "available") return;
    if (
      run.metadata.run_assessment_proposal_status === "failed" &&
      run.metadata.run_assessment_proposal_retry_required !== true
    ) {
      return;
    }
    const receiptId = stringMetadataV01(run.metadata.run_receipt_id);
    if (!receiptId) return;
    const db = this.openDatabase(config);
    try {
      const { settleRunAssessmentProposalV01 } = await import(
        "@/lib/vnext/runtime/run-assessment-proposal-admission"
      );
      const { readProjectRunResultSourceBindingV01 } = await import(
        "@/lib/vnext/runtime/project-run-result-read-model"
      );
      const binding = readProjectRunResultSourceBindingV01(db, {
        workspace_id: config.workspace_id,
        project_id: config.project_id,
        receipt_id: receiptId,
      });
      settleRunAssessmentProposalV01(db, {
        workspace_id: config.workspace_id,
        project_id: config.project_id,
        receipt: binding.receipt,
      });
    } catch {
      // Host terminal replay remains truthful even when proposal retry fails.
    } finally {
      db.close();
    }
  }

  async decide(input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_ref: string;
    approval_ref: string;
    control_revision: number;
    decision: "approve_once" | "decline";
    credential: VNextLocalOperatorSessionCredentialV01;
    clock?: VNextLocalRuntimeClockV01;
    secret_source?: VNextLocalOperatorSecretSourceV01;
  }): Promise<{
    projection: LiveNativeHostRunProjectionV01;
    session_admission: VNextLocalOperatorSessionMutationAdmissionV01;
  }> {
    const db = this.openDatabase(input.config);
    let admission: VNextLocalOperatorSessionMutationAdmissionV01;
    let recipient: LiveRunControllerV01 | undefined;
    try {
      authenticateVNextLocalOperatorSessionV01(db, {
        config: input.config,
        credential: input.credential,
        clock: input.clock,
      });
      const prevalidatedRun = this.requireRunV01(
        db,
        input.config,
        input.run_ref,
      );
      const scopeAdmission = await this.revalidateRunScopeV01(
        db,
        input.config,
        prevalidatedRun,
      );
      db.exec("BEGIN IMMEDIATE");
      admission = admitVNextLocalOperatorMutationInsideTransactionV01(db, {
        config: input.config,
        credential: input.credential,
        clock: input.clock,
        secret_source: input.secret_source,
      });
      const run = this.requireRunV01(db, input.config, input.run_ref);
      this.assertPrevalidatedScopeCurrentInsideTransactionV01(
        db,
        input.config,
        run,
        scopeAdmission,
      );
      const controller = this.controllers.get(projectKeyV01(input.config));
      // Only a newly persisted decision may be dispatched to the owner.
      const replay = approvalDecisionsFromMetadataV01(run.metadata.approval_decisions)
        .some(decision => decision.approval_id === input.approval_ref);
      if (!replay && controller?.ownsRun(run)) recipient = controller;
      if (!recipient && !replay) {
        refuseV01("live_host_approval_owner_unavailable", 409);
      }
      persistApprovalDecisionInsideTransactionV01(db, input.config, run, {
        approval_ref: input.approval_ref,
        expected_revision: input.control_revision,
        decision: input.decision,
        decision_source: "explicit_local_operator",
        decided_at: this.now(),
      });
      db.exec("COMMIT");
    } catch (error) {
      if (db.inTransaction) db.exec("ROLLBACK");
      throw error;
    } finally {
      db.close();
    }
    recipient?.resolveApproval(input.approval_ref, input.decision, admission);
    return { projection: this.read(input.config), session_admission: admission };
  }

  async cancel(input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_ref: string;
    control_revision: number;
    credential: VNextLocalOperatorSessionCredentialV01;
    clock?: VNextLocalRuntimeClockV01;
    secret_source?: VNextLocalOperatorSecretSourceV01;
  }): Promise<{
    projection: LiveNativeHostRunProjectionV01;
    session_admission: VNextLocalOperatorSessionMutationAdmissionV01;
  }> {
    const controller = this.controllers.get(projectKeyV01(input.config));
    const db = this.openDatabase(input.config);
    let admission: VNextLocalOperatorSessionMutationAdmissionV01;
    let repeated = false;
    try {
      authenticateVNextLocalOperatorSessionV01(db, {
        config: input.config,
        credential: input.credential,
        clock: input.clock,
      });
      const prevalidatedRun = this.requireRunV01(
        db,
        input.config,
        input.run_ref,
      );
      const scopeAdmission = await this.revalidateRunScopeV01(
        db,
        input.config,
        prevalidatedRun,
      );
      db.exec("BEGIN IMMEDIATE");
      admission = admitVNextLocalOperatorMutationInsideTransactionV01(db, {
        config: input.config,
        credential: input.credential,
        clock: input.clock,
        secret_source: input.secret_source,
      });
      const run = this.requireRunV01(db, input.config, input.run_ref);
      this.assertPrevalidatedScopeCurrentInsideTransactionV01(
        db,
        input.config,
        run,
        scopeAdmission,
      );
      if (isTerminalRunnerStatus(run.status)) {
        repeated = true;
      } else if (run.status === "cancelling") {
        if (
          numberMetadataV01(run.metadata.cancellation_request_revision) !==
          input.control_revision
        ) {
          refuseV01("live_host_control_revision_conflict", 409);
        }
        repeated = true;
      } else if (run.status === "paused") {
        // A disconnected run has no confirmed host observation channel. It
        // must be resumed/reconciled before an interrupt can be claimed.
        refuseV01("live_host_cancel_owner_unavailable", 409);
      } else {
        if (!controller?.ownsRun(run)) {
          refuseV01("live_host_cancel_owner_unavailable", 409);
        }
        const revision = numberMetadataV01(run.metadata.control_revision);
        if (revision !== input.control_revision) {
          refuseV01("live_host_control_revision_conflict", 409);
        }
        this.transitionRunV01(db, run, {
          status: "cancelling",
          event_type: "run_cancelling",
          message: "Cancellation was requested for the exact active native-host turn.",
          observed_at: this.now(),
          metadata: {
            cancellation_requested: true,
            cancellation_request_revision: input.control_revision,
          },
        });
      }
      db.exec("COMMIT");
    } catch (error) {
      if (db.inTransaction) db.exec("ROLLBACK");
      throw error;
    } finally {
      db.close();
    }
    if (!repeated) {
      controller!.cancel();
    }
    return { projection: this.read(input.config), session_admission: admission };
  }

  async cancelRepositoryDelegationV01(input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_ref: string;
    attachment_id: string;
    expected_attachment_binding_fingerprint: string;
    control_revision: number;
  }): Promise<{
    outcome:
      | "cancel_requested"
      | "cancelled"
      | "exact_replay"
      | "reconciliation_required";
    projection: LiveNativeHostRunProjectionV01;
    session_admission: null;
  }> {
    const controller = this.controllers.get(projectKeyV01(input.config));
    const db = this.openDatabase(input.config);
    let outcome:
      | "cancel_requested"
      | "cancelled"
      | "exact_replay"
      | "reconciliation_required" = "exact_replay";
    let interrupt = false;
    try {
      db.exec("BEGIN IMMEDIATE");
      const run = this.requireRunV01(db, input.config, input.run_ref);
      assertRepositoryCancellationBindingV01(db, input, run);
      const resumeAttemptFingerprint = stringMetadataV01(
        run.metadata.repository_resume_attempt_fingerprint,
      );
      const resumeAttempt = resumeAttemptFingerprint
        ? readRepositoryManagedResumeAttemptV01(db, resumeAttemptFingerprint)
        : null;
      const resumeCancellation = resumeAttemptFingerprint
        ? readRepositoryManagedResumeCancellationV01(db, resumeAttemptFingerprint)
        : null;
      const resumeRuntimeClaim = resumeAttemptFingerprint
        ? readRepositoryManagedResumeRuntimeClaimV01(db, resumeAttemptFingerprint)
        : null;
      const controllerRelation = resumeAttempt
        ? classifyRepositoryResumeCancellationControllerV01(
            controller,
            input,
            run,
            resumeAttempt,
            resumeRuntimeClaim,
            resumeCancellation,
          )
        : controllerOwnsRepositoryCancellationV01(controller, input, run)
          ? "exact"
          : controller && !controller.completionSettled
            ? "mismatch"
            : "none";
      const activeController = controllerRelation === "exact";
      if (isTerminalRunnerStatus(run.status)) {
        outcome = "exact_replay";
      } else if (resumeAttempt && controllerRelation === "mismatch") {
        outcome = "reconciliation_required";
      } else if (resumeAttempt && resumeCancellation) {
        if (
          activeController &&
          resumeCancellation.controller_generation ===
            resumeAttempt.resumed_controller_generation &&
          markRepositoryManagedResumeCancellationSignalInsideTransactionV01(
            db,
            resumeAttempt.attempt_fingerprint,
            this.now(),
          )
        ) {
          if (run.status === "paused") {
            const observedAt = this.now();
            updateAutonomyRunLedgerFields(run.run_id, {
              status: "cancelling",
              stop_reason: "cancellation_requested_provider_stop_unconfirmed",
              updated_at: observedAt,
              metadata: {
                ...run.metadata,
                cancellation_requested: true,
                provider_stop_confirmed: false,
                resume_reacquisition_forbidden: true,
                reconciliation_required: true,
                public_reason: "cancellation_recorded_provider_stop_unconfirmed",
              },
            }, { db });
          }
          interrupt = true;
          outcome = "cancel_requested";
        } else {
          outcome = "exact_replay";
        }
      } else if (run.status === "cancelling") {
        outcome = "exact_replay";
      } else if (run.status === "queued") {
        if (numberMetadataV01(run.metadata.control_revision) !== input.control_revision) {
          refuseV01("live_host_control_revision_conflict", 409);
        }
        const step = run.steps[0];
        if (!step || step.status !== "planned") {
          refuseV01("live_host_repository_queued_claim_invalid", 409);
        }
        const observedAt = this.now();
        updateAutonomyRunStepLedgerFields(step.step_id, {
          status: "cancelled",
          finished_at: observedAt,
          updated_at: observedAt,
          error_message: null,
        }, { db });
        updateAutonomyRunLedgerFields(run.run_id, {
          status: "cancelled",
          finished_at: observedAt,
          updated_at: observedAt,
          stop_reason: "cancelled_before_worker_start",
          metadata: {
            ...run.metadata,
            control_revision: input.control_revision + 1,
            cancellation_requested: true,
            worker_invoked: false,
            semantic_approval_created: false,
          },
        }, { db });
        appendAutonomyRunLedgerEvent(buildAutonomyRunEventRecord({
          run_id: run.run_id,
          event_type: "run_cancelled",
          status: "cancelled",
          message: "The exact queued repository run was cancelled before worker invocation.",
          payload: { worker_invoked: false, semantic_approval_created: false },
          created_at: observedAt,
        }), { db });
        outcome = "cancelled";
      } else if (
        run.status === "starting" &&
        resumeAttempt &&
        resumeAttempt.run_id === run.run_id &&
        resumeAttempt.attempt_state === "admitted_not_invoked"
      ) {
        if (numberMetadataV01(run.metadata.control_revision) !== input.control_revision) {
          refuseV01("live_host_control_revision_conflict", 409);
        }
        const checkpoint = readRepositoryRunResumeCheckpointV01(
          db,
          resumeAttempt.checkpoint_fingerprint,
        );
        const step = checkpoint
          ? run.steps.find(
              (candidate) => candidate.step_id === checkpoint.step_id,
            )
          : null;
        if (
          !step || step.status !== "running" ||
          step.output.repository_resume_attempt_fingerprint !== resumeAttempt.attempt_fingerprint ||
          step.output.control_revision !== resumeAttempt.admitted_step_control_revision ||
          input.control_revision !== resumeAttempt.admitted_run_control_revision ||
          run.metadata.provider_resume_invocation_started !== false ||
          !resumeRuntimeClaim || resumeRuntimeClaim.claim_lifecycle !== "claimed" ||
          resumeRuntimeClaim.claim_revision !== run.metadata.repository_resume_runtime_claim_revision ||
          resumeRuntimeClaim.runtime_instance_fingerprint !== run.metadata.runtime_instance_fingerprint ||
          resumeRuntimeClaim.runtime_generation_fingerprint !== run.metadata.runtime_generation_fingerprint ||
          resumeAttempt.resumed_controller_generation !== run.metadata.controller_generation ||
          resumeAttempt.provider_invocation_started_at !== null
        ) {
          refuseV01("live_host_repository_resume_cancel_claim_invalid", 409);
        }
        const observedAt = this.now();
        if (!resumeClockOrderedV01(resumeAttempt, resumeRuntimeClaim, observedAt)) {
          reconcileManagedResumeInsideTransactionV01(db, resumeAttempt, resumeRuntimeClaim, observedAt);
          outcome = "reconciliation_required";
        } else {
          if (!transitionRepositoryManagedResumeRuntimeClaimInsideTransactionV01(db, {
            attempt_fingerprint: resumeAttempt.attempt_fingerprint,
            claim_revision: resumeRuntimeClaim.claim_revision,
            runtime_instance_fingerprint: resumeRuntimeClaim.runtime_instance_fingerprint,
            runtime_generation_fingerprint: resumeRuntimeClaim.runtime_generation_fingerprint,
            from: "claimed",
            to: "released",
            updated_at: observedAt,
          }) || !transitionRepositoryManagedResumeAttemptInsideTransactionV01(db, {
            attempt_fingerprint: resumeAttempt.attempt_fingerprint,
            from: ["admitted_not_invoked"],
            to: "settled",
            updated_at: observedAt,
            settled_at: observedAt,
            final_outcome: "cancelled",
          })) {
            refuseV01("live_host_repository_resume_cancel_claim_drift", 409);
          }
          updateAutonomyRunStepLedgerFields(step.step_id, {
            status: "cancelled",
            finished_at: observedAt,
            updated_at: observedAt,
            error_message: null,
          }, { db });
          updateAutonomyRunLedgerFields(run.run_id, {
            status: "cancelled",
            finished_at: observedAt,
            updated_at: observedAt,
            stop_reason: "cancelled_before_provider_resume",
            metadata: {
              ...run.metadata,
              control_revision: input.control_revision + 1,
              cancellation_requested: true,
              worker_invoked: false,
              provider_resume_invocation_started: false,
              semantic_approval_created: false,
            },
          }, { db });
          appendAutonomyRunLedgerEvent(buildAutonomyRunEventRecord({
            run_id: run.run_id,
            step_id: step.step_id,
            event_type: "run_cancelled",
            status: "cancelled",
            message:
              "The exact resumed run was cancelled before provider resume invocation.",
            payload: {
              worker_invoked: false,
              provider_resume_invoked: false,
              semantic_approval_created: false,
            },
            created_at: observedAt,
          }), { db });
          interrupt = activeController;
          outcome = "cancelled";
        }
      } else if (
        resumeAttempt &&
        (run.status === "paused" ||
          resumeAttempt.attempt_state === "provider_resume_invocation_started" ||
          resumeAttempt.attempt_state === "controller_owned" ||
          resumeAttempt.attempt_state === "reconciliation_required") &&
        !activeController
      ) {
        if (numberMetadataV01(run.metadata.control_revision) !== input.control_revision) {
          refuseV01("live_host_control_revision_conflict", 409);
        }
        if (controller && !controller.completionSettled) {
          refuseV01("live_host_repository_cancel_controller_mismatch", 409);
        }
        const observedAt = this.now();
        const cancellationRevision = input.control_revision + 1;
        insertRepositoryManagedResumeCancellationInsideTransactionV01(db, {
          cancellation_version: REPOSITORY_MANAGED_RESUME_CANCELLATION_VERSION_V01,
          attempt_fingerprint: resumeAttempt.attempt_fingerprint,
          workspace_id: input.config.workspace_id,
          project_id: input.config.project_id,
          run_id: run.run_id,
          attachment_id: input.attachment_id,
          controller_generation: resumeAttempt.resumed_controller_generation,
          cancellation_requested_at: observedAt,
          cancellation_control_revision: cancellationRevision,
          provider_stop_confirmed: 0,
          resume_reacquisition_forbidden: 1,
          cancellation_signal_sent: 0,
          updated_at: observedAt,
        });
        // An outstanding cancellation must still forbid reacquisition when
        // the local clock regresses. Keep its actual request time separately.
        const orderedClock = resumeClockOrderedV01(resumeAttempt, resumeRuntimeClaim, observedAt);
        if (resumeAttempt.attempt_state !== "reconciliation_required") {
          transitionRepositoryManagedResumeAttemptInsideTransactionV01(db, {
            attempt_fingerprint: resumeAttempt.attempt_fingerprint,
            from: [resumeAttempt.attempt_state],
            to: "reconciliation_required",
            updated_at: orderedClock ? observedAt : resumeAttempt.updated_at,
          });
        }
        const runtimeClaim = resumeRuntimeClaim;
        if (runtimeClaim?.claim_lifecycle === "claimed") {
          transitionRepositoryManagedResumeRuntimeClaimInsideTransactionV01(db, {
            attempt_fingerprint: resumeAttempt.attempt_fingerprint,
            claim_revision: runtimeClaim.claim_revision,
            runtime_instance_fingerprint: runtimeClaim.runtime_instance_fingerprint,
            runtime_generation_fingerprint: runtimeClaim.runtime_generation_fingerprint,
            from: "claimed",
            to: "cancelled",
            updated_at: orderedClock ? observedAt : runtimeClaim.updated_at,
          });
        }
        updateAutonomyRunLedgerFields(run.run_id, {
          status: "paused",
          updated_at: orderedClock ? observedAt : run.updated_at,
          stop_reason: "cancellation_requested_provider_stop_unconfirmed",
          metadata: {
            ...run.metadata,
            control_revision: cancellationRevision,
            cancellation_requested: true,
            cancellation_requested_at: observedAt,
            cancellation_request_revision: cancellationRevision,
            provider_stop_confirmed: false,
            resume_reacquisition_forbidden: true,
            reconciliation_required: true,
            public_reason: "cancellation_recorded_provider_stop_unconfirmed",
          },
        }, { db });
        appendAutonomyRunLedgerEvent(buildAutonomyRunEventRecord({
          run_id: run.run_id,
          step_id: stringMetadataV01(run.metadata.repository_resume_step_id) ?? undefined,
          event_type: "run_cancelling",
          status: "paused",
          message:
            "Cancellation is recorded for the exact resumed generation; provider stop is not yet confirmed.",
          payload: {
            controller_generation: resumeAttempt.resumed_controller_generation,
            provider_stop_confirmed: false,
            resume_reacquisition_forbidden: true,
          },
          created_at: observedAt,
        }), { db });
        outcome = "reconciliation_required";
      } else if (run.status === "paused") {
        outcome = "reconciliation_required";
      } else {
        if (controller && !controller.completionSettled && !activeController) {
          refuseV01("live_host_repository_cancel_controller_mismatch", 409);
        }
        if (!activeController) {
          outcome = "reconciliation_required";
        } else {
          if (numberMetadataV01(run.metadata.control_revision) !== input.control_revision) {
            refuseV01("live_host_control_revision_conflict", 409);
          }
          this.transitionRunV01(db, run, {
            status: "cancelling",
            event_type: "run_cancelling",
            message: "Cancellation was requested for the exact attachment-backed run.",
            observed_at: this.now(),
            metadata: {
              cancellation_requested: true,
              cancellation_request_revision: input.control_revision,
            },
          });
          interrupt = true;
          outcome = "cancel_requested";
        }
      }
      db.exec("COMMIT");
    } catch (error) {
      if (db.inTransaction) db.exec("ROLLBACK");
      throw error;
    } finally {
      db.close();
    }
    if (interrupt) controller!.cancel();
    const projection = this.readExactRepositoryDelegationProjectionV01(
      input.config,
      input.run_ref,
    );
    return { outcome, projection, session_admission: null };
  }

  async resume(input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_ref: string;
    control_revision: number;
    credential: VNextLocalOperatorSessionCredentialV01;
    clock?: VNextLocalRuntimeClockV01;
    secret_source?: VNextLocalOperatorSecretSourceV01;
  }): Promise<LiveNativeHostStartResultV01> {
    return this.liveWorkV01
      ? this.liveWorkV01.admit(ticket => this.resumeRequest(input, ticket))
      : this.resumeRequest(input);
  }

  private async resumeRequest(input: Parameters<LiveNativeHostRunServiceV01["resume"]>[0], admission?: LiveAdmissionV01): Promise<LiveNativeHostStartResultV01> {
    this.execution.assertResumeAllowed();
    const db = this.openDatabase(input.config);
    let run: AutonomyRunRecord;
    let binding: NativeHostResumeBindingV01;
    let mode: NativeHostRunModeV01;
    try {
      authenticateVNextLocalOperatorSessionV01(db, {
        config: input.config,
        credential: input.credential,
        clock: input.clock,
      });
      run = this.requireRunV01(db, input.config, input.run_ref);
      await this.revalidateRunScopeV01(db, input.config, run);
      admission?.check();
      if (run.metadata.invocation_origin !== "interactive" && run.status !== "paused")
        refuseV01("live_host_resume_state_invalid", 409);
      if (numberMetadataV01(run.metadata.control_revision) !== input.control_revision) {
        refuseV01("live_host_control_revision_conflict", 409);
      }
      if (run.metadata.invocation_origin === "interactive" &&
          !interactiveRecoveryBasisV01(run, input.config.database_path)) {
        refuseV01("live_host_owner_unconfirmed", 409);
      }
      binding = resumeBindingFromRunV01(run);
      mode = run.metadata.invocation_origin === "policy_triggered"
        ? "policy_triggered"
        : run.metadata.invocation_origin === "repository_attachment"
          ? "repository_attachment"
        : "interactive";
      if (mode === "repository_attachment") {
        refuseV01("live_host_repository_resume_not_supported", 409);
      }
    } finally {
      db.close();
    }
    const active = this.controllers.get(projectKeyV01(input.config));
    if (active && !active.completionSettled) {
      if (active.runId !== run.run_id || active.mode !== mode)
        refuseV01("live_host_start_conflict", 409);
      return {
        status: "exact_replay",
        projection: this.read(input.config),
        session_admission: this.admitReplayMutation(input.config, {
          credential: input.credential,
          clock: input.clock,
          secret_source: input.secret_source,
        }, admission),
      };
    }
    return this.launch({
      config: input.config,
      admission,
      mode,
      automation_context:
        mode === "policy_triggered" ? automationContextFromRunV01(run) : null,
      repository_delegation_context: null,
      operator_mutation: {
        credential: input.credential,
        clock: input.clock,
        secret_source: input.secret_source,
      },
      resume_binding: binding,
      resume_existing: true,
      recovery_runtime: mode === "interactive" ? recordedInteractiveRuntimeV01(run) : undefined,
      interactive_recovery_snapshot: mode === "interactive" ? interactiveRecoverySnapshotV01(run) : undefined,
      controller_generation:
        numberMetadataV01(run.metadata.controller_generation) + 1,
      before_adapter_invoke: undefined,
    });
  }

  async shutdown(): Promise<void> {
    const controllers = [...this.controllers.values()].filter(
      (controller) => !controller.completionSettled,
    );
    controllers.forEach((controller) => controller.cancel());
    await Promise.allSettled(controllers.map((controller) => controller.completion));
    await this.execution.release();
  }

  private async launch(input: {
    admission?: LiveAdmissionV01;
    config: VNextLocalOperatorPilotConfigV01;
    mode: NativeHostRunModeV01;
    automation_context?: NativeHostAutomationContextV01 | null;
    repository_delegation_context: NativeHostRepositoryDelegationContextV01 | null;
    repository_resume_context?: NativeHostRepositoryResumeContextV01 | null;
    operator_mutation?: {
      credential: VNextLocalOperatorSessionCredentialV01;
      clock?: VNextLocalRuntimeClockV01;
      secret_source?: VNextLocalOperatorSecretSourceV01;
    };
    resume_binding: NativeHostResumeBindingV01 | null;
    resume_existing: boolean;
    interactive_recovery_snapshot?: string;
    recovery_runtime?: InteractiveOwnerV01["runtime"];
    controller_generation?: number;
    pre_admitted_run_claim?: {
      claim: PreparedNativeHostRunClaimV01;
      session_admission: VNextLocalOperatorSessionMutationAdmissionV01 | null;
    };
    pre_admitted_repository_resume_claim?: NonNullable<
      DirectNativeHostRoundTripDependenciesV01["pre_admitted_repository_resume_claim"]
    >;
    before_adapter_invoke: ((request: NativeHostRequestV01) => Promise<void>) | undefined;
    execution_attempt?: NativeHostExecutionAttemptV01;
  }): Promise<LiveNativeHostStartResultV01> {
    const key = projectKeyV01(input.config);
    input.admission?.check();
    const pending = this.controllers.get(key);
    if (pending && !pending.completionSettled) refuseV01("live_host_start_conflict", 409);
    const ordinary = this.execution.createAdapter(input.execution_attempt);
    const policy = input.mode === "interactive" ? this.execution.interactive_runtimes : undefined;
    let delegate = ordinary;
    let selectedPacket: { packet_id: string; packet_fingerprint: string } | undefined;
    let confirmAssignment: (() => void) | undefined;
    if (policy) {
      if (input.resume_existing) {
        // Only authenticated, verified ledger state can name a recovery build.
        if (!input.recovery_runtime) refuseV01("live_host_runtime_recovery_incompatible", 409);
        delegate = policy.bind({ kind: "resume", runtime: input.recovery_runtime }, ordinary).adapter;
      } else {
        const packet = this.currentPacketIdentity(input.config);
        if (!packet) refuseV01("live_host_runtime_packet_unavailable", 409);
        selectedPacket = packet;
        const task = Object.freeze({ workspace_id: input.config.workspace_id, project_id: input.config.project_id, ...packet });
        const choice = policy.bind({ kind: "start", task }, ordinary);
        delegate = choice.adapter;
        confirmAssignment = choice.confirm_assignment;
      }
      if (!delegate.interactive_runtime ||
          delegate.adapter_version !== ordinary.adapter_version ||
          delegate.capability_version !== ordinary.capability_version ||
          delegate.execution_profile !== ordinary.execution_profile ||
          delegate.provider_egress !== ordinary.provider_egress ||
          delegate.required_local_delivery_check !== ordinary.required_local_delivery_check ||
          delegate.resume_capability?.binding_version !== ordinary.resume_capability?.binding_version ||
          delegate.resume_capability?.resumable_after_detach !== true ||
          ordinary.resume_capability?.resumable_after_detach !== true) {
        refuseV01("live_host_runtime_contract_mismatch", 409);
      }
    }
    const owner = input.mode === "interactive" && !this.options.scoped_task
      ? createInteractiveOwnerV01(input.config.database_path, {
          controller_generation: input.controller_generation ?? 1,
          runtime_instance_fingerprint: this.runtimeInstanceFingerprint,
          runtime_generation_fingerprint: this.runtimeGenerationFingerprint,
        }, delegate.interactive_runtime)
      : undefined;
    const db = this.openDatabase(input.config);
    const controller = new LiveRunControllerV01({
      owner,
      recovered_from_revision: owner ? input.resume_binding?.control_revision : undefined,
      config: input.config,
      mode: input.mode,
      db,
      now: this.now,
      delegate,
      controller_generation: input.controller_generation ?? 1,
      runtime_instance_fingerprint: this.runtimeInstanceFingerprint,
      runtime_generation_fingerprint: this.runtimeGenerationFingerprint,
      repository_delegation_context: input.repository_delegation_context,
      repository_resume_context: input.repository_resume_context ?? null,
      read_capability: () => this.readCapabilityContractV01(),
      repository_execution_dependencies:
        this.options.repository_execution_dependencies,
      claimed_run_id:
        input.pre_admitted_repository_resume_claim?.run_id ??
        input.pre_admitted_run_claim?.claim.run_id ??
        null,
    });
    const finish = this.liveWorkV01?.trackController();
    let uncertain = false;
    this.admissions++;
    this.controllers.set(key, controller);
    controller.completion = runDirectNativeHostRoundTripV01(
      db,
      {
        config: input.config,
        mode: input.mode,
        automation_context: input.automation_context ?? null,
        repository_delegation_context: input.repository_delegation_context,
        repository_resume_context: input.repository_resume_context ?? null,
        operator_mutation: input.operator_mutation,
      },
      {
        adapter: controller.adapter,
        ...this.execution.roundTripDependencies(input.execution_attempt),
        now: this.now,
        timeout_ms: input.execution_attempt?.timeout_ms ?? this.options.timeout_ms ?? DEFAULT_LIVE_TIMEOUT_MS,
        stop_settle_timeout_ms: input.execution_attempt?.stop_settle_timeout_ms ??
          this.options.stop_settle_timeout_ms ?? DEFAULT_STOP_SETTLE_TIMEOUT_MS,
        schedule_timeout: input.execution_attempt ? input.execution_attempt.schedule(this.options.schedule_timeout ?? scheduleNativeHostTimeoutV01) : this.options.schedule_timeout,
        cancellation_signal: controller.abortController.signal,
        lifecycle_sink: controller,
        lifecycle_mode: "managed_live",
        resume_binding: input.resume_binding,
        resume_existing_run: input.resume_existing,
        interactive_owner: owner,
        interactive_start_packet: selectedPacket,
        confirm_interactive_assignment: confirmAssignment,
        confirm_live_admission: input.admission?.check,
        on_unconfirmed_stop: () => { uncertain = true; },
        interactive_recovery_snapshot: input.interactive_recovery_snapshot,
        live_host_egress_authorized:
          input.mode === "interactive" || input.mode === "repository_attachment",
        pre_admitted_run_claim: input.pre_admitted_run_claim,
        pre_admitted_repository_resume_claim:
          input.pre_admitted_repository_resume_claim,
        repository_resume_context: input.repository_resume_context ?? null,
        before_adapter_invoke: input.execution_attempt ? async request => {
          await input.before_adapter_invoke?.(request);
          await input.execution_attempt!.before_invoke(request);
        } : input.before_adapter_invoke,
        on_adapter_invocation_started: input.pre_admitted_repository_resume_claim
          ? () => {
              const result = transitionResumeAttemptV01(db, {
                attempt_fingerprint:
                  input.pre_admitted_repository_resume_claim!.attempt_fingerprint,
                from: ["provider_resume_invocation_started"],
                to: "controller_owned",
                observed_at: this.now(),
              });
              if (result === "clock_regressed") controller.cancel();
            }
          : undefined,
        on_invocation_admitted: ({ request, session_admission }) =>
          controller.admit(request, session_admission),
      },
    )
      .then((result) => {
        input.execution_attempt?.finish(result.host_result?.outcome === "completed" && !controller.abortController.signal.aborted);
        controller.complete(result.run_id);
        if (input.pre_admitted_repository_resume_claim) {
          transitionResumeAttemptV01(db, {
            attempt_fingerprint:
              input.pre_admitted_repository_resume_claim.attempt_fingerprint,
            from: [
              "controller_owned",
              "provider_resume_invocation_started",
              "reconciliation_required",
            ],
            to: "settled",
            observed_at: this.now(),
            final_outcome: resumeAttemptOutcomeV01(result.host_result?.outcome),
          });
        }
      })
      .catch((error: unknown) => {
        input.execution_attempt?.finish(false);
        controller.fail(error);
        if (input.pre_admitted_repository_resume_claim) {
          try {
            transitionResumeAttemptV01(db, {
              attempt_fingerprint:
                input.pre_admitted_repository_resume_claim.attempt_fingerprint,
              from: [
                "admitted_not_invoked",
                "provider_resume_invocation_started",
                "controller_owned",
              ],
              to: "reconciliation_required",
              observed_at: this.now(),
            });
          } catch {
            // Durable run reconciliation remains fail-closed when attempt
            // settlement itself cannot be recorded.
          }
        }
      })
      .finally(() => {
        controller.completionSettled = true;
        try {
          controller.releaseInvocationMaterial();
          db.close();
        } catch (error) {
          uncertain = true;
          throw error;
        } finally {
          finish?.(uncertain);
          if (this.controllers.get(key) === controller) {
            this.controllers.delete(key);
          }
        }
      });

    let sessionAdmission: VNextLocalOperatorSessionMutationAdmissionV01 | null;
    try {
      await Promise.race([
        Promise.all([controller.admitted.promise, controller.owned.promise]),
        controller.failedBeforeOwnership.promise.then((error) => Promise.reject(error)),
      ]);
      sessionAdmission = controller.sessionAdmission;
    } catch (error) {
      if (this.controllers.get(key) === controller) this.controllers.delete(key);
      throw error;
    }
    return {
      status: "accepted",
      projection: this.read(input.config),
      session_admission: sessionAdmission,
    };
  }

  private readLatestManagedRun(
    config: VNextLocalOperatorPilotConfigV01,
  ): AutonomyRunSummary | null {
    const db = this.openDatabase(config);
    try {
      return readLatestManagedLiveAutonomyRunSummaryV01(
        {
          workspace_id: config.workspace_id,
          project_id: config.project_id,
        },
        db,
      );
    } finally {
      db.close();
    }
  }

  private admitReplayMutation(
    config: VNextLocalOperatorPilotConfigV01,
    mutation:
      | {
          credential: VNextLocalOperatorSessionCredentialV01;
          clock?: VNextLocalRuntimeClockV01;
          secret_source?: VNextLocalOperatorSecretSourceV01;
        }
      | undefined,
    admission?: LiveAdmissionV01,
  ): VNextLocalOperatorSessionMutationAdmissionV01 | null {
    if (!mutation) return null;
    const db = this.openDatabase(config);
    try {
      const input = { config, ...mutation };
      if (!admission) return admitVNextLocalOperatorMutationV01(db, input);
      return db.transaction(() => {
        const session = admitVNextLocalOperatorMutationInsideTransactionV01(db, input);
        admission.check();
        return session;
      }).immediate();
    } finally {
      db.close();
    }
  }

  private async isExactCurrentStartReplay(
    config: VNextLocalOperatorPilotConfigV01,
    run: AutonomyRunSummary,
    mode: NativeHostRunModeV01,
    automationContext: NativeHostAutomationContextV01 | null,
  ): Promise<boolean> {
    if (
      !startMaterialMatchesRunV01(
        run,
        mode,
        automationContext,
        this.currentAdapterContract(),
      )
    ) {
      return false;
    }
    try {
      await this.assertRunStillBindsCurrentProject(config, run);
      return true;
    } catch {
      return false;
    }
  }

  private currentAdapterContract(): NativeHostAdapterV01 {
    return this.execution.currentAdapter();
  }

  private currentPacketIdentity(config: VNextLocalOperatorPilotConfigV01): {
    packet_id: string;
    packet_fingerprint: string;
  } | null {
    const db = this.openDatabase(config);
    try {
      const continuity = projectVNextOperatorPilotContinuityV01(db, {
        config,
        clock: { now: this.now },
      });
      return continuity.packet_currentness === "fresh" &&
        continuity.latest_compiled_packet
        ? {
            packet_id: continuity.latest_compiled_packet.packet_id,
            packet_fingerprint:
              continuity.latest_compiled_packet.packet_fingerprint,
          }
        : null;
    } catch {
      return null;
    } finally {
      db.close();
    }
  }

  private requireRunV01(
    db: Database.Database,
    config: VNextLocalOperatorPilotConfigV01,
    runRef: string,
  ): AutonomyRunRecord {
    const run = readAutonomyRunLedgerRecord(runRef, { db });
    if (
      !run ||
      run.scope !== config.project_id ||
      run.metadata.workspace_id !== config.workspace_id ||
      run.metadata.project_id !== config.project_id ||
      run.metadata.lifecycle_mode !== "managed_live"
    ) {
      refuseV01("live_host_run_scope_mismatch", 409);
    }
    return run;
  }

  private async assertRunStillBindsCurrentProject(
    config: VNextLocalOperatorPilotConfigV01,
    run: AutonomyRunSummary,
  ): Promise<void> {
    const db = this.openDatabase(config);
    try {
      await this.revalidateRunScopeV01(db, config, run);
    } finally {
      db.close();
    }
  }

  private async revalidateRunScopeV01(
    db: Database.Database,
    config: VNextLocalOperatorPilotConfigV01,
    run: AutonomyRunSummary,
  ): Promise<PersistedHostPacketAdmissionV01> {
    const packetId = stringMetadataV01(run.metadata.packet_id);
    const packetFingerprint = stringMetadataV01(run.metadata.packet_fingerprint);
    if (!packetId || !packetFingerprint) refuseV01("live_host_packet_binding_missing", 409);
    const admitted = await admitPersistedHostTaskContextPacketV01(db, {
      config,
      packet_id: packetId,
      packet_fingerprint: packetFingerprint,
      evaluated_at: this.now(),
      require_active_project: false,
    });
    if (admitted.root_scope.root_fingerprint !== run.metadata.root_fingerprint ||
      fingerprintNativeHostPhysicalRootIdentityV01(admitted.root_scope.physical_root_identity) !==
        run.metadata.root_physical_identity_fingerprint) {
      refuseV01("live_host_root_binding_mismatch", 409);
    }
    return admitted;
  }

  private assertPrevalidatedScopeCurrentInsideTransactionV01(
    db: Database.Database,
    config: VNextLocalOperatorPilotConfigV01,
    run: AutonomyRunRecord,
    admitted: PersistedHostPacketAdmissionV01,
  ): void {
    if (!db.inTransaction) refuseV01("live_host_transaction_required", 500);
    const continuity = projectVNextOperatorPilotContinuityV01(db, {
      config,
      clock: { now: this.now },
    });
    const registration = readCanonicalProjectWithRootV01(db, config);
    const rootFingerprint = registration
      ? createProtocolSha256V01(
          canonicalizeProtocolValueV01({
            workspace_id: config.workspace_id,
            project_id: config.project_id,
            local_root: registration.root_binding.local_root,
            binding_version: registration.root_binding.binding_version,
            bound_at: registration.root_binding.bound_at,
          }),
        )
      : null;
    if (
      continuity.packet_currentness !== "fresh" ||
      continuity.latest_compiled_packet?.packet_id !== admitted.packet.packet_id ||
      continuity.latest_compiled_packet.packet_fingerprint !==
        admitted.packet.integrity.fingerprint ||
      run.metadata.packet_id !== admitted.packet.packet_id ||
      run.metadata.packet_fingerprint !== admitted.packet.integrity.fingerprint ||
      run.metadata.root_fingerprint !== admitted.root_scope.root_fingerprint ||
      rootFingerprint !== admitted.root_scope.root_fingerprint
    ) {
      refuseV01("live_host_scope_changed_during_control", 409);
    }
  }

  private transitionRunV01(
    db: Database.Database,
    run: AutonomyRunSummary,
    input: {
      status: AutonomyRunRecord["status"];
      event_type: Parameters<typeof buildAutonomyRunEventRecord>[0]["event_type"];
      message: string;
      observed_at: string;
      metadata: Record<string, unknown>;
    },
  ): void {
    const revision = numberMetadataV01(run.metadata.control_revision) + 1;
    const ownsTransaction = !db.inTransaction;
    if (ownsTransaction) db.exec("BEGIN IMMEDIATE");
    try {
      updateAutonomyRunLedgerFields(
        run.run_id,
        {
          status: input.status,
          updated_at: input.observed_at,
          metadata: {
            ...run.metadata,
            ...input.metadata,
            control_revision: revision,
          },
        },
        { db },
      );
      appendAutonomyRunLedgerEvent(
        buildAutonomyRunEventRecord({
          run_id: run.run_id,
          event_type: input.event_type,
          status: input.status,
          message: input.message,
          payload: { ...input.metadata, control_revision: revision },
          created_at: input.observed_at,
        }),
        { db },
      );
      if (ownsTransaction) db.exec("COMMIT");
    } catch (error) {
      if (ownsTransaction && db.inTransaction) db.exec("ROLLBACK");
      throw error;
    }
  }


}

class LiveRunControllerV01 implements NativeHostLifecycleSinkV01 {
  readonly abortController = new AbortController();
  readonly admitted = deferredV01<void>();
  readonly owned = deferredV01<void>();
  readonly failedBeforeOwnership = deferredV01<Error>();
  readonly adapter: NativeHostAdapterV01;
  completion: Promise<void> = Promise.resolve();
  completionSettled = false;
  sessionAdmission: VNextLocalOperatorSessionMutationAdmissionV01 | null = null;
  request: NativeHostRequestV01 | null = null;
  mayUseRuntime(fingerprint: string): boolean {
    const selected = this.input.owner?.runtime;
    return !selected || selected.fingerprint === fingerprint;
  }

  private ownershipAccepted = false;
  private readonly pending = new Map<
    string,
    DeferredV01<NativeHostApprovalDecisionV01>
  >();

  constructor(
    private readonly input: {
      config: VNextLocalOperatorPilotConfigV01;
      mode: NativeHostRunModeV01;
      db: Database.Database;
      now: () => string;
      delegate: NativeHostAdapterV01;
      controller_generation: number;
      runtime_instance_fingerprint: string;
      runtime_generation_fingerprint: string;
      repository_delegation_context: NativeHostRepositoryDelegationContextV01 | null;
      repository_resume_context: NativeHostRepositoryResumeContextV01 | null;
      read_capability: () => ReturnType<LiveNativeHostRunServiceV01["readCapabilityContractV01"]>;
      repository_execution_dependencies?: RepositoryExecutionDependenciesV01;
      claimed_run_id: string | null;
      owner?: InteractiveOwnerV01;
      recovered_from_revision?: number;
    },
  ) {
    this.adapter = {
      adapter_version: input.delegate.adapter_version,
      capability_version: input.delegate.capability_version,
      execution_profile: input.delegate.execution_profile,
      provider_egress: input.delegate.provider_egress,
      // Re-read the delegate inside admission after asynchronous preflight.
      get resume_capability() { return input.delegate.resume_capability; },
      get interactive_runtime() { return input.delegate.interactive_runtime; },
      invoke: (request, control) => {
        if (!this.request) this.request = request;
        else if (canonicalizeProtocolValueV01(this.request) !== canonicalizeProtocolValueV01(request)) {
          throw new LiveNativeHostRunServiceErrorV01(
            "live_host_invocation_binding_conflict",
            409,
          );
        }
        try {
          if (input.owner) assertInteractiveRuntimeV01(input.owner, input.delegate);
          const invocation = input.delegate.invoke(request, control);
          this.ownershipAccepted = true;
          this.owned.resolve();
          return invocation;
        } catch (error) {
          const normalized = error instanceof Error ? error : new Error("live_host_failed");
          this.failedBeforeOwnership.resolve(normalized);
          throw error;
        }
      },
    };
  }

  get mode(): NativeHostRunModeV01 {
    return this.input.mode;
  }

  get runId(): string | null {
    return this.request?.run_id ?? this.input.claimed_run_id;
  }

  ownsRun(run: AutonomyRunSummary): boolean {
    return !this.completionSettled && this.runId === run.run_id &&
      this.mode === run.metadata.invocation_origin &&
      (this.input.owner ? ownsInteractiveRunV01(run, this.input.owner) : run.metadata.interactive_owner == null);
  }

  get controllerGeneration(): number {
    return this.input.controller_generation;
  }

  get runtimeInstanceFingerprint(): string {
    return this.input.runtime_instance_fingerprint;
  }

  get runtimeGenerationFingerprint(): string {
    return this.input.runtime_generation_fingerprint;
  }

  get workspaceId(): string {
    return this.input.config.workspace_id;
  }

  get projectId(): string {
    return this.input.config.project_id;
  }

  get repositoryDelegationContext(): NativeHostRepositoryDelegationContextV01 | null {
    return this.input.repository_delegation_context;
  }

  get repositoryResumeContext(): NativeHostRepositoryResumeContextV01 | null {
    return this.input.repository_resume_context;
  }

  matchesStart(
    mode: NativeHostRunModeV01,
    automationContext: NativeHostAutomationContextV01 | null,
  ): boolean {
    return Boolean(
      this.request &&
        this.mode === mode &&
        canonicalizeProtocolValueV01(this.request.automation_context) ===
          canonicalizeProtocolValueV01(automationContext),
    );
  }

  admit(
    request: NativeHostRequestV01,
    sessionAdmission: VNextLocalOperatorSessionMutationAdmissionV01 | null,
  ): void {
    this.request = request;
    this.sessionAdmission = sessionAdmission;
    this.admitted.resolve();
  }

  complete(_runId: string): void {
    // Durable finalization is performed by the shared PR A orchestrator.
  }

  fail(error: unknown): void {
    const normalized = error instanceof Error ? error : new Error("live_host_failed");
    if (!this.ownershipAccepted) {
      this.failedBeforeOwnership.resolve(normalized);
      return;
    }
    try {
      if (!this.request) return;
      this.input.db.exec("BEGIN IMMEDIATE");
      const run = readAutonomyRunLedgerRecord(this.request.run_id, {
        db: this.input.db,
      });
      if (!run || !this.ownsRun(run) || isTerminalRunnerStatus(run.status) || run.status === "paused") {
        this.input.db.exec("ROLLBACK");
        return;
      }
      const reason =
        "code" in normalized && typeof normalized.code === "string"
          ? normalized.code
          : "live_host_orchestration_failed";
      const observedAt = this.input.now();
      const revision = numberMetadataV01(run.metadata.control_revision) + 1;
      updateAutonomyRunLedgerFields(
        run.run_id,
        {
          status: "paused",
          updated_at: observedAt,
          stop_reason: "native_host_reconciliation_required",
          metadata: {
            ...run.metadata,
            control_revision: revision,
            reconciliation_required: true,
            terminal_receipt_persisted: false,
            public_reason: reason,
          },
        },
        { db: this.input.db },
      );
      appendAutonomyRunLedgerEvent(
        buildAutonomyRunEventRecord({
          run_id: run.run_id,
          event_type: "run_reconciliation_required",
          status: "paused",
          message:
            "Live native-host orchestration stopped before terminal receipt admission.",
          payload: { reason, terminal_receipt_persisted: false },
          created_at: observedAt,
        }),
        { db: this.input.db },
      );
      this.input.db.exec("COMMIT");
    } catch {
      if (this.input.db.inTransaction) {
        try {
          this.input.db.exec("ROLLBACK");
        } catch {
          // The controller must never surface a second failure while handling
          // the original adapter/orchestration rejection. Once it is removed,
          // the next read projects any still-nonterminal run as reconciliation
          // required through the normal unowned-run path.
        }
      }
    }
  }

  cancel(): void {
    if (this.abortController.signal.aborted) return;
    if (this.request) {
      const run = readAutonomyRunLedgerRecord(this.request.run_id, {
        db: this.input.db,
      });
      if (
        run && this.ownsRun(run) &&
        !isTerminalRunnerStatus(run.status) &&
        run.status !== "cancelling" &&
        run.status !== "paused"
      ) {
        const observedAt = this.input.now();
        const revision = numberMetadataV01(run.metadata.control_revision) + 1;
        this.input.db.exec("BEGIN IMMEDIATE");
        try {
          const latest = readAutonomyRunLedgerRecord(run.run_id, { db: this.input.db });
          if (!latest || !this.ownsRun(latest) || latest.status !== run.status ||
              latest.metadata.control_revision !== run.metadata.control_revision)
            refuseV01("live_host_control_revision_conflict", 409);
          updateAutonomyRunLedgerFields(
            run.run_id,
            {
              status: "cancelling",
              updated_at: observedAt,
              metadata: {
                ...latest.metadata,
                control_revision: revision,
                cancellation_requested: true,
              },
            },
            { db: this.input.db },
          );
          appendAutonomyRunLedgerEvent(
            buildAutonomyRunEventRecord({
              run_id: run.run_id,
              event_type: "run_cancelling",
              status: "cancelling",
              message:
                "The registered runtime owner requested cancellation before interrupting the native host.",
              payload: { control_revision: revision },
              created_at: observedAt,
            }),
            { db: this.input.db },
          );
          this.input.db.exec("COMMIT");
        } catch (error) {
          if (this.input.db.inTransaction) this.input.db.exec("ROLLBACK");
          throw error;
        }
      }
    }
    // Dispatch the shared stop boundary first so approval abandonment cannot
    // race ahead of the exact turn/interrupt request.
    this.abortController.abort("live_host_cancelled");
    for (const [approvalId, pending] of this.pending) {
      const approval = pendingApprovalFromMetadataV01(
        readAutonomyRunLedgerRecord(this.request?.run_id ?? "", {
          db: this.input.db,
        })?.metadata.pending_approval,
      );
      pending.resolve({
        approval_id: approvalId,
        idempotency_fingerprint:
          approval?.idempotency_fingerprint ?? `sha256:${"0".repeat(64)}`,
        decision: "cancel_run",
        decision_source: "run_cancellation",
        decided_at: this.input.now(),
        control_revision: approval?.control_revision ?? 0,
      });
    }
  }

  releaseInvocationMaterial(): void {
    this.pending.clear();
    this.request = null;
    this.sessionAdmission = null;
  }

  resolveApproval(
    approvalId: string,
    decision: "approve_once" | "decline",
    _sessionAdmission: VNextLocalOperatorSessionMutationAdmissionV01,
  ): void {
    const pending = this.pending.get(approvalId);
    if (!pending || !this.request) return;
    const run = readAutonomyRunLedgerRecord(this.request.run_id, {
      db: this.input.db,
    });
    const persisted = approvalDecisionsFromMetadataV01(
      run?.metadata.approval_decisions,
    ).find((candidate) => candidate.approval_id === approvalId);
    if (!run || !this.ownsRun(run) || !persisted || persisted.decision !== decision) return;
    pending.resolve(persisted);
  }

  async report_event(event: NativeHostLifecycleEventV01): Promise<void> {
    const request = this.requireRequestV01(event.run_id);
    validateLifecycleEventV01(request, event);
    const db = this.input.db;
    let checkpointAdmission: Parameters<
      typeof admitRepositoryRunResumeCheckpointV01
    >[1] | null = null;
    db.exec("BEGIN IMMEDIATE");
    try {
      const run = requireBoundRunV01(db, request);
      if (!this.ownsRun(run)) refuseV01("live_host_controller_generation_conflict", 409);
      const storedControllerGeneration = numberMetadataV01(
        run.metadata.controller_generation,
      );
      if (
        storedControllerGeneration > 0 &&
        storedControllerGeneration !== this.input.controller_generation
      ) {
        refuseV01("live_host_controller_generation_conflict", 409);
      }
      const hostBindingConflict = hostRefBindingConflictV01(
        run,
        event.host_refs,
      );
      if (hostBindingConflict) {
        pauseRunForReconciliationInsideTransactionV01(db, run, {
          observed_at: event.observed_at,
          reason: hostBindingConflict,
          message: "A cross-thread or cross-turn native-host event was refused.",
          payload: { event_id: event.event_id },
        });
        db.exec("COMMIT");
        refuseV01(hostBindingConflict, 409);
      }
      const eventFingerprint = createProtocolSha256V01(
        canonicalizeProtocolValueV01({
          event_id: event.event_id,
          run_id: event.run_id,
          event_kind: event.event_kind,
          state: event.state,
          coverage: event.coverage,
          host_refs: event.host_refs,
          bounded_metadata: event.bounded_metadata,
        }),
      );
      const fingerprints = eventFingerprintsFromMetadataV01(
        run.metadata.host_event_fingerprints,
      );
      const existing = fingerprints[event.event_id];
      if (existing === eventFingerprint) {
        db.exec("COMMIT");
        return;
      }
      if (existing && existing !== eventFingerprint) {
        pauseRunForReconciliationInsideTransactionV01(db, run, {
          observed_at: event.observed_at,
          reason: "live_host_event_conflict",
          message: "A conflicting duplicate native-host event was refused.",
          payload: { event_id: event.event_id },
        });
        db.exec("COMMIT");
        refuseV01("live_host_event_conflict", 409);
      }
      if (event.event_kind === "approval_resolved") {
        const pending = pendingApprovalFromMetadataV01(
          run.metadata.pending_approval,
        );
        const approvalId = stringMetadataV01(
          event.bounded_metadata.approval_id,
        );
        const approvalFingerprint = stringMetadataV01(
          event.bounded_metadata.approval_fingerprint,
        );
        const cancellationDecision = approvalDecisionsFromMetadataV01(
          run.metadata.approval_decisions,
        ).find(
          (decision) =>
            decision.approval_id === approvalId &&
            decision.idempotency_fingerprint === approvalFingerprint &&
            decision.decision === "cancel_run" &&
            decision.decision_source === "run_cancellation",
        );
        const cancellationResolutionBound =
          run.status === "cancelling" && Boolean(cancellationDecision);
        if (
          (!pending && !cancellationResolutionBound) ||
          (pending &&
            (pending.approval_id !== approvalId ||
              pending.idempotency_fingerprint !== approvalFingerprint)) ||
          (!cancellationResolutionBound &&
            run.status !== "cancelling" &&
            pending?.decision_submitted !== true)
        ) {
          pauseRunForReconciliationInsideTransactionV01(db, run, {
            observed_at: event.observed_at,
            reason: "live_host_approval_resolution_mismatch",
            message:
              "A native-host approval resolution did not bind the exact pending gate.",
            payload: { event_id: event.event_id },
          });
          db.exec("COMMIT");
          refuseV01("live_host_approval_resolution_mismatch", 409);
        }
      }
      const nextFingerprints = {
        ...fingerprints,
        [event.event_id]: eventFingerprint,
      };
      const fingerprintEntries = Object.entries(nextFingerprints).slice(
        -MAX_EVENT_FINGERPRINTS,
      );
      const nextStatus = lifecycleStatusV01(run, event);
      const revision =
        numberMetadataV01(run.metadata.control_revision) +
        (nextStatus === run.status ? 0 : 1);
      const hostBindings = hostBindingsFromRefsV01(event.host_refs);
      const checkpointMetadata =
        event.event_kind === "work_checkpoint"
          ? checkpointMetadataV01(event.bounded_metadata)
          : null;
      if (
        request.mode === "repository_attachment" &&
        checkpointMetadata &&
        checkpointMetadata.operation_ref === null
      ) {
        refuseV01("live_host_repository_checkpoint_operation_missing", 422);
      }
      const capabilityMetadata: { host_cli_version?: string | null } = {};
      if (event.event_kind === "capability_confirmed") {
        const observed = boundedVersionMetadataV01(event.bounded_metadata.cli_version);
        const selected = this.input.owner?.runtime;
        if (selected && (observed !== selected.version ||
            (run.metadata.host_cli_version != null && run.metadata.host_cli_version !== observed))) {
          refuseV01("live_host_runtime_observation_mismatch", 409);
        }
        capabilityMetadata.host_cli_version = observed;
      }
      updateAutonomyRunLedgerFields(
        run.run_id,
        {
          status: nextStatus,
          updated_at: event.observed_at,
          stop_reason:
            nextStatus === "paused" ? "native_host_reconciliation_required" : null,
          metadata: {
            ...run.metadata,
            ...hostBindings,
            ...capabilityMetadata,
            control_revision: revision,
            controller_generation: this.input.controller_generation,
            runtime_instance_fingerprint:
              this.input.runtime_instance_fingerprint,
            runtime_generation_fingerprint:
              this.input.runtime_generation_fingerprint,
            host_event_fingerprints: Object.fromEntries(fingerprintEntries),
            reconciliation_required: nextStatus === "paused",
            public_reason:
              nextStatus === "paused"
                ? stringMetadataV01(event.bounded_metadata.reason) ??
                  "live_host_reconciliation_required"
                : null,
            pending_approval:
              event.event_kind === "approval_resolved"
                ? null
                : run.metadata.pending_approval,
          },
        },
        { db },
      );
      const step = run.steps[0];
      const stepRevision = step
        ? numberMetadataV01(step.output.control_revision) +
          (checkpointMetadata ? 1 : 0)
        : 0;
      if (step) {
        updateAutonomyRunStepLedgerFields(
          step.step_id,
          {
            status: "running",
            updated_at: event.observed_at,
            output: {
              ...step.output,
              latest_lifecycle_event: event.event_kind,
              control_revision: stepRevision,
              raw_protocol_persisted: false,
            },
          },
          { db },
        );
      }
      appendAutonomyRunLedgerEvent(
        buildAutonomyRunEventRecord({
          run_id: run.run_id,
          step_id: step?.step_id,
          event_type:
            nextStatus === "paused"
              ? "run_reconciliation_required"
              : "host_event_observed",
          status: nextStatus,
          message: "A bounded native-host lifecycle event was admitted.",
          payload: {
            event_id: event.event_id,
            event_kind: event.event_kind,
            coverage: event.coverage,
            host_refs: event.host_refs,
            ...(checkpointMetadata
              ? { checkpoint: checkpointMetadata }
              : {}),
            control_revision: revision,
            ...(checkpointMetadata
              ? {
                  controller_generation: this.input.controller_generation,
                  runtime_instance_fingerprint:
                    this.input.runtime_instance_fingerprint,
                  runtime_generation_fingerprint:
                    this.input.runtime_generation_fingerprint,
                }
              : {}),
            raw_protocol_persisted: false,
          },
          created_at: event.observed_at,
        }),
        { db },
      );
      db.exec("COMMIT");
      if (
        request.mode === "repository_attachment" &&
        checkpointMetadata?.operation_ref &&
        (
          (checkpointMetadata.phase === "declared" &&
            checkpointMetadata.certainty === "not_started") ||
          (checkpointMetadata.phase === "completed" &&
            ["completed", "failed", "cancelled"].includes(
              checkpointMetadata.certainty,
            ))
        )
      ) {
        checkpointAdmission = {
          config: this.input.config,
          run_id: run.run_id,
          lifecycle_event_id: event.event_id,
          controller_generation: this.input.controller_generation,
          runtime_instance_fingerprint:
            this.input.runtime_instance_fingerprint,
          runtime_generation_fingerprint:
            this.input.runtime_generation_fingerprint,
          expected_run_control_revision: revision,
          expected_step_control_revision: stepRevision,
          operation_ref: checkpointMetadata.operation_ref,
          operation_class: checkpointMetadata.kind,
          checkpoint_phase: checkpointMetadata.phase === "declared"
            ? "declared_pre_start"
            : "post_operation",
          operation_certainty: checkpointMetadata.certainty as
            | "not_started"
            | "completed"
            | "failed"
            | "cancelled",
          observed_at: event.observed_at,
        };
      }
    } catch (error) {
      if (db.inTransaction) db.exec("ROLLBACK");
      throw error;
    }
    if (checkpointAdmission) {
      try {
        await admitRepositoryRunResumeCheckpointV01(
          db,
          checkpointAdmission,
          {
            ...this.input.repository_execution_dependencies,
            now: this.input.now,
            read_capability: this.input.read_capability,
          },
        );
      } catch {
        // The lifecycle event and terminal result path remain authoritative.
        // Eligibility will fail closed because no matching safe checkpoint (or
        // a later effect high-water mark) can be proven.
      }
    }
  }

  async request_approval(
    approval: NativeHostApprovalRequestV01,
  ): Promise<NativeHostApprovalDecisionV01> {
    const request = this.requireRequestV01(approval.run_id);
    validateApprovalV01(request, approval);
    const db = this.input.db;
    const existingDeferred = this.pending.get(approval.approval_id);
    const deferred = existingDeferred ??
      deferredV01<NativeHostApprovalDecisionV01>();
    // Register the waiter before the durable pending projection is committed.
    // An operator decision can otherwise land in the narrow interval between
    // the commit and waiter registration, leaving the exact host request stuck.
    this.pending.set(approval.approval_id, deferred);
    let pending: PendingApprovalProjectionV01;
    let automatic = false;
    try {
      db.exec("BEGIN IMMEDIATE");
      const run = requireBoundRunV01(db, request);
      if (!this.ownsRun(run)) refuseV01("live_host_controller_generation_conflict", 409);
      assertApprovalHostBindingV01(run, approval);
      const existing = pendingApprovalFromMetadataV01(run.metadata.pending_approval);
      const reissued = !!(existing && existing.approval_id === approval.approval_id &&
        this.input.recovered_from_revision !== undefined &&
        existing.control_revision <= this.input.recovered_from_revision &&
        (run.status === "running" || run.status === "cancelling") && !existing.decision_submitted);
      const approvalRequests = appendNativeHostApprovalRequestResidueV01(
        run.metadata.approval_requests,
        reissued && existing ? reobservedApprovalV01(existing, approval, this.input.now()) : approval,
      );
      const priorDecision = approvalDecisionsFromMetadataV01(
        run.metadata.approval_decisions,
      ).find((candidate) => candidate.approval_id === approval.approval_id);
      if (priorDecision) {
        if (
          (this.input.recovered_from_revision !== undefined &&
            priorDecision.control_revision <= this.input.recovered_from_revision) ||
          priorDecision.idempotency_fingerprint !== approval.idempotency_fingerprint
        ) {
          refuseV01("live_host_approval_decision_conflict", 409);
        }
        db.exec("COMMIT");
        if (!existingDeferred) this.pending.delete(approval.approval_id);
        return priorDecision;
      }
      if (run.status === "cancelling") {
        const decision: NativeHostApprovalDecisionV01 = {
          approval_id: approval.approval_id,
          idempotency_fingerprint: approval.idempotency_fingerprint,
          decision: "cancel_run",
          decision_source: "run_cancellation",
          decided_at: this.input.now(),
          control_revision: numberMetadataV01(run.metadata.control_revision),
        };
        updateAutonomyRunLedgerFields(
          run.run_id,
          {
            updated_at: decision.decided_at,
            metadata: {
              ...run.metadata,
              approval_decisions: appendNativeHostApprovalDecisionResidueV01(
                run.metadata.approval_decisions,
                decision,
              ),
              approval_requests: approvalRequests,
            },
          },
          { db },
        );
        appendAutonomyRunLedgerEvent(
          buildAutonomyRunEventRecord({
            run_id: run.run_id,
            event_type: "approval_decided",
            status: "cancelling",
            message:
              "A bounded native-host approval request was abandoned by the active cancellation.",
            payload: {
              approval_id: decision.approval_id,
              decision: decision.decision,
              decision_source: decision.decision_source,
              control_revision: decision.control_revision,
              semantic_approval_created: false,
            },
            created_at: decision.decided_at,
          }),
          { db },
        );
        db.exec("COMMIT");
        if (!existingDeferred) this.pending.delete(approval.approval_id);
        return decision;
      }
      if (!["running", "waiting_for_approval"].includes(run.status)) {
        refuseV01("live_host_approval_state_invalid", 409);
      }
      if (existing && (
        existing.approval_id !== approval.approval_id ||
        existing.idempotency_fingerprint !== approval.idempotency_fingerprint
      )) refuseV01("live_host_approval_conflict", 409);
      // Reconnect can restore an unanswered request only after the host
      // repeats that exact approval. Never accept the prior generation's revision.
      if (existing && !reissued) {
        pending = existing;
        automatic = exactPolicyGrantCoversV01(db, request, approval) ||
          repositoryEnvelopeDecisionV01(request, approval) === "approve";
        db.exec("COMMIT");
      } else {
        const revision = numberMetadataV01(run.metadata.control_revision) + 1;
        pending = {
          ...(existing ?? approval),
          control_revision: revision,
          decision_submitted: false,
        };
        automatic = exactPolicyGrantCoversV01(db, request, approval) ||
          repositoryEnvelopeDecisionV01(request, approval) === "approve";
        updateAutonomyRunLedgerFields(
          run.run_id,
          {
            status: "waiting_for_approval",
            updated_at: approval.issued_at,
            metadata: {
              ...run.metadata,
              pending_approval: pending,
              approval_requests: approvalRequests,
              control_revision: revision,
              reconciliation_required: false,
            },
          },
          { db },
        );
        appendAutonomyRunLedgerEvent(
          buildAutonomyRunEventRecord({
            run_id: run.run_id,
            event_type: "approval_requested",
            status: "waiting_for_approval",
            message: "A bounded native-host approval request is waiting.",
            payload: {
              approval_id: pending.approval_id,
              operation_class: pending.operation_class,
              control_revision: revision,
              automatic_grant_covered: automatic,
              semantic_approval_created: false,
            },
            created_at: approval.issued_at,
          }),
          { db },
        );
        db.exec("COMMIT");
      }
    } catch (error) {
      if (db.inTransaction) db.exec("ROLLBACK");
      if (!existingDeferred) this.pending.delete(approval.approval_id);
      throw error;
    }

    const boundedPolicyDenial =
      request.mode === "policy_triggered" &&
      request.automation_context?.bounded_cycle != null &&
      !automatic;
    const repositoryEnvelopeDenial =
      request.mode === "repository_attachment" &&
      repositoryEnvelopeDecisionV01(request, approval) === "decline";
    if (automatic || boundedPolicyDenial || repositoryEnvelopeDenial) {
      const run = requireBoundRunV01(db, request);
      db.exec("BEGIN IMMEDIATE");
      try {
        const decision = persistApprovalDecisionInsideTransactionV01(
          db,
          this.input.config,
          run,
          {
            approval_ref: pending.approval_id,
            expected_revision: pending.control_revision,
            decision:
              boundedPolicyDenial || repositoryEnvelopeDenial
                ? "decline"
                : "approve_once",
            decision_source:
              request.mode === "repository_attachment"
                ? "repository_execution_envelope"
                : "bounded_capability_grant",
            decided_at: this.input.now(),
          },
        );
        db.exec("COMMIT");
        if (!existingDeferred) this.pending.delete(approval.approval_id);
        return decision;
      } catch (error) {
        if (db.inTransaction) db.exec("ROLLBACK");
        if (!existingDeferred) this.pending.delete(approval.approval_id);
        throw error;
      }
    }
    return deferred.promise;
  }

  private requireRequestV01(runId: string): NativeHostRequestV01 {
    if (!this.request || this.request.run_id !== runId) {
      refuseV01("live_host_request_binding_mismatch", 409);
    }
    return this.request;
  }
}

function transitionResumeAttemptV01(
  db: Database.Database,
  input: {
    attempt_fingerprint: string;
    from: RepositoryManagedResumeAttemptV01["attempt_state"][];
    to: RepositoryManagedResumeAttemptV01["attempt_state"];
    observed_at: string;
    final_outcome?: RepositoryManagedResumeAttemptV01["final_outcome"];
  },
): "clock_regressed" | void {
  db.exec("BEGIN IMMEDIATE");
  try {
    const current = readRepositoryManagedResumeAttemptV01(db, input.attempt_fingerprint);
    if (!current || !input.from.includes(current.attempt_state)) {
      db.exec("ROLLBACK");
      return;
    }
    const runtimeClaim = readRepositoryManagedResumeRuntimeClaimV01(db, input.attempt_fingerprint);
    const ordered = resumeClockOrderedV01(current, runtimeClaim, input.observed_at);
    if (input.to === "reconciliation_required" || !ordered) {
      reconcileManagedResumeInsideTransactionV01(db, current, runtimeClaim, input.observed_at);
      db.exec("COMMIT");
      return ordered ? undefined : "clock_regressed";
    }
    if (!transitionRepositoryManagedResumeAttemptInsideTransactionV01(db, {
      attempt_fingerprint: input.attempt_fingerprint,
      from: input.from,
      to: input.to,
      updated_at: input.observed_at,
      ...(input.to === "settled" ? { settled_at: input.observed_at } : {}),
      ...(Object.hasOwn(input, "final_outcome")
        ? { final_outcome: input.final_outcome ?? null }
        : {}),
    })) refuseV01("live_host_repository_resume_attempt_drift", 409);
    if (
      runtimeClaim &&
      input.to === "settled" &&
      (runtimeClaim.claim_lifecycle === "claimed" ||
        runtimeClaim.claim_lifecycle === "invocation_started")
    ) {
      if (!transitionRepositoryManagedResumeRuntimeClaimInsideTransactionV01(db, {
        attempt_fingerprint: input.attempt_fingerprint,
        claim_revision: runtimeClaim.claim_revision,
        runtime_instance_fingerprint: runtimeClaim.runtime_instance_fingerprint,
        runtime_generation_fingerprint: runtimeClaim.runtime_generation_fingerprint,
        from: runtimeClaim.claim_lifecycle,
        to: "released",
        updated_at: input.observed_at,
      })) refuseV01("live_host_repository_resume_claim_drift", 409);
    }
    if (input.to === "settled" && input.final_outcome === "cancelled") {
      const attempt = readRepositoryManagedResumeAttemptV01(
        db,
        input.attempt_fingerprint,
      );
      const run = attempt
        ? readAutonomyRunLedgerRecord(attempt.run_id, { db })
        : null;
      if (
        attempt &&
        run?.status === "cancelled" &&
        run.metadata.repository_resume_attempt_fingerprint ===
          attempt.attempt_fingerprint &&
        numberMetadataV01(run.metadata.controller_generation) ===
          attempt.resumed_controller_generation &&
        markRepositoryManagedResumeCancellationStopConfirmedInsideTransactionV01(
          db,
          attempt.attempt_fingerprint,
          input.observed_at,
        )
      ) {
        updateAutonomyRunLedgerFields(run.run_id, {
          updated_at: input.observed_at,
          metadata: {
            ...run.metadata,
            cancellation_requested: true,
            provider_stop_confirmed: true,
            resume_reacquisition_forbidden: true,
          },
        }, { db });
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    if (db.inTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

function resumeAttemptOutcomeV01(
  outcome:
    | "completed"
    | "blocked"
    | "failed"
    | "cancelled"
    | "timed_out"
    | "unavailable"
    | null
    | undefined,
): RepositoryManagedResumeAttemptV01["final_outcome"] {
  return outcome === "blocked" || outcome === "unavailable"
    ? "failed"
    : outcome ?? null;
}

declare global {
  // eslint-disable-next-line no-var
  var __augnesLiveNativeHostRunServiceV01:
    | LiveNativeHostRunServiceV01
    | undefined;
  // A dedicated application reserves its realm before waiting for a permit.
  // The guard survives separate module copies and never falls back on shutdown.
  // eslint-disable-next-line no-var
  var __augnesEnrolledLiveHostV01: Readonly<{
    target: () => LiveNativeHostRunServiceV01 | undefined;
    work: LiveHostDrainV01;
    errors: ReturnType<typeof routeErrors>;
  }> | undefined;
}

// Bundled routes can load a second copy of the same error classes. Keep
// instanceof checks against the two trusted copies. Never match error fields.
function routeErrors() {
  return { host: LiveNativeHostRunServiceErrorV01, session: VNextLocalOperatorSessionErrorV01,
    direct: DirectNativeHostRoundTripErrorV01, continuity: VNextOperatorPilotContinuityErrorV01 };
}

export function isLiveHostRouteErrorV01(
  error: unknown, kind: keyof ReturnType<typeof routeErrors>,
): error is Error & { code: string; status: number } {
  const enrolled = globalThis.__augnesEnrolledLiveHostV01;
  return error instanceof routeErrors()[kind] || (!!enrolled && error instanceof enrolled.errors[kind]);
}

/** One-way reservation for the dedicated application entrypoint. */
export function reserveEnrolledLiveHostV01(target: () => LiveNativeHostRunServiceV01 | undefined, work: LiveHostDrainV01) {
  if (globalThis.__augnesEnrolledLiveHostV01 || globalThis.__augnesLiveNativeHostRunServiceV01 !== undefined) {
    refuseV01("live_host_dispatch_unavailable", 503);
  }
  Object.defineProperty(globalThis, "__augnesEnrolledLiveHostV01", {
    value: Object.freeze({ target, work, errors: Object.freeze(routeErrors()) }),
  });
}

export function beginLiveHostRequestV01() {
  return globalThis.__augnesEnrolledLiveHostV01?.work.request();
}

export function getLiveNativeHostRunServiceV01(
  explicit?: LiveNativeHostRunServiceV01,
): LiveNativeHostRunServiceV01 {
  const enrolled = globalThis.__augnesEnrolledLiveHostV01;
  if (enrolled) {
    const host = enrolled.target();
    if (!host || globalThis.__augnesLiveNativeHostRunServiceV01 !== host ||
        (explicit !== undefined && explicit !== host)) {
      refuseV01("live_host_dispatch_unavailable", 503);
    }
    return host;
  }
  if (explicit) return explicit;
  globalThis.__augnesLiveNativeHostRunServiceV01 ??=
    new LiveNativeHostRunServiceV01(
      process.env.AUGNES_CANONICAL_TEST_MODE === "1" &&
        process.env.AUGNES_VNEXT_REPOSITORY_DELEGATION_TEST_ADAPTER === "1"
        ? {
            adapter_factory: () =>
              createCanonicalRepositoryDelegationTestAdapterV01(),
          }
        : {},
    );
  return globalThis.__augnesLiveNativeHostRunServiceV01;
}

function persistApprovalDecisionInsideTransactionV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  run: AutonomyRunRecord,
  input: {
    approval_ref: string;
    expected_revision: number;
    decision: NativeHostApprovalDecisionKindV01;
    decision_source: NativeHostApprovalDecisionV01["decision_source"];
    decided_at: string;
  },
): NativeHostApprovalDecisionV01 {
  if (!db.inTransaction) refuseV01("live_host_transaction_required", 500);
  const current = readAutonomyRunLedgerRecord(run.run_id, { db });
  if (
    !current ||
    current.scope !== config.project_id ||
    current.metadata.workspace_id !== config.workspace_id ||
    current.metadata.project_id !== config.project_id ||
    current.metadata.lifecycle_mode !== "managed_live"
  ) {
    refuseV01("live_host_run_scope_mismatch", 409);
  }
  const pending = pendingApprovalFromMetadataV01(current.metadata.pending_approval);
  const decisions = approvalDecisionsFromMetadataV01(
    current.metadata.approval_decisions,
  );
  const existing = decisions.find(
    (decision) => decision.approval_id === input.approval_ref,
  );
  if (existing) {
    if (
      existing.decision === input.decision &&
      existing.decision_source === input.decision_source
    ) {
      return existing;
    }
    refuseV01("live_host_approval_decision_conflict", 409);
  }
  if (
    current.status !== "waiting_for_approval" ||
    current.metadata.reconciliation_required === true
  ) {
    refuseV01("live_host_approval_state_invalid", 409);
  }
  if (!pending || pending.approval_id !== input.approval_ref) {
    refuseV01("live_host_approval_missing", 409);
  }
  if (
    pending.control_revision !== input.expected_revision ||
    numberMetadataV01(current.metadata.control_revision) !== input.expected_revision
  ) {
    refuseV01("live_host_control_revision_conflict", 409);
  }
  if (
    pending.expires_at &&
    Date.parse(pending.expires_at) <= Date.parse(input.decided_at)
  ) {
    refuseV01("live_host_approval_expired", 409);
  }
  if (!pending.available_decisions.includes(input.decision)) {
    refuseV01("live_host_approval_decision_unsupported", 409);
  }
  const nextRevision = input.expected_revision + 1;
  const decision: NativeHostApprovalDecisionV01 = {
    approval_id: pending.approval_id,
    idempotency_fingerprint: pending.idempotency_fingerprint,
    decision: input.decision,
    decision_source: input.decision_source,
    decided_at: input.decided_at,
    control_revision: nextRevision,
  };
  updateAutonomyRunLedgerFields(
    current.run_id,
    {
      updated_at: input.decided_at,
      metadata: {
        ...current.metadata,
        control_revision: nextRevision,
        pending_approval: { ...pending, decision_submitted: true },
        approval_decisions: appendNativeHostApprovalDecisionResidueV01(
          decisions,
          decision,
        ),
      },
    },
    { db },
  );
  appendAutonomyRunLedgerEvent(
    buildAutonomyRunEventRecord({
      run_id: current.run_id,
      event_type: "approval_decided",
      status: "waiting_for_approval",
      message: "A bounded native-host approval decision was recorded.",
      payload: {
        approval_id: decision.approval_id,
        decision: decision.decision,
        decision_source: decision.decision_source,
        control_revision: nextRevision,
        semantic_approval_created: false,
      },
      created_at: input.decided_at,
    }),
    { db },
  );
  return decision;
}

function requireBoundRunV01(
  db: Database.Database,
  request: NativeHostRequestV01,
): AutonomyRunRecord {
  const run = readAutonomyRunLedgerRecord(request.run_id, { db });
  if (
    !run ||
    run.metadata.workspace_id !== request.workspace_id ||
    run.metadata.project_id !== request.project_id ||
    run.metadata.packet_id !== request.packet.packet_id ||
    run.metadata.packet_fingerprint !== request.packet.integrity.fingerprint ||
    run.metadata.root_fingerprint !== request.root_scope.root_fingerprint
  ) {
    refuseV01("live_host_run_binding_mismatch", 409);
  }
  return run;
}

function validateLifecycleEventV01(
  request: NativeHostRequestV01,
  event: NativeHostLifecycleEventV01,
): void {
  if (
    event.run_id !== request.run_id ||
    !event.event_id.startsWith("native-host-event:") ||
    parseStrictIsoTimestampV01(event.observed_at) === null ||
    event.host_refs.length > 16
  ) {
    refuseV01("live_host_event_invalid", 422);
  }
  const refTypes = new Set<string>();
  for (const ref of event.host_refs) {
    validateHostRefV01(ref);
    if (refTypes.has(ref.ref_type)) {
      refuseV01("live_host_event_ref_duplicate", 422);
    }
    refTypes.add(ref.ref_type);
  }
  const serialized = canonicalizeProtocolValueV01(event.bounded_metadata);
  if (serialized.length > 4096 || containsForbiddenMaterialV01(event.bounded_metadata)) {
    refuseV01("live_host_event_material_forbidden", 422);
  }
  assertPublicTextMaterialV01(event.bounded_metadata, "live_host_event_material_forbidden");
  if (event.event_kind === "work_checkpoint") {
    checkpointMetadataV01(event.bounded_metadata);
  }
}

function checkpointMetadataV01(
  metadata: NativeHostLifecycleEventV01["bounded_metadata"],
): {
  kind: "command_execution" | "file_change";
  phase: "declared" | "started" | "completed";
  status: "active" | "completed" | "failed" | "blocked" | "unknown";
  operation_ref: string | null;
  certainty: "not_started" | "started" | "completed" | "failed" | "cancelled" | "waiting_for_approval";
  change_count: number | null;
} {
  const keys = Object.keys(metadata).sort();
  const legacy = [
    "change_count",
    "checkpoint_kind",
    "phase",
    "status",
  ];
  const exact = [
    "certainty",
    "change_count",
    "checkpoint_kind",
    "operation_ref",
    "phase",
    "status",
  ];
  if (
    !(
      keys.length === legacy.length &&
      keys.every((key, index) => key === legacy[index])
    ) &&
    !(
      keys.length === exact.length &&
      keys.every((key, index) => key === exact[index])
    )
  ) {
    refuseV01("live_host_checkpoint_invalid", 422);
  }
  const kind = stringMetadataV01(metadata.checkpoint_kind);
  const phase = stringMetadataV01(metadata.phase);
  const status = stringMetadataV01(metadata.status);
  const operationRef = stringMetadataV01(metadata.operation_ref);
  const certainty = stringMetadataV01(metadata.certainty) ??
    (phase === "started"
      ? "started"
      : status === "completed"
        ? "completed"
        : status === "failed"
          ? "failed"
          : status === "blocked"
            ? "cancelled"
            : "started");
  const count = metadata.change_count;
  if (
    !["command_execution", "file_change"].includes(kind ?? "") ||
    !["declared", "started", "completed"].includes(phase ?? "") ||
    !["active", "completed", "failed", "blocked", "unknown"].includes(
      status ?? "",
    ) ||
    (phase === "declared" && (status !== "active" || certainty !== "not_started")) ||
    (phase === "started" && (status !== "active" || certainty !== "started")) ||
    (phase === "completed" && status === "active") ||
    !["not_started", "started", "completed", "failed", "cancelled", "waiting_for_approval"].includes(certainty) ||
    (operationRef !== null && !/^sha256:[a-f0-9]{64}$/.test(operationRef)) ||
    (count !== null &&
      (!Number.isSafeInteger(count) || Number(count) < 0 || Number(count) > 1_000))
  ) {
    refuseV01("live_host_checkpoint_invalid", 422);
  }
  return {
    kind: kind as "command_execution" | "file_change",
    phase: phase as "declared" | "started" | "completed",
    status: status as
      | "active"
      | "completed"
      | "failed"
      | "blocked"
      | "unknown",
    operation_ref: operationRef,
    certainty: certainty as
      | "not_started"
      | "started"
      | "completed"
      | "failed"
      | "cancelled"
      | "waiting_for_approval",
    change_count: count === null ? null : Number(count),
  };
}

function lifecycleStatusV01(
  run: AutonomyRunRecord,
  event: NativeHostLifecycleEventV01,
): AutonomyRunRecord["status"] {
  if (isTerminalRunnerStatus(run.status)) {
    refuseV01("live_host_terminal_event_conflict", 409);
  }
  if (event.state === "paused") return "paused";
  if (event.state === "cancelling") return "cancelling";
  if (event.state === "waiting_for_approval") return "waiting_for_approval";
  if (event.state === "running") {
    if (run.status === "cancelling") {
      // Approval resolution during cancellation abandons the gate; it never
      // revives the exact turn to running.
      return "cancelling";
    }
    if (!["starting", "running", "waiting_for_approval"].includes(run.status)) {
      refuseV01("live_host_event_order_invalid", 409);
    }
    if (
      run.status === "waiting_for_approval" &&
      event.event_kind !== "approval_resolved"
    ) {
      // A late/duplicate turn-start observation cannot erase a pending gate.
      return "waiting_for_approval";
    }
    return "running";
  }
  if (event.state === "starting") {
    if (!["queued", "starting"].includes(run.status)) {
      refuseV01("live_host_event_order_invalid", 409);
    }
    return "starting";
  }
  return event.state;
}

// The same unanswered RPC can be timestamped again after reconnect. Keep
// the original deadline and require exact agreement on every authority field.
// The durable request residue is compared independently by the caller.
function reobservedApprovalV01(
  pending: PendingApprovalProjectionV01,
  incoming: NativeHostApprovalRequestV01,
  now: string,
): NativeHostApprovalRequestV01 {
  const { control_revision: _revision, decision_submitted: _submitted, ...original } = pending;
  const expiry = original.expires_at && parseStrictIsoTimestampV01(original.expires_at);
  if (!expiry || !incoming.expires_at || Date.parse(incoming.expires_at) < expiry ||
      Date.parse(incoming.issued_at) < Date.parse(original.issued_at) ||
      Math.max(Date.parse(now), Date.parse(incoming.issued_at)) >= expiry) {
    refuseV01("live_host_approval_expired", 409);
  }
  const observed = {
    ...incoming,
    issued_at: original.issued_at,
    expires_at: original.expires_at,
    host_item_ref: { ...incoming.host_item_ref, observed_at: original.host_item_ref.observed_at },
    host_request_ref: { ...incoming.host_request_ref, observed_at: original.host_request_ref.observed_at },
  };
  if (canonicalizeProtocolValueV01(observed) !== canonicalizeProtocolValueV01(original)) {
    refuseV01("live_host_approval_conflict", 409);
  }
  return original;
}

function validateApprovalV01(
  request: NativeHostRequestV01,
  approval: NativeHostApprovalRequestV01,
): void {
  const issuedAt = parseStrictIsoTimestampV01(approval.issued_at);
  const expiresAt = approval.expires_at
    ? parseStrictIsoTimestampV01(approval.expires_at)
    : null;
  const decisions = new Set(approval.available_decisions);
  if (
    approval.approval_version !== NATIVE_HOST_APPROVAL_VERSION_V01 ||
    !approval.approval_id.startsWith("native-host-approval:") ||
    approval.approval_id.length > 512 ||
    approval.workspace_id !== request.workspace_id ||
    approval.project_id !== request.project_id ||
    approval.run_id !== request.run_id ||
    approval.packet_id !== request.packet.packet_id ||
    approval.packet_fingerprint !== request.packet.integrity.fingerprint ||
    !/^sha256:[a-f0-9]{64}$/u.test(approval.idempotency_fingerprint) ||
    approval.repository_relative_paths.length > 128 ||
    approval.network_resources.length > 32 ||
    ![
      "command_execution",
      "file_change",
      "filesystem_permission",
      "network_permission",
    ].includes(approval.operation_class) ||
    issuedAt === null ||
    (approval.expires_at !== null &&
      (expiresAt === null || expiresAt <= issuedAt)) ||
    decisions.size !== approval.available_decisions.length ||
    decisions.size === 0 ||
    [...decisions].some(
      (decision) =>
        !["approve_once", "decline", "cancel_run"].includes(decision),
    ) ||
    (approval.requires_explicit_approval !== undefined && approval.requires_explicit_approval !== true) ||
    (approval.command_fingerprint !== null &&
      !/^sha256:[a-f0-9]{64}$/u.test(approval.command_fingerprint)) ||
    (approval.repository_envelope_classification !== undefined &&
      !["preauthorized", "approval_required", "refused", null].includes(
        approval.repository_envelope_classification,
      ))
  ) {
    refuseV01("live_host_approval_binding_invalid", 422);
  }
  for (const value of approval.repository_relative_paths) {
    if (canonicalizeRepositoryRelativePathV01(value) !== value) {
      refuseV01("live_host_approval_path_invalid", 422);
    }
  }
  if (
    approval.network_resources.some(
      (resource) => !isCanonicalNetworkResourceV01(resource),
    )
  ) {
    refuseV01("live_host_approval_network_scope_invalid", 422);
  }
  for (const ref of [
    approval.host_thread_ref,
    approval.host_turn_ref,
    approval.host_item_ref,
    approval.host_request_ref,
  ]) {
    validateHostRefV01(ref);
  }
  if (
    approval.host_thread_ref.ref_type !== "host_thread" ||
    approval.host_turn_ref.ref_type !== "host_turn" ||
    approval.host_item_ref.ref_type !== "host_item" ||
    approval.host_request_ref.ref_type !== "host_approval_request"
  ) {
    refuseV01("live_host_approval_ref_type_invalid", 422);
  }
  if (
    containsForbiddenMaterialV01(approval) ||
    canonicalizeProtocolValueV01(approval).length > 32 * 1024
  ) {
    refuseV01("live_host_approval_material_forbidden", 422);
  }
  assertPublicTextMaterialV01(
    {
      command_summary: approval.command_summary,
      resource_summary: approval.resource_summary,
      public_reason: approval.public_reason,
      public_risk_summary: approval.public_risk_summary,
      budget_impact: approval.budget_impact,
    },
    "live_host_approval_material_forbidden",
  );
}

function validateHostRefV01(ref: ExternalRefV01): void {
  if (
    validateExternalRefV01(ref).status !== "valid" ||
    ref.ref_version !== "external_ref.v0.1" ||
    ref.provider !== "codex" ||
    ref.host !== "app_server" ||
    typeof ref.external_id !== "string" ||
    ref.external_id.length === 0 ||
    ref.external_id.length > 512
  ) {
    refuseV01("live_host_ref_invalid", 422);
  }
}

function isCanonicalNetworkResourceV01(value: string): boolean {
  if (value.length === 0 || value.length > 512) return false;
  try {
    const parsed = new URL(value);
    return (
      ["http:", "https:"].includes(parsed.protocol) &&
      parsed.username === "" &&
      parsed.password === "" &&
      parsed.pathname === "/" &&
      parsed.search === "" &&
      parsed.hash === "" &&
      value === `${parsed.protocol}//${parsed.host.toLowerCase()}`
    );
  } catch {
    return false;
  }
}

function assertPublicTextMaterialV01(value: unknown, code: string): void {
  try {
    walkV01(value, (_key, candidate) => {
      if (typeof candidate === "string") {
        assertNativeHostPublicTextV01(candidate);
      }
    });
  } catch {
    refuseV01(code, 422);
  }
}

function hostBindingsFromRefsV01(
  refs: ExternalRefV01[],
): Record<string, ExternalRefV01> {
  const result: Record<string, ExternalRefV01> = {};
  for (const ref of refs) {
    if (ref.ref_type === "host_connection") result.host_connection_ref = ref;
    if (ref.ref_type === "host_thread") result.host_thread_ref = ref;
    if (ref.ref_type === "host_session") result.host_session_ref = ref;
    if (ref.ref_type === "host_turn") result.host_turn_ref = ref;
  }
  return result;
}

function hostRefBindingConflictV01(
  run: AutonomyRunRecord,
  refs: ExternalRefV01[],
): string | null {
  const bindings = [
    ["host_thread", "host_thread_ref", "live_host_thread_event_mismatch"],
    ["host_session", "host_session_ref", "live_host_session_event_mismatch"],
    ["host_turn", "host_turn_ref", "live_host_turn_event_mismatch"],
  ] as const;
  for (const [refType, metadataKey, reason] of bindings) {
    const incoming = refs.find((ref) => ref.ref_type === refType);
    const current = externalRefMetadataV01(run.metadata[metadataKey]);
    if (incoming && current && incoming.external_id !== current.external_id) {
      return reason;
    }
  }
  return null;
}

function assertApprovalHostBindingV01(
  run: AutonomyRunRecord,
  approval: NativeHostApprovalRequestV01,
): void {
  const thread = externalRefMetadataV01(run.metadata.host_thread_ref);
  const turn = externalRefMetadataV01(run.metadata.host_turn_ref);
  if (
    !thread ||
    !turn ||
    thread.external_id !== approval.host_thread_ref.external_id ||
    turn.external_id !== approval.host_turn_ref.external_id
  ) {
    refuseV01("live_host_approval_host_binding_mismatch", 409);
  }
}

function pauseRunForReconciliationInsideTransactionV01(
  db: Database.Database,
  run: AutonomyRunRecord,
  input: {
    observed_at: string;
    reason: string;
    message: string;
    payload: Record<string, unknown>;
  },
): void {
  if (!db.inTransaction) refuseV01("live_host_transaction_required", 500);
  const revision = numberMetadataV01(run.metadata.control_revision) + 1;
  updateAutonomyRunLedgerFields(
    run.run_id,
    {
      status: "paused",
      updated_at: input.observed_at,
      stop_reason: "native_host_reconciliation_required",
      metadata: {
        ...run.metadata,
        control_revision: revision,
        reconciliation_required: true,
        terminal_receipt_persisted: false,
        public_reason: input.reason,
      },
    },
    { db },
  );
  appendAutonomyRunLedgerEvent(
    buildAutonomyRunEventRecord({
      run_id: run.run_id,
      event_type: "run_reconciliation_required",
      status: "paused",
      message: input.message,
      payload: { ...input.payload, reason: input.reason, control_revision: revision },
      created_at: input.observed_at,
    }),
    { db },
  );
}

function resumeBindingFromRunV01(run: AutonomyRunRecord): NativeHostResumeBindingV01 {
  const thread = externalRefMetadataV01(run.metadata.host_thread_ref);
  const turn = externalRefMetadataV01(run.metadata.host_turn_ref);
  if (!thread || !turn) refuseV01("live_host_resume_binding_missing", 409);
  return {
    host_connection_ref: externalRefMetadataV01(run.metadata.host_connection_ref),
    host_thread_ref: thread,
    host_session_ref: externalRefMetadataV01(run.metadata.host_session_ref),
    host_turn_ref: turn,
    control_revision: numberMetadataV01(run.metadata.control_revision),
  };
}

function automationContextFromRunV01(
  run: AutonomyRunSummary,
): NativeHostAutomationContextV01 {
  const exact = nativeHostAutomationContextMetadataV01(
    run.metadata.automation_context,
  );
  if (exact) return exact;
  const policyRef = genericExternalRefMetadataV01(run.metadata.policy_ref);
  const grantRef = genericExternalRefMetadataV01(
    run.metadata.capability_grant_ref,
  );
  if (!policyRef || !grantRef) {
    refuseV01("live_host_automation_context_missing", 409);
  }
  const storedRevision = run.metadata.automation_control_revision;
  return {
    policy_ref: policyRef,
    capability_grant_ref: grantRef,
    control_revision:
      storedRevision === null
        ? null
        : Number.isSafeInteger(storedRevision)
          ? Number(storedRevision)
          : null,
    automatic_retry_allowed: false,
    scheduler_started: false,
  };
}

function nativeHostAutomationContextMetadataV01(
  value: unknown,
): NativeHostAutomationContextV01 | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Partial<NativeHostAutomationContextV01>;
  if (
    candidate.automatic_retry_allowed !== false ||
    candidate.scheduler_started !== false ||
    !genericExternalRefMetadataV01(candidate.policy_ref) ||
    !genericExternalRefMetadataV01(candidate.capability_grant_ref) ||
    !(
      candidate.control_revision === null ||
      (Number.isSafeInteger(candidate.control_revision) &&
        Number(candidate.control_revision) >= 0)
    )
  ) {
    return null;
  }
  if (
    candidate.bounded_cycle &&
    (candidate.bounded_cycle.profile !==
      "bounded_autohunt_review_needed.v0.1" ||
      candidate.bounded_cycle.attempt !== 1 ||
      typeof candidate.bounded_cycle.cycle_id !== "string" ||
      candidate.bounded_cycle.grant?.grant_version !==
        "bounded_automation_capability_grant.v0.1" ||
      !validateBoundedAutomationCapabilityGrantV01(
        candidate.bounded_cycle.grant,
      ) ||
      !candidate.bounded_cycle.cycle_id.startsWith("bounded-cycle:") ||
      candidate.capability_grant_ref?.external_id !==
        candidate.bounded_cycle.grant.grant_id ||
      candidate.capability_grant_ref.source_ref !==
        candidate.bounded_cycle.grant.grant_fingerprint)
  ) {
    return null;
  }
  return candidate as NativeHostAutomationContextV01;
}

function automationContextMatchesRunV01(
  run: AutonomyRunSummary,
  mode: NativeHostRunModeV01,
  automationContext: NativeHostAutomationContextV01 | null,
): boolean {
  if (mode === "interactive" || mode === "repository_attachment") {
    return automationContext === null;
  }
  if (!automationContext) return false;
  try {
    return (
      canonicalizeProtocolValueV01(automationContextFromRunV01(run)) ===
      canonicalizeProtocolValueV01(automationContext)
    );
  } catch {
    return false;
  }
}

function isRepositoryAttachmentRunV01(
  run: Pick<AutonomyRunSummary, "metadata">,
): boolean {
  return run.metadata.invocation_origin === "repository_attachment";
}

function assertRepositoryCancellationBindingV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_ref: string;
    attachment_id: string;
    expected_attachment_binding_fingerprint: string;
  },
  run: AutonomyRunRecord,
): void {
  if (!db.inTransaction) refuseV01("live_host_transaction_required", 500);
  const attachment = readRepositoryExecutionAttachmentV01(
    db,
    input.attachment_id,
  );
  if (
    !isRepositoryAttachmentRunV01(run) ||
    run.run_id !== input.run_ref ||
    run.metadata.workspace_id !== input.config.workspace_id ||
    run.metadata.project_id !== input.config.project_id ||
    run.metadata.repository_attachment_id !== input.attachment_id ||
    run.metadata.repository_attachment_binding_fingerprint !==
      input.expected_attachment_binding_fingerprint ||
    !attachment ||
    attachment.workspace_id !== input.config.workspace_id ||
    attachment.project_id !== input.config.project_id ||
    attachment.attachment_id !== input.attachment_id ||
    attachment.binding_fingerprint !==
      input.expected_attachment_binding_fingerprint ||
    attachment.lifecycle !== "consumed" ||
    attachment.consumed_run_id !== input.run_ref
  ) {
    refuseV01("live_host_repository_run_binding_mismatch", 409);
  }
}

function controllerOwnsRepositoryCancellationV01(
  controller: LiveRunControllerV01 | undefined,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_ref: string;
    attachment_id: string;
    expected_attachment_binding_fingerprint: string;
  },
  run: AutonomyRunRecord,
): boolean {
  if (
    !controller ||
    controller.completionSettled ||
    controller.runId !== run.run_id ||
    controller.mode !== "repository_attachment"
  ) {
    return false;
  }
  const request = controller.request;
  return Boolean(
    request &&
      request.workspace_id === input.config.workspace_id &&
      request.project_id === input.config.project_id &&
      request.run_id === input.run_ref &&
      request.repository_delegation_context?.attachment_id ===
        input.attachment_id &&
      request.repository_delegation_context.attachment_binding_fingerprint ===
        input.expected_attachment_binding_fingerprint,
  );
}

function classifyRepositoryResumeCancellationControllerV01(
  controller: LiveRunControllerV01 | undefined,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    run_ref: string;
    attachment_id: string;
    expected_attachment_binding_fingerprint: string;
  },
  run: AutonomyRunRecord,
  attempt: RepositoryManagedResumeAttemptV01,
  runtimeClaim: ReturnType<typeof readRepositoryManagedResumeRuntimeClaimV01>,
  cancellation: ReturnType<typeof readRepositoryManagedResumeCancellationV01>,
): "none" | "exact" | "mismatch" {
  if (!controller || controller.completionSettled) return "none";
  const request = controller.request;
  const resumeContext = request?.repository_resume_context;
  const exact = Boolean(
    runtimeClaim &&
      controller.runId === input.run_ref &&
      controller.runId === run.run_id &&
      controller.mode === "repository_attachment" &&
      controller.controllerGeneration === attempt.resumed_controller_generation &&
      (!cancellation ||
        cancellation.controller_generation ===
          attempt.resumed_controller_generation) &&
      controller.runtimeInstanceFingerprint ===
        runtimeClaim.runtime_instance_fingerprint &&
      controller.runtimeGenerationFingerprint ===
        runtimeClaim.runtime_generation_fingerprint &&
      runtimeClaim.attempt_fingerprint === attempt.attempt_fingerprint &&
      runtimeClaim.claim_lifecycle === "invocation_started" &&
      runtimeClaim.claim_revision ===
        numberMetadataV01(
          run.metadata.repository_resume_runtime_claim_revision,
        ) &&
      run.metadata.repository_resume_attempt_fingerprint ===
        attempt.attempt_fingerprint &&
      numberMetadataV01(run.metadata.controller_generation) ===
        attempt.resumed_controller_generation &&
      run.metadata.runtime_instance_fingerprint ===
        runtimeClaim.runtime_instance_fingerprint &&
      run.metadata.runtime_generation_fingerprint ===
        runtimeClaim.runtime_generation_fingerprint &&
      request?.workspace_id === input.config.workspace_id &&
      request.project_id === input.config.project_id &&
      request.run_id === input.run_ref &&
      request.repository_delegation_context?.attachment_id ===
        input.attachment_id &&
      request.repository_delegation_context.attachment_binding_fingerprint ===
        input.expected_attachment_binding_fingerprint &&
      resumeContext?.attempt_fingerprint === attempt.attempt_fingerprint &&
      resumeContext.checkpoint_fingerprint === attempt.checkpoint_fingerprint &&
      resumeContext.expected_state_fingerprint ===
        attempt.expected_state_fingerprint &&
      resumeContext.prior_controller_generation ===
        attempt.prior_controller_generation &&
      resumeContext.resumed_controller_generation ===
        attempt.resumed_controller_generation &&
      resumeContext.admitted_run_control_revision ===
        attempt.admitted_run_control_revision &&
      resumeContext.admitted_step_control_revision ===
        attempt.admitted_step_control_revision &&
      run.metadata.repository_resume_checkpoint_fingerprint ===
        attempt.checkpoint_fingerprint &&
      run.metadata.workspace_id === input.config.workspace_id &&
      run.metadata.project_id === input.config.project_id &&
      run.metadata.repository_attachment_id === input.attachment_id &&
      run.metadata.repository_attachment_binding_fingerprint ===
        input.expected_attachment_binding_fingerprint &&
      (!cancellation ||
        (cancellation.attempt_fingerprint === attempt.attempt_fingerprint &&
          cancellation.workspace_id === input.config.workspace_id &&
          cancellation.project_id === input.config.project_id &&
          cancellation.run_id === input.run_ref &&
          cancellation.attachment_id === input.attachment_id))
  );
  return exact ? "exact" : "mismatch";
}

function startMaterialMatchesRunV01(
  run: AutonomyRunSummary,
  mode: NativeHostRunModeV01,
  automationContext: NativeHostAutomationContextV01 | null,
  adapter: NativeHostAdapterV01,
): boolean {
  return (
    (run.metadata.invocation_origin === "policy_triggered"
      ? "policy_triggered"
      : run.metadata.invocation_origin === "repository_attachment"
        ? "repository_attachment"
        : "interactive") === mode &&
    automationContextMatchesRunV01(run, mode, automationContext) &&
    run.metadata.adapter_version === adapter.adapter_version &&
    run.metadata.capability_version === adapter.capability_version
  );
}

function exactPolicyGrantCoversV01(
  db: Database.Database,
  request: NativeHostRequestV01,
  approval: NativeHostApprovalRequestV01,
): boolean {
  if (approval.requires_explicit_approval || request.mode !== "policy_triggered" || !request.automation_context) return false;
  const grant = request.packet_capability_grant;
  if (!grant || grant.coverage !== "enforced") return false;
  const automationGrant = request.automation_context.capability_grant_ref;
  const grantIdentityMatches =
    grant.grant_external_ref?.external_id === automationGrant.external_id ||
    grant.grant_ref === automationGrant.external_id;
  if (!grantIdentityMatches) return false;
  const boundedGrant = request.automation_context.bounded_cycle?.grant;
  if (boundedGrant) {
    const persisted = readBoundedAutomationCapabilityGrantV01(db, {
      workspace_id: request.workspace_id,
      project_id: request.project_id,
      grant_id: boundedGrant.grant_id,
      grant_fingerprint: boundedGrant.grant_fingerprint,
    });
    if (
      canonicalizeProtocolValueV01(persisted) !==
        canonicalizeProtocolValueV01(boundedGrant) ||
      request.execution_grant_ref?.external_id !== boundedGrant.grant_id ||
      request.execution_grant_ref.source_ref !== boundedGrant.grant_fingerprint ||
      grant.grant_external_ref?.external_id !== boundedGrant.grant_id ||
      grant.grant_external_ref.source_ref !== boundedGrant.grant_fingerprint ||
      boundedGrant.host_execution_profile !== "deterministic_zero_model" ||
      boundedGrant.host_provider_egress !== "forbidden" ||
      boundedGrant.forbidden_capabilities.includes(
        `native_host_approval:${approval.operation_class}`,
      )
    ) {
      return false;
    }
    // The conservative v0.1 profile admits no approval-bearing native-host
    // operation. Generic command text cannot prove that external effects are
    // absent, and network permission is always denied.
    return false;
  }
  if (
    grant.expires_at &&
    Date.parse(grant.expires_at) <= Date.parse(approval.issued_at)
  ) {
    return false;
  }
  const capability = `native_host_approval:${approval.operation_class}`;
  if (
    !grant.allowed_capabilities.includes(capability) ||
    grant.forbidden_capabilities.includes(capability) ||
    !grant.resource_scope.includes(request.project_id)
  ) {
    return false;
  }
  const exactResources = [
    `project_root:${request.root_scope.root_fingerprint}`,
    ...approval.repository_relative_paths,
    ...approval.network_resources,
    ...(approval.command_fingerprint
      ? [`command:${approval.command_fingerprint}`]
      : approval.operation_class === "command_execution"
        ? ["command:unbound"]
        : []),
  ];
  return (
    approval.available_decisions.includes("approve_once") &&
    exactResources.every((resource) => grant.resource_scope.includes(resource))
  );
}

export function repositoryEnvelopeDecisionV01(
  request: NativeHostRequestV01,
  approval: NativeHostApprovalRequestV01,
): "approve" | "decline" | "defer" {
  if (request.mode !== "repository_attachment") return "defer";
  const context = request.repository_delegation_context;
  if (!context) return "decline";
  if (
    approval.operation_class === "network_permission" ||
    approval.repository_envelope_classification === "refused"
  ) {
    return "decline";
  }
  if (approval.requires_explicit_approval || approval.repository_envelope_classification !== "preauthorized") {
    return "defer";
  }
  const protectedPaths = context.protected_untracked_paths;
  if (approval.operation_class === "command_execution") {
    return protectedPaths.length === 0 ? "approve" : "defer";
  }
  if (
    approval.operation_class !== "file_change" &&
    approval.operation_class !== "filesystem_permission"
  ) {
    return "defer";
  }
  if (protectedPaths.length === 0) return "approve";
  if (approval.repository_relative_paths.length === 0) return "defer";
  const coversProtectedPath = approval.repository_relative_paths.some((scope) =>
    scope === "." || protectedPaths.some(
      (protectedPath) =>
        protectedPath === scope || protectedPath.startsWith(`${scope}/`),
    ),
  );
  return coversProtectedPath ? "defer" : "approve";
}

function projectionFromRunV01(
  run: AutonomyRunSummary,
): LiveNativeHostRunProjectionV01 {
  const pending = pendingApprovalFromMetadataV01(run.metadata.pending_approval);
  const reason = stringMetadataV01(run.metadata.public_reason) ?? run.stop_reason;
  const explicitlyUnavailable =
    run.status === "blocked" &&
    typeof run.metadata.host_outcome === "string" &&
    run.metadata.host_outcome === "unavailable";
  const capabilityConfirmed =
    typeof run.metadata.host_cli_version === "string";
  const unavailable =
    explicitlyUnavailable ||
    ((!capabilityConfirmed && run.status === "failed") ||
      (!capabilityConfirmed && run.status === "blocked"));
  return {
    service_version: LIVE_NATIVE_HOST_RUN_SERVICE_VERSION_V01,
    status: publicStatusV01(run.status),
    run_ref: run.run_id,
    mode:
      run.metadata.invocation_origin === "policy_triggered"
        ? "policy_triggered"
        : run.metadata.invocation_origin === "repository_attachment"
          ? "repository_attachment"
        : "interactive",
    control_revision: numberMetadataV01(run.metadata.control_revision),
    reconciliation_required: run.metadata.reconciliation_required === true,
    public_reason: reason,
    capability: {
      status: unavailable
        ? "unavailable"
        : run.status === "paused"
          ? "disconnected"
          : ["queued", "starting"].includes(run.status)
            ? "checking"
            : "available",
      adapter_version: stringMetadataV01(run.metadata.adapter_version),
      capability_version: stringMetadataV01(run.metadata.capability_version),
      cli_version: stringMetadataV01(run.metadata.host_cli_version),
      public_reason: unavailable ? reason ?? "codex_capability_unavailable" : null,
    },
    pending_approval: pending && (run.metadata.interactive_owner == null || run.status === "waiting_for_approval")
      ? {
          approval_ref: pending.approval_id,
          operation_class: pending.operation_class,
          resource_summary: pending.resource_summary,
          public_reason: pending.public_reason,
          public_risk_summary: pending.public_risk_summary,
          command_summary: pending.command_summary,
          repository_relative_paths: pending.repository_relative_paths,
          network_resources: pending.network_resources,
          available_decisions: pending.available_decisions,
          expires_at: pending.expires_at,
          control_revision: pending.control_revision,
          decision_submitted: pending.decision_submitted,
        }
      : null,
    receipt:
      typeof run.metadata.run_receipt_id === "string" &&
      typeof run.metadata.run_receipt_fingerprint === "string"
        ? {
            receipt_ref: run.metadata.run_receipt_id,
            receipt_fingerprint: run.metadata.run_receipt_fingerprint,
            outcome: stringMetadataV01(run.metadata.host_outcome),
          }
        : null,
    packet_copy_actions: 0,
    handoff_paste_actions: 0,
    result_paste_actions: 0,
    internal_id_entry_actions: 0,
    semantic_authority_granted: false,
  };
}

function idleProjectionV01(): LiveNativeHostRunProjectionV01 {
  return {
    service_version: LIVE_NATIVE_HOST_RUN_SERVICE_VERSION_V01,
    status: "idle",
    run_ref: null,
    mode: null,
    control_revision: 0,
    reconciliation_required: false,
    public_reason: null,
    capability: {
      status: "not_checked",
      adapter_version: null,
      capability_version: null,
      cli_version: null,
      public_reason: null,
    },
    pending_approval: null,
    receipt: null,
    packet_copy_actions: 0,
    handoff_paste_actions: 0,
    result_paste_actions: 0,
    internal_id_entry_actions: 0,
    semantic_authority_granted: false,
  };
}

function publicStatusV01(
  status: AutonomyRunRecord["status"],
): LiveNativeHostRunProjectionV01["status"] {
  if (
    [
      "queued",
      "starting",
      "running",
      "waiting_for_approval",
      "cancelling",
      "paused",
      "blocked",
      "completed",
      "failed",
      "cancelled",
      "timed_out",
    ].includes(status)
  ) {
    return status as LiveNativeHostRunProjectionV01["status"];
  }
  return status === "needs_review" ? "completed" : "failed";
}

function pendingApprovalFromMetadataV01(
  value: unknown,
): PendingApprovalProjectionV01 | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as PendingApprovalProjectionV01;
  return (
    candidate.approval_version === "native_host_approval.v0.1" &&
    typeof candidate.approval_id === "string" &&
    typeof candidate.control_revision === "number" &&
    Array.isArray(candidate.available_decisions)
  )
    ? candidate
    : null;
}

function approvalDecisionsFromMetadataV01(
  value: unknown,
): NativeHostApprovalDecisionV01[] {
  return Array.isArray(value)
    ? value.filter(
        (entry): entry is NativeHostApprovalDecisionV01 =>
          Boolean(entry) &&
          typeof entry === "object" &&
          typeof entry.approval_id === "string" &&
          typeof entry.idempotency_fingerprint === "string" &&
          typeof entry.decision === "string",
      )
    : [];
}

function eventFingerprintsFromMetadataV01(
  value: unknown,
): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, fingerprint]) =>
        key.startsWith("native-host-event:") &&
        typeof fingerprint === "string" &&
        /^sha256:[a-f0-9]{64}$/u.test(fingerprint),
    ),
  );
}

function externalRefMetadataV01(value: unknown): ExternalRefV01 | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const ref = value as ExternalRefV01;
  try {
    validateHostRefV01(ref);
    return ref;
  } catch {
    return null;
  }
}

function genericExternalRefMetadataV01(value: unknown): ExternalRefV01 | null {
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

function numberMetadataV01(value: unknown): number {
  return Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0;
}

function stringMetadataV01(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function boundedVersionMetadataV01(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 160 ||
    !/^[a-zA-Z0-9._+ /-]+$/u.test(value) ||
    /(?:^|\s)\//u.test(value) ||
    value.includes("//")
  ) {
    refuseV01("live_host_capability_version_invalid", 422);
  }
  return value;
}

function containsForbiddenMaterialV01(value: unknown): boolean {
  let forbidden = false;
  walkV01(value, (key, candidate) => {
    if (
      /^(?:raw_)?(?:prompt|transcript|hidden_reasoning|reasoning|provider_payload|stdout|stderr|environment|credential|token|secret|api_key)$/iu.test(
        key,
      ) &&
      candidate !== false &&
      candidate !== null
    ) {
      forbidden = true;
    }
  });
  return forbidden;
}

function walkV01(
  value: unknown,
  visit: (key: string, value: unknown) => void,
  key = "",
): void {
  visit(key, value);
  if (Array.isArray(value)) {
    for (const entry of value) walkV01(entry, visit, key);
  } else if (value && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value)) {
      walkV01(child, visit, childKey);
    }
  }
}

function projectKeyV01(config: VNextLocalOperatorPilotConfigV01): string {
  return `${config.workspace_id}\u0000${config.project_id}`;
}

interface DeferredV01<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

function deferredV01<T>(): DeferredV01<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function refuseV01(code: string, status = 400): never {
  throw new LiveNativeHostRunServiceErrorV01(code, status);
}
