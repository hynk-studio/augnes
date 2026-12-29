import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { AutonomyRunSummary } from "@/types/autonomy-runner-execution";
import type { RunReceiptV01 } from "@/types/vnext/run-receipt";
import { validateRunReceiptV01 } from "../run-receipt";
import type {
  NativeHostAdapterV01, NativeHostInteractiveRuntimeV01, NativeHostResumeBindingV01,
} from "@/types/vnext/native-host-adapter";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../protocol-primitives";
import { LiveNativeHostRunServiceErrorV01 } from "./live-native-host-run-error";

// Local execution evidence only. Never project process identifiers through HTTP.
export interface InteractiveOwnerV01 {
  runtime?: NativeHostInteractiveRuntimeV01;
  invocation: string;
  controller_generation: number;
  runtime_instance_fingerprint: string;
  runtime_generation_fingerprint: string;
  group: number | null;
  scope: string | null;
}

function groupState(group: number): "present" | "absent" | "unknown" {
  if (!Number.isSafeInteger(group) || group < 2 || group > 0x7fff_ffff ||
      (process.platform !== "linux" && process.platform !== "darwin")) return "unknown";
  try {
    // Signal zero probes the entire original group, including surviving children.
    process.kill(-group, 0);
    return "present";
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH" ? "absent" : "unknown";
  }
}

function localScope(database: string): string | null {
  try {
    const db = statSync(database, { bigint: true });
    if (!db.isFile() || !db.ino) return null;
    const namespace = process.platform === "linux"
      ? statSync("/proc/self/ns/pid", { bigint: true }).ino.toString() : null;
    return createProtocolSha256V01(canonicalizeProtocolValueV01({
      platform: process.platform, host: hostname(), namespace,
      device: db.dev.toString(), inode: db.ino.toString(),
    }));
  } catch {
    return null;
  }
}

function ownedGroup(): number | null {
  if (process.platform !== "darwin" && process.platform !== "linux") return null;
  if (groupState(process.pid) === "present") return process.pid;
  // The supervisor starts runtime-child-launcher in a detached group. Its
  // children inherit the root PID. Verify actual membership independently.
  const root = Number(process.env.AUGNES_RUNTIME_CHILD_ROOT_PID);
  if (!Number.isSafeInteger(root) || root <= 1) return null;
  const observed = spawnSync("/bin/ps", ["-p", String(process.pid), "-o", "pgid="], {
    encoding: "utf8", timeout: 1_000, maxBuffer: 4096,
    env: { LC_ALL: "C", NODE_ENV: process.env.NODE_ENV },
  });
  return observed.status === 0 && observed.stdout?.trim() === String(root) &&
    groupState(root) === "present" ? root : null;
}

export function createInteractiveOwnerV01(
  database: string,
  identity: Pick<InteractiveOwnerV01, "controller_generation" | "runtime_instance_fingerprint" | "runtime_generation_fingerprint">,
  selected?: NativeHostInteractiveRuntimeV01,
): InteractiveOwnerV01 {
  const runtime = selected && snapshotRuntime(selected);
  const group = ownedGroup();
  return { ...identity, ...(runtime ? { runtime } : {}), invocation: randomUUID(), group, scope: group ? localScope(database) : null };
}

function snapshotRuntime(selected: NativeHostInteractiveRuntimeV01) {
  const { version, fingerprint } = selected;
  if (typeof version !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,159}$/u.test(version) ||
      typeof fingerprint !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(fingerprint)) {
    throw new LiveNativeHostRunServiceErrorV01("live_host_runtime_identity_invalid", 409);
  }
  return Object.freeze({ version, fingerprint });
}

// Adapter versions describe the protocol. A different executable can speak
// that protocol without being eligible to adopt a previously admitted turn.
export function assertInteractiveRuntimeV01(
  owner: InteractiveOwnerV01,
  adapter: NativeHostAdapterV01,
) {
  const selected = adapter.interactive_runtime;
  if (owner.runtime?.fingerprint !== selected?.fingerprint ||
      owner.runtime?.version !== selected?.version) {
    throw new LiveNativeHostRunServiceErrorV01("live_host_runtime_selection_changed", 409);
  }
}

function claimFingerprint(runId: string, owner: InteractiveOwnerV01) {
  return createProtocolSha256V01(canonicalizeProtocolValueV01({ runId, owner }));
}

export function interactiveReleaseV01(run: AutonomyRunSummary) {
  const m = run.metadata;
  return createProtocolSha256V01(canonicalizeProtocolValueV01({
    run: run.run_id, owner: m.interactive_owner, revision: m.control_revision,
    packet: m.packet_fingerprint, root: m.root_fingerprint, budget: run.budget_snapshot,
    connection: m.host_connection_ref ?? null, session: m.host_session_ref ?? null,
    thread: m.host_thread_ref ?? null, turn: m.host_turn_ref ?? null,
  }));
}

export function interactiveOwnerMetadataV01(runId: string, owner: InteractiveOwnerV01) {
  return {
    controller_generation: owner.controller_generation,
    runtime_instance_fingerprint: owner.runtime_instance_fingerprint,
    runtime_generation_fingerprint: owner.runtime_generation_fingerprint,
    interactive_owner: owner,
    interactive_owner_fingerprint: claimFingerprint(runId, owner),
    interactive_owner_released: null,
  };
}

type OwnerRecord = Pick<AutonomyRunSummary, "run_id" | "metadata">;

function recordedOwner(run: OwnerRecord): InteractiveOwnerV01 | null {
  const m = run.metadata;
  const owner = m.interactive_owner as InteractiveOwnerV01 | undefined;
  return m.lifecycle_mode === "managed_live" && m.invocation_origin === "interactive" &&
    owner && typeof owner.invocation === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(owner.invocation) &&
    Number.isSafeInteger(owner.controller_generation) && owner.controller_generation > 0 &&
    typeof owner.runtime_instance_fingerprint === "string" && !!owner.runtime_instance_fingerprint &&
    typeof owner.runtime_generation_fingerprint === "string" && !!owner.runtime_generation_fingerprint &&
    m.interactive_owner_fingerprint === claimFingerprint(run.run_id, owner) &&
    owner.controller_generation === m.controller_generation &&
    owner.runtime_instance_fingerprint === m.runtime_instance_fingerprint &&
    owner.runtime_generation_fingerprint === m.runtime_generation_fingerprint ? owner : null;
}

export function recordedInteractiveRuntimeV01(run: OwnerRecord): NativeHostInteractiveRuntimeV01 | undefined {
  try {
    const selected = recordedOwner(run)?.runtime;
    return selected ? snapshotRuntime(selected) : undefined;
  } catch {
    return undefined;
  }
}

/** One read snapshot across all projects in this database. Review is local
 * evidence only. It grants no deletion and cannot exclude another database,
 * a later admission, a production pin or a rollback obligation. */
export function assessInteractiveRuntimeRetentionV01(
  db: Database.Database, runtime: NativeHostInteractiveRuntimeV01,
): Readonly<{ disposition: "retain" | "review" }> {
  const retain = { disposition: "retain" } as const;
  try {
    const target = snapshotRuntime(runtime);
    // A recent-run limit can hide an older paused owner. Conflicting receipt
    // replays leave the join empty, so they cannot establish settlement.
    const rows = db.prepare<[], {
      run_id: string; scope: string; status: string; metadata_json: string; payload_json: string | null;
    }>(`WITH unique_receipts AS (
        SELECT json_extract(payload_json, '$.run_id') AS run_id, MIN(record_id) AS receipt_id
        FROM vnext_core_records WHERE record_kind = 'run_receipt'
        GROUP BY 1 HAVING count(*) = 1
      )
      SELECT r.run_id, r.scope, r.status, r.metadata_json, c.payload_json
      FROM autonomy_runs r LEFT JOIN unique_receipts u ON u.run_id = r.run_id
      LEFT JOIN vnext_core_records c ON c.record_kind = 'run_receipt' AND c.record_id = u.receipt_id
        AND c.record_id = json_extract(r.metadata_json, '$.run_receipt_id')
        AND c.project_id = r.scope AND c.workspace_id = json_extract(r.metadata_json, '$.workspace_id')
        AND c.fingerprint = json_extract(r.metadata_json, '$.run_receipt_fingerprint')
      WHERE json_type(r.metadata_json) <> 'object' OR json_type(r.metadata_json, '$.interactive_owner') IS NOT NULL
        OR (r.autonomy_contract_ref = 'direct_native_host_round_trip.v0.1'
          AND coalesce(json_extract(r.metadata_json, '$.lifecycle_mode'), '') NOT IN ('synchronous', 'managed_live'))
        OR (json_extract(r.metadata_json, '$.lifecycle_mode') = 'managed_live'
          AND (coalesce(json_extract(r.metadata_json, '$.invocation_origin'), '') NOT IN ('policy_triggered','repository_attachment')
            OR r.status NOT IN ('completed','blocked','failed','cancelled','timed_out')
            OR coalesce(json_type(r.metadata_json,'$.reconciliation_required'), '') <> 'false'))`);
    for (const row of rows.iterate()) {
      const m = JSON.parse(row.metadata_json);
      const owner = recordedInteractiveRuntimeV01({ run_id: row.run_id, metadata: m });
      if (!owner || m.project_id !== row.scope ||
          (m.host_cli_version != null && m.host_cli_version !== owner.version)) return retain;
      if (owner.fingerprint !== target.fingerprint) continue;
      if (owner.version !== target.version || m.terminal_receipt_persisted !== true ||
          m.reconciliation_required !== false || m.pending_approval != null || !row.payload_json ||
          !["completed", "blocked", "cancelled", "timed_out", "failed"].includes(row.status)) return retain;
      const receipt: RunReceiptV01 = JSON.parse(row.payload_json);
      if (validateRunReceiptV01(receipt).status !== "valid" || receipt.run_id !== row.run_id ||
          receipt.workspace_id !== m.workspace_id || receipt.project_id !== row.scope ||
          receipt.receipt_id !== m.run_receipt_id || receipt.integrity.fingerprint !== m.run_receipt_fingerprint ||
          receipt.task_context_packet_ref?.external_id !== m.packet_id ||
          receipt.task_context_packet_ref?.source_ref !== m.packet_fingerprint ||
          receipt.execution.status !== (row.status === "timed_out" ? "cancelled" : row.status)) return retain;
    }
    return { disposition: "review" };
  } catch {
    return retain;
  }
}

export function ownsInteractiveRunV01(run: AutonomyRunSummary, owner: InteractiveOwnerV01): boolean {
  const current = recordedOwner(run);
  return !!current && run.metadata.interactive_owner_released == null &&
    canonicalizeProtocolValueV01(current) === canonicalizeProtocolValueV01(owner);
}

export function interactiveRecoveryBasisV01(run: AutonomyRunSummary, database: string) {
  const owner = recordedOwner(run);
  if (!owner || run.metadata.terminal_receipt_persisted !== false || run.metadata.run_receipt_id ||
      !["running", "waiting_for_approval", "starting", "paused"].includes(run.status)) return null;
  const pending = run.metadata.pending_approval as { decision_submitted?: boolean } | null;
  // A decision in flight or an unfinished cancellation must never be replayed.
  if (run.metadata.cancellation_requested || (pending != null && pending.decision_submitted !== false) ||
      (run.status === "waiting_for_approval" && !pending)) return null;
  const release = run.metadata.interactive_owner_released;
  if (release != null) {
    return release === interactiveReleaseV01(run) && run.status === "paused" &&
      run.metadata.reconciliation_required === true ? "adapter_settled" : null;
  }
  if (owner.group !== null && owner.scope && owner.scope === localScope(database) &&
      groupState(owner.group) === "absent") return "process_group_exited";
  return null;
}

export function interactiveRecoverySnapshotV01(run: AutonomyRunSummary) {
  return createProtocolSha256V01(canonicalizeProtocolValueV01({
    run: run.run_id, status: run.status, metadata: run.metadata, budget: run.budget_snapshot,
  }));
}

// Called under the admission write transaction. A stale request cannot adopt a
// newer generation, change the selected run or fall through to a fresh start.
export function confirmInteractiveRecoveryV01(
  run: AutonomyRunSummary,
  database: string,
  next: InteractiveOwnerV01,
  snapshot: string | undefined,
  binding: NativeHostResumeBindingV01,
  adapter: NativeHostAdapterV01,
) {
  const basis = interactiveRecoveryBasisV01(run, database);
  const m = run.metadata;
  if (!basis || snapshot !== interactiveRecoverySnapshotV01(run) ||
      next.controller_generation !== Number(m.controller_generation) + 1 ||
      binding.control_revision !== m.control_revision ||
      canonicalizeProtocolValueV01(binding) !== canonicalizeProtocolValueV01({
        control_revision: m.control_revision,
        host_connection_ref: m.host_connection_ref ?? null,
        host_session_ref: m.host_session_ref ?? null,
        host_thread_ref: m.host_thread_ref ?? null,
        host_turn_ref: m.host_turn_ref ?? null,
      })) {
    throw new LiveNativeHostRunServiceErrorV01("live_host_recovery_conflict", 409);
  }
  const original = recordedOwner(run)?.runtime;
  const managed = adapter.execution_profile === "native_host_managed_model";
  // Older managed rows cannot prove artifact identity from a CLI label.
  // A local deterministic adapter may still be versionless on both sides.
  if (managed || original || next.runtime) {
    const capability = adapter.resume_capability;
    if (!original || !next.runtime || m.host_cli_version !== original.version ||
        original.version !== next.runtime.version ||
        original.fingerprint !== next.runtime.fingerprint ||
        capability?.binding_version !== "native_host_resume_binding.v0.1" ||
        capability.resumable_after_detach !== true) {
      throw new LiveNativeHostRunServiceErrorV01("live_host_runtime_recovery_incompatible", 409);
    }
  }
  return basis;
}

// Share the exact local PID namespace and physical database comparison with
// the ordinary runtime retirement observer. Only ESRCH proves group absence.
export {
  groupState as interactiveOwnerGroupStateV01,
  localScope as interactiveOwnerLocalScopeV01,
};
