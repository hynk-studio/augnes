// browser-web-planning-projects.mjs --outlook
// Exercise real Workspace staging, ingress, reload, attribution and cutoffs.
import assert from 'node:assert/strict';
import { forestFestival } from './web-planning-chronicle-fixture.mjs';
import { projectSession, projectOk as ok } from './web-planning-project-checks.mjs';

export async function checkOutlook({local,page,navigate,wait,settled,set}){
  const {projects,save,clock}=await forestFestival(local);
  const {access,crew}=projects;
  const history=async()=>{
    const session=await projectSession(local,'A',access.project);
    return (await ok(session,'/api/work/'+access.head.work_id+'/history')).revisions;
  };
  const at=(selector,text='')=>'[...document.querySelectorAll('+JSON.stringify(selector)+')].find(e=>e.textContent.includes('+JSON.stringify(text)+'))';
  let c;
  async function expect(expression,label){
    try{await wait(()=>c.eval('!!('+expression+')'),label);}
    catch(err){
      console.error('Outlook state',await c.eval("document.querySelector('.ch-decision-editor')?.innerText.slice(-360)||document.querySelector('.ch-outlook')?.innerText.slice(0,390)||document.body.innerText.slice(0,290)"));
      throw err;
    }
  }
  async function click(css,text='',part=''){
    const item=at(css,text)+(part?'?.querySelector('+JSON.stringify(part)+')':'');
    await expect(item,css+' '+text);
    await c.eval(item+'.click()');
  }
  async function restored(n){
    await expect("document.getElementById('saved-label')?.textContent.startsWith('Saved revision "+n+" ')",'revision '+n);
    await settled(c);
  }
  async function fresh(n,mobile=false){
    c=await page(local.env.LOCAL_SESSION);
    if(mobile)await c.send('Emulation.setDeviceMetricsOverride',{width:320,height:680,deviceScaleFactor:1,mobile:true});
    await navigate(c,local.origin+'/?project='+access.project.project_id);
    await restored(n);
  }
  async function open(){
    await click('#open-chronicle');
    await click('.ch-views button','Outlook');
    await expect(at('.ch-outlook'),'outlook');
  }
  async function inspect(){
    await click('#chronicle-actions button','Agent view');
    await expect(at('.ch-agent pre'),'agent');
    const item=await c.eval("JSON.parse(document.querySelector('.ch-agent pre').textContent)");
    await click('#chronicle-actions button','Agent view');
    await expect('!'+at('.ch-agent pre'),'return');
    return item;
  }
  async function select(source){
    await click('.ch-forecast-filters button','All');
    await click('.ch-forecast-row',source);
    await expect(at('.ch-forecast-detail .ch-forecast-head strong',source),'detail '+source);
    assert.equal((await inspect()).outlook.selected.source,source);
  }
  const form='.ch-outlook-editor';
  async function draft(action,fields,{omit=false,invalid=false}={}){
    const linked=action==='Result check'||action==='Assessment'&&!invalid;
    if(!linked&&action!=='Forecast')await click('.ch-forecast-menu summary');
    if(action==='Revises')await click('.ch-forecast-menu summary','Change my forecast');
    await click((linked?'.ch-forecast-entry':'.ch-outlook')+' [data-action="'+action+'"]');
    await expect(at(form),'editor '+action);
    if(action==='Revises'){
      assert.equal(await c.eval("document.querySelector('.ch-outlook-editor [name=source]').readOnly"),false);
      assert.equal(await c.eval("document.querySelector('.ch-outlook-editor [name=confirm]').checked"),false);
      await click(form+' [name=confirm]');
    }
    if(fields.criterion)await click(form+' summary','Reason');
    for(const [name,value] of Object.entries(fields)){
      const input=form+' '+(name==='role'?'.ch-basis-edit select':'[name="'+name+'"]');
      await c.eval('(()=>{const e=document.querySelector('+JSON.stringify(input)+');if(!e)throw Error("missing field '+name+'");'+
        'e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("input",{bubbles:true}));})()');
    }
    if(omit){
      await click('.ch-omit summary');
      await c.eval("document.querySelectorAll('.ch-omit input').forEach(e=>e.click())");
    }
    if(invalid){
      await click(form+' button','Add to Workspace draft');
      await expect(at(form+' [role=alert]',invalid),'reject '+invalid);
      await click(form+' button','Back to selection');
      return;
    }
    await click(form+' button','Check fit');
    await expect(at(form+' [role=status]','Fits this selection'),'fit '+action);
    await click(form+' button','Add to Workspace draft');
    await expect("!$('work-chronicle').open&&dirty",'stage '+action);
  }
  async function persist(n){
    await click('#save');await restored(n);
    const head=(await history()).at(-1);
    assert.equal(head.revision,n);
    return head;
  }
  const name=(s,kind,who)=>[4,5].some(v=>s.compatibility_source_ref.external_id==='augnes.chronicle.v'+v+'|'+kind+'|'+who);
  const statement=(r,kind,who)=>r.sources.find(s=>name(s,kind,who));
  const data=s=>JSON.parse(s.bounded_summary);
  const words='The lift should be back by noon.';
  const goal='Keep this unsaved route description while reviewing the lift.';
  await clock(14);
  await fresh(6);
  await set(c,'goal',goal);
  await open();
  assert.equal((await inspect()).outlook.counts.all,0);
  const first={source:'Service',text:words,conditions:'Part delivered',due:'2026-10-16',reason:'Stock list',
    criterion:'Inspection and a full ride',reconsider:'No witness',probability:'67'};
  await draft('Forecast',{...first,confidence:'High'},{invalid:'Use words or a probability'});
  await draft('Forecast',{...first,confidence:''});
  assert.equal(await c.eval("$('goal').value"),goal);
  assert.equal((await history()).length,6);
  await open();
  await draft('Forecast',{source:'Guide',text:words,confidence:'Uncertain',criterion:'Witnessed round trip'});
  const v7=await persist(7),service=statement(v7,'Forecast','Service'),guide=statement(v7,'Forecast','Guide');
  assert.equal(data(service).probability,67);
  assert.equal(data(guide).confidence,'Uncertain');
  assert.notEqual(data(service).occurrence,data(guide).occurrence);
  assert.equal(data(service).text,data(guide).text);
  assert.equal(v7.definition.goal,goal);
  await clock(16);
  await fresh(7);await open();await select('Service');
  await click('.ch-pick','Choose · Guide');
  await expect(at('.ch-pick[aria-pressed=true]','Guide'),'second target');
  await draft('Observation',{source:'Witness',text:'No passenger on board.',occurred_on:'2026-10-14',
    observed:'2026-10-15T10:30',conditions:'Empty car',role:'Forecast addressed'});
  const v8=await persist(8),observation=statement(v8,'Observation','Witness');
  assert.deepEqual(data(observation).basis.map(b=>b.note),[service.source_ref,guide.source_ref]);
  assert.equal(Date.parse(observation.external_ref.observed_at),Date.parse('2026-10-15T10:30:00Z'));
  await clock(17);
  await fresh(8,true);await open();await select('Service');
  await draft('Result check',{voice:'Self-report',source:'Witness',text:'I checked my own count.',outcome:'Supports report'},{omit:true});
  await open();await select('Service');
  const partial={source:'Review',text:'The inspection alone is supported.',outcome:'Partial match'};
  await draft('Assessment',partial,{invalid:'Choose the observation or result'});
  await draft('Assessment',partial);
  const v9=await persist(9);
  assert.equal(data(statement(v9,'Result check','Witness')).basis[1].note,observation.source_ref);
  assert.equal(data(statement(v9,'Assessment','Review')).basis[1].note,observation.source_ref);
  assert(!statement(v9,'Forecast','Service'));
  await clock(18);
  await fresh(9);await open();await select('Service');
  await click('.ch-forecast-linked');
  await expect(at('.ch-forecast-updates h4:focus'),'jump to evidence');
  await click('.ch-forecast-respond');
  await expect(at('.ch-forecast-menu[open] summary:focus'),'jump to recording');
  await click('.ch-forecast-menu summary');
  await draft('Revises',{why:'The car ran empty.',text:'Wait for the witnessed ride.',horizon:'Before reopening'});
  const v10=await persist(10),revision=statement(v10,'Forecast','Service');
  assert.equal(data(revision).basis[0].note,service.source_ref);
  assert.equal(data(revision).basis[0].role,'Revises');
  assert.equal(data(revision).basis[0].pin,v7.fingerprint);
  assert.deepEqual(data(revision).change,{expected:v9.fingerprint,confirm:'my-statement',why:'The car ran empty.'});
  assert.equal(data(statement(v9,'Result check','Witness')).voice,'Self-report');
  await clock(19);
  const used=(note,suffix)=>({label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
    source:'augnes.chronicle.v4|Action|Shift '+suffix,
    text:JSON.stringify({text:'Notify shift '+suffix,basis:[{role:'Forecast addressed',pin:v7.fingerprint,note:note.source_ref}],
      occurrence:String(suffix).padStart(24,'0')})});
  const dispatch=await save('crew','Log','Citation','Check the actual car.',null,'Identify the lift.',{extra:[{
    label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
    source:'augnes.chronicle.v2|Objection|Dispatch',
    text:JSON.stringify({text:'The other gate may have been inspected.',
      basis:[{role:'Change target',pin:v8.fingerprint,note:observation.source_ref}]})},used(guide,1),used(service,2)]});
  await fresh(10,true);await set(c,'goal','Do not lose this draft');await open();
  await click('.ch-forecast-filters button','All');
  await click('.ch-forecast-row[data-forecast-id="'+v7.fingerprint+'/'+service.source_ref+'"]');
  await c.eval("document.querySelector('.ch-forecast-find').focus()");
  await click('.ch-forecast-find');
  await expect(at('.ch-preview','Pinned statement only'),'exact forecast uses');
  await expect(at('.ch-selection-label','Search above stays on the pinned statement only'),'timeline scope');
  const found=await inspect();
  assert.equal(found.other_uses.statement,service.source_ref);
  assert.equal(found.other_uses.preview.original.source,'Shift 2');
  assert.equal(found.other_uses.preview.other_uses.length,0);
  assert.equal(found.outlook.selected.response_counts.actions,0);
  await click('.ch-close-proof');
  await expect(at('.ch-forecast-find:focus'),'restore forecast search');
  assert.equal((await inspect()).outlook.selected.statement,service.source_ref);
  await click('#chronicle-actions button','Projects');
  await click('.ch-option label',crew.project.name,'input');
  await expect(at('.ch-panel-title button.primary:enabled'),'available');
  await click('.ch-panel-title button','Show timeline');
  await expect("document.querySelectorAll('.ch-row-name').length===2",'timeline rows');
  await click('.ch-views button','Outlook');
  await click('.ch-forecast-filters button','All');
  await click('.ch-forecast-row[data-forecast-id="'+v7.fingerprint+'/'+service.source_ref+'"]');
  const now=await inspect();
  assert.equal(now.outlook.selected.statement,service.source_ref);
  await expect(at('.ch-timeline-scope','All 2 statements'),'timeline includes both forecasts');
  const marker=await c.eval("document.querySelector('.ch-forecast-updates h4').textContent");
  assert(marker.includes('Service')&&marker.includes(service.source_ref.slice(7,15)));
  assert(!marker.includes(guide.source_ref.slice(7,15)));
  await click('.ch-forecast-results');
  await expect(at('.ch-finding:focus','No passenger'),'mobile result comparison');
  assert.equal(now.outlook.selected.status,'Recheck evidence');
  assert.equal(now.outlook.selected.reported_assessment,'Partial match');
  assert.equal(now.outlook.selected.check_count,1);
  assert.equal(now.outlook.selected.recent_check.outcome,'Supports report');
  assert.equal(now.outlook.selected.updated_by.statement,revision.source_ref);
  assert.equal(now.outlook.selected.response_counts.actions,1);
  assert(now.outlook.selected.responses.some(e=>e.source==='Shift 2'));
  assert(!now.outlook.selected.responses.some(e=>e.source==='Shift 1'));
  assert.equal(now.outlook.selected.can_revise,false);
  assert(now.outlook.selected.responses.some(e=>e.ref.fingerprint===dispatch.fingerprint));
  assert.equal(now.outlook.verification,'independent_verification_unknown');
  assert.equal(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth+1"),true);
  async function enter(selector){
    await c.send('Page.bringToFront');
    await c.eval("document.querySelector("+JSON.stringify(selector)+").focus()");
    await expect(at(selector+':focus'),'keyboard target');
    await c.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
    await c.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  }
  await enter('.ch-forecast-freeze');
  await expect(at('.ch-forecast-latest'),'freeze');
  for(const lens of ['Progress','Lineage','Capability','Outlook']){
    await click('.ch-views button',lens);
    const then=await inspect();
    assert.equal(then.selected.fingerprint,v7.fingerprint);
    assert.equal(then.position.forecast_save.fingerprint,v7.fingerprint);
    assert.doesNotMatch(JSON.stringify(then),/No passenger|other gate|inspection alone|Wait for the witnessed/);
    if(lens==='Outlook'){
      assert.equal(then.outlook.selected.statement,service.source_ref);
      assert.equal(then.outlook.selected.report_count,0);
      assert(!then.outlook.allowed_actions.some(a=>a.startsWith('stage')));
    }
  }
  assert.equal(await c.eval("document.querySelectorAll('.ch-outlook-write').length"),0);
  await c.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const hit=await c.eval(`(()=>{
    const b=document.querySelector('.ch-forecast-next');b.scrollIntoView({block:'center'});
    const r=b.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
    if(!b.contains(document.elementFromPoint(x,y)))throw Error('touch target covered');
    return {x,y};
  })()`);
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[hit]});
  await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(at('.ch-forecast-entry','No passenger'),'reveal only observation');
  const next=await inspect();
  assert.equal(next.selected.fingerprint,v7.fingerprint);
  assert.equal(next.outlook.selected.report_count,1);
  assert.equal(next.outlook.selected.check_count,0);
  assert.equal(next.position.titles,'goals_at_cutoff');
  assert.equal(await c.eval("document.querySelector('.ch-time input').max===document.querySelector('.ch-time input').value"),true);
  assert.doesNotMatch(JSON.stringify(next),/other gate|inspection alone|Wait for the witnessed/);
  await click('.ch-back');
  await expect(at('.ch-forecast-latest'),'restore initial cutoff');
  await click('.ch-forecast-latest');
  await expect(at('.ch-forecast-entry','Dispatch'),'reveal');
  assert.deepEqual((await inspect()).outlook.selected,now.outlook.selected);
  await click('.ch-back');await expect(at('.ch-forecast-latest'),'return to snapshot');
  await click('.ch-back');await expect(at('.ch-forecast-freeze:focus'),'restore keyboard focus');
  await click('#chronicle-actions button','Quick nav');
  await click('.ch-outlook-jump');
  await expect(at('.ch-forecast-filters [aria-pressed=true]','To review'),'review queue');
  await select('Guide');
  const peer=(await inspect()).outlook.selected;
  assert.equal(peer.report_count,1);assert.equal(peer.check_count,0);assert.equal(peer.assessment_count,0);
  assert(peer.recheck);
  await c.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await c.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await expect("!$('work-chronicle').open",'back to workspace');
  assert.equal(await c.eval("$('goal').value"),'Do not lose this draft');
  assert.equal((await history()).length,10);
  // A newly included row changes a single-work slider to a calendar.
  // Back must recover the exact prefix even at one shared timestamp.
  access.head=v10;
  await clock(20);
  const put=(kind,source,text,basis=[],i=1)=>({source:'augnes.chronicle.v4|'+kind+'|'+source,
    label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
    text:JSON.stringify({text,basis,occurrence:i.toString(16).padStart(24,'0')})});
  const series=(id,kind,text,basis,i)=>save('access',id,'Citation','Archive clock',null,'Inspect the log.',
    {extra:[put(kind,id,text,basis,i)]});
  const f=await series('Tied forecast','Forecast','Ready at four',[],11);
  const pair=[{role:'Forecast addressed',pin:f.fingerprint,note:statement(f,'Forecast','Tied forecast').source_ref}];
  const firstReport=await series('Tied observation','Observation','Initial signal',pair,12);
  const cited={role:'Grounds',pin:firstReport.fingerprint,note:statement(firstReport,'Observation','Tied observation').source_ref};
  const secondReport=await series('Tied result','Result','Later signal',[...pair,cited],13);
  assert.equal(firstReport.recorded_at,secondReport.recorded_at);
  await save('crew','Tied citation','Citation','Another account',null,'Read the archive.',
    {extra:[put('Observation','Another shift','Another signal',pair,14)]});
  await fresh(13);await open();await select('Tied forecast');
  await click('.ch-forecast-freeze');
  await click('.ch-forecast-next');
  const step=await inspect();
  assert.equal(step.outlook.selected.report_count,1);
  assert.equal(step.scope[0].through.fingerprint,firstReport.fingerprint);
  await click('.ch-forecast-latest');await click('.ch-forecast-find');
  await expect(at('.ch-preview','Another shift'),'other work at the same time');
  await click('.ch-include');
  await expect("document.querySelectorAll('.ch-row-name').length===2",'add row to calendar');
  assert.equal((await inspect()).outlook.selected.report_count,3);
  await click('.ch-back');await click('.ch-back');
  const restoredStep=await inspect();
  assert.equal(restoredStep.scope.length,1);
  assert.equal(restoredStep.scope[0].through.fingerprint,firstReport.fingerprint);
  assert.deepEqual(restoredStep.outlook.selected,step.outlook.selected);
  assert.doesNotMatch(JSON.stringify(restoredStep),/Another signal|Later signal/);
  // The direct dependency is older than the first six results. It and its
  // user's scope should be reachable together, including on a narrow screen.
  const decision=(owner,text,ref)=>({source:'augnes.chronicle.v2|Decision|'+owner,
    label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
    text:JSON.stringify({text,basis:[ref]})});
  await clock(21);
  const signs=await save('access','Standby','Citation','Hold public notice.',null,'Check the original.',{
    extra:[decision('Sign shop','Prepare signs only.',{...pair[0],role:'Condition',scope:'North gate'})]});
  const original=signs.sources.find(s=>s.compatibility_source_ref.external_id==='augnes.chronicle.v2|Decision|Sign shop');
  await clock(22);
  const witnesses=Array.from({length:6},(_,i)=>put('Observation','Witness '+i,'Latest signal '+i,pair,30+i));
  await save('access','Queue','Citation','Read the observations.',null,'Review the sign shop.',{
    extra:[decision('Print desk','Reserve a print slot.',{role:'Prior decision',pin:signs.fingerprint,note:original.source_ref,
      scope:'Day shift only'}),...witnesses.slice(0,3)]});
  await save('access','Later','Citation','Further observations.',null,'Review the sign shop.',{extra:witnesses.slice(3)});
  await fresh(16,true);await set(c,'goal',goal);await open();await select('Tied forecast');
  const all=await inspect();
  assert.equal(all.outlook.selected.related_count,9);
  assert.equal(all.outlook.selected.response_filter,'all');
  assert(all.outlook.selected.more&&!all.outlook.selected.responses.some(x=>x.relation==='Decision'));
  assert.equal(await c.eval("document.querySelector('.ch-forecast-history').open"),false);
  await click('.ch-forecast-linked');
  await expect(at('.ch-forecast-history[open] h4:focus'),'open long list');
  await click('.ch-forecast-updates button','More records');
  assert.equal((await inspect()).outlook.selected.offset,6);
  await enter('.ch-forecast-decisions');
  await expect(at('.ch-forecast-updates h4:focus','Decisions using this forecast'),'direct decisions');
  const only=(await inspect()).outlook;
  assert.equal(only.selected.response_filter,'decisions');
  assert.equal(only.selected.filtered_count,1);
  await expect(at('.ch-forecast-updates h4:focus','Tied forecast'),'keep the source at the jump');
  assert.equal(only.selected.responses[0].application,'North gate');
  assert.equal(only.selected.responses[0].indirect[0].application,'Day shift only');
  assert(only.allowed_actions.includes('show_all_forecast_records'));
  const slot='.ch-forecast-entry details[open] .ch-go';
  await expect(at(slot,'Reserve a print slot'),'expose scoped downstream use');
  assert(await c.eval("document.querySelector('.ch-forecast-updates').innerText.includes('Day shift only')"));
  assert(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth+1"));
  await c.eval("document.querySelector("+JSON.stringify(slot)+").focus()");
  await click(slot);
  await expect(at('.ch-selected','Reserve a print slot'),'visit original user');
  await click('.ch-back');
  await expect(at(slot+':focus'),'return to downstream use');
  assert.deepEqual((await inspect()).outlook.selected,only.selected);
  await click('.ch-forecast-all');
  await expect(at('.ch-forecast-history[open] h4:focus'),'restore linked records');
  assert.equal((await inspect()).outlook.selected.offset,6);
  await click('.ch-forecast-freeze');
  assert.equal((await inspect()).outlook.selected.decision_count,0);
  assert.equal(await c.eval("document.querySelectorAll('.ch-forecast-decisions').length"),0);
  await click('#chronicle-close');
  assert.equal(await c.eval("$('goal').value"),goal);
  assert.equal((await history()).length,16);
  // Correct the source of the report, leaving the report and forecast intact.
  await clock(23);
  const correction=await save('access','Erratum','Citation','Check the receiver.',null,'Review the report.',{
    extra:[{label:'Unclassified / needs review',provenance:'user_declaration',observed_at:null,
      source:'augnes.chronicle.v2|Correction|Log reader',
      text:JSON.stringify({text:'Measured the other signal.',basis:[{...cited,role:'Change target'}]})}]});
  await fresh(17,true);await set(c,'goal',goal);await open();await select('Tied forecast');
  const changeLink='.ch-finding .ch-report-change';
  await expect(at(changeLink,'Measured the other signal'),'correction by its report');
  const compared=(await inspect()).outlook.selected;
  const report=compared.recent_reports.find(r=>r.kind==='Result');
  assert.equal(report.cited_change.point.ref.fingerprint,correction.fingerprint);
  assert.equal(report.grounds[0].point.statement,cited.note);
  assert.equal(compared.check_count,0);
  await enter(changeLink);
  await expect(at('.ch-selected','Measured the other signal'),'read source correction');
  await click('.ch-back');
  await expect(at(changeLink+':focus'),'return to report');
  assert.deepEqual((await inspect()).outlook.selected,compared);
  await click('.ch-forecast-freeze');
  assert.equal(await c.eval("document.querySelectorAll('.ch-report-change').length"),0);
  assert.doesNotMatch(JSON.stringify(await inspect()),/Measured the other signal/);
  await click('#chronicle-close');
  assert.equal(await c.eval("$('goal').value"),goal);
  assert.equal((await history()).length,17);
  console.log(JSON.stringify({chronicle_forecast_browser:'pass',versions:2,restored_tied_step:true,shared_observation:true,
    scoped_decisions:true,returned_to_page:true,exact_report_source:true,
    cross_project_objection:true,keyboard_cutoff:true,touch_advance:true,storage:'local D1'}));
}
