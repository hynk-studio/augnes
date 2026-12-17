import assert from 'node:assert/strict';
import { withdrawalPath } from '../apps/augnes_apps/scripts/agent-host-withdrawal.mjs';

export async function checkWithdrawal({ session, connection, independent, successor, first, publication, shared, participant, calls, faults }) {
  const root = 'https://recipient.example.test/api/agent-applications';
  const status_url = root + '/' + publication.publication_id;
  const action = { method: 'POST', url: status_url + '/withdraw', body: { application_id: first } };
  const item = { ...publication, id: first, source_current: false, invalidated_at: null, status_url,
    status: 'unavailable', actions: ['withdraw_offer'], withdrawal: action };
  assert.equal(withdrawalPath(root, item, first), '/' + publication.publication_id + '/withdraw');
  for (const invalid of [{ actions: [] }, { status: 'expired' }, { invalidated_at: 'closed' }, { status_url: root },
    { id: publication.publication_id }, { withdrawal: { ...action, method: 'GET' } },
    { withdrawal: { ...action, url: 'https://example.test/withdraw' } },
    { withdrawal: { ...action, body: { application_id: publication.publication_id } } },
    { withdrawal: { ...action, body: { ...action.body, operation_id: first } } }])
    assert.throws(() => withdrawalPath(root, { ...item, ...invalid }, first), /withdrawal_unavailable/);
  const permit = ['--withdraw-application', first];
  const profile = ['--write', ...permit];
  const start = calls.length;
  for (const args of [permit, [...profile, ...permit], ['--write', '--withdraw-application', 'invalid'], [...profile, '--projects'],
    [...profile, '--permit-publication-consent'], [...profile, '--permit-successor-consent']]) {
    await assert.rejects(session(connection(independent, args), () => assert.fail('invalid profile')), /closed/i);
  }
  assert.equal(calls.length, start);
  await session(connection(successor, profile), async call => {
    await call('preview_withdrawal', {}, /withdrawal_unavailable/);
  });
  let advertised;
  await session(connection(independent, ['--write']), async (call, tools) => {
    assert(!tools.some(t => t.name.includes('withdraw')));
    const item = (await call('my_applications')).items.find(row => row.id === first);
    advertised = item.actions.includes('withdraw_offer');
    if ('invalidated_at' in item) assert(advertised);
  });
  await session(connection(independent, [...profile, '--participant', participant]), async (call, tools) => {
    assert.deepEqual(tools.map(t => t.name).sort(), ['confirm_withdrawal', 'preview_withdrawal']);
    const write = tools.find(t => t.name === 'confirm_withdrawal');
    assert(write.annotations.destructiveHint && !write.annotations.readOnlyHint);
    await call('confirm_withdrawal', { confirmation: 'f'.repeat(16) }, /unknown_reference/);
    await call('preview_withdrawal', { url: 'https://example.test' }, /[Uu]nrecognized|[Ii]nvalid/);
    if (!advertised) {
      await call('preview_withdrawal', {}, /withdrawal_unavailable/);
      return;
    }
    const preview = await call('preview_withdrawal');
    assert.equal(preview.outcome, 'preview');
    assert.equal(preview.publication_id, publication.publication_id);
    assert.equal(preview.participant_id, participant);
    assert.deepEqual(preview.input, { application_id: first });
    assert(!calls.slice(start).some(c => c.method === 'POST'));
    const args = { confirmation: preview.confirmation };
    faults.loseNextReceipt = true;
    const missing = await call('confirm_withdrawal', args, /unconfirmed/);
    assert.equal(missing.key, first);
    assert.equal(missing.status, 503);
    let recovered;
    await session(connection(independent), async read => {
      recovered = (await read('my_applications')).items.find(row => row.id === first).invalidated_at;
    });
    assert(Number.isFinite(Date.parse(recovered)));
    // Explicit idempotency check with the original key and confirmation.
    const result = await call('confirm_withdrawal', args);
    assert.equal(result.outcome, 'closed');
    assert.equal(result.key, first);
    assert.equal(result.publication_id, publication.publication_id);
    assert(Number.isFinite(Date.parse(result.invalidated_at)));
    assert.equal(result.invalidated_at, recovered);
    await call('preview_withdrawal', {}, /withdrawal_unavailable/);
  });
  const posts = calls.slice(start).filter(c => c.method === 'POST');
  assert.equal(posts.length, advertised ? 2 : 0);
  assert(posts.every(c => c.pathname.endsWith('/' + publication.publication_id + '/withdraw') && c.status === 200));
  await session(connection(independent), async call => {
    const item = (await call('my_applications')).items.find(row => row.id === first);
    assert(!item.actions.includes('withdraw_offer'));
    const state = await call('read_research', publication);
    assert.deepEqual(state.events.find(e => e.result_digest === shared.result_digest), shared);
    if (advertised) {
      assert(Number.isFinite(Date.parse(item.invalidated_at)));
      assert(!state.actions.includes('submit_result'));
    }
  });
  console.log('PASS application pin, authority separation and retained result. Withdrawal advertised:', advertised);
}
