import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { digest } from '../apps/augnes_apps/scripts/web-file-client.mjs';
import { headBinding } from '../apps/web_planning/src/contract.ts';
import { runCanonicalChild } from './canonical-child-runner.mjs';
import { runWebPlanningCheckGroup } from './web-planning-check-group.mjs';
import { startLocal, fixtureScope } from './web-planning-local-runtime.mjs';
import { participantBindings, participantClient, participantEmail } from './web-planning-participation-checks.mjs';
import { projectOk, projectSession } from './web-planning-project-checks.mjs';

// Invoke from the repository root with the pinned file-uploads checkout as argv[2].
const pinned = 'f5f1a2df29740d98bb032cfcc31b60c79bee02ef';
const checkout = process.argv[2];
assert(checkout && process.argv.length === 3, 'Supply the pinned file-uploads fixture checkout.');
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8', timeout: 10000 }).trim();
assert.equal(git('rev-parse', 'HEAD'), pinned);
assert.equal(git('status', '--porcelain', '--', 'conformance', 'specification'), '');
const peerFile = file => pathToFileURL(path.resolve(checkout, 'conformance', file)).href;
const { startFileUploadsServer } = await import(peerFile('examples/servers/typescript/file-uploads-server.ts'));
const { serveTypeScriptSdk } = await import(peerFile('examples/servers/typescript/sdk.ts'));
const { ORDER_BYTES } = await import(peerFile('src/scenarios/files/samples.ts'));
const sdk = JSON.parse(await readFile(path.resolve(checkout, 'conformance/node_modules/@modelcontextprotocol/server/package.json'), 'utf8'));
assert.equal(sdk.version, '2.4.0');
const expectedFile = { name: 'orders.csv', bytes: ORDER_BYTES.length, digest: digest(ORDER_BYTES), media_type: 'text/csv' };
const expectedTransfer = { outcome: 'downloaded_verified', name: expectedFile.name, bytes: expectedFile.bytes, digest: expectedFile.digest };

// Observe the peer's HTTP requests without substituting its discovery, tool or storage handlers.
async function startPeer(events) {
  return startFileUploadsServer({}, (handlers, version, options) => serveTypeScriptSdk(handlers, version, {
    ...options,
    mountRoutes(app) {
      app.use((req, res, next) => {
        const method = req.get('Mcp-Method') ?? req.method;
        const credential = Boolean(req.get('Authorization') || req.get('Cookie'));
        res.once('finish', () => events.push({ method, status: res.statusCode, credential }));
        next();
      });
      options.mountRoutes(app);
    },
  }));
}

// The forwarder only interrupts an already-committed response. For the revocation
// case it delivers the real status from a new grant check in place of that response.
async function startParticipantEndpoint(observations) {
  let worker;
  let interruption;
  const http = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      let response = await worker.mf.dispatchFetch(origin + req.url, { method: req.method, headers: req.headers, body });
      let bytes = Buffer.from(await response.arrayBuffer());
      if (response.status === 403) {
        observations.push({ path: req.url, status: 403 });
      } else if (req.method === 'POST' && /^\/api\/(?:participation\/[^/]+\/(?:save|return-status)|work\/[^/]+\/exchanges\/return-status)$/.test(req.url)) {
        const result = JSON.parse(bytes);
        const event = { path: req.url, status: response.status, delivery: response.status, outcome: result.outcome, fields: Object.keys(JSON.parse(body)).sort() };
        observations.push(event);
        if (req.url === interruption?.path && result.outcome === 'saved') {
          const { revoke } = interruption;
          interruption = undefined;
          if (!revoke) {
            event.delivery = 'socket_closed';
            res.destroy();
            return;
          }
          await revoke();
          response = await worker.mf.dispatchFetch(origin + req.url.slice(0, -'/save'.length), { headers: { cookie: req.headers.cookie } });
          assert.equal(response.status, 403);
          event.delivery = response.status;
          bytes = Buffer.from(await response.arrayBuffer());
        }
      }
      const headers = Object.fromEntries(response.headers);
      if (response.headers.has('set-cookie')) headers['set-cookie'] = response.headers.getSetCookie();
      res.writeHead(response.status, headers);
      res.end(bytes);
    } catch (error) {
      res.destroy(error);
    }
  });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const origin = 'http://127.0.0.1:' + http.address().port;
  return {
    origin,
    connect(runtime) { worker = runtime; },
    interruptSavedResponse(grant, revoke) { interruption = { path: '/api/participation/' + grant + '/save', revoke }; },
    async close() {
      const closed = once(http, 'close');
      http.close();
      http.closeAllConnections();
      await closed;
    },
  };
}

async function seed(owner, worker, root, label) {
  const draft = await projectOk(owner, '/api/drafts', {});
  const work = '/api/work/' + draft.work_id;
  const { saved } = await projectOk(owner, work + '/save', {
    ticket: draft.ticket, definition: { goal: 'Review ' + label, success_criteria: ['Return the corrected CSV'], non_goals: [] }, notes: [],
  });
  const original = Buffer.from('id,total\n1,0\n');
  const request = await projectOk(owner, work + '/exchanges/save', {
    kind: 'request', basis: null, expected: headBinding(saved), request_key: randomUUID(),
    message: 'Correct the export.', next_action: '', files: [{
      name: expectedFile.name, media_type: expectedFile.media_type, bytes: original.length, digest: digest(original), data: original.toString('base64'),
    }],
  });
  const grant = await projectOk(owner, work + '/participation/create', {
    grant_id: randomUUID(), recipient: participantEmail, request: request.item.ref, expected: request.head, indices: [0],
    brief: 'Return the corrected export.', next_action: 'Review its figures.', expires: Date.now() + 3600000,
  });
  const participant = await participantClient(worker, grant.id);
  const setup = path.join(root, label + '.json');
  await writeFile(setup, JSON.stringify(await projectOk(participant, '/setup')), { mode: 0o600 });
  return { work, id: draft.work_id, grant: grant.id, basis: request.item.ref, setup };
}

async function cli(worker, setup, args, expectedCode = 0, role = 'participant') {
  let stdout = '', stderr = '';
  const child = await runCanonicalChild({
    suite: 'mcp-files', label: args[0], command: process.execPath, cwd: process.cwd(),
    args: ['apps/augnes_apps/scripts/file-exchange.mjs', setup, ...args],
    env: { ...process.env, AUGNES_WEB_ORIGIN: worker.env.APP_ORIGIN,
      AUGNES_WEB_FIXTURE_COOKIE: 'web_planning_local=' + (role === 'owner' ? worker.env.LOCAL_SESSION : worker.env.LOCAL_PARTICIPANT_SESSION) },
    timeoutMs: 15000, stdout: { write: data => { stdout += data; } }, stderr: { write: data => { stderr += data; } },
  });
  assert.equal(child.exit_code, expectedCode, stderr);
  assert.equal(child.timed_out, false);
  assert.equal(child.streams_closed, true);
  assert.equal(child.cleanup_completed, true);
  assert.equal(child.remaining_owned_processes, 0);
  return expectedCode === 0 ? JSON.parse(stdout) : stderr.trim();
}

async function checkCommitted(owner, scenario, key) {
  const { items, decisions } = await projectOk(owner, scenario.work + '/exchanges');
  assert.deepEqual(items.map(item => item.kind), ['request', 'return']);
  assert.deepEqual(decisions, []);
  const item = items[1];
  assert.equal(item.request_key, key);
  assert.equal(item.contributor.grant_id, scenario.grant);
  assert.deepEqual(item.basis, scenario.basis);
  assert.equal(item.files.length, 1);
  const { name, bytes, digest: sha, media_type, download } = item.files[0];
  assert.deepEqual({ name, bytes, digest: sha, media_type }, expectedFile);
  const returned = await owner.request(download);
  assert.equal(returned.status, 200);
  assert.deepEqual(Buffer.from(returned.raw), ORDER_BYTES);
  return { ref: item.ref, returns: items.filter(entry => entry.kind === 'return').length, decisions: decisions.length, bytes, digest: sha };
}

async function runCases(root, open) {
  const wire = [];
  const peer = await startPeer(wire);
  open.push(peer);
  const responses = [];
  const participantEndpoint = await startParticipantEndpoint(responses);
  open.push(participantEndpoint);
  const worker = await startLocal({ root: path.join(root, 'd1'), bindings: { ...participantBindings(), APP_ORIGIN: participantEndpoint.origin } });
  open.push(worker);
  participantEndpoint.connect(worker);
  const owner = await projectSession(worker, 'A', fixtureScope, '/');
  const selection = { endpoint: peer.url, tool: 'export_orders', arguments: { available: true }, filename: expectedFile.name };
  const selected = path.join(root, 'selection.json');
  await writeFile(selected, JSON.stringify(selection));
  const submit = (scenario, selectedFile = selected) => ['return-mcp', String(scenario.basis.revision), 'Corrected the export.', 'Review totals.', selectedFile];

  const normal = await seed(owner, worker, root, 'normal');
  const wrongName = path.join(root, 'other.json');
  await writeFile(wrongName, JSON.stringify({ ...selection, filename: 'other.csv' }));
  await cli(worker, normal.setup, submit(normal, wrongName), 1);
  assert.equal(wire.length, 0, 'a file outside the disclosure must not reach the peer');
  const normalResult = await cli(worker, normal.setup, submit(normal));
  assert.equal(normalResult.outcome, 'saved');
  assert.deepEqual(normalResult.transfer, expectedTransfer);
  const normalStored = await checkCommitted(owner, normal, normalResult.request_key);
  assert.deepEqual(normalResult.item.ref, normalStored.ref);
  assert.deepEqual(await readdir(normal.setup + '.pending'), []);

  const lost = await seed(owner, worker, root, 'lost');
  participantEndpoint.interruptSavedResponse(lost.grant);
  const uncertain = JSON.parse(await cli(worker, lost.setup, submit(lost), 1));
  assert.equal(uncertain.outcome, 'unconfirmed');
  assert.deepEqual(uncertain.transfer, expectedTransfer);
  assert.equal(uncertain.work_id, lost.id);
  assert.deepEqual(await readdir(lost.setup + '.pending'), [uncertain.request_key]);
  const fresh = path.join(root, 'fresh.json');
  await writeFile(fresh, await readFile(lost.setup), { mode: 0o600 });
  const located = await cli(worker, fresh, ['return-status', uncertain.request_key]);
  const lostStored = await checkCommitted(owner, lost, uncertain.request_key);
  assert.deepEqual(located, {
    outcome: 'saved', work_id: lost.id, request_key: uncertain.request_key, ref: lostStored.ref, artifacts: [expectedFile],
  });

  const revoked = await seed(owner, worker, root, 'revoked');
  participantEndpoint.interruptSavedResponse(revoked.grant, () =>
    projectOk(owner, revoked.work + '/participation/revoke', { grant_id: revoked.grant }));
  const denied = JSON.parse(await cli(worker, revoked.setup, submit(revoked), 1));
  assert.equal(denied.outcome, 'unconfirmed');
  assert.equal(denied.work_id, revoked.id);
  assert.equal(denied.response_status, 403);
  assert.deepEqual(denied.transfer, expectedTransfer);
  assert.deepEqual(await readdir(revoked.setup + '.pending'), [denied.request_key]);
  const beforeRevocationCheck = wire.length;
  const freshRevoked = path.join(root, 'revoked-fresh.json');
  await writeFile(freshRevoked, await readFile(revoked.setup), { mode: 0o600 });
  await cli(worker, freshRevoked, ['return-status', denied.request_key], 1);
  await cli(worker, freshRevoked, submit(revoked), 1);
  const ownerSetup = path.join(root, 'owner.json');
  await writeFile(ownerSetup, JSON.stringify({ format: 'augnes_web_file_task.v1', origin: worker.env.APP_ORIGIN,
    workspace_id: fixtureScope.workspace_id, project_id: fixtureScope.project_id, work_id: revoked.id }), { mode: 0o600 });
  const ownerStatus = await cli(worker, ownerSetup, ['return-status', denied.request_key], 0, 'owner');
  const revokedStored = await checkCommitted(owner, revoked, denied.request_key);
  // A participant's return is visible in the owner's work history. The owner's
  // lookup-by-key operation indexes only returns authored by that owner.
  assert.deepEqual(ownerStatus, { outcome: 'unknown', work_id: revoked.id, request_key: denied.request_key });
  assert.equal(wire.length, beforeRevocationCheck);
  const saves = responses.filter(event => event.path.endsWith('/save'));
  const lookups = responses.filter(event => event.path.endsWith('/return-status') && event.status === 200);
  assert.deepEqual(saves.map(event => [event.status, event.outcome, event.delivery]),
    [[200, 'saved', 200], [200, 'saved', 'socket_closed'], [200, 'saved', 403]]);
  assert.deepEqual(responses.filter(event => event.status === 403).map(event => event.status), [403, 403]);
  assert.deepEqual(lookups.map(event => event.path), ['/api/participation/' + lost.grant + '/return-status', revoked.work + '/exchanges/return-status']);
  for (const lookup of lookups) assert.deepEqual(lookup.fields, ['project_id', 'request_key', 'workspace_id']);
  const transfers = wire.filter(event => ['tools/call', 'GET'].includes(event.method));
  assert.deepEqual(transfers.map(e => [e.method, e.status]), Array.from({ length: 3 }, () => [['tools/call', 200], ['GET', 200]]).flat());
  assert(wire.every(event => !event.credential), 'the peer must never receive Augnes credentials');
  const stored = [normalStored, lostStored, revokedStored];
  return { peer_revision: pinned, sdk: sdk.version, transport: '2026-07-28 HTTP download',
    sha256: normalStored.digest, bytes: normalStored.bytes, exports: transfers.filter(e => e.method === 'tools/call').length,
    successful_downloads: transfers.filter(e => e.method === 'GET').length, save_response_delivery: saves.map(e => e.delivery),
    application_saves: saves.length, recorded_returns: stored.reduce((n, record) => n + record.returns, 0),
    requester_decisions: stored.reduce((n, record) => n + record.decisions, 0), key_only_lookup_results: lookups.map(event => event.outcome),
    dropped_response: [uncertain.outcome, located.outcome], controlled_post_commit_403: { response: denied.response_status,
      participant_outcome: denied.outcome, owner_key_lookup: ownerStatus.outcome, owner_history_revision: revokedStored.ref.revision },
    revoked_recipient_http_statuses: responses.filter(event => event.status === 403).map(event => event.status) };
}

const root = await mkdtemp(path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT ?? tmpdir(), 'augnes-mcp-files-'));
const open = [];
let cases = 0;
try {
  const report = await runWebPlanningCheckGroup({ name: 'mcp-file-return', open, checks: () => cases,
    async run() {
      const result = await runCases(root, open);
      cases = result.application_saves;
      return result;
    },
  });
  console.log(JSON.stringify(report));
} finally {
  if (!open.length) await rm(root, { recursive: true, force: true });
}
