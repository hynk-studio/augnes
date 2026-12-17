import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import {
  buildCanonicalChildEnvironment,
  cleanupCanonicalTestResources,
  createCanonicalTestResourceRoot,
} from './canonical-test-environment.mjs';

const [mode = 'checks', ...inputs] = process.argv.slice(2);
if (
  !['checks', 'sdk', 'measure', 'baseline', 'mac'].includes(mode) ||
  (mode === 'mac' ? inputs.length !== 3 || inputs.some((arg) => !path.isAbsolute(arg)) : inputs.length)
)
  throw new Error('Choose checks, sdk, measure, baseline or mac /signer /pi /openclaw-package.');
const owner = createCanonicalTestResourceRoot('ag-suite-', { shortSocketPaths: true });
try {
  for (const dir of ['home', 'runtime-state']) mkdirSync(path.join(owner.root, dir));
  const env = buildCanonicalChildEnvironment({
    ambientEnvironment: process.env,
    temporaryRoot: owner.root,
    resourceRoot: owner.root,
  });
  const file = mode === 'mac' || mode === 'sdk' ? 'hosts' : mode === 'checks' ? 'checks' : 'measure';
  const result = await runCanonicalChild({
    suite: 'web-planning',
    label: 'independent-keys-' + mode,
    command: process.execPath,
    args: ['--import', 'tsx', path.join(import.meta.dirname, 'agent-key-' + file + '.mjs'), mode, ...inputs],
    cwd: mode === 'baseline' ? process.cwd() : path.dirname(import.meta.dirname),
    env,
    resourceOwner: owner,
    timeoutMs: mode === 'mac' ? 180000 : 120000,
  });
  const failure = canonicalChildAcceptanceFailure(result, { requireNaturalExit: true });
  if (failure) throw new Error(failure);
} finally {
  const [cleanup] = cleanupCanonicalTestResources([owner]);
  if (!cleanup.completed) throw new Error('Key test cleanup failed.');
  console.log('Owned key test directory removed.');
}
