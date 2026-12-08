import assert from 'node:assert/strict';
import { click, readText, ready } from '../web-planning-beta-browser-fixture.mjs';

// Intercept before the browser sends the pending completion. The settings
// change must unwind Ask even while this request still lacks a response.
export async function verifyPalmerConnectionChange(page, providerOrigin, changeSelection) {
  const receipt = await readText(page,'#review-receipt');
  const waiting = Promise.withResolvers();
  const paused = new Set();
  let siteRequests = 0;
  function observe({method,params}) {
    if (method === 'Network.requestWillBeSent' &&
        new URL(params.request.url).pathname === '/agentic/inference/v1/chat/completions') siteRequests++;
    if (method !== 'Fetch.requestPaused') return;
    const url = new URL(params.request.url);
    if (url.origin !== providerOrigin) return;
    paused.add(params.requestId);
    waiting.resolve({path:url.pathname,method:params.request.method});
  }
  page.handlers.push(observe);
  let timer;
  try {
    await page.send('Fetch.enable',{patterns:[{urlPattern:providerOrigin+'/*',requestStage:'Request'}]});
    await click(page,'#review-ask');
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('The selected model request did not start.')),10000);
    });
    const request = await Promise.race([waiting.promise,timeout]);
    assert.match(request.path,/\/chat\/completions$/);
    assert(['POST','OPTIONS'].includes(request.method));
    await changeSelection();
    await ready(page,'document.querySelector("#review-local").checkVisibility()', 'interrupted review');
    assert.match(await readText(page,'#review-status'),/selected model connection changed/);
    assert(await page.eval('document.querySelector("#review-save").disabled'));
    assert.equal(await readText(page,'#review-receipt'),receipt);
    await click(page,'#review-local');
    await ready(page,'!document.querySelector("#review-save").disabled','local comparison after a connection change');
    assert.equal(siteRequests,0,'changing connection must not bill the site');
  } finally {
    clearTimeout(timer);
    // Chromium may have released an intercepted request when the page aborted it.
    await Promise.all([...paused].map(requestId =>
      page.send('Fetch.failRequest',{requestId,errorReason:'Aborted'}).catch(() => {})));
    page.handlers.splice(page.handlers.indexOf(observe),1);
    await page.send('Fetch.disable');
  }
}
