import { isOrdinarySuccessorRevisionV01, reconstructOrdinarySuccessorRevisionsV01 } from "./authored-successor-revision";
import { ProjectWorkPacketHistoryReadErrorV01, readProjectWorkPacketHistoryV01, readProjectWorkPacketProjectionInputsV01 } from "./project-work-packet-history";
import { isStatelessTerminalSuccessor, reconstructStatelessTerminalSuccessor, terminalAuthorshipKey } from "./stateless-terminal-authorship";
import { isStatelessReplacement, reconstructStatelessReplacement, statelessReplacementIdempotencyKey } from "./stateless-review-disposition";
import { AUTHORED_SUCCESSOR_TASK_V01 } from "@/lib/vnext/authored-successor-task";
import { indexAuthoredSuccessorPredecessorsV01, reconstructAuthoredSuccessorV01, isStandaloneAuthoredSuccessorV01, authoredSuccessorPacketIdempotencyKeyV01, type AuthoredSuccessorPacketLineageV01 } from "./authored-successor-task";
import type Database from "better-sqlite3";
import { LOCAL_PROJECT_ROOT_VERIFICATION_WORK_PROFILE_V01 } from "@/types/vnext/automation-work-item";
import { BOUNDED_AUTOMATION_CYCLE_PROFILE_V01 } from "@/types/vnext/bounded-automation-cycle";
import { PROSPECTIVE_PREPARATION_PACKET, SELECTED_SOURCE_INSPECTION } from "../prospective-agenda";
import { readProspectiveAuthorization, prospectiveAuthorizationSummary } from "../persistence/prospective-authorization";
import { readCurrentVNextAutomationWorkSnapshotV01, readBoundedAutomationCapabilityGrantV01, createAutomationWorkRefV01, createBoundedAutomationGrantRefV01 } from "../persistence/bounded-automation-authority";

import { VNEXT_LOCAL_CONTEXT_USE_PROBE_VERSION_V01 } from "@/lib/vnext/adapters/local-context-use-probe";
import {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01,
  assertVNextDurableSemanticStoreSchemaV01,
  assertVNextSemanticProjectionPresenceV01,
  deriveVNextSemanticTargetKeyV01,
  iterateVNextCoreRecordsV01,
  listVNextSemanticStateEntriesV01,
  listVNextSemanticTargetHeadsV01,
  readVNextCoreRecordV01,
  readVNextSemanticStateEntryV01,
  readVNextSemanticTargetHeadV01,
  rebuildVNextPersistedSemanticStateV01,
  type VNextCoreRecordEnvelopeV01,
} from "@/lib/vnext/persistence/durable-semantic-store";
import {
  canonicalizeProtocolValueV01,
  createProtocolSha256V01,
  parseStrictIsoTimestampV01,
  uniqueProtocolValuesV01,
} from "@/lib/vnext/protocol-primitives";
import { validateEpisodeDeltaProposalV01 } from "@/lib/vnext/episode-delta-proposal";
import { deriveOperationalFrictionProposalAdmissionIdentityV01 } from "@/lib/vnext/operational-friction-proposal";
import { deriveProjectVerifyLifecycleProposalAdmissionIdentityV01 } from "@/lib/vnext/project-verify-lifecycle";
import { assertPersistedProjectVerifyLifecycleProposalSourceBoundV01 } from "@/lib/vnext/persistence/project-verify-lifecycle-admission";
import {
  deriveContextUseReviewPresentationProvenanceV01,
  validateContextUseReviewRelationsV01,
  validateContextUseReviewV01,
} from "@/lib/vnext/context-use-review";
import {
  validateReviewDecisionAgainstEpisodeDeltaProposalV01,
  validateReviewDecisionV01,
} from "@/lib/vnext/review-decision";
import {
  compareEffectiveReviewDecisionsV01,
  type ReviewDecisionLineageComparableV01,
} from "@/lib/vnext/review-decision-lineage";
import { validateRunReceiptV01 } from "@/lib/vnext/run-receipt";
import { validateStateTransitionReceiptV01 } from "@/lib/vnext/state-transition-receipt";
import { validateTaskContextPacketV01 } from "@/lib/vnext/task-context-packet";
import {
  createStateTransitionReceiptLineageRefV01,
  validateSemanticTransitionFullChainV01,
} from "@/lib/vnext/state-transition-eligibility";
import {
  appliedStateCandidateBindingV01,
  createValidatedVNextSemanticTransitionRelationReadSessionV01,
  loadValidatedVNextSemanticTransitionRelationV01,
  type VNextSemanticTransitionRelationReadSessionV01,
} from "@/lib/vnext/runtime/durable-semantic-transition";
import {
  VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
  VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01,
  buildBoundedAutomationTaskContextPacketV01,
  resolveImmediatePersistedSemanticPriorPacketV01,
} from "@/lib/vnext/runtime/persisted-semantic-context-compiler";
import {
  INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
  initialProjectWorkIdempotencyKeyV01,
  inspectInitialProjectWorkPacketLineageV01,
} from "@/lib/vnext/runtime/initial-project-work-context";
import {
  inspectHistoricalProjectWorkRevisionLineagesV01,
  inspectPreExecutionProjectWorkRevisionLineagesV01,
  PreExecutionProjectWorkRevisionErrorV01,
  preExecutionProjectWorkRevisionIdempotencyKeyV01,
} from "@/lib/vnext/runtime/pre-execution-project-work-revision";
import {
  inspectSourceLinkedOperationalContinuationLineageV01,
  operationalContinuationPacketIdempotencyKeyV01,
  isOperationalContinuationPredecessorV01,
  readOperationalContinuationLineageStateV01,
} from "@/lib/vnext/runtime/source-linked-operational-continuation-lineage";
import type { VNextLocalOperatorPilotConfigV01 } from "@/lib/vnext/runtime/local-operator-session";
import { validateVNextOperatorPilotReviewDecisionProvenanceV01 } from "@/lib/vnext/runtime/operator-pilot-review-material";
import { validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01 } from "@/lib/vnext/runtime/operator-pilot-semantic-transition";
import {
  VNEXT_OPERATOR_PILOT_CONTEXT_USE_REVIEW_CONTRACT_V01,
  VNEXT_OPERATOR_PILOT_CONTEXT_USE_REVIEW_NAMESPACE_V01,
  VNEXT_OPERATOR_PILOT_LATER_RESULT_INTAKE_CONTRACT_V01,
  createVNextOperatorPilotContextUseReviewLogicalIdentityV01,
  createVNextOperatorPilotContextUseReviewRequestFingerprintV01,
} from "@/lib/vnext/runtime/operator-pilot-context-use-contract";
import {
  readVNextLocalRuntimeClockNowV01,
  type VNextLocalRuntimeClockV01,
} from "@/lib/vnext/runtime/local-runtime-clock";
import type { EpisodeDeltaProposalV01 } from "@/types/vnext/episode-delta-proposal";
import type { OperationalContinuationAdmissionV01 } from "@/types/vnext/operational-continuation-admission";
import {
  CONTEXT_USE_REVIEW_USAGE_PROVENANCE_VERSION_V01,
  type ContextUseReviewV01,
} from "@/types/vnext/context-use-review";
import type { ReviewDecisionV01 } from "@/types/vnext/review-decision";
import type { RunReceiptV01 } from "@/types/vnext/run-receipt";
import type { StateTransitionReceiptV01 } from "@/types/vnext/state-transition-receipt";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import { PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01, PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01 } from "@/types/vnext/project-work-revision";
import { SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01 } from "@/types/vnext/operational-context-selection";
import { STRATEGIC_ADVANTAGE_TRANSFER_PROFILE_VERSION_V01 } from "@/types/vnext/strategic-advantage-transfer";

export const VNEXT_OPERATOR_PILOT_CONTINUITY_VERSION_V01 =
  "vnext_operator_pilot_project_continuity.v0.1" as const;

const MAX_STATE_TARGETS = 512;

export class VNextOperatorPilotContinuityErrorV01 extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status = 400) {
    super(code);
    this.name = "VNextOperatorPilotContinuityErrorV01";
    this.code = code;
    this.status = status;
  }
}

export interface VNextOperatorPilotProjectContinuityV01 {
  continuity_version: typeof VNEXT_OPERATOR_PILOT_CONTINUITY_VERSION_V01;
  workspace_id: string;
  project_id: string;
  pending_proposal_count: number;
  pending_accepted_decision_count: number;
  latest_applied_transition: {
    transition_receipt_id: string;
    transition_receipt_fingerprint: string;
    proposal_id: string;
    decision_id: string;
    effect_count: number;
    applied_at: string;
    recorded_at: string;
  } | null;
  current_accepted_state_count: number;
  latest_target_head_revision: {
    revision: number;
    presence: "absent" | "present";
    target_key: string;
    transition_receipt_id: string;
    transition_receipt_fingerprint: string;
    updated_at: string;
  } | null;
  latest_compiled_packet: {
    packet_id: string;
    packet_fingerprint: string;
    generated_at: string;
    expires_at: string | null;
    accepted_state_count: number;
    lineage_kind?:
      | "initial_user_defined"
      | "pre_execution_user_revision"
      | "pre_execution_new_task"
      | "authored_successor_task"
      | "bounded_preparation"
      | "stateless_review_replacement"
      | "stateless_review_terminal_successor"
      | "semantic_transition"
      | "source_linked_operational_continuation";
  } | null;
  packet_currentness: "fresh" | "stale" | "expired" | "not_available";
  latest_context_use_receipt: {
    receipt_id: string;
    receipt_fingerprint: string;
    recorded_at: string;
    task_context_packet_id: string;
    task_context_packet_fingerprint: string;
    trust_summary: RunReceiptV01["trust_summary"];
  } | null;
  latest_context_use_review_status: {
    review_id: string;
    review_fingerprint: string;
    reviewed_at: string;
    presented: ContextUseReviewV01["usage"]["presented"];
    presentation_basis: NonNullable<
      ContextUseReviewV01["usage_provenance"]
    >["presented"]["basis"] | null;
    actually_used: ContextUseReviewV01["usage"]["actually_used"];
    actually_used_basis: NonNullable<
      ContextUseReviewV01["usage_provenance"]
    >["actually_used"]["basis"] | null;
    assessment: ContextUseReviewV01["assessment"];
    assessment_basis: NonNullable<
      ContextUseReviewV01["usage_provenance"]
    >["assessment"]["basis"] | null;
    later_task_run_receipt_id: string;
    later_task_run_receipt_fingerprint: string;
  } | null;
  projection_is_read_only: true;
  semantic_authority_granted: false;
}

export interface VNextOperatorPilotTransitionPacketLineageInspectionV01 {
  lineage_kind: "semantic_transition";
  packet: TaskContextPacketV01;
  /** Exact queued work source, distinct from the transition's semantic prior. */
  automation_source_packet?: { packet_id: string; packet_fingerprint: string };
  prior_packet: {
    packet_id: string;
    packet_fingerprint: string;
  };
  projection_current: boolean;
  source_transition_receipt: {
    transition_receipt_id: string;
    transition_receipt_fingerprint: string;
  };
}

export interface VNextOperatorPilotInitialPacketLineageInspectionV01 {
  lineage_kind: "initial_user_defined";
  packet: TaskContextPacketV01;
  prior_packet: null;
  projection_current: boolean;
  source_transition_receipt: null;
  first_work_definition_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  first_work_request_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  operator_action_ref: import("@/types/vnext/external-ref").ExternalRefV01;
}

export interface VNextOperatorPilotRevisionPacketLineageInspectionV01 {
  lineage_kind: "pre_execution_user_revision" | "pre_execution_new_task";
  packet: TaskContextPacketV01;
  prior_packet: {
    packet_id: string;
    packet_fingerprint: string;
  };
  projection_current: boolean;
  source_transition_receipt: null;
  revision_definition_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  revision_request_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  operator_action_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  immediate_prior_packet_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  origin_first_work_definition_ref: import("@/types/vnext/external-ref").ExternalRefV01;
}

export interface VNextOperatorPilotOperationalContinuationPacketLineageInspectionV01 {
  lineage_kind: "source_linked_operational_continuation";
  packet: TaskContextPacketV01;
  prior_packet: {
    packet_id: string;
    packet_fingerprint: string;
  };
  projection_current: boolean;
  source_transition_receipt: null;
  admission_id: string;
  admission_fingerprint: string;
  materialization_id: string;
  materialization_fingerprint: string;
  operational_continuation_admission_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  operational_continuation_materialization_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  immediate_prior_packet_ref: import("@/types/vnext/external-ref").ExternalRefV01;
  semantic_transition_created: false;
  execution_authority_granted: false;
}

export type VNextOperatorPilotPacketLineageInspectionV01 =
  | ReturnType<typeof reconstructStatelessTerminalSuccessor>
  | ReturnType<typeof reconstructStatelessReplacement>
  | { lineage_kind: "bounded_preparation"; packet: TaskContextPacketV01; prior_packet: { packet_id: string; packet_fingerprint: string }; projection_current: boolean; source_transition_receipt: null }
  | AuthoredSuccessorPacketLineageV01
  | VNextOperatorPilotTransitionPacketLineageInspectionV01
  | VNextOperatorPilotInitialPacketLineageInspectionV01
  | VNextOperatorPilotRevisionPacketLineageInspectionV01
  | VNextOperatorPilotOperationalContinuationPacketLineageInspectionV01;

export interface VNextOperatorPilotPendingContextUseReviewV01 {
  later_run_receipt_id: string;
  later_run_receipt_fingerprint: string;
  packet_id: string;
  packet_fingerprint: string;
  transition_receipt_id: string;
  transition_receipt_fingerprint: string;
  proposal_id: string;
  proposal_fingerprint: string;
}

export function projectVNextOperatorPilotContinuityV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    clock?: VNextLocalRuntimeClockV01;
  },
): VNextOperatorPilotProjectContinuityV01 {
  return db.transaction(() => projectContinuitySnapshotV01(db, input, "strict"))();
}

/** Display only. Queue, launch, wake, preparation and replay must still
 * require their original complete-history read, even after recovery. */
export function inspectOperatorContinuityForDisplayV01(
  db: Database.Database,
  input: { config: VNextLocalOperatorPilotConfigV01; clock?: VNextLocalRuntimeClockV01 },
): VNextOperatorPilotProjectContinuityV01 {
  return db.transaction(() => projectContinuitySnapshotV01(db, input, "display"))();
}

function projectContinuitySnapshotV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    clock?: VNextLocalRuntimeClockV01;
  },
  mode: "strict" | "display",
): VNextOperatorPilotProjectContinuityV01 {
  assertVNextDurableSemanticStoreSchemaV01(db);
  const now = readVNextLocalRuntimeClockNowV01(
    input.clock,
    "operator_pilot_continuity_observed_at",
  );
  // Full history contributes to these counts. Retain relation identities and
  // bounded payload caches, rather than all historical protocol payloads.
  const proposalCache = new Map<string, EpisodeDeltaProposalV01>();
  const readProposal = (id: string): EpisodeDeltaProposalV01 | undefined => {
    const cached = proposalCache.get(id);
    if (cached) return cached;
    const record = readVNextCoreRecordV01(db, {
      ...input.config,
      record_kind: "episode_delta_proposal",
      record_id: id,
    });
    if (!record) return undefined;
    const proposal = validateContinuityProposalV01(db, record);
    if (proposalCache.size >= 128) proposalCache.delete(proposalCache.keys().next().value!);
    proposalCache.set(id, proposal);
    return proposal;
  };
  const readers = packetLineageReadersInsideReadV01(db, input.config, mode);
  const { readTransition } = readers;
  const receiptDecisionKeys = new Set<string>();
  let latestReceipt: StateTransitionReceiptV01 | null = null;
  for (const receipt of loadTransitionReceipts(db, input.config, readTransition)) {
    receiptDecisionKeys.add(
      `${receipt.source_decision.decision_id}\0${receipt.source_decision.decision_fingerprint}`,
    );
    latestReceipt = receipt;
  }
  // loadDecisions validates both proposal and candidate fingerprints. Preserve
  // the oldest-first input to the same per-candidate lineage sort as review.
  type DecisionIndexEntry = ReviewDecisionLineageComparableV01 & { accepted: boolean };
  const decisionsByProposal = new Map<string, Map<string, DecisionIndexEntry[]>>();
  for (const decision of loadDecisions(db, input.config, readProposal)) {
    const { proposal_id } = decision.source_proposal;
    const { candidate_id } = decision.candidate;
    const candidates = decisionsByProposal.get(proposal_id) ?? new Map<string, DecisionIndexEntry[]>();
    const history = candidates.get(candidate_id) ?? [];
    history.push({
      decision_id: decision.decision_id,
      decided_at: decision.decided_at,
      integrity: { fingerprint: decision.integrity.fingerprint },
      lineage: { prior_decisions: decision.lineage.prior_decisions },
      accepted: decision.decision === "accept" && decision.requested_transition_intent !== null,
    });
    candidates.set(candidate_id, history);
    decisionsByProposal.set(proposal_id, candidates);
  }
  let pendingAcceptedDecisionCount = 0;
  for (const candidates of decisionsByProposal.values()) {
    for (const history of candidates.values()) {
      const effective = history.sort(compareEffectiveReviewDecisionsV01)[0];
      if (
        effective?.accepted &&
        !receiptDecisionKeys.has(`${effective.decision_id}\0${effective.integrity.fingerprint}`)
      ) pendingAcceptedDecisionCount += 1;
    }
  }
  let pendingProposalCount = 0;
  for (const proposal of loadProposals(db, input.config)) {
    if (
      proposal.operational_friction_proposal
        ? proposal.proposed_deltas.some(
            (candidate) => !decisionsByProposal.get(proposal.proposal_id)?.has(candidate.candidate_id),
          )
        : !decisionsByProposal.has(proposal.proposal_id)
    ) pendingProposalCount += 1;
  }
  const stateEntries = readers.validateSemanticState();
  const targetHeads = listVNextSemanticTargetHeadsV01(db, {
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    limit: MAX_STATE_TARGETS + 1,
  });
  if (targetHeads.length > MAX_STATE_TARGETS) {
    throw continuityError("operator_pilot_target_head_bound_exceeded", 422);
  }
  validateTargetHeads(targetHeads, readTransition);
  const latestPacketBinding = currentPacketInsideReadV01(db, input.config, readers, mode);
  const latestPacket = latestPacketBinding?.packet ?? null;
  // Validate every page, including older records unrelated to the current task.
  // Keep only the last match in the existing (created_at, record_id) order.
  let latestContextUse: RunReceiptV01 | null = null;
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...input.config, record_kind: "run_receipt", order: "oldest_first",
  })) {
    const receipt = validatedContextUseReceiptV01(record);
    if (
      latestPacket && receipt &&
      receipt.task_context_packet_ref?.external_id === latestPacket.packet_id &&
      receipt.task_context_packet_ref.source_ref === latestPacket.integrity.fingerprint
    ) latestContextUse = receipt;
  }
  let latestContextUseReview: ContextUseReviewV01 | null = null;
  for (const review of loadContextUseReviews(db, input.config)) {
    if (
      latestContextUse &&
      review.later_task_run_receipt.receipt_id === latestContextUse.receipt_id &&
      review.later_task_run_receipt.receipt_fingerprint === latestContextUse.integrity.fingerprint
    ) latestContextUseReview = review;
  }
  const latestHead = targetHeads[0] ?? null;
  return {
    continuity_version: VNEXT_OPERATOR_PILOT_CONTINUITY_VERSION_V01,
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    pending_proposal_count: pendingProposalCount,
    pending_accepted_decision_count: pendingAcceptedDecisionCount,
    latest_applied_transition: latestReceipt
      ? {
          transition_receipt_id: latestReceipt.transition_receipt_id,
          transition_receipt_fingerprint: latestReceipt.integrity.fingerprint,
          proposal_id: latestReceipt.source_proposal.proposal_id,
          decision_id: latestReceipt.source_decision.decision_id,
          effect_count: latestReceipt.effects.length,
          applied_at: latestReceipt.applied_at,
          recorded_at: latestReceipt.recorded_at,
        }
      : null,
    current_accepted_state_count: stateEntries.length,
    latest_target_head_revision: latestHead
      ? {
          revision: latestHead.revision,
          presence: latestHead.presence,
          target_key: latestHead.target_key,
          transition_receipt_id: latestHead.source_transition_receipt_id,
          transition_receipt_fingerprint:
            latestHead.source_transition_receipt_fingerprint,
          updated_at: latestHead.updated_at,
        }
      : null,
    latest_compiled_packet: latestPacket
      ? {
          packet_id: latestPacket.packet_id,
          packet_fingerprint: latestPacket.integrity.fingerprint,
          generated_at: latestPacket.generated_at,
          expires_at: latestPacket.expires_at,
          accepted_state_count: latestPacket.selected_context.filter(
            (entry) => entry.entry_kind === "accepted_state_ref",
          ).length,
          lineage_kind: latestPacketBinding!.lineage_kind,
        }
      : null,
    packet_currentness: latestPacket
      ? latestPacketBinding!.projection_current
        ? packetCurrentness(latestPacket, now)
        : "stale"
      : "not_available",
    latest_context_use_receipt: latestContextUse
      ? {
          receipt_id: latestContextUse.receipt_id,
          receipt_fingerprint: latestContextUse.integrity.fingerprint,
          recorded_at: latestContextUse.recorded_at,
          task_context_packet_id:
            latestContextUse.task_context_packet_ref!.external_id,
          task_context_packet_fingerprint:
            latestContextUse.task_context_packet_ref!.source_ref!,
          trust_summary: structuredClone(latestContextUse.trust_summary),
        }
      : null,
    latest_context_use_review_status: latestContextUseReview
      ? {
          review_id: latestContextUseReview.review_id,
          review_fingerprint: latestContextUseReview.integrity.fingerprint,
          reviewed_at: latestContextUseReview.reviewed_at,
          presented: latestContextUseReview.usage.presented,
          presentation_basis:
            latestContextUseReview.usage_provenance?.presented.basis ?? null,
          actually_used: latestContextUseReview.usage.actually_used,
          actually_used_basis:
            latestContextUseReview.usage_provenance?.actually_used.basis ?? null,
          assessment: latestContextUseReview.assessment,
          assessment_basis:
            latestContextUseReview.usage_provenance?.assessment.basis ?? null,
          later_task_run_receipt_id:
            latestContextUseReview.later_task_run_receipt.receipt_id,
          later_task_run_receipt_fingerprint:
            latestContextUseReview.later_task_run_receipt.receipt_fingerprint,
        }
      : null,
    projection_is_read_only: true,
    semantic_authority_granted: false,
  };
}

export function inspectVNextOperatorPilotPacketLineageV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    packet_id: string;
    packet_fingerprint: string;
  },
): VNextOperatorPilotPacketLineageInspectionV01 {
  return db.transaction(() => inspectPacketLineageInsideReadV01(db, input, packetLineageReadersInsideReadV01(db, input.config)))();
}

/** Exact historical focus only. A packet may be an ancestor of the result
 * displayed by continuity. Use the same rules for both read-only views. */
export function inspectOperatorPacketForDisplayV01(
  db: Database.Database,
  input: Parameters<typeof inspectVNextOperatorPilotPacketLineageV01>[1],
): VNextOperatorPilotPacketLineageInspectionV01 {
  return db.transaction(() => inspectPacketLineageInsideReadV01(db, input, packetLineageReadersInsideReadV01(db, input.config, "display")))();
}

/** Current-work projection owns this synchronous read transaction. Its lazy
 * revision result (including failure) is private to the batch: no callback,
 * session handle or cached result can cross a write, request, scope or database.
 * Each packet still goes through its ordinary envelope, semantic and operational
 * lineage checks. A failed inspection stays a failed candidate, not empty history. */
export function inspectVNextOperatorPilotPacketLineagesV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    packets: Array<{ packet_id: string; packet_fingerprint: string }>;
  },
): Array<VNextOperatorPilotPacketLineageInspectionV01 | null> {
  return db.transaction(() => {
    const readers = packetLineageReadersInsideReadV01(db, input.config);
    return input.packets.map((identity) => {
      try {
        return inspectPacketLineageInsideReadV01(db, { ...identity, config: input.config }, readers);
      } catch {
        return null;
      }
    });
  })();
}

/** Historical inspection of immutable authored records. Resolve each exact identity
 * and validate its complete family in one display snapshot. No caller supplies
 * a history, an edge index or a validation result. */
export function validateHistoricalAuthoredSuccessorsV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  packets: ReadonlyArray<{ packet_id: string; packet_fingerprint: string }>,
  purpose: "recovery" | "result_detail" = "recovery",
) {
  return db.transaction(() => {
    const readers = packetLineageReadersInsideReadV01(db, config, "display");
    const { transition } = readers.readHistory();
    // A plausible last result can still have a competing sibling. Recovery
    // checks current work separately. Detail must prove it in this same read.
    if (transition && purpose === "result_detail") currentPacketInsideReadV01(db, config, readers, "display");
    for (const identity of packets) {
      const lineage = inspectPacketLineageInsideReadV01(db, { ...identity, config }, readers);
      if (lineage.lineage_kind !== "authored_successor_task") throw continuityError("operator_pilot_revision_profile_invalid", 409);
    }
    return { separateResult: transition !== null };
  })();
}

/** Private to a synchronous transaction owned by the caller. Nothing
 * escapes that invocation or survives a write; strict and nullable callers keep
 * their own failure handling. Packet-specific checks still run for every entry. */
function revisionLineageReaderInsideReadV01(
  db: Database.Database, config: VNextLocalOperatorPilotConfigV01, mode: "strict" | "display",
  readOrdinary: (packet: TaskContextPacketV01) => AuthoredSuccessorPacketLineageV01[],
) {
  let revisions: { value: Map<string, ReturnType<typeof inspectPreExecutionProjectWorkRevisionLineagesV01>[number]> } | { error: unknown } | undefined;
  const ordinary = new Map<string, AuthoredSuccessorPacketLineageV01>();
  let ordinaryFailure: { error: unknown } | undefined;
  const readRevision = (packet: TaskContextPacketV01) => {
    if (isOrdinarySuccessorRevisionV01(packet)) {
      if (ordinaryFailure) throw ordinaryFailure.error;
      if (!ordinary.has(packet.packet_id)) {
        try { for (const r of readOrdinary(packet)) ordinary.set(r.packet.packet_id, r); }
        catch (error) { ordinaryFailure = { error }; throw error; }
      }
      const found = ordinary.get(packet.packet_id);
      if (!found || found.packet.integrity.fingerprint !== packet.integrity.fingerprint) throw continuityError("operator_pilot_revision_missing", 409);
      return found;
    }
    if (!revisions) {
      try {
        const inspect = mode === "display"
          ? inspectHistoricalProjectWorkRevisionLineagesV01
          : inspectPreExecutionProjectWorkRevisionLineagesV01;
        revisions = { value: new Map(inspect(db, config).map(r => [r.packet.packet_id, r])) };
      }
      catch (error) { revisions = { error }; }
    }
    if ("error" in revisions) throw revisions.error;
    const lineage = revisions.value.get(packet.packet_id);
    if (!lineage || lineage.packet.integrity.fingerprint !== packet.integrity.fingerprint) throw new PreExecutionProjectWorkRevisionErrorV01("work_revision_packet_missing", 409);
    return lineage;
  };
  return {
    readRevision,
    // The first successful chain inspection validates every stored revision
    // packet through the same history reader. Don't start an inspection here.
    validatedRevisionPacket(id: string) {
      return revisions && "value" in revisions ? revisions.value.get(id)?.packet : undefined;
    },
  };
}

/** One synchronous snapshot per public read. Reuse successful state and
 * immutable receipt checks across history, target heads and packets. Never
 * carry a reader or a result into another request or database. */
function packetLineageReadersInsideReadV01(db: Database.Database, config: VNextLocalOperatorPilotConfigV01, mode: "strict" | "display" = "strict") {
  let transitionSession: VNextSemanticTransitionRelationReadSessionV01 | undefined;
  const readTransition: VNextSemanticTransitionRelationReadSessionV01 = (source) => {
    transitionSession ??= createValidatedVNextSemanticTransitionRelationReadSessionV01(db, config);
    return transitionSession(source);
  };
  let entries: ReturnType<typeof validateCurrentSemanticState> | undefined;
  let schemaChecked = false;
  let continuation: ReturnType<typeof readOperationalContinuationLineageStateV01> | undefined;
  // A separated tail has already been proved to be a semantic transition.
  // Even when it carries inherited authorship markers, it cannot be a
  // standalone authored edge. Use the same complete input for every ancestor.
  let history: ReturnType<typeof readOperatorPacketProjectionV01> | undefined;
  const readHistory = () => history ??= mode === "display"
    ? readOperatorPacketProjectionV01(db, config)
    : { records: readProjectWorkPacketHistoryV01(db, config), transition: null };
  let predecessors: Set<string> | undefined;
  const authoredPredecessors = () => predecessors ??= indexAuthoredSuccessorPredecessorsV01(readHistory().records);
  const inspectPrior = (prior: AuthoredSuccessorPacketLineageV01["prior_packet"]): VNextOperatorPilotPacketLineageInspectionV01 =>
    inspectPacketLineageInsideReadV01(db, { ...prior, config }, readers);
  const inspectAuthored = (packet: TaskContextPacketV01): AuthoredSuccessorPacketLineageV01 =>
    reconstructAuthoredSuccessorV01(db, { config, packet }, inspectPrior, id => authoredPredecessors().has(id));
  const readers = {
    readHistory,
    inspectPrior,
    inspectAuthored,
    assertSchema() {
      if (schemaChecked) return;
      assertVNextDurableSemanticStoreSchemaV01(db);
      schemaChecked = true;
    },
    hasContinuationSuccessor(packet: TaskContextPacketV01) {
      // Null proves absence in this snapshot. A failed read proves nothing.
      if (continuation === undefined) continuation = readOperationalContinuationLineageStateV01(db, config);
      return isOperationalContinuationPredecessorV01(continuation, {
        packet_id: packet.packet_id,
        packet_fingerprint: packet.integrity.fingerprint,
      });
    },
    readTransition,
    ...revisionLineageReaderInsideReadV01(db, config, mode, packet =>
      reconstructOrdinarySuccessorRevisionsV01(db, config, packet, readHistory().records, authoredPredecessors(), inspectAuthored)),
    validateSemanticState: () => entries ??= validateCurrentSemanticState(db, config, readTransition),
  };
  return readers;
}

function inspectPacketLineageInsideReadV01(
  db: Database.Database,
  input: { config: VNextLocalOperatorPilotConfigV01; packet_id: string; packet_fingerprint: string },
  readers: ReturnType<typeof packetLineageReadersInsideReadV01>,
): VNextOperatorPilotPacketLineageInspectionV01 {
  readers.assertSchema();
  const packet = loadPacket(
    db,
    input.config,
    input.packet_id,
    input.packet_fingerprint,
    readers.validatedRevisionPacket(input.packet_id),
  );
  return inspectLoadedLineageV01(db, input, packet, readers);
}

function inspectLoadedLineageV01(
  db: Database.Database,
  input: { config: VNextLocalOperatorPilotConfigV01 },
  packet: TaskContextPacketV01,
  readers: ReturnType<typeof packetLineageReadersInsideReadV01>,
): VNextOperatorPilotPacketLineageInspectionV01 {
  const currentEntries = readers.validateSemanticState();
  const { readRevision } = readers;
  if (isStatelessTerminalSuccessor(packet)) return reconstructStatelessTerminalSuccessor(db, { config: input.config, packet }, readers.inspectPrior);
  if (isStatelessReplacement(packet)) return reconstructStatelessReplacement(db, { config: input.config, packet }, readers.inspectPrior);
  if (packet.compatibility.source_contracts.includes(PROSPECTIVE_PREPARATION_PACKET)) {
    const grantRef = packet.capability_grant?.grant_external_ref;
    if (!grantRef?.source_ref) throw continuityError("prospective_preparation_grant_missing", 409);
    const grant = readBoundedAutomationCapabilityGrantV01(db, { ...input.config, grant_id: grantRef.external_id, grant_fingerprint: grantRef.source_ref });
    const work = readCurrentVNextAutomationWorkSnapshotV01(db, { ...input.config, work_id: grant.work_source_ref.external_id })?.source;
    if (!work || work.source_grant_record_status !== "explicit_preparation_authorization" || work.operation_profile !== SELECTED_SOURCE_INSPECTION ||
      !grant.source_grant_ref.source_ref) throw continuityError("prospective_preparation_work_missing", 409);
    const authorization = readProspectiveAuthorization(db, { ...input.config, grant_id: grant.source_grant_ref.external_id, grant_fingerprint: grant.source_grant_ref.source_ref });
    if (canonicalizeProtocolValueV01(prospectiveAuthorizationSummary(authorization)) !== canonicalizeProtocolValueV01(work.source_capability_grant) ||
      authorization.request.packet_id !== work.source_packet.packet_id || authorization.request.packet_fingerprint !== work.source_packet.packet_fingerprint ||
      grant.root_fingerprint !== authorization.request.root_fingerprint || grant.control_revision !== authorization.request.control_revision ||
      grant.budget.max_commands !== 0 || grant.budget.max_runtime_ms > authorization.request.budget.max_runtime_ms ||
      Date.parse(grant.issued_at) < Date.parse(authorization.issued_at) || Date.parse(grant.expires_at) > Date.parse(authorization.expires_at))
      throw continuityError("prospective_preparation_authorization_conflict", 409);
    // Authorization's source reader requires a null-grant authored packet, so
    // this recursion cannot follow another preparation or an authority cycle.
    const prior = readers.inspectPrior(work.source_packet);
    const expected = buildBoundedAutomationTaskContextPacketV01({ ...input.config, source_packet: prior.packet, work, grant,
      work_ref: createAutomationWorkRefV01(work), grant_ref: createBoundedAutomationGrantRefV01(grant), generated_at: packet.generated_at });
    if (canonicalizeProtocolValueV01(expected) !== canonicalizeProtocolValueV01(packet)) throw continuityError("prospective_preparation_packet_conflict", 409);
    return { lineage_kind: "bounded_preparation", packet, prior_packet: work.source_packet, projection_current: prior.projection_current, source_transition_receipt: null };
  }
  if (isOrdinarySuccessorRevisionV01(packet)) {
    const lineage = readRevision(packet);
    if (lineage.lineage_kind !== "authored_successor_task") throw continuityError("operator_pilot_revision_profile_invalid", 409);
    return lineage;
  }
  if (isStandaloneAuthoredSuccessorV01(packet)) {
    return readers.inspectAuthored(packet);
  }
  if (
    packet.compatibility.source_contracts.includes(
      SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01,
    )
  ) {
    const lineage = inspectSourceLinkedOperationalContinuationLineageV01(db, {
      workspace_id: input.config.workspace_id,
      project_id: input.config.project_id,
      packet_id: packet.packet_id,
      packet_fingerprint: packet.integrity.fingerprint,
    });
    return {
      lineage_kind: "source_linked_operational_continuation",
      packet,
      prior_packet: {
        packet_id: lineage.prior_packet.packet_id,
        packet_fingerprint: lineage.prior_packet.integrity.fingerprint,
      },
      projection_current: lineage.projection_current,
      source_transition_receipt: null,
      admission_id: lineage.admission.admission_id,
      admission_fingerprint: lineage.admission.integrity.fingerprint,
      materialization_id:
        lineage.admission.acgc5a_materialization_identity.materialization_id,
      materialization_fingerprint:
        lineage.admission.acgc5a_materialization_identity
          .materialization_fingerprint,
      operational_continuation_admission_ref: {
        ref_version: "external_ref.v0.1",
        ref_type: "operational_continuation_admission",
        external_id: lineage.admission.admission_id,
        trust_class: "direct_local_observation",
        observed_at: lineage.admission.authenticated_action.admitted_at,
        source_ref: lineage.admission.integrity.fingerprint,
        compatibility_namespace: lineage.admission.admission_version,
      },
      operational_continuation_materialization_ref: {
        ref_version: "external_ref.v0.1",
        ref_type: "source_linked_operational_continuation",
        external_id:
          lineage.admission.acgc5a_materialization_identity.materialization_id,
        trust_class: "direct_local_observation",
        observed_at: packet.generated_at,
        source_ref:
          lineage.admission.acgc5a_materialization_identity
            .materialization_fingerprint,
        compatibility_namespace:
          SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01,
      },
      immediate_prior_packet_ref: {
        ref_version: "external_ref.v0.1",
        ref_type: "task_context_packet",
        external_id: lineage.prior_packet.packet_id,
        trust_class: "direct_local_observation",
        observed_at: lineage.prior_packet.generated_at,
        source_ref: lineage.prior_packet.integrity.fingerprint,
        compatibility_namespace: lineage.prior_packet.packet_version,
      },
      semantic_transition_created: false,
      execution_authority_granted: false,
    };
  }
  const hasContinuationSuccessor = readers.hasContinuationSuccessor(packet);
  if (
    packet.compatibility.source_contracts.includes(
      VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
    )
  ) {
    const lineage = validateCompiledPacketLineage(db, input.config, packet, readers.readTransition, currentEntries);
    return hasContinuationSuccessor
      ? { ...lineage, projection_current: false }
      : lineage;
  }
  if (
    packet.compatibility.source_contracts.some(contract => (contract === PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01 || contract === PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01))
  ) {
    const lineage = readRevision(packet);
    if (lineage.lineage_kind === "authored_successor_task") throw continuityError("operator_pilot_revision_profile_invalid", 409);
    return {
      lineage_kind: lineage.lineage_kind,
      packet,
      prior_packet: {
        packet_id: lineage.prior_packet.packet_id,
        packet_fingerprint: lineage.prior_packet.integrity.fingerprint,
      },
      projection_current:
        lineage.projection_current && !hasContinuationSuccessor,
      source_transition_receipt: null,
      revision_definition_ref: lineage.revision_definition_ref,
      revision_request_ref: lineage.revision_request_ref,
      operator_action_ref: lineage.operator_action_ref,
      immediate_prior_packet_ref: lineage.immediate_prior_packet_ref,
      origin_first_work_definition_ref:
        lineage.origin_first_work_definition_ref,
    };
  }
  if (
    packet.compatibility.source_contracts.includes(
      INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
    )
  ) {
    const lineage = inspectInitialProjectWorkPacketLineageV01(db, {
      workspace_id: input.config.workspace_id,
      project_id: input.config.project_id,
      packet,
    });
    return {
      lineage_kind: "initial_user_defined",
      packet,
      prior_packet: null,
      projection_current:
        lineage.projection_current && !hasContinuationSuccessor,
      source_transition_receipt: null,
      first_work_definition_ref: lineage.definition_ref,
      first_work_request_ref: lineage.request_ref,
      operator_action_ref: lineage.operator_action_ref,
    };
  }
  throw continuityError("operator_pilot_handoff_packet_not_compiled", 409);
}

export function resolveVNextOperatorPilotPendingContextUseReviewV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    continuity: VNextOperatorPilotProjectContinuityV01;
  },
): VNextOperatorPilotPendingContextUseReviewV01 | null {
  const receipt = input.continuity.latest_context_use_receipt;
  const packet = input.continuity.latest_compiled_packet;
  if (!receipt || !packet) return null;
  const review = input.continuity.latest_context_use_review_status;
  if (
    review?.later_task_run_receipt_id === receipt.receipt_id &&
    review.later_task_run_receipt_fingerprint === receipt.receipt_fingerprint
  ) {
    return null;
  }
  if (
    receipt.task_context_packet_id !== packet.packet_id ||
    receipt.task_context_packet_fingerprint !== packet.packet_fingerprint
  ) {
    throw continuityError(
      "operator_pilot_context_use_packet_binding_conflict",
      422,
    );
  }
  const packetLineage = inspectVNextOperatorPilotPacketLineageV01(db, {
    config: input.config,
    packet_id: packet.packet_id,
    packet_fingerprint: packet.packet_fingerprint,
  });
  if (packetLineage.lineage_kind !== "semantic_transition") return null;
  const transition = loadValidatedVNextSemanticTransitionRelationV01(db, {
    workspace_id: input.config.workspace_id,
    project_id: input.config.project_id,
    transition_receipt_id:
      packetLineage.source_transition_receipt.transition_receipt_id,
    transition_receipt_fingerprint:
      packetLineage.source_transition_receipt.transition_receipt_fingerprint,
  });
  return {
    later_run_receipt_id: receipt.receipt_id,
    later_run_receipt_fingerprint: receipt.receipt_fingerprint,
    packet_id: packet.packet_id,
    packet_fingerprint: packet.packet_fingerprint,
    transition_receipt_id: transition.receipt.transition_receipt_id,
    transition_receipt_fingerprint: transition.receipt.integrity.fingerprint,
    proposal_id: transition.proposal.proposal_id,
    proposal_fingerprint: transition.proposal.integrity.fingerprint,
  };
}

function* loadProposals(db: Database.Database, config: VNextLocalOperatorPilotConfigV01) {
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...config, record_kind: "episode_delta_proposal", order: "oldest_first",
  })) yield validateContinuityProposalV01(db, record);
}

function validateContinuityProposalV01(db: Database.Database, record: VNextCoreRecordEnvelopeV01) {
  if (validateEpisodeDeltaProposalV01(record.payload).status !== "valid") {
    throw continuityError("operator_pilot_continuity_proposal_invalid", 422);
  }
  const proposal = record.payload as EpisodeDeltaProposalV01;
  if (proposal.project_verify_lifecycle) {
    assertPersistedProjectVerifyLifecycleProposalSourceBoundV01(db, proposal);
  }
  assertEnvelope(
    record,
    proposal.workspace_id,
    proposal.project_id,
    proposal.integrity.fingerprint,
    proposal.proposal_id,
    proposal.created_at,
    proposal.operation_revision?.admission_idempotency_key ??
      proposal.source_assessment?.admission_idempotency_key ??
      (proposal.operational_friction_proposal
        ? deriveOperationalFrictionProposalAdmissionIdentityV01({
            workspace_id: proposal.workspace_id,
            project_id: proposal.project_id,
            proposal,
          }).idempotency_key
        : null) ??
      (proposal.project_verify_lifecycle
        ? deriveProjectVerifyLifecycleProposalAdmissionIdentityV01({
            workspace_id:
              proposal.project_verify_lifecycle.lifecycle_binding.workspace_id,
            project_id:
              proposal.project_verify_lifecycle.lifecycle_binding.project_id,
            entity_kind:
              proposal.project_verify_lifecycle.lifecycle_binding.entity_kind,
            family_id:
              proposal.project_verify_lifecycle.lifecycle_binding.family_id,
            selected_record_ref:
              proposal.project_verify_lifecycle.lifecycle_binding
                .selected_record_ref,
          }).admission_idempotency_key
        : null) ??
      (proposal.strategic_advantage_transfer
        ? createProtocolSha256V01(
            canonicalizeProtocolValueV01({
              purpose:
                STRATEGIC_ADVANTAGE_TRANSFER_PROFILE_VERSION_V01,
              analysis_identity:
                proposal.strategic_advantage_transfer.analysis_identity,
            }),
          )
        : null) ??
      null,
  );
  return proposal;
}

function* loadDecisions(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  readProposal: (id: string) => EpisodeDeltaProposalV01 | undefined,
) {
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...config, record_kind: "review_decision", order: "oldest_first",
  })) {
    if (validateReviewDecisionV01(record.payload).status !== "valid") {
      throw continuityError("operator_pilot_continuity_decision_invalid", 422);
    }
    const decision = record.payload as ReviewDecisionV01;
    const proposal = readProposal(decision.source_proposal.proposal_id);
    if (
      !proposal ||
      validateReviewDecisionAgainstEpisodeDeltaProposalV01(decision, proposal).status !== "valid"
    ) {
      throw continuityError("operator_pilot_continuity_decision_relation_invalid", 422);
    }
    assertEnvelope(record, decision.workspace_id, decision.project_id, decision.integrity.fingerprint, decision.decision_id, decision.decided_at, record.idempotency_key);
    const provenance = validateVNextOperatorPilotReviewDecisionProvenanceV01(
      db,
      {
        config,
        proposal,
        decision,
        authenticated_session_id: null,
      },
    );
    if (provenance.pilot_session_bound) yield decision;
  }
}

function* loadTransitionReceipts(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  readTransition: VNextSemanticTransitionRelationReadSessionV01,
) {
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...config, record_kind: "state_transition_receipt", order: "oldest_first",
  })) {
    if (validateStateTransitionReceiptV01(record.payload).status !== "valid") {
      throw continuityError("operator_pilot_continuity_receipt_invalid", 422);
    }
    const receipt = record.payload as StateTransitionReceiptV01;
    const transition = readTransition({
      transition_receipt_id: receipt.transition_receipt_id,
      transition_receipt_fingerprint: receipt.integrity.fingerprint,
    });
    if (
      validateVNextOperatorPilotReviewDecisionProvenanceV01(db, {
        config,
        proposal: transition.proposal,
        decision: transition.decision,
        authenticated_session_id: null,
      }).status !== "valid"
    ) {
      throw continuityError(
        "operator_pilot_continuity_decision_provenance_invalid",
        422,
      );
    }
    if (
      validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01(db, {
        config,
        proposal: transition.proposal,
        decision: transition.decision,
        gate: transition.gate_record,
      }).status !== "valid"
    ) {
      throw continuityError(
        "operator_pilot_continuity_gate_provenance_invalid",
        422,
      );
    }
    assertEnvelope(record, receipt.workspace_id, receipt.project_id, receipt.integrity.fingerprint, receipt.transition_receipt_id, receipt.recorded_at, receipt.idempotency_key);
    yield receipt;
  }
}

function validateCurrentSemanticState(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  readTransition: VNextSemanticTransitionRelationReadSessionV01 = (source) =>
    loadValidatedVNextSemanticTransitionRelationV01(db, {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
      ...source,
    }),
) {
  assertVNextSemanticProjectionPresenceV01(db, config);
  const entries = listVNextSemanticStateEntriesV01(db, config);
  if (entries.length > MAX_STATE_TARGETS) {
    throw continuityError("operator_pilot_semantic_state_bound_exceeded", 422);
  }
  for (const entry of entries) {
    const head = readVNextSemanticTargetHeadV01(db, {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
      target_key: entry.target_key,
    });
    if (
      !head ||
      head.presence !== "present" ||
      head.revision !== entry.revision ||
      head.current_state_fingerprint !== entry.state_fingerprint ||
      head.source_transition_receipt_id !== entry.source_transition_receipt_id ||
      head.source_transition_receipt_fingerprint !== entry.source_transition_receipt_fingerprint ||
      head.updated_at !== entry.updated_at ||
      deriveVNextSemanticTargetKeyV01(entry.target_ref) !== entry.target_key
    ) {
      throw continuityError("operator_pilot_semantic_projection_head_drift", 422);
    }
    const state = readVNextCoreRecordV01(db, {
      record_kind: "semantic_state",
      record_id: entry.state_ref.external_id,
      workspace_id: config.workspace_id,
      project_id: config.project_id,
    });
    if (!state) throw continuityError("operator_pilot_semantic_state_missing", 422);
    const rebuilt = rebuildVNextPersistedSemanticStateV01(state.payload);
    assertEnvelope(state, rebuilt.workspace_id, rebuilt.project_id, rebuilt.integrity.fingerprint, rebuilt.semantic_state_record_id, rebuilt.created_at, null);
    if (
      rebuilt.target_key !== entry.target_key ||
      rebuilt.state_content_fingerprint !== entry.state_fingerprint ||
      rebuilt.bounded_state_summary !== entry.bounded_state_summary ||
      rebuilt.source_proposal_id !== entry.source_proposal_id ||
      rebuilt.source_proposal_fingerprint !== entry.source_proposal_fingerprint ||
      rebuilt.source_candidate_id !== entry.source_candidate_id ||
      rebuilt.source_candidate_fingerprint !== entry.source_candidate_fingerprint ||
      canonicalizeProtocolValueV01(rebuilt.target_ref) !==
        canonicalizeProtocolValueV01(entry.target_ref) ||
      canonicalizeProtocolValueV01(rebuilt.state_ref) !== canonicalizeProtocolValueV01(entry.state_ref)
    ) {
      throw continuityError("operator_pilot_semantic_state_projection_drift", 422);
    }
    const transition = readTransition({
      transition_receipt_id: entry.source_transition_receipt_id,
      transition_receipt_fingerprint: entry.source_transition_receipt_fingerprint,
    });
    const stateCandidate = appliedStateCandidateBindingV01(transition);
    const effect = transition.receipt.effects.find(
      (item) => deriveVNextSemanticTargetKeyV01(item.target_ref) === entry.target_key,
    );
    if (
      !effect ||
      effect.after_state.presence !== "present" ||
      effect.after_state.state_fingerprint !== entry.state_fingerprint ||
      canonicalizeProtocolValueV01(effect.after_state.state_ref) !==
        canonicalizeProtocolValueV01(entry.state_ref) ||
      transition.receipt.recorded_at !== entry.updated_at ||
      transition.receipt.source_proposal.proposal_id !== entry.source_proposal_id ||
      transition.receipt.source_proposal.proposal_fingerprint !==
        entry.source_proposal_fingerprint ||
      rebuilt.source_decision_id !== transition.decision.decision_id ||
      rebuilt.source_decision_fingerprint !== transition.decision.integrity.fingerprint ||
      !stateCandidate || stateCandidate.candidate_id !== entry.source_candidate_id ||
      stateCandidate.candidate_fingerprint !== entry.source_candidate_fingerprint
    ) {
      throw continuityError("operator_pilot_semantic_state_receipt_drift", 422);
    }
  }
  return entries;
}

function validateTargetHeads(
  heads: ReturnType<typeof listVNextSemanticTargetHeadsV01>,
  readTransition: VNextSemanticTransitionRelationReadSessionV01,
): void {
  for (const head of heads) {
    const transition = readTransition({
      transition_receipt_id: head.source_transition_receipt_id,
      transition_receipt_fingerprint:
        head.source_transition_receipt_fingerprint,
    });
    const effect = transition.receipt.effects.find(
      (item) => deriveVNextSemanticTargetKeyV01(item.target_ref) === head.target_key,
    );
    const intended = transition.gate_record.intended_effects.find(
      (item) => item.target_key === head.target_key,
    );
    if (
      !effect ||
      !intended ||
      intended.expected_revision !== head.revision ||
      transition.receipt.recorded_at !== head.updated_at ||
      effect.after_state.presence !== head.presence ||
      effect.after_state.state_fingerprint !== head.current_state_fingerprint
    ) {
      throw continuityError("operator_pilot_target_head_receipt_drift", 422);
    }
  }
}

/** Only a validated immediate edge supersedes a packet. A sparse predecessor
 * can still match the current projection, and independent tips cannot be
 * ordered by timestamp, packet ID or lineage kind. */
export function resolveCurrentProjectWorkLineageV01(
  lineages: readonly VNextOperatorPilotPacketLineageInspectionV01[],
) {
  const superseded = new Set<string>();
  for (const lineage of lineages) {
    const prior = lineage.prior_packet;
    if (prior) superseded.add(`${prior.packet_id}|${prior.packet_fingerprint}`);
    if (lineage.lineage_kind === "semantic_transition" && lineage.automation_source_packet) {
      const source = lineage.automation_source_packet;
      superseded.add(`${source.packet_id}|${source.packet_fingerprint}`);
    }
  }
  let current: VNextOperatorPilotPacketLineageInspectionV01 | null = null;
  for (const lineage of lineages) {
    const { packet } = lineage;
    if (!lineage.projection_current || superseded.has(`${packet.packet_id}|${packet.integrity.fingerprint}`)) continue;
    if (current) return { current: null, ambiguous: true };
    current = lineage;
  }
  return { current, ambiguous: false };
}

/** Packet currentness is shared by preparation readers. It validates packet and
 * semantic lineage, not the separate operator-specific review projection. */
export function readCurrentProjectWorkPacketLineageV01(db: Database.Database, config: VNextLocalOperatorPilotConfigV01) {
  return db.transaction(() => currentPacketInsideReadV01(db, config, packetLineageReadersInsideReadV01(db, config)))();
}

/** Projection only. A successful historical semantic write could have used up
 * the last bytes after reading its input. Never infer currentness from ordering:
 * prove the scoped packet, prior, receipt and state with the normal inspector.
 * A generic tail, a stale result or a second overflow stays unavailable. */
export function readOperatorPacketProjectionV01(db: Database.Database, config: VNextLocalOperatorPilotConfigV01) {
  const { records, separate } = readProjectWorkPacketProjectionInputsV01(db, config);
  if (!separate) return { records, transition: null };
  const inspection = inspectVNextOperatorPilotPacketLineageV01(db, {
    config, packet_id: separate.record_id, packet_fingerprint: separate.fingerprint,
  });
  if (inspection.lineage_kind !== "semantic_transition" || !inspection.projection_current ||
      inspection.packet.compatibility.source_contracts.includes(VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01) ||
      !records.some(r => r.record_id === inspection.prior_packet.packet_id && r.fingerprint === inspection.prior_packet.packet_fingerprint)) {
    throw new ProjectWorkPacketHistoryReadErrorV01("read_budget_exceeded");
  }
  return { records, transition: inspection };
}

/** The compiler, replay and detail readers must see the same direct edges
 * as current work. Only display may resolve the historical overflow result.
 * The caller owns the transaction. Never cache these inspections across writes. */
export function readProjectWorkPacketLineagesV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  mode: "strict" | "proposal_detail" = "strict",
) {
  if (!db.inTransaction) throw new Error("project_work_packet_snapshot_required");
  const readers = packetLineageReadersInsideReadV01(db, config, mode === "strict" ? "strict" : "display");
  return projectWorkPacketLineagesInsideReadV01(db, config, readers, mode).lineages;
}

function currentPacketInsideReadV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  readers: ReturnType<typeof packetLineageReadersInsideReadV01>,
  mode: "strict" | "display" = "strict",
) {
  const { lineages, separate } = projectWorkPacketLineagesInsideReadV01(db, config, readers, mode);
  const { current, ambiguous } = resolveCurrentProjectWorkLineageV01(lineages);
  if (ambiguous || (separate && current !== separate))
    throw continuityError("operator_pilot_current_packet_ambiguous", 409);
  return current;
}

// Proposal detail has historically excluded bounded copies carrying only a
// compiler marker. The original packet can already carry a capability grant.
// A queued source, work item or preparation profile must still be inspected,
// even if its grant is missing. Never filter current work, a write or a retry.
function isUnboundBoundedCopy(packet: TaskContextPacketV01) {
  const { source_contracts: contracts, source_refs: refs } = packet.compatibility;
  return contracts.includes(VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01) &&
    contracts.includes(VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01) &&
    !contracts.includes(PROSPECTIVE_PREPARATION_PACKET) &&
    !contracts.includes(SELECTED_SOURCE_INSPECTION) &&
    !contracts.includes(LOCAL_PROJECT_ROOT_VERIFICATION_WORK_PROFILE_V01) &&
    !isStatelessTerminalSuccessor(packet) && !isStatelessReplacement(packet) &&
    (typeof packet.work_ref === "string" || packet.work_ref?.ref_type !== "automation_work_item") &&
    !refs.some(ref => ref.compatibility_namespace === VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01 ||
      ref.compatibility_namespace === BOUNDED_AUTOMATION_CYCLE_PROFILE_V01);
}

function projectWorkPacketLineagesInsideReadV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  readers: ReturnType<typeof packetLineageReadersInsideReadV01>,
  mode: "strict" | "display" | "proposal_detail",
) {
  readers.assertSchema();
  // Preserve the scoped lookup and idempotency check even for filtered
  // history. Only the history owner supplies a validated payload here.
  const { records, transition } = readers.readHistory();
  const lineages = records
    .map((record) => loadPacket(db, config, record.record_id, record.fingerprint, record.packet))
    .filter((packet) => mode !== "proposal_detail" || !isUnboundBoundedCopy(packet))
    .filter(
      (packet) =>
        isStatelessTerminalSuccessor(packet) || isStatelessReplacement(packet) || packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_TASK_V01) ||
        packet.compatibility.source_contracts.includes(PROSPECTIVE_PREPARATION_PACKET) ||
        // Removing a compiler marker cannot hide a recorded predecessor.
        packet.compatibility.source_refs.some(ref => ref.ref_type === "task_context_packet" &&
          ref.compatibility_namespace === VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01) ||
        packet.compatibility.source_contracts.includes(
          VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
        ) ||
        packet.compatibility.source_contracts.includes(
          INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
        ) ||
        packet.compatibility.source_contracts.some(contract => (contract === PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01 || contract === PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01)) ||
        packet.compatibility.source_contracts.includes(
          SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01,
        ),
    )
    .map((packet) => inspectLoadedLineageV01(db, { config }, packet, readers));
  if (transition) lineages.push(transition);
  return { lineages, separate: transition };
}

function validateCompiledPacketLineage(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  packet: TaskContextPacketV01,
  readTransition: VNextSemanticTransitionRelationReadSessionV01,
  currentEntries: ReturnType<typeof validateCurrentSemanticState>,
): VNextOperatorPilotTransitionPacketLineageInspectionV01 {
  if (
    !packet.compatibility.source_contracts.includes(
      VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
    )
  ) {
    throw continuityError("operator_pilot_handoff_packet_not_compiled", 409);
  }
  // Normalization must not hide duplicate raw compiler references.
  const refs = packet.compatibility.source_refs;
  if (uniqueProtocolValuesV01(refs).length !== refs.length) {
    throw continuityError("operator_pilot_compiled_packet_lineage_invalid", 422);
  }
  const priorRefs = packet.compatibility.source_refs.filter(
    (ref) =>
      ref.ref_type === "task_context_packet" &&
      ref.compatibility_namespace ===
        VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
  );
  const receiptRefs = packet.compatibility.source_refs.filter(
    (ref) =>
      ref.ref_type === "state_transition_receipt" &&
      ref.compatibility_namespace ===
        "augnes.vnext.state-transition-receipt.v0.1",
  );
  if (priorRefs.length === 0 || receiptRefs.length === 0) {
    throw continuityError("operator_pilot_compiled_packet_lineage_ambiguous", 422);
  }
  const priorCandidates = priorRefs.map((priorRef) => {
    if (!priorRef.source_ref) {
      throw continuityError("operator_pilot_compiled_packet_lineage_invalid", 422);
    }
    const priorPacket = loadPacket(
      db,
      config,
      priorRef.external_id,
      priorRef.source_ref,
    );
    const expectedPriorRef = {
      ref_version: "external_ref.v0.1" as const,
      ref_type: "task_context_packet",
      external_id: priorPacket.packet_id,
      trust_class: "derived_interpretation" as const,
      observed_at: priorPacket.generated_at,
      source_ref: priorPacket.integrity.fingerprint,
      compatibility_namespace:
        VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
    };
    if (
      canonicalizeProtocolValueV01(priorRef) !==
      canonicalizeProtocolValueV01(expectedPriorRef)
    ) {
      throw continuityError("operator_pilot_compiled_packet_provenance_mismatch", 422);
    }
    return priorPacket;
  });
  const immediatePrior = resolveImmediatePersistedSemanticPriorPacketV01({
    packet,
    prior_packets: priorCandidates,
  });
  if (immediatePrior.status !== "resolved") {
    throw continuityError("operator_pilot_compiled_packet_lineage_ambiguous", 422);
  }
  // Validate every candidate in one read snapshot. Shared immutable ancestors
  // need one exact validation here; the bounded session never escapes this read.
  const transitionCandidates = db.transaction(() => {
    return receiptRefs.map((receiptRef) => {
      if (!receiptRef.source_ref) {
        throw continuityError("operator_pilot_compiled_packet_lineage_invalid", 422);
      }
      const transition = readTransition({
        transition_receipt_id: receiptRef.external_id,
        transition_receipt_fingerprint: receiptRef.source_ref,
      });
      if (
        canonicalizeProtocolValueV01(receiptRef) !==
        canonicalizeProtocolValueV01(
          createStateTransitionReceiptLineageRefV01(transition.receipt),
        )
      ) {
        throw continuityError("operator_pilot_compiled_packet_provenance_mismatch", 422);
      }
      return transition;
    });
  })();
  const relations = transitionCandidates.flatMap((transition) => {
      const relation = validateSemanticTransitionFullChainV01({
        ...transition.eligibility_input,
        receipt: transition.receipt,
        prior_packet: immediatePrior.prior_packet,
        later_packet: packet,
      });
      return relation.status === "valid"
        ? [{ priorPacket: immediatePrior.prior_packet, transition }]
        : [];
    });
  if (relations.length !== 1) {
    throw continuityError("operator_pilot_compiled_packet_lineage_ambiguous", 422);
  }
  const { priorPacket, transition } = relations[0]!;
  const affectedCurrent = transition.receipt.effects.every((effect) => {
    const targetKey = deriveVNextSemanticTargetKeyV01(effect.target_ref);
    const head = readVNextSemanticTargetHeadV01(db, {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
      target_key: targetKey,
    });
    const intended = transition.gate_record.intended_effects.find(
      (item) => item.target_key === targetKey,
    );
    if (
      !head ||
      !intended ||
      head.revision !== intended.expected_revision ||
      head.source_transition_receipt_id !==
        transition.receipt.transition_receipt_id ||
      head.source_transition_receipt_fingerprint !==
        transition.receipt.integrity.fingerprint ||
      head.presence !== effect.after_state.presence ||
      head.current_state_fingerprint !== effect.after_state.state_fingerprint
    ) {
      return false;
    }
    const projection = readVNextSemanticStateEntryV01(db, {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
      target_key: targetKey,
    });
    return effect.after_state.presence === "absent"
      ? projection === null
      : !!projection &&
          projection.source_transition_receipt_id ===
            transition.receipt.transition_receipt_id &&
          projection.state_fingerprint === effect.after_state.state_fingerprint &&
          canonicalizeProtocolValueV01(projection.state_ref) ===
            canonicalizeProtocolValueV01(effect.after_state.state_ref);
  });
  const packetSelections = packet.selected_context.filter(
    (entry) => entry.entry_kind === "accepted_state_ref",
  );
  // Packet selection is bounded working context. Omitted canonical states do
  // not make it stale; every state it actually selects must still be current.
  const selectionCurrent =
    packetSelections.every((entry) =>
      currentEntries.some(
        (projection) =>
          entry.source_ref === projection.state_fingerprint &&
          canonicalizeProtocolValueV01(entry.external_ref) ===
            canonicalizeProtocolValueV01(projection.state_ref),
      ),
    );
  // A bounded cycle preserves the original transition and its semantic prior.
  // Only the exact work + grant compilation can also supersede its queued source.
  // A later semantic reselection inherits the same work and uses its own prior.
  let automationSource: VNextOperatorPilotTransitionPacketLineageInspectionV01["automation_source_packet"];
  if (packet.compatibility.source_contracts.includes(VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01) &&
      canonicalizeProtocolValueV01(packet.work_ref) !== canonicalizeProtocolValueV01(priorPacket.work_ref)) {
    const ref = packet.capability_grant?.grant_external_ref;
    if (!ref?.source_ref) throw continuityError("operator_pilot_automation_grant_missing", 409);
    const grant = readBoundedAutomationCapabilityGrantV01(db, { ...config, grant_id: ref.external_id, grant_fingerprint: ref.source_ref });
    const work = readCurrentVNextAutomationWorkSnapshotV01(db, { ...config, work_id: grant.work_source_ref.external_id })?.source;
    if (!work || work.operation_profile === SELECTED_SOURCE_INSPECTION) throw continuityError("operator_pilot_automation_work_invalid", 409);
    const source = loadPacket(db, config, work.source_packet.packet_id, work.source_packet.packet_fingerprint);
    const expected = buildBoundedAutomationTaskContextPacketV01({ ...config, source_packet: source, work, grant,
      work_ref: createAutomationWorkRefV01(work), grant_ref: createBoundedAutomationGrantRefV01(grant), generated_at: packet.generated_at });
    if (canonicalizeProtocolValueV01(expected) !== canonicalizeProtocolValueV01(packet))
      throw continuityError("operator_pilot_automation_packet_conflict", 409);
    automationSource = work.source_packet;
  }
  return {
    lineage_kind: "semantic_transition",
    packet,
    ...(automationSource ? { automation_source_packet: automationSource } : {}),
    prior_packet: {
      packet_id: priorPacket.packet_id,
      packet_fingerprint: priorPacket.integrity.fingerprint,
    },
    projection_current: affectedCurrent && selectionCurrent,
    source_transition_receipt: {
      transition_receipt_id: transition.receipt.transition_receipt_id,
      transition_receipt_fingerprint: transition.receipt.integrity.fingerprint,
    },
  };
}

function loadPacket(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  packetId: string,
  packetFingerprint: string,
  validatedHistoryPacket?: TaskContextPacketV01,
): TaskContextPacketV01 {
  const record = readVNextCoreRecordV01(db, {
    record_kind: "task_context_packet",
    record_id: packetId,
    workspace_id: config.workspace_id,
    project_id: config.project_id,
  });
  if (!record) throw continuityError("operator_pilot_packet_missing", 404);
  if (record.fingerprint !== packetFingerprint) throw continuityError("operator_pilot_packet_fingerprint_mismatch", 409);
  const packet = record.payload as TaskContextPacketV01;
  // Both payloads are canonical JSON from the Core reader in this transaction.
  // A matching ID and stored fingerprint alone cannot prove payload equality.
  const samePayload = validatedHistoryPacket && JSON.stringify(packet) === JSON.stringify(validatedHistoryPacket);
  if (!samePayload && validateTaskContextPacketV01(packet, { evaluated_at: packet?.generated_at ?? "" }).status !== "valid") {
    throw continuityError("operator_pilot_packet_invalid", 422);
  }
  assertEnvelope(
    record,
    packet.workspace_id,
    packet.project_id,
    packet.integrity.fingerprint,
    packet.packet_id,
    packet.generated_at,
    (isStatelessTerminalSuccessor(packet) ? terminalAuthorshipKey(packet) : statelessReplacementIdempotencyKey(packet)) ?? authoredSuccessorPacketIdempotencyKeyV01(packet) ??
    initialProjectWorkIdempotencyKeyV01(packet) ??
      preExecutionProjectWorkRevisionIdempotencyKeyV01(packet) ??
      operationalContinuationPacketIdempotencyKeyV01(db, {
        workspace_id: config.workspace_id,
        project_id: config.project_id,
        packet,
      }),
  );
  return packet;
}

function validatedContextUseReceiptV01(record: VNextCoreRecordEnvelopeV01): RunReceiptV01 | null {
  if (validateRunReceiptV01(record.payload).status !== "valid") {
    throw continuityError("operator_pilot_run_receipt_invalid", 422);
  }
  const receipt = record.payload as RunReceiptV01;
  assertEnvelope(record, receipt.workspace_id, receipt.project_id, receipt.integrity.fingerprint,
    receipt.receipt_id, receipt.recorded_at, receipt.idempotency_key);
  const contracts = receipt.compatibility.source_contracts;
  return (contracts.includes(VNEXT_LOCAL_CONTEXT_USE_PROBE_VERSION_V01) ||
      contracts.includes(VNEXT_OPERATOR_PILOT_LATER_RESULT_INTAKE_CONTRACT_V01)) &&
    receipt.task_context_packet_ref?.ref_type === "task_context_packet" &&
    /^sha256:[a-f0-9]{64}$/.test(receipt.task_context_packet_ref.source_ref!)
    ? receipt : null;
}

function* loadContextUseReviews(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
): Generator<ContextUseReviewV01> {
  for (const record of iterateVNextCoreRecordsV01(db, {
    ...config, record_kind: "context_use_review", order: "oldest_first",
  })) {
    if (validateContextUseReviewV01(record.payload).status !== "valid") {
      throw continuityError("operator_pilot_context_use_review_invalid", 422);
    }
    const review = record.payload as ContextUseReviewV01;
    const logicalIdentity =
      createVNextOperatorPilotContextUseReviewLogicalIdentityV01(review);
    assertEnvelope(
      record,
      review.workspace_id,
      review.project_id,
      review.integrity.fingerprint,
      review.review_id,
      review.reviewed_at,
      createProtocolSha256V01(
        canonicalizeProtocolValueV01({ logical_identity: logicalIdentity }),
      ),
    );
    const sourceContracts = [...review.compatibility.source_contracts].sort();
    const expectedSourceContracts = [
      VNEXT_OPERATOR_PILOT_CONTEXT_USE_REVIEW_CONTRACT_V01,
      VNEXT_OPERATOR_PILOT_LATER_RESULT_INTAKE_CONTRACT_V01,
    ].sort();
    const requestRefs = review.compatibility.external_refs.filter(
      (ref) =>
        ref.ref_type === "context_use_review_request" &&
        ref.compatibility_namespace ===
          VNEXT_OPERATOR_PILOT_CONTEXT_USE_REVIEW_NAMESPACE_V01,
    );
    const basis = review.reviewer_authentication_basis_refs;
    if (
      canonicalizeProtocolValueV01(sourceContracts) !==
        canonicalizeProtocolValueV01(expectedSourceContracts) ||
      review.compatibility.unmapped_fields.length !== 0 ||
      review.compatibility.external_refs.length !== 1 ||
      requestRefs.length !== 1 ||
      requestRefs[0]!.external_id !== logicalIdentity ||
      requestRefs[0]!.trust_class !== "user_declaration" ||
      requestRefs[0]!.observed_at !== review.reviewed_at ||
      !requestRefs[0]!.source_ref ||
      review.reviewer_ref.ref_type !== "local_operator_actor" ||
      review.reviewer_ref.external_id !== config.operator_id ||
      review.reviewer_ref.trust_class !== "user_declaration" ||
      review.reviewer_ref.compatibility_namespace !==
        VNEXT_OPERATOR_PILOT_CONTEXT_USE_REVIEW_NAMESPACE_V01 ||
      review.reviewer_ref.observed_at !== review.reviewed_at ||
      basis.length !== 1 ||
      basis[0]!.ref_type !== "local_operator_session_action" ||
      basis[0]!.trust_class !== "direct_local_observation" ||
      basis[0]!.compatibility_namespace !==
        "augnes.vnext.local-operator-session.v0.1" ||
      basis[0]!.observed_at !== review.reviewed_at
    ) {
      throw continuityError(
        "operator_pilot_context_use_review_runtime_binding_invalid",
        422,
      );
    }
    const requestFingerprint =
      createVNextOperatorPilotContextUseReviewRequestFingerprintV01(review);
    const authenticationFingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        action: "record_context_use_review",
        workspace_id: config.workspace_id,
        project_id: config.project_id,
        operator_id: config.operator_id,
        session_id: basis[0]!.external_id,
        logical_identity: logicalIdentity,
        request_fingerprint: requestFingerprint,
        observed_at: review.reviewed_at,
      }),
    );
    const expectedRequestRef = {
      ref_version: "external_ref.v0.1" as const,
      ref_type: "context_use_review_request",
      external_id: logicalIdentity,
      trust_class: "user_declaration" as const,
      observed_at: review.reviewed_at,
      source_ref: requestFingerprint,
      compatibility_namespace:
        VNEXT_OPERATOR_PILOT_CONTEXT_USE_REVIEW_NAMESPACE_V01,
    };
    const expectedBasisRef = {
      ref_version: "external_ref.v0.1" as const,
      ref_type: "local_operator_session_action",
      external_id: basis[0]!.external_id,
      trust_class: "direct_local_observation" as const,
      observed_at: review.reviewed_at,
      source_ref: authenticationFingerprint,
      compatibility_namespace:
        "augnes.vnext.local-operator-session.v0.1",
    };
    const expectedReviewerRef = {
      ref_version: "external_ref.v0.1" as const,
      ref_type: "local_operator_actor",
      external_id: config.operator_id,
      trust_class: "user_declaration" as const,
      observed_at: review.reviewed_at,
      source_ref: authenticationFingerprint,
      compatibility_namespace:
        VNEXT_OPERATOR_PILOT_CONTEXT_USE_REVIEW_NAMESPACE_V01,
    };
    if (
      canonicalizeProtocolValueV01(review.compatibility.external_refs) !==
        canonicalizeProtocolValueV01([expectedRequestRef]) ||
      canonicalizeProtocolValueV01(basis) !==
        canonicalizeProtocolValueV01([expectedBasisRef]) ||
      canonicalizeProtocolValueV01(review.reviewer_ref) !==
        canonicalizeProtocolValueV01(expectedReviewerRef)
    ) {
      throw continuityError(
        "operator_pilot_context_use_review_provenance_invalid",
        422,
      );
    }
    const laterPacket = loadPacket(
      db,
      config,
      review.later_packet.packet_id,
      review.later_packet.packet_fingerprint,
    );
    const inspection = inspectVNextOperatorPilotPacketLineageV01(db, {
      config,
      packet_id: laterPacket.packet_id,
      packet_fingerprint: laterPacket.integrity.fingerprint,
    });
    let priorPacket: TaskContextPacketV01;
    let lineageSource: StateTransitionReceiptV01 | OperationalContinuationAdmissionV01;
    if (inspection.lineage_kind === "semantic_transition") {
      if (
        !review.source_transition_receipt ||
        review.source_operational_continuation !== undefined ||
        review.source_transition_receipt.transition_receipt_id !==
          inspection.source_transition_receipt.transition_receipt_id ||
        review.source_transition_receipt.transition_receipt_fingerprint !==
          inspection.source_transition_receipt.transition_receipt_fingerprint
      ) {
        throw continuityError(
          "operator_pilot_context_use_review_transition_lineage_invalid",
          422,
        );
      }
      priorPacket = loadPacket(
        db,
        config,
        inspection.prior_packet.packet_id,
        inspection.prior_packet.packet_fingerprint,
      );
      lineageSource = loadValidatedVNextSemanticTransitionRelationV01(db, {
        workspace_id: config.workspace_id,
        project_id: config.project_id,
        transition_receipt_id:
          inspection.source_transition_receipt.transition_receipt_id,
        transition_receipt_fingerprint:
          inspection.source_transition_receipt.transition_receipt_fingerprint,
      }).receipt;
    } else if (
      inspection.lineage_kind === "source_linked_operational_continuation"
    ) {
      const state = readOperationalContinuationLineageStateV01(db, config);
      const binding = review.source_operational_continuation;
      if (
        !state ||
        !binding ||
        review.source_transition_receipt !== undefined ||
        binding.admission_id !== state.admission.admission_id ||
        binding.admission_fingerprint !==
          state.admission.integrity.fingerprint ||
        binding.materialization_id !== inspection.materialization_id ||
        binding.materialization_fingerprint !==
          inspection.materialization_fingerprint ||
        binding.selection_id !==
          state.admission.operational_context_selection.selection_id ||
        binding.selection_fingerprint !==
          state.admission.operational_context_selection.selection_fingerprint
      ) {
        throw continuityError(
          "operator_pilot_context_use_review_continuation_lineage_invalid",
          422,
        );
      }
      priorPacket = state.packet_a;
      lineageSource = state.admission;
    } else {
      throw continuityError(
        "operator_pilot_context_use_review_lineage_invalid",
        422,
      );
    }
    // The Core key (kind, id) is unique. Re-read the scoped relation in
    // this snapshot rather than retaining and searching every past receipt.
    const related = readVNextCoreRecordV01(db, {
      ...config, record_kind: "run_receipt", record_id: review.later_task_run_receipt.receipt_id,
    });
    const matchingReceipt = related && validatedContextUseReceiptV01(related);
    if (
      !matchingReceipt ||
      matchingReceipt.integrity.fingerprint !== review.later_task_run_receipt.receipt_fingerprint ||
      !matchingReceipt.compatibility.source_contracts.includes(VNEXT_OPERATOR_PILOT_LATER_RESULT_INTAKE_CONTRACT_V01) ||
      validateContextUseReviewRelationsV01(
        review,
        priorPacket,
        laterPacket,
        lineageSource,
        matchingReceipt,
      ).status !== "valid"
    ) {
      throw continuityError(
        "operator_pilot_context_use_review_relation_invalid",
        422,
      );
    }
    if (review.usage_provenance) {
      const presentation = deriveContextUseReviewPresentationProvenanceV01(
        matchingReceipt,
      );
      const expectedUsageProvenance = {
        provenance_version: CONTEXT_USE_REVIEW_USAGE_PROVENANCE_VERSION_V01,
        presented: presentation.provenance,
        actually_used:
          review.usage.actually_used === "unknown"
            ? { basis: "unknown" as const, source_refs: [] }
            : {
                basis: "user_declaration" as const,
                source_refs: [expectedRequestRef],
              },
        assessment: {
          basis: "user_declaration" as const,
          source_refs: [expectedRequestRef],
        },
      };
      if (
        canonicalizeProtocolValueV01(review.usage_provenance) !==
        canonicalizeProtocolValueV01(expectedUsageProvenance)
      ) {
        throw continuityError(
          "operator_pilot_context_use_review_usage_provenance_invalid",
          422,
        );
      }
    }
    yield review;
  }
}

function assertEnvelope(
  record: VNextCoreRecordEnvelopeV01,
  workspaceId: string,
  projectId: string,
  fingerprint: string,
  recordId: string,
  createdAt: string,
  idempotencyKey: string | null,
): void {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01(record, {
    workspace_id: workspaceId,
    project_id: projectId,
    fingerprint,
  });
  if (
    record.record_id !== recordId ||
    record.created_at !== createdAt ||
    record.idempotency_key !== idempotencyKey
  ) {
    throw continuityError("operator_pilot_record_envelope_mismatch", 422);
  }
}

function packetCurrentness(packet: TaskContextPacketV01, now: string): "fresh" | "expired" {
  const observed = parseStrictIsoTimestampV01(now);
  const expires = packet.expires_at ? parseStrictIsoTimestampV01(packet.expires_at) : null;
  if (observed === null) throw continuityError("operator_pilot_currentness_time_invalid", 500);
  return expires !== null && observed > expires ? "expired" : "fresh";
}

function continuityError(code: string, status = 400) {
  return new VNextOperatorPilotContinuityErrorV01(code, status);
}
