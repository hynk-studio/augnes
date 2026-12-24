import assert from 'node:assert/strict';
import test from 'node:test';
import {join} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readReviewFile,readReviewSource} from '../apps/augnes_apps/scripts/host-review-input.mjs';
import {prepareRecordingReview,assessRecordingReview,recordingStudy} from '../apps/web_planning/src/recording-review.mjs';
import {planningDraft} from '../apps/augnes_apps/scripts/planning-notes.mjs';
import {headBinding} from '../apps/web_planning/src/contract.ts';
import {createCanonicalTestResourceRoot,cleanupCanonicalTestResources} from './canonical-test-environment.mjs';
import {startLocal} from './web-planning-local-runtime.mjs';
import {projectBindings,projectInput,projectOk,projectSession} from './web-planning-project-checks.mjs';

const identity = {origin:'https://example.test',workspace_id:'workspace',project_id:'project',
  work_id:'work',revision:2,fingerprint:'sha256:'+'1'.repeat(64)};
const file = {name:'Private source.mp4',bytes:42,digest:'sha256:'+'2'.repeat(64)};
const question = 'What changed when the second beep sounded?';
const answer = (binding,recording_sha256=file.digest) => ({binding,recording_sha256,finding:'The light went out.',audio:'A second beep.',start_s:3.1,end_s:4.3,
  visual:'Green light goes dark',uncertainty:'Approximate interval'});

test('one selected source, portable request, no acceptance authority',async()=>{
  const request=await prepareRecordingReview(identity,file,question);
  const reply=answer(request.binding);
  assert.equal(request.format,'augnes.recording-review.v1');
  assert.equal(request.question,question);
  assert.doesNotMatch(JSON.stringify(request),/requested_model|astra|fallingwater|A or B/i);
  assert(!JSON.stringify(request).includes(file.digest));
  const assess=(packet,value)=>assessRecordingReview(packet,value,file,identity.revision);
  const output=assess(request,reply);
  assert.equal(output.provenance,'imported_unverified');
  assert.equal(output.label,'Unclassified / needs review');
  assert.equal(output.observed_at,null);
  assert.match(output.text,/3.1–4.3/);
  for(const value of [question,reply.audio,reply.visual,reply.finding,reply.uncertainty,request.binding.challenge])
    assert(output.text.includes(value));
  const changedQuestion=await prepareRecordingReview(identity,file,'Did the light flash before the first beep?');
  assert.throws(()=>assess(changedQuestion,reply),/mismatch/);
  for (const invalid of [undefined,' ','x'.repeat(241),'first\nsecond'])
    await assert.rejects(prepareRecordingReview(identity,file,invalid),/invalid_recording_review/);
  for (const invalid of [{name:'movie.txt'},{bytes:0},{bytes:262145},{digest:'wrong'}])
    await assert.rejects(prepareRecordingReview(identity,{...file,...invalid},question),/invalid_recording_review/);
  for(const changed of [{origin:'https://other.test'},{workspace_id:'elsewhere'},{project_id:'other'},
    {work_id:'different'},{revision:3},{fingerprint:'sha256:'+'4'.repeat(64)}]){
    const other=await prepareRecordingReview({...identity,...changed},file,question);
    assert.throws(()=>assess(other,reply),/mismatch/);
  }
  const other=await prepareRecordingReview(identity,{...file,name:'renamed.mp4'},question);
  assert.throws(()=>assess(other,reply),/mismatch/);
  for(const invalid of [{approved:true},{finding:''},{audio:null},{visual:null},{visual:''},{end_s:3601},
    {audio:'unavailable'},{start_s:-1},{end_s:1},{start_s:null,end_s:null},{end_s:'5'},
    {visual:'line\nbreak'},{audio:'x'.repeat(201)},{uncertainty:'\u202e'}]){
    assert.throws(()=>assess(request,{...reply,...invalid}),/invalid_recording_review/);
  }
  const unknown=assess(request,{...reply,finding:null,audio:null,start_s:null,end_s:null});
  assert.match(unknown.text,/Uncertain/);
  assert.match(unknown.text,/Audio — Unavailable/);
  assert.doesNotMatch(JSON.stringify(request),/Private source|example\.test|workspace_id|project_id|work_id/);
});

test('the timing control remains distinct and both recordings have six-second bounds',async()=>{
  for (const [sha,role,duration] of recordingStudy.clips){
    const clip={...file,digest:sha};
    const packet=await prepareRecordingReview(identity,clip);
    const read=reply=>assessRecordingReview(packet,reply,clip,identity.revision);
    assert.equal(packet.question,recordingStudy.question);
    const valid={...answer(packet.binding,sha),audio:'Put it here.',visual:'Pointer over B',finding:'B'};
    assert.throws(()=>read({...valid,finding:'approved'}),/invalid_recording_review/);
    const custom=await prepareRecordingReview(identity,clip,'When does the pointer first move?');
    assert.throws(()=>assessRecordingReview(custom,valid,clip,2),/mismatch/);
    assert.match(assessRecordingReview(custom,{...valid,binding:custom.binding,finding:'During speech.'},clip,2).text,/During speech/);
    assert.throws(()=>read({...valid,end_s:duration+0.1}),/invalid_recording_review/);
    assert.throws(()=>read({...valid,recording_sha256:recordingStudy.clips.find(([digest])=>digest!==sha)[0]}),/mismatch/);
    const note=read({...valid,end_s:duration});
    assert(note.source.includes(role)&&note.source.includes('revision 2'));
    assert(!JSON.stringify(packet).includes(role));
  }
});

test('larger Native sources do not enlarge existing setup or answer reads',async()=>{
  const owner=createCanonicalTestResourceRoot('ag-resource-test-');
  try{
    const path=join(owner.root,'selected.mp4'), bytes=Buffer.alloc(65537);
    await writeFile(path,bytes,{flag:'wx'});
    assert.deepEqual(await readReviewSource(path,262144),bytes);
    await assert.rejects(readReviewSource(path,65536),/size limit/);
    await assert.rejects(readReviewFile(path,262144),/size limit/);
    await assert.rejects(readReviewFile(path,4096),/size limit/);
    await writeFile(path,'{}');
    await assert.rejects(readReviewFile(path,65537),/size limit/);
    assert.equal((await readReviewFile(path,4096)).toString(),'{}');
  }finally{assert(cleanupCanonicalTestResources([owner]).every(item=>item.completed));}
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
    // Transport fixtures only. No decoding, inference or model identity is asserted.
    draft.files=['private.mp4','control.MP4','notes.txt'].map((name,i)=>({name,role:'source',
      data:Buffer.from('Private source body '+i).toString('base64')}));
    const head=await save(first,draft), route=path+'/host-review';
    const body={action:'prepare',kind:'recording',question,index:0,expected:headBinding(head)};
    const packet=await projectOk(client,route,body);
    assert(!JSON.stringify(packet).includes(head.files[0].digest));
    assert.doesNotMatch(JSON.stringify(packet),/PRIVATE_PURPOSE|private\.mp4|control\.MP4|Private source body/);
    const result={...body,action:'assess',answer:answer(packet.binding,head.files[0].digest)};
    const refused=async (input,status,code)=>{
      const response=await client.request(route,input);
      assert.equal(response.status,status);
      if(code)assert.equal(response.data.error,code);
    };
    const palmer=await projectOk(client,route,{action:'prepare',host:'other',expected:headBinding(head)});
    assert.equal(palmer.evidence.rows.length,8);
    // A Palmer file issued before the recording review must remain usable.
    const {study,method_revision,source}=palmer.evidence;
    const prior=['augnes_palmer_host_request.v1',server.env.APP_ORIGIN,project.workspace_id,project.project_id,
      head.work_id,head.revision,head.fingerprint,'other',study,method_revision,source.revision,source.sha256];
    assert.deepEqual(palmer.binding,{...headBinding(head),
      challenge:'sha256:'+createHash('sha256').update(JSON.stringify(prior)).digest('hex')});
    assert.notEqual(palmer.binding.challenge,packet.binding.challenge);
    await refused({...result,question:'Who spoke first?'},409,'recording_review_mismatch');
    await refused({...result,answer:{...result.answer,binding:palmer.binding}},409,'recording_review_mismatch');
    await refused({...body,question:' '},422,'invalid_recording_review');
    await refused({...body,host:'other'},422,'invalid_fields');
    await refused({...body,index:2},422,'recording_missing');
    await refused({...body,index:3},422);
    await refused({...body,index:'0'},422);
    await refused({...body,index:-1},422);
    await refused({...result,answer:{...result.answer,recording_sha256:head.files[1].digest}},409,'recording_review_mismatch');
    await refused({...result,index:1},409,'recording_review_mismatch');
    await refused({...result,answer:{...result.answer,approved:true}},422);
    await refused({...result,answer:{...result.answer,audio:'x'.repeat(9000)}},413);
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
