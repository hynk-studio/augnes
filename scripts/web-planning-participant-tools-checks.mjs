import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { click, ready } from './web-planning-beta-browser-fixture.mjs';

const names=['augnes_participant_assignment','augnes_participant_feedback','augnes_participant_return_status','augnes_participant_text'];
const listed='document.modelContext.getTools().then(tools=>tools.map(tool=>tool.name).filter(n=>n.startsWith("augnes_participant_")).sort())';
async function enable(page) {
  await ready(page,'Boolean(document.modelContext?.executeTool && typeof state!=="undefined" && state && !busy)','native tools and authorized participant view');
  assert.deepEqual(await page.eval(listed),[]);
  await click(page,'#participant-tools-enable');
  await ready(page,'document.getElementById("participant-tools-status").textContent==="Browser tools enabled for this page."','native participant tool registration');
  assert.deepEqual(await page.eval(listed),names);
}
async function invoke(page,name,args={}) {
  // Chrome 155 changed executeTool from JSON text to an object. Only the
  // native pre-dispatch parse refusal permits the legacy read invocation.
  // https://developer.chrome.com/docs/ai/webmcp/updates
  const raw=await page.eval(`(async()=>{
    const host=document.modelContext;
    const tool=(await host.getTools()).find(t=>t.name===${JSON.stringify('augnes_participant_'+name)});
    const input=${JSON.stringify(args)}, options={signal:AbortSignal.timeout(6500)};
    try {
      return await host.executeTool(tool,input,options);
    } catch (error) {
      if (error.name!=='UnknownError' || error.message!=='Failed to parse input arguments') throw error;
      return host.executeTool(tool,JSON.stringify(input),options);
    }
  })()`);
  assert.equal(typeof raw,'string','native host returned one serialized callback result');
  return JSON.parse(raw);
}
async function changeAccessDuringRead(page, link, changeAccess) {
  const feedbackURL=link.replace('/participate/','/api/participation/')+'/feedback';
  const paused=Promise.withResolvers();
  const listener=({method,params})=>{ if(method==='Fetch.requestPaused' && params.request.url===feedbackURL) paused.resolve(params); };
  const timer=setTimeout(()=>paused.reject(Error('native feedback response was not intercepted')),6500);
  page.handlers.push(listener);
  try {
    await page.send('Fetch.enable',{patterns:[{urlPattern:feedbackURL,requestStage:'Response'}]});
    const lookup=invoke(page,'feedback').then(value=>({value}), error=>({error}));
    const stopped=await Promise.race([paused.promise,lookup.then(()=>{ throw Error('native feedback completed before interception'); })]);
    assert.equal(stopped.responseStatusCode,200,'original session was authorized to read the buffered feedback');
    await changeAccess();
    await page.send('Fetch.continueRequest',{requestId:stopped.requestId});
    const reply=await lookup;
    if(reply.error) throw reply.error;
    assert.deepEqual(reply.value,{status:'access_unavailable'},'buffered feedback never reached the native consumer after access changed');
  } finally {
    clearTimeout(timer);
    page.handlers.splice(page.handlers.indexOf(listener),1);
    await page.send('Fetch.disable');
  }
}
export async function checkNativeParticipantTools({bFresh,b,c,server,link,browser,contributor,returnKey,original,corrected,brief,terms,publicFeedback,privateReason}) {
  const counts=()=>server.db.prepare('SELECT (SELECT COUNT(*) FROM web_planning_revision) AS revisions,(SELECT COUNT(*) FROM web_planning_participation) AS grants,(SELECT COUNT(*) FROM web_planning_file) AS files').first();
  const before=await counts(), calls=[];
  const observe=({method,params})=>{
    if(method!=='Network.requestWillBeSent')return;
    const path=new URL(params.request.url).pathname;
    if(path.startsWith('/api/participation/'))calls.push([params.request.method,path.split('/').slice(4).join('/')]);
  };
  const draft={message:'Synthetic unsent journal text',request_key:randomUUID()};
  await bFresh.eval("journal('put',"+JSON.stringify(draft)+")");
  const inputsBefore=await bFresh.eval('Array.from(document.querySelectorAll("#return input,#return textarea"),el=>el.value)');
  bFresh.handlers.push(observe);
  await enable(bFresh);
  assert.deepEqual(calls,[],'registration performs no application reads');
  const assignment=await invoke(bFresh,'assignment');
  assert.equal(assignment.status,'participant_assignment');
  assert.equal(assignment.request.message,brief);
  assert.equal(assignment.request.next_action,terms);
  assert.equal(assignment.own_return.request_key,returnKey);
  assert.deepEqual(assignment.request.files.map(file=>file.name),['notice.txt']);
  assert.deepEqual(assignment.own_return.files.map(file=>file.name),['notice.txt']);
  assert(!JSON.stringify(assignment).includes('private-costs')&&!JSON.stringify(assignment).includes('/api/'));
  for(const [entry,bytes] of [[assignment.request,original],[assignment.own_return,corrected]]){
    const selection={revision:entry.ref.revision,fingerprint:entry.ref.fingerprint,index:entry.files[0].index,digest:entry.files[0].digest,offset:1};
    const result=await invoke(bFresh,'text',selection);
    assert.equal(result.status,'participant_text');
    assert.deepEqual(result.ref,entry.ref);assert.equal(result.file.digest,selection.digest);
    assert.equal(result.text,bytes.slice(1));assert.equal(result.start,1);assert.equal(result.next,null);
    assert.deepEqual(await invoke(bFresh,'text',{...selection,digest:'sha256:'+'0'.repeat(64)}),{status:'refresh_required'});
  }
  const known=await invoke(bFresh,'return_status',{request_key:returnKey}), missing=randomUUID();
  assert.equal(known.result.outcome,'saved');assert.deepEqual(known.result.ref,assignment.own_return.ref);
  assert.deepEqual((await invoke(bFresh,'return_status',{request_key:missing})).result,{work_id:assignment.request.ref.work_id,request_key:missing,outcome:'unknown'});
  const shared=await invoke(bFresh,'feedback');
  assert.equal(shared.feedback[0].explanation,publicFeedback);
  assert(!JSON.stringify(shared).includes(privateReason));
  assert.deepEqual(await bFresh.eval("journal('get')"),[draft]);
  assert.deepEqual(await bFresh.eval('Array.from(document.querySelectorAll("#return input,#return textarea"),el=>el.value)'),inputsBefore);
  assert.deepEqual(await counts(),before);
  assert(calls.every(([method,suffix])=>method==='HEAD'?suffix==='':method==='GET'?['','feedback'].includes(suffix):method==='POST'&&(suffix==='return-status'||suffix.endsWith('/text'))));
  const confirms=calls.filter(([method])=>method==='HEAD').length;
  assert.equal(confirms,6,'each successful result performed its final body-free access check');
  bFresh.handlers.splice(bFresh.handlers.indexOf(observe),1);
  await bFresh.eval("journal('delete',"+JSON.stringify(draft)+")");
  await bFresh.eval('history.pushState(null,"","/elsewhere")');
  assert.deepEqual(await bFresh.eval(listed),[],'same-document route replacement disposes native registrations');

  // b has the earlier session for this same participant and grant. Replace its
  // cookie with the second session after registration, in these disposable actors.
  await enable(b);
  const origin=new URL(link).origin;
  const cookie=(await bFresh.send('Network.getCookies',{urls:[origin]})).cookies.find(item=>item.name==='__Host-augnes-recipient');
  assert(cookie);
  await changeAccessDuringRead(b,link,()=>b.send('Network.setCookie',{name:cookie.name,value:cookie.value,url:origin+'/',path:'/',secure:true,httpOnly:true}));
  assert.deepEqual(await b.eval(listed),[]);
  const stranger=await c.eval('fetch('+JSON.stringify(link)+').then(r=>r.text())');
  assert(!stranger.includes('id="participant-tools"'));
  await b.send('Page.navigate',{url:link});
  await enable(b);
  await b.send('Network.deleteCookies',{name:'__Host-augnes-recipient',url:origin+'/'});
  assert.deepEqual(await invoke(b,'feedback'),{status:'access_unavailable'});
  assert(await b.eval("accessLost&&!state&&!$('brief').textContent&&$('fields').disabled&&$('retain-fields').disabled"));

  const controlled=await browser.signIn(contributor,link);
  await enable(controlled);
  const grant=new URL(link).pathname.split('/').pop();
  const row=await server.db.prepare('SELECT expires FROM web_planning_participation WHERE grant_id=?').bind(grant).first();
  await changeAccessDuringRead(controlled,link,()=>server.db.prepare('UPDATE web_planning_participation SET expires=? WHERE grant_id=?').bind(Date.now()-1,grant).run());
  await server.db.prepare('UPDATE web_planning_participation SET expires=? WHERE grant_id=?').bind(row.expires,grant).run();
  await controlled.send('Page.navigate',{url:link});
  await enable(controlled);
  await changeAccessDuringRead(controlled,link,()=>server.db.prepare('UPDATE web_planning_participation SET revoked_at=? WHERE grant_id=?').bind(new Date().toISOString(),grant).run());
  assert.deepEqual(await counts(),before);
  console.log(JSON.stringify({participant_page_read_tools:{native:browser.version,inventory:4,checked_text_versions:2,filled_status:known.result.outcome,
    absent_status:'unknown',intentionally_shared_feedback:shared.feedback.length,application_reads:calls.length-confirms,access_confirmations:confirms,
    added_revisions:0,added_grants:0,pending_journal_preserved:true,session_replacement:true,logout:true,expiry:true,revocation:true,actual_model:false}}));
}
