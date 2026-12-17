import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { canonical, headBinding, makeRevision, validateChain } from '../apps/web_planning/src/contract.ts';
import { createRequire } from 'node:module';
import { adapter, withAgentHost } from './agent-host-fixture.mjs';
import { independent, successor, grant, feedback, op } from './web-planning-agent-research-fixture.mjs';
import { plan, projects } from './web-planning-agent-owner-fixture.mjs';
import { researchPresets } from '../apps/web_planning/src/agent-research-contract.ts';
import { calculateFits } from '../apps/web_planning/src/agentic-review-data.mjs';

const require = createRequire(adapter);
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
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

await withAgentHost(root, async ({ fixture, calls, connection, palmer, faults, origin }) => {
  const basis = researchPresets()[0].basis;
  let earlierInput;
  const writer = ['--write', '--evidence', palmer];
  const invite = async call => {
    const directory = await call('find_open_requests', { q: 'Palmer' });
    const { publication_id } = directory.projects[0];
    const brief = await call('read_public_request', { publication_id });
    assert.equal(brief.summary.need, directory.projects[0].open_question);
    const proposal = await call('prepare_offer', { offer_ref: brief.offer_ref, offer: 'I can verify the grouped trend.' });
    assert.equal(proposal.outcome, 'preview');
    const receipt = await call('confirm_operation', { confirmation: proposal.confirmation });
    assert.equal(receipt.key, proposal.input.operation_id);
    assert.equal(receipt.outcome, 'saved');
    assert.equal(receipt.result.application.status, 'pending');
    return receipt.key;
  };
  let participant, publication, first, digest, stale, lostKey, fields;
  await session(connection(independent, writer), async call => {
    first = await invite(call);
    const mine = await call('my_applications');
    participant = mine.subject.participant_id;
    publication = { publication_id: mine.items[0].publication_id };
    assert.deepEqual((await call('read_research', publication)).actions, []);
    await call('read_evidence', { ...publication, version: 1 }, /permission_changed/);
    await fixture.palmer.owner(first, grant(0, basis));
    const read = await call('read_evidence', { ...publication, version: 1 });
    const { rows } = await calculateFits(Buffer.from(read.content));
    assert.equal(rows.length, 8);
    fields = { evidence_ref: read.evidence_ref, category: 'analysis', method: 'slope_comparison',
      before: 'A pooled slope characterizes all groups.', after: 'The grouped and pooled signs differ.',
      evidence: 'The pooled slope is ' + rows[0].slope + ' g/mm. Positive groups: ' + rows.slice(2).filter(r => r.slope > 0).length,
      verification: 'Fitted the pooled sample and species and sex groups.',
      uncertainty: 'Some birds have no recorded sex.', next_question: 'Does restricting the pool reverse the sign?',
      recheck_when: 'An updated measurement table becomes available.' };
    await call('prepare_result', { ...fields, successor_consent: true }, /consent_not_enabled/);
    await call('prepare_result', { ...fields, publication_consent: true }, /consent_not_enabled/);
    const preview = await call('prepare_result', fields);
    assert.equal(preview.input.publication_consent, false);
    assert.equal(preview.input.successor_consent, false);
    assert.equal(preview.input.review.source.sha256, basis.sha256);
    stale = { confirmation: preview.confirmation };
    earlierInput = preview.input;
    faults.loseNextReceipt = true;
    const lost = await call('confirm_operation', stale, /unconfirmed/);
    assert.equal(lost.key, preview.input.operation_id);
    assert.equal(lost.status, 503);
    lostKey = lost.key;
  });
  console.log('PASS public discovery, signed offer, permission, verified Palmer CSV, consent and lost receipt');
  await session(connection(independent, [...writer, '--participant', participant]), async call => {
    await call('confirm_operation', stale, /unknown_reference/);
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
    const edit = { ...fields, evidence_ref: read.evidence_ref, successor_consent: true };
    await call('prepare_result', { ...edit, publication_consent: true }, /consent_not_enabled/);
    const proposal = await call('prepare_result', edit);
    assert.equal(proposal.input.successor_consent, true);
    assert.equal(proposal.input.publication_consent, false);
    await fixture.palmer.owner(first, op(4, 'revoke', { message: 'Stop this review.' }));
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
    const start = calls.length;
    await call('confirm_operation', { confirmation: proposal.confirmation, view: 'summary' }, /view/);
    assert.equal(calls.length, start);
    const confirmed = await call('confirm_operation', { confirmation: proposal.confirmation, view: 'receipt' });
    assert.equal(confirmed.outcome, 'saved');
    assert.deepEqual(calls.slice(start).map(c => c.method), ['POST']);
    const full = await call('read_research', publication);
    shared = full.events.at(-1);
    const { publication_id, application_id, publication_fingerprint, subject, result_attribution, version } = full;
    const { operation_id, result_digest, category, predecessor, at, successor_consent, publication_consent } = shared;
    assert.equal(application_id, first);
    assert.equal(version, 7);
    assert.deepEqual(confirmed.result, { view: 'receipt', publication_id, application_id, publication_fingerprint,
      subject, result_attribution, version, saved: { operation_id, result_digest, category, predecessor, at,
        version: shared.version, source: shared.review.source, successor_consent, publication_consent } });
    assert(Buffer.byteLength(JSON.stringify(confirmed)) < Buffer.byteLength(JSON.stringify(full)));
    assert.equal(confirmed.key, proposal.input.operation_id);
    assert.equal(shared.operation_id, confirmed.key);
    assert.match(shared.result_digest, /^sha256:[0-9a-f]{64}$/);
    assert.equal(confirmed.result.result_attribution.participant_id, participant);
    assert.equal(shared.successor_consent, true);
    assert.equal(shared.publication_consent, false);
    assert.deepEqual(shared.review, proposal.input.review);

    // A replay can contain judgments and other submissions after the requested result.
    // Check the projection against actual history without sending another confirmation.
    const { researchReceipt } = await import('../apps/augnes_apps/scripts/agent-host-research-receipt.mjs');
    const earlier = researchReceipt(full, earlierInput);
    assert.equal(earlier.saved.operation_id, lostKey);
    assert.equal(earlier.saved.result_digest, digest);
    assert.equal(earlier.saved.version, 2);
    assert.equal(earlier.version, 7);
    assert.equal(earlier.saved.successor_consent, false);
    const replaced = { participant_id: participant, authentication: null };
    assert.deepEqual(researchReceipt({ ...full, result_attribution: replaced }, earlierInput).result_attribution, replaced);
    assert.throws(() => researchReceipt(full, { ...earlierInput, publication_consent: true }), /receipt_mismatch/);
    assert.throws(() => researchReceipt(full, { ...earlierInput, verification: 'Other check' }), /receipt_mismatch/);
    assert.throws(() => researchReceipt({ ...full, result_attribution: null }, earlierInput), /receipt_mismatch/);
    console.log('PASS short research receipt, original key after later results, attribution and input checks');
  });
  await session(connection(independent), async call => {
    const current = await call('read_research', publication);
    assert.deepEqual(current.events.at(-1), shared);
    assert.equal(current.result_attribution.participant_id, participant);
  });
  await session(connection(successor, writer), async call => {
    const second = await invite(call);
    const thread = await call('read_research', publication);
    assert.equal(thread.predecessor, null);
    assert.notEqual(thread.subject.participant_id, participant);
    await fixture.palmer.owner(second, grant(0, basis, digest), 409);
    await fixture.palmer.owner(second, grant(0, basis, shared.result_digest));
    const handoff = await call('read_research', publication);
    assert.equal(handoff.predecessor.result_digest, shared.result_digest);
    assert.deepEqual(handoff.predecessor.review, shared.review);
    for (const hidden of [participant, first, lostKey, digest, shared.operation_id]) assert(!JSON.stringify(handoff).includes(hidden));
    await fixture.palmer.owner(second, op(1, 'revoke', { message: 'Sharing has ended.' }));
    assert.equal((await call('read_research', publication)).predecessor, null);
  });
  await session(connection(successor, ['--participant', participant]), call => call('my_applications', {}, /participant_mismatch/));
  await session(connection(independent, [], { exp: 1 }), call => call('my_applications', {}, /401/));
  const before = calls.length;
  for (const bad of [{ aud: 'https://example.test/api/agent-applications' }, { sub: successor },
    { act: { sub: 'user_example' } }, { scope: 'augnes:offer' }]) {
    await assert.rejects(session(connection(independent, [], bad), () => assert.fail('server started')), /closed/i);
  }
  assert.equal(calls.length, before);
  assert.equal(calls.filter(c => c.method === 'POST').length, 5);
  console.log('PASS saved review ID, digest, credit, separate consents, selected predecessor and end of sharing');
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

  const enable = mode => fixture.configure({ BETA_AUTHOR_LIMIT: '4',
    BETA_AGENT_INTAKE: JSON.stringify({ mode: 'open', publications: [], max_participants: 5,
      daily_calls: 400, daily_calls_per_participant: 200, suspended: [] }),
    BETA_AGENT_PROJECTS: JSON.stringify({ mode, eligible: 'limited', max_owners: 2, max_projects: 1 }) });
  await enable('open');
  const owner = (sub, options = []) => connection(sub, ['--projects', ...options], {
    aud: origin + projects, scope: 'augnes:projects',
  });
  const baseline = calls.length;
  for (const wrong of [connection(independent, ['--projects']), connection(independent, [], {
    aud: origin + projects, scope: 'augnes:projects',
  }), owner(independent, ['--write', '--permit-successor-consent'])]) {
    await assert.rejects(session(wrong, () => assert.fail('wrong authority started')), /closed/i);
  }
  assert.equal(calls.length, baseline);
  await session(owner('agent_reg_UnassignedOwner'), async (call, tools) => {
    assert.equal(tools.length, 4);
    assert(tools.every(t => t.annotations.readOnlyHint));
    const empty = await call('my_projects');
    assert.equal(empty.subject.participant_id, null);
    assert.deepEqual(empty.projects, []);
    assert(!('create_ref' in empty));
  });
  let created, revised, secondReceipt;
  const checkReceipt = (short, full) => {
    const keys = ['project_id', 'work_id', 'request_key', 'request_fingerprint',
      'revision', 'predecessor', 'fingerprint', 'recorded_at'];
    assert.deepEqual(Object.keys(short).sort(), keys.sort());
    for (const k of keys) assert.deepEqual(short[k], full[k]);
    assert(Buffer.byteLength(JSON.stringify(short)) < 1024);
  };
  await session(owner(independent, ['--write', '--participant', participant]), async call => {
    const home = await call('my_projects');
    assert.equal(home.subject.participant_id, participant);
    assert.equal(home.can_create_project, true);
    const initial = await call('prepare_project', { create_ref: home.create_ref, ...plan, name: 'Private sample check' });
    assert.equal(initial.target, origin + projects);
    const confirmation = { confirmation: initial.confirmation };
    const receipt = await call('confirm_operation', confirmation);
    created = receipt.result.saved;
    assert.equal(created.request_key, initial.input.request_key);
    assert.equal(created.revision, 1);
    assert.equal(receipt.outcome, 'saved');
    const replay = await call('confirm_operation', confirmation);
    assert(replay.result.replayed);
    assert.deepEqual(replay.result.saved, created);
    const short = await call('confirm_operation', { ...confirmation, view: 'receipt' });
    assert.equal(short.outcome, 'saved');
    assert.equal(short.key, created.request_key);
    assert.equal(short.result.view, 'receipt');
    assert.deepEqual(short.result.subject, receipt.result.subject);
    assert.equal(short.result.replayed, true);
    assert.deepEqual(short.result.project, { project_id: created.project_id, initial_work_id: created.work_id });
    checkReceipt(short.result.saved, created);
  });
  await session(owner(independent, ['--write']), async call => {
    const home = await call('my_projects', { q: 'sample', state: 'active' });
    assert(!('create_ref' in home));
    assert.equal(home.projects.length, 1);
    const { project_id } = home.projects[0];
    const work = await call('read_project', { project_id });
    assert.deepEqual(work.head, created);
    assert.deepEqual(work.original, created);
    assert(work.resume && work.work_ref);
    const compact = await call('read_project', { project_id, view: 'notes' });
    assert.equal(compact.view, 'notes');
    assert(compact.work_ref && compact.work_ref !== work.work_ref);
    assert.deepEqual(compact.actions, work.actions);
    assert.deepEqual(compact.subject, work.subject);
    assert.deepEqual(compact.resume, work.resume);
    assert.deepEqual(compact.original, compact.head);
    assert(JSON.stringify(compact).length < 12000);
    assert(JSON.stringify(compact).length < JSON.stringify(work).length / 2);
    const list = await call('list_project_work', { project_id });
    assert.equal(list.items[0].work_id, created.work_id);
    const change = { ...plan, work_ref: compact.work_ref,
      judgment: 'All six within-group slopes are positive.', next_action: 'Check missing sex labels.' };
    const follow = await call('prepare_revision', change);
    const concurrent = await call('prepare_revision', { ...change, judgment: 'Different conclusion.' });
    assert.deepEqual(follow.input.expected, { revision: created.revision, fingerprint: created.fingerprint });
    const approval = { confirmation: follow.confirmation, view: 'receipt' };
    secondReceipt = await call('confirm_operation', approval);
    assert.equal(secondReceipt.result.replayed, false);
    assert.equal(secondReceipt.result.view, 'receipt');
    assert.equal(secondReceipt.result.subject.participant_id, participant);
    assert.equal(secondReceipt.key, follow.input.request_key);
    assert(!('project' in secondReceipt.result));
    assert(Buffer.byteLength(JSON.stringify(secondReceipt)) < 2048);
    const receipt = await call('confirm_operation', { confirmation: follow.confirmation, view: 'full' });
    revised = receipt.result.saved;
    assert(receipt.result.replayed);
    checkReceipt(secondReceipt.result.saved, revised);
    assert.equal(revised.request_key, follow.input.request_key);
    assert.equal(revised.revision, 2);
    assert.equal(revised.predecessor, created.fingerprint);
    const conflict = await call('confirm_operation', { confirmation: concurrent.confirmation, view: 'receipt' }, /409/);
    assert.equal(conflict.key, concurrent.input.request_key);
    assert.equal(conflict.outcome, 'unconfirmed');
  });
  const selection = { project_id: created.project_id, work_id: created.work_id };
  await session(owner(successor), async call => {
    assert.deepEqual((await call('my_projects')).projects, []);
    await call('read_project', selection, /404/);
    await call('read_project', { ...selection, view: 'notes' }, /404/);
    await call('project_history', selection, /404/);
    await call('project_history', { ...selection, view: 'receipt', request_key: secondReceipt.key }, /404/);
  });
  await enable('read_only');
  await session(owner(independent, ['--write']), async call => {
    const work = await call('read_project', selection);
    assert.deepEqual(work.head, revised);
    assert.deepEqual(work.original, created);
    assert(!('work_ref' in work));
    const history = await call('project_history', selection);
    assert.deepEqual(history.revisions, [created, revised]);
    assert.equal(history.subject.participant_id, participant);
    const match = await call('project_history', { ...selection, view: 'receipt', request_key: secondReceipt.key });
    assert.deepEqual(match.revisions, [secondReceipt.result.saved]);
    assert.equal(match.view, 'receipt');
    assert.equal(match.subject.participant_id, participant);
    const receipts = await call('project_history', { ...selection, limit: 1, view: 'receipt' });
    assert.equal(receipts.next_offset, 1);
    checkReceipt(receipts.revisions[0], created);
    assert.equal(receipts.revisions.length, 1);
    const missing = await call('project_history', { ...selection, view: 'receipt', request_key: randomUUID() });
    assert.deepEqual(missing.revisions, []);
    const summary = await call('read_project', { ...selection, view: 'notes' });
    assert(!('work_ref' in summary));
    for (const [short, full] of [[summary.original, created], [summary.head, revised]]) {
      for (const field of ['definition', 'work_id', 'project_id', 'request_key', 'revision', 'predecessor', 'fingerprint', 'recorded_at'])
        assert.deepEqual(short[field], full[field]);
      assert.equal(short.sources.length, full.sources.length);
      short.sources.forEach((note, i) => {
        const source = full.sources[i];
        assert.equal(note.source, source.compatibility_source_ref.external_id);
        for (const field of ['why_included', 'bounded_summary', 'trust_class', 'source_ref'])
          assert.equal(note[field], source[field]);
      });
    }
    const first = await call('project_history', { ...selection, limit: 1 });
    assert.deepEqual(first.revisions, [created]);
    assert.equal(first.next_offset, 1);
    const last = await call('project_history', { ...selection, limit: 1, offset: first.next_offset });
    assert.deepEqual(last.revisions, [revised]);
    assert.equal(last.next_offset, null);
    await call('project_history', { ...selection, limit: 1, request_key: created.request_key }, /choose_one_selector/);
    await call('project_history', { ...selection, limit: 0 }, /invalid|too_small/i);
  });
  console.log('PASS distinct audience, creation replay, same participant, stale revision, project isolation and saved history');

  console.log('PASS compact original and current notes, attribution, exact revision binding and single-revision paging');
  console.log('PASS compact creation and revision receipts, replay, stale key, attribution and fresh history',
    Buffer.byteLength(JSON.stringify(secondReceipt)), 'bytes');

  // Seed valid earlier work directly in disposable D1 to cover a long history
  // without hundreds of synthetic API writes. Read via the real Worker.
  const chain = [created, revised];
  let bytes = Buffer.byteLength(canonical(chain));
  while (bytes < 1100000) {
    const revision = makeRevision(revised, revised.work_id, headBinding(chain.at(-1)), randomUUID(),
      { definition: revised.definition, sources: revised.sources }, new Date().toISOString());
    bytes += Buffer.byteLength(canonical(revision)) + 1;
    chain.push(revision);
  }
  validateChain(revised, revised.work_id, chain);
  for (let i = 2; i < chain.length; i += 32) {
    await fixture.server.db.prepare(`INSERT INTO web_planning_revision
      SELECT json_extract(value,'$.workspace_id'),json_extract(value,'$.project_id'),json_extract(value,'$.work_id'),
        json_extract(value,'$.revision'),json_extract(value,'$.fingerprint'),json_extract(value,'$.request_key'),
        json_extract(value,'$.request_fingerprint'),value FROM json_each(?)`).bind(canonical(chain.slice(i, i + 32))).run();
  }
  await session(owner(independent), async call => {
    const page = await call('project_history', selection);
    assert.deepEqual(page.revisions, chain.slice(0, page.next_offset));
    assert(page.next_offset > 0 && page.next_offset < chain.length);
    const next = await call('project_history', { ...selection, offset: page.next_offset });
    assert.deepEqual(next.revisions[0], chain[page.next_offset]);
    const last = chain.at(-1);
    const match = await call('project_history', { ...selection, request_key: last.request_key });
    assert.deepEqual(match.revisions, [last]);
    assert.equal(match.total, chain.length);
    const missing = await call('project_history', { ...selection, request_key: randomUUID() });
    assert.deepEqual(missing.revisions, []);
    await call('project_history', { ...selection, request_key: last.request_key, offset: 1 }, /choose_one_selector/);
    console.log('PASS long project history, bytes', bytes, 'revisions', chain.length, 'page', page.next_offset);
  });
});
