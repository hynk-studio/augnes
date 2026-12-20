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

  // A revocation after staging stops a new save. The existing decision
  // remains a local authored record. No grant is required to retain it.
  await preview('Context only');await choose('Whole revision');
  await draft('D-new',['Support'],'Hold for an independent shift report.');
  await fixture.revoke();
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
}
