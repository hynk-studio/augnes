import assert from 'node:assert/strict';

export async function authorizeFixtureSecondProject(db, workspace, principalHash, primaryProjectId) {
  const inserted = await db.prepare(`INSERT INTO web_planning_beta_second_project
    (workspace_id,principal_hash,primary_project_id,project_id) VALUES (?,?,?,NULL)`)
    .bind(workspace,principalHash,primaryProjectId).run();
  assert.equal(inserted.meta.changes,1);
}
