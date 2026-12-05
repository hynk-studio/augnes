import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { betaEnrollment, betaQuotaRefusal, enrollBetaAuthor } from '../apps/web_planning/src/beta-enrollment.ts';
import { hash, headBinding, makeRevision } from '../apps/web_planning/src/contract.ts';
import { writeExchange } from '../apps/web_planning/src/exchange-write.ts';
import { createGrant, revokeGrant } from '../apps/web_planning/src/participation.ts';
import { createProject, listProjects } from '../apps/web_planning/src/projects.ts';
import { append, eraseWork, readWork } from '../apps/web_planning/src/store.ts';

async function checkProjectBudgets(beta, legacy, betaInitial, legacyInitial) {
  const payload = { definition: betaInitial.definition, sources: [] };
  async function saveWork(access, id = randomUUID(), chain = []) {
    const revision = makeRevision(access,id,headBinding(chain.at(-1)),randomUUID(),payload,new Date().toISOString());
    await append(access,chain,revision);
    return revision;
  }
  const works = [];
  for (let i=0; i<14; i++) works.push(await saveWork(beta));
  const race = await Promise.allSettled([saveWork(beta),saveWork(beta)]);
  assert.equal(race.filter(r => r.status==='fulfilled').length, 1);
  assert.equal(betaQuotaRefusal(race.find(r => r.status==='rejected').reason), 'beta_work_limit');
  const first = works[0];
  await saveWork(beta,first.work_id,[first]);
  assert.equal((await readWork(beta,first.work_id)).length,2);
  const erased = works[1];
  await eraseWork(beta,erased.work_id,headBinding(erased));
  await assert.rejects(saveWork(beta), error => betaQuotaRefusal(error)==='beta_work_limit');
  for (let i=0; i<16; i++) await saveWork(legacy);

  async function prepareGrant(access, initial) {
    const scope={workspace_id:access.workspace_id,project_id:access.project_id};
    const text='Confirm the opening time.';
    const request=await writeExchange(access,initial.work_id,{...scope,expected:headBinding(initial),request_key:randomUUID(),
      kind:'request',basis:null,message:'Check this notice.',next_action:'Send the corrected opening time.',
      files:[{ name:'notice.txt',media_type:'text/plain',digest:hash(text),bytes:Buffer.byteLength(text),data:Buffer.from(text).toString('base64') }]},false);
    return {...scope,grant_id:randomUUID(),request:request.item.ref,expected:request.head,recipient:'reviewer@example.test',
      brief:'Check the time.',next_action:'Return the correction.',indices:[0],expires:Date.now()+86400000};
  }
  async function fillTo(access, initial, count) {
    const input=await prepareGrant(access,initial);
    const first=await createGrant(access,initial.work_id,input);
    // Seed distinct, valid prior grants from the real grant's disclosure to
    // bring D1 to the boundary. Exercise the final competing writes via the product.
    await access.DB.batch(Array.from({length:count-1},()=>access.DB.prepare(`INSERT INTO web_planning_participation
      (workspace_id,project_id,grant_id,work_id,recipient_login,recipient_hash,disclosure,disclosure_fingerprint,expires)
      SELECT workspace_id,project_id,?,work_id,recipient_login,recipient_hash,disclosure,disclosure_fingerprint,expires
      FROM web_planning_participation WHERE grant_id=?`).bind(randomUUID(),first.id)));
    return input;
  }
  const grant=await fillTo(beta,betaInitial,63);
  const issue = () => createGrant(beta,betaInitial.work_id,{...grant,grant_id:randomUUID()});
  const issued=await Promise.allSettled([issue(),issue()]);
  assert.equal(issued.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(betaQuotaRefusal(issued.find(r=>r.status==='rejected').reason),'beta_grant_limit');
  assert.equal((await createGrant(beta,betaInitial.work_id,grant)).id,grant.grant_id);
  assert((await revokeGrant(beta,betaInitial.work_id,{workspace_id:beta.workspace_id,project_id:beta.project_id,grant_id:grant.grant_id})).revoked_at);
  await assert.rejects(issue(),error=>betaQuotaRefusal(error)==='beta_grant_limit');
  const legacyGrant=await fillTo(legacy,legacyInitial,64);
  assert((await createGrant(legacy,legacyInitial.work_id,{...legacyGrant,grant_id:randomUUID()})).id);
}

export async function checkBetaAuthorLimits(db, environment, firstProjectInput) {
  const workspace = randomUUID();
  const raceWorkspace = randomUUID();
  const env = { ...environment, WORKSPACE_ID: workspace, PUBLIC_BETA_MODE: 'capped-email-v1',
    BETA_ENROLLMENT: 'open', BETA_AUTHOR_LIMIT: '1' };
  const alice = hash('requester-a@example.test'), bob = hash('requester-b@example.test');
  const enrollment = (principal, config = env) => betaEnrollment(config, db, principal);
  const join = (principal, config = env) => enrollBetaAuthor(config, db, principal);
  const empty = { status: 'available', projectId: null };
  const paused = { status: 'paused', projectId: null };
  const rowCount = async (table, scope) =>
    (await db.prepare('SELECT COUNT(*) AS n FROM ' + table + ' WHERE workspace_id=?').bind(scope).first()).n;
  try {
    assert.deepEqual(await enrollment(alice), empty);
    const configs = [{ BETA_ENROLLMENT: 'paused' }, { BETA_ENROLLMENT: undefined }, { BETA_AUTHOR_LIMIT: undefined },
      { BETA_AUTHOR_LIMIT: '101' }, { BETA_AUTHOR_LIMIT: '0' }, { BETA_AUTHOR_LIMIT: '1seat' }];
    for (const controls of configs) assert.deepEqual(await join(alice, { ...env, ...controls }), paused);
    assert.equal(await rowCount('web_planning_beta_author', workspace), 0);
    await assert.rejects(join(alice, { ...env, PUBLIC_BETA_MODE: undefined }), { code: 'not_found' });

    const principals = [alice, bob];
    const seats = await Promise.all(principals.map(principal => join(principal)));
    assert.deepEqual(seats.map(s => s.status).sort(), ['enrolled', 'full']);
    const winner = principals[seats.findIndex(s => s.status === 'enrolled')];
    const other = principals.find(principal => principal !== winner);
    const memberState = { status:'enrolled',projectId:null };
    assert.deepEqual(await Promise.all([join(winner), join(winner)]), [memberState,memberState]);
    assert.deepEqual(await join(other, { ...env, BETA_ENROLLMENT: 'paused' }), paused);
    assert.equal(await rowCount('web_planning_beta_author', workspace), 1);

    const access = { DB: db, env, workspace_id: workspace, project_id: env.PROJECT_ID,
      author_ref: env.AUTHOR_REF, principalHash: winner, projectEntry: true };
    const beta = { ...access, betaAuthor: true };
    const legacyInput = { ...firstProjectInput, request_key: randomUUID(), name: 'Private project' };
    const publicInput = { ...legacyInput, name: 'New beta project' };
    const legacy = await createProject(access, legacyInput);
    assert.deepEqual((await listProjects(beta)).projects, []);
    assert.equal((await createProject(access, legacyInput)).replayed, true);

    // Fail the transaction after all product statements. The accepted beta
    // seat remains empty, its project and first revision roll back together.
    const failAtCommit = { prepare: sql => db.prepare(sql), batch: statements => db.batch([
      ...statements, db.prepare('INSERT INTO web_planning_schema(version) VALUES (-1)')]) };
    await assert.rejects(createProject({ ...beta, DB: failAtCommit }, publicInput));
    assert.equal(await rowCount('web_planning_workspace', workspace), 1);
    assert.equal(await rowCount('web_planning_revision', workspace), 1);
    assert.deepEqual(await enrollment(winner), { status: 'enrolled', projectId: null });

    // Same requester and UUID once belonged to a different private ingress.
    // An ambiguous public save resolves only to the one beta-created project.
    const created = await Promise.all([createProject(beta, publicInput), createProject(beta, publicInput)]);
    assert.deepEqual(created[0].project, created[1].project);
    assert.deepEqual(created[0].saved, created[1].saved);
    assert.deepEqual(created.map(result => result.replayed).sort(), [false, true]);
    const chosen = created[0].project;
    assert.notEqual(chosen.project_id, legacy.project.project_id);
    assert.deepEqual((await listProjects(beta)).projects, [chosen]);
    await assert.rejects(createProject(beta, { ...publicInput, name: 'Changed' }), { code: 'altered_replay' });
    await assert.rejects(createProject(beta, { ...publicInput, request_key: randomUUID() }), { code: 'beta_project_limit' });
    for (const controls of configs) assert.deepEqual(await join(winner, { ...env, ...controls }), { status: 'enrolled', projectId: chosen.project_id });

    const raceEnv = { ...env, WORKSPACE_ID: raceWorkspace };
    const raceAccess = { ...beta, env: raceEnv, workspace_id: raceWorkspace };
    await join(winner, raceEnv);
    const race = await Promise.allSettled([randomUUID(), randomUUID()].map(request_key =>
      createProject(raceAccess, { ...publicInput, request_key })));
    assert.equal(race.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(race.find(r => r.status === 'rejected')?.reason?.code, 'beta_project_limit');
    assert.equal(await rowCount('web_planning_workspace', raceWorkspace), 1);
    assert.equal(await rowCount('web_planning_revision', raceWorkspace), 1);
    const projectEnv={...env,APP_ORIGIN:'https://beta.example.test',PUBLIC_RECIPIENT_ORIGIN:'https://beta.example.test',PARTICIPATION_MODE:'verified-recipient-v1'};
    await checkProjectBudgets({...beta,...chosen,env:projectEnv,ownerHash:winner}, {...access,...legacy.project,env:projectEnv,ownerHash:winner}, created[0].saved, legacy.saved);
  } finally {
    for (const scope of [workspace, raceWorkspace]) {
      await db.batch(['web_planning_beta_author', 'web_planning_participation', 'web_planning_file', 'web_planning_erased', 'web_planning_revision', 'web_planning_workspace'].map(table =>
        db.prepare('DELETE FROM ' + table + ' WHERE workspace_id=?').bind(scope)));
    }
  }
}
