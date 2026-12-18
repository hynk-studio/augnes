import assert from 'node:assert/strict';
import path from 'node:path';
import { checkOwnerReview } from './web-planning-agent-review-checks.mjs';
import { randomUUID } from 'node:crypto';
import { researchFixture, independent, successor, collection, op, grant, feedback } from './web-planning-agent-research-fixture.mjs';
import { advanceOwnerClock, ownerFixture, openProject, projects, offerFor } from './web-planning-agent-owner-fixture.mjs';
import { headBinding, reference, selectedWorkSourceInput } from '../apps/web_planning/src/contract.ts';
import { researchPresets } from '../apps/web_planning/src/agent-research-contract.ts';
import { reviewDroughtSentences } from '../apps/web_planning/src/news-watch-drought.ts';
import { sha256 } from '../apps/web_planning/src/agentic-review-data.mjs';

const root=process.env.AUGNES_CANONICAL_TEMP_ROOT;
const fixture=await ownerFixture(root);
const {server,enable,visit,owner,agent}=fixture;
const day=86_400_000;
const scope='augnes:projects augnes:collaborate';
const options={BETA_AGENT_COLLABORATION:'public-text-v1'};
const [,early,later]=researchPresets().map(p=>p.basis);
const claims=reviewDroughtSentences().claims;
const [current,fixed,missing]=claims;
const facts=current.evidence.map((e,i)=>({id:'area-'+i,result:e.edition+' '+e.locator+' '+e.value+' '+e.unit}));
const question='How much of CONUS had D1 or worse drought in the named edition?';
const study={purpose:'Independently check drought area.',question,evidence:{source:early.source_url,text:'A cumulative area table.'},
  judgment:'Check the time reference.',uncertainty:'Population exposure is unavailable.',
  success_criterion:'Reconcile cumulative and separate classes.',next_action:'Ask another reader to check the table.'};
const summary={project:'Drought observations',title:'Review of dated observations',purpose:'Check a drought brief.',
  need:question,reason:'A time reference may be ambiguous.',evidence:'News Watch publishes two U.S. Drought Monitor tables.',
  expected_return:'Text review with dated measurements.',checking_use:'I will compare the two editions before updating my work.'};
const result=(newEdition=false)=>{
  const {study,revision,sha256}=newEdition?later:early;
  return op(1,'result',{category:'analysis',publication_consent:false,successor_consent:false,
    review:{format:'augnes_evidence_review.v1',study,method:'drought_area',source:{revision,sha256},
      unit:'percent of CONUS area',reviewer:null,evidence:newEdition?facts:facts.slice(0,1),
      claims:newEdition?[current,fixed].map(({id,before,after},i)=>({id,before,after,
        disposition:before===after?'retain':'revise',evidence_ids:i===0?['area-0','area-1']:['area-0']}))
        :[{id:current.id,before:current.before,after:current.before,disposition:'retain',evidence_ids:['area-0']}],
      next_question:'Has the map changed?',recheck_when:'Revisit after the next edition.'},
    verification:'Compared the dated cumulative class and separate classes.',uncertainty:missing.reason});
};
const now=Date.now();
const request=(head,follows=null,at=now)=>({publication_id:randomUUID(),expected:headBinding(head),summary,
  expires:at+14*day,follows,confirm:'publish-selected-request'});
const listing=(revision,pub)=>({revision,confirm:pub?'publish-selected-listing':'remove-listing',
  listing:pub?{name:summary.project,purpose:summary.purpose,keywords:'area methods',result_url:null,publication_id:pub}:null});
const intake=(expected_version,enabled)=>({expected_version,operation_id:randomUUID(),enabled});
const blockedText=(response,field)=>{
  assert.deepEqual(Object.keys(response).sort(),['error','field','hint']);
  assert.equal(response.error,'public_material_not_publishable');
  assert.equal(response.field,field);
  assert.equal(typeof response.hint,'string');
  assert(response.hint.length>0);
  assert.doesNotMatch(JSON.stringify(response),/hidden@example|news-watch|drought\.json|private-reminder/);
};
const pathInProse='Check the public tables at /news-watch/drought.json';
const scan='/explore.json?open=1&q=Drought+observations';
const read=async()=> (await visit(scan)).directory.projects;
const counts=()=>server.db.prepare(`SELECT (SELECT count(*) FROM web_planning_agent_connection) AS participants,
  (SELECT count(*) FROM web_planning_agent_owner) AS owners,
  (SELECT count(*) FROM web_planning_participation) AS grants,
  (SELECT count(*) FROM web_planning_request_application) AS offers,
  (SELECT count(*) FROM web_planning_agent_research) AS events`).first();

try {
  const source=await visit((await visit('/public-entry.json')).news_watch.archived_comparison_url);
  for (const item of source.comparison.evidence) assert.equal(await sha256(Buffer.from(item.csv)),item.sha256);
  assert.equal(source.comparison.change.value,-3.77);
  await enable({},{publications:[]});
  const a=owner(independent,{scope}),b=owner(successor,{scope});
  const first=await a(projects,{...openProject('PRIVATE desk A'),...study});
  const second=await b(projects,openProject('PRIVATE lab B'));
  const project=projects+'/'+first.project.project_id, other=projects+'/'+second.project.project_id;
  const work=project+'/works/'+first.saved.work_id, rounds=work+'/requests';
  const directory=project+'/listing';
  const auth=first.subject.participant_id, contributor=second.subject.participant_id;
  assert.notEqual(auth,contributor);
  const proposed=request(first.saved), pub=proposed.publication_id;
  const management=rounds+'/'+pub, apply=collection+'/'+pub, research=apply+'/research';
  const profile='/assistant-connections.json?authority=independent_project_owner&need=publish_request&need=review_contribution';
  assert.deepEqual((await visit(profile)).profiles,[]);
  await a(rounds,proposed,404);
  await enable(options,{publications:[]});
  const [route]=(await visit(profile)).profiles;
  assert.equal(route.scope_by_operation.publish_request,scope);
  assert.equal(route.client_evidence,'unobserved');
  assert.equal((await visit('/assistant-connections.json?need=submit_offer')).profiles.length,1);
  await owner()(rounds,proposed,403);
  await b(rounds,proposed,404);
  const invalid=await a(rounds,{...proposed,confirm:''},422);
  assert.deepEqual(Object.keys(invalid),['error']);
  await a(rounds,{...proposed,grant_id:randomUUID()},422);
  blockedText(await a(rounds,{...proposed,summary:{...summary,evidence:'Email hidden@example.test'}},422),'summary.evidence');
  blockedText(await a(rounds,{...proposed,summary:{...summary,need:pathInProse}},422),'summary.need');
  await a(rounds,{...proposed,follows:randomUUID()},409);
  assert.deepEqual((await a(rounds)).publications,[]);
  const issued=await a(rounds,proposed);
  assert.equal(issued.id,pub);
  assert.deepEqual(await a(rounds,proposed),issued);
  await a(rounds,{...proposed,publication_id:randomUUID()},409);
  await a(rounds,request(first.saved,pub),409);
  assert.equal((await a(rounds)).publications[0].follows,null);
  const direct='/public-requests/'+pub;
  assert.equal((await visit(direct+'.json')).intake,undefined);
  assert.deepEqual(await read(),[]);
  const unsafe=listing(0,pub);
  unsafe.listing.purpose=pathInProse;
  blockedText(await a(directory,unsafe,422),'listing.purpose');
  const listed=await a(directory,listing(0,pub));
  assert.deepEqual(await read(),[]);
  await a(management+'/intake',intake(0,true));
  const [card]=await read();
  assert.equal(card.open_question,question);
  const brief=await visit(card.request_json_url);
  const page=await visit(card.request_url);
  const publicProject=await visit(card.project_json_url);
  assert.equal(publicProject.open_request.intake.sign_in,'registered_agent');
  assert.deepEqual(publicProject.open_request.intake,brief.intake);
  assert.equal(brief.project.project_url,card.project_url);
  assert.deepEqual(brief.project.return_routes,publicProject.open_request.return_routes);
  assert(!brief.project.return_routes.applicant);
  assert.equal(brief.project.return_routes.agent.research_url,brief.intake.agent.research.url);
  assert.equal(brief.project.return_routes.agent.private_file_access,false);
  assert.equal(brief.schema,'augnes.public-request.v3');
  assert.equal(brief.issuer.authentication,'registered_agent');
  assert.equal((await fixture.emailApplication(pub)).status,404);
  assert.equal((await fixture.emailApplication(fixture.palmer.id)).status,200);
  assert.equal(brief.intake.sign_in,'registered_agent');
  assert.equal(brief.intake.agent.first_connection,false);
  assert(page.includes(question) && page.includes('text review'));
  assert(page.includes('open to existing participants'));
  for(const text of [page,JSON.stringify(brief),JSON.stringify(card),JSON.stringify(publicProject),await visit(card.project_url)]) {
    for(const hidden of ['PRIVATE desk A',study.judgment,auth,independent,'/apply/',first.project.project_id,'verified email'])
      assert(!text.includes(hidden),hidden);
  }
  const offer=offerFor(brief,'Check the December 1 area measurement.');
  await agent('agent_reg_Unbound')(apply,offer,403);
  assert.equal((await agent()(apply)).available,false);
  await agent()(apply,offer,409);
  const reader=agent(successor);
  const {sql:researchMeter}=await server.db.prepare(
    "SELECT sql FROM sqlite_master WHERE type='trigger' AND name='web_planning_agent_research_meter'").first();
  await server.db.prepare('DROP TRIGGER web_planning_agent_research_meter').run();
  assert.equal((await visit(direct+'.json')).intake,undefined);
  assert.deepEqual(await read(),[]);
  assert.deepEqual((await visit(profile)).profiles,[]);
  const unmetered=await reader(apply);
  assert.equal(unmetered.available,false);
  assert.equal(unmetered.publication_fingerprint,null);
  await reader(apply,offer,409);
  await server.db.prepare(researchMeter).run();
  assert((await reader(apply)).available);
  const {sql:offerIndex}=await server.db.prepare(
    "SELECT sql FROM sqlite_master WHERE name='web_planning_application_history'").first();
  await server.db.prepare('DROP INDEX web_planning_application_history').run();
  assert.deepEqual(await read(),[]);
  assert.equal((await visit(direct+'.json')).intake,undefined);
  await server.db.prepare(offerIndex).run();
  assert.equal((await read())[0].open_question,question);
  const nonselected=await visit('/public-requests/'+fixture.palmer.id+'.json');
  await reader(fixture.palmer.endpoint,offerFor(nonselected,'This call has separate intake.'),403);
  const submitted=await reader(apply,offer);
  assert.equal(submitted.subject.participant_id,contributor);
  assert.deepEqual(await reader(apply,offer),submitted);
  await reader(apply,{...offer,operation_id:randomUUID()},409);
  const application=offer.operation_id, review=management+'/research/'+application;
  const inbox=await a(management);
  assert.equal(inbox.applications[0].applicant,successor);
  assert(inbox.applications[0].expires<=Date.now()+7*day);
  await a(management+'/interest',{application_id:application});
  const firstResult={...result(),successor_consent:true};
  await reader(research,firstResult,409);
  await b(review,grant(0,early),404);
  await enable({BETA_AGENT_COLLABORATION:'closing'},{publications:[]});
  assert.deepEqual(await read(),[]);
  assert.equal((await visit(direct+'.json')).intake,undefined);
  assert.deepEqual((await visit(profile)).profiles,[]);
  await a(review,grant(0,early),403);
  assert.deepEqual((await a(review)).actions,[]);
  assert.equal((await reader(apply)).application.id,application);
  await a(management+'/intake',intake(1,false));
  await a(management+'/intake',intake(2,true),403);
  await enable(options,{publications:[]});
  await a(management+'/intake',intake(2,true));
  assert.deepEqual((await a(review)).actions,['allow']);
  const ask=grant(0,early);
  blockedText(await a(review,{...ask,message:pathInProse},422),'message');
  assert.deepEqual((await a(review)).events,[]);
  await a(review,ask);
  await a(management+'/approve',{application_id:application},404);
  await reader(research,result(true),409);
  await enable(options,{publications:[]},{mode:'read_only'});
  const readOnly=await a(review);
  assert.equal(readOnly.events[0].kind,'allow');
  assert.deepEqual(readOnly.actions,[]);
  // The project owner's write setting cannot remove the contributor's
  // ability to withdraw. A read-only registration policy does remove it.
  assert((await reader(collection)).items[0].actions.includes('withdraw_offer'));
  await enable(options,{publications:[],mode:'read_only'});
  const frozen=(await reader(collection)).items[0];
  assert(!frozen.actions.includes('withdraw_offer'));
  assert.equal(frozen.withdrawal,undefined);
  await reader(apply+'/withdraw',{application_id:application},403);
  await enable(options,{publications:[]},{mode:'read_only'});
  assert.deepEqual((await reader(research)).actions,[]);
  await a(review,op(1,'revoke',{message:'Stop here.'}),403);
  await enable({BETA_AGENT_COLLABORATION:'closing'},{publications:[]});
  assert.deepEqual((await a(review)).actions,['revoke']);
  assert.deepEqual((await reader(research)).actions,[]);
  await enable(options,{publications:[]});
  blockedText(await reader(research,{...firstResult,verification:pathInProse},422),'verification');
  const unsafeReview=structuredClone(firstResult);
  unsafeReview.review.evidence.push({id:'private-reminder',result:pathInProse});
  blockedText(await reader(research,unsafeReview,422),'review.evidence[1].result');
  assert.equal((await reader(research)).events.length,1);
  const firstReview=await reader(research,firstResult);
  const digest=firstReview.events[1].result_digest;
  assert.equal(firstReview.result_attribution.participant_id,contributor);
  // Only an explicitly selected publication can allocate a new connection.
  // The successor gets this consented analysis after a separate permission.
  const third='agent_reg_SeparateSuccessor';
  await enable(options,{publications:[pub]});
  const available=await visit(direct+'.json');
  assert.equal(available.intake.agent.first_connection,true);
  const c=agent(third);
  const successorOffer=offerFor(available,'Independently reassess one permitted result.');
  const fresh=await c(apply,successorOffer);
  assert.notEqual(fresh.subject.participant_id,contributor);
  const otherReview=management+'/research/'+successorOffer.operation_id;
  assert.equal((await c(research)).predecessor,null);
  assert.deepEqual((await c(research)).events,[]);
  await a(otherReview,grant(0,early,digest));
  const context=await c(research);
  assert.equal(context.predecessor.result_digest,digest);
  for (const privateItem of [contributor,successor,offer.offer,second.project.project_id])
    assert(!JSON.stringify(context).includes(privateItem));
  const counter={...result(),category:'rebuttal',uncertainty:'A single edition cannot justify an undated sentence.'};
  const independentReview=await c(research,counter);
  assert.equal(independentReview.result_attribution.participant_id,fresh.subject.participant_id);
  assert.equal(independentReview.events[1].predecessor,digest);
  assert.equal((await reader(research)).events[1].result_digest,digest);
  await a(otherReview,feedback(2,independentReview.events[1].result_digest,'hold','Check the second edition first.'));
  assert.equal((await c(research)).events.at(-1).disposition,'hold');
  await owner(third)(project,undefined,404);
  await enable(options,{publications:[]});
  const partial=feedback(2,digest,'partial','Keep the measured area with its date. Revisit the present tense.');
  await a(review,partial);
  assert.deepEqual((await a(project)).head,first.saved);
  const used=await a(work,{...study,request_key:randomUUID(),expected:headBinding(first.saved),
    judgment:'The December 1 cumulative area was 37.83 percent.',next_action:'Compare a new observation.'});
  const usage=op(3,'record_use',{result_digest:digest,target:reference(used.saved),message:'Used the dated comparison.'});
  await a(review,usage);
  const old=await reader(research);
  assert.equal(old.events.at(-1).kind,'record_use');
  const outstanding=(await reader(collection)).items[0];
  assert.equal(outstanding.source_current,false);
  assert.equal(outstanding.invalidated_at,null);
  assert(outstanding.actions.includes('withdraw_offer'));
  assert.deepEqual(outstanding.withdrawal,{method:'POST',url:outstanding.status_url+'/withdraw',body:{application_id:application}});
  assert(!JSON.stringify(old).includes(used.saved.fingerprint));
  assert.equal(old.events[2].reason,partial.reason);
  assert.deepEqual((await b(other)).head,second.saved);
  await reader(research,{...firstResult,operation_id:randomUUID(),expected_version:4},409);
  await a(directory,listing(listed.revision,null));
  const archive=(actor,archived,version,status)=>actor(project+'/archive',{archived,expected_version:version},status);
  const blocked=await archive(a,true,(await a(projects)).projects[0].lifecycle_version,409);
  assert(blocked.blockers.includes('application'));
  console.log('Two private owners. Public selected text, no file grant, offer, permission, partial judgment and separately saved use passed.');

  const {code,clock}=await advanceOwnerClock(root,server);
  await enable(options,{publications:[]},{},code);
  const nextOwner=owner(independent,{scope,...clock}), returning=agent(successor,clock);
  assert.equal((await visit(direct+'.json')).status,'expired');
  const expired=await returning(apply);
  assert.equal(expired.application.status,'expired');
  assert.deepEqual((await returning(research)).events,old.events);
  assert(!(await nextOwner(review)).actions.includes('allow'));
  const changed=op(4,'recheck',{result_digest:digest,change:'source_changed',basis:later,
    message:'Revisit the current phrasing with the December 8 observation.'});
  await nextOwner(review,changed);
  const follow=request(used.saved,pub,Date.now()+31*day);
  const followId=follow.publication_id, followRoute=rounds+'/'+followId;
  await nextOwner(rounds,follow);
  await nextOwner(rounds,{...follow,publication_id:randomUUID()},409);
  await nextOwner(followRoute+'/intake',intake(0,true));
  const card2=await nextOwner(directory,listing(listed.revision+1,followId));
  const [prior]=(await returning(collection)).items;
  assert(prior.actions.includes('inspect_follow_up'));
  assert(!prior.actions.includes('withdraw_offer'));
  assert.equal(prior.withdrawal,undefined);
  assert.equal(prior.research.last_change,'source_changed');
  const detail=await returning(prior.research.url);
  assert.deepEqual(detail.follow_up,prior.research.follow_up);
  assert.equal(detail.follow_up.publication_id,followId);
  assert.equal(detail.events[2].reason,partial.reason);
  assert.equal(detail.events[1].result_digest,digest);
  assert.equal(detail.events[4].basis.sha256,later.sha256);
  assert(!detail.actions.includes('submit_result'));
  const newBrief=await visit(detail.follow_up.request_json_url);
  assert(!JSON.stringify(newBrief).includes(pub));
  assert(!JSON.stringify(newBrief).includes(partial.reason));
  const task=collection+'/'+followId, update=offerFor(newBrief,'Recheck with the new map.');
  const version2=await returning(task,update);
  assert.equal(version2.offer_attribution.participant_id,contributor);
  const secondReview=followRoute+'/research/'+update.operation_id;
  await returning(task+'/research',result(true),409);
  await nextOwner(secondReview,grant(0,later));
  await returning(task+'/research',result(),409);
  const changedResult=result(true);
  const next=await returning(task+'/research',changedResult);
  assert.deepEqual(await returning(task+'/research',changedResult),next);
  const newer=next.events[1], newDigest=newer.result_digest;
  assert.deepEqual(newer.review.claims.map(c=>c.disposition),['revise','retain']);
  await nextOwner(secondReview,feedback(2,newDigest,'adopt','Keep both dated comparisons.'));
  const revised=await nextOwner(work,{...study,expected:headBinding(used.saved),request_key:randomUUID(),
    evidence:{source:later.source_url,text:'D1 or higher declined from 37.83 to 34.06 percent.'},
    judgment:'The December 8 observation changes the current claim by 3.77 percentage points.',
    next_action:'Monitor the next map.'});
  await nextOwner(secondReview,op(3,'record_use',{result_digest:newDigest,target:reference(revised.saved),
    message:'Applied to the dated text.'}));
  const currentProject=await nextOwner(project);
  assert.deepEqual(currentProject.original,first.saved);
  assert.deepEqual(currentProject.head,revised.saved);
  assert.equal((await returning(collection)).items.length,2);
  assert.equal((await returning(research)).follow_up,undefined);
  assert.equal((await returning(task+'/research')).events[2].disposition,'adopt');
  assert.deepEqual((await owner(successor,clock)(other)).head,second.saved);
  const currentItem=(await returning(collection)).items.find(item=>item.id===update.operation_id);
  assert(currentItem.actions.includes('withdraw_offer'));
  const {url:withdrawUrl,body:withdrawBody}=currentItem.withdrawal;
  assert.equal(withdrawUrl,currentItem.status_url+'/withdraw');
  assert.deepEqual(withdrawBody,{application_id:update.operation_id});
  const withdrawPath=new URL(withdrawUrl).pathname;
  assert.equal(withdrawPath,task+'/withdraw');
  const withdrawn=await returning(withdrawPath,withdrawBody);
  assert.deepEqual(await returning(withdrawPath,withdrawBody),withdrawn);
  const withdrawnItem=(await returning(collection)).items.find(item=>item.id===update.operation_id);
  assert(!withdrawnItem.actions.includes('withdraw_offer'));
  assert.equal(withdrawnItem.withdrawal,undefined);
  assert.equal(currentItem.invalidated_at,null);
  assert(Number.isFinite(Date.parse(withdrawnItem.invalidated_at)));
  assert.equal(withdrawnItem.research.disposition,'adopt');
  await nextOwner(followRoute+'/intake',intake(1,false));
  await nextOwner(followRoute+'/withdraw',{confirm:'withdraw-request'});
  await nextOwner(directory,listing(card2.revision,null));
  const version=(await nextOwner(projects)).projects[0].lifecycle_version;
  const ended=await archive(nextOwner,true,version);
  assert(ended.archived);
  const recovered=await archive(nextOwner,false,ended.lifecycle_version);
  assert(!recovered.archived);
  assert.deepEqual((await nextOwner(project)).head,revised.saved);
  const finished=await archive(nextOwner,true,recovered.lifecycle_version);
  assert(finished.archived);
  assert.deepEqual((await nextOwner(work+'/export')).revisions,[first.saved,used.saved,revised.saved]);
  assert.deepEqual(await counts(),{participants:3,owners:2,grants:0,offers:3,events:12});
  assert.equal((await server.db.prepare('SELECT count(*) AS n FROM web_planning_beta_inventory WHERE stored_bytes<>inventory_bytes').first()).n,0);
  console.log('Simulated +31 days, Dec 1 and Dec 8 evidence, 37.83 to 34.06 percent. Expiry, linked round, independent authorization, adoption and original attribution retained.');
  console.log('Unlisted, closed and archived, resumed, archived again and exported unchanged revisions.',await counts());
  // Use a separate project for retention limits. Concurrent follow-ups
  // cannot fork a round or restore intake after consuming its final close.
  const probe=await nextOwner(projects,openProject('Round limits'));
  const url=projects+'/'+probe.project.project_id+'/works/'+probe.saved.work_id+'/requests';
  assert.deepEqual((await nextOwner(url)).limits,{requests:12,intakeEvents:20});
  const nextRound=previous=>request(probe.saved,previous,Date.now()+31*day);
  const firstCall=nextRound(null);
  await nextOwner(url,firstCall);
  const toggle=url+'/'+firstCall.publication_id+'/intake';
  for(let i=0;i<19;i++) await nextOwner(toggle,intake(i,i%2===0));
  await nextOwner(toggle,intake(19,true),409);
  await nextOwner(toggle,intake(19,false));
  await nextOwner(toggle,intake(20,true),409);
  const close=pub=>nextOwner(url+'/'+pub+'/withdraw',{confirm:'withdraw-request'});
  await close(firstCall.publication_id);
  const competing=[nextRound(firstCall.publication_id),nextRound(firstCall.publication_id)];
  const race=await Promise.all(competing.map(call=>nextOwner(url,call,[200,409])));
  assert.deepEqual([...race].sort(),[200,409]);
  let previous=competing[race.indexOf(200)].publication_id;
  await close(previous);
  for(let i=2;i<12;i++){
    const p=nextRound(previous);
    await nextOwner(url,p);
    previous=p.publication_id;
    await close(previous);
  }
  await nextOwner(url,nextRound(previous),409);
  const page1=await nextOwner(url),page2=await nextOwner(url+'?cursor='+page1.next);
  assert.equal(page1.publications.length,10);
  assert.equal(page2.publications.length,2);
  assert.equal(page2.next,null);
  console.log('Separate capacity fixture retained 12 closed rounds, one concurrent winner and 20 intake events.');
  // The scoped review has ended. Start separate work using only the
  // published observation. The prior analysis stays in its original thread.
  assert.equal((await agent(third,clock)(research)).predecessor,null);
  const credited=(await returning(research)).events[1];
  assert.equal(credited.result_digest,digest);
  assert.equal(credited.successor_consent,true);
  assert.equal(credited.publication_consent,false);
  const successorOwner=owner(third,clock);
  const separate=await successorOwner(projects,{...openProject('Independent observation'),...study,
    evidence:{text:facts[0].result,source:early.source_url}});
  assert.equal(separate.subject.participant_id,fresh.subject.participant_id);
  assert.notEqual(separate.project.project_id,first.project.project_id);
  assert.deepEqual(separate.saved.sources.map(selectedWorkSourceInput).filter(n=>n.provenance==='imported_unverified'),
    [{label:'Unclassified / needs review',text:facts[0].result,source:early.source_url,
      provenance:'imported_unverified',observed_at:null}]);
  for (const privateValue of [digest,contributor,offer.offer,first.project.project_id,first.saved.fingerprint])
    assert(!JSON.stringify(separate.saved).includes(privateValue));
  await successorOwner(project,undefined,404);
  await nextOwner(projects+'/'+separate.project.project_id,undefined,404);
  assert.equal((await returning(research)).result_attribution.participant_id,contributor);
  console.log('Separate project from a public observation after permission expiry. Original attribution and sharing choices retained.');
  fixture.check();
} finally { await server.close(); }

// The original named request performs a live grant check. Its first
// direct offer and final identity check must share the same query budget.
const named=await researchFixture(path.join(root,'named'));
try {
  const publication=await named.publishNamed();
  await named.limited();
  const brief=await named.visit('/public-requests/'+publication.id+'.json');
  assert.equal(brief.schema,'augnes.public-request.v1');
  assert.equal(brief.intake.agent.first_connection,true);
  const offered=offerFor(brief,'Check pooled and separate estimates.');
  const send=()=>named.agent()(publication.endpoint,offered);
  const accepted=await send();
  assert.equal(accepted.application.id,offered.operation_id);
  assert.deepEqual(await send(),accepted);
  assert.equal((await named.agent()(publication.endpoint)).application.id,offered.operation_id);
  assert.equal((await named.server.db.prepare('SELECT count(*) AS n FROM web_planning_request_application').first()).n,1);
  named.check();
  console.log('First limited v1 offer, grant check, replay and readback within one request budget each.');
} finally { await named.server.close(); }

await checkOwnerReview(path.join(root,'review'));
