import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { checkControlBoundaryContrast } from './browser-control-contrast.mjs';

// These checks run in the existing owned Chrome/workerd/D1 harness. Faults hold
// real responses or the native File.text continuation; mutations use UI handlers.
export async function browserDraftSafety({c,root,click,set,saved,settled,wait,barrier,requests,replaceRuntime,checks,group,fixture,share}) {
  const failures=[];
  async function check(name,fn){try{await fn();checks.push(name);console.log('draft-safety PASS: '+name);}catch(e){failures.push({name,error:e.stack});console.log('draft-safety FAIL: '+name+' '+e.message);}}
  async function pick(id,file){const {root:node}=await c.send('DOM.getDocument');const {nodeId}=await c.send('DOM.querySelector',{nodeId:node.nodeId,selector:'#'+id});await c.send('DOM.setFileInputFiles',{nodeId,files:[file]});}
  async function create(){await click(c,'new-work');await settled(c);await set(c,'goal','Disposable QA work');await set(c,'criteria','Retain exact material');await click(c,'save');await saved(c,1);await settled(c);}
  // Only navigation/explicit discard confirmations are accepted by default.
  let accept=true;
  const dialogs=m=>{if(m.method==='Page.javascriptDialogOpening')void c.send('Page.handleJavaScriptDialog',{accept});};c.handlers.push(dialogs);
  async function editing(){
    await check('Review colliding names before adding, then open an earlier decision file without changing the draft',async()=>{
      await create();
      const paths=[], bodies=['First reply\r\n','<b>Second reply</b>\n'];
      for(const [i,body] of bodies.entries()){
        const dir=await mkdtemp(path.join(root,'reply-'));
        const file=path.join(dir,'reply.md');
        await writeFile(file,body);
        paths.push(file);
      }
      async function select(){
        const {root:doc}=await c.send('DOM.getDocument');
        const {nodeId}=await c.send('DOM.querySelector',{nodeId:doc.nodeId,selector:'#work-files'});
        await c.send('DOM.setFileInputFiles',{nodeId,files:paths});
        await wait(()=>c.eval("$('file-name-review')?.open&&!busy"),'review both copies');
      }
      const start=requests.length;
      await select();
      assert.deepEqual(await c.eval("Array.from(document.querySelectorAll('#file-name-review pre'),e=>e.textContent)"),bodies.map(text=>text.trim()));
      assert(await c.eval("!$('file-name-review').querySelector('b')&&!dirty&&!selectedFiles.length"));
      await c.eval("$('file-name-review').querySelector('button').click()");
      await wait(()=>c.eval("!$('file-name-review')"),'close review');
      assert(await c.eval("!dirty&&!selectedFiles.length"));
      await select();
      await c.eval("$('file-name-review').querySelector('button:last-child').click()");
      assert.deepEqual(await c.eval('selectedFiles.map(f=>f.name)'),['1-reply.md','2-reply.md']);
      assert(!requests.slice(start).some(r=>r.method==='POST'&&/\/(drafts|ticket|save)$/.test(r.path)));
      await click(c,'save');await saved(c,2);
      const original=await c.eval('saved');
      assert.deepEqual(original.files.map(f=>f.digest),bodies.map(b=>'sha256:'+createHash('sha256').update(b).digest('hex')));
      await c.eval(`(()=>{
        $('file-selection').lastElementChild.querySelector('button').click();
        noteRow({label:'Unclassified / needs review',provenance:'user_declaration',text:'Read both replies.',
          source:chroniclePrefix+'Decision|-|'+saved.fingerprint+'|Editor',observed_at:null});
        changed();
      })()`);
      await click(c,'save');await saved(c,3);
      // Exercise the record-to-reader boundary even on clients whose parser
      // only emits whole-revision pins. Render detached records synchronously.
      const scopes=await c.eval(`(()=>{
        const parse=chronicleDeclaration;
        const note=saved.sources.find(n=>parse(n)?.pin===saved.predecessor);
        const pins=[];
        try{
          for(const file of [0,1,undefined]){
            chronicleDeclaration=n=>n===note?{...parse(n),kind:'Citation',file}:parse(n);
            recordWorkspace(saved,saved,note.source_ref,{basisFiles:(_,ref)=>{
              pins.push([ref.pin===saved.predecessor,ref.declared===note.source_ref,ref.file??null]);
            }});
          }
        }finally{chronicleDeclaration=parse;}
        return pins;
      })()`);
      assert.deepEqual(scopes,[[true,true,0],[true,true,1],[true,true,null]]);
      await set(c,'goal','Unsaved title');
      const before=await c.eval('JSON.stringify([saved,selectedFiles,draft(),dirty,location.href])');
      const offset=requests.length;
      await c.eval("document.querySelector('#work-record .open-basis-files').click()");
      await wait(()=>c.eval("document.querySelectorAll('#basis-files [data-file-index]').length===2"),'pinned files');
      assert(!requests.slice(offset).some(r=>r.path.includes('/files/')));
      await c.eval("document.querySelectorAll('#basis-files [data-file-index]')[1].querySelector('button').click()");
      await wait(()=>c.eval("!!$('basis-files').querySelector('pre')"),'read second original');
      assert.equal(await c.eval("$('basis-files').querySelector('pre').textContent"),bodies[1]);
      assert.deepEqual(requests.slice(offset).filter(r=>r.path.includes('/files/')).map(r=>r.path),
        ['/api/work/'+original.work_id+'/files/2/'+original.fingerprint.slice(7)+'/1']);
      await c.eval("$('basis-files').querySelector('button').click()");
      assert.equal(await c.eval('JSON.stringify([saved,selectedFiles,draft(),dirty,location.href])'),before);
      assert(!requests.slice(offset).some(r=>r.method==='POST'&&/\/(ticket|save)$/.test(r.path)));
    });
    await check('Editing during a new or existing work ticket requires a fresh explicit Save',async()=>{
      await click(c,'new-work');await settled(c);await set(c,'criteria','Retain my edits');
      for(const [route,revision] of [['/api/drafts',1],['/ticket',2]]){
        const goal='Revised draft '+revision;
        await set(c,'goal',revision===1?'Initial draft':goal);
        const before=await c.eval("api('/api/works')"),id=await c.eval('work'),start=requests.length;
        const count=suffix=>requests.slice(start).filter(r=>r.method==='POST'&&r.path.endsWith(suffix)).length;
        const held=await barrier(c,route);await click(c,'save');await held.wait();
        try {
          assert(await c.eval("!$('goal').matches(':disabled')"));
          // The second draft returns to its original text but belongs to a newer edit.
          if(revision===2)await set(c,'goal','Temporary edit');
          await set(c,'goal',goal);
        } finally {await held.release();}
        assert.equal(count('/save'),0);assert.equal(count(route),1);
        assert.equal(await c.eval('work'),id);assert.equal(await c.eval("$('goal').value"),goal);
        assert(await c.eval("dirty&&!pending&&!saveTicket&&$('conflict').hidden&&$('uncertain').hidden&&!$('save').disabled"));
        assert.match(await c.eval("$('status').textContent"),/changed.*no save.*save again/i);
        assert.deepEqual(await c.eval("api('/api/works')"),before);
        await click(c,'save');await saved(c,revision);
        assert.equal(count(route),2);assert.equal(count('/save'),1);
        assert.equal(await c.eval('saved.definition.goal'),goal);
      }
    });
    await check('Conflict review requires the complete displayed version before changing the save base',async()=>{
      await create();
      const id=await c.eval('work');
      // Another writer keeps advancing while the tab retains its original draft.
      async function advance(criterion){
        return c.eval(`(async()=>{
          const url='/api/work/'+work, head=(await api(url)).saved;
          const {ticket}=await api(url+'/ticket',{expected:binding(head)});
          const definition={...head.definition,success_criteria:[...head.definition.success_criteria,${JSON.stringify(criterion)}]};
          return (await api(url+'/save',{ticket,definition,notes:[],files:head.files})).saved;
        })()`);
      }
      await set(c,'goal','Retain this local draft');
      const second=await advance('Second version');
      await click(c,'save');await settled(c);
      assert(await c.eval("$('review-latest').checkVisibility()"));
      await click(c,'review-latest');await settled(c);
      assert.equal(await c.eval("$('conflict-latest').firstElementChild.dataset.fingerprint"),second.fingerprint);
      assert(await c.eval("$('rebase-draft').checkVisibility()"));
      const third=await advance('Keep the newest condition');
      const held=await barrier(c,'/context');
      await click(c,'review-latest');await held.wait();
      try {
        assert(await c.eval("!$('rebase-draft').checkVisibility()"));
        await click(c,'rebase-draft');
        assert.equal(await c.eval('saved.revision'),1);
      } finally {await held.release('unavailable');}
      assert(await c.eval("!$('rebase-draft').checkVisibility() && !reviewed"));
      await click(c,'rebase-draft');await click(c,'save');await settled(c);
      assert.equal(await c.eval("$('goal').value"),'Retain this local draft');
      assert.equal(await c.eval('saved.revision'),1);
      assert.deepEqual(await c.eval("api('/api/work/'+work).then(v=>v.saved)"),third);
      c.beforeRequest={method:'POST',path:'/api/work/'+id+'/context',response:{status:200,data:{}}};
      await click(c,'review-latest');await settled(c);
      assert(await c.eval("!$('rebase-draft').checkVisibility() && !reviewed"));
      await click(c,'review-latest');await settled(c);
      assert.match(await c.eval("$('conflict-latest').innerText"),/Keep the newest condition/);
      await click(c,'rebase-draft');
      assert.equal(await c.eval('saved.fingerprint'),third.fingerprint);
      assert.equal(await c.eval("$('goal').value"),'Retain this local draft');
      await set(c,'criteria',third.definition.success_criteria.join('\n'));
      await click(c,'save');await saved(c,4);await settled(c);
      assert.equal(await c.eval('saved.predecessor'),third.fingerprint);
      assert.deepEqual(await c.eval('saved.definition.success_criteria'),third.definition.success_criteria);
    });
    await create();
    const exported=await c.eval("api('/api/work/'+work+'/export')");
    const reconstructionRoute=['web_planning_export.v0.3','web_planning_export.v0.4','web_planning_export.v0.5'].includes(exported.format)?'/api/reconstruct-files':'/api/reconstruct';
    const exportPath=path.join(root,'draft-safety-export.json');await writeFile(exportPath,JSON.stringify(exported));
    // This file is immutable for the rest of the run. Both readers start
    // on their own clean stores and perform the actual import via the UI.
    share(Object.freeze({exportPath,reconstructionRoute}));
    await check('Stale project token rechecks the same owner without losing edits or repeating a write',async()=>{
      const checked=()=>wait(()=>c.eval("!capacityInFlight&&$('draft-capacity')?.dataset.state==='fits'"),'draft capacity');
      const dropToken=()=>c.send('Network.deleteCookies',{name:'web_planning_csrf',url:c.origin+'/'});
      await checked();
      await dropToken();
      const start=requests.length;
      await set(c,'goal','Unsaved revision after the project token changed');
      await click(c,'check-capacity');await checked();
      assert.equal(await c.eval("$('goal').value"),'Unsaved revision after the project token changed');
      assert.equal(await c.eval('dirty && saved.revision===1 && !pending'),true);
      const posts=()=>requests.slice(start).filter(r=>r.method==='POST');
      assert.equal(posts().filter(r=>r.path.endsWith('/capacity')).length,2);
      assert(!posts().some(r=>r.path.endsWith('/save')));
      await dropToken();await click(c,'save');await settled(c);
      assert.equal(await c.eval('dirty && saved.revision===1 && !pending'),true);
      assert.equal(posts().filter(r=>r.path.endsWith('/ticket')).length,1);
      assert(!posts().some(r=>r.path.endsWith('/save')));
      await click(c,'save');await saved(c,2);await checked();
      assert.equal(await c.eval('saved.definition.goal'),'Unsaved revision after the project token changed');
      assert.equal(posts().filter(r=>r.path.endsWith('/save')).length,1);
      await c.send('Network.deleteCookies',{name:'web_planning_local',url:c.origin+'/'});
      await set(c,'goal','Private text');await click(c,'check-capacity');
      await wait(()=>c.eval("accessLost && !$('goal') && !saved && !dirty"),'real session loss clears draft');
    });
    for(const boundary of ['file','response'])await check('H6 actual Add context during '+boundary,async()=>{
      await replaceRuntime();await click(c,'new-work');await settled(c);await pick('import-file',exportPath);
      let held;
      if(boundary==='file')await c.eval("window.originalFileText=File.prototype.text;File.prototype.text=async function(){const text=await originalFileText.call(this);window.fileReadHeld=true;await new Promise(resolve=>window.releaseFileRead=resolve);return text;}");
      else held=await barrier(c,reconstructionRoute);
      const start=requests.length;await click(c,'import');
      if(held)await held.wait();else await wait(()=>c.eval('window.fileReadHeld===true'),'native file read');
      await click(c,'add-note');
      assert.equal(await c.eval("$('notes').children.length"),1,'actual button adds a row');
      if(held)await held.release();else {await c.eval('window.releaseFileRead();File.prototype.text=window.originalFileText');await settled(c);}
      assert.equal(await c.eval("$('notes').children.length"),1,'new note survives the continuation');
      assert.equal(requests.slice(start).filter(r=>r.path===reconstructionRoute).length,boundary==='file'?0:1);
      assert.match(await c.eval("$('status').textContent"),boundary==='file'?/not requested/i:/newer draft is retained/i);
      if(held)assert.equal((await c.eval('api("/api/works")')).items.length,1,'restoration really committed once');
    });
    await check('H6 unchanged reconstruction into an empty replacement store',async()=>{
      await replaceRuntime();await pick('import-file',exportPath);await click(c,'import');await settled(c);await saved(c,1);
      assert.equal(await c.eval("$('goal').value"),'Disposable QA work');assert.match(await c.eval("$('status').textContent"),/Reconstructed/);
    });
    for(const boundary of ['file','response'])await check('H6 local file chooser during '+boundary,async()=>{
      await replaceRuntime();await click(c,'new-work');await settled(c);await pick('import-file',exportPath);
      const localFile=path.join(root,'during-import.txt');await writeFile(localFile,'Selected original bytes');
      let held;if(boundary==='file')await c.eval("window.originalFileText=File.prototype.text;File.prototype.text=async function(){const text=await originalFileText.call(this);window.fileReadHeld=true;await new Promise(resolve=>window.releaseFileRead=resolve);return text;}");else held=await barrier(c,reconstructionRoute);
      await click(c,'import');if(held)await held.wait();else await wait(()=>c.eval('window.fileReadHeld===true'),'file chooser boundary');
      const locked=await c.eval("$('work-files').matches(':disabled')");if(!locked)await pick('work-files',localFile);
      if(held)await held.release();else {await c.eval('window.releaseFileRead();File.prototype.text=window.originalFileText');await settled(c);}
      if(locked){assert.equal(await c.eval("$('work-files').matches(':disabled')"),false);await pick('work-files',localFile);await settled(c);}
      const files=await c.eval('selectedFiles.map(f=>f.name)');console.log(JSON.stringify({file_chooser_boundary:{boundary,locked,files}}));
      assert(files.includes('during-import.txt'),'an enabled file chooser must not silently discard the selected bytes');
    });
  }
  async function mutations({exportPath,reconstructionRoute}){
    for(const boundary of ['file','response'])for(const mutation of ['remove-note','remove-file','authored-input','reselect-file'])await check('H6 '+mutation+' during '+boundary,async()=>{
      await replaceRuntime();await click(c,'new-work');await settled(c);await set(c,'goal','Retained local draft');await click(c,'new-authored');await settled(c);await set(c,'authored-text','Local original');await click(c,'add-note');await pick('import-file',exportPath);
      let held;
      if(boundary==='file')await c.eval("window.originalFileText=File.prototype.text;File.prototype.text=async function(){const text=await originalFileText.call(this);window.fileReadHeld=true;await new Promise(resolve=>window.releaseFileRead=resolve);return text;}");
      else held=await barrier(c,reconstructionRoute);
      const start=requests.length;await click(c,'import');if(held)await held.wait();else await wait(()=>c.eval('window.fileReadHeld===true'),'file continuation');
      if(mutation==='remove-note')await c.eval("$('notes').firstElementChild.querySelector('button').click()");
      if(mutation==='remove-file')await c.eval("$('file-selection').querySelector('button').click()");
      if(mutation==='authored-input')await set(c,'authored-text','Newer original writing');
      if(mutation==='reselect-file')await set(c,'authored-file','');
      if(held)await held.release();else {await c.eval('window.releaseFileRead();File.prototype.text=window.originalFileText');await settled(c);}
      assert.equal(await c.eval("$('goal').value"),'Retained local draft');
      if(mutation==='remove-note')assert.equal(await c.eval("$('notes').children.length"),0);
      if(mutation==='remove-file')assert.equal(await c.eval('selectedFiles.length'),0);
      if(mutation==='reselect-file')assert.equal(await c.eval("$('authored-file').value"),'');
      if(mutation==='authored-input')assert.equal(await c.eval("$('authored-text').value"),'Newer original writing');
      assert.equal(requests.slice(start).filter(r=>r.path===reconstructionRoute).length,boundary==='file'?0:1);
    });
  }
  async function recovery({exportPath,reconstructionRoute}){
    await check('H9 lost erase acknowledgement followed by failed list read',async()=>{
      await replaceRuntime();await create();await click(c,'erase');const held=await barrier(c,'/erase');const start=requests.length;
      await click(c,'confirm-erase');await held.wait();c.listFailure='http';await held.release('disconnect');
      const message=await c.eval("$('status').textContent");assert.match(message,/unknown|could not be confirmed/i);assert.doesNotMatch(message,/revision \d+ is retained/i);
      assert.equal(requests.slice(start).filter(r=>r.path.endsWith('/erase')).length,1,'never retry erasure');
      await click(c,'refresh-list');await settled(c);assert.match(await c.eval("$('erase-outcome').textContent"),/unknown|could not be confirmed/i,'list absence cannot confirm deletion');
      await click(c,'erase-reconcile');await settled(c);assert.match(await c.eval("$('erase-outcome').textContent"),/confirmed.*erased|erasure confirmed/i);
    });
    await check('H10 new manuscript in a saved work has local provenance',async()=>{
      await replaceRuntime();await create();await click(c,'new-authored');await settled(c);
      assert.doesNotMatch(await c.eval("$('authored-state').textContent"),/Read from saved revision/);
      await set(c,'authored-text','Original manuscript\n');await click(c,'save');await saved(c,2);await settled(c);
      assert.match(await c.eval("$('authored-state').textContent"),/Read from saved revision 2/);
      await set(c,'authored-text','Edited manuscript\n');assert.match(await c.eval("$('authored-state').textContent"),/Unsaved/);
    });
    await check('H10 same-name local bytes, save and exact reopening',async()=>{
      await replaceRuntime();await create();await click(c,'new-authored');await settled(c);await set(c,'authored-text','Saved original');await click(c,'save');await saved(c,2);await settled(c);
      await c.eval("$('file-selection').querySelector('button').click()");
      const text='\uFEFFLocal replacement\r\nOriginal bytes\r\n',file=path.join(root,'manuscript.txt');await writeFile(file,text);
      await pick('work-files',file);await settled(c);await set(c,'authored-file','manuscript.txt');await click(c,'open-authored');await settled(c);
      assert.doesNotMatch(await c.eval("$('authored-state').textContent"),/Read from saved revision/);
      assert.equal(Buffer.from(await c.eval('selectedFiles[0].data'),'base64').toString(),text);
      await click(c,'save');await saved(c,3);await settled(c);
      assert.match(await c.eval("$('authored-state').textContent"),/Read from saved revision 3/);
      assert.equal(await c.eval('fileText(selectedFiles[0],saved)'),text);
      await set(c,'authored-text','Edited local replacement');assert.match(await c.eval("$('authored-state').textContent"),/Unsaved/);
    });
    await check('H9 exact failed/present reads and ordinary stale-head refusal',async()=>{
      await replaceRuntime();await create();const id=await c.eval('work');
      c.beforeRequest={path:'/api/work/'+id+'/erase',method:'POST',unavailable:true};
      await click(c,'erase');await click(c,'confirm-erase');await settled(c);
      assert.match(await c.eval("$('erase-outcome').textContent"),/unknown/);
      c.beforeRequest={path:'/api/work/'+id,method:'GET',unavailable:true};await click(c,'erase-reconcile');await settled(c);
      assert.match(await c.eval("$('erase-outcome').textContent"),/unknown.*read failed/);
      c.beforeRequest={path:'/api/work/'+id,method:'GET',response:{status:404,error:'work_unavailable'}};await click(c,'erase-reconcile');await settled(c);
      assert.match(await c.eval("$('erase-outcome').textContent"),/unknown/);assert.doesNotMatch(await c.eval("$('erase-outcome').textContent"),/Erasure confirmed/);
      await click(c,'erase-reconcile');await settled(c);assert.match(await c.eval("$('erase-outcome').textContent"),/revision 1 exists at this read/);
      await click(c,'erase');
      await c.eval("(async()=>{const draftValue=draft();draftValue.definition.goal='Concurrent saved work';const t=await api('/api/work/'+work+'/ticket',{expected:binding(saved),...draftValue});await api('/api/work/'+work+'/save',{ticket:t.ticket,...draftValue});})()");
      const start=requests.length;await click(c,'confirm-erase');await settled(c);assert.match(await c.eval("$('erase-outcome').textContent"),/Erase was refused/);
      await click(c,'erase-reconcile');await settled(c);assert.match(await c.eval("$('erase-outcome').textContent"),/revision 2 exists at this read/);
      await click(c,'erase');assert.equal(await c.eval("$('erase-confirm').hidden"),true,'old cached revision cannot authorize another attempt');
      assert.equal(requests.slice(start).filter(r=>r.path.endsWith('/erase')).length,1);
      await click(c,'refresh-work');await settled(c);await click(c,'erase');await click(c,'confirm-erase');await settled(c);
      assert.match(await c.eval("$('erase-outcome').textContent"),/Erasure confirmed/);assert.equal(await c.eval("$('editor').hidden"),true);
    });
    await check('H7 late scene body, loaded lineage and scene selection input',async()=>{
      await replaceRuntime();await create();await click(c,'new-authored');await settled(c);await set(c,'authored-text','Saved source');await click(c,'save');await saved(c,2);await settled(c);
      await click(c,'scene-new');await set(c,'scene-title','First scene');await set(c,'scene-viewpoint','Narrator');await set(c,'authored-text','First scene body');await click(c,'save');await saved(c,3);await settled(c);
      const first=await c.eval('activeScene.id');const suffix=await c.eval("'/files/'+saved.revision+'/'+saved.fingerprint.slice(7)+'/'+saved.files.findIndex(f=>f.name===sceneFile)");
      const held=await barrier(c,suffix);await click(c,'refresh-work');await held.wait();await set(c,'authored-text','Newer source body');await held.release();
      assert.equal(await c.eval("$('authored-text').value"),'Newer source body');assert.equal(await c.eval('sceneBook.scenes[0].id'),first);assert.equal(await c.eval('dirty'),true);
      await click(c,'save');await saved(c,4);await settled(c);await click(c,'scene-new');await set(c,'scene-title','Second scene');await set(c,'authored-text','Second scene body');await click(c,'save');await saved(c,5);await settled(c);
      assert.equal(await c.eval('sceneBook.scenes.length'),2);
      // Native select popups do not accept this headless CDP key driver on macOS.
      // Dispatch the ordinary selection input in the rendered control; this is
      // handler/browser coverage, not a claim of physical keyboard testing.
      await set(c,'scene-choice',first);
      await click(c,'scene-open');assert.equal(await c.eval('activeScene.id'),first);assert.equal(await c.eval('dirty||sceneModified'),false);
      const originalBody=await c.eval("$('authored-text').value"),source=await c.eval("'/files/'+saved.revision+'/'+saved.fingerprint.slice(7)+'/'+saved.files.findIndex(f=>f.name==='manuscript.txt')");
      await set(c,'authored-file','manuscript.txt');const reading=await barrier(c,source);await click(c,'open-authored');await reading.wait();await click(c,'add-note');await reading.release();
      assert.equal(await c.eval("$('authored-text').value"),originalBody);assert.equal(await c.eval("$('authored-text').disabled"),false);assert.doesNotMatch(await c.eval("$('authored-state').textContent"),/Reading exact/);
      await c.eval("$('scene-add-proposal').closest('details').open=true");await click(c,'scene-add-proposal');await click(c,'scene-add-proposal');assert.equal(await c.eval("document.activeElement===$('scene-proposals').lastElementChild.querySelector('[data-scene-field=kind]')"),true);
      assert.deepEqual(await c.eval("[...document.querySelectorAll('[data-scene-remove]')].map(b=>b.textContent)"),['Remove proposed change 1','Remove proposed change 2']);
      await c.eval("$('scene-proposals').lastElementChild.querySelector('[data-scene-remove]').click()");assert.equal(await c.eval("document.activeElement===$('scene-proposals').firstElementChild.querySelector('[data-scene-remove]')"),true);
      const workId=await c.eval('work'),sceneSuffix=await c.eval("'/files/'+saved.revision+'/'+saved.fingerprint.slice(7)+'/'+saved.files.findIndex(f=>f.name===sceneFile)");
      const reloading=await barrier(c,sceneSuffix);await click(c,'refresh-work');await reloading.wait();
      await click(c,'new-work');assert.equal(await c.eval('work'),workId,'navigation serializes behind the exact saved-file read');await reloading.release();
      await click(c,'new-work');await settled(c);assert.equal(await c.eval('work===null&&sceneBook===null&&activeScene===null'),true);
      const lost=await barrier(c,sceneSuffix);await c.eval("$('work-list').querySelector('button').click()");await lost.wait();
      c.accessBoundary='challenge';await c.eval('api("/api/works").catch(e=>e.message)');assert.equal(await c.eval("accessLost&&sceneBook===null&&activeScene===null&&!$('editor')"),true);
      await lost.release();assert.equal(await c.eval("accessLost&&sceneBook===null&&activeScene===null&&!$('authored-text')"),true);

    });
    for(const operation of ['import','erase'])await check('H2/H6/H9 access loss invalidates late '+operation,async()=>{
      await replaceRuntime();if(operation==='erase')await create();else await pick('import-file',exportPath);
      const held=await barrier(c,operation==='erase'?'/erase':reconstructionRoute);
      if(operation==='erase')await click(c,'erase');await click(c,operation==='erase'?'confirm-erase':'import');await held.wait();
      c.accessBoundary='challenge';await c.eval('api("/api/works").catch(e=>e.message)');
      assert.equal(await c.eval("accessLost&&!$('editor')&&!$('erase-recovery')"),true);
      await held.release();assert.equal(await c.eval("accessLost&&work===null&&saved===null&&!$('editor')"),true);
    });
    await check('H3 repeated note controls identify their row and preserve focus',async()=>{
      await replaceRuntime();await click(c,'new-work');await settled(c);await click(c,'add-note');await click(c,'add-note');
      assert.equal(await c.eval("document.activeElement===$('notes').lastElementChild.querySelector('textarea')"),true);
      const names=await c.eval("[...document.querySelectorAll('.note-heading button')].map(b=>b.getAttribute('aria-label')||b.textContent)");assert.equal(new Set(names).size,2);
      await c.eval("$('notes').lastElementChild.querySelector('button').click()");assert.equal(await c.eval("document.activeElement===$('notes').firstElementChild.querySelector('button')"),true);
    });
    await check('H2 cancelled voluntary logout retains the draft',async()=>{
      await set(c,'goal','Retained after cancelled logout');accept=false;await click(c,'signout');await wait(()=>c.eval("$('status')?.textContent.includes('Sign out cancelled')"),'cancel logout');
      assert.equal(await c.eval("$('goal').value"),'Retained after cancelled logout');assert.equal(await c.eval('accessLost'),false);accept=true;
    });
    await check('H1 rendered boundaries and keyboard focus',async()=>{
      await checkControlBoundaryContrast(expression=>c.eval(expression),'#goal');
      await c.eval("$('goal').focus()");await c.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await c.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
      assert.equal(await c.eval("document.activeElement.id"),'criteria');
      assert.equal(await c.eval("getComputedStyle(document.activeElement).outlineStyle"),'solid');
      // The real Tab key activates Chrome's native beforeunload prompt. Leaving
      // a dirty document through that prompt refocuses it *during* navigation,
      // racing its access check against destruction. Use the confirmed product
      // discard after checking the retained draft and the focus ring.
      await click(c,'new-work');await settled(c);
      assert(await c.eval("!dirty&&!$('goal').value"));
    });
    await check('H1 error semantics and small-viewport general errors',async()=>{
      await replaceRuntime();await click(c,'new-work');await settled(c);await set(c,'goal','Required criterion');await click(c,'save');
      assert.equal(await c.eval("$('criteria').getAttribute('aria-invalid')"),'true');assert.equal(await c.eval("$('criteria-error').hidden"),false);
      for(const width of [320,390,720,1280]){
        await c.send('Emulation.setDeviceMetricsOverride',{width,height:760,deviceScaleFactor:1,mobile:width<720});
        await c.eval("$('authored-material').open=true");await set(c,'authored-name','invalid-name');await c.eval("$('new-authored').scrollIntoView({block:'center'})");await click(c,'new-authored');await settled(c);
        assert.equal(await c.eval("document.activeElement.id"),'status');
        const observation=await c.eval("(()=>{const r=$('status').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:innerHeight,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.id||e.tagName).slice(0,12)};})()");console.log(JSON.stringify({general_error_viewport:{width,...observation}}));
        assert(observation.top>=-1&&observation.bottom<=observation.height+1&&observation.scrollWidth<=observation.width,'visible general error without horizontal overflow at '+width);
      }
    });
  }
  try {
    if(group==='workspace')await editing();
    else if(group==='draftMutations')await mutations(fixture);
    else if(group==='draftRecovery')await recovery(fixture);
    else assert.fail('unknown_draft_group');
  } finally {
    accept=true;
    try{await replaceRuntime({finish:true});}finally{c.handlers.splice(c.handlers.indexOf(dialogs),1);}
  }
  assert.deepEqual(failures,[],'rendered draft safety failures');
}
