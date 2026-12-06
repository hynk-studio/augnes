import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runWebPlanningCheckGroup } from './web-planning-check-group.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { checkReleaseWaits } from './web-planning-release-wait-checks.mjs';

const root = await mkdtemp(path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT ?? tmpdir(), 'augnes-release-waits-'));
const open = [];
let checks = 0;
try {
  await runWebPlanningCheckGroup({
    name: 'release-waits', open, checks: () => checks,
    run: () => checkReleaseWaits({
      async start(name, options) {
        const server = await startLocal({ root: path.join(root, name), ...options });
        open.push(server);
        return server;
      },
      passed(message) { checks++; console.log(message); },
    }),
  });
} finally {
  if (!open.length) await rm(root, { recursive: true, force: true });
}
