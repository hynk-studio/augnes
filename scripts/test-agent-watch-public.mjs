import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { after, before, mock, test } from 'node:test';
import { bundleWebPlanning, webRoot } from './build-web-planning.mjs';

// Synthetic percentages only. Dispatch directly to the recipient bundle without a session or DB.
const origin = 'https://watch.invalid';
const source = { revision:'a'.repeat(40), sha256:'b'.repeat(64), support:[123,111], pool:[8900,8300], supersedes:[] };
function reviewed(record) {
  const raw = JSON.stringify(record);
  const hash = createHash('sha256').update('augnes.agent-watch.support.v1\n' + raw).digest('hex');
  return { AGENT_WATCH_SUPPORT:raw, AGENT_WATCH_REVIEW:'sha256:' + hash };
}
const approved = reviewed(source);
const edition = approved.AGENT_WATCH_REVIEW.slice(7);
const outbound = mock.method(globalThis, 'fetch', () => { throw Error('Unexpected outbound fetch'); });
let worker;
before(async () => {
  const { code } = await bundleWebPlanning(path.join(webRoot,'src/recipient-worker.ts'), ['workerd']);
  ({ default:worker } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64')));
});
after(() => {
  const calls = outbound.mock.callCount();
  mock.restoreAll();
  assert.equal(calls, 0);
});

async function read(route, env=approved, status=200, method='GET') {
  assert.equal(new URL(route,origin).origin, origin);
  const response = await worker.fetch(new Request(origin + route,{ method }), {
    APP_ORIGIN:origin, PUBLIC_RECIPIENT_ORIGIN:origin, PROJECT_ENTRY_MODE:'admitted-private-v1',
    PUBLIC_SUCCESSION_MODE:'verified-email-home-v1', ...env,
  });
  assert.equal(response.status,status,route);
  assert.match(response.headers.get('cache-control'), /no-store/);
  return response;
}
const json = async (...args) => (await read(...args)).json();
const html = async (...args) => (await read(...args)).text();
const discovery = async () => (await json('/public-entry.json')).agent_watch;

test('only the reviewed observation is discoverable through public entry and Explore', async () => {
  const entry = await json('/public-entry.json');
  assert.equal(entry.schema,'augnes.public-entry.v1');
  assert.ok(entry.news_watch);
  const watch = entry.agent_watch;
  for (const query of [watch.title,'Customer Support & Service Operations','customer support','고객지원']) {
    const search = await json('/explore.json?q='+encodeURIComponent(query));
    assert.equal(search.agent_watch.json,watch.json);
  }
  for (const query of ['agent watch','에이전트 워치']) {
    const search=await json('/explore.json?q='+encodeURIComponent(query));
    assert.equal(search.agent_watch.json,watch.start.json);
  }
  assert.equal((await json('/explore.json?q=port')).agent_watch,undefined);
  assert.ok((await html('/explore?q=agent+watch')).includes('href="' + watch.start.html + '"'));
  assert.ok((await html('/explore?q=customer+support')).includes('href="' + watch.html + '"'));
  assert.equal((await json('/explore.json?open=1')).agent_watch,undefined);
  assert.equal((await json('/public-entry.json',{})).agent_watch,undefined);
  await read(watch.json,{},404);
  await read(watch.html+'?edition=latest',approved,404);
  assert.equal(await html(watch.json,approved,200,'HEAD'),'');
  assert.equal((await read(watch.json,approved,405,'POST')).headers.get('allow'),'GET, HEAD');
});

test('both denominators preserve the citation when opened as HTML, JSON and a later check', async () => {
  const sample = await json((await discovery()).json);
  assert.equal(sample.edition,'124c8e4c8654507ba91e7b34c0386a9dbe8dd665cb7676264adcce8d7c588bf0');
  assert.equal(sample.source.credit,'Anthropic (2026). Anthropic Economic Index data, release-2026-10, v1.0.');
  assert.ok(sample.source.guide.endsWith('/blob/main/v1.0/README.md'));
  assert.ok(sample.source.url.endsWith('/resolve/'+source.revision+'/v1.0/1p_api.csv'));
  for (const [basis, expected] of Object.entries({
    sample:{percent:[1.23,1.11],change_pp:-0.12}, topics:{percent:[1.382,1.337],change_pp:-0.045},
  })) {
    const data = await json(sample.bases[basis].json);
    assert.deepEqual(data.values,expected);
    assert.equal(data.coverage.provider_history,'unknown');
    assert.equal(data.edition,edition);
    assert.equal(data.basis,basis);
    const pin = data.citation;
    assert.ok(pin.text.includes(origin + pin.html) && pin.text.includes(origin + pin.check_html));
    assert.ok(pin.json.includes('/v/'+edition));
    assert.equal(pin.json,sample.bases[basis].json);
    if (basis==='sample') assert.deepEqual(data,sample);
    const page = await html(pin.html);
    assert.ok(page.includes(pin.check_html) && page.includes(pin.json));
    assert.match(await html(data.bases[basis].ko), /lang="ko"/);
    const check = await json(pin.check_json);
    assert.equal(check.basis,basis);
    assert.equal(check.state,'current');
    assert.equal(check.reusable,true);
  }
});

test('two corrections preserve both earlier checks and cite the newer source for the original months', async () => {
  const watch = await discovery();
  const original = await json(watch.json);
  const first = reviewed({...source,revision:'c'.repeat(40),sha256:'d'.repeat(64),pool:[8900,8200],
    supersedes:[edition],source:{release:'2026-11',version:'1.1'}});
  const corrected = await json(watch.json,first);
  const revision = 'e'.repeat(40);
  const latest = reviewed({...source,revision,sha256:'f'.repeat(64),support:[123,119],pool:[8900,8200],
    supersedes:[edition,corrected.edition],source:{release:'2027-01',version:'2.10'}});
  const current = await json(watch.json,latest);
  assert.deepEqual(current.months,['2026-09','2026-10']);
  assert.equal(current.source.release,'release-2027-01');
  assert.equal(current.source.version,'v2.10');
  assert.equal(current.source.credit,'Anthropic (2027). Anthropic Economic Index data, release-2027-01, v2.10.');
  assert.ok(current.source.url.endsWith('/resolve/'+revision+'/v2.10/1p_api.csv'));
  assert.ok(current.source.guide.endsWith('/blob/'+revision+'/v2.10/README.md'));
  for (const basis of ['sample','topics']) {
    const reading = await json(current.bases[basis].json,latest);
    assert.ok(reading.citation.text.includes(current.source.credit));
    assert.equal((await json(reading.citation.check_json,latest)).reusable,true);
    for (const link of [reading.citation.html,reading.bases[basis].ko]) {
      const page = await html(link,latest);
      for (const fact of [current.source.credit,current.source.url,current.source.guide]) assert.ok(page.includes(fact));
    }
    for (const [item,env] of [[original,approved],[corrected,first]]) {
      const {citation} = await json(item.bases[basis].json,env);
      const notice = await json(citation.check_json,latest);
      assert.equal(notice.state,'corrected');
      assert.equal(notice.checked_edition,item.edition);
      assert.equal(notice.basis,basis);
      assert.equal(notice.reusable,false);
      assert.equal((await json(citation.json,latest,404)).values,undefined);
    }
  }
});

test('source metadata is an exact, ordered extension for reviewed replacements only', async () => {
  const watch = await discovery();
  const meta = {release:'2026-11',version:'1.1'};
  const prior = {...source,supersedes:[edition]};
  const invalid = [null, [], 'unexpected', {}, {version:'1.1',release:'2026-11'},
    {...meta,months:['2026-10','2026-11']}, {...meta,private_notes:'never-export'},
    ...['2026-09','2026-13','2027-00','2027-1','2027-01-01',202701].map(release=>({...meta,release})),
    ...['0.1','01.1','1.01','1.','v1.0','1.0.1','1/1','1.0/other',1.1].map(version=>({...meta,version}))];
  for (const record of [{...source,source:meta},{source:meta,...prior},...invalid.map(value=>({...prior,source:value}))]) {
    const env = reviewed(record);
    assert.equal((await json('/public-entry.json',env)).agent_watch,undefined);
    const notice = await json(watch.json,env,503);
    assert.equal(notice.state,'hold');
    assert.equal(notice.reusable,false);
    assert.equal(notice.source,undefined);
  }
});

test('a correction requires explicit re-entry and an unknown address is never a correction', async () => {
  const watch = await discovery();
  const data = await json(watch.json);
  const pin = (await json(data.bases.topics.json)).citation;
  const next = reviewed({...source, revision:'c'.repeat(40), sha256:'d'.repeat(64), support:[123,130], supersedes:[edition]});
  assert.equal((await json(watch.json,next)).edition,next.AGENT_WATCH_REVIEW.slice(7));
  const old = await json(pin.check_json,next);
  assert.equal(old.state,'corrected');
  assert.equal(old.reusable,false);
  const page = await html(pin.html,next,404);
  assert.equal(old.current.html,watch.html+'/topics');
  assert.ok(page.includes('href="' + old.current.html + '"'));
  assert.doesNotMatch(page + await html(pin.json,next,404), /1\.382%|1\.566%|"support_bp":|"percent":|id="citation"/);
  const unknown = await json(pin.check_json.replace(edition,'f'.repeat(64)),next,404);
  assert.equal(unknown.state,'unknown');
  assert.equal(unknown.reusable,false);
});

test('pending review, mismatched inputs, extra private fields and withdrawal suppress figures', async () => {
  const pin = (await json((await discovery()).json)).citation;
  for (const env of [
    {...approved, AGENT_WATCH_REVIEW:'hold'},
    {...approved, AGENT_WATCH_REVIEW:'sha256:' + '0'.repeat(64)},
    reviewed({...source, private_notes:'never-export'}),
    reviewed({...source, pool:[0,8300]}),
    {AGENT_WATCH_REVIEW:'withdrawn'},
  ]) {
    const withdrawn = env.AGENT_WATCH_REVIEW==='withdrawn';
    const status = withdrawn ? 410 : 503;
    assert.equal((await json('/public-entry.json',env)).agent_watch,undefined);
    const check = await json(pin.check_json,env,status);
    assert.equal(check.state,withdrawn ? 'withdrawn' : 'hold');
    assert.equal(check.reusable,false);
    for (const route of [pin.html,pin.json,pin.check_html])
      assert.doesNotMatch(await html(route,env,status),/1\.23%|1\.11%|"support_bp":|"percent":|id="citation"|never-export/);
  }
});

const monthList=['2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12','2027-01'];
const shares=[21,44,72,75,106,123,111,121,150,146];
const pools=[7900,8000,8120,8300,8390,8900,8300,8450,8750,8750];
const pairs=monthList.slice(1).map((month,i)=>month==='2026-10'?source:{
  ...source,support:shares.slice(i,i+2),pool:pools.slice(i,i+2),
  source:{release:month<'2026-10'?'2026-10':month,version:'1.0'},months:monthList.slice(i,i+2),
});
function series(rows,raw=JSON.stringify({series:rows})) {
  const hash=createHash('sha256').update('augnes.agent-watch.series.v1\n'+raw).digest('hex');
  return {AGENT_WATCH_SUPPORT:raw,AGENT_WATCH_REVIEW:'sha256:'+hash};
}
const pinOf=row=>reviewed(row).AGENT_WATCH_REVIEW.slice(7);
const held=(row,i)=>({months:monthList.slice(i,i+2),hold:[pinOf(row),...row.supersedes]});

test('month links preserve the basis, pair and edition across expansion and a year boundary', async () => {
  const watch=await discovery(), env=series(pairs);
  const initial=await json(watch.json,series(pairs.slice(0,6)));
  const {timeline,...legacy}=initial;
  assert.deepEqual(legacy,await json(watch.json));
  assert.equal(await html(legacy.citation.json,env),await html(legacy.citation.json,approved));
  assert.equal(timeline.length,7);
  for (const path of ['/m/2026-04','/m/2026-5','/m/2026-13','/m/2027-02','/m/2026-10?basis=sample'])
    await read(watch.html+path,env,404);
  for (const basis of ['sample','topics']) {
    const suffix=basis==='sample'?'':'/topics';
    const latest=await json(watch.html+suffix+'.json',env);
    assert.deepEqual(latest.months,['2026-12','2027-01']);
    assert.ok(latest.citation.text.includes('Dec 2026 to Jan 2027'));
    assert.deepEqual(latest.timeline.map(point=>point.month),monthList);
    assert.equal(latest.timeline[0].links,undefined);
    for (const [i,point] of latest.timeline.entries()) {
      if (!i) continue;
      const data=await json(point.links.json,env);
      const path=watch.html+'/m/'+point.month+suffix;
      const {timeline:live,...fixed}=await json(path+'.json',env);
      assert.deepEqual(fixed,data);
      assert.deepEqual(data.months,monthList.slice(i-1,i+1));
      assert.deepEqual(live.filter(p=>p.selected).map(p=>p.month),data.months);
      assert.equal(data.edition,pinOf(pairs[i-1]));
      assert.equal(data.basis,basis);
      assert.deepEqual(data.values.percent,[latest.timeline[i-1].percent,point.percent]);
      assert.equal(data.values.change_pp,point.change_pp);
      assert.equal(data.citation.html,point.links.html);
      assert.equal(data.bases[basis].ko,point.links.ko);
      const notice=await json(data.citation.check_json,env);
      assert.equal(notice.current.html,path);
      assert.deepEqual(notice.months,data.months);
      assert.equal(notice.reusable,true);
    }
  }
  assert.equal((await json(initial.citation.check_json,env)).state,'current');
  const april=await json(watch.html+'/m/2026-05.json',env);
  assert.ok(april.citation.text.includes('Apr to May 2026'));
  assert.ok((await html(watch.html+'/m/2026-05.ko',env)).includes(april.citation.check_html+'.ko'));
  assert.equal(await html(april.citation.json,env,200,'HEAD'),'');
  assert.equal((await read(watch.html+'/m/2026-05',env,405,'POST')).headers.get('allow'),'GET, HEAD');
});

test('dated discovery selects an approved pair, without joining mismatched years and months', async () => {
  const watch=await discovery(), env=series(pairs);
  for (const [query,month] of [['customer support April','2026-05'],['지원 2026년8월','2026-08'],
    ['2026-07','2026-07'],['Sep','2026-09'],['2027년 1월','2027-01'],['Dec 2026','2026-12'],
    ['2026-12','2026-12'],['2027-01','2027-01']]) {
    const route='/explore.json?q='+encodeURIComponent(query);
    const match=(await json(route,env)).agent_watch;
    assert.equal(match.html,watch.html+'/m/'+month);
    assert.equal((await json(match.json,env)).months[1],month);
  }
  for (const query of ['January 2026','2027년 12월','2026-03','April 2025','2026-13']) {
    assert.equal((await json('/explore.json?q='+encodeURIComponent(query),env)).agent_watch,undefined);
  }
});

test('a changed October holds both affected comparisons, then rechecks each against its own replacement', async () => {
  const watch=await discovery(), old=series(pairs);
  const active=await json(watch.json,old);
  const paused=series(pairs.map((row,i)=>[5,6].includes(i)?held(row,i):row));
  const partial=await json(watch.json,paused);
  assert.equal(partial.edition,active.edition);
  assert.deepEqual(partial.timeline[6],{month:'2026-10',percent:null});
  assert.deepEqual(partial.timeline[7],{month:'2026-11',percent:1.21});
  assert.equal((await json('/explore.json?q=October',paused)).agent_watch,undefined);
  assert.equal((await json(watch.json,series(pairs.slice(0,7).map((r,i)=>i>=5?held(r,i):r)))).edition,pinOf(pairs[4]));
  const changed=pairs.slice();
  changed[5]={...pairs[5],pool:[8900,8500],supersedes:[edition],source:{release:'2027-01',version:'1.1'}};
  changed[6]={...pairs[6],pool:[8500,8450],supersedes:[pinOf(pairs[6])],source:{release:'2027-01',version:'1.1'}};
  const replacement=series(changed);
  for (const route of [active.citation.json,active.bases.topics.json]) {
    const saved=await html(route,old);
    assert.equal(await html(route,paused),saved);
    assert.equal(await html(route,replacement),saved);
  }
  for (const i of [5,6]) {
    const path=watch.html+'/m/'+monthList[i+1]+'/topics.json';
    const {citation,months}=await json(path,old);
    for (const route of [citation.check_json,citation.json,path]) {
      const notice=await json(route,paused,503);
      assert.equal(notice.state,'hold');
      assert.equal(notice.reusable,false);
      assert.deepEqual(notice.months,months);
      assert.equal(notice.timeline,undefined);
      assert.equal(notice.values,undefined);
    }
    const check=await json(citation.check_json,replacement);
    assert.equal(check.current.json,path);
    assert.equal(check.reusable,false);
    assert.equal(check.state,'corrected');
    assert.equal((await json(citation.json,replacement,404)).values,undefined);
    const now=await json(check.current.json,replacement);
    assert.equal(now.edition,pinOf(changed[i]));
    assert.deepEqual(now.months,months);
    assert.equal(now.basis,'topics');
  }
  const all=series(pairs.map(held));
  assert.equal((await json('/public-entry.json',all)).agent_watch,undefined);
  assert.equal((await json(watch.json,all,503)).state,'hold');
  assert.equal((await json(watch.json,{...old,AGENT_WATCH_REVIEW:'withdrawn'},410)).state,'withdrawn');
});

test('a malformed series cannot release any partial values or alias saved editions', async () => {
  const watch=await discovery();
  const withFirst=record=>series([record,...pairs.slice(1)]);
  const first=pairs[0];
  const envelope=JSON.stringify({series:pairs});
  for (const env of [
    reviewed({series:pairs}), series([]),series(pairs.slice(0,5)),series(pairs.slice(1)),
    series(pairs.toReversed()),series([first,...pairs]),series([...pairs.slice(0,5),{...source,months:['2026-09','2026-10']}]),
    series([...pairs.slice(0,6),{...pairs[6],source:{release:'2026-10',version:'1.0'}}]),
    {...series(pairs),AGENT_WATCH_REVIEW:approved.AGENT_WATCH_REVIEW},
    series(null,envelope.replace('"support":','"support":[],"support":')),
    series(null,envelope.replace('{"series":','{"series":[],"series":')),
    withFirst({...first,months:['2026-04','2026-06']}),withFirst({...first,private_note:'private'}),
    withFirst({...first,source:undefined}),withFirst({...first,source:{...first.source,private_note:'private'}}),
    withFirst({...first,support:[21,45]}),withFirst({...first,pool:[7900,8200]}),
    withFirst({...first,supersedes:[edition]}),withFirst({...first,supersedes:['a'.repeat(64),'a'.repeat(64)]}),
    withFirst({months:first.months,hold:[]}),withFirst({months:first.months,hold:[edition]}),
    withFirst({...held(first,0),pool:first.pool}),withFirst({...held(first,0),months:['2026-03','2026-04']}),
    withFirst({months:first.months,hold:Array.from({length:64},(_,i)=>String(i).padStart(64,'0'))}),
  ]) {
    assert.equal((await json('/public-entry.json',env)).agent_watch,undefined);
    const data=await json(watch.json,env,503);
    assert.equal(data.state,'hold');
    assert.equal(data.timeline,undefined);
    assert.equal(data.values,undefined);
  }
});

test('rendered history follows the chosen basis and never draws through an unreviewed comparison', async () => {
  const watch=await discovery(), env=series(pairs);
  const current=await json(watch.html+'/topics.json',env);
  const page=await html(current.bases.topics.ko,env);
  assert.ok(page.includes('2026년 12월 → 2027년 1월'));
  assert.ok(page.includes('date_start ∈ {2026-12-01, 2027-01-01}'));
  assert.ok(page.includes('rel="prev" href="'+current.timeline.at(-2).links.ko+'"'));
  assert.ok(!page.includes('rel="next"'));
  for (const p of current.timeline.slice(1)) assert.ok(page.includes('href="'+p.links.ko+'"'));
  const visible=series(pairs.slice(0,6).map((r,i)=>i===3 || i===4?held(r,i):r));
  const heldPage=await html(watch.html+'/topics.ko',visible);
  const chart=heldPage.split('class="aw-plot"')[1].split('class="aw-months"')[0];
  assert.equal((chart.match(/<circle /g)||[]).length,6);
  assert.equal((chart.match(/<polygon /g)||[]).length,4);
  assert.ok(heldPage.includes('2026년 7월 → 8월 / 2026년 8월 → 9월'));
  assert.doesNotMatch(heldPage,/rel="prev"/);
  for (const i of [3,4]) assert.ok(!heldPage.includes(pinOf(pairs[i])));
  assert.ok(!(await html(watch.html)).includes('aw-chart'));
});

// Fixed supplier roster in wire order. Shares below are synthetic.
const ids=[
  '1435fa0e-a9fb-52e5-ba5c-ca24b76d4591','39405e0b-b8e2-5b7c-ace5-729b55cc1dee',
  '3a3ba6de-0edb-5c86-9d03-d5180269b1ca','3ffc4c09-9334-5bdf-91f6-a6e5f61cecfa',
  '42073483-01f2-5296-8b40-d9bc35102076','42156d02-d3e5-5a57-a309-e531a2a810d3',
  '4bba0afb-b918-5e01-b26e-fa2da661c5f9','61600610-d9a1-5a50-bb9d-a036200a56d4',
  '88e1ef49-95e9-5582-bfd4-62db852237e3','8c2a5143-11f9-5ac1-92e4-3d795f3b152e',
  'a37f732a-33c0-5535-8a42-f9a0b1e19163','a9a21c7d-9a10-5f45-80a3-b44b44cd0881',
  'd30ef852-913f-5031-a515-5adb24883390','d79c36ee-368d-5a09-a147-9d2b124cfa2a',
  'dba267ab-ee0b-52a8-b0e7-e49c39877dee','dd6275e8-d4ce-5c2a-b6da-4f55ba1f94a4',
  'e509219a-676b-5523-a84f-1479ccedb49c','f1286a7a-ec7b-55b6-b252-9606092d40cd',
  'f2dcbf38-4da5-597d-b555-82b061fa4347','facea3c8-6af6-5018-ab06-06ee2347f0d2',
];
const board='/agent-watch/compare', software='/agent-watch/software-development';
function topics(rows=pairs,edit=()=>{}) {
  const env=series(rows);
  const data={series:env.AGENT_WATCH_REVIEW.slice(7),ids:[...ids],pairs:rows.map((row,i)=>
    row.hold?null:row.support.map((n,j)=>{
      const group=ids.map((_,k)=>k===0?0:300+k);
      group[7]=n;
      group[17]=780-10*(i+j);
      group[0]=row.pool[j]-group.reduce((a,b)=>a+b);
      return group;
    }))};
  edit(data);
  const raw=JSON.stringify(data);
  const hash=createHash('sha256').update('augnes.agent-watch.topics.v1\n'+raw).digest('hex');
  return {...env,AGENT_WATCH_TOPICS:raw,AGENT_WATCH_TOPICS_REVIEW:'sha256:'+hash};
}

test('topic comparison and fixed readings agree across denominators, including a reversal', async () => {
  const env=topics();
  for (const route of ['/public-entry.json','/explore.json'])
    assert.equal((await json(route,env)).agent_watch.html,board);
  const support=await json((await discovery()).json);
  assert.equal(await html(support.citation.json,env),await html(support.citation.json));
  for (const [suffix,basis,delta] of [['','sample',-0.1],['/topics','topics',0.472]]) {
    const route=board+'/m/2026-10'+suffix;
    const view=await json(route+'.json',env);
    assert.equal(view.schema,'augnes.agent-watch.comparison.v1');
    assert.deepEqual(view.months,['2026-09','2026-10']);
    assert.equal(view.basis,basis);
    assert.deepEqual(view.rows.map(r=>r.id).sort(),ids);
    const page=await html(route+'.ko',env);
    for (const {id,topic,values,direction,links} of view.rows) {
      assert.ok(page.includes('href="'+links.ko+'"'));
      const row=await json(links.json,env);
      assert.equal(row.citation.json,links.json);
      assert.equal(row.source.selector.node_external_id,id);
      assert.equal(row.topic,topic);
      assert.equal(row.basis,basis);
      assert.deepEqual(row.months,view.months);
      assert.deepEqual(row.values,values);
      assert.equal(direction,values.change_pp>0?'up':values.change_pp<0?'down':'flat');
      if (id===ids[17]) assert.equal(values.change_pp,delta); // 0.473 if rounded before subtraction
    }
  }
});

test('absent or inconsistent topic authorization never replaces the reviewed support view', async () => {
  const watch=await discovery();
  await read(board+'.json',series(pairs),404);
  for (const env of [
    {...topics(),AGENT_WATCH_TOPICS_REVIEW:undefined},
    topics(pairs,d=>{d.ids.reverse()}),
    topics(pairs,d=>{d.pairs[0][0][0]++}),
    topics(pairs,d=>{d.pairs[0][0][7]++;d.pairs[0][0][0]--}),
    topics(pairs,d=>{d.pairs[0][1][2]++;d.pairs[0][1][0]--}),
    topics(pairs,d=>{d.pairs[0]=null}),
    topics(pairs,d=>{d.private_note='never-export'}),
  ]) {
    assert.equal((await json('/public-entry.json',env)).agent_watch.html,watch.html);
    for (const path of [board,software])
      assert.doesNotMatch(await html(path+'.json',env,503),/"percent":|"rows":|never-export/);
  }
});

test('topic corrections hold both neighbors, reject a stale matrix and retain unaffected citations', async () => {
  const base=topics();
  const paused=topics(pairs.map((r,i)=>i===5 || i===6?held(r,i):r));
  const updated=pairs.map((r,i)=>i===5 || i===6?{...r,revision:'d'.repeat(40),sha256:'e'.repeat(64),
    supersedes:[pinOf(r)],source:{release:'2027-01',version:'1.1'}}:r);
  const fresh=topics(updated,d=>{
    for (const group of [d.pairs[5][1],d.pairs[6][0]]) { group[17]++; group[0]--; }
  });
  await read(board+'.json',{...base,...series(updated)},503);
  await read(board+'.json',{...base,AGENT_WATCH_REVIEW:'withdrawn'},410);
  const stable=(await json(software+'.json',base)).citation.json;
  for (const env of [paused,fresh]) assert.equal(await html(stable,env),await html(stable,base));
  for (const month of ['2026-10','2026-11']) {
    const path='/m/'+month+'/topics.json';
    const {citation}=await json(software+path,base);
    assert.equal((await json(board+path,paused,503)).rows,undefined);
    assert.equal((await json(citation.check_json,paused,503)).reusable,false);
    assert.equal((await json(citation.json,fresh,404)).values,undefined);
    const check=await json(citation.check_json,fresh);
    assert.equal(check.state,'corrected');
    assert.equal(check.current.json,software+path);
    assert.equal((await json(check.current.json,fresh)).source.selector.node_external_id,ids[17]);
  }
});

test('topic directions precede rounding and discovery respects month boundaries', async () => {
  const rows=pairs.map((row,i)=>({...row,pool:[i===0?9000:9091,9091]}));
  const env=topics(rows,d=>{
    for (const [i,pair] of d.pairs.entries()) for (const [j,v] of pair.entries()) {
      const n=i+j?101:100;
      v[0]+=v[17]-n;
      v[17]=n;
    }
  });
  const path=board+'/m/2026-05/topics/reversals';
  const view=await json(path+'.json',env);
  const item=view.rows.find(r=>r.id===ids[17]);
  assert.equal(item.values.change_pp,0);
  assert.equal(item.direction,'down');
  assert.equal(item.other_direction,'up');
  const fixed=await json(item.links.json,env);
  assert.ok(fixed.citation.text.includes('↓ <0.001'));
  assert.ok((await html(path,env)).includes('↓ &lt;0.001'));
  assert.equal((await json('/explore.json?q=2026-20',env)).agent_watch,undefined);
  assert.equal((await json('/explore.json?q=software+development+june',env)).agent_watch.html,software+'/m/2026-06');
  const old=await json(software+'/m/2026-10.json',env);
  assert.ok(old.source.guide.includes('/blob/'+old.source.revision+'/'));
  assert.equal((await json(old.citation.check_json,{...series(rows),AGENT_WATCH_TOPICS_REVIEW:'hold'},503)).state,'hold');
});

const trends='/agent-watch/trends';

test('trend lookup preserves the requested topic, end month and rank order', async () => {
  const search=async (query,env=topics())=>(await json('/explore.json?q='+encodeURIComponent(query),env)).agent_watch;
  assert.equal((await search('2026년 10월 순위')).html,trends+'/m/2026-10/6m/rank');
  assert.equal((await search('software development trends June')).json,trends+'/software-development/m/2026-06/1m.json');
  assert.equal(await search('trends 2030'),undefined);
  assert.equal(await search('trends',series(pairs)),undefined);
  assert.equal((await search('June')).trends.html,trends+'/m/2026-06/1m');
});

test('trend windows require every intervening pair and never substitute dates', async () => {
  const full=topics(), paused=topics(pairs.map((row,i)=>i===2?held(row,i):row));
  for (const path of ['/m/2026-09/6m','/m/2026-10/2m','/m/2027-02/1m','/m/2026-10/3m?end=2026-09'])
    await read(trends+path,full,404);
  const path=trends+'/m/2026-10/6m.json';
  await read(path,series(pairs),404);
  await read(path,{...full,AGENT_WATCH_TOPICS_REVIEW:'hold'},503);
  await read(path,{...full,AGENT_WATCH_REVIEW:'withdrawn'},410);
  assert.deepEqual((await json(path,full)).months,monthList.slice(0,7));
  // June and July are still visible via separate adjacent pairs.
  for (const slug of ['', '/software-development']) {
    const blocked=await json(trends+slug+'/m/2026-10/6m.json',paused,503);
    assert.equal(blocked.rows,undefined);
    assert.equal(blocked.context,undefined);
    const clear=await json(trends+slug+'/m/2026-10/3m.json',paused);
    assert.deepEqual(clear.months,monthList.slice(3,7));
  }
});

test('competition ranks skip ties and a peak must give back at least half a qualifying rise', async () => {
  const env=topics(pairs,d=>{
    for (const [i,pair] of d.pairs.entries()) for (const [j,v] of pair.entries()) {
      const k=i+j-3;
      if (k<0 || k>3) continue;
      for (const [id,n] of [[17,[400,450,425,450][k]],[18,[400,450,426,440][k]]]) {
        v[0]+=v[id]-n;
        v[id]=n;
      }
    }
  });
  const view=await json(trends+'/m/2026-10/3m.json',env);
  assert.equal(view.schema,'augnes.agent-watch.trends.v1');
  assert.equal(view.span,3);
  assert.equal(view.rows.length,20);
  const row=k=>view.rows.find(r=>r.id===ids[k]);
  assert.deepEqual(row(17).percent,[4,4.5,4.25,4.5]);
  assert.deepEqual(row(17).ranks,[2,2,3,2]);
  assert.deepEqual(row(19).ranks,[4,4,4,4]);
  assert.equal(row(18).rank_change,-1);
  assert.equal(row(17).pattern,'mixed');
  assert.deepEqual(row(17).turns.map(t=>[t.month,t.kind]),[['2026-08','peak'],['2026-09','trough']]);
  assert.equal(row(17).turns[0].spike,true);
  assert.equal(row(18).turns[0].spike,false);
  assert.equal(view.context.relation,'same_period');
  assert.deepEqual(view.context.months.map(m=>m.month),view.months);
  assert.ok(view.context.months.every(m=>m.events.every(e=>e.date.slice(0,7)===m.month)));
});

test('trend detail resolves each fixed comparison across the year boundary in the selected basis', async () => {
  const env=topics();
  const view=await json(trends+'/m/2027-01/3m/topics.json',env);
  assert.deepEqual(view.months,monthList.slice(-4));
  const row=view.rows.find(r=>r.id===ids[17]);
  const detail=await json(row.links.json,env);
  assert.equal(detail.basis,'topics');
  assert.equal(detail.rows.length,1);
  assert.equal(detail.rows[0].evidence.length,3);
  for (const [i,link] of detail.rows[0].evidence.entries()) {
    const fixed=await json(link.json,env);
    assert.equal(fixed.citation.json,link.json);
    assert.equal(fixed.source.selector.node_external_id,row.id);
    assert.equal(fixed.basis,detail.basis);
    assert.deepEqual(fixed.months,view.months.slice(i,i+2));
    assert.deepEqual(fixed.values.percent,row.percent.slice(i,i+2));
  }
  const single=await json(trends+'/software-development/m/2027-01/1m/topics.json',env);
  assert.deepEqual(single.months,['2026-12','2027-01']);
  assert.equal(single.rows[0].pattern,'single');
  assert.equal(single.rows[0].change_pp,-0.114);
});

test('one-month display matches the fixed pair even at three-place rounding boundaries', async () => {
  const env=topics([{...pairs[0],pool:[8000,8000]},...pairs.slice(1)],data=>{
    for (const [i,v] of data.pairs[0].entries()) {
      const n=[264,267][i];
      v[0]+=v[17]-n;
      v[17]=n;
    }
    data.pairs[1][0]=data.pairs[0][1];
  });
  const detail=await json(trends+'/software-development/m/2026-05/1m/topics.json',env);
  const [row]=detail.rows;
  const fixed=await json(row.evidence[0].json,env);
  assert.deepEqual(row.percent,fixed.values.percent);
  assert.equal(row.change_pp,fixed.values.change_pp);
});

const productPath='/agent-watch/sources';
test('product views require separate authorization, retain parent holds and reject unknown paths', async () => {
  const env=topics();
  assert.equal((await json('/public-entry.json',env)).agent_watch.source_comparison,undefined);
  assert.equal((await json('/explore.json?q=products',env)).agent_watch,undefined);
  await read(productPath+'.json',env,404);
  const raw=JSON.stringify({topics:env.AGENT_WATCH_TOPICS_REVIEW.slice(7),source:'code',values:[]});
  const hash=createHash('sha256').update('augnes.agent-watch.source.v1\n'+raw).digest('hex');
  const invalid={...env,AGENT_WATCH_CODE:raw,AGENT_WATCH_CODE_REVIEW:'sha256:'+hash};
  const route=productPath+'/m/2026-10/1m/topics/split.json';
  assert.equal((await json(route,invalid,503)).rows,undefined);
  assert.equal((await json(route,{...invalid,AGENT_WATCH_REVIEW:'withdrawn'},410)).reusable,false);
  assert.equal((await json(trends+'.json',invalid)).rows.length,20);
  for (const suffix of ['/split','/m/2026-10/4m','/m/2026-10/1m/split/topics',
    '/m/2026-10/1m/unknown','/m/2026-10/1m?basis=topics']) await read(productPath+suffix,invalid,404);
});

test('product classification uses exact separate denominators, sign conflicts outrank ties', async () => {
  // Exercise the pure projection with isolated fixtures. No synthetic grant enters the reader.
  const {code}=await bundleWebPlanning(path.join(webRoot,'src/agent-watch-sources.ts'),['workerd']);
  const {compareSources}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const detailPath=trends+'/software-development/m/2026-10/1m';
  const view=await json(detailPath+'.json',topics());
  assert.equal(view.rows[0].direction,'down');
  const product=(x,y)=>{
    const values=Array.from({length:7},(_,j)=>{
      const v=Array(20).fill(0);
      v[17]=j===6?y:x;
      v[0]=(j===6?9999:10000)-v[17];
      return v;
    });
    return {state:'current',values};
  };
  const g={code:product(1,1),chat:product(10,11),korea:{state:'off'}};
  const split=compareSources(view,g,'split');
  assert.equal(split.rows[0].pattern,'split');
  assert.equal(split.rows[0].code.direction,'flat');
  assert.ok(split.board.html.endsWith('/split'));
  const relative=await json(detailPath+'/topics.json',topics());
  const small=compareSources(relative,g,'all').rows[0].code;
  assert.equal(small.direction,'up');
  assert.equal(small.change_pp,0);
  const paired=compareSources(view,{...g,chat:product(5,4)},'split');
  assert.equal(paired.rows[0].pattern,'flat');
  assert.equal(paired.board.html,productPath+'/m/2026-10/1m');
  const down=compareSources(view,{...g,chat:product(5,4),code:product(2,1)},'all');
  assert.equal(down.rows[0].pattern,'aligned');
  const partial=compareSources(view,{...g,code:{state:'hold'}},'split');
  assert.equal(partial.rows[0].pattern,'incomplete');
  assert.equal(partial.rows[0].code,undefined);
  assert.deepEqual(partial.rows[0].api,split.rows[0].api);
});

const highlightPath='/agent-watch/highlights';
test('highlights require reviewed products and only accept complete monthly routes', async () => {
  const env=topics(pairs.slice(0,6));
  const path=highlightPath+'/m/2026-10/topics/reversed.json';
  const blocked={...env,AGENT_WATCH_CODE_REVIEW:'hold'};
  for (const query of ['highlights','주목할 변화']) {
    const search=await json('/explore.json?q='+encodeURIComponent(query),blocked);
    assert.equal(search.agent_watch,undefined);
  }
  await read(path,env,404);
  await read(path,{...env,AGENT_WATCH_KOREA_REVIEW:'hold'},404);
  for (const [input,status] of [[blocked,503],[{...blocked,AGENT_WATCH_CHAT_REVIEW:'withdrawn'},503],
    [{...env,AGENT_WATCH_CODE_REVIEW:'withdrawn'},410],[{...blocked,AGENT_WATCH_REVIEW:'withdrawn'},410]]) {
    const body=await json(path,input,status);
    assert.equal(body.rows,undefined);
    assert.equal(body.sources,undefined);
    assert.equal(body.reusable,false);
  }
  assert.equal((await json(trends+'.json',blocked)).rows.length,20);
  for (const suffix of ['/reversed','/topics','/m/2026-05','/m/2026-11','/m/2026-10/1m','/m/2026-10/aligned/topics',
    '/m/2026-10/reversed/widening','/m/2026-10/other','/m/2026-10?basis=topics'])
    await read(highlightPath+suffix,blocked,404);
});

test('monthly highlights count opposition pairs and compare both bases before rounding', async () => {
  // Isolate the projection. Synthetic product vectors never enter the recipient as grants.
  const {code}=await bundleWebPlanning(path.join(webRoot,'src/agent-watch-highlights.ts'),['workerd']);
  const {highlights,highlightRequest}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const seriesRows=pairs.slice(0,6).map(r=>({...r,pool:[8300,8300]}));
  const entries=seriesRows.map((r,i)=>({...r,months:monthList.slice(i,i+2),edition:pinOf(r)}));
  const env=topics(seriesRows,data=>{
    for (const pair of data.pairs) for (const v of pair) for (const col of [18,19]) {
      v[0]+=v[col]-v[17];
      v[col]=v[17]; // strictly declining in both bases
    }
  });
  const matrix=JSON.parse(env.AGENT_WATCH_TOPICS).pairs;
  const product=(columns,codeSample=false)=>({
    state:'current',edition,values:monthList.slice(0,7).map((_,i)=>{
      const v=Array(20).fill(0);
      columns.forEach((col,k)=>{v[17+k]=col[Math.max(0,i-4)]});
      v[0]=(codeSample && i!==5?9999:10000)-v.reduce((a,b)=>a+b);
      return v;
    }),
  });
  const grants={code:product([[10,10,11],[11,11,10],[1,1,1]],true),
    chat:product([[5,6,5],[5,6,5],[20,19,18]]),korea:{state:'off'}};
  const view=path=>highlights(entries,matrix,grants,highlightRequest(path));
  const base=highlightPath+'/m/2026-10';
  const row=(d,i)=>d.rows.find(r=>r.id===ids[i]);
  const full=view(base);
  assert.equal(highlights(entries,matrix.with(4,null),grants,highlightRequest(base)),'hold');
  assert.deepEqual(full.months,['2026-08','2026-09','2026-10']);
  assert.deepEqual(full.breaks,{api:[],code:['2026-09'],chat:[]});
  assert.deepEqual(view(highlightPath+'/m/2026-09').breaks,{api:['2026-08'],code:['2026-09'],chat:[]});
  assert.deepEqual(view(highlightPath+'/m/2026-06').breaks,{api:[],code:['2026-05'],chat:[]});
  assert.deepEqual(row(full,17).opposed,[1,2]);
  assert.equal(row(full,17).widening,true);
  assert.deepEqual(row(full,17).reversed,['chat']); // flat to up is not a reversal
  assert.deepEqual(row(full,17).sampling_flags,['widening']); // only Code crosses the previous break
  assert.equal(row(full,18).aligned,'down');
  assert.deepEqual(row(full,18).sampling_flags,[]);
  assert.deepEqual(row(full,18).changed,['code']);
  assert.equal(row(full,18).sensitive,false); // previous tie changes, flags stay the same
  assert.equal(row(full,19),undefined);
  assert.deepEqual(row(view(base+'/sensitive'),19).flags,[]);
  const adjusted=view(base+'/topics/widening.json');
  assert.equal(row(adjusted,17),undefined); // two opposed pairs in both steps
  const tiny=row(adjusted,19);
  assert.deepEqual(tiny.code.change_pp.map(Math.abs),[0,0]);
  assert.deepEqual(tiny.code.direction,['down','up']);
  assert.deepEqual(tiny.reversed,['code']);
  assert.deepEqual(tiny.opposed,[0,2]);
  assert.deepEqual(tiny.sampling_flags,['reversed','widening']);
  assert.equal(tiny.sensitive,true);
  assert.equal(adjusted.bases.sample.json,base+'/widening.json');
  for (const f of full.filters) assert.equal(view(f.links.json).rows.length,f.count);
});

const followPath='/agent-watch/followups';
test('followups require both product reviews and reject noncanonical lookbacks', async () => {
  const env=topics(pairs.slice(0,6));
  const route=followPath+'/m/2026-10/topics/brief.json';
  const blocked={...env,AGENT_WATCH_CHAT_REVIEW:'hold'};
  await read(route,env,404);
  await read(route,{...env,AGENT_WATCH_KOREA_REVIEW:'hold'},404);
  for (const [input,status] of [[blocked,503],[{...env,AGENT_WATCH_CODE_REVIEW:'withdrawn'},410],
    [{...blocked,AGENT_WATCH_REVIEW:'withdrawn'},410]]) {
    const data=await json(route,input,status);
    assert.equal(data.reusable,false);
    assert.equal(data.rows,undefined);
    assert.equal(data.sources,undefined);
    assert.equal((await json('/public-entry.json',input)).agent_watch?.followups,undefined);
  }
  for (const suffix of ['/follow','/m/2026-05','/m/2026-11','/m/2026-10/new/topics',
    '/m/2026-10/follow/brief','/m/2026-10/unknown','/m/2026-10?basis=topics'])
    await read(followPath+suffix,blocked,404);
});

test('followups use only prior comparable steps, exact changes and distinct event histories', async () => {
  const {code}=await bundleWebPlanning(path.join(webRoot,'src/agent-watch-followups.ts'),['workerd']);
  const {followups,followRequest}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const rows=pairs.slice(0,6);
  const entries=rows.map((r,i)=>({...r,months:monthList.slice(i,i+2),edition:pinOf(r)}));
  const matrix=JSON.parse(topics(rows).AGENT_WATCH_TOPICS).pairs;
  // Synthetic peers for pure calculation only. No test projection is ever published.
  const peer=columns=>({state:'current',edition,values:monthList.slice(0,7).map((_,i)=>{
    const v=ids.map((_,k)=>columns[k]?.[i]??0);
    v[0]=10000-i-v.reduce((a,b)=>a+b,0);
    return v;
  })});
  const grants={korea:{state:'off'},code:peer({17:[11,10,9,8,7,8,9]}),chat:peer({
    14:[5,4,3,2,1,2,4],15:[5,4,3,2,1,2,2],16:[5,4,6,4,3,4,3],
    17:[1,1,1,1,1,1,1],18:[10,11,12,13,14,15,14],
  })};
  const view=(end,grid=matrix)=>followups(entries,grid,grants,followRequest(followPath+'/m/2026-'+end));
  const row=(d,i)=>d.rows.find(r=>r.id===ids[i]);
  const june=view('06'), july=view('07'), sep=view('09'), oct=view('10');
  assert.equal(view('10',matrix.with(0,null)),'hold');
  assert.deepEqual(view('07',matrix.with(5,null)).rows,july.rows);
  assert.equal(row(july,17).chat.percent.length,4);
  const up='reversed:chat:up', down='reversed:chat:down';
  assert.deepEqual(row(june,16).baseline,[up]);
  assert.deepEqual(row(june,16).first,[]);
  assert.deepEqual(row(july,16).first,[down]);
  assert.deepEqual(row(sep,16).returning,[up]);
  assert.deepEqual(row(oct,16).returning,[down]);
  assert.equal(row(oct,16).outcomes[up],'reversed');
  assert.equal(row(oct,14).outcomes[up],'continued');
  assert.equal(row(oct,15).outcomes[up],'flat');
  assert.equal(row(oct,15).chat.run,0);
  const brief=view('10/brief');
  assert.ok(row(brief,16));
  assert.equal(row(brief,15),undefined); // a pause is not a switch back
  assert.equal(row(view('10/new'),16),undefined); // a returning event has been seen before
  // October rises again but the September turn crossed a Code sampling break.
  const cut=row(sep,17).code, resumed=row(oct,17).code;
  assert.deepEqual([cut.break,cut.run,cut.prior_count,cut.prior_max_pp],[true,0,0,null]);
  assert.deepEqual([resumed.run,resumed.prior_count,resumed.unusual],[1,0,false]);
  assert.equal(row(oct,17).outcomes['reversed:code:up'],'break');
  const tie=row(oct,18).chat;
  assert.deepEqual([tie.change_pp,tie.prior_max_pp,tie.unusual],[-0.01,0.01,false]);
  // 1 / (10000 - month index) rises by strictly larger amounts despite identical printed deltas.
  assert.equal(row(view('07/topics'),17).chat.unusual,false);
  const tiny=row(view('08/topics'),17).chat;
  assert.deepEqual([tiny.direction,tiny.run,tiny.prior_count],['up',4,3]);
  assert.deepEqual([tiny.change_pp,tiny.prior_max_pp,tiny.unusual],[0,0,true]);
  assert.equal(tiny.prior_peak_index,2); // prior changes all display as zero
});

const watchPath='/agent-watch/watchlist';
const watchPairs=pairs.slice(0,6);
const junePins=watchPairs.slice(0,2).map(pinOf);
const watchJune='/m/2026-06/customer-support+education/topics';
const checkJune=watchPath+'/check'+watchJune+'/v/'+junePins.join('.');

test('watchlists reject ambiguous selections and require both global product reviews', async () => {
  const env=topics(watchPairs);
  const blocked={...env,AGENT_WATCH_CHAT_REVIEW:'hold'};
  const route=watchPath+watchJune+'.json';
  await read(route,env,404);
  for (const [input,status] of [[blocked,503],[{...env,AGENT_WATCH_CODE_REVIEW:'withdrawn'},410],
    [{...blocked,AGENT_WATCH_REVIEW:'withdrawn'},410]]) {
    const data=await json(route,input,status);
    assert.equal(data.reusable,false);
    assert.equal(data.rows,undefined);
    assert.equal(data.sources,undefined);
    assert.equal((await json('/public-entry.json',input)).agent_watch?.watchlist,undefined);
  }
  for (const suffix of ['/m/2026-05/education','/m/2026-11/education','/m/2026-06/',
    '/m/2026-06/education+education','/m/2026-06/education+','/m/2026-06/education++research',
    '/m/2026-06/education+missing','/m/2026-06/education%2Bresearch','/check'+watchJune,
    watchJune+'/v/'+junePins[0],watchJune+'/v/'+junePins.join('.')+'.'+pinOf(watchPairs[2]),
    watchJune+'/v/'+junePins.join('.').toUpperCase(),watchJune+'?since=2026-07'])
    await read(watchPath+suffix,blocked,404);
});

test('saved API checks distinguish corrected pairs from unknown, held and withdrawn editions', async () => {
  const check=checkJune+'.json';
  const original=topics(watchPairs);
  const current=await json(check,original);
  assert.equal(current.schema,'augnes.agent-watch.watchlist-check.v1');
  assert.equal(current.review.state,'current');
  assert.deepEqual(current.review.pairs.map(r=>r.edition),junePins);
  assert.equal(await html(check,original,200,'HEAD'),'');
  assert.equal((await read(check,original,405,'POST')).headers.get('allow'),'GET, HEAD');
  // A corrected May affects both adjacent comparisons, even if a selected topic is unchanged.
  const revised=watchPairs.map((r,i)=>i>1?r:{...r,support:i?[45,72]:[21,45],supersedes:[pinOf(r)]});
  const replacement=topics(revised);
  const corrected=await json(check,replacement);
  assert.equal(corrected.review.state,'corrected');
  assert.deepEqual(corrected.review.pairs.map(p=>[p.month,p.checked,p.edition,p.state]),
    junePins.map((pin,i)=>[monthList[i+1],pin,pinOf(revised[i]),'corrected']));
  assert.doesNotMatch(JSON.stringify(corrected),/"(?:rows|percent|change_pp|values|pool|support)":/);
  assert.equal((await json(corrected.refreshed.json,replacement)).review.state,'current');
  for (const {slug,pairs:checks} of corrected.checks) for (const pair of checks) {
    const notice=await json(pair.check.json,replacement);
    assert.equal(notice.state,'corrected');
    assert.equal(notice.months[1],pair.month);
    assert.equal(notice.basis,'topics');
    assert.ok(pair.current.json.startsWith('/agent-watch/'+slug+'/v/'));
    assert.equal((await json(pair.current.json,replacement)).citation.json,pair.current.json);
  }
  const peerPaused={...replacement,AGENT_WATCH_CHAT_REVIEW:'hold'};
  await read(corrected.board.json,peerPaused,503);
  assert.deepEqual(await json(check,peerPaused),corrected);
  for (const suffix of ['', '.ko']) await read(checkJune+suffix,replacement);
  for (const pins of [junePins.toReversed(),[pinOf(watchPairs[3]),junePins[1]],['0'.repeat(64),junePins[1]]])
    await read(check.replace(junePins.join('.'),pins.join('.')),replacement,404);
  const paused=topics(watchPairs.map((r,i)=>i===0?held(r,i):r));
  for (const [input,status] of [[paused,503],[{...original,...series(revised)},503],
    [{...original,AGENT_WATCH_REVIEW:'withdrawn'},410]]) {
    const data=await json(check,input,status);
    assert.equal(data.reusable,false);
    assert.equal(data.review,undefined);
  }
});

test('watchlists replay intermediate changes, isolate sampling breaks and advance explicitly', async () => {
  const {code}=await bundleWebPlanning(path.join(webRoot,'src/agent-watch-watchlist.ts'),['workerd']);
  const {watchlist,watchRequest,watchReview}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const entries=watchPairs.map((r,i)=>({...r,months:monthList.slice(i,i+2),edition:pinOf(r)}));
  const matrix=JSON.parse(topics(watchPairs).AGENT_WATCH_TOPICS).pairs;
  const peer=sequence=>({state:'current',edition,values:sequence.map(n=>ids.map((_,i)=>i===17?n:i===0?10000-n:0))});
  const grants={korea:{state:'off'},code:peer([50,51,50,51,52,49,48]),chat:peer([50,51,49,51,49,49,48])};
  const view=url=>watchlist(entries,matrix,grants,watchRequest(url));
  const route=watchPath+'/m/2026-06/software-development';
  for (const bad of [route+'+software-development',route+'+missing',route+'/v/'+junePins[0]])
    assert.equal(watchRequest(bad),undefined);
  const d=view(route);
  assert.equal(watchlist(entries,matrix.with(5,null),grants,watchRequest(route)),'hold');
  assert.equal(d.review.state,'untracked');
  assert.deepEqual(d.selected,['software-development']);
  assert.equal(d.choices.find(s=>s.selected).links,undefined);
  const saved=view(d.share.json);
  assert.equal(saved.review.state,'current');
  assert.deepEqual(saved.rows,d.rows);
  const both=view(saved.choices.find(s=>s.slug==='customer-support').links.json);
  assert.deepEqual(both.rows.map(r=>r.slug),['software-development','customer-support']);
  assert.equal(both.review.state,'current');
  assert.equal(both.choices.find(s=>s.slug==='customer-support').links.json,d.share.json);
  const [row]=d.rows;
  assert.deepEqual(row.updates.map(u=>u.month),monthList.slice(3,7));
  assert.equal(row.updates[0].outcomes['reversed:chat:down'],'reversed');
  assert.equal(row.updates[2].outcomes['reversed:chat:down'],'flat');
  assert.deepEqual([d.summary.new,d.summary.sustained,d.summary.brief,d.summary.held],[1,1,1,1]);
  assert.deepEqual(row.api.breaks,['2026-08']);
  assert.deepEqual(row.code.breaks,['2026-09']);
  for (const v of [row.api,row.code]) assert.deepEqual([v.change_pp,v.direction],[null,null]);
  assert.equal(row.chat.change_pp,-0.01);
  const sep=view(d.periods.find(p=>p.since==='2026-09').links.json);
  assert.equal(sep.rows[0].api.change_pp,-0.1);
  const adjusted=view(sep.bases.topics.json);
  assert.equal(adjusted.rows[0].api.change_pp,0.472); // 0.473 if endpoints rounded first
  const next=view(adjusted.advance.json);
  assert.deepEqual([next.since,next.basis,next.review.state],['2026-10','topics','current']);
  assert.deepEqual(next.rows[0].updates,[]);
  assert.deepEqual([next.rows[0].api.change_pp,next.rows[0].api.direction],[null,null]);
  assert.equal(next.summary.new+next.summary.sustained+next.summary.brief+next.summary.held,0);
  const request=watchRequest(d.share.json);
  const changed=entries.with(0,{...entries[0],edition:'e'.repeat(64),supersedes:[junePins[0]]});
  assert.equal(watchlist(changed,matrix,grants,request).summary.corrected,1);
  assert.equal(watchReview(entries.with(0,held(watchPairs[0],0)),request),'hold');
  const unknown=watchRequest(d.share.json.replace(junePins[0],pinOf(watchPairs[3])));
  assert.equal(watchReview(entries,unknown),'unknown');
  assert.equal(watchlist(entries,matrix,grants,unknown),'unknown');
});

test('updates separate later monthly steps from previously pinned API replacements', async () => {
  const {code}=await bundleWebPlanning(path.join(webRoot,'src/agent-watch-watchlist.ts'),['workerd']);
  const {watchlist,watchRequest,watchUpdates}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const entries=watchPairs.map((r,i)=>({...r,months:monthList.slice(i,i+2),edition:pinOf(r)}));
  const matrix=JSON.parse(topics(watchPairs).AGENT_WATCH_TOPICS).pairs;
  const peer={state:'current',edition,values:monthList.map(()=>ids.map(()=>400))};
  const grants={korea:{state:'off'},code:peer,chat:peer};
  const select=(url,rows=entries)=>watchlist(rows,matrix,grants,watchRequest(url));
  const list=select(watchPath+watchJune);
  const initial=watchUpdates(list);
  assert.equal(initial.corrections,null);
  assert.equal(initial.check,null);
  assert.equal(watchRequest(list.updates.json).updates,true);
  assert.deepEqual(initial.timeline.map(e=>e.month),monthList.slice(3,7).reverse());
  for (const {month,items} of initial.timeline) {
    assert.deepEqual(items.map(r=>r.slug),list.selected);
    for (const r of items) for (const k of ['api','code','chat']) {
      const held=(k==='api' && month==='2026-08') || (k==='code' && month==='2026-09');
      const step=list.rows.find(row=>row.slug===r.slug).updates.find(u=>u.month===month)[k];
      assert.deepEqual(r[k],{break:held,change_pp:held?null:step.change_pp,direction:held?null:step.direction});
    }
  }
  const pinned=select(list.share.json);
  const tracked=watchUpdates(select(pinned.updates.json));
  assert.deepEqual(tracked.corrections,[]);
  assert.deepEqual(tracked.timeline,initial.timeline);
  assert.deepEqual(tracked.check,list.check);
  const changed=entries.with(0,{...entries[0],edition:'e'.repeat(64),supersedes:[junePins[0]]});
  const revised=watchUpdates(select(pinned.updates.json,changed));
  assert.equal(revised.corrections[0].checked,junePins[0]);
  assert.deepEqual(revised.timeline,initial.timeline);
  assert.equal(revised.advance,null);
  const advanced=watchUpdates(select(tracked.advance.json));
  assert.deepEqual(advanced.timeline,[]);
  assert.equal(advanced.advance,null);
});

test('a held updates view permits only a separate pinned API check', async () => {
  const env=topics(watchPairs);
  const path=checkJune.replace('/check/', '/updates/');
  const paused={...env,AGENT_WATCH_CODE_REVIEW:'hold'};
  const data=await json(path+'.json',paused,503);
  assert.equal(data.reusable,false);
  for (const field of ['timeline','sources','review','corrections']) assert.equal(data[field],undefined);
  assert.ok((await html(path+'.ko',paused,503)).includes('href="'+checkJune+'.ko"'));
  assert.equal((await json(checkJune+'.json',paused)).review.state,'current');
  await read(path+'.json',env,404);
  await read(path+'.json',{...paused,AGENT_WATCH_REVIEW:'withdrawn'},410);
  await read(path+'.json',paused,405,'POST');
  for (const bad of [path.replace('/updates/', '/updates/check/'),path+'?extra=1',
    path.replace('customer-support','education'),path.replace('2026-06','2026-07')])
    await read(bad,paused,404);
});

test('the API view preserves the fixed citation while isolating cross-product navigation', async () => {
  const root='/agent-watch/customer-support';
  const fixed=await json(root+'/v/'+edition+'.json');
  assert.equal(fixed.related,undefined);
  assert.equal(fixed.use,undefined);
  const api=topics(watchPairs);
  const alone=await json(root+'/m/2026-10.json',api);
  const selected=alone.timeline.at(-1);
  assert.equal(selected.related,undefined);
  assert.equal(selected.use.license_version,null);
  assert.ok(selected.use.guide.includes('/blob/'+alone.source.revision+'/'));
  assert.equal((await json(root+'/v/'+alone.edition+'.json',api)).use,undefined);
  const htmlView=await html(root+'/v/'+alone.edition+'.ko',api);
  assert.ok(htmlView.includes(selected.use.guide));
  assert.ok(!htmlView.includes('class="ax-next"'));
  const board=await json('/agent-watch/compare/m/2026-09/topics.json',api);
  assert.equal(board.related,undefined);
  const paused={...api,AGENT_WATCH_CHAT_REVIEW:'hold'};
  assert.equal((await json(root+'/m/2026-09.json',paused)).timeline.at(-2).related,undefined);
});

test('overview derives from current pairs and keeps existing fixed readings', async () => {
  const env=topics();
  const entry=(await json('/public-entry.json',env)).agent_watch;
  assert.equal(entry.html,board);
  assert.equal(entry.start.json,'/agent-watch.json');
  assert.ok((await html('/explore',env)).includes('href="'+entry.start.html+'"'));
  assert.equal((await json('/explore.json?q=agent+watch',env)).agent_watch.html,entry.start.html);
  const start=await json(entry.start.json,env);
  const view=await json(entry.json,env);
  assert.deepEqual(start.filters,view.filters);
  assert.deepEqual(start.months,view.months);
  assert.deepEqual(start.topics.map(t=>t.links),view.rows.map(t=>t.links));
  for (const [field,key] of [['increase','up'],['decrease','down']])
    assert.deepEqual(start[field],view.rows.find(t=>t.direction===key));
  assert.deepEqual(start.reversal,view.rows.find(t=>t.reversal));
  const ko=await html(entry.start.ko,env);
  for (const t of start.topics) assert.ok(ko.includes('href="'+t.links.ko+'"'));
  assert.equal(start.products,undefined);
  assert.equal(start.watchlist,undefined);
  for (const path of ['/agent-watch','/agent-watch.ko','/agent-watch.json']) {
    await read(path,{},404);
    await read(path,approved,200);
    await read(path+'?x=1',env,404);
    await read(path,env,405,'POST');
    assert.equal(await html(path,env,200,'HEAD'),'');
  }
  const paused=topics(pairs.map((r,i)=>i===pairs.length-1?held(r,i):r));
  assert.deepEqual((await json('/public-entry.json',paused)).agent_watch.start,entry.start);
  const last=await json(entry.start.json,paused);
  const [kept]=last.observations;
  assert.equal(kept.status,'last_comparable');
  assert.deepEqual(kept.period,pairs.at(-2).months);
  assert.deepEqual(kept.paused,[{months:pairs.at(-1).months,reason:'review'}]);
  assert.equal(last.topics,undefined);
  assert.equal(last.increase,undefined);
  assert.equal((await json(kept.citation.json,paused)).edition,kept.edition);
  assert.equal((await json(kept.check.json,paused)).checked_edition,kept.edition);
  assert.deepEqual((await json(kept.comparison.json,paused)).months,kept.period);
  await read(board+'/m/2027-01.json',paused,503);
});

test('model disclosure requires an independent grant and pinned payload',async()=>{
  const env=topics(), root='/agent-watch/models';
  const marker='private-model-content';
  const raw=JSON.stringify({quarters:[marker]});
  const forged=createHash('sha256').update('augnes.agent-watch.model-access.v1\n'+raw).digest('hex');
  for (const [state,extra,status] of [
    ['off',{},404],['withdrawn',{AGENT_WATCH_MODELS_REVIEW:'withdrawn'},410],
    ['hold',{AGENT_WATCH_MODELS:raw},503],
    ['hold',{AGENT_WATCH_MODELS:raw,AGENT_WATCH_MODELS_REVIEW:'sha256:'+forged},503],
  ]) {
    const e={...env,...extra};
    assert.equal((await json('/agent-watch.json',e)).models,undefined);
    assert.equal((await json('/explore.json?q=open+weights',e)).agent_watch,undefined);
    for (const path of [root,root+'/v/'+forged,root+'/check/'+forged]) {
      const result=await json(path+'.json',e,status);
      if (state!=='off') {
        assert.equal(result.state,state);
        assert.equal(result.reusable,false);
      }
      assert.equal(JSON.stringify(result).includes(marker),false);
    }
  }
});

test('independent support discovery keeps one fixed pair when the topic matrix is stale or absent',async()=>{
  for(const env of [approved,series(pairs),{...topics(),AGENT_WATCH_TOPICS_REVIEW:'hold'}]){
    const {start}= (await json('/public-entry.json',env)).agent_watch;
    const d=await json(start.json,env);
    assert.equal(d.schema,'augnes.agent-watch.directory.v1');
    assert.deepEqual(d.observations.map(r=>r.id),['api-support']);
    assert.equal(d.topics,undefined);
    const [item]=d.observations;
    assert.equal(item.comparison,undefined);
    const fixed=await json(item.citation.json,env);
    assert.equal(fixed.edition,item.edition);
    assert.deepEqual(fixed.values.percent,item.percent);
    assert.equal(fixed.values.change_pp,item.change_pp);
    assert.equal((await json(item.check.json,env)).checked_edition,item.edition);
    for(const locale of ['html','ko']){
      const main=await html(start[locale],env);
      assert.ok(main.includes('href="'+item.citation[locale]+'"'));
      assert.ok(main.includes('href="'+item.check[locale]+'"'));
    }
  }
});

test('a reviewed reason follows its own period and multiple gaps do not synthesize a new comparison',async()=>{
  const changes=pairs.map((r,i)=>i<7?r:{...held(r,i),reason:i===7?'coverage':'method'});
  const mixed=topics(changes);
  const dir=await json('/agent-watch.json',mixed);
  const [item]=dir.observations;
  assert.equal(item.edition,pinOf(pairs[6]));
  assert.deepEqual(item.paused,changes.slice(7).map(({months,reason})=>({months,reason})));
  assert.equal((await json(item.citation.json,mixed)).edition,item.edition);
  const page=await html('/agent-watch.ko',mixed);
  assert.ok(page.includes('2026년 12월 → 2027년 1월'));
  assert.ok(page.includes('2026년 10월 → 11월'));
  for(const row of changes.slice(7)) assert.ok(!page.includes(row.hold[0]));
  const wrong=topics(changes.with(-1,{...changes.at(-1),reason:'unreviewed-free-text'}));
  const stale={...mixed,AGENT_WATCH_SUPPORT:JSON.stringify({series:changes.with(-1,{...changes.at(-1),reason:'coverage'})})};
  for(const env of [wrong,stale,topics(pairs.map(held))]){
    const blocked=await json('/agent-watch.json',env,503);
    assert.equal(blocked.state,'hold');
    assert.equal(blocked.reusable,false);
    assert.deepEqual(Object.keys(blocked).sort(),['basis','coverage','reusable','schema','state']);
    assert.doesNotMatch(JSON.stringify(blocked),/unreviewed-free-text|[0-9a-f]{64}/);
    assert.equal((await json('/public-entry.json',env)).agent_watch,undefined);
  }
});

test('directory never promotes a superseded pair or uses a withdrawal as a fallback',async()=>{
  const old=(await json('/agent-watch.json')).observations[0];
  const changed=reviewed({...source,support:[113,111],supersedes:[edition]});
  const next=(await json('/agent-watch.json',changed)).observations[0];
  assert.notEqual(next.edition,old.edition);
  await read(old.citation.json,changed,404);
  const note=await json(old.check.json,changed);
  assert.equal(note.state,'corrected');
  assert.equal(note.reusable,false);
  assert.equal((await json(note.current.json,changed)).edition,next.edition);
  for(const [env,status] of [[{AGENT_WATCH_REVIEW:'withdrawn'},410],[{AGENT_WATCH_REVIEW:'hold'},503],[{},404]]){
    for(const path of ['/agent-watch.json',old.citation.json,old.check.json]){
      const blocked=await json(path,env,status);
      assert.doesNotMatch(JSON.stringify(blocked),/observations|percent|change_pp|increase|customer-support/);
    }
  }
  await read('/agent-watch/style.css',{},404);
  await read('/agent-watch/style.css?x=1',approved,404);
  await read('/agent-watch/style.css',approved,405,'POST');
  assert.equal((await read('/agent-watch/style.css')).headers.get('Content-Type'),'text/css; charset=utf-8');
});

// Synthetic levels only. The calendar and row identifiers exercise the
// supported National Q7 layout. This host cannot serve as a publication grant.
function surveyPacket() {
  const periods=Array.from({length:28},(_,i)=>{
    const at=days=>new Date(Date.parse('2025-11-03')+(14*i+days)*86400000).toISOString().slice(0,10);
    const col='AF AE AD AC AB AA Z Y X W V U T S R Q P O N M L K J I H G F E'.split(' ')[i];
    const code=i<3?202524+i:202598+i;
    const method=i<18?'sample4-ai':i<24?'sample5-ai':'sample5-si';
    return [at(0),at(13),i===2?'2025-12-31':at(31),`Response Estimates!${col}16 (BTOS ${code})`,
      'btos-q7-'+method+'-14d',400+i,50+i];
  });
  return {workbook:'b'.repeat(64),periods,supersedes:[]};
}
function surveyEnv(packet=surveyPacket()) {
  const raw=typeof packet==='string'?packet:JSON.stringify(packet);
  const hash=createHash('sha256').update('augnes.agent-watch.btos-q7.v1\n'+raw).digest('hex');
  return {AGENT_WATCH_BTOS:raw,AGENT_WATCH_BTOS_REVIEW:'preview-sha256:'+hash};
}
const business='/agent-watch/business-ai';

test('Q7 keeps reference dates, releases and uncertainty and cuts only the two method boundaries',async()=>{
  const env=surveyEnv();
  const home=await json('/agent-watch.json',env);
  const [item]=home.observations;
  assert.equal(home.access,'private_preview');
  assert.equal(item.id,'census-q7');
  assert.equal(item.points.length,28);
  assert.deepEqual(item.points.map(p=>p.percent),surveyPacket().periods.map(row=>row[5]/10));
  assert.equal(item.points[2].published,'2025-12-31');
  assert.equal(item.points[27].standard_error_location,'Response Standard Errors!E16');
  assert.equal(item.points[27].se_pp,0.77);
  assert.equal(item.change_pp,0.1);
  assert.deepEqual(item.comparisons.filter(c=>c.reason).map(c=>[c.to,c.reason,c.direction,c.change_pp]),
    [['2026-07-13','sample','hold',null],['2026-10-05','wording','hold',null]]);
  assert.equal(item.comparisons.filter(c=>c.change_pp===0.1).length,25);
  assert.deepEqual(item,await json(item.citation.json,env));
  assert.equal((await json(item.check.json,env)).checked_edition,item.edition);
  for(const query of ['Census','BTOS Q7','미국 기업 AI 활용'])
    assert.equal((await json('/explore.json?q='+encodeURIComponent(query),env)).agent_watch.html,business);
  for(const lang of ['html','ko']){
    const page=await html(item.citation[lang],env);
    assert.ok(page.includes(item.check[lang]) && page.includes(item.citation.json));
    const plot=page.split('class="awq-series"')[1].split('</figure>')[0];
    assert.equal((plot.match(/<line /g)??[]).length,25);
    assert.equal((plot.match(/<circle /g)??[]).length,28);
    assert.equal((plot.match(/data-break=/g)??[]).length,2);
  }
  await read('/agent-watch/style.css',env);
  await read(item.citation.json,env,200,'HEAD');
  await read(item.citation.json,env,405,'POST');
  await read(item.citation.json+'?period=202625',env,404);
  await read(business+'/check/'+'7'.repeat(64)+'.json',env,404);
});

test('Q7 is unavailable on other hosts and cannot be enabled through a legacy origin',async()=>{
  const env=surveyEnv(),other='https://elsewhere.invalid';
  const config={...env,APP_ORIGIN:other,PUBLIC_RECIPIENT_ORIGIN:other,PROJECT_ENTRY_MODE:'admitted-private-v1',
    PUBLIC_SUCCESSION_MODE:'verified-email-home-v1'};
  for(const [host,bindings] of [[other,config],[origin,{...config,PUBLIC_RECIPIENT_LEGACY_ORIGIN:origin}]]){
    for(const path of [business+'.json','/agent-watch.json','/agent-watch/style.css','/public-entry.json']){
      const res=await worker.fetch(new Request(host+path),bindings);
      if(path==='/public-entry.json')assert.equal((await res.json()).agent_watch,undefined);
      else assert.equal(res.status,404);
    }
  }
  const raw=env.AGENT_WATCH_BTOS;
  await read(business+'.json',{...env,AGENT_WATCH_BTOS_REVIEW:env.AGENT_WATCH_BTOS_REVIEW.slice(8)},503);
  await read(business+'.json',{AGENT_WATCH_BTOS:raw},503);
});

test('invalid survey packets fail locally even with a matching preview hash',async()=>{
  const damaged=[
    p=>p.periods.pop(),p=>p.periods.reverse(),p=>p.periods[1]=p.periods[0],
    p=>p.periods[2][2]='2026-01-01',p=>p.periods[4][1]='2026-02-30',p=>p.periods[6][3]='Q8',
    p=>p.periods[18][4]=p.periods[17][4],p=>p.periods[24][4]=p.periods[23][4],
    p=>p.periods[0][5]=1001,p=>p.periods[2][5]=0.1,p=>p.periods[3][6]=-1,p=>p.periods[4][6]=null,
    p=>p.periods[14].push('private-marker'),p=>p.supersedes=['x'],p=>p.workbook='private-marker',
    p=>p.supersedes=['4'.repeat(64),'4'.repeat(64)],p=>p.private='private-marker',
  ].map(change=>{const p=surveyPacket();change(p);return surveyEnv(p)});
  const good=surveyEnv();
  for(const testEnv of [...damaged,surveyEnv('{'),surveyEnv('x'.repeat(6145)),
      {...good,AGENT_WATCH_BTOS:good.AGENT_WATCH_BTOS+' '},
      surveyEnv(good.AGENT_WATCH_BTOS.replace('{','{"workbook":"private-marker",'))]){
    const env={...testEnv,...approved};
    const blocked=await json(business+'.json',env,503);
    assert.equal(blocked.state,'hold');
    assert.doesNotMatch(JSON.stringify(blocked),/private-marker|percent|points|workbook/);
    assert.deepEqual((await json('/agent-watch.json',env)).observations.map(o=>o.id),['api-support']);
    assert.equal((await json('/explore.json?q=btos',env)).agent_watch,undefined);
  }
});

test('independent survey and support holds, withdrawals and explicit correction never replace a citation',async()=>{
  const env={...approved,...surveyEnv()};
  const [q,a]=(await json('/agent-watch.json',env)).observations;
  for(const [state,status] of [['hold',503],['withdrawn',410]]){
    for(const [field,removed,kept] of [['AGENT_WATCH_BTOS_REVIEW',q,a],['AGENT_WATCH_REVIEW',a,q]]){
      const one={...env,[field]:state};
      assert.deepEqual((await json('/agent-watch.json',one)).observations,[kept]);
      assert.equal((await json(kept.citation.json,one)).edition,kept.edition);
      assert.equal((await json(kept.check.json,one)).reusable,true);
      await read(removed.citation.json,one,status);
      assert.equal((await json(removed.check.json,one,status)).reusable,false);
    }
    await read('/agent-watch.json',{...env,AGENT_WATCH_REVIEW:state,AGENT_WATCH_BTOS_REVIEW:state},status);
  }
  const replacement=surveyPacket();
  replacement.periods[27][5]-=2;
  const unknown={...approved,...surveyEnv(replacement)};
  assert.equal((await json(q.check.json,unknown,404)).state,'unknown');
  replacement.supersedes=[q.edition];
  const updated={...approved,...surveyEnv(replacement)};
  assert.equal((await json(q.citation.json,updated,404)).state,'corrected');
  const check=await json(q.check.json,updated);
  assert.equal(check.checked_edition,q.edition);
  assert.equal(check.state,'corrected');
  assert.equal(check.reusable,false);
  const current=await json(check.current.json,updated);
  assert.equal(current.change_pp,-0.1);
  assert.notEqual(current.edition,q.edition);
  assert.equal(current.supersedes,undefined);
  assert.equal((await json(a.check.json,updated)).reusable,true);
});

test('a reversal in the support example exposes both bases and their own fixed and recheck URLs',async()=>{
  const rows=pairs.slice(0,6).with(5,{...source,support:[123,124],pool:[8900,9900]});
  const env=topics(rows);
  const [item]=(await json('/agent-watch.json',env)).observations;
  const alt=item.within_topics;
  assert.equal(item.basis,'sample');
  assert.equal(item.change_pp,0.01);
  assert.equal(alt.reversal,true);
  assert.equal(alt.direction,'down');
  for (const view of [item,alt]) {
    const fixed=await json(view.citation.json,env);
    const notice=await json(view.check.json,env);
    assert.equal(fixed.edition,item.edition);
    assert.equal(notice.checked_edition,item.edition);
    assert.equal(notice.basis,view.basis);
    assert.equal(fixed.basis,view.basis);
    assert.deepEqual(fixed.values.percent,view.percent);
    assert.equal(fixed.values.change_pp,view.change_pp);
    assert.equal(fixed.citation.check_json,view.check.json);
    assert.equal(fixed.within_topics,undefined);
  }
  for (const [lang,suffix] of [['html',''],['ko','.ko']]){
    const page=await html('/agent-watch'+suffix,env);
    const card=page.split('id="api-support"')[1].split('</article>')[0];
    for (const view of [item,alt]) assert.ok(card.includes('href="'+view.citation[lang]+'"'));
    assert.ok(card.includes(alt.change_pp.toFixed(3)));
  }
  assert.doesNotMatch(await html('/agent-watch',topics()),/class="awd-basis"/);
  const stale={...env,AGENT_WATCH_TOPICS_REVIEW:'hold'};
  assert.equal((await json('/agent-watch.json',stale)).observations[0].within_topics,undefined);
  await read(alt.check.json,{...env,AGENT_WATCH_REVIEW:'withdrawn'},410);
});

test('held pairs keep their own reason across live API views without changing fixed JSON or disclosing pins',async()=>{
  const rows=pairs.slice(0,6).map((row,i)=>i===0?{...held(row,i),reason:'coverage'}:
    i===3?held(row,i):i===5?{...held(row,i),reason:'method'}:row);
  const env=topics(rows);
  const [item]=(await json('/agent-watch.json',env)).observations;
  const expected=[{months:rows[0].months,reason:'coverage'},{months:rows[3].months,reason:'review'},
    {months:rows[5].months,reason:'method'}];
  assert.equal(item.status,'last_comparable');
  assert.deepEqual(item.paused,expected);
  for (const path of [board,software,'/agent-watch/customer-support','/agent-watch/trends',
      '/agent-watch/trends/software-development/m/2026-09/1m/topics']){
    const live=await json(path+'.json',env);
    assert.deepEqual(live.paused,expected);
    for (const row of rows.filter(r=>r.hold))assert.ok(!JSON.stringify(live.paused).includes(row.hold[0]));
    for(const [suffix,reason] of [['.ko','측정 방법 변경'],['','Measurement method changed']]){
      const view=await html(path+suffix,env);
      assert.ok(view.includes(reason));
      assert.ok(view.includes(suffix?'부분 관측':'Partial coverage'));
    }
  }
  const pinned=await json(item.citation.json,env);
  assert.equal(pinned.paused,undefined);
  assert.deepEqual(pinned,await json(item.citation.json,topics()));
  await read('/agent-watch/trends/m/2026-10/3m.json',env,503);
  assert.equal((await json(board+'/m/2026-10.json',env,503)).paused,undefined);
});

test('the live survey names the two reference windows separately and keeps both out of held views',async()=>{
  const env={...surveyEnv(),...topics()};
  const live=await json(business+'.json',env);
  const home=await json('/agent-watch.json',env);
  assert.equal(home.business.id,live.id);
  assert.deepEqual(home.business.reference_periods,live.reference_periods);
  assert.deepEqual(live.reference_periods,[
    {start:'2026-11-02',end:'2026-11-15',published:'2026-12-03'},
    {start:'2026-11-16',end:'2026-11-29',published:'2026-12-17'},
  ]);
  assert.deepEqual(live.period,live.reference_periods.map(p=>p.start));
  assert.equal((await json(live.citation.json,env)).reference_periods,undefined);
  const off={...env,AGENT_WATCH_BTOS_REVIEW:'hold'};
  assert.equal((await json('/agent-watch.json',off)).business,undefined);
  assert.equal((await json(business+'.json',off,503)).reference_periods,undefined);
  assert.doesNotMatch(await html('/explore',off),/U\.S\. business AI use/);
  assert.doesNotMatch(await html('/explore',{...env,AGENT_WATCH_REVIEW:'withdrawn'}),/customer support in API requests/);
});
