import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { researchFixture, independent, successor, collection, op, grant, feedback } from './web-planning-agent-research-fixture.mjs';
import { researchPresets } from '../apps/web_planning/src/agent-research-contract.ts';
import { calculateFits, compareClaims, nextQuestion, recheckWhen, sha256 } from '../apps/web_planning/src/agentic-review-data.mjs';
import { canonicalBytes, reference } from '../apps/web_planning/src/contract.ts';
import { reviewDroughtSentences } from '../apps/web_planning/src/news-watch-drought.ts';

const fixture=await researchFixture(process.env.AUGNES_CANONICAL_TEMP_ROOT);
const {server,configure,limited,selected,palmer,watch,agent,visit}=fixture;
const [penguins,early,later]=researchPresets().map(p=>p.basis);
const query=(sql,...args)=>args.length ? server.db.prepare(sql).bind(...args).first() : server.db.prepare(sql).first();
const counts=()=>query(`SELECT (SELECT count(*) FROM web_planning_beta_author) AS authors,
  (SELECT count(*) FROM web_planning_beta_projects) AS projects,
  (SELECT count(*) FROM web_planning_participation) AS grants,
  (SELECT count(*) FROM web_planning_revision) AS revisions`);
const inventory=()=>query(`SELECT sum(inventory_bytes) AS inventory,sum(stored_bytes) AS stored,
  (SELECT coalesce(sum(payload_bytes),0) FROM web_planning_agent_research) AS research FROM web_planning_beta_inventory`);
const filters='?need=submit_result&need=read_result&need=read_feedback&authority=independent_';
const profiles=async mode=>(await visit('/assistant-connections.json'+filters+mode+'_registration')).profiles;
const change=(version,result_digest,change,basis,message)=>op(version,'recheck',{result_digest,change,basis,message});
const source=({revision,sha256})=>({revision,sha256});
const result=(version,category,review,verification,uncertainty)=>op(version,'result',{
  category,review,verification,uncertainty,publication_consent:false,successor_consent:false});
const page=async name=>{
  const path='/explore.json?open=1&q='+encodeURIComponent(name);
  const [item]=(await visit(path)).directory.projects;
  const details=await visit(item.request_json_url);
  assert.equal(item.request_json_url,item.request_url+'.json');
  assert.equal(item.open_question,details.summary.need);
  assert((await visit(path.replace('.json',''))).includes(item.open_question));
  return details;
};
const offer=(brief,offer)=>({operation_id:randomUUID(),publication_fingerprint:brief.source.publication_fingerprint,offer});

try {
  const seats=await counts();
  assert.deepEqual([seats.authors,seats.projects,seats.grants],[1,2,0]);
  const baseline=await inventory();
  assert.equal(baseline.stored,baseline.inventory);
  assert.equal(baseline.research,0);
  const csv=await visit('/agentic/penguins.csv');
  const {rows}=await calculateFits(Buffer.from(csv));
  const studyReview={format:'augnes_evidence_review.v1',study:penguins.study,method:'slope_comparison',
    source:source(penguins),unit:'g/mm',reviewer:null,claims:compareClaims({rows}),evidence:rows.map(({id,n,slope})=>({id,n,slope})),
    next_question:nextQuestion,recheck_when:recheckWhen};
  const input={...result(1,'correction',studyReview,'Checked the CSV digest and recalculated eight slopes.',
    'The sample does not establish a causal effect.'),successor_consent:true};
  assert.equal(rows.length,8);
  console.log('Palmer CSV checked, pooled and recorded-sex fits',rows[0].slope,rows[1].slope,'g/mm, six positive within-group fits.');
  const entry=await visit('/public-entry.json');
  const news=await visit(entry.news_watch.archived_comparison_url);
  assert((await visit(entry.news_watch.html)).includes(entry.news_watch.archived_comparison_url));
  assert.equal(news.comparison.change.value,-3.77);
  assert.equal(news.comparison.population_exposure.value,null);
  for (const row of news.comparison.evidence) assert.equal(await sha256(Buffer.from(row.csv)),row.sha256);
  assert.equal((await page('Palmer')).intake.agent,undefined);
  await limited();
  const [route]=await profiles('limited');
  assert.equal(route.client_evidence,'unobserved');
  assert.equal(route.scope_by_operation.submit_result,'augnes:offer augnes:contribute');
  assert.deepEqual(await profiles('selected'),[]);
  const p=await page('Palmer');
  const a=agent();
  const permission=p.intake.agent.research;
  assert.equal(permission.owner_permission_required,true);
  const thread=palmer.endpoint+'/research';
  assert(permission.url.endsWith(thread));
  const resource=await visit(p.intake.agent.resource_metadata);
  assert.deepEqual(resource.scopes_supported,permission.scopes);
  await a(thread,undefined,403);
  await a(thread,input,403);
  assert.equal((await query('SELECT count(*) AS n FROM web_planning_agent_connection')).n,0);
  const first=offer(p,'Check the signs of the measured slopes.');
  const offered=await a(palmer.endpoint,first);
  assert.equal(offered.application.status,'pending');
  const target=first.operation_id;
  const manage=(input,status)=>palmer.owner(target,input,status);
  await agent(independent,{scope:'augnes:offer'})(thread,undefined,403);
  await agent(independent,{scope:'augnes:contribute'})(thread,undefined,403);
  await agent(independent,{act:{sub:'user_demo'}})(thread,undefined,403);
  await agent(independent,{exp:1})(thread,undefined,401);
  await palmer.api(palmer.management+'/interest',{application_id:target});
  assert.equal((await a(palmer.endpoint)).application.owner_interested,true);
  await a(thread,{...input,expected_version:0},409);
  await a(thread,grant(0,penguins),403);
  await manage({...input,expected_version:0},403);
  await watch.owner(target,undefined,404);
  const noGrant=await a(thread);
  assert.equal(noGrant.version,0);
  assert.deepEqual(noGrant.actions,[]);
  const before=await manage();
  assert.deepEqual(before.actions,['allow']);
  assert.equal(before.presets.length,3);
  const permissionInput=grant(0,penguins);
  const allowed=await manage(permissionInput);
  assert.deepEqual(await manage(permissionInput),allowed);
  await manage({...permissionInput,message:'A different task.'},409);
  assert.deepEqual(allowed.actions,['revoke']);
  assert.deepEqual((await a(thread)).actions,['submit_result']);
  console.log('Public question, ordinary mailbox-free offer and explicit permission confirmed.');

  // Revocation, read-only service and a shortage of storage each prevent
  // a new result without disturbing previously received history.
  await a(thread,{...input,review:{...studyReview,source:source(early)}},409);
  await a(thread,{...input,review:{...studyReview,reviewer:{network:'https://example.test'}}},422);
  await a(thread,{...input,review:{...studyReview,claims:[]}},422);
  await a(thread,{...input,private_file:'do not receive a file'},422);
  await a(thread,{...input,verification:'Contact nobody@example.test'},422);
  const giant={...input,review:{...studyReview,evidence:[...studyReview.evidence,
    ...Array.from({length:23},(_,i)=>({id:'e'+i,result:'a'.repeat(1000)}))]}};
  assert(canonicalBytes(giant)>24576 && canonicalBytes(giant)<32768);
  await a(thread,giant,413);
  await manage(op(1,'revoke',{message:'Pause for a source check.'}));
  await a(thread,input,409);
  await a(thread,{...input,expected_version:2},409);
  await manage(grant(2,penguins));
  input.expected_version=3;
  await limited({mode:'read_only',publications:[]});
  assert.deepEqual(await profiles('limited'),[]);
  await a(thread,input,403);
  assert.deepEqual((await a(thread)).actions,[]);
  await limited({mode:'paused'});
  const original=await query("SELECT storage_bytes,reserve_bytes FROM web_planning_beta_policy WHERE profile='free'");
  const setLimit=(size,reserve)=>server.db.prepare("UPDATE web_planning_beta_policy SET storage_bytes=?,reserve_bytes=? WHERE profile='free'")
    .bind(size,reserve).run();
  try {
    await setLimit((await inventory()).stored+24576,1024);
    assert.deepEqual((await a(thread)).actions,[]);
    await a(thread,input,409);
  } finally {await setLimit(original.storage_bytes,original.reserve_bytes);}
  const sent=await Promise.all([a(thread,input),a(thread,input)]);
  assert.deepEqual(sent[0],sent[1]);
  const saved=sent[0], item=saved.events.at(-1), digest=item.result_digest;
  assert.equal(saved.version,4);
  assert.equal(item.kind,'result');
  assert.equal(item.publication_consent,false);
  assert.deepEqual(saved.result_attribution,offered.offer_attribution);
  assert.deepEqual(await agent(independent,{model:'new',host:'fresh'})(thread),saved);
  await a(thread,{...input,category:'analysis'},409);
  await a(thread,{...input,operation_id:randomUUID()},409);
  await manage(feedback(4,'sha256:'+'0'.repeat(64),'adopt','Wrong result.'),409);
  const response=feedback(4,digest,'partial','Keep the group comparison. Limit the conclusion to this dataset.');
  const [decision,replay]=await Promise.all([manage(response),manage(response)]);
  assert.deepEqual(decision,replay);
  assert.equal(decision.version,5);
  assert.deepEqual(await counts(),seats,'approval grants no private access or work changes');
  const bytes=await inventory();
  assert.equal(bytes.stored,bytes.inventory);
  assert.equal(bytes.stored-baseline.stored,bytes.research);
  assert(bytes.research>canonicalBytes(input));
  const overview=await agent()(collection);
  assert.equal(overview.items.length,1);
  assert.equal(overview.items[0].research.disposition,'partial');
  const returned=await agent()(overview.items[0].research.url);
  assert.equal(returned.events.at(-1).reason,response.reason);
  assert.equal(returned.events.filter(e=>e.kind==='result').length,1);
  assert(!returned.events.some(e=>e.kind==='record_use'));
  console.log('Permitted Palmer correction and private partial acceptance recovered. Duplicate operations, bad source, invalid scope, role, consent boundary, closure and storage refusals passed.');

  // Applying a change is a separate authenticated project save. The owner
  // can reference that exact persisted revision only after the review.
  const ticket=await palmer.api('/api/drafts',{});
  const work=await palmer.api('/api/work/'+ticket.work_id+'/save',{ticket:ticket.ticket,
    definition:{goal:'Keep the limited Palmer finding.',success_criteria:['Include the grouped evidence'],non_goals:[]},
    notes:[{text:studyReview.claims[1].after,source:digest,observed_at:null,provenance:'user_declaration',label:'Open question'}]});
  const use=op(5,'record_use',{target:reference(work.saved),result_digest:digest,message:'Saved the grouped comparison in a project revision.'});
  assert((await manage()).targets.some(t=>t.fingerprint===use.target.fingerprint));
  await manage({...use,target:{...use.target,fingerprint:'sha256:'+'1'.repeat(64)}},409);
  const linked=await manage(use);
  assert.deepEqual(linked.events.at(-1).target,use.target);
  assert(!(await manage()).actions.includes('record_use'));
  const afterUse=await agent()(thread);
  assert.equal(afterUse.events.at(-1).message,use.message);
  assert(!JSON.stringify(afterUse).includes(use.target.fingerprint));
  assert(!JSON.stringify(afterUse).includes(use.target.work_id));
  const changed=change(6,digest,'judgment_changed',penguins,'Should the wording also mention unrecorded sex?');
  await manage(changed);
  assert.equal((await agent()(collection)).items[0].research.recheck_required,true);
  await manage(grant(7,penguins));
  const duplicate=await a(thread,{...input,operation_id:randomUUID(),expected_version:8},409);
  assert.equal(duplicate.error,'duplicate_result');
  const follow=result(8,'question',{...studyReview,next_question:'Do missing sex labels alter the comparison?'},
    'The complete measurement count is 342. Sex is recorded for 333.','Nine measured birds have no sex entry.');
  const followItem=(await a(thread,follow)).events.at(-1);
  await manage(feedback(9,followItem.result_digest,'reject','We already specify both denominators.'));
  const retained=await agent()(thread);
  assert.equal(retained.events.at(-1).disposition,'reject');
  assert.equal(retained.events.at(-2).result_digest,followItem.result_digest);
  assert.equal(retained.events[3].result_digest,digest);
  assert.equal(retained.recheck_required,false);
  console.log('Owner saved the revision separately. Use linked once, target kept private. Recheck, duplicate content refusal and rejected follow-up retained.');

  // A successor needs an independent offer and permission on the same
  // publication. Consent is per result. The earlier author keeps credit.
  await limited();
  const b=agent(successor);
  await b(thread,undefined,403);
  const second=offer(p,'Check a prior interpretation against the same public CSV.');
  const other=await b(palmer.endpoint,second);
  const successorOwner=(body,status)=>palmer.owner(second.operation_id,body,status);
  assert.notEqual(other.offer_attribution.participant_id,offered.offer_attribution.participant_id);
  const isolated=await b(collection);
  assert.equal(isolated.items.length,1);
  assert.equal(isolated.items[0].research.results,0);
  assert(!JSON.stringify(isolated).includes(target));
  assert.deepEqual((await b(thread)).events,[]);
  assert.deepEqual((await successorOwner()).predecessors.map(p=>p.digest),[digest]);
  await successorOwner(grant(0,penguins,followItem.result_digest),409);
  await successorOwner(grant(0,penguins,digest));
  const shared=await b(thread);
  assert.deepEqual(shared.predecessor.review,input.review);
  for (const hidden of [independent,offered.offer_attribution.participant_id,target,first.offer,
      followItem.result_digest,response.reason,use.message]) assert(!JSON.stringify(shared).includes(hidden));
  await successorOwner(op(1,'revoke',{message:'Pause the follow-up.'}));
  assert.equal((await b(thread)).predecessor,null);
  await successorOwner(grant(2,penguins,digest));
  const rebuttal=result(3,'rebuttal',{...studyReview,next_question:'Does aggregation reverse the sign in other samples?'},
    'Rechecked the signs with the same source and groups.','The pooled sample cannot support a causal claim.');
  const successorResult=await b(thread,rebuttal);
  assert.equal(successorResult.predecessor,null);
  assert.equal(successorResult.events.at(-1).predecessor,digest);
  assert.notEqual(successorResult.events.at(-1).result_digest,digest);
  assert.deepEqual(successorResult.result_attribution,other.offer_attribution);
  assert.deepEqual(await a(thread),retained);
  await successorOwner(feedback(4,successorResult.events.at(-1).result_digest,'hold','Check external validity first.'));
  await successorOwner(grant(5,penguins,digest));
  assert((await b(thread)).predecessor);
  await a(palmer.endpoint+'/withdraw',{application_id:target});
  assert.equal((await b(thread)).predecessor,null);
  await successorOwner(op(6,'revoke',{message:'Close this request.'}));
  assert.deepEqual((await successorOwner()).predecessors,[]);
  const afterWithdrawal=await agent()(thread);
  assert.equal(afterWithdrawal.eligible,false);
  assert.deepEqual(afterWithdrawal.events,retained.events);
  assert.deepEqual(afterWithdrawal.result_attribution,offered.offer_attribution);
  assert.equal((await a(collection)).items[0].research.recheck_required,false);
  assert.equal(afterWithdrawal.recheck_required,false);
  assert(!(await manage()).actions.includes('allow'));
  console.log('Two registrations, two offers and separate result attribution. Consent and owner selection required. Revocation and withdrawal end further context reads.');

  // Two registered agents compete for the last aggregate daily call.
  const usage=()=>query("SELECT count(*) AS participants,sum(CASE WHEN call_day=date('now') THEN calls ELSE 0 END) AS calls FROM web_planning_agent_connection");
  const budget=(await usage()).calls+1;
  await limited({daily_calls:budget,daily_calls_per_participant:budget});
  const race=await Promise.all([a(collection,undefined,[200,429]),b(collection,undefined,[200,429])]);
  assert.deepEqual(race.sort(),[200,429]);
  assert.deepEqual(await usage(),{participants:2,calls:budget});
  await limited({suspended:[independent]});
  await a(thread,undefined,403);
  assert.equal((await b(thread)).events[3].predecessor,digest);
  await limited({mode:'read_only',publications:[]});
  assert.deepEqual((await a(thread)).events,retained.events);
  assert.equal((await agent(independent,{scope:'augnes:offer'})(collection)).items[0].research,undefined);
  await selected(independent,{BETA_AGENT_RESEARCH:''});
  await a(thread,undefined,404);
  assert.equal((await a(collection)).items[0].research,undefined);
  assert.deepEqual(await profiles('selected'),[]);
  await selected();
  await b(thread,undefined,403);
  assert.equal((await profiles('selected')).length,1);
  const restored=await agent()(thread);
  assert.deepEqual(restored.events,retained.events);
  assert.deepEqual(restored.result_attribution,offered.offer_attribution);
  assert.equal(restored.subject.authority.basis,'independent_selected_registration');
  console.log('Last aggregate call race',race,'at',budget,'calls. Suspension, recovery, offer-only scope and optional selected mode verified.');

  const brief=await page('News Watch');
  const study=offer(brief,'Check whether an archived area statistic needs revision.');
  const publish=await a(watch.endpoint,study);
  assert.deepEqual(publish.offer_attribution,offered.offer_attribution);
  const path=watch.endpoint+'/research';
  const editor=(body,status)=>watch.owner(study.operation_id,body,status);
  const claimReview=reviewDroughtSentences();
  const [current,fixed,missing]=claimReview.claims;
  assert.equal(missing.disposition,'hold');
  const facts=current.evidence.map((e,i)=>({id:'area-'+i,result:e.edition+' '+e.locator+' '+e.value+' '+e.unit}));
  assert.equal(early.revision,'2026-12-01');
  assert.equal(later.revision,'2026-12-08');
  const start={format:'augnes_evidence_review.v1',study:early.study,method:'drought_area',
    source:source(early),unit:'percent of CONUS area',reviewer:null,evidence:facts.slice(0,1),
    claims:[{id:current.id,before:current.before,after:current.before,disposition:'retain',evidence_ids:['area-0']}],
    next_question:'Will a later map change this sentence?',recheck_when:'A later cumulative D1 map is available.'};
  await editor(grant(0,early));
  const initial=result(1,'review',start,'Checked the December 1 cumulative area against separate classes.',missing.reason);
  const old=(await a(path,initial)).events.at(-1);
  await editor(feedback(2,old.result_digest,'hold','Wait for the second edition.'));
  await editor(change(3,old.result_digest,'source_changed',early,'Unchanged.'),409);
  await editor(change(3,old.result_digest,'source_changed',later,'The December 8 edition is now available.'));
  const pending=(await agent()(collection)).items.find(r=>r.publication_id===watch.id).research;
  assert.equal(pending.last_change,'source_changed');
  assert.equal(pending.recheck_required,true);
  assert.equal(pending.disposition,null);
  assert.deepEqual((await agent()(pending.url)).events.at(-1).basis,later);
  await editor(grant(4,early),409);
  await editor(grant(4,later));
  await a(path,{...initial,expected_version:5,operation_id:randomUUID()},409);
  const revised={...start,source:source(later),evidence:facts,
    claims:[current,fixed].map(({id,before,after},i)=>({id,before,after,disposition:before===after?'retain':'revise',
      evidence_ids:i===0?['area-0','area-1']:['area-0']}))};
  const update={...result(5,'analysis',revised,news.comparison.method,missing.reason),publication_consent:true};
  const reviewed=(await a(path,update)).events.at(-1);
  assert.deepEqual(reviewed.review.claims.map(c=>c.disposition),['revise','retain']);
  assert.notEqual(reviewed.result_digest,old.result_digest);
  const verdict=feedback(6,reviewed.result_digest,'adopt','Revise the current sentence and retain the dated sentence. No population estimate.');
  await editor(verdict);
  const latest=await agent()(path);
  assert.equal(latest.recheck_required,false);
  assert.equal(latest.events.at(-1).reason,verdict.reason);
  assert(!latest.events.some(e=>e.kind==='record_use'));
  assert.deepEqual(latest.events.filter(e=>e.kind==='result').map(e=>e.result_digest),[old.result_digest,reviewed.result_digest]);
  for (const url of ['/explore.json?open=1','/public-projects.json','/public-requests/'+watch.id+'.json',entry.news_watch.archived_comparison_url]) {
    const body=JSON.stringify(await visit(url));
    for (const privateValue of [reviewed.result_digest,study.operation_id,verdict.reason,independent]) assert(!body.includes(privateValue));
  }
  console.log('News Watch area editions',current.evidence.map(e=>e.value),'change',news.comparison.change.value,
    'percentage points. Historical sentence retained. Population unknown. Adoption has no automatic publication or application.');

  await watch.intake(1,false);
  assert.equal((await visit('/explore.json?open=1&q=News%20Watch')).directory.projects.length,0);
  assert.deepEqual((await a(path)).events,latest.events);
  assert(!(await editor()).actions.includes('allow'));
  for(const trigger of ['web_planning_agent_research_meter','web_planning_beta_grant_quota']) {
    const {sql}=await query("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?",trigger);
    await server.db.prepare('DROP TRIGGER '+trigger).run();
    try {
      assert.deepEqual(await profiles('selected'),[]);
      assert.equal((await page('Palmer')).intake.agent.research,undefined);
      assert.equal((await visit('/assistant-connections.json?authority=independent_selected_registration&need=read_result')).profiles.length,1);
      assert.deepEqual((await a(path)).events,latest.events);
      assert.deepEqual((await editor()).actions,[]);
      await editor(change(7,reviewed.result_digest,'judgment_changed',later,'Check the held claim.'),409);
    } finally {await server.db.prepare(sql).run();}
    assert((await editor()).actions.includes('recheck'));
    assert.equal((await profiles('selected')).length,1);
  }
  // An owner can reconsider the same result. A new decision alone must
  // never appear as new work or a new edition supplied by the contributor.
  await editor(change(7,reviewed.result_digest,'judgment_changed',later,'Review the population caveat again.'));
  await editor(feedback(8,reviewed.result_digest,'partial','Keep the area correction only.'));
  const reassessed=await a(path);
  assert.equal(reassessed.recheck_required,false);
  assert.equal(reassessed.events.at(-1).result_digest,reviewed.result_digest);
  assert.deepEqual(reassessed.events.filter(e=>e.kind==='result'),latest.events.filter(e=>e.kind==='result'));
  await watch.api(watch.work+'/public-requests/revoke',{publication_id:watch.id});
  const ended=await a(path);
  assert.equal(ended.source_current,false);
  assert.equal(ended.recheck_required,true);
  assert.deepEqual(ended.actions,[]);
  assert.deepEqual(ended.events,reassessed.events);
  const closed=(await a(collection)).items.find(i=>i.publication_id===watch.id);
  assert.equal(closed.research.recheck_required,true);
  assert.equal(closed.research.results,2);
  console.log('Shared and research meters restored. Reassessment preserved the original evidence. Retiring the request flagged history for follow-up.');
  const total=await inventory();
  assert.equal(total.stored,total.inventory);
  const remaining=await counts();
  assert.deepEqual([remaining.authors,remaining.projects,remaining.grants],[1,2,0]);
  assert.equal(remaining.revisions,seats.revisions+1);
  const meter=await query("SELECT count(*) AS events,sum(kind='result') AS results,sum(payload_bytes) AS bytes FROM web_planning_agent_research");
  assert.deepEqual(meter,{events:26,results:5,bytes:total.research});
  console.log('Retained canonical JSON in the portfolio',meter,'final limited-mode usage',await usage(),
    'one separately saved revision, no author, project or file grant added. No external issuer calls.');
  fixture.check();
} finally { await server.close(); }
