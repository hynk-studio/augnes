import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { prepareReturnDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';

async function recordVenueDecision(owner,work){
  const api=(path,body)=>owner.eval(`api(${JSON.stringify(path)},${JSON.stringify(body)})`);
  const route='/api/work/'+work.work_id;
  function exchange(kind,expected,basis,name,message){
    const bytes=Buffer.from(message);
    const file={name,media_type:'text/plain',bytes:bytes.length,data:bytes.toString('base64'),digest:'sha256:'+createHash('sha256').update(bytes).digest('hex')};
    return api(route+'/exchanges/save',{kind,expected,basis,request_key:randomUUID(),message,next_action:'Check the venue reply.',files:[file]});
  }
  const request=await exchange('request',{revision:work.revision,fingerprint:work.fingerprint},null,'dates.txt','Can we use Tuesday?');
  const returned=await exchange('return',request.head,request.item.ref,'reply.txt','Tuesday is unavailable.');
  const inspected=await api(route+'/inspect-return',{returned:returned.item.ref,index:0,after:null});
  const chain=(await api(route+'/history')).revisions;
  const draft=await prepareReturnDraft(api,inspected.selection,{
    decision:'deferred',rationale:'The venue declined Tuesday.',next_action:'Check Thursday availability.'
  },{saved:chain.at(-1)});
  const decision=(await api(route+'/save',draft.body)).saved;
  return {history:[...chain,decision],decision,source:returned.item.ref};
}

// Ordinary forms in separately authenticated browser contexts. Response loss
// follows an actual committed write; neither success nor history is fabricated.
export async function browserWorkSuccession({owner,successor,local,click,set,settled,wait,navigate,barrier,checks}){
  const origin=local.origin;
  async function signIn(c,value){await c.send('Network.setCookie',{name:'web_planning_local',value,url:origin,httpOnly:true,sameSite:'Strict'});}
  async function continuation(c,url){await navigate(c,url);await wait(()=>c.eval("!!document.getElementById('work-context')&&typeof current!=='undefined'&&!!current&&!busy"),'successor work read');}
  async function openFromHome(c) {
    await navigate(c,origin+'/');
    assert.equal(await c.eval("document.querySelectorAll('#shared-work li a').length"),1);
    await continuation(c,await c.eval("document.querySelector('#shared-work li a').href"));
  }
  const b=await successor();
  await signIn(b,local.env.LOCAL_PARTICIPANT_SESSION);await navigate(b,origin+'/');
  assert.match(await b.eval("document.querySelector('#shared-work').textContent"),/No work has been shared/);
  assert.equal(await b.eval("!!document.getElementById('project-create')"),false);
  await signIn(owner,local.env.LOCAL_SESSION);await navigate(owner,origin+'/projects');
  await wait(()=>owner.eval("!!document.getElementById('project-create')"),'project entry');
  for(const [id,value] of Object.entries({'project-name':'Workshop succession','project-purpose':'Prepare an accurate workshop notice',
    'project-judgment':'The venue has confirmed the east ramp. Evening noise is unknown.','project-source':'Venue email',
    'project-unfinished':'Measure evening noise before selecting the room.','project-next':'Confirm the arrival time.'}))await set(owner,id,value);
  await click(owner,'project-submit');
  await wait(()=>owner.eval("!!document.getElementById('manage-continuation')&&typeof saved!=='undefined'&&!!saved&&!busy"),'new project work');
  const initial=await owner.eval('saved'),ownerUrl=await owner.eval('location.href'),management=origin+'/delegations/'+initial.project_id+'/'+initial.work_id;
  await set(owner,'non-goals','Do not send the notice before the noise check.');
  await click(owner,'manage-continuation');assert.equal(await owner.eval('location.href'),ownerUrl);
  assert.equal(await owner.eval('dirty'),true);assert.match(await owner.eval("$('status').textContent"),/Save or reconcile/);
  const ownerAck=await barrier(owner,'/api/work/'+initial.work_id+'/save');
  await click(owner,'save');await ownerAck.wait();assert.equal(await owner.eval('busy'),true);
  await click(owner,'manage-continuation');assert.equal(await owner.eval('location.href'),ownerUrl);
  await ownerAck.release('disconnect');assert.equal(await owner.eval('!!pending&&!busy'),true);
  const labels=()=>owner.eval("['saved-label','save-state'].map(id=>$(id).textContent)");
  const uncertain=await labels();
  assert.equal(uncertain[0],uncertain[1]);assert.match(uncertain[0],/outcome unknown/i);
  await click(owner,'manage-continuation');assert.equal(await owner.eval('location.href'),ownerUrl);
  await click(owner,'resolve-save');await settled(owner);assert.equal(await owner.eval('pending'),null);
  const edited=await owner.eval('saved');assert.equal(edited.revision,initial.revision+1);
  const confirmed=await labels();
  assert.equal(confirmed[0],confirmed[1]);assert(confirmed[0].startsWith('Saved revision '+edited.revision+' '));
  checks.push('Owner navigation guards retain dirty, busy and uncertain work; read-only reconciliation of a committed owner save permits deliberate delegation');
  const {history,decision:original,source}=await recordVenueDecision(owner,edited);
  assert.deepEqual(history.slice(0,2),[initial,edited]);
  await click(owner,'manage-continuation');await wait(()=>owner.eval("!!document.getElementById('grant-form')&&typeof current!=='undefined'&&!!current&&!busy"),'owner delegation form');
  await set(owner,'recipient',local.env.LOCAL_PARTICIPANT_LOGIN);await set(owner,'obligation','Confirm arrival and retain the unknown noise condition.');await set(owner,'max-updates','2');
  const expires=await owner.eval("(()=>{const d=new Date(Date.now()+3600000);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);})()");
  await set(owner,'expires',expires);await click(owner,'disclosure');
  const grantAck=await barrier(owner,'/api/work/'+original.work_id+'/continuation/create');
  await click(owner,'grant-submit');await grantAck.wait();await grantAck.release('disconnect');
  const pendingGrant=await owner.eval('pending');assert.deepEqual(Object.keys(pendingGrant),['grant_id']);
  await continuation(owner,management);assert.equal(await owner.eval("$('grant-submit').disabled"),true);
  await click(owner,'grant-reconcile');await settled(owner);assert.equal(await owner.eval('pending'),null);
  const link=await owner.eval("document.querySelector('#grants a').href"),grant=link.split('/').at(-1);
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_continuation WHERE work_id=?').bind(original.work_id).first()).n,1);
  checks.push('Successor owner form: explicit full-history disclosure, finite grant, committed response loss, reload and read-only reconciliation retain exactly one delegation');

  await openFromHome(b);assert.equal(await b.eval('location.href'),link);
  assert.match(await b.eval("$('work-context').textContent"),/Evening noise is unknown/);
  assert.match(await b.eval("$('work-context').textContent"),/Do not send the notice before the noise check/);
  const records=await b.eval("[...document.querySelectorAll('#saved-history details pre')].map(e=>JSON.parse(e.textContent))");
  assert.deepEqual(records,history,'ordinary browser exposes complete recorded history, including constraints and source status');
  assert.match(await b.eval("$('limits').textContent"),/unknown noise condition/);
  const proposedNextStep='Use Tuesday. Measure the room at 18:00 before the owner sends the notice.';
  await set(b,'report','Our draft still names Tuesday; evening noise remains unmeasured.');await set(b,'next-action',proposedNextStep);
  async function handoffEvent(browser,kind,basis,when) {
    await browser.eval("document.querySelector('#decision-handoff > summary').click()");
    await set(browser,'handoff-kind',kind);
    await browser.eval("$('handoff-kind').dispatchEvent(new Event('change',{bubbles:true}))");
    await set(browser,'handoff-ref',basis.fingerprint);
    const time=await browser.eval("((t)=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,-1))("+Date.parse(when)+")");
    await set(browser,'handoff-cutoff',time);
  }
  await handoffEvent(b,'accept',original,original.recorded_at);
  await set(b,'handoff-source','Venue response in the current work');
  await set(b,'handoff-target','The venue date on the draft');
  await set(b,'handoff-authority','The organizer approves the notice.');
  await set(b,'handoff-review-kind','at');
  await b.eval("$('handoff-review-kind').dispatchEvent(new Event('change',{bubbles:true}))");
  await set(b,'handoff-time',expires);
  const saveAck=await barrier(b,'/api/continuation/'+grant+'/save');
  await click(b,'update-submit');await saveAck.wait();await saveAck.release('disconnect');
  const pendingSave=await b.eval('pending');assert.deepEqual(Object.keys(pendingSave),['request_key']);
  await continuation(b,link);assert.equal(await b.eval("$('update-submit').disabled"),true);
  await click(b,'resolve');await settled(b);assert.equal(await b.eval('pending'),null);
  assert.equal(await b.eval('current.saved.revision'),original.revision+1);assert.equal(await b.eval('current.remaining_updates'),1);
  const acceptance=await b.eval('current.saved');
  assert.equal(acceptance.continuation.handoff.candidate.fingerprint,original.fingerprint);
  assert.equal(acceptance.continuation.handoff.first_available_at,null);
  assert.ok(acceptance.continuation.handoff.next_review.at);
  const fresh=await successor();assert.notEqual(fresh.browserContextId,b.browserContextId);
  await fresh.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await signIn(fresh,local.env.LOCAL_PARTICIPANT_SESSION);await openFromHome(fresh);
  assert.equal(await fresh.eval('current.remaining_updates'),1);assert.match(await fresh.eval("$('work-context').textContent"),/Measure the room at 18:00/);
  const visible=await fresh.eval("$('work-context').innerText");
  assert.equal(await fresh.eval("$('saved-history').open"),false);
  assert.match(visible,/deferred[\s\S]+The venue declined Tuesday\.[\s\S]+Recorded next step: Check Thursday availability\.[\s\S]+Latest recipient report[\s\S]+Proposed next step: Use Tuesday\./);
  assert.equal(await fresh.eval("document.documentElement.scrollWidth<=innerWidth"),true);
  const passages=['reply.txt · deferred','Reason: '+original.return_use.rationale,
    'Recorded next step: '+original.return_use.next_action,'Proposed next step: '+proposedNextStep];
  const layouts=[];
  for(const [width,height] of [[1280,800],[390,844]]){
    await fresh.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width===390});
    const layout=await fresh.eval(`(() => {
      const candidates=[...document.querySelectorAll('#work-context h3, #work-context p')];
      const elements=${JSON.stringify(passages)}.map(text=>candidates.find(el=>el.textContent===text));
      if(elements.some(el=>!el))throw Error('Missing a decision or proposal passage');
      const textBounds=()=>elements.map(el=>{
        const range=document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect();
      });
      const before=textBounds(),viewport=window.visualViewport;
      const top=Math.min(...before.map(r=>r.top)),bottom=Math.max(...before.map(r=>r.bottom));
      // Test whether the whole group can be read together, not whether a single
      // heading aligns to an exact pixel at the top of the viewport.
      window.scrollBy({top:(top+bottom)/2-(viewport.offsetTop+viewport.height/2),behavior:'instant'});
      const bounds=textBounds();
      const visible=bounds.every(r=>r.width>0 && r.height>0 &&
        r.top>=viewport.offsetTop && r.bottom<=viewport.offsetTop+viewport.height &&
        r.left>=viewport.offsetLeft && r.right<=viewport.offsetLeft+viewport.width);
      return {span:bounds.at(-1).bottom-bounds[0].top,visible,scale:viewport.scale};
    })()`);
    layouts.push({width,height,...layout});
  }
  assert.ok(layouts.every(layout=>layout.visible && layout.scale===1),
    'Decision, reason, recorded next step and full proposal must fit together after scrolling: '+JSON.stringify(layouts));
  const evidence=await fresh.eval(`(async()=>{
    const link=[...$('work-context').querySelectorAll('a')].find(a=>a.textContent.includes('Download evidence'));
    const response=await fetch(link.href);return [link.pathname,response.status,await response.text()];
  })()`);
  assert.deepEqual(evidence,['/api/continuation/'+grant+'/exchange-files/'+source.revision+'/'+source.fingerprint.slice(7)+'/0',200,'Tuesday is unavailable.']);
  await fresh.eval(`document.querySelector('a[href="#revision-${original.revision}"]').click()`);
  assert.equal(await fresh.eval(`$('saved-history').open && $('revision-${original.revision}').parentElement.open && JSON.parse($('revision-${original.revision}').nextElementSibling.textContent).fingerprint`),original.fingerprint);
  const measurement='The 18:00 measurement is 38 dBA; the venue email gives a 40 dBA limit.';
  const nextAction='Owner reviews the measured result before sending the notice.';
  await set(fresh,'report',measurement);
  await set(fresh,'next-action',nextAction);
  await fresh.eval("document.querySelector('#review-citation > summary').click()");
  assert.equal(await fresh.eval("$('review-citation').open && $('insert-citation').disabled"),true);
  assert.deepEqual(await fresh.eval("[$('cite-proposal').value,$('cite-decision').value]"),['','']);
  const proposalRevision=original.revision+1;
  for(const [id,revision] of [['cite-proposal',proposalRevision],['cite-decision',original.revision]]){
    await set(fresh,id,String(revision));
    await fresh.eval(`$(${JSON.stringify(id)}).dispatchEvent(new Event('change',{bubbles:true}))`);
  }
  assert.equal(await fresh.eval("document.documentElement.scrollWidth<=innerWidth"),true);
  await click(fresh,'insert-citation');
  await settled(fresh);
  const referencedReport=await fresh.eval("$('report').value");
  assert.ok(referencedReport.startsWith(measurement));
  assert.equal(referencedReport.slice(measurement.length).trim(),
    `Recipient proposal r${proposalRevision} ↔ Owner decision r${original.revision} (reply.txt · deferred)`);
  assert.equal(await fresh.eval("$('next-action').value"),nextAction);
  assert.deepEqual(await fresh.eval("[current.saved.revision,current.remaining_updates]"),[proposalRevision,1]);
  await handoffEvent(fresh,'decision',acceptance,acceptance.recorded_at);
  await set(fresh,'handoff-source','Venue measurement and the recipient’s recorded report');
  await set(fresh,'handoff-outcome','updated');
  await set(fresh,'handoff-authority','The organizer retained the decision.');
  await click(fresh,'update-submit');await settled(fresh);
  assert.equal(await fresh.eval('current.saved.continuation.handoff.acceptance.fingerprint'),acceptance.fingerprint);
  assert.equal(await fresh.eval('current.saved.revision'),original.revision+2);assert.equal(await fresh.eval('current.remaining_updates'),0);assert.equal(await fresh.eval("$('update-submit').disabled"),true);
  assert.equal(await fresh.eval("$('update-fields').disabled && !$('go-to-update')"),true);
  checks.push('Successor browser: separate sign-in reads prior purpose/basis/obligation, reconciles a committed lost acknowledgement, and a fresh context records the next result without renewing its allowance');

  await click(owner,'refresh');await settled(owner);
  assert.deepEqual(await owner.eval('current.history.slice(0,-2)'),history);
  assert.equal(await owner.eval('current.history.filter(r=>r.continuation).length'),2);
  assert.match(await owner.eval("$('grants').textContent"),/accepted .*Reported decision: updated .*Delivery unobserved/);
  checks.push('Decision handoff: the authenticated recipient explicitly accepts a candidate with a timed recheck, recovers the same receipt, and records a linked decision; the owner still sees delivery unobserved');
  await owner.eval("document.querySelector('#grants button').click()");await settled(owner);
  await click(fresh,'refresh');await settled(fresh);
  assert.equal(await fresh.eval("$('work-context').textContent"),'');assert.equal(await fresh.eval("$('update-submit').disabled"),true);
  await navigate(fresh,origin+'/projects');
  assert.match(await fresh.eval("document.querySelector('#shared-work').textContent"),/No work has been shared/);
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(original.work_id).first()).n,original.revision+2);
  checks.push('Successor revocation: future disclosure ends and private view clears; original authorship, two attributed results and remaining obligations stay in the owner history');

  await set(owner,'recipient',local.env.LOCAL_PARTICIPANT_LOGIN);
  await set(owner,'obligation','Read the recorded venue measurement.');await set(owner,'expires',expires);
  await set(owner,'grant-permission','read-only');
  await owner.eval("document.getElementById('grant-permission').dispatchEvent(new Event('change',{bubbles:true}))");
  assert.equal(await owner.eval("$('update-allowance').hidden && $('max-updates').disabled"),true);
  if(!await owner.eval("$('disclosure').checked"))await click(owner,'disclosure');
  await click(owner,'grant-submit');await settled(owner);
  assert.match(await owner.eval("$('grants').textContent"),/Read only/);
  await openFromHome(fresh);
  assert.equal(await fresh.eval('current.role'),'read-work-v1');assert.equal(await fresh.eval('current.remaining_updates'),0);
  assert.equal(await fresh.eval("!!document.getElementById('update-form')"),false);
  const savedReview=await fresh.eval('current.saved.continuation');
  assert.equal(savedReview.report,referencedReport);
  assert.equal(savedReview.next_action,nextAction);
  assert.ok((await fresh.eval("$('work-context').innerText")).includes(referencedReport));
  assert.match(await fresh.eval("$('work-context').innerText"),/The venue declined Tuesday\./);
  assert.match(await fresh.eval("$('work-context').textContent"),/38 dBA/);
  assert.match(await fresh.eval("$('limits').textContent"),/Read only/);
  checks.push('A recipient inserts two explicitly selected revisions into an existing draft at 390px, retains the remaining update until save, and reopens the exact cited report and next action through a read-only grant');
  const spans=layouts.map(({width,height,span})=>width+'×'+height+' / '+span.toFixed(1)+' CSS px').join(', ');
  checks.push('From shared home at 390px: recorded file decision and conflicting recipient suggestion are distinct, exact evidence bytes and decision revision open, exhausted and read-only grants expose no update action. '+
    'Decision and full proposal fit together after scrolling: '+spans);
  await checkQuestionLinks();
  async function checkQuestionLinks(){
    const recipient=await fresh.eval('location.href.split("#")[0]');
    const target=()=>owner.eval(`[...$('grants').querySelectorAll('a')].filter(a=>a.hash&&a.href.split('#')[0]===${JSON.stringify(recipient)}).map(a=>a.href)`);
    const verify=async unit=>{
      const [url,...others]=await target();
      assert(url);assert.deepEqual(others,[]);
      const exact=await owner.eval("recordNoteHash(current.follow_up_questions[0].ref)");
      assert.equal(new URL(url).hash,exact);
      await navigate(fresh,'about:blank');await continuation(fresh,url);
      assert.equal(await fresh.eval('current.follow_up_questions[0].conditions.unit'),unit);
      assert.equal(await fresh.eval("location.hash===recordNoteHash(current.follow_up_questions[0].ref)"),true);
      assert((await fresh.eval("$('work-context').innerText")).includes(unit));
      return url;
    };
    const correct=async unit=>{
      await owner.eval("$('question-previous').selectedIndex=1;$('question-previous').dispatchEvent(new Event('change'))");
      assert.equal(await owner.eval("$('question-text').value"),'How many places may we offer?');
      await set(owner,'question-unit',unit);
    };
    await owner.eval("$('question-editor').open=true");
    await set(owner,'question-text','How many places may we offer?');await set(owner,'question-unit','chairs');
    await click(owner,'question-save');await settled(owner);
    const first=await verify('chairs');
    await correct('tables');await click(owner,'question-save');await settled(owner);
    assert.notEqual(await verify('tables'),first);
    await navigate(fresh,'about:blank');await continuation(fresh,first);
    const cited=await fresh.eval("document.querySelector('.record-workspace [aria-label=\"Saved follow-up questions\"]').innerText");
    assert.match(cited,/Historical/);assert.match(cited,/chairs/);
    await correct('benches');
    const reply=await barrier(owner,'/continuation/question');
    await click(owner,'question-save');await reply.wait();await reply.release('disconnect');await settled(owner);
    assert(await owner.eval('!!pending.question_key'));assert.deepEqual(await target(),[]);
    await click(owner,'grant-reconcile');await settled(owner);await verify('benches');
    assert.equal(await owner.eval("$('question-previous').options.length"),2);
    await correct('stools');
    owner.beforeRequest={path:'/api/work/'+initial.work_id+'/history',method:'GET',unavailable:true};
    await click(owner,'question-save');await settled(owner);assert.equal(owner.beforeRequest,null);
    assert.deepEqual(await target(),[]);assert.equal(await owner.eval('pending'),null);
    await click(owner,'refresh');await settled(owner);await verify('stools');
    checks.push('Recipient question links track corrections and recovered saves. Old citations stay historical and a failed read offers no stale link.');
  }
  await checkPrivateOriginals({owner, participant:b, reader:fresh, ownerUrl, local, navigate, wait, settled, click, checks});
}

// Seed real saved files through the authenticated owner, then use three
// independent Chrome contexts with their normal project or recipient credentials.
async function checkPrivateOriginals({owner,participant,reader,ownerUrl,local,navigate,wait,settled,click,checks}){
  const trace='{"event":"handoff","detail":"<b>literal</b>"}\n{"event":"resume","count":2}\n';
  function file(name,media_type,bytes){
    return {name,media_type,bytes:bytes.length,data:bytes.toString('base64'),digest:'sha256:'+createHash('sha256').update(bytes).digest('hex')};
  }
  function watch(tab){
    const requests=[],reads=[],policies=[],original=/\/(?:files|exchange-files)\/\d+\/[a-f0-9]{64}\/\d+(?:\/text)?$/;
    tab.handlers.push(event=>{
      if(event.method==='Network.requestWillBeSent'){
        const path=new URL(event.params.request.url).pathname;if(original.test(path))requests.push(path);
      }
      if(event.method==='Network.responseReceived'){
        const {url,status}=event.params.response,path=new URL(url).pathname;
        if(original.test(path))reads.push([path,status]);
      }
      if(event.method==='Log.entryAdded'&&/content.security.policy/i.test(event.params.entry.text))policies.push(event.params.entry.text);
    });
    return {requests,reads,policies};
  }
  const seen=new Map();
  for(const tab of [owner,participant,reader]){
    seen.set(tab,watch(tab));await tab.send('Log.enable');
    await tab.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  }
  await navigate(owner,ownerUrl);
  await wait(()=>owner.eval("typeof saved!=='undefined'&&!!saved&&!busy"),'owner project for originals');
  const pngs=await owner.eval(`[false,true].map(flip=>{
    const c=document.createElement('canvas');c.width=640;c.height=32;
    const ctx=c.getContext('2d'),colors=['#ff2000','#0040ff'];if(flip)colors.reverse();
    colors.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(i*320,0,320,32);});
    return c.toDataURL('image/png').split(',')[1];
  })`);
  const [first,second]=pngs.map(data=>file('layout.png','image/png',Buffer.from(data,'base64')));
  assert.notEqual(first.digest,second.digest);
  const invalid=file('broken.png','image/png',Buffer.from('Malformed image'));
  const log=file('events.ndjson','application/x-ndjson',Buffer.from(trace));
  const ownerApi=(path,body)=>owner.eval(`api(${JSON.stringify(path)},${JSON.stringify(body)})`);
  const draft=await ownerApi('/api/drafts',{}),base='/api/work/'+draft.work_id;
  const saved=(await ownerApi(base+'/save',{ticket:draft.ticket,definition:{goal:'Compare two handoff layouts',success_criteria:['Check shapes against the event trace'],non_goals:[]},
    notes:[],files:[{name:'selected.png',role:'source',data:first.data},{name:'events.jsonl',role:'source',data:log.data}]})).saved;
  const request=await ownerApi(base+'/exchanges/save',{kind:'request',basis:null,expected:{revision:saved.revision,fingerprint:saved.fingerprint},request_key:randomUUID(),
    message:'Read the original layout and events.',next_action:'Check the returned layout.',files:[first,log,invalid]});
  const grant=await ownerApi(base+'/participation/create',{grant_id:randomUUID(),request:request.item.ref,expected:request.head,recipient:local.env.LOCAL_PARTICIPANT_LOGIN,
    brief:'Inspect this layout and its event trace.',next_action:'Review the handoff.',indices:[0,1],expires:Date.now()+86400000});
  const reply=await ownerApi(base+'/exchanges/save',{kind:'return',basis:request.item.ref,expected:request.head,request_key:randomUUID(),
    message:'The color bands traded places.',next_action:'Compare both originals.',files:[second]});
  const shared=await ownerApi(base+'/continuation/create',{grant_id:randomUUID(),expected:reply.head,recipient:local.env.LOCAL_PARTICIPANT_LOGIN,
    obligation:'Read the layout history.',expires:Date.now()+86400000,max_updates:0,confirm:'share-this-work-history'});
  assert.deepEqual([saved.files[0].digest,request.item.files[0].digest,reply.item.files[0].digest],[first.digest,first.digest,second.digest]);

  const canvas='canvas[data-original-png][role="img"]',red=[255,32,0,255],blue=[0,64,255,255];
  async function press(tab,root,label,index=0){
    await tab.eval(`(()=>{const buttons=[...document.querySelector(${JSON.stringify(root)}).querySelectorAll('button')];
      const b=buttons.filter(el=>(el.getAttribute('aria-label')||el.textContent)===${JSON.stringify(label)})[${index}];
      if(!b?.checkVisibility()||b.disabled)throw Error('Unavailable button: '+${JSON.stringify(label)});b.click();})()`);
  }
  async function image(tab,root,name,path,pixels,index=0){
    const before=seen.get(tab).reads.length;
    await press(tab,root,'View image: '+name,index);
    await wait(()=>tab.eval(`!!document.querySelector('${canvas}')`),'show original '+name+' '+path);
    const actual=await tab.eval(`(()=>{const c=document.querySelector('${canvas}'),ctx=c.getContext('2d'),r=c.getBoundingClientRect();
      return {name:c.getAttribute('aria-label'),size:[c.width,c.height],pixels:[0,639].map(x=>[...ctx.getImageData(x,1,1,1).data]),
        fits:r.width>0&&r.height>0&&r.width<640&&r.left>=0&&r.right<=document.documentElement.clientWidth+1};})()`);
    assert.deepEqual(actual,{name:'Original image: '+name,size:[640,32],pixels,fits:true});
    assert.deepEqual(seen.get(tab).reads.slice(before),[[path,200]],'only the exact original is fetched');
    await press(tab,root,'Close image: '+name);
    assert.equal(await tab.eval(`!!document.querySelector('${canvas}')`),false);
  }
  async function readTrace(tab,root,label,path){
    const before=seen.get(tab).reads.length;await press(tab,root,label);await settled(tab);
    assert.equal(await tab.eval(`[...document.querySelector(${JSON.stringify(root)}).querySelectorAll('pre')].some(p=>p.textContent===${JSON.stringify(trace)}&&!p.children.length)`),true);
    assert.deepEqual(seen.get(tab).reads.slice(before),[[path+'/text',200]]);
  }
  const workUrl=new URL(ownerUrl);workUrl.hash='work='+draft.work_id;
  await owner.send('Page.bringToFront');await navigate(owner,'about:blank');await navigate(owner,workUrl.href);
  await wait(()=>owner.eval(`typeof saved!=='undefined'&&saved?.work_id===${JSON.stringify(draft.work_id)}&&!busy`),'open persisted handoff work');
  await click(owner,'saved-context');await settled(owner);
  const selected=await owner.eval("document.querySelector('#context-view [data-file-url]').dataset.fileUrl");
  assert.equal(selected,base+'/files/'+reply.item.ref.revision+'/'+reply.item.ref.fingerprint.slice(7)+'/0');
  assert.deepEqual(seen.get(owner).requests,[],'opening work and its saved context requests no original bytes');
  await image(owner,'#context-view','selected.png',selected,[red,blue]);
  await readTrace(owner,'#context-view','Read events.jsonl as text',selected.replace(/0$/,'1'));
  const reqRow='#exchange-version-'+request.item.ref.revision+' + ul',replyRow='#exchange-version-'+reply.item.ref.revision+' + ul';
  await image(owner,reqRow,first.name,request.item.files[0].download,[red,blue]);
  await image(owner,replyRow,second.name,reply.item.files[0].download,[blue,red]);
  await readTrace(owner,reqRow,'Read '+log.name+' as text',request.item.files[1].download);
  await press(owner,reqRow,'View image: '+invalid.name);
  await wait(()=>owner.eval(`[...document.querySelector('${reqRow}').querySelectorAll('[role=status]')].some(s=>s.textContent.includes('Image preview unavailable'))`),'malformed PNG refusal');
  assert.equal(await owner.eval(`!!document.querySelector('${canvas}')`),false);
  assert.equal(await owner.eval(`document.querySelector('${reqRow} a[download="broken.png"]').checkVisibility()`),true);
  assert.deepEqual(seen.get(owner).reads.at(-1),[request.item.files[2].download,200]);

  await participant.send('Page.bringToFront');await navigate(participant,grant.link);
  await wait(()=>participant.eval("typeof state!=='undefined'&&!!state&&!busy"),'selected recipient originals');
  const files=await participant.eval('state.items[0].files');
  assert.deepEqual(files.map(f=>[f.name,f.digest]),[[first.name,first.digest],[log.name,log.digest]]);
  assert.deepEqual(seen.get(participant).requests,[]);
  await image(participant,'#files',first.name,files[0].download,[red,blue]);
  await readTrace(participant,'#files','Read '+log.name,files[1].download);
  await ownerApi(base+'/participation/revoke',{grant_id:grant.id});
  await press(participant,'#files','View image: '+first.name);
  await wait(()=>participant.eval("accessLost&&!$('files').children.length"),'revoked original clears recipient data');
  assert.deepEqual(seen.get(participant).reads.at(-1),[files[0].download,403]);

  await reader.send('Page.bringToFront');await navigate(reader,shared.link);
  await wait(()=>reader.eval("typeof current!=='undefined'&&current?.role==='read-work-v1'&&!busy"),'read-only continuation');
  await reader.eval("document.querySelector('#saved-history > summary').click()");
  assert.deepEqual(seen.get(reader).requests,[],'opening history requests no original bytes');
  const sharedPath=item=>'/api/continuation/'+shared.id+'/exchange-files/'+item.ref.revision+'/'+item.ref.fingerprint.slice(7)+'/0';
  await image(reader,'#saved-history',first.name,sharedPath(request.item),[red,blue]);
  await image(reader,'#saved-history',second.name,sharedPath(reply.item),[blue,red],1);
  for(const observation of seen.values()){
    assert.deepEqual(observation.policies,[],'originals must respect document CSP');
    assert.deepEqual(observation.requests,observation.reads.map(([path])=>path));
  }
  assert.equal((await local.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(draft.work_id).first()).n,3);
  console.log(JSON.stringify({private_originals_browser:{request:{ref:request.item.ref,digest:first.digest},returned:{ref:reply.item.ref,digest:second.digest},
    owner_reads:seen.get(owner).reads.length,participant_statuses:seen.get(participant).reads.map(([,status])=>status),
    read_only_reads:seen.get(reader).reads.length,viewport_width:390}}));
  checks.push('Private saved-work and exchange previews, selected recipient and read-only history: on-demand exact-version PNG pixels at 390px, literal JSONL/NDJSON, malformed image and revoked original.');
}
