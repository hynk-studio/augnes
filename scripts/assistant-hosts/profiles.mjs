// Contract simulations only. Neither Dots nor Muse is invoked here.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { participantClient } from '../web-planning-participation-checks.mjs';
import { assignment, checkOverview, hidden, overview, read, submit, webSession, withFixture } from './fixture.mjs';
import { authorize, result, rpc } from './contract.mjs';

async function connector({worker}, endpoint, scopes, tools) {
  const {url} = endpoint;
  const denied = await rpc(worker, url);
  assert.equal(denied.status, 401);
  const metadataUrl = denied.headers.get('www-authenticate').match(/resource_metadata="([^"]+)"/)[1];
  assert.equal(metadataUrl, new URL(url).origin + '/.well-known/oauth-protected-resource' + new URL(url).pathname);
  const metadata = await (await worker.mf.dispatchFetch(metadataUrl)).json();
  assert.equal(metadata.resource, url);
  assert.deepEqual(metadata.authorization_servers, [endpoint.issuer]);
  assert(scopes.every(scope => metadata.scopes_supported.includes(scope)));
  const tokens = await authorize(endpoint, scopes);
  const call = (name, args) => rpc(worker, url, tokens.access_token, name, args);
  const catalog = await (await call()).json();
  assert.deepEqual(catalog.result.tools.map(tool => tool.name).sort(), tools.toSorted());
  return call;
}

await withFixture(async fixture => {
  const {worker, data, account, participant} = fixture;
  // Simulate a plugin with two independent resource connections. Server-wide
  // authorization precedes discovery. Request reading cannot submit a result.
  const accountCall = await connector(fixture, account, account.scopes, [overview]);
  const first = await result(await accountCall(overview));
  const cursor = first.sections.shared.next;
  const last = await result(await accountCall(overview, {section: 'shared', cursor}));
  const item = checkOverview(data, first, last);
  const reader = await connector(fixture, participant, ['augnes:read-request'], [assignment, read]);
  const grant = {grant_id: item.grant_id};
  const task = await result(await reader(assignment, grant));
  const submission = {...grant, request_key: randomUUID(), expected: task.save_base, basis: task.request.ref,
    summary: 'Check requested.', next_action: 'Confirm the time.', review: 'Please confirm the published time.'};
  assert.equal((await reader(submit, submission)).status, 403);
  await authorize(participant, ['augnes:submit-review'], true);
  assert.equal(participant.provider.observations.code, 1);

  // A web-only client follows the rendered links with an independent cookie.
  const web = await webSession(fixture);
  const html = await (await web.get('/account/overview')).text();
  assert(!html.includes(hidden));
  assert(html.includes('href="' + item.url + '"') && html.includes('Accepting a return'));
  const next = html.match(/href="([^"]+)">More shared work/)[1].replaceAll('&amp;', '&');
  assert.equal(next, '/account/overview?section=shared&cursor=' + cursor);
  const tail = await (await web.get(next)).text();
  assert(tail.includes('href="' + last.sections.shared.items[0].url + '"'));
  assert(!tail.includes('More shared work'));
  const api = tail.match(/rel="alternate" type="application\/json" href="([^"]+)"/)[1].replaceAll('&amp;', '&');
  assert.deepEqual(await (await web.get(api)).json(), last);
  await web.logout();

  const writer = await connector(fixture, participant, ['augnes:submit-review'], [submit]);
  const receipt = await result(await writer(submit, submission));
  assert.equal(receipt.outcome, 'saved');
  const fresh = await webSession(fixture);
  const resumed = await (await fresh.get('/account/overview')).text();
  assert(resumed.includes('Return recorded') && resumed.includes('href="' + item.url + '"'));
  assert(!resumed.includes('Submit return'));
  const server = {mf: worker.mf, env: {...worker.env, APP_ORIGIN: fixture.origin}};
  const client = await participantClient(server, item.grant_id, fresh.cookie);
  const history = await client.request();
  assert.equal(history.status, 200);
  assert.deepEqual(history.data.items.map(entry => entry.ref), [item.ref, receipt.ref]);
});
console.log('PASS simulated OAuth plugin and signed-in web fallback across a return. Dots and Muse were not run.');
