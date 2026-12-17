import assert from 'node:assert/strict';
import { parentPort } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { digest } from '../apps/augnes_apps/scripts/web-file-client.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { participantClient } from './web-planning-participation-checks.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';
import { runCanonicalChild, canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';
import { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } from './canonical-test-environment.mjs';

assert(parentPort, 'Run test-file-edit-handoff.mjs to own the test lifecycle.');
const cancellation = new AbortController();
const { signal } = cancellation;
const cancel = () => cancellation.abort();
parentPort.once('message', cancel);
parentPort.unref();

const files = createCanonicalTestResourceRoot('ag-resource-test-');
const { root } = files;
const script = path.join(import.meta.dirname, '../apps/augnes_apps/scripts/file-exchange.mjs');
const original = '\uFEFF# Workshop\r\n\r\nDoors at 18:00. Talk at 18:30.\r\n';
const name = '안내.md';
const upload = (name, text) => ({
  name,
  media_type: 'text/markdown',
  digest: digest(text),
  bytes: Buffer.byteLength(text),
  data: Buffer.from(text).toString('base64'),
});
const write = (filename, value) => writeFile(filename, JSON.stringify(value), { mode: 0o600 });
const reply = path.join(root, 'reply.json');
const patch = {
  find: 'Doors at 18:00.',
  replacement: 'Arrive at 18:00.',
  review: 'The door time is the requested arrival time. Travel time is unknown.',
  next_action: 'Confirm travel time.',
};
const expected = Buffer.from(original.replace(patch.find, patch.replacement));
const edit = (verb, ...args) => [verb, '2', name, reply, ...args];
let server;
try {
  server = await startLocal({ root: path.join(root, 'web'), bindings: projectBindings() });
  const a = await projectSession(server, 'A');
  const { project } = await projectOk(a, '/api/projects', projectInput('A'));
  const owner = await projectSession(server, 'A', project);
  const lost = path.join(root, 'drop-response.mjs');
  await writeFile(
    lost,
    `const send = globalThis.fetch;
globalThis.fetch = async (...args) => {
  const r = await send(...args);
  if(new URL(args[0]).pathname.endsWith('/save') && r.ok) {
    await r.arrayBuffer(); throw Error('fixture_missing_ack');
  }
  return r;
};`,
  );
  async function seed(participant = false) {
    const { work_id, ticket } = await projectOk(owner, '/api/drafts', {});
    const api = '/api/work/' + work_id;
    await projectOk(owner, api + '/save', {
      ticket,
      definition: { goal: 'HIDDEN_GOAL', success_criteria: ['HIDDEN_CONDITION'], non_goals: [] },
      notes: [],
    });
    const exchanges = api + '/exchanges';
    const history = () => projectOk(owner, exchanges);
    const request = async () =>
      projectOk(owner, exchanges + '/save', {
        expected: (await history()).head,
        request_key: randomUUID(),
        kind: 'request',
        basis: null,
        message: participant ? 'HIDDEN_MESSAGE' : 'Clarify the arrival time.',
        next_action: '',
        files: [upload(name, original), upload('other.md', 'HIDDEN_ORIGINAL')],
      });
    const first = await request();
    const setup = path.join(root, randomUUID() + '.json');
    const connection = {
      format: 'augnes_web_file_task.v1',
      origin: server.origin,
      work_id,
      workspace_id: project.workspace_id,
      project_id: project.project_id,
    };
    let grant;
    if (participant) {
      grant = await projectOk(owner, api + '/participation/create', {
        grant_id: randomUUID(),
        request: first.item.ref,
        expected: first.head,
        recipient: server.env.LOCAL_PARTICIPANT_LOGIN,
        brief: 'Clarify the arrival time.',
        next_action: 'Keep the start time.',
        indices: [0],
        expires: Date.now() + 3600000,
      });
      const peer = await participantClient(server, grant.id);
      await write(setup, (await peer.request('/setup')).data);
    } else await write(setup, connection);
    const token = participant ? server.env.LOCAL_PARTICIPANT_SESSION : server.env.LOCAL_SESSION;
    const env = {
      PATH: process.env.PATH,
      HOME: root,
      AUGNES_WEB_ORIGIN: server.origin,
      AUGNES_WEB_FIXTURE_COOKIE: 'web_planning_local=' + token,
    };
    async function run(args, refusal, drop = false) {
      let stdout = '',
        stderr = '';
      const result = await runCanonicalChild({
        suite: 'web-planning',
        label: args[0],
        command: process.execPath,
        cwd: root,
        args: [...(drop ? ['--import', lost] : []), script, setup, ...args],
        env,
        signal,
        timeoutMs: 15000,
        log() {},
        stdout: {
          write: (c) => {
            stdout += c;
          },
        },
        stderr: {
          write: (c) => {
            stderr += c;
          },
        },
      });
      assert(!stdout.includes(token) && !stderr.includes(token));
      assert(
        result.cleanup_completed &&
          result.remaining_owned_processes === 0 &&
          result.streams_closed &&
          !result.timed_out,
      );
      if (result.cancelled) {
        console.log(
          JSON.stringify({
            cancelled: true,
            clean: result.cleanup_completed,
            remaining: result.remaining_owned_processes,
          }),
        );
        signal.throwIfAborted();
      }
      if (refusal) {
        assert.equal(result.exit_code, 1);
        assert.match(stderr, refusal);
        assert.equal(stdout, '');
        return;
      }
      const failed = canonicalChildAcceptanceFailure(result, {
        suite: 'web-planning',
        timeoutMs: 15000,
        requireNaturalExit: true,
      });
      assert.equal(failed, null, stderr);
      return JSON.parse(stdout);
    }
    // An MCP check makes a network request with the edited bytes. Keep this
    // separate from the file preview which renders the edit locally.
    async function checkKey(preview) {
      signal.throwIfAborted();
      const require = createRequire(script);
      const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
      const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
      const host = new Client({ name: 'file-edit-check', version: '1' });
      const options = { signal, timeout: 15000 };
      try {
        await host.connect(
          new StdioClientTransport({
            command: process.execPath,
            cwd: root,
            env,
            args: [path.join(path.dirname(script), 'file-review-stdio.mjs'), setup],
            stderr: 'pipe',
          }),
          options,
        );
        const result = await host.callTool(
          {
            name: 'return_text_edit',
            arguments: {
              version: 2,
              filename: name,
              source_digest: digest(original),
              save_base: preview.save_base,
              ...patch,
              check_only: true,
            },
          },
          undefined,
          options,
        );
        assert(!result.isError);
        const check = JSON.parse(result.content[0].text);
        assert.equal(check.operation, 'check');
        assert.equal(check.outcome, 'unknown');
        assert.equal(check.request_key, preview.request_key);
        assert.deepEqual(await history(), initial);
      } finally {
        await host.close();
      }
    }
    const target = path.join(root, randomUUID() + '.json');
    const exportArgs = ['export-edit', '2', name, target];
    const initial = await history();
    const exported = await run(exportArgs);
    assert.equal(exported.outcome, 'exported');
    assert.equal(exported.digest, digest(original));
    assert.equal((await stat(target)).mode & 0o077, 0);
    const raw = await readFile(target, 'utf8');
    for (const privateValue of [
      'HIDDEN_',
      'other.md',
      project.name,
      project.project_id,
      work_id,
      first.item.request_key,
      token,
      server.origin,
      grant?.id,
      'download',
      'request_key',
    ].filter(Boolean))
      assert(!raw.includes(privateValue));
    const packet = JSON.parse(raw);
    assert.equal(packet.file.text, original);
    assert.equal(packet.request.message, 'Clarify the arrival time.');
    assert.equal(packet.request.next_action, participant ? 'Keep the start time.' : '');
    assert.deepEqual(await history(), initial);
    return { run, history, request, api, setup, grant, packet, initial, exportArgs, target, checkKey };
  }
  const base = await seed(),
    second = await seed(),
    invited = await seed(true);
  assert.notEqual(base.packet.binding, second.packet.binding);
  for (const selected of [base, invited]) {
    const directory = path.join(root, randomUUID());
    const args = ['export-edit', '--with-schema', '2', name, directory];
    const exported = await selected.run(args);
    assert.equal(exported.digest, selected.packet.file.digest);
    assert.equal((await stat(directory)).mode & 0o077, 0);
    assert.deepEqual((await readdir(directory)).sort(), ['reply.schema.json', 'request.json']);
    for (const entry of await readdir(directory))
      assert.equal((await stat(path.join(directory, entry))).mode & 0o077, 0);
    const read = async (file) => JSON.parse(await readFile(path.join(directory, file), 'utf8'));
    const fields = ['binding', 'find', 'replacement', 'review', 'next_action'];
    const expectedSchema = {
      type: 'object',
      additionalProperties: false,
      properties: {
        binding: { type: 'string', enum: [selected.packet.binding] },
        find: { type: 'string' },
        replacement: { type: 'string' },
        review: { type: 'string' },
        next_action: { type: 'string' },
      },
      required: fields,
    };
    assert.deepEqual(await read('reply.schema.json'), expectedSchema);
    assert.deepEqual(await read('request.json'), selected.packet);
    await selected.run(args, /EEXIST/);
    assert.deepEqual(await read('reply.schema.json'), expectedSchema);
    assert.deepEqual(await read('request.json'), selected.packet);
    assert.deepEqual(await selected.history(), selected.initial);
  }
  const denied = path.join(root, randomUUID());
  await invited.run(['export-edit', '--with-schema', '2', 'other.md', denied], /listed/);
  await assert.rejects(stat(denied), { code: 'ENOENT' });
  console.log('PASS private reply schemas, unchanged request, restricted selection and no overwrite');
  await base.run(base.exportArgs, /EEXIST/);
  assert.deepEqual(JSON.parse(await readFile(base.target, 'utf8')), base.packet);
  await invited.run(['export-edit', '2', 'other.md', path.join(root, 'private.json')], /listed/);
  const editA = { ...patch, binding: base.packet.binding };
  for (const [bad, why] of [
    [{ ...editA, filename: 'other.md' }, /exactly/],
    [{ binding: editA.binding, 'find,next_action': patch.find, replacement: 'Time', review: patch.review }, /exactly/],
    [{ ...editA, review: ' ' }, /message/],
    [{ ...editA, next_action: 'x'.repeat(501) }, /next action/],
    [{ ...editA, find: '18:' }, /unique/],
    [{ ...editA, replacement: 'x'.repeat(32768) }, /32 KiB/],
    [{ ...editA, replacement: '\u0000' }, /non-text/],
    [{ ...editA, review: 'x'.repeat(65536) }, /size limit/],
  ]) {
    await write(reply, bad);
    await base.run(edit('preview-edit'), why);
  }
  await write(reply, editA);
  await second.run(edit('preview-edit'), /does not match/);
  const preview = await base.run(edit('preview-edit'));
  assert.equal(preview.outcome, 'preview');
  assert.equal(preview.access, 'owner');
  assert.equal(preview.work_id, base.initial.work_id);
  assert.deepEqual(preview.save_base, base.initial.head);
  assert.equal(preview.edited.digest, digest(expected));
  assert.deepEqual(Buffer.from(preview.edited.text), expected);
  assert.deepEqual(await base.history(), base.initial);
  await base.checkKey(preview);
  // Different proposed boundaries can produce the very same edited bytes.
  await write(reply, { ...editA, find: 'Doors', replacement: 'Arrive' });
  await base.run(edit('return-edit', preview.confirmation), /preview-edit/);
  await write(reply, { ...editA, next_action: 'Different question' });
  await base.run(edit('return-edit', preview.confirmation), /preview-edit/);
  assert.deepEqual(await base.history(), base.initial);
  await write(reply, editA);
  await base.run(edit('return-edit', preview.confirmation), /unconfirmed/, true);
  assert.deepEqual(await readdir(base.setup + '.pending'), [preview.request_key]);
  const restored = await base.run(['check']);
  assert.equal(restored.outcome, 'saved');
  assert.equal(restored.request_key, preview.request_key);
  assert.deepEqual(await readdir(base.setup + '.pending'), []);
  await base.run(edit('return-edit', preview.confirmation), /closed or already answered/);
  await write(reply, { ...patch, binding: second.packet.binding });
  const observed = await second.run(edit('preview-edit'));
  await second.request();
  await second.run(edit('return-edit', observed.confirmation), /does not match/);
  assert.deepEqual(
    (await second.history()).items.map((i) => i.kind),
    ['request', 'request'],
  );
  await write(reply, { ...patch, binding: invited.packet.binding });
  const view = await invited.run(edit('preview-edit'));
  assert.equal(view.access, 'participant');
  await invited.checkKey(view);
  const pending = invited.setup + '.review-pending.json';
  await write(pending, { fixture: true });
  await invited.run(edit('return-edit', view.confirmation), /pending participant edit/);
  await unlink(pending);
  const saved = await invited.run(edit('return-edit', view.confirmation));
  assert.equal(saved.request_key, view.request_key);
  assert.equal(saved.outcome, 'saved');
  for (const [scope, key] of [
    [base, preview.request_key],
    [invited, view.request_key],
  ]) {
    const { items, decisions } = await scope.history();
    assert.equal(items.length, 2);
    assert.deepEqual(decisions, []);
    assert.equal(items[1].request_key, key);
    assert.deepEqual(items[1].basis, items[0].ref);
    const receipt = await scope.run(['return-status', key]);
    assert.deepEqual(receipt.ref, items[1].ref);
    assert.equal(receipt.artifacts[0].digest, digest(expected));
    const response = await server.mf.dispatchFetch(server.env.APP_ORIGIN + items[1].files[0].download, {
      headers: { cookie: owner.cookies, 'x-web-planning-project': project.project_id },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);
    console.log(
      JSON.stringify({
        scope: scope.grant ? 'participant' : 'owner',
        revision: receipt.ref.revision,
        bytes: expected.length,
        digest: digest(expected),
        decisions: decisions.length,
      }),
    );
  }
  const revoked = await seed(true);
  await write(reply, { ...patch, binding: revoked.packet.binding });
  const before = await revoked.run(edit('preview-edit'));
  await projectOk(owner, revoked.api + '/participation/revoke', { grant_id: revoked.grant.id });
  await revoked.run(edit('return-edit', before.confirmation), /./);
  assert.deepEqual(await revoked.history(), revoked.initial);
  assert.equal(server.externalRequests(), 0);
} finally {
  try {
    await server?.close();
  } finally {
    assert(cleanupCanonicalTestResources([files]).every((item) => item.completed));
  }
}
signal.throwIfAborted();
parentPort.off('message', cancel);
parentPort.postMessage('complete');
