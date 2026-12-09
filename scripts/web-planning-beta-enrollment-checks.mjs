import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { betaEnrollment, betaQuotaRefusal, enrollBetaAuthor } from '../apps/web_planning/src/beta-enrollment.ts';
import { hash, headBinding, makeRevision } from '../apps/web_planning/src/contract.ts';
import { writeExchange } from '../apps/web_planning/src/exchange-write.ts';
import { applyNewsWatch, readNewsWatchDesk } from '../apps/web_planning/src/news-watch.ts';
import { createGrant, listGrants, revokeGrant } from '../apps/web_planning/src/participation.ts';
import { readDirectory } from '../apps/web_planning/src/project-directory.ts';
import { createProject, listProjects } from '../apps/web_planning/src/projects.ts';
import { append, eraseWork, readWork } from '../apps/web_planning/src/store.ts';
import { authorizeFixtureSecondProject } from './web-planning-beta-second-project-fixture.mjs';

async function saveWork({access,saved}, id = randomUUID(), chain = []) {
  const payload = { definition: saved.definition, sources: [] };
  const revision = makeRevision(access,id,headBinding(chain.at(-1)),randomUUID(),payload,new Date().toISOString());
  await append(access,chain,revision);
  return revision;
}

async function checkProjectBudgets(primary, secondary, legacy) {
  const works = [];
  // Both projects already have their initial work. Compete for the sixteenth
  // counted work from different projects in the same requester seat.
  for (let i=0; i<13; i++) works.push(await saveWork(i % 2 ? secondary : primary));
  const race = await Promise.allSettled([saveWork(primary),saveWork(secondary)]);
  assert.equal(race.filter(r => r.status==='fulfilled').length, 1);
  assert.equal(betaQuotaRefusal(race.find(r => r.status==='rejected').reason), 'beta_work_limit');
  const first = works[0];
  await saveWork(primary,first.work_id,[first]);
  assert.equal((await readWork(primary.access,first.work_id)).length,2);
  assert.deepEqual(await readWork(secondary.access,first.work_id),[]);
  const erased = works[1];
  await eraseWork(secondary.access,erased.work_id,headBinding(erased));
  for (const project of [primary,secondary]) {
    await assert.rejects(saveWork(project), error => betaQuotaRefusal(error)==='beta_work_limit');
    const { workspace_id, project_id } = project.access;
    const preview = await readNewsWatchDesk(project.access);
    await assert.rejects(applyNewsWatch(project.access, { workspace_id, project_id, desk_id:preview.desk_id,
      request_key:randomUUID(), rules:'Verify the primary source.' }), error => betaQuotaRefusal(error)==='beta_work_limit');
    assert.deepEqual(await readNewsWatchDesk(project.access), preview);
  }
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
  async function fillTo({access,saved:initial}, count) {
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
  const grant=await fillTo(primary,32);
  const secondGrant=await fillTo(secondary,31);
  const issue = ({access,saved},input) => createGrant(access,saved.work_id,{...input,grant_id:randomUUID()});
  const issued=await Promise.allSettled([issue(primary,grant),issue(secondary,secondGrant)]);
  assert.equal(issued.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(betaQuotaRefusal(issued.find(r=>r.status==='rejected').reason),'beta_grant_limit');
  assert.equal((await createGrant(primary.access,primary.saved.work_id,grant)).id,grant.grant_id);
  assert.equal((await createGrant(secondary.access,secondary.saved.work_id,secondGrant)).id,secondGrant.grant_id);
  assert.deepEqual((await listGrants(primary.access,secondary.saved.work_id)).grants,[]);
  assert.deepEqual((await listGrants(secondary.access,primary.saved.work_id)).grants,[]);
  assert((await revokeGrant(primary.access,primary.saved.work_id,{workspace_id:grant.workspace_id,project_id:grant.project_id,grant_id:grant.grant_id})).revoked_at);
  for (const [project,input] of [[primary,grant],[secondary,secondGrant]]) {
    await assert.rejects(issue(project,input),error=>betaQuotaRefusal(error)==='beta_grant_limit');
  }
  const legacyGrant=await fillTo(legacy,64);
  assert((await issue(legacy,legacyGrant)).id);
}

async function checkSecondProjectSlot(beta, first, originalInput, failAtCommit, otherSeat) {
  const primary = first.project;
  const inputs = ['Second private project','Concurrent second project'].map(name => ({
    ...originalInput, name, purpose:'Track the sources for ' + name, request_key:randomUUID(),
  }));
  assert.equal((await listProjects(beta)).can_create_project,false);
  await authorizeFixtureSecondProject(beta.DB,primary.workspace_id,beta.principalHash,primary.project_id);
  await assert.rejects(createProject({...beta,DB:failAtCommit},inputs[0]));
  const afterRollback = await listProjects(beta);
  assert.deepEqual(afterRollback.projects,[primary]);
  assert.equal(afterRollback.can_create_project,true);
  assert.equal((await listProjects(otherSeat)).can_create_project,false);
  await assert.rejects(createProject(otherSeat,inputs[0]),{code:'beta_project_limit'});

  // Two tabs retry each of two competing submissions. Only one distinct key
  // gets the authorized slot, and its exact retry returns the same first work.
  const submissions = [...inputs,...inputs];
  const outcomes = await Promise.allSettled(submissions.map(input => createProject(beta,input)));
  const accepted = outcomes.filter(result => result.status==='fulfilled').map(result => result.value);
  assert.equal(accepted.length,2);
  assert.deepEqual(accepted.map(result=>result.replayed).sort(),[false,true]);
  assert.deepEqual(accepted[0].project,accepted[1].project);
  assert.deepEqual(accepted[0].saved,accepted[1].saved);
  for (const refusal of outcomes.filter(result=>result.status==='rejected')) {
    assert.equal(refusal.reason.code,'beta_project_limit');
  }
  const second = accepted[0], acceptedInput = submissions[outcomes.findIndex(result=>result.status==='fulfilled')];
  assert.notEqual(second.project.project_id,primary.project_id);
  assert.notEqual(second.project.author_ref,primary.author_ref);
  assert.notEqual(second.saved.work_id,first.saved.work_id);
  assert.equal(second.saved.definition.goal,acceptedInput.purpose);
  const list = await listProjects(beta);
  assert.deepEqual(list.projects.map(project=>project.project_id).sort(),[primary.project_id,second.project.project_id].sort());
  assert.equal(list.can_create_project,false);
  assert.deepEqual(await createProject(beta,originalInput),{...first,replayed:true});
  assert.deepEqual(await createProject(beta,acceptedInput),{...second,replayed:true});
  await assert.rejects(createProject(beta,{...acceptedInput,purpose:'Changed after save'}),{code:'altered_replay'});
  await assert.rejects(createProject(beta,{...acceptedInput,request_key:randomUUID()}),{code:'beta_project_limit'});
  assert.deepEqual(await readWork({...beta,...primary},first.saved.work_id),[first.saved]);
  assert.deepEqual(await readWork({...beta,...second.project},first.saved.work_id),[]);
  assert.deepEqual(await readWork({...beta,...primary},second.saved.work_id),[]);
  return second;
}

export async function checkBetaAuthorLimits(db, environment, firstProjectInput) {
  const workspace = randomUUID();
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
    const beforeFirst = await listProjects(beta);
    assert.deepEqual(beforeFirst.projects, []);
    assert.equal(beforeFirst.can_create_project,true);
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

    // Enroll a second independent control account in this same workspace and
    // then pause enrollment. Both already-enrolled accounts retain access.
    await join(other,{...env,BETA_AUTHOR_LIMIT:'2'});
    const pausedBeta = {...beta,env:{...env,BETA_ENROLLMENT:'paused'}};
    const otherSeat = {...pausedBeta,principalHash:other};
    const race = await Promise.allSettled([randomUUID(), randomUUID()].map(request_key =>
      createProject(otherSeat, { ...publicInput, request_key })));
    assert.equal(race.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(race.find(r => r.status === 'rejected')?.reason?.code, 'beta_project_limit');
    const ungranted = race.find(result=>result.status==='fulfilled').value;
    assert.equal(await rowCount('web_planning_beta_author',workspace),2);
    const second = await checkSecondProjectSlot(pausedBeta,created[0],publicInput,failAtCommit,otherSeat);
    assert.deepEqual(await join(winner,pausedBeta.env),{status:'enrolled',projectId:chosen.project_id,secondProjectId:second.project.project_id});
    assert.deepEqual(await join(hash('unenrolled@example.test'),pausedBeta.env),paused);
    assert.equal(await rowCount('web_planning_beta_author',workspace),2,'assigning a second project consumes no additional seat');
    assert.equal(await rowCount('web_planning_workspace',workspace),4,'one private project, the authorized pair and the control account project');
    assert.equal(await rowCount('web_planning_revision',workspace),4,'each successful creation saved exactly one initial work');
    const publicEnv = {...env,DB:db,PUBLIC_PROJECT_DIRECTORY_MODE:'owner-listed-v1'};
    assert.deepEqual((await readDirectory(publicEnv,new URLSearchParams())).projects,[]);

    const full = {access:{...otherSeat,...ungranted.project},saved:ungranted.saved};
    for (let i=0;i<15;i++) await saveWork(full);
    await authorizeFixtureSecondProject(db,workspace,other,ungranted.project.project_id);
    await assert.rejects(createProject(otherSeat,{...publicInput,request_key:randomUUID()}),
      error=>betaQuotaRefusal(error)==='beta_work_limit' || error.code==='beta_work_limit');
    assert.equal(await rowCount('web_planning_workspace',workspace),4);
    assert.equal(await rowCount('web_planning_revision',workspace),19);
    const slot = await db.prepare('SELECT project_id FROM web_planning_beta_second_project WHERE workspace_id=? AND principal_hash=?').bind(workspace,other).first();
    assert.deepEqual(slot,{project_id:null});
    assert.deepEqual((await listProjects(otherSeat)).projects,[ungranted.project]);

    const projectEnv={...env,APP_ORIGIN:'https://beta.example.test',PUBLIC_RECIPIENT_ORIGIN:'https://beta.example.test',PARTICIPATION_MODE:'verified-recipient-v1'};
    const scoped = (seat,result) => ({access:{...seat,...result.project,env:projectEnv,projectEntry:false,ownerHash:winner},saved:result.saved});
    await checkProjectBudgets(scoped(beta,created[0]),scoped(beta,second),scoped(access,legacy));
  } finally {
    await db.batch(['web_planning_beta_second_project', 'web_planning_beta_author', 'web_planning_participation', 'web_planning_file', 'web_planning_erased', 'web_planning_revision', 'web_planning_workspace'].map(table =>
      db.prepare('DELETE FROM ' + table + ' WHERE workspace_id=?').bind(workspace)));
  }
}
