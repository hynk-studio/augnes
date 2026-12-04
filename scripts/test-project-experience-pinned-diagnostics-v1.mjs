#!/usr/bin/env node
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { createProjectExperienceRequestDiagnosticsV1 } from './project-experience-request-diagnostics-v1.mjs';
import { CONSUMER_DIAGNOSTIC_BINDING_V1 } from './project-experience-consumer-diagnostics-v1.mjs';
import { loadProjectClientScopeTestRuntime } from './project-client-scope-test-runtime.mjs';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const phase = 'companion_first_work_access';
const route = '/api/vnext/operator/host-round-trip';
const url = `http://localhost:3000${route}`;

function fixture(options = {}) {
  const collector = createProjectExperienceRequestDiagnosticsV1(options);
  const connection = collector.connection(); collector.phase(phase);
  const packets = [], calls = [], receivers = [];
  let id = 0, throwTransport = false, returnedPromise = Promise.resolve(null), knownCallSite = true;
  const observe = payload => collector.observe(connection, payload);
  const start = (requestId, headers, frames = []) => observe({ method: 'Network.requestWillBeSent', params: {
    requestId, type: 'Fetch', request: { url, method: 'GET', headers },
    initiator: { stack: { callFrames: frames.map(url => ({ url })) } },
  } });
  const window = {
    [CONSUMER_DIAGNOSTIC_BINDING_V1](payload) {
      if (throwTransport) throw new Error('synthetic-transport-error');
      packets.push(payload);
      observe({ method: 'Runtime.bindingCalled', params: { name: CONSUMER_DIAGNOSTIC_BINDING_V1, payload } });
    },
    fetch(...args) {
      receivers.push(this);
      const frames = [...new Error().stack.matchAll(/augnes-pe-diagnostic\/[a-f0-9]+\/[a-f0-9-]+\/\d+/g)].map(match => match[0]);
      if (knownCallSite) frames.push(args[1]?.headers?.['x-augnes-e2e-probe'] === 'unavailable-execution-v1'
        ? 'augnes-project-experience-marked-probe-v1'
        : 'webpack-internal:///(app-pages-browser)/./components/delegated-work/use-delegated-codex-work-v0-1.ts');
      calls.push(args); start(`raw-request-${++id}`, args[1]?.headers, frames);
      return returnedPromise;
    },
  };
  vm.runInNewContext(collector.browserSource(), { window, location: { hostname: 'localhost' },
    crypto: { randomUUID: () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' } });
  const portal = window.__augnesProjectExperienceDiagnosticsV1;
  const observer = portal.consumer({});
  const response = (requestId = `raw-request-${id}`) => observe({ method: 'Network.responseReceived', params: {
    requestId, type: 'Fetch', response: { url, status: 404 },
  } });
  const failure = (requestId = `raw-request-${id}`) => observe({ method: 'Network.loadingFailed', params: {
    requestId, type: 'Fetch', errorText: 'net::ERR_ABORTED', canceled: true,
  } });
  return { collector, connection, observe, start, response, failure, portal, observer, window, packets, calls, receivers,
    snapshot: () => collector.snapshot('scenario_failure').host_round_trip_pins,
    promise: value => { returnedPromise = value; }, transportFailure: () => { throwTransport = true; },
    unrelatedCallSite: () => { knownCallSite = false; } };
}

// Execute the actual hook, including its unchanged abort call and cleanup. The
// same controlled headers/body schedule produces the same request and UI state
// with the observer absent or present; no timers or additional fetches appear.
for (const outcome of ['complete', 'body-failed', 'cleanup-during-body']) {
  const runs = [];
  for (const instrumented of [false, true]) {
    const f = fixture();
    const effects = [], states = [], requests = [];
    let jsonCalls = 0, resolveBody, rejectBody;
    const body = new Promise((resolve, reject) => { resolveBody = resolve; rejectBody = reject; });
    const response = { status: 404, ok: false, json() { jsonCalls++; return body; } };
    const nativeFetch = f.window.fetch;
    f.promise(Promise.resolve(response));
    const fetch = (...args) => { requests.push(args); return nativeFetch(...args); };
    f.window.fetch = fetch;
    const react = { useRef: current => ({ current }), useCallback: callback => callback,
      useState: initial => [initial, value => states.push(value)], useEffect: effect => effects.push(effect) };
    const source = readFileSync(new URL('../components/delegated-work/use-delegated-codex-work-v0-1.ts', import.meta.url), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const exports = {};
    const scoped = loadProjectClientScopeTestRuntime({ react, fetch, projectId: 'project:diagnostic-scope' });
    vm.runInNewContext(code, { exports, require: name => {
      if (name === '@/components/workbench/semantic-review/project-client-scope') return scoped;
      assert.equal(name, 'react'); return react;
    }, fetch,
      AbortController, window: { setTimeout() { assert.fail('unavailable projection cannot poll'); } } });
    const hook = exports.useDelegatedCodexWorkV01(true, instrumented ? f.observer : null);
    const cleanups = effects.map(effect => effect());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(jsonCalls, 1, JSON.stringify({ instrumented, states, requests: requests.length }));
    assert.equal(requests.length, 1);
    assert.equal(new Headers(requests[0][1].headers).get('Augnes-Project-Id'), 'project:diagnostic-scope');
    if (outcome === 'cleanup-during-body') cleanups.forEach(cleanup => cleanup?.());
    if (outcome === 'body-failed') rejectBody(new Error('synthetic body failure'));
    else resolveBody({ error_code: 'not_found' });
    await new Promise(resolve => setImmediate(resolve));
    if (outcome !== 'cleanup-during-body') cleanups.forEach(cleanup => cleanup?.());
    const observed = { states, jsonCalls, requests: requests.map(([path, options]) => ({ path,
      method: options.method, credentials: options.credentials, cache: options.cache, aborted: options.signal.aborted,
      headers: [...new Headers(options.headers)],
      keys: Object.keys(options) })), count: hook.requestCountRef.current };
    runs.push(JSON.stringify(observed));
    if (instrumented) {
      const pin = f.snapshot().requests[0];
      assert.equal(pin.body_settlement, outcome === 'body-failed' ? 'failed' : 'completed');
      assert.equal(pin.cleanup_signal_abort_proven, outcome === 'cleanup-during-body');
      if (outcome === 'cleanup-during-body') assert.equal(pin.body_completed_before_abort, false);
    }
  }
  assert.equal(runs[0], runs[1], outcome);
}

// Pin every reviewed action/assertion, marked probe, navigation and deadline.
// The phase digest extends the 7597ed20 baseline with explicit retained-note
// save/reopen; all prior actions remain. #1316 prospectively adds B, separately
// tested by the private verdict regressions; strip only its exact call sites.
{
  const currentSource = readFileSync(new URL('./browser-validate-project-experience-v1.mjs', import.meta.url), 'utf8');
  // #1608 adds two real navigation journeys and replaces the misleading
  // named-project settings control with an explicit workspace-default exit.
  // Bind those exact additions, then retain every earlier phase/action digest.
  const navigationAdaptations = [
    ['      await checkIndependentProjectNavigation(accessDatabasePath, manifest, projectAlphaId);\n', ''],
    ['    await checkProjectDetailNavigation(fixture, projectBetaId);\n', ''],
    ['    assert.equal(await evaluateString(\'document.querySelector("[data-workspace-project-management]").textContent.trim()\'), "Manage workspace default");\n    await clickSelector(\'[data-workspace-project-management]\');\n', '    await clickSelector(\'a[data-project-context-label="Current project"]\');\n'],
    ['"AI Workplane explicit workspace settings return"', '"AI Workplane project settings return"'],
  ];
  const assertNavigationSites = text => {
    for (const [current] of navigationAdaptations)
      assert.equal(text.split(current).length, 2, 'exact project navigation call site');
  };
  assertNavigationSites(currentSource);
  for (const [current] of navigationAdaptations) {
    assert.throws(() => assertNavigationSites(currentSource.replace(current, '')));
    assert.throws(() => assertNavigationSites(currentSource + current));
  }
  const source = navigationAdaptations.reduce((text, [current, prior]) => text.replace(current, prior), currentSource);
  const file = ts.createSourceFile('owner.mjs', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const tokens = text => {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
    const values = []; while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) values.push(scanner.getTokenText());
    return values;
  };
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const navigationFunctions = {
    checkProjectDetailNavigation: '8d3e3269f37a337434d6d038f1af90d4c0e119eeea42331de43ffba1daec763c',
    registerNavigationProject: 'abca9f8cde04b46488e3ca61e27084db058ef15f152223a1a6c3290c047fe3bc',
    checkIndependentProjectNavigation: 'a5beeca942f667acced1b42c924c977b6872978a796ed2c53ccdac860d398ff1',
    validateProductShell: 'a50233a24608e12ee0d816f1ba4433b053f4c9162f33237f2c943df99699a359',
  };
  const assertNavigationFunctions = text => {
    const parsed = ts.createSourceFile('navigation.mjs', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const found = [];
    for (const node of parsed.statements) {
      if (!ts.isFunctionDeclaration(node) || !Object.hasOwn(navigationFunctions, node.name?.text)) continue;
      assert.equal(hash(tokens(node.getText(parsed))), navigationFunctions[node.name.text], node.name.text);
      found.push(node.name.text);
    }
    assert.deepEqual(found.sort(), Object.keys(navigationFunctions).sort());
  };
  assertNavigationFunctions(currentSource);
  for (const assertion of [
    'assert.equal(observed.label, "Viewed project");',
    'assert.deepEqual(betaAfter.current_packet, beta.current_packet);',
    'assert(ownRequests.every(entry => entry.project === projectA), JSON.stringify(ownRequests));',
  ]) {
    assert.equal(currentSource.split(assertion).length, 2);
    assert.throws(() => assertNavigationFunctions(currentSource.replace(assertion, '')),
      'Removing visible identity, independent B state or actual A request checks refuses');
  }
  // #1599 adds controlled genuine-response/departure checks. Project only
  // these five exact additions/replacements back to the unchanged prior actions.
  // The original phase/function digests, negative verdicts and deadlines below
  // remain byte-identical. Separately bind the new helper and its transport gate.
  const nativePreparationAdditions = [
    ["    const preparationBrowser = { cdp, evaluate: evaluateJson, waitForCondition, projectId: projectAlphaId, checkDeparture: true };\n    await checkInitialPreparationResponse(preparationBrowser, { goal,\n      success_criteria: [\"The saved definition reads back in the Browser\"], non_goals: [\"Do not start execution\"] });\n", "    await setFormControlValue('textarea[name=\"first-work-goal\"]', goal);\n    await setFormControlValue('textarea[name=\"first-work-success-criteria\"]', \"The saved definition reads back in the Browser\");\n    await setFormControlValue('textarea[name=\"first-work-non-goals\"]', \"Do not start execution\");\n    await waitForCondition(`document.querySelector('[data-first-work-action=\"save\"]:not(:disabled)') !== null`, \"Companion first-work save enabled\");\n    await clickSelector('[data-first-work-action=\"save\"]');\n"],
    ["      let unfinishedDepartureChecked = false;\n", ""],
    ["        if (!unfinishedDepartureChecked) {\n          await checkPreparationStay(preparationBrowser);\n          assert.equal(await evaluateBoolean(\"document.querySelector('[data-work-revision-action=save]').disabled\"), true);\n          unfinishedDepartureChecked = true;\n        }\n", ""],
    ["      await checkPreparationDepartureControls(preparationBrowser);\n      assert.deepEqual(packets().filter(row => finalPackets.some(prior => prior.record_id === row.record_id)), finalPackets);\n      assert.deepEqual(effects(), effectsBefore);\n", ""],
    ["      selected_note_save_correction_reopened_readback: true, note_only_work_definition_unchanged: true,\n      pending_departure_revision_readback: true,\n", "      selected_note_save_correction_reopened_readback: true, work_definition_unchanged: true,\n"],
  ];
  const nativeSource = readFileSync(new URL('./native-work-preparation-browser-checks.mjs', import.meta.url), 'utf8');
  // Pin the complete helper, including the enabled Save action and its genuine response gate.
  assert.equal(hash(tokens(nativeSource)), '4d82dfc8ddc171c6bf005c7d96e5a33cb9f4f41debb01243984e1b067a37d2ab', 'exact Native preparation regression owner');
  const assertNativeSites = text => { for (const [addition] of nativePreparationAdditions)
    assert.equal(text.split(addition).length, 2, 'exact required Native preparation call site'); };
  assertNativeSites(source);
  for (const [addition] of nativePreparationAdditions) {
    assert.throws(() => assertNativeSites(source.replace(addition, '')), 'Missing required Native regression refuses');
    assert.throws(() => assertNativeSites(source + addition), 'Duplicate Native regression refuses');
  }
  // Bind the saved-source comparison immediately before the existing read-only
  // assertion, so the other phase actions can retain their reviewed digest.
  const comparisonStart = "        const comparison = '[data-current-source-comparison]';";
  const comparisonEnd = '        assert.deepEqual(requests.slice(requestOffset).filter(request => request.method !== \'GET\'), [], "disclosure and rereading issue no mutation-shaped requests");';
  assert.equal(source.split(comparisonStart).length, 2, 'one saved-source comparison');
  assert.equal(source.split(comparisonEnd).length, 2, 'one saved-source read-only assertion');
  const comparison = source.slice(source.indexOf(comparisonStart), source.indexOf(comparisonEnd));
  assert.equal(hash(tokens(comparison)), '7cb0d725b6820cf04c72609543848d170dce6b854d238c57d64b67ee6a90fbf3', 'saved-source comparison before the read-only assertion');
  const prospectiveAdditions = [
    [comparison, ''],
    ...nativePreparationAdditions,
    ["    if (unexpectedFailedRequests.length) console.log(JSON.stringify({ project_experience_failed_request_counts:\n      unexpectedFailedRequests.slice(0, 32).map(entry => ({ phase: entry.phase,\n        route: entry.path?.startsWith('/projects/') ? '/projects/:project' : entry.path,\n        error: entry.error_text, ...requestVerdicts.failureDetails(entry),\n        guide: entry.path === '/api/augnes/read/guide-brief' ? requestVerdicts.guideEffectReplayCancellation(entry) : undefined })) }));\n", ''],
    // #1545 records the failing assertion before bulky diagnostics. Strip only
    // these exact observational statements; all prior assertions remain pinned.
    ...["page_errors", "management_hydration_warning_count", "unexpected_console_errors",
      "unexpected_failed_requests", "external_requests", "onboarding_path_privacy",
      "recovery_path_privacy", "detailed_field_completion", "semantic_markers",
      "unexpected_execution_requests", "database_integrity", "semantic_authority",
      "real_provider_acceptance"].map(id => [`currentGlobalAssertion = "${id}";`, '']),
    ["    if (phase === \"project_experience_global_boundaries\") {\n      process.stdout.write(`${JSON.stringify({ project_experience_first_global_failure:\n        projectExperienceGlobalFailureV1(currentGlobalAssertion, error) })}\\n`);\n    }\n", ''],
    // #1545 admits only privately bound, completed effect-replay replacement.
    // Its behavioral and adversarial controls are integrated separately.
    ['  if (requestVerdicts.guideEffectReplayCancellation?.(entry).expected === true) return true;\n', ''],
    ['  if (requestVerdicts.inspectorEffectReplayCancellation?.(entry).expected === true) return true;\n', ''],
    ['  if (requestVerdicts.normallyConsumedFlight?.(entry).expected === true) return true;\n', ''],
    // #1512 pins its archive journey separately and preserves all prior digests.
    ['    await validateProjectArchiveV01({fixture,manifest,projectAlphaId,projectBetaId,projectAlphaDestination,projectBetaDestination});\n', ''],
    // #1448 adds a separately pinned saturation withdrawal journey. Remove
    // only this one call when checking every earlier action/assertion digest.
    ['    await validateSaturatedDirectionRevocationUI(directionDb, projectAlphaId);\n', ''],
    // #1399 adds saved-project discovery with its own exact action/assertion
    // pin below. Preserve the digest of every preceding phase unchanged.
    ['    await validateSavedProjectDiscoveryV02({ fixture, manifest, projectAlphaId, projectAlphaDestination });\n', ''],
    // #1382 adds one separately pinned human direction journey; every earlier
    // reviewed action, assertion and deadline retains its original digest.
    ['    await validateProjectDirectionUI(accessDatabasePath, projectAlphaId);\n', ''],
    ["        const refusalScenario = mode === 'session_refused' ? requestVerdicts.armSessionRefusalScenario() : null;\n", ''],
    [`            if (mode === 'session_refused') {
              const refused = Response.json({ error_code: 'operator_session_cookie_invalid' }, { status: 401 });
              window.__augnesProjectExperienceDiagnosticsV1?.sessionRefusal(refused, \${JSON.stringify(refusalScenario?.token ?? null)});
              return refused;
            }`, "            if (mode === 'session_refused') return Response.json({ error_code: 'operator_session_cookie_invalid' }, { status: 401 });"],
    [`            if (refusalScenario) {
              // The locked UI can settle before CDP delivers the canceled
              // request's terminal event. Drain observations before sealing.
              await waitForRequestQuiet();
              assert(beforeReadBoundaries.equals(noteDatabase.serialize()), 'session refusal changes no stored state');
              assert.deepEqual(effects(), effectsBefore);
              requestVerdicts.completeSessionRefusalScenario(refusalScenario);
            }
`, ''],
    ['          if (refusalScenario) requestVerdicts.closeSessionRefusalScenario(refusalScenario);\n', ''],
    ['  if (requestVerdicts.sessionRefusalCancellation?.(entry).expected === true) return true;\n', ''],
  ];
  for (const [addition] of prospectiveAdditions) assert.equal(source.split(addition).length, 2, 'exact prospective call site');
  // #1430 changes only these exact authentication transport selectors. Pin
  // their counts, then retain the historical digest of every action, assertion,
  // navigation, and deadline. No broad header or source normalization is used.
  const projectClientAdaptations = [
    ['cookie.name.startsWith("augnes_vnext_operator_session_v01")', 'cookie.name === "augnes_vnext_operator_session_v01"', 2],
    ['cookie.name.startsWith("augnes_vnext_repository_decision_session_v01")', 'cookie.name === "augnes_vnext_repository_decision_session_v01"', 2],
    ['cookie.name === projectDecisionCookieNameV01(manifest.project_id)', 'cookie.name ===\n            "augnes_vnext_repository_decision_session_v01"', 2],
    ["cache: 'no-store', headers: { 'Augnes-Project-Id': ${JSON.stringify(projectAlphaId)} }", "cache: 'no-store'", 3],
    ["'Content-Type': 'application/json', 'Augnes-Project-Id': ${JSON.stringify(projectAlphaId)}", "'Content-Type': 'application/json'", 2],
  ];
  for (const [current, , count] of projectClientAdaptations) assert.equal(source.split(current).length - 1, count, 'exact project-client adaptation');
  const withoutProspectiveAdditions = text => projectClientAdaptations.reduce((result, [current, previous]) => result.replaceAll(current, previous),
    prospectiveAdditions.reduce((result, [addition, previous]) => result.replace(addition, previous), text));
  const expected = {
    // The same non-mutating route matrix now runs after a supported-host
    // journey or an observed unsupported declaration. Pin its extracted body.
    checkRetiredRoutes: 'cfb8e4da486b4f375494851898b2e0748640b7b65183b32ec3b0261e5ebabc36',
    validateProjectArchiveV01: '3943ef92f3a879da142405086f6e84844f074d2370c175245b2a86d46ecf3028',
    validateSaturatedDirectionRevocationUI: 'b2e54b2f02862e8f3f04693d068fa9972ab1f5ecdc0eac4968fe97649361f019',
    validateSavedProjectDiscoveryV02: 'c9a79ea30f5485ad6322e712d267524a27e2d8a158693c1fbb81793f6897916d',
    // The direction editor and bounded disclosure of saved references are
    // included in the complete direction journey.
    validateProjectDirectionUI: '1a362790e253df7a36a0b8a94660fac1ac558c982a45413a6a64b1f011d4cd44',
    runPhase: '547dcdc354d69e5288144b6a888c436e546102d509cdec352673c929ec0191d2',
    navigate: '2dbcba067b8c962ccb04e72155be6129be5f4e4a2447935621ac85208cfefddf',
    waitForRequestQuiet: 'b6fe49600739070ebf72e8048a26b605a7ff2a255c7d1ad86a9ee0c35c7c3c74',
    expectedFailedRequest: '8d3be1d495c75a0ff27bf9c6feafed8821bc400ca2629aad0608f330ccf9ec3c',
  };
  const phases = [], found = [];
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(file) === 'runPhase') {
      const text = withoutProspectiveAdditions(node.getText(file)).replace(/^[ \t]*diagnosticProbe: true,\n/gm, '')
        .replace(/^[ \t]*\/\/ Observational only; the verdict completion above remains the sole owner\.\n[ \t]*requestDiagnostics\.completeProbe\?\.\(\);\n/gm, '');
      phases.push(tokens(text));
    }
    if (ts.isFunctionDeclaration(node) && Object.hasOwn(expected, node.name?.text)) {
      assert.equal(hash(tokens(withoutProspectiveAdditions(node.getText(file)))), expected[node.name.text], node.name.text); found.push(node.name.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(file); assert.equal(found.length, Object.keys(expected).length);
  assert.equal(hash(phases), '1a8292271888695674f4960180ac1213c2f9c65bdecc49653afd4c10b671a53f');
  const main = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'main');
  const calls = main.body.statements.filter(ts.isExpressionStatement).map(node => node.expression)
    .filter(ts.isAwaitExpression).map(node => node.expression).filter(ts.isCallExpression);
  const phaseName = call => call?.arguments?.[0]?.text;
  const retiredStep = calls.findIndex(call => call.expression.getText(file) === 'runRetiredRouteChecks');
  assert.equal(currentSource.match(/\brunRetiredRouteChecks\s*\(/gu)?.length, 2);
  assert.equal(phaseName(calls[retiredStep - 1]), 'rendered_state_responsive_matrix');
  assert.equal(phaseName(calls[retiredStep + 1]), 'project_experience_global_boundaries');
  const onboardingCatch = calls.find(call => ts.isPropertyAccessExpression(call.expression) &&
    call.expression.name.text === 'catch' && phaseName(call.expression.expression) === 'project_onboarding_and_naming');
  assert(onboardingCatch);
  assert.deepEqual(tokens(onboardingCatch.arguments[0].body.getText(file)), tokens(`{
    if (error !== nativeOnboardingUnavailable) throw error;
    await runRetiredRouteChecks();
    currentPhase = "project_onboarding_and_naming";
    throw error;
  }`));
  assert(source.includes('const DEFAULT_TIMEOUT_MS = 45_000;'));
  assert(source.includes('const REQUEST_QUIET_MS = 500;'));
  assert(source.includes('const ACCEPTANCE_BOUND_MS = 360_000;'));
}
// Controlled transport regression only. The real Browser journeys separately
// bind actual production writes and readback; no successful product state is
// manufactured by this unit fixture.
{
  const { nativePreparationBrowser } = await import('./native-work-preparation-browser-checks.mjs');
  for (const outcome of ['return', 'lost', 'malformed']) {
    let requests = 0, settled = false;
    const response = Response.json({ fixture_response: true }, { status: 201 });
    const original = async () => { requests++; return response; };
    const window = { fetch: original };
    const ui = nativePreparationBrowser({
      evaluate: expression => vm.runInNewContext(expression, { window, Response, TypeError }),
    });
    await ui.hold('fixture_write', outcome);
    const pending = window.fetch('/fixture', { body: JSON.stringify({ action: 'fixture_write' }) });
    void pending.then(() => { settled = true; }, () => { settled = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests, 1); assert.equal(settled, false);
    assert.equal(window.__nativePreparationResponse.reached, true);
    assert.equal(window.__nativePreparationResponse.status, 201);
    assert.equal(window.fetch, original, 'Only the matched pending acknowledgement is held');
    await ui.release();
    if (outcome === 'lost') await assert.rejects(pending, /Controlled loss/);
    else if (outcome === 'malformed') await assert.rejects((await pending).json(), SyntaxError);
    else assert.equal(await pending, response, 'Release returns the original response object');
    assert.equal(requests, 1, 'The observation gate never resubmits');
  }
  console.log(JSON.stringify({ native_preparation_preservation_contract: 'pass',
    historical_phase_digest_unchanged: true, exact_addition_missing_duplicate_controls: 10,
    controlled_transport_cases: ['return', 'lost', 'malformed'], production_writer_evidence: false }));
}
function read(f, { initial = true, controller = new AbortController() } = {}) {
  f.observer.effectActive(true); f.observer.auth('authenticated');
  f.observer.initialReadInvocation(initial);
  const observation = f.observer.beginRead(controller);
  observation.fetch(route, { method: 'GET', signal: controller.signal });
  f.observer.initialReadInvocation(false);
  return { observation, controller };
}

// An initial invocation can be skipped by the hook's existing in-flight guard.
// Its diagnostic label must not survive into a later explicit/poll read.
{
  const f = fixture();
  f.observer.initialReadInvocation(true);
  // No beginRead: the product guard returned before starting any request.
  f.observer.initialReadInvocation(false);
  const read = f.observer.beginRead(new AbortController());
  read.fetch(route, { method: 'GET' });
  assert.equal(f.snapshot().requests[0].owner, 'delegated_work_refresh_or_poll');
  const source = readFileSync(new URL('../components/delegated-work/use-delegated-codex-work-v0-1.ts', import.meta.url), 'utf8');
  assert.match(source, /diagnostic\?\.initialReadInvocation\(true\);\s*void read\(\);\s*diagnostic\?\.initialReadInvocation\(false\);/);
}

// The actual session callback records only a state that reached the setter.
// The diagnostic identity is an empty stable object, never the private guard.
{
  const source = readFileSync(new URL('../components/workbench/semantic-review/semantic-review-surface.tsx', import.meta.url), 'utf8');
  const file = ts.createSourceFile('surface.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = new Map();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) declarations.set(node.name.text, node);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.equal(declarations.get('requestDiagnosticIdentity').initializer.getText(file), 'useRef<object>({})');
  assert.equal(declarations.get('requestDiagnostic').initializer.arguments[0].getText(file), 'requestDiagnosticIdentity.current');
  const callback = declarations.get('updateSessionState').initializer.arguments[0].getText(file);
  const code = ts.transpileModule(`globalThis.callback = ${callback};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const guardThrows of [false, true]) {
    const calls = [], error = new Error('synthetic guard failure');
    const context = { privateReadGuard: { current: { setSession() { calls.push('guard'); if (guardThrows) throw error; } } },
      setLoadingPrivateView: () => calls.push('loading'), setSessionState: () => calls.push('state'),
      requestDiagnostic: { auth: value => calls.push(`auth:${value}`) } };
    vm.runInNewContext(code, context);
    if (guardThrows) assert.throws(() => context.callback({ status: 'locked' }), caught => caught === error);
    else context.callback({ status: 'locked' });
    assert.deepEqual(calls, guardThrows ? ['guard'] : ['guard', 'loading', 'state', 'auth:locked']);
  }
}

// The actual injected invocation frame binds ownership. A URL, marker, copied
// owner field or caller-created payload is insufficient, even on the same route.
{
  const f = fixture();
  const { observation } = read(f);
  observation.event('response_headers_received', 404); observation.event('body_read_started');
  f.start('unrelated', { 'x-augnes-e2e-probe': 'unavailable-execution-v1', owner: 'delegated_work_initial_read' });
  const fake = JSON.stringify({ ...JSON.parse(f.packets[0]), channel: 'forged', kind: 'read_created', owner: 'other_known' });
  f.observe({ method: 'Runtime.bindingCalled', params: { name: CONSUMER_DIAGNOSTIC_BINDING_V1, payload: fake } });
  const snapshot = f.snapshot();
  assert.equal(snapshot.requests[0].owner, 'delegated_work_initial_read');
  assert.equal(snapshot.requests[0].body_settlement, 'unknown');
  assert.equal(snapshot.requests[0].body_completed_before_abort, null);
  assert.equal(snapshot.requests[0].evidence_incomplete, true, 'unobserved body settlement is not complete evidence');
  assert.equal(snapshot.evidence_incomplete, true);
  assert.equal(snapshot.requests[1].owner, 'unknown');
  assert.equal(snapshot.requests[1].marker, 'exact');
}
{
  const f = fixture(); f.unrelatedCallSite(); read(f);
  assert.equal(f.snapshot().requests[0].owner, 'unknown', 'a portal invocation outside the real call site cannot label unrelated traffic');
}

// Protocol identity reused outside the pinned phase/route cannot inherit an old
// owner's body or controller evidence. Preserve the old pin, mark it ambiguous.
for (const reuse of ['phase', 'route']) {
  const f = fixture(); read(f);
  if (reuse === 'phase') f.collector.phase('project_home_lifecycle_presentation');
  f.observe({ method: 'Network.requestWillBeSent', params: { requestId: 'raw-request-1',
    request: { method: 'GET', url: reuse === 'route' ? 'http://localhost:3000/api/vnext/operator/session' : url } } });
  f.failure('raw-request-1');
  const snapshot = f.snapshot();
  assert.equal(snapshot.requests.length, 1);
  assert.equal(snapshot.requests[0].owner, 'unknown');
  assert.equal(snapshot.requests[0].ambiguous, true);
  assert.equal(snapshot.requests[0].cleanup_signal_abort_proven, false);
  assert.equal(snapshot.evidence_incomplete, true);
}

// Pin lifetime is independent of both general-ring and request-context eviction.
{
  const f = fixture({ maxEvents: 2, maxRequests: 1 }); read(f);
  for (let index = 0; index < 2000; index++) {
    f.observe({ method: 'Network.requestWillBeSent', params: { requestId: `noise-${index}`,
      request: { method: 'GET', url: 'http://localhost:3000/' } } });
  }
  f.response('raw-request-1'); f.failure('raw-request-1');
  const pin = f.snapshot().requests[0];
  assert.equal(pin.owner, 'delegated_work_initial_read');
  assert.equal(pin.response_observed, true); assert.equal(pin.response_status, 404);
  assert.equal(pin.loadingFinished, false); assert.equal(pin.loadingFailed, true);
  assert.equal(pin.canceled, true); assert.equal(pin.error, 'net::ERR_ABORTED');
  assert.equal(f.collector.snapshot('scenario_failure').events.length, 2);
}
{
  const f = fixture({ maxPins: 1 }); read(f); f.start('over-budget');
  const snapshot = f.snapshot();
  assert.equal(snapshot.requests.length, 1); assert.equal(snapshot.counts.pin_overflow, 1);
  assert.equal(snapshot.overflow, true); assert.equal(snapshot.evidence_incomplete, true);
}
{
  const f = fixture(); const { controller } = read(f);
  for (let index = 0; index < 100; index++) f.observer.auth('authenticated');
  f.observer.cleanup(controller); controller.abort(); f.observer.cleanupFinished();
  const snapshot = f.snapshot();
  assert.equal(snapshot.requests[0].effect_and_auth_events.length, 64);
  assert(snapshot.counts.lifecycle_overflow > 0);
  assert.equal(snapshot.evidence_incomplete, true);
  assert.equal(snapshot.requests[0].cleanup_signal_abort_proven, false, 'retention loss cannot prove causality');
}
{
  const f = fixture(); read(f);
  // Missing/duplicated transport ordinal is explicit loss, never silently repaired.
  const packet = JSON.parse(f.packets.at(-1)); packet.ordinal += 2;
  f.observe({ method: 'Runtime.bindingCalled', params: { name: CONSUMER_DIAGNOSTIC_BINDING_V1,
    payload: JSON.stringify(packet) } });
  assert(f.snapshot().counts.observation_errors > 0);
  assert.equal(f.snapshot().evidence_incomplete, true);
}

// Distinct private capabilities for the explicit probe and background consumer.
{
  const f = fixture(); read(f);
  const probe = f.portal.probe();
  probe.fetch(route, { headers: { 'x-augnes-e2e-probe': 'unavailable-execution-v1' } });
  f.response(); probe.event('response_headers_received', 404); probe.event('body_read_started');
  probe.event('body_read_completed'); probe.event('consumer_returned'); f.collector.completeProbe();
  f.observe({ method: 'Network.loadingFinished', params: { requestId: 'raw-request-2' } });
  const [background, marked] = f.snapshot().requests;
  assert.equal(background.owner, 'delegated_work_initial_read');
  assert.equal(marked.owner, 'marked_unavailable_execution_probe'); assert.equal(marked.marker, 'exact');
  assert.notEqual(background.generation, marked.generation);
  assert.equal(marked.response_status, 404); assert.equal(marked.loadingFinished, true);
  const seq = kind => marked.consumer_events.find(event => event.kind === kind).sequence;
  assert(seq('response_headers_received') < seq('body_read_completed'));
  assert(seq('body_read_completed') < seq('probe_completed'));
  assert.equal(background.consumer_events.some(event => event.kind === 'probe_completed'), false);
}

// Causality requires this controller's synchronous abort inside this cleanup.
for (const mode of ['disable', 'unmount', 'wrong-controller', 'external-abort', 'body-complete']) {
  const f = fixture(); const dispose = f.observer.mount(); const { observation, controller } = read(f);
  f.response(); observation.event('response_headers_received', 404); observation.event('body_read_started');
  if (mode === 'body-complete') observation.event('body_read_completed');
  f.observer.auth('locked');
  if (mode === 'unmount') dispose();
  const cleanupController = mode === 'wrong-controller' ? new AbortController() : controller;
  f.observer.cleanup(cleanupController);
  if (mode !== 'external-abort') cleanupController.abort();
  f.observer.cleanupFinished();
  if (mode === 'external-abort' || mode === 'wrong-controller') controller.abort();
  if (mode === 'disable') f.observer.effectActive(false);
  f.failure();
  const pin = f.snapshot().requests[0];
  assert.equal(pin.cleanup_signal_abort_proven, !['wrong-controller', 'external-abort'].includes(mode), mode);
  assert.equal(pin.abort_reason, mode === 'disable' ? 'enabled_changed' : mode === 'unmount' ? 'unmount' : 'unknown');
  assert.equal(pin.body_completed_before_abort, mode === 'body-complete' ? true : null);
  assert.equal(pin.consumer_events.find(event => event.kind === 'signal_aborted').auth, 'locked_or_refused');
}
{
  const f = fixture();
  const first = read(f); first.observation.event('consumer_returned');
  const second = read(f, { initial: false });
  f.observer.cleanup(second.controller); second.controller.abort(); f.observer.cleanupFinished();
  const [a, b] = f.snapshot().requests;
  assert.equal(a.cleanup_signal_abort_proven, false);
  assert.equal(b.cleanup_signal_abort_proven, true); assert.notEqual(a.controller, b.controller);
  assert.equal(b.owner, 'delegated_work_refresh_or_poll');
}

// Multiple requests through a single invocation frame fail closed; they cannot
// both inherit the generation, even if their URL and marker match perfectly.
{
  const f = fixture(); const { observation } = read(f);
  observation.fetch(route, { method: 'GET' });
  assert(f.snapshot().requests.every(pin => pin.owner === 'unknown' && pin.ambiguous));
}

// Closed projection: no arbitrary content, path, credentials or protocol IDs.
{
  const f = fixture(); const { observation } = read(f);
  const forbidden = 'DUMMY-private-token-cookie-body-project-path';
  f.observer.auth(forbidden); observation.event('response_headers_received', forbidden);
  observation.event(forbidden, 404);
  const packet = { ...JSON.parse(f.packets[0]), kind: 'auth_transition_requested',
    auth: forbidden, body: forbidden, Cookie: forbidden, path: `/private/${forbidden}` };
  f.observe({ method: 'Runtime.bindingCalled', params: { name: CONSUMER_DIAGNOSTIC_BINDING_V1, payload: JSON.stringify(packet) } });
  const output = JSON.stringify(f.collector.snapshot('scenario_failure'));
  for (const raw of [forbidden, 'raw-request-', 'aaaaaaaa-bbbb', JSON.parse(f.packets[0]).channel, '/private/']) {
    assert(!output.includes(raw), raw);
  }
  for (const event of f.snapshot().requests[0].effect_and_auth_events) {
    assert(['authenticated', 'locked_or_refused', 'unavailable', 'unknown'].includes(event.auth));
  }
}

// The wrapper preserves request arguments and exact Promise identity; diagnostic
// transport failure neither retries a request nor changes resolution/rejection.
for (const broken of [false, true]) {
  const f = fixture(); const promise = Promise.resolve({ status: 404 }); f.promise(promise);
  const controller = new AbortController(); const observation = f.observer.beginRead(controller);
  if (broken) f.transportFailure();
  const options = { method: 'GET', cache: 'no-store', credentials: 'same-origin', signal: controller.signal };
  assert.equal(observation.fetch(route, options), promise);
  assert.equal(f.calls.length, 1); assert.equal(f.calls[0][0], route); assert.equal(f.calls[0][1], options);
  assert.equal(f.receivers[0], undefined, 'the original unbound fetch receiver is preserved');
  assert.doesNotThrow(() => observation.event('body_read_completed'));
}
for (const settlement of ['throw', 'reject']) {
  const f = fixture(), error = new Error('synthetic original fetch failure');
  const observation = f.observer.beginRead(new AbortController());
  let calls = 0;
  f.window.fetch = function () { calls++; assert.equal(this, undefined);
    if (settlement === 'throw') throw error;
    return Promise.reject(error);
  };
  if (settlement === 'throw') assert.throws(() => observation.fetch(route), caught => caught === error);
  else await assert.rejects(observation.fetch(route), caught => caught === error);
  assert.equal(calls, 1);
}

// Production builds never read the portal. Ordinary development is inert too:
// both the disposable CDP binding and installed portal are required.
{
  const source = readFileSync(new URL('../components/delegated-work/project-experience-test-observer.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  const window = { get __augnesProjectExperienceDiagnosticsV1() { throw new Error('portal_must_not_be_read'); } };
  vm.runInNewContext(code, { exports, window, process: { env: { NODE_ENV: 'production' } } });
  assert.equal(exports.projectExperienceTestObserverV1({}), null);
  const enabled = {};
  vm.runInNewContext(code, { exports: enabled, window, process: { env: { NODE_ENV: 'development' } } });
  assert.equal(enabled.projectExperienceTestObserverV1({}), null);
  const f = fixture(), active = {};
  vm.runInNewContext(code, { exports: active, window: f.window, process: { env: { NODE_ENV: 'development' } } });
  const instance = {};
  assert.equal(active.projectExperienceTestObserverV1(instance), active.projectExperienceTestObserverV1(instance));
  assert(active.projectExperienceTestObserverV1(instance));
}

process.stdout.write(`${JSON.stringify({ test: 'project-experience-pinned-diagnostics-v1', status: 'pass',
  synthetic_only: true, preexisting_acceptance_preserved: true, exact_invocation_and_controller_binding: true })}\n`);
