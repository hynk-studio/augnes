import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compareClaims, nextQuestion, publishedPalmerRows, recheckWhen, sourceHash, sourceRevision, study }
  from '../apps/web_planning/src/palmer-review-basis.mjs';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { agentOfferFixture } from './web-planning-agent-offer-checks.mjs';
import { click, fill, ready, readText, startBetaBrowser } from './web-planning-beta-browser-fixture.mjs';
import { availablePort, startLocal } from './web-planning-local-runtime.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';

const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
assert(root, 'owned_beta_browser_root_required');
const port = await availablePort(), origin = 'https://127.0.0.1:' + port;
const provider = fixtureProvider(), agent = agentOfferFixture(origin, provider);
const registration = 'agent_reg_01JZ0000000000000000000001';
const email = 'research-owner@example.test', privateNote = 'OWNER_ONLY_FIELD_NOTES';
const publication = randomUUID(), application = randomUUID();
const offer = 'I can compare the pooled and grouped Palmer slopes.';
const message = 'Check the two claims using only the public Palmer measurements.';
const reason = 'The grouped slopes support the proposed correction.';
const next_action = 'Keep the sample limits beside the corrected claim.';

async function seed(page) {
  await click(page, '#beta-join');
  await fill(page, {'#project-name':'Field study', '#project-purpose':'Check a public comparison.',
    '#project-judgment':'The grouped trend needs review.', '#project-source':'Public measurements',
    '#project-unfinished':'Check the slopes.', '#project-next':'Invite an independent review.'});
  await click(page, '#project-submit');
  await ready(page, 'typeof saved !== "undefined" && saved?.revision === 1 && !busy', 'first saved work');

  // Seed with the signed-in editor's scoped HTTP client. Its session stays in Chrome.
  const bytes = Buffer.from(privateNote);
  const file = {name:'owner-only.txt', media_type:'text/plain', bytes:bytes.length,
    digest:'sha256:' + createHash('sha256').update(bytes).digest('hex'), data:bytes.toString('base64')};
  await page.eval(`(async () => {
    const base = '/api/work/' + work, id = ${JSON.stringify(publication)};
    const request = await api(base + '/exchanges/save', {
      kind:'request', basis:null, expected:binding(saved), request_key:crypto.randomUUID(),
      message:${JSON.stringify(privateNote)}, next_action:'Check the comparison.', files:[${JSON.stringify(file)}]
    });
    await api(base + '/public-requests/create', {
      publication_id:id, request:request.item.ref, expected:request.head, grant_id:null,
      summary:{project:'Field study', title:'Check the Palmer claims', purpose:'Describe the measurements.',
        need:'One independent review.', reason:'Groups may differ.', evidence:'Published Palmer slopes.',
        expected_return:'A text review.', checking_use:'The owner checks each claim.'},
      expires:Date.now() + 3600000, confirm:'publish-selected-request'
    });
    await api(base + '/public-requests/' + id + '/applications/intake',
      {enabled:true, expected_version:0, operation_id:crypto.randomUUID()});
  })()`);
  return [email, privateNote, file.name, file.data, file.digest];
}

async function check(server, page) {
  const privateValues = await seed(page);
  const brief = '/public-requests/' + publication + '.json';
  const endpoint = '/api/agent-applications/' + publication;
  async function read(route, body) {
    const headers = {};
    if (route !== brief) headers.authorization = 'Bearer ' + agent.token({scope:'augnes:offer augnes:contribute'});
    if (body) headers['content-type'] = 'application/json';
    const response = await server.mf.dispatchFetch(origin + route, {headers, redirect:'manual',
      ...(body ? {method:'POST', body:JSON.stringify(body)} : {})});
    assert.equal(response.status, 200, route);
    assert.equal(response.headers.get('set-cookie'), null);
    const text = await response.text();
    for (const value of privateValues) assert(!text.includes(value), 'owner material exposed on ' + route);
    const data = JSON.parse(text);
    assert(!data.targets?.length, 'private project revisions exposed on ' + route);
    return data;
  }
  const projection = await read(brief);
  assert.equal(projection.intake.agent.private_file_access, false);
  const publication_fingerprint = projection.source.publication_fingerprint;
  const offered = await read(endpoint, {operation_id:application, publication_fingerprint, offer});
  assert.equal(offered.application.status, 'pending');

  await click(page, '#manage-publication');
  await click(page, '#publications [data-action="review-applications"]');
  const row = '[data-application-id="' + application + '"]';
  const open = row + ' [data-action="research"]';
  await click(page, open);
  const text = await readText(page, row);
  assert(text.includes(registration) && text.includes(offer) && text.includes('pending'));
  const form = kind => row + ' form:has([data-action="' + kind + '"])';
  const reveal = kind => click(page, row + ' details:has(> form [data-action="' + kind + '"]) > summary');
  const saved = value => ready(page,
    `!busy && document.querySelector('${row}').innerText.includes(${JSON.stringify(value)})`, 'saved owner response');
  await reveal('allow');
  const preset = form('allow') + ' select[name=preset]';
  const choice = await page.eval(`Array.from(document.querySelector('${preset}').options)
    .find(option => /Palmer/i.test(option.textContent))?.value`);
  assert(choice, 'Palmer preset required');
  await fill(page, {[preset]:choice, [form('allow') + ' textarea[name=message]']:message});
  await click(page, form('allow') + ' button[type=submit]');
  await saved(message);

  const research = endpoint + '/research';
  const allowed = await read(research);
  assert.equal(allowed.publication_fingerprint, publication_fingerprint);
  assert.equal(allowed.subject.participant_id, offered.subject.participant_id);
  const permit = allowed.events.find(event => event.kind === 'allow');
  assert.equal(permit.message, message);
  const {revision, sha256} = permit.basis;
  assert.deepEqual([permit.basis.study, revision, sha256], [study, sourceRevision, sourceHash]);
  const rows = publishedPalmerRows(), claims = compareClaims({rows});
  const review = {format:'augnes_evidence_review.v1', study, source:{revision, sha256}, method:'slope_comparison',
    reviewer:null, unit:'g/mm', evidence:rows.map(({id,n,slope}) => ({id,n,slope})), claims,
    next_question:nextQuestion, recheck_when:recheckWhen};
  const submitted = await read(research, {kind:'result', operation_id:randomUUID(), expected_version:allowed.version,
    category:'review', review, verification:'Compared the signs of the published slopes.',
    uncertainty:'Other survey years may differ.', publication_consent:false, successor_consent:false});
  const result = submitted.events.find(event => event.kind === 'result');
  assert(result?.result_digest);

  await page.send('Emulation.setDeviceMetricsOverride', {width:360, height:800, deviceScaleFactor:1, mobile:false});
  await click(page, open);
  await reveal('review');
  assert((await readText(page, row)).includes(claims[1].after));
  const decision = form('review');
  await fill(page, {[decision + ' select[name=disposition]']:'adopt', [decision + ' textarea[name=reason]']:reason,
    [decision + ' textarea[name=next_action]']:next_action});
  assert(await page.eval(`(() => {
    const row = document.querySelector('${row}');
    const controls = [...row.querySelectorAll('input, textarea, select, button, summary')].filter(el => el.checkVisibility());
    return innerWidth === 360 && controls.length > 0 && controls.every(el => {
      const box = el.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    });
  })()`), 'owner controls must fit the narrow viewport');
  await page.eval(`document.querySelector('${decision}').scrollIntoView({block:'center'})`);
  const image = await page.send('Page.captureScreenshot', {format:'png'});
  await writeFile(path.join(root, 'agent-research-review.png'), Buffer.from(image.data, 'base64'));
  await click(page, decision + ' button[type=submit]');
  await saved(reason);

  const reopened = await read(research);
  const shared = reopened.events.find(event => event.kind === 'review');
  assert.equal(reopened.subject.participant_id, offered.subject.participant_id);
  assert.equal(shared.result_digest, result.result_digest);
  assert.deepEqual([shared.disposition, shared.reason, shared.next_action], ['adopt', reason, next_action]);
  assert.equal((await read(endpoint)).application.grant_url, null);
  assert.equal(await page.eval("api('/api/work/' + work + '/participation').then(data => data.grants.length)"), 0);
  const published = JSON.stringify(await read(brief));
  for (const value of [registration, offer, message, claims[1].after, reason, next_action])
    assert(!published.includes(value), 'private contribution exposed on public request');
}

let server, browser;
try {
  const artifact = path.join(root, 'research-recipient');
  await buildCloudflarePlanning(artifact, {recipient:true});
  server = await startLocal({root:path.join(root, 'research-d1'), port, direct:true, seedMapping:false, access:null,
    code:await readFile(path.join(artifact, 'worker.js'), 'utf8'), migrationsFolder:path.join(artifact, 'migrations'),
    runtimeConfig:JSON.parse(await readFile(path.join(artifact, 'wrangler.json'), 'utf8')),
    bindings:{PROJECT_ENTRY_MODE:'admitted-private-v1', PROJECT_ADMITTED_EMAILS:'[]', PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',
      PARTICIPATION_MODE:'verified-recipient-v1', PUBLIC_BETA_MODE:'capped-email-v1', BETA_ENROLLMENT:'open', BETA_AUTHOR_LIMIT:'1',
      PUBLIC_RECIPIENT_ORIGIN:origin, PUBLIC_PROJECT_REQUEST_ORIGIN:origin, PUBLIC_PROJECT_DIRECTORY_MODE:'owner-listed-v1',
      PUBLIC_REQUEST_MODE:'selected-public-request-v1', REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',
      WORKOS_CLIENT_ID:fixtureClientId, WORKOS_ISSUER:fixtureIssuer, WORKOS_COOKIE_PASSWORD:randomUUID()+randomUUID(),
      WORKOS_AGENT_ISSUER:'https://agent-authkit.example.test', BETA_AGENT_REGISTRATION:registration, BETA_AGENT_RESEARCH:'public-review-v1'}});
  await server.setOptions({outboundService:agent.fetch});
  browser = await startBetaBrowser(root, origin, provider);
  await check(server, await browser.signIn(email, origin + '/'));
  console.log('Agent research: owner allowed and reviewed a Palmer result, applicant reopened the decision.');
} finally {
  try { if (browser) await browser.close(); }
  finally { if (server) await server.close(); }
}
