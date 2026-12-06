import { classifyActiveContextCandidate } from "./admission";
import type { TemporalConditionProjection } from "./conditions";
import type { TemporalPreviewContext, TemporalPreviewEvidenceAnchor } from "./types";

/** The historical snapshot has its own evidence boundary. Do not mix it with
 * today's StateBrief or the legacy Cockpit's default context. */
export function buildConditionPreviewContext(
  scope: string, projection: TemporalConditionProjection,
): TemporalPreviewContext {
  const grouped = new Map<string, TemporalConditionProjection["conditions"]>();
  for (const condition of projection.conditions) {
    const group = grouped.get(condition.ref);
    if (group) group.push(condition);
    else grouped.set(condition.ref, [condition]);
  }
  const evidence: TemporalPreviewEvidenceAnchor[] = Array.from(grouped, ([ref, facts]) => ({
    ref, source_type: "doc", claim: JSON.stringify(facts),
  }));
  return {
    context_kind: "condition_snapshot",
    scope,
    as_of: projection.decision_at,
    current_interpretation: "Clock comparisons from the selected records at the decision time.",
    active_prior_context: `Frozen information cutoff: ${projection.information_cutoff}.`,
    evidence_anchors: evidence,
    summary_refs: [],
    source_authority_profile: {
      committed_state_authority: [], summary_only_refs: [],
      allowed_now: ["Interpret the selected records."], blocked_now: ["Apply a state change."],
    },
    counterexamples: [], residual_tensions: [], user_preferences: [],
    safe_next_step: "Review the condition facts against the selected records.",
    non_authority_boundary: "A clock comparison grants no permission to act.",
    active_context_admission_rationale: [{
      context_ref: "information_cutoff", admission_role: "boundary_active",
      why_admitted: "The supplied cutoff bounds what could be known.",
      why_not_merely_summary: "The host used the cutoff to select the source records.",
    }],
    active_context_admission: {
      decisions: evidence.map(anchor => classifyActiveContextCandidate({
        candidate_id: anchor.ref, source_authority: "caller_selected_record", evidence_refs: [anchor.ref],
        primary: true, reason: "The clock comparison refers to this selected record.",
      })),
      note: "These facts are derived from caller-supplied evidence.",
    },
    suppressed_alternatives: [],
    temporal_hierarchy_view: {
      raw_observation_level: "Timestamped source records.",
      work_or_session_level: "Selected records within the information cutoff.",
      project_status_level: "No project status was inferred.",
      current_interpretive_stance: "Compare the given clocks.",
      hierarchy_caution: "Reaching a scheduled time does not establish that an event occurred.",
    },
    memory_lifecycle_view: {
      active_context: [], retrieved_context: [], summary_or_view: [], stale_or_deferred_context: [],
      lifecycle_caution: "This projection creates no memory entry.",
    },
    interpretive_drivers: [], axis_pressures: [],
  };
}
