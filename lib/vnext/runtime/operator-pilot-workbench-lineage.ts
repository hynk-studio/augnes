import { inspectVNextOperatorPilotPacketLineagesV01 } from "./operator-pilot-project-continuity";
import { isStatelessTerminalSuccessor } from "./stateless-terminal-authorship";
import { isStatelessReplacement, inspectStatelessReplacement, statelessReplacementIdempotencyKey } from "./stateless-review-disposition";
import { authoredSuccessorPacketIdempotencyKeyV01, isStandaloneAuthoredSuccessorV01 } from "./authored-successor-task";
import type Database from "better-sqlite3";

import {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01,
  assertVNextDurableSemanticStoreSchemaV01,
  iterateVNextCoreRecordsV01,
  type VNextCoreRecordEnvelopeV01,
} from "@/lib/vnext/persistence/durable-semantic-store";
import {
  canonicalizeProtocolValueV01,
  parseStrictIsoTimestampV01,
} from "@/lib/vnext/protocol-primitives";
import { validateStateTransitionReceiptV01 } from "@/lib/vnext/state-transition-receipt";
import { validateTaskContextPacketV01 } from "@/lib/vnext/task-context-packet";
import {
  loadValidatedVNextSemanticTransitionRelationV01,
  type ValidatedVNextSemanticTransitionRelationV01,
} from "@/lib/vnext/runtime/durable-semantic-transition";
import {
  readVNextLocalRuntimeClockNowV01,
  type VNextLocalRuntimeClockV01,
} from "@/lib/vnext/runtime/local-runtime-clock";
import type { VNextLocalOperatorPilotConfigV01 } from "@/lib/vnext/runtime/local-operator-session";
import { initialProjectWorkIdempotencyKeyV01 } from "@/lib/vnext/runtime/initial-project-work-context";
import { preExecutionProjectWorkRevisionIdempotencyKeyV01 } from "@/lib/vnext/runtime/pre-execution-project-work-revision";
import { readOperationalContinuationLineageStateV01 } from "@/lib/vnext/runtime/source-linked-operational-continuation-lineage";
import {
  inspectVNextOperatorPilotPacketLineageV01,
  readOperatorPacketProjectionV01,
  type VNextOperatorPilotTransitionPacketLineageInspectionV01,
} from "@/lib/vnext/runtime/operator-pilot-project-continuity";
import {
  validateVNextOperatorPilotReviewDecisionProvenanceV01,
} from "@/lib/vnext/runtime/operator-pilot-review-material";
import { validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01 } from "@/lib/vnext/runtime/operator-pilot-semantic-transition";
import {
  VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01,
  VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
} from "@/lib/vnext/runtime/persisted-semantic-context-compiler";
import type { EpisodeDeltaProposalV01 } from "@/types/vnext/episode-delta-proposal";
import type { StateTransitionReceiptV01 } from "@/types/vnext/state-transition-receipt";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import { SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01 } from "@/types/vnext/operational-context-selection";

export const VNEXT_OPERATOR_PILOT_WORKBENCH_LINEAGE_VERSION_V01 =
  "vnext_operator_pilot_workbench_lineage.v0.1" as const;

export type VNextOperatorPilotProposalLineageStageStatusV01 =
  | "not_applied"
  | "applied_awaiting_packet"
  | "packet_compiled";

export class VNextOperatorPilotWorkbenchLineageErrorV01 extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status = 422) {
    super(code);
    this.name = "VNextOperatorPilotWorkbenchLineageErrorV01";
    this.code = code;
    this.status = status;
  }
}

export interface VNextOperatorPilotProposalDurableLineageV01 {
  lineage_version: typeof VNEXT_OPERATOR_PILOT_WORKBENCH_LINEAGE_VERSION_V01;
  workspace_id: string;
  project_id: string;
  proposal_id: string;
  proposal_fingerprint: string;
  overall_status: VNextOperatorPilotProposalLineageStageStatusV01;
  chains: VNextOperatorPilotProposalDurableLineageChainV01[];
  read_only: true;
  semantic_authority_granted: false;
}

export interface VNextOperatorPilotProposalDurableLineageChainV01 {
  transition: {
    receipt_id: string;
    receipt_fingerprint: string;
    decision_id: string;
    decision_fingerprint: string;
    candidate_id: string;
    candidate_fingerprint: string;
    applied_at: string;
    recorded_at: string;
  };
  semantic_gate: {
    gate_id: string;
    gate_fingerprint: string;
    status: "authorized";
    confirmed_at: string;
    evaluated_at: string;
    expires_at: string;
  };
  compiled_packet: null | {
    packet_id: string;
    packet_fingerprint: string;
    generated_at: string;
    expires_at: string | null;
    currentness: "fresh" | "expired";
    projection_current: boolean;
  };
  stage_status: Exclude<
    VNextOperatorPilotProposalLineageStageStatusV01,
    "not_applied"
  >;
}

interface ValidatedCompiledPacketV01 {
  inspection: VNextOperatorPilotTransitionPacketLineageInspectionV01;
}

export function readVNextOperatorPilotProposalDurableLineageV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    proposal: EpisodeDeltaProposalV01;
    clock?: VNextLocalRuntimeClockV01;
  },
): VNextOperatorPilotProposalDurableLineageV01 {
  try {
    return db.transaction(() => readProposalDurableLineage(db, input))();
  } catch (error) {
    if (error instanceof VNextOperatorPilotWorkbenchLineageErrorV01) {
      throw error;
    }
    throw lineageError("operator_pilot_workbench_lineage_invalid");
  }
}

function readProposalDurableLineage(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    proposal: EpisodeDeltaProposalV01;
    clock?: VNextLocalRuntimeClockV01;
  },
): VNextOperatorPilotProposalDurableLineageV01 {
  assertVNextDurableSemanticStoreSchemaV01(db);
  assertProposalScope(input.config, input.proposal);
  const observedAt = readVNextLocalRuntimeClockNowV01(
    input.clock,
    "operator_pilot_workbench_lineage_observed_at",
  );
  if (input.proposal.operational_friction_proposal) {
    return {
      lineage_version: VNEXT_OPERATOR_PILOT_WORKBENCH_LINEAGE_VERSION_V01,
      workspace_id: input.config.workspace_id,
      project_id: input.config.project_id,
      proposal_id: input.proposal.proposal_id,
      proposal_fingerprint: input.proposal.integrity.fingerprint,
      overall_status: "not_applied",
      chains: [],
      read_only: true,
      semantic_authority_granted: false,
    };
  }
  const transitions = loadValidatedTransitions(
    db,
    input.config,
    input.proposal,
  );
  const compiledPackets = loadValidatedCompiledPackets(db, input.config);
  const chains: VNextOperatorPilotProposalDurableLineageChainV01[] = [];
  for (const transition of transitions) {
    chains.push(buildLineageChain({
      transition,
      compiled_packets: compiledPackets,
      observed_at: observedAt,
    }));
  }
  return {
    lineage_version: VNEXT_OPERATOR_PILOT_WORKBENCH_LINEAGE_VERSION_V01,
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    proposal_id: input.proposal.proposal_id,
    proposal_fingerprint: input.proposal.integrity.fingerprint,
    overall_status: chains.at(-1)?.stage_status ?? "not_applied",
    chains,
    read_only: true,
    semantic_authority_granted: false,
  };
}

function* loadValidatedTransitions(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  proposal: EpisodeDeltaProposalV01,
): Generator<ValidatedVNextSemanticTransitionRelationV01> {
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...config, record_kind: "state_transition_receipt", order: "oldest_first",
  })) {
    if (validateStateTransitionReceiptV01(record.payload).status !== "valid") {
      throw lineageError(
        "operator_pilot_workbench_lineage_transition_invalid",
      );
    }
    const receipt = record.payload as StateTransitionReceiptV01;
    assertRecordEnvelope(record, {
      record_id: receipt.transition_receipt_id,
      fingerprint: receipt.integrity.fingerprint,
      idempotency_key: receipt.idempotency_key,
      created_at: receipt.recorded_at,
      workspace_id: receipt.workspace_id,
      project_id: receipt.project_id,
    });
    const transition = loadValidatedVNextSemanticTransitionRelationV01(db, {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
      transition_receipt_id: receipt.transition_receipt_id,
      transition_receipt_fingerprint: receipt.integrity.fingerprint,
    });
    if (
      canonicalizeProtocolValueV01(transition.receipt) !==
      canonicalizeProtocolValueV01(receipt)
    ) {
      throw lineageError(
        "operator_pilot_workbench_lineage_transition_payload_mismatch",
      );
    }
    const decisionProvenance =
      validateVNextOperatorPilotReviewDecisionProvenanceV01(db, {
        config,
        proposal: transition.proposal,
        decision: transition.decision,
        authenticated_session_id: null,
      });
    const gateProvenance =
      validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01(db, {
        config,
        proposal: transition.proposal,
        decision: transition.decision,
        gate: transition.gate_record,
      });
    if (
      decisionProvenance.status !== "valid" ||
      gateProvenance.status !== "valid"
    ) {
      throw lineageError(
        "operator_pilot_workbench_lineage_pilot_provenance_invalid",
      );
    }
    if (receipt.source_proposal.proposal_id !== proposal.proposal_id) {
      continue;
    }
    if (
      receipt.source_proposal.proposal_fingerprint !==
        proposal.integrity.fingerprint ||
      transition.proposal.proposal_id !== proposal.proposal_id ||
      transition.proposal.integrity.fingerprint !==
        proposal.integrity.fingerprint
    ) {
      throw lineageError(
        "operator_pilot_workbench_lineage_proposal_relation_mismatch",
      );
    }
    yield transition;
  }
}

function loadValidatedCompiledPackets(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
): ValidatedCompiledPacketV01[] {
  const compiled: ValidatedCompiledPacketV01[] = [];
  const { records, transition } = readOperatorPacketProjectionV01(db, config);
  const authored = records.filter(r =>
    isStandaloneAuthoredSuccessorV01(r.packet) || isStatelessTerminalSuccessor(r.packet),
  );
  const lineages = inspectVNextOperatorPilotPacketLineagesV01(db, { config,
    packets: authored.map(r => ({ packet_id: r.record_id, packet_fingerprint: r.fingerprint })),
  });
  if (lineages.some(r => r === null)) throw lineageError("operator_pilot_workbench_lineage_packet_invalid");
  for (const record of records) {
    const packet = record.payload as TaskContextPacketV01;
    // The batch inspector checks the terminal authorship key and reconstructs
    // its predecessor. This packet cannot represent a semantic transition.
    if (isStatelessTerminalSuccessor(packet)) continue;
    if (
      validateTaskContextPacketV01(packet, {
        evaluated_at:
          typeof packet?.generated_at === "string" ? packet.generated_at : "",
      }).status !== "valid"
    ) {
      throw lineageError("operator_pilot_workbench_lineage_packet_invalid");
    }
    if (
      packet.compatibility.source_contracts.includes(
        SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01,
      )
    ) {
      const continuation = readOperationalContinuationLineageStateV01(db, {
        workspace_id: config.workspace_id,
        project_id: config.project_id,
      });
      if (
        !continuation ||
        continuation.packet_b.packet_id !== packet.packet_id ||
        continuation.packet_b.integrity.fingerprint !==
          packet.integrity.fingerprint ||
        continuation.record.record_id !==
          continuation.admission.admission_id
      ) {
        throw lineageError(
          "operator_pilot_workbench_lineage_continuation_packet_invalid",
        );
      }
      continue;
    }
    assertRecordEnvelope(record, {
      record_id: packet.packet_id,
      fingerprint: packet.integrity.fingerprint,
      idempotency_key:
        statelessReplacementIdempotencyKey(packet) ?? authoredSuccessorPacketIdempotencyKeyV01(packet) ??
        initialProjectWorkIdempotencyKeyV01(packet) ??
        preExecutionProjectWorkRevisionIdempotencyKeyV01(packet),
      created_at: packet.generated_at,
      workspace_id: packet.workspace_id,
      project_id: packet.project_id,
    });
    if (isStatelessReplacement(packet)) { inspectStatelessReplacement(db, { config, packet }); continue; }
    // Already checked together in this read; revisiting every ancestor for
    // each packet would make recovery quadratic as ordinary history grows.
    if (isStandaloneAuthoredSuccessorV01(packet)) continue;
    if (
      !packet.compatibility.source_contracts.includes(
        VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
      ) ||
      packet.compatibility.source_contracts.includes(
        VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01,
      )
    ) {
      continue;
    }
    const inspection = inspectVNextOperatorPilotPacketLineageV01(db, {
        config,
        packet_id: packet.packet_id,
        packet_fingerprint: packet.integrity.fingerprint,
      });
    if (inspection.lineage_kind !== "semantic_transition") {
      throw lineageError(
        "operator_pilot_workbench_lineage_packet_kind_invalid",
      );
    }
    compiled.push({ inspection });
  }
  if (transition) compiled.push({ inspection: transition });
  return compiled;
}

function buildLineageChain(input: {
  transition: ValidatedVNextSemanticTransitionRelationV01;
  compiled_packets: ValidatedCompiledPacketV01[];
  observed_at: string;
}): VNextOperatorPilotProposalDurableLineageChainV01 {
  const receipt = input.transition.receipt;
  const compiled = resolveCompiledPacketSuccessorV01(input.compiled_packets, receipt);
  const packetSummary = compiled
    ? summarizePacket(compiled.inspection, input.observed_at)
    : null;
  const gate = input.transition.gate_record;
  return {
    transition: {
      receipt_id: receipt.transition_receipt_id,
      receipt_fingerprint: receipt.integrity.fingerprint,
      decision_id: receipt.source_decision.decision_id,
      decision_fingerprint: receipt.source_decision.decision_fingerprint,
      candidate_id: receipt.source_candidate.candidate_id,
      candidate_fingerprint: receipt.source_candidate.candidate_fingerprint,
      applied_at: receipt.applied_at,
      recorded_at: receipt.recorded_at,
    },
    semantic_gate: {
      gate_id: gate.gate_record_id,
      gate_fingerprint: gate.integrity.fingerprint,
      status: "authorized",
      confirmed_at: gate.confirmed_at,
      evaluated_at: gate.semantic_commit_gate_evaluation.evaluated_at,
      expires_at: gate.semantic_commit_gate_evaluation.expires_at,
    },
    compiled_packet: packetSummary,
    stage_status: compiled ? "packet_compiled" : "applied_awaiting_packet",
  };
}

function resolveCompiledPacketSuccessorV01(
  packets: ValidatedCompiledPacketV01[],
  receipt: ValidatedVNextSemanticTransitionRelationV01["receipt"],
): ValidatedCompiledPacketV01 | null {
  // A receipt can be reselected after a different receipt. Trace the exact
  // edges before choosing its last result; timestamps and IDs are not order.
  const matches = ({ inspection }: ValidatedCompiledPacketV01) =>
    inspection.source_transition_receipt.transition_receipt_id === receipt.transition_receipt_id &&
    inspection.source_transition_receipt.transition_receipt_fingerprint === receipt.integrity.fingerprint;
  const first = packets.find(matches);
  if (!first) return null;
  const key = (id: string, fingerprint: string) => JSON.stringify([id, fingerprint]);
  const identity = ({ inspection: { packet } }: ValidatedCompiledPacketV01) =>
    key(packet.packet_id, packet.integrity.fingerprint);
  const parent = ({ inspection: { prior_packet } }: ValidatedCompiledPacketV01) =>
    key(prior_packet.packet_id, prior_packet.packet_fingerprint);
  const ambiguous = () => lineageError(
    "operator_pilot_workbench_lineage_packet_relation_ambiguous", 409,
  );
  const byIdentity = new Map(packets.map(entry => [identity(entry), entry]));
  const successors = new Map<string, ValidatedCompiledPacketV01>();
  for (const entry of packets) {
    if (successors.has(parent(entry))) throw ambiguous();
    successors.set(parent(entry), entry);
  }
  if (byIdentity.size !== packets.length) throw ambiguous();
  let root = first;
  for (let steps = 0; byIdentity.has(parent(root)); steps++) {
    if (steps >= packets.length) throw ambiguous();
    root = byIdentity.get(parent(root))!;
  }
  let latest = first;
  let remaining = packets.filter(matches).length;
  for (let node: ValidatedCompiledPacketV01 | undefined = root; node; node = successors.get(identity(node))) {
    if (matches(node)) {
      latest = node;
      remaining--;
    }
  }
  if (remaining) throw ambiguous();
  return latest;
}

function summarizePacket(
  inspection: VNextOperatorPilotTransitionPacketLineageInspectionV01,
  observedAt: string,
): NonNullable<
  VNextOperatorPilotProposalDurableLineageChainV01["compiled_packet"]
> {
  const packet = inspection.packet;
  const observed = parseStrictIsoTimestampV01(observedAt);
  const expires = packet.expires_at
    ? parseStrictIsoTimestampV01(packet.expires_at)
    : null;
  if (observed === null) {
    throw lineageError(
      "operator_pilot_workbench_lineage_currentness_time_invalid",
      500,
    );
  }
  return {
    packet_id: packet.packet_id,
    packet_fingerprint: packet.integrity.fingerprint,
    generated_at: packet.generated_at,
    expires_at: packet.expires_at,
    currentness: expires !== null && observed > expires ? "expired" : "fresh",
    projection_current: inspection.projection_current,
  };
}

function assertRecordEnvelope(
  record: VNextCoreRecordEnvelopeV01,
  expected: {
    record_id: string;
    fingerprint: string;
    idempotency_key: string | null;
    created_at: string;
    workspace_id: string;
    project_id: string;
  },
): void {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01(record, {
    workspace_id: expected.workspace_id,
    project_id: expected.project_id,
    fingerprint: expected.fingerprint,
  });
  if (
    record.record_id !== expected.record_id ||
    record.fingerprint !== expected.fingerprint ||
    record.idempotency_key !== expected.idempotency_key ||
    record.created_at !== expected.created_at
  ) {
    throw lineageError(
      "operator_pilot_workbench_lineage_record_envelope_mismatch",
    );
  }
}

function assertProposalScope(
  config: VNextLocalOperatorPilotConfigV01,
  proposal: EpisodeDeltaProposalV01,
): void {
  if (
    proposal.workspace_id !== config.workspace_id ||
    proposal.project_id !== config.project_id
  ) {
    throw lineageError(
      "operator_pilot_workbench_lineage_proposal_scope_mismatch",
      403,
    );
  }
}

function lineageError(code: string, status = 422) {
  return new VNextOperatorPilotWorkbenchLineageErrorV01(code, status);
}
