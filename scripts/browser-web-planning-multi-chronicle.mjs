// Run the existing isolated project browser harness with --chronicle.
// The earlier two-principal journey is followed by a fresh, disposable D1.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { forestFestival } from './web-planning-chronicle-fixture.mjs';
import { projectOk } from './web-planning-project-checks.mjs';

const endpoint='/api/project/chronicle';
const pointer=(r,grant_id=null)=>({project_id:r.project_id,grant_id,
  ref:{work_id:r.work_id,revision:r.revision,fingerprint:r.fingerprint}});
async function checkAdmission({owner,projects,records,other,grant_id}){
  const editor=owner.html.match(/name="editor-identity" content="([^"]+)"/)[1];
  const get=(query='',extra={})=>owner.request(endpoint+query,undefined,{'x-chronicle-editor':editor,...extra});
  const check=rows=>get('',{'x-chronicle-heads':JSON.stringify(rows)});
  const {route,access,crew,walk,bus,guest}=projects;
  const own=pointer(route.head),shared=pointer(guest.head,grant_id);
  const {data}=await get('?section=owned');
  assert(!JSON.stringify(data).includes(guest.project.project_id));
  assert.equal(data.items.filter(item=>item.ref).length,5);
  assert.equal((await get('?project='+route.project.project_id)).data.items.length,2);
  assert.equal((await get('?project='+guest.project.project_id)).status,409);
  const grants=await get('?section=shared');
  assert.deepEqual(grants.data.items.map(x=>x.role),['shared_reader']);
  assert(!grants.raw.includes(guest.project.name));
  assert.equal((await get('?section=owned',{'x-chronicle-editor':'old'})).status,403);
  assert.equal((await get('?section=requests')).status,422);
  assert.equal((await get('?section=owned&section=shared')).status,422);
  assert.equal((await check([own,pointer(guest.head)])).status,409);
  assert.equal((await check([own,{...shared,ref:pointer(other).ref}])).status,409);
  assert.equal((await check([pointer(records.R06)])).status,409);
  assert.equal((await check([own,own])).status,422);
  const rows=[own,...[access,crew,walk,bus].map(v=>pointer(v.head)),shared];
  const allowed=await check(rows);
  assert.equal(allowed.status,200);
  assert(allowed.data.expires_in_ms>0);
  assert.equal((await check([...rows,pointer(other)])).status,422);
  return async()=>{assert.equal((await check(rows)).status,409);};
}

export async function checkFestivalChronicle({local,page,navigate,wait,settled,set}){
  const fixture=await forestFestival(local);
  const {projects,records,other,revoke}=fixture;
  const verifyRevoked=await checkAdmission(fixture);
  const work=projects.route.head;
  let c=await page(local.env.LOCAL_SESSION);
  const requests=[];
  c.handlers.push(({method,params})=>{
    if(method==='Network.requestWillBeSent'&&params.request.url.startsWith(local.origin+'/api/'))
      requests.push({method:params.request.method,path:new URL(params.request.url).pathname});
  });
  await navigate(c,local.origin+'/?project='+work.project_id);
  await wait(()=>c.eval("!!document.getElementById('saved-label')?.textContent.startsWith('Saved revision 5 ')"),'work restored');
  await settled(c);
  const one=selector=>'document.querySelector('+JSON.stringify('#work-chronicle '+selector)+')';
  const all=selector=>'[...document.querySelectorAll('+JSON.stringify('#work-chronicle '+selector)+')]';
  const exists=(selector,label=selector)=>wait(()=>c.eval('!!'+one(selector)),label);
  const click=selector=>c.eval(one(selector)+'.click()');
  const byText=async(selector,term)=>{
    const found=all(selector)+'.find(el=>el.textContent.includes('+JSON.stringify(term)+'))';
    await wait(()=>c.eval('!!'+found),term);
    await c.eval(found+'.click()');
  };
  const change=(selector,value,event='change')=>c.eval('(()=>{const e='+one(selector)+';e.value='+JSON.stringify(value)+
    ';e.dispatchEvent(new Event('+JSON.stringify(event)+',{bubbles:true}))})()');
  const date=value=>change('.ch-modes input',value);
  const text=()=>c.eval("$('work-chronicle').outerHTML");
  const snapshot=()=>c.eval("JSON.parse(document.querySelector('.ch-agent pre').textContent)");
  const selected=async id=>assert.equal((await snapshot()).selected.fingerprint,records[id].fingerprint);
  const choose=async()=>{
    await byText('#chronicle-actions button','Projects');
    await exists('.ch-option');
  };
  const open=async()=>{
    await c.eval("$('open-chronicle').click()");
    await exists('.ch-plot .ch-cell');
  };
  const apply=async count=>{
    await exists('.ch-panel-title button.primary:enabled');
    await byText('.ch-panel-title button','Show timeline');
    await wait(()=>c.eval(all('.ch-row-name')+'.length==='+count+'&&document.querySelector(".ch-stage")?.hidden===false'),'work selection');
  };
  const agent=()=>byText('#chronicle-actions button','Agent view');
  const quick=async term=>{
    await byText('#chronicle-actions button','Quick nav');
    await change('input[type=search]',term,'input');
  };
  const input='Keep the field kit in this unsaved draft';
  await set(c,'goal',input);
  const editorEpoch=await c.eval('inputEpoch');
  const start=requests.length;
  await open();
  // The first two route revisions share an instant. A save-order ceiling
  // must survive the transition to dates, even at the earliest instant.
  await click('[data-tick="1"]');await agent();
  await click('.ch-switch');
  assert.equal((await snapshot()).through.revision,1);
  assert.equal((await snapshot()).position.revision,1);
  assert(!(await text()).includes(records.J05.fingerprint));
  await click('.ch-switch');await click('.ch-switch');
  await date('2026-10-04');
  assert.equal((await snapshot()).selected,null);
  assert(await c.eval(one('.ch-switch')+'.disabled'));
  await byText('.ch-time button','Latest');await selected('R13');
  await agent();await choose();
  for(const p of ['walk','bus','access','crew'])await byText('.ch-option label',projects[p].project.name);
  await apply(5);
  await quick('R09');
  await byText('.ch-results button','The north lift stopped');
  for(const id of ['A09','B09','W09','F09'])await wait(()=>c.eval(one('.ch-responses')+'.innerText.includes("'+id+'")'),'team response '+id);
  await byText('.ch-responses button','Show more');
  await c.eval(one('.ch-responses .ch-go:last-child')+'.focus()');
  await click('.ch-responses .ch-go:last-child');await click('.ch-back');
  assert.equal(await c.eval(all('.ch-responses .ch-go')+'.length'),5);
  assert(await c.eval(one('.ch-responses .ch-go:last-child')+'===document.activeElement'));
  await agent();
  await selected('R09');
  assert.equal((await snapshot()).inter_work_order,'unknown_at_same_time');
  assert.equal((await snapshot()).uses.length,5);
  for(const lens of ['Lineage','Outlook','Capability','Progress']){
    await byText('.ch-views button',lens);
    assert.equal((await snapshot()).perspective,lens);
    await selected('R09');
  }
  await byText('.ch-tabs button','Direct links');
  assert.equal(await c.eval(all('.ch-calendar button.ch-cell')+'.length'),7);
  await byText('.ch-tabs button','Overview');
  for(const [p,id,answer] of [['access','A09','Withdraw the north'],['crew','F09','Look for a new information desk']]){
    await change('.ch-tabs select',projects[p].project.project_id);
    await selected('R09');
    assert.deepEqual((await snapshot()).uses.map(edge=>edge.ref.fingerprint),[records[id].fingerprint]);
    await byText('.ch-rail .ch-go',answer);
    await selected(id);
    assert((await snapshot()).references.some(edge=>edge.ref.fingerprint===records.R09.fingerprint));
    await byText('.ch-views button','Lineage');
    await byText('.ch-article .ch-go','R09');
    await selected('R09');
    await click('.ch-back');
    await selected(id);
    assert.equal((await snapshot()).focus_project,projects[p].project.project_id);
    await click('.ch-back');
    await selected('R09');
  }
  await byText('.ch-tabs button','Overview');
  await date('2026-10-08');
  await selected('R06');
  let view=await snapshot();
  assert.equal(view.scope.length,5);
  assert.equal(view.uses.length,4);
  assert(view.conditions.criteria.includes('North gate requires a working lift'));
  const noFuture=async()=>{
    const html=await text();
    assert.doesNotMatch(html,/R09|Withdraw the north|service interruption|The north lift stopped|south route passed|new information desk/);
    assert(!html.includes(records.R09.fingerprint));
  };
  await noFuture();
  await quick('R09');
  assert.equal(await c.eval(all('.ch-results button')+'.length'),0);
  await noFuture();
  await byText('.ch-panel-title button','Close');
  await byText('.ch-modes button','Look back');
  view=await snapshot();
  assert.deepEqual(view.later_reports.map(s=>[s.source,s.occurred_on,s.observed_at,s.recorded_at.slice(0,10)]),
    [['R09','2026-10-08',null,'2026-10-09']]);
  assert.doesNotMatch(await text(),/Withdraw the north|south route passed|new information desk/);
  await byText('.ch-report button','Go to receipt');
  await selected('R09');
  assert.equal((await snapshot()).uses.length,4);
  assert((await snapshot()).scope.some(row=>row.last_judgment?.direct_review?.ref.fingerprint===records.A09.fingerprint));
  await click('.ch-back');await selected('R06');
  assert.equal((await snapshot()).position.mode,'later_observations');
  await byText('.ch-modes button','As recorded');
  await noFuture();
  await date('2026-09-26');
  assert.equal((await snapshot()).selected,null);await noFuture();
  await byText('.ch-time button','Latest');await selected('R13');
  assert.match(await text(),/North lift restoration is unconfirmed/);
  assert(!requests.slice(start).some(r=>r.method!=='GET'&&!r.path.endsWith('/capacity')));
  assert.equal(requests.slice(start).filter(r=>r.path.endsWith('/history')).length,5);
  // Simulate tab visibility in headless Chromium. The new reads and the
  // permission changes below use the actual local Worker and D1.
  const visibility=(client,hidden)=>client.eval(`(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:${hidden}});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  })()`);
  await date('2026-10-08');await selected('R06');
  await byText('.ch-views button','Lineage');
  const beforeLeaving=await snapshot();
  await visibility(c,true);
  assert.doesNotMatch(await text(),/Trail map|R06|R09|ch-agent|Access map/);
  assert.doesNotMatch(await c.eval('JSON.stringify(chronicleReturn)'),/Trail map|R06|R09|Access map|step-free|Joint route check/);
  await visibility(c,false);
  await exists('.ch-agent pre');
  assert.deepEqual(await snapshot(),beforeLeaving);
  await noFuture();
  assert.equal(requests.slice(start).filter(r=>r.path.endsWith('/history')).length,10);
  await byText('.ch-views button','Progress');
  await byText('.ch-time button','Latest');await selected('R13');
  await agent();
  // Crossing the two-column breakpoint can move the event below the
  // fold without a scroll. Its first visible shortcut must go down.
  await c.send('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  await c.eval("$('work-chronicle').scrollTop=0");
  await byText('.ch-views button','Progress');
  assert(await c.eval(one('.ch-views')+'.getBoundingClientRect().top<300'));
  await c.send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
  await c.eval('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
  assert.equal(await c.eval(one('.ch-flip')+'.textContent'),'Event ↓');
  await click('.ch-flip');
  assert.equal(await c.eval(one('.ch-flip')+'.textContent'),'Timeline ↑');
  assert(await c.eval("document.activeElement===document.querySelector('.ch-selected')"));
  await byText('.ch-views button','Lineage');
  assert(await c.eval(one('.ch-views')+'.getBoundingClientRect().top<300'));
  const compare=one('.ch-compare select');
  await c.eval(compare+'.scrollIntoView({block:"center"})');
  const before=await c.eval(compare+'.getBoundingClientRect().top');
  await change('.ch-compare select','3');
  assert(Math.abs((await c.eval(compare+'.getBoundingClientRect().top'))-before)<3);
  assert.match(await c.eval(one('.ch-diff')+'.textContent'),/working lift/);
  await byText('.ch-views button','Progress');
  await c.eval("$('work-chronicle').scrollTop=0");
  for(const scale of ['Year','Quarter','Month','Day','Event']){
    await change('.ch-periods select',scale);
    assert(await c.eval(`(()=>{
      const d=$('work-chronicle'),board=d.querySelector('.ch-calendar');
      const label=board.querySelector('.ch-row-name').getBoundingClientRect();
      const point=board.querySelector('.ch-cell[aria-pressed=true]').getBoundingClientRect();
      return d.scrollWidth<=d.clientWidth&&Math.abs(label.left-board.getBoundingClientRect().left)<2&&
        point.left>=label.right-1&&point.right<=board.getBoundingClientRect().right+1;
    })()`),scale);
  }
  assert(await c.eval(`(()=>{
    const board=document.querySelector('.ch-calendar'),first=board.querySelector('button.ch-cell');
    board.scrollLeft=board.scrollWidth;
    first.focus({preventScroll:true});
    return first.getBoundingClientRect().left>=board.querySelector('.ch-row-name').getBoundingClientRect().right-1;
  })()`));
  await click('.ch-calendar .ch-cell:has(.ch-count)');
  assert.equal(await c.eval(all('.ch-results button')+'.length'),2);
  await byText('.ch-panel-title button','Close');
  await choose();await byText('.ch-tabs button','This project');
  await byText('.ch-option label',other.definition.goal);await apply(6);
  for(const id of [other.work_id,work.work_id])assert((await c.eval(one('.ch-calendar')+'.innerText')).includes(id.slice(0,6)));
  await agent();
  assert((await snapshot()).uses.some(x=>x.role==='Reuse'&&x.ref.work_id===other.work_id));
  await agent();await choose();
  await byText('.ch-chosen button',projects.walk.project.name);
  await byText('.ch-tabs button','Shared with me');
  await byText('.ch-option label','Shared shift report');
  await apply(6);
  await agent();await exists('.ch-agent pre');
  assert((await snapshot()).scope.some(r=>r.role==='shared_reader'));
  assert.doesNotMatch(await text(),/Private operations log|Trail map/);
  // Four independent windows at one real, local revocation boundary.
  // A choice can already be visible before any shared history is applied.
  async function sharedWindow(apply){
    const client=await page(local.env.LOCAL_SESSION);
    await navigate(client,local.origin+'/?project='+work.project_id);
    const press=async expr=>{
      await wait(()=>client.eval('!!('+expr+')'),'ready '+expr);
      await client.eval('('+expr+').click()');
    };
    await press("document.querySelector('#open-chronicle:not([hidden])')");
    await press(one('#chronicle-actions button:nth-child(2)'));
    await press(all('.ch-tabs button')+".find(b=>b.textContent==='Shared with me')");
    await press(one('.ch-option input:enabled'));
    await wait(()=>client.eval("document.querySelector('.ch-chosen')?.textContent.includes('Shared shift report')"),'pending choice');
    if(apply){
      await press(one('.ch-panel-title button.primary:enabled'));
      await wait(()=>client.eval(all('.ch-row-name')+'.length===2'),'shared timeline');
      await press(one('#chronicle-actions button'));
      await wait(()=>client.eval("document.querySelector('.ch-results')?.textContent.includes('Shared shift report')"),'open search');
    }
    return client;
  }
  const searching=await sharedWindow(true),choosing=await sharedWindow(false),away=await sharedWindow(true);
  await away.eval(all('.ch-panel-title button')+".find(b=>b.textContent==='Close').click()");
  await wait(()=>away.eval("!document.querySelector('.ch-picker')"),'shared source selected');
  await visibility(away,true);
  assert.doesNotMatch(await away.eval("$('work-chronicle').outerHTML"),/Shared shift report|Private operations log/);
  // Hold just one genuine successful response, before application code sees
  // it. A foreground check after revocation must supersede that response.
  await c.eval(`(()=>{
    const original=window.fetch;
    window.fetch=async(...args)=>{
      const response=await original(...args);
      if(args[0]==='/api/project/chronicle'&&!window.releaseCheck){
        window.fetch=original;
        await new Promise(resolve=>{window.releaseCheck=resolve});
      }
      return response;
    };
  })()`);
  await byText('.ch-views button','Outlook');
  await wait(()=>c.eval("typeof window.releaseCheck==='function'"),'successful check in flight');
  await revoke();await verifyRevoked();
  await visibility(away,false);
  await wait(()=>away.eval("$('chronicle-content').textContent.includes('access changed')"),'revoked while away');
  await c.eval("window.dispatchEvent(new Event('focus'))");
  await choosing.eval("window.dispatchEvent(new Event('focus'))");
  await searching.eval("(()=>{const f=document.querySelector('.ch-picker input');f.value='Shared shift';f.dispatchEvent(new Event('input'));})()");
  await wait(()=>c.eval("$('chronicle-content').textContent.includes('access changed')"),'revoked selection removed');
  await c.eval('window.releaseCheck()');
  await wait(()=>searching.eval("$('chronicle-content').textContent.includes('access changed')"),'revoked search removed');
  for(const window of [choosing,searching,away])
    assert.doesNotMatch(await window.eval("$('work-chronicle').outerHTML"),/Shared shift report|Private operations log/);
  assert.doesNotMatch(await text(),/Shared shift report|R09|Shared with me|ch-agent|Trail map/);
  await click('#chronicle-close');
  assert.equal(await c.eval("$('goal').value"),input);
  assert.equal(await c.eval('inputEpoch'),editorEpoch);
  assert.equal(await c.eval("saved.fingerprint"),work.fingerprint);
  await open();
  await c.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_PARTICIPANT_SESSION,url:local.origin,httpOnly:true,sameSite:'Strict'});
  await c.eval("window.dispatchEvent(new Event('focus'))");
  await wait(()=>c.eval("accessLost&&!document.getElementById('work-chronicle')"),'old owner removed');
  assert(!(await c.eval('document.body.textContent')).includes(input));
  // Persist a scoped follow-up using the existing endpoint. Later versions
  // can supersede a question without displacing its original note binding.
  const ask=async(head,previous,question)=>projectOk(fixture.owner,'/api/work/'+other.work_id+'/continuation/question',{
    request_key:randomUUID(),expected:headBinding(head),follow_up:{basis:reference(other),source_ref:other.sources[0].source_ref,
      question,previous,conditions:{edition:'Evening survey',as_of:'2026-10-13',correction:null}}});
  const {saved:first}=await ask(other,null,'Who repeated the walk?');
  const source_ref=first.sources.find(s=>s.why_included==='Open question').source_ref;
  const {saved:second}=await ask(first,{...reference(first),source_ref},'Can the evening shift repeat it unaided?');
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,local.origin+'/?project='+work.project_id+'#work='+other.work_id);
  await wait(()=>c.eval("document.getElementById('saved-label')?.textContent.startsWith('Saved revision 3 ')"),'follow-up reopened');
  assert.equal(await c.eval('saved.fingerprint'),second.fingerprint);
  await open();await byText('.ch-views button','Outlook');
  assert.match(await c.eval(one('.ch-article')+'.innerText'),/Evening survey/);
  assert.doesNotMatch(await c.eval(one('.ch-article')+'.innerText'),/"basis"/);
  await byText('.ch-views button','Lineage');await agent();
  const answer=await snapshot();
  assert.deepEqual(answer.references.filter(e=>e.role.includes('question')||e.role==='Question basis').map(e=>e.note),
    [source_ref,other.sources[0].source_ref]);
  assert.equal(answer.follow_up_questions[0].ref.fingerprint,second.fingerprint);
  await click('[data-tick="2"]');
  assert.doesNotMatch(await text(),/repeat it unaided/);
  await click('#chronicle-close');

  // Start a real draft in the access project and cite R09 across projects.
  // The form only stages a note. Saving still uses the normal editor.
  const access=projects.access.head,url=local.origin+'/?project='+access.project_id;
  const savedAt=n=>wait(()=>c.eval("document.getElementById('saved-label')?.textContent.startsWith('Saved revision "+n+" ')"),'access map revision '+n);
  const includeRoute=async()=>{
    await open();await choose();
    await byText('.ch-option label',projects.route.project.name);
    await apply(2);
  };
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,url);await savedAt(access.revision);await settled(c);
  await set(c,'goal','Check the late shift before recommending a route');
  await includeRoute();
  await quick('R09');await byText('.ch-results button','The north lift stopped');
  await byText('.ch-rail button','Add to draft');
  assert.equal(await c.eval(one('.ch-compose select')+'.value'),'Citation');
  await change('.ch-compose select','Observation');
  await change('.ch-compose input[required]','Late shift');
  await change('.ch-compose input[type=date]','2026-10-10');
  await change('.ch-compose input[placeholder]','2026-10-10T23:07:00+09:00');
  await change('.ch-compose textarea','The light was off. Repair still needs confirmation.');
  await click('.ch-compose button[type=submit]');
  await wait(()=>c.eval("!$('work-chronicle').open&&!history.state?.augnesChronicle"),'return to draft');
  assert.equal(await c.eval("saved.fingerprint"),access.fingerprint);
  assert.equal(await c.eval("dirty&&$('goal').value"),'Check the late shift before recommending a route');
  await c.eval("$('save').click()");await savedAt(access.revision+1);await settled(c);
  await navigate(c,url);await savedAt(access.revision+1);await settled(c);
  await includeRoute();await agent();
  const authored=await snapshot();
  assert.equal(authored.references.find(link=>link.role==='Observation').ref.fingerprint,records.R09.fingerprint);
  const report=authored.sources.find(s=>s.source==='Late shift');
  assert.equal(report.occurred_on,'2026-10-10');
  assert.equal(Date.parse(report.observed_at),Date.parse('2026-10-10T14:07:00Z'));
  assert.equal(authored.recorded_at.slice(0,10),'2026-10-13');
  await click('#chronicle-close');
  console.log(JSON.stringify({festival_chronicle:'pass',works:6,forest_saves:24,grants:1,authored_citation:true,storage:'local D1',hosted_adoption:false}));
}
