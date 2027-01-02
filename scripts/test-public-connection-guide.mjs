// Chrome, a real loopback HTTPS recipient and its disposable D1. The browser
// has no sign-in or bearer. Only the fixture sets up the two publications.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { buildCanonicalChildEnvironment, cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from './canonical-test-environment.mjs';
import { locales, translate } from '../design/i18n/catalogue.mjs';
import { digest, expectedFits, sourceRows } from './fixtures/agentic-review-model.mjs';

async function managed() {
  const owner = createCanonicalTestResourceRoot('ag-suite-');
  try {
    for (const dir of ['home','runtime-state']) mkdirSync(path.join(owner.root, dir));
    const env = buildCanonicalChildEnvironment({
      ambientEnvironment:process.env, temporaryRoot:owner.root, resourceRoot:owner.root,
    });
    const result = await runCanonicalChild({
      suite:'web-planning', label:'connection-guide', command:process.execPath,
      args:['--import','tsx',import.meta.filename,'--browser'], cwd:path.dirname(import.meta.dirname),
      env, resourceOwner:owner, timeoutMs:120000,
    });
    const failure = canonicalChildAcceptanceFailure(result, {requireNaturalExit:true});
    if (failure) throw new Error(failure);
  } finally {
    assert(cleanupCanonicalTestResources([owner])[0].completed, 'connection guide cleanup');
  }
}

async function browser(root) {
  assert(root, 'owned_browser_root_required');
  const { fixtureTLS, listenTLS } = await import('./web-planning-participant-oauth-fixture.mjs');
  const { researchFixture } = await import('./web-planning-agent-research-fixture.mjs');
  const { downloadBrowserFiles } = await import('./web-planning-cdp.mjs');
  const { startBetaBrowser, click, fill, ready, readText, wait } = await import('./web-planning-beta-browser-fixture.mjs');
  let fixture, chrome, change;
  const requests = [];
  const listener = await listenTLS(await fixtureTLS(root), async request => {
    const url = new URL(request.url);
    requests.push(url.pathname + url.search);
    assert.equal(request.method, 'GET');
    assert(!request.headers.has('authorization') && !request.headers.has('cookie'));
    assert(!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/auth/login'));
    const response = await fixture.server.mf.dispatchFetch(request.url, {
      headers:Object.fromEntries(request.headers), redirect:'manual',
    });
    assert(!response.headers.has('set-cookie'));
    return change?.(url.pathname, response) ?? response;
  });
  const {origin} = listener;
  try {
    fixture = await researchFixture({directory:path.join(root, 'worker'), origin});
    const {palmer, watch, server} = fixture;
    const configure = (mode, enrollment = 'paused') => fixture.configure({
      BETA_AGENT_INTAKE:JSON.stringify({mode, publications:[palmer.id,watch.id],
        max_participants:2, daily_calls:100, daily_calls_per_participant:90, suspended:[]}),
      BETA_AUTHOR_LIMIT:'5', BETA_ENROLLMENT:enrollment,
      BETA_AGENT_PROJECTS:JSON.stringify({mode, eligible:'limited', max_owners:2, max_projects:2}),
    });
    await configure('open','open');
    const accounting = () => server.db.prepare(`SELECT
      (SELECT count(*) FROM web_planning_agent_connection) AS participants,
      (SELECT coalesce(sum(calls),0) FROM web_planning_agent_connection) AS calls,
      (SELECT count(*) FROM web_planning_beta_author) AS seats,
      (SELECT count(*) FROM web_planning_agent_owner) AS owners,
      (SELECT count(*) FROM web_planning_beta_projects) AS projects,
      (SELECT count(*) FROM web_planning_request_application) AS offers,
      (SELECT count(*) FROM web_planning_agent_research) AS contributions,
      (SELECT count(*) FROM web_planning_participation) AS invitations,
      (SELECT sum(stored_bytes) FROM web_planning_beta_inventory) AS bytes`).first();
    const before = await accounting();
    assert.equal(before.seats, 1);
    assert.equal(before.projects, 2);
    chrome = await startBetaBrowser(root, origin);
    const page = await chrome.publicPage();
    const traffic = [], errors = [];
    page.handlers.push(({method,params}) => {
      if (method === 'Network.requestWillBeSent') {
        const url = new URL(params.request.url);
        traffic.push({origin:url.origin, path:url.pathname, method:params.request.method});
      }
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.text);
    });
    await page.send('Runtime.enable');
    // Capture only deliberate button output, without touching the system clipboard.
    await page.send('Page.addScriptToEvaluateOnNewDocument', {source:`
      window.copies = [];
      Object.defineProperty(navigator, 'clipboard', {value:{writeText:async value => copies.push(value)}});
    `});
    const go = async dest => {
      const navigation = await page.send('Page.navigate', {url:origin + dest});
      assert(!navigation.errorText);
      await ready(page, 'location.href === ' + JSON.stringify(origin + dest) + ' && document.readyState === "complete"',dest);
    };
    const settled = state => `document.querySelector('#connection-results[aria-busy="false"]') &&
      document.querySelector('#connection-status[data-state="${state}"]')`;
    const checkRoute = async (hash, text) => {
      await go('/connect' + hash);
      // Enrollment can already mention existing owners while the independent route is pending.
      await ready(page, settled('ready') + ' && ' +
        'document.querySelector("#connection-route")?.innerText.includes(' + JSON.stringify(text) + ')', text);
    };
    const commands = async key => {
      await fill(page, {'#host':key});
      return page.eval('Array.from(document.querySelectorAll("#instructions pre"), el => el.textContent)');
    };
    const resume = async (task, prompt, check) => {
      await fill(page, {'#return-task':task});
      const value = await readText(page, '#return-instructions pre');
      assert.match(value, prompt);
      assert.match(value, /use read tools only/);
      assert.match(value, /Do not submit, retry or publish/);
      assert.match(await readText(page, '#return-instructions ul'), check);
      assert(!value.includes(origin) && !value.includes(palmer.id) && !value.includes(watch.id));
      const count = requests.length;
      await click(page, '#return-instructions button');
      assert.equal(await page.eval('copies.at(-1)'), value);
      assert.equal(requests.length, count);
    };
    const grid = async selector => {
      for (const width of [320,390,768,1360]) {
        await page.send('Emulation.setDeviceMetricsOverride', {width,height:width === 1360 ? 900 : 720,deviceScaleFactor:1,mobile:false});
        await page.eval('document.fonts.ready.then(()=>true)');
        assert(await page.eval(`(async()=>{
          if(document.documentElement.scrollWidth > innerWidth) return false;
          const controls = [...document.querySelectorAll(${JSON.stringify(selector)})].filter(el=>el.checkVisibility());
          for (const el of controls) {
            el.scrollIntoView({block:'center'});
            const r = el.getBoundingClientRect();
            if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight ||
                !el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2))) return false;
          }
          return controls.length > 0;
        })()`), selector + ' at ' + width);
      }
    };
    const appearance = async skin => {
      if (await page.eval('document.querySelector(".header-toggle")?.checkVisibility()')) await click(page,'.header-toggle');
      await click(page,'.appearance-button');
      await click(page,'.appearance-dialog input[value="' + skin + '"]');
      await click(page,'.appearance-dialog button');
      await ready(page, 'document.documentElement.dataset.skin === "' + skin + '" && !document.querySelector(".appearance-dialog")',skin);
    };
    const publication = '/public-requests/' + palmer.id;
    const research = '#research/' + palmer.id;
    const catalog = '/assistant-connections.json';
    const meta = '/.well-known/oauth-protected-resource/api/agent-';
    // A wrapping third row can still pass overflow and hit-target checks.
    await go('/explore');
    assert(await page.eval(`!document.querySelector('.explore-search [name=open]') &&
      ['.header-main a', '.search-line button', '.explore-browse .action-link'].every(selector =>
        getComputedStyle(document.querySelector(selector)).transitionDuration === '0s')`), 'no duplicate scope or default-color transition');
    const viewport = async (width, mobile) => {
      await page.send('Emulation.setDeviceMetricsOverride', {width,height:635,deviceScaleFactor:1,mobile});
      await page.eval('document.fonts.ready.then(()=>true)');
    };
    const inView = selector => page.eval(`(() => {
      const a = document.querySelector(${JSON.stringify(selector)});
      const r = a.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
        a.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
    })()`);
    const beatShortcut = '.explore-beat[href="#lounge-play"]';
    const beatCard = '.lounge-cards a[href="#lounge-play"]';
    for (const [width, showBeat] of [[320,true],[384,true],[820,false]]) {
      await viewport(width,true);
      assert.equal(await page.eval('scrollY'),0);
      for (const id of ['study-results','project-results','lounge']) {
        assert(await inView('.explore-jumps a[href="#'+id+'"]'), 'first-screen jump to '+id+' at '+width);
      }
      if (showBeat) {
        assert(await inView(beatShortcut), 'first-screen beat shortcut at '+width);
        assert(await page.eval('document.querySelector(".explore-beat .fold-drawing").checkVisibility()'));
        assert(await inView('.explore-browse .action-link'), 'first-screen project creation at '+width);
      } else {
        assert(!await page.eval('document.querySelector(".explore-beat").checkVisibility()'));
      }
      assert(await page.eval(`(()=>{
        const top = [...document.querySelectorAll('header .wordmark, .header-tools > a, .header-toggle')];
        const main = [...document.querySelectorAll('.header-main a')];
        const first = top[0].getBoundingClientRect(), second = main[0].getBoundingClientRect();
        const sameRow = (items,row) => items.length === 3 && items.every(a => {
          const r = a.getBoundingClientRect();
          return Math.abs(r.y-row.y)<1 && r.height>=44 && r.left>=0 && r.right<=innerWidth &&
            a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        });
        return first.bottom<=second.top && sameRow(top,first) && sameRow(main,second) &&
          main.every(a=>Math.abs(a.getBoundingClientRect().width-second.width)<1) &&
          !document.getElementById('header-options').checkVisibility();
      })()`), 'two mobile navigation rows at '+width);
    }
    const checkCurrentLink = async (nav, current) => {
      assert(await page.eval(`(()=>{
        const menu = document.querySelector('${nav}');
        const links = menu.querySelectorAll('a[aria-current]');
        const a = links[0], peer = menu.querySelector('a:not([aria-current])');
        if (links.length !== 1 || a.getAttribute('aria-current') !== '${current}' || !a.checkVisibility()) return false;
        const css = getComputedStyle(a), normal = getComputedStyle(peer);
        return css.color !== normal.color && Number(css.fontWeight) > Number(normal.fontWeight) &&
          css.textDecorationLine === 'none' && css.boxShadow === 'none' &&
          getComputedStyle(a,'::after').content === 'none';
      })()`), 'current destination in '+nav);
    };
    await checkCurrentLink('.header-main','page');
    await checkCurrentLink('.explore-views','page');
    await page.send('Emulation.setEmulatedMedia', {features:[{name:'forced-colors',value:'active'}]});
    assert(await page.eval(`getComputedStyle(document.querySelector('.header-main a[aria-current]')).textDecorationLine === 'underline'`));
    await page.send('Emulation.setEmulatedMedia', {features:[]});
    await viewport(1366,false);
    await checkCurrentLink('.header-main','page');
    assert(!await page.eval('document.querySelector(".explore-beat").checkVisibility()'));
    await viewport(384,true);
    assert(!await page.eval('!!document.querySelector(".header-toggle[aria-current]")'));
    const normalStroke = await page.eval('parseFloat(getComputedStyle(document.querySelector(".header-toggle svg")).strokeWidth)');
    await page.eval('document.querySelector(".header-toggle").focus()');
    await click(page,'.header-toggle');
    await ready(page, 'document.querySelector("#header-options:popover-open")?.checkVisibility()', 'settings opened');
    const press = async key => {
      for (const type of ['keyDown','keyUp']) {
        await page.send('Input.dispatchKeyEvent', {type, key, code:key, windowsVirtualKeyCode:key === 'Enter' ? 13 : 27});
      }
    };
    await press('Escape');
    await ready(page, '!document.querySelector(":popover-open") && document.activeElement.matches(".header-toggle")', 'dismiss settings');
    await appearance('ink');
    assert(await page.eval('document.activeElement.matches(".header-toggle") && !document.querySelector(":popover-open")'));
    await click(page,'.header-toggle');
    await click(page,'#header-options a[href="/settings/models"]');
    await ready(page, 'document.querySelector("#header-options a[aria-current=page]")?.pathname === "/settings/models"', 'model settings');
    assert(await page.eval(`(() => {
      const gear = document.querySelector('.header-toggle[aria-current=true]');
      return gear?.checkVisibility() && getComputedStyle(gear,'::after').content === 'none' &&
        parseFloat(getComputedStyle(gear.querySelector('svg')).strokeWidth) > ${normalStroke};
    })()`), 'the current settings section uses a heavier gear');
    const checkSettings = async expanded => {
      const {nodes} = await page.send('Accessibility.getFullAXTree');
      const gear = nodes.find(n => !n.ignored && n.role?.value === 'button' && n.name?.value === 'Settings');
      assert.equal(gear?.description?.value, 'Model settings');
      assert.equal(gear.properties.find(p => p.name === 'expanded')?.value.value, expanded);
      assert.equal(nodes.some(n => !n.ignored && n.role?.value === 'link' && n.name?.value === 'Model settings'), expanded);
    };
    await checkSettings(false);
    await click(page,'.header-toggle');
    await checkSettings(true);
    await viewport(1360,false);
    await ready(page, '!document.querySelector(":popover-open") && !document.querySelector(".header-toggle").checkVisibility()', 'inline tools');
    assert(await page.eval('document.querySelector("#header-options a[aria-current=page]")?.checkVisibility()'));
    await grid('header nav a, header button');
    await appearance('light');
    await go('/');
    // Measure the three destinations before any helper scrolls to a control.
    const taskLink = task => '.entry-intro a[data-task="' + task + '"]';
    const tasks = ['explore','start','resume'];
    const language = 'button[popovertarget="intro-language"]';
    const agentGuide = '.intro-agent[href="#agents"]';
    const ways = '.entry-intro a[href="#ways"]';
    const opened = task => ready(page, `document.querySelector('#intro-${task}:modal')?.contains(document.activeElement)`, task + ' dialog');
    for (const width of [320,352,384,1366]) {
      await viewport(width,width < 1366);
      assert.equal(await page.eval('scrollY'),0);
      for (const selector of [...tasks.map(taskLink),agentGuide,language,ways,'.intro-jump a[href="#with-ai"]']) {
        assert(await inView(selector), 'first-screen target ' + selector + ' at ' + width);
      }
    }
    assert.match(await readText(page, language), /Language/);
    await click(page, language);
    await ready(page, 'document.querySelector("#intro-language:popover-open")?.innerText.includes("English")', 'current language');
    await press('Escape');
    await ready(page, '!document.querySelector("#intro-language:popover-open")', 'dismiss language');
    // Exercise the real controls and leave English selected for the rest of this journey.
    const destinations = () => page.eval(`Array.from(document.querySelectorAll('.entry-intro a, .intro-ways a'),
      link => link.getAttribute('href'))`);
    const beforeLanguage = await destinations();
    for (const width of [320, 384, 1366]) {
      await viewport(width, width < 1366);
      for (const {tag, dir} of [...locales.slice(1), locales[0]]) {
        await click(page, language);
        await click(page, '#intro-language [data-locale="' + tag + '"]');
        await ready(page, 'document.documentElement.lang === ' + JSON.stringify(tag) +
          ' && !document.querySelector("#intro-language:popover-open")', 'locale loaded ' + tag);
        assert.deepEqual(await page.eval('[document.documentElement.lang, document.documentElement.dir]'), [tag, dir]);
        assert.equal(await readText(page, '#story-title'), translate(tag, 'home.watchStory'));
        assert.equal(await readText(page, '[data-story-reading=c2] p'), translate(tag, 'home.watchStudyNote'));
        assert.equal(await readText(page, agentGuide), translate(tag, 'home.agentGuide'));
        assert.equal(await readText(page, '#agents'), translate(tag, 'ways.agents'));
        assert.deepEqual(await destinations(), beforeLanguage);
        for (const selector of [...tasks.map(taskLink), agentGuide, language, ways, '.intro-jump a[href="#with-ai"]']) {
          assert(await inView(selector), tag + ' first-screen target ' + selector + ' at ' + width);
        }
      }
    }
    // No automatic assistant handoff, role registration or reading receipt.
    const storyRequests = requests.length;
    const followUp = '[data-story-source=c5]';
    await click(page, followUp);
    assert.deepEqual(await page.eval(`['#story-compare','#story-draft'].map(s => document.querySelector(s).getAttribute('href'))`),
      ['/news-watch/ai-history#c5/for/c2','/news-watch/first-edition/from/c5/for/c2']);
    await click(page, '.story-time button:first-of-type');
    assert(await page.eval(`document.querySelector('#story-pending').checkVisibility() &&
      getComputedStyle(document.querySelector('.story-update')).display === 'none' &&
      !document.querySelector('.intro-story [data-story-source=c5]').checkVisibility() &&
      !document.querySelector('.intro-story [data-story-reading]:not([hidden]), #story-draft:not([hidden]), .intro-story [data-open=brief]:not([hidden])')`));
    await page.eval('history.back()');
    await ready(page, 'document.querySelector("[data-story-reading=c5]")?.checkVisibility()', 'restore follow-up');
    await page.eval('document.querySelector(".intro-story [data-open=brief]").focus()');
    await press('Enter');
    await ready(page, 'document.querySelector("#story-brief:modal")', 'manual public brief');
    const briefText = () => page.eval('document.querySelector("#story-brief textarea").value');
    const minimal = await briefText();
    assert(minimal.includes('Did AI speed up software development?') && minimal.includes('2025-07-10') &&
      minimal.includes('2026-02-24') && minimal.includes('#c5/for/c2') && !minimal.includes('TechCrunch'));
    await click(page, '#story-both');
    const extended = await briefText();
    assert(extended.includes('TechCrunch') && extended.includes('Ars Technica'));
    const reference = extended.split('\n')[0];
    assert.notEqual(reference,minimal.split('\n')[0]);
    await fill(page, {'#story-reply':minimal.split('\n')[0]+'\nOther context'});
    assert(await page.eval('document.querySelector("#story-wrong").checkVisibility() && document.querySelector("#story-save").hidden'));
    await fill(page, {'#story-reply':reference+'\n'+'x'.repeat(1501)});
    assert(await page.eval('document.querySelector("#story-save").hidden'));
    await fill(page, {'#story-reply':reference+'\nReview locally. No automatic publication.'});
    assert(await page.eval('document.querySelector("#story-save").checkVisibility() && document.querySelector("#story-wrong").hidden'));
    await click(page, '#story-select');
    assert(await page.eval('document.activeElement.selectionEnd === document.activeElement.value.length'));
    await press('Escape');
    await ready(page, 'document.activeElement.matches("[data-open=brief]")', 'dismiss without submitting');
    await ready(page,'!document.querySelector("#story-reply").value','reply cleared');
    await click(page, '.story-agents');
    assert.equal(await page.eval('document.querySelector("#story-agent-source").hash'),'#c5/for/c2');
    await click(page, '#story-agents [data-done]');
    assert.equal(requests.length, storyRequests);
    assert.deepEqual(await page.eval('copies'), []);
    await click(page, '[data-story-source=c2]');
    assert.deepEqual(await destinations(), beforeLanguage);
    await page.eval(`document.querySelector('${taskLink('explore')}').focus()`);
    await press('Enter');
    await opened('explore');
    assert(await page.eval(`document.querySelector('#intro-explore a[href$="#review-study"]')?.checkVisibility()`));
    for (const id of ['complete','missing-column','material-only']) {
      await click(page, '#intro-explore [data-case="' + id + '"]');
      assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('#intro-explore [data-case][aria-pressed=true]'),
        button => button.dataset.case)`), [id]);
    }
    assert(await page.eval(`document.querySelector('#intro-explore a[href$="#observation-material-only"]')?.checkVisibility()`));
    await press('Escape');
    await ready(page, `!document.querySelector(':modal') && document.activeElement.matches('${taskLink('explore')}')`, 'focus returns to Explore');
    await click(page, taskLink('start'));
    await opened('start');
    assert(await page.eval(`document.querySelector('#intro-start #project-help')?.checkVisibility() &&
      document.querySelector('#intro-start a[href="/projects"]')?.checkVisibility()`));
    await click(page, '#intro-start .intro-close');
    await click(page, agentGuide);
    await ready(page, 'location.hash === "#agents" && document.querySelector("#agents")?.checkVisibility()', 'agent guide');
    assert(await page.eval(`document.querySelector('main .intro-ways a[href="/public-entry.json"]')?.checkVisibility()`));
    await click(page, ways);
    await ready(page, 'location.hash === "#ways" && document.querySelector("#ways")?.checkVisibility()', 'ways to work');
    await configure('open');
    const themedGrid = async selector => {
      for (const skin of ['ink','blue','light']) {
        await appearance(skin);
        await grid(selector);
      }
    };
    await themedGrid('.entry-intro a, .intro-agent, ' + language + ', .entry-tools a, .entry-lounge, .fold-cover');
    for (const task of tasks) {
      await click(page, taskLink(task));
      await opened(task);
      await grid('#intro-' + task + ' :is(a,button)');
      await click(page, '#intro-' + task + ' .intro-close');
    }
    assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('.fold-cover [data-branch] text'),
      item => Number(item.textContent))`), expectedFits.slice(2).map(([n]) => n));
    assert(await page.eval(`getComputedStyle(document.querySelector('.feature-bench'),'::after').content === 'none'`));
    assert.match(await readText(page,'#tools-help'), /brief.*copy or download.*No account is linked/i);
    await click(page, '.entry-tools a[href="/connect#tools/codex"]');
    await ready(page, 'document.querySelector("#tool-choice h2")?.textContent === "Codex CLI"', 'Codex first');
    await click(page, '#tool-private a[href="#files/codex"]');
    await ready(page, 'document.querySelector("#host")?.value === "codex"', 'Codex file setup');
    assert.match(await readText(page, '#instructions'), /codex mcp list/);
    await click(page, '#tools-link');
    await ready(page, 'document.activeElement === document.querySelector("#tool-choice h2")', 'tool focus');
    assert(await page.eval('document.querySelector("#setup-guide").hidden && !document.querySelector("#instructions").textContent'));
    const additionalClient = '#tool-choice details a[href^="#tools/claude-code"]';
    assert(await page.eval(`!document.querySelector('#tool-choice').innerText.includes('Claude') &&
      document.querySelector('${additionalClient}')?.checkVisibility() === false`), 'additional clients start collapsed');
    await click(page, '#tool-choice summary');
    assert(await page.eval(`document.querySelector('${additionalClient}').checkVisibility()`));
    await themedGrid('.connection-mode a, #tool-choice a, #tool-routes a');
    const clients = await page.eval('Array.from(document.querySelectorAll("#tool-choice .tool-links a"), el => el.hash.split("/").at(-1))');
    assert.deepEqual(clients.slice().sort(), ['antigravity','chatgpt','claude-code','cline','codex','copilot','cursor','hermes',
      'openclaw','opencode','opencode-v2','other','pi']);
    for (const client of clients) {
      await go('/connect#tools/' + client + '/check');
      await ready(page, 'document.querySelector("#brief-activity")?.value === "check" && document.querySelector("#tool-choice h2").textContent !== "Choose a tool"', 'public tool ' + client);
      assert(await page.eval('document.querySelector("#tool-brief textarea").value.includes("168 of 723")'));
      await go('/connect#tools');
      await ready(page, 'document.querySelector("#tool-choice summary")?.checkVisibility()', 'tool list');
    }
    await click(page, '#tool-choice summary');
    await click(page, '#tool-choice a[href="#tools/cursor"]');
    await ready(page, 'document.querySelector("#tool-choice")?.innerText.includes("Only file tool discovery")', 'discovery limits');
    await go('/connect');
    await ready(page, 'document.querySelector("#tools-link").getAttribute("aria-current") === "location" && document.querySelector("#tool-routes").checkVisibility()', 'tools by default');
    await go('/');
    assert(!await page.eval('document.body.innerText.includes("Claude")'));
    await click(page, '.entry-tools a[href="/connect#tools"]');
    await ready(page, 'document.querySelector("#tool-routes")?.checkVisibility()', 'more tools from home');
    assert.deepEqual(await page.eval('Array.from(document.querySelectorAll("#tool-routes a"), a=>a.getAttribute("href"))'),
      ['/public-entry.json',catalog,'/explore.json?open=1','#files','#projects','#resume','/settings/models']);
    await go('/');
    await click(page, '.entry-tools a[href="/connect#tools/chatgpt"]');
    await ready(page, 'document.querySelector("#tool-brief textarea")?.readOnly', 'manual public brief');
    const preview = () => page.eval('document.querySelector("#tool-brief textarea").value');
    assert.match(await preview(), /10010010/);
    const notice = await readText(page, '#brief-scope');
    assert.equal(notice, 'Keep the reply here. Do not sign in, post, submit or make paid calls.');
    assert.equal(notice, (await preview()).split('\n').at(-1));
    assert(await page.eval(`(() => {
      const scope = document.querySelector('#brief-scope');
      const controls = document.querySelectorAll('#tool-brief button, #tool-brief [download]');
      return scope.checkVisibility() && controls.length === 2 && [...controls].every(control =>
        control.getAttribute('aria-describedby') === scope.id &&
        scope.getBoundingClientRect().bottom <= control.getBoundingClientRect().top);
    })()`), 'show the exported limits above both actions outside the scrollable preview');
    assert.equal(await page.eval('copies.length'), 0);
    assert(await page.eval(`[...document.querySelectorAll('#tool-brief a')].some(a =>
      a.href === 'https://chatgpt.com/' && a.target === '_blank' && a.relList.contains('noopener') && a.relList.contains('noreferrer'))`));
    const publicReads = requests.length;
    await page.eval('document.querySelector("#brief-activity").focus()');
    await fill(page, {'#brief-activity':'palmer'});
    await ready(page, 'document.querySelector("#tool-brief textarea")?.value.includes("333")', 'change activity');
    assert.equal(await page.eval('document.activeElement.id'), 'brief-activity');
    assert.equal(await page.eval('document.querySelector("#tools-link").hash'), '#tools/choose/palmer');
    const palmerText = await preview();
    assert.equal(await readText(page, '#brief-scope'), notice);
    assert(palmerText.endsWith(notice));
    assert.match(palmerText, /https:\/\/augnes.com\/research\/palmer-penguins#review-study/);
    await click(page, '#tool-brief button');
    assert.equal(await page.eval('copies.at(-1)'), palmerText);
    const file = 'augnes-palmer.txt';
    await downloadBrowserFiles(page, root, [file], wait, () => click(page, '#tool-brief [download]'), 'public text file');
    assert.equal(readFileSync(path.join(root, file), 'utf8'), palmerText);
    await click(page, '#tool-choice a[href="#tools/choose/palmer"]');
    await click(page, '#tool-choice a[href="#tools/codex/palmer"]');
    await ready(page, 'document.querySelector("#tool-choice h2")?.textContent === "Codex CLI"', 'switch client');
    assert.equal(await preview(), palmerText);
    assert(await page.eval('document.querySelector("#tool-brief a[target]") === null'));
    await page.eval('navigator.clipboard.writeText = async () => { throw Error("declined"); }');
    await click(page, '#tool-brief button');
    assert.equal(await page.eval('window.getSelection().toString()'), palmerText);
    await themedGrid('#tool-choice select, #tool-choice a, #tool-brief button, #tool-brief a, #tool-private a');
    await go('/connect#tools/other/unlisted');
    await ready(page, 'document.querySelector("#tool-brief").hidden', 'reject unknown activity');
    assert(!await page.eval('!!document.querySelector("#tool-brief textarea")'));
    assert.equal(requests.length, publicReads);
    // Enter from home and use a touch on the first card. No cross-site
    // navigation, clipboard write or authenticated request is needed to try it.
    await go('/');
    await page.send('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
    await page.send('Emulation.setTouchEmulationEnabled', {enabled:true});
    const tap = async (selector, align = true) => {
      const point = await page.eval(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (${align}) element.scrollIntoView({block:'center'});
        const rect = element.getBoundingClientRect();
        return {x:rect.x+rect.width/2, y:rect.y+rect.height/2};
      })()`);
      await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await page.eval('document.fonts.ready.then(()=>true)');
    await tap(taskLink('start'),false);
    await opened('start');
    assert(await page.eval(`!document.querySelector('#intro-start #project-help') &&
      document.querySelector('#intro-start a[href="/news-watch/first-edition"]')?.checkVisibility()`),
      'a public draft stays available while project enrollment is paused');
    await tap('#intro-start .intro-close',false);
    await ready(page, '!document.querySelector(":modal")', 'dismiss project options by touch');
    assert(await page.eval(`document.querySelectorAll('.entry-tools a').length === 3 &&
      [...document.querySelectorAll('.entry-tools a')].every(a => a.checkVisibility())`));
    await tap('.entry-lounge');
    await ready(page, 'location.hash === "#lounge" && document.readyState === "complete" && document.querySelector("#lounge")', 'Lounge');
    await page.eval('document.fonts.ready.then(()=>true)');
    assert.equal(await page.eval(`new Set(Array.from(document.querySelectorAll('.lounge-cards .fold-drawing'),
      drawing => drawing.innerHTML)).size`), 3);
    await tap('a[href="#lounge-watch"]');
    await ready(page, 'document.querySelector("#lounge-watch").checkVisibility()', 'clip choices');
    await page.send('Emulation.setTouchEmulationEnabled', {enabled:false});
    assert(await page.eval(`document.querySelector('#lounge-watch a[target="_blank"]').href === 'https://augnes-fallingwater.hynk1240.chatgpt.site/'`));
    await click(page, '#lounge-watch input[value="Unsure"]');
    await fill(page, {'#clip-note':'local-only cue'});
    await click(page, 'input[name="clip-2"][value="B"]');
    await click(page, '#include-cue');
    await click(page, 'button[aria-label="Clear clip 1"]');
    assert(await page.eval(`document.activeElement.name === 'clip-1' && !document.querySelector('input[name="clip-1"]:checked') &&
      document.querySelector('#include-cue').checked && document.querySelector('#clip-note').value === 'local-only cue'`));
    const remaining = await readText(page,'#lounge-watch pre');
    assert(!remaining.includes('Clip 1') && remaining.includes('Clip 2 · B') && remaining.includes('Timing cue · local-only cue'));
    // Switching languages changes the dynamic controls, never the canonical
    // clip choice, local timing cue or preview that the visitor can copy.
    for (const tag of ['ko','en']) {
      if (!await page.eval('document.querySelector(".language-trigger").checkVisibility()')) await click(page,'.header-toggle');
      await click(page,'.language-trigger');
      await click(page,'#intro-language [data-locale="' + tag + '"]');
      await ready(page,'document.documentElement.lang === "' + tag + '" && !document.querySelector("#intro-language:popover-open")','Explore language ' + tag);
      assert.equal(await readText(page,'#lounge-watch output'), translate(tag,'explore.unanswered'));
      assert.equal(await page.eval('document.querySelectorAll("#lounge-watch button[data-clear]")[1].getAttribute("aria-label")'),
        translate(tag,'explore.clearClip',{n:2}));
      assert.equal(await readText(page,'#lounge-watch pre'), remaining);
    }
    if (await page.eval('!!document.querySelector("#header-options:popover-open")')) await click(page,'.header-toggle');
    await click(page, 'button[aria-label="Clear clip 2"]');
    await click(page, '#include-cue');
    assert(await page.eval('document.querySelector("#lounge-watch .result-copy button").disabled && document.querySelector("#lounge-watch pre").hidden'));
    await click(page, '#lounge-watch input[value="Unsure"]');
    await themedGrid('.lounge-cards a, #lounge-watch a, #lounge-watch label, #clip-note, #lounge-watch button');
    await click(page, '#lounge-watch a[href="#lounge"]');
    await click(page, beatCard);
    assert(await page.eval('!document.querySelector("#lounge-watch").checkVisibility()'));
    const copyTop = () => page.eval(`document.querySelector('#lounge-play .result-copy button').getBoundingClientRect().top -
      document.getElementById('lounge-play').getBoundingClientRect().top`);
    const initialTop = await copyTop();
    await page.eval('document.querySelector(".beat-pick input").focus()');
    for (const type of ['keyDown','keyUp']) {
      await page.send('Input.dispatchKeyEvent',{type,key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
    }
    await ready(page, 'document.querySelector(".beat-pick input:checked")?.value === "2"', 'choose a beat by keyboard');
    await click(page, '.beat-pick label:nth-child(4)');
    assert(await page.eval(`[...document.querySelectorAll('.beat-pick strong')].filter(el=>el.checkVisibility()).length === 1 &&
      document.querySelector('.beat-pick input:checked').value === '4'`));
    assert(await page.eval('document.querySelector("#lounge-play .result-copy button").disabled'));
    assert.equal(await copyTop(), initialTop);
    await fill(page, {'#beat-title':'local-only title'});
    assert.equal(await copyTop(), initialTop);
    await click(page, '#lounge-play [data-clear]');
    assert(await page.eval(`document.querySelector('#beat-title').value === 'local-only title' &&
      document.querySelector('#lounge-play .result-copy button').disabled && !document.querySelector('.beat-pick :checked') &&
      document.querySelector('.beat-signal code').textContent === '10010010' && !document.querySelector('.beat-signal .changed')`));
    await click(page, '.beat-pick label:nth-child(4)');
    await themedGrid('#lounge-play a, .beat-pick label, #beat-title, #lounge-play button');
    await click(page, 'a[href="#lounge-check"]');
    await fill(page, {'#claim-note':'   '});
    assert(await page.eval('document.querySelector("#lounge-check button").disabled'));
    await fill(page, {'#claim-note':'local-only prediction <b>literal</b>\nsecond line'});
    await grid('#lounge-check a, #claim-note, #lounge-check button');
    assert(await page.eval('!document.querySelector("#lounge form") && copies.length === 0'));
    const loungeReads = requests.length;
    const copyResult = async (selector = '.lounge-task:target') => {
      const before = await page.eval('copies.length');
      await click(page,selector + ' .result-copy button');
      assert.equal(await page.eval('copies.length'), before + 1);
      const copy = await page.eval('copies.at(-1)');
      assert.equal(copy,await page.eval('document.querySelector(' + JSON.stringify(selector + ' .result-copy pre') + ').textContent'));
      assert(await page.eval(`(() => {
        const panel = document.querySelector(${JSON.stringify(selector + ' .result-copy')});
        if (!panel.querySelector('.result-header')) return true;
        const status = panel.querySelector('[role=status]');
        return !!status.textContent && status.getBoundingClientRect().bottom <= panel.querySelector('pre').getBoundingClientRect().top;
      })()`), 'the copy confirmation stays with the action above an expanding preview');
      return copy;
    };
    const activityURL = copy => copy.match(/^Activity · (https:\/\/\S+)$/m)?.[1];
    await page.eval('history.replaceState(null, "", "/explore?q=private-context#lounge-check")');
    const prediction = await copyResult();
    assert.equal(activityURL(prediction),origin + '/explore#lounge-check');
    assert.equal(prediction.match(/https?:\/\//g).length,1);
    assert.match(prediction,/untested.*local-only prediction <b>literal<\/b>\nsecond line/);
    assert(!prediction.includes('local-only cue') && !prediction.includes('local-only title'));
    await click(page,'a[href="#lounge-watch"]');
    const clips = await copyResult();
    assert.equal(activityURL(clips),origin + '/explore#lounge-watch');
    assert.match(clips,/simulated design brief/);
    assert.match(clips,/^Clips · https:\/\/augnes-fallingwater\.hynk1240\.chatgpt\.site\/$/m);
    assert.match(clips,/Clip 1 · Unsure/);
    assert(!clips.includes('Clip 2') && !clips.includes('local-only'));
    await click(page,'#include-cue');
    assert.equal(await readText(page,'#lounge-watch [role=status]'),'');
    assert.match(await copyResult(),/^Timing cue · local-only cue$/m);
    await page.eval('document.querySelector("#lounge-watch a[target=_blank]").setAttribute("href","")');
    await click(page,'#include-cue');
    const withoutClips = await copyResult();
    assert.equal(activityURL(withoutClips),activityURL(clips));
    assert(!withoutClips.includes('Clips ·') && !withoutClips.includes('local-only') && !withoutClips.includes('private-context'));
    await click(page,beatCard);
    let flip;
    for (const position of [4,1,2,3,5,6,7,8]) {
      await click(page,'.beat-pick input[value="' + position + '"]');
      const result = await copyResult();
      assert.match(result,/fictional exercise/);
      assert.equal(activityURL(result),origin + '/explore#lounge-play');
      assert.equal(result.match(/https?:\/\//g).length,1);
      flip = result;
      const digits = result.match(/My result · ([01]{8})\n/)[1];
      assert.equal(await readText(page,'.beat-signal code'), digits);
      assert.deepEqual(await page.eval(`Array.from(document.querySelectorAll('.beat-signal g'), g => g.dataset.digit)`), [...digits]);
      assert.equal(await readText(page,'.beat-signal output span'), 'Position ' + position + ' · ' + '10010010'[position-1] + ' → ' + digits[position-1]);
      assert.deepEqual([...digits].flatMap((bit,i)=>bit !== '10010010'[i] ? [i+1] : []),[position]);
      assert(result.includes('position · ' + position + ' ') && result.endsWith('local-only title'));
      assert(!result.includes('local-only cue') && !result.includes('local-only prediction'));
    }
    await page.eval('navigator.clipboard.writeText = async () => { throw Error("declined"); }');
    await click(page,'#lounge-play .result-copy button');
    await ready(page,'document.activeElement.matches("#lounge-play pre") && window.getSelection().toString() === copies.at(-1)','select result for manual copy');
    await click(page,'a[href="#lounge-check"]');
    assert.equal(requests.length,loungeReads,'editing and copying stay on the page');
    const codaLinks = () => page.eval(`Array.from(document.querySelectorAll('#lounge a[href^="/public-projects/"]'),a=>a.pathname)`);
    assert.deepEqual(await codaLinks(),[]);
    for (const [activity, client, expectedText] of [
      ['check','other',/168 of 723/], ['watch','openclaw',/six-second/], ['play','chatgpt',/10010010/],
    ]) {
      await click(page, '#lounge-' + activity + ' a[href^="/connect"]');
      await click(page, '#tool-choice a[href="#tools/' + client + '/' + activity + '"]');
      await ready(page, 'document.querySelector("#brief-activity")?.value === ' + JSON.stringify(activity), 'activity preserved');
      const text = await preview();
      assert.match(text, expectedText);
      assert(!text.includes('local-only') && !text.includes(origin));
      if (activity === 'watch') {
        await go('/explore#lounge-play');
      } else {
        await click(page, '#tool-brief a[href="/explore#lounge-' + activity + '"]');
        await ready(page, 'document.querySelector(".lounge-task:target")?.checkVisibility()', 'reopen exercise');
        if (activity === 'check') await click(page, 'a[href="#lounge-watch"]');
      }
    }
    await go('/explore?q=bills');
    assert(!await page.eval('!!document.querySelector("#lounge, .explore-jumps, .explore-beat")'));
    // Pin one disposable listing to the editorial example. No live service is contacted.
    const listing = await server.db.prepare("SELECT listing_id, material FROM web_planning_project_listing WHERE json_extract(material,'$.publication_id')=?").bind(watch.id).first();
    const replace = (from,to,material) => server.db.prepare('UPDATE web_planning_project_listing SET listing_id=?,material=? WHERE listing_id=?').bind(to,material,from).run();
    const coda = '892dba94-cc4e-4d87-9c72-cb74a63975fb';
    await replace(listing.listing_id,coda,JSON.stringify({...JSON.parse(listing.material),name:'CodaBridge',
      result_url:'https://codabridge-android-check.hynk1240.chatgpt.site/'}));
    try {
      await go('/explore#lounge-play');
      assert.deepEqual(await codaLinks(),Array(2).fill('/public-projects/'+coda));
      await click(page,'a[href="#lounge-check"]');
      await fill(page,{'#claim-note':'An untested idea'});
      const listed = await copyResult();
      assert.equal(activityURL(listed),activityURL(prediction));
      assert.equal(listed.match(/https?:\/\//g).length,1,'a live project is not evidence for a prediction');
      await click(page,beatCard);
      await click(page,'#lounge-play a[href="/public-projects/' + coda + '"]');
      await ready(page,'document.querySelector(".project-home h1")?.textContent.includes("CodaBridge")','listed project from Flip');
    } finally { await replace(coda,listing.listing_id,listing.material); }

    await viewport(384,true);
    await page.send('Emulation.setTouchEmulationEnabled', {enabled:true});
    await go('/explore');
    await page.eval('document.fonts.ready.then(()=>true)');
    assert.equal(await page.eval('scrollY'),0);
    await tap(beatShortcut,false);
    await ready(page,'document.activeElement.id==="lounge-play" && ' +
      'document.querySelector("#lounge-play:target .beat-pick")?.checkVisibility()',
      'jump directly to the existing beat editor');
    assert(await inView('.beat-pick label'));
    // The free check supplies the actual research judgment. A clip choice,
    // a fictional exercise and a prediction cannot acquire this evidence.
    await go('/explore');
    await page.eval('document.fonts.ready.then(()=>true)');
    await tap('.explore-jumps a[href="#study-results"]',false);
    await ready(page,'document.activeElement.id==="study-results"','jump over the Lounge to published studies');
    assert(await inView('.study-list li > a'));
    await tap('.study-list a[href="/research/palmer-penguins#review-study"]');
    await ready(page,'document.querySelector("#review-check")?.checkVisibility() && document.readyState==="complete"','Palmer review');
    await page.eval('document.fonts.ready.then(()=>true)');
    assert(await page.eval('!!document.querySelector("#editorial-review + p .fold-recorded")'));
    await tap('#review-check');
    await ready(page,'document.querySelector("#study-links [aria-current=location]")?.hash==="#review-current"','check reveals the selection');
    assert(await inView('#review-guidance a') && await inView('#review-current a[href="#review-selection"]'));
    await tap('#review-current a[href="#review-selection"]',false);
    await ready(page,'document.activeElement.id==="review-selection"','focus on the claims');
    assert(await inView('#claim-pooled-trend') && await inView('#claim-within-group-trend'));
    assert.equal(await page.eval('document.querySelectorAll("#review-proposals input:checked").length'),2);
    await page.send('Emulation.setTouchEmulationEnabled', {enabled:false});
    await click(page,'#choose-pooled-trend');
    await click(page,'#review-copy summary');
    const simple = await copyResult('#review-copy');
    assert.equal(activityURL(simple),origin+'/research/palmer-penguins#review-study');
    assert.match(simple,/Revised · Within each/);
    assert.match(simple,/2007–2009/);
    assert(!simple.includes('Retained') && !simple.includes(digest) && !simple.includes('CSV'));
    await click(page,'#include-evidence');
    const measured = await copyResult('#review-copy');
    assert.equal(activityURL(measured),activityURL(simple));
    assert.match(measured,/2007–2009/);
    assert(measured.includes(digest));
    assert.deepEqual(sourceRows.filter(id=>measured.includes('- '+id+' · n=')),sourceRows.slice(2));
    await grid('#review-copy summary, #review-copy label, #review-copy button, #review-copy pre');
    await click(page,'#choose-within-group-trend');
    assert(await page.eval('document.querySelector("#review-copy button").disabled && !document.querySelector("#review-copy pre").textContent'));
    await click(page,'#choose-pooled-trend');
    const pooled = await copyResult('#review-copy');
    assert.deepEqual(sourceRows.filter(id=>pooled.includes('- '+id+' · n=')),sourceRows.slice(0,2));
    assert.doesNotMatch(pooled,/2007–2009/);
    await click(page,'#choose-within-group-trend');
    const both = await copyResult('#review-copy');
    assert.equal(both.match(/2007–2009/g)?.length,1);
    assert.deepEqual(sourceRows.filter(id=>both.includes('- '+id+' · n=')),sourceRows);
    // Losing the original between preview and click must not copy a stale link.
    const writes = await page.eval('copies.length');
    await page.eval(`{
      const source = document.querySelector('[data-study-csv]');
      source.href = source.href.replace('/penguins.csv','/other.csv');
    }`);
    await click(page,'#review-copy button');
    assert.equal(await page.eval('copies.length'),writes);
    assert(await page.eval('document.querySelector("#include-evidence").disabled && !document.querySelector("#review-copy pre").textContent.includes("CSV")'));
    await page.eval('document.querySelector("[data-study-csv]").href = document.querySelector("#review-study").dataset.csv');
    await click(page,'#review-copy summary');
    await click(page,'#review-copy summary');
    await ready(page,'!document.querySelector("#include-evidence").disabled','original available again');
    await click(page,'#include-evidence');
    await page.eval('document.querySelector("[data-study-csv]").remove()');
    await click(page,'#review-copy button');
    assert.equal(await page.eval('copies.length'),writes);
    const noSource = await copyResult('#review-copy');
    assert.equal(activityURL(noSource),activityURL(simple));
    assert.match(noSource,/2007–2009/);
    assert(!noSource.includes(digest) && !noSource.includes('CSV') && !noSource.includes(' · n='));

    // A second browser profile gets the clipboard text only. Use exactly
    // the links in it after the temporary project has left the directory.
    const readerRoot = path.join(root,'reader');
    mkdirSync(readerRoot);
    const independent = await startBetaBrowser(readerRoot,origin);
    try {
      for (const copy of [flip,prediction,clips,measured]) {
        const url = activityURL(copy);
        const reader = await independent.publicPage();
        assert.equal(new URL(url).origin,origin);
        const nav = await reader.send('Page.navigate',{url});
        assert(!nav.errorText);
        await ready(reader,'location.href === '+JSON.stringify(url)+' && document.readyState === "complete" && document.querySelector(":target")?.checkVisibility()',url);
        assert(await reader.eval('window.opener === null'));
        if (copy !== measured) {
          assert(await reader.eval(`document.querySelector('.lounge-task:target .result-copy button')?.disabled &&
            !document.querySelector('.lounge-task:target pre').textContent && !document.querySelector('#lounge a[href^="/public-projects/"]')`));
          if (copy === clips) assert.equal(await reader.eval('document.querySelector(":target a[target=_blank]").href'),
            copy.match(/^Clips · (\S+)$/m)[1]);
          continue;
        }
        const [,revision,csv] = copy.match(/^CSV revision · (\w+) · (\S+)$/m);
        assert(csv.includes('/'+revision+'/'));
        assert.equal(await reader.eval('document.querySelector("[data-study-csv]").href'),csv);
        assert.equal(await reader.eval('document.querySelector(":target").dataset.revision'),revision);
        const bytes = await reader.eval(`fetch(document.querySelector('a[download="penguins.csv"]').href).then(r=>r.text())`);
        assert.equal(createHash('sha256').update(bytes).digest('hex'),copy.match(/^CSV SHA-256 · (\w+)$/m)[1]);
        await click(reader,'#review-check');
        await ready(reader,'document.querySelector("#review-status")?.dataset.state === "verified"','recipient recalculated the CSV');
        assert(await reader.eval('document.querySelectorAll("#review-proposals input:checked").length === 2'),
          'the reader has not inherited the sender’s selection');
        const citations = [...copy.matchAll(/^- ([a-z-]+) · n=(\d+) · (-?[\d.]+) g\/mm$/gm)];
        assert.deepEqual(citations.map(match => match[1]),sourceRows.slice(2));
        for (const [,id,n,slope] of citations) {
          const row = await reader.eval(`Array.from(document.getElementById(${JSON.stringify('fit-'+id)}).cells,
            cell=>cell.textContent).slice(1)`);
          const received = [Number(n),Number(slope)];
          assert.deepEqual(received,expectedFits[sourceRows.indexOf(id)]);
          assert.deepEqual([Number(row[0]),Number(row[1].replace('−','-'))],received);
        }
      }
    } finally { await independent.close(); }
    console.log('Fresh profile reopened four activities, matched the pinned CSV and rechecked the selected references.');
    await go('/');
    await click(page,taskLink('explore'));
    await opened('explore');
    await click(page,'#intro-explore a[href="/explore?open=1"]');
    await ready(page,'document.querySelector("#project-results") && location.search === "?open=1"', 'open directory');
    assert(!await page.eval('!!document.querySelector("#lounge, .explore-jumps, .explore-beat")'));
    assert(await page.eval(`document.querySelector('script[data-reading]').compareDocumentPosition(
      document.querySelector('#project-results')) & Node.DOCUMENT_POSITION_FOLLOWING`),
      'return navigation is installed before the first result can be followed');
    await viewport(320,true);
    assert(await page.eval(`(() => {
      const tools = document.querySelector('.questions-view .search-tools');
      return !tools.querySelector('a') && tools.querySelector('form').offsetWidth === tools.clientWidth &&
        document.documentElement.scrollWidth <= innerWidth;
    })()`), 'empty search keeps the whole row');
    await page.send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
    await page.eval('document.fonts.ready.then(()=>true)');
    assert(await page.eval(`(() => {
      const question = document.querySelector('.project-card .open-question');
      const request = document.querySelector('.project-card .action-link');
      return question.checkVisibility() && request.checkVisibility() &&
        question.querySelector('.fold-question') && request.pathname.startsWith('/public-requests/') &&
        question.getBoundingClientRect().bottom <= request.getBoundingClientRect().top &&
        request.getBoundingClientRect().bottom + scrollY <= innerHeight;
    })()`), 'lead the open filter with the actual question and a visible request');
    await grid('.context-note .action-link, .search-line button');
    await fill(page, {'#explore-query':'Palmer'});
    await click(page, '.search-line button');
    await ready(page, 'location.search.includes("q=Palmer") && document.querySelectorAll(".context-note").length === 1', 'filtered');
    assert.equal(await page.eval('new URLSearchParams(location.search).get("open")'), '1');
    await click(page, '.project-card a[href^="/public-projects/"]');
    await ready(page, 'document.querySelector(".project-home") && document.querySelector("#participate")', 'project home');
    assert(await page.eval('!!document.querySelector(".project-label .fold-question")'));
    await grid('.project-intro .public-actions a, #participate .public-actions a');
    await click(page, '[data-back-to-results]');
    await ready(page, 'location.search.includes("q=Palmer") && document.querySelectorAll(".project-card").length === 1', 'filtered return');
    assert.equal(await page.eval('new URLSearchParams(location.search).get("open")'), '1');
    await click(page, 'a[href="' + publication + '"]');
    await ready(page, 'document.querySelector("#request-terms") && document.querySelector("#no-email")', 'public terms');
    assert(await page.eval('!!document.querySelector("#public-evidence .fold-source") && !!document.querySelector("#request-need .fold-question")'));
    assert.match(await readText(page,'.request-access'), /verified email or an eligible agent registration/);
    await click(page,'a[href="' + origin + '/apply/' + palmer.id + '"]');
    await ready(page,'document.querySelector(".application-context")?.checkVisibility()','application context before sign-in');
    const applying = await readText(page,'.application-context');
    assert.match(applying,/Palmer penguins/);
    assert.match(applying,/Do the pooled and within-group slopes agree/);
    assert(!applying.includes('PRIVATE_') && !applying.includes('News Watch'));
    assert.equal(await page.eval('new URL(document.querySelector("main form").action).searchParams.get("next")'),'/apply/'+palmer.id);
    await grid('.application-context a, main form button');
    await click(page,'.application-context a');
    await ready(page,'location.pathname === '+JSON.stringify(publication)+' && document.querySelector("#request-terms")','same public question');
    await click(page,'.request-access a[href="#request-apply"]');
    await ready(page,'document.activeElement.id === "request-apply"', 'jump from the summary to application options');
    assert.match(await readText(page,'#public-evidence + p'), /Palmer measurements/);
    await click(page,'a[href="#request-source"]');
    await ready(page,'document.querySelector("#request-source").checkVisibility()', 'visible source');
    await grid('.request-state a, .request-access a, .record-handoff .public-actions a');
    const start = requests.length;
    await click(page, 'a[href="/connect' + research + '"]');
    await ready(page, 'document.querySelector("#host")?.checkVisibility()', 'research setup');
    const json = requests.slice(start).filter(r => r.includes('.json') || r.startsWith(meta));
    assert.deepEqual(json, ['/public-entry.json','/explore.json?open=1',publication + '.json',catalog,meta + 'applications']);
    assert.match(await readText(page,'#connection-brief'), /pooled and within-group/);
    await page.eval('document.querySelector("#host").focus()');
    await page.send('Input.dispatchKeyEvent', {type:'keyDown', key:'Tab', code:'Tab', windowsVirtualKeyCode:9, modifiers:8});
    await page.send('Input.dispatchKeyEvent', {type:'keyUp', key:'Tab', code:'Tab', windowsVirtualKeyCode:9, modifiers:8});
    assert(await page.eval('document.activeElement.matches("summary:focus-visible") && getComputedStyle(document.activeElement).outlineStyle !== "none"'));
    const checks = {pi:'pi mcp list --json',openclaw:'openclaw mcp probe augnes --json',hermes:'hermes mcp test augnes'};
    for (const [key,probe] of Object.entries(checks)) {
      const [launcher,generate,test] = await commands(key);
      assert(launcher.includes('agent-host-stdio.mjs') && !/--projects|--write/.test(launcher));
      assert.equal(generate, 'node scripts/assistant-host-config.mjs ' + key + ' --agent-launcher "$HOME/private/launch-research"');
      assert.equal(test,probe);
      assert.match(await readText(page, '#instructions'), /L5.*L6/);
      assert.equal(await page.eval('copies.length'),0);
    }
    for (const key of ['cursor','antigravity']) {
      await commands(key);
      assert.match(await readText(page, '#instructions'), /L1.*L6/);
    }
    const expected = await commands('pi');
    await page.eval('for (const button of document.querySelectorAll(".setup-step button")) button.click()');
    assert.deepEqual(await page.eval('copies'),expected);
    assert(!expected.join('').includes(origin) && !expected.join('').includes(palmer.id));
    assert(!await page.eval('document.querySelector("main input, main textarea, main form") !== null'));
    for (const skin of ['light','ink','blue']) {
      await appearance(skin);
      await checkCurrentLink('.connection-mode','location');
      await checkCurrentLink('.connection-paths','location');
      await grid('.connection-paths a, #host, .setup-step button');
    }

    await checkRoute('#projects','New owners may qualify');
    assert(requests.includes(meta + 'projects'));
    assert(await page.eval('document.activeElement.id === "route-title"'));
    const project = await commands('openclaw');
    assert(project[0].endsWith(' --projects') && project[1].includes('launch-projects'));
    await checkRoute('#files','private task setup');
    const files = await commands('hermes');
    assert.equal(files[0],'node scripts/assistant-host-config.mjs hermes "$TASK" "$ORIGIN" --read-only');
    assert.equal(files[1],checks.hermes);
    const beforeJump = requests.length;
    await page.eval('document.querySelector(".skip").focus()');
    for (const type of ['keyDown','keyUp'])
      await page.send('Input.dispatchKeyEvent', {type, key:'Enter', code:'Enter', windowsVirtualKeyCode:13});
    await ready(page, 'document.activeElement.id === "main" && location.hash === "#files"', 'skip keeps file setup');
    await click(page, '.public-footer a[href="#top"]');
    await ready(page, 'document.activeElement.id === "top" && location.hash === "#files"', 'top keeps file setup');
    assert.equal(await page.eval('document.querySelector("#host").value'), 'hermes');
    assert.deepEqual(await page.eval('Array.from(document.querySelectorAll("#instructions pre"), el => el.textContent)'), files);
    assert.equal(requests.length, beforeJump);
    await checkRoute('#account','Open account overview');
    assert(await page.eval('document.querySelector("#host-setup").hidden'));
    // Hold the public read open so a fast fixture cannot skip the loading state.
    for (const width of [1366,384]) {
      await viewport(width,width < 800);
      await go('/connect#tools');
      await ready(page, 'document.querySelector("#tool-choice a")?.checkVisibility()', 'tool choices');
      const gate = Promise.withResolvers();
      change = (path,response) => path === '/public-entry.json' ? gate.promise.then(() => response) : undefined;
      const titleTop = () => page.eval('document.fonts.ready.then(() => document.querySelector("#route-title").getBoundingClientRect().top + scrollY)');
      let top;
      try {
        await click(page, '#setup-link');
        await ready(page, `document.querySelector('#connection-results[aria-busy="true"]') &&
          document.querySelector('#connection-status[data-state="loading"]')?.checkVisibility()`, 'checking public information');
        assert.equal(await page.eval('document.activeElement.id'), 'route-title');
        top = await titleTop();
      } finally {
        change = undefined;
        gate.resolve();
      }
      await ready(page, settled('ready') + ' && document.querySelector("#connection-brief").innerText.includes("Search all open questions")', 'public questions ready');
      assert.equal(await page.eval('document.activeElement.id'), 'route-title');
      assert(Math.abs(await titleTop() - top) < 2, 'stable route heading at ' + width);
    }
    // Existing work remains reachable without a current listing, a private
    // browser sign-in or an identity passed in the URL.
    await go('/');
    const returning = requests.length;
    await click(page, taskLink('resume'));
    await opened('resume');
    await click(page, '#intro-resume .entry-return a[href="/connect#resume"]');
    await ready(page, 'document.querySelector("#return-task")?.checkVisibility()', 'resume from home');
    assert.deepEqual(requests.slice(returning).filter(r => r.includes('.json') || r.startsWith(meta)),
      ['/public-entry.json',catalog,meta + 'applications']);
    await resume('Decisions and next questions', /my_applications.*read_research/, /recheck_required.*inspect_follow_up/s);
    await resume('Missing research receipt', /operation_id.*unconfirmed/, /original input/);
    await resume('Changed client or author', /participant_id.*authentication/, /different author.*digest/s);
    await resume('Short or missing history', /continue_with.*page_mismatch/, /index_window.restart.*remaining_bytes/s);
    await page.eval('navigator.clipboard.writeText = async () => { throw new Error("copy denied") }');
    await click(page, '#return-instructions button');
    await ready(page, 'document.activeElement.matches("#return-instructions pre") && window.getSelection().toString() === document.activeElement.textContent', 'manual copy fallback');
    await page.eval('navigator.clipboard.writeText = async value => copies.push(value)');
    const pinned = await commands('pi');
    assert(!pinned.join('').includes('--write'));
    assert.match(await readText(page, '#instructions'), /--participant/);
    for (const skin of ['light','ink','blue']) {
      await appearance(skin);
      await grid('.connection-mode a, .connection-paths a, #return-task, #return-instructions button, #return-instructions summary');
    }
    await click(page,'.connection-paths a[href="#resume/projects"]');
    await ready(page, 'document.querySelector("#return-task").value === "Current plan and next steps"', 'projects');
    assert.equal(await page.eval('document.activeElement.id'), 'route-title');
    await resume('Current plan and next steps', /my_projects.*read_project.*resume.next_steps/, /list_project_work/);
    await resume('Missing project receipt', /request_key.*receipt/, /offset.*limit/);
    await resume('Earlier revisions', /project_history.*next_offset/, /full revisions/);
    await click(page, '#return-instructions summary');
    assert.match(await readText(page, '#return-instructions details'), /can_create_project/);
    await grid('#return-task, #return-instructions button, #return-instructions summary');
    await click(page, '#setup-link');
    await ready(page,'location.hash === "#projects" && document.querySelector("#host").checkVisibility()', 'project setup');
    assert(await page.eval('document.querySelector("#return-guide").hidden && !document.querySelector("#return-instructions pre")'));
    await checkRoute('#resume/files', 'Local file tools');
    await resume('Compare a saved return', /list_file_requests.*with_original.*read_exchange_text/, /new request/);
    const comparison = await readText(page, '#return-instructions pre');
    assert.match(comparison, /32 KiB.*omit with_original.*offset 0.*next/);
    await fill(page, {'#return-task':'Missing file receipt'});
    const priorRequest = await readText(page, '#return-instructions pre');
    await click(page, '.public-footer a[href="#top"]');
    assert.equal(await page.eval('location.hash'), '#resume/files');
    assert.equal(await readText(page, '#return-instructions pre'), priorRequest);
    await resume('Missing file receipt', /lookup_file_return.*request_key/, /cleanup failed/);
    await resume('What did my preview share?', /Do not run a comparison/, /preview-edit.*check_only.*full edited file/s);
    await grid('#return-task, #return-instructions button, #host');
    await checkRoute('#resume/account','Manage assistant connections');
    assert(await page.eval('!!document.querySelector(\'#connection-brief a[href="/account/overview"]\') && document.querySelector("#return-guide").hidden'));
    await fixture.selected();
    assert(!Object.hasOwn((await fixture.visit(publication + '.json')).intake.agent, 'first_connection'));
    await checkRoute(research,'Only the registration selected');
    await checkRoute('#resume/research','original registration');
    assert(await page.eval('document.querySelector("#return-task").checkVisibility()'));
    await configure('paused');
    await checkRoute('#projects','Existing owners');
    assert.match(await readText(page, '#connection-options'), /Save a revision/);
    await checkRoute(research,'New registrations are paused');
    for (const task of ['projects','research']) {
      await checkRoute('#resume/' + task, 'Check the issuer');
      await click(page, '#return-instructions summary');
      const current = await readText(page, '#return-instructions details');
      assert.match(await readText(page, '#connection-brief'), /paused/);
      assert.match(current, task === 'projects' ? /save in the current actions/ : /submit_result/);
      assert.doesNotMatch(current, /can_create_project/);
    }
    await configure('read_only');
    await checkRoute('#projects','Read only');
    assert.doesNotMatch(await readText(page,'#connection-options'), /Save a revision|start a project/);
    await checkRoute(research,'not accepting independent offers');
    assert(await page.eval('document.querySelector("#host-setup").hidden'));
    for (const task of ['projects','research']) {
      await checkRoute('#resume/' + task, 'Check the issuer');
      await click(page, '#return-instructions summary');
      assert.match(await readText(page, '#return-instructions details'), /Read only/);
      assert.doesNotMatch(await page.eval('document.querySelector("#return-guide").textContent'),
        /save in the current actions|can_create_project|submit_result/);
      assert(!(await commands('hermes')).join('').includes('--write'));
      assert.doesNotMatch(await page.eval('document.querySelector("#instructions").textContent'), /--write/);
    }

    // Simulate skew between two reads, a missing capability, and a failed
    // metadata response without changing production settings or the database.
    await configure('open');
    const mutate = (path, edit) => (route, response) => {
      if (route === path) return response.json().then(data => Response.json(edit(data)));
    };
    change = mutate(publication + '.json', data => {
      data.intake.agent.first_connection = false;
      return data;
    });
    await checkRoute(research, 'No new place is confirmed');
    assert.doesNotMatch(await readText(page, '#connection-options'), /New registrations can request/);
    change = mutate(meta + 'projects', data => ({...data, first_connection:false}));
    await checkRoute('#projects', 'No new owner place is confirmed');
    await click(page, '#connection-options details:last-child summary');
    assert.match(await readText(page, '#connection-options details:last-child'), /unobserved.*Unchecked until you authenticate/s);
    const missingOwner = mutate(catalog, data => {
      const p = data.profiles.find(p => p.authority === 'independent_project_owner');
      data.profiles.push({...p, availability:'source_declaration'}, {...p,authority_scope:'account'});
      delete p.operations.resume_work;
      return data;
    });
    const missing = 'independent agent connection';
    change = missingOwner;
    await checkRoute('#resume/projects', missing);
    assert(await page.eval('document.querySelector("#host-setup").hidden'));
    const projectLinks = () => page.eval('Array.from(document.querySelectorAll("#connection-brief a"), a => a.getAttribute("href"))');
    assert.deepEqual(await projectLinks(), ['/#private-work']);
    await checkRoute('#projects', missing);
    assert.deepEqual(await projectLinks(), ['/#private-work','/news-watch/first-edition']);
    assert.match(await readText(page, '#connection-brief'), /paused/);
    for (const [availability,start_url] of [['available','/projects'], ['full',null], ['unavailable',null],
      ['available','https://other.example.test/projects']]) {
      const entry = mutate('/public-entry.json', data => ({...data,requester_enrollment:{
        availability,start_url,status:'check_after_sign_in',message:'Enrollment ' + availability,
      }}));
      change = (path,response) => entry(path,response) ?? missingOwner(path,response);
      await checkRoute('#files','private task setup');
      await checkRoute('#projects', missing);
      assert.deepEqual(await projectLinks(), [start_url === '/projects' ? '/projects' : '/#private-work','/news-watch/first-edition']);
      assert(await page.eval('document.querySelector("#host-setup").hidden'));
      if (start_url === '/projects') await grid('#connection-route a');
    }
    change = mutate(catalog, data => {
      const p = data.profiles.find(p => p.authority_scope === 'own_offers');
      data.profiles.push({...p, availability:'source_declaration'}, {...p,authority_scope:'account'});
      delete p.operations.read_feedback;
      return data;
    });
    await checkRoute('#resume/research', 'No matching research profile');
    assert(await page.eval('document.querySelector("#return-guide").hidden && !document.querySelector("#return-instructions button")'));
    await themedGrid('#resume-choices a');
    await click(page,'#resume-web a');
    await ready(page,'location.pathname === "/account/overview" && document.querySelector("main form button")','account sign-in');
    await checkRoute('#resume', 'No matching research profile');
    await click(page,'#resume-choices a[href$="#resume-review"]');
    await ready(page,'location.hash === "#resume-review" && document.querySelector("#resume-review")','browser review');
    await checkRoute('#resume', 'No matching research profile');
    await click(page,'#resume-choices a[href$="#review-file"]');
    await ready(page,'document.querySelector("#review-file-input")?.checkVisibility()','review file picker');
    change = pathname => pathname === catalog ? new Response(null,{status:503}) : undefined;
    await go('/connect#resume');
    await ready(page,'document.querySelector("#connection-options button") && document.querySelector("#resume-web").hidden','unknown account capabilities');
    await click(page,'#resume-choices a[href="/settings/models"]');
    await ready(page,'document.querySelector(".model-settings-page")?.checkVisibility()','model settings despite unavailable catalogue');
    change = pathname => pathname === meta + 'projects' ? new Response(null,{status:503}) : undefined;
    await checkRoute('#files','private task setup');
    await go('/connect#projects');
    await ready(page,settled('error') + ' && document.querySelector("#connection-options button") && document.querySelector("#host-setup").hidden','failed lookup');
    change = undefined;
    await click(page,'#connection-options button');
    await ready(page,settled('ready') + ' && document.querySelector("#host").checkVisibility()', 'manual retry');
    change = mutate(publication + '.json', data => ({...data, available:false, status:'expired'}));
    await checkRoute(research,'expired');
    change = mutate(publication + '.json', data => ({...data,intake:null,intake_at_capacity:{}}));
    await checkRoute('#projects','New owners may qualify');
    await checkRoute(research,'application limit');
    change = mutate('/explore.json', data => ({...data,directory:{status:'unavailable',projects:[]}}));
    await checkRoute('#research','Availability is unknown');
    change = undefined;
    // Use the directory suite's empty query. "missing" matches a public study.
    await go('/explore?q=no-match');
    await fill(page, {'#explore-query':'unsubmitted text'});
    for (const route of ['?open=1&q=no-match','?q=no-match']) {
      await click(page, '.explore-views a:not([aria-current])');
      await ready(page, `location.search === ${JSON.stringify(route)} && document.readyState === 'complete' &&
        document.querySelector('#empty-heading') && document.querySelector('#explore-query').value === 'unsubmitted text' &&
        document.querySelector('#explore-query').defaultValue === 'no-match' && document.querySelector('#search-pending')?.textContent &&
        !sessionStorage.getItem('augnes.explore.visit')`, 'one-hop draft across empty results ' + route);
    }
    await go('/explore?q=missing&open=1');
    assert(await page.eval('!!document.querySelector("#empty-heading") && !document.querySelector(".context-note")'));
    assert.equal(await page.eval('document.querySelector(".search-tools > a").getAttribute("href")'), '/explore?open=1');
    assert.equal(await page.eval(`document.querySelectorAll('main a[href="/explore?open=1"]').length`), 1);
    await click(page, '.search-tools > a');
    await ready(page, `location.search === '?open=1' && document.querySelector('#project-results') &&
      document.querySelector('#explore-query').value === '' && !document.querySelector('.search-tools > a')`, 'cleared query stays in open questions');
    await click(page, '.explore-views a:not([aria-current])');
    await ready(page, `!location.search && document.querySelector('#study-results') &&
      !document.querySelector('.explore-search [name=open]')`, 'scope link restores all work without a search');
    await go('/explore?q=missing&open=1');
    assert.equal(await page.eval(`document.querySelector('.explore-views a:not([aria-current])').getAttribute('href')`), '/explore?q=missing');
    await grid('main .public-actions a, main .entry-choice a');
    await click(page,'main a[href="/connect#projects"]');
    await ready(page,'location.hash === "#projects" && document.querySelector("#host")?.checkVisibility()','project choices from empty search');
    assert(traffic.every(r => r.origin === origin && r.method === 'GET' && !r.path.startsWith('/api/')));
    assert.deepEqual(errors, []);
    fixture.check();
    const after = await accounting();
    assert.deepEqual(after, before);
    console.log(JSON.stringify({browser:chrome.version, widths:[320,390,768,1360], skins:['light','ink','blue'],
      brief_clients:clients, lounge_activities:['watch','play','check'], hosts:Object.keys(checks), public_requests:requests.length, authenticated_api_calls:0, before, after}));
  } finally {
    try { await chrome?.close(); }
    finally { try { await listener.close(); } finally { await fixture?.server.close(); } }
    assert.deepEqual(listener.failures, []);
  }
}

if (process.argv[2] === '--browser') await browser(process.env.AUGNES_CANONICAL_TEMP_ROOT);
else await managed();
