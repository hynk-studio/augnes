import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { canonical, hash } from '../apps/web_planning/src/contract.ts';

// Measurement can bind the same driver to the accepted checkout, without
// copying the candidate's Worker, migrations or dependency tree into it.
const target = (file) => import(pathToFileURL(path.resolve('scripts', file)));
const { bundleWebPlanning, webRoot } = await target('build-web-planning.mjs');
const { startLocal, fixtureScope } = await target('web-planning-local-runtime.mjs');
const { agentOfferFixture } = await target('web-planning-agent-offer-checks.mjs');
const require = createRequire(path.join(webRoot, 'package.json'));
const { calculateJwkThumbprint, exportJWK, generateKeyPair, SignJWT } = require('jose');
export const root = process.env.AUGNES_CANONICAL_TEMP_ROOT;
assert(root, 'owned_test_root_required');
export const projects = '/api/key-projects',
  control = '/api/key-connections',
  tokenPath = '/oauth/agent-keys';
export const registered = '/api/agent-projects',
  reg = 'agent_reg_Comparison';
export const article = {
  purpose: 'Assess a small synthetic sample.',
  question: 'Did a majority of the readings rise?',
  evidence: {
    source: 'synthetic:sample-a',
    text: 'Three of five recorded measurements rose. Two other rows were blank.',
  },
  judgment: 'The recorded sample suggests a rise.',
  uncertainty: 'The two missing rows may change the conclusion.',
  success_criterion: 'Explain how the missing rows affect the majority.',
  next_action: 'Compare both missing-row scenarios.',
};
export const creation = {
  ...article,
  name: 'Small sample',
  confirm: 'create-private-project',
  request_key: '066562d2-a8bd-42d1-b20a-26e1d72a9e91',
};
export const revision = (saved, n = 2) => ({
  ...article,
  next_action: 'Trial ' + n + ': check the missing observations.',
  request_key: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'),
  expected: { revision: saved.revision, fingerprint: saved.fingerprint },
});

export async function softwareKey() {
  const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: false });
  assert.equal(privateKey.extractable, false);
  const { kty, crv, x, y } = await exportJWK(publicKey);
  const jwk = { kty, crv, x, y };
  const kid = await calculateJwkThumbprint(jwk);
  return { jwk: { ...jwk, kid }, privateKey };
}
export function selection(origin, keys) {
  return {
    origin,
    workspace_id: fixtureScope.workspace_id,
    designation_id: randomUUID(),
    initial: keys[0].kid,
    keys,
    binding: null,
    suspended: [],
    participation: 'approved',
    projects: 'write',
    management: true,
    material: { status: 'granted', expires: Date.now() + 200 * 86400000, digest: hash(canonical(article.evidence)) },
  };
}
export const windowFor = (pin, action, target) => ({
  operation_id: randomUUID(),
  participant_id: pin.participant_id,
  expected_version: pin.version,
  action,
  target,
});

export async function form(origin, key, { manage = false, claims = {}, header = {}, days = 0, fields = {} } = {}) {
  const { kid } = key.jwk;
  const now = Math.floor(Date.now() / 1000) + 86400 * days;
  const assertion = await new SignJWT({
    iss: kid,
    sub: kid,
    aud: origin + tokenPath,
    iat: now,
    exp: now + 60,
    jti: randomUUID(),
    ...claims,
  })
    .setProtectedHeader({ kid, alg: 'ES256', ...header })
    .sign(key.privateKey);
  return new URLSearchParams({
    client_id: kid,
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: assertion,
    resource: origin + (manage ? control : projects),
    grant_type: 'client_credentials',
    scope: manage ? 'augnes:manage-connection' : 'augnes:projects',
    ...fields,
  });
}

// Only this disposable wrapper changes clocks. Count statements (including
// batches and both bindings) separately from read/write rows reported by D1.
async function instrument(directory, days) {
  const entry = path.join(directory, 'meter-' + days + '.mjs');
  await writeFile(
    entry,
    `
    import worker from ${JSON.stringify(path.join(webRoot, 'src/recipient-worker.ts'))};
    const RealDate=Date,days=${days};
    if(days) globalThis.Date=class extends RealDate {
      constructor(...args){ super(...(args.length?args:[Date.now()])); }
      static now(){return RealDate.now()+days*86400000;}
    };
    function meter(db,counts) {
      function record(r) {
        const {rows_read,rows_written}=r.meta;
        if(!Number.isInteger(rows_read)||!Number.isInteger(rows_written)) throw new Error('metrics_missing');
        counts.statements++; counts.read+=rows_read; counts.written+=rows_written;
        return r;
      }
      function wrap(raw){return {raw,bind(...args){return wrap(raw.bind(...args));},
        async all(){return record(await raw.all());},async run(){return record(await raw.run());},
        async first(column){const row=(await this.all()).results[0];return (column?row?.[column]:row)??null;}};}
      return {prepare(sql){return wrap(db.prepare(days?sql.replaceAll("'now'","'now','+"+days+" days'"):sql));},
        async batch(items){return (await db.batch(items.map(i=>i.raw))).map(record);}};
    }
    export default {async fetch(request,env){
      const counts={statements:0,read:0,written:0};
      const context={...env,DB:meter(env.DB,counts)};
      if(env.AGENT_KEY_EXCHANGES)context.AGENT_KEY_EXCHANGES=meter(env.AGENT_KEY_EXCHANGES,counts);
      const response=await worker.fetch(request,context);
      const out=new Response(response.body,response);
      out.headers.set('x-local-d1',JSON.stringify(counts)); return out;
    }};
  `
  );
  return (await bundleWebPlanning(entry, ['workerd'])).code;
}

export async function fixture(name, { origin = 'https://127.0.0.1:34443', baseline = false, empty = false } = {}) {
  const directory = path.join(root, name);
  await mkdir(directory);
  const script = await instrument(directory, 0);
  const server = await startLocal({ root: directory, code: script, seedMapping: !empty });
  try {
    const metrics = [],
      provider = agentOfferFixture(origin, {
        fetch() {
          throw new Error('unexpected_outbound');
        },
      });
    const bindings = {
      ...server.env,
      APP_ORIGIN: origin,
      PUBLIC_RECIPIENT_ORIGIN: origin,
      PUBLIC_PROJECT_REQUEST_ORIGIN: origin,
      PROJECT_ENTRY_MODE: 'admitted-private-v1',
      PUBLIC_SUCCESSION_MODE: 'verified-email-home-v1',
      PARTICIPATION_MODE: 'verified-recipient-v1',
      PUBLIC_REQUEST_MODE: 'selected-public-request-v1',
      REQUEST_APPLICATION_MODE: 'verified-email-applicant-v1',
      PUBLIC_BETA_MODE: 'capped-email-v1',
      BETA_AUTHOR_LIMIT: '10',
      BETA_ENROLLMENT: 'paused',
      PROJECT_ADMITTED_EMAILS: '[]',
    };
    const external = {
      WORKOS_AGENT_ISSUER: 'https://agent-authkit.example.test',
      BETA_AGENT_INTAKE: JSON.stringify({
        mode: 'open',
        publications: [],
        suspended: [],
        max_participants: 1,
        daily_calls: 20,
        daily_calls_per_participant: 20,
      }),
      BETA_AGENT_PROJECTS: JSON.stringify({ mode: 'open', eligible: [reg], max_owners: 1, max_projects: 1 }),
    };
    const codes = new Map([[0, script]]);
    async function configure(p, window, options = {}) {
      const { days = 0, registered = false, extra = {} } = options;
      if (!codes.has(days)) {
        assert(Number.isSafeInteger(days) && days > 0 && days <= 200);
        codes.set(days, await instrument(directory, days));
        const { sql } = await server.db
          .prepare("SELECT sql FROM sqlite_master WHERE name='web_planning_beta_clock'")
          .first();
        await server.db.batch([
          server.db.prepare('DROP VIEW web_planning_beta_clock'),
          server.db.prepare(sql.replace(/'now'(?:,'\+\d+ days')?/, "'now','+" + days + " days'")),
        ]);
      }
      await server.setOptions({
        script: codes.get(days),
        bindings: {
          ...bindings,
          ...(registered ? external : {}),
          ...(p ? { BETA_AGENT_KEY_POLICY: JSON.stringify(p) } : {}),
          ...(window ? { BETA_AGENT_KEY_CONTROL: JSON.stringify(window) } : {}),
          ...extra,
        },
        outboundService: registered
          ? provider.fetch
          : () => {
              throw new Error('unexpected_outbound');
            },
        d1Databases: {
          DB: 'web-planning-local-only',
          ...(!baseline ? { AGENT_KEY_EXCHANGES: 'isolated-key-exchanges' } : {}),
        },
      });
    }
    await configure();
    if (!baseline) {
      const db = await server.mf.getD1Database('AGENT_KEY_EXCHANGES');
      const sql = await readFile(path.join(webRoot, 'agent-key-exchanges/0001_exchanges.sql'), 'utf8');
      for (const statement of sql.split(';')) if (statement.trim()) await db.prepare(statement).run();
    }
    function measure(response, operation, start, cpu) {
      const counts = JSON.parse(response.headers.get('x-local-d1'));
      assert(counts && counts.statements <= 40);
      const { user, system } = process.cpuUsage(cpu);
      metrics.push({
        operation,
        ...counts,
        status: response.status,
        ms: performance.now() - start,
        driver_us: user + system,
      });
    }
    async function dispatch(url, init, operation) {
      const start = performance.now(),
        cpu = process.cpuUsage();
      const response = await server.mf.dispatchFetch(url, { ...init, redirect: 'manual' });
      measure(response, operation, start, cpu);
      return response;
    }
    async function request(route, { token, body, headers = {}, status = 200, operation = 'read' } = {}) {
      const exchange = body instanceof URLSearchParams;
      const response = await dispatch(
        origin + route,
        {
          method: body ? 'POST' : 'GET',
          headers: {
            ...(token ? { authorization: 'Bearer ' + token } : {}),
            ...(body ? { 'content-type': exchange ? 'application/x-www-form-urlencoded' : 'application/json' } : {}),
            ...headers,
          },
          body: body ? (exchange ? body.toString() : JSON.stringify(body)) : undefined,
        },
        operation
      );
      assert(!response.headers.has('set-cookie'));
      const value = await response.json();
      assert.equal(
        response.status,
        status,
        operation + ' expected ' + status + ' received ' + response.status + ' (' + (value.error ?? 'success') + ')'
      );
      if (exchange) assert.equal(response.headers.get('cache-control'), 'no-store');
      return value;
    }
    async function issue(key, options = {}) {
      const result = await request(tokenPath, {
        operation: 'exchange',
        body: await form(origin, key, options),
        status: options.status,
      });
      if (options.status && options.status !== 200) return result;
      assert(
        result.token_type === 'Bearer' &&
          result.expires_in > 0 &&
          result.expires_in <= 60 &&
          /^[A-Za-z0-9_-]{43}$/.test(result.access_token) &&
          !result.refresh_token
      );
      return result.access_token;
    }
    const registration = (changes = {}) =>
      provider.token({ sub: reg, scope: 'augnes:projects', aud: origin + registered, ...changes });
    return {
      server,
      origin,
      configure,
      issue,
      request,
      dispatch,
      registration,
      metrics,
      provider,
      close: () => server.close(),
    };
  } catch (error) {
    await server.close();
    throw error;
  }
}
