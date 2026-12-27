// Run this file from the root of the checkout under measurement. The control
// can use the candidate's script without adding anything to its tracked tree.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { buildCanonicalChildEnvironment, cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from './canonical-test-environment.mjs';

const target = file => import(pathToFileURL(path.resolve(file)));
const origin = 'https://recipient.example.test';
const MiB = 1024 ** 2;
const rounds = 5;
const cases = [
  { name: 'small', owners: 1, projects: 2, extra: 13 },
  { name: 'ordinary', owners: 1, projects: 5, extra: 64 },
  { name: 'concurrent', owners: 10, projects: 5, extra: 64 },
  { name: 'archives', owners: 1, projects: 5, extra: 64, archived: 2 },
  { name: 'research', owners: 1, projects: 10, extra: 128, capacityMiB: 256 },
  { name: 'operations', owners: 1, projects: 20, extra: 256, capacityMiB: 512 },
  { name: 'notes', owners: 1, projects: 5, extra: 64, bytes: 0 },
  { name: 'churn', owners: 1, projects: 5, extra: 64, eraseFirst: 192 },
  { name: 'attachments', owners: 1, projects: 5, extra: 64, bytes: 262144 },
  { name: 'exchanges', owners: 1, projects: 5, extra: 64, exchangeBytes: 6 * MiB },
  { name: 'collaboration', owners: 1, projects: 5, extra: 64, issued: 64, active: 16 },
];

// The measured endpoint still runs in workerd with the checkout's recipient
// entry, request checks, SQL and D1. Keep one environment per original binding
// so the SDK can reuse its identity service. First reads use the same statement
// via all() to expose D1 metadata. No SQL or application values leave the Worker.
async function instrument(root, webRoot, bundleWebPlanning) {
  const entry = path.join(root, 'meter.mjs');
  await writeFile(entry, `
    import worker from ${JSON.stringify(path.join(webRoot, 'src/recipient-worker.ts'))};
    const requests = new AsyncLocalStorage();
    const environments = new WeakMap();
    function meter(db) {
      function read(result, sql) {
        const m = result.meta, totals = requests.getStore();
        if (!Number.isSafeInteger(m.rows_read) || !Number.isSafeInteger(m.rows_written)) {
          throw new Error('missing D1 metadata');
        }
        totals.statements++;
        totals.read += m.rows_read;
        totals.written += m.rows_written;
        if (/ AS activity\\b/i.test(sql)) totals.activityRead += m.rows_read;
        return result;
      }
      function wrap(raw, sql) {
        return {
          raw, sql,
          bind(...args) { return wrap(raw.bind(...args), sql); },
          async run() { requests.getStore().calls++; return read(await raw.run(), sql); },
          async all() { requests.getStore().calls++; return read(await raw.all(), sql); },
          async first(column) {
            const first = (await this.all()).results[0];
            if (first === undefined) return null;
            if (column === undefined) return first;
            if (!Object.hasOwn(first, column)) throw new Error('unknown D1 column');
            return first[column];
          },
        };
      }
      return {
        prepare(sql) { return wrap(db.prepare(sql), sql); },
        async batch(list) {
          requests.getStore().calls++;
          const result = await db.batch(list.map(s => s.raw));
          return result.map((r, i) => read(r, list[i].sql));
        },
      };
    }
    export default {
      async fetch(request, env) {
        const totals = { calls: 0, statements: 0, read: 0, written: 0, activityRead: 0 };
        if (!environments.has(env)) environments.set(env, { ...env, DB: meter(env.DB) });
        const response = await requests.run(totals, () => worker.fetch(request, environments.get(env)));
        const result = new Response(response.body, response);
        result.headers.set('x-local-d1', JSON.stringify(totals));
        return result;
      }
    };
  `);
  // The test adds a request-local meter to the production bundler's output.
  return 'import { AsyncLocalStorage } from "node:async_hooks";\n' + (await bundleWebPlanning(entry, ['workerd'])).code;
}

const digest = value => createHash('sha256').update(value).digest('hex');
const pair = header => header.split(';')[0];
const metrics = ['requests', 'calls', 'statements', 'read', 'written', 'activityRead', 'responseBytes', 'ms'];
function sum(rows) {
  return Object.fromEntries(metrics.map(key => [key, rows.reduce((n, row) => n + row[key], 0)]));
}
function summarize(rows) {
  assert(rows.length);
  const totals = sum(rows);
  const stats = { n: rows.length };
  for (const key of metrics) {
    const values = rows.map(row => row[key]).sort((a, b) => a - b);
    assert(values.every(n => Number.isFinite(n) && n >= 0), key + ' unavailable');
    const mid = values.length >> 1;
    stats[key] = { mean: totals[key] / rows.length, median: (values[mid] + values[(values.length - 1) >> 1]) / 2,
      min: values[0], max: values.at(-1) };
  }
  return stats;
}

// A fixture provider handles sign-in in memory. No real credentials, traffic
// or stored browser profile are used.
async function session(server, provider, email) {
  const send = (route, init = {}) => server.mf.dispatchFetch(origin + route, { redirect: 'manual', ...init });
  const start = await send('/auth/login', { method: 'POST', headers: { origin } });
  assert.equal(start.status, 303);
  const params = new URL(start.headers.get('location')).searchParams;
  const code = provider.issue(params.get('code_challenge'), email);
  const callback = await send('/auth/callback?' + new URLSearchParams({ code, state: params.get('state') }),
    { headers: { cookie: pair(start.headers.getSetCookie()[0]) } });
  assert.equal(callback.status, 303);
  const cookie = pair(callback.headers.getSetCookie().find(v => v.startsWith('__Host-augnes-recipient=')));
  return async function open(project) {
    const entry = await send(project ? '/?project=' + project.project_id : '/projects', { headers: { cookie } });
    assert.equal(entry.status, 200, 'open project');
    const csrf = (await entry.text()).match(/name="csrf-token" content="([^"]+)"/)?.[1];
    assert(csrf);
    const headers = { cookie: [cookie, ...entry.headers.getSetCookie().map(pair)].join('; ') };
    const scope = project ? { project_id: project.project_id, workspace_id: project.workspace_id } : {};
    if (project) headers['x-web-planning-project'] = project.project_id;
    return async function request(route, body, selected) {
      const readHeaders = selected ? { ...headers, 'x-web-planning-project': selected } : headers;
      const opts = body === undefined ? { headers: readHeaders } : { method: 'POST', headers: {
        ...headers, origin, 'content-type': 'application/json', 'x-csrf-token': csrf,
      }, body: JSON.stringify({ ...scope, ...body }) };
      const then = performance.now();
      const response = await send(route, opts);
      const text = await response.text();
      const ms = performance.now() - then;
      const data = JSON.parse(text);
      assert.equal(response.status, 200, [route.split('/').at(-1), data.error].join(' '));
      const stats = JSON.parse(response.headers.get('x-local-d1'));
      assert(stats.calls > 0 && stats.statements >= stats.calls && stats.statements <= 40);
      return { data, cost: { requests: 1, ...stats, responseBytes: Buffer.byteLength(text), ms } };
    };
  };
}

function draft(index, bytes) {
  return { definition: { goal: 'Check workshop evidence ' + index, success_criteria: ['Verify the date'], non_goals: [] },
    notes: [{ text: 'Review retained material.', source: 'Workshop log', provenance: 'user_declaration',
      observed_at: null, label: 'Next check' }],
    files: bytes ? [{ name: 'notes.txt', role: 'source', data: Buffer.alloc(bytes, 'entry-' + index + ' ').toString('base64') }] : [] };
}

async function seed(server, provider, spec, legacy, n, setup) {
  const { enrollBetaAuthor } = await target('apps/web_planning/src/beta-enrollment.ts');
  const { hash } = await target('apps/web_planning/src/contract.ts');
  const email = 'reader-' + n + '@example.test';
  const owner = hash(email), { db, env } = server;
  const member = await enrollBetaAuthor(env, db, owner);
  assert.equal(member.status, 'enrolled');
  if (spec.capacityMiB) {
    await db.prepare(`INSERT INTO web_planning_beta_policy
      (profile,projects,works,storage_bytes,reserve_bytes,active_grants,issued_grants,daily_projects,daily_works)
      VALUES (?,?,?,?,?,16,64,?,?)`).bind(spec.name, spec.projects, spec.extra, spec.capacityMiB * MiB,
      MiB, spec.projects * 4, spec.extra * 4).run();
    await db.prepare('INSERT INTO web_planning_beta_override (workspace_id,principal_hash,profile) VALUES (?,?,?)')
      .bind(env.WORKSPACE_ID, owner, spec.name).run();
  }
  const open = await session(server, provider, email);
  const account = await open();
  let hot;
  const archived = spec.archived ?? 0;
  for (let i = -archived; i < spec.projects; i++) {
    if (legacy && i === 1) {
      const { authorizeFixtureSecondProject } = await target('scripts/web-planning-beta-second-project-fixture.mjs');
      await authorizeFixtureSecondProject(db, env.WORKSPACE_ID, owner, hot.project.project_id);
    }
    const created = await account('/api/projects', { request_key: randomUUID(), name: 'Workshop ' + i,
      purpose: 'Check the date', judgment: { text: 'The posted time needs checking.', source: 'Venue notice' },
      unfinished: 'Check accessibility', next_action: 'Revisit the notice' });
    setup.projects.push(created.cost);
    const { project, saved } = created.data;
    if (i > 0) {
      if (spec.exchangeBytes || spec.issued && i === 1) {
        const editor = await open(project);
        const body = Buffer.alloc(spec.exchangeBytes ?? 4096, 'notice-' + i + ' ');
        const request = await editor('/api/work/' + saved.work_id + '/exchanges/save', {
          kind: 'request', basis: null, expected: { revision: saved.revision, fingerprint: saved.fingerprint },
          request_key: randomUUID(), message: 'Check this notice.', next_action: 'Record a correction.',
          files: [{ name: 'notice.txt', media_type: 'text/plain', bytes: body.length,
            digest: 'sha256:' + digest(body), data: body.toString('base64') }],
        });
        assert.equal(request.data.outcome, 'saved');
        setup.exchanges.push(request.cost);
        const path = '/api/work/' + saved.work_id + '/participation/';
        for (let j = 0; j < (spec.issued ?? 0); j++) {
          const grant_id = randomUUID();
          const issued = await editor(path + 'create', { grant_id, request: request.data.item.ref,
            expected: request.data.head, recipient: 'peer-' + j + '@example.test', brief: 'Check the date.',
            next_action: 'Send a corrected date.', indices: [0], expires: Date.now() + 3600000 });
          setup.issued.push(issued.cost);
          if (j < spec.issued - spec.active) {
            const revoked = await editor(path + 'revoke', { grant_id });
            assert(revoked.data.revoked_at);
            setup.revoked.push(revoked.cost);
          }
        }
      }
      continue;
    }
    const work = await open(project);
    let last;
    // The churn case reaches the rolling creation ceiling while ending with
    // the same live portfolio and content size as the ordinary case.
    for (let k = 1 - (spec.eraseFirst ?? 0); k <= spec.extra; k++) {
      const value = draft(k, spec.bytes ?? 4096);
      const ticket = await work('/api/drafts', value);
      const result = await work('/api/work/' + ticket.data.work_id + '/save', { ...value, ticket: ticket.data.ticket });
      last = result.data.saved;
      assert.equal(last.revision, 1);
      setup.works.push(sum([ticket.cost, result.cost]));
      if (k <= 0) {
        const erased = await work('/api/work/' + last.work_id + '/erase', {
          expected: { revision: last.revision, fingerprint: last.fingerprint }, confirm: 'erase-whole-work' });
        setup.erasures.push(erased.cost);
      }
    }
    const projectArchive = (archived, expected_version) => account('/api/projects/' + project.project_id + '/archive',
      { archived, expected_version });
    if (i < 0) {
      const preview = await account('/api/projects');
      const row = preview.data.projects.find(p => p.project_id === project.project_id);
      const result = await projectArchive(true, row.lifecycle_version);
      assert.equal(result.data.archived, true);
      setup.archives.push(result.cost);
    } else hot = { account, work, project, saved, last, projectArchive };
  }
  return hot;
}

async function snapshot(db) {
  const state = await db.prepare(`SELECT
    (SELECT count(*) FROM web_planning_beta_author) AS owners,
    (SELECT count(*) FROM web_planning_workspace WHERE singleton<>1) AS projects,
    (SELECT count(*) FROM web_planning_revision WHERE revision=1) AS works,
    (SELECT count(*) FROM web_planning_revision) AS revisions,
    (SELECT count(*) FROM web_planning_erased) AS tombstones,
    (SELECT coalesce(sum(length(cast(envelope AS blob))),0) FROM web_planning_revision) AS envelopes,
    (SELECT coalesce(sum(length(body)),0) FROM web_planning_file) AS bodies,
    (SELECT coalesce(sum(length(cast(disclosure AS blob))),0) FROM web_planning_participation) AS disclosures,
    (SELECT coalesce(sum(length(cast(data AS blob))),0) FROM web_planning_file_part) AS parts`).all();
  const row = state.results[0];
  assert(state.meta.size_after > 0);
  return { ...row, contentBytes: row.envelopes + row.bodies + row.parts + row.disclosures, dbBytes: state.meta.size_after };
}

// One account traversal, including every archived project and every work page.
// The fixed cases fit one project page. Enforce that assumption explicitly.
async function scan(owner, spec) {
  const list = await owner.account('/api/projects');
  assert.equal(list.data.next, null);
  const costs = [list.cost];
  for (const project of list.data.projects) {
    const hot = project.project_id === owner.project.project_id;
    const count = hot || project.archived ? 1 + spec.extra : 1;
    const seen = new Set();
    let cursor, pages = 0;
    do {
      const page = await owner.account('/api/works' + (cursor ? '?cursor=' + cursor : ''), undefined, project.project_id);
      costs.push(page.cost);
      for (const item of page.data.items) {
        assert(!seen.has(item.work_id));
        seen.add(item.work_id);
      }
      cursor = page.data.next;
      assert(++pages <= Math.ceil(count / 10));
    } while (cursor);
    assert.equal(seen.size, count);
  }
  return sum(costs);
}

async function exercise(owners, spec, legacy, initial) {
  const samples = {};
  const each = async (action, run) => {
    const rows = await Promise.all(owners.map(run));
    (samples[action] ??= []).push(...rows);
  };
  await each('allWorkPages', o => scan(o, spec));
  for (let round = 1; round <= rounds; round++) {
    await each('account', async o => (await o.account('/api/account/overview')).cost);
    await each('projects', async o => {
      const { data, cost } = await o.account('/api/projects');
      assert.equal(data.projects.length, spec.projects + (spec.archived ?? 0));
      if (!legacy) {
        assert.equal(data.usage.projects.used, spec.projects);
        assert.equal(data.usage.works.used, spec.extra);
        assert.equal(data.usage.grants.used, spec.active ?? 0);
        assert.equal(data.usage.issued.used, spec.issued ?? 0);
        if (spec.eraseFirst) assert.equal(data.usage.creations.works.remaining, 0);
        if (round === 1) assert.equal(data.usage.storage.used * owners.length, initial.contentBytes);
      }
      return cost;
    });
    await each('workPage', async o => (await o.work('/api/works')).cost);
    await each('save', async o => {
      const target = '/api/work/' + o.last.work_id;
      const { revision, fingerprint } = o.last;
      const value = { ...draft(spec.extra, 1), files: o.last.files };
      value.definition.goal += ' update ' + round;
      const ticket = await o.work(target + '/ticket', { ...value, expected: { revision, fingerprint } });
      const result = await o.work(target + '/save', { ...value, ticket: ticket.data.ticket });
      o.last = result.data.saved;
      assert.equal(o.last.revision, revision + 1);
      return sum([ticket.cost, result.cost]);
    });
    await each('latest', async o => {
      const { data, cost } = await o.account('/api/account/overview?section=owned');
      const item = data.sections.owned.items.find(i => i.project_id === o.project.project_id);
      assert.equal(item.ref.fingerprint, o.saved.fingerprint);
      assert.equal(item.latest_activity.ref.fingerprint, o.last.fingerprint);
      return cost;
    });
    if (legacy) continue;
    await each('openWork', async o => {
      const { data, cost } = await o.work('/api/work/' + o.last.work_id);
      o.workVersion = data.lifecycle_version;
      assert(Number.isSafeInteger(o.workVersion));
      return cost;
    });
    for (const archived of [true, false]) {
      await each(archived ? 'archiveWork' : 'restoreWork', async o => {
        const result = await o.work('/api/work/' + o.last.work_id + '/archive', { archived, expected_version: o.workVersion,
          expected: { revision:o.last.revision, fingerprint:o.last.fingerprint } });
        o.workVersion = result.data.lifecycle_version;
        assert.equal(result.data.archived, archived);
        return result.cost;
      });
    }
    await each('refreshProjects', async o => {
      const { data, cost } = await o.account('/api/projects');
      o.projectVersion = data.projects.find(p => p.project_id === o.project.project_id).lifecycle_version;
      assert(Number.isSafeInteger(o.projectVersion));
      return cost;
    });
    for (const archived of [true, false]) {
      await each(archived ? 'archiveProject' : 'restoreProject', async o => {
        const result = await o.projectArchive(archived, o.projectVersion);
        o.projectVersion = result.data.lifecycle_version;
        assert.equal(result.data.archived, archived);
        return result.cost;
      });
    }
  }
  return Object.fromEntries(Object.entries(samples).map(([k, rows]) => [k, summarize(rows)]));
}

async function measure(spec, code, root, legacy) {
  const { startLocal } = await target('scripts/web-planning-local-runtime.mjs');
  const { fixtureClientId, fixtureIssuer, fixtureProvider } = await target('scripts/web-planning-recipient-signin-checks.mjs');
  const provider = fixtureProvider();
  const server = await startLocal({ root: path.join(root, spec.name), direct: true, access: null, code, bindings: {
    APP_ORIGIN: origin, PUBLIC_RECIPIENT_ORIGIN: origin, PROJECT_ENTRY_MODE: 'admitted-private-v1',
    PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1', PARTICIPATION_MODE: 'verified-recipient-v1',
    PUBLIC_BETA_MODE: 'capped-email-v1', BETA_ENROLLMENT: 'open', BETA_AUTHOR_LIMIT: '10',
    WORKOS_CLIENT_ID: fixtureClientId, WORKOS_ISSUER: fixtureIssuer, WORKOS_COOKIE_PASSWORD: randomUUID() + randomUUID(),
  } });
  try {
    await server.setOptions({ outboundService: request => provider.fetch(request) });
    const empty = await snapshot(server.db);
    if (spec.exchangeBytes) {
      const paid = await server.db.prepare("UPDATE web_planning_beta_default SET profile='paid' WHERE singleton=1").run();
      assert.equal(paid.meta.changes, 1);
    }
    const setup = { projects: [], works: [], erasures: [], archives: [], exchanges: [], issued: [], revoked: [] };
    const owners = await Promise.all(Array.from({ length: spec.owners }, (_, n) => seed(server, provider, spec, legacy, n, setup)));
    const initial = await snapshot(server.db);
    assert.equal(initial.owners, spec.owners);
    assert.equal(initial.tombstones, (spec.eraseFirst ?? 0) * spec.owners);
    assert.equal(initial.works, (spec.projects + spec.extra + (spec.archived ?? 0) * (1 + spec.extra)) * spec.owners);
    if (spec.exchangeBytes) assert.equal(initial.parts, (spec.projects - 1) * 4 * Math.ceil(spec.exchangeBytes / 3));
    const operations = await exercise(owners, spec, legacy, initial);
    const final = await snapshot(server.db);
    assert.equal(final.revisions, initial.revisions + spec.owners * rounds);
    assert.equal(final.bodies, initial.bodies);
    assert.equal(final.parts, initial.parts);
    if (!legacy) {
      const reported = await Promise.all(owners.map(async o => (await o.account('/api/projects')).data.usage.storage.used));
      assert.equal(reported.reduce((a, b) => a + b, 0), final.contentBytes);
    }
    const creation = Object.fromEntries(Object.entries(setup).filter(([, rows]) => rows.length).map(([k, rows]) => [k, summarize(rows)]));
    return { spec, empty, initial, final, creation, operations };
  } finally { await server.close(); }
}

async function child(root, selected) {
  const { webRoot, bundleWebPlanning } = await target('scripts/build-web-planning.mjs');
  const journal = JSON.parse(await readFile(path.join(webRoot, 'drizzle/meta/_journal.json'), 'utf8'));
  const last = journal.entries.at(-1).tag;
  const legacy = last === '0021_retained_file_inventory';
  assert(legacy || last === '0022_beta_lifecycle' || last === '0023_agent_connection' || last === '0024_agent_intake' || last === '0025_agent_research' || last === '0026_agent_owner' || last === '0027_agent_control' || last === '0028_agent_succession' || last === '0029_private_conversations' || last === '0030_news_watch_links', 'check the migration boundary before comparing');
  const code = await instrument(root, webRoot, bundleWebPlanning);
  const worker = await bundleWebPlanning(path.join(webRoot, 'src/recipient-worker.ts'), ['workerd']);
  const migrations = await Promise.all(journal.entries.map(item => readFile(path.join(webRoot, 'drizzle', item.tag + '.sql'))));
  const results = { last, recipientSha256: digest(worker.code), migrationsSha256: digest(Buffer.concat(migrations)),
    instrumentedSha256: digest(code), scriptSha256: digest(await readFile(fileURLToPath(import.meta.url))),
    node: process.version, platform: process.platform, arch: process.arch, rounds, cases: [] };
  for (const spec of cases.filter(c => (!legacy || c.name === 'small') && (!selected || c.name === selected))) {
    console.error('Measuring', last, spec.name);
    const result = await measure(spec, code, root, legacy);
    results.cases.push(result);
    console.error('Completed ' + spec.name, 'reads/operation', JSON.stringify(Object.fromEntries(
      Object.entries(result.operations).map(([key, value]) => [key, value.read.median]))));
    await writeFile(path.join(root, 'report.json'), JSON.stringify(results, null, 2));
  }
  assert(results.cases.length);
}

if (process.argv[2] === '--child' && process.env.AUGNES_CANONICAL_TEMP_ROOT) {
  await child(process.env.AUGNES_CANONICAL_TEMP_ROOT, process.argv[3]);
} else {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && !cases.some(c => c.name === args[0]))) {
    throw new Error('Omit the scenario to run all applicable cases or choose ' + cases.map(c => c.name).join(', '));
  }
  const owner = createCanonicalTestResourceRoot('ag-suite-');
  let report;
  try {
    for (const dir of ['home', 'runtime-state']) await mkdir(path.join(owner.root, dir));
    const env = buildCanonicalChildEnvironment({ temporaryRoot: owner.root });
    const run = await runCanonicalChild({ suite: 'web-planning', label: 'beta-lifecycle-measurement',
      command: process.execPath, args: ['--import', 'tsx', fileURLToPath(import.meta.url), '--child', ...args],
      cwd: process.cwd(), resourceOwner: owner, env, timeoutMs: 300000, stdout: process.stderr, log: console.error });
    const failure = canonicalChildAcceptanceFailure(run, { requireNaturalExit: true });
    if (failure) {
      const partial = await readFile(path.join(owner.root, 'report.json'), 'utf8').catch(() => null);
      if (partial) console.log(JSON.stringify({ ...JSON.parse(partial), incomplete: true }, null, 2));
      throw failure;
    }
    report = await readFile(path.join(owner.root, 'report.json'), 'utf8');
  } finally {
    const [cleanup] = cleanupCanonicalTestResources([owner]);
    if (!cleanup.completed) throw new Error('Lifecycle measurement cleanup failed');
  }
  console.log(report);
}
