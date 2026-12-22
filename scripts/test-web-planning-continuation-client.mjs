// Deterministic response-loss/privacy regression, not a real-browser observation.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const descendants=node=>node.children.flatMap(child=>[child,...descendants(child)]);

export async function checkContinuationClient(){
  const scripts=['../apps/web_planning/src/beta-usage.js.txt','../apps/web_planning/src/continuation-client.js.txt',
    '../apps/web_planning/src/chronicle-declarations.cjs','../apps/web_planning/src/record-workspace.js.txt','../apps/augnes_apps/scripts/exchange-image.cjs',
    '../apps/web_planning/src/original-image.js.txt'];
  const source=(await Promise.all(scripts.map(file=>readFile(new URL(file,import.meta.url),'utf8')))).join('\n');
  const head={revision:1,fingerprint:'sha256:'+'a'.repeat(64),definition:{goal:'Retain the venue conditions',success_criteria:['Confirm arrival']},sources:[],files:[]};
  async function client(manage,storage=new Map(),options={}){
    const elements=new Map(),posts=[],reads=[],responses=[],events=new Map();let denied=false,reloads=0,readValue=options.initial,readFailure;
    const element=id=>{
      if(!elements.has(id))elements.set(id,{
        value:'',disabled:false,hidden:false,textContent:'',children:[],attributes:new Map(),
        get selectedOptions(){return this.children.filter(child=>child.value===this.value);},
        setAttribute(name,value){this.attributes.set(name,value);},
        getAttribute(name){return this.attributes.get(name);},
        focus(){this.focused=true;},
        querySelector(selector){return descendants(this).find(child=>selector.startsWith('.')?child.className===selector.slice(1):selector.split(', ').includes(child.tag));},
        replaceChildren(...items){this.textContent='';this.children=[];this.append(...items);},
        replaceWith(item){const siblings=this.parentElement.children;siblings[siblings.indexOf(this)]=item;item.parentElement=this.parentElement;},
        append(...items){for(const item of items){item.parentElement=this;this.children.push(item);}},
        prepend(...items){for(const item of items)item.parentElement=this;this.children.unshift(...items);},
      });
      return elements.get(id);
    };
    element('grant-form').reset=()=>{
      for(const id of ['recipient','obligation','expires'])element(id).value='';
      element('grant-permission').value='continue';element('max-updates').value='3';
      element('disclosure').checked=false;
    };
    const meta={workspace:'workspace',project:'project','continuation-id':'work-or-grant','continuation-mode':options.mode??(manage?'manage':'continue'),'csrf-token':'csrf'};
    const location={hash:options.hash??'',reload(){reloads++;}};
    const context=vm.createContext({console,crypto,AbortSignal,Error,JSON,
      window:{addEventListener:(event,fn)=>events.set(event,fn)},location,
      sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
      document:{querySelector:q=>({content:meta[q.match(/name="([^"]+)"/)[1]]}),getElementById:element,createElement:tag=>Object.assign(element(crypto.randomUUID()),{tag}),querySelectorAll:()=>[...elements.values()]},
      fetch:async(path,options)=>{
        if(options.method==='GET')reads.push(path);
        if(denied)return new Response('{"error":"access_denied"}',{status:403,headers:{'X-Web-Planning-Response':'1'}});
        let status=200,value;
        if(options.method==='POST'){posts.push({path,body:JSON.parse(options.body)});({status=200,value}=responses.shift()??{});}
        else value=manage?(path.endsWith('/history')?{revisions:[head],...readValue}:{grants:[],next:null}):{saved:head,history:[head],remaining_updates:1,max_updates:2,expires:Date.now()+3600000,obligation:'Keep the unknown noise condition',...readValue};
        if(options.method==='GET'&&readFailure){status=readFailure;readFailure=null;value={error:'storage_unavailable'};}
        return new Response(JSON.stringify(value??{error:'storage_unavailable'}),{status,headers:{'X-Web-Planning-Response':'1'}});
      },
    });
    new vm.Script(source).runInContext(context);
    const settled=async()=>{for(let i=0;i<100&&vm.runInContext('busy',context);i++)await new Promise(setImmediate);assert.equal(vm.runInContext('busy',context),false);};
    await settled();
    return {element,posts,reads,responses,events,storage,settled,read(value){readValue=value;},failRead(status){readFailure=status;},deny(){denied=true;},reloads:()=>reloads,
      visit(hash){location.hash=hash;events.get('hashchange')();}};
  }
  function fillGrant(c){
    for(const [id,value] of Object.entries({recipient:'private@example.test',obligation:'Private unfinished obligation',
      expires:new Date(Date.now()+86400000).toISOString(),'max-updates':'2'}))c.element(id).value=value;
    c.element('disclosure').checked=true;
  }
  const owner=await client(true);fillGrant(owner);
  owner.responses.push({status:503});owner.element('grant-form').onsubmit({preventDefault(){}});await owner.settled();
  assert.equal(owner.element('grant-fields').disabled,true);
  const key=owner.posts[0].body.grant_id;
  assert.deepEqual([...owner.storage.values()].map(JSON.parse),[{grant_id:key}]);
  const reopened=await client(true,owner.storage);assert.equal(reopened.element('grant-fields').disabled,true);
  reopened.responses.push({value:{outcome:'unknown',grant:null}});await reopened.element('grant-reconcile').onclick();
  assert.equal(reopened.posts[0].path.endsWith('/resolve'),true);assert.equal(reopened.element('grant-fields').disabled,false,reopened.element('status').textContent);
  assert.equal(reopened.posts.some(p=>p.path.endsWith('/create')),false,'checking cannot create a delegation');
  fillGrant(reopened);reopened.element('obligation').value='Corrected obligation';
  reopened.responses.push({value:{id:key}});reopened.element('grant-form').onsubmit({preventDefault(){}});await reopened.settled();
  assert.equal(reopened.posts.at(-1).body.grant_id,key,'re-preparing cannot allocate a second grant operation');assert.equal(owner.storage.size,0);

  const c=await client(true),field=c.element;
  const submitGrant=async()=>{field('grant-form').onsubmit({preventDefault(){}});await c.settled();};
  fillGrant(c);field('question-text').value='Keep my question';
  field('grant-permission').value='read-only';field('grant-permission').onchange();
  c.failRead(503);c.responses.push({value:{id:'created'}});await submitGrant();
  assert.match(field('status').textContent,/created.*Read current work/i);
  assert.equal(field('disclosure').checked,false);
  assert.equal(field('recipient').value,'');assert.equal(field('obligation').value,'');
  assert.equal(field('question-text').value,'Keep my question');
  assert.equal(field('update-allowance').hidden,false);assert.equal(field('max-updates').disabled,false);
  assert.equal(c.storage.size,0);assert.equal(field('grant-submit').disabled,true);
  assert.equal(field('refresh').disabled,false);assert.equal(field('status').focused,true);
  await submitGrant();assert.equal(c.posts.length,1);
  c.failRead(503);await field('refresh').onclick();
  assert.match(field('status').textContent,/created.*Read current work/i);
  await field('refresh').onclick();assert.equal(field('grant-submit').disabled,false);
  assert.equal(c.posts.length,1,'refreshing a confirmed share only reads');
  fillGrant(c);field('expires').value=new Date(Date.now()+100*86400000).toISOString();
  await submitGrant();assert.equal(c.posts.length,1);assert.match(field('status').textContent,/90 days/);
  fillGrant(c);c.responses.push({status:422,value:{error:'invalid_continuation_expiry'}});await submitGrant();
  assert.equal(c.storage.size,0);assert.equal(field('grant-fields').disabled,false);
  assert.match(field('status').textContent,/90 days/);
  assert.equal(field('recipient').value,'private@example.test');
  c.responses.push({status:503});await submitGrant();
  assert.notEqual(c.posts[2].body.grant_id,c.posts[0].body.grant_id,'a deliberate new share is independent');
  c.responses.push({value:{outcome:'created'}});c.failRead(503);await field('grant-reconcile').onclick();
  assert.equal(c.storage.size,0);assert.equal(field('disclosure').checked,false);
  assert.equal(field('grant-submit').disabled,true);assert.match(field('status').textContent,/created.*Read current work/i);
  await field('refresh').onclick();assert.equal(field('grant-submit').disabled,false);
  assert.deepEqual(c.posts.map(p=>p.path.split('/').at(-1)),['create','create','create','resolve']);
  fillGrant(c);c.responses.push({status:503});await submitGrant();
  const original=c.posts.at(-1).body;
  c.responses.push({value:{outcome:'unknown'}});await field('grant-reconcile').onclick();
  field('recipient').value='changed@example.test';field('obligation').value='New draft';
  c.responses.push({value:{outcome:'created',grant:original}});await field('grant-reconcile').onclick();
  assert.equal(field('recipient').value,'changed@example.test');assert.equal(field('obligation').value,'New draft');
  assert.match(field('status').textContent,/unsent/);assert.equal(field('disclosure').checked,false);
  await submitGrant();assert.equal(c.posts.at(-1).path.endsWith('/resolve'),true);
  fillGrant(c);c.responses.push({value:{id:'created'}});c.failRead(403);await submitGrant();
  assert.match(field('status').textContent,/Access ended.*confirmed/);
  assert.equal(field('work-context').children.length,0);assert.equal(field('grants').children.length,0);
  assert.equal(c.storage.size,0);assert.equal(field('grant-submit').disabled,true);

  const successor=await client(false);successor.element('report').value='Private report';successor.element('next-action').value='Private next action';
  successor.responses.push({status:503});successor.element('update-form').onsubmit({preventDefault(){}});await successor.settled();
  assert.equal(successor.element('update-submit').disabled,true);
  assert.deepEqual([...successor.storage.values()].map(JSON.parse),[{request_key:successor.posts[0].body.request_key}]);
  const fresh=await client(false,successor.storage);assert.equal(fresh.element('update-submit').disabled,true);
  fresh.responses.push({value:{outcome:'saved',saved:head}});await fresh.element('resolve').onclick();
  assert.equal(fresh.posts.length,1);assert(fresh.posts[0].path.endsWith('/resolve'));assert.equal(fresh.element('update-submit').disabled,false);assert.equal(fresh.storage.size,0);
  fresh.element('report').value='Private draft';fresh.deny();await fresh.element('refresh').onclick();
  assert.equal(fresh.element('work-context').children.length,0);assert.equal(fresh.element('report').value,'');assert.equal(fresh.element('update-submit').disabled,true);
  fresh.events.get('pageshow')({persisted:true});assert.equal(fresh.reloads(),1,'back/forward restoration must reauthorize');
  const regressions=await Promise.allSettled([
    (async()=>{
      const archived=await client(true,new Map(),{initial:{project_archived:true}});
      assert.equal(archived.element('sharing-options').hidden,true);
      assert.equal(archived.element('grant-fields').disabled,true);
      assert.equal(archived.element('question-fields').disabled,true);
      archived.element('grant-form').onsubmit({preventDefault(){}});await archived.settled();
      archived.element('question-form').onsubmit({preventDefault(){}});await archived.settled();
      assert.equal(archived.posts.length,0,'the archived project still allows reading, with no grant or question writes');
      assert(archived.element('work-context').children.length>0);
      const late=await client(true);fillGrant(late);
      late.element('recipient').value='reader@example.test';
      late.element('obligation').value='Check the dates.';
      late.responses.push({status:409,value:{error:'beta_work_archived'}});
      late.element('grant-form').onsubmit({preventDefault(){}});await late.settled();
      assert.equal(late.element('sharing-options').hidden,false);
      assert.equal(late.element('grant-fields').disabled,true);
      assert.equal(late.element('grant-submit').hidden,true);
      assert.equal(late.storage.size,0);
      assert(!late.element('status').textContent.includes('beta_'));
      late.read({archived:false});await late.element('refresh').onclick();
      assert.equal(late.element('grant-fields').disabled,false);
      assert.equal(late.element('obligation').value,'Check the dates.');
      late.element('question-text').value='Which date was confirmed?';
      late.responses.push({status:409,value:{error:'beta_storage_limit'}});
      late.element('question-form').onsubmit({preventDefault(){}});await late.settled();
      assert.equal(late.storage.size,0);
      assert.equal(late.element('question-text').value,'Which date was confirmed?');
      assert.equal(late.element('question-fields').disabled,false);
      assert(late.element('status').focused);
    })(),
    (async()=>{
      const reader=await client(false);
      reader.element('report').value='Still awaiting confirmation.';
      reader.element('next-action').value='Call tomorrow.';
      const submit=async(status,error)=>{
        reader.responses.push({status,value:{error}});
        reader.element('update-form').onsubmit({preventDefault(){}});await reader.settled();
      };
      await submit(409,'beta_storage_limit');
      assert.equal(reader.storage.size,0);
      assert.equal(reader.element('update-submit').disabled,false);
      assert(!reader.element('status').textContent.includes('beta_'));
      assert.equal(reader.element('report').value,'Still awaiting confirmation.');
      await submit(503,'storage_unavailable');
      const prior=reader.posts.at(-1).body.request_key;
      reader.responses.push({value:{outcome:'unknown'}});await reader.element('resolve').onclick();
      await submit(409,'beta_work_archived');
      assert.deepEqual([...reader.storage.values()].map(JSON.parse),[{request_key:prior}]);
      assert.equal(reader.element('resolve').hidden,false);
      assert.equal(reader.element('update-submit').disabled,true);
      assert.equal(reader.element('next-action').value,'Call tomorrow.');
      assert(!reader.element('status').textContent.includes('beta_'));
      const manager=await client(true);fillGrant(manager);
      manager.responses.push({status:503});manager.element('grant-form').onsubmit({preventDefault(){}});await manager.settled();
      const reopened=await client(true,manager.storage,{initial:{archived:true}});
      assert.equal(reopened.element('grant-reconcile').hidden,false);
      reopened.responses.push({value:{outcome:'created'}});
      await reopened.element('grant-reconcile').onclick();
      assert.equal(reopened.storage.size,0);
      assert.equal(reopened.element('grant-fields').disabled,true);
      assert.equal(reopened.posts.length,1);assert(reopened.posts[0].path.endsWith('/resolve'));
    })(),
    (async()=>{
      const digest=ch=>'sha256:'+ch.repeat(64),work='802de492-a6d3-4713-8c3e-33d44378281f';
      const rate={source_ref:digest('1'),why_included:'New candidate',bounded_summary:'1.3643 CAD/USD',compatibility_source_ref:{external_id:'Bank of Canada Valet'}};
      const source={...head,work_id:work,fingerprint:digest('a'),sources:[rate]},saved={...source,revision:2,fingerprint:digest('b')};
      const ref=r=>({work_id:work,revision:r.revision,fingerprint:r.fingerprint});
      const q={question:'What is the reverse for that same day?',basis:ref(source),source_ref:rate.source_ref,
        ref:{...ref(saved),source_ref:digest('2')},source:{attribution:'Bank of Canada Valet',excerpt:rate.bounded_summary},
        conditions:{as_of:'2025-06-30',unit:'CAD/USD',correction:null},previous:null};
      const initial={revisions:[source,saved],follow_up_questions:[q]};
      const author=await client(true,new Map(),{initial});
      const selector=author.element('question-previous'),choice=selector.children.find(option=>option.textContent===q.question);
      selector.value=choice.value;selector.onchange();
      assert.equal(author.element('question-revision').value,source.fingerprint);
      assert.equal(author.element('question-source').value,rate.source_ref);
      assert.equal(author.element('question-correction').value,'Unknown');
      author.element('question-region').value='Canada';
      // A second tab replaces the selected version. Refresh must not turn the
      // first tab's unsaved correction into a separate, newly created question.
      const newer={...saved,revision:3,fingerprint:digest('c')};
      const replacement={...q,ref:{...ref(newer),source_ref:digest('3')},previous:q.ref};
      author.read({revisions:[source,saved,newer],follow_up_questions:[replacement]});
      await author.element('refresh').onclick();
      assert.equal(author.element('question-save').disabled,true);
      assert.equal(author.element('question-region').value,'Canada');
      author.element('question-form').onsubmit({preventDefault(){}});await author.settled();
      assert.equal(author.posts.length,0);
      selector.value=selector.children.find(option=>option.textContent===replacement.question).value;selector.onchange();
      author.element('question-region').value='Canada';
      author.responses.push({status:503});
      author.element('question-form').onsubmit({preventDefault(){}});await author.settled();
      const first=author.posts[0];
      assert(first.path.endsWith('/continuation/question'));
      assert.deepEqual(first.body.follow_up,{question:q.question,basis:q.basis,source_ref:q.source_ref,
        conditions:{...q.conditions,region:'Canada'},previous:replacement.ref});
      assert.deepEqual([...author.storage.values()].map(JSON.parse),[{question_key:first.body.request_key}]);
      assert.equal(author.element('grant-submit').disabled,true);
      const freshOwner=await client(true,author.storage,{initial:{revisions:[source,{...newer,request_key:first.body.request_key}],follow_up_questions:[replacement]}});
      await freshOwner.element('grant-reconcile').onclick();
      assert.equal(freshOwner.posts.length,0,'checking the saved question cannot create a grant');
      assert.equal(freshOwner.storage.size,0);

      const archived={...saved,sources:[{source_ref:q.ref.source_ref,why_included:'Open question',trust_class:'user_declaration',
        compatibility_source_ref:{external_id:'augnes.follow-up-question.v1'},bounded_summary:JSON.stringify({
          question:q.question,basis:q.basis,source_ref:q.source_ref,previous:null,conditions:q.conditions})}]};
      const oldCard=await client(false,new Map(),{mode:'read-only',hash:choice.value,initial:{saved:newer,history:[source,archived,newer],
        follow_up_questions:[replacement],recipient:'reader@example.test',role:'read-work-v1',remaining_updates:0,max_updates:0}});
      const citedCard=descendants(oldCard.element('work-context')).find(e=>e.className==='record-workspace').children[0];
      assert(descendants(citedCard).some(e=>e.textContent==='Cited follow-up question'));
      assert(descendants(citedCard).some(e=>e.textContent==='2025-06-30'));
      assert(descendants(citedCard).some(e=>e.href?.includes('revision=1')&&e.href.endsWith(rate.source_ref)));

      const observer=await client(false,new Map(),{mode:'read-only',initial:{history:[source,saved],saved,follow_up_questions:[q],
        recipient:'reader@example.test',role:'read-work-v1',remaining_updates:0,max_updates:0}});
      const presentation=descendants(observer.element('work-context'));
      assert(presentation.some(e=>e.textContent===q.question));
      assert(presentation.some(e=>e.textContent==='2025-06-30'));
      assert(presentation.some(e=>e.textContent==='Unknown'));
      assert(presentation.some(e=>e.href?.includes('revision=1') && e.href.endsWith(rate.source_ref)));
      assert(presentation.some(e=>e.textContent==='Signed in as reader@example.test · Read only'));
      const exhausted=await client(false,new Map(),{initial:{saved,history:[source,saved],recipient:'writer@example.test',role:'continue-work-v1',remaining_updates:0}});
      assert(descendants(exhausted.element('work-context')).some(e=>e.textContent==='Signed in as writer@example.test · Read only · update allowance used'));
      assert.equal(exhausted.element('update-submit').disabled,true);
    })(),

    (async()=>{
      const digest=char=>'sha256:'+char.repeat(64);
      const work='802de492-a6d3-4713-8c3e-33d44378281f',other='51465e9f-60f8-4c2c-978a-ad109b3122ce';
      const note=(char,summary,by,label)=>({source_ref:digest(char),why_included:label,bounded_summary:summary,trust_class:'user_provided',
        compatibility_source_ref:{external_id:by},currentness:{status:'unknown'},external_ref:{observed_at:'2026-01-01T10:00:00.000Z'}});
      const scope={workspace_id:'workspace',project_id:'project',author_ref:'owner'};
      const credit=note('1','Credit the translator.','Translation desk','Unclassified / needs review');
      const clause=note('2','Ask about print permission.','Reading agreement','Next check');
      const revised=note('3','Only the reading has been confirmed.','Witness report','New candidate');
      const first={...head,...scope,work_id:work,fingerprint:digest('a'),sources:[credit,clause],relations:{materials:[
        {source_ref:credit.source_ref,kind:'authored',dependencies:[],from:null},
        {source_ref:clause.source_ref,kind:'authored',dependencies:[credit.source_ref],from:null},
      ]}};
      const ref=(revision,source)=>({work_id:revision.work_id,revision:revision.revision,fingerprint:revision.fingerprint,source_ref:source.source_ref});
      const hash=r=>'#work='+r.work_id+'&revision='+r.revision+'&fingerprint='+r.fingerprint+'&note='+r.source_ref;
      const outside={work_id:other,revision:1,fingerprint:digest('c')};
      const next={...first,revision:2,fingerprint:digest('b'),predecessor:first.fingerprint,sources:[credit,revised],relations:{
        materials:[{source_ref:credit.source_ref,from:ref(first,credit),kind:'inherited',dependencies:[]},
          {source_ref:revised.source_ref,from:{...outside,source_ref:revised.source_ref},kind:'incorporated',dependencies:[credit.source_ref]}],
        review:{source:outside,target:{work_id:work,revision:1,fingerprint:first.fingerprint},next_question:'Check print permission.',
          dispositions:[{source_ref:revised.source_ref,disposition:'incorporated',rationale:'Keep the stated limit.'}]},
      }};
      const misplaced={...first,project_id:'another-project',work_id:other,fingerprint:outside.fingerprint,sources:[revised]};
      const history=[first,next,misplaced];
      const c=await client(false,new Map(),{mode:'read-only',hash:hash(ref(first,clause)),initial:{saved:next,history}});
      const box=()=>c.element('work-context').querySelector('.record-workspace');
      const nodes=()=>descendants(box());
      const button=prefix=>nodes().find(e=>e.tag==='button' && e.textContent.startsWith(prefix));
      const link=prefix=>nodes().find(e=>e.tag==='a' && e.textContent.startsWith(prefix));
      const has=text=>nodes().some(e=>e.textContent===text);
      const selected=()=>nodes().find(e=>e.className==='record-pick' && e.getAttribute('aria-pressed')==='true');
      const entry=()=>JSON.parse(nodes().find(e=>e.tag==='pre').textContent);
      assert(has('Cited revision 1 · Current work is revision 2.'));
      assert.equal(selected().children[1].textContent,clause.bounded_summary);
      assert.deepEqual(entry(),{...scope,...ref(first,clause),source:clause,material:first.relations.materials[1],required_by:[],comparison:null});
      assert.equal(link('Reopen this exact note').href,hash(ref(first,clause)));
      assert.equal(link('Reopen this exact note').target,'_blank');
      assert(has('Reading agreement') && has('Next check'));
      const observed=nodes().find(e=>e.tag==='time');
      assert.equal(observed.dateTime,clause.external_ref.observed_at);
      assert.match(observed.textContent,/1 Jan 2026, 10:00 UTC/);
      button('Inspect required note').onclick();
      assert.equal(entry().source.source_ref,credit.source_ref);
      assert.deepEqual(entry().required_by,[clause.source_ref]);
      assert(selected().focused && button('Required by note'));
      button('Return to cited note').onclick();
      assert.equal(entry().source.source_ref,clause.source_ref);
      c.visit(hash(ref(next,credit)));
      assert.equal(link('Inspect cited origin').href,hash(ref(first,credit)));
      c.visit(hash(ref(next,revised)));
      assert(has('The cited origin at revision 1 is outside this shared history.'));
      assert.equal(link('Inspect cited origin'),undefined);
      assert.equal(entry().comparison.disposition.rationale,'Keep the stated limit.');
      const changedReview={...next,relations:{...next.relations,review:{...next.relations.review,source:{...outside,fingerprint:digest('f')}}}};
      c.read({saved:changedReview,history:[first,changedReview,misplaced]});await c.element('refresh').onclick();
      assert.equal(entry().comparison,null,'a matching source_ref in a different reviewed occurrence cannot supply a judgment');
      for(const invalid of [hash(ref(misplaced,revised)),hash({...ref(first,clause),fingerprint:next.fingerprint}),
        hash({...ref(first,clause),source_ref:revised.source_ref}),'#work='+work+'&revision=1']){
        c.visit(invalid);
        assert(button('Read current revision 2') && !nodes().some(e=>e.tag==='pre'),'an unverified pin requires an explicit fallback');
      }
      button('Read current revision').onclick();assert.equal(entry().revision,2);
      assert.deepEqual(c.reads,['/api/continuation/work-or-grant','/api/continuation/work-or-grant'],'selection uses only the granted history');
      assert.equal(c.posts.length,0);
      c.deny();await c.element('refresh').onclick();
      assert.equal(c.element('work-context').children.length,0);
      c.visit(hash(ref(first,clause)));assert.equal(c.element('work-context').children.length,0,'a URL change cannot revive revoked content');
      const erased=await client(false,new Map(),{mode:'read-only',initial:{saved:next,history}});
      erased.failRead(410);await erased.element('refresh').onclick();
      assert.equal(erased.element('work-context').children.length,0,'an erased work cannot retain a cached shared record');
    })(),
    (async()=>{
      const c=await client(false);c.element('report').value='Confirmed report';c.element('next-action').value='Confirmed next step';
      c.responses.push({value:{outcome:'saved',saved:{...head,revision:2}}});c.failRead(503);
      c.element('update-form').onsubmit({preventDefault(){}});await c.settled();
      assert.equal(c.storage.size,0);assert.equal(c.element('report').value,'','a confirmed acknowledgement clears the submitted report before refreshing');
      assert.equal(c.element('next-action').value,'');assert.match(c.element('status').textContent,/update is saved/);
      assert.equal(c.element('update-submit').disabled,true,'a failed post-save refresh cannot prepare a replacement against the old head');
      c.read({saved:{...head,revision:2}});await c.element('refresh').onclick();assert.equal(c.element('update-submit').disabled,false);
      assert.equal(c.posts.length,1,'refresh after acknowledgement does not resubmit');
    })(),
    (async()=>{
      const c=await client(false);c.element('report').value='Original report';c.element('next-action').value='Original next step';
      c.responses.push({status:503});c.element('update-form').onsubmit({preventDefault(){}});await c.settled();
      const original=c.posts[0].body;
      c.responses.push({value:{outcome:'unknown',saved:null}});await c.element('resolve').onclick();
      assert.deepEqual([...c.storage.values()].map(JSON.parse),[{request_key:original.request_key}],'an absent snapshot must retain the original operation key');
      assert.equal(c.posts.length,2,'reconciliation only reads');
      assert.equal(c.element('update-submit').disabled,false,'an explicit preparation remains possible with the same key');
      c.responses.push({status:409,value:{error:'altered_replay'}});c.element('update-form').onsubmit({preventDefault(){}});await c.settled();
      assert.equal(c.posts.at(-1).body.request_key,original.request_key,'a late original commit cannot be duplicated under a new key');
      assert.equal(c.element('update-submit').disabled,true,'a refused replay still needs reconciliation');
    })(),
    (async()=>{
      const c=await client(false);c.element('report').value='Original report';c.element('next-action').value='Original next step';
      c.responses.push({status:503});c.element('update-form').onsubmit({preventDefault(){}});await c.settled();
      const committed={...head,revision:2,request_key:c.posts[0].body.request_key,continuation:{grant_id:'work-or-grant'}};
      c.read({saved:committed,history:[head,committed]});
      c.responses.push({value:{outcome:'unknown',saved:null}});await c.element('resolve').onclick();
      assert.equal(c.storage.size,0);assert.equal(c.posts.length,2);
      assert.match(c.element('status').textContent,/earlier update is saved/,'a commit between resolve and fresh read is recognized');
      assert.equal(c.element('report').value,'');assert.equal(c.element('next-action').value,'','saved text must not remain prepared for duplicate submission');
    })(),
    (async()=>{
      const c=await client(false),historical={...head,definition:{...head.definition,non_goals:['Do not send the notice yet']},
        sources:[{why_included:'Venue limit',bounded_summary:'Unconfirmed limit',compatibility_source_ref:{external_id:'venue-email'},trust:{status:'unverified'},currentness:{status:'unknown'}}],
        relations:{dependencies:[{meaning:'Wait for the venue confirmation'}]},return_use:{judgment:'Do not use the previous draft'},return_reassessment:{decision:'End this method',next_action:'Measure before choosing'}};
      c.read({saved:head,history:[historical,head]});await c.element('refresh').onclick();
      const text=e=>[e.textContent,...e.children.map(text)].join('\n'),shown=text(c.element('work-context'));
      for(const phrase of ['Do not send the notice yet','unverified','unknown','Wait for the venue confirmation','Do not use the previous draft','End this method','Measure before choosing'])assert(shown.includes(phrase),'complete history must disclose '+phrase);
      c.deny();await c.element('refresh').onclick();assert.equal(c.element('work-context').children.length,0,'access loss clears the complete history too');
    })(),
    (async()=>{
      const c=await client(false),work='shared-work';
      const revision=(n,fields)=>({...head,work_id:work,revision:n,fingerprint:'sha256:'+String(n).repeat(64),...fields});
      const ref=r=>({work_id:r.work_id,revision:r.revision,fingerprint:r.fingerprint});
      const note={name:'venue.txt',role:'source',bytes:5,digest:'sha256:'+'e'.repeat(64)};
      const source=revision(1,{files:[note]});
      const use=(decision,name)=>({decision,returned:{...ref(source),work_id:'other-work'},index:0,original:{file:{...note,name}},output:note,
        rationale:'Initial selection',next_action:'Read the venue note.'});
      const first=revision(2,{return_use:use('adapted','schedule.txt')});
      const other=revision(3,{return_use:use('unchanged','budget.txt')});
      const request=revision(4,{exchange:{kind:'request',message:'Please check the east ramp.',next_action:'Ask the venue.',artifacts:[]}});
      const review=revision(5,{return_reassessment:{use:ref(first),decision:'updated',context:'The room changed.',rationale:'The old room closed.',
        next_action:'Verify the new room.',output:null,evidence:{ref:ref(source),kind:'file',index:0,file:note}}});
      const recipient=revision(6,{continuation:{grant_id:'work-or-grant',principal_ref:'recorded-principal',report:'Our copy still uses the old room.',next_action:'Use old room.'}});
      const history=[source,first,other,request,review,recipient];
      const render=async()=>{
        c.read({saved:recipient,history});await c.element('refresh').onclick();
        return c.element('work-context').children.filter(e=>e.tag!=='details');
      };
      let brief=await render();
      const rows=brief.map(e=>e.textContent);
      assert(rows.includes('schedule.txt · updated') && !rows.includes('schedule.txt · adapted'));
      assert(rows.includes('This use has no output selected in the current work.'));
      assert(rows.includes('Reason: The old room closed.'));
      assert(rows.includes('Revision 6 · recorded-principal') && rows.includes('Proposed next step: Use old room.'));
      assert(rows.includes('Please check the east ramp.'),'another file decision cannot hide a separate request');
      assert(brief.some(e=>e.href==='/api/continuation/work-or-grant/files/1/'+source.fingerprint.slice(7)+'/0'));
      const others=c.element('work-context').children.find(e=>e.tag==='details' && e.id!=='saved-history');
      assert(others.children.some(e=>e.textContent==='budget.txt · unchanged'));
      // The first return and a later adoption have identical manifests.
      // The shared brief must follow the owner of the current selection.
      const choice=revision(4,{files:[note],return_use:other.return_use});
      const current={head:ref(choice),decision:{basis:ref(choice),outcome:'unchanged'},adoption:{status:'selected',file:{...note,ref:ref(choice)}},
        originals:{files:[],status:'unavailable'},next_steps:[],permission:{role:'read-work-v1'},other_adoptions:[]};
      c.read({saved:choice,history:[source,{...first,files:[note]},revision(3,{files:[]}),choice],resume:current});
      await c.element('refresh').onclick();
      const rendered=c.element('work-context').children;
      const missing='This use has no output selected in the current work.';
      assert(!rendered.some(e=>e.textContent===missing));
      assert(rendered.find(e=>e.tag==='details'&&e.id!=='saved-history').children.some(e=>e.textContent===missing));
      // Same filename, manifest and revision number in a different work are not
      // the cited occurrence. The local decision record stays available.
      review.return_reassessment.evidence.ref={...ref(source),work_id:'other-work'};
      brief=await render();
      assert(!brief.some(e=>e.href?.includes('/files/')));
      assert(brief.some(e=>e.textContent.includes('outside this shared history')) && brief.some(e=>e.href==='#revision-5'));

      const later=revision(7,{continuation:{...recipient.continuation,next_action:'Ask about the new room.'}});
      c.read({saved:later,history:[...history,later]});await c.element('refresh').onclick();
      const proposal=c.element('cite-proposal'),decision=c.element('cite-decision'),insert=c.element('insert-citation');
      assert.equal(c.element('review-citation').hidden,false);
      assert.deepEqual(proposal.children.map(o=>o.value),['','7','6']);
      assert.deepEqual(decision.children.map(o=>o.textContent),[
        'Choose a decision','r5 (schedule.txt · updated)','r3 (budget.txt · unchanged)','r2 (schedule.txt · adapted)',
      ]);
      assert.equal(insert.disabled,true);
      proposal.value='6';proposal.onchange();
      assert.equal(insert.disabled,true,'both revisions must be chosen explicitly');
      decision.value='3';decision.onchange();
      assert.equal(insert.disabled,false);
      const report=c.element('report'),next=c.element('next-action');
      report.maxLength=500;report.value='Already checked the dates.\n';next.value='Ask the venue.';
      insert.onclick();
      const cited='Already checked the dates.\nRecipient proposal r6 ↔ Owner decision r3 (budget.txt · unchanged)';
      assert.equal(report.value,cited,'use the chosen earlier proposal and separate file decision');
      insert.onclick();
      assert.equal(report.value,cited,'repeating insertion keeps one copy');
      decision.value='2';decision.onchange();insert.onclick();
      assert(report.value.endsWith('\nRecipient proposal r6 ↔ Owner decision r2 (schedule.txt · adapted)'));
      report.value='x'.repeat(499);insert.onclick();
      assert.equal(report.value,'x'.repeat(499));assert.match(c.element('citation-status').textContent,/does not fit/);
      assert.equal(next.value,'Ask the venue.');assert.equal(c.posts.length,0);
      c.deny();await c.element('refresh').onclick();
      assert.equal(c.element('review-citation').hidden,true);
      assert.deepEqual(proposal.children.map(o=>o.value),['']);assert.deepEqual(decision.children.map(o=>o.value),['']);
    })(),
  ]);
  const failures=regressions.filter(r=>r.status==='rejected');if(failures.length)throw new AggregateError(failures.map(r=>r.reason),'continuation recovery/history regressions');
  console.log('continuation UI state: locator-only reload recovery, read-only reconciliation, same grant key after unknown outcome, access-loss clearing and back/forward reauthorization');
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)await checkContinuationClient();
