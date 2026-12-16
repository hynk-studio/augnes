import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { canonical, headBinding, reference, hash } from '../apps/web_planning/src/contract.ts';
import { manageReturnPublication } from '../apps/web_planning/src/return-publication.ts';
import { fixtureBetaProject, projectBindings, projectOk as ok, projectSession } from './web-planning-project-checks.mjs';
import { participantClient } from './web-planning-participation-checks.mjs';

const sha = b => 'sha256:' + createHash('sha256').update(b).digest('hex');
const file = (name, text) => {
  const bytes=Buffer.from(text);
  return {name,bytes:bytes.length,digest:sha(bytes),data:bytes.toString('base64'),media_type:'text/plain'};
};
const identity = f => ({name:f.name,digest:f.digest});
const date = offset => new Date(Date.now()+offset).toISOString();
const original=file('approved.md','Previously approved copy.\n'), returned=file('corrected.md','Exact corrected copy.\n');
const wrong=file('corrected.md','Different, unapproved bytes.\n');
export async function checkReturnPublication({start,passed}) {
  const bindings=projectBindings(), otherReader='other-publication-reader@example.test';
  bindings.PROJECT_ADMITTED_EMAILS=JSON.stringify([bindings.LOCAL_PARTICIPANT_LOGIN,otherReader]);
  const server=await start('return-publication',{bindings});
  const {project}=await fixtureBetaProject(server,'A');
  const owner=await projectSession(server,'A',project), recipient=server.env.LOCAL_PARTICIPANT_LOGIN;
  const route=(id,part)=>'/api/work/'+id+'/'+part;
  async function work(goal,existing){
    const draft={definition:{goal,success_criteria:['Read the authorized edition'],non_goals:[]},notes:[],
      ...(existing?{files:Array.isArray(existing)?existing:[{name:'previous.txt',role:'other',data:existing.data}]}:{})};
    const {work_id,ticket}=await ok(owner,'/api/drafts',existing?draft:{});
    return (await ok(owner,route(work_id,'save'),{ticket,...draft})).saved;
  }
  async function share(target,max_updates=0,reader=recipient) {
    return ok(owner,route(target.work_id,'continuation/create'),{grant_id:randomUUID(),expected:headBinding(target),recipient:reader,
      expires:Date.now()+3600000,max_updates,obligation:'Read the issued copy and its receipt.',confirm:'share-this-work-history'});
  }
  async function make({past=false,fallback=true,targetUpdates=0,graceOffset,destinationFile}={}) {
    const [src,dest]=await Promise.all([work('Editorial request'),work('Named recipient delivery',destinationFile)]);
    const policy={profile:'augnes.publication-terms.v1',edition:identity(returned),fallback:fallback?identity(original):null,
      receipt_deadline:date(past?-900000:900000),grace_until:date(graceOffset??(past?-300000:1800000)),not_before:null,expires_at:date(2700000)};
    const terms=file('augnes-publication-terms.v1.json',JSON.stringify(policy));
    const request=(await ok(owner,route(src.work_id,'exchanges/save'),{kind:'request',basis:null,expected:headBinding(src),
      message:'Supply the editorial correction.',next_action:'Check the recorded release conditions.',request_key:randomUUID(),files:[original,terms]})).item.ref;
    const grant=await share(dest,targetUpdates), publish=route(src.work_id,'publication-');
    const delegate={request,source_head:request,destination:reference(dest),grant_id:grant.id,recipient,edition:identity(returned),
      fallback:fallback?identity(original):null,terms_digest:terms.digest,expires_at:date(2600000),expected_version:0,
      operation_id:randomUUID(),confirm:'delegate-publish-return-to-shared-work'};
    const send=f=>ok(owner,route(src.work_id,'exchanges/save'),{kind:'return',basis:request,expected:{revision:request.revision,fingerprint:request.fingerprint},
      request_key:randomUUID(),message:'Returned the selected file.',next_action:'Check the release.',files:[f]});
    return {src,dest,grant,terms,request,delegate,publish,send,resume:()=>ok(owner,publish+'resume',{request})};
  }
  const a=await make(), delegated=await ok(owner,a.publish+'delegate',a.delegate);
  assert.equal(delegated.status,'pending');assert.equal((await ok(owner,route(a.dest.work_id,'history'))).revisions.length,1);
  await share(a.dest); // Another live grant to the same principal keeps the approved audience.
  const invite=await ok(owner,route(a.src.work_id,'participation/create'),{grant_id:randomUUID(),request:a.request,
    expected:{revision:a.request.revision,fingerprint:a.request.fingerprint},recipient,brief:'Correct the selected text',next_action:'Return a revision',indices:[0],expires:Date.now()+3600000});
  const participant=await participantClient(server,invite.id);
  const input={kind:'return',expected:{revision:a.request.revision,fingerprint:a.request.fingerprint},basis:a.request,request_key:randomUUID(),
    message:'Exact edition',next_action:'Owner checks',files:[returned]};
  const response=await participant.request('/save',{...input,workspace_id:project.workspace_id,project_id:project.project_id});
  assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(response.data.outcome,'saved');
  assert(!JSON.stringify(response.data).includes(a.dest.work_id));
  const rows=(await ok(owner,route(a.dest.work_id,'history'))).revisions;
  assert.equal(rows.length,2,'standing authority fulfils the real receipt before a separate manual resume');
  const published=await a.resume();
  assert.equal(published.status,'published',JSON.stringify(published));assert.equal(published.record.source_kind,'returned');
  assert.deepEqual(published.record.file,{...identity(returned),bytes:returned.bytes});
  const delivered=rows[1], reader=await projectSession(server,'B',project,'/continue/'+a.grant.id);
  const url='/api/continuation/'+a.grant.id+'/files/'+delivered.revision+'/'+delivered.fingerprint.slice(7)+'/';
  assert.equal((await reader.request(url+'0')).raw,Buffer.from(returned.data,'base64').toString());
  const portable=JSON.parse((await reader.request(url+'1')).raw);
  assert.deepEqual(portable,published.record);
  assert.deepEqual(portable.request,a.request);assert.deepEqual(portable.destination_basis,reference(a.dest));
  assert.equal(portable.destination_revision,delivered.revision);assert.equal(portable.recipient_ref,hash(recipient));
  assert(!JSON.stringify(portable).includes(recipient) && !JSON.stringify(portable).includes(a.grant.id));
  assert.deepEqual(await Promise.all([a.resume(),a.resume(),ok(owner,a.publish+'delegate',a.delegate)]),[published,published,published]);
  assert.equal((await ok(owner,route(a.dest.work_id,'history'))).revisions.length,2);
  passed('standing owner mandate delivers the exact bytes and receipt to a separately authenticated reader once; returning participant sees only its own acknowledgement');

  const b=await make({past:true,destinationFile:original});
  const both=await Promise.all([ok(owner,b.publish+'delegate',b.delegate),ok(owner,b.publish+'delegate',b.delegate)]);
  assert.deepEqual(both[0],both[1]);assert.equal(both[0].record.source_kind,'original');assert.equal(both[0].record.file.digest,original.digest);
  await b.send(returned);assert.deepEqual(await b.resume(),both[0]);assert.equal((await ok(owner,route(b.dest.work_id,'history'))).revisions.length,2);
  const banned=await make({past:true,fallback:false});await banned.send(wrong);
  const latest=(await ok(owner,route(banned.src.work_id,'history'))).revisions.at(-1);
  assert.equal((await ok(owner,banned.publish+'delegate',{...banned.delegate,source_head:reference(latest)})).status,'pending');
  assert.equal((await ok(owner,route(banned.dest.work_id,'history'))).revisions.length,1);
  const forbidden=await make();assert.equal((await owner.request(forbidden.publish+'delegate',{...forbidden.delegate,edition:identity(wrong)})).status,409);
  const wrongRole=await make({targetUpdates:1});assert.equal((await owner.request(wrongRole.publish+'delegate',wrongRole.delegate)).status,409);
  passed('a declared original publishes only after grace; two concurrent commands converge, and later, unapproved or unmandated versions cannot displace it');

  const c=await make();await ok(owner,c.publish+'delegate',c.delegate);
  const withdrawn={request:c.request,expected_version:1,operation_id:randomUUID()};
  await ok(owner,c.publish+'revoke',withdrawn);await c.send(returned);
  assert.equal((await c.resume()).status,'revoked');
  assert.equal((await owner.request(c.publish+'delegate',c.delegate)).status,409);
  assert.equal((await ok(owner,route(c.dest.work_id,'history'))).revisions.length,1);
  const d=await make();await ok(owner,d.publish+'delegate',d.delegate);
  await ok(owner,route(d.dest.work_id,'continuation/revoke'),{grant_id:d.grant.id});
  assert.equal((await d.send(returned)).outcome,'saved');assert.equal((await d.resume()).status,'pending');
  assert.equal((await ok(owner,route(d.dest.work_id,'history'))).revisions.length,1);
  passed('mandate withdrawal and revoked recipient access stop the publication while the original return is still saved');

  const occupied=(count,bytes=1)=>Array.from({length:count},(_,i)=>({
    name:'previous-'+i+'.txt',role:'other',data:Buffer.alloc(bytes,65+i).toString('base64')}));
  const fits=await make({past:true,destinationFile:occupied(6)});
  const delivery=await ok(owner,fits.publish+'delegate',fits.delegate);
  assert.equal(delivery.status,'published');
  assert.equal((await ok(owner,route(fits.dest.work_id,'history'))).revisions.at(-1).files.length,8);
  assert.deepEqual(await fits.resume(),delivery);
  const full=await make({past:true,destinationFile:occupied(7)});
  const refuseSlots=async (context,input)=>{
    const response=await owner.request(context.publish+'delegate',input);
    assert.equal(response.status,422);
    assert.equal(response.data.error,'publication_requires_two_file_slots');
  };
  await refuseSlots(full,full.delegate);
  assert.deepEqual(await full.resume(),{status:'not_delegated'});
  const large=await make({past:true,destinationFile:occupied(2,262144)});
  const saved=await ok(owner,large.publish+'delegate',large.delegate);
  assert.deepEqual(saved,{status:'pending',mandate_id:large.delegate.operation_id,version:1,
    reason:'file_selection_bytes_exceeded',revocation:{request:large.request,expected_version:1}});
  await refuseSlots(large,{...large.delegate,destination:full.delegate.destination,grant_id:full.grant.id,
    expected_version:1,operation_id:randomUUID()});
  assert.deepEqual(await large.resume(),saved);
  assert.deepEqual(await ok(owner,large.publish+'delegate',large.delegate),saved);
  assert.equal((await ok(owner,route(large.dest.work_id,'history'))).revisions.length,1);
  passed('two slots admit both files, one slot prevents issuance or replacement, and a byte refusal reports the saved mandate');

  // Recreate a valid mandate issued before the two-slot check, without adding a
  // production path that skips the check. Its operation can be replayed exactly.
  const {workspace_id,project_id}=project;
  const {request,source_head,destination,grant_id,edition,fallback,terms_digest,expires_at,operation_id}=full.delegate;
  const recipient_hash=hash(recipient);
  const material=canonical({request,source_head,destination,grant_id,recipient_hash,edition,fallback,terms_digest,expires_at});
  await server.db.prepare(`INSERT INTO web_planning_return_publication(workspace_id,project_id,source_work_id,
    request_fingerprint,mandate_id,version,operation_id,operation_fingerprint,material,material_fingerprint,
    destination_work_id,grant_id,issuer_hash,recipient_hash,starts,expires) VALUES(?,?,?,?,?,1,?,?,?,?,?,?,?,?,0,?)`)
    .bind(workspace_id,project_id,request.work_id,request.fingerprint,operation_id,operation_id,
      hash(canonical({workspace_id,project_id,...full.delegate})),material,hash(material),destination.work_id,grant_id,
      hash(server.env.OWNER_EMAIL.toLowerCase()),recipient_hash,Date.parse(expires_at)).run();
  const pending={status:'pending',mandate_id:operation_id,version:1,reason:'file_count_exceeded',
    revocation:{request,expected_version:1}};
  assert.deepEqual(await full.resume(),pending);
  assert.deepEqual(await ok(owner,full.publish+'resume',{request,mandate_id:operation_id,version:1}),pending);
  assert.deepEqual(await ok(owner,full.publish+'delegate',full.delegate),pending);
  assert.equal((await owner.request(full.publish+'delegate',{...full.delegate,fallback:null})).data.error,'altered_replay');
  const revoke={...pending.revocation,operation_id:randomUUID()};
  const revoked=await ok(owner,full.publish+'revoke',revoke);
  assert.deepEqual(revoked,{status:'revoked',mandate_id:operation_id,version:2});
  assert.deepEqual(await ok(owner,full.publish+'revoke',revoke),revoked);
  assert.deepEqual(await full.resume(),revoked);
  assert.equal((await ok(owner,full.publish+'resume',{request,mandate_id:operation_id,version:1})).status,'superseded');
  assert.equal((await owner.request(full.publish+'delegate',full.delegate)).status,409);
  assert.equal((await ok(owner,route(full.dest.work_id,'history'))).revisions.length,1);
  passed('the owner can recover and explicitly revoke an older full-destination mandate, with no delivery or implicit cancellation');

  const capped=await make({past:true});
  const policy=await server.db.prepare("SELECT * FROM web_planning_beta_policy WHERE profile='free'").first();
  await server.db.prepare("UPDATE web_planning_beta_policy SET storage_bytes=1,reserve_bytes=0 WHERE profile='free'").run();
  const limited={status:'pending',mandate_id:capped.delegate.operation_id,version:1,reason:'beta_storage_limit',
    revocation:{request:capped.request,expected_version:1}};
  assert.deepEqual(await ok(owner,capped.publish+'delegate',capped.delegate),limited);
  assert.deepEqual(await capped.resume(),limited);
  assert.deepEqual(await ok(owner,capped.publish+'delegate',capped.delegate),limited);
  const revokedAtLimit=await ok(owner,capped.publish+'revoke',{...limited.revocation,operation_id:randomUUID()});
  assert.equal(revokedAtLimit.status,'revoked');
  await server.db.prepare("UPDATE web_planning_beta_policy SET storage_bytes=?,reserve_bytes=? WHERE profile='free'")
    .bind(policy.storage_bytes,policy.reserve_bytes).run();
  assert.equal((await capped.resume()).status,'revoked');
  assert.deepEqual((await ok(owner,route(capped.dest.work_id,'history'))).revisions,[capped.dest]);
  passed('a confirmed member storage refusal returns the durable pending mandate and revocation, without delivering an edition or receipt');

  // Change state after the verified reads, at the destination batch, against real D1.
  async function race(change,options={},expectedStatus='pending') {
    const r=await make({past:true,...options});
    let intercepted=false;
    const db={prepare:server.db.prepare.bind(server.db),async batch(stmts){
      if(!intercepted){intercepted=true;await change(r);}
      const result=await server.db.batch(stmts);
      if(options.loseAck)throw new Error('delivery_acknowledgement_lost');
      return result;
    }};
    const access={...project,DB:db,workspace_id:project.workspace_id,project_id:project.project_id,author_ref:project.author_ref,
      env:server.env,principalHash:hash(server.env.OWNER_EMAIL.toLowerCase()),ownerHash:hash(server.env.OWNER_EMAIL.toLowerCase())};
    const delivery=manageReturnPublication(access,r.src.work_id,'delegate',{workspace_id:project.workspace_id,project_id:project.project_id,...r.delegate});
    if(options.loseAck)await assert.rejects(delivery,/delivery_acknowledgement_lost/);
    const result=options.loseAck?await r.resume():await delivery;
    assert(intercepted);assert.equal(result.status,expectedStatus,JSON.stringify(result));
    const revisions=(await ok(owner,route(r.dest.work_id,'history'))).revisions;
    assert.equal(revisions.some(rev=>(rev.files??[]).some(f=>f.name.startsWith('augnes-publication-'))),expectedStatus==='published');
    return r;
  }
  await race(async()=>{},{destinationFile:original},'published');
  const lost=await race(async()=>{},{loseAck:true},'published');
  assert.equal((await ok(owner,lost.publish+'delegate',lost.delegate)).status,'published');
  assert.equal((await ok(owner,route(lost.dest.work_id,'history'))).revisions.length,2);
  passed('a lost delivery acknowledgement remains unknown until the owner recovers the original publication once');
  await race(r=>ok(owner,route(r.dest.work_id,'continuation/revoke'),{grant_id:r.grant.id}));
  const replaced=await race(r=>ok(owner,r.publish+'delegate',{...r.delegate,fallback:null,expected_version:1,operation_id:randomUUID()}));
  assert.equal((await ok(owner,replaced.publish+'resume',{request:replaced.request,mandate_id:replaced.delegate.operation_id,version:1})).status,'superseded');
  await race(r=>share(r.dest,0,otherReader));
  async function changeHead(target){
    const current=(await ok(owner,route(target.work_id,'history'))).revisions.at(-1);
    const draft={definition:{...current.definition,goal:'Updated work'},notes:[],...(current.files?{files:current.files}:{})};
    const {ticket}=await ok(owner,route(target.work_id,'ticket'),{expected:headBinding(current),...draft});
    await ok(owner,route(target.work_id,'save'),{ticket,...draft});
  }
  await race(r=>changeHead(r.dest));
  await race(r=>changeHead(r.src));
  await race(async r=>{await server.db.prepare('UPDATE web_planning_return_publication SET expires=0 WHERE mandate_id=?').bind(r.delegate.operation_id).run();});
  await race(async r=>{await server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?')
    .bind(Buffer.alloc(original.bytes),r.src.work_id,original.digest).run();});
  await race(async r=>{await server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?')
    .bind(Buffer.alloc(original.bytes),r.dest.work_id,original.digest).run();},{destinationFile:original});
  passed('D1 refuses replaced mandates, changed heads or audience, revocation, expiry and conflicting source or deduplicated destination bytes');

  const future=await make({past:true,graceOffset:3500}), dir=await mkdtemp(path.join(tmpdir(),'augnes-publication-client-'));
  try{
    const setup=path.join(dir,'task.json'), mandate=path.join(dir,'mandate.json');
    await Promise.all([writeFile(setup,JSON.stringify({format:'augnes_web_file_task.v1',origin:server.origin,
      workspace_id:project.workspace_id,project_id:project.project_id,work_id:future.src.work_id})),writeFile(mandate,JSON.stringify(future.delegate))]);
    const before=await ok(owner,future.publish+'delegate',future.delegate);
    assert.equal(before.status,'pending');assert(Number.isFinite(Date.parse(before.next_check_at)));
    const cli=fileURLToPath(new URL('../apps/augnes_apps/scripts/file-exchange.mjs',import.meta.url));
    const {stdout}=await promisify(execFile)(process.execPath,[cli,setup,'publication-delegate',mandate,'--wait'],{
      env:{...process.env,AUGNES_WEB_ORIGIN:server.origin,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+server.env.LOCAL_SESSION},timeout:20000});
    const actual=JSON.parse(stdout);
    assert.equal(actual.status,'published',stdout);assert.equal(actual.record.source_kind,'original');
    assert(Date.parse(actual.record.recorded_at)>=Date.parse(before.next_check_at));
    assert.deepEqual(await future.resume(),actual);
  }finally{await rm(dir,{recursive:true,force:true});}
  passed('the foreground CLI resumes the pinned mandate at the declared grace boundary and emits the recipient file and original receipt');

  await server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?')
    .bind(Buffer.alloc(returned.bytes),a.dest.work_id,returned.digest).run();
  const unreadable=await a.resume();assert.equal(unreadable.status,'published_output_unavailable');
  assert.equal(unreadable.mandate_id,published.mandate_id);
  assert.equal((await ok(owner,route(a.dest.work_id,'history'))).revisions.length,2);
  passed('a damaged committed copy returns unavailable on authenticated reconciliation and is never republished');
}
