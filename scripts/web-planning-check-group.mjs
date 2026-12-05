// The aggregate keeps its existing order and shared on-disk fixtures. Only
// runtimes owned by the completed group end here; the outer child owns the
// overall deadline and final process-tree cleanup.
export const WEB_PLANNING_D1_SEGMENTS = Object.freeze(['foundation', 'returns', 'recovery']);

export function selectWebPlanningD1Segments(args) {
  if (args.length > 1 || (args.length === 1 && !WEB_PLANNING_D1_SEGMENTS.includes(args[0])))
    throw new Error('Use no argument or one Web D1 segment: ' + WEB_PLANNING_D1_SEGMENTS.join(', '));
  return args.length ? [args[0]] : [...WEB_PLANNING_D1_SEGMENTS];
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
