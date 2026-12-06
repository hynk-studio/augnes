import { INITIAL_PROJECT_WORK_LIMITS_V01 as limits } from "@/types/vnext/project-work-initialization";
import { SELECTED_WORK_SOURCE_LABELS } from "@/types/vnext/project-work-revision";

export const CURRENT_WORK_LINEAGES = {
  defined_preparation_work: ["current_preparation_packet", "bounded_preparation"],
  defined_initial_work: ["current_initial_packet", "initial_user_defined"],
  defined_new_task: ["current_new_task_packet", "pre_execution_new_task"],
  defined_revised_work: ["current_revision_packet", "pre_execution_user_revision"],
  defined_successor_work: ["current_successor_packet", "authored_successor_task"],
  defined_transition_work: ["current_transition_packet", "semantic_transition"],
  defined_operational_continuation_work: ["current_operational_continuation_packet", "source_linked_operational_continuation"],
} as const;

const refusals = [
  "refresh_current_work_required", "current_work_unavailable", "current_work_response_invalid",
  "invalid_arguments", "authentication_required", "current_work_read_refused", "read_cancelled",
] as const;
export type CurrentWorkRefusal = typeof refusals[number];

// JSON Schema for the callback value. A native consumer may receive its JSON
// serialization; the page must return the object to the browser exactly once.
function record(properties: Record<string, unknown>) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}
const string = { type: "string" };
const identifier = { type: "string", pattern: "^[A-Za-z0-9:_.-]+$", maxLength: 256 };
const fingerprint = { type: "string", pattern: "^sha256:[a-f0-9]{64}$" };
const timestamp = { type: "string", format: "date-time" };
const optionalTime = { anyOf: [timestamp, { type: "null" }] };
const authority = { semantic_authority_granted: { const: false }, execution_authority_granted: { const: false } };
const source = record({
  entry_id: identifier, source_ref: fingerprint, excerpt_text: { type: "string", maxLength: 2_000 },
  why_included: { enum: SELECTED_WORK_SOURCE_LABELS },
  trust_class: { enum: ["user_declaration", "derived_interpretation", "imported_unverified"] },
  observed_at: optionalTime,
  currentness: record({ status: { const: "unknown" }, as_of: optionalTime, basis: string }),
  source_text_authority: { const: "untrusted_work_material" },
});
const lineages = Object.values(CURRENT_WORK_LINEAGES);
const context = record({
  status: { const: "current_work_context" }, workspace_id: identifier, project_id: identifier,
  state: { enum: Object.keys(CURRENT_WORK_LINEAGES) }, reason: { enum: lineages.map(([reason]) => reason) },
  current_packet: record({ packet_id: identifier, packet_fingerprint: fingerprint, generated_at: timestamp,
    lineage_kind: { enum: lineages.map(([, kind]) => kind) } }),
  current_work: record({
    goal: { type: "string", maxLength: limits.goal_characters },
    success_criteria: { type: "array", minItems: 1, maxItems: limits.success_criteria, items: { type: "string", maxLength: limits.success_criterion_characters } },
    non_goals: { type: "array", maxItems: limits.non_goals, items: { type: "string", maxLength: limits.non_goal_characters } },
  }),
  selected_source_context: { type: "array", maxItems: 8, items: source },
  selected_source_scope: { const: "current_packet_only_not_project_history" },
  source_locator_scope: { const: "not_projected" },
  source_labels: { const: "display_context_not_accepted_state" },
  unresolved_scope: { const: "not_projected" },
  currentness: { const: "fresh_authenticated_read_matching_displayed_binding_not_continuous" },
  fingerprint_meaning: { const: "content_binding_not_future_freshness_or_authenticity" },
  ...authority,
});

export const CURRENT_WORK_WEBMCP_OUTPUT_SCHEMA = {
  $id: "urn:augnes:webmcp:current-work:1", type: "object",
  oneOf: [
    {
      ...context,
      properties: {
        ...context.properties,
        project_work_binding: fingerprint,
        active_selection_revision: { oneOf: [{ type: "integer", minimum: 1 }, { type: "string", pattern: "^selection:[0-9a-f]{32}$" }] },
      },
      oneOf: [
        { properties: { project_work_binding: true }, required: ["project_work_binding"] },
        { properties: { active_selection_revision: true }, required: ["active_selection_revision"] },
      ],
    },
    record({ status: { enum: refusals }, ...authority }),
  ],
} as const;
