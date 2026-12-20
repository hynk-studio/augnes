import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

export async function browserRetainedNotes({a,click,set,settled,saved,wait,navigate,settleDraftCapacity,checks}) {
 const quote='Read the nine-line excerpt only with the translator credit. '+('Catalogue reference '+ 'A'.repeat(90)+'. ').repeat(4).trimEnd();
 const credit='Credit the translation to Mina Seo; print permission is still unknown.';
 const follow='Introduce the nine lines aloud with Mina Seo’s credit. Ask separately before printing.';
 const add=async(text,source)=>{await click(a,'add-note');await a.eval(`(()=>{const row=$('notes').lastElementChild;for(const [key,value] of Object.entries(${JSON.stringify({text,source})})){const field=row.querySelector('[data-field='+key+']');field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));}})()`);};
 const save=async n=>{await click(a,'save');await saved(a,n);await settled(a);};
 await a.send('Page.bringToFront');await settled(a);await click(a,'new-work');await set(a,'goal','Plan the library reading');await set(a,'criteria','Separate reading and print permissions');
 await add(credit,'Translation desk');await add(quote,'Reading agreement');
 await a.eval("(()=>{const d=$('notes').lastElementChild.querySelector('.dependencies');d.options[0].selected=true;d.dispatchEvent(new Event('change',{bubbles:true}));})()");
 await save(1);const source=await a.eval('saved');
 const firstURL=await a.eval('location.href');
 assert.equal(new URL(firstURL).hash,'#work='+source.work_id,'the first confirmed save links to this work');
 await navigate(a,'about:blank');await navigate(a,firstURL);await saved(a,1);
 assert.equal(await a.eval('saved.fingerprint'),source.fingerprint,'the saved URL reopens the same work');
 const binding=() => a.eval("JSON.parse(document.querySelector('#work-record .record-binding pre').textContent)");
 await a.eval("document.querySelectorAll('#work-record .record-pick')[1].focus()");
 for(const type of ['keyDown','keyUp'])await a.send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
 const savedQuote=await binding();
 assert.deepEqual(savedQuote.source,source.sources.find(n=>n.bounded_summary===quote));
 assert.equal(savedQuote.fingerprint,source.fingerprint);
 assert.deepEqual([savedQuote.workspace_id,savedQuote.project_id,savedQuote.author_ref],[source.workspace_id,source.project_id,source.author_ref]);
 const pinned=await a.eval("document.querySelector('#work-record .record-binding a').href");
 await a.eval("document.querySelector('#work-record .record-note button').click()");
 assert.equal((await binding()).source.bounded_summary,credit);
 assert(await a.eval("document.activeElement.matches('.record-pick[aria-pressed=true]')"));
 await a.eval("(()=>{const input=$('notes').firstElementChild.querySelector('[data-field=text]');input.value='Unsubmitted change to the credit';input.dispatchEvent(new Event('input',{bubbles:true}));})()");
 assert.match(await a.eval("document.querySelector('.record-working').innerText"),/Working draft · unsaved[\s\S]*Unsubmitted change to the credit/);
 assert.equal((await binding()).source.bounded_summary,credit,'the saved annotation remains pinned during a draft edit');
 await a.eval("while($('notes').firstElementChild)$('notes').firstElementChild.querySelector('button').click()");
 assert.match(await a.eval("document.querySelector('.record-working').innerText"),/Removed from the working selection/);
 await set(a,'goal','Prepare the evening programme');await save(2);
 await add('The reading is scheduled before the break.','Current programme');await save(3);
 await set(a,'non-goals','Preserve the unsaved programme edit.');
 await a.eval("$('history-tools').open=true");await click(a,'history');await settled(a);
 await a.eval("const pick=$('history-revision');pick.value='1';pick.dispatchEvent(new Event('change'))");
 const card=`[...document.querySelectorAll('#history-view article')].find(v=>v.querySelector('.note-text').textContent===${JSON.stringify(quote)})`;
 assert.match(await a.eval("$('history-view').innerText"),/Translation desk/);
 for(const [width,height] of [[1200,800],[390,844]]){
   await a.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
   assert(await a.eval('document.documentElement.scrollWidth<=innerWidth'));
   if(width===1200){
     await a.eval(`${card}.querySelector('button').focus()`);
     for(const type of ['keyDown','keyUp'])await a.send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
     await wait(()=>a.eval("$('notes').children.length===3"),'keyboard historical selection and dependency');
     assert(await a.eval(`${card}.querySelector('button').disabled`));
   }else{
     await touchRetainedNote(a,card,follow,wait,width,height);
   }
 }
 await wait(()=>a.eval("$('draft-capacity').dataset.state==='fits'"),'historical selection capacity');
 assert.match(await a.eval("$('change-list').textContent"),/your interpretation from revision 1/);
 await save(4);await click(a,'saved-context');await settled(a);
 const after=await a.eval('saved');assert.deepEqual(after.definition.non_goals,['Preserve the unsaved programme edit.']);
 assert.equal(after.definition.goal,'Prepare the evening programme');assert(after.sources.some(n=>n.bounded_summary===credit));
 for(const [text,kind] of [[quote,'inherited'],[follow,'adapted']]) {
   const n=after.sources.find(n=>n.bounded_summary===text),m=after.relations.materials.find(m=>m.source_ref===n.source_ref);
   assert.equal(m.kind,kind);assert.equal(m.from.fingerprint,source.fingerprint);assert.equal(m.dependencies.length,1);
   assert((await a.eval("$('context-view').innerText")).includes(text));
 }
 assert.equal(after.sources.find(n=>n.bounded_summary===follow).compatibility_source_ref.external_id,after.author_ref);
 await a.eval(`[...document.querySelectorAll('#work-record .record-pick')].find(b=>b.querySelector('.note-text').textContent===${JSON.stringify(quote)}).click()`);
 const origin=await a.eval("document.querySelector('#work-record .record-note > a').href");
 assert.equal(origin,pinned);
 await navigate(a,'about:blank');await navigate(a,origin);
 await wait(()=>a.eval("document.querySelector('#work-record .record-binding pre')?.textContent.includes('sha256:')"),'cold-open a cited saved source');
 await settled(a);
 assert.deepEqual(await binding(),savedQuote);
 assert.equal(await a.eval('saved.revision'),4,'the editor keeps the current saved head while the reader opens its historical citation');
 await set(a,'non-goals','This is a newer unsaved draft.');
 const entries=await a.eval('history.length');
 for (const skin of ['ink','blue']) {
   await a.eval(`(() => {
     document.querySelector('.appearance-button').click();
     const panel = document.querySelector('dialog.appearance-dialog[open]');
     panel.querySelector('input[value=${skin}]').click();
     panel.querySelector('button').click();
   })()`);
   await wait(()=>a.eval("!document.querySelector('.appearance-dialog')"),'close appearance');
   assert.equal(await a.eval('document.documentElement.dataset.skin'),skin);
   assert.equal(await a.eval('location.href'),pinned);
   assert.equal(await a.eval('history.length'),entries);
   assert.equal(await a.eval("$('non-goals').value"),'This is a newer unsaved draft.');
   assert.equal(await a.eval('saved.fingerprint'),after.fingerprint);
   assert.deepEqual(await binding(),savedQuote);
 }
 await a.eval("document.querySelector('a.skip').focus()");
 for(const type of ['keyDown','keyUp'])await a.send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
 assert.equal(await a.eval('document.activeElement.id'),'main','the skip link moves keyboard focus into the workspace');
 const afterSkip=await a.eval('location.href');
 assert.equal(afterSkip,pinned,'skipping navigation keeps the complete citation');
 // Cancel a real navigation first. Accepting beforeunload while Chrome
 // refocuses the page can strand the Access read on a destroyed document.
 // Verify the retained edits, then discard via the actual workspace control.
 const edited='This is a newer unsaved draft.';
 assert.equal(await a.eval("$('non-goals').value"),edited);
 await settleDraftCapacity(a,'capacity before leaving the edited citation');
 const loader=async()=>(await a.send('Page.getFrameTree')).frameTree.frame.loaderId;
 const oldLoader=await loader();
 async function choose(action,type,accept,reason){
   let dialog,handled;
   const observe=m=>{
     if(m.method!=='Page.javascriptDialogOpening'||dialog)return;
     dialog=m.params;
     handled=a.send('Page.handleJavaScriptDialog',{accept:accept&&dialog.type===type});
   };
   a.handlers.push(observe);
   try{
     const response=await action();
     assert(dialog,reason);
     await handled;
     assert.equal(dialog.type,type);
     return {response,dialog};
   } finally {
     a.handlers.splice(a.handlers.indexOf(observe),1);
   }
 }
 const leave=await choose(()=>a.send('Page.navigate',{url:'about:blank'}),'beforeunload',false,
   'leaving the edited citation warns about unsaved work');
 assert.equal(leave.response.errorText,'net::ERR_ABORTED');
 assert.equal(await loader(),oldLoader);
 assert.equal(await a.eval('location.href'),afterSkip);
 assert(await a.eval('dirty'));
 assert.equal(await a.eval("$('non-goals').value"),edited);
 assert.equal(await a.eval('saved.fingerprint'),after.fingerprint);
 assert.deepEqual(await binding(),savedQuote);
 await a.eval("if(!$('work-navigation').open)document.querySelector('#work-navigation > summary').click()");
 const discard=await choose(()=>click(a,'new-work'),'confirm',true,'explicit discard requires confirmation');
 assert.equal(discard.dialog.message,'Discard the unsaved edits in this tab?');
 await settled(a);
 assert(await a.eval("!dirty&&!work&&!saved&&!$('non-goals').value"));
 await navigate(a,'about:blank');
 await navigate(a,afterSkip);await saved(a,4);
 assert.equal(await a.eval("$('non-goals').value"),after.definition.non_goals[0]);
 assert.equal(await a.eval('saved.fingerprint'),after.fingerprint);
 assert.equal(await a.eval('document.documentElement.dataset.skin'),'blue');
 checks.push('Appearance preserves the cited revision and unsaved draft without adding history. The chosen skin survives reopening.');
 assert.deepEqual(await binding(),savedQuote,'reopening after a skip keeps the historical note and current editor separate');
 assert.equal(await a.eval("$('work-navigation').open"),false,'a reopened record leaves room for the source on mobile');
 await a.eval("document.querySelector('#work-navigation > summary').focus()");
 for(const type of ['keyDown','keyUp'])await a.send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
 assert(await a.eval("$('work-navigation').open && $('new-work').getClientRects().length>0"),'the saved-work menu reopens from the keyboard');
 await a.send('Emulation.clearDeviceMetricsOverride');
 checks.push('library reading: r1 source and required credit selected by keyboard, r2 exclusion, r3 continuation, 390px touch authored adaptation, preserved r4 draft and exact historical source link reopened');
 return after.work_id;
}

async function touchRetainedNote(page, card, follow, wait, width, height) {
  await page.send('Inspector.enable');
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const frame = async () => (await page.send('Page.getFrameTree')).frameTree.frame;
  const documentState = `({width:innerWidth,height:innerHeight,visible:document.visibilityState==='visible',
    same_origin:location.origin===${JSON.stringify(page.origin)},touch_points:navigator.maxTouchPoints})`;
  const valid = state => state.width === width && state.height === height && state.visible && state.same_origin && state.touch_points === 1;
  const initial = await frame();
  assert.equal(new URL(initial.url).origin, page.origin);
  await page.eval(`(()=>{
    const section=${card}.querySelector('textarea').closest('details');
    section.open=true;
    section.querySelector('textarea').value=${JSON.stringify(follow)};
    section.querySelector('button').scrollIntoView({behavior:'instant',block:'center'});
  })()`);
  let context;
  await wait(async () => {
    context = await page.eval(`(()=>{
      const button=${card}?.querySelector('textarea')?.closest('details')?.querySelector('button');
      const bounds=button?.getBoundingClientRect();
      const point=bounds&&{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
      const hit=!!point&&!!button&&!button.disabled&&button.contains(document.elementFromPoint(point.x,point.y));
      return {...${documentState},point,hit};
    })()`);
    return valid(context) && context.hit;
  }, 'history touch target ready');
  const { point, ...ready } = context;
  console.log(JSON.stringify({ web_planning_history_touch: { stage: 'ready', target_id: page.targetId, ...ready } }));
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(() => page.eval("$('notes').children.length===4"), 'touch adaptation');
  const final = await frame(), after = await page.eval(documentState);
  const sameDocument = final.id === initial.id && final.loaderId === initial.loaderId;
  assert(sameDocument && valid(after), 'history touch stayed on the intended document and viewport');
  console.log(JSON.stringify({ web_planning_history_touch: { stage: 'settled', target_id: page.targetId,
    ...after, same_document: sameDocument, adaptation_observed: true } }));
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
}

export async function browserHistoryJourney({a,debug,origin,page,click,set,settled,saved,wait,navigate,restart,checks}){
 const started=performance.now();await settled(a);await click(a,'new-work');
 await set(a,'criteria','Preserve the original uncertainty and exact context');
 await click(a,'add-note');
 await a.eval(`(()=>{const n=$('notes').children[0];for(const [k,v] of Object.entries({text:'Unknown source validity remains unknown. Further evidence is required before adoption.',source:'Synthetic cumulative observation',label:'Open question',provenance:'user_declaration'}))n.querySelector('[data-field='+k+']').value=v;n.querySelector('[data-field=text]').dispatchEvent(new Event('input',{bubbles:true}));})()`);
 const heads=[];
 // Every revision here is an ordinary editor change and Save click. No raw D1
 // seeding or API writer substitutes for the human/browser-agent-facing flow.
 for(let n=1;n<=33;n++){
   await set(a,'goal','Cumulative browser plan '+n);await click(a,'save');await saved(a,n);await settled(a);
   if(n>=31)heads.push(await a.eval('({revision:saved.revision,fingerprint:saved.fingerprint})'));
 }
 await wait(()=>a.eval("!capacityInFlight&&$('draft-capacity').dataset.state==='fits'"),'current history capacity');
 assert(!await a.eval("$('capacity-details').textContent.includes('/ 32')"));
 const initial=await a.eval("api('/api/work/'+work+'/export')");
 assert.equal(initial.revisions.length,33);
 await click(a,'saved-context');await settled(a);
 assert.equal(await a.eval("document.querySelector('#context-view [data-revision]').dataset.revision"),'33');
 assert.match(await a.eval("$('context-view').innerText"),/Unknown source validity remains unknown/);
 await navigate(a,'about:blank');await restart();
 const fresh=await page(debug,origin);await navigate(fresh,origin+'/');
 await wait(()=>fresh.eval("$('list-state')?.textContent!=='Reading saved work…'&&!!$('new-work')"),'fresh process list');
 async function choose(c,title){
   for(let n=0;n<10;n++){
     if(await c.eval(`[...$('work-list').querySelectorAll('button')].some(b=>b.textContent===${JSON.stringify(title)})`)){
       await c.eval(`[...$('work-list').querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(title)}).click()`);return;
     }
     assert(!await c.eval("$('more-work').hidden"),'saved work must appear on a complete list page');
     await click(c,'more-work');await settled(c);
   }
   assert.fail('bounded fixture work-list traversal exhausted');
 }
 await choose(fresh,'Cumulative browser plan 33');
 await saved(fresh,33);await click(fresh,'saved-context');await settled(fresh);
 assert.equal(await fresh.eval("document.querySelector('#context-view [data-revision]').dataset.revision"),'33');
 await set(fresh,'goal','Same plan continued after four days');await click(fresh,'save');await saved(fresh,34);await settled(fresh);
 const after=await fresh.eval("api('/api/work/'+work+'/export')");
 assert.deepEqual(after.revisions.slice(0,33),initial.revisions);
 assert(Date.parse(after.revisions[33].recorded_at)-Date.parse(after.revisions[32].recorded_at)>=4*86400000);
 await click(fresh,'saved-context');await settled(fresh);
 assert.equal(await fresh.eval("document.querySelector('#context-view [data-revision]').dataset.revision"),'34');
 assert.match(await fresh.eval("$('context-view').innerText"),/Unknown source validity remains unknown/);
 for(const [width,height] of [[390,844],[768,900],[1200,800]]){
   await fresh.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
   assert(await fresh.eval('document.documentElement.scrollWidth<=innerWidth'));
 }
 console.log(JSON.stringify({cumulative_browser_history:{producer:'ordinary editor and Save control',observed_heads:heads,after_fresh_workerd_and_four_days:34,original_revisions_unchanged:33,agent_surface:'same private server-rendered Saved context',actual_live_agent:false,elapsed_ms:Math.round(performance.now()-started)}}));
 checks.push('history: ordinary editor saves 31/32/33; fresh workerd and fresh tab reopen exact Saved context, four-day clock/fresh seals save 34, original export prefix and unknowns unchanged');
 await navigate(fresh,'about:blank');await navigate(a,origin+'/');
 await wait(()=>a.eval("!!$('new-work')&&$('list-state').textContent!=='Reading saved work…'"),'return to workspace');
 await choose(a,'Same plan continued after four days');await saved(a,34);await settled(a);
}

// A source measurement and an independent dispatch brief. Exercise the same
// controls a person uses, including a non-head revision and an unsaved B edit.
export async function browserIndependentNotes({a,click,set,settled,saved,wait,checks}){
 const log='Measure morning throughput on the label press',goal='Write the dispatch card for the bookmobile print crew';
 const timing='On the blue press, 84 route cards took 14 minutes, plus one 6-minute cleanup after the last batch.';
 const condition='Timing applies only to uncoated stock after a passing nozzle check. Otherwise use preprinted blanks; no press time was measured for that case.';
 const calibration='Use the timing only if the morning calibration is recorded.';
 const interpretation='Plan in whole 84-card batches and clean only once, after the final batch.';
 async function add(text,source){
   await click(a,'add-note');
   await a.eval(`(()=>{const r=$('notes').lastElementChild;for(const [k,v] of Object.entries(${JSON.stringify({text,source,observed_at:'2026-10-27T08:15:00.000Z'})})){const e=r.querySelector('[data-field='+k+']');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}})()`);
 }
 async function persist(rev){await click(a,'save');await saved(a,rev);await settled(a);return a.eval('saved');}
 async function begin(title,criteria){await click(a,'new-work');await settled(a);await set(a,'goal',title);await set(a,'criteria',criteria);}
 await begin(log,'Record measured time and the conditions under which it can be used.');
 await add(condition,'Press operator');await add(timing,'Timed bench run');await a.eval("(()=>{const d=$('notes').lastElementChild.querySelector('.dependencies');d.options[0].selected=true;d.dispatchEvent(new Event('change',{bubbles:true}));})()");
 await add('Keep the supplier invoice for a price comparison.','Purchasing');const original=await persist(1);
 await set(a,'non-goals','Do not infer a speed for coated stock.');const selected=await persist(2);
 await add(calibration,'Calibration log');
 await a.eval(`(()=>{const rows=[...$('notes').children],rowFor=text=>rows.find(row=>row.querySelector('[data-field=text]').value===text);
   const menu=rowFor(${JSON.stringify(condition)}).querySelector('.dependencies');
   [...menu.options].find(option=>option.value===rowFor(${JSON.stringify(calibration)}).id).selected=true;
   menu.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await set(a,'goal','Archive the label press measurements');const latest=await persist(3);
 await begin(goal,'Prepare a crew-facing card for 168 route cards due packed at 08:20. Give the latest start, sequence and fallback.');const base=await persist(1);
 await set(a,'non-goals','Keep the existing loading bay reservation.');
 await a.eval("$('history-tools').open=true");await click(a,'other-history');await settled(a);
 const list="[...$('history-view').querySelectorAll('button')]";
 for(let i=0;!await a.eval(list+".some(b=>b.textContent.startsWith('Archive the label press measurements ·'))");i++){
   assert(i<10 && await a.eval(list+".some(b=>b.textContent==='More source works')"));await a.eval(list+".find(b=>b.textContent==='More source works').click()");await settled(a);
 }
 await a.eval(list+".find(b=>b.textContent.startsWith('Archive the label press measurements ·')).click()");await settled(a);
 await a.eval("const sourcePicker=$('history-revision');sourcePicker.value='2';sourcePicker.dispatchEvent(new Event('change'))");
 const card=`[...$('history-view').querySelectorAll('article')].find(x=>x.querySelector('.note-text').textContent===${JSON.stringify(timing)})`;
 const shown=await a.eval("$('history-view').innerText");
 assert(shown.includes(timing)&&shown.includes(condition)&&shown.includes('Timed bench run')&&shown.includes('2026-10-27'));
 await a.eval(card+".querySelector('button').click()");await settled(a);
 await a.eval(`(()=>{const d=${card}.querySelector('textarea').closest('details');d.open=true;d.querySelector('textarea').value=${JSON.stringify(interpretation)};d.querySelector('button').click();})()`);await settled(a);
 assert.equal(await a.eval("$('notes').children.length"),3);await wait(()=>a.eval("$('draft-capacity').dataset.state==='fits'"),'independent selection capacity');
 const retained=await persist(2);
 assert.equal(retained.definition.goal,goal);assert.deepEqual(retained.definition.non_goals,['Keep the existing loading bay reservation.']);
 assert.equal(retained.relations.origin,null);assert(!retained.sources.some(n=>n.bounded_summary.includes('invoice')));
 assert(retained.relations.materials.every(m=>m.from.work_id===selected.work_id && m.from.fingerprint===selected.fingerprint));
 await click(a,'saved-context');await settled(a);assert.match(await a.eval("$('context-view').textContent"),/Recorded source note is listed/);
 const timingRef=selected.sources.find(note=>note.bounded_summary===timing).source_ref;
 await a.eval(`[...$('context-view').querySelectorAll('[data-note-origin]')].find(button=>JSON.parse(button.dataset.noteOrigin).source_ref===${JSON.stringify(timingRef)}).click()`);await settled(a);
 assert.equal(await a.eval("$('history-revision').value"),'2');
 assert.match(await a.eval("$('history-view').innerText"),/Recorded source note/);
 await wait(()=>a.eval(card+".innerText").then(text=>text.includes(calibration)),'source note shows the new transitive requirement');
 const comparison=await a.eval(card+".querySelector('details[open] ul').innerText");
 assert(comparison.includes(condition)&&comparison.includes('Added to this note’s context')&&comparison.includes(calibration));
 assert(!comparison.includes('supplier invoice'));
 assert.equal(await a.eval('work'),base.work_id);
 checks.push('two independent works: inspect press log r2 under newer r3, select timing and required stock condition, add attributed interpretation and preserve the unsaved dispatch brief');
 return {original,selected,latest,base,retained};
}

// Inspect the origin from the competing saved version while the first editor
// still holds a stale, unsaved draft. A previous history view must not count.
export async function browserConflictSource({a,b,click,set,settled,saved,wait,checks,trace}) {
 const {retained,selected}=trace,ref=selected.sources.find(n=>n.bounded_summary.includes('84 route cards')).source_ref;
 await b.eval(`openWork(${JSON.stringify(retained.work_id)})`);await saved(b,retained.revision);
 const changed='Retain the first editor’s loading instructions.';
 await set(a,'non-goals',changed);await click(a,'history');await settled(a);
 assert.match(await a.eval("$('history-view').innerText"),/This work’s history/);
 const draftBefore=await a.eval('draft()');
 await set(b,'goal','Latest dispatch decision from the second editor');await click(b,'save');await saved(b,retained.revision+1);await settled(b);
 await a.send('Page.bringToFront');await click(a,'save');await settled(a);await click(a,'review-latest');await settled(a);
 assert.equal(await a.eval('reviewed.work_id'),retained.work_id);assert.equal(await a.eval('reviewed.revision'),retained.revision+1);
 const locator=await a.eval(`(()=>{const button=[...$('conflict-latest').querySelectorAll('button[data-note-origin]')].find(b=>JSON.parse(b.dataset.noteOrigin).source_ref===${JSON.stringify(ref)});for(let e=button;e;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true;button.focus();return JSON.parse(button.dataset.noteOrigin);})()`);
 assert.deepEqual(locator,{work_id:selected.work_id,revision:selected.revision,fingerprint:selected.fingerprint,source_ref:ref});
 for(const type of ['keyDown','keyUp'])await a.send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
 await settled(a);
 const view=await a.eval(`({revision:$('history-revision').value,text:$('history-view').textContent,marked:$('history-view').querySelector('article > strong')?.parentElement.querySelector('.note-text').textContent,base:saved.fingerprint,work,dirty,draft:draft(),reviewed:reviewed.fingerprint})`);
 assert.equal(view.revision,String(selected.revision),'Conflict inspection did not open the chosen source revision');
 assert(view.text.includes(selected.work_id)&&view.text.includes(selected.fingerprint));
 assert.equal(view.marked,selected.sources.find(n=>n.source_ref===ref).bounded_summary);
 assert.equal(view.base,retained.fingerprint);assert.equal(view.work,retained.work_id);assert(view.dirty);assert.deepEqual(view.draft,draftBefore);
 const latest=await b.eval('saved.fingerprint');assert.equal(view.reviewed,latest);
 await click(a,'rebase-draft');assert.deepEqual(await a.eval('draft()'),draftBefore);
 await click(a,'save');await saved(a,retained.revision+2);await settled(a);
 assert.deepEqual(await a.eval('saved.definition.non_goals'),[changed]);
 console.log(JSON.stringify({conflict_source_browser:{locator,source_head:trace.latest.revision,inspected_revision:view.revision,stale_base:view.base,reviewed_latest:latest,draft_unchanged:true,saved_follow_up:await a.eval('binding(saved)')}}));
 const setField=(key,value,index=0)=>a.eval(`(()=>{
   const f=$('notes').children[${index}].querySelector('[data-field='+${JSON.stringify(key)}+']');
   f.value=${JSON.stringify(value)};f.dispatchEvent(new Event('input',{bubbles:true}));
 })()`);
 await restoreRemovedContext();
 await reviseRemovedInterpretation('before');
 await reviseRemovedInterpretation('after');
 await restoreInterpretation(false);
 await restoreInterpretation(true);
 await preserveMultilineInput();
 async function restoreRemovedContext(){
   // The competing editor drops the timing, its prerequisite and the
   // interpretation. A definition-only edit must not silently author them.
   await click(b,'refresh-work');await saved(b,4);await settled(b);
   const base=await a.eval('saved');
   await set(a,'goal','Publish the dispatch card after checking the stock.');
   await b.eval("while($('notes').firstElementChild)$('notes').firstElementChild.querySelector('.note-heading button').click()");
   await click(b,'save');await saved(b,5);await settled(b);
   assert.equal(await b.eval('saved.sources.length'),0);
   await click(a,'save');await settled(a);await click(a,'review-latest');await settled(a);
   await click(a,'rebase-draft');
   const edits=await a.eval('draft().material_edits');
   for(const [i,m] of retained.relations.materials.entries()){
     assert.deepEqual(edits[i].historical,m.kind==='adapted'
       ?{work_id:base.work_id,revision:base.revision,fingerprint:base.fingerprint,source_ref:m.source_ref}:m.from);
     assert.equal(edits[i].mode,m.kind==='adapted'?'restore':'reuse');
   }
   await click(a,'save');await saved(a,6);await settled(a);
   assert.deepEqual(await a.eval('saved.sources'),retained.sources);
   assert.deepEqual(await a.eval('saved.relations.materials'),retained.relations.materials);
   await click(a,'saved-context');await settled(a);
   assert(await a.eval("$('context-view').querySelectorAll('[data-note-origin]').length>0"));
   // A later editor picks the same words from a different non-head revision.
   // Both origins are valid. Reapplying our choice must keep revision 2.
   await click(b,'refresh-work');await saved(b,6);await settled(b);
   await set(a,'non-goals','Keep the loading conditions and their sources.');
   const older={...locator,revision:1,fingerprint:trace.original.fingerprint};
   await b.eval(`(async()=>{
     const material=draft(),i=saved.sources.findIndex(n=>n.source_ref===${JSON.stringify(ref)});
     material.material_edits[i]={dependencies:material.material_edits[i].dependencies,historical:${JSON.stringify(older)},mode:'reuse'};
     const {ticket}=await api('/api/work/'+work+'/ticket',{expected:binding(saved),...material});
     await acknowledged((await api('/api/work/'+work+'/save',{...material,ticket})).saved);
   })()`);
   await saved(b,7);await settled(b);
   assert.deepEqual(await b.eval(`saved.relations.materials.find(m=>m.source_ref===${JSON.stringify(ref)}).from`),older);
   await click(a,'save');await settled(a);await click(a,'review-latest');await settled(a);
   await click(a,'rebase-draft');await click(a,'save');await saved(a,8);await settled(a);
   assert.deepEqual(await a.eval('saved.relations.materials'),retained.relations.materials);
   checks.push('Rebasing a definition change restores removed notes, prerequisites and interpretation with their exact recorded origins.');
 }
 async function reviseRemovedInterpretation(when){
   const base=await a.eval('saved'),i=base.relations.materials.findIndex(m=>m.kind==='adapted');
   assert(i>=0);
   const source={work_id:base.work_id,revision:base.revision,fingerprint:base.fingerprint,source_ref:base.sources[i].source_ref};
   const revised='Reserve '+(when==='before'?'three':'four')+' batches and verify the stock.';
   const revise=()=>setField('text',revised,i);
   await click(b,'refresh-work');await saved(b,base.revision);await settled(b);
   await set(a,'goal','Adjust the dispatch card '+when+' review.');
   if(when==='before')await revise();
   await b.eval(`$('notes').children[${i}].querySelector('.note-heading button').click()`);
   const conflict=async revision=>{
     await click(b,'save');await saved(b,revision);await settled(b);
     await click(a,'save');await settled(a);await click(a,'review-latest');await settled(a);
     await click(a,'rebase-draft');assert.equal(await a.eval('saved.revision'),revision);
   };
   await conflict(base.revision+1);
   if(when==='after'){
     assert.deepEqual(await a.eval(`draft().material_edits[${i}]`),{historical:source,mode:'restore',
       dependencies:base.relations.materials[i].dependencies.map(ref=>base.sources.findIndex(s=>s.source_ref===ref))});
     await revise();
     // A second rebase cannot invent a locator in a revision without the note.
     await set(b,'non-goals','Leave the bay unchanged.');await conflict(base.revision+2);
   }
   const next=await a.eval('saved.revision+1');
   assert.deepEqual(await a.eval(`draft().material_edits[${i}].historical`),source);
   await click(a,'save');await saved(a,next);await settled(a);
   const recorded=await a.eval('saved');
   const material=recorded.relations.materials.find(m=>m.kind==='adapted');
   assert.deepEqual(material.from,source);assert.deepEqual(material.dependencies,base.relations.materials[i].dependencies);
   await click(a,'saved-context');await settled(a);
   await a.eval(`[...$('context-view').querySelectorAll('[data-note-origin]')].find(b=>JSON.parse(b.dataset.noteOrigin).source_ref===${JSON.stringify(source.source_ref)}).click()`);await settled(a);
   assert.equal(await a.eval("$('history-revision').value"),String(source.revision));
   assert.equal(await a.eval("$('history-view').querySelector('article > strong').parentElement.querySelector('.note-text').textContent"),base.sources[i].bounded_summary);
   const exported=await a.eval("api('/api/work/'+work+'/export')");
   assert.deepEqual(exported.revisions.at(-1).relations.materials.find(m=>m.kind==='adapted').from,source);
   assert.deepEqual(exported.revisions[source.revision-1].relations.materials[i],base.relations.materials[i]);
   checks.push('Editing an interpretation '+when+' rebase links to the edited occurrence on screen and in the export, retaining prerequisites and its own earlier origin');
 }
 async function restoreInterpretation(releaseCondition){
   // A classification-only adaptation can have the same text as its parent.
   // A later explicit rewrite can legitimately remove the parent's condition.
   const before=await a.eval('saved'),i=before.relations.materials.findIndex(m=>m.kind==='adapted');
   assert.equal(before.relations.materials[i].dependencies.length,1);
   const requireOnly=(index,required)=>a.eval(`(()=>{
     const menu=$('notes').children[${index}].querySelector('.dependencies');
     menu.closest('details').open=true;
     for(const o of menu.options)o.selected=o.value===$('notes').children[${required??-1}]?.id;
     menu.dispatchEvent(new Event('change',{bubbles:true}));
   })()`);
   const field=releaseCondition?'text':'label';
   const value=releaseCondition?'Use the reserved stock regardless of press timing.':'Open question';
   await setField(field,value,i);
   if(releaseCondition)await requireOnly(i,null);
   await click(a,'save');await saved(a,before.revision+1);await settled(a);
   const base=await a.eval('saved'),at=base.relations.materials.findIndex(m=>m.kind==='adapted');
   assert.equal(base.relations.materials[at].dependencies.length,releaseCondition?0:1);
   assert.equal(base.sources[at][releaseCondition?'bounded_summary':'why_included'],value);
   await click(b,'refresh-work');await saved(b,base.revision);await settled(b);
   await set(a,'goal','Print the dispatch card for shift '+base.revision);
   await b.eval(`$('notes').children[${at}].querySelector('.note-heading button').click()`);
   await click(b,'save');await saved(b,base.revision+1);await settled(b);
   await click(a,'save');await settled(a);await click(a,'review-latest');await settled(a);await click(a,'rebase-draft');
   const exact=await a.eval('draft()');
   assert.equal(exact.material_edits[at].mode,'restore');
   if(!releaseCondition){
     await requireOnly(at,null);await click(a,'save');await settled(a);
     assert.match(await a.eval("$('status').textContent"),/required notes changed/i);
     assert.equal(await a.eval('saved.revision'),base.revision+1);
     const required=exact.material_edits[at].dependencies[0];
     await requireOnly(at,required);
     assert.deepEqual(await a.eval('draft()'),exact);
     // An edit can also change the required note's identity without
     // deselecting it. Reverting the text must make it usable again.
     await setField('text','A different condition',required);
     await click(a,'save');await settled(a);
     assert.match(await a.eval("$('status').textContent"),/required notes changed/i);
     assert.equal(await a.eval('saved.revision'),base.revision+1);
     await setField('text',exact.notes[required].text,required);
     assert.deepEqual(await a.eval('draft()'),exact);
   }
   await click(a,'save');await saved(a,base.revision+2);await settled(a);
   const restored=await a.eval("api('/api/work/'+work+'/export').then(x=>x.revisions.at(-1))");
   assert.deepEqual(restored.sources,base.sources);
   assert.deepEqual(restored.relations.materials,base.relations.materials);
   checks.push(releaseCondition?'Restoration respects a condition removed by the saved interpretation.':
     'Restoration accepts a label-only interpretation and refuses to drop its condition. The draft remains correctable.');
 }
 async function preserveMultilineInput(){
   const definition={goal:'Check the line endings',success_criteria:['Verify one\nwhole condition'],non_goals:['Publish\r\nwithout review']};
   const note={text:'First line\r\nSecond line',source:'Field log\nSheet 2',observed_at:'2026-08-02T17:05:00.000Z',provenance:'user_declaration',label:'Changed assumption / user correction'};
   const data={definition,notes:[note],material_edits:[{dependencies:[],adapts:null}],files:[]};
   const first=await a.eval(`(async()=>{const data=${JSON.stringify(data)},d=await api('/api/drafts',data);return (await api('/api/work/'+d.work_id+'/save',{...data,ticket:d.ticket})).saved})()`);
   await a.eval(`openWork(${JSON.stringify(first.work_id)})`);await saved(a,1);await settled(a);
   assert.deepEqual(await a.eval('draft().notes'),data.notes);
   assert.deepEqual(await a.eval('draft().definition'),first.definition);
   await setField('text','Changed observation');await setField('source','Other log');
   await setField('text',note.text);
   assert.equal(await a.eval('draft().notes[0].provenance'),'derived_interpretation');
   await setField('source',note.source);
   assert.deepEqual(await a.eval('draft().notes'),data.notes);
   await setField('provenance','derived_interpretation');
   await setField('text','Changed again');await setField('text',note.text);
   assert.equal(await a.eval('draft().notes[0].provenance'),'derived_interpretation');
   await setField('provenance',note.provenance);
   assert.deepEqual(await a.eval('draft().notes'),data.notes);
   await click(a,'save');await settled(a);assert.deepEqual(await a.eval('saved'),first);
   checks.push('Undoing all edits restores the original provenance and line endings. A deliberate provenance edit survives undoing a text edit.');
   assert.match(await a.eval("$('status').textContent"),/Saved revision 1/);
   await set(a,'goal','Only the goal changed');
   await click(a,'save');await saved(a,2);await settled(a);
   const second=await a.eval('saved');
   assert.deepEqual(second.sources,first.sources);
   assert.deepEqual(second.relations,first.relations);
   assert.deepEqual(second.definition,{...first.definition,goal:'Only the goal changed'});
   await set(a,'criteria','First condition\nSecond condition');
   await a.eval("(()=>{const f=$('notes').querySelector('[data-field=text]');f.value+='!';f.dispatchEvent(new Event('input',{bubbles:true}))})()");
   await click(a,'save');await saved(a,3);await settled(a);
   const edited=await a.eval('saved');
   assert.deepEqual(edited.definition.success_criteria,['First condition','Second condition']);
   assert.equal(edited.sources[0].trust_class,'derived_interpretation');
   assert.equal(edited.sources[0].compatibility_source_ref.external_id,note.source);
   assert.equal(edited.relations.materials[0].from.source_ref,first.sources[0].source_ref);
   checks.push('Save unchanged and edit only the goal without altering CRLF, multiline attribution or list boundaries. Explicit edits still create an adaptation.');
   // An in-place edit may still carry the field log's attribution. Retain
   // it verbatim until the user explicitly chooses to author a revision.
   await b.eval(`openWork(${JSON.stringify(edited.work_id)})`);await saved(b,3);await settled(b);
   await set(a,'goal','Keep the attributed field log.');
   await b.eval("document.querySelector('.note-heading button').click()");
   await click(b,'save');await saved(b,4);await settled(b);
   await click(a,'save');await settled(a);await click(a,'review-latest');await settled(a);await click(a,'rebase-draft');
   const occurrence={work_id:edited.work_id,revision:3,fingerprint:edited.fingerprint,source_ref:edited.sources[0].source_ref};
   assert.deepEqual(await a.eval('draft().material_edits[0]'),{mode:'reuse',historical:occurrence,dependencies:[]});
   assert.equal(await a.eval('draft().notes[0].source'),note.source);
   assert.equal(await a.eval('draft().notes[0].observed_at'),note.observed_at);
   const revised='Carry the two readings into the next shift.';
   await a.eval(`(()=>{const f=$('notes').querySelector('[data-field=text]');f.value=${JSON.stringify(revised)};f.dispatchEvent(new Event('input',{bubbles:true}))})()`);
   assert.equal(await a.eval('draft().notes[0].source'),note.source);
   assert.equal(await a.eval('draft().notes[0].observed_at'),note.observed_at);
   assert(await a.eval("$('notes').querySelector('[data-revival] button').checkVisibility()"));
   await a.eval("$('notes').querySelector('[data-revival] button').click()");
   assert.equal(await a.eval('draft().notes[0].source'),edited.author_ref);
   assert.equal(await a.eval('draft().notes[0].observed_at'),null);
   assert.deepEqual(await a.eval('draft().material_edits[0]'),{mode:'adapt',historical:occurrence,dependencies:[]});
   await click(a,'save');await saved(a,5);await settled(a);
   assert.deepEqual(await a.eval('saved.relations.materials[0].from'),occurrence);
   const history=await a.eval("api('/api/work/'+work+'/export')");
   assert.equal(history.revisions[4].sources[0].bounded_summary,revised);
   assert.deepEqual(history.revisions[2],edited);
   checks.push('A removed field interpretation keeps the original source and time until explicit attribution of a new interpretation. Its direct predecessor is still inspectable.');
 }
 checks.push('latest-version conflict: activate the recorded source with the keyboard, open its exact non-head revision and note, retain the stale draft and save on the explicitly reviewed base');
}
