import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {buildCloudflarePlanning} from './build-web-planning.mjs';
import {click,fill,ready,readText,startBetaBrowser,wait} from './web-planning-beta-browser-fixture.mjs';
import {downloadBrowserFiles} from './web-planning-cdp.mjs';
import {availablePort,startLocal} from './web-planning-local-runtime.mjs';

const answers = {
  'species-pairs':['compare_pairs','revise',['without-adelie','without-chinstrap','without-gentoo']],
  'missing-labels':['reuse_pooled','retain',['all-birds','recorded-sex']],
  'new-region':['request_region','unresolved',[]],
};

// The model is scripted. The real browser, graph, budget, CSV, OLS, validation
// and download run locally. No provider receives a request.
function model() {
  const state = {calls:[],failures:[],mode:'complete'};
  state.fetch = async request => {
    try {
      const body = await request.json();
      const input = JSON.parse(body.messages[1].content);
      const id = input.claims[0].id;
      const [operation,assessment,evidence] = answers[id];
      const first = Boolean(body.tools);
      state.calls.push([id,first ? 'choose' : 'decide']);
      assert(!JSON.stringify(body).includes('method_revision'));
      assert(!JSON.stringify(body).includes('original_sha256'));
      let delta;
      if (first && state.mode !== 'no action') {
        assert.deepEqual(body.tools.map(t => t.function.name),['website_check_scope']);
        const choice = state.mode === 'wrong operation' ? 'reuse_pooled' : operation;
        delta = {tool_calls:[{index:0,id:'call_scope',type:'function',
          function:{name:'website_check_scope',arguments:JSON.stringify({operation:choice})}}]};
      } else {
        if (!first) {
          const result = JSON.parse(body.messages.at(-1).content);
          assert.equal(result.operation,operation);
          assert.deepEqual(result.rows.map(row => row.id),evidence);
          if (operation === 'compare_pairs') assert.deepEqual(result.rows.map(row => [row.n,row.slope]),
            [[187,-199.82],[265,-201.91],[214,214.45]]);
        }
        delta = {content:JSON.stringify({claims:[{id,assessment,evidence:state.mode === 'missing citation' ? evidence.slice(1) : evidence}]})};
      }
      const event = {choices:[{index:0,delta,finish_reason:delta.tool_calls ? 'tool_calls' : 'stop'}]};
      return new Response('data: '+JSON.stringify(event)+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
    } catch (error) {state.failures.push(error); return new Response(null,{status:500});}
  };
  return state;
}

async function pick(page,file) {
  const {root} = await page.send('DOM.getDocument');
  const {nodeId} = await page.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#review-file-input'});
  await page.send('DOM.setFileInputFiles',{nodeId,files:[file]});
}

test('a successor checks a different claim and another browser reopens both records', {timeout:90000}, async t => {
  const root = await mkdtemp(path.join(tmpdir(),'palmer-successor-'));
  const cleanup = [() => rm(root,{recursive:true,force:true})];
  t.after(async () => {
    const errors = [];
    for (const close of cleanup.reverse()) try {await close();} catch (e) {errors.push(e);}
    if (errors.length) throw new AggregateError(errors,'successor test cleanup failed');
  });
  const port = await availablePort(), origin = 'https://127.0.0.1:'+port;
  const study = origin+'/research/palmer-penguins';
  const bundle = path.join(root,'bundle');
  await buildCloudflarePlanning(bundle,{recipient:true});
  const code = await readFile(path.join(bundle,'worker.js'),'utf8');
  const provider = model();
  const server = await startLocal({root:path.join(root,'app'),port,code,initialize:false,bindings:{
    APP_ORIGIN:origin,PUBLIC_RECIPIENT_ORIGIN:origin,PROJECT_ENTRY_MODE:'admitted-private-v1',
    PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',AGENTIC_REVIEW_MODEL:'fixture-model',
    AGENTIC_REVIEW_TOTAL_CALLS:'24',AGENTIC_REVIEW_VISITOR_CALLS:'24',
  }});
  cleanup.push(() => server.close());
  await server.setOptions({https:true,d1Databases:{DB:'test-local',AGENTIC_REVIEW_BUDGET:'test-budget'},
    serviceBindings:{AGENTIC_REVIEW_INFERENCE:provider.fetch}});
  const budget = await server.mf.getD1Database('AGENTIC_REVIEW_BUDGET');
  const schema = await readFile(new URL('../apps/web_planning/agentic-review-budget/0001_reservations.sql',import.meta.url),'utf8');
  for (const sql of schema.split(';').filter(s => s.trim())) await budget.prepare(sql).run();

  async function open(name,fragment='') {
    const dir = path.join(root,name);
    await mkdir(dir);
    const browser = await startBetaBrowser(dir,origin,null);
    cleanup.push(() => browser.close());
    const page = await browser.publicPage();
    await page.send('Page.navigate',{url:study+fragment});
    await ready(page,'document.querySelector("#review-check")?.checkVisibility()','study loaded');
    return page;
  }
  const page = await open('editor');
  let reads = 0;
  page.handlers.push(({method,params}) => {
    if (method === 'Network.requestWillBeSent' && params.request.url === origin+'/agentic/penguins.csv') reads++;
  });
  await click(page,'#review-check');
  await click(page,'#choose-within-group-trend');
  await click(page,'#review-save');
  await ready(page,'document.querySelector("#successor-saved").checkVisibility()','saved selection');
  const dir = path.join(root,'downloads');
  await mkdir(dir);
  const save = (selector,name) => downloadBrowserFiles(page,dir,[name],wait,() => click(page,selector),name);
  const legacy = 'palmer-review-v1.json';
  await save('#review-download',legacy);
  const editorReads = reads;
  await click(page,'#successor-saved');
  const unlocked = '!document.querySelector("#successor-local").disabled';
  await ready(page,unlocked,'eight original fits rechecked');
  const checkHandoff = async view => {
    assert.deepEqual(await view.eval(`Array.from(document.querySelectorAll('#successor .successor-columns :is(h3,summary) .fold-mark'),
      icon => [icon.classList[1], icon.getAttribute('aria-hidden')])`),
      [['fold-prior','true'],['fold-source','true'],['fold-question','true']]);
  };
  await checkHandoff(page);
  assert(await page.eval(`document.querySelector('#successor-local.primary')?.nextElementSibling?.id === 'successor-ask' &&
    document.querySelector('#successor-cost').checkVisibility() && !document.querySelector('#successor-ask').disabled`));
  assert.equal(await page.eval('document.querySelectorAll("#successor-fits tbody tr").length'),8);
  assert.match(await readText(page,'#successor-claims'),/not selected/);
  assert.deepEqual(provider.calls,[]);
  const baselineReads = reads;
  assert.equal(baselineReads,editorReads+1);
  for (const mode of ['wrong operation','no action','missing citation']) {
    provider.mode = mode;
    await click(page,'#successor-ask');
    await ready(page,unlocked,'agent stopped');
    assert.match(await readText(page,'#successor-status'),/incomplete/);
    assert(await page.eval('document.querySelector("#successor-result").hidden && document.querySelector("#successor-download").disabled'));
    assert.equal(reads,baselineReads);
  }

  // A failed second opinion cannot erase, adopt or relabel a checked local result.
  await click(page,'#successor-local');
  await ready(page,unlocked,'pair fits checked in the browser');
  const finding = await readText(page,'#successor-finding');
  assert.match(finding,/\+214\.45/);
  await click(page,'#successor-choose');
  provider.mode = 'missing citation';
  await click(page,'#successor-ask');
  await ready(page,unlocked,'incomplete second opinion');
  assert.match(await readText(page,'#successor-status'),/incomplete.*Previous result · Browser check/);
  assert.equal(await readText(page,'#successor-finding'),finding);
  assert(await page.eval(`!document.querySelector('#successor-choose').checked &&
    document.querySelector('#successor-download').disabled`));
  assert.equal(reads,baselineReads);
  await click(page,'#successor-choose');
  const localFile = 'palmer-followup-species-pairs.json';
  await save('#successor-download',localFile);
  const local = JSON.parse(await readFile(path.join(dir,localFile),'utf8'));
  assert.equal(local.reviewer,null);
  assert.equal(local.decision.finding,finding);
  await rm(path.join(dir,localFile));
  await fill(page,{'#successor-question':'missing-labels'});
  assert(await page.eval(`document.querySelector('#successor-result').hidden &&
    document.querySelector('#successor-download').disabled`));

  provider.mode = 'complete';
  const names = [];
  for (const [id,[,assessment,citations]] of Object.entries(answers)) {
    await fill(page,{'#successor-question':id});
    const before = reads;
    await click(page,'#successor-ask');
    await ready(page,unlocked,'agent completed '+id);
    assert.deepEqual(provider.failures,[]);
    assert.match(await readText(page,'#successor-status'),/Agent result checked/);
    assert.deepEqual(provider.calls.slice(-2),[[id,'choose'],[id,'decide']]);
    assert.equal(reads,before);
    if (id === 'species-pairs') {
      assert.deepEqual(await page.eval(`[...document.querySelectorAll('#successor-rows tbody th')].map(cell =>
        [cell.parentElement.dataset.evidenceId,cell.firstChild.data])`),[
        ['without-adelie','Chinstrap + Gentoo'],['without-chinstrap','Adélie + Gentoo'],['without-gentoo','Adélie + Chinstrap'],
      ]);
    }
    assert(await page.eval('document.querySelector("#successor-download").disabled'));
    await click(page,'#successor-choose');
    const name = 'palmer-followup-'+id+'.json';
    await save('#successor-download',name);
    const file = JSON.parse(await readFile(path.join(dir,name),'utf8'));
    assert.deepEqual(file.original,JSON.parse(await readFile(path.join(dir,legacy),'utf8')));
    assert.deepEqual(file.original.claims.map(row => row.id),['pooled-trend']);
    assert.equal(file.decision.assessment,assessment);
    assert.deepEqual(file.decision.evidence_ids,citations);
    assert.equal(file.reviewer.route,'site');
    assert.match(file.reviewer.method_revision,/^[a-f0-9]{64}$/);
    names.push(name);
  }
  await click(page,'#successor form button');
  await ready(page,'!document.querySelector("#successor").open','return to original editor');
  assert(await page.eval('!document.querySelector("#choose-within-group-trend").checked'));
  const beforeReopen = provider.calls.length;
  const fresh = await open('successor','#review-file-input');
  let fileReads = 0;
  fresh.handlers.push(({method,params}) => {
    if (method === 'Network.requestWillBeSent' && params.request.url === origin+'/agentic/penguins.csv') fileReads++;
  });
  await fresh.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  for (const name of [legacy,...names]) {
    const initialReads = fileReads;
    await pick(fresh,path.join(dir,name));
    await ready(fresh,'document.querySelector("#successor-file").checkVisibility()','open '+name);
    await click(fresh,'#successor-file');
    await ready(fresh,unlocked,'successor sees original evidence');
    await checkHandoff(fresh);
    assert(await fresh.eval('document.querySelector("#successor").scrollWidth <= document.querySelector("#successor").clientWidth'));
    if (name === legacy) {
      await click(fresh,'#successor-local');
      await ready(fresh,unlocked,'local recalculation');
      assert.match(await readText(fresh,'#successor-finding'),/\+214\.45/);
    } else {
      assert.match(await readText(fresh,'#successor-status'),/File rechecked/);
      assert.equal(await fresh.eval('document.querySelector("#successor-question").value'),name.slice(16,-5));
      if (name === names[0]) assert.match(await readText(fresh,'#successor-rows [data-counterexample] th'),/Adélie \+ Chinstrap/);
    }
    assert.equal(fileReads,initialReads+1,'one fresh CSV verification per file');
    await click(fresh,'#successor form button');
    await ready(fresh,'!document.querySelector("#successor").open','return from file');
  }
  const changed = JSON.parse(await readFile(path.join(dir,names[0]),'utf8'));
  changed.decision.rows[2].slope *= -1;
  const bad = path.join(dir,'changed.json');
  await writeFile(bad,JSON.stringify(changed));
  await pick(fresh,bad);
  await ready(fresh,'document.querySelector("#review-file-status").dataset.state==="warning"','changed measurement rejected');
  assert(await fresh.eval('document.querySelector("#successor-file").hidden && document.querySelector("#review-saved").hidden'));
  assert.equal(provider.calls.length,beforeReopen);
  assert.deepEqual(provider.failures,[]);
  assert.equal(await budget.prepare('SELECT count(*) AS n FROM agentic_review_reservations').first('n'),provider.calls.length);
});
