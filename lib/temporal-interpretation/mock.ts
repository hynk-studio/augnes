import {
  type TemporalInterpretationPreview,
  type TemporalPreviewContext,
} from "@/lib/temporal-interpretation/types";

export function buildMockTemporalPreview(
  context: TemporalPreviewContext,
): TemporalInterpretationPreview {
  const selectedClocks = context.context_kind === "condition_snapshot";
  return {
    current_interpretation: context.current_interpretation,
    active_prior_context: context.active_prior_context,
    evidence_anchors: context.evidence_anchors,
    summary_refs: context.summary_refs,
    source_authority_profile: context.source_authority_profile,
    counterexamples: context.counterexamples,
    residual_tensions: context.residual_tensions,
    transition_relation: selectedClocks ? "suspension" : "revision",
    revision_explanation:
      selectedClocks ? "Only one decision snapshot was supplied for interpretation." :
        "The preview revises prior documentation-only temporal interpretation work into a runnable, read-only demo slice while leaving P4 durability and rule promotion out of scope.",
    user_context_vs_factuality:
      selectedClocks ? "The caller selected the sources. The host evaluated their timestamps and thresholds." :
        "User preferences explain demo priority and constraints, but factual readiness still depends on committed state, evidence anchors, guardrails, and verification results.",
    active_context_admission_rationale:
      context.active_context_admission_rationale,
    active_context_admission: context.active_context_admission,
    suppressed_alternatives: context.suppressed_alternatives,
    temporal_hierarchy_view: context.temporal_hierarchy_view,
    memory_lifecycle_view: context.memory_lifecycle_view,
    interpretive_drivers: context.interpretive_drivers,
    axis_pressures: context.axis_pressures,
    safe_next_step: context.safe_next_step,
    non_authority_boundary: context.non_authority_boundary,
    warnings: [],
  };
}
