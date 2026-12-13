import { isHistoricalProjectSelectionRevision } from "../project-selection";
import { readProjectWorkPacketHistoryV01, PROJECT_WORK_HISTORY_READ_BUDGET_V01, ProjectWorkPacketHistoryReadErrorV01 } from "./project-work-packet-history";
import { handoffEntries } from "../work-handoff";
import type Database from "better-sqlite3";
import { PROSPECTIVE_PREPARATION_PACKET } from "../prospective-agenda";
import { RETRY_INSPECTION_OUTLOOK_V02, retryInspectionOutlookVersion, retryInspectionProjectionItemsV01, type RetryInspectionOutlookVersion } from "../retry-inspection-outlook";
import { compareNewProjectWorkV01 } from "./new-project-work-preparation";
import { assertReviewedOutcomeSourcesRetained, normalizeNativeSelectedWorkSources, readSelectedWorkSources, compareSelectedWorkSources } from "@/lib/intake/selected-work-source-comparison";

import {
  type VNextCoreRecordEnvelopeV01,
} from "@/lib/vnext/persistence/durable-semantic-store";
import {
  canonicalizeProtocolValueV01,
  createProtocolSha256V01,
  parseStrictIsoTimestampV01,
} from "@/lib/vnext/protocol-primitives";
import {
  INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01,
  inspectInitialProjectWorkPacketLineageV01,
  normalizeInitialProjectWorkDefinitionV01,
} from "@/lib/vnext/runtime/initial-project-work-context";
import { readOperatorPacketProjectionV01 } from "./operator-pilot-project-continuity";
import { readVNextLocalOperatorSessionHistoryV01, type VNextLocalOperatorPilotConfigV01 } from "@/lib/vnext/runtime/local-operator-session";
import { isNonBlockingPreExecutionRecordV01 } from "./pre-execution-project-work-history";
import { inspectProjectManagedRunHistoryV01 } from "@/lib/vnext/runtime/project-managed-run-history";
import { VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01 } from "@/lib/vnext/runtime/persisted-semantic-context-compiler";
import {
  buildTaskContextPacketV01,
  validateTaskContextPacketV01,
} from "@/lib/vnext/task-context-packet";
import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import type { ProjectWorkDefinitionV01 } from "@/types/vnext/project-work-initialization";
import {
  PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01,
  PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01,
  type PreExecutionProjectWorkLineageKindV01,
  type RevisePreExecutionProjectWorkRequestV01,
} from "@/types/vnext/project-work-revision";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";
import { SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01 } from "@/types/vnext/operational-context-selection";

export const PRE_EXECUTION_PROJECT_WORK_REVISION_REQUEST_NAMESPACE_V01 =
  "augnes.vnext.pre-execution-work-revision-request.v0.1" as const;

const REVISION_DEFINITION_ID =
  /^work-definition-(?:revision|preparation):(\d+):([a-f0-9]{24})$/u;
const REVISION_REQUEST_ID = /^work-(?:revision|preparation)-request:(null|\d+|selection:[a-f0-9]{32}):([a-f0-9]{24})$/u;
const REVISION_PACKET_CONTEXT_BUDGET_V01 = Object.freeze({
  max_selected_entries: 4,
  max_projection_items: 1,
  max_characters: 76_000,
  max_estimated_tokens: 19_000,
});

export class PreExecutionProjectWorkRevisionErrorV01 extends Error {
  constructor(readonly code: string, readonly status = 422) {
    super(code);
    this.name = "PreExecutionProjectWorkRevisionErrorV01";
  }
}

export interface PreExecutionProjectWorkRevisionMaterialV01 {
  revision_definition_ref: ExternalRefV01;
  revision_request_ref: ExternalRefV01;
  operator_action_ref: ExternalRefV01;
  immediate_prior_packet_ref: ExternalRefV01;
  origin_first_work_definition_ref: ExternalRefV01;
  request_fingerprint: string;
  idempotency_key: string;
}

export interface PreExecutionProjectWorkRevisionLineageV01 {
  lineage_kind: "pre_execution_user_revision" | "pre_execution_new_task";
  packet: TaskContextPacketV01;
  prior_packet: TaskContextPacketV01;
  revision_number: number;
  projection_current: boolean;
  revision_definition_ref: ExternalRefV01;
  revision_request_ref: ExternalRefV01;
  operator_action_ref: ExternalRefV01;
  immediate_prior_packet_ref: ExternalRefV01;
  origin_first_work_definition_ref: ExternalRefV01;
}

export interface PreExecutionProjectWorkChainInspectionV01 {
  genesis_packet: TaskContextPacketV01;
  tip_packet: TaskContextPacketV01;
  tip_lineage_kind: PreExecutionProjectWorkLineageKindV01;
  tip_revision: PreExecutionProjectWorkRevisionLineageV01 | null;
  revision_count: number;
  projection_current: boolean;
  origin_first_work_definition_ref: ExternalRefV01;
  packet_ids: string[];
  /** Already validated, chronological snapshots for bounded read projections. */
  packets: TaskContextPacketV01[];
}

export function createPreExecutionProjectWorkRevisionMaterialV01(input: {
  request: RevisePreExecutionProjectWorkRequestV01;
  operator_id: string;
  session_id: string;
  revision_number: number;
  definition: ProjectWorkDefinitionV01;
  prior_packet: TaskContextPacketV01;
  origin_first_work_definition_ref: ExternalRefV01;
  observed_at: string;
}): PreExecutionProjectWorkRevisionMaterialV01 {
  const definition = normalizeInitialProjectWorkDefinitionV01(input.definition);
  const selectedSources = normalizeNativeSelectedWorkSources(input.request,
    input.request.selected_source_context ?? readSelectedWorkSources(input.prior_packet));
  // Saved result reuse belongs to receipt-backed ordinary succession only.
  assertReviewedOutcomeSourcesRetained(selectedSources, []);
  const newTask = input.request.action === "prepare_new_project_work";
  const compiler = newTask ? PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01 : PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01;
  const sourceIdentity = {
    ...(selectedSources.length > 0 ? { selected_source_context: selectedSources } : {}),
    ...(newTask ? { preparation: input.request.preparation } : {}),
  };
  const definitionFingerprint = createProtocolSha256V01(
    canonicalizeProtocolValueV01({
      compiler,
      workspace_id: input.request.workspace_id,
      project_id: input.request.project_id,
      prior_packet_id: input.prior_packet.packet_id,
      prior_packet_fingerprint: input.prior_packet.integrity.fingerprint,
      definition,
      ...sourceIdentity,
    }),
  );
  const logicalDigest = definitionFingerprint.slice("sha256:".length);
  const revisionDefinitionRef: ExternalRefV01 = {
    ref_version: "external_ref.v0.1",
    ref_type: newTask ? "new_work_definition" : "work_definition_revision",
    external_id: `work-definition-${newTask ? "preparation" : "revision"}:${input.revision_number}:${logicalDigest.slice(0, 24)}`,
    trust_class: "user_declaration",
    observed_at: input.observed_at,
    source_ref: definitionFingerprint,
    compatibility_namespace: compiler,
  };
  const requestFingerprint = createProtocolSha256V01(
    canonicalizeProtocolValueV01({
      action: input.request.action,
      workspace_id: input.request.workspace_id,
      project_id: input.request.project_id,
      expected_active_project_id: input.request.expected_active_project_id,
      ...(input.request.expected_project_work_binding ? { expected_project_work_binding: input.request.expected_project_work_binding }
        : { expected_active_selection_revision: input.request.expected_active_selection_revision }),
      expected_current_packet_id: input.request.expected_current_packet_id,
      expected_current_packet_fingerprint:
        input.request.expected_current_packet_fingerprint,
      expected_current_lineage_kind:
        input.request.expected_current_lineage_kind,
      definition,
      ...sourceIdentity,
    }),
  );
  const revisionRequestRef: ExternalRefV01 = {
    ref_version: "external_ref.v0.1",
    ref_type: newTask ? "new_work_preparation_request" : "work_revision_request",
    external_id: `work-${newTask ? "preparation" : "revision"}-request:${input.request.expected_active_selection_revision}:${logicalDigest.slice(0, 24)}`,
    trust_class: "user_declaration",
    observed_at: input.observed_at,
    source_ref: requestFingerprint,
    compatibility_namespace:
      PRE_EXECUTION_PROJECT_WORK_REVISION_REQUEST_NAMESPACE_V01,
  };
  const priorPacketRef: ExternalRefV01 = {
    ref_version: "external_ref.v0.1",
    ref_type: "task_context_packet",
    external_id: input.prior_packet.packet_id,
    trust_class: "direct_local_observation",
    observed_at: input.prior_packet.generated_at,
    source_ref: input.prior_packet.integrity.fingerprint,
    compatibility_namespace: compiler,
  };
  const authenticationFingerprint = createProtocolSha256V01(
    canonicalizeProtocolValueV01({
      action: input.request.action,
      workspace_id: input.request.workspace_id,
      project_id: input.request.project_id,
      operator_id: input.operator_id,
      session_id: input.session_id,
      revision_definition_ref: revisionDefinitionRef,
      revision_request_fingerprint: requestFingerprint,
      immediate_prior_packet_ref: priorPacketRef,
      observed_at: input.observed_at,
    }),
  );
  const operatorActionRef: ExternalRefV01 = {
    ref_version: "external_ref.v0.1",
    ref_type: "local_operator_session_action",
    external_id: input.session_id,
    trust_class: "direct_local_observation",
    observed_at: input.observed_at,
    source_ref: authenticationFingerprint,
    compatibility_namespace: "augnes.vnext.local-operator-session.v0.1",
  };
  return {
    revision_definition_ref: revisionDefinitionRef,
    revision_request_ref: revisionRequestRef,
    operator_action_ref: operatorActionRef,
    immediate_prior_packet_ref: priorPacketRef,
    origin_first_work_definition_ref:
      structuredClone(input.origin_first_work_definition_ref),
    request_fingerprint: requestFingerprint,
    idempotency_key: createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        purpose: compiler,
        workspace_id: input.request.workspace_id,
        project_id: input.request.project_id,
        prior_packet_id: input.prior_packet.packet_id,
        prior_packet_fingerprint: input.prior_packet.integrity.fingerprint,
        definition,
        ...sourceIdentity,
      }),
    ),
  };
}

export function buildPreExecutionProjectWorkRevisionPacketV01(input: {
  request: RevisePreExecutionProjectWorkRequestV01;
  operator_id: string;
  session_id: string;
  revision_number: number;
  definition: ProjectWorkDefinitionV01;
  prior_packet: TaskContextPacketV01;
  origin_first_work_definition_ref: ExternalRefV01;
  generated_at: string;
  outlook_version?: RetryInspectionOutlookVersion | null;
}): {
  packet: TaskContextPacketV01;
  lineage: PreExecutionProjectWorkRevisionMaterialV01;
} {
  const definition = normalizeInitialProjectWorkDefinitionV01(input.definition);
  const selectedSources = normalizeNativeSelectedWorkSources(input.request,
    input.request.selected_source_context ?? readSelectedWorkSources(input.prior_packet));
  const lineage = createPreExecutionProjectWorkRevisionMaterialV01({
    ...input,
    definition,
    observed_at: input.generated_at,
  });
  const newTask = input.request.action === "prepare_new_project_work";
  const preparation = newTask ? compareNewProjectWorkV01(input.prior_packet, input.request,
    input.request.preparation!.expected_root_binding, input.request.preparation!.omitted_sources).preparation : null;
  const rootRef: ExternalRefV01 | null = preparation ? {
    ref_version: "external_ref.v0.1", ref_type: "new_work_root_binding", external_id: input.request.project_id,
    trust_class: "direct_local_observation", observed_at: input.generated_at,
    source_ref: preparation.expected_root_binding, compatibility_namespace: PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01,
  } : null;
  const previewRef: ExternalRefV01 | null = preparation ? {
    ...rootRef!, ref_type: "new_work_reviewed_preview", source_ref: preparation.preview_binding,
  } : null;
  const projectBindingRef: ExternalRefV01 | null = input.request.expected_project_work_binding ? {
    ref_version: "external_ref.v0.1", ref_type: "project_work_binding", external_id: input.request.project_id,
    trust_class: "direct_local_observation", observed_at: input.generated_at, source_ref: input.request.expected_project_work_binding,
    compatibility_namespace: "augnes.project-work-binding.v0.1",
  } : null;
  const currentness = {
    status: "fresh" as const,
    as_of: input.generated_at,
    basis: newTask ? "Bound to an explicit authenticated different-task preparation; the prior work is not completed." : "Bound to the exact authenticated pre-execution work revision.",
    source_ref: lineage.revision_definition_ref,
  };
  const outlookVersion = input.outlook_version === undefined ? RETRY_INSPECTION_OUTLOOK_V02 : input.outlook_version;
  const outlookItems = retryInspectionProjectionItemsV01(selectedSources, input.generated_at, outlookVersion);
  let packet: TaskContextPacketV01;
  try {
    packet = buildTaskContextPacketV01({
      workspace_id: input.request.workspace_id,
      project_id: input.request.project_id,
      work_ref: lineage.revision_definition_ref,
      generated_at: input.generated_at,
      expires_at: null,
      task: definition,
      current_projection: {
        projection_kind: "current_working_perspective",
        projection_only: true,
        canonical_state: false,
        perspective_ref: null,
        bounded_summary: definition.goal,
        as_of: input.generated_at,
        items: [
          ...outlookItems,
          {
            item_kind: "active_goal",
            summary: definition.goal,
            source_refs: [lineage.revision_definition_ref.source_ref!],
            external_refs: [lineage.revision_definition_ref],
            currentness,
          },
        ],
        source_refs: [lineage.revision_definition_ref.source_ref!],
        external_refs: [lineage.revision_definition_ref],
        currentness,
        warnings: [
          newTask ? "This is a different unexecuted task; its predecessor remains an uncompleted historical preparation." : "This working projection comes from the user's latest pre-execution revision and is not canonical project state.",
        ],
      },
      selected_context: [
        ...handoffEntries(input.prior_packet),
        ...selectedSources,
        {
          entry_id: `work-revision-definition:${lineage.revision_definition_ref.external_id}`,
          entry_kind: "source_ref",
          source_ref: lineage.revision_definition_ref.source_ref!,
          external_ref: lineage.revision_definition_ref,
          why_included: "Carries the exact revised work definition supplied by the user.",
          currentness,
          trust_class: "user_declaration",
          compatibility_source_ref: lineage.revision_request_ref,
          bounded_summary: definition.goal,
        },
        {
          entry_id: `work-revision-request:${lineage.revision_request_ref.external_id}`,
          entry_kind: "source_ref",
          source_ref: lineage.revision_request_ref.source_ref!,
          external_ref: lineage.revision_request_ref,
          why_included: "Binds the revised declaration to the exact compare-and-set request.",
          currentness: { ...currentness, source_ref: lineage.revision_request_ref },
          trust_class: "user_declaration",
          compatibility_source_ref: lineage.revision_definition_ref,
          bounded_summary: null,
        },
        {
          entry_id: `work-revision-prior:${input.prior_packet.packet_id}`,
          entry_kind: "source_ref",
          source_ref: input.prior_packet.integrity.fingerprint,
          external_ref: lineage.immediate_prior_packet_ref,
          why_included: "Preserves the exact immutable packet immediately preceding this revision.",
          currentness: { ...currentness, source_ref: lineage.immediate_prior_packet_ref },
          trust_class: "direct_local_observation",
          compatibility_source_ref: lineage.revision_request_ref,
          bounded_summary: null,
        },
        {
          entry_id: `work-revision-operator:${lineage.operator_action_ref.external_id}`,
          entry_kind: "action_ref",
          source_ref: lineage.operator_action_ref.source_ref!,
          external_ref: lineage.operator_action_ref,
          why_included: "Binds the revision to the admitted local operator action without granting execution authority.",
          currentness: { ...currentness, source_ref: lineage.operator_action_ref },
          trust_class: "direct_local_observation",
          compatibility_source_ref: lineage.revision_request_ref,
          bounded_summary: null,
        },
      ],
      excluded_context: preparation ? compareSelectedWorkSources(input.prior_packet, selectedSources).unselected_previous.map(entry => ({
        entry_id: entry.entry_id, source_ref: entry.source_ref, external_ref: entry.external_ref,
        currentness: entry.currentness,
        why_excluded: preparation.omitted_sources.find(row => row.source_binding === entry.source_ref)!.reason,
      })) : [],
      tensions: [],
      risks: [],
      gaps:
        definition.non_goals.length === 0
          ? [
              {
                code: "missing_non_goals",
                summary: "No out-of-scope items were declared.",
                severity: "low",
                missing_fields: ["task.non_goals"],
                source_refs: [lineage.revision_definition_ref.source_ref!],
                external_refs: [lineage.revision_definition_ref],
              },
            ]
          : [],
      constraints: {
        required_checks: newTask ? input.prior_packet.constraints.required_checks : [],
        forbidden_actions: newTask ? input.prior_packet.constraints.forbidden_actions : [],
        data_classification: "private",
        context_budget: selectedSources.length > 0 || handoffEntries(input.prior_packet).length > 0
          ? { ...REVISION_PACKET_CONTEXT_BUDGET_V01, max_selected_entries: handoffEntries(input.prior_packet).length ? 13 : 12, max_projection_items: 1 + outlookItems.length }
          : REVISION_PACKET_CONTEXT_BUDGET_V01,
      },
      capability_grant: null,
      return_contract: {
        return_kind: "bounded_result",
        required_fields: ["status", "summary"],
        expected_artifacts: [],
        required_checks: [],
        return_ref: null,
        compatibility_only: false,
      },
      source_status: {
        status: "complete",
        currentness,
        source_refs: [
          lineage.revision_definition_ref.source_ref!,
          lineage.revision_request_ref.source_ref!,
          lineage.operator_action_ref.source_ref!,
          input.prior_packet.integrity.fingerprint,
          lineage.origin_first_work_definition_ref.source_ref!,
        ],
        external_refs: [
          lineage.revision_definition_ref,
          lineage.revision_request_ref,
          lineage.operator_action_ref,
          lineage.immediate_prior_packet_ref,
          lineage.origin_first_work_definition_ref,
          ...(rootRef && previewRef ? [rootRef, previewRef] : []),
          ...(projectBindingRef ? [projectBindingRef] : []),
        ],
        warnings: [],
      },
      compatibility: {
        source_contracts: [
          PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01,
          ...(outlookItems.length ? [outlookVersion!] : []),
          ...(newTask ? [PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01] : []),
        ],
        legacy_scope_ref: null,
        source_refs: [
          lineage.revision_definition_ref,
          lineage.revision_request_ref,
          lineage.operator_action_ref,
          lineage.immediate_prior_packet_ref,
          lineage.origin_first_work_definition_ref,
          ...(rootRef && previewRef ? [rootRef, previewRef] : []),
          ...(projectBindingRef ? [projectBindingRef] : []),
        ],
        unmapped_fields: [],
        warnings: [
          newTask ? "Explicit different-task preparation supersedes currentness only; it creates no predecessor result, completion, cancellation or semantic Transition." : "This append-only packet revises unstarted user-defined work and is not a semantic Transition.",
        ],
      },
      authority_notes: [
        newTask ? "Preparing a different task preserves prior unresolved matters and transfers no execution grant or approval." : "Saving this revision changes bounded working context but does not start execution.",
        "This revision is not accepted semantic state, a proposal, approval, ReviewDecision, or Transition.",
      ],
    }, { required_selected_entry_ids: handoffEntries(input.prior_packet).map(e => e.entry_id) });
  } catch (error) {
    if (error instanceof RangeError) refuse("work_revision_packet_budget_exceeded");
    throw error;
  }
  return { packet, lineage };
}

export function preExecutionProjectWorkRevisionIdempotencyKeyV01(
  packet: TaskContextPacketV01,
): string | null {
  if (!isStandaloneRevisionPacketV01(packet)) return null;
  const prior = exactRef(packet, "task_context_packet");
  const selectedSources = readSelectedWorkSources(packet);
  return createProtocolSha256V01(
    canonicalizeProtocolValueV01({
      purpose: isNewTask(packet) ? PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01 : PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01,
      workspace_id: packet.workspace_id,
      project_id: packet.project_id,
      prior_packet_id: prior.external_id,
      prior_packet_fingerprint: prior.source_ref,
      definition: normalizeInitialProjectWorkDefinitionV01(packet.task),
      ...(selectedSources.length > 0
        ? { selected_source_context: selectedSources } : {}),
      ...(isNewTask(packet) ? { preparation: preparationFromPacket(packet) } : {}),
    }),
  );
}

export function inspectPreExecutionProjectWorkRevisionChainV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
): PreExecutionProjectWorkChainInspectionV01 {
  // The synchronous inspection owns a SQLite read snapshot (a savepoint when
  // called by a writer). Nothing is retained across calls or across an insert.
  return db.transaction(() => inspectRevisionChainInsideReadV01(db, input).chain)();
}

/** Complete, validated revision projections, produced together in one read.
 * No read session or caller-supplied validation result escapes this boundary. */
export function inspectPreExecutionProjectWorkRevisionLineagesV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
): PreExecutionProjectWorkRevisionLineageV01[] {
  return db.transaction(() => revisionLineages(inspectRevisionChainInsideReadV01(db, input)))();
}

/** Only display and recovery inspect a historical family this way. Prove the
 * entire semantic result in this snapshot before separating it from the
 * original inputs. It cannot be a genesis or a standalone revision. */
export function inspectHistoricalProjectWorkRevisionLineagesV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
): PreExecutionProjectWorkRevisionLineageV01[] {
  return db.transaction(() => {
    const projection = readOperatorPacketProjectionV01(db, config);
    return revisionLineages(inspectRevisionChainInsideReadV01(db, config, projection));
  })();
}

function revisionLineages({ chain, revisions }: ReturnType<typeof inspectRevisionChainInsideReadV01>) {
  return revisions.map((revision) => ({
    ...revision,
    projection_current: chain.projection_current &&
      revision.packet.packet_id === chain.tip_packet.packet_id &&
      revision.packet.integrity.fingerprint === chain.tip_packet.integrity.fingerprint,
  }));
}

function inspectRevisionChainInsideReadV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  projection?: ReturnType<typeof readOperatorPacketProjectionV01>,
): { chain: PreExecutionProjectWorkChainInspectionV01; revisions: PreExecutionProjectWorkRevisionLineageV01[] } {
  const records = projection?.records ?? loadPacketRecords(db, input);
  const initialRecords = records.filter(
    (record) =>
      hasContract(record.packet, INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01) &&
      !hasContract(
        record.packet,
        VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
      ),
  );
  if (initialRecords.length !== 1) refuse("work_revision_genesis_count_invalid", 409);
  const genesis = initialRecords[0]!.packet;
  const genesisLineage = inspectInitialProjectWorkPacketLineageV01(db, {
    ...input,
    packet: genesis,
  });
  const revisionRecords = records.filter((record) =>
    isStandaloneRevisionPacketV01(record.packet),
  );
  const recordsById = new Map(
    records.map((record) => [record.packet.packet_id, record] as const),
  );
  const revisions = revisionRecords.map((record) =>
    inspectRevisionPacketV01(
      db,
      input,
      record,
      genesisLineage.definition_ref,
      recordsById,
    ),
  );
  const byPrior = new Map<string, PreExecutionProjectWorkRevisionLineageV01[]>();
  for (const revision of revisions) {
    const key = packetKey(
      revision.prior_packet.packet_id,
      revision.prior_packet.integrity.fingerprint,
    );
    const values = byPrior.get(key) ?? [];
    values.push(revision);
    byPrior.set(key, values);
  }
  if ([...byPrior.values()].some((values) => values.length !== 1)) {
    refuse("work_revision_branch_invalid", 409);
  }
  const ordered: PreExecutionProjectWorkRevisionLineageV01[] = [];
  const visited = new Set<string>();
  let current = genesis;
  while (true) {
    const successors = byPrior.get(
      packetKey(current.packet_id, current.integrity.fingerprint),
    );
    if (!successors) break;
    const successor = successors[0]!;
    if (visited.has(successor.packet.packet_id)) {
      refuse("work_revision_cycle_invalid", 409);
    }
    visited.add(successor.packet.packet_id);
    const expectedRevision = ordered.length + 1;
    if (
      successor.revision_number !== expectedRevision ||
      parseStrictIsoTimestampV01(successor.packet.generated_at)! <=
        parseStrictIsoTimestampV01(current.generated_at)!
    ) {
      refuse("work_revision_order_invalid", 409);
    }
    ordered.push(successor);
    current = successor.packet;
  }
  if (ordered.length !== revisions.length) {
    refuse("work_revision_chain_incomplete", 409);
  }
  validatePreExecutionHistoryAtEachRevisionV01(db, input, genesis, ordered);
  const semanticSuccessor = Boolean(projection?.transition) || records.some((record) =>
    !hasContract(record.packet, PROSPECTIVE_PREPARATION_PACKET) &&
    hasContract(
      record.packet,
      VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
    ),
  );
  const semanticState = countRows(db, "vnext_semantic_state_entries", input);
  const semanticHeads = countRows(db, "vnext_semantic_target_heads", input);
  const projectionCurrent =
    !semanticSuccessor && semanticState === 0 && semanticHeads === 0;
  const tipRevision = ordered.at(-1) ?? null;
  const chain: PreExecutionProjectWorkChainInspectionV01 = {
    genesis_packet: genesis,
    tip_packet: tipRevision?.packet ?? genesis,
    tip_lineage_kind: tipRevision
      ? tipRevision.lineage_kind
      : "initial_user_defined",
    tip_revision: tipRevision
      ? { ...tipRevision, projection_current: projectionCurrent }
      : null,
    revision_count: ordered.length,
    projection_current: projectionCurrent,
    origin_first_work_definition_ref: genesisLineage.definition_ref,
    packet_ids: [genesis.packet_id, ...ordered.map((entry) => entry.packet.packet_id)],
    packets: [genesis, ...ordered.map((entry) => entry.packet)],
  };
  return { chain, revisions: ordered };
}

export function inspectPreExecutionProjectWorkRevisionPacketV01(
  db: Database.Database,
  input: {
    workspace_id: string;
    project_id: string;
    packet: TaskContextPacketV01;
  },
): PreExecutionProjectWorkRevisionLineageV01 {
  return db.transaction(() => {
    const lineage = inspectPreExecutionProjectWorkRevisionLineagesV01(db, input).find(r =>
      r.packet.packet_id === input.packet.packet_id && r.packet.integrity.fingerprint === input.packet.integrity.fingerprint);
    if (!lineage) refuse("work_revision_packet_missing", 409);
    return lineage;
  })();
}

function inspectRevisionPacketV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  record: PacketRecordV01,
  originDefinitionRef: ExternalRefV01,
  recordsById: ReadonlyMap<string, PacketRecordV01>,
): PreExecutionProjectWorkRevisionLineageV01 {
  const packet = record.packet;
  const newTask = isNewTask(packet);
  const compiler = newTask ? PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01 : PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01;
  const definitionRef = exactRef(packet, newTask ? "new_work_definition" : "work_definition_revision");
  const requestRef = exactRef(packet, newTask ? "new_work_preparation_request" : "work_revision_request");
  const operatorActionRef = exactRef(packet, "local_operator_session_action");
  const priorRef = exactRef(packet, "task_context_packet");
  const originRef = exactRef(packet, "first_work_definition");
  const definitionMatch = REVISION_DEFINITION_ID.exec(definitionRef.external_id);
  const requestMatch = REVISION_REQUEST_ID.exec(requestRef.external_id);
  const revisionNumber = definitionMatch ? Number(definitionMatch[1]) : NaN;
  const activeRevision = requestMatch?.[1] === "null" ? null : requestMatch?.[1]?.startsWith("selection:") ? requestMatch[1] : Number(requestMatch?.[1]);
  if (
    !Number.isSafeInteger(revisionNumber) ||
    revisionNumber < 1 ||
    !(isHistoricalProjectSelectionRevision(activeRevision) || activeRevision === null) ||
    definitionMatch?.[2] !== requestMatch?.[2] ||
    definitionRef.trust_class !== "user_declaration" ||
    definitionRef.compatibility_namespace !== compiler ||
    requestRef.trust_class !== "user_declaration" ||
    requestRef.compatibility_namespace !==
      PRE_EXECUTION_PROJECT_WORK_REVISION_REQUEST_NAMESPACE_V01 ||
    operatorActionRef.trust_class !== "direct_local_observation" ||
    operatorActionRef.compatibility_namespace !==
      "augnes.vnext.local-operator-session.v0.1" ||
    priorRef.trust_class !== "direct_local_observation" ||
    priorRef.compatibility_namespace !== compiler ||
    canonicalizeProtocolValueV01(originRef) !==
      canonicalizeProtocolValueV01(originDefinitionRef) ||
    definitionRef.observed_at !== packet.generated_at ||
    requestRef.observed_at !== packet.generated_at ||
    operatorActionRef.observed_at !== packet.generated_at
  ) {
    refuse("work_revision_provenance_invalid", 409);
  }
  const priorRecord = readValidatedPacketRecordByIdentity(
    recordsById,
    priorRef.external_id,
    priorRef.source_ref!,
  );
  const priorKind = packetLineageKind(priorRecord.packet);
  if (!priorKind) refuse("work_revision_prior_packet_invalid", 409);
  const session = readVNextLocalOperatorSessionHistoryV01(db, {
    session_id: operatorActionRef.external_id,
  });
  if (
    !session ||
    session.workspace_id !== input.workspace_id ||
    session.project_id !== input.project_id ||
    !session.bootstrap_consumed_at
  ) {
    refuse("work_revision_operator_provenance_invalid", 409);
  }
  validateOperatorTimeV01(session, packet.generated_at);
  const bindingRefs = packet.compatibility.source_refs.filter(ref => ref.ref_type === "project_work_binding");
  if (bindingRefs.length > 1 || (bindingRefs[0] && (bindingRefs[0].external_id !== input.project_id ||
    bindingRefs[0].compatibility_namespace !== "augnes.project-work-binding.v0.1" ||
    bindingRefs[0].trust_class !== "direct_local_observation" || bindingRefs[0].observed_at !== packet.generated_at ||
    !/^sha256:[a-f0-9]{64}$/u.test(bindingRefs[0].source_ref ?? "")))) refuse("work_revision_project_binding_invalid", 409);
  if (activeRevision === null && bindingRefs.length !== 1) refuse("work_revision_project_binding_invalid", 409);
  const request: RevisePreExecutionProjectWorkRequestV01 = {
    action: newTask ? "prepare_new_project_work" : "revise_pre_execution_project_work",
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    expected_active_project_id: input.project_id,
    expected_active_selection_revision: activeRevision,
    ...(bindingRefs[0] ? { expected_project_work_binding: bindingRefs[0].source_ref! } : {}),
    expected_current_packet_id: priorRecord.packet.packet_id,
    expected_current_packet_fingerprint:
      priorRecord.packet.integrity.fingerprint,
    expected_current_lineage_kind: priorKind,
    ...normalizeInitialProjectWorkDefinitionV01(packet.task),
    ...(readSelectedWorkSources(packet).length > 0 || readSelectedWorkSources(priorRecord.packet).length > 0
      ? {
          selected_source_context: readSelectedWorkSources(packet),
          expected_source_comparison: compareSelectedWorkSources(priorRecord.packet, readSelectedWorkSources(packet)).fingerprint,
        } : {}),
  };
  if (newTask) {
    request.selected_source_context = readSelectedWorkSources(packet);
    request.expected_source_comparison = compareSelectedWorkSources(priorRecord.packet, request.selected_source_context).fingerprint;
    request.preparation = preparationFromPacket(packet);
    const comparison = compareNewProjectWorkV01(priorRecord.packet, request,
      request.preparation.expected_root_binding, request.preparation.omitted_sources);
    if (canonicalizeProtocolValueV01(comparison.preparation) !== canonicalizeProtocolValueV01(request.preparation)) refuse("new_work_preview_binding_invalid", 409);
  }
  const expected = buildPreExecutionProjectWorkRevisionPacketV01({
    request,
    operator_id: session.operator_id,
    session_id: session.session_id,
    revision_number: revisionNumber,
    definition: packet.task,
    prior_packet: priorRecord.packet,
    origin_first_work_definition_ref: originDefinitionRef,
    generated_at: packet.generated_at,
    outlook_version: retryInspectionOutlookVersion(packet),
  });
  if (
    canonicalizeProtocolValueV01(expected.packet) !==
      canonicalizeProtocolValueV01(packet) ||
    record.idempotency_key !== expected.lineage.idempotency_key
  ) {
    refuse("work_revision_packet_binding_invalid", 409);
  }
  return {
    lineage_kind: newTask ? "pre_execution_new_task" : "pre_execution_user_revision",
    packet,
    prior_packet: priorRecord.packet,
    revision_number: revisionNumber,
    projection_current: false,
    revision_definition_ref: definitionRef,
    revision_request_ref: requestRef,
    operator_action_ref: operatorActionRef,
    immediate_prior_packet_ref: priorRef,
    origin_first_work_definition_ref: originRef,
  };
}

function validatePreExecutionHistoryAtEachRevisionV01(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
  genesis: TaskContextPacketV01,
  revisions: PreExecutionProjectWorkRevisionLineageV01[],
): void {
  const latest = revisions.at(-1);
  if (!latest) return;
  const allowed = new Set([genesis.packet_id]);
  const rows = db.prepare(`SELECT record_kind, record_id, created_at FROM vnext_core_records
    WHERE workspace_id = ? AND project_id = ? AND created_at <= ? ORDER BY created_at, record_kind, record_id`)
    .iterate(input.workspace_id, input.project_id, latest.packet.generated_at) as Iterable<{ record_kind: string; record_id: string; created_at: string }>;
  const iterator = rows[Symbol.iterator]();
  let next = iterator.next(), inspected = 0;
  try {
    // Allowed packet membership is monotone. Validate each row at its first
    // revision cutoff; later cutoffs cannot invalidate an earlier membership.
    for (const revision of revisions) {
      allowed.add(revision.packet.packet_id);
      while (!next.done && next.value.created_at <= revision.packet.generated_at) {
        if (++inspected > PROJECT_WORK_HISTORY_READ_BUDGET_V01.records) refuse("work_revision_history_read_budget_exceeded", 409);
        if (!isNonBlockingPreExecutionRecordV01(db, input, next.value, allowed)) refuse("work_revision_history_predates_revision", 409);
        next = iterator.next();
      }
    }
  } finally { iterator.return?.(); }
  // Absence through the last cutoff proves absence at every earlier cutoff.
  const runHistory = inspectProjectManagedRunHistoryV01(db, { ...input, created_at_lte: latest.packet.generated_at });
  if (runHistory.status !== "none") refuse("work_revision_run_history_predates_revision", 409);
}

interface PacketRecordV01 extends VNextCoreRecordEnvelopeV01 {
  packet: TaskContextPacketV01;
}

function loadPacketRecords(
  db: Database.Database,
  input: { workspace_id: string; project_id: string },
): PacketRecordV01[] {
  try { return readProjectWorkPacketHistoryV01(db, input); }
  catch (error) {
    if (error instanceof ProjectWorkPacketHistoryReadErrorV01)
      return refuse(error.reason === "read_budget_exceeded" ? "work_revision_history_read_budget_exceeded" : `work_revision_${error.reason}`, 409);
    if (error instanceof Error && error.message === "vnext_core_record_payload_corrupt") return refuse("work_revision_packet_invalid", 409);
    if (typeof (error as { code?: unknown })?.code === "string" && (error as { code: string }).code.startsWith("SQLITE_"))
      return refuse("work_revision_source_unavailable", 409);
    // Core envelope/fingerprint failures retain their hard integrity refusal.
    throw error;
  }
}

function readValidatedPacketRecordByIdentity(
  recordsById: ReadonlyMap<string, PacketRecordV01>,
  packetId: string,
  fingerprint: string | null,
): PacketRecordV01 {
  const record = recordsById.get(packetId);
  if (!record || record.fingerprint !== fingerprint) {
    refuse("work_revision_prior_packet_missing", 409);
  }
  return record;
}

function exactRef(packet: TaskContextPacketV01, refType: string): ExternalRefV01 {
  const refs = packet.compatibility.source_refs.filter(
    (ref) => ref.ref_type === refType,
  );
  if (refs.length !== 1) refuse("work_revision_lineage_ref_invalid", 409);
  return refs[0]!;
}

function validateOperatorTimeV01(
  session: NonNullable<ReturnType<typeof readVNextLocalOperatorSessionHistoryV01>>,
  generatedAt: string,
): void {
  const action = parseStrictIsoTimestampV01(generatedAt);
  const issued = parseStrictIsoTimestampV01(session.issued_at);
  const consumed = parseStrictIsoTimestampV01(session.bootstrap_consumed_at!);
  const expires = parseStrictIsoTimestampV01(session.expires_at);
  const revoked = session.revoked_at
    ? parseStrictIsoTimestampV01(session.revoked_at)
    : null;
  if (
    action === null ||
    issued === null ||
    consumed === null ||
    expires === null ||
    action < issued ||
    action < consumed ||
    action > expires ||
    (revoked !== null && revoked < action)
  ) {
    refuse("work_revision_operator_time_invalid", 409);
  }
}

function packetLineageKind(
  packet: TaskContextPacketV01,
): PreExecutionProjectWorkLineageKindV01 | null {
  if (isStandaloneRevisionPacketV01(packet)) {
    return isNewTask(packet) ? "pre_execution_new_task" : "pre_execution_user_revision";
  }
  return hasContract(packet, INITIAL_PROJECT_WORK_CONTEXT_COMPILER_VERSION_V01) &&
    !hasContract(packet, VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01) &&
    !hasContract(packet, SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01)
    ? "initial_user_defined"
    : null;
}

function isStandaloneRevisionPacketV01(packet: TaskContextPacketV01): boolean {
  return (
    (isNewTask(packet) || hasContract(
      packet,
      PRE_EXECUTION_PROJECT_WORK_REVISION_COMPILER_VERSION_V01,
    )) &&
    !hasContract(
      packet,
      VNEXT_PERSISTED_SEMANTIC_CONTEXT_COMPILER_VERSION_V01,
    ) &&
    !hasContract(
      packet,
      SOURCE_LINKED_OPERATIONAL_CONTINUATION_VERSION_V01,
    )
  );
}

function hasContract(packet: TaskContextPacketV01, contract: string): boolean {
  return packet.compatibility?.source_contracts?.includes(contract) === true;
}

function countRows(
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

function packetKey(packetId: string, fingerprint: string): string {
  return `${packetId}\u0000${fingerprint}`;
}

function refuse(code: string, status = 422): never {
  throw new PreExecutionProjectWorkRevisionErrorV01(code, status);
}

function isNewTask(packet: TaskContextPacketV01): boolean {
  return hasContract(packet, PRE_EXECUTION_NEW_WORK_COMPILER_VERSION_V01);
}

function preparationFromPacket(packet: TaskContextPacketV01) {
  return {
    expected_root_binding: exactRef(packet, "new_work_root_binding").source_ref!,
    preview_binding: exactRef(packet, "new_work_reviewed_preview").source_ref!,
    omitted_sources: packet.excluded_context.map(entry => ({ source_binding: entry.source_ref!, reason: entry.why_excluded }))
      .sort((a, b) => a.source_binding.localeCompare(b.source_binding)),
  };
}
