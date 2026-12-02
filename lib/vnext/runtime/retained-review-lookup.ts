import type Database from "better-sqlite3";
import { buildSelectedWorkSourceEntry } from "@/lib/intake/selected-work-source-comparison";
import { currentReviewConnection, digest } from "../../../plugins/augnes-operator/mcp/review-connection.mjs";
import { responseNote, scopedReview } from "../request-bound-review";
import type { ProjectWorkInitializationV01 } from "@/types/vnext/project-work-initialization";
import type { RetainedReviewLookup, ReviewLookupPath } from "@/types/vnext/review-lookup";

/** The caller owns authentication and the SQLite snapshot of this current work. */
export function readRetainedReviewLookup(db: Database.Database, work: ProjectWorkInitializationV01,
  binding: string): RetainedReviewLookup | null {
  const entries = work.selected_source_context ?? [];
  const selected = entries.find(entry => entry.source_ref === binding);
  const responseId = /^note_ref:augnes-review:([a-f0-9]{64})$/u.exec(selected?.compatibility_source_ref?.external_id ?? "")?.[1];
  const request = /^Review (sha256:[a-f0-9]{64}); material /u.exec(selected?.bounded_summary ?? "")?.[1];
  if (!selected || !responseId || !request || !work.project_work_binding) return null;

  const scope = { workspace_id: work.workspace_id, project_id: work.project_id };
  const owner = db.prepare(`SELECT connection_ref, connection_binding FROM vnext_review_requests
    WHERE request_ref=? AND response_ref=? AND workspace_id=? AND project_id=? AND project_binding=?`)
    .get(request, `sha256:${responseId}`, scope.workspace_id, scope.project_id, work.project_work_binding) as
    { connection_ref: string; connection_binding: string } | undefined;
  if (!owner) return null;
  let connection;
  try { connection = currentReviewConnection(owner.connection_ref, owner.connection_binding); }
  catch { return null; }
  if (connection.project_key !== digest({ purpose: "codex-current-continuity-public-project-key.v0.1", ...scope })) return null;
  const row = scopedReview(db, connection, scope, request);
  if (buildSelectedWorkSourceEntry(scope, responseNote(row)).source_ref !== binding) return null;

  const response = JSON.parse(row.response_json!) as { source_refs: string[]; lookup_paths?: ReviewLookupPath[] };
  if (!response.lookup_paths?.length) return null;
  return { reviewed_packet_ref: row.packet_ref, source_refs: response.source_refs, lookup_paths: response.lookup_paths };
}
