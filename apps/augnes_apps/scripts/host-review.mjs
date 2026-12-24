import { readReviewFile } from './host-review-input.mjs';
import { HostReviewError, openHostReviewTask } from './host-review-task.mjs';

const usage = [
  'node apps/augnes_apps/scripts/host-review.mjs prepare SETUP HOST',
  'node apps/augnes_apps/scripts/host-review.mjs return SETUP HOST RESULT.json',
  'HOST is codex, pi, chatgpt or other. Pin the private task origin with AUGNES_WEB_ORIGIN.',
  'Use AUGNES_HOST_REVIEW_SETUP_SHA256 to keep the same setup across launches.',
  'Review both claims in your own session. Return a JSON object with the original binding and your claims.',
].join('\n');

async function run(args) {
  const [action, setup, host, file] = args;
  if (args.length === 1 && action === '--help') { console.log(usage); return; }
  if (!(action === 'prepare' && args.length === 3 || action === 'return' && args.length === 4)) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  let answer;
  if (action === 'return') {
    try {
      const bytes = await readReviewFile(file, 8 * 1024);
      answer = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch {
      console.error('Choose a UTF-8 JSON result file of at most 8 KiB.');
      process.exitCode = 2;
      return;
    }
  }
  try {
    const task = await openHostReviewTask(setup, host, process.env.AUGNES_HOST_REVIEW_SETUP_SHA256);
    const result = action === 'prepare' ? await task.prepare() : await task.submit(answer);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof HostReviewError ? `${error.code}: ${error.message}` : 'Host review unavailable.');
    process.exitCode = 1;
  }
}

await run(process.argv.slice(2));
