import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { translate } from '../design/i18n/catalogue.mjs';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { click, fill, ready, readText, startBetaBrowser } from './web-planning-beta-browser-fixture.mjs';
import { CDP, downloadBrowserFiles } from './web-planning-cdp.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { comparison, digest, expectedFits, modelFixture } from './fixtures/agentic-review-model.mjs';
import { verifyPalmerConnectionChange } from './fixtures/palmer-connection-change.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';

const study = '/research/palmer-penguins';
const email = 'research-editor@example.test';
const canary = 'fixture-private-browser-cookie';
const peerPath = '/agentic/methods/scope_review';
const sha256 = value => createHash('sha256').update(value).digest('hex');

async function waitFor(check,label) {
  const until=Date.now()+12000;
  while(Date.now()<until) { if(await check())return; await delay(40); }
  throw new Error('Timed out waiting for '+label);
}

// The beta fixture signs its owner into an incognito context. This separate,
// fresh default context visits the public product without that account.
async function publicTab(owner) {
  const debug='http://'+new URL(owner.ws.url).host;
  const created=await fetch(debug+'/json/new?about:blank',{method:'PUT'}).then(r=>r.json());
  const page=await new CDP(created.webSocketDebuggerUrl).open();
  await page.send('Page.enable');
  await page.send('Network.enable');
  await page.send('Security.setIgnoreCertificateErrors',{ignore:true});
  return page;
}

async function checkStudyDiscovery(server, origin, caller) {
  // Follow the entry document's declaration through the built recipient Worker.
  const read = (path,method='GET',headers={}) => server.mf.dispatchFetch(origin+path,
    {method,headers:{Origin:caller,...headers},redirect:'manual'});
  const page = await read(study);
  assert.equal(page.status,200);
  assert.equal(page.headers.get('Access-Control-Allow-Origin'),null);
  assert.equal(page.headers.get('Set-Cookie'),null);
  const html = await page.text();
  assert.equal(html,await (await server.mf.dispatchFetch(origin+study)).text());
  const manifest = html.match(/<link rel="agent-manifest" href="([^"]+)"/)?.[1];
  assert.equal(manifest,'/agentic/agent-manifest.json');
  const response = await read(manifest);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*');
  assert.ok((await response.json()).networks.length);
  const head = await read(study,'HEAD');
  assert.equal(head.status,200);
  assert.equal(await head.text(),'');
  for (const args of [
    [study,'POST'],[study,'OPTIONS'],[study+'?utm_source=example'],[study+'/agent-manifest.json'],
    ['/research/openrefine-recipes'],['/account/overview'],['/agentic/penguins.csv'],
    [study,'GET',{Cookie:'example=1'}],[study,'GET',{Authorization:'Bearer example'}],
    [study,'GET',{'x-web-planning-project':'example'}],
  ]) {
    const denied = await read(...args);
    assert.equal(denied.status,403,args[0]);
    assert.equal(denied.headers.get('Access-Control-Allow-Origin'),null);
    await denied.text();
  }
}

async function checkReadingNavigation(page, origin) {
  const wideDrawing = selector => page.eval(`(() => {
    const line = document.querySelector(${JSON.stringify(selector)});
    const drawing = line.querySelector('svg').getBoundingClientRect();
    return drawing.width >= line.clientWidth - 1 &&
      [...line.querySelectorAll('div')].every(label => label.getBoundingClientRect().bottom <= drawing.top);
  })()`);
  const selected = (id, target) => ready(page, `
    location.hash === '#${target}-${id}' &&
    document.querySelector('.record-evidence a[aria-current="location"]')?.id === 'observation-${id}' &&
    (!document.querySelector('.fold-cases') || document.querySelector('[data-run]:not([hidden])')?.dataset.run === '${id}') &&
    document.querySelectorAll('.record-annotation details[open]').length === 1 &&
    document.querySelector('.record-annotation details[open] p')?.id === 'note-${id}'`,
    target + ' restores ' + id);
  for (const [path, ids] of [
    ['/research/openrefine-recipes', ['complete','missing-column','material-only']],
    [study, ['all-birds','recorded-sex','six-groups']],
    ['/research/stories260k', ['designated','last-word']],
  ]) {
    for (const id of ids) {
      await page.send('Page.navigate',{url:origin+path+'#observation-'+id});
      await selected(id,'observation');
      if (path === '/research/openrefine-recipes') {
        const expected = {complete:'2 operations run', 'missing-column':'0 operations run', 'material-only':'1 operation run'};
        const label = await readText(page, '.fold-cases [data-run]:not([hidden]) .fold-line > div:last-child');
        assert.equal(label.replace(/\s+/g, ' '), expected[id]);
      }
      assert(!await page.eval('document.querySelector("[data-back-to-results]").checkVisibility()'),
        'a direct citation has no search to restore on ' + path);
      await page.eval('window.beforeReload = true');
      await page.send('Page.reload',{ignoreCache:true});
      await ready(page,'!window.beforeReload && document.readyState === "complete"','reloaded citation');
      await selected(id,'observation');
      const row = await readText(page,'#observation-'+id);
      assert.equal(await readText(page,'.record-annotation details[open] summary'), row);
      const other = ids[(ids.indexOf(id)+1)%ids.length];
      await click(page,'#observation-'+other);
      await selected(other,'note');
      await page.eval('history.back()');
      await selected(id,'observation');
      await page.eval('history.forward()');
      await selected(other,'note');
      await click(page,'.record-annotation details[open] a');
      await selected(other,'observation');
      // The reader can open a closed note at the bottom of the viewport.
      // Check the actual note, since :target can still identify the old row.
      const summary = '.record-annotation details:has(#note-'+id+') summary';
      await page.eval(`document.querySelector('${summary}').scrollIntoView({block:'end'})`);
      await click(page,summary);
      await selected(id,'note');
      assert(await page.eval(`(() => {
        const bar = document.querySelector('.study-nav')?.getBoundingClientRect();
        const top = document.querySelector('${summary}').getBoundingClientRect().top;
        return top >= (bar?.top === 0 ? bar.bottom : 0) &&
          document.querySelector('#note-${id}').getBoundingClientRect().bottom <= innerHeight + 1;
      })()`), 'the chosen explanation is readable above the fold');
    }
  }
  await page.send('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  try {
    await page.send('Page.navigate',{url:origin+'/explore?q=OpenRefine'});
    await ready(page,'document.readyState === "complete" && document.querySelector("#study-results") !== null', 'desktop results');
    await page.eval('document.fonts.ready.then(() => true)');
    assert(await page.eval(`(() => {
      const list = document.querySelector('#study-results').getBoundingClientRect();
      const source = document.querySelector('.explore-catalog .public-specimen a').getBoundingClientRect();
      return source.left >= list.right && source.top >= 0 && source.bottom <= innerHeight;
    })()`),'the cited observation stays beside the results in the desktop viewport');
  } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
  await click(page,'.study-list a[href="/research/openrefine-recipes"]');
  await ready(page,'document.querySelector("[data-back-to-results]")?.checkVisibility()', 'search arrival');
  assert(await page.eval(`[...document.querySelectorAll('[data-back-to-results]')].every(link =>
    link.getBoundingClientRect().height >= 44)`), 'both return links have a full touch target');
  await page.send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
  try {
    assert(await wideDrawing('.fold-study:not([hidden]) .fold-line'), 'leave room for the gap in the stopped recipe');
  } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
  // A reload can begin after the browser commits a fragment but before
  // hashchange runs. Observe the entry at navigation time, without a sleep.
  await page.eval(`window.resultEntries = [];
    addEventListener('popstate', () => resultEntries.push([location.hash, history.state?.augnesResults?.q])); true`);
  for (const id of ['complete','missing-column']) {
    await click(page,'#observation-'+id);
    await selected(id,'note');
  }
  assert.deepEqual(await page.eval('window.resultEntries'), [
    ['#note-complete','OpenRefine'], ['#note-missing-column','OpenRefine'],
  ]);
  await page.send('Page.reload',{ignoreCache:true});
  await ready(page,'!window.resultEntries && document.readyState === "complete"', 'result reload');
  await selected('missing-column','note');
  await click(page,'[data-back-to-results]');
  await ready(page,'document.querySelector("#explore-query")?.value === "OpenRefine" && location.search === "?q=OpenRefine"',
    'search restored after multiple citations');
  await page.send('Page.navigate',{url:origin+'/explore?q=Stories260K'});
  await click(page,'.study-list a[href="/research/stories260k"]');
  await ready(page,'document.querySelector("[data-back-to-results]")?.checkVisibility()', 'Stories260K search arrival');
  await click(page,'nav [data-back-to-results]');
  await ready(page,'document.querySelector("#explore-query")?.value === "Stories260K" && location.search === "?q=Stories260K"',
    'the end of the study restores the same results as the top link');
  // Follow an ordinary citation while the optional reading script is
  // still in flight. A new hash is still the same search result.
  await page.send('Page.navigate',{url:origin+'/explore?q=Palmer'});
  let pending;
  const hold = ({method,params}) => { if (method === 'Fetch.requestPaused') pending = params.requestId; };
  page.handlers.push(hold);
  await page.send('Network.setCacheDisabled',{cacheDisabled:true});
  await page.send('Fetch.enable',{patterns:[{urlPattern:origin+'/assets/augnes/reading-*.js'}]});
  try {
    await click(page,'.study-list a[href="'+study+'"]');
    await waitFor(()=>pending,'slow reading script');
    await click(page,'#observation-recorded-sex');
    await ready(page,'location.hash === "#note-recorded-sex"', 'native citation before enhancement');
    await page.send('Fetch.continueRequest',{requestId:pending});
    await selected('recorded-sex','note');
    assert.equal(await page.eval('document.querySelector("[data-back-to-results]").href'),origin+'/explore?q=Palmer');
  } finally {
    await page.send('Fetch.disable');
    await page.send('Network.setCacheDisabled',{cacheDisabled:false});
    page.handlers.splice(page.handlers.indexOf(hold),1);
  }
  await page.send('Page.navigate',{url:origin+'/research/openrefine-recipes#observation-complete'});
  await selected('complete','observation');
  assert(!await page.eval('document.querySelector("[data-back-to-results]").checkVisibility()'));
  await page.send('Page.navigate',{url:origin+study+'#review-study'});
  await ready(page,'document.readyState === "complete" && document.getElementById("review-check")?.checkVisibility()', 'direct review');
  await page.eval('document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))))');
  assert(await page.eval(`(() => {
    const bar = document.querySelector('.study-nav').getBoundingClientRect();
    const inset = bar.top === 0 ? bar.bottom : 0;
    return ['review-heading','resume-link'].every(id => {
      const box = document.getElementById(id).getBoundingClientRect();
      return box.top >= inset - 1 && box.bottom <= innerHeight;
    });
  })()`),'direct review leaves the heading and file action visible after fonts load');
  await page.send('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:false});
  try {
    assert(await wideDrawing('.fold-review .fold-line'), 'the six branches use a full row below the two counts');
    assert(await page.eval(`(() => {
      document.querySelector('#review-study').scrollIntoView({block:'start'});
      const bar = document.querySelector('.study-nav').getBoundingClientRect();
      const previous = document.querySelector('.published-fits summary').getBoundingClientRect();
      const check = document.querySelector('#review-check').getBoundingClientRect();
      return previous.bottom <= 1 && check.top >= bar.bottom && check.bottom <= innerHeight &&
        document.elementFromPoint(check.x + check.width/2, check.y + check.height/2)?.id === 'review-check';
    })()`),'the narrow review entry shows the full check button without a sliver of the preceding disclosure');
  } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
  await page.send('Page.navigate',{url:'about:blank'});
  await ready(page,'location.href === "about:blank"', 'fresh chart test');
}

// Exercise the actual newly opened tab. A different review file can carry a
// different question even when all of its measurements match the saved review.
async function checkDraftTransfer(page, button, review, dir) {
  const endpoint='http://'+new URL(page.ws.url).host+'/json/list';
  const url=await page.eval('document.getElementById("review-blank").href');
  await page.send('Page.bringToFront');
  await page.eval(`document.querySelector('${button}').focus()`);
  for (const type of ['keyDown','keyUp']) {
    await page.send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
  }
  let target;
  await waitFor(async () => {
    const tabs=await fetch(endpoint).then(response=>response.json());
    target=tabs.find(tab=>tab.type==='page' && tab.url.split('#')[0]===url);
    return Boolean(target);
  },'new tab with clean draft URL');
  const draft=await new CDP(target.webSocketDebuggerUrl).open();
  try {
    await ready(draft,'document.getElementById("draft-state")?.dataset.state==="unsaved"', 'editable News Watch handoff');
    assert.equal(await draft.eval('location.href'),url);
    assert(await draft.eval('window.opener===null'));
    assert.equal(await draft.eval('document.getElementById("question").value'),review.next_question);
    assert.equal(await draft.eval('document.getElementById("trigger").value'),review.recheck_when);
    const name = await draft.eval('document.getElementById("edition").dataset.filename');
    await mkdir(dir);
    await downloadBrowserFiles(draft,dir,[name],waitFor,()=>click(draft,'#edition button[type=submit]'),'News Watch Markdown');
    const markdown = await readFile(path.join(dir,name),'utf8');
    assert.equal(markdown,await draft.eval('document.getElementById("edition-preview").textContent'));
    await draft.send('Emulation.setDeviceMetricsOverride',{width:320,height:720,deviceScaleFactor:1,mobile:true});
    assert(await draft.eval('document.documentElement.scrollWidth <= innerWidth'),'long digests fit a narrow page');
    for (const term of [review.next_question, review.recheck_when, review.source.revision, review.source.sha256,
      review.method_revision, study, 'OLS', 'body mass (g)', 'bill depth (mm)', '342', '333', 'species × sex']) {
      assert(markdown.includes(term),term);
    }
    assert(!markdown.includes(review.reviewer.network) && !markdown.includes(canary));
    for (const claim of review.claims) {
      for (const term of [claim.before,claim.after,claim.id,claim.disposition === 'retain' ? 'Retained' : 'Revised'])
        assert(markdown.includes(term),term);
    }
    for (const {id,n,slope} of review.evidence) {
      assert.equal(markdown.includes(id + ' · n=' + n + ' · ' + slope.toFixed(2) + ' g/mm'),
        review.claims.some(claim=>claim.evidence_ids.includes(id)),id);
    }
    return markdown;
  } finally {
    await page.send('Target.closeTarget',{targetId:target.id});
    await draft.close();
    await page.send('Page.bringToFront');
  }
}

// Hold the image past module startup. Releasing it allows the browser's
// initial fragment scroll, even if the reader has already used the chart.
async function checkEarlyChartInput(page, origin) {
  let image, script;
  const paused = ({method,params}) => {
    if (method !== 'Fetch.requestPaused') return;
    if (params.resourceType === 'Image') image = params.requestId;
    else script = params.requestId;
  };
  page.handlers.push(paused);
  await page.send('Network.setCacheDisabled',{cacheDisabled:true});
  await page.send('Fetch.enable',{patterns:[{resourceType:'Image'},{urlPattern:origin+'/agentic/review-ui.js'}]});
  try {
    await page.send('Page.navigate',{url:origin+study+'#review-file'});
    await waitFor(()=>image && script,'pending artwork and review module');
    await ready(page,'document.readyState === "interactive"','script-free chart');
    await page.eval(`(() => {
      const pooled=document.querySelector('input[name="trend"][value="pooled"]');
      pooled.focus(); pooled.click();
    })()`);
    await page.send('Fetch.continueRequest',{requestId:script});
    await ready(page,'document.querySelector("#review-receipt").textContent','local review lookup');
    await page.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))');
  } finally {
    await page.send('Fetch.disable');
    await page.send('Network.setCacheDisabled',{cacheDisabled:false});
    page.handlers.splice(page.handlers.indexOf(paused),1);
  }
  await ready(page,'document.readyState === "complete" && document.querySelector("#review-check").checkVisibility()', 'review ready');
  assert(await page.eval(`(() => {
    const plot = document.querySelector('#compare').getBoundingClientRect();
    return plot.top < innerHeight && plot.bottom > 0 && document.querySelector('input[value="pooled"]').checked &&
      !document.querySelector('#review-file').open;
  })()`),'loading the file link must not move a reader away from their chosen chart');
  await page.send('Page.navigate',{url:'about:blank'});
  await ready(page,'location.href === "about:blank"', 'fresh study navigation');
}

async function pick(page, selector, file) {
  const {root}=await page.send('DOM.getDocument');
  const {nodeId}=await page.send('DOM.querySelector',{nodeId:root.nodeId,selector});
  assert(nodeId,'file picker '+selector);
  await page.send('DOM.setFileInputFiles',{nodeId,files:[file]});
}

async function graphDigest(page,id) {
  const result=await page.send('Network.getResponseBody',{requestId:id});
  return sha256(Buffer.from(result.body,result.base64Encoded?'base64':'utf8'));
}

async function checkPlotAccess(page, grouped) {
  // Chromium can report checkVisibility() on a display:none SVG group.
  // Inspect its display and the rendered bounds of all six paths instead.
  const lines=await page.eval(`(() => {
    const fits=document.querySelector('.group-fits');
    return [getComputedStyle(fits).display!=='none', ...Array.from(fits.querySelectorAll('path'),
      path=>path.getBoundingClientRect().width>0)];
  })()`);
  assert.deepEqual(lines,Array(7).fill(grouped));
  const {nodes}=await page.send('Accessibility.getFullAXTree');
  const plot=nodes.find(n=>!n.ignored && n.role?.value==='image' && /bill depth/i.test(n.name?.value));
  assert.match(plot?.name.value,/333 birds.*pooled trend slopes down/i);
  assert.equal(/group trends/i.test(plot.name.value),grouped,'only the displayed trends are in the chart name');
  const active=nodes.filter(n=>!n.ignored && n.role?.value==='radio' &&
    n.properties.some(p=>p.name==='checked' && p.value.value==='true'));
  assert.equal(active.length,1);
  assert.equal(active[0].description?.value,await readText(page,grouped?'#group-trends':'#pooled-trend'));
}

const reviewState=tab=>tab.eval('document.querySelector("#review-state").dataset.state');
const suggestion=(tab,container='review-guidance')=>tab.eval(`document.querySelector('#${container} a')?.hash || null`);

async function checkEvidenceLinks(page) {
  await page.send('Page.bringToFront');
  await ready(page,'document.hasFocus()', 'public tab receives keyboard events');
  assert.equal(await reviewState(page),'unsaved');
  assert.equal(await suggestion(page),'#choose-within-group-trend');
  assert.match(await readText(page,'#review-counts'),/8 fits checked.*2 of 2 claims selected.*1 proposed revision/);
  for (const {id,evidence} of comparison.claims) {
    const active=await page.eval(`(() => {
      document.querySelector('#review-proposals input[value="${id}"]').focus();
      return Array.from(document.querySelectorAll('#review-fits tr[data-related]'), row => {
        const ref=document.querySelector(row.querySelector('a').hash);
        return [row.dataset.evidenceId,ref.hash,ref.closest('[data-claim-id]').dataset.claimId];
      });
    })()`);
    assert.deepEqual(active,evidence.map(key=>[key,'#fit-'+key,id]));
  }
  await page.eval('document.querySelector("#fit-adelie-female a").focus()');
  assert.deepEqual(await page.eval('Array.from(document.querySelectorAll("#review-proposals a[data-related]"),a=>a.hash)'),['#fit-adelie-female']);
  await page.eval(`document.querySelector('#fit-all-birds').dispatchEvent(new PointerEvent('pointermove', {bubbles:true,pointerType:'mouse'}))`);
  assert.deepEqual(await page.eval('Array.from(document.querySelectorAll("#review-proposals a[data-related]"),a=>a.hash)'),['#fit-all-birds']);
  await page.eval(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Shift'}))`);
  assert.deepEqual(await page.eval('Array.from(document.querySelectorAll("#review-proposals a[data-related]"),a=>a.hash)'),['#fit-adelie-female']);
  assert.equal(await page.eval('document.querySelectorAll("#review-proposals input:checked").length'),2);
}

async function checkSavedSelection(page, other, root, filename, originalReview) {
  const checked=tab=>tab.eval('Array.from(document.querySelectorAll("#review-proposals input:checked"),i=>i.value)');
  // The public UI appends a different sentence for saved and history recovery.
  // Exercise the finished message, including its revision, against the real picker.
  const checkRestoreCopy=async (key,params={})=>{
    const before=await checked(page);
    for (const tag of ['ko','en']) {
      if (!await page.eval('document.querySelector(".language-trigger").checkVisibility()')) {
        await click(page,'.header-toggle');
      }
      await click(page,'.language-trigger');
      await click(page,'#intro-language [data-locale="'+tag+'"]');
      await ready(page,'document.documentElement.lang==="'+tag+'" && !document.querySelector("#intro-language:popover-open")','Palmer language '+tag);
      assert.equal(await readText(page,'#review-status'),translate(tag,key,params));
      assert.deepEqual(await checked(page),before);
    }
    if (await page.eval('document.querySelector("#header-options:popover-open") !== null')) await click(page,'.header-toggle');
  };
  const run=async (tab,action)=>{
    await click(tab,action);
    await ready(tab,'document.querySelector("#review-results").checkVisibility() && !document.querySelector("#review-check").disabled','local comparison');
  };
  const activate=async id=>{
    await page.eval(`document.getElementById("${id}").focus()`);
    for (const type of ['keyDown','keyUp']) {
      await page.send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
    }
  };
  const restore=async tab=>{
    const prior=await tab.eval('performance.timeOrigin');
    await tab.send('Page.reload',{ignoreCache:true});
    await ready(tab,`performance.timeOrigin!==${prior} && document.querySelector("#review-resume")?.checkVisibility()`,'compatible browser receipt');
    assert.deepEqual(await checked(tab),[],'viewing a receipt does not start a review');
    assert.equal(await tab.eval('document.querySelectorAll("#review-saved-claims li").length'),1);
  };
  await page.send('Page.bringToFront');
  await ready(page,'document.hasFocus()', 'review tab receives focus and animation frames');
  await run(page,'#review-resume');
  await checkRestoreCopy('palmer.verifiedResume',{n:1});
  assert.equal(await reviewState(page),'unsaved','matching the peer selection does not restore its attribution');
  await click(page,'#review-proposals input[value="pooled-trend"]');
  assert.match(await readText(page,'#review-counts'),/1 of 2 claims selected/);
  assert.match(await readText(page,'#change-pooled-trend'),/Omitted/);
  const currentDraft = await checkDraftTransfer(page,'#review-continue',
    {...originalReview,method_revision:'palmer-ols.v1', claims:[originalReview.claims[1]]},path.join(root,'current-draft'));
  assert(currentDraft.includes('not saved') && !currentDraft.includes(originalReview.method_revision));
  assert(!currentDraft.includes('Saved in this browser') && !currentDraft.includes(originalReview.claims[0].after));
  // Native section links change the reading position, never the draft or receipt.
  const receipt=await readText(page,'#review-receipt');
  assert.equal(await suggestion(page),'#review-save');
  await click(page,'#review-guidance a');
  assert.deepEqual(await checked(page),['within-group-trend']);
  assert.equal(await readText(page,'#review-receipt'),receipt);
  for (const id of ['evidence','review-current']) {
    await ready(page,`!document.querySelector('#study-links a[href="#${id}"]').hidden`, 'section available');
    if (await page.eval('document.querySelector(".study-nav button").checkVisibility()')) {
      await click(page,'.study-nav button');
    }
    await click(page,`#study-links a[href="#${id}"]`);
    await ready(page,`location.hash==='#${id}' && document.activeElement.id==='${id}' &&
      document.querySelector('#study-links a[aria-current="location"]')?.hash===location.hash`, 'reading location '+id);
    assert.deepEqual(await checked(page),['within-group-trend']);
    assert.equal(await reviewState(page),'unsaved');
    assert.equal(await readText(page,'#review-receipt'),receipt);
  }
  await run(page,'#review-check');
  assert.deepEqual(await checked(page),['within-group-trend']);
  const first=await page.send('Page.getNavigationHistory');
  await click(page,'#review-guidance a');
  await ready(page,'location.hash==="#review-save"', 'a separate visit to the save button');
  await click(page,'#choose-pooled-trend');
  await click(page,'#choose-within-group-trend');
  assert.deepEqual(await checked(page),['pooled-trend']);
  const {entries,currentIndex}=await page.send('Page.getNavigationHistory');
  await page.send('Page.navigate',{url:new URL('/explore',entries[currentIndex].url).href});
  await ready(page,'location.pathname==="/explore" && document.readyState==="complete"','another public page');
  await page.send('Page.navigateToHistoryEntry',{entryId:entries[currentIndex].id});
  await ready(page,'document.querySelector("#review-recover")?.checkVisibility() || document.querySelector("#review-results")?.checkVisibility()', 'return to tentative selection');
  // Recover the earlier entry after a second Back. A live document keeps its current checkboxes.
  await page.send('Page.navigateToHistoryEntry',{entryId:first.entries[first.currentIndex].id});
  await ready(page,'location.hash==="#review-current"', 'earlier selection entry');
  if (await page.eval('document.querySelector("#review-recover").checkVisibility()')) {
    assert.deepEqual(await checked(page),[]);
    await run(page,'#review-recover');
    await checkRestoreCopy('palmer.verifiedRecover');
  } else {
    assert.deepEqual(await checked(page),['pooled-trend']);
    await click(page,'#choose-pooled-trend');
    await click(page,'#choose-within-group-trend');
  }
  assert.deepEqual(await checked(page),['within-group-trend']);
  assert.equal(await readText(page,'#review-receipt'),receipt);
  await click(page,'#review-save');
  await ready(page,'document.querySelector("#review-receipt").textContent.includes("version 2")','one claim saved');
  await restore(page);
  await page.send('Page.bringToFront');
  // Inspecting the saved decision and its citations must not start a new comparison.
  const savedReceipt=await readText(page,'#review-receipt');
  await activate('review-saved-title');
  await ready(page,'document.querySelector("#review-saved-claims").checkVisibility()', 'saved claims disclosed');
  assert(!await page.eval('document.querySelector("#review-followup").checkVisibility()'),
    'the open saved review already shows this study’s follow-up');
  assert(await page.eval(`(() => {
    const nodes=['claims','next','links','values','meta'].map(id=>document.getElementById('review-saved-'+id));
    return nodes.every((el,i)=>el.checkVisibility() && (!i ||
      (nodes[i-1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))) &&
      !nodes[3].open && !nodes[4].open;
  })()`),'judgment, follow-up and cited evidence precede the collapsed table and provenance');
  const savedClaim=comparison.claims.find(claim=>claim.id==='within-group-trend');
  assert.match(await readText(page,'#review-saved-claims'),/Revised.*same 333 birds/);
  assert(!await page.eval('document.querySelector("#review-saved-claims details").open'));
  await click(page,'#review-saved-claims summary');
  assert.equal(await readText(page,'#review-saved-claims details p'),
    await readText(page,'#review-draft [data-claim-id="within-group-trend"]'));
  const followup=await readText(page,'#review-saved-next');
  assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('#review-saved-links a'),
    link=>document.querySelector('#review-saved-evidence '+link.hash).dataset.evidenceId)`),savedClaim.evidence);
  await click(page,'#review-saved-links a');
  await ready(page,`document.querySelector('#review-saved-evidence tr:target')?.checkVisibility()`,
    'a saved citation opens its recorded row');
  assert.equal(await page.eval('document.querySelectorAll("#review-saved-evidence tbody tr").length'),expectedFits.length);
  await click(page,'#review-saved-meta summary');
  assert((await readText(page,'#review-saved-source')).includes(digest));
  const savedMethod=await readText(page,'#review-saved-method');
  assert.equal(await readText(page,'#review-receipt'),savedReceipt);
  assert.deepEqual(await checked(page),[]);
  await click(page,'#review-saved-title');
  assert(await page.eval('document.querySelector("#review-followup").checkVisibility()'),
    'closing the saved review restores the study follow-up');
  await activate('review-resume');
  await ready(page,`document.activeElement.id==="review-current" &&
    document.querySelector('#study-links a[aria-current="location"]')?.hash==='#review-current'`,
    'keyboard focus and the study index agree on the restored review summary');
  for (const type of ['keyDown','keyUp']) {
    await page.send('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  }
  assert.equal(await page.eval('document.activeElement.hash'),'#review-selection','one Tab reaches the choices shortcut');
  assert.deepEqual(await checked(page),['within-group-trend']);
  assert.equal(await reviewState(page),'unchanged');
  assert.deepEqual(await page.eval('Array.from(document.querySelectorAll("#review-proposals [data-restored]"),c=>c.dataset.claimId)'),['within-group-trend']);
  await click(page,'#review-proposals input[value="within-group-trend"]');
  assert.match(await readText(page,'#review-counts'),/8 fits checked.*0 of 2 claims selected.*0 proposed revisions/);
  assert.equal(await suggestion(page),'#review-selection');
  assert(await page.eval('document.querySelector("#review-save").disabled'));
  assert(await page.eval('document.querySelector("#review-download-scope").checkVisibility()'));
  await click(page,'#review-proposals input[value="within-group-trend"]');
  assert.equal(await reviewState(page),'unchanged');
  assert(!await page.eval('document.querySelector("#review-download-scope").checkVisibility()'));
  assert.equal(await suggestion(page),'#resume-review');
  assert(await page.eval('document.querySelector("#review-save").disabled'));
  assert.equal(await readText(page,'#review-save'),'Saved');
  await activate('review-confirm');
  await ready(page,'document.activeElement.id==="review-receipt"','keyboard focus on the checked receipt');
  assert.match(await readText(page,'#review-receipt'),/Receipt confirmed/);
  assert.match(await readText(page,'#review-receipt'),/version 2/);
  assert.doesNotMatch(await readText(page,'#review-status'),/No changes saved/i, 'the earlier resume message must not contradict a save');
  const dir=path.join(root,'resumed');
  await mkdir(dir);
  await downloadBrowserFiles(page,dir,[filename],waitFor,()=>click(page,'#review-download'),'resumed review JSON');
  const review=JSON.parse(await readFile(path.join(dir,filename),'utf8'));
  assert.deepEqual(review.claims.map(c=>c.id),['within-group-trend']);
  assert(followup.includes(review.next_question) && followup.includes(review.recheck_when));
  assert(savedMethod.includes(review.method_revision));
  assert.equal(review.reviewer,null,'resuming a selection cannot carry forward peer attribution');

  await restore(other);
  await run(other,'#review-check');
  assert.deepEqual(await checked(other),['pooled-trend','within-group-trend']);
  assert.equal(await reviewState(other),'unsaved');
  assert.match(await readText(other,'#change-pooled-trend'),/Added/);
  assert.match(await readText(other,'#review-download-scope'),/version 2/);
  // A failed recheck hides the comparison, but a recipient could still
  // receive the saved file. Keep its scope visible until the edits match.
  await other.send('Network.setBlockedURLs',{urls:['*/agentic/penguins.csv']});
  try {
    await click(other,'#review-check');
    await ready(other,'document.querySelector("#review-status").dataset.state === "warning"','CSV unavailable');
    assert(!await other.eval('document.querySelector("#review-results").checkVisibility()'));
    assert(await other.eval('document.querySelector("#review-download").checkVisibility()'));
    assert(await other.eval('document.querySelector("#review-download-scope").checkVisibility()'));
  } finally {
    await other.send('Network.setBlockedURLs',{urls:[]});
  }
  await run(other,'#review-check');
  assert.deepEqual(await checked(other),['pooled-trend','within-group-trend']);
  assert.equal(await other.eval('document.querySelectorAll("#review-proposals [data-restored]").length'),0);
  await click(other,'#review-save');
  await ready(other,'document.querySelector("#review-receipt").textContent.includes("version 3")','new review saved in the second tab');
  await click(page,'#review-confirm');
  await ready(page,'document.querySelector("#review-receipt").textContent.includes("Another tab")','stale receipt detected');
  assert.equal(await reviewState(page),'unknown');
  assert.equal(await suggestion(page),'#review-receipt');
  assert(await page.eval('document.querySelector("#review-save").disabled'),'replaying the earlier receipt cannot authorize a later write');
}

test('public evidence and peer review travel into an authorized project revision', {timeout:120000}, async() => {
  const root=await mkdtemp(path.join(tmpdir(),'augnes-review-journey-'));
  const provider=fixtureProvider(), model=modelFixture({privateValues:[canary,email,'Review desk']});
  const portA=await availablePort(), portB=await availablePort();
  assert.notEqual(portA,portB);
  const a='https://127.0.0.1:'+portA, b='https://127.0.0.1:'+portB;
  const bindings={PROJECT_ENTRY_MODE:'admitted-private-v1',PROJECT_ADMITTED_EMAILS:'[]',
    PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',PARTICIPATION_MODE:'verified-recipient-v1',
    PUBLIC_BETA_MODE:'capped-email-v1',BETA_ENROLLMENT:'open',BETA_AUTHOR_LIMIT:'1',
    WORKOS_CLIENT_ID:fixtureClientId,WORKOS_ISSUER:fixtureIssuer,WORKOS_COOKIE_PASSWORD:randomUUID()+randomUUID()};
  let server, peer, browser, page, stale;
  try {
    const artifact=path.join(root,'recipient');
    await buildCloudflarePlanning(artifact,{recipient:true});
    const code=await readFile(path.join(artifact,'worker.js'),'utf8');
    server=await startLocal({root:path.join(root,'caller'),port:portA,code,seedMapping:false,bindings:{...bindings,
      APP_ORIGIN:a,PUBLIC_RECIPIENT_ORIGIN:a,AGENTIC_REVIEW_PEER_URL:b+peerPath,MODEL_CONNECTION_ORIGINS:b,
      AGENTIC_REVIEW_MODEL:'fixture-model',AGENTIC_REVIEW_TOTAL_CALLS:'80',AGENTIC_REVIEW_VISITOR_CALLS:'40'}});
    await server.setOptions({https:true,d1Databases:{DB:'web-planning-local-only',AGENTIC_REVIEW_BUDGET:'fixture-budget'},
      serviceBindings:{AGENTIC_REVIEW_INFERENCE:request=>model.fetch(request)},
      outboundService:request=>provider.fetch(request)});
    const budget=await server.mf.getD1Database('AGENTIC_REVIEW_BUDGET');
    const schema=await readFile(new URL('../apps/web_planning/agentic-review-budget/0001_reservations.sql',import.meta.url),'utf8');
    for(const statement of schema.split(';').filter(part=>part.trim()))await budget.prepare(statement).run();
    peer=await startLocal({root:path.join(root,'peer'),port:portB,code,initialize:false,
      bindings:{...bindings,APP_ORIGIN:b,PUBLIC_RECIPIENT_ORIGIN:b}});
    await peer.setOptions({https:true});
    await checkStudyDiscovery(peer,b,a);

    browser=await startBetaBrowser(root,a,provider);
    const owner=await browser.signIn(email,a+'/');
    await click(owner,'#beta-join');
    await fill(owner,{'#project-name':'Review desk','#project-purpose':'Review the published wording.',
      '#project-judgment':'The comparison needs checking.','#project-source':'Editorial note',
      '#project-unfinished':'Check the claim scope.','#project-next':'Read the study.'});
    await click(owner,'#project-submit');
    await ready(owner,'typeof saved !== "undefined" && saved?.revision === 1 && !busy','first project revision');
    const projectURL=await owner.eval('location.href');
    page=await publicTab(owner);
    await checkReadingNavigation(page,a);
    await checkEarlyChartInput(page,a);
    assert.deepEqual((await page.send('Network.getCookies',{urls:[a,b]})).cookies,[]);
    await page.send('Network.setCookie',{url:b,name:canary,value:canary,path:'/agentic/methods/',secure:true,httpOnly:true});
    const peerCookies=await page.send('Network.getCookies',{urls:[b+'/agentic/methods/agent-manifest.json']});
    assert(peerCookies.cookies.some(cookie=>cookie.name===canary));
    const peerRequests=[], wireHeaders=new Map(), graphBodies=new Map();
    let homeGraph;
    page.handlers.push(({method,params})=>{
      if(method==='Network.requestWillBeSent') {
        const url=new URL(params.request.url);
        if(url.origin===b)peerRequests.push({id:params.requestId,path:url.pathname+url.search,method:params.request.method});
        if(url.href===a+'/agentic/augnes_review.network.json')homeGraph=params.requestId;
      }
      if(method==='Network.requestWillBeSentExtraInfo')wireHeaders.set(params.requestId,new Headers(params.headers));
      // Chromium can release a completed cross-origin body before the final
      // model turn. Capture the original response as soon as the load ends.
      if(method==='Network.loadingFinished' && (params.requestId===homeGraph ||
          peerRequests.some(r=>r.id===params.requestId && r.path===peerPath+'.network.json'))) {
        graphBodies.set(params.requestId,graphDigest(page,params.requestId).then(
          digest=>({digest}), error=>({error})));
      }
    });
    await page.send('Page.navigate',{url:a+study});
    await ready(page, 'document.querySelector(".group-fits")?.checkVisibility()', 'published group fits');
    assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('.plot-marks path'),
      path => path.getAttribute('d').split('M').length - 1)`), expectedFits.slice(2).map(([n]) => n));
    assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('.plot-key a'), link => {
      const species = link.dataset.species;
      const lines = document.querySelectorAll('.group-fits path[data-species="' + species + '"]');
      return [link.hash, document.querySelector(link.hash).rows.length, ...Array.from(lines, line=>line.dataset.fit)];
    })`),['adelie','chinstrap','gentoo'].map(id=>['#published-'+id,2,id+'-female',id+'-male']));
    await checkPlotAccess(page,true);
    const inspect = '.fold-groups button[data-group="chinstrap-male"]';
    await click(page,inspect);
    assert.match(await readText(page,'.fold-groups [role=status]'), /Chinstrap · male · 34 birds · \+164\.31 g\/mm/);
    assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('.group-fits path:not(.fold-dim)'),
      line => line.dataset.fit)`), ['chinstrap-male']);
    await click(page,inspect);
    assert.equal(await page.eval("document.querySelectorAll('#compare .fold-dim').length"),0);
    await click(page,inspect);
    await click(page,'input[name="trend"][value="pooled"]');
    assert(await page.eval('document.querySelector(".pooled-reading").checkVisibility()'));
    await checkPlotAccess(page,false);
    assert(await page.eval(`!document.querySelector('.fold-groups').checkVisibility() &&
      !document.querySelector('.fold-groups [aria-pressed=true]')`));
    await click(page,'input[name="trend"][value="groups"]');
    await checkPlotAccess(page,true);
    await click(page,'a[href="#published-fits"]');
    await ready(page, 'document.querySelector("#published-fits")?.checkVisibility()', 'published table opens via the fragment');
    await ready(page,`document.querySelector('.published-fits summary').getBoundingClientRect().top >=
      document.querySelector('.study-nav').getBoundingClientRect().bottom - 1`, 'the table disclosure clears the page index');
    assert(await page.eval(`document.querySelector('#study-links a[href="#review-current"]').hidden`));
    assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll("#published-fits tbody tr"),
      r => Array.from(r.cells).slice(-2).map(c => Number(c.textContent.trim().replace("−","-"))))`),expectedFits);
    await click(page,'#resume-link');
    await ready(page,`document.activeElement.id==='review-file-input' &&
      document.querySelector('#review-file-scope').getBoundingClientRect().top >=
        document.querySelector('.study-nav').getBoundingClientRect().bottom - 1 &&
      document.activeElement.getBoundingClientRect().bottom <= innerHeight`,
      'same-page file link shows the read-only scope and picker');
    await click(page,'#review-file > summary');
    assert(!await page.eval('document.querySelector("#review-file").open'));
    await click(page,'#review-file > summary');
    assert(await page.eval('document.querySelector("#review-file").open'));
    assert.equal(await page.eval(`document.querySelector('link[rel="agent-manifest"]')?.href`),a+'/agentic/agent-manifest.json');
    assert.equal(await page.eval(`document.querySelector('[data-agent-check="start"]')?.id`),'review-ask');
    assert.equal(model.calls.length,0);
    await click(page,'#review-check');
    await ready(page,'document.querySelectorAll("#review-fits tbody tr").length===8','eight measurements');
    const fits=await page.eval('Array.from(document.querySelectorAll("#review-fits tbody tr"),r=>Array.from(r.cells).slice(-2).map(c=>Number(c.textContent.trim().replace("−","-"))))');
    assert.deepEqual(fits,expectedFits);
    await checkEvidenceLinks(page);
    assert.equal(model.calls.length,0);
    assert.equal(peerRequests.length,0);

    // Start on a fresh document, without first pressing the local check.
    const priorDocument=await page.eval('performance.timeOrigin');
    await page.send('Page.reload',{ignoreCache:true});
    await ready(page,`performance.timeOrigin!==${priorDocument} && document.querySelector('#review-ask')?.checkVisibility()
      && !document.querySelector('#review-ask').disabled`, 'agent can start on first visit');
    assert.equal(await page.eval('document.querySelectorAll("#review-fits tbody tr").length'),0);
    assert.equal(model.calls.length,0);
    model.failOnce();
    await click(page,'#review-ask');
    await ready(page,'document.querySelector("#review-local").checkVisibility()','visible model failure with local comparison available');
    assert.equal(await reviewState(page),'incomplete');
    assert.equal(await page.eval('document.querySelectorAll("#review-fits tbody tr").length'),8);
    assert.deepEqual(model.failures,[]);
    const reservations=await budget.prepare('SELECT count(*) AS n FROM agentic_review_reservations').first('n');
    assert.equal(model.calls.length,1,(await readText(page,'#review-status'))+' / '+reservations+' reserved');
    assert.equal(peerRequests.length,0);
    await click(page,'#review-ask');
    await ready(page,'document.querySelector("#review-consent").open','first external contact');
    assert.equal(peerRequests.length,0);
    await click(page,'#review-deny');
    await ready(page,'document.querySelector("#review-local").checkVisibility()','declined external review');
    assert((await readText(page,'#review-status')).includes('was declined'));
    assert(await page.eval('document.querySelector("#review-save").disabled'));
    assert.equal(peerRequests.length,0);

    const firstApproved=model.calls.length;
    await click(page,'#review-ask');
    await ready(page,'document.querySelector("#review-consent").open','approve external reviewer');
    assert((await readText(page,'#review-consent')).includes(b));
    await click(page,'#review-allow-run');
    await ready(page,'!document.querySelector("#review-ask").disabled','completed review');
    assert.deepEqual(model.failures,[]);
    assert.match(await readText(page,'#review-status'),/External review verified against all eight fits/);
    const successfulCalls=model.calls.slice(firstApproved);
    assert.deepEqual(successfulCalls,['evidence_reader','website_read_fits','scope_review','peer-review','editor-return']);
    assert.deepEqual(peerRequests.map(r=>r.path),[
      '/agentic/methods/agent-manifest.json',peerPath+'.network.json','/agentic/methods/links.json']);
    await waitFor(()=>peerRequests.every(r=>wireHeaders.has(r.id)),'wire request headers for peer');
    for(const r of peerRequests){
      const h=wireHeaders.get(r.id);
      assert.equal(r.method,'GET');
      assert.equal(h.get('origin'),a);
      assert(!h.has('cookie') && !h.has('authorization') && !h.has('referer'));
    }
    const capturedDigest=async id=>{
      await waitFor(()=>graphBodies.has(id),'completed network definition');
      const result=await graphBodies.get(id);
      if(result.error)throw result.error;
      return result.digest;
    };
    const methodDigest=await capturedDigest(homeGraph);
    const peerDigest=await capturedDigest(peerRequests[1].id);
    stale=await publicTab(owner);
    await stale.send('Page.navigate',{url:a+study+'#review-file'});
    await ready(stale,'document.querySelector("#review-file-input")?.checkVisibility()', 'direct link opens the review file controls');
    assert.equal(await stale.eval('document.querySelectorAll("#review-proposals input").length'),0);
    await click(stale,'#review-check');
    await click(stale,'#review-proposals input[value="pooled-trend"]');
    assert.equal(await stale.eval('document.querySelectorAll("#review-proposals input:checked").length'),1);
    await click(stale,'#review-check');
    await ready(stale,'!document.querySelector("#review-check").disabled','same claims rechecked');
    assert(!await stale.eval(`document.querySelector('#review-proposals input[value="pooled-trend"]').checked`),
      'rechecking does not reselect a claim the reader chose to omit');

    await click(page,'#review-save');
    await ready(page,'document.querySelector("#review-download").checkVisibility()','confirmed saved review');
    const receipt=await readText(page,'#review-receipt');
    assert.match(receipt,/version 1.*external peer review/);
    assert(await page.eval('document.querySelector("#review-save").disabled'), 'identical peer review has no write action');
    await page.eval('document.querySelector("#review-save").click()');
    assert.equal(await readText(page,'#review-receipt'),receipt);
    await click(stale,'#review-save');
    await ready(stale,'document.querySelector("#review-receipt").textContent.includes("Another tab saved a review")','stale tab refused');

    const callsAtSave=model.calls.length;
    await stale.send('Page.reload',{ignoreCache:true});
    await ready(stale,'document.querySelector("#review-download")?.checkVisibility()', 'saved review in the second tab');
    assert.equal(await readText(stale,'#review-receipt'),receipt);
    await click(stale,'#review-check');
    await click(stale,'#model-connections summary');
    await fill(stale,{'#model-connection-kind':'direct','#model-connection-url':b+'/v1',
      '#model-connection-model':'fixture-personal','#model-connection-key':'fixture-ephemeral-key'});
    await click(stale,'#model-connection-apply');
    await verifyPalmerConnectionChange(stale,b,()=>click(stale,'#model-connection-disconnect'));
    assert.equal(model.calls.length,callsAtSave);

    await page.send('Page.reload',{ignoreCache:true});
    await ready(page,'document.querySelector("#review-download")?.checkVisibility()','restored review');
    assert.equal(model.calls.length,callsAtSave);
    const downloads=path.join(root,'downloads');
    await mkdir(downloads);
    const filename='palmer-review-v1.json';
    await downloadBrowserFiles(page,downloads,[filename],waitFor,()=>click(page,'#review-download'),'review file download');
    const file=path.join(downloads,filename), original=await readFile(file,'utf8'), review=JSON.parse(original);
    assert.equal(review.format,'augnes_evidence_review.v1');
    assert.equal(review.source.sha256,digest);
    assert.equal(review.method_revision,methodDigest);
    assert.deepEqual(review.reviewer,{network:b+peerPath,sha256:peerDigest});
    assert.deepEqual(review.evidence.map(row=>[row.n,row.slope]),expectedFits);
    assert.deepEqual(review.claims.map(claim=>({id:claim.id,assessment:claim.disposition,evidence:claim.evidence_ids})),comparison.claims);
    assert(!original.includes(canary));
    await ready(page, 'document.querySelector("#review-file-input").checkVisibility()',
      'reloading at the file link reopens the picker alongside the saved review');
    await pick(page, '#review-file-input', file);
    await ready(page, 'document.querySelector("#review-file-status").dataset.state === "match"', 'recorded measurements checked');
    assert.equal(await suggestion(page,'review-file-guidance'),'#review-file-claims');
    assert(!await page.eval('document.querySelector("#review-followup").checkVisibility()'),
      'the open file already displays this study’s follow-up');
    assert.equal(await page.eval('document.querySelectorAll("#review-file-evidence tbody tr").length'), expectedFits.length);
    assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('#review-saved-links a'),
      link=>document.querySelector('#review-saved-evidence '+link.hash).dataset.evidenceId)`),review.claims.flatMap(claim=>claim.evidence_ids));
    assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('#review-file-claims a'),
      link => document.querySelector(link.hash).dataset.evidenceId)`),review.claims.flatMap(claim=>claim.evidence_ids));
    assert(!await page.eval('document.querySelector("#review-file-meta").open'));
    await click(page,'#review-file-meta summary');
    for (const term of [digest, review.source.revision, review.method_revision, review.next_question, review.recheck_when]) {
      assert((await readText(page, '#review-file-record')).includes(term));
    }
    await click(page,'#review-file-meta summary');
    assert(!await page.eval('document.querySelector("#review-file-meta").open'));
    assert.equal(await readText(page,'#review-receipt'), receipt, 'opening a file does not replace the browser selection');
    const fileRows = () => page.eval(`Array.from(document.querySelectorAll('#review-file-evidence tbody tr'),
      tr => ({outcome:tr.dataset.comparison, cells:Array.from(tr.cells,c=>c.innerText)}))`);
    const matches = review.evidence.map(()=>'match');
    assert.deepEqual((await fileRows()).map(row=>row.outcome), matches);
    const savedDraft = await checkDraftTransfer(page,'#review-continue',review,path.join(root,'saved-draft'));
    assert.match(savedDraft,/Saved in this browser · version 1/);
    assert(savedDraft.includes(sha256(JSON.stringify(review))));
    assert(savedDraft.length < 2000,'standard selection still fits a project note');
    // Hold the first tab's reply through file replacement. The next file
    // still takes the real browser route. Only its own result can label it.
    await page.eval(`(() => {
      const {open, BroadcastChannel} = window;
      try {
        window.open = () => null;
        window.BroadcastChannel = class {
          constructor() { window.delayedDraft = this; }
          postMessage(packet) { this.packet = packet; }
          close() { this.closed = true; }
        };
        document.getElementById('review-file-continue').click();
      } finally { Object.assign(window,{open,BroadcastChannel}); }
    })()`);
    const otherQuestion = {...review, claims:[review.claims[1]], next_question:'What if the survey dates change?', recheck_when:'Inspect the next CSV.'};
    const legacyFile = path.join(root,'augnes-palmer-penguins-review.json');
    await writeFile(legacyFile,JSON.stringify(otherQuestion));
    await pick(page,'#review-file-input',legacyFile);
    await ready(page,'document.querySelector("#review-file-next").textContent.includes("survey dates")','legacy file question');
    assert.equal(await readText(page,'#review-file-transfer'), '');
    const fileDraft = await checkDraftTransfer(page,'#review-file-continue',otherQuestion,path.join(root,'file-draft'));
    assert(fileDraft.includes(sha256(await readFile(legacyFile))) && fileDraft.includes('unverified'));
    assert(!fileDraft.includes('Saved in this browser') && !fileDraft.includes(review.claims[0].after));
    await ready(page,'document.getElementById("review-file-transfer").textContent.includes("Draft opened")', 'new file acknowledged');
    const confirmed = await readText(page, '#review-file-transfer');
    assert.deepEqual(await page.eval(`(() => {
      const delayed = window.delayedDraft;
      delete window.delayedDraft;
      delayed.onmessage({data:'ready'});
      delayed.onmessage({data:'occupied'});
      return [delayed.packet.question,delayed.closed];
    })()`),[review.next_question,true]);
    assert.equal(await readText(page,'#review-file-transfer'),confirmed,'an earlier tab cannot overwrite the new file result');
    assert.equal(await readText(page,'#review-next'), review.next_question, 'opening a file leaves the saved review intact');
    assert.equal(await readText(page,'#review-receipt'),receipt,'neither draft changed the saved review');
    const descriptions = review.evidence.map(({id}) => ({id, result:'Reported only as text.'}));
    const unverified = descriptions.map(()=>'unverified');
    const different = [{...review.evidence[0], n:1}, ...review.evidence.slice(1)];
    for (const [name, change, status, outcomes] of [
      ['descriptions', {evidence:descriptions}, 'No measurements were checked', unverified],
      ['mixed', {evidence:[descriptions[0], ...review.evidence.slice(1)]},
        '7 of 8 fits checked. 1 other evidence row remains unverified', ['unverified', ...matches.slice(1)]],
      ['different', {evidence:different}, 'measurements differ', ['mismatch', ...matches.slice(1)]],
      ['slope', {evidence:review.evidence.map((row,i)=>i===3 ? {...row,slope:-row.slope} : row)},
        'measurements differ', [...matches.slice(0,3),'mismatch',...matches.slice(4)]],
      ['two', {evidence:[different[0], {...different[1],slope:0}, ...different.slice(2)]},
        'differ in 2 rows', ['mismatch','mismatch', ...matches.slice(2)]],
      ['subset', {evidence:review.evidence.slice(0,2), claims:review.claims.slice(0,1)},
        '2 of 8 fits checked', ['match','match']],
      ['edition', {source:{...review.source,revision:'another'}}, 'another data edition', unverified],
      ['invalid', {evidence:[]}, 'Invalid research review', []],
    ]) {
      const pathToReview = path.join(root, name + '.json');
      await writeFile(pathToReview, JSON.stringify({...review, ...change}));
      await pick(page, '#review-file-input', pathToReview);
      await ready(page, 'document.querySelector("#review-file-status").textContent.includes(' + JSON.stringify(status) + ')',
        'review evidence status for ' + name);
      assert.equal(await page.eval('document.querySelector("#review-file-status").dataset.state'), name==='subset'?'partial':'warning');
      assert(await page.eval('document.getElementById("review-file-continue").hidden'), 'no previous question survives a file change');
      assert.equal(await suggestion(page,'review-file-guidance'), {
        descriptions:'#repeat',mixed:'#repeat',different:'#file-fit-all-birds',two:'#file-fit-all-birds',slope:'#file-fit-adelie-male',
        subset:'#repeat',edition:'#published-fits',invalid:null,
      }[name]);
      if (name==='edition' || name==='invalid') {
        assert(await page.eval('document.querySelector("#review-followup").checkVisibility()'),
          'a file from another edition or an unreadable file cannot stand in for the current study');
      }
      const rows=await fileRows();
      assert.deepEqual(rows.map(row=>row.outcome), outcomes);
      if (name==='edition') assert(await page.eval('document.querySelector("#review-file-meta").open'));
      const guidance=await readText(page,'#review-file-guidance');
      if (name==='different' || name==='two') {
        assert.match(guidance,/n = 1\b/);
        assert.match(guidance,/n = 342\b/);
      }
      if (name==='slope') {
        assert.match(guidance,/−54\.31 g\/mm/);
        assert.match(guidance,/\+54\.31 g\/mm/);
      }
      if (!outcomes.includes('mismatch')) assert(!guidance.includes('−54.31 g/mm'));
      for (const {outcome,cells} of rows) assert(cells[0].toLowerCase().includes(outcome));
      if (name==='different') {
        assert.match(rows[0].cells[0],/all-birds/);
        assert.match(rows[0].cells[1],/n = 1\b/);
        assert.match(rows[0].cells[2],/n = 342\b/);
      }
      assert.equal(await readText(page,'#review-receipt'), receipt);
    }
    assert.equal(model.calls.length, callsAtSave, 'reading the file needs no inference');
    await checkSavedSelection(page,stale,root,'palmer-review-v2.json',review);
    assert.equal(model.calls.length,callsAtSave,'resuming and starting a new review require no model');

    await click(owner,'#research-review-import summary');
    await pick(owner,'#research-review-file',file);
    await click(owner,'#stage-research-review');
    await ready(owner,'document.querySelector("#research-review-preview").textContent.includes("Review attached to the draft")','source staged');
    assert.equal(await owner.eval('saved.revision'),1);
    await click(owner,'#save');
    await ready(owner,'saved?.revision===2 && !busy','research review attached as a source file');
    const fresh=await browser.signIn(email,projectURL);
    await ready(fresh,'typeof saved !== "undefined" && saved?.revision===2 && !busy','fresh authorized project session');
    await click(fresh,'#file-selection [data-read-research-review]','Read saved research review');
    await click(fresh,'#file-selection details summary','Inspect cited evidence and identities');
    const savedReview=await readText(fresh,'#file-selection');
    for(const claim of review.claims) {
      assert(savedReview.includes(claim.before));
      assert(savedReview.includes(claim.after));
      assert(savedReview.includes(claim.evidence_ids.join(', ')));
    }
    for(const value of [review.next_question,review.recheck_when,digest,methodDigest,peerDigest])assert(savedReview.includes(value));
    assert.equal(await fresh.eval('saved.revision'),2);
    const exported=await fresh.eval("api('/api/work/'+work+'/export')");
    const retained=exported.revisions.at(-1).files.find(f=>f.role==='source' && f.name.startsWith('research-review-'));
    assert(retained);
    const attachment=exported.files.find(f=>f.digest===retained.digest);
    const reading=Buffer.from(attachment.data,'base64').toString('utf8');
    assert.equal(retained.name,'research-review-'+sha256(original)+'.txt');
    assert(reading.endsWith(original));
    assert(reading.includes(exported.revisions[0].fingerprint));
    assert.equal(exported.revisions.length,2);
    console.log(JSON.stringify({browser:browser.version,sourceRows:fits.length,peerBeforeConsent:0,peerRequests:peerRequests.length,
      modelCalls:model.calls.length,successfulCalls,localVersion:3,restoredProjectRevision:2,hostedModel:false}));
  } finally {
    try { await stale?.close(); await page?.close(); } finally {
      try { await browser?.close(); } finally {
        try { await peer?.close(); } finally {
          try { await server?.close(); } finally { await rm(root,{recursive:true,force:true}); }
        }
      }
    }
  }
});
