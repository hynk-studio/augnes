import { webD1Revisions } from './web-planning-d1-inputs.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { assertHistoryBudget, canonical, canonicalBytes, exportWork, headBinding, HISTORY_READ_BYTES, HISTORY_READ_ROWS, makeRevision, normalizePayload, reference } from '../apps/web_planning/src/contract.ts';
import { boundedDatabase, listWork, readNoteHistory, readWork } from '../apps/web_planning/src/store.ts';
import { fixtureScope } from './web-planning-local-runtime.mjs';
import { bundleWebPlanning } from './build-web-planning.mjs';
import { predecessorCode } from './web-planning-branch-checks.mjs';
import { planningDraft, selectHistoricalNote } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { selectWebExport } from '../lib/vnext/web-export-admission.ts';
import { digest } from '../apps/augnes_apps/scripts/web-file-client.mjs';
import { capacityNotes } from './web-planning-capacity-fixture.mjs';

export async function checkRetainedNotes({c,passed}) {
 const notes=capacityNotes(fixtureScope), initial={definition,notes,material_edits:notes.map(()=>({adapts:null,dependencies:[]})),files:[{name:'minutes.txt',role:'source',data:Buffer.from('Meeting minutes').toString('base64')}]};
 const created=(await c.request('/api/drafts',initial)).data, path='/api/work/'+created.work_id;
 async function post(action,body){const r=await c.request(path+'/'+action,body);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
 async function prepare(head,draft){return {...draft,...await post('ticket',{...draft,expected:headBinding(head)})};}
 async function commit(head,draft){return (await post('save',await prepare(head,draft))).saved;}
 const first=(await post('save',{...initial,ticket:created.ticket})).saved;
 assert.equal(canonicalBytes(first.sources),11947);
 const original=first.sources.find(s=>s.compatibility_source_ref.external_id===notes[0].source);
 const shorter={...notes[0],text:'Confirm the accessible entrance with the host before announcing the route.',provenance:'derived_interpretation'};
 const condition={...notes[0],text:'The venue has not confirmed the route.',source:'Planning call'};
 const second=await commit(first,{...planningDraft(first),notes:[shorter,condition],material_edits:[{adapts:original.source_ref,dependencies:[1]},{adapts:null,dependencies:[]}]});
 const ref=second.sources.find(s=>s.bounded_summary===shorter.text).source_ref;
 const continuation={...condition,text:'The invitation is now ready for a route check.',source:'Current editor'};
 const third=await commit(second,{...planningDraft(second),definition:{...definition,goal:'Finish the public invitation'},notes:[continuation],material_edits:[{adapts:null,dependencies:[]}]});
 // A pending file request makes a new head. Reading notes must not consume it.
 const bytes=Buffer.from('Is the entrance open?');
 const request=await post('exchanges/save',{expected:headBinding(third),request_key:randomUUID(),kind:'request',basis:null,message:'Verify the entrance.',next_action:'',files:[{name:'entrance.txt',media_type:'text/plain',bytes:bytes.length,digest:digest(bytes),data:bytes.toString('base64')}]});
 const snapshot=(await c.request(path+'/history')).data.revisions, exchange=snapshot.at(-1);
 assert.equal(request.item.ref.fingerprint,exchange.fingerprint);
 assert.deepEqual(snapshot.map(r=>r.revision),[1,2,3,4]);assert(!JSON.stringify(snapshot).includes(bytes.toString('base64')));
 const base=planningDraft(exchange);base.definition.non_goals=['Keep the unrelated unsaved invitation edit'];
 const noteHistory=(await c.request(path+'/history?view=notes')).data.revisions;
 assert.deepEqual(noteHistory.map(r=>r.fingerprint),snapshot.map(r=>r.fingerprint));
 assert(noteHistory.every(r=>!('files' in r)&&!('exchange' in r)));
 const draft=selectHistoricalNote(base,exchange,noteHistory[1],ref);
 assert.equal(base.notes.length,1);assert.equal(draft.notes.length,3);
 const added=draft.material_edits.findIndex(m=>m.historical?.source_ref===ref);
 const historical=draft.material_edits[added].historical;
 const inspect=async d=>(await post('capacity',{expected:headBinding(exchange),check_id:randomUUID(),definition:d.definition,notes:d.notes,material_edits:d.material_edits}));
 const fit=await inspect(draft);assert(fit.fits);assert.equal(fit.selection.limit,12000);
 const refused=async (d,code)=>assert.equal((await c.request(path+'/ticket',{expected:headBinding(exchange),...d})).data.error,code);
 for(const alter of [{work_id:randomUUID()},{fingerprint:first.fingerprint},{revision:exchange.revision+1},{source_ref:'sha256:'+'a'.repeat(64)}]){
   const d=structuredClone(draft);Object.assign(d.material_edits[added].historical,alter);await refused(d,'historical_note_unavailable');
 }
 const forged=structuredClone(draft);forged.notes[added].text='No longer qualified';await refused(forged,'historical_note_mismatch');
 const missing=structuredClone(draft);missing.material_edits[added].dependencies=[];await refused(missing,'required_material_missing');
 assert.equal((await c.request(path+'/ticket',{...draft,expected:headBinding(exchange),project_id:randomUUID()})).status,403);
 assert.equal((await c.request(path+'/history?view=notes',undefined,{cookie:''})).status,403);
 assert.equal((await c.request('/api/work/'+randomUUID()+'/history?view=notes')).status,404);
 const adapt=selectHistoricalNote(base,exchange,second,ref,'Hold the route paragraph until the venue confirms an accessible entrance.');
 const badAuthor=structuredClone(adapt);badAuthor.notes[1].source=shorter.source;await refused(badAuthor,'historical_adaptation_required');
 const stale=await prepare(exchange,adapt),pending=await prepare(exchange,draft);
 const fifth=(await post('save',pending)).saved;
 assert.deepEqual((await post('resolve',pending)).saved,fifth);assert((await post('save',pending)).replayed);
 assert.equal((await c.request(path+'/save',stale)).data.error,'conflict');
 assert.equal((await post('resolve',stale)).outcome,'unknown');
 assert.deepEqual(fifth.definition,draft.definition);assert.deepEqual(fifth.files,first.files);
 const copied=fifth.sources.find(s=>s.source_ref===ref);
 assert.deepEqual(copied,second.sources.find(s=>s.source_ref===ref));
 assert.deepEqual(fifth.relations.materials.find(m=>m.source_ref===ref).from,historical);
 assert.equal(second.relations.materials.find(m=>m.source_ref===ref).from.source_ref,original.source_ref);
 const identical=selectHistoricalNote(planningDraft(fifth),fifth,second,ref);
 assert.deepEqual(identical,planningDraft(fifth));assert((await post('save',await prepare(fifth,identical))).noop);
 const finalDraft=selectHistoricalNote(identical,fifth,second,ref,adapt.notes[1].text);
 const sixth=await commit(fifth,finalDraft);
 const derived=sixth.sources.find(s=>s.bounded_summary===adapt.notes[1].text);
 assert.equal(derived.trust_class,'derived_interpretation');assert.equal(derived.compatibility_source_ref.external_id,fixtureScope.author_ref);
 assert.deepEqual(sixth.relations.materials.find(m=>m.source_ref===derived.source_ref).from,historical);
 const list=(await c.request(path+'/exchanges')).data;assert.equal(list.items.length,1);assert.equal(list.items[0].ref.revision,4);
 const recovery=(await c.request(path+'/export')).data;
 assert.deepEqual(recovery.revisions.slice(0,4),snapshot);
 assert.deepEqual(recovery.revisions.at(-1),sixth);
 assert(selectWebExport(recovery,{export_fingerprint:recovery.fingerprint,...reference(sixth)},[sixth.files[0]]));
 const reading=(await c.request(path+'/reading-export')).data;assert(reading.includes(derived.bounded_summary)&&reading.includes(historical.fingerprint));
 // The same note occurs in r2 and r5. Choosing one occurrence cannot replace
 // the other on replay, even though the displayed excerpt is byte-identical.
 const seventh=await commit(sixth,{...planningDraft(sixth),notes:[continuation],material_edits:[{adapts:null,dependencies:[]}]});
 const earlier=selectHistoricalNote(planningDraft(seventh),seventh,second,ref);
 const later=selectHistoricalNote(planningDraft(seventh),seventh,fifth,ref);
 assert.deepEqual(earlier.notes,later.notes);
 const ticket=await prepare(seventh,later);
 assert.equal((await c.request(path+'/save',{...earlier,ticket:ticket.ticket})).data.error,'altered_replay');
 const dupe={...later,notes:[...later.notes,earlier.notes[1]],material_edits:[...later.material_edits,earlier.material_edits[1]]};
 assert.equal((await c.request(path+'/ticket',{...dupe,expected:headBinding(seventh)})).data.error,'duplicate_material_conflict');
 const eighth=(await post('save',ticket)).saved;
 const reused=eighth.relations.materials.find(m=>m.source_ref===ref);
 assert.equal(reused.from.revision,5);assert.deepEqual(fifth.relations.materials.find(m=>m.source_ref===ref).from,historical);
 const reply=await post('exchanges/save',{expected:headBinding(eighth),request_key:randomUUID(),kind:'return',basis:request.item.ref,message:'Entrance checked.',next_action:'Update the invitation.',files:[{name:'entrance.txt',media_type:'text/plain',bytes:bytes.length,digest:digest(bytes),data:bytes.toString('base64')}]});
 assert.deepEqual(reply.item.basis,request.item.ref);assert.deepEqual((await c.request(path)).data.saved.relations,eighth.relations);
 console.log(JSON.stringify({retained_note_journey:{initial_selected_bytes:canonicalBytes(first.sources),replacement_bytes:canonicalBytes(third.sources),reselected_bytes:fit.selection.used,follow_up_bytes:canonicalBytes(sixth.sources),retained_origin_revision:2,prior_adaptation_revision:1,save_base:4,unchanged_revision:5,adapted_revision:6,unanswered_file_requests:1}}));
 passed('retained notes: earlier adaptation and conditions; unchanged copy, authored interpretation, draft preservation, scope, stale/replay, export and native selection');
 // Restoring an interpretation verifies the occurrence the editor read,
 // even if a different occurrence would reproduce identical saved material.
 const ninth=(await c.request(path)).data.saved;
 const restore=(head,source)=>{
   const d=selectHistoricalNote(planningDraft(head),head,source,derived.source_ref);
   d.material_edits.find(m=>m.historical?.source_ref===derived.source_ref).mode='restore';
   return d;
 };
 const proposal=restore(ninth,sixth),row=proposal.material_edits.findIndex(m=>m.mode==='restore');
 const check=async(d,code)=>{
   const {definition,notes,material_edits}=d,expected=headBinding(ninth);
   const capacity=await post('capacity',{expected,check_id:randomUUID(),definition,notes,material_edits});
   assert(!capacity.fits&&capacity.issues.some(i=>i.code===code),JSON.stringify(capacity.issues));
   assert.equal((await c.request(path+'/ticket',{...d,expected})).data.error,code);
 };
 const other=proposal.notes.findIndex(n=>n.text===continuation.text);
 assert(other>=0&&!proposal.material_edits[row].dependencies.includes(other));
 for(const dependencies of [[],[other],[other,...proposal.material_edits[row].dependencies]]){
   const d=structuredClone(proposal);d.material_edits[row].dependencies=dependencies;
   await check(d,'inherited_dependencies_changed');
 }
 const changed=structuredClone(proposal);changed.notes[row].text='Changed wording';
 await check(changed,'historical_note_mismatch');
 for(const replacement of [{work_id:randomUUID()},{fingerprint:second.fingerprint}]){
   const d=structuredClone(proposal);Object.assign(d.material_edits[row].historical,replacement);
   await check(d,'historical_note_unavailable');
 }
 const unbound=await post('ticket',{expected:headBinding(ninth)});
 assert.equal((await c.request(path+'/save',{...proposal,...unbound})).data.error,'bound_selection_ticket_required');
 const restored=await commit(ninth,proposal);
 assert.deepEqual(restored.relations.materials.find(m=>m.source_ref===derived.source_ref),sixth.relations.materials.find(m=>m.source_ref===derived.source_ref));
 assert.equal((await c.request(path+'/ticket',{...proposal,expected:headBinding(restored)})).data.error,'historical_selection_conflict');
 const dropped=await commit(restored,planningDraft(ninth));
 const repeat=await prepare(dropped,restore(dropped,restored));
 const different={...restore(dropped,sixth),ticket:repeat.ticket};
 assert.equal((await c.request(path+'/save',different)).data.error,'altered_replay');
 const last=(await post('save',repeat)).saved;
 assert.equal((await c.request(path+'/resolve',different)).data.error,'altered_replay');
 assert.deepEqual((await post('resolve',repeat)).saved,last);
 assert.deepEqual((await post('save',repeat)).saved,last);
 assert.deepEqual((await c.request(path+'/export')).data.revisions.at(-1),last);
 passed('restored interpretations bind one local occurrence, exact content and conditions through capacity, save, replay and export');
}

// Test-only clock; production keeps its ordinary clock and 24-hour seals.
export function advancedClock(code,days=4){return `const OriginalDate=Date;globalThis.Date=class extends OriginalDate{constructor(...args){super(...(args.length?args:[OriginalDate.now()+${days*86400000}]));}static now(){return OriginalDate.now()+${days*86400000};}};\n`+code;}
const predecessor=webD1Revisions.cumulativeHistory;
const definition={goal:'Retain a qualified cumulative plan',success_criteria:['Read exact saved context'],non_goals:['No execution authority']};
const scope={workspace_id:fixtureScope.workspace_id,project_id:fixtureScope.project_id};
const unchanged=async server=>{
 const result={};for(const table of ['web_planning_revision','web_planning_file','web_planning_workspace','web_planning_erased'])
   result[table]=(await server.db.prepare(`SELECT ${table==='web_planning_workspace'?'singleton,workspace_id,project_id,author_ref,owner_login_hash':'*'} FROM ${table} ORDER BY 1,2,3`).all()).results;
 return result;
};
// Canonical constructed history, distinctly labelled; no claim that these
// rows came from human actions. The normal-writer crossing is tested separately.
function prefix(count,payload=normalizePayload(fixtureScope,definition,[]),id=randomUUID()){
 const rows=[];for(let i=0;i<count;i++)rows.push(makeRevision(fixtureScope,id,headBinding(rows.at(-1)),randomUUID(),payload,'2026-09-20T00:00:00.000Z'));
 return rows;
}
async function seed(db,chain){
 for(let i=0;i<chain.length;i+=128)await db.prepare(`INSERT INTO web_planning_revision
   SELECT json_extract(value,'$.workspace_id'),json_extract(value,'$.project_id'),json_extract(value,'$.work_id'),
   json_extract(value,'$.revision'),json_extract(value,'$.fingerprint'),json_extract(value,'$.request_key'),
   json_extract(value,'$.request_fingerprint'),value FROM json_each(?)`).bind(canonical(chain.slice(i,i+128))).run();
}
function observe(db,transform=value=>value,events=[]){
 const wrap=(s,sql)=>({bind(...v){return wrap(s.bind(...v),sql);},async all(){const value=await s.all();events.push({sql,rows:value.results.length});return transform(value,sql);},first(){events.push({sql});return s.first();},run(){events.push({sql});return s.run();}});
 return {prepare(sql){return wrap(db.prepare(sql),sql);},batch:db.batch.bind(db)};
}
async function savedCapacity(c,chain,proposal=planningDraft(chain.at(-1))) {
 const head=chain.at(-1),{definition,notes,material_edits}=proposal;
 const check=await c.request('/api/work/'+head.work_id+'/capacity',{expected:headBinding(head),check_id:randomUUID(),definition,notes,material_edits});
 assert.equal(check.status,200);assert.equal(check.data.fits,true);
 const size=canonicalBytes(chain),{rows,envelope_bytes}=check.data.history;
 assert.deepEqual(rows,{used:chain.length,limit:HISTORY_READ_ROWS,remaining:HISTORY_READ_ROWS-chain.length});
 assert.deepEqual(envelope_bytes,{used:size,limit:HISTORY_READ_BYTES,remaining:HISTORY_READ_BYTES-size});
 return check.data.history;
}

// Build a synthetic prefix and reselect revision 1 with a real last save.
export async function checkRowCapacity({server,client,c,passed}) {
 const note={text:'Confirm the venue has step-free access. 🌿',source:'Venue review',label:'Next check',provenance:'user_declaration',observed_at:null};
 const full=prefix(1,normalizePayload(fixtureScope,definition,[note])),first=full[0],id=first.work_id;
 const base=normalizePayload(fixtureScope,definition,[]);
 while(full.length<HISTORY_READ_ROWS-1)full.push(makeRevision(fixtureScope,id,headBinding(full.at(-1)),randomUUID(),base,first.recorded_at));
 await seed(server.db,full);
 const path='/api/work/'+id,prior=full.at(-1),ref=first.sources[0].source_ref;
 const draft=selectHistoricalNote(planningDraft(prior),prior,first,ref);
 draft.files=[{name:'venue.txt',role:'source',data:Buffer.from('Source for the pending check').toString('base64')}];
 assert.equal((await savedCapacity(c,full,draft)).rows.remaining,1);
 const commit=async(head,input)=>{
   const prepared=await c.request(path+'/ticket',{expected:headBinding(head),...input});
   assert.equal(prepared.status,200);
   return c.request(path+'/save',{ticket:prepared.data.ticket,...input});
 };
 const last=await commit(prior,draft);assert.equal(last.status,200);
 const head=last.data.saved;full.push(head);assertHistoryBudget(full);
 assert.equal((await savedCapacity(c,full)).rows.remaining,0);
 const before=(await c.request(path+'/export')).data;
 assert.deepEqual(before.revisions,full);assert.equal(before.files[0].data,draft.files[0].data);
 assert((await commit(head,planningDraft(head))).data.noop);
 const changed=planningDraft(head);changed.definition.goal='Over row operation budget';
 assert.equal((await commit(head,changed)).data.error,'history_read_budget_exceeded');
 const fresh=await client(server),reopened=(await fresh.request(path)).data;
 assert.deepEqual(reopened.saved.relations.materials[0].from,{...reference(first),source_ref:ref});
 assert.deepEqual(reopened.resume.next_steps[0].basis,reference(head));assert.equal(reopened.resume.next_steps[0].text,note.text);
 assert.deepEqual((await fresh.request(path+'/history')).data.revisions,full);
 const preview=(await fresh.request(path+'/branch-preview',{expected:headBinding(head),intent:{reason:'Explore the venue access question separately'}})).data;
 const branch=(await fresh.request('/api/work/'+preview.work_id+'/relation-save',{ticket:preview.ticket,intent:preview.intent})).data.saved;
 assert.deepEqual(branch.relations.origin.source,reference(head));assert.deepEqual(branch.sources,head.sources);assert.deepEqual(branch.files,head.files);
 assert.deepEqual((await fresh.request('/api/work/'+branch.work_id+'/export')).data.files,before.files);
 assert.deepEqual((await fresh.request(path+'/export')).data,before);
 passed('history: final slot, no-op and refused append, fresh revision-1 reference and next check, separate file branch and unchanged complete original export');
 return full;
}
export async function checkCumulativeHistory({start,client,newWork,save,edit,passed,root,open}){
 const close=async s=>{await s.close();open.splice(open.indexOf(s),1);};
 const oldFolder=path.join(root,'schema-two');await mkdir(path.join(oldFolder,'meta'),{recursive:true});
 for(const f of ['0000_web_planning.sql','0001_schema_version.sql','0002_revision_files.sql'])await cp(path.resolve('apps/web_planning/drizzle',f),path.join(oldFolder,f));
 const journal=JSON.parse(await readFile('apps/web_planning/drizzle/meta/_journal.json','utf8'));journal.entries=journal.entries.slice(0,3);
 await writeFile(path.join(oldFolder,'meta/_journal.json'),JSON.stringify(journal));
 const current=(await bundleWebPlanning(path.resolve('scripts/web-planning-local-ingress.ts'))).code;
 for(const direct of [false,true]){
   const name='history-upgrade-'+(direct?'wrangler':'drizzle');
   const oldCode=await predecessorCode(predecessor,direct?'apps/web_planning/src/cloudflare-worker.ts':'scripts/web-planning-local-ingress.ts');
   let server=await start(name,{direct,code:oldCode,migrationsFolder:oldFolder}),c=await client(server);
   const w=await newWork(c,definition,[]);let r=(await save(c,w)).data.saved;
   assert.equal(r.format,'web_planning_revision.v0.1');
   let input=await edit(c,r,'Retain the unresolved qualification');input.input.material_edits=[];
   r=(await save(c,input)).data.saved;assert.equal(r.format,'web_planning_revision.v0.2');
   input=await edit(c,r,'Retain original file bytes');input.input.files=[{name:'qualified.txt',role:'source',data:Buffer.from('Unknown outcome remains unknown.').toString('base64')}];
   r=(await save(c,input)).data.saved;assert.equal(r.format,'web_planning_revision.v0.3');
   for(let n=4;n<=32;n++){input=await edit(c,r,'Normal writer revision '+n);input.input.files=r.files;r=(await save(c,input)).data.saved;assert.equal(r.revision,n);}
   const refused=await edit(c,r,'Normal writer revision 33');refused.input.files=r.files;
   assert.equal((await save(c,refused)).data.error,'history_capacity');
   const doomed=await newWork(c,definition,[]),dead=(await save(c,doomed)).data.saved;
   assert.equal((await c.request('/api/work/'+dead.work_id+'/erase',{expected:headBinding(dead),confirm:'erase-whole-work'})).status,200);
   const before=await unchanged(server),exported=(await c.request('/api/work/'+w.id+'/export')).data;
   if(!direct){
     await server.setOptions({script:current});
     assert.equal((await server.mf.dispatchFetch(server.origin+'/',{headers:{cookie:c.cookies}})).status,503,'new binary refuses schema 2');
     await server.db.batch([server.db.prepare('DROP TABLE web_planning_schema'),server.db.prepare('CREATE TABLE web_planning_schema(version integer PRIMARY KEY)'),server.db.prepare('INSERT INTO web_planning_schema VALUES (4)')]);
     assert.equal((await server.mf.dispatchFetch(server.origin+'/',{headers:{cookie:c.cookies}})).status,503,'a marker-only partial migration cannot admit old revision SQL');
     await server.db.batch([server.db.prepare('DROP TABLE web_planning_schema'),server.db.prepare('CREATE TABLE web_planning_schema(version integer PRIMARY KEY CHECK(version=2))'),server.db.prepare('INSERT INTO web_planning_schema VALUES (2)')]);
     await server.setOptions({script:oldCode});
     // A failed forward migration must roll back its earlier table copy too.
     const broken=path.join(root,'broken-history-migration');await cp(path.resolve('apps/web_planning/drizzle'),broken,{recursive:true});
     const file=path.join(broken,'0003_cumulative_history.sql');await writeFile(file,(await readFile(file,'utf8')).replace('DROP TABLE web_planning_revision_old;','INSERT INTO missing_migration_table VALUES (1);'));
     const options={port:Number(new URL(server.origin).port),bindings:server.env};await close(server);
     await assert.rejects(start(name,{...options,migrationsFolder:broken}));
     server=await start(name,{...options,code:oldCode,initialize:false});c=await client(server);assert.deepEqual(await unchanged(server),before);
   }
   const options={direct,port:Number(new URL(server.origin).port),bindings:server.env};await close(server);
   server=await start(name,options);c=await client(server);
   assert.deepEqual(await unchanged(server),before,'migration copies exact rows, files, mapping and tombstones');
   assert.deepEqual((await c.request('/api/work/'+w.id+'/export')).data,exported);
   assert.deepEqual((await server.db.prepare('PRAGMA foreign_key_check').all()).results,[]);
   await server.setOptions({script:oldCode});assert.equal((await server.mf.dispatchFetch(server.origin+'/',{headers:{cookie:c.cookies}})).status,503,'old binary refuses upgraded schema');
   const newCode=direct?(await bundleWebPlanning(path.resolve('apps/web_planning/src/cloudflare-worker.ts'))).code:current;
   await server.setOptions({script:newCode});c=await client(server);
   input=await edit(c,r,'Same saved work at revision 33');input.input.files=r.files;
   r=(await save(c,input)).data.saved;assert.equal(r.revision,33);
   assert.equal((await c.request('/api/work/'+r.work_id+'/context',{expected:headBinding(r)})).status,200);
   const url=`/api/work/${r.work_id}/files/${r.revision}/${r.fingerprint.slice(7)}/0`;
   assert.equal(await (await server.mf.dispatchFetch(server.origin+url,{headers:{cookie:c.cookies}})).text(),'Unknown outcome remains unknown.');
   const oldCsrf=c,expired=await edit(c,r,'Expired mutation must refuse');expired.input.files=r.files;
   // Real fresh workerd process, same D1 and seals, now four days later.
   const again={...options,code:advancedClock(newCode)};await close(server);server=await start(name,again);c=await client(server);
   assert.equal((await c.request('/api/work/'+r.work_id)).data.saved.fingerprint,r.fingerprint);
   assert.equal((await server.mf.dispatchFetch(server.origin+'/api/drafts',{method:'POST',headers:{cookie:oldCsrf.cookies,origin:server.origin,'content-type':'application/json','x-csrf-token':oldCsrf.csrf},body:JSON.stringify(scope)})).status,403);
   assert.equal((await save(c,expired)).data.error,'save_ticket_expired');
   assert.equal((await c.request('/api/work/'+r.work_id+'/resolve',input.input)).data.saved.fingerprint,r.fingerprint,'original successful request reconciles after expiry');
   const unresolved=(await c.request('/api/work/'+r.work_id+'/resolve',expired.input)).data;
   assert.equal(unresolved.outcome,'unknown');assert.equal(unresolved.ticket_expired,true);
   input=await edit(c,r,'Fresh authorization after four days');input.input.files=r.files;
   r=(await save(c,input)).data.saved;assert.equal(r.revision,34);
   assert.deepEqual((await unchanged(server)).web_planning_revision.filter(v=>v.revision<=32),before.web_planning_revision);
   assert.equal((await save(c,doomed)).data.error,'save_ticket_expired');
   assert.equal((await c.request('/api/work/'+dead.work_id)).status,410);
   await close(server);
   passed(`history: ${direct?'Wrangler':'Drizzle'} nonempty old-writer 32 refusal, mixed v0.1/v0.2/v0.3 exact migration, 33/file/context, fresh workerd +4 days/fresh-auth 34, expired seals and request reconciliation`);
 }
 const server=await start('large-history'),c=await client(server),chain=prefix(260),id=chain[0].work_id;
 await seed(server.db,chain);
 const events=[],store={...fixtureScope,DB:observe(server.db,undefined,events)};
 const began=performance.now();assert.deepEqual(await readWork(store,id),chain);const elapsed=performance.now()-began;
 assert.equal(events.length,1);assert.equal(events[0].rows,261);
 assert.equal((await c.request('/api/work/'+id+'/context',{expected:headBinding(chain.at(-1))})).status,200);
 assert.deepEqual((await c.request('/api/work/'+id+'/history')).data.revisions,chain);
 const exported=(await c.request('/api/work/'+id+'/export')).data;assert.deepEqual(exported,exportWork(chain));
 const restore=await start('large-history-restore'),rc=await client(restore);
 await restore.db.prepare("CREATE TRIGGER fail_later_chunk BEFORE INSERT ON web_planning_revision WHEN NEW.revision=129 BEGIN SELECT RAISE(ABORT,'injected-later-chunk'); END").run();
 assert.equal((await rc.request('/api/reconstruct',{export:exported,confirm:'reconstruct-empty-store'})).status,503);
 assert.equal((await restore.db.prepare('SELECT count(*) n FROM web_planning_revision').first()).n,0);
 await restore.db.prepare('DROP TRIGGER fail_later_chunk').run();
 assert.equal((await rc.request('/api/reconstruct',{export:exported,confirm:'reconstruct-empty-store'})).status,200);
 assert.deepEqual((await rc.request('/api/work/'+id+'/export')).data,exported);
 // The former file URL parser had its own two-digit ceiling. A real initial
 // file save plus a labelled canonical continuation must retain revision 100.
 const fw=await newWork(c,definition,[]);fw.input.files=[{name:'history.txt',role:'source',data:Buffer.from('Exact historical file bytes').toString('base64')}];
 const fileHead=(await save(c,fw)).data.saved,fileChain=[fileHead];
 const filePayload={definition:fileHead.definition,sources:fileHead.sources,files:fileHead.files};
 for(let n=2;n<=130;n++)fileChain.push(makeRevision(fixtureScope,fw.id,headBinding(fileChain.at(-1)),randomUUID(),filePayload,'2026-09-20T00:00:00.000Z'));
 await seed(server.db,fileChain.slice(1));
 const historical=fileChain[99],filePath=`/api/work/${fw.id}/files/100/${historical.fingerprint.slice(7)}/0`;
 assert.equal(await (await server.mf.dispatchFetch(server.origin+filePath,{headers:{cookie:c.cookies}})).text(),'Exact historical file bytes');
 const fi=await edit(c,fileChain.at(-1),'File-bearing ordinary revision 131');fi.input.files=fileHead.files;
 assert.equal((await save(c,fi)).data.saved.revision,131);
 const fileExport=(await c.request('/api/work/'+fw.id+'/export')).data;
 const fileRestore=await start('large-file-history-restore'),fc=await client(fileRestore);
 assert.equal((await fc.request('/api/reconstruct-files',{export:fileExport,confirm:'reconstruct-empty-store'})).status,200);
 assert.deepEqual((await fc.request('/api/work/'+fw.id+'/export')).data,fileExport);await close(fileRestore);
 passed('history: v0.3 canonical continuation retains revision-100 downloads, genuine ordinary revision 131 and complete file reconstruction');
 const earlier=chain.at(-1),left=await edit(c,earlier,'Competing left beyond 260'),right=await edit(c,earlier,'Competing right beyond 260');
 const race=await Promise.all([save(c,left),save(c,right)]);assert.deepEqual(race.map(v=>v.status).sort(),[200,409]);let head=race.find(v=>v.status===200).data.saved;
 const p=(await c.request('/api/work/'+id+'/branch-preview',{expected:headBinding(head),intent:{reason:'Preserve uncertainty in an independent direction'}})).data;
 let branch=(await c.request('/api/work/'+p.work_id+'/relation-save',{ticket:p.ticket,intent:p.intent})).data.saved;
 assert.deepEqual(branch.relations.origin.source,reference(head));
 for(let n=2;n<=34;n++)branch=(await save(c,await edit(c,branch,'Independent branch revision '+n))).data.saved;
 const intention={source:reference(branch),dispositions:[],rationale:'Still unresolved; no unsupported adoption',next_question:'Which observation would discriminate?'};
 const preview=()=>c.request('/api/work/'+id+'/incorporation-preview',{expected:headBinding(head),intent:{...intention,source:reference(branch)}});
 const stale=await preview();assert.equal(stale.status,200);
 branch=(await save(c,await edit(c,branch,'Source changes beyond 32'))).data.saved;
 assert.equal((await c.request('/api/work/'+id+'/relation-save',{ticket:stale.data.ticket,intent:stale.data.intent})).data.error,'refresh_required');
 const next=await preview();head=(await save(c,await edit(c,head,'Target changes beyond first 128 records'))).data.saved;
 assert.equal((await c.request('/api/work/'+id+'/relation-save',{ticket:next.data.ticket,intent:next.data.intent})).data.error,'refresh_required');
 const fresh=await preview(),merged=await c.request('/api/work/'+id+'/relation-save',{ticket:fresh.data.ticket,intent:fresh.data.intent});
 assert.equal(merged.status,200);head=merged.data.saved;assert.equal(head.revision,263);
 assert.deepEqual(head.relations.review.source,reference(branch));
 assert.equal((await c.request('/api/work/'+id+'/relation-save',{ticket:fresh.data.ticket,intent:fresh.data.intent})).data.saved.fingerprint,head.fingerprint);
 assert.equal((await c.request('/api/work/'+id+'/relation-save',{ticket:fresh.data.ticket,intent:{...fresh.data.intent,rationale:'altered'}})).data.error,'altered_replay');
 const savedChain=(await c.request('/api/work/'+id+'/history')).data.revisions;
 // Corrupt/incomplete observation controls wrap results of the real atomic D1
 // query. There are no separate history pages to combine or silently omit.
 for(const [name,change] of [
   ['lost summary',rows=>rows.slice(1)],['lost all observations',()=>[]],
   ['missing middle',rows=>rows.filter(r=>r.revision!==129)],['missing tail',rows=>rows.slice(0,-1)],
   ['reordered',rows=>[rows[0],...rows.slice(1).reverse()]],
   ['malformed',rows=>rows.map(r=>r.revision===129?{...r,envelope:'{bad'}:r)],
   ['foreign',rows=>rows.map(r=>r.revision===129?{...r,envelope:r.envelope.replace(fixtureScope.project_id,randomUUID())}:r)],
   ['duplicate request',rows=>rows.map(r=>r.revision===129?{...r,request_key:savedChain[0].request_key,envelope:r.envelope.replace(savedChain[128].request_key,savedChain[0].request_key)}:r)],
 ])await assert.rejects(readWork({...fixtureScope,DB:observe(server.db,value=>({results:change(value.results)}))},id),undefined,name);
 const limited={...fixtureScope,historyRead:{rows:10*HISTORY_READ_ROWS,bytes:0},DB:server.db};
 await assert.rejects(readWork(limited,id),e=>e.code==='operation_read_budget_exceeded');
 const budget=boundedDatabase(server.db);for(let i=0;i<40;i++)await budget.prepare('SELECT 1').first();assert.throws(()=>budget.prepare('SELECT 1').first(),e=>e.code==='operation_query_budget_exceeded');
 passed('history: 260-row canonical prefix, one atomic read, complete chunked reconstruction and later-chunk rollback; real >32 branch/incorporation, later-history source/target drift, replay and incomplete-observation refusals');
 // Exact count and byte boundaries, using canonical fixtures in disposable D1.
 const full=await checkRowCapacity({server,client,c,passed});
 // Measure the actual list statements on a project containing a maximal history.
 // Body columns never enter a projection, and ordinary historical definitions/notes
 // do not leave SQLite. Missing observations must refuse the page in full.
 const discoveries=[];let projected=0;
 const observed=observe(server.db,(value,sql)=>{
   if(sql.includes('WITH bounded AS MATERIALIZED'))for(const r of value.results.filter(r=>r.kind===1)){
     const v=JSON.parse(r.envelope);if(v.work_id===full[0].work_id && v.revision<HISTORY_READ_ROWS){
       assert(!('definition' in v)&&!('sources' in v));projected++;
     }
   }
   return value;
 },discoveries);
 const beforeList=await unchanged(server);
 const page=await listWork({...fixtureScope,DB:observed},'');
 assert(page.items.some(w=>w.work_id===full[0].work_id&&w.revision===HISTORY_READ_ROWS));
 assert.equal(projected,HISTORY_READ_ROWS-1);
 assert.equal(discoveries.length,1+page.items.length);
 for(const {sql} of discoveries){assert(!/\b(body|INSERT|UPDATE|DELETE)\b/i.test(sql));}
 assert.deepEqual(await unchanged(server),beforeList);
 const foreignProject=randomUUID();
 assert.deepEqual(await listWork({...fixtureScope,project_id:foreignProject,DB:server.db},''),{items:[],next:null});
 assert.equal((await c.request('/api/works?project_id='+foreignProject)).status,403);
 const wrongScope=observe(server.db,(r,sql)=>sql.includes('WITH bounded AS MATERIALIZED')?{results:r.results.map(row=>
   row.kind===1?{...row,envelope:row.envelope.replace(fixtureScope.project_id,foreignProject)}:row)}:r);
 await assert.rejects(listWork({...fixtureScope,DB:wrongScope},''),e=>e.code==='history_index_integrity');
 const damaged=observe(server.db,(r,sql)=>sql.includes('WITH bounded AS MATERIALIZED')?{results:r.results.filter(row=>row.revision!==1)}:r);
 await assert.rejects(readNoteHistory({...fixtureScope,DB:damaged},id),e=>e.code==='history_observation_incomplete');
 await assert.rejects(listWork({...fixtureScope,DB:damaged},''),e=>e.code==='history_observation_incomplete');
 for(const cut of [()=>[],rows=>rows.slice(0,-1)]){
   const partial=observe(server.db,(r,sql)=>sql.includes('WITH RECURSIVE page')?{results:cut(r.results)}:r);
   await assert.rejects(listWork({...fixtureScope,DB:partial},''),e=>e.code==='history_observation_incomplete');
 }
 console.log(JSON.stringify({work_list_discovery:{tasks:page.items.length,queries:discoveries.length,historical_rows_projected:projected,
   max_history_rows:HISTORY_READ_ROWS,file_body_queries:0,read_writes:0,partial_page_refused:true}}));
 const beyond=makeRevision(fixtureScope,full[0].work_id,headBinding(full.at(-1)),randomUUID(),normalizePayload(fixtureScope,definition,[]),'2026-09-20T00:00:00.000Z');await seed(server.db,[beyond]);
 assert.equal((await c.request('/api/work/'+full[0].work_id)).data.error,'history_read_budget_exceeded');
 assert.equal((await c.request('/api/works')).data.error,'history_read_budget_exceeded');
 const largePayload=normalizePayload(fixtureScope,definition,[{text:'x'.repeat(2000),source:'Synthetic bytes',provenance:'user_declaration',observed_at:null,label:'Open question'}]);
 const bytes=prefix(1,largePayload);while(canonicalBytes(bytes)<=HISTORY_READ_BYTES)bytes.push(makeRevision(fixtureScope,bytes[0].work_id,headBinding(bytes.at(-1)),randomUUID(),largePayload,'2026-09-20T00:00:00.000Z'));
 const over=bytes.pop();await seed(server.db,bytes);assert.equal((await c.request('/api/work/'+bytes[0].work_id)).status,200);
 const byteCapacity=await savedCapacity(c,bytes);
 assert(byteCapacity.rows.remaining>1 && byteCapacity.envelope_bytes.remaining<canonicalBytes(over)+1);
 assert.equal((await save(c,await edit(c,bytes.at(-1),definition.goal))).data.error,'history_read_budget_exceeded');
 assert.deepEqual((await c.request('/api/work/'+bytes[0].work_id+'/export')).data,exportWork(bytes));
 await seed(server.db,[over]);assert.equal((await c.request('/api/work/'+over.work_id+'/export')).data.error,'history_read_budget_exceeded');
 const delayed=await edit(c,head,'Delayed save must not resurrect');
 assert.equal((await c.request('/api/work/'+id+'/erase',{expected:headBinding(head),confirm:'erase-whole-work'})).status,200);
 assert.equal((await save(c,delayed)).status,410);assert.equal((await c.request('/api/work/'+id)).status,410);
 assert.equal((await c.request('/api/work/'+branch.work_id+'/context',{expected:headBinding(branch)})).status,200);
 assert.equal((await rc.request('/api/work/'+id+'/erase',{expected:headBinding(earlier),confirm:'erase-whole-work'})).status,200);
 assert.equal((await rc.request('/api/reconstruct',{export:exported,confirm:'reconstruct-empty-store'})).status,503);
 console.log(JSON.stringify({cumulative_history_measurement:{fixture:'canonical constructed prefix',revisions:260,queries:events.length,returned_rows:events[0].rows,envelope_bytes:canonicalBytes(chain),elapsed_ms:Math.round(elapsed),read_snapshot:'single primary SQL statement',reconstruction_chunk_rows:128,reconstruction_chunk_bytes:200000,normal_writer_crossing:[31,32,33,34],byte_boundary:{last_readable_revisions:bytes.length,bytes:canonicalBytes(bytes),refused_bytes:canonicalBytes([...bytes,over])},provider_egress:0,hosted_acceptance:false}}));
 passed('history: retained row/byte/query budgets fail explicitly, erased IDs prevent delayed writes/reconstruction and independent branch survives');
 await close(restore);await close(server);
}
