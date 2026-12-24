import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { click, fill, ready, readText, startBetaBrowser } from './web-planning-beta-browser-fixture.mjs';
import { downloadBrowserFiles } from './web-planning-cdp.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';

const email = 'private-palmer-editor@example.test';
const privateGoal = 'Private desk note about the December issue.';
const otherGoal = 'A separate private work item.';
const requestName = 'palmer-review-request.json';
const answerName = 'palmer-review-result.json';

async function waitFor(check, label) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(40);
  }
  throw new Error('Timed out waiting for ' + label);
}

// The saved-work menu collapses when the editor opens on a narrow screen.
async function openWorkNavigation(page) {
  if (!await page.eval('document.querySelector("#work-navigation").open')) {
    await click(page, '#work-navigation > summary');
  }
}

async function openReview(page) {
  for (const selector of ['#research-review-import', '#host-review']) {
    if (!await page.eval('document.querySelector(' + JSON.stringify(selector) + ').open')) {
      await click(page, selector + ' > summary');
    }
  }
}

async function requestFile(page, directory) {
  await mkdir(directory);
  const { targetInfo } = await page.send('Target.getTargetInfo');
  // signIn() gives each owner an isolated Chrome context. Apply the download
  // permission and completion events to the actual owner of the file.
  const context = {
    handlers: page.handlers,
    send: (method, params) => page.send(method, { ...params, browserContextId: targetInfo.browserContextId }),
  };
  await downloadBrowserFiles(context, directory, [requestName], waitFor,
    () => click(page, '#host-review-download'), 'the Workbench request download');
  return JSON.parse(await readFile(path.join(directory, requestName), 'utf8'));
}

// Stand-in for a separate agent session. It gets only the downloaded JSON
// and derives the two judgments from the signs of the measured slopes.
function simulateHost({ binding, evidence }) {
  const overall = evidence.rows.filter(row => ['all-birds', 'recorded-sex'].includes(row.id));
  const within = evidence.rows.filter(row => /-(female|male)$/.test(row.id));
  assert.equal(overall.length, 2);
  assert.equal(within.length, 6);
  assert.equal(within.reduce((n, row) => n + row.n, 0), overall.find(row => row.id === 'recorded-sex').n);
  const citations = { 'pooled-trend': overall, 'within-group-trend': within };
  const claims = evidence.claims.map(({ id }) => {
    const rows = citations[id];
    assert(rows.every(row => row.unit === 'g/mm' && Number.isFinite(row.slope)));
    return { id, assessment: rows.every(row => row.slope < 0) ? 'retain' : 'revise', evidence: rows.map(row => row.id) };
  });
  assert.deepEqual(claims.map(item => item.assessment), ['retain', 'revise']);
  return { binding, claims };
}

function checkRequest(packet, head) {
  assert.deepEqual(Object.keys(packet).sort(), ['binding', 'evidence', 'instructions']);
  assert.deepEqual(Object.keys(packet.binding).sort(), ['challenge', 'fingerprint', 'revision']);
  assert.equal(packet.binding.revision, head.revision);
  assert.equal(packet.binding.fingerprint, head.fingerprint);
  assert.match(packet.binding.challenge, /^sha256:[0-9a-f]{64}$/);
  const { evidence } = packet;
  assert.deepEqual(Object.keys(evidence).sort(), ['claims', 'method_revision', 'next_question', 'recheck_when', 'rows', 'source', 'study']);
  assert.equal(evidence.study, '/research/palmer-penguins');
  assert.deepEqual(Object.keys(evidence.source).sort(), ['revision', 'sha256']);
  assert.match(evidence.source.sha256, /^[0-9a-f]{64}$/);
  assert.equal(evidence.claims.length, 2);
  for (const claim of evidence.claims) assert.deepEqual(Object.keys(claim).sort(), ['id', 'text']);
  assert.equal(evidence.rows.length, 8);
  for (const row of evidence.rows) assert.deepEqual(Object.keys(row).sort(), ['id', 'label', 'n', 'slope', 'unit']);
  assert.match(packet.instructions, /palmer-review-result\.json/);
  const downloadable = JSON.stringify(packet);
  for (const value of [email, privateGoal, otherGoal, head.workspace_id, head.project_id, head.work_id]) {
    assert.equal(typeof value, 'string');
    assert(!downloadable.includes(value), 'request exposed private work context');
  }
}

async function writeAnswer(directory, answer) {
  const file = path.join(directory, answerName);
  await writeFile(file, JSON.stringify(answer), { flag: 'wx', mode: 0o600 });
  return file;
}

async function chooseAnswer(page, file) {
  const { root } = await page.send('DOM.getDocument');
  const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#host-review-answer' });
  assert(nodeId, 'result file input');
  await page.send('DOM.setFileInputFiles', { nodeId, files: [file] });
}

async function refused(page, message) {
  await ready(page, 'document.querySelector("#host-review-state").textContent.includes(' + JSON.stringify(message) + ')',
    'actionable result refusal');
  assert(await page.eval('document.querySelector("#stage-research-review").hidden'));
  assert.equal(await readText(page, '#research-review-preview'), '');
}

async function savedHead(page, revision) {
  await ready(page, 'typeof saved !== "undefined" && saved?.revision === ' + revision + ' && !busy', 'saved revision ' + revision);
  return page.eval('({ revision: saved.revision, fingerprint: saved.fingerprint, work_id: saved.work_id, project_id: saved.project_id, workspace_id: saved.workspace_id })');
}

test('an owner downloads a Palmer request, checks the returned file and reopens the saved review', { timeout: 120000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'augnes-host-review-browser-'));
  let server, browser;
  try {
    const provider = fixtureProvider();
    const port = await availablePort();
    const origin = 'https://127.0.0.1:' + port;
    const artifact = path.join(root, 'recipient');
    await buildCloudflarePlanning(artifact, { recipient: true });
    server = await startLocal({ root: path.join(root, 'app'), port, seedMapping: false,
      code: await readFile(path.join(artifact, 'worker.js'), 'utf8'), bindings: {
        APP_ORIGIN: origin, PUBLIC_RECIPIENT_ORIGIN: origin, PROJECT_ENTRY_MODE: 'admitted-private-v1',
        PROJECT_ADMITTED_EMAILS: '[]', PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1',
        PARTICIPATION_MODE: 'verified-recipient-v1', PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'open',
        BETA_AUTHOR_LIMIT: '1', WORKOS_CLIENT_ID: fixtureClientId, WORKOS_ISSUER: fixtureIssuer,
        WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID(),
      } });
    await server.setOptions({ https: true, outboundService: request => provider.fetch(request) });
    browser = await startBetaBrowser(root, origin, provider);
    const owner = await browser.signIn(email, origin + '/');
    await click(owner, '#beta-join');
    await fill(owner, { '#project-name': 'Private research desk', '#project-purpose': privateGoal,
      '#project-judgment': 'Check the two draft sentences.', '#project-source': 'Private editorial notes',
      '#project-unfinished': 'Review the claims before circulation.', '#project-next': 'Read the Palmer measurements.' });
    await click(owner, '#project-submit');
    const first = await savedHead(owner, 1);
    const projectURL = await owner.eval('location.href');
    const goal = await owner.eval('document.querySelector("#goal").value');
    await openReview(owner);
    assert.deepEqual(await owner.eval('Array.from(document.querySelector("#host-review-kind").options, option => option.value)'),
      ['chatgpt', 'codex', 'pi', 'other']);
    await fill(owner, { '#host-review-kind': 'chatgpt' });
    const firstDir = path.join(root, 'review-first');
    const firstRequest = await requestFile(owner, firstDir);
    checkRequest(firstRequest, first);
    const firstFile = await writeAnswer(firstDir, simulateHost(firstRequest));

    await openWorkNavigation(owner);
    await click(owner, '#new-work');
    await fill(owner, { '#goal': otherGoal, '#criteria': 'Keep this work separate.' });
    await click(owner, '#save');
    const other = await savedHead(owner, 1);
    assert.notEqual(other.work_id, first.work_id);
    await openReview(owner);
    await chooseAnswer(owner, firstFile);
    await refused(owner, 'different host, work or revision');
    assert.equal(await owner.eval('(saved.files ?? []).length'), 0);

    await openWorkNavigation(owner);
    await click(owner, '#work-list button', goal);
    assert.deepEqual(await savedHead(owner, 1), first);
    await fill(owner, { '#non-goals': 'Exclude comparisons with other surveys.' });
    await click(owner, '#save');
    const revised = await savedHead(owner, 2);
    assert.equal(revised.work_id, first.work_id);
    await openReview(owner);
    await chooseAnswer(owner, firstFile);
    await refused(owner, 'different host, work or revision');

    const currentDir = path.join(root, 'review-current');
    const currentRequest = await requestFile(owner, currentDir);
    checkRequest(currentRequest, revised);
    assert.notEqual(currentRequest.binding.challenge, firstRequest.binding.challenge);
    assert.deepEqual(currentRequest.evidence, firstRequest.evidence);
    const answer = simulateHost(currentRequest);
    const answerFile = await writeAnswer(currentDir, answer);
    await chooseAnswer(owner, answerFile);
    await ready(owner, 'document.querySelector("#stage-research-review").checkVisibility()', 'assessed answer preview');
    assert.equal(await owner.eval('(saved.files ?? []).length'), 0);
    const preview = await readText(owner, '#research-review-preview');
    assert.match(preview, /Reported review host · chatgpt/);
    for (const claim of answer.claims) assert(preview.includes(claim.evidence.join(', ')));

    await click(owner, '#stage-research-review');
    await ready(owner, 'document.querySelector("#research-review-preview").textContent.includes("Review attached to the draft")', 'review staged');
    assert.deepEqual(await savedHead(owner, 2), revised);
    await click(owner, '#save');
    const retained = await savedHead(owner, 3);
    assert.equal(retained.work_id, first.work_id);
    const fresh = await browser.signIn(email, projectURL);
    assert.deepEqual(await savedHead(fresh, 3), retained);
    await click(fresh, '#file-selection [data-read-research-review]');
    await click(fresh, '#file-selection details summary', 'Inspect cited evidence and identities');
    const source = await readText(fresh, '#file-selection');
    for (const value of [revised.work_id, revised.project_id, revised.fingerprint, 'Recorded project basis · revision 2',
      'Reported review host · chatgpt', currentRequest.evidence.source.sha256, currentRequest.evidence.method_revision,
      currentRequest.evidence.next_question, ...currentRequest.evidence.claims.map(claim => claim.text),
      ...answer.claims.map(claim => claim.evidence.join(', '))]) assert(source.includes(value));
    assert(!source.includes(other.work_id));
    assert.equal(await fresh.eval('saved.files.length'), 1);
    assert.equal(await fresh.eval('saved.files[0].role'), 'source');
    console.log(JSON.stringify({ browser: browser.version, host: 'simulated ChatGPT file exchange', measuredRows: 8,
      refusedForeignWork: true, refusedStaleRevision: true, reviewedRevision: revised.revision, reopenedRevision: retained.revision }));
  } finally {
    try { await browser?.close(); } finally {
      try { await server?.close(); } finally { await rm(root, { recursive: true, force: true }); }
    }
  }
});
