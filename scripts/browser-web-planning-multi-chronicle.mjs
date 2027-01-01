// Run the existing isolated project browser harness with --chronicle.
// The earlier two-principal journey is followed by a fresh, disposable D1.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { forestFestival } from './web-planning-chronicle-fixture.mjs';
import { projectOk, projectSession } from './web-planning-project-checks.mjs';

const endpoint='/api/project/chronicle';
const pointer=(r,grant_id=null)=>({project_id:r.project_id,grant_id,
  ref:{work_id:r.work_id,revision:r.revision,fingerprint:r.fingerprint}});
async function checkAdmission({owner,projects,records,other,grant_id}){
  const editor=owner.html.match(/name="editor-identity" content="([^"]+)"/)[1];
  const get=(query='',extra={})=>owner.request(endpoint+query,undefined,{'x-chronicle-editor':editor,...extra});
  const check=rows=>get('',{'x-chronicle-heads':JSON.stringify(rows)});
  const {route,access,crew,walk,bus,guest}=projects;
  const own=pointer(route.head),shared=pointer(guest.head,grant_id);
  // Only a specific saved link on a readable occurrence is a lookup.
  const find=(via,index,at=null,after=null)=>get('',{'x-chronicle-find':JSON.stringify({via,index,at,after})});
  assert.equal((await get('',{'x-chronicle-find':records.R09.fingerprint})).status,422);
  assert.equal((await find(pointer(records.R09),999)).status,422);
  assert.equal((await find(pointer(records.R09),0,'2026-10-08')).status,422);
  assert.equal((await find(pointer(guest.head),0)).status,409);
  assert.equal((await get('',{'x-chronicle-find':JSON.stringify({via:pointer(records.R09),
    at:'2026-10-09',other_uses:[],after:null})})).status,422);
  const same=await find(pointer(other),0);
  assert.equal(same.data.preview.original.ref.fingerprint,records.R13.fingerprint);
  const past=await find(pointer(records.A09),0,'2026-10-09');
  assert.equal(past.data.preview.original.ref.fingerprint,records.R09.fingerprint);
  assert.equal(past.data.choice.ref.revision,4);
  assert(!past.raw.includes(records.R13.fingerprint));
  assert.doesNotMatch(past.raw,/Maintain the verified south route|Joint route check/);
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
  await byText('.ch-views button','Lineage');
  const groups=(await snapshot()).episodes;
  assert.equal(groups.length,4);
  assert(groups.every(group=>group.grouping==='automatic'));
  assert.equal(groups.find(group=>group.work_id===projects.walk.head.work_id).use_indices.length,2);
  await click('.ch-episodes summary');
  await byText('.ch-episodes button','Trail map');
  assert.equal(await c.eval(all('.ch-results .ch-go')+'.length'),3);
  await byText('.ch-results .ch-go','Market to the south gate');
  await selected('W10');await click('.ch-back');await selected('R09');
  assert(await c.eval("!!document.activeElement.closest('.ch-episodes')"));
  await byText('.ch-views button','Progress');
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
  // A preview is independent of the six-row cap. Keep five other rows
  // and the editor while reading a shared original. The note remains
  // after revocation, but the newly checked details and Agent data go.
  const previous=c;
  const cited=await fixture.save('walk','Staff','Citation','Check staffing separately.',projects.guest.head,'Check again.');
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,local.origin+'/?project='+cited.project_id);
  await wait(()=>c.eval("document.getElementById('saved-label')?.textContent.startsWith('Saved revision "+cited.revision+" ')"),'staffing note');
  await open();await choose();
  for(const p of ['route','access','bus','crew'])await byText('.ch-option label',projects[p].project.name);
  await click('.ch-option button[aria-label="Browse work in Joint route check"]');
  await byText('.ch-option label','Rehearse the south detour');
  await apply(6);await agent();
  await click('.ch-find');await exists('.ch-preview');
  const peek=await snapshot();
  assert.equal(peek.scope.length,6);
  assert.equal(peek.source_preview.role,'shared_reader');
  assert.equal(peek.source_preview.original.ref.fingerprint,projects.guest.head.fingerprint);
  assert(!peek.allowed_actions.includes('add_to_timeline'));
  assert.doesNotMatch(await text(),/Private operations log|ch-include|ch-follow/);
  await revoke();await verifyRevoked();
  await c.eval("window.dispatchEvent(new Event('focus'))");
  await wait(()=>c.eval("!!document.querySelector('.ch-agent pre')&&!document.querySelector('.ch-preview')"),'revoke source preview');
  const cleared=await snapshot();
  assert.equal(cleared.evidence[0].status,'unavailable');
  assert.equal(cleared.reference_state,'needs_check');
  assert.equal(cleared.scope.length,6);
  assert.equal(cleared.selected.fingerprint,cited.fingerprint);
  assert.match(await text(),/Check staffing separately/);
  for(const forbidden of ['Shared shift report','Private operations log',projects.guest.head.fingerprint,projects.guest.head.project_id,fixture.grant_id])
    assert(!(await text()).includes(forbidden));
  await click('.ch-find');
  await wait(()=>c.eval("document.querySelector('.ch-check').textContent.includes('Cannot confirm')"),'recheck revoked source');
  assert.equal((await snapshot()).source_preview,undefined);
  await click('#chronicle-close');
  c=previous;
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
  // Save the default Citation, then start an entirely new browser context.
  // The reader receives only the current project. A duplicate name, note
  // and attribution must not resolve to a different revision.
  await agent();await byText('.ch-views button','Lineage');
  await byText('.ch-article .ch-go','R09');await byText('.ch-rail button','Add to draft');
  assert.equal(await c.eval(one('.ch-compose select')+'.value'),'Citation');
  await change('.ch-compose input[required]','Night shift');
  await change('.ch-compose textarea','Check the interruption before planning this shift.');
  await click('.ch-compose button[type=submit]');
  await wait(()=>c.eval("!$('work-chronicle').open&&!history.state?.augnesChronicle"),'citation draft');
  await c.eval("$('save').click()");await savedAt(access.revision+2);await settled(c);
  const citation=await c.eval('saved.fingerprint');
  // Even a literal fingerprint in free text is not a declaration.
  await fixture.create('twin','Joint route check','Check a different route','Text only '+records.R09.fingerprint,'Confirm.','Check.');
  const twin=await fixture.save('twin','R09','Observation','The north lift stopped. The step-free north route depended on it.',null,
    'Check.',{day:'2026-10-08'});
  await fixture.clock(14);
  const fix=await fixture.save('route','M14','Correction','Require a witnessed trip before reopening.',records.R09,
    'Check the lift.',{criteria:['Witness a full trip']});
  await fixture.save('route','V14','Decision','Collect spare vests.',null,'Count vests.');
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,url);await savedAt(access.revision+2);await settled(c);
  await set(c,'goal',input);
  await open();await byText('.ch-views button','Lineage');await agent();
  const beforeFind=await snapshot();
  assert.equal(beforeFind.reference_state,'needs_check');
  assert.equal(beforeFind.evidence[0].role,'Citation');
  assert.equal(beforeFind.evidence[0].attribution,'Night shift');
  assert.equal(beforeFind.references.length,0);
  assert.equal(beforeFind.selected.fingerprint,citation);
  assert(!(await text()).includes(records.R09.fingerprint));
  // A delayed result cannot be carried across navigation to another save.
  await c.eval(`(()=>{
    const original=window.fetch;
    window.fetch=async(...args)=>{
      const response=await original(...args);
      if(args[1]?.headers?.['X-Chronicle-Find']){
        window.fetch=original;
        await new Promise(resolve=>{window.releaseSource=resolve});
      }
      return response;
    };
  })()`);
  await click('.ch-find');
  await wait(()=>c.eval("typeof window.releaseSource==='function'"),'source in transit');
  await click('[data-tick="1"]');await c.eval('window.releaseSource()');
  assert.equal((await snapshot()).reference_state,'none_recorded');
  await change('.ch-time input[type=range]',access.revision+2,'input');
  assert.equal((await snapshot()).position.latest,false);
  await click('.ch-find');await exists('.ch-preview');
  assert.equal((await snapshot()).source_preview.through.ref.fingerprint,records.R13.fingerprint);
  assert.doesNotMatch(await text(),/witnessed trip|M14|Collect spare vests|Joint route check/);
  await click('.ch-close-proof');
  assert(await c.eval(one('.ch-find')+'===document.activeElement'));
  await byText('.ch-time button','Latest');
  await click('.ch-find');await exists('.ch-preview');
  const found=await snapshot();
  assert.equal(found.scope.length,1);
  assert.equal(found.selected.fingerprint,citation);
  assert.equal(found.references[0].ref.fingerprint,records.R09.fingerprint);
  assert.equal(found.references[0].basis,'declared_pin');
  assert.equal(found.declared_pin_scope,'whole_revision');
  assert.equal(found.evidence[0].direct_checks[0].ref.fingerprint,fix.fingerprint);
  await byText('.ch-changes summary','M14');
  assert((await c.eval(one('.ch-changes .ch-response-ref[open]')+'.innerText')).includes(fix.fingerprint));
  assert.equal(found.evidence[0].applicability,'unverified');
  assert.equal(found.source_preview.newer_revisions,3);
  assert.equal(found.draft_target.fingerprint,records.R09.fingerprint);
  assert(!found.allowed_actions.includes('find_other_uses'));
  assert.equal(await c.eval(all('.ch-find-uses')+'.length'),0);
  assert.equal(found.source_preview.conditions_changed,true);
  assert(!(await text()).includes(twin.fingerprint));
  await c.send('Emulation.setDeviceMetricsOverride',{width:360,height:740,deviceScaleFactor:1,mobile:true});
  await c.eval(one('.ch-follow')+'.scrollIntoView({block:"center"})');
  await click('.ch-follow');await wait(()=>c.eval(all('.ch-row-name')+'.length===2'),'add exact original');
  await selected('R09');
  // No target names or locations are supplied. Only direct work outside
  // the two timeline rows is eligible, including each distinct response.
  await click('.ch-find-uses');
  const responses=[];
  for(let i=0;i<10;i++){
    await wait(()=>c.eval("!!document.querySelector('.ch-preview,.ch-check .ch-next-use')||document.querySelector('.ch-check')?.textContent.includes('No further')"),'response check');
    const result=await snapshot();
    assert.equal(result.selected.fingerprint,records.R09.fingerprint);
    assert.equal(result.source_preview,undefined);
    assert(!result.references.some(item=>item.ref.fingerprint===citation));
    const preview=result.other_uses.preview;
    if(preview){
      assert.equal(preview.based_on.fingerprint,records.R09.fingerprint);
      responses.push(preview.original.ref.fingerprint,...preview.other_uses.map(use=>use.ref.fingerprint));
      assert.notEqual(preview.original.ref.project_id,twin.project_id);
      if(preview.original.ref.fingerprint===records.W10.fingerprint){
        const [decision]=preview.other_uses;
        assert.equal(decision.source,'W09');
        assert.equal(decision.ref.fingerprint,records.W09.fingerprint);
        await byText('.ch-changes summary','Other uses');
        await byText('.ch-response-ref summary','W09');
        const detail=await c.eval(one('.ch-response-ref[open]')+'.parentElement.innerText');
        assert(detail.includes(decision.ref.fingerprint)&&detail.includes(decision.statement));
        assert.match(detail,/Same save time across works/);
        await agent();
        const proof=one('.ch-response-ref[open]');
        await c.eval(proof+'.scrollIntoView({block:"center"})');
        const position=await c.eval(proof+'.getBoundingClientRect().top');
        await agent();
        assert.equal((await snapshot()).other_uses.preview.other_uses[0].ref.fingerprint,decision.ref.fingerprint);
        await agent();
        assert(Math.abs(position-await c.eval(proof+'.getBoundingClientRect().top'))<2);
        await agent();
      }
    }
    if(!result.other_uses.can_continue)break;
    await click('.ch-next-use');
  }
  assert.deepEqual(responses.sort(),['F09','B09','W09','W10'].map(id=>records[id].fingerprint).sort());
  await click('.ch-close-proof');
  assert(await c.eval(one('.ch-find-uses')+'===document.activeElement'));
  assert.match(await c.eval(one('#ch-uses-target')+'.textContent'),/R09/);
  await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:830,deviceScaleFactor:1,mobile:true});
  await click('.ch-find-uses');await exists('.ch-preview');
  // Focusing a preview action must not reflow it under the pointer.
  assert(await c.eval(`(()=>{
    const action=document.querySelector('.ch-include');
    document.querySelector('.ch-preview h3').focus({preventScroll:true});
    const y=action.getBoundingClientRect().top;
    action.focus({preventScroll:true});
    return y===action.getBoundingClientRect().top;
  })()`));
  await click('.ch-follow');await wait(()=>c.eval(all('.ch-row-name')+'.length===3'),'follow another team');
  assert(responses.includes((await snapshot()).selected.fingerprint));
  await click('.ch-back');await selected('R09');
  await click('.ch-back');
  const returned=await snapshot();
  assert.equal(returned.selected.fingerprint,citation);
  assert.equal(returned.evidence[0].status,'in_timeline');
  assert.equal(returned.evidence[0].direct_checks[0].ref.fingerprint,fix.fingerprint);
  assert.equal(returned.evidence[1].retained,true);
  assert(await c.eval(`(()=>{
    const title=document.querySelector('.ch-selected');
    const top=title.getBoundingClientRect().top;
    return title===document.activeElement&&top>=document.querySelector('.ch-views').getBoundingClientRect().bottom&&top<innerHeight-45;
  })()`));
  await click('#chronicle-close');
  assert.equal(await c.eval("$('goal').value"),input);
  assert.equal(await c.eval('saved.fingerprint'),citation);
  // Two grants of the same work are not two uses. Give a second owner
  // only a pinned quotation. They need no access to the original to make
  // a declaration, and the declaration does not let them open it.
  const reading=await fixture.save('guest','G14','Objection','Review the evening closure.',records.R09,'Verify.');
  await fixture.create('relief','Another private title','Relief shift','Check the desk.','Review.','Call first.','B');
  const relief=await fixture.save('relief','H14','Recheck','Inspect the southern desk.',records.R09,'Ask the guides.');
  const ids=Array.from({length:3},()=>randomUUID()).sort();
  const share=async(key,saved,i)=>{
    const participant=await projectSession(local,'B',projects[key].project);
    await projectOk(participant,'/api/work/'+saved.work_id+'/continuation/create',{
      grant_id:ids[i],expected:headBinding(saved),recipient:local.env.OWNER_EMAIL,
      obligation:'Check the posted directions.',expires:Date.UTC(2026,9,16,12),max_updates:i===1?1:0,
      confirm:'share-this-work-history'});
    return participant;
  };
  const participant=await share('guest',reading,0);
  await share('guest',reading,1);
  await share('relief',relief,2);
  const query=(client,via,options)=>client.request(endpoint,undefined,{
    'x-chronicle-editor':client.html.match(/name="editor-identity" content="([^"]+)"/)[1],
    'x-chronicle-find':JSON.stringify({via,at:null,...options})});
  const denied=await query(participant,pointer(reading),{index:0,after:null});
  assert.equal(denied.status,200);
  assert(!denied.data.preview&&!denied.raw.includes(work.project_id)&&!denied.raw.includes(records.R09.fingerprint));
  let after={section:'shared',page:'',project:'',work:''};
  for(const reply of [reading,relief]){
    const hit=await query(fixture.owner,pointer(records.R09),{other_uses:[],after});
    assert.equal(hit.status,200);
    assert.equal(hit.data.preview.original.ref.fingerprint,reply.fingerprint);
    assert.equal(hit.data.preview.role,'shared_reader');
    assert.doesNotMatch(hit.raw,/Private operations log|Another private title/);
    after=hit.data.next;
  }
  assert.equal(after,null);
  await fixture.clock(17);
  const expired=await query(fixture.owner,pointer(records.R09),{other_uses:[],after:{section:'shared',page:'',project:'',work:''}});
  assert.deepEqual(expired.data,{next:null});
  const source=await checkFileReferences(await projectSession(local,'A',projects.route.project),query);
  const fileUrl=local.origin+'/?project='+source.project_id+'#work='+source.work_id;
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,fileUrl);await savedAt(1);await settled(c);
  await open();await agent();
  await click('.ch-file-links > summary');
  await click('.ch-find-file[data-file-index="0"]');
  for(let i=0;i<6;i++){
    await wait(()=>c.eval("!!document.querySelector('.ch-preview,.ch-check .ch-next-use')"),'file lookup');
    if((await snapshot()).other_uses.preview)break;
    await click('.ch-next-use');
  }
  const result=(await snapshot()).other_uses;
  assert.equal(result.file_index,0);
  assert.equal(result.preview.reference.material.file.name,'first.txt');
  assert.equal(result.preview.other_uses.length,0);
  await click('.ch-close-proof');
  assert(await c.eval(one('.ch-find-file[data-file-index="0"]')+'===document.activeElement'));
  await agent();await byText('.ch-rail button','Add to draft');
  await change('.ch-compose select','Reuse');
  await change('.ch-source-file','0');
  assert(await c.eval(one('.ch-output-file')+'.options[1].disabled'));
  await change('.ch-output-file','1');
  await change('.ch-compose input[required]','Desk');
  await change('.ch-compose textarea','The second copy was made from the first.');
  await click('.ch-compose button[type=submit]');
  await wait(()=>c.eval("!$('work-chronicle').open&&dirty"),'staged use');
  assert.equal(await c.eval('saved.revision'),1);
  await c.eval("$('save').click()");await savedAt(2);await settled(c);
  c=await page(local.env.LOCAL_SESSION);
  await navigate(c,fileUrl);await savedAt(2);await settled(c);
  await open();await agent();
  const restored=(await snapshot()).references.find(edge=>edge.role==='Reuse');
  assert.equal(restored.ref.fingerprint,source.fingerprint);
  assert.equal(restored.material.index,0);
  assert.equal(restored.declared_destination.index,1);
  assert.equal(restored.declared_destination.ref.fingerprint,source.fingerprint);
  await byText('.ch-views button','Lineage');
  await byText('.ch-article .ch-go','Declared output');
  assert.equal((await snapshot()).selected.fingerprint,source.fingerprint);
  assert(await c.eval(one('.ch-trial-files')+'.children[2].open'));
  const rows=(await snapshot()).file_links;
  assert.deepEqual(rows.map(row=>row.use_indices.length),[1,0]);
  assert.deepEqual(rows.map(row=>row.declared_inputs.length),[0,1]);
  await click('.ch-trial-files > details:nth-child(3) .ch-file-jump');
  assert(await c.eval(one('.ch-file-links')+'.open'));
  const fileInput='.ch-file-inputs[data-file-index="1"]';
  assert(await c.eval(one(fileInput)+'.parentElement===document.activeElement'));
  assert.equal(await c.eval(one(fileInput+' .ch-file-name')+'.textContent'),'first.txt');
  assert.equal(await c.eval(one(fileInput+' .ch-go + .ch-go')+'.dataset.event'),'2');
  await click(fileInput+' .ch-go');
  assert(await c.eval(one('.ch-trial-files')+'.children[1].open'));
  await click('.ch-trial-files > details:nth-child(2) .ch-file-jump');
  assert.equal(await c.eval(one('.ch-file-output .ch-file-name')+'.textContent'),'second.txt');
  await click('.ch-file-output .ch-go');
  assert(await c.eval(one('.ch-trial-files')+'.children[2].open'));
  // Author another statement with a previous output, never the same
  // slot on the latest save. Changing revisions clears the selected file.
  await agent();await byText('.ch-rail button','Add to draft');
  await change('.ch-compose select','Reuse');
  await change('.ch-source-file','1');
  await change('.ch-output-file','1');
  await change('.ch-output-revision','1');
  assert.equal(await c.eval(one('.ch-output-file')+'.value'),'');
  assert(await c.eval(one('.ch-output-file')+'.options[2].disabled'));
  await change('.ch-output-file','0');
  assert((await c.eval(one('.ch-output-proof')+'.textContent')).includes(source.files[0].digest));
  await change('.ch-compose input[required]','Edition check');
  await change('.ch-compose textarea','Review the first file against the second.');
  await click('.ch-compose button[type=submit]');
  await wait(()=>c.eval("!$('work-chronicle').open&&dirty"),'stage prior output');
  await c.eval("$('save').click()");await savedAt(3);await settled(c);
  await navigate(c,fileUrl);await savedAt(3);await settled(c);
  await open();await agent();await click('[data-mark="1"]');
  const historical=(await snapshot()).file_links[0].declared_inputs;
  assert.equal(historical.length,1);
  assert.equal(historical[0].declared_at.revision,3);
  assert.equal(historical[0].source.material.index,1);
  assert.equal(historical[0].source.declared_destination.ref.fingerprint,source.fingerprint);
  await click('[data-tick="1"]');
  assert.deepEqual((await snapshot()).file_links.map(row=>row.declared_inputs.length),[0,0]);
  assert.deepEqual((await snapshot()).file_links.map(row=>row.use_indices.length),[0,0]);
  assert.equal(await c.eval(all('.ch-file-jump,.ch-file-pair')+'.length'),0);
  await click('#chronicle-close');
  console.log(JSON.stringify({festival_chronicle:'pass',works:6,forest_saves:24,grants:4,authored_citation:true,
    cold_reader:true,exact_file_links:true,other_uses:true,duplicate_grants:true,expiry:true,shared_preview_revoked:true,storage:'local D1',hosted_adoption:false}));
}

// Run after the festival checks so these two works do not alter the
// chooser, page sizes or time cutoffs in the original journeys.
async function checkFileReferences(owner,query){
  const save=async(files,notes)=>{
    const draft={definition:{goal:'Review the programme',success_criteria:['Check attribution'],non_goals:[]},notes,files};
    const {ticket,work_id}=await projectOk(owner,'/api/drafts',draft);
    return (await projectOk(owner,'/api/work/'+work_id+'/save',{...draft,ticket})).saved;
  };
  // Byte equality does not make the unpinned sibling a source.
  const source=await save(['first.txt','second.txt'].map(name=>({name,role:'source',data:Buffer.from('Programme').toString('base64')})),[]);
  const notes=['|file:0',''].map((suffix,i)=>({label:'Unclassified / needs review',provenance:'user_declaration',
    observed_at:null,text:i?'Cite this revision.':'Use only the first copy.',
    source:'augnes.chronicle.v1|'+(i?'Citation':'Reuse')+'|-|'+source.fingerprint+'|Desk'+suffix}));
  const cited=await save([],notes);
  async function lookup(row,options){
    let after=null;
    for(let page=0;page<6;page++){
      const result=await query(owner,pointer(row),{...options,after});
      assert.equal(result.status,200);
      if(result.data.preview||!result.data.next)return result.data.preview;
      after=result.data.next;
    }
    assert.fail('Unexpected additional festival search pages');
  }
  const reverse=file_index=>lookup(source,{other_uses:[],file_index});
  const match=await reverse(0);
  assert.equal(match.original.ref.fingerprint,cited.fingerprint);
  assert.equal(match.reference.role,'Reuse');
  assert.deepEqual(match.reference.material,{kind:'file',index:0,file:source.files[0]});
  assert.equal(match.other_uses.length,0);
  assert.equal(await reverse(1),undefined);
  const forward=await lookup(cited,{index:match.link_index});
  assert.equal(forward.original.ref.fingerprint,source.fingerprint);
  assert.deepEqual(forward.reference.material,match.reference.material);
  const broad=await lookup(source,{other_uses:[]});
  assert.equal(broad.other_uses.length,1);
  for(const extra of [{file_index:2},{file_index:'0'},{file_index:0,statement_index:0}]){
    assert.equal((await query(owner,pointer(source),{other_uses:[],after:null,...extra})).status,422);
  }
  return source;
}
