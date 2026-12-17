import assert from 'node:assert/strict';
import test from 'node:test';
import {join} from 'node:path';
import {prepareDesignReview,assessDesignReview,designStudyClips} from '../apps/web_planning/src/design-review.mjs';
import {planningDraft} from '../apps/augnes_apps/scripts/planning-notes.mjs';
import {headBinding} from '../apps/web_planning/src/contract.ts';
import {createCanonicalTestResourceRoot,cleanupCanonicalTestResources} from './canonical-test-environment.mjs';
import {startLocal} from './web-planning-local-runtime.mjs';
import {projectBindings,projectInput,projectOk,projectSession} from './web-planning-project-checks.mjs';

const identity = {origin:'https://example.test',workspace_id:'workspace',project_id:'project',
  work_id:'work',revision:2,fingerprint:'sha256:'+'1'.repeat(64)};
const file = {name:'Private source.mp4',bytes:42,digest:'sha256:'+'2'.repeat(64)};
const answer = (binding,recording_sha256=file.digest) => ({binding,recording_sha256,choice:'B',words:'Put it here.',start_s:3.1,end_s:4.3,
  pointer:'On B',uncertainty:'Approximate interval'});

test('one selected source, portable request, no acceptance authority',async()=>{
  const request=await prepareDesignReview(identity,file);
  const reply=answer(request.binding);
  assert.equal(request.requested_model,'gpt-6.3-astra');
  assert(!JSON.stringify(request).includes(file.digest));
  const assess=(packet,value)=>assessDesignReview(packet,value,file,identity.revision);
  const output=assess(request,reply);
  assert.equal(output.provenance,'imported_unverified');
  assert.equal(output.label,'Unclassified / needs review');
  assert.equal(output.observed_at,null);
  assert.match(output.text,/3.1–4.3/);
  for(const changed of [{origin:'https://other.test'},{workspace_id:'elsewhere'},{project_id:'other'},
    {work_id:'different'},{revision:3},{fingerprint:'sha256:'+'4'.repeat(64)}]){
    const other=await prepareDesignReview({...identity,...changed},file);
    assert.throws(()=>assess(other,reply),/mismatch/);
  }
  const other=await prepareDesignReview(identity,{...file,name:'renamed.mp4'});
  assert.throws(()=>assess(other,reply),/mismatch/);
  for(const invalid of [{choice:'approved'},{approved:true},{choice:'A | B | uncertain'},{pointer:''},
    {words:'unavailable'},{start_s:-1},{end_s:1},{start_s:null,end_s:null},{end_s:'5'},
    {pointer:'line\nbreak'},{words:'x'.repeat(161)},{uncertainty:'\u202e'}]){
    assert.throws(()=>assess(request,{...reply,...invalid}),/invalid_design_review/);
  }
  const unknown=assess(request,{...reply,choice:'uncertain',words:'unavailable',start_s:null,end_s:null});
  assert.match(unknown.text,/uncertain/);
  assert.doesNotMatch(JSON.stringify(request),/Private source|example\.test|workspace_id|project_id|work_id/);
});

test('the timing control remains distinct and both recordings have six-second bounds',async()=>{
  for (const [sha,role,duration] of designStudyClips){
    const clip={...file,digest:sha};
    const packet=await prepareDesignReview(identity,clip);
    const read=reply=>assessDesignReview(packet,reply,clip,identity.revision);
    const valid=answer(packet.binding,sha);
    assert.throws(()=>read({...valid,end_s:duration+0.1}),/invalid_design_review/);
    assert.throws(()=>read({...valid,recording_sha256:designStudyClips.find(([digest])=>digest!==sha)[0]}),/mismatch/);
    const note=read({...valid,end_s:duration});
    assert(note.source.includes(role)&&note.source.includes('revision 2'));
    assert(!JSON.stringify(packet).includes(role));
  }
});

test('scoped saved file → read-only assessment → draft → explicit normal save → reopen',async()=>{
  const owner=createCanonicalTestResourceRoot('ag-resource-test-');
  let server;
  try{
    server=await startLocal({root:join(owner.root,'worker'),bindings:projectBindings()});
    const entry=await projectSession(server,'A');
    const {project,saved:first}=await projectOk(entry,'/api/projects',projectInput('A'));
    const client=await projectSession(server,'A',project);
    const path='/api/work/'+first.work_id;
    async function save(head,draft){
      const {ticket}=await projectOk(client,path+'/ticket',{...draft,expected:headBinding(head)});
      return (await projectOk(client,path+'/save',{...draft,ticket})).saved;
    }
    const draft=planningDraft(first);
    // These byte fixtures test transport and scope only. The host reads real recordings separately.
    draft.files=['private.mp4','control.MP4','notes.txt'].map((name,i)=>({name,role:'source',
      data:Buffer.from('Private source body '+i).toString('base64')}));
    const head=await save(first,draft), route=path+'/design-review';
    const body={action:'prepare',index:0,expected:headBinding(head)};
    const packet=await projectOk(client,route,body);
    assert(!JSON.stringify(packet).includes(head.files[0].digest));
    assert.doesNotMatch(JSON.stringify(packet),/PRIVATE_PURPOSE|private\.mp4|control\.MP4|Private source body/);
    const result={...body,action:'assess',answer:answer(packet.binding,head.files[0].digest)};
    const refused=async (input,status,code)=>{
      const response=await client.request(route,input);
      assert.equal(response.status,status);
      if(code)assert.equal(response.data.error,code);
    };
    await refused({...body,index:2},422,'design_recording_missing');
    await refused({...body,index:3},422);
    await refused({...body,index:'0'},422);
    await refused({...body,index:-1},422);
    await refused({...result,answer:{...result.answer,recording_sha256:head.files[1].digest}},409,'design_review_mismatch');
    await refused({...result,index:1},409,'design_review_mismatch');
    await refused({...result,answer:{...result.answer,approved:true}},422);
    await refused({...result,answer:{...result.answer,words:'x'.repeat(9000)}},413);
    const other=await projectOk(entry,'/api/projects',projectInput('B'));
    const isolated=await projectSession(server,'A',other.project);
    assert.equal((await isolated.request(route,body)).status,404);
    const {note}=await projectOk(client,route,result);
    assert.deepEqual((await projectOk(client,path)).saved,head);
    const update=planningDraft(head);
    update.notes.push(note);
    update.material_edits.push({adapts:null,dependencies:[]});
    const next=await save(head,update);
    await refused(result,409,'refresh_required');
    const reentry=await projectSession(server,'A',project);
    const reopened=(await projectOk(reentry,path)).saved;
    assert.equal(reopened.revision,head.revision+1);
    assert.equal(reopened.fingerprint,next.fingerprint);
    assert.deepEqual(reopened.files,head.files);
    assert(planningDraft(reopened).notes.some(n=>n.text===note.text && n.provenance==='imported_unverified'));
    assert.equal(server.externalRequests(),0);
  }finally{
    try{await server?.close();}finally{assert(cleanupCanonicalTestResources([owner]).every(item=>item.completed));}
  }
});
