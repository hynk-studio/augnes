// Run through browser-web-planning-projects.mjs --decisions. The existing
// browser owner supplies fresh contexts, loopback ingress and cleanup.
import assert from 'node:assert/strict';
import { forestFestival } from './web-planning-chronicle-fixture.mjs';
import { projectSession, projectOk as ok } from './web-planning-project-checks.mjs';

export async function checkDecisions({local,page,navigate,wait,settled,set}){
  const fixture=await forestFestival(local);
  const {projects,records,save,clock}=fixture;
  const {access,guest}=projects,shared=guest.head;
  const reader=await projectSession(local,'A',access.project);
  const history=async()=> (await ok(reader,'/api/work/'+access.head.work_id+'/history')).revisions;
  await save('access','Night shift','Citation','Review service before publication.',records.R09,'Check the route.',{extra:[{
    label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,text:'Consult the shift report.',
    source:'augnes.chronicle.v1|Citation|-|'+shared.fingerprint+'|Office'}]});
  await clock(14);
  await save('route','M14','Correction','Require a witnessed full ride. A light alone is insufficient.',records.R09,
    'Request a witness.',{criteria:['A full ride is required']});
  await save('route','V14','Decision','Collect spare vests.',null,'Count vests.');

  const decision=(name,text,basis)=>({label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
    text:JSON.stringify({text,basis}),source:'augnes.chronicle.v2|Decision|'+name});
  const mixed=await save('bus','Log','Observation','A map update is due.',null,'Check the report.',{
    extra:[decision('Transfer','Wait for confirmation.',[
      {role:'Observation',pin:records.R09.fingerprint},{role:'Support',pin:shared.fingerprint}])]});
  let c;
  const waitFor=(condition,label)=>wait(()=>c.eval('!!('+condition+')'),label);
  const at=(selector,text='')=>'[...document.querySelectorAll('+JSON.stringify(selector)+')].find(e=>e.textContent.includes('+JSON.stringify(text)+'))';
  async function click(selector,text='',part=''){
    const node=at(selector,text)+(part?'?.querySelector('+JSON.stringify(part)+')':'');
    await waitFor(node,selector+' '+text);
    await c.eval(node+'.click()');
  }
  const enter=(selector,value,index=0)=>c.eval('(()=>{const e=document.querySelectorAll('+JSON.stringify(selector)+')['+index+'];'+
    'e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  const restored=async revision=>{
    await waitFor("document.getElementById('saved-label')?.textContent.startsWith('Saved revision "+revision+" ')",'saved '+revision);
    await settled(c);
  };
  const fresh=async revision=>{
    c=await page(local.env.LOCAL_SESSION);
    await navigate(c,local.origin+'/?project='+access.head.project_id);
    await restored(revision);
  };
  const open=async()=>{
    await click('#open-chronicle');
    await click('.ch-views button','Lineage');
    await waitFor(at('.ch-check'),'references');
  };
  const snapshot=async()=>{
    await click('#chronicle-actions button','Agent view');
    await waitFor(at('.ch-agent pre'),'Agent view');
    const result=await c.eval("JSON.parse(document.querySelector('.ch-agent pre').textContent)");
    await click('#chronicle-actions button','Agent view');
    await waitFor('!'+at('.ch-agent pre'),'reader');
    return result;
  };
  const preview=async text=>{
    await click('.ch-check',text,'.ch-find');
    await waitFor(at('.ch-preview'),'source preview');
    return (await snapshot()).source_preview;
  };
  const choose=async label=>{
    await click('.ch-pick','Choose · '+label);
    await waitFor(at('.ch-pick[aria-pressed=true]',label),'choice '+label);
  };
  const reason='Continue to hold north directions. A ride is unconfirmed.';
  const draft=async(name,roles,message)=>{
    await click('.ch-write');
    await waitFor(at('.ch-decision-editor form'),'decision form');
    const form='.ch-decision-editor ';
    assert.equal(await c.eval('document.querySelectorAll(".ch-basis-edit").length'),roles.length);
    for(const [index,role] of roles.entries()){
      await enter(form+'select',role,index);
      await enter(form+'.ch-basis-edit input',role==='Condition'?'Service restoration':'Outage date',index);
    }
    await enter(form+'form > label input',name);
    await enter(form+'textarea',message);
    await enter(form+'form > label input','What did the inspector see?',1);
    await click(form+'button','Check fit');
    await waitFor(at(form+'[role=status]','Fits this selection'),'capacity for '+name);
    await click(form+'button','Add decision to draft');
    await waitFor("!$('work-chronicle').open&&dirty",'stage '+name);
    assert.equal(await c.eval('saved.work_id'),access.head.work_id);
    assert.equal(await c.eval("$('goal').value"),goal);
  };
  const goal='Check lift service before updating the map';
  await fresh(7);
  await set(c,'goal',goal);
  await open();
  assert.equal((await snapshot()).decisions,undefined);
  const original=await preview('Night shift');
  assert.equal(original.original.ref.fingerprint,records.R09.fingerprint);
  assert.equal(original.direct_responses[0].ref.fingerprint,records.M14.fingerprint);
  assert.equal(original.through.ref.fingerprint,records.V14.fingerprint);
  await choose('M14');
  await click('.ch-write');
  await waitFor(at('.ch-basis-edit'),'selection trial');
  await enter('.ch-basis-edit select','Support');
  await enter('.ch-basis-edit input','Discard this scope');
  await enter('.ch-decision-editor textarea','Discard these reasons');
  await click('.ch-decision-editor button','Back to selection');
  await click('.ch-reset-picks');
  await choose('M14');await click('.ch-write');
  await waitFor(at('.ch-basis-edit'),'choose again');
  assert(await c.eval('[...document.querySelectorAll(".ch-basis-edit select,.ch-basis-edit input,.ch-decision-editor textarea")].every(e=>!e.value)'));
  await click('.ch-decision-editor button','Back to selection');
  await click('.ch-show-picks');await click('.ch-picked button','Remove');
  await waitFor("document.querySelector('.ch-basket').hidden",'remove last choice');
  await choose('R09');await choose('M14');
  await draft('D10',['Observation','Condition'],reason);

  // Reading the same correction does not adopt it. A shared reading can
  // be marked as context without making it a prerequisite.
  await open();await preview('Night shift');await choose('R09');await click('.ch-close-proof');
  assert.equal((await preview('Office')).role,'shared_reader');
  await choose('Whole revision');
  await draft('D11',['Observation','Context only'],'Keep the original outage date.');
  assert.equal(await c.eval("saved.revision"),7);
  await click('#save');await restored(8);
  const result=(await history()).at(-1);
  const binding=name=>JSON.parse(result.sources.find(s=>s.compatibility_source_ref.external_id==='augnes.chronicle.v2|Decision|'+name).bounded_summary);
  assert.deepEqual(binding('D10').basis.map(b=>b.pin),[records.R09.fingerprint,records.M14.fingerprint]);
  assert.deepEqual(binding('D11').basis.map(b=>b.pin),[records.R09.fingerprint,shared.fingerprint]);
  assert(!JSON.stringify(result).includes('witnessed full ride'));
  assert(!JSON.stringify(result).includes(shared.project_id));
  assert(!JSON.stringify(result).includes(fixture.grant_id));

  await fresh(8);await open();
  const cold=await snapshot();
  assert.equal(cold.scope.length,1);
  assert.equal(cold.decisions.length,2);
  const direct=cold.decisions.find(d=>d.attribution==='D10');
  assert.deepEqual(direct.basis.map(e=>e.role),['Observation','Condition']);
  assert.equal(direct.basis[1].status,'not_checked');
  assert.equal(cold.decisions.find(d=>d.attribution==='D11').basis[1].dependency,false);
  assert.equal(cold.evidence.find(e=>e.attribution==='Night shift').via.revision,7);
  assert.equal((await preview('Condition')).original.ref.fingerprint,records.M14.fingerprint);
  await click('.ch-include');
  await waitFor("document.querySelectorAll('.ch-row-name').length===2",'add and stay');
  const checked=await snapshot();
  const pinned=checked.decisions.find(d=>d.statement===direct.statement);
  assert.deepEqual(pinned.basis.map(item=>item.ref.revision),[4,6]);
  assert.equal(checked.selected.fingerprint,result.fingerprint);
  assert.equal(checked.workspace_destination.work_id,access.head.work_id);
  assert.equal(checked.evidence[pinned.basis[0].evidence_index].reference.source_statement.source,'R09');
  assert.equal(checked.evidence[pinned.basis[1].evidence_index].reference.source_statement.source,'M14');
  for(const lens of ['Progress','Outlook','Capability','Lineage']){
    await click('.ch-views button',lens);
    const agent=await snapshot();
    assert.equal(agent.perspective,lens);
    assert.deepEqual(agent.decisions,checked.decisions);
  }
  await click('.ch-claim','D10','.ch-check > .ch-go');
  await waitFor(at('.ch-back'),'original');
  assert.equal((await snapshot()).selected.fingerprint,records.R09.fingerprint);
  await click('.ch-back');
  assert.equal((await snapshot()).selected.fingerprint,result.fingerprint);

  // Keep the decision detail open through the grant change below. Both
  // the expandable source and the local Agent view borrow this preview.
  await preview('Context only');
  await click('.ch-register-open');
  await click('.ch-decision-row','D11');
  await waitFor(at('.ch-register pre',shared.fingerprint),'authorized register preview');
  const onFile=c;
  await fresh(8);await open();

  // A revocation after staging stops a new save. The existing decision
  // remains a local authored record. No grant is required to retain it.
  await preview('Context only');await choose('Whole revision');
  await draft('D-new',['Support'],'Hold for an independent shift report.');
  const newerDraft=c;
  await fresh(8);await open();await preview('Office');
  await click('.ch-copy');
  await waitFor(at('.ch-compose textarea'),'traditional composer');
  await enter('.ch-compose select','Correction');
  await enter('.ch-compose input[maxlength="125"]','Desk update');
  await enter('.ch-compose textarea','Verify the desk assignment.');
  await click('.ch-compose button','Add note to draft');
  await waitFor("!$('work-chronicle').open&&dirty",'pinned v1 correction');
  await fixture.revoke();
  await click('#save');
  await waitFor("$('status')?.textContent.includes('Nothing was saved')",'shared v1 source changed');
  assert.equal(await c.eval('dirty&&saved.revision'),8);
  await settled(c);
  c=onFile;
  await c.eval('window.dispatchEvent(new Event("focus"))');
  await waitFor('!'+at('.ch-preview'),'retire preview behind register');
  for(const marker of [shared.fingerprint,shared.work_id,shared.project_id,shared.definition.goal])
    assert.equal(await c.eval('document.querySelector("#work-chronicle").textContent.includes('+JSON.stringify(marker)+')'),false);
  await settled(c);
  c=newerDraft;
  await click('#save');
  await waitFor("$('status')?.textContent.includes('Nothing was saved')",'permission changed after staging');
  assert.equal(await c.eval('dirty&&saved.revision'),8);
  assert.equal((await history()).length,8);
  await click('#notes .note','D-new','.note-heading button');
  await set(c,'goal',goal+' again');
  await click('#save');await restored(9);
  await fresh(9);await open();
  await click('.ch-check','Context only','.ch-find');
  await waitFor(at('.ch-check','Cannot confirm'),'shared source no longer verifiable');
  const revoked=await snapshot();
  assert.equal(revoked.decisions.find(d=>d.attribution==='D11').basis[1].status,'unavailable');
  assert(revoked.decisions.every(d=>d.via.revision===8&&d.retained));
  assert(!JSON.stringify(revoked).includes(shared.fingerprint));
  assert(!JSON.stringify(revoked).includes(shared.project_id));
  assert(!JSON.stringify(revoked).includes('Shared shift report'));
  assert.equal((await preview('Condition')).original.ref.fingerprint,records.M14.fingerprint);
  console.log(JSON.stringify({chronicle_decisions:'pass',decisions_per_save:2,revision:result.revision,retained:9,
    legacy_citation:7,shared_read_only:true,revoked_before_save:true,storage:'local D1'}));
  // Two dependencies, one no longer available. Reading the first is
  // still possible. Neither its status nor the second names a withdrawal.
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,local.origin+'/?project='+mixed.project_id);
  await restored(mixed.revision);await open();
  await click('.ch-claim .ch-check','Support','.ch-find');
  await waitFor(at('.ch-check','Cannot confirm'),'unavailable dependency');
  const partial=await snapshot();
  assert.equal(partial.decisions[0].basis[1].status,'unavailable');
  assert.equal(partial.decisions[0].basis[1].dependency,true);
  assert(!JSON.stringify(partial).includes(shared.fingerprint));
  assert(!JSON.stringify(partial).includes(shared.project_id));
  assert(!JSON.stringify(partial).includes('Shared shift report'));
  assert.equal((await preview('Observation')).original.ref.fingerprint,records.R09.fingerprint);
  // Create the change through the same picker the next reviewer will use.
  // Each fresh read starts with just the deciding work, in its own context.
  const form='.ch-decision-editor ';
  const submit=async(mode,n)=>{
    await click(form+'button','Check fit');
    await waitFor(at(form+'[role=status]','Fits this selection'),'capacity for '+mode);
    await click(form+'button','Add '+mode+' to draft');
    await waitFor("!$('work-chronicle').open&&dirty",'stage '+mode);
    await click('#save');await restored(n);
    return c.eval('saved.fingerprint');
  };
  async function amend(n,kind,name,reason){
    c=await page(local.env.LOCAL_SESSION);
    await navigate(c,local.origin+'/?project='+projects.route.head.project_id);
    await restored(n);
    await click('#open-chronicle');
    await click('#chronicle-actions button','Quick nav');
    await waitFor(at('.ch-picker input[type=search]'),'search timeline');
    await enter('.ch-picker input[type=search]','M14');
    await click('.ch-results .ch-go','witnessed full ride');
    assert.equal((await snapshot()).selected.fingerprint,records.M14.fingerprint);
    await choose('M14');
    assert((await snapshot()).allowed_actions.includes('record_a_change'));
    await click('.ch-amend');
    await waitFor(at(form+'form'),'amendment');
    await enter(form+'select',kind);
    await enter(form+'.ch-basis-edit input','Verification for night service');
    await enter(form+'form > label input',name);
    await enter(form+'textarea',reason);
    return submit('change',n+1);
  }
  const checks=async (n,id)=>{
    await fresh(n);await open();
    const cold=await snapshot();
    assert.equal(cold.scope.length,1);
    assert(!cold.allowed_actions.includes('record_a_change'));
    assert(!JSON.stringify(cold).includes(id));
    const check=await preview('Condition');
    assert.equal(check.original.ref.fingerprint,records.M14.fingerprint);
    const state=await snapshot();
    assert.equal(state.scope.length,1);
    assert.equal(state.impact.through,state.position.at);
    const item=state.impact.cases.find(item=>item.change.ref.fingerprint===id);
    assert.equal(item.role,'Condition');
    assert.equal(item.decision.statement,direct.statement);
    assert.equal(item.match,'statement');
    assert.equal(item.basis.ref.fingerprint,records.M14.fingerprint);
    assert.equal(item.can_record,true);
    assert(!state.impact.cases.some(item=>item.decision.source==='D11'));
    assert.equal(item.open,true);
    assert.equal(item.state,'needs_review');
    return state.impact.cases;
  };
  await clock(17);
  const m17=await amend(7,'Condition change','M17','A full ride must also include a load test.');
  await clock(18);
  const openCases=await checks(9,m17);
  assert.equal(openCases.length,1);
  assert.equal(openCases[0].change.kind,'Condition change');
  await click('.ch-case','M17','summary');
  await click('.ch-record-review','Record review');
  await waitFor(at(form+'form'),'review');
  assert.equal(await c.eval('document.querySelectorAll(".ch-basis-edit").length'),3);
  await enter(form+'select','Keep');
  await enter(form+'form > label input','Evening handover');
  await enter(form+'textarea','Maintain the hold. No witnessed ride under load is confirmed.');
  await enter(form+'form > label input','Request the signed test report.',1);
  const review=await submit('review',10);
  const kept=(await history()).at(-1);
  const authored=kept.sources.find(n=>n.compatibility_source_ref.external_id==='augnes.chronicle.v2|Review|Evening handover');
  const details=JSON.parse(authored.bounded_summary);
  assert.match(details.occurrence,/^[a-f0-9]{24}$/);
  assert.deepEqual(details.basis.map(b=>b.pin),[result.fingerprint,records.M14.fingerprint,m17]);
  assert.equal(details.basis[0].note,direct.statement);
  assert.equal(details.basis[2].note,openCases[0].change.statement);
  await clock(19);
  const m19=await amend(8,'Withdrawal','M19','Withdraw this check for night service.');
  const later=await checks(10,m19);
  assert.equal(later.length,2);
  assert.equal(later.find(item=>item.open).change.kind,'Withdrawal');
  const closed=later.find(item=>!item.open);
  assert.equal(closed.state,'reviewed');
  assert.equal(closed.reviews[0].outcome,'Keep');
  assert.equal(closed.reviews[0].ref.fingerprint,review);
  assert.deepEqual(closed.outstanding_questions,['Request the signed test report.']);
  await click('.ch-include');
  await waitFor("document.querySelectorAll('.ch-row-name').length===2",'include source');
  await click('#chronicle-actions button','Quick nav');
  await click('.ch-review-queue');
  await waitFor(at('.ch-case-queue .ch-case','M19'),'review queue');
  const queue=await c.eval('JSON.parse(document.querySelector(".ch-case-queue pre").textContent)');
  assert.equal(queue.cases.filter(item=>item.open).length,1);
  // A completed review with a remaining question stays in view even
  // beside a new, open review. It must never count as another open case.
  assert(await c.eval(at('.ch-case-queue .ch-impact > .ch-case > summary','Reviewed · Keep · Open question')+'?.textContent.includes("M17")'));
  assert.equal(queue.cases.find(item=>item.open).change.ref.fingerprint,m19);
  assert.equal(queue.cases.find(item=>item.change.source==='M14'&&item.decision.source==='D10').state,'already_linked');
  await click('.ch-case-queue .ch-case','M19','.ch-inspect-case');
  await waitFor(at('.ch-case[open]','M19'),'focus matching case');
  assert.equal((await snapshot()).selected.fingerprint,result.fingerprint);
  await click('.ch-back');
  await waitFor(at('.ch-case-queue .ch-case[open]','M19'),'return to queue');
  await click('.ch-case-queue button','Close');
  const selectedReview=await snapshot();
  assert.equal(selectedReview.selected.fingerprint,review);
  assert(selectedReview.allowed_actions.includes('review_selected_histories'));
  assert.equal(selectedReview.review_scope.selected_works,2);
  await click('.ch-review-all','Review changes in 2 works');
  await waitFor(at('.ch-case-queue .ch-case','M19'),'timeline review entry');
  assert.deepEqual(await c.eval('JSON.parse(document.querySelector(".ch-case-queue pre").textContent)'),queue);
  await click('.ch-case-queue button','Close');
  await waitFor(at('.ch-review-all:focus'),'return to timeline entry');
  const cutoff=async day=>{
    await c.eval('(()=>{const input=document.querySelector("[aria-label=\\\"Through date in UTC\\\"]");input.value="2026-10-'+day+'";input.dispatchEvent(new Event("change",{bubbles:true}));})()');
    const state=await snapshot();
    assert.equal(state.position.at,'2026-10-'+day);
    assert(!state.allowed_actions.includes('stage_review_in_workspace'));
    assert(!state.allowed_actions.includes('find_statement_uses'));
    assert(!state.allowed_actions.includes('find_decision_pins_in_other_work'));
    assert.equal(await c.eval('document.querySelectorAll(".ch-use-check,.ch-update-check").length'),0);
    assert.equal(await c.eval('document.querySelectorAll(".ch-find-pins").length'),0);
    assert(!await c.eval('document.querySelector(".ch-pick")!==null'));
    const displayed=await c.eval("document.querySelector('#work-chronicle').innerText");
    assert(!displayed.includes('M19')&&!JSON.stringify(state).includes(m19));
    return state;
  };
  const d18=await cutoff(18);
  assert.equal(d18.impact.cases.find(item=>item.change.source==='M17').state,'reviewed');
  const d17=await cutoff(17);
  assert.equal(d17.impact.cases.find(item=>item.change.source==='M17').state,'needs_review');
  assert(!JSON.stringify(d17).includes(review));
  const d16=await cutoff(16);
  assert(!JSON.stringify(d16).includes(m17));
  // A whole-revision citation need not name a decision. Only one sibling
  // has an explicit downstream pin. Exercise both in a cold reader.
  const response=await save('crew','Offsite','Decision','Keep guides at the south desk.',null,'Ask about directions.',{
    extra:['D12','Shift 2','Shift 3','Shift 4'].map((name,i)=>decision(name,'Keep guides at the south desk.',[
      {role:'Prior decision',pin:result.fingerprint,note:direct.statement,scope:'Desk '+(i+1)}])).concat({
        label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
        text:'Consult the full map.',source:'augnes.chronicle.v1|Citation|-|'+result.fingerprint+'|F19'})});
  await fresh(10);await open();
  const keptOnly=await c.eval("document.querySelector('.ch-kept-notes')?.textContent");
  assert(keptOnly.includes(reason));
  assert(!await c.eval("document.querySelector('.ch-diff')?.innerText.includes("+JSON.stringify(reason)+")"));
  await click('.ch-claim','D11','.ch-statement-jump');
  await waitFor("document.activeElement?.matches('.ch-find-pins')",'retained decision selected');
  const sibling=cold.decisions.find(d=>d.attribution==='D11').statement;
  assert.equal(await c.eval('document.activeElement.dataset.pin'),sibling);
  assert.equal((await snapshot()).selected.fingerprint,result.fingerprint);
  assert((await snapshot()).allowed_actions.includes('find_statement_uses'));
  await click('.ch-pin-uses','D11','.ch-find-pins');
  await waitFor(at('.ch-check','No further direct uses'),'sibling not used');
  const missed=(await snapshot()).other_uses;
  assert.equal(missed.statement,sibling);
  assert.equal(missed.preview,undefined);
  await click('.ch-close-proof');
  assert.equal(await c.eval('document.activeElement.dataset.pin'),sibling);
  await click('.ch-pin-uses','D10','.ch-find-pins');
  await waitFor(at('.ch-preview','Pinned statement'),'narrow use');
  const match=(await snapshot()).other_uses;
  assert.equal(match.statement,direct.statement);
  assert.equal(match.preview.reference.note,direct.statement);
  assert.equal(match.preview.original.ref.fingerprint,response.fingerprint);
  assert.equal(match.preview.other_uses.length,3);
  assert([match.preview.original,...match.preview.other_uses].some(r=>r.source==='D12'));
  assert(match.preview.other_uses.every(r=>r.note===direct.statement));
  await click('.ch-include');
  await waitFor("document.querySelectorAll('.ch-row-name').length===2",'add response');
  const rows=await snapshot();
  const indices=statement=>rows.statements.find(s=>s.source_ref===statement).pinned_use_indices;
  assert.equal(indices(sibling).length,0);
  assert(indices(direct.statement).some(i=>rows.uses[i].source==='D12'));
  assert(rows.uses.some(u=>u.pin_scope==='whole_revision'));
  await click('.ch-claim','D10','.ch-statement-jump');
  const links=at('.ch-pin-uses','D10');
  await waitFor(links+"?.querySelectorAll('.ch-go').length===3",'first page');
  await c.eval(links+"?.querySelector('.ch-uses > button:last-child').click()");
  const fourth=links+".querySelectorAll('.ch-go')[3]";
  await waitFor(fourth,'fourth response');
  const key=await c.eval(fourth+'.dataset.pinUse');
  assert(key.startsWith(direct.statement+'/'));
  assert((await c.eval(fourth+'.innerText')).includes('Desk '));
  await c.eval(fourth+'.focus()');
  await c.eval(fourth+'.click()');
  await waitFor(at('.ch-claim','D12'),'response decision');
  await click('.ch-back');
  await waitFor('document.activeElement?.dataset.pinUse==='+JSON.stringify(key),'return to fourth response');
  // A filing citation on the same response names an edition, not D10 or D11.
  await c.eval(fourth+'.click()');
  await waitFor(at('.ch-claim','D12'),'response decision');
  await click('.ch-views button','Progress');
  await waitFor(at('.ch-check','Citation · Whole revision'),'whole-revision attribution');
  assert(!await c.eval(at('.ch-check','Citation · D1')));
  await click('.ch-views button','Lineage');
  await waitFor(at('.ch-go','Whole revision · Used as citation'),'whole-revision lineage');
  const unassigned=at('.ch-unassigned','Offsite');
  assert((await c.eval(unassigned+'.innerText')).includes('No source pinned to this statement.'));
  const responseView=await snapshot();
  assert.equal(responseView.decisions.length,4);
  assert.deepEqual(responseView.decisions_without_roles.map(item=>[item.attribution,item.pin_scope]),[['Offsite','none']]);
  assert.equal((await history()).length,10);
  // Seven precise corrections and twelve subsequent whole-save changes.
  // Skipping scope checks must disclose them, not mark them reviewed.
  await clock(20);
  const walk=projects.walk,trail=records.W10;
  const observed=trail.sources.find(n=>n.compatibility_source_ref.external_id.endsWith('|W10'));
  const target={pin:trail.fingerprint,note:observed.source_ref};
  const dispatch=await save('walk','Directions','Observation','Prepare the trail notice.',null,'Recheck the trail.',{
    extra:[decision('Dispatch','Offer the trail.',[{role:'Condition',...target}])]});
  const change=(name,ref)=>({label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
    text:JSON.stringify({text:'Inspect the path.',basis:[{role:'Change target',...ref}]}),
    source:'augnes.chronicle.v2|Correction|'+name});
  const criteria=['Check the width at both gates.'];
  await save('walk','Station','Observation','Trail update.',null,'Check the gate.',{criteria,extra:[change('Gate',target)]});
  for(const prefix of ['East','West'])await save('walk',prefix,'Observation','Local updates.',null,'Check the gate.',
    {extra:Array.from({length:3},(_,i)=>change(prefix+' '+i,target))});
  await clock(21);
  for(const prefix of ['Field','Team','Survey'])await save('walk',prefix,'Observation','General updates.',null,'Check each scope.',
    {extra:Array.from({length:4},(_,i)=>change(prefix+' '+i,{pin:trail.fingerprint}))});
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,local.origin+'/?project='+walk.project.project_id);
  await restored(walk.head.revision);await click('#open-chronicle');
  await click('.ch-register-open');
  await click('.ch-decision-row','Dispatch');
  await click('.ch-register .ch-work-changes:not([open])','','summary');
  const detail=await c.eval('JSON.parse(document.querySelector(".ch-register pre").textContent).entries[0]');
  assert.deepEqual(detail.work_definition_changes,{decision_revision:dispatch.revision,through_revision:walk.head.revision,
    fields:{success_criteria:{before:dispatch.definition.success_criteria,after:criteria}}});
  assert.deepEqual(await c.eval('[...document.querySelectorAll(".ch-work-changes[open] .ch-value")].map(e=>e.innerText)'),
    [dispatch.definition.success_criteria.join('\n'),criteria[0]]);
  assert(detail.terms.current_basis[0].more_checks);
  await c.send('Emulation.setDeviceMetricsOverride',{width:320,height:700,deviceScaleFactor:1,mobile:true});
  await waitFor('window.innerWidth===320','narrow decision comparison');
  assert(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth+1"));
  await c.send('Emulation.clearDeviceMetricsOverride');
  assert.equal(await c.eval('dirty'),false);
  await click('.ch-register button','Close');
  await click('.ch-review-all','Review changes in this work');
  const queueState=()=>c.eval('JSON.parse(document.querySelector(".ch-case-queue pre").textContent)');
  await click('.ch-next-open');
  await waitFor(at('.ch-case-queue .ch-case','Gate'),'found exact use');
  const found=await queueState();
  assert.equal(found.page,2);assert(found.open_scan.found);
  assert.equal(found.open_scan.scope_or_timing_checks,6);
  assert.equal(found.cases[0].change.source,'Gate');
  await click('.ch-case-queue .ch-case','Gate','.ch-inspect-case');
  await waitFor(at('.ch-case[open]','Gate'),'inspect after jump');
  await click('.ch-back');await waitFor(at('.ch-case-queue .ch-case[open]','Gate'),'restore jump');
  assert.deepEqual(await queueState(),found);
  await click('.ch-next-open');
  assert.equal((await queueState()).page,3);
  await click('.ch-case-queue button','Back to page 3');
  assert.deepEqual(await queueState(),found);
  await click('.ch-case-queue button','Back to page 1');
  assert.equal((await queueState()).page,0);
  await click('.ch-case-queue button','Next cases');
  assert((await queueState()).cases.every(item=>item.state==='check_scope'));
  await click('.ch-case-queue button','Close');
  await waitFor(at('.ch-review-all:focus'),'return after repeated jumps');
  console.log(JSON.stringify({chronicle_impact:'pass',pending:'M19',kept:'M17',case_reopened:false,
    selection_preserved:true,cutoffs:[16,17,18],storage:'local D1'}));

  // The next writer did not collect the report. Even an affirmative
  // review result cannot answer a question by leaving an input blank.
  const prompt='Request the signed test report.';
  await fresh(10);await open();await preview('Condition');
  await click('.ch-case','M17','summary');
  await click('.ch-case[open] .ch-record-review','Review again');
  await waitFor(at('.ch-question-edit',prompt),'inherited question');
  assert.equal(await c.eval(at('.ch-question-edit',prompt)+'.querySelector("select").value'),'');
  await enter(form+'select','Keep');
  await enter(form+'form > label input','Next shift');
  await enter(form+'textarea','Keep waiting for the report.');
  const terms=form+'.ch-terms-editor ';
  assert.equal(await c.eval(at(terms+'select')+'.value'),'');
  await enter(terms+'select','Partial');
  await enter(terms+'select','Condition',1);
  await enter(terms+'input','Signed night test');
  await enter(terms+'input','Witnessed ride',1);
  // This fixture would overfill the selection. Excluding a saved
  // declaration for this draft must never erase its original use.
  await click(form+'button','Check fit');
  await waitFor(at(form+'[role=status]','Selected context exceeds'),'preserve budget');
  await waitFor(at('.ch-omit[open]'),'optional selection');
  const beforeNotes=await c.eval("$('notes').children.length");
  for(const text of ['D10','Evening handover'])await click('.ch-omit label',text,'input');
  assert.equal(await c.eval("$('notes').children.length"),beforeNotes);
  await submit('review',11);
  assert.equal(await c.eval("$('notes').children.length"),beforeNotes-1);
  const second=(await history()).at(-1).sources.find(n=>n.compatibility_source_ref.external_id.endsWith('|Next shift'));
  assert.match(second.compatibility_source_ref.external_id,/^augnes\.chronicle\.v3\|Review\|/);
  assert(!second.bounded_summary.includes(prompt));
  assert.deepEqual(JSON.parse(second.bounded_summary).effect,{after:direct.statement,mode:'Partial',
    role:'Condition',scope:'Signed night test',remaining:'Witnessed ride'});
  await fresh(11);await open();
  const register=async()=>{
    await click('.ch-register-open');
    await click('.ch-decision-row','D10');
    await waitFor(at('.ch-register .ch-decisions-back'),'decision file');
    return c.eval('JSON.parse(document.querySelector(".ch-register pre").textContent).entries[0]');
  };
  const current=await register();
  assert.deepEqual(current.question_counts,{active:2,check:0,total:2});
  const question=current.questions.find(q=>q.text===prompt);
  assert.equal(question.raised.ref.fingerprint,review);
  assert.equal(question.state,'open');
  await click('.ch-register .ch-question',prompt,'.ch-follow-question');
  await waitFor(at('.ch-question-edit',prompt),'update one question');
  await enter('.ch-question-edit select','Resolve');
  await enter('.ch-question-edit select','Received',1);
  await enter(form+'form > label input','Reception');
  await enter(form+'textarea','The desk received a report. Its result is unchecked.');
  await submit('follow-up',12);
  const route=projects.route;
  route.head=(await ok(fixture.owner,'/api/work/'+route.head.work_id)).saved;
  await clock(22);
  const m19b=await save('route','Desk','Observation','Check the latest report.',null,'Find the inspector.',{
    extra:[{label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
      text:JSON.stringify({text:'Withdraw the load test requirement. Request a technical inspection.',
        basis:[{role:'Change target',pin:m17,note:details.basis[2].note}]}),source:'augnes.chronicle.v2|Withdrawal|M19b'}]});
  await fresh(12);await open();
  const resumed=await snapshot();
  const savedFile=await register();
  assert.deepEqual(savedFile.question_counts,{active:1,check:0,total:2});
  assert.deepEqual(resumed.decision_register.entries.find(f=>f.decision.statement===direct.statement)
    .question_counts,savedFile.question_counts);
  const answer=savedFile.questions.find(q=>q.id===question.id);
  assert.equal(answer.evidence,'Received');
  assert.equal(answer.state,'resolved');
  assert.equal(answer.history.length,2);
  assert.equal(savedFile.independent_verification,'unknown');
  assert(!JSON.stringify(resumed).includes(shared.fingerprint));
  console.log(JSON.stringify({chronicle_questions:'pass',inherited:2,resolved:1,active:1,storage:'local D1'}));
  assert.equal(savedFile.original_basis.length,2);
  assert.equal(await c.eval('document.querySelectorAll(".ch-question-step").length'),0);
  await click('.ch-jump-questions');
  await waitFor(at('.ch-register h3:focus','Questions'),'jump to unresolved work');
  await click('.ch-question .ch-register-history','Question history · 2','summary');
  await waitFor(at('.ch-question-step','The desk received a report.'),'read the exact answer');
  const bases=savedFile.terms.current_basis;
  assert.equal(bases.length,3);
  assert.equal(bases.find(b=>b.origin==='review').scope,'Signed night test');
  assert(bases.some(b=>b.origin==='original'&&b.scope==='Witnessed ride'));
  assert(!JSON.stringify(savedFile).includes(m17));
  assert(!JSON.stringify(resumed).includes(m19b.fingerprint));
  assert.equal(bases[savedFile.terms.suggested_check_index].scope,'Signed night test');
  await click('.ch-check-addition','Signed night test');
  await waitFor(at('.ch-preview','M17'),'check the newly applied condition first');
  assert((await snapshot()).impact.cases.some(item=>item.open&&item.change.ref.fingerprint===m19b.fingerprint));
  await click('.ch-close-proof');await click('.ch-back');
  await waitFor(at('.ch-register .ch-check-addition:focus'),'return to the adopted condition');
  await click('.ch-current-basis','Current basis','summary');
  await click('.ch-current-basis .ch-register-source','Signed night test','.ch-register-find');
  await waitFor(at('.ch-preview','M17'),'recover new source without choosing its project');
  const changed=await snapshot();
  assert.equal(changed.scope.length,1);
  assert.equal(changed.source_preview.original.ref.fingerprint,m17);
  const check=changed.impact.cases.find(c=>c.change.source==='M19b');
  assert.equal(check.decision.statement,direct.statement);
  assert.equal(check.adoption.statement,second.source_ref);
  assert.equal(check.basis.statement,details.basis[2].note);
  assert.equal(check.change.ref.fingerprint,m19b.fingerprint);
  assert(check.open);
  // From the pinned M17 preview, no knowledge of the responding work.
  // The reverse lookup must target D10, not M17, D11 or the whole edition.
  assert.equal(changed.impact.other_work,'unchecked');
  assert.equal(check.indirect.length,0);
  assert(!JSON.stringify(changed).includes(response.fingerprint));
  const withdrawal=at('.ch-case','M19b');
  await click('.ch-case','M19b','summary');
  assert(await c.eval(withdrawal+'.innerText.includes("Find uses of D10")'));
  await click('.ch-case','M19b','.ch-use-check');
  await waitFor(at('.ch-preview','Pinned statement'),'exact uses from a withdrawal');
  const expected=['D12','Shift 2','Shift 3','Shift 4'];
  const verifyUses=async()=>{
    const uses=(await snapshot()).other_uses;
    assert.equal(uses.statement,direct.statement);
    const replies=[uses.preview.reference,...uses.preview.other_uses];
    assert(replies.every(r=>r.note===direct.statement&&r.ref.fingerprint===response.fingerprint));
    assert.deepEqual([uses.preview.original,...uses.preview.other_uses].map(r=>r.source).sort(),expected);
    await click('.ch-preview .ch-jump-replies');
    await waitFor(at('.ch-preview details[open] > summary:focus','Other uses'),'related statements');
    const visible=await c.eval('[...document.querySelectorAll(".ch-preview .ch-original,.ch-preview .ch-reply")].map(e=>e.innerText).join(" ")');
    assert(expected.every(label=>visible.includes(label)));
  };
  await verifyUses();
  await click('.ch-close-proof');
  await waitFor(at('.ch-case[open] .ch-use-check:focus','D10'),'restore checked withdrawal');
  assert.equal((await snapshot()).source_preview.original.ref.fingerprint,m17);
  assert(await c.eval(withdrawal+'.open'));
  await click('.ch-close-proof');await click('.ch-back');
  await waitFor(at('.ch-register .ch-decisions-back'),'back to decision');
  await waitFor(at('.ch-register-history[open] .ch-question-step','The desk received a report.'),'restore question history');
  await waitFor(at('.ch-current-basis[open] .ch-register-find:focus'),'focus inside restored terms');
  await click('#chronicle-actions button','Agent view');
  await waitFor(at('.ch-register .ch-page-agent[open]'),'same decision Agent view');
  await click('#chronicle-actions button','Agent view');
  assert.equal(await c.eval('JSON.parse(document.querySelector(".ch-register pre").textContent).entries[0].decision.statement'),direct.statement);
  console.log(JSON.stringify({chronicle_terms:'pass',kept:'M14',applied:'M17',pending:'M19b',storage:'local D1'}));

  await fresh(12);await set(c,'goal',goal);
  await c.send('Emulation.setDeviceMetricsOverride',{width:320,height:700,deviceScaleFactor:1,mobile:true});
  await open();
  async function include(key,count){
    await click('#chronicle-actions button','Projects');
    await click('.ch-option label',projects[key].project.name,'input');
    await waitFor(at('.ch-panel-title button.primary:enabled'),'work available');
    await click('.ch-panel-title button','Show timeline');
    await waitFor("document.querySelectorAll('.ch-row-name').length==="+count,'timeline rows');
    if(count===2){
      await click('.ch-brief-open');
      await waitFor(at('.ch-brief h2:focus'),'handoff with unsaved edits');
      const data=await c.eval("JSON.parse(document.querySelector('.ch-brief .ch-page-agent pre').textContent)");
      assert.equal(data.works,2);
      const pair=data.sections.find(g=>g.id==='resolved').rows.find(row=>row.question===question.id);
      assert.equal(pair.text,prompt);
      assert.equal(pair.answer.text,'The desk received a report. Its result is unchecked.');
      assert(!pair.open&&!pair.check&&!pair.refs.some(r=>r.role==='Evidence'));
      const resolution=data.sources[pair.answer.index-1];
      assert.equal(resolution.ref.revision,12);
      assert.equal(resolution.source_ref,answer.latest.statement);
      const item='.ch-brief-group[data-topic="resolved"] .ch-brief-item';
      const paragraphs=await c.eval('Array.from(document.querySelectorAll('+JSON.stringify(item+' p')+'),p=>p.textContent)');
      assert.deepEqual(paragraphs.slice(0,2),[prompt,pair.answer.text]);
      const plain=await c.eval("document.querySelector('.ch-brief-plain pre').textContent");
      const block=plain.split('Resolved questions\n')[1].split('\n\n')[0];
      assert(block.includes(prompt)&&block.includes(pair.answer.text)&&block.includes('Reported evidence · Received'));
      const answerButton=item+' .ch-brief-source[data-index="'+pair.answer.index+'"]';
      await click(answerButton);
      await waitFor('document.activeElement?.dataset.statement==='+JSON.stringify(resolution.source_ref),'resolution statement');
      await click('.ch-back','Back to handoff');
      await waitFor(at(answerButton+':focus'),'resolution pair restored');
      const change=data.sections.find(g=>g.id==='changes').rows.find(row=>row.open);
      assert(change);
      const id=change.refs.find(link=>link.role==='Change').index,source=data.sources[id-1];
      const control='.ch-brief-source[data-index="'+id+'"]';
      assert(source.source_ref);
      for(const width of [320,390,1280,320]){
        await c.send('Emulation.setDeviceMetricsOverride',{width,height:740,deviceScaleFactor:1,mobile:width<600});
        await waitFor('window.innerWidth==='+width,'handoff width '+width);
        assert(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth+1"));
      }
      await click(control);
      await waitFor('document.activeElement?.dataset.statement==='+JSON.stringify(source.source_ref),'handoff change');
      assert.equal((await snapshot()).selected.fingerprint,source.ref.fingerprint);
      await click('.ch-back','Back to handoff');
      await waitFor(at(control+':focus'),'handoff change restored');
      assert.deepEqual(await c.eval("JSON.parse(document.querySelector('.ch-brief .ch-page-agent pre').textContent)"),data);
      await click('.ch-brief .ch-panel-title button','Close');
      assert.equal(await c.eval("dirty&&$('goal').value"),goal);
    }
    await click('.ch-review-all');
    await waitFor(at('.ch-case-queue .ch-case','M19b'),'M19b in the selection');
  }
  const card=at('.ch-case-queue .ch-case','M19b');
  const queued=async()=> (await queueState()).cases.find(i=>i.change.source==='M19b');
  await include('route',2);
  assert.equal((await queued()).indirect.length,0);
  await click('.ch-case-queue .ch-case','M19b','summary');
  await click('.ch-case-queue .ch-case','M19b','.ch-use-check');
  await waitFor(at('.ch-preview','Pinned statement'),'statement uses from queue');
  await verifyUses();
  await click('.ch-close-proof');
  await waitFor(at('.ch-case-queue .ch-case[open] .ch-use-check:focus'),'return to queue');
  assert(await c.eval(card+'.open'));
  // A pin on an accepted amendment has a separate statement and revision.
  // It must not be conflated with the four references to the original.
  const amendment=(await history())[10];
  await clock(23);
  await save('bus','Bus desk','Observation','Check the new terms.',null,'Review the bus stop.',{
    extra:[decision('D-Bus','Hold the bus stop.',[
      {role:'Prior decision',pin:amendment.fingerprint,note:second.source_ref,scope:'Night desk'}])]});
  await c.eval(card+'.querySelector(".ch-indirect summary").click()');
  await click('.ch-case-queue .ch-case','M19b','.ch-update-check');
  await waitFor(at('.ch-preview','D-Bus'),'amended decision use');
  const updatedUse=(await snapshot()).other_uses;
  assert.equal(updatedUse.statement,second.source_ref);
  assert.equal(updatedUse.preview.original.source,'D-Bus');
  assert.equal(updatedUse.preview.other_uses.length,0);
  await click('.ch-close-proof');
  await waitFor(at('.ch-case-queue .ch-update-check:focus'),'return to the amendment');
  await click('.ch-case-queue button','Close');
  await include('crew',3);
  const first=await queued();
  assert.equal(first.indirect.length,3);
  assert(first.more_indirect);
  assert(await c.eval(card+'.querySelector(".ch-use-count").innerText.includes("4")'));
  await click('.ch-case-queue .ch-case','M19b','summary');
  await click('.ch-case-queue .ch-case','M19b','.ch-more-indirect');
  const expanded=await queued();
  assert.deepEqual(expanded.indirect.map(i=>i.source).sort(),expected);
  assert(!expanded.more_indirect&&expanded.open);
  const buttons=card+'.querySelectorAll(".ch-indirect-open")';
  assert.deepEqual(await c.eval('[...'+buttons+'].map(e=>e.innerText.match(/Desk [1-4]/)?.[0]).sort()'),
    ['Desk 1','Desk 2','Desk 3','Desk 4']);
  assert(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth"));
  await c.eval(buttons+'[3].click()');
  await waitFor('document.activeElement?.dataset.statement==='+JSON.stringify(expanded.indirect[3].statement),'exact fourth use');
  await click('.ch-back');
  await waitFor(card+'?.open','return to expanded case');
  assert.equal((await queued()).indirect.length,4);
  assert(await c.eval('document.activeElement==='+buttons+'[3]'));
  assert.equal(await c.eval("$('goal').value"),goal);
  assert.equal((await history()).length,12);
  console.log(JSON.stringify({chronicle_indirect:'pass',outside:4,selected:4,returned_to_case:true,width:320}));
}
