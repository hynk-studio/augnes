import assert from "node:assert/strict";
import type Database from "better-sqlite3";

import { insertVNextCoreRecordV01 } from "../lib/vnext/persistence/durable-semantic-store";
import { buildTaskContextPacketV01 } from "../lib/vnext/task-context-packet";
import type { TaskContextPacketV01 } from "../types/vnext/task-context-packet";

// Only for isolated historical-reader controls. Reproduce the older writer's
// second child without asking the current compiler to commit an unsafe fork.
export function insertLegacySemanticSiblingFixture(
  db: Database.Database,
  child: TaskContextPacketV01,
) {
  const packet = buildTaskContextPacketV01({
    ...child,
    generated_at: new Date(Date.parse(child.generated_at) + 1_000).toISOString(),
    authority_notes: child.authority_summary.notes,
  });
  assert.notEqual(packet.packet_id, child.packet_id);
  const result = insertVNextCoreRecordV01(db, {
    workspace_id: packet.workspace_id, project_id: packet.project_id,
    record_kind: "task_context_packet", record_id: packet.packet_id,
    fingerprint: packet.integrity.fingerprint, idempotency_key: null,
    payload: packet, created_at: packet.generated_at,
  });
  assert.equal(result.status, "inserted");
  return packet;
}
