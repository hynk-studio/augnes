// Synthetic histories only. The fixture stores the actual selected text,
// source refs and revision seals produced with #2008 at 5097a222. Project
// this subset of the old envelopes directly, without invoking any writer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export function checkOpinionHistory({chain,at,seal,track,chronicleCollection,chronicleImpact,entry,own,change,pin,key,evidence,project,exact,parse,read,chronicleAgent}){
  const frozen=JSON.parse(readFileSync(new URL('./fixtures/chronicle-v4.json',import.meta.url)));
  const cases={};
  for(const [name,indexes] of Object.entries(frozen.tests)){
    const history=indexes.map((n,i)=>{
      const {revision,fingerprint,source_ref,source,text}=frozen.records[n];
      assert.equal(revision,i+1);
      return {...frozen.scope,work_id:frozen.work,definition:frozen.definition,revision,fingerprint,
        predecessor:i?frozen.records[indexes[i-1]].fingerprint:null,recorded_at:at(revision),
        sources:[{trust_class:'user_declaration',compatibility_source_ref:{external_id:source},
          source_ref,bounded_summary:text,why_included:'Unclassified / needs review'}]};
    });
    const view=project([history],history[0]),s=read(view,{},true).selected;
    assert.deepEqual(s,chronicleAgent(view,'Outlook',undefined,false,null,true).outlook.selected);
    const {status,open,conflicting,reported_assessment,current_count,recheck,withdrawn,update_count}=s;
    cases[name]={status,open,conflicting,reported_assessment,current_count,recheck,withdrawn,update_count,
      checks:Array.from(s.responses.filter(i=>i.kind==='Result check'&&i.current),i=>i.outcome).sort()};
    assert(!s.can_revise&&!s.withdrawn&&!s.update_count);
    if(name.startsWith('assessment'))assert(conflicting&&open&&current_count===2&&!reported_assessment);
    if(name.startsWith('check'))assert.deepEqual(cases[name].checks,['Disputes report','Supports report']);
    if(name.startsWith('examine'))assert(recheck&&current_count===2&&open);
    if(name.startsWith('control'))assert(!conflicting&&!open&&reported_assessment==='Match'&&current_count===1);
    if(/^(revise|withdraw)/.test(name))assert(open&&s.responses.some(r=>r.position?.status==='unapplied'));
  }
  const pairs=Object.keys(cases).filter(k=>k.endsWith('_same'));
  assert.equal(pairs.length,9);
  for(const name of pairs)assert.deepEqual(cases[name],cases[name.replace('_same','_different')],name);

  // Siblings share an instant, attribution, project, model name and
  // occurrence. None of those fields establishes a relationship.
  const rows=chain(71,14),name='Same model',occurrence='a'.repeat(24);
  const here=i=>project([rows.slice(0,i)],rows[0]);
  const state=(i,k=0)=>exact(here(i),rows[0],k);
  const all=(i,k=0)=>{
    const responses=[];
    for(let offset=0; ;offset+=6){
      const page=read(here(i),{key:key(rows[0],k),offset},true).selected;
      responses.push(...page.responses);
      if(!page.more)return responses;
    }
  };
  const current=(i,kind='Assessment')=>all(i).filter(r=>r.kind===kind&&r.current).map(x=>x.text).sort();
  rows.forEach(r=>{r.author_ref=name;});
  rows[0].sources=[own('Forecast',name,{text:'Gate',occurrence}),own('Forecast',name,{text:'Lift',occurrence})];
  const f=pin(rows[0]),g=pin(rows[0],1);
  rows[1].sources=['Ride','Load'].map(text=>own('Result',name,{text,occurrence,basis:[f,g],voice:'Self-report'}));
  const log=pin(rows[1],0,'Report checked'),other=pin(rows[1],1,'Report checked');
  const compare=(text,basis,extra={})=>own('Assessment',name,{text,occurrence,basis,outcome:'Cannot assess',...extra});
  const check=(text,basis,extra={})=>own('Result check',name,{text,occurrence,basis,outcome:'Supports report',...extra});
  rows[2].sources=[compare('First',[f]),compare('Second',[f],{voice:'Successor'}),
    check('I wrote the log',[f,log],{voice:'Self-report'}),check('Other report',[f,other])];
  const first=pin(rows[2],0,'Revises'),second=pin(rows[2],1,'Revises');
  const checked=pin(rows[2],2,'Replaces');
  const early=state(3);
  assert.equal(early.current_count,2);
  assert.equal(early.current_check_count,2);
  assert.equal(early.positions[1].voice,'Successor');
  assert(early.positions.every(x=>x.actor==='unverified'));
  assert.equal(read(here(3)).verification,'independent_verification_unknown');
  assert.equal(state(3,1).current_check_count,0);
  rows[3].sources=[own('Assessment','New name',{text:'Renamed',outcome:'Match',
    basis:[f,first,evidence(rows[1])],change:change(rows[2],'I found the ride log')}),
    check('Wrong lift',[f,log,checked],{voice:'Self-report',outcome:'Disputes report',change:change(rows[2],'Log was misfiled')})];
  assert.deepEqual(current(4),['Renamed','Second']);
  assert.deepEqual(current(4,'Result check'),['Other report','Wrong lift']);
  const renamed=all(4).find(r=>r.source==='New name');
  assert.equal(renamed.position.previous.ref.fingerprint,rows[2].fingerprint);
  assert.equal(renamed.position.previous.statement,first.note);
  assert.equal(renamed.change_reason,'I found the ride log');
  assert.equal(renamed.position.original.text,'First');
  assert(all(4).find(r=>r.text==='First').position.next.statement===renamed.statement);
  assert.equal(early.current_count,2);
  // Same-kind mismatches, other work, sibling forecast/report, old base,
  // changed speaker role and stale predecessor stay inspectable and inert.
  const prev=pin(rows[3],0,'Revises'),root={...first,role:'Original statement'};
  const rejected=[
    compare('Stale opinion',[f,first],{change:change(rows[3],'Too late')}),
    compare('Wrong forecast',[g,prev,root],{change:change(rows[3],'Sibling')}),
    check('Wrong report',[f,other,pin(rows[3],1,'Revises'),{...checked,role:'Original statement'}],
      {voice:'Self-report',change:change(rows[3],'Sibling')}),
    compare('Stale draft',[f,prev,root],{change:change(rows[2],'Earlier draft')}),
    compare('Not my voice',[f,second],{change:change(rows[3],'No succession')}),
    compare('Wrong root',[f,prev,{...root,note:second.note}],{change:change(rows[3],'Other speaker')}),
    compare('Wrong kind',[f,checked],{change:change(rows[3],'A check')}),
    compare('Missing source',[f,prev,root,{role:'Evidence examined',pin:seal(88),note:seal(89)}],{change:change(rows[3],'Unknown')}),
  ];
  rows[4].sources=rejected;
  for(const r of [...all(5),...all(5,1)].filter(x=>x.ref.revision===5)){
    assert.equal(r.position.status,'unapplied',r.text);
    assert(!r.current&&!r.position.can_update);
    assert(r.position.problem);
  }
  assert.equal([...all(5),...all(5,1)].filter(x=>x.ref.revision===5).length,8);
  assert.deepEqual(current(5),current(4));
  assert.deepEqual(current(5,'Result check'),current(4,'Result check'));
  assert(!JSON.stringify(chronicleAgent(here(5),'Outlook')).includes(seal(88)));
  const contender=why=>compare(why,[f,prev,root],{change:change(rows[4],why)});
  const race=[contender('Left'),contender('Right')];
  for(const batch of [race,[...race].reverse()]){
    rows[5].sources=batch;
    assert.deepEqual(current(6),current(4));
    assert.equal(state(6).status,'Competing updates');
    assert.equal(all(6).filter(r=>r.position?.problem==='Competing updates').length,2);
  }
  rows[6].sources=[compare('Retry on rejected step',[f,pin(rows[5],0,'Revises'),root],{change:change(rows[5],'No')})];
  assert.deepEqual(current(7),current(4));
  rows[7].sources=[compare('Fresh replacement',[f,{...prev,role:'Replaces'},root],{change:change(rows[6],'Read both')})];
  assert.deepEqual(current(8),['Fresh replacement','Second']);
  const withdraw=own('Assessment','New name',{text:'Retire only mine',
    basis:[f,pin(rows[7],0,'Withdraws'),root],change:change(rows[7])});
  rows[8].sources=[withdraw,own('Result check','Reader',{text:'Retract the dispute',voice:'Self-report',
    basis:[f,log,pin(rows[3],1,'Withdraws'),{...checked,role:'Original statement'}],change:change(rows[7])})];
  assert.deepEqual(current(9),['Second']);
  assert.deepEqual(current(9,'Result check'),['Other report']);
  assert(!state(9).conflicting);
  rows[9].sources=[withdraw,rows[2].sources[1]]; // retained or reselected, never another use
  rows[10].sources=[compare('Cannot revive',[f,pin(rows[7],0,'Revises'),root],{change:change(rows[9],'Try again')})];
  assert.deepEqual(current(11),['Second']);
  assert.equal(all(11).filter(r=>r.text==='Retire only mine').length,1);
  rows[11].sources=[compare('My rebuttal',[f,{...second,role:'Rebuts'}],{outcome:'Insufficient observations'})];
  assert.deepEqual(current(12),['My rebuttal','Second']);
  assert(state(12).conflicting);
  const response=all(12).find(r=>r.text==='My rebuttal');
  assert.equal(response.action,'Rebuts');
  assert.equal(response.position.rebuts.statement,second.note);
  assert.equal(response.position.original,undefined);
  rows[12].sources=[compare('Reused edition',[f,{...second,pin:rows[9].fingerprint}],
    {voice:'Successor',change:change(rows[11],'Carried note')})];
  assert.deepEqual(current(13),current(12));
  const roundTrip=project([JSON.parse(JSON.stringify(rows))],rows[0]);
  assert.equal(JSON.stringify(exact(roundTrip,rows[0])),JSON.stringify(state(14)));
  const frozenView=project([rows],rows[0],{revision:3});
  assert.deepEqual(read(frozenView,{key:key(rows[0])},true).selected.positions,early.positions);
  assert.doesNotMatch(JSON.stringify(chronicleAgent(frozenView,'Outlook')),/New name|Read both|misfiled/);
  assert(!read(frozenView,{},true).allowed_actions.some(a=>a.startsWith('stage')));

  // A change examined in one branch belongs to that branch alone. The
  // second position may share every label with it, and still needs evidence.
  const group=chain(72,10);
  group[0].sources=[own('Forecast',name,{text:'North gate open'})];
  const forecast=pin(group[0]);
  group[1].sources=[entry('Objection',name,{text:'Lock missing',basis:[pin(group[0],0,'Change target')]},2)];
  const seen=evidence(group[1]);
  group[2].sources=[compare('Covers lock',[forecast,seen])];
  const assess=i=>exact(project([group.slice(0,i)],group[0]),group[0]);
  assert(!assess(3).recheck);
  group[3].sources=[own('Assessment','Changed name',{text:'Still my view',outcome:'Cannot assess',
    basis:[forecast,pin(group[2],0,'Revises')],change:change(group[2],'Clarified scope')})];
  assert(!assess(4).recheck);
  assert.equal(assess(4).responses[0].examination_count,1);
  const version=pin(group[3],0,'Rebuts');
  group[4].sources=[compare('Separate view',[forecast,version])];
  assert.equal(assess(5).unexamined_change.examined_by,1);
  assert.equal(assess(5).current_count,2);
  group[5].sources=[compare('Examined too',[forecast,pin(group[4],0,'Revises'),seen],{change:change(group[4],'Found lock')})];
  assert(!assess(6).recheck);
  group[6].sources=[compare('Start over',[forecast,{...version,role:'Replaces'},pin(group[2],0,'Original statement')],
    {change:change(group[5],'Different measurement')})];
  assert.equal(assess(7).unexamined_change.examined_by,1);
  assert.equal(assess(7).responses[0].examination_count,0);
  group[7].sources=[own('Assessment',name,{text:'Remove my acknowledgement',
    basis:[forecast,pin(group[5],0,'Withdraws'),pin(group[4],0,'Original statement')],change:change(group[6])})];
  assert.equal(assess(8).unexamined_change.examined_by,0);
  assert.equal(assess(8).current_count,1);
  group[8].sources=[compare('Still no lock',[forecast,pin(group[6],0,'Revises'),pin(group[2],0,'Original statement')],
    {change:change(group[7],'I looked again')})];
  assert(assess(9).recheck);
  group[9].sources=[compare('Read the lock objection',[forecast,pin(group[8],0,'Revises'),pin(group[2],0,'Original statement'),seen],
    {change:change(group[8],'Cite it explicitly')})];
  assert(!assess(10).recheck);

  // Neither a copied name nor a matching author_ref can authorize a
  // cross-work change. Shared views retain no local edit capability.
  const host=chain(73,6,8),visitor=chain(74,2,9);
  host[0].sources=[own('Forecast',name,{text:'Local'}),entry('Forecast',name,{text:'Earlier format'}),
    own('Forecast',name,{text:'From the witness',voice:'Attributed account'})];
  host[1].sources=[compare('Local view',[pin(host[0])])];
  for(const r of visitor)r.author_ref=host[0].author_ref;
  visitor[1].sources=[compare('Foreign edit',[pin(host[0]),pin(host[1],0,'Revises')],{change:change(visitor[0],'Same author')}),
    own('Retraction',name,{text:'Foreign withdrawal',basis:[pin(host[0],0,'Withdraws')],change:change(visitor[0])})];
  const local=project([host,visitor],host[0]);
  assert(!exact(local,host[0]).withdrawn);
  assert.equal(exact(local,host[0]).positions[0].text,'Local view');
  assert.equal(exact(local,host[0]).responses.filter(a=>a.position?.status==='unapplied').length,2);
  const hidden=chronicleAgent(project([visitor],visitor[1]),'Outlook');
  assert(!JSON.stringify(hidden).includes(host[0].fingerprint));
  assert.equal(hidden.outlook.counts.all,0);
  for(const role of ['shared_reader','shared_contributor']){
    const shared=chronicleCollection([track(visitor),{...track(host),role}]).read({selected:host[0].fingerprint});
    const file=exact(shared,host[0]);
    assert(file.position.can_rebut&&!file.can_revise);
    assert(!file.responses.some(row=>row.text==='Local view'&&row.position.can_update));
    const only=chronicleCollection([{...track(host),role}]).read({selected:host[0].fingerprint});
    assert(!read(only,{},true).allowed_actions.some(k=>k.startsWith('stage')));
  }
  assert(!exact(local,host[0],1).position.can_update);
  assert(!exact(local,host[0],2).position.can_update);
  host[2].sources=[1,2].map(i=>own('Retraction',name,{text:'Claim earlier voice',basis:[pin(host[0],i,'Withdraws')],change:change(host[1])}));
  const mine=i=>exact(project([host.slice(0,i)],host[0]),host[0]);
  for(const k of [1,2])assert(!exact(project([host],host[0]),host[0],k).withdrawn);
  const replacement=own('Forecast','Other name',{text:'Later',basis:[pin(host[0],0,'Replaces')],
    change:change(host[2],'The gate is locked')});
  const retirement=own('Retraction',name,{text:'Cancelled',basis:[pin(host[0],0,'Withdraws')],change:change(host[2])});
  for(const pair of [[replacement,retirement],[retirement,replacement]]){
    host[3].sources=pair;
    assert.equal(mine(4).status,'Competing updates');
    assert(mine(4).can_revise&&!mine(4).withdrawn&&!mine(4).update_count);
  }
  host[4].sources=[own('Forecast','New name',{text:'Agreed revision',basis:[pin(host[0],0,'Replaces')],
    change:change(host[3],'Agreed after conflict')})];
  assert.equal(mine(5).standing,'replaced');
  assert.equal(mine(5).status,'Replaced');
  assert.equal(mine(5).updated_by.change_reason,'Agreed after conflict');
  host[5].sources=[own('Retraction',name,{text:'Retire replacement',basis:[pin(host[4],0,'Withdraws'),
    pin(host[0],0,'Original statement')],change:change(host[4])})];
  assert(exact(project([host],host[4]),host[4]).withdrawn);
  assert(!mine(6).withdrawn&&mine(6).update_count===1);

  // An accepted edit is a change for a decision citing the exact earlier
  // assessment. A stale or duplicate proposal cannot reopen that decision
  // or the forecast. The earlier text and rejected attempt remain readable.
  const audit=chain(75,6);
  audit[0].sources=[own('Forecast',name,{text:'Court available'})];
  const court=pin(audit[0]);
  audit[1].sources=[compare('Still uncertain',[court])];
  audit[2].sources=[entry('Decision',name,{text:'Wait before printing',basis:[pin(audit[1],0,'Condition')]},2)];
  const priorView=pin(audit[1],0,'Revises');
  audit[3].sources=[compare('Check the lock',[court,priorView],{change:change(audit[2],'New evidence')})];
  const accepted=exact(project([audit.slice(0,4)],audit[0]),audit[0]);
  audit[4].sources=[compare('Stale change',[court,priorView],{outcome:'Conditions changed',change:change(audit[3],'Earlier view')})];
  audit[5].sources=[compare('Stale base',[court,pin(audit[3],0,'Replaces'),pin(audit[1],0,'Original statement')],
    {change:change(audit[3],'Pending draft')})];
  const reviewed=project([audit],audit[5]),latest=exact(reviewed,audit[0]);
  assert.equal(latest.current_count,1);
  assert.equal(latest.unapplied_count,2);
  for(const key of ['open','reported_assessment','status','recheck','conflicting'])assert.equal(latest[key],accepted[key]);
  assert.equal(latest.responses[0].position.status,'unapplied');
  assert.equal(chronicleAgent(reviewed,'Outlook').outlook_links[0].position.status,'unapplied');
  const queue=chronicleImpact(reviewed,null,true,true);
  assert.equal(queue.cases.length,1);
  assert.equal(queue.cases[0].change.statement,audit[3].sources[0].source_ref);
  assert.equal(queue.cases[0].change.position.status,'current');
  assert.equal(queue.cases[0].basis.position.status,'revised');
  const old=chain(76,3);
  old[1].sources=[own('Forecast',name,{text:'Recorded too late'})];
  const later=pin(old[1]);
  old[0].sources=[own('Result',name,{text:'Earlier',basis:[later]})];
  old[2].sources=[check('Wrong report time',[later,pin(old[0],0,'Report checked')]),
    compare('Not a report on this forecast',[later,evidence(old[0])],{outcome:'Match'})];
  const outOfOrder=exact(project([old],old[1]),old[1]);
  assert.equal(outOfOrder.report_count,0);
  assert.equal(outOfOrder.current_count,0);
  assert.equal(outOfOrder.current_check_count,0);
  assert.equal(outOfOrder.unapplied_count,2);

  // A withdrawn check is historical. It cannot keep a current assessment
  // open as if it were still a later finding.
  const logbook=chain(77,5);
  logbook[0].sources=[own('Forecast',name,{text:'Clear sky'})];
  const sky=pin(logbook[0]);
  logbook[1].sources=[own('Observation',name,{text:'Blue',basis:[sky]})];
  logbook[2].sources=[compare('As expected',[sky,evidence(logbook[1])],{outcome:'Match'})];
  const weather=[sky,pin(logbook[1],0,'Report checked')];
  logbook[3].sources=[check('Disputed',weather,{outcome:'Disputes report'})];
  const observed=n=>exact(project([logbook.slice(0,n)],logbook[0]),logbook[0]);
  assert(observed(4).open&&observed(4).conflicting);
  logbook[4].sources=[own('Result check',name,{text:'Wrong site',
    basis:[...weather,pin(logbook[3],0,'Withdraws')],change:change(logbook[3])})];
  assert.equal(observed(5).status,observed(3).status);
  assert(!observed(5).open&&!observed(5).conflicting&&!observed(5).current_check_count);

  // Only the current assessments that actually cited this check need
  // to examine its withdrawal. Reading the report alone is insufficient.
  const ride=chain(78,8);
  ride[0].sources=[own('Forecast',name,{text:'Lift open'})];
  const gate=pin(ride[0]);
  ride[1].sources=[own('Result',name,{text:'One ride',basis:[gate]})];
  const lift=[gate,pin(ride[1],0,'Report checked')];
  ride[2].sources=[check('Witnessed',lift),check('Other check',lift)];
  const match=(text,basis,extra={})=>compare(text,[gate,...basis,evidence(ride[1])],{outcome:'Match',...extra});
  ride[3].sources=[match('Uses the witness',[evidence(ride[2])]),
    match('Uses only the other check',[pin(ride[2],1,'Evidence examined')])];
  const statusAt=n=>exact(project([ride.slice(0,n)],ride[0]),ride[0]);
  const retire=(i,base)=>own('Result check',name,{text:'Wrong site',basis:[...lift,pin(ride[2],i,'Withdraws')],
    change:change(base)});
  assert(!statusAt(4).open);
  ride[4].sources=[retire(0,ride[3])];
  const alert=statusAt(5);
  assert(alert.recheck&&alert.open&&!alert.conflicting);
  assert.equal(alert.current_check_count,1);
  assert.equal(alert.unexamined_change.statement,ride[4].sources[0].source_ref);
  assert.equal(alert.unexamined_change.target.statement,ride[2].sources[0].source_ref);
  assert.equal(alert.unexamined_change.citing_count,1);
  ride[5].sources=[match('Other position saw the withdrawal',[pin(ride[3],1,'Revises'),evidence(ride[4])],
    {change:change(ride[4],'Checked the notice')})];
  assert.equal(statusAt(6).unexamined_change.examined_by,0);
  ride[6].sources=[match('Only reread the report',[pin(ride[3],0,'Revises')],{change:change(ride[5],'Read log')})];
  assert(statusAt(7).recheck);
  ride[7].sources=[match('Read the withdrawal',[pin(ride[6],0,'Revises'),pin(ride[3],0,'Original statement'),evidence(ride[4])],
    {change:change(ride[6],'Verified another source')})];
  assert(!statusAt(8).open&&!statusAt(8).recheck);
  assert(statusAt(5).recheck);

  // A changed assessment cannot certify its own examination. Only the
  // separate assessment that relied on its older text needs to follow it.
  const peer=chain(79,5);
  peer[0].sources=[own('Forecast',name,{text:'Station staffed'})];
  const staff=pin(peer[0]);
  peer[1].sources=[compare('First account',[staff])];
  peer[2].sources=[compare('Relied on first account',[staff,evidence(peer[1])])];
  peer[3].sources=[compare('Corrected account',[staff,pin(peer[1],0,'Revises')],{change:change(peer[2],'Shift changed')})];
  const peerState=n=>exact(project([peer.slice(0,n)],peer[0]),peer[0]);
  assert.equal(peerState(4).unexamined_change.citing_count,1);
  peer[4].sources=[compare('Checked the change',[staff,pin(peer[2],0,'Revises'),evidence(peer[3])],
    {change:change(peer[3],'Checked the shift')})];
  assert(!peerState(5).recheck);

  // Opening just the editor can hide the evidence required to evaluate
  // a later amendment. Do not offer a second edit of the apparent predecessor.
  const home=chain(80,3),remote=chain(81,1);
  home.forEach((r,i)=>{r.recorded_at=at(10+i*2);});
  remote[0].recorded_at=at(13);
  home[0].sources=[own('Forecast',name,{text:'Both doors open'})];
  const doors=pin(home[0]);
  home[1].sources=[compare('Waiting',[doors]),compare('Separate opinion',[doors])];
  remote[0].sources=[own('Result',name,{text:'External report',basis:[doors]})];
  home[2].sources=[compare('Read report',[doors,pin(home[1],0,'Revises'),evidence(remote[0])],
    {outcome:'Match',change:change(home[1],'Now observed')})];
  const single=exact(project([home],home[0]),home[0]);
  const standing=(detail,text)=>detail.responses.find(item=>item.text===text).position;
  assert.equal(standing(single,'Waiting').status,'current');
  assert.equal(standing(single,'Waiting').can_update,false);
  assert.equal(standing(single,'Separate opinion').can_update,true);
  assert.equal(standing(single,'Read report').status,'unapplied');
  assert(single.open&&single.warnings.length);
  assert(!JSON.stringify(single).includes(remote[0].fingerprint));
  const both=exact(project([home,remote],home[0]),home[0]);
  assert.equal(standing(both,'Waiting').status,'revised');
  assert.equal(standing(both,'Read report').can_update,true);
  assert.equal(standing(exact(project([home.slice(0,2)],home[0]),home[0]),'Waiting').can_update,true);

  // Unknown fields, asserted authority, missing consent and malformed
  // relationships acquire no semantics. The exact text is still a note.
  const good=JSON.parse(replacement.bounded_summary);
  assert(parse(replacement));
  for(const bad of [{...good,actor:'verified_ingress_email'},{...good,voice:'Verified'},
    {...good,voice:'Attributed account'},{...good,change:undefined},{...good,change:{...good.change,confirm:false}},
    {...good,change:{...good.change,expected:'not a fingerprint'}},{...good,change:{...good.change,why:' '}},
    {...good,change:{...good.change,why:'x'.repeat(401)}},{...good,basis:[{role:'Replaces',pin:forecast.pin}]},
    {...good,basis:[{...good.basis[0],role:'Rebuts'}]},{...good,basis:[...good.basis,pin(group[0],0,'Withdraws')]}])
    assert.equal(parse({...replacement,bounded_summary:JSON.stringify(bad)}),null);
  console.log(JSON.stringify({chronicle_opinions:'pass',frozen_v4_pairs:pairs.length-1,control:1,
    synthetic:true,competing_save_orders:2,invalid_targets:rejected.length,explicit_examinations:true}));
}
