import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { newsFixture } from './web-planning-news-watch-fixture.mjs';
import archive from '../apps/web_planning/src/news-watch-ai-history.json' with {type:'json'};

const graph='/news-watch/ai-history';
const agentApi='/api/agent-news-watch';
const owner='publisher@example.test';
const proposal=(from='w12',to='w31')=>({
  schema:archive.proposal.schema,status:'pending',asOf:archive.asOf,from,to,type:'comparison',
  source:archive.nodes.find(n=>n.id===to).url,locator:'Initial locator',reason:'Candidate for local testing only.'
});
const cmd=(f,action,fields)=>({snapshot:f.edition,operation_id:randomUUID(),action,...fields});
const send=(f,p=proposal())=>cmd(f,'submit',{proposal:p});
const review=(f,head,action,additional={})=>cmd(f,action,{
  id:head.id,revision:head.revision,note:'Private decision note',...additional});
async function data(result,expected=200,code) {
  const response=await result;
  const value=await response.json();
  assert.equal(response.status,expected,JSON.stringify(value).slice(0,180));
  if (code) assert.equal(value.error,code);
  return value;
}
async function published(f,count) {
  const json=await data(f.visit(graph+'.json'));
  const html=await (await f.visit(graph)).text();
  assert.deepEqual(JSON.parse(html.match(/id="nw-data" type="application\/json">([^<]+)</)[1]),json);
  assert.equal(json.edges.length,archive.edges.length+count);
  assert.deepEqual(json.edges.slice(0,archive.edges.length),archive.edges);
  assert(!html.includes('Private decision note'));
  assert(!html.includes('Initial locator'));
  return json.edges.slice(archive.edges.length);
}
async function fixture(t) {
  const f=await newsFixture();
  t.after(()=>f.close());
  return f;
}

test('recipient discovery, dormant mode, missing migration and private access',async t=>{
  const f=await fixture(t);
  for(const suffix of ['','?open=1','?q=AI%20History','?q=News%20Watch']) {
    const view=await data(f.visit('/explore.json'+suffix));
    assert.equal(view.ai_history.html,graph);
    assert.equal(view.ai_history.json,graph+'.json');
    assert((await (await f.visit('/explore'+suffix)).text()).includes('class="explore-history"'));
  }
  assert.equal((await data(f.visit('/explore.json?q=unrelated'))).ai_history,undefined);
  const index=(await data(f.visit('/public-entry.json'))).news_watch;
  assert.equal(index.inbox.agent.url,agentApi);
  assert.equal((await data(f.visit(index.inbox.agent.metadata_url))).snapshot,f.edition);
  assert.equal(index.inbox.snapshot,f.edition);
  const user=f.browser('new@example.test');
  await data(f.browser(null)(),403);
  await data(f.browser('other@example.test',true)(),403);
  await data(user(send(f)),403,'csrf_required');
  const initial=await data(user());
  assert(initial.csrf && initial.can_submit && !initial.items.length);
  await data(user(send(f),'',{origin:'https://other.example.test'}),403);
  await data(user(send(f),'',{token:'incorrect'}),403);
  assert.match(await (await user(null,'',{path:index.inbox.html})).text(), /data-surface="nav"/);
  for (const suffix of ['', '.css','.js']) assert.equal((await user(null,'',{path:index.inbox.html+suffix})).status,200);
  await data(f.visit(agentApi),401);
  assert.equal((await data(f.agent('editor',null,'',{scope:'augnes:news-watch'}))).role,'contributor');
  await data(f.agent('editor',null,'',{aud:'https://other.example.test'}),401);
  await data(f.agent('writer',null,'',{scope:'augnes:contribute'}),403);
  await data(f.agent('unregistered'),403);
  delete f.env.NEWS_WATCH_INBOX;
  assert.deepEqual(await data(f.visit(graph+'.json')),archive);
  assert.equal((await data(f.visit('/public-entry.json'))).news_watch.inbox,undefined);
  await data(f.agent('writer'),404);
  await data(user(),404);
  f.env.NEWS_WATCH_INBOX='review-v1';
  f.sql.exec('DROP TABLE web_planning_news_link');
  await data(f.visit(graph+'.json'),503);
  await data(f.agent('writer'),503);
  await data(user(),503);
});

test('one receipt per operation, independent revision, approval and withdrawal in both public views',async t=>{
  const f=await fixture(t);
  const publisher=f.browser(owner,true);
  const submit=send(f);
  await data(publisher());
  const first=await data(f.agent('writer',submit));
  assert.equal(first.state,'pending');
  const url='?id='+first.id;
  assert.deepEqual(await data(f.agent('writer',submit)),{...first,replayed:true});
  await data(f.agent('writer',{...submit,proposal:proposal('a5','c2')}),409,'operation_conflict');
  await data(f.agent('writer',send(f)),409,'already_in_review_or_linked');
  await data(f.agent('outsider',null,url),404);
  await data(f.agent('writer',review(f,first,'reject')),403);
  await data(publisher(review(f,first,'approve',{publish:true})),403);
  await data(f.agent('editor',review(f,first,'revise',{proposal:proposal('a5','c2')})),422,'pair_changed');
  await data(f.agent('editor',review(f,first,'revise',{proposal:proposal()})),422,'unchanged_proposal');
  const changed={...proposal(),locator:'Revised passage',reason:'Narrower claim after inspection.'};
  const second=await data(f.agent('editor',review(f,first,'revise',{proposal:changed})));
  await published(f,0);
  await data(f.agent('editor',review(f,first,'reject')),409,'stale_revision');
  await data(f.agent('editor',review(f,second,'recommend',{checked:false})),422,'confirmation_required');
  const third=await data(f.agent('editor',review(f,second,'recommend',{checked:true})));
  await data(f.agent('editor',review(f,third,'approve',{publish:true})),403,'decision_denied');
  await data(publisher(review(f,second,'approve',{publish:true})),409,'stale_revision');
  await data(publisher(review(f,third,'approve',{publish:false})),422,'confirmation_required');
  const details=await data(publisher(null,url));
  assert.deepEqual(details.history.map(x=>x.action),['submit','revise','recommend']);
  assert.deepEqual(details.items[0].proposal,changed);
  await published(f,0);
  const fourth=await data(publisher(review(f,third,'approve',{publish:true})));
  const [edge]=await published(f,1);
  assert.deepEqual(Object.keys(edge).sort(),['from','locator','reason','reviewed_at','to','type']);
  assert.equal(edge.reason,changed.reason);
  assert.equal(edge.locator,changed.locator);
  assert.equal((await data(f.agent('writer',null,url))).history.length,4);
  f.env.NEWS_WATCH_INBOX='read-only-v1';
  await published(f,1);
  await data(f.agent('writer',send(f)),403,'read_only');
  await data(publisher(review(f,fourth,'withdraw')),403,'read_only');
  f.env.NEWS_WATCH_INBOX='review-v1';
  const last=await data(publisher(review(f,fourth,'withdraw')));
  assert.equal(last.state,'withdrawn');
  await published(f,0);
  const after=await data(f.agent('writer',null,url));
  assert.equal(after.history.length,5);
  assert.deepEqual(after.items[0].actions,[]);
});

test('reserve the publisher identity and keep rejected pairs closed to old commands',async t=>{
  const f=await fixture(t);
  const person=f.browser('editor@example.test');
  const publisher=f.browser(owner,true);
  const reserved=f.browser(owner);
  assert.equal((await data(reserved())).can_submit,false);
  await data(reserved(send(f)),403,'read_only');
  assert.equal((await data(publisher())).can_submit,false);
  await data(publisher(send(f)),403);
  const page=await (await publisher(null,'',{path:'/news-watch/inbox'})).text();
  assert(!page.includes('href="/explore"'));
  assert.match(page, /data-surface="nav"/);
  const css=await (await publisher(null,'',{path:'/news-watch/inbox.css'})).text();
  assert(css.includes('.nw-inbox') && css.includes('.public-header'));
  await data(person());
  const head=await data(person(send(f)));
  await data(person(review(f,head,'recommend',{checked:true})),403,'independent_review_required');
  const rejected=await data(f.agent('editor',review(f,head,'reject')));
  await data(publisher(review(f,rejected,'approve',{publish:true})),403);
  const fresh=await data(person(send(f)));
  assert.notEqual(fresh.id,head.id);
  assert.equal(fresh.revision,1);
  await published(f,0);
  const own=await data(f.agent('editor',send(f,proposal('a5','c2'))));
  await data(f.agent('editor',review(f,own,'reject')),403,'independent_review_required');
});

test('reject ambiguous or private material and race two submissions and decisions',async t=>{
  const f=await fixture(t);
  await data(f.agent('writer',{...send(f),snapshot:'old'}),409,'wrong_snapshot');
  await data(f.agent('writer',send(f,proposal('c2','c5'))),422,'already_linked');
  await data(f.agent('writer',send(f,proposal('c5','c2'))),422,'reverse_chronology');
  await data(f.agent('writer',send(f,{...proposal(),reason:'Private email user@example.test'})),422,'public_material_not_publishable');
  const raw=JSON.stringify(send(f)).replace('"status":','"st\\u0061tus":"approved","status":');
  await data(f.agent('writer',raw),400,'duplicate_field');
  const a=f.browser('a@example.test'),b=f.browser('b@example.test');
  await Promise.all([a(),b()]);
  const pair=await Promise.all([a(send(f)),b(send(f))]);
  assert.deepEqual(pair.map(x=>x.status).sort(),[200,409]);
  const head=await data(pair.find(x=>x.ok));
  const one=f.browser('editor@example.test'),two=f.browser(owner,true);
  await Promise.all([one(),two()]);
  const decisions=await Promise.all([one(review(f,head,'recommend',{checked:true})),two(review(f,head,'reject'))]);
  assert.deepEqual(decisions.map(x=>x.status).sort(),[200,409]);
  assert.equal((await data(two(null,'?id='+head.id))).history.length,2);
  await published(f,0);
});

test('bounded submitters and stable pages when the last item changes',async t=>{
  const f=await fixture(t);
  const users=[f.browser('a@example.test'),f.browser('b@example.test')];
  const editor=f.browser('editor@example.test');
  for(const user of users) await data(user());
  const from=archive.nodes.slice().sort((x,y)=>x.date.localeCompare(y.date))[0];
  const targets=archive.nodes.filter(y=>y.date>from.date && !archive.edges.some(e=>e.from===from.id && e.to===y.id));
  for(let i=0;i<15;i++) await data(users[i%2](send(f,proposal(from.id,targets[i].id))));
  await data(users[0](send(f,proposal(from.id,targets[15].id))),429,'submission_limit');
  const page=await data(editor());
  assert.equal(page.items.length,12);
  const last=page.items.at(-1);
  await data(editor(review(f,last,'revise',{proposal:{...last.proposal,locator:'Changed'}})));
  const more=await data(editor(null,'?cursor='+encodeURIComponent(page.next_cursor)));
  assert.equal(more.next_cursor,null);
  assert.equal(new Set([...page.items,...more.items].map(x=>x.id)).size,15);
  await data(editor(null,'?cursor=invalid'),400);
  f.env.WORKSPACE_ID=randomUUID();
  assert.equal((await data(editor())).items.length,0);
});

test('the owner editor can import a draft without offering the recipient-only graph', async t=>{
  const f=await fixture(t);
  delete f.env.PROJECT_ENTRY_MODE; // Open the owner's editor directly.
  const editor=f.browser(owner,true);
  const html=await (await editor(null,'',{path:'/'})).text();
  assert(html.includes('id="news-watch-draft-file"'));
  assert.match(html, /id="news-watch-context"[^>]*data-history-link="false"/);
  assert.equal((await editor(null,'',{path:graph})).status,404);
  assert.equal((await f.visit(graph)).status,200);
});

test('only independently approved relationships return to the featured story, without private receipt data', async t=>{
  const f=await fixture(t);
  const publisher=f.browser(owner,true);
  const news=(await data(f.visit('/public-entry.json'))).news_watch;
  assert.deepEqual(news.featured.sources,['c2','c4','c3','c5']);
  const access=news.inbox.agent.metadata_url;
  assert((await f.story()).includes('href="'+access+'"'));
  await data(publisher());
  const proposed={...proposal('c4','c5'),locator:'Synthetic check · paragraph 2'};
  const pending=await data(f.agent('writer',send(f,proposed)));
  const receipt='?id='+pending.id;
  assert(!(await f.story()).includes(proposed.locator));
  await data(f.agent('outsider',null,receipt),404);
  const ready=await data(f.agent('editor',review(f,pending,'recommend',{checked:true})));
  assert(!(await f.story()).includes(proposed.locator));
  const approved=await data(publisher(review(f,ready,'approve',{publish:true})));
  const html=await f.story();
  assert.equal(html.split(proposed.locator).length-1,2,'one public reference for each endpoint');
  assert(html.includes(proposed.reason));
  assert.deepEqual([...html.matchAll(/data-story-source="(\w+)" data-published/g)].map(m=>m[1]),['c4','c5']);
  for (const id of ['c4','c5']) {
    assert(html.split('data-story-reading="'+id+'"')[1].split('</details>')[0].includes(proposed.locator));
  }
  for (const value of [pending.id,'Private decision note','agent_reg_writer',owner]) assert(!html.includes(value));
  f.env.NEWS_WATCH_INBOX='read-only-v1';
  assert((await f.story()).includes('Agent submissions are paused.'));
  assert.equal((await data(f.agent('writer',null,receipt))).items[0].state,'approved');
  f.env.NEWS_WATCH_INBOX='review-v1';
  await data(publisher(review(f,approved,'withdraw')));
  assert(!(await f.story()).includes(proposed.locator));
  assert.equal((await data(f.agent('writer',null,receipt))).items[0].state,'withdrawn');
  delete f.env.WORKOS_AGENT_ISSUER;
  assert(!(await f.story()).includes(access));
  f.sql.exec('DROP TABLE web_planning_news_link');
  const unavailable=await f.story();
  assert(unavailable.includes('Public updates could not be checked.') && unavailable.includes('id="story-brief"'));
});
