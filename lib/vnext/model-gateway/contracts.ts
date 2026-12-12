import type { ProjectSelectionRevision } from "@/lib/vnext/project-selection";
import type { StateEntry } from "@/lib/db";
import type { buildStateBrief } from "@/lib/state/brief";
import type { ValidatedProposal } from "@/lib/observe/proposal-contract";
import type {
  TemporalInterpretationPreview,
  TemporalPreviewContext,
} from "@/lib/temporal-interpretation/types";
import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import type {
  StrategicAdvantageTransferModelInputV01,
  StrategicAdvantageTransferModelOutputV01,
} from "@/types/vnext/strategic-advantage-transfer";
import type {
  GuideBriefInterpretationModelInputV01,
  GuideBriefInterpretationModelOutputV01,
} from "@/types/vnext/guide-brief-interpretation";
import type {
  GovernedActorLabLiveModelInputV01,
  GovernedActorLabLiveModelOutputV01,
} from "@/types/vnext/governed-actor-lab-live";
import type {
  OperationalReentryMatchedCohortModelInputV01,
  OperationalReentryMatchedCohortModelOutputV01,
} from "@/types/vnext/operational-reentry-matched-cohort";
import type {
  OperationalReentryMatchedCohortModelInputV02,
  OperationalReentryMatchedCohortModelOutputV02,
} from "@/types/vnext/operational-reentry-matched-cohort-v0-2";
import type {
  OperationalReentryMatchedCohortModelInputV03,
  OperationalReentryMatchedCohortModelOutputV03,
} from "@/types/vnext/operational-reentry-matched-cohort-v0-3";
import type {
  OperationalReentryMatchedCohortInvocationV04,
  OperationalReentryMatchedCohortModelOutputV04,
} from "@/types/vnext/operational-reentry-matched-cohort-v0-4";
import type {
  OperationalReentryStaleResetCrossCaseInvocationV01,
  OperationalReentryStaleResetCrossCaseModelOutputV01,
} from "@/types/vnext/operational-reentry-stale-reset-cross-case-replication";
import type {
  ModelGatewayCostBudgetV01,
  ModelInvocationReceiptUsageV02,
  ModelInvocationReceiptV02,
} from "@/types/vnext/model-invocation-receipt";
import type { ModelProviderRejectionObservationV01 } from "@/lib/vnext/model-gateway/provider-rejection-observation";
import type { ModelProviderResponseInvalidObservationV01 } from "@/lib/vnext/model-gateway/provider-response-invalid-observation";
import type { ModelTransportFailureObservationV01 } from "@/lib/vnext/model-gateway/transport-failure-observation";
export {
  MODEL_GATEWAY_EGRESS_POLICY_VERSION_V01,
  MODEL_INVOCATION_RECEIPT_VERSION_V02,
} from "@/types/vnext/model-invocation-receipt";
export type { ModelInvocationReceiptV02 } from "@/types/vnext/model-invocation-receipt";

export const MODEL_GATEWAY_VERSION_V01 = "model_gateway.v0.1" as const;
export const MODEL_INVOCATION_ENVELOPE_VERSION_V01 =
  "model_invocation_envelope.v0.1" as const;

export const OBSERVE_MODEL_GATEWAY_PURPOSE_V01 =
  "observe_delta_compile" as const;
export const PLANNER_MESSAGE_MAX_BYTES_V01 = 8_192;
export const PLANNER_MODEL_GATEWAY_PURPOSE_V01 = "planner_plan" as const;
/** Public, non-invocable configuration projection. The Gateway validates it
 * against its adapter-owned route; callers do not own provider configuration. */
export interface PlannerModelExecutionConfigurationV01 {
  configuration_version: string; provider: string; model: string;
  reasoning: { effort: "low"; mode: "standard" };
  store: false; previous_response_id: null; service_tier: null;
}
export const TEMPORAL_MODEL_GATEWAY_PURPOSE_V01 =
  "temporal_interpretation" as const;
export const STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01 =
  "strategic_advantage_transfer" as const;
export const GUIDE_BRIEF_INTERPRETATION_MODEL_GATEWAY_PURPOSE_V01 =
  "guidebrief_interpretation" as const;
export const GOVERNED_ACTOR_LAB_MODEL_GATEWAY_PURPOSE_V01 =
  "governed_actor_lab" as const;
export const OPERATIONAL_REENTRY_MATCHED_COHORT_MODEL_GATEWAY_PURPOSE_V01 =
  "operational_reentry_matched_cohort" as const;
export const OPERATIONAL_REENTRY_MATCHED_COHORT_V02_MODEL_GATEWAY_PURPOSE_V01 =
  "operational_reentry_matched_cohort_v02" as const;
export const OPERATIONAL_REENTRY_MATCHED_COHORT_V03_MODEL_GATEWAY_PURPOSE_V01 =
  "operational_reentry_matched_cohort_v03" as const;
export const OPERATIONAL_REENTRY_MATCHED_COHORT_V04_MODEL_GATEWAY_PURPOSE_V01 =
  "operational_reentry_matched_cohort_v04" as const;
export const OPERATIONAL_REENTRY_STALE_RESET_CROSS_CASE_REPLICATION_MODEL_GATEWAY_PURPOSE_V01 =
  "operational_reentry_stale_reset_cross_case_replication_v01" as const;
export const MODEL_GATEWAY_PURPOSES_V01 = [
  OBSERVE_MODEL_GATEWAY_PURPOSE_V01,
  PLANNER_MODEL_GATEWAY_PURPOSE_V01,
  TEMPORAL_MODEL_GATEWAY_PURPOSE_V01,
  STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01,
  GUIDE_BRIEF_INTERPRETATION_MODEL_GATEWAY_PURPOSE_V01,
  GOVERNED_ACTOR_LAB_MODEL_GATEWAY_PURPOSE_V01,
  OPERATIONAL_REENTRY_MATCHED_COHORT_MODEL_GATEWAY_PURPOSE_V01,
  OPERATIONAL_REENTRY_MATCHED_COHORT_V02_MODEL_GATEWAY_PURPOSE_V01,
  OPERATIONAL_REENTRY_MATCHED_COHORT_V03_MODEL_GATEWAY_PURPOSE_V01,
  OPERATIONAL_REENTRY_MATCHED_COHORT_V04_MODEL_GATEWAY_PURPOSE_V01,
  OPERATIONAL_REENTRY_STALE_RESET_CROSS_CASE_REPLICATION_MODEL_GATEWAY_PURPOSE_V01,
] as const;

export type ModelGatewayPurposeV01 =
  (typeof MODEL_GATEWAY_PURPOSES_V01)[number];

export const MODEL_GATEWAY_FAILURE_CODES_V01 = [
  "model_gateway_invalid_envelope",
  "model_gateway_scope_refused",
  "model_gateway_policy_refused",
  "model_gateway_budget_refused",
  "model_gateway_egress_refused",
  "model_gateway_cancelled",
  "model_gateway_timeout",
  "model_gateway_deterministic_failed",
  "model_gateway_provider_rejected",
  "model_gateway_provider_response_invalid",
  "model_gateway_transport_failed",
] as const;

export type ModelGatewayFailureCodeV01 =
  (typeof MODEL_GATEWAY_FAILURE_CODES_V01)[number];

export type ModelGatewayDataClassificationV01 =
  | "public_safe"
  | "private"
  | "local_only"
  | "secret";

export type ModelGatewayExecutionModeV01 = "live" | "deterministic";

export type ModelGatewayPolicyInputV01 =
  | {
      invocation_origin: "interactive";
      expected_active_project_id: string;
      expected_active_selection_revision: ProjectSelectionRevision;
    }
  | {
      invocation_origin: "policy_triggered";
      automation_control_revision: number;
      work_id: string;
      run_id: string;
      grant_id: string;
      grant_fingerprint: string;
    };

export interface ModelGatewayBudgetV01 {
  max_input_bytes: number;
  max_output_tokens: number;
  max_provider_calls: 0 | 1;
  cost_budget?: ModelGatewayCostBudgetV01;
}

interface ModelInvocationEnvelopeBaseV01 {
  envelope_version: typeof MODEL_INVOCATION_ENVELOPE_VERSION_V01;
  invocation_id: string;
  workspace_id: string;
  project_id: string;
  data_classification: ModelGatewayDataClassificationV01;
  provenance_refs: string[];
  privacy: {
    provider_egress: "allow" | "deny";
    retention_class: "none";
  };
  budget: ModelGatewayBudgetV01;
  timeout_ms: number;
  cancellation: {
    signal: AbortSignal;
  };
  execution_mode: ModelGatewayExecutionModeV01;
  policy: ModelGatewayPolicyInputV01;
  project_root?: {
    path_flavor: "posix" | "win32";
    normalized_path: string;
  };
  /** Transport-only trace identity. Runtime validation permits this only for
   * matched-cohort purposes. */
  provider_request_trace_id?: string;
}

export interface ObserveModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof OBSERVE_MODEL_GATEWAY_PURPOSE_V01;
  input: {
    input_kind: typeof OBSERVE_MODEL_GATEWAY_PURPOSE_V01;
    message: string;
    current_state: StateEntry[];
  };
}

export type PlannerStateBriefV01 = ReturnType<typeof buildStateBrief>;

export interface PlannerModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof PLANNER_MODEL_GATEWAY_PURPOSE_V01;
  input: {
    input_kind: typeof PLANNER_MODEL_GATEWAY_PURPOSE_V01;
    message: string;
    brief: PlannerStateBriefV01;
  };
}

export interface TemporalModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof TEMPORAL_MODEL_GATEWAY_PURPOSE_V01;
  input: {
    input_kind: typeof TEMPORAL_MODEL_GATEWAY_PURPOSE_V01;
    context: TemporalPreviewContext;
  };
}

export interface StrategicAdvantageTransferModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01;
  input: StrategicAdvantageTransferModelInputV01;
}

export interface GuideBriefInterpretationModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof GUIDE_BRIEF_INTERPRETATION_MODEL_GATEWAY_PURPOSE_V01;
  input: GuideBriefInterpretationModelInputV01;
}

export interface GovernedActorLabModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof GOVERNED_ACTOR_LAB_MODEL_GATEWAY_PURPOSE_V01;
  input: GovernedActorLabLiveModelInputV01;
}

export interface OperationalReentryMatchedCohortModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_MODEL_GATEWAY_PURPOSE_V01;
  provider_request_trace_id: string;
  input: OperationalReentryMatchedCohortModelInputV01;
}

export interface OperationalReentryMatchedCohortModelInvocationEnvelopeV02
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_V02_MODEL_GATEWAY_PURPOSE_V01;
  provider_request_trace_id: string;
  input: OperationalReentryMatchedCohortModelInputV02;
}

export interface OperationalReentryMatchedCohortModelInvocationEnvelopeV03
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_V03_MODEL_GATEWAY_PURPOSE_V01;
  provider_request_trace_id: string;
  input: OperationalReentryMatchedCohortModelInputV03;
}

export interface OperationalReentryMatchedCohortModelInvocationEnvelopeV04
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_V04_MODEL_GATEWAY_PURPOSE_V01;
  provider_request_trace_id: string;
  input: OperationalReentryMatchedCohortInvocationV04;
}

export interface OperationalReentryStaleResetCrossCaseModelInvocationEnvelopeV01
  extends ModelInvocationEnvelopeBaseV01 {
  purpose: typeof OPERATIONAL_REENTRY_STALE_RESET_CROSS_CASE_REPLICATION_MODEL_GATEWAY_PURPOSE_V01;
  provider_request_trace_id: string;
  input: OperationalReentryStaleResetCrossCaseInvocationV01;
}

export type ModelInvocationEnvelopeV01 =
  | ObserveModelInvocationEnvelopeV01
  | PlannerModelInvocationEnvelopeV01
  | TemporalModelInvocationEnvelopeV01
  | StrategicAdvantageTransferModelInvocationEnvelopeV01
  | GuideBriefInterpretationModelInvocationEnvelopeV01
  | GovernedActorLabModelInvocationEnvelopeV01
  | OperationalReentryMatchedCohortModelInvocationEnvelopeV01
  | OperationalReentryMatchedCohortModelInvocationEnvelopeV02
  | OperationalReentryMatchedCohortModelInvocationEnvelopeV03
  | OperationalReentryMatchedCohortModelInvocationEnvelopeV04
  | OperationalReentryStaleResetCrossCaseModelInvocationEnvelopeV01;

export interface ModelGatewayPolicyAuthorizationV01 {
  workspace_id: string;
  project_id: string;
  work_id: string;
  run_id: string;
  automation_control_revision: number;
  grant_lineage_ref: ExternalRefV01;
  automation_control_lineage_ref: ExternalRefV01;
}

export type ModelGatewayNormalizedUsageV01 = ModelInvocationReceiptUsageV02;

export type PlannerRecommendationV01 = {
  title: string;
  rationale: string;
  tool_name: string | null;
  priority: "now" | "next" | "later";
  grounded_state_keys: string[];
};

export interface ObserveModelGatewayResultV01 {
  compiler: "openai" | "mock";
  proposals: ValidatedProposal[];
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface PlannerModelGatewayResultV01 {
  planner: "openai" | "mock";
  recommendations: PlannerRecommendationV01[];
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface TemporalModelGatewayResultV01 {
  generator: "openai" | "mock" | "mock_fallback";
  model: string | null;
  preview: TemporalInterpretationPreview;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface StrategicAdvantageTransferModelGatewayResultV01 {
  generator: "openai";
  output: StrategicAdvantageTransferModelOutputV01;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface GuideBriefInterpretationModelGatewayResultV01 {
  interpreter: "openai" | "unavailable";
  output: GuideBriefInterpretationModelOutputV01;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface GovernedActorLabModelGatewayResultV01 {
  generator: "openai";
  output: GovernedActorLabLiveModelOutputV01;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface OperationalReentryMatchedCohortModelGatewayResultV01 {
  generator: "openai";
  output: OperationalReentryMatchedCohortModelOutputV01;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface OperationalReentryMatchedCohortModelGatewayResultV02 {
  generator: "openai";
  output: OperationalReentryMatchedCohortModelOutputV02;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface OperationalReentryMatchedCohortModelGatewayResultV03 {
  generator: "openai";
  output: OperationalReentryMatchedCohortModelOutputV03;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface OperationalReentryMatchedCohortModelGatewayResultV04 {
  generator: "openai";
  output: OperationalReentryMatchedCohortModelOutputV04;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export interface OperationalReentryStaleResetCrossCaseModelGatewayResultV01 {
  generator: "openai";
  output: OperationalReentryStaleResetCrossCaseModelOutputV01;
  model_invocation_receipt: ModelInvocationReceiptV02;
}

export type ModelAdapterInputV01 =
  | ({ canonical_project_id: string } & ObserveModelInvocationEnvelopeV01["input"])
  | ({ canonical_project_id: string } & PlannerModelInvocationEnvelopeV01["input"])
  | ({ canonical_project_id: string } & TemporalModelInvocationEnvelopeV01["input"])
  | ({ canonical_project_id: string } & StrategicAdvantageTransferModelInvocationEnvelopeV01["input"])
  | ({ canonical_project_id: string } & GuideBriefInterpretationModelInvocationEnvelopeV01["input"])
  | ({ canonical_project_id: string } & GovernedActorLabModelInvocationEnvelopeV01["input"])
  | ({ canonical_project_id: string } & OperationalReentryMatchedCohortModelInvocationEnvelopeV01["input"])
  | ({ canonical_project_id: string } & OperationalReentryMatchedCohortModelInvocationEnvelopeV02["input"])
  | ({ canonical_project_id: string } & OperationalReentryMatchedCohortModelInvocationEnvelopeV03["input"])
  | ({ canonical_project_id: string } & OperationalReentryMatchedCohortModelInvocationEnvelopeV04["input"])
  | ({ canonical_project_id: string } & OperationalReentryStaleResetCrossCaseModelInvocationEnvelopeV01["input"]);

export interface ModelAdapterLifecycleV01 {
  signal: AbortSignal;
  budget: ModelGatewayBudgetV01;
  retention_class: "none";
  provider_request_trace_id?: string;
  mark_egress_attempted(): void;
  report_input_bytes(bytes: number): void;
}

export type ModelAdapterInvocationResultV01 =
  | {
      purpose: typeof OBSERVE_MODEL_GATEWAY_PURPOSE_V01;
      proposals: ValidatedProposal[];
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof PLANNER_MODEL_GATEWAY_PURPOSE_V01;
      recommendations: PlannerRecommendationV01[];
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof TEMPORAL_MODEL_GATEWAY_PURPOSE_V01;
      preview: TemporalInterpretationPreview;
      model_identifier: string;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01;
      output: StrategicAdvantageTransferModelOutputV01;
      model_identifier: string;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof GUIDE_BRIEF_INTERPRETATION_MODEL_GATEWAY_PURPOSE_V01;
      output: GuideBriefInterpretationModelOutputV01;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof GOVERNED_ACTOR_LAB_MODEL_GATEWAY_PURPOSE_V01;
      output: GovernedActorLabLiveModelOutputV01;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_MODEL_GATEWAY_PURPOSE_V01;
      output: OperationalReentryMatchedCohortModelOutputV01;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_V02_MODEL_GATEWAY_PURPOSE_V01;
      output: OperationalReentryMatchedCohortModelOutputV02;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_V03_MODEL_GATEWAY_PURPOSE_V01;
      output: OperationalReentryMatchedCohortModelOutputV03;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof OPERATIONAL_REENTRY_MATCHED_COHORT_V04_MODEL_GATEWAY_PURPOSE_V01;
      output: OperationalReentryMatchedCohortModelOutputV04;
      usage: ModelGatewayNormalizedUsageV01 | null;
    }
  | {
      purpose: typeof OPERATIONAL_REENTRY_STALE_RESET_CROSS_CASE_REPLICATION_MODEL_GATEWAY_PURPOSE_V01;
      output: OperationalReentryStaleResetCrossCaseModelOutputV01;
      usage: ModelGatewayNormalizedUsageV01 | null;
    };

export interface ModelAdapterImplementationV01 {
  implementation_id: string;
  implementation_version: string;
}

export interface ModelAdapterSessionV01 extends ModelAdapterImplementationV01 {
  purpose: ModelGatewayPurposeV01;
  provider_ref: ExternalRefV01;
  model_ref: ExternalRefV01;
  invoke(
    input: ModelAdapterInputV01,
    lifecycle: ModelAdapterLifecycleV01,
  ): Promise<ModelAdapterInvocationResultV01>;
}

export interface ModelAdapterV01 {
  describe(purpose: ModelGatewayPurposeV01): ModelAdapterImplementationV01;
  prepare(
    purpose: ModelGatewayPurposeV01,
    signal: AbortSignal,
  ): Promise<ModelAdapterSessionV01 | null>;
}

export type ModelGatewayAdapterFailureCodeV01 =
  | "adapter_provider_rejected"
  | "adapter_response_invalid"
  | "adapter_transport_failed";

export class ModelGatewayAdapterFailureV01 extends Error {
  constructor(
    readonly code: ModelGatewayAdapterFailureCodeV01,
    readonly provider_rejection_observation: ModelProviderRejectionObservationV01 | null = null,
    readonly provider_response_invalid_observation: ModelProviderResponseInvalidObservationV01 | null = null,
    readonly transport_failure_observation: ModelTransportFailureObservationV01 | null = null,
    /** A received response may be incomplete; no normalized answer is implied. */
    readonly received_result: { usage: ModelGatewayNormalizedUsageV01 | null } | null = null,
  ) {
    super("Model adapter invocation failed.");
    this.name = "ModelGatewayAdapterFailureV01";
  }
}

export class ModelGatewayInvocationErrorV01 extends Error {
  constructor(
    readonly code: ModelGatewayFailureCodeV01,
    readonly receipt: ModelInvocationReceiptV02 | null = null,
    readonly provider_rejection_observation: ModelProviderRejectionObservationV01 | null = null,
    readonly provider_response_invalid_observation: ModelProviderResponseInvalidObservationV01 | null = null,
    /** An adapter received a response or returned a normalized result, later
     * refused. Only bounded reported usage survives, never output or cost. */
    readonly received_result: { usage: ModelGatewayNormalizedUsageV01 | null } | null = null,
    readonly transport_failure_observation: ModelTransportFailureObservationV01 | null = null,
  ) {
    super("Model gateway invocation failed.");
    this.name = "ModelGatewayInvocationErrorV01";
  }
}

export function isModelGatewayInvocationErrorV01(
  value: unknown,
): value is ModelGatewayInvocationErrorV01 {
  if (value instanceof ModelGatewayInvocationErrorV01) return true;
  if (
    !(value instanceof Error) ||
    value.name !== "ModelGatewayInvocationErrorV01" ||
    !("code" in value) ||
    !("receipt" in value) ||
    !MODEL_GATEWAY_FAILURE_CODES_V01.includes(
      value.code as ModelGatewayFailureCodeV01,
    )
  ) {
    return false;
  }
  return (
    value.receipt === null ||
    (typeof value.receipt === "object" &&
      value.receipt !== null &&
      "receipt_version" in value.receipt &&
      value.receipt.receipt_version === "model_invocation_receipt.v0.2")
  );
}
