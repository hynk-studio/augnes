import type { DirectionView } from "./project-direction";

export function directionAccessChecks(state: DirectionView): string[] {
  const checks: string[] = [];
  // A stale upstream link can also be caused by the delegation or an ancestor.
  if (!state.parent_current) checks.push("Check the parent direction or delegation.");
  if (!state.authority_current) checks.push("Check the role's direction authority.");
  return checks;
}

export function pendingDirectionReview(state: DirectionView | undefined, packetId?: string) {
  const work = state?.pending_work.find(row => row.needs_reconsideration && !row.admitted
    && row.interpretation === "historical" && (packetId === undefined || row.packet_id === packetId));
  if (!state || !work) return null;

  const current = state.effective;
  const selected = state.history.find(entry => entry.ref === work.direction_ref);
  const reasons: string[] = [];
  if (!work.direction_ref) reasons.push("The direction used to prepare this work is unknown.");
  if (!current) reasons.push("The current project direction is unavailable.");
  if (work.direction_ref && current && work.direction_ref !== current.ref) {
    reasons.push(selected
      ? `The work used direction revision ${selected.value.revision}. The current revision is ${current.value.revision}.`
      : `The work cites a different direction from the current revision ${current.value.revision}.`);
  }
  if (current?.value.status === "paused") reasons.push("The current project direction is paused.");
  reasons.push(...directionAccessChecks(state));
  if (!reasons.length) reasons.push("The work's direction binding needs verification.");

  return { work, selected, current, reason: reasons.join(" ") };
}
