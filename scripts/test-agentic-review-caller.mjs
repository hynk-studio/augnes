import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {bundleWebPlanning,webRoot} from './build-web-planning.mjs';
import {click,fill,readText,ready,startBetaBrowser} from './web-planning-beta-browser-fixture.mjs';
import {calculateFits,compareClaims,matchesComparison} from '../apps/web_planning/src/agentic-review-data.mjs';
import {publicAgentArtifact} from '../apps/web_planning/src/agentic-review-site.ts';
import {methodURL,prepareReview,checkAnswer,runScopeReview,localReview} from '../examples/palmer-scope-review/caller.mjs';
import expected from '../examples/palmer-scope-review/expected.json' with {type:'json'};
import sample from '../examples/palmer-scope-review/sample.json' with {type:'json'};
import bundled from '../examples/palmer-scope-review/scope_review.network.json' with {type:'json'};

const base = new URL('./',methodURL);
const paths = ['agent-manifest.json','scope_review.network.json','links.json'].map(name => new URL(name,base).href);
const env = {APP_ORIGIN:base.origin};
const artifact = url => publicAgentArtifact(new URL(url).pathname,env);
const digest = graph => createHash('sha256').update(JSON.stringify(graph)).digest('hex');

test('the standalone input, method and expected answer match the public edition',async () => {
  const csv = await readFile(path.join(webRoot,'src/agentic-review-data.csv.txt'));
  assert.deepEqual(sample,await calculateFits(csv));
  assert.deepEqual(bundled,artifact(paths[1]));
  assert.deepEqual(localReview(),expected);
  assert(matchesComparison(expected,compareClaims(sample)));
});

test('only approval permits the three definition reads and a caller supplies the reviewer',async t => {
  const calls = [];
  const graph = {...bundled,llm_config:{model_name:'publisher-choice'}};
  t.mock.method(globalThis,'fetch',async (url,options) => {
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.redirect,'error');
    assert.equal(options.body,undefined);
    calls.push(url.href);
    return Response.json(url.href === paths[1] ? graph : artifact(url));
  });
  const local = await prepareReview();
  assert.equal(local.method_revision,digest(bundled));
  for (const choice of [false,undefined,'yes']) await assert.rejects(
    prepareReview({approveContact:() => choice}),/declined/);
  assert.deepEqual(calls,[]);
  let completions = 0;
  const result = await runScopeReview({
    approveContact:urls => {assert.deepEqual(urls,paths);return true;},
    complete:messages => {
      completions++;
      assert.deepEqual(messages,[{role:'system',content:bundled.tools[0].instructions},
        {role:'user',content:JSON.stringify(sample)}]);
      return JSON.stringify(expected);
    },
  });
  assert.equal(completions,1);
  assert.deepEqual(calls,paths);
  assert.deepEqual(result,{source:methodURL,method_revision:digest(graph),proposal:expected});
});

test('a changed method never reaches the caller’s model or silently falls back',async t => {
  let change;
  t.mock.method(globalThis,'fetch',async url => {
    const value = structuredClone(artifact(url));
    change(value);
    return Response.json(value);
  });
  let calls = 0;
  for (change of [
    value => {if (value.networks?.[0]) value.networks[0].hocon = 'https://other.example/reviewer';},
    value => {if (value.tools) value.tools[0].instructions += 'extra';},
    value => {if (value.tools) value.tools[0].tools.push('extra');},
    value => {if (value.version) value.networks.scope_review.partner = 'other';},
  ]) {
    await assert.rejects(runScopeReview({approveContact:() => true,complete:() => {calls++;return expected;}}),
      /changed|differs/);
  }
  assert.equal(calls,0);
});

test('the caller checks both judgments and the entire citation set, independent of order',() => {
  const swapped = structuredClone(expected);
  swapped.claims.reverse()[0].evidence.reverse();
  assert.deepEqual(checkAnswer(swapped),expected);
  for (const mutate of [
    v => v.claims.pop(),v => v.claims[1].assessment = 'retain',v => v.claims[0].evidence.pop(),
    v => v.claims[0].evidence[0] = 'invented',v => v.claims[0].evidence[0] = 'recorded-sex',
    v => v.claims[0].id = v.claims[1].id,v => v.notes = 'extra',
  ]) {
    const bad = structuredClone(expected);
    mutate(bad);
    assert.throws(() => checkAnswer(bad));
  }
});

// A separate origin serves the unmodified example. Chromium requests the
// publisher's three files from the bundled Worker handler through CDP.
// Both origins stay inside this test. No model provider or live site is used.
test('a second browser origin can decline, load once and check a pasted answer',{timeout:45000},async t => {
  const {code} = await bundleWebPlanning(path.join(webRoot,'src/agentic-review-http.ts'),['workerd']);
  const {agenticReviewResponse} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const origin = 'https://field-notes.example.test';
  const root = await mkdtemp(path.join(tmpdir(),'palmer-caller-'));
  let browser;
  t.after(async () => {
    try { await browser?.close(); }
    finally { await rm(root,{recursive:true,force:true}); }
  });
  browser = await startBetaBrowser(root,origin,null);
  const page = await browser.publicPage();
  const calls = [], errors = [];
  const types = {'/index.html':'text/html','/caller.mjs':'text/javascript','/page.mjs':'text/javascript',
    '/sample.json':'application/json','/scope_review.network.json':'application/json'};
  async function serve({request,requestId}) {
    const url = new URL(request.url);
    let response;
    if (url.origin === origin && Object.hasOwn(types,url.pathname)) {
      const resource = new URL('../examples/palmer-scope-review'+url.pathname,import.meta.url);
      response = new Response(await readFile(resource),{headers:{'content-type':types[url.pathname]+'; charset=utf-8'}});
    } else {
      calls.push(request.url);
      assert(paths.includes(request.url));
      assert.equal(request.method,'GET');
      assert.equal(request.postData,undefined);
      const headers = new Headers(request.headers);
      assert.equal(headers.get('origin'),origin);
      for (const field of ['cookie','authorization','referer']) assert(!headers.has(field));
      response = await agenticReviewResponse(new Request(url,{headers}),url,env);
      assert.equal(response.status,200);
      assert.equal(response.headers.get('access-control-allow-origin'),'*');
    }
    await page.send('Fetch.fulfillRequest',{requestId,responseCode:response.status,
      responseHeaders:[...response.headers].map(([name,value]) => ({name,value})),
      body:Buffer.from(await response.arrayBuffer()).toString('base64')});
  }
  page.handlers.push(({method,params}) => {
    if (method === 'Fetch.requestPaused') void serve(params).catch(error => {
      errors.push(error);
      return page.send('Fetch.failRequest',{requestId:params.requestId,errorReason:'Failed'}).catch(() => {});
    });
  });
  await page.send('Fetch.enable',{patterns:[{urlPattern:'https://*'}]});
  await page.send('Page.navigate',{url:origin+'/index.html'});
  await click(page,'#baseline');
  assert.equal(await page.eval('document.querySelectorAll("#results p").length'),2);
  await click(page,'#connect');
  assert.match(await readText(page,'#consent'),/https:\/\/augnes\.com/);
  await click(page,'#deny');
  await ready(page,'!document.querySelector("#connect").disabled','declined');
  assert.deepEqual(calls,[]);
  await click(page,'#connect');
  await click(page,'#allow');
  await ready(page,'!document.querySelector("#connect").disabled','definition checked');
  assert.deepEqual(errors,[]);
  assert.deepEqual(calls,paths);
  await click(page,'details:has(#digest) > summary');
  assert.equal(await readText(page,'#digest'),digest(bundled));
  await click(page,'#own summary');
  const bad = structuredClone(expected);
  bad.claims[1].evidence.pop();
  await fill(page,{'#answer':JSON.stringify(bad)});
  await click(page,'#check');
  assert(await page.eval('document.querySelector("#results").hidden && document.querySelector("#message").hasAttribute("data-error")'));
  await fill(page,{'#answer':JSON.stringify(expected)});
  await click(page,'#check');
  assert.equal(await page.eval('document.querySelectorAll("#results small").length'),2);
  assert.deepEqual(calls,paths);
  assert.deepEqual(errors,[]);
});
