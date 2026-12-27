import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { translate } from '../design/i18n/catalogue.mjs';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';
import { click, fill, ready, readText, startBetaBrowser } from './web-planning-beta-browser-fixture.mjs';
import { checkNativeParticipantTools } from './web-planning-participant-tools-checks.mjs';
import { contextFieldObservations, extractContextDom, requireContextFields } from './web-planning-continuation-contract.mjs';

const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
const participantTools = process.argv[2]==='--participant-tools';
assert(root, 'owned_beta_browser_root_required');
const author = 'first-requester@example.test', contributor = 'invited-reader@example.test', visitor = 'new-visitor@example.test';
const original = 'Workshop at 18:30. Entrance pending.\r\n';
const corrected = 'Workshop at 18:30. Use entrance E2.\r\n';
const excluded = 'Private vendor account and planning notes.';
const goal = 'Confirm the evening workshop entrance.';
const brief = 'Correct the entrance in the visitor notice.';
const terms = 'Return the corrected notice by Friday. The owner will check it before use.';
const proposed = 'Publish the corrected notice.';
const publicFeedback = 'The verified entrance matches your correction.';
const publicNext = 'No further changes are needed.';
const privateReason = 'Consulted the internal workshop inspection record.';
const digest = value => 'sha256:' + createHash('sha256').update(value).digest('hex');

async function createRequest(page, chooseLanguage) {
  await click(page, '#beta-join');
  await ready(page, 'document.querySelector("#project-name")?.checkVisibility()', 'ordinary project creation form after enrollment');
  assert(await page.eval('document.querySelector("#project-private").checked'), 'publishing is opt-in');
  await fill(page, {'#project-name':'Workshop desk', '#project-purpose':goal, '#project-judgment':'Save',
    '#project-source':'Workshop coordinator', '#project-unfinished':'Entrance confirmation', '#project-next':'Ask for a corrected notice.'});
  await chooseLanguage('ko');
  assert.equal(await readText(page,'#project-submit'), translate('ko','workspace.createPrivateProject'));
  assert.equal(await page.eval('document.querySelector("#project-purpose").value'), goal);
  await click(page, '#project-submit');
  await ready(page, 'document.documentElement?.lang === "ko" && document.querySelector("#saved-label")?.textContent.startsWith(' +
    JSON.stringify(translate('ko','editor.savedRevisionN',{n:1})) + ')', 'project keeps the chosen UI language after creation');
  const projectURL = await page.eval('location.href');
  await ready(page, 'document.querySelectorAll("#work-record .record-pick").length > 1 && !busy', 'initial source notes');
  // User text can equal a translated command. A language switch must not edit
  // a draft, the stored record, or the identifiers used for programmatic access.
  const unchanged = 'JSON.stringify([draft(), saved, dirty, location.href, document.querySelector("#work-record .record-binding pre").textContent])';
  const initialState = await page.eval(unchanged);
  await chooseLanguage('ar');
  assert.equal(await page.eval('document.documentElement.dir'), 'rtl');
  assert.equal(await page.eval('document.querySelector("#new-work").textContent'), translate('ar','editor.newWork'));
  assert.equal(await page.eval('document.querySelector("#editor-title").textContent'), goal);
  assert.equal(await page.eval(unchanged), initialState);
  assert(await page.eval('[...document.querySelectorAll(".record-pick .note-text")].some(n => n.textContent === "Save")'));
  // A label is not an action identifier. Navigate two perspectives, then
  // compare the exact agent preview with the same saved basis in English.
  async function preview(tag) {
    await click(page, '#open-chronicle');
    await click(page, '[data-lens="Lineage"]');
    await ready(page, 'document.querySelector(\'[data-lens="Lineage"][aria-pressed="true"]\')', 'lineage lens');
    const control = '#chronicle-actions button[aria-pressed]';
    assert.equal(await readText(page,control), translate(tag,'editor.agentView'));
    await click(page, control);
    await ready(page, 'document.querySelector(".ch-agent pre")?.textContent', 'agent preview');
    const body = await page.eval('document.querySelector(".ch-agent pre").textContent');
    const agent = JSON.parse(body);
    assert.equal(agent.read_only, true);
    assert.equal(agent.perspective, 'Lineage');
    assert.equal(agent.scope[0].through.fingerprint, await page.eval('saved.fingerprint'));
    await click(page, '#chronicle-close');
    return body;
  }
  const localized = await preview('ar');
  await chooseLanguage('en');
  assert.equal(await preview('en'), localized);
  assert.equal(await page.eval(unchanged), initialState);
  const initial = await page.eval(`(() => {
    const savedNote = JSON.parse(document.querySelector('#work-record .record-binding pre').textContent);
    const labels = ['saved-label','save-state'].map(id => document.getElementById(id).textContent);
    document.querySelector('#work-record .record-editor button').click();
    return {type:savedNote.source.why_included, text:savedNote.source.bounded_summary,
      focused:document.activeElement.value, labels, dirty, basis:savedNote.fingerprint===saved.fingerprint};
  })()`);
  assert.equal(initial.type, 'New candidate');
  assert.equal(initial.focused, initial.text);
  assert.equal(initial.basis, true);
  assert.equal(initial.dirty, false, 'jumping to a saved note must leave the draft alone');
  assert.equal(initial.labels[0], initial.labels[1]);
  assert.equal(await page.eval('document.querySelectorAll("#work-record .resume-file, #work-record .record-handoff").length'), 0);
  // The editor can translate a note type or tuck away an author ID. The
  // continuation reader still needs the exact saved fields in every plan.
  await click(page, '#saved-context');
  await ready(page, '!busy && document.activeElement.id === "context-view"', 'authenticated saved context');
  const observed = await page.eval(`(${extractContextDom.toString()})(document.querySelector('#context-view'))`);
  requireContextFields(contextFieldObservations(observed, await page.eval('saved')));
  await click(page, '[data-jump="history-tools"]');
  assert(await page.eval('document.activeElement.matches("#history-tools > summary") && !dirty'));
  assert.equal(await page.eval('location.href'), projectURL, 'section navigation preserves the work link');
  await page.eval('Array.from(document.querySelectorAll("#work-record .record-pick")).at(-1).click()');
  const citationURL = await page.eval('document.querySelector("#work-record .record-binding a").href');
  assert.equal(citationURL.split('#')[0], projectURL);
  assert.match(citationURL, /#work=.*&revision=1&fingerprint=sha256:.*&note=sha256:/);
  const link = await inviteToReviewNotice(page, original, brief);
  return {projectURL,link,citationURL};
}

async function inviteToReviewNotice(page, notice, requestBrief) {
  await click(page, '#exchange-new');
  await fill(page, {'#exchange-message':'Private request to check the event, including vendor context.', '#exchange-next':'Prepare the verified notice.'});
  const files = [path.join(root,'notice.txt'), path.join(root,'private-costs.txt')];
  await writeFile(files[0], notice);
  await writeFile(files[1], excluded);
  const {root:doc} = await page.send('DOM.getDocument');
  const {nodeId} = await page.send('DOM.querySelector', {nodeId:doc.nodeId, selector:'#exchange-upload'});
  await page.send('DOM.setFileInputFiles', {nodeId, files});
  await click(page, '#exchange-submit');
  await click(page, '#exchange-list summary', 'Participant access for this request');
  await ready(page, 'Boolean(document.querySelector("#exchange-list input[type=email]")) && !busy', 'named invitation controls');
  await fill(page, {'#exchange-list input[type=email]':contributor});
  for (const [label, value] of [['Brief to disclose',requestBrief], ['Return conditions to disclose',terms]]) {
    assert(await page.eval('(() => { const label = Array.from(document.querySelectorAll("#exchange-list label"))' +
      '.find(el => el.textContent.startsWith(' + JSON.stringify(label) + ')); const field = label?.querySelector("textarea");' +
      'if (!field?.checkVisibility() || field.disabled) return false; field.value = ' + JSON.stringify(value) +
      '; field.dispatchEvent(new Event("input", {bubbles:true})); return true; })()'));
  }
  const selections = await page.eval('Array.from(document.querySelectorAll("#exchange-list input[type=checkbox]"), box =>' +
    '({name:box.closest("label").textContent.split(" · ")[0], checked:box.checked}))');
  assert.deepEqual(selections, [{name:'notice.txt',checked:false},{name:'private-costs.txt',checked:false}],
    'beta invitation begins with no selected files');
  await page.eval('Array.from(document.querySelectorAll("#exchange-list label")).find(l => l.textContent.startsWith("notice.txt")).click()');
  await click(page, '#exchange-list button', 'Create participant link');
  await ready(page, 'Array.from(document.querySelectorAll("#exchange-list a")).some(a => a.pathname.startsWith("/participate/")) && !busy', 'issued grant');
  return page.eval('Array.from(document.querySelectorAll("#exchange-list a")).find(a => a.pathname.startsWith("/participate/")).href');
}

async function readParticipantFile(page, selector, expected) {
  await click(page, selector + ' button', 'Read notice.txt');
  await ready(page, 'Array.from(document.querySelectorAll(' + JSON.stringify(selector + ' pre') +
    ')).some(el => el.textContent === ' + JSON.stringify(expected) + ')', 'exact bytes in ' + selector);
}

async function archiveControl(page, selector) {
  await click(page,selector);
  await ready(page,'document.activeElement?.matches(".lifecycle-dialog button:first-of-type")','cancel focused first');
  await click(page,'#archive-confirm');
  await ready(page,'!busy && !document.querySelector(".lifecycle-dialog[open]")','archive outcome');
}

async function checkArchiveAndStorage(page, db, name) {
  const openMenu=async()=>{
    if (!await page.eval('document.querySelector("#work-navigation").open')) await click(page,'#work-navigation > summary');
  };
  await openMenu();
  await click(page,'#new-work');
  await fill(page,{'#goal':'Check a second source.','#criteria':'Keep an attributed copy.'});
  await click(page,'#save');
  await ready(page,'!busy && accountUsage.works.used===1 && saved.revision===1','one additional work across two projects');
  const extraURL=await page.eval('location.href');
  const initial=await page.eval('initialWork'), extra=await page.eval('saved.work_id');
  // A reversible, explicit owner preference must leave both history and
  // the original project's work allocation alone.
  const selectPlan=async()=>{
    await click(page,'#set-continuing-plan');
    await ready(page,'!busy && document.querySelector("#continue-project[aria-current=true]") && '+
      '!document.querySelector("#set-continuing-plan").checkVisibility()','continuing plan confirmed');
    assert(await page.eval('accountUsage.works.used===1 && saved.revision===1'));
    assert.equal(await page.eval('initialWork'),initial);
  };
  await selectPlan();
  await click(page,'#change-project');
  await click(page,'#projects li > a:first-child',name);
  await ready(page,'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision") && '+
    '!busy && saved.work_id==='+JSON.stringify(extra),'project opens on selected additional work');
  await openMenu();
  await click(page,'[data-work-id="'+initial+'"]');
  await ready(page,'!busy && saved?.work_id===initialWork','exempt original work');
  await selectPlan();
  await openMenu();
  await click(page,'[data-work-id="'+extra+'"]');
  await ready(page,'!busy && saved?.work_id==='+JSON.stringify(extra),'return to additional work');
  const goal='Keep the revised source and the original.';
  await fill(page,{'#goal':goal});
  const {root:doc}=await page.send('DOM.getDocument');
  const {nodeId}=await page.send('DOM.querySelector',{nodeId:doc.nodeId,selector:'#work-files'});
  const source=path.join(root,'source.txt');
  await writeFile(source,'Time confirmation pending.');
  await page.send('DOM.setFileInputFiles',{nodeId,files:[source]});
  await ready(page,'!busy && selectedFiles.length===1','newly selected file');
  const draft=await page.eval('selectedFiles');
  await click(page,'#set-continuing-plan');
  assert(await page.eval('dirty && document.querySelector("#status.read-error") && '+
    'document.querySelector("meta[name=continuation-work]").content===initialWork'));
  assert.deepEqual(await page.eval('selectedFiles'),draft);
  // Change only the policy of this disposable, single-author fixture after
  // the tab has started a save draft. Restore that exact policy afterwards.
  const profile=await db.prepare('SELECT profile, storage_bytes, reserve_bytes, bytes_used FROM web_planning_beta_usage').first();
  const setLimit=bytes=>db.prepare('UPDATE web_planning_beta_policy SET storage_bytes=? WHERE profile=?').bind(bytes,profile.profile).run();
  await setLimit(profile.bytes_used+profile.reserve_bytes);
  try {
    await click(page,'#save');
    await ready(page,'!busy && document.querySelector("#status.read-error") && accountUsage.storage.remaining===0','ordinary save refused');
    assert(await page.eval('saved.revision===1 && !pending && dirty && !document.querySelector("#edit-fields").disabled'));
    assert.equal(await page.eval('document.querySelector("#goal").value'),goal);
    assert.deepEqual(await page.eval('selectedFiles'),draft);
  } finally { await setLimit(profile.storage_bytes); }
  await click(page,'#save');
  await ready(page,'!busy && saved.revision===2 && accountUsage.storage.remaining>0','retained draft can be saved');
  // A later authorized edit can change the server while the confirmation
  // is open. Reading the newer listing must not silently retarget the dialog.
  await click(page,'#work-archive');
  const newer=await page.eval(`(async()=>{
    const material=draft();material.definition.goal='The source needs another check.';
    const {ticket}=await api('/api/work/'+work+'/ticket',{expected:binding(saved),...material});
    return (await api('/api/work/'+work+'/save',{ticket,...material})).saved.fingerprint;
  })()`);
  await click(page,'#archive-confirm');
  await ready(page,'!busy && document.querySelector("#status.read-error") && saved.revision===2','stale archive refused');
  await openMenu();
  await click(page,'#refresh-list');
  await archiveControl(page,'#work-archive');
  assert(await page.eval('saved.revision===2 && !readOnlyWork() && document.querySelector("#status.read-error")'));
  await click(page,'#refresh-work');
  await ready(page,'!busy && saved.revision===3','newer revision explicitly opened');
  assert.equal(await page.eval('saved.fingerprint'),newer);
  const before=await page.eval('({basis:saved.fingerprint,bytes:accountUsage.storage.used})');
  await archiveControl(page,'#work-archive');
  assert(await page.eval('accountUsage.works.used===0 && !document.querySelector("#save").checkVisibility()'));
  assert.match(await readText(page,'[data-owner-resume]'),/owner/i);
  await click(page,'#saved-context');
  await ready(page,'!busy && document.querySelector("#context-view [data-file-url]")','archived file remains accessible');
  assert.equal(await page.eval('document.querySelector("#context-view [data-fingerprint]").dataset.fingerprint'),before.basis);
  await click(page,'[data-jump="history-tools"]');
  assert(await page.eval('document.querySelector("#export").checkVisibility()'));
  await click(page,'#change-project');
  await fill(page,{'#project-query':name.toLowerCase()});
  await click(page,'#find-projects');
  await ready(page,'document.querySelectorAll("#projects > li").length===1','filter by project name');
  await archiveControl(page,'#projects .archive-project');
  await fill(page,{'#project-state':'archived'});
  await ready(page,'document.querySelector("#projects .archive-label") && filter.state==="archived"','archived project available');
  await archiveControl(page,'#projects .archive-project');
  assert.equal(await page.eval('document.querySelectorAll("#projects > li").length'),0);
  await page.send('Page.navigate',{url:extraURL});
  await ready(page,'document.querySelector("#work-archive")?.checkVisibility() && !busy','deep link to individually archived work');
  assert(await page.eval('accountUsage.projects.used===2 && accountUsage.works.used===0 && !document.querySelector("#save").checkVisibility()'));
  await archiveControl(page,'#work-archive');
  assert(await page.eval('accountUsage.works.used===1 && document.querySelector("#save").checkVisibility()'));
  assert.deepEqual(await page.eval('({basis:saved.fingerprint,bytes:accountUsage.storage.used})'),before);
  await click(page,'#continue-project');
  await ready(page,'!busy && saved.work_id===initialWork','original plan independent of latest activity');
  console.log('storage refusal preserved selected files and edits, independent archive states retained the exact revision');
}

async function checkPublicPage(owner, server, privateName, privateGoal) {
  async function anonymousProjects() {
    const response = await server.mf.dispatchFetch(origin + '/public-projects.json');
    assert.equal(response.status, 200);
    return (await response.json()).projects;
  }
  // The deferred listing script restores the return fragment on the back
  // link and the form actions. A visible server form can precede that script.
  await ready(owner, 'document.readyState==="complete" && document.querySelector("#listing-editor")?.checkVisibility()', 'owner listing after creation');
  assert.equal(await owner.eval('document.querySelector("#listing-editor").getAttribute("action").split("#")[1]'), 'template=news-watch');
  assert.deepEqual(await owner.eval('[document.querySelector("#listing-name").value,document.querySelector("#listing-purpose").value]'), ['', '']);
  assert.deepEqual(await anonymousProjects(), [], 'creation alone lists nothing');
  const name = 'Open meeting review', purpose = 'Share selected calendar findings.';
  await fill(owner, {'#listing-name':name, '#listing-purpose':purpose});
  await click(owner, '#listing-editor button[value=preview]');
  await ready(owner, 'document.readyState==="complete" && document.querySelector("#listing-preview")?.checkVisibility()', 'private visitor preview');
  assert.equal(await owner.eval('document.querySelector("#listing-back").hash'), '#template=news-watch');
  assert.deepEqual(await anonymousProjects(), [], 'preview is private');
  await click(owner, '#listing-editor button[value=save]');
  await ready(owner, 'document.readyState==="complete" && Boolean(document.querySelector(".listing-address"))', 'published public address');
  const projects = await anonymousProjects();
  assert.deepEqual(projects.map(item=>item.name), [name]);
  const detail = await server.mf.dispatchFetch(origin + projects[0].project_json_url);
  assert.equal(detail.status, 200);
  assert.equal(detail.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  const page = await detail.json();
  assert.equal(page.purpose, purpose);
  assert.deepEqual(page.history, []);
  assert.deepEqual(page.resources, []);
  for (const text of [privateName,privateGoal,'Research coordinator','The meeting time needs checking.',excluded])
    assert(!JSON.stringify([projects,page]).includes(text), 'only selected material is visible');
  await click(owner, '#listing-management details > summary', 'Withdraw from the directory');
  await click(owner, '#listing-management button', 'Withdraw listing');
  await ready(owner, 'document.readyState==="complete" && Boolean(document.querySelector("#listing-editor")) && !document.querySelector(".listing-address")', 'withdrawn');
  assert.deepEqual(await anonymousProjects(), []);
  await click(owner, '#listing-back');
  await ready(owner, 'document.querySelector("#news-watch-dialog")?.open', 'return to the chosen template');
  await click(owner, '#news-watch-close');
}

async function checkSecondProject(owner, recipient, server, primaryURL) {
  await ready(owner,'document.querySelector("#project-creation summary")?.checkVisibility()','member can create another project');
  if (!await owner.eval('document.querySelector("#project-creation").open')) await click(owner,'#project-creation summary');
  const secondName = 'Research updates', secondGoal = 'Verify the research meeting time.';
  await click(owner, '#project-public');
  await click(owner, '#project-templates > summary');
  await fill(owner, {'#project-template':'news-watch'});
  await fill(owner,{'#project-name':secondName,'#project-purpose':secondGoal,'#project-judgment':'The meeting time needs checking.',
    '#project-source':'Research coordinator','#project-unfinished':'Time confirmation','#project-next':'Request the corrected time.'});
  await click(owner,'#project-submit');
  await checkPublicPage(owner,server,secondName,secondGoal);
  const secondURL = await owner.eval('location.href');
  assert.notEqual(secondURL,primaryURL);
  // Opening the plan after template setup adds a work fragment to the project URL.
  await click(owner, '#continue-project');
  await ready(owner,'document.querySelector("#saved-label")?.textContent.startsWith("Saved revision 1 ")','second project first work saved');
  assert.equal(await owner.eval('document.querySelector("#goal").value'),secondGoal);
  await checkArchiveAndStorage(owner,server.db,secondName);
  const secondNotice = 'Research meeting at 13:00. Confirmation pending.\r\n';
  const secondBrief = 'Confirm the research meeting time.';
  const secondLink = await inviteToReviewNotice(owner,secondNotice,secondBrief);
  await archiveControl(owner,'#work-archive');
  assert(await owner.eval('document.querySelector("#status.read-error") && document.querySelector("#save").checkVisibility() && accountUsage.grants.used===2'));
  await recipient.send('Page.navigate',{url:secondLink});
  await ready(recipient,'document.querySelector("#main")?.innerText.includes(' + JSON.stringify(secondBrief) + ')','second-project invitation opens for its recipient');
  await readParticipantFile(recipient,'#files',secondNotice);
  const disclosed = await readText(recipient,'main');
  assert(disclosed.includes(secondBrief));
  assert(!disclosed.includes(brief) && !disclosed.includes('private-costs.txt'));

  await click(owner,'#change-project');
  await ready(owner,'document.querySelectorAll("#projects li").length === 2','both member projects listed');
  assert(!await owner.eval('document.querySelector("#project-creation").hidden'),'creation remains available after second project');
  const links = await owner.eval('Object.fromEntries(Array.from(document.querySelectorAll("#projects li > a:first-child"), a => [a.textContent,a.href]))');
  assert.deepEqual(links,{'Workshop desk':primaryURL,[secondName]:secondURL});
  await click(owner,'#projects a','Workshop desk');
  await ready(owner,'document.querySelector("#goal")?.value === ' + JSON.stringify(goal),'original project opens with its own work');
  assert(!(await readText(owner,'#work-list')).includes(secondGoal));
  await click(owner,'#change-project');
  await ready(owner,'document.querySelectorAll("#projects li").length === 2','both projects remain available to the owner');
  return {name:secondName,url:secondURL};
}

async function submitWithLostAcknowledgement(page, link, chooseLanguage) {
  await readParticipantFile(page, '#files', original);
  const permitted = await readText(page, '#main');
  assert(permitted.includes(brief));
  assert((await readText(page, '#conditions')).includes(terms));
  assert(!permitted.includes('private-costs.txt') && !permitted.includes(excluded) && !permitted.includes(goal));
  assert.equal(await page.eval('Boolean(document.querySelector("#load-projects")?.checkVisibility())'), false);
  // Use a translated control on a real grant. The caption may change, but
  // filenames, selected evidence, unsent edits and the submitted bytes cannot.
  await chooseLanguage('ko', page);
  assert.equal(await readText(page, '#main h1'), translate('ko','participate.contributeToThisRequest'));
  assert.equal(await readText(page, '#brief'), brief);
  assert((await readText(page, '#conditions')).includes(terms));
  await click(page, '#files button', translate('ko','participate.editFile',{file:'notice.txt'}));
  // The file reader enables the editor before it focuses the first field on
  // the next frame. Wait for that handoff before entering the draft.
  await ready(page, 'document.activeElement?.id === "find" && !busy', 'focused participant editor');
  await fill(page, {'#find':'Entrance pending.', '#replacement':'Use entrance E2.', '#message':'Replaced the entrance line.', '#next':proposed});

  const draft = '["find","replacement","message","next"].map(id=>document.getElementById(id).value)';
  const before = await page.eval(draft);
  await chooseLanguage('ar', page);
  assert.equal(await readText(page,'#send'), translate('ar','participate.sendReturn'));
  assert.deepEqual(await page.eval(draft), before);
  assert.equal(await page.eval('document.querySelector("#files pre").textContent'), original);
  const saveURL = link.replace('/participate/', '/api/participation/') + '/save';
  let saves = 0, resolutions = 0;
  page.handlers.push(({method,params}) => {
    if (method !== 'Network.requestWillBeSent') return;
    if (params.request.url === saveURL) saves++;
    if (params.request.url === saveURL.replace(/save$/, 'resolve')) resolutions++;
  });
  await page.send('Fetch.enable', {patterns:[{urlPattern:saveURL, requestStage:'Response'}]});
  const interrupted = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no committed return response to interrupt')), 12000);
    const listener = ({method,params}) => {
      if (method !== 'Fetch.requestPaused' || params.request.url !== saveURL) return;
      page.handlers.splice(page.handlers.indexOf(listener), 1);
      clearTimeout(timer);
      if (params.responseStatusCode !== 200) { reject(new Error('return status ' + params.responseStatusCode)); return; }
      page.send('Fetch.failRequest', {requestId:params.requestId, errorReason:'ConnectionReset'}).then(resolve,reject);
    };
    page.handlers.push(listener);
  });
  await Promise.all([interrupted, click(page, '#send')]);
  await ready(page, 'document.querySelector("#recovery")?.checkVisibility() && !busy', 'pending return after real committed response was lost');
  const returnKey = await page.eval('document.getElementById("pending-choice").value');
  assert.ok(returnKey, 'the disconnected participant can keep the original return key');
  await page.send('Fetch.disable');
  await page.send('Page.navigate', {url:link});
  await ready(page, 'document.querySelector("#returned")?.innerText.includes("Replaced the entrance line.") && !busy && !pending', 'saved return reconciliation after navigation');
  assert.deepEqual({saves,resolutions}, {saves:1,resolutions:1});
  await ready(page, 'document.documentElement.lang === "ar"', 'language after reconciling submission');
  await chooseLanguage('en', page);
  await readParticipantFile(page, '#returned', corrected);
  return returnKey;
}

async function decide(page, projectURL) {
  await page.send('Page.navigate', {url:projectURL});
  await click(page, '#exchange-list button', 'Inspect return and decide');
  await ready(page, 'document.querySelector("#return-inspector")?.checkVisibility() && !busy', 'returned file inspection');
  assert((await readText(page, '#return-basis')).includes(digest(corrected)));
  assert.equal(await page.eval('document.querySelector("#return-basis .fold-flow")?.dataset.step'), 'gap');
  await fill(page, {'#return-name':'verified-notice.txt', '#return-reason':privateReason, '#return-next':'Schedule the notice.'});
  await click(page, '#return-share');
  await fill(page, {'#return-public-reason':publicFeedback, '#return-public-next':publicNext});
  await click(page, '#return-prepare');
  await click(page, '#return-commit');
  await ready(page, 'document.querySelector("#return-status")?.innerText.includes("Saved unchanged") && !busy', 'deliberate adoption and feedback save');
  assert.match(await page.eval('document.querySelector("#status").textContent'), /revision 4\b/,
    'the live region follows the refreshed decision, not the earlier reopened revision');
}

async function followProjectRecovery(page, destination) {
  await page.send('Page.bringToFront');
  await ready(page, 'document.activeElement?.matches("#project-entry h1")', 'focus on the access recovery heading');
  assert.equal(await page.eval('Boolean(document.querySelector("#projects, #project-create, #shared-work"))'), false);
  async function press(key, code) {
    for (const type of ['keyDown','keyUp']) {
      await page.send('Input.dispatchKeyEvent', {type, key, code:key, windowsVirtualKeyCode:code});
    }
  }
  await press('Tab', 9);
  assert.equal(await page.eval('document.activeElement?.matches("#project-entry a") && document.activeElement.getAttribute("href")'), destination);
  await press('Enter', 13);
}

async function checkSignInRecovery(page, origin, projectURL, provider) {
  const cancelled = new URL('/auth/callback?error=access_denied', origin).href;
  const showFailure = () => page.send('Page.navigate', {url:cancelled});
  const projectVisible = 'document.querySelector("#projects a")?.href === ' + JSON.stringify(projectURL);
  const before = provider.codeExchangeCount;

  await showFailure();
  await click(page, '#sign-in-help summary');
  const feedback = await page.eval(`(() => {
    const link = document.querySelector('#sign-in-help a');
    return {visible:link.checkVisibility(), href:link.href, privateReferrer:link.relList.contains('noreferrer')};
  })()`);
  assert.deepEqual(feedback, {
    visible:true, href:'https://github.com/hynk-studio/augnes/issues', privateReferrer:true,
  }, 'sign-in help opens locally and its public report link omits the callback referrer');
  await click(page, 'main a[href="/"]');
  await ready(page, projectVisible, 'existing session opens its own project from the recovery link');
  const referrer = await page.eval('document.referrer');
  assert(referrer === '' || referrer === origin + '/', 'the home link must omit the callback path and query');

  await page.send('Network.deleteCookies', {name:'__Host-augnes-recipient', url:origin + '/'});
  await click(page, '#projects-refresh');
  await followProjectRecovery(page, '/projects');
  await ready(page, 'location.pathname === "/projects" && Boolean(document.querySelector(\'form[action="/auth/login?next=%2Fprojects"]\'))',
    'the signed-out requester can sign in and return to the project list');
  await showFailure();
  await click(page, 'main a[href="/"]');
  await ready(page, 'location.pathname === "/" && Boolean(document.querySelector(\'form[action="/auth/login"]\'))',
    'home requires sign-in when the session is gone');
  assert(await page.eval('document.querySelector("#sign-in-help summary")?.checkVisibility()'),
    'a signed-out visitor can open help before trying to sign in');
  assert.equal(provider.codeExchangeCount, before, 'checking home must not exchange a code');

  await showFailure();
  await click(page, 'main form[method="post"][action="/auth/login"] button', 'Start a new sign-in');
  await click(page, '#verified');
  await ready(page, projectVisible, 'new sign-in from the failure screen restores the verified requester home');
  assert.equal(provider.codeExchangeCount, before + 1);
}

const port = await availablePort(), origin = 'https://127.0.0.1:' + port;
const provider = fixtureProvider();
let server, browser;
try {
  const artifact = path.join(root, 'public-beta-artifact');
  await buildCloudflarePlanning(artifact, {recipient:true});
  const config = JSON.parse(await readFile(path.join(artifact,'wrangler.json'), 'utf8'));
  server = await startLocal({root:path.join(root,'public-beta-d1'), port, direct:true, seedMapping:false, access:null,
    code:await readFile(path.join(artifact,'worker.js'),'utf8'), runtimeConfig:config, migrationsFolder:path.join(artifact,'migrations'),
    bindings:{PROJECT_ENTRY_MODE:'admitted-private-v1', PROJECT_ADMITTED_EMAILS:'[]', PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',
      PARTICIPATION_MODE:'verified-recipient-v1', PUBLIC_BETA_MODE:'capped-email-v1', BETA_ENROLLMENT:'open', BETA_AUTHOR_LIMIT:'1',
      PUBLIC_PROJECT_DIRECTORY_MODE:'owner-listed-v1',
      PUBLIC_RECIPIENT_ORIGIN:origin, WORKOS_CLIENT_ID:fixtureClientId, WORKOS_ISSUER:fixtureIssuer, WORKOS_COOKIE_PASSWORD:randomUUID()+randomUUID()}});
  await server.setOptions({outboundService:request => provider.fetch(request)});
  browser = await startBetaBrowser(root, origin, provider, {participantTools});
  // Choose a language before the fixture identity round trip. The same
  // browser must return to the requested URL without enrolling on sign-in.
  const entry = await browser.publicPage();
  const destination = origin + '/projects';
  await entry.send('Page.navigate', {url: destination});
  async function chooseLanguage(tag, page = entry) {
    await ready(page, 'document.querySelector(".language-trigger:not([hidden])")', 'language menu');
    if (await page.eval('document.querySelector(".header-toggle")?.checkVisibility() && Boolean(document.querySelector("#header-options:not(:popover-open) .language-trigger"))')) {
      await click(page, '.header-toggle');
      await ready(page, 'document.querySelector("#header-options:popover-open .language-trigger")', 'language in open settings');
    }
    await click(page, '.language-trigger');
    await click(page, '#intro-language [data-locale="' + tag + '"]');
    await ready(page, 'document.documentElement.lang === "' + tag + '" && !document.querySelector("#intro-language:popover-open")', 'language ' + tag);
    if (await page.eval('Boolean(document.querySelector("#header-options:popover-open"))')) await click(page, '.header-toggle');
  }
  await chooseLanguage('ko');
  assert.equal(await entry.eval('document.querySelector("main form").getAttribute("action")'), '/auth/login?next=%2Fprojects');
  const owner = await browser.signIn(author, destination, entry, translate('ko','account.email'));
  await ready(owner, 'document.documentElement.lang === "ko" && document.querySelector("#beta-join")', 'join remains optional after sign-in');
  assert.equal(await readText(owner,'#beta-join'), translate('ko','account.join'));
  const joinForm = 'Array.from(new FormData(document.querySelector("#beta-enroll")))';
  const before = await owner.eval(joinForm);
  await chooseLanguage('en');
  assert.deepEqual(await owner.eval(joinForm), before);
  const {projectURL, link, citationURL} = await createRequest(owner, chooseLanguage);
  assert.match(link.slice(origin.length), /^\/participate\/[0-9a-f-]{36}$/);
  assert.equal(new URL(link).origin, origin);
  const b = await browser.signIn(contributor, link);
  const returnKey = await submitWithLostAcknowledgement(b, link, chooseLanguage);
  await decide(owner, projectURL);

  const aFresh = await browser.signIn(author, citationURL);
  await ready(aFresh, 'document.querySelector("#work-record .record-binding a")?.href === ' +
    JSON.stringify(citationURL) + ' && !busy', 'sign-in reopens the exact historical source note');
  assert.match(await readText(aFresh, '#work-record'), /Cited revision 1 · Current work is revision 4/);
  const wrong = citationURL.replace(/&fingerprint=sha256:[a-f0-9]{64}/, '&fingerprint=' + digest('another revision'));
  await aFresh.eval('location.hash = ' + JSON.stringify(new URL(wrong).hash));
  await ready(aFresh, 'document.querySelector("#work-record")?.innerText.includes("cited note is unavailable") && !busy',
    'a mismatched citation cannot select a different note');
  assert(!await aFresh.eval('Boolean(document.querySelector("#work-record .record-binding"))'));
  await aFresh.eval('location.hash = ' + JSON.stringify(new URL(citationURL).hash.split('&')[0]));
  await ready(aFresh, 'Boolean(document.querySelector("#work-record .record-resume")) && !busy', 'current work remains available');
  await click(aFresh, '#exchange-list button', 'Inspect return and decide');
  await ready(aFresh, 'document.querySelector("#return-decisions")?.innerText.includes("verified-notice.txt") && !busy', 'fresh owner sees adopted file');
  assert((await readText(aFresh, '#return-decisions')).includes(privateReason));
  assert.equal(await aFresh.eval('document.querySelector("#return-decisions [data-latest-original-work-decision=true]")?.dataset.returnDecision'),'unchanged');
  await click(aFresh, '#change-project');
  await ready(aFresh,'Boolean(document.querySelector("#projects a"))','existing beta project at the requester home');
  assert.equal(await aFresh.eval('document.querySelector("#projects a").href'),projectURL);
  assert(!await aFresh.eval('document.querySelector("#project-creation").hidden'));
  const bFresh = await browser.signIn(contributor, origin + '/');
  const received = '#file-requests a[href=' + JSON.stringify(new URL(link).pathname) + ']';
  await click(bFresh, received, brief);
  await ready(bFresh, 'document.querySelector("#feedback")?.innerText.includes(' + JSON.stringify(publicFeedback) + ') && !busy', 'fresh recipient sees deliberately shared feedback');
  const feedback = await readText(bFresh, '#feedback');
  assert(feedback.includes('unchanged') && feedback.includes(publicNext));
  assert.equal(await bFresh.eval('document.querySelector("#feedback [data-latest-shared-feedback=true]")?.dataset.fileIndex'),'0');
  assert((await readText(bFresh, '#feedback strong')).includes('shared with you'));
  assert(!(await readText(bFresh, 'body')).includes(privateReason));
  assert((await readText(bFresh, '#returned')).includes(proposed));
  const located = await bFresh.eval("json('/return-status', {request_key:" + JSON.stringify(returnKey) + "})");
  await readParticipantFile(bFresh, '#files', original);
  await readParticipantFile(bFresh, '#returned', corrected);

  const c = await browser.signIn(visitor, origin + '/');
  assert(!await c.eval('Boolean(document.querySelector("#file-requests a") || document.querySelector("#project-create"))'));
  const unrelated = await c.eval('fetch(' + JSON.stringify(link) + ').then(async response => ({status:response.status, body:await response.text()}))');
  assert.equal(unrelated.status, 403);
  assert(!unrelated.body.includes(brief) && !unrelated.body.includes('notice.txt'));

  const {results} = await server.db.prepare('SELECT envelope FROM web_planning_revision ORDER BY revision').all();
  const history = results.map(r => JSON.parse(r.envelope));
  assert.equal(history.length, 4, 'one initial project work, one request, one return and one decision');
  const [initial, request, returned, adopted] = history;
  assert.deepEqual(history.map(r => r.work_id), Array(4).fill(initial.work_id));
  assert.equal(request.exchange.kind, 'request');
  assert.equal(returned.exchange.kind, 'return');
  assert.equal(returned.exchange.basis.fingerprint, request.fingerprint);
  assert.equal(returned.exchange.contributor.grant_id, new URL(link).pathname.split('/').pop());
  assert.equal(returned.exchange.contributor.principal_ref, digest(contributor));
  assert.equal(returned.exchange.contributor.authentication,'verified_ingress_email');
  assert.equal(request.exchange.artifacts[0].file.digest, digest(original));
  assert.equal(returned.exchange.artifacts[0].file.digest, digest(corrected));
  assert.deepEqual(located, {
    outcome:'saved', work_id:returned.work_id, request_key:returnKey,
    ref:{work_id:returned.work_id, revision:returned.revision, fingerprint:returned.fingerprint},
    artifacts:[{name:'notice.txt', bytes:Buffer.byteLength(corrected), digest:digest(corrected), media_type:returned.exchange.artifacts[0].media_type}],
  }, 'fresh permitted login locates the lost response using only its key');
  assert.equal(adopted.return_use.output.digest, digest(corrected));
  assert.equal(adopted.return_use.returned.fingerprint, returned.fingerprint);
  const projectRefusals = [];
  aFresh.handlers.push(({method,params}) => {
    if (method !== 'Network.responseReceived') return;
    const {url,status} = params.response;
    if ([401,403].includes(status) && [origin+'/api/projects',origin+'/api/project/continuation'].includes(url)) {
      projectRefusals.push([new URL(url).pathname, status]);
    }
  });
  await checkSignInRecovery(aFresh, origin, projectURL, provider);
  assert.deepEqual(Object.fromEntries(browser.actors), {[author]:3,[contributor]:2,[visitor]:1});
  if (participantTools) await checkNativeParticipantTools({bFresh,b,c,server,link,browser,contributor,returnKey,original,corrected,brief,terms,publicFeedback,privateReason});
  else if (!await bFresh.eval('Boolean(document.modelContext?.registerTool)')) {
    assert(await bFresh.eval('document.getElementById("participant-tools").hidden'));
  }
  const second = !participantTools && await checkSecondProject(aFresh,bFresh,server,projectURL);
  // Remove only the fixture membership after its final use. The browser session is still valid.
  const removed = await server.db.prepare('DELETE FROM web_planning_beta_author WHERE workspace_id=? AND project_id=? RETURNING principal_hash')
    .bind(server.env.WORKSPACE_ID, new URL(projectURL).searchParams.get('project')).first();
  assert.equal(removed?.principal_hash,digest(author));
  const exchanges = provider.codeExchangeCount;
  await click(aFresh, '#projects summary', 'Preview saved plan');
  await followProjectRecovery(aFresh, '/');
  await ready(aFresh, 'location.pathname === "/" && Boolean(document.querySelector("#shared-work"))', 'current account reaches its permitted work');
  assert.equal(await aFresh.eval('Boolean(document.querySelector("#projects, #project-create, form[action*=login]"))'), false);
  assert(!(await readText(aFresh, 'main')).includes('Workshop desk'));
  if (second) {
    assert(!(await readText(aFresh,'main')).includes(second.name));
    for (const url of [projectURL,second.url]) {
      assert.equal(await aFresh.eval('fetch(' + JSON.stringify(url) + ').then(response=>response.status)'),403);
    }
  }
  assert.equal(provider.codeExchangeCount, exchanges);
  assert.deepEqual(projectRefusals, [['/api/projects',401],['/api/project/continuation',403]]);
  console.log('project recovery: keyboard reached email sign-in after session loss and available work after membership removal');
  console.log(JSON.stringify({public_beta_browser:{fresh_verified_sessions:6, accounts:3, private_projects:second?2:1, requests:second?2:1, attributed_returns:1,
    saved_dispositions:1, lost_save_resolutions:1, fresh_key_lookups:1, original_bytes:Buffer.byteLength(original), returned_bytes:Buffer.byteLength(corrected),
    browser:browser.version, hosted_acceptance:false}}));
} finally {
  try { if (browser) await browser.close(); }
  finally { if (server) await server.close(); }
}
