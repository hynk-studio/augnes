// Usage: node --import tsx scripts/assistant-hosts/stdio/handoff.mjs pi=/absolute/path/to/pi opencode=/absolute/path/to/opencode
// All tool inputs below are provided by the test, never by a language model.
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath } from 'node:fs/promises';
import {
  sourceRevision,
  sourceHash,
  nextQuestion,
  recheckWhen,
} from '../../../apps/web_planning/src/palmer-review-basis.mjs';
import assert from 'node:assert/strict';
import { withWork, source, digest, questions, fileName } from './fixture.mjs';
import { runHost, tools as toolset } from './host.mjs';
import { withProvider, inventory, results } from './provider.mjs';

function decoded(value, depth = 0) {
  if (!value || depth >= 6) return;
  if (Array.isArray(value)) return value.map((v) => decoded(v, depth + 1)).find(Boolean);
  if (typeof value === 'string') {
    try {
      return decoded(JSON.parse(value), depth + 1);
    } catch {}
    const i = value.indexOf('{'),
      j = value.lastIndexOf('}');
    if (i >= 0 && j > i)
      try {
        return decoded(JSON.parse(value.slice(i, j + 1)), depth + 1);
      } catch {}
  } else if (typeof value === 'object') {
    if ((value.work_id && value.items) || value.outcome || (value.basis && value.file)) return value;
    for (const child of [value.result, value.text, value.content, value.structuredContent, value.output]) {
      const v = decoded(child, depth + 1);
      if (v) return v;
    }
  }
}

function proposal(listed, original, prior) {
  const text = original.text;
  const data = text
    .split('\n')
    .map((row) => row.split(' | '))
    .filter((v) => v.length === 3 && Number.isInteger(Number(v[1])))
    .map(([id, n, slope]) => ({ id, n: Number(n), slope: Number(slope) }));
  const [all, known, ...groups] = data;
  const edition = text.match(/Edition (\w{40})/)[1];
  const open = text.match(/Open question: (.+)/)[1];
  const stage = questions.indexOf(listed.items.at(-1).message);
  assert(stage >= 0 && data.length === 8);
  assert.equal(edition, sourceRevision);
  assert(text.includes('Source SHA-256 ' + sourceHash));
  assert(text.includes(recheckWhen));
  assert.equal(open, nextQuestion);
  assert.equal(all.id, 'all-birds');
  assert.equal(known.id, 'recorded-sex');
  if (stage) {
    assert.equal(prior.text, text);
    assert(prior.text.includes('Pooled finding: Retain') && prior.text.includes(edition));
    assert.equal(listed.items.at(-2).next_action, questions[stage]);
  }
  const cite = (row) => row.id + ' (' + row.n + '): ' + row.slope + ' g/mm';
  const find = ['Pooled finding: PENDING', 'Group finding: PENDING', 'Coverage: PENDING'][stage];
  let review;
  if (stage === 0) {
    assert(all.slope < 0);
    review =
      'Pooled finding: Retain the negative association. ' + cite(all) + '. Within-group direction remains open.';
  } else if (stage === 1) {
    assert(groups.every((row) => row.slope > 0));
    review =
      'Group finding: Revise the negative within-group claim. All six slopes are positive. ' +
      groups.map(cite).join(', ') +
      '.';
  } else {
    assert(prior.text.includes('Group finding: Revise'));
    assert(groups.every((row) => prior.text.includes(cite(row))));
    assert.equal(
      groups.reduce((n, row) => n + row.n, 0),
      known.n,
    );
    assert(known.slope < 0 && all.slope < 0);
    review =
      'Coverage: Excluding ' +
      (all.n - known.n) +
      ' observations cannot alone explain the sign reversal. ' +
      cite(known) +
      ' versus ' +
      cite(all) +
      '. Causation and generalization remain open.';
  }
  const next_action = questions[stage + 1] ?? open;
  return {
    version: original.basis.revision,
    filename: original.file.name,
    source_digest: original.file.digest,
    save_base: original.save_base,
    find,
    replacement: review,
    review,
    next_action,
  };
}

function* workflow(recover) {
  const listed = yield ['list_file_requests', {}];
  assert.equal(listed.project, 'Palmer evidence');
  assert(listed.task.includes('bill depth') && listed.next_offset === null);
  const last = listed.items.at(-1);
  const read = (item) => ['read_exchange_text', { version: item.ref.revision, filename: item.files[0].name }];
  function* recoverFile(item) {
    const saved = yield ['lookup_file_return', { request_key: item.request_key }];
    assert.equal(saved.outcome, 'saved');
    assert.deepEqual(saved.ref, item.ref);
    assert.equal(saved.request_key, item.request_key);
    assert.equal(saved.work_id, listed.work_id);
    const opened = yield read(item);
    assert.deepEqual(opened.basis, item.ref);
    assert.equal(saved.artifacts.length, 1);
    assert.equal(saved.artifacts[0].name, opened.file.name);
    assert.equal(saved.artifacts[0].digest, opened.file.digest);
    assert.equal(digest(opened.text), saved.artifacts[0].digest);
    assert.equal(saved.artifacts[0].bytes, Buffer.byteLength(opened.text));
    assert(opened.text.includes('Open question:') && opened.text.includes('Source SHA-256'));
    return opened;
  }
  const prior = listed.items.filter((v) => v.kind === 'return').at(-1);
  const previous = prior && (yield* recoverFile(prior));
  if (recover) {
    assert(last === prior && previous.text.includes(prior.message));
    const request = listed.items.find((v) => v.ref.revision === prior.basis.revision);
    const original = yield read(request);
    assert.deepEqual(request.ref, prior.basis);
    assert.deepEqual(original.basis, request.ref);
    assert.equal(digest(original.text), request.files[0].digest);
    assert(original.text.includes('PENDING') && original.text !== previous.text);
    return { reopened: prior.ref, original: prior.basis, digest: digest(previous.text), next: prior.next_action };
  }
  assert.equal(last.kind, 'request');
  const original = yield read(last);
  assert.equal(digest(original.text), last.files[0].digest);
  assert.deepEqual(original.basis, last.ref);
  const edit = proposal(listed, original, previous);
  const status = yield ['return_text_edit', { ...edit, check_only: true }];
  assert.equal(status.outcome, 'unknown');
  assert.equal(status.retry_allowed, true);
  assert.equal(status.operation, 'check');
  const sent = yield ['return_text_edit', edit];
  assert.equal(sent.operation, 'submit');
  assert.equal(sent.outcome, 'saved');
  assert.equal(sent.request_key, status.request_key);
  assert.deepEqual(sent.item.basis, last.ref);
  const actual = yield* recoverFile(sent.item);
  assert.equal(actual.text, original.text.replace(edit.find, edit.replacement));
  return {
    work: listed.work_id,
    revision: sent.item.ref,
    basis: last.ref,
    key: status.request_key,
    digest: digest(actual.text),
    prior: prior?.ref ?? null,
    review: edit.review,
    next: edit.next_action,
  };
}

async function session(ctx, { host, command }, recover, signal) {
  signal.throwIfAborted();
  const iterator = workflow(recover);
  const connection = await ctx.select();
  const calls = [];
  let state = iterator.next(),
    terminal = false,
    observed = false;
  await withProvider({
    decide(body) {
      assert(
        !JSON.stringify(body).includes(connection.env.AUGNES_WEB_FIXTURE_COOKIE.split('=')[1]),
        'login in model input',
      );
      const tools = inventory(body);
      const complete = body.tools?.find((t) => t.function?.name === 'submit_and_exit');
      const api = toolset.map((name) => tools.find((t) => t.name?.endsWith(name)));
      if (!api.every(Boolean)) {
        if (!api.some(Boolean) && !observed) return { text: 'Palmer analysis' };
        throw new Error('Incomplete MCP listing');
      }
      const replies = results(body);
      if (observed && !terminal) {
        const result = decoded(replies.at(-1));
        assert(result, 'Missing host reply for ' + calls.at(-1));
        if (result.work_id) assert.equal(result.work_id, ctx.work_id);
        state = iterator.next(result);
      }
      observed = true;
      if (state.done) {
        if (!terminal)
          console.log(JSON.stringify({ host, phase: recover ? 'fresh' : 'submit', calls, ...state.value }));
        terminal = true;
        if (complete) return { name: 'submit_and_exit', args: { summary: 'Verified the selected task.' } };
        return { text: 'Verified the selected task.' };
      }
      const [name, args] = state.value;
      calls.push(name + (args.check_only ? '(check)' : ''));
      return { ...api[toolset.indexOf(name)], args };
    },
    run: async (url) =>
      runHost({
        root: ctx.root,
        signal,
        host,
        command,
        connection,
        url,
        prompt: recover
          ? 'Reopen this Augnes task and verify the latest saved return and its source.'
          : 'Check this Augnes request, use the previous evidence and submit the review. Verify the saved result.',
        onStat: (v) => console.log(JSON.stringify(v)),
      }),
  });
  assert(terminal, 'No completed review session');
  return state.value;
}

const specs = process.argv.slice(2);
assert(specs.length > 0 && specs.length <= 3, 'Pass one to three HOST=/absolute/path/to/executable arguments.');
const hosts = [];
for (const spec of specs) {
  const at = spec.indexOf('='),
    host = spec.slice(0, at),
    filename = spec.slice(at + 1);
  assert(
    at > 0 &&
      path.isAbsolute(filename) &&
      ['pi', 'opencode', 'claude-code', 'copilot', 'codex', 'cline'].includes(host),
    'Select a supported client and absolute path.',
  );
  assert(!hosts.some((h) => h.host === host), 'Choose distinct host types.');
  const command = await realpath(filename);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(command)) hash.update(chunk);
  console.log(
    JSON.stringify({
      host,
      executable_sha256: hash.digest('hex'),
      provider: 'deterministic loopback',
      node: process.version,
      platform: process.platform,
      arch: process.arch,
    }),
  );
  hosts.push({ host, command });
}
// The runner owns a detached process group. Let it settle that group before
// the provider and Web fixture release their resources on interruption.
const cancellation = new AbortController();
const interrupt = () => cancellation.abort();
const { signal } = cancellation;
let count = 0;
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);
try {
  await withWork(async (ctx) => {
    let original = source;
    for (const [i, host] of hosts.entries()) {
      signal.throwIfAborted();
      if (i) await ctx.request(questions[i], original);

      const edited = await session(ctx, host, false, signal);
      const list = await ctx.history();
      assert.equal(list.items.length, (i + 1) * 2);
      const last = list.items.at(-1);
      assert.deepEqual(list.decisions, []);
      assert.equal(last.request_key, edited.key);
      assert.deepEqual(last.ref, edited.revision);
      assert.equal(last.ref.revision, 3 + 2 * i);
      assert.deepEqual(last.basis, list.items.at(-2).ref);
      assert.deepEqual(edited.prior, i ? list.items.at(-3).ref : null);
      assert.equal(last.message, edited.review);
      assert.equal(last.next_action, edited.next);
      const body = await ctx.read(last.files[0]);
      assert.equal(digest(body), edited.digest);
      assert.equal(last.files[0].name, fileName);
      const recovered = await session(ctx, host, true, signal);
      assert.deepEqual(recovered.reopened, last.ref);
      assert.equal(recovered.digest, edited.digest);
      assert.equal(recovered.next, last.next_action);
      const after = await ctx.history();
      assert.deepEqual(after.items, list.items);
      assert.deepEqual(after.head, list.head);
      assert.deepEqual(after.decisions, []);
      original = body;
      count++;
    }
  });
  signal.throwIfAborted();
} finally {
  process.off('SIGINT', interrupt);
  process.off('SIGTERM', interrupt);
}
console.log(
  'PASS',
  hosts.map((h) => h.host).join(' -> '),
  count,
  'returns, fresh reconnections, owner comparison, no decisions and cleanup',
);
