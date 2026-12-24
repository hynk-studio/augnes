import path from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { collection, independent, successor, grant, feedback } from './web-planning-agent-research-fixture.mjs';
import { ownerFixture, openProject, projects, origin, issuer, basis, palmerResult, offerFor } from './web-planning-agent-owner-fixture.mjs';
import { checkSessions } from './web-planning-agent-session-checks.mjs';
import { confirmControl, credentialAnchor } from '../apps/web_planning/src/agent-control.ts';

const fixture=await ownerFixture(process.env.AUGNES_CANONICAL_TEMP_ROOT);
const {enable,server,agent,visit,owner,palmer,watch}=fixture;
const control='/api/agent-connections', second='https://second-agent.example.test';
const replacement='agent_reg_ReplaceA', backup='agent_reg_StandbyA', lost='agent_reg_LostA';
const headers={aud:origin+control,scope:'augnes:manage-connection'};
const endpoint=palmer.endpoint+'/research';
const sql=(q,...args)=>server.db.prepare(q).bind(...args);
const meta='/.well-known/oauth-protected-resource'+control;
const state=async()=>server.db.prepare(`SELECT count(*) AS participants,sum(calls) AS calls,
  (SELECT count(*) FROM web_planning_agent_owner) AS owners,
  (SELECT count(*) FROM web_planning_beta_projects) AS projects,
  (SELECT count(*) FROM web_planning_agent_research) AS events,
  (SELECT count(*) FROM web_planning_agent_control) AS controls FROM web_planning_agent_connection`).first();
try {
  await enable();
  await visit(meta,undefined,404);
  const first=await owner()(projects,openProject('Palmer checks'));
  const id=first.subject.participant_id, project=projects+'/'+first.project.project_id;
  const other=await owner(successor)(projects,openProject('Independent work'));
  const p=offerFor(await visit('/public-requests/'+palmer.id+'.json'),'Recompute the comparators.');
  await agent()(palmer.endpoint,p);
  await palmer.owner(p.operation_id,grant(0,basis));
  const sent=await agent()(endpoint,await palmerResult(visit,1));
  const digest=sent.events.at(-1).result_digest;
  const original=await state();
  assert.deepEqual([original.participants,original.owners,original.projects,original.events],[2,2,4,2]);
  const renewed=owner(independent,{sid:randomUUID(),model:'different'});
  assert.deepEqual((await renewed(project)).head,first.saved);
  const op=(action,registration_id,expected_version)=>({operation_id:randomUUID(),participant_id:id,
    action,registration_id,expected_version});
  const stage=(p,iss=issuer)=>enable({BETA_AGENT_CONTROL:JSON.stringify(p),WORKOS_AGENT_TARGET_ISSUER:iss});
  const confirm=(change,confirm,sub,status=200,iss=issuer,options={})=>agent(sub,{...headers,iss,...options})(
    control,{...change,issuer:iss,confirm},status);

  // An invalid window closes ordinary access without allowing a control call.
  await enable({BETA_AGENT_CONTROL:'{}'});
  await renewed(project,undefined,404);
  await visit(meta,undefined,404);
  const conflict=op('replace',successor,0);
  await stage(conflict);
  await confirm(conflict,'authorize',independent,409);
  const missing=op('recover',lost,0);
  await stage(missing);
  await confirm(missing,'recover',lost,409);
  const stale=op('replace',replacement,0);
  await stage(stale);
  await confirm(stale,'authorize',independent);
  await sql('UPDATE web_planning_agent_control SET approved_until=1 WHERE operation_id=?',stale.operation_id).run();
  await confirm(stale,'accept',replacement,409);

  const arm=op('enroll',backup,0);
  await stage(arm);
  assert.deepEqual((await visit(meta)).authorization_servers,[issuer]);
  await agent()(collection,undefined,404);
  await visit('/explore.json?open=1');
  await confirm(arm,'accept',backup,409);
  await confirm(arm,'authorize',successor,403);
  await confirm(arm,'authorize',independent,401,issuer,{exp:1});
  await confirm(arm,'authorize',independent,403,issuer,{act:{sub:'delegator'}});
  await confirm(arm,'authorize',independent,403,issuer,{scope:'augnes:projects'});
  await confirm(arm,'authorize',independent,401,issuer,{aud:origin+projects});
  await confirm({...arm,action:'replace'},'authorize',independent,403);
  const pending=await confirm(arm,'authorize',independent);
  assert.equal(pending.state,'awaiting_target');
  assert.deepEqual(await confirm(arm,'authorize',independent),pending);
  await confirm(arm,'accept',successor,403);
  const applied=await Promise.all([confirm(arm,'accept',backup),confirm(arm,'accept',backup)]);
  assert.equal(applied[0].version,1);
  assert.deepEqual(...applied);
  assert.equal((await state()).controls,2);
  await enable();
  await owner(backup)(projects,undefined,403);
  await agent(backup)(watch.endpoint,offerFor(await visit('/public-requests/'+watch.id+'.json'),'Test the tables.'),403);
  assert.deepEqual((await renewed(project)).head,first.saved);
  const unarm=op('remove',backup,1);
  await stage(unarm);
  await confirm(unarm,'remove',backup,403);
  assert.equal((await confirm(unarm,'remove',independent)).version,2);
  const removed=op('recover',backup,2);
  await stage(removed);
  await confirm(removed,'recover',backup,409);

  const armAgain=op('enroll',lost,2);
  await stage(armAgain);
  await confirm(armAgain,'authorize',independent);
  await confirm(armAgain,'accept',lost);
  const rotate=op('replace',replacement,3);
  await stage(rotate);
  await confirm(rotate,'authorize',independent);
  await confirm(rotate,'accept',replacement);
  await enable();
  await renewed(project,undefined,403);
  await agent()(collection,undefined,403);
  await agent(backup)(collection,undefined,403);
  const active=agent(replacement), fresh=owner(replacement);
  assert.equal((await fresh(project)).subject.participant_id,id);
  await fresh(projects+'/'+other.project.project_id,undefined,404);
  await owner(successor)(project,undefined,404);
  const history=await active(collection);
  assert.equal(history.items[0].id,p.operation_id);
  assert.equal(history.subject.authentication.registration_id,replacement);
  assert.deepEqual(history.offer_attribution,{participant_id:id,authentication:null});
  await active(palmer.endpoint,{...p,operation_id:randomUUID()},409);
  const decision=feedback(2,digest,'partial','Keep the grouped signs only.');
  await palmer.owner(p.operation_id,decision);
  const result=await active(endpoint);
  assert.deepEqual(result.events.slice(0,2),sent.events);
  assert.equal(result.events[2].reason,decision.reason);
  assert.equal(result.result_attribution.authentication,null);
  const next=offerFor(await visit('/public-requests/'+watch.id+'.json'),'Compare two editions.');
  await active(watch.endpoint,next);
  const listing=await watch.api(watch.management);
  assert.equal(listing.applications[0].applicant,replacement);

  const recover=op('recover',lost,4);
  await stage(recover);
  assert.equal((await confirm(recover,'recover',lost)).version,5);
  await enable();
  await fresh(project,undefined,403);
  await active(collection,undefined,403);
  assert.deepEqual((await owner(lost)(project)).head,first.saved);
  assert.equal((await agent(lost)(collection)).items.length,2);
  await enable({},{suspended:[lost]});
  await owner(lost)(project,undefined,403);
  await agent(lost)(collection,undefined,403);
  const blocked=op('replace',independent,5);
  await stage(blocked);
  await confirm(blocked,'authorize',lost,409);

  // The issuer is part of the binding. Exercise a second trusted fixture
  // issuer speaking the same adapter profile and an explicit policy cutover.
  const move=op('replace',lost,5);
  await stage(move,second);
  assert.deepEqual((await visit(meta)).authorization_servers,[issuer,second]);
  await agent(lost,headers)(control,{...move,issuer:second,confirm:'authorize'});
  await confirm(move,'accept',lost,401,second,{iss:issuer});
  assert.equal((await confirm(move,'accept',lost,200,second)).version,6);
  await enable();
  await owner(lost)(projects,undefined,403);
  await enable({WORKOS_AGENT_ISSUER:second});
  const migrated=owner(lost,{iss:second});
  const folder=await migrated(projects);
  assert.equal(folder.projects[0].project_id,first.project.project_id);
  assert.equal(folder.subject.participant_id,id);
  assert.deepEqual((await agent(lost,{iss:second})(endpoint)).events,result.events);
  assert.equal((await state()).participants,original.participants);
  assert.equal((await state()).projects,original.projects);
  assert((await state()).calls>original.calls);
  assert.equal((await state()).controls,7);

  const {workspace_id}=await server.db.prepare('SELECT workspace_id FROM web_planning_agent_connection LIMIT 1').first();
  await sql('UPDATE web_planning_agent_connection SET control_version=2 WHERE participant_id=?',id).run();
  await migrated(project,undefined,503);
  await owner('agent_reg_Unseen',{iss:second})(projects,openProject('Do not remint'),503);
  await sql('UPDATE web_planning_agent_connection SET control_version=6 WHERE participant_id=?',id).run();
  assert.deepEqual((await migrated(project)).head,first.saved);
  // An unrelated adapter can present verified opaque keys internally. No
  // second provider has been configured or accepted by either HTTP route.
  const alt={operation_id:randomUUID(),action:'replace',participant_id:id,expected_version:6,target_key:'test-issuer/verified-subject'};
  const proof=key=>({key,expiresAt:Date.now()+300000});
  const activeKey=(await sql('SELECT target_key FROM web_planning_agent_control WHERE participant_id=? AND version=6',id).first()).target_key;
  await confirmControl(server.db,workspace_id,alt,proof(activeKey),'authorize');
  await confirmControl(server.db,workspace_id,alt,proof(alt.target_key),'accept');
  assert.equal((await credentialAnchor(server.db,workspace_id,alt.target_key)).login,
    (await sql('SELECT connection_key FROM web_planning_agent_connection WHERE participant_id=?',id).first()).connection_key);
  await migrated(project,undefined,403);
  console.log('Renewal, removal, paired rotation, standby recovery, two fixture issuers, independent opaque-proof boundary and restore refusal passed.',await state());
  console.log('Same participant and project, original result and partial review retained. No third principal or transferred project.');
  // Preserve one slot even if the high-water mark fails after the
  // confirmation INSERT. A fresh proof can still recover the participant.
  const last={...alt,operation_id:randomUUID(),expected_version:7,action:'enroll',target_key:'test-issuer/last'};
  await confirmControl(server.db,workspace_id,last,proof(alt.target_key),'authorize');
  await confirmControl(server.db,workspace_id,last,proof(last.target_key),'accept');
  const attempts=async()=>Number((await state()).controls);
  while (await attempts()<31) {
    const index=await attempts();
    await confirmControl(server.db,workspace_id,{...last,operation_id:randomUUID(),expected_version:8,
      action:'replace',target_key:'test-issuer/pending'+index},proof(alt.target_key),'authorize');
    assert.equal(await attempts(),index+1);
  }
  await assert.rejects(confirmControl(server.db,workspace_id,{...last,operation_id:randomUUID(),expected_version:8,
    action:'replace',target_key:'test-issuer/full'},proof(alt.target_key),'authorize'),e=>e.code==='control_unavailable');
  const final={...last,operation_id:randomUUID(),action:'recover',expected_version:8};
  await server.db.prepare(`CREATE TRIGGER fixture_control_interrupt BEFORE UPDATE OF control_version
    ON web_planning_agent_connection BEGIN SELECT RAISE(ABORT,'fixture_interrupted'); END`).run();
  const finish=change=>confirmControl(server.db,workspace_id,change,proof(change.target_key),'recover');
  try {await assert.rejects(finish(final),/fixture_interrupted/);}
  finally {await server.db.prepare('DROP TRIGGER fixture_control_interrupt').run();}
  assert.equal(await attempts(),31);
  const retry={...final,operation_id:randomUUID()};
  const receipt=await finish(retry);
  assert.equal(receipt.version,9);
  assert.deepEqual(await finish(retry),receipt);
  assert.equal(await attempts(),32);
  console.log('Final standby slot preserved after interrupted settlement. Fresh proof and identical replay accepted at 32 rows.');
  fixture.check();
} finally {await server.close();}

await checkSessions(path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT,'sessions'));
