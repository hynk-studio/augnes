// Per-child wall time, including setup and cleanup. Linux measurements were
// 70s for core, 315s for the longer directory lane, 351s for the two returns
// groups together, and 138s / 163s for the recovery groups before child setup.
// With two checkouts running, the recovery children took 208s / 209s end to end.
export const WEB_PLANNING_D1_TIMEOUTS = Object.freeze({
  'foundation-core': 120_000,
  'foundation-directory': 480_000,
  'returns-delivery': 240_000,
  'returns-projects': 270_000,
  'recovery-content': 270_000,
  'recovery-storage': 270_000,
});
export const WEB_PLANNING_D1_SEGMENTS = Object.freeze(Object.keys(WEB_PLANNING_D1_TIMEOUTS));

export function selectWebPlanningD1Segments(args) {
  if (!args.length) return [...WEB_PLANNING_D1_SEGMENTS];
  // Existing callers of foundation / returns / recovery still run the full selection.
  const selected = WEB_PLANNING_D1_SEGMENTS.filter(name => name === args[0] || name.split('-')[0] === args[0]);
  if (args.length !== 1 || !selected.length)
    throw new Error('Use no argument or one Web D1 segment: ' + WEB_PLANNING_D1_SEGMENTS.join(', '));
  return selected;
}

export async function runWebPlanningCheckGroup({ name, open, run, checks, log = console.log }) {
  if (open.length) throw new Error('web_planning_previous_group_not_settled');
  const started = performance.now();
  log(JSON.stringify({ web_planning_group_start: name }));
  let result;
  const failures = [];
  try { result = await run(); }
  catch (error) { failures.push(error); }
  const closing = open.length;
  const cleanupFailures = [];
  for (const server of [...open].reverse()) {
    try {
      await server.close();
      open.splice(open.indexOf(server), 1);
    } catch (error) { cleanupFailures.push(error); }
  }
  if (cleanupFailures.length) {
    throw new AggregateError([...failures, ...cleanupFailures],
      'web_planning_group_cleanup_failed: ' + name);
  }
  if (failures.length) throw failures[0];
  log(JSON.stringify({ web_planning_group: name, checks: checks(),
    elapsed_ms: Math.round(performance.now() - started), owned_runtimes_disposed: closing,
    owned_runtimes_remaining: open.length }));
  return result;
}

/** The directory suite owns a private temporary directory and its own Worker.
 * Both lanes must settle before the outer owner can dispose of the root. */
export async function runFoundationLanes(directory, shared) {
  const results = await Promise.allSettled([directory, shared].map(run => Promise.resolve().then(run)));
  const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
  if (failures.length === 1) throw failures[0];
  if (failures.length) throw new AggregateError(failures, 'web_planning_foundation_failed');
}
