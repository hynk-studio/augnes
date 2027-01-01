import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { click, fill, ready, readText, startBetaBrowser, wait } from './web-planning-beta-browser-fixture.mjs';
import { CDP, downloadBrowserFiles } from './web-planning-cdp.mjs';
import { checkSentenceReview } from './web-planning-news-watch-sentence-browser.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';

const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
assert(root, 'owned_news_watch_browser_root_required');

async function checkDraftJump(page) {
  await page.send('Page.bringToFront');
  await page.send('Emulation.setDeviceMetricsOverride', {width: 320, height: 635, deviceScaleFactor: 1, mobile: true});
  try {
    await ready(page, 'document.hasFocus() && document.querySelector("#draft-preview").checkVisibility()', 'mobile preview control');
    assert.equal(await readText(page, '#draft-count'), '0 / 3 fields');
    assert(await page.eval(`document.documentElement.scrollWidth <= innerWidth &&
      document.querySelector('#draft-jump').getBoundingClientRect().bottom <= document.querySelector('#question').getBoundingClientRect().top &&
      ['draft-preview','draft-return'].every(id => document.getElementById(id).getBoundingClientRect().height >= 44)`));
    await click(page, '#draft-preview');
    await click(page, '#draft-return');
    assert.equal(await page.eval('document.activeElement.id'), 'question', 'blank draft returns to the first field');
    await fill(page, {'#source': 'Local bulletin'});
    assert.equal(await readText(page, '#draft-count'), '1 / 3 fields');
    await page.eval(`document.querySelector('#source').focus(); document.querySelector('#source').setSelectionRange(1, 5, 'backward')`);
    const snapshot = () => page.eval('[location.href, history.length, document.querySelector("#edition-preview").textContent]');
    const before = await snapshot();
    await click(page, '#draft-preview');
    assert(await page.eval(`document.activeElement.id === 'preview-title' &&
      document.activeElement.getBoundingClientRect().top >= 0 && document.activeElement.getBoundingClientRect().bottom <= innerHeight`));
    await click(page, '#draft-return');
    assert.deepEqual(await page.eval(`[document.activeElement.id, document.activeElement.selectionStart,
      document.activeElement.selectionEnd, document.activeElement.selectionDirection]`), ['source', 1, 5, 'backward']);
    assert.deepEqual(await snapshot(), before, 'preview preserves history and Markdown');
    await fill(page, {'#source': ''});
    await page.send('Emulation.setDeviceMetricsOverride', {width: 1366, height: 768, deviceScaleFactor: 1, mobile: false});
    assert(await page.eval(`document.querySelector('#draft-progress').checkVisibility() &&
      !document.querySelector('#draft-preview').checkVisibility() && !document.querySelector('#draft-return').checkVisibility()`));
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}

async function checkHistoryReturn(page, origin, draft) {
  const graph = origin + draft.ai_history.html;
  const prompt = '.nw-question strong', start = '.nw-question a.action-link';
  await page.send('Page.navigate', {url: graph + '#c2'});
  await ready(page, 'document.querySelector(".nw-question strong")?.checkVisibility()', 'initial question');
  const original = await readText(page, prompt);
  await click(page, '[data-related][data-id="e1"]');
  assert.equal(await page.eval('location.hash'), '#e1/for/c2');
  const editor = await page.eval('document.querySelector("' + start + '").href');
  assert.equal(editor, origin + draft.html + '/from/e1/for/c2');
  await page.send('Page.navigate', {url: editor});
  await ready(page, 'document.querySelector("#draft-example")?.checkVisibility()', 'optional example');
  assert.equal(await page.eval('document.querySelector("#question").value'), '');
  const back = await page.eval('document.querySelector(".fold-archive a").href');
  assert.equal(back, graph + '#e1/for/c2');
  await page.send('Page.navigate', {url: back});
  await ready(page, 'document.querySelector("#nw-detach")?.checkVisibility()', 'original question on related source');
  assert.equal(await readText(page, prompt), original);
  assert.equal(await page.eval('document.querySelector("' + start + '").href'), editor);
  await click(page, '#nw-detach');
  assert.equal(await page.eval('location.hash'), '#e1');
  assert.notEqual(await readText(page, prompt), original);
}

async function checkPublicDraft(browser, server, origin) {
  const page = await browser.publicPage();
  await page.send('Page.navigate', {url: origin + '/'});
  await ready(page, `document.readyState === "complete" && Boolean(document.querySelector('link[rel="alternate"][type="application/json"]'))`, 'public entry');
  const alternate = await page.eval(`document.querySelector('link[rel="alternate"][type="application/json"]').href`);
  const {news_watch: draft, private_work} = await (await server.mf.dispatchFetch(alternate)).json();
  await checkHistoryReturn(page, origin, draft);
  await page.send('Page.navigate', {url: origin + '/'});
  await ready(page, 'document.querySelector(".entry-intro")?.checkVisibility() && document.readyState === "complete"', 'home after history');
  await click(page, '.entry-intro a[data-task="start"]');
  await ready(page, 'document.querySelector("#intro-start:modal")?.checkVisibility()', 'open start options');
  assert.equal(await page.eval('document.querySelector("#intro-question").value'), '');
  const question = 'Will the final timetable include Sunday service?';
  await fill(page, {'#intro-question':question});
  assert(await page.eval('document.querySelector("#intro-fill").disabled && document.querySelector("#intro-draft").hidden'));
  const transferred = await openWithKeyboard(page, '#intro-send', new URL(draft.html,origin).href);
  assert.notEqual(transferred, page, 'keep the home draft in its original tab');
  try {
    await ready(transferred, 'document.querySelector("#question")?.value === ' + JSON.stringify(question), 'home question received');
    assert(await transferred.eval(`!window.opener && !location.hash && !location.search &&
      !document.querySelector('#source').value && !document.querySelector('#trigger').value &&
      document.querySelector('#draft-state').dataset.state === 'unsaved'`));
    await ready(page, 'document.querySelector("#intro-status").textContent.includes("Question copied")', 'copy acknowledged');
    assert.equal(await page.eval('document.querySelector("#intro-question").value'), question);
    await fill(transferred, {'#question':''});
    await transferred.send('Page.close');
  } finally { await transferred.close(); }
  await page.send('Page.bringToFront');
  await fill(page, {'#intro-question':''});
  await click(page, `#intro-start #intro-draft[href="${draft.html}"]`);
  await ready(page, 'location.pathname === '+JSON.stringify(draft.html)+' && document.querySelector("#edition button:enabled")?.checkVisibility()', 'public draft editor opened');
  assert.equal(await page.eval('location.href'), new URL(draft.html, origin).href, 'a blank draft opens directly in this tab');
  assert.equal(await page.eval('document.querySelector("#news-replay")'), null);
  assert(!JSON.stringify(draft).includes('7.49%'), 'the public template does not list the private exercises');
  const html = {
    question: '강변역은 언제 문을 여나?',
    source: 'Transit bulletin, 8 Dec, §2\nTable A & its footnote. https://bulletin.example.test/dec-8',
    trigger: 'Check the 18 Dec timetable for a change.',
    filename: await page.eval('document.querySelector("#edition").dataset.filename'),
  };
  const json = {
    question: 'Which river gauges are reporting observations?',
    source: 'River desk, 9 Dec, Table B. Only stations A and B provided readings.',
    trigger: 'Recheck when the revised station table is released.',
    judgment: 'Two reporting stations are evidenced so far.',
    filename: 'agent-first-edition.md',
  };
  assert.equal(draft.continue_in_project.url, private_work.url);
  const publicLinks = await page.eval('Array.from(document.links, a => a.href)');
  for (const url of [draft.continue_in_project.url, draft.continue_in_project.guide_url]) {
    assert(publicLinks.includes(new URL(url, origin).href), 'public editor and agent discovery share the continuation links');
  }
  const draftState = () => page.eval('document.getElementById("draft-state").dataset.state');
  const wouldLeave = () => page.eval('window.dispatchEvent(new Event("beforeunload", {cancelable:true}))');
  await checkDraftJump(page);
  assert.equal(await draftState(),'blank');
  assert(await wouldLeave());
  await click(page, '#draft-example');
  assert.match(await page.eval('document.querySelector("#source").value'), /37\.83%.*34\.06%/);
  assert.equal(await draftState(),'unsaved');
  assert(!await wouldLeave());
  assert.equal(await readText(page,'#draft-example'),'Undo example');
  await click(page, '#draft-example');
  assert.equal(await draftState(),'blank');
  assert(await wouldLeave());
  assert(await page.eval(`document.activeElement.id === 'question' &&
    [...document.querySelectorAll('#edition textarea')].every(field => !field.value) &&
    [...document.querySelectorAll('#edition-preview [data-field]')].every(slot => slot.classList.contains('prompt'))`));
  assert.match(await readText(page,'#draft-progress'), /0 \/ 3/);
  await click(page, '#draft-example');
  const original = await page.eval('document.getElementById("question").value');
  await fill(page, {'#question': original + '!'});
  await fill(page, {'#question': original});
  assert(await page.eval('document.querySelector("#draft-example").disabled'), 'matching the example again cannot re-enable undo');
  await fill(page, {'#question': html.question, '#source': html.source, '#trigger': html.trigger});
  assert.equal(await draftState(),'unsaved');
  assert(!await wouldLeave());
  assert(await page.eval('document.querySelector("#draft-example").disabled'));
  await click(page, '#continue-in-project');
  assert(await page.eval('document.getElementById("draft-leave").open'));
  await click(page, '#keep-draft');
  assert.equal(await page.eval('document.getElementById("source").value'), html.source);
  assert.equal(await page.eval('sessionStorage.getItem("augnes-project-template")'),null);
  await fill(page, {'#source':'🎋'.repeat(2000)});
  assert(await page.eval('document.getElementById("draft-capacity").hidden'));
  await fill(page, {'#source':'🎋'.repeat(2001)});
  assert.match(await readText(page,'#draft-capacity'),/2,000/);
  await fill(page, {'#source': html.source});
  await page.send('Page.bringToFront');
  await ready(page, 'document.hasFocus()', 'public draft tab receives keyboard focus');
  for (const name of ['question','source','trigger']) {
    await page.eval(`document.getElementById('${name}').focus()`);
    assert.deepEqual(await page.eval('Array.from(document.querySelectorAll("#edition-preview .editing"),s=>s.dataset.field)'),[name]);
  }
  await page.eval('document.querySelector("#edition button").focus()');
  assert.equal(await page.eval('document.querySelectorAll("#edition-preview .editing").length'),0);
  assert.match(html.filename, /^news-watch-\d{4}-\d{2}-\d{2}\.md$/);
  assert.notEqual(html.filename, draft.filename);
  await downloadBrowserFiles(page, root, [html.filename], wait,
    () => click(page, '#edition button[type=submit]'), 'first edition downloaded');
  function completedMarkdown(story) {
    const values = [story.question, story.source, story.trigger];
    const markdown = draft.markdown.replace(/^\[.+\]$/gm, () => {
      assert(values.length);
      return values.shift();
    });
    assert.equal(values.length, 0);
    return markdown;
  }
  const completed = await readFile(path.join(root, html.filename), 'utf8');
  assert.equal(completed, completedMarkdown(html));
  assert.equal(await draftState(),'requested');
  assert(await wouldLeave());
  await fill(page, {'#trigger': html.trigger + ' Updated.'});
  assert.equal(await draftState(),'unsaved');
  assert(!await wouldLeave());
  await fill(page, {'#trigger': html.trigger});
  assert.equal(await draftState(),'requested');
  assert(await wouldLeave());
  assert.equal(await page.eval('document.querySelector("#edition-preview").textContent'), completed);
  assert(await page.eval('document.querySelector("#draft-status").textContent.includes(document.querySelector("#edition").dataset.filename)'));
  await fill(page, {'#source': '   '});
  assert.equal(await readText(page, '#draft-status'), '');
  await click(page, '#edition button[type=submit]');
  assert(await page.eval('document.querySelector("#source").validity.customError'));
  await fill(page, {'#source': html.source});
  assert(await page.eval('document.querySelector("#edition").checkValidity()'));
  await writeFile(path.join(root, json.filename), completedMarkdown(json).replaceAll('\n', '\r\n'), {flag: 'wx'});
  return {html, json, blank: draft.markdown, page};
}

async function enrollAndCreate(browser, origin, name, fresh) {
  const owner = await browser.signIn(`${name}@example.test`, origin + '/');
  if (!fresh) {
    await owner.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 1, mobile: true});
  }
  await click(owner, '#beta-join');
  if (fresh) {
    await click(owner, '#project-templates > summary', 'Use a template');
    await fill(owner, { '#project-template': 'news-watch' });
    assert.match(await readText(owner, '#project-template-preview'), /editorial rules/i);
    await fill(owner, { '#project-name': 'River news desk' });
    await click(owner, '#project-submit', 'Create project and set up News Watch');
  } else {
    await fill(owner, {
      '#project-name': 'Existing transit desk', '#project-purpose': 'Preserve the station opening record.',
      '#project-judgment': 'The schedule is provisional.', '#project-source': 'Transit desk opening notice',
      '#project-unfinished': 'Check the operating date.', '#project-next': 'Read the next schedule.',
    });
    await click(owner, '#project-submit');
    await ready(owner, 'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision 1 ")', 'existing project continuation');
  }
  return owner;
}

async function showWorkNavigation(page) {
  await ready(page, 'typeof busy !== "undefined" && !busy && Boolean(document.querySelector("#work-navigation"))', 'project navigation has finished loading');
  if (!await page.eval('document.querySelector("#work-navigation").open')) {
    await click(page, '#work-navigation > summary');
  }
}

async function openNewsWatch(page, checkCollapsedShelf = false) {
  await ready(page, 'typeof busy !== "undefined" && !busy && Boolean(document.querySelector("#project-templates-open"))', 'project template entry is ready');
  if (checkCollapsedShelf) {
    assert(await page.eval('!document.querySelector("#work-navigation").open && document.querySelector("#project-templates-open").checkVisibility()'),
      'the owner can find the template on a narrow screen while the saved-work shelf is closed');
  }
  await click(page, '#project-templates-open', 'Use a template');
  await click(page, '#choose-news-watch', 'News Watch');
}

async function checkDroughtEditions(page) {
  await click(page, '#news-drought > summary');
  await click(page, '#news-drought-question');
  const dates = {'#news-drought-previous': '2026-12-01', '#news-drought-current': '2026-12-08'};
  await fill(page, dates);
  await click(page, '#news-drought-form button', 'Compare editions');
  await ready(page, 'document.querySelector("#news-drought-result table")?.checkVisibility()', 'draft comparison appears');
  assert.match(await readText(page, '#news-drought-status'), /Draft for review.*decreased by 3\.77 percentage points/);
  const cells = await page.eval('Array.from(document.querySelectorAll("#news-drought-result tbody tr"), row => Array.from(row.cells, cell => cell.textContent))');
  assert.deepEqual(cells, [['2026-12-01','2026-12-07','37.83'], ['2026-12-08','2026-12-14','34.06']]);
  assert.match(await readText(page, '#news-drought-result'), /-3\.77 percentage points/);
  assert.match(await readText(page, '#news-drought-result'), /residents exposed to drought remains unmeasured/);
  await click(page, '#news-drought-result > details > summary');
  const raw = await page.eval('Array.from(document.querySelectorAll("#news-drought-result details details"), el => ({title:el.querySelector("summary").textContent, csv:el.querySelector("pre").textContent, url:el.querySelector("a").href}))');
  assert.equal(raw.length, 4);
  for (const source of raw) {
    assert(source.csv.includes(',CONUS,') && source.url.startsWith('https://usdmdataservices.unl.edu/'));
  }
  await fill(page, {'#news-drought-current': '2026-12-01', '#news-drought-previous': '2026-12-08'});
  assert.equal(await page.eval('document.querySelector("#news-drought-result").childElementCount'), 0, 'changing selection clears the earlier draft');
  await click(page, '#news-drought-form button', 'Compare editions');
  await ready(page, 'document.querySelector("#news-drought-status").textContent.includes("Review required")', 'reversed editions are held');
  assert.equal(await page.eval('document.querySelector("#news-drought-result").childElementCount'), 0);
  await click(page, '#news-drought > summary');
}

async function recoverCommittedSave(page, {urlPattern, submit, recover, confirmed}) {
  const posts = [];
  const record = ({method, params}) => {
    if (method === 'Network.requestWillBeSent' && params.request.method === 'POST') posts.push(params.request);
  };
  page.handlers.push(record);
  let interrupt, timer;
  try {
    await page.send('Fetch.enable', {patterns: [{urlPattern, requestStage: 'Response'}]});
    let committedURL;
    try {
      const intercepted = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('No committed response for ' + urlPattern)), 12000);
        interrupt = ({method, params}) => {
          if (method !== 'Fetch.requestPaused') return;
          if (params.request.method !== 'POST' || params.responseStatusCode !== 200) {
            reject(new Error('Expected a committed POST to ' + urlPattern));
            return;
          }
          page.send('Fetch.failRequest', {requestId: params.requestId, errorReason: 'ConnectionReset'})
            .then(() => resolve(params.request.url), reject);
        };
        page.handlers.push(interrupt);
      });
      [committedURL] = await Promise.all([intercepted, click(page, submit)]);
    } finally {
      clearTimeout(timer);
      if (interrupt) page.handlers.splice(page.handlers.indexOf(interrupt), 1);
      await page.send('Fetch.disable');
    }
    if (committedURL.endsWith('/save')) {
      await ready(page, '!busy && !document.querySelector("#uncertain").hidden', 'the save needs verification');
      assert(await page.eval('document.querySelector("#news-watch-save").disabled && document.querySelector("#save").disabled'),
        'an unknown save outcome only permits the existing verification and retry controls');
    }
    await click(page, recover);
    await ready(page, confirmed, 'committed data recovered from D1');
    const writes = posts.filter(request => request.url === committedURL);
    assert.equal(writes.length, 1, 'checking the outcome must not resubmit the original write');
    if (committedURL.endsWith('/save')) {
      const lookups = posts.filter(request => request.url === committedURL.replace(/\/save$/, '/resolve'));
      assert.equal(lookups.length, 1);
      assert.deepEqual(JSON.parse(lookups[0].postData), JSON.parse(writes[0].postData), 'resolve uses the exact first-article request');
    }
  } finally {
    page.handlers.splice(page.handlers.indexOf(record), 1);
  }
}

// Follow the reader's actual link and attach to the tab it opened.
async function openWithKeyboard(page, selector, href) {
  const debug = 'http://' + new URL(page.ws.url).host;
  const targets = () => fetch(debug + '/json/list').then(response => response.json());
  const before = new Set((await targets()).map(target => target.id));
  // Script-only clicks can be blocked when opening a new tab.
  await page.send('Page.bringToFront');
  await page.eval('document.querySelector(' + JSON.stringify(selector) + ').focus()');
  assert(await page.eval('document.activeElement.matches(' + JSON.stringify(selector) + ')'));
  // Chromium needs the Enter character to activate the button on keypress.
  for (const type of ['keyDown', 'keyUp']) {
    await page.send('Input.dispatchKeyEvent', {type, key:'Enter', code:'Enter', windowsVirtualKeyCode:13,
      text: type === 'keyDown' ? '\r' : ''});
  }
  for (let attempt = 0; attempt < 150; attempt++) {
    if (await page.eval('location.href') === href) return page;
    const opened = (await targets()).find(target => !before.has(target.id) && target.url === href);
    if (opened) return new CDP(opened.webSocketDebuggerUrl).open();
    await delay(40);
  }
  throw new Error('Expected destination did not open for ' + selector);
}

async function assertFieldLabel(page, selector, expected) {
  const visibleLabels = await page.eval(`Array.from(document.querySelector(${JSON.stringify(selector)}).labels)
    .filter(label => label.checkVisibility()).map(label => label.innerText.trim())`);
  assert.deepEqual(visibleLabels, [expected], 'visible label for ' + selector);
  const {root} = await page.send('DOM.getDocument');
  const {nodeId} = await page.send('DOM.querySelector', {nodeId: root.nodeId, selector});
  const {nodes} = await page.send('Accessibility.getPartialAXTree', {nodeId, fetchRelatives: false});
  const textbox = nodes.find(node => !node.ignored && node.role?.value === 'textbox');
  assert.equal(textbox?.name?.value, expected, 'accessible name for ' + selector);
}

async function reloadAndAwait(page, expression, label) {
  const previousDocument = await page.eval('performance.timeOrigin');
  await page.send('Page.reload', {ignoreCache: true});
  await ready(page, 'performance.timeOrigin !== ' + previousDocument + ' && (' + expression + ')', label);
}

async function chooseDraftFile(page, filename) {
  await ready(page, 'document.querySelector("#news-watch-draft-file")?.checkVisibility()', 'project draft picker');
  const {root: dom} = await page.send('DOM.getDocument');
  const {nodeId} = await page.send('DOM.querySelector', {nodeId: dom.nodeId, selector: '#news-watch-draft-file'});
  await page.send('DOM.setFileInputFiles', {nodeId, files: [path.join(root, filename)]});
}

async function checkReplays(page) {
  await click(page, '#news-replay > summary');
  const choose = value => fill(page, {'#news-replay-step': value});
  const text = id => page.eval('document.querySelector("#news-replay-'+id+'").textContent');
  const problem = await text('problem');
  assert.match(problem, /7\.49%.*7\.38%/);
  assert.doesNotMatch(problem, /7\.680|7\.896|opposite/);
  await fill(page, {'#news-watch-title':'Personal headline'});
  await choose('counts');
  assert.equal(await text('problem'), problem);
  await click(page, '#news-replay-task summary');
  assert(!await page.eval('document.querySelector("#news-replay-finding").checkVisibility()'));
  await downloadBrowserFiles(page, root, ['reporting-question.txt'], wait,
    () => click(page,'#news-replay-question'), 'independent exercise');
  assert.equal(await readFile(path.join(root,'reporting-question.txt'),'utf8'), problem);
  await click(page, '#news-replay-use');
  await ready(page, 'document.querySelector("#news-watch-draft-source").value.includes("7.896%")', 'topic comparison');
  const original = await text('markdown');
  assert.doesNotMatch(original, /Personal headline/);
  assert.equal(await page.eval('document.querySelector("#news-watch-draft-original").textContent'), original);
  assert.equal(await page.eval('document.querySelector("#news-watch-title").value'), 'Personal headline');
  await fill(page, {'#news-watch-draft-judgment':'Private note'});
  await choose('march-08');
  await click(page, '#news-replay-example summary');
  const early = await text('markdown');
  assert.match(early, /scheduled to play/);
  assert.doesNotMatch(early, /4–1|3–1|won game|Private note|Personal headline/);
  const matchProblem = await text('problem');
  await choose('march-15');
  assert.equal(await text('problem'), matchProblem);
  assert.doesNotMatch(matchProblem, /4–1|3–1|won|Private note|Personal headline/);
  assert.match(await text('markdown'), /4–1/);
  assert(await page.eval('document.querySelector("#news-replay-use").disabled'));
  assert.equal(await page.eval('document.querySelector("#news-watch-draft-original").textContent'), original);
  assert.equal(await page.eval('document.querySelector("#news-watch-draft-judgment").value'), 'Private note');
  await fill(page, {'#news-watch-draft-judgment':''});
  await click(page, '#news-watch-draft-clear');
  await fill(page, {'#news-watch-title':''});
  await choose('march-08');
  await click(page, '#news-replay-use');
  await ready(page, 'document.querySelector("#news-watch-draft-original").textContent === '+JSON.stringify(early), 'March 8 preview');
  assert.equal(await page.eval('document.querySelector("#news-watch-draft-judgment").value'), '');
  assert(await page.eval('document.querySelector("#news-watch-title").value.includes("March 8")'));
  await click(page, '#news-watch-draft-clear');
  await click(page, '#news-replay > summary');
}

async function checkDraftEdits(page, story) {
  await page.send('Page.bringToFront');
  await chooseDraftFile(page, story.filename);
  await ready(page, 'document.querySelector("#news-watch-draft-trigger").value === '+JSON.stringify(story.trigger),
    'the article is previewed locally');
  const wouldWarn = () => page.eval('!window.dispatchEvent(new Event("beforeunload",{cancelable:true}))');
  const preview = () => page.eval(`(() => {
    const field = id => document.getElementById('news-watch-'+id);
    return [field('dialog').open,field('draft-file').files[0]?.name,field('draft-original').textContent,
      field('title').value,field('draft-source').value,field('draft-judgment').value,field('draft-trigger').value,
      field('draft-quote').checked];
  })()`);
  const original = await preview();
  assert.equal(await wouldWarn(),false,'untouched file suggestions can be reloaded from the original');
  await fill(page, {'#news-watch-draft-source':'A separate source', '#news-watch-draft-judgment':'Working interpretation',
    '#news-watch-draft-trigger':'Read the follow-up bulletin.'});
  const edited = await preview();
  assert(await wouldWarn(), 'personal article notes are protected even though the rules are saved');
  let accept = false;
  const prompts = [];
  const answer = ({method,params}) => {
    if (method === 'Page.javascriptDialogOpening') prompts.push({type:params.type,
      response:page.send('Page.handleJavaScriptDialog',{accept})});
  };
  page.handlers.push(answer);
  try {
    await writeFile(path.join(root,'too-large.md'), Buffer.alloc(256*1024+1,65), {flag:'wx'});
    await chooseDraftFile(page,'too-large.md');
    assert.equal(prompts.length,0);
    assert.deepEqual(await preview(),edited,'an invalid replacement keeps the previous file and notes');
    const escape = async () => {
      for (const type of ['keyDown','keyUp']) {
        await page.send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      }
    };
    for (const action of [() => click(page,'#news-watch-close'), escape,
      () => click(page,'#news-watch-draft-clear'), () => chooseDraftFile(page,'blank-first-edition.md'),
      () => click(page,'#news-watch-edit')]) {
      const index = prompts.length;
      await action();
      await wait(() => prompts.length > index,'an explicit discard choice');
      assert.equal(prompts[index].type,'confirm');
      await prompts[index].response;
      await ready(page,'!busy && document.querySelector("#news-watch-dialog").open && !document.querySelector("#news-watch-draft-file").validity.customError',
        'the original picker has been restored');
      assert.equal(prompts.length,index+1);
      assert.deepEqual(await preview(),edited,'declining preserves the file, its source and all edits');
    }
    await fill(page, {'#news-watch-draft-source':story.source, '#news-watch-draft-judgment':'',
      '#news-watch-draft-trigger':story.trigger});
    assert.deepEqual(await preview(),original);
    assert.equal(await wouldWarn(),false,'undo restores the clean preview');
    await click(page,'#news-watch-draft-quote');
    assert(await wouldWarn(),'the decision to quote a passage is also an edit');
    await fill(page,{'#news-watch-title':'Independent title'});
    const beforeRemove = prompts.length;
    accept = true;
    await click(page,'#news-watch-draft-clear');
    assert.equal(prompts.length,beforeRemove+1);
    await prompts.at(-1).response;
    assert.deepEqual(await preview(),[true,null,'','Independent title','','','',false]);
    assert(await wouldWarn(),'the author’s title remains protected after removing the file');
    await fill(page,{'#news-watch-title':''});
    assert.equal(await wouldWarn(),false);
  } finally {
    page.handlers.splice(page.handlers.indexOf(answer),1);
  }
}

async function checkFallbackPreview(page, story, blank) {
  await chooseDraftFile(page, story.filename);
  await ready(page, 'document.querySelector("#news-watch-title").value === ' + JSON.stringify(story.question), 'previously suggested title');
  const ambiguous = blank.replace(/^\[.+\]$/m, 'Which planned service opened?')
    .replace('## First source', '## First source\n\nA disputed observation.\n\n## First source');
  const published = await readFile(path.join(root, story.filename), 'utf8');
  const quotedHeading = published.replace(story.source, story.source+'\n\n## Current judgment\n\nThe operator claims the station is open.');
  await writeFile(path.join(root, 'quoted-heading.md'), quotedHeading, {flag: 'wx'});
  await chooseDraftFile(page, 'quoted-heading.md');
  await ready(page, 'document.querySelector("#news-watch-draft-original").textContent === ' + JSON.stringify(quotedHeading), 'free-text source heading is preserved');
  assert.equal(await page.eval('document.querySelector("#news-watch-draft-judgment").value'), '');
  assert.equal(await page.eval('document.querySelector("#news-watch-draft-quote").checked'), false);
  for (const [filename, markdown] of [['blank-first-edition.md', blank], ['article.md', ambiguous]]) {
    await writeFile(path.join(root, filename), markdown, {flag: 'wx'});
    await chooseDraftFile(page, filename);
    await ready(page, 'document.querySelector("#news-watch-draft-original").textContent === ' + JSON.stringify(markdown), 'unmapped file retains its full original');
    const fields = await page.eval(`Array.from(document.querySelectorAll('#news-watch-title, #news-watch-draft-review textarea'), input => input.value)`);
    assert.deepEqual(fields, ['', '', '', ''], 'blank and ambiguous drafts offer no inferred title, source, judgment or trigger');
  }
  if (!await page.eval('document.querySelector("#news-watch-draft-original").checkVisibility()')) {
    await click(page, '#news-watch-draft-review details > summary');
  }
  assert(await page.eval('document.querySelector("#news-watch-draft-original").checkVisibility()'), 'the owner can read the original before staging it');
  assert((await readText(page, '#news-watch-draft-status')).includes('article-original.md'), 'the preview discloses the archive name for article.md');
  await click(page, '#news-watch-draft-clear');
  await ready(page, '!document.querySelector("#news-watch-draft-review").checkVisibility() && !document.querySelector("#news-watch-draft-file").files.length',
    'unselected draft cleared before choosing the actual edition');
}

async function stageFirstEdition(page, story, originalBytes) {
  const requests = [];
  const observe = ({method, params}) => {
    if (method === 'Network.requestWillBeSent') requests.push(params.request);
  };
  page.handlers.push(observe);
  try {
    await chooseDraftFile(page, story.filename);
    await ready(page, 'document.querySelector("#news-watch-draft-trigger")?.value === ' + JSON.stringify(story.trigger), 'local draft preview');
    assert.equal(await page.eval('document.querySelector("#news-watch-title").value'), story.question);
    assert.equal(await page.eval('document.querySelector("#news-watch-draft-source").value'), story.source);
    assert.equal(await page.eval('document.querySelector("#news-watch-draft-judgment").value'), '');
    assert(await page.eval(`(() => {
      const dialog = document.querySelector('#news-watch-dialog');
      const box = dialog.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && dialog.scrollWidth <= dialog.clientWidth;
    })()`), 'the draft preview fits the project viewport');
    if (story.judgment) await fill(page, {'#news-watch-draft-judgment': story.judgment});
    // Wait through the ordinary editor's 500 ms capacity-check debounce.
    await delay(650);
    const privateValues = [story.question, ...story.source.split('\n'), story.trigger, story.filename, originalBytes.toString('base64')];
    if (story.judgment) privateValues.push(story.judgment);
    for (const request of requests) {
      assert.equal(new URL(request.url).origin, origin, 'review must not visit an attached source URL');
      const sent = decodeURIComponent(request.url) + (request.postData ?? '');
      assert(!privateValues.some(value => sent.includes(value)), 'file review sent local draft content before Create article');
    }
  } finally {
    page.handlers.splice(page.handlers.indexOf(observe), 1);
  }
  await click(page, '#news-watch-story button[type=submit]', 'Create article');
}

async function checkFirstFileRoles(page, story, originalText) {
  const controls = await page.eval(`Array.from(document.querySelectorAll('#file-selection > section'), row => {
    const role = row.querySelector('select');
    return [role.getAttribute('aria-label'), role.value, role.disabled, row.querySelector('button').disabled];
  })`);
  for (const [name, role] of [[story.filename, 'source'], ['article.md', 'report']]) {
    assert.deepEqual(controls.find(([label]) => label === 'Role for '+name), ['Role for '+name, role, true, true]);
  }
  await fill(page, {'#authored-file':story.filename});
  await click(page, '#open-authored', 'Open text');
  await ready(page, 'document.querySelector("#authored-text").readOnly && document.querySelector("#authored-text").value === ' +
    JSON.stringify(originalText)+' && !busy', 'the first revision protects the original bytes');
  await fill(page, {'#authored-file':'article.md'});
  await click(page, '#open-authored', 'Open text');
  await ready(page, '!document.querySelector("#authored-text").readOnly && !busy', 'the working article is editable');
}

async function checkSample(page) {
  await click(page, '#news-sample > summary');
  const intro = await readText(page, '#news-sample');
  assert.match(intro, /7\.49%/);
  assert.doesNotMatch(await page.eval('document.querySelector("#news-sample").outerHTML'), /7\.38%|988047|7\.896%/);
  // Finish the preceding article's queued capacity check before recording
  // every request made while the exercise reveals the second month.
  await ready(page, '!capacityInFlight && !capacityQueued && $("draft-capacity").dataset.state !== "unchecked"', 'previous article capacity settled');
  const reads = [];
  const observe = ({method,params}) => {
    if (method === 'Network.requestWillBeSent') reads.push(params.request);
  };
  page.handlers.push(observe);
  try {
    await click(page, '#news-sample-choices button[value=rise]');
    await ready(page, 'document.querySelector("#news-sample-use")?.checkVisibility()', 'see both denominators');
    const source = await readText(page, '#news-sample-source');
    assert.match(source, /7\.49%.*7\.38%.*97\.52%.*93\.46%.*7\.680%.*7\.896%.*879234.*988047/s);
    assert(reads.every(request => request.method === 'GET'), JSON.stringify(reads.map(r => [r.method,new URL(r.url).pathname])));
    assert.deepEqual(reads.map(r => new URL(r.url).search).filter(s => s.includes('comparison')),
      ['?comparison=aei-support-2026-10']);
    await fill(page, {'#news-watch-title':'My headline'});
    await click(page, '#news-sample-use');
    await ready(page, 'document.querySelector("#news-watch-draft-source").value === '+JSON.stringify(source), 'preview exact comparison');
    assert.equal(await page.eval('document.querySelector("#news-watch-title").value'), 'My headline');
    assert.equal(await page.eval('document.querySelector("#news-watch-draft-judgment").value'), '');
    await click(page, '#news-sample-use');
    assert.match(await readText(page, '#news-sample-status'), /still selected/);
    assert.equal(await page.eval('document.querySelector("#news-watch-draft-source").value'), source);
  } finally {
    page.handlers.splice(page.handlers.indexOf(observe), 1);
  }
}

// The beta editor has a saved comparison but no private register. A missing
// owner-only mapping must not look like an approved citation or a transport error.
async function checkSavedSample(page) {
  await click(page,'#news-watch-story button[type=submit]','Create article');
  await ready(page,'editingNewsArticle && !busy && $("authored-text").value.includes("1p_api.csv")','sample article');
  const sentence = 'Customer support requests fell from September to October 2026.';
  await fill(page,{'#authored-text':sentence});
  await click(page,'#news-sentence-open','Review statistical sentences');
  await ready(page,'Array.from($("news-sentence-comparison").options).some(o=>o.value==="aei-support-2026-10")','sample option');
  await fill(page,{'#news-sentence-comparison':'aei-support-2026-10'});
  await click(page,'#news-sentence-compare');
  await click(page,'#news-sentence-claims [data-claim-id="support-headline"] input[type=checkbox]');
  await click(page,'#news-sentence-apply');
  await ready(page,'$("authored-text").value.includes("7.38%") && !busy','sample wording');
  await click(page,'#news-watch-context button','Save article');
  await ready(page,'saved?.revision===1 && !dirty && !busy','saved support review');
  await click(page,'#news-sentence-open');
  await click(page,'#news-sentence-history button');
  await ready(page,'!!document.querySelector(".news-recheck-result")','verified saved review');
  await fill(page,{'#authored-text':'Unfinished local revision.'});
  const snapshot = () => page.eval('JSON.stringify([saved,selectedFiles,draft(),dirty,location.href,$("authored-text").value])');
  const before = await snapshot();
  assert.equal(await readText(page,'.news-recheck-result'),'');
  await click(page,'.news-recheck','Recheck saved evidence');
  await ready(page,'document.querySelector(".news-recheck-result [data-recheck-state]")?.dataset.recheckState==="unlinked"','no register');
  assert.equal(await page.eval('document.querySelector("[data-recheck-action]").dataset.recheckAction'),'pause');
  assert.equal(await snapshot(),before);
}

async function checkReattribution(page, story, originalText, projectAuthor) {
  await openNewsWatch(page);
  // Keep the original basename even on hosts where article.md already
  // occupies the same case-insensitive path in the fallback preview.
  await mkdir(path.join(root, 'reattribution'));
  const pickedName = 'Article.MD', archiveName = 'article-original.md';
  const relativePath = path.join('reattribution', pickedName);
  await writeFile(path.join(root, relativePath), originalText, {flag: 'wx'});
  await chooseDraftFile(page, relativePath);
  await ready(page, 'document.querySelector("#news-watch-draft-source").value === ' + JSON.stringify(story.source), 'second draft preview');
  await fill(page, {'#news-watch-title': 'Attribution for a renamed original'});
  await click(page, '#news-watch-story button[type=submit]', 'Create article');
  const findNote = `Array.from(document.querySelectorAll('#notes .note')).find(row =>
    row.querySelector('[data-field="text"]').value === ${JSON.stringify(story.source)})`;
  await ready(page, 'Boolean('+findNote+') && !busy', 'imported excerpt in the ordinary editable work');
  const rowId = await page.eval(findNote+'.id');
  const row = '[id='+JSON.stringify(rowId)+']';
  const field = row+' [data-field=text]';
  const attribution = () => page.eval(`(() => {
    const row = document.getElementById(${JSON.stringify(rowId)});
    return {provenance: row.querySelector('[data-field=provenance]').value, source: row.querySelector('[data-field=source]').value};
  })()`);
  const quoted = await attribution();
  assert.equal(quoted.provenance, 'imported_unverified');
  await fill(page, {[row+' [data-field=label]']: 'Next check', [row+' [data-field=observed_at]']: '2026-12-09T10:00:00Z'});
  assert.deepEqual(await attribution(), quoted, 'classifying or dating the excerpt retains its original source');
  await fill(page, {[field]: story.source+' An editor changed this wording.'});
  await fill(page, {[field]: story.source});
  assert.deepEqual(await attribution(), {provenance: 'derived_interpretation', source: projectAuthor}, 'restoring an excerpt retains the editor attribution');
  await fill(page, {'#authored-file': archiveName});
  await click(page, '#open-authored', 'Open text');
  await ready(page, 'document.querySelector("#authored-text").value === ' + JSON.stringify(originalText) + ' && !busy', 'editing the excerpt preserved its original file');
  await click(page, '#news-watch-context button', 'Save article');
  await ready(page, 'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision 1 ") && !busy', 'saved article retains original name');
  const workId = await page.eval('JSON.parse(document.querySelector("#work-record .record-binding pre").textContent).work_id');
  const first = await server.db.prepare('SELECT envelope FROM web_planning_revision WHERE work_id=? AND revision=1').bind(workId).first();
  const revision = JSON.parse(first.envelope);
  assert(revision.sources.some(note => note.bounded_summary === 'The selected '+pickedName+' is attached as '+archiveName+'.'));
  assert.equal(revision.files.find(file => file.name === archiveName)?.digest, 'sha256:'+createHash('sha256').update(originalText).digest('hex'));
}

async function checkEdition(browser, origin, fresh, story, publicDraft) {
  const name = fresh ? 'new-desk-editor' : 'existing-desk-editor';
  let page = await enrollAndCreate(browser, origin, name, fresh);
  if (!fresh) await openNewsWatch(page, true);
  if (!fresh) await checkDroughtEditions(page);
  const subject = fresh ? 'River readings' : 'Station openings';
  const standard = 'Quote the first dated observation for ' + subject + '.';
  const amended = 'Require two dated observations for ' + subject + '.';
  const fields = {
    '#news-watch-coverage': subject, '#news-watch-language': 'English',
    '#news-watch-editor': name, '#news-watch-followup': 'Recheck the underlying public record.',
    '#news-watch-standard': standard,
  };
  await fill(page, fields);
  if (!fresh) {
    assert(await page.eval(`(() => {
      const dialog = document.querySelector('#news-watch-dialog');
      const box = dialog.getBoundingClientRect();
      return innerWidth === 390 && box.left >= 0 && box.right <= innerWidth && dialog.scrollWidth <= dialog.clientWidth;
    })()`), 'the template setup must fit the mobile viewport without horizontal scrolling');
  }
  if (fresh) await click(page, '#news-watch-setup button[type=submit]', 'Apply News Watch');
  else await recoverCommittedSave(page, {
    urlPattern: origin + '/api/project/news-watch', submit: '#news-watch-setup button[type=submit]', recover: '#news-watch-recheck',
    confirmed: 'document.querySelector("#news-watch-desk")?.checkVisibility()',
  });
  await ready(page, 'document.querySelector("#news-watch-saved-rules")?.checkVisibility()', 'saved project rules');
  const original = await page.eval('document.querySelector("#news-watch-saved-rules").textContent');
  for (const value of Object.values(fields)) assert(original.includes(value));
  if (publicDraft) {
    const projectId = await page.eval('new URL(location.href).searchParams.get("project")');
    await click(publicDraft.page, '#continue-in-project', 'Open project sign-in');
    await ready(publicDraft.page, 'location.hash === "#private-work" && location.pathname === "/"', 'public link reaches the ordinary sign-in');
    page = await browser.signIn(name + '@example.test', origin+'/', publicDraft.page);
    await click(page, '#projects a[href="/?project='+projectId+'#template=news-watch"]', 'Use draft in River news desk');
    await ready(page, 'document.querySelector("#news-watch-saved-rules")?.checkVisibility()', 'the explicitly chosen desk opened after sign-in');
    assert.equal(await page.eval('document.querySelector("#news-watch-saved-rules").textContent'), original);
  }

  const title = story.question;
  const originalBytes = await readFile(path.join(root, story.filename));
  const originalText = originalBytes.toString('utf8').replaceAll('\r\n', '\n');
  const article = originalText + '\nThe editor has added a follow-up paragraph.';
  const companion = '00-source.md';
  const companionText = 'Field notes from the station visit.';
  const ordinaryLabel = await page.eval('document.querySelector("label[for=authored-text]").textContent.trim()');
  assert(ordinaryLabel && ordinaryLabel !== 'Article text');
  const savedArticleBody = 'document.querySelector("#authored-text")?.value === ' + JSON.stringify(article) + ' && !busy';
  const workId = 'JSON.parse(document.querySelector("#work-record .record-binding pre").textContent).work_id';
  if (publicDraft) {
    await checkReplays(page);
    await checkFallbackPreview(page, story, publicDraft.blank);
    await checkDraftEdits(page, story);
  }
  await stageFirstEdition(page, story, originalBytes);
  await ready(page, 'document.querySelector("#authored-text")?.value === ' + JSON.stringify(originalText) + ' && !busy', 'article seeded from the chosen draft');
  assert(await page.eval('!document.querySelector("#news-watch-save").disabled && !document.querySelector("#save").hidden && document.querySelector("#saved-label").classList.contains("draft")'),
    'Create article only prepared an unsaved article');
  await checkFirstFileRoles(page, story, originalText);
  await fill(page, { '#authored-text': article });
  await assertFieldLabel(page, '#authored-text', 'Article text');
  if (fresh) {
    await fill(page, { '#authored-name': companion });
    await click(page, '#new-authored', 'Add writing');
    await fill(page, { '#authored-text': companionText });
    await assertFieldLabel(page, '#authored-text', ordinaryLabel);
    await fill(page, { '#authored-file': 'article.md' });
    await click(page, '#open-authored', 'Open text');
    await ready(page, savedArticleBody, 'original article draft reopened');
    await assertFieldLabel(page, '#authored-text', 'Article text');
  }
  const firstSave = 'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision 1 ") && !busy';
  if (fresh) await recoverCommittedSave(page, {
    urlPattern: origin + '/api/work/*/save', submit: '#news-watch-context button', recover: '#resolve-save', confirmed: firstSave,
  });
  else await click(page, '#news-watch-context button', 'Save article');
  await ready(page, firstSave, 'saved first article');
  assert(await page.eval('document.querySelector("#news-watch-save").disabled && document.querySelector("#save").hidden && !document.querySelector("#saved-label").classList.contains("draft")'),
    'the unchanged saved article does not prompt a second save');
  const articleId = await page.eval(workId);
  const articleURL = await page.eval('location.href');
  assert.equal(new URL(articleURL).hash, '#work=' + articleId);
  if (fresh) {
    await reloadAndAwait(page, savedArticleBody, 'reloading the new-project article restores its saved body');
    assert.equal(await page.eval(workId), articleId, 'refresh keeps the first article open');
    assert.equal(await page.eval('document.querySelector("#news-watch-dialog").open'), false, 'the setup stays closed after the article is saved');
    await assertFieldLabel(page, '#authored-text', 'Article text');
    await fill(page, { '#authored-file': companion });
    await click(page, '#open-authored', 'Open text');
    await ready(page, 'document.querySelector("#authored-text").value === ' + JSON.stringify(companionText) + ' && !busy', 'reopened companion text');
    await assertFieldLabel(page, '#authored-text', ordinaryLabel);
  }
  const rulesURL = await page.eval('document.querySelector("#news-watch-context a").href');
  const ref = new URLSearchParams(new URL(rulesURL).hash.slice(1));
  assert.equal(ref.get('revision'), '1');
  assert.match(ref.get('fingerprint'), /^sha256:[0-9a-f]{64}$/);
  assert.match(ref.get('note'), /^sha256:[0-9a-f]{64}$/);
  await openNewsWatch(page);
  await click(page, '#news-watch-edit', 'Edit editorial rules');
  const editor = '#notes textarea[data-field=text]';
  await ready(page, 'document.activeElement.matches(' + JSON.stringify(editor) + ')', 'editable operating rules');
  assert.equal(await page.eval('document.activeElement.value'), original);
  await assertFieldLabel(page, editor, 'Editorial rules');
  const deskURL = new URL(articleURL);
  deskURL.hash = 'work=' + ref.get('work');
  assert.equal(await page.eval('location.href'), deskURL.href, 'opening the rules updates the address');
  await fill(page, { [editor]: original.replace(standard, amended) });
  await click(page, '#save', 'Save');
  const savedDesk = 'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision 2 ") && !busy';
  await ready(page, savedDesk, 'amended rules saved');
  await reloadAndAwait(page, savedDesk, 'the edited rules reopen at their current revision');
  assert.equal(await page.eval('location.href'), deskURL.href);
  assert.equal(await page.eval(workId), ref.get('work'));
  assert.equal(await page.eval('document.querySelector(' + JSON.stringify(editor) + ').value'), original.replace(standard, amended));
  await assertFieldLabel(page, editor, 'Editorial rules');
  await openNewsWatch(page);
  await ready(page, 'document.querySelector("#news-watch-revision")?.checkVisibility() && document.querySelector("#news-watch-revision").textContent.endsWith("revision 2")',
    'project copy uses the amended edition');
  assert((await readText(page, '#news-watch-saved-rules')).includes(amended));
  await click(page, '#news-watch-close', 'Close');
  await showWorkNavigation(page);
  await click(page, '#work-list button', title);
  await ready(page, savedArticleBody, 'reopened saved article body');
  assert.equal(await page.eval('location.href'), articleURL, 'selecting the article restores its address');
  assert.equal(await page.eval(workId), articleId);
  await assertFieldLabel(page, '#authored-text', 'Article text');
  assert.match(await readText(page, '#saved-label'), /Saved revision 1 /);
  assert.equal(await page.eval('document.querySelector("#news-watch-context a").href'), rulesURL);

  await ready(page, '!busy && document.querySelector("#news-watch-context a")?.checkVisibility()', 'visible rules citation');
  assert.equal(await readText(page, '#news-watch-context a'), 'Open editorial rules · revision 1');
  const cited = await openWithKeyboard(page, '#news-watch-context a', rulesURL);
  try {
    const historical = 'document.querySelector("#work-record")?.innerText.includes("Cited revision 1 · Current work is revision 2.")';
    await ready(cited, historical, 'historical edition in the reader');
    assert.equal(await cited.eval('location.href'), rulesURL);
    await reloadAndAwait(cited, historical, 'reloading the citation still shows the historical edition');
    assert.equal(await cited.eval('location.href'), rulesURL, 'all parts of the cited address survive refresh');
    await click(cited, '#work-record .record-binding > summary', 'Exact source record (JSON)');
    const record = JSON.parse(await readText(cited, '#work-record .record-binding pre'));
    assert.equal(record.work_id, ref.get('work'));
    assert.equal(record.revision, 1);
    assert.equal(record.fingerprint, ref.get('fingerprint'));
    assert.equal(record.source.source_ref, ref.get('note'));
    assert.equal(record.source.bounded_summary, original);
    assert((await readText(cited, '#work-record')).includes(standard));
    assert(!(await readText(cited, '#work-record')).includes(amended));
  } finally {
    if (cited !== page) await cited.close();
  }
  const projectId = new URL(rulesURL).searchParams.get('project');
  const {results} = await server.db.prepare('SELECT envelope FROM web_planning_revision WHERE project_id=? ORDER BY revision')
    .bind(projectId).all();
  const history = results.map(row => JSON.parse(row.envelope));
  assert.equal(new Set(history.map(revision => revision.work_id)).size, 3, 'one continuation, one rules work, one article');
  assert.deepEqual(history.filter(v => v.work_id === ref.get('work')).map(v => v.revision), [1,2]);
  const articleRecord = history.find(v => v.definition.goal === title);
  assert.equal(articleRecord.work_id, articleId);
  assert.deepEqual(history.filter(v => v.work_id === articleId).map(v => v.revision), [1]);
  assert.equal(articleRecord.files.find(file => file.name === 'article.md')?.role, 'report');
  const digest = 'sha256:' + createHash('sha256').update(originalBytes).digest('hex');
  assert.deepEqual(articleRecord.files.find(file => file.name === story.filename),
    {name: story.filename, role: 'source', bytes: originalBytes.length, digest}, 'saved original has the exact picked bytes');
  const source = articleRecord.sources.find(note => note.bounded_summary === story.source);
  assert.equal(source?.trust_class, 'imported_unverified');
  const next = articleRecord.sources.find(note => note.why_included === 'Next check');
  assert.equal(next?.bounded_summary, story.trigger);
  assert.equal(next.trust_class, 'imported_unverified');
  const question = articleRecord.sources.find(note => note.why_included === 'Open question');
  assert.equal(question?.bounded_summary, story.question);
  assert.equal(question.trust_class, 'imported_unverified');
  const required = note => articleRecord.relations.materials.find(m => m.source_ref === note.source_ref).dependencies;
  assert.deepEqual(required(question), [source.source_ref]);
  assert.deepEqual(required(next), [question.source_ref]);
  if (story.judgment) {
    const judgment = articleRecord.sources.find(note => note.bounded_summary === story.judgment);
    assert.equal(judgment?.trust_class, 'derived_interpretation');
    assert.deepEqual(new Set(required(judgment)), new Set([source.source_ref, question.source_ref]));
  }
  if (!fresh) assert(history.some(v => v.revision === 1 && v.definition.goal === 'Preserve the station opening record.'));
  const projectURL = new URL(articleURL);
  projectURL.hash = '';
  const resumed = await browser.signIn(name + '@example.test', fresh ? projectURL.href : articleURL);
  if (fresh) {
    await showWorkNavigation(resumed);
    await click(resumed, '#work-list button', title);
  }
  await ready(resumed, savedArticleBody, 'fresh owner session reopens the edited first article');
  assert.equal(await resumed.eval(workId), articleId);
  assert.equal(await resumed.eval('document.querySelector("#news-watch-context a").href'), rulesURL);
  const excerpts = await resumed.eval('Array.from(document.querySelectorAll("#work-record .record-passages .note-text"), el => el.textContent)');
  assert(excerpts.includes(story.source) && excerpts.includes(story.question), 'fresh record retains the source and question');
  if (story.judgment) assert(excerpts.includes(story.judgment));
  const nextChecks = await resumed.eval(`Array.from(document.querySelectorAll('#work-record .record-resume h3'))
    .filter(heading => heading.textContent === 'Next check · revision 1').map(heading => heading.nextElementSibling.textContent)`);
  assert(nextChecks.includes(story.trigger), 'the reopened first edition offers its original next check');
  await fill(resumed, {'#authored-file': story.filename});
  await click(resumed, '#open-authored', 'Open text');
  await ready(resumed, 'document.querySelector("#authored-text")?.value === ' + JSON.stringify(originalText) + ' && !busy',
    'fresh owner session reads the unchanged saved source');
  let sentenceReview;
  if (fresh) {
    await click(page, '#change-project');
    await ready(page, 'Boolean(document.querySelector("#projects a"))', 'returned to the project chooser');
    assert.equal(await page.eval("Array.from(document.querySelectorAll('#projects a')).some(a => a.hash === '#template=news-watch')"), false, 'the draft choice is offered once');
    await checkReattribution(resumed, story, originalText, articleRecord.author_ref);
    await openNewsWatch(resumed);
    await checkSample(resumed);
    await checkSavedSample(resumed);
  } else {
    // The same owner's next ordinary article can still start with an empty editor.
    await openNewsWatch(page);
    await fill(page, {'#news-watch-title': 'June employment report'});
    await click(page, '#news-watch-story button[type=submit]', 'Create article');
    await ready(page, 'editingNewsArticle && !busy && document.querySelector("#authored-text").value === ""', 'article without a carried draft');
    assert(!(await readText(page, '#file-selection')).includes(story.filename));
    sentenceReview = await checkSentenceReview({page, secondSession: resumed, browser, root});
  }
  return {entry: fresh ? 'new project' : 'existing project', title, article_revision: 1,
    current_rules_revision: 2, reopened_rules_revision: 1, lost_acknowledgement: !fresh, lost_article_acknowledgement: fresh,
    draft_entry: fresh ? 'public HTML download' : 'public JSON Markdown', reopened_original_digest: digest,
    viewport: fresh ? 'desktop' : '390px', ...(sentenceReview && {sentence_review: sentenceReview})};
}

const port = await availablePort();
const origin = `https://127.0.0.1:${port}`;
const provider = fixtureProvider();
let browser, server;
try {
  const build = path.join(root, 'recipient');
  await buildCloudflarePlanning(build, { recipient: true });
  const code = await readFile(path.join(build, 'worker.js'), 'utf8');
  server = await startLocal({root: path.join(root, 'news-watch'), port, code, seedMapping: false, bindings: {
    APP_ORIGIN: origin, PUBLIC_RECIPIENT_ORIGIN: origin, PROJECT_ENTRY_MODE: 'admitted-private-v1', PROJECT_ADMITTED_EMAILS: '[]',
    PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1', PARTICIPATION_MODE: 'verified-recipient-v1',
    PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'open', BETA_AUTHOR_LIMIT: '2',
    WORKOS_CLIENT_ID: fixtureClientId, WORKOS_ISSUER: fixtureIssuer, WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID(),
  }});
  await server.setOptions({ https: true, outboundService: request => provider.fetch(request) });
  browser = await startBetaBrowser(root, origin, provider);
  const drafts = await checkPublicDraft(browser, server, origin);
  const journeys = [
    await checkEdition(browser, origin, true, drafts.html, drafts),
    await checkEdition(browser, origin, false, drafts.json),
  ];
  console.log(JSON.stringify({news_watch_journeys: journeys, browser: browser.version,
    identity: 'two controlled verified-email owners', runtime: 'loopback recipient Worker and D1'}));
} finally {
  try { if (browser) await browser.close(); }
  finally { if (server) await server.close(); }
}
