import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {buildCloudflarePlanning} from './build-web-planning.mjs';
import {availablePort,startLocal} from './web-planning-local-runtime.mjs';
import {fixtureClientId,fixtureIssuer,fixtureProvider} from './web-planning-recipient-signin-checks.mjs';
import {click,fill,ready,readText,startBetaBrowser,wait} from './web-planning-beta-browser-fixture.mjs';
import {downloadBrowserFiles} from './web-planning-cdp.mjs';

async function choose(page,selector,file) {
  const {root} = await page.send('DOM.getDocument');
  const {nodeId} = await page.send('DOM.querySelector',{nodeId:root.nodeId,selector});
  await page.send('DOM.setFileInputFiles',{nodeId,files:[file]});
}

// A real recipient Worker, an isolated D1 and a simulated email provider.
// No personal credentials, model, external service or published project.
test('carry one checked Palmer handoff from home through a private revision and back', {timeout:90000}, async t => {
  const root = await mkdtemp(path.join(tmpdir(),'palmer-continuity-'));
  const cleanup = [() => rm(root,{recursive:true,force:true})];
  t.after(async () => {
    const errors = [];
    for(const close of cleanup.reverse())try{await close();}catch(error){errors.push(error);}
    if(errors.length)throw new AggregateError(errors,'continuity test cleanup failed');
  });
  const port = await availablePort(), origin = 'https://127.0.0.1:'+port;
  const email = 'palmer-owner@example.test', provider = fixtureProvider();
  const bundle = path.join(root,'bundle');
  await buildCloudflarePlanning(bundle,{recipient:true});
  const code = await readFile(path.join(bundle,'worker.js'),'utf8');
  const server = await startLocal({root:path.join(root,'app'),port,code,bindings:{
    APP_ORIGIN:origin,PUBLIC_RECIPIENT_ORIGIN:origin,PROJECT_ENTRY_MODE:'admitted-private-v1',
    PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',PARTICIPATION_MODE:'verified-recipient-v1',
    PUBLIC_BETA_MODE:'capped-email-v1',BETA_ENROLLMENT:'open',BETA_AUTHOR_LIMIT:'10',
    PUBLIC_PROJECT_DIRECTORY_MODE:'owner-listed-v1',PROJECT_ADMITTED_EMAILS:'[]',
    WORKOS_CLIENT_ID:fixtureClientId,WORKOS_ISSUER:fixtureIssuer,WORKOS_COOKIE_PASSWORD:randomUUID()+randomUUID(),
  }});
  cleanup.push(()=>server.close());
  await server.setOptions({https:true,outboundService:req=>provider.fetch(req)});
  async function profile(name) {
    const dir = path.join(root,name);
    await mkdir(dir);
    const browser = await startBetaBrowser(dir,origin,provider);
    cleanup.push(()=>browser.close());
    return browser;
  }
  const filename = 'palmer-followup-species-pairs.json';
  async function download(page,selector,folder) {
    const dir = path.join(root,folder);
    await mkdir(dir);
    await downloadBrowserFiles(page,dir,[filename],wait,()=>click(page,selector),filename);
    return path.join(dir,filename);
  }
  const first = await profile('first');
  const page = await first.publicPage();
  await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await page.send('Page.navigate',{url:origin+'/'});
  await ready(page,'document.querySelector(".intro-review")?.checkVisibility()','home shortcut');
  assert.deepEqual(await page.eval('Array.from(document.querySelectorAll(".intro-roles a"), el => el.getAttribute("href"))'),[
    '/research/palmer-penguins#model-connections','#agents','/research/palmer-penguins#review-study',
  ]);
  await page.eval('document.querySelector(".intro-review").focus()');
  await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await click(page,'#successor-example');
  await click(page,'#successor-local');
  await ready(page,'document.querySelector("#successor-result").checkVisibility()','example checked');
  assert.match(await readText(page,'#successor-finding'),/\+214\.45/);
  assert(await page.eval(`(()=>{
    const box=document.querySelector('#successor');
    box.scrollTop=box.scrollHeight;
    const prior=document.querySelector('#successor-claims').getBoundingClientRect();
    const counter=document.querySelector('#successor-rows [data-counterexample]').getBoundingClientRect();
    const bounds=box.getBoundingClientRect();
    return prior.right<counter.left && prior.top>=bounds.top && counter.bottom<=bounds.bottom &&
      prior.bottom<=bounds.bottom && counter.top>=bounds.top;
  })()`));
  await click(page,'#successor-plot > summary');
  assert.equal(await page.eval('document.querySelectorAll("#successor-plot circle").length'),333);
  await click(page,'#successor-plot [data-sample=without-gentoo]');
  assert.match(await readText(page,'#successor-sample-live'),/214 birds .*\+214\.45/);
  assert.equal(await page.eval('document.querySelectorAll("#successor-plot circle").length'),214);
  assert(await page.eval('!document.querySelector("#successor-choose").checked && document.querySelector("#successor-download").disabled'));
  await click(page,'#successor-plot > summary');
  await click(page,'#successor-choose');
  const file = await download(page,'#successor-download','first-download');
  const raw = await readFile(file), record = JSON.parse(raw);
  assert.equal(record.original.claims.length,2);
  assert.equal(record.original.reviewer,null);
  assert.equal(record.decision.rows.length,3);
  assert.equal(record.reviewer,null);
  await click(page,'#successor-reopen');
  assert(await page.eval('document.activeElement.matches("#review-file > summary") && document.querySelector("#review-saved").hidden'));
  await choose(page,'#review-file-input',file);
  await click(page,'#successor-file');
  await ready(page,'document.querySelector("#successor-plot [data-sample=recorded-sex]")?.getAttribute("aria-pressed")==="true"','recomputed plot');
  await click(page,'#successor-project');
  assert(await page.eval('document.activeElement.matches("#review-project > summary") && document.querySelector("#review-project").open'));
  await click(page,'#review-project a[href="/projects"]');
  await first.signIn(email,origin+'/projects',page);
  await click(page,'#beta-enroll button');
  await ready(page,'document.querySelector("#project-creation")?.open || document.querySelector("#start-project")?.checkVisibility()','project list');
  if(!await page.eval('document.querySelector("#project-creation").open'))await click(page,'#start-project');
  await fill(page,{'#project-name':'Palmer notes','#project-purpose':'Review the new species claim',
    '#project-judgment':'The original finding applies to the full sample.','#project-source':'Palmer measurements',
    '#project-unfinished':'Do all pairs agree?','#project-next':'Check the three pairs.'});
  await click(page,'#project-submit');
  await ready(page,'typeof saved!=="undefined" && saved?.revision===1 && !busy','first revision');
  const project = await page.eval('scope.project_id');
  await click(page,'#research-review-import > summary');
  const changed = structuredClone(record);
  changed.decision.rows[2].slope *= -1;
  const bad = path.join(root,'changed.json');
  await writeFile(bad,JSON.stringify(changed));
  await choose(page,'#research-review-file',bad);
  await ready(page,'document.querySelector("#research-review-preview").textContent.includes("does not match")','bad evidence rejected');
  assert(await page.eval('document.querySelector("#stage-research-review").hidden && selectedFiles.length===0'));
  await page.send('Network.enable');
  await page.send('Network.setBlockedURLs',{urls:['*/agentic/penguins.csv']});
  await choose(page,'#research-review-file',file);
  await ready(page,'document.querySelector("#research-review-preview").textContent.includes("could not be verified")','CSV unavailable');
  assert(await page.eval('document.querySelector("#stage-research-review").hidden && !document.querySelector("#research-review-file").value && selectedFiles.length===0'));
  await page.send('Network.setBlockedURLs',{urls:[]});
  await choose(page,'#research-review-file',file);
  await ready(page,'document.querySelector("#stage-research-review").checkVisibility()','project preview');
  assert.match(await readText(page,'#research-review-preview'),/\+214\.45/);
  await click(page,'#stage-research-review');
  await ready(page,'!busy && selectedFiles.length===1','file staged');
  assert(await page.eval('saved.revision===1 && selectedFiles.length===1'));
  await click(page,'#save');
  await ready(page,'saved?.revision===2 && !busy','explicit second revision');
  const savedFile = await page.eval('saved.files[0]');
  const second = await profile('second');
  const fresh = await second.publicPage();
  await fresh.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await fresh.send('Page.navigate',{url:origin+'/projects'});
  await second.signIn(email,origin+'/projects',fresh);
  await click(fresh,'#projects a[href="/?project='+project+'"]');
  await click(fresh,'[data-read-research-review]');
  await ready(fresh,'document.querySelector("#file-selection").innerText.includes("+214.45")','checked pair');
  assert.match(await readText(fresh,'#file-selection'),/Without Gentoo · 214 birds · \+214\.45/);
  const prior = '[data-read-research-review] + div > details';
  assert(await fresh.eval('!document.querySelector("'+prior+'").open'));
  await click(fresh,prior+' > summary');
  assert.match(await readText(fresh,prior),/Within each of the six/);
  await click(fresh,prior+' > summary');
  assert.deepEqual(await fresh.eval('saved.files[0]'),savedFile);
  assert.equal(await fresh.eval('saved.revision'),2);
  const resume = await fresh.eval('document.querySelector("#file-selection a[href*=review-file-input]").href');
  assert.equal(resume,origin+'/research/palmer-penguins#review-file-input');
  const restored = await download(fresh,'#file-selection button[data-export-handoff]','restored');
  assert.deepEqual(await readFile(restored),raw);
  await fresh.send('Page.navigate',{url:resume});
  await ready(fresh,'document.querySelector("#review-file-input")?.checkVisibility()','file reader');
  await choose(fresh,'#review-file-input',restored);
  await click(fresh,'#successor-file');
  await ready(fresh,'document.querySelector("#successor-result").checkVisibility()','reopened');
  assert.equal(await readText(fresh,'#successor-finding'),record.decision.finding);
  assert(await fresh.eval('document.querySelector("#successor").scrollWidth <= document.querySelector("#successor").clientWidth'));
  await fresh.send('Page.navigate',{url:origin+'/research/palmer-penguins'});
  await ready(fresh,'!location.hash && document.querySelector("#open-study-file")?.checkVisibility()','study header');
  await click(fresh,'#open-study-file');
  await ready(fresh,'document.querySelector("#review-file-input")?.checkVisibility()','file shortcut');
});
