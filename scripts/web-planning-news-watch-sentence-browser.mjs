import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { click, fill, ready, readText, wait } from './web-planning-beta-browser-fixture.mjs';
import { downloadBrowserFiles } from './web-planning-cdp.mjs';

const change = 'U.S. nonfarm payrolls rose by 206,000 jobs in June 2024.';
const revisedChange = 'U.S. nonfarm payrolls rose by 179,000 jobs in June 2024.';
const threshold = 'The monthly change in U.S. nonfarm payrolls exceeded 200,000 jobs in June 2024.';
const revisedThreshold = 'The monthly change in U.S. nonfarm payrolls was at most 200,000 jobs in June 2024.';
const direction = 'U.S. nonfarm payrolls rose in June 2024.';
const level = 'U.S. nonfarm payrolls totaled 158,214,000 jobs in April 2024.';
const firstEdition = ['# June jobs report', change, threshold, direction, level,
  'The newsroom filed the original under 206,000. The desk will revisit this story in September.'].join('\n\n');
const secondEdition = firstEdition.replace(change, revisedChange);
const sourceURLs = ['07052024', '08022024'].map(date => 'https://www.bls.gov/news.release/archives/empsit_' + date + '.htm');
const sourceDigests = ['741127f51b82032563c0344a274e048dbbcab8d136904be6f4e810f76ff69b51',
  '71a2c3159e0c63112e64032a2cfdedb3286c10b6d8ba0c3932cf17456c6a81f1'];
const row = id => '#news-sentence-claims [data-claim-id="' + id + '"]';

async function compare(page) {
  await click(page, '#news-sentence-compare');
  await ready(page, 'document.querySelector(' + JSON.stringify(row('change')) + ')?.checkVisibility() && !busy', 'employment comparison');
}

async function checkUploadedPair(page, root) {
  await fill(page, {'#news-sentence-comparison': 'custom'});
  await click(page, '#news-sentence-custom details > summary', 'BLS payroll example');
  const pair = JSON.parse(await readText(page, '#news-sentence-example'));
  // An incomplete transcription supplied by this editor, distinct from the archived edition.
  pair.current.rows[0].values[pair.current.periods.indexOf('2024-06')] = null;
  const filename = path.join(root, 'incomplete-payroll-edition-pair.json');
  await writeFile(filename, JSON.stringify(pair), {flag: 'wx'});
  const {root: dom} = await page.send('DOM.getDocument');
  const {nodeId} = await page.send('DOM.querySelector', {nodeId: dom.nodeId, selector: '#news-sentence-file'});
  await page.send('DOM.setFileInputFiles', {nodeId, files: [filename]});
  await compare(page);
  assert.match(await readText(page, '#news-sentence-claims'), /editor-supplied, unverified transcriptions/i);
  assert.match(await readText(page, row('change') + ' h3'), /^Hold/);
  assert.match(await readText(page, row('change')), /no value for US in June 2024/);
  await click(page, row('change') + ' details > summary');
  assert((await readText(page, row('change') + ' details')).includes('Unavailable'));
}

async function inspectEvidence(page, scope) {
  await click(page, scope + ' details > summary');
  const evidence = await readText(page, scope + ' details');
  for (const value of ['2024-07-05', '2024-08-02', 'ces_table1', 'Total nonfarm', 'thousands of payroll jobs']) assert(evidence.includes(value), value);
  const cells = await page.eval(`Array.from(document.querySelectorAll(${JSON.stringify(scope + ' .record-evidence')}), entry => {
    const facts = Object.fromEntries(Array.from(entry.querySelectorAll('dt'), label => [label.textContent, label.nextElementSibling.textContent]));
    return [entry.querySelector('a').href, facts['SHA-256'], facts.Scope, facts.Period, facts.Value];
  })`);
  assert.deepEqual(cells, [
    [sourceURLs[0], sourceDigests[0], 'US', '2024-06', '158638'], [sourceURLs[0], sourceDigests[0], 'US', '2024-05', '158432'],
    [sourceURLs[1], sourceDigests[1], 'US', '2024-06', '158609'], [sourceURLs[1], sourceDigests[1], 'US', '2024-05', '158430'],
  ], 'each June and May value is tied to its original release');
}

function articleText(text) {
  return 'document.querySelector("#authored-text")?.value === ' + JSON.stringify(text) + ' && !busy';
}

async function checkStagedReviewRecovery(page) {
  const reportButtons = () => page.eval(`Array.from(document.querySelectorAll('#file-selection button'), b => b.textContent)
    .filter(label => label.startsWith('Remove news-watch-review-'))`);
  const savedReports = await reportButtons();
  await fill(page, {'#news-sentence-comparison': 'bls-routine'});
  await compare(page);
  await click(page, row('threshold') + ' input[type=checkbox]');
  await click(page, '#news-sentence-apply');
  const furtherRevision = secondEdition.replace(threshold, revisedThreshold);
  await ready(page, articleText(furtherRevision), 'a further review is staged');
  const draftReports = (await reportButtons()).filter(label => !savedReports.includes(label));
  assert.equal(draftReports.length, 1);
  const independentEdit = furtherRevision + '\n\nThe data desk checked the footnotes again.';
  await fill(page, {'#authored-text': independentEdit});
  await compare(page);
  await click(page, row('direction') + ' input[type=checkbox]');
  await click(page, '#news-sentence-apply');
  assert.match(await readText(page, '#news-sentence-status'), /Article text changed after staging/i);
  assert.equal((await reportButtons()).length, savedReports.length + 1);
  await click(page, '#news-watch-context button', 'Save article');
  assert.match(await readText(page, '#status'), /Article text changed after staging/i);
  await click(page, '#file-selection button', draftReports[0]);
  await compare(page);
  await click(page, row('direction') + ' input[type=checkbox]');
  await click(page, '#news-sentence-apply');
  await ready(page, 'document.querySelector("#news-sentence-status").textContent.startsWith("Staged 1 sentence decision")', 'editor can review the independent edit after removing the stale report');
  assert(await page.eval(articleText(independentEdit)));
}

async function checkCorrectionRequest(page) {
  const amount = 'U.S. nonfarm payrolls fell by 20,500,000 jobs in April 2020.';
  const historical = 'The first printing of the May 8, 2020 BLS release put the April 2020 U.S. nonfarm payroll decline at 20,500,000 jobs.';
  const original = ['# Payroll correction',amount,'U.S. nonfarm payrolls fell in April 2020.',
    'U.S. nonfarm payrolls fell by about 20.5 million jobs in April 2020.',historical,'Private desk note.'].join('\n\n');
  const revised = original.replace(amount,amount.replace('500','537'));
  await click(page, '#project-templates-open', 'Use a template');
  await click(page, '#choose-news-watch', 'News Watch');
  await fill(page, {'#news-watch-title':'April payroll correction'});
  await click(page, '#news-watch-story button[type=submit]', 'Create article');
  await ready(page, articleText(''), 'new payroll article');
  await fill(page, {'#authored-text': original});
  await click(page, '#news-watch-context button', 'Save article');
  await ready(page, 'saved?.revision === 1 && !busy', 'first printing article saved');
  await click(page, '#news-sentence-open');
  await ready(page, 'Boolean(document.querySelector(\'#news-sentence-comparison option[value="bls-correction"]\'))', 'correction available');
  await fill(page, {'#news-sentence-comparison':'bls-correction'});
  await compare(page);
  for (const id of ['change','direction','rounded','historical']) await click(page, row(id)+' input[type=checkbox]');
  await click(page, '#news-sentence-apply');
  await ready(page, articleText(revised), 'only the exact figure changes');
  await click(page, '#news-watch-context button', 'Save article');
  await ready(page, 'saved?.revision === 2 && !busy', 'correction decisions saved');
  const scope = '#news-sentence-history [data-claim-id="change"] ';
  const reopenPreview = async () => {
    const before = await page.eval('performance.timeOrigin');
    await page.send('Page.reload', {ignoreCache:true});
    await ready(page, 'performance.timeOrigin !== '+before+' && '+articleText(revised), 'reopen correction and original attribution');
    await click(page, '#news-sentence-open');
    await click(page, '#news-sentence-history button');
    await click(page, scope+'.news-evidence-preview');
    const file = JSON.stringify(scope+'.news-evidence-result pre');
    await ready(page, 'document.querySelector('+file+')?.checkVisibility()', 'one selected public claim');
    return page.eval('document.querySelector('+file+').textContent');
  };
  const text = await reopenPreview();
  const packet = JSON.parse(text);
  assert.deepEqual([packet.comparison_id, packet.claim_id, packet.statement], ['bls-correction','change',amount]);
  assert.deepEqual(packet.evidence.map(c => c.value), ['131072','151572','131045','151582']);
  assert(!text.includes(historical) && !text.includes('Private desk note') && !text.includes('article.md'));
  assert(await page.eval('!exchangeDraft && saved.revision === 2 && !dirty'));
  await click(page, scope+'.news-evidence-stage');
  await ready(page, '$("exchange-upload").files.length === 1', 'stage one file');
  assert.deepEqual(await page.eval(`(async () => {
    const file = document.querySelector('#exchange-upload').files[0];
    return [file.name,await file.text(),document.querySelector('#exchange-message').value,document.querySelector('#exchange-next').value];
  })()`), ['bls-correction-change.txt',text,packet.question,packet.next_action]);
  // A rejected save leaves a retained draft. Simulate a newer head at the
  // subsequent read. The preview cannot silently follow it onto another article.
  await page.eval(`window.originalApi = api; api = async (path,...args) => {
    if (path.endsWith('/exchanges/save')) throw Object.assign(Error('invalid_request'), {status:422});
    const data = await window.originalApi(path,...args);
    if (path.endsWith('/exchanges')) data.head = {...data.head,revision:3,fingerprint:'sha256:'+'a'.repeat(64)};
    return data;
  }; true`);
  await click(page, '#exchange-submit');
  await click(page, '#exchange-refresh');
  await ready(page, '!busy && document.querySelector("#exchange-submit").disabled', 'stale evidence request blocked');
  assert(await page.eval('exchangeDraft.expected.fingerprint === saved.fingerprint && exchangeState.head.revision === 3'));
  await page.eval('api = window.originalApi; delete window.originalApi');
  await click(page, '#exchange-cancel');
  assert(await page.eval('!exchangeDraft && saved.revision === 2 && !dirty && !document.querySelector("#exchange-upload").files.length'));
  assert(await page.eval(articleText(revised)));
  assert.equal(await reopenPreview(),text);
  await click(page, scope+'.news-evidence-stage');
  await click(page, '#exchange-submit');
  await ready(page, 'saved?.revision === 3 && !exchangeDraft && !busy', 'explicit private request save');
  const item = await page.eval('exchangeState.items[0]');
  assert.equal(item.kind,'request');
  assert.equal(item.files.length,1);
  assert.equal(item.files[0].digest,'sha256:'+createHash('sha256').update(text).digest('hex'));
  return item.files[0].digest;
}

export async function checkSentenceReview({page, secondSession, browser, root}) {
  await fill(page, {'#authored-text': firstEdition});
  await click(page, '#news-watch-context button', 'Save article');
  await ready(page, 'document.querySelector("#saved-label").textContent.startsWith("Saved revision 1 ") && !busy', 'earlier employment edition saved');
  const address = await page.eval('location.href');
  const beforeReload = await page.eval('performance.timeOrigin');
  await page.send('Page.reload', {ignoreCache: true});
  await ready(page, 'performance.timeOrigin !== ' + beforeReload + ' && ' + articleText(firstEdition), 'the saved earlier article reopens in its own editor');
  await click(page, '#news-sentence-open', 'Review statistical sentences');
  await ready(page, 'Boolean(document.querySelector(\'#news-sentence-comparison option[value="bls-routine"]\'))', 'published source editions available');
  await checkUploadedPair(page, root);
  await fill(page, {'#news-sentence-comparison': 'bls-routine'});
  await compare(page);
  for (const [id, original, verdict] of [['change',change,'Revise'], ['threshold',threshold,'Revise'],
    ['direction',direction,'Keep'], ['level',level,'Hold']]) {
    assert((await readText(page, row(id))).includes(original), 'earlier statement for ' + id);
    assert((await readText(page, row(id) + ' h3')).startsWith(verdict), 'disposition for ' + id);
  }
  assert((await readText(page, row('change'))).includes(revisedChange));
  assert.match(await readText(page, '#news-sentence-coverage'), /4 of 6 complete prose sentences linked.*2 unassessed/);
  await inspectEvidence(page, row('change'));
  const selected = '#news-sentence-claims input[type=checkbox]:checked';
  assert.equal(await page.eval('document.querySelectorAll(' + JSON.stringify(selected) + ').length'), 0);

  await click(page, row('change') + ' input[type=checkbox]');
  assert(await page.eval('!document.querySelector("#news-sentence-apply").disabled'));
  const attributed = firstEdition.replace(change, 'According to the July release:\n\n' + change);
  await fill(page, {'#authored-text': attributed});
  assert(await page.eval('document.querySelector("#news-sentence-apply").disabled'), 'edits invalidate an earlier sentence selection');
  assert.equal(await page.eval('document.querySelectorAll(' + JSON.stringify(selected) + ').length'), 0);
  await compare(page);
  assert(await page.eval('document.querySelector(' + JSON.stringify(row('change') + ' input') + ').disabled'), 'a dated lead-in requires an editorial link');
  assert.match(await readText(page, '#news-sentence-coverage'), /3 of 6 complete prose sentences linked.*3 unassessed/);
  const offset = attributed.indexOf(change);
  await page.eval(`document.querySelector('#authored-text').setSelectionRange(${offset},${offset + change.length})`);
  await click(page, row('change') + ' [data-link-sentence]');
  assert.match(await readText(page, '#news-sentence-coverage'), /4 of 6 complete prose sentences linked.*2 unassessed/);
  assert.equal(await page.eval('document.querySelectorAll(' + JSON.stringify(selected) + ').length'), 0, 'linking does not select a revision');
  await fill(page, {'#authored-text': firstEdition});
  await compare(page);

  const chosen = ['change','direction','level'];
  for (const id of chosen) await click(page, row(id) + ' input[type=checkbox]');
  await click(page, '#news-sentence-apply');
  await ready(page, articleText(secondEdition), 'only the selected revision changed pending article.md');
  assert.equal(await readText(page, '#saved-label'), 'Unsaved edits · based on revision 1');
  await secondSession.send('Page.navigate', {url: address});
  await ready(secondSession, articleText(firstEdition), 'a second signed-in tab still reads the complete first edition before Save');

  await click(page, '#news-watch-context button', 'Save article');
  await ready(page, 'document.querySelector("#saved-label").textContent.startsWith("Saved revision 2 ") && !busy', 'follow-up edition saved');
  await secondSession.send('Page.reload', {ignoreCache: true});
  await ready(secondSession, articleText(secondEdition), 'a fresh read returns the exact reviewed article');
  await click(secondSession, '#news-sentence-review > summary');
  await click(secondSession, '#news-sentence-history button');
  await ready(secondSession, 'document.querySelector(\'#news-sentence-history [data-claim-id="level"]\')?.checkVisibility()', 'saved reviewer judgments reopened');
  const savedIds = await secondSession.eval('Array.from(document.querySelectorAll("#news-sentence-history [data-claim-id]"), row => row.dataset.claimId)');
  assert.deepEqual(savedIds.sort(), [...chosen].sort(), 'the receipt records exactly the selected judgments');
  const recorded = await readText(secondSession, '#news-sentence-history');
  assert.match(recorded, /Reviewed from saved revision 1\. The article in saved revision 2 matches the staged text\./);
  for (const passage of [change, revisedChange, direction, level]) assert(recorded.includes(passage), passage);
  for (const [id,label] of [['change','Revise'], ['direction','Keep'], ['level','Hold']]) {
    assert((await readText(secondSession, '#news-sentence-history [data-claim-id="' + id + '"] h4')).startsWith(label));
  }
  await inspectEvidence(secondSession, '#news-sentence-history [data-claim-id="change"]');
  await click(secondSession, '#news-sentence-history details > summary', 'Article version used for this review');
  const savedBasis = await readText(secondSession, '#news-sentence-history');
  assert.match(savedBasis, /Source revision fingerprint · sha256:[a-f0-9]{64}/);
  for (const text of [firstEdition,secondEdition]) assert(savedBasis.includes('sha256:' + createHash('sha256').update(text).digest('hex')));

  await click(secondSession, '#news-sentence-history .open-basis-files');
  await ready(secondSession, '!!document.querySelector("#basis-files [data-file-index]")', 'original article files');
  await click(secondSession, '#basis-files [data-file-index] button', 'Read text');
  await ready(secondSession, '!!document.querySelector("#basis-files pre")', 'original article read');
  assert.equal(await secondSession.eval('document.querySelector("#basis-files pre").textContent'),firstEdition);
  await click(secondSession, '#basis-files > button');
  assert.equal(await secondSession.eval('document.querySelector("#authored-text").value'),secondEdition);
  await click(secondSession, '#history-tools > summary');
  const filename = 'authored-work.html';
  const {targetInfo} = await secondSession.send('Target.getTargetInfo');
  await secondSession.send('Browser.setDownloadBehavior', {browserContextId: targetInfo.browserContextId,
    behavior: 'allow', downloadPath: root, eventsEnabled: true});
  await downloadBrowserFiles(secondSession, root, [filename], wait,
    () => click(secondSession, '#reading-export', 'Download readable history'), 'readable edition history downloaded');
  const reading = await browser.publicPage();
  await reading.send('Page.navigate', {url: pathToFileURL(path.join(root, filename)).href});
  await ready(reading, 'document.querySelectorAll("section > h2").length >= 2', 'downloaded history opens in a browser');
  const articles = await reading.eval(`Array.from(document.querySelectorAll('section')).filter(s => /^Revision [12] · /.test(s.querySelector('h2')?.textContent)).map(section => {
    const link = Array.from(section.querySelectorAll('a')).find(a => a.textContent === 'Read article.md at this exact content identity');
    return document.getElementById(link.hash.slice(1)).querySelector('pre').textContent;
  })`);
  assert.deepEqual(articles, [firstEdition,secondEdition], 'both exact editions remain independently readable');
  await checkStagedReviewRecovery(secondSession);

  const thirdEdition = secondEdition + '\n\nThe editor added this paragraph after the review.';
  await fill(page, {'#authored-text': thirdEdition});
  await click(page, '#news-watch-context button', 'Save article');
  await ready(page, 'document.querySelector("#saved-label").textContent.startsWith("Saved revision 3 ") && !busy', 'article changed without a new review');
  await click(page, '#news-sentence-open', 'Review statistical sentences');
  await click(page, '#news-sentence-history button');
  await ready(page, 'document.querySelector(\'#news-sentence-history [data-claim-id="level"]\')?.checkVisibility()', 'earlier review reopened');
  assert.match(await readText(page, '#news-sentence-history'), /Reviewed from saved revision 1\. The article in saved revision 3 differs from the staged text\./);
  await click(page, '#news-sentence-history [data-claim-id="change"] .news-evidence-preview');
  await ready(page, 'Boolean(document.querySelector(".news-evidence-result pre"))', 'older evidence available for inspection');
  assert(await page.eval('!document.querySelector(".news-evidence-stage") && !exchangeDraft'));
  const correctionRequest = await checkCorrectionRequest(page);
  return {correction_request_digest: correctionRequest, saved_revisions: [1,2,3], selected_claims: chosen, unselected_claim: 'threshold', readable_editions: articles.length,
    custom_missing_cell: 'hold', unassessed_sentences: 2, stale_report_recovery: true};
}
