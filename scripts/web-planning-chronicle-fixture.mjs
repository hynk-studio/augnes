// Synthetic accounts, disposable local D1 only. Change the local Worker clock,
// not any revision, seal, authorization decision or production entry point.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { projectBindings, projectSession, projectOk as ok } from './web-planning-project-checks.mjs';

export const festivalBindings=()=>({...projectBindings(),PUBLIC_SUCCESSION_MODE:'verified-email-home-v1'});
const instant=day=>Date.UTC(2026,9,day,12);
const binding=({revision,fingerprint})=>({revision,fingerprint});
const route=(r,suffix)=>'/api/work/'+r.work_id+'/'+suffix;
const next=(text,label='Next check')=>({label,provenance:'user_declaration',text,observed_at:null,source:'Team notes'});
const statement=(kind,source,text,basis,day)=>({
  label:kind==='Correction'?'Changed assumption / user correction':'Unclassified / needs review',
  provenance:'user_declaration',observed_at:null,text,
  source:['augnes.chronicle.v1',kind,day||'-',basis?.fingerprint||'-',source].join('|'),
});

export async function forestFestival(local){
  assert(local.origin.startsWith('http://127.0.0.1:')&&local.env.LOCAL_SESSION);
  const clock=day=>local.setOptions({script:
    'const RealDate=Date;globalThis.Date=class extends RealDate{static now(){return '+instant(day)+'}constructor(...args){super(...(args.length?args:[Date.now()]))}};\n'+local.code});
  const records={},projects={};
  async function create(key,name,purpose,judgment,unfinished,next_action,actor='A'){
    const entry=await projectSession(local,actor);
    const {project,saved}=await ok(entry,'/api/projects',{request_key:randomUUID(),name,purpose,
      judgment:{text:judgment,source:'Planning meeting'},unfinished,next_action,success_criterion:purpose});
    projects[key]={project,head:saved,actor};
    return saved;
  }
  async function save(key,id,kind,text,basis,action,{day,extra=[],goal,criteria}={}){
    const task=projects[key],head=task.head;
    const session=await projectSession(local,task.actor,task.project);
    const definition={...head.definition,...(goal?{goal}:{}),...(criteria?{success_criteria:criteria}:{})};
    const details=extra.map(note=>note.source.startsWith('augnes.chronicle.v1|')?{...note,source:note.source+'|detail'}:note);
    const notes=[statement(kind,id,text,basis,day),...details,next(action)];
    const draft={definition,notes,files:[],material_edits:notes.map(()=>({adapts:null,dependencies:[]}))};
    const {ticket}=await ok(session,route(head,'ticket'),{...draft,expected:binding(head)});
    const {saved}=await ok(session,route(head,'save'),{...draft,ticket});
    assert.equal(saved.revision,head.revision+1);
    records[id]??=saved;
    task.head=saved;
    return saved;
  }
  await clock(1);
  const walk=await create('walk','Trail map','Map the paths to both gates','Both trailheads are mapped.','The bus grid differs.','Align the two maps.');
  const bus=await create('bus','Bus guide','Find a stop with a step-free approach','Riverside and Market are nearby.','Which stop connects?','Check both approaches.');
  await clock(2);
  const access=await create('access','Access map','Publish a step-free route','The north approach has steps.','Does the lift bypass the steps?','Test the lift.');
  const crew=await create('crew','Festival operations','Choose a staffed meeting point','The north plaza has space.','Can everyone reach it?','Check the approach.');
  await clock(3);
  const grid=await save('walk','R03','Citation','Stops and gates now use the same grid.',bus,'Trace Riverside to the north gate.',
    {extra:[statement('Citation','W01','Both trailheads are on the survey.',walk)]});
  await clock(4);
  const lift=await save('access','R04','Observation','The north lift bypassed the steps.',access,'Test the entire trip.',
    {day:'2026-10-04',extra:[statement('Citation','F02','The north plaza is a possible meeting point.',crew)]});
  await clock(5);
  await create('route','Joint route check','Verify the whole journey without stairs','Four teams agreed on a single test.','The complete route is untested.','Walk from stop to gate.');
  const task=await save('route','J05','Joint task','Four teams will check the full route, from bus stop to festival gate.',grid,'Walk the north route.',
    {extra:[statement('Citation','R04','Include the lift on the walk.',lift)]});
  await clock(6);
  const north=await save('route','R06','Observation','Riverside to the north gate was step-free while the lift was running.',task,'Confirm lift service before travel.',
    {day:'2026-10-06',criteria:['No stairs from stop to gate','North gate requires a working lift']});
  await clock(7);
  const recommendation=await save('access','A07','Decision','Recommend the north route only while the lift is in service.',north,'Check for service changes.');
  const desk=await save('crew','F07','Decision','Schedule guides at the north plaza.',north,'Confirm that visitors can reach the desk.');
  await save('bus','B07','Citation','Use Riverside while the north lift runs.',north,'Monitor service.');
  await save('walk','W07','Reuse','Keep the surveyed footpath on the map.',north,'Review any change to trail geometry.');
  await clock(9);
  const outage=await save('route','R09','Observation','The north lift stopped. The step-free north route depended on it.',north,'Test a route that does not require the lift.',
    {day:'2026-10-08',extra:[next('North lift restoration is unconfirmed.','Open question')],
     goal:'Recheck access after the service interruption'});
  await save('access','A09','Correction','Withdraw the north recommendation. Visitors need a route without the lift.',outage,'Check the south ramp.',
    {extra:[statement('Correction','A07','The condition for this recommendation no longer holds.',recommendation)]});
  await save('crew','F09','Decision','Look for a new information desk. The north plaza no longer works for all visitors.',outage,'Find a site near the south gate.',
    {extra:[statement('Decision','F07','Pause the north desk assignment.',desk)]});
  await save('walk','W09','Decision','Keep the trail geometry. The path has not moved.',outage,'Survey the south trail.');
  await save('bus','B09','Decision','Pause Riverside guidance and check Market.',outage,'Check festival bus service.');
  await clock(10);
  const trail=await save('walk','W10','Observation','A path leads from Market to the south gate.',outage,'Request a ramp check.',{day:'2026-10-10'});
  await clock(11);
  const stop=await save('bus','B11','Observation','The festival bus serves Market.',trail,'Wait for the full walk.',{day:'2026-10-11'});
  await clock(12);
  const ramp=await save('access','R12','Recheck','The south ramp leads to the plaza without a lift.',trail,'Walk the whole south route.');
  await clock(13);
  const south=await save('route','R13','Observation','The south route passed from Market to the plaza without stairs.',ramp,'Confirm north lift service separately.',
    {day:'2026-10-13',goal:'Maintain the verified south route',criteria:['Market stop to south plaza without stairs'],
      extra:[statement('Citation','B11','Festival buses stop at Market.',stop),next('North lift restoration is unconfirmed.','Open question')]});
  await save('access','A13','Decision','Recommend the south route from Market.',south,'Keep the north route under review.');
  await save('crew','F13','Decision','Move the information desk to the south plaza.',south,'Brief the guides.');
  const owner=await projectSession(local,'A',projects.route.project);
  const draft=await ok(owner,'/api/drafts',{});
  const other=(await ok(owner,route(draft,'save'),{ticket:draft.ticket,
    definition:{goal:'Rehearse the south detour',success_criteria:['Walk without stairs'],non_goals:[]},
    notes:[statement('Reuse','J13','Try the same walking test on a second shift.',south)]})).saved;
  const shared=await create('guest','Private operations log','Shared shift report','The night crew made a separate check.',
    'Confirm staffing.','Arrange a follow-up.','B');
  const guest=await projectSession(local,'B',projects.guest.project);
  const grant_id=randomUUID();
  await ok(guest,route(shared,'continuation/create'),{grant_id,expected:binding(shared),recipient:local.env.OWNER_EMAIL,
    obligation:'Read only this shift report.',expires:instant(15),max_updates:0,confirm:'share-this-work-history'});
  return {projects,records,other,grant_id,owner,clock,save,create,
    revoke:()=>ok(guest,route(shared,'continuation/revoke'),{grant_id})};
}
