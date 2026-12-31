// The only adapters here are source loading, local identity and SQLite.
// Use this checkout's Web Planning services without installing or starting a host.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmdirSync, unlinkSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { resolve } from 'node:path';
import { currentEnvironment, openDatabase, storedEnvironment } from './environment.mjs';

const root = new URL('../../', import.meta.url);
const web = new URL('apps/web_planning/', root);
const inputs = new Set([import.meta.url]);
function source(path) {
  const url = new URL(path, web);
  inputs.add(url.href);
  return readFileSync(url, 'utf8');
}

// The Web modules use extensionless TS imports and the root @ alias.
// Limit the hook to loading these trusted modules, before reading study input.
const hook = registerHooks({
  resolve(name, context, next) {
    if (context.parentURL?.startsWith(root.href) && /^(?:@|\.\.?)\//.test(name)) {
      const url = name.startsWith('@/') ? new URL(name.slice(2), root) : new URL(name, context.parentURL);
      if (existsSync(new URL(url.href + '.ts'))) return { shortCircuit: true, url: url.href + '.ts' };
      return next(url.href, context);
    }
    return next(name, context);
  },
  load(url, context, next) {
    if (url === new URL('src/chronicle-model.js.txt', web).href) {
      // Use the same note writer and parser as the private client, without a DOM.
      const code = [source('src/chronicle-declarations.cjs'), source('src/chronicle-model.js.txt'),
        'export { chronicleNote, chronicleDeclaration, chronicleKinds };'].join('\n');
      return { shortCircuit: true, format: 'module', source: code };
    }
    if (url.startsWith(root.href)) inputs.add(url);
    if (url.startsWith(root.href) && url.endsWith('.ts')) {
      const code = stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform', sourceUrl: url });
      return { shortCircuit: true, format: 'module', source: code };
    }
    if (url.startsWith(root.href) && url.endsWith('.json')) {
      return next(url, { ...context, importAttributes: { type: 'json' } });
    }
    return next(url, context);
  },
});
const load = name => import(new URL('src/' + name + '.ts', web));
const { authorize } = await load('access');
const { createProject, listProjects } = await load('projects');
export const contract = await load('contract');
export const files = await load('files');
export const store = await load('store');
export const { readWorkResume } = await load('work-resume');
export const chronicle = await import(new URL('src/chronicle-model.js.txt', web));
hook.deregister();

// Capture the loaded checkout and SQL together, before waiting for plan input.
// Keep the same SQL bytes for the digest and the actual migration.
const schema = new Map();
function migration(name) {
  const path = 'apps/web_planning/drizzle/' + name;
  const text = readFileSync(new URL(path, root), 'utf8');
  schema.set(path, text);
  return text;
}
const journal = JSON.parse(migration('meta/_journal.json'));
const statements = journal.entries.map(({ tag }) => migration(tag + '.sql'));
const current = currentEnvironment(inputs, schema, contract);

// D1 batches run inside the enclosing command transaction. A failed statement
// aborts the whole command, including any earlier revisions in a seed history.
function binding(db) {
  function prepare(sql, values = []) {
    return {
      bind: (...args) => prepare(sql, args.map(v => v instanceof ArrayBuffer ? new Uint8Array(v) : v)),
      all: async () => ({ results: db.prepare(sql).all(...values) }),
      first: async () => db.prepare(sql).get(...values) ?? null,
      run: async () => ({ meta: db.prepare(sql).run(...values) }),
    };
  }
  return {
    prepare,
    async batch(statements) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
  };
}

async function project(db, plan) {
  if (plan) {
    for (const sql of statements) db.exec(sql);
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
    const metadata = { environment: current, initial_plan_digest: contract.hash(contract.canonical(plan)) };
    db.exec('CREATE TABLE study_v2 (workspace TEXT PRIMARY KEY, metadata TEXT NOT NULL)');
    db.prepare('INSERT INTO study_v2 VALUES (?, ?)').run(randomUUID(), JSON.stringify(metadata));
  }
  const { workspace, metadata } = storedEnvironment(db);
  assert(contract.canonical(metadata.environment) === contract.canonical(current),
    'Study environment changed. Inspect with environment DIR and use the recorded checkout and runtime.');
  const env = {
    DB: binding(db), WORKSPACE_ID: workspace, APP_ORIGIN: 'https://study.invalid',
    OWNER_EMAIL: 'research@example.test', PROJECT_ENTRY_MODE: 'admitted-private-v1',
    PROJECT_ID: '00000000-0000-4000-8000-000000000001',
    AUTHOR_REF: '00000000-0000-4000-8000-000000000002', REQUEST_SECRET: randomUUID(),
  };
  const actor = { login: env.OWNER_EMAIL, localFixture: true };
  const entry = await authorize(new Request(env.APP_ORIGIN + '/projects'), env, actor, undefined, true);
  if (plan) await createProject(entry, { ...plan.setup, request_key: randomUUID() });
  const { projects, next } = await listProjects(entry);
  assert(!next && projects.length === 1, 'Expected one study project');
  const [item] = projects;
  const id = item.continuation_work_id;
  async function request() {
    const url = env.APP_ORIGIN + '/?project=' + item.project_id;
    const access = await authorize(new Request(url), env, actor);
    assert(id && access.project_id === item.project_id && access.continuationWork === id, 'Project scope mismatch');
    return access;
  }
  return { id, name: item.name, request, chain: await store.readWork(await request(), id) };
}

export async function withProject(dir, command, plan, run) {
  dir = resolve(dir);
  const file = resolve(dir, 'project.sqlite');
  const create = command === 'create';
  const readOnly = !create && command !== 'append';
  let owned = false;
  if (create) mkdirSync(dir, { mode: 0o700 });
  try {
    if (create) {
      closeSync(openSync(file, 'wx', 0o600));
      owned = true;
    }
    const db = openDatabase(dir, readOnly);
    try {
      db.exec(readOnly ? 'BEGIN' : 'BEGIN IMMEDIATE');
      const result = await run(await project(db, plan));
      db.exec('COMMIT');
      return result;
    } finally {
      db.close(); // Rolls back any uncommitted transaction.
    }
  } catch (error) {
    if (owned) unlinkSync(file);
    if (create) rmdirSync(dir);
    throw error;
  }
}
