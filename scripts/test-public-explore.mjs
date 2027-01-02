import assert from 'node:assert/strict';
import { test } from 'node:test';
import { locales, translate } from '../design/i18n/catalogue.mjs';
import archive from '../apps/web_planning/src/news-watch-ai-history.json' with {type:'json'};
import { newsFixture } from './web-planning-news-watch-fixture.mjs';

async function fixture(t) {
  const f=await newsFixture();
  t.after(()=>f.close());
  let outgoing=0;
  t.mock.method(globalThis,'fetch',async()=>{ outgoing++; throw Error('Unexpected external request'); });
  t.after(()=>assert.equal(outgoing,0));
  const search=async (q,open=false)=>{
    const suffix='?'+new URLSearchParams(open?{q,open:'1'}:{q});
    const response=await f.visit('/explore.json'+suffix);
    assert.equal(response.status,200,q);
    assert.equal(response.headers.get('set-cookie'),null);
    return response.json();
  };
  return {...f,search};
}

test('released Home, Lounge and Connect labels resolve to the same public destinations in HTML and JSON',async t=>{
  const {visit,search}=await fixture(t);
  const entry=await (await visit('/public-entry.json')).json();
  const lounge=await (await visit('/explore')).text();
  const targets=[
    ['home.watchStory',entry.news_watch.featured.home],
    ['home.watchStudy',entry.news_watch.featured.home],
  ];
  const connect={watch:'fallingwaterWatchTwoClips',play:'codaBridgeFlipOneBeat',check:'codaBridgeTestAClaim'};
  for(const {id,path} of entry.lounge_activities) {
    assert(lounge.includes('id="'+path.split('#')[1]+'"'));
    targets.push(['explore.'+id,path],['connect.'+connect[id],path]);
  }
  for(const {tag} of locales)for(const [key,expected] of targets) {
    const label=translate(tag,key);
    const q=key.startsWith('connect.')?label.slice(label.indexOf('·')+1).trim():label;
    const {discovery}=await search(q);
    assert.deepEqual(discovery.items.map(i=>i.action.href),[expected],tag+' '+key);
    assert(discovery.items[0].match.exact);
    const html=await (await visit('/explore?q='+encodeURIComponent(q))).text();
    assert(html.includes('href="'+expected+'"') && !html.includes('id="empty-heading"'),tag+' '+key);
  }
  for(const {tag} of locales)for(const {id,path} of entry.lounge_activities) {
    for(const suffix of ['Prompt','Next',...(id==='check'?[]:['InLounge'])]) {
      const q=translate(tag,'explore.'+id+suffix);
      assert.equal((await search(q)).discovery.items[0].action.href,path,tag+' '+q);
    }
  }
  for(const {subject,url} of entry.examples) {
    const {studies,discovery}=await search(subject);
    assert.deepEqual(studies.map(s=>s.url),[url]);
    assert.equal(discovery.items[0].action.href,url);
    assert.equal((await visit(url)).status,200);
  }
});

test('publisher precedes mentions, not units or geometry. Search stays local and bounded',async t=>{
  const {search,visit}=await fixture(t);
  const {discovery,studies,ai_history}=await search('ＭＥＴＲ');
  assert.deepEqual(studies,[]);
  assert.equal(ai_history,undefined);
  const sources=archive.nodes.filter(n=>n.source==='METR');
  const {items}=discovery;
  assert.deepEqual(items.slice(0,sources.length).map(i=>i.id),sources.map(n=>n.id));
  assert(items.slice(0,sources.length).every(i=>i.match.field==='publisher' && i.match.exact));
  assert.deepEqual(items.map(i=>i.id).sort(),archive.nodes
    .filter(n=>/\bMETR\b/i.test([n.source,n.title,n.summary].join(' '))).map(n=>n.id).sort());
  for(const item of items) {
    assert.equal(item.evidence.edition,archive.asOf);
    assert.equal(item.action.href,'/news-watch/ai-history#'+item.id);
    assert.equal(item.action.kind,'read');
  }
  assert.equal((await visit('/news-watch/ai-history')).status,200);
  assert.equal((await search('c2')).discovery.items[0].id,'c2');
  assert.equal((await search('lounge-play')).discovery.items[0].id,'play');
  assert.equal((await search('펭귄')).studies[0].url,'/research/palmer-penguins');
  assert.equal((await search('millimetre')).studies.length,1);
  const birds=await search('342');
  const row='/research/palmer-penguins#observation-all-birds';
  assert.equal(birds.discovery.items[0].evidence.url,row);
  assert.equal(birds.specimen.source_url,row);
  assert(birds.specimen.observations[0].label.includes('342'));
  assert((await (await visit('/explore?q=342')).text()).includes('href="'+row+'"'));
  assert.equal((await search('이 실험의 검산을 돕고 싶어')).discovery.status,'no_match');
  const broad=(await search('AI')).discovery;
  assert(broad.news_count>12);
  assert.equal(broad.items.filter(i=>i.kind==='news').length,12);
  assert(!JSON.stringify(broad).includes('"edges"'));
});

test('readable results survive missing listings but never count as accepting requests',async t=>{
  const {env,sql,search}=await fixture(t);
  assert.equal((await search('METR')).discovery.recruitment,'directory_disabled');
  env.PUBLIC_PROJECT_DIRECTORY_MODE='owner-listed-v1';
  const empty=await search('METR');
  assert.equal(empty.discovery.recruitment,'no_matching_requests');
  assert.equal(empty.discovery.status,'found');
  assert.equal((await search('',true)).discovery.recruitment,'none_listed');
  for(const q of ['METR','c2','play','penguin','AI history']) {
    const filtered=await search(q,true);
    assert.deepEqual(filtered.discovery.items,[]);
    assert.deepEqual(filtered.studies,[]);
    assert.equal(filtered.specimen,null);
    assert.equal(filtered.lounge_activities,undefined);
  }
  sql.exec('DROP TABLE web_planning_project_listing');
  const failed=await search('METR');
  assert.equal(failed.discovery.recruitment,'unavailable');
  assert.deepEqual(failed.discovery.items,empty.discovery.items);
  assert.equal((await search('METR',true)).discovery.status,'unknown');
});
