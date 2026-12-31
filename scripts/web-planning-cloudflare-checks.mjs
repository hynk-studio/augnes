import assert from 'node:assert/strict';
import { checkRecipientSignIn } from './web-planning-recipient-signin-checks.mjs';
import { checkProductionParticipant } from './web-planning-participation-checks.mjs';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { buildCloudflarePlanning, webRoot } from './build-web-planning.mjs';
import { accessSimulation, dispatchNavigation } from './web-planning-local-runtime.mjs';
import { headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { runCanonicalChild, canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';

export async function checkSharedHomeIngress(server,passed) {
 const publicBindings={...server.env,PROJECT_ENTRY_MODE:'admitted-private-v1',PROJECT_ADMITTED_EMAILS:'[]',PUBLIC_SUCCESSION_MODE:'verified-email-home-v1'};
 await server.setOptions({bindings:publicBindings,access:{aud:accessSimulation.aud,identity:{email:'fresh-visitor@example.test'}}});
 const firstVisit=await dispatchNavigation(server,server.origin+'/',{headers:{'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'}});
 assert.equal(firstVisit.status,200);assert.match(await firstVisit.text(),/No work has been shared/);
 assert.equal((await server.mf.dispatchFetch(server.origin+'/api/projects')).status,403);
 assert.equal((await server.db.prepare('SELECT count(*) n FROM web_planning_workspace').first()).n,0,'first verified visitor cannot claim an empty workspace');
 await server.setOptions({access:undefined});
 assert.equal((await server.mf.dispatchFetch(server.origin+'/api/shared-work',{headers:{'Cf-Access-Authenticated-User-Email':'fresh-visitor@example.test'}})).status,403);
 await server.setOptions({bindings:server.env,access:accessSimulation});
 passed('direct Worker: verified first visitor reaches an empty shared-work home, with no private authority or workspace creation');
}

export async function checkCloudflarePlanning({root,start,client,newWork,save,edit,passed,open}) {
 const artifact=path.join(root,'direct-artifact');await buildCloudflarePlanning(artifact);
 const code=await readFile(path.join(artifact,'worker.js'),'utf8'),runtimeConfig=JSON.parse(await readFile(path.join(artifact,'wrangler.json'),'utf8'));
 const directWorker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
 const require=createRequire(path.join(webRoot,'package.json'));
 const {packages}=require('./package-lock.json');
 const wranglerRequire=createRequire(require.resolve('wrangler'));
 for(const [consumer,name] of [[require,'wrangler'],[wranglerRequire,'miniflare']]){
   const manifest=consumer.resolve(name+'/package.json');
   const location=path.relative(webRoot,path.dirname(manifest)).split(path.sep).join('/');
   assert.equal(consumer(manifest).version,packages[location].version,location);
 }
 assert.equal(runtimeConfig.assets,undefined);assert.equal(runtimeConfig.access,undefined);assert.equal(runtimeConfig.vars,undefined);
 assert.equal(runtimeConfig.preview_urls,false);assert.equal(runtimeConfig.workers_dev,false);assert.equal(runtimeConfig.no_bundle,true);assert.equal(runtimeConfig.main,'worker.js');
 assert.equal(runtimeConfig.d1_databases[0].database_id,'00000000-0000-4000-8000-000000000000');
 assert.deepEqual((await readdir(artifact,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(e=>path.relative(artifact,path.join(e.parentPath,e.name))).sort(),
   ['migrations/0000_web_planning.sql','migrations/0001_schema_version.sql','migrations/0002_revision_files.sql','migrations/0003_cumulative_history.sql','migrations/0004_complete_exchange_files.sql','migrations/0005_return_destination.sql','migrations/0006_request_participation.sql','migrations/0007_independent_projects.sql','migrations/0008_work_continuation.sql','migrations/0009_public_requests.sql','migrations/0010_request_applications.sql','migrations/0011_received_work.sql','migrations/0012_read_only_sharing.sql','migrations/0013_beta_authors.sql','migrations/0014_return_reassessment_evidence.sql','migrations/0015_public_project_directory.sql','migrations/0016_first_contributor_requests.sql','migrations/0017_agent_offer_interest.sql','migrations/0018_return_publication.sql','migrations/0019_beta_second_project.sql','migrations/0020_mcp_connection.sql','migrations/0021_retained_file_inventory.sql','migrations/0022_beta_lifecycle.sql','migrations/0023_agent_connection.sql','migrations/0024_agent_intake.sql','migrations/0025_agent_research.sql','migrations/0026_agent_owner.sql','migrations/0027_agent_control.sql','migrations/0028_agent_succession.sql','migrations/0029_private_conversations.sql','migrations/0030_news_watch_links.sql','worker.js','wrangler.json']);
 for(const sql of ['0000_web_planning.sql','0001_schema_version.sql','0002_revision_files.sql','0003_cumulative_history.sql','0004_complete_exchange_files.sql','0005_return_destination.sql','0006_request_participation.sql','0007_independent_projects.sql','0008_work_continuation.sql','0009_public_requests.sql','0010_request_applications.sql','0011_received_work.sql','0012_read_only_sharing.sql','0013_beta_authors.sql','0014_return_reassessment_evidence.sql','0015_public_project_directory.sql','0016_first_contributor_requests.sql','0017_agent_offer_interest.sql','0018_return_publication.sql','0019_beta_second_project.sql','0020_mcp_connection.sql','0021_retained_file_inventory.sql','0022_beta_lifecycle.sql','0023_agent_connection.sql','0024_agent_intake.sql','0025_agent_research.sql','0026_agent_owner.sql','0027_agent_control.sql','0028_agent_succession.sql','0029_private_conversations.sql','0030_news_watch_links.sql'])assert.equal(await readFile(path.join(artifact,'migrations',sql),'utf8'),await readFile(path.join(webRoot,'drizzle',sql),'utf8'));
 for(const forbidden of ['LOCAL_SESSION','/_local/login','web_planning_local=','synthetic-owner@example.test','web-planning-artifact-secret-sentinel',
   'MF-Original-URL','local_dispatch_only','sitesPrincipal','get("oai-authenticated-user-email")','getUserEmail','better-sqlite3'])assert(!code.includes(forbidden),forbidden);
 const dryRun=await runCanonicalChild({suite:'web-planning',label:'direct-build-dry-run',command:process.execPath,
   args:[path.join(path.dirname(require.resolve('wrangler/package.json')),'bin/wrangler.js'),'deploy','--dry-run','--config',path.join(artifact,'wrangler.json'),'--outdir',path.join(root,'direct-dry-run')],cwd:webRoot,
   env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_WRITE_LOGS:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false'},timeoutMs:30000});
 const failure=canonicalChildAcceptanceFailure(dryRun,{requireNaturalExit:true});if(failure)throw new Error(failure);
 passed('direct artifact: actual pinned Wrangler dry-run, no assets router, preview disabled, no fixture/real bindings; shipped SQL bytes retained');
 const options={direct:true,code,runtimeConfig,migrationsFolder:path.join(artifact,'migrations')};
 let server=await start('direct',options);
 const count=async s=>(await s.db.prepare('SELECT count(*) n FROM web_planning_workspace').first()).n;
 assert.equal(await count(server),0);
 assert.deepEqual((await server.db.prepare('SELECT name FROM d1_migrations ORDER BY id').all()).results.map(r=>r.name),['0000_web_planning.sql','0001_schema_version.sql','0002_revision_files.sql','0003_cumulative_history.sql','0004_complete_exchange_files.sql','0005_return_destination.sql','0006_request_participation.sql','0007_independent_projects.sql','0008_work_continuation.sql','0009_public_requests.sql','0010_request_applications.sql','0011_received_work.sql','0012_read_only_sharing.sql','0013_beta_authors.sql','0014_return_reassessment_evidence.sql','0015_public_project_directory.sql','0016_first_contributor_requests.sql','0017_agent_offer_interest.sql','0018_return_publication.sql','0019_beta_second_project.sql','0020_mcp_connection.sql','0021_retained_file_inventory.sql','0022_beta_lifecycle.sql','0023_agent_connection.sql','0024_agent_intake.sql','0025_agent_research.sql','0026_agent_owner.sql','0027_agent_control.sql','0028_agent_succession.sql','0029_private_conversations.sql','0030_news_watch_links.sql']);
 assert.equal(await server.db.prepare("SELECT name FROM sqlite_master WHERE name='__drizzle_migrations'").first(),null);
 const spoof={'oai-authenticated-user-email':server.env.OWNER_EMAIL,'Cf-Access-Authenticated-User-Email':server.env.OWNER_EMAIL,'Cf-Access-Jwt-Assertion':'forged','cookie':'web_planning_local=forged'};
 // Reconfigure the same disposable workerd to exercise the official Access
 // simulation boundary. No test identity is passed to the application handler.
 const valid={access:accessSimulation,bindings:server.env};
 for(const access of [undefined,{aud:'b'.repeat(64),identity:accessSimulation.identity},{aud:accessSimulation.aud},
   {...accessSimulation,identity:{email:'outsider@example.test'}},{...accessSimulation,identity:{email:'invalid'}},
   {...accessSimulation,identity:{email:['synthetic-owner@example.test']}}]) {
   await server.setOptions({...valid,access});
   for(const url of ['/','/client.js','/style.css','/api/works','/_local/login','/?setup=1','/api/work/155448c4-983f-4e32-83c5-6d340db5d4fd/export'])
     assert.equal((await server.mf.dispatchFetch(server.origin+url,{headers:spoof})).status,403,url);
   assert.equal(await count(server),0);
 }
 await server.setOptions(valid);
 for(const [url,headers,method] of [[server.origin+'/?setup=1',{},'GET'],[server.origin+'/',{},'POST'],[server.origin+'/api/works',{},'GET'],
   [server.origin+'/',{origin:'https://other.example'},'GET'],[server.origin+'/',{'x-web-planning-local-owner':'true'},'GET'],
   ['http://127.0.0.1:'+new URL(server.origin).port+'/',{},'GET'],[server.origin+'/',{'sec-fetch-site':'cross-site'},'GET']]) {
   assert.equal((await server.mf.dispatchFetch(url,{headers,method})).status,403);assert.equal(await count(server),0);
 }
 const noDB={...server.env,DB:{prepare(){throw new Error('identity_must_precede_storage');}}};
 for(const ctx of [{},{access:{aud:accessSimulation.aud,async getIdentity(){throw new Error('private identity payload');}}},
   {access:{aud:accessSimulation.aud,async getIdentity(){return null;}}}])
   assert.equal((await directWorker.fetch(new Request(server.origin+'/'),noDB,ctx)).status,403);
 const identity={access:{aud:accessSimulation.aud,async getIdentity(){return accessSimulation.identity;}}};
 for(const audience of ['',undefined,'not-an-audience','b'.repeat(64)])assert.equal((await directWorker.fetch(new Request(server.origin+'/'),{...noDB,ACCESS_AUDIENCE:audience},identity)).status,403);
 await checkSharedHomeIngress(server,passed);
 const pages=await Promise.all(Array.from({length:8},()=>dispatchNavigation(server,server.origin+'/',{headers:{'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'}})));
 assert(pages.every(r=>r.status===200));assert.equal(await count(server),1);
 assert.match(await pages[0].text(),/href="\/cdn-cgi\/access\/logout"/);
 let c=await client(server);let w=await newWork(c);let target=(await save(c,w)).data.saved;
 const originalEnv=server.env;
 await server.setOptions({...valid,bindings:{...originalEnv,WORKSPACE_ID:crypto.randomUUID()}});
 assert.equal((await server.mf.dispatchFetch(server.origin+'/')).status,403);assert.equal(await count(server),1);
 await server.setOptions(valid);
 passed('actual ctx.access audience/owner/missing identity refusals, lookup failure, no header/fixture fallback, navigation-only concurrent bootstrap and no rebinding');
 const op=(id,action,input)=>c.request('/api/work/'+id+'/'+action,input);
 const bp=(await op(w.id,'branch-preview',{expected:headBinding(target),intent:{reason:'Consider a quieter room independently.'}})).data;
 const commit=p=>op(p.work_id,'relation-save',{ticket:p.ticket,intent:p.intent});
 let branch=(await commit(bp)).data.saved;
 target=(await save(c,await edit(c,target,'Original direction revised independently'))).data.saved;
 const change=await edit(c,branch,'Measure the evening room');
 change.input.notes=[
   {text:'Only Tuesday evenings were measured.',source:'Synthetic condition',observed_at:null,provenance:'user_declaration',label:'Deferred item / revisit condition'},
   {text:'Tuesday noise was low under that condition.',source:'Synthetic observation',observed_at:null,provenance:'user_declaration',label:'Changed assumption / user correction'},
   {text:'Choose it for every event.',source:'Synthetic recommendation',observed_at:null,provenance:'derived_interpretation',label:'New candidate'}];
 change.input.material_edits=[{dependencies:[],adapts:null},{dependencies:[0],adapts:null},{dependencies:[0,1],adapts:null}];
 branch=(await save(c,change)).data.saved;
 const comparison=await op(w.id,'compare',{expected:headBinding(target),source:reference(branch)});
 assert.equal(comparison.status,200);assert.equal(comparison.data.baseline.revision,1);
 const recommendation=branch.sources.find(s=>s.bounded_summary==='Choose it for every event.').source_ref;
 const condition=branch.sources.find(s=>s.bounded_summary==='Only Tuesday evenings were measured.').source_ref;
 const intent={source:reference(branch),dispositions:branch.sources.map(s=>({source_ref:s.source_ref,disposition:s.source_ref===recommendation?'declined':'incorporated',rationale:s.source_ref===recommendation?'Weekend conditions remain unknown.':''})),rationale:'Keep the qualified observation only.',next_question:'Measure weekends next.'};
 const incomplete={...intent,dispositions:intent.dispositions.map(d=>d.source_ref===condition?{...d,disposition:'not_selected'}:d)};
 assert.equal((await op(w.id,'incorporation-preview',{expected:headBinding(target),intent:incomplete})).data.error,'required_material_missing');
 const prepared=await op(w.id,'incorporation-preview',{expected:headBinding(target),intent});assert.equal(prepared.status,200,JSON.stringify(prepared.data));const preview=prepared.data;
 assert.equal((await op(w.id,'relation-resolve',{ticket:preview.ticket,intent:preview.intent})).data.outcome,'unknown');
 target=(await commit(preview)).data.saved;
 assert.equal((await commit(preview)).data.saved.fingerprint,target.fingerprint);
 assert.equal((await op(w.id,'relation-resolve',{ticket:preview.ticket,intent:preview.intent})).data.saved.fingerprint,target.fingerprint);
 assert.equal((await c.request('/api/work/'+branch.work_id)).data.saved.fingerprint,branch.fingerprint);
 assert(!target.sources.some(s=>s.bounded_summary==='Choose it for every event.'));
 const exported=(await c.request('/api/work/'+w.id+'/export')).data;
 await server.close();open.splice(open.indexOf(server),1);
 server=await start('direct',{...options,bindings:originalEnv,port:Number(new URL(originalEnv.APP_ORIGIN).port)});c=await client(server);
 assert.deepEqual((await c.request('/api/work/'+w.id+'/export')).data,exported);
 const context=await op(w.id,'context',{expected:headBinding(target)});
 assert.equal(context.status,200);assert.match(context.data,/Only Tuesday evenings/);assert.match(context.data,/declined/);assert.match(context.data,/Measure weekends next/);
 assert.equal((await op(w.id,'context',{expected:headBinding(exported.revisions[0])})).status,409);
 for(const action of ['branch-preview','compare','incorporation-preview','relation-save','relation-resolve','erase']) {
   assert.equal((await op(w.id,action,{workspace_id:crypto.randomUUID()})).status,403);
   assert.equal((await c.request('/api/work/'+w.id+'/'+action,{}, {'x-csrf-token':'wrong'})).status,403);
   assert.equal((await c.request('/api/work/'+w.id+'/'+action,{}, {origin:'https://other.example'})).status,403);
 }
 assert.equal((await op(w.id,'erase',{expected:headBinding(target),confirm:'erase-whole-work'})).status,200);
 assert.equal((await commit(preview)).status,410);assert.equal((await c.request('/api/work/'+branch.work_id)).status,200);
 await assert.rejects(server.db.prepare('DELETE FROM web_planning_workspace').run(),/FOREIGN KEY/);assert.equal(await count(server),1);
 passed('direct Worker complete branch/comparison/qualified incorporation, exact replay/unknown resolution, restart/fresh read/export, CSRF/scope/origin, erasure and persistent mapping integrity');
 await checkProductionParticipant({server,owner:c,newWork,save,passed,accessSimulation});
 await checkRecipientSignIn({server,root,passed});
 await server.close();open.splice(open.indexOf(server),1);
}
