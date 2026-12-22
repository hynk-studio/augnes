// Run by test-web-planning-chronicle.mjs against the Web reader. All
// statements, actors, times and seals are synthetic.
import assert from 'node:assert/strict';

export function checkBrief({chain,at,note,seal,track,chronicleDeclaration:parse,chronicleCollection,
  chronicleOutlookValue:wire,chronicleOutlook,chronicleBrief,chronicleBriefText:text}){
  const project=(rows,opts={})=>chronicleCollection(rows.map(r=>({...track(r),name:'Later title'}))).read(opts);
  const group=(d,id)=>d.sections.find(s=>s.id===id);
  const point=(d,row,role)=>d.sources[row.refs.find(r=>r.role===role).index-1];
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
      version===3?{text:data.text,basis:data.basis,occurrence,updates:data.updates}:data;
    const s={trust_class:'user_declaration',source_ref:seal(875000+n),external_ref:{observed_at:null},
      compatibility_source_ref:{external_id:'augnes.chronicle.v'+version+'|'+kind+'|'+source},
      bounded_summary:JSON.stringify(value),why_included:'Unclassified / needs review'};
    assert(parse(s),s.bounded_summary);
    return s;
  }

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
    assessment_dissent:true,indirect_use:true,replaced_question:true,cutoff_and_selection:true}));
}
