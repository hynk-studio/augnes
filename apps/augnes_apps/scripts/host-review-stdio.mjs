import { openHostReviewTask, HostReviewError } from './host-review-task.mjs';
import { serveHostReview } from './host-review-mcp/server.mjs';

const [setup, host, ...extra] = process.argv.slice(2);
if (!setup || !['codex','pi','chatgpt','other'].includes(host) || extra.length) {
  process.stderr.write('Usage: node host-review-stdio.mjs SETUP codex|pi|chatgpt|other\n');
  process.exitCode = 2;
} else {
  try {
    const { setupDigest } = await openHostReviewTask(setup,host);
    serveHostReview(() => openHostReviewTask(setup,host,setupDigest), error =>
      error instanceof HostReviewError ? {code:error.code,message:error.message} : undefined);
  } catch (error) {
    process.stderr.write((error instanceof HostReviewError ? error.message : 'Unable to open the selected review task.') + '\n');
    process.exitCode = 1;
  }
}
