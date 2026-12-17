import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';

// Miniflare exits immediately on process signals. Load it in a Worker so
// the CLI runner can settle its children before the test root is removed.
const worker = new Worker(new URL('./file-edit-handoff-checks.mjs', import.meta.url));
let interrupted = false;
let complete = false;
const cancel = () => {
  interrupted = true;
  worker.postMessage('cancel');
};
process.on('SIGINT', cancel);
process.on('SIGTERM', cancel);
worker.once('message', (value) => {
  complete = value === 'complete';
});
try {
  const [exitCode] = await once(worker, 'exit');
  assert.equal(exitCode, 0);
  assert(complete && !interrupted, 'Incomplete file review');
  console.log(
    'PASS one-file disclosure, owner and participant review, stdio key parity, changed reply, stale base, revocation, original bytes and lost acknowledgement',
  );
} finally {
  process.off('SIGINT', cancel);
  process.off('SIGTERM', cancel);
}
