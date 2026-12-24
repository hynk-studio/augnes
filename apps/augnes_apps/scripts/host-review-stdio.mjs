import { openHostReviewTask, HostReviewError } from './host-review-task.mjs';

// Only this adapter needs the nested SDK. Diagnose it before a host turns a
// startup failure into a generic "connection closed" error.
const [setup, host, option, ...extra] = process.argv.slice(2);
if (!setup || !['codex','pi','chatgpt','other'].includes(host) ||
    (option !== undefined && option !== '--check') || extra.length) {
  process.stderr.write('Usage: node host-review-stdio.mjs SETUP codex|pi|chatgpt|other [--check]\n');
  process.exitCode = 2;
} else {
  try {
    const { serveHostReview } = await import('./host-review-mcp/server.mjs');
    const { setupDigest } = await openHostReviewTask(setup,host,process.env.AUGNES_HOST_REVIEW_SETUP_SHA256);
    if (option === '--check') {
      // No Web call, credential lookup or transport startup in this mode.
      console.log(JSON.stringify({outcome:'prepared',host,setup_sha256:setupDigest,web_access_checked:false,mcp_started:false}));
    } else {
      serveHostReview(() => openHostReviewTask(setup,host,setupDigest), error =>
        error instanceof HostReviewError ? {code:error.code,message:error.message} : undefined);
    }
  } catch (error) {
    let message = 'Unable to open the selected review task.';
    if (error instanceof HostReviewError) message = error.code + ': ' + error.message;
    else if (error.code === 'ERR_MODULE_NOT_FOUND' && error.message.includes("'@modelcontextprotocol/server'"))
      message = 'missing_review_sdk: From the checkout root run npm ci --prefix apps/augnes_apps/scripts/host-review-mcp --omit=dev';
    process.stderr.write(message + '\n');
    process.exitCode = 1;
  }
}
