import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { canonicalBytes, headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { boundedDatabase } from '../apps/web_planning/src/store.ts';
import { bundleWebPlanning, webRoot } from './build-web-planning.mjs';
import { origin, projects, ownerFixture, openProject, plan, basis, offerFor, palmerResult } from './web-planning-agent-owner-fixture.mjs';
import { independent, collection, grant, feedback, op } from './web-planning-agent-research-fixture.mjs';

// This disposable recipient runs the production request, including its
// boundedDatabase. Count D1 calls and batch members underneath that guard.
// For one request only, expire the test credential between JS and the INSERT.
async function measuredWorker(root) {
  const entry=path.join(root,'review-meter.mjs');
  await writeFile(entry,`
    import worker from ${JSON.stringify(path.join(webRoot,'src/recipient-worker.ts'))};
    export default {async fetch(request,env) {
      const stats={calls:0,statements:0,read:0,written:0};
      const count=result=>{
        stats.statements++;
        stats.read+=result.meta.rows_read;
        stats.written+=result.meta.rows_written;
        return result;
      };
      const wrap=raw=>({
        raw,bind(...args){return wrap(raw.bind(...args));},
        async run(){stats.calls++;return count(await raw.run());},
        async all(){stats.calls++;return count(await raw.all());},
        async first(field){const row=(await this.all()).results[0];return row?(field?row[field]:row):null;},
      });
      const now=Date.now;
      const DB={
        prepare(sql){
          if(request.headers.has('x-fixture-expire') && sql.includes('INSERT INTO web_planning_agent_research')) {
            Date.now=()=>now()+600000;
            sql=sql.replaceAll("'now'","'now','+10 minutes'");
          }
          return wrap(env.DB.prepare(sql));
        },
        async batch(items){stats.calls++;return (await env.DB.batch(items.map(item=>item.raw))).map(count);},
      };
      try {
        const response=await worker.fetch(request,{...env,DB});
        const out=new Response(response.body,response);
        out.headers.set('x-fixture-cost',JSON.stringify(stats));
        return out;
      } finally {Date.now=now;}
    }};
  `);
  return (await bundleWebPlanning(entry,['workerd'])).code;
}

export async function checkOwnerReview(directory) {
  let sign;
  const fixture=await ownerFixture({directory,onIssuer:token=>{sign=token;}});
  const {server,enable,owner,agent,visit}=fixture;
  try {
    const db=()=>server.db;
    const budget=boundedDatabase(db());
    await budget.batch(Array.from({length:40},()=>budget.prepare('SELECT 1')));
    assert.throws(()=>budget.prepare('SELECT 1').first(),e=>e.status===503 && e.code==='operation_query_budget_exceeded');

    const pub=randomUUID(),scope='augnes:projects augnes:collaborate';
    const code=await measuredWorker(directory);
    const configure=(limits={})=>enable({BETA_AGENT_COLLABORATION:'public-text-v1'},
      {publications:[pub],max_participants:27,...limits},{},code);
    await configure();
    const writer=owner(independent,{scope});
    const first=await writer(projects,openProject('Private sign check'));
    const id=first.project.project_id, work=projects+'/'+id+'/works/'+first.saved.work_id;
    let head=first.saved;
    const revise=async()=>{head=(await writer(work,{...plan,expected:headBinding(head),request_key:randomUUID()})).saved;};
    for(let revision=2;revision<=132;revision++) await revise();
    assert.equal(head.revision,132);
    await writer(work+'/requests',{publication_id:pub,expected:headBinding(head),follows:null,
      summary:{project:'Palmer',title:'Sign check',purpose:'Review slopes',need:'Check direction',reason:'Pooling',
        evidence:'Published measurements',expected_return:'Text review',checking_use:'Compare estimates'},
      expires:Date.now()+7*86_400_000,confirm:'publish-selected-request'});
    const management=work+'/requests/'+pub, apply=collection+'/'+pub;
    await writer(management+'/intake',{operation_id:randomUUID(),expected_version:0,enabled:true});
    const brief=await visit('/public-requests/'+pub+'.json');
    const offer=i=>agent('agent_reg_Review'+i)(apply,offerFor(brief,'Compare signs.'),[200,409]);
    for(let i=0;i<24;i++) assert.equal(await offer(i),200);
    const last=await Promise.all([offer(24),offer(25)]);
    assert.deepEqual([...last].sort(),[200,409]);
    const applicant=agent('agent_reg_Review'+(24+last.indexOf(200)));
    const application=(await applicant(apply)).application.id;
    const route=management+'/research/'+application;
    const events=()=>db().prepare('SELECT count(*) AS n FROM web_planning_agent_research WHERE application_id=?').bind(application).first('n');
    const usage=()=>db().prepare('SELECT stored_bytes FROM web_planning_beta_inventory WHERE project_id=? AND inventory_bytes=stored_bytes').bind(id).first('stored_bytes');
    assert.equal(await db().prepare('SELECT count(*) AS n FROM web_planning_request_application WHERE publication_id=?').bind(pub).first('n'),25);
    await writer(route,grant(0,basis));
    const result=await palmerResult(visit,1);
    const thread=apply+'/research';
    const race=await Promise.all([applicant(thread,result,[200,409]),writer(route,op(1,'revoke',{message:'Stop.'}),[200,409])]);
    assert.deepEqual([...race].sort(),[200,409]);
    assert.equal(await events(),2);
    if(race[1]===200) {
      await applicant(thread,result,409);
      await writer(route,grant(2,basis));
      await applicant(thread,{...result,operation_id:randomUUID(),expected_version:3});
    }
    const submitted=await applicant(thread);
    const {version}=submitted, digest=submitted.events.at(-1).result_digest;
    const decision=feedback(version,digest,'adopt','Use the grouped comparison.');
    const measure=async(body,status=200,expire=false)=>{
      const headers={authorization:'Bearer '+sign({sub:independent,aud:origin+projects,scope}),
        'content-type':'application/json',...(expire?{'x-fixture-expire':'1'}:{})};
      const started=performance.now();
      const reply=await server.mf.dispatchFetch(origin+route,{method:'POST',headers,body:JSON.stringify(body)});
      const data=await reply.json();
      const stats=JSON.parse(reply.headers.get('x-fixture-cost'));
      assert.equal(reply.status,status,data.error);
      assert(stats.calls>0 && stats.statements>=stats.calls && stats.statements<=40 && stats.read>0);
      console.log(body.kind,status,stats,'ms',Math.round(performance.now()-started));
      return data;
    };
    const before=await usage();
    assert.deepEqual(await measure(decision,401,true),{error:'agent_token_invalid'});
    assert.equal(await events(),version);
    assert.equal(await usage(),before);

    // Withdrawal stops another allowance. It leaves a submitted result
    // reviewable and does not invalidate the winning judgment.
    const [reviewed,repeat]=await Promise.all([measure(decision),writer(route,decision),
      applicant(apply+'/withdraw',{application_id:application})]);
    assert.deepEqual(reviewed.events,repeat.events);
    assert.equal(await events(),version+1);
    assert.equal(await usage(),before+canonicalBytes(decision));
    const settled=await writer(route);
    assert(!settled.actions.includes('allow'));
    assert.deepEqual(await writer(route,decision),settled);
    assert.equal((await writer(route,{...decision,reason:'Different.'},409)).error,'altered_replay');
    await writer(route,{...decision,operation_id:randomUUID()},409);
    await revise();
    const use=op(version+1,'record_use',{target:reference(head),result_digest:digest,message:'Used the estimates.'});
    await revise();
    await writer(route,use,409);
    const actual={...use,operation_id:randomUUID(),target:reference(head)};
    const stored=await usage(), full=stored+canonicalBytes(actual);
    const storage=n=>db().prepare("UPDATE web_planning_beta_policy SET storage_bytes=? WHERE profile='free'").bind(n).run();
    await storage(full-1);
    await writer(route,actual,409);
    assert.equal(await usage(),stored);
    assert.equal(await events(),version+1);
    await storage(full);
    const calls=()=>db().prepare("SELECT sum(calls) AS n FROM web_planning_agent_connection WHERE call_day=date('now')").first('n');
    const limit=await calls()+1;
    await configure({daily_calls:limit,daily_calls_per_participant:limit});
    const saved=await measure(actual);
    assert.equal(await calls(),limit);
    assert.equal(await usage(),full);
    assert.equal((await writer(route,actual,429)).error,'agent_call_limit');
    await configure();
    assert.deepEqual(await writer(route),saved);
    assert.deepEqual(await writer(route,actual),saved);
    assert.deepEqual(saved.actions,[]);
    assert.equal(await events(),version+2);
    assert.equal(await usage(),full);
    const credit=await applicant(thread);
    assert.equal(credit.result_attribution.participant_id,submitted.subject.participant_id);
    assert.equal(credit.events.at(-1).target,undefined);
    assert(!JSON.stringify(credit).includes(id));
    fixture.check();
    console.log('134 revisions. Last offer, competing revoke, expiry, concurrent review and withdrawal, final byte and call, replay and attribution confirmed.');
  } finally {await server.close();}
}
