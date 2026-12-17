import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { adapter, withAgentHost } from './agent-host-fixture.mjs';
import { independent, successor, grant, feedback, op } from './web-planning-agent-research-fixture.mjs';
import { researchPresets } from '../apps/web_planning/src/agent-research-contract.ts';
import { calculateFits } from '../apps/web_planning/src/agentic-review-data.mjs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { evidencePage, labeledTable } from '../apps/augnes_apps/scripts/agent-host-evidence.mjs';
import { recipientFailure } from '../apps/augnes_apps/scripts/agent-host-connection.mjs';

const refused = field => ({ error: 'public_material_not_publishable', field, hint: 'Do not echo this value.' });
for (const [source, target] of [
  ['review.evidence[0].result', 'evidence'], ['review.claims[0].before', 'before'], ['review.claims[0].after', 'after'],
  ['review.next_question', 'next_question'], ['review.recheck_when', 'recheck_when'],
  ['uncertainty', 'uncertainty'], ['verification', 'verification'],
]) {
  const error = recipientFailure(422, refused(source), 'result').info;
  assert.equal(error.field, target);
  assert.equal(error.status, 422);
  assert(!JSON.stringify(error).includes('Do not echo'));
}
for (const field of ['__proto__', 'review.claims[1].after', 'Do not echo', null, ['verification']]) {
  const error = recipientFailure(422, refused(field), 'result').info;
  assert(!('field' in error));
  assert(!JSON.stringify(error).includes('Do not echo'));
}
assert(!('field' in recipientFailure(403, refused('verification'), 'result').info));
assert(!('field' in recipientFailure(422, refused('verification'), 'offer').info));

const require = createRequire(adapter);
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;

const csv = 'Date,None,A,B\r\n20261201,41.85,37.83,\r\n';
assert.deepEqual(labeledTable(csv), { format: 'simple-csv', records: [[
  { column: 'Date', value: '20261201' }, { column: 'None', value: '41.85' },
  { column: 'A', value: '37.83' }, { column: 'B', value: '' },
]] });
assert.equal(labeledTable('Name\tMass (g)\na\t0123\nb\t0').records[0][1].value, '0123');
for (const text of ['x,y\na', 'x,x\n1,2', 'x,\n1,2', 'a,b\n"x,y",z', 'x,y\na,1\nb,2,3',
  'x, y\na,b', 'first line\nsecond line', 'x,y\n' + 'a,b\n'.repeat(9)]) assert.equal(labeledTable(text), undefined);
for (const limit of [3072, 4096]) for (const split of ['\r\n', '🐧', 'é']) {
  const large = 'b'.repeat(limit - 1) + split + 'x'.repeat(limit - 10);
  const a = evidencePage(large, 0, limit);
  const b = evidencePage(large, a.end, limit);
  assert.equal(a.end, limit - 1);
  assert.equal(a.text + b.text, large);
  assert.equal(b.end, Buffer.byteLength(large));
}
console.log('PASS literal table cells, ambiguous formats omitted and complete UTF-8 page boundaries');
async function readPages(call, name, args, expected) {
  const json = JSON.stringify(expected);
  const digest = createHash('sha256').update(json).digest('hex');
  let content = '', page = 'first', next;
  do {
    const reply = await call(name, { ...args, page });
    assert.equal(reply.view, 'json');
    assert.equal(reply.part.offset, Buffer.byteLength(content));
    assert.equal(reply.part.bytes, Buffer.byteLength(reply.content));
    assert(reply.part.bytes > 0 && reply.part.bytes <= 3072);
    assert.equal(reply.sha256, digest);
    assert.equal(reply.bytes, Buffer.byteLength(json));
    assert.equal(reply.version, expected.version);
    assert.equal(reply.publication_id, expected.publication_id);
    assert.equal(reply.application_id, expected.application_id);
    assert(!reply.evidence_ref);
    content += reply.content;
    page = reply.part.next;
    assert.equal(reply.part.remaining_bytes, reply.bytes - Buffer.byteLength(content));
    assert.equal(reply.part.remaining_bytes > 0, page !== null);
    if (page !== null) {
      assert.match(page, /^[a-f0-9]{16}$/);
      const follow = reply.continue_with;
      assert.equal(follow.tool, name);
      assert.deepEqual(follow.arguments, { ...args, page });
      next ??= page;
    } else assert.equal(reply.continue_with, undefined);
    assert(content.length <= json.length);
  } while (page !== null);
  assert.equal(content, json);
  assert.deepEqual(JSON.parse(content), expected);
  return next;
}
async function session(config, run) {
  const client = new Client({ name: 'independent-host-check', version: '1' });
  const transport = new StdioClientTransport({ ...config, cwd: root, stderr: 'pipe' });
  const options = { timeout: 20000 };
  try {
    await client.connect(transport, options);
    const tools = (await client.listTools()).tools;
    await run(async (name, args = {}, refusal) => {
      const result = await client.callTool({ name, arguments: args }, undefined, options);
      assert(!JSON.stringify(result).includes(config.env.AUGNES_AGENT_ACCESS_TOKEN));
      const text = result.content[0].text;
      if (refusal) {
        assert(result.isError);
        assert.match(text, refusal);
      } else assert(!result.isError, text.slice(0, 200));
      return text.startsWith('{') ? JSON.parse(text) : text;
    }, tools);
  } finally { await client.close(); }
}

await withAgentHost(root, async ({ fixture, calls, connection, palmer, faults }) => {
  const basis = researchPresets()[0].basis;
  const writer = ['--write', '--evidence', palmer];
  const invite = async (call, offer = 'I can verify the grouped trend.') => {
    const directory = await call('find_open_requests', { q: 'Palmer' });
    const { publication_id } = directory.projects[0];
    const brief = await call('read_public_request', { publication_id });
    assert.equal(brief.summary.need, directory.projects[0].open_question);
    const other = (brief.offer_ref[0] === '0' ? '1' : '0') + brief.offer_ref.slice(1);
    const wrong = await call('prepare_offer', { offer_ref: other, offer: 'Check the trend.' }, /unknown_reference/);
    assert.equal(wrong.field, 'offer_ref');
    assert.equal(wrong.read_tool, 'read_public_request');
    const proposal = await call('prepare_offer', { offer_ref: brief.offer_ref, offer });
    assert.equal(proposal.outcome, 'preview');
    const receipt = await call('confirm_operation', { confirmation: proposal.confirmation });
    assert.equal(receipt.key, proposal.input.operation_id);
    assert.equal(receipt.outcome, 'saved');
    assert.equal(receipt.result.application.status, 'pending');
    return receipt.key;
  };
  let participant, publication, first, digest, stale, lostKey, fields, previousPage;
  await session(connection(independent, writer), async call => {
    // Two multibyte excerpts make the later list span several activity parts.
    first = await invite(call, 'I can verify the grouped trend. ' + '🐧'.repeat(160));
    const mine = await call('my_applications');
    participant = mine.subject.participant_id;
    publication = { publication_id: mine.items[0].publication_id };
    // A well-formed cursor can hide the only offer even on a first call.
    assert.equal(mine.items.length, 1);
    const cursor = publication.publication_id;
    const before = calls.length;
    const tail = await call('my_applications', { cursor });
    assert.deepEqual(tail.items, []);
    assert.equal(tail.next, null);
    assert.equal(tail.index_window?.after, cursor);
    assert.deepEqual(tail.index_window.restart, { cursor: 'first' });
    assert.deepEqual(await call('my_applications', tail.index_window.restart), mine);
    assert.equal(calls.length, before + 2);
    await readPages(call, 'my_applications', { cursor }, tail);
    console.log('PASS empty continuation distinguished from an empty index, explicit restart and no hidden reads');
    assert.deepEqual((await call('read_research', publication)).actions, []);
    await call('read_evidence', { ...publication, version: 1 }, /permission_changed/);
    await fixture.palmer.owner(first, grant(0, basis));
    const read = await call('read_evidence', { ...publication, version: 1 });
    const { rows } = await calculateFits(Buffer.from(read.content));
    assert.equal(rows.length, 8);
    const page = cursor => call('read_evidence', { ...publication, version: 1, page: cursor });
    const start = await page('first');
    assert(start.part.next && !start.evidence_ref);
    assert.equal(start.part.offset, 0);
    previousPage = start.part.next;
    const repeated = await page(previousPage);
    let joined = '', part = start;
    for (let i = 0; i < 12; i++) {
      assert.equal(part.part.offset, Buffer.byteLength(joined));
      assert.equal(part.part.bytes, Buffer.byteLength(part.content));
      assert.equal(part.bytes, read.bytes);
      assert.deepEqual(part.basis, read.basis);
      if (i === 1) assert.equal(part.content, repeated.content);
      joined += part.content;
      if (!part.part.next) break;
      assert(!part.evidence_ref);
      part = await page(part.part.next);
    }
    assert.equal(part.part.next, null);
    assert.equal(joined, read.content);
    assert.match(part.evidence_ref, /^[a-f0-9]{16}$/);
    assert(!read.table);
    fields = { evidence_ref: read.evidence_ref, category: 'analysis', method: 'slope_comparison',
      before: 'A pooled slope characterizes all groups.', after: 'The grouped and pooled signs differ.',
      evidence: 'The pooled slope is ' + rows[0].slope + ' g/mm. Positive groups: ' + rows.slice(2).filter(r => r.slope > 0).length,
      verification: 'Fitted the pooled sample and species and sex groups.',
      uncertainty: 'Some birds have no recorded sex.', next_question: 'Does restricting the pool reverse the sign?',
      recheck_when: 'An updated measurement table becomes available.' };
    const attempts = calls.length;
    const wrong = await call('prepare_result', { ...fields, evidence_ref: previousPage }, /unknown_reference/);
    assert.equal(wrong.field, 'evidence_ref');
    assert.equal(wrong.read_tool, 'read_evidence');
    assert(!JSON.stringify(wrong).includes(previousPage));
    assert.equal(calls.length, attempts);
    await call('prepare_result', { ...fields, evidence_ref: basis.sha256 }, /evidence_ref/);
    // An evidence handle is local to the preview. A later reviewer needs
    // observations and the bound source, even if publication is off.
    for (const field of ['evidence', 'verification', 'before', 'after', 'uncertainty', 'next_question', 'recheck_when', 'method']) {
      const input = { ...fields, [field]: field === 'method'
        ? 'check_' + read.evidence_ref
        : fields[field] + ' from evidence_ref ' + read.evidence_ref };
      const failure = await call('prepare_result', input, /temporary_evidence_reference/);
      assert.equal(failure.field, field);
      assert(!JSON.stringify(failure).includes(read.evidence_ref));
      assert(!failure.key && !failure.confirmation && !failure.input);
    }
    const citation = 'Pooled result from SHA-256 ' + basis.sha256 + '. ' + fields.evidence;
    const durable = await call('prepare_result', { ...fields, evidence: citation });
    assert.equal(durable.input.review.evidence[0].result, citation);
    assert.deepEqual(durable.input.review.source, { revision: basis.revision, sha256: basis.sha256 });
    assert.equal(calls.length, attempts);
    console.log('PASS local evidence handles kept out of review text, unchanged citation and no network request');
    const paged = await call('prepare_result', { ...fields, evidence_ref: part.evidence_ref });
    assert.deepEqual(paged.input.review.source, { revision: basis.revision, sha256: basis.sha256 });
    await call('prepare_result', { ...fields, successor_consent: true }, /consent_not_enabled/);
    await call('prepare_result', { ...fields, publication_consent: true }, /consent_not_enabled/);
    const preview = await call('prepare_result', fields);
    assert.equal(preview.input.publication_consent, false);
    assert.equal(preview.input.successor_consent, false);
    assert.equal(preview.input.review.source.sha256, basis.sha256);
    const rejected = await call('prepare_result', { ...fields, verification: 'Contact nobody@example.test' });
    const denied = await call('confirm_operation', { confirmation: rejected.confirmation }, /public_material_not_publishable/);
    assert.equal(denied.key, rejected.input.operation_id);
    assert.equal(denied.outcome, 'unconfirmed');
    assert.equal(denied.status, 422);
    assert(!JSON.stringify(denied).includes('nobody'));
    if ('field' in denied) assert.equal(denied.field, 'verification');
    assert.equal((await call('read_research', publication)).version, 1);
    console.log('PASS rejected research text, unchanged version and operation key, field', denied.field ?? 'unavailable');
    stale = { confirmation: preview.confirmation };
    faults.loseNextReceipt = true;
    const lost = await call('confirm_operation', stale, /unconfirmed/);
    assert.equal(lost.key, preview.input.operation_id);
    assert.equal(lost.status, 503);
    lostKey = lost.key;
  });
  console.log('PASS public discovery, signed offer, permission, verified Palmer CSV, consent and lost receipt');
  await session(connection(independent, [...writer, '--participant', participant]), async call => {
    const expired = await call('confirm_operation', stale, /unknown_reference/);
    assert.equal(expired.read_tool, undefined);
    assert.equal(expired.field, undefined);
    const mine = await call('my_applications');
    const state = await call('read_research', { publication_id: mine.items[0].publication_id });
    assert.equal(state.result_attribution.participant_id, participant);
    assert.equal(state.events.filter(e => e.kind === 'result').length, 1);
    assert.equal(state.events.at(-1).operation_id, lostKey);
    digest = state.events.at(-1).result_digest;
    await fixture.palmer.owner(first, feedback(2, digest, 'partial', 'Check the restriction separately.'));
    const decision = await call('read_research', publication);
    assert.equal(decision.events.at(-1).reason, 'Check the restriction separately.');
    await fixture.palmer.owner(first, grant(3, basis));
  });
  await session(connection(independent), async (call, tools) => {
    assert(tools.length === 5 && tools.every(t => t.annotations.readOnlyHint));
    await call('read_evidence', { ...publication, version: 4 }, /evidence_unavailable/);
    await call('confirm_operation', stale, /not found/);
    await call('read_research', { ...publication, url: 'https://example.test/' }, /[Uu]nrecognized|[Ii]nvalid/);
  });
  await session(connection(independent, [...writer, '--permit-successor-consent']), async call => {
    const read = await call('read_evidence', { ...publication, version: 4 });
    const wrong = await call('read_evidence', { ...publication, version: 4, page: previousPage }, /unknown_reference/);
    assert.equal(wrong.field, 'page');
    assert.equal(wrong.read_tool, 'read_evidence');
    const part = await call('read_evidence', { ...publication, version: 4, page: 'first' });
    const edit = { ...fields, evidence_ref: read.evidence_ref, successor_consent: true };
    await call('prepare_result', { ...edit, publication_consent: true }, /consent_not_enabled/);
    const proposal = await call('prepare_result', edit);
    assert.equal(proposal.input.successor_consent, true);
    assert.equal(proposal.input.publication_consent, false);
    await fixture.palmer.owner(first, op(4, 'revoke', { message: 'Stop this review.' }));
    await call('read_evidence', { ...publication, version: 4, page: part.part.next }, /permission_changed/);
    const denied = await call('confirm_operation', { confirmation: proposal.confirmation }, /409/);
    assert.equal(denied.key, proposal.input.operation_id);
    const state = await call('read_research', publication);
    assert.deepEqual(state.actions, []);
    assert.equal(state.events.filter(e => e.kind === 'result').length, 1);
  });
  await fixture.palmer.owner(first, grant(5, basis));
  let shared;
  await session(connection(independent, [...writer, '--permit-successor-consent']), async call => {
    const read = await call('read_evidence', { ...publication, version: 6 });
    const { rows } = await calculateFits(Buffer.from(read.content));
    const proposal = await call('prepare_result', { ...fields, evidence_ref: read.evidence_ref,
      before: fields.next_question, after: 'The recorded-sex pool still has a negative slope.',
      evidence: 'Recorded-sex slope for ' + rows[1].n + ' birds: ' + rows[1].slope + ' g/mm.',
      next_question: 'Which other factors might change this trend?', successor_consent: true });
    const confirmed = await call('confirm_operation', { confirmation: proposal.confirmation });
    assert.equal(confirmed.outcome, 'saved');
    shared = confirmed.result.events.at(-1);
    assert.equal(confirmed.key, proposal.input.operation_id);
    assert.equal(shared.operation_id, confirmed.key);
    assert.match(shared.result_digest, /^sha256:[0-9a-f]{64}$/);
    assert.equal(confirmed.result.result_attribution.participant_id, participant);
    assert.equal(shared.successor_consent, true);
    assert.equal(shared.publication_consent, false);
    assert.deepEqual(shared.review, proposal.input.review);
  });
  await session(connection(independent), async call => {
    const current = await call('read_research', publication);
    assert.deepEqual(current.events.at(-1), shared);
    assert.equal(current.result_attribution.participant_id, participant);
    const next = await readPages(call, 'read_research', publication, current);
    assert(next);
    await call('my_applications', { page: next }, /unknown_reference/);
    await readPages(call, 'my_applications', {}, await call('my_applications'));
  });
  await session(connection(successor, writer), async call => {
    const second = await invite(call);
    const thread = await call('read_research', publication);
    assert.equal(thread.predecessor, null);
    assert.notEqual(thread.subject.participant_id, participant);
    await fixture.palmer.owner(second, grant(0, basis, digest), 409);
    // Force a second page with multibyte text, independent of the wording of the example review.
    const message = 'Check the reported signs. ' + '🐧'.repeat(420);
    await fixture.palmer.owner(second, { ...grant(0, basis, shared.result_digest), message });
    const handoff = await call('read_research', publication);
    assert.equal(handoff.predecessor.result_digest, shared.result_digest);
    assert.deepEqual(handoff.predecessor.review, shared.review);
    const next = await readPages(call, 'read_research', publication, handoff);
    assert(next);
    await call('read_evidence', { ...publication, version: 1, page: next }, /unknown_reference/);
    const pending = await call('read_evidence', { ...publication, version: 1, page: 'first' });
    assert(!pending.evidence_ref);
    assert.equal(pending.owner_message, message);
    await call('read_research', { ...publication, page: pending.part.next }, /unknown_reference/);
    for (const hidden of [participant, first, lostKey, digest, shared.operation_id]) assert(!JSON.stringify(handoff).includes(hidden));
    await fixture.palmer.owner(second, op(1, 'revoke', { message: 'Sharing has ended.' }));
    const refusal = await call('read_research', { ...publication, page: next }, /page_mismatch/);
    assert(!JSON.stringify(refusal).includes(shared.result_digest));
    assert(!('content' in refusal));
    assert.equal((await call('read_research', publication)).predecessor, null);
    await call('read_evidence', { ...publication, version: 1, page: pending.part.next }, /permission_changed/);
  });
  console.log('PASS complete activity pages, current owner message, distinct cursors and stopped disclosure');
  await session(connection(successor, ['--participant', participant]), call => call('my_applications', {}, /participant_mismatch/));
  await session(connection(independent, [], { exp: 1 }), call => call('my_applications', {}, /401/));
  const before = calls.length;
  for (const bad of [{ aud: 'https://example.test/api/agent-applications' }, { sub: successor },
    { act: { sub: 'user_example' } }, { scope: 'augnes:offer' }]) {
    await assert.rejects(session(connection(independent, [], bad), () => assert.fail('server started')), /closed/i);
  }
  assert.equal(calls.length, before);
  assert.equal(calls.filter(c => c.method === 'POST' && c.status === 422).length, 1);
  assert.equal(calls.filter(c => c.method === 'POST' && c.status !== 422).length, 5);
  console.log('PASS saved review ID, digest, credit, separate consents, selected predecessor and end of sharing');
  const watch = { publication_id: fixture.watch.id };
  const area = researchPresets()[1].basis;
  const entry = await fixture.visit('/public-entry.json');
  const { comparison } = await fixture.visit(entry.news_watch.archived_comparison_url);
  const areaCsv = comparison.evidence.find(e => e.sha256 === area.sha256).csv;
  const tableFile = path.join(root, 'area.csv');
  await writeFile(tableFile, areaCsv, { mode: 0o600, flag: 'wx' });
  await session(connection(independent, [...writer, '--evidence', tableFile]), async (call, tools) => {
    const brief = await call('read_public_request', watch);
    const { AjvJsonSchemaValidator } = require('@modelcontextprotocol/sdk/validation/ajv');
    const validator = new AjvJsonSchemaValidator();
    const accepts = name => validator.getValidator(tools.find(t => t.name === name).inputSchema);
    const query = accepts('find_open_requests');
    const propose = accepts('prepare_offer');
    const index = accepts('my_applications');
    assert(index({}).valid && index({ cursor: 'first' }).valid);
    assert(index({ cursor: watch.publication_id }).valid);
    assert(!index({ cursor: 'not-a-cursor' }).valid);
    assert(query({ q: '🐧'.repeat(120) }).valid);
    assert(!query({ q: '🐧'.repeat(121) }).valid);
    assert(!query({ q: 'two\nlines' }).valid);
    assert(propose({ offer_ref: brief.offer_ref, offer: '🐧'.repeat(500) }).valid);
    assert(!propose({ offer_ref: brief.offer_ref, offer: '🐧'.repeat(501) }).valid);
    await call('find_open_requests', { q: '🐧'.repeat(120) });
    const reads = calls.length;
    await call('my_applications', { cursor: 'not-a-cursor' }, /invalid|validation/i);
    await call('find_open_requests', { q: '🐧'.repeat(121) }, /invalid|validation/i);
    await call('find_open_requests', { q: 'two\nlines' }, /invalid|validation/i);
    await call('prepare_offer', { offer_ref: brief.offer_ref, offer: '🐧'.repeat(501) }, /offer/);
    assert.equal(calls.length, reads);
    const proposal = await call('prepare_offer', { offer_ref: brief.offer_ref, offer: '🐧'.repeat(500) });
    const offer = await call('confirm_operation', { confirmation: proposal.confirmation });
    await fixture.watch.owner(offer.key, grant(0, area));
    await fixture.palmer.owner(first, feedback(7, shared.result_digest, 'partial', 'Check the remaining uncertainty.'));
    await fixture.palmer.owner(first, grant(8, basis));
    const start = await call('read_evidence', { ...publication, version: 9, page: 'first' });
    await call('read_evidence', { ...watch, version: 1, page: start.part.next }, /page_mismatch/);
    const history = await call('read_research', { ...publication, page: 'first' });
    assert(history.part.next);
    await call('read_research', { ...watch, page: history.part.next }, /page_mismatch/);
  });
  await session(connection(independent, ['--evidence', tableFile]), async call => {
    const all = await call('my_applications', { cursor: 'first' });
    assert.equal(all.items.length, 2);
    assert(!all.index_window);
    const cursor = all.items[0].publication_id;
    const later = await call('my_applications', { cursor });
    assert.deepEqual(later.items, all.items.slice(1));
    assert.equal(later.index_window.after, cursor);
    const split = await readPages(call, 'my_applications', {}, all);
    assert(split, 'The two-offer fixture should exceed the 3,072 byte part limit.');
    await call('my_applications', { cursor, page: split }, /page_mismatch/);
    // A nonempty cursor can still leave more than one part to read.
    const start = { cursor: '00000000-0000-4000-8000-000000000000' };
    const window = await call('my_applications', start);
    assert.deepEqual(window.items, all.items);
    assert(await readPages(call, 'my_applications', start, window));
    const raw = await call('read_evidence', { ...watch, version: 1 });
    assert.equal(raw.content, areaCsv);
    assert.deepEqual(raw.basis, area);
    assert.deepEqual(raw.table, labeledTable(areaCsv));
    assert.equal(raw.table.records[0].find(c => c.column === 'D1').value, '37.83');
    assert(!raw.evidence_ref);
    const page = await call('read_evidence', { ...watch, version: 1, page: 'first' });
    assert.deepEqual(page.part, { offset: 0, bytes: raw.bytes, next: null });
    assert(!page.evidence_ref);
  });
  console.log('PASS paged Palmer source, final-page preview, stale permission, cross-request refusal and dated table labels');
  await session(connection(independent, ['--write', '--evidence', tableFile]), async call => {
    const { limits } = await call('read_research', watch);
    const { evidence_ref } = await call('read_evidence', { ...watch, version: 1 });
    const preview = (changes, refusal) => call('prepare_result', { ...fields, evidence_ref, ...changes }, refusal);
    const count = calls.length;
    await preview({ verification: '🐧'.repeat(501) }, /verification/);
    assert.equal((await preview({ verification: '🐧'.repeat(500) })).outcome, 'preview');
    // Fill the remaining byte budget without changing the number of UTF-16 code units.
    const row = '∑'.repeat(1000);
    const wide = { before: 'x'.repeat(2000), after: row + row, evidence: row,
      verification: row, uncertainty: row, next_question: row, recheck_when: row };
    const first = await preview(wide);
    const extra = limits.resultBytes - Buffer.byteLength(JSON.stringify(first.input));
    assert(extra > 0 && extra < wide.before.length);
    const sized = n => ({ ...wide, before: 'é'.repeat(n) + wide.before.slice(n) });
    const over = await preview(sized(extra + 1), /research_too_large/);
    assert.equal(over.limit_bytes, limits.resultBytes);
    assert.equal(over.input_bytes, limits.resultBytes + 1);
    assert(!over.confirmation && !over.key && !JSON.stringify(over).includes('∑'));
    const fit = await preview(sized(extra));
    assert.equal(Buffer.byteLength(JSON.stringify(fit.input)), limits.resultBytes);
    assert.equal(calls.length, count);
    const saved = await call('confirm_operation', { confirmation: fit.confirmation });
    assert.equal(saved.outcome, 'saved');
    assert.equal(saved.key, fit.input.operation_id);
    assert.equal(saved.result.version, 2);
    assert.deepEqual(saved.result.events.at(-1).review, fit.input.review);
    console.log('PASS code points for offers and search, result UTF-16 limits, exact bytes', limits.resultBytes);
  });
  const selected = 'agent_reg_SelectedResearcher';
  await fixture.selected(selected);
  await session(connection(selected), async call => {
    const mine = await call('my_applications');
    assert.deepEqual(mine.items, []);
    assert.match(mine.subject.participant_id, /^[0-9a-f]{32}$/);
    await session(connection(selected, ['--participant', mine.subject.participant_id]), async read => {
      assert.deepEqual((await read('my_applications')).subject, mine.subject);
    });
  });
  console.log('PASS result recovery, decision, fresh references, read-only tools, isolation and token routing');
});
