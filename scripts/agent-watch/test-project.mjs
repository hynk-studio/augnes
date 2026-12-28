// Run only with a local reading bundle. All writes use an ephemeral recipient Worker and D1.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { buildCloudflarePlanning } from '../build-web-planning.mjs';
import { availablePort, startLocal } from '../web-planning-local-runtime.mjs';
import { click, fill, ready, startBetaBrowser, wait } from '../web-planning-beta-browser-fixture.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from '../web-planning-recipient-signin-checks.mjs';

const directory = path.resolve(process.argv[2]);
const bundle = JSON.parse(await readFile(path.join(directory, 'observations.json'), 'utf8'));
assert.equal(bundle.format, 'agent-watch.private.v1');
const stories = [];
for (const kind of ['monthly', 'activity']) {
  const item = bundle.cases[kind];
  const name = kind + '.md';
  const original = await readFile(path.join(directory, name), 'utf8');
  const parts = original.split('\n\n## First source\n\n');
  const source = parts[1].split('\n\n## Next check\n\n')[0];
  assert(source.includes(item.result_id) && source.includes(item.revision) && source.includes(item.finding));
  assert.equal(item.import_trust, 'imported_unverified');
  stories.push({ ...item, name, original, excerpt: source });
}
const sha = value => createHash('sha256').update(value).digest('hex');
const email = 'private-desk@example.test';
const provider = fixtureProvider();
const port = await availablePort();
const origin = 'https://127.0.0.1:' + port;
const privateMarkers = stories.flatMap(s => [s.result_id, s.question_id, s.question, s.next_check]);
const noPrivateData = s => assert(!privateMarkers.some(v => s.includes(v)), 'private content leaked');
const root = await mkdtemp(path.join(tmpdir(), 'agent-watch-project-'));
let server, browser;

// Exercise a nonempty read-only inbox on the disposable database. No approval API is called.
async function seedExistingLink() {
  const res = await server.mf.dispatchFetch(origin + '/news-watch/ai-history.json');
  assert.equal(res.status, 200);
  const graph = await res.json();
  const {snapshot, schema} = graph.proposal;
  assert(snapshot && graph.proposal.can_submit === false);
  const from = 'w12', to = 'w31';
  const candidate = JSON.stringify({schema, status:'pending', asOf:graph.asOf, from, to,
    source:graph.nodes.find(n=>n.id===to).url, type:'comparison',
    locator:'Local fixture', reason:'Isolated comparison for a read-only check.'});
  await server.db.prepare(`INSERT INTO web_planning_news_link
    (workspace_id,snapshot,id,revision,pair,proposer,actor,operation_id,fingerprint,action,state,candidate,note,created_ms)
    VALUES(?,?,?,2,?,'fixture-a','fixture-b',?,?,'approve','approved',?,'',?)`)
    .bind(server.env.WORKSPACE_ID, snapshot, randomUUID(), from + ':' + to, randomUUID(),
          'sha256:' + sha(candidate), candidate, Date.now()).run();
  return graph;
}

async function publicState() {
  const publicTab = await browser.publicPage();
  await publicTab.send('Page.navigate', {url: origin + '/news-watch/ai-history'});
  await ready(publicTab, 'document.querySelector("#nw-count")?.textContent.includes("source")', 'public archive');
  const url = await publicTab.eval('document.querySelector("link[type=\'application/json\']").href');
  assert.equal(url, origin + '/news-watch/ai-history.json');
  const response = await server.mf.dispatchFetch(url);
  assert.equal(response.status, 200);
  const archive = await response.text();
  assert.equal(sha(JSON.stringify(JSON.parse(await publicTab.eval('document.getElementById("nw-data").textContent')))),
               sha(JSON.stringify(JSON.parse(archive))));
  noPrivateData(archive);
  const {nodes, edges} = JSON.parse(archive);
  const search = [];
  for (const query of ['research', 'private-test-query-without-a-match']) {
    await fill(publicTab, {'#nw-search': query});
    await ready(publicTab, 'document.querySelector("#nw-search").value === ' + JSON.stringify(query), 'search');
    await delay(250);
    const count = await publicTab.eval('document.querySelector("#nw-count").textContent');
    if (!search.length) assert(!count.startsWith('0 '));
    else assert(count.startsWith('0 '));
    search.push(count);
  }
  noPrivateData(await publicTab.eval('document.body.innerText'));
  const approved = await server.db.prepare(
    "SELECT snapshot,id,revision,fingerprint FROM web_planning_news_link WHERE state='approved' ORDER BY id,revision"
  ).all();
  assert.equal(approved.results.length, 1);
  return {archive:sha(archive), sources:nodes.length, links:edges.length, edges:sha(JSON.stringify(edges)),
    approved:sha(JSON.stringify(approved.results)), search};
}

async function setup() {
  const page = await browser.signIn(email, origin + '/');
  await page.send('Emulation.setDeviceMetricsOverride', {width:1366, height:850, deviceScaleFactor:1, mobile:false});
  await click(page, '#beta-join');
  await click(page, '#project-templates > summary');
  await fill(page, {'#project-template':'news-watch', '#project-name':'Private research notebook'});
  await click(page, '#project-submit');
  await fill(page, {
    '#news-watch-coverage':'Private observations', '#news-watch-language':'English',
    '#news-watch-editor':'Test editor', '#news-watch-followup':'Revisit the recorded next check.',
    '#news-watch-standard':'Retain the original attachment and its limits.',
  });
  await click(page, '#news-watch-setup button[type=submit]');
  await ready(page, 'document.querySelector("#news-watch-saved-rules")?.checkVisibility()', 'desk');
  assert.equal(await page.eval('innerWidth'), 1366);
  return page;
}

async function save(page, story, previous) {
  if (previous) {
    await click(page, '#project-templates-open');
    await click(page, '#choose-news-watch');
  }
  await ready(page, 'document.querySelector("#news-watch-draft-file")?.checkVisibility()', 'picker');
  const preview = [];
  const observe = e => { if (e.method === 'Network.requestWillBeSent') preview.push(e.params.request); };
  page.handlers.push(observe);
  const { root: dom } = await page.send('DOM.getDocument');
  const { nodeId } = await page.send('DOM.querySelector', {nodeId:dom.nodeId, selector:'#news-watch-draft-file'});
  await page.send('DOM.setFileInputFiles', {nodeId, files:[path.join(directory, story.name)]});
  await ready(page, 'document.querySelector("#news-watch-draft-trigger").value === ' +
              JSON.stringify(story.next_check), 'recognized trigger');
  for (const [id, expected] of [['title',story.question], ['draft-source',story.excerpt], ['draft-judgment','']]) {
    assert.equal(await page.eval('document.getElementById("news-watch-' + id + '").value'), expected);
  }
  await delay(650);
  page.handlers.splice(page.handlers.indexOf(observe), 1);
  for (const request of preview) {
    const url = new URL(request.url);
    assert.equal(url.origin, origin);
    noPrivateData(decodeURIComponent(request.url));
    const sent = decodeURIComponent(request.url) + (request.postData ?? '');
    const priorCapacity = previous && request.method === 'POST' &&
      url.pathname === '/api/work/' + previous.work + '/capacity';
    const lines = story.excerpt.split('\n').filter(v => !priorCapacity || !stories[0].original.includes(v));
    const draft = [story.question, story.next_check, story.result_id, story.question_id,
      story.name, ...lines, Buffer.from(story.original).toString('base64')];
    assert(!draft.some(value => sent.includes(value)), 'preview exposed the selected attachment');
    // The open editor can finish a debounced capacity check for its own saved work.
    if (!priorCapacity) noPrivateData(sent);
  }
  await click(page, '#news-watch-story button[type=submit]');
  await ready(page, 'document.querySelector("#authored-text")?.value === ' +
              JSON.stringify(story.original) + ' && !busy', 'editable draft');
  await click(page, '#news-watch-context button');
  await ready(page, 'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision 1 ") && !busy',
              'committed revision');
  const url = new URL(await page.eval('location.href'));
  const project = url.searchParams.get('project');
  assert(project && url.hash.startsWith('#work='));
  const work = url.hash.slice(6);
  const rows = await server.db.prepare('SELECT envelope FROM web_planning_revision WHERE project_id=?')
    .bind(project).all();
  const saved = rows.results.map(r => JSON.parse(r.envelope)).filter(r => r.work_id === work);
  assert.equal(saved.length, 1);
  const [record] = saved;
  assert.equal(record.revision, 1);
  const original = record.files.find(f => f.name === story.name);
  assert.equal(original.role, 'source');
  assert.equal(original.digest, 'sha256:' + sha(story.original));
  assert.equal(original.bytes, Buffer.byteLength(story.original));
  assert.equal(record.files.find(f => f.name === 'article.md').role, 'report');
  for (const value of [story.excerpt, story.next_check, story.question]) {
    const note = record.sources.find(s => s.bounded_summary === value);
    assert.equal(note?.trust_class, 'imported_unverified');
    assert(note.external_ref?.observed_at == null);
  }
  return {project, work, url:url.href, kind:story.kind, digest:original.digest, trust:'imported_unverified'};
}

async function reopen(saved, story, width) {
  const project = new URL(saved.url);
  project.hash = '';
  const page = await browser.signIn(email, project.href);
  await page.send('Emulation.setDeviceMetricsOverride', {width, height:844, deviceScaleFactor:1, mobile:true});
  await ready(page, 'typeof busy !== "undefined" && !busy && !!document.querySelector("#work-navigation")', 'shelf');
  if (!await page.eval('document.querySelector("#work-navigation").open')) await click(page, '#work-navigation > summary');
  await click(page, '#work-list button', story.question);
  await ready(page, 'document.querySelector("#authored-text")?.value === ' +
              JSON.stringify(story.original) + ' && !busy', 'reopened article');
  assert.equal(await page.eval('location.href'), saved.url);
  const excerpts = await page.eval('Array.from(document.querySelectorAll("#work-record .record-passages .note-text"),e=>e.textContent)');
  assert(excerpts.includes(story.excerpt) && excerpts.includes(story.question));
  const triggers = await page.eval('Array.from(document.querySelectorAll("#work-record .record-resume h3"))' +
    '.filter(h=>h.textContent==="Next check · revision 1").map(h=>h.nextElementSibling.textContent)');
  assert(triggers.includes(story.next_check));
  await fill(page, {'#authored-file':story.name});
  await click(page, '#open-authored');
  await ready(page, 'document.querySelector("#authored-text")?.value === ' +
              JSON.stringify(story.original) + ' && !busy', 'unaltered source');
  const bytes = await page.eval('document.querySelector("#authored-text").value');
  assert.equal('sha256:' + sha(bytes), saved.digest);
  assert.equal(await page.eval('innerWidth'), width);
  assert(await page.eval('document.documentElement.scrollWidth <= innerWidth'));
  return {kind:story.kind, width, revision:1, result:story.result_id, original:saved.digest,
          question:true, source:true, next_check:true, trust:saved.trust};
}

try {
  const build = path.join(root, 'app');
  await buildCloudflarePlanning(build, {recipient:true});
  const code = await readFile(path.join(build, 'worker.js'), 'utf8');
  noPrivateData(code);
  server = await startLocal({root:path.join(root,'local'),port,code,seedMapping:false,bindings:{
    APP_ORIGIN:origin, PUBLIC_RECIPIENT_ORIGIN:origin, PROJECT_ENTRY_MODE:'admitted-private-v1',
    PROJECT_ADMITTED_EMAILS:'[]', PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',
    PARTICIPATION_MODE:'verified-recipient-v1', PUBLIC_BETA_MODE:'capped-email-v1',
    BETA_ENROLLMENT:'open', BETA_AUTHOR_LIMIT:'2', NEWS_WATCH_INBOX:'read-only-v1', WORKOS_CLIENT_ID:fixtureClientId,
    WORKOS_ISSUER:fixtureIssuer, WORKOS_COOKIE_PASSWORD:randomUUID()+randomUUID(),
  }});
  let unexpected = 0;
  await server.setOptions({https:true, outboundService:request=>{
    if (new URL(request.url).origin !== 'https://api.workos.com') {
      unexpected++;
      return new Response('Offline', {status:403});
    }
    return provider.fetch(request);
  }});
  const base = await seedExistingLink();
  browser = await startBetaBrowser(root, origin, provider);
  const before = await publicState();
  assert.equal(before.links, base.edges.length + 1);
  const editor = await setup();
  const saved = [];
  for (const story of stories) saved.push(await save(editor, story, saved.at(-1)));
  assert.equal(saved[0].project, saved[1].project);
  assert.notEqual(saved[0].work, saved[1].work);
  const signedOut = await browser.publicPage();
  // Closing a page over its own session can disconnect before the acknowledgement.
  // Use an independent tab and verify the target has actually disappeared.
  const {targetId} = (await editor.send('Target.getTargetInfo')).targetInfo;
  assert(targetId);
  await signedOut.send('Target.closeTarget', {targetId});
  await wait(async () => !(await signedOut.send('Target.getTargets')).targetInfos
    .some(t => t.targetId === targetId), 'previous editor closed');
  await signedOut.send('Page.navigate', {url:saved[0].url});
  await ready(signedOut, '!!document.querySelector("form[action*=login] button")', 'sign-in required');
  noPrivateData(await signedOut.eval('document.documentElement.outerHTML'));
  const reopened = [];
  for (const [i, story] of stories.entries()) reopened.push(await reopen(saved[i], story, i ? 320 : 390));
  const after = await publicState();
  assert.deepEqual(before, after);
  assert.equal(provider.codeExchangeCount, 3);
  assert.equal(unexpected, 0);
  assert.equal(server.externalRequests(), 0);
  console.log(JSON.stringify({browser:browser.version, login:'local verified-email fixture',
    sessions:provider.codeExchangeCount, projects:1, desktop:1366, editor_closed:true, signed_out:'login required',
    unexpected_requests:unexpected, reopened, public_unchanged:after,
    original_links:base.edges.length, synthetic_existing_links:1, worker:sha(code)}));
} finally {
  try { await browser?.close(); }
  finally {
    try { await server?.close(); }
    finally { await rm(root, {recursive:true, force:true}); }
  }
}
