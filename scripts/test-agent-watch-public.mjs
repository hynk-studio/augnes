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
  for (const query of [watch.title,'Customer Support & Service Operations','customer support','고객지원','에이전트 워치']) {
    const search = await json('/explore.json?q='+encodeURIComponent(query));
    assert.equal(search.agent_watch.json,watch.json);
  }
  assert.equal((await json('/explore.json?q=port')).agent_watch,undefined);
  assert.ok((await html('/explore?q=agent+watch')).includes('href="' + watch.html + '"'));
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
