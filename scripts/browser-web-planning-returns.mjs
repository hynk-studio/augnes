import { checkWorkChronicle } from './browser-web-planning-chronicle.mjs';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { runCanonicalChild,canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';

// Real inspector and private reads. The two short JSON plans are scripted
// fixtures, including a plausible but incorrect claim about the old capacity.
export async function checkReturnViews(c,wait,requests) {
  const start=requests.length;
  const unchanged=()=>c.eval("JSON.stringify([inputEpoch,returnEdited,returnPrepared,returnMarker,$('return-reason').value,$('return-text').value,saved.fingerprint])");
  const before=await unchanged();
  assert.ok(await c.eval("$('return-basis').innerText.includes('Room limit 24') && !$('return-views').open"));
  await c.eval("$('return-views').open=true");
  await wait(()=>c.eval("!!$('return-views').querySelector('input[type=file]')"),'optional view controls');
  const raw=await c.eval("$('return-views').querySelector('pre').textContent");
  const {scope,events}=JSON.parse(raw);
  assert.equal(scope.file_digest,events.returned.file.digest);
  assert.equal(events.returned.file.name,'seat-plan.md');
  // An ordinary work save can follow the return before inspection. Check each
  // event against its saved revision, even when two share a snapshot.
  const history=await c.eval(`(async()=>{
    const {revisions}=await api('/api/work/'+work+'/history');
    return revisions.map(({revision,fingerprint,recorded_at})=>({revision,fingerprint,recorded_at}));
  })()`);
  assert.equal(events.returned.revision,await c.eval('returnView.returned.ref.revision'));
  assert.equal(events.current.revision,history.at(-1).revision);
  for(const id of ['basis','request','returned','current']){
    const {revision,fingerprint,recorded_at}=events[id];
    assert.deepEqual({revision,fingerprint,recorded_at},history.find(r=>r.revision===revision),id);
  }
  assert.doesNotMatch(raw,/Keep the loading door clear|pack one kit|request_key|download|contributor/);
  // This comparison uses the saved records before either agent supplies a
  // view. Each side stays bound to the same inspection across later imports.
  const compare=`[...$('return-views').querySelectorAll('[data-condition]')].map(row=>
    [row.dataset.condition,...[...row.children].map(side=>[...side.querySelectorAll('li')].map(item=>item.textContent))])`;
  const expected=[
    ['success_criteria',['Set 32 guest places'],['Room limit 24, including 2 staff; mezzanine closed']],
    ['notes',[],['Keep the loading door clear.']]
  ];
  assert.deepEqual(await c.eval(compare),expected);
  assert.ok(await c.eval(`(()=>{
    const panel=$('return-views').querySelector('.saved-comparison');
    panel.open=true;
    const link=panel.querySelectorAll('button')[1];
    link.click();
    const reached=document.activeElement===$('return-conditions');
    $('return-view-back').click();
    return reached && document.activeElement===link;
  })()`));
  assert.ok(await c.eval(`(()=>{
    const link=Array.from($('return-views').querySelectorAll('button')).find(b=>b.textContent.includes('1 note outside packet'));
    link?.click();
    const visible=document.activeElement===$('return-conditions') && document.activeElement.innerText.includes('Keep the loading door clear');
    $('return-view-back')?.click();
    return visible;
  })()`));
  const row={label:'Check seating',text:'Compare with the latest conditions',refs:['returned']};
  const screen={title:'Original count',lead:'There is room for all 32 guests',refs:['basis'],blocks:[
    {kind:'notes',title:'Original plan',items:[row,row]},
    {kind:'checklist',title:'Follow up',items:[row,row]}
  ]};
  const plan={v:2,packet:createHash('sha256').update(raw).digest('hex'),scope,workspace:screen,
    chronicle:{...screen,title:'Reported events'}};
  const load=(index,value)=>c.eval(`(async()=>{
    const input=$('return-views').querySelectorAll('input[type=file]')[${index}];
    const files=new DataTransfer();
    files.items.add(new File([${JSON.stringify(JSON.stringify(value))}],'opinion.json'));
    input.files=files.files;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    await input.onchange();
  })()`);
  const contains=text=>c.eval(`$('return-views').textContent.includes(${JSON.stringify(text)})`);
  await load(0,plan);
  assert.ok(await contains(screen.lead));
  assert.ok(await contains('Uncited'));
  await c.eval(`(()=>{
    const root=$('return-views');
    root.querySelector('input[type=checkbox]').click();
    const event=Array.from(root.querySelectorAll('details')).find(d=>d.firstElementChild.textContent.startsWith('Work at inspection'));
    event.open=true;
    event.querySelector('button').focus();
  })()`);
  const review={...plan,workspace:{...screen,lead:'Count staff in the new limit',refs:['current']}};
  await load(1,review);
  assert.deepEqual(await c.eval(compare),expected);
  assert.ok(await c.eval("$('return-views').querySelector('.saved-comparison').open"));
  assert.ok(await contains(review.workspace.lead));
  assert.ok(await contains('Both cite'));
  assert.ok(await contains('Review cites · 1 note outside packet'));
  assert.ok(await c.eval("document.activeElement.closest('#return-views details')?.open"));
  await c.eval("document.activeElement.click()");
  assert.ok(await c.eval("document.activeElement===$('return-conditions')"));
  await c.eval("$('return-view-back').click()");
  assert.ok(await c.eval("document.activeElement.closest('#return-views details')?.open"));
  await load(1,{...review,scope:{...scope,revision:scope.revision-1}});
  assert.equal(await contains(review.workspace.lead),false);
  assert.ok(await contains(screen.lead));
  await load(0,{...plan,workspace:{...screen,refs:['outside']}});
  assert.equal(await contains(screen.lead),false);
  await c.eval("$('return-views').open=false");
  await wait(()=>c.eval("!$('return-views').querySelector('input')"),'preview discarded');
  assert.equal(await unchanged(),before);
  assert.deepEqual(requests.slice(start).filter(r=>r.method!=='GET' && !r.path.endsWith('/capacity')).map(r=>r.path),[]);
}

// The producer is a scripted fixture. The consumers use visible Chrome controls
// and independent owner CLI processes against the very same private local D1.
export async function browserReturnedFiles({c,fresh,origin,env,root,click,set,settled,wait,navigate,barrier,checks,requests}){
  const goal='Cedar Hall seating',later='Pack Cedar Hall seating kits',folder=path.join(root,'return-owner');
  await mkdir(folder);const srcSetup=path.join(folder,'source.json'),dstSetup=path.join(folder,'follow-on.json');
  const seed=await c.eval(`(async()=>{
    const def={goal:'Cedar Hall seating',success_criteria:['Set 32 guest places'],non_goals:['Keep the existing booking']};
    const first=await api('/api/drafts',{});const base='/api/work/'+first.work_id;
    let head=(await api(base+'/save',{ticket:first.ticket,definition:def,notes:[],files:[{name:'booking.txt',role:'source',data:btoa('Keep room B') }]})).saved;
    const file=async(name,text)=>{const b=new TextEncoder().encode(text);return {name,media_type:'text/plain',bytes:b.length,digest:await exchangeDigest(b),data:btoa(String.fromCharCode(...b))};};
    async function event(kind,basis,message,files){
      const v=await api(base+'/exchanges/save',{kind,basis,expected:binding(head),request_key:crypto.randomUUID(),message,next_action:kind==='return'?'Check the current room plan':'',files});
      head=v.head;return v.item;
    }
    const conditions=await event('request',null,'Confirm room capacity',[await file('capacity.txt','Can the hall take 32?')]);
    const seating=await event('request',null,'Plan the seating and aisles for the original count',[await file('brief.txt','Plan 32 guest places including mezzanine overflow.')]);
    await event('return',conditions.ref,'Venue update',[await file('capacity.txt','Room limit is 24 including two staff. The mezzanine is closed.')]);
    const current=(await api(base)).saved, t=await api(base+'/ticket',{expected:binding(current)});
    head=(await api(base+'/save',{ticket:t.ticket,definition:{...def,success_criteria:['Room limit 24, including 2 staff; mezzanine closed']},notes:[{text:'Keep the loading door clear.',source:'Venue owner',label:'Next check',provenance:'user_declaration',observed_at:null}],files:current.files})).saved;
    return event('return',seating.ref,'Late plan assumes the original room capacity',[await file('aisle.txt','Keep aisle C clear at 1.2 m. Mark it with blue tape.\\r\\n'),await file('seat-plan.md','Set 32 guest places; pack one kit per four guest places.'),await file('overflow.txt','Open the mezzanine for eight overflow places.')]);
  })()`);
  async function byTitle(page,title){const buttons="[...document.querySelectorAll('#work-list button')]";
    await wait(()=>page.eval(buttons+'.some(b=>b.textContent==='+JSON.stringify(title)+')'),'listed '+title);
    await page.eval(buttons+'.find(b=>b.textContent==='+JSON.stringify(title)+').click()');await settled(page);}
  async function inPanel(page,panel,label){const selector=JSON.stringify('#'+panel+' button');
    const expr='[...document.querySelectorAll('+selector+')].find(b=>b.textContent==='+JSON.stringify(label)+'&&b.checkVisibility())';
    await wait(()=>page.eval('!!'+expr),label);await page.eval(expr+'.click()');await settled(page);}
  async function inspectFile(page,name,opened=true){
    await page.eval(`(()=>{const link=[...document.querySelectorAll('#exchange-list a')].find(e=>e.download===${JSON.stringify(name)});[...link.closest('li').querySelectorAll('button')].find(b=>b.textContent==='Inspect return and decide').click()})()`);await settled(page);
    assert.equal(await page.eval("$('return-heading').checkVisibility() && document.activeElement===$('return-heading')"),opened);}
  await navigate(c,origin+'/');await byTitle(c,goal);
  await checkWorkChronicle(c,wait,requests);
  // Establish the ordinary no-op on a saved planning revision. An unrelated
  // form submission must never turn the return decision into an implicit save.
  await click(c,'save');await settled(c);const baseline=await c.eval('binding(saved)');
  await click(c,'save');await settled(c);assert.deepEqual(await c.eval('binding(saved)'),baseline);
  await byTitle(c,goal);
  await inspectFile(c,'seat-plan.md');
  await set(c,'return-mode','adapted');await set(c,'return-text','Label the six kits for the ground floor.');
  await set(c,'return-reason','The mezzanine is closed.');await set(c,'return-next','Print the six labels.');
  await set(c,'return-destination','new');await set(c,'return-goal','Cedar Hall kit labels');
  const draftState=()=>c.eval(`({visible:$('return-inspector').checkVisibility(),mode:$('return-mode').value,
    text:$('return-text').value,reason:$('return-reason').value,next:$('return-next').value,
    destination:$('return-destination').value,goal:$('return-goal').value,selection:returnView?.selection??null,
    preview:$('return-preview').textContent,prepared:!!returnPrepared,marker:!!returnMarker,
    recovery:$('return-recovery').checkVisibility(),base:binding(saved)})`);
  async function ordinaryWhileEditing(stage,action){
    const before=await draftState(),start=requests.length;await action();await settled(c);
    const after=await draftState();
    const writes=requests.slice(start).filter(r=>/\/(?:save|ticket|drafts|erase)$/.test(new URL(r.path,origin).pathname));
    console.log(JSON.stringify({return_draft_interaction:{stage,prior_text:before.text,visible:after.visible,text:after.text,
      rationale:after.reason,prepared:after.prepared,marker_visible:after.recovery,same_base:after.base.fingerprint===before.base.fingerprint,
      requests:writes.map(r=>({action:r.path.split('/').at(-1),return_choice:!!JSON.parse(r.body??'{}').return_choice})),status:await c.eval("$('status').innerText")}}));
    assert.deepEqual(after,before,'Ordinary action must preserve the selected return, its visible authored draft and reconciliation state: '+stage);
    assert.equal(writes.length,0,stage+' must refuse before sending another form');
    assert.match(await c.eval("$('status').innerText"),/return decision|return save/i);
  }
  await checkReturnViews(c,wait,requests);
  await ordinaryWhileEditing('no-op work Save',()=>click(c,'save'));
  await set(c,'goal','Local edit to check the loading door');
  await ordinaryWhileEditing('dirty work form submit',()=>c.eval("$('work-form').requestSubmit()"));
  assert.equal(await c.eval("$('goal').value"),'Local edit to check the loading door');
  // Type while a real response is paused. A ticket for earlier text must not
  // become actionable and a previously confirmed inspection must not erase new edits.
  const preview=await barrier(c,'/api/drafts');await click(c,'return-prepare');await preview.wait();
  const latestText='Label six kits for 22 seated guests on the ground floor.';
  await set(c,'return-text',latestText);await preview.release();
  assert.equal(await c.eval("$('return-text').value"),latestText);
  assert.equal(await c.eval("returnPrepared===null && !$('return-commit').checkVisibility()"),true);
  const priorSelection=(await draftState()).selection,inspect=await barrier(c,'/inspect-return');
  const confirmDiscard=m=>{if(m.method==='Page.javascriptDialogOpening')c.send('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});};
  c.handlers.push(confirmDiscard);
  try {
    await c.eval("[...[...document.querySelectorAll('#exchange-list a')].find(e=>e.download==='aisle.txt').closest('li').querySelectorAll('button')].find(b=>b.textContent==='Inspect return and decide').click()");
    await inspect.wait();await set(c,'return-reason','The closed mezzanine makes ground-floor labels necessary.');await inspect.release();
  } finally {c.handlers.splice(c.handlers.indexOf(confirmDiscard),1);}
  const edited=await draftState();
  assert.deepEqual(edited.selection,priorSelection);assert.equal(edited.text,latestText);assert.match(edited.reason,/ground-floor labels/);
  console.log(JSON.stringify({return_delayed_responses:{stale_preview_unavailable:true,inspection_retained_selection:true,text:edited.text,rationale:edited.reason}}));
  await click(c,'return-prepare');await settled(c);
  assert.equal((await draftState()).prepared,true);
  await ordinaryWhileEditing('prepared decision and ordinary Save',()=>click(c,'save'));
  await click(c,'erase');
  await ordinaryWhileEditing('confirm erasure while a decision is prepared',()=>click(c,'confirm-erase'));
  await click(c,'cancel-erase');
  c.beforeRequest={path:'/api/work/'+await c.eval('returnPrepared.work_id')+'/save',method:'POST',unavailable:true};
  await click(c,'return-commit');await settled(c);
  const pendingTicket=await c.eval('sessionStorage.getItem(returnKey(work))');
  await ordinaryWhileEditing('unresolved adaptation and ordinary Save',()=>click(c,'save'));
  assert.equal(await c.eval('sessionStorage.getItem(returnKey(work))'),pendingTicket);
  await click(c,'return-resolve');await settled(c);assert.equal(await c.eval("$('return-retry').checkVisibility()"),true);
  const citations=`[...document.querySelectorAll('#exchange-list a')].find(e=>e.download==='seat-plan.md').closest('li').querySelector('.return-references')`;
  await c.eval(citations+'.open=true');
  await wait(()=>c.eval(citations+".textContent.includes('No saved choice')"),'empty citations before the decision');
  const cursor=requests.length,followOn=await c.eval('returnPrepared.work_id'),source=await c.eval('work');
  assert.notEqual(followOn,source);
  c.beforeRequest={path:'/api/work/'+source+'/inspect-return',method:'POST',unavailable:true};
  await click(c,'return-retry');await settled(c);assert.equal(c.beforeRequest,null);
  const notice=await c.eval("$('return-status').innerText");
  assert.match(notice,/Saved adapted/);assert(notice.includes(followOn));assert.doesNotMatch(notice,/Refresh saved version/);
  assert(await c.eval("!returnMarker&&!returnPrepared&&!$('return-preview').textContent&&!$('return-decisions').children.length&&!$('return-more').checkVisibility()&&$('return-commit').hidden&&$('return-recovery').hidden"));
  assert.equal(await c.eval(citations+".textContent.includes('No saved choice')"),false);
  await inPanel(c,'return-status','Recheck this returned file');
  assert.deepEqual(await c.eval('returnView.selection'),priorSelection);
  assert(await c.eval(`[...$('return-decisions').querySelectorAll('article')].some(d=>d.dataset.destinationWork===${JSON.stringify(followOn)})`));
  await c.eval(citations+'.open=true');
  await wait(()=>c.eval(citations+'.textContent.includes('+JSON.stringify(followOn)+')'),'fresh citation of the confirmed follow-on');
  assert.equal(requests.slice(cursor).filter(r=>r.path.endsWith('/save')).length,1);
  checks.push('A saved follow-on replaces its preview and stale decision list even if the source inspection fails. Rechecking the same file finds the destination without resubmission.');
  assert.equal(await c.eval("$('goal').value"),'Local edit to check the loading door');
  const committed=requests.filter(r=>r.path.endsWith('/save')).map(r=>JSON.parse(r.body??'{}').return_choice).filter(Boolean);
  assert.equal(committed.at(-1).text,latestText);assert.equal(committed.at(-1).rationale,edited.reason);
  await set(c,'goal',goal);await click(c,'save');await settled(c);
  assert.equal(await c.eval('returnMarker'),null);await byTitle(c,goal);
  checks.push('Ordinary no-op and edited work Save, prepared and unresolved return decisions preserve visible text, choice, rationale and the original retry');
  const start=requests.length;await inspectFile(c,'aisle.txt');
  assert.match(await c.eval("$('return-basis').innerText"),/Plan the seating and aisles.*[\s\S]*Room limit 24/);
  await c.eval("[...$('return-basis').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Read aisle.txt as text').click()");await settled(c);
  const aisle=await c.eval("Array.from($('return-basis').querySelectorAll('pre')).at(-1).textContent");assert.equal(aisle,'Keep aisle C clear at 1.2 m. Mark it with blue tape.\r\n');
  assert.equal(requests.slice(start).filter(r=>/\/(save|drafts|ticket)$/.test(new URL(r.url??origin+r.path,origin).pathname)).length,0);
  await set(c,'return-reason','The 1.2 m aisle still applies to the smaller room.');await set(c,'return-limits','Ground floor only');
  await set(c,'return-checks','Compared the venue update with the marked aisle.');await set(c,'return-next','Mark aisle C with blue tape before seating.');
  await click(c,'return-prepare');await settled(c);assert.match(await c.eval("$('return-preview').innerText"),/Prepared, not saved.*Cedar Hall seating/);
  // A current-work preview and an ordinary edit would block each other.
  // Allow inspection without offering a second edit, including to Agent view.
  const beforeChronicle=await draftState();
  await click(c,'open-chronicle');
  await wait(()=>c.eval("!!document.querySelector('#work-chronicle .ch-selected')"),'read during return preview');
  assert.equal(await c.eval("!!document.querySelector('.ch-pick')||$('work-chronicle').innerText.includes('Add to draft')"),false);
  await c.eval("document.querySelector('#chronicle-actions button:last-child').click()");
  await wait(()=>c.eval("!!document.querySelector('.ch-agent pre')"),'read-only actions');
  const allowed=await c.eval("JSON.parse(document.querySelector('.ch-agent pre').textContent).allowed_actions");
  assert(allowed.includes('inspect')&&!allowed.includes('stage_note_in_workspace')&&!allowed.includes('choose_evidence_for_decision'));
  await click(c,'chronicle-close');
  assert.deepEqual(await draftState(),beforeChronicle);
  assert.equal(await c.eval('dirty'),false);
  const before=await c.eval("({work,base:binding(saved),notes:saved.sources,files:saved.files})");
  c.beforeRequest={path:'/api/work/'+before.work+'/save',method:'POST',unavailable:true};
  await click(c,'return-commit');await settled(c);
  assert.equal(await c.eval("$('return-recovery').checkVisibility() && !sessionStorage.getItem(returnKey(work)).includes('Keep aisle C clear at')"),true);
  const onDialog=m=>{if(m.method==='Page.javascriptDialogOpening')c.send('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});};c.handlers.push(onDialog);
  const priorDocument=(await c.send('Page.getFrameTree')).frameTree.frame;
  assert.equal(await c.eval('location.hash'),'#work='+before.work);
  try{
    await c.send('Page.reload');
    await wait(async()=>{
      const {frameTree:{frame}}=await c.send('Page.getFrameTree');
      return frame.id===priorDocument.id&&frame.loaderId&&frame.loaderId!==priorDocument.loaderId&&
        await c.eval("document.readyState==='complete'&&typeof work!=='undefined'&&!busy&&!!document.querySelector('#work-list button')");
    },'reloaded private entry');
  }
  finally{c.handlers.splice(c.handlers.indexOf(onDialog),1);}
  // The work link now restores the exact saved edition without a second click.
  assert.deepEqual(await c.eval("({work,goal:saved?.definition.goal,base:binding(saved),recovery:$('return-recovery').checkVisibility()})"),
    {work:before.work,goal,base:before.base,recovery:true});
  // A live retry must disappear as soon as expiry is known, even when
  // the follow-up source read cannot establish whether release is safe.
  await click(c,'return-resolve');await settled(c);assert(await c.eval("$('return-retry').checkVisibility()"));
  const expiredOutcome={method:'POST',path:'/api/work/'+before.work+'/resolve',response:{status:200,data:{outcome:'unknown',saved:null,head:before.base,ticket_expired:true}}};
  const sourceRead=await barrier(c,'/api/work/'+before.work);
  c.beforeRequest=expiredOutcome;
  await click(c,'return-resolve');await sourceRead.wait();
  const retryWhileReading=await c.eval("$('return-retry').checkVisibility()");
  await sourceRead.release('unavailable');assert.equal(c.beforeRequest,null);
  assert(await c.eval("!!returnMarker&&$('return-retry').hidden&&$('return-reenter-field').hidden&&$('return-abandon').hidden&&$('return-resolve').checkVisibility()&&$('return-status').textContent.includes('expired')"));
  assert.equal(retryWhileReading,false);
  // Check a successful source read and restore the real live fixture.
  c.beforeRequest=expiredOutcome;
  await click(c,'return-resolve');await settled(c);assert.equal(c.beforeRequest,null);
  assert(await c.eval("!!returnMarker&&$('return-retry').hidden&&$('return-abandon').hidden&&$('return-status').textContent.includes('expired')"));
  await click(c,'return-resolve');await settled(c);assert.equal(await c.eval("$('return-retry').checkVisibility()&&!$('return-abandon').checkVisibility()"),true);
  const lost=await barrier(c,'/api/work/'+before.work+'/save');await click(c,'return-retry');await lost.wait();await lost.release('disconnect');await settled(c);
  assert.equal(await c.eval("$('return-recovery').checkVisibility()"),true);assert.equal(await c.eval('saved.fingerprint'),before.base.fingerprint);
  const refresh=await barrier(c,'/api/work/'+before.work);await click(c,'return-resolve');await refresh.wait();
  await set(c,'goal','Keep the van checklist open while checking the saved aisle.');await refresh.release();
  assert.deepEqual(await c.eval("({text:$('goal').value,dirty,base:saved.fingerprint})"),
    {text:'Keep the van checklist open while checking the saved aisle.',dirty:true,base:before.base.fingerprint});
  assert.match(await c.eval("$('return-status').innerText"),/Saved unchanged/);
  console.log(JSON.stringify({return_acknowledgement_refresh:{saved_notice_visible:true,draft_retained:true,original_base:before.base.fingerprint}}));
  c.handlers.push(onDialog);try{await byTitle(c,goal);}finally{c.handlers.splice(c.handlers.indexOf(onDialog),1);}
  const retained=await c.eval('saved');assert.equal(retained.revision,before.base.revision+1);assert.equal(retained.return_use.decision,'unchanged');
  assert.deepEqual(retained.sources,before.notes);assert.deepEqual(retained.files[0],before.files[0]);assert.equal(retained.files[1].digest,seed.files[0].digest);
  checks.push('Return inspection is read-only; genuine lost acknowledgement resolves one current revision with exact returned bytes and untouched notes/files');
  // The same returned package has an adopted aisle and a second, undecided file.
  const reconsider=()=>inPanel(c,'exchange-list','Reconsider current use');
  const consumerDraft=()=>c.eval("({context:$('reassessment-context').value,reason:$('reassessment-reason').value,preview:$('reassessment-preview').textContent,prepared:reassessmentPrepared,visible:$('reassessment-panel').checkVisibility(),base:binding(saved)})");
  async function protectConsumer(){
    const prior=await consumerDraft(),at=requests.length;
    assert(prior.visible&&prior.reason);
    await inspectFile(c,'seat-plan.md',false);
    assert.match(await c.eval("$('status').textContent"),/consumer decision/);
    assert(await c.eval("$('return-inspector').hidden && !returnPrepared && !returnMarker"));
    assert.deepEqual(await consumerDraft(),prior);
    assert(!requests.slice(at).some(r=>/\/(save|ticket|inspect-return)$/.test(r.path)));
  }
  await reconsider();
  await set(c,'reassessment-context','Keep the current aisle clear.');
  await set(c,'reassessment-reason','The smaller guest count still needs this aisle.');
  await protectConsumer();
  await click(c,'reassessment-list');await settled(c);await set(c,'reassessment-work',retained.work_id);
  await click(c,'reassessment-files');await settled(c);
  const evidence=await c.eval("[...$('reassessment-evidence').options].find(o=>o.textContent.includes('return')&&o.textContent.includes('aisle.txt')).value");
  await set(c,'reassessment-evidence',evidence);await click(c,'reassessment-inspect');await settled(c);
  await set(c,'reassessment-next','Check the aisle markings.');
  await click(c,'reassessment-preview-button');await settled(c);
  const unchanged=await consumerDraft();assert(unchanged.prepared);
  await click(c,'reassessment-files');await settled(c);
  assert.equal(await c.eval("$('reassessment-evidence').value"),evidence);
  assert.deepEqual(await consumerDraft(),unchanged);
  // Choose a different file while history is in flight. Its exact occurrence
  // must win, and the prior comparison must not authorize the new choice.
  const otherFile=await c.eval("[...$('reassessment-evidence').options].find(o=>o.textContent.includes('return')&&o.textContent.includes('seat-plan.md')).value");
  const reload=await barrier(c,'/api/work/'+retained.work_id+'/history');
  await click(c,'reassessment-files');await reload.wait();
  try{await set(c,'reassessment-evidence',otherFile);}finally{await reload.release();}
  assert.equal(await c.eval("$('reassessment-evidence').value"),otherFile);
  assert(await c.eval("!reassessmentView.selection&&!reassessmentPrepared&&!$('reassessment-selected').textContent&&$('reassessment-save').hidden"));
  assert.equal((await consumerDraft()).reason,unchanged.reason);
  await click(c,'reassessment-inspect');await settled(c);
  await click(c,'reassessment-preview-button');await settled(c);
  const chosen=(await consumerDraft()).prepared.intent.selection.evidence;
  assert.deepEqual({ref:chosen.ref,kind:chosen.kind,index:chosen.index},JSON.parse(otherFile));
  checks.push('Listing evidence preserves an unchanged preview. A new selection during the read keeps its exact file and requires its own comparison.');
  await protectConsumer();
  const refuseDiscard=m=>{if(m.method==='Page.javascriptDialogOpening')void c.send('Page.handleJavaScriptDialog',{accept:false});};
  c.handlers.push(refuseDiscard);
  try{await click(c,'reassessment-close');}finally{c.handlers.splice(c.handlers.indexOf(refuseDiscard),1);}
  assert((await consumerDraft()).prepared);
  c.handlers.push(onDialog);
  try{await click(c,'reassessment-close');}finally{c.handlers.splice(c.handlers.indexOf(onDialog),1);}
  assert.equal(await c.eval('reassessmentView'),null);
  // Switch from an untouched inspector, then try the opposite order.
  await reconsider();await inspectFile(c,'seat-plan.md');
  assert(await c.eval("$('reassessment-panel').hidden"));
  await set(c,'return-mode','deferred');await set(c,'return-reason','Review the room first.');
  await set(c,'return-next','Measure the aisle.');
  for(const prepared of [false,true]){
    if(prepared){await click(c,'return-prepare');await settled(c);}
    const prior=await draftState();assert.equal(prior.prepared,prepared);
    await reconsider();
    assert.deepEqual(await draftState(),prior);
    assert(await c.eval("$('reassessment-panel').hidden"));
  }
  const heldDecision=await barrier(c,'/save');
  await click(c,'return-commit');await heldDecision.wait();await heldDecision.release('disconnect');
  const unresolved=await draftState();assert(unresolved.marker);
  await reconsider();assert.deepEqual(await draftState(),unresolved);
  await click(c,'return-resolve');await settled(c);
  const deferred=await c.eval('saved');
  assert.equal(deferred.predecessor,retained.fingerprint);
  assert.equal(deferred.return_use.decision,'deferred');assert.equal(deferred.return_use.index,1);
  assert.deepEqual(deferred.files,retained.files);
  checks.push('Edited, prepared and pending decisions protect each other in both orders. Explicit discard allows the second file to settle once after a lost reply.');
  // A successful POST and a failed read of the new head are separate events.
  async function failRefresh(action,kind,revision){
    const at=requests.length,path='/api/work/'+before.work;
    c.beforeRequest={path,method:'GET',unavailable:true};
    await click(c,action);await settled(c);assert.equal(c.beforeRequest,null);
    const notice=await c.eval(`$('${kind}-status').textContent`);
    assert.match(notice,/Saved /);assert(notice.includes('revision '+revision));assert.match(notice,/Refresh saved version/);
    assert.doesNotMatch(notice,/not confirmed|unknown|check this exact save/i);
    assert(await c.eval("!returnMarker&&!reassessmentRows.length&&!sessionStorage.getItem(returnKey(work))&&$('return-recovery').hidden&&$('reassessment-recovery').hidden"));
    assert.equal(await c.eval('saved.revision'),revision);
    await click(c,'refresh-work');await settled(c);
    assert.equal(await c.eval('saved.revision'),revision);
    assert.equal(requests.slice(at).filter(r=>r.path===path+'/save'||r.path===path+'/reassessment-save').length,1);
  }
  await inspectFile(c,'seat-plan.md');
  await set(c,'return-mode','declined');await set(c,'return-reason','The hall has no overflow space.');
  await set(c,'return-next','Use the revised seating plan.');
  await click(c,'return-prepare');await settled(c);
  await failRefresh('return-commit','return',deferred.revision+1);
  await reconsider();
  await click(c,'reassessment-list');await settled(c);await set(c,'reassessment-work',retained.work_id);
  await click(c,'reassessment-files');await settled(c);await set(c,'reassessment-evidence',evidence);
  await click(c,'reassessment-inspect');await settled(c);
  await set(c,'reassessment-context','The aisle remains available.');await set(c,'reassessment-reason','The same clearance is required.');
  await set(c,'reassessment-next','Check the blue markings.');
  await click(c,'reassessment-preview-button');await settled(c);
  await failRefresh('reassessment-save','reassessment',deferred.revision+2);
  checks.push('An acknowledged return decision or reassessment survives a failed reread. Refresh shows the same revision without a second write.');
  async function cli(label,args){let stdout='',stderr='';const ch=await runCanonicalChild({suite:'web-planning-browser',label:'return-owner-'+label,command:process.execPath,cwd:process.cwd(),env,
    args:['apps/augnes_apps/scripts/file-exchange.mjs',...args],timeoutMs:10000,stdout:{write:b=>{stdout+=b;}},stderr:{write:b=>{stderr+=b;}}});
    assert.equal(canonicalChildAcceptanceFailure(ch,{requireNaturalExit:true}),null,stderr);return JSON.parse(stdout);}
  const tasks=await cli('discover',['tasks']);assert(tasks.items.some(w=>w.goal===goal));
  await cli('select',['select',goal,srcSetup]);const catalogue=await cli('catalogue',[srcSetup,'list']);
  const late=catalogue.items.find(r=>r.kind==='return'&&r.message.includes('Late plan'));assert(late);
  const kept=await cli('read-current-output',[srcSetup,'read-saved',String(retained.revision),'aisle.txt']);assert.equal(kept.text,aisle);
  const see=async(name,tag)=>{const obs=path.join(folder,tag+'.json');return {obs,v:await cli('inspect-'+tag,[srcSetup,'inspect-return',String(late.ref.revision),name,obs])};};
  const {obs,v}=await see('seat-plan.md','seat-observation'),original=(await cli('read-original',[srcSetup,'read',String(late.ref.revision),'seat-plan.md'])).text;
  const [cap,staff]=v.current.definition.success_criteria[0].match(/\d+/g).map(Number);assert.match(original,/one kit per four/);
  const guests=cap-staff,kits=Math.ceil(guests/4),adapted='Pack '+kits+' kits of four for '+guests+' guest places; reserve '+staff+' staff places. Mark aisle C at 1.2 m.';
  async function prepare(label,observed,judgment,dest,newGoal){
    const file=path.join(folder,label+'-choice.json'),journal=path.join(folder,label+'-pending.json');await writeFile(file,JSON.stringify(judgment),{mode:0o600});
    const preview=await cli(label+'-preview',[srcSetup,'prepare-use',observed,file,dest,journal,...newGoal?[newGoal]:[]]);
    assert.equal(preview.status,'prepared, not saved');return journal;}
  const journal=await prepare('adapt',obs,{decision:'adapted',name:'pack-kits.md',text:adapted,rationale:'The old 32-seat plan conflicts with the 24-person limit; retain its kit ratio.',
    limits:'Ground-floor guest count only',reported_check:'Compared the stated capacities.',next_action:'Label six kits and keep two places for staff.'},'new',later);
  assert.equal((await cli('pending-not-saved',[srcSetup,'check-use',journal])).outcome,'unknown');
  const commit=await cli('follow-on-save',[srcSetup,'commit-use',journal]);assert.equal(commit.outcome,'saved');
  const prepared=commit.saved;assert.equal(prepared.revision,1);assert.notEqual(prepared.work_id,retained.work_id);
  assert.equal((await cli('confirm',[srcSetup,'check-use',journal])).saved.fingerprint,prepared.fingerprint);
  assert.equal((await cli('same-ticket',[srcSetup,'commit-use',journal])).saved.fingerprint,prepared.fingerprint);
  const obsolete=await see('overflow.txt','unused-observation');assert.match((await cli('read-overflow',[srcSetup,'read',String(late.ref.revision),'overflow.txt'])).text,/mezzanine/);
  const unused=await prepare('decline',obsolete.obs,{decision:'declined',rationale:'The venue closed the mezzanine after this request.',limits:'Recheck only if reopened',next_action:'Keep all guests on the ground floor.'},'current');
  const declined=(await cli('record-decline',[srcSetup,'commit-use',unused])).saved;assert.equal(declined.return_use.output,null);assert.deepEqual(declined.files,retained.files);
  await cli('find-follow-on',['select',later,dstSetup]);const reopened=await cli('read-follow-on',[dstSetup,'read-saved',String(prepared.revision),'pack-kits.md']);
  assert.equal(reopened.text,adapted);assert.equal(reopened.decision.output.digest,'sha256:'+createHash('sha256').update(adapted).digest('hex'));
  const recovered=await cli('read-recorded-origin',[dstSetup,'read-origin',String(prepared.revision)]);assert.equal(recovered.text,original);
  const sourceReview=(await see('seat-plan.md','after-use')).v;assert(sourceReview.decisions.some(d=>d.destination.work_id===prepared.work_id && d.destination.fingerprint===prepared.fingerprint));
  // A separate return can support a later decision without ever being the adopted file.
  const venue = catalogue.items.find(item => item.kind === 'return' && item.message === 'Venue update');
  const observed = path.join(folder, 'venue-observation.json'), judgment = path.join(folder, 'venue-judgment.json');
  const pendingUse = path.join(folder, 'venue-pending.json');
  await cli('observe-venue', [dstSetup, 'inspect-use', String(prepared.revision), srcSetup, String(venue.ref.revision), 'capacity.txt', 'return', observed]);
  await writeFile(judgment, JSON.stringify({ decision: 'retained', context: 'The kit count fits the confirmed venue.',
    rationale: 'The capacity includes two staff places.', limits: 'Ground floor only.', next_action: 'Label the six kits.' }), {mode: 0o600});
  await cli('prepare-venue', [dstSetup, 'prepare-reassessment', observed, judgment, pendingUse]);
  const cited = (await cli('record-venue', [dstSetup, 'commit-reassessment', pendingUse])).saved;
  const links = await cli('read-venue-references', [srcSetup, 'return-references', String(venue.ref.revision), 'capacity.txt']);
  assert.deepEqual(links.source.ref, venue.ref);
  assert.deepEqual(links.items.map(r => [r.kind, r.destination.fingerprint, r.use.fingerprint]),
    [['return_reassessment', cited.fingerprint, prepared.fingerprint]]);
  const panel = 'document.querySelector(' + JSON.stringify('#exchange-list a[href="' + venue.files[0].download + '"]') + ').closest("li").querySelector(".return-references")';
  await c.eval(panel + '.querySelector("summary").click()');
  await wait(() => c.eval(panel + '.querySelector("tbody tr") !== null'), 'later decision citing the venue return');
  await c.eval(panel + '.querySelector("tbody summary").click()');
  const text = await c.eval(panel + '.querySelector("tbody").innerText');
  for (const expected of [later, 'Reassessment evidence', 'retained', cited.fingerprint, 'Label the six kits.']) assert(text.includes(expected));
  await c.eval(panel + '.querySelector(\'a[href="#project-work-heading"]\').click()');
  assert.equal(await c.eval('document.activeElement.id'), 'project-work-heading');
  checks.push('Exact venue return leads the owner CLI and browser to the saved reassessment of a different adopted file');
  // A fresh browser finds the new work by title. Read both sets of bytes
  // in visible controls, while a later inspection preserves an unrelated draft.
  await navigate(fresh,origin+'/');await byTitle(fresh,later);
  await fresh.eval("[...$('exchange-list').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Read pack-kits.md as text').click()");await settled(fresh);
  assert.equal(await fresh.eval("$('exchange-list').querySelector('pre').checkVisibility() && $('exchange-list').querySelector('pre').textContent=== "+JSON.stringify(adapted)),true);
  await set(fresh,'goal','Local draft: confirm the transport van');const draftBefore=await fresh.eval("({work,base:binding(saved),goal:$('goal').value,dirty})");
  await inPanel(fresh,'exchange-list','Inspect recorded return');assert.match(await fresh.eval("$('return-basis').innerText"),/seat-plan.md/);
  await fresh.eval("[...$('return-basis').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Read seat-plan.md as text').click()");await settled(fresh);
  assert.equal(await fresh.eval("$('return-basis').querySelector('pre').checkVisibility() && $('return-basis').querySelector('pre').textContent"),original);
  assert.deepEqual(await fresh.eval("({work,base:binding(saved),goal:$('goal').value,dirty})"),draftBefore);
  checks.push('Fresh authenticated owner processes discover, compare, adapt, create, decline and recover exact origins; a fresh Chrome tab reopens both byte sets without disturbing a draft');
  const count=(await cli('final-catalogue',['tasks'])).items.filter(w=>w.goal===later).length;assert.equal(count,1);
  // Prepare a follow-on from the original return in the other editor.
  // Its ordinary unsaved goal must survive a change to that remote source.
  const followOnGoal='Schedule the remaining kits.';
  await set(fresh,'return-destination','new');await set(fresh,'return-goal',followOnGoal);
  await set(fresh,'return-reason','Retain the kit count.');await set(fresh,'return-next','Call the caterer.');
  await click(fresh,'return-prepare');await settled(fresh);
  assert.equal(await fresh.eval('returnPrepared.body.return_choice.selection.source_head.fingerprint'),declined.fingerprint);
  // Two uses in one work. End just the aisle while a package form is open.
  await click(c,'refresh-work');await settled(c);
  assert.equal(await c.eval('saved.fingerprint'),declined.fingerprint);
  await inspectFile(c,'seat-plan.md');await set(c,'return-reason','Keep only the packing instructions.');
  await set(c,'return-next','Count the kits.');await click(c,'return-prepare');await settled(c);
  await click(c,'return-commit');await settled(c);
  const plan=await c.eval('saved');assert.equal(plan.return_use.output.name,'seat-plan.md');
  async function noOldReturn(){
    assert(await fresh.eval("!returnPrepared&&!$('return-preview').textContent&&!$('return-commit').checkVisibility()"));
    assert(await fresh.eval("!returnMarker&&!sessionStorage.getItem(returnKey(work))&&!$('return-fields').disabled"));
    assert.equal(await fresh.eval("$('return-goal').value"),followOnGoal);
    assert.equal(await fresh.eval("$('return-reason').value"),'Retain the kit count.');
  }
  const followStart=requests.length;
  await click(fresh,'return-prepare');await settled(fresh);
  await noOldReturn();
  assert.equal(requests.slice(followStart).filter(r=>r.path==='/api/drafts').length,1);
  await click(fresh,'return-prepare');await settled(fresh);
  await noOldReturn();
  assert.equal(await fresh.eval('returnView.current.ref.fingerprint'),plan.fingerprint);
  await click(fresh,'return-prepare');await settled(fresh);
  assert.equal(await fresh.eval('returnPrepared.body.return_choice.selection.source_head.fingerprint'),plan.fingerprint);
  await c.eval("$('release-wait-compose').open=true");
  const packageDraft='hall-packaging';await set(c,'release-wait-package',packageDraft);
  const current=revision=>`document.querySelector('#exchange-list [data-current-use="${revision}"]')`;
  async function reviewUse(use){
    await c.eval(`[...${current(use.revision)}.parentElement.querySelectorAll('button')].find(b=>b.textContent==='Reconsider current use').click()`);
    await settled(c);
    assert.equal(await c.eval('reassessmentView.original_use.destination.fingerprint'),use.fingerprint);
  }
  async function readEvidence(){
    await click(c,'reassessment-list');await settled(c);await set(c,'reassessment-work',retained.work_id);
    await click(c,'reassessment-files');await settled(c);await set(c,'reassessment-evidence',evidence);
    await click(c,'reassessment-inspect');await settled(c);
    assert(await c.eval('!!reassessmentView.selection'));
  }
  const startReview=requests.length;
  await reviewUse(retained);await readEvidence();
  for(const [field,value] of [['decision','updated'],['name','closed.txt'],['text','Aisle closed.'],['decision','ended'],
    ['context','The aisle is closed.'],['reason','A storage cart blocks the aisle.'],['limits','West aisle only.'],['checks','Read the notice.'],['next','Move the cart.']])
    await set(c,'reassessment-'+field,value);
  await click(c,'reassessment-preview-button');await settled(c);
  await click(c,'reassessment-save');await settled(c);
  const ended=await c.eval('saved');
  assert.equal(ended.return_reassessment.decision,'ended');assert.equal(ended.return_reassessment.use.fingerprint,retained.fingerprint);
  const unseen=requests.length;
  await click(fresh,'return-commit');await settled(fresh);
  await noOldReturn();
  assert(!requests.slice(unseen).some(r=>r.path.endsWith('/save')));
  assert.deepEqual(await fresh.eval("({work,base:binding(saved),goal:$('goal').value,dirty})"),draftBefore);
  const closeDraft=m=>{if(m.method==='Page.javascriptDialogOpening')void fresh.send('Page.handleJavaScriptDialog',{accept:true});};
  fresh.handlers.push(closeDraft);
  try{await click(fresh,'return-cancel');await settled(fresh);}finally{fresh.handlers.splice(fresh.handlers.indexOf(closeDraft),1);}
  checks.push('A refused follow-on preview and an intervening change before Save both retire the old action without locking either draft.');
  assert.equal(await c.eval("$('release-wait-package').value"),packageDraft);
  assert.match(await c.eval(current(retained.revision)+'.innerText'),/Current use: ended/);
  assert.deepEqual(await c.eval(`[...document.querySelectorAll('#work-record .record-resume a[aria-label^="Download adopted file"]')].map(a=>a.download)`),['seat-plan.md']);
  assert.match(await c.eval(current(plan.revision)+'.innerText'),/Current use: selected/);
  assert.equal(await c.eval("[...document.querySelectorAll('button')].filter(b=>b.checkVisibility()&&b.textContent==='Download current output').length"),1);
  assert(await c.eval(current(retained.revision)+".parentElement.innerText.includes('Download saved output')"));
  checks.push('Ending one use preserves the package form, its historical download and the other current output.');
  await reviewUse(plan);
  const fields=['decision','context','reason','limits','checks','next','name','text','work','evidence'];
  assert.deepEqual(await c.eval(`${JSON.stringify(fields)}.map(k=>$('reassessment-'+k).value)`),
    ['retained','','','','','Count the kits.','','','','']);
  assert(await c.eval("!reassessmentView.selection&&!reassessmentPrepared&&!reassessmentEdited&&$('reassessment-output').hidden&&!$('reassessment-status').textContent&&!$('reassessment-selected').childElementCount"));
  await set(c,'reassessment-context','Only the kit ratio applies.');await readEvidence();
  await click(c,'reassessment-preview-button');await settled(c);
  assert(await c.eval("!reassessmentPrepared&&$('reassessment-save').hidden"),'the first reason must not enable a second preview');
  await set(c,'reassessment-reason','The ratio matches the catering list.');
  await click(c,'reassessment-preview-button');await settled(c);
  const second=await c.eval('reassessmentPrepared.payload.return_reassessment');
  assert.equal(second.use.fingerprint,plan.fingerprint);assert.equal(second.decision,'retained');
  assert.equal(second.rationale,'The ratio matches the catering list.');assert.equal(second.limits,'');assert.equal(second.reported_check,'');
  // A failed read of an older citation leaves a button that can reopen
  // the editor record. It must not bring back superseded Resume links.
  const citation={work_id:before.work,...before.base,source_ref:before.notes[0].source_ref};
  c.beforeRequest={path:'/api/work/'+before.work+'/history',method:'GET',unavailable:true};
  await c.eval(`location.hash=recordNoteHash(${JSON.stringify(citation)})`);
  await wait(()=>c.eval("$('work-record').innerText.includes('Read current revision')"),'citation fallback available');
  await settled(c);assert.equal(c.beforeRequest,null);
  // Editing during the acknowledged read must keep the old editing base.
  // The separate read-only exchange refresh can still check the new decision.
  const hold=await barrier(c,'/api/work/'+before.work);
  await click(c,'reassessment-save');await hold.wait();
  try{await set(c,'goal','Still drafting the catering plan.');}finally{await hold.release();}
  assert.doesNotMatch(await c.eval(current(plan.revision)+'.innerText'),/Current use: selected|Download current output/);
  assert(await c.eval("$('exchange-refresh').checkVisibility()"));
  await click(c,'exchange-refresh');await settled(c);
  assert.match(await c.eval(current(plan.revision)+'.innerText'),/The ratio matches the catering list/);
  await inPanel(c,'work-record','Read current revision '+ended.revision);
  assert(await c.eval("!!$('work-record').querySelector('.record-handoff')&&!!$('work-record').querySelector('.resume-stale')"));
  assert(await c.eval("!openedResume&&!$('work-record').querySelector('.record-resume')"));
  assert.equal(await c.eval("$('release-wait-package').value"),packageDraft);
  assert.equal(await c.eval("$('goal').value"),'Still drafting the catering plan.');
  assert.equal(await c.eval('saved.fingerprint'),ended.fingerprint);
  assert.equal(requests.slice(startReview).filter(r=>r.path.endsWith('/reassessment-save')).length,2);
  await set(c,'release-wait-package','');
  c.handlers.push(onDialog);try{await click(c,'refresh-work');await settled(c);}finally{c.handlers.splice(c.handlers.indexOf(onDialog),1);}
  const finalUse=await c.eval('saved');
  assert.deepEqual(finalUse.return_reassessment,second);assert.equal(finalUse.predecessor,ended.fingerprint);
  checks.push('Reconsidering a different file starts fresh. A late reread preserves concurrent edits and checks the saved choice without a second write.');
  // A different tab replaces a file under the same name. The editor inspects
  // another use at that newer revision, then types during the post-save read.
  // A Resume download can overlap the inspection. Hold the actual link
  // check until the tab has learned of the intervening replacement.
  await reviewUse(plan);await readEvidence();
  const keepReason='Confirm the ratio with the catering lead.';
  await set(c,'reassessment-reason',keepReason);
  await click(c,'reassessment-preview-button');await settled(c);
  const preparedKey=await c.eval('reassessmentPrepared.request_key');
  await click(c,'refresh-list');await settled(c);
  await click(c,'reassessment-inspect');await settled(c);
  assert.equal(await c.eval('reassessmentPrepared.request_key'),preparedKey);
  assert.match(await c.eval("$('reassessment-selected').innerText"),/latest reassessment/);
  const adoptedPlan=`document.querySelector('#work-record a[aria-label^="Download adopted file seat-plan.md"]')`;
  const oldPath=await c.eval(adoptedPlan+".getAttribute('href')");
  const checkStart=requests.length,linkCheck=await barrier(c,'/api/work/'+before.work+'/exchanges');
  await c.eval(`(()=>{
    const original=downloadExchangeFile;
    downloadExchangeFile=(...args)=>{downloadExchangeFile=original;return window.planRead=original(...args);};
    ${adoptedPlan}.click();
  })()`);
  await linkCheck.wait();
  const replacement=await fresh.eval(`(async()=>{
    const path='/api/work/'+${JSON.stringify(plan.work_id)};
    const {selection}=await api(path+'/inspect-use',{use:${JSON.stringify({work_id:plan.work_id,revision:plan.revision,fingerprint:plan.fingerprint})},evidence:${evidence}});
    const intent={selection,decision:'updated',rationale:'Use the confirmed count.',context:'Fewer guests.',
      limits:'',reported_check:'',next_action:'Count six kits.',name:'seat-plan.md',text:'Set 24 guest places.'};
    const {ticket}=await api(path+'/reassessment-preview',{intent});
    return (await api(path+'/reassessment-save',{ticket,intent})).saved;
  })()`);
  assert.equal(replacement.predecessor,finalUse.fingerprint);
  const priorPlan=current(plan.revision);
  async function historicalOnly(){
    assert.doesNotMatch(await c.eval(priorPlan+'.innerText'),/Current use: selected|Download current output/);
    assert(await c.eval(priorPlan+".parentElement.innerText.includes('Download saved output')"));
    assert(await c.eval("!openedResume&&!$('work-record').querySelector('.record-resume')"));
  }
  try{
    await click(c,'refresh-list');await settled(c);
    await historicalOnly();
    assert(await c.eval("!reassessmentView.selection&&!reassessmentView.evidence_comparison&&!reassessmentPrepared"));
    assert(await c.eval("!$('reassessment-selected').textContent&&!$('reassessment-preview').textContent&&$('reassessment-save').hidden"));
    assert.equal(await c.eval("$('reassessment-reason').value"),keepReason);
    assert(await c.eval("!$('reassessment-fields').disabled&&!reassessmentRows.length"));
    await click(c,'reassessment-files');await settled(c);
    assert.equal(await c.eval("$('reassessment-evidence').value"),evidence);
    assert(await c.eval("!reassessmentView.selection&&!reassessmentPrepared"));
    await click(c,'reassessment-inspect');await settled(c);
    assert.equal(await c.eval('reassessmentView.selection.consumer.fingerprint'),replacement.fingerprint);
    assert(await c.eval("!reassessmentPrepared&&$('reassessment-save').hidden&&!$('reassessment-preview').textContent"));
    checks.push('Reading the same evidence keeps the prepared decision until a newer revision retires the comparison and Save together.');
    c.handlers.push(onDialog);
    try{await click(c,'reassessment-close');await settled(c);}finally{c.handlers.splice(c.handlers.indexOf(onDialog),1);}
    await reviewUse(retained);await readEvidence();
    assert.equal(await c.eval('reassessmentView.consumer.ref.fingerprint'),replacement.fingerprint);
    await historicalOnly();
  }finally{await linkCheck.release();}
  await c.eval("window.planRead.then(()=>delete window.planRead)");
  assert(!requests.slice(checkStart).some(r=>r.path===oldPath),'a retired Resume link must not fetch the old bytes');
  await set(c,'reassessment-decision','ended');await set(c,'reassessment-reason','The aisle remains closed.');
  await click(c,'reassessment-preview-button');await settled(c);
  // This editor still requests the old base. The refusal does not apply to
  // a decision already reviewed against the replacement.
  const newKey=await c.eval('reassessmentPrepared.request_key');
  await click(c,'saved-context');await settled(c);
  assert.equal(await c.eval('reassessmentPrepared.request_key'),newKey);
  assert(await c.eval("!$('reassessment-save').hidden&&!$('conflict').hidden"));
  const lateRead=await barrier(c,'/api/work/'+before.work);
  await click(c,'reassessment-save');await lateRead.wait();
  try{await set(c,'goal','Drafting a transport update.');}finally{await lateRead.release();}
  await historicalOnly();
  await click(c,'exchange-refresh');await settled(c);
  assert.equal(await c.eval('saved.fingerprint'),finalUse.fingerprint);
  assert.equal(await c.eval("$('goal').value"),'Drafting a transport update.');
  assert.match(await c.eval(priorPlan+'.innerText'),/Current use: selected · updated/);
  await c.eval(`[...${priorPlan}.querySelectorAll('button')].find(b=>b.textContent==='Read text').click()`);await settled(c);
  assert.equal(await c.eval(priorPlan+".querySelector('pre').textContent"),'Set 24 guest places.');
  const latest=await c.eval('exchangeState.head');
  assert.equal(latest.revision,finalUse.revision+2);
  checks.push('An intervening replacement retires the stale plan during a different decision. The independent list refresh reads only the new plan and preserves edits.');
  // A successful inspection can report that its evidence disappeared.
  // Search input while it was in flight must survive the refusal.
  c.handlers.push(onDialog);
  try{await click(c,'refresh-work');await settled(c);}finally{c.handlers.splice(c.handlers.indexOf(onDialog),1);}
  const estimate=await fresh.eval(`(async()=>{
    const t=await api('/api/drafts',{});
    const {saved}=await api('/api/work/'+t.work_id+'/save',{ticket:t.ticket,notes:[],
      definition:{goal:'Outside estimate',success_criteria:['Count places'],non_goals:[]},
      files:[{name:'estimate.txt',role:'source',data:btoa('20 guest places')}]});
    return {work_id:t.work_id,expected:binding(saved)};
  })()`);
  await reviewUse(plan);
  await click(c,'reassessment-list');await settled(c);await set(c,'reassessment-work',estimate.work_id);
  await click(c,'reassessment-files');await settled(c);
  const estimateFile=await c.eval("$('reassessment-evidence').options[1].value");
  await set(c,'reassessment-evidence',estimateFile);await click(c,'reassessment-inspect');await settled(c);
  await set(c,'reassessment-reason',keepReason);await click(c,'reassessment-preview-button');await settled(c);
  assert(await c.eval("!!reassessmentView.evidence_comparison&&$('reassessment-save').checkVisibility()"));
  await fresh.eval(`api('/api/work/${estimate.work_id}/erase',{expected:${JSON.stringify(estimate.expected)},confirm:'erase-whole-work'})`);
  const reread=await barrier(c,'/api/work/'+before.work+'/inspect-use');
  await click(c,'reassessment-inspect');await reread.wait();
  try{
    // Compact layouts fold the work list after opening a saved item.
    for(const id of ['work-navigation','work-search-tools']){
      await c.eval(`if(!$('${id}').open)$('${id}').querySelector('summary').click()`);
    }
    assert(await c.eval("$('work-search-query').focus();document.activeElement===$('work-search-query')"));
    await c.send('Input.insertText',{text:'Venue'});
  }finally{await reread.release();}
  assert.equal(await c.eval("$('work-search-query').value"),'Venue');
  assert.equal(await c.eval("$('reassessment-reason').value"),keepReason);
  assert(await c.eval("!reassessmentView.selection&&!reassessmentView.evidence_comparison&&!reassessmentPrepared"));
  assert.match(await c.eval("$('reassessment-selected').textContent"),/erased/i);
  assert(await c.eval("!$('reassessment-selected').children.length&&!$('reassessment-preview').textContent&&$('reassessment-save').hidden"));
  assert(await c.eval("!$('reassessment-fields').disabled&&!reassessmentRows.length"));
  assert.deepEqual(await c.eval("reassessmentJournal(work,'get')"),[]);
  await set(c,'reassessment-work',prepared.work_id);
  assert.equal(await c.eval("$('reassessment-selected').textContent"),'');
  checks.push('An erased basis reported during search retires comparison and Save while keeping the draft editable for a different evidence work.');
  // Both decisions depend on the same source. The second work has a
  // separate file and must remain untouched when the source disappears.
  await click(c,'reassessment-files');await settled(c);
  const kit=await c.eval("[...$('reassessment-evidence').options].find(o=>o.textContent.includes('pack-kits.md')).value");
  await set(c,'reassessment-evidence',kit);await click(c,'reassessment-inspect');await settled(c);
  await set(c,'reassessment-reason',keepReason);await click(c,'reassessment-preview-button');await settled(c);
  assert.equal(await c.eval('reassessmentPrepared.intent.selection.evidence.source_head.fingerprint'),cited.fingerprint);
  await inPanel(fresh,'exchange-list','Inspect recorded return');
  await set(fresh,'return-destination','new');await set(fresh,'return-goal',followOnGoal);
  await set(fresh,'return-reason','Retain the kit count.');await set(fresh,'return-next','Call the caterer.');
  await click(fresh,'return-prepare');await settled(fresh);
  assert.equal(await fresh.eval('returnPrepared.body.return_choice.selection.source_head.fingerprint'),latest.fingerprint);
  // The first version check succeeded. Hold the second until a separate
  // timing read has reported the real erasure to the first tab.
  const startErase=requests.length,gate=Promise.withResolvers();
  let checking=false;
  c.beforeRequest={path:'/api/work/'+prepared.work_id+'/exchanges',method:'GET',run:async()=>{checking=true;await gate.promise;}};
  try{
    await click(c,'reassessment-save');await wait(()=>checking,'second decision dependency');
    await fresh.eval(`api('/api/work/${before.work}/erase',{expected:${JSON.stringify(latest)},confirm:'erase-whole-work'})`);
    const timing="document.querySelector('#exchange-list .return-timing')";
    await c.eval(timing+".querySelector('summary').click()");
    await wait(()=>c.eval(timing+".querySelector('[aria-live]').textContent.startsWith('Unknown.')"),'erased timing source');
    assert(await c.eval("busy&&!reassessmentView.selection&&!reassessmentPrepared&&$('reassessment-save').hidden"));
  }finally{gate.resolve();}
  await settled(c);
  assert(!requests.slice(startErase).some(r=>r.path.endsWith('/reassessment-save')));
  assert.deepEqual(await c.eval("reassessmentJournal(work,'get')"),[]);
  assert(await c.eval("!reassessmentPending&&!$('reassessment-fields').disabled"));
  assert.equal(await c.eval("$('reassessment-reason').value"),keepReason);
  // Real typing enables Chrome's unload prompt. After proving the draft
  // survived, close it explicitly before the harness leaves this work.
  c.handlers.push(onDialog);
  try{await click(c,'reassessment-close');await settled(c);}finally{c.handlers.splice(c.handlers.indexOf(onDialog),1);}
  assert(await c.eval("$('reassessment-panel').hidden&&!reassessmentBlocks()"));
  await inPanel(fresh,'return-basis','Download original return');await noOldReturn();
  assert.equal(await fresh.eval("api('/api/work/'+work).then(r=>r.saved.fingerprint)"),cited.fingerprint);
  fresh.handlers.push(closeDraft);
  try{await click(fresh,'return-cancel');await settled(fresh);}finally{fresh.handlers.splice(fresh.handlers.indexOf(closeDraft),1);}
  checks.push('An erased timing source cancels the in-flight reassessment before journaling. An erased original also retires a separate return preview without losing either draft.');
  // The visible pane must not show stale source bytes, and neither the
  // saved follow-on nor its local draft changes.
  await inPanel(fresh,'exchange-list','Inspect recorded return');
  assert.equal(await fresh.eval("!$('return-inspector').checkVisibility() && !$('return-basis').children.length && document.activeElement===$('return-status')"),true);
  assert.match(await fresh.eval("$('return-status').innerText"),new RegExp(late.ref.fingerprint));
  assert.equal(await fresh.eval("$('exchange-list').querySelector('pre').textContent"),adapted);
  assert.deepEqual(await fresh.eval("({work,base:binding(saved),goal:$('goal').value,dirty})"),draftBefore);
  console.log(JSON.stringify({returned_file_journey:{producer:'scripted fixture through normal Web writes; loopback owner authentication',consumer:'real signed Chrome and fresh authenticated CLI processes, no live model',original_request:v.request,request_basis:v.request_basis,returned:late,current_conditions:v.current,
    origin_text:original,unchanged:{bytes:kept.data,decision:kept.decision},follow_on:{bytes:reopened.data,text:adapted,decision:reopened.decision},declined:{saved:declined.fingerprint,decision:declined.return_use},original_reopened:recovered.text,exactly_one_follow_on:count,source_erased_after_reopening:true,destination_bytes_still_visible:true,unrelated_draft_preserved:draftBefore}}));
}
