// An operator supplies a quiescent D1 binding. No URL, credentials, deployment
// target or command line is inferred. Validate a separate recovery copy first.
import assert from 'node:assert/strict';

const counts=`SELECT
  (SELECT count(*) FROM web_planning_beta_ready) AS ready,
  (SELECT count(*) FROM web_planning_beta_author) AS owners,
  (SELECT count(*) FROM web_planning_beta_usage) AS measured,
  (SELECT count(*) FROM web_planning_beta_portfolio p WHERE NOT EXISTS(
    SELECT 1 FROM web_planning_beta_projects b WHERE b.workspace_id=p.workspace_id AND b.project_id=p.project_id
      AND b.principal_hash=p.principal_hash)) AS unbound,
  (SELECT count(*) FROM web_planning_workspace w WHERE w.creation_key GLOB 'beta:*' AND NOT EXISTS(
    SELECT 1 FROM web_planning_beta_projects b WHERE b.workspace_id=w.workspace_id AND b.project_id=w.project_id
      AND b.principal_hash=w.owner_login_hash)) AS missing_projects,
  (SELECT count(*) FROM web_planning_beta_projects p JOIN web_planning_workspace w USING(workspace_id,project_id)
    WHERE NOT EXISTS (SELECT 1 FROM web_planning_revision r WHERE r.workspace_id=p.workspace_id AND r.project_id=p.project_id
      AND r.work_id=p.initial_work_id AND r.revision=1 AND w.creation_key='beta:'||r.request_key)
    AND NOT EXISTS (SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=p.workspace_id AND e.project_id=p.project_id
      AND (p.initial_work_id IS NULL OR p.initial_work_id=e.work_id))) AS unknown_origins,
  (SELECT count(*) FROM web_planning_beta_history_source h LEFT JOIN web_planning_beta_work w USING(workspace_id,project_id,work_id)
    WHERE w.work_id IS NULL OR w.head_revision=0) AS missing_works,
  (SELECT count(*) FROM web_planning_erased e JOIN web_planning_beta_portfolio p USING(workspace_id,project_id)
    LEFT JOIN web_planning_beta_work w USING(workspace_id,project_id,work_id)
    WHERE w.head_revision IS NOT 0) AS missing_tombstones,
  (SELECT count(*) FROM web_planning_beta_work w WHERE CASE WHEN w.head_revision=0
    THEN NOT EXISTS (SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=w.workspace_id AND e.project_id=w.project_id AND e.work_id=w.work_id)
    ELSE NOT EXISTS (SELECT 1 FROM web_planning_revision r WHERE r.workspace_id=w.workspace_id AND r.project_id=w.project_id AND r.work_id=w.work_id) END)
    AS missing_history,
  (SELECT count(*) FROM web_planning_participation g JOIN web_planning_beta_portfolio p USING(workspace_id,project_id)
    LEFT JOIN web_planning_beta_issuance i USING(workspace_id,project_id,grant_id) WHERE i.grant_id IS NULL) AS missing_issuance,
  (SELECT count(*) FROM web_planning_beta_issuance i WHERE NOT EXISTS (
    SELECT 1 FROM web_planning_participation g WHERE g.workspace_id=i.workspace_id AND g.project_id=i.project_id AND g.grant_id=i.grant_id)) AS missing_grants,
  (SELECT count(*) FROM web_planning_beta_work w JOIN web_planning_beta_history_source h USING(workspace_id,project_id,work_id)
    WHERE w.head_revision<>h.head_revision OR w.recorded_at IS NOT h.recorded_at OR w.revision_bytes<>h.revision_bytes
      OR w.file_bytes<>h.file_bytes) AS work_totals,
  (SELECT count(*) FROM web_planning_beta_issuance i JOIN web_planning_participation g USING(workspace_id,project_id,grant_id)
    WHERE i.disclosure_bytes<>length(CAST(g.disclosure AS BLOB))) AS disclosures,
  (SELECT count(*) FROM web_planning_beta_inventory WHERE inventory_bytes<>stored_bytes) AS project_totals`;

export async function auditBetaUsage(db) {
  return db.prepare(counts).first();
}

// Rebuild derived values only. Never fabricate authority, archival decisions,
// original-work identity, historical timestamps or lost bodies from counters.
export async function rebuildBetaUsage(db) {
  const before=await auditBetaUsage(db);
  const {ready,owners,measured,work_totals,disclosures,project_totals,...lineage}=before;
  assert.equal(ready,1,'Restore the complete schema first.');
  assert(Object.values(lineage).every(n=>n===0),'Restore the missing source records or lifecycle history first.');
  if(work_totals||disclosures||project_totals) {
    await db.batch([
      db.prepare(`UPDATE web_planning_beta_work AS w SET head_revision=h.head_revision,recorded_at=h.recorded_at,
        revision_bytes=h.revision_bytes,file_bytes=h.file_bytes FROM web_planning_beta_history_source h
        WHERE w.workspace_id=h.workspace_id AND w.project_id=h.project_id AND w.work_id=h.work_id
          AND (w.head_revision<>h.head_revision OR w.recorded_at IS NOT h.recorded_at
            OR w.revision_bytes<>h.revision_bytes OR w.file_bytes<>h.file_bytes)`),
      db.prepare(`UPDATE web_planning_beta_issuance AS i SET disclosure_bytes=length(CAST(g.disclosure AS BLOB))
        FROM web_planning_participation g WHERE i.workspace_id=g.workspace_id AND i.project_id=g.project_id
        AND i.grant_id=g.grant_id AND i.disclosure_bytes<>length(CAST(g.disclosure AS BLOB))`),
      db.prepare(`UPDATE web_planning_beta_portfolio AS p SET stored_bytes=i.inventory_bytes
        FROM web_planning_beta_inventory i WHERE i.workspace_id=p.workspace_id AND i.project_id=p.project_id AND i.inventory_bytes<>i.stored_bytes`),
    ]);
  }
  const after=await auditBetaUsage(db);
  assert.deepEqual(after,{...before,work_totals:0,disclosures:0,project_totals:0,measured:owners},'Keep writers paused until reconciliation is complete.');
  return {before,after};
}
