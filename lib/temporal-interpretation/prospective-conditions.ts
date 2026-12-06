import { readSelectedWorkSources } from "@/lib/intake/selected-work-source-comparison";
import { readAgendaInput, readMethodConditionEvidence, readProspectiveHandoff } from "@/lib/vnext/prospective-agenda";
import type { PacketDirectionInterpretation } from "@/lib/vnext/project-direction";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import { projectTemporalConditions } from "./conditions";

/** Called with the authenticated work review's validated, persisted packet.
 * The packet fixes what was recorded; the review clock may advance independently.
 * Scope-bound excerpt fingerprints identify selected reports, not their truth.
 */
export function projectProspectiveConditionPreview(packet: TaskContextPacketV01, decisionAt: string) {
  const cutoff = packet.generated_at;
  if (Date.parse(cutoff) > Date.parse(decisionAt)) return null;
  const entries = readSelectedWorkSources(packet).filter(entry =>
    !entry.external_ref?.observed_at || Date.parse(entry.external_ref.observed_at) <= Date.parse(cutoff));
  const input = readAgendaInput(entries, cutoff, { matching_result_agenda_only: true });
  if (!input?.methods.length) return null;
  const visible = new Set(input.source_refs);
  const methods = input.methods.map(method => ({
    id: method.id,
    source_ref: input.method_refs[method.id]!,
    support_refs: method.support_refs.filter(ref => visible.has(ref)),
    conflict_refs: method.conflict_refs.filter(ref => visible.has(ref)),
    missing_support: method.support_refs.some(ref => !visible.has(ref)),
    missing_conflict_source: method.conflict_refs.some(ref => !visible.has(ref)),
    conditions: readMethodConditionEvidence(input.agenda, method, input.observations)
      .map(({ kind, key, expected, availability, value, observation_refs }) =>
        ({ kind, key, expected, availability, value, observation_refs })),
  }));
  const evidenceRefs = new Set(methods.flatMap(method => [
    ...method.support_refs, ...method.conflict_refs, ...method.conditions.flatMap(condition => condition.observation_refs),
  ]));
  // observed_at belongs to the selected report. Nested observations can
  // refer to earlier events; they do not share this clock.
  const reports = entries.filter(entry => entry.external_ref?.observed_at && evidenceRefs.has(entry.source_ref!))
    .map(entry => ({ ref: entry.source_ref!, recorded_at: cutoff, observed_at: entry.external_ref!.observed_at }));
  const clock = (ref: string, field: string, direction: string, op: string) =>
    ({ ref, field, direction, op, threshold_s: 0 });
  const snapshot = { decision_at: decisionAt, information_cutoff: cutoff };
  const clocks = projectTemporalConditions({ ...snapshot, records: [
    { ref: packet.integrity.fingerprint, recorded_at: cutoff, valid_until: packet.expires_at },
    { ref: input.source_ref, recorded_at: cutoff, valid_until: input.agenda.premise_until, deadline_at: input.agenda.deadline },
  ], conditions: [
    clock(packet.integrity.fingerprint, "valid_until", "remaining", "gt"),
    clock(input.source_ref, "valid_until", "remaining", "gt"),
    clock(input.source_ref, "deadline_at", "remaining", "gte"),
  ] });
  const reportClocks = projectTemporalConditions({ ...snapshot, records: reports, conditions:
    reports.map(report => clock(report.ref, "observed_at", "elapsed", "gte")) });
  clocks.conditions.push(...reportClocks.conditions);
  return { provenance: "selected_packet_excerpts" as const, inspection_result_scope: "same_agenda" as const,
    packet_ref: packet.integrity.fingerprint, agenda_ref: input.source_ref, clocks, methods };
}

export type ProspectiveConditionPreview = NonNullable<ReturnType<typeof projectProspectiveConditionPreview>>;

export function readProspectiveReviewEvidence(packet: TaskContextPacketV01, at: string, direction: PacketDirectionInterpretation) {
  if (direction.status === "historical") return {};
  const criteria = readProspectiveHandoff(packet, at, direction)?.decision_criteria;
  const current = criteria ? { decision_criteria: criteria } : {};
  try {
    const snapshot = projectProspectiveConditionPreview(packet, at);
    return snapshot ? { ...current, temporal_condition_preview: snapshot } : current;
  } catch {
    // A selected packet can lack an interpretable agenda at its own cutoff.
    return current;
  }
}
