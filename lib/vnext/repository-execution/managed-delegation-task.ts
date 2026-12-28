import type Database from "better-sqlite3";
import { readRepositoryExecutionAttachmentV01, readRepositoryExecutionDecisionRequestV01 } from "@/lib/vnext/persistence/repository-execution-store";
import { canonicalizeProtocolValueV01, createProtocolSha256V01, parseStrictIsoTimestampV01 } from "@/lib/vnext/protocol-primitives";
import { readExpectedDatabaseAdmissionStateV01, repositoryBrowserDecisionGrantFingerprintV01 } from "./repository-execution";
import {
  cancelRepositoryManagedDelegationV01, readConsumedRepositoryManagedDelegationV01,
  RepositoryManagedDelegationErrorV01, startRepositoryManagedDelegationV01,
  type RepositoryManagedDelegationDependenciesV01,
} from "./repository-managed-delegation";
import type { LiveNativeHostRunProjectionV01, LiveNativeHostRunServiceV01 } from "@/lib/vnext/runtime/live-native-host-run-service";
import type { VNextLocalOperatorPilotConfigV01 } from "@/lib/vnext/runtime/local-operator-session";

export type ManagedDelegationTaskBindingV01 = Omit<Parameters<typeof startRepositoryManagedDelegationV01>[1], "config">;
export type ManagedDelegationTaskActionV01 = { kind: "start" } | { kind: "recover" } | { kind: "get" | "cancel" | "update"; taskId: string };

export class ManagedDelegationTaskErrorV01 extends RepositoryManagedDelegationErrorV01 {}

function unavailable(): never {
  throw new ManagedDelegationTaskErrorV01("managed_task_unavailable", 404);
}

// The Companion authenticates the connection. The handle names one previously authorized
// operation in that operator's scope. It carries no credential and has no independent store.
function readTaskAccess(
  db: Database.Database, config: VNextLocalOperatorPilotConfigV01, binding: ManagedDelegationTaskBindingV01,
  action: ManagedDelegationTaskActionV01, now: string,
) {
  if (typeof config.operator_id !== "string" || !config.operator_id.trim() ||
      config.workspace_id !== binding.workspace_id || config.project_id !== binding.project_id) unavailable();
  const attachment = readRepositoryExecutionAttachmentV01(db, binding.attachment_id);
  const grant = readRepositoryExecutionDecisionRequestV01(db, binding.decision_request_fingerprint);
  if (!attachment || !grant || grant.workspace_id !== config.workspace_id || grant.project_id !== config.project_id ||
      attachment.workspace_id !== config.workspace_id || attachment.project_id !== config.project_id ||
      attachment.binding_fingerprint !== binding.expected_attachment_binding_fingerprint ||
      grant.confirmation_source !== "browser_same_origin_button" || grant.action !== "start_repository_managed_delegation" ||
      !grant.grant_fingerprint || grant.grant_fingerprint !== binding.decision_grant_fingerprint) unavailable();
  if (grant.grant_fingerprint !== repositoryBrowserDecisionGrantFingerprintV01(grant.request_fingerprint, config.operator_id)) {
    if (grant.grant_fingerprint === repositoryBrowserDecisionGrantFingerprintV01(grant.request_fingerprint)) {
      throw new ManagedDelegationTaskErrorV01("managed_task_grant_unattributed", 404);
    }
    unavailable();
  }
  const prepared = attachment.lifecycle === "prepared" && !attachment.consumed_run_id && grant.status === "granted";
  const consumed = attachment.lifecycle === "consumed" && !!attachment.consumed_run_id && grant.status === "consumed";
  // A lost creation reply may leave the requester without a handle.
  // Recovery can only name a consumed grant and never enters the start path.
  if (!consumed && !(prepared && action.kind === "start")) unavailable();

  const taskId = "task-" + createProtocolSha256V01(canonicalizeProtocolValueV01([
    "managed_delegation_task.v1", config.operator_id, binding.workspace_id, binding.project_id,
    binding.attachment_id, binding.expected_attachment_binding_fingerprint, binding.expected_execution_envelope_fingerprint,
    binding.decision_request_fingerprint, binding.decision_grant_fingerprint, attachment.consumed_run_id,
  ])).slice("sha256:".length);
  if (action.kind !== "start" && action.kind !== "recover" && action.taskId !== taskId) unavailable();
  const expiresAt = Math.min(parseStrictIsoTimestampV01(grant.expires_at) ?? NaN,
    parseStrictIsoTimestampV01(attachment.freshness_policy.expires_at) ?? NaN);
  const at = parseStrictIsoTimestampV01(now);
  if (at === null || !Number.isFinite(expiresAt)) unavailable();
  if (at >= expiresAt) throw new ManagedDelegationTaskErrorV01("managed_task_expired", 410);
  const current = readExpectedDatabaseAdmissionStateV01(db, { workspace_id: binding.workspace_id,
    project_id: binding.project_id, node_scope_fingerprint: attachment.node_scope_fingerprint });
  if (current.root_binding_fingerprint !== attachment.root_binding_fingerprint ||
      current.current_work_fingerprint !== attachment.current_work_fingerprint ||
      current.task_context_packet_fingerprint !== attachment.task_context_packet_fingerprint ||
      current.task_context_packet_id !== attachment.task_context_packet_id) unavailable();
  return { attachment, grant, taskId, expiresAt };
}

function taskStatus(projection: LiveNativeHostRunProjectionV01) {
  const runStatus = projection.status;
  if (runStatus === "cancelled") return { status: "cancelled" as const, statusMessage: "Augnes recorded the run as cancelled." };
  if (runStatus === "completed" || runStatus === "blocked" || runStatus === "failed" || runStatus === "timed_out") {
    const text = `Augnes recorded the repository run as ${runStatus}.`;
    return { status: "completed" as const, result: { resultType: "complete" as const, isError: runStatus !== "completed", content: [{ type: "text" as const, text }],
      structuredContent: { run_status: runStatus, receipt_available: projection.receipt !== null,
        effect_verification: "not_checked", requester_adoption: "not_checked" } } };
  }
  if (runStatus === "idle") unavailable();
  const messages = {
    queued: "The granted run is queued.", starting: "The granted run is starting.", running: "The granted run is running.",
    cancelling: "Cancellation has been requested. The run has not reported its terminal outcome.",
    paused: "The run is paused. Reconcile the original run in Augnes.",
    waiting_for_approval: "The run awaits a decision through its Augnes approval control.",
  };
  return { status: "working" as const, pollIntervalMs: 1000, statusMessage: messages[runStatus] };
}

// Concurrent Companion requests have separate database handles. While a claim
// yields under the SQLite write lock, a second synchronous writer could block
// the first one from finishing. Share the wait only within this service. The
// transaction still owns admission across processes, and every caller reads
// its own authorized projection after the wait.
const pendingStarts = new WeakMap<LiveNativeHostRunServiceV01, Map<string, Promise<unknown>>>();

export async function invokeManagedDelegationTaskV01(
  db: Database.Database, config: VNextLocalOperatorPilotConfigV01, binding: ManagedDelegationTaskBindingV01,
  action: ManagedDelegationTaskActionV01, service: LiveNativeHostRunServiceV01, dependencies: RepositoryManagedDelegationDependenciesV01 = {},
) {
  const now = dependencies.now ?? (() => new Date().toISOString());
  const input = { ...binding, config };
  const readAccess = () => readTaskAccess(db, config, binding, action, now());
  let access = readAccess();
  if (action.kind === "start" && access.attachment.lifecycle === "prepared") {
    // Before consumption the key binds operator, work and exact grant, with
    // no run ID. Never return that provisional ID or the first caller's result.
    const key = access.taskId;
    let pending = pendingStarts.get(service);
    if (!pending) {
      pending = new Map();
      pendingStarts.set(service, pending);
    }
    const existing = pending.get(key);
    if (existing) await existing;
    else {
      const claim = startRepositoryManagedDelegationV01(db, input, service, dependencies);
      pending.set(key, claim);
      try { await claim; }
      finally { pending.delete(key); }
    }
    access = readAccess();
  }
  const readRun = () => readConsumedRepositoryManagedDelegationV01(db, input, access.attachment, service);
  let run = readRun();
  if (action.kind === "cancel") {
    const cancellation = await cancelRepositoryManagedDelegationV01(db, {
      config, attachment_id: binding.attachment_id, expected_attachment_binding_fingerprint: binding.expected_attachment_binding_fingerprint,
      run_id: run.run_id, control_revision: run.projection.control_revision,
    }, service);
    if (cancellation.status === "reconciliation_required") throw new ManagedDelegationTaskErrorV01("managed_task_cancellation_unconfirmed", 409);
    access = readAccess();
    run = readRun();
  }
  // This profile never issues inputRequests. tasks/update therefore acknowledges an authorized
  // observation and cannot answer an approval request or change the run's original budget.
  const createdAt = access.grant.consumed_at;
  const updatedAt = db.prepare("SELECT updated_at FROM autonomy_runs WHERE run_id = ?").pluck().get(run.run_id);
  const created = parseStrictIsoTimestampV01(createdAt), updated = parseStrictIsoTimestampV01(updatedAt);
  if (!createdAt || created === null || updated === null || access.expiresAt <= created) unavailable();
  return { taskId: access.taskId, createdAt, lastUpdatedAt: new Date(Math.max(created, updated)).toISOString(),
    ttlMs: access.expiresAt - created, ...taskStatus(run.projection) };
}
