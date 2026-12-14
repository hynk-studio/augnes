import { assertAutomationSuccession, requiresOrdinarySuccessor, transitionPacketOutputs } from "./transition-packet-succession";
import {
  resolveCurrentProjectWorkLineageV01,
  readProjectWorkPacketLineagesV01,
} from "./operator-pilot-project-continuity";
import { SELECTED_SOURCE_INSPECTION, PROSPECTIVE_PREPARATION_PACKET } from "../prospective-agenda";
import type Database from "better-sqlite3";
import { assertProjectWorkPacketAppendFitsV01, readProjectWorkPacketHistoryV01 } from "./project-work-packet-history";

import {
  readVNextLocalRuntimeClockNowV01,
  type VNextLocalRuntimeClockV01,
} from "@/lib/vnext/runtime/local-runtime-clock";

import {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01,
  assertVNextDurableSemanticStoreSchemaV01,
  assertVNextSemanticProjectionPresenceV01,
  deriveVNextSemanticTargetKeyV01,
  insertVNextCoreRecordV01,
  listVNextSemanticStateEntriesV01,
  readVNextCoreRecordV01,
  readVNextSemanticTargetHeadV01,
  rebuildVNextPersistedSemanticStateV01,
  type VNextCoreRecordWriteResultV01,
  type VNextPersistedSemanticStateVersionV01,
  type VNextSemanticStateProjectionEntryV01,
  type VNextSemanticTargetHeadV01,
  VNEXT_LOCAL_SEMANTIC_STATE_NAMESPACE_V01,
} from "@/lib/vnext/persistence/durable-semantic-store";
import {
  canonicalizeProtocolValueV01,
  compareExternalRefsV01,
  normalizeExternalRefPrimitiveV01,
  parseStrictIsoTimestampV01,
  uniqueProtocolValuesV01,
} from "@/lib/vnext/protocol-primitives";
import {
  createStateTransitionReceiptLineageRefV01,
  validateSemanticTransitionFullChainV01,
  type StateTransitionFullChainValidationInputV01,
} from "@/lib/vnext/state-transition-eligibility";
import {
  buildTaskContextPacketV01,
  selectTaskContextPacketEntriesV01,
  validateTaskContextPacketV01,
} from "@/lib/vnext/task-context-packet";
import { validateVNextAutomationWorkSourceV01 } from "@/lib/vnext/persistence/bounded-automation-authority";
import { createLocalProjectRootCriterionVerificationPlanV01 } from "@/lib/vnext/automation/local-project-root-verification-profile";
import {
  createPersonalPerspectiveScopeLineageRefV01,
  isPersonalPerspectiveSelectedEntryV01,
  PROJECT_CONTROLS_CONTEXT_LINEAGE_NAMESPACE_V01,
  selectPersonalPerspectiveContextV01,
} from "@/lib/vnext/project-controls/project-controls";
import { readPersonalPerspectiveEffectiveScopeV01 } from "@/lib/vnext/persistence/project-control-store";
import {
  assertProjectVerifyLifecyclePersistedStateSourceBoundWithReadSessionV01,
  appliedStateCandidateBindingV01,
  createValidatedVNextSemanticTransitionRelationReadSessionV01,
  type ValidatedVNextSemanticTransitionRelationV01,
  type VNextSemanticTransitionRelationReadSessionV01,
} from "@/lib/vnext/runtime/durable-semantic-transition";
import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import type {
  StateTransitionReceiptEffectV01,
  StateTransitionReceiptV01,
  TaskContextPacketTransitionRelationResultV01,
} from "@/types/vnext/state-transition-receipt";
import type {
  TaskContextPacketExcludedEntryV01,
  TaskContextPacketSelectedEntryV01,
  TaskContextPacketBoundedCapabilitySummaryV01,
  TaskContextPacketV01,
} from "@/types/vnext/task-context-packet";
import type { BoundedAutomationCapabilityGrantV01 } from "@/types/vnext/bounded-automation-cycle";
import type { VNextAutomationWorkSourceV01 } from "@/types/vnext/automation-work-item";
import {
  PERSONAL_PERSPECTIVE_CONTEXT_SELECTION_VERSION_V01,
  PERSONAL_PERSPECTIVE_EFFECTIVE_SCOPE_VERSION_V01,
  type PersonalPerspectiveContextCandidateV01,
  type PersonalPerspectiveContextSelectionV01,
  type PersonalPerspectiveEffectiveScopeV01,
} from "@/types/vnext/project-controls";

export const VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01 =
  "vnext_persisted_semantic_context_compiler.v0.1" as const;
export const VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01 =
  "vnext_bounded_automation_context_compiler.v0.1" as const;

/**
 * Resolves the immediate prior packet from the compiler's cumulative exact-ref
 * ancestry. The compiler copies every prior source ref and adds exactly one
 * new prior-packet ref, so only the immediate prior can reproduce the target
 * packet's complete compiler-namespace packet-ref set.
 */
export function resolveImmediatePersistedSemanticPriorPacketV01(input: {
  packet: TaskContextPacketV01;
  prior_packets: TaskContextPacketV01[];
}):
  | { status: "resolved"; prior_packet: TaskContextPacketV01 }
  | { status: "ambiguous"; prior_packet: null } {
  const targetRefs = persistedSemanticPriorPacketRefsV01(input.packet);
  const matches = input.prior_packets.filter((candidate) => {
    if (
      candidate.workspace_id !== input.packet.workspace_id ||
      candidate.project_id !== input.packet.project_id
    ) {
      return false;
    }
    const candidateRef = createPriorPacketLineageRef(candidate);
    const candidateHistory = persistedSemanticPriorPacketRefsV01(candidate);
    if (
      candidateHistory.some(
        (ref) =>
          canonicalizeProtocolValueV01(ref) ===
          canonicalizeProtocolValueV01(candidateRef),
      )
    ) {
      return false;
    }
    return (
      canonicalizeProtocolValueV01(
        normalizeRefs([...candidateHistory, candidateRef]),
      ) === canonicalizeProtocolValueV01(targetRefs)
    );
  });
  return matches.length === 1
    ? { status: "resolved", prior_packet: matches[0]! }
    : { status: "ambiguous", prior_packet: null };
}

export function persistedSemanticPriorPacketRefsV01(
  packet: TaskContextPacketV01,
): ExternalRefV01[] {
  return normalizeRefs(
    packet.compatibility.source_refs.filter(
      (ref) =>
        ref.ref_type === "task_context_packet" &&
        ref.compatibility_namespace ===
          VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
    ),
  );
}

export type VNextTaskContextPacketExpiryPolicyV01 =
  { mode: "explicit"; expires_at: string | null } | { mode: "reuse_prior" };

export interface CompileTaskContextPacketFromPersistedSemanticStateInputV01 {
  workspace_id: string;
  project_id: string;
  prior_packet: TaskContextPacketV01;
  transition_receipt_id: string;
  transition_receipt_fingerprint: string;
  expiry_policy: VNextTaskContextPacketExpiryPolicyV01;
  personal_perspective_candidates?: readonly PersonalPerspectiveContextCandidateV01[];
  clock?: VNextLocalRuntimeClockV01;
}

type ResolvedCompileTaskContextPacketInputV01 =
  CompileTaskContextPacketFromPersistedSemanticStateInputV01 & {
    generated_at: string;
  };

export interface CompileTaskContextPacketFromPersistedSemanticStateResultV01 {
  status: VNextCoreRecordWriteResultV01["status"];
  later_packet: TaskContextPacketV01;
  transition: ValidatedVNextSemanticTransitionRelationV01;
  full_chain_input: StateTransitionFullChainValidationInputV01;
  full_chain_relation: TaskContextPacketTransitionRelationResultV01;
  current_state_entries: VNextSemanticStateProjectionEntryV01[];
  personal_perspective_selection: PersonalPerspectiveContextSelectionV01;
}

export interface CompileBoundedAutomationTaskContextPacketResultV01 {
  status: VNextCoreRecordWriteResultV01["status"];
  packet: TaskContextPacketV01;
}

/**
 * Compiles an explicit automation work item through the normal persisted packet
 * builder/writer. The source packet remains selected context; it is never
 * treated as execution authority or as the work item itself.
 */
export interface BoundedAutomationPacketInput {
  workspace_id: string;
  project_id: string;
  source_packet: TaskContextPacketV01;
  work: VNextAutomationWorkSourceV01;
  grant: BoundedAutomationCapabilityGrantV01;
  work_ref: ExternalRefV01;
  grant_ref: ExternalRefV01;
  generated_at: string;
}

export function buildBoundedAutomationTaskContextPacketV01(input: BoundedAutomationPacketInput): TaskContextPacketV01 {
  validatePriorPacket(
    input.source_packet,
    input.workspace_id,
    input.project_id,
  );
  if (!validateVNextAutomationWorkSourceV01(input.work)) {
    throw new Error("bounded_automation_packet_work_profile_invalid");
  }
  if (
    input.work.workspace_id !== input.workspace_id ||
    input.work.project_id !== input.project_id ||
    input.work.source_packet.packet_id !== input.source_packet.packet_id ||
    input.work.source_packet.packet_fingerprint !== input.source_packet.integrity.fingerprint ||
    input.grant.workspace_id !== input.workspace_id ||
    input.grant.project_id !== input.project_id ||
    input.grant.work_source_ref.external_id !== input.work.work_id ||
    input.grant.work_source_fingerprint !== input.work.work_fingerprint ||
    input.grant.work_operation_profile !== input.work.operation_profile ||
    input.work_ref.external_id !== input.work.work_id ||
    input.work_ref.source_ref !== input.work.work_fingerprint ||
    input.grant_ref.external_id !== input.grant.grant_id ||
    input.grant_ref.source_ref !== input.grant.grant_fingerprint
  ) {
    throw new Error("bounded_automation_packet_source_binding_conflict");
  }
  const capabilityGrant: TaskContextPacketBoundedCapabilitySummaryV01 = {
    grant_ref: input.grant.grant_id,
    grant_external_ref: input.grant_ref,
    allowed_capabilities: [...input.grant.allowed_capabilities],
    forbidden_capabilities: [...input.grant.forbidden_capabilities],
    resource_scope: [...input.grant.resource_scope],
    stop_conditions: [...input.grant.stop_conditions],
    coverage: "enforced",
    expires_at: input.grant.expires_at,
  };
  const sourcePacketRef: ExternalRefV01 = {
    ref_version: "external_ref.v0.1",
    ref_type: "task_context_packet",
    external_id: input.source_packet.packet_id,
    observed_at: input.source_packet.generated_at,
    source_ref: input.source_packet.integrity.fingerprint,
    compatibility_namespace:
      VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01,
    trust_class: "direct_local_observation",
  };
  const packet = buildTaskContextPacketV01({
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    work_ref: input.work_ref,
    generated_at: input.generated_at,
    expires_at: input.grant.expires_at,
    task: input.work.task,
    current_projection: input.source_packet.current_projection,
    selected_context: input.source_packet.selected_context,
    excluded_context: input.source_packet.excluded_context,
    tensions: input.source_packet.tensions,
    risks: input.source_packet.risks,
    gaps: input.source_packet.gaps,
    constraints: {
      ...input.source_packet.constraints,
      required_checks: input.work.required_checks,
      forbidden_actions: uniqueStrings([
        ...input.source_packet.constraints.forbidden_actions,
        ...input.work.blocked_actions,
      ]),
    },
    capability_grant: capabilityGrant,
    criterion_verification_plan: input.work.operation_profile === SELECTED_SOURCE_INSPECTION ? undefined :
      createLocalProjectRootCriterionVerificationPlanV01({
        workspace_id: input.workspace_id,
        project_id: input.project_id,
      }),
    return_contract: {
      ...input.source_packet.return_contract,
      required_checks: input.work.required_checks,
      expected_artifacts: input.work.expected_outputs,
    },
    source_status: input.source_packet.source_status,
    compatibility: {
      ...input.source_packet.compatibility,
      source_contracts: uniqueStrings([
        ...input.source_packet.compatibility.source_contracts,
        VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
        VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01,
        ...(input.work.source_grant_record_status === "explicit_preparation_authorization" ? [PROSPECTIVE_PREPARATION_PACKET] : []),
        input.work.operation_profile,
      ]),
      source_refs: normalizeRefs([
        ...input.source_packet.compatibility.source_refs,
        sourcePacketRef,
        input.work_ref,
        input.grant_ref,
      ]),
      warnings: uniqueStrings([
        ...input.source_packet.compatibility.warnings,
        "This packet was compiled from one explicit queued automation work item and one exact final execution grant.",
        input.work.operation_profile === SELECTED_SOURCE_INSPECTION
          ? "The source packet task remains lineage only; this packet executes the server-owned selected_source_inspection.v0.1 profile."
          : "The source packet task remains lineage only; this packet executes the server-owned bounded project-root verification profile.",
      ]),
    },
    authority_notes: [
      ...input.source_packet.authority_summary.notes,
      "The automation work item and final grant authorize only the bounded host boundary; the packet remains selected working context.",
    ],
  });
  const validation = validateTaskContextPacketV01(packet, {
    evaluated_at: input.generated_at,
  });
  if (validation.status !== "valid") {
    throw new Error(
      `bounded_automation_compiled_packet_invalid:${validation.errors
        .map((issue) => issue.code)
        .join(",")}`,
    );
  }
  return packet;
}

function lineageScope(db: Database.Database, packet: TaskContextPacketV01) {
  return {
    enabled: true as const, database_path: db.name, operator_id: "packet-lineage-read",
    workspace_id: packet.workspace_id, project_id: packet.project_id,
  };
}

function assertStoredPrior(db: Database.Database, prior: TaskContextPacketV01) {
  const stored = readVNextCoreRecordV01(db, {
    workspace_id: prior.workspace_id, project_id: prior.project_id,
    record_kind: "task_context_packet", record_id: prior.packet_id,
  });
  if (!stored) throw new Error("prior_task_context_packet_missing");
  if (
    stored.fingerprint !== prior.integrity.fingerprint ||
    stored.created_at !== prior.generated_at ||
    canonicalizeProtocolValueV01(stored.payload) !== canonicalizeProtocolValueV01(prior)
  ) throw new Error("prior_task_context_packet_binding_mismatch");
}

export function compileBoundedAutomationTaskContextPacketV01(
  db: Database.Database, input: BoundedAutomationPacketInput,
): CompileBoundedAutomationTaskContextPacketResultV01 {
  assertVNextDurableSemanticStoreSchemaV01(db);
  const packet = buildBoundedAutomationTaskContextPacketV01(input);
  return db.transaction(() => {
    const source = input.source_packet;
    const config = lineageScope(db, source);
    assertProjectWorkPacketAppendFitsV01(db, packet);
    // The standalone protocol compiler can materialize a single packet in
    // an empty Core store without a project registry. This cannot extend
    // any stored project history or compete with an existing child.
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='vnext_project_identities'").get() &&
        readProjectWorkPacketHistoryV01(db, config).every(row => row.record_id === packet.packet_id)) {
      return writeBoundedPacket(db, packet);
    }
    assertStoredPrior(db, source);
    const existing = readVNextCoreRecordV01(db, {
      ...config, record_kind: "task_context_packet", record_id: packet.packet_id,
    });
    const history = readProjectWorkPacketLineagesV01(db, config);
    assertAutomationSuccession(db, history, source, existing ? packet : null);
    if (!existing && resolveCurrentProjectWorkLineageV01(history).current?.packet.packet_id !== source.packet_id)
      throw new Error("prior_task_context_packet_already_advanced");
    const write = writeBoundedPacket(db, packet);
    if (write.status === "inserted") {
      const after = readProjectWorkPacketLineagesV01(db, config);
      assertAutomationSuccession(db, after, source, packet);
      if (resolveCurrentProjectWorkLineageV01(after).current?.packet.packet_id !== packet.packet_id)
        throw new Error("prior_task_context_packet_already_advanced");
    }
    return write;
  }).immediate();
}

function writeBoundedPacket(db: Database.Database, packet: TaskContextPacketV01) {
  const write = insertVNextCoreRecordV01(db, {
    record_kind: "task_context_packet",
    record_id: packet.packet_id,
    workspace_id: packet.workspace_id,
    project_id: packet.project_id,
    fingerprint: packet.integrity.fingerprint,
    idempotency_key: null,
    payload: packet,
    created_at: packet.generated_at,
  });
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01(write.record, {
    workspace_id: packet.workspace_id,
    project_id: packet.project_id,
    fingerprint: packet.integrity.fingerprint,
  });
  return { status: write.status, packet };
}

interface ResolvedPresentEffectV01 {
  effect: StateTransitionReceiptEffectV01;
  projection: VNextSemanticStateProjectionEntryV01;
  state: VNextPersistedSemanticStateVersionV01;
}

export function compileTaskContextPacketFromPersistedSemanticStateV01(
  db: Database.Database,
  input: CompileTaskContextPacketFromPersistedSemanticStateInputV01,
): CompileTaskContextPacketFromPersistedSemanticStateResultV01 {
  assertVNextDurableSemanticStoreSchemaV01(db);
  if (db.inTransaction) {
    throw new Error("persisted_context_compiler_nested_transaction_forbidden");
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const result =
      compileTaskContextPacketFromPersistedSemanticStateInsideTransactionV01(
        db,
        input,
      );
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.inTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

/**
 * Transaction-aware compiler entry point for an authenticated operator action.
 * The caller owns the surrounding immediate transaction.
 */
export function compileTaskContextPacketFromPersistedSemanticStateInsideTransactionV01(
  db: Database.Database,
  input: CompileTaskContextPacketFromPersistedSemanticStateInputV01,
): CompileTaskContextPacketFromPersistedSemanticStateResultV01 {
  assertVNextDurableSemanticStoreSchemaV01(db);
  if (!db.inTransaction) {
    throw new Error("persisted_context_compiler_transaction_required");
  }
  assertCompilerInputKeys(input);
  const generated_at = readVNextLocalRuntimeClockNowV01(input.clock, "task_context_packet_generated_at");
  // Roll back an unsuccessful post-insert check even if the surrounding
  // transaction catches the refusal and continues with other work.
  return db.transaction(() => compileTaskContextPacketInternalV01(db, { ...input, generated_at }))();
}

/** Verify an operator result without issuing a new selection or writing a packet.
 * Operator application never supplies personal context candidates. */
export function readOperatorCompiledPacketReplayV01(
  db: Database.Database,
  prior: TaskContextPacketV01,
  receipt: StateTransitionReceiptV01,
  original: TaskContextPacketV01,
) {
  if (!db.inTransaction) throw new Error("persisted_context_compiler_transaction_required");
  return compileTaskContextPacketInternalV01(db, {
    workspace_id: prior.workspace_id, project_id: prior.project_id, prior_packet: prior,
    transition_receipt_id: receipt.transition_receipt_id,
    transition_receipt_fingerprint: receipt.integrity.fingerprint,
    generated_at: original.generated_at,
    expiry_policy: { mode: "explicit", expires_at: original.expires_at },
  }, original);
}

function compileTaskContextPacketInternalV01(
  db: Database.Database,
  input: ResolvedCompileTaskContextPacketInputV01,
  original?: TaskContextPacketV01,
): CompileTaskContextPacketFromPersistedSemanticStateResultV01 {
  validatePriorPacket(input.prior_packet, input.workspace_id, input.project_id);
  const personalPerspectiveScopeResolution =
    readCompilerPersonalPerspectiveScope(db, input);
  const selection = selectPersonalPerspectiveContextV01({
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    scope: personalPerspectiveScopeResolution.scope,
    candidates: input.personal_perspective_candidates ?? [],
  });
  const personalPerspectiveSelection = original && personalPerspectiveScopeResolution.canonical_project_scope
    ? recordedOperatorSelection(original, personalPerspectiveScopeResolution.scope, selection)
    : selection;
  // This invocation has finished reading the caller's clock and owns one
  // synchronous validation interval inside the caller's transaction. Reuse
  // exact immutable sources only until the packet insertion below: no writes
  // or caller callbacks occur in between, and the loader never escapes this
  // invocation, including when its surrounding transaction remains open.
  const readTransition =
    createValidatedVNextSemanticTransitionRelationReadSessionV01(db, input);
  const transition = readTransition({
    transition_receipt_id: input.transition_receipt_id,
    transition_receipt_fingerprint: input.transition_receipt_fingerprint,
  });
  const currentStateEntries = listVNextSemanticStateEntriesV01(db, {
    workspace_id: input.workspace_id,
    project_id: input.project_id,
  });
  const resolvedPresentEffects = resolvePersistedEffectStates(
    db,
    transition,
    currentStateEntries,
    readTransition,
  );
  assertVNextSemanticProjectionPresenceV01(db, input);
  const laterPacket = buildLaterPacket(
    input,
    transition,
    resolvedPresentEffects,
    personalPerspectiveSelection,
    personalPerspectiveScopeResolution.canonical_project_scope,
  );
  // An exact retry cannot append. Prove the entire deterministic output
  // before treating any unrelated selection as a historical snapshot.
  const existing = readVNextCoreRecordV01(db, {
    workspace_id: input.workspace_id, project_id: input.project_id,
    record_kind: "task_context_packet", record_id: laterPacket.packet_id,
  });
  const exactReplay = existing !== null && existing.idempotency_key === null &&
    existing.fingerprint === laterPacket.integrity.fingerprint &&
    existing.created_at === laterPacket.generated_at &&
    canonicalizeProtocolValueV01(existing.payload) === canonicalizeProtocolValueV01(laterPacket);
  if (original && (!exactReplay ||
      canonicalizeProtocolValueV01(laterPacket) !== canonicalizeProtocolValueV01(original))) {
    throw new Error("compiled_packet_replay_mismatch");
  }
  validatePersistedStateAndPriorSelections(
    db, transition, currentStateEntries, input.prior_packet, readTransition, exactReplay,
  );
  const packetValidation = validateTaskContextPacketV01(laterPacket, {
    evaluated_at: input.generated_at,
  });
  if (packetValidation.status !== "valid") {
    throw new Error(
      `compiled_task_context_packet_invalid:${packetValidation.errors
        .map((issue) => issue.code)
        .join(",")}`,
    );
  }
  const fullChainInput: StateTransitionFullChainValidationInputV01 = {
    ...transition.eligibility_input,
    receipt: transition.receipt,
    prior_packet: input.prior_packet,
    later_packet: laterPacket,
  };
  const fullChainRelation =
    validateSemanticTransitionFullChainV01(fullChainInput);
  if (fullChainRelation.status !== "valid") {
    throw new Error(
      `semantic_transition_full_chain_invalid:${fullChainRelation.errors
        .map((issue) => issue.code)
        .join(",")}`,
    );
  }
  // Readers reconstruct the binding from every referenced receipt, not from
  // the caller's chosen receipt. In particular, unchanged reselection can
  // otherwise validate against more than one already-carried Transition.
  for (const ref of laterPacket.compatibility.source_refs) {
    if (
      ref.ref_type !== "state_transition_receipt" ||
      ref.compatibility_namespace !== "augnes.vnext.state-transition-receipt.v0.1"
    ) {
      continue;
    }
    if (!ref.source_ref) {
      throw new Error("compiled_packet_transition_source_missing");
    }
    const candidate =
      ref.external_id === transition.receipt.transition_receipt_id &&
      ref.source_ref === transition.receipt.integrity.fingerprint
      ? transition
      : readTransition({
          transition_receipt_id: ref.external_id,
          transition_receipt_fingerprint: ref.source_ref,
        });
    if (
      canonicalizeProtocolValueV01(ref) !== canonicalizeProtocolValueV01(
        createStateTransitionReceiptLineageRefV01(candidate.receipt),
      )
    ) {
      throw new Error("compiled_packet_transition_source_provenance_mismatch");
    }
    if (candidate === transition) continue;
    const alternative = validateSemanticTransitionFullChainV01({
      ...candidate.eligibility_input,
      receipt: candidate.receipt,
      prior_packet: input.prior_packet,
      later_packet: laterPacket,
    });
    if (alternative.status === "valid") {
      throw new Error("compiled_packet_transition_lineage_ambiguous");
    }
  }
  // The caller may hold a perfectly valid packet from a different copy of
  // this project. Bind it to the immutable row in this write transaction.
  const prior = input.prior_packet;
  assertStoredPrior(db, prior);
  // Inspect actual predecessors, including resumed work and the authorized
  // source of a preparation. Inherited source lists are not parent pointers.
  // The scope is read-only. Authorship is checked against recorded sessions.
  const config = lineageScope(db, prior);
  assertProjectWorkPacketAppendFitsV01(db, laterPacket);
  const lineages = readProjectWorkPacketLineagesV01(db, config);
  if (!existing) {
    const source = lineages.find(item => item.packet.packet_id === prior.packet_id);
    if (source && requiresOrdinarySuccessor(source)) {
      throw new Error("prior_task_context_packet_requires_ordinary_successor");
    }
  }
  const conflict = () => new Error("prior_task_context_packet_already_advanced");
  transitionPacketOutputs(db, lineages, transition.receipt, conflict, existing ? undefined : prior);
  const write = original && existing && exactReplay
    ? { status: "exact_replay" as const, record: existing }
    : insertVNextCoreRecordV01(db, {
        record_kind: "task_context_packet",
        record_id: laterPacket.packet_id,
        workspace_id: laterPacket.workspace_id,
        project_id: laterPacket.project_id,
        fingerprint: laterPacket.integrity.fingerprint,
        idempotency_key: null,
        payload: laterPacket,
        created_at: laterPacket.generated_at,
      });
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01(write.record, {
    workspace_id: laterPacket.workspace_id,
    project_id: laterPacket.project_id,
    fingerprint: laterPacket.integrity.fingerprint,
  });
  if (
    write.record.record_id !== laterPacket.packet_id ||
    write.record.created_at !== laterPacket.generated_at
  ) {
    throw new Error("persisted_task_context_packet_envelope_mismatch");
  }
  if (write.status === "inserted") {
    const after = readProjectWorkPacketLineagesV01(db, config);
    const latest = transitionPacketOutputs(db, after, transition.receipt, conflict)?.latest;
    if (!latest || latest.packet.packet_id !== laterPacket.packet_id ||
        latest.packet.integrity.fingerprint !== laterPacket.integrity.fingerprint) throw conflict();
    const { current, ambiguous } = resolveCurrentProjectWorkLineageV01(after);
    if (ambiguous || (current && current !== latest)) throw conflict();
    if (!current) {
      // A standalone Core store can carry foreign accepted-state references
      // that the local operator cannot resolve. Require a unique structural
      // tip there without making it current for local execution or handoff.
      const foreign = laterPacket.selected_context.some(entry => entry.entry_kind === "accepted_state_ref" &&
        entry.external_ref?.compatibility_namespace &&
        entry.external_ref.compatibility_namespace !== VNEXT_LOCAL_SEMANTIC_STATE_NAMESPACE_V01);
      if (personalPerspectiveScopeResolution.canonical_project_scope || !foreign ||
          !after.every(edge => edge.lineage_kind === "semantic_transition" && !edge.automation_source_packet)) throw conflict();
      const parents = new Set(after.map(edge => edge.prior_packet!.packet_id));
      const leaves = after.filter(edge => !parents.has(edge.packet.packet_id));
      if (leaves.length !== 1 || leaves[0] !== latest) throw conflict();
    }
  }
  return {
    status: write.status,
    later_packet: laterPacket,
    transition,
    full_chain_input: fullChainInput,
    full_chain_relation: fullChainRelation,
    current_state_entries: currentStateEntries,
    personal_perspective_selection: personalPerspectiveSelection,
  };
}

function validatePriorPacket(
  packet: TaskContextPacketV01,
  workspaceId: string,
  projectId: string,
): void {
  const validation = validateTaskContextPacketV01(packet, {
    evaluated_at: packet.generated_at,
  });
  if (validation.status !== "valid") {
    throw new Error("prior_task_context_packet_invalid");
  }
  if (packet.workspace_id !== workspaceId) {
    throw new Error("prior_task_context_packet_workspace_mismatch");
  }
  if (packet.project_id !== projectId) {
    throw new Error("prior_task_context_packet_project_mismatch");
  }
}

function resolvePersistedEffectStates(
  db: Database.Database,
  transition: ValidatedVNextSemanticTransitionRelationV01,
  currentEntries: VNextSemanticStateProjectionEntryV01[],
  readTransition: VNextSemanticTransitionRelationReadSessionV01,
): ResolvedPresentEffectV01[] {
  const currentByTarget = new Map(
    currentEntries.map((entry) => [entry.target_key, entry]),
  );
  const resolved: ResolvedPresentEffectV01[] = [];
  for (const effect of transition.receipt.effects) {
    const targetKey = deriveVNextSemanticTargetKeyV01(effect.target_ref);
    const projection = currentByTarget.get(targetKey) ?? null;
    const head = readRequiredTargetHead(
      db,
      transition.receipt.workspace_id,
      transition.receipt.project_id,
      targetKey,
    );
    assertTargetHeadMatchesReceiptEffect(head, transition.receipt, effect);
    const intendedEffect = transition.gate_record.intended_effects.find(
      (intended) => intended.target_key === targetKey,
    );
    if (
      !intendedEffect ||
      intendedEffect.operation !== effect.operation ||
      head.revision !== intendedEffect.expected_revision
    ) {
      throw new Error("semantic_target_head_revision_drift");
    }
    if (effect.after_state.presence === "absent") {
      if (projection) {
        throw new Error("retracted_semantic_state_still_present");
      }
      continue;
    }
    if (!projection)
      throw new Error("applied_semantic_state_projection_missing");
    if (
      projection.revision !== intendedEffect.expected_revision ||
      projection.updated_at !== transition.receipt.recorded_at ||
      projection.source_transition_receipt_id !==
        transition.receipt.transition_receipt_id ||
      projection.source_transition_receipt_fingerprint !==
        transition.receipt.integrity.fingerprint ||
      projection.state_fingerprint !== effect.after_state.state_fingerprint ||
      canonicalizeProtocolValueV01(projection.state_ref) !==
        canonicalizeProtocolValueV01(effect.after_state.state_ref) ||
      canonicalizeProtocolValueV01(projection.target_ref) !==
        canonicalizeProtocolValueV01(effect.target_ref)
    ) {
      throw new Error("applied_semantic_state_projection_drift");
    }
    const state = loadValidatedProjectionState(db, projection, readTransition);
    const stateCandidate = appliedStateCandidateBindingV01(transition);
    if (
      !stateCandidate || state.source_candidate_id !== stateCandidate.candidate_id ||
      state.source_candidate_fingerprint !== stateCandidate.candidate_fingerprint ||
      state.target_key !== targetKey ||
      canonicalizeProtocolValueV01(state.target_ref) !==
        canonicalizeProtocolValueV01(effect.target_ref) ||
      state.state_content_fingerprint !== projection.state_fingerprint ||
      state.bounded_state_summary !== projection.bounded_state_summary ||
      state.source_proposal_id !==
        transition.receipt.source_proposal.proposal_id ||
      state.source_proposal_fingerprint !==
        transition.receipt.source_proposal.proposal_fingerprint ||
      state.source_decision_id !==
        transition.receipt.source_decision.decision_id ||
      state.source_decision_fingerprint !==
        transition.receipt.source_decision.decision_fingerprint ||
      projection.source_proposal_id !== state.source_proposal_id ||
      projection.source_proposal_fingerprint !==
        state.source_proposal_fingerprint ||
      projection.source_candidate_id !== state.source_candidate_id ||
      projection.source_candidate_fingerprint !==
        state.source_candidate_fingerprint ||
      canonicalizeProtocolValueV01(state.state_ref) !==
        canonicalizeProtocolValueV01(projection.state_ref)
    ) {
      throw new Error("applied_semantic_state_record_drift");
    }
    resolved.push({ effect, projection, state });
  }
  return resolved.sort((left, right) =>
    left.projection.target_key < right.projection.target_key
      ? -1
      : left.projection.target_key > right.projection.target_key
        ? 1
        : 0,
  );
}

function validatePersistedStateAndPriorSelections(
  db: Database.Database,
  transition: ValidatedVNextSemanticTransitionRelationV01,
  currentEntries: VNextSemanticStateProjectionEntryV01[],
  priorPacket: TaskContextPacketV01,
  readTransition: VNextSemanticTransitionRelationReadSessionV01,
  exactReplay: boolean,
): void {
  const affectedTargetKeys = new Set(
    transition.receipt.effects.map((effect) =>
      deriveVNextSemanticTargetKeyV01(effect.target_ref),
    ),
  );
  const affectedBeforeSnapshots = new Set(
    transition.receipt.effects.flatMap((effect) =>
      effect.before_state.presence === "present"
        ? [
            snapshotKey(
              effect.before_state.state_ref,
              effect.before_state.state_fingerprint,
            ),
          ]
        : [],
    ),
  );
  const currentProjectionSnapshots = new Set(
    currentEntries.map((projection) =>
      snapshotKey(projection.state_ref, projection.state_fingerprint),
    ),
  );
  const sourceReceipts = new Map<string, StateTransitionReceiptV01>();
  const selectedSnapshots = new Set(
    priorPacket.selected_context.map(selectedEntrySnapshotKey),
  );
  for (const projection of currentEntries) {
    if (affectedTargetKeys.has(projection.target_key)) continue;
    const sourceReceipt = assertProjectionHeadAndReceipt(
      db,
      projection,
      readTransition,
    );
    const state = loadValidatedProjectionState(db, projection, readTransition);
    // Canonical integrity belongs to persisted state, heads and exact applied
    // lineage, even when this task did not select a state into its packet.
    if (
      state.source_decision_id !== sourceReceipt.source_decision.decision_id ||
      state.source_decision_fingerprint !==
        sourceReceipt.source_decision.decision_fingerprint
    ) {
      throw new Error("applied_semantic_state_record_drift");
    }
    const key = snapshotKey(projection.state_ref, projection.state_fingerprint);
    if (selectedSnapshots.has(key)) sourceReceipts.set(key, sourceReceipt);
  }
  for (const entry of priorPacket.selected_context) {
    if (
      entry.entry_kind !== "accepted_state_ref" ||
      !entry.external_ref ||
      entry.external_ref.compatibility_namespace !==
        VNEXT_LOCAL_SEMANTIC_STATE_NAMESPACE_V01
    ) {
      continue;
    }
    if (!entry.source_ref) {
      throw new Error("prior_packet_local_semantic_state_snapshot_invalid");
    }
    const key = snapshotKey(entry.external_ref, entry.source_ref);
    if (affectedBeforeSnapshots.has(key)) continue;
    let receipt = sourceReceipts.get(key) ?? transition.receipt;
    if (!currentProjectionSnapshots.has(key)) {
      // The requested effects were checked against their current heads above.
      // A different target may have changed since the original result. Still
      // require its exact historical Transition, observation and snapshot.
      const ref = entry.compatibility_source_ref;
      if (!exactReplay || ref?.ref_type !== "state_transition_receipt" || !ref.source_ref) {
        throw new Error("prior_packet_stale_local_semantic_state_selection");
      }
      receipt = readTransition({
        transition_receipt_id: ref.external_id,
        transition_receipt_fingerprint: ref.source_ref,
      }).receipt;
    }
    const effect = receipt.effects.find(
      (item) =>
        item.after_state.presence === "present" &&
        snapshotKey(item.after_state.state_ref, item.after_state.state_fingerprint) === key,
    );
    if (
      !effect ||
      entry.trust_class !== entry.external_ref.trust_class ||
      canonicalizeProtocolValueV01(entry.compatibility_source_ref) !==
        canonicalizeProtocolValueV01(createStateTransitionReceiptLineageRefV01(receipt)) ||
      canonicalizeProtocolValueV01(entry.currentness.source_ref) !==
        canonicalizeProtocolValueV01(effect.after_application_observation_ref) ||
      entry.currentness.as_of !== effect.after_application_observation_ref.observed_at
    ) {
      throw new Error("prior_packet_local_semantic_state_provenance_mismatch");
    }
  }
}

function loadValidatedProjectionState(
  db: Database.Database,
  projection: VNextSemanticStateProjectionEntryV01,
  readTransition: VNextSemanticTransitionRelationReadSessionV01,
): VNextPersistedSemanticStateVersionV01 {
  const stateRecord = readVNextCoreRecordV01(db, {
    record_kind: "semantic_state",
    record_id: projection.state_ref.external_id,
    workspace_id: projection.workspace_id,
    project_id: projection.project_id,
  });
  if (!stateRecord) throw new Error("applied_semantic_state_record_missing");
  const state = rebuildVNextPersistedSemanticStateV01(stateRecord.payload);
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01(stateRecord, {
    workspace_id: state.workspace_id,
    project_id: state.project_id,
    fingerprint: state.integrity.fingerprint,
  });
  if (
    stateRecord.record_id !== state.semantic_state_record_id ||
    stateRecord.created_at !== state.created_at ||
    state.workspace_id !== projection.workspace_id ||
    state.project_id !== projection.project_id ||
    state.target_key !== projection.target_key ||
    canonicalizeProtocolValueV01(state.target_ref) !==
      canonicalizeProtocolValueV01(projection.target_ref) ||
    canonicalizeProtocolValueV01(state.state_ref) !==
      canonicalizeProtocolValueV01(projection.state_ref) ||
    state.state_content_fingerprint !== projection.state_fingerprint ||
    state.bounded_state_summary !== projection.bounded_state_summary ||
    state.source_proposal_id !== projection.source_proposal_id ||
    state.source_proposal_fingerprint !==
      projection.source_proposal_fingerprint ||
    state.source_candidate_id !== projection.source_candidate_id ||
    state.source_candidate_fingerprint !==
      projection.source_candidate_fingerprint
  ) {
    throw new Error("applied_semantic_state_record_drift");
  }
  if (state.state_content.project_verify_lifecycle_binding) {
    const binding = state.state_content.project_verify_lifecycle_binding;
    const authenticated =
      assertProjectVerifyLifecyclePersistedStateSourceBoundWithReadSessionV01(
        db,
        {
          state,
          transition_receipt_id: projection.source_transition_receipt_id,
          transition_receipt_fingerprint:
            projection.source_transition_receipt_fingerprint,
        },
        readTransition,
      );
    const intended = authenticated.gate_record.intended_effects.filter(
      (effect) =>
        canonicalizeProtocolValueV01(effect.target_ref) ===
        canonicalizeProtocolValueV01(binding.family_target_ref),
    );
    if (
      intended.length !== 1 ||
      intended[0]?.expected_revision !== projection.revision ||
      projection.revision !== binding.selected_record_revision
    ) {
      throw new Error("applied_semantic_state_lifecycle_revision_drift");
    }
  }
  return state;
}

function readRequiredTargetHead(
  db: Database.Database,
  workspaceId: string,
  projectId: string,
  targetKey: string,
): VNextSemanticTargetHeadV01 {
  const head = readVNextSemanticTargetHeadV01(db, {
    workspace_id: workspaceId,
    project_id: projectId,
    target_key: targetKey,
  });
  if (!head) throw new Error("semantic_target_head_missing");
  return head;
}

function assertTargetHeadMatchesReceiptEffect(
  head: VNextSemanticTargetHeadV01,
  receipt: StateTransitionReceiptV01,
  effect: StateTransitionReceiptEffectV01,
): void {
  if (
    head.presence !== effect.after_state.presence ||
    head.current_state_fingerprint !== effect.after_state.state_fingerprint ||
    head.source_transition_receipt_id !== receipt.transition_receipt_id ||
    head.source_transition_receipt_fingerprint !==
      receipt.integrity.fingerprint ||
    head.updated_at !== receipt.recorded_at
  ) {
    throw new Error("semantic_target_head_receipt_drift");
  }
}

function assertProjectionHeadAndReceipt(
  db: Database.Database,
  projection: VNextSemanticStateProjectionEntryV01,
  readTransition: VNextSemanticTransitionRelationReadSessionV01,
): StateTransitionReceiptV01 {
  const head = readRequiredTargetHead(
    db,
    projection.workspace_id,
    projection.project_id,
    projection.target_key,
  );
  if (
    head.presence !== "present" ||
    head.revision !== projection.revision ||
    head.current_state_fingerprint !== projection.state_fingerprint ||
    head.source_transition_receipt_id !==
      projection.source_transition_receipt_id ||
    head.source_transition_receipt_fingerprint !==
      projection.source_transition_receipt_fingerprint ||
    head.updated_at !== projection.updated_at
  ) {
    throw new Error("semantic_target_head_projection_drift");
  }
  const transition = readTransition({
    transition_receipt_id: head.source_transition_receipt_id,
    transition_receipt_fingerprint: head.source_transition_receipt_fingerprint,
  });
  const receipt = transition.receipt;
  const stateCandidate = appliedStateCandidateBindingV01(transition);
  const effect = receipt.effects.find(
    (item) =>
      deriveVNextSemanticTargetKeyV01(item.target_ref) ===
      projection.target_key,
  );
  if (
    !effect ||
    effect.after_state.presence !== "present" ||
    canonicalizeProtocolValueV01(effect.after_state.state_ref) !==
      canonicalizeProtocolValueV01(projection.state_ref) ||
    receipt.source_proposal.proposal_id !== projection.source_proposal_id ||
    receipt.source_proposal.proposal_fingerprint !== projection.source_proposal_fingerprint ||
    !stateCandidate || stateCandidate.candidate_id !== projection.source_candidate_id ||
    stateCandidate.candidate_fingerprint !== projection.source_candidate_fingerprint ||
    transition.gate_record.intended_effects.find(
      (item) => item.target_key === projection.target_key,
    )?.expected_revision !== head.revision
  ) {
    throw new Error("semantic_target_head_receipt_drift");
  }
  assertTargetHeadMatchesReceiptEffect(head, receipt, effect);
  return receipt;
}

function buildLaterPacket(
  input: ResolvedCompileTaskContextPacketInputV01,
  transition: ValidatedVNextSemanticTransitionRelationV01,
  presentEffects: ResolvedPresentEffectV01[],
  personalPerspectiveSelection: PersonalPerspectiveContextSelectionV01,
  canonicalPersonalPerspectiveScope: boolean,
): TaskContextPacketV01 {
  const receiptRef = createStateTransitionReceiptLineageRefV01(
    transition.receipt,
  );
  const priorPacketRef = createPriorPacketLineageRef(input.prior_packet);
  const beforeSnapshots = new Set(
    transition.receipt.effects.flatMap((effect) =>
      effect.before_state.presence === "present"
        ? [
            snapshotKey(
              effect.before_state.state_ref,
              effect.before_state.state_fingerprint,
            ),
          ]
        : [],
    ),
  );
  const unrelatedSelected = input.prior_packet.selected_context.filter(
    (entry) =>
      !beforeSnapshots.has(selectedEntrySnapshotKey(entry)) &&
      (!canonicalPersonalPerspectiveScope ||
        !isPersonalPerspectiveSelectedEntryV01(entry)),
  );
  const selectedContext: TaskContextPacketSelectedEntryV01[] = [
    ...unrelatedSelected,
    ...presentEffects.map(({ effect, projection }) => ({
      entry_id: `accepted-state:${projection.state_ref.external_id}`,
      entry_kind: "accepted_state_ref" as const,
      source_ref: projection.state_fingerprint,
      external_ref: projection.state_ref,
      why_included:
        "Selected from the exact persisted semantic-state projection after the bound transition.",
      currentness: {
        status: "fresh" as const,
        as_of:
          effect.after_application_observation_ref.observed_at ??
          transition.receipt.applied_at,
        basis:
          "Bound to the exact local after-application observation recorded by the transition receipt.",
        source_ref: effect.after_application_observation_ref,
      },
      trust_class: projection.state_ref.trust_class,
      compatibility_source_ref: receiptRef,
      bounded_summary: projection.bounded_state_summary,
    })),
    ...(canonicalPersonalPerspectiveScope
      ? continuingPersonalPerspectiveEntries(input, personalPerspectiveSelection)
      : []),
  ];
  const retractExclusions: TaskContextPacketExcludedEntryV01[] =
    transition.receipt.effects.flatMap((effect, index) =>
      effect.operation === "retract" &&
      effect.before_state.presence === "present"
        ? [
            {
              entry_id: `retracted-state:${index}:${effect.before_state.state_ref.external_id}`,
              source_ref: effect.before_state.state_fingerprint,
              external_ref: effect.before_state.state_ref,
              why_excluded:
                "Excluded because the exact persisted semantic state was retracted by the bound transition receipt.",
              currentness: {
                status: "fresh" as const,
                as_of: receiptRef.observed_at ?? transition.receipt.recorded_at,
                basis:
                  "Bound to the exact persisted StateTransitionReceipt retraction lineage.",
                source_ref: receiptRef,
              },
            },
          ]
        : [],
    );
  const expiresAt = resolveExpiryPolicy(
    input.expiry_policy,
    input.prior_packet.expires_at,
  );
  return buildTaskContextPacketV01({
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    work_ref: input.prior_packet.work_ref,
    generated_at: input.generated_at,
    expires_at: expiresAt,
    task: input.prior_packet.task,
    current_projection: input.prior_packet.current_projection,
    selected_context: selectedContext,
    excluded_context: [
      ...input.prior_packet.excluded_context.filter((entry) => {
        if (
          entry.why_excluded !== "Excluded by the explicit selected-context budget." ||
          !entry.external_ref ||
          !entry.source_ref
        ) {
          return true;
        }
        const key = snapshotKey(entry.external_ref, entry.source_ref);
        return !beforeSnapshots.has(key) && !selectedContext.some(
          (selected) => selectedEntrySnapshotKey(selected) === key,
        );
      }),
      ...retractExclusions,
      ...(canonicalPersonalPerspectiveScope
        ? personalPerspectiveSelection.excluded_context
        : []),
    ],
    tensions: input.prior_packet.tensions,
    risks: input.prior_packet.risks,
    gaps: input.prior_packet.gaps,
    constraints: input.prior_packet.constraints,
    capability_grant: input.prior_packet.capability_grant,
    criterion_verification_plan: input.prior_packet.criterion_verification_plan,
    return_contract: input.prior_packet.return_contract,
    source_status: input.prior_packet.source_status,
    compatibility: {
      ...input.prior_packet.compatibility,
      source_contracts: uniqueStrings([
        ...input.prior_packet.compatibility.source_contracts,
        input.prior_packet.packet_version,
        transition.receipt.transition_receipt_version,
        VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
        ...(canonicalPersonalPerspectiveScope
          ? [PERSONAL_PERSPECTIVE_CONTEXT_SELECTION_VERSION_V01]
          : []),
      ]),
      source_refs: normalizeRefs([
        ...input.prior_packet.compatibility.source_refs,
        priorPacketRef,
        receiptRef,
        ...(canonicalPersonalPerspectiveScope &&
        personalPerspectiveSelection.scope_lineage_ref
          ? [personalPerspectiveSelection.scope_lineage_ref]
          : []),
      ]),
      warnings: uniqueStrings([
        ...input.prior_packet.compatibility.warnings,
        "Later context was compiled by an explicit local call; receipt presence alone does not trigger packet mutation.",
        ...(canonicalPersonalPerspectiveScope
          ? [
              personalPerspectiveSelection.scope_status === "included"
                ? "Personal Perspective candidates passed through the explicit project scope, review, currentness, trust, and context-budget boundary."
                : "Personal Perspective remained excluded by the project's fail-closed scope setting.",
            ]
          : []),
      ]),
    },
    authority_notes: [
      ...input.prior_packet.authority_summary.notes,
      "The Context Compiler reads persisted state but does not authorize or apply semantic transitions.",
    ],
  }, {
    required_selected_entry_ids: selectedContext.filter((entry) =>
      entry.entry_kind !== "accepted_state_ref" ||
      presentEffects.some(({ projection }) =>
        selectedEntrySnapshotKey(entry) === snapshotKey(projection.state_ref, projection.state_fingerprint),
      ),
    ).map((entry) => entry.entry_id),
  });
}

function continuingPersonalPerspectiveEntries(
  input: ResolvedCompileTaskContextPacketInputV01,
  selection: PersonalPerspectiveContextSelectionV01,
): TaskContextPacketSelectedEntryV01[] {
  // Eligibility and current scope have already been checked by the selector.
  // Use the packet owner's normalization and mandatory budget; keep every
  // eligible entry so missing, extra or changed material still fails the chain.
  const entries = selectTaskContextPacketEntriesV01(
    selection.selected_context,
    input.prior_packet.constraints.context_budget,
    selection.selected_context.map((entry) => entry.entry_id),
  ).selected;
  const candidates = uniqueProtocolValuesV01([
    ...(input.personal_perspective_candidates ?? []),
  ]);
  return entries.map((entry) => {
    const prior = input.prior_packet.selected_context.filter(
      (historical) => historical.entry_id === entry.entry_id &&
        isPersonalPerspectiveSelectedEntryV01(historical),
    );
    if (
      prior.length !== 1 ||
      entries.filter((other) => other.entry_id === entry.entry_id).length !== 1 ||
      candidates.filter((candidate) =>
        candidate.entry.entry_id.trim() === entry.entry_id,
      ).length !== 1
    ) {
      return entry;
    }
    const historical = prior[0]!;
    // Before reason preservation, this exact sentence replaced the caller's
    // reason. Only an otherwise identical legacy entry can retain it. The lost
    // historical caller text is neither recovered nor inserted retroactively.
    if (
      historical.why_included !==
      "Included because this project explicitly permits Personal Perspective and the material passed project scope, review, currentness, trust, and context-selection checks."
    ) {
      return entry;
    }
    const continuing = { ...entry, why_included: historical.why_included };
    return canonicalizeProtocolValueV01(continuing) === canonicalizeProtocolValueV01(historical)
      ? continuing
      : entry;
  });
}

function createPriorPacketLineageRef(
  packet: TaskContextPacketV01,
): ExternalRefV01 {
  return {
    ref_version: "external_ref.v0.1",
    ref_type: "task_context_packet",
    external_id: packet.packet_id,
    trust_class: "derived_interpretation",
    observed_at: packet.generated_at,
    source_ref: packet.integrity.fingerprint,
    compatibility_namespace:
      VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
  };
}

function resolveExpiryPolicy(
  policy: VNextTaskContextPacketExpiryPolicyV01,
  priorExpiresAt: string | null,
): string | null {
  if (policy?.mode === "reuse_prior") {
    if (Object.keys(policy).length !== 1) {
      throw new Error("task_context_expiry_policy_invalid");
    }
    return priorExpiresAt;
  }
  if (
    policy?.mode !== "explicit" ||
    Object.keys(policy).some((key) => !["mode", "expires_at"].includes(key)) ||
    !(policy.expires_at === null || typeof policy.expires_at === "string")
  ) {
    throw new Error("task_context_expiry_policy_invalid");
  }
  return policy.expires_at;
}

function selectedEntrySnapshotKey(
  entry: TaskContextPacketSelectedEntryV01,
): string {
  return entry.external_ref && entry.source_ref
    ? snapshotKey(entry.external_ref, entry.source_ref)
    : "";
}

function snapshotKey(ref: ExternalRefV01, fingerprint: string): string {
  return `${canonicalizeProtocolValueV01(normalizeExternalRefPrimitiveV01(ref))}|${fingerprint}`;
}

function normalizeRefs(refs: ExternalRefV01[]): ExternalRefV01[] {
  return uniqueProtocolValuesV01(
    refs.map(normalizeExternalRefPrimitiveV01),
  ).sort(compareExternalRefsV01);
}

function uniqueStrings(values: string[]): string[] {
  return [
    ...new Set(values.map((value) => value.trim()).filter(Boolean)),
  ].sort();
}

function assertCompilerInputKeys(
  input: CompileTaskContextPacketFromPersistedSemanticStateInputV01,
): void {
  const allowed = new Set([
    "workspace_id",
    "project_id",
    "prior_packet",
    "transition_receipt_id",
    "transition_receipt_fingerprint",
    "expiry_policy",
    "personal_perspective_candidates",
    "clock",
  ]);
  for (const key of Object.keys(input)) {
    if (allowed.has(key)) continue;
    throw new Error(
      key === "generated_at"
        ? "local_runtime_timestamp_input_forbidden"
        : `persisted_context_compiler_input_unknown_field:${key}`,
    );
  }
}

// Rebuild only the scope metadata in an existing operator output. No
// candidates enter this path. A scope edit cannot change the original bytes
// or authorize selection of personal material on a new task.
function recordedOperatorSelection(
  packet: TaskContextPacketV01,
  scope: PersonalPerspectiveEffectiveScopeV01,
  empty: PersonalPerspectiveContextSelectionV01,
): PersonalPerspectiveContextSelectionV01 {
  const invalid = () => new Error("compiled_packet_replay_mismatch");
  // Control writes compare revisions, not wall-clock order. Only the first
  // and latest revision have an independently stored timestamp to compare.
  const revisions = new Set<number>();
  let revision = 0;
  let latest: ExternalRefV01 | null = null;
  for (const ref of packet.compatibility.source_refs) {
    if (ref.ref_type !== "project_personal_perspective_scope" ||
        ref.compatibility_namespace !== PROJECT_CONTROLS_CONTEXT_LINEAGE_NAMESPACE_V01) continue;
    const n = Number(ref.source_ref?.match(/^scope-revision:([1-9]\d*)$/)?.[1]);
    const at = ref.observed_at && parseStrictIsoTimestampV01(ref.observed_at);
    if (!scope.scope_revision || !scope.created_at || !scope.updated_at ||
        !Number.isSafeInteger(n) || n > scope.scope_revision || revisions.has(n) || typeof at !== "number" ||
        (n === 1 && ref.observed_at !== scope.created_at) ||
        (n === scope.scope_revision && ref.observed_at !== scope.updated_at)) throw invalid();
    revisions.add(n);
    const expected = createPersonalPerspectiveScopeLineageRefV01({
      ...scope, scope_revision: n, updated_at: ref.observed_at!,
    });
    if (!expected || canonicalizeProtocolValueV01(ref) !==
        canonicalizeProtocolValueV01(normalizeExternalRefPrimitiveV01(expected))) throw invalid();
    if (n > revision) { revision = n; latest = ref; }
  }
  if (!latest) {
    // A later first edit cannot add a source to an immutable result. The
    // caller still requires the exact stored packet and current own effects.
    return { ...empty, scope_status: "not_configured", scope_revision: null, scope_lineage_ref: null };
  }
  // Each edit after the first explicit choice must toggle inclusion.
  const toggled = (scope.scope_revision! - revision) % 2 !== 0;
  return { ...empty, scope_status: scope.effectively_included !== toggled ? "included" : "excluded",
    scope_revision: revision, scope_lineage_ref: latest };
}

function readCompilerPersonalPerspectiveScope(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
): {
  scope: PersonalPerspectiveEffectiveScopeV01;
  canonical_project_scope: boolean;
} {
  const controlTable = db
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'vnext_project_personal_perspective_scopes'",
    )
    .get();
  const canonicalProject = controlTable
    ? db
        .prepare(
          `SELECT 1 FROM vnext_project_identities
           WHERE workspace_id = ? AND project_id = ?`,
        )
        .get(input.workspace_id, input.project_id)
    : null;
  if (canonicalProject) {
    return {
      scope: readPersonalPerspectiveEffectiveScopeV01(db, input),
      canonical_project_scope: true,
    };
  }
  return {
    canonical_project_scope: false,
    scope: {
      effective_scope_version: PERSONAL_PERSPECTIVE_EFFECTIVE_SCOPE_VERSION_V01,
      workspace_id: input.workspace_id,
      project_id: input.project_id,
      status: "not_configured",
      configured: false,
      effectively_included: false,
      scope_revision: null,
      created_at: null,
      updated_at: null,
      effective_context_behavior: "excluded_fail_closed",
      explanation:
        "No project-specific choice has been made. Personal Perspective is excluded by default.",
    },
  };
}
