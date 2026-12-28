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
