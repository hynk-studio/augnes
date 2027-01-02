// Run with test-web-planning-chronicle.mjs. The synthetic seals are unique
// identities, not integrity evidence. Worker round trips have separate tests.
import assert from 'node:assert/strict';

export function checkDecisionContinuity({chain,at,note,track,chronicleDeclaration,chronicleCollection,chronicleAgent,chronicleRegister,chronicleImpact,chronicleBrief}){
  const origin=chain(70,6),work=chain(71,12),reader=chain(72,1);
  const save=(r,day,...sources)=>Object.assign(r,{recorded_at:at(day),sources});
  const pin=(role,r,s)=>({role,pin:r.fingerprint,note:s.source_ref});
  function write(i,kind,name,basis,extra={},version=3){
    const n=note(i,kind,name,'');
    const nonce=i.toString(16).padStart(24,'0');
    const occurrence=version===3&&['Review','Follow-up'].includes(kind)?nonce:undefined;
    n.compatibility_source_ref.external_id='augnes.chronicle.v'+version+'|'+kind+'|'+name;
    n.bounded_summary=JSON.stringify({text:name,basis,open:extra.open,outcome:extra.outcome,occurrence,
      ...extra});
    assert(chronicleDeclaration(n),n.bounded_summary);
    return n;
  }
  const action=(question,after,action,more)=>({question,after:after.source_ref,action,...more});
  const question='Where is the signed report?';
  const m14=note(3001,'Observation','M14','Witness required.');
  save(origin[0],14,m14);
  const condition=pin('Condition',origin[0],m14);
  const d=write(3002,'Decision','Night',[condition],{},2);
  const other=write(3003,'Decision','Day',[condition],{open:question},2);
  save(work[0],15,d,other);
  const m17=write(3004,'Condition change','M17',[{...condition,role:'Change target'}],{},2);
  save(origin[1],17,m17);
  const triple=[pin('Decision under review',work[0],d),{...condition,role:'Basis under review'},pin('Change examined',origin[1],m17)];
  const rev=(id,extra={},v=3)=>write(id,'Review','Night desk '+id,triple,{outcome:'Keep',...extra},v);
  const first=rev(3005,{outcome:'Revise conditions',open:question},2);
  save(work[1],18,first);
  const id=first.source_ref+':0';
  const follow=(i,updates,ref,open)=>write(i,'Follow-up','Relief '+i,
    [pin('Decision followed',work[0],d),...ref?[ref]:[]],{open,updates});
  const project=(length,at=null,others=[origin])=>chronicleCollection([work.slice(0,length),...others].map(track)).read({at});
  const state=(length,at,others)=>chronicleAgent(project(length,at,others),'Progress',null,false,null,true).decision_register.entries;
  const find=(length,at,others)=>state(length,at,others).find(item=>item.decision.source==='Night');
  const check=(length,at)=>chronicleImpact(project(length,at),null,true,true).cases.find(c=>c.decision.source==='Night');
  const report=note(3006,'Result','Lab','Signed report delivered.');
  save(origin[2],19,report);
  const proof=pin('Answer evidence',origin[2],report);
  const withdrawal=write(3007,'Withdrawal','Lab correction',[{...proof,role:'Change target'}],{},2);
  save(origin[3],23,withdrawal);
  save(origin[4],24);save(origin[5],25);
  save(work[2],19,rev(3008,{},2));
  assert.equal(find(3).questions[0].state,'uncertain');
  assert.equal(check(3).questions_to_check[0],question);
  // Re-selection is not another question. A blank v3 re-review is not a
  // disposition. Identical text on another decision still has its own ID.
  save(work[2],19,first,rev(3009));
  assert.equal(check(3).outstanding_questions[0],question);
  assert.equal(find(3).questions[0].id,id);
  save(work[3],19);
  save(work[4],20,first);
  const three=rev(3010,{open:question,additional:['Was the crew informed?']});
  save(work[5],20,three);
  assert.equal(find(6).question_counts.active,3);
  const q2=three.source_ref+':0',q3=three.source_ref+':1';
  const partial=follow(3011,[action(id,first,'Resolve',{evidence:'Received',cite:true}),
    action(q2,three,'Defer'),action(q3,three,'Replace',{wording:'Did the night lead confirm?'})],proof);
  save(work[6],21,partial);
  const q4=partial.source_ref+':7';
  const read=(n,key,day,others)=>find(n,day,others).questions.find(q=>q.id===key);
  assert.equal(find(7).question_counts.active,2);
  assert.equal(read(7,id).state,'resolved');
  assert.equal(read(7,id).evidence,'Received');
  assert.equal(read(7,id).alerts.length,1);
  assert.equal(read(7,id).alerts[0].change.source,'Lab correction');
  assert.equal(read(7,id,'2026-10-22').alerts,undefined);
  assert.equal(read(7,id,'2026-10-20').state,'open');
  assert.equal(read(7,q2).state,'deferred');
  assert.equal(read(7,q3).replacement,q4);
  assert.equal(read(7,q4).replaces,q3);
  // A draft against the old slot can arrive after Replace. Even a retry
  // based on that rejected save cannot fork the successor or revive its parent.
  {
    const stale=follow(3040,[action(q3,three,'Resolve',{evidence:'Checked'})]);
    const pending=save(chain(71,8)[7],22,stale);
    const retry=(n,op,extra)=>follow(n,[{question:q3,after:pending.fingerprint,action:op,...extra}]);
    const reopenOld=retry(3041,'Reopen'),fork=retry(3042,'Replace',{wording:'A different question?'});
    const resolveNew=follow(3043,[action(q4,partial,'Resolve')]);
    for(const attempts of [[reopenOld],[fork],[fork,reopenOld],[reopenOld,fork]]){
      const next=save(chain(71,9)[8],23,...attempts,resolveNew);
      const projection=chronicleCollection([track([...work.slice(0,7),pending,next]),track(origin)]);
      const view=projection.read({selected:work[0].fingerprint});
      const list=chronicleRegister(view,true,null,{}).entries;
      const index=list.findIndex(item=>item.decision.source==='Night');
      const file=chronicleRegister(view,true,null,{index}).entries[0];
      const parent=file.questions.find(q=>q.id===q3),child=file.questions.find(q=>q.id===q4);
      assert.equal(parent.state,'replaced');
      assert.equal(parent.after,partial.source_ref);
      assert.equal(parent.latest.action,'Replace');
      assert.equal(parent.replacement,q4);
      assert.equal(parent.evidence,undefined);
      assert.equal(parent.conflicts.length,attempts.length);
      assert.equal(parent.history.filter(s=>s.conflict).length,1+attempts.length);
      assert.equal(child.replaces,q3);
      assert.equal(child.state,'resolved');
      assert.equal(file.question_counts.total,4);
      assert.equal(file.question_counts.active,1);
      const entries=chronicleAgent(view,'Progress',null,false,null,true).decision_register.entries;
      const current=entries.find(item=>item.decision.source==='Night');
      assert.equal(current.questions.find(q=>q.id===q3).state,'replaced');
      assert.equal(current.question_counts.active,1);
      const earlier=projection.read({at:at(22),selected:work[0].fingerprint});
      const before=chronicleRegister(earlier,true,null,{}).entries.find(item=>item.decision.source==='Night');
      assert.equal(before.questions.find(q=>q.id===q3).state,'replaced');
      assert.equal(before.questions.find(q=>q.id===q4).state,'open');
      assert.equal(before.question_counts.active,2);
    }
  }
  // Reword can leave a live conflict with no conflicting step on the
  // latest revision. The editor must still receive an iterable list.
  {
    const competing=save(chain(71,8)[7],22,follow(3044,[action(q4,partial,'Continue')]),
      follow(3045,[action(q4,partial,'Resolve')]));
    const rename=follow(3046,[{question:q4,after:competing.fingerprint,action:'Reword',wording:'Which shift?'}]);
    const view=chronicleCollection([track([...work.slice(0,7),competing,save(chain(71,9)[8],23,rename)]),track(origin)]).read({});
    const entry=chronicleRegister(view,true,null,{}).entries.find(f=>f.decision.source==='Night');
    const current=entry.questions.find(q=>q.id===q4);
    assert.equal(current.text,'Which shift?');
    assert.equal(current.state,'conflict');
    assert(Array.isArray(current.conflicts));
  }
  // An explicit check applies to the question, change and answer up
  // through that save. A second objection remains for the next reader.
  const receiptCheck=write(3031,'Follow-up','Inspection desk',[
    pin('Decision followed',work[0],d),pin('Answer change examined',origin[3],withdrawal)],
    {updates:[action(id,partial,'Reopen')]});
  save(work[7],24,receiptCheck);
  const afterCheck=read(8,id);
  assert.equal(afterCheck.state,'reopened');
  assert.equal(afterCheck.latest.answer_change.original.statement,withdrawal.source_ref);
  assert.equal(afterCheck.evidence,'Received');
  assert(!afterCheck.alerts&&!afterCheck.check_status);
  assert.equal(read(8,id,'2026-10-23').check_status,true);
  assert.equal(read(8,id,null,[]).latest.answer_change.status,'not_checked');
  const second=write(3032,'Objection','Other check',[{...proof,role:'Change target'}],{},2);
  save(origin[4],24,second);
  assert.equal(read(8,id).alerts.length,1);
  assert.equal(read(8,id).alerts[0].change.statement,second.source_ref);
  // An unrelated new report cannot silently dispose of the original alert.
  save(work[7],24,follow(3033,[action(id,partial,'Resolve',{evidence:'Checked'})]));
  assert.equal(read(8,id).alerts.length,2);
  save(origin[4],24);
  const cold=find(7,null,[]);
  assert.equal(cold.questions.find(q=>q.id===id).answer_evidence.status,'not_checked');
  for(const point of [origin[0],origin[1],origin[2],origin[3]])assert(!JSON.stringify(cold).includes(point.fingerprint));
  assert.equal(state(7).find(f=>f.decision.source==='Day').question_counts.active,1);
  // The same declaration in another work cannot answer these questions.
  save(reader[0],24,follow(3012,[action(q2,partial,'Resolve')]));
  assert.equal(read(7,q2,null,[reader,origin]).state,'deferred');
  // The second answer must not borrow the first report or erase its pin.
  const nextReport=note(3020,'Result','Inspection','Second test filed.');
  save(origin[4],24,nextReport);
  const accepted=follow(3021,[action(id,partial,'Resolve',{evidence:'Checked',cite:true})],
    pin('Answer evidence',origin[4],nextReport));
  save(work[7],22,accepted);
  const trail=()=>chronicleRegister(project(8),true,null,{index:0}).entries[0].questions.find(q=>q.id===id);
  assert.equal(trail().check_timing,true);
  assert.equal(trail().history[1].evidence_reference.original.statement,report.source_ref);
  assert.equal(trail().answer_evidence.original.statement,nextReport.source_ref);
  save(work[7],24,accepted);
  assert.equal(trail().answer_evidence.order,'tied_across_work');
  // Equal clocks can hide a delayed predecessor. The source was not
  // available then, even if its own time agrees with the answer.
  save(origin[3],25,withdrawal);
  assert.equal(trail().answer_evidence.order,'tied_across_work');
  assert(trail().answer_evidence.source_prefix_later&&trail().check_timing&&trail().check_status);
  assert.equal(read(8,id,'2026-10-24').answer_evidence.status,'not_checked');
  save(origin[3],23,withdrawal);
  save(work[7],24,follow(3022,[action(id,partial,'Resolve',{evidence:'Meets condition'})]));
  assert.equal(trail().answer_evidence,undefined);
  assert.equal(trail().history[1].evidence_reference.original.statement,report.source_ref);
  const revise=follow(3013,[action(q4,partial,'Reword',{wording:'Did the shift lead call?'})]);
  save(work[7],24,revise);
  assert.equal(read(8,q4).text,'Did the shift lead call?');
  assert.equal(read(8,q4).raised.wording,'Did the night lead confirm?');
  assert.equal(read(8,q4).id,q4);
  const reopen=follow(3014,[action(id,partial,'Reopen')]);
  save(work[8],24,reopen);
  assert.equal(read(9,id).state,'reopened');
  // Contradictory edits on the same revision must not be resolved by
  // lexicographic seal order. Neither is an implicit answer.
  const waiting=follow(3015,[action(id,reopen,'Await evidence',{evidence:'Requested'})]);
  const withdraw=follow(3016,[action(id,reopen,'Withdraw')]);
  save(work[9],24,waiting,withdraw);
  assert.equal(read(10,id).state,'conflict');
  assert.equal(read(10,id).latest,undefined);
  assert.equal(read(10,id).conflicts.length,2);
  assert.equal(read(10,id).conflicts.find(c=>c.action==='Await evidence').evidence,'Requested');
  work[9].sources.reverse();
  assert.equal(read(10,id).state,'conflict');
  save(work[10],24,follow(3017,[action(q4,partial,'Resolve')]));
  assert.equal(read(11,q4).state,'conflict');
  save(work[11],25,follow(3018,[action(other.source_ref+':0',other,'Resolve')]));
  assert.equal(find(12).issues[0].issue,'question_not_in_prior_decision');
  assert.equal(state(12).find(f=>f.decision.source==='Day').question_counts.active,1);
  for(const mutate of [data=>data.updates.push(data.updates[0]),data=>data.extra=true,data=>data.updates[0].action='Approve',
    data=>data.updates[0].question='guess',data=>data.updates[0].cite=false,data=>data.updates[2].wording='']){
    const invalid=structuredClone(partial),data=JSON.parse(invalid.bounded_summary);
    mutate(data);
    invalid.bounded_summary=JSON.stringify(data);
    assert.equal(chronicleDeclaration(invalid),null);
  }

  // Same wording, two review outcomes. Only the explicit, versioned
  // amendment adds a use to Night. Day examined the very same change.
  const successor=chain(73,1);
  const adopted=(mode,extra={})=>({after:d.source_ref,mode,role:'Condition',scope:'Night load test',...extra});
  const reviseTerms=(i,effect,more={})=>rev(i,{open:question,outcome:'Revise conditions',effect,...more});
  const together=reviseTerms(3101,adopted('Add'));
  const examined=write(3102,'Review','Night desk 3101',[pin('Decision under review',work[0],other),...triple.slice(1)],
    {outcome:'Revise conditions'});
  const m19=write(3103,'Withdrawal','M19b',[pin('Change target',origin[1],m17)],{},2);
  const m20=write(3104,'Objection','M20',[{...condition,role:'Change target',scope:'Night only'}],{},2);
  save(origin[2],19,m19);save(origin[3],20,m20);
  const shared=(n,at,selected=work[0])=>chronicleCollection([work.slice(0,n),origin,successor].map(track))
    .read({at,selected:selected.fingerprint});
  function cases(v,queue=true){
    const result=[];
    for(let i=0;i<10;i++){
      const data=chronicleImpact(v,null,true,queue,i);
      result.push(...data.cases);
      if(!data.more)return result;
    }
    assert.fail('unbounded search');
  }
  const targets=(n,name,day=null)=>cases(shared(n,day))
    .filter(c=>c.change.source===name&&c.open).map(c=>c.decision.source).sort();
  const terms=(n,at,others)=>find(n,at,others).terms;
  const basis=n=>terms(n).current_basis.map(b=>b.original.source).join(',');
  const inherited=(i,r,s)=>write(i,'Decision','D12',[pin('Prior decision',r,s)],{},2);
  save(work[1],18,together,examined);
  save(successor[0],18,inherited(3105,work[1],together));
  assert.equal(basis(2),'M14,M17');
  assert.equal(terms(2,'2026-10-17').current_basis.length,1);
  assert.equal(terms(2).current_basis[1].origin,'review');
  assert.equal(terms(2).current_basis[1].adopted_at,at(18));
  assert.equal(terms(2).current_basis[1].original.statement,m17.source_ref);
  assert.equal(terms(2,null,[]).current_basis[1].status,'not_checked');
  assert.equal(terms(2,null,[]).suggested_check_index,1);
  assert.equal(terms(2).suggested_check_index,undefined);
  assert(!JSON.stringify(terms(2,null,[])).includes(origin[1].fingerprint));
  assert.deepEqual(targets(2,'M19b','2026-10-18'),[]);
  assert.deepEqual(targets(2,'M19b'),['Night']);
  assert.deepEqual(targets(2,'M20'),['Day','Night']);
  for(const selected of [work[0],work[1],origin[2]]){
    const item=cases(shared(2,null,selected),false).find(c=>c.change.source==='M19b');
    assert.equal(item.decision.statement,d.source_ref);
    assert.equal(item.adoption.statement,together.source_ref);
    assert.equal(item.indirect[0].source,'D12');
    assert.equal(item.order,'recorded_after');
    assert.equal(item.open,true);
  }
  save(work[1],18,reviseTerms(3106,adopted('Partial',{remaining:'Witness on site'})));
  assert.equal(terms(2).current_basis[0].scope,'Witness on site');
  assert.equal(terms(2).current_basis[1].scope,'Night load test');
  assert.deepEqual(targets(2,'M20'),['Day','Night']);
  save(work[1],18,reviseTerms(3107,adopted('Replace')));
  assert.equal(basis(2),'M17');
  assert.equal(terms(2).inactive_basis[0].original.statement,m14.source_ref);
  assert.deepEqual(targets(2,'M20'),['Day']);
  assert.deepEqual(targets(2,'M19b'),['Night']);
  assert(cases(shared(2)).some(c=>c.decision.source==='Night'&&c.change.source==='M20'&&c.state==='historical_use'&&!c.in_use));
  // A second decision edit narrows only the active use it names. A
  // successor that relied on the intervening edition sees a new check.
  save(work[1],18,together);
  const again=[triple[0],pin('Basis under review',origin[1],m17),pin('Change examined',origin[2],m19)];
  const later=write(3108,'Review','On duty',again,{outcome:'Revise in part',
    effect:{after:together.source_ref,mode:'Replace',role:'Condition',scope:'Inspection only',wording:'Hold pending inspection.'}});
  save(work[2],21,later);
  assert.equal(terms(3).text,'Hold pending inspection.');
  assert.equal(terms(3,'2026-10-20').text,'Night');
  assert.equal(basis(3),'M14,M19b');
  assert.deepEqual(targets(3,'On duty'),['D12']);
  const downstream=cases(shared(3,null,successor[0]),false).find(c=>c.change.source==='On duty');
  assert.equal(downstream.can_record,false);
  assert.equal(downstream.change.kind,'Decision update');
  assert.equal(downstream.basis.statement,together.source_ref);
  assert.deepEqual(targets(3,'M19b'),[]);
  const revoked=write(3109,'Correction','Reinstatement',[pin('Change target',origin[2],m19)],{},2);
  save(origin[4],22,revoked);
  assert.deepEqual(targets(3,'Reinstatement'),['Night']);
  save(work[3],23,reviseTerms(3110,adopted('Add')));
  assert.equal(terms(4).status,'conflict');
  assert.equal(basis(4),'M14,M19b');
  const replace=reviseTerms(3111,adopted('Replace'));
  for(const records of [[together,replace],[replace,together]]){
    save(work[1],18,...records);
    assert.equal(cases(shared(2)).find(c=>c.change.source==='M17'&&c.decision.source==='Night').state,'conflicting_reviews');
    assert.equal(terms(2).status,'conflict');
    assert.equal(terms(2).conflicts.length,2);
    assert.equal(basis(2),'M14');
    const change=chronicleBrief(shared(2)).sections.find(s=>s.id==='changes').rows.find(r=>r.state==='conflicting_reviews');
    assert.equal(change.refs.filter(r=>r.role==='Review').length,1);
    assert(change.detail.some(t=>t.includes('Conflicting edits')));
  }
  save(work[2],19,reviseTerms(3112,{after:work[1].fingerprint,mode:'Confirm'}));
  assert.equal(terms(3).status,'declared');
  save(work[1],18,first);
  assert.equal(terms(2).status,'legacy_unconfirmed');
  assert.deepEqual(targets(2,'M19b'),[]);
  save(work[1],18,reviseTerms(3113,{after:d.source_ref,mode:'Withdraw'},{outcome:'Withdraw'}));
  assert.equal(terms(2).status,'withdrawn');
  assert.equal(basis(2),'');
  assert.deepEqual(targets(2,'M20'),['Day']);
  for(const mutate of [v=>v.outcome='Defer',v=>v.effect.role='Context only',v=>v.effect.mode='Auto',
    v=>v.effect.after='oops',v=>v.effect.mode='Partial',v=>v.effect.extra='Accept']){
    const n=structuredClone(together),data=JSON.parse(n.bounded_summary);
    mutate(data);n.bounded_summary=JSON.stringify(data);
    assert.equal(chronicleDeclaration(n),null);
  }
  // The prior outcome on a retired use cannot decide a new application
  // of that pin. Expanding an edit also finds the affected successor.
  save(work[1],18,together);
  const narrow=write(3120,'Review','Narrow',again,{outcome:'Revise conditions',
    effect:{after:together.source_ref,mode:'Narrow',remaining:'Day only'}});
  save(work[2],20,narrow);
  const selectCase=(n,name,selected=work[0])=>cases(shared(n,null,selected),false)
    .find(c=>c.decision.source==='Night'&&c.change.source===name);
  assert.equal(selectCase(3,'M19b').original_application,'Night load test');
  assert.equal(selectCase(3,'M19b').application,'Day only');
  assert.equal(selectCase(3,'M19b').state,'reviewed');
  const viaChange=cases(shared(3,null,work[2]),false);
  assert(viaChange.some(c=>c.decision.source==='D12'&&c.change.source==='Narrow'));
  const adjust=write(3131,'Review','Revised scope',again,{outcome:'Revise conditions',
    effect:{after:narrow.source_ref,mode:'Narrow',remaining:'Day only · staff entrance'}});
  save(work[3],21,adjust);
  const latestUse=terms(4).current_basis[1],caseUse=selectCase(4,'M19b');
  assert.equal(latestUse.original_scope,'Night load test');
  assert.equal(latestUse.previous_scope,'Day only');
  assert.equal(caseUse.original_application,latestUse.original_scope);
  assert.equal(caseUse.previous_application,latestUse.previous_scope);
  assert.equal(caseUse.application,'Day only · staff entrance');
  assert.equal(terms(4,'2026-10-20').current_basis[1].scope,'Day only');
  const retirement=write(3121,'Review','Retire',again,{outcome:'Revise conditions',
    effect:{after:narrow.source_ref,mode:'Retire'}});
  save(work[3],21,retirement);
  assert.equal(selectCase(4,'M19b').state,'historical_use');
  const reuse=reviseTerms(3122,adopted('Add',{after:retirement.source_ref,role:'Support',scope:'Other shift'}));
  save(work[4],22,reuse);
  assert.equal(selectCase(5,'M19b').state,'recheck_scope');
  assert.equal(selectCase(5,'M19b').open,true);
  assert.equal(selectCase(5,'M19b').reviews[0].earlier_application,true);
  const reused=chronicleBrief(shared(5)).sections.find(s=>s.id==='changes').rows;
  assert(reused.some(r=>r.state==='recheck_scope'&&r.detail.some(t=>t.startsWith('Earlier review'))));
  assert.equal(terms(5).inactive_basis[0].retired.statement,retirement.source_ref);
  assert.equal(terms(5).current_basis[1].role,'Support');
  function recordedUse(n,r){
    const profile=chronicleAgent(shared(n,null,r),'Lineage',null,false,null,true);
    return profile.recorded_reviews[0].basis[2];
  }
  const before=recordedUse(3,work[1]),ended=recordedUse(5,work[1]),newUse=recordedUse(5,work[4]);
  assert(before.dependency&&before.in_use);
  assert.equal(before.adopted_scope,'Night load test');
  assert.equal(before.current_scope,'Day only');
  assert(ended.dependency&&!ended.in_use);
  assert.equal(ended.adopted_scope,'Night load test');
  assert.equal(ended.adopted_role,'Condition');
  assert(newUse.in_use&&newUse.dependency);
  assert.equal(newUse.adopted_role,'Support');
  save(work[1],18,together,replace);
  const another=[triple[0],triple[1],pin('Change examined',origin[3],m20)];
  const stale=write(3123,'Review','Stale',another,{outcome:'Revise conditions',effect:adopted('Add')});
  save(work[2],21,stale);
  assert.equal(selectCase(3,'M17').state,'conflicting_reviews');
  assert.equal(terms(3).conflicts.length,3);
  save(work[3],22,reviseTerms(3124,{after:work[2].fingerprint,mode:'Confirm'}));
  assert.equal(terms(4).status,'declared');
  assert.equal(find(4).issues.length,0);
  save(work[1],18,reviseTerms(3125,{after:d.source_ref,mode:'Retire'}));
  assert.equal(terms(2).status,'conflict');
  assert.equal(basis(2),'M14');
  // A scope change cannot silently close a different case, even if a
  // second outcome shares its save. The review needs its own later step.
  const onlyScope=reviseTerms(3126,{after:d.source_ref,mode:'Narrow',remaining:'Day shift'});
  const sameSave=write(3127,'Review','Co-saved',another,{outcome:'Keep'});
  for(const batch of [[onlyScope],[sameSave,onlyScope],[onlyScope,sameSave]]){
    save(work[1],21,...batch);
    assert.equal(selectCase(2,'M20').state,'recheck_scope');
    assert.equal(selectCase(2,'M17').state,'reviewed');
  }
  const legacy=write(3130,'Review','Previous client',another,{outcome:'Withdraw'},2);
  for(const batch of [[onlyScope,legacy],[legacy,onlyScope]]){
    save(work[1],21,...batch);
    assert.equal(terms(2).status,'legacy_unconfirmed');
    assert.equal(terms(2).check_legacy_review.outcome,'Withdraw');
  }
  save(work[1],21,onlyScope);
  // The prior edition may contain another decision. A pin of the whole
  // edition detects an overlap, never an exact reliance on that sibling.
  const broad=write(3128,'Decision','D12',[{role:'Prior decision',pin:work[0].fingerprint}],{},2);
  save(successor[0],16,broad);
  for(const v of [shared(2,null,successor[0]),shared(2,null,work[1])]){
    for(const queue of [true,false]){
      const overlap=cases(v,queue).find(c=>c.decision.source==='D12');
      assert.equal(overlap.change.target,d.source_ref);
      assert.equal(overlap.state,'check_scope');
      assert.equal(overlap.open,false);
    }
  }
  // One explicit pin can be both an answer and a new condition. A
  // private preview, its dismissal and a denied read affect both equally.
  save(work[1],18,first);
  const filed=rev(3129,{updates:[action(id,first,'Resolve',{evidence:'Received',cite:true})],
    effect:adopted('Add')});
  save(work[2],19,filed);
  const page=project(3,null,[]),via=page.byId.get(work[2].fingerprint);
  const inspected=lookup=>chronicleRegister(page,true,lookup,{index:0}).entries[0];
  const marker={via,index:2,state:'unavailable'};
  const denied=inspected(marker);
  assert.equal(denied.questions[0].answer_evidence.status,'unavailable');
  assert.equal(denied.terms.current_basis[1].status,'unavailable');
  assert(!JSON.stringify(denied).includes(origin[1].fingerprint));
  const timeline=project(3);
  const ready=chronicleRegister(timeline,true,null,{index:0}).entries[0];
  const here=ready.terms.current_basis.find(b=>b.original?.source==='M17');
  assert(here.checks.some(c=>c.change.source==='M19b'&&c.open));
  assert(!denied.terms.current_basis[1].checks);
  const change=check(3).change.source==='M17'?check(3).change:
    chronicleImpact(timeline,null,true,true).cases.find(c=>c.change.source==='M17').change;
  const preview=inspected({...marker,preview:{original:{...change,sources:[{...change,source_ref:change.statement}]}}});
  assert.equal(preview.questions[0].answer_evidence.status,'in_preview');
  assert.equal(preview.terms.current_basis[1].status,'in_preview');
  const late={...marker,preview:{through:{available_at:at(25)},
    original:{...change,recorded_at:at(22),available_at:at(24),sources:[{...change,source_ref:change.statement}]}}};
  const live=chronicleRegister(page,true,late);
  assert.equal(live.timeline_through,at(19));
  assert.equal(live.through,at(25));
  assert.equal(live.entries[0].question_counts.check,1);
  assert(inspected(late).questions[0].check_timing);
  const pointed={...late,preview:{...late.preview,direct_responses:[
    {declaration:m19.source_ref,ref:origin[2],note:m17.source_ref,role:'Withdrawal',
      evidence_role:'Change target',recorded_at:at(25),available_at:at(25),source:'M19b'}]}};
  assert.equal(inspected(pointed).questions[0].alerts[0].change.source,'M19b');
  assert.equal(inspected(null).questions[0].answer_evidence.status,'not_checked');
  assert.equal(inspected(null).question_counts.check,0);
  const fixed=chronicleCollection([track(work.slice(0,3))]).read({revision:2});
  assert.equal(chronicleRegister(fixed,false,null).revision,2);

  // Compare against the decision's first save in its own work. A note can
  // mention the new requirement before anyone adds it to the definition.
  const desk=chain(73,6),reference=chain(74,1);
  const rule='Confirm access on Sundays';
  const base=note(3200,'Observation','Notice','The north entrance opens on weekdays.');
  save(reference[0],10,base);
  const choice=write(3201,'Decision','Use north',[pin('Observation',reference[0],base)],{},2);
  save(desk[0],11);
  save(desk[1],12,choice);
  save(desk[2],13,choice,note(3202,'Observation','Request',rule));
  save(desk[3],14);
  save(desk[4],14);
  save(desk[5],15);
  const original=desk[1].definition;
  desk[0].definition.goal='Before the decision';
  desk[3].definition.success_criteria=[rule];
  desk[4].definition={...original,goal:'Check both entrances',non_goals:['Parking']};
  const history=chronicleCollection([reference,desk].map(track));
  const detail=v=>chronicleRegister(v,false,null,{index:0}).entries[0];
  const until=day=>history.read({at:at(day),selected:reference[0].fingerprint,direct:true});
  assert.equal(detail(until(13)).work_definition_changes,undefined);
  const tied=chronicleCollection([track(desk)]).read({revision:4});
  const isolated=detail(tied);
  assert.equal(isolated.terms.current_basis[0].status,'not_checked');
  assert(!JSON.stringify(isolated).includes(reference[0].fingerprint));
  assert.deepEqual(JSON.parse(JSON.stringify(isolated.work_definition_changes)),{
    decision_revision:2,through_revision:4,fields:{success_criteria:{before:original.success_criteria,after:[rule]}}});
  const view=until(14),entry=detail(view);
  assert.equal(chronicleRegister(view,false,null).entries[0].work_definition_changes,undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(entry.work_definition_changes)),{
    decision_revision:2,through_revision:5,fields:{goal:{before:original.goal,after:'Check both entrances'},
      non_goals:{before:[],after:['Parking']}}});
  assert.equal(entry.terms.current_basis[0].original.statement,base.source_ref);
  assert.equal(entry.question_counts.total,0);
  assert.equal(entry.reviews.length,0);
  assert.equal(entry.applicability,'unverified');
  assert.equal(chronicleImpact(view,null,false,true).cases.length,0);
  // The end points match again. Intermediate saves remain on the timeline.
  assert.equal(detail(history.read({})).work_definition_changes,undefined);
}
