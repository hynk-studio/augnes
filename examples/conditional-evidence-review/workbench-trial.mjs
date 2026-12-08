import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {canonicalChildAcceptanceFailure, runCanonicalChild} from '../../scripts/canonical-child-runner.mjs';
import {cleanupCanonicalTestResources, createCanonicalTestResourceRoot} from '../../scripts/canonical-test-environment.mjs';
import {click, ready, readText} from '../../scripts/web-planning-beta-browser-fixture.mjs';

const reader = '#file-selection [data-read-research-review]';
const panel = '#file-selection [data-year-comparison]';
const fixture = new URL('../../scripts/test-host-review-browser.mjs', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const elapsed = start => Math.round(performance.now() - start);

// Inspect the disposable D1 database locally. Only counts and hashes enter the observation.
async function databaseState(db, head) {
  const {results: tables} = await db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name GLOB 'web_planning_*' ORDER BY name").all();
  const rows = await db.batch(tables.map(({name}) => db.prepare('SELECT * FROM "' + name.replaceAll('"', '""') + '" ORDER BY rowid')));
  const digest = sha(JSON.stringify(rows.map(({results}, i) => [tables[i].name, results])));
  const {results: files} = await db.prepare(
    'SELECT digest, bytes, hex(body) AS hex FROM web_planning_file WHERE workspace_id=? AND project_id=? AND work_id=?'
  ).bind(head.workspace_id, head.project_id, head.work_id).all();
  assert.equal(files.length, 1);
  const bytes = Buffer.from(files[0].hex, 'hex');
  assert.equal(bytes.length, files[0].bytes);
  assert.equal('sha256:' + sha(bytes), files[0].digest);
  return {tables: tables.length, digest, attachment_bytes: bytes.length, attachment_sha256: sha(bytes)};
}

async function editorState(page) {
  return page.eval(`(async () => {
    const data = new TextEncoder().encode(JSON.stringify([saved, draft(), dirty, pending, selectedFiles]));
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return {revision: saved.revision, clean: !dirty && !pending, files: saved.files.length,
      role: saved.files[0].role, state_sha256: Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('')};
  })()`);
}

export async function beginView({page, db, provider, origin, head}) {
  // The ordinary Workbench does a same-origin draft-capacity POST on reopen.
  // Start the read-only observation after that existing initialization completes.
  await ready(page, "typeof saved !== 'undefined' && saved?.revision === " + head.revision +
    " && !busy && !capacityInFlight && !capacityQueued && document.querySelector('#draft-capacity').dataset.state === 'fits'",
    'saved editor and capacity read settled');
  const before = await databaseState(db, head);
  const editor = await editorState(page);
  assert(editor.clean && editor.files === 1 && editor.role === 'source');
  const authCalls = provider.calls.length;
  const requests = [];
  function observe(event) {
    if (event.method === 'Network.requestWillBeSent') {
      const req = event.params.request;
      const url = new URL(req.url);
      const route = /^\/api\/work\/[^/]+\/files\//.test(url.pathname) ? 'saved attachment' :
        ['/planning-review.mjs', '/palmer-review-basis.mjs'].includes(url.pathname) ? url.pathname : 'other';
      requests.push({route, method:req.method, outside_origin:url.origin !== origin, body:Boolean(req.hasPostData || req.postData)});
    } else if (['Network.webSocketCreated', 'Network.webTransportCreated'].includes(event.method)) {
      requests.push({route:'stream', method:'CONNECT'});
    }
  }
  page.handlers.push(observe);
  return {requests, start:performance.now(), async finish() {
    const after = await databaseState(db, head);
    assert.deepEqual(after, before, 'view changed a Workbench table or the saved file bytes');
    assert.deepEqual(await editorState(page), editor, 'view changed the saved record or current draft');
    page.handlers.splice(page.handlers.indexOf(observe), 1);
    assert(requests.every(req => req.method === 'GET' && !req.outside_origin && !req.body), 'view sent an unexpected request');
    assert.equal(provider.calls.length, authCalls, 'reading used the fixture identity provider again');
    return {tables:before.tables, database_sha256:before.digest, source_file_bytes:before.attachment_bytes,
      source_file_sha256:before.attachment_sha256, editor_sha256:editor.state_sha256, reopened_revision:editor.revision,
      requests: requests.map(req => req.route)};
  }};
}

// Install only in the candidate's temporary browser context. The ordinary
// renderer invokes this callback with the prepared record only AFTER fileText
// and readProjectReview have verified the descriptor, bytes and bound header.
function addStudyObserver(publicResult) {
  const render = renderResearchReview;
  let comparison = publicResult;
  globalThis.replaceStudyInput = input => { comparison = input; };
  renderResearchReview = function(container, prepared, caption, retained) {
    render(container, prepared, caption, retained);
    const basis = prepared.basis;
    if (retained && !accessLost && saved && container.isConnected &&
        ['work_id', 'project_id', 'workspace_id'].every(key => basis[key] === saved[key]) &&
        basis.revision <= saved.revision && (basis.revision < saved.revision || basis.fingerprint === saved.fingerprint)) {
      conditionalWorkbench.mountWorkbenchComparison(container, prepared.review, comparison);
    }
  };
}

async function scopeRead(page, view) {
  const scope = panel + ' section[data-scope="' + view.key + '"]';
  await ready(page, 'document.querySelector(' + JSON.stringify(scope) + ')?.checkVisibility()', 'selected comparison');
  const visible = await readText(page, scope);
  assert(visible.includes(view.reason));
  for (const [label, ids] of [['Measurements that carry over', view.carry], ['Measurements to recheck', view.recheck]]) {
    assert(visible.includes(label + ' (' + ids.length + ') · ' + (ids.join(', ') || 'None')));
  }
  const claims = await page.eval('Array.from(document.querySelectorAll(' + JSON.stringify(scope + ' [data-claim]') +
    '), row => ({id:row.dataset.claim, status:row.dataset.status, action:row.dataset.action, visible_action:row.querySelector("strong").innerText,' +
    ' visible_finding:row.querySelector("strong + p").innerText, text:row.innerText}))');
  assert.equal(claims.length, view.claims.length);
  for (const claim of view.claims) {
    const row = claims.find(item => item.id === claim.id);
    assert(row && row.text.includes(claim.reason) && row.status === claim.status && row.action === claim.action);
    if (claim.action === 'carry') assert.match(row.visible_action, /numerical support/i);
    if (claim.status === 'counterexample') assert.match(row.text, /counterexample/i);
    if (claim.changed_evidence.length) assert(row.text.includes(claim.changed_evidence.join(', ')));
  }
  assert(claims.find(row => row.id === 'within-group-trend').text.includes('associated with higher body mass'),
    'the comparison must address the revised, saved statement');
  return {key:view.key, carry:view.carry.length, recheck:view.recheck.length,
    claims:claims.map(({text, ...observation}) => observation)};
}

async function checkRefusal(page, field, changed) {
  // Reopen through the same verified file reader with a different public input.
  await page.eval('replaceStudyInput(' + JSON.stringify(changed) + ')');
  await click(page, reader);
  await click(page, reader);
  await click(page, panel + ' > summary');
  assert((await readText(page, panel)).includes('Comparison unavailable.'), field);
  assert.equal(await page.eval('document.querySelectorAll(' + JSON.stringify(panel + ' [data-claim]') + ').length'), 0);
}

export async function finishTrial({ordinary, ordinaryPage, browser, server, provider, origin, email, projectURL, head,
    reviewed, savedHead, comparisonPath}) {
  const input = await readFile(comparisonPath);
  const comparison = JSON.parse(input);
  const ordinaryMs = elapsed(ordinary.start);
  assert.equal(await ordinaryPage.eval('document.querySelector(' + JSON.stringify(panel) + ')'), null);
  const savedText = await readText(ordinaryPage, '#file-selection');
  assert(savedText.includes('different region or survey year') && savedText.includes('Recalculate the within-group slopes'));
  assert(!['Counterexample in this scope','Hypothetical edit to one','Assess this survey scope separately'].some(x => savedText.includes(x)));
  const baseline = await ordinary.finish();

  const candidate = await browser.signIn(email, projectURL);
  assert.deepEqual(await savedHead(candidate, head.revision), head);
  const bundle = await build({entryPoints:[fileURLToPath(new URL('workbench-panel.mjs', import.meta.url))],
    bundle:true, format:'iife', globalName:'conditionalWorkbench', write:false});
  await candidate.eval(bundle.outputFiles[0].text + '\n(' + addStudyObserver.toString() + ')(' + JSON.stringify(comparison) + ')');
  const positive = await beginView({page:candidate, db:server.db, provider, origin, head});
  await click(candidate, reader);
  await ready(candidate, 'Boolean(document.querySelector(' + JSON.stringify(panel) + '))', 'verified saved review with opt-in');
  assert(await candidate.eval('!document.querySelector(' + JSON.stringify(panel) + ').open'));
  const networkAtOffer = positive.requests.length;
  await click(candidate, panel + ' > summary');
  const views = [];
  const initial = comparison.views.find(view => view.key === 'all');
  views.push({...await scopeRead(candidate, initial), elapsed_ms:elapsed(positive.start)});
  for (const key of ['2007', '2008', '2009', 'synthetic-sex', 'all']) {
    const view = comparison.views.find(item => item.key === key);
    const start = performance.now();
    await click(candidate, panel + ' [data-scope-choice="' + key + '"]');
    const observation = await scopeRead(candidate, view);
    views.push({...observation, elapsed_ms:elapsed(start)});
    if (key === 'synthetic-sex') {
      await click(candidate, panel + ' section details > summary');
      const identity = await readText(candidate, panel + ' section details');
      assert(identity.includes(comparison.source_sha256) && identity.includes(view.target_sha256) && identity.includes(comparison.method_revision));
    }
  }
  assert.equal(positive.requests.length, networkAtOffer, 'selecting a comparison made a network request');
  const overlay = await positive.finish();
  assert.equal(overlay.source_file_sha256, baseline.source_file_sha256);
  assert.equal(overlay.editor_sha256, baseline.editor_sha256);
  const negative = await beginView({page:candidate, db:server.db, provider, origin, head});
  await checkRefusal(candidate, 'original source', {...comparison, source_sha256:'0'.repeat(64)});
  await checkRefusal(candidate, 'method revision', {...comparison, method_revision:'other-method'});
  const wrongTarget = structuredClone(comparison);
  wrongTarget.views.find(view => view.key === '2008').target_sha256 = '0'.repeat(64);
  await checkRefusal(candidate, 'comparison target', wrongTarget);
  await negative.finish();

  console.log('CONDITIONAL_WORKBENCH ' + JSON.stringify({browser:browser.version, authenticated_fresh_readers:2,
    comparison_input_sha256:sha(input), source_sha256:comparison.source_sha256, method_revision:comparison.method_revision,
    reviewed_basis_revision:reviewed.revision, ordinary:{...baseline, elapsed_ms:ordinaryMs, year_comparison:false},
    research_overlay:{...overlay, scope_change_requests:0, views}, refused:['original source','method revision','comparison target'],
    clock:'Controlled browser automation wall time, including verification reads. One observation per view.'}));
}

function insertBefore(source, anchor, addition) {
  const index = source.indexOf(anchor);
  assert(index !== -1 && index === source.lastIndexOf(anchor), 'checked-in fixture hook changed');
  return source.slice(0, index) + addition + '\n' + source.slice(index);
}

async function run(comparisonPath) {
  await readFile(comparisonPath);
  const owner = createCanonicalTestResourceRoot('ag-suite-', {shortSocketPaths:true});
  const stop = new AbortController();
  const cancel = () => stop.abort();
  process.once('SIGINT', cancel);
  process.once('SIGTERM', cancel);
  try {
    // Reuse the checkout's signed-in host-review round trip and its lifecycle
    // owner. Instrument a temporary copy at the two points around its ordinary
    // fresh read. No production asset, persistent test or Worker route changes.
    let source = await readFile(fixture, 'utf8');
    source = source.replace(/from '(\.\/[^']+)'/g, (_, rel) => 'from ' + JSON.stringify(new URL(rel, fixture).href));
    source = 'import {beginView, finishTrial} from ' + JSON.stringify(import.meta.url) + ';\n' + source;
    source = insertBefore(source, '    await click(fresh, \'#file-selection [data-read-research-review]\');',
      '    const ordinary = await beginView({page:fresh, db:server.db, provider, origin, head:retained});');
    source = insertBefore(source, '    console.log(JSON.stringify({ browser:',
      '    await finishTrial({ordinary, ordinaryPage:fresh, browser, server, provider, origin, email, projectURL, head:retained, reviewed:revised, savedHead, comparisonPath:' +
      JSON.stringify(path.resolve(comparisonPath)) + '});');
    const runner = path.join(owner.root, 'fixture.mjs');
    await writeFile(runner, source, {flag:'wx'});
    const suite = 'conditional-evidence-review', timeoutMs = 140_000;
    const result = await runCanonicalChild({suite, label:'saved-workbench-comparison', command:process.execPath,
      args:[...process.execArgv, runner], cwd:fileURLToPath(new URL('../../', import.meta.url)),
      env:{...process.env, TMPDIR:owner.root, TMP:owner.root, TEMP:owner.root},
      resourceOwner:owner, signal:stop.signal, timeoutMs});
    const failure = canonicalChildAcceptanceFailure(result, {suite, timeoutMs, requireNaturalExit:true});
    if (failure) throw failure;
  } finally {
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
    const [cleanup] = cleanupCanonicalTestResources([owner]);
    assert(cleanup.completed, 'fixture cleanup failed: ' + cleanup.failures.join(', '));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 3, 'Pass the public comparison JSON generated by palmer.py.');
  await run(process.argv[2]);
}
