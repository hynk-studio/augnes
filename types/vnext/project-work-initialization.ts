import type { ProjectSelectionRevision } from "@/lib/vnext/project-selection";
import type { ProspectiveDecisionCriteria } from "@/lib/vnext/prospective-agenda";
import type { TaskContextPacketSelectedEntryV01, TaskContextPacketV01 } from "./task-context-packet";
import type { ProjectWorkRevisionEligibilityV01 } from "./project-work-revision";
import type { RunReceiptExecutionStatusV01, RunReceiptVerificationStatusV01 } from "./run-receipt";

// Shared leaf identity: safe for both task normalization and runtime owners.
export const AUTHORED_SUCCESSOR_TASK_V01 = "augnes.authored-successor-task.v0.1" as const;
export const AUTHORED_SUCCESSOR_CONTEXT_V01 = "augnes.authored-successor-context.v0.1" as const;
export const AUTHORED_SUCCESSOR_REVALIDATION_V01 = "augnes.authored-successor-revalidation.v0.1" as const;
export const DURABLE_AUTHORED_WORK_V01 = "augnes.durable-authored-work.v0.1" as const;

export const PROJECT_WORK_INITIALIZATION_VERSION_V01 =
  "project_work_initialization.v0.1" as const;

export const INITIAL_PROJECT_WORK_LIMITS_V01 = Object.freeze({
  goal_characters: 2_000,
  success_criteria: 12,
  success_criterion_characters: 500,
  non_goals: 12,
  non_goal_characters: 500,
  definition_bytes: 12_000,
});

export type ProjectWorkInitializationStateV01 =
  | "not_defined"
  | "defined_successor_work"
  | "defined_preparation_work"
  | "defined_initial_work"
  | "defined_revised_work"
  | "defined_new_task"
  | "defined_transition_work"
  | "defined_operational_continuation_work"
  | "existing_history_without_current_packet"
  | "unavailable";

export interface ProjectWorkDefinitionV01 {
  goal: string;
  success_criteria: string[];
  non_goals: string[];
}

export interface ProjectWorkInitializationV01 {
  initialization_version: typeof PROJECT_WORK_INITIALIZATION_VERSION_V01;
  workspace_id: string;
  project_id: string;
  state: ProjectWorkInitializationStateV01;
  /**
   * Additive diagnostic detail within v0.1. Consumers must fail closed from
   * state and explicit eligibility when they do not recognize a reason.
   */
  reason:
    | "zero_durable_work_history"
    | "current_successor_packet"
    | "current_preparation_packet"
    | "current_initial_packet"
    | "current_revision_packet"
    | "current_new_task_packet"
    | "current_transition_packet"
    | "current_operational_continuation_packet"
    | "multiple_current_packet_candidates"
    | "malformed_packet_record"
    | "invalid_revision_lineage"
    | "invalid_semantic_transition_lineage"
    | "invalid_operational_continuation_lineage"
    | "invalid_packet_lineage"
    | "superseded_work_without_current_packet"
    | "durable_history_without_current_packet"
    | "project_unavailable"
    | "root_unavailable"
    | "source_unavailable";
  project_work_binding?: string | null;
  active_project_id: string | null;
  active_selection_revision: ProjectSelectionRevision | null;
  current_work: ProjectWorkDefinitionV01 | null;
  selected_source_context?: TaskContextPacketSelectedEntryV01[];
  /** Conditional methods from the authenticated work review at its read-time cutoff. */
  decision_criteria?: ProspectiveDecisionCriteria;
  /** Read-only clock and method evidence frozen at the selected packet's generation. */
  temporal_condition_preview?: import("@/lib/temporal-interpretation/prospective-conditions").ProspectiveConditionPreview;
  /** Reconstructed task boundary, including after ordinary revisions of the new task. */
  previous_preparation?: { goal: string; packet_fingerprint: string; marked_complete: false };
  /** Historical basis of the original result-linked preparation, even after same-task edits. */
  prepared_from_result?: {
    goal: string;
    receipt_id: string;
    recorded_at: string;
    execution_status: RunReceiptExecutionStatusV01;
    verification_status: RunReceiptVerificationStatusV01;
    prepared_at: string;
    omitted_sources: { source_binding: string; source: string; reason: string }[];
  };
  current_packet: null | {
    packet_id: string;
    packet_fingerprint: string;
    generated_at: string;
    expires_at?: string | null;
    lineage_kind:
      | "initial_user_defined"
      | "pre_execution_user_revision"
      | "pre_execution_new_task"
      | "authored_successor_task"
      | "bounded_preparation"
      | "stateless_review_replacement"
      | "stateless_review_terminal_successor"
      | "semantic_transition"
      | "source_linked_operational_continuation";
  };
  mutation_eligible: boolean;
  revision_eligibility: ProjectWorkRevisionEligibilityV01;
  projection_only: true;
  semantic_authority_granted: false;
  execution_authority_granted: false;
}

export interface DefineInitialProjectWorkRequestV01 {
  handoff?: { snapshot: import("@/lib/vnext/work-handoff").WorkHandoff; expected_root_fingerprint: string; expected_direction_ref: string | null };
  action: "define_initial_project_work";
  workspace_id: string;
  project_id: string;
  expected_project_work_binding?: string;
  expected_active_project_id: string;
  expected_active_selection_revision: ProjectSelectionRevision | null;
  expected_initialization_state: "not_defined";
  goal: string;
  success_criteria: string[];
  non_goals: string[];
}

export interface DefineInitialProjectWorkResultV01 {
  status: "inserted" | "exact_replay";
  packet: TaskContextPacketV01;
  definition: ProjectWorkDefinitionV01;
  session_admission: {
    cookie_value: string;
    cookie_expires_at: string;
    cookie_max_age_seconds: number;
  };
  run_created: false;
  provider_called: false;
  project_files_written: false;
  proposal_created: false;
  review_decision_created: false;
  transition_created: false;
  semantic_state_changed: false;
  execution_started: false;
  semantic_authority_granted: false;
  execution_authority_granted: false;
}
