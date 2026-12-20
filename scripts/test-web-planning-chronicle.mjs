// Local, synthetic projection checks. No Worker, login or durable state.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const sources=await Promise.all(['record-workspace','chronicle-model','chronicle-calendar'].map(name=>
  readFile(new URL('../apps/web_planning/src/'+name+'.js.txt',import.meta.url),'utf8')));
const {chronicleModel,chronicleCollection,chronicleColumns,chronicleTick,chronicleAgent,chronicleNote,chronicleDeclaration,chroniclePeriods}=
  runInNewContext(sources.join('\n')+'\n;({chronicleModel,chronicleCollection,chronicleColumns,chronicleTick,chronicleAgent,chronicleNote,chronicleDeclaration,chroniclePeriods})');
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
    previous,conditions:{correction:previous?'Revised estimate':null}})});
questions[1].sources=[question(22,null)];
questions[2].sources=[question(23,{...ref(questions[1]),source_ref:questions[1].sources[0].source_ref})];
assert.equal(chronicleCollection([track(questions)]).read({}).sources.length,0); // No server confirmation
const verified=chronicleCollection([{model:chronicleModel(questions.at(-1),questions,[[2,0],[3,0]])}]);
assert.equal(verified.read({}).sources.map(s=>s.role).join(','),'Previous question,Question basis');
assert.equal(verified.read({revision:2}).sources[0].note,questions[0].sources[1].source_ref);
assert.doesNotMatch(agent(verified.read({revision:2})),/Revised estimate/);
assert.match(agent(verified.read({})),/Revised estimate/);
const withCarry=[...questions,{...questions[2],predecessor:questions[2].fingerprint,fingerprint:seal(9999),revision:4}];
const carry=chronicleModel(withCarry.at(-1),withCarry,[[2,0],[3,0]]).read(4,4);
assert.equal(carry.event.label,'Revision');
assert.equal(carry.sources.length,0);
assert.equal(chronicleAgent(carry,'Outlook').follow_up_questions[0].ref.revision,3);
assert(!chronicleAgent(carry,'Outlook',null,true).allowed_actions.includes('open_in_workspace'));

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
