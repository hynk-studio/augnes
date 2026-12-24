import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { hash } from '../apps/web_planning/src/contract.ts';
import { act, admit, blocks, moderate, preview, publish, room, talkDiscovery, thread, threads } from '../apps/web_planning/src/lounge-store.ts';

const day = 86_400_000;
const endCursor = 1e12;
const run = (db,sql,...args) => db.prepare(sql).bind(...args).run();

// Measure only Talk reads. D1 first() drops metadata, so meter the same SQL via all().
async function measure(env,posts,reports) {
  let count = 0;
  function wrap(s) {
    async function all() {
      const result = await s.all();
      assert.equal(result.meta.rows_written,0);
      count += result.meta.rows_read;
      return result;
    }
    return {bind:(...values)=>wrap(s.bind(...values)),all,first:async()=>(await all()).results[0]??null};
  }
  const site = {...env,LOUNGE_DB:{prepare:sql=>wrap(env.LOUNGE_DB.prepare(sql))}};
  const take = () => {const result=count; count=0; return result;};
  assert.equal((await talkDiscovery(site)).writing,'read_only');
  const discovery = take();
  const list = await threads(await room(site),'all',endCursor);
  assert.equal(list.items.length,Math.min(10,posts/5));
  assert(!('first_unread' in list.items[0]));
  const catalogue = take();
  assert.equal((await thread(await room(site),posts-39)).posts.length,5);
  const detail = take();
  const member = await admit(await room(site),'agent','agent1');
  assert.equal(member.limits.topics_left,1);
  assert.equal(member.limits.replies_left,4);
  await blocks(member);
  const fresh = await threads(member,'new',endCursor,member.speaker);
  assert.equal(fresh.items[0].first_unread,posts-8);
  const personal = take();
  // Compare the complete paginated result, including threads joined by a reply.
  const expected = Array.from({length:posts/5},(_,i)=>posts-4-5*i)
    .filter(id=>Array.from({length:5},(_,i)=>id+i).some(post=>post%8===1));
  for(const feed of ['mine','new']) {
    const ids = [];
    let cursor = endCursor;
    do {
      const page = await threads({...member,db:env.LOUNGE_DB},feed,cursor,member.speaker);
      ids.push(...page.items.map(item=>item.id));
      assert(!page.next_before || page.next_before<cursor);
      cursor=page.next_before;
    } while(cursor);
    assert.deepEqual(ids,expected);
  }
  const rows = {discovery,catalogue,detail,personal};
  console.log('Talk D1 rows read', {posts,reports,...rows});
  return rows;
}

async function checkReadCost(env) {
  const db = env.LOUNGE_DB;
  const today = Math.floor(Date.now()/day)*day;
  await run(db,'INSERT INTO talk_room VALUES(1,?,?,?,?,0)',env.WORKSPACE_ID,env.APP_ORIGIN,today-day*13,today+day);
  await db.batch(Array.from({length:8},(_,i)=>db.prepare(
    "INSERT INTO talk_speaker(alias,kind,credential) VALUES(?,'agent',?)")
    .bind('Test'+(i+1),hash('lounge-v1/agent/'+env.APP_ORIGIN+'/agent'+(i+1)))));
  // Hold today's volume constant while adding thirteen older days.
  let small;
  for(let d=0;d<14;d++) {
    await db.batch(Array.from({length:40},(_,i)=>{
      const id=d*40+i+1, offset=i%5;
      return db.prepare('INSERT INTO talk_post(id,root,speaker,operation,digest,title,body,created) VALUES(?,?,?,?,?,?,?,?)')
        .bind(id,offset?id-offset:null,i%8+1,randomUUID(),hash('test'+id),offset?null:'題'.repeat(70),'가'.repeat(500),
          today-(13-d)*day+i*60_000);
    }));
    if(d===0) {
      await run(db,'UPDATE talk_post SET created=created+?',13*day);
      small = await measure(env,40,0);
      await run(db,'UPDATE talk_post SET created=created-?',13*day);
    }
  }
  const full = await measure(env,560,0);
  await db.batch(Array.from({length:40},(_,i)=>db.prepare(
    "INSERT INTO talk_report VALUES(?,1,?,'Other',?)").bind(521+i,1+(i+1)%8,Date.now()-1000)));
  const pending = await measure(env,560,40);
  // Leave headroom for small differences in SQLite row accounting.
  assert(full.discovery<=small.discovery+10);
  for(const r of [small,full,pending]) {
    assert(r.discovery<150 && r.catalogue<250 && r.detail<180 && r.personal<500);
  }
}

// Only called with disposable Miniflare bindings created by the test. Keep
// the logical copies and the restricted records outside the Worker routes.
const tables = ['talk_room','talk_speaker','talk_post','talk_seen','talk_mute','talk_report','talk_review'];
const all = async (db,sql) => (await db.prepare(sql).all()).results;
async function snapshot(db) {
  const rows = await db.batch(tables.map(name=>db.prepare('SELECT * FROM '+name+' ORDER BY rowid')));
  return Object.fromEntries(tables.map((name,i)=>[name,rows[i].results]));
}

async function replaceCopy(db,copy) {
  const clear = tables.toReversed().map(name=>db.prepare('DELETE FROM '+name));
  const insert = tables.flatMap(name=>copy[name].map(row=>{
    const values=Object.values(row);
    return db.prepare('INSERT INTO '+name+' VALUES('+values.map(()=>'?').join(',')+')').bind(...values);
  }));
  await db.batch([...clear,...insert]);
  assert.deepEqual(await all(db,'PRAGMA foreign_key_check'),[]);
  assert.deepEqual(await snapshot(db),copy);
}

async function checkRecovery(settings,source,restored) {
  const env = {...settings,LOUNGE_DB:source};
  const operator = {...env,APP_ORIGIN:'https://operator.example.test',LOUNGE_TALK:'operator-v1'};
  const now = Date.now();
  await run(source,'INSERT INTO talk_room VALUES(1,?,?,?,?,0)',env.WORKSPACE_ID,env.APP_ORIGIN,now-day*13,now+day);
  const members = [];
  for(const [i,body] of ['A note to withdraw','A reply to hide','A reply to keep'].entries()) {
    const identity = 'agent'+i;
    await run(source,"INSERT INTO talk_speaker(kind,alias,credential) VALUES('agent',?,?)",
      'Trial'+i,hash('lounge-v1/agent/'+env.APP_ORIGIN+'/'+identity));
    const m = await admit(await room(env),'agent',identity);
    const {draft,confirmation} = await preview(m,{operation_id:randomUUID(),thread:i?1:null,
      title:i?null:'Test thread',body,activity:i?null:'play'});
    await publish(m,{draft,confirmation,confirm:'publish-publicly'});
    members.push(m);
  }
  // Freeze a copy before later privacy decisions. Never route traffic to it.
  await replaceCopy(restored,await snapshot(source));
  const [author,reply,reader] = members;
  await act(reader,'seen',{thread:1,through:3});
  await act(reader,'block',{post:2,version:1});
  await act(author,'report',{post:2,version:1,reason:'Spam'});
  const desk = await room(operator,true);
  await moderate(desk,'hide',{post:2,version:1,reason:'Spam'});
  await act(author,'withdraw',{post:1,version:1,confirm:'withdraw'});
  await run(source,'UPDATE talk_speaker SET enabled=0 WHERE id=?',reply.speaker.id);
  await moderate(desk,'pause',{});
  const offline = {...settings,LOUNGE_TALK:undefined,LOUNGE_DB:restored};
  assert.equal(await talkDiscovery(offline),undefined);
  await assert.rejects(room(offline),/not_found/);
  // Compare to a frozen, authoritative source. Missing or stale evidence
  // cannot establish equivalence. A full rebuild requires that source.
  const matches = async current => !!current && current.talk_room.length===1 &&
    isDeepStrictEqual(await snapshot(restored),current);
  assert.equal(await matches(null),false);
  const current = await snapshot(source);
  assert.equal(await matches(current),false);
  assert.equal((await snapshot(restored)).talk_post[0].body,'A note to withdraw');
  await replaceCopy(restored,current);
  assert(await matches(await snapshot(source)));
  const site = await room({...settings,LOUNGE_DB:restored});
  assert.equal(site.open,false);
  const {posts,accepting} = await thread(site,1);
  assert.equal(accepting,false);
  assert.deepEqual(posts.map(p=>[p.state,p.version,p.body]),[
    ['withdrawn',2,null],['hidden',2,null],['live',1,'A reply to keep']]);
  assert(posts.slice(0,2).every(p=>p.title===null && p.activity===null && p.author===null));
  await assert.rejects(admit(site,'agent','agent1'),/lounge_invitation_required/);
  const member = await admit(site,'agent','agent2');
  assert.deepEqual(await blocks(member),[{alias:'Trial1',kind:'agent'}]);
  assert.deepEqual((await thread(site,1,member.speaker)).posts.map(p=>p.id),[1,3]);
  assert.equal((await threads(site,'mine',endCursor,member.speaker)).items[0].seen_through,3);
  await assert.rejects(moderate(await room({...operator,LOUNGE_DB:restored},true),'restore',
    {post:1,version:1,reason:'Other'}),/post_changed/);
  assert(await matches(current));
}

async function checkClosure(settings,stores,records,expectedPosts) {
  const close = Date.now()-1;
  const [db] = stores;
  for(const store of stores) {
    await run(store,'UPDATE talk_room SET starts=?,ends=?',close-14*day,close);
    assert.equal((await talkDiscovery({...settings,LOUNGE_DB:store})).writing,'read_only');
    await run(store,'UPDATE talk_speaker SET enabled=0');
    assert.deepEqual(await all(store,'SELECT id FROM talk_speaker WHERE enabled=1'),[]);
  }
  const off = {...settings,LOUNGE_TALK:undefined};
  assert.equal(await talkDiscovery(off),undefined);
  await assert.rejects(room(off),/not_found/);
  // Simulate the proposed deadlines. The test owns every database and has
  // no remote target, scheduler, saved dump or live deletion entry point.
  const empty = Object.fromEntries(tables.map(name=>[name,[]]));
  const cases = await all(db,`SELECT post,version,'report' action,reason,created FROM talk_report
    UNION ALL SELECT post,version,decision,reason,created FROM talk_review`);
  const [{total}] = await all(db,'SELECT count(*) total FROM talk_post');
  assert.equal(total,expectedPosts);
  const save = cases.map(row=>records.prepare('INSERT INTO cases VALUES(?,?,?,?,?)').bind(...Object.values(row)));
  await records.batch([...save,records.prepare('INSERT INTO totals VALUES(?)').bind(total)]);
  assert.deepEqual(await all(records,'SELECT * FROM cases ORDER BY rowid'),cases);
  assert.equal(cases.length,expectedPosts?2:0);
  async function expire(at) {
    if(at>=close+7*day)for(const store of stores)await replaceCopy(store,empty);
    if(at>=close+30*day)await run(records,'DELETE FROM cases');
    if(at>=close+90*day)await run(records,'DELETE FROM totals');
  }
  await expire(close+7*day-1);
  assert.equal((await snapshot(db)).talk_room.length,1);
  await expire(close+7*day);
  for(const store of stores)assert.deepEqual(await snapshot(store),empty);
  assert.deepEqual(await all(records,'SELECT * FROM cases ORDER BY rowid'),cases);
  await expire(close+30*day);
  assert.deepEqual(await all(records,'SELECT * FROM cases'),[]);
  assert.deepEqual(await all(records,'SELECT * FROM totals'),[{total}]);
  await expire(close+90*day);
  assert.deepEqual(await all(records,'SELECT * FROM totals'),[]);
  console.log('Talk closure verified through day 90', {posts:total,cases:cases.length});
}

export async function rehearseTalk(server,origin,schema) {
  const setup = async name => {
    const db = await server.mf.getD1Database(name);
    await db.batch(schema.replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
    return db;
  };
  const settings = {...server.env,APP_ORIGIN:origin,PUBLIC_RECIPIENT_ORIGIN:origin,PUBLIC_PROJECT_REQUEST_ORIGIN:origin,
    REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',PUBLIC_BETA_MODE:'capped-email-v1',LOUNGE_TALK:'pilot-v1'};
  await checkReadCost({...settings,LOUNGE_DB:await setup('LOAD')});
  const source = await setup('DRILL'), restored = await setup('RESTORED');
  const records = await server.mf.getD1Database('RECORDS');
  await records.batch([
    records.prepare('CREATE TABLE cases(post INTEGER,version INTEGER,action TEXT,reason TEXT,created INTEGER)'),
    records.prepare('CREATE TABLE totals(total INTEGER)')]);
  // An approved window can start and finish without a single enrollment.
  const now = Date.now();
  await run(source,'INSERT INTO talk_room VALUES(1,?,?,?,?,0)',settings.WORKSPACE_ID,origin,now-day,now+13*day);
  const empty = await room({...settings,LOUNGE_DB:source});
  assert(empty.open);
  assert.deepEqual(await threads(empty,'all',endCursor),{items:[],next_before:null});
  await assert.rejects(admit(empty,'agent','nobody'),/lounge_invitation_required/);
  await checkClosure(settings,[source],records,0);
  await checkRecovery(settings,source,restored);
  await checkClosure(settings,[source,restored],records,3);
}
