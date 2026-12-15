import assert from 'node:assert/strict';
import { advancedClock } from './web-planning-history-checks.mjs';
import { randomUUID,createHash } from 'node:crypto';
import { canonical,hash,reference,headBinding,makeRevision } from '../apps/web_planning/src/contract.ts';
import { exportFiles } from '../apps/web_planning/src/files.ts';
import { returnReferencesQuery } from '../apps/web_planning/src/return-references.ts';
import { planningDraft,prepareReturnDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { participantBindings,participantClient,participantEmail } from './web-planning-participation-checks.mjs';
const route=(r,suffix='')=>'/api/work/'+r.work_id+(suffix?'/'+suffix:'');
const file=(name,text)=>{const b=Buffer.from(text);return {name,media_type:'text/markdown',bytes:b.length,digest:'sha256:'+createHash('sha256').update(b).digest('hex'),data:b.toString('base64')};};
const def=goal=>({goal,success_criteria:['Keep the selected conditions and next action'],non_goals:['No operational activation']});
export async function checkReturnReassessment({start,client,newWork,save,passed}){
  const server=await start('consumer-reassessment',{bindings:participantBindings()}),c=await client(server);
  const req=async(path,body)=>{const r=await c.request(path,body);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;};
  const create=async(goal,files=[])=>{const w=await newWork(c,def(goal),[{source:'Task-owned context',text:'Keep unrelated preparation.',observed_at:null,provenance:'user_declaration',label:'Next check'}]);w.input.files=files;const r=await save(c,w);assert.equal(r.status,200,JSON.stringify(r.data));return r.data.saved;};
  const edit=async(r,fn)=>{const draft=planningDraft(r);fn(draft);const t=await req(route(r,'ticket'),{...draft,expected:headBinding(r)});return (await req(route(r,'save'),{...draft,ticket:t.ticket})).saved;};
  const src=await create('Original requested route review'),old=file('route.md','Owner-authenticated review route only.\r\nDeployment is unknown.\r\n');
  const request=await req(route(src,'exchanges/save'),{kind:'request',basis:null,expected:headBinding(src),request_key:randomUUID(),message:'Check the selected route',next_action:'',files:[old]});
  const grant=await req(route(src,'participation/create'),{grant_id:randomUUID(),request:request.item.ref,expected:request.head,recipient:participantEmail,
    brief:'Check this selected public-style route.',next_action:'Return route conditions.',indices:[0],expires:Date.now()+86400000});
  const participant=await participantClient(server,grant.id);
  const returned=(await participant.request('/save',{kind:'return',basis:request.item.ref,expected:request.head,request_key:randomUUID(),message:'Selected route checked',next_action:'Verify deployment separately',files:[old]}));
  assert.equal(returned.status,200,JSON.stringify(returned.data));
  const inspectOrigin=()=>req(route(src,'inspect-return'),{returned:returned.data.item.ref,index:0,after:null});
  let view=await inspectOrigin();
  const original=(await req(route(src))).saved;
  const deferred=await prepareReturnDraft(req,view.selection,{decision:'deferred',rationale:'Original request-owner disposition remains pending.',next_action:'Await the original owner decision.'},{saved:original});
  await req(route(deferred,'save'),deferred.body);view=await inspectOrigin();
  const use=async(goal,text)=>{const destination=await create(goal,[{name:'unrelated.txt',role:'source',data:Buffer.from('UNCHANGED OTHER WORK').toString('base64')}]);
    const p=await prepareReturnDraft(req,view.selection,{decision:'adapted',name:'choice.md',text,rationale:'Selected for this consumer only.',next_action:'Review changed evidence.',
      participant_feedback:{explanation:'The selected return informed preparation.',next_action:'No additional return requested.'}},{saved:destination});return (await req(route(p,'save'),p.body)).saved;};
  const a=await use('Choose a route','Use the owner route pending a supported recipient route.\n'),b=await use('Operational readiness','HOLD: deployment and recipient ingress are not observed.\n');
  const sourceBefore=await req(route(src,'export')),feedbackBefore=(await participant.request('/feedback')).data;
  const aBefore=await req(route(a,'export')),bBefore=await req(route(b,'export'));
  const evidence=await create('Explicit correcting evidence',[{name:'README.md',role:'source',data:Buffer.from('Recipient route supported with independent login. Deployment is still unknown.\r\n').toString('base64')}]);
  const pick={ref:reference(evidence),kind:'file',index:0};
  const inspect=(r,p=pick)=>req(route(r,'inspect-use'),{use:reference(r),evidence:p});
  const judgment=(decision,extra={})=>({decision,rationale:'PRIVATE_CONSUMER_REASON: read the selected change.',limits:'No activation authority.',reported_check:'Read exact selected bytes.',context:'Current preparation only; operating state is unknown.',next_action:'Confirm supported login and operational prerequisites.',name:null,text:null,...extra});
  const preview=async(r,j,p=pick)=>{const v=await inspect(r,p);assert(v.selection);return req(route(r,'reassessment-preview'),{intent:{selection:v.selection,...j}});};
  const commit=p=>c.request(route(p,'reassessment-save'),{ticket:p.ticket,intent:p.intent});
  const resolve=p=>req(route(p,'reassessment-resolve'),{ticket:p.ticket});
  const finish=async p=>{const r=await commit(p);assert.equal(r.status,200,JSON.stringify(r.data));return r.data.saved;};
  const before=await inspect(a);assert.deepEqual(before.original_use.destination,reference(a));assert.deepEqual(before.origin.basis.ref,reference(src));
  assert.equal(before.current.status,'selected');assert.equal(before.evidence.file.digest,evidence.files[0].digest);
  assert.deepEqual(before.evidence_comparison, {
    basis: 'original_return', decision: reference(a), source: { ref: a.return_use.returned, kind: 'return', index: a.return_use.index },
    file: a.return_use.original.file, same_occurrence: false, same_bytes: false,
  });
  assert.equal((await inspect(a, null)).evidence_comparison, null);
  const exact=await req(before.evidence.file.download+'/text',{offset:0,find:'independent login'});assert.match(exact.text,/independent login/);
  assert.equal((await req(route(a,'history'))).revisions.length,2,'all inspections stay read-only');
  assert.equal((await c.request(route(a,'inspect-use'),{use:reference(b),evidence:pick})).status,422);
  assert.equal((await c.request(route(a,'inspect-use'),{use:reference(a),evidence:pick,project_id:randomUUID()})).status,403);
  assert.equal((await c.request(route(a,'inspect-use'),{use:reference(a),evidence:pick},{cookie:''})).status,403);
  assert.equal((await participant.request(route(a,'inspect-use'),{use:reference(a),evidence:pick})).status,403);
  const unknown=await inspect(a,{...pick,ref:{...pick.ref,work_id:randomUUID()}});assert.equal(unknown.evidence.status,'unavailable');assert.equal(unknown.selection,null);
  const changed=judgment('updated',{name:'choice.md',text:'Use the recipient route with its own supported login. Deployment remains a prerequisite.\n',context:'Recipient path selected; do not borrow owner credentials.'});
  const p=await preview(a,changed),competing=await preview(a,judgment('ended'));
  assert.equal((await resolve(p)).outcome,'unknown');
  const altered=structuredClone(p.intent);altered.context='Different operation';assert.equal((await c.request(route(p,'reassessment-save'),{ticket:p.ticket,intent:altered})).data.error,'altered_replay');
  const aAfter=await finish(p); // Treat this successful response as lost; resolve only from its ticket.
  assert.equal((await resolve(p)).saved.fingerprint,aAfter.fingerprint);assert.equal((await finish(p)).fingerprint,aAfter.fingerprint);
  assert.equal((await commit(competing)).status,409);assert.equal((await resolve(competing)).outcome,'not_saved');
  const retained=await preview(b,judgment('retained',{context:'HOLD retained: source support is not operational deployment.'})),bAfter=await finish(retained);
  assert.deepEqual(bAfter.files,b.files);assert.deepEqual(aAfter.sources,a.sources);assert.deepEqual(aAfter.files[0],a.files[0]);
  assert.notEqual(aAfter.files[1].digest,a.files[1].digest);assert.equal(aAfter.files[1].name,a.files[1].name);
  assert.deepEqual((await req(route(b,'export'))).files,bBefore.files);
  assert.deepEqual(await req(route(src,'export')),sourceBefore);assert.deepEqual((await participant.request('/feedback')).data,feedbackBefore);
  const currentA=(await req(route(a,'exchanges'))).decisions[0].current,currentB=(await req(route(b,'exchanges'))).decisions[0].current;
  assert.equal(currentA.judgment.decision,'updated');assert.equal(currentB.judgment.decision,'retained');
  assert.equal((await c.request(currentA.download)).data,changed.text);assert.equal((await c.request(before.original_use.download)).data,Buffer.from(aBefore.files.find(f=>f.digest===a.return_use.output.digest).data,'base64').toString());
  assert.match((await c.request(route(a,'context'),{expected:headBinding(aAfter)})).data,/Recipient path selected/);
  assert.equal((await req('/api/works')).items.find(r=>r.work_id===a.work_id).revision,aAfter.revision);
  passed('consumer decisions: exact old basis and selected evidence, actual replacement, independent retained hold, historical bytes, unrelated work and private participant feedback');
  // An unrelated revision never selects newer bytes or changes a consumer judgment.
  const stale=await preview(b,judgment('deferred'));
  const advanced=await edit(evidence,d=>{d.definition.goal='Evidence with an unrelated title change';});
  assert.equal((await commit(stale)).data.error,'evidence_conditions_changed');assert.equal((await resolve(stale)).outcome,'not_saved');
  const same=await inspect(b);assert.equal(same.evidence.file.digest,evidence.files[0].digest);assert.equal(same.evidence.selection.source_head.fingerprint,advanced.fingerprint);
  assert.equal(same.current.judgment.decision,'retained');
  const savedBasis = { basis: 'latest_reassessment', decision: reference(bAfter), source: pick, file: evidence.files[0] };
  assert.deepEqual(same.evidence_comparison, { ...savedBasis, same_occurrence: true, same_bytes: true });
  // The file retained its bytes through a new revision. Its occurrence changed.
  const newer = await inspect(b, { ...pick, ref: reference(advanced) });
  assert.deepEqual(newer.evidence_comparison, { ...savedBasis, same_occurrence: false, same_bytes: true });
  // Choosing the initial return again differs from the evidence for the saved review.
  const originalAgain = await inspect(b, { ref: b.return_use.returned, kind: 'return', index: b.return_use.index });
  assert.deepEqual(originalAgain.evidence_comparison, { ...savedBasis, same_occurrence: false, same_bytes: false });
  const contextOnly=await preview(b,judgment('updated',{context:'HOLD remains; the later title did not change selected evidence.'}));
  const contextSaved=await finish(contextOnly);assert.deepEqual(contextSaved.files,b.files);
  const noChange=await c.request(route(b,'reassessment-preview'),{intent:{selection:(await inspect(b)).selection,...judgment('updated',{context:contextSaved.return_reassessment.context})}});
  assert.equal(noChange.data.error,'reassessment_update_unchanged');
  const l=await preview(b,judgment('deferred',{context:'Need an operational observation.'})),r=await preview(b,judgment('retained',{context:'Retain the operational hold.'}));
  const races=await Promise.all([commit(l),commit(r)]);assert.deepEqual(races.map(x=>x.status).sort(),[200,409]);
  const winner=races.find(x=>x.status===200).data.saved;
  assert.equal((await req(route(b,'history'))).revisions.length,winner.revision);
  // File insertion failure must roll the new revision back, leaving its ticket unknown.
  const broken=await preview(a,judgment('updated',{name:'choice.md',text:'Another selected output.'}));
  await server.db.prepare("CREATE TRIGGER consumer_file_fault BEFORE INSERT ON web_planning_file BEGIN SELECT RAISE(ABORT,'controlled-consumer-file-fault'); END").run();
  assert.equal((await commit(broken)).status,503);assert.equal((await resolve(broken)).outcome,'unknown');
  await server.db.prepare('DROP TRIGGER consumer_file_fault').run();
  assert.equal((await resolve(broken)).ticket_expired,false);
  try{
    await server.setOptions({script:advancedClock(server.code,2)});
    const later=await client(server);
    const check=async op=>(await later.request(route(op,'reassessment-resolve'),{ticket:op.ticket})).data;
    const unknownAfterExpiry=await check(broken);
    assert.equal(unknownAfterExpiry.outcome,'unknown');assert.equal(unknownAfterExpiry.ticket_expired,true);
    const retry=await later.request(route(broken,'reassessment-save'),{ticket:broken.ticket,intent:broken.intent});
    assert.equal(retry.status,409);assert.equal(retry.data.error,'save_ticket_expired');
    assert.equal((await check(p)).saved.fingerprint,aAfter.fingerprint);
    assert.equal((await check(competing)).outcome,'not_saved');
  }finally{await server.setOptions({script:server.code});}
  passed('expired reassessment tickets still distinguish unobserved requests, confirmed saves and proven stale noncommits');
  assert.equal((await req(route(a,'history'))).revisions.length,aAfter.revision);
  const ended=await finish(await preview(a,judgment('ended',{context:'Current use ended; keep the earlier selection historical.'})));
  assert.deepEqual(ended.files,[a.files[0]]);assert.equal((await resolve(broken)).outcome,'not_saved');
  const aView=(await req(route(a,'exchanges'))).decisions[0];assert.equal(aView.current.status,'ended');assert.equal(aView.current.output,null);assert(aView.download);
  const stillB=(await req(route(b,'exchanges'))).decisions[0];assert.equal(stillB.current.output.digest,b.return_use.output.digest);
  passed('consumer CAS: unrelated source movement, context-only update, no-op refusal, concurrent destination writes, atomic file failure and end-use preserve other consumers');
  await checkReturnSelection({start,client,c,req,create,edit,inspect,judgment,preview,finish,resolve,first:view.selection,old});
  passed('consumer selection: ending a removed adoption preserves an identical independent return, its attribution, replay and v0.9 recovery');
  const earlierUse=await use('Recheck access after repairs','Keep the original preparation pending a second inspection.');
  await checkRecordedReferences({create,req,c,server,participant,earlierUse,
    reassess:async selection=>finish(await preview(earlierUse,judgment('retained'),selection))});
  passed('direct recorded references: separate return used as evidence, exact occurrence, mixed ordered pages, private access, read-only inspection and erasure');
  const exported=await req(route(a,'export'));assert.equal(exported.format,'web_planning_export.v0.9');
  assert.deepEqual(exported.revisions.slice(0,aBefore.revisions.length),aBefore.revisions);for(const f of aBefore.files)assert(exported.files.some(g=>canonical(g)===canonical(f)));
  assert((await c.request(route(a,'reading-export'))).data.includes('Consumer reassessment: ended'));
  await req(route(evidence,'erase'),{expected:headBinding(advanced),confirm:'erase-whole-work'});
  const srcHead=(await req(route(src))).saved;await req(route(src,'erase'),{expected:headBinding(srcHead),confirm:'erase-whole-work'});
  const unavailable=await inspect(a);assert.equal(unavailable.origin.status,'unavailable');assert.equal(unavailable.evidence.status,'unavailable');assert.equal(unavailable.current.status,'ended');
  assert.equal(unavailable.evidence_comparison, null);
  const missingForB=await inspect(b);assert.equal(missingForB.origin.status,'unavailable');assert.equal(missingForB.current.status,'selected');assert.deepEqual(missingForB.current.output,b.return_use.output);
  const available=await create('Independent saved operational condition',[{name:'condition.txt',role:'source',data:Buffer.from('Production activation remains unobserved.').toString('base64')}]);
  const independent=await preview(b,judgment('retained',{context:'Retain HOLD with an unavailable original and explicitly selected available condition.'}),{ref:reference(available),kind:'file',index:0});
  const independentSaved=await finish(independent);assert.deepEqual(independentSaved.files,b.files,'missing origin cannot erase or prevent independent destination judgment');
  await edit(independentSaved,d=>{d.files=d.files.filter(f=>f.name!=='choice.md');});
  const deselected=(await req(route(b,'exchanges'))).decisions[0];assert.equal(deselected.current.status,'no_longer_selected');assert.equal(deselected.current.output,null);assert(deselected.download);
  assert.equal((await resolve(p)).saved.fingerprint,aAfter.fingerprint);assert.equal((await finish(p)).fingerprint,aAfter.fingerprint);
  const restoredServer=await start('restore-consumer'),restored=await client(restoredServer);
  const grantRow=await server.db.prepare('SELECT * FROM web_planning_participation WHERE grant_id=?').bind(grant.id).first();
  const grantKeys=Object.keys(grantRow);await restoredServer.db.prepare('INSERT INTO web_planning_participation ('+grantKeys.join(',')+') VALUES ('+grantKeys.map(()=>'?').join(',')+')').bind(...Object.values(grantRow)).run();
  const restore=await restored.request('/api/reconstruct-exchange',{export:exported,confirm:'reconstruct-empty-store'});assert.equal(restore.status,200,JSON.stringify(restore.data));assert.equal(restore.data.saved.fingerprint,ended.fingerprint);
  assert((await restoredServer.db.prepare('SELECT revoked_at FROM web_planning_participation WHERE grant_id=?').bind(grant.id).first()).revoked_at);
  const reentered=(await restored.request(route(a,'exchanges'))).data.decisions[0];assert.equal(reentered.current.status,'ended');assert.equal(reentered.returned.fingerprint,returned.data.item.ref.fingerprint);
  assert.equal((await restored.request(reentered.download)).data,(await c.request(aView.download)).data);
  const restoredOld=await client(await start('restore-old-consumer'));
  const oldRestore=await restoredOld.request('/api/reconstruct-exchange',{export:aBefore,confirm:'reconstruct-empty-store'});assert.equal(oldRestore.status,200,JSON.stringify(oldRestore.data));
  assert.deepEqual((await restoredOld.request(route(a,'export'))).data,aBefore);
  const forged=structuredClone(exported);forged.revisions.at(-1).return_reassessment.use=reference(b);forged.fingerprint=hash(canonical(Object.fromEntries(Object.entries(forged).filter(([k])=>k!=='fingerprint'))));
  assert.notEqual((await (await client(await start('refuse-forged-consumer'))).request('/api/reconstruct-exchange',{export:forged,confirm:'reconstruct-empty-store'})).status,200);
  passed('consumer recovery: original/evidence erasure disclosure, exact replay after erasure, independent v0.9 reconstruction and unchanged v0.8 exports');
  console.log(JSON.stringify({consumer_reassessment:{old_output:a.return_use.output,new_output:aAfter.return_reassessment.output,retained_output:bAfter.return_reassessment.output,
    a:reference(aAfter),b:reference(bAfter),ended:reference(ended),original_disposition:'deferred',authentication:'controlled local owner and separate recipient',hosted_adoption:false}}));
}

async function checkReturnSelection({start,client,c,req,create,edit,inspect,judgment,preview,finish,resolve,first,old}){
  const adopt=async(saved,selection)=>{
    const draft=await prepareReturnDraft(req,selection,{decision:'unchanged',name:'chosen.md',
      rationale:'Keep this exact reply.',next_action:'Inspect the basis.'},{saved});
    return (await req(route(saved,'save'),draft.body)).saved;
  };
  const a=await adopt(await create('Review independent returns',[{name:'other.txt',role:'source',data:'YQ=='}]),first);
  const removed=await edit(a,d=>d.files.pop());
  const request=await req(route(removed,'exchanges/save'),{kind:'request',basis:null,expected:headBinding(removed),
    request_key:randomUUID(),message:'Check this independently.',next_action:'',files:[old]});
  const reply=await req(route(removed,'exchanges/save'),{kind:'return',basis:request.item.ref,expected:request.head,
    request_key:randomUUID(),message:'Independent reply.',next_action:'Review this return.',files:[old]});
  const second=await req(route(removed,'inspect-return'),{returned:reply.item.ref,index:0,after:null});
  const b=await adopt((await req(route(removed))).saved,second.selection);
  assert.deepEqual(a.files,b.files);
  assert.notDeepEqual(a.return_use.returned,b.return_use.returned);
  assert.deepEqual(b.relations.file_materials.at(-1).from,b.return_use.returned);
  const statuses=async()=> (await req(route(b,'exchanges'))).decisions.map(d=>d.current.status);
  assert.deepEqual(await statuses(),['no_longer_selected','selected']);
  const view=await inspect(a);
  assert.equal(view.current.download,null);
  const refuse=async choice=>(await c.request(route(a,'reassessment-preview'),{intent:{selection:view.selection,...choice}})).data.error;
  assert.equal(await refuse(judgment('retained')),'current_output_unavailable');
  assert.equal(await refuse(judgment('updated',{name:'chosen.md',text:'Overwrite the other output.'})),'return_output_name_in_use');
  const independent=await preview(a,judgment('updated',{name:'another.md',text:'Independent output.'}));
  assert.deepEqual(independent.payload.files.slice(0,-1),b.files);
  const end=await preview(a,judgment('ended'));
  assert.deepEqual(end.payload.files,b.files);
  const saved=await finish(end);
  assert.deepEqual(saved.relations,b.relations);
  assert.deepEqual(await statuses(),['ended','selected']);
  assert.equal((await resolve(end)).saved.fingerprint,saved.fingerprint);
  assert.equal((await finish(end)).fingerprint,saved.fingerprint);
  const {resume}=await req(route(saved));
  assert.equal(resume.adoption.status,'ended');
  assert.deepEqual(resume.other_adoptions.map(o=>o.decision.basis),[reference(b)]);
  assert.equal((await c.request(resume.other_adoptions[0].adoption.file.download)).data,Buffer.from(old.data,'base64').toString());

  // The previous v0.9 writer removed the identical later selection. Recover
  // its actual sealed history without losing access to either earlier file.
  const exported=await req(route(saved,'export'));
  const legacy=count=>{
    const payload={...end.payload,files:b.files.slice(0,count),
      relations:{...b.relations,file_materials:b.relations.file_materials.slice(0,count)}};
    const last=makeRevision(b,b.work_id,headBinding(b),saved.request_key,payload,saved.recorded_at);
    return exportFiles([...exported.revisions.slice(0,-1),last],exported.files);
  };
  const restore=await client(await start('restore-previous-selection'));
  const reconstruct=body=>restore.request('/api/reconstruct-exchange',{export:body,confirm:'reconstruct-empty-store'});
  assert.equal((await reconstruct(legacy(0))).data.error,'reassessment_preserve_saved_work','unrelated removal must still fail');
  const original=legacy(1);
  assert.equal((await reconstruct(original)).status,200);
  assert.deepEqual((await restore.request(route(b,'export'))).data,original);
  const previous=(await restore.request(route(b,'exchanges'))).data.decisions;
  assert.deepEqual(previous.map(d=>d.current.status),['ended','no_longer_selected']);
  for(const decision of previous)assert.equal((await restore.request(decision.download)).data,Buffer.from(old.data,'base64').toString());
}

async function checkRecordedReferences({create,req,c,server,participant,earlierUse,reassess}) {
  const correction=file('access.md','The entrance repair was observed. Recheck opening hours before using it.\r\n');
  const source=await create('Check the repaired entrance',[{name:correction.name,role:'results',data:correction.data}]);
  let head=headBinding(source);
  async function exchange(kind,basis,files) {
    const saved=await req(route(source,'exchanges/save'),{kind,basis,expected:head,request_key:randomUUID(),
      message:'Check the entrance',next_action:kind==='return'?'Verify opening hours':'',files});
    head=saved.head;
    return saved.item.ref;
  }
  const request=await exchange('request',null,[correction]);
  const selected=await exchange('return',request,[correction,{...correction,name:'second-copy.md'}]);
  const otherRequest=await exchange('request',null,[correction]);
  const otherReturn=await exchange('return',otherRequest,[correction]);
  const path=route(source,'inspect-return');
  const input={view:'references',returned:selected,index:0,after:null};
  const references=(overrides={})=>req(path,{...input,...overrides});
  const originalChoices=()=>req(path,{returned:selected,index:0,after:null});
  const original=await originalChoices();
  assert.equal(original.decision_scope,'original_return_choices');
  assert.notEqual(earlierUse.return_use.original.file.digest,original.selection.original.file.digest);
  assert.deepEqual(source.files[0],original.selection.original.file);
  await reassess({ref:selected,kind:'file',index:0});
  const sibling=await reassess({ref:selected,kind:'return',index:1});
  assert.deepEqual(await references(),{scope:'direct_recorded_references',
    source:{ref:selected,index:0,file:original.selection.original.file},items:[],next:null});
  assert.deepEqual((await references({index:1})).items.map(i=>i.destination),[reference(sibling)]);

  const pick={ref:selected,kind:'return',index:0};
  const citation=await reassess(pick);
  const {decision,rationale,limits,next_action}=citation.return_reassessment;
  assert.deepEqual((await references()).items,[{kind:'return_reassessment',destination:reference(citation),
    use:reference(earlierUse),goal:earlierUse.definition.goal,decision,rationale,limits,next_action}]);
  assert.deepEqual((await references({returned:otherReturn})).items,[]);
  assert.deepEqual((await originalChoices()).decisions,[]);
  const initialRef=earlierUse.return_use.returned;
  const initial=(await req(route(initialRef,'inspect-return'),{...input,returned:initialRef,index:earlierUse.return_use.index})).items;
  assert(initial.every(i=>i.kind==='return_use'));
  assert.deepEqual(initial.find(i=>i.destination.fingerprint===earlierUse.fingerprint).use,reference(earlierUse));
  assert.equal(initial.find(i=>i.decision==='deferred').use,null);
  assert.equal((await participant.request(path,input)).status,403);
  assert.equal((await c.request(path,{...input,project_id:randomUUID()})).status,403);
  assert.equal((await c.request(path,input,{cookie:''})).status,403);
  assert.equal((await c.request(path,{...input,index:2})).data.error,'return_selection_unavailable');
  assert.equal((await c.request(path,{...input,after:{work_id:source.work_id,revision:0}})).data.error,'invalid_return_cursor');

  const args=[source.workspace_id,source.project_id,selected.fingerprint,0,'',0];
  const plan=(await server.db.prepare('EXPLAIN QUERY PLAN '+returnReferencesQuery).bind(...args,...args).all()).results;
  for(const index of ['web_planning_return_destination','web_planning_return_reassessment_evidence'])
    assert(plan.some(row=>row.detail.includes('SEARCH')&&row.detail.includes(index)),JSON.stringify(plan));
  assert(!plan.some(row=>row.detail.includes('TEMP B-TREE')),JSON.stringify(plan));

  // The same destination records both kinds, with a choice at the page boundary.
  const recorded=[citation];
  while(recorded.length<9)recorded.push(await reassess(pick));
  const chosen=await prepareReturnDraft(req,original.selection,{decision:'unchanged',name:'repair-observation.md',
    rationale:'Include this observation in the preparation.',next_action:'Confirm opening hours.'},{saved:recorded.at(-1)});
  const adoption=(await req(route(chosen,'save'),chosen.body)).saved;
  recorded.push(adoption,await reassess(pick));
  const before=await req(route(earlierUse,'export'));
  const page=await references(),last=await references({after:page.next});
  assert.equal(page.items.length,10);
  assert.deepEqual(page.next,{work_id:adoption.work_id,revision:adoption.revision});
  assert.deepEqual([...page.items,...last.items].map(item=>item.destination),recorded.map(reference));
  assert.equal(page.items[9].kind,'return_use');
  assert.deepEqual(page.items[9].use,reference(adoption));
  assert.equal(last.items[0].kind,'return_reassessment');
  assert.deepEqual(last.items[0].use,reference(earlierUse));
  assert.equal(last.next,null);
  assert.deepEqual((await originalChoices()).decisions.map(d=>d.destination),[reference(adoption)]);
  assert.deepEqual(await req(route(earlierUse,'export')),before);

  const latest=recorded.at(-1);
  await server.db.prepare("UPDATE web_planning_revision SET envelope=json_set(envelope,'$.return_reassessment.limits','damaged') WHERE workspace_id=? AND project_id=? AND work_id=? AND revision=?")
    .bind(latest.workspace_id,latest.project_id,latest.work_id,latest.revision).run();
  assert.equal((await c.request(path,{...input,after:page.next})).data.error,'history_integrity');
  await server.db.prepare('UPDATE web_planning_revision SET envelope=? WHERE workspace_id=? AND project_id=? AND work_id=? AND revision=?')
    .bind(canonical(latest),latest.workspace_id,latest.project_id,latest.work_id,latest.revision).run();
  await req(route(earlierUse,'erase'),{expected:headBinding(latest),confirm:'erase-whole-work'});
  assert.deepEqual((await references()).items,[]);
  await req(route(source,'erase'),{expected:head,confirm:'erase-whole-work'});
  assert.equal((await c.request(path,input)).status,410);
}
