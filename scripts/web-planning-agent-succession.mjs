import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { independent, successor, grant, feedback, collection } from './web-planning-agent-research-fixture.mjs';
import { ownerFixture, openProject, projects, origin, issuer, plan, advanceOwnerClock, offerFor, basis, palmerResult } from './web-planning-agent-owner-fixture.mjs';
import { rebuildBetaUsage } from './web-planning-beta-reconcile.mjs';
import { headBinding, reference, makeRevision, normalizePayload } from '../apps/web_planning/src/contract.ts';
import { ownerPrincipal } from '../apps/web_planning/src/agent-project-policy.ts';
import { createContinuation } from '../apps/web_planning/src/continuation.ts';
import { digestBytes } from '../apps/web_planning/src/files.ts';
import { inspectAgentCustody } from './web-planning-agent-custody.mjs';
import { append } from '../apps/web_planning/src/store.ts';

const root=process.env.AUGNES_CANONICAL_TEMP_ROOT;
const fixture=await ownerFixture(root);
const {server,enable,owner,agent,visit}=fixture;
const day=86_400_000, transfers=projects+'/transfers', control='/api/agent-connections';
const scope='augnes:projects augnes:transfer-project';
const third='agent_reg_Disjoint',eligible=[independent,successor,third];
const active={BETA_AGENT_SUCCESSION:'private-project-v1'};
const catalog='/assistant-connections.json?authority=independent_project_owner&need=transfer_project';
const setup=(code,settings=active,limits={})=>enable(settings,{publications:[]},{eligible,...limits},code);
const sql=(q,...args)=>server.db.prepare(q).bind(...args);
const records=async()=>server.db.prepare(`SELECT (SELECT count(*) FROM web_planning_beta_author) AS seats,
  (SELECT count(*) FROM web_planning_agent_owner) AS owners,
  (SELECT count(*) FROM web_planning_beta_projects) AS projects,
  (SELECT count(*) FROM web_planning_revision) AS revisions,
  (SELECT count(*) FROM web_planning_agent_succession) AS offers,
  (SELECT count(*) FROM web_planning_agent_succession WHERE state='accepted') AS moved,
  (SELECT sum(stored_bytes) FROM web_planning_beta_portfolio) AS bytes`).first();
const choice=({terms,digest},action='accept')=>({transfer_id:terms.transfer_id,digest,action,
  confirm:action==='accept'?'accept-entire-project-and-storage':action+'-transfer'});
const stage=async(sub,participant_id,action,registration_id,expected_version,code,clock={})=>{
  const command={operation_id:randomUUID(),participant_id,action,registration_id,expected_version};
  await setup(code,{BETA_AGENT_CONTROL:JSON.stringify(command),WORKOS_AGENT_TARGET_ISSUER:issuer});
  const send=(id,confirm)=>agent(id,{aud:origin+control,scope:'augnes:manage-connection',...clock})
    (control,{...command,issuer,confirm});
  if(action==='enroll') {
    await send(sub,'authorize');
    await send(registration_id,'accept');
  } else await send(sub,action);
  await setup(code);
};

try {
  await setup(undefined,{});
  const firstCommand=openProject('Grouped covariance audit');
  const first=await owner()(projects,firstCommand);
  const secondInput={...openProject('Independent model checks'),request_key:firstCommand.request_key};
  const second=await owner(successor)(projects,secondInput);
  const separate=await owner(third)(projects,openProject('Independent observer'));
  const from=first.subject.participant_id,to=second.subject.participant_id;
  const id=first.project.project_id,project=projects+'/'+id,work=project+'/works/'+first.saved.work_id;
  const close=(who,archived,expected_version,status)=>who(project+'/archive',{archived,expected_version},status);
  const archived=await close(owner(),true,first.project.lifecycle_version);
  const handoff={purpose:'Compare pooled and within-group slopes.',judgments:'Treat pooling as provisional.',
    pending:'Repeat with a missing-label sensitivity check.',obligations:'Publish no private notes.',
    costs:'Author supplied earlier inference. No debt or paid work authorized.'};
  const offer=(days=0,expected_version=archived.lifecycle_version)=>({transfer_id:randomUUID(),action:'offer',
    project_id:id,to_participant_id:to,expected:reference(first.saved),expected_version,handoff,
    expires:Date.now()+(days+1)*day,confirm:'offer-entire-private-project'});
  const writer=owner(independent,{scope});
  assert.deepEqual((await visit(catalog)).profiles,[]);
  await writer(transfers,offer(),403);
  await setup(undefined,active,{eligible:'limited'});
  await writer(transfers,offer(),403);
  await setup(undefined,{...active,BETA_AGENT_COLLABORATION:'public-text-v1'});
  const thirdOwner=owner(third,{scope:'augnes:projects augnes:collaborate'});
  const published=projects+'/'+separate.project.project_id;
  const rounds=published+'/works/'+separate.saved.work_id+'/requests';
  const previousRequest=randomUUID();
  await thirdOwner(rounds,{publication_id:previousRequest,expected:headBinding(separate.saved),follows:null,
    summary:{project:'Public checks',title:'Sample analysis',purpose:'Compare signs',need:'Verify slopes',
      evidence:'Palmer measurements',reason:'Review assumptions',expected_return:'Report signs',checking_use:'Compare by group'},
    expires:Date.now()+day,confirm:'publish-selected-request'});
  await thirdOwner(rounds+'/'+previousRequest+'/withdraw',{confirm:'withdraw-request'});
  const publicArchive=await thirdOwner(published+'/archive',{archived:true,
    expected_version:(await thirdOwner(projects)).projects[0].lifecycle_version});
  const [profile]=(await visit(catalog)).profiles;
  assert.equal(profile.scope_by_operation.transfer_project,scope);
  assert.equal(profile.client_evidence,'unobserved');
  const meta=await visit(profile.resource_metadata_url);
  assert.equal(meta.transfers.mode,'private-project-v1');
  assert.equal(meta.transfers.url,origin+transfers);
  await owner()(transfers,offer(),403);
  await owner(independent,{scope,act:{sub:'user_delegation'}})(transfers,offer(),403);
  await writer(transfers,offer(),409);
  const standbyA='agent_reg_BackupProjectA',standbyB='agent_reg_BackupProjectB';
  await stage(independent,from,'enroll',standbyA,0);
  await stage(successor,to,'enroll',standbyB,0);
  // Age restrictions apply to both the creating project and additional work.
  await writer(transfers,offer(),409);
  assert.equal((await records()).offers,0);
  const interlude=await advanceOwnerClock(root,server,2);
  await setup(interlude.code);
  const earlierOwner=owner(independent,{scope,...interlude.clock});
  const recoveryCheck={...offer(2),to_participant_id:separate.subject.participant_id};
  await earlierOwner(transfers,recoveryCheck,409);
  await stage(third,separate.subject.participant_id,'enroll','agent_reg_BackupProjectC',0,interlude.code,interlude.clock);
  const past=await earlierOwner(transfers,recoveryCheck);
  assert.equal(past.state,'offered');
  const {code,clock}=await advanceOwnerClock(root,server);
  await setup(code);
  const a=owner(independent,{scope,...clock}),b=owner(successor,{scope,...clock}),c=owner(third,{scope,...clock});
  const current=()=>offer(31);
  assert.equal((await c(transfers)).transfers[0].state,'expired');
  await c(transfers,choice(past),409);
  // Even withdrawn public requests can carry another party's history.
  const publicRefusal=await c(transfers,{...current(),project_id:separate.project.project_id,
    expected:reference(separate.saved),expected_version:publicArchive.lifecycle_version},409);
  assert.deepEqual(publicRefusal,{error:'transfer_unavailable'});
  const custody=()=>inspectAgentCustody(server.db,{workspace_id:first.project.workspace_id,
    participant_id:separate.subject.participant_id,expected_version:1},[]);
  assert.deepEqual((await custody()).checkpoint.exclusions,
    [{project_id:separate.project.project_id,reasons:['public_request']}]);
  await a(transfers,{...current(),confirm:''},422);
  await a(transfers,{...current(),to_participant_id:from},409);
  await a(transfers,{...current(),expires:Date.now()+39*day},422);
  await a(transfers,{...current(),expected:reference(second.saved)},409);
  await a(transfers,{...current(),expected_version:99},409);
  await c(transfers,current(),409);
  assert.equal((await records()).offers,1);
  const before=await records();
  const initial=current();
  const proposal=await a(transfers,initial);
  assert.equal(proposal.state,'offered');
  assert.deepEqual(await a(transfers,initial),proposal);
  await a(transfers,{...initial,handoff:{...handoff,judgments:'Altered'}},409);
  await a(transfers,current(),409);
  const pending=(await b(transfers)).transfers.filter(t=>t.state==='offered');
  assert.equal(pending.length,1);
  assert.equal(pending[0].digest,proposal.digest);
  assert.deepEqual(pending[0].terms.handoff,handoff);
  for(const text of [firstCommand.name,firstCommand.question,standbyA,standbyB,independent,successor]) {
    assert(!JSON.stringify(pending).includes(text),'only chosen terms, stable IDs and resource facts before acceptance');
  }
  assert.deepEqual((await c(transfers)).transfers.map(t=>t.digest),[past.digest]);
  await b(project,undefined,404);
  await c(transfers,choice(proposal),409);
  await a(transfers,choice(proposal),409);
  await b(transfers,{...choice(proposal),digest:'sha256:'+'0'.repeat(64)},409);
  await b(transfers,{...choice(proposal),confirm:'accept'},422);
  await setup(code,{}, {mode:'read_only'});
  await b(transfers,choice(proposal),403);
  await setup(code,{});
  await b(transfers,choice(proposal),403);
  assert.equal((await a(transfers,choice(proposal,'cancel'))).state,'cancelled');
  await setup(code);
  await b(transfers,choice(proposal),409);
  const refusal=await a(transfers,current());
  assert.equal((await b(transfers,choice(refusal,'decline'))).state,'declined');
  await b(transfers,choice(refusal),409);

  // Even a still-eligible principal cannot use an offer after changing
  // its verified control generation. Superseded offers remain attributable.
  const stale=await a(transfers,current());
  await stage(successor,to,'remove',standbyB,1,code,clock);
  await stage(successor,to,'enroll','agent_reg_NewStandbyB',2,code,clock);
  await b(transfers,choice(stale),409);
  await a(transfers,choice(stale,'cancel'));
  const staleWork=await a(transfers,current());
  const again=await close(a,false,archived.lifecycle_version);
  const last=await close(a,true,again.lifecycle_version);
  await b(transfers,choice(staleWork),409);
  await a(transfers,choice(staleWork,'cancel'));
  // At most eight outgoing proposals, including cancelled and expired.
  for(let i=0;i<2;i++) {
    const cancelled=await a(transfers,offer(31,last.lifecycle_version));
    await a(transfers,choice(cancelled,'cancel'));
  }
  const selected=await a(transfers,offer(31,last.lifecycle_version));
  const previous=(await b(projects)).usage;
  const {profile:policyName,storage_bytes,reserve_bytes,projects:limit}=await server.db.prepare(
    'SELECT * FROM web_planning_beta_default JOIN web_planning_beta_policy USING(profile)').first();
  const policy=(bytes,projects)=>sql('UPDATE web_planning_beta_policy SET storage_bytes=?,projects=? WHERE profile=?',
    bytes,projects,policyName).run();
  await policy(previous.storage.used+selected.terms.stored_bytes+reserve_bytes-1,limit);
  await b(transfers,choice(selected),409);
  await policy(storage_bytes,limit);
  await setup(code,active,{max_projects:1});
  await b(transfers,choice(selected),403);
  await setup(code);
  assert.deepEqual(await records(),{...before,offers:8});
  await server.db.prepare(`CREATE TRIGGER interrupt_transfer BEFORE UPDATE OF principal_hash ON web_planning_beta_portfolio
    BEGIN SELECT RAISE(ABORT,'controlled transfer interruption'); END`).run();
  try { await b(transfers,choice(selected),503); }
  finally { await server.db.prepare('DROP TRIGGER interrupt_transfer').run(); }
  assert.deepEqual((await a(project)).head,first.saved);
  assert.equal((await b(transfers)).transfers.find(t=>t.digest===selected.digest).state,'offered');
  assert.deepEqual(await records(),{...before,offers:8});
  const applied=await Promise.all([b(transfers,choice(selected)),b(transfers,choice(selected))]);
  assert.deepEqual(...applied);
  assert.equal(applied[0].state,'accepted');
  assert.deepEqual(await records(),{...before,offers:8,moved:1});
  await a(transfers,choice(selected,'cancel'),409);
  await a(project,undefined,404);
  await a(work+'/export',undefined,404);
  await a(projects,firstCommand,409);
  assert.deepEqual((await a(projects)).projects,[]);
  assert.equal((await a(projects)).can_create_project,true);
  assert.equal((await a(projects)).usage.storage.used,0);
  assert.equal((await b(projects)).usage.storage.used,previous.storage.used+selected.terms.stored_bytes);
  assert.equal((await b(projects)).usage.projects.used,previous.projects.used);
  assert.equal((await b(projects)).can_create_project,false);
  assert.deepEqual((await c(projects)).projects.map(p=>p.project_id),[separate.project.project_id]);
  const fresh=owner(successor,{...clock,sid:randomUUID(),model:'new',host:'elsewhere'});
  const held=(await fresh(projects+'?state=archived')).projects;
  assert.equal(held.length,1);
  assert.equal(held[0].project_id,id);
  const received=await fresh(projects+'/'+held[0].project_id);
  assert.equal(received.transfer.digest,selected.digest);
  assert.deepEqual(received.original,first.saved);
  assert.deepEqual(received.actions,['history','export']);
  const replayGuard=await server.db.prepare(
    "SELECT sql FROM sqlite_master WHERE name='web_planning_agent_transfer_replay'").first('sql');
  await server.db.prepare('DROP TRIGGER web_planning_agent_transfer_replay').run();
  try {
    await a(projects,firstCommand,503);
    assert.deepEqual((await fresh(project)).head,first.saved);
    assert.deepEqual((await visit(catalog)).profiles,[]);
    assert.equal((await a(projects)).can_create_project,false);
  } finally { await server.db.prepare(replayGuard).run(); }
  const settled=await records();
  await rebuildBetaUsage(server.db);
  assert.deepEqual(await records(),settled);
  await policy(storage_bytes,1);
  assert.equal((await close(fresh,false,held[0].lifecycle_version,409)).error,'beta_restore_limit');
  await policy(storage_bytes,limit);
  const reopened=await close(fresh,false,held[0].lifecycle_version);
  assert(!reopened.archived);
  const edit={...plan,request_key:randomUUID(),expected:headBinding(first.saved),
    judgment:'The missing-label analysis needs a separate stratum.'};
  await a(work,edit,404);
  // Finish an append prepared by the old owner before acceptance.
  const staleStore={...first.project,DB:server.db,agentProjectOwner:ownerPrincipal(first.project.workspace_id,from)};
  const earlier=makeRevision(staleStore,first.saved.work_id,headBinding(first.saved),randomUUID(),
    normalizePayload(staleStore,first.saved.definition,[]),new Date(Date.now()+31*day).toISOString());
  await append(staleStore,[first.saved],earlier);
  assert.deepEqual((await fresh(work)).head,first.saved);
  assert.deepEqual((await fresh(projects,secondInput)).saved,second.saved);
  const updated=await fresh(work,edit);
  assert(JSON.stringify(updated.saved).includes('participant:'+to));
  assert(JSON.stringify(first.saved).includes('participant:'+from));
  assert.deepEqual((await fresh(work+'/export')).revisions,[first.saved,updated.saved]);
  assert.deepEqual((await fresh(projects+'/'+second.project.project_id)).head,second.saved);
  const retained=await a(projects,openProject('Separate line of inquiry'));
  assert.notEqual(retained.project.project_id,id);
  await b(projects+'/'+retained.project.project_id,undefined,404);
  assert.equal((await records()).owners,before.owners);
  assert.equal((await records()).seats,before.seats);
  assert.equal((await server.db.prepare('SELECT count(*) AS n FROM web_planning_beta_inventory WHERE inventory_bytes<>stored_bytes').first()).n,0);
  await rebuildBetaUsage(server.db);
  assert.equal((await sql('SELECT count(*) AS n FROM web_planning_agent_succession WHERE from_id=?',from).first()).n,8);
  // A received project also reads its transfer receipt. That extra query
  // previously caused a 503 after the review had already committed.
  await setup(code,{...active,BETA_AGENT_COLLABORATION:'public-text-v1'});
  const recipient=owner(successor,{scope:'augnes:projects augnes:collaborate',...clock});
  const outside=agent(third,clock);
  const publication=randomUUID(),prompt=work+'/requests/'+publication;
  await recipient(work+'/requests',{publication_id:publication,expected:headBinding(updated.saved),follows:null,
    summary:{project:'Sample study',title:'Grouped sign check',purpose:'Check independent measurements',need:'Recalculate the signs',
      evidence:'Palmer measurements',reason:'Pooling issue',expected_return:'Text review',checking_use:'Compare fitted signs'},
    expires:Date.now()+32*day,confirm:'publish-selected-request'});
  await recipient(prompt+'/intake',{operation_id:randomUUID(),expected_version:0,enabled:true});
  const application=offerFor(await visit('/public-requests/'+publication+'.json'),'I will compare slopes.');
  await outside(collection+'/'+publication,application);
  const review=prompt+'/research/'+application.operation_id;
  await recipient(review,grant(0,basis));
  const result=await outside(collection+'/'+publication+'/research',await palmerResult(visit,1));
  const decision=feedback(2,result.events[1].result_digest,'adopt','Keep the six group comparisons.');
  const observed=await recipient(review,decision);
  const readback=await recipient(review);
  assert.equal(readback.events.at(-1).operation_id,decision.operation_id);
  assert.deepEqual(observed,readback);
  assert.deepEqual(await recipient(review,decision),readback);
  const rows=await sql('SELECT count(*) AS n FROM web_planning_agent_research WHERE operation_id=?',decision.operation_id).first();
  assert.equal(rows.n,1);
  console.log('Review after transfer and restore returned the complete receipt on the first POST and replay.');
  // A restored private portfolio can carry a disclosure from another
  // project, even though the ordinary owner route only accepts text.
  const mixed=await c(projects,openProject('Archived collaboration'));
  const target=mixed.project.project_id, workspace=first.project.workspace_id;
  const principal=ownerPrincipal(workspace,separate.subject.participant_id);
  const store={...mixed.project,DB:server.db,env:await server.mf.getBindings(),
    principalHash:principal,ownerHash:principal};
  const bytes=Buffer.from('A second author supplied this table.');
  const file={name:'sample.txt',role:'source',bytes:bytes.length,digest:digestBytes(bytes)};
  const contribution={workspace_id:workspace,project_id:id,author_ref:first.project.author_ref,
    request:reference(updated.saved),grant_id:randomUUID(),disclosure_fingerprint:digestBytes(bytes),
    brief:'Check the selected table.',next_action:'Return a count.',expires:Date.now()+day,
    files:[{index:0,original:{file,media_type:'text/plain'}}]};
  const imported=makeRevision(store,randomUUID(),{revision:0,fingerprint:null},randomUUID(),
    {...normalizePayload(store,mixed.saved.definition,[]),files:[file],contribution_request:contribution},
    new Date(Date.now()+31*day).toISOString());
  await append(store,[],imported,undefined,[{digest:file.digest,bytes:file.bytes,data:bytes.toString('base64')}]);
  await createContinuation(store,mixed.saved.work_id,{workspace_id:workspace,project_id:target,
    grant_id:randomUUID(),expected:headBinding(mixed.saved),recipient:'reviewer@example.test',
    obligation:'Read the archived measurements.',expires:Date.now()+day,max_updates:0,confirm:'share-this-work-history'});
  const later=await advanceOwnerClock(root,server,180);
  await setup(later.code);
  const original=owner(third,{scope,...later.clock});
  const version=(await original(projects)).projects.find(p=>p.project_id===target).lifecycle_version;
  const closed=await original(projects+'/'+target+'/archive',{archived:true,expected_version:version});
  const affected=(await custody()).checkpoint.exclusions.find(p=>p.project_id===target);
  assert.deepEqual(affected.reasons,['continuation','file','contribution']);
  const previousState=await records();
  const denied=await original(transfers,{...offer(180,closed.lifecycle_version),project_id:target,
    expected:reference(mixed.saved),to_participant_id:from},409);
  assert.deepEqual(denied,{error:'transfer_unavailable'});
  assert.deepEqual(await records(),previousState);
  await owner(independent,later.clock)(projects+'/'+target,undefined,404);
  assert.deepEqual((await original(projects+'/'+target+'/works/'+imported.work_id)).head,imported);
  console.log('Private inspection distinguished withdrawn publication, contribution, file and expired access. Transfers refused without revealing the reasons.');
  fixture.check();
  console.log('Eight retained outbound proposals, isolated standby prerequisite, shifted expiry, withdrawn public round exclusion, storage limit and missing replay guard.');
  console.log('Three distinct owners. Optional selected transfer, two recovery proofs, consent, revocation, stale control and archived version refusal.');
  console.log('One archived project moved once. Interrupted transfer rolled back. Attribution, other projects and original author seats preserved.',await records());
} finally {await server.close();}
