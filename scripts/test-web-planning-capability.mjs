import assert from 'node:assert/strict';

// Synthetic saved trials. Never infer an outcome from another statement,
// from the presence of an output, or from the account on a later report.
export function checkTrials({chain,at,note,seal,track,declaration,chronicleDeclaration,chronicleCollection,chronicleAgent,previewFor,
  chronicleBrief,chronicleBriefText}){
  const original=chain(82,2,5),work=chain(83,6,6);
  const file=(name,key)=>({name,bytes:19,digest:seal(key),role:'source'});
  original[0].definition.goal='Daytime exit checks';
  original[0].files=[file('old-answer.txt',1),file('procedure.txt',2)];
  original[1].files=[file('procedure.txt',3)];
  original[1].recorded_at=at(11);
  original[1].definition.success_criteria=['Future revision only'];
  work[0].files=[file('east-input.csv',4),file('gaps.csv',5)];
  work[0].sources=[note(300,'Observation','Desk','No curb cut.'),note(301,'Recheck','Desk','Saw the gap.')];
  const procedure={role:'Method',pin:original[0].fingerprint,file:1};
  const input={role:'Input',pin:work[0].fingerprint,file:0};
  const output={role:'Output',pin:work[0].fingerprint,file:1};
  const check={role:'Check evidence',pin:work[0].fingerprint,note:work[0].sources[1].source_ref};
  const trial={text:'Try the east exit',basis:[procedure,input,output,check],occurrence:'b'.repeat(24),
    input:'Different input',conditions:'Daytime',environment:'At dusk',outcome:'Succeeded',limits:'One exit only',
    account:'Self-report',performer:'Successor',actor:'Desk',assistance:'No assistance',result:'Exit identified.',
    finding:'Disputes result',checker:'Desk',check:'Photo shows a gap.'};
  const encode=(value,id=0)=>({...note(304+id,'Reuse','Desk',JSON.stringify(value)),
    compatibility_source_ref:{external_id:'augnes.chronicle.v6|Trial|Desk'}});
  const parsed=value=>chronicleDeclaration(encode(value));
  const none={text:'North gate pending',basis:[{...procedure,role:'Answer only',file:0},input],
    occurrence:'a'.repeat(24),input:'Unknown',conditions:'Daytime',environment:'Night',outcome:'Not tested',limits:'No light'};
  const {finding,checker,check:priorCheck,...attempt}=trial;
  const failure={...attempt,basis:[procedure,input,{...output,role:'Failure record'}],
    outcome:'Failed',assistance:'Original provider helped',result:'Route blocked.',help:'Guide read the map.',
    finding:'Not checked'};
  const partial={...trial,outcome:'In progress',basis:[procedure,input,{...output,role:'Run record'}],
    finding:undefined,checker:undefined,check:undefined};
  assert.equal(parsed(none).outcome,'Not tested');
  assert.equal(parsed(partial).outcome,'In progress');
  assert.equal(parsed(failure).outcome,'Failed');
  assert.equal(parsed({...trial,basis:[procedure,input,check]}).basis[2].role,'Check evidence');
  const invalid=[{...trial,account:'Authenticated'},{...trial,assistance:undefined},{...failure,help:undefined},
    {...trial,checker:undefined},{...none,actor:'Desk'},{...none,basis:[procedure,input,output]},
    {...partial,finding:'Not checked'},{...trial,basis:[input,procedure]},{...trial,basis:[procedure,input,output,check,check]},
    {...trial,basis:[procedure,{...input,file:8}]},{...trial,basis:[procedure,{...input,note:check.note}]},
    {...trial,basis:[procedure,{...input,pin:'by-name'}]},{...trial,secret:'unused'},
    {...trial,conditions:null},{...trial,limits:' '},{...trial,basis:[null,input]}];
  for(const d of invalid)assert.equal(parsed(d),null);
  assert.equal(chronicleDeclaration({...encode(trial),trust_class:'imported_unverified'}),null);
  const report=encode(trial);
  work[1].sources=[report,encode(none,1)];
  work[2].sources=[report,encode(failure,2)];
  work[3].sources=[report];
  work[3].continuation={principal_ref:'Another login',authentication:'local_fixture_email',report:'Read the report.'};
  work[4].sources=[encode({...trial,basis:[{...procedure,file:7},input]},3)];
  work[5].sources=[encode({...trial,basis:[procedure,input,{...check,note:seal(999)}]},4)];
  work.forEach((r,i)=>r.recorded_at=at(6+i));
  const timeline=chronicleCollection([track(work),track(original)]);
  const agent=(view,lookup)=>chronicleAgent(view,'Capability',null,false,lookup,true);
  const read=(n,args={})=>agent(timeline.read({selected:work[n].fingerprint,...args}));
  const early=read(1,{at:at(7),lookBack:true});
  assert.equal(early.capability.trial_count,2);
  assert(!early.allowed_actions.includes('stage_trial_in_workspace'));
  assert.doesNotMatch(JSON.stringify(early),/Route blocked|Another login|Future revision only/);
  const latest=read(1),item=latest.trials.find(s=>s.statement===report.source_ref);
  assert.equal(latest.capability.trial_count,5);
  assert(latest.allowed_actions.includes('stage_trial_in_workspace'));
  assert(!latest.changes&&!latest.decisions&&!latest.outlook_links);
  assert.equal(item.outcome,'Succeeded');
  assert.equal(item.trial.finding,'Disputes result');
  assert.equal(item.trial.independent_reproduction,'unverified');
  assert.equal(item.trial.identity,'unverified');
  assert.equal(item.basis[0].file.digest,seal(2));
  assert.equal(item.basis[0].file_index,1);
  assert.equal(item.basis[1].file_index,0);
  assert.equal(item.basis[1].file.name,'east-input.csv');
  assert.equal(item.basis[2].file.name,'gaps.csv');
  assert.equal(item.basis[3].statement,check.note);
  assert.equal(item.basis[0].pin_scope,'file');
  assert.equal(latest.declared_pin_scope,'per_reference');
  assert.equal(latest.evidence[item.basis[0].evidence_index].conditions_changed,true);
  assert.equal(read(2).trials.find(s=>s.outcome==='Failed').trial.help,failure.help);
  assert.equal(read(3).trials[0].via.revision,2);
  assert(read(3).trials[0].retained);
  assert.deepEqual(read(3).trials[0].trial,item.trial);
  assert.equal(read(4).trials[0].basis[0].ref,undefined);
  assert.equal(read(5).trials[0].basis[2].ref,undefined);
  const cold=chronicleCollection([track(work)]).read({selected:work[1].fingerprint});
  const unavailable=agent(cold);
  assert(!JSON.stringify(unavailable).includes(original[0].fingerprint));
  assert.doesNotMatch(JSON.stringify(unavailable),/procedure.txt|Daytime exit checks/);
  const preview=previewFor(cold,track(original).model.events);
  const checked=agent(cold,preview);
  assert.equal(checked.source_preview.original.summary,'procedure.txt');
  assert.equal(checked.trials[0].basis[0].status,'in_preview');
  assert.equal(checked.trials[0].basis[0].file.digest,seal(2));
  assert(!checked.capability.can_record);
  assert.equal(agent(cold).trials[0].basis[0].status,'not_checked');
  assert(!chronicleAgent(cold,'Capability').capability.can_record);
  assert(!chronicleAgent(cold,'Capability',null,true,null,true).capability.can_record);
  // A subsequent decision and a second citation in the same selection
  // must both show the check, even if the trial is only in a preview.
  const decisions=chain(85,2,13);
  const support=[{role:'Support',pin:work[1].fingerprint,note:report.source_ref}];
  decisions.forEach((r,i)=>r.sources=[declaration(410+i,'Reviewer '+i,support)]);
  const selected=decisions[1].fingerprint;
  const alone=chronicleCollection([track(decisions)]).read({selected});
  const previewed=agent(alone,previewFor(alone,track(work).model.events));
  const together=agent(chronicleCollection([track(decisions),track(work)]).read({selected}));
  for(const data of [previewed,together]){
    const source=data.decision_register.entries[0].original_basis[0].original;
    assert.equal(source.outcome,'Succeeded');
    assert.equal(source.trial.finding,'Disputes result');
    assert(!JSON.stringify(source.trial).includes(procedure.pin));
  }
  assert.equal(previewed.source_preview.also_in_selection[0].source_statement.trial.finding,'Disputes result');

  // Handoff can cite the same trial as a decision basis, a challenged
  // source and answer evidence. A role like Support is not the check.
  const desk=chain(89,3,14),target=support[0];
  const decision=declaration(420,'Lead',[target,{role:'Condition',pin:target.pin},
    {...target,note:work[1].sources[1].source_ref}],{open:'Is the exit usable?'});
  desk[0].sources=[decision];
  desk[1].recorded_at=at(15);
  desk[1].sources=[{...note(421,'Reuse','Desk',''),
    compatibility_source_ref:{external_id:'augnes.chronicle.v3|Follow-up|Desk'},
    bounded_summary:JSON.stringify({text:'Inspect the report.',basis:[
      {role:'Decision followed',pin:desk[0].fingerprint,note:decision.source_ref},{...target,role:'Answer evidence'}],
      occurrence:'d'.repeat(24),updates:[{question:decision.source_ref+':0',after:decision.source_ref,
        action:'Partial answer',evidence:'Received',cite:true}]})}];
  desk[2].recorded_at=at(16);
  desk[2].sources=[{...note(422,'Correction','Reviewer',''),
    compatibility_source_ref:{external_id:'augnes.chronicle.v2|Correction|Reviewer'},
    bounded_summary:JSON.stringify({text:'Check the entrance.',basis:[{...target,role:'Change target'}]})}];
  const handoff=(chains,opts={})=>chronicleBrief(chronicleCollection(chains.map(track)).read(opts));
  const data=handoff([desk,work]),plain=chronicleBriefText(data);
  const rows=id=>data.sections.find(group=>group.id===id).rows;
  const cites=(row,role)=>data.sources[row.refs.find(ref=>ref.role===role).index-1].source_ref;
  const paired='Succeeded · Disputes result';
  const trialIndex=data.sources.find(s=>s.source_ref===report.source_ref).index;
  for(const [id,role] of [['basis','Basis'],['changes','Basis'],['questions','Evidence']]){
    const row=rows(id).find(r=>cites(r,role)===report.source_ref);
    assert(row.detail.some(t=>t.includes('['+trialIndex+']')&&t.includes(paired)&&t.includes('unverified')),id);
    for(const other of rows(id).filter(r=>r!==row))assert(!JSON.stringify(other).includes(paired));
  }
  // One full account per visible source. A different trial on the same
  // save has its own context. A whole-save reference has neither.
  for(const value of [trial.environment,trial.check,trial.limits,none.environment,none.limits]){
    assert.equal(plain.split(value).length,2,value);
    assert.equal(JSON.stringify(data).split(value).length,2,value);
  }
  assert(rows('changes').some(r=>r.detail.includes('Original conditions · '+trial.conditions)));
  const whole=rows('basis').find(r=>!cites(r,'Basis'));
  assert(!whole.detail.some(t=>t.includes('Reported trial')||t.includes(trial.check)));
  const untested=rows('basis').find(r=>r.text===none.text);
  assert(untested.detail.includes('Trial environment · Night'));
  assert(!untested.detail.some(t=>t.includes(trial.check)||t.includes(trial.limits)));
  const repeated=chain(92,8,15);
  repeated.forEach((r,i)=>r.sources=[declaration(430+i,'Desk '+i,support)]);
  const pages=chronicleCollection([track(repeated),track(work)]).read({});
  for(const page of [0,1]){
    const slice=chronicleBrief(pages,{basis:page});
    assert.equal(slice.sections.find(g=>g.id==='basis').page,page);
    assert.equal(chronicleBriefText(slice).split(trial.check).length,2);
  }
  // Only the original conditions differ. A failed run may still have
  // a favorable check limited to one part of the reported result.
  const resolution=conditions=>{
    const values={...failure,conditions,finding:'Supports result',checker:'Reviewer',check:'Only the east endpoint.'};
    const runs=[work[0],{...work[1],sources:[encode(values)]}];
    const update=desk[1].sources[0],wire=JSON.parse(update.bounded_summary);
    wire.updates[0].action='Resolve';
    const resolved={...desk[1],sources:[{...update,bounded_summary:JSON.stringify(wire)}]};
    const d=handoff([runs,[desk[0],resolved]]);
    const detail=d.sections.find(g=>g.id==='resolved').rows[0].detail;
    assert(detail.some(t=>t.includes('Failed · Supports result')));
    for(const value of [conditions,values.environment,values.check,values.limits]){
      assert(detail.some(t=>t.endsWith(' · '+value)),value);
    }
    return chronicleBriefText(d).split('\nSources\n')[0];
  };
  assert.notEqual(resolution('Deduplicate on'),resolution('Deduplicate off'));
  assert(plain.includes(paired)&&plain.includes(report.source_ref));
  assert(rows('basis').some(r=>r.text===none.text&&r.detail.some(t=>t.includes('Not tested'))));
  assert(!JSON.stringify(data).includes(procedure.pin));
  const agreeing=chain(90,1,9),confirmed=encode({...trial,finding:'Supports result',check:'Exit is open.'},5);
  agreeing[0].sources=[confirmed];
  const otherDesk=chain(91,1,10);
  otherDesk[0].sources=[declaration(423,'Lead',[{role:'Support',pin:agreeing[0].fingerprint,note:confirmed.source_ref}])];
  const agreed=chronicleBriefText(handoff([otherDesk,agreeing]));
  assert(agreed.includes('Succeeded · Supports result')&&!agreed.includes(paired));
  const earlyDesk=[{...desk[0],recorded_at:at(5)}];
  const beforeTrial=handoff([earlyDesk,work],{at:at(6),lookBack:true});
  assert(beforeTrial.sections.find(g=>g.id==='basis').rows.every(r=>r.text==='Source unchecked in this selection'));
  for(const limited of [handoff([desk]),beforeTrial]){
    assert(!JSON.stringify(limited).includes(paired)&&!chronicleBriefText(limited).includes(paired));
    assert(!JSON.stringify(limited).includes(trial.check)&&!chronicleBriefText(limited).includes(trial.limits));
    assert(!JSON.stringify(limited).includes(report.source_ref));
  }

  // A correction of the adjacent statement and uses of another file cannot
  // be read as checks or repeat uses of this output.
  const notes=chain(86,2,7);
  notes[0].files=work[0].files;
  notes[0].sources=work[0].sources;
  notes[1].sources=[note(415,'Correction','Inspector','Whole save.',notes[0].fingerprint),
    {...note(416,'Correction','Inspector','Sibling only.'),
      compatibility_source_ref:{external_id:'augnes.chronicle.v2|Correction|Inspector'},
      bounded_summary:JSON.stringify({text:'Sibling only.',basis:[{role:'Change target',
        pin:notes[0].fingerprint,note:notes[0].sources[0].source_ref}]})}];
  assert.equal(track(notes).model.events[1].links.length,2);
  const testWork=chain(87,2,8);
  const a={...input,pin:notes[0].fingerprint},b={...output,pin:notes[0].fingerprint};
  testWork[0].sources=[encode({...trial,basis:[procedure,a,b]},9)];
  testWork[1].sources=[encode({...trial,basis:[procedure,a]},10)];
  const selectedRun={selected:testWork[0].fingerprint};
  const inView=agent(chronicleCollection([track(testWork),track(notes)]).read(selectedRun));
  assert.equal(inView.evidence[2].direct_checks.length,0);
  const outside=chronicleCollection([track(testWork)]).read(selectedRun);
  const isolated=agent(outside,previewFor(outside,track(notes).model.events,2));
  assert.equal(isolated.source_preview.direct_responses.length,0);
  assert.equal(isolated.source_preview.also_in_selection.length,0);
  assert.equal(isolated.source_preview.original.summary,'gaps.csv');
  // New trial pins do not renumber legacy links from a mixed save.
  const mixed=chain(88,1,15);
  mixed[0].sources=[report,note(417,'Reuse','Desk','Use the plan.',procedure.pin)];
  const links=track(mixed).model.events[0].links;
  assert.equal(links[0].role,'Reuse');
  assert.equal(links[1].basisRole,'Method');
  assert.equal(links.length,5);
  const old=chain(84,1);
  old[0].sources=[note(400,'Reuse','Desk','I checked it.',original[0].fingerprint)];
  assert.equal(agent(chronicleCollection([track(old)]).read({})).capability.trial_count,0);
  console.log(JSON.stringify({chronicle_trials:'pass',synthetic:true,invalid:invalid.length,carry:true,exact_files:true,cutoff:true,
    handoff_citations:true}));
}
