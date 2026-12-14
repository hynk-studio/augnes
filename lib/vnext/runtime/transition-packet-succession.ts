import type Database from "better-sqlite3";
import type { StateTransitionReceiptV01 } from "@/types/vnext/state-transition-receipt";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import { readVNextCoreRecordV01 } from "../persistence/durable-semantic-store";
import { canonicalizeProtocolValueV01 as canonical } from "../protocol-primitives";
import type {
  VNextOperatorPilotPacketLineageInspectionV01 as Lineage,
  VNextOperatorPilotTransitionPacketLineageInspectionV01 as Compiled,
} from "./operator-pilot-project-continuity";

type Edge = Exclude<Lineage, { prior_packet: null }>;

/** These packets carry a specific authorship or one approved preparation.
 * A new semantic packet must not inherit their key or execution grant. */
export function requiresOrdinarySuccessor(lineage: Lineage) {
  return lineage.lineage_kind === "stateless_review_terminal_successor" ||
    lineage.lineage_kind === "stateless_review_replacement" ||
    lineage.lineage_kind === "bounded_preparation";
}

function key(id: string, fingerprint: string) {
  return JSON.stringify([id, fingerprint]);
}

function identity(packet: TaskContextPacketV01) {
  return key(packet.packet_id, packet.integrity.fingerprint);
}

// A queued cycle derives work from its exact grant source. The earlier
// semantic relationship it carries is neither a sibling nor another output.
function parent(edge: Edge) {
  const prior = edge.lineage_kind === "semantic_transition" && edge.automation_source_packet
    ? edge.automation_source_packet : edge.prior_packet;
  return key(prior.packet_id, prior.packet_fingerprint);
}

function directOutput(edge: Edge): edge is Compiled {
  return edge.lineage_kind === "semantic_transition" && !edge.automation_source_packet;
}

// A reviewed correction can replace the very state an authored task inherited.
// Merely reselecting a current receipt or changing an unrelated target cannot.
function replacesAuthoredSelection(packet: TaskContextPacketV01, receipt: StateTransitionReceiptV01) {
  return receipt.effects.some(({ before_state: before, after_state: after }) =>
    before.presence === "present" &&
    (after.presence === "absent" || after.state_fingerprint !== before.state_fingerprint ||
      canonical(after.state_ref) !== canonical(before.state_ref)) &&
    packet.selected_context.some(entry => entry.entry_kind === "accepted_state_ref" &&
      entry.source_ref === before.state_fingerprint && canonical(entry.external_ref) === canonical(before.state_ref)));
}

function supersedes(db: Database.Database, next: Edge, other: Edge) {
  if (!directOutput(next) ||
      other.lineage_kind !== "authored_successor_task" || other.inherited_context_current) return false;
  const source = next.source_transition_receipt;
  const record = readVNextCoreRecordV01(db, {
    workspace_id: next.packet.workspace_id, project_id: next.packet.project_id,
    record_kind: "state_transition_receipt", record_id: source.transition_receipt_id,
  });
  return record?.fingerprint === source.transition_receipt_fingerprint &&
    replacesAuthoredSelection(other.packet, record.payload as StateTransitionReceiptV01);
}

function validatedGraph(db: Database.Database, lineages: readonly Lineage[], conflict: () => Error) {
  const edges = lineages.filter((lineage): lineage is Edge => lineage.prior_packet !== null);
  const byIdentity = new Map(edges.map(edge => [identity(edge.packet), edge]));
  if (byIdentity.size !== edges.length) throw conflict();
  const successors = new Map<string, Edge[]>();
  for (const edge of edges) {
    const siblings = successors.get(parent(edge)) ?? [];
    if (siblings.length > 1) throw conflict();
    const previous = siblings[0];
    if (previous && !supersedes(db, previous, edge) && !supersedes(db, edge, previous)) throw conflict();
    siblings.push(edge);
    successors.set(parent(edge), siblings);
  }
  return { edges, byIdentity, successors };
}

/** Queued work is an immediate child of the source in its grant. It may
 * replay that exact edge, but can never replace an authored selection. */
export function assertAutomationSuccession(
  db: Database.Database,
  lineages: readonly Lineage[],
  source: TaskContextPacketV01,
  result: TaskContextPacketV01 | null,
) {
  const conflict = () => new Error("prior_task_context_packet_already_advanced");
  const children = validatedGraph(db, lineages, conflict).successors.get(identity(source)) ?? [];
  if (!result) {
    if (children.length) throw conflict();
    return;
  }
  const [child] = children;
  if (children.length !== 1 || !child || identity(child.packet) !== identity(result) ||
      !(child.lineage_kind === "bounded_preparation" ||
        (child.lineage_kind === "semantic_transition" && child.automation_source_packet))) throw conflict();
}

/** Use the complete inspected history, even for a retry whose own parent
 * is below a fork. Only a direct semantic compilation supplies a result.
 * The first output belongs to replay, the latest to proposal detail. */
export function transitionPacketOutputs(
  db: Database.Database,
  lineages: readonly Lineage[],
  receipt: StateTransitionReceiptV01,
  conflict: () => Error,
  appendFrom?: TaskContextPacketV01,
) {
  const { edges, byIdentity, successors } = validatedGraph(db, lineages, conflict);
  const matches = (edge: Edge): edge is Compiled =>
    directOutput(edge) &&
    edge.source_transition_receipt.transition_receipt_id === receipt.transition_receipt_id &&
    edge.source_transition_receipt.transition_receipt_fingerprint === receipt.integrity.fingerprint;
  const outputs = edges.filter(matches);
  if (appendFrom) {
    const source = identity(appendFrom);
    for (const existing of successors.get(source) ?? []) {
      if (existing.lineage_kind !== "authored_successor_task" || existing.inherited_context_current ||
          !replacesAuthoredSelection(existing.packet, receipt)) throw conflict();
    }
    // A retired authored path may still have a leaf. Reselection must
    // extend every actual output, including across a revision of the task.
    const ancestors = new Set<string>();
    for (let cursor = byIdentity.get(source); cursor; cursor = byIdentity.get(parent(cursor))) {
      const id = identity(cursor.packet);
      if (ancestors.has(id)) throw conflict();
      ancestors.add(id);
    }
    if (outputs.some(output => !ancestors.has(identity(output.packet)))) throw conflict();
  }
  if (!outputs.length) return null;
  let root: Edge = outputs[0]!;
  for (let steps = 0; byIdentity.has(parent(root)); steps++) {
    if (steps >= edges.length) throw conflict();
    root = byIdentity.get(parent(root))!;
  }
  // A state correction can retire an authored path without erasing its
  // historical outputs. All selections of this receipt must lie on one path.
  const pending: { edge: Edge; first?: Compiled; count: number }[] = [{ edge: root, count: 0 }];
  while (pending.length) {
    let { edge, first, count } = pending.pop()!;
    if (matches(edge)) {
      first ??= edge;
      if (++count === outputs.length) return { first, latest: edge };
    }
    for (const next of successors.get(identity(edge.packet)) ?? []) pending.push({ edge: next, first, count });
  }
  throw conflict();
}
