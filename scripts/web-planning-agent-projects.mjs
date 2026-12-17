import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { researchFixture, independent, successor } from './web-planning-agent-research-fixture.mjs';
import { calculateFits } from '../apps/web_planning/src/agentic-review-data.mjs';
import { headBinding, validateChain } from '../apps/web_planning/src/contract.ts';

const fixture=await researchFixture(process.env.AUGNES_CANONICAL_TEMP_ROOT);
const {server,configure,agent,palmer}=fixture;
const root='/api/agent-projects', aud='https://recipient.example.test'+root;
const client=(sub=independent,extra={})=>agent(sub,{aud,scope:'augnes:projects',...extra});
const selected=mode=>configure({BETA_AUTHOR_LIMIT:'3',BETA_AGENT_REGISTRATION:independent,
  BETA_AGENT_PROJECTS:JSON.stringify({mode,eligible:[independent],max_owners:1,max_projects:1})});
const query=sql=>server.db.prepare(sql).first();
const counts=()=>query(`SELECT (SELECT count(*) FROM web_planning_beta_author) AS authors,
  (SELECT count(*) FROM web_planning_beta_projects) AS projects,
  (SELECT count(*) FROM web_planning_revision) AS revisions`);
const isolation=()=>query(`SELECT (SELECT count(*) FROM web_planning_participation) AS grants,
  (SELECT count(*) FROM web_planning_file) AS files,
  (SELECT count(*) FROM web_planning_request_application) AS offers`);

try {
  const baseline=await counts(), privateState=await isolation();
  assert.deepEqual([baseline.authors,baseline.projects,privateState.grants,privateState.offers],[1,2,0,0]);
  const {principal_hash}=await query('SELECT principal_hash FROM web_planning_beta_author');
  const emailProjects=async()=>(await server.db.prepare(`SELECT project_id,stored_bytes,archived
    FROM web_planning_beta_inventory WHERE principal_hash=? ORDER BY project_id`).bind(principal_hash).all()).results;
  const original=await emailProjects();
  assert.equal(original.length,2);

  const source='/agentic/penguins.csv';
  const {rows}=await calculateFits(Buffer.from(await fixture.visit(source)));
  assert.deepEqual(rows.slice(0,2).map(r=>r.n),[342,333]);
  assert.deepEqual(rows.map(r=>r.slope),[-191.64,-193.01,113.39,54.31,142.95,164.31,193.82,107.11]);
  const study={purpose:'Check the Palmer body mass comparison.',question:'Does grouping change the slope?',
    evidence:{source,text:'Across 342 measured birds the slope is '+rows[0].slope+' g/mm.'},
    judgment:'The pooled slope is negative.',uncertainty:'Nine measured birds lack recorded sex.',
    success_criterion:'Compare all six species and sex groups.',next_action:'Fit each group separately.'};
  const create=name=>({...study,name,request_key:randomUUID(),confirm:'create-private-project'});
  const input=create('Palmer slope audit'), first=client();
  const profiles=async need=>(await fixture.visit('/assistant-connections.json?authority=independent_project_owner&need='+need)).profiles;
  await first(root,undefined,404);
  assert.deepEqual(await profiles('create_project'),[]);
  await configure({BETA_AGENT_REGISTRATION:independent,BETA_AGENT_PROJECTS:JSON.stringify({
    mode:'open',eligible:'limited',max_owners:1,max_projects:1})});
  await first(root,undefined,404);
  await configure({BETA_AUTHOR_LIMIT:'1',BETA_AGENT_REGISTRATION:independent,
    BETA_AGENT_PROJECTS:JSON.stringify({mode:'open',eligible:[independent],max_owners:1,max_projects:1})});
  assert.equal((await first(root)).can_create_project,false);
  await first(root,input,429);
  await selected('open');
  await client(independent,{act:{sub:'user_demo'}})(root,undefined,403);
  await client(independent,{scope:'augnes:offer'})(root,undefined,403);
  await client(independent,{aud:'https://recipient.example.test/api/agent-applications'})(root,undefined,401);
  await client(successor)(root,input,403);
  const [profile]=await profiles('create_project');
  assert.equal(profile.client_evidence,'unobserved');
  assert.equal(profile.scope_by_operation.save_work,'augnes:projects');
  assert.equal((await fixture.visit(profile.resource_metadata_url)).resource,aud);
  const empty=await first(root);
  await first(root+'?q=a&q=b',undefined,400);
  assert.deepEqual(empty.projects,[]);
  assert.equal(empty.can_create_project,true);
  assert.equal(empty.subject.participant_id,null);
  assert.equal((await query('SELECT count(*) AS n FROM web_planning_agent_connection')).n,0);
  await first(root,{...input,question:''},422);
  await selected('paused');
  await first(root,input,403);
  assert.deepEqual(await counts(),baseline);

  await selected('open');
  const made=await first(root,input), id=made.project.project_id, participant=made.subject.participant_id;
  assert(id && participant);
  assert.equal(made.replayed,false);
  assert.equal(made.saved.project_id,id);
  const replay=await first(root,input);
  assert.equal(replay.replayed,true);
  assert.deepEqual(replay.saved,made.saved);
  await first(root,{...input,name:'Changed name'},409);
  await first(root,create('Another study'),409);

  const resident=client(independent,{sid:randomUUID(),host:'fresh'});
  const found=await resident(root+'?q=Palmer');
  assert.equal(found.subject.participant_id,participant);
  assert.equal(found.can_create_project,false);
  assert(found.usage);
  assert.deepEqual(found.projects.map(p=>[p.name,p.project_id,p.continuation_work_id,p.archived]),
    [[input.name,id,made.saved.work_id,false]]);
  assert.deepEqual((await resident(root+'?q=drought')).projects,[]);
  const project=root+'/'+id, work=project+'/works/'+made.saved.work_id;
  await resident(root+'/'+palmer.scope.project_id,undefined,404);
  const {head,resume}=await resident(project);
  assert(resume);
  assert.deepEqual(head,made.saved);
  assert(JSON.stringify(head).includes(study.evidence.text));
  const update={...study,request_key:randomUUID(),expected:headBinding(head),
    evidence:{source,text:'Six slopes in g/mm for 333 birds with recorded sex: '+rows.slice(2).map(r=>r.slope).join(', ')},
    judgment:'All six slopes are positive despite the negative pooled slope.',next_action:'Check missing labels.'};
  const result=await resident(work,update);
  assert.equal(result.replayed,false);
  const repeated=await resident(work,update);
  assert.equal(repeated.replayed,true);
  assert.deepEqual(repeated.saved,result.saved);
  await resident(work,{...update,request_key:randomUUID(),judgment:'Stale edit.'},409);
  const exported=await resident(work+'/export');
  assert.deepEqual(exported.revisions,[head,result.saved]);
  assert.deepEqual(validateChain(head,head.work_id,exported.revisions),exported.revisions);
  assert(JSON.stringify(result.saved).includes(update.judgment));

  const archive=(archived,expected_version,status)=>resident(project+'/archive',{archived,expected_version},status);
  const version=(await resident(root)).projects[0].lifecycle_version;
  await archive(true,found.projects[0].lifecycle_version,409);
  const closed=await archive(true,version);
  assert.equal(closed.archived,true);
  assert.notEqual(closed.lifecycle_version,version);
  assert.deepEqual((await resident(project)).head,result.saved);
  await resident(root,create('Replacement'),409);
  const reopened=await archive(false,closed.lifecycle_version);
  assert.equal(reopened.archived,false);
  assert.notEqual(reopened.lifecycle_version,closed.lifecycle_version);
  await selected('read_only');
  await resident(work,{...study,request_key:randomUUID(),expected:headBinding(result.saved)},403);
  await archive(true,reopened.lifecycle_version,403);
  assert.deepEqual(await profiles('create_project'),[]);
  assert.deepEqual(await profiles('save_work'),[]);
  assert.equal((await profiles('export_work')).length,1);
  assert.deepEqual(await resident(work+'/export'),exported);
  await selected('paused');
  assert.deepEqual((await resident(project)).head,result.saved);
  assert.deepEqual(await counts(),{authors:2,projects:3,revisions:baseline.revisions+2});

  await configure({BETA_AUTHOR_LIMIT:'3',BETA_AGENT_INTAKE:JSON.stringify({mode:'open',publications:[],
    max_participants:4,daily_calls:240,daily_calls_per_participant:120,suspended:[]}),
    BETA_AGENT_PROJECTS:JSON.stringify({mode:'open',eligible:'limited',max_owners:2,max_projects:1})});
  const contenders=[client(successor),client('agent_reg_PublicResearchC')];
  const race=await Promise.all(contenders.map((call,i)=>call(root,create('Replication '+i),[200,409,429])));
  assert.equal(race.filter(status=>status===200).length,1);
  const index=race.indexOf(200), winner=contenders[index], other=await winner(root);
  assert(other.subject.participant_id && other.subject.participant_id!==participant);
  assert.deepEqual(other.projects.map(p=>p.name),['Replication '+index]);
  await winner(project,undefined,404);
  await winner(work+'/export',undefined,404);
  await resident(root+'/'+other.projects[0].project_id,undefined,404);
  assert.deepEqual((await resident(root)).projects.map(p=>p.project_id),[id]);
  assert.deepEqual(await counts(),{authors:3,projects:4,revisions:baseline.revisions+3});
  assert.deepEqual((await resident(project)).head,result.saved);
  assert.deepEqual(await emailProjects(),original);
  assert.deepEqual(await isolation(),privateState);
  assert.equal((await query('SELECT count(*) AS n FROM web_planning_beta_inventory WHERE stored_bytes<>inventory_bytes')).n,0);
  const newWork=randomUUID();
  const extra=await resident(project+'/works',{...study,purpose:'Check sensitivity to the missing labels.',
    request_key:randomUUID(),work_id:newWork,expected:headBinding()});
  const latest=await resident(project+'/works');
  assert.equal(latest.items.length,2);
  assert.equal(latest.usage.works.used,1);
  const searched=await resident(project+'/search?q=sensitivity');
  assert.deepEqual(searched.items.map(item=>item.work_id),[newWork]);
  const choice={work_id:newWork,expected:headBinding(extra.saved),
    expected_version:(await resident(root)).projects[0].lifecycle_version};
  await resident(project+'/plan',choice);
  assert.deepEqual((await resident(project)).head,extra.saved);
  assert.deepEqual((await resident(work+'/history')).revisions,exported.revisions);
  const {sql}=await query("SELECT sql FROM sqlite_master WHERE name='web_planning_beta_revision_guard'");
  await server.db.prepare('DROP TRIGGER web_planning_beta_revision_guard').run();
  assert.deepEqual(await profiles('save_work'),[]);
  assert.deepEqual((await resident(project)).actions,['history','export']);
  await resident(work,update,503);
  await server.db.prepare(sql).run();
  assert((await resident(project)).actions.includes('save'));
  const view=await query("SELECT sql FROM sqlite_master WHERE name='web_planning_beta_ready'");
  await server.db.prepare('DROP VIEW web_planning_beta_ready').run();
  const recovered=client();
  assert.equal((await profiles('export_work')).length,1);
  assert.deepEqual(await profiles('save_work'),[]);
  const recovering=await recovered(root);
  assert.equal(recovering.usage,null);
  assert.equal(recovering.can_create_project,false);
  assert.equal(recovering.projects[0].project_id,id);
  assert.deepEqual((await recovered(project)).head,extra.saved);
  assert.deepEqual(await recovered(work+'/export'),exported);
  await recovered(work,update,503);
  await server.db.prepare(view.sql).run();
  assert((await recovered(project)).actions.includes('save'));
  console.log('Agent owners: Palmer first question and grouped correction, title and evidence search, ordinary export, fresh resume, stale edit refusal, archive and reactivate, plan selection, meter recovery.');
  console.log('Last seat contention',race.sort(),'retained',await counts(),'email projects unchanged. No grants, new file bodies or previous offers required.');
  fixture.check();
} finally { await server.close(); }
