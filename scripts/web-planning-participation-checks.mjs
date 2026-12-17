import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir,readFile,writeFile,readdir,unlink,rename } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
import { headBinding,reference,canonical } from '../apps/web_planning/src/contract.ts';
import { checkDelegatedReceipt } from './web-planning-exchange-receipt-checks.mjs';
import { prepareReturnDraft,planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';

export const participantEmail='synthetic-contributor@example.test';
export const participantBindings=()=>({PARTICIPATION_MODE:'verified-recipient-v1',LOCAL_PARTICIPANT_SESSION:randomUUID(),LOCAL_PARTICIPANT_LOGIN:participantEmail});
export async function participantClient(server,id,cookie=`web_planning_local=${server.env.LOCAL_PARTICIPANT_SESSION}`){
  const root='/api/participation/'+id,origin=server.env.APP_ORIGIN;
  const entry=await server.mf.dispatchFetch(origin+'/participate/'+id,{headers:{cookie}});
  assert.equal(entry.status,200,await entry.clone().text());
  const html=await entry.text(),csrf=html.match(/name="csrf-token" content="([^"]+)"/)[1];
  const cookies=cookie+'; '+entry.headers.get('set-cookie').split(';')[0];
  return {root,cookies,csrf,async request(path='',body,headers={}){
    const response=await server.mf.dispatchFetch(origin+(path.startsWith('/api/')||path.startsWith('/participate/')?path:root+path),{
      method:body===undefined?'GET':'POST',headers:{cookie:cookies,...(body===undefined?{}:{origin,'content-type':'application/json','x-csrf-token':csrf}),...headers},
      ...(body===undefined?{}:{body:JSON.stringify({workspace_id:server.env.WORKSPACE_ID,project_id:server.env.PROJECT_ID,...body})})});
    const type=response.headers.get('content-type')??'';
    const data=type.includes('application/json')?await response.json():await response.text();return {status:response.status,data};
  }};
}
const file=(name,text)=>{const bytes=Buffer.from(text);return {name,media_type:'text/plain',bytes:bytes.length,digest:'sha256:'+createHash('sha256').update(bytes).digest('hex'),data:bytes.toString('base64')};};
const route=(r,suffix='')=>'/api/work/'+r.work_id+(suffix?'/'+suffix:'');
const def=goal=>({goal,success_criteria:['Publish an accurate attendee notice'],non_goals:['Do not change the private budget']});
export async function checkParticipation({start,client,newWork,save,passed}){
  const server=await start('participant',{bindings:participantBindings()}),owner=await client(server);
  const req=async(path,body)=>{const r=await owner.request(path,body);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;};
  async function seed(goal='PRIVATE_OWNER_WORK',sharedFiles=[]){
    const created=await save(owner,await newWork(owner,def(goal),[{source:'Owner only',text:'PRIVATE_INTERNAL_NOTE',observed_at:null,provenance:'user_declaration',label:'Open question'}]));
    assert.equal(created.status,200,JSON.stringify(created.data));const base=created.data.saved;
    const event=await req(route(base,'exchanges/save'),{kind:'request',basis:null,expected:headBinding(base),request_key:randomUUID(),
      message:'PRIVATE_REQUEST_REASON: check this draft',next_action:'PRIVATE_INTERNAL_NEXT',files:[file('notice.md','Workshop starts at 18:30. Use the north entrance.\r\n'),file('budget-private.txt','PRIVATE_BUDGET'),...sharedFiles]});
    const input={grant_id:randomUUID(),request:event.item.ref,expected:event.head,recipient:participantEmail,brief:'Clarify the arrival time. The step-free entrance is the east ramp.',
      next_action:'Return an attendee notice with arrival at 18:00 and start at 18:30.',indices:[0,...sharedFiles.map((_,i)=>i+2)],expires:Date.now()+86400000};
    const grant=await req(route(base,'participation/create'),input);return {base,event,input,grant};
  }
  const s=await seed(),id=s.grant.id,p=await participantClient(server,id);
  assert.deepEqual(await req(route(s.base,'participation/create'),s.input),s.grant);
  assert.equal((await owner.request(route(s.base,'participation/create'),{...s.input,brief:'Changed'})).data.error,'altered_replay');
  const visible=(await p.request()).data;assert.equal(visible.items.length,1);assert.equal(visible.items[0].files.length,1);
  assert.equal(visible.items[0].message,s.input.brief);assert(!JSON.stringify(visible).includes('PRIVATE_'));
  assert.equal(visible.items[0].request_key,null);
  const original=visible.items[0].files[0],download=await p.request(original.download);assert.equal(download.data,'Workshop starts at 18:30. Use the north entrance.\r\n');
  const read=await p.request(original.download+'/text',{offset:0,find:''});assert.equal(read.data.text,download.data);
  assert.equal((await p.request(original.download.replace(/0$/,'1'))).status,403);
  assert.equal((await p.request(original.download.replace('/'+s.event.item.ref.revision+'/', '/1/'))).status,403);
  for(const path of ['/api/project','/api/works','/api/works/search?q=PRIVATE',route(s.base),route(s.base,'history'),route(s.base,'export'),route(s.base,'exchanges'),route(s.base,'participation')])assert.equal((await p.request(path)).status,403,path);
  for(const path of ['/api/drafts','/api/reconstruct',route(s.base,'save'),route(s.base,'erase'),route(s.base,'ticket'),route(s.base,'inspect-return'),route(s.base,'participation/create')])assert.equal((await p.request(path,{})).status,403,path);
  assert.equal((await p.request('/api/participation/'+randomUUID())).status,403);
  assert.equal((await p.request('',undefined,{cookie:owner.cookies})).status,403,'owner identity cannot impersonate participant');
  assert.equal((await p.request('',undefined,{cookie:'web_planning_local=wrong','oai-authenticated-user-email':participantEmail})).status,403);
  assert.equal((await p.request('',undefined,{'sec-fetch-site':'cross-site'})).status,403);
  passed('participation: separate principal sees only selected original and brief; wrong identity/request/file, owner readers/writers and header spoof refused');
  const returned=file('notice.md','Arrive at 18:00 for the 18:30 workshop. Use the east ramp for step-free access.\r\n');
  const body={expected:visible.head,request_key:randomUUID(),kind:'return',basis:visible.items[0].ref,message:'Corrected the arrival and accessible entrance.',next_action:'Owner: confirm the room and publish the notice.',files:[returned]};
  const sibling=await req(route(s.base,'participation/create'),{...s.input,grant_id:randomUUID()});
  const peer=await participantClient(server,sibling.id);
  const statusBody={request_key:body.request_key},unknown={...statusBody,work_id:s.base.work_id,outcome:'unknown'};
  const artifacts=[{name:returned.name,bytes:returned.bytes,digest:returned.digest,media_type:returned.media_type}];
  assert.deepEqual(await p.request('/return-status',statusBody),{status:200,data:unknown});
  assert.equal((await p.request('/return-status',{request_key:'invalid'})).data.error,'invalid_request_key');
  assert.equal((await p.request('/return-status',{...statusBody,files:[]})).data.error,'invalid_fields');
  const malformed=await server.mf.dispatchFetch(server.env.APP_ORIGIN+p.root+'/return-status',{method:'POST',
    headers:{cookie:p.cookies,origin:server.env.APP_ORIGIN,'content-type':'application/json','x-csrf-token':p.csrf},body:'null'});
  assert.equal(malformed.status,422);
  assert.equal((await p.request('/return-status',statusBody,{'x-csrf-token':'wrong'})).status,403);
  assert.equal((await p.request('/return-status',{...statusBody,project_id:randomUUID()})).status,403);
  assert.equal((await p.request('/save',{...body,project_id:randomUUID()})).status,403);
  assert.equal((await p.request('/save',body,{origin:'https://wrong.test'})).status,403);
  assert.equal((await p.request('/save',body,{'x-csrf-token':'wrong'})).status,403);
  assert.equal((await p.request('/save',{...body,kind:'request',basis:null})).status,403);
  assert.equal((await p.request('/save',{...body,basis:{...body.basis,work_id:randomUUID()}})).status,403);
  assert.equal((await p.request('/save',{...body,files:[{...returned,digest:'sha256:'+'0'.repeat(64)}]})).data.error,'exchange_upload_integrity');
  assert.equal((await p.request('/save',{...body,contributor:{authentication:'verified_ingress_email'}})).data.error,'invalid_fields');
  assert.equal((await p.request('/resolve',body)).data.outcome,'unknown');
  await p.request('/save',body); // Discard a real committed acknowledgement.
  const fresh=await participantClient(server,id);
  const status=await fresh.request('/return-status',statusBody);
  const returnedRevision=(await req(route(s.base,'history'))).revisions.at(-1);
  assert.deepEqual(status,{status:200,data:{...statusBody,work_id:s.base.work_id,outcome:'saved',ref:reference(returnedRevision),artifacts}});
  assert.deepEqual((await peer.request('/return-status',statusBody)).data,unknown,'same email and work, different grant');
  assert.deepEqual(await req(route(s.base,'exchanges/return-status'),statusBody),unknown,'grant holder wrote this return');
  assert.equal((await owner.request(fresh.root+'/return-status',statusBody)).status,403,'requester cannot impersonate recipient');
  assert.equal((await fresh.request(route(s.base,'exchanges/return-status'),statusBody)).status,403);
  assert.equal((await fresh.request('/return-status',{request_key:s.event.item.request_key})).data.outcome,'unknown');
  const resolved=await fresh.request('/resolve',body);
  assert.equal(resolved.data.outcome,'saved');assert.equal(resolved.data.item.contributor.authentication,'local_fixture_email');
  assert.equal(resolved.data.item.contributor.grant_id,id);
  assert.deepEqual((await fresh.request('/save',body)).data.item,resolved.data.item);
  assert.equal((await fresh.request('/save',{...body,message:'Different'})).data.error,'altered_replay');
  assert.equal((await fresh.request('/save',{...body,request_key:randomUUID()})).status,409);
  const history=await req(route(s.base,'history'));assert.equal(history.revisions.length,3);
  assert.equal(history.revisions[2].author_ref,server.env.AUTHOR_REF);assert.equal(history.revisions[2].format,'web_planning_revision.v0.8');
  assert.equal((await fresh.request('/feedback')).data.feedback.length,0);
  passed('participation: real atomic return, distinct contributor attribution, altered byte/body refusals and fresh lost-acknowledgement reconciliation preserve one answer');
  const returnedRef=resolved.data.item.ref;
  let inspect=await req(route(s.base,'inspect-return'),{returned:returnedRef,index:0,after:null});
  const judgment={decision:'adapted',name:'attendee-notice.md',text:'Doors open 18:00 in Room B. The workshop starts 18:30. Use the east ramp for step-free access.\r\n',
    rationale:'PRIVATE_INTERNAL_REASON',reported_check:'Compared the submitted notice with the room booking.',limits:'PRIVATE_LIMIT',next_action:'PRIVATE_OWNER_NEXT',
    participant_feedback:{explanation:'Used your corrected arrival time and east-ramp instructions, adding the confirmed room.',next_action:'No further work is requested. Thank you.'}};
  const prepared=await prepareReturnDraft(req,inspect.selection,judgment,{goal:'PRIVATE_DESTINATION_TITLE'});
  assert.equal((await fresh.request('/feedback')).data.feedback.length,0,'preview is not committed feedback');
  const output=await req(route(prepared,'save'),prepared.body);
  assert.equal(output.saved.format,'web_planning_revision.v0.8');
  const used=(await req(route(s.base,'inspect-return'),{returned:returnedRef,index:0,after:null})).decisions[0];
  assert.equal((await owner.request(used.download)).data,judgment.text);
  const again=await participantClient(server,id),feedback=(await again.request('/feedback')).data;
  assert.deepEqual(feedback.revision_ordered_files,[0]);
  assert.equal(feedback.feedback[0].disposition,'adapted');assert.equal(feedback.feedback[0].explanation,judgment.participant_feedback.explanation);
  for(const secret of ['PRIVATE_',prepared.work_id,output.saved.fingerprint,'attendee-notice.md',judgment.text,'reported_check','destination'])assert(!JSON.stringify(feedback).includes(secret),secret);
  console.log(JSON.stringify({request_participation_output:{original:download.data,returned:Buffer.from(returned.data,'base64').toString(),saved_output:judgment.text,shared_feedback:feedback.feedback[0],authentication:'local fixture email',hosted_adoption:false}}));
  // A deliberately unshared subsequent decline must not disclose its existence or private prose.
  inspect=await req(route(s.base,'inspect-return'),{returned:returnedRef,index:0,after:null});
  let current=(await req(route(s.base))).saved;
  const decline=await prepareReturnDraft(req,inspect.selection,{decision:'declined',rationale:'PRIVATE_DECLINE',next_action:'PRIVATE_RECONSIDER'},{saved:current});
  current=(await req(route(decline,'save'),decline.body)).saved;
  assert.equal((await again.request('/feedback')).data.feedback.length,1);
  // Pagination must never expose the private work identifier in the cursor.
  for(let i=0;i<10;i++){
    inspect=await req(route(s.base,'inspect-return'),{returned:returnedRef,index:0,after:null});
    const decision=await prepareReturnDraft(req,inspect.selection,{decision:'deferred',rationale:'PRIVATE_REASON_'+i,next_action:'PRIVATE_NEXT',
      participant_feedback:{explanation:'A later check is pending '+i,next_action:'No action requested.'}},{saved:current});
    current=(await req(route(decision,'save'),decision.body)).saved;
  }
  const page=(await again.request('/feedback')).data;assert.equal(page.feedback.length,10);assert(page.next);
  assert(!Buffer.from(page.next,'base64url').toString().includes(s.base.work_id));assert(!Buffer.from(page.next,'base64url').toString().includes(prepared.work_id));
  assert.equal(page.revision_ordered_files,undefined);
  const lastPage=(await again.request('/feedback?cursor='+encodeURIComponent(page.next))).data;
  assert.equal(lastPage.feedback.length,1);assert.deepEqual(lastPage.revision_ordered_files,[]);
  for(const privateId of [prepared.work_id,s.base.work_id])assert(!JSON.stringify([page,lastPage]).includes(privateId));
  assert.equal((await again.request('/feedback?cursor=altered')).status,422);
  passed('participation: owner saves useful adapted cross-work output; fresh feedback projects only explicitly shared committed fields, including opaque pagination and private non-use');
  const exported=await req(route(s.base,'export'));assert.equal(exported.format,'web_planning_export.v0.8');
  assert(!JSON.stringify(exported).includes(participantEmail));assert(!JSON.stringify(exported).includes(server.env.REQUEST_SECRET));
  const restore=await start('participant-restore',{bindings:participantBindings()}),restorer=await client(restore);
  // Simulate an operational grant retained alongside an empty work recovery: it must be retired atomically.
  const row=await server.db.prepare('SELECT * FROM web_planning_participation WHERE grant_id=?').bind(id).first();
  const keys=Object.keys(row);await restore.db.prepare('INSERT INTO web_planning_participation ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').bind(...Object.values(row)).run();
  assert.equal((await restorer.request('/api/reconstruct-exchange',{export:exported,confirm:'reconstruct-empty-store'})).status,200);
  assert.deepEqual((await restorer.request(route(s.base,'export'))).data,exported);
  assert((await restore.db.prepare('SELECT revoked_at FROM web_planning_participation WHERE grant_id=?').bind(id).first()).revoked_at);
  assert.equal((await restore.mf.dispatchFetch(restore.origin+'/participate/'+id,{headers:{cookie:'web_planning_local='+restore.env.LOCAL_PARTICIPANT_SESSION}})).status,403);
  await req(route(s.base,'participation/revoke'),{grant_id:id});
  for(const path of ['', '/feedback', original.download, '/resolve'])assert.equal((await again.request(path,path==='/resolve'?body:undefined)).status,403);
  assert.deepEqual(await req(route(s.base,'export')),exported);
  assert.equal((await again.request('/return-status',statusBody)).status,403);
  passed('participation: exports retain exact attribution/history without email or credentials; supported reconstruction revokes grants and access revocation leaves committed history intact');
  const stale=await seed('Stale request'),sp=await participantClient(server,stale.grant.id),old=(await sp.request()).data;
  const sh=(await req(route(stale.base))).saved,draft=planningDraft(sh);draft.definition.goal='PRIVATE_CHANGED_GOAL';
  const ticket=await req(route(sh,'ticket'),{expected:headBinding(sh),...draft});await req(route(sh,'save'),{...draft,ticket:ticket.ticket});
  const later=(await sp.request()).data;assert.equal(later.can_submit,false);assert.equal(later.task,old.task);assert.deepEqual(later.items,old.items);
  const staleBody={...body,request_key:randomUUID(),expected:old.head,basis:old.items[0].ref};
  assert.equal((await sp.request('/save',staleBody)).status,409);
  assert.equal((await sp.request('/resolve',staleBody)).data.retry_allowed,false);
  const tampered=await seed('Changed original'),tp=await participantClient(server,tampered.grant.id),tf=(await tp.request()).data.items[0].files[0];
  const ownerStatus=route(tampered.base,'exchanges/return-status');
  assert.deepEqual(await req(ownerStatus,statusBody),{...unknown,work_id:tampered.base.work_id});
  const ownerBody={...body,basis:tampered.event.item.ref,expected:tampered.event.head,request_key:randomUUID()};
  const ownerReturn=await req(route(tampered.base,'exchanges/save'),ownerBody);
  const ownerKey={request_key:ownerBody.request_key};
  assert.deepEqual(await req(route(s.base,'exchanges/return-status'),ownerKey),{...ownerKey,work_id:s.base.work_id,outcome:'unknown'});
  assert.deepEqual((await tp.request('/return-status',statusBody)).data,{...unknown,work_id:tampered.base.work_id});
  assert.deepEqual((await tp.request('/return-status',ownerKey)).data,{...ownerKey,work_id:tampered.base.work_id,outcome:'unknown'});
  // A byte-level fault still fails exact resolve. Status describes only the sealed manifest.
  await server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?')
    .bind(Buffer.alloc(returned.bytes,65).buffer,tampered.base.work_id,returned.digest).run();
  assert.deepEqual(await req(ownerStatus,ownerKey),{...ownerKey,work_id:tampered.base.work_id,outcome:'saved',ref:ownerReturn.item.ref,artifacts});
  assert.equal((await owner.request(route(tampered.base,'exchanges/resolve'),ownerBody)).status,409);
  assert.equal((await req(route(tampered.base,'history'))).revisions.length,3);
  await server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?').bind(Buffer.alloc(tf.bytes,65).buffer,tampered.base.work_id,tf.digest).run();
  assert.equal((await tp.request(tf.download)).status,409);
  const expiring=await seed('Expired request'),ep=await participantClient(server,expiring.grant.id);
  const expiringBody={...body,basis:expiring.event.item.ref,expected:expiring.event.head,request_key:randomUUID()};
  const expiringAnswer = await ep.request('/save', expiringBody);
  assert.equal(expiringAnswer.status, 200);
  await checkDelegatedReceipt({ server, setup: (await ep.request('/setup')).data, body: expiringBody, ref: expiringAnswer.data.item.ref,
    expire: () => server.db.prepare('UPDATE web_planning_participation SET expires=? WHERE grant_id=?').bind(Date.now()-1,expiring.grant.id).run() });
  assert.equal((await ep.request()).status,403);
  assert.equal((await ep.request('/return-status',{request_key:expiringBody.request_key})).status,403);
  passed('file return status: key-only recovery in a new session, sealed manifest, scoped unknown, wrong work, grant, identity, expiry and revocation; exact byte check remains separate');
  const erased=await seed('Erased request'),er=await participantClient(server,erased.grant.id);
  await req(route(erased.base,'erase'),{expected:erased.event.head,confirm:'erase-whole-work'});assert.equal((await er.request()).status,410);
  const race=await seed('Concurrent return'),rp=await participantClient(server,race.grant.id),rv=(await rp.request()).data;
  const b1={...body,basis:rv.items[0].ref,expected:rv.head,request_key:randomUUID()},b2={...b1,request_key:randomUUID(),message:'Competing return'};
  const raced=await Promise.all([rp.request('/save',b1),rp.request('/save',b2)]);assert.equal(raced.filter(r=>r.status===200).length,1);
  assert.equal((await req(route(race.base,'history'))).revisions.length,3);
  passed('participation: stale basis never retargets disclosure, altered originals and erased sources refuse, expiry ends reads, concurrent returns commit exactly one successor');
  await checkParticipantCapacity({server,seed,passed});
  const disabled=await start('participant-disabled',{bindings:{LOCAL_PARTICIPANT_SESSION:randomUUID(),LOCAL_PARTICIPANT_LOGIN:participantEmail}});
  assert.equal((await disabled.mf.dispatchFetch(disabled.origin+'/participate/'+id,{headers:{cookie:'web_planning_local='+disabled.env.LOCAL_PARTICIPANT_SESSION}})).status,403);
  assert.equal((await (await client(disabled)).request(route(s.base,'participation/create'),s.input)).data.error,'participation_disabled');
  passed('participation: existing owner-only deployment is unchanged unless explicitly activated');
  await checkParticipantMcp({server,seed,req,passed});
  await checkParticipantImageMcp({server,seed,req,passed});
}

async function checkParticipantCapacity({server,seed,passed}){
  const mib=1024*1024,original=file('large.bin',Buffer.alloc(6*mib,65));
  const {grant,event,base}=await seed('Capacity refusal',[original]),reader=await participantClient(server,grant.id);
  const body={kind:'return',request_key:randomUUID(),expected:event.head,basis:event.item.ref,
    message:'A different file',next_action:'Review my update',files:[file('update.bin',Buffer.alloc(3*mib,66))]};
  const check=input=>reader.request('/resolve',input,{'x-web-planning-return-recovery':'1'});
  const count=async()=> (await server.db.prepare('SELECT count(*) n FROM web_planning_revision WHERE work_id=?').bind(base.work_id).first()).n;
  const denied=await reader.request('/save',body);
  assert.equal(denied.status,422);assert.equal(denied.data.error,'file_history_bytes_exceeded');
  assert.equal((await reader.request('/resolve',body)).data.outcome,'unknown','unmodified clients retain the existing protocol');
  const proof=await check(body);
  assert.equal(proof.status,200);assert.equal(proof.data.outcome,'rejected');
  const scope={workspace_id:server.env.WORKSPACE_ID,project_id:server.env.PROJECT_ID};
  assert.deepEqual(proof.data,{outcome:'rejected',reason:'file_history_bytes_exceeded',retry_allowed:false,
    receipt_scope:{...scope,work_id:base.work_id,grant_id:grant.id,request_key:body.request_key},head:event.head,
    body_digest:'sha256:'+createHash('sha256').update(JSON.stringify({...scope,...body})).digest('hex')});
  assert.equal((await check({...body,expected:{...event.head,revision:1}})).status,403);
  const duplicate={...body,files:[{...original,name:'copy.bin'}]};
  const unresolved=(await check(duplicate)).data;
  assert.equal(unresolved.outcome,'unknown');assert.equal(unresolved.retry_allowed,true,'already stored bytes do not count twice');
  assert.equal(await count(),2);
  const smaller={...body,request_key:randomUUID(),files:[file('small.bin',Buffer.alloc(mib,67))]};
  const saved=(await reader.request('/save',smaller)).data;assert.equal(saved.outcome,'saved');
  assert.deepEqual((await check(smaller)).data,saved,'the original receipt wins after commit');
  assert.deepEqual((await reader.request('/save',smaller)).data,saved);
  assert.equal((await check({...body,request_key:smaller.request_key})).data.error,'altered_replay');
  const stale=(await check(body)).data;assert.equal(stale.outcome,'unknown');assert.equal(stale.retry_allowed,false);
  assert.equal(await count(),3);
  passed('participant recovery binds a cumulative byte refusal to one eligible request and preserves duplicate bytes and prior receipts');
}

// The compiled production Worker gets identity only from workerd's simulated
// platform ctx.access. This proves routing/claims, not a real hosted login.
export async function checkProductionParticipant({server,owner,newWork,save,passed,accessSimulation}){
  const bindings={...server.env,PARTICIPATION_MODE:'verified-recipient-v1'};
  await server.setOptions({bindings,access:accessSimulation});
  const base=(await save(owner,await newWork(owner,def('Production participant fixture'),[]))).data.saved;
  const event=(await owner.request(route(base,'exchanges/save'),{kind:'request',basis:null,expected:headBinding(base),request_key:randomUUID(),message:'Private owner instruction',next_action:'Private next',files:[file('notice.md','Arrival 18:30.\r\n')]})).data;
  const grant=(await owner.request(route(base,'participation/create'),{grant_id:randomUUID(),request:event.item.ref,expected:event.head,recipient:participantEmail,brief:'Correct arrival to 18:00.',next_action:'Return the notice.',indices:[0],expires:Date.now()+86400000})).data;
  assert(grant.id,JSON.stringify(grant));
  const recipient={...accessSimulation,identity:{email:participantEmail}};
  await server.setOptions({bindings,access:recipient});
  const p=await participantClient(server,grant.id,''),view=(await p.request()).data;
  assert.equal((await p.request('/api/works')).status,403);
  assert.equal((await p.request('/api/drafts',{})).status,403);
  const answer=await p.request('/save',{kind:'return',basis:event.item.ref,expected:view.head,request_key:randomUUID(),message:'Corrected arrival.',next_action:'Check notice.',files:[file('notice.md','Arrival 18:00.\r\n')]});
  assert.equal(answer.status,200,JSON.stringify(answer.data));assert.equal(answer.data.item.contributor.authentication,'verified_ingress_email');
  for(const access of [undefined,{...recipient,aud:'b'.repeat(64)},{...recipient,identity:{email:'wrong-recipient@example.test'}}]){
    await server.setOptions({bindings,access});
    for(const url of ['/participate/'+grant.id,'/api/participation/'+grant.id,'/api/participation/'+grant.id+'/feedback'])
      assert.equal((await server.mf.dispatchFetch(server.origin+url,{headers:{'Cf-Access-Authenticated-User-Email':participantEmail,'oai-authenticated-user-email':participantEmail}})).status,403);
  }
  await server.setOptions({bindings:server.env,access:recipient});assert.equal((await p.request()).status,403,'opt-in absent');
  await server.setOptions({bindings:server.env,access:accessSimulation});
  passed('production participant: compiled Worker, simulated ctx.access email/audience, scoped return attribution, wrong recipient/audience/header spoof and absent opt-in refusal');
}
async function checkParticipantMcp({server,seed,req,passed}){
  const apps=path.resolve('apps/augnes_apps'),require=createRequire(path.join(apps,'package.json'));
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js');
  const dir=path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT,'participant-mcp');await mkdir(dir,{mode:0o700});
  const prefix='\uFEFF{"seq":1,"note":"';
  const trace=prefix+'x'.repeat(8191-Buffer.byteLength(prefix))+'한"}\r\n{"seq":2}\r\n';
  const ndjson='{"seq":7}\n{"seq":3}\n';
  const traces=[file('events.JSONL',trace),file('events.ndjson',ndjson),
    file('invalid.ndjson',Buffer.concat([Buffer.alloc(8200,0x61),Buffer.from([0xff])]))];
  const s=await seed('Agent recipient fixture',traces),p=await participantClient(server,s.grant.id),setup=path.join(dir,'participant.json');
  await writeFile(setup,JSON.stringify((await p.request('/setup')).data),{mode:0o600});
  const env={...process.env,AUGNES_WEB_ORIGIN:server.origin,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+server.env.LOCAL_PARTICIPANT_SESSION};
  // Drop or delay delivery only after the real Worker and D1 have responded.
  const gate=path.join(dir,'response-order.mjs');
  await writeFile(gate,`import {readFile,writeFile,unlink,rename} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
const root=${JSON.stringify(dir)},real=globalThis.fetch;
globalThis.fetch=async(...args)=>{
if(process.env.AUGNES_TEST_STATUS_ONLY==='1'){
  const path=new URL(args[0]).pathname,init=args[1];
  const entry=path===${JSON.stringify('/participate/'+s.grant.id)} && init.method==='GET';
  const status=path===${JSON.stringify('/api/participation/'+s.grant.id+'/return-status')} && init.method==='POST' &&
    Object.keys(JSON.parse(init.body)).sort().join(',')==='project_id,request_key,workspace_id';
  if(!entry&&!status)throw Error('lookup_requested_more_than_operation_metadata');
}
const response=await real(...args);
if(String(args[0]).endsWith('/save')&&response.ok){
  let drop=false;try{await unlink(root+'/drop-save-ack');drop=true;}catch(e){if(e.code!=='ENOENT')throw e;}
  if(drop){await response.arrayBuffer();throw TypeError('controlled_post_commit_acknowledgement_loss');}
}
if(String(args[0]).endsWith('/resolve')){
  let armed=false;try{await unlink(root+'/arm');armed=true;}catch(e){if(e.code!=='ENOENT')throw e;}
  if(armed){await writeFile(root+'/held-body',args[1].body);await writeFile(root+'/held.tmp',String(response.status));await rename(root+'/held.tmp',root+'/held');const deadline=Date.now()+10000;
    while(true){try{await readFile(root+'/release');break;}catch(e){if(e.code!=='ENOENT')throw e;}
      if(Date.now()>deadline)throw Error('controlled_response_deadline');await delay(10);}}
}return response;};`);
  const connect=async(name,gated=false,selected=setup,statusOnly=false,options=[])=>{const client=new Client({name,version:'1'}),transport=new StdioClientTransport({command:process.execPath,
    args:[...(gated?['--import',gate]:[]),path.join(apps,'scripts/file-review-stdio.mjs'),selected,...options],
    env:{...env,AUGNES_TEST_STATUS_ONLY:statusOnly?'1':'0'},stderr:'pipe'});
    await client.connect(transport);return {client,transport};};
  const {client:host,transport}=await connect('controlled-participant-client',true);let peer;
  const journals=async()=>Promise.all((await readdir(dir)).filter(n=>/^participant\.json\.review-pending(?:\.[a-f0-9]{64})?\.json$/.test(n))
    .map(async name=>({path:path.join(dir,name),record:JSON.parse(await readFile(path.join(dir,name),'utf8'))})));
  try{
    const catalog=(await host.listTools()).tools;
    assert.deepEqual(catalog.map(t=>t.name).sort(),['list_file_requests','lookup_file_return','read_exchange_text','read_participant_feedback','return_text_edit']);
    assert(catalog.find(tool=>tool.name==='lookup_file_return').outputSchema?.properties?.result);
    const call=async(name,args={})=>{const r=await host.callTool({name,arguments:args});assert(!r.isError,r.content[0]?.text);return JSON.parse(r.content[0].text);};
    const listed=(await call('list_file_requests')).items[0];
    assert.deepEqual(listed.files.map(f=>f.name),['notice.md',...traces.map(f=>f.name)]);
    assert((await host.callTool({name:'read_exchange_text',arguments:{version:2,filename:'budget-private.txt'}})).isError);
    const selection={version:listed.ref.revision,filename:'events.JSONL'};
    const first=await call('read_exchange_text',selection);
    assert.deepEqual(first.ref,listed.ref);assert.equal(first.file.digest,traces[0].digest);
    assert.equal(first.next,8191);assert.equal(first.end,first.next);
    assert.equal((await call('read_exchange_text',{...selection,filename:'events.ndjson'})).text,ndjson);
    const bad=await host.callTool({name:'read_exchange_text',arguments:{...selection,filename:'invalid.ndjson'}});
    assert(bad.isError);assert.match(bad.content[0].text,/unsupported_text_encoding/);
    const read=await call('read_exchange_text',{version:2,filename:'notice.md'});
    const edit={version:2,filename:'notice.md',source_digest:read.file.digest,save_base:read.save_base,find:'north entrance',replacement:'east ramp',review:'Corrected accessible entrance.',next_action:'Confirm the arrival time.'};
    const reader=await connect('participant-reader',false,setup,false,['--images','--read-only']);
    try{
      const tools=(await reader.client.listTools()).tools;
      assert.deepEqual(tools.map(t=>t.name).sort(),['list_file_requests','lookup_file_return','read_exchange_image','read_exchange_text','read_participant_feedback']);
      const inbox=await reader.client.callTool({name:'list_file_requests',arguments:{}});
      assert.deepEqual(JSON.parse(inbox.content[0].text).items[0],listed);
      const refused=await reader.client.callTool({name:'return_text_edit',arguments:edit});
      assert(refused.isError);
      assert.match(refused.content[0].text,/Tool return_text_edit not found/);
      assert.equal((await journals()).length,0);
    }finally{await reader.client.close();await reader.transport.close();}
    const wrongDigest=await host.callTool({name:'return_text_edit',arguments:{...edit,source_digest:read.basis.fingerprint}});
    assert(wrongDigest.isError);
    const firstCheck=await call('return_text_edit',{...edit,check_only:true});
    assert.equal(firstCheck.outcome,'unknown');
    assert.equal(firstCheck.retry_allowed,true);
    assert(!Object.hasOwn(firstCheck,'recovery_file'),'an initial lookup has no recovery journal');
    assert.equal(firstCheck.operation,'check');
    assert.equal(typeof firstCheck.message,'string');
    assert.equal((await journals()).length,0);
    assert.equal((await req(route(s.base,'exchanges'))).items.filter(item=>item.kind==='return').length,0);
    const requestKey=firstCheck.request_key;
    assert.equal(firstCheck.work_id,s.base.work_id);
    await writeFile(path.join(dir,'drop-save-ack'),'');
    const lost=await host.callTool({name:'return_text_edit',arguments:edit});
    assert(lost.isError);const uncertain=JSON.parse(lost.content[0].text);
    assert.equal(uncertain.outcome,'unconfirmed');assert.equal(uncertain.request_key,requestKey);
    assert.equal(uncertain.work_id,s.base.work_id);
    const retained=await journals();assert.equal(retained.length,1);assert.equal(retained[0].record.body.request_key,requestKey);
    const freshDir=path.join(dir,'new-session');await mkdir(freshDir);
    const freshSetup=path.join(freshDir,'task.json');await writeFile(freshSetup,await readFile(setup),{mode:0o600});
    const fresh=await connect('read-only-recovery',true,freshSetup,true,['--read-only']);
    try{
      const lookup=async key=>{
        const result=await fresh.client.callTool({name:'lookup_file_return',arguments:{request_key:key}});
        assert(!result.isError,result.content[0]?.text);
        const status=JSON.parse(result.content[0].text);
        assert.deepEqual(result.structuredContent,{result:status});return status;
      };
      const [recorded]=((await req(route(s.base,'exchanges'))).items.filter(item=>item.kind==='return'));
      assert.deepEqual(await lookup(requestKey),{outcome:'saved',work_id:s.base.work_id,request_key:requestKey,ref:recorded.ref,
        artifacts:recorded.files.map(({name,bytes,digest,media_type})=>({name,bytes,digest,media_type}))});
      const missing=randomUUID();
      assert.deepEqual(await lookup(missing),{outcome:'unknown',work_id:s.base.work_id,request_key:missing});
      assert.deepEqual(await readdir(freshDir),['task.json']);
      assert.deepEqual(await journals(),retained);
      assert.equal((await req(route(s.base,'exchanges'))).items.filter(item=>item.kind==='return').length,1);
    }finally{await fresh.client.close();await fresh.transport.close();}
    passed('participant return status: dropped committed acknowledgement, fresh authenticated MCP session with only the key, metadata-only traffic, unchanged journals and one return');
    const sent=await call('return_text_edit',{...edit,check_only:true});assert.equal(sent.item.contributor.grant_id,s.grant.id);
    assert.equal(sent.operation,'check');
    assert.equal(sent.outcome,'saved');
    const confirmed=await call('return_text_edit',{...edit,check_only:true});
    assert.equal(confirmed.operation,'check');
    assert.equal(confirmed.outcome,'saved');
    assert.equal(confirmed.item.ref.fingerprint,sent.item.ref.fingerprint);
    const last=await call('read_exchange_text',{...selection,offset:first.next});
    assert.deepEqual(last.ref,listed.ref);assert.equal(last.next,null);assert.equal(first.text+last.text,trace);
    const tracePath=listed.files.find(f=>f.name===selection.filename).download;
    const wrongVersion=tracePath.replace('/files/'+listed.ref.revision+'/', '/files/'+sent.item.ref.revision+'/');
    assert.equal((await p.request(wrongVersion+'/text',{offset:0,find:''})).status,403);
    passed('participant MCP event traces: original JSONL UTF-8 and CRLF across pages after a return, NDJSON record order, invalid tail and wrong version refusal');
    assert.equal((await journals()).length,0);
    const inspected=await req(route(s.base,'inspect-return'),{returned:sent.item.ref,index:0,after:null});
    const returnedPage=await call('list_file_requests',{offset:1});
    assert.deepEqual(returnedPage.items.map(item=>[item.ref.fingerprint,item.next_action,item.next_action_source]),
      [[sent.item.ref.fingerprint,edit.next_action,'participant_suggestion']]);
    assert.equal((await call('list_file_requests')).items[0].next_action_source,'request_owner_conditions');
    const unshared=await call('read_participant_feedback');
    assert.deepEqual(unshared.feedback,[]);
    assert.equal(unshared.feedback_scope,'request_owner_decisions_shared_with_this_participant');
    const choice=await prepareReturnDraft(req,inspected.selection,{decision:'deferred',rationale:'PRIVATE_PENDING_CONFIRMATION',next_action:'PRIVATE_CHECK_BOOKING',participant_feedback:{explanation:'The entrance correction is useful; the arrival time still needs confirmation.',next_action:'Please wait for confirmation.'}},{saved:(await req(route(s.base))).saved});
    await req(route(choice,'save'),choice.body);
    const feedback=await call('read_participant_feedback');assert.equal(feedback.feedback[0].disposition,'deferred');assert(!JSON.stringify(feedback).includes('PRIVATE_'));
    assert.equal(feedback.feedback_scope,unshared.feedback_scope);
    assert.equal(feedback.feedback[0].next_action,choice.body.return_choice.participant_feedback.next_action);
    peer=await connect('concurrent-participant-client');await writeFile(path.join(dir,'arm'),'');
    const late=call('return_text_edit',{...edit,check_only:true});late.catch(()=>{});
    const deadline=Date.now()+10000;
    while(!(await readdir(dir)).includes('held')){assert(Date.now()<deadline,'resolve response was not held');await delay(10);}
    assert.equal(await readFile(path.join(dir,'held'),'utf8'),'200');
    const b=await peer.client.callTool({name:'return_text_edit',arguments:{...edit,replacement:'west ramp'}});
    assert(b.isError);assert.match(b.content[0].text,/refresh_required/);
    const [pending]=await journals();assert(pending);assert.equal(pending.record.body.files[0].name,'notice.md');
    for(const [key,outcome] of [[requestKey,'saved'],[pending.record.body.request_key,'unknown']]){
      const lookup=await peer.client.callTool({name:'lookup_file_return',arguments:{request_key:key}});
      assert(!lookup.isError,lookup.content[0]?.text);assert.equal(JSON.parse(lookup.content[0].text).outcome,outcome);
    }
    assert.deepEqual(await journals(),[pending],'a lookup cannot consume an unrelated pending return');
    await writeFile(path.join(dir,'release'),'');assert.equal((await late).item.ref.fingerprint,sent.item.ref.fingerprint);
    assert.deepEqual(await journals(),[pending],'late A acknowledgement must preserve the different B recovery record');
    assert.equal((await req(route(s.base,'exchanges'))).items.filter(item=>item.kind==='return').length,1);
    assert((await host.callTool({name:'return_text_edit',arguments:{...edit,replacement:'south ramp'}})).isError);
    assert.deepEqual(await journals(),[pending]);
    // Concurrent submissions can leave both complete records after lost/refused
    // replies. Seed the captured exact A in the legacy format alongside real B.
    const {workspace_id,project_id,...oldBody}=JSON.parse(await readFile(path.join(dir,'held-body'),'utf8'));
    await writeFile(setup+'.review-pending.json',JSON.stringify({...pending.record,body:oldBody}));
    await unlink(path.join(dir,'release'));await unlink(path.join(dir,'held'));await writeFile(path.join(dir,'arm'),'');
    let checkA;const resolvingA=host.callTool({name:'return_text_edit',arguments:{...edit,check_only:true}}).then(r=>(checkA=r));
    const bothDeadline=Date.now()+10000;
    while(!(await readdir(dir)).includes('held')){
      assert(!checkA?.isError,checkA?.content[0]?.text);assert(Date.now()<bothDeadline,'retained A did not reach resolve');await delay(10);
    }
    const checkB=await peer.client.callTool({name:'return_text_edit',arguments:{...edit,replacement:'west ramp',check_only:true}});
    assert(!checkB.isError,checkB.content[0].text);
    const unresolved=JSON.parse(checkB.content[0].text);
    assert.equal(unresolved.outcome,'unknown');
    assert.equal(unresolved.retry_allowed,false);
    assert.equal(unresolved.recovery_file,pending.path);
    const retryB=await peer.client.callTool({name:'return_text_edit',arguments:{...edit,replacement:'west ramp'}});
    assert(retryB.isError);assert.match(retryB.content[0].text,/refresh_required/);
    assert.equal((await journals()).length,2,'both unresolved records stay intact before A acknowledgement');
    await writeFile(path.join(dir,'release'),'');await resolvingA;assert(!checkA.isError,checkA.content[0].text);
    assert.equal(JSON.parse(checkA.content[0].text).outcome,'saved');assert.deepEqual(await journals(),[pending]);
    // A fresh process must still inspect/reconcile an unresolved legacy record.
    await rename(pending.path,setup+'.review-pending.json');await peer.client.close();await peer.transport.close();
    peer=await connect('fresh-participant-client');
    const reopen = filename => peer.client.callTool({ name: 'read_exchange_text', arguments: {
      version: sent.item.ref.revision, filename: edit.filename, with_original: { request_key: requestKey, filename },
    } });
    const both = await reopen(edit.filename);
    assert(!both.isError, both.content[0].text);
    const pair = JSON.parse(both.content[0].text);
    assert.equal(pair.outcome, 'reopened');
    assert.deepEqual(pair.request.ref, s.event.item.ref);
    assert.equal(pair.request.message, s.input.brief);
    assert.equal(pair.request.next_action, s.input.next_action);
    assert.equal(pair.request.text, read.text);
    assert.equal(pair.returned.text, read.text.replace(edit.find, edit.replacement));
    assert.deepEqual(pair.returned.ref, sent.item.ref);
    assert.equal(pair.returned.next_action, edit.next_action);
    for (const withheld of ['PRIVATE_', 'download', s.event.item.request_key, s.grant.id, server.env.LOCAL_PARTICIPANT_SESSION])
      assert(!both.content[0].text.includes(withheld));
    assert((await reopen('budget-private.txt')).isError);
    assert.deepEqual((await journals())[0].record,pending.record);
    const legacy=await peer.client.callTool({name:'return_text_edit',arguments:{...edit,replacement:'west ramp',check_only:true}});
    assert(!legacy.isError,legacy.content[0].text);assert.equal(JSON.parse(legacy.content[0].text).outcome,'unknown');
    assert.deepEqual((await journals())[0].record,pending.record);
    assert((await peer.client.callTool({name:'return_text_edit',arguments:edit})).isError);
    assert.deepEqual((await journals())[0].record,pending.record);
    await req(route(s.base,'participation/revoke'),{grant_id:s.grant.id});
    assert((await reopen(edit.filename)).isError);
    const denied=await peer.client.callTool({name:'lookup_file_return',arguments:{request_key:requestKey}});
    assert(denied.isError);assert.equal(denied.structuredContent,undefined);
    assert.deepEqual((await journals())[0].record,pending.record);
  }finally{await writeFile(path.join(dir,'release'),'');if(peer){await peer.client.close();await peer.transport.close();}await host.close();await transport.close();}
  passed('participant MCP: real concurrent SDK processes, delayed saved A preserves refused B, two retained operations reconcile independently, fresh legacy recovery and shared feedback; one server return, no model or owner credentials');
}

async function checkParticipantImageMcp({ server, seed, req, passed }) {
  // One red and one green RGB pixel. The second PNG has valid chunk CRCs and
  // zlib data but an illegal PNG row filter, so checking its signature is insufficient.
  const redGreen = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DA8J8BAAf/Af8Bf4mnAAAAAElFTkSuQmCC', 'base64');
  const badFilter = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP/z8DA8J8BAAgwAgZYO7h4AAAAAElFTkSuQmCC', 'base64');
  const original = { ...file('pixels.PNG', redGreen), media_type: null };
  const unsupported = { ...file('bad-filter.png', badFilter), media_type: 'image/png' };
  const wrongType = { ...file('mislabeled.png', redGreen), media_type: 'text/plain' };
  const s = await seed('Inspect original pixels', [original, unsupported, wrongType]);
  const participant = await participantClient(server, s.grant.id);
  const setup = path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT, 'participant-mcp', 'image-setup.json');
  await writeFile(setup, JSON.stringify((await participant.request('/setup')).data), { mode: 0o600 });
  const apps = path.resolve('apps/augnes_apps'), require = createRequire(path.join(apps, 'package.json'));
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
  const host = new Client({ name: 'scripted-image-recipient', version: '1' });
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [path.join(apps, 'scripts/file-review-stdio.mjs'), setup, '--images'], stderr: 'pipe',
    env: { ...process.env, AUGNES_WEB_ORIGIN: server.origin, AUGNES_WEB_FIXTURE_COOKIE: 'web_planning_local=' + server.env.LOCAL_PARTICIPANT_SESSION } });
  const read = (filename, version = s.event.item.ref.revision) =>
    host.callTool({ name: 'read_exchange_image', arguments: { version, filename } });
  const refused = async (filename, version) => {
    const result = await read(filename, version);
    assert.equal(result.isError, true);
    assert(result.content.every(part => part.type === 'text' && !part.text.includes(original.data)));
    return result.content[0].text;
  };
  try {
    await host.connect(transport);
    const tools = (await host.listTools()).tools;
    assert.deepEqual(tools.map(t => t.name).sort(), ['list_file_requests', 'lookup_file_return', 'read_exchange_image', 'read_exchange_text', 'read_participant_feedback', 'return_text_edit']);
    assert.equal(tools.find(t => t.name === 'read_exchange_image').annotations.readOnlyHint, true);
    const inbox = await host.callTool({ name: 'list_file_requests', arguments: {} });
    assert.deepEqual(inbox.content.map(part => part.type), ['text']);
    assert(!inbox.content[0].text.includes(original.data));
    const result = await read(original.name);
    assert(!result.isError, result.content[0]?.text);
    assert.deepEqual(result.content.map(part => part.type), ['text', 'image']);
    assert.deepEqual(JSON.parse(result.content[0].text), { ref: s.event.item.ref,
      file: { name: original.name, bytes: original.bytes, digest: original.digest }, width: 2, height: 1 });
    assert.equal(result.content[1].mimeType, 'image/png');
    assert.deepEqual(Buffer.from(result.content[1].data, 'base64'), redGreen);
    await refused(original.name, 1);
    await refused('budget-private.txt');
    await refused('notice.md');
    await refused(unsupported.name);
    await refused(wrongType.name);
    assert.deepEqual((await req(route(s.base, 'exchanges'))).head, s.event.head);
    const changeBody = bytes => server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?')
      .bind(bytes, s.base.work_id, original.digest).run();
    await changeBody(badFilter);
    await refused(original.name);
    await changeBody(redGreen);
    await req(route(s.base, 'participation/revoke'), { grant_id: s.grant.id });
    await refused(original.name);
  } finally { await host.close(); await transport.close(); }
  passed('participant image MCP: opt-in SDK image content preserves exact PNG bytes and revision; wrong file/version, invalid raster, changed digest and revoked grant withhold pixels');
}
