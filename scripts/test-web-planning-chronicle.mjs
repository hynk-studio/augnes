// Local, synthetic projection checks. No Worker, login or durable state.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const sources=await Promise.all(['chronicle-declarations.cjs','record-workspace.js.txt','chronicle-events.mjs',
  'chronicle-model.js.txt','chronicle-evidence.js.txt','chronicle-calendar.js.txt'].map(async name=>
  (await readFile(new URL('../apps/web_planning/src/'+name,import.meta.url),'utf8')).replace(/^export \{.*\};$/gm,'').replace(/^export function /gm,'function ')));
const {chronicleModel,chronicleCollection,chronicleColumns,chronicleTick,chronicleAgent,chronicleNote,chronicleDeclaration,chroniclePeriods,
    chronicleEdge,chroniclePreview,chronicleUsePreview,chronicleProvenance,chronicleFinder}=
  runInNewContext(sources.join('\n')+'\n;({chronicleModel,chronicleCollection,chronicleColumns,chronicleTick,chronicleAgent,chronicleNote,chronicleDeclaration,chroniclePeriods,chronicleEdge,chroniclePreview,chronicleUsePreview,chronicleProvenance,chronicleFinder})',{AbortController,setTimeout,clearTimeout});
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
const previewFor=(v,items)=>{
  const {via,index,link}=v.evidence[0],edge=chronicleEdge(items[0],via,link);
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
