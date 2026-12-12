// Run with node --import tsx --test scripts/test-web-planning-work-resume.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readWorkResume } from '../apps/web_planning/src/work-resume.ts';
import { reference } from '../apps/web_planning/src/contract.ts';

const id='11223344-5566-4788-89aa-bbccddeeff00';
const fingerprint=n=>'sha256:'+String(n).padStart(64,'0');
const file=(name,n)=>({name, role:'source', bytes:3, digest:fingerprint(n)});
const original=file('observations.txt',10), returned=file('observations.txt',20);
const adopted={...returned,name:'checked.txt'};
const note={source_ref:fingerprint(8),why_included:'Next check',bounded_summary:'Wait for the return.'};
const row=(revision,extra={})=>({work_id:id,revision,fingerprint:fingerprint(revision),sources:[note],...extra});
const rows=[row(1),row(2,{exchange:{kind:'request',artifacts:[{file:original,media_type:'text/plain'}],next_action:'Await response.'}})];
rows.push(row(3,{exchange:{kind:'return',basis:reference(rows[1]),artifacts:[{file:returned,media_type:'text/plain'}],next_action:'Measure before reuse.'}}));
rows.push(row(4,{files:[adopted],return_use:{request:reference(rows[1]),request_basis:reference(rows[0]),returned:reference(rows[2]),
  original:rows[2].exchange.artifacts[0],index:0,output:adopted,decision:'unchanged',next_action:'Verify the latest measurement.'}}));

test('an administrative save preserves the decision basis and both distinct file occurrences',async()=>{
  const view=await readWorkResume({},[...rows,row(5,{files:[adopted]})]);
  assert.equal(view.head.revision,5);
  assert.deepEqual(view.next_steps,[{kind:'owner_decision',text:'Verify the latest measurement.',basis:reference(rows[3])}]);
  assert.equal(view.originals.files[0].digest,original.digest);
  assert.equal(view.originals.files[0].download,'/api/work/'+id+'/exchange-files/2/'+fingerprint(2).slice(7)+'/0');
  assert.equal(view.adoption.file.digest,returned.digest);
  assert.equal(view.adoption.file.download,'/api/work/'+id+'/files/5/'+fingerprint(5).slice(7)+'/0');
  assert.equal(view.permission.can_record_owner_decision,true);
});

test('ordinary re-selection and same-byte source changes cannot reactivate an earlier adoption',async()=>{
  const saved=rows[3];
  const material={file:adopted,kind:'incorporated',from:reference(rows[2])};
  const adoption={...saved,relations:{file_materials:[material]}};
  const chain=[...rows.slice(0,-1),adoption];
  const unlinked=row(5,{files:[]});
  const uploaded=row(6,{files:[adopted],relations:{file_materials:[{file:adopted,kind:'authored',from:null}]}});
  const separate=row(5,{files:[adopted],relations:{file_materials:[{...material,from:reference(rows[1])}]}});
  const replaced=row(5,{files:[adopted],relations:{file_materials:[material],review:{target:reference(adoption),
    source:material.from,file_selection:{target:[],source:[adopted]}}}});
  const later=row(7,{files:[adopted],relations:uploaded.relations,return_use:{...adoption.return_use,decision:'declined',output:null}});
  for(const suffix of [[unlinked,uploaded],[separate],[replaced]]){
    const view=await readWorkResume({},[...chain,...suffix]);
    assert.deepEqual(view.adoption,{status:'no_longer_selected',file:null});
  }
  const newer=await readWorkResume({},[...chain,unlinked,uploaded,later]);
  assert.deepEqual(newer.other_adoptions,[]);
  const reauthored=row(6,{...uploaded,return_reassessment:{use:reference(adoption),decision:'updated',output:adopted,next_action:'Verify.'}});
  const shared=await readWorkResume({},[...chain,unlinked,reauthored,later],{role:'read-work-v1',grant_id:id,remaining_updates:0});
  assert.deepEqual(shared.other_adoptions.map(v=>v.decision.basis),[reference(reauthored)]);
  assert.match(shared.other_adoptions[0].adoption.file.download,/^\/api\/continuation\//);
});

test('a reassessment, a later proposal and current selection have separate meanings',async()=>{
  const reassessed=row(5,{files:[adopted],return_reassessment:{use:reference(rows[3]),output:adopted,decision:'retained',next_action:'Check the replacement table.'}});
  const update=row(6,{files:[adopted],continuation:{next_action:'Publish immediately.'}});
  const view=await readWorkResume({},[...rows,reassessed,update],{role:'read-work-v1',grant_id:id,remaining_updates:0});
  assert.deepEqual(view.next_steps.map(s=>[s.kind,s.text,s.basis.revision]),
    [['recipient_proposal','Publish immediately.',6],['owner_decision','Check the replacement table.',5]]);
  assert.equal(view.permission.can_record_owner_decision,false);
  assert.equal(view.permission.can_submit_recipient_update,false);
  assert.match(view.originals.files[0].download,/^\/api\/continuation\//);
  assert.match(view.adoption.file.download,/^\/api\/continuation\//);
  const ended=await readWorkResume({},[...rows,row(5,{return_reassessment:{use:reference(rows[3]),output:null,decision:'ended',next_action:'Reopen only on new evidence.'}})]);
  assert.deepEqual(ended.adoption,{status:'ended',file:null});
  const removed=await readWorkResume({},[...rows,row(5,{files:[{...adopted,digest:fingerprint(22)}]})]);
  assert.deepEqual(removed.adoption,{status:'no_longer_selected',file:null});
});

test('an empty work, an updated note and a source outside a shared grant',async()=>{
  const empty=await readWorkResume({},[row(1,{sources:[]})]);
  assert.deepEqual(empty.originals,{status:'none',files:[]});assert.equal(empty.adoption.file,null);assert.deepEqual(empty.next_steps,[]);
  const newNote={...note,source_ref:fingerprint(9),bounded_summary:'Compare corrected area units.'};
  const edit=await readWorkResume({},[...rows,row(5,{files:[adopted],sources:[newNote]})]);
  assert.equal(edit.next_steps[0].basis.revision,5);assert.equal(edit.next_steps[0].text,newNote.bounded_summary);
  const external=row(4,{...rows[3],return_use:{...rows[3].return_use,returned:{...reference(rows[2]),work_id:'another-work'}}});
  for(const remaining of [1,0]){
    const shared=await readWorkResume({},[...rows.slice(0,3),external],{grant_id:id,role:'continue-work-v1',remaining_updates:remaining});
    assert.deepEqual(shared.originals,{status:'unavailable',files:[]});
    assert.equal(shared.permission.can_record_owner_decision,false);
    assert.equal(shared.permission.can_submit_recipient_update,remaining>0);
  }
});

test('declining an independent second return leaves the first adoption and its original available',async()=>{
  const request=row(5,{files:[adopted],exchange:{kind:'request',artifacts:[{file:file('second.txt',30),media_type:'text/plain'}],next_action:''}});
  const reply=row(6,{files:[adopted],exchange:{kind:'return',basis:reference(request),artifacts:[{file:file('second.txt',31),media_type:'text/plain'}],next_action:''}});
  const declined=row(7,{files:[adopted],return_use:{request:reference(request),request_basis:reference(rows[3]),returned:reference(reply),index:0,
    original:reply.exchange.artifacts[0],decision:'declined',output:null,next_action:'Keep the first result.'}});
  const view=await readWorkResume({},[...rows,request,reply,declined]);
  assert.equal(view.adoption.status,'declined');assert.equal(view.adoption.file,null);
  assert.equal(view.other_adoptions.length,1);assert.equal(view.other_adoptions[0].originals.files[0].digest,original.digest);
  assert.equal(view.other_adoptions[0].adoption.file.digest,adopted.digest);
});

test('an unavailable external original leaves an authorized destination readable',async()=>{
  const external=row(4,{...rows[3],return_use:{...rows[3].return_use,returned:{...reference(rows[2]),work_id:'external'}}});
  const unavailable={DB:{prepare(){throw Error('Storage unavailable');}}};
  const view=await readWorkResume(unavailable,[...rows.slice(0,3),external]);
  assert.deepEqual(view.originals,{status:'unavailable',files:[]});
  assert.equal(view.adoption.file.digest,adopted.digest);
});

test('an answer to an earlier request keeps that request’s originals',async()=>{
  const later=row(3,{exchange:{kind:'request',artifacts:[{file:file('other.txt',77),media_type:'text/plain'}],next_action:''}});
  const answer=row(4,{exchange:{...rows[2].exchange,basis:reference(rows[1])}});
  const view=await readWorkResume({},[rows[0],rows[1],later,answer]);
  assert.equal(view.next_steps[0].basis.revision,4);
  assert.equal(view.originals.files[0].ref.revision,2);
  assert.equal(view.originals.files[0].digest,original.digest);
  const laterRequest=row(5,{files:[adopted],exchange:later.exchange});
  const after=await readWorkResume({},[...rows,laterRequest]);
  assert.equal(after.open_exchange.originals.files[0].name,'other.txt');
  assert.equal(after.originals.files[0].digest,original.digest);
  assert.equal(after.adoption.file.digest,adopted.digest);
});
