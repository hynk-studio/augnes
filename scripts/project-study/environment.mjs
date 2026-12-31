// Study metadata lives outside the product's export and revision schemas.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

function checkout(paths) {
  // Bind to the CLI's checkout, even when called from a different repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  assert(existsSync(resolve(root, '.git')), 'Use a Git checkout of Augnes');
  const status = execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', 'status',
    '--porcelain=v2', '--branch', '--no-ahead-behind', '--untracked-files=all', '--', ...paths], {
    cwd: root, env, encoding: 'utf8', timeout: 10000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'],
  });
  const commit = /^# branch\.oid ([0-9a-f]{40})$/m.exec(status)?.[1];
  assert(commit, 'Expected an Augnes commit');
  return { commit, modified: /^[12u?!] /m.test(status) };
}

export function currentEnvironment(inputs, schema, { hash, canonical }) {
  const paths = [...inputs, import.meta.url, new URL('cli.mjs', import.meta.url).href]
    .map(url => relative(root, fileURLToPath(url)).split(sep).join('/')).sort();
  const sources = paths.map(path => [path, hash(readFileSync(resolve(root, path), 'utf8'))]);
  const migrations = [...schema.keys()];
  return {
    format: 'augnes.project-study.v2',
    ...checkout([...paths, ...migrations]),
    source_digest: hash(canonical(sources)),
    migrations: { latest: migrations.at(-1), digest: hash(canonical([...schema])) },
    runtime: { node: process.versions.node, sqlite: process.versions.sqlite },
    conditions: { storage: 'local-sqlite', identity: 'single-fixture-owner', interface: 'offline-cli' },
    services: ['projects', 'work', 'chronicle-notes', 'files', 'resume', 'export'],
  };
}

export function storedEnvironment(db) {
  const marker = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('study_v1','study_v2')").all();
  assert(marker.length === 1 && marker[0].name === 'study_v2',
    'Expected a pinned study. For older studies use the original checkout.');
  const rows = db.prepare('SELECT workspace, metadata FROM study_v2').all();
  assert.equal(rows.length, 1, 'Expected one study');
  return { workspace: rows[0].workspace, metadata: JSON.parse(rows[0].metadata) };
}

export function openDatabase(dir, readOnly) {
  const file = resolve(dir, 'project.sqlite');
  const info = lstatSync(file);
  assert(lstatSync(resolve(dir)).isDirectory() && info.isFile() && info.nlink === 1, 'Expected an isolated database');
  return new DatabaseSync(file, { readOnly, enableForeignKeyConstraints: true });
}
