// Run by test-web-planning-chronicle.mjs against the Web reader. All
// statements, actors, times and seals are synthetic.
import assert from 'node:assert/strict';

export function checkBrief({chain,at,note,seal,track,chronicleDeclaration:parse,chronicleCollection,
  chronicleOutlookValue:wire,chronicleOutlook,chronicleBrief,chronicleBriefText:text}){
  const project=(rows,opts={})=>chronicleCollection(rows.map(r=>({...track(r),name:'Later title'}))).read(opts);
  const group=(d,id)=>d.sections.find(s=>s.id===id);
  const point=(d,row,role)=>{
    const link=row.refs.find(r=>r.role===role);
    assert(link,'Missing handoff reference · '+role);
    return d.sources[link.index-1];
  };
  function brief(view,pages){
    const d=chronicleBrief(view,pages,'2026-10-30'),plain=text(d);
    assert(!JSON.stringify(d).includes('Later title'));
    for(const {index,ref,source_ref} of d.sources){
      const e=view.byId.get(ref.fingerprint);
      assert(e&&e.n===ref.revision&&e.r.work_id===ref.work_id);
      if(source_ref)assert(e.statements.some(s=>s.source_ref===source_ref)&&plain.includes(source_ref));
      assert(plain.includes('['+index+']')&&plain.includes(ref.fingerprint));
    }
    for(const g of d.sections)for(const row of g.rows){
      assert(row.refs.length&&plain.includes(row.label)&&plain.includes(row.text));
      for(const detail of row.detail||[])assert(plain.includes(detail));
      for(const link of row.refs)assert(d.sources[link.index-1]&&plain.includes(link.role+' ['+link.index+']'));
    }
    return d;
  }
  const pin=(r,role,i=0)=>({role,pin:r.fingerprint,note:r.sources[i].source_ref});
  let n=0;
  function statement(kind,source,data,version=2){
    const occurrence=(++n).toString(16).padStart(24,'0');
    const value=version===5?wire(kind,{basis:[],voice:'My statement',occurrence,...data},version):
      version===3?{text:data.text,basis:data.basis,open:data.open,occurrence,additional:data.additional,updates:data.updates}:data;
    const s={trust_class:'user_declaration',source_ref:seal(875000+n),external_ref:{observed_at:null},
      compatibility_source_ref:{external_id:'augnes.chronicle.v'+version+'|'+kind+'|'+source},
      bounded_summary:JSON.stringify(value),why_included:'Unclassified / needs review'};
    assert(parse(s),s.bounded_summary);
    return s;
  }

  // One update resolves a question and raises two more. The answer is
  // the second statement on an earlier save, not its sibling or a later result.
  const log=chain(85,6);
  log.forEach((r,i)=>{r.recorded_at=at(i+1);});
  log[0].sources=[note(851,'Observation','Gate','Both paths need a night test.')];
  const question='Did both paths pass at night?';
  const decision=statement('Decision','Gate',{text:'Check before opening.',basis:[pin(log[0],'Support')],open:question});
  log[1].sources=[decision];
  const result=note(852,'Result','Night shift','Only the south path passed.');
  log[2].sources=[note(853,'Result','Day shift','Both passed in daylight.'),result];
  const id=decision.source_ref+':0',followed=pin(log[1],'Decision followed'),proof=pin(log[2],'Answer evidence',1);
  const resolve=(after,evidence,extra={})=>statement('Follow-up','Desk',{text:'Keep north closed.',
    basis:evidence?[followed,evidence]:[followed],...extra,
    updates:[{question:id,after,action:'Resolve',evidence:'Checked',cite:evidence?true:undefined}]},3);
  const closed=resolve(decision.source_ref,proof,{open:'Independent check?',additional:['Publish the notice?']});
  log[3].sources=[closed];
  const until=n=>brief(project([log.slice(0,n)]));
  const prior=brief(project([log],{revision:3}));
  assert.equal(group(prior,'resolved'),undefined);
  assert.equal(group(prior,'questions').rows[0].text,question);
  assert(!text(prior).includes(closed.source_ref));
  const paired=until(4),pair=group(paired,'resolved')?.rows[0];
  assert(pair,'Resolved question missing from Handoff');
  assert.equal(pair.question,id);
  assert.equal(pair.text,question);
  assert.equal(pair.state,'resolved');
  assert(!pair.open&&!pair.check);
  assert.equal(pair.answer.text,result.bounded_summary);
  assert.equal(point(paired,pair,'Raised').ref.revision,2);
  assert.equal(point(paired,pair,'Resolution').source_ref,closed.source_ref);
  assert.equal(point(paired,pair,'Evidence').source_ref,result.source_ref);
  assert.equal(paired.sources[pair.answer.index-1].ref.revision,3);
  assert.deepEqual(Array.from(group(paired,'questions').rows,q=>q.text),['Independent check?','Publish the notice?']);
  const copy=text(paired),excerpt=copy.split('Resolved questions\n')[1].split('\n\n')[0];
  assert(excerpt.includes(question)&&excerpt.includes(result.bounded_summary)&&excerpt.includes('Keep north closed.'));
  assert(!excerpt.includes('daylight')&&excerpt.includes('Reported evidence · Checked'));
  assert.equal(copy.split(result.bounded_summary).length,2);
  log[4].sources=[note(854,'Result','Next shift','New inspection pending.')];
  assert.equal(group(until(5),'resolved').rows[0].answer.text,result.bounded_summary);
  const reopen=statement('Follow-up','Desk',{text:'Review the log.',basis:[followed],
    updates:[{question:id,after:closed.source_ref,action:'Reopen'}]},3);
  log[4].sources=[reopen];
  assert.equal(group(until(5),'resolved'),undefined);
  const reopened=until(5),reopenedRow=group(reopened,'questions').rows.find(r=>r.question===id);
  assert(!reopenedRow.answer);
  assert.equal(point(reopened,reopenedRow,'Earlier report').source_ref,closed.source_ref);
  assert.equal(point(reopened,reopenedRow,'Earlier evidence').source_ref,result.source_ref);
  assert(!reopenedRow.refs.some(r=>r.role==='Evidence'));
  log[5].sources=[resolve(reopen.source_ref)];
  const unpinned=group(until(6),'resolved').rows[0];
  assert.equal(unpinned.answer.text,'Keep north closed.');
  assert(!unpinned.refs.some(r=>r.role==='Evidence'));
  assert(!unpinned.refs.some(r=>r.role==='Earlier report'||r.role==='Earlier evidence'));
  log[5].sources=[resolve(reopen.source_ref,{role:proof.role,pin:proof.pin})];
  const whole=until(6),row=group(whole,'resolved').rows[0];
  assert.equal(row.answer.text,'Keep north closed.');
  assert.equal(point(whole,row,'Evidence').source_ref,undefined);
  assert(text(whole).includes('Whole revision'));
  log[5].sources=[resolve(closed.source_ref,proof)];
  assert.equal(group(until(6),'resolved'),undefined);
  assert(group(until(6),'questions').rows.some(r=>r.state==='conflict'&&!r.answer));

  // Two questions on revision 4, two different reports on revision 5.
  // Deferral must retain the right report without adopting a neighboring pin.
  const independent=closed.source_ref+':0',publish=closed.source_ref+':1';
  const update=(text,updates,extra={})=>statement('Follow-up','Desk',{text,basis:[followed],updates,...extra},3);
  const request=update('Ask for the outside log.',[
    {question:independent,after:closed.source_ref,action:'Await evidence',evidence:'Requested'}]);
  const neighbor=update('The notice is ready.',[
    {question:publish,after:closed.source_ref,action:'Partial answer',evidence:'Received',cite:true}],{basis:[followed,proof]});
  const defer=update('Wait for funds.',[{question:independent,after:request.source_ref,action:'Defer'}]);
  log[4].sources=[neighbor,request];
  log[5].sources=[defer];
  const held=until(6),pending=d=>group(d,'questions').rows.find(r=>r.question===independent);
  const waiting=pending(held);
  assert.equal(point(held,waiting,'Update').source_ref,defer.source_ref);
  const earlierRequest=point(held,waiting,'Earlier report');
  assert.equal(earlierRequest.source_ref,request.source_ref);
  assert.equal(earlierRequest.ref.revision,5);
  assert(waiting.detail.some(t=>t.includes('['+earlierRequest.index+']')&&t.includes('Requested')&&t.includes('outside log')));
  assert(!JSON.stringify(waiting).includes('notice is ready')&&!waiting.refs.some(r=>['Evidence','Earlier evidence'].includes(r.role)));
  const atRequest=brief(project([log],{revision:5}));
  assert(!text(atRequest).includes('Wait for funds.')&&!pending(atRequest).refs.some(r=>r.role==='Earlier report'));
  // A stale edit is not the report. A newer unpinned report replaces the old one.
  log[5].sources=[update('Stale claim.',[
    {question:independent,after:closed.source_ref,action:'Resolve',evidence:'Checked',cite:true}],{basis:[followed,proof]})];
  const staleReport=until(6);
  assert.equal(pending(staleReport).state,'conflict');
  assert.equal(point(staleReport,pending(staleReport),'Earlier report').source_ref,request.source_ref);
  assert(!pending(staleReport).refs.some(r=>['Evidence','Earlier evidence'].includes(r.role)));
  log[5].sources=[update('Both files arrived.',[
    {question:independent,after:request.source_ref,action:'Partial answer',evidence:'Received'},
    {question:publish,after:neighbor.source_ref,action:'Continue',evidence:'Checked'}])];
  const fresh=until(6);
  for(const item of group(fresh,'questions').rows){
    assert(item.detail.some(t=>t.includes('Shared')&&t.includes('Both files arrived.')));
    assert(!item.refs.some(r=>['Evidence','Earlier evidence','Earlier report'].includes(r.role)));
  }
  assert(!text(fresh).includes('Ask for the outside log.'));

  // A correction keeps the pair in review. Removing the reporting work
  // leaves only the local resolution, never its target's text or identity.
  const lab=chain(86,2);
  lab[0].recorded_at=at(3);
  lab[0].sources=[note(855,'Result','Lab','External night report.')];
  lab[1].recorded_at=at(5);
  lab[1].sources=[statement('Correction','Lab',{text:'Meter was off.',basis:[pin(lab[0],'Change target')]})];
  log[3].sources=[resolve(decision.source_ref,pin(lab[0],'Answer evidence'))];
  const alerted=brief(project([log.slice(0,4),lab])),flagged=group(alerted,'questions').rows[0];
  assert(flagged.check&&!flagged.open&&flagged.state==='resolved');
  assert.equal(flagged.answer.text,'External night report.');
  assert.equal(point(alerted,flagged,'Challenge').source_ref,lab[1].sources[0].source_ref);
  assert(!group(alerted,'resolved'));
  const hidden=until(4);
  assert.equal(group(hidden,'resolved').rows[0].answer.text,'Keep north closed.');
  assert(text(hidden).includes('Evidence unchecked'));
  for(const value of ['External night report.',lab[0].fingerprint,lab[0].sources[0].source_ref]){
    assert(!JSON.stringify(hidden).includes(value)&&!text(hidden).includes(value));
  }

  // Resolving again does not transfer a correction of the earlier report
  // to the new evidence. The alert retains its own reporting step.
  log[4].sources=[resolve(log[3].sources[0].source_ref,proof)];
  lab[1].recorded_at=at(6);
  const again=brief(project([log.slice(0,5),lab])),review=group(again,'questions').rows[0];
  assert.equal(review.answer.text,result.bounded_summary);
  assert.equal(point(again,review,'Resolution').ref.revision,5);
  assert.equal(point(again,review,'Evidence').source_ref,result.source_ref);
  const earlier=review.refs.find(r=>r.role==='Earlier report');
  assert(earlier,'The correction must identify its earlier report');
  assert.equal(again.sources[earlier.index-1].source_ref,log[3].sources[0].source_ref);
  assert(review.detail.some(t=>t.includes('earlier report ['+earlier.index+']')&&t.includes('Meter was off.')));
  assert(!text(until(5)).includes('Meter was off.'));
  // Reopening keeps the last report (R5) distinct from the report
  // whose evidence triggered the challenge (R4).
  log[5].sources=[update('Revisit both reports.',[
    {question:id,after:log[4].sources[0].source_ref,action:'Reopen'}])];
  const revisit=brief(project([log,lab])),active=group(revisit,'questions').rows[0];
  const reports=active.refs.filter(r=>r.role==='Earlier report').map(r=>revisit.sources[r.index-1]);
  assert.equal(active.state,'reopened');
  assert.equal(point(revisit,active,'Earlier evidence').source_ref,result.source_ref);
  assert.deepEqual(Array.from(reports,r=>r.ref.revision),[5,4]);
  assert(active.detail.some(t=>t.includes('Earlier report ['+reports[0].index+']')&&t.includes('Checked')));
  assert(active.detail.some(t=>t.includes('earlier report ['+reports[1].index+']')&&t.includes('Meter was off.')));

  // A status change must not hide the source of the wording in force.
  const reword=statement('Follow-up','Desk',{text:'Limit this to the south path.',basis:[followed],
    updates:[{question:id,after:decision.source_ref,action:'Reword',wording:'Did south pass?'}]},3);
  log[3].sources=[reword];
  const deferred=update('Wait for the next shift.',[{question:id,after:reword.source_ref,action:'Defer'}]);
  log[4].sources=[deferred];
  const originalView=brief(project([log],{revision:3}));
  assert.equal(group(originalView,'questions').rows[0].text,question);
  assert(!text(originalView).includes(reword.source_ref));
  const justChanged=until(4),current=group(justChanged,'questions').rows[0];
  assert.equal(point(justChanged,current,'Update').source_ref,reword.source_ref);
  assert(!current.refs.some(r=>r.role==='Reworded'));
  const delayed=until(5),delayedRow=group(delayed,'questions').rows[0];
  assert.equal(delayedRow.text,'Did south pass?');
  assert.equal(point(delayed,delayedRow,'Reworded').source_ref,reword.source_ref);
  assert.equal(point(delayed,delayedRow,'Update').source_ref,deferred.source_ref);
  const stale=update('Try a stale edit.',[
    {question:id,after:decision.source_ref,action:'Reword',wording:'Did north pass?'}]);
  log[5].sources=[stale];
  const disputedEdit=until(6),disputedRow=group(disputedEdit,'questions').rows[0];
  assert.equal(disputedRow.text,'Did south pass?');
  assert.equal(point(disputedEdit,disputedRow,'Reworded').source_ref,reword.source_ref);
  assert.equal(point(disputedEdit,disputedRow,'Conflicting update').source_ref,stale.source_ref);
  log[4].sources=[resolve(reword.source_ref,proof)];
  const revised=until(5),changed=group(revised,'resolved').rows[0];
  assert.equal(changed.text,'Did south pass?');
  assert.equal(point(revised,changed,'Reworded').source_ref,reword.source_ref);
  log[5].sources=[update('Review the log.',[{question:id,after:log[4].sources[0].source_ref,action:'Reopen'}])];
  const reopenedEdit=until(6),openEdit=group(reopenedEdit,'questions').rows[0];
  assert.equal(point(reopenedEdit,openEdit,'Reworded').source_ref,reword.source_ref);
  assert.equal(point(reopenedEdit,openEdit,'Earlier report').source_ref,log[4].sources[0].source_ref);

  // A second edit supersedes the first. Its report already cites that exact edit.
  const narrowed=update('Asked for the second night log.',[
    {question:id,after:reword.source_ref,action:'Reword',wording:'Did south pass twice?',evidence:'Requested'}]);
  const hold=update('Wait for the log.',[{question:id,after:narrowed.source_ref,action:'Defer'}]);
  const narrowedView=brief(project([[...log.slice(0,4),{...log[4],sources:[narrowed]},{...log[5],sources:[hold]}]]));
  const narrowedRow=group(narrowedView,'questions').rows[0];
  assert.equal(narrowedRow.text,'Did south pass twice?');
  assert.equal(point(narrowedView,narrowedRow,'Earlier report').source_ref,narrowed.source_ref);
  assert(!narrowedRow.refs.some(r=>r.role==='Reworded'));

  // Pair pages must not hide open questions or shorten a result whose pair is off the page.
  const many=chain(87,3);
  many.forEach((r,i)=>{r.recorded_at=at(i+1);});
  many[0].sources=log[0].sources;
  many[1].sources=Array.from({length:7},(_,i)=>statement('Decision','Desk',{
    text:'Gate '+i,basis:[pin(many[0],'Support')],open:question}));
  many[2].sources=many[1].sources.map(({source_ref},i)=>statement('Follow-up','Desk',{
    text:'Inspection '+i,basis:[pin(many[1],'Decision followed',i)],
    updates:[{question:source_ref+':0',after:source_ref,action:'Resolve'}]},3));
  const pages=project([many,log.slice(0,5)],{selected:many[2].fingerprint});
  const page1=brief(pages),page2=brief(pages,{resolved:1});
  assert.equal(group(page1,'resolved').total,8);
  assert.equal(group(page1,'resolved').rows.length,6);
  assert.equal(group(page2,'resolved').rows.length,2);
  assert.equal(new Set([page1,page2].flatMap(p=>group(p,'resolved').rows.map(r=>r.question))).size,8);
  assert(group(page1,'observations').rows.some(r=>r.text===result.bounded_summary));
  assert.equal(text(page2).split(result.bounded_summary).length,2);

  // A copied note is not a new author. The two live claims both point
  // at A on the original save, even after one slips off the review page.
  const rows=chain(80,9);
  rows.forEach((r,i)=>{r.recorded_at=at(i+1);});
  for(const r of rows)r.definition.goal='Set the expected finish time for the demo.';
  const forecast=(text,extra={})=>statement('Forecast','Desk',{text,...extra},5);
  const a=forecast('Finish by 10:00');
  rows[1].sources=[a];
  const b=forecast('Finish after 10:30',{basis:[pin(rows[1],'Rebuts')]});
  rows[2].sources=[a,b];
  const a2=forecast('Finish by 10:10',{basis:[pin(rows[1],'Revises')],
    change:{expected:rows[2].fingerprint,confirm:'my-statement',why:'Ten minute buffer'}});
  rows[3].sources=[a,b,a2];
  for(let i=4;i<9;i++)rows[i].sources=[forecast('Separate estimate '+i)];
  const read=revision=>project([rows],{revision,selected:rows[revision-1].fingerprint});
  const before=brief(read(3)),present=brief(read(4));
  for(const hidden of [rows[3].fingerprint,a2.source_ref,'10:10','Ten minute buffer']){
    assert(!text(before).includes(hidden)&&!JSON.stringify(before).includes(hidden));
  }
  const live=d=>Array.from(group(d,'forecasts').rows).filter(r=>r.standing==='current');
  assert.deepEqual(live(before).map(r=>r.text).sort(),['Finish after 10:30','Finish by 10:00']);
  for(const d of [present,brief(read(9))]){
    const entries=live(d);
    for(const [relation,name,revision,source] of [['Revises','Finish by 10:10',4,a2],['Rebuts','Finish after 10:30',3,b]]){
      const row=entries.find(r=>r.text===name);
      assert(row.open&&row.actor==='unverified'&&row.status==='Awaiting observation'&&row.current_assessments===0);
      assert.equal(point(d,row,'Forecast').ref.revision,revision);
      assert.equal(point(d,row,'Forecast').source_ref,source.source_ref);
      assert.equal(point(d,row,relation).ref.fingerprint,rows[1].fingerprint);
      assert.equal(point(d,row,relation).source_ref,a.source_ref);
    }
  }
  assert.equal(present.forecasts.current,2);
  assert.equal(present.forecasts.to_review,2);
  assert(text(present).includes('Ten minute buffer'));
  const full=read(9),first=brief(full),second=brief(full,{forecasts:1});
  assert.equal(first.forecasts.to_review,7);
  assert(group(first,'forecasts').more&&text(first).includes('More pages omitted'));
  assert(!group(second,'forecasts').more&&text(second).includes('Previous page omitted'));
  const both=[...group(first,'forecasts').rows,...group(second,'forecasts').rows];
  assert.equal(new Set(both.map(r=>r.text)).size,8);
  assert.equal(both.find(r=>r.text==='Finish by 10:00').standing,'revised');
  assert.equal(chronicleOutlook(full,{filter:'all'}).entries.length,6);

  // A report, an observation and an assessment have different meanings.
  // Agreement by the first two assessors must not hide the third.
  const check=chain(84,4);
  check.forEach((r,i)=>{r.recorded_at=at(i+1);});
  check[0].sources=[forecast('Run a complete round trip')];
  const target=pin(check[0],'Forecast addressed');
  check[1].sources=[statement('Result','Desk',{text:'Saw departure',voice:'Self-report',basis:[target]},5)];
  const assess=(text,outcome)=>statement('Assessment','Desk',{text,outcome,
    basis:[target,pin(check[1],'Evidence examined')]},5);
  check[2].sources=[assess('One ride','Match'),assess('Car departed','Match')];
  check[3].sources=[assess('No return','Mismatch')];
  const agreed=brief(project([check],{revision:3})),disputed=brief(project([check]));
  assert.equal(agreed.forecasts.current,1);
  assert.equal(agreed.forecasts.to_review,0);
  const finding=group(disputed,'forecasts').rows[0];
  assert(finding.open&&finding.conflicting&&finding.current_assessments===3);
  assert.equal(finding.report_count,1);
  assert.equal(finding.observations,0);
  assert(text(disputed).includes('Self-report')&&text(disputed).includes('No return'));
  assert(disputed.sources.some(s=>s.source_ref===check[3].sources[0].source_ref));

  const trail=chain(81,3),desk=chain(82,2),map=chain(83,1);
  for(const r of desk)r.definition.goal='Decide which forest routes to sign.';
  for(const r of trail)r.definition.goal='Check both approaches to the festival.';
  map[0].definition.goal='Prepare the visitor map.';
  trail[0].sources=[note(810,'Observation','South','South path passed in daylight.'),
    note(811,'Observation','North','Lift light on.')];
  trail[1].recorded_at=at(10);
  trail[1].sources=[statement('Condition change','Inspection',{text:'Witness a complete ride.',
    basis:[pin(trail[0],'Change target',1)]})];
  trail[2].recorded_at=at(18);
  trail[2].definition.goal='Future destination';
  trail[2].sources=[note(812,'Observation','Later log','Ride reported later.',null,'2026-10-07')];
  desk[0].recorded_at=at(7);
  desk[0].sources=[statement('Decision','Day',{text:'Keep south open.',basis:[{...pin(trail[0],'Support'),scope:'Daylight only'}]}),
    statement('Decision','Sign',{text:'Hold the north sign.',basis:[pin(trail[0],'Condition',1)],open:'Was the light on?'})];
  const original=desk[0].sources[1].source_ref;
  desk[1].recorded_at=at(11);
  desk[1].sources=[statement('Follow-up','Next shift',{text:'Ask for a witness log.',basis:[pin(desk[0],'Decision followed',1)],
    updates:[{question:original+':0',after:original,action:'Replace',wording:'Who witnessed the full ride?'}]},3)];
  map[0].recorded_at=at(8);
  map[0].sources=[statement('Decision','Print',{text:'Hold map printing.',basis:[pin(desk[0],'Prior decision',1)]})];
  const past=project([desk,trail,map],{at:'2026-10-12',lookBack:true,focus:desk[0].project_id,direct:true});
  assert.equal(past.reports.length,0);
  const history=brief(past);
  assert.equal(history.works,3);
  assert(!history.latest);
  const affected=group(history,'changes').rows;
  assert.equal(affected.length,1);
  assert.equal(point(history,affected[0],'Decision').source_ref,original);
  assert.equal(point(history,affected[0],'Basis').source_ref,trail[0].sources[1].source_ref);
  assert.equal(point(history,affected[0],'Linked use').source_ref,map[0].sources[0].source_ref);
  assert(affected[0].open&&text(history).includes('Possible effect only'));
  assert(text(history).includes('South path passed in daylight.')&&text(history).includes('Daylight only'));
  assert(text(history).includes('Who witnessed the full ride?')&&!text(history).includes('Was the light on?'));
  const all=project([desk,trail,map],{at:'2026-10-12',lookBack:true});
  assert.equal(all.reports.length,1);
  assert.equal(text(brief(all)),text(history));
  for(const hidden of [trail[2].fingerprint,'Future destination','Ride reported later.'])assert(!JSON.stringify(history).includes(hidden));
  const limited=brief(project([desk]));
  assert(text(limited).includes('Source unchecked'));
  for(const hidden of [trail[0].fingerprint,trail[0].sources[1].source_ref,'Lift light on.','Hold map printing.']){
    assert(!text(limited).includes(hidden)&&!JSON.stringify(limited).includes(hidden));
  }
  assert.equal(group(limited,'changes'),undefined);
  console.log(JSON.stringify({chronicle_handoff:'pass',synthetic:true,forecasts_to_review:7,
    assessment_dissent:true,indirect_use:true,replaced_question:true,cutoff_and_selection:true,
    resolved_pairs:true,pair_paging:true,challenge_and_missing_evidence:true}));
}
