import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { bundleWebPlanning, webRoot } from './build-web-planning.mjs';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { fixtureScope, migrationPrefix, startLocal } from './web-planning-local-runtime.mjs';
import { agentOfferFixture } from './web-planning-agent-offer-checks.mjs';
import { grant, feedback, op } from './web-planning-agent-research-fixture.mjs';
import { researchPresets } from '../apps/web_planning/src/agent-research-contract.ts';
import { inspectAgentCustody } from './web-planning-agent-custody.mjs';
import { credentialAnchor, confirmControl } from '../apps/web_planning/src/agent-control.ts';
import { resolveAgentConnection } from '../apps/web_planning/src/agent-connection.ts';
import { transfers } from '../apps/web_planning/src/agent-succession.ts';
import { openProject } from './web-planning-agent-owner-fixture.mjs';
import { agentProjectPolicy } from '../apps/web_planning/src/agent-project-policy.ts';
import { projectRequest } from '../apps/web_planning/src/agent-projects.ts';
import { researchThread } from '../apps/web_planning/src/agent-research.ts';
import { agentApplicantKey } from '../apps/web_planning/src/agent-offer-policy.ts';
import { rebuildBetaUsage } from './web-planning-beta-reconcile.mjs';
import { projectInput } from './web-planning-project-checks.mjs';
import { betaEnrollment, enrollBetaAuthor } from '../apps/web_planning/src/beta-enrollment.ts';
import { changeArchive, memberUsage } from '../apps/web_planning/src/beta-lifecycle.ts';
import { canonical, hash, headBinding, makeRevision, reference } from '../apps/web_planning/src/contract.ts';
import { createContinuation } from '../apps/web_planning/src/continuation.ts';
import { writeExchange } from '../apps/web_planning/src/exchange-write.ts';
import { digestBytes } from '../apps/web_planning/src/files.ts';
import { activeGrant, createGrant, participantContext, participantWrite, revokeGrant } from '../apps/web_planning/src/participation.ts';
import { ownerListing, readDirectory, saveListing } from '../apps/web_planning/src/project-directory.ts';
import { createProject, listProjects } from '../apps/web_planning/src/projects.ts';
import { createPublicRequest, revokePublicRequest } from '../apps/web_planning/src/public-requests.ts';
import { applicationStatus, configureIntake, decideApplication, submitApplication } from '../apps/web_planning/src/request-applications.ts';
import { manageReturnPublication } from '../apps/web_planning/src/return-publication.ts';
import { conversations, noteSettings, requireConversations, respond, sendConversation, setNoteIntake } from '../apps/web_planning/src/conversations.ts';
import { append, downloadFile, eraseWork, readWork } from '../apps/web_planning/src/store.ts';

const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
if (!root) throw new Error('owned_test_root_required');
const require = createRequire(path.join(webRoot, 'package.json'));
const wrangler = path.join(path.dirname(require.resolve('wrangler/package.json')), 'bin/wrangler.js');
const source = path.join(root, 'beta-source'), destination = path.join(root, 'beta-restored');
const config = JSON.parse(await readFile(path.join(webRoot, 'wrangler.cloudflare.json'), 'utf8'));
const migrations = path.join(webRoot, 'drizzle'), oldMigrations = path.join(root, 'through-0012');
const beta = {PUBLIC_BETA_MODE:'capped-email-v1', BETA_AUTHOR_LIMIT:'2', BETA_ENROLLMENT:'open',
  PROJECT_ENTRY_MODE:'admitted-private-v1', PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',
  PUBLIC_RECIPIENT_ORIGIN:'https://public.example.test', PARTICIPATION_MODE:'verified-recipient-v1',
  PUBLIC_PROJECT_DIRECTORY_MODE:'owner-listed-v1'};
const principalHash = hash('requester@example.test'), recipient = 'recipient@example.test';
const applicationModes = {PROJECT_ENTRY_MODE:'admitted-private-v1',PUBLIC_REQUEST_MODE:'selected-public-request-v1',
  REQUEST_APPLICATION_MODE:'verified-applicant-v1',PARTICIPATION_MODE:'verified-recipient-v1'};
// D1 enforces foreign keys during import. Load saved revisions before file
// bodies as the file-quota trigger also consults the revision format.
const dataGroups = [
  ['workspace','mcp_connection','agent_connection','agent_control'],
  // Import the historical payload before its enrollment and portfolio.
  // Otherwise a replay would allocate current seats and issue times.
  ['revision','erased','participation','continuation','public_request','project_listing'],
  ['intake_event','request_application','agent_research','return_publication','beta_author','beta_policy'],
  ['agent_owner','beta_second_project','beta_default','beta_override','beta_portfolio'],
  ['beta_work','beta_issuance','agent_succession','note_intake','private_message'],
].map(group => group.map(name => 'web_planning_' + name));

// A single serialized chunk or hex BLOB can exceed D1's 100 KB statement
// limit. Exercise parameter binding on a separate, empty destination after
// verified histories and before the memberships and counters are loaded.
const bodyTables=['web_planning_file','web_planning_file_part'];
async function captureBodies(db) {
  const files=[];
  for(const table of bodyTables){
    const {results}=await db.prepare('SELECT * FROM '+table).all();
    for(const row of results)files.push({table,row});
  }
  return files;
}
async function restoreBodies(db,files) {
  for(const table of bodyTables)assert.equal(await db.prepare('SELECT count(*) AS n FROM '+table).first('n'),0);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_beta_author').first('n'),0);
  for(const {table,row} of files){
    const columns=Object.keys(row);
    const values=columns.map(name=>name==='body' && row.body!==null ? Uint8Array.from(row.body).buffer : row[name]);
    await db.prepare('INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')')
      .bind(...values).run();
  }
}

async function cli(folder, label, args) {
  const child = await runCanonicalChild({ suite:'web-planning', label, command:process.execPath,
    args:[wrangler,'d1',...args,'--local','--config',path.join(folder,'wrangler.json')], cwd:folder,
    env:{...process.env, WRANGLER_SEND_METRICS:'false', WRANGLER_WRITE_LOGS:'false', CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false'},
    timeoutMs:30000 });
  const failure = canonicalChildAcceptanceFailure(child,{requireNaturalExit:true});
  if (failure) throw new Error(failure);
}

const flags = {direct:true, bindings:beta};
function owner(server, project) {
  return {...fixtureScope,...project, DB:server.db, env:server.env, principalHash, ownerHash:principalHash,
    ...(project ? {} : {projectEntry:true})};
}
function identifiers(project) {
  return {workspace_id:project.workspace_id,project_id:project.project_id};
}
function file(text, name = 'notice.txt') {
  const bytes = Buffer.from(text);
  return {name, media_type:'text/plain', bytes:bytes.length, digest:digestBytes(bytes), data:bytes.toString('base64')};
}
async function issue(server, created, text, extraFiles = []) {
  const scope = identifiers(created.project), access = owner(server, created.project);
  const event = await writeExchange(access, created.saved.work_id, {...scope,kind:'request',basis:null,
    expected:headBinding(created.saved),request_key:randomUUID(),message:'Review this notice.',next_action:'Return a correction.',files:[file(text),...extraFiles]},false);
  const grant = await createGrant(access,created.saved.work_id,{...scope,grant_id:randomUUID(),request:event.item.ref,expected:event.head,
    recipient,brief:'Review the selected notice.',next_action:'Return the correction.',indices:[0],expires:Date.now()+86400000});
  return {scope, grant, event, work:created.saved.work_id};
}

async function delegateCopy(access, issued, terms, edition, expires) {
  const destination = makeRevision(access, randomUUID(), headBinding(), randomUUID(), {
    definition: {goal:'Keep the recipient copy',success_criteria:['Deliver the approved notice'],non_goals:[]}, sources:[],
  }, new Date().toISOString());
  await append(access, [], destination);
  const readGrant = await createContinuation(access, destination.work_id, { ...issued.scope,
    grant_id:randomUUID(), expected:headBinding(destination), recipient, obligation:'Read the approved notice',
    expires, max_updates:0, confirm:'share-this-work-history' });
  const original = { ...issued.scope, request:issued.event.item.ref };
  const mandate = await manageReturnPublication(access, issued.work, 'delegate', { ...original,
    source_head:original.request, destination:reference(destination), grant_id:readGrant.id, recipient,
    edition:{name:edition.name,digest:edition.digest}, fallback:null, terms_digest:terms.digest,
    expires_at:new Date(expires).toISOString(), expected_version:0, operation_id:randomUUID(),
    confirm:'delegate-publish-return-to-shared-work' });
  assert.equal(mandate.status,'pending');
  return {destination, original, revocation:{...original,expected_version:mandate.version,operation_id:randomUUID()}};
}
async function publish(server, project, issued) {
  const env = {...server.env, ...applicationModes, DB:server.db};
  const publisher = {...owner(server,project), env}, publicationId = randomUUID();
  const input = {...issued.scope, publication_id:publicationId, request:issued.event.item.ref, expected:issued.event.head,
    grant_id:issued.grant.id, expires:issued.grant.expires, confirm:'publish-selected-request',
    summary:{project:'Library notices', title:'Review a notice', purpose:'Help visitors', need:'Check opening hours',
      reason:'Hours have changed', evidence:'Selected notice', expected_return:'Corrected notice', checking_use:'Compare the timetable'}};
  await createPublicRequest(publisher,issued.work,input);
  await configureIntake(publisher,issued.work,publicationId,{...issued.scope,operation_id:randomUUID(),expected_version:0,enabled:true});
  return {env,publisher,publicationId};
}
async function legacyPublication(server, project, issued) {
  const {env,publisher,publicationId}=await publish(server,project,issued);
  for (const decision of ['approve','decline','pending']) {
    const login = decision + '@example.test', applicationId = randomUUID();
    const applicant = {env,DB:server.db,publicationId,login,principalHash:hash(login)};
    const available = await applicationStatus(applicant);
    await submitApplication(applicant,{operation_id:applicationId,publication_fingerprint:available.publication_fingerprint,offer:'Review the weekday hours.'});
    if (decision !== 'pending') {
      const selection = decision === 'approve' ? {brief:'Check the notice.',next_action:'Return a correction.',indices:[0],expires:issued.grant.expires} : {};
      await decideApplication(publisher,issued.work,publicationId,{...issued.scope,application_id:applicationId,operation_id:randomUUID(),decision,...selection});
    }
  }
  return publicationId;
}
const agentIssuer='https://agent-authkit.example.test', registration='agent_reg_recovery';
const originalLogin=agentApplicantKey(agentIssuer,registration);
const otherIssuer='https://second-agent.example.test';
const otherLogin=agentApplicantKey(otherIssuer,registration);

// Seed the exact pre-0023 row shape. Two publications share one applicant.
// A second issuer uses the same registration text on the first publication.
async function retainedOffers(server,project,issued) {
  const originals=[];
  for(const login of [originalLogin,originalLogin,otherLogin]) {
    const id=login===otherLogin ? originals[0].id : (await publish(server,project,issued)).publicationId;
    const fingerprint=await server.db.prepare('SELECT material_fingerprint FROM web_planning_public_request WHERE publication_id=?')
      .bind(id).first('material_fingerprint');
    const body={operation_id:randomUUID(),publication_fingerprint:fingerprint,offer:'Review the timetable.'};
    await server.db.prepare(`INSERT INTO web_planning_request_application
      (publication_id,application_id,applicant_login,applicant_hash,material_fingerprint,offer,body_fingerprint,created_at,expires,owner_interested)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(id,body.operation_id,login,hash(login),fingerprint,body.offer,
      hash(canonical({publication_id:id,...body})),new Date().toISOString(),issued.grant.expires,Number(login===originalLogin)).run();
    if(login===originalLogin)originals.push({id,body});
  }
  return originals;
}

async function recoverResearch(server,project,work,offer,participantId,saved) {
  const {id,body}=offer;
  const DB=server.db;
  const env={...server.env,...applicationModes,DB,APP_ORIGIN:beta.PUBLIC_RECIPIENT_ORIGIN,
    PUBLIC_PROJECT_REQUEST_ORIGIN:beta.PUBLIC_RECIPIENT_ORIGIN,REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',
    WORKOS_AGENT_ISSUER:agentIssuer,BETA_AGENT_REGISTRATION:registration,BETA_AGENT_RESEARCH:'public-review-v1'};
  const publisher={...owner(server,project),env,betaAuthor:true,lifecycle:true};
  const manage=input=>researchThread({DB,env},id,{owner:publisher,work,application:body.operation_id},
    input && {...identifiers(project),...input});
  const actor={DB,env,login:originalLogin,principalHash:hash(originalLogin),publicationId:id,
    agent:{participantId,login:originalLogin,expiresAt:Date.now()+60_000,
      controlVersion:(await credentialAnchor(DB,env.WORKSPACE_ID,originalLogin)).controlVersion}};
  const submit=input=>researchThread({DB,env},id,{agent:actor},input);
  if(saved) {
    assert.deepEqual(await submit(),saved.thread);
    assert.deepEqual(await submit(saved.input),saved.thread);
    assert.deepEqual((await manage()).events,saved.thread.events);
    return;
  }
  const {basis}=researchPresets()[0];
  await manage(grant(0,basis));
  const input=op(1,'result',{category:'question',review:{format:'augnes_evidence_review.v1',
    study:basis.study,method:'sample_review',source:{revision:basis.revision,sha256:basis.sha256},
    evidence:[{id:'sample',result:'The public table contains missing values.'}],unit:'',
    claims:[{id:'availability',before:'All values are present.',after:'Some entries are missing.',
      disposition:'revise',evidence_ids:['sample']}],reviewer:null,
    next_question:'Which columns are complete?',recheck_when:'The source is corrected.'},
    verification:'Checked the public data table.',uncertainty:'Reasons for omissions are unknown.',
    publication_consent:false,successor_consent:false});
  const result=(await submit(input)).events.at(-1);
  await manage(feedback(2,result.result_digest,'hold','Please specify the measurement columns.'));
  const thread=await submit();
  assert.equal(thread.version,3);
  return {input,thread};
}

async function projectAfterUpgrade(server,participantId,prior) {
  const env={...server.env,...applicationModes,DB:server.db,APP_ORIGIN:beta.PUBLIC_RECIPIENT_ORIGIN,
    PUBLIC_PROJECT_REQUEST_ORIGIN:beta.PUBLIC_RECIPIENT_ORIGIN,REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',
    WORKOS_AGENT_ISSUER:agentIssuer,BETA_AGENT_REGISTRATION:registration,BETA_AUTHOR_LIMIT:'3',
    BETA_AGENT_PROJECTS:JSON.stringify({mode:'open',eligible:[registration],max_owners:1,max_projects:1})};
  const policy=agentProjectPolicy(env);
  assert(policy);
  const grant={policy,login:originalLogin,participantId,expiresAt:Date.now()+60000,
    controlVersion:(await credentialAnchor(server.db,env.WORKSPACE_ID,originalLogin)).controlVersion};
  const request=(path,body)=>projectRequest(env,grant,path,new URL(env.APP_ORIGIN),body,true,true);
  const input=prior?.input??{request_key:randomUUID(),name:'Source audit',purpose:'Check a dated estimate.',
    question:'Was the date saved?',evidence:{text:'Map edition 1',source:'Public archive'},
    judgment:'Dated claim only.',uncertainty:'Exposure unknown.',success_criterion:'Compare two maps.',
    next_action:'Check edition 2.',confirm:'create-private-project'};
  const result=await request([],input);
  assert.equal(result.replayed,!!prior);
  const {projects}=await request([]);
  assert.deepEqual(projects.map(p=>p.project_id),[result.project.project_id]);
  const view=await request([projects[0].project_id]);
  assert.deepEqual(view.head,result.saved);
  if(prior)assert.deepEqual(view,prior.view);
  return {input,view};
}

// Exercise the actual snapshot/import path on a settled transfer as
// well as an unmoved agent, separate from the HTTP proof/clock tests.
async function privateSuccession(server,previous) {
  const eligible=['agent_reg_Former','agent_reg_Receiving'];
  const env={...server.env,...applicationModes,DB:server.db,APP_ORIGIN:beta.PUBLIC_RECIPIENT_ORIGIN,
    PUBLIC_PROJECT_REQUEST_ORIGIN:beta.PUBLIC_RECIPIENT_ORIGIN,REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',
    WORKOS_AGENT_ISSUER:agentIssuer,BETA_AUTHOR_LIMIT:'5',BETA_AGENT_SUCCESSION:'private-project-v1',
    BETA_AGENT_INTAKE:JSON.stringify({mode:'open',publications:[],max_participants:10,
      daily_calls:100,daily_calls_per_participant:50,suspended:[]}),
    BETA_AGENT_PROJECTS:JSON.stringify({mode:'open',eligible,max_owners:3,max_projects:2})};
  const policy=agentProjectPolicy(env);
  assert(policy);
  const grants=[];
  for(const id of eligible) {
    const login=agentApplicantKey(agentIssuer,id);
    const admit=async()=>resolveAgentConnection(env,await credentialAnchor(server.db,env.WORKSPACE_ID,login),
      Date.now()+60_000,null,!!previous);
    const auth=await admit();
    if(previous) {
      grants.push({...auth,policy});
      continue;
    }
    const standby=agentApplicantKey(agentIssuer,id+'Reserve');
    const step={participant_id:auth.participantId,operation_id:randomUUID(),expected_version:0,action:'enroll',target_key:standby};
    for(const key of [login,standby]) await confirmControl(server.db,env.WORKSPACE_ID,step,
      {key,expiresAt:auth.expiresAt},key===login?'authorize':'accept');
    grants.push({...await admit(),policy});
  }
  const [a,b]=grants;
  const call=(g,path,body)=>projectRequest(env,g,path,new URL(env.APP_ORIGIN),body,true,true);
  if(previous) {
    const {project,input,receipt,head,accept}=previous;
    assert.equal((await call(a,[])).projects.length,0);
    await assert.rejects(call(a,[project]),e=>e.code==='project_unavailable');
    await assert.rejects(call(a,[],input),e=>e.code==='agent_project_transferred');
    assert.deepEqual(await transfers(env,b,accept,true),receipt);
    const received=await call(b,[project]);
    assert.deepEqual(received.head,head);
    assert.deepEqual(received.transfer,receipt);
    assert.equal((await call(b,[])).projects.length,2);
    console.log('0028 restore: one completed transfer, original author, both seats and exact receipt survived. No second move.');
    return;
  }
  const input=openProject('Transfer at checkpoint');
  const {project:created,saved:head}=await call(a,[],input);
  const project=created.project_id;
  await call(b,[],openProject('Receiver retains its separate work'));
  const archive=await call(a,[project,'archive'],{archived:true,expected_version:created.lifecycle_version});
  // Only the new recovery fixture gets historical creation timestamps.
  for(const table of ['web_planning_beta_portfolio','web_planning_beta_work']) {
    const row=await server.db.prepare('UPDATE '+table+' SET created_ms=created_ms-172800000 WHERE workspace_id=? AND project_id=?')
      .bind(env.WORKSPACE_ID,project).run();
    assert.equal(row.meta.changes,1);
  }
  const transfer_id=randomUUID();
  const pending=await transfers(env,a,{action:'offer',transfer_id,project_id:project,to_participant_id:b.participantId,
    expected:reference(head),expected_version:archive.lifecycle_version,expires:Date.now()+3600000,
    handoff:{purpose:'Review',judgments:'Retain',pending:'Check source',obligations:'None',costs:'Self supplied'},
    confirm:'offer-entire-private-project'},true);
  const accept={action:'accept',transfer_id,digest:pending.digest,confirm:'accept-entire-project-and-storage'};
  const receipt=await transfers(env,b,accept,true);
  assert.equal(receipt.state,'accepted');
  return {project,input,head,receipt,accept};
}

async function recoverOffers(server,originals,participantId) {
  const origin=beta.PUBLIC_RECIPIENT_ORIGIN;
  const agent=agentOfferFixture(origin,{fetch(){throw new Error('Unexpected email sign-in');}});
  const recipient=await bundleWebPlanning(path.join(webRoot,'src/recipient-worker.ts'),['workerd']);
  const bindings={...server.env,...applicationModes,APP_ORIGIN:origin,PUBLIC_PROJECT_REQUEST_ORIGIN:origin,
    REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',WORKOS_AGENT_ISSUER:agentIssuer,BETA_AGENT_REGISTRATION:registration};
  await server.setOptions({script:recipient.code,bindings,outboundService:agent.fetch});
  const call=(route,body,iss=agentIssuer)=>server.mf.dispatchFetch(origin+route,{
    method:body?'POST':'GET',headers:{authorization:'Bearer '+agent.token({sub:registration,iss}),'content-type':'application/json'},
    ...(body?{body:JSON.stringify(body)}:{})});
  const route='/api/agent-applications';
  if(!participantId) {
    const catalog=await server.mf.dispatchFetch(origin+'/assistant-connections.json?need=submit_offer');
    assert.deepEqual((await catalog.json()).profiles,[]);
    const unavailable=await call(route);
    assert.equal(unavailable.status,503);
    assert.equal((await unavailable.json()).error,'agent_offer_migration_required');
    return;
  }
  // The other registration has no application on this still-open publication.
  // Simulate expiry after verification, at the application write boundary.
  const {id,body}=originals[1];
  const env={...bindings,DB:server.db,WORKOS_AGENT_ISSUER:otherIssuer};
  const participantId2=await server.db.prepare('SELECT participant_id FROM web_planning_agent_connection WHERE workspace_id=? AND connection_key=?')
    .bind(env.WORKSPACE_ID,otherLogin).first('participant_id');
  const expired={env,DB:server.db,publicationId:id,login:otherLogin,principalHash:hash(otherLogin),
    agent:{participantId:participantId2,login:otherLogin,expiresAt:Date.now()-1000,
      controlVersion:(await credentialAnchor(server.db,env.WORKSPACE_ID,otherLogin)).controlVersion}};
  assert.equal((await applicationStatus(expired)).available,true);
  await assert.rejects(submitApplication(expired,{...body,operation_id:randomUUID()}),error=>error.code==='agent_token_invalid');
  assert.equal((await applicationStatus(expired)).application,null);
  // A well-formed but unrelated restored ID must not split attribution on
  // another publication, even when no offer for that registration exists there.
  const replace=to=>server.db.prepare('UPDATE web_planning_agent_connection SET participant_id=? WHERE workspace_id=? AND connection_key=?')
    .bind(to,env.WORKSPACE_ID,otherLogin).run();
  await replace(randomUUID().replaceAll('-',''));
  try {
    await server.setOptions({bindings:{...bindings,WORKOS_AGENT_ISSUER:otherIssuer}});
    const response=await call(route+'/'+id,{...body,operation_id:randomUUID()},otherIssuer);
    assert.equal(response.status,503);
    assert.equal((await response.json()).error,'agent_connection_unavailable');
    assert.equal(await server.db.prepare('SELECT 1 FROM web_planning_request_application WHERE publication_id=? AND applicant_hash=?')
      .bind(id,hash(otherLogin)).first(),null);
  } finally {
    await replace(participantId2);
    await server.setOptions({bindings});
  }
  const page=await call(route);
  assert.equal(page.status,200);
  const data=await page.json();
  assert.equal(data.subject.participant_id,participantId);
  assert.deepEqual(data.offer_attribution,{participant_id:participantId,
    authentication:{issuer:agentIssuer,registration_id:registration}});
  assert.deepEqual(data.items.map(item=>item.id).sort(),originals.map(item=>item.body.operation_id).sort());
  for(const {id,body} of originals) {
    const replay=await call(route+'/'+id,body);
    assert.equal(replay.status,200);
    const {application,offer_attribution}=await replay.json();
    assert.deepEqual(offer_attribution,data.offer_attribution);
    assert.equal(application.id,body.operation_id);
    assert.equal(application.offer,body.offer);
    assert.equal(application.owner_interested,true);
    assert.equal(application.grant_url,null);
  }
}

async function snapshot(db, expectedRow = (_table, row) => row) {
  const rows = (await db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name GLOB 'web_planning_*' ORDER BY name").all()).results;
  const digests = {};
  for (const {name} of rows) {
    assert.match(name,/^web_planning_[a-z_]+$/);
    const contents = (await db.prepare('SELECT * FROM ' + name).all()).results;
    digests[name] = hash(canonical(contents.map(row => canonical(expectedRow(name, row))).sort()));
  }
  return digests;
}
function guest(server, project) {
  return {...owner(server,project),recipientHash:hash(recipient)};
}
async function revoke(server, project, issued) {
  await revokeGrant(owner(server,project),issued.work,{...issued.scope,grant_id:issued.grant.id});
}

let server;
async function stop() { if (server) { await server.close(); server = undefined; } }
try {
  await mkdir(oldMigrations);
  const sql = (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort();
  for (const name of sql.filter(name => name < '0013')) await copyFile(path.join(migrations,name),path.join(oldMigrations,name));
  for (const folder of [source,destination]) {
    await mkdir(folder);
    await writeFile(path.join(folder,'wrangler.json'),JSON.stringify(config));
  }
  const sourceRuntime = path.join(source,'.wrangler'), restoredRuntime = path.join(destination,'.wrangler');
  server = await startLocal({root:sourceRuntime,direct:true,bindings:{PARTICIPATION_MODE:'verified-recipient-v1'},migrationsFolder:oldMigrations});
  const old = await createProject(owner(server),projectInput('A'));
  const retired = await issue(server,old,'Original; legacy notice.');
  const legacyId = await legacyPublication(server,old.project,retired);
  await revoke(server,old.project,retired);
  // Migration 0017 adds a default to existing applications. Retain every
  // historical field in the digest and require the new field to be exactly 0.
  const before = await snapshot(server.db, (table, row) => {
    if (table !== 'web_planning_request_application') return row;
    assert.equal(Object.hasOwn(row, 'owner_interested'), false);
    return { ...row, owner_interested: 0 };
  });
  assert.equal(before.web_planning_beta_author,undefined);
  await stop();

  server = await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,21)});
  const upgraded = await snapshot(server.db);
  for (const [table,digest] of Object.entries(before)) assert.equal(upgraded[table],digest,table+' changed during migration');
  assert.equal(upgraded.web_planning_mcp_connection,hash(canonical([])));
  await server.db.prepare(`INSERT INTO web_planning_mcp_connection
    (workspace_id,user_hash,connection_id,client_hash,first_seen,state,version) VALUES (?,?,?,?,?,'disconnected',2)`)
    .bind(fixtureScope.workspace_id,hash('user'),hash('revoked consent'),hash('app'),Date.now()).run();
  assert.equal(upgraded.web_planning_beta_author,hash(canonical([])));
  assert.equal(upgraded.web_planning_beta_second_project,hash(canonical([])));
  assert.equal(upgraded.web_planning_project_listing,hash(canonical([])));
  assert.equal(upgraded.web_planning_return_publication,hash(canonical([])));
  for (const column of ['grant_id','grant_fingerprint']) {
    await assert.rejects(server.db.prepare('UPDATE web_planning_public_request SET '+column+'=NULL WHERE publication_id=?')
      .bind(legacyId).run(),/web_planning_public_request_grant_pair/);
  }
  assert.equal((await enrollBetaAuthor(server.env,server.db,principalHash)).status,'enrolled');
  const betaEntry = {...owner(server),betaAuthor:true};
  const initialInput=projectInput('B');
  const current = await createProject(betaEntry,initialInput);
  assert.deepEqual((await listProjects(betaEntry)).projects.map(p=>p.project_id),[current.project.project_id]);
  await server.db.prepare('INSERT INTO web_planning_beta_second_project (workspace_id,principal_hash,primary_project_id) VALUES (?,?,?)')
    .bind(current.project.workspace_id,principalHash,current.project.project_id).run();
  const second = await createProject(betaEntry,projectInput('C'));
  const historicalFiles=[file('C'.repeat(262145),'complete.txt'),file('B'.repeat(65537),'document.txt')];
  const secondIssued = await issue(server,second,'Second private project notice.',historicalFiles);
  const edition = file('Beta return.\r\n');
  const expires = Date.now() + 86_400_000;
  const terms = file(JSON.stringify({profile:'augnes.return-terms.v1', filename:edition.name, sha256:edition.digest,
    receipt_deadline:new Date(expires).toISOString(), publish:'not_before', not_before:new Date(expires - 3_600_000).toISOString()}),
    'augnes-return-terms.v1.json');
  const issued = await issue(server,current,'Beta original.',[terms]);
  const copy = await delegateCopy(owner(server,current.project),issued,terms,edition,expires);
  const participant = guest(server,current.project);
  const returned = await participantWrite(participant,await participantContext(participant,issued.grant.id),{
    ...issued.scope,kind:'return',basis:issued.event.item.ref,expected:issued.event.head,request_key:randomUUID(),
    message:'Corrected.',next_action:'Owner review.',files:[edition]},false);
  assert.equal(returned.outcome,'saved');
  const publicMaterial = {name:'Notice review',purpose:'Compare published notices.',keywords:'notices',
    result_url:'/research/openrefine-recipes',publication_id:null};
  const retiredMaterial = {...publicMaterial,name:'Historical notices'};
  const activeListing = await saveListing(owner(server,current.project),{revision:0,listing:publicMaterial});
  const oldListing = await saveListing(owner(server,old.project),{revision:0,listing:retiredMaterial});
  const withdrawnListing = await saveListing(owner(server,old.project),{revision:oldListing.revision,listing:null});
  assert.deepEqual(withdrawnListing,{revision:2,listing:null});
  const checkpointDirectory = await readDirectory({...server.env,DB:server.db},new URLSearchParams());
  assert.deepEqual(checkpointDirectory.projects.map(p=>p.name),[publicMaterial.name]);
  // Preserve a filled and an unused historical second-project grant. The
  // installed workspace and pre-beta project are not part of either account.
  const other=hash('unused@example.test');
  assert.equal((await enrollBetaAuthor(server.env,server.db,other)).status,'enrolled');
  const unusedInput=projectInput('D');
  const unused=await createProject({...betaEntry,principalHash:other,ownerHash:other},unusedInput);
  await server.db.prepare('INSERT INTO web_planning_beta_second_project (workspace_id,principal_hash,primary_project_id) VALUES (?,?,?)')
    .bind(unused.project.workspace_id,other,unused.project.project_id).run();
  function note(access,number) {
    return makeRevision(access,randomUUID(),headBinding(),randomUUID(),{
      definition:{goal:'Review record '+number,success_criteria:['Keep the original and its citation.'],non_goals:[]},sources:[],
    },new Date().toISOString());
  }
  const oldOther={...owner(server,unused.project),principalHash:other,ownerHash:other};
  const kept=note(oldOther,'retained');
  await append(oldOther,[],kept);
  await eraseWork(oldOther,unused.saved.work_id,headBinding(unused.saved));
  const notes=[];
  for(let number=4;number<=15;number++) {
    const access=owner(server,current.project), record=note(access,number);
    await append(access,[],record);
    notes.push(record);
  }
  await server.db.prepare('UPDATE web_planning_workspace SET continuation_work_id=? WHERE project_id=?')
    .bind(notes[0].work_id,current.project.project_id).run();
  const original=await snapshot(server.db);
  assert.equal(await server.db.prepare('SELECT version FROM web_planning_schema').first('version'),6);
  await stop();
  server=await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,22)});
  const migrated=await snapshot(server.db);
  assert.equal(await server.db.prepare('SELECT version FROM web_planning_schema').first('version'),7);
  for (const [table,digest] of Object.entries(original)) {
    if(table!=='web_planning_schema')assert.equal(migrated[table],digest,table+' changed during 0022');
  }
  const offers=await retainedOffers(server,second.project,secondIssued);
  const preBinding=await snapshot(server.db);
  await recoverOffers(server,offers,null);
  await stop();
  server=await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,23)});
  const links=(await server.db.prepare('SELECT * FROM web_planning_agent_connection').all()).results;
  assert.equal(links.length,2);
  assert(links.every(row=>row.workspace_id===fixtureScope.workspace_id));
  const participantId=links.find(row=>row.connection_key===originalLogin).participant_id;
  const otherId=links.find(row=>row.connection_key===otherLogin).participant_id;
  assert.match(participantId,/^[0-9a-f]{32}$/);
  assert.match(otherId,/^[0-9a-f]{32}$/);
  assert.notEqual(participantId,otherId);
  const bound=await snapshot(server.db,(table,row)=>{
    if(table!=='web_planning_request_application')return row;
    const {agent_participant_id,...original}=row;
    assert.equal(agent_participant_id,row.applicant_login===originalLogin ? participantId :
      row.applicant_login===otherLogin ? otherId : null);
    return original;
  });
  for(const [table,digest] of Object.entries(preBinding))assert.equal(bound[table],digest,table+' changed during 0023');
  const beforeMetering=await snapshot(server.db);
  await recoverOffers(server,offers,participantId);
  assert.deepEqual(await snapshot(server.db),beforeMetering,'selected mode still works on 0023');
  await stop();
  server=await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,24)});
  const metered=await snapshot(server.db,(table,row)=>{
    if(table!=='web_planning_agent_connection')return row;
    const {call_day,calls,...original}=row;
    assert.deepEqual([call_day,calls],['',0]);
    return original;
  });
  for(const [table,digest] of Object.entries(beforeMetering))assert.equal(metered[table],digest,table+' changed during 0024');
  await server.db.prepare("UPDATE web_planning_agent_connection SET call_day=date('now'),calls=3 WHERE participant_id=?")
    .bind(participantId).run();
  console.log('0023 → 0024: selected lookup before upgrade, same bindings, empty new meters, nonzero count seeded for restore');
  const beforeResearch=await snapshot(server.db);
  await assert.rejects(recoverResearch(server,second.project,secondIssued.work,offers[0],participantId),
    error=>error.code==='research_unavailable');
  await stop();
  server=await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,25)});
  const afterResearch=await snapshot(server.db);
  for(const [table,digest] of Object.entries(beforeResearch))assert.equal(afterResearch[table],digest,table+' changed during 0025');
  const savedResearch=await recoverResearch(server,second.project,secondIssued.work,offers[0],participantId);
  assert.equal(await server.db.prepare('SELECT count(*) AS n FROM web_planning_beta_inventory WHERE inventory_bytes<>stored_bytes').first('n'),0);
  console.log('0024 → 0025: prior digests intact. Added permission, contribution and review on an existing registration.');
  const beforeOwnership=await snapshot(server.db);
  await stop();
  server=await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,26)});
  const afterOwnership=await snapshot(server.db);
  for(const [table,digest] of Object.entries(beforeOwnership))assert.equal(afterOwnership[table],digest,table+' changed during 0026');
  assert.equal(afterOwnership.web_planning_agent_owner,hash(canonical([])));
  const agentProject=await projectAfterUpgrade(server,participantId);
  console.log('0025 → 0026 preserved previous rows. A participant opened one independent project in the shared pool.');
  const beforeControl=await snapshot(server.db);
  await stop();
  server=await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,27)});
  const afterControl=await snapshot(server.db,(table,row)=>{
    if(table==='web_planning_agent_connection'){
      const {control_version,...prior}=row;
      assert.equal(control_version,0);
      return prior;
    }
    if(table==='web_planning_request_application'){
      const {agent_registration_at_offer,...prior}=row;
      assert.equal(agent_registration_at_offer,null);
      return prior;
    }
    return row;
  });
  for(const [table,digest] of Object.entries(beforeControl))assert.equal(afterControl[table],digest,table+' changed during 0027');
  assert.equal(afterControl.web_planning_agent_control,hash(canonical([])));
  // Test a second, synthetic adapter at the verified-evidence boundary.
  // No bearer from that provider is accepted by the production adapter.
  const standby={operation_id:randomUUID(),expected_version:0,participant_id:participantId,action:'enroll',
    target_key:'fixture-idp/opaque-verified-subject'};
  const approve=key=>({key,expiresAt:Date.now()+300_000});
  await confirmControl(server.db,fixtureScope.workspace_id,standby,approve(originalLogin),'authorize');
  await confirmControl(server.db,fixtureScope.workspace_id,standby,approve(standby.target_key),'accept');
  console.log('0026 → 0027 preserved prior rows. Enrolled an offline verified-evidence fixture as standby.');
  const beforeSuccession=await snapshot(server.db);
  await stop();
  server=await startLocal({root:sourceRuntime,...flags,migrationsFolder:await migrationPrefix(root,28)});
  const afterSuccession=await snapshot(server.db);
  for(const [table,digest] of Object.entries(beforeSuccession))assert.equal(afterSuccession[table],digest,table+' changed during 0028');
  assert.equal(afterSuccession.web_planning_agent_succession,hash(canonical([])));
  console.log('0027 → 0028 preserved every existing data table. No transfer was inferred.');
  await assert.rejects(requireConversations(server.db),error=>error.code==='conversations_migration_required');
  await stop();
  server=await startLocal({root:sourceRuntime,...flags});
  const afterConversations=await snapshot(server.db);
  for(const [table,digest] of Object.entries(afterSuccession))assert.equal(afterConversations[table],digest,table+' changed during 0029');
  for(const table of ['web_planning_note_intake','web_planning_private_message'])assert.equal(afterConversations[table],hash(canonical([])));
  await requireConversations(server.db);
  const noteOwner=owner(server,current.project);
  const initial=await noteSettings(noteOwner);
  assert.equal(initial.open,false);
  await setNoteIntake(noteOwner,true,initial.id,initial.revision,initial.previous);
  const consent=await noteSettings(noteOwner);
  const party={senderHash:hash(recipient)},context={...server.env,DB:server.db};
  const correspondence=await sendConversation(context,party,{target:'project',listing_id:consent.id,
    revision:consent.revision,intake_id:consent.previous,operation_id:randomUUID(),body:'Which version did you check?'});
  await respond(context,{projectId:current.project.project_id,reviewerHash:principalHash},correspondence.id,0,
    'under_review','Checking the version now.');
  const personal=await conversations(context,party,null);
  assert.equal(personal.items[0].status,'under_review');
  console.log('0028 → 0029 preserved existing tables and started with no consent or messages.');
  const member={...owner(server),betaAuthor:true,lifecycle:true};
  const usage=await memberUsage(member);
  assert.deepEqual([usage.projects.used,usage.works.used,usage.grants.used,usage.issued.used,
    usage.creations.works.used,usage.creations.projects.used],[2,13,2,0,0,0]);
  const transferred={...member,principalHash:other};
  assert.equal((await memberUsage(transferred)).projects.used,1);
  assert.equal((await memberUsage(transferred)).works.used,1);
  assert.equal((await listProjects(transferred)).projects[0].initial_work_id,null);
  await assert.rejects(createProject(transferred,unusedInput),error=>error.code==='work_erased');
  assert.equal(await server.db.prepare('SELECT count(*) AS n FROM web_planning_beta_issuance WHERE issued_ms IS NULL').first('n'),2);
  const replay=await createProject(member,initialInput);
  assert.equal(replay.replayed,true);
  assert.equal(replay.project.continuation_work_id,notes[0].work_id);
  assert.deepEqual(reference(replay.saved),reference(current.saved));
  const open=await changeArchive(member,current.project.project_id,null,
    {archived:true,expected_version:replay.project.lifecycle_version});
  assert.equal(open.error,'beta_archive_blocked');
  assert.deepEqual(open.blockers.sort(),['continuation','decision','grant','listing','release']);
  for (const n of [16,17]) {
    const access=owner(server,current.project);
    await append(access,[],note(access,n));
    assert.equal((await memberUsage(member)).works.used,n-2);
  }
  const third=await createProject(member,projectInput('E'));
  await changeArchive(member,third.project.project_id,null,{archived:true,expected_version:third.project.lifecycle_version});
  await server.db.prepare("INSERT INTO web_planning_beta_override VALUES (?,?,'paid')")
    .bind(current.project.workspace_id,principalHash).run();
  const checkpointUsage=await memberUsage(member);
  assert.equal(checkpointUsage.storage.limit,128*1048576);
  assert.equal(checkpointUsage.projects.used,2);
  assert.equal(checkpointUsage.creations.projects.used,1);
  const checkpointProjects=await listProjects(member);
  const moved=await privateSuccession(server);
  const target={workspace_id:fixtureScope.workspace_id,participant_id:participantId,expected_version:1};
  const custody=await inspectAgentCustody(server.db,target,[registration]);
  assert.equal(custody.coverage,'unknown','An opaque standby requires separate operator review.');
  assert.equal(custody.checkpoint.calls,3);
  assert.equal(custody.checkpoint.events,3);
  assert.equal(custody.checkpoint.projects,1);
  assert.equal(custody.checkpoint.standby,true);
  const checkpoint = await snapshot(server.db);
  console.log('0021 → 0022: 15 active works, two legacy projects, one unused second slot, two legacy active invites, exact historical digests',JSON.stringify({original,usage,checkpointUsage,checkpoint}));
  assert.deepEqual(Object.keys(checkpoint).sort(),['web_planning_schema',...dataGroups.flat(),...bodyTables].sort());
  const files=await captureBodies(server.db);
  assert.equal(files.filter(f=>f.table===bodyTables[1]).length,2);
  const sourceLedger = (await server.db.prepare('SELECT name FROM d1_migrations ORDER BY id').all()).results;
  assert.deepEqual(sourceLedger.map(row => row.name), sql);
  const schemaQuery = "SELECT type,name,sql FROM sqlite_schema WHERE name GLOB 'web_planning_*' ORDER BY type,name";
  const sourceSchema = (await server.db.prepare(schemaQuery).all()).results;
  await stop();

  // Export one quiescent source. The destination has an independent provider
  // ledger and exactly the reviewed application schema before importing data.
  const dumps = dataGroups.map((_,index)=>path.join(root,'data-'+index+'.sql'));
  for (const [index,tables] of dataGroups.entries())
    await cli(source,'beta-export-'+index,['export','DB','--no-schema','--table',...tables,'--output',dumps[index]]);
  // The grant revocation and directory withdrawal occur after the recovery
  // point. Reconcile both before serving the restored target.
  server = await startLocal({root:sourceRuntime,...flags,initialize:false});
  await revoke(server,current.project,issued);
  assert.equal((await manageReturnPublication(owner(server,current.project),issued.work,'revoke',copy.revocation)).status,'revoked');
  const newer=note(owner(server,current.project),18);
  await append(owner(server,current.project),[],newer);
  const newerUsage=await memberUsage({...owner(server),betaAuthor:true,lifecycle:true});
  const afterCheckpoint = await saveListing(owner(server,current.project),{revision:activeListing.revision,listing:null});
  await stop();
  server = await startLocal({root:restoredRuntime,...flags});
  assert.equal(await server.db.prepare('SELECT count(*) AS n FROM web_planning_workspace').first('n'),0);
  await server.db.batch(['web_planning_beta_default','web_planning_beta_policy'].map(t=>server.db.prepare('DELETE FROM '+t)));
  await stop();
  for (const [index,dump] of dumps.entries()) {
    if(index===2) {
      server = await startLocal({root:restoredRuntime,...flags,initialize:false});
      await restoreBodies(server.db,files);
      await stop();
    }
    await cli(destination,'beta-restore-'+index,['execute','DB','--file',dump]);
  }
  server = await startLocal({root:restoredRuntime,...flags,initialize:false,bindings:{...beta,BETA_ENROLLMENT:'paused'}});
  assert.deepEqual(await snapshot(server.db),checkpoint);
  assert.deepEqual(await inspectAgentCustody(server.db,target,[registration]),custody);
  console.log('Restored participant checkpoint agrees on control, seat, project, offer attribution, decisions and call counters. Opaque standby stays on hold.');
  await recoverOffers(server,offers,participantId);
  await recoverResearch(server,second.project,secondIssued.work,offers[0],participantId,savedResearch);
  await projectAfterUpgrade(server,participantId,agentProject);
  await privateSuccession(server,moved);
  await assert.rejects(credentialAnchor(server.db,fixtureScope.workspace_id,standby.target_key),
    error=>error.code==='agent_not_admitted');
  assert.deepEqual(await credentialAnchor(server.db,fixtureScope.workspace_id,originalLogin),
    {login:originalLogin,participantId,controlVersion:1});
  console.log('Restored the same participant, ownership, project history and next action. Creation replay spent no second seat.');
  assert.deepEqual(await snapshot(server.db),checkpoint,'authenticated recovery and replay must preserve every table');
  console.log('0022 → 0023 → 0024 → 0025 and restore: three offers, two issuer-bound participants, nonzero metering, result and feedback, exact replay, no changed history');
  assert.deepEqual((await server.db.prepare('SELECT name FROM d1_migrations ORDER BY id').all()).results,sourceLedger);
  assert.deepEqual((await server.db.prepare(schemaQuery).all()).results,sourceSchema);
  assert.deepEqual((await server.db.prepare('PRAGMA quick_check').all()).results,[{quick_check:'ok'}]);
  assert.deepEqual((await server.db.prepare('PRAGMA foreign_key_check').all()).results,[]);
  await server.db.prepare('UPDATE web_planning_beta_issuance SET disclosure_bytes=disclosure_bytes+1 WHERE grant_id=?')
    .bind(issued.grant.id).run();
  const corrupt=value=>server.db.prepare('UPDATE web_planning_agent_succession SET digest=? WHERE transfer_id=?')
    .bind(value,moved.accept.transfer_id).run();
  await corrupt(hash('unexpected change'));
  await assert.rejects(rebuildBetaUsage(server.db),e=>e.code==='transfer_integrity');
  await corrupt(moved.receipt.digest);
  const originalDigest=await server.db.prepare('SELECT operation_digest FROM web_planning_agent_research WHERE version=2').first('operation_digest');
  const setDigest=value=>server.db.prepare('UPDATE web_planning_agent_research SET operation_digest=? WHERE version=2').bind(value).run();
  await setDigest(hash('wrong source'));
  await assert.rejects(rebuildBetaUsage(server.db),error=>error.code==='research_integrity');
  await setDigest(originalDigest);
  const rebuilt=await rebuildBetaUsage(server.db);
  assert.equal(rebuilt.before.disclosures,1);
  assert.equal(rebuilt.after.disclosures,0);
  assert.deepEqual(await snapshot(server.db),checkpoint);
  const restoredOwner = owner(server,current.project);
  assert.deepEqual(await noteSettings(restoredOwner),consent);
  assert.deepEqual(await conversations({...server.env,DB:server.db},party,null),personal);
  console.log('0029 restored exact project note consent, revision, private reply and unread state.');
  assert.equal((await manageReturnPublication(restoredOwner,issued.work,'resume',copy.original)).status,'pending');
  assert.equal((await manageReturnPublication(restoredOwner,issued.work,'revoke',copy.revocation)).status,'revoked');
  assert.equal((await manageReturnPublication(restoredOwner,issued.work,'resume',copy.original)).status,'revoked');
  assert.deepEqual((await readWork(restoredOwner,copy.destination.work_id)).map(reference),[reference(copy.destination)]);
  const publisher = {...owner(server,old.project),env:{...server.env,...applicationModes,DB:server.db}};
  await revokePublicRequest(publisher,retired.work,{...retired.scope,publication_id:legacyId});
  const decisions = await server.db.prepare('SELECT decision, invalidated_at IS NOT NULL AS invalidated FROM web_planning_request_application WHERE publication_id=? ORDER BY decision')
    .bind(legacyId).all();
  assert.deepEqual(decisions.results,[{decision:null,invalidated:1},{decision:'approved',invalidated:0},{decision:'declined',invalidated:0}]);
  assert.deepEqual(await betaEnrollment(server.env,server.db,principalHash),{
    status:'enrolled',projectId:current.project.project_id,secondProjectId:second.project.project_id,
  });
  assert.equal((await enrollBetaAuthor(server.env,server.db,hash('new@example.test'))).status,'paused');
  const restoredMember={...owner(server),betaAuthor:true,lifecycle:true};
  assert.deepEqual(await listProjects(restoredMember),checkpointProjects);
  assert.deepEqual(await memberUsage(restoredMember),checkpointUsage);
  assert.deepEqual((await listProjects(restoredMember,'','archived')).projects.map(p=>p.project_id),[third.project.project_id]);
  assert.deepEqual((await readWork(restoredOwner,notes[0].work_id)).map(reference),[reference(notes[0])]);
  assert.deepEqual((await readWork(owner(server,second.project),second.saved.work_id)).map(reference),
    [reference(second.saved),secondIssued.event.item.ref]);
  const restoredSecond=owner(server,second.project);
  const originalNotice=(await readWork(restoredSecond,second.saved.work_id)).at(-1);
  for (const [index,expected] of historicalFiles.entries()) {
    const result=await downloadFile(restoredSecond,originalNotice,index+1,true);
    assert.equal(digestBytes(result.bytes),expected.digest);
    assert.equal(Buffer.from(result.bytes).toString('base64'),expected.data);
  }
  await assert.rejects(createProject({...restoredMember,principalHash:other},unusedInput),error=>error.code==='work_erased');
  assert.equal((await memberUsage({...restoredMember,principalHash:other})).works.used,1);
  const restoredEnv = {...server.env,DB:server.db};
  await assert.rejects(readDirectory({...restoredEnv,PUBLIC_PROJECT_DIRECTORY_MODE:undefined},new URLSearchParams()),
    error=>error.code==='directory_unavailable');
  assert.deepEqual(await readDirectory(restoredEnv,new URLSearchParams()),checkpointDirectory);
  assert.deepEqual(await ownerListing(owner(server,current.project)),activeListing);
  await assert.rejects(saveListing(owner(server,old.project),{revision:0,listing:retiredMaterial}),
    error=>error.status===409 && error.code==='listing_changed');
  assert.deepEqual(await ownerListing(owner(server,old.project)),withdrawnListing);
  assert.deepEqual(await saveListing(owner(server,current.project),{revision:activeListing.revision,listing:null}),afterCheckpoint);
  assert.deepEqual(await readDirectory(restoredEnv,new URLSearchParams()),{projects:[],next:null});
  await assert.rejects(activeGrant(guest(server,old.project),retired.grant.id),error=>error.code==='participation_unavailable');
  const restoredGuest = guest(server,current.project);
  const visible = await participantContext(restoredGuest,issued.grant.id);
  assert.deepEqual(visible.answer.fingerprint,returned.item.ref.fingerprint);
  assert.equal(Buffer.from((await downloadFile(restoredGuest,visible.r,0,true)).bytes).toString(),'Beta original.');
  assert.equal(Buffer.from((await downloadFile(restoredGuest,visible.answer,0,true)).bytes).toString(),'Beta return.\r\n');
  assert.equal((await readWork(owner(server,old.project),old.saved.work_id))[0].fingerprint,old.saved.fingerprint);
  await revoke(server,current.project,issued);
  await assert.rejects(activeGrant(restoredGuest,issued.grant.id),error=>error.code==='participation_unavailable');
  await append(restoredOwner,[],newer);
  assert.deepEqual((await readWork(restoredOwner,newer.work_id)).map(reference),[reference(newer)]);
  assert.deepEqual(await memberUsage(restoredMember),newerUsage);
  // Losing one aggregate check also affects old Workers and private ingress,
  // which can write directly to these rows. Verify the storage boundary itself.
  await server.db.prepare('DROP TRIGGER web_planning_beta_work_quota').run();
  assert.deepEqual(await betaEnrollment(server.env,server.db,principalHash),{status:'enrolled',projectId:current.project.project_id,secondProjectId:second.project.project_id});
  for (const project of [current.project,second.project]) {
    const access=owner(server,project);
    const candidate=makeRevision(access,randomUUID(),headBinding(),randomUUID(),{
      definition:{goal:'Check restored writes',success_criteria:['Enforce the shared limit'],non_goals:[]},sources:[],
    },new Date().toISOString());
    await assert.rejects(append(access,[],candidate),/beta_quota_unavailable/);
  }
  await server.db.prepare(sourceSchema.find(row=>row.name==='web_planning_beta_work_quota').sql).run();
  await server.db.prepare('DROP TRIGGER web_planning_beta_grant_quota').run();
  for (const item of [issued,secondIssued]) {
    await assert.rejects(server.db.prepare(`INSERT INTO web_planning_participation
      (workspace_id,project_id,grant_id,work_id,recipient_login,recipient_hash,disclosure,disclosure_fingerprint,expires)
      SELECT workspace_id,project_id,?,work_id,recipient_login,recipient_hash,disclosure,disclosure_fingerprint,expires
      FROM web_planning_participation WHERE grant_id=?`).bind(randomUUID(),item.grant.id).run(),/beta_quota_unavailable/);
  }
  console.log(`Beta recovery passed: nonempty 0012 upgrade through ${sourceLedger.at(-1).name}, both private project bindings restored, partial quota schemas refuse allocations on both projects, existing publication and pending, approved and declined applications preserved, withdrawal invalidates pending applications, partial grant pairs refused, five ordered local Wrangler exports plus bound BLOB and multipart recovery (65537 and 262145 bytes), retired initial ID, archived project and override intact, post-checkpoint save and quota reconciliation, isolated D1 restore, schema and data parity, project authority, exact files and attributed return, paused enrollment, grant revocations, active and withdrawn listings, stale listing refusal and post-checkpoint withdrawal reconciliation.`);
} finally {
  await stop();
}
