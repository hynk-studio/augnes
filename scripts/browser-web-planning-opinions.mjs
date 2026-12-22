// --opinions runs through the same bounded browser, Worker and D1 owner.
// The two fixture logins and all the reported speakers are synthetic.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { headBinding, selectedWorkSourceInput } from '../apps/web_planning/src/contract.ts';
import { projectSession, projectOk as ok, projectInput } from './web-planning-project-checks.mjs';

export async function checkOpinions({local,page,navigate,wait,settled}){
  const make=async actor=>ok(await projectSession(local,actor),'/api/projects',projectInput(actor));
  const {project,saved}=await make('A'),peer=await make('B');
  const route=s=>'/api/work/'+saved.work_id+'/'+s;
  const owner=await projectSession(local,'A',project);
  const history=async()=> (await ok(owner,route('history'))).revisions;
  const pin=(r,role)=>({role,pin:r.fingerprint,note:r.sources[0].source_ref});
  let nonce=0;
  function note(kind,text,basis=[],outcome,voice='My statement',change){
    return {source:'augnes.chronicle.v5|'+kind+'|North',observed_at:null,
      label:'Unclassified / needs review',provenance:'user_declaration',
      text:JSON.stringify({text,basis,occurrence:(++nonce).toString(16).padStart(24,'0'),voice,change,outcome})};
  }
  const draft=notes=>({notes,definition:saved.definition,files:[],material_edits:notes.map(()=>({adapts:null,dependencies:[]}))});
  const prepare=async(base,notes,definition=base.definition)=>{
    const body={...draft(notes),definition};
    const {ticket}=await ok(owner,route('ticket'),{...body,expected:headBinding(base)});
    return {...body,ticket};
  };
  const save=async(base,...notes)=>(await ok(owner,route('save'),await prepare(base,notes))).saved;
  const f=await save(saved,note('Forecast','One complete ride by noon.'));
  const forecast=pin(f,'Forecast addressed');
  const r=await save(f,note('Result','Car moved.',[forecast],undefined,'Self-report'));
  const report=pin(r,'Report checked'),proof=pin(r,'Evidence examined');
  const v4=await save(r,note('Assessment','Saw departure.',[forecast,proof],'Match'),
    note('Result check','Read my log.',[forecast,report],'Supports report','Self-report'));
  const v5=await save(v4,note('Assessment','No return.',[forecast,proof],'Mismatch'),
    note('Result check','Different gate.',[forecast,report],'Disputes report'));
  const statement=(rev,kind)=>rev.sources.find(s=>s.compatibility_source_ref.external_id.includes('|'+kind+'|')).source_ref;

  let c;
  const selector=(css,label='')=>'[...document.querySelectorAll('+JSON.stringify(css)+')].find(b=>b.textContent.includes('+JSON.stringify(label)+'))';
  async function expect(expr,what){
    try{await wait(()=>c.eval('Boolean('+expr+')'),what);}
    catch(error){
      console.error(what,await c.eval("document.querySelector('.ch-outlook-editor')?.innerText.slice(-440)||document.querySelector('.ch-outlook')?.innerText.slice(0,440)||document.body.innerText.slice(0,250)"));
      throw error;
    }
  }
  async function click(css,label=''){
    const el=selector(css,label);
    await expect(el,css+' '+label);
    await c.eval(el+'.click()');
  }
  async function open(){
    await click('#open-chronicle');
    await click('.ch-views button','Outlook');
    await expect(selector('.ch-outlook'),'outlook');
  }
  async function fresh(revision,guest=false){
    c=await page(guest?local.env.LOCAL_PARTICIPANT_SESSION:local.env.LOCAL_SESSION);
    if(revision%2||revision===14)await c.send('Emulation.setDeviceMetricsOverride',{width:revision===14?390:320,height:720,deviceScaleFactor:1,mobile:true});
    await navigate(c,local.origin+'/?project='+(guest?peer.project:project).project_id);
    await loaded(revision);
    await open();
  }
  async function loaded(revision){
    await expect("document.getElementById('saved-label')?.textContent.startsWith('Saved revision "+revision+" ')",'saved '+revision);
    await settled(c);
  }
  async function inspect(){
    await click('#chronicle-actions button','Agent view');
    await expect(selector('.ch-agent pre'),'agent');
    const data=await c.eval("JSON.parse(document.querySelector('.ch-agent pre').textContent)");
    await click('#chronicle-actions button','Agent view');
    await expect('!'+selector('.ch-agent pre'),'agent closed');
    return data;
  }
  // Exercise the served Handoff module with the same private fixture as
  // Outlook. Inspect the plain text without changing the machine clipboard.
  async function handoff(){
    await click('.ch-brief-open');
    await expect(selector('.ch-brief h2:focus'),'handoff opened');
    await click('#chronicle-actions button','Agent view');
    await expect(selector('.ch-brief .ch-page-agent[open] pre'),'handoff agent');
    const data=await c.eval("JSON.parse(document.querySelector('.ch-brief .ch-page-agent pre').textContent)");
    const text=await c.eval("document.querySelector('.ch-brief-plain pre').textContent");
    const items=await c.eval("Array.from(document.querySelectorAll('.ch-brief-item'),e=>e.textContent)");
    assert.equal(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth+1"),true);
    let index=0;
    for(const section of data.sections)for(const row of section.rows){
      const item=items[index++];
      for(const part of [row.label,row.text,...(row.detail||[])])assert(text.includes(part)&&item.includes(part));
      for(const link of row.refs){
        const source=data.sources[link.index-1];
        assert(item.includes(link.role+' ['+link.index+']')&&text.includes(source.ref.fingerprint));
        if(source.source_ref)assert(text.includes(source.source_ref));
      }
    }
    return data;
  }
  const choose=async()=>{
    await click('.ch-forecast-filters button','All');
    await expect(selector('.ch-forecast-filters button[aria-pressed=true]','All'),'all forecasts');
    await click('.ch-forecast-row','One complete ride');
    await expect(selector('.ch-forecast-detail','One complete ride'),'forecast');
  };
  const line=id=>'.ch-forecast-entry[data-statement="'+id+'"]';
  async function compare(){
    const {outlook,review}=await inspect(),s=outlook.selected;
    assert.equal(review.outcome,'unverified');
    assert.equal(outlook.verification,'independent_verification_unknown');
    assert.equal(await c.eval("document.querySelector('.ch-forecast-detail .ch-outlook-status').textContent"),s.status);
    assert.equal(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth+1"),true);
    await click('.ch-forecast-linked');
    await expect(selector('.ch-forecast-updates h4:focus'),'visible linked records');
    for(const entry of s.responses.filter(x=>x.position)){
      const item=selector(line(entry.statement));
      assert.equal(await c.eval(item+'.dataset.standing'),entry.position.status);
      assert((await c.eval(item+'.innerText')).includes(entry.text));
      assert.equal(await c.eval('!!'+item+'.querySelector("[data-action=Revises]")'),entry.position.can_update);
      assert.equal(await c.eval('!!'+item+'.querySelector("[data-action=Rebuts]")'),entry.position.can_rebut);
    }
    return s;
  }
  async function stage(id,action,values,blocked){
    const edit=action!=='Rebuts';
    const form='.ch-outlook-editor';
    if(edit)await click(line(id)+' summary','Change my');
    await click(line(id)+' [data-action="'+action+'"]');
    await expect(selector(form),'editor');
    if(edit){
      assert.equal(await c.eval("document.querySelector('.ch-outlook-editor [name=confirm]').checked"),false);
      assert.equal(await c.eval("document.querySelector('.ch-outlook-editor').checkValidity()"),false);
      await click(form+' [name=confirm]');
    }
    for(const [k,value] of Object.entries(values)){
      const field=selector(form+(k==='evidence'?' .ch-basis-edit select':' [name="'+k+'"]'));
      await c.eval('(()=>{const el='+field+';el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event("input",{bubbles:true}))})()');
    }
    if(await c.eval('!!'+selector(form+' .ch-omit'))){
      await click(form+' .ch-omit summary');
      await c.eval("document.querySelectorAll('.ch-omit input').forEach(e=>e.click())");
    }
    await click(form+' button','Check fit');
    await expect(selector(form+' [role=status]','Fits this selection'),'fit '+action);
    await click(form+' button','Add to Workspace draft');
    if(blocked){
      await expect(selector(form+' [role=alert]',blocked),'blocked '+action);
      await click(form+' button','Back to selection');
      await click('#chronicle-close');
    }else await expect("!$('work-chronicle').open&&dirty",'staged '+action);
  }
  // Let Back restore the old scroll position and capacity fill the notes
  // before checking what the reader can actually see in Workspace.
  async function reviewStaged(){
    await expect("!history.state?.augnesChronicle&&$('draft-capacity').dataset.state==='fits'",'staged capacity');
    const visible=css=>`(()=>{const r=document.querySelector(${JSON.stringify(css)})?.getBoundingClientRect();
      return r&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth})()`;
    const bar='#notes .note:last-child .note-draft';
    await expect(visible(bar)+'&&!!'+selector(bar+' strong:focus','unsaved'),'visible new note and review shortcut');
    const state="JSON.stringify([saved.fingerprint,dirty,draft()])",before=await c.eval(state);
    await click(bar+' button','Review changes & save');
    await expect(visible('#changes[open] summary:focus')+'&&'+visible('#save'),'visible review and Save');
    assert.equal(await c.eval(state),before,'review preserves the draft without saving');
  }
  async function persist(n){
    await click('#save');
    await loaded(n);
    return (await history()).at(-1);
  }
  await fresh(5);await choose();
  const before=await compare();
  assert.equal(before.status,'Conflicting evidence');
  assert.equal(before.current_count,2);
  assert.equal(before.current_check_count,2);
  assert.equal(before.reported_assessment,undefined);
  assert.deepEqual(before.current_checks.map(x=>x.outcome).sort(),['Disputes report','Supports report']);
  assert.match(await c.eval("document.querySelector('.ch-finding').innerText"),/Accounts differ/);
  const summary=await handoff();
  const row=summary.sections.find(s=>s.id==='forecasts').rows[0];
  assert(row.conflicting&&row.open&&row.current_assessments===2);
  for(const outcome of ['Mismatch','Match','Supports report','Disputes report'])assert(row.detail.some(t=>t.includes(outcome)));
  const first=row.refs.find(r=>r.role==='Forecast').index;
  assert.equal(summary.sources[first-1].ref.fingerprint,f.fingerprint);
  const source='.ch-brief-source[data-index="'+first+'"]';
  // Each expanded reader scrolls independently of the dialog.
  await click('.ch-brief-plain summary');
  const readers="Array.from(document.querySelectorAll('.ch-brief details[open] pre'),p=>p.scrollTop)";
  await c.eval("document.querySelectorAll('.ch-brief pre').forEach((p,i)=>p.scrollTop=140+i*20)");
  const offsets=await c.eval(readers);
  assert.equal(offsets.length,2);
  assert(offsets.every(offset=>offset>0));
  await c.eval(selector(source)+'.scrollIntoView({block:"center"})');
  const scroll=await c.eval("$('work-chronicle').scrollTop");
  await click(source);
  await expect('document.activeElement?.dataset.statement==='+JSON.stringify(f.sources[0].source_ref),'forecast source');
  await click('.ch-back','Back to handoff');
  await expect(selector(source+':focus'),'restore handoff source');
  assert(Math.abs(await c.eval("$('work-chronicle').scrollTop")-scroll)<=1);
  assert.deepEqual(await c.eval(readers),offsets,'restore both handoff readers');
  assert.deepEqual(await c.eval("JSON.parse(document.querySelector('.ch-brief .ch-page-agent[open] pre').textContent)"),summary);
  await click('.ch-brief .ch-panel-title button','Close');
  await expect(selector('.ch-brief-open:focus'),'handoff trigger');
  assert.deepEqual((await inspect()).outlook.selected,before);
  await stage(statement(v5,'Assessment'),'Revises',{source:'Renamed',outcome:'Match',text:'Return confirmed.',
    why:'Found the return entry.',evidence:'Evidence examined'});
  await reviewStaged();
  await open();await choose();
  await click('.ch-forecast-linked');
  await stage(statement(v5,'Assessment'),'Withdraws',{text:'One more change to the same statement.'},
    'already has a change');
  const v6=await persist(6);
  const revised=JSON.parse(v6.sources[0].bounded_summary);
  assert.deepEqual(revised.basis,[forecast,{role:'Revises',pin:v5.fingerprint,note:statement(v5,'Assessment')},proof]);
  assert.equal(revised.change.expected,v5.fingerprint);
  await fresh(6);await choose();
  const after=await compare();
  assert.equal(after.reported_assessment,'Match');
  assert.equal(after.current_count,2);
  assert.equal(after.conflicting,true); // The dispute is still current.
  assert.equal(after.responses.find(x=>x.source==='Renamed').change_reason,revised.change.why);
  await stage(statement(v5,'Result check'),'Replaces',{source:'Renamed',outcome:'Supports report',text:'Right gate.',
    why:'Compared the gate ID.'});
  const v7=await persist(7);
  assert.deepEqual(JSON.parse(v7.sources[0].bounded_summary).basis,[forecast,report,
    {role:'Replaces',pin:v5.fingerprint,note:statement(v5,'Result check')}]);
  await open();await choose();
  const agreed=await compare();
  assert(!agreed.conflicting&&agreed.current_check_count===2);
  await stage(statement(v7,'Result check'),'Withdraws',{text:'No longer have the log.'});
  const v8=await persist(8);
  assert.deepEqual(JSON.parse(v8.sources[0].bounded_summary).basis,[forecast,report,pin(v7,'Withdraws'),
    {role:'Original statement',pin:v5.fingerprint,note:statement(v5,'Result check')}]);
  await fresh(8);await choose();
  const withdrawn=await compare();
  assert.equal(withdrawn.current_check_count,1);
  assert.equal(withdrawn.recent_check.voice,'Self-report');
  await stage(statement(v6,'Assessment'),'Rebuts',{source:'Renamed',voice:'Successor',
    text:'I have not seen the log.',outcome:'Insufficient observations'});
  const v9=await persist(9);
  await open();await choose();
  const rebuttal=await compare();
  assert.equal(rebuttal.current_count,3);
  assert.equal(rebuttal.responses[0].position.rebuts.statement,v6.sources[0].source_ref);
  assert.equal(rebuttal.responses[0].voice,'Successor');
  assert(rebuttal.conflicting);
  await click('.ch-forecast-filters button','To review');
  assert.match(await c.eval("document.querySelector('.ch-forecast-row').innerText"),/3 current assessments · 1 current check\b/);
  await click('.ch-forecast-freeze');
  assert.doesNotMatch(JSON.stringify(await inspect()),/Renamed|No return|Return confirmed|Found the return/);
  assert.equal(await c.eval("document.querySelectorAll('.ch-outlook-write').length"),0);
  const frozen=await handoff();
  assert(!frozen.latest);
  assert.doesNotMatch(JSON.stringify(frozen),/Renamed|No return|Return confirmed|Found the return/);
  await click('#chronicle-close');

  // A pending withdrawal was composed at v9. Reviewing a later base
  // for other edits cannot re-confirm its original predecessor.
  await open();await choose();
  await click('.ch-forecast-linked');
  await stage(statement(v9,'Assessment'),'Withdraws',{text:'Draft from before the conflict.'});

  // Two prepared edits compete for the same parent. The serialization
  // order can vary. A replay must return the single sealed revision.
  const change=why=>({expected:v9.fingerprint,confirm:'my-statement',why});
  const proposals=['East','West'].map(side=>note('Assessment',side,[forecast,pin(v9,'Revises')],
    'Cannot assess','Successor',change('Reviewed the '+side+' exit.')));
  const requests=await Promise.all(proposals.map(item=>prepare(v9,[item])));
  const results=await Promise.all(requests.map(body=>owner.request(route('save'),body)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const won=results.findIndex(r=>r.status===200),winner=results[won].data.saved;
  assert.equal(winner.revision,10);
  assert.deepEqual((await ok(owner,route('save'),requests[won])).saved,winner);
  assert.equal((await owner.request(route('save'),{...requests[won],notes:[proposals[1-won]]})).status,409);
  assert.equal((await history()).length,10);
  await click('#save');await settled(c);
  await expect("$('review-latest').checkVisibility()",'stale draft');
  await click('#review-latest');await settled(c);
  await click('#rebase-draft');
  assert.equal(await c.eval('saved.fingerprint'),winner.fingerprint);
  await click('#save');await settled(c);
  assert.match(await c.eval("$('status').textContent"),/Nothing was saved/);
  assert(await c.eval("dirty&&draft().notes.some(n=>n.text.includes('Draft from before the conflict.'))"));
  assert.equal((await history()).length,10);
  // An older client can carry, or even resubmit, a stale draft with a
  // fresh ticket. This saves its words without applying another change.
  const replay=await save(winner,proposals[1-won]);
  const retained=replay.sources.map(selectedWorkSourceInput);
  const same=await ok(owner,route('save'),await prepare(replay,retained));
  assert(same.noop);
  assert.deepEqual(same.saved,replay);
  const carry=(await ok(owner,route('save'),await prepare(replay,retained,
    {...replay.definition,success_criteria:['Verify the last departure.']}))).saved;
  assert.equal(carry.revision,12);
  assert.deepEqual(carry.sources,replay.sources);
  await fresh(12);await choose();
  const raced=await compare();
  assert.equal(raced.current_count,3);
  assert(raced.responses.some(e=>e.current&&e.statement===winner.sources[0].source_ref));
  assert(raced.responses.some(e=>e.position?.status==='unapplied'&&e.statement===replay.sources[0].source_ref));
  assert(!raced.responses.some(e=>e.ref.revision===12));
  const revisions=await history();
  assert.deepEqual(revisions.slice(0,9),[saved,f,r,v4,v5,v6,v7,v8,v9]);
  assert.deepEqual((await ok(owner,route('export'))).revisions,revisions);

  // The entire representation including all pins shares the old bounds.
  const budget=async notes=>owner.request(route('ticket'),{...draft(notes),expected:headBinding(carry)});
  const boundary=note('Forecast','x');
  boundary.text=boundary.text.replace('"x"','"'+('얘'.repeat(2001-boundary.text.length))+'"');
  assert.equal([...boundary.text].length,2000);
  assert.equal((await budget([boundary])).status,200);
  assert.equal((await budget([{...boundary,text:boundary.text.replace('얘','얘얘')}])).status,422);
  const many=await budget([boundary,{...boundary,source:boundary.source+' 2'}]);
  assert.equal(many.status,422);
  assert.match(many.raw,/selected_source_context_budget_exceeded/);
  assert.equal((await budget(Array.from({length:9},()=>note('Forecast','Small')))).status,422);
  assert.deepEqual(await history(),revisions);

  async function share(limit){
    const {id}=await ok(owner,route('continuation/create'),{grant_id:randomUUID(),expected:headBinding(carry),
      recipient:local.env.LOCAL_PARTICIPANT_LOGIN,obligation:'Check the gate.',expires:Date.now()+3600000,
      max_updates:limit,confirm:'share-this-work-history'});
    const session=await projectSession(local,'B',project,'/continue/'+id);
    return {id,session,url:'/api/continuation/'+id+'/save'};
  }
  const revoke=grant=>ok(owner,route('continuation/revoke'),{grant_id:grant.id});
  const body={request_key:randomUUID(),expected:headBinding(carry),report:'The gate closes.',next_action:'Verify access.'};
  const reader=await share(0);
  assert.equal((await reader.session.request(reader.url,body)).status,403);
  async function readShared(role){
    await fresh(1,true);
    assert.equal((await inspect()).outlook.counts.all,0);
    await click('#chronicle-actions button','Projects');
    await click('.ch-tabs button','Shared with me');
    await click('.ch-option input:enabled');
    await expect(selector('.ch-chosen',saved.definition.goal),'pending share');
    await click('.ch-panel-title button.primary:enabled','Show timeline');
    await expect("document.querySelectorAll('.ch-row-name').length===2",'shared timeline');
    if(!await c.eval("!!document.querySelector('.ch-outlook')"))await click('.ch-views button','Outlook');
    await choose();
    assert((await inspect()).scope.some(row=>row.role===role));
    return compare();
  }
  const shared=await readShared('shared_reader');
  assert.equal(shared.status,raced.status);
  assert(!shared.can_revise&&shared.position.can_rebut);
  assert(!shared.responses.some(e=>e.position?.can_update));
  const granted=await handoff();
  assert.equal(granted.works,2);
  assert(granted.sources.some(s=>s.ref.fingerprint===f.fingerprint));
  const looking=c;
  await readShared('shared_reader');
  await stage(statement(winner,'Assessment'),'Rebuts',{voice:'My statement',source:'North',
    outcome:'Cannot assess',text:'Rebuttal drafted during shared access.'});
  const composing=c;
  await revoke(reader);
  c=looking;
  await c.eval("window.dispatchEvent(new Event('focus'))");
  await expect("$('chronicle-content').textContent.includes('access changed')",'revocation');
  assert.equal(await c.eval("document.querySelector('.ch-brief,.ch-brief-copy')===null"),true);
  assert(!(await c.eval("$('work-chronicle').outerHTML")).includes(f.fingerprint));
  assert.doesNotMatch(await c.eval("$('chronicle-content').textContent"),/Gate|Renamed|Return confirmed|One complete ride/);
  c=composing;
  await click('#save');await settled(c);
  const guest=await projectSession(local,'B',peer.project);
  assert.deepEqual((await ok(guest,'/api/work/'+peer.saved.work_id+'/history')).revisions,[peer.saved]);
  assert.deepEqual(await history(),revisions);
  // A contributor signs a separate report. That sign-in is neither
  // authorship of the selected notes nor a grant to modify them.
  const contributor=await share(1);
  const limited=await readShared('shared_contributor');
  assert(!limited.can_revise&&!limited.responses.some(e=>e.position?.can_update));
  assert.notEqual((await contributor.session.request(contributor.url,{...body,notes:[proposals[0]]})).status,200);
  await click('#chronicle-close');
  const {saved:continued}=await ok(contributor.session,contributor.url,body);
  assert.deepEqual(continued.sources,carry.sources);
  assert.deepEqual((await ok(contributor.session,contributor.url,body)).saved,continued);
  const extra=await contributor.session.request(contributor.url,{...body,request_key:randomUUID(),expected:headBinding(continued)});
  assert.equal(extra.status,409);
  assert.match(extra.raw,/continuation_limit_reached/);
  await fresh(13);
  const signed=await inspect();
  assert.equal(signed.attribution.successor_authentication,'local_fixture_email');
  assert.equal(signed.attribution.successor,continued.continuation.principal_ref);
  assert.equal(signed.statements.length,0);
  await choose();
  const unchanged=await compare();
  assert.equal(unchanged.status,raced.status);
  assert(unchanged.positions.every(p=>p.actor==='unverified'));
  assert.deepEqual(await history(),[...revisions,continued]);
  await revoke(contributor);
  // Use the same private Worker, browser and D1 owner for a bounded v6
  // round trip. The report and the challenge must survive as separate facts.
  await click('#chronicle-close');
  const fixture={...draft([]),files:['method.txt','new-input.csv','output.csv','audit.txt'].map(name=>({
    name,role:'source',data:Buffer.from('fixture '+name).toString('base64')}))};
  const {ticket}=await ok(owner,route('ticket'),{...fixture,expected:headBinding(continued)});
  const {saved:materials}=await ok(owner,route('save'),{...fixture,ticket});
  await fresh(14);
  await click('.ch-views button','Capability');
  await click('.ch-new-trial');
  const editor='.ch-decision-editor form';
  const workKey=materials.project_id+'/'+materials.work_id;
  const file=name=>'file:'+materials.files.findIndex(item=>item.name===name);
  const chooseFile=(key,name)=>({[key+'Work']:workKey,[key+'Rev']:materials.fingerprint,[key+'Item']:file(name)});
  const input=async (name,value)=>{
    const control=selector(editor+' [data-trial="'+name+'"]');
    await expect(control,'trial '+name);
    await c.eval('(()=>{const e='+control+';e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("input",{bubbles:true}))})()');
  };
  for(const [name,value] of Object.entries({
    material:'Method',originalItem:file('method.txt'),conditions:'Only tested in daylight.',
    ...chooseFile('task','new-input.csv'),input:'Different input',text:'Inspect a new exit.',environment:'Evening',
    outcome:'Succeeded',account:'Self-report',performer:'Successor',actor:'North',assistance:'No assistance',
    result:'Found an exit.',...chooseFile('output','output.csv'),finding:'Disputes result',
    checker:'North',check:'Exit was closed.',...chooseFile('proof','audit.txt'),limits:'One gate.',source:'North'
  }))await input(name,value);
  await input('outcome','Not tested');
  assert(await c.eval(selector(editor+' [data-trial="actor"]')+'.matches(":disabled")'));
  await input('outcome','Succeeded');
  await click(editor+' button','Check fit');
  await expect(selector(editor+' [role=status]','Fits this selection'),'trial fits');
  await click(editor+' button','Add to Workspace draft');
  await expect("!$('work-chronicle').open&&dirty",'trial staged');
  assert(await c.eval('!!'+selector('#notes .record-note strong','Succeeded · Disputes result')));
  await reviewStaged();
  const trialSave=await persist(15);
  assert.equal(trialSave.sources[0].compatibility_source_ref.external_id,'augnes.chronicle.v6|Trial|North');
  await fresh(15);
  await click('.ch-views button','Capability');
  await expect(selector('.ch-trial','Disputes result'),'trial challenge');
  const visible=await inspect();
  assert.equal(visible.capability.trial_count,1);
  assert.equal(visible.trials[0].trial.identity,'unverified');
  assert.equal(visible.trials[0].trial.finding,'Disputes result');
  assert.deepEqual(visible.trials[0].basis.map(x=>x.file.name),['method.txt','new-input.csv','output.csv','audit.txt']);
  assert(await c.eval("$('work-chronicle').scrollWidth<=$('work-chronicle').clientWidth+1"));
  const outputLink=selector('.ch-claim .ch-go','output.csv');
  await c.eval(outputLink+'.focus()');
  await click('.ch-claim .ch-go','output.csv');
  await expect(selector('.ch-trial-files[open] details[open] summary:focus','output.csv'),'exact output file');
  await click('.ch-back');
  await expect(selector('.ch-claim .ch-go:focus','output.csv'),'trial source return');
  assert.deepEqual((await inspect()).trials,visible.trials);
  await click('.ch-views button','Progress');
  await expect(selector('.ch-claim-title .ch-code','Succeeded · Disputes result'),'paired trial outcome');
  await c.eval(selector('.ch-rail .ch-go','new-input.csv')+'.focus()');
  await click('.ch-rail .ch-go','new-input.csv');
  await expect(selector('.ch-trial-files[open] details[open] summary:focus','new-input.csv'),'input file from Progress');
  await click('.ch-back');
  await expect(selector('.ch-rail .ch-go:focus','new-input.csv'),'Progress source return');
  assert(await c.eval('!!'+selector('.ch-views [aria-pressed=true]','Progress')));
  // The role is chosen after leaving the report. Keep its contrary check
  // attached to the exact statement, never to the whole save.
  await click('.ch-pick','Choose · North');
  await click('.ch-show-picks');
  const paired='Succeeded · Disputes result';
  assert((await c.eval("document.querySelector('.ch-picked .ch-basis-edit').innerText")).includes(paired));
  await click('.ch-picked button','Back to selection');
  await click('.ch-write');
  const basis=await c.eval("document.querySelector('.ch-decision-editor .ch-basis-edit').innerText");
  assert(basis.includes(paired)&&basis.includes('Independent reproduction unverified'));
  await click(editor+' button','Back to selection');
  await click('.ch-reset-picks');
  await click('.ch-rail summary','Choose the whole revision instead');
  await click('.ch-pick','Choose · Whole revision');
  await click('.ch-write');
  assert(!(await c.eval("document.querySelector('.ch-decision-editor .ch-basis-edit').innerText")).includes(paired));
  assert.equal((await history()).length,15);
  console.log(JSON.stringify({chronicle_trial:'pass',synthetic:true,linked_files:4,disputed:true,returned:true,statement_citation:true}));
  console.log(JSON.stringify({chronicle_opinions:['same label, distinct assessments and checks','declared rename, replacement, withdrawal, rebuttal',
    'history, queue, Agent view, 320px, cutoff, fresh session','competing drafts, stale rebase, concurrent tickets, replay, stale re-ticket and carry',
    'export, character, byte and selection bounds','shared read and revocation','one-update contributor and sign-in scope'],
    synthetic:true,deciding_evidence:false}));
}
