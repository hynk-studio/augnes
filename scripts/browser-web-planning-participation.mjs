import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import path from 'node:path';
import { runCanonicalChild,canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';
import { participantEmail } from './web-planning-participation-checks.mjs';

// The two pages intentionally share ONE real Chrome context and IndexedDB.
// Hold actual server responses: a synthetic successful response could conceal
// a broken one-answer/CAS contract or fail to exercise acknowledgement cleanup.
export async function browserParticipationRecovery({owner,participant,local,root,click,set,settled,wait,navigate,barrier,checks}){
  const folder=path.join(root,'participant-race-downloads');await mkdir(folder);
  async function seed(large=false,second=false){return owner.eval(`(async()=>{
    const d=await api('/api/drafts',{}),base='/api/work/'+d.work_id;
    const saved=(await api(base+'/save',{ticket:d.ticket,definition:{goal:'Shared-tab recovery',success_criteria:['Check the room.'],non_goals:[]},notes:[],files:[]})).saved;
    const content=${large}?'A'.repeat(6*1024*1024):'Confirm the room.',bytes=new TextEncoder().encode(content);
    const files=[{name:'room.md',bytes:bytes.length,digest:await exchangeDigest(bytes),media_type:'text/plain',data:btoa(content)}];
    if(${second}){
      const other='Keep the room.';
      files.push({name:'second.md',bytes:other.length,digest:await exchangeDigest(new TextEncoder().encode(other)),media_type:'text/plain',data:btoa(other)});
    }
    const request=await api(base+'/exchanges/save',{kind:'request',basis:null,expected:binding(saved),request_key:crypto.randomUUID(),message:'Room request',next_action:'Confirm the room.',files});
    const grant=await api(base+'/participation/create',{grant_id:crypto.randomUUID(),request:request.item.ref,expected:request.head,recipient:${JSON.stringify(participantEmail)},brief:'Confirm the room.',next_action:'Return a review.',indices:files.map((_,i)=>i),expires:Date.now()+86400000});
    return {...grant,work_id:d.work_id};
  })()`);}
  async function enter(c,link){await navigate(c,link);await wait(()=>c.eval("typeof state!=='undefined'&&!!state&&!busy"),'participant recovery entry');}
  async function drafts(c){return c.eval(`(async()=>{const db=await new Promise((ok,no)=>{const q=indexedDB.open('augnes-participant-drafts',1);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});try{return await new Promise((ok,no)=>{const rows=[],q=db.transaction('drafts').objectStore('drafts').openCursor();q.onsuccess=()=>{const c=q.result;if(!c)return ok(rows);if(c.key===grant||Array.isArray(c.key)&&c.key[0]===grant)rows.push(c.value);c.continue();};q.onerror=()=>no(q.error);});}finally{db.close();}})()`);}
  const a=await participant(),b=await participant(a);assert(a.browserContextId&&a.browserContextId===b.browserContextId);assert.notEqual(a.targetId,b.targetId);
  await a.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_PARTICIPANT_SESSION,url:local.origin,httpOnly:true,sameSite:'Strict'});
  await checkReturnChoice({a,local,seed,enter,click,set,settled,drafts,checks});
  // Older pages journaled blank actions before the Worker rejected the input.
  const invalid=await seed();await enter(a,invalid.link);
  await set(a,'message','Review of the room.');await set(a,'review','Room D.');await set(a,'next','   ');
  await click(a,'send');await settled(a);
  assert.equal(await a.eval("!$('return').checkValidity()&&!$('fields').disabled&&$('review').value==='Room D.'"),true);
  assert.deepEqual(await drafts(a),[]);
  const rejected=await a.eval("(async()=>{const data=new TextEncoder().encode($('review').value);return {expected:state.head,request_key:crypto.randomUUID(),kind:'return',basis:state.items[0].ref,message:$('message').value,next_action:$('next').value,files:[{name:'review.md',bytes:data.length,digest:await digest(data),media_type:'text/markdown',data:btoa($('review').value)}]};})()");
  await a.eval('journal("put",'+JSON.stringify(rejected)+')');await enter(a,invalid.link);
  assert.equal(await a.eval("!$('correct').hidden&&$('retry').hidden&&$('release').hidden"),true);
  await a.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:folder});
  await click(a,'correct');await settled(a);assert.deepEqual(await drafts(a),[]);
  await wait(async()=>{try{return JSON.parse(await readFile(path.join(folder,'augnes-pending-return.json'),'utf8')).body.request_key===rejected.request_key;}catch{return false;}},'rejected input recovery copy');
  assert.equal(await a.eval("!$('fields').disabled&&$('message').value==='Review of the room.'&&$('next').value==='   '"),true);
  assert.equal(await a.eval("$('upload').files[0].text()"),'Room D.');
  await set(a,'next','Confirm room D.');
  // The token alone changed. Reauthorize without replaying the failed POST.
  await a.eval("document.querySelector('meta[name=csrf-token]').content='obsolete'");
  await click(a,'send');await settled(a);
  const corrected=await a.eval('pending');assert(corrected);assert.notEqual(corrected.request_key,rejected.request_key);
  assert.equal(await a.eval("!accessLost&&!!state&&$('recovery').checkVisibility()"),true);
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(invalid.work_id).first()).n,2);
  const api='/api/participation/'+invalid.id;
  a.beforeRequest={method:'POST',path:api+'/resolve',response:{status:422,error:'invalid_relation_text'}};
  await click(a,'check');await settled(a);
  assert.equal(await a.eval("$('correct').hidden&&$('fields').disabled"),true,'a 422 on a valid return is inconclusive');
  a.beforeRequest={method:'GET',path:api,response:{status:401,error:'access_denied'}};
  await click(a,'refresh');await settled(a);
  assert.equal(await a.eval("accessLost&&!state&&!$('brief').textContent&&!$('pending-summary').textContent&&$('fields').disabled&&$('retain-fields').disabled&&$('recovery').hidden"),true);
  assert.deepEqual(await drafts(a),[corrected]);
  await enter(a,invalid.link);assert.deepEqual(await a.eval('pending'),corrected);
  await click(a,'retry');await settled(a);assert.deepEqual(await drafts(a),[]);
  assert.equal(await a.eval('state.items[1].request_key'),corrected.request_key);
  checks.push('Invalid input stays editable, old rejected copy can be corrected, token change does not replay, and session loss locks the view while preserving the exact pending key');
  await checkCapacityCorrection({a,b,local,folder,seed,enter,click,set,settled,wait,checks});
  for(const releaseFirst of [false,true]){
    const downloadFolder=path.join(folder,String(releaseFirst));await mkdir(downloadFolder);
    await b.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadFolder});
    const g=await seed();await enter(a,g.link);await enter(b,g.link);
    assert.equal(await a.eval('pending'),null);assert.equal(await b.eval('pending'),null);
    for(const [c,name] of [[a,'A'],[b,'B']]){await set(c,'message','Tab '+name+' room proposal');await set(c,'review','Retain room '+name+' and its distinct preparation.');await set(c,'next','Check room '+name+'.');}
    const held=await barrier(a,'/api/participation/'+g.id+'/save');await click(a,'send');await held.wait();const bodyA=await a.eval('pending');
    const refused=await barrier(b,'/api/participation/'+g.id+'/save',409);await click(b,'send');await refused.wait();const bodyB=await b.eval('pending');
    const before=await drafts(a);await refused.release();assert.match(await b.eval("$('status').innerText"),/pending return is retained/);
    if(!releaseFirst)await held.release();
    await enter(b,g.link);const recovered=await b.eval('pending'),after=await drafts(b);
    console.log(JSON.stringify({participant_shared_tab_race:{release_before_ack:releaseFirst,browser_context:a.browserContextId,targets:[a.targetId,b.targetId],operation_a:bodyA.request_key,operation_b:bodyB.request_key,before_ack:before.map(v=>v.request_key),after_reload:after.map(v=>v.request_key),recovered:recovered?.request_key??null,server_revisions:(await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(g.work_id).first()).n}}));
    assert.deepEqual(recovered,bodyB,'the refused B return must survive A acknowledgement and B reload');
    assert(before.some(v=>v.request_key===bodyA.request_key),'B must not overwrite unresolved A');
    assert(before.some(v=>v.request_key===bodyB.request_key));
    assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(g.work_id).first()).n,3,'only A is committed');
    assert.equal(await b.eval("$('recovery').checkVisibility()&&!$('recover').disabled"),true);
    assert.equal(await b.eval("$('release').hidden"),false);
    // The actual operation/body owner rejects replacement and mismatched clears.
    for(const action of ['put','delete'])assert.equal(await b.eval(`journal(${JSON.stringify(action)},{...pending,message:'Altered body'}).then(()=>false,()=>true)`),true);
    assert.deepEqual(await b.eval('pending'),bodyB);assert.deepEqual(await drafts(b),after);
    if(releaseFirst){
      await click(b,'release');await settled(b);
      assert((await drafts(a)).some(v=>v.request_key===bodyA.request_key),'B release cannot clear unresolved A');
      await held.release();assert.equal((await drafts(a)).length,0);
    }else{
      // Ended access must still recover B, without server read or write access.
      await owner.eval(`api('/api/work/'+${JSON.stringify(g.work_id)}+'/participation/revoke',{grant_id:${JSON.stringify(g.id)}})`);
      await navigate(b,g.link);await wait(()=>b.eval("document.getElementById('recover')?.hidden===false"),'ended-access B recovery');
      assert.match(await b.eval('document.body.innerText'),/saved status is unknown/);
      await b.send('Emulation.setDeviceMetricsOverride',{width:320,height:768,deviceScaleFactor:1,mobile:true});
      try {
        // An unwrapped request key can widen the layout viewport itself on mobile.
        await b.eval('document.fonts.ready.then(()=>true)');
        assert.equal(await b.eval(`document.documentElement.scrollWidth <= 320 &&
          document.getElementById('pending-summary').textContent.includes(${JSON.stringify(bodyB.request_key)}) &&
          document.getElementById('pending-choice').getBoundingClientRect().right <= 320`),true);
        await click(b,'recover');
      } finally {
        await b.send('Emulation.clearDeviceMetricsOverride');
      }
    }
    const filename=path.join(downloadFolder,'augnes-pending-return.json');
    await wait(async()=>{try{return JSON.parse(await readFile(filename,'utf8')).body.request_key===bodyB.request_key;}catch{return false;}},'exact refused B download');
    assert.deepEqual(JSON.parse(await readFile(filename,'utf8')).body,bodyB);
    // Preserve the ended-access body; use a new grant for the next case.
    checks.push('Shared IndexedDB: '+(releaseFirst?'exact stale release preserves A until its acknowledgement':'A acknowledgement preserves refused B across reload and ended-access download'));
  }
  // An unresolved v1 grant-keyed record stays recoverable. Recreate that exact
  // persisted layout, then use normal reconciliation and exact retry controls.
  const legacy=await seed();await enter(a,legacy.link);
  await set(a,'message','Legacy room confirmation');await set(a,'review','Room C is available.');await set(a,'next','Check the booking.');
  a.beforeRequest={method:'POST',path:'/api/participation/'+legacy.id+'/save',unavailable:true};
  await click(a,'send');await settled(a);const body=await a.eval('pending');assert(body);
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(legacy.work_id).first()).n,2);
  await a.eval(`(async()=>{const db=await new Promise(ok=>{const q=indexedDB.open('augnes-participant-drafts',1);q.onsuccess=()=>ok(q.result);});try{await new Promise((ok,no)=>{const tx=db.transaction('drafts','readwrite'),s=tx.objectStore('drafts');s.delete([grant,pending.request_key]);s.put(pending,grant);tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});}finally{db.close();}})()`);
  await enter(a,legacy.link);assert.deepEqual(await a.eval('pending'),body);assert.equal(await a.eval("$('retry').hidden"),false);
  // The grant can still read the work when a deployment no longer advertises its key retention.
  await a.eval(`(() => {const send = window.fetch; window.fetch = async (...args) => {
    const response = await send(...args);
    if (!String(args[0]).endsWith('/resolve')) return response;
    window.fetch = send;
    const result = await response.json(); delete result.replay_protection;
    return Response.json(result, {headers:{'x-web-planning-response':'1'}});
  };})()`);
  await click(a,'retry');await settled(a);
  assert.deepEqual(await drafts(a),[body]);
  assert.equal(await a.eval("$('retry').hidden && $('release').hidden"),true);
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(legacy.work_id).first()).n,2);
  await click(a,'check');await settled(a);
  await a.eval("journal('put',pending)");assert.deepEqual(await drafts(a),[body],'exact retry cannot duplicate the legacy record');
  await click(a,'retry');await settled(a);assert.equal(await a.eval('pending'),null);assert.deepEqual(await drafts(a),[]);
  assert.match(await a.eval("$('returned').innerText"),/Legacy room confirmation/);
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(legacy.work_id).first()).n,3);
  checks.push('Legacy v1 body: unavailable submission, reload reconciliation, exact retry, one committed return and exact acknowledgement cleanup');
}

async function checkReturnChoice({a,local,seed,enter,click,set,settled,drafts,checks}){
  for(const [kind,filename,expected] of [
    ['files','update.txt','Room B'],['review','review.md','Check room C.'],['edit','room.md','Confirm the hall.'],
  ]){
    const request=await seed(false,kind==='edit');await enter(a,request.link);
    const count=async()=> (await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(request.work_id).first()).n;
    await set(a,'message','Room check');await set(a,'next','Check the booking.');
    await set(a,'review','Check room C.');
    await a.eval(`(()=>{const transfer=new DataTransfer();
      transfer.items.add(new File(['Room B'],'update.txt',{type:'text/plain'}));
      $('upload').files=transfer.files;$('upload').dispatchEvent(new Event('change'));})()`);
    if(kind==='edit'){
      await click(a,'return-files');
      const open=async name=>{
        await a.eval("[...document.querySelectorAll('#files button')].find(b=>b.textContent==="+JSON.stringify('Edit '+name)+").click()");await settled(a);
      };
      await open('second.md');await set(a,'find','room');await set(a,'replacement','suite');
      await open('room.md');
      assert.equal(await a.eval("!$('edit-switch').hidden&&$('edit-name').textContent==='second.md'&&$('find').value==='room'&&$('replacement').value==='suite'"),true);
      await click(a,'cancel-edit');await open('room.md');
      assert.equal(await a.eval("$('edit-name').textContent==='room.md'&&!$('find').value&&!$('replacement').value"),true);
      await set(a,'find','room');await set(a,'replacement','hall');
    }
    await click(a,'send');await settled(a);
    assert.equal(await count(),2,'an ambiguous answer cannot consume the one return');
    assert.deepEqual(await drafts(a),[]);
    assert.equal(await a.eval("!$('return-choice').hidden&&!$('return').checkValidity()&&$('review').value==='Check room C.'&&$('upload').files[0].name==='update.txt'"),true);
    await click(a,'return-'+kind);
    assert.equal(await a.eval("$('return').checkValidity()&&$('return-preview').innerText.includes("+JSON.stringify(filename)+")"),true);
    await click(a,'send');await settled(a);
    assert.deepEqual(await a.eval("state.items[1].files.map(f=>f.name)"),[filename]);
    assert.equal(await a.eval("bytes(state.items[1].files[0]).then(data=>new TextDecoder().decode(data))"),expected);
    assert.equal(await count(),3);assert.deepEqual(await drafts(a),[]);
  }
  checks.push('A return with multiple drafts waits for an explicit choice and sends only the chosen upload, review or edited original');
}

async function checkCapacityCorrection({a,b,local,folder,seed,enter,click,set,settled,wait,checks}){
  const g=await seed(true),downloadFolder=path.join(folder,'capacity'),mib=1024*1024;
  const count=async()=> (await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(g.work_id).first()).n;
  const file=(size,value)=>a.eval(`(()=>{const transfer=new DataTransfer();
    transfer.items.add(new File([new Uint8Array(${size}).fill(${value})],'update.bin',{type:'application/octet-stream'}));
    $('upload').files=transfer.files;})()`);
  const editable="!$('correct').hidden&&$('fields').disabled&&$('retry').hidden&&$('release').hidden";
  const retained="journal('get').then(rows=>rows.length===1&&!!pending&&JSON.stringify(rows[0])===JSON.stringify(pending))";
  await mkdir(downloadFolder);await a.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadFolder});
  await enter(a,g.link);await set(a,'message','Review the room plan.');await set(a,'next','Check the update.');
  await file(3*mib,66);await click(a,'send');await settled(a);
  const original=await a.eval('pending.request_key'),bodyDigest=await a.eval('digest(new TextEncoder().encode(JSON.stringify(pending)))');
  assert.equal(await count(),2);assert.equal(await a.eval(retained),true);
  assert.equal(await a.eval(editable),true,'a proven capacity refusal allows explicit correction');
  a.beforeRequest={method:'POST',path:'/api/participation/'+g.id+'/resolve',response:{status:422,error:'file_history_bytes_exceeded'}};
  await click(a,'check');await settled(a);
  assert.equal(await a.eval("$('correct').hidden&&$('fields').disabled"),true,'a bare 422 provides no proof');
  // Mutate individual fields on real responses. None can authorize release or correction.
  for(const change of ["r.receipt_scope.request_key=crypto.randomUUID()","r.head.revision++","r.body_digest='sha256:'+'0'.repeat(64)","r.outcome='unknown'"]){
    await a.eval(`(()=>{const send=window.fetch;window.fetch=async(...args)=>{
      const res=await send(...args);if(!String(args[0]).endsWith('/resolve'))return res;
      window.fetch=send;const r=await res.json();${change};
      return Response.json(r,{headers:{'x-web-planning-response':'1'}});
    };})()`);
    await click(a,'check');await settled(a);
    assert.equal(await a.eval("$('correct').hidden&&$('fields').disabled&&$('release').hidden&&$('retry').hidden"),true,change);
    assert.equal(await a.eval('pending.request_key'),original);
  }
  await enter(a,g.link);
  assert.equal(await a.eval(editable),true);assert.equal(await a.eval(retained),true);
  assert.equal(await a.eval('pending.request_key'),original);assert.equal(await count(),2);
  await enter(b,g.link);assert.equal(await b.eval(editable),true);
  await click(a,'correct');await settled(a);
  const filename=path.join(downloadFolder,'augnes-pending-return.json');
  await wait(async()=>{try{return JSON.parse(await readFile(filename,'utf8')).body.request_key===original;}catch{return false;}},'capacity recovery file');
  const copy=JSON.parse(await readFile(filename,'utf8')),expected=Buffer.alloc(3*mib,66);
  assert.equal(copy.format,'augnes_participant_pending.v1');assert.equal(copy.grant_id,g.id);assert.equal(copy.origin,local.origin);
  assert.equal('sha256:'+createHash('sha256').update(JSON.stringify(copy.body)).digest('hex'),bodyDigest);
  assert(Buffer.from(copy.body.files[0].data,'base64').equals(expected),'downloaded bytes match the refused reply');
  assert.equal(copy.body.files[0].digest,'sha256:'+createHash('sha256').update(expected).digest('hex'));
  assert.equal(await a.eval("$('upload').files[0].arrayBuffer().then(digest)"),copy.body.files[0].digest);
  assert.equal(await a.eval("!pending&&!$('fields').disabled&&$('message').value==='Review the room plan.'&&$('next').value==='Check the update.'"),true);
  assert.equal(await count(),2);
  // Drop the actual acknowledgement after a successful save. Reload must find that receipt.
  await a.eval(`(()=>{const send=window.fetch;window.capacityWrites=[];
    window.fetch=async(...args)=>{const res=await send(...args);if(String(args[0]).endsWith('/save')){
      capacityWrites.push([JSON.parse(args[1].body).request_key,res.status]);throw Error('lost response');}return res;};
  })()`);
  await file(mib,67);await click(a,'send');await settled(a);
  const corrected=await a.eval('pending.request_key');assert.notEqual(corrected,original);
  assert.deepEqual(await a.eval('capacityWrites'),[[corrected,200]]);
  assert.equal(await a.eval(retained),true);assert.equal(await a.eval("$('correct').hidden&&$('fields').disabled"),true);
  await click(b,'correct');await settled(b);
  assert.equal(await b.eval("$('correct').hidden&&$('fields').disabled&&$('retry').hidden"),true,'a stale tab cannot edit after another answer');
  assert.equal(await b.eval("journal('get').then(rows=>rows[0].request_key)"),corrected);
  await enter(a,g.link);assert.equal(await a.eval('state.items[1].request_key'),corrected);
  assert.equal(await a.eval('bytes(state.items[1].files[0]).then(digest)'),'sha256:'+createHash('sha256').update(Buffer.alloc(mib,67)).digest('hex'));
  assert.equal(await a.eval("!pending&&$('fields').disabled&&$('correct').hidden"),true);
  assert.equal(await a.eval("journal('get').then(rows=>rows.length)"),0);assert.equal(await count(),3);
  checks.push('6 MiB original and different 3 MiB return preserve the draft across reload. Verified recovery bytes, explicit 1 MiB replacement, one new key and saved receipt after a lost response.');
}

// Losing a save response reveals the first monospace pending summary.
// Do not navigate away during its font request. A completed API call
// alone does not establish that the recovery copy has been rendered.
export async function pendingSummaryReady(c,wait){
  await wait(()=>c.eval(`(()=>{
    const summary=document.getElementById('pending-summary');
    if(!summary?.checkVisibility()||!pending?.request_key||!summary.textContent.includes(pending.request_key))return false;
    const style=getComputedStyle(summary);
    return document.fonts.check(style.fontSize+' '+style.fontFamily,summary.textContent);
  })()`),'rendered pending return before participant navigation');
}

export async function browserParticipation({owner,participant,local,root,click,set,settled,wait,navigate,barrier,checks,publication}){
  const origin=local.origin,folder=path.join(root,'participant-cli');await mkdir(folder,{mode:0o700});
  const seed=await owner.eval(`(async()=>{
    const first=await api('/api/drafts',{}),base='/api/work/'+first.work_id;
    const saved=(await api(base+'/save',{ticket:first.ticket,definition:{goal:'Community workshop notice',success_criteria:['Give accurate arrival and accessibility details'],non_goals:['Keep the budget private']},notes:[{source:'Private owner',text:'PRIVATE_OWNER_NOTE',provenance:'user_declaration',label:'Open question',observed_at:null}],files:[]})).saved;
    const file=async(name,text)=>{const bytes=new TextEncoder().encode(text);return {name,media_type:'text/plain',bytes:bytes.length,digest:await exchangeDigest(bytes),data:btoa(String.fromCharCode(...bytes))};};
    const r=await api(base+'/exchanges/save',{kind:'request',basis:null,expected:binding(saved),request_key:crypto.randomUUID(),message:'PRIVATE_REQUEST_REASON',next_action:'PRIVATE_INTERNAL_NEXT',files:[await file('notice.md','Workshop starts at 18:30. Use the north entrance.\\r\\n'),await file('budget-private.txt','PRIVATE_BUDGET')]});
    await list();return {work_id:first.work_id,request:r.item.ref};
  })()`);
  await owner.eval("[...document.querySelectorAll('#work-list button')].find(b=>b.textContent==='Community workshop notice').click()");await settled(owner);
  await owner.eval("[...document.querySelectorAll('#exchange-list summary')].find(e=>e.textContent==='Participant access for this request').click()");await settled(owner);
  async function grantField(label,value){await owner.eval(`(()=>{const l=[...document.querySelectorAll('#exchange-list label')].find(e=>e.textContent.startsWith(${JSON.stringify(label)})),el=l.querySelector('input,textarea');el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);}
  const accessPath='/api/work/'+seed.work_id+'/participation';
  const creates=[];
  const observe=m=>{
    if(m.method==='Network.requestWillBeSent'&&m.params.request.url===origin+accessPath+'/create')
      creates.push(JSON.parse(m.params.request.postData));
  };
  const locked=()=>owner.eval("document.querySelector('#exchange-list fieldset').disabled");
  async function pressWithoutWaiting(label){
    await owner.eval("[...document.querySelectorAll('#exchange-list button')].find(b=>b.checkVisibility()&&b.textContent==="+JSON.stringify(label)+").click()");
  }
  async function press(label){await pressWithoutWaiting(label);await settled(owner);}
  const grants=()=>owner.eval("api('/api/work/'+work+'/participation').then(r=>r.grants)");
  await wait(()=>owner.eval("!!document.querySelector('#exchange-list fieldset')&&!busy"),'access controls');
  const grantValues=()=>owner.eval("[...document.querySelectorAll('#exchange-list fieldset input,#exchange-list fieldset textarea')].map(el=>el.type==='checkbox'?el.checked:el.value)");
  async function reopenGrant(failRead=false){
    if(failRead)owner.beforeRequest={path:accessPath,method:'GET',unavailable:true};
    await owner.eval("[...document.querySelectorAll('#exchange-list summary')].find(e=>e.textContent==='Participant access for this request').click()");
    await wait(()=>owner.eval("!!document.querySelector('#exchange-list fieldset')&&!busy"),'reopened access controls');
    if(failRead)assert.equal(owner.beforeRequest,null);
  }
  async function refreshGrant(failRead){
    await click(owner,'refresh-work');await settled(owner);
    await reopenGrant(failRead);
    assert(await locked());
    assert(await owner.eval("[...document.querySelectorAll('#exchange-list button')].some(b=>b.checkVisibility()&&b.textContent==='Retry same participant link')"));
    const {recipient,brief,next_action,indices}=creates.at(-1);
    assert.deepEqual(await grantValues(),[recipient,brief,next_action,'7',indices.includes(0),indices.includes(1)]);
  }
  owner.handlers.push(observe);
  try{
    await grantField('Recipient email',participantEmail);
    await grantField('Brief to disclose','First draft that must never be shared.');
    await grantField('Return conditions to disclose','Confirm the east ramp.');
    await grantField('Access duration','17');
    await owner.eval("document.querySelector('#exchange-list input[type=checkbox]').click()");
    const unsent=[participantEmail,'First draft that must never be shared.','Confirm the east ramp.','17',false,true];
    await owner.eval('readExchanges()');await reopenGrant();
    assert.deepEqual(await grantValues(),unsent);
    await click(owner,'refresh-work');await settled(owner);await reopenGrant();
    assert.deepEqual(await grantValues(),unsent);
    assert.equal(await locked(),false);assert.equal(creates.length,0);
    checks.push('The list and work refreshes preserve every unsent access field and the excluded file without creating a link.');
    await grantField('Access duration','7');
    owner.beforeRequest={path:accessPath+'/create',method:'POST',unavailable:true};
    await press('Create participant link');
    assert(await locked());assert.deepEqual(await grants(),[]);
    await owner.eval("document.querySelector('#exchange-list input[type=checkbox]').click()");
    await press('Create participant link');
    assert.equal(creates.length,1);assert.deepEqual(creates[0].indices,[1]);
    owner.beforeRequest={path:accessPath,method:'GET',unavailable:true};
    await press('Check link outcome');
    assert(await locked());
    assert(await owner.eval("[...document.querySelectorAll('#exchange-list button')].find(b=>b.textContent==='Edit as a new link').hidden"));
    await refreshGrant(false);
    assert.equal(creates.length,1);
    const cancel=m=>{if(m.method==='Page.javascriptDialogOpening')void owner.send('Page.handleJavaScriptDialog',{accept:false});};
    owner.handlers.push(cancel);
    try{await press('Edit as a new link');}finally{owner.handlers.splice(owner.handlers.indexOf(cancel),1);}
    assert(await locked());
    const confirm=m=>{if(m.method==='Page.javascriptDialogOpening')void owner.send('Page.handleJavaScriptDialog',{accept:true});};
    owner.handlers.push(confirm);
    try{await press('Edit as a new link');}finally{owner.handlers.splice(owner.handlers.indexOf(confirm),1);}
    assert.equal(await locked(),false);
    await owner.eval("document.querySelectorAll('#exchange-list input[type=checkbox]').forEach(box=>box.click())");
    const brief='Improve the attendee notice. Arrival is 18:00; the step-free entrance is the east ramp.';
    await grantField('Brief to disclose',brief);
    await grantField('Return conditions to disclose','Return a corrected notice.');
    // Exercise the direct acknowledgement in the public request journey and
    // the ambiguous write and recovery in the ordinary private journey.
    if(!publication)owner.beforeRequest={path:accessPath+'/create',method:'POST',unavailable:true};
    await press('Create participant link');
    assert.notEqual(creates[1].grant_id,creates[0].grant_id);
    assert.deepEqual(creates[1].indices,[0]);assert.equal(creates[1].brief,brief);
    if(!publication){
      assert(await locked());
      const held=await barrier(owner,'/participation/create');
      await pressWithoutWaiting('Retry same participant link');
      await held.wait();await held.release('disconnect');
      assert(await locked());assert.deepEqual(creates[2],creates[1]);
      await refreshGrant(true);
      await press('Create participant link');assert.equal(creates.length,3);
      assert(await owner.eval("[...document.querySelectorAll('#exchange-list button')].find(b=>b.textContent==='Edit as a new link').hidden"));
      // A new document loses all in-memory input. Keep only a scoped
      // operation ID and digest. Never replay a form reconstructed from defaults.
      const original=creates[2],pageURL=await owner.eval('location.href');
      const marker=()=>owner.eval(`Object.values(sessionStorage).find(value=>value.includes(${JSON.stringify(original.grant_id)}))??null`);
      const raw=await marker();assert(raw);
      assert.deepEqual(Object.keys(JSON.parse(raw)).sort(),['digest','grant_id']);
      assert.equal(JSON.parse(raw).grant_id,original.grant_id);
      assert.match(JSON.parse(raw).digest,/^sha256:[a-f0-9]{64}$/);
      owner.handlers.push(confirm);
      try{await navigate(owner,'about:blank');await navigate(owner,pageURL);}finally{owner.handlers.splice(owner.handlers.indexOf(confirm),1);}
      await wait(()=>owner.eval("typeof saved!=='undefined'&&saved?.work_id==="+JSON.stringify(seed.work_id)+"&&!busy"),'owner reopened after losing the link response');
      await owner.eval("[...document.querySelectorAll('#exchange-list summary')].find(e=>e.textContent==='Participant access for this request').click()");
      await wait(()=>owner.eval("!!document.querySelector('#exchange-list fieldset')&&!busy"),'reopened access controls in a new document');
      assert(await locked());assert.equal(await marker(),raw);
      assert(await owner.eval("[...document.querySelectorAll('#exchange-list button')].every(b=>!b.checkVisibility()||b.matches(':disabled')||!['Retry same participant link','Create participant link','Edit as a new link'].includes(b.textContent))"));
      owner.beforeRequest={path:accessPath,method:'GET',unavailable:true};
      await press('Check link outcome');assert.equal(owner.beforeRequest,null);
      assert(await locked());assert.equal(await marker(),raw);
      await press('Check link outcome');
      assert.equal(await marker(),null);assert.equal(creates.length,3);
      assert.match(await owner.eval("document.querySelector('#exchange-list [role=status]').textContent"),/Participant link saved/);
      checks.push('A full page reload keeps an unresolved participant link locked through a failed lookup. A matching record clears the ID and digest without sending another request to create a link.');
    }else assert.equal(creates.length,2);
    assert.equal(await locked(),false);
    const rows=await grants();assert.equal(rows.length,1);
    assert.equal(rows[0].id,creates[1].grant_id);assert.equal(rows[0].disclosure.brief,brief);
    assert.deepEqual(rows[0].disclosure.files.map(f=>f.original.file.name),['notice.md']);
    assert.equal(rows[0].expires,creates[1].expires);
    checks.push('Refreshing the saved work retains one exact pending link through empty or failed record reads, including cancellation of a separate draft.');
    checks.push('Unconfirmed access locks the original selection. A new draft changes the selection and ID. '+
      (publication?'One matching link is acknowledged directly.':'An exact retry preserves the body and a lost response resolves to one matching link.'));
  }finally{owner.handlers.splice(owner.handlers.indexOf(observe),1);}
  const link=await owner.eval("[...document.querySelectorAll('#exchange-list a')].find(e=>e.href.includes('/participate/'))?.href");assert(link);
  const id=link.split('/').at(-1),p=await participant();
  const checkPublishedReturn=publication?await publication({seed,grant:{id,link}}):null;
  await p.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_PARTICIPANT_SESSION,url:origin,httpOnly:true,sameSite:'Strict'});
  await navigate(p,link);await wait(()=>p.eval("typeof state!=='undefined'&&!!state&&!busy"),'participant entry');
  assert.equal(await p.eval("document.body.innerText.includes('PRIVATE_')"),false);
  assert.equal(await p.eval('state.items[0].files.length'),1);
  const cookies=(await p.send('Network.getCookies',{urls:[origin]})).cookies;
  assert(!cookies.some(c=>c.value===local.env.LOCAL_SESSION),'participant context cannot borrow owner cookie');
  for(const width of [390,768,1200]){await p.send('Emulation.setDeviceMetricsOverride',{width,height:860,deviceScaleFactor:1,mobile:width===390});
    assert(await p.eval('document.documentElement.scrollWidth<=innerWidth+1'),'participant viewport '+width);}
  await p.eval("[...document.querySelectorAll('#files button')].find(b=>b.textContent==='Read notice.md').click()");await settled(p);
  assert.match(await p.eval("$('files').innerText"),/north entrance/);
  await p.eval("[...document.querySelectorAll('#files button')].find(b=>b.textContent==='Edit notice.md').click()");await settled(p);
  await set(p,'find','Workshop starts at 18:30. Use the north entrance.');
  const returned='Arrive at 18:00 for the 18:30 workshop. Use the east ramp for step-free access.';
  await set(p,'replacement',returned);await set(p,'message','Corrected the arrival and accessible entrance.');await set(p,'next','Confirm the room and publish the notice.');
  const lost=await barrier(p,'/api/participation/'+id+'/save');await click(p,'send');await lost.wait();await lost.release('disconnect');
  assert.equal(await p.eval('!!pending'),true);assert.equal(await p.eval("$('recovery').checkVisibility()"),true);
  await pendingSummaryReady(p,wait);
  // Reload the same participant context: IndexedDB supplies the exact prior
  // return, and only resolution is sent. No replacement answer is generated.
  await navigate(p,link);await wait(()=>p.eval("typeof state!=='undefined'&&!!state&&!busy&&!pending"),'participant reconciles saved return');
  assert.match(await p.eval("$('returned').innerText"),/Corrected the arrival/);
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(seed.work_id).first()).n,3);
  const setup=(await p.eval("json('/setup')")),setupPath=path.join(folder,'participant.json');await writeFile(setupPath,JSON.stringify(setup),{mode:0o600});
  const env={...process.env,AUGNES_WEB_ORIGIN:origin,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+local.env.LOCAL_PARTICIPANT_SESSION};
  async function cli(label,args,expectedExit=0){let stdout='',stderr='';const result=await runCanonicalChild({suite:'web-planning-browser',label:'participant-'+label,command:process.execPath,cwd:process.cwd(),env,
    args:['apps/augnes_apps/scripts/file-exchange.mjs',setupPath,...args],timeoutMs:10000,stdout:{write:b=>{stdout+=b;}},stderr:{write:b=>{stderr+=b;}}});
    assert.equal(result.exit_code,expectedExit,stderr);if(!expectedExit)assert.equal(canonicalChildAcceptanceFailure(result,{requireNaturalExit:true}),null,stderr);return expectedExit?stderr:JSON.parse(stdout);}
  const listed=await cli('fresh-list',['list']);assert.equal(listed.items.length,2);assert(!JSON.stringify(listed).includes('PRIVATE_'));
  const exact=await cli('fresh-read',['read',String(seed.request.revision),'notice.md']);assert.match(exact.text,/north entrance/);
  await owner.eval('readExchanges()');await settled(owner);
  await owner.eval("[...document.querySelectorAll('#exchange-list button')].find(b=>b.textContent==='Inspect return and decide').click()");await settled(owner);
  assert.match(await owner.eval("$('return-basis').innerText"),/Corrected the arrival/);
  await set(owner,'return-mode','adapted');await set(owner,'return-name','attendee-notice.md');
  const output='Doors open 18:00 in Room B. The workshop starts 18:30. Use the east ramp for step-free access.\r\n';
  await set(owner,'return-text',output);await set(owner,'return-reason','PRIVATE_CHECKED_REASON');await set(owner,'return-next','PRIVATE_OWNER_NEXT');
  await set(owner,'return-destination','new');await set(owner,'return-goal','PRIVATE_FOLLOW_ON');
  await click(owner,'return-share');await set(owner,'return-public-reason','Used your arrival time and east-ramp instructions; added the confirmed room.');await set(owner,'return-public-next','No further work is requested.');
  await click(owner,'return-prepare');await settled(owner);const destination=await owner.eval('returnPrepared.work_id');
  assert.match(await owner.eval("$('return-preview').innerText"),/Shared with participant/);
  await click(owner,'return-commit');await settled(owner);assert.match(await owner.eval("$('return-status').innerText"),/Saved adapted/);
  const stored=JSON.parse((await local.db.prepare('SELECT envelope FROM web_planning_revision WHERE work_id=? ORDER BY revision DESC LIMIT 1').bind(destination).first()).envelope);
  const body=await local.db.prepare('SELECT hex(body) data FROM web_planning_file WHERE work_id=? AND digest=?').bind(destination,stored.return_use.output.digest).first();
  // Textareas normalize CRLF to LF; these are the actual authored output bytes.
  const actualOutput=Buffer.from(body.data,'hex').toString();assert.equal(actualOutput,output.replaceAll('\r\n','\n'));
  const feedback=await cli('fresh-feedback',['feedback']);assert.equal(feedback.feedback[0].disposition,'adapted');
  assert(!JSON.stringify(feedback).includes('PRIVATE_'));assert(!JSON.stringify(feedback).includes(destination));
  const fresh=await participant();await fresh.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_PARTICIPANT_SESSION,url:origin,httpOnly:true,sameSite:'Strict'});
  await navigate(fresh,link);await wait(()=>fresh.eval("typeof state!=='undefined'&&!!state&&!busy"),'fresh participant feedback');
  assert.match(await fresh.eval("$('feedback').innerText"),/Used your arrival time/);assert.equal(await fresh.eval("document.body.innerText.includes('PRIVATE_')"),false);
  const downloadPath=path.join(folder,'actual-return.md');const returnedItem=listed.items[1];await cli('exact-download',['get',String(returnedItem.ref.revision),'notice.md',downloadPath]);
  assert.equal(await readFile(downloadPath,'utf8'),returned+'\r\n');
  await checkPublishedReturn?.();
  await owner.eval("[...document.querySelectorAll('#exchange-list summary')].find(e=>e.textContent==='Participant access for this request').click()");await settled(owner);
  await owner.eval("[...document.querySelectorAll('#exchange-list button')].find(b=>b.textContent==='Refresh access records').click()");await settled(owner);
  // Application approval can add another grant to this same request.
  await owner.eval(`(()=>{
    const anchor=[...document.querySelectorAll('#exchange-list a')].find(a=>a.href===${JSON.stringify(link)});
    const row=anchor?.closest('article');
    const button=row&&[...row.querySelectorAll('button')].find(b=>b.textContent==='End access');
    if(!button)throw new Error('End access is unavailable for the original participant grant');
    button.click();
  })()`);await settled(owner);
  await click(fresh,'refresh');await settled(fresh);assert.equal(await fresh.eval('accessLost'),true);assert.equal(await fresh.eval("$('files').children.length+$('feedback').children.length"),0);
  const accessNotice=await fresh.eval("$('status').innerText");
  assert.match(accessNotice,/access .*may have ended/i);
  assert.match(accessNotice,/pending return/i);
  assert.match(await cli('revoked-read',['list'],1),/participation_unavailable/);
  // A real committed answer loses its acknowledgement, then access ends before
  // reconciliation. Reopening exposes only the already-local recovery copy.
  const recoveryGrant=await owner.eval(`(async()=>{
    const base='/api/work/'+${JSON.stringify(seed.work_id)},head=(await api(base)).saved;
    const value='Confirm the workshop room.',data=new TextEncoder().encode(value);
    const event=await api(base+'/exchanges/save',{kind:'request',basis:null,expected:binding(head),request_key:crypto.randomUUID(),message:'PRIVATE_RECOVERY_REQUEST',next_action:'PRIVATE_RECOVERY_NEXT',files:[{name:'room.md',media_type:'text/plain',bytes:data.length,digest:await exchangeDigest(data),data:btoa(value)}]});
    return api(base+'/participation/create',{grant_id:crypto.randomUUID(),request:event.item.ref,expected:event.head,recipient:${JSON.stringify(participantEmail)},brief:'Confirm the room.',next_action:'Return a review.',indices:[0],expires:Date.now()+86400000});
  })()`);
  const recovery=await participant();await recovery.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_PARTICIPANT_SESSION,url:origin,httpOnly:true,sameSite:'Strict'});
  await navigate(recovery,recoveryGrant.link);await wait(()=>recovery.eval("typeof state!=='undefined'&&!!state&&!busy"),'recovery request');
  await set(recovery,'message','Room confirmed.');await set(recovery,'review','The confirmed room is Room B.');await set(recovery,'next','Owner: check the booking.');
  const interrupted=await barrier(recovery,'/api/participation/'+recoveryGrant.id+'/save');await click(recovery,'send');await interrupted.wait();await interrupted.release('disconnect');
  await settled(recovery);const pendingCopy=await recovery.eval('pending');assert(pendingCopy);
  await pendingSummaryReady(recovery,wait);
  await owner.eval(`api('/api/work/'+${JSON.stringify(seed.work_id)}+'/participation/revoke',{grant_id:${JSON.stringify(recoveryGrant.id)}})`);
  await navigate(recovery,recoveryGrant.link);await wait(()=>recovery.eval("document.getElementById('recover')?.hidden===false"),'ended access local recovery');
  assert.match(await recovery.eval('document.body.innerText'),/saved status is unknown/);
  assert(!await recovery.eval("document.body.innerText.includes('PRIVATE_')"));
  const recoveryFolder=path.join(folder,'recovery');await mkdir(recoveryFolder);
  await recovery.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:recoveryFolder});await click(recovery,'recover');
  await wait(async()=>{try{return JSON.parse(await readFile(path.join(recoveryFolder,'augnes-pending-return.json'),'utf8')).body.request_key===pendingCopy.request_key;}catch{return false;}},'exact recovery file');
  assert.deepEqual(JSON.parse(await readFile(path.join(recoveryFolder,'augnes-pending-return.json'),'utf8')).body,pendingCopy);
  console.log(JSON.stringify({participant_browser_output:{original:exact.text,returned:returned+'\r\n',saved_output:actualOutput,feedback:feedback.feedback,owner_cookie_shared:false,authentication:'separate local fixture cookies in isolated Chrome contexts',hosted_adoption:false}}));
  checks.push('Owner disclosure controls -> separate participant Chrome edit -> real lost acknowledgement and persisted-draft reload -> actual private follow-on adaptation -> fresh participant browser/CLI feedback -> revocation and ended-access local recovery; 390/768/1200 widths');
}
