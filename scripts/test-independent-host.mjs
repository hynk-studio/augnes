import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { buildCanonicalChildEnvironment, cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from './canonical-test-environment.mjs';

const owner = createCanonicalTestResourceRoot('ag-suite-');
try {
  for (const dir of ['home', 'runtime-state']) mkdirSync(path.join(owner.root, dir));
  const env = buildCanonicalChildEnvironment({
    ambientEnvironment: process.env, temporaryRoot: owner.root, resourceRoot: owner.root,
  });
  const result = await runCanonicalChild({
    suite: 'web-planning', label: 'independent-host', command: process.execPath,
    args: ['--import', 'tsx', 'scripts/agent-host-checks.mjs'], cwd: path.dirname(import.meta.dirname),
    env, resourceOwner: owner, timeoutMs: 120000,
  });
  const failure = canonicalChildAcceptanceFailure(result, { requireNaturalExit: true });
  if (failure) throw new Error(failure);
} finally {
  const [cleanup] = cleanupCanonicalTestResources([owner]);
  if (!cleanup.completed) throw new Error('Independent host cleanup failed.');
}
