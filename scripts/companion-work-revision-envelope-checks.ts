import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { channel } from "node:diagnostics_channel";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { setImmediate as nextTurn } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import Database from "better-sqlite3";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import { getOrCreateDefaultWorkspaceIdentityV01, getOrCreateCanonicalProjectForLocalRootV01, normalizeLocalProjectRootRefV01 } from "../lib/vnext/persistence/project-identity-registry";
import { readActiveProjectSelectionV01, selectActiveProjectV01 } from "../lib/vnext/persistence/project-lifecycle-registry";
import { readProjectWorkInitializationV01 } from "../lib/vnext/runtime/project-work-initialization";
import { COMPANION_WORK_OPERATOR_ID_V01 } from "../lib/vnext/runtime/local-operator-session";
import { buildSelectedWorkSourceEntry, normalizeNativeSelectedWorkSources, readSelectedWorkSources } from "../lib/intake/selected-work-source-comparison";
import { canonicalizeProtocolValueV01 } from "../lib/vnext/protocol-primitives";
import { inspectPreExecutionProjectWorkRevisionChainV01 } from "../lib/vnext/runtime/pre-execution-project-work-revision";
import { POST as revisionPOST } from "../app/api/augnes/repository-work-revision/route";
import { POST as resumePOST } from "../app/api/augnes/read/codex-repository-continuity/route";
import { POST as sourcesPOST } from "../app/api/augnes/read/codex-repository-work-sources/route";
import { handleMessageV01 } from "../plugins/augnes-operator/mcp/companion-proxy.mjs";
import { runFirstWorkExampleChild } from "./companion-first-work-consumer.mjs";
import { consume, runConnectionRoundtripChild } from "./companion-connection-roundtrip.mjs";
import { validateRecoveryCanonicalDatabaseV01 } from "./recovery-canonical-record-validator";
import { assertCompanionDisruptionRecovery } from "./companion-disruption-checks";

/** Actual consume() control flow with deferred I/O, not an SDK shutdown race. */
async function assertConnectionReadCleanupOrdering(root: string) {
  const failures: unknown[] = [];
  for (const outcome of ["fulfilled", "rejected"] as const) {
    const events: string[] = [], calls: unknown[] = [], unhandled: unknown[] = [];
    const sourceRead = Promise.withResolvers<unknown>();
    const failure = new Error("controlled source-read failure");
    const project = { project_id: "project:ordering", display_name: "읽기 순서 🧭" };
    const continuity = { snapshot: { binding: `sha256:${"a".repeat(64)}` } };
    const sources = { structuredContent: { sources: [{ text: "한글 e\u0301 ≠ é\n탭\t과  두 칸" }] } };
    let transport: object, readStarted = false, readSettled = false;
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    const completed = consume("read", root, {
      Client: class {
        async connect(value: object) { assert.equal(value, transport); }
        async listTools() {
          return { tools: ["augnes_resume_repository", "augnes_read_repository_work_sources"].map(name => ({ name })) };
        }
        callTool(request: { name: string; arguments: unknown }) {
          calls.push(request);
          if (request.name === "augnes_resume_repository") {
            return Promise.resolve({ structuredContent: { repository_resolution: project, continuity } });
          }
          assert.equal(request.name, "augnes_read_repository_work_sources");
          readStarted = true; events.push("read:started");
          return sourceRead.promise.then(value => {
            readSettled = true; events.push("read:fulfilled"); return value;
          }, error => {
            readSettled = true; events.push("read:rejected"); throw error;
          });
        }
        async close() {
          events.push("client:close:start"); await Promise.resolve(); events.push("client:close:end");
        }
      },
      StdioClientTransport: class {
        constructor() { transport = this; }
        async close() {
          events.push("transport:close:start"); await Promise.resolve(); events.push("transport:close:end");
        }
      },
    }).then(value => ({ status: "fulfilled" as const, value }), reason => ({ status: "rejected" as const, reason }));
    const settle = () => outcome === "fulfilled" ? sourceRead.resolve(sources) : sourceRead.reject(failure);
    let pendingCleanupStarted = false;
    try {
      // Drain the connect/catalog/resume microtasks and allow finally to run.
      // The source read remains explicitly pending; no elapsed-time assumption.
      await new Promise<void>(resolve => setImmediate(resolve));
      assert(readStarted, "the actual consume function must start its source read");
      assert.equal(readSettled, false);
      pendingCleanupStarted = events.some(event => event.includes(":close:"));
      assert.deepEqual(events, ["read:started"], "neither resource may close while the source read is pending");
      settle();
      const result = await completed;
      if (outcome === "fulfilled") {
        assert.equal(result.status, "fulfilled");
        assert.deepEqual(result.value, { project, continuity, sources });
        assert.equal(result.value.sources, sources, "preserve the exact source result");
      } else {
        assert.equal(result.status, "rejected");
        assert.equal(result.reason, failure, "preserve the original read failure");
      }
      assert.deepEqual(events, ["read:started", `read:${outcome}`, "client:close:start", "client:close:end",
        "transport:close:start", "transport:close:end"]);
    } catch (error) { failures.push(error); }
    finally {
      // Also drain both cases on the intentionally failing pre-fix run.
      settle(); await completed;
      await new Promise<void>(resolve => setImmediate(resolve));
      process.off("unhandledRejection", onUnhandled);
    }
    assert(readSettled, "no synthetic source read may remain pending");
    assert.deepEqual(unhandled, [], "read rejection must have an observer");
    assert.deepEqual(calls, [
      { name: "augnes_resume_repository", arguments: { repositoryRoot: root } },
      { name: "augnes_read_repository_work_sources", arguments: { repositoryRoot: root, expectedSnapshotBinding: continuity.snapshot.binding } },
    ], "consume must neither retry nor issue a replacement operation");
    assert.equal(events.filter(event => event === "client:close:end").length, 1);
    assert.equal(events.filter(event => event === "transport:close:end").length, 1);
    console.log(JSON.stringify({ connection_read_cleanup_ordering: outcome, pending_cleanup_started: pendingCleanupStarted,
      events, read_settled: readSettled, unhandled_rejections: unhandled.length, calls: calls.length }));
  }
  assert.equal(failures.length, 0, failures.map(error => String(error)).join("\n"));
}

/** Real proxy discovery/dispatch, HTTP, authenticated route, writer and parser.
 * Only discovery health and manifest are fixtures; no installed runtime is used. */
export async function assertCompanionWorkRevisionEnvelopeV01(temporaryRoot: string) {
  await assertConnectionReadCleanupOrdering(temporaryRoot);
  const root = path.join(temporaryRoot, "envelope-project");
  const runtimeRoot = path.join(temporaryRoot, "envelope-runtime");
  mkdirSync(root); mkdirSync(runtimeRoot);
  writeFileSync(path.join(root, "README.md"), "# Disposable envelope project\n");
  const databasePath = path.join(temporaryRoot, "envelope.db");
  const db = new Database(databasePath);
  const environment = { ...process.env };
  const observations: Array<{ action: string; bytes: number; status: number; response_bytes: number }> = [];
  const identity = { instance_id: "envelope-instance", generation_id: "envelope-generation", repository_fingerprint: "e".repeat(64) };
  const token = "disposable-envelope-channel-credential";
  const headers = { "content-type": "application/json", "x-augnes-local-work-revision": "codex-repository-work-revision-v0.1",
    "x-augnes-companion-proxy": token, "x-augnes-runtime-instance": identity.instance_id,
    "x-augnes-runtime-generation": identity.generation_id, "x-augnes-runtime-repository": identity.repository_fingerprint };
  let loseInitialResponse = false;
  let loseRevisionResponse = false;
  let holdWriterForNextRevisionRequest = false;
  const revisionTarget = "/api/augnes/repository-work-revision?scope=repository:local";
  type RaceRequests = { bodies: unknown[]; handlers: Promise<void>[] };
  let raceRequests: RaceRequests | undefined;
  const server = createServer((incoming, outgoing) => {
    const race = incoming.method === "POST" && incoming.url === revisionTarget ? raceRequests : undefined;
    const handled = serve(incoming, outgoing, race?.bodies);
    race?.handlers.push(handled);
  });
  async function serve(incoming: IncomingMessage, outgoing: ServerResponse, raceBodies?: unknown[]) {
    try {
      const url = new URL(incoming.url!, "http://127.0.0.1");
      if (["/api/healthz", "/healthz"].includes(url.pathname)) {
        outgoing.setHeader("content-type", "application/json");
        outgoing.end(JSON.stringify({ ok: true, service: "augnes-ui", status: "ready", recovery_mode: false,
          name: "augnes-console", mode: "http", live_core_status: "ready", runtime_instance_id: identity.instance_id,
          runtime_generation_id: identity.generation_id, runtime_repository_fingerprint: identity.repository_fingerprint }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
      const bytes = Buffer.concat(chunks);
      const request = new Request(`http://127.0.0.1:${(server.address() as { port: number }).port}${incoming.url}`, {
        method: "POST", headers: incoming.headers as Record<string, string>, body: bytes,
      });
      const route = url.pathname === "/api/augnes/repository-work-revision" ? revisionPOST
        : url.pathname.endsWith("codex-repository-work-sources") ? sourcesPOST : resumePOST;
      let response: Response;
      if (route === revisionPOST && holdWriterForNextRevisionRequest) {
        holdWriterForNextRevisionRequest = false;
        db.exec("BEGIN IMMEDIATE");
        // The other connection can release its lock only when the route yields.
        const release = nextTurn().then(() => db.exec("ROLLBACK"));
        try { response = await route(request); }
        finally { await release; }
      } else {
        response = await route(request);
      }
      const body = await response.text();
      if (route === revisionPOST) {
        const input = JSON.parse(bytes.toString());
        raceBodies?.push(input);
        observations.push({ action: input.action, bytes: bytes.byteLength, status: response.status, response_bytes: Buffer.byteLength(body) });
        if (loseInitialResponse && input.intent === "initial_work" && response.status === 200) {
          loseInitialResponse = false; outgoing.destroy(); return;
        }
        if (loseRevisionResponse && input.action === "save" && !input.intent && response.status === 200) {
          loseRevisionResponse = false; outgoing.destroy(); return;
        }
      }
      outgoing.writeHead(response.status, Object.fromEntries(response.headers)); outgoing.end(body);
    } catch { outgoing.writeHead(500); outgoing.end(); }
  }
  try {
    db.pragma("foreign_keys = ON"); applyCanonicalDatabaseMigrations(db);
    const workspace = getOrCreateDefaultWorkspaceIdentityV01(db);
    const project = getOrCreateCanonicalProjectForLocalRootV01(db, { workspace_id: workspace.workspace_id,
      local_root: normalizeLocalProjectRootRefV01(root, { base_path: temporaryRoot }), display_name: "Envelope" }).project;
    const scope = { workspace_id: workspace.workspace_id, project_id: project.project_id };
    selectActiveProjectV01(db, { ...scope, expected_project_id: null, expected_revision: null, now: new Date().toISOString() });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    const manifest = { schema_version: 2, contract: "augnes-local-runtime-supervisor-v1", generation_version: 1,
      ...identity, supervisor_pid: process.pid, lifecycle_state: "ready", database_state: "ready",
      effective_url: `http://127.0.0.1:${port}`, ui_port: port, bridge_port: port,
      children: ["ui", "bridge"].map(role => ({ role, pid: process.pid, port, state: "ready" })) };
    const manifestPath = path.join(runtimeRoot, "runtime.json");
    writeFileSync(manifestPath, JSON.stringify(manifest), { mode: 0o600 });
    writeFileSync(path.join(runtimeRoot, "companion-access.json"), JSON.stringify({ ...manifest,
      access_version: "augnes-companion-proxy-access.v0.1", proxy_token: token }), { mode: 0o600 });
    Object.assign(process.env, { AUGNES_DB_PATH: databasePath, AUGNES_COMPANION_TEST_MODE: "1",
      AUGNES_COMPANION_RUNTIME_MANIFEST: manifestPath, AUGNES_RUNTIME_CHILD_ROLE: "ui",
      AUGNES_RUNTIME_INSTANCE_ID: identity.instance_id, AUGNES_RUNTIME_GENERATION_ID: identity.generation_id,
      AUGNES_RUNTIME_REPOSITORY_FINGERPRINT: identity.repository_fingerprint, AUGNES_COMPANION_PROXY_TOKEN: token });
    delete process.env.AUGNES_RECOVERY_MODE;
    const call = async (name: string, args: Record<string, unknown>) => {
      const response = await handleMessageV01({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
      assert(response && "result" in response && response.result && "structuredContent" in response.result);
      return response.result.structuredContent;
    };
    const resume = () => call("augnes_resume_repository", { repositoryRoot: root });
    const empty = await resume();
    assert.equal(empty.continuity.current_work.status, "no_current_work");
    assert.equal(readProjectWorkInitializationV01(db, scope).state, "not_defined");
    const firstArgs = { repositoryRoot: root, expectedSnapshotBinding: empty.continuity.snapshot.binding,
      changes: { goal: "Preserve the complete Companion selection", success_criteria: ["One explicit save; exact sources after reopen"], non_goals: ["No execution"] } };
    const emptyBytes = db.serialize();
    const firstPreview = await call("augnes_preview_repository_initial_work", firstArgs);
    assert.equal(firstPreview.status, "previewed");
    assert.equal(firstPreview.packet_fingerprint, null);
    assert.deepEqual(db.serialize(), emptyBytes, "initial preview writes no packet or admission");
    const firstSave = { ...firstArgs, previewBinding: firstPreview.preview_binding };
    const firstWire = { action: "save", intent: "initial_work", repository_root: root,
      expected_snapshot_binding: firstArgs.expectedSnapshotBinding, changes: firstArgs.changes, preview_binding: firstPreview.preview_binding };
    for (const overrides of [{ "x-augnes-companion-proxy": "" }, { "x-augnes-companion-proxy": "wrong", cookie: "browser-cookie-is-not-channel-auth" }] as Array<Record<string, string>>) {
      const refused = await fetch(`http://127.0.0.1:${port}/api/augnes/repository-work-revision?scope=repository:local`, {
        method: "POST", headers: { ...headers, ...overrides }, body: JSON.stringify(firstWire), signal: AbortSignal.timeout(10_000),
      });
      assert.equal(refused.status, 403); assert.equal((await refused.json()).error.code, "companion_channel_refused");
    }
    assert.equal((await call("augnes_define_repository_initial_work", { ...firstSave, changes: { ...firstArgs.changes, goal: "Changed after preview" } })).reason, "preview_changed");
    assert.equal((await call("augnes_define_repository_initial_work", { ...firstSave, expectedSnapshotBinding: `sha256:${"0".repeat(64)}` })).reason, "refresh_required");
    assert.equal((await call("augnes_preview_repository_initial_work", { ...firstArgs, changes: { ...firstArgs.changes, sources: { add: [] } } })).reason, "invalid_revision_input");
    assert.deepEqual(db.serialize(), emptyBytes);
    db.exec("CREATE TRIGGER fail_initial_write BEFORE INSERT ON vnext_core_records BEGIN SELECT RAISE(ABORT, 'disposable_initial_rollback'); END");
    const beforeInitialFailure = db.serialize();
    assert.equal((await call("augnes_define_repository_initial_work", firstSave)).reason, "first_work_write_failed");
    assert.deepEqual(db.serialize(), beforeInitialFailure, "admission and initial packet roll back together");
    db.exec("DROP TRIGGER fail_initial_write");
    holdWriterForNextRevisionRequest = true;
    loseInitialResponse = true;
    const dispatches = observations.length;
    assert.equal((await call("augnes_define_repository_initial_work", firstSave)).status, "outcome_unknown");
    assert.equal(observations.length, dispatches + 1, "lost response never retries");
    const recovered = await resume();
    assert.equal(recovered.continuity.current_work.goal, firstArgs.changes.goal);
    assert.equal(recovered.continuity.current_work.lineage_kind, "initial_user_defined");
    const initial = inspectPreExecutionProjectWorkRevisionChainV01(db, scope).tip_packet;
    assert.equal((await call("augnes_define_repository_initial_work", firstSave)).reason, "refresh_required");
    const admission = db.prepare("SELECT operator_id, revoked_at, issued_at FROM vnext_local_operator_sessions WHERE project_id = ?").all(scope.project_id) as Array<{ operator_id: string; revoked_at: string; issued_at: string }>;
    assert.equal(admission.length, 1); assert.equal(admission[0].operator_id, COMPANION_WORK_OPERATOR_ID_V01);
    assert.equal(admission[0].revoked_at, admission[0].issued_at);
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid", "ordinary initial lineage accepts genuine Companion admission");
    console.log(JSON.stringify({ first_work_proxy_http: "saved_then_lost_response", initial_lineage_reconstructed: true,
      preview_readonly: true, independent_save_authentication: true, initial_write_atomic: true, duplicate_refused: true,
      explicit_resume_reconciled: true, first_packet_fingerprint: initial.integrity.fingerprint }));
    const snapshot = recovered.continuity.snapshot.binding;
    const notes = Array.from({ length: 8 }, (_, i) => ({ source: `note-${i}`, text: `${i}:` + (i === 7 ? "가".repeat(400) + "a".repeat(1_598) : "a".repeat(1_998)),
      provenance: i % 2 ? "imported_unverified" : "user_declaration", label: "Open question",
      observed_at: i === 7 ? null : "2026-09-29T00:00:00.000Z" }));
    const selected = normalizeNativeSelectedWorkSources(scope, notes.map(note => buildSelectedWorkSourceEntry(scope, note)));
    const selectedBytes = Buffer.byteLength(canonicalizeProtocolValueV01(selected));
    const args = { repositoryRoot: root, expectedSnapshotBinding: snapshot, changes: { sources: { add: notes } } };
    const before = db.serialize();
    const preview = await call("augnes_preview_repository_work_revision", args);
    assert.deepEqual(db.serialize(), before);
    console.log(JSON.stringify({ envelope_preview: observations.at(-1), canonical_selected_bytes: selectedBytes,
      response_status: preview.status, reason: preview.reason, unchanged: true }));
    assert(observations.at(-1)!.bytes > 16 * 1024);
    assert.equal(preview.status, "previewed");
    const saveArgs = { ...args, previewBinding: preview.preview_binding };
    const expectRefusal = async (name: string, input: Record<string, unknown>, reason: string, status: number) => {
      const previous = db.serialize(), requests = observations.length;
      const result = await call(name, input);
      assert.equal(result.status, "refused"); assert.equal(result.reason, reason); assert.equal(result.http_status, status);
      assert.equal(observations.length, requests + 1, "one dispatch, no automatic retry");
      assert.deepEqual(db.serialize(), previous);
    };
    for (const name of ["augnes_preview_repository_work_revision", "augnes_save_repository_work_revision"]) {
      await expectRefusal(name, { ...(name.includes("save") ? saveArgs : args), changes: { goal: "a".repeat(64_000) } }, "request_too_large", 413);
    }
    const tooMuchContent = notes.map(note => ({ ...note, text: "가".repeat(2_000) }));
    assert.throws(() => normalizeNativeSelectedWorkSources(scope, tooMuchContent.map(note => buildSelectedWorkSourceEntry(scope, note))), /selected_source_context_budget_exceeded/);
    await expectRefusal("augnes_preview_repository_work_revision", { ...args, changes: { sources: { add: tooMuchContent } } }, "selected_source_context_budget_exceeded", 422);
    assert(observations.at(-1)!.bytes < 64_000, "content refusal must pass the transport boundary");
    await expectRefusal("augnes_preview_repository_work_revision", { ...args, changes: { sources: { add: Array.from({ length: 9 }, (_, i) => ({ ...notes[0], source: `entry-${i}`, text: "one" })) } } }, "task_context_mandatory_selection_budget_exceeded", 422);
    await expectRefusal("augnes_preview_repository_work_revision", { ...args, changes: { sources: { add: [{ ...notes[0], text: "a".repeat(2_001) }] } } }, "selected_source_context_invalid", 422);
    await expectRefusal("augnes_preview_repository_work_revision", { ...args, expectedSnapshotBinding: `sha256:${"0".repeat(64)}` }, "refresh_required", 409);
    await expectRefusal("augnes_preview_repository_work_revision", { ...args, repositoryRoot: runtimeRoot }, "repository_unresolved", 409);
    await expectRefusal("augnes_save_repository_work_revision", { ...saveArgs, changes: { goal: "Changed since preview" } }, "preview_changed", 409);
    const wirePreview = JSON.stringify({ action: "preview", repository_root: root, expected_snapshot_binding: snapshot, changes: args.changes });
    const post = (body: string | ReadableStream<Uint8Array>, overrides = {}) => revisionPOST(new Request(
      `http://127.0.0.1:${port}/api/augnes/repository-work-revision?scope=repository:local`,
      { method: "POST", headers: { ...headers, ...overrides }, body, duplex: "half" } as RequestInit));
    for (const [body, overrides, status, code] of [
      ["{", {}, 400, "invalid_json"], ["null", {}, 400, "invalid_revision_input"],
      [wirePreview, { "x-augnes-companion-proxy": "wrong" }, 403, "companion_channel_refused"],
      [wirePreview, { "x-augnes-runtime-generation": "wrong" }, 409, "companion_identity_changed"],
    ] as const) {
      const response = await post(body, overrides); assert.equal(response.status, status);
      assert.equal((await response.json()).error.code, code);
    }
    // Exactly 64,000 bytes is accepted, including split UTF-8 code units. An
    // absent or false Content-Length cannot bypass incremental byte accounting.
    const atLimit = Buffer.from(wirePreview + " ".repeat(64_000 - Buffer.byteLength(wirePreview)));
    const split = atLimit.indexOf(Buffer.from("가")) + 1;
    const chunks = [atLimit.subarray(0, split), atLimit.subarray(split)];
    const exactStream = new ReadableStream<Uint8Array>({ pull(controller) {
      if (chunks.length) controller.enqueue(chunks.shift()!); else controller.close();
    } }, { highWaterMark: 0 });
    const exactResponse = await post(exactStream);
    assert.equal(exactResponse.status, 200);
    const exactProjection = await exactResponse.json();
    assert.deepEqual(exactProjection.sources.after, preview.sources.after);
    assert.equal(exactProjection.preview_binding, preview.preview_binding);
    assert.equal(exactStream.locked, false);
    for (const length of [undefined, "1", "64001"]) {
      let reads = 0, cancelled = false;
      const stream = new ReadableStream<Uint8Array>({ pull(controller) {
        reads++; controller.enqueue(reads === 1 ? atLimit : new Uint8Array([32]));
        assert(reads <= 2, "must stop reading after overflow");
      }, cancel() { cancelled = true; } }, { highWaterMark: 0 });
      const response = await post(stream, length === undefined ? {} : { "content-length": length });
      assert.equal(response.status, 413); assert.equal((await response.json()).error.code, "request_too_large");
      assert.equal(reads, length === "64001" ? 0 : 2); assert(cancelled); assert.equal(stream.locked, false);
    }
    assert.deepEqual(db.serialize(), before, "every preview and refusal preserves all state");
    holdWriterForNextRevisionRequest = true;
    const saved = await call("augnes_save_repository_work_revision", saveArgs);
    assert.equal(saved.status, "saved");
    const saveObservation = observations.at(-1)!;
    assert(saveObservation.bytes > observations[0]!.bytes);
    const chain = () => inspectPreExecutionProjectWorkRevisionChainV01(db, scope);
    assert.equal(chain().revision_count, 1);
    assert.deepEqual(chain().packets[0], initial);
    assert.deepEqual(readSelectedWorkSources(chain().tip_packet), selected);
    assert.equal((await call("augnes_save_repository_work_revision", saveArgs)).status, "exact_replay");
    assert.equal(chain().revision_count, 1);
    const fresh = await resume();
    const sourceRead = await call("augnes_read_repository_work_sources", { repositoryRoot: root,
      expectedSnapshotBinding: fresh.continuity.snapshot.binding });
    assert.equal(sourceRead.packet_fingerprint, saved.packet_fingerprint);
    assert.deepEqual(sourceRead.sources, preview.sources.after);
    const reopened = new Database(databasePath, { readonly: true, fileMustExist: true });
    try { assert.deepEqual(readProjectWorkInitializationV01(reopened, scope).selected_source_context, selected); }
    finally { reopened.close(); }
    // A real route-side failure after admission stays atomic and uncertain at
    // the proxy. Do not retry it; fresh source read confirms the prior selection.
    const later = { repositoryRoot: root, expectedSnapshotBinding: fresh.continuity.snapshot.binding, changes: { goal: "Failed extra revision" } };
    const laterPreview = await call("augnes_preview_repository_work_revision", later);
    db.exec("CREATE TRIGGER fail_envelope_write BEFORE INSERT ON vnext_core_records BEGIN SELECT RAISE(ABORT, 'disposable_envelope_rollback'); END");
    const beforeFailure = db.serialize(), requestCount = observations.length;
    try {
      const failed = await call("augnes_save_repository_work_revision", { ...later, previewBinding: laterPreview.preview_binding });
      assert.equal(failed.status, "outcome_unknown");
      assert.equal(observations.length, requestCount + 1);
      assert.deepEqual(db.serialize(), beforeFailure);
    } finally { db.exec("DROP TRIGGER fail_envelope_write"); }
    assert.deepEqual(readSelectedWorkSources(chain().tip_packet), selected);
    assert.equal(chain().revision_count, 1);
    const afterFailureResume = await resume();
    assert.equal(afterFailureResume.continuity.snapshot.binding, fresh.continuity.snapshot.binding);
    const afterFailureSources = await call("augnes_read_repository_work_sources", { repositoryRoot: root,
      expectedSnapshotBinding: afterFailureResume.continuity.snapshot.binding });
    assert.deepEqual(afterFailureSources.sources, sourceRead.sources);
    assert.equal((await call("augnes_define_repository_initial_work", firstSave)).reason, "refresh_required", "later revisions cannot reactivate genesis");
    assert.equal((await call("augnes_preview_repository_initial_work", { ...firstArgs,
      expectedSnapshotBinding: afterFailureResume.continuity.snapshot.binding })).reason, "first_work_state_changed");
    console.log(JSON.stringify({ envelope_save: saveObservation, exact_replay_revision_count: 1,
      exact_selected_readback: true, known_and_unknown_times: true, canonical_selected_bytes: selectedBytes,
      transport_and_content_refusals: "pass", bounded_stream_cancellation: "pass", failed_write_atomic: true,
      compact_notes_bytes: Buffer.byteLength(JSON.stringify(notes)), snapshot_binding_bytes: Buffer.byteLength(snapshot),
      preview_binding_bytes: Buffer.byteLength(preview.preview_binding), observations }));
    // A separate harness starts from a second registered/selected EMPTY project.
    // Each invocation owns a fresh MCP client/proxy process and derives all work
    // and source bindings by Resume, without copying a packet or context text.
    const consumerRoot = path.join(temporaryRoot, "consumer-project");
    mkdirSync(consumerRoot);
    const consumerProject = getOrCreateCanonicalProjectForLocalRootV01(db, { workspace_id: scope.workspace_id,
      local_root: normalizeLocalProjectRootRefV01(consumerRoot, { base_path: temporaryRoot }), display_name: "First-work consumer" }).project;
    const consumerScope = { workspace_id: scope.workspace_id, project_id: consumerProject.project_id };
    selectActiveProjectV01(db, { ...consumerScope, expected_project_id: scope.project_id,
      expected_revision: readActiveProjectSelectionV01(db, scope.workspace_id)!.selection_revision, now: new Date().toISOString() });
    assert.equal(readProjectWorkInitializationV01(db, consumerScope).state, "not_defined");
    const inputPath = path.join(temporaryRoot, "compatible-manifest.json");
    const incompatiblePath = path.join(temporaryRoot, "incompatible-manifest.json");
    const manifestInput = [{ name: "report.txt", role: "report", bytes: 3, digest: `sha256:${"a".repeat(64)}` }];
    writeFileSync(inputPath, JSON.stringify(manifestInput));
    writeFileSync(incompatiblePath, JSON.stringify([{ ...manifestInput[0], role: "future-report" }]));
    const compatible = await runFirstWorkExampleChild("start", [consumerRoot, inputPath]);
    assert.equal(compatible.exit_status, 0); assert.equal(compatible.bootstrap.status, "saved");
    assert.equal(compatible.report.exit_status, 0); assert.equal(compatible.report.code, "compatible");
    assert.equal(compatible.follow_up, null); assert.match(compatible.next_goal, /^Stop/);
    const incompatible = await runFirstWorkExampleChild("continue", [consumerRoot, incompatiblePath]);
    assert.equal(incompatible.exit_status, 0); assert.equal(incompatible.prior_source_count, 2);
    assert.equal(incompatible.report.exit_status, 1); assert.equal(incompatible.report.code, "invalid_file_name_or_role");
    assert.equal(incompatible.follow_up.exit_status, 0); assert.equal(incompatible.follow_up.code, "compatible");
    assert.notEqual(incompatible.next_goal, compatible.next_goal);
    const freshClient = await runFirstWorkExampleChild("read", [consumerRoot]);
    assert.equal(freshClient.exit_status, 0); assert.equal(freshClient.continuity.current_work.goal, incompatible.next_goal);
    assert.equal(freshClient.sources.packet_fingerprint, incompatible.packet_fingerprint);
    assert.equal(freshClient.sources.sources.length, 5);
    const notesRead = freshClient.sources.sources;
    assert.equal(notesRead.filter((note: { trust_class: string }) => note.trust_class === "imported_unverified").length, 3);
    assert.equal(notesRead.filter((note: { trust_class: string }) => note.trust_class === "derived_interpretation").length, 2);
    assert(notesRead.some((note: { excerpt_text: string }) => note.excerpt_text === compatible.interpretation));
    assert(notesRead.some((note: { excerpt_text: string }) => note.excerpt_text === incompatible.interpretation));
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM vnext_core_records WHERE record_kind <> 'task_context_packet'").get() as { n: number }).n, 0);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM autonomy_runs").get() as { n: number }).n, 0);
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    console.log(JSON.stringify({ first_work_consumer: "pass", fixture: "synthetic registered/selected projects; discovery health/manifest scripted",
      compatible, incompatible, fresh_client_source_count: notesRead.length, recovery_lineage: "valid", managed_runs_and_receipts: 0 }));
    const raceRoot = path.join(temporaryRoot, "concurrent-empty-project");
    mkdirSync(raceRoot);
    const raceProject = getOrCreateCanonicalProjectForLocalRootV01(db, { workspace_id: scope.workspace_id,
      local_root: normalizeLocalProjectRootRefV01(raceRoot, { base_path: temporaryRoot }), display_name: "Concurrent initial creation" }).project;
    const raceScope = { workspace_id: scope.workspace_id, project_id: raceProject.project_id };
    selectActiveProjectV01(db, { ...raceScope, expected_project_id: consumerScope.project_id,
      expected_revision: readActiveProjectSelectionV01(db, scope.workspace_id)!.selection_revision, now: new Date().toISOString() });
    let raceResume = await call("augnes_resume_repository", { repositoryRoot: raceRoot });
    let raceArgs = { ...firstArgs, repositoryRoot: raceRoot, expectedSnapshotBinding: raceResume.continuity.snapshot.binding };
    let racePreview = await call("augnes_preview_repository_initial_work", raceArgs);
    assert.equal(racePreview.status, "previewed");
    const beforeBindingRefusals = db.serialize();
    for (const [key, value, reason] of [
      ["AUGNES_RUNTIME_GENERATION_ID", "changed-generation", "companion_identity_changed"],
      ["AUGNES_COMPANION_PROXY_TOKEN", "rotated-fixture-token", "companion_channel_refused"],
      ["AUGNES_RUNTIME_CHILD_ROLE", "bridge", "companion_unavailable"],
      ["AUGNES_RECOVERY_MODE", "1", "companion_unavailable"],
    ]) {
      const previous = process.env[key]; process.env[key] = value;
      try { assert.equal((await call("augnes_define_repository_initial_work", { ...raceArgs, previewBinding: racePreview.preview_binding })).reason, reason); }
      finally { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; }
      assert.deepEqual(db.serialize(), beforeBindingRefusals);
    }
    const movedRoot = `${raceRoot}-unavailable`;
    renameSync(raceRoot, movedRoot);
    try { assert.equal((await call("augnes_define_repository_initial_work", { ...raceArgs, previewBinding: racePreview.preview_binding })).reason, "repository_unresolved"); }
    finally { renameSync(movedRoot, raceRoot); }
    assert.deepEqual(db.serialize(), beforeBindingRefusals);
    const select = (project_id: string) => {
      const active = readActiveProjectSelectionV01(db, scope.workspace_id)!;
      selectActiveProjectV01(db, { workspace_id: scope.workspace_id, project_id,
        expected_project_id: active.project_id, expected_revision: active.selection_revision, now: new Date().toISOString() });
    };
    select(consumerScope.project_id);
    assert.equal((await call("augnes_resume_repository", { repositoryRoot: raceRoot })).continuity.snapshot.binding, raceArgs.expectedSnapshotBinding);
    assert.equal((await call("augnes_preview_repository_initial_work", raceArgs)).preview_binding, racePreview.preview_binding);
    select(raceScope.project_id);
    assert.equal((await call("augnes_resume_repository", { repositoryRoot: raceRoot })).continuity.snapshot.binding, raceArgs.expectedSnapshotBinding);
    raceResume = await call("augnes_resume_repository", { repositoryRoot: raceRoot });
    raceArgs = { ...raceArgs, expectedSnapshotBinding: raceResume.continuity.snapshot.binding };
    racePreview = await call("augnes_preview_repository_initial_work", raceArgs);
    assert.equal(racePreview.status, "previewed");
    select(consumerScope.project_id);
    // Both calls use the same preview and bytes. Attribute outbound requests to
    // their callers without changing the wire request or serializing the race.
    const posts = [0, 0];
    const caller = new AsyncLocalStorage<number>();
    const created = channel("undici:request:create");
    const onCreate = (message: unknown) => {
      const { request } = message as { request: { method: string; origin: string; path: string } };
      const contender = caller.getStore();
      if (contender !== undefined && request.method === "POST" &&
          String(request.origin) === manifest.effective_url && request.path === revisionTarget) posts[contender]++;
    };
    const beforeRace = observations.length;
    const received: RaceRequests = { bodies: [], handlers: [] };
    raceRequests = received;
    created.subscribe(onCreate);
    const settled = await Promise.allSettled(posts.map((_, index) => caller.run(index,
      () => call("augnes_define_repository_initial_work", { ...raceArgs, previewBinding: racePreview.preview_binding })))).finally(() => {
      created.unsubscribe(onCreate);
      caller.disable();
    });
    raceRequests = undefined;
    // A client can settle before its HTTP handler finishes. Join only requests
    // that reached this fixture before reading responses or the database.
    const responsesAtClientSettlement = observations.length - beforeRace;
    await Promise.all(received.handlers);
    const responses = observations.slice(beforeRace);
    const expectedSave = { ...firstWire, repository_root: raceRoot, expected_snapshot_binding: raceArgs.expectedSnapshotBinding,
      changes: raceArgs.changes, preview_binding: racePreview.preview_binding };
    const matchingSaves = received.bodies.map(body => isDeepStrictEqual(body, expectedSave));
    const packets = db.prepare("SELECT fingerprint FROM vnext_core_records WHERE project_id = ? AND record_kind = 'task_context_packet'")
      .all(raceScope.project_id) as Array<{ fingerprint: string }>;
    const admissions = (db.prepare("SELECT COUNT(*) AS n FROM vnext_local_operator_sessions WHERE project_id = ?")
      .get(raceScope.project_id) as { n: number }).n;
    // Preserve both returns and the durable state even when a later assertion fails.
    console.log(JSON.stringify({ concurrent_initial_creation_observations: {
      contenders: settled.map((row, index) => row.status === "fulfilled" ? {
        posts: posts[index], status: row.value.status ?? row.value.repository_resolution?.status,
        reason: row.value.reason, http_status: row.value.http_status, packet_fingerprint: row.value.packet_fingerprint,
      } : { posts: posts[index], status: "rejected", reason: String(row.reason) }),
      server_arrivals: received.handlers.length, matching_save_bodies: matchingSaves, responses_at_client_settlement: responsesAtClientSettlement,
      route_statuses: responses.map(row => row.status),
      stored_fingerprints: packets.map(row => row.fingerprint), admissions,
    } }));
    const racers = settled.map(row => {
      if (row.status === "rejected") throw row.reason;
      return row.value;
    });
    assert.deepEqual(posts, [1, 1], "one outbound save per contender");
    assert.equal(received.handlers.length, 2, "both saves reached the HTTP fixture");
    assert.equal(responses.length, 2, "both revision routes produced responses");
    assert.deepEqual(matchingSaves, [true, true], "both requests carried the authorized initial save");
    const successful = racers.filter(result => result.status === "saved");
    assert.equal(successful.length, 1);
    assert(racers.every(result => result.status === "saved" || result.reason === "refresh_required" || result.status === "outcome_unknown"));
    assert.deepEqual(packets, [{ fingerprint: successful[0].packet_fingerprint }], "the acknowledged first packet is the only persisted packet");
    assert.equal(admissions, 1);
    // SQLite contention may be outcome_unknown; reconcile with explicit readback.
    const raceReadback = await call("augnes_resume_repository", { repositoryRoot: raceRoot });
    assert.equal(raceReadback.continuity.current_work.lineage_kind, "initial_user_defined");
    assert.equal(inspectPreExecutionProjectWorkRevisionChainV01(db, raceScope).packets.length, 1);
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    console.log(JSON.stringify({ concurrent_initial_creation: racers.map(result => ({ status: result.status, reason: result.reason })), unique_genesis: true,
      changed_runtime_authentication_role_recovery_and_root_refused: true, unrelated_selection_independent: true, explicit_resume_reconciled: true }));
    // #1212: ordinary tools in separate protocol processes, not copied context
    // or direct database writes. Discovery uses the supported runtime-dir hint.
    const unicodeRoot = path.join(temporaryRoot, "연결-복구-🧭"); mkdirSync(unicodeRoot);
    const unicodeProject = getOrCreateCanonicalProjectForLocalRootV01(db, { workspace_id: scope.workspace_id,
      local_root: normalizeLocalProjectRootRefV01(unicodeRoot, { base_path: temporaryRoot }), display_name: "한국어 연결 복구 🧭" }).project;
    const unicodeScope = { workspace_id: scope.workspace_id, project_id: unicodeProject.project_id };
    select(unicodeProject.project_id);
    loseRevisionResponse = true;
    const writesBefore = observations.filter(row => row.action === "save").length;
    const writer = await runConnectionRoundtripChild("write", unicodeRoot, runtimeRoot);
    assert.equal(writer.save.structuredContent.status, "outcome_unknown");
    assert.match(writer.save.content[0].text, /may have committed[\s\S]*Resume[\s\S]*read/);
    assert.equal(observations.filter(row => row.action === "save").length, writesBefore + 2, "one initial save and one revision; no replacement write");
    // Reopen while an unrelated project is selected. The reader receives only
    // the registered folder, never the prior packet, project ID, text or binding.
    select(consumerScope.project_id);
    const freshUnicode = await runConnectionRoundtripChild("read", unicodeRoot, runtimeRoot);
    assert.equal(freshUnicode.project.status, "resolved_exact");
    assert.equal(freshUnicode.project.display_name, "한국어 연결 복구 🧭");
    assert.equal(freshUnicode.continuity.current_work.goal, "한국어 작업 — café / e\u0301 / 🧭");
    assert.equal(freshUnicode.continuity.managed_execution.stage, "no_run");
    assert.equal(freshUnicode.sources.structuredContent.status, "available");
    assert.equal(freshUnicode.sources.structuredContent.sources[0].excerpt_text, "첫 줄: 한글 🧭\n둘째 줄: e\u0301 ≠ é\n탭\t과  두 칸 — 원문 보존.");
    const unicodeChain = inspectPreExecutionProjectWorkRevisionChainV01(db, unicodeScope);
    assert.equal(unicodeChain.revision_count, 1);
    assert.equal(unicodeChain.packets[0].integrity.fingerprint, writer.first_packet);
    assert.equal(freshUnicode.sources.structuredContent.packet_fingerprint, unicodeChain.tip_packet.integrity.fingerprint);
    const preserved = db.serialize();
    const cancelled = await runConnectionRoundtripChild("cancel-preview", unicodeRoot, runtimeRoot);
    assert.equal(cancelled.cancelled, true); assert.deepEqual(db.serialize(), preserved);
    // Rotate only the synthetic route-side credential. Discovery remains valid;
    // the real authenticated reader refuses this now-stale channel.
    process.env.AUGNES_COMPANION_PROXY_TOKEN = "rotated-disposable-channel";
    try {
      const denied = await runConnectionRoundtripChild("read", unicodeRoot, runtimeRoot);
      assert.equal(denied.refused.isError, true);
      assert.equal(denied.refused.structuredContent.repository_resolution.message, "companion_channel_refused");
      assert.match(denied.refused.content[0].text, /Companion channel[\s\S]*lifecycle status/);
      assert.equal(denied.refused.structuredContent.continuity, null);
    } finally { process.env.AUGNES_COMPANION_PROXY_TOKEN = token; }
    assert.deepEqual(db.serialize(), preserved);
    const recoveredUnicode = await runConnectionRoundtripChild("read", unicodeRoot, runtimeRoot);
    assert.deepEqual(recoveredUnicode.project, freshUnicode.project);
    assert.equal(recoveredUnicode.continuity.snapshot.binding, freshUnicode.continuity.snapshot.binding);
    assert.deepEqual(recoveredUnicode.sources.structuredContent, freshUnicode.sources.structuredContent);
    assert.deepEqual(db.serialize(), preserved);
    assert.equal(observations.filter(row => row.action === "save").length, writesBefore + 2);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM autonomy_runs").get() as { n: number }).n, 0);
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    console.log(JSON.stringify({ ordinary_connection_roundtrip: "pass", protocol_processes: 5,
      fixture: "synthetic discovery health/manifest and channel; production proxy/HTTP/routes/writers/readers",
      normal_runtime_directory_discovery: true, korean_unicode_exact: true, revision_count: 1,
      packet_fingerprint: unicodeChain.tip_packet.integrity.fingerprint, uncertain_save_reconciled_without_replacement: true,
      channel_refusal_and_explicit_recovery: true, cancelled_preview_no_write: true,
      unrelated_project_selection_preserved: true, managed_runs: 0, actual_codex_conversation: "NOT_RUN" }));
    await assertCompanionDisruptionRecovery({ db, databasePath, root, runtimeRoot, scope, identity, call,
      saveCount: () => observations.filter(row => row.action === "save").length,
      loseNextSaveResponse: () => { loseRevisionResponse = true; } });
    return { databasePath, root, scope, operator_id: COMPANION_WORK_OPERATOR_ID_V01, selected, goal: initial.task.goal };
  } finally {
    try {
      server.closeAllConnections();
      if (server.listening) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    } finally { db.close(); process.env = environment; }
  }
}
