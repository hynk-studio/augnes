// Local projection only. The main Chronicle check supplies the product code.
import assert from 'node:assert/strict';
import { checkOpinionHistory } from './test-web-planning-opinions.mjs';

export function checkForecastContinuity({chain,seal,at,note,track,chronicleDeclaration:parse,chronicleCollection,
  chronicleAgent,chronicleImpact,chronicleOutlook:read,chronicleOutlookValue:wire,
  chronicleRegister,chroniclePreview,chronicleEdge,chronicleProvenance}){
  let nonce=0;
  function entry(kind,source,data,version=4,observed_at=null){
    const value=version>=4?wire(kind,{basis:[],occurrence:(++nonce).toString(16).padStart(24,'0'),...data},version):data;
    return {trust_class:'user_declaration',source_ref:seal(700000+ ++nonce),
      compatibility_source_ref:{external_id:'augnes.chronicle.v'+version+'|'+kind+'|'+source},
      external_ref:{observed_at},bounded_summary:JSON.stringify(value),why_included:'Unclassified / needs review'};
  }
  const key=(r,i=0)=>r.fingerprint+'/'+r.sources[i].source_ref;
  const pin=(r,i=0,role='Forecast addressed')=>({role,pin:r.fingerprint,note:r.sources[i].source_ref});
  const evidence=r=>pin(r,0,'Evidence examined');
  const project=(rows,r,options={})=>chronicleCollection(rows.map(track)).read({selected:r.fingerprint,...options});
  const items=(v,k)=>Array.from({length:4},(_,i)=>read(v,{key:k,offset:i*6}).selected.responses).flat();
  const challenge=(v,k,relation)=>items(v,k).find(x=>x.relation===relation);
  const exact=(v,r,i=0)=>read(v,{key:key(r,i)},true,'2026-10-25').selected;

  const own=(kind,who,data)=>entry(kind,who,{voice:'My statement',...data},5);
  const change=(base,why)=>({expected:base.fingerprint,confirm:'my-statement',why});
  checkOpinionHistory({chain,at,seal,track,chronicleCollection,chronicleImpact,entry,own,change,pin,key,evidence,project,exact,parse,read,chronicleAgent});
  // Keep unknown or edited JSON opaque. A zero probability is meaningful.
  const bare=entry('Forecast','A',{text:'Short claim',probability:0});
  assert.equal(parse(bare).probability,0);
  assert.equal(parse(entry('Forecast','A',{text:'No confidence'})).probability,undefined);
  const raw=JSON.parse(bare.bounded_summary);
  for(const bad of [{...raw,unknown:'yes'},{...raw,confidence:'also qualitative'},{...raw,probability:-1},
    {...raw,probability:101},{...raw,probability:'60'},{...raw,occurrence:0},{...raw,basis:[null]},
    {...raw,occurrence:'truncated'},{...raw,text:' '},{...raw,text:'n'.repeat(2000)},{...raw,basis:'not a list'}])
    assert.equal(parse({...bare,bounded_summary:JSON.stringify(bad)}),null);
  for(const bad of [{...bare,trust_class:'imported_unverified'},{...bare,bounded_summary:'{'},
    {...bare,bounded_summary:bare.bounded_summary.replace('{','{"text":"Forged",')},
    entry('Forecast','A|B',{text:'test'}),entry('Forecast','A',{text:'test',due:'2026-02-29'}),
    entry('Forecast','A',{text:'test',basis:[{role:'Revises',pin:seal(89)}]}),
    entry('Forecast','A',{text:'test',basis:Array.from({length:6},(_,i)=>({role:'Grounds',pin:seal(i)}))}),
    entry('Observation','A',{text:'No target'}),entry('New kind','A',{text:'unknown'})])
    assert.equal(parse(bad),null);

  const a=chain(41,4),b=chain(42,4),c=chain(43,6),d=chain(44,2),other=chain(45,2);
  for(const [rows,days] of [[a,[7,9,16,19]],[b,[10,11,12,20]],[c,[11,12,13,14,15,18]],[d,[9,17]],[other,[12,14]]])
    rows.forEach((r,i)=>{r.recorded_at=at(days[i]);});
  a[0].sources=[note(404,'Observation','Gate','Condition P'),note(405,'Observation','Test','Condition Q')];
  a[1].sources=[own('Forecast','Lia',{text:'Open by noon',due:'2026-10-11',criterion:'Ride',conditions:'No outage',
    reason:'Prior run',reconsider:'Breakdown',horizon:'Before noon',probability:65,basis:[pin(a[0],0,'Condition')]}),
    entry('Forecast','Model',{text:'Open by noon',confidence:'Uncertain',basis:[pin(a[0],1,'Grounds')]}),
    entry('Forecast','Lia',{text:'Open by noon'})];
  const f=pin(a[1]),g=pin(a[1],1),target=key(a[1]);
  for(const n of [entry('Result','X',{text:'Whole only',basis:[{role:f.role,pin:f.pin}]}),
    entry('Assessment','Y',{text:'Unfounded',outcome:'Match',basis:[f]}),
    entry('Assessment','Y',{text:'Same evidence twice',outcome:'Partial match',basis:[f,g,g]}),
    entry('Result check','Y',{text:'Unfounded',outcome:'Supports report',basis:[f]}),
    entry('Action','Y',{text:'Duplicate',basis:[f,f]}),entry('Action','Y',{text:'test',basis:[f],intervention:'true'})])
    assert.equal(parse(n),null);
  a[2].sources=[own('Forecast','Lia',{text:'Open after a ride',change:change(a[1],'Inspection alone is insufficient'),basis:[{...f,role:'Revises'}],conditions:'Retest',confidence:'Low'})];
  a[3].sources=[own('Retraction','Lia',{text:'No matching lift',change:change(a[2]),
    basis:[pin(a[2],0,'Withdraws'),pin(a[1],0,'Original statement')]})];
  b[0].sources=[entry('Decision','Counter',{text:'Wait to print',basis:[{...f,role:'Condition',scope:'North only'}]},2),
    entry('Decision','Counter',{text:'Use south',basis:[{...g,role:'Support'}]},2)];
  b[1].sources=[entry('Action','Staff',{text:'Post an extra guide',occurred_on:'2026-10-11',basis:[g,pin(b[0],1,'Decision acted on')],intervention:true})];
  b[2].sources=[entry('Decision','Field',{text:'Hold shift change',basis:[{...pin(b[0],0,'Prior decision'),scope:'Shift 1'}]},2)];
  b[3].sources=[entry('Retraction','Lia',{text:'Another work',basis:[{...g,role:'Withdraws'}]})];
  c[0].sources=[entry('Observation','Tester',{text:'Only inspection',basis:[f,g],occurred_on:'2026-10-08'},
    4,'2026-10-10T09:50:00Z')];
  c[1].sources=[entry('Result','Lia',{text:'Ride report',basis:[f,pin(c[0],0,'Grounds')]})];
  c[2].sources=[entry('Result check','Lia',{text:'My own log',outcome:'Supports report',basis:[f,pin(c[1],0,'Report checked')]})];
  c[3].sources=[own('Assessment','Checker',{text:'Only one leg',outcome:'Partial match',basis:[f,evidence(c[1])]})];
  c[4].sources=[entry('Correction','Tester',{text:'Wrong lift',basis:[pin(a[0],0,'Change target')]},2)];
  c[5].sources=[own('Assessment','Checker renamed',{text:'Identity unresolved',outcome:'Insufficient observations',
    change:change(c[4],'The serial number is wrong'),basis:[f,pin(c[3],0,'Revises'),evidence(c[4])]})];
  d[0].sources=[entry('Forecast','Team',{text:'Different alternative',basis:[{...f,role:'Alternative to'}]})];
  d[1].sources=[entry('Assessment','Another reviewer',{text:'Two journeys required',outcome:'Mismatch',basis:[f,evidence(c[0])]})];
  other[0].sources=[entry('Result','Someone',{text:'No access to other claim',basis:[pin(d[0])]})];
  other[1].sources=[entry('Result check','Someone',{text:'Matched text only',outcome:'Supports report',basis:[g,pin(other[0],0,'Report checked')]})];

  const rows=[a,b,c,d],snapshot=project(rows,a[1],{at:at(9),frozen:a[1].fingerprint});
  const snap=chronicleAgent(snapshot,'Outlook',undefined,false,null,true);
  assert.equal(snapshot.search.length,2);
  assert.equal(snap.outlook.counts.all,3);
  assert.equal(snap.outlook.selected.source,'Lia');
  assert.equal(snap.outlook.selected.status,'Awaiting observation');
  assert.equal(snap.outlook.selected.probability,65);
  assert.equal(snap.outlook.selected.basis[0].point.text,'Condition P');
  assert(!snap.outlook.selected.can_record&&!snap.outlook.selected.can_revise);
  assert.equal(snap.position.forecast_save.fingerprint,a[1].fingerprint);
  assert.doesNotMatch(JSON.stringify(snap),/Different alternative|Wrong lift|Only inspection|Checker|Wait to print|Ride report/);
  assert.throws(()=>project(rows,a[1],{at:at(11),frozen:a[1].fingerprint}));
  // A current project name can give away a later discovery.
  const renamed=chronicleCollection(rows.map(r=>({...track(r),name:'Later revelation'})));
  assert.match(JSON.stringify(chronicleAgent(renamed.read({}),'Progress')),/Later revelation/);
  for(const v of [renamed.read({at:at(9),frozen:a[1].fingerprint}),renamed.read({at:at(10),replaying:true})]){
    const record=chronicleAgent(v,'Outlook');
    assert.equal(record.position.access,'current');
    assert.equal(record.position.titles,'goals_at_cutoff');
    assert.doesNotMatch(JSON.stringify(record),/Later revelation/);
  }
  const hindsight=project(rows,a[1],{at:at(9),frozen:a[1].fingerprint,lookBack:true});
  assert.equal(hindsight.reports.length,1);
  assert.equal(hindsight.reports[0].observed_at,'2026-10-10T09:50:00Z');
  assert.equal(exact(hindsight,a[1]).report_count,0);
  const single=project([a.slice(0,2)],a[1]);
  assert.equal(read(single,{},false,'2026-10-10').selected.status,'Awaiting observation');
  assert.equal(read(single,{},false,'2026-10-11').selected.status,'Review due');
  const at14=project(rows,a[1],{at:at(14)}),r14=exact(at14,a[1]);
  assert.equal(r14.reported_assessment,'Partial match');
  assert.equal(r14.status,'Assessment recorded');
  assert(!r14.open);
  assert.equal(r14.positions[0].text,'Only one leg');
  assert.equal(r14.recent_reports[0].text,'Ride report');
  assert.equal(r14.recent_reports[0].grounds[0].point.statement,c[0].sources[0].source_ref);
  assert.equal(r14.unexamined_change,undefined);
  assert.equal(r14.decision_count,1);
  assert.equal(challenge(at14,target,'Decision').application,'North only');
  assert.equal(challenge(at14,target,'Decision').indirect[0].application,'Shift 1');
  assert.equal(challenge(at14,target,'Alternative forecast').order,'tied_across_work');
  assert.equal(r14.report_count,2);
  assert.equal(r14.check_count,1);
  assert.equal(challenge(at14,target,'Result check').work_author,c[2].author_ref);
  assert.equal(challenge(at14,target,'Observation').evidence[0].point.statement,g.note);
  assert.equal(chronicleAgent(at14,'Outlook').review.outcome,'unverified');
  assert.equal(chronicleAgent(at14,'Outlook').outlook.verification,'independent_verification_unknown');
  const second=exact(at14,a[1],1);
  assert.equal(second.report_count,1);assert.equal(second.check_count,0);
  assert.equal(second.assessment_count,0);
  assert.equal(second.confidence,'Uncertain');
  assert.equal(second.status,'Intervention reported');
  assert.equal(second.response_counts.actions,1);
  assert.equal(second.reported_assessment,undefined);
  assert.equal(exact(at14,a[1],2).related_count,0);
  const after=project(rows,c[4],{at:at(15)});
  assert.equal(read(after).counts.related,1);
  assert.equal(read(after).selected.statement,f.note);
  assert.equal(exact(after,a[1]).status,'Recheck evidence');
  const flagged=read(after,{key:target,decisionsOnly:true}).selected.unexamined_change;
  assert.equal(flagged.statement,c[4].sources[0].source_ref);
  assert.equal(flagged.target.statement,a[0].sources[0].source_ref);
  assert.equal(exact(after,a[1],1).unexamined_change,undefined);
  assert(!exact(after,a[1],1).recheck);
  assert.equal(exact(after,a[1]).decision_count,1);
  assert.equal(exact(after,a[1]).response_counts.observations,1);
  const final=project(rows,a[1]),all=exact(final,a[1]);
  assert(all.conflicting&&all.recheck&&all.more&&!all.can_revise);
  assert.equal(all.current_count,2);
  assert.equal(all.reported_assessment,undefined);
  assert.equal(challenge(final,target,'Revised forecast').text,'Open after a ride');
  // A decision can be behind several pages of evidence. The direct shortcut
  // must stay on the exact claim, preserve its old position and keep downstream
  // uses scoped, even when the same revision contains sibling claims.
  {
    const focused=read(final,{key:target,offset:6,decisionsOnly:true});
    assert.equal(focused.selected.response_filter,'decisions');
    assert.equal(focused.selected.offset,0);
    assert.equal(focused.selected.filtered_count,1);
    assert.equal(focused.selected.related_count,all.related_count);
    assert.deepEqual(Array.from(focused.selected.responses,r=>r.statement),[b[0].sources[0].source_ref]);
    assert.equal(focused.selected.responses[0].indirect[0].application,'Shift 1');
    assert(focused.allowed_actions.includes('show_all_forecast_records'));
    assert(!focused.allowed_actions.includes('page_forecast_records'));
    assert.equal(read(final,{key:target,offset:6}).selected.offset,6);
    const initial=read(snapshot,{key:target,decisionsOnly:true});
    assert.equal(initial.selected.response_filter,'all');
    assert.equal(initial.selected.decision_count,0);
    assert(!initial.allowed_actions.includes('show_forecast_decisions'));
    const many=chain(67,9,11);
    many.forEach((r,i)=>{r.sources=[entry('Decision','Desk '+i,{text:'Hold slot '+i,
      basis:[{...f,role:'Condition',scope:'Area '+i}]},2)];});
    const lots=project([a,many,c],a[1]);
    const first=read(lots,{key:target,decisionsOnly:true}),last=read(lots,{key:target,decisionsOnly:true,decisionOffset:6});
    assert.equal(first.selected.filtered_count,9);
    assert(first.selected.more&&!last.selected.more);
    assert.equal(first.selected.offset,0);assert.equal(last.selected.offset,6);
    assert(first.allowed_actions.includes('page_forecast_records')&&last.allowed_actions.includes('page_forecast_records'));
    const direct=[...first.selected.responses,...last.selected.responses];
    assert(direct.every(x=>x.relation==='Decision')&&new Set(direct.map(x=>x.application)).size===9);
    assert(read(lots,{key:target}).allowed_actions.includes('show_forecast_decisions'));
  }
  assert.equal(exact(final,a[2]).status,'Withdrawn');
  assert.equal(exact(final,a[2]).basis[0].point.text,'Open by noon');
  assert(!exact(final,a[1],1).withdrawn);
  assert(exact(final,a[1],1).warnings.includes('Earlier update · authorship unconfirmed'));
  const revised=exact(project([a,b,c],a[1]),a[1]);
  assert.equal(revised.recheck,false);
  assert.equal(revised.reported_assessment,'Insufficient observations');
  assert.equal(exact(project([...rows,other],a[1]),a[1],1).warnings.includes('Check report target'),true);
  const impacts=chronicleImpact(final,null,true,true,0);
  assert(impacts.cases.some(i=>i.decision.statement===b[0].sources[0].source_ref&&i.change.kind==='Assessment'));
  assert(!impacts.cases.some(i=>i.decision.statement===b[0].sources[1].source_ref&&i.change.kind==='Assessment'));
  const reduced=project([c],c[1]);
  assert.equal(read(reduced).counts.all,0);
  assert(!JSON.stringify(chronicleAgent(reduced,'Outlook')).includes(a[1].fingerprint));
  const restored=project(JSON.parse(JSON.stringify(rows)),a[1]);
  assert.equal(JSON.stringify(read(restored)),JSON.stringify(read(final)));
  assert.throws(()=>track([a[0],a[2]]));
  assert.throws(()=>track([{...a[1],predecessor:null}]));
  const earlier=project([a,b],a[1]);
  assert.equal(exact(earlier,a[1]).status,'Revised');
  assert.equal(exact(earlier,a[1]).reported_assessment,undefined);
  assert.equal(read(project([a],a[1])).selected.basis.length,1);
  assert.equal(read(project([b,a],a[1]),{},true).selected.can_revise,false);

  const legacy=chain(46,3);
  legacy[0].sources=[note(501,'Outlook','Legacy','Maybe tomorrow')];
  legacy[1].sources=[note(502,'Result','Witness','Opened',legacy[0].fingerprint)];
  legacy[2].sources=[legacy[0].sources[0]];
  const old=project([legacy],legacy[0],{at:at(6),frozen:legacy[0].fingerprint});
  assert.equal(old.search.length,1);
  assert(!JSON.stringify(read(old)).includes('Opened'));
  const unassigned=read(project([legacy],legacy[0])).selected;
  assert.equal(unassigned.legacy,true);
  assert.equal(unassigned.response_counts.revision_only,1);
  assert.equal(unassigned.report_count,0);
  assert.equal(unassigned.probability,undefined);
  assert.equal(unassigned.reported_assessment,undefined);
  const repeated=chain(47,3,9);
  repeated[0].sources=[bare];repeated[1].sources=[entry('Result','Team',{text:'Later same time',basis:[pin(repeated[0])]})];
  repeated[2].recorded_at=at(7);
  repeated[2].sources=[entry('Result','Team',{text:'Clock moved back',basis:[pin(repeated[0])]})];
  assert.equal(exact(project([repeated],repeated[0]),repeated[0]).report_count,2);
  const sameWork=chronicleCollection([track(repeated)]);
  let before=sameWork.read({at:at(9),frozen:repeated[0].fingerprint});
  before=sameWork.read(sameWork.next(before));
  assert.equal(before.search.length,2);
  assert.equal(before.event.r,repeated[1]);
  assert.equal(sameWork.read(sameWork.next(before)).event.r,repeated[2]);
  const calendar=chronicleCollection([track(repeated),track(d)]);
  const strict=calendar.read({at:at(9),frozen:repeated[0].fingerprint});
  const skewed=calendar.read(calendar.next(strict));
  assert.equal(skewed.event.r.recorded_at,at(7));
  assert(!skewed.tied); // Availability ties here. The save clocks do not.
  const sameTime=calendar.read({...calendar.next(strict),selected:repeated[0].fingerprint});
  assert.equal(sameTime.search.length,4);
  assert(sameTime.tied);
  assert.equal(calendar.next(sameTime).at,at(17));
  for(const perspective of ['Progress','Lineage','Outlook','Capability']){
    const v=project([repeated,d],repeated[0],{at:at(9),frozen:repeated[0].fingerprint});
    assert.doesNotMatch(JSON.stringify(chronicleAgent(v,perspective)),/Later same time|Clock moved back|Different alternative/);
  }
  // A late prefix cannot stand in for what was known at the forecast's
  // clock time. Use an explicit complete-prefix comparison across works.
  const slow=chain(48,2,10),peers=chain(49,3,6);
  slow[1].recorded_at=at(5);slow[1].sources=[bare];
  peers[1].recorded_at=at(8);peers[2].recorded_at=at(12);
  const late=chronicleCollection([track(slow),track(peers)]);
  assert.equal(late.read({at:'2026-10-05'}).search.length,0);
  const pending=late.read({selected:slow[1].fingerprint});
  assert(!read(pending).allowed_actions.includes('inspect_forecast_snapshot'));
  assert(read(pending).allowed_actions.includes('inspect_first_complete_prefix'));
  const completed=late.read({at:at(10),frozen:slow[1].fingerprint});
  assert.equal(chronicleAgent(completed,'Outlook').position.forecast_clock,'first_complete_prefix_only');
  assert.equal(completed.search.length,4);
  assert.equal(late.next(completed).at,at(12));

  // Withdraw a forecast used as a condition of another. Keep the
  // judgment intact and its finding visible while reopening the review.
  const nested=chain(50,16);
  nested[0].sources=[own('Forecast','A',{text:'Short claim',probability:0})];
  nested[1].sources=[entry('Forecast','B',{text:'Conditioned on A',basis:[pin(nested[0],0,'Condition')]})];
  const n=pin(nested[1]),state=i=>exact(project([nested.slice(0,i)],nested[1]),nested[1]);
  nested[2].sources=[entry('Decision','Desk',{text:'Open both gates',basis:[pin(nested[1],0,'Condition')]},2)];
  nested[3].sources=[entry('Result','Log',{text:'One car passed',basis:[n]})];
  const compare=(more=[],outcome='Match',i,prev)=>own('Assessment','Checker',{text:'Compared passenger log',
    conditions:'Dry day',outcome,change:i?change(nested[i-1],'Consider new information'):undefined,
    basis:[n,...(i?[pin(nested[prev],0,'Revises')]:[]),...(prev>4?[pin(nested[4],0,'Original statement')]:[]),
      ...(outcome==='Insufficient observations'?[]:[evidence(nested[3])]),...more]});
  nested[4].sources=[compare([evidence(nested[2])])];
  const initial=project([nested.slice(0,5)],nested[2]);
  assert.equal(chronicleAgent(initial,'Outlook').scope[0].last_judgment.direct_review,undefined);
  const basisReview=chronicleImpact(initial,null,true,true,0).cases[0];
  assert.equal(basisReview.change.outcome,'Match');
  assert.equal(basisReview.change.outlook.conditions,'Dry day');
  assert(!state(5).open);
  nested[5].sources=[own('Retraction','A',{text:'Withdraw A',change:change(nested[4]),basis:[pin(nested[0],0,'Withdraws')]})];
  assert.equal(state(6).status,'Recheck evidence');
  assert.equal(state(6).reported_assessment,'Match');
  assert.equal(state(6).responses.find(x=>x.relation==='Change to evidence').target.statement,nested[0].sources[0].source_ref);
  for(let i=6;i<10;i++)nested[i].sources=[entry('Correction','Correction '+i,{text:'Affected condition '+i,
    basis:[pin(nested[3],0,'Change target')]},2)];
  // Five examinations across two explicit revisions. The last batch
  // has room for two after the forecast, predecessor and original.
  nested[10].sources=[compare(nested.slice(5,8).map(evidence),'Insufficient observations',10,4)];
  nested[11].sources=[compare(nested.slice(8,10).map(evidence),'Insufficient observations',11,10)];
  assert(state(11).recheck);
  assert(!state(12).recheck);
  nested[12].sources=[compare([],'Partial match',12,11)];
  assert.equal(state(13).reported_assessment,'Partial match');
  assert(!state(13).recheck);
  const check=outcome=>entry('Result check','Checker',{text:'Read log',basis:[n,pin(nested[3],0,'Report checked')],outcome});
  nested[13].sources=[check('Inconclusive')];
  nested[14].sources=[compare([],'Match',14,12)];
  assert(state(15).inconclusive_check&&state(15).open);
  nested[15].sources=[check('Disputes report')];
  assert.equal(state(16).status,'Conflicting evidence');
  assert.equal(state(16).current_check_count,2);
  assert.equal(state(16).recent_check.outcome,'Disputes report');
  // An unacknowledged older objection is worth checking without
  // claiming it arrived after the forecast. Preserve the distinction.
  const prior=chain(52,7);
  prior[0].sources=[bare];
  const objection=i=>entry('Objection','Inspector '+i,{text:'Missing serial '+i,
    basis:[pin(prior[0],0,'Change target')]},2);
  prior[1].sources=[objection(1)];
  prior[2].sources=[entry('Forecast','Team',{text:'Based on a prior estimate',basis:[pin(prior[0],0,'Grounds')]})];
  const checkPrior=()=>exact(project([prior],prior[2]),prior[2]);
  assert.equal(checkPrior().status,'Check prior change');
  assert(checkPrior().prior_changes_only);
  assert.equal(checkPrior().responses[0].order,'earlier_in_work');
  prior[3].sources=[objection(2)];
  assert.equal(checkPrior().status,'Recheck evidence');
  assert(!checkPrior().prior_changes_only);
  for(let i=4;i<=6;i++)prior[i].sources=[entry(i===4?'Observation':'Result','Report '+i,
    {text:'Record '+i,basis:[pin(prior[2])]})];
  const pair=checkPrior();
  assert.equal(pair.report_count,3);
  assert.equal(pair.recent_reports[0].text,'Record 6');
  assert.equal(pair.recent_reports[1].text,'Record 4');
  // A pin on the edition and a pin within it can lead to one and the
  // same correction. Pagination counts occurrences, not lookup paths.
  const overlap=chain(53,3);
  overlap[0].sources=[note(601,'Observation','Scale','Eight people',null)];
  overlap[1].sources=[entry('Forecast','Reader',{text:'At most eight',basis:[
    pin(overlap[0],0,'Grounds'),{role:'Condition',pin:overlap[0].fingerprint}]})];
  overlap[2].sources=[entry('Correction','Scale',{text:'Eight bags',
    basis:[pin(overlap[0],0,'Change target')]},2)];
  const related=exact(project([overlap],overlap[1]),overlap[1]);
  const browse=chain(54,8);
  for(let i=0;i<7;i++)browse[i].sources=[entry('Forecast','Owner '+i,{text:'Review '+i})];
  const nonforecast=project([browse],browse[7]);
  const queue=chronicleAgent(nonforecast,'Outlook').outlook;
  const next=read(nonforecast,{page:1,filter:'attention'});
  assert.equal(queue.selected,undefined);
  assert(queue.more&&next.page===1&&!next.more);
  assert.deepEqual({corrections:related.related_count,rows:related.responses.length,
    forward:queue.allowed_actions.includes('page_forecasts'),back:next.allowed_actions.includes('page_forecasts')},
    {corrections:1,rows:1,forward:true,back:true});
  const reused=chain(55,6);
  reused[0].sources=[bare,entry('Forecast','Peer',{text:'Another claim'})];
  const first=pin(reused[0]),peer=pin(reused[0],1);
  reused[1].sources=[entry('Result','Log',{text:'Reported',basis:[first,peer,
    {role:'Grounds',pin:reused[0].fingerprint}]})];
  reused[2].sources=[entry('Assessment','Observer',{text:'Compared',outcome:'Match',
    basis:[first,evidence(reused[1])]})];
  reused[3].sources=[entry('Forecast','Planner',{text:'Use the report',basis:[pin(reused[1],0,'Condition')]})];
  const third=pin(reused[3]);
  reused[4].sources=[entry('Observation','Desk',{text:'Saw it',basis:[third]})];
  reused[5].sources=[entry('Result check','Checker',{text:'Wrong object',outcome:'Disputes report',
    basis:[first,pin(reused[1],0,'Report checked')]})];
  const beforeDispute=project([reused.slice(0,5)],reused[0]);
  const dispute=project([reused],reused[5]);
  assert(!exact(beforeDispute,reused[0]).recheck);
  assert.equal(exact(dispute,reused[0]).status,'Conflicting evidence');
  assert.equal(exact(dispute,reused[0],1).check_count,0);
  assert(!exact(dispute,reused[0],1).responses.some(r=>r.kind==='Result check'));
  const dependent=exact(dispute,reused[3]);
  assert.equal(dependent.check_count,0);
  assert.equal(dependent.status,'Recheck evidence');
  assert.equal(dependent.responses.find(r=>r.kind==='Result check').relation,'Change to evidence');
  // A forecast warning alone cannot identify which account to review.
  // The affected source may be second. Neither an adjacent statement nor
  // a whole-save link establishes that a particular report used it.
  {
    const tab=chain(68,3,11),record=chain(69,2,10),audit=chain(70,2,13);
    record[0].sources=[note(980,'Observation','Clock','Same reading'),note(981,'Observation','Clock','Same reading')];
    record[1].sources=[note(982,'Observation','Clock','Different instrument')];
    tab[0].sources=[bare];
    const report=(source,ground)=>entry('Result',source,{text:'Failed',basis:[
      pin(tab[0]),pin(record[1],0,'Grounds'),ground]});
    tab[1].sources=[report('Desk',pin(record[0],1,'Grounds')),report('Peer',pin(record[0],0,'Grounds')),
      report('Other',{role:'Grounds',pin:record[0].fingerprint})];
    tab[2].recorded_at=at(12);
    tab[2].sources=[report('Last desk',pin(record[0],1,'Grounds'))];
    audit[0].sources=[entry('Correction','Cal',{text:'Measured version two',
      basis:[pin(record[0],1,'Change target')]},2)];
    audit[1].recorded_at=at(14);
    audit[1].sources=[entry('Objection','Cal',{text:'Check entire log',
      basis:[{role:'Change target',pin:record[0].fingerprint}]},2)];
    const histories=[tab,record,audit],full=project(histories,tab[0]);
    const result=exact(full,tab[0]);
    const example=result.recent_reports[0].cited_change;
    assert.equal(example?.point.statement,audit[0].sources[0].source_ref);
    assert.equal(example.order,'recorded_after');
    assert.equal(result.recent_reports[0].grounds[1].link_index,example.link_index);
    const atTime=day=>exact(project([tab,record,[{...audit[0],recorded_at:at(day)}]],tab[0]),tab[0]).recent_reports[0].cited_change;
    assert.equal(atTime(12).order,'tied_across_work');
    assert.equal(atTime(11).order,'recorded_before');
    const linked=name=>result.responses.find(i=>i.source===name);
    assert.equal(linked('Desk').cited_change.point.text,'Measured version two');
    assert.equal(linked('Peer').cited_change,undefined);
    assert.equal(linked('Other').cited_change,undefined);
    assert.equal(result.report_count,4);
    assert.equal(result.check_count,0);
    assert.equal(result.reported_assessment,undefined);
    assert.equal(chronicleAgent(full,'Outlook').outlook.selected.recent_reports[0].cited_change.point.statement,example.point.statement);
    for(const limited of [project(histories,tab[0],{at:at(12)}),project([tab,record],tab[0]),project([tab,audit],tab[0])]){
      const visible=chronicleAgent(limited,'Outlook').outlook;
      assert(!visible.selected.recent_reports.some(r=>r.cited_change));
      assert.doesNotMatch(JSON.stringify(visible),/Measured version two|Check entire log/);
    }
  }
  // The preview of a decision's exact input must carry the same
  // assessment finding as the fully included, authorized source.
  const desk=chain(56,2,10),proof=chain(57,4);
  proof[0].sources=[bare];
  proof[1].sources=[entry('Result','Clerk',{text:'Zero',basis:[pin(proof[0])]})];
  proof[2].sources=[entry('Assessment','Lab',{text:'Compared loads',outcome:'Mismatch',
    conditions:'Dry',basis:[pin(proof[0]),evidence(proof[1])]})];
  proof[3].sources=[entry('Correction','Tech',{text:'Wet',basis:[pin(proof[2],0,'Change target')]},2)];
  desk[0].sources=[entry('Decision','Chair',{text:'Inspect',basis:[pin(proof[2],0,'Verification')]},2)];
  desk[1].sources=[entry('Forecast','Reader',{text:'New load'})];
  const cold=project([desk],desk[0]),events=track(proof).model.events;
  const {via,index,link}=cold.evidence[0];
  const peek={via,index,preview:chroniclePreview(chronicleEdge(events[2],via,link),events,parse,chronicleProvenance)};
  const original=chronicleImpact(cold,peek,true).cases[0].basis;
  const reg=(v,lookup)=>chronicleRegister(v,true,lookup,{index:0}).entries[0].terms.current_basis[0];
  const historic=project([desk],desk[1],{at:at(10),frozen:desk[1].fingerprint});
  // A saved step still has a per-work ceiling when another work joins
  // a later selection. R2 and R3 have identical availability clocks.
  const stepped=project([proof,desk],proof[0],{at:at(6),replaying:true,through:[proof[1].fingerprint]});
  assert.deepEqual({outcome:original.outcome,conditions:original.outlook?.conditions,inspected:reg(cold,peek).original.outcome,
    action:reg(historic).action,ceiling:stepped.search.length},
    {outcome:'Mismatch',conditions:'Dry',inspected:'Mismatch',action:'review_selected_histories',ceiling:2});
  assert.equal(reg(cold).action,'find_source');
  assert.doesNotMatch(JSON.stringify(chronicleAgent(stepped,'Outlook')),/Compared loads|Wet/);
  // A saved order in one work must not erase an unresolved clock in
  // another. Later well-ordered rows cannot settle a delayed report.
  const forecast=chain(61,2),log=chain(62,3);
  forecast[0].recorded_at=at(8);
  forecast[1].recorded_at=at(14);
  forecast[0].sources=[entry('Forecast','Shift',{text:'Cars will run'})];
  log.forEach((r,i)=>{
    r.recorded_at=at([11,10,12][i]);
    r.sources=[entry('Observation','Car '+i,{text:'Car '+i+' moved',basis:[pin(forecast[0])]})];
  });
  forecast[1].sources=[entry('Assessment','Inspector',{text:'Observed one car',outcome:'Partial match',
    basis:[pin(forecast[0]),evidence(log[2])]})];
  const reportTime=()=>exact(project([forecast,log],forecast[0]),forecast[0]);
  const delayed=reportTime();
  assert.equal(delayed.responses.find(r=>r.source==='Car 1').order,'uncertain');
  assert(delayed.warnings.includes('Order of evidence and assessment unknown'));
  assert(!delayed.newer_report&&delayed.open);
  log[1].recorded_at=at(11);
  assert(!reportTime().open);
  log[2].recorded_at=at(14);
  const sameInstant=reportTime();
  assert(!sameInstant.newer_report&&sameInstant.open);
  assert(sameInstant.warnings.includes('Order of evidence and assessment unknown'));
  log[2].recorded_at=at(15);
  assert(reportTime().newer_report);

  // Forecasts share an exact premise. One has considered the newest
  // change. Older outstanding changes must remain, including across
  // independent work and same-clock edits. Details keep every pin.
  const source=chain(63,1,2),changes=chain(64,4),otherChanges=chain(65,1,7),team=chain(66,2);
  source[0].sources=[note(921,'Observation','Parts','Counter installed')];
  const issue=i=>entry('Objection','Issue '+i,{text:'Check counter '+i,basis:[pin(source[0],0,'Change target')]},2);
  changes.forEach((r,i)=>{r.recorded_at=at([5,4,6,8][i]);r.sources=[issue(i)];});
  otherChanges[0].sources=[issue(4)];
  team[0].recorded_at=at(7);team[1].recorded_at=at(10);
  team[0].sources=['East','West'].map(place=>entry('Forecast',place,
    {text:'Open',basis:[pin(source[0],0,'Condition')]}));
  team[1].sources=[entry('Assessment','Inspector',{text:'Request another look',outcome:'Insufficient observations',
    basis:[pin(team[0]),evidence(changes[3]),evidence(otherChanges[0])]})];
  const look=()=>project([source,changes,otherChanges,team],team[0]);
  const initialLook=look();
  assert.equal(exact(initialLook,team[0]).status,'Recheck evidence');
  assert.equal(exact(initialLook,team[0]).related_count,6);
  changes[1].recorded_at=at(5);
  const known=look();
  assert.equal(exact(known,team[0]).status,'Check prior change');
  assert.equal(exact(known,team[0],1).status,'Recheck evidence');
  assert.equal(exact(known,team[0]).responses.filter(r=>r.examined).length,2);
  const tied=project([source,changes.slice(0,3),otherChanges,team.slice(0,1)],team[0]);
  assert.equal(exact(tied,team[0]).status,'Recheck evidence');
  assert.equal(exact(tied,team[0]).responses[0].order,'tied_across_work');
  const actions=chain(51,3);
  actions[0].sources=[bare];
  actions[1].sources=[entry('Action','Staff',{text:'Diverted passengers',basis:[pin(actions[0])],intervention:true})];
  actions[2].sources=[entry('Assessment','Staff',{text:'Unobserved alternative',outcome:'Cannot assess',
    basis:[pin(actions[0]),evidence(actions[1])]})];
  const acted=exact(project([actions],actions[0]),actions[0]);
  assert(acted.intervention&&!acted.intervention_unexamined&&!acted.open);
  assert.equal(acted.reported_assessment,'Cannot assess');
  console.log(JSON.stringify({chronicle_forecasts:'pass',synthetic:true,shared_observation:true,legacy_unassigned:true,
    precise_review_roles:true,batched_corrections:5,late_prefix:true}));
}
