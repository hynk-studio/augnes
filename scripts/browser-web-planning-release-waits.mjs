import assert from 'node:assert/strict';

export async function browserReleaseWaits({c,local,click,set,saved,settled,wait,navigate,barrier,checks,requests}){
  const origin=local.origin,registryCalls=[],decision='Choose the report parser',nextCheck='Run the saved sample through the parser';
  const packageName='example-parser',secondPackage='example-types',stamp='2024-07-19T14:39:26.268765Z';
  let available=false;
  const registry='https://pypi.org/';
  // Only the network beyond the worker is simulated. The browser uses the real
  // authenticated routes, stored revisions, note identities and save flow.
  await local.setOptions({outboundService:request=>{
    registryCalls.push(request.url);
    if(request.url===registry+'simple/'+packageName+'/'){
      return Response.json({name:packageName,meta:{'api-version':'1.4'},files:[],versions:available?['1.0','1.1']:['1.0']});
    }
    if(request.url===registry+'pypi/'+packageName+'/1.1/json'){
      return Response.json({info:{name:packageName,version:'1.1',yanked:false},urls:[{filename:'example_parser.whl',yanked:false,upload_time_iso_8601:stamp}]});
    }
    return new Response(null,{status:503});
  }});
  const read=expression=>c.eval(expression);
  const ready=(expression,label)=>wait(()=>read(expression),label);
  const save=async revision=>{await click(c,'save');await saved(c,revision);};
  const newWork=async goal=>{
    await click(c,'new-work');await settled(c);
    await set(c,'goal',goal);await set(c,'criteria','Review the sample');
    await save(1);
    return read('work');
  };
  const open=async goal=>{
    await read("[...$('work-list').querySelectorAll('li > button')].find(b=>b.textContent==="+JSON.stringify(goal)+").click()");
    await settled(c);
  };
  const condition=async(name,reason,next)=>{
    await set(c,'release-wait-package',name);await set(c,'release-wait-version','1.0');
    await set(c,'release-wait-decision',reason);await set(c,'release-wait-next',next);
    await read("$('release-wait-form').querySelector('button').click()");await settled(c);
    assert.match(await read("$('release-wait-form-status').textContent"),/Condition added/);
  };
  const detail="$('release-wait-results')",summary="$('work-list')",draft=()=>read('draft(false)');
  const untouched=await newWork('Ordinary saved task');
  const target=await newWork('Decide on the reporting stack');
  await read("$('release-wait-compose').querySelector('summary').click()");
  await condition(packageName,decision,nextCheck);
  await condition(secondPackage,'Revisit type definitions','Inspect compatibility');
  assert.equal((await draft()).notes.length,2);
  assert.equal(await read("api('/api/work/'+work).then(d=>d.saved.revision)"),1);
  assert.equal(registryCalls.length,0,'Preparing conditions and reading untracked work must never contact PyPI');
  await save(2);
  await ready(detail+".textContent.includes('Waiting for a stable example-parser')&&"+detail+".textContent.includes('Release status is unknown')",'saved wait versus unavailable');
  assert.equal(await read(detail+".querySelectorAll('.callout').length"),0);
  const watched=await read("api('/api/work/'+work).then(d=>({fingerprint:d.saved.fingerprint,count:d.release_wait_count,sources:d.saved.sources}))");
  assert.equal(watched.count,2);
  assert.equal(JSON.parse(watched.sources[0].bounded_summary).basis.revision,1);

  // The owner starts from the project home, with no work ID or search term.
  available=true;
  await navigate(c,origin+'/');
  await ready(summary+".querySelector('.callout')?.textContent.includes('"+decision+"')",'condition visible on project entry');
  assert.equal(await read("$('editor').hidden"),true);
  assert.match(await read(summary+".querySelector('.callout').textContent"),/1\.1 is available after 1\.0/);
  assert.match(await read(summary+".querySelector('.callout').textContent"),/Run the saved sample/);
  assert.equal(await read(summary+".querySelectorAll('.callout').length"),1);
  await open('Decide on the reporting stack');
  await ready(detail+".querySelector('[data-release-evidence]')?.textContent==='Add release evidence to draft'",'owner resumed condition');
  assert.match(await read(detail+".textContent"),/Release checks for revision 2/);
  assert.match(await read(detail+".textContent"),/Condition based on revision 1/);
  const releaseUrl=registry+'project/'+packageName+'/1.1/';
  assert.equal(await read(detail+".querySelector('.callout a').href"),releaseUrl);
  assert.equal(await read('saved.fingerprint'),watched.fingerprint);
  assert.equal((await draft()).notes.length,2);
  assert.equal(await read('dirty'),false);

  // Hold the actual response while the owner edits another part of the draft.
  const late=await barrier(c,'/release-waits');
  await click(c,'refresh-work');await late.wait();await settled(c);
  await set(c,'criteria','Keep the existing sample and record the result');
  const beforeObservation=await draft();
  await late.release();
  await ready(detail+".querySelector('[data-release-evidence]')!==null",'released condition');
  assert.deepEqual(await draft(),beforeObservation);
  await read(detail+".querySelector('[data-release-decision]').click()");await settled(c);
  assert.equal(await read("$('history-revision').value"),'1');
  assert.equal(await read("$('history-tools').open"),true);
  assert.match(await read("$('history-view').textContent"),new RegExp(JSON.parse(watched.sources[0].bounded_summary).basis.fingerprint));
  assert.deepEqual(await draft(),beforeObservation,'Reading the declared revision must retain the dirty draft');
  assert.equal(await read('work'),target);
  assert.equal(await read('saved.fingerprint'),watched.fingerprint);
  await read(detail+".querySelector('[data-release-evidence]').click()");
  await read(detail+".querySelector('[data-release-evidence]').click()");
  const staged=await draft();
  assert.equal(staged.notes.length,3);
  assert.equal(staged.notes[2].source,releaseUrl);
  assert.equal(staged.notes[2].provenance,'imported_unverified');
  assert.match(staged.notes[2].text,/example-parser 1.1/);
  assert.equal(await read("api('/api/work/'+work).then(d=>d.saved.revision)"),2,'observations and staging are read-only');
  await save(3);
  await ready(detail+".querySelector('[data-release-evidence]')!==null",'evidence persisted');
  assert.deepEqual(await read("saved.sources.filter(s=>s.why_included==='Deferred item / revisit condition').map(s=>s.source_ref).sort()"),watched.sources.map(s=>s.source_ref).sort());
  assert.equal(await read("saved.sources.find(s=>s.why_included==='New candidate').compatibility_source_ref.external_id"),releaseUrl);

  const switched=await barrier(c,'/release-waits');
  await click(c,'refresh-work');await switched.wait();await settled(c);
  await open('Ordinary saved task');await switched.release();
  assert.equal(await read('work'),untouched);
  assert.equal(await read(detail+".hidden&&"+detail+".textContent===''"),true);
  assert.equal(await read('dirty'),false);

  // The response was authorized when requested. Lose access before it returns.
  const denied=await barrier(c,'/release-waits');
  await open('Decide on the reporting stack');await denied.wait();
  await ready("!capacityInFlight&&$('draft-capacity').dataset.state==='fits'",'authenticated draft capacity before revocation');
  const lateRead=read('readReleaseWaits(saved).then(()=>null,error=>error.message)');
  await c.send('Network.deleteCookies',{name:'web_planning_local',url:origin});
  await click(c,'saved-context');await settled(c);
  const firstDenial=await read("$('status').textContent");assert.match(firstDenial,/Access denied/);
  assert.equal(await read("api('/api/project').catch(e=>e.message)"),'access_denied');
  await denied.release();
  assert.equal(await lateRead,'access_denied');
  assert.equal(await read("$('status').textContent"),firstDenial,'the late private response retains the original access denial');
  assert.equal(await read("accessLost&&!$('release-wait-results')&&!document.body.textContent.includes('Choose the report parser')"),true);
  await c.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_SESSION,url:origin,httpOnly:true,sameSite:'Strict'});
  await navigate(c,origin+'/');
  await ready(summary+".querySelector('.callout')!==null",'owner returned with fresh access');
  await open('Decide on the reporting stack');await ready(detail+".querySelector('.callout')!==null",'matching condition before removal');
  await read("for(const row of [...$('notes').children])if(row.querySelector('[data-field=label]').value==='Deferred item / revisit condition')row.querySelector('.note-heading button').click()");
  await save(4);
  assert.equal(await read("api('/api/work/'+work).then(d=>d.release_wait_count??0)"),0);
  const callsAfterRemoval=registryCalls.length;
  await navigate(c,origin+'/');await ready("$('list-state').textContent==='Saved on the server'",'ordinary list after removal');
  await open('Decide on the reporting stack');
  assert.equal(await read(detail+".hidden"),true);
  assert.equal(await read('saved.sources.length'),1);
  assert.equal(await read('saved.sources[0].compatibility_source_ref.external_id'),releaseUrl);
  assert.equal(registryCalls.length,callsAfterRemoval);
  assert(!requests.some(r=>r.path==='/api/work/'+untouched+'/release-waits'));
  assert(requests.some(r=>r.path==='/api/work/'+target+'/release-waits'));
  assert(registryCalls.every(url=>[registry+'simple/'+packageName+'/',registry+'simple/'+secondPackage+'/',registry+'pypi/'+packageName+'/1.1/json'].includes(url)));
  checks.push('Named PyPI fixture through the real owner routes: prepare conditions on r1; reopen r2 from the project list; distinguish a release, waiting and unavailability; stage attributed evidence on a dirty draft; verify r3; suppress switched and access-lost replies; stop checking on r4.');
}
