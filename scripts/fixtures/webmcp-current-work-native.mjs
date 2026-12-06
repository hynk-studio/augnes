// Bundle this entry for a disposable loopback page with native WebMCP enabled.
// It runs the real adapter against synthetic read responses, without an account.
import { currentWorkWebMcpBindingKey, registerCurrentWorkWebMcp } from "../../lib/vnext/adapters/webmcp-current-work";

export async function observeCurrentWorkProfile({ stringInput = false } = {}) {
  const context = document.modelContext;
  if (!context?.getTools || !context.executeTool) throw new Error("native_webmcp_unavailable");
  const scope = { workspace_id: "workspace:profile", project_id: "project:profile" };
  const initialization = {
    ...scope, initialization_version: "project_work_initialization.v0.1", projection_only: true,
    semantic_authority_granted: false, execution_authority_granted: false,
    project_work_binding: "sha256:" + "a".repeat(64), state: "defined_initial_work", reason: "current_initial_packet",
    current_packet: { lineage_kind: "initial_user_defined", packet_id: "packet:profile",
      packet_fingerprint: "sha256:" + "b".repeat(64), generated_at: "2026-12-01T00:00:00.000Z" },
    current_work: { goal: "Read fixture work.", success_criteria: ["Read."], non_goals: [] },
  };
  const key = currentWorkWebMcpBindingKey(initialization);
  let scenario, reads = 0;
  async function read() {
    reads++;
    if (scenario === "authentication_required") return new Response(null, { status: 401 });
    if (scenario === "current_work_read_refused") return new Response(null, { status: 500 });
    const init = structuredClone(initialization);
    if (scenario === "refresh_current_work_required") init.current_packet.packet_id = "packet:replaced";
    if (scenario === "current_work_unavailable") Object.assign(init, { state: "not_defined", current_packet: null, current_work: null });
    return Response.json({ ok: scenario !== "current_work_response_invalid", status: "project_continuity",
      route_version: "vnext_operator_project_continuity_route.v0.1", projection_is_read_only: true,
      semantic_authority_granted: false, project: scope, work_initialization: init });
  }
  function register() {
    const settled = Promise.withResolvers(), states = [];
    const timeout = setTimeout(() => settled.reject(new Error("native_registration_timeout")), 5000);
    const dispose = registerCurrentWorkWebMcp(context, key, read, state => {
      states.push(state);
      if (state !== "registering") {
        clearTimeout(timeout);
        settled.resolve(state);
      }
    });
    return { settled: settled.promise, states, dispose };
  }
  const registration = register(), results = [];
  let readsBefore, outputSchema, duplicateStates;
  const name = "augnes_get_current_work_context";
  try {
    if (await registration.settled !== "registered") throw new Error("registration_failed");
    const tool = (await context.getTools()).find(tool => tool.name === name);
    if (!tool) throw new Error("native_tool_missing");
    readsBefore = reads;
    outputSchema = tool.outputSchema ?? null;
    for (const expected of ["current_work_context", "refresh_current_work_required", "authentication_required",
      "current_work_unavailable", "current_work_response_invalid", "current_work_read_refused"]) {
      scenario = expected;
      const wire = await context.executeTool(tool, stringInput ? "{}" : {}, { signal: AbortSignal.timeout(5000) });
      if (typeof wire !== "string") throw new Error("unexpected_native_encoding");
      const value = JSON.parse(wire);
      if (value.status !== expected) throw new Error("unexpected_native_result");
      results.push(value);
    }
    const duplicate = register();
    try {
      if (await duplicate.settled !== "failed") throw new Error("duplicate_registration_accepted");
      duplicateStates = [...duplicate.states];
    } finally { duplicate.dispose(); }
  } finally { registration.dispose(); }
  if ((await context.getTools()).some(tool => tool.name === name)) throw new Error("tool_survived_disposal");
  return { browser: navigator.userAgent, outputSchema, waitForToolsUntil: typeof context.waitForToolsUntil === "function",
    states: registration.states, duplicateStates, readsBefore, reads, results };
}
