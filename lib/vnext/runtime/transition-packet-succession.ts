import type Database from "better-sqlite3";
import { AUTHORED_SUCCESSOR_TASK_V01 } from "@/types/vnext/project-work-initialization";
import { AUTHORED_SUCCESSOR_REVISION_V01 } from "@/types/vnext/project-work-revision";
import type { StateTransitionReceiptV01 } from "@/types/vnext/state-transition-receipt";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import { readVNextCoreRecordV01 } from "../persistence/durable-semantic-store";
import { canonicalizeProtocolValueV01 as canonical } from "../protocol-primitives";
import type { AuthoredSuccessorPacketLineageV01 } from "./authored-successor-task";
import type { VNextOperatorPilotTransitionPacketLineageInspectionV01 as Compiled } from "./operator-pilot-project-continuity";

export type TransitionPacketEdge = Compiled | AuthoredSuccessorPacketLineageV01;

// Authorship carries earlier source refs. Only its own request material points
// to the immediate predecessor. This lookup is for refusing a competing append,
// never for accepting authorship without the normal lineage inspector.
export function authoredPriorRef(packet: TaskContextPacketV01) {
  const contracts = packet.compatibility.source_contracts;
  if (!contracts.includes(AUTHORED_SUCCESSOR_TASK_V01)) return null;
  const owner = contracts.includes(AUTHORED_SUCCESSOR_REVISION_V01)
    ? AUTHORED_SUCCESSOR_REVISION_V01 : AUTHORED_SUCCESSOR_TASK_V01;
  const material = packet.selected_context.filter(entry => entry.entry_id === `${owner}:source`);
  const ref = material[0]?.external_ref;
  if (material.length !== 1 || ref?.ref_type !== "task_context_packet" ||
      ref.compatibility_namespace !== owner || !ref.source_ref) {
    throw new Error("authored_successor_prior_invalid");
  }
  return ref;
}

export function authoredPacketFollows(packet: TaskContextPacketV01, prior: TaskContextPacketV01) {
  const ref = authoredPriorRef(packet);
  if (ref?.external_id !== prior.packet_id) return false;
  if (ref.source_ref !== prior.integrity.fingerprint || ref.observed_at !== prior.generated_at)
    throw new Error("authored_successor_prior_invalid");
  return true;
}

// A reviewed correction can replace the very state an authored task inherited.
// Merely reselecting a current receipt or changing an unrelated target cannot.
export function replacesAuthoredSelection(packet: TaskContextPacketV01, receipt: StateTransitionReceiptV01) {
  return receipt.effects.some(({ before_state: before, after_state: after }) =>
    before.presence === "present" &&
    (after.presence === "absent" || after.state_fingerprint !== before.state_fingerprint ||
      canonical(after.state_ref) !== canonical(before.state_ref)) &&
    packet.selected_context.some(entry => entry.entry_kind === "accepted_state_ref" &&
      entry.source_ref === before.state_fingerprint && canonical(entry.external_ref) === canonical(before.state_ref)));
}

function supersedes(db: Database.Database, next: TransitionPacketEdge, other: TransitionPacketEdge) {
  if (next.lineage_kind !== "semantic_transition" ||
      other.lineage_kind !== "authored_successor_task" || other.inherited_context_current) return false;
  const source = next.source_transition_receipt;
  const record = readVNextCoreRecordV01(db, {
    workspace_id: next.packet.workspace_id, project_id: next.packet.project_id,
    record_kind: "state_transition_receipt", record_id: source.transition_receipt_id,
  });
  return record?.fingerprint === source.transition_receipt_fingerprint &&
    replacesAuthoredSelection(other.packet, record.payload as StateTransitionReceiptV01);
}

/** Inputs have passed their respective semantic and authorship inspectors in
 * this snapshot. Authorship joins the path but never supplies a receipt output.
 * The first output belongs to replay, the latest to proposal detail. */
export function transitionPacketOutputs(
  db: Database.Database,
  edges: readonly TransitionPacketEdge[],
  receipt: StateTransitionReceiptV01,
  conflict: () => Error,
) {
  const matches = (edge: TransitionPacketEdge): edge is Compiled =>
    edge.lineage_kind === "semantic_transition" &&
    edge.source_transition_receipt.transition_receipt_id === receipt.transition_receipt_id &&
    edge.source_transition_receipt.transition_receipt_fingerprint === receipt.integrity.fingerprint;
  const outputs = edges.filter(matches);
  if (!outputs.length) return null;
  const key = (id: string, fingerprint: string) => JSON.stringify([id, fingerprint]);
  const identity = ({ packet }: TransitionPacketEdge) => key(packet.packet_id, packet.integrity.fingerprint);
  const parent = ({ prior_packet }: TransitionPacketEdge) => key(prior_packet.packet_id, prior_packet.packet_fingerprint);
  const byIdentity = new Map(edges.map(edge => [identity(edge), edge]));
  if (byIdentity.size !== edges.length) throw conflict();
  const successors = new Map<string, TransitionPacketEdge[]>();
  for (const edge of edges) {
    const siblings = successors.get(parent(edge)) ?? [];
    if (siblings.length > 1) throw conflict();
    const previous = siblings[0];
    if (previous && !supersedes(db, previous, edge) && !supersedes(db, edge, previous)) throw conflict();
    siblings.push(edge);
    successors.set(parent(edge), siblings);
  }
  let root: TransitionPacketEdge = outputs[0]!;
  for (let steps = 0; byIdentity.has(parent(root)); steps++) {
    if (steps >= edges.length) throw conflict();
    root = byIdentity.get(parent(root))!;
  }
  // A state correction can retire an authored path without erasing its
  // historical outputs. All selections of this receipt must lie on one path.
  const pending: { edge: TransitionPacketEdge; first?: Compiled; count: number }[] = [{ edge: root, count: 0 }];
  while (pending.length) {
    let { edge, first, count } = pending.pop()!;
    if (matches(edge)) {
      first ??= edge;
      if (++count === outputs.length) return { first, latest: edge };
    }
    for (const next of successors.get(identity(edge)) ?? []) pending.push({ edge: next, first, count });
  }
  throw conflict();
}
