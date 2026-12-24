import { webD1Revisions } from './web-planning-d1-inputs.mjs';
import { migrationPrefix } from "./web-planning-local-runtime.mjs";
import { predecessorCode } from "./web-planning-branch-checks.mjs";
import { checkRetainedRevisions } from './web-planning-retained-revision-checks.mjs';
import { digestBytes } from "../apps/web_planning/src/files.ts";
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { canonical,headBinding,reference,hash,makeRevision } from '../apps/web_planning/src/contract.ts';
import { SCENE_FILE } from '../apps/web_planning/src/scene-contract.ts';
import { storyOriginal,storyRevised,storyMarker,storyUpload } from './story-worldbuilding-fixture.mjs';
import { sceneFixture,sceneChoices,sceneReason } from './scene-continuity-fixture.mjs';
import { alternateScene,alternateReason,bell,primarySuccessor,alternateSuccessor } from './alternate-continuation-fixture.mjs';
export async function checkDirections({start,client,newWork,save,passed}){
 const server=await start('directions'),c=await client(server),w=await newWork(c,{goal:'황제의 두 갈래',success_criteria:['갈래와 원문을 보존한다.'],non_goals:['실제 출판']},[]);
 w.input.files=[storyMarker,storyUpload(storyOriginal)];let primary=(await save(c,w)).data.saved;
 const route=(r,action)=>`/api/work/${r.work_id}/${action}`;
 const ok=async(p)=>{const r=await p;assert.equal(r.status,200,canonical(r.data));return r.data;};
 async function ordinary(r,changes){const draft={definition:r.definition,notes:[],files:r.files,...changes},t=await ok(c.request(route(r,'ticket'),{expected:headBinding(r),...draft}));return (await ok(c.request(route(r,'save'),{ticket:t.ticket,...draft}))).saved;}
 async function review(r,scene,choices,reason){const p=await ok(c.request(route(r,'scene-review-preview'),{expected:headBinding(r),intent:{scene_id:scene.id,dispositions:choices,reason}}));return (await ok(c.request(route(r,'scene-review-save'),{ticket:p.ticket,intent:p.intent}))).saved;}
 primary=await ordinary(primary,{files:[storyMarker,storyUpload(storyRevised)]});const oldScene={id:randomUUID(),...sceneFixture};primary=await ordinary(primary,{scene:oldScene});primary=await review(primary,oldScene,sceneChoices,sceneReason);
 const origin=primary,originalExport=await ok(c.request(route(primary,'export')));
 const branch=await ok(c.request(route(primary,'branch-preview'),{expected:headBinding(primary),intent:{reason:alternateReason}})),branchRequest={ticket:branch.ticket,intent:branch.intent};
 assert.equal((await c.request(`/api/work/${branch.work_id}/relation-save`,{...branchRequest,project_id:randomUUID()})).status,403);
 let alternate=(await ok(c.request(`/api/work/${branch.work_id}/relation-save`,branchRequest))).saved;
 const generic={source:reference(alternate),dispositions:[],target_selection:[],file_selection:{target:primary.files,source:alternate.files},rationale:'Attempt generic notebook replacement',next_question:''};
 assert.equal((await c.request(route(primary,'incorporation-preview'),{expected:headBinding(primary),intent:generic})).data.error,'scene_review_required');
 assert.deepEqual(await ok(c.request(route(primary,'export'))),originalExport);
 assert.equal((await ok(c.request(route(alternate,'relation-save'),branchRequest))).saved.fingerprint,alternate.fingerprint);
 const book=async r=>{const i=r.files.findIndex(f=>f.name===SCENE_FILE);return JSON.parse((await ok(c.request(`/api/work/${r.work_id}/files/${r.revision}/${r.fingerprint.slice(7)}/${i}`))));};
 assert.deepEqual((await book(alternate)).inheritance.scenes[0].review.dispositions,sceneChoices);
 assert.equal((await book(alternate)).scenes.length,0);assert.deepEqual(await ok(c.request(route(primary,'export'))),originalExport);
 // A stale editor may send the read-only inherited scene as a new local
 // draft. Reject it before both ticket preparation and the legacy write.
 {
   const pair=()=>ok(c.request(route(primary,'direction-export'),{expected:headBinding(primary),source:reference(alternate)}));
   const before=await pair(),expected=headBinding(alternate);
   const duplicate={definition:alternate.definition,notes:[],files:alternate.files,scene:{...oldScene,draft:'This must never be saved locally.'}};
   const bound=await c.request(route(alternate,'ticket'),{expected,...duplicate});
   const loose=await ok(c.request(route(alternate,'ticket'),{expected}));
   const attempted=await c.request(route(alternate,'save'),{ticket:loose.ticket,...duplicate});
   for(const response of [attempted,bound]){
     assert.equal(response.status,422);assert.equal(response.data.error,'invalid_scene_identity');
   }
   assert.deepEqual(await pair(),before);
   const target=await client(await start('direction-rejected-save'));
   await ok(target.request('/api/reconstruct-files',{export:before.recovery,confirm:'reconstruct-empty-store'}));
   const restored=await ok(target.request(route(primary,'direction-export'),{expected:headBinding(primary),source:reference(alternate)}));
   assert.deepEqual(restored,before);
   passed('directions: inherited IDs refuse before any write, preserving both histories and file bytes for empty-store recovery');
 }
 const altScene={id:randomUUID(),...alternateScene(primary.work_id,oldScene.id)};alternate=await ordinary(alternate,{definition:{...alternate.definition,goal:'황제의 대안'},scene:altScene});alternate=await review(alternate,altScene,['adopted','adopted','undecided'],alternateReason);
 const parameters={title:'새벽의 다음 장면',viewpoint:'하린',event_time:3,reveal_order:2,source_names:['manuscript.txt']};
 const context=async(r,p=parameters)=>ok(c.request(route(r,'scene-context'),{expected:headBinding(r),intent:p}));
 const pcontext=await context(primary),acontext=await context(alternate);
 assert(pcontext.entries.some(e=>e.text===sceneFixture.proposals[3].text&&e.disposition==='adopted'));
 assert(acontext.entries.some(e=>e.text===altScene.proposals[0].text&&e.effective==='current'));
 assert(acontext.entries.some(e=>e.text===sceneFixture.proposals[3].text&&e.effective==='superseded'));
 assert(!(await context(alternate,{...parameters,event_time:1})).entries.some(e=>e.text===altScene.proposals[0].text));
 const compare=async()=>ok(c.request(route(primary,'compare'),{expected:headBinding(primary),source:reference(alternate)}));await compare();
 const intent=()=>({source:reference(alternate),selection:{dispositions:['undecided','adopted','undecided'],reason:'종의 설정만 원래 갈래에 채택한다. 폭로와 대안 원고는 가져오지 않는다.'}});
 const preview=async()=>ok(c.request(route(primary,'incorporation-preview'),{expected:headBinding(primary),intent:intent()}));
 const stale=await preview();primary=await ordinary(primary,{definition:{...primary.definition,goal:'황제의 원래 갈래 — 독립 수정'}});
 assert.equal((await c.request(route(primary,'relation-save'),{ticket:stale.ticket,intent:stale.intent})).data.error,'refresh_required');
 const sourceStale=await preview();alternate=await ordinary(alternate,{definition:{...alternate.definition,goal:'황제의 대안 — 독립 수정'}});
 assert.equal((await c.request(route(primary,'relation-save'),{ticket:sourceStale.ticket,intent:sourceStale.intent})).data.error,'refresh_required');
 await compare();const p=await preview(),request={ticket:p.ticket,intent:p.intent};
 assert.equal((await c.request(route(primary,'relation-save'),{...request,intent:{...p.intent,selection:{...p.intent.selection,dispositions:['adopted','adopted','undecided']}}})).data.error,'altered_replay');
 const before=await ok(c.request(route(primary,'history')));
 await server.db.prepare("CREATE TRIGGER direction_failure BEFORE INSERT ON web_planning_file BEGIN SELECT RAISE(ABORT,'synthetic direction rollback'); END").run();
 assert.equal((await c.request(route(primary,'relation-save'),request)).status,503);assert.deepEqual(await ok(c.request(route(primary,'history'))),before);
 assert.equal((await ok(c.request(route(primary,'relation-resolve'),request))).outcome,'unknown');
 await server.db.prepare('DROP TRIGGER direction_failure').run();await ok(c.request(route(primary,'relation-save'),request)); // lost acknowledgement
 primary=(await ok(c.request(route(primary,'relation-resolve'),request))).saved;assert.equal((await ok(c.request(route(primary,'relation-save'),request))).saved.fingerprint,primary.fingerprint);
 const noChange=await preview();assert(noChange.noop);assert((await ok(c.request(route(primary,'relation-save'),{ticket:noChange.ticket,intent:noChange.intent}))).noop);
 assert.equal(primary.definition.goal,'황제의 원래 갈래 — 독립 수정');assert.equal(alternate.definition.goal,'황제의 대안 — 독립 수정');
 const current=await context(primary);assert(current.entries.some(e=>e.text===bell&&e.disposition==='adopted'));assert(current.entries.some(e=>e.text===sceneFixture.proposals[3].text&&e.effective==='current'));assert(!current.entries.some(e=>e.text===altScene.proposals[0].text&&e.disposition==='adopted'));
 primary=await ordinary(primary,{scene:{id:randomUUID(),...parameters,draft:primarySuccessor,proposals:[]}});alternate=await ordinary(alternate,{scene:{id:randomUUID(),...parameters,draft:alternateSuccessor,proposals:[]}});
 assert.equal((await book(primary)).scenes.at(-1).draft,primarySuccessor);assert.equal((await book(alternate)).scenes.at(-1).draft,alternateSuccessor);
 assert.equal((await c.request(route(primary,'export'))).data.error,'direction_closure_required');
 assert.equal((await c.request(route(primary,'direction-export'),{expected:headBinding(primary),source:reference(alternate)},{cookie:'web_planning_local=wrong'})).status,403);
 const bundle=await ok(c.request(route(primary,'direction-export'),{expected:headBinding(primary),source:reference(alternate)}));assert.equal(bundle.recovery.works.length,2);assert(bundle.reading[1].includes(alternateSuccessor));
 const dest=await start('direction-recovery'),dc=await client(dest),empty=async()=>{for(const t of ['web_planning_revision','web_planning_file'])assert.equal((await dest.db.prepare(`SELECT count(*) n FROM ${t}`).first()).n,0);};
 const damaged=structuredClone(bundle.recovery),exported=damaged.works[1],last=exported.revisions.at(-1),file=last.files.find(f=>f.name===SCENE_FILE),body=exported.files.find(b=>b.digest===file.digest),bookValue=JSON.parse(Buffer.from(body.data,'base64'));bookValue.format='augnes_scene_notebook.v99';
 const bytes=Buffer.from(canonical(bookValue));body.digest=digestBytes(bytes);body.bytes=bytes.length;body.data=bytes.toString('base64');Object.assign(file,{digest:body.digest,bytes:body.bytes});
 exported.revisions[exported.revisions.length-1]=makeRevision(last,last.work_id,headBinding(exported.revisions.at(-2)),last.request_key,{definition:last.definition,sources:last.sources,relations:last.relations,files:last.files},last.recorded_at);exported.files.sort((a,b)=>a.digest.localeCompare(b.digest));
 const rehash=v=>{const {fingerprint,...rest}=v;v.fingerprint=hash(canonical(rest));};rehash(exported);rehash(damaged);
 for(const broken of [damaged,{...bundle.recovery,compatibility:'future'}, {...bundle.recovery,works:bundle.recovery.works.slice(0,1)}]){assert.notEqual((await dc.request('/api/reconstruct-files',{export:broken,confirm:'reconstruct-empty-store'})).status,200);await empty();}
 const missing=structuredClone(bundle.recovery);missing.works[0].files.pop();assert.notEqual((await dc.request('/api/reconstruct-files',{export:missing,confirm:'reconstruct-empty-store'})).status,200);await empty();
 await dest.db.prepare(`CREATE TRIGGER second_scope_failure BEFORE INSERT ON web_planning_revision WHEN NEW.work_id='${alternate.work_id}' BEGIN SELECT RAISE(ABORT,'second scope rollback'); END`).run();
 assert.equal((await dc.request('/api/reconstruct-files',{export:bundle.recovery,confirm:'reconstruct-empty-store'})).status,503);await empty();await dest.db.prepare('DROP TRIGGER second_scope_failure').run();
 assert.equal((await dc.request('/api/reconstruct-files',{export:bundle.recovery.works[1],confirm:'reconstruct-empty-store'})).data.error,'direction_source_unavailable');await empty();
 await ok(dc.request('/api/reconstruct-files',{export:bundle.recovery,confirm:'reconstruct-empty-store'}));
 for(const r of [primary,alternate]){assert.deepEqual((await ok(dc.request(`/api/work/${r.work_id}`))).saved,r);assert.deepEqual(await ok(dc.request(route(r,'scene-context'),{expected:headBinding(r),intent:parameters})),await context(r));}
 assert.deepEqual((await ok(dc.request(route(primary,'direction-export'),{expected:headBinding(primary),source:reference(alternate)}))).recovery,bundle.recovery);
 assert.deepEqual(bundle.recovery.works[0].revisions.slice(0,4),originalExport.revisions);
 await checkRetainedRevisions({start,client,bundle:bundle.recovery,passed});
 const oldCode=await predecessorCode(webD1Revisions.directions);
 const legacy=await start('directions-legacy-reader',{code:await predecessorCode(webD1Revisions.directionReader),migrationsFolder:await migrationPrefix(process.env.AUGNES_CANONICAL_TEMP_ROOT,3)}),lc=await client(legacy);
 await ok(lc.request('/api/reconstruct-files',{export:bundle.recovery,confirm:'reconstruct-empty-store'}));
 await legacy.setOptions({script:oldCode});
 for(const r of [primary,alternate]){const oldRead=await lc.request('/api/work/'+r.work_id);assert.equal(oldRead.status,422);assert.equal(oldRead.data.error,'invalid_fields');}
 await dest.setOptions({script:oldCode});assert.equal((await dc.request('/api/work/'+primary.work_id)).data.error,'incompatible_schema');
 await dest.setOptions({script:dest.code});assert.deepEqual((await ok(dc.request(`/api/work/${primary.work_id}`))).saved,primary);
 // A large exchange does not change scene ownership or strand the direction pair.
 const large=Buffer.alloc(2400000,0x63),digest=digestBytes(large);
 const exchanged=await ok(dc.request(route(primary,'exchanges/save'),{expected:headBinding(primary),request_key:randomUUID(),kind:'request',basis:null,message:'Review the original log.',next_action:'',files:[{name:'large.log',media_type:'text/plain',bytes:large.length,digest,data:large.toString('base64')}]}));
 const extended=await ok(dc.request(route(primary,'direction-export'),{expected:exchanged.head,source:reference(alternate)}));
 assert.equal(extended.recovery.works[0].format,'web_planning_export.v0.6');assert(extended.recovery.works[0].files.some(f=>f.digest===digest));
 const replacement=await start('extended-direction-pair'),rc=await client(replacement);
 await ok(rc.request('/api/reconstruct-directions',{export:extended.recovery,confirm:'reconstruct-empty-store'}));
 assert.deepEqual((await ok(rc.request(route(primary,'direction-export'),{expected:exchanged.head,source:reference(alternate)}))).recovery,extended.recovery);
 passed('directions: real D1 branch copies originals with inherited attribution; explicit retcon; selected-only target adoption; stale source/target, foreign and altered replay refusal; atomic fault, exact unknown/replay/no-op; independent successors and two-scope recovery closure');
 // A declared dependency on alternate-only knowledge cannot be taken alone.
 const dependent={id:randomUUID(),...parameters,draft:'必要な背景を伴う提案。',proposals:[{kind:'fact',subject:'記録',text:'하린의 비밀 답장 보관함',event_time:3,reveal_order:2,revises:[],requires:[{work_id:alternate.work_id,scene_id:altScene.id,proposal:0}]}]};
 alternate=await ordinary(alternate,{scene:dependent});alternate=await review(alternate,dependent,['adopted'],'명시된 전제와 함께 채택');
 const selection={dispositions:['undecided','undecided','undecided','adopted'],reason:'전제 없는 선택은 거절되어야 한다.'};
 assert.equal((await c.request(route(primary,'incorporation-preview'),{expected:headBinding(primary),intent:{source:reference(alternate),selection}})).data.error,'scene_prerequisite_missing');
 // Four proposals have been reviewed. Rejected proposals also count in the
 // comparison, but all saved versions must survive a complete round trip.
 for(const [count,added] of [[16,12],[17,1]]){
   const proposals=Array.from({length:added},(_,i)=>({
     kind:'fact',subject:'Clock',text:'Chime '+count+'-'+i,event_time:3,reveal_order:2
   }));
   const extra={id:randomUUID(),...parameters,draft:'Review the chimes',proposals};
   alternate=await ordinary(alternate,{scene:extra});
   const prior=reference(alternate);
   alternate=await review(alternate,extra,proposals.map(()=>'rejected'),'Keep the existing bell.');
   const input={expected:headBinding(primary),source:reference(alternate)};
   const comparison=await c.request(route(primary,'compare'),input);
   if(count===16){
     assert.equal(comparison.status,200);assert.equal(comparison.data.direction.units.length,16);
   }else{
     assert.equal(comparison.status,422);assert.equal(comparison.data.error,'direction_selection_capacity');
     const clipped={source:input.source,selection:{dispositions:Array(16).fill('undecided'),reason:'Review only part'}};
     assert.equal((await c.request(route(primary,'incorporation-preview'),{expected:input.expected,intent:clipped})).data.error,'direction_selection_capacity');
   }
   const exportPair=(reader,body=input)=>reader.request(route(primary,'direction-export'),body);
   assert.equal((await exportPair(c,{...input,source:prior})).data.error,'refresh_required');
   assert.equal((await exportPair(c,{...input,expected:headBinding(origin)})).data.error,'refresh_required');
   for(const r of [primary,alternate])assert.equal((await c.request(route(r,'export'))).data.error,'direction_closure_required');
   const recoveryPair=await ok(exportPair(c));
   assert.equal(recoveryPair.reading.length,2);
   for(const [i,r] of [primary,alternate].entries()){
     assert.deepEqual(recoveryPair.recovery.works[i].revisions,(await ok(c.request(route(r,'history')))).revisions);
   }
   const restored=await client(await start('direction-boundary-'+count));
   await ok(restored.request('/api/reconstruct-files',{export:recoveryPair.recovery,confirm:'reconstruct-empty-store'}));
   assert.deepEqual(await ok(exportPair(restored)),recoveryPair);
   passed('directions: '+count+' reviewed proposals preserve both histories and files through empty D1 recovery with exact current heads');
 }
 const growing={id:randomUUID(),...parameters,draft:'容量のある範囲の下書き',proposals:[]};
 for(let i=0;i<17;i++)alternate=await ordinary(alternate,{scene:{...growing,draft:growing.draft+i}});
 assert.equal((await ok(c.request(`/api/work/${alternate.work_id}`))).saved.fingerprint,alternate.fingerprint);
 await ok(c.request(route(alternate,'erase'),{expected:headBinding(alternate),confirm:'erase-whole-work'}));
 const unavailable=async request=>{
   const response=await request;
   assert.equal(response.status,409);assert.equal(response.data.error,'direction_source_unavailable');
 };
 await unavailable(c.request(route(primary,'scene-context'),{expected:headBinding(primary),intent:parameters}));
 passed('directions: missing explicitly linked prerequisite refuses, and missing external source cannot masquerade as complete context');
 // An ordinary file comparison can precede the existing creative workflow.
 // Keep its v0.4 review meaning and copied-file attribution through the C branch.
 const mixed=await newWork(c,{goal:'Ordinary files before creative work',success_criteria:['Preserve the reviewed file choices'],non_goals:[]},[]);
 mixed.input.files=[storyMarker,storyUpload(storyOriginal)];let upgraded=(await save(c,mixed)).data.saved;
 const ordinaryBranch=await ok(c.request(route(upgraded,'branch-preview'),{expected:headBinding(upgraded),intent:{reason:'Review these ordinary files first'}}));
 const ordinaryAlternate=(await ok(c.request(`/api/work/${ordinaryBranch.work_id}/relation-save`,{ticket:ordinaryBranch.ticket,intent:ordinaryBranch.intent}))).saved;
 const comparison=await ok(c.request(route(upgraded,'incorporation-preview'),{expected:headBinding(upgraded),intent:{source:reference(ordinaryAlternate),dispositions:[],target_selection:[],file_selection:{target:upgraded.files,source:[]},rationale:'Keep the original whole files',next_question:''}}));
 upgraded=(await ok(c.request(route(upgraded,'relation-save'),{ticket:comparison.ticket,intent:comparison.intent}))).saved;
 assert(upgraded.relations.review.file_selection);assert(upgraded.relations.file_materials);assert.equal(upgraded.relations.origin,null);
 const mixedScene={id:randomUUID(),...sceneFixture};upgraded=await ordinary(upgraded,{scene:mixedScene});upgraded=await review(upgraded,mixedScene,sceneChoices,sceneReason);
 const upgradedExport=await ok(c.request(route(upgraded,'export')));
 const creativePreview=await ok(c.request(route(upgraded,'branch-preview'),{expected:headBinding(upgraded),intent:{reason:alternateReason}}));
 const creative=(await ok(c.request(`/api/work/${creativePreview.work_id}/relation-save`,{ticket:creativePreview.ticket,intent:creativePreview.intent}))).saved;
 assert.equal(creative.format,upgraded.format);assert.deepEqual(creative.relations.origin.starting_review,upgraded.relations.review);
 assert.deepEqual(creative.relations.file_materials.filter(m=>m.file.name!==SCENE_FILE),upgraded.files.filter(f=>f.name!==SCENE_FILE).map(file=>({file,kind:'inherited',from:reference(upgraded)})));
 assert.equal(creative.relations.file_materials.find(m=>m.file.name===SCENE_FILE).kind,'authored');
 assert.deepEqual((await book(creative)).inheritance.scenes[0].review.dispositions,sceneChoices);
 await ok(c.request(route(upgraded,'compare'),{expected:headBinding(upgraded),source:reference(creative)}));
 assert.deepEqual(await ok(c.request(route(upgraded,'export'))),upgradedExport);
 passed('directions: ordinary v0.4 file review remains compatible with later creative branch, inherited files and reserved notebook validation');
 // A direction may outlive its original. Test both fresh reads and a
 // review that was prepared before the original disappeared.
 const local={...growing,id:randomUUID()},live=await ordinary(creative,{scene:local});
 const expected=headBinding(live),intentReview={scene_id:local.id,dispositions:[],reason:'Review the alternate ending.'};
 const previewReview=()=>c.request(route(live,'scene-review-preview'),{expected,intent:intentReview});
 const prepared=await ok(previewReview());
 await ok(c.request(route(upgraded,'erase'),{expected:headBinding(upgraded),confirm:'erase-whole-work'}));
 await unavailable(c.request(route(live,'scene-context'),{expected,intent:parameters}));
 await unavailable(previewReview());
 await unavailable(c.request(route(live,'scene-review-save'),{ticket:prepared.ticket,intent:prepared.intent}));
 assert.deepEqual((await ok(c.request('/api/work/'+live.work_id))).saved,live);
 await ok(c.request(route(live,'erase'),{expected,confirm:'erase-whole-work'}));
 const erased=await previewReview();
 assert.equal(erased.status,410);assert.equal(erased.data.error,'work_erased');
 passed('directions: an erased original blocks dependent context and review while only direct erasure marks the alternate gone');
}
