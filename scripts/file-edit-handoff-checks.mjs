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
import {
  createCanonicalTestResourceRoot,
  cleanupCanonicalTestResources,
} from './canonical-test-environment.mjs';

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
const selection = { version: 2, filename: name };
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
    async function withHost(inspect, preload) {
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
            args: [
              ...(preload ? ['--import', preload] : []),
              path.join(path.dirname(script), 'file-review-stdio.mjs'),
              setup,
            ],
            stderr: 'pipe',
          }),
          options,
        );
        return await inspect(async (name, args, refusal) => {
          const result = await host.callTool({ name, arguments: args }, undefined, options);
          const text = result.content[0].text;
          if (refusal) {
            assert(result.isError);
            assert.match(text, refusal);
            return text;
          }
          assert(!result.isError, text);
          return JSON.parse(text);
        });
      } finally {
        await host.close();
      }
    }
    async function checkKey(preview) {
      const exact = { source_digest: digest(original), save_base: preview.save_base };
      const full = { ...selection, ...patch, ...exact, check_only: true };
      const short = await withHost(async (call) => {
        const read = await call('read_exchange_text', selection);
        assert.match(read.edit_ref, /^[0-9a-f]{16}$/);
        assert.equal(read.file.digest, exact.source_digest);
        assert.deepEqual(read.save_base, exact.save_base);
        const partial = await call('read_exchange_text', { ...selection, offset: 0 });
        assert(!('edit_ref' in partial));
        const compact = { ...selection, ...patch, edit_ref: read.edit_ref, check_only: true };
        const check = await call('return_text_edit', full);
        assert.equal(check.operation, 'check');
        assert.equal(check.outcome, 'unknown');
        assert.equal(check.request_key, preview.request_key);
        assert.deepEqual(await call('return_text_edit', compact), check);
        for (const fields of [
          {},
          { source_digest: exact.source_digest },
          { save_base: exact.save_base },
          { edit_ref: read.edit_ref, ...exact },
          { edit_ref: read.edit_ref, source_digest: exact.source_digest },
        ])
          await call('return_text_edit', { ...selection, ...patch, ...fields }, /edit_ref/);
        if (!participant) {
          await call('return_text_edit', { ...compact, filename: 'other.md' }, /edit_ref/);
          for (let i = 0; i < 32; i++) await call('read_exchange_text', selection);
          await call('return_text_edit', compact, /edit_ref/);
        }
        assert.deepEqual(await history(), initial);
        return compact;
      });
      await withHost((call) => call('return_text_edit', short, /edit_ref/));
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
    return {
      run,
      history,
      request,
      api,
      setup,
      grant,
      packet,
      initial,
      exportArgs,
      target,
      checkKey,
      withHost,
    };
  }
  async function checkFollowUp() {
    const work = await seed();
    const scopePath = path.join(root, 'scope.json');
    await write(scopePath, {
      recipient: server.env.LOCAL_PARTICIPANT_LOGIN,
      indices: [0],
      brief: 'Review arrival time.',
      next_action: 'Check audience.',
      expires: Date.now() + 3600000,
    });
    const grant = await work.run(['scope', '2', scopePath]);
    assert.equal(grant.outcome, 'saved');
    assert.equal((await work.run(['scope', '2', scopePath])).grant.id, grant.grant.id);
    const peer = await participantClient(server, grant.grant.id);
    const shared = (await peer.request()).data;
    const answer = await peer.request('/save', {
      workspace_id: project.workspace_id,
      project_id: project.project_id,
      expected: shared.head,
      request_key: randomUUID(),
      kind: 'return',
      basis: shared.items[0].ref,
      message: patch.review,
      next_action: patch.next_action,
      files: [
        upload('sibling.md', 'SIBLING_RETURN'),
        upload(name, expected),
        upload('too-long.txt', 'x'.repeat(32769)),
      ],
    });
    assert.equal(answer.status, 200);
    const state = await work.history();
    const source = state.items.at(-1);
    assert.equal(source.contributor.grant_id, grant.grant.id);
    const question = 'Is arrival by train feasible?';
    const choose = (verb, ...more) => [verb, '3', name, question, ...more];
    const preview = await work.run(choose('preview-follow-up'));
    assert.deepEqual(await work.run(choose('preview-follow-up')), preview);
    assert.deepEqual(preview.original, shared.items[0].ref);
    assert.deepEqual(preview.returned, source.ref);
    assert.deepEqual(preview.save_base, state.head);
    assert.equal(preview.message, 'Follow-up to return v3 for request v2. ' + question);
    assert.equal(preview.previous_review, patch.review);
    assert.equal(preview.suggested_next_action, patch.next_action);
    assert.equal(preview.file.digest, digest(expected));
    assert.deepEqual(Buffer.from(preview.file.text), expected);
    for (const hidden of [
      'SIBLING_RETURN',
      'HIDDEN_ORIGINAL',
      grant.grant.id,
      source.request_key,
      'download',
    ])
      assert(!JSON.stringify(preview).includes(hidden));
    await work.run(['preview-follow-up', '2', name, question], /listed return/);
    await work.run(['preview-follow-up', '3', 'too-long.txt', question], /32 KiB/);
    await work.run(['preview-follow-up', '3', name, ' '], /nonempty/);
    await work.run(['preview-follow-up', '3', name, 'z'.repeat(500)], /500/);
    await work.run(
      ['request-follow-up', '3', name, question + '!', preview.confirmation],
      /preview-follow-up/,
    );
    await work.run(
      ['request-follow-up', '3', 'sibling.md', question, preview.confirmation],
      /preview-follow-up/,
    );
    assert.deepEqual(await work.history(), state);
    const submit = choose('request-follow-up', preview.confirmation);
    const setupBytes = await readFile(work.setup);
    await writeFile(work.setup, setupBytes.toString() + '\n');
    await work.run(submit, /preview-follow-up/);
    await writeFile(work.setup, setupBytes);
    assert.deepEqual(await work.history(), state);

    await work.run(submit, /unconfirmed/, true);
    assert.deepEqual(await readdir(work.setup + '.pending'), [preview.request_key]);
    await work.run(submit, /previous pending/);
    const found = await work.run(['check']);
    assert.equal(found.outcome, 'saved');
    assert.equal(found.request_key, preview.request_key);
    assert.deepEqual(await readdir(work.setup + '.pending'), []);
    await work.run(submit, /preview-follow-up/);
    const after = await work.history();
    assert.deepEqual(
      after.items.map((i) => i.ref.revision),
      [2, 3, 4],
    );
    assert.deepEqual(after.decisions, []);
    const latest = after.items.at(-1);
    assert.equal(latest.kind, 'request');
    assert.equal(latest.basis, null);
    assert.equal(latest.message, preview.message);
    assert.equal(latest.next_action, '');
    assert.equal(latest.files.length, 1);
    assert.equal(latest.files[0].digest, digest(expected));
    assert.deepEqual(
      (await peer.request()).data.items.map((i) => i.ref.revision),
      [2, 3],
    );
    const packet = path.join(root, 'follow-up.json');
    await work.run(['export-edit', '4', name, packet]);
    const next = JSON.parse(await readFile(packet, 'utf8'));
    assert.deepEqual(Buffer.from(next.file.text), expected);
    assert.equal(next.request.message, preview.message);
    assert(!JSON.stringify(next).includes(patch.next_action));
    console.log('PASS exact selected return into a new request, one stored copy, prior grant unchanged');
  }
  await checkFollowUp();
  const base = await seed(),
    second = await seed(),
    invited = await seed(true);
  await invited.run(['preview-follow-up', '3', name, 'Check access.'], /owner task/);
  await invited.run(['request-follow-up', '3', name, 'Check access.', 'invalid'], /owner task/);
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
  await second.withHost(async (call) => {
    const { edit_ref } = await call('read_exchange_text', selection);
    const compact = { ...selection, ...patch, edit_ref };
    await second.request();
    await call('return_text_edit', { ...compact, version: 3 }, /edit_ref/);
    const stale = await call('return_text_edit', { ...compact, check_only: true });
    assert.equal(stale.request_key, observed.request_key);
    assert.equal(stale.outcome, 'unknown');
    assert.equal(stale.retry_allowed, false);
    await call('return_text_edit', compact, /refresh_required|409|changed/);
  });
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
  // Same filename and original bytes, but only the second request is unanswered.
  await base.request();
  await base.withHost(async (call) => {
    const { items } = await call('list_file_requests', {});
    assert.deepEqual(
      items.map((i) => [i.ref.revision, i.request_status]),
      [
        [2, 'return_recorded'],
        [3, undefined],
        [4, 'unanswered'],
      ],
    );
    assert(!('edit_ref' in (await call('read_exchange_text', selection))));
    const current = { ...selection, version: 4 };
    const { edit_ref } = await call('read_exchange_text', current);
    assert.match(edit_ref, /^[0-9a-f]{16}$/);
    const check = { ...patch, edit_ref, check_only: true };
    await call('return_text_edit', { ...selection, ...check }, /edit_ref/);
    assert.equal((await call('return_text_edit', { ...current, ...check })).outcome, 'unknown');
  });
  await invited.withHost(async (call) => {
    const { items } = await call('list_file_requests', {});
    assert.equal(items[0].request_status, 'return_recorded');
    assert(!('edit_ref' in (await call('read_exchange_text', selection))));
  });
  const moved = await seed(true);
  await moved.request();
  await moved.withHost(async (call) => {
    const page = await call('list_file_requests', {});
    assert.equal(page.items.length, 1);
    assert.equal(page.items[0].request_status, 'return_closed');
    assert(!JSON.stringify(page).includes('HIDDEN_'));
    assert(!('edit_ref' in (await call('read_exchange_text', selection))));
  });
  console.log('PASS answered, unanswered and closed request listings and reads');
  const revoked = await seed(true);
  await write(reply, { ...patch, binding: revoked.packet.binding });
  const before = await revoked.run(edit('preview-edit'));
  await revoked.withHost(async (call) => {
    const { edit_ref } = await call('read_exchange_text', selection);
    await projectOk(owner, revoked.api + '/participation/revoke', { grant_id: revoked.grant.id });
    await call('return_text_edit', { ...selection, ...patch, edit_ref }, /./);
  });
  await revoked.run(edit('return-edit', before.confirmation), /./);
  assert.deepEqual(await revoked.history(), revoked.initial);
  const restricted = await seed(true);
  const legacy = restricted.setup + '.review-pending.json';
  const args = {
    ...selection,
    ...patch,
    source_digest: digest(original),
    save_base: restricted.initial.head,
  };
  const pendingNames = async () =>
    (await readdir(root)).filter((n) => n.startsWith(path.basename(restricted.setup) + '.review-pending.'));
  // A refused proposal must leave the participant free to send the corrected
  // edit below. Even an exact check cannot reconcile a malformed Web body.
  await restricted.withHost(async (call) => {
    const { edit_ref } = await call('read_exchange_text', selection);
    for (const [change, reason] of [
      [{ review: ' \t\n' }, /message/],
      [{ next_action: '\u2003' }, /next action/],
      [{ review: 'check\u007f' }, /message/],
      [{ next_action: 'look\u000bhere' }, /next action/],
      [{ replacement: 'arrival\u0000' }, /non-text/],
    ]) {
      const refusal = await call('return_text_edit', { ...selection, ...patch, edit_ref, ...change }, /./);
      assert.deepEqual(await pendingNames(), []);
      assert.match(refusal, reason);
    }
    assert.deepEqual(await restricted.history(), restricted.initial);
  });
  console.log('PASS invalid participant messages and edits leave no recovery file or return');
  await writeFile(legacy, 'PRIVATE_CORRUPT_RECORD');
  await restricted.withHost(async (call) => {
    const message = await call('return_text_edit', args, /recovery record/);
    assert(!message.includes(root) && !message.includes('PRIVATE_CORRUPT_RECORD'));
  });
  assert.equal(await readFile(legacy, 'utf8'), 'PRIVATE_CORRUPT_RECORD');
  await unlink(legacy);
  // Deterministic filesystem errors on both sides of the Web save, also
  // when the test process has permission to write to read-only directories.
  async function blockLocalOperation(method) {
    const preload = path.join(root, method + '.mjs');
    await writeFile(
      preload,
      `import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
const method = ${JSON.stringify(method)};
const original = fs[method];
fs[method] = async (...args) => {
  const target = args[method === 'link' ? 1 : 0];
  if (String(target).includes('.review-pending.') && String(target).endsWith('.json'))
    throw Object.assign(Error('PRIVATE_PATH ' + target), {code: 'EPERM'});
  return original(...args);
};
syncBuiltinESMExports();`,
    );
    return preload;
  }
  const plannedKey = await restricted.withHost(async (call) => {
    const checked = await call('return_text_edit', { ...args, check_only: true });
    assert.equal(checked.outcome, 'unknown');
    const message = await call('return_text_edit', args, /Local participant recovery/);
    assert(!message.includes(root) && !message.includes('PRIVATE_PATH'));
    assert.deepEqual(await pendingNames(), []);
    assert.deepEqual(await restricted.history(), restricted.initial);
    return checked.request_key;
  }, await blockLocalOperation('link'));
  await restricted.withHost(async (call) => {
    const result = await call('return_text_edit', args);
    assert.equal(result.outcome, 'saved');
    assert.equal(result.request_key, plannedKey);
    assert.equal(result.item.files[0].digest, digest(expected));
    assert.match(result.message, /cleanup is unconfirmed/);
    assert(!JSON.stringify(result).includes(root));
    const [journal] = await pendingNames();
    assert.equal(JSON.parse(await readFile(path.join(root, journal))).body.request_key, plannedKey);
  }, await blockLocalOperation('unlink'));
  await restricted.withHost(async (call) => {
    assert.equal((await call('lookup_file_return', { request_key: plannedKey })).outcome, 'saved');
    assert.equal((await pendingNames()).length, 1);
    const result = await call('return_text_edit', { ...args, check_only: true });
    assert.equal(result.outcome, 'saved');
    assert.equal(result.request_key, plannedKey);
    assert.deepEqual(await pendingNames(), []);
    assert.equal((await restricted.history()).items.length, 2);
  });
  console.log('PASS local recovery failure before sending, saved receipt after cleanup failure and fresh reconciliation');
  // A lost stdio acknowledgement must keep the same full operation in
  // the participant journal. A new process recovers only by its durable key.
  const recovered = await seed(true);
  await write(reply, { ...patch, binding: recovered.packet.binding });
  const planned = await recovered.run(edit('preview-edit'));
  const operation = await recovered.withHost(async (call) => {
    const { edit_ref } = await call('read_exchange_text', selection);
    const short = { ...selection, ...patch, edit_ref };
    const loss = JSON.parse(await call('return_text_edit', short, /unconfirmed/));
    assert.equal(loss.request_key, planned.request_key);
    const [journal] = (await readdir(root)).filter((n) =>
      n.startsWith(path.basename(recovered.setup) + '.review-pending.'),
    );
    const retained = JSON.parse(await readFile(path.join(root, journal), 'utf8'));
    assert.equal(retained.body.request_key, loss.request_key);
    assert.deepEqual(retained.body.expected, planned.save_base);
    assert(!JSON.stringify(retained).includes(edit_ref));
    return short;
  }, lost);
  await recovered.withHost(async (call) => {
    const result = await call('lookup_file_return', { request_key: planned.request_key });
    assert.equal(result.outcome, 'saved');
    assert.equal(result.artifacts[0].digest, digest(expected));
    const read = await call('read_exchange_text', { ...selection, version: result.ref.revision });
    assert(!('edit_ref' in read));
    assert(!('edit_ref' in (await call('read_exchange_text', selection))));
    assert.deepEqual(Buffer.from(read.text), expected);
    await call('return_text_edit', operation, /edit_ref/);
    const exact = { ...selection, ...patch, source_digest: digest(original), save_base: planned.save_base };
    const checked = await call('return_text_edit', { ...exact, check_only: true });
    assert.equal(checked.outcome, 'saved');
    assert.equal(checked.request_key, planned.request_key);
  });
  assert.equal((await recovered.history()).items.length, 2);
  assert(
    !(await readdir(root)).some((n) => n.startsWith(path.basename(recovered.setup) + '.review-pending.')),
  );
  console.log(
    'PASS session edit references, exact keys, expiry, stale reads, permission checks and recovery',
  );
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
