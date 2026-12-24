import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { buildCanonicalChildEnvironment, cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from './canonical-test-environment.mjs';

const checks = new Map([
  ['access', {script:'test-web-planning-beta-access.mjs', timeoutMs:120_000}],
  ['lifecycle', {script:'test-web-planning-beta-lifecycle.mjs', timeoutMs:120_000}],
  ['browser', {script:'web-planning-beta-browser.mjs', timeoutMs:180_000}],
  ['news-watch', {script:'web-planning-news-watch-browser.mjs', timeoutMs:120_000}],
  ['recovery', {script:'test-web-planning-beta-recovery.mjs', timeoutMs:120_000}],
  ['lounge-talk', {script:'test-lounge-talk.mjs', timeoutMs:120_000}],
  ['conversations', {script:'test-web-planning-conversations.mjs', timeoutMs:120_000}],
  ['participant-tools', {script:'web-planning-beta-browser.mjs', args:['--participant-tools'], timeoutMs:180_000}],
  ['agent-research', {script:'web-planning-agent-research-browser.mjs', timeoutMs:120_000}],
  ['agent-succession', {script:'web-planning-agent-succession.mjs', timeoutMs:120_000}],
  ['agent-rounds', {script:'web-planning-agent-rounds.mjs', timeoutMs:120_000}],
  ['agent-control', {script:'web-planning-agent-control.mjs', timeoutMs:120_000}],
  ['agent-projects', {script:'web-planning-agent-projects.mjs', timeoutMs:120_000}],
  ['agent-journey', {script:'web-planning-agent-research-journey.mjs', timeoutMs:120_000}],
]);
const selected = process.argv[2];
if (process.argv.length > 3 || (selected && !checks.has(selected))) {
  throw new Error('Choose ' + [...checks.keys()].join(', ') + '. Omit the argument for the ordinary beta suite.');
}
const root = fileURLToPath(new URL('../', import.meta.url));
for (const [name, {script, args=[], timeoutMs}] of checks) {
  if (selected ? selected !== name : ['participant-tools','agent-research','agent-journey','agent-projects','agent-control','agent-rounds','agent-succession'].includes(name)) continue;
  const owner = createCanonicalTestResourceRoot('ag-suite-');
  try {
    for (const dir of ['home','runtime-state']) mkdirSync(path.join(owner.root,dir));
    const env = buildCanonicalChildEnvironment({
      ambientEnvironment:process.env, temporaryRoot:owner.root, resourceRoot:owner.root,
    });
    const result = await runCanonicalChild({
      suite:'web-planning', label:'beta-' + name, command:process.execPath, args:['--import','tsx','scripts/' + script,...args],
      cwd:root, env, resourceOwner:owner, timeoutMs,
    });
    const failure = canonicalChildAcceptanceFailure(result,{requireNaturalExit:true});
    if (failure) throw new Error(failure);
  } finally {
    const [cleanup] = cleanupCanonicalTestResources([owner]);
    if (!cleanup.completed) throw new Error('Beta test resource cleanup failed for ' + name);
  }
}
