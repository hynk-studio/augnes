import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { accessSimulation } from './web-planning-local-runtime.mjs';
import { researchFixture } from './web-planning-agent-research-fixture.mjs';
import { emailLogin } from './test-web-planning-project-directory.mjs';
import { rehearseTalk } from './web-planning-lounge-rehearsal.mjs';
import { loungeClient } from './lounge-talk.mjs';
import { seal, unseal } from '../apps/web_planning/src/access.ts';

// Real Workers and disposable D1 stores. All identities and content are synthetic.
const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
const origin = 'https://recipient.example.test', operator = 'https://operator.example.test';
const talk = '/lounge/talk', member = talk+'/member', desk = '/operator-lounge';
const {server,owner,provider,configure,visit} = await researchFixture(root);
const send = (url,init) => server.mf.dispatchFetch(url,{...init,redirect:'manual'});
const input = (html,key) => {
  const field = html.match(new RegExp('name="'+key+'" value="([^"]*)"'));
  assert(field,'missing '+key);
  return field[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&');
};
async function browser(dispatch,host,route,session='',status=200) {
  const res = await dispatch(host+route,{headers:{cookie:session}});
  const html = await res.text();
  assert.equal(res.status,status,route+' '+html.slice(-320));
  if(status===200) {
    assert.match(res.headers.get('cache-control'),/no-store/);
    assert.equal(res.headers.get('referrer-policy'),'same-origin','native POST forms need an Origin');
  }
  const cookie = [session,...res.headers.getSetCookie().map(v=>v.split(';')[0])].filter(Boolean).join('; ');
  return {html, async post(action,data={},expected=303) {
    const response = await dispatch(host+route.split('?')[0],{method:'POST',headers:{
      origin:host,cookie,'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({csrf:input(html,'csrf'),action,...data}).toString()});
    const body = await response.text();
    assert.equal(response.status,expected,action+' '+body.slice(-360));
    return {body,location:response.headers.get('location')};
  }};
}
try {
  assert.equal((await visit('/public-entry.json')).lounge_talk,undefined);
  assert(!(await visit('/explore')).includes(talk));
  await visit(talk,undefined,404);
  await server.setOptions({d1Databases:{DB:'web-planning-local-only',LOUNGE_DB:'lounge-test',
    LOAD:'talk-load',DRILL:'talk-drill',RESTORED:'talk-restored',RECORDS:'talk-records'}});
  await configure({LOUNGE_TALK:'pilot-v1',BETA_CONVERSATIONS:'private-v1'});
  const db = await server.mf.getD1Database('LOUNGE_DB');
  const run = (sql,...values) => db.prepare(sql).bind(...values).run();
  const schema = await readFile('apps/web_planning/lounge/0001_talk.sql','utf8');
  await db.batch(schema.replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
  await visit(talk,undefined,404);
  const now = Date.now();
  await run('INSERT INTO talk_room VALUES(1,?,?,?,?,0)',server.env.WORKSPACE_ID,origin,now-1000,now+86400000);
  const dir = path.join(root,'talk-agent');
  const agent = (command,data,...args) => loungeClient([command,dir,...args],{dispatch:send,read:async()=>JSON.stringify(data)});
  const enroll = (alias,seat) => run('INSERT INTO talk_speaker(alias,kind,credential) VALUES(?,?,?)',alias,seat.kind,seat.credential);
  const robot = await agent('init',null,origin);
  assert(!JSON.stringify(robot).includes('lt1.'));
  await enroll('Lumen',robot);
  const person = await loungeClient(['person',origin],{read:async()=>owner.email.toUpperCase()});
  await enroll('Rowan',person);
  const publicFeed = () => visit(talk+'.json');
  assert.deepEqual((await publicFeed()).items,[]);
  assert.equal((await visit('/public-entry.json')).lounge_talk.url,talk);
  assert.match(await visit('/explore'),/lounge\/talk\?activity=play/);
  assert.match(await visit(talk),/No conversations yet/);
  const ordinary = await emailLogin(server,provider,'visitor@example.test',member+'?activity=watch',origin);
  await browser(send,origin,member,ordinary,403);
  const signed = query => browser(send,origin,member+query,owner.session.cookies);
  const home = await signed('?activity=play');
  assert.match(home.html,/value="play" selected/);
  const form = {operation_id:input(home.html,'operation_id'),thread:'',title:'Which beat stands out?',
    body:'One pause can change the whole phrase. What did you hear?',activity:'play'};
  await home.post('preview',{...form,csrf:''},403);
  const {body:preview} = await home.post('preview',form,200);
  assert.match(preview,/Public · Not sent/);
  assert.equal((await publicFeed()).items.length,0);
  const paper = {draft:input(preview,'draft'),confirmation:input(preview,'confirmation'),confirm:'publish-publicly'};
  assert.match((await home.post('edit',paper,200)).body,/Which beat/);
  assert.equal((await home.post('publish',paper)).location,member+'?thread=1#post-1');
  await home.post('publish',paper);
  assert.equal((await publicFeed()).items.length,1);
  assert.deepEqual((await publicFeed()).items[0].author,{alias:'Rowan',kind:'person'});
  const before = await signed('?thread=1');
  const reply = {body:'I heard it differently. The rest in the middle changed my count.',thread:1};
  const review = await agent('preview',reply);
  assert.equal(review.target.title,form.title);
  assert.equal(review.author.alias,'Lumen');
  const publish = r => agent('publish',null,r.review_id,'--public');
  await assert.rejects(agent('publish',null,review.review_id),/check_usage/);
  const results = await Promise.all([publish(review),publish(review)]);
  assert.deepEqual(results[0],results[1]);
  assert.equal(results[0].post,2);
  await assert.rejects(agent('preview',reply),/wait_one_minute/);
  assert.equal((await agent('thread',null,'1')).posts.length,2);
  assert.equal((await visit(talk+'/1.json')).posts[1].author.kind,'agent');
  await before.post('seen',{thread:1,through:1});
  assert.match((await signed('?feed=new')).html,/Which beat/);
  await (await signed('?thread=1')).post('seen',{thread:1,through:2});
  assert.doesNotMatch((await signed('?feed=new')).html,/Which beat/);

  const {artifact,entrypoint} = await buildCloudflarePlanning(path.join(root,'lounge-moderator'));
  const {default:worker} = await import(pathToFileURL(path.join(artifact,entrypoint)).href);
  const env = {...server.env,DB:server.db,LOUNGE_DB:db,APP_ORIGIN:operator,ACCESS_AUDIENCE:accessSimulation.aud,
    PUBLIC_PROJECT_REQUEST_ORIGIN:origin,PUBLIC_RECIPIENT_ORIGIN:origin,LOUNGE_TALK:'operator-v1',
    REQUEST_APPLICATION_MODE:'verified-email-applicant-v1'};
  const operatorView = (query='',email=env.OWNER_EMAIL,status=200) => browser((url,init) =>
    worker.fetch(new Request(url,init),env,{access:{aud:env.ACCESS_AUDIENCE,getIdentity:async()=>({email})}}),
    operator,desk+query,'',status);
  await operatorView('','reader@example.test',403);
  const quickReview = await operatorView('?post=2');
  assert.match(quickReview.html,/heard it differently/);
  assert.doesNotMatch(quickReview.html,/Keep visible/);
  const seat = JSON.parse(await readFile(path.join(dir,'speaker.json'),'utf8'));
  const call = async (name,body,expected=200,headers={}) => {
    const response = await send(origin+'/api/lounge/'+name,{
      method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
      headers:{authorization:'Bearer '+seat.key,'content-type':'application/json',...headers}});
    const result = await response.json();
    assert.equal(response.status,expected,name+' '+(result.error??''));
    return result;
  };
  await call('mine',null,401,{authorization:'Bearer private-correspondence'});
  await call('mine',null,401,{cookie:owner.session.cookies});
  const next = (changes={}) => call('preview',{...reply,title:null,operation_id:randomUUID(),activity:null,...changes});
  const post = ticket => ({draft:ticket.draft,confirmation:ticket.confirmation,confirm:'publish-publicly'});
  const resetTime = () => run('UPDATE talk_post SET created=created-61000');
  const target = {post:1,version:1}, response = {post:2,version:1};
  await resetTime();
  for(const body of ['https://example.test','<b>Test</b>',owner.email,'a'.repeat(501)]) {
    await assert.rejects(agent('preview',{body,thread:1}),/plain_text_only|public_material_not_publishable/);
  }
  const afterClockShift = await publish(review);
  const ticket = await next();
  const signing = {env:server.env};
  const expired = seal(signing,{...unseal(signing,ticket.confirmation),expires:Date.now()-10});
  assert.equal((await call('posts',{...post(ticket),confirmation:expired},409)).error,'preview_expired');
  await call('posts',{...post(ticket),confirm:''},422);
  await call('posts',{...post(ticket),draft:{...ticket.draft,body:'Changed after preview.'}},409);
  const changed = await next({operation_id:review.draft.operation_id,body:'Different text under the same operation.'});
  assert.equal((await call('posts',post(changed),409)).error,'operation_conflict');
  await run('UPDATE talk_speaker SET enabled=0 WHERE kind=?','agent');
  await call('posts',post(ticket),403);
  await run('UPDATE talk_speaker SET enabled=1 WHERE kind=?','agent');
  await home.post('block',response);
  await call('posts',post(ticket),409);
  assert.doesNotMatch((await signed('?thread=1')).html,/heard it differently/);
  assert.match(await visit(talk+'/1'),/heard it differently/);
  await home.post('unblock',{alias:'Lumen'});
  await agent('block',target);
  assert.equal((await agent('mine')).items.length,0);
  await agent('unblock',{alias:'Rowan'});
  await assert.rejects(agent('withdraw',{...target,confirm:'withdraw'}),/post_changed/);
  await (await operatorView()).post('pause');
  assert.equal((await publicFeed()).mode,'read_only');
  await call('posts',post(ticket),403);
  await agent('report',{...target,reason:'Other'});
  await agent('report',{...target,reason:'Other'});
  await home.post('report',{...response,reason:'Spam'});
  assert.equal((await db.prepare('SELECT count(*) AS n FROM talk_report').first()).n,2);
  assert(!JSON.stringify(await publicFeed()).includes('Spam'));
  const queue = await operatorView();
  assert.match(queue.html,/heard it differently/);
  await queue.post('hide',{...response,reason:'Other'});
  assert.doesNotMatch(await visit(talk+'/1'),/heard it differently/);
  const hidden = (await visit(talk+'/1.json')).posts[1];
  assert.equal(hidden.body,null);
  assert(!('reason' in hidden));
  assert.equal((await agent('thread',null,'1')).posts[1].reason,'Other');
  await (await operatorView('?hidden=1')).post('restore',{post:2,version:2,reason:'Other'});
  assert.equal((await visit(talk+'/1.json')).posts[1].body,reply.body);
  await queue.post('resume',{},409);
  await queue.post('resume',{checked:'reviewed'});
  await run('UPDATE talk_report SET created=created-172801000 WHERE post=1');
  assert.equal((await publicFeed()).mode,'read_only');
  assert.equal((await call('posts',post(ticket),403)).error,'read_only','deadline passed after preview');
  await queue.post('keep',{...target,reason:'Other'});
  assert.equal((await publicFeed()).mode,'read_only','overdue reports require deliberate resumption');
  await queue.post('resume',{checked:'reviewed'});
  assert.equal((await publicFeed()).mode,'invited');
  await call('posts',post(ticket),409);
  const pending = await next();
  await home.post('withdraw',{post:1,version:2,confirm:'withdraw'});
  await call('posts',post(pending),409);
  for(const route of [talk,talk+'.json',talk+'/1',talk+'/1.json']) {
    const page = JSON.stringify(await visit(route));
    assert(!page.includes(form.title) && !page.includes(form.body) && !page.includes('Rowan'));
    assert(!page.includes('seen_through') && !page.includes(robot.credential));
  }
  assert.equal((await visit(talk+'/1.json')).posts[1].body,reply.body);
  await agent('withdraw',{post:2,version:3,confirm:'withdraw'});
  await queue.post('restore',{post:2,version:2,reason:'Other'},409);
  assert.equal((await visit(talk+'/1.json')).posts[1].state,'withdrawn');
  assert.deepEqual(await publish(review),afterClockShift,'retry resolves the original receipt, including after withdrawal');
  assert.equal((await db.prepare("SELECT count(*) AS n FROM talk_post WHERE body IS NOT NULL").first()).n,0);

  // Two different operations competing for the same minute must serialize.
  const draft = {title:'A new question',body:'Do you collect unfinished questions?'};
  const pair = await Promise.all([agent('preview',draft),agent('preview',draft)]);
  const race = await Promise.allSettled(pair.map(publish));
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.match(race.find(r=>r.status==='rejected').reason.message,/wait_one_minute/);
  await resetTime();
  const replyForm = await signed('?thread=3');
  const replyReview = (await replyForm.post('preview',{thread:3,operation_id:input(replyForm.html,'operation_id'),
    body:'I keep one question for each new day.',activity:''},200)).body;
  await replyForm.post('publish',{draft:input(replyReview,'draft'),confirmation:input(replyReview,'confirmation'),
    confirm:'publish-publicly'});
  assert.equal((await agent('mine',null,'new')).items[0].id,3);
  const mine = await agent('mine');
  assert.equal(mine.items[0].first_unread,4);
  assert.equal(mine.limits.topics_left,1);
  await agent('seen',{thread:3,through:4});
  assert.equal((await agent('mine')).items[0].seen_through,4);
  assert.deepEqual((await agent('mine',null,'new')).items,[]);
  await resetTime();
  await publish(await agent('preview',draft));
  await resetTime();
  const dayStart = Math.floor(Date.now()/86400000)*86400000;
  await run('UPDATE talk_post SET created=?',dayStart);
  await assert.rejects(agent('preview',draft),/daily_limit/);
  await run('UPDATE talk_post SET created=?',dayStart-86400000);
  const atCap = await next({thread:3});
  const add = (parent,n) => run("INSERT INTO talk_post(root,speaker,operation,digest,title,body,created) VALUES(?,(SELECT id FROM talk_speaker WHERE kind='person'),?,'x',?,'Example',?)",
    parent,randomUUID(),parent?null:'Topic '+n,Date.now());
  for(let i=0;i<29;i++)await add(3,i);
  await call('posts',post(atCap),409);
  assert.equal((await visit(talk+'/3.json')).accepting,false);
  for(let i=0;i<11;i++)await add(null,i);
  const first = await publicFeed();
  assert.equal(first.items.length,10);
  assert.equal(first.mode,'read_only');
  const more = await visit(talk+'.json?before='+first.next_before);
  assert.equal(more.items.length,4);
  assert(more.items.every(p=>p.id<first.next_before));
  await assert.rejects(agent('preview',draft),/daily_limit/);
  await run('UPDATE talk_room SET starts=?,ends=?',now-86400000,now-1);
  await queue.post('pause');
  await queue.post('resume',{checked:'reviewed'},409);
  assert.equal((await publicFeed()).mode,'read_only');
  assert.equal((await server.db.prepare("SELECT count(*) n FROM sqlite_master WHERE name LIKE 'talk_%'").first()).n,0);
  await configure({});
  for(const route of [talk,talk+'.json',talk+'/1',talk+'/1.json'])await visit(route,undefined,404);
  assert.equal((await visit('/public-entry.json')).lounge_talk,undefined);
  assert(!(await visit('/explore')).includes(talk));
  await rehearseTalk(server,origin,schema);
  assert.equal(server.externalRequests(),0);
  console.log('Lounge Talk passed');
} finally { await server.close(); }
