import { readProjectWorkBindingV01 } from "./project-work-binding";
import { isOrdinarySuccessorRevisionV01 } from "./authored-successor-revision";
import { isHistoricalProjectSelectionRevision } from "@/lib/vnext/project-selection";
import type { ProjectSelectionRevision } from "@/lib/vnext/project-selection";
import { parseWorkHandoff, readWorkHandoff, handoffCheck } from "../work-handoff";
import { rootBinding } from "./stateless-source-review";
import { effectiveDirection, assertPacketDirectionCurrent, readPacketDirectionInterpretation } from "../persistence/project-direction-store";
import { hasProspectiveInput, readProspectiveHandoff, SELECTED_SOURCE_INSPECTION } from "../prospective-agenda";
import { accessSync, constants, statSync } from "node:fs";

import type Database from "better-sqlite3";
import { readSelectedWorkSources } from "@/lib/intake/selected-work-source-comparison";

import {
  assertVNextDurableSemanticStoreSchemaV01,
  insertVNextCoreRecordV01,
  readVNextCoreRecordV01,
  type VNextCoreRecordEnvelopeV01,
} from "@/lib/vnext/persistence/durable-semantic-store";
import { readCanonicalProjectWithRootV01 } from "@/lib/vnext/persistence/project-identity-registry";
import { readActiveProjectSelectionV01 } from "@/lib/vnext/persistence/project-lifecycle-registry";
import { canonicalizeProtocolValueV01 } from "@/lib/vnext/protocol-primitives";
import { validateTaskContextPacketV01 } from "@/lib/vnext/task-context-packet";
import {
  VNextLocalOperatorSessionErrorV01,
  admitVNextLocalOperatorMutationInsideTransactionV01,
  type VNextLocalOperatorPilotConfigV01,
  type VNextLocalOperatorSecretSourceV01,
  type VNextLocalOperatorSessionCredentialV01,
} from "@/lib/vnext/runtime/local-operator-session";
import type { VNextLocalRuntimeClockV01 } from "@/lib/vnext/runtime/local-runtime-clock";
import {
  buildInitialProjectWorkTaskContextPacketV01,
  INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
  InitialProjectWorkContextErrorV01,
  inspectInitialProjectWorkPacketLineageV01,
  normalizeInitialProjectWorkDefinitionV01,
} from "@/lib/vnext/runtime/initial-project-work-context";
import {
  VNextOperatorPilotContinuityErrorV01,
  inspectVNextOperatorPilotPacketLineagesV01,
} from "@/lib/vnext/runtime/operator-pilot-project-continuity";
import {
  VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
} from "@/lib/vnext/runtime/persisted-semantic-context-compiler";
import {
  AUTHORED_SUCCESSOR_CONTEXT_V01,
  AUTHORED_SUCCESSOR_TASK_V01,
  PROJECT_WORK_INITIALIZATION_VERSION_V01,
  type DefineInitialProjectWorkRequestV01,
  type DefineInitialProjectWorkResultV01,
  type ProjectWorkDefinitionV01,
  type ProjectWorkInitializationV01,
} from "@/types/vnext/project-work-initialization";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import { PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01, PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01 } from "@/types/vnext/project-work-revision";
import { SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01 } from "@/types/vnext/operational-context-selection";
import { inspectProjectManagedRunHistoryV01 } from "@/lib/vnext/runtime/project-managed-run-history";
import { readProjectWorkRevisionEligibilityV01 } from "@/lib/vnext/runtime/project-work-revision";

const MAX_PROJECT_WORK_RECORDS = 4_096;
const REQUEST_KEYS = [
  "action",
  "workspace_id",
  "project_id",
  "expected_active_project_id",
  "expected_active_selection_revision",
  "expected_initialization_state",
  "goal",
  "success_criteria",
  "non_goals",
] as const;

export class ProjectWorkInitializationErrorV01 extends Error {
  constructor(readonly code: string, readonly status = 409) {
    super(code);
    this.name = "ProjectWorkInitializationErrorV01";
  }
}

export interface ProjectWorkInitializationDependenciesV01 {
  root_available?: (root: string) => boolean;
  /** Only the authenticated work review requests historical source names and omission reasons. */
  include_result_basis?: boolean;
}

export function readProjectWorkInitializationV01(
  db: Database.Database,
  input: {
    workspace_id: string;
    project_id: string;
  },
  dependencies: ProjectWorkInitializationDependenciesV01 = {},
): ProjectWorkInitializationV01 {
  return readProjectWorkInitializationSnapshotV01(db, input, dependencies).projection;
}

export function readProjectWorkForReviewV01(db: Database.Database, scope: { workspace_id: string; project_id: string }, at: string): ProjectWorkInitializationV01 {
  const { projection, packet } = readProjectWorkInitializationSnapshotV01(db, scope, { include_result_basis: true });
  if (!packet || !hasProspectiveInput(packet)) return projection;
  try {
    const direction = readPacketDirectionInterpretation(db, packet, at);
    const criteria = readProspectiveHandoff(packet, at, direction)?.decision_criteria;
    return criteria ? { ...projection, decision_criteria: criteria } : projection;
  } catch {
    // Optional interpretation requires a known direction. The selected notes
    // and the ordinary work definition remain available if it cannot be read.
    return projection;
  }
}

/** Internal read-snapshot material. Never add the packet to the public projection. */
export function readProjectWorkInitializationSnapshotV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  dependencies: ProjectWorkInitializationDependenciesV01 = {},
): { projection: ProjectWorkInitializationV01; packet: TaskContextPacketV01 | null; task_origin_fingerprint: string | null } {
  let packet: TaskContextPacketV01 | null = null;
  let taskOriginFingerprint: string | null = null;
  try {
    const projection = readProjectWorkInitializationStrictV01(db, input, dependencies, (value, origin) => { packet = value; taskOriginFingerprint = origin; });
    return { projection, packet, task_origin_fingerprint: taskOriginFingerprint };
  } catch {
    return { projection: unavailableV01(db, input, "source_unavailable"), packet: null, task_origin_fingerprint: null };
  }
}

export function defineInitialProjectWorkV01(
  db: Database.Database,
  input: {
    config: VNextLocalOperatorPilotConfigV01;
    credential: VNextLocalOperatorSessionCredentialV01;
    request: unknown;
    clock?: VNextLocalRuntimeClockV01;
    secret_source?: VNextLocalOperatorSecretSourceV01;
  },
  dependencies: ProjectWorkInitializationDependenciesV01 = {},
): DefineInitialProjectWorkResultV01 {
  const request = parseRequestV01(input.request);
  normalizeInitialProjectWorkDefinitionV01(request);
  if (
    request.workspace_id !== input.config.workspace_id ||
    request.project_id !== input.config.project_id ||
    request.expected_active_project_id !== input.config.project_id
  ) {
    refuse("first_work_scope_conflict", 403);
  }
  if (db.inTransaction) refuse("first_work_transaction_conflict", 409);
  db.exec("BEGIN IMMEDIATE");
  try {
    const sessionAdmission =
      admitVNextLocalOperatorMutationInsideTransactionV01(db, {
        config: input.config,
        credential: input.credential,
        clock: input.clock,
        secret_source: input.secret_source,
      });
    const result = defineInitialProjectWorkInsideTransactionV01(db, {
      scope: input.config, request, admission: sessionAdmission,
    }, dependencies);
    db.exec("COMMIT");
    return { ...result, session_admission: {
      cookie_value: sessionAdmission.cookie_value,
      cookie_expires_at: sessionAdmission.cookie_expires_at,
      cookie_max_age_seconds: sessionAdmission.cookie_max_age_seconds,
    } };
  } catch (error) {
    if (db.inTransaction) db.exec("ROLLBACK");
    if (error instanceof ProjectWorkInitializationErrorV01 || error instanceof InitialProjectWorkContextErrorV01 ||
      error instanceof VNextLocalOperatorSessionErrorV01) throw error;
    throw new ProjectWorkInitializationErrorV01("first_work_write_failed", 409);
  }
}

/** Authenticated callers own admission and commit/rollback. Browser and private
 * Companion use this same initial compiler, eligibility and lineage writer. */
export function defineInitialProjectWorkInsideTransactionV01(
  db: Database.Database,
  input: {
    scope: Pick<VNextLocalOperatorPilotConfigV01, "workspace_id" | "project_id" | "operator_id">;
    request: unknown;
    admission: { session: { session_id: string }; action_observed_at: string };
  },
  dependencies: ProjectWorkInitializationDependenciesV01 = {},
): Omit<DefineInitialProjectWorkResultV01, "session_admission"> {
  const request = parseRequestV01(input.request);
  const definition = normalizeInitialProjectWorkDefinitionV01(request);
  if (
    request.workspace_id !== input.scope.workspace_id ||
    request.project_id !== input.scope.project_id ||
    request.expected_active_project_id !== input.scope.project_id
  ) {
    refuse("first_work_scope_conflict", 403);
  }
  if (!db.inTransaction) refuse("first_work_transaction_required", 409);
  const sessionAdmission = input.admission;
  try {
    const active = readActiveProjectSelectionV01(
      db,
      input.scope.workspace_id,
    );
    if (request.expected_project_work_binding !== undefined &&
      request.expected_project_work_binding !== readProjectWorkBindingV01(db, input.scope)) refuse("first_work_project_binding_changed", 409);
    if (request.expected_project_work_binding === undefined && (
      active?.project_id !== request.expected_active_project_id ||
      active.selection_revision !== request.expected_active_selection_revision
    )) {
      refuse("first_work_active_selection_conflict", 409);
    }
    const registration = readCanonicalProjectWithRootV01(db, input.scope);
    if (!registration) refuse("first_work_project_missing", 404);
    const rootAvailable =
      dependencies.root_available ?? rootAvailableSynchronouslyV01;
    if (!rootAvailable(registration.root_binding.local_root.normalized_path)) {
      refuse("first_work_root_unavailable", 409);
    }
    if (request.handoff) {
      const h = parseWorkHandoff(request.handoff.snapshot);
      handoffCheck(Object.keys(request.handoff).sort().join() === "expected_direction_ref,expected_root_fingerprint,snapshot" &&
        h.source.project_id !== request.project_id && canonicalizeProtocolValueV01(h.task) === canonicalizeProtocolValueV01(definition) &&
        rootBinding(db, input.scope).fingerprint === request.handoff.expected_root_fingerprint &&
        (effectiveDirection(db, input.scope, sessionAdmission.action_observed_at)?.ref ?? null) === request.handoff.expected_direction_ref, "receiving_binding_changed");
    }
    const initialization = readProjectWorkInitializationStrictV01(
      db,
      input.scope,
      { root_available: rootAvailable },
    );
    if (
      initialization.state === "defined_initial_work" &&
      initialization.current_packet &&
      initialization.current_work &&
      sameDefinitionV01(initialization.current_work, definition)
    ) {
      const record = readVNextCoreRecordV01(db, {
        record_kind: "task_context_packet",
        record_id: initialization.current_packet.packet_id,
        workspace_id: input.scope.workspace_id,
        project_id: input.scope.project_id,
      });
      if (!record) refuse("first_work_packet_missing", 409);
      const packet = record.payload as TaskContextPacketV01;
      handoffCheck((readWorkHandoff(packet)?.fingerprint ?? null) === (request.handoff?.snapshot.fingerprint ?? null), "duplicate_changed");
      return resultV01("exact_replay", packet, definition);
    }
    if (initialization.state === "defined_initial_work") {
      refuse("first_work_already_defined", 409);
    }
    if (initialization.state !== "not_defined") {
      refuse("first_work_state_changed", 409);
    }
    const built = buildInitialProjectWorkTaskContextPacketV01({
      workspace_id: input.scope.workspace_id,
      project_id: input.scope.project_id,
      operator_id: input.scope.operator_id,
      session_id: sessionAdmission.session.session_id,
      expected_active_selection_revision:
        request.expected_active_selection_revision,
      ...(request.expected_project_work_binding ? { expected_project_work_binding: request.expected_project_work_binding } : {}),
      definition,
      ...(request.handoff ? { handoff: request.handoff.snapshot } : {}),
      generated_at: sessionAdmission.action_observed_at,
    });
    if (
      validateTaskContextPacketV01(built.packet, {
        evaluated_at: built.packet.generated_at,
      }).status !== "valid"
    ) {
      refuse("first_work_packet_invalid", 422);
    }
    const write = insertVNextCoreRecordV01(db, {
      record_kind: "task_context_packet",
      record_id: built.packet.packet_id,
      workspace_id: built.packet.workspace_id,
      project_id: built.packet.project_id,
      fingerprint: built.packet.integrity.fingerprint,
      idempotency_key: built.lineage.idempotency_key,
      payload: built.packet,
      created_at: built.packet.generated_at,
    });
    if (write.status !== "inserted") {
      refuse("first_work_insert_conflict", 409);
    }
    if (request.handoff) assertPacketDirectionCurrent(db, built.packet, built.packet.generated_at);
    const lineage = inspectInitialProjectWorkPacketLineageV01(db, {
      workspace_id: input.scope.workspace_id,
      project_id: input.scope.project_id,
      packet: built.packet,
    });
    if (!lineage.projection_current) {
      refuse("first_work_state_changed", 409);
    }
    return resultV01("inserted", built.packet, definition);
  } catch (error) {
    if (
      error instanceof ProjectWorkInitializationErrorV01 ||
      error instanceof InitialProjectWorkContextErrorV01 ||
      error instanceof VNextLocalOperatorSessionErrorV01
    ) {
      throw error;
    }
    throw new ProjectWorkInitializationErrorV01(
      "first_work_write_failed",
      409,
    );
  }
}

function readProjectWorkInitializationStrictV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  dependencies: ProjectWorkInitializationDependenciesV01,
  retainPacket: (packet: TaskContextPacketV01, taskOriginFingerprint: string | null) => void = () => {},
): ProjectWorkInitializationV01 {
  assertVNextDurableSemanticStoreSchemaV01(db);
  const registration = readCanonicalProjectWithRootV01(db, input);
  const active = readActiveProjectSelectionV01(db, input.workspace_id);
  const revisionEligibility = readProjectWorkRevisionEligibilityV01(
    db,
    input,
    dependencies,
  );
  if (!registration) return unavailableV01(db, input, "project_unavailable");
  const rootAvailable =
    dependencies.root_available ?? rootAvailableSynchronouslyV01;
  if (!rootAvailable(registration.root_binding.local_root.normalized_path)) {
    return unavailableV01(db, input, "root_unavailable");
  }
  const records = readBoundedProjectWorkRecordsV01(db, input);
  const runHistory = inspectProjectManagedRunHistoryV01(db, input);
  if (runHistory.status === "unavailable") {
    refuse("first_work_run_history_unavailable", 409);
  }
  const stateCount = countScopedRowsV01(
    db,
    "vnext_semantic_state_entries",
    input,
  );
  const headCount = countScopedRowsV01(
    db,
    "vnext_semantic_target_heads",
    input,
  );
  const packetRecords = records.filter(
    (record) => record.record_kind === "task_context_packet",
  );
  const invalidPacketReasons: ProjectWorkInitializationV01["reason"][] = [];
  let validInitialPacketCount = 0;
  const validPackets = packetRecords.flatMap((record) => {
    const packet = record.payload as TaskContextPacketV01;
    try {
      if (
        validateTaskContextPacketV01(packet, {
          evaluated_at: packet.generated_at,
        }).status !== "valid"
      ) {
        invalidPacketReasons.push("malformed_packet_record");
        return [];
      }
      if (
        packet.compatibility.source_contracts.includes(
          INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
        ) &&
        !packet.compatibility.source_contracts.some(contract => (contract === PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01 || contract === PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01)) &&
        !packet.compatibility.source_contracts.includes(
          VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
        )
      ) {
        validInitialPacketCount += 1;
      }
      return [packet];
    } catch {
      // A packet whose exact executable lineage cannot be proven is durable
      // history, not evidence that this project has never had work. Keep it
      // out of current selection and fail closed into recovery below.
      const invalidReason = invalidPacketReasonV01(packet);
      if (invalidReason) invalidPacketReasons.push(invalidReason);
      return [];
    }
  });
  const lineages = inspectVNextOperatorPilotPacketLineagesV01(db, {
    config: { enabled: true, ...input, operator_id: "initialization-read", database_path: ":bounded-read:" },
    packets: validPackets.map((packet) => ({ packet_id: packet.packet_id, packet_fingerprint: packet.integrity.fingerprint })),
  });
  const inspected = validPackets.flatMap((packet, index) => {
    const lineage = lineages[index];
    if (!lineage) {
      const invalidReason = invalidPacketReasonV01(packet);
      if (invalidReason) invalidPacketReasons.push(invalidReason);
      return [];
    }
    return [{ packet, lineage_kind: lineage.lineage_kind,
      prepared_from_result: lineage.lineage_kind === "authored_successor_task" ? lineage.prepared_from_result : undefined,
      projection_current: lineage.projection_current, prior_packet: lineage.prior_packet }];
  });
  // A sparse predecessor may still select only current state. Work succession
  // comes from validated packet lineage, not equality with all canonical state.
  const semanticPredecessors = new Set(inspected.flatMap((entry) => [
    ...((entry.lineage_kind === "stateless_review_terminal_successor" || entry.lineage_kind === "stateless_review_replacement" || entry.lineage_kind === "semantic_transition" || entry.lineage_kind === "authored_successor_task") && entry.prior_packet
      ? [`${entry.prior_packet.packet_id}|${entry.prior_packet.packet_fingerprint}`] : []),
    // The validated bounded preparation compiler retains its exact source
    // packet as lineage, not a competing current task.
    ...(entry.packet.compatibility.source_contracts.includes(SELECTED_SOURCE_INSPECTION)
      ? entry.packet.compatibility.source_refs.filter(ref => ref.ref_type === "task_context_packet" &&
        ref.compatibility_namespace === "vnext_bounded_automation_context_compiler.v0.1").map(ref => `${ref.external_id}|${ref.source_ref}`) : []),
  ]));
  const currentCandidates = inspected.filter((entry) =>
    entry.projection_current &&
    !semanticPredecessors.has(`${entry.packet.packet_id}|${entry.packet.integrity.fingerprint}`),
  );
  const current = currentCandidates
    .sort(
      (left, right) =>
        left.packet.generated_at.localeCompare(right.packet.generated_at) ||
        left.packet.packet_id.localeCompare(right.packet.packet_id),
    )
    .at(-1);
  const duplicateInitialCandidate = Boolean(
    current?.lineage_kind === "initial_user_defined" &&
      validInitialPacketCount > 1,
  );
  const invalidBlocksCurrent = Boolean(
    current &&
      invalidPacketReasons.some((reason) => {
        if (reason === "malformed_packet_record") return true;
        if (current.lineage_kind === "semantic_transition") {
          return reason === "invalid_semantic_transition_lineage";
        }
        if ((current.lineage_kind === "pre_execution_user_revision" || current.lineage_kind === "pre_execution_new_task")) {
          return reason === "invalid_revision_lineage";
        }
        return true;
      }),
  );
  if (
    current &&
    currentCandidates.length === 1 &&
    !duplicateInitialCandidate &&
    !invalidBlocksCurrent
  ) {
    const state =
      (current.lineage_kind === "stateless_review_terminal_successor" || current.lineage_kind === "stateless_review_replacement") ? "defined_new_task" :
      current.lineage_kind === "bounded_preparation" ? "defined_preparation_work" :
      current.lineage_kind === "authored_successor_task" ? "defined_successor_work" :
      current.lineage_kind === "initial_user_defined"
        ? "defined_initial_work"
        : (current.lineage_kind === "pre_execution_user_revision" || current.lineage_kind === "pre_execution_new_task")
          ? current.lineage_kind === "pre_execution_new_task" ? "defined_new_task" : "defined_revised_work"
          : current.lineage_kind === "semantic_transition"
            ? "defined_transition_work"
            : "defined_operational_continuation_work";
    const reason =
      (current.lineage_kind === "stateless_review_terminal_successor" || current.lineage_kind === "stateless_review_replacement") ? "current_new_task_packet" :
      current.lineage_kind === "bounded_preparation" ? "current_preparation_packet" :
      current.lineage_kind === "authored_successor_task" ? "current_successor_packet" :
      current.lineage_kind === "initial_user_defined"
        ? "current_initial_packet"
        : (current.lineage_kind === "pre_execution_user_revision" || current.lineage_kind === "pre_execution_new_task")
          ? current.lineage_kind === "pre_execution_new_task" ? "current_new_task_packet" : "current_revision_packet"
          : current.lineage_kind === "semantic_transition"
            ? "current_transition_packet"
            : "current_operational_continuation_packet";
    const selectedSources = readSelectedWorkSources(current.packet);
    const byPacket = new Map(inspected.map(entry => [`${entry.packet.packet_id}|${entry.packet.integrity.fingerprint}`, entry]));
    let taskOrigin: typeof current | undefined = current;
    // The lineage owners validated these exact same-task revision edges above,
    // including successor origin bindings. Stop at the original successor:
    // its own predecessor is a different task, not an ordinary revision.
    while (taskOrigin && (taskOrigin.lineage_kind === "pre_execution_user_revision" ||
      isOrdinarySuccessorRevisionV01(taskOrigin.packet))) {
      taskOrigin = taskOrigin.prior_packet
        ? byPacket.get(`${taskOrigin.prior_packet.packet_id}|${taskOrigin.prior_packet.packet_fingerprint}`) : undefined;
    }
    const previous = taskOrigin?.lineage_kind === "pre_execution_new_task" && taskOrigin.prior_packet
      ? byPacket.get(`${taskOrigin.prior_packet.packet_id}|${taskOrigin.prior_packet.packet_fingerprint}`) : null;
    retainPacket(current.packet, taskOrigin && ["initial_user_defined", "pre_execution_new_task", "authored_successor_task"].includes(taskOrigin.lineage_kind)
      ? taskOrigin.packet.integrity.fingerprint : null);
    return {
      ...baseV01(
        input,
        active?.project_id ?? null,
        active?.selection_revision ?? null,
        revisionEligibility,
      ),
      state,
      reason,
      current_work: structuredClone(current.packet.task),
      ...(dependencies.include_result_basis && taskOrigin?.prepared_from_result ? { prepared_from_result: taskOrigin.prepared_from_result } : {}),
      ...(previous ? { previous_preparation: {
        goal: previous.packet.task.goal, packet_fingerprint: previous.packet.integrity.fingerprint, marked_complete: false as const,
      } } : {}),
      ...(selectedSources.length > 0
        ? { selected_source_context: selectedSources }
        : {}),
      current_packet: {
        packet_id: current.packet.packet_id,
        packet_fingerprint: current.packet.integrity.fingerprint,
        generated_at: current.packet.generated_at,
        ...(current.lineage_kind === "authored_successor_task" && current.packet.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_CONTEXT_V01)
          ? { expires_at: current.packet.expires_at } : {}),
        lineage_kind: current.lineage_kind,
      },
      mutation_eligible: false,
    };
  }
  if (
    records.length === 0 &&
    runHistory.status === "none" &&
    stateCount === 0 &&
    headCount === 0
  ) {
    return {
      ...baseV01(
        input,
        active?.project_id ?? null,
        active?.selection_revision ?? null,
        revisionEligibility,
      ),
      state: "not_defined",
      reason: "zero_durable_work_history",
      current_work: null,
      current_packet: null,
      mutation_eligible: revisionEligibility.project_work_binding != null,
    };
  }
  const unresolvedReason: ProjectWorkInitializationV01["reason"] =
    currentCandidates.length > 1 ||
    duplicateInitialCandidate ||
    validInitialPacketCount > 1
      ? "multiple_current_packet_candidates"
      : invalidPacketReasons[0] ??
        (inspected.some((entry) => !entry.projection_current)
          ? "superseded_work_without_current_packet"
          : "durable_history_without_current_packet");
  return {
    ...baseV01(
      input,
      active?.project_id ?? null,
      active?.selection_revision ?? null,
      revisionEligibility,
    ),
    state: "existing_history_without_current_packet",
    reason: unresolvedReason,
    current_work: null,
    current_packet: null,
    mutation_eligible: false,
  };
}

function invalidPacketReasonV01(
  packet: unknown,
): ProjectWorkInitializationV01["reason"] | null {
  if (!packet || typeof packet !== "object") {
    return "malformed_packet_record";
  }
  const candidate = packet as Partial<TaskContextPacketV01>;
  const contracts = Array.isArray(candidate.compatibility?.source_contracts)
    ? candidate.compatibility.source_contracts
    : [];
  if (contracts.includes(AUTHORED_SUCCESSOR_TASK_V01)) return "invalid_packet_lineage";
  if (contracts.includes(SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01)) {
    return "invalid_operational_continuation_lineage";
  }
  if (contracts.some(contract => (contract === PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01 || contract === PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01))) {
    return "invalid_revision_lineage";
  }
  if (contracts.includes(VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01)) {
    return "invalid_semantic_transition_lineage";
  }
  if (contracts.includes(INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01)) {
    return "invalid_packet_lineage";
  }
  // Other valid packet contracts can be durable execution or verification
  // history without participating in the current-work lineage. Their presence
  // cannot make an otherwise exact supported current packet ambiguous.
  return null;
}

function readBoundedProjectWorkRecordsV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
): VNextCoreRecordEnvelopeV01[] {
  const rows = db
    .prepare(
      `SELECT record_kind, record_id, workspace_id, project_id, fingerprint,
              idempotency_key, payload_json, created_at
         FROM vnext_core_records
        WHERE workspace_id = ? AND project_id = ?
        ORDER BY created_at, record_kind, record_id
        LIMIT ?`,
    )
    .all(
      input.workspace_id,
      input.project_id,
      MAX_PROJECT_WORK_RECORDS + 1,
    ) as Array<{
    record_kind: VNextCoreRecordEnvelopeV01["record_kind"];
    record_id: string;
    workspace_id: string;
    project_id: string;
    fingerprint: string;
    idempotency_key: string | null;
    payload_json: string;
    created_at: string;
  }>;
  if (rows.length > MAX_PROJECT_WORK_RECORDS) {
    refuse("first_work_history_bound_exceeded", 422);
  }
  return rows.map((row) => ({
    record_kind: row.record_kind,
    record_id: row.record_id,
    workspace_id: row.workspace_id,
    project_id: row.project_id,
    fingerprint: row.fingerprint,
    idempotency_key: row.idempotency_key,
    payload: JSON.parse(row.payload_json) as unknown,
    created_at: row.created_at,
  }));
}

function countScopedRowsV01(
  db: Database.Database,
  table: string,
  input: { workspace_id: string; project_id: string },
): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count FROM ${table}
        WHERE workspace_id = ? AND project_id = ?`,
    )
    .get(input.workspace_id, input.project_id) as { count: number };
  return row.count;
}

function parseRequestV01(value: unknown): DefineInitialProjectWorkRequestV01 {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    refuse("first_work_request_invalid", 400);
  }
  const request = value as Record<string, unknown>;
  const actual = Object.keys(request).sort();
  const expected = [...REQUEST_KEYS, ...(request.expected_project_work_binding !== undefined ? ["expected_project_work_binding"] : []), ...("handoff" in request ? ["handoff"] : [])].sort();
  if (
    canonicalizeProtocolValueV01(actual) !==
    canonicalizeProtocolValueV01(expected) ||
    ("handoff" in request && (!request.handoff || typeof request.handoff !== "object" || Array.isArray(request.handoff))) ||
    request.action !== "define_initial_project_work" ||
    request.expected_initialization_state !== "not_defined" ||
    typeof request.workspace_id !== "string" ||
    typeof request.project_id !== "string" ||
    typeof request.expected_active_project_id !== "string" ||
    (request.expected_project_work_binding !== undefined && !/^sha256:[a-f0-9]{64}$/u.test(String(request.expected_project_work_binding))) ||
    !(isHistoricalProjectSelectionRevision(request.expected_active_selection_revision) || (request.expected_project_work_binding !== undefined && request.expected_active_selection_revision === null))
  ) {
    refuse("first_work_request_invalid", 400);
  }
  return request as unknown as DefineInitialProjectWorkRequestV01;
}

function rootAvailableSynchronouslyV01(root: string): boolean {
  try {
    if (!statSync(root).isDirectory()) return false;
    accessSync(root, constants.R_OK | constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function sameDefinitionV01(
  left: ProjectWorkDefinitionV01,
  right: ProjectWorkDefinitionV01,
): boolean {
  return (
    canonicalizeProtocolValueV01(left) ===
    canonicalizeProtocolValueV01(right)
  );
}

function baseV01(
  input: { workspace_id: string; project_id: string },
  activeProjectId: string | null,
  activeSelectionRevision: ProjectSelectionRevision | null,
  revisionEligibility?: ReturnType<
    typeof readProjectWorkRevisionEligibilityV01
  >,
) {
  return {
    initialization_version: PROJECT_WORK_INITIALIZATION_VERSION_V01,
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    project_work_binding: revisionEligibility?.project_work_binding ?? null,
    active_project_id: activeProjectId,
    active_selection_revision: activeSelectionRevision,
    revision_eligibility:
      revisionEligibility ??
      ({
        eligibility_version: "project_work_revision_eligibility.v0.1",
        workspace_id: input.workspace_id,
        project_id: input.project_id,
        active_project_id: activeProjectId,
        active_selection_revision: activeSelectionRevision,
        current_packet_id: null,
        current_packet_fingerprint: null,
        current_lineage_kind: null,
        revision_count: 0,
        status: "unavailable",
        reason: "source_unavailable",
        eligible: false,
        projection_only: true,
        semantic_authority_granted: false,
        execution_authority_granted: false,
      } as const),
    projection_only: true as const,
    semantic_authority_granted: false as const,
    execution_authority_granted: false as const,
  };
}

function unavailableV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  reason: "project_unavailable" | "root_unavailable" | "source_unavailable",
): ProjectWorkInitializationV01 {
  let activeProjectId: string | null = null;
  let activeSelectionRevision: ProjectSelectionRevision | null = null;
  try {
    const active = readActiveProjectSelectionV01(db, input.workspace_id);
    activeProjectId = active?.project_id ?? null;
    activeSelectionRevision = active?.selection_revision ?? null;
  } catch {
    // The unavailable state remains conservative when lifecycle state is unreadable.
  }
  return {
    ...baseV01(
      input,
      activeProjectId,
      activeSelectionRevision,
      readProjectWorkRevisionEligibilityV01(db, input),
    ),
    state: "unavailable",
    reason,
    current_work: null,
    current_packet: null,
    mutation_eligible: false,
  };
}

function resultV01(
  status: "inserted" | "exact_replay",
  packet: TaskContextPacketV01,
  definition: ProjectWorkDefinitionV01,
): Omit<DefineInitialProjectWorkResultV01, "session_admission"> {
  return {
    status,
    packet,
    definition,
    run_created: false,
    provider_called: false,
    project_files_written: false,
    proposal_created: false,
    review_decision_created: false,
    transition_created: false,
    semantic_state_changed: false,
    execution_started: false,
    semantic_authority_granted: false,
    execution_authority_granted: false,
  };
}

function refuse(code: string, status = 409): never {
  throw new ProjectWorkInitializationErrorV01(code, status);
}

export function isProjectWorkInitializationErrorV01(
  error: unknown,
): error is
  | ProjectWorkInitializationErrorV01
  | InitialProjectWorkContextErrorV01
  | VNextOperatorPilotContinuityErrorV01 {
  return (
    error instanceof ProjectWorkInitializationErrorV01 ||
    error instanceof InitialProjectWorkContextErrorV01 ||
    error instanceof VNextOperatorPilotContinuityErrorV01
  );
}
