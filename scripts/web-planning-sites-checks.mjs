import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as schema from '../apps/web_planning/db/schema.ts';
import { webRoot } from './build-web-planning.mjs';
import { hash } from '../apps/web_planning/src/contract.ts';
import { dispatchNavigation } from './web-planning-local-runtime.mjs';

const localRequire=createRequire(path.join(webRoot,'package.json'));
const {generateSQLiteDrizzleJson,generateSQLiteMigration}=localRequire('drizzle-kit/api');
const {readMigrationFiles}=localRequire('drizzle-orm/migrator');
const json=async file=>JSON.parse(await readFile(file,'utf8'));
// The CLI serializes undefined fields away and adds an empty SQLite schemas
// rename map. Normalize only those representation differences, not table data.
const shape=({id,prevId,...snapshot})=>JSON.parse(JSON.stringify({...snapshot,_meta:{schemas:{},...snapshot._meta}}));
const sqlParts=text=>text.split('--> statement-breakpoint').map(s=>s.trim());

async function migrationParity(folder,generated) {
  const journal=await json(path.join(folder,'meta/_journal.json'));
  assert.equal(journal.dialect,'sqlite');
  assert.deepEqual(journal.entries.map(e=>[e.idx,e.tag,e.breakpoints]),[[0,'0000_web_planning',true],[1,'0001_schema_version',true],[2,'0002_revision_files',true],[3,'0003_cumulative_history',true],[4,'0004_complete_exchange_files',true],[5,'0005_return_destination',true],[6,'0006_request_participation',true],[7,'0007_independent_projects',true],[8,'0008_work_continuation',true],[9,'0009_public_requests',true],[10,'0010_request_applications',true],[11,'0011_received_work',true],[12,'0012_read_only_sharing',true],[13,'0013_beta_authors',true],[14,'0014_return_reassessment_evidence',true],[15,'0015_public_project_directory',true],[16,'0016_first_contributor_requests',true],[17,'0017_agent_offer_interest',true],[18,'0018_return_publication',true],[19,'0019_beta_second_project',true],[20,'0020_mcp_connection',true],[21,'0021_retained_file_inventory',true],[22,'0022_beta_lifecycle',true],[23,'0023_agent_connection',true],[24,'0024_agent_intake',true],[25,'0025_agent_research',true],[26,'0026_agent_owner',true],[27,'0027_agent_control',true],[28,'0028_agent_succession',true],[29,'0029_private_conversations',true],[30,'0030_news_watch_links',true]]);
  assert(journal.entries.every((e,i)=>i===0||e.when>journal.entries[i-1].when));
  const snapshots=await Promise.all(['0000','0001','0002','0003','0004','0005','0006','0007','0008','0009','0010','0011','0012','0013','0014','0015','0016','0017','0018','0019','0020','0021','0022','0023','0024','0025','0026','0027','0028','0029','0030'].map(n=>json(path.join(folder,`meta/${n}_snapshot.json`))));
  assert.deepEqual(shape(snapshots[0]),shape(snapshots[1]),'historical snapshots changed');
  assert.deepEqual(shape(snapshots[30]),shape(generated.snapshot),'Drizzle schema/snapshot drift');
  assert.equal(snapshots[30].prevId,snapshots[29].id);
  assert.equal(snapshots[29].prevId,snapshots[28].id);
  assert.equal(snapshots[28].prevId,snapshots[27].id);
  assert.equal(snapshots[27].prevId,snapshots[26].id);
  assert.equal(snapshots[26].prevId,snapshots[25].id);
  assert.equal(snapshots[25].prevId,snapshots[24].id);
  assert.equal(snapshots[24].prevId,snapshots[23].id);
  assert.equal(snapshots[23].prevId,snapshots[22].id);
  assert.equal(snapshots[22].prevId,snapshots[21].id);
  assert.equal(snapshots[21].prevId,snapshots[20].id);
  assert.equal(snapshots[20].prevId,snapshots[19].id);
  assert.equal(snapshots[19].prevId,snapshots[18].id);
  assert.equal(snapshots[18].prevId,snapshots[17].id);
  assert.equal(snapshots[17].prevId,snapshots[16].id);
  assert.equal(snapshots[16].prevId,snapshots[15].id);
  assert.equal(snapshots[15].prevId,snapshots[14].id);
  assert.equal(snapshots[14].prevId,snapshots[13].id);
  assert.equal(snapshots[13].prevId,snapshots[12].id);
  assert.equal(snapshots[12].prevId,snapshots[11].id);
  assert.equal(snapshots[11].prevId,snapshots[10].id);
  assert.equal(snapshots[10].prevId,snapshots[9].id);
  assert.equal(snapshots[9].prevId,snapshots[8].id);
  assert.equal(snapshots[8].prevId,snapshots[7].id);
  assert.equal(snapshots[7].prevId,snapshots[6].id);
  assert.equal(snapshots[6].prevId,snapshots[5].id);assert.equal(snapshots[5].prevId,snapshots[4].id);assert.equal(snapshots[4].prevId,snapshots[3].id);assert.equal(snapshots[1].prevId,snapshots[0].id);assert.equal(snapshots[2].prevId,snapshots[1].id);assert.equal(snapshots[3].prevId,snapshots[2].id);
  const initial=await readFile(path.join(folder,'0000_web_planning.sql'),'utf8');
  const oldStatements=await generateSQLiteMigration(await generateSQLiteDrizzleJson({}),snapshots[0]);
  assert.deepEqual(sqlParts(initial),oldStatements.map(s=>s.trim()),'historical Drizzle schema/SQL drift');
  const upgrade=await readFile(path.join(folder,'0002_revision_files.sql'),'utf8');
  const cumulative=await readFile(path.join(folder,'0003_cumulative_history.sql'),'utf8');
  const files=await readFile(path.join(folder,'0004_complete_exchange_files.sql'),'utf8');
  const uses=await readFile(path.join(folder,'0005_return_destination.sql'),'utf8');
  const participation=await readFile(path.join(folder,'0006_request_participation.sql'),'utf8');
  // Compare the replacement table's final semantic name; no constraint, column
  // or index text is normalized away.
  const projects=(await readFile(path.join(folder,'0007_independent_projects.sql'),'utf8')).replaceAll('__new_web_planning_workspace','web_planning_workspace');
  const continuation=(await readFile(path.join(folder,'0008_work_continuation.sql'),'utf8')).replaceAll('__new_web_planning_schema','web_planning_schema');
  const originalPublications=await readFile(path.join(folder,'0009_public_requests.sql'),'utf8');
  assert.deepEqual(sqlParts(originalPublications.replace(/^-- .*$/m,'')),(await generateSQLiteMigration(snapshots[8],snapshots[9])).map(s=>s.trim()));
  const publications=await readFile(path.join(folder,'0016_first_contributor_requests.sql'),'utf8');
  const applications=await readFile(path.join(folder,'0010_request_applications.sql'),'utf8');
  const received=await readFile(path.join(folder,'0011_received_work.sql'),'utf8');
  const sharing=(await readFile(path.join(folder,'0012_read_only_sharing.sql'),'utf8')).replaceAll('__new_web_planning_continuation','web_planning_continuation');
  const beta=sqlParts(await readFile(path.join(folder,'0013_beta_authors.sql'),'utf8'));
  const betaTables=(await generateSQLiteMigration(snapshots[12],snapshots[13])).map(s=>s.trim());
  assert.deepEqual(beta.slice(0,betaTables.length),betaTables,'beta tables and indexes must match the additive schema delta');
  const triggers=beta.slice(betaTables.length).map(s=>s.replace(/^--.*$/gm,'').trim().match(/^CREATE TRIGGER (\w+) BEFORE INSERT ON (\w+)/)?.slice(1));
  assert.deepEqual(triggers,[['web_planning_beta_work_quota','web_planning_revision'],['web_planning_beta_grant_quota','web_planning_participation']]);
  const evidenceIndex=sqlParts(await readFile(path.join(folder,'0014_return_reassessment_evidence.sql'),'utf8'));
  assert.deepEqual(evidenceIndex,(await generateSQLiteMigration(snapshots[13],snapshots[14])).map(s=>s.trim()));
  const projectListing=sqlParts(await readFile(path.join(folder,'0015_public_project_directory.sql'),'utf8'));
  assert.deepEqual(projectListing,(await generateSQLiteMigration(snapshots[14],snapshots[15])).map(s=>s.trim()));
  const interest=sqlParts(await readFile(path.join(folder,'0017_agent_offer_interest.sql'),'utf8'));
  assert.deepEqual(interest,(await generateSQLiteMigration(snapshots[16],snapshots[17])).map(s=>s.trim()));
  const returnPublication = sqlParts(await readFile(path.join(folder, '0018_return_publication.sql'), 'utf8'));
  const publicationTables = (await generateSQLiteMigration(snapshots[17], snapshots[18])).map(s => s.trim());
  assert.deepEqual(returnPublication.slice(0, publicationTables.length), publicationTables);
  assert.equal(returnPublication.length, publicationTables.length + 1);
  assert.match(returnPublication.at(-1), /^CREATE TRIGGER web_planning_publication_erase AFTER INSERT ON web_planning_erased\b/);
  const secondProject=sqlParts(await readFile(path.join(folder,'0019_beta_second_project.sql'),'utf8'));
  const secondSchema=(await generateSQLiteMigration(snapshots[18],snapshots[19])).map(s=>s.trim());
  assert.deepEqual(secondProject.slice(0,secondSchema.length),secondSchema);
  assert.deepEqual(secondProject.slice(secondSchema.length).map(s=>s.replace(/^--.*$/gm,'').trim()
    .match(/^CREATE TRIGGER (\w+) BEFORE INSERT ON (\w+)/)?.slice(1)),[
      ['web_planning_beta_second_work_quota','web_planning_revision'],
      ['web_planning_beta_second_grant_quota','web_planning_participation'],
      ['web_planning_beta_second_work_guard','web_planning_revision'],
      ['web_planning_beta_second_grant_guard','web_planning_participation'],
    ]);
  const connections=sqlParts(await readFile(path.join(folder,'0020_mcp_connection.sql'),'utf8'));
  assert.deepEqual(connections,(await generateSQLiteMigration(snapshots[19],snapshots[20])).map(s=>s.trim()));
  const inventory=sqlParts(await readFile(path.join(folder,'0021_retained_file_inventory.sql'),'utf8'));
  assert.deepEqual(inventory.slice(0,1),(await generateSQLiteMigration(snapshots[20],snapshots[21])).map(s=>s.trim()));
  assert.equal(inventory.length,3);
  assert.equal(inventory[1],'DROP TRIGGER web_planning_file_quota;');
  assert.match(inventory[2],/^CREATE TRIGGER web_planning_file_inventory_quota BEFORE INSERT ON web_planning_file\b/);
  const lifecycle=sqlParts(await readFile(path.join(folder,'0022_beta_lifecycle.sql'),'utf8'));
  const lifecycleSchema=(await generateSQLiteMigration(snapshots[21],snapshots[22])).map(s=>s.trim())
    .filter(s=>s.startsWith('CREATE ')&&!s.includes('__new_web_planning_schema'));
  for(const statement of lifecycleSchema)assert(lifecycle.includes(statement),'Lifecycle schema/SQL drift: '+statement);
  assert(lifecycle.includes('INSERT INTO web_planning_schema(version) VALUES (7);'));
  const agent=sqlParts(await readFile(path.join(folder,'0023_agent_connection.sql'),'utf8'));
  const bindingSchema=(await generateSQLiteMigration(snapshots[22],snapshots[23])).map(s=>s.trim());
  assert.deepEqual(agent.slice(0,bindingSchema.length),bindingSchema,'agent connection schema/SQL drift');
  const intakeSql=sqlParts(await readFile(path.join(folder,'0024_agent_intake.sql'),'utf8'));
  assert.deepEqual(intakeSql,(await generateSQLiteMigration(snapshots[23],snapshots[24])).map(s=>s.trim()),
    'agent metering schema/SQL drift');
  const researchSql=sqlParts(await readFile(path.join(folder,'0025_agent_research.sql'),'utf8'));
  const researchSchema=(await generateSQLiteMigration(snapshots[24],snapshots[25])).map(s=>s.trim());
  assert.deepEqual(researchSql.slice(0,researchSchema.length),researchSchema,'research schema/SQL drift');
  const ownerSql=sqlParts(await readFile(path.join(folder,'0026_agent_owner.sql'),'utf8'));
  const ownerSchema=(await generateSQLiteMigration(snapshots[25],snapshots[26])).map(s=>s.trim());
  assert.deepEqual(ownerSql,ownerSchema,'owner schema/SQL drift');
  const credentialSql=sqlParts(await readFile(path.join(folder,'0027_agent_control.sql'),'utf8'));
  const credentialSchema=(await generateSQLiteMigration(snapshots[26],snapshots[27])).map(s=>s.trim());
  assert.deepEqual(credentialSql,credentialSchema,'credential schema/SQL drift');
  const handoverSql=sqlParts(await readFile(path.join(folder,'0028_agent_succession.sql'),'utf8'));
  const handoverSchema=(await generateSQLiteMigration(snapshots[27],snapshots[28])).map(s=>s.trim());
  assert.deepEqual(handoverSql.slice(0,handoverSchema.length),handoverSchema,'handover schema/SQL drift');
  assert.deepEqual(handoverSql.slice(handoverSchema.length).map(s=>s.replace(/^--.*$/gm,'').trim()
    .match(/^CREATE TRIGGER (\w+) (AFTER UPDATE OF state|BEFORE INSERT) ON (\w+)/)?.slice(1)),[
      ['web_planning_agent_transfer_apply','AFTER UPDATE OF state','web_planning_agent_succession'],
      ['web_planning_agent_transfer_replay','BEFORE INSERT','web_planning_workspace'],
    ]);
  const conversationSchema=(await generateSQLiteMigration(snapshots[28],snapshots[29])).map(s=>s.trim());
  assert.deepEqual(sqlParts(await readFile(path.join(folder,'0029_private_conversations.sql'),'utf8')),conversationSchema,'conversation schema/SQL drift');
  const newsLinkSchema=(await generateSQLiteMigration(snapshots[29],snapshots[30])).map(s=>s.trim());
  assert.deepEqual(sqlParts(await readFile(path.join(folder,'0030_news_watch_links.sql'),'utf8')),newsLinkSchema,'news link schema/SQL drift');
  const connectionsDDL=(await generateSQLiteMigration(await generateSQLiteDrizzleJson({}),snapshots[27]))
    .find(s=>s.startsWith('CREATE TABLE `web_planning_agent_connection`'));
  for(const statement of generated.statements){
    if(ownerSchema.includes(statement.trim()))continue;
    if(credentialSchema.includes(statement.trim()))continue;
    if(handoverSchema.includes(statement.trim()))continue;
    if(conversationSchema.includes(statement.trim()))continue;
    if(newsLinkSchema.includes(statement.trim()))continue;
    if(researchSchema.includes(statement.trim()))continue;
    if(statement.startsWith('CREATE TABLE `web_planning_agent_connection`')){
      assert.equal(statement,connectionsDDL,'agent connection schema/SQL drift');
      continue;
    }
    if(bindingSchema.includes(statement.trim()))continue;
    if(lifecycleSchema.includes(statement.trim()) || statement.startsWith('CREATE TABLE `web_planning_schema`')){
      assert(lifecycle.includes(statement.trim()),'Drizzle schema/SQL drift');
      continue;
    }
    if(statement.trim()===inventory[0])continue;
    if(connections.includes(statement.trim()))continue;
    if (publicationTables.includes(statement.trim()) || secondSchema.includes(statement.trim())) continue;
    if(betaTables.includes(statement.trim())||evidenceIndex.includes(statement.trim())||projectListing.includes(statement.trim()))continue;
    if(statement.startsWith('CREATE INDEX `web_planning_continuation_recipient`')){
      assert.equal(received.trim(),statement.trim(),'Drizzle schema/SQL drift');
    }
    if(/^CREATE (TABLE|INDEX) `web_planning_continuation/.test(statement)){
      assert(sharing.includes(statement.trim()),'Drizzle schema/SQL drift');
      continue;
    }
    if (/^CREATE (?:TABLE|(?:UNIQUE )?INDEX) `web_planning_(?:intake_|request_application)/.test(statement)) {
      // 0010 created this table. 0017, 0023 and 0027 each add one column in place.
      const original=statement.replace('\n\t`owner_interested` integer DEFAULT 0 NOT NULL,','')
        .replace('\n\t`agent_participant_id` text,','')
        .replace('\n\t`agent_registration_at_offer` text,','');
      assert(applications.includes(original.trim()),'Drizzle schema/SQL drift');
      continue;
    }
    const owner=/^CREATE (TABLE|INDEX) `web_planning_public_request/.test(statement)?publications:/^CREATE (TABLE|INDEX) `web_planning_schema/.test(statement)?continuation:/^CREATE (TABLE|(?:UNIQUE )?INDEX) `web_planning_workspace/.test(statement)||statement.startsWith('CREATE UNIQUE INDEX `web_planning_participation_identity`')?projects:/^CREATE (TABLE|INDEX) `web_planning_participation/.test(statement)?participation:statement.startsWith('CREATE INDEX `web_planning_return_destination`')?uses:/^CREATE TABLE `web_planning_revision`/.test(statement)?cumulative:/^CREATE TABLE `web_planning_(file|file_part)`/.test(statement)?files:initial;
    assert(owner.includes(statement.trim()),'Drizzle schema/SQL drift');
  }
  assert.match(upgrade,/RAISE\(ABORT, 'file_history_count_exceeded'\)/);
  assert.match(upgrade,/RAISE\(ABORT, 'file_history_bytes_exceeded'\)/);
  const seed=await readFile(path.join(folder,'0001_schema_version.sql'),'utf8');
  assert.equal(seed.replace(/^--.*$/gm,'').trim(),'INSERT INTO web_planning_schema(version) VALUES (1);');
  return {snapshots,initial};
}

export async function checkSitesArtifact(artifact,code) {
  const folder=path.join(webRoot,'drizzle');
  const snapshot=await generateSQLiteDrizzleJson(schema);
  const statements=await generateSQLiteMigration(await generateSQLiteDrizzleJson({}),snapshot);
  const generated={snapshot,statements};
  const committed=await migrationParity(folder,generated);
  const staged=path.join(artifact,'.openai/drizzle');
  await migrationParity(staged,generated);
  assert.deepEqual(readMigrationFiles({migrationsFolder:staged}),readMigrationFiles({migrationsFolder:folder}));
  // Negative controls: generator changes must fail even if checked-in SQL and
  // snapshots agree with each other. No second handwritten schema is retained.
  await assert.rejects(migrationParity(folder,{...generated,snapshot:{...snapshot,tables:{}}}),/schema\/snapshot drift/);
  await assert.rejects(migrationParity(folder,{...generated,statements:statements.map(s=>s.replace('BETWEEN 1 AND 9007199254740991','BETWEEN 1 AND 33'))}),/schema\/SQL drift/);
  assert(committed.initial.includes('json_valid'));
  const tree=(await readdir(artifact,{recursive:true,withFileTypes:true})).filter(e=>e.isFile())
    .map(e=>path.relative(artifact,path.join(e.parentPath,e.name))).sort();
  assert.deepEqual(tree,[
    '.openai/drizzle/0000_web_planning.sql','.openai/drizzle/0001_schema_version.sql','.openai/drizzle/0002_revision_files.sql','.openai/drizzle/0003_cumulative_history.sql','.openai/drizzle/0004_complete_exchange_files.sql','.openai/drizzle/0005_return_destination.sql','.openai/drizzle/0006_request_participation.sql','.openai/drizzle/0007_independent_projects.sql','.openai/drizzle/0008_work_continuation.sql','.openai/drizzle/0009_public_requests.sql','.openai/drizzle/0010_request_applications.sql','.openai/drizzle/0011_received_work.sql','.openai/drizzle/0012_read_only_sharing.sql','.openai/drizzle/0013_beta_authors.sql','.openai/drizzle/0014_return_reassessment_evidence.sql','.openai/drizzle/0015_public_project_directory.sql','.openai/drizzle/0016_first_contributor_requests.sql','.openai/drizzle/0017_agent_offer_interest.sql','.openai/drizzle/0018_return_publication.sql','.openai/drizzle/0019_beta_second_project.sql','.openai/drizzle/0020_mcp_connection.sql','.openai/drizzle/0021_retained_file_inventory.sql','.openai/drizzle/0022_beta_lifecycle.sql','.openai/drizzle/0023_agent_connection.sql','.openai/drizzle/0024_agent_intake.sql','.openai/drizzle/0025_agent_research.sql','.openai/drizzle/0026_agent_owner.sql','.openai/drizzle/0027_agent_control.sql','.openai/drizzle/0028_agent_succession.sql','.openai/drizzle/0029_private_conversations.sql','.openai/drizzle/0030_news_watch_links.sql',
    '.openai/drizzle/meta/0000_snapshot.json','.openai/drizzle/meta/0001_snapshot.json', '.openai/drizzle/meta/0002_snapshot.json','.openai/drizzle/meta/0003_snapshot.json','.openai/drizzle/meta/0004_snapshot.json','.openai/drizzle/meta/0005_snapshot.json','.openai/drizzle/meta/0006_snapshot.json','.openai/drizzle/meta/0007_snapshot.json','.openai/drizzle/meta/0008_snapshot.json','.openai/drizzle/meta/0009_snapshot.json','.openai/drizzle/meta/0010_snapshot.json','.openai/drizzle/meta/0011_snapshot.json','.openai/drizzle/meta/0012_snapshot.json','.openai/drizzle/meta/0013_snapshot.json','.openai/drizzle/meta/0014_snapshot.json','.openai/drizzle/meta/0015_snapshot.json','.openai/drizzle/meta/0016_snapshot.json','.openai/drizzle/meta/0017_snapshot.json','.openai/drizzle/meta/0018_snapshot.json','.openai/drizzle/meta/0019_snapshot.json','.openai/drizzle/meta/0020_snapshot.json','.openai/drizzle/meta/0021_snapshot.json','.openai/drizzle/meta/0022_snapshot.json','.openai/drizzle/meta/0023_snapshot.json','.openai/drizzle/meta/0024_snapshot.json','.openai/drizzle/meta/0025_snapshot.json','.openai/drizzle/meta/0026_snapshot.json','.openai/drizzle/meta/0027_snapshot.json','.openai/drizzle/meta/0028_snapshot.json','.openai/drizzle/meta/0029_snapshot.json','.openai/drizzle/meta/0030_snapshot.json','.openai/drizzle/meta/_journal.json',
    '.openai/hosting.json','server/.vite/manifest.json','server/index.js','server/wrangler.json',
  ]);
  assert.deepEqual(await json(path.join(artifact,'.openai/hosting.json')),{d1:'DB',r2:null});
  const manifest=await json(path.join(artifact,'server/.vite/manifest.json'));
  assert(Object.values(manifest).some(v=>v.isEntry && v.file==='index.js'));
  const config=await json(path.join(artifact,'server/wrangler.json'));
  const source=await json(path.join(webRoot,'wrangler.json'));
  assert.equal(config.main,'index.js');assert.equal(config.no_bundle,true);assert.equal(config.assets,undefined);
  assert.equal(config.compatibility_date,source.compatibility_date);
  assert.deepEqual(config.compatibility_flags,['nodejs_compat']);
  assert.deepEqual(config.d1_databases,source.d1_databases);
  assert.deepEqual(config.vars,{});assert.deepEqual(config.r2_buckets,[]);
  for(const forbidden of ['LOCAL_SESSION','/_local/login','web_planning_local=','synthetic-owner@example.test',
    'better-sqlite3','seedy@sites.test','__sites_local_auth','web-planning-artifact-secret-sentinel',
    'MF-Original-URL','local_dispatch_only'])assert(!code.includes(forbidden),forbidden);
  return config;
}

export async function exerciseSitesBootstrap({start,artifact,code,runtimeConfig,client,newWork,save,edit,headBinding,passed}) {
  const bindings={APP_ORIGIN:'https://planning.example.test',SITES_INGRESS_MODE:'verified-private-sites'};
  const warnings=[];
  const options={production:true,code,runtimeConfig,seedMapping:false,migrationsFolder:path.join(artifact,'.openai/drizzle'),bindings,
    handleStructuredLogs:entry=>{warnings.push(entry.message);}};
  const server=await start('sites-bootstrap',options);
  const count=async s=>(await s.db.prepare('SELECT count(*) n FROM web_planning_workspace').first()).n;
  // The Vite artifact and direct Workers serve these original assets without a session.
  const assetsOrigin=bindings.APP_ORIGIN+'/assets/augnes/';
  for(const [name,local,type] of [
    ['mark-indigo.png','../../docs/brand/augnes-indigo.png','image/png'],
    ['mark-white.png','../../docs/brand/augnes-white.png','image/png'],
    ...['sora','geist','ibm-plex-mono'].map(family=>[family+'.woff2','assets/fonts/'+family+'.woff2','font/woff2']),
  ]){
    const response=await server.mf.dispatchFetch(assetsOrigin+name);
    assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),type);
    assert.equal(response.headers.get('set-cookie'),null);assert.equal(response.headers.get('cross-origin-resource-policy'),'same-origin');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(path.resolve(webRoot,local)));
  }
  const styleHead=await server.mf.dispatchFetch(assetsOrigin+'workspace.css',{method:'HEAD'});
  assert.equal(styleHead.status,200);assert.match(styleHead.headers.get('content-type'),/text\/css/);assert.equal(await styleHead.text(),'');
  assert.equal((await server.mf.dispatchFetch(assetsOrigin+'sora.woff2',{headers:{Origin:'https://foreign.example.test'}})).status,403);
  assert.equal((await server.mf.dispatchFetch(assetsOrigin+'unlisted.png')).status,404);
  assert.equal(await count(server),0);
  const navigation=site=>({'sec-fetch-site':site,'sec-fetch-mode':'navigate','sec-fetch-dest':'document'});
  const request=(s,url=bindings.APP_ORIGIN+'/',headers={},method='GET')=>{
    const input=new Headers({'oai-authenticated-user-email':s.env.OWNER_EMAIL,...navigation('none')});
    for(const [name,value] of Object.entries(headers))value===null?input.delete(name):input.set(name,value);
    return dispatchNavigation(s,url,{method,headers:input});
  };
  // Real production entry, with only synthetic platform-shaped requests. This
  // checks application decisions, not hosted header overwrite/backend isolation.
  for(const [url,headers,method] of [
    [bindings.APP_ORIGIN+'/',{'oai-authenticated-user-email':null}],
    [bindings.APP_ORIGIN+'/',{'oai-authenticated-user-email':''}],
    [bindings.APP_ORIGIN+'/',{'oai-authenticated-user-email':'not-an-email'}],
    [bindings.APP_ORIGIN+'/',{'oai-authenticated-user-email':'outsider@example.test'}],
    [bindings.APP_ORIGIN+'/',{'oai-authenticated-user-email':server.env.OWNER_EMAIL+','+server.env.OWNER_EMAIL}],
    [bindings.APP_ORIGIN+'/',{'origin':'https://foreign.example.test'}],
    [bindings.APP_ORIGIN+'/',{origin:'null'}],
    [bindings.APP_ORIGIN+'/',{...navigation('cross-site'),'oai-authenticated-user-email':null}],
    [bindings.APP_ORIGIN+'/',{...navigation('cross-site'),'oai-authenticated-user-email':'outsider@example.test'}],
    [bindings.APP_ORIGIN+'/',{'x-web-planning-local-owner':server.env.OWNER_EMAIL}],
    ['https://direct-backend.example.test/',{host:'planning.example.test','x-forwarded-host':'planning.example.test','x-forwarded-proto':'https'}],
    [bindings.APP_ORIGIN+'/api/works'],[bindings.APP_ORIGIN+'/?setup=1'],[bindings.APP_ORIGIN+'/',{},'POST'],
  ]) {assert.equal((await request(server,url,headers,method)).status,403);assert.equal(await count(server),0);}
  for(const site of ['cross-site','same-site']) {
    for(const target of ['/api/works','/api/work/155448c4-983f-4e32-83c5-6d340db5d4fd/history',
      '/api/work/155448c4-983f-4e32-83c5-6d340db5d4fd/export','/client.js','/style.css','/favicon.ico','/?setup=1']) {
      const res=await request(server,bindings.APP_ORIGIN+target,navigation(site));
      assert.equal(res.status,403);assert.equal((await res.json()).error,'same_origin_required');
    }
    for(const headers of [{...navigation(site),'sec-fetch-dest':'iframe'}, {...navigation(site),'sec-fetch-dest':'empty'},
      {...navigation(site),'sec-fetch-mode':'cors'}, {...navigation(site),'sec-fetch-mode':null},
      {...navigation(site),'sec-fetch-dest':null}, {...navigation(site),origin:'https://foreign.example.test'}]) {
      const res=await request(server,undefined,headers);assert.equal(res.status,403);
      assert.equal((await res.json()).error,'same_origin_required');assert.equal(await count(server),0);
    }
  }
  for(const [name,override] of [
    ['unset-ingress',{SITES_INGRESS_MODE:''}],['untrusted-ingress',{SITES_INGRESS_MODE:'unverified'}],
    ['bad-owner-config',{OWNER_EMAIL:''}],['bad-workspace-config',{WORKSPACE_ID:''}],
    ['bad-project-config',{PROJECT_ID:''}],['bad-author-config',{AUTHOR_REF:''}],
    ['bad-origin-config',{APP_ORIGIN:'not-an-origin'}],['nonexact-origin-config',{APP_ORIGIN:bindings.APP_ORIGIN+'/'}],
    ['bad-secret-config',{REQUEST_SECRET:''}],
  ]) {
    const denied=await start(name,{...options,bindings:{...bindings,...override}});
    assert([403,503].includes((await request(denied)).status));assert.equal(await count(denied),0);
  }
  await server.db.prepare('DELETE FROM web_planning_schema').run();
  assert.equal((await request(server)).status,503);assert.equal(await count(server),0);
  await server.db.prepare('INSERT INTO web_planning_schema(version) VALUES (7)').run();
  const direct=await start('sites-direct-entry',options);
  assert.equal((await request(direct)).status,200);assert.equal(await count(direct),1);
  const responses=await Promise.all(Array.from({length:8},()=>request(server,undefined,navigation('cross-site'))));
  assert.deepEqual(responses.map(r=>r.status),Array(8).fill(200));assert.equal(await count(server),1);
  const expected={singleton:1,workspace_id:server.env.WORKSPACE_ID,project_id:server.env.PROJECT_ID,
    author_ref:server.env.AUTHOR_REF,owner_login_hash:hash(server.env.OWNER_EMAIL.toLowerCase())};
  assert.deepEqual(await server.db.prepare('SELECT singleton,workspace_id,project_id,author_ref,owner_login_hash FROM web_planning_workspace').first(),expected);
  for(const site of ['none','same-origin','same-site','cross-site']) {
    assert.equal((await request(server,undefined,navigation(site))).status,200);assert.equal(await count(server),1);
  }
  await server.db.prepare('UPDATE web_planning_workspace SET author_ref=?').bind('different-configured-author').run();
  const mismatch=await server.db.prepare('SELECT * FROM web_planning_workspace').first();
  for(const site of ['none','cross-site']) {
    const res=await request(server,undefined,navigation(site));assert.equal(res.status,403);
    assert.equal((await res.json()).error,'workspace_mapping_mismatch');
  }
  assert.deepEqual(await server.db.prepare('SELECT * FROM web_planning_workspace').first(),mismatch);
  await server.db.prepare('UPDATE web_planning_workspace SET author_ref=?').bind(expected.author_ref).run();
  passed('Sites owner bootstrap: refusal before writes, eight concurrent requests one exact mapping, idempotency and no rebind');

  // Constraint tests execute the staged Drizzle material on real D1, including
  // boundaries otherwise masked by the application's validation/conditional SQL.
  const db=server.db;
  assert.deepEqual((await db.prepare('SELECT version FROM web_planning_schema').all()).results,[{version:7}]);
  const expectedMigrations=readMigrationFiles({migrationsFolder:options.migrationsFolder})
    .map(({hash,folderMillis})=>({hash,created_at:folderMillis}));
  const appliedMigrations=await db.prepare('SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at').all();
  assert.deepEqual(appliedMigrations.results,expectedMigrations,'Applied D1 migrations must match the staged Sites journal and SQL');
  await assert.rejects(db.prepare('INSERT INTO web_planning_schema VALUES (6)').run());
  await assert.rejects(db.prepare('INSERT INTO web_planning_schema VALUES (1)').run());
  await assert.rejects(db.prepare('UPDATE web_planning_workspace SET singleton=0').run());
  const insert=(work,revision,requestKey,envelope='{}',workspace=expected.workspace_id)=>db.prepare(
    'INSERT INTO web_planning_revision VALUES (?,?,?,?,?,?,?,?)').bind(workspace,expected.project_id,work,revision,'fp',requestKey,'request-fp',envelope).run();
  for(const n of [0,1.5,9007199254740992])await assert.rejects(insert('constraint',n,'key'));
  await assert.rejects(insert('constraint',1,'key','invalid-json'));
  await assert.rejects(insert('constraint',1,'key','{}','wrong-workspace'));
  await insert('extended',33,'extended-key');
  await insert('constraint',1,'key');
  await assert.rejects(insert('constraint',1,'different-key'));
  await assert.rejects(insert('another-work',1,'key'));
  const erased=(workspace=expected.workspace_id)=>db.prepare('INSERT INTO web_planning_erased VALUES (?,?,?)').bind(workspace,expected.project_id,'constraint').run();
  await assert.rejects(erased('wrong-workspace'));await erased();await assert.rejects(erased());
  await db.batch([db.prepare('DELETE FROM web_planning_revision'),db.prepare('DELETE FROM web_planning_erased')]);
  passed('staged Drizzle journal applies to empty real D1; version, scope foreign keys, JSON, positive safe integer and uniqueness constraints enforce');

  const c=await client(server,{sites:true,entryHeaders:navigation('cross-site')});
  const mutation={workspace_id:server.env.WORKSPACE_ID,project_id:server.env.PROJECT_ID};
  for(const alteration of [{origin:null},{origin:'https://foreign.example.test'}, {'x-csrf-token':null},
    {'x-csrf-token':'invalid'}, {cookie:null}, {cookie:'web_planning_csrf=invalid','x-csrf-token':'invalid'},
    navigation('cross-site'),navigation('same-site')]) {
    const headers=new Headers({origin:bindings.APP_ORIGIN,'content-type':'application/json',
      'oai-authenticated-user-email':server.env.OWNER_EMAIL,'x-csrf-token':c.csrf,cookie:c.cookies});
    for(const [key,value] of Object.entries(alteration))value===null?headers.delete(key):headers.set(key,value);
    for(const route of ['/api/drafts','/api/work/155448c4-983f-4e32-83c5-6d340db5d4fd/context',
      '/api/work/155448c4-983f-4e32-83c5-6d340db5d4fd/save']) {
      const res=await server.mf.dispatchFetch(bindings.APP_ORIGIN+route,{method:'POST',headers,body:JSON.stringify(mutation)});
      assert.equal(res.status,403);
    }
  }
  assert.equal((await db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n,0);
  passed('production Sites principal accepts only configured-owner page entry; APIs, frames, subresources and mutations retain origin/CSRF checks');
  const work=await newWork(c);const first=await save(c,work);assert.equal(first.status,200);
  const fresh=await client(server,{sites:true,entryHeaders:navigation('none')});
  assert.deepEqual((await fresh.request('/api/work/'+work.id)).data.saved,first.data.saved);
  assert.equal((await save(c,work)).data.saved.revision,1);
  const competitor=await edit(c,first.data.saved,'First successor');
  const stale=await edit(c,first.data.saved,'Stale successor');
  const saved=(await save(c,competitor)).data.saved;
  assert.equal((await save(c,stale)).status,409);
  assert.equal((await c.request('/api/work/'+work.id)).data.saved.fingerprint,saved.fingerprint);
  assert.equal((await c.request('/api/work/'+work.id+'/export')).data.revisions.length,2);
  assert.equal((await c.request('/api/work/'+work.id+'/erase',{expected:headBinding(saved),confirm:'erase-whole-work'})).status,200);
  assert.equal((await save(c,work)).status,410);
  assert.equal((await db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n,0);
  assert.equal(await count(server),1);assert.equal(server.externalRequests(),0);
  const diagnostics=warnings.filter(w=>w.includes('"event":"web_planning_entry_refused"')).map(w=>JSON.parse(w.slice(w.indexOf('{'),w.lastIndexOf('}')+1)));
  const reasons=new Set(['configuration_origin','configuration','request_origin','origin_header','fetch_metadata',
    'untrusted_transport_or_local_identity','identity_absent','identity_invalid','owner_mismatch','ingress_disabled','schema','mapping_mismatch']);
  for(const d of diagnostics) {assert.deepEqual(Object.keys(d).sort(),['event','reason']);assert(reasons.has(d.reason));}
  for(const reason of reasons)assert(diagnostics.some(d=>d.reason===reason),'Worker emitted bounded refusal classification: '+reason);
  for(const value of [server.env.OWNER_EMAIL,server.env.REQUEST_SECRET,server.env.WORKSPACE_ID,c.csrf,c.cookies])
    assert(!warnings.join('\n').includes(value),'Diagnostics exclude private material');
  passed('real Worker refusal diagnostics contain only fixed event/reason classifications, no private values');
  passed('official server/index.js executes in workerd using generated compatibility config: authenticated save/reopen/replay/conflict/export/erase');
}
