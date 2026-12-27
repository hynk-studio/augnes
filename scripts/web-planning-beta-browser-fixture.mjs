import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { beginBrowserUse } from './local-canonical-browser-identity.mjs';
import { selectBrowserPath } from './local-canonical-browser-input.mjs';
import { registerOwnedChild, terminateOwnedProcessTree } from './test-harness-process-lifecycle.mjs';
import { CDP } from './web-planning-cdp.mjs';
import { fixtureClientId } from './web-planning-recipient-signin-checks.mjs';

export async function wait(check, label) {
  const until = Date.now() + 12000;
  while (Date.now() < until) {
    if (await check()) return;
    await delay(40);
  }
  throw new Error('beta_browser_wait: ' + label);
}

export async function ready(page, expression, label) {
  await wait(async () => {
    try { return await page.eval(expression); }
    catch (error) {
      if (/execution context|context with specified id|Cannot find context/i.test(error.message)) return false;
      throw error;
    }
  }, label);
}

export async function click(page, selector, text) {
  const find = 'Array.from(document.querySelectorAll(' + JSON.stringify(selector) + ')).find(el => el.checkVisibility() && !el.disabled' +
    (text === undefined ? '' : ' && el.textContent.trim() === ' + JSON.stringify(text)) + ')';
  await ready(page, '(typeof busy === "undefined" || !busy) && Boolean(' + find + ')', 'visible control ' + (text ?? selector));
  await page.eval(find + '.click()');
}

export async function fill(page, fields) {
  for (const [selector, value] of Object.entries(fields)) {
    const input = 'document.querySelector(' + JSON.stringify(selector) + ')';
    await ready(page, input + '?.checkVisibility() && !' + input + '.disabled', 'editable field ' + selector);
    const script = 'const el = ' + input + ';' +
      'el.value = ' + JSON.stringify(value) + '; el.dispatchEvent(new Event("input", { bubbles: true }));' +
      'el.dispatchEvent(new Event("change", { bubbles: true }));';
    await page.eval('(() => {' + script + '})()');
  }
}

export async function readText(page, selector) {
  return page.eval('document.querySelector(' + JSON.stringify(selector) + ').innerText');
}

export async function startBetaBrowser(root, origin, provider, { participantTools=false }={}) {
  const chrome = selectBrowserPath([process.env.AUGNES_BROWSER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium', '/usr/bin/google-chrome']);
  assert(chrome, 'real_browser_unavailable');
  const use = beginBrowserUse(chrome, {consumer:'web-planning-beta'});
  const profile = path.join(root, 'beta-chrome');
  const child = spawn(chrome, ['--headless=new', ...(participantTools?['--enable-features=WebMCP']:[]), '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--disable-component-update', '--disable-default-apps', '--disable-extensions', '--disable-sync', '--no-pings',
    '--password-store=basic', '--use-mock-keychain', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
  {stdio:'ignore', detached:true});
  const processRecord = registerOwnedChild(new Set(), child, {label:'web-beta-browser'});
  const pages = [], errors = [];
  let browser;
  async function close() {
    try {
      for (const page of pages) await page.close();
      if (browser) await browser.close();
    } finally {
      await terminateOwnedProcessTree(processRecord, {termGraceMs:2000, killGraceMs:2000});
      use.finish();
    }
  }
  try {
    let port;
    await wait(async () => {
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('beta_browser_start_failed');
      try { port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      return port > 0;
    }, 'Chromium startup');
    const debug = 'http://127.0.0.1:' + port;
    const info = await (await fetch(debug + '/json/version')).json();
    use.version(info.Browser, 'http');
    browser = await new CDP(info.webSocketDebuggerUrl).open();
    use.version((await browser.send('Browser.getVersion')).product, 'cdp');
    const actors = new Map();
    async function publicPage() {
      const target=await fetch(debug+'/json/new?about:blank',{method:'PUT'}).then(response=>response.json());
      const page=await new CDP(target.webSocketDebuggerUrl).open();
      pages.push(page);
      await page.send('Page.enable');
      await page.send('Network.enable');
      await page.send('Security.setIgnoreCertificateErrors',{ignore:true});
      return page;
    }
    async function signIn(email, destination, entryPage, signInLabel = 'Sign in with email') {
      assert.equal(new URL(destination).origin, origin);
      let page = entryPage;
      if (page) {
        assert(pages.includes(page), 'the sign-in must start in an owned public tab');
      } else {
        const {browserContextId} = await browser.send('Target.createBrowserContext');
        const {targetId} = await browser.send('Target.createTarget', {url:'about:blank', browserContextId});
        const target = (await (await fetch(debug + '/json/list')).json()).find(entry => entry.id === targetId);
        page = await new CDP(target.webSocketDebuggerUrl).open();
        pages.push(page);
        await page.send('Page.enable');
        await page.send('Network.enable');
        await page.send('Security.setIgnoreCertificateErrors', {ignore:true}); // Disposable workerd TLS on loopback.
      }
      assert.equal((await page.send('Network.getCookies', {urls:[origin]})).cookies.length, 0);
      await page.send('Fetch.enable', {patterns:[{urlPattern:'https://api.workos.com/*', requestStage:'Request'}]});
      page.handlers.push(event => {
        if (event.method !== 'Fetch.requestPaused') return;
        const {request, requestId} = event.params;
        if (new URL(request.url).origin !== 'https://api.workos.com') return;
        // Replace only the identity provider's interactive screen. The real SDK performs
        // PKCE, exchanges the code against the fixture and issues the app session cookie.
        async function verifiedProvider() {
          const url = new URL(request.url);
          assert.equal(request.method, 'GET');
          if (url.href === 'https://api.workos.com/favicon.ico') {
            await page.send('Fetch.fulfillRequest', {requestId, responseCode:204});
            return;
          }
          assert.equal(url.pathname, '/user_management/authorize');
          assert.equal(url.searchParams.get('client_id'), fixtureClientId);
          assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
          assert.equal(url.searchParams.get('redirect_uri'), origin + '/auth/callback');
          const callback = new URL('/auth/callback', origin);
          callback.searchParams.set('code', provider.issue(url.searchParams.get('code_challenge'), email));
          callback.searchParams.set('state', url.searchParams.get('state'));
          const html = '<a id="verified" href="' + callback.href.replaceAll('&','&amp;') + '">Continue with verified test email</a>';
          await page.send('Fetch.fulfillRequest', {requestId, responseCode:200,
            responseHeaders:[{name:'Content-Type',value:'text/html'},{name:'Cache-Control',value:'no-store'}],
            body:Buffer.from(html).toString('base64')});
          actors.set(email, (actors.get(email) ?? 0) + 1);
        }
        verifiedProvider().catch(async error => {
          errors.push(error.message);
          await page.send('Fetch.failRequest', {requestId,errorReason:'Failed'}).catch(() => {});
        });
      });
      if (!entryPage) {
        const navigation = await page.send('Page.navigate', {url:destination});
        assert.equal(navigation.errorText, undefined, 'browser must reach the local Worker');
      }
      const entryAddress = entryPage ? 'location.href.split("#")[0]' : 'location.href';
      await ready(page, entryAddress + ' === ' + JSON.stringify(destination) + ' && document.readyState === "complete"', 'sign-in document');
      assert(await page.eval('Boolean(document.querySelector("form button"))'),
        'missing sign-in form: ' + await page.eval('document.title || document.body.innerText.slice(0,100)'));
      await click(page, 'form button', signInLabel);
      await click(page, '#verified');
      await ready(page, 'location.href === ' + JSON.stringify(destination) +
        ' && document.readyState === "complete" && !Array.from(document.forms).some(form => form.action.includes("/auth/login"))', 'verified callback');
      const refreshed = await page.send('Network.getCookies', {urls:[origin]});
      assert(refreshed.cookies.some(c => c.name === '__Host-augnes-recipient' && c.secure && c.httpOnly));
      assert.deepEqual(errors, []);
      return page;
    }
    return {publicPage, signIn, actors, version:info.Browser, close};
  } catch (error) {
    await close();
    throw error;
  }
}
