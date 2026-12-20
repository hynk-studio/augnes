// Run with test-web-planning-chronicle.mjs. The synthetic seals are unique
// identities, not integrity evidence. Worker round trips have separate tests.
import assert from 'node:assert/strict';

export function checkDecisionContinuity({chain,at,note,track,chronicleDeclaration,chronicleCollection,chronicleAgent,chronicleRegister,chronicleImpact}){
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
}
