import { createCodexInteractiveRuntimePolicyForTestV01 } from "../lib/vnext/native-host/codex-interactive-runtime-policy";
import { selectPinnedCodexQualifiedRuntimeV01 } from "../lib/vnext/native-host/codex-qualified-runtime-registry";
import { codexInteractiveRuntimeV01 } from "../lib/vnext/native-host/codex-managed-runtime-store";
import { retirementRehearsal, releaseRetirementFixtures } from "./fixtures/codex-retirement-rehearsal";
import type { InteractiveTaskIdentityV01 } from "../lib/vnext/native-host/native-host-execution-composition";
import { assessInteractiveRuntimeRetentionV01, interactiveRecoveryBasisV01 } from "../lib/vnext/runtime/live-interactive-owner";
import { NativeHostReconciliationRequiredErrorV01 } from "../lib/vnext/native-host/native-host-contract";
import { readProjectWorkBindingV01 } from "../lib/vnext/runtime/project-work-binding";
import { recordWorkExpectationMaterial } from "../lib/vnext/runtime/work-expectation";
import { deriveCriterionIdentityV01 } from "../lib/vnext/criterion-identity";
import { createVNextOperatorHostRoundTripHandlerV01, createVNextOperatorHostRoundTripReadHandlerV01 } from "../app/api/vnext/operator/host-round-trip/handlers";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import { normalizeLocalProjectRootRefV01 } from "../lib/vnext/persistence/project-identity-registry";
import { getOrCreateCanonicalProjectForLocalRootV01, getOrCreateDefaultWorkspaceIdentityV01 } from "../lib/vnext/persistence/project-identity-registry";
import { readActiveProjectSelectionV01, selectActiveProjectV01 } from "../lib/vnext/persistence/project-lifecycle-registry";
import { consumeVNextLocalOperatorBootstrapV01, issueVNextLocalOperatorBootstrapV01, readVNextLocalOperatorCredentialFromRequestV01, VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01, serializeVNextLocalOperatorSessionCookieV01, type VNextLocalOperatorPilotConfigV01, type VNextLocalOperatorSessionCredentialV01 } from "../lib/vnext/runtime/local-operator-session";
import { defineInitialProjectWorkV01, readProjectWorkInitializationV01 } from "../lib/vnext/runtime/project-work-initialization";
import { readWorkExpectationDraft, workExpectationBindingKey } from "../components/workbench/semantic-review/work-expectation-draft";
import { LiveHostDrainV01 } from "../lib/vnext/runtime/live-host-drain";
import { LiveNativeHostRunServiceV01, type LiveNativeHostRunProjectionV01 } from "../lib/vnext/runtime/live-native-host-run-service";
import { createDeterministicCodexAdapterV01 } from "../lib/vnext/native-host/deterministic-codex-adapter";
import { readAutonomyRunLedgerRecord } from "../lib/autonomy/runner-ledger";
import type { NativeHostAdapterV01, NativeHostInvocationControlV01, NativeHostRequestV01 } from "../types/vnext/native-host-adapter";
import type { ExternalRefV01 } from "../types/vnext/external-ref";

const previousMode = process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE;
const root = realpathSync(mkdtempSync(path.join(tmpdir(), "augnes-client-runs-")));
const databasePath = path.join(root, "workspace.db");
const at = "2026-08-01T00:00:20.000Z";
const clock = { now: () => at };
const db = new Database(databasePath);
let service: LiveNativeHostRunServiceV01 | undefined;
const gates = new Map<string, ReturnType<typeof barrier>>();
const disconnect = new Set<string>();
const invocations = new Map<string, { request: NativeHostRequestV01; control: NativeHostInvocationControlV01 }>();
let opened = 0;
let closed = 0;

function barrier() { let release!: () => void; const promise = new Promise<void>(resolve => { release = resolve; }); return { promise, release }; }
function credential(value: string): VNextLocalOperatorSessionCredentialV01 { return readVNextLocalOperatorCredentialFromRequestV01(new Request("http://127.0.0.1", { headers: { cookie: `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${value}` } })); }
function select(project_id: string) { const previous = readActiveProjectSelectionV01(db, workspace.workspace_id); selectActiveProjectV01(db, { workspace_id: workspace.workspace_id, project_id, expected_project_id: previous?.project_id ?? null, expected_revision: previous?.selection_revision ?? null, now: at }); }
function hostRef(kind: string, request: NativeHostRequestV01): ExternalRefV01 { return { ref_version: "external_ref.v0.1", ref_type: kind, external_id: `${kind}:${request.project_id}`, provider: "codex", host: "app_server", observed_at: at, trust_class: "direct_local_observation", compatibility_namespace: "client-runs-test.v0.1" }; }
async function event(projectId: string, index: number) { const { request, control } = invocations.get(projectId)!; await control.lifecycle_sink!.report_event({ event_id: `native-host-event:${projectId}:${index}`, run_id: request.run_id, state: "running", event_kind: "thread_status_changed", observed_at: at, coverage: "observed", host_refs: [hostRef("host_thread", request), hostRef("host_turn", request)], bounded_metadata: { progress: index } }); }
function openDatabase() { const connection = new Database(databasePath); connection.pragma("foreign_keys = ON"); opened++; const close = connection.close.bind(connection); connection.close = () => { closed++; return close(); }; return connection; }
async function until(config: VNextLocalOperatorPilotConfigV01, predicate: (value: LiveNativeHostRunProjectionV01) => boolean) { const deadline = performance.now() + 3000; while (performance.now() < deadline) { const projection = service!.read(config); if (predicate(projection)) return projection; await new Promise(resolve => setTimeout(resolve, 1)); } throw new Error("project_run_did_not_settle"); }

db.pragma("foreign_keys = ON");
applyCanonicalDatabaseMigrations(db);
const workspace = getOrCreateDefaultWorkspaceIdentityV01(db);
function project(name: string) {
  const projectRoot = path.join(root, name); mkdirSync(projectRoot);
  const registration = getOrCreateCanonicalProjectForLocalRootV01(db, { workspace_id: workspace.workspace_id, local_root: normalizeLocalProjectRootRefV01(projectRoot, { base_path: root }), display_name: name });
  const config: VNextLocalOperatorPilotConfigV01 = { enabled: true, workspace_id: workspace.workspace_id, project_id: registration.project.project_id, operator_id: "operator:project-client-runs", database_path: databasePath };
  select(config.project_id);
  const issue = issueVNextLocalOperatorBootstrapV01(db, { config, clock: { now: () => "2026-08-01T00:00:00.000Z" } });
  const session = consumeVNextLocalOperatorBootstrapV01(db, { config, bootstrap_token: issue.bootstrap_token, clock: { now: () => "2026-08-01T00:00:01.000Z" } });
  const result = defineInitialProjectWorkV01(db, { config, credential: session.credential, clock: { now: () => "2026-08-01T00:00:09.000Z" }, request: { action: "define_initial_project_work", workspace_id: config.workspace_id, project_id: config.project_id, expected_active_project_id: config.project_id, expected_active_selection_revision: readActiveProjectSelectionV01(db, config.workspace_id)!.selection_revision, expected_initialization_state: "not_defined", goal: `Inspect ${name} in its physical root`, success_criteria: ["The intended project retains the result"], non_goals: ["No network or file writes"] } });
  gates.set(config.project_id, barrier());
  return { config, projectRoot, credential: credential(result.session_admission.cookie_value), packet: result.packet, binding: readProjectWorkBindingV01(db, config)!, selection: readActiveProjectSelectionV01(db, config.workspace_id)!.selection_revision };
}

async function checkUnconfirmedStop() {
  const { config, credential } = project("Unconfirmed");
  const base = createDeterministicCodexAdapterV01({ now: () => at });
  const gate = new LiveHostDrainV01(() => true);
  let stops = 0;
  const host = new LiveNativeHostRunServiceV01({
    open_database: openDatabase, now: () => at,
    adapter_factory: () => ({ ...base, invoke(request, control) {
      const invocation = base.invoke(request, control);
      return { result: invocation.result, settled: Promise.reject(new Error("cleanup_failed")),
        request_stop: async () => { stops++; } };
    } }),
    schedule_timeout: () => { throw new Error("timer_failed_after_invocation"); },
  });
  Object.defineProperty(host, "liveWorkV01", { value: gate });
  try {
    const started = await host.start({ config, mode: "interactive", operator_mutation: { credential, clock } });
    assert.equal(started.status, "accepted");
    const drain = gate.begin();
    const deadline = performance.now() + 3000;
    while (drain.inspect().controllers > 0) {
      assert(performance.now() < deadline);
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    assert.equal(stops, 1);
    assert.deepEqual(drain.inspect(), { status: "hold", requests: 0, controllers: 0 });
    assert.throws(drain.abort);
    assert.throws(drain.seal);
    assert.equal(gate.accepting(), false);
  } finally { await host.shutdown(); }
}

void (async () => {
  try {
    const a = project("A"); const b = project("B");
    const initialization = readProjectWorkInitializationV01(db, a.config), drafts = new Map<string, Map<string, unknown>>();
    const draft = readWorkExpectationDraft(drafts, initialization, a.config)!;
    draft.set("expectationReason", "A's retained forecast"); draft.set("expectationConditions", "A's original conditions");
    assert.equal(readWorkExpectationDraft(drafts, initialization, null), undefined);
    assert.equal(readWorkExpectationDraft(drafts, initialization, b.config), undefined);
    assert.equal(readWorkExpectationDraft(drafts, initialization, { ...a.config, operator_id: "operator:other" })!.has("expectationReason"), false);
    assert.equal(readWorkExpectationDraft(drafts, initialization, { ...a.config }), draft);
    assert.equal(workExpectationBindingKey({ ...initialization, active_project_id: b.config.project_id, active_selection_revision: null }), workExpectationBindingKey(initialization));
    assert.notEqual(workExpectationBindingKey({ ...initialization, project_work_binding: "different-root" }), workExpectationBindingKey(initialization));
    assert.notEqual(workExpectationBindingKey({ ...initialization, current_packet: { ...initialization.current_packet!, packet_fingerprint: "different-work" } }), workExpectationBindingKey(initialization));
    const base = createDeterministicCodexAdapterV01({ now: () => at });
    // Two injected builds share the same protocol. This does not change the
    // production registry or grant execution authority to a candidate.
    const original = { version: "0.153.4", fingerprint: `sha256:${"a".repeat(64)}` };
    const candidate = { version: "0.180.0", fingerprint: `sha256:${"b".repeat(64)}` };
    let selected: typeof original | undefined = original;
    let supportsResume = true;
    let switchDuringPreflight = false;
    const launches: string[] = [];
    const adapter: NativeHostAdapterV01 = { ...base, invoke(request, control) {
      invocations.set(request.project_id, { request, control });
      const gate = gates.get(request.project_id)!;
      const stopped = () => gate.release();
      control.cancellation_signal.addEventListener("abort", stopped, { once: true });
      const result = gate.promise.then(() => { if (disconnect.delete(request.project_id)) throw new NativeHostReconciliationRequiredErrorV01("test_transport_disconnected"); return base.invoke(request, control).result; }).finally(() => control.cancellation_signal.removeEventListener("abort", stopped));
      const settled = result.then(() => undefined, () => undefined);
      return { result, settled, request_stop: async () => { gate.release(); await settled; } };
    } };
    service = new LiveNativeHostRunServiceV01({
      adapter_factory: () => {
        let runtime = selected;
        if (switchDuringPreflight) queueMicrotask(() => { runtime = candidate; });
        return {
          ...adapter,
          get interactive_runtime() { return runtime; },
          resume_capability: { binding_version: "native_host_resume_binding.v0.1", resumable_after_detach: supportsResume },
          invoke(request, control) {
            launches.push(runtime?.version ?? "absent");
            return adapter.invoke(request, control);
          },
        };
      },
      open_database: openDatabase, now: () => at, timeout_ms: 20_000,
    });
    const observe = async (project: typeof a, version: string, id: string) => {
      const { request, control } = invocations.get(project.config.project_id)!;
      await control.lifecycle_sink!.report_event({
        event_id: `native-host-event:${id}`, run_id: request.run_id,
        state: "starting", event_kind: "capability_confirmed", observed_at: at,
        coverage: "observed", host_refs: [], bounded_metadata: { cli_version: version },
      });
    };
    const environment: NodeJS.ProcessEnv = { NODE_ENV: "test", AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: a.config.workspace_id, AUGNES_VNEXT_OPERATOR_PROJECT_ID: a.config.project_id, AUGNES_VNEXT_OPERATOR_ID: a.config.operator_id, AUGNES_DB_PATH: databasePath };
    const options = { environment, clock, open_database: openDatabase, live_service: service };
    const post = createVNextOperatorHostRoundTripHandlerV01(options);
    const get = createVNextOperatorHostRoundTripReadHandlerV01(options);
    const cookies = new Map<string, string>();
    function storeCookie(cookie: string) { const pair = cookie.split(";")[0]; const i = pair.indexOf("="); cookies.set(pair.slice(0, i), pair.slice(i + 1)); }
    function putCredential(p: typeof a, value: string) { storeCookie(serializeVNextLocalOperatorSessionCookieV01({ value, expires_at: "2026-08-01T02:00:00.000Z", max_age_seconds: 3600, secure: false, request: new Request("http://127.0.0.1", { headers: { "Augnes-Project-Id": p.config.project_id } }) })); }
    async function route(p: typeof a, body?: Record<string, unknown>) {
      const request = new Request("http://127.0.0.1/api/vnext/operator/host-round-trip", { method: body ? "POST" : "GET", headers: { host: "127.0.0.1", "Augnes-Project-Id": p.config.project_id, origin: "http://127.0.0.1", "content-type": "application/json", cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") }, ...(body ? { body: JSON.stringify(body) } : {}) });
      const response = await (body ? post : get)(request);
      const result = await response.json(); assert(response.ok, `${response.status}:${result.error_code}`);
      const setCookie = response.headers.get("set-cookie"); if (setCookie) { storeCookie(setCookie); p.credential = credential(setCookie.split(";")[0].split("=").slice(1).join("=")); }
      return result;
    }
    const start = (p: typeof a) => service!.start({ config: p.config, mode: "interactive", operator_mutation: { credential: p.credential, clock } });
    const expectation = recordWorkExpectationMaterial(db, { config: a.config, credential: a.credential,
      clock: { now: () => "2026-08-01T00:00:11.000Z" }, request: { action: "record_work_expectation", expected_active_project_id: a.config.project_id,
        expected_active_selection_revision: a.selection, expected_project_work_binding: a.binding, expected_previous_id: null,
        expected_packet_id: a.packet.packet_id, expected_packet_fingerprint: a.packet.integrity.fingerprint,
        criterion_id: deriveCriterionIdentityV01(a.packet.task.success_criteria[0]), predicted_outcome: "satisfied", reason: "This target retains its result", conditions: "Its relevant work remains unchanged" } });
    a.credential = credential(expectation.session_admission.cookie_value);
    assert.equal(expectation.record.project_id, a.config.project_id);
    const startedA = await start(a); a.credential = credential(startedA.session_admission!.cookie_value);
    const before = readAutonomyRunLedgerRecord(startedA.projection.run_ref!, { db });
    await assert.rejects(observe(a, candidate.version, "wrong"), /live_host_runtime_observation_mismatch/);
    assert.deepEqual(readAutonomyRunLedgerRecord(startedA.projection.run_ref!, { db }), before);
    await observe(a, original.version, "original");
    await event(a.config.project_id, 1);
    selected = candidate;
    const startedB = await start(b); b.credential = credential(startedB.session_admission!.cookie_value);
    await observe(b, candidate.version, "candidate");
    await event(b.config.project_id, 1);
    assert.equal(service.read(a.config).capability.cli_version, original.version);
    assert.equal(service.read(b.config).capability.cli_version, candidate.version);
    assert.deepEqual(launches, [original.version, candidate.version]);
    putCredential(a, startedA.session_admission!.cookie_value); putCredential(b, startedB.session_admission!.cookie_value);
    assert.equal(cookies.size, 2);
    assert.equal((await route(a)).live_run.run_ref, startedA.projection.run_ref);
    assert.equal((await route(b)).live_run.run_ref, startedB.projection.run_ref);
    assert.equal(invocations.size, 2);
    assert.notEqual(invocations.get(a.config.project_id)!.request.root_scope.canonical_root, invocations.get(b.config.project_id)!.request.root_scope.canonical_root);
    assert.equal(service.read(a.config).status, "running"); assert.equal(service.read(b.config).status, "running");
    await event(a.config.project_id, 2); await event(b.config.project_id, 2);
    select(a.config.project_id); await event(b.config.project_id, 3); select(b.config.project_id);
    const aRequest = invocations.get(a.config.project_id)!.request;
    const approval = { approval_version: "native_host_approval.v0.1" as const, approval_id: "native-host-approval:project-a", idempotency_fingerprint: `sha256:${"1".repeat(64)}`, workspace_id: a.config.workspace_id, project_id: a.config.project_id, run_id: aRequest.run_id, packet_id: aRequest.packet.packet_id, packet_fingerprint: aRequest.packet.integrity.fingerprint, host_thread_ref: hostRef("host_thread", aRequest), host_turn_ref: hostRef("host_turn", aRequest), host_item_ref: hostRef("host_item", aRequest), host_request_ref: hostRef("host_approval_request", aRequest), operation_class: "command_execution" as const, repository_relative_paths: [], network_resources: [], command_summary: "Inspect the project", command_fingerprint: null, resource_summary: "This project only", public_reason: "A bounded test decision is requested", public_risk_summary: "No commands execute in the deterministic adapter", budget_impact: null, available_decisions: ["approve_once", "decline", "cancel_run"] as ("approve_once" | "decline" | "cancel_run")[], issued_at: at, expires_at: null, coverage: "observed" as const };
    const decisionPromise = invocations.get(a.config.project_id)!.control.lifecycle_sink!.request_approval(approval);
    const pending = service.read(a.config);
    assert.equal(pending.status, "waiting_for_approval"); assert(pending.pending_approval);
    await assert.rejects(service.decide({ config: b.config, credential: b.credential, run_ref: aRequest.run_id, approval_ref: approval.approval_id, control_revision: pending.pending_approval.control_revision, decision: "approve_once", clock }), /live_host_run_scope_mismatch/);
    await assert.rejects(service.decide({ config: a.config, credential: b.credential, run_ref: aRequest.run_id, approval_ref: approval.approval_id, control_revision: pending.pending_approval.control_revision, decision: "approve_once", clock }), /operator_session_scope_mismatch/);
    await route(a, { action: "approve_once", run_ref: aRequest.run_id, approval_ref: approval.approval_id, control_revision: pending.pending_approval.control_revision });
    assert.equal((await decisionPromise).decision, "approve_once");
    await invocations.get(a.config.project_id)!.control.lifecycle_sink!.report_event({ event_id: "native-host-event:a-approval-resolved", run_id: aRequest.run_id, state: "running", event_kind: "approval_resolved", observed_at: at, coverage: "observed", host_refs: [hostRef("host_thread", aRequest), hostRef("host_turn", aRequest)], bounded_metadata: { approval_id: approval.approval_id, approval_fingerprint: approval.idempotency_fingerprint } });
    // Disconnect before a second request receives a decision. A new owner
    // must wait for that exact request and cannot renew its authority.
    const outstanding = {
      ...approval, approval_id: "native-host-approval:unanswered",
      idempotency_fingerprint: `sha256:${"2".repeat(64)}`,
      expires_at: "2026-08-01T00:03:20.000Z",
    };
    const oldSink = invocations.get(a.config.project_id)!.control.lifecycle_sink!;
    void oldSink.request_approval(outstanding);
    const prior = service.read(a.config).pending_approval!;
    assert.equal(prior.approval_ref, outstanding.approval_id);
    disconnect.add(a.config.project_id); gates.get(a.config.project_id)!.release();
    await until(a.config, value => value.status === "paused");
    // Wait for the existing lifecycle owner to release the stopped invocation.
    const releasedBy = performance.now() + 3000;
    while (service.readRepositoryControllerObservationV01(a.config, aRequest.run_id).owned) {
      assert(performance.now() < releasedBy, "paused controller must release ownership");
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.equal((await route(a)).live_run.status, "paused");
    assert.equal((await route(b)).live_run.status, "running");
    const paused = service.read(a.config); gates.set(a.config.project_id, barrier());
    const detached = readAutonomyRunLedgerRecord(aRequest.run_id, { db })!;
    assert.equal(interactiveRecoveryBasisV01(detached, databasePath), "adapter_settled");
    for (const changed of [
      { interactive_owner: null }, { interactive_owner_released: "unknown" },
      { controller_generation: 42 }, { control_revision: paused.control_revision + 1 },
      { host_turn_ref: null }, { terminal_receipt_persisted: true },
      { cancellation_requested: true }, { pending_approval: { decision_submitted: true } },
    ]) {
      assert.equal(interactiveRecoveryBasisV01({
        ...detached, metadata: { ...detached.metadata, ...changed },
      }, databasePath), null);
    }
    const denyIncompatible = async (reason = /live_host_runtime_recovery_incompatible/) => {
      await assert.rejects(service!.resume({
        config: a.config, credential: a.credential, run_ref: aRequest.run_id,
        control_revision: paused.control_revision, clock,
      }), reason);
      assert.deepEqual(readAutonomyRunLedgerRecord(aRequest.run_id, { db }), detached);
      assert.deepEqual(launches, [original.version, candidate.version]);
      assert.equal(service!.read(b.config).status, "running");
    };
    await denyIncompatible();
    selected = { ...original, fingerprint: candidate.fingerprint };
    await denyIncompatible();
    selected = { ...original, version: candidate.version };
    await denyIncompatible();
    selected = undefined;
    await denyIncompatible();
    selected = original;
    supportsResume = false;
    await denyIncompatible();
    supportsResume = true;
    switchDuringPreflight = true;
    await denyIncompatible(/live_host_runtime_selection_changed/);
    switchDuringPreflight = false;
    const resumed = await route(a, { action: "resume", run_ref: aRequest.run_id, control_revision: paused.control_revision });
    assert.equal(resumed.live_run.run_ref, aRequest.run_id);
    assert(invocations.get(a.config.project_id)!.control.resume_binding);
    assert.deepEqual(launches, [original.version, candidate.version, original.version]);
    await observe(a, original.version, "original-restored");
    await event(a.config.project_id, 5);
    const adopted = readAutonomyRunLedgerRecord(aRequest.run_id, { db })!;
    assert.equal(adopted.metadata.controller_generation, 2);
    assert.equal(adopted.metadata.interactive_owner_released, null);
    assert.deepEqual(adopted.budget_snapshot, detached.budget_snapshot);
    assert.deepEqual(adopted.events.filter(e => e.event_type === "run_resumed")
      .map(e => e.payload.recovery_basis), ["adapter_settled"]);
    assert.equal(service.read(a.config).pending_approval, null);
    const newSink = invocations.get(a.config.project_id)!.control.lifecycle_sink!;
    await assert.rejects(newSink.request_approval(approval), /live_host_approval_decision_conflict/);
    const observed = {
      ...outstanding, issued_at: "2026-08-01T00:00:21.000Z", expires_at: "2026-08-01T00:03:21.000Z",
    };
    await assert.rejects(newSink.request_approval({ ...observed, command_summary: "Changed scope" }), /live_host_approval_conflict/);
    await assert.rejects(newSink.request_approval({ ...observed, issued_at: outstanding.expires_at }), /live_host_approval_expired/);
    const reissued = newSink.request_approval(observed);
    const current = service.read(a.config).pending_approval!;
    assert.equal(current.approval_ref, prior.approval_ref);
    assert.equal(current.expires_at, outstanding.expires_at);
    assert(current.control_revision > prior.control_revision);
    await assert.rejects(service.decide({
      config: a.config, credential: a.credential, run_ref: aRequest.run_id,
      approval_ref: prior.approval_ref, decision: "decline", control_revision: prior.control_revision, clock,
    }), /live_host_control_revision_conflict/);
    await route(a, { action: "decline", run_ref: aRequest.run_id, approval_ref: current.approval_ref, control_revision: current.control_revision });
    assert.equal((await reissued).decision, "decline");
    await newSink.report_event({
      event_id: "native-host-event:a-second-resolved", run_id: aRequest.run_id,
      state: "running", event_kind: "approval_resolved", observed_at: at, coverage: "observed",
      host_refs: [hostRef("host_thread", aRequest), hostRef("host_turn", aRequest)],
      bounded_metadata: { approval_id: outstanding.approval_id, approval_fingerprint: outstanding.idempotency_fingerprint },
    });
    const aProjection = service.read(a.config);
    await assert.rejects(service.cancel({ config: a.config, credential: a.credential, run_ref: aRequest.run_id, control_revision: aProjection.control_revision - 1, clock }), /live_host_control_revision_conflict/);
    const movedRoot = `${a.projectRoot}-moved`; renameSync(a.projectRoot, movedRoot);
    await assert.rejects(service.cancel({ config: a.config, credential: a.credential, run_ref: aRequest.run_id, control_revision: aProjection.control_revision, clock }));
    mkdirSync(a.projectRoot);
    await assert.rejects(service.cancel({ config: a.config, credential: a.credential, run_ref: aRequest.run_id, control_revision: aProjection.control_revision, clock }), /live_host_root_binding_mismatch/);
    rmSync(a.projectRoot, { recursive: true }); renameSync(movedRoot, a.projectRoot);
    await assert.rejects(service.cancel({ config: a.config, credential: a.credential, run_ref: aRequest.run_id, control_revision: aProjection.control_revision, clock: { now: () => "2026-08-02T00:00:00.000Z" } }), /operator_session_expired/);
    await route(a, { action: "cancel", run_ref: aRequest.run_id, control_revision: aProjection.control_revision });
    await until(a.config, value => value.status === "cancelled");
    assert.equal(invocations.get(b.config.project_id)!.control.cancellation_signal.aborted, false);
    assert.equal((await route(b)).live_run.status, "running");
    await event(b.config.project_id, 4);
    gates.get(b.config.project_id)!.release();
    await until(b.config, value => value.status === "completed");
    await service.shutdown();
    const fresh = new LiveNativeHostRunServiceV01({ open_database: openDatabase, now: () => at });
    assert.equal(fresh.read(a.config).status, "cancelled"); assert.equal(fresh.read(b.config).status, "completed");
    assert.equal(readAutonomyRunLedgerRecord(aRequest.run_id, { db })!.scope, a.config.project_id);
    assert.equal(readAutonomyRunLedgerRecord(startedB.projection.run_ref!, { db })!.scope, b.config.project_id);
    assert.equal(opened, closed);
    // The disposable fixture binds the same identities to adapters, ledger
    // claims and sealed store bytes. No production registry changes.
    process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE = "1";
    const c = project("C"), d = project("D");
    const lab = await retirementRehearsal(root, db);
    const { registry: fixture, offeredId, pinned: stable, runtime: offered } = lab;
    const productionPin = codexInteractiveRuntimeV01(selectPinnedCodexQualifiedRuntimeV01());
    assert.equal(fresh.observeInteractiveRetirementV01(productionPin, "check").state, "assignable");
    assert.equal(fresh.observeInteractiveRetirementV01(offered, "check").state, "withdrawn");
    const routed: string[] = [];
    function bound(runtime: typeof stable): NativeHostAdapterV01 {
      return {
        ...adapter, interactive_runtime: runtime,
        resume_capability: { binding_version: "native_host_resume_binding.v0.1", resumable_after_detach: true },
        invoke(request, control) {
          routed.push(runtime.version);
          return adapter.invoke(request, control);
        },
      };
    }
    let offer = true, withdrawDuringPreflight = true, available = true, selections = 0;
    let removeDuringPreflight = false;
    const for_new_task = (task: InteractiveTaskIdentityV01) => {
      selections++;
      const p = task.project_id === c.config.project_id ? c : d;
      assert.deepEqual(task, { workspace_id: p.config.workspace_id, project_id: p.config.project_id,
        packet_id: p.packet.packet_id, packet_fingerprint: p.packet.integrity.fingerprint });
      if (withdrawDuringPreflight) queueMicrotask(() => { offer = false; });
      if (removeDuringPreflight) queueMicrotask(() => { available = false; });
      return offer ? offeredId : null;
    };
    function host(recovery_only: (typeof offered)[] = []) {
      const retained = bound(offered);
      return new LiveNativeHostRunServiceV01({
        adapter_factory: () => bound(stable),
        interactive_runtimes: createCodexInteractiveRuntimePolicyForTestV01({
          for_new_task, recovery_only,
          retained_adapter(id) { assert.equal(id, offeredId); return available ? retained : undefined; },
        }, fixture),
        open_database: openDatabase, now: () => at, timeout_ms: 20_000,
      });
    }
    assert.throws(() => new LiveNativeHostRunServiceV01({
      interactive_runtimes: { pin: stable, recoveryOnly: () => true, bind() { throw new Error("unexpected route"); } },
    }), /live_host_runtime_unavailable/);
    const state = () => service!.observeInteractiveRetirementV01(offered, "check").state;
    service = host([offered]);
    // Even an obsolete explicit assignment cannot reopen a withdrawn build.
    withdrawDuringPreflight = false;
    await assert.rejects(start(c), /live_host_runtime_unavailable/);
    assert.equal(service.read(c.config).run_ref, null);
    assert.deepEqual(routed, []);
    await service.shutdown();
    withdrawDuringPreflight = true;
    service = host();
    assert.equal(state(), "assignable");
    await assert.rejects(start(c), /live_host_runtime_unavailable/);
    assert.equal(service.read(c.config).run_ref, null);
    assert.deepEqual(routed, []);
    offer = true; withdrawDuringPreflight = false; removeDuringPreflight = true;
    await assert.rejects(start(c), /live_host_runtime_unavailable/);
    assert.equal(service.read(c.config).run_ref, null);
    assert.deepEqual(routed, []);
    available = true; removeDuringPreflight = false;
    const startedC = await start(c);
    c.credential = credential(startedC.session_admission!.cookie_value);
    await observe(c, offered.version, "offered");
    await event(c.config.project_id, 1);
    const cRun = startedC.projection.run_ref!;
    const retention = () => assessInteractiveRuntimeRetentionV01(db, offered).disposition;
    assert.equal(retention(), "retain");
    offer = false;
    assert.equal(state(), "in_use");
    const priorSelections = selections;
    const replayC = await start(c);
    assert.equal(replayC.status, "exact_replay");
    c.credential = credential(replayC.session_admission!.cookie_value);
    assert.equal(selections, priorSelections);
    const startedD = await start(d);
    await observe(d, stable.version, "default");
    await event(d.config.project_id, 1);
    assert.deepEqual(routed, [offered.version, stable.version]);
    assert.equal(service.read(c.config).capability.cli_version, offered.version);
    gates.get(d.config.project_id)!.release();
    await until(d.config, value => value.status === "completed");
    assert.equal(readAutonomyRunLedgerRecord(startedD.projection.run_ref!, { db })!.metadata.host_cli_version, stable.version);
    disconnect.add(c.config.project_id);
    gates.get(c.config.project_id)!.release();
    const pausedC = await until(c.config, value => value.status === "paused");
    await service.shutdown();
    assert.equal(retention(), "retain");
    const old = readAutonomyRunLedgerRecord(cRun, { db })!;
    assert.equal(interactiveRecoveryBasisV01(old, databasePath), "adapter_settled");
    gates.set(c.config.project_id, barrier());
    const resumeC = () => service!.resume({ config: c.config, credential: c.credential,
      run_ref: cRun, control_revision: pausedC.control_revision, clock });
    const beforeRecovery = selections;
    await lab.capture();
    const peer = host([offered]);
    assert.equal(lab.assess(lab.register([peer, service])).reason, "new_assignments_possible");
    const fence = [offered];
    service = host(fence);
    fence.length = 0;
    assert.equal(state(), "withdrawn");
    const inventory = lab.register([peer, service]);
    assert.equal(lab.assess({ ...inventory, hosts: [fresh, service] }).reason, "host_unavailable");
    assert.equal(lab.assess(inventory).reason, "database_in_use_or_unknown");
    available = false;
    await assert.rejects(resumeC(), /live_host_runtime_unavailable/);
    assert.deepEqual(readAutonomyRunLedgerRecord(cRun, { db }), old);
    available = true;
    const recovered = await resumeC();
    assert.equal(recovered.projection.run_ref, cRun);
    assert.equal(lab.assess(inventory).reason, "host_in_use");
    assert.equal(state(), "in_use");
    assert.equal(selections, beforeRecovery);
    assert.deepEqual(routed, [offered.version, stable.version, offered.version]);
    assert.deepEqual(readAutonomyRunLedgerRecord(cRun, { db })!.budget_snapshot, old.budget_snapshot);
    assert.deepEqual(invocations.get(c.config.project_id)!.control.resume_binding?.host_thread_ref, old.metadata.host_thread_ref);
    await observe(c, offered.version, "retained");
    await event(c.config.project_id, 2);
    gates.get(c.config.project_id)!.release();
    await until(c.config, value => value.status === "completed");
    await service.shutdown();
    assert.equal(retention(), "review");
    // A local clear cannot outrun a second enrolled ledger's paused copy.
    assert.equal(lab.assess(inventory).reason, "database_in_use_or_unknown");
    const processes = await lab.processes(inventory);
    const local = lab.finish(inventory);
    await peer.shutdown();
    const retirement = { ...local, processes, launched: await lab.launchers() };
    assert.equal(state(), "withdrawn");
    await checkUnconfirmedStop();
    assert.equal(opened, closed);
    console.log(JSON.stringify({ test: "project-client-runs", unconfirmed_stop_held: true, retirement, routed, withdrawal_before_commit_refused: true, removal_before_commit_refused: true, retained_after_restart: true, recovered_under_withdrawal_fence: true, cleanup_review_after_settlement: true, status: "pass", mode: "interactive", adapter: "deterministic_zero_model", versions: launches, incompatible_recoveries_refused: 6, overlapping_projects: 2, physical_roots: 2, progress_interleaving: "A1 B1 A2 B2 B3 disconnectA resumeA A5 reissueA declineA cancelA B4", recovery_basis: "adapter_settled", prior_decision_replay_refused: true, approval_expiry_preserved: true, inactive_project_approval_cancel_and_resume: true, authenticated_route_controls: true, shared_cookie_jar_projects: cookies.size, retained_refusals: ["wrong_project_run", "wrong_project_credential", "stale_control_revision", "missing_root", "replaced_physical_root", "expired_session"], bound_expectation_while_other_selected: true, cancelled_a_b_completed: true, fresh_scoped_readback: true, owned_databases_closed: opened, provider_calls: 0 }));
  } finally {
    if (previousMode === undefined) delete process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE;
    else process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE = previousMode;
    for (const gate of gates.values()) gate.release();
    await service?.shutdown(); db.close(); releaseRetirementFixtures(root); rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
