import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { headBinding, hash } from '../apps/web_planning/src/contract.ts';
import { credentialAnchor } from '../apps/web_planning/src/agent-control.ts';
import { agentApplicantKey } from '../apps/web_planning/src/agent-offer-policy.ts';
import { agentProjectPolicy } from '../apps/web_planning/src/agent-project-policy.ts';
import { checkAgentConnection, resolveAgentConnection } from '../apps/web_planning/src/agent-connection.ts';
import { projectRequest } from '../apps/web_planning/src/agent-projects.ts';
import { submitApplication } from '../apps/web_planning/src/request-applications.ts';
import { origin, issuer, projects, ownerFixture, openProject, plan, offerFor, basis, advanceOwnerClock } from './web-planning-agent-owner-fixture.mjs';
import { independent, successor, collection, grant } from './web-planning-agent-research-fixture.mjs';
import { inspectAgentCustody } from './web-planning-agent-custody.mjs';

const control='/api/agent-connections';
const management={aud:origin+control,scope:'augnes:manage-connection'};

// Hold an internal version snapshot across an ordinary, completed maintenance
// change. No test headers, second bearer or clock switch in the product.
export async function checkSessions(root) {
  const fixture=await ownerFixture(root);
  const {server,enable,agent,visit,owner,palmer}=fixture;
  try {
    await enable();
    const first=await owner()(projects,openProject('Long-lived project'));
    const other=await owner(successor)(projects,openProject('Unrelated study'));
    const project=first.project.project_id, route=projects+'/'+project;
    const work=first.saved.work_id;
    const edit={...plan,expected:headBinding(first.saved),request_key:randomUUID()};
    const submission=offerFor(await visit('/public-requests/'+palmer.id+'.json'),'Check the pooled sign.');
    const account={workspace_id:first.project.workspace_id,participant_id:first.subject.participant_id};
    const snapshot=(expected_version,suspended=[])=>inspectAgentCustody(server.db,{...account,expected_version},suspended);
    const standby='agent_reg_Reserve', replacement='agent_reg_NewOwnerKey';
    const change=(action,registration_id,expected_version)=>({action,registration_id,expected_version,
      operation_id:randomUUID(),participant_id:account.participant_id});
    const window=(c,suspended=[],script)=>enable({BETA_AGENT_CONTROL:JSON.stringify(c)},{suspended},{},script);
    const send=(c,confirm,sub,status=200,clock={})=>agent(sub,{...management,...clock})(
      control,{...c,issuer,confirm},status);
    const enroll=change('enroll',standby,0);
    // An unapproved report cannot start maintenance or change ordinary access.
    await send(enroll,'authorize',successor,404);
    assert.deepEqual((await owner()(route)).head,first.saved);
    await window(enroll);
    await send(enroll,'authorize',independent);
    await send(enroll,'accept',standby);
    await enable();
    const env=async()=>({...await server.mf.getBindings(),DB:server.db});
    const initial=await env();
    const login=agentApplicantKey(issuer,independent);
    const anchor=await credentialAnchor(server.db,account.workspace_id,login);
    const policy=agentProjectPolicy(initial);
    assert(policy);
    const expiry=Date.now()+60_000;
    const before=await resolveAgentConnection(initial,anchor,expiry,{intake:policy.intake},true);
    await checkAgentConnection(initial,before);
    const rotate=change('replace',replacement,1);
    await window(rotate);
    await send(rotate,'authorize',independent);
    const suspended=[independent,standby];
    const baseline=await snapshot(1,suspended);
    assert.equal(baseline.coverage,'covered');
    assert.equal(baseline.checkpoint.unconfirmed,1);
    assert.equal((await snapshot(1,[independent])).coverage,'incomplete');
    await assert.rejects(snapshot(0,suspended),/changed control version/);
    assert(!JSON.stringify(baseline).includes('agent_reg_'));
    // A pending pair and even the enrolled standby stay unusable on hold.
    await window(rotate,suspended);
    await send(rotate,'accept',replacement,403);
    const recovery=change('recover',standby,1);
    await window(recovery,suspended);
    await send(recovery,'recover',standby,404);
    await enable({},{suspended});
    for (const sub of suspended) {
      assert.deepEqual(await owner(sub)(route,undefined,403),{error:'agent_not_admitted'});
      await agent(sub)(collection,undefined,403);
    }
    assert.deepEqual((await owner(successor)(projects+'/'+other.project.project_id)).head,other.saved);
    await owner(successor)(route,undefined,404);
    assert.deepEqual(await snapshot(1,suspended),baseline);

    // Resolution is a fresh two-party decision, never the report or an
    // operator assignment. Leave the earlier unconfirmed intent intact.
    const fresh=change('replace',replacement,1);
    await window(fresh);
    await send(fresh,'authorize',independent);
    await send(fresh,'accept',replacement);
    await enable();
    const current=await env();
    const retained=await snapshot(2);
    assert.equal(retained.checkpoint.calls,baseline.checkpoint.calls);
    await assert.rejects(checkAgentConnection(current,before),{code:'agent_not_admitted'});
    await assert.rejects(resolveAgentConnection(current,anchor,expiry,{intake:policy.intake},true),{code:'agent_not_admitted'});
    await assert.rejects(projectRequest(current,{...before,policy},[project,'works',work],
      new URL(origin+route),edit,true,true),{code:'refresh_required'});
    await assert.rejects(submitApplication({env:current,DB:server.db,login,principalHash:hash(login),
      publicationId:palmer.id,agent:before},submission),{code:'application_unavailable'});
    assert.deepEqual(await snapshot(2),retained);
    await owner()(route,undefined,403);
    assert.deepEqual((await owner(replacement)(route)).head,first.saved);
    assert.equal((await agent(replacement)(palmer.endpoint)).application,null);
    await agent(replacement)(palmer.endpoint,submission);
    const saved=await owner(replacement)(route+'/works/'+work,edit);
    assert.equal(saved.saved.revision,2);
    const paid=await snapshot(2);
    assert.equal(paid.checkpoint.calls,retained.checkpoint.calls+4);
    assert.equal(paid.checkpoint.offers,1);

    await palmer.owner(submission.operation_id,grant(0,basis));
    const research=palmer.endpoint+'/research';
    const pending=await agent(replacement)(research);
    assert.deepEqual(pending.actions,['submit_result']);
    // The time change is confined to this synthetic Worker and its database.
    const {clock,code}=await advanceOwnerClock(root,server,180);
    await enable({},{},{},code);
    await owner(replacement)(route,undefined,401);
    const delayed=change('recover',standby,2);
    await window(delayed,[],code);
    await send(delayed,'recover',standby,401);
    assert.equal((await send(delayed,'recover',standby,200,clock)).version,3);
    await enable({},{},{},code);
    await owner(replacement,clock)(route,undefined,403);
    await owner(independent,clock)(route,undefined,403);
    const resumed=await owner(standby,clock)(route);
    assert.equal(resumed.subject.participant_id,account.participant_id);
    assert.deepEqual(resumed.head,saved.saved);
    const old=await agent(standby,clock)(palmer.endpoint);
    assert.equal(old.application.status,'expired');
    const ended=await agent(standby,clock)(research);
    assert.deepEqual(ended.events,pending.events);
    assert.deepEqual(ended.actions,[]);
    const late=await snapshot(3);
    assert.equal(late.checkpoint.standby,false);
    assert.equal(late.checkpoint.offers,1);
    assert.equal(late.checkpoint.calls,3);
    assert.notEqual(late.checkpoint.call_day,paid.checkpoint.call_day);
    assert.equal((await server.db.prepare('SELECT count(*) AS n FROM web_planning_agent_connection').first()).n,2);
    fixture.check();
    console.log('Dispute hold, unconfirmed intent, isolated second owner, generation-bound writes and response, same-day meter, permission expiry and +180 day recovery passed.');
  } finally {await server.close();}
}
