// Deterministic UI-state regression, not a substitute for a real browser journey.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

export async function checkProjectEntryClient(){
  const source=await readFile(new URL('../apps/web_planning/src/projects-client.js.txt',import.meta.url),'utf8');
  const elements=new Map(),events=new Map(),calls=[],responses=[],locations=[],planReads=[];
  let beta=false,received=false,listedProjects=[],canCreate,focused;
  const element=id=>{if(!elements.has(id))elements.set(id,{value:id==='project-name'?'   ':'test '+id,disabled:false,hidden:false,textContent:'',children:[],
    hasAttribute:name=>id==='project-entry'&&((name==='data-beta-author'&&beta)||(name==='data-received-work'&&received)),setAttribute(name,value){this[name]=value;},
    get isConnected(){return id==='project-entry'||!!this.parent?.isConnected;},
    focus(){focused=this;},
    replaceChildren(...items){for(const child of this.children){child.parent=null;child.detachments=(child.detachments??0)+1;}this.children=[];this.append(...items);},
    append(...items){for(const child of items){child.parent=this;this.children.push(child);}}});return elements.get(id);};
  element('project-entry').append(element('projects'));
  const context=vm.createContext({console,crypto,AbortSignal,Error,JSON,location:{assign:url=>locations.push(url)},
    window:{addEventListener:(name,fn)=>events.set(name,fn)},document:{querySelector:()=>({content:'csrf'}),getElementById:element,
      createElement:tag=>Object.assign(element(crypto.randomUUID()),{tag})},
    fetch:async(path,options)=>{
      if(path==='/api/project/continuation'||path.startsWith('/api/work'))return new Promise(resolve=>{
        planReads.push({path,options,reply:(data,status=200)=>resolve(new Response(JSON.stringify(data),{status,headers:{'X-Web-Planning-Response':'1'}}))});
      });
      if(options.method==='POST'){calls.push(JSON.parse(options.body));const status=await responses.shift();return new Response(JSON.stringify(status===200?{project:{project_id:'11111111-1111-4111-8111-111111111111'}}:{error:status===422?'invalid_relation_text':status===409?'beta_project_limit':'storage_unavailable'}),{status,headers:{'X-Web-Planning-Response':'1'}});}
      return new Response(JSON.stringify({projects:listedProjects,next:null,can_create_project:canCreate}),{headers:{'X-Web-Planning-Response':'1'}});
    },
  });
  new vm.Script(source).runInContext(context);
  await vm.runInContext('projects()',context);
  function warnsOnLeave(){
    let warned=false;
    events.get('beforeunload')({preventDefault(){warned=true;}});
    return warned;
  }
  assert.equal(warnsOnLeave(),false);
  element('project-create').oninput({target:element('project-name')});
  assert.equal(warnsOnLeave(),true,'a private draft without usage filters needs an exit warning');
  element('project-criterion').value='   ';
  responses.push(422);
  await element('project-create').onsubmit({preventDefault(){}});
  assert.equal(element('project-fields').disabled,false);
  assert.equal(vm.runInContext('pending',context),null);
  assert.match(element('project-status').textContent,/Correct the fields/);
  assert(!Object.hasOwn(calls[0],'success_criterion'));
  element('project-name').value='Corrected project';
  element('project-criterion').value=' Evidence from three responses, including refusals. ';
  responses.push(503);
  await element('project-create').onsubmit({preventDefault(){}});
  assert.equal(element('project-fields').disabled,true);
  assert.equal(calls.at(-1).success_criterion,'Evidence from three responses, including refusals.');
  const frozen=JSON.stringify(calls.at(-1));
  element('project-criterion').value='Revised after the unconfirmed request';
  assert.notEqual(calls[0].request_key,calls[1].request_key);
  // A local field mutation cannot rewrite an uncertain exact request.
  element('project-name').value='Not the pending operation';
  responses.push(200);
  await element('project-create').onsubmit({preventDefault(){}});
  assert.equal(JSON.stringify(calls.at(-1)),frozen);
  assert.equal(vm.runInContext('pending',context),null);
  assert.deepEqual(locations,['/?project=11111111-1111-4111-8111-111111111111']);
  assert.equal(warnsOnLeave(),false,'a confirmed project can open without a stale draft warning');
  console.log('project entry UI state: validation correctable; unknown creation retains exact operation; acknowledged selection is explicit');

  const chooseTemplate=value=>{
    const select=element('project-template');
    select.value=value;
    select.onchange();
  };
  for(const field of ['purpose','judgment','source','unfinished','next'])element('project-'+field).value='';
  element('project-name').value='Coastal news';
  const postsBeforePreview=calls.length;
  chooseTemplate('news-watch');
  assert.equal(element('project-template-preview').hidden,false);
  assert.equal(element('project-name').value,'Coastal news');
  assert(element('project-source').value.trim());
  const edited=element('project-purpose');
  edited.value='Report on shoreline repairs.';
  element('project-create').oninput({target:edited});
  chooseTemplate('');
  assert.equal(element('project-template-preview').hidden,true);
  assert.equal(element('project-purpose').value,'Report on shoreline repairs.');
  assert.equal(element('project-source').value,'');
  assert.equal(calls.length,postsBeforePreview,'previewing and canceling must not create a project');

  chooseTemplate('news-watch');
  responses.push(503);
  await element('project-create').onsubmit({preventDefault(){}});
  const frozenTemplate=JSON.stringify(calls.at(-1));
  assert.equal(calls.at(-1).name,'Coastal news');
  assert.equal(calls.at(-1).purpose,'Report on shoreline repairs.');
  assert(!('template' in calls.at(-1)),'the ordinary project creation contract is preserved');
  chooseTemplate(''); // Simulate a local field mutation while the receipt is unknown.
  responses.push(200);
  await element('project-create').onsubmit({preventDefault(){}});
  assert.equal(JSON.stringify(calls.at(-1)),frozenTemplate);
  assert.equal(locations.at(-1),locations[0]+'#template=news-watch');
  const projectId='11111111-1111-4111-8111-111111111111';
  chooseTemplate('news-watch');
  const visibility=element('project-visibility');
  element('project-public').checked=true;
  visibility.onchange();
  assert.match(element('project-submit').textContent,/prepare public page/);
  responses.push(503,200);
  const beforeListing=locations.length;
  await element('project-create').onsubmit({preventDefault(){}});
  const originalCreation=calls.at(-1);
  assert.equal(locations.length,beforeListing,'an uncertain save must not open the editor');
  assert(!('listing' in originalCreation || 'visibility' in originalCreation));
  element('project-public').checked=false;
  visibility.onchange();
  assert.equal(element('project-submit').textContent,'Retry exact creation');
  await element('project-create').onsubmit({preventDefault(){}});
  assert.deepEqual(calls.at(-1),originalCreation);
  assert.equal(locations.at(-1),'/project-listing/'+projectId+'#template=news-watch');
  chooseTemplate('');
  assert.equal(element('project-submit').textContent,'Create private project');
  console.log('News Watch project entry: editable starters, reversible preview and exact continuation after retry');

  beta=true;
  await vm.runInContext('projects()',context);
  assert.equal(element('project-creation').open,true);
  received=true;
  await vm.runInContext('projects()',context);
  assert.equal(element('project-creation').open,false,'a received assignment takes precedence over an empty project form');
  assert.equal(element('project-creation').hidden,false);
  received=false;
  listedProjects=[{project_id:'11111111-1111-4111-8111-111111111111',name:'Already saved'}];
  responses.push(409);
  await element('project-create').onsubmit({preventDefault(){}});
  assert.equal(vm.runInContext('pending',context),null);
  assert.equal(element('project-creation').hidden,true);
  assert.equal(element('projects').children[0].children[0].href,locations[0]);
  assert.match(element('project-status').textContent,/Open a saved project from your list/);
  canCreate=true;
  await vm.runInContext('projects()',context);
  assert.equal(element('project-creation').hidden,false,'an existing owner can use an authorized second slot');
  assert.equal(element('project-creation').open,false);
  assert.equal(element('project-fields').disabled,false);
  canCreate=false;
  await vm.runInContext('projects()',context);
  assert.equal(element('project-creation').hidden,true);
  console.log('beta project entry: empty home opens creation and a concurrent creation reopens the existing project list');

  beta=false;
  const first={workspace_id:crypto.randomUUID(),project_id:crypto.randomUUID(),author_ref:crypto.randomUUID(),
    continuation_work_id:crypto.randomUUID(),name:'Workshop'};
  const earlier={...first,project_id:crypto.randomUUID(),continuation_work_id:null,name:'Earlier project'};
  const erased={...first,project_id:crypto.randomUUID(),continuation_available:false,name:'Erased work'};
  listedProjects=[first,earlier,erased];
  await vm.runInContext('projects()',context);
  const [current,legacy,unavailable]=element('projects').children;
  const field=element('project-query');
  assert.equal(element('project-filter').hidden,false);
  field.value='  WoRKShOp ';field.oninput();
  assert.deepEqual([current.hidden,legacy.hidden,unavailable.hidden],[false,true,true]);
  field.value='';field.oninput();
  assert.deepEqual([current.hidden,legacy.hidden,unavailable.hidden],[false,false,false]);
  for(const [row,project] of [[legacy,earlier],[unavailable,erased]]){
    assert.equal(row.children.length,2,'work browsing stays available without a current plan');
    assert.equal(row.children[1].className,'project-work');
    assert.equal(row.children[0].href,'/?project='+project.project_id);
  }
  assert.equal(planReads.length,0);
  const [projectLink,resume,preview]=current.children;
  assert.equal(projectLink.href,'/?project='+first.project_id);
  assert.equal(resume.href,projectLink.href+'#work='+first.continuation_work_id);
  assert.equal(resume.textContent,'Open continuing plan');
  assert.equal(resume['aria-label'],'Open continuing plan for '+first.name);
  const toggle=open=>{preview.open=open;return preview.ontoggle();};
  const text=node=>[node.textContent,...node.children.map(text)].join(' ');
  const saved={workspace_id:first.workspace_id,project_id:first.project_id,author_ref:first.author_ref,work_id:first.continuation_work_id,
    revision:2,fingerprint:'sha256:'+'b'.repeat(64),definition:{goal:'Correct the notice'},sources:[
      {why_included:'Open question',source_ref:'sha256:'+'1'.repeat(64),bounded_summary:'Which entrance?',compatibility_source_ref:{external_id:'venue reply'}},
      {why_included:'Next check',source_ref:'sha256:'+'2'.repeat(64),bounded_summary:'Read the venue map',compatibility_source_ref:{external_id:'map v2'}},
      {why_included:'New candidate',bounded_summary:'Separate interpretation'},
    ]};
  const head={work_id:saved.work_id,revision:saved.revision,fingerprint:saved.fingerprint};
  const steps=['open_question','next_check'].map((kind,i)=>({kind,basis:head,text:saved.sources[i].bounded_summary,source_ref:saved.sources[i].source_ref}));
  // Find another work from the project alone. The plan can be the
  // only item on page one. A subsequent page is an explicit read.
  const other=current.children.find(row=>row.className==='project-work');
  const byClass=(node,name)=>[...(node.className===name?[node]:[]),...node.children.flatMap(n=>byClass(n,name))];
  const readDetails=(node,open=true)=>{node.open=open;return node.ontoggle();};
  const workReads=planReads.length;
  const pageOne=readDetails(other);
  assert.equal(planReads.length,workReads+1);
  assert.equal(planReads.at(-1).path,'/api/works');
  planReads.at(-1).reply({items:[{...head,goal:'Plan only'}],next:head.work_id});
  await pageOne;
  assert.doesNotMatch(text(other),/Plan only/);
  const nextWork=other.children[1].children.find(node=>node.tag==='button');
  const pageTwo=nextWork.onclick();
  assert.equal(planReads.at(-1).path,'/api/works?cursor='+head.work_id);
  const separate={...head,work_id:'ffffffff-ffff-4fff-bfff-ffffffffffff',goal:'A separate work',retained_request:true};
  planReads.at(-1).reply({items:[separate],next:null});
  await pageTwo;
  const [row]=byClass(other,'project-work-item');
  assert.match(text(row),/Retained request.*A separate work/);
  const ref={work_id:separate.work_id,revision:separate.revision,fingerprint:separate.fingerprint};
  const basis={...ref,revision:1,fingerprint:'sha256:'+'0'.repeat(64)};
  const q={question:'Which file?',ref:{...ref,source_ref:saved.sources[0].source_ref},basis,source_ref:saved.sources[1].source_ref};
  const resumeWork={saved:{...saved,work_id:separate.work_id,definition:{goal:separate.goal}},
    resume:{head:ref,permission:{role:'owner'},next_steps:[{kind:'follow_up',basis:ref,text:q.question,follow_up:q}]}};
  const reply=async body=>{
    const loading=readDetails(row);
    assert.equal(planReads.at(-1).path,'/api/work/'+ref.work_id);
    planReads.at(-1).reply(body);
    await loading;
  };
  await reply(resumeWork);
  const linkBase=projectLink.href+'#work='+ref.work_id;
  assert.equal(byClass(row,'open-work')[0].href,linkBase);
  assert.deepEqual(byClass(row,'project-resume').map(a=>a.href),[
    linkBase+'&revision=2&fingerprint='+ref.fingerprint+'&note='+q.ref.source_ref,
    linkBase+'&revision=1&fingerprint='+basis.fingerprint+'&note='+q.source_ref
  ]);
  for(const bad of [
    {...resumeWork,saved:{...resumeWork.saved,project_id:crypto.randomUUID(),definition:{goal:'Other private work'}}},
    {...resumeWork,resume:{...resumeWork.resume,permission:{role:'shared_reader'}}},
    {...resumeWork,saved:{...resumeWork.saved,fingerprint:basis.fingerprint},resume:{...resumeWork.resume,head:{...ref,fingerprint:basis.fingerprint}}},
    {...resumeWork,resume:{...resumeWork.resume,next_steps:[{...resumeWork.resume.next_steps[0],follow_up:{...q,basis:ref}}]}}
  ]){
    await readDetails(row,false);
    await reply(bad);
    assert.match(text(row),/Cannot confirm/);
    assert.doesNotMatch(text(row),/Which file|Other private work/);
    assert.equal(byClass(row,'open-work').length,0);
  }
  const late=readDetails(row);
  await readDetails(other,false);
  planReads.at(-1).reply(resumeWork);
  await late;
  assert.doesNotMatch(text(other),/Which file|A separate work/);
  assert.equal(resume.href,projectLink.href+'#work='+first.continuation_work_id);
  for(const {options} of planReads.slice(workReads)){
    assert.equal(options.method,'GET');
    assert.equal(options.headers['X-Web-Planning-Project'],first.project_id);
  }
  planReads.length=0;
  const old=toggle(true);
  assert.deepEqual(Object.keys(planReads[0].options.headers),['X-Web-Planning-Project']);
  assert.equal(planReads[0].options.headers['X-Web-Planning-Project'],first.project_id);
  assert.equal(planReads[0].options.method,'GET');
  await toggle(false);
  const fresh=toggle(true);
  planReads[1].reply({saved,resume:{head,next_steps:steps}});await fresh;
  planReads[0].reply({saved:{...saved,revision:1,definition:{goal:'Old goal'}}});await old;
  assert.equal(preview.children[0].detachments??0,0,'leave the keyboard-focused summary attached while opening and closing');
  const visible=text(preview);
  for(const value of ['revision 2',saved.fingerprint,saved.work_id,'Correct the notice','Which entrance?','map v2','Read the venue map'])assert(visible.includes(value),value);
  assert.doesNotMatch(visible,/Old goal|Separate interpretation/);
  await toggle(false);
  const credited=toggle(true);
  const own={...saved.sources[0],compatibility_source_ref:{external_id:saved.author_ref}};
  planReads.at(-1).reply({saved:{...saved,sources:[own]},resume:{head,next_steps:[steps[0]]}});
  await credited;
  const [fields,record]=preview.children[1].children.slice(-2);
  assert(text(fields).includes('Project author')&&!text(fields).includes(saved.author_ref));
  assert(text(record).includes(saved.author_ref));
  await toggle(false);
  const noNotes=toggle(true);
  planReads.at(-1).reply({saved:{...saved,sources:[saved.sources[2]]},resume:{head,next_steps:[]}});await noNotes;
  assert.match(text(preview),/None labeled in this revision/);
  assert.doesNotMatch(text(preview),/Read the venue map|Separate interpretation/);
  await toggle(false);
  const proposal={kind:'recipient_proposal',basis:head,text:'Publish immediately.'};
  const decision={kind:'owner_decision',basis:{...head,revision:1,fingerprint:'sha256:'+'a'.repeat(64)},text:'Wait for review.'};
  const proposed=toggle(true);
  planReads.at(-1).reply({saved,resume:{head,next_steps:[proposal,decision]}});await proposed;
  assert.match(text(preview),/Recipient’s proposed next step · revision 2\s+Publish immediately/);
  assert.match(text(preview),/Owner’s recorded next action · revision 1\s+Wait for review/);
  assert.doesNotMatch(text(preview),/Read the venue map|Which entrance/);
  for(const wrong of [{...head,work_id:crypto.randomUUID()},{...head,fingerprint:decision.basis.fingerprint}]){
    await toggle(false);
    const unrelated=toggle(true);
    planReads.at(-1).reply({saved,resume:{head:wrong,next_steps:[proposal]}});await unrelated;
    assert.match(text(preview),/could not be read/);
    assert.doesNotMatch(text(preview),/Publish immediately/);
  }
  await toggle(false);
  // The question from revision 2 is still selected in revision 3. Its
  // cited note from revision 1 is no longer in the current selection.
  const currentPlan={...saved,revision:3,fingerprint:'sha256:'+'c'.repeat(64),sources:[saved.sources[0]]};
  const currentHead={...head,revision:currentPlan.revision,fingerprint:currentPlan.fingerprint};
  const question={question:'Recorded source',ref:{...head,source_ref:saved.sources[0].source_ref},
    basis:decision.basis,source_ref:saved.sources[1].source_ref,conditions:{period:'September',as_of:null},previous:null};
  const links=node=>[...(node.tag==='a'?[node]:[]),...node.children.flatMap(links)];
  async function questionPreview(value){
    const reading=toggle(true);
    planReads.at(-1).reply({saved:currentPlan,resume:{head:currentHead,next_steps:[
      {kind:'follow_up',basis:head,text:question.question,follow_up:value}]}});
    await reading;
    return links(preview);
  }
  const pins=await questionPreview(question);
  const prefix='/?project='+first.project_id+'#work='+saved.work_id;
  assert.deepEqual(pins.map(a=>a.href),[
    prefix+'&revision=2&fingerprint='+head.fingerprint+'&note='+question.ref.source_ref,
    prefix+'&revision=1&fingerprint='+decision.basis.fingerprint+'&note='+question.source_ref,
  ]);
  assert(pins.every(a=>a.target==='_blank' && a.rel==='noopener noreferrer'));
  assert(pins[0].parent.parent.children.some(child=>child.tag==='bdi' && child.textContent===question.question && child.translate===false));
  await toggle(false);
  assert.deepEqual((await questionPreview({...question,source_ref:null})).map(a=>a.href),[pins[0].href]);
  for(const change of [
    {question:'A different question'}, {ref:{...question.ref,fingerprint:currentPlan.fingerprint}},
    {ref:{...question.ref,source_ref:question.source_ref}}, {basis:{...question.basis,work_id:crypto.randomUUID()}},
    {basis:head}, {source_ref:question.source_ref+'&extra=1'},
  ]){
    await toggle(false);
    assert.deepEqual(await questionPreview({...question,...change}),[]);
    assert.match(text(preview),/could not be read/);
  }
  await toggle(false);
  const mismatched=toggle(true);
  planReads.at(-1).reply({saved:{...saved,work_id:crypto.randomUUID(),definition:{goal:'Other work'}},resume:{head,next_steps:steps}});await mismatched;
  assert.match(text(preview),/could not be read/);
  assert.doesNotMatch(text(preview),/Other work|Correct the notice/);
  await toggle(false);
  let completeCreation;
  responses.push(new Promise(resolve=>{completeCreation=resolve;}));
  const creation=element('project-create').onsubmit({preventDefault(){}});
  const priorNavigations=[...locations];
  const olderRead=toggle(true);
  const olderResponse=planReads.at(-1);
  await toggle(false);
  const lost=toggle(true);
  planReads.at(-1).reply({error:'access_denied'},403);await lost;
  assert.match(text(element('project-entry')),/Access unavailable/);
  assert.doesNotMatch(text(element('project-entry')),/Workshop|venue/);
  const entry=element('project-entry');
  assert.equal(focused?.tag,'h1','move focus to the recovery heading');
  assert.equal(focused.isConnected,true);
  const recoveryLink=entry.children.find(child=>child.tag==='a');
  assert.equal(recoveryLink?.href,'/');
  recoveryLink.focus();
  olderResponse.reply({error:'access_denied'},401);
  await olderRead;
  assert.equal(focused,recoveryLink,'a later refusal must not replace the focused recovery action');
  assert.equal(vm.runInContext('pending',context),null);
  completeCreation(200);
  await creation;
  assert.deepEqual(locations,priorNavigations,'a late creation acknowledgement must not navigate out of recovery');
  console.log('project plan previews: explicit scoped reads, exact saved fields and reference, legacy navigation, stale resolution, wrong-work refusal and access loss');

  // Each case starts a fresh project list. Only a marked app 401 can request sign-in.
  for(const [response,destination] of [
    [new Response(null,{status:401,headers:{'X-Web-Planning-Response':'1'}}),'/projects'],
    [new Response(null,{status:401}),'/'],
    [new Response('<p>Upstream sign-in</p>'),'/'],
    [{type:'opaqueredirect',status:0,headers:new Headers()},'/'],
  ]){
    entry.replaceChildren(element('projects'));
    await new vm.Script(source).runInNewContext({
      document:context.document,window:context.window,AbortSignal,fetch:async()=>response,
    });
    assert.equal(focused.tag,'h1');
    assert.equal(focused.isConnected,true);
    assert.equal(entry.children.find(child=>child.tag==='a')?.href,destination);
    assert.doesNotMatch(text(entry),/Workshop|venue|Upstream/);
  }
  console.log('project access recovery: app sign-in, scoped refusal, unverified replies and late creation');

  const draftClient=await readFile(new URL('../apps/web_planning/src/public-news-watch-draft.js.txt',import.meta.url),'utf8');
  const tab=new Map();
  const storage={
    getItem:key=>tab.get(key)??null,
    setItem:(key,value)=>tab.set(key,value),
    removeItem:key=>tab.delete(key),
  };
  function publicLink(sessionStorage) {
    const target=()=>({addEventListener(type,handler){this['on'+type]=handler;},
      removeEventListener(type,handler){if(this['on'+type]===handler)delete this['on'+type];}});
    const link={...target(),target:''}, window=target();
    const fields={disabled:true}, question={value:'',setCustomValidity(){}};
    const slot={dataset:{field:'question'},textContent:'[Question]',classList:{toggle(){}}};
    const form={...target(),dataset:{},querySelector:name=>name==='fieldset'?fields:null,
      elements:{namedItem:name=>name==='question'?question:null}};
    const elements={
      'continue-in-project':link,edition:form,'draft-status':{},'preview-title':{},
      'draft-state':{dataset:{}},'draft-name':{},'draft-capacity':{},'keep-draft':{},'leave-draft':{},
      'draft-leave':{open:false,showModal(){this.open=true;},close(){this.open=false;}},
      'edition-preview':{querySelectorAll:name=>name==='[data-field]'?[slot]:[],get textContent(){return slot.textContent;}},
    };
    new vm.Script(draftClient).runInNewContext({sessionStorage,window,Blob,location:{hash:''},
      document:{getElementById:id=>elements[id]}});
    assert.equal(fields.disabled,false);
    question.value='What changed?';
    form.oninput({target:question});
    assert.equal(slot.textContent,question.value);
    assert.equal(typeof window.onbeforeunload,'function');
    let stopped=false;
    link.onclick({button:0,currentTarget:link,preventDefault(){stopped=true;}});
    assert(stopped && elements['draft-leave'].open);
    elements['keep-draft'].onclick();
    assert(!elements['draft-leave'].open);
    assert.equal(question.value,'What changed?');
    question.value='';
    window.onpageshow();
    assert.equal(slot.textContent,'[Question]','a history restore refreshes the preview without saving a draft');
    assert.equal(window.onbeforeunload,undefined);
    return event=>link.onclick({button:0,currentTarget:link,...event});
  }
  const click=publicLink(storage);
  assert.equal(tab.size,0);
  for(const alternative of [{ctrlKey:true},{altKey:true},{shiftKey:true},{metaKey:true},{button:1},{button:2},
    {defaultPrevented:true},{currentTarget:{target:'_blank'}}])click(alternative);
  assert.equal(tab.size,0,'opening another tab or canceling does not set a choice in this tab');
  const blocked={getItem(){throw Error('disabled');},setItem(){throw Error('disabled');}};
  assert.doesNotThrow(()=>publicLink(blocked)({}));
  const observedMethods=[];
  async function chooser(sessionStorage,status=200) {
    const fresh=vm.createContext({document:context.document,window:context.window,sessionStorage,AbortSignal,
      fetch:async(path,options)=>{
        assert.equal(path,'/api/projects');
        observedMethods.push(options.method);
        return Response.json({projects:listedProjects,next:null,can_create_project:canCreate},
          {status,headers:{'X-Web-Planning-Response':'1'}});
      },
    });
    await new vm.Script(source).runInContext(fresh);
    return fresh;
  }
  const draftLinks=()=>links(element('projects')).filter(a=>a.href.endsWith('#template=news-watch'));
  listedProjects=[first,earlier];beta=true;canCreate=false;
  click({});
  assert.deepEqual([...tab.values()],['news-watch'],'the completed Markdown and project remain unselected');
  await chooser(storage,503);
  assert.deepEqual([...tab.values()],['news-watch'],'an unavailable list leaves the choice for an authorized read');
  const firstChoice=await chooser(storage);
  assert.equal(tab.size,0,'only a successful project list consumes the tab choice');
  assert.deepEqual(draftLinks().map(a=>[a.href,a.textContent]),listedProjects.map(project=>[
    '/?project='+project.project_id+'#template=news-watch','Use draft in '+project.name,
  ]));
  assert(links(element('projects')).some(a=>a.href==='/?project='+first.project_id+'#work='+first.continuation_work_id));
  await vm.runInContext('projects()',firstChoice);
  assert.equal(draftLinks().length,2,'a list refresh keeps the current view');
  await chooser(storage);
  assert.equal(draftLinks().length,0,'a later visit has the ordinary project list');
  await chooser(blocked);
  assert.equal(draftLinks().length,0);
  listedProjects=[];canCreate=false;element('project-template').value='';
  click({});await chooser(storage);
  assert.equal(element('project-creation').hidden,true);
  assert.equal(element('project-template').value,'');
  canCreate=true;
  click({});await chooser(storage);
  assert.equal(element('project-creation').hidden,false);
  assert.equal(element('project-template').value,'news-watch');
  assert.equal(element('project-template-preview').hidden,false);
  assert(observedMethods.every(method=>method==='GET'),'choosing a destination and previewing the starting plan are reads');
  console.log('News Watch continuation: explicit same-tab choice, owner project links, one-shot consumption and reviewed new project');
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)await checkProjectEntryClient();
