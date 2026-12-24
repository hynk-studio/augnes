// An operator supplies a quiescent D1 binding. No URL, credentials, deployment
// target or command line is inferred. Validate a separate recovery copy first.
import assert from 'node:assert/strict';
import { readWork, readFileBodies } from '../apps/web_planning/src/store.ts';
import { participationDisclosure } from '../apps/web_planning/src/participation.ts';
import { ownerPrincipal } from '../apps/web_planning/src/agent-project-policy.ts';
import { transferReceipt } from '../apps/web_planning/src/agent-succession.ts';
import { inspectAgentCustody } from './web-planning-agent-custody.mjs';
import { currentCredential, keyNamespace } from '../apps/web_planning/src/agent-control.ts';
import { researchHistory } from '../apps/web_planning/src/agent-research.ts';
import { researchAvailability, storedAgentRegistration } from '../apps/web_planning/src/agent-offer-policy.ts';
import { hash } from '../apps/web_planning/src/contract.ts';

const transferTable=async db=>!!await db.prepare(
  "SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_agent_succession'").first();
const counts=transfers=>`SELECT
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
      AND r.work_id=p.initial_work_id AND r.revision=1 AND (w.creation_key='beta:'||r.request_key
      ${transfers?`OR (w.creation_key='beta:received:'||p.project_id AND EXISTS(
        SELECT 1 FROM web_planning_agent_succession s JOIN web_planning_agent_owner a
          ON s.workspace_id=a.workspace_id AND s.to_id=a.participant_id
        WHERE s.workspace_id=p.workspace_id AND s.project_id=p.project_id AND s.state='accepted'
          AND a.principal_hash=p.principal_hash AND s.creation_key='beta:'||r.request_key))`:''}))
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
  return db.prepare(counts(await transferTable(db))).first();
}

async function verifyTransfers(db) {
  const released=new Set();
  if(!await transferTable(db)) return released;
  assert.equal(await db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN
    ('web_planning_agent_transfer_apply','web_planning_agent_transfer_replay')`).first('n'),2,'Missing transfer protections.');
  const {results}=await db.prepare(`SELECT s.*,w.creation_key AS current_key,p.principal_hash,p.lifecycle_version AS current_version
    FROM web_planning_agent_succession s JOIN web_planning_workspace w USING(workspace_id,project_id)
    LEFT JOIN web_planning_beta_projects p USING(workspace_id,project_id)`).all();
  const accepted=new Set();
  for(const row of results) {
    const {workspace_id:w,from_id:from,to_id:to,project_id:project}=row;
    const {terms}=transferReceipt(row);
    for(const [participant,version] of [[from,row.from_version],[to,row.to_version]]) {
      const proof=await db.prepare(`SELECT connection_key,control_version FROM web_planning_agent_connection
        WHERE workspace_id=? AND participant_id=?`).bind(w,participant).first();
      assert(proof && proof.control_version>=version,'Missing transfer identity.');
      await currentCredential(db,w,participant,proof.connection_key);
    }
    if(row.state!=='accepted')continue;
    const key=w+'/'+project;
    assert(!accepted.has(key),'Duplicate project transfer.');
    accepted.add(key);
    assert.equal(row.current_key,'beta:received:'+project);
    assert.equal(row.principal_hash,ownerPrincipal(w,to));
    assert(row.current_version>row.lifecycle_version);
    const {work_id,revision,fingerprint}=terms.expected;
    assert.equal(await db.prepare(`SELECT fingerprint FROM web_planning_revision
      WHERE workspace_id=? AND project_id=? AND work_id=? AND revision=?`)
      .bind(w,project,work_id,revision).first('fingerprint'),fingerprint,'Missing transferred head.');
    released.add(ownerPrincipal(w,from));
  }
  assert.equal(accepted.size,await db.prepare(
    "SELECT count(*) AS n FROM web_planning_workspace WHERE creation_key GLOB 'beta:received:*'").first('n'));
  return released;
}

async function verifyResearch(db) {
  if(!await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_agent_research'").first())return;
  const ready=await researchAvailability(db,{BETA_AGENT_RESEARCH:'public-review-v1'});
  assert.equal(ready?.metered,1,'Restore the research meter before reconciling usage.');
  const total=await db.prepare('SELECT count(*) AS n FROM web_planning_agent_research').first('n');
  let publication='',application='',count=0;
  while(count<total) {
    const {results}=await db.prepare(`SELECT p.workspace_id,p.project_id,p.publication_id,p.material_fingerprint,
      a.application_id,a.applicant_login,a.applicant_hash,c.participant_id
      FROM web_planning_agent_research e JOIN web_planning_request_application a USING(publication_id,application_id)
      JOIN web_planning_public_request p USING(publication_id,workspace_id,project_id)
      JOIN web_planning_beta_projects b USING(workspace_id,project_id)
      JOIN web_planning_agent_connection c ON c.workspace_id=p.workspace_id AND c.connection_key=a.applicant_login
      WHERE (e.publication_id,e.application_id)>(?,?) AND e.version=1 AND b.principal_hash=p.issuer_hash
        AND a.material_fingerprint=p.material_fingerprint AND a.agent_participant_id=c.participant_id
      ORDER BY e.publication_id,e.application_id LIMIT 32`).bind(publication,application).all();
    assert(results.length,'Missing research history or attribution.');
    for(const binding of results) {
      assert(storedAgentRegistration(binding.applicant_login));
      assert.equal(hash(binding.applicant_login),binding.applicant_hash);
      const events=await researchHistory(db,binding);
      assert(events.length);
      count+=events.length;
      publication=binding.publication_id;
      application=binding.application_id;
    }
  }
  assert.equal(count,total,'Incomplete research history.');
}

// Replaying known history validators distinguishes damaged evidence from a
// stale cache. Do this offline, one bounded work at a time. Partial responses
// or missing bytes must never become permission to lower the meter.
async function verifySources(db,unallocatedKeyCheckpoint) {
  assert.deepEqual((await db.prepare('PRAGMA quick_check').all()).results,[{quick_check:'ok'}]);
  assert.deepEqual((await db.prepare('PRAGMA foreign_key_check').all()).results,[]);
  const inventory=await db.prepare(`SELECT
    (SELECT count(*) FROM web_planning_beta_work WHERE head_revision>0) AS works,
    (SELECT count(*) FROM web_planning_beta_issuance) AS shares`).first();
  let cursor=['','',''], works=0, shares=0;
  while(works<inventory.works) {
    const {results}=await db.prepare(`SELECT w.workspace_id,w.project_id,w.work_id,p.author_ref FROM web_planning_beta_work w
      JOIN web_planning_workspace p USING(workspace_id,project_id) WHERE w.head_revision>0
        AND (w.workspace_id,w.project_id,w.work_id)>(?,?,?)
      ORDER BY w.workspace_id,w.project_id,w.work_id LIMIT 50`).bind(...cursor).all();
    assert(results.length,'Incomplete work inventory.');
    for(const entry of results) {
      const {work_id,...scope}=entry, store={...scope,DB:db};
      const chain=await readWork(store,work_id);
      assert(chain.length,'Missing source history.');
      if(chain.some(rev=>rev.files!==undefined))await readFileBodies(store,chain);
      cursor=[entry.workspace_id,entry.project_id,work_id];
      works++;
    }
  }
  let grant='';
  while(shares<inventory.shares) {
    const {results}=await db.prepare(`SELECT g.grant_id,g.work_id,g.disclosure,g.disclosure_fingerprint
      FROM web_planning_beta_issuance i JOIN web_planning_participation g USING(grant_id,workspace_id,project_id)
      WHERE g.grant_id>? ORDER BY g.grant_id LIMIT 25`).bind(grant).all();
    assert(results.length,'Incomplete disclosure inventory.');
    for(const entry of results) {
      participationDisclosure(entry);
      grant=entry.grant_id;
      shares++;
    }
  }
  assert.deepEqual({works,shares},inventory);
  await verifyResearch(db);
  const released=await verifyTransfers(db);
  let matchedPreallocation=0;
  if(await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='web_planning_agent_owner'").first()) {
    const {results}=await db.prepare(`SELECT c.workspace_id,c.participant_id,c.connection_key,o.principal_hash,
        EXISTS(SELECT 1 FROM web_planning_beta_projects b WHERE b.workspace_id=c.workspace_id
          AND b.principal_hash=o.principal_hash) AS bound
      FROM web_planning_agent_connection c LEFT JOIN web_planning_agent_owner o USING(workspace_id,participant_id)`).all();
    for(const row of results) {
      if (row.connection_key.startsWith('augnes-key/')) {
        assert(keyNamespace(row.connection_key),'Invalid designated key binding.');
        const {workspace_id,participant_id}=row;
        const expected_version=await db.prepare(`SELECT control_version FROM web_planning_agent_connection
          WHERE workspace_id=? AND participant_id=?`).bind(workspace_id,participant_id).first('control_version');
        // Reconcile source records only. This does not check a live hold.
        const {checkpoint}=await inspectAgentCustody(db,{workspace_id,participant_id,expected_version},[]);
        if (checkpoint.allocation==='unallocated') {
          assert.deepEqual(checkpoint,unallocatedKeyCheckpoint,
            'Require the protected pre-allocation checkpoint before restoring an unassigned connection.');
          matchedPreallocation++;
        }
      }
      const principal=ownerPrincipal(row.workspace_id,row.participant_id);
      const seat=await db.prepare('SELECT project_id FROM web_planning_beta_author WHERE workspace_id=? AND principal_hash=?')
        .bind(row.workspace_id,principal).first();
      assert.equal(row.principal_hash,seat?principal:null,'Incorrect agent membership');
      assert.equal(!!row.bound || (seat?.project_id===null && released.has(principal)),!!seat,'Missing agent project');
    }
    assert.equal(results.filter(row=>row.principal_hash).length,
      await db.prepare('SELECT count(*) AS n FROM web_planning_agent_owner').first('n'),'Missing agent registration');
  }
  // A missing connection never enters the loop. A supplied checkpoint
  // must be accounted for exactly once before any repair is permitted.
  assert.equal(matchedPreallocation,unallocatedKeyCheckpoint===undefined?0:1,
    'Missing or changed pre-allocation connection.');
}

// Rebuild derived values only. Never fabricate authority, archival decisions,
// original-work identity, historical timestamps or lost bodies from counters.
export async function rebuildBetaUsage(db,{unallocatedKeyCheckpoint}={}) {
  const before=await auditBetaUsage(db);
  const {ready,owners,measured,work_totals,disclosures,project_totals,...lineage}=before;
  assert.equal(ready,1,'Restore the complete schema first.');
  assert(Object.values(lineage).every(n=>n===0),'Restore the missing source records or lifecycle history first.');
  await verifySources(db,unallocatedKeyCheckpoint);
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
