// Local, synthetic projection checks. No Worker, login or durable state.
import assert from 'node:assert/strict';
import { checkBrief } from './test-web-planning-brief.mjs';
import { checkTrials } from './test-web-planning-capability.mjs';
import { checkForecastContinuity } from './test-web-planning-outlook.mjs';
import { checkDecisionContinuity } from './test-web-planning-continuity.mjs';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const sources=await Promise.all(['chronicle-declarations.cjs','record-workspace.js.txt','chronicle-events.mjs',
  'chronicle-model.js.txt','chronicle-outlook.js.txt','chronicle-terms.js.txt','chronicle-continuity.js.txt','chronicle-impact.js.txt','chronicle-evidence.js.txt','chronicle-calendar.js.txt','chronicle-brief.js.txt','chronicle-capability.js.txt'].map(async name=>
  (await readFile(new URL('../apps/web_planning/src/'+name,import.meta.url),'utf8')).replace(/^export \{.*\};$/gm,'').replace(/^export function /gm,'function ')));
const {chronicleModel,chronicleCollection,chronicleColumns,chronicleTick,chronicleAgent,chronicleNote,chronicleDeclaration,chroniclePeriods,
    chronicleEdge,chroniclePreview,chronicleUsePreview,chronicleProvenance,chronicleFinder,chronicleRegister,chronicleImpact,chroniclePageOf,chronicleReviewPins,chronicleCaseKey,chronicleOutlook,chronicleOutlookValue,chronicleBrief,chronicleBriefText}=
  runInNewContext(sources.join('\n')+'\n;({chronicleModel,chronicleCollection,chronicleColumns,chronicleTick,chronicleAgent,chronicleNote,chronicleDeclaration,chroniclePeriods,chronicleEdge,chroniclePreview,chronicleUsePreview,chronicleProvenance,chronicleFinder,chronicleRegister,chronicleImpact,chroniclePageOf,chronicleReviewPins,chronicleCaseKey,chronicleOutlook,chronicleOutlookValue,chronicleBrief,chronicleBriefText})',{AbortController,setTimeout,clearTimeout});
assert.equal(chronicleTick('2026-10-09','Day',true),'Oct 9\n2026');
assert.equal(chronicleTick('2025-10-09','Day',true),'Oct 9\n2025');
assert.equal(chronicleTick('2025-10-09T02:03:04.005Z','Event',false),'2025-10-09\n02:03:04.005');
assert.equal(chronicleTick('2026-10','Month',false),'Oct\n2026');
assert.equal(chronicleTick('2026 Q4','Quarter',false),'Q4\n2026');
const seal=i=>'sha256:'+i.toString(16).padStart(64,'0');
const at=day=>'2026-10-'+String(day).padStart(2,'0')+'T12:00:00.000Z';
const chain=(key,count,day=6)=>Array.from({length:count},(_,i)=>({
  workspace_id:'one',project_id:'project'+key,work_id:'work'+key,author_ref:'author'+key,
  revision:i+1,fingerprint:seal(10000*key+i+1),predecessor:i?seal(10000*key+i):null,
  definition:{goal:'Project '+key+' goal',success_criteria:['Verified under conditions'],non_goals:[]},
  sources:[],recorded_at:at(day),
}));
const ref=r=>({work_id:r.work_id,revision:r.revision,fingerprint:r.fingerprint});
const track=rows=>({role:'owner',model:chronicleModel(rows.at(-1),rows)});
const note=(id,kind,source,text,pin,day,observed,detail)=>{
  const n=chronicleNote(kind,day,pin,source,text,observed,detail);
  return {bounded_summary:n.text,trust_class:n.provenance,compatibility_source_ref:{external_id:n.source},
    external_ref:{observed_at:n.observed_at},source_ref:seal(90000+id),why_included:n.label};
};
const a=chain(1,4),b=chain(2,2,9),c=chain(3,1,10);
a[0].sources=[note(1,'Observation','Survey','North route requires a working lift.',null,'2026-10-06')];
a[1].recorded_at=at(9);
a[1].definition.goal='Revised goal';
a[1].sources=[note(2,'Decision','Reconsider','Later judgment',a[0].fingerprint,null,null,true),
  note(3,'Observation','R09','Lift stopped.',a[0].fingerprint,'2026-10-08','2026-10-09T00:00:00.000Z')];
a[2].recorded_at=at(10);
a[3].recorded_at=at(11);
a[3].sources=[a[1].sources[1]]; // Reselection does not create a second observation.
b[0].sources=[note(4,'Correction','A09','Withdraw recommendation',a[1].fingerprint)];
b[1].sources=[note(5,'Objection','B09','Keep bus service',a[1].fingerprint)];
c[0].sources=[note(6,'Reuse','C10','Use the correction',b[0].fingerprint)];
const collection=chronicleCollection([a,b,c].map(track));
const duplicates=chronicleCollection([a,b].map(rows=>({...track(rows),name:'Route'})));
assert.equal(duplicates.read({at:'2026-10-08'}).rows[0].caption,'Route');
assert.deepEqual([...duplicates.read({}).rows].map(row=>row.caption),['Route · Work work1','Route · Work work2']);
const read=(extra={})=>collection.read({selected:a[1].fingerprint,...extra});
const agent=v=>JSON.stringify(chronicleAgent(v,'Lineage'));
const early=read({at:'2026-10-08'});
assert.equal(early.event.r,a[0]);
assert.equal(early.search.length,1);
assert.doesNotMatch(agent(early),/Lift stopped|Later judgment|Revised goal|A09|project2|project3|C10|R09/);
const hindsight=read({at:'2026-10-08',lookBack:true});
assert.equal(hindsight.reports.length,1);
assert.equal(hindsight.reports[0].observed_at,'2026-10-09T00:00:00.000Z');
assert.equal(hindsight.reports[0].recorded_at,at(9));
assert.doesNotMatch(agent(hindsight),/Later judgment|Revised goal|A09|project2|project3|C10/);
assert.equal(read({at:'2026-10-07',lookBack:true}).reports.length,0);
assert.equal(read({at:'2026-10-05'}).event,undefined);
assert.equal(read({at:at(9)}).search.length,4);
const now=read();
assert.equal(now.event.title,'Lift stopped.');
assert.equal(now.tied,true);
assert.equal(now.uses.length,2);
assert.equal(now.following.length,2);
assert.equal(now.rows[1].judgment,undefined); // A correction and an objection are not decisions.
assert.equal(read({direct:true}).search.length,4);
assert(!read({direct:true}).search.some(e=>e.r===c[0])); // no transitive correction
assert.equal(read({focus:b[0].project_id}).event.r,a[1]);
const focused=read({focus:b[0].project_id,selected:b[0].fingerprint});
assert.equal(focused.scoped.length,1);
assert(focused.search.every(e=>e.r.project_id===b[0].project_id));
assert.equal(focused.sources[0].from.r,a[1]);
assert.equal(chronicleAgent(focused,'Lineage').references[0].ref.fingerprint,a[1].fingerprint);
assert.equal(focused.uses.length,0);
assert.equal(chroniclePeriods(now.active.visible).length,3);
const unbound=chronicleCollection([track(b)]).read({selected:b[0].fingerprint});
assert.equal(unbound.sources.length,0);
assert(!unbound.linked.size&&!agent(unbound).includes(a[1].fingerprint));
assert.equal(chronicleDeclaration({...a[1].sources[1],trust_class:'imported_unverified'}),null);
assert.equal(chronicleDeclaration(note(10,'Observation','Bad date','Impossible',null,'2026-02-29')),null);
assert.equal(chronicleDeclaration(note(11,'Decision','Invalid','Not an observation',null,'2026-10-08')),null);
assert.equal(chronicleDeclaration(note(12,'Citation','Invalid','Malformed pin','close enough')),null);
for(const invalid of ['2026-09-31','not-a-date','2026-10-07T00:00:00.000Z'])assert.throws(()=>read({at:invalid}));
assert.throws(()=>read({revision:1}));
assert.throws(()=>chronicleCollection([track(a),track(a)]));
assert.throws(()=>chronicleCollection([track(b),track([{...c[0],workspace_id:'another'}])]));
assert.throws(()=>track([a[0],{...a[1],predecessor:null}]));
const skew=chain(4,3);
skew[1].recorded_at=at(12);
skew[2].recorded_at=at(7);
assert.equal(chronicleCollection([track(skew)]).read({at:'2026-10-08'}).search.length,1);
const recovered=chronicleCollection([track(skew)]).read({});
assert.equal(recovered.cutoff,at(12));
assert.equal(chronicleAgent(recovered,'Progress').prefix_available_at,at(12));
assert.equal(chronicleColumns(recovered,'Event').at(-1).marks.get(recovered.active.key).length,2);
const filtered=chronicleAgent(read({selected:a[0].fingerprint,direct:true}),'Lineage');
assert.equal(filtered.position.at,at(11));
assert.equal(filtered.scope[0].through.revision,4);
assert.equal(filtered.scope[0].last_shown.revision,2);
const copied=chain(5,1,13);
copied[0].sources=[a[1].sources[1]];
copied[0].relations={materials:[{source_ref:copied[0].sources[0].source_ref,kind:'inherited',
  from:{...ref(a[1]),source_ref:copied[0].sources[0].source_ref}}]};
assert.equal(track(copied).model.events[0].statements.length,0);
// In this work the same note is selected, but the native reference carries
// no cross-project scope. A hash collision in a locator cannot widen it.
assert.equal(chronicleCollection([track(copied),track(a)]).read({}).sources.length,0);
const cycle=chain(6,2,9);
cycle[0].sources=[note(15,'Citation','Bad ordering','Later in the same work',cycle[1].fingerprint)];
cycle[1].sources=[note(16,'Citation','Okay','Earlier revision',cycle[0].fingerprint)];
const protectedView=chronicleCollection([track(cycle)]).read({});
assert.equal(protectedView.path.length,2);
assert.equal(protectedView.uses.length,0);
const capped=chronicleCollection([track(cycle)]).read({revision:1,at:at(9)});
assert.equal(capped.search.length,1);
assert.equal(capped.event.n,1);

const decision=chain(7,4);
decision[0].sources=[note(17,'Decision','Plan','Use the working lift')];
decision[1].sources=[note(18,'Correction','Check','The condition has changed')];
decision[3].sources=decision[1].sources;
const fresh=chronicleCollection([track(decision)]).read({});
assert.equal(fresh.event.statements.length,0);
assert.equal(fresh.active.judgment.n,1);
assert.equal(fresh.event.label,'Revision');
assert.equal(fresh.active.challenge,undefined); // A nearby correction is insufficient.
decision[1].sources=[note(19,'Correction','Check','This condition changed',decision[0].fingerprint)];
const challenged=chronicleCollection([track(decision)]).read({revision:2});
assert.equal(challenged.active.judgment.n,1);
assert.equal(chronicleAgent(challenged,'Progress').scope[0].last_judgment.direct_review.ref.revision,2);

const beforeReport=chain(16,1,6),afterReport=chain(17,1,7);
beforeReport[0].sources=[note(24,'Citation','Imported','Reported source',afterReport[0].fingerprint)];
const conflicting=chronicleCollection([track(beforeReport),track(afterReport)]);
assert.equal(conflicting.read({at:at(6)}).sources.length,0);
assert.equal(chronicleAgent(conflicting.read({}),'Lineage').references[0].source_recorded_later,true);

// A file returned in an exchange can be selected under a different name.
// A later review can use another file from the same exchange.
const files=chain(8,6);
const artifact=(index)=>({name:'evidence-'+index+'.txt',bytes:5,digest:seal(120+index),role:'source'});

// Same bytes, different slots. Retaining a request and returning a selected
// file are separate records. They do not say which inputs produced a result.
{
  const owner=chain(503,3),helper=chain(504,2),sameBytes={...artifact(0),name:'another.txt'};
  const [request,reply]=owner.slice(1),[copy,prepared]=helper;
  request.files=[artifact(0),sameBytes];
  request.exchange={kind:'request',message:'Compare',artifacts:request.files.map(file=>({file}))};
  copy.files=[sameBytes];
  copy.contribution_request={workspace_id:'one',project_id:request.project_id,author_ref:request.author_ref,
    request:ref(request),files:[{index:1,original:request.exchange.artifacts[1]}]};
  prepared.files=[artifact(0),artifact(1),{...sameBytes,role:'report'}];
  const project={project_id:prepared.project_id,author_ref:prepared.author_ref,work:ref(prepared),indices:[2,1]};
  reply.exchange={kind:'return',message:'Results',basis:ref(request),contributor:{project},
    artifacts:project.indices.map(i=>({file:{...prepared.files[i],role:'results'}}))};
  const events=track(owner).model.events,[,ask,answer]=events,[kept,source]=track(helper).model.events;
  assert.equal(kept.links.map(l=>l.role).join(','),'Disclosed request,Retained copy');
  assert.equal(answer.links.map(l=>l.role).join(','),'Original request,Returned from,Returned file,Returned file');
  const retained=chronicleEdge(ask,kept,kept.links[1]);
  assert.equal(retained.selection.kind,'request');
  assert.equal(retained.selection.index,1);
  assert.equal(retained.output.name,sameBytes.name);
  const returned=chronicleEdge(source,answer,answer.links[2]);
  assert.equal(returned.selection.index,2);
  assert.equal(returned.selection.file.role,'report');
  assert.equal(returned.output.role,'results');
  const later={...source,id:seal(992),n:3,links:[1,2].map(slot=>({
    role:'Citation',declared:seal(993+slot),ref:{fingerprint:source.id},slot}))};
  const preview=chroniclePreview(returned,[kept,source,later],chronicleDeclaration,chronicleProvenance);
  assert.equal(preview.direct_responses.length,1);
  assert.equal(preview.direct_responses[0].material.index,2);
  assert.equal(chronicleEdge(source,answer,answer.links[3]).selection.index,1);
  const uses=(from,to,index)=>chronicleUsePreview(from,to,()=>null,()=>null,undefined,undefined,index);
  assert.equal(uses(ask,[kept,source],1),null);
  assert.equal(uses(source,events,0),null);
  const exact=uses(source,events,2);
  assert.equal(exact.reference.family,'Contribution');
  assert.equal(exact.reference.material.file.name,sameBytes.name);
  assert.equal(exact.other_uses.length,0);
  assert.equal(exact.link_index,2);
  // Contributor files [2,1] became return slots [0,1]. The second file is
  // accepted first. The first must stay undecided until its own review.
  const [accept,defer]=chain(503,5).slice(3);
  const accepted={...reply.exchange.artifacts[1].file,name:'checked.txt'};
  accept.files=[accepted];
  accept.relations={materials:[],file_materials:[{kind:'incorporated',from:ref(reply),file:accepted}]};
  const basis={request:ref(request),request_basis:ref(owner[0]),returned:ref(reply),source_head:ref(reply)};
  accept.return_use={...basis,index:1,original:reply.exchange.artifacts[1],decision:'unchanged',output:accepted};
  defer.return_use={...basis,index:0,original:reply.exchange.artifacts[0],decision:'deferred',output:null};
  defer.files=[accepted];
  const decisionsFor=(index,...reviews)=>Array.from(uses(source,track([...owner,...reviews]).model.events,index)
    .direct_responses.filter(item=>item.decision),item=>[item.material.index,item.decision]);
  assert.deepEqual(decisionsFor(2,accept),[]);
  assert.deepEqual(decisionsFor(1,accept),[[1,'unchanged']]);
  assert.deepEqual(decisionsFor(2,accept,defer),[[0,'deferred']]);
  assert.deepEqual(decisionsFor(1,accept,defer),[[1,'unchanged']]);

  // A retained request includes the sender's instructions. Only the current
  // format also records the participant's own next check as their declaration.
  const retainedStep=notes=>track([{...copy,sources:notes,
    contribution_request:{...copy.contribution_request,next_action:'Return by Friday.'}}]).model.events[0].next;
  const nextCheck={why_included:'Next check',source_ref:seal(940),bounded_summary:'Verify four cells.'};
  assert.equal(retainedStep([{...nextCheck,trust_class:'user_declaration'}]),'Verify four cells.');
  assert.equal(retainedStep([{...nextCheck,trust_class:'imported_unverified'}]),'Return by Friday.');
  assert.equal(retainedStep([]),'Return by Friday.');

  assert.equal(chronicleEdge(ask,answer,answer.links[2]),undefined);
  for(const patch of [{workspace_id:'foreign'},{project_id:'foreign'},{author_ref:'foreign'}])
    assert.equal(chronicleEdge({...source,r:{...prepared,...patch}},answer,answer.links[2]),undefined);
  const broken={...answer.links[2],selection:{...answer.links[2].selection,index:0}};
  assert.equal(chronicleEdge(source,answer,broken),undefined);
  const wrong={...ask,r:{...request,exchange:{...request.exchange,kind:'return'}}};
  assert.equal(chronicleEdge(wrong,kept,kept.links[1]),undefined);
  project.indices=[2];
  assert.equal(track(owner).model.events[2].links.length,2);
  copy.contribution_request.workspace_id='foreign';
  assert.equal(track(helper).model.events[0].links.length,0);
}

// A revision-level use and a sibling with the same digest never make
// another input or output a declared part of this derivation.
{
  const [source]=chain(506,1),work=chain(507,3,7);
  source.files=[artifact(0),{...artifact(0),name:'other.txt'}];
  work[0].files=[artifact(2),artifact(3)];
  const into={revision:1,index:1,fingerprint:work[0].fingerprint};
  const fileNote=(i,kind,index,target)=>{
    const row=note(i,kind,'Desk','Use the selected file.',source.fingerprint);
    row.compatibility_source_ref.external_id=chronicleNote(kind,'',source.fingerprint,'Desk',
      row.bounded_summary,null,false,index,target).source;
    return row;
  };
  const use=fileNote(980,'Reuse',0,into);
  const cite=fileNote(981,'Citation',1);
  const broad=note(982,'Reuse','Desk','Revision only.',source.fingerprint);
  work[1].sources=[use,cite,broad];
  work[2].sources=work[1].sources;
  work[2].files=[artifact(3),artifact(2)];
  const board=()=>chronicleCollection([track([source]),track(work)]);
  const read=()=>board().read({selected:source.fingerprint});
  const data=chronicleAgent(read(),'Lineage');
  assert.equal(data.uses.length,3);
  assert.equal(track(work).model.events[1].links[0].declared,broad.source_ref);
  assert.equal(data.file_links.length,2);
  const matches=index=>data.file_links[index].use_indices.map(i=>data.uses[i]);
  assert.equal(matches(0).length,1);
  const [hit]=matches(0);
  assert.equal(hit.role,'Reuse');
  assert.equal(hit.material.file.digest,source.files[0].digest);
  assert.equal(hit.declared_destination.ref.fingerprint,work[0].fingerprint);
  assert.equal(hit.declared_destination.index,1);
  assert.equal(hit.declared_destination.file.name,work[0].files[1].name);
  assert.equal(matches(1).length,1);
  assert.equal(matches(1)[0].role,'Citation');
  assert.equal(matches(1)[0].declared_destination,undefined);
  assert.equal(board().read({selected:source.fingerprint,at:at(6)}).uses.length,0);
  const reverse=chronicleUsePreview(read().event,track(work).model.events,chronicleDeclaration,chronicleProvenance,undefined,undefined,0);
  // The declaration, its source and its output are three occurrences.
  // A later file with the same metadata cannot stand in for the output.
  const atResult=(board,which=0)=>chronicleAgent(board.read({selected:work[which].fingerprint}),'Lineage');
  const inputs=atResult(board()).file_links;
  assert.equal(inputs[0].declared_inputs.length,0);
  assert.equal(inputs[1].declared_inputs.length,1);
  const [declared]=inputs[1].declared_inputs;
  assert.equal(declared.declared_at.fingerprint,work[1].fingerprint);
  assert.equal(declared.source.ref.fingerprint,source.fingerprint);
  assert.equal(declared.source.material.index,0);
  assert.equal(declared.source.declaration,use.source_ref);
  assert.equal(declared.source.declared_destination.ref.fingerprint,work[0].fingerprint);
  assert.equal(atResult(board(),2).file_links[0].declared_inputs.length,0);
  const alone=atResult(chronicleCollection([track(work)]));
  assert.equal(alone.file_links[1].declared_inputs.length,0);
  assert(!JSON.stringify(alone).includes(source.fingerprint));
  assert.equal(reverse.reference.declared_destination.index,1);
  assert.equal(reverse.other_uses.length,0);
  const local=track(work).model.events;
  const olderOutput={...local[1].links[1],ref:{fingerprint:local[1].id}};
  local[1].r.files=[artifact(2)];
  assert.equal(chronicleEdge(local[1],local[2],olderOutput),undefined);
  for(const invalid of ['|file:8','|file:01','|file:-1','|file:0|to:bad','|file:0|detail|detail']){
    const row=structuredClone(broad);
    row.compatibility_source_ref.external_id+=invalid;
    assert.equal(chronicleDeclaration(row),null);
  }
  for(const invalid of [fileNote(983,'Citation',1,into),fileNote(984,'Decision',1),fileNote(985,'Reuse',0,{...into,fingerprint:source.fingerprint,index:0})])
    assert.equal(chronicleDeclaration(invalid),null);
  for(const invalid of [fileNote(986,'Reuse',7,into),fileNote(987,'Reuse',0,{...into,index:7}),
    fileNote(988,'Reuse',0,{...into,fingerprint:seal(7)}),fileNote(989,'Reuse',0,{...into,revision:2})]){
    work[1].sources=[invalid];work[2].sources=[invalid];
    assert.equal(read().uses.length,0);
  }
}

// Two answer files and a later result. All timestamps tie, so the
// revision ceiling must apply before indexing either end of a declaration.
{
  const rows=chain(509,6);
  const [brief,answers,story,first,last,repeat]=rows;
  brief.files=[artifact(0),artifact(1)];
  answers.files=[artifact(2),artifact(3)];
  story.files=[artifact(4)];
  story.exchange={kind:'request',message:'Review',artifacts:[{file:artifact(4)}]};
  function declare(id,from,index,to,slot){
    const n=note(id,'Reuse','Desk','Editorial statement',from.fingerprint);
    n.compatibility_source_ref.external_id=chronicleNote('Reuse','',from.fingerprint,'Desk',
      n.bounded_summary,null,false,index,{...ref(to),index:slot}).source;
    return n;
  }
  first.sources=[declare(1011,brief,0,answers,0),declare(1012,brief,0,answers,1),
    declare(1013,brief,1,answers,1)];
  last.sources=[declare(1014,answers,0,story,0),declare(1015,answers,1,story,0)];
  repeat.sources=last.sources;
  const model=track(rows).model;
  const read=(cut,rev)=>chronicleAgent(model.read(cut,rev),'Lineage').file_links;
  assert.equal(read(3,2)[1].declared_inputs.length,0);
  assert.equal(read(4,2)[1].declared_inputs.length,2);
  assert.equal(read(4,3)[0].declared_inputs.length,0);
  const [result,request]=read(6,3);
  assert.equal(request.kind,'request');
  assert.equal(request.declared_inputs,undefined);
  assert.equal(result.declared_inputs.length,2);
  for(const {declared_at,source} of result.declared_inputs){
    assert.equal(declared_at.revision,5);
    assert.equal(source.ref.revision,2);
    const row=read(6,source.ref.revision)[source.material.index];
    assert.equal(row.declared_inputs.length,source.material.index+1);
    assert.equal(row.declared_inputs[0].source.ref.fingerprint,brief.fingerprint);
    assert.equal(row.declared_inputs[0].source.material.index,0);
  }
}

files[1].exchange={kind:'request',message:'Check',artifacts:[]};
files[2].exchange={kind:'return',basis:ref(files[1]),message:'Two files',artifacts:[0,1].map(i=>({file:artifact(i)}))};
const output={...artifact(1),name:'renamed.txt'};
files[3].return_use={request:ref(files[1]),request_basis:ref(files[0]),returned:ref(files[2]),source_head:ref(files[2]),
  decision:'unchanged',index:1,original:{file:artifact(1)},output};
files[3].files=[output];
files[3].relations={materials:[],file_materials:[{kind:'incorporated',from:ref(files[2]),file:output}]};
for(const index of [0,1]){
  files[4+index].return_reassessment={use:ref(files[3]),previous:index?ref(files[4]):null,
    evidence:{ref:ref(files[2]),source_head:ref(files[3+index]),file:artifact(index),kind:'return',index},
    decision:index?'ended':'retained',output:index?null:output};
}
const returns=chronicleCollection([track(files)]);
const original=chronicleAgent(returns.read({selected:files[2].fingerprint}),'Lineage');
assert.equal(original.exchange_files[1].name,'evidence-1.txt');
const selectedReturn=original.file_links.find(row=>row.kind==='return'&&row.index===1);
const decisions=selectedReturn.use_indices.map(i=>original.uses[i]);
assert.equal(decisions.filter(e=>e.role==='File incorporated').length,0);
assert.equal(decisions.filter(e=>e.role==='Returned work').length,1);
const adopted=decisions.find(e=>e.role==='Returned work');
assert.equal(adopted.decision,'unchanged');
assert.equal(adopted.output.name,'renamed.txt');
assert.equal(original.uses.find(x=>x.role==='File incorporated').material.index,1);
assert.equal(original.uses.find(x=>x.role==='File incorporated').output.name,'renamed.txt');
assert.equal(original.uses.filter(x=>x.role==='Selected evidence').map(x=>x.material.index).join(','),'0,1');
assert.equal(returns.read({}).path.map(e=>e.n).join(','),'1,2,3,4,5,6');
files[5].return_reassessment.evidence.index=0;
assert(!chronicleCollection([track(files)]).read({}).sources.some(s=>s.role==='Selected evidence'));

const questions=chain(9,3);
questions[0].sources=[note(20,'Observation','First','One'),note(21,'Observation','Second','Two')];
const question=(id,previous)=>({...note(id,'Observation','Not a declaration',''),why_included:'Open question',
  compatibility_source_ref:{external_id:'augnes.follow-up-question.v1'},bounded_summary:JSON.stringify({
    basis:ref(questions[0]),source_ref:questions[0].sources[1].source_ref,question:'Check the second measurement?',
    previous,conditions:{denominator:previous?'342':'333',correction:previous?'Revised estimate':null}})});
questions[1].sources=[question(22,null)];
questions[2].sources=[question(23,{...ref(questions[1]),source_ref:questions[1].sources[0].source_ref})];
assert.equal(chronicleCollection([track(questions)]).read({}).sources.length,0); // No server confirmation
const verified=chronicleCollection([{model:chronicleModel(questions.at(-1),questions,[[2,0],[3,0]])}]);
assert.equal(verified.read({}).sources.map(s=>s.role).join(','),'Previous question,Question basis');
assert.equal(verified.read({revision:2}).sources[0].note,questions[0].sources[1].source_ref);
assert.doesNotMatch(agent(verified.read({revision:2})),/Revised estimate/);
assert.match(agent(verified.read({})),/Revised estimate/);
const oldQuestion=chronicleBrief(verified.read({revision:2})),newQuestion=chronicleBrief(verified.read({}));
const savedQuestion=d=>d.sections.find(s=>s.id==='questions').rows[0];
assert.equal(savedQuestion(oldQuestion).text,savedQuestion(newQuestion).text);
assert.deepEqual(Array.from(savedQuestion(oldQuestion).detail),['Denominator · 333','Correction · Unknown']);
assert.deepEqual(Array.from(savedQuestion(newQuestion).detail),['Denominator · 342','Correction · Revised estimate']);
assert(!chronicleBriefText(oldQuestion).includes('Denominator · 342'));
assert(chronicleBriefText(newQuestion).includes('Denominator · 342'));
assert(!chronicleBriefText(chronicleBrief(chronicleCollection([track(questions)]).read({}))).includes('Denominator · 342'));
const bare={...questions[1].sources[0]};
bare.bounded_summary=JSON.stringify({...JSON.parse(bare.bounded_summary),conditions:{}});
const noFields=[questions[0],{...questions[1],sources:[bare]}];
const noContext=chronicleCollection([{model:chronicleModel(noFields[1],noFields,[[2,0]])}]);
assert.equal(savedQuestion(chronicleBrief(noContext.read({}))).detail,undefined);
const withCarry=[...questions,{...questions[2],predecessor:questions[2].fingerprint,fingerprint:seal(9999),revision:4}];
const carry=chronicleModel(withCarry.at(-1),withCarry,[[2,0],[3,0]]).read(4,4);
assert.equal(carry.event.label,'Revision');
assert.equal(carry.sources.length,0);
assert.equal(chronicleAgent(carry,'Outlook').follow_up_questions[0].ref.revision,3);
assert(!chronicleAgent(carry,'Outlook',null,true).allowed_actions.includes('open_in_workspace'));

// Old declarations and current native links use the same location-free
// discovery state. An unresolved reference is not an unrecorded one.
const evidenceFor=(v,lookup)=>chronicleAgent(v,'Lineage',null,false,lookup);
const cold=evidenceFor(unbound);
assert.equal(cold.reference_state,'needs_check');
assert.equal(cold.declared_pin_scope,'whole_revision');
assert.equal(cold.evidence[0].status,'not_checked');
assert(cold.allowed_actions.includes('find_source'));
assert.equal(cold.evidence[0].attribution,'A09');
assert.equal(evidenceFor(early).reference_state,'none_recorded');
for(const state of ['unavailable','interrupted','more','checking']){
  const result=evidenceFor(unbound,{via:unbound.event,index:0,state});
  assert.equal(result.evidence[0].status,state);
  assert(!JSON.stringify(result).includes(a[1].fingerprint));
}
const noPin=chain(30,1);
noPin[0].sources=[note(30,'Citation','A09','Withdraw recommendation')];
const undecided=evidenceFor(chronicleCollection([track(noPin)]).read({}));
assert.equal(undecided.reference_state,'none_recorded');
assert.equal(undecided.declared_pin_scope,undefined);
assert.equal(undecided.unpinned_citations.length,1);
assert(!undecided.allowed_actions.includes('find_source'));

// A later unrelated save must not bury a correction. A declared "Decision"
// in a supporting note is distinct from a system reassessment.
const history=chain(31,7),quote=chain(32,2,6);
const first=history[0];
history[0].sources=[note(31,'Observation','First','Route opened.',null,'2026-10-05')];
quote[0].sources=[note(32,'Citation','Late shift','Review this route.',first.fingerprint)];
quote[1].sources=quote[0].sources;
for(let i=1;i<6;i++){
  history[i].recorded_at=at(6+i);
  history[i].sources=[note(32+i,i===4?'Correction':i===5?'Decision':'Recheck',
    'Inspector '+i,i===4?'Withdraw.':i===5?'Keep prior choice with limits.':'Repeat.',first.fingerprint,null,null,true),
    note(40+i,'Observation','Other team','Unrelated report.')];
}
history[6].recorded_at=at(12);
history[6].definition.success_criteria=['Revised limits'];
const query=chronicleCollection([track(quote)]).read({});
const replay=(items,at)=>chronicleCollection(items.map(track)).read({selected:quote[1].fingerprint,at});
const known=replay([quote,history]);
const retained=evidenceFor(known);
assert.equal(retained.reference_state,'exact_revisions');
assert.equal(retained.references.length,0);
assert.equal(retained.evidence[0].retained,true);
assert.equal(retained.evidence[0].via.revision,1);
assert.equal(retained.evidence[0].newer_revisions,6);
assert.equal(retained.evidence[0].direct_checks[0].statement,'Withdraw.');
assert.equal(retained.evidence[0].linked_decisions[0].statement,'Keep prior choice with limits.');
const previewFor=(v,items,entry=0)=>{
  const {via,index,link}=v.evidence[entry],edge=chronicleEdge(items.find(e=>e.id===link.ref.fingerprint),via,link);
  return {via,index,preview:chroniclePreview(edge,items,chronicleDeclaration,chronicleProvenance)};
};
const preview=previewFor(query,track(history).model.events);
const checked=evidenceFor(query,preview);
assert.equal(checked.evidence[0].status,'in_preview');
assert.equal(query.pending().length,1);
assert.equal(query.pending(preview).length,0);
assert.equal(checked.evidence[0].reference.inter_work_order,'unknown_at_same_time');
assert.equal(checked.evidence[0].direct_checks[0].source,'Inspector 4');
assert.equal(checked.source_preview.conditions_changed,true);
assert.equal(checked.source_preview.through.ref.revision,7);
assert.equal(checked.position.at,at(12));
assert.equal(checked.source_preview.direct_responses[0].statement,'Withdraw.');
assert.equal(checked.source_preview.direct_responses[0].decision,null);
assert.equal(checked.source_preview.nearby_saves.at(-1).ref.revision,7);
assert.equal(checked.evidence[0].linked_decisions.length,1);
const knownBefore=replay([quote,history],at(9));
assert.doesNotMatch(agent(knownBefore),/Withdraw|Inspector 4|Keep prior choice|Revised limits/);
assert.equal(knownBefore.evidence[0].reviews.length,3);
const otherCorrection=chain(33,1,13);
otherCorrection[0].sources=[note(50,'Correction','Report','Disagree.',first.fingerprint)];
const overview=chronicleCollection([quote,history,otherCorrection].map(track));
const related={selected:quote[1].fingerprint};
assert.equal(overview.read(related).evidence[0].reviews.length,6);
assert.equal(overview.read({...related,direct:true}).evidence[0].reviews.length,5);
const limited=chronicleCollection([track(quote),track(otherCorrection)]).read({...related,direct:true});
assert.equal(evidenceFor(limited,previewFor(limited,track(history).model.events)).source_preview.also_in_selection.length,0);
assert.equal(overview.read({selected:first.fingerprint}).uses.filter(u=>u.to.work===query.event.work).length,1);

// Opposite direction, same two endpoints. Text, carried notes, and
// transitive downstream citations do not establish further uses.
const usesFor=(v,rows)=>chronicleUsePreview(v.event,track(rows).model.events,chronicleDeclaration,chronicleProvenance);
const byWork=usesFor(now,b);
assert.equal(byWork.direction,'response');
assert.equal(byWork.original.ref.fingerprint,b[1].fingerprint);
assert.equal(byWork.other_uses.length,1);
assert.equal(byWork.nearby_saves.length,0);
const client=evidenceFor(now,{via:now.event,index:null,state:'verified',preview:byWork});
assert.equal(client.source_preview,undefined);
assert.equal(client.other_uses.preview.based_on.fingerprint,a[1].fingerprint);
assert(!client.references.some(item=>item.ref.fingerprint===b[1].fingerprint));
assert.equal(usesFor(now,c),null);
assert.equal(usesFor(now,noPin),null);
assert(!evidenceFor(early).allowed_actions.includes('find_other_uses'));
assert.equal(usesFor(knownBefore,c),null);
// A reverse preview has a different permission lifetime from the source.
// Losing the preview should offer a fresh check, never a false negative.
{
  const origin=track(a);
  const selected=chronicleCollection([origin]).read({selected:a[1].fingerprint});
  const choice={project_id:b[0].project_id,grant_id:'shared',ref:ref(b[1])};
  const reader={checkChoice:async()=>null,find:async()=>({choice,preview:{...byWork,at:null}})};
  const host={current:()=>true,verify:async()=>true,reader};
  const finder=chronicleFinder(host,()=>[origin],()=>selected,()=>{});
  await finder.uses();
  assert(finder.lookup.preview);
  assert(host.sharedPreview());
  reader.checkChoice=async()=>{throw Error('expired');};
  assert.equal(await host.checkPreview(),false);
  assert(!host.sharedPreview());
  assert.equal(finder.lookup.state,'interrupted');
  const after=evidenceFor(selected,finder.lookup);
  assert.equal(after.other_uses.can_continue,true);
  assert(!JSON.stringify(after).includes(b[1].fingerprint));
  // Cancelling during one page must also suppress later account pages.
  let signal,calls=0;
  reader.find=async(...args)=>{calls++;signal=args[5];return {next:{continue:true}};};
  const pending=finder.uses();
  finder.clear();
  await pending;
  assert(signal.aborted);
  assert.equal(finder.lookup,null);
  assert.equal(calls,1);
}
const trail=overview.read({selected:first.fingerprint});
assert.equal(usesFor(trail,quote).other_uses.length,0);
assert.equal(usesFor(trail,history).original.summary,'Withdraw.');

// Native note and file locators keep their occurrence through subsequent
// saves. No new use is created by carrying the same material forward.
const source=chain(34,1),copy=chain(35,2,8);
const needed=note(51,'Observation','Earlier','Test before use.');
const target=note(52,'Observation','Witness','A different note.');
source[0].sources=[needed,target];
source[0].files=[artifact(0)];
source[0].relations={materials:[{source_ref:target.source_ref,kind:'authored',dependencies:[needed.source_ref]}]};
for(const item of copy){
  Object.assign(item,{project_id:source[0].project_id,author_ref:source[0].author_ref});
  item.sources=[target];
  item.relations={materials:[{source_ref:target.source_ref,kind:'inherited',
    from:{...ref(source[0]),source_ref:target.source_ref}}],file_materials:[{kind:'inherited',file:artifact(0),from:ref(source[0])}]};
}
const parents=chronicleCollection([source,copy].map(track));
assert.equal(parents.read({selected:source[0].fingerprint}).uses.length,2);
const inherited=parents.read({selected:copy[1].fingerprint});
assert.equal(inherited.sources.length,0);
assert.equal(inherited.evidence.length,2);
const saved=evidenceFor(inherited).evidence;
assert(saved.every(item=>item.retained&&item.status==='in_timeline'&&item.basis==='saved_reference'));
assert.equal(saved[1].reference.material.file.name,'evidence-0.txt');
const independent=chronicleCollection([track(copy)]).read({});
assert.equal(independent.pending().length,1);
const exact=previewFor(independent,track(source).model.events).preview;
assert.equal(exact.reference.note,target.source_ref);
assert.equal(exact.reference.required_notes[0],needed.source_ref);
assert.equal(exact.original.summary,target.bounded_summary);
assert.equal(exact.original.statement,target.source_ref);
assert.equal(original.uses.find(x=>x.role==='Selected evidence').decision,null);

// Local save order and the time a complete prefix could have been read
// can disagree. Keep later reports separate, including at equal timestamps.
const delayed=chain(36,2,9);
delayed[1].recorded_at=at(7);
delayed[1].sources=[note(53,'Observation','Delayed','Seen earlier.',null,'2026-10-07')];
const receipt=chain(37,1,8);
receipt[0].sources=[note(54,'Citation','Reader','Double check.',delayed[1].fingerprint)];
const skewed=chronicleCollection([delayed,receipt].map(track));
const cutoff=skewed.read({at:at(8),lookBack:true});
assert.equal(cutoff.reports.length,1);
assert.equal(cutoff.reports[0].available,at(9));
assert.equal(cutoff.sources.length,0);
const odd=evidenceFor(skewed.read({selected:receipt[0].fingerprint})).references[0];
assert(odd.source_prefix_later&&!odd.source_recorded_later);

// Same saved conclusion, different origins. Withdrawing A prompts review
// of exactly the consumers of A in the four assignments of two reports.
// This is a controlled dependency test, not a claim of cognitive gain.
const originA=chain(40,2),originB=chain(41,1);
for(const source of [originA[0],originB[0]])source.sources=[note(100,'Result','Survey','The check passed.')];
originA[1].recorded_at=at(10);
originA[1].sources=[note(101,'Correction','Survey','Check withdrawn.',originA[0].fingerprint)];
for(const assignment of ['AA','AB','BA','BB']){
  const reports=[...assignment].map((which,i)=>{
    const rows=chain(42+i,1,8),basis=which==='A'?originA:originB;
    rows[0].sources=[note(110+i,'Decision','Desk','Proceed with an accessible route.',basis[0].fingerprint)];
    return rows;
  });
  const all=chronicleCollection([originA,originB,...reports].map(track));
  assert.equal(new Set(reports.map(rows=>all.read({selected:rows[0].fingerprint}).event.title)).size,1);
  for(const [i,rows] of reports.entries()){
    const selected=rows[0].fingerprint;
    const then=evidenceFor(all.read({selected,at:at(8)}));
    assert.equal(then.evidence[0].direct_checks.length,0);
    const current=evidenceFor(all.read({selected}));
    assert.equal(current.evidence[0].direct_checks.length,Number(assignment[i]==='A'));
    assert.equal(current.evidence[0].applicability,'unverified');
    assert.equal(current.decision,null);
  }
}
const forecast=chain(44,1,7),receivers=chain(45,3,9);
forecast[0].sources=[note(120,'Outlook','Morning shift','The south gate may remain open if staffed.',originB[0].fingerprint)];
for(const [i,kind] of ['Reuse','Result','Recheck'].entries()){
  receivers[i].recorded_at=at(i+9);
  receivers[i].sources=[note(121+i,kind,'Relief shift','Report '+i,forecast[0].fingerprint)];
}
const reporting=chronicleCollection([originB,forecast,receivers].map(track));
const observe=at=>reporting.read({selected:forecast[0].fingerprint,at});
const earlierOutlook=chronicleAgent(observe('2026-10-08'),'Outlook');
assert.equal(earlierOutlook.review.forecast,'recorded');
assert.equal(earlierOutlook.review.outcome,'unverified');
assert.equal(Object.keys(earlierOutlook.review.reports).length,0);
assert.doesNotMatch(JSON.stringify(earlierOutlook),/Relief shift/);
const laterOutlook=chronicleAgent(observe(at(10)),'Outlook');
assert.equal(laterOutlook.review.outcome,'unverified');
assert.equal(laterOutlook.uses[laterOutlook.review.reports.Result[0]].source,'Relief shift');
assert.equal(laterOutlook.review.reports.Recheck,undefined);
const practice=chronicleAgent(observe(),'Capability');
assert.equal(practice.review.independent_reproduction,'unverified');
assert.equal(practice.review.successor_transfer,'unverified');
assert.equal(practice.review.lasting_change,'unverified');
for(const kind of ['Reuse','Result','Recheck'])assert.equal(practice.uses[practice.review.reports[kind][0]].role,kind);
assert.equal(chronicleAgent(observe(),'Lineage').episodes[0].use_indices.length,3);
assert.equal(chronicleAgent(now,'Lineage').episodes[0].grouping,'automatic');
assert.equal(chronicleAgent(early,'Outlook').review.forecast,'not_recorded');

// A declared basis is attached to one statement. All decision and evidence
// texts here are deliberately indistinguishable without that information.
function declaration(id,source,basis,options={}){
  const entry=note(id,'Decision',source,'Ignored');
  entry.compatibility_source_ref.external_id='augnes.chronicle.v2|Decision|'+source;
  entry.bounded_summary=JSON.stringify({text:'Keep the hold.',basis,...options});
  return entry;
}
function decisionScope(){
  const facts=chain(31,2,8),desk=chain(32,4,9);
  const x=note(500,'Observation','Shift','Same reading.');
  const y=note(501,'Result','Shift','Same reading.');
  facts[0].sources=[x,y];
  facts[1].sources=[x,y];
  const pin=(s,role)=>({role,pin:facts[0].fingerprint,note:s.source_ref});
  const observation=pin(x,'Observation'),condition={...pin(y,'Condition'),scope:'North gate'};
  const a=declaration(502,'A',[observation,condition],{open:'Restored?'});
  const b=declaration(503,'B',[observation]);
  const c=declaration(504,'C',[pin(y,'Verification'),pin(x,'Context only')]);
  desk[0].sources=[note(505,'Observation','Elsewhere','An unrelated reading.'),a,b];
  desk[1].sources=[b,c];
  desk[2].sources=[];
  desk[3].sources=[a];
  const timeline=chronicleCollection([desk,facts].map(track));
  const view=(i=0)=>timeline.read({selected:desk[i].fingerprint});
  const first=evidenceFor(view());
  assert.deepEqual(Array.from(first.decisions,d=>d.basis.length),[2,1]);
  assert.equal(first.scope[0].last_judgment.kind,'Decision');
  assert.doesNotMatch(first.scope[0].last_judgment.summary,/unrelated/);
  assert.equal(first.references[1].source_statement.kind,'Result');
  assert.equal(first.references[1].source_statement.statement,y.source_ref);
  assert.equal(first.references[1].application,'North gate');
  assert.equal(first.references[1].ref.fingerprint,facts[0].fingerprint);
  assert.equal(first.decisions[0].open_question,'Restored?');
  assert.equal(first.decisions[0].statement,a.source_ref);
  assert.deepEqual(Array.from(first.evidence[0].linked_decisions,r=>r.source),['B']);
  const later=evidenceFor(view(1));
  assert.equal(later.decisions.find(d=>d.attribution==='B').via.revision,1);
  assert.equal(later.decisions.find(d=>d.attribution==='C').basis[1].dependency,false);
  assert.equal(evidenceFor(view(3)).decisions[0].via.revision,1);
  assert.equal(evidenceFor(view(3)).references.length,0);
  assert(!evidenceFor(view(2)).decisions);
  const uses=evidenceFor(timeline.read({selected:facts[0].fingerprint})).uses;
  assert.equal(uses.length,5);
  assert.equal(uses.filter(x=>x.role==='Context only').length,1);
  assert.equal(uses.find(x=>x.declaration===a.source_ref).open_question,'Restored?');
  const cold=chronicleCollection([track(desk)]).read({selected:desk[0].fingerprint});
  assert.equal(evidenceFor(cold).decisions[0].basis[0].status,'not_checked');
  assert(!agent(cold).includes(facts[0].fingerprint)&&!agent(cold).includes(x.source_ref));
  const checked=evidenceFor(cold,previewFor(cold,track(facts).model.events));
  assert.equal(checked.source_preview.original.statement,x.source_ref);
  assert.equal(checked.source_preview.also_in_selection.find(r=>r.source==='B').declaration,b.source_ref);
  assert.equal(checked.decisions[0].basis[1].status,'not_checked');
  assert(!agent(timeline.read({at:at(8)})).includes(a.source_ref));

  // A pin cannot resolve to a different or retained note, even if the text
  // is identical. Changing the selected material is not a new adoption.
  const invalid=chain(33,1,10);
  invalid[0].sources=[declaration(511,'Ghost',[{...condition,note:seal(999)}]),
    declaration(512,'Copy',[{...observation,pin:facts[1].fingerprint}])];
  const orphan=chronicleCollection([invalid,facts].map(track)).read({selected:invalid[0].fingerprint});
  assert.equal(orphan.evidence.length,2);
  assert.equal(orphan.sources.length,0);
  const copy=chain(34,3,11);
  copy[0].sources=[a];copy[2].sources=[a];
  copy[0].relations={materials:[{source_ref:a.source_ref,kind:'inherited',from:{...ref(desk[0]),source_ref:a.source_ref}}]};
  const imported=track(copy);
  assert.equal(imported.model.events[0].statements.length,0);
  assert.equal(imported.model.events[2].statements.length,1);
  const one=chain(35,3,12);
  one[2].sources=[declaration(513,'Priority',[{role:'Context only',pin:one[0].fingerprint},{role:'Support',pin:one[1].fingerprint}])];
  const same=chronicleCollection([track(one)]).read({});
  assert.equal(same.path[0].n,2);
  assert.equal(evidenceFor(same).compare_with.revision,2);
  for(const entries of [[],[observation,observation],[pin(x,'Context only')],[pin(x,'Approved')],
    [{...condition,note:'other'}],[{...observation,scope:'x'.repeat(141)}],
    Array.from({length:6},(_,i)=>({...observation,pin:seal(i)}))]){
    assert.equal(chronicleDeclaration(declaration(514,'Invalid',entries)),null);
  }
  for(const altered of [{...a,trust_class:'derived_interpretation'},
    {...a,bounded_summary:a.bounded_summary.replace('{"text":','{"text":"duplicate","text":')},
    {...a,bounded_summary:'{broken'},declaration(515,'Invalid',[condition],{extra:'Unrecognized'})]){
    assert.equal(chronicleDeclaration(altered),null);
  }
}
decisionScope();

// Same R09, different adoptions. M17 addresses a particular M14 statement.
// An even newer response targets a different statement on the M14 save.
function changeScope(){
  const source=chain(41,6),map=chain(42,6),staff=chain(43,1),other=chain(44,1);
  const ref=(r,n,role)=>({role,pin:r.fingerprint,note:n?.source_ref});
  const write=(index,s,kind,basis,text,extra={})=>{
    const result=declaration(index,s,basis);
    result.compatibility_source_ref.external_id='augnes.chronicle.v2|'+kind+'|'+s;
    result.bounded_summary=JSON.stringify({text,basis,...extra});
    assert(chronicleDeclaration(result));
    return result;
  };
  const set=(r,day,...sources)=>Object.assign(r,{recorded_at:at(day),sources});
  const r09=note(600,'Observation','R09','No service.');
  const m14=note(601,'Correction','M14','Observe a full ride.',source[0].fingerprint);
  const different=note(602,'Observation','Other','Observe a full ride.');
  set(source[0],9,r09);set(source[1],14,m14,different);
  const target=(n=m14)=>[ref(source[1],n,'Change target')];
  const m17=write(603,'M17','Condition change',target(),'Include a load.');
  const m19=write(604,'M19','Withdrawal',target(),'Withdraw the test.');
  set(source[2],17,m17);
  set(source[3],17,write(605,'Unrelated','Correction',target(different),'Include a load.'));
  set(source[4],19,m19);
  set(source[5],20,note(606,'Observation','Later','Collect vests.'));
  const seen=ref(source[0],r09,'Observation'),condition=ref(source[1],m14,'Condition');
  const d10=write(607,'D10','Decision',[seen,condition],'Hold.');
  const d11=write(608,'D11','Decision',[seen,{...condition,role:'Context only'}],'Hold.');
  set(map[0],15,d10,d11);
  const d12=write(609,'D12','Decision',[ref(map[0],d10,'Prior decision')],'Move.');
  set(staff[0],16,d12,note(610,'Decision','D13','Hold.'));
  const pins=[ref(map[0],d10,'Decision under review'),ref(source[1],m14,'Basis under review'),
    ref(source[2],m17,'Change examined')];
  const outcome=(i,name,basis=pins)=>write(i,'Review '+i,'Review',basis,'Because of the test.',{outcome:name});
  // A review in a different work, or about another use, cannot close this one.
  set(other[0],17,outcome(611,'Keep'));
  set(map[1],17,d10,d11,outcome(612,'Revise in part',[pins[0],{...seen,role:pins[1].role},pins[2]]));
  set(map[2],18,d10,d11,outcome(613,'Defer'));
  set(map[3],19,d10,d11,outcome(614,'Request evidence'));
  set(map[4],20,d10,d11,outcome(615,'Keep'));
  set(map[5],21,d10,d11,outcome(616,'Withdraw'),outcome(617,'Revise conditions'));
  const project=(rows,day=20,event=map[0])=>chronicleCollection(rows.map(track)).read({at:day?at(day):null,selected:event.fingerprint});
  const read=(day,event)=>project([map,source,staff,other],day,event);
  const impact=v=>evidenceFor(v).impact;
  const find=(day,name,event)=>impact(read(day,event)).cases.find(c=>c.change.source===name&&c.decision.source==='D10');
  // A revision pin, a same-text sibling and a retained note never
  // satisfy a reverse lookup on an individual statement.
  const lookupView=project([map],null,map[0]);
  const old=chain(61,3);
  const legacy=note(752,'Recheck','Evening','Hold.',source[0].fingerprint);
  const free=note(753,'Decision','Side desk','Hold.');
  const side=note(754,'Decision','Footnote','Hold.');
  side.compatibility_source_ref.external_id+='|detail';
  set(old[0],15,d10,legacy,free,side);
  set(old[1],16,d10,legacy,free);
  set(old[2],17,free);
  const atLegacy=i=>evidenceFor(project([old,source],null,old[i]));
  assert.equal(atLegacy(0).decisions.length,1);
  assert.equal(atLegacy(0).decisions_without_roles.length,2);
  assert.deepEqual(Array.from(atLegacy(1).decisions_without_roles,s=>[s.attribution,s.pin_scope,s.via.revision,s.retained]).sort(),
    [['Evening','whole_revision',1,true],['Side desk','none',1,true]]);
  assert.equal(atLegacy(2).decisions_without_roles.length,1);
  assert.equal(atLegacy(2).decisions,undefined);
  const broad=chain(60,1);
  set(broad[0],16,note(751,'Citation','Archive','Keep this edition.',map[0].fingerprint));
  const broadView=project([broad],null,broad[0]);
  const broadPreview=previewFor(broadView,track(map).model.events);
  const whole=evidenceFor(broadView,broadPreview).source_preview;
  assert.equal(whole.reference.pin_scope,'whole_revision');
  assert.equal(whole.original.statement,undefined);
  assert.equal(whole.original.source,undefined);
  assert.deepEqual(whole.original.sources.map(n=>n.source).sort(),['D10','D11']);
  const narrow=(n,rows=staff)=>chronicleUsePreview(lookupView.event,track(rows).model.events,
    chronicleDeclaration,chronicleProvenance,undefined,n.source_ref);
  const specific=narrow(d10);
  assert.equal(specific.reference.note,d10.source_ref);
  assert.equal(specific.original.source,'D12');
  assert.equal(narrow(d11),null);
  const manyUses=chain(59,10);
  set(manyUses[0],16,d12);
  for(const [i,r] of manyUses.slice(1).entries())set(r,17,d12,
    write(770+i,'Sibling '+i,'Decision',[ref(map[0],d11,'Prior decision')],'Move.'),
    note(780+i,'Citation','Whole '+i,'Move.',map[0].fingerprint));
  const exact=narrow(d10,manyUses);
  assert.equal(exact.original.source,'D12');
  assert.equal(exact.more_uses,false);
  assert.equal(exact.other_uses.length,0);
  const siblings=narrow(d11,manyUses);
  assert.equal(siblings.more_uses,true);
  assert(siblings.other_uses.every(r=>r.note===d11.source_ref));
  const checkedUse=evidenceFor(lookupView,{index:null,statement:d10.source_ref,via:lookupView.event,preview:specific});
  assert.equal(checkedUse.other_uses.statement,d10.source_ref);
  const scoped=evidenceFor(read(16));
  assert(!scoped.allowed_actions.includes('find_statement_uses'));
  assert.equal(scoped.statements.find(s=>s.source_ref===d11.source_ref).pinned_use_indices.length,0);
  const [useIndex]=scoped.statements.find(s=>s.source_ref===d10.source_ref).pinned_use_indices;
  assert.equal(scoped.uses[useIndex].source,'D12');
  assert(!agent(read(16)).includes('M17'));
  assert.equal(find(16,'M14').state,'already_linked');
  assert.equal(find(16,'M14').open,false);
  const item=find(17,'M17');
  assert.equal(item.state,'needs_review');
  assert.equal(item.indirect.length,1);
  assert.equal(item.indirect[0].source,'D12');
  assert.equal(item.can_record,false);
  assert.equal(item.order,'recorded_after');
  assert.equal(item.match,'statement');
  assert.deepEqual(Array.from(impact(read(17,source[2])).cases),[item]);
  // The selected-work summary and the search of other work have separate
  // bounds. One late sibling can cross the page limit without changing D10.
  {
    const crew=chain(74,2);
    const uses=Array.from({length:4},(_,i)=>write(800+i,'Desk '+i,'Decision',[ref(map[0],d10,'Prior decision')],'Move.'));
    set(crew[0],16,...uses.slice(0,3),write(804,'Other desk','Decision',[ref(map[0],d11,'Prior decision')],'Move.'),
      write(805,'Background','Decision',[ref(map[0],d10,'Context only'),seen],'Move.'));
    set(crew[1],19,uses[0],uses[3]);
    const before=evidenceFor(project([map,source,crew],17));
    const after=evidenceFor(project([map,source,crew],null));
    const deskCase=view=>view.impact.cases.find(c=>c.change.source==='M17');
    assert.deepEqual(Array.from(deskCase(before).indirect,u=>u.source).sort(),['Desk 0','Desk 1','Desk 2']);
    assert(!deskCase(before).more_indirect&&!before.impact.can_find_decision_pins);
    assert(!JSON.stringify(before).includes(crew[1].fingerprint));
    assert.equal(after.impact.indirect_scope,'selected_histories');
    assert.equal(after.impact.other_work,'unchecked');
    assert(after.allowed_actions.includes('find_decision_pins_in_other_work'));
    assert(after.allowed_actions.includes('show_more_indirect_uses'));
    assert.equal(deskCase(after).indirect.length,3);
    assert(deskCase(after).more_indirect);
    const without=evidenceFor(project([map,source],null));
    assert.equal(deskCase(without).indirect.length,0);
    assert(!deskCase(without).more_indirect&&!without.impact.complete_outside_selection);
    assert(!JSON.stringify(without).includes(crew[0].fingerprint));
  }
  assert.equal(find(18,'M17').state,'deferred');
  assert.equal(find(18,'M17').open,true);
  assert.equal(find(19,'M17').state,'awaiting_evidence');
  assert.equal(find(20,'M17').state,'reviewed');
  assert.equal(find(20,'M17').reviews.at(-1).outcome,'Keep');
  assert.equal(find(20,'M19').state,'needs_review');
  assert.equal(find(20,'M19').applicability,'unverified');
  assert.equal(find(21,'M17').state,'conflicting_reviews');
  assert.equal(find(21,'M17').earlier_reviews,true);
  assert.equal(find(20,'M17',map[4]).state,'reviewed');
  assert(!impact(read(20)).cases.some(c=>['Later','Unrelated'].includes(c.change.source)));
  assert(!impact(read(20)).cases.some(c=>c.decision.source==='D11'&&c.change.source!=='M14'));
  for(const rows of [[map,source],[source,map]]){
    const v=project(rows,null,source[2]);
    const visible=chronicleAgent(v,'Progress',null,false,null,true).impact;
    assert.equal(visible.cases[0].can_record,rows[0]===map);
  }
  const limited=impact(project([map,other]));
  assert.equal(limited.cases.length,0);
  assert.equal(limited.unresolved,3);
  assert.equal(limited.complete_outside_selection,false);
  const tied=structuredClone(map.slice(0,1));tied[0].recorded_at=at(17);
  const simultaneous=impact(project([tied,source],17)).cases.find(c=>c.change.source==='M17');
  assert.equal(simultaneous.order,'tied_across_work');
  assert.equal(simultaneous.awareness,'unknown');
  // The same authored change is visible through a one-work preview.
  const v=project([map],20),events=track(source).model.events;
  const {via,index,link}=v.evidence.find(e=>e.link.basisRole==='Condition');
  const preview=chroniclePreview(chronicleEdge(events[1],via,link),events,chronicleDeclaration,chronicleProvenance);
  const cold=evidenceFor(v,{via,index,preview}).impact.cases;
  assert.deepEqual(Array.from(cold,c=>[c.change.source,c.state]),[['M19','needs_review'],['M17','reviewed']]);
  assert(!JSON.stringify(cold).includes('D12'));
  // A later page must be available even if earlier changes are all reviewed.
  const many=chain(45,19,17);
  for(const [i,r] of many.entries())r.sources=[write(640+i,'Check '+i,'Verification',target(),'Read the report.')];
  const spread=project([map,source,many],20),all=[];
  for(let n=0;n<10;n++){
    spread.reviewPage=n;
    const result=impact(spread);assert(result.cases.length<=6);
    all.push(...result.cases.filter(c=>c.change.kind==='Verification'));
    if(!result.more)break;
  }
  assert.equal(all.length,19);
  assert.equal(new Set(all.map(c=>c.change.ref.fingerprint)).size,19);
  const previewAt=(v,source,entry)=>{
    const nodes=track(source).model.events;
    const from=nodes.find(e=>e.id===entry.link.ref.fingerprint);
    const edge=chronicleEdge(from,entry.via,entry.link);
    return {index:entry.index,via:entry.via,
      preview:chroniclePreview(edge,nodes,chronicleDeclaration,chronicleProvenance)};
  };
  // There is no seventh timeline row. Either side can still check an
  // independently admitted out-of-scope target against the other five.
  const fourth=chain(47,1),fifth=chain(48,1),external=chain(49,1);
  set(external[0],17,write(660,'Outside','Observation',target(),'Observed at the stop.'));
  const six=[map.slice(0,1),staff,other,fourth,fifth,external];
  const sixView=event=>chronicleCollection(six.map(track)).read({selected:event.fingerprint,direct:true});
  const amend=sixView(external[0]);
  const back=evidenceFor(amend,previewAt(amend,source,amend.evidence[0]));
  assert.equal(back.impact.through,at(20));
  assert.equal(back.position.at,back.impact.through);
  assert.equal(back.impact.selected_works,6);
  assert.equal(back.impact.unresolved,0);
  assert.equal(back.impact.cases.length,1);
  const only=back.impact.cases[0];
  assert.equal(only.decision.source,'D10');
  assert.equal(only.change.target_statement.source,'M14');
  const focus=sixView(map[0]);
  const checked=evidenceFor(focus,previewAt(focus,source,focus.evidence.find(e=>e.link.basisRole==='Condition')));
  assert(checked.impact.cases.some(item=>item.change.source==='Outside'));
  assert(!checked.impact.cases.some(item=>item.decision.source==='D11'));
  assert.equal(checked.impact.through,checked.position.at);
  // A reverse preview describes a direct use. Do not show the target's
  // own older case as an impact assessment of the preview.
  const rev=project([source],null,source[1]);
  const use=chronicleUsePreview(rev.event,track(map).model.events,chronicleDeclaration,chronicleProvenance);
  const found=evidenceFor(rev,{index:null,via:rev.event,preview:use});
  assert(!found.impact);
  assert.equal(found.other_uses.impact,'inspect_in_timeline');
  const alternate=structuredClone(map.slice(0,2));
  const keep=outcome(661,'Keep'),alsoKeep=outcome(662,'Keep');
  const again=write(663,'Review 661','Review',pins,'Because of the test.',
    {outcome:'Keep',occurrence:'af0000000000000000000001'});
  const reviewOnly=(...notes)=>{
    set(alternate[1],20,...notes);
    const result=evidenceFor(project([alternate,source],null,alternate[1]));
    assert.equal(result.decisions,undefined);
    return result.impact.cases.find(item=>item.change.source==='M17');
  };
  assert.equal(reviewOnly(keep,alsoKeep).state,'reviewed');
  const repeated=reviewOnly(outcome(664,'Withdraw'),keep,alsoKeep,again);
  assert.equal(repeated.state,'conflicting_reviews');
  assert.equal(repeated.reviews.length,4);
  assert(repeated.reviews.some(r=>r.outcome==='Withdraw'));
  assert.notEqual(keep.bounded_summary,again.bounded_summary);
  // The link from this specific change must identify the reason on the
  // same row, even if a separate section cites another review.
  function examples(v){
    const brief=chronicleBrief(v),text=chronicleBriefText(brief);
    const row=brief.sections.find(s=>s.id==='changes').rows.find(r=>r.state==='conflicting_reviews');
    assert(row.open);
    return Array.from(row.refs.filter(r=>r.role==='Review'),({index})=>{
      const source=brief.sources[index-1];
      const note=alternate[1].sources.find(s=>s.source_ref===source.source_ref);
      assert.equal(source.ref.fingerprint,alternate[1].fingerprint);
      const record=JSON.parse(note.bounded_summary);
      const detail='Review ['+index+'] · '+record.outcome+' · '+record.text;
      assert(row.detail.includes(detail)&&text.includes(detail));
      return source.source_ref;
    });
  }
  const reject=write(670,'Recheck','Review',pins,'No load was present.',{outcome:'Withdraw'});
  const accept=write(671,'Log','Review',pins,'The load is in the log.',{outcome:'Keep'});
  function* orders(notes){
    if(!notes.length)yield [];
    for(const note of notes)for(const rest of orders(notes.filter(n=>n!==note)))yield [note,...rest];
  }
  const snapshot=()=>project([alternate,source],null,alternate[1]);
  for(const notes of orders([reject,keep,alsoKeep,again])){
    set(alternate[1],20,...notes);
    assert.deepEqual(examples(snapshot()),[keep.source_ref,reject.source_ref]);
  }
  const wait=outcome(672,'Defer');
  set(alternate[1],20,reject,accept,wait);
  assert.deepEqual(examples(snapshot()),[wait.source_ref,accept.source_ref,reject.source_ref]);
  const past=chronicleBrief(project([alternate,source],19,alternate[0]));
  assert(!past.sources.some(s=>s.ref.fingerprint===alternate[1].fingerprint));
  set(alternate[1],20,keep,alsoKeep);
  assert(!chronicleBrief(snapshot()).sections.find(s=>s.id==='changes').rows.some(r=>r.state==='conflicting_reviews'));
  const conflict=chronicleBrief(read(21)).sections.find(s=>s.id==='changes').rows.find(r=>r.state==='conflicting_reviews');
  assert(!conflict.detail.some(t=>t.includes('Keep')));
  const second=structuredClone(map.slice(0,4));
  set(second[1],18,keep);
  set(second[2],19,outcome(665,'Defer'));
  set(second[3],20,keep);
  const repeatedStatus=()=>impact(project([second,source],null,second[3])).cases.find(c=>c.change.source==='M17');
  assert.equal(repeatedStatus().state,'deferred');
  set(second[3],20,again);
  assert.equal(repeatedStatus().state,'reviewed');
  assert.equal(repeatedStatus().reviews.at(-1).ref.revision,4);
  const question=write(666,'Review 666','Review',pins,'Ride required.',{open:'Who witnessed it?',outcome:'Revise in part'});
  assert.equal(reviewOnly(question).outstanding_questions[0],'Who witnessed it?');
  // Badly aligned save times warrant a separate warning, not invented
  // order. Even an exact triple cannot silently clear this discrepancy.
  set(alternate[1],16,keep);
  const skewed=impact(project([alternate,source],null,alternate[0])).cases.find(item=>item.change.source==='M17');
  assert.equal(skewed.order,'uncertain');
  assert.equal(skewed.open,true);
  assert.equal(skewed.state,'check_timing');
  // Multiple claims can coexist. Withdrawing one observation on a
  // mixed save must not describe an unrelated decision as withdrawn.
  const mixed=chain(50,2);
  const change=write(667,'Mixed','Withdrawal',target(),'Separate report.');
  const x=note(668,'Observation','Field','No change.');
  set(mixed[0],16,change,x,d10);
  set(mixed[1],17,write(669,'Recall','Withdrawal',[ref(mixed[0],x,'Change target')],'Only that observation.'));
  const summary=evidenceFor(project([mixed,source],null,mixed[1])).scope[0].last_judgment;
  assert.equal(summary.kind,'Decision');assert.equal(summary.summary,'Hold.');
  assert(!summary.direct_review);
  const claim=evidenceFor(read(21)).evidence.find(e=>e.evidence_role==='Condition');
  assert(!claim.direct_checks.some(n=>n.role==='Review'));
  // A bounded jump is an alternative to paging, not a new definition
  // of an open case. Keep earlier and scope matches reachable in order.
  const book=chain(70,1,14),updates=chain(71,75,17),desk=chain(72,76,18);
  const receipt=note(801,'Observation','Station','Witnessed test.');
  const choice=write(802,'Dispatch','Decision',[ref(book[0],receipt,'Condition')],'Wait for a certificate.');
  set(book[0],14,receipt);set(desk[0],16,choice);
  for(const [i,entry] of updates.entries()){
    const amendment=write(810+i,'Test '+i,'Verification',[ref(book[0],i===6?null:receipt,'Change target')],'Report '+i);
    set(entry,17,amendment);
    if(i===6)continue;
    const examined=[ref(desk[0],choice,'Decision under review'),ref(book[0],receipt,'Basis under review'),ref(entry,amendment,'Change examined')];
    set(desk[i+1],18,write(900+i,'Filed '+i,'Review',examined,'Report read.',
      {open:i===7?'Certificate number?':undefined,outcome:i===72?'Defer':'Keep'}));
  }
  const full=project([desk,book,updates],null,desk[0]);
  const seek=(view,page)=>chronicleImpact(view,null,true,true,page,true);
  const scan=seek(full,0);
  assert.equal(scan.next_open_page_limit,10);
  assert.equal(scan.page,10);assert(scan.more);assert(!scan.open_scan.found);
  assert.equal(scan.open_scan.skipped_cases,54);
  assert.equal(scan.open_scan.scope_or_timing_checks,1);
  assert.equal(scan.open_scan.with_open_questions,1);
  assert.deepEqual(Array.from(scan.open_scan.question_pages),[1]);
  assert.equal(chronicleImpact(full,null,true,true,1).cases[0].state,'check_scope');
  const next=seek(full,scan.page);
  assert.equal(next.page,12);assert(!next.more);assert(next.open_scan.found);
  assert.equal(next.open_scan.after_page,10);
  assert.equal(next.open_scan.through_page,12);
  assert.equal(next.cases[0].state,'deferred');
  assert.deepEqual(next.cases,chronicleImpact(full,null,true,true,next.page).cases);
  assert(!next.complete_outside_selection);
  // Another decision can be missing its source altogether. A jump
  // across earlier reports may not hide that gap or infer awareness.
  const late=desk.map(r=>({...r,recorded_at:at(18)}));
  late[9].sources=[];
  const incomplete=project([late,book,updates,map.slice(0,1)],null,late[0]);
  const outside=seek(incomplete,0);
  assert.equal(outside.unresolved,1);
  assert.equal(outside.open_scan.scope_or_timing_checks,2);
  assert.equal(outside.open_scan.with_open_questions,1);
  assert(!outside.open_scan.found);
  assert(chronicleImpact(incomplete,null,true,true,1).cases.some(c=>c.state==='earlier_change'&&c.awareness==='unknown'));
  assert.equal(seek(incomplete,outside.page).cases[0].state,'deferred');
  const before=seek(project([desk,book,updates],17,desk[0]),0);
  assert.equal(before.page,1);assert(before.open_scan.found);
  assert.equal(before.open_scan.question_pages.length,0);
  assert(before.cases.every(c=>!c.can_record&&!c.reviews.length));
  assert(!JSON.stringify(before).includes('Certificate number?'));
  const noOpen=seek(project([desk,book,updates.slice(0,70)],null,desk[0]),10);
  assert(!noOpen.more);assert(!noOpen.open_scan.found);assert.equal(noOpen.cases.length,4);
  assert.equal(chronicleImpact(full,null,true,false,0,true).open_scan,undefined);
  const partial=chronicleImpact(spread,null,false,true,1);
  assert.equal(partial.explicit_decisions,2);
  assert.equal(partial.cases.length,6);
  const key=chronicleCaseKey(chronicleReviewPins(partial.cases[0]));
  const offset=chroniclePageOf(spread,key);
  const current=chronicleAgent({...spread,reviewPage:offset},'Lineage',null,false,null,true,2);
  assert(!current.allowed_actions.includes('record_a_change'));
  assert(current.impact.cases.some(item=>chronicleCaseKey(chronicleReviewPins(item))===key));
  if(offset)assert(current.allowed_actions.includes('show_previous_review_page'));
}
changeScope();

checkTrials({chain,at,note,seal,track,declaration,chronicleDeclaration,chronicleCollection,chronicleAgent,previewFor,
  chronicleBrief,chronicleBriefText});
checkBrief({chain,at,note,seal,track,chronicleDeclaration,chronicleCollection,chronicleOutlookValue,chronicleOutlook,chronicleBrief,chronicleBriefText});
checkDecisionContinuity({chain,at,note,track,chronicleDeclaration,chronicleCollection,chronicleAgent,chronicleRegister,chronicleImpact,chronicleBrief});
checkForecastContinuity({chain,seal,at,note,track,chronicleDeclaration,chronicleCollection,chronicleAgent,chronicleImpact,
  chronicleOutlook,chronicleOutlookValue,chronicleRegister,chroniclePreview,chronicleEdge,chronicleProvenance});
const start=performance.now(),long=Array.from({length:6},(_,i)=>track(chain(i+10,1024)));
const large=chronicleCollection(long),tied=large.read({at:at(6),selected:long[5].model.events[777].id});
assert.equal(tied.search.length,6144);
assert.equal(large.instants.length,1);
assert.equal(tied.event.n,778);
assert.equal(long[0].model.read(513,512).visible.length,513);
for(const zoom of ['Year','Quarter','Month','Day','Event']){
  const columns=chronicleColumns(tied,zoom);
  assert.equal(columns.length,1);
  assert.equal(columns[0].marks.size,6);
  assert.equal(columns[0].marks.get(tied.event.work).length,1024);
}
assert.throws(()=>chronicleCollection([...long,track(a)]));
console.log(JSON.stringify({chronicle_projection:'pass',synthetic_same_time_saves:6144,
  model_and_five_scales_ms:Math.round(performance.now()-start)}));
