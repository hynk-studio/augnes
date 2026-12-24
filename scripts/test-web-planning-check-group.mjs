import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runFoundationLanes, runWebPlanningCheckGroup, selectWebPlanningD1Segments } from './web-planning-check-group.mjs';

export async function checkWebPlanningGroupLifecycle() {
  const segments = ['foundation-core', 'foundation-directory', 'returns-delivery', 'returns-projects',
    'recovery-content', 'recovery-storage'];
  assert.deepEqual(selectWebPlanningD1Segments([]), segments);
  for (const segment of segments) assert.deepEqual(selectWebPlanningD1Segments([segment]), [segment]);
  assert.deepEqual(selectWebPlanningD1Segments(['foundation']), segments.slice(0,2));
  assert.deepEqual(selectWebPlanningD1Segments(['returns']), segments.slice(2,4));
  assert.deepEqual(selectWebPlanningD1Segments(['recovery']), segments.slice(4));
  for (const args of [['return'], [''], ['foundation-'], ['foundation', 'recovery'], ['returns-delivery', 'returns-delivery']])
    assert.throws(() => selectWebPlanningD1Segments(args), /one Web D1 segment/);
  const events = [], open = [], logs = [];
  const runtime = (name, failure) => ({ async close() {
    await new Promise(resolve => setImmediate(resolve));
    events.push(name);
    if (failure) throw failure;
  } });
  const invoke = run => runWebPlanningCheckGroup({ name: 'control', open, run,
    checks: () => 2, log: value => {
      const record = JSON.parse(value);
      if (record.web_planning_group) logs.push(record);
    } });
  const value = await invoke(async () => {
    open.push(runtime('first'), runtime('second'));
    return 'completed';
  });
  assert.equal(value, 'completed');
  assert.deepEqual(events, ['second', 'first']);
  assert.equal(open.length, 0);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].checks, 2);
  assert.equal(logs[0].owned_runtimes_remaining, 0);

  const assertionFailure = new assert.AssertionError({ message: 'original assertion' });
  await assert.rejects(invoke(async () => {
    open.push(runtime('after-assertion'));
    throw assertionFailure;
  }), error => error === assertionFailure);
  assert.equal(events.at(-1), 'after-assertion');
  assert.equal(open.length, 0);
  assert.equal(logs.length, 1, 'a failed group must not emit a completion record');

  const cleanupOnly = new Error('cleanup after passing assertions failed');
  const cleanupOpen = [];
  await assert.rejects(runWebPlanningCheckGroup({ name: 'cleanup-only', open: cleanupOpen,
    async run() { cleanupOpen.push(runtime('cleanup-only', cleanupOnly)); },
    checks: () => 1, log: value => assert(!JSON.parse(value).web_planning_group) }),
    error => error instanceof AggregateError && error.errors.length === 1 && error.errors[0] === cleanupOnly);
  assert.equal(cleanupOpen.length, 1);

  let falsyRejected = false;
  try { await invoke(async () => { throw undefined; }); }
  catch (error) { falsyRejected = true; assert.equal(error, undefined); }
  assert(falsyRejected, 'even a falsy thrown value must fail the group');
  assert.equal(logs.length, 1);

  const firstCleanupFailure = new Error('first close failed');
  const secondCleanupFailure = new Error('second close failed');
  await assert.rejects(invoke(async () => {
    open.push(runtime('cleanup-first', firstCleanupFailure), runtime('cleanup-middle'),
      runtime('cleanup-last', secondCleanupFailure));
    throw assertionFailure;
  }), error => {
    assert(error instanceof AggregateError);
    assert.deepEqual(error.errors, [assertionFailure, secondCleanupFailure, firstCleanupFailure]);
    return true;
  });
  assert.deepEqual(events.slice(-3), ['cleanup-last', 'cleanup-middle', 'cleanup-first']);
  assert.equal(open.length, 2, 'unsettled runtimes remain visible to the owner');
  assert.equal(logs.length, 1);
  await assert.rejects(invoke(async () => assert.fail('must not start the next group')),
    /previous_group_not_settled/);

  const lanes = [];
  const finish = async () => {
    await new Promise(resolve => setImmediate(resolve));
    lanes.push('cleaned');
  };
  await assert.rejects(runFoundationLanes(
    () => { throw assertionFailure; }, finish,
  ), error => error === assertionFailure);
  assert.deepEqual(lanes, ['cleaned']);
  await assert.rejects(runFoundationLanes(
    async () => { await finish(); throw firstCleanupFailure; },
    async () => { throw secondCleanupFailure; },
  ), error => error instanceof AggregateError &&
    error.errors.length === 2 && error.errors[0] === firstCleanupFailure && error.errors[1] === secondCleanupFailure);
  assert.deepEqual(lanes, ['cleaned', 'cleaned']);

  return { passed: true, controls: 11, independent_lanes_settled: true, complete_segment_selection: true, async_cleanup: true, original_failure_preserved: true,
    all_closes_attempted: true, unsettled_group_refused: true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await checkWebPlanningGroupLifecycle()));
}
