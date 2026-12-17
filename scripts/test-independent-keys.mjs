import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import {
  buildCanonicalChildEnvironment,
  cleanupCanonicalTestResources,
  createCanonicalTestResourceRoot,
} from './canonical-test-environment.mjs';

const [mode = 'checks', ...inputs] = process.argv.slice(2);
const scripts = {
  checks: 'checks',
  sdk: 'hosts',
  measure: 'measure',
  baseline: 'measure',
  mac: 'hosts',
  'mac-recovery': 'recovery',
};
if (
  !Object.hasOwn(scripts, mode) ||
  (mode === 'mac' ? inputs.length !== 3 || inputs.some((arg) => !path.isAbsolute(arg)) : inputs.length)
)
  throw new Error('Choose checks, sdk, measure, baseline, mac /signer /pi /openclaw-package or mac-recovery.');
if (mode === 'mac-recovery' && process.platform !== 'darwin')
  throw new Error('mac-recovery requires a Mac with Secure Enclave.');
const owner = createCanonicalTestResourceRoot('ag-suite-', { shortSocketPaths: true });
try {
  for (const dir of ['home', 'runtime-state']) mkdirSync(path.join(owner.root, dir));
  const env = buildCanonicalChildEnvironment({
    ambientEnvironment: process.env,
    temporaryRoot: owner.root,
    resourceRoot: owner.root,
  });
  const file = scripts[mode];
  const result = await runCanonicalChild({
    suite: 'web-planning',
    label: 'independent-keys-' + mode,
    command: process.execPath,
    args: ['--import', 'tsx', path.join(import.meta.dirname, 'agent-key-' + file + '.mjs'), mode, ...inputs],
    cwd: mode === 'baseline' ? process.cwd() : path.dirname(import.meta.dirname),
    env,
    resourceOwner: owner,
    timeoutMs: mode === 'mac-recovery' ? 240000 : mode === 'mac' ? 180000 : 120000,
  });
  const failure = canonicalChildAcceptanceFailure(result, { requireNaturalExit: true });
  if (failure) throw new Error(failure);
} finally {
  const [cleanup] = cleanupCanonicalTestResources([owner]);
  if (!cleanup.completed) throw new Error('Key test cleanup failed.');
  console.log('Owned key test directory removed.');
}
