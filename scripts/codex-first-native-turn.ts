import { randomUUID } from "node:crypto";
import { createCodexAppServerAdapterV01 } from "../lib/vnext/native-host/codex-app-server-adapter";
import {
  isFirstNativeCanaryV01, type CodexCandidateCanaryBindingV01,
} from "../lib/vnext/native-host/codex-rolling-stable-candidate";
import {
  fingerprintNativeHostPhysicalRootIdentityV01, inspectNativeHostPhysicalRootIdentitySynchronouslyV01,
} from "../lib/vnext/native-host/project-root-identity";
import { buildTaskContextPacketV01, validateTaskContextPacketV01 } from "../lib/vnext/task-context-packet";
import type { NativeHostRequestV01 } from "../types/vnext/native-host-adapter";

// In-memory envelope only. The candidate adapter sends its own fixed prompt.
function firstRequest(binding: CodexCandidateCanaryBindingV01): NativeHostRequestV01 {
  const now = new Date().toISOString();
  const run = randomUUID();
  const ref = (ref_type: string, external_id = `canary:${run}:${ref_type}`) => ({
    ref_version: "external_ref.v0.1" as const, ref_type, external_id,
    observed_at: now, trust_class: "direct_local_observation" as const,
  });
  const source = ref("codex_rolling_receipt", binding.receipt_fingerprint);
  const work = ref("work");
  const packet = buildTaskContextPacketV01({
    workspace_id: "canary", project_id: "codex-first-native", work_ref: work, generated_at: now,
    task: { goal: "Check one fixed reply.", success_criteria: ["Return the exact marker."],
      non_goals: ["No project work or tools."] },
    selected_context: [],
    gaps: ["current_projection", "selected_context"].map(field => ({
      code: "missing_" + field, summary: "No project data in this check.", severity: "low",
      missing_fields: [field], source_refs: [], external_refs: [],
    })),
    constraints: { required_checks: [], forbidden_actions: ["external_state_mutation"], data_classification: "local_only" },
    return_contract: { return_kind: "bounded_result", required_fields: ["summary"], expected_artifacts: [],
      required_checks: [], return_ref: null, compatibility_only: false },
    source_status: { status: "complete", source_refs: [], external_refs: [source], warnings: [],
      currentness: { status: "fresh", as_of: now, basis: "Prepared candidate binding.", source_ref: source } },
    compatibility: { source_contracts: [binding.kind], legacy_scope_ref: null, source_refs: [source],
      unmapped_fields: [], warnings: [] },
  });
  if (validateTaskContextPacketV01(packet, { evaluated_at: now }).status !== "valid")
    throw new Error("first_canary_packet_invalid");
  const identity = inspectNativeHostPhysicalRootIdentitySynchronouslyV01(binding.execution_root);
  return {
    request_version: "native_host_request.v0.1", request_id: run, run_id: run,
    idempotency_key: binding.receipt_fingerprint, workspace_id: packet.workspace_id, project_id: packet.project_id,
    work_ref: work, task_ref: ref("task"), task_context_packet_ref: ref("task_context_packet", packet.packet_id), packet,
    packet_lineage: { source_transition_receipt_ref: source, packet_source_refs: [source], selected_context_refs: [] },
    mode: "interactive", root_scope: { canonical_root: binding.execution_root, path_flavor: "posix", root_kind: "plain_folder",
      root_fingerprint: fingerprintNativeHostPhysicalRootIdentityV01(identity), physical_root_identity: identity,
      root_scope_ref: ref("project_root_scope"), repository_ref: null, selected_worktree_ref: null },
    requested_capability: "project_scoped_structured_task_round_trip.v0.1",
    allowed_operation_categories: ["return_bounded_structured_result"],
    forbidden_operation_categories: packet.constraints.forbidden_actions,
    packet_capability_grant: null, execution_grant_ref: null, automation_context: null,
    policy: { filesystem: "selected_project_root_only", network: "forbidden", commands: "approval_required",
      model: "native_host_managed", host_egress: "explicit_interactive_start",
      max_changed_files: 0, max_artifacts: 0, max_commands: 0, max_checks: 1,
      timeout_ms: 60_000, stop_settle_timeout_ms: 10_000, stop_conditions: ["timeout", "policy_drift"] },
    result_return: { return_version: "native_host_result_return.v0.1", structured_result_required: true,
      legacy_result_text_allowed: false, raw_output_allowed: false, max_result_bytes: 16 * 1024 },
  };
}

// Expose only a bounded outcome. Missing turn acknowledgement never restores an attempt.
export async function runFirstNativeTurn(binding: CodexCandidateCanaryBindingV01, timeout_ms = 60_000,
  signal: AbortSignal = new AbortController().signal) {
  let turn_started = false;
  let stage = "before_launch";
  const failed = (reason: string, settled: boolean) => ({ completed: false, settled, turn_started, reason });
  try {
    if (!binding || !isFirstNativeCanaryV01(binding)) return failed("invalid_binding", false);
    if (!Number.isInteger(timeout_ms) || timeout_ms < 1 || timeout_ms > 60_000)
      return failed("invalid_timeout", false);
    const deadline = performance.now() + timeout_ms;
    const request = firstRequest(binding);
    const adapter = createCodexAppServerAdapterV01({
      candidate_canary: binding,
      observe({ kind }) {
        if (kind === "spawned") stage = "initialize";
        if (kind === "initialized") stage = "account_policy";
        if (kind === "account_available") stage = "thread_start";
        if (kind === "thread_started") stage = "turn_start";
        if (kind === "turn_started") { turn_started = true; stage = "turn"; }
        if (kind === "terminal_observed") stage = "terminal";
      },
    });
    if (signal.aborted) return failed("cancelled_before_launch", false);
    request.policy.timeout_ms = Math.floor(deadline - performance.now());
    if (request.policy.timeout_ms < 1) return failed("before_launch_timeout", false);
    const invocation = adapter.invoke(request, {
      timeout_ms: request.policy.timeout_ms, stop_settle_timeout_ms: request.policy.stop_settle_timeout_ms,
      cancellation_signal: signal, resume_binding: null,
    });
    const [result, settlement] = await Promise.allSettled([invocation.result, invocation.settled]);
    if (settlement.status !== "fulfilled") return failed("settlement_incomplete", false);
    if (signal.aborted) return failed(stage + "_cancelled", true);
    if (result.status !== "fulfilled") {
      const timeout = result.reason?.code === "codex_rpc_timeout" || performance.now() >= deadline;
      return failed(stage + (timeout ? "_timeout_unconfirmed" : "_unconfirmed"), true);
    }
    const value = result.value;
    if (performance.now() >= deadline) return failed(stage + "_timeout", true);
    if (value.outcome !== "completed")
      return failed(stage + (value.public_stop_reason === "codex_rpc_timeout" || value.outcome === "timed_out"
        ? "_timeout" : "_failed"), true);
    const evidence = value.adapter_extension.bounded_metadata;
    if (evidence.synthetic_fixture === true) return failed("synthetic_result", true);
    if (!turn_started || value.summary !== "AUGNES_CANARY_OK" || evidence.synthetic_fixture !== false ||
        evidence.candidate_evidence_only !== true || evidence.canary_prompt_delivery_initiated !== true ||
        evidence.packet_delivery_initiated !== false || evidence.runtime_qualified !== false ||
        evidence.production_selected !== false || evidence.candidate_receipt_fingerprint !== binding.receipt_fingerprint ||
        typeof evidence.first_native_review_fingerprint !== "string" ||
        !/^sha256:[0-9a-f]{64}$/u.test(evidence.first_native_review_fingerprint))
      return failed("evidence_mismatch", true);
    return { completed: true, settled: true, turn_started, reason: null };
  } catch {
    return failed("invocation_refused", false);
  }
}
