import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

// The preflight and the historical writers must use the same immutable sources.
const revisionsBySegment = {
  'foundation-directory': {
    branches: 'c8fab8410705d0fa022eab6be9552964fd13a956',
    initialOccurrences: 'ddc53e87a4c0dfa5dceb9d343376e15be321d23c',
    retainedOccurrences: '6deac89050dd1659510cdc2a6740ff29e71d2c46',
    incorporation: '19301f0bc31df7444252f264303ece47438a0848',
    files: '7d4320a4c6ebd08f2f8b4e530f5150d972a58ec1',
  },
  'recovery-content': {
    ordinaryFiles: '66ab79ca8106fb9037300a3aada9f915e2c5c5f9',
    directions: '5c5c2cc89e2871b7cd2379927610275cae9cc1c0',
    directionReader: 'a986e236d19871937f98e3153ea4aa29fbe07623',
  },
  'recovery-storage': {
    cumulativeHistory: 'f618ed105308c51bcd247afec08614800f125f08',
  },
};
export const webD1Revisions = Object.freeze(Object.assign({}, ...Object.values(revisionsBySegment)));

export function checkWebD1History(root, segments = Object.keys(revisionsBySegment)) {
  const revisions = segments.flatMap(segment => Object.values(revisionsBySegment[segment] ?? {}));
  if (!revisions.length) return;
  const types = execFileSync('git', ['cat-file', '--batch-check=%(objecttype)'], {
    cwd: root, encoding: 'utf8', timeout: 10_000, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
    input: revisions.map(sha => sha + ':apps/web_planning/src/handler.ts\n').join(''),
  }).trimEnd().split(/\r?\n/);
  const missing = revisions.filter((_, i) => types[i] !== 'blob');
  if (missing.length) throw new Error('Missing Web D1 historical sources: ' + missing.join(', ') +
    '. Fetch the missing history before testing (for a shallow clone, git fetch --unshallow origin).');
}

export function checkWebD1Dependencies(root) {
  const missing = [];
  for (const [directory, modules] of [
    ['.', ['tsx', 'esbuild']],
    ['apps/web_planning', ['miniflare', 'wrangler', 'drizzle-orm/d1/migrator']],
    ['apps/augnes_apps', ['@modelcontextprotocol/sdk/client/index.js', '@modelcontextprotocol/sdk/client/stdio.js']],
  ]) {
    const fromPackage = createRequire(path.resolve(root, directory, 'package.json'));
    for (const name of modules) {
      try { fromPackage.resolve(name); }
      catch { missing.push(name + ' (npm ci --prefix ' + directory + ')'); }
    }
  }
  if (missing.length) throw new Error('Missing Web D1 dependencies: ' + missing.join(', '));
}
