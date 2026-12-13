// Exercise the real Apps MCP server and Companion handler without starting a worker or opening a port.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { handleMessageV01 } from "../plugins/augnes-operator/mcp/companion-proxy.mjs";
import { REPOSITORY_RUN_RESUME_ELIGIBILITY_AUTHORITY_V01 } from "../types/vnext/repository-run-resume.ts";
import { POST as execute } from "../app/api/augnes/repository-execution/route.ts";
import { repositoryExecutionTypedRefusalResponseV01 } from "../app/api/augnes/repository-execution/handlers.ts";
import { RepositoryManagedDelegationErrorV01, RepositoryManagedStartExpiryV01 } from "../lib/vnext/repository-execution/repository-managed-delegation.ts";
import { RepositoryManagedResumeErrorV01, RepositoryManagedResumeExpiryV01 } from "../lib/vnext/repository-execution/repository-managed-resume.ts";

const requireApp = createRequire(new URL("../apps/augnes_apps/package.json", import.meta.url));
const { Client } = requireApp("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = requireApp("@modelcontextprotocol/sdk/inMemory.js");

const next = {
  resume_ready: "request_explicit_resume", active_owned: "view_progress", terminal: "review_result",
  approval_pending: "review_approval", reconciliation_required: "review_uncertain_operation",
  stale: "restore_checkpoint_state", unsupported: "restore_resume_support", unavailable: "restore_continuity",
};
const fingerprint = digit => "sha256:" + digit.repeat(64);
const subject = {
  workspaceId: "workspace:test", projectId: "project:test", attachmentId: fingerprint("1"),
  expectedAttachmentBindingFingerprint: fingerprint("2"),
};
const decision = { decisionRequestFingerprint: fingerprint("3"), decisionGrantFingerprint: fingerprint("4") };
const mutations = [
  ["start", "augnes_start_repository_delegation", { ...subject, ...decision, expectedExecutionEnvelopeFingerprint: fingerprint("5") }],
  ["resume_run", "augnes_resume_repository_delegation", { ...subject, ...decision, runId: "run:test",
    expectedStateFingerprint: fingerprint("6"), expectedControllerGeneration: 2, expectedRunControlRevision: 0 }],
  ["cancel_run", "augnes_cancel_repository_delegation", { ...subject, runId: "run:test", controlRevision: 0 }],
];

function admittedRun(action) {
  const scope = {
    ordinary_text: "The managed run exists.", attachment_id: subject.attachmentId, run_id: "run:test",
    projection: {
      service_version: "live_native_host_run_service.v0.1", status: action === "cancel_run" ? "cancelled" : "failed",
      run_ref: "run:test", mode: "repository_attachment", control_revision: 1,
      reconciliation_required: false, public_reason: null, pending_approval: null, receipt: null,
      capability: { status: "not_checked", adapter_version: null, capability_version: null, cli_version: null, public_reason: null },
      packet_copy_actions: 0, handoff_paste_actions: 0, result_paste_actions: 0, internal_id_entry_actions: 0,
      semantic_authority_granted: false,
    },
  };
  const flags = { semantic_authority_granted: false, transition_created: false, work_closed: false };
  if (action === "cancel_run") return { ...scope, status: "cancelled", ...flags, decision_created: false };
  const authority = { ...flags, worker_started: false, arbitrary_network_access_granted: false,
    github_authority_granted: false, release_authority_granted: false, accepted_state_mutated: false };
  if (action === "resume_run") return {
    ...scope, resume_version: "repository_managed_resume.v0.1", controller_generation: 2, status: "blocked",
    authority: { ...authority, decision_request_created: false, decision_grant_consumed: true,
      resume_attempt_created: true, controller_generation_created: true, provider_resume_may_occur: false,
      provider_thread_start_allowed: false, new_run_or_attachment_allowed: false, approval_decided: false, review_decision_created: false },
  };
  return {
    ...scope, start_version: "repository_managed_delegation_start.v0.1", status: "blocked",
    attachment_binding_fingerprint: subject.expectedAttachmentBindingFingerprint, execution_envelope_fingerprint: fingerprint("5"),
    authority: { ...authority, attachment_consumed: true, managed_run_created: true, project_files_may_be_written: false,
      project_commands_may_be_executed: false, provider_egress_may_occur: false, decision_created: false },
  };
}

export async function assertRepositoryBridgeOutcomes(root, repositoryRoot, adapter, routeResponse) {
  const { createMcpAppServer } = await import("../apps/augnes_apps/src/server.ts");
  const { config } = await import("../apps/augnes_apps/src/lib/config.ts");
  const previousMode = config.coreMode;
  const previousFetch = globalThis.fetch;
  const originalEnvironment = { ...process.env };
  const base = await routeResponse.clone().json();
  const identity = {
    schema_version: 2, contract: "augnes-local-runtime-supervisor-v1", generation_version: 1,
    generation_id: process.env.AUGNES_RUNTIME_GENERATION_ID, instance_id: process.env.AUGNES_RUNTIME_INSTANCE_ID,
    repository_fingerprint: process.env.AUGNES_RUNTIME_REPOSITORY_FINGERPRINT,
  };
  const headers = {
    "x-augnes-repository-execution": "repository-execution-attachment-v0.1",
    "x-augnes-runtime-instance": identity.instance_id, "x-augnes-runtime-generation": identity.generation_id,
    "x-augnes-runtime-repository": identity.repository_fingerprint,
  };
  const runtime = { runtime_instance_id: identity.instance_id, runtime_generation_id: identity.generation_id,
    runtime_repository_fingerprint: identity.repository_fingerprint };
  const manifest = path.join(root, "runtime.json");
  writeFileSync(manifest, JSON.stringify({ ...identity, lifecycle_state: "ready", supervisor_pid: process.pid,
    ui_port: 3000, bridge_port: 8787, effective_url: "http://127.0.0.1:3000",
    children: ["ui", "bridge"].map((role, i) => ({ role, pid: process.pid, port: i ? 8787 : 3000, state: "ready" })) }));
  writeFileSync(path.join(root, "companion-access.json"), JSON.stringify({ ...identity,
    access_version: "augnes-companion-proxy-access.v0.1", proxy_token: process.env.AUGNES_COMPANION_PROXY_TOKEN }), { mode: 0o600 });
  const client = new Client({ name: "repository-bridge-check", version: "1" });
  try {
    config.coreMode = "http";
    Object.assign(process.env, {
      AUGNES_COMPANION_TEST_MODE: "1", AUGNES_COMPANION_RUNTIME_MANIFEST: manifest,
      AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: "workspace:other",
      AUGNES_VNEXT_OPERATOR_PROJECT_ID: subject.projectId, AUGNES_VNEXT_OPERATOR_ID: "operator:test",
    });
    const server = createMcpAppServer(undefined, adapter, { enableAgentBridge: true, toolSurface: "companion_repository_attachment" });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    await client.connect(clientSide);
    let reply, posts = [];
    globalThis.fetch = async (url, init) => {
      const endpoint = new URL(url).pathname;
      if (endpoint === "/api/healthz") return Response.json({ ...runtime, ok: true, service: "augnes-ui", status: "ready", recovery_mode: false });
      if (endpoint === "/healthz") return Response.json({ ...runtime, ok: true, name: "augnes-console", mode: "http", live_core_status: "ready" });
      posts.push(JSON.parse(init.body).action ?? "read");
      return reply(new Request(url, init));
    };
    const callers = [
      (params) => client.callTool(params),
      async (params) => (await handleMessageV01({ jsonrpc: "2.0", id: 4, method: "tools/call", params })).result,
    ];
    const read = { name: "augnes_resume_repository", arguments: { repositoryRoot } };
    for (const call of callers) {
      for (const [status, expected] of Object.entries(next)) {
        for (const kind of [...Object.values(next), "explicit_resume_not_yet_available"]) {
          const label = status === "approval_pending" ? "Review approval" :
            status === "terminal" ? "Start current work" : base.next_meaningful_action.label;
          reply = (request) => {
            assert.equal(request.headers.get("x-augnes-resume-request-binding"), "v0.1");
            return Response.json({ ...base,
              next_meaningful_action: { ...base.next_meaningful_action, label },
              ...(status === "resume_ready" ? { resume_request_binding: fingerprint("a") } : {}),
              resume_eligibility: {
            projection_version: "repository_run_resume_eligibility.v0.1", generated_at: base.generated_at, status,
            run_state: ["active_owned", "approval_pending"].includes(status) ? "active" : status === "terminal" ? "terminal" :
              status === "unavailable" ? "not_available" : "paused_or_disconnected",
            summary: "Run status", last_confirmed_operation: null, pending_approval: null, gaps: [],
            next_action: { kind, label: "Read", reason: "Check", executes: false },
            authority: REPOSITORY_RUN_RESUME_ELIGIBILITY_AUTHORITY_V01,
          } }, { headers: routeResponse.headers });
          };
          const result = await call(read);
          if (kind === expected) {
            assert.equal(result.structuredContent?.resume_eligibility?.next_action?.kind, kind);
            assert.deepEqual(result.structuredContent.authority, base.authority);
            assert.deepEqual(result.structuredContent.continuity.authority, base.continuity.authority);
            assert.deepEqual(result.structuredContent.resume_eligibility.authority, REPOSITORY_RUN_RESUME_ELIGIBILITY_AUTHORITY_V01);
            assert.ok(result.content[0].text.includes(label));
            if (status === "resume_ready") assert.equal(result.structuredContent.resume_request_binding, fingerprint("a"));
          }
          else assert.equal(result.isError, true, status + " must reject " + kind);
        }
      }
      for (const corrupt of [
        value => { value.authority.calls_provider = true; },
        value => { value.continuity.authority.changes_operator_session = "false"; },
        value => { value.resume_eligibility.authority.calls_provider_or_thread_resume = { session_id: "private-session" }; },
        value => { value.continuity.authority.raw_prompt = "private-prompt"; },
      ]) {
        const invalid = structuredClone(base);
        corrupt(invalid);
        reply = () => Response.json(invalid, { headers: routeResponse.headers });
        const refused = await call(read);
        assert.equal(refused.isError, true);
        assert.doesNotMatch(JSON.stringify(refused), /private-session|private-prompt/u);
      }
      let prepared;
      reply = async request => {
        prepared = await request.json();
        return new Response(null, { status: 503 });
      };
      const prepare = args => call({ name: "augnes_request_repository_resume", arguments: args });
      const byRoot = { repositoryRoot, expectedResumeRequestBinding: fingerprint("a") };
      await prepare(byRoot);
      assert.deepEqual(prepared, { action: "request_resume", repository_root: repositoryRoot,
        expected_resume_request_binding: fingerprint("a") });
      await prepare({ workspaceId: "w", projectId: "p" });
      assert.deepEqual(prepared, { action: "request_resume", workspace_id: "w", project_id: "p" });
      for (const invalid of [{ repositoryRoot }, { ...byRoot, workspaceId: "w" }, { ...byRoot, repositoryRoot: "relative" }]) {
        posts = [];
        await prepare(invalid);
        assert.deepEqual(posts, []);
      }
      reply = () => { throw new Error("synthetic transport detail"); };
      const failedRead = await call(read);
      assert.equal(failedRead.structuredContent.repository_resolution.status, "companion_unavailable");
      assert.equal(failedRead.structuredContent.status, undefined);
      for (const [action, name, args] of mutations) {
        // Reject locally without ever dispatching a mutation.
        config.coreMode = "mock";
        process.env.AUGNES_COMPANION_RUNTIME_MANIFEST = path.join(root, "missing.json");
        posts = [];
        const offline = await call({ name, arguments: args });
        assert.deepEqual(posts, []);
        assert.equal(offline.structuredContent.status, "failed");
        assert.equal(offline.structuredContent.reason, "request_not_sent");
        config.coreMode = "http";
        process.env.AUGNES_COMPANION_RUNTIME_MANIFEST = manifest;
        const invoke = async () => {
          posts = [];
          const result = await call({ name, arguments: args });
          assert.deepEqual(posts, [action]);
          return result;
        };
        const known = admittedRun(action);
        reply = () => Response.json(known, { headers });
        const admitted = await invoke();
        assert.equal(admitted.structuredContent.status, known.status);
        assert.equal(admitted.structuredContent.refusal_version, undefined);
        assert.equal(admitted.structuredContent.projection.status, known.projection.status);
        assert.deepEqual(admitted.structuredContent.authority, known.authority);
        if (action === "resume_run") {
          const authority = Object.fromEntries(Object.keys(known.authority).map(key => [key, false]));
          reply = () => Response.json({ ...known, projection: null, authority }, { headers });
          assert.equal((await invoke()).structuredContent.status, "blocked");
        }
        const platformRefusal = () => repositoryExecutionTypedRefusalResponseV01("start",
          new RepositoryManagedDelegationErrorV01("repository_managed_delegation_platform_unsupported", 422));
        const approvalExpired = "repository_execution_decision_expired";
        const attachmentExpired = "repository_delegation_attachment_expired";
        if (action === "start") {
          reply = platformRefusal;
          assert.equal((await invoke()).structuredContent.reason, "repository_managed_delegation_platform_unsupported");
        }
        const resume = action === "resume_run";
        const expiryError = (code = approvalExpired) =>
          resume ? new RepositoryManagedResumeExpiryV01() : new RepositoryManagedStartExpiryV01(code);
        const expiryHeader = resume ? "x-augnes-resume-run-request-binding" : "x-augnes-start-request-binding";
        const otherHeader = resume ? "x-augnes-start-request-binding" : "x-augnes-resume-run-request-binding";
        const expiryRefusal = async (request, code = approvalExpired) => repositoryExecutionTypedRefusalResponseV01(
          action, expiryError(code), await request.text(),
        );
        if (action !== "cancel_run") {
          for (const code of resume ? [approvalExpired] : [approvalExpired, attachmentExpired]) {
            // A generic conflict with the same code cannot attest to a rollback.
            const conflict = resume ? new RepositoryManagedResumeErrorV01(code) : new RepositoryManagedDelegationErrorV01(code);
            assert.equal(repositoryExecutionTypedRefusalResponseV01(
              action, conflict, JSON.stringify(args),
            ), null);
            const expiry = expiryError(code);
            assert.equal(repositoryExecutionTypedRefusalResponseV01(resume ? "start" : "resume_run", expiry, JSON.stringify(args)), null);
            assert.equal(repositoryExecutionTypedRefusalResponseV01(action, expiry), null);
            reply = async request => {
              const text = await request.text();
              const response = repositoryExecutionTypedRefusalResponseV01(action, expiry, text);
              assert.equal(response.headers.get(expiryHeader), createHash("sha256").update(code + "\n" + text).digest("hex"));
              assert.equal(response.headers.has(otherHeader), false);
              return response;
            };
            const result = await invoke();
            assert.equal(result.structuredContent.status, "blocked");
            assert.equal(result.structuredContent.refusal_version, "repository_execution_proxy_refusal.v0.1");
            assert.equal(result.structuredContent.action, action);
            assert.equal(result.structuredContent.reason, code);
            assert.equal(result.structuredContent.companion.status, "live");
            assert.ok(Object.values(result.structuredContent.authority).every(value => value === false));
            assert.equal(JSON.stringify(result).includes(args.decisionGrantFingerprint), false);
          }
        }
        for (reply of [
          // The simulated server can have admitted the request before the response is lost.
          () => { throw new Error("synthetic transport detail"); },
          // Neither another action's proof nor a partial or contradictory proof is enough.
          ...(action === "start" ? [] : [async request => repositoryExecutionTypedRefusalResponseV01(
            "start", new RepositoryManagedStartExpiryV01(approvalExpired), await request.text(),
          )]),
          ...(resume ? [] : [async request => repositoryExecutionTypedRefusalResponseV01(
            "resume_run", new RepositoryManagedResumeExpiryV01(), await request.text(),
          )]),
          ...(resume ? [async request => {
            // Even a matching digest cannot make an attachment expiry a Resume refusal.
            const response = repositoryExecutionTypedRefusalResponseV01(
              "start", new RepositoryManagedStartExpiryV01(attachmentExpired), await request.text(),
            );
            response.headers.set(expiryHeader, response.headers.get(otherHeader));
            response.headers.delete(otherHeader);
            return response;
          }] : []),
          ...(action === "cancel_run" ? [] : [
            async request => {
              const response = await expiryRefusal(request);
              response.headers.delete(expiryHeader);
              return response;
            },
            async request => {
              const response = await expiryRefusal(request);
              response.headers.set(otherHeader, response.headers.get(expiryHeader));
              return response;
            },
            async request => {
              const response = await expiryRefusal(request, resume ? approvalExpired : attachmentExpired);
              response.headers.set("x-augnes-runtime-generation", "foreign");
              return response;
            },
            async request => repositoryExecutionTypedRefusalResponseV01(
              action, expiryError(resume ? approvalExpired : attachmentExpired),
              (await request.text()).replace(args.decisionRequestFingerprint, fingerprint("a")),
            ),
            async request => repositoryExecutionTypedRefusalResponseV01(
              action, expiryError(), (await request.text()).replace(args.attachmentId, fingerprint("a")),
            ),
            ...[
              body => { body.error.code = attachmentExpired; },
              body => { body.error.code = resume ? "repository_managed_resume_workspace_scope_mismatch" : "repository_delegation_workspace_scope_mismatch"; },
              body => { body.error.status = 422; },
              body => { body.authority.managed_run_created = true; },
            ].map(corrupt => async request => {
              const response = await expiryRefusal(request);
              const body = await response.json();
              corrupt(body);
              return Response.json(body, { status: body.error.status, headers: response.headers });
            }),
          ]),
          () => new Response("{", { headers }),
          () => Response.json({ error: "synthetic transport detail" }, { status: 503, headers }),
          () => Response.json({ status: "validated", attachment: null }, { headers }),
          () => Response.json({ ...known, attachment_id: "attachment:other" }, { headers }),
          () => Response.json({ ...known, projection: {} }, { headers }),
          () => Response.json({ ...known, projection: null }, { headers }),
          () => Response.json({ ...known, projection: { ...known.projection, run_ref: "run:other" } }, { headers }),
          ...(action === "start" ? [] : [platformRefusal, () => Response.json({ ...known, run_id: "run:other" }, { headers })]),
          ...(action === "resume_run" ? [() => Response.json({ ...known, controller_generation: 3 }, { headers })] : []),
          async (request) => Response.json(await (await execute(request)).json(), { status: 422, headers }),
          async (request) => {
            const body = await (await execute(request)).json();
            body.error.code = "synthetic transport detail";
            return Response.json(body, { status: 409, headers });
          },
          async (request) => { const response = await execute(request); response.headers.set("x-augnes-runtime-instance", "foreign"); return response; },
          async (request) => {
            const body = await (await execute(request)).json();
            body.authority.provider_called = true;
            return Response.json(body, { status: 409, headers });
          },
        ]) {
          const result = await invoke();
          assert.equal(result.isError, true);
          assert.equal(result.structuredContent.status, "outcome_unknown");
          assert.equal(result.structuredContent.action, action);
          assert.equal(result.structuredContent.next_meaningful_action.executes, false);
          assert.match(result.content[0].text, /augnes_resume_repository/u);
          assert.doesNotMatch(JSON.stringify(result), /transport detail|repository_execution_proxy_refusal/u);
          assert.equal(JSON.stringify(result).includes(decision.decisionGrantFingerprint), false);
        }
        // The real route verifies the workspace before consulting a worker.
        reply = execute;
        const blocked = await invoke();
        assert.equal(blocked.structuredContent.status, "blocked");
        assert.equal(blocked.structuredContent.refusal_version, "repository_execution_proxy_refusal.v0.1");
        assert.equal(blocked.structuredContent.action, action);
        assert.equal(blocked.structuredContent.companion.status, "live");
        assert.ok(Object.values(blocked.structuredContent.authority).every(value => value === false));
        if (action !== "start") {
          // An invalid resume input or missing cancellation attachment is rejected before any service effect.
          process.env.AUGNES_VNEXT_OPERATOR_WORKSPACE_ID = subject.workspaceId;
          reply = async request => {
            const body = await request.json();
            if (action === "resume_run") body.expected_controller_generation = 1;
            return execute(new Request(request.url, { method: "POST", headers: request.headers, body: JSON.stringify(body) }));
          };
          const refused = await invoke();
          assert.equal(refused.structuredContent.reason, action === "resume_run"
            ? "repository_managed_resume_input_invalid" : "repository_delegation_cancel_binding_mismatch");
          process.env.AUGNES_VNEXT_OPERATOR_WORKSPACE_ID = "workspace:other";
        }
      }
    }
  } finally {
    await client.close();
    config.coreMode = previousMode;
    process.env = originalEnvironment;
    globalThis.fetch = previousFetch;
  }
}
