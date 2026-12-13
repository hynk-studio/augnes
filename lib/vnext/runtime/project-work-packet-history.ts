import type Database from "better-sqlite3";
import {
  assertVNextCoreRecordMatchesProtocolPayloadBindingV01,
  countVNextCoreRecordsV01,
  iterateVNextCoreRecordsV01,
  readVNextCoreRecordV01,
  type VNextCoreRecordEnvelopeV01,
} from "../persistence/durable-semantic-store";
import { validateTaskContextPacketV01 } from "../task-context-packet";
import type { TaskContextPacketV01 } from "@/types/vnext/task-context-packet";

// A read-operation budget, not a revision-number or stored-history invariant.
// The existing initialization reader already owns the 4,096-record ceiling.
// Required evidence that exceeds a read budget is unavailable, never absent.
export const PROJECT_WORK_HISTORY_READ_BUDGET_V01 = { records: 4_096, packet_bytes: 16 * 1024 * 1024 } as const;

export class ProjectWorkPacketHistoryReadErrorV01 extends Error {
  constructor(readonly reason: "read_budget_exceeded" | "packet_invalid" | "packet_envelope_invalid") {
    super(`project_work_history_${reason}`);
  }
}

function createPacketBudgetCheck() {
  let records = 0;
  let bytes = 0;
  return (payload: unknown) => {
    records++;
    bytes += Buffer.byteLength(JSON.stringify(payload));
    if (records > PROJECT_WORK_HISTORY_READ_BUDGET_V01.records || bytes > PROJECT_WORK_HISTORY_READ_BUDGET_V01.packet_bytes)
      throw new ProjectWorkPacketHistoryReadErrorV01("read_budget_exceeded");
  };
}

/** The caller owns the immediate transaction through insertion. An existing
 * identity can only replay or conflict at the Core writer, never add a row.
 * Stream project payloads without repeating the operator's lineage checks. */
export function assertProjectWorkPacketAppendFitsV01(
  db: Database.Database,
  packet: TaskContextPacketV01,
  checkExisting?: (payload: TaskContextPacketV01) => void,
) {
  const scope = { workspace_id: packet.workspace_id, project_id: packet.project_id, record_kind: "task_context_packet" as const };
  if (readVNextCoreRecordV01(db, { ...scope, record_id: packet.packet_id })) return;
  const check = createPacketBudgetCheck();
  check(packet);
  for (const record of iterateVNextCoreRecordsV01(db, { ...scope, order: "oldest_first" })) {
    check(record.payload);
    checkExisting?.(record.payload as TaskContextPacketV01);
  }
}

type PacketScope = { workspace_id: string; project_id: string };
type PacketRecord = VNextCoreRecordEnvelopeV01 & { packet: TaskContextPacketV01 };

/** Caller owns a synchronous read transaction. Reuse the Core owner's indexed
 * 64-row keyset pages; do not interpret a full first page as complete history. */
export function readProjectWorkPacketHistoryV01(db: Database.Database, scope: PacketScope) {
  return readBoundedPackets(db, scope, false).records;
}

/** A lineage projection can resolve one final semantic result by identity.
 * No full-history reader, writer or preparation call gets a partial array. */
export function readProjectWorkPacketProjectionInputsV01(db: Database.Database, scope: PacketScope) {
  if (!db.inTransaction) throw new Error("project_work_packet_snapshot_required");
  return readBoundedPackets(db, scope, true);
}

function readBoundedPackets(db: Database.Database, scope: PacketScope, projection: boolean) {
  const records: PacketRecord[] = [];
  const check = createPacketBudgetCheck();
  const source = { workspace_id: scope.workspace_id, project_id: scope.project_id, record_kind: "task_context_packet" as const };
  let separate: { record_id: string; fingerprint: string } | null = null;
  for (const record of iterateVNextCoreRecordsV01(db, { ...source, order: "oldest_first" })) {
    if (separate) throw new ProjectWorkPacketHistoryReadErrorV01("read_budget_exceeded");
    try { check(record.payload); }
    catch (error) {
      if (!projection || !(error instanceof ProjectWorkPacketHistoryReadErrorV01) ||
          error.reason !== "read_budget_exceeded" || records.length >= PROJECT_WORK_HISTORY_READ_BUDGET_V01.records ||
          !records.length || record.idempotency_key !== null) throw error;
      // The legacy compiler could commit its output after a complete bounded
      // input read. Preserve only the identity here. A separate point lookup
      // must prove its full old-to-new transition before using the projection.
      if (Buffer.byteLength(JSON.stringify(record.payload)) > PROJECT_WORK_HISTORY_READ_BUDGET_V01.packet_bytes) throw error;
      separate = { record_id: record.record_id, fingerprint: record.fingerprint };
    }
    const packet = record.payload as TaskContextPacketV01;
    if (validateTaskContextPacketV01(packet, { evaluated_at: packet?.generated_at ?? "" }).status !== "valid")
      throw new ProjectWorkPacketHistoryReadErrorV01("packet_invalid");
    assertVNextCoreRecordMatchesProtocolPayloadBindingV01(record, {
      workspace_id: packet.workspace_id, project_id: packet.project_id, fingerprint: packet.integrity.fingerprint,
    });
    if (record.record_id !== packet.packet_id || record.created_at !== packet.generated_at)
      throw new ProjectWorkPacketHistoryReadErrorV01("packet_envelope_invalid");
    if (!separate) records.push({ ...record, packet });
  }
  if (projection && countVNextCoreRecordsV01(db, source) !== records.length + (separate ? 1 : 0))
    throw new ProjectWorkPacketHistoryReadErrorV01("packet_envelope_invalid");
  return { records, separate };
}
