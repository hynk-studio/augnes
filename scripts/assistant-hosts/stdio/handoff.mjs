// Usage: node --import tsx scripts/assistant-hosts/stdio/handoff.mjs pi=/absolute/path/to/pi opencode=/absolute/path/to/opencode
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';

// Miniflare installs a process.exit handler for SIGINT and SIGTERM. Keep it
// off the main thread so the host runner has time to stop its detached children
// and release the Web fixture before the parent exits.
const worker = new Worker(new URL('./review.mjs', import.meta.url), { argv: process.argv.slice(2) });
let interrupted = false;
let result;
const interrupt = () => {
  interrupted = true;
  worker.postMessage('cancel');
};
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);
worker.once('message', (value) => {
  result = value;
});
try {
  const [code] = await once(worker, 'exit');
  assert.equal(code, 0);
  assert(!interrupted && result?.count === process.argv.length - 2, 'Incomplete review');
  console.log(
    'PASS',
    result.hosts.join(' -> '),
    result.count,
    'returns, fresh reconnections, owner comparison, no decisions and cleanup',
  );
} finally {
  process.off('SIGINT', interrupt);
  process.off('SIGTERM', interrupt);
}
