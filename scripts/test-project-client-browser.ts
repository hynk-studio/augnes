import { selectBrowserPath, strictNetworkSandboxLaunch } from "./local-canonical-browser-input.mjs";
// One disposable workspace, one ordinary browser profile, two independently
// authenticated tabs. Production components and route handlers own all writes.
import assert from "node:assert/strict";
import { appearanceScript, skins } from "../design/appearance";
import { skinStyle } from "../design/skins";
import { checkControlBoundaryContrast } from "./browser-control-contrast.mjs";
import { nativePreparationBrowser, checkPreparationPreviewResponse, checkPreparationSaveResponse } from "./native-work-preparation-browser-checks.mjs";
import { beginBrowserUse } from "./local-canonical-browser-identity.mjs";
import { browserEvaluationDiagnostic } from "./browser-evaluation-diagnostic.mjs";
import { checkAncillaryWorkDraftRecovery } from "./ancillary-work-draft-browser-checks";
import { checkResultWorkDraftRecovery } from "./result-work-draft-browser-checks";
import { withResultDraftCapture } from "./result-draft-capture-scheduler.mjs";
import { checkWorkExpectationDraftRecovery } from "./work-expectation-draft-browser-checks";
import { seedProjectTransition } from "./project-transition-fixture";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, readFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "esbuild";
import Database from "better-sqlite3";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import { installZeroNetworkGuard } from "./test-harness-zero-network-guard.mjs";
import { registerOwnedChild, terminateOwnedProcessTree, trackServerConnections, closeTrackedServer } from "./test-harness-process-lifecycle.mjs";
import { createVNextOperatorContextUseReviewHandlerV01, createVNextOperatorProjectContinuityHandlerV01 } from "../app/api/vnext/operator/project-continuity/handlers";
import { createVNextLocalOperatorSessionHandlersV01 } from "../app/api/vnext/operator/session/handlers";
import { createVNextOperatorSemanticReviewHandlersV01 } from "../app/api/vnext/operator/semantic-review/handlers";
import { createProjectDirectionHandler } from "../app/api/vnext/operator/project-direction/handlers";
import { createVNextOperatorSemanticTransitionHandlersV01 } from "../app/api/vnext/operator/semantic-transition/handlers";
import { createVNextOperatorHostRoundTripReadHandlerV01 } from "../app/api/vnext/operator/host-round-trip/handlers";
import { GET as guideRoute } from "../app/api/augnes/read/guide-brief/route";
import { POST as projectRoute } from "../app/api/vnext/projects/route";
import { getOrCreateDefaultWorkspaceIdentityV01, getOrCreateCanonicalProjectForLocalRootV01, normalizeLocalProjectRootRefV01 } from "../lib/vnext/persistence/project-identity-registry";
import { issueVNextLocalOperatorBootstrapV01, type VNextLocalOperatorPilotConfigV01 } from "../lib/vnext/runtime/local-operator-session";
import { readActiveProjectSelectionV01, selectActiveProjectV01 } from "../lib/vnext/persistence/project-lifecycle-registry";
import { readCurrentProjectWorkPacketLineageV01 } from "../lib/vnext/runtime/operator-pilot-project-continuity";
import { buildSelectedWorkSourceEntry, compareSelectedWorkSources, readSelectedWorkSources } from "../lib/intake/selected-work-source-comparison";
import { PROSPECTIVE_INPUT } from "../lib/vnext/prospective-agenda";
import { projectClientHref } from "../lib/vnext/project-client-href";

class CDP {
  ws: WebSocket; next = 0; pending = new Map<number, { ok: (v: any) => void; no: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  handlers: Array<(v: any) => void> = [];
  constructor(url: string) { this.ws = new WebSocket(url); }
  async open() {
    await Promise.race([new Promise<void>((ok, no) => { this.ws.addEventListener("open", () => ok(), { once: true }); this.ws.addEventListener("error", () => no(new Error("browser_connection_failed")), { once: true }); }), delay(5000).then(() => { throw new Error("browser_connection_timeout"); })]);
    this.ws.addEventListener("message", event => { const m = JSON.parse(String(event.data)); if (m.id) { const p = this.pending.get(m.id); if (p) { clearTimeout(p.timer); this.pending.delete(m.id); m.error ? p.no(new Error("browser_protocol_error")) : p.ok(m.result); } } else this.handlers.forEach(f => f(m)); });
  }
  send(method: string, params: object = {}): Promise<any> { return new Promise((ok, no) => { const id = ++this.next, timer = setTimeout(() => { this.pending.delete(id); no(new Error(`browser_timeout:${method}`)); }, 10000); this.pending.set(id, { ok, no, timer }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  async eval(expression: string) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`browser_evaluation_failed:${JSON.stringify(browserEvaluationDiagnostic(r.exceptionDetails))}`);
    return r.result.value;
  }
  close() { for (const p of this.pending.values()) { clearTimeout(p.timer); p.no(new Error("browser_closed")); } this.pending.clear(); this.ws.close(); }
}
async function until(fn: () => Promise<unknown>, label: string) { const end = performance.now() + 15000; while (performance.now() < end) { if (await fn()) return; await delay(50); } throw new Error(`browser_wait:${label}`); }

async function main(semanticOnly = false) {
  let browserUse: ReturnType<typeof beginBrowserUse> | undefined;
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "augnes-project-client-browser-")));
  const databasePath = path.join(root, "workspace.db"), db = new Database(databasePath);
  const owned = new Set(), guard = installZeroNetworkGuard({ allowLoopback: true }), priorDbPath = process.env.AUGNES_DB_PATH;
  const tabs: CDP[] = []; let chrome: ReturnType<typeof registerOwnedChild> | undefined;
  let origin = "", script = "", css = "", errors = 0, external = 0;
  const responseLog: Array<{ route: string; project: string | null; action: string; status: number; error: unknown }> = [];
  let holdA = false, reachedHold = false;
  let failNextSessionRequest = false, failedSessionRequests = 0;
  const held: { release?: () => void } = {};
  let restoredReview: { status?: number; release: ReturnType<typeof Promise.withResolvers<void>> } | undefined;
  const transitionHeld: { project?: string; action?: string; reached: boolean; release?: () => void } = { reached: false };
  const releaseTransitionResponse = () => {
    const release = transitionHeld.release; assert.ok(release);
    delete transitionHeld.release; release();
  };
  const appliedTransitions = new Map<string, any>();
  const clock = { now: () => new Date().toISOString() };
  const environment: NodeJS.ProcessEnv = { NODE_ENV: "test", AUGNES_DB_PATH: databasePath,
    AUGNES_LOCAL_REVIEW_PROFILE: "companion_first_work_v1", AUGNES_RUNTIME_CONTRACT: "augnes-local-runtime-supervisor-v1",
    AUGNES_RUNTIME_CHILD_ROLE: "ui", AUGNES_DISTRIBUTION_MODE: "source" };
  const sessions = createVNextLocalOperatorSessionHandlersV01({ environment, clock });
  const continuity = { GET: createVNextOperatorProjectContinuityHandlerV01({ environment, clock }), POST: createVNextOperatorContextUseReviewHandlerV01({ environment, clock }) };
  const semantic = createVNextOperatorSemanticReviewHandlersV01({ environment, clock });
  const direction = createProjectDirectionHandler({ environment, clock });
  const transition = createVNextOperatorSemanticTransitionHandlersV01({ environment, clock });
  const host = createVNextOperatorHostRoundTripReadHandlerV01({ environment, clock });
  let a: VNextLocalOperatorPilotConfigV01, b: VNextLocalOperatorPilotConfigV01;
  const server = trackServerConnections(createServer(async (req, res) => {
    try {
      if (req.url === "/app.js") { res.setHeader("Content-Type", "application/javascript"); res.end(script); return; }
      if (req.url === "/app.css") { res.setHeader("Content-Type", "text/css"); res.end(css); return; }
      if (!req.url?.startsWith("/api/")) {
        // This component fixture bypasses app/layout.tsx. Use its real palette,
        // initializer and stylesheet order before measuring the rendered controls.
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(`<!doctype html><html lang="en"><head>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <script>${appearanceScript("local")}</script><style>${skinStyle}</style>
          <link rel="stylesheet" href="/app.css">
          </head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
        return;
      }
      const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk)); const body = Buffer.concat(chunks).toString();
      const request = new Request(origin + req.url, { method: req.method, headers: req.headers as Record<string, string>, ...(body ? { body } : {}) });
      const action = body ? JSON.parse(body).action ?? "" : "", project = request.headers.get("Augnes-Project-Id");
      // A genuine in-flight A save remains suspended until the B write finishes.
      if (holdA && action === "revise_pre_execution_project_work" && project === a.project_id) {
        holdA = false; reachedHold = true; await new Promise<void>(resolve => { held.release = resolve; });
      }
      const endpoint = new URL(request.url).pathname;
      if (failNextSessionRequest && endpoint === "/api/vnext/operator/session" && action === "bootstrap") {
        failNextSessionRequest = false; failedSessionRequests++;
        res.writeHead(503); res.end("disposable transport failure"); return;
      }
      const method = req.method === "POST" ? "POST" : "GET";
      const route = endpoint === "/api/vnext/operator/session" ? sessions[method]
        : endpoint === "/api/vnext/operator/project-continuity" ? continuity[method]
          : endpoint === "/api/vnext/operator/semantic-review" ? semantic[method]
          : endpoint === "/api/vnext/operator/project-direction" ? direction
            : endpoint === "/api/vnext/operator/semantic-transition" ? transition[method]
            : endpoint === "/api/vnext/operator/host-round-trip" ? host
              : endpoint === "/api/augnes/read/guide-brief" ? guideRoute
                : endpoint === "/api/vnext/projects" ? projectRoute : null;
      assert.ok(route, `unexpected_fixture_route:${endpoint}`);
      const response = await route(request), text = await response.text();
      if (restoredReview && project === b.project_id && method === "GET" && endpoint === "/api/vnext/operator/semantic-review") {
        restoredReview.status = response.status;
        await restoredReview.release.promise;
      }
      if (endpoint === "/api/vnext/operator/semantic-transition") {
        if (action === "apply" && response.status === 201) appliedTransitions.set(project!, JSON.parse(text));
        // Hold the actual response, including its Set-Cookie headers, after the
        // production handler completes. Another tab can finish in the meantime.
        if (transitionHeld.project === project && transitionHeld.action === action) {
          delete transitionHeld.project; transitionHeld.reached = true;
          await new Promise<void>(resolve => { transitionHeld.release = resolve; });
        }
      }
      response.headers.forEach((value, key) => { if (key !== "set-cookie") res.setHeader(key, value); });
      const cookies = response.headers.getSetCookie(); if (cookies.length) res.setHeader("Set-Cookie", cookies);
      responseLog.push({ route: endpoint, project, action, status: response.status, error: JSON.parse(text).error_code ?? null });
      res.statusCode = response.status; res.end(text);
    } catch { errors++; res.statusCode = 500; res.end('{"error":"fixture_http_failed"}'); }
  }));
  try {
    db.pragma("foreign_keys=ON"); applyCanonicalDatabaseMigrations(db); process.env.AUGNES_DB_PATH = databasePath;
    const workspace = getOrCreateDefaultWorkspaceIdentityV01(db);
    [a, b] = ["A", "B"].map(name => {
      const projectRoot = path.join(root, name); mkdirSync(projectRoot);
      const registration = getOrCreateCanonicalProjectForLocalRootV01(db, { workspace_id: workspace.workspace_id,
        local_root: normalizeLocalProjectRootRefV01(projectRoot, { base_path: root }), display_name: `Project ${name}` });
      return { enabled: true as const, database_path: databasePath, workspace_id: workspace.workspace_id,
        project_id: registration.project.project_id, operator_id: "operator:local-review" };
    }) as [VNextLocalOperatorPilotConfigV01, VNextLocalOperatorPilotConfigV01];
    selectActiveProjectV01(db, { ...a, expected_project_id: null, expected_revision: null, now: clock.now() });
    const bundled = await build({ stdin: { contents: `import './app/globals.css';import './app/continuities.css';import './app/workspace.css';import React from 'react';import{createRoot}from'react-dom/client';import{SemanticReviewSurface}from'./components/workbench/semantic-review/semantic-review-surface';createRoot(document.getElementById('root')).render(React.createElement(SemanticReviewSurface,{projectId:new URL(location.href).searchParams.get('project_id'),proposalId:location.pathname.split('/semantic-review/')[1]?.replaceAll('~',':')}));`, resolveDir: process.cwd(), loader: "tsx" }, outfile: path.join(root, "app.js"), bundle: true, write: false, platform: "browser", define: { "process.env.NODE_ENV": '"production"' },
      loader: { ".woff2": "dataurl", ".png": "dataurl" },
      plugins: [{ name: "fixture-navigation", setup(builder) { builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: "fixture-navigation", namespace: "fixture" })); builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "export const useRouter=()=>({refresh(){}});export const useSearchParams=()=>new URLSearchParams(location.search);", loader: "js" })); } }] });
    script = bundled.outputFiles.find(file => file.path.endsWith(".js"))!.text; css = bundled.outputFiles.find(file => file.path.endsWith(".css"))?.text ?? "";
    await new Promise<void>(ok => server.listen(0, "127.0.0.1", ok)); origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const profile = path.join(root, "chrome"), args = ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-default-apps", "--disable-domain-reliability", "--disable-extensions", "--disable-sync", "--metrics-recording-only", "--no-pings", "--password-store=basic", "--use-mock-keychain", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"];
    const executable = selectBrowserPath([process.env.AUGNES_BROWSER_EXECUTABLE_PATH,
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium", "/usr/bin/chromium-browser"]);
    assert.ok(executable, "project_client_browser_executable_missing");
    const sandbox = '(version 1) (allow default) (deny network*) (allow network-inbound (local ip "localhost:*")) (allow network-outbound (remote ip "localhost:*")) (allow network-bind (local ip "localhost:*")) (allow network* (local unix-socket))';
    browserUse = beginBrowserUse(executable, { consumer: "project-client" });
    chrome = registerOwnedChild(owned, spawn(...strictNetworkSandboxLaunch(process.platform === "darwin" ? "/usr/bin/sandbox-exec" : executable,
      process.platform === "darwin" ? ["-p", sandbox, executable, ...args] : args, "project-client"),
      { detached: true, stdio: "ignore", env: { ...process.env, OPENAI_API_KEY: "" } }), { label: "project-client-browser" });
    let port = ""; await until(async () => { try { port = readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]!; return !!port; } catch { return false; } }, "chrome");
    const newTab = async (config: VNextLocalOperatorPilotConfigV01, entry = "/workbench/semantic-review") => {
      const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json() as any;
      const tab = new CDP(target.webSocketDebuggerUrl); await tab.open(); tabs.push(tab);
      browserUse!.version((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json() as { Browser: string }).Browser);
      browserUse!.version((await tab.send("Browser.getVersion")).product, "cdp");
      await tab.send("Network.enable"); await tab.send("Runtime.enable"); await tab.send("Page.enable");
      tab.handlers.push(event => { if (event.method === "Runtime.exceptionThrown") errors++; if (event.method === "Fetch.requestPaused") {
        const local = event.params.request.url.startsWith(origin + "/"); if (!local) external++;
        void tab.send(local ? "Fetch.continueRequest" : "Fetch.failRequest", { requestId: event.params.requestId, ...(local ? {} : { errorReason: "BlockedByClient" }) }).catch(() => { errors++; });
      } });
      await tab.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
      await tab.send("Page.navigate", { url: origin + projectClientHref(entry, config.project_id) }); return tab;
    };
    const set = (tab: CDP, selector: string, value: string) => tab.eval(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const click = async (tab: CDP, selector: string) => { await until(() => tab.eval(`!!document.querySelector(${JSON.stringify(selector)})&&!document.querySelector(${JSON.stringify(selector)}).disabled`), selector); await tab.eval(`document.querySelector(${JSON.stringify(selector)}).click()`); };
    const clickText = async (tab: CDP, text: string) => { await until(() => tab.eval(`[...document.querySelectorAll('button')].some(e=>e.textContent===${JSON.stringify(text)}&&!e.disabled)`), text); await tab.eval(`[...document.querySelectorAll('button')].find(e=>e.textContent===${JSON.stringify(text)}).click()`); };
    const current = (config: VNextLocalOperatorPilotConfigV01) => readCurrentProjectWorkPacketLineageV01(db, config)?.packet;
    const authenticate = async (tab: CDP, config: VNextLocalOperatorPilotConfigV01) => {
      await until(() => tab.eval("!!document.querySelector('#vnext-operator-bootstrap-token')"), "unlock_form");
      const issue = issueVNextLocalOperatorBootstrapV01(db, { config, clock });
      await set(tab, "#vnext-operator-bootstrap-token", issue.bootstrap_token);
      await click(tab, '[data-augnes-primary-action="unlock"]');
      await until(() => tab.eval("!!document.querySelector('[data-vnext-operator-session=authenticated]')"), "authenticated");
    };
    const openSelection = async (tab: CDP, config: VNextLocalOperatorPilotConfigV01) => {
      const active = readActiveProjectSelectionV01(db, workspace.workspace_id);
      assert.equal(await tab.eval(`fetch('/api/vnext/projects',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${JSON.stringify({ action: "open", project_id: config.project_id, expected_project_id: active?.project_id ?? null, expected_revision: active?.selection_revision ?? null })})}).then(r=>r.status)`), 200);
    };
    const goalIs = (tab: CDP, goal: string) => until(() => tab.eval(`document.querySelector('[data-current-work-goal]')?.textContent===${JSON.stringify(goal)}`), goal);
    if (semanticOnly) {
      const freshA = await newTab(a), freshB = await newTab(b);
      await authenticate(freshA, a); await authenticate(freshB, b);
      await openSelection(freshB, b);
      // One profile and cookie jar retain both real authenticated project sessions.
      // Reuse the semantic-loop fixture and its exact source packet in each project.
      // Enable the already-supported pilot transition lane for this fixture phase.
      Object.assign(environment, { AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: a.workspace_id,
        AUGNES_VNEXT_OPERATOR_PROJECT_ID: a.project_id, AUGNES_VNEXT_OPERATOR_ID: a.operator_id });
      const transitions = [a, b].map(config => seedProjectTransition(db, config));
      const transitionTabs = [freshA, freshB];
      const navigateProposal = (tab: CDP, i: number) => tab.send("Page.navigate", { url: `${origin}/workbench/semantic-review/${transitions[i]!.proposal.proposal_id.replaceAll(":", "~")}?project_id=${transitions[i]!.config.project_id}` });
      const step = (tab: CDP, name: string, status: string) => until(() => tab.eval(`!!document.querySelector('[data-vnext-transition-step="${name}"][data-vnext-transition-step-status="${status}"]')`), `${name}_${status}`);
      const stateCount = () => (db.prepare("SELECT COUNT(*) AS n FROM vnext_semantic_state_entries").get() as { n: number }).n;
      const beforeTransitions = stateCount();
      for (const [i, material] of transitions.entries()) {
        assert.equal(await transitionTabs[i]!.eval(`fetch('/api/vnext/operator/semantic-review',{method:'POST',headers:{'Augnes-Project-Id':${JSON.stringify(material.config.project_id)},'content-type':'application/json'},body:JSON.stringify(${JSON.stringify(material.decisionRequest)})}).then(r=>r.status)`), 201);
        await navigateProposal(transitionTabs[i]!, i);
        await step(transitionTabs[i]!, "preview", "not_prepared");
      }
      transitionHeld.project = b.project_id; transitionHeld.action = ""; transitionHeld.reached = false;
      await click(freshB, '[data-vnext-transition-action="preview"]'); await until(async () => transitionHeld.reached, "B_preview_response_held");
      await click(freshA, '[data-vnext-transition-action="preview"]'); await step(freshA, "preview", "prepared");
      releaseTransitionResponse();
      await step(freshB, "preview", "prepared");
      assert.equal(stateCount(), beforeTransitions, "Previews cannot apply state");
      transitionHeld.project = a.project_id; transitionHeld.action = "confirm"; transitionHeld.reached = false;
      for (const tab of transitionTabs) await click(tab, '[data-vnext-transition-step="preview"] input[type="checkbox"]');
      await click(freshA, '[data-vnext-transition-action="confirm"]'); await until(async () => transitionHeld.reached, "A_confirmation_response_held");
      await click(freshB, '[data-vnext-transition-action="confirm"]'); await step(freshB, "confirmation", "recorded");
      releaseTransitionResponse();
      await step(freshA, "confirmation", "recorded");
      assert.equal(stateCount(), beforeTransitions, "Confirmations cannot apply state");
      for (const tab of transitionTabs) {
        await click(tab, '[data-vnext-transition-step="confirmation"] input[type="checkbox"]');
        await click(tab, '[data-vnext-transition-action="apply"]'); await step(tab, "apply", "applied");
      }
      assert.equal(stateCount(), beforeTransitions + 2);
      const freshDb = new Database(databasePath, { readonly: true, fileMustExist: true });
      try {
        for (const material of transitions) {
          const saved = appliedTransitions.get(material.config.project_id); assert.ok(saved);
          for (const id of [saved.gate_record.gate_record_id, saved.transition_receipt.transition_receipt_id, saved.later_packet.packet_id]) {
            const record = freshDb.prepare("SELECT project_id,payload_json FROM vnext_core_records WHERE record_id=?").get(id) as any;
            assert.equal(record.project_id, material.config.project_id); assert.equal(JSON.parse(record.payload_json).project_id, material.config.project_id);
          }
          assert.equal(saved.transition_receipt.source_proposal.proposal_id, material.proposal.proposal_id);
          assert.equal(readCurrentProjectWorkPacketLineageV01(freshDb, material.config)?.packet.packet_id, saved.later_packet.packet_id);
        }
      } finally { freshDb.close(); }
      for (const [i, tab] of transitionTabs.entries()) {
        await navigateProposal(tab, i);
        await until(() => tab.eval("!!document.querySelector('[data-vnext-candidate-selector]')"), "fresh_candidate_history");
        // Reentry prioritizes the fixture's other, undecided candidate. Select
        // the candidate we applied to inspect its persisted completion history.
        await tab.eval(`(()=>{const e=document.querySelector('[data-vnext-candidate-selector]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(transitions[i]!.decisionRequest.candidate_id)});e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
        await until(() => tab.eval("!!document.querySelector('[data-selected-work-current-stage=project_updated]')"), "fresh_project_updated_timeline");
      }
      assert.equal(readActiveProjectSelectionV01(db, workspace.workspace_id)!.project_id, b.project_id);
      const transitionResponses = responseLog.filter(row => row.route === "/api/vnext/operator/semantic-transition");
      assert.equal(transitionResponses.length, 6, "Exactly one explicit preview, confirmation and application per project");
      assert(transitionResponses.every(row => row.status === (row.action ? 201 : 200)));
      console.log(JSON.stringify({ same_profile_semantic_transition: "PASS", actual_UI_HTTP_flow: "preview, explicit review, confirm, explicit review, apply in A/B tabs", delayed_responses: "B preview after A preview; A confirmation after B confirmation", fresh_record_readback: "A/B gates, receipts, later packets and current lineage; fresh UI reentry", automatic_repreview_or_confirmation: 0 }));
      assert.equal(errors, 0, JSON.stringify(responseLog)); assert.equal(external, 0); assert.equal(guard.attempts.length, 0);
    } else {
      const browser = (tab: CDP, config: VNextLocalOperatorPilotConfigV01) => ({ cdp: tab, evaluate: (expression: string) => tab.eval(expression),
        waitForCondition: (expression: string, label: string) => until(() => tab.eval(expression), label), projectId: config.project_id });
      const tabA = await newTab(a); await authenticate(tabA, a);
      await until(() => tabA.eval("!!document.querySelector('#first-work-goal')"), "initial_A");
      await set(tabA, "#first-work-goal", "A first unfinished edit"); await set(tabA, "#first-work-success-criteria", "A result must remain A");
      const tabB = await newTab(b); await authenticate(tabB, b); await openSelection(tabB, b);
      await until(() => tabB.eval("!!document.querySelector('#first-work-goal')"), "initial_B");
      await set(tabB, "#first-work-goal", "B initial work"); await set(tabB, "#first-work-success-criteria", "B result must remain B");
      const nativeB = nativePreparationBrowser(browser(tabB, b));
      await nativeB.hold('define_initial_project_work', 'malformed');
      await click(tabB, '[data-first-work-action="save"]'); await nativeB.held();
      assert.equal(current(b)!.task.goal, 'B initial work');
      await nativeB.release();
      await until(() => tabB.eval("!!document.querySelector('[data-work-draft-conflict]')"), 'malformed_initial_acknowledgement');
      assert.equal(await tabB.eval("document.querySelector('#first-work-goal').value"), 'B initial work');
      await clickText(tabB, 'Discard draft and view saved work'); await goalIs(tabB, "B initial work");
      assert.equal(await tabA.eval("document.querySelector('#first-work-goal').value"), "A first unfinished edit");
      await click(tabA, '[data-first-work-action="save"]'); await goalIs(tabA, "A first unfinished edit");
      assert.equal(current(a)!.task.goal, "A first unfinished edit"); assert.equal(current(b)!.task.goal, "B initial work");
      await openSelection(tabA, a);
      await clickText(tabA, "Revise work definition"); await set(tabA, "#work-revision-goal", "A preserved revision");
      await tabA.eval("document.querySelector('[data-selected-work-sources]').open=true");
      await set(tabA, "#selected-note-source", "A source revision 1"); await set(tabA, "#selected-note-text", "Retain A exception exactly; B never receives this selected note.");
      await click(tabA, '[data-selected-source-action="add"]'); await click(tabA, '[data-selected-source-action="compare"]');
      await until(() => tabA.eval("!document.querySelector('[data-work-revision-action=save]').disabled"), "A_comparison");
      await openSelection(tabB, b); await clickText(tabB, "Revise work definition"); await set(tabB, "#work-revision-goal", "B independently revised");
      holdA = true; await click(tabA, '[data-work-revision-action="save"]'); await until(async () => reachedHold, "A_save_in_flight");
      const nativeA = nativePreparationBrowser(browser(tabA, a));
      for (const selector of ['#work-revision-goal', '#work-revision-success-criteria', '#work-revision-non-goals', '#selected-note-source', '#selected-note-text', '#selected-note-time', '#selected-note-kind', '#selected-note-provenance']) {
        assert.equal(await tabA.eval(`document.querySelector(${JSON.stringify(selector)}).matches(':disabled')`), true, selector);
      }
      await nativeA.input('#work-revision-goal', 'Later text refused during the pending revision');
      assert.equal(await tabA.eval("document.querySelector('#work-revision-goal').value"), 'A preserved revision');
      await click(tabB, '[data-work-revision-action="save"]'); await goalIs(tabB, "B independently revised");
      await openSelection(tabB, a); assert.ok(held.release); held.release(); delete held.release;
      await goalIs(tabA, "A preserved revision"); assert.equal(readSelectedWorkSources(current(a)!)[0]!.bounded_summary, "Retain A exception exactly; B never receives this selected note.");
      assert.equal(readSelectedWorkSources(current(b)!).length, 0);
      // Another A writer changes the exact work while the original edit remains.
      await clickText(tabA, "Revise work definition"); await set(tabA, "#work-revision-goal", "A draft retained across conflict");
      const conflict = await tabA.eval(`(async()=>{const h={'Augnes-Project-Id':${JSON.stringify(a.project_id)},'content-type':'application/json'};const r=await fetch('/api/vnext/operator/project-continuity',{headers:h});const w=(await r.json()).work_initialization;const s=await fetch('/api/vnext/operator/project-continuity',{method:'POST',headers:h,body:JSON.stringify({action:'revise_pre_execution_project_work',workspace_id:w.workspace_id,project_id:w.project_id,expected_active_project_id:w.project_id,expected_active_selection_revision:w.active_selection_revision,expected_project_work_binding:w.project_work_binding,expected_current_packet_id:w.current_packet.packet_id,expected_current_packet_fingerprint:w.current_packet.packet_fingerprint,expected_current_lineage_kind:w.current_packet.lineage_kind,...w.current_work,goal:'A newer competing work'})});return s.status})()`);
      assert.equal(conflict, 201); await click(tabA, '[data-work-revision-action="save"]');
      await until(() => tabA.eval("!!document.querySelector('[data-work-draft-conflict]')"), "genuine_conflict");
      assert.equal(await tabA.eval("document.querySelector('#work-revision-goal').value"), "A draft retained across conflict");
      assert.equal(current(a)!.task.goal, "A newer competing work");
      await click(tabA, '[data-work-draft-action="rebase"]');
      await tabA.eval("document.querySelector('[data-selected-work-sources]').open=true");
      await click(tabA, '[data-selected-source-action="compare"]');
      await click(tabA, '[data-work-revision-action="save"]'); await goalIs(tabA, "A draft retained across conflict");
      // Different-new-work preparation and save retain B even with A selected.
      await clickText(tabB, "Revise work definition");
      await tabB.eval("document.querySelector('[data-selected-work-sources]').open=true");
      await set(tabB, '#selected-note-source', 'B source'); await set(tabB, '#selected-note-text', 'B own historical note');
      await click(tabB, '[data-selected-source-action="add"]'); await click(tabB, '[data-selected-source-action="compare"]');
      await click(tabB, '[data-work-revision-action="save"]'); await goalIs(tabB, 'B independently revised');
      const priorB = current(b)!.packet_id;
      await clickText(tabB, "Prepare a different task");
      await set(tabB, "#new-work-goal", "B different new work"); await set(tabB, "#new-work-success-criteria", "A history remains separate");
      const workAddress = await tabB.eval("location.href");
      assert.equal(await tabB.eval("document.documentElement.dataset.skin"), "light");
      await tabB.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
      for (const [skin] of [...skins.slice(1), skins[0]]) {
        await click(tabB, "button.appearance-button");
        // Inspect the switch in the same frame. Even a sub-millisecond transition
        // on inherited text can leave it on the previous palette for several paints.
        const delayedText = await tabB.eval(`(() => {
          document.querySelector('dialog.appearance-dialog input[value="${skin}"]').click();
          return document.getAnimations().some(animation => animation.transitionProperty === 'color');
        })()`);
        assert.equal(delayedText, false, "Reduced motion should switch text colors immediately");
        await click(tabB, "dialog.appearance-dialog button");
        await until(() => tabB.eval("!document.querySelector('dialog.appearance-dialog')"), "appearance closed");
        assert.equal(await tabB.eval("document.documentElement.dataset.skin"), skin);
        assert.equal(await tabB.eval("document.querySelector('#new-work-goal').value"), "B different new work");
        assert.equal(await tabB.eval("location.href"), workAddress);
        await checkControlBoundaryContrast((expression: string) => tabB.eval(expression), "#new-work-goal");
      }
      await tabB.send("Emulation.setEmulatedMedia", { features: [] });
      await tabB.eval("document.querySelector('[data-selected-work-sources]').open=true");
      await set(tabB, 'input[maxlength="500"]', 'B prior note does not support the different task');
      // Keep the genuine comparison response pending. A real user cannot
      // preview until this owner enables the action; a disabled click is lost.
      await nativeB.hold('compare_selected_work_sources');
      await click(tabB, '[data-selected-source-action="compare"]');
      await nativeB.held();
      assert.equal(await tabB.eval("document.querySelector('[data-augnes-primary-action=preview-new-work]').disabled"), true);
      await tabB.eval("void (window.__heldSourceComparison = window.__nativePreparationResponse)");
      const previewBrowser = browser(tabB, b);
      let comparisonPending = true, disabledPreviewClicks = 0, releasePoint: string | null = null;
      const previewCheck = checkPreparationPreviewResponse({ ...previewBrowser,
        waitForCondition: (expression: string, label: string) => {
          if (expression.includes('preview-new-work') && expression.includes(':not(:disabled)')) releasePoint = 'wait_for_ready';
          return previewBrowser.waitForCondition(expression, label);
        },
        cdp: { send: async (method: string, params: Record<string, unknown>) => {
          if (comparisonPending && method === 'Input.dispatchMouseEvent' && params.type === 'mousePressed' &&
            await tabB.eval("document.querySelector('[data-augnes-primary-action=preview-new-work]').disabled")) disabledPreviewClicks++;
          const result = await tabB.send(method, params);
          if (comparisonPending && method === 'Input.dispatchMouseEvent' && params.type === 'mouseReleased') releasePoint ??= 'disabled_click';
          return result;
        } },
      }, 'different');
      void previewCheck.catch(() => {}); // Preserve the original failure below without an unhandled rejection.
      await until(async () => releasePoint !== null, 'preview driver observes pending source comparison');
      console.log(JSON.stringify({ native_preparation_action_readiness: { genuine_comparison_held: true,
        comparison_status: await tabB.eval('window.__heldSourceComparison.status'), release_point: releasePoint,
        disabled_preview_clicks: disabledPreviewClicks, manufactured_response: false } }));
      await tabB.eval("window.__heldSourceComparison.release(); delete window.__heldSourceComparison");
      comparisonPending = false;
      await previewCheck;
      assert.equal(disabledPreviewClicks, 0, 'The driver waits for the ordinary preview action instead of losing a disabled click');
      await until(() => tabB.eval("!!document.querySelector('[data-new-work-preview]')"), "B_new_work_preview");
      // Keyboard activation removes the clicked control while its composer stays
      // mounted. Verify the real React handoff and retained draft before saving.
      await tabB.eval("[...document.querySelectorAll('[data-new-work-preview] button')].find(b=>b.textContent==='Edit preparation').focus()");
      await tabB.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await tabB.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await until(() => tabB.eval("!document.querySelector('[data-new-work-preview]')"), 'return_to_preparation');
      console.log(JSON.stringify({different_task_focus: await tabB.eval("({active:document.activeElement.id,visible:document.activeElement.getClientRects().length>0,goal:document.querySelector('#new-work-goal').value})")}));
      assert.equal(await tabB.eval("document.activeElement.id"), 'new-work-goal', 'H11 keyboard focus returns to the visible retained draft');
      assert.equal(await tabB.eval("document.querySelector('#new-work-goal').value"), 'B different new work');
      await click(tabB, '[data-augnes-primary-action="preview-new-work"]');
      await until(() => tabB.eval("!!document.querySelector('[data-new-work-preview]')"), 'B_preview_after_edit');
      const newWorkConflict = await tabB.eval(`(async()=>{const h={'Augnes-Project-Id':${JSON.stringify(b.project_id)},'content-type':'application/json'};const r=await fetch('/api/vnext/operator/project-continuity',{headers:h});const w=(await r.json()).work_initialization;return(await fetch('/api/vnext/operator/project-continuity',{method:'POST',headers:h,body:JSON.stringify({action:'revise_pre_execution_project_work',workspace_id:w.workspace_id,project_id:w.project_id,expected_active_project_id:w.project_id,expected_active_selection_revision:w.active_selection_revision,expected_project_work_binding:w.project_work_binding,expected_current_packet_id:w.current_packet.packet_id,expected_current_packet_fingerprint:w.current_packet.packet_fingerprint,expected_current_lineage_kind:w.current_packet.lineage_kind,...w.current_work,goal:'B competing preparation'})})).status})()`);
      assert.equal(newWorkConflict, 201); await click(tabB, '[data-new-work-action="save"]');
      await until(() => tabB.eval("!!document.querySelector('[data-work-draft-conflict]')"), "new_work_conflict");
      assert.equal(await tabB.eval("document.querySelector('#new-work-goal').value"), "B different new work");
      assert.equal(current(b)!.task.goal, "B competing preparation");
      await click(tabB, '[data-work-draft-action="rebase"]');
      await tabB.eval("document.querySelector('[data-selected-work-sources]').open=true");
      await click(tabB, '[data-selected-source-action="compare"]');
      await click(tabB, '[data-augnes-primary-action="preview-new-work"]');
      await until(() => tabB.eval("!!document.querySelector('[data-new-work-preview]')"), "B_refreshed_preview");
      assert.equal(await tabB.eval(`fetch('/api/vnext/operator/session',{method:'POST',headers:{'Augnes-Project-Id':${JSON.stringify(b.project_id)},'content-type':'application/json'},body:JSON.stringify({action:'logout'})}).then(r=>r.status)`), 200);
      await click(tabB, '[data-new-work-action="save"]');
      await until(() => tabB.eval("!!document.querySelector('#vnext-operator-bootstrap-token')"), "new_work_revoked");
      assert.equal(await tabB.eval("!!document.querySelector('#new-work-goal')"), false);
      assert.equal(current(b)!.task.goal, "B competing preparation");
      // A matching login restores the draft before its current work binding has been read back.
      const releaseRead = Promise.withResolvers<void>();
      restoredReview = { release: releaseRead };
      await authenticate(tabB, b);
      await until(() => tabB.eval("!!document.querySelector('[data-new-work-preview]')"), "new_work_restored");
      assert.equal(await tabB.eval("document.querySelector('#new-work-goal').value"), "B different new work");
      await until(async () => restoredReview?.status === 200, "genuine restored project review");
      assert.equal(await tabB.eval("document.querySelector('[data-new-work-action=save]').disabled"), true);
      const beforeSave = responseLog.length;
      const saveResponses = () => responseLog.slice(beforeSave)
        .filter(row => row.project === b.project_id && row.action === "prepare_new_project_work").map(row => row.status);
      await checkPreparationSaveResponse({
        ...browser(tabB, b),
        waitForCondition: (expression: string, label: string) => until(async () => {
          const satisfied = await tabB.eval(expression);
          // Let the real read return when the driver encounters a pending condition.
          if (!satisfied && restoredReview) {
            console.log(JSON.stringify({ restored_save_readiness: { review_status: restoredReview.status, waiting_for: label, save_responses: saveResponses() } }));
            releaseRead.resolve();
            restoredReview = undefined;
          }
          return satisfied;
        }, label),
      }, 'different');
      await goalIs(tabB, "B different new work");
      assert.deepEqual(saveResponses(), [201], "One genuine save commits the restored preview");
      assert.notEqual(current(b)!.packet_id, priorB);
      assert.equal((db.prepare("SELECT COUNT(*) AS n FROM vnext_core_records WHERE record_id=?").get(priorB) as { n: number }).n, 1, "The original B work remains in history");
      // Revocation hides the retained A draft; only matching renewed authority
      // restores it. B's live tab remains authorized throughout.
      await clickText(tabA, "Revise work definition"); await set(tabA, "#work-revision-goal", "A retained after reauthentication");
      assert.equal(await tabA.eval(`fetch('/api/vnext/operator/session',{method:'POST',headers:{'Augnes-Project-Id':${JSON.stringify(a.project_id)},'content-type':'application/json'},body:JSON.stringify({action:'logout'})}).then(r=>r.status)`), 200);
      await tabA.eval("document.querySelector('[data-selected-work-sources]').open=true");
      await click(tabA, '[data-selected-source-action="compare"]');
      await until(() => tabA.eval("!!document.querySelector('#vnext-operator-bootstrap-token')"), "A_revoked");
      assert.equal(await tabA.eval("!!document.querySelector('#work-revision-goal')"), false);
      const wrongIssue = issueVNextLocalOperatorBootstrapV01(db, { config: b, clock });
      await set(tabA, "#vnext-operator-bootstrap-token", wrongIssue.bootstrap_token); await click(tabA, '[data-augnes-primary-action="unlock"]');
      await until(() => tabA.eval("document.body.textContent.includes('operator_session_scope_mismatch')"), "wrong_project_token_refused");
      assert.equal(await tabA.eval("document.body.textContent.includes('belongs to another project') && document.body.textContent.includes('Unlock this exact project')"), true);
      assert.equal(await tabA.eval("!!document.querySelector('#work-revision-goal')"), false);
      const expiredIssue = issueVNextLocalOperatorBootstrapV01(db, { config: a,
        clock: { now: () => new Date(Date.now() - 86_400_000).toISOString() } });
      await set(tabA, "#vnext-operator-bootstrap-token", expiredIssue.bootstrap_token); await click(tabA, '[data-augnes-primary-action="unlock"]');
      await until(() => tabA.eval("document.body.textContent.includes('operator_session_expired')"), "expired_access_refused");
      assert.equal(await tabA.eval("document.body.textContent.includes('Obtain fresh access for this exact project') && document.body.textContent.includes('Keep this tab open')"), true);
      assert.equal(await tabA.eval("!!document.querySelector('#work-revision-goal')"), false);
      failNextSessionRequest = true;
      await set(tabA, "#vnext-operator-bootstrap-token", "disposable-not-sent-to-session-owner"); await click(tabA, '[data-augnes-primary-action="unlock"]');
      await until(() => tabA.eval("document.body.textContent.includes('operator_session_request_failed')"), "unknown_access_transport_failure");
      assert.equal(await tabA.eval("document.body.textContent.includes('cause is unknown') && document.body.textContent.includes('Check Augnes Companion service status')"), true);
      assert.equal(await tabA.eval("document.querySelector('#vnext-operator-bootstrap-token').value"), "");
      assert.equal(failedSessionRequests, 1, "connection failure never automatically retries");
      assert.equal(await tabB.eval(`fetch('/api/vnext/operator/session',{headers:{'Augnes-Project-Id':${JSON.stringify(b.project_id)}}}).then(r=>r.status)`), 200);
      await authenticate(tabA, a);
      await until(() => tabA.eval("!!document.querySelector('#work-revision-goal')"), "A_draft_restored");
      assert.equal(await tabA.eval("document.querySelector('#work-revision-goal').value"), "A retained after reauthentication");
      assert.equal(await tabA.eval("document.body.textContent.includes('Retain A exception exactly')"), true);
      if (await tabA.eval("!!document.querySelector('[data-work-draft-action=rebase]')")) {
        await click(tabA, '[data-work-draft-action="rebase"]');
      }
      assert.equal(await tabA.eval("document.querySelector('[data-work-revision-action=save]').disabled"), true,
        'Matching reauthentication does not authorize the source comparison refused before access was restored');
      await tabA.eval("document.querySelector('[data-selected-work-sources]').open=true");
      await click(tabA, '[data-selected-source-action="compare"]');
      await click(tabA, '[data-work-revision-action="save"]'); await goalIs(tabA, "A retained after reauthentication");
      // A lost genuine response follows a committed write, never a substitute
      // successful payload. The retained editor cannot automatically replay it.
      const beforeUnknown = (db.prepare("SELECT COUNT(*) AS n FROM vnext_core_records WHERE project_id=? AND record_kind='task_context_packet'").get(a.project_id) as { n: number }).n;
      await clickText(tabA, 'Revise work definition'); await set(tabA, '#work-revision-goal', 'A committed despite response loss');
      await nativeA.hold('revise_pre_execution_project_work', 'lost');
      await click(tabA, '[data-work-revision-action="save"]'); await nativeA.held();
      assert.equal(current(a)!.task.goal, 'A committed despite response loss');
      await nativeA.release();
      await until(() => tabA.eval("!!document.querySelector('[data-work-draft-conflict]')"), 'committed_response_loss_reconciled');
      assert.equal(await tabA.eval("document.querySelector('#work-revision-goal').value"), 'A committed despite response loss');
      assert.equal((db.prepare("SELECT COUNT(*) AS n FROM vnext_core_records WHERE project_id=? AND record_kind='task_context_packet'").get(a.project_id) as { n: number }).n, beforeUnknown + 1);
      await clickText(tabA, 'Discard draft and view saved work'); await goalIs(tabA, 'A committed despite response loss');
      await openSelection(tabB, b);
      const freshA = await newTab(a), freshB = await newTab(b);
      await goalIs(freshA, "A committed despite response loss"); await goalIs(freshB, "B different new work");
      assert.equal(await freshB.eval("scrollY === 0 && document.activeElement.id !== 'current-work-definition-title'"), true, "plain project entry retains its initial position and focus");
      for (const width of [390, 768, 1440]) {
        await freshA.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width === 390 });
        assert.equal(await freshA.eval("document.documentElement.scrollWidth<=window.innerWidth+1"), true, `horizontal_overflow_${width}`);
      }
      assert.equal(readActiveProjectSelectionV01(db, workspace.workspace_id)!.project_id, b.project_id, "Opening an inactive A URL cannot switch the workspace selection");
      assert.equal(await freshB.eval("document.body.textContent.includes('Retain A exception exactly')"), false);
      // Authored through the ordinary direction and selected-source routes, then
      // opened through the protected current-work view in a fresh tab.
      const workRead = "/api/vnext/operator/semantic-review";
      const directionRoute = `/api/vnext/operator/project-direction?project_id=${encodeURIComponent(b.project_id)}`;
      const requestB = async (route: string, body?: object) => {
        const options = { method: body ? "POST" : "GET", headers: { "Augnes-Project-Id": b.project_id, "content-type": "application/json" }, body: body && JSON.stringify(body) };
        const response = await freshB.eval(`fetch(${JSON.stringify(route)},${JSON.stringify(options)}).then(async r => ({ ok: r.ok, data: await r.json() }))`);
        assert.ok(response.ok, JSON.stringify(response.data));
        return response.data;
      };
      const selectedDirection = await requestB(directionRoute, { action: "decide", expected_ref: null,
        content: { purpose: "Choose the next catalog review", criteria: [], constraints: [] }, reason: "Compare the selected checks", status: "active", proposal_ref: null });
      const files = [{ path: "catalog.txt", contains: "approved" }, { path: "source.txt", contains: "current" }];
      for (const file of files) writeFileSync(path.join(root, "B", file.path), "pending\n");
      await requestB(directionRoute, { action: "prepare_inspection", expected_ref: selectedDirection.record.ref, files });
      const work = (await requestB(workRead)).work_initialization;
      const packet = current(b)!;
      const report = (source: string, value: object) => buildSelectedWorkSourceEntry(b, {
        source, text: JSON.stringify({ profile: PROSPECTIVE_INPUT, ...value }), label: "New candidate", provenance: "user_declaration", observed_at: clock.now(),
      });
      const absent = report("Catalog check", { kind: "observation", key: "source_1", availability: "checked_absent", value: false });
      const unavailable = report("Source access report", { kind: "observation", key: "source_2", availability: "channel_unavailable", value: null });
      const missingRef = "sha256:" + "f".repeat(64);
      const alternate = report("Alternative method", { kind: "method", id: "review_later", action: "Request another catalog check.",
        premises: { source_1: false }, context: { reviewer_available: true }, support_refs: [missingRef], conflict_refs: [] });
      const comparison = compareSelectedWorkSources(packet, [...readSelectedWorkSources(packet), absent, unavailable, alternate]);
      await requestB("/api/vnext/operator/project-continuity", { action: "revise_pre_execution_project_work", workspace_id: b.workspace_id, project_id: b.project_id,
        expected_active_project_id: b.project_id, expected_active_selection_revision: work.active_selection_revision, expected_project_work_binding: work.project_work_binding,
        expected_current_packet_id: packet.packet_id, expected_current_packet_fingerprint: packet.integrity.fingerprint, expected_current_lineage_kind: work.current_packet.lineage_kind,
        ...work.current_work, selected_source_context: comparison.entries, expected_source_comparison: comparison.fingerprint });
      const headingId = "current-work-definition-title";
      const releaseHandoff = Promise.withResolvers<void>();
      restoredReview = { release: releaseHandoff };
      const handoff = await newTab(b, `/workbench/semantic-review#${headingId}`);
      await handoff.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await until(async () => restoredReview?.status === 200, "authorized handoff response pending");
      assert.equal(await handoff.eval(`document.getElementById('${headingId}')`), null);
      restoredReview = undefined;
      releaseHandoff.resolve();
      await until(() => handoff.eval("!!document.querySelector('[data-decision-criteria] table')"), "current work decision criteria");
      await until(() => handoff.eval(`document.activeElement.id === '${headingId}'`), "linked work heading receives keyboard focus");
      const heading = await handoff.eval(`(async () => {
        const target = document.getElementById('${headingId}');
        function position() {
          const r = target.getBoundingClientRect(), v = visualViewport;
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { focused: document.activeElement.id, hit: target.contains(hit), top: r.top, bottom: r.bottom,
            scrollY, viewTop: v.offsetTop, width: v.width, height: v.height };
        }
        const onEntry = position();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return { onEntry, settled: position() };
      })()`);
      console.log(JSON.stringify({ current_work_fragment: heading }));
      for (const box of [heading.onEntry, heading.settled]) {
        assert.equal(box.focused, headingId); assert.equal(box.hit, true);
        assert.equal(box.width, 390); assert.equal(box.height, 844);
        assert.ok(box.bottom > box.top && box.top >= box.viewTop - 1 &&
          box.bottom <= box.viewTop + box.height + 1, JSON.stringify(box));
      }
      const table = await handoff.eval(`(() => { const section = document.querySelector('[data-decision-criteria]'), table = section.querySelector('table');
        return { visible: !section.closest('details:not([open])'), owner: section.textContent.includes(${JSON.stringify(b.operator_id)}),
          methods: table.tBodies.length, rows: [...table.tBodies].flatMap(group => [...group.rows].map(row => [row.querySelector('th[scope=row]').innerText, row.querySelector('td').innerText])),
          missing: [...table.querySelectorAll('details')].some(detail => detail.querySelector('summary').innerText.includes('unavailable') && detail.querySelector('code')?.textContent === ${JSON.stringify(missingRef)}) };
      })()`);
      assert.equal(table.visible, true); assert.equal(table.owner, true); assert.equal(table.methods, 2);
      assert.ok(table.rows.some(([criterion, evidence]: string[]) => criterion.includes("catalog.txt") && evidence.includes("Checked and absent")));
      assert.ok(table.rows.some(([criterion, evidence]: string[]) => criterion.includes("source.txt") && evidence.includes("Observation channel unavailable")));
      assert.ok(table.rows.some(([criterion, evidence]: string[]) => criterion.includes("reviewer_available") && evidence.includes("Not yet observed")));
      assert.equal(table.missing, true);
      assert.equal(await freshA.eval("!!document.querySelector('[data-decision-criteria]')"), false);
      assert.equal(await handoff.eval("document.documentElement.scrollWidth<=window.innerWidth+1"), true);
      await handoff.eval(`window.__handoffRefocused = false; document.addEventListener('focusin', e => {
        if (e.target.id === '${headingId}') window.__handoffRefocused = true;
      });`);
      await click(handoff, '[data-work-revision-action="open"]');
      await click(handoff, '[data-work-revision-action="cancel"]');
      await until(() => handoff.eval("document.activeElement.matches('[data-work-revision-action=open]')"), "cancel returns focus to the revision button");
      assert.equal(await handoff.eval("window.__handoffRefocused"), false, "remounting the work panel does not follow the original fragment again");
      await click(handoff, `[data-decision-criteria] a[href="#${absent.entry_id}"]`);
      await until(() => handoff.eval(`document.querySelector('[data-current-work-sources]').open && document.querySelector(':target [data-current-work-source-text]')?.textContent === ${JSON.stringify(absent.bounded_summary)}`), "exact cited observation opens in saved sources");
      const resultDraftComponent = await withResultDraftCapture(tabA, checkResultWorkDraftRecovery);
      const expectationDraftComponent = await checkWorkExpectationDraftRecovery(tabA);
      const ancillaryDraftComponent = await checkAncillaryWorkDraftRecovery(tabA);
      assert.equal(errors, 0, JSON.stringify(responseLog)); assert.equal(external, 0); assert.equal(guard.attempts.length, 0);
      console.log(JSON.stringify({ result: "PASS", harness: "production React components and HTTP handlers; Next navigation refresh stubbed", one_browser_profile: true, result_draft_component: resultDraftComponent, expectation_draft_component: expectationDraftComponent, ancillary_draft_component: ancillaryDraftComponent, interleaving: "A request held while B saves, then A released", initial_saves: "A and B", revision_source_save: "A retained text and selected note across A-B-A", conflict: "newer A preserved, draft retained and explicit refresh accepted", different_new_work: "B conflict refreshed and retained; revoked preview hidden then restored; saved while A selected; history retained", revoked_draft: "hidden; wrong-project refused; matching reauthentication restored text and sources", fresh_reentry: "correct A/B work; inactive URL does not select", viewport_widths: [390, 768, 1440], provider_calls: 0, external_requests: external, browser_errors: errors }));
    }
  } catch (error) {
    console.error("Browser route outcomes:", responseLog);
    // Only authored fixture DOM is inspected; credentials never enter a dump.
    for (const tab of tabs) { try { console.error(await tab.eval("document.body.innerText.slice(-5000)")); } catch {} }
    throw error;
  } finally {
    restoredReview?.release.resolve();
    held.release?.(); transitionHeld.release?.(); for (const tab of tabs) tab.close();
    if (chrome) await terminateOwnedProcessTree(chrome); browserUse?.finish();
    await closeTrackedServer(server); db.close(); guard.restore();
    if (priorDbPath === undefined) delete process.env.AUGNES_DB_PATH; else process.env.AUGNES_DB_PATH = priorDbPath;
    rmSync(root, { recursive: true, force: true }); assert.equal(owned.size, 0);
    assert.equal(server.listening, false); assert.equal(db.open, false); assert.equal(existsSync(root), false);
    if (chrome) assert.equal(chrome.closed, true);
    console.log(JSON.stringify({ project_client_browser_cleanup: "complete", owned_children: owned.size, listener_open: server.listening, database_open: db.open, temporary_root_exists: existsSync(root) }));
  }
}
void (async () => { await main(); await main(true); })().catch(error => { console.error(error); process.exitCode = 1; });
