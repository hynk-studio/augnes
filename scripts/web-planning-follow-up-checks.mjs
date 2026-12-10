import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hash, headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { projectInput, projectOk as ok, projectSession as session } from './web-planning-project-checks.mjs';

// Bank of Canada Valet daily averages, 27 June to 2 July 2025.
// https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?start_date=2025-06-27&end_date=2025-07-02
const series = 'https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?start_date=2025-06-27&end_date=2025-07-02';
const edition = 'Bank of Canada Valet FXUSDCAD daily observations, 27 June to 2 July 2025';
const observations = [
  ['2025-06-27','1.3676'], ['2025-06-30','1.3643'], ['2025-07-02','1.3622'],
].map(([date,rate]) => ({date,rate}));
const source = {text:JSON.stringify(observations),source:series,provenance:'imported_unverified',observed_at:null,label:'New candidate'};

export async function checkFollowUpQuestions(server, entry, passed) {
  const {project,saved:initial} = await ok(entry,'/api/projects',{...projectInput('A'),name:'Follow up on a published rate'});
  const owner = await session(server,'A',project), route = '/api/work/'+initial.work_id;
  const original = planningDraft(initial);
  original.notes = [source];
  original.material_edits = [{adapts:null,dependencies:[]}];
  original.files = [{name:'rates.json',role:'source',data:Buffer.from(source.text).toString('base64')}];
  const ticket = await ok(owner,route+'/ticket',{...original,expected:headBinding(initial)});
  const rates = (await ok(owner,route+'/save',{...original,ticket:ticket.ticket})).saved;
  const basis = reference(rates), source_ref = rates.sources[0].source_ref;
  const recipient = server.env.LOCAL_PARTICIPANT_LOGIN, secondRecipient = 'rates-reader@example.test';
  const create = (max_updates,login) => ok(owner,route+'/continuation/create',{
    grant_id:randomUUID(),expected:headBinding(rates),recipient:login,
    obligation:'The earlier memo names '+secondRecipient+' as editor. Answer the saved question.',
    expires:Date.now()+3_600_000,max_updates,confirm:'share-this-work-history',
  });
  const writer = await create(1,recipient), reader = await create(0,secondRecipient);
  const visit = grant => session(server,grant.id===reader.id?'C':'B',project,'/continue/'+grant.id);
  const api = grant => '/api/continuation/'+grant.id;
  const before = await ok(await visit(writer),api(writer));
  assert.equal(before.follow_up_questions,undefined,'ordinary work has no invented follow-up');
  const dated = {question:'What is the reverse for that same day?',basis,source_ref,previous:null,
    conditions:{edition,as_of:'2025-06-30',region:'Canada',unit:'CAD/USD',denominator:'one US dollar'}};
  const request = (base,follow_up) => ({request_key:randomUUID(),expected:headBinding(base),follow_up});
  const save = body => ok(owner,route+'/continuation/question',body);
  const invalid = async(body,code) => assert.equal((await owner.request(route+'/continuation/question',body)).data.error,code);
  await invalid(request(rates,{...dated,basis:{...basis,work_id:randomUUID()}}),'historical_note_unavailable');
  await invalid(request(rates,{...dated,source_ref:initial.sources[0].source_ref}),'historical_note_unavailable');
  await invalid(request(rates,{...dated,conditions:{recipient:'other@example.test'}}),'invalid_question_conditions');
  const send = request(rates,dated);
  const announced = (await save(send)).saved;
  assert.deepEqual((await save(send)).saved,announced);
  await invalid({...send,follow_up:{...dated,question:'Changed replay'}},'altered_replay');
  await invalid(request(rates,{...dated,question:'Conflicting owner save'}),'refresh_required');
  await invalid(request(announced,{...dated,conditions:Object.fromEntries(Object.entries(dated.conditions).reverse())}),'follow_up_already_selected');
  const client = await visit(writer);
  const shared = await ok(client,api(writer));
  assert.equal(shared.role,'continue-work-v1');
  assert.equal(shared.recipient,server.env.LOCAL_PARTICIPANT_LOGIN);
  assert.equal(shared.principal_ref,hash(shared.recipient));
  assert.notEqual(shared.principal_ref,hash(server.env.OWNER_EMAIL));
  const [q] = shared.follow_up_questions;
  assert.deepEqual(q.basis,basis);
  assert.equal(q.source_ref,source_ref);
  assert.equal(q.ref.revision,announced.revision);
  assert.deepEqual(q.conditions,dated.conditions);
  const row = JSON.parse(q.source.excerpt).find(item => item.date === q.conditions.as_of);
  assert.equal((1/Number(row.rate)).toFixed(4),'0.7330');
  const result = {request_key:randomUUID(),expected:headBinding(shared.saved),
    report:'Bank of Canada FXUSDCAD for '+q.conditions.as_of+' gives '+(1/Number(row.rate)).toFixed(4)+' USD/CAD.',
    next_action:'Check a later publication separately.'};
  const readonly = await visit(reader);
  const state = await ok(readonly,api(reader));
  assert.equal(state.recipient,secondRecipient);
  assert.equal(state.principal_ref,hash(secondRecipient));
  assert.equal(state.role,'read-work-v1');
  assert.equal((await readonly.request(api(writer))).status,403);
  assert.equal((await client.request(api(reader))).status,403);
  assert.equal((await readonly.request(api(reader)+'/save',result)).data.error,'continuation_read_only');
  assert.equal((await client.request(route+'/continuation/question',request(announced,dated))).status,403);
  const replied = (await ok(client,api(writer)+'/save',result)).saved;
  assert.equal(replied.continuation.principal_ref,shared.principal_ref);
  const reopened = await ok(await visit(writer),api(writer));
  assert.equal(reopened.remaining_updates,0);
  assert.deepEqual(reopened.follow_up_questions[0],q,'an unrelated update keeps the original question occurrence');
  assert.equal((await client.request(api(writer)+'/save',{...result,request_key:randomUUID(),expected:headBinding(replied)})).data.error,'continuation_limit_reached');

  // A later owner can supersede one question without changing earlier evidence
  // or any live recipient role. The altered conditions are explicit test cases.
  let previous=q.ref, head=replied;
  for(const changes of [
    {period:'2024',as_of:'2024-06-30'}, {region:'Ontario'}, {unit:'CAD per 100 USD',denominator:'100 US dollars'},
    {edition:'Corrected July edition',correction:'Rate series now covers a provincial sample.',as_of:null},
  ]){
    const prior=(await ok(owner,route+'/history')).follow_up_questions[0];
    const conditions={...prior.conditions,...changes};
    head=(await save(request(head,{...dated,previous,conditions}))).saved;
    const current=await ok(await visit(reader),api(reader));
    const [question]=current.follow_up_questions;
    assert.equal(current.follow_up_questions.length,1);
    assert.equal(current.role,'read-work-v1');
    assert.deepEqual(question.previous,previous);
    assert.deepEqual(question.conditions,conditions);
    assert.deepEqual(question.source,q.source);
    assert.deepEqual(question.basis,basis);
    if(Object.hasOwn(changes,'as_of'))assert.equal(JSON.parse(question.source.excerpt).find(row=>row.date===changes.as_of),undefined,
      'a missing observation stays missing after the scope changes');
    const old=current.history[previous.revision-1];
    assert.equal(old.fingerprint,previous.fingerprint);
    assert.deepEqual(JSON.parse(old.sources.find(note=>note.source_ref===previous.source_ref).bounded_summary).conditions,prior.conditions);
    previous=question.ref;
  }
  assert.deepEqual(head.files,rates.files);
  const exported=await ok(owner,route+'/export');
  assert.deepEqual(exported.revisions[announced.revision-1],announced);
  assert.deepEqual(exported.revisions.at(-1),head);
  await ok(owner,route+'/continuation/revoke',{grant_id:reader.id});
  assert.equal((await readonly.request(api(reader))).status,403);
  passed('follow-up: the historical 2025-06-30 FX reciprocal, changed year/region/unit/denominator/correction, unspecified values, prior question versions, and live recipient permission survive fresh scoped reads');
}
