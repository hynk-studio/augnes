import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { click, fill, ready, readText, startBetaBrowser, wait } from './web-planning-beta-browser-fixture.mjs';
import { CDP, downloadBrowserFiles } from './web-planning-cdp.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';

const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
assert(root, 'owned_news_watch_browser_root_required');

async function checkPublicDraft(browser, server, origin) {
  const page = await browser.publicPage();
  await page.send('Page.navigate', {url: origin + '/'});
  await ready(page, 'Boolean(document.querySelector(\'link[rel="alternate"][type="application/json"]\'))', 'public entry');
  const alternate = await page.eval(`document.querySelector('link[rel="alternate"][type="application/json"]').href`);
  const {news_watch: draft} = await (await server.mf.dispatchFetch(alternate)).json();
  await click(page, `.entry-routes a[href="${draft.html}"]`);
  const answers = {
    '#question': '강변역은 언제 문을 여나?',
    '#source': 'Transit bulletin, 8 Dec, §2\nTable A & its footnote.',
    '#trigger': 'Check the 18 Dec timetable for a change.',
  };
  await fill(page, answers);
  await downloadBrowserFiles(page, root, [draft.filename], wait,
    () => click(page, '#edition button[type=submit]'), 'first edition downloaded');
  const values = Object.values(answers);
  const expected = draft.markdown.replace(/^\[.+\]$/gm, () => values.shift());
  assert.equal(await readFile(path.join(root, draft.filename), 'utf8'), expected);
  assert.equal(values.length, 0);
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

async function applyAfterLostAcknowledgement(page, origin) {
  const url = origin + '/api/project/news-watch';
  const writes = [];
  await page.send('Fetch.enable', {patterns: [{urlPattern: url, requestStage: 'Response'}]});
  page.handlers.push(({method, params}) => {
    if (method === 'Network.requestWillBeSent' && params.request.url === url && params.request.method === 'POST') {
      writes.push(params.requestId);
    }
  });
  const interrupted = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No committed rules response to interrupt.')), 12000);
    const listener = ({method, params}) => {
      if (method !== 'Fetch.requestPaused' || params.request.url !== url) return;
      clearTimeout(timer);
      page.handlers.splice(page.handlers.indexOf(listener), 1);
      if (params.request.method !== 'POST' || params.responseStatusCode !== 200) {
        reject(new Error('Expected a committed template application.'));
        return;
      }
      page.send('Fetch.failRequest', {requestId: params.requestId, errorReason: 'ConnectionReset'}).then(resolve, reject);
    };
    page.handlers.push(listener);
  });
  try {
    await Promise.all([interrupted, click(page, '#news-watch-setup button[type=submit]', 'Apply News Watch')]);
    await ready(page, 'document.querySelector("#news-watch-recheck")?.checkVisibility()', 'uncertain application can be checked');
  } finally {
    await page.send('Fetch.disable');
  }
  await click(page, '#news-watch-recheck', 'Check saved rules');
  await ready(page, 'document.querySelector("#news-watch-desk")?.checkVisibility()', 'committed rules recovered from D1');
  assert.equal(writes.length, 1, 'checking a committed application must only read it');
}

// Follow the reader's actual link and attach to the tab it opened.
async function openRuleCitation(page, href) {
  const debug = 'http://' + new URL(page.ws.url).host;
  const targets = () => fetch(debug + '/json/list').then(response => response.json());
  const before = new Set((await targets()).map(target => target.id));
  await click(page, '#news-watch-context a', 'Open editorial rules · revision 1');
  for (let attempt = 0; attempt < 150; attempt++) {
    if (await page.eval('location.href') === href) return page;
    const opened = (await targets()).find(target => !before.has(target.id) && target.url === href);
    if (opened) return new CDP(opened.webSocketDebuggerUrl).open();
    await delay(40);
  }
  throw new Error('The article did not open its cited rules.');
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

async function checkEdition(browser, origin, fresh) {
  const name = fresh ? 'new-desk-editor' : 'existing-desk-editor';
  const page = await enrollAndCreate(browser, origin, name, fresh);
  if (!fresh) await openNewsWatch(page, true);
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
  else await applyAfterLostAcknowledgement(page, origin);
  await ready(page, 'document.querySelector("#news-watch-saved-rules")?.checkVisibility()', 'saved project rules');
  const original = await page.eval('document.querySelector("#news-watch-saved-rules").textContent');
  for (const value of Object.values(fields)) assert(original.includes(value));

  const title = 'First edition about ' + subject;
  const article = 'The operator published one dated observation. A second observation is pending.';
  const companion = '00-source.md';
  const companionText = 'Field notes from the station visit.';
  const ordinaryLabel = await page.eval('document.querySelector("label[for=authored-text]").textContent.trim()');
  assert(ordinaryLabel && ordinaryLabel !== 'Article text');
  const savedArticleBody = 'document.querySelector("#authored-text")?.value === ' + JSON.stringify(article) + ' && !busy';
  const workId = 'JSON.parse(document.querySelector("#work-record .record-binding pre").textContent).work_id';
  await fill(page, { '#news-watch-title': title });
  await click(page, '#news-watch-story button[type=submit]', 'Create article');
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
  await click(page, '#news-watch-context button', 'Save article');
  await ready(page, 'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision 1 ") && !busy', 'saved first article');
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

  const cited = await openRuleCitation(page, rulesURL);
  try {
    const historical = 'document.querySelector("#work-record")?.innerText.includes("Cited revision 1 · Current work is revision 2.")';
    await ready(cited, historical, 'historical edition in the reader');
    assert.equal(await cited.eval('location.href'), rulesURL);
    await reloadAndAwait(cited, historical, 'reloading the citation still shows the historical edition');
    assert.equal(await cited.eval('location.href'), rulesURL, 'all parts of the cited address survive refresh');
    await click(cited, '#work-record .record-binding > summary', 'Exact source record');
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
  assert.equal(articleRecord.files.find(file => file.name === 'article.md')?.role, 'report');
  if (!fresh) assert(history.some(v => v.revision === 1 && v.definition.goal === 'Preserve the station opening record.'));
  return {entry: fresh ? 'new project' : 'existing project', title, article_revision: 1,
    current_rules_revision: 2, reopened_rules_revision: 1, lost_acknowledgement: !fresh,
    viewport: fresh ? 'desktop' : '390px'};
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
  await checkPublicDraft(browser, server, origin);
  const journeys = [];
  for (const fresh of [true, false]) journeys.push(await checkEdition(browser, origin, fresh));
  console.log(JSON.stringify({news_watch_journeys: journeys, browser: browser.version,
    identity: 'two controlled verified-email owners', runtime: 'loopback recipient Worker and D1'}));
} finally {
  try { if (browser) await browser.close(); }
  finally { if (server) await server.close(); }
}
