import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runWebPlanningCheckGroup } from './web-planning-check-group.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { checkReturnPublication } from './web-planning-return-publication-checks.mjs';

const root = await mkdtemp(path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT ?? tmpdir(), 'augnes-return-publication-'));
const open = [];
let checks = 0;
try {
  await runWebPlanningCheckGroup({
    name: 'return-publication', open, checks: () => checks,
    run: () => checkReturnPublication({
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
