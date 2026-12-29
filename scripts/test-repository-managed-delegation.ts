#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import Database from "better-sqlite3";

import {
  appendAutonomyRunLedgerEvent,
  buildAutonomyRunEventRecord,
  insertAutonomyRunLedgerRecord,
  readAutonomyRunLedgerRecord,
  updateAutonomyRunLedgerFields,
} from "../lib/autonomy/runner-ledger";
import {
  readCodexRepositoryContinuityV01,
  resolveCodexRepositoryProjectV01,
} from "../lib/vnext/codex-repository-continuity/codex-repository-continuity";
import {
  compareResultWorkSourcesV01,
  defineAuthoredSuccessorTaskV01,
  previewResultWorkV01,
  readResultWorkPreparationV01,
} from "../lib/vnext/runtime/authored-successor-task";
import { CodexRepositoryContinuityResultSchema } from "../apps/augnes_apps/src/lib/state-runtime-types";
import {
  confirmLocalProjectOnboardingV01,
  pickAndInspectLocalProjectV01,
} from "../lib/vnext/onboarding/local-project-onboarding";
import {
  readActiveProjectSelectionV01,
  selectActiveProjectV01,
} from "../lib/vnext/persistence/project-lifecycle-registry";
import {
  insertRepositoryRunResumeCheckpointInsideTransactionV01,
  listRepositoryManagedResumeAttemptsV01,
  listRepositoryRunResumeCheckpointsV01,
  readRepositoryExecutionAttachmentV01,
  readRepositoryExecutionDecisionRequestV01,
  readRepositoryManagedResumeCancellationV01,
  readRepositoryManagedResumeRuntimeClaimV01,
  updateRepositoryExecutionDecisionInsideTransactionV01,
} from "../lib/vnext/persistence/repository-execution-store";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../lib/vnext/protocol-primitives";
import {
  createRepositoryExecutionDecisionRequestV01,
  grantRepositoryExecutionDecisionFromBrowserSessionV01,
  prepareRepositoryExecutionV01,
  readExpectedDatabaseAdmissionStateV01,
} from "../lib/vnext/repository-execution/repository-execution";
import {
  cancelRepositoryManagedDelegationV01,
  prepareRepositoryManagedDelegationV01,
  RepositoryManagedDelegationErrorV01,
  RepositoryManagedStartExpiryV01,
  startRepositoryManagedDelegationV01,
} from "../lib/vnext/repository-execution/repository-managed-delegation";
import { invokeManagedDelegationTaskV01, ManagedDelegationTaskErrorV01,
  type ManagedDelegationTaskActionV01, type ManagedDelegationTaskBindingV01,
} from "../lib/vnext/repository-execution/managed-delegation-task";
import {
  prepareRepositoryManagedResumeV01,
  RepositoryManagedResumeErrorV01,
  RepositoryManagedResumeExpiryV01,
  resumeRepositoryManagedDelegationV01,
} from "../lib/vnext/repository-execution/repository-managed-resume";
import { inspectRepositoryWorktreeV01 } from "../lib/vnext/repository-execution/worktree-observation";
import { classifyRepositoryEnvelopeCommandV01 } from "../lib/vnext/native-host/codex-app-server-adapter";
import { createDeterministicCodexAdapterV01 } from "../lib/vnext/native-host/deterministic-codex-adapter";
import {
  CANONICAL_REPOSITORY_DELEGATION_TEST_FILE_V01,
  CANONICAL_REPOSITORY_RESUME_TEST_FILE_V01,
  createCanonicalRepositoryDelegationTestAdapterV01,
} from "../lib/vnext/native-host/canonical-repository-delegation-test-adapter";
import {
  admitRepositoryRunResumeCheckpointV01,
  MAX_REPOSITORY_ATTACHMENT_RUN_CANDIDATES_V01,
  readRepositoryRunResumeEligibilityV01,
  repositoryResumeObserversV01,
  repositoryResumeRequestBindingV01,
  RepositoryRunResumeErrorV01,
  selectCanonicalRepositoryAttachmentRunV01,
} from "../lib/vnext/repository-execution/repository-run-resume";
import { defineInitialProjectWorkV01 } from "../lib/vnext/runtime/project-work-initialization";
import { revisePreExecutionProjectWorkV01 } from "../lib/vnext/runtime/project-work-revision";
import {
  consumeVNextLocalOperatorBootstrapV01,
  issueVNextLocalOperatorBootstrapV01,
  issueVNextRepositoryDecisionChallengeV01,
  type VNextLocalOperatorPilotConfigV01,
} from "../lib/vnext/runtime/local-operator-session";
import { LiveHostDrainV01 } from "../lib/vnext/runtime/live-host-drain";
import {
  LiveNativeHostRunServiceV01,
  repositoryEnvelopeDecisionV01,
} from "../lib/vnext/runtime/live-native-host-run-service";
import { validateRecoveryCanonicalDatabaseV01 } from "./recovery-canonical-record-validator";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import {
  migrateVNextRepositoryExecutionStoreV01,
  vNextRepositoryExecutionStoreSchemaSqlV01,
} from "./db-migrations.mjs";
import type { RepositoryExecutionDecisionRequestProjectionV01 } from "../types/vnext/repository-execution";
import type {
  NativeHostApprovalRequestV01,
  NativeHostLifecycleEventV01,
  NativeHostRequestV01,
  NativeHostInvocationControlV01,
} from "../types/vnext/native-host-adapter";
import { REPOSITORY_RUN_RESUME_LIMITS_V01 } from "../types/vnext/repository-run-resume";

const ROOT = mkdtempSync(path.join(tmpdir(), "augnes-cdx2b2b-"));
const DATABASE_PATH = path.join(ROOT, "augnes.db");
const originalEnvironment = { ...process.env };
let invocationCount = 0;

// The preflight always sees a valid grant. Move the clock on lock acquisition
// or after staged writes without relying on the speed of the host.
function expiryClock(db: Database.Database, expires: number, point: "equal" | "past" | "staged") {
  const before = new Date(expires - 1).toISOString();
  const expired = new Date(expires + (point === "past" ? 1 : 0)).toISOString();
  let staged = false;
  return {
    now: () => (staged || (db.inTransaction && point !== "staged")) ? expired : before,
    afterWrite: () => { staged = true; },
  };
}

function repositoryDrainV01(service: LiveNativeHostRunServiceV01) {
  const gate = new LiveHostDrainV01(() => true);
  Object.defineProperty(service, "liveWorkV01", { value: gate });
  let drain: ReturnType<LiveHostDrainV01["begin"]>;
  return {
    begin() {
      drain = gate.begin();
      const state = drain.inspect();
      assert.equal(state.status, "draining");
      assert(state.requests > 0);
      assert.throws(drain.seal, { code: "live_host_draining", status: 503 });
    },
    inspect: () => drain.inspect(),
    abort: () => drain.abort(),
    async settled() {
      for (let i = 0; i < 100 && drain.inspect().status === "draining"; i++) {
        await new Promise<void>(resolve => setImmediate(resolve));
      }
      assert.deepEqual(drain.inspect(), { status: "drained", requests: 0, controllers: 0 });
    },
  };
}

void main().finally(() => {
  process.env = originalEnvironment;
  rmSync(ROOT, { recursive: true, force: true });
});

async function main(): Promise<void> {
  process.env.AUGNES_CANONICAL_TEST_MODE = "1";
  process.env.AUGNES_VNEXT_REPOSITORY_DELEGATION_TEST_ADAPTER = "1";
  process.env.AUGNES_CANONICAL_TEMP_ROOT = ROOT;
  process.env.AUGNES_DB_PATH = DATABASE_PATH;
  assertRepositoryExecutionMigrationV01();
  const db = openDatabaseV01();
  const service = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => {
      const delegate = createDeterministicCodexAdapterV01({
        now: () => "2026-08-04T01:00:20.000Z",
      });
      return {
        ...delegate,
        invoke(request, control) {
          invocationCount += 1;
          return delegate.invoke(request, control);
        },
      };
    },
    now: () => "2026-08-04T01:00:20.000Z",
  });
  try {
    if (process.argv.includes("--mcp-task-client")) {
      const { observeTaskClient } = await import("./task-client-observation.mjs");
      await withManagedTaskFixture(db, "mcp-client", observeTaskClient);
      return;
    }
    if (process.argv.includes("--mcp-task-only")) {
      await assertManagedTasks(db);
      return;
    }
    if (process.env.AUGNES_CDX2B3B_WINDOWS_ONLY === "1") {
      await assertWindowsManagedDelegationV01(db);
      console.log(JSON.stringify({
        status: "pass",
        contract: "cdx2b3b_windows_managed_delegation.v0.1",
        windows_11_default_worker_refused: true,
        windows_11_injected_source_start_and_resume: true,
        windows_11_injected_source_resume_eligibility: "resume_ready",
        windows_packaged_runtime_status: "unsupported_no_run",
        windows_10_status: "unsupported_no_run",
        windows_arm64_resume_status: "unsupported_no_effect",
        linux_resume_status: "unsupported_no_effect",
        unsupported_resume_reads_zero_effects: true,
        unsupported_checkpoint_admission_refused: true,
      }, null, 2));
      return;
    }
    const projectA = await createPreparedFixtureV01(
      db,
      "repository-a",
      "Repository A",
      "2026-08-04T01:00:00.000Z",
    );
    const projectB = await createPreparedFixtureV01(
      db,
      "repository-b",
      "Repository B",
      "2026-08-04T01:00:03.000Z",
    );
    selectProjectV01(db, projectA.workspace_id, projectB.project_id);
    writeFileSync(path.join(projectB.root, "browser-b-only.txt"), "B changed only\n", "utf8");

    const requestStart = (now: string) => prepareRepositoryManagedDelegationV01(db, {
      workspace_id: projectA.workspace_id,
      project_id: projectA.project_id,
      attachment_id: projectA.attachment_id,
    }, service, { now: () => now, platform: "darwin" });
    const request = await requestStart("2026-08-04T01:00:10.000Z");
    await assertDecisionPreparationV01(request, "created");
    assert.equal(request.authority.managed_run_created, false);
    assert(request.decision_request);
    assert(request.execution_envelope);
    const changes = () => db.prepare("SELECT total_changes()").pluck().get();
    const changesAfterRequest = changes();
    const pending = await requestStart("2026-08-04T01:00:10.500Z");
    await assertDecisionPreparationV01(pending, "pending");
    assert.deepEqual(pending.decision_request, request.decision_request);
    assert.equal(changes(), changesAfterRequest);
    // A concurrent confirmation of the same target is the current answer.
    let granted!: RepositoryExecutionDecisionRequestProjectionV01;
    const confirmed = await prepareRepositoryManagedDelegationV01(db, {
      workspace_id: projectA.workspace_id,
      project_id: projectA.project_id,
      attachment_id: projectA.attachment_id,
    }, service, {
      platform: "darwin", now: () => "2026-08-04T01:00:11.500Z",
      inspect_worktree: async (...args) => {
        const worktree = await inspectRepositoryWorktreeV01(...args);
        granted = grantFromBrowserConnectionV01(db, request.decision_request!, "2026-08-04T01:00:11.000Z");
        return worktree;
      },
    });
    await assertDecisionPreparationV01(confirmed, "granted");
    assert.deepEqual(confirmed.decision_request, granted);
    assert.equal(changes(), changesAfterRequest);
    assert.equal(invocationCount, 0);
    let startAt = "2026-08-04T01:00:12.000Z";
    const result = await startRepositoryManagedDelegationV01(db, {
      config: operatorConfig(projectA.workspace_id, projectA.project_id),
      workspace_id: projectA.workspace_id,
      project_id: projectA.project_id,
      attachment_id: projectA.attachment_id,
      expected_attachment_binding_fingerprint: projectA.binding_fingerprint,
      expected_execution_envelope_fingerprint:
        request.execution_envelope.envelope_fingerprint,
      decision_request_fingerprint: granted.request_fingerprint,
      decision_grant_fingerprint: granted.grant_fingerprint!,
    }, service, {
      now: () => startAt,
      before_start_transaction: () => { startAt = "2026-08-04T01:00:12.001Z"; },
      platform: "darwin",
    });
    assert.equal(result.status, "accepted", JSON.stringify(result));
    assert.equal(result.authority.attachment_consumed, true);
    assert.equal(result.authority.managed_run_created, true);
    assert.equal(result.authority.semantic_authority_granted, false);
    assert.equal(readActiveProjectSelectionV01(db, projectA.workspace_id)?.project_id, projectB.project_id);
    const consumed = readRepositoryExecutionAttachmentV01(db, projectA.attachment_id);
    assert.equal(consumed?.lifecycle, "consumed");
    assert.equal(consumed?.consumed_run_id, result.run_id);
    assert.equal(consumed?.lifecycle_updated_at, startAt);
    assert.equal(readRepositoryExecutionDecisionRequestV01(db, granted.request_fingerprint)?.consumed_at, startAt);
    assert.equal(countWhere(db, "autonomy_runs", `run_id = '${result.run_id}'`), 1);
    assert.equal(invocationCount, 1);

    const replay = await startRepositoryManagedDelegationV01(db, {
      config: operatorConfig(projectA.workspace_id, projectA.project_id),
      workspace_id: projectA.workspace_id,
      project_id: projectA.project_id,
      attachment_id: projectA.attachment_id,
      expected_attachment_binding_fingerprint: projectA.binding_fingerprint,
      expected_execution_envelope_fingerprint:
        request.execution_envelope.envelope_fingerprint,
      decision_request_fingerprint: granted.request_fingerprint,
      decision_grant_fingerprint: granted.grant_fingerprint!,
    }, service, {
      now: () => granted.expires_at,
      platform: "darwin",
    });
    assert.equal(replay.status, "exact_replay");
    assert.equal(replay.run_id, result.run_id);
    assert.equal(replay.authority.worker_started, false);
    assert.match(replay.ordinary_text, /current state is/u);
    assert.equal(invocationCount, 1, "exact replay must not launch a second worker");
    await assert.rejects(
      startRepositoryManagedDelegationV01(db, {
        config: operatorConfig(projectA.workspace_id, projectA.project_id),
        workspace_id: projectA.workspace_id,
        project_id: projectA.project_id,
        attachment_id: projectA.attachment_id,
        expected_attachment_binding_fingerprint: projectA.binding_fingerprint,
        expected_execution_envelope_fingerprint: `sha256:${"f".repeat(64)}`,
        decision_request_fingerprint: granted.request_fingerprint,
        decision_grant_fingerprint: granted.grant_fingerprint!,
      }, service),
      (error: unknown) =>
        error instanceof RepositoryManagedDelegationErrorV01 &&
        error.code === "repository_delegation_replay_conflict",
    );

    await assertReplacementDecisionClockV01(db, service);
    await assertAtomicRollbackBoundariesV01(db, service, projectA.workspace_id);
    await assertPreTransactionPacketRaceV01(db, service, projectA.workspace_id);
    await assertPreTransactionBaselineRaceV01(db, service, projectA.workspace_id);
    await assertPreTransactionManagedRunRaceV01(db, service, projectA.workspace_id);
    await assertPostCommitPacketRaceV01(db, service, projectA.workspace_id);
    await assertPostCommitWorktreeRaceV01(db, service, projectA.workspace_id);
    await assertPostCommitPhysicalRaceV01(db, service, projectA.workspace_id);
    await assertPostCommitRootRaceV01(db, service, projectA.workspace_id);
    await assertPostCommitManagedRunRaceV01(db, service, projectA.workspace_id);
    await assertAdapterCapabilityRaceV01(db, projectA.workspace_id);
    await assertExactReplayStateMatrixV01(db, projectA.workspace_id);
    await assertQueuedCancellationV01(db, service, projectA.workspace_id);
    await assertRunningCancellationV01(db, projectA.workspace_id);
    await assertIndependentManagedRunsV01(db, projectA.workspace_id);
    await assertCancellationDriftMatrixV01(db, projectA.workspace_id);
    await assertCancellationWithoutControllerV01(db, projectA.workspace_id);
    await assertAdapterLaunchFailureV01(db, projectA.workspace_id);
    await assertStartDecisionMismatchAndExpiryV01(db, service, projectA.workspace_id);
    await assertStartExpiryBoundariesV01(db);
    assertExecutionEnvelopeAuthorityV01();
    await assertPlatformAndNonGitRefusalV01(db, service, projectA.workspace_id);
    await assertWindowsManagedDelegationV01(db);
    const otherResumeBinding = await assertRepositoryResumeCheckpointEligibilityV01(
      db,
      projectA.workspace_id,
      projectB.project_id,
    );
    const completed = await assertRepositoryManagedResumeV01(
      db, projectA.workspace_id, projectB.project_id, otherResumeBinding,
    );
    // Keep recovery checks independent of unrelated drift fixtures above.
    const recoveryDb = openTestDatabaseV01(path.join(ROOT, "resume-recovery.db"));
    try {
      await assertRepositoryManagedResumeCrashBoundariesV01(db, recoveryDb, completed);
    } finally {
      recoveryDb.close();
    }

    await waitForTerminalV01(db, result.run_id);
    const terminal = readAutonomyRunLedgerRecord(result.run_id, { db });
    assert(terminal);
    assert.equal(terminal.metadata.invocation_origin, "repository_attachment");
    assert.equal(terminal.metadata.repository_attachment_id, projectA.attachment_id);
    assert.equal(terminal.metadata.semantic_mutation_authorized, false);
    assert.equal(typeof terminal.metadata.run_receipt_id, "string");
    assert.equal(terminal.metadata.run_assessment_proposal_status, "available");
    assert.equal(countWhere(db, "vnext_core_records", "record_kind = 'review_decision'"), 0);
    assert.equal(countWhere(db, "vnext_core_records", "record_kind = 'state_transition_receipt'"), 0);
    assert.equal(invocationCount >= 1, true);
    const completedReplay = await startRepositoryManagedDelegationV01(
      db,
      {
        config: operatorConfig(projectA.workspace_id, projectA.project_id),
        workspace_id: projectA.workspace_id,
        project_id: projectA.project_id,
        attachment_id: projectA.attachment_id,
        expected_attachment_binding_fingerprint: projectA.binding_fingerprint,
        expected_execution_envelope_fingerprint:
          request.execution_envelope.envelope_fingerprint,
        decision_request_fingerprint: granted.request_fingerprint,
        decision_grant_fingerprint: granted.grant_fingerprint!,
      },
      service,
    );
    assertExactReplayProjectionV01(completedReplay, "completed");
    await assertInteractiveSuccessorGuidanceV01(db, projectA, terminal.metadata.run_receipt_id as string);
    await assertManagedTasks(db);

    console.log(JSON.stringify({
      status: "pass",
      contract: "repository_managed_delegation_start.v0.1",
      attachment_consumed_once: true,
      consumed_run_id_exact: true,
      exact_replay_worker_count: invocationCount,
      selection_independent_start: true,
      atomic_rollback_boundaries: [
        "run_claim_admitted",
        "attachment_consumed",
        "decision_consumed",
      ],
      pre_transaction_packet_race_refused: true,
      pre_transaction_baseline_race_refused: true,
      pre_transaction_managed_run_race_refused: true,
      post_commit_packet_race_blocked_before_worker: true,
      post_commit_worktree_race_blocked_before_worker: true,
      post_commit_physical_root_race_blocked_before_worker: true,
      post_commit_root_binding_race_blocked_before_worker: true,
      post_commit_managed_run_race_blocked_before_worker: true,
      adapter_capability_race_blocked_before_worker: true,
      exact_replay_state_matrix_truthful: true,
      queued_cancellation_idempotent: true,
      running_cancellation_idempotent: true,
      cancellation_execution_eligibility_independent: true,
      cancellation_missing_controller_truthful: true,
      adapter_launch_failure_preserves_consumption: true,
      start_decision_mismatch_and_expiry_refused: true,
      start_attachment_and_grant_expiry_boundaries: true,
      execution_envelope_authority_classification: true,
      cdx2b2a_schema_migration_preserved_and_upgraded: true,
      resume_checkpoint_exact_replay_and_monotonicity: true,
      resume_checkpoint_strict_operation_lifecycle_grammar: true,
      resume_checkpoint_exact_lifecycle_event_replay: true,
      resume_candidate_selection_bounded_and_canonical: true,
      resume_candidate_relations_fail_closed: true,
      resume_eligibility_state_matrix: true,
      resume_eligibility_browser_selection_independent: true,
      resume_eligibility_zero_effect_read: true,
      folder_only_resume_request_and_browser_confirmation: true,
      managed_decision_browser_readback_and_replacement_clocks: true,
      delayed_start_and_resume_preserve_latest_approval: true,
      drain_start_and_resume_rollback: true,
      drain_committed_handoff_once_and_scoped_cancellation: true,
      drain_prevents_new_runtime_claim: true,
      repository_attachment_resume_still_refused: true,
      explicit_same_run_resume: true,
      resume_decisions_retained_across_replacements: true,
      resume_attempt_crash_boundary: true,
      resumed_cancellation_boundaries: true,
      resumed_cancellation_exact_controller_binding: true,
      resumed_cancellation_foreign_controller_refused: true,
      resumed_cancellation_signal_idempotent: true,
      cross_runtime_transfer_failures_structured: true,
      consumed_resume_decision_mismatch_structured: true,
      provider_thread_resume_once_and_start_zero: true,
      windows_11_default_worker_refused: true,
      windows_11_injected_source_start_and_resume: true,
      windows_packaged_runtime_status: "unsupported_no_run",
      windows_10_status: "unsupported_no_run",
      linux_status: "non_product_no_run",
      non_git_status: "unsupported_no_run",
      run_receipt_recorded: true,
      proposal_pending_review: true,
      semantic_decisions_created: 0,
      transitions_created: 0,
    }, null, 2));
  } finally {
    await service.shutdown();
    db.close();
  }
}

function grantFromBrowserConnectionV01(
  db: Database.Database,
  request: RepositoryExecutionDecisionRequestProjectionV01,
  now: string,
) {
  const browser = new Database(db.name, { fileMustExist: true });
  try {
    browser.pragma("foreign_keys = ON");
    return grantDecisionV01(browser, request, now);
  } finally {
    browser.close();
  }
}

type DecisionPreparationV01 = Awaited<ReturnType<
  typeof prepareRepositoryManagedDelegationV01 | typeof prepareRepositoryManagedResumeV01
>>;

async function assertDecisionPreparationV01(
  value: DecisionPreparationV01,
  phase: "created" | "pending" | "granted" | "blocked",
) {
  const { parseRepositoryExecutionResponseV01 } = await import("../plugins/augnes-operator/mcp/companion-proxy.mjs");
  const { RepositoryExecutionResultSchema } = await import("../apps/augnes_apps/src/lib/state-runtime-types");
  const start = value.preparation_version === "repository_managed_delegation_preparation.v0.1";
  const action = start ? "request_start" : "request_resume";
  assert.equal(value.authority.decision_request_created, phase === "created");
  assert.equal(value.authority.worker_started, false);
  if (phase === "blocked") {
    assert.equal(value.decision_request, null);
    assert.equal(value.next_action, null);
  } else if (phase === "granted") {
    assert.equal(value.status, "granted");
    assert.equal(value.decision_request?.status, "granted");
    assert.equal(value.next_action, start ? "start_repository_managed_delegation" : "resume_repository_managed_delegation");
    assert.match(value.ordinary_text, /confirmed.+separately/u);
  } else {
    assert.equal(value.status, "decision_required");
    assert.equal(value.decision_request?.status, "pending");
    assert.equal(value.next_action, "confirm_in_browser");
    assert.equal(value.decision_request?.grant_fingerprint, null);
  }
  const wire = JSON.parse(JSON.stringify(value));
  assert.deepEqual(parseRepositoryExecutionResponseV01(wire, action), value);
  assert.deepEqual(RepositoryExecutionResultSchema.parse(wire), value);
  if (phase === "granted") {
    for (const bad of [
      { ...wire, status: "decision_required" },
      { ...wire, next_action: "confirm_in_browser" },
      { ...wire, authority: { ...wire.authority, decision_request_created: true } },
      { ...wire, authority: { ...wire.authority, worker_started: true } },
      { ...wire, decision_request: { ...wire.decision_request, grant_fingerprint: null } },
    ]) {
      assert.throws(() => parseRepositoryExecutionResponseV01(bad, action));
      assert.equal(RepositoryExecutionResultSchema.safeParse(bad).success, false);
    }
  }
}

async function assertDelayedPreparationV01(
  db: Database.Database,
  delayed: (inspect: typeof inspectRepositoryWorktreeV01) => Promise<DecisionPreparationV01>,
  replace: (writer: Database.Database) => Promise<DecisionPreparationV01>,
  grantedAt: string,
) {
  const writer = new Database(db.name, { fileMustExist: true });
  try {
    writer.pragma("foreign_keys = ON");
    const changes = () => db.prepare("SELECT total_changes()").pluck().get();
    const before = changes();
    const invocations = invocationCount;
    let grant!: RepositoryExecutionDecisionRequestProjectionV01;
    let approved!: ReturnType<typeof readRepositoryExecutionDecisionRequestV01>;
    const late = await delayed(async (...args) => {
      const worktree = await inspectRepositoryWorktreeV01(...args);
      assert.equal(worktree.status, "exact");
      assert.equal(db.inTransaction, false);
      const replacement = await replace(writer);
      await assertDecisionPreparationV01(replacement, "created");
      assert(replacement.decision_request);
      grant = grantDecisionV01(writer, replacement.decision_request, grantedAt);
      approved = readRepositoryExecutionDecisionRequestV01(writer, grant.request_fingerprint);
      return worktree;
    });
    assert(approved && approved.status === "granted");
    assert.deepEqual(readRepositoryExecutionDecisionRequestV01(db, grant.request_fingerprint), approved);
    assert.equal(changes(), before);
    assert.equal(invocationCount, invocations);
    assert.equal(late.status, grant.action === "start_repository_managed_delegation" ? "blocked" : "stale");
    await assertDecisionPreparationV01(late, "blocked");
    return grant;
  } finally {
    writer.close();
  }
}

async function assertReplacementDecisionClockV01(db: Database.Database, service: LiveNativeHostRunServiceV01) {
  const fixture = await createPreparedFixtureV01(db, "replace-request", "Replace request", "2026-08-04T01:01:00.000Z");
  const scope = { workspace_id: fixture.workspace_id, project_id: fixture.project_id };
  const request = (attachment_id: string, now: string) =>
    prepareRepositoryManagedDelegationV01(db, { ...scope, attachment_id }, service, { now: () => now, platform: "darwin" });
  let prior = await request(fixture.attachment_id, "2026-08-04T01:01:10.000Z");
  for (const [index, now] of ["2026-08-04T01:01:20.000Z", "2026-08-04T01:01:30.000Z"].entries()) {
    assert(prior.decision_request);
    if (index === 1) grantFromBrowserConnectionV01(db, prior.decision_request, "2026-08-04T01:01:25.000Z");
    writeFileSync(path.join(fixture.root, "README.md"), `Changed worktree ${index}\n`, "utf8");
    const prepared = await prepareRepositoryExecutionV01(db, scope, {
      now: () => new Date(Date.parse(now) - 1000).toISOString(), platform: "darwin",
    });
    assert(prepared.attachment);
    assert.notEqual(prepared.attachment.attachment_id, prior.attachment_id);
    const replaced = await request(prepared.attachment.attachment_id, now);
    await assertDecisionPreparationV01(replaced, "created");
    assert.equal(replaced.decision_request?.requested_at, now);
    assert.equal(replaced.decision_request?.expires_at, new Date(Date.parse(now) + 900_000).toISOString());
    assert.notEqual(replaced.decision_request?.request_fingerprint, prior.decision_request.request_fingerprint);
    assert.equal(readRepositoryExecutionDecisionRequestV01(db, prior.decision_request.request_fingerprint)?.status, "superseded");
    prior = replaced;
  }
  assert(prior.decision_request && prior.attachment_id);
  const previousId = prior.attachment_id;
  let currentId!: string;
  const grant = await assertDelayedPreparationV01(db, (inspect_worktree) =>
    prepareRepositoryManagedDelegationV01(db, { ...scope, attachment_id: previousId }, service, {
      now: () => db.inTransaction ? "2026-08-04T01:01:45.000Z" : "2026-08-04T01:01:40.000Z",
      platform: "darwin", inspect_worktree,
    }), async (writer) => {
      writeFileSync(path.join(fixture.root, "README.md"), "Replacement while Start waits\n");
      const prepared = await prepareRepositoryExecutionV01(writer, scope, {
        now: () => "2026-08-04T01:01:41.000Z", platform: "darwin",
      });
      assert(prepared.attachment);
      currentId = prepared.attachment.attachment_id;
      assert.notEqual(currentId, previousId);
      return prepareRepositoryManagedDelegationV01(writer, { ...scope, attachment_id: currentId }, service, {
        now: () => "2026-08-04T01:01:42.000Z", platform: "darwin",
      });
    }, "2026-08-04T01:01:43.000Z");
  assert.equal(readRepositoryExecutionAttachmentV01(db, previousId)?.lifecycle, "superseded");
  assert.equal(readRepositoryExecutionDecisionRequestV01(db, prior.decision_request.request_fingerprint)?.status, "superseded");
  const current = readRepositoryExecutionAttachmentV01(db, currentId);
  assert(current && current.lifecycle === "prepared");
  const prepare = (now: () => string) => prepareRepositoryManagedDelegationV01(
    db, { ...scope, attachment_id: currentId }, service, { now, platform: "darwin" },
  );
  await assertPreparationExpiryV01(db, grant, prepare, "equal");
  const expires = Date.parse(current.freshness_policy.expires_at);
  const stale = await prepare(expiryClock(db, expires, "past").now);
  await assertDecisionPreparationV01(stale, "blocked");
  assert.equal(countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`), 0);
}

async function assertPreparationExpiryV01(
  db: Database.Database,
  grant: RepositoryExecutionDecisionRequestProjectionV01,
  prepare: (now: () => string) => Promise<DecisionPreparationV01>,
  point: "equal" | "past",
) {
  const expiry = Date.parse(grant.expires_at);
  const confirmed = await prepare(() => new Date(expiry - 1).toISOString());
  await assertDecisionPreparationV01(confirmed, "granted");
  assert.deepEqual(confirmed.decision_request, grant);
  const renewed = await prepare(expiryClock(db, expiry, point).now);
  await assertDecisionPreparationV01(renewed, "created");
  const at = expiry + (point === "past" ? 1 : 0);
  assert.equal(renewed.decision_request?.requested_at, new Date(at).toISOString());
  assert.equal(renewed.decision_request?.expires_at, new Date(at + 900_000).toISOString());
  assert.equal(readRepositoryExecutionDecisionRequestV01(db, grant.request_fingerprint)?.status, "expired");
}

async function assertInteractiveSuccessorGuidanceV01(
  db: Database.Database,
  fixture: PreparedFixtureV01,
  receipt_id: string,
) {
  const config = operatorConfig(fixture.workspace_id, fixture.project_id);
  const clock = { now: () => "2026-08-04T01:00:30.000Z" };
  const credential = operatorCredentialV01(db, config, clock.now());
  const { binding } = readResultWorkPreparationV01(db, { config, receipt_id, clock });
  const comparison = compareResultWorkSourcesV01(db, { config, binding, clock, notes: [{
    source: "Review plan", text: "Check the previous result.", observed_at: null,
    provenance: "user_declaration", label: "Open question",
  }] });
  const { request } = previewResultWorkV01(db, {
    config, session_id: credential.session_id, binding, clock,
    definition: { goal: "Follow-up review", success_criteria: ["Compare the previous result"], non_goals: [] },
    selected_sources: { selected_source_context: comparison.entries,
      expected_source_comparison: comparison.fingerprint, omitted_sources: [] },
  });
  const successor = await defineAuthoredSuccessorTaskV01(db, { config, credential, request, clock });
  assert.notEqual(successor.packet.packet_id, binding.expected_current_packet_id);
  const now = () => "2026-08-04T01:00:40.000Z";
  const counters = { invocations: 0, cancellation_signals: 0 };
  let release: (() => void) | undefined;
  const service = createCancellableRepositoryServiceV01(now, counters, finish => { release = finish; });
  const check = async (stage: string) => {
    const folder = await readCodexRepositoryContinuityV01(db, {
      repository_root: fixture.root, include_resume_request_binding: true,
    }, {
      now, read_operator_config: () => config,
      read_live_projection: (c, durable) => ({ workspace_id: c.workspace_id, project_id: c.project_id,
        projection: service.readProjectionOnlyV01(c, durable) }),
    });
    assert.equal(folder.continuity?.current_work.goal, "Follow-up review");
    assert.equal(folder.continuity.managed_execution.stage, stage);
    const action = folder.continuity.next_action;
    if (stage === "preparing") assert.equal(action.kind, "view_progress");
    assert.deepEqual(folder.next_meaningful_action, { label: action.label, reason: action.reason, executes: false });
    assert.equal(folder.resume_eligibility?.status, "terminal");
    assert.equal(folder.resume_request_binding, undefined);
    await assertFolderReadersV01(folder);
  };
  try {
    await check("no_run");
    const started = await service.start({
      config, mode: "interactive", operator_mutation: { credential: operatorCredentialV01(db, config, now()), clock: { now } },
    });
    assert.equal(started.status, "accepted");
    assert(release);
    await check("preparing");
    release();
    await waitForTerminalV01(db, started.projection.run_ref!);
    await check("terminal_result_ready");
    assert.equal(counters.invocations, 1);
  } finally {
    release?.();
    await service.shutdown();
  }
}

async function assertFolderReadersV01(projection: Awaited<ReturnType<typeof readCodexRepositoryContinuityV01>>) {
  const { parseRepositoryContinuityResponseV01 } = await import("../plugins/augnes-operator/mcp/companion-proxy.mjs");
  const wire = JSON.parse(JSON.stringify(projection));
  assert.deepEqual(parseRepositoryContinuityResponseV01(wire), projection);
  assert.deepEqual(CodexRepositoryContinuityResultSchema.parse(wire), projection);
  assert.throws(() => parseRepositoryContinuityResponseV01({ ...wire, resume_request_binding: "invalid" }));
}

async function readFolderResumeV01(
  db: Database.Database,
  repositoryRoot: string,
  service: LiveNativeHostRunServiceV01,
) {
  const projection = await readCodexRepositoryContinuityV01(db, {
    repository_root: repositoryRoot,
    include_resume_request_binding: true,
  }, {
    read_operator_config: () => null,
    read_resume_eligibility: (database, input, dependencies) =>
      readRepositoryRunResumeEligibilityV01(database, input, {
        ...dependencies,
        platform: "darwin",
        ...repositoryResumeObserversV01(service),
      }),
  });
  await assertFolderReadersV01(projection);
  return projection;
}

async function assertRepositoryResumeCheckpointEligibilityV01(
  db: Database.Database,
  workspaceId: string,
  browserProjectId: string,
): Promise<string> {
  const fixture = await createPreparedFixtureV01(
    db,
    "resume-checkpoint-repository",
    "Resume Checkpoint Repository",
    "2026-08-04T02:00:00.000Z",
  );
  process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD = "1";
  const runtimeInstance = `sha256:${"8".repeat(64)}`;
  const runtimeGeneration = `sha256:${"9".repeat(64)}`;
  const service = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () =>
      createCanonicalRepositoryDelegationTestAdapterV01(process.env),
    runtime_instance_fingerprint: runtimeInstance,
    runtime_generation_fingerprint: runtimeGeneration,
    repository_execution_dependencies: { platform: "darwin" },
  });
  try {
    const request = await requestAndGrantV01(
      db,
      service,
      fixture,
      "2026-08-04T02:00:10.000Z",
    );
    const started = await startRepositoryManagedDelegationV01(
      db,
      startInputV01(fixture, request),
      service,
      { now: () => "2026-08-04T02:00:12.000Z", platform: "darwin" },
    );
    assert.equal(started.status, "accepted");
    await waitForCheckpointCountV01(db, started.run_id, 4);
    const admittedCheckpointCount = countWhere(
      db,
      "vnext_repository_run_resume_checkpoints",
      `run_id = '${started.run_id}'`,
    );
    assert.equal(
      admittedCheckpointCount,
      4,
      JSON.stringify(readAutonomyRunLedgerRecord(started.run_id, { db }), null, 2),
    );
    const admittedCheckpoints = listRepositoryRunResumeCheckpointsV01(db, {
      workspace_id: workspaceId,
      project_id: fixture.project_id,
      run_id: started.run_id,
    });
    assert.deepEqual(
      admittedCheckpoints.map((checkpoint) => checkpoint.operation_certainty),
      ["not_started", "completed", "not_started", "completed"],
    );
    assert.equal(
      admittedCheckpoints.every((checkpoint, index) =>
        index === 0 ||
        checkpoint.effect_ledger_high_water_mark >
          admittedCheckpoints[index - 1]!.effect_ledger_high_water_mark
      ),
      true,
    );
    db.exec("BEGIN IMMEDIATE");
    assert.equal(
      insertRepositoryRunResumeCheckpointInsideTransactionV01(
        db,
        admittedCheckpoints.at(-1)!,
      ),
      "exact_replay",
    );
    db.exec("COMMIT");
    let latestCheckpoint = admittedCheckpoints.at(-1)!;
    const conflictingMaterial = {
      ...latestCheckpoint,
      operation_certainty: "failed" as const,
    };
    const { checkpoint_fingerprint: _priorFingerprint, ...conflictingBasis } =
      conflictingMaterial;
    const conflictingCheckpoint = {
      ...conflictingBasis,
      checkpoint_fingerprint: createProtocolSha256V01(
        canonicalizeProtocolValueV01(conflictingBasis),
      ),
    };
    db.exec("BEGIN IMMEDIATE");
    assert.throws(() =>
      insertRepositoryRunResumeCheckpointInsideTransactionV01(
        db,
        conflictingCheckpoint,
      ),
    );
    db.exec("ROLLBACK");
    const config = operatorConfig(workspaceId, fixture.project_id);
    const active = await readRepositoryRunResumeEligibilityV01(db, {
      config,
      generated_at: "2026-08-04T02:00:20.000Z",
    }, {
      read_controller: (exactConfig, runId) =>
        service.readRepositoryControllerObservationV01(exactConfig, runId),
      read_capability: () => service.readCapabilityContractV01(),
      platform: "darwin",
    });
    assert.equal(active.status, "active_owned");
    assert.equal((await prepareRepositoryManagedResumeV01(
      db,
      { config },
      service,
      { now: () => "2026-08-04T02:00:20.100Z", platform: "darwin" },
    )).status, "active_owned");
    const mismatchedController = await readRepositoryRunResumeEligibilityV01(db, {
      config,
      generated_at: "2026-08-04T02:00:20.500Z",
    }, {
      read_controller: () => ({
        owned: true,
        controller_generation: 2,
        runtime_instance_fingerprint: runtimeInstance,
        runtime_generation_fingerprint: runtimeGeneration,
      }),
      read_capability: () => service.readCapabilityContractV01(),
      platform: "darwin",
    });
    assert.equal(mismatchedController.status, "reconciliation_required");

    const restarted = new LiveNativeHostRunServiceV01({
      open_database: () => openDatabaseV01(),
      adapter_factory: () =>
        createCanonicalRepositoryDelegationTestAdapterV01(process.env),
      runtime_instance_fingerprint: `sha256:${"a".repeat(64)}`,
      runtime_generation_fingerprint: `sha256:${"b".repeat(64)}`,
      repository_execution_dependencies: { platform: "darwin" },
    });
    const zeroEffectBefore = {
      runs: count(db, "autonomy_runs"),
      attachments: count(db, "vnext_repository_execution_attachments"),
      decisions: count(db, "vnext_repository_execution_decision_requests"),
      results: countWhere(db, "vnext_core_records", "record_kind = 'run_receipt'"),
      proposals: countWhere(db, "vnext_core_records", "record_kind = 'run_assessment_proposal'"),
    };
    const readRestarted = () => readRepositoryRunResumeEligibilityV01(db, {
      config,
      generated_at: "2026-08-04T02:00:21.000Z",
    }, {
      ...repositoryResumeObserversV01(restarted),
      platform: "darwin",
    });
    let ready = await readRestarted();
    assert.equal(ready.status, "resume_ready", JSON.stringify(ready));
    assert.equal(ready.authority.starts_or_resumes_worker, false);
    assert.equal(ready.authority.writes_database, false);
    assert.equal(ready.last_confirmed_operation?.certainty, "completed");
    const lifecycleReplaySource = db.prepare(
      `SELECT payload_json FROM autonomy_run_events
        WHERE run_id = ? AND json_extract(payload_json, '$.event_kind') = 'work_checkpoint'
        ORDER BY rowid DESC LIMIT 1`,
    ).pluck().get(started.run_id) as string;
    const replaySourcePayload = JSON.parse(lifecycleReplaySource) as {
      host_refs: NativeHostLifecycleEventV01["host_refs"];
    };
    const replayOperationRef = createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        run_id: started.run_id,
        operation: "exact-lifecycle-replay",
      }),
    );
    const replayEvent: NativeHostLifecycleEventV01 = {
      event_id: "native-host-event:exact-lifecycle-replay",
      run_id: started.run_id,
      state: "running",
      event_kind: "work_checkpoint",
      observed_at: "2026-08-04T02:00:21.500Z",
      coverage: "observed",
      host_refs: replaySourcePayload.host_refs,
      bounded_metadata: {
        checkpoint_kind: "file_change",
        phase: "declared",
        status: "active",
        operation_ref: replayOperationRef,
        certainty: "not_started",
        change_count: 0,
      },
    };
    const controller = [...(
      service as unknown as {
        controllers: Map<string, { report_event(event: NativeHostLifecycleEventV01): Promise<void> }>;
      }
    ).controllers.values()][0]!;
    // A new checkpoint can arrive during Git inspection, even without a folder binding.
    const delayedCheckpoint = await prepareRepositoryManagedResumeV01(db, { config }, restarted, {
      platform: "darwin",
      now: () => "2026-08-04T02:00:21.400Z",
      inspect_worktree: async (...args) => {
        const worktree = await inspectRepositoryWorktreeV01(...args);
        await controller.report_event(replayEvent);
        return worktree;
      },
    });
    assert.equal(delayedCheckpoint.status, "stale");
    await assertDecisionPreparationV01(delayedCheckpoint, "blocked");
    const lifecycleRowsAfterFirstAdmission = countWhere(
      db,
      "autonomy_run_events",
      `json_extract(payload_json, '$.event_id') = '${replayEvent.event_id}'`,
    );
    const checkpointsAfterFirstAdmission = countWhere(
      db,
      "vnext_repository_run_resume_checkpoints",
      `run_id = '${started.run_id}'`,
    );
    await controller.report_event(replayEvent);
    assert.equal(countWhere(
      db,
      "autonomy_run_events",
      `json_extract(payload_json, '$.event_id') = '${replayEvent.event_id}'`,
    ), lifecycleRowsAfterFirstAdmission);
    assert.equal(countWhere(
      db,
      "vnext_repository_run_resume_checkpoints",
      `run_id = '${started.run_id}'`,
    ), checkpointsAfterFirstAdmission);
    latestCheckpoint = listRepositoryRunResumeCheckpointsV01(db, {
      workspace_id: workspaceId,
      project_id: fixture.project_id,
      run_id: started.run_id,
    }).at(-1)!;
    ready = await readRestarted();
    assert.equal(ready.status, "resume_ready");
    const insertAttachmentRunCandidate = (
      label: string,
      status: "running" | "paused" | "completed" | "failed",
      updatedAt: string,
    ) => {
      const sourceRun = readAutonomyRunLedgerRecord(started.run_id, { db })!;
      const candidateRunId = `host-run:resume-candidate:${label}`;
      const candidateAttachmentId = createProtocolSha256V01(
        canonicalizeProtocolValueV01({ label, kind: "attachment" }),
      );
      const candidateBinding = createProtocolSha256V01(
        canonicalizeProtocolValueV01({ label, kind: "binding" }),
      );
      db.prepare(
        `INSERT INTO vnext_repository_execution_attachments (
           attachment_id, attachment_version, workspace_id, project_id,
           node_scope_fingerprint, physical_root_baseline_fingerprint,
           root_binding_fingerprint, task_context_packet_id,
           task_context_packet_fingerprint, current_work_fingerprint,
           project_execution_admission_fingerprint,
           worktree_observation_fingerprint, managed_run_state_fingerprint,
           binding_fingerprint, prepared_at, freshness_policy_json, lifecycle,
           stale_reason, lifecycle_updated_at, consumed_run_id
         )
         SELECT ?, attachment_version, workspace_id, project_id,
                node_scope_fingerprint, physical_root_baseline_fingerprint,
                root_binding_fingerprint, task_context_packet_id,
                task_context_packet_fingerprint, current_work_fingerprint,
                project_execution_admission_fingerprint,
                worktree_observation_fingerprint, managed_run_state_fingerprint,
                ?, prepared_at, freshness_policy_json, 'consumed', NULL, ?, ?
           FROM vnext_repository_execution_attachments WHERE attachment_id = ?`,
      ).run(
        candidateAttachmentId,
        candidateBinding,
        updatedAt,
        candidateRunId,
        fixture.attachment_id,
      );
      insertAutonomyRunLedgerRecord({
        ...sourceRun,
        run_id: candidateRunId,
        status,
        updated_at: updatedAt,
        finished_at: status === "completed" || status === "failed"
          ? updatedAt
          : null,
        metadata: {
          ...sourceRun.metadata,
          repository_attachment_id: candidateAttachmentId,
          repository_attachment_binding_fingerprint: candidateBinding,
        },
      }, [], [], { db });
      return {
        run_id: candidateRunId,
        attachment_id: candidateAttachmentId,
        remove: () => {
          db.prepare("DELETE FROM autonomy_runs WHERE run_id = ?").run(
            candidateRunId,
          );
          db.prepare(
            "DELETE FROM vnext_repository_execution_attachments WHERE attachment_id = ?",
          ).run(candidateAttachmentId);
        },
      };
    };

    // The unique live run is behind the old 64-row window. A newer terminal
    // run must neither hide it nor truncate validation of even older history.
    db.exec("SAVEPOINT resume_history_test");
    try {
      const changes = () => db.prepare("SELECT total_changes()").pluck().get();
      const addTerminal = (index: number) => insertAttachmentRunCandidate(
        `past-${index}`, "completed", "2026-08-04T02:09:00.000Z",
      );
      for (let i = 1; i < 62; i++) addTerminal(i);
      for (const count of [63, 64, 65]) {
        addTerminal(count - 1);
        const before = changes();
        assert.equal(selectCanonicalRepositoryAttachmentRunV01(db, config)?.run_id, started.run_id);
        assert.equal((await readRestarted()).status, "resume_ready", `run count ${count}`);
        assert.equal(changes(), before);
        assert(db.inTransaction);
      }
      const rival = insertAttachmentRunCandidate("rival", "paused", "2026-08-04T02:10:00.000Z");
      assert.deepEqual((await readRestarted()).gaps, ["repository_resume_multiple_nonterminal_candidates"]);
      rival.remove();
      const oldest = insertAttachmentRunCandidate("oldest", "failed", "2026-08-04T01:00:00.000Z");
      db.prepare("UPDATE vnext_repository_execution_attachments SET consumed_run_id = ? WHERE attachment_id = ?")
        .run("host-run:unrelated", oldest.attachment_id);
      assert.deepEqual((await readRestarted()).gaps, ["repository_resume_checkpoint_attachment_binding_mismatch"]);
      oldest.remove();
      updateAutonomyRunLedgerFields(started.run_id, { status: "completed" }, { db });
      // Of the terminal runs tied by update time, run_id DESC breaks the tie.
      assert.equal(selectCanonicalRepositoryAttachmentRunV01(db, config)?.run_id, "host-run:resume-candidate:past-9");
      updateAutonomyRunLedgerFields(started.run_id, { status: "running" }, { db });
      for (let i = 65; i < MAX_REPOSITORY_ATTACHMENT_RUN_CANDIDATES_V01; i++) addTerminal(i);
      assert.equal(selectCanonicalRepositoryAttachmentRunV01(db, config)?.run_id, started.run_id);
      addTerminal(MAX_REPOSITORY_ATTACHMENT_RUN_CANDIDATES_V01);
      const before = changes();
      const limited = await readFolderResumeV01(db, fixture.root, restarted);
      assert.equal(limited.resume_eligibility?.status, "unavailable");
      assert.deepEqual(limited.resume_eligibility.gaps, ["repository_resume_run_candidate_bound_exceeded"]);
      assert.equal(limited.resume_request_binding, undefined);
      assert.equal(limited.current_situation, limited.resume_eligibility.summary);
      assert.deepEqual(limited.next_meaningful_action, {
        label: limited.resume_eligibility.next_action.label,
        reason: limited.resume_eligibility.next_action.reason,
        executes: false,
      });
      assert.equal(changes(), before);
    } finally {
      db.exec("ROLLBACK TO resume_history_test; RELEASE resume_history_test");
    }
    const reader = new Database(db.name, { readonly: true, fileMustExist: true });
    try {
      reader.pragma("query_only = ON");
      assert.equal(selectCanonicalRepositoryAttachmentRunV01(reader, config)?.run_id, started.run_id);
      assert.equal(reader.inTransaction, false);
    } finally {
      reader.close();
    }

    const newerTerminal = insertAttachmentRunCandidate(
      "newer-terminal",
      "completed",
      "2026-08-04T02:10:00.000Z",
    );
    assert.equal((await readRestarted()).status, "resume_ready");
    const selectedControllerRunIds: string[] = [];
    const olderActiveWithNewerTerminal = await readRepositoryRunResumeEligibilityV01(
      db,
      { config, generated_at: "2026-08-04T02:10:01.000Z" },
      {
        ...repositoryResumeObserversV01(restarted),
        read_controller: (_exactConfig, runId) => {
          selectedControllerRunIds.push(runId);
          return runId === started.run_id
            ? {
                owned: true,
                controller_generation: Number(
                  readAutonomyRunLedgerRecord(runId, { db })!.metadata
                    .controller_generation,
                ),
                runtime_instance_fingerprint: runtimeInstance,
                runtime_generation_fingerprint: runtimeGeneration,
              }
            : {
                owned: false,
                controller_generation: null,
                runtime_instance_fingerprint: null,
                runtime_generation_fingerprint: null,
              };
        },
        platform: "darwin",
      },
    );
    assert.equal(olderActiveWithNewerTerminal.status, "active_owned");
    assert.deepEqual(selectedControllerRunIds, [started.run_id]);
    const wrongCandidateController = await readRepositoryRunResumeEligibilityV01(
      db,
      { config, generated_at: "2026-08-04T02:10:02.000Z" },
      {
        ...repositoryResumeObserversV01(restarted),
        read_controller: (_exactConfig, runId) => ({
          owned: runId === newerTerminal.run_id,
          controller_generation: runId === newerTerminal.run_id ? 1 : null,
          runtime_instance_fingerprint:
            runId === newerTerminal.run_id ? runtimeInstance : null,
          runtime_generation_fingerprint:
            runId === newerTerminal.run_id ? runtimeGeneration : null,
        }),
        platform: "darwin",
      },
    );
    assert.equal(wrongCandidateController.status, "resume_ready");
    updateAutonomyRunLedgerFields(started.run_id, { status: "paused" }, { db });
    assert.equal((await readRestarted()).status, "resume_ready");
    updateAutonomyRunLedgerFields(started.run_id, { status: "running" }, { db });

    updateAutonomyRunLedgerFields(newerTerminal.run_id, {
      status: "running",
      finished_at: null,
    }, { db });
    assert.equal((await readRestarted()).status, "unavailable");
    updateAutonomyRunLedgerFields(newerTerminal.run_id, {
      status: "completed",
      finished_at: "2026-08-04T02:10:00.000Z",
    }, { db });
    newerTerminal.remove();

    const originalRunForCandidateRelations = readAutonomyRunLedgerRecord(
      started.run_id,
      { db },
    )!;
    updateAutonomyRunLedgerFields(started.run_id, {
      metadata: {
        ...originalRunForCandidateRelations.metadata,
        repository_attachment_id: `sha256:${"0".repeat(64)}`,
      },
    }, { db });
    assert.equal((await readRestarted()).status, "unavailable");
    updateAutonomyRunLedgerFields(started.run_id, {
      metadata: {
        ...originalRunForCandidateRelations.metadata,
        repository_attachment_binding_fingerprint: `sha256:${"1".repeat(64)}`,
      },
    }, { db });
    assert.equal((await readRestarted()).status, "unavailable");
    updateAutonomyRunLedgerFields(started.run_id, {
      metadata: originalRunForCandidateRelations.metadata,
    }, { db });

    updateAutonomyRunLedgerFields(started.run_id, {
      status: "completed",
      finished_at: "2026-08-04T02:11:00.000Z",
    }, { db });
    const secondTerminal = insertAttachmentRunCandidate(
      "second-terminal",
      "failed",
      "2026-08-04T02:12:00.000Z",
    );
    assert.equal((await readRestarted()).status, "terminal");
    const consumedRunId = db.prepare(
      "SELECT consumed_run_id FROM vnext_repository_execution_attachments WHERE attachment_id = ?",
    ).pluck().get(secondTerminal.attachment_id) as string;
    db.prepare(
      "UPDATE vnext_repository_execution_attachments SET consumed_run_id = ? WHERE attachment_id = ?",
    ).run("host-run:wrong-terminal-consumer", secondTerminal.attachment_id);
    assert.equal((await readRestarted()).status, "unavailable");
    db.prepare(
      "UPDATE vnext_repository_execution_attachments SET consumed_run_id = ? WHERE attachment_id = ?",
    ).run(consumedRunId, secondTerminal.attachment_id);
    secondTerminal.remove();
    updateAutonomyRunLedgerFields(started.run_id, {
      status: "running",
      finished_at: null,
    }, { db });
    const publicEligibility = JSON.stringify(ready);
    assert(
      Buffer.byteLength(publicEligibility, "utf8") <=
        REPOSITORY_RUN_RESUME_LIMITS_V01.public_serialized_bytes,
    );
    for (const forbidden of [
      "provider_thread_ref",
      "last_turn_ref",
      "operation_ref",
      "worktree_observation_fingerprint",
      fixture.root,
    ]) {
      assert.equal(publicEligibility.includes(forbidden), false, forbidden);
    }
    assert.equal(
      (await inspectRepositoryWorktreeV01(fixture.root)).observation_fingerprint,
      db.prepare(
        `SELECT worktree_observation_fingerprint
           FROM vnext_repository_run_resume_checkpoints
          WHERE run_id = ? ORDER BY effect_ledger_high_water_mark DESC LIMIT 1`,
      ).pluck().get(started.run_id),
    );
    assert.notEqual(
      (await inspectRepositoryWorktreeV01(fixture.root)).observation_fingerprint,
      readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.worktree_observation_fingerprint,
    );

    selectProjectV01(db, workspaceId, browserProjectId);
    assert.deepEqual(await readRestarted(), ready);
    const folder = await readFolderResumeV01(db, fixture.root, restarted);
    assert.equal(folder.resume_eligibility?.status, "resume_ready");
    assert(folder.resume_request_binding);
    for (const privateValue of [workspaceId, fixture.project_id, started.run_id, fixture.attachment_id,
      admittedCheckpoints.at(-1)!.checkpoint_fingerprint, fixture.root]) {
      assert.equal(JSON.stringify(folder).includes(privateValue), false);
    }
    assert.deepEqual({
      runs: count(db, "autonomy_runs"),
      attachments: count(db, "vnext_repository_execution_attachments"),
      decisions: count(db, "vnext_repository_execution_decision_requests"),
      results: countWhere(db, "vnext_core_records", "record_kind = 'run_receipt'"),
      proposals: countWhere(db, "vnext_core_records", "record_kind = 'run_assessment_proposal'"),
    }, zeroEffectBefore);

    const driftPath = path.join(fixture.root, "after-safe-checkpoint.txt");
    writeFileSync(driftPath, "drift\n", "utf8");
    assert.equal((await readRestarted()).status, "stale");
    assert.equal((await readFolderResumeV01(db, fixture.root, restarted)).resume_request_binding, undefined);
    rmSync(driftPath);
    assert.equal((await readRestarted()).status, "resume_ready");
    const changes = () => db.prepare("SELECT total_changes()").pluck().get();
    const changesBeforeMismatch = changes();
    const prior = await prepareRepositoryManagedResumeV01(
      db,
      { config, expected_resume_request_binding: repositoryResumeRequestBindingV01(admittedCheckpoints[0]!) },
      restarted,
      { now: () => "2026-08-04T02:00:21.800Z", platform: "darwin" },
    );
    assert.equal(prior.status, "stale");
    await assertDecisionPreparationV01(prior, "blocked");
    assert.equal(changes(), changesBeforeMismatch);
    const resumePreparation = await prepareRepositoryManagedResumeV01(
      db,
      { config, expected_resume_request_binding: folder.resume_request_binding },
      restarted,
      { now: () => "2026-08-04T02:00:21.900Z", platform: "darwin" },
    );
    assert.equal(resumePreparation.status, "decision_required");
    assert.equal(resumePreparation.authority.worker_started, false);
    assert(resumePreparation.decision_request);
    const replacementRuntime = new LiveNativeHostRunServiceV01({
      open_database: () => openDatabaseV01(),
      adapter_factory: () => createCanonicalRepositoryDelegationTestAdapterV01(process.env),
      runtime_instance_fingerprint: `sha256:${"f".repeat(64)}`,
      runtime_generation_fingerprint: `sha256:${"e".repeat(64)}`,
      repository_execution_dependencies: { platform: "darwin" },
    });
    try {
      // The request itself can also acquire a grant while a different runtime waits.
      const pending = resumePreparation.decision_request;
      const delayedRuntime = await prepareRepositoryManagedResumeV01(db, { config }, replacementRuntime, {
        now: () => "2026-08-04T02:00:21.909Z", platform: "darwin",
        inspect_worktree: async (...args) => {
          const worktree = await inspectRepositoryWorktreeV01(...args);
          grantFromBrowserConnectionV01(db, pending, "2026-08-04T02:00:21.905Z");
          return worktree;
        },
      });
      await assertDecisionPreparationV01(delayedRuntime, "blocked");
      assert.equal(readRepositoryExecutionDecisionRequestV01(db, pending.request_fingerprint)?.status, "granted");
      // The same checkpoint can acquire a new grant bound to another runtime.
      const grant = await assertDelayedPreparationV01(db, (inspect_worktree) =>
        prepareRepositoryManagedResumeV01(db, { config }, restarted, {
          now: () => db.inTransaction ? "2026-08-04T02:00:21.950Z" : "2026-08-04T02:00:21.910Z",
          platform: "darwin", inspect_worktree,
        }), (writer) => prepareRepositoryManagedResumeV01(writer, { config }, replacementRuntime, {
          now: () => "2026-08-04T02:00:21.925Z", platform: "darwin",
        }), "2026-08-04T02:00:21.940Z");
      assert.equal(grant.requested_at, "2026-08-04T02:00:21.925Z");
      assert.equal(grant.expires_at, "2026-08-04T02:15:21.925Z");
      assert.equal(readRepositoryExecutionDecisionRequestV01(db, resumePreparation.decision_request.request_fingerprint)?.status, "superseded");
      const backdated = await prepareRepositoryManagedResumeV01(db, { config }, restarted, {
        now: () => "2026-08-04T02:00:21.935Z", platform: "darwin",
      });
      await assertDecisionPreparationV01(backdated, "blocked");
      await assertPreparationExpiryV01(db, grant, (now) =>
        prepareRepositoryManagedResumeV01(db, { config }, replacementRuntime, { now, platform: "darwin" }), "past");
      assert.equal(countWhere(db, "vnext_repository_managed_resume_attempts", `run_id = '${started.run_id}'`), 0);
    } finally {
      await replacementRuntime.shutdown();
    }
    assert.equal((await prepareRepositoryManagedResumeV01(
      db,
      { config },
      restarted,
      { now: () => "2026-08-04T02:00:21.950Z", platform: "linux" },
    )).status, "unsupported");

    const unsupported = await readRepositoryRunResumeEligibilityV01(db, {
      config,
      generated_at: "2026-08-04T02:00:22.000Z",
    }, {
      read_controller: () => ({
        owned: false,
        controller_generation: null,
        runtime_instance_fingerprint: null,
        runtime_generation_fingerprint: null,
      }),
      read_capability: () => ({
        ...restarted.readCapabilityContractV01(),
        resumable_after_detach: false,
      }),
      platform: "darwin",
    });
    assert.equal(unsupported.status, "unsupported");

    const run = readAutonomyRunLedgerRecord(started.run_id, { db });
    assert(run);
    const originalMetadata = run.metadata;
    for (const metadata of [
      { ...originalMetadata, host_thread_ref: null },
      { ...originalMetadata, host_turn_ref: null },
      { ...originalMetadata, host_thread_ref: { malformed: true } },
    ]) {
      updateAutonomyRunLedgerFields(started.run_id, { metadata }, { db });
      assert.equal((await readRestarted()).status, "unsupported");
    }
    for (const metadata of [
      {
        ...originalMetadata,
        repository_execution_envelope_fingerprint: `sha256:${"d".repeat(64)}`,
      },
      { ...originalMetadata, adapter_version: "drifted-adapter.v0.1" },
      { ...originalMetadata, capability_version: "drifted-capability.v0.1" },
      { ...originalMetadata, packet_fingerprint: `sha256:${"e".repeat(64)}` },
    ]) {
      updateAutonomyRunLedgerFields(started.run_id, { metadata }, { db });
      assert.equal((await readRestarted()).status, "stale");
    }
    updateAutonomyRunLedgerFields(started.run_id, {
      status: "waiting_for_approval",
      metadata: { ...originalMetadata, pending_approval: { malformed: true } },
    }, { db });
    assert.equal((await readRestarted()).status, "reconciliation_required");
    updateAutonomyRunLedgerFields(started.run_id, {
      status: "running",
      metadata: originalMetadata,
    }, { db });

    const conflictRunId = "host-run:resume-eligibility-conflict";
    insertAutonomyRunLedgerRecord({
      ...run,
      run_id: conflictRunId,
      status: "running",
      metadata: {
        ...run.metadata,
        invocation_origin: "interactive",
      },
    }, [], [], { db });
    const conflict = await readRestarted();
    assert.equal(conflict.status, "stale");
    assert.deepEqual(conflict.gaps, ["conflicting_managed_run"]);
    db.prepare("DELETE FROM autonomy_runs WHERE run_id = ?").run(conflictRunId);
    assert.equal((await readRestarted()).status, "resume_ready");

    const baselineIdentity = db.prepare(
      `SELECT filesystem_object_identity
         FROM vnext_physical_root_baselines
        WHERE workspace_id = ? AND project_id = ?`,
    ).pluck().get(workspaceId, fixture.project_id) as string;
    db.prepare(
      `UPDATE vnext_physical_root_baselines
          SET filesystem_object_identity = ?
        WHERE workspace_id = ? AND project_id = ?`,
    ).run(`${baselineIdentity}:drift`, workspaceId, fixture.project_id);
    assert.equal((await readRestarted()).status, "stale");
    db.prepare(
      `UPDATE vnext_physical_root_baselines
          SET filesystem_object_identity = ?
        WHERE workspace_id = ? AND project_id = ?`,
    ).run(baselineIdentity, workspaceId, fixture.project_id);

    const rootBinding = db.prepare(
      `SELECT normalized_root FROM vnext_project_root_bindings
        WHERE workspace_id = ? AND project_id = ?`,
    ).pluck().get(workspaceId, fixture.project_id) as string;
    db.prepare(
      `UPDATE vnext_project_root_bindings SET normalized_root = ?
        WHERE workspace_id = ? AND project_id = ?`,
    ).run(`${rootBinding}-drift`, workspaceId, fixture.project_id);
    assert.equal((await readRestarted()).status, "stale");
    db.prepare(
      `UPDATE vnext_project_root_bindings SET normalized_root = ?
        WHERE workspace_id = ? AND project_id = ?`,
    ).run(rootBinding, workspaceId, fixture.project_id);

    const multipleBasis = {
      ...latestCheckpoint,
      operation_ref: `sha256:${"f".repeat(64)}`,
    };
    const { checkpoint_fingerprint: _multiplePrior, ...multipleMaterial } =
      multipleBasis;
    const multipleCheckpoint = {
      ...multipleMaterial,
      checkpoint_fingerprint: createProtocolSha256V01(
        canonicalizeProtocolValueV01(multipleMaterial),
      ),
    };
    const ambiguous = await prepareRepositoryManagedResumeV01(db, { config }, restarted, {
      now: () => "2026-08-04T02:16:00.000Z", platform: "darwin",
      inspect_worktree: async (...args) => {
        const worktree = await inspectRepositoryWorktreeV01(...args);
        db.transaction(() => {
          assert.equal(insertRepositoryRunResumeCheckpointInsideTransactionV01(db, multipleCheckpoint), "inserted");
        }).immediate();
        return worktree;
      },
    });
    assert.equal(ambiguous.status, "stale");
    await assertDecisionPreparationV01(ambiguous, "blocked");
    assert.equal((await readRestarted()).status, "reconciliation_required");
    db.prepare(
      "DELETE FROM vnext_repository_run_resume_checkpoints WHERE checkpoint_fingerprint = ?",
    ).run(multipleCheckpoint.checkpoint_fingerprint);

    db.prepare(
      `UPDATE vnext_repository_run_resume_checkpoints
          SET provider_thread_ref_json = '{"malformed":true}'
        WHERE checkpoint_fingerprint = ?`,
    ).run(latestCheckpoint.checkpoint_fingerprint);
    assert.equal((await readRestarted()).status, "reconciliation_required");
    db.prepare(
      `UPDATE vnext_repository_run_resume_checkpoints
          SET provider_thread_ref_json = ?
        WHERE checkpoint_fingerprint = ?`,
    ).run(
      JSON.stringify(latestCheckpoint.provider_thread_ref),
      latestCheckpoint.checkpoint_fingerprint,
    );

    const checkpointsBeforeHistoryDeletion =
      listRepositoryRunResumeCheckpointsV01(db, {
        workspace_id: workspaceId,
        project_id: fixture.project_id,
        run_id: started.run_id,
      });
    db.prepare(
      "DELETE FROM vnext_repository_run_resume_checkpoints WHERE run_id = ?",
    ).run(started.run_id);
    assert.equal((await readRestarted()).status, "reconciliation_required");
    db.exec("BEGIN IMMEDIATE");
    for (const checkpoint of checkpointsBeforeHistoryDeletion) {
      assert.equal(
        insertRepositoryRunResumeCheckpointInsideTransactionV01(db, checkpoint),
        "inserted",
      );
    }
    db.exec("COMMIT");
    assert.equal((await readRestarted()).status, "resume_ready");

    const appendTerminalLifecycle = (
      label: string,
      certainty: "completed" | "failed" | "cancelled",
      includeDeclaration = true,
    ) => {
      const current = readAutonomyRunLedgerRecord(started.run_id, { db })!;
      const step = current.steps[0]!;
      const operationRef = createProtocolSha256V01(
        canonicalizeProtocolValueV01({ run_id: started.run_id, label }),
      );
      const lifecycleEventIds: string[] = [];
      const phases = includeDeclaration
        ? ["declared", "started", "completed"]
        : ["started", "completed"];
      for (const [index, phase] of phases.entries()) {
        const lifecycleEventId = `native-host-event:${label}:${phase}`;
        lifecycleEventIds.push(lifecycleEventId);
        appendAutonomyRunLedgerEvent(buildAutonomyRunEventRecord({
          run_id: started.run_id,
          step_id: step.step_id,
          event_type: "host_event_observed",
          status: "running",
          message: "A bounded native-host lifecycle event was admitted.",
          payload: {
            event_id: lifecycleEventId,
            event_kind: "work_checkpoint",
            checkpoint: {
              kind: "command_execution",
              phase,
              status: phase === "completed" ? certainty : "active",
              operation_ref: operationRef,
              certainty: phase === "declared"
                ? "not_started"
                : phase === "started"
                  ? "started"
                  : certainty,
              change_count: null,
            },
            control_revision: Number(current.metadata.control_revision),
            controller_generation: Number(current.metadata.controller_generation),
            runtime_instance_fingerprint: runtimeInstance,
            runtime_generation_fingerprint: runtimeGeneration,
            raw_protocol_persisted: false,
          },
          created_at: `2026-08-04T02:00:${30 + index}.000Z`,
        }), { db });
      }
      return {
        event_ids: lifecycleEventIds,
        admission: {
          config,
          run_id: started.run_id,
          lifecycle_event_id: lifecycleEventIds.at(-1)!,
          controller_generation: Number(current.metadata.controller_generation),
          runtime_instance_fingerprint: runtimeInstance,
          runtime_generation_fingerprint: runtimeGeneration,
          expected_run_control_revision: Number(current.metadata.control_revision),
          expected_step_control_revision: Number(step.output.control_revision),
          operation_ref: operationRef,
          operation_class: "command_execution" as const,
          checkpoint_phase: "post_operation" as const,
          operation_certainty: certainty,
          observed_at: "2026-08-04T02:00:33.000Z",
        },
      };
    };
    const removeLifecycleEvents = (eventIds: string[]) => {
      for (const lifecycleEventId of eventIds) {
        db.prepare(
          "DELETE FROM autonomy_run_events WHERE json_extract(payload_json, '$.event_id') = ?",
        ).run(lifecycleEventId);
      }
    };
    const admissionDependencies = {
      read_capability: () => service.readCapabilityContractV01(),
      platform: "darwin" as const,
    };

    const failedBoundary = appendTerminalLifecycle(
      "failed-boundary",
      "failed",
      false,
    );
    await admitRepositoryRunResumeCheckpointV01(
      db,
      failedBoundary.admission,
      admissionDependencies,
    );
    assert.equal((await readRestarted()).last_confirmed_operation?.certainty, "failed");

    const cancelledBoundary = appendTerminalLifecycle(
      "cancelled-boundary",
      "cancelled",
      false,
    );
    await admitRepositoryRunResumeCheckpointV01(
      db,
      cancelledBoundary.admission,
      admissionDependencies,
    );
    assert.equal(
      (await readRestarted()).last_confirmed_operation?.certainty,
      "cancelled",
    );

    const finalCompletedBoundary = appendTerminalLifecycle(
      "final-completed-boundary",
      "completed",
    );
    await admitRepositoryRunResumeCheckpointV01(
      db,
      finalCompletedBoundary.admission,
      admissionDependencies,
    );
    assert.equal(
      (await readRestarted()).last_confirmed_operation?.certainty,
      "completed",
    );

    await assert.rejects(
      admitRepositoryRunResumeCheckpointV01(db, {
        ...finalCompletedBoundary.admission,
        controller_generation:
          finalCompletedBoundary.admission.controller_generation - 1,
      }, admissionDependencies),
    );

    // A later effect can invalidate the observed boundary before its checkpoint exists.
    let noPostState!: ReturnType<typeof appendTerminalLifecycle>;
    const staleBoundary = await prepareRepositoryManagedResumeV01(db, { config }, restarted, {
      now: () => "2026-08-04T02:16:00.000Z", platform: "darwin",
      inspect_worktree: async (...args) => {
        const worktree = await inspectRepositoryWorktreeV01(...args);
        noPostState = appendTerminalLifecycle("missing-post-state", "completed");
        return worktree;
      },
    });
    assert.equal(staleBoundary.status, "stale");
    await assertDecisionPreparationV01(staleBoundary, "blocked");
    await assert.rejects(
      admitRepositoryRunResumeCheckpointV01(db, noPostState.admission, {
        ...admissionDependencies,
        inspect_worktree: async () => ({
          observation_version: "repository_worktree_observation.v0.1",
          status: "unavailable" as const,
          repository_kind: "unknown" as const,
          reason: "deterministic_post_state_unavailable",
          observed_at: "2026-08-04T02:00:34.000Z",
          observation_fingerprint: `sha256:${"1".repeat(64)}`,
        }),
      }),
    );
    assert.equal((await readRestarted()).status, "reconciliation_required");
    removeLifecycleEvents(noPostState.event_ids);
    assert.equal((await readRestarted()).status, "resume_ready");

    const persistenceFailure = appendTerminalLifecycle(
      "persistence-failure",
      "completed",
    );
    await assert.rejects(
      admitRepositoryRunResumeCheckpointV01(db, persistenceFailure.admission, {
        ...admissionDependencies,
        before_checkpoint_insert: () => {
          throw new Error("deterministic_checkpoint_persistence_failure");
        },
      }),
    );
    assert.equal((await readRestarted()).status, "reconciliation_required");
    removeLifecycleEvents(persistenceFailure.event_ids);
    assert.equal((await readRestarted()).status, "resume_ready");

    const admissionRace = appendTerminalLifecycle("admission-race", "completed");
    const beforeRace = readAutonomyRunLedgerRecord(started.run_id, { db })!;
    await assert.rejects(
      admitRepositoryRunResumeCheckpointV01(db, admissionRace.admission, {
        ...admissionDependencies,
        before_checkpoint_transaction: () => {
          updateAutonomyRunLedgerFields(started.run_id, {
            metadata: {
              ...beforeRace.metadata,
              control_revision: Number(beforeRace.metadata.control_revision) + 1,
            },
          }, { db });
        },
      }),
    );
    updateAutonomyRunLedgerFields(started.run_id, {
      metadata: beforeRace.metadata,
    }, { db });
    assert.equal((await readRestarted()).status, "reconciliation_required");
    removeLifecycleEvents(admissionRace.event_ids);
    assert.equal((await readRestarted()).status, "resume_ready");

    const declaredRun = readAutonomyRunLedgerRecord(started.run_id, { db })!;
    const declaredStep = declaredRun.steps[0]!;
    const declaredOperationRef = createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        run_id: started.run_id,
        label: "definitely-not-started",
      }),
    );
    const declaredLifecycleEventId =
      "native-host-event:definitely-not-started:declared";
    appendAutonomyRunLedgerEvent(buildAutonomyRunEventRecord({
      run_id: started.run_id,
      step_id: declaredStep.step_id,
      event_type: "host_event_observed",
      status: "running",
      message: "A bounded native-host lifecycle event was admitted.",
      payload: {
        event_id: declaredLifecycleEventId,
        event_kind: "work_checkpoint",
        checkpoint: {
          kind: "file_change",
          phase: "declared",
          status: "active",
          operation_ref: declaredOperationRef,
          certainty: "not_started",
          change_count: 1,
        },
        control_revision: Number(declaredRun.metadata.control_revision),
        controller_generation: Number(declaredRun.metadata.controller_generation),
        runtime_instance_fingerprint: runtimeInstance,
        runtime_generation_fingerprint: runtimeGeneration,
        raw_protocol_persisted: false,
      },
      created_at: "2026-08-04T02:00:36.000Z",
    }), { db });
    await admitRepositoryRunResumeCheckpointV01(db, {
      config,
      run_id: started.run_id,
      lifecycle_event_id: declaredLifecycleEventId,
      controller_generation: Number(declaredRun.metadata.controller_generation),
      runtime_instance_fingerprint: runtimeInstance,
      runtime_generation_fingerprint: runtimeGeneration,
      expected_run_control_revision: Number(declaredRun.metadata.control_revision),
      expected_step_control_revision: Number(declaredStep.output.control_revision),
      operation_ref: declaredOperationRef,
      operation_class: "file_change",
      checkpoint_phase: "declared_pre_start",
      operation_certainty: "not_started",
      observed_at: "2026-08-04T02:00:36.000Z",
    }, admissionDependencies);
    assert.equal(
      (await readRestarted()).last_confirmed_operation?.certainty,
      "not_started",
    );

    type GrammarEventV01 = {
      operation: string;
      phase: "declared" | "started" | "completed" | "future_phase";
      certainty:
        | "not_started"
        | "started"
        | "completed"
        | "failed"
        | "cancelled"
        | "waiting_for_approval"
        | "future_certainty";
      operation_class?: "command_execution" | "file_change";
      step_id?: string;
      lifecycle_event_id?: string;
      controller_generation?: number;
    };
    const foreignStepId = db.prepare(
      "SELECT step_id FROM autonomy_run_steps WHERE run_id <> ? ORDER BY step_id LIMIT 1",
    ).pluck().get(started.run_id) as string;
    assert.equal(typeof foreignStepId, "string");
    const assertRejectedGrammarV01 = async (
      label: string,
      sequence: GrammarEventV01[],
      boundaryIndex = sequence.length - 1,
    ) => {
      const current = readAutonomyRunLedgerRecord(started.run_id, { db })!;
      const step = current.steps[0]!;
      const insertedEventIds: string[] = [];
      const operationRefs = new Map<string, string>();
      for (const [index, candidate] of sequence.entries()) {
        const operationRef = operationRefs.get(candidate.operation) ??
          createProtocolSha256V01(canonicalizeProtocolValueV01({
            label,
            operation: candidate.operation,
          }));
        operationRefs.set(candidate.operation, operationRef);
        const lifecycleEventId = candidate.lifecycle_event_id ??
          `native-host-event:grammar:${label}:${index}`;
        const event = buildAutonomyRunEventRecord({
          run_id: started.run_id,
          step_id: candidate.step_id ?? step.step_id,
          event_type: "host_event_observed",
          status: "running",
          message: "A bounded native-host lifecycle event was admitted.",
          payload: {
            event_id: lifecycleEventId,
            event_kind: "work_checkpoint",
            checkpoint: {
              kind: candidate.operation_class ?? "command_execution",
              phase: candidate.phase,
              status: candidate.phase === "completed" ? "completed" : "active",
              operation_ref: operationRef,
              certainty: candidate.certainty,
              change_count: null,
            },
            control_revision: Number(current.metadata.control_revision),
            controller_generation: candidate.controller_generation ??
              Number(current.metadata.controller_generation),
            runtime_instance_fingerprint: runtimeInstance,
            runtime_generation_fingerprint: runtimeGeneration,
            raw_protocol_persisted: false,
          },
          created_at: `2026-08-04T02:${20 + boundaryIndex}:${
            String(index).padStart(2, "0")
          }.000Z`,
        });
        insertedEventIds.push(event.event_id);
        appendAutonomyRunLedgerEvent(event, { db });
      }
      const boundary = sequence[boundaryIndex]!;
      const operationRef = operationRefs.get(boundary.operation)!;
      await assert.rejects(admitRepositoryRunResumeCheckpointV01(db, {
        config,
        run_id: started.run_id,
        lifecycle_event_id: boundary.lifecycle_event_id ??
          `native-host-event:grammar:${label}:${boundaryIndex}`,
        controller_generation: Number(current.metadata.controller_generation),
        runtime_instance_fingerprint: runtimeInstance,
        runtime_generation_fingerprint: runtimeGeneration,
        expected_run_control_revision: Number(current.metadata.control_revision),
        expected_step_control_revision: Number(step.output.control_revision),
        operation_ref: operationRef,
        operation_class: boundary.operation_class ?? "command_execution",
        checkpoint_phase: boundary.phase === "declared"
          ? "declared_pre_start"
          : "post_operation",
        operation_certainty: boundary.certainty === "not_started"
          ? "not_started"
          : ["completed", "failed", "cancelled"].includes(boundary.certainty)
            ? boundary.certainty as "completed" | "failed" | "cancelled"
            : "completed",
        observed_at: "2026-08-04T02:59:59.000Z",
      }, admissionDependencies));
      assert.equal((await readRestarted()).status, "reconciliation_required");
      for (const eventId of insertedEventIds) {
        db.prepare("DELETE FROM autonomy_run_events WHERE event_id = ?").run(eventId);
      }
      assert.equal((await readRestarted()).status, "resume_ready");
    };

    await assertRejectedGrammarV01("terminal-without-start", [
      { operation: "one", phase: "completed", certainty: "completed" },
    ]);
    await assertRejectedGrammarV01("start-without-terminal", [
      { operation: "one", phase: "started", certainty: "started" },
      { operation: "boundary", phase: "declared", certainty: "not_started" },
    ]);
    await assertRejectedGrammarV01("duplicate-start", [
      { operation: "one", phase: "started", certainty: "started" },
      { operation: "one", phase: "started", certainty: "started" },
      { operation: "one", phase: "completed", certainty: "completed" },
    ]);
    await assertRejectedGrammarV01("duplicate-terminal", [
      { operation: "one", phase: "started", certainty: "started" },
      { operation: "one", phase: "completed", certainty: "completed" },
      { operation: "one", phase: "completed", certainty: "completed" },
    ]);
    await assertRejectedGrammarV01("terminal-before-start", [
      { operation: "one", phase: "completed", certainty: "completed" },
      { operation: "one", phase: "started", certainty: "started" },
      { operation: "one", phase: "completed", certainty: "completed" },
    ]);
    await assertRejectedGrammarV01("duplicate-declaration", [
      { operation: "one", phase: "declared", certainty: "not_started" },
      { operation: "one", phase: "declared", certainty: "not_started" },
    ]);
    await assertRejectedGrammarV01("repeated-lifecycle-event-id", [
      {
        operation: "one",
        phase: "declared",
        certainty: "not_started",
        lifecycle_event_id: "native-host-event:grammar:repeated-id",
      },
      {
        operation: "two",
        phase: "declared",
        certainty: "not_started",
        lifecycle_event_id: "native-host-event:grammar:repeated-id",
      },
    ]);
    await assertRejectedGrammarV01("operation-class-drift", [
      {
        operation: "one",
        operation_class: "command_execution",
        phase: "declared",
        certainty: "not_started",
      },
      {
        operation: "one",
        operation_class: "file_change",
        phase: "started",
        certainty: "started",
      },
      {
        operation: "one",
        operation_class: "file_change",
        phase: "completed",
        certainty: "completed",
      },
    ]);
    await assertRejectedGrammarV01("operation-step-drift", [
      { operation: "one", phase: "declared", certainty: "not_started" },
      {
        operation: "one",
        phase: "started",
        certainty: "started",
        step_id: foreignStepId,
      },
      {
        operation: "one",
        phase: "completed",
        certainty: "completed",
        step_id: foreignStepId,
      },
    ]);
    await assertRejectedGrammarV01("operation-generation-drift", [
      { operation: "one", phase: "declared", certainty: "not_started" },
      {
        operation: "one",
        phase: "started",
        certainty: "started",
        controller_generation: Number(declaredRun.metadata.controller_generation) + 1,
      },
      {
        operation: "one",
        phase: "completed",
        certainty: "completed",
        controller_generation: Number(declaredRun.metadata.controller_generation) + 1,
      },
    ]);
    await assertRejectedGrammarV01("phase-certainty-mismatch", [
      { operation: "one", phase: "started", certainty: "completed" },
      { operation: "boundary", phase: "declared", certainty: "not_started" },
    ]);
    await assertRejectedGrammarV01("approval-is-not-terminal", [
      {
        operation: "one",
        phase: "completed",
        certainty: "waiting_for_approval",
      },
      { operation: "boundary", phase: "declared", certainty: "not_started" },
    ]);
    await assertRejectedGrammarV01("unknown-future-phase", [
      { operation: "one", phase: "future_phase", certainty: "future_certainty" },
      { operation: "boundary", phase: "declared", certainty: "not_started" },
    ]);
    await assertRejectedGrammarV01("later-lifecycle-activity", [
      { operation: "boundary", phase: "declared", certainty: "not_started" },
      { operation: "later", phase: "declared", certainty: "not_started" },
    ], 0);

    updateAutonomyRunLedgerFields(started.run_id, {
      status: "waiting_for_approval",
      metadata: {
        ...run.metadata,
        pending_approval: {
          approval_version: "native_host_approval.v0.1",
          approval_id: "approval:resume-checkpoint",
          operation_class: "file_change",
          resource_summary: "One bounded file change",
          public_reason: "Review one bounded file change.",
          public_risk_summary: "The local repository may change.",
          available_decisions: ["approve_once", "decline", "cancel_run"],
          expires_at: null,
          control_revision: Number(run.metadata.control_revision),
          decision_submitted: false,
        },
      },
    }, { db });
    assert.equal((await readRestarted()).status, "approval_pending");
    const readOwnedApproval = (generation: number) =>
      readRepositoryRunResumeEligibilityV01(db, {
        config, generated_at: "2026-08-04T02:00:22.700Z",
      }, {
        read_controller: () => ({
          owned: true,
          controller_generation: generation,
          runtime_instance_fingerprint: runtimeInstance,
          runtime_generation_fingerprint: runtimeGeneration,
        }),
      });
    const ownerGeneration = Number(run.metadata.controller_generation);
    const ownedApproval = await readOwnedApproval(ownerGeneration);
    assert.equal(ownedApproval.status, "approval_pending");
    assert.equal(ownedApproval.run_state, "active");
    assert.deepEqual(ownedApproval.pending_approval, (await readRestarted()).pending_approval);
    assert.ok(ownedApproval.pending_approval);
    assert.equal(ownedApproval.next_action.kind, "review_approval");
    assert.equal(ownedApproval.next_action.executes, false);
    assert.equal((await readOwnedApproval(ownerGeneration + 1)).status, "reconciliation_required");
    assert.equal((await prepareRepositoryManagedResumeV01(
      db,
      { config },
      restarted,
      { now: () => "2026-08-04T02:00:22.700Z", platform: "darwin" },
    )).status, "approval_pending");
    const pendingApprovalRun = readAutonomyRunLedgerRecord(started.run_id, { db })!;
    updateAutonomyRunLedgerFields(started.run_id, {
      metadata: {
        ...pendingApprovalRun.metadata,
        repository_attachment_binding_fingerprint: `sha256:${"2".repeat(64)}`,
      },
    }, { db });
    assert.equal((await readRestarted()).status, "unavailable");
    updateAutonomyRunLedgerFields(started.run_id, {
      status: "running",
      metadata: run.metadata,
    }, { db });
    assert.equal((await readRestarted()).status, "resume_ready");

    updateAutonomyRunLedgerFields(started.run_id, {
      status: "completed",
      finished_at: "2026-08-04T02:00:23.000Z",
    }, { db });
    assert.equal((await readRestarted()).status, "terminal");
    assert.equal((await prepareRepositoryManagedResumeV01(
      db,
      { config },
      restarted,
      { now: () => "2026-08-04T02:00:23.100Z", platform: "darwin" },
    )).status, "terminal");
    updateAutonomyRunLedgerFields(started.run_id, {
      status: "running",
      finished_at: null,
    }, { db });

    const incompleteOperationRef = `sha256:${"c".repeat(64)}`;
    const incompleteEvent = buildAutonomyRunEventRecord({
      run_id: started.run_id,
      step_id: readAutonomyRunLedgerRecord(started.run_id, { db })!.steps[0]!.step_id,
      event_type: "host_event_observed",
      status: "running",
      message: "A bounded native-host lifecycle event was admitted.",
      payload: {
        event_id: "native-host-event:incomplete-resume-test",
        event_kind: "work_checkpoint",
        checkpoint: {
          kind: "file_change",
          phase: "started",
          status: "active",
          operation_ref: incompleteOperationRef,
          certainty: "started",
          change_count: 1,
        },
        control_revision: 2,
        controller_generation: Number(
          readAutonomyRunLedgerRecord(started.run_id, { db })!.metadata
            .controller_generation,
        ),
        runtime_instance_fingerprint: runtimeInstance,
        runtime_generation_fingerprint: runtimeGeneration,
        raw_protocol_persisted: false,
      },
      created_at: "2026-08-04T02:00:23.500Z",
    });
    appendAutonomyRunLedgerEvent(incompleteEvent, { db });
    assert.equal((await readRestarted()).status, "reconciliation_required");
    assert.equal((await prepareRepositoryManagedResumeV01(
      db,
      { config },
      restarted,
      { now: () => "2026-08-04T02:00:23.600Z", platform: "darwin" },
    )).status, "reconciliation_required");
    db.prepare("DELETE FROM autonomy_run_events WHERE event_id = ?").run(
      incompleteEvent.event_id,
    );
    assert.equal((await readRestarted()).status, "resume_ready");

    selectProjectV01(db, workspaceId, fixture.project_id);
    const credential = operatorCredentialV01(
      db,
      config,
      "2026-08-04T02:00:24.000Z",
    );
    updateAutonomyRunLedgerFields(started.run_id, { status: "paused" }, { db });
    const paused = readAutonomyRunLedgerRecord(started.run_id, { db })!;
    await assert.rejects(
      service.resume({
        config,
        run_ref: started.run_id,
        control_revision: Number(paused.metadata.control_revision),
        credential,
        clock: { now: () => "2026-08-04T02:00:25.000Z" },
      }),
      (error: unknown) =>
        error instanceof Error &&
        error.message === "live_host_repository_resume_not_supported",
    );
    return folder.resume_request_binding;
  } finally {
    delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
    await service.shutdown();
  }
}

function replaceDecisionsV01(
  db: Database.Database,
  scope: { workspace_id: string; project_id: string },
  at: (offset: number) => string,
) {
  const history = db.prepare(
    `SELECT request_fingerprint, status FROM vnext_repository_execution_decision_requests
      WHERE workspace_id = ? AND project_id = ? AND action = 'revoke_attachment'
      ORDER BY requested_at`,
  );
  const requests: string[] = [];
  for (let i = 0; i <= 64; i++) {
    const request = createRepositoryExecutionDecisionRequestV01(db, {
      workspace_id: scope.workspace_id, project_id: scope.project_id,
      action: "revoke_attachment", expected_state: { fixture_decision_index: i },
    }, { now: () => at(i) });
    requests.push(request.request_fingerprint);
    if (i === 16 || i === 17 || i === 18 || i === 64) {
      const granted = grantFromBrowserConnectionV01(db, request, at(i));
      assert.equal(granted.status, "granted");
      // The newest 16 superseded decisions and this grant must all fit.
      assert.deepEqual(history.all(scope.workspace_id, scope.project_id), requests.slice(-17).map(
        (request_fingerprint) => ({
          request_fingerprint,
          status: request_fingerprint === granted.request_fingerprint ? "granted" : "superseded",
        }),
      ));
    }
  }
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  return requests.at(-1)!;
}

type CompletedResumeV01 = { fixture: PreparedFixtureV01; runId: string; nextRunTimeMs: number };

async function assertRepositoryManagedResumeV01(
  db: Database.Database,
  workspaceId: string,
  browserProjectId: string,
  otherResumeBinding: string,
): Promise<CompletedResumeV01> {
  const fixture = await createPreparedFixtureV01(
    db,
    "explicit-resume-repository",
    "Explicit Resume Repository",
    "2026-08-04T04:00:00.000Z",
  );
  process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD = "1";
  const originalService = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () =>
      createCanonicalRepositoryDelegationTestAdapterV01(process.env),
    runtime_instance_fingerprint: `sha256:${"c".repeat(64)}`,
    runtime_generation_fingerprint: `sha256:${"d".repeat(64)}`,
    repository_execution_dependencies: { platform: "darwin" },
  });
  let resumeInvocations = 0;
  let startInvocations = 0;
  let workerAvailable = true;
  const resumedService = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => {
      const adapter = createCanonicalRepositoryDelegationTestAdapterV01(
        process.env,
      );
      return {
        ...adapter,
        supports_repository_worker: () => workerAvailable,
        invoke(request, control) {
          if (control.resume_binding) resumeInvocations += 1;
          else startInvocations += 1;
          return adapter.invoke(request, control);
        },
      };
    },
    runtime_instance_fingerprint: `sha256:${"e".repeat(64)}`,
    runtime_generation_fingerprint: `sha256:${"f".repeat(64)}`,
    repository_execution_dependencies: { platform: "darwin" },
  });
  try {
    const startRequest = await requestAndGrantV01(
      db,
      originalService,
      fixture,
      "2026-08-04T04:00:10.000Z",
    );
    const started = await startRepositoryManagedDelegationV01(
      db,
      startInputV01(fixture, startRequest),
      originalService,
      { now: () => "2026-08-04T04:00:12.000Z", platform: "darwin" },
    );
    await waitForCheckpointCountV01(db, started.run_id, 4);
    const before = readAutonomyRunLedgerRecord(started.run_id, { db })!;
    const beforeGeneration = Number(before.metadata.controller_generation);
    selectProjectV01(db, workspaceId, browserProjectId);
    const selection = readActiveProjectSelectionV01(db, workspaceId);
    const changesBeforeRead = db.prepare("SELECT total_changes()").pluck().get();
    const folder = await readFolderResumeV01(db, fixture.root, resumedService);
    assert(folder.resume_request_binding);
    const requestResume = async (repositoryRoot: string, binding: string, now: string) => {
      const resolved = await resolveCodexRepositoryProjectV01(db, { repository_root: repositoryRoot });
      assert(resolved.workspace_id && resolved.project_id);
      return prepareRepositoryManagedResumeV01(db, {
        config: operatorConfig(resolved.workspace_id, resolved.project_id),
        expected_resume_request_binding: binding,
      }, resumedService, { now: () => now, platform: "darwin" });
    };
    const mismatch = await requestResume(fixture.root, otherResumeBinding, "2026-08-04T04:00:19.000Z");
    assert.equal(mismatch.status, "stale");
    assert.equal(mismatch.run_id, null);
    assert.equal(mismatch.decision_request, null);
    workerAvailable = false;
    const offline = await readFolderResumeV01(db, fixture.root, resumedService);
    assert.equal(offline.resume_eligibility?.status, "unsupported");
    assert.deepEqual(offline.resume_eligibility.gaps, ["repository_resume_worker_unsupported"]);
    assert.deepEqual(offline.resume_eligibility.last_confirmed_operation, folder.resume_eligibility?.last_confirmed_operation);
    assert.equal(offline.resume_request_binding, undefined);
    assert.equal(offline.next_meaningful_action.label, offline.resume_eligibility.next_action.label);
    const unavailable = await requestResume(fixture.root, folder.resume_request_binding, "2026-08-04T04:00:19.500Z");
    assert.equal(unavailable.status, "unsupported");
    assert.equal(unavailable.decision_request, null);
    assert.equal(unavailable.authority.decision_request_created, false);
    assert.equal(startInvocations + resumeInvocations, 0);
    workerAvailable = true;
    assert.equal(db.prepare("SELECT total_changes()").pluck().get(), changesBeforeRead);
    const preparation = await requestResume(fixture.root, folder.resume_request_binding, "2026-08-04T04:00:20.000Z");
    assert.equal(preparation.status, "decision_required", JSON.stringify(preparation));
    assert(preparation.decision_request);
    await assertDecisionPreparationV01(preparation, "created");
    const changesAfterRequest = db.prepare("SELECT total_changes()").pluck().get();
    assert(preparation.expected_state_fingerprint);
    assert.equal(preparation.expected_controller_generation, beforeGeneration + 1);
    assert.equal(preparation.authority.worker_started, false);
    const preparationReplay = await requestResume(fixture.root, folder.resume_request_binding, "2026-08-04T04:00:20.500Z");
    await assertDecisionPreparationV01(preparationReplay, "pending");
    assert.equal(db.prepare("SELECT total_changes()").pluck().get(), changesAfterRequest);
    assert.equal(
      preparationReplay.decision_request?.request_fingerprint,
      preparation.decision_request.request_fingerprint,
    );
    assert.equal(
      preparationReplay.expected_state_fingerprint,
      preparation.expected_state_fingerprint,
    );
    assert.equal(
      countWhere(
        db,
        "vnext_repository_managed_resume_attempts",
        `run_id = '${started.run_id}'`,
      ),
      0,
    );
    const granted = grantFromBrowserConnectionV01(
      db,
      preparation.decision_request,
      "2026-08-04T04:00:21.000Z",
    );
    const confirmed = await requestResume(fixture.root, folder.resume_request_binding, "2026-08-04T04:00:21.100Z");
    assert(confirmed.decision_request);
    assert.deepEqual(confirmed.decision_request, granted);
    await assertDecisionPreparationV01(confirmed, "granted");
    assert.equal(db.prepare("SELECT total_changes()").pluck().get(), changesAfterRequest);
    assert.equal(confirmed.decision_request.request_fingerprint, preparation.decision_request.request_fingerprint);
    assert.deepEqual(readActiveProjectSelectionV01(db, workspaceId), selection);
    assert.equal(resumeInvocations, 0);
    assert.equal(startInvocations, 0);
    delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
    const resumeInput = {
      config: operatorConfig(confirmed.decision_request.workspace_id, confirmed.decision_request.project_id),
      run_id: confirmed.run_id!,
      attachment_id: confirmed.attachment_id!,
      expected_attachment_binding_fingerprint: confirmed.attachment_binding_fingerprint!,
      expected_state_fingerprint: confirmed.expected_state_fingerprint!,
      expected_controller_generation: confirmed.expected_controller_generation!,
      expected_run_control_revision: confirmed.expected_run_control_revision!,
      decision_request_fingerprint: confirmed.decision_request.request_fingerprint,
      decision_grant_fingerprint: confirmed.decision_request.grant_fingerprint!,
    };
    for (const platform of ["win32", "linux"] as const) {
      const unsupportedResume = await resumeRepositoryManagedDelegationV01(
        db,
        resumeInput,
        resumedService,
        {
          now: () => "2026-08-04T04:00:21.250Z",
          platform,
        },
      );
      assert.equal(unsupportedResume.status, "blocked");
      assert.equal(unsupportedResume.authority.decision_grant_consumed, false);
      assert.equal(unsupportedResume.authority.worker_started, false);
      assert.equal(
        countWhere(
          db,
          "vnext_repository_managed_resume_attempts",
          `run_id = '${started.run_id}'`,
        ),
        0,
      );
      assert.equal(resumeInvocations, 0);
      assert.equal(startInvocations, 0);
    }
    for (const staleInput of [
      { ...resumeInput, attachment_id: `attachment:${"0".repeat(24)}` },
      { ...resumeInput, expected_attachment_binding_fingerprint: `sha256:${"0".repeat(64)}` },
      { ...resumeInput, expected_state_fingerprint: `sha256:${"1".repeat(64)}` },
      { ...resumeInput, expected_controller_generation: resumeInput.expected_controller_generation + 1 },
      { ...resumeInput, expected_run_control_revision: resumeInput.expected_run_control_revision + 1 },
      { ...resumeInput, decision_request_fingerprint: `sha256:${"2".repeat(64)}` },
      { ...resumeInput, decision_grant_fingerprint: `sha256:${"3".repeat(64)}` },
    ]) {
      await assert.rejects(
        resumeRepositoryManagedDelegationV01(db, staleInput, resumedService, {
          now: () => "2026-08-04T04:00:21.500Z",
          platform: "darwin",
        }),
      );
      assert.equal(
        countWhere(
          db,
          "vnext_repository_managed_resume_attempts",
          `run_id = '${started.run_id}'`,
        ),
        0,
      );
      assert.equal(
        countWhere(
          db,
          "vnext_repository_execution_decision_requests",
          `request_fingerprint = '${granted.request_fingerprint}' AND status = 'granted'`,
        ),
        1,
      );
    }
    const expires = Date.parse(granted.expires_at);
    const beforeExpiry = new Date(expires - 1).toISOString();
    for (const boundary of ["equal", "past", "staged"] as const) {
      const clock = expiryClock(db, expires, boundary);
      await assert.rejects(
        resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
          platform: "darwin",
          now: clock.now,
          after_event_append_inside_transaction: clock.afterWrite,
        }),
        (error: unknown) => error instanceof RepositoryManagedResumeExpiryV01 &&
          error.code === "repository_execution_decision_expired" && error.status === 409,
        `Resume expiry at ${boundary}`,
      );
      assert.equal(db.inTransaction, false);
      assert.equal(readRepositoryExecutionDecisionRequestV01(db, granted.request_fingerprint)?.status, "granted");
      assert.equal(countWhere(db, "vnext_repository_managed_resume_attempts", `run_id = '${started.run_id}'`), 0);
      assert.deepEqual(readAutonomyRunLedgerRecord(started.run_id, { db }), before);
      assert.equal(resumeInvocations, 0);
      assert.equal(startInvocations, 0);
    }
    const rollbackHooks = [
      { after_attempt_insert_inside_transaction: () => { throw new Error("resume_rollback_attempt"); } },
      { after_run_update_inside_transaction: () => { throw new Error("resume_rollback_run"); } },
      { after_step_update_inside_transaction: () => { throw new Error("resume_rollback_step"); } },
      { after_event_append_inside_transaction: () => { throw new Error("resume_rollback_event"); } },
      { after_decision_consume_inside_transaction: () => { throw new Error("resume_rollback_decision"); } },
    ];
    for (const hook of rollbackHooks) {
      await assert.rejects(
        resumeRepositoryManagedDelegationV01(
          db,
          resumeInput,
          resumedService,
          {
            now: () => "2026-08-04T04:00:22.000Z",
            platform: "darwin",
            ...hook,
          },
        ),
      );
      assert.equal(
        countWhere(
          db,
          "vnext_repository_managed_resume_attempts",
          `run_id = '${started.run_id}'`,
        ),
        0,
      );
      assert.equal(
        Number(readAutonomyRunLedgerRecord(started.run_id, { db })!.metadata.controller_generation),
        beforeGeneration,
      );
    }
    delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
    let resumeAt = "2026-08-04T04:00:22.000Z";
    const resumeDrain = repositoryDrainV01(resumedService);
    await assert.rejects(resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
      now: () => resumeAt,
      platform: "darwin",
      after_decision_consume_inside_transaction: () => {
        assert(db.inTransaction);
        assert.equal(readRepositoryExecutionDecisionRequestV01(db, granted.request_fingerprint)?.status, "consumed");
        resumeDrain.begin();
      },
    }), { code: "live_host_draining", status: 503 });
    assert.equal(db.inTransaction, false);
    assert.equal(readRepositoryExecutionDecisionRequestV01(db, granted.request_fingerprint)?.status, "granted");
    assert.equal(countWhere(db, "vnext_repository_managed_resume_attempts", `run_id = '${started.run_id}'`), 0);
    assert.deepEqual(readAutonomyRunLedgerRecord(started.run_id, { db }), before);
    assert.equal(resumeInvocations, 0);
    await resumeDrain.settled();
    resumeDrain.abort();
    const resumeClock = {
      now: () => resumeAt,
      after_admission_commit: () => {
        assert.equal(db.inTransaction, false);
        resumeDrain.begin();
        assert.equal(resumeDrain.inspect().controllers, 0);
      },
      before_admission_transaction: () => { resumeAt = beforeExpiry; },
      platform: "darwin" as const,
    };
    const concurrentResults = await Promise.all([
      resumeRepositoryManagedDelegationV01(
        db,
        resumeInput,
        resumedService,
        resumeClock,
      ),
      resumeRepositoryManagedDelegationV01(
        db,
        resumeInput,
        resumedService,
        resumeClock,
      ),
    ]);
    const resumed = concurrentResults.find((candidate) => candidate.status === "accepted");
    const concurrentReplay = concurrentResults.find(
      (candidate) => candidate.status === "exact_replay",
    );
    assert(resumed, JSON.stringify(concurrentResults));
    assert(concurrentReplay, JSON.stringify(concurrentResults));
    assert.equal(resumed.status, "accepted", JSON.stringify(resumed));
    assert.equal(resumed.run_id, started.run_id);
    assert.equal(resumed.attachment_id, fixture.attachment_id);
    assert.equal(resumed.controller_generation, beforeGeneration + 1);
    assert.equal(resumed.authority.worker_started, true);
    assert.equal(concurrentReplay.status, "exact_replay");
    assert.equal(concurrentReplay.authority.worker_started, false);
    assert.equal(resumeInvocations, 1);
    assert.equal(startInvocations, 0);
    await waitForCheckpointCountV01(db, started.run_id, 8);
    await waitForTerminalV01(db, started.run_id);
    await resumeDrain.settled();
    resumeDrain.abort();
    const attempts = listRepositoryManagedResumeAttemptsV01(db, {
      workspace_id: workspaceId,
      project_id: fixture.project_id,
      run_id: started.run_id,
    });
    assert.equal(attempts.length, 1);
    assert.equal(attempts[0]?.resumed_controller_generation, beforeGeneration + 1);
    assert.equal(attempts[0]?.attempt_state, "settled");
    assert.equal(attempts[0]?.admitted_at, beforeExpiry);
    assert.equal(readRepositoryExecutionDecisionRequestV01(db, granted.request_fingerprint)?.consumed_at, beforeExpiry);
    const checkpoints = listRepositoryRunResumeCheckpointsV01(db, {
      workspace_id: workspaceId,
      project_id: fixture.project_id,
      run_id: started.run_id,
    });
    assert.equal(checkpoints.at(-1)?.controller_generation, beforeGeneration + 1);
    assert.equal(
      readFileSync(path.join(fixture.root, "cdx2b4b-runtime-proof.txt"), "utf8"),
      "CDX2B4B explicit same-run resume runtime proof\n",
    );
    const replay = await resumeRepositoryManagedDelegationV01(
      db,
      resumeInput,
      resumedService,
      { now: () => granted.expires_at, platform: "darwin" },
    );
    assert.equal(replay.status, "exact_replay");
    assert.equal(replay.authority.worker_started, false);
    assert.equal(resumeInvocations, 1);
    assert.equal(startInvocations, 0);
    await assert.rejects(
      resumeRepositoryManagedDelegationV01(
        db,
        {
          ...resumeInput,
          expected_run_control_revision:
            resumeInput.expected_run_control_revision + 1,
        },
        resumedService,
        { now: () => "2026-08-04T04:00:23.500Z", platform: "darwin" },
      ),
    );
    assert.equal(resumeInvocations, 1);
    assert.equal(startInvocations, 0);
    assert.equal(countWhere(db, "autonomy_runs", `run_id = '${started.run_id}'`), 1);
    assert.equal(
      countWhere(
        db,
        "vnext_repository_execution_attachments",
        `attachment_id = '${fixture.attachment_id}'`,
      ),
      1,
    );
    // Adapter lifecycle events use wall time. Keep the next claim after the recorded terminal run.
    const terminal = readAutonomyRunLedgerRecord(started.run_id, { db });
    assert(terminal && terminal.status === "completed");
    const baseMs = Math.max(Date.parse(terminal.updated_at), Date.parse(granted.expires_at));
    const at = (offset: number) => new Date(baseMs + offset).toISOString();
    const priorStart = startInputV01(fixture, startRequest);
    assertExactReplayProjectionV01(await startRepositoryManagedDelegationV01(
      db, priorStart, resumedService, { now: () => at(0), platform: "darwin" },
    ), "completed");
    const control = { workspace_id: workspaceId, project_id: browserProjectId };
    replaceDecisionsV01(db, control, at);
    const controlHistory = () => db.prepare(
      `SELECT * FROM vnext_repository_execution_decision_requests
        WHERE workspace_id = ? AND project_id = ? ORDER BY request_fingerprint`,
    ).all(workspaceId, browserProjectId);
    const otherProject = controlHistory();
    const consumed = readRepositoryExecutionDecisionRequestV01(db, granted.request_fingerprint);
    const latest = replaceDecisionsV01(db, fixture, at);
    assert.deepEqual(controlHistory(), otherProject);
    const reopened = openDatabaseV01();
    try {
      assert.deepEqual(reopened.pragma("foreign_key_check"), []);
      assert.deepEqual(listRepositoryManagedResumeAttemptsV01(reopened, {
        workspace_id: workspaceId, project_id: fixture.project_id, run_id: started.run_id,
      }), attempts);
      assert.deepEqual(readRepositoryExecutionDecisionRequestV01(reopened, granted.request_fingerprint), consumed);
      assert.equal(readRepositoryExecutionDecisionRequestV01(reopened, latest)?.status, "granted");
      assert.equal(readRepositoryExecutionDecisionRequestV01(reopened, priorStart.decision_request_fingerprint), null);
      const clock = { now: () => at(200), platform: "darwin" as const };
      await assert.rejects(startRepositoryManagedDelegationV01(reopened, priorStart, resumedService, clock),
        { code: "repository_delegation_replay_conflict" });
      assert.deepEqual(await resumeRepositoryManagedDelegationV01(reopened, resumeInput, resumedService, clock), replay);
    } finally {
      reopened.close();
    }
    assert.equal(resumeInvocations, 1);
    assert.equal(startInvocations, 0);
    return { fixture, runId: started.run_id, nextRunTimeMs: baseMs + 1_000 };
  } finally {
    delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
    await resumedService.shutdown();
    await originalService.shutdown();
  }
}

async function prepareNextRunV01(db: Database.Database, previous: PreparedFixtureV01, now: string) {
  // Keep the previous proof files under new names. The adapter creates each target exclusively.
  for (const name of [CANONICAL_REPOSITORY_DELEGATION_TEST_FILE_V01, CANONICAL_REPOSITORY_RESUME_TEST_FILE_V01]) {
    renameSync(path.join(previous.root, name), path.join(previous.root, `first-${name}`));
  }
  const { workspace_id, project_id } = previous;
  const prepared = await prepareRepositoryExecutionV01(db, { workspace_id, project_id }, {
    now: () => now, platform: "darwin",
  });
  assert(prepared.attachment);
  const { attachment_id, binding_fingerprint } = prepared.attachment;
  assert.notEqual(attachment_id, previous.attachment_id);
  return { ...previous, attachment_id, binding_fingerprint };
}

async function assertRepositoryManagedResumeCrashBoundariesV01(
  previousDb: Database.Database,
  recoveryDb: Database.Database,
  completed: CompletedResumeV01,
): Promise<void> {
  for (const scenario of [
    "before_marker",
    "worker_lost_before_marker",
    "after_marker",
    "marker_clock_back",
    "marker_clock_forward",
    "settlement_clock_back",
    "cancel_before_marker",
    "cancel_during_execution",
  ] as const) {
    const db = scenario === "before_marker" ? previousDb : recoveryDb;
    const openDatabase = () => openTestDatabaseV01(db.name);
    const baseMs = scenario === "before_marker"
      ? completed.nextRunTimeMs
      : scenario === "after_marker"
        ? Date.parse("2026-08-04T06:00:00.000Z")
        : scenario === "cancel_before_marker"
          ? Date.parse("2026-08-04T07:00:00.000Z")
          : Date.parse("2026-08-04T08:00:00.000Z");
    const at = (offset: number) => new Date(baseMs + offset).toISOString();
    const fixture = scenario === "before_marker"
      ? await prepareNextRunV01(db, completed.fixture, at(0))
      : await createPreparedFixtureV01(db, `resume-crash-${scenario}`, `Resume Crash ${scenario}`, at(0));
    const workspaceId = fixture.workspace_id;
    process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD = "1";
    const originalService = new LiveNativeHostRunServiceV01({
      open_database: openDatabase,
      adapter_factory: () =>
        createCanonicalRepositoryDelegationTestAdapterV01(process.env),
      runtime_instance_fingerprint: `sha256:${"1".repeat(64)}`,
      runtime_generation_fingerprint: `sha256:${"2".repeat(64)}`,
      repository_execution_dependencies: { platform: "darwin" },
    });
    let resumeCalls = 0;
    let resumeCancellationSignals = 0;
    let workerAvailable = true;
    const markerDelta = scenario === "marker_clock_back" ? -1 : scenario === "marker_clock_forward" ? 1 : 0;
    const interrupted = scenario === "after_marker" || scenario === "settlement_clock_back" || markerDelta !== 0;
    const resumedService = new LiveNativeHostRunServiceV01({
      ...(scenario === "settlement_clock_back" && { now: () => at(21_999) }),
      open_database: openDatabase,
      adapter_factory: () => {
        const adapter = createCanonicalRepositoryDelegationTestAdapterV01(
          process.env,
        );
        return {
          ...adapter,
          supports_repository_worker: () => workerAvailable,
          invoke(request, control) {
            if (control.resume_binding) resumeCalls += 1;
            if (control.resume_binding) {
              control.cancellation_signal.addEventListener(
                "abort",
                () => { resumeCancellationSignals += 1; },
                { once: true },
              );
            }
            return adapter.invoke(request, control);
          },
        };
      },
      runtime_instance_fingerprint: `sha256:${"3".repeat(64)}`,
      runtime_generation_fingerprint: `sha256:${"4".repeat(64)}`,
      repository_execution_dependencies: { platform: "darwin" },
    });
    const config = { ...operatorConfig(workspaceId, fixture.project_id), database_path: db.name };
    try {
      const startRequest = await requestAndGrantV01(
        db,
        originalService,
        fixture,
        at(10_000),
      );
      if (scenario === "cancel_before_marker") {
        for (const delta of [-1_001, -1, "staged"] as const) {
          let now = at(11_000 + (delta === "staged" ? 0 : delta));
          await assert.rejects(startRepositoryManagedDelegationV01(
            db, { ...startInputV01(fixture, startRequest), config }, originalService,
            {
              now: () => now, platform: "darwin",
              after_decision_consumed_inside_transaction: () => { now = at(10_999); },
            },
          ), { code: "repository_execution_decision_stale" });
          assert.equal(readRepositoryExecutionDecisionRequestV01(db, startRequest.granted.request_fingerprint)?.status, "granted");
          assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "prepared");
          assert.equal(countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`), 0);
        }
      }
      const started = await startRepositoryManagedDelegationV01(
        db,
        { ...startInputV01(fixture, startRequest), config },
        originalService,
        { now: () => at(scenario === "cancel_before_marker" ? 11_000 : 12_000), platform: "darwin" },
      );
      assert.equal(started.status, "accepted", started.ordinary_text);
      await waitForCheckpointCountV01(db, started.run_id, 4);
      const preparation = await prepareRepositoryManagedResumeV01(
        db,
        { config },
        resumedService,
        { now: () => at(20_000), platform: "darwin" },
      );
      assert.equal(preparation.status, "decision_required");
      assert(preparation.decision_request && preparation.expected_state_fingerprint);
      const grant = grantDecisionV01(db, preparation.decision_request, at(21_000));
      const resumeInput = {
        config,
        run_id: started.run_id,
        attachment_id: fixture.attachment_id,
        expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
        expected_state_fingerprint: preparation.expected_state_fingerprint,
        expected_controller_generation: preparation.expected_controller_generation!,
        expected_run_control_revision: preparation.expected_run_control_revision!,
        decision_request_fingerprint: grant.request_fingerprint,
        decision_grant_fingerprint: grant.grant_fingerprint!,
      };
      const readAttempt = () => listRepositoryManagedResumeAttemptsV01(db, {
        workspace_id: workspaceId, project_id: fixture.project_id, run_id: started.run_id,
      })[0]!;
      const assertRecovery = (expected: "valid" | "invalid" = "valid") => {
        const result = validateRecoveryCanonicalDatabaseV01(db);
        assert.equal(result.status, expected, scenario + ": " + result.code);
      };
      if (scenario === "worker_lost_before_marker") {
        delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
        const lostWorker = await resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
          now: () => at(22_000), platform: "darwin",
          before_invocation_marker: () => { workerAvailable = false; },
        });
        // The controller already reached the launch gate. Preserve its failure
        // for reconciliation without ever crossing the invocation boundary.
        assert.equal(workerAvailable, false);
        assert.equal(lostWorker.status, "reconciliation_required");
        assert.equal(lostWorker.authority.worker_started, false);
        assert.equal(lostWorker.authority.provider_resume_may_occur, false);
        const attempt = listRepositoryManagedResumeAttemptsV01(db, {
          workspace_id: workspaceId, project_id: fixture.project_id, run_id: started.run_id,
        })[0]!;
        assert.equal(attempt.provider_invocation_started_at, null);
        workerAvailable = true;
        const replay = await resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
          now: () => at(23_000), platform: "darwin",
        });
        assert.equal(replay.status, "reconciliation_required");
        assert.equal(resumeCalls, 0);
      } else if (scenario === "before_marker") {
        delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
        const blocked = await resumeRepositoryManagedDelegationV01(
            db,
            resumeInput,
            resumedService,
            {
              now: () => at(22_000),
              platform: "darwin",
              after_admission_commit: () => {
                // Even this same reason after commit must preserve the admitted attempt.
                throw new RepositoryManagedResumeErrorV01("repository_execution_decision_expired");
              },
            },
          );
        assert.equal(blocked.status, "blocked");
        assert.equal(blocked.authority.resume_attempt_created, true);
        assert.equal(blocked.authority.decision_grant_consumed, true);
        assert.equal(blocked.authority.worker_started, false);
        assert.equal(resumeCalls, 0);
        assert.equal(
          listRepositoryManagedResumeAttemptsV01(db, {
            workspace_id: workspaceId,
            project_id: fixture.project_id,
            run_id: started.run_id,
          })[0]?.attempt_state,
          "admitted_not_invoked",
        );
        const attempt = listRepositoryManagedResumeAttemptsV01(db, {
          workspace_id: workspaceId,
          project_id: fixture.project_id,
          run_id: started.run_id,
        })[0]!;
        const admittedClaim = readRepositoryManagedResumeRuntimeClaimV01(
          db,
          attempt.attempt_fingerprint,
        );
        assert.equal(admittedClaim?.claim_revision, 1);
        // An admitted attempt can remain uninvoked without a controller.
        workerAvailable = false;
        const lostWorker = await resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
          now: () => at(22_001), platform: "darwin",
        });
        assert.equal(lostWorker.status, "blocked");
        assert.equal(lostWorker.authority.worker_started, false);
        assert.equal(resumeCalls, 0);
        assert.deepEqual(readRepositoryManagedResumeRuntimeClaimV01(db, attempt.attempt_fingerprint), admittedClaim);
        workerAvailable = true;
        replaceDecisionsV01(db, fixture, (i) => at(22_001 + i));
        const references = db.prepare(
          `SELECT DISTINCT attempt.run_id FROM vnext_repository_managed_resume_attempts AS attempt
             JOIN vnext_repository_execution_decision_requests AS decision
               ON decision.request_fingerprint = attempt.decision_request_fingerprint
            WHERE attempt.workspace_id = ? AND attempt.project_id = ? AND decision.status = 'consumed'`,
        ).pluck().all(workspaceId, fixture.project_id);
        assert.deepEqual(new Set(references), new Set([completed.runId, started.run_id]));
        await resumedService.shutdown();
        const replacement = (instance: string, generation: string) =>
          new LiveNativeHostRunServiceV01({
            open_database: openDatabase,
            adapter_factory: () => {
              const adapter = createCanonicalRepositoryDelegationTestAdapterV01(process.env);
              return {
                ...adapter,
                supports_repository_worker: () => workerAvailable,
                invoke(request, control) {
                  if (control.resume_binding) resumeCalls += 1;
                  return adapter.invoke(request, control);
                },
              };
            },
            // The raced claim uses a synthetic instant after the previous
            // wall-clock terminal run. Use that clock for its settlement too.
            now: () => at(23_000),
            runtime_instance_fingerprint: instance,
            runtime_generation_fingerprint: generation,
            repository_execution_dependencies: { platform: "darwin" },
          });
        const assertAttemptBoundFailure = (
          result: Awaited<ReturnType<typeof resumeRepositoryManagedDelegationV01>>,
          expected: "blocked" | "reconciliation_required",
        ) => {
          assert.equal(result.resume_version, "repository_managed_resume.v0.1");
          assert.equal(result.status, expected);
          assert.equal(result.run_id, started.run_id);
          assert.equal(result.attachment_id, fixture.attachment_id);
          assert.equal(
            result.controller_generation,
            attempt.resumed_controller_generation,
          );
          assert.equal(result.authority.worker_started, false);
          assert.equal(result.authority.provider_resume_may_occur, false);
        };
        const probe = replacement(
          `sha256:${"b".repeat(64)}`,
          `sha256:${"c".repeat(64)}`,
        );
        workerAvailable = false;
        const beforeTransfer = db.prepare("SELECT total_changes()").pluck().get();
        assertAttemptBoundFailure(await resumeRepositoryManagedDelegationV01(db, resumeInput, probe, {
          now: () => at(22_090), platform: "darwin",
        }), "blocked");
        assert.equal(db.prepare("SELECT total_changes()").pluck().get(), beforeTransfer);
        assert.deepEqual(readRepositoryManagedResumeRuntimeClaimV01(db, attempt.attempt_fingerprint), admittedClaim);
        assert.equal(resumeCalls, 0);
        workerAvailable = true;
        // The previous runtime owns a committed claim. The replacement's
        // claim must still pass admission while acquiring it on this host.
        const transferDrain = repositoryDrainV01(probe);
        const transferring = resumeRepositoryManagedDelegationV01(db, resumeInput, probe, {
          now: () => at(22_095), platform: "darwin",
        });
        transferDrain.begin();
        assertAttemptBoundFailure(await transferring, "blocked");
        await transferDrain.settled();
        assert.deepEqual(readRepositoryManagedResumeRuntimeClaimV01(db, attempt.attempt_fingerprint), admittedClaim);
        assert.equal(resumeCalls, 0);
        transferDrain.abort();
        const driftPath = path.join(fixture.root, "resume-transfer-drift.txt");
        writeFileSync(driftPath, "post-checkpoint drift\n", "utf8");
        assertAttemptBoundFailure(
          await resumeRepositoryManagedDelegationV01(
            db, resumeInput, probe,
            { now: () => at(22_100), platform: "darwin" },
          ),
          "blocked",
        );
        rmSync(driftPath);
        const baselineRow = db.prepare(
          `SELECT baseline_fingerprint FROM vnext_physical_root_baselines
            WHERE workspace_id = ? AND project_id = ?`,
        ).get(workspaceId, fixture.project_id) as {
          baseline_fingerprint: string;
        };
        db.prepare(
          `UPDATE vnext_physical_root_baselines SET baseline_fingerprint = ?
            WHERE workspace_id = ? AND project_id = ?`,
        ).run(`sha256:${"d".repeat(64)}`, workspaceId, fixture.project_id);
        assertAttemptBoundFailure(
          await resumeRepositoryManagedDelegationV01(
            db, resumeInput, probe,
            { now: () => at(22_200), platform: "darwin" },
          ),
          "blocked",
        );
        db.prepare(
          `UPDATE vnext_physical_root_baselines SET baseline_fingerprint = ?
            WHERE workspace_id = ? AND project_id = ?`,
        ).run(baselineRow.baseline_fingerprint, workspaceId, fixture.project_id);
        const decisionResultFingerprint = db.prepare(
          `SELECT result_fingerprint FROM vnext_repository_execution_decision_requests
            WHERE request_fingerprint = ?`,
        ).pluck().get(attempt.decision_request_fingerprint) as string;
        db.prepare(
          `UPDATE vnext_repository_execution_decision_requests
              SET result_fingerprint = ? WHERE request_fingerprint = ?`,
        ).run(`sha256:${"e".repeat(64)}`, attempt.decision_request_fingerprint);
        assertAttemptBoundFailure(
          await resumeRepositoryManagedDelegationV01(
            db, resumeInput, probe,
            { now: () => at(22_300), platform: "darwin" },
          ),
          "reconciliation_required",
        );
        db.prepare(
          `UPDATE vnext_repository_execution_decision_requests
              SET result_fingerprint = ? WHERE request_fingerprint = ?`,
        ).run(decisionResultFingerprint, attempt.decision_request_fingerprint);
        const admittedRun = readAutonomyRunLedgerRecord(started.run_id, { db })!;
        const originalTurn = admittedRun.metadata.host_turn_ref;
        updateAutonomyRunLedgerFields(started.run_id, {
          metadata: {
            ...admittedRun.metadata,
            host_turn_ref: {
              ...(originalTurn as Record<string, unknown>),
              source_ref: `sha256:${"f".repeat(64)}`,
            },
          },
        }, { db });
        assertAttemptBoundFailure(
          await resumeRepositoryManagedDelegationV01(
            db, resumeInput, probe,
            { now: () => at(22_400), platform: "darwin" },
          ),
          "blocked",
        );
        updateAutonomyRunLedgerFields(started.run_id, {
          metadata: { ...admittedRun.metadata, host_turn_ref: originalTurn },
        }, { db });
        const incompatibleService = new LiveNativeHostRunServiceV01({
          open_database: openDatabase,
          adapter_factory: () => {
            const adapter = createCanonicalRepositoryDelegationTestAdapterV01(process.env);
            return { ...adapter, capability_version: "incompatible-resume-capability.v0.1" };
          },
          runtime_instance_fingerprint: `sha256:${"1".repeat(64)}`,
          runtime_generation_fingerprint: `sha256:${"0".repeat(64)}`,
          repository_execution_dependencies: { platform: "darwin" },
        });
        assertAttemptBoundFailure(
          await resumeRepositoryManagedDelegationV01(
            db, resumeInput, incompatibleService,
            { now: () => at(22_500), platform: "darwin" },
          ),
          "blocked",
        );
        await incompatibleService.shutdown();
        const originalObservation = probe.readRepositoryControllerObservationV01.bind(probe);
        probe.readRepositoryControllerObservationV01 = () => ({
          ...originalObservation(config, started.run_id),
          owned: true,
          controller_generation: attempt.resumed_controller_generation - 1,
          mode: "repository_attachment",
        });
        assertAttemptBoundFailure(
          await resumeRepositoryManagedDelegationV01(
            db, resumeInput, probe,
            { now: () => at(22_600), platform: "darwin" },
          ),
          "reconciliation_required",
        );
        probe.readRepositoryControllerObservationV01 = originalObservation;
        await probe.shutdown();
        assert.equal(resumeCalls, 0);
        const serviceB = replacement(`sha256:${"5".repeat(64)}`, `sha256:${"6".repeat(64)}`);
        const serviceC = replacement(`sha256:${"7".repeat(64)}`, `sha256:${"8".repeat(64)}`);
        let releaseWinner!: () => void;
        let observeWinner!: () => void;
        const winnerObserved = new Promise<void>((resolve) => {
          observeWinner = resolve;
        });
        const winnerRelease = new Promise<void>((resolve) => {
          releaseWinner = resolve;
        });
        const race = (service: LiveNativeHostRunServiceV01) =>
          resumeRepositoryManagedDelegationV01(db, resumeInput, service, {
            now: () => at(23_000),
            platform: "darwin",
            after_post_commit_launch_gate: async () => {
              observeWinner();
              await winnerRelease;
            },
          });
        const replayBPromise = race(serviceB);
        const replayCPromise = race(serviceC);
        await winnerObserved;
        const staleBeforeMarker = await resumeRepositoryManagedDelegationV01(
          db, resumeInput, resumedService,
          { now: () => at(23_250), platform: "darwin" },
        );
        assert.equal(staleBeforeMarker.status, "reconciliation_required");
        assert.equal(staleBeforeMarker.authority.worker_started, false);
        releaseWinner();
        const [replayB, replayC] = await Promise.all([replayBPromise, replayCPromise]);
        assert.equal(
          [replayB, replayC].filter((value) => value.status === "accepted").length,
          1,
        );
        assert.equal(
          [replayB, replayC].filter((value) => value.authority.worker_started).length,
          1,
        );
        const transferredClaim = readRepositoryManagedResumeRuntimeClaimV01(
          db,
          attempt.attempt_fingerprint,
        );
        assert.equal(transferredClaim?.claim_revision, 2);
        assert.notEqual(
          transferredClaim?.runtime_instance_fingerprint,
          admittedClaim?.runtime_instance_fingerprint,
        );
        const staleRuntimeReplay = await resumeRepositoryManagedDelegationV01(
          db, resumeInput, resumedService,
          { now: () => at(23_500), platform: "darwin" },
        );
        assert.equal(staleRuntimeReplay.authority.worker_started, false);
        assert.equal(resumeCalls, 1);
        await waitForCheckpointCountV01(db, started.run_id, 8);
        await waitForTerminalV01(db, started.run_id);
        await serviceB.shutdown();
        await serviceC.shutdown();
      } else if (interrupted) {
        delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
        let now = at(22_000);
        let marker: string | null = null;
        let markerValid = false;
        const uncertain = await resumeRepositoryManagedDelegationV01(
            db,
            resumeInput,
            resumedService,
            {
              now: () => now,
              platform: "darwin",
              before_invocation_marker: () => { now = at(22_000 + markerDelta); },
              after_invocation_marker: () => {
                marker = readAttempt().provider_invocation_started_at;
                markerValid = validateRecoveryCanonicalDatabaseV01(db).status === "valid";
                throw new Error("simulated_crash_after_invocation_marker");
              },
            },
          );
        assert.equal(uncertain.status, "reconciliation_required");
        assert.equal(uncertain.authority.worker_started, false);
        assert.equal(marker, markerDelta < 0 ? null : now);
        assert.equal(markerValid, markerDelta >= 0);
        const pending = readAttempt();
        assert.equal(pending.attempt_state, "reconciliation_required");
        assert.equal(pending.provider_invocation_started_at, marker);
        assert(Date.parse(pending.updated_at) >= Date.parse(pending.admitted_at));
        assert.equal(
          readAutonomyRunLedgerRecord(started.run_id, { db })?.metadata.repository_resume_clock_regression_observed_at,
          markerDelta < 0 || scenario === "settlement_clock_back" ? at(21_999) : undefined,
        );
        assertRecovery();
        assert.equal(resumeCalls, 0);
        replaceDecisionsV01(db, fixture, (i) => at(22_001 + i));
        await resumedService.shutdown();
        const replacementService = new LiveNativeHostRunServiceV01({
          open_database: openDatabase,
          adapter_factory: () => {
            const adapter = createCanonicalRepositoryDelegationTestAdapterV01(process.env);
            return {
              ...adapter,
              invoke(request, control) {
                if (control.resume_binding) resumeCalls += 1;
                return adapter.invoke(request, control);
              },
            };
          },
          runtime_instance_fingerprint: `sha256:${"9".repeat(64)}`,
          runtime_generation_fingerprint: `sha256:${"a".repeat(64)}`,
          repository_execution_dependencies: { platform: "darwin" },
        });
        const replay = await resumeRepositoryManagedDelegationV01(
          db,
          resumeInput,
          replacementService,
          { now: () => at(23_000), platform: "darwin" },
        );
        assert.equal(replay.status, "reconciliation_required");
        assert.equal(replay.authority.worker_started, false);
        assert.equal(resumeCalls, 0);
        const lost = readAutonomyRunLedgerRecord(started.run_id, { db });
        assert(lost);
        const cancellation = await cancelRepositoryManagedDelegationV01(db, {
          config,
          attachment_id: fixture.attachment_id,
          expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
          run_id: started.run_id,
          control_revision: Number(lost.metadata.control_revision),
        }, replacementService);
        assert.equal(cancellation.status, "reconciliation_required");
        assert.match(cancellation.ordinary_text, /durably recorded/u);
        const attempt = listRepositoryManagedResumeAttemptsV01(db, {
          workspace_id: workspaceId,
          project_id: fixture.project_id,
          run_id: started.run_id,
        })[0]!;
        const cancellationIntent = readRepositoryManagedResumeCancellationV01(
          db,
          attempt.attempt_fingerprint,
        );
        assert.equal(cancellationIntent?.provider_stop_confirmed, 0);
        assertRecovery();
        db.exec("SAVEPOINT false_stop");
        db.prepare("UPDATE vnext_repository_managed_resume_cancellations SET provider_stop_confirmed = 1 WHERE attempt_fingerprint = ?").run(attempt.attempt_fingerprint);
        assertRecovery("invalid");
        db.exec("ROLLBACK TO false_stop; RELEASE false_stop");
        assert.equal(cancellationIntent?.resume_reacquisition_forbidden, 1);
        const cancellationReplay = await cancelRepositoryManagedDelegationV01(db, {
          config,
          attachment_id: fixture.attachment_id,
          expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
          run_id: started.run_id,
          control_revision: Number(
            readAutonomyRunLedgerRecord(started.run_id, { db })!.metadata.control_revision,
          ),
        }, replacementService);
        assert.equal(cancellationReplay.status, "exact_replay");
        const blockedReplay = await resumeRepositoryManagedDelegationV01(
          db, resumeInput, replacementService,
          { now: () => at(24_000), platform: "darwin" },
        );
        assert.equal(blockedReplay.status, "reconciliation_required");
        assert.equal(resumeCalls, 0);
        await replacementService.shutdown();
      } else if (scenario === "cancel_before_marker") {
        delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
        const before = readAutonomyRunLedgerRecord(started.run_id, { db });
        for (const delta of [-1_001, -1, "staged"] as const) {
          let now = at(21_000 + (delta === "staged" ? 0 : delta));
          await assert.rejects(resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
            now: () => now, platform: "darwin",
            after_decision_consume_inside_transaction: () => { now = at(20_999); },
          }), { code: "repository_execution_decision_stale" });
          assert.equal(readRepositoryExecutionDecisionRequestV01(db, grant.request_fingerprint)?.status, "granted");
          assert.equal(readAttempt(), undefined);
          assert.deepEqual(readAutonomyRunLedgerRecord(started.run_id, { db }), before);
          assert.equal(resumeCalls, 0);
        }
        const blocked = await resumeRepositoryManagedDelegationV01(
            db,
            resumeInput,
            resumedService,
            {
              now: () => at(21_000),
              platform: "darwin",
              after_admission_commit: () => {
                throw new Error("cancel_before_invocation_marker");
              },
            },
          );
        assert.equal(blocked.status, "blocked");
        const admitted = readAutonomyRunLedgerRecord(started.run_id, { db });
        assert(admitted);
        const cancel = () => cancelRepositoryManagedDelegationV01(db, {
          config,
          attachment_id: fixture.attachment_id,
          expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
          run_id: started.run_id,
          control_revision: Number(admitted.metadata.control_revision),
        }, resumedService);
        assert.equal((await cancel()).status, "cancelled");
        assert.equal((await cancel()).status, "exact_replay");
        const attempt = readAttempt();
        assert.equal(attempt.admitted_at, at(21_000));
        assert.equal(readRepositoryManagedResumeRuntimeClaimV01(db, attempt.attempt_fingerprint)?.claim_lifecycle, "released");
        assertRecovery();
        // Reproduce the earlier writer's untouched ownership row. No other
        // claim is safe without the matching terminal evidence.
        db.prepare("UPDATE vnext_repository_managed_resume_runtime_claims SET claim_lifecycle = 'claimed', updated_at = claimed_at WHERE attempt_fingerprint = ?").run(attempt.attempt_fingerprint);
        assertRecovery();
        const legacyReplay = await resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
          now: () => at(20_999), platform: "darwin",
        });
        assert.equal(legacyReplay.status, "exact_replay");
        db.exec("SAVEPOINT legacy_claim");
        db.prepare("UPDATE autonomy_runs SET stop_reason = 'native_host_cancelled' WHERE run_id = ?").run(started.run_id);
        assertRecovery("invalid");
        db.exec("ROLLBACK TO legacy_claim; RELEASE legacy_claim");
        db.prepare("UPDATE vnext_repository_managed_resume_runtime_claims SET claim_lifecycle = 'released', updated_at = ? WHERE attempt_fingerprint = ?").run(attempt.settled_at, attempt.attempt_fingerprint);
        assert.equal(resumeCalls, 0);
        assert.equal(
          listRepositoryManagedResumeAttemptsV01(db, {
            workspace_id: workspaceId,
            project_id: fixture.project_id,
            run_id: started.run_id,
          })[0]?.final_outcome,
          "cancelled",
        );
        const replay = await resumeRepositoryManagedDelegationV01(
          db,
          resumeInput,
          resumedService,
          { now: () => at(23_000), platform: "darwin" },
        );
        assert.equal(replay.status, "exact_replay");
        assert.equal(replay.authority.worker_started, false);
      } else {
        const resumed = await resumeRepositoryManagedDelegationV01(
          db,
          resumeInput,
          resumedService,
          { now: () => at(21_000), platform: "darwin" },
        );
        assert.equal(resumed.status, "accepted");
        assert.equal(resumeCalls, 1);
        await waitForCheckpointCountV01(db, started.run_id, 8);
        replaceDecisionsV01(db, fixture, (i) => at(22_001 + i));
        const running = readAutonomyRunLedgerRecord(started.run_id, { db });
        assert(running);
        const observer = new LiveNativeHostRunServiceV01({
          open_database: openDatabase,
          adapter_factory: () =>
            createCanonicalRepositoryDelegationTestAdapterV01(process.env),
          runtime_instance_fingerprint: `sha256:${"d".repeat(64)}`,
          runtime_generation_fingerprint: `sha256:${"e".repeat(64)}`,
          repository_execution_dependencies: { platform: "darwin" },
        });
        const cancellationInput = {
          config,
          attachment_id: fixture.attachment_id,
          expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
          run_id: started.run_id,
          control_revision: Number(running.metadata.control_revision),
        };
        const recorded = await cancelRepositoryManagedDelegationV01(
          db,
          cancellationInput,
          observer,
        );
        assert.equal(recorded.status, "reconciliation_required");
        assert.equal(resumeCancellationSignals, 0);
        const attempt = listRepositoryManagedResumeAttemptsV01(db, {
          workspace_id: workspaceId,
          project_id: fixture.project_id,
          run_id: started.run_id,
        })[0]!;
        const controllers = (
          resumedService as unknown as {
            controllers: Map<string, {
              input: {
                controller_generation: number;
                runtime_instance_fingerprint: string;
                runtime_generation_fingerprint: string;
              };
              request: NativeHostRequestV01 | null;
            }>;
          }
        ).controllers;
        const controller = [...controllers.values()][0]!;
        assert(controller.request?.repository_resume_context);
        const cancelExact = () => {
          const exactRun = readAutonomyRunLedgerRecord(started.run_id, { db })!;
          return cancelRepositoryManagedDelegationV01(db, {
            ...cancellationInput,
            control_revision: Number(exactRun.metadata.control_revision),
          }, resumedService);
        };
        const assertSignalUnsent = () => {
          assert.equal(
            readRepositoryManagedResumeCancellationV01(
              db,
              attempt.attempt_fingerprint,
            )?.cancellation_signal_sent,
            0,
          );
          assert.equal(resumeCancellationSignals, 0);
        };
        const originalGeneration = controller.input.controller_generation;
        controller.input.controller_generation = originalGeneration - 1;
        assert.equal((await cancelExact()).status, "reconciliation_required");
        assertSignalUnsent();
        controller.input.controller_generation = originalGeneration + 1;
        assert.equal((await cancelExact()).status, "reconciliation_required");
        assertSignalUnsent();
        controller.input.controller_generation = originalGeneration;
        const claimedRun = readAutonomyRunLedgerRecord(started.run_id, { db })!;
        updateAutonomyRunLedgerFields(started.run_id, {
          metadata: {
            ...claimedRun.metadata,
            repository_resume_runtime_claim_revision:
              Number(claimedRun.metadata.repository_resume_runtime_claim_revision) + 1,
          },
        }, { db });
        assert.equal((await cancelExact()).status, "reconciliation_required");
        assertSignalUnsent();
        updateAutonomyRunLedgerFields(started.run_id, {
          metadata: claimedRun.metadata,
        }, { db });
        const originalRuntimeInstance = controller.input.runtime_instance_fingerprint;
        const originalRuntimeGeneration = controller.input.runtime_generation_fingerprint;
        controller.input.runtime_instance_fingerprint = `sha256:${"f".repeat(64)}`;
        assert.equal((await cancelExact()).status, "reconciliation_required");
        assertSignalUnsent();
        controller.input.runtime_instance_fingerprint = originalRuntimeInstance;
        controller.input.runtime_generation_fingerprint = `sha256:${"0".repeat(64)}`;
        assert.equal((await cancelExact()).status, "reconciliation_required");
        assertSignalUnsent();
        controller.input.runtime_generation_fingerprint = originalRuntimeGeneration;
        const resumeContext = controller.request.repository_resume_context;
        controller.request.repository_resume_context = {
          ...resumeContext,
          attempt_fingerprint: `sha256:${"0".repeat(64)}`,
        };
        assert.equal((await cancelExact()).status, "reconciliation_required");
        assertSignalUnsent();
        controller.request.repository_resume_context = resumeContext;
        const exactRunId = controller.request.run_id;
        controller.request.run_id = "autonomy-run:foreign-controller";
        assert.equal((await cancelExact()).status, "reconciliation_required");
        assertSignalUnsent();
        controller.request.run_id = exactRunId;
        const cancelled = await cancelExact();
        assert.equal(cancelled.status, "cancel_requested");
        assert.equal(resumeCancellationSignals, 1);
        assert.equal((await cancelExact()).status, "exact_replay");
        assert.equal(resumeCancellationSignals, 1);
        await waitForTerminalV01(db, started.run_id);
        assert.equal(
          readAutonomyRunLedgerRecord(started.run_id, { db })?.status,
          "cancelled",
        );
        assert.equal(
          listRepositoryManagedResumeAttemptsV01(db, {
            workspace_id: workspaceId,
            project_id: fixture.project_id,
            run_id: started.run_id,
          })[0]?.final_outcome,
          "cancelled",
        );
        const terminalCancellation = readRepositoryManagedResumeCancellationV01(
          db,
          attempt.attempt_fingerprint,
        );
        assert.equal(terminalCancellation?.cancellation_signal_sent, 1);
        assert.equal(terminalCancellation?.provider_stop_confirmed, 1);
        assertRecovery();
        db.exec("SAVEPOINT drifted_stop");
        db.prepare("UPDATE vnext_repository_managed_resume_cancellations SET controller_generation = controller_generation + 1 WHERE attempt_fingerprint = ?").run(attempt.attempt_fingerprint);
        assertRecovery("invalid");
        db.exec("ROLLBACK TO drifted_stop");
        const terminalRun = readAutonomyRunLedgerRecord(started.run_id, { db })!;
        updateAutonomyRunLedgerFields(started.run_id, {
          metadata: { ...terminalRun.metadata, run_receipt_fingerprint: `sha256:${"0".repeat(64)}` },
        }, { db });
        assertRecovery("invalid");
        db.exec("ROLLBACK TO drifted_stop; RELEASE drifted_stop");
        const replay = await resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
          now: () => at(20_999), platform: "darwin",
        });
        assert.equal(replay.status, "reconciliation_required");
        assert.equal(resumeCalls, 1);
        assert.equal((await cancelExact()).status, "exact_replay");
        assert.equal(resumeCancellationSignals, 1);
        await observer.shutdown();
      }
    } finally {
      delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
      await resumedService.shutdown();
      await originalService.shutdown();
    }
  }
}

function assertRepositoryExecutionMigrationV01(): void {
  const legacy = new Database(":memory:");
  try {
    const currentAttachmentLifecycle = `lifecycle TEXT NOT NULL CHECK (lifecycle IN ('prepared', 'stale', 'superseded', 'revoked', 'consumed')),
    stale_reason TEXT CHECK (stale_reason IS NULL OR stale_reason IN ('physical_root_mismatch', 'root_binding_changed', 'packet_changed', 'current_work_changed', 'project_unavailable', 'managed_run_conflict', 'worktree_changed', 'freshness_expired', 'explicitly_revoked', 'superseded')),
    lifecycle_updated_at TEXT NOT NULL CHECK (length(trim(lifecycle_updated_at)) > 0),
    consumed_run_id TEXT,
    CHECK ((lifecycle = 'consumed' AND consumed_run_id IS NOT NULL AND length(trim(consumed_run_id)) > 0) OR (lifecycle <> 'consumed' AND consumed_run_id IS NULL)),`;
    const legacyAttachmentLifecycle = `lifecycle TEXT NOT NULL CHECK (lifecycle IN ('prepared', 'stale', 'superseded', 'revoked', 'consumed')),
    stale_reason TEXT CHECK (stale_reason IS NULL OR stale_reason IN ('physical_root_mismatch', 'root_binding_changed', 'packet_changed', 'current_work_changed', 'project_unavailable', 'managed_run_conflict', 'worktree_changed', 'freshness_expired', 'explicitly_revoked', 'superseded')),
    lifecycle_updated_at TEXT NOT NULL CHECK (length(trim(lifecycle_updated_at)) > 0),
    consumed_run_id TEXT CHECK (consumed_run_id IS NULL),`;
    const consumedIndex = `  CREATE UNIQUE INDEX IF NOT EXISTS idx_vnext_repository_execution_consumed_run
    ON vnext_repository_execution_attachments(consumed_run_id) WHERE consumed_run_id IS NOT NULL;\n`;
    const legacySql = vNextRepositoryExecutionStoreSchemaSqlV01
      .replace(currentAttachmentLifecycle, legacyAttachmentLifecycle)
      .replace(", 'start_repository_managed_delegation'", "")
      .replace(consumedIndex, "")
      .replace(
        /  CREATE TABLE IF NOT EXISTS vnext_repository_run_resume_checkpoints[\s\S]*?  CREATE TABLE IF NOT EXISTS vnext_repository_root_rebind_receipts/u,
        "  CREATE TABLE IF NOT EXISTS vnext_repository_root_rebind_receipts",
      );
    assert(!legacySql.includes("lifecycle = 'consumed' AND consumed_run_id IS NOT NULL"));
    assert(!legacySql.includes("start_repository_managed_delegation"));
    legacy.exec(`CREATE TABLE vnext_project_identities (
      workspace_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      PRIMARY KEY (workspace_id, project_id)
    );
    INSERT INTO vnext_project_identities VALUES ('workspace:migration', 'project:migration');`);
    legacy.exec(legacySql);
    const fingerprint = (value: string) => `sha256:${value.repeat(64).slice(0, 64)}`;
    legacy.prepare(`INSERT INTO vnext_repository_execution_attachments (
      attachment_id, attachment_version, workspace_id, project_id,
      node_scope_fingerprint, physical_root_baseline_fingerprint,
      root_binding_fingerprint, task_context_packet_id,
      task_context_packet_fingerprint, current_work_fingerprint,
      project_execution_admission_fingerprint, worktree_observation_fingerprint,
      managed_run_state_fingerprint, binding_fingerprint, prepared_at,
      freshness_policy_json, lifecycle, stale_reason, lifecycle_updated_at,
      consumed_run_id
    ) VALUES (?, 'repository_execution_attachment.v0.1', 'workspace:migration',
      'project:migration', ?, ?, ?, 'packet:migration', ?, ?, ?, ?, ?, ?,
      '2026-08-04T00:00:00.000Z', '{}', 'prepared', NULL,
      '2026-08-04T00:00:00.000Z', NULL)`).run(
        fingerprint("a"),
        fingerprint("b"),
        fingerprint("c"),
        fingerprint("d"),
        fingerprint("e"),
        fingerprint("f"),
        fingerprint("1"),
        fingerprint("2"),
        fingerprint("3"),
        fingerprint("4"),
      );
    migrateVNextRepositoryExecutionStoreV01(legacy);
    const migrated = legacy.prepare(
      "SELECT lifecycle, consumed_run_id FROM vnext_repository_execution_attachments",
    ).get() as { lifecycle: string; consumed_run_id: string | null };
    assert.deepEqual(migrated, { lifecycle: "prepared", consumed_run_id: null });
    const attachmentSql = String(legacy.prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'vnext_repository_execution_attachments'",
    ).pluck().get());
    const decisionSql = String(legacy.prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'vnext_repository_execution_decision_requests'",
    ).pluck().get());
    assert(attachmentSql.includes("lifecycle = 'consumed' AND consumed_run_id IS NOT NULL"));
    assert(decisionSql.includes("start_repository_managed_delegation"));
    assert(decisionSql.includes("resume_repository_managed_delegation"));
    assert(legacy.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'vnext_repository_managed_resume_attempts'",
    ).get());
    assert(legacy.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'vnext_repository_managed_resume_runtime_claims'",
    ).get());
    assert(legacy.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'vnext_repository_managed_resume_runtime_claim_history'",
    ).get());
    assert(legacy.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'vnext_repository_managed_resume_cancellations'",
    ).get());
    assert(legacy.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_vnext_repository_managed_resume_attempts_run'",
    ).get());
    assert(legacy.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_vnext_repository_execution_consumed_run'",
    ).get());
  } finally {
    legacy.close();
  }
}

async function assertPreTransactionBaselineRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "baseline-race-repository",
    "Baseline Race Repository",
    "2026-08-04T01:02:20.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:02:30.000Z");
  await assert.rejects(startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:02:32.000Z",
    platform: "darwin",
    before_start_transaction: () => {
      db.prepare(
        "DELETE FROM vnext_physical_root_baselines WHERE workspace_id = ? AND project_id = ?",
      ).run(workspaceId, fixture.project_id);
    },
  }));
  assert.equal(countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`), 0);
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "prepared");
}

async function assertPreTransactionManagedRunRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "managed-run-race-repository",
    "Managed Run Race Repository",
    "2026-08-04T01:02:40.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:02:50.000Z");
  await assert.rejects(startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:02:52.000Z",
    platform: "darwin",
    before_start_transaction: () => insertManagedRunFixtureV01(
      db,
      workspaceId,
      fixture.project_id,
      "host-run:managed-race-fixture",
      "2026-08-04T01:02:51.500Z",
    ),
  }));
  assert.equal(
    countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`),
    1,
  );
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "prepared");
}

async function assertAtomicRollbackBoundariesV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "rollback-repository",
    "Rollback Repository",
    "2026-08-04T01:01:00.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:01:10.000Z");
  for (const boundary of [
    "after_run_claim_admitted_inside_transaction",
    "after_attachment_consumed_inside_transaction",
    "after_decision_consumed_inside_transaction",
  ] as const) {
    await assert.rejects(startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
      now: () => "2026-08-04T01:01:12.000Z",
      platform: "darwin",
      [boundary]: () => { throw new Error(`injected_${boundary}`); },
    }), new RegExp(`injected_${boundary}`, "u"));
    assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "prepared");
    assert.equal(countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`), 0);
  }
}

async function assertPreTransactionPacketRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "packet-race-repository",
    "Packet Race Repository",
    "2026-08-04T01:02:00.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:02:10.000Z");
  await assert.rejects(startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:02:12.000Z",
    platform: "darwin",
    before_start_transaction: () => reviseWorkV01(
      db,
      fixture.project_id,
      fixture.work,
      "Packet race changed work",
      "2026-08-04T01:02:11.500Z",
    ),
  }));
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "prepared");
  assert.equal(countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`), 0);
}

async function assertPostCommitPacketRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "post-packet-race-repository",
    "Post Packet Race Repository",
    "2026-08-04T01:03:00.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:03:10.000Z");
  let observations = 0;
  const before = invocationCount;
  const result = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:03:12.000Z",
    platform: "darwin",
    inspect_worktree: async (root, options) => {
      const observation = await inspectRepositoryWorktreeV01(root, options);
      observations += 1;
      if (observations === 2) {
        reviseWorkV01(
          db,
          fixture.project_id,
          fixture.work,
          "Post-commit packet race changed work",
          "2026-08-04T01:03:12.500Z",
        );
      }
      return observation;
    },
  });
  assert.equal(result.status, "blocked");
  assert.equal(invocationCount, before);
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "consumed");
}

async function assertPostCommitWorktreeRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "post-worktree-race-repository",
    "Post Worktree Race Repository",
    "2026-08-04T01:04:00.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:04:10.000Z");
  let observations = 0;
  const before = invocationCount;
  const result = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:04:12.000Z",
    platform: "darwin",
    inspect_worktree: async (root, options) => {
      const observation = await inspectRepositoryWorktreeV01(root, options);
      observations += 1;
      if (observations === 2) {
        writeFileSync(path.join(root, "race.txt"), "changed during launch gate\n", "utf8");
      }
      return observation;
    },
  });
  assert.equal(result.status, "blocked");
  assert.equal(invocationCount, before);
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "consumed");
}

async function assertPostCommitPhysicalRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "post-physical-race-repository",
    "Post Physical Race Repository",
    "2026-08-04T01:04:20.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:04:30.000Z");
  const before = invocationCount;
  const result = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:04:32.000Z",
    platform: "darwin",
    after_start_transaction_commit: () => {
      renameSync(fixture.root, `${fixture.root}-replaced`);
      mkdirSync(fixture.root);
    },
  });
  assert.equal(result.status, "blocked");
  assert.equal(invocationCount, before);
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "consumed");
}

async function assertPostCommitRootRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "post-root-race-repository",
    "Post Root Race Repository",
    "2026-08-04T01:04:40.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:04:50.000Z");
  let observations = 0;
  const before = invocationCount;
  const result = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:04:52.000Z",
    platform: "darwin",
    inspect_worktree: async (root, options) => {
      const observation = await inspectRepositoryWorktreeV01(root, options);
      observations += 1;
      if (observations === 2) {
        db.prepare(
          "UPDATE vnext_project_root_bindings SET bound_at = ? WHERE workspace_id = ? AND project_id = ?",
        ).run("2026-08-04T01:04:52.500Z", workspaceId, fixture.project_id);
      }
      return observation;
    },
  });
  assert.equal(result.status, "blocked");
  assert.equal(invocationCount, before);
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "consumed");
}

async function assertPostCommitManagedRunRaceV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "post-run-race-repository",
    "Post Run Race Repository",
    "2026-08-04T01:05:00.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:05:10.000Z");
  let observations = 0;
  const before = invocationCount;
  const result = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:05:12.000Z",
    platform: "darwin",
    inspect_worktree: async (root, options) => {
      const observation = await inspectRepositoryWorktreeV01(root, options);
      observations += 1;
      if (observations === 2) {
        insertManagedRunFixtureV01(
          db,
          workspaceId,
          fixture.project_id,
          "host-run:post-commit-managed-race",
          "2026-08-04T01:05:12.500Z",
        );
      }
      return observation;
    },
  });
  assert.equal(result.status, "blocked");
  assert.equal(invocationCount, before);
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "consumed");
}

async function assertAdapterCapabilityRaceV01(
  db: Database.Database,
  workspaceId: string,
): Promise<void> {
  let adapterVersion = "deterministic-codex-adapter.v0.1";
  let capabilityVersion = "deterministic-codex-capability.v0.1";
  let localInvocations = 0;
  const service = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => {
      const delegate = createDeterministicCodexAdapterV01();
      return {
        ...delegate,
        adapter_version: adapterVersion,
        capability_version: capabilityVersion,
        invoke(request, control) {
          localInvocations += 1;
          return delegate.invoke(request, control);
        },
      };
    },
    now: () => "2026-08-04T01:05:32.000Z",
  });
  try {
    const fixture = await createPreparedFixtureV01(
      db,
      "adapter-race-repository",
      "Adapter Race Repository",
      "2026-08-04T01:05:20.000Z",
    );
    selectProjectV01(db, workspaceId, fixture.project_id);
    const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:05:30.000Z");
    const result = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
      now: () => "2026-08-04T01:05:32.000Z",
      platform: "darwin",
      after_post_commit_launch_gate: () => {
        adapterVersion = "deterministic-codex-adapter.v0.1.changed";
        capabilityVersion = "deterministic-codex-capability.v0.1.changed";
      },
    });
    assert.equal(result.status, "blocked");
    assert.equal(localInvocations, 0);
    assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "consumed");
  } finally {
    await service.shutdown();
  }
}

type ManagedCancellationCountersV01 = {
  invocations: number;
  cancellation_signals: number;
};

function createCancellableRepositoryServiceV01(
  now: () => string,
  counters: ManagedCancellationCountersV01,
  holdUntil?: (finish: () => void) => void,
): LiveNativeHostRunServiceV01 {
  return new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => {
      const delegate = createDeterministicCodexAdapterV01({ now });
      return {
        ...delegate,
        invoke(request, control) {
          counters.invocations += 1;
          let settled = false;
          let resolveResult!: (
            value: Awaited<ReturnType<typeof delegate.invoke>["result"]>,
          ) => void;
          let rejectResult!: (error: unknown) => void;
          const result = new Promise<
            Awaited<ReturnType<typeof delegate.invoke>["result"]>
          >((resolve, reject) => {
            resolveResult = resolve;
            rejectResult = reject;
          });
          const finish = () => {
            if (settled) return;
            settled = true;
            try {
              const delegated = delegate.invoke(request, control);
              void delegated.result.then(resolveResult, rejectResult);
            } catch (error) {
              rejectResult(error);
            }
          };
          const observeCancellation = () => {
            counters.cancellation_signals += 1;
            if (!holdUntil) finish();
          };
          holdUntil?.(finish);
          control.cancellation_signal.addEventListener(
            "abort",
            observeCancellation,
            { once: true },
          );
          if (control.cancellation_signal.aborted) observeCancellation();
          return {
            result,
            settled: result.then(() => undefined, () => undefined),
            request_stop: async () => { if (!holdUntil) finish(); },
          };
        },
      };
    },
    now,
  });
}

type ManagedTaskFixture = {
  db: Database.Database; config: VNextLocalOperatorPilotConfigV01; binding: ManagedDelegationTaskBindingV01;
  counters: ManagedCancellationCountersV01; service: LiveNativeHostRunServiceV01; now: () => string;
  invoke(action: ManagedDelegationTaskActionV01): ReturnType<typeof invokeManagedDelegationTaskV01>;
  finish(): Promise<void>; advanceToExpiry(): void;
};

async function withManagedTaskFixture(db: Database.Database, name: string, observe: (fixture: ManagedTaskFixture) => Promise<void>,
  grant: typeof grantDecisionV01 = grantDecisionV01) {
  const start = Date.now() - 10_000;
  let clock = start + 8_000;
  const now = () => new Date(clock).toISOString();
  const counters = { invocations: 0, cancellation_signals: 0 };
  let release: (() => void) | undefined;
  const service = createCancellableRepositoryServiceV01(now, counters, finish => { release = finish; });
  try {
    const fixture = await createPreparedFixtureV01(db, name, "Task fixture " + name, new Date(start).toISOString());
    const request = await requestAndGrantV01(db, service, fixture, new Date(start + 4000).toISOString(), grant);
    const { config, ...binding } = startInputV01(fixture, request);
    const invoke = (action: ManagedDelegationTaskActionV01) => invokeManagedDelegationTaskV01(db, config, binding, action, service, { now, platform: "darwin" });
    await observe({ db, config, binding, service, now, counters, invoke,
      async finish() {
        const run = readRepositoryExecutionAttachmentV01(db, binding.attachment_id)?.consumed_run_id;
        assert(release && run, "the granted task must have started once before settlement");
        release();
        await waitForTerminalV01(db, run);
      },
      advanceToExpiry() { clock = Date.parse(request.granted.expires_at); },
    });
  } finally {
    release?.();
    await service.shutdown();
  }
}

async function assertManagedTasks(db: Database.Database) {
  const denied = (error: unknown) => error instanceof ManagedDelegationTaskErrorV01 && error.code === "managed_task_unavailable";
  await withManagedTaskFixture(db, "mcp-task-completion", async f => {
    const missing = { kind: "get", taskId: "unissued" } as const;
    await assert.rejects(f.invoke(missing), denied);
    const dependencies = { now: f.now, platform: "darwin" as const };
    const otherOperator = (action: ManagedDelegationTaskActionV01) =>
      invokeManagedDelegationTaskV01(db, { ...f.config, operator_id: "another-operator" }, f.binding, action, f.service, dependencies);
    await assert.rejects(invokeManagedDelegationTaskV01(db, { ...f.config, workspace_id: "workspace:another" }, f.binding,
      { kind: "start" }, f.service, dependencies), denied);
    await assert.rejects(otherOperator({ kind: "start" }), denied);
    await assert.rejects(otherOperator(missing), denied);
    assert.equal(f.counters.invocations, 0);
    const runsBefore = count(db, "autonomy_runs");
    const recover = { kind: "recover" } as const;
    await assert.rejects(f.invoke(recover), denied);
    assert.equal(count(db, "autonomy_runs"), runsBefore);
    // Two independently opened handles must observe one admission. First
    // prove a rejected claim is shared and removed without spending the grant.
    const second = openDatabaseV01();
    const startBoth = async (before_start_transaction: () => void) =>
      Promise.allSettled([db, second].map(handle => invokeManagedDelegationTaskV01(
        handle, f.config, f.binding, { kind: "start" }, f.service, { ...dependencies, before_start_transaction })));
    let attempts = 0;
    const failure = new Error("synthetic_before_claim");
    const started = await (async () => {
      try {
        const failed = await startBoth(() => { attempts++; throw failure; });
        assert(failed.every(value => value.status === "rejected" && value.reason === failure));
        assert.equal(attempts, 1);
        assert.equal(count(db, "autonomy_runs"), runsBefore);
        assert.equal(f.counters.invocations, 0);
        const [first, duplicate] = await startBoth(() => { attempts++; });
        if (first.status === "rejected") throw first.reason;
        if (duplicate.status === "rejected") throw duplicate.reason;
        assert.equal(duplicate.value.taskId, first.value.taskId);
        assert.equal(attempts, 2);
        assert.equal(count(db, "autonomy_runs"), runsBefore + 1);
        return first.value;
      } finally { second.close(); }
    })();
    assert.deepEqual(await f.invoke(recover), started);
    await assert.rejects(otherOperator(recover), denied);
    assert.equal(started.status, "working");
    assert.match(started.taskId, /^task-[a-f0-9]{64}$/);
    assert(started.ttlMs > 0 && started.ttlMs <= 15 * 60_000);
    const get = { kind: "get", taskId: started.taskId } as const;
    assert.deepEqual(await f.invoke({ kind: "start" }), started);
    assert.deepEqual(await f.invoke({ ...get, kind: "update" }), started);
    await assert.rejects(f.invoke(missing), denied);
    await assert.rejects(invokeManagedDelegationTaskV01(db, f.config, { ...f.binding, decision_grant_fingerprint: "sha256:" + "0".repeat(64) }, get, f.service, dependencies), denied);
    for (const action of [{ kind: "start" }, get, { ...get, kind: "cancel" }, { ...get, kind: "update" }] as const) {
      await assert.rejects(otherOperator(action), denied);
    }
    const reopened = openDatabaseV01();
    try {
      assert.deepEqual(await invokeManagedDelegationTaskV01(reopened, f.config, f.binding, get, f.service, dependencies), started);
    } finally { reopened.close(); }
    // A missing registered root makes the matching current work unavailable even with the original grant.
    const attachment = readRepositoryExecutionAttachmentV01(db, f.binding.attachment_id)!;
    const root = path.join(ROOT, "mcp-task-completion");
    renameSync(root, root + "-offline");
    try { await assert.rejects(f.invoke(get), denied); } finally { renameSync(root + "-offline", root); }
    await f.finish();
    const done = await f.invoke(get);
    assert.equal(done.status, "completed");
    assert.equal(done.result?.resultType, "complete");
    assert.equal(done.result?.isError, false);
    assert.equal(done.result?.structuredContent.run_status, "completed");
    assert.equal(done.result?.structuredContent.requester_adoption, "not_checked");
    assert.equal(done.ttlMs, started.ttlMs);
    const budget = readAutonomyRunLedgerRecord(attachment.consumed_run_id!, { db })!.budget_snapshot;
    const requestAnotherDecision = (i: number) => createRepositoryExecutionDecisionRequestV01(db, {
      workspace_id: f.config.workspace_id, project_id: f.config.project_id,
      action: "revoke_attachment", expected_state: { fixture_decision_index: i },
    }, { now: f.now });
    // Superseding more than the native 16-row history limit must retain a live task's consumed grant.
    for (let i = 0; i < 20; i++) requestAnotherDecision(i);
    assert.deepEqual(await f.invoke(get), done);
    assert.deepEqual(await f.invoke(recover), done);
    f.advanceToExpiry();
    for (const action of [get, recover, { kind: "cancel", taskId: get.taskId }, { kind: "start" }] as const) {
      await assert.rejects(f.invoke(action), (e: unknown) => e instanceof ManagedDelegationTaskErrorV01 && e.code === "managed_task_expired");
    }
    requestAnotherDecision(20);
    assert.equal(readRepositoryExecutionDecisionRequestV01(db, f.binding.decision_request_fingerprint), null);
    assert.deepEqual(readAutonomyRunLedgerRecord(attachment.consumed_run_id!, { db })!.budget_snapshot, budget);
    assert.equal(count(db, "autonomy_runs"), runsBefore + 1);
    assert.deepEqual(f.counters, { invocations: 1, cancellation_signals: 0 });
  });
  await withManagedTaskFixture(db, "mcp-task-cancel", async f => {
    const { taskId } = await f.invoke({ kind: "start" });
    const cancel = { kind: "cancel", taskId } as const;
    const intent = await f.invoke(cancel);
    assert.equal(intent.status, "working");
    assert.match(intent.statusMessage!, /Cancellation has been requested/);
    assert.equal((await f.invoke(cancel)).status, "working");
    await f.finish();
    assert.equal((await f.invoke({ kind: "get", taskId })).status, "cancelled");
    assert.deepEqual(f.counters, { invocations: 1, cancellation_signals: 1 });
  });
  await withManagedTaskFixture(db, "mcp-task-blocked", async f => {
    const blocked = await invokeManagedDelegationTaskV01(db, f.config, f.binding, { kind: "start" }, f.service, {
      now: f.now, platform: "darwin",
      after_start_transaction_commit() { throw new Error("fixture_launch_unavailable"); },
    });
    assert.equal(blocked.status, "completed");
    assert.equal(blocked.result?.resultType, "complete");
    assert.equal(blocked.result?.isError, true);
    assert.equal(blocked.result?.structuredContent.run_status, "blocked");
    assert.deepEqual(await f.invoke({ kind: "get", taskId: blocked.taskId }), blocked);
    assert.deepEqual(f.counters, { invocations: 0, cancellation_signals: 0 });
  });
  await withManagedTaskFixture(db, "mcp-task-legacy", async f => {
    const unattributed = (error: unknown) => error instanceof ManagedDelegationTaskErrorV01 &&
      error.code === "managed_task_grant_unattributed";
    const start = { kind: "start" } as const;
    await assert.rejects(f.invoke(start), unattributed);
    assert.equal(f.counters.invocations, 0);
    const nativeStart = () => startRepositoryManagedDelegationV01(db, { config: f.config, ...f.binding }, f.service,
      { now: f.now, platform: "darwin" });
    const started = await nativeStart();
    assert.equal(started.status, "accepted");
    await f.finish();
    const replay = await nativeStart();
    assert.equal(replay.status, "exact_replay");
    assert.equal(replay.run_id, started.run_id);
    await assert.rejects(f.invoke(start), unattributed);
    assert.deepEqual(f.counters, { invocations: 1, cancellation_signals: 0 });
    assert.equal(readRepositoryExecutionDecisionRequestV01(db, f.binding.decision_request_fingerprint)?.grant_fingerprint,
      f.binding.decision_grant_fingerprint);
  }, (db, request, now) => {
    // Materialize the original persisted record from a pending request, as an older installation did.
    const fingerprint = createProtocolSha256V01(canonicalizeProtocolValueV01({
      grant_version: "repository_execution_decision_grant.v0.1",
      request_fingerprint: request.request_fingerprint, confirmation_source: "browser_same_origin_button",
    }));
    db.transaction(() => assert(updateRepositoryExecutionDecisionInsideTransactionV01(db, {
      request_fingerprint: request.request_fingerprint, from: ["pending"], to: "granted", granted_at: now,
      grant_fingerprint: fingerprint, confirmation_source: "browser_same_origin_button",
    }))).immediate();
    return { ...request, status: "granted", grant_fingerprint: fingerprint };
  });
  console.log(JSON.stringify({ managed_delegation_tasks: "pass", operations: 4, worker_starts: 3, cancellation_signals: 1,
    reconnect_and_grant_checks: true, historical_native_replay: true, blocked_tool_errors: 1, ttl_expiry: true,
    retained_through_decision_churn: true, provider_calls: 0 }));
}

async function assertExactReplayStateMatrixV01(
  db: Database.Database,
  workspaceId: string,
): Promise<void> {
  const queuedFixture = await createPreparedFixtureV01(
    db,
    "replay-queued-repository",
    "Replay Queued Repository",
    "2026-08-04T01:05:33.000Z",
  );
  const queuedService = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => createDeterministicCodexAdapterV01(),
    now: () => "2026-08-04T01:05:39.000Z",
  });
  try {
    const request = await requestAndGrantV01(
      db,
      queuedService,
      queuedFixture,
      "2026-08-04T01:05:36.000Z",
    );
    let queuedReplay: Awaited<
      ReturnType<typeof startRepositoryManagedDelegationV01>
    > | null = null;
    const before = invocationCount;
    const blocked = await startRepositoryManagedDelegationV01(
      db,
      startInputV01(queuedFixture, request),
      queuedService,
      {
        now: () => "2026-08-04T01:05:38.000Z",
        platform: "darwin",
        after_start_transaction_commit: async () => {
          queuedReplay = await startRepositoryManagedDelegationV01(
            db,
            startInputV01(queuedFixture, request),
            queuedService,
          );
          throw new Error("injected_post_commit_block_after_queued_replay");
        },
      },
    );
    assert(queuedReplay);
    assertExactReplayProjectionV01(queuedReplay, "queued");
    assert.equal(blocked.status, "blocked");
    const blockedReplay = await startRepositoryManagedDelegationV01(
      db,
      startInputV01(queuedFixture, request),
      queuedService,
    );
    assertExactReplayProjectionV01(blockedReplay, "blocked");
    assert.equal(invocationCount, before);
  } finally {
    await queuedService.shutdown();
  }

  const counters = { invocations: 0, cancellation_signals: 0 };
  let now = "2026-08-04T01:05:55.000Z";
  const service = createCancellableRepositoryServiceV01(() => now, counters);
  try {
    const fixture = await createPreparedFixtureV01(
      db,
      "replay-live-repository",
      "Replay Live Repository",
      "2026-08-04T01:05:42.000Z",
    );
    const request = await requestAndGrantV01(
      db,
      service,
      fixture,
      "2026-08-04T01:05:50.000Z",
    );
    const input = startInputV01(fixture, request);
    const started = await startRepositoryManagedDelegationV01(
      db,
      input,
      service,
      { now: () => "2026-08-04T01:05:52.000Z", platform: "darwin" },
    );
    assert.equal(started.status, "accepted");
    setManagedRunStatusV01(db, started.run_id, "running", now);
    const runningReplay = await startRepositoryManagedDelegationV01(
      db,
      input,
      service,
    );
    assertExactReplayProjectionV01(runningReplay, "running");

    now = "2026-08-04T01:05:56.000Z";
    setManagedRunStatusV01(db, started.run_id, "waiting_for_approval", now);
    const waitingReplay = await startRepositoryManagedDelegationV01(
      db,
      input,
      service,
    );
    assertExactReplayProjectionV01(waitingReplay, "waiting_for_approval");

    const disconnectedService = new LiveNativeHostRunServiceV01({
      open_database: () => openDatabaseV01(),
      adapter_factory: () => createDeterministicCodexAdapterV01(),
    });
    try {
      const disconnectedReplay = await startRepositoryManagedDelegationV01(
        db,
        input,
        disconnectedService,
      );
      assertExactReplayProjectionV01(disconnectedReplay, "paused");
      assert.equal(disconnectedReplay.projection.reconciliation_required, true);
      assert.match(disconnectedReplay.ordinary_text, /paused and disconnected/u);
    } finally {
      await disconnectedService.shutdown();
    }

    const waiting = readAutonomyRunLedgerRecord(started.run_id, { db });
    assert(waiting);
    const cancelled = await cancelRepositoryManagedDelegationV01(db, {
      config: operatorConfig(workspaceId, fixture.project_id),
      attachment_id: fixture.attachment_id,
      expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
      run_id: started.run_id,
      control_revision: Number(waiting.metadata.control_revision),
    }, service);
    assert.equal(cancelled.status, "cancel_requested");
    assert.equal(counters.cancellation_signals, 1);
    await waitForTerminalV01(db, started.run_id);
    const cancelledReplay = await startRepositoryManagedDelegationV01(
      db,
      input,
      service,
    );
    assertExactReplayProjectionV01(cancelledReplay, "cancelled");
    assert.equal(counters.invocations, 1);
  } finally {
    await service.shutdown();
  }
}

function assertExactReplayProjectionV01(
  result: Awaited<ReturnType<typeof startRepositoryManagedDelegationV01>>,
  expectedStatus: "queued" | "running" | "waiting_for_approval" | "paused" | "blocked" | "completed" | "cancelled",
): void {
  assert.equal(result.status, "exact_replay");
  assert.equal(result.projection.status, expectedStatus);
  assert.equal(result.authority.worker_started, false);
  assert.equal(result.authority.project_files_may_be_written, false);
  assert.equal(result.authority.project_commands_may_be_executed, false);
  assert.equal(result.authority.provider_egress_may_occur, false);
  const expectedText = expectedStatus === "waiting_for_approval"
    ? "waiting for approval"
    : expectedStatus;
  assert.equal(result.ordinary_text.includes(expectedText), true, result.ordinary_text);
}

function setManagedRunStatusV01(
  db: Database.Database,
  runId: string,
  status: "running" | "waiting_for_approval",
  now: string,
): void {
  const run = readAutonomyRunLedgerRecord(runId, { db });
  assert(run);
  updateAutonomyRunLedgerFields(runId, {
    status,
    updated_at: now,
    metadata: {
      ...run.metadata,
      control_revision: Number(run.metadata.control_revision) + 1,
      reconciliation_required: false,
      public_reason: null,
    },
  }, { db });
}

function injectCurrentPacketDriftV01(
  db: Database.Database,
  fixture: PreparedFixtureV01,
): void {
  const attachment = readRepositoryExecutionAttachmentV01(
    db,
    fixture.attachment_id,
  );
  assert(attachment);
  const row = db.prepare(`SELECT payload_json
    FROM vnext_core_records
    WHERE workspace_id = ? AND project_id = ?
      AND record_kind = 'task_context_packet' AND record_id = ?`).get(
        fixture.workspace_id,
        fixture.project_id,
        attachment.task_context_packet_id,
      ) as { payload_json: string } | undefined;
  assert(row);
  const packet = JSON.parse(row.payload_json) as {
    task?: { goal?: string };
  };
  assert(packet.task);
  packet.task.goal = "Injected post-admission packet drift";
  db.exec("DROP TRIGGER trg_vnext_core_records_immutable_update");
  try {
    db.prepare(`UPDATE vnext_core_records SET payload_json = ?
      WHERE workspace_id = ? AND project_id = ?
        AND record_kind = 'task_context_packet' AND record_id = ?`).run(
          JSON.stringify(packet),
          fixture.workspace_id,
          fixture.project_id,
          attachment.task_context_packet_id,
        );
  } finally {
    db.exec(`CREATE TRIGGER trg_vnext_core_records_immutable_update
      BEFORE UPDATE ON vnext_core_records
      BEGIN SELECT RAISE(ABORT, 'vnext_core_records_immutable'); END`);
  }
  const current = readExpectedDatabaseAdmissionStateV01(db, {
    workspace_id: fixture.workspace_id,
    project_id: fixture.project_id,
    node_scope_fingerprint: attachment.node_scope_fingerprint,
  });
  assert.notEqual(current.task_context_packet_fingerprint, attachment.task_context_packet_fingerprint);
  assert.notEqual(current.current_work_fingerprint, attachment.current_work_fingerprint);
}

async function assertCancellationDriftMatrixV01(
  db: Database.Database,
  workspaceId: string,
): Promise<void> {
  const cases: Array<{
    id: string;
    mutate: (input: {
      fixture: PreparedFixtureV01;
      run_id: string;
      set_now: (value: string) => void;
    }) => void | Promise<void>;
  }> = [
    {
      id: "packet_expired",
      mutate: ({ set_now }) => set_now("2036-08-04T01:00:00.000Z"),
    },
    {
      id: "current_work_packet_changed",
      mutate: ({ fixture }) => injectCurrentPacketDriftV01(db, fixture),
    },
    {
      id: "root_unavailable",
      mutate: ({ fixture }) => {
        renameSync(fixture.root, `${fixture.root}-unavailable`);
      },
    },
    {
      id: "root_binding_changed",
      mutate: ({ fixture }) => {
        const replacementRoot = createRepositoryV01("cancel-root-binding-new-root");
        db.prepare(`UPDATE vnext_project_root_bindings
          SET normalized_root = ?, bound_at = ?
          WHERE workspace_id = ? AND project_id = ?`).run(
            replacementRoot,
            "2026-08-04T01:08:31.000Z",
            fixture.workspace_id,
            fixture.project_id,
          );
      },
    },
    {
      id: "physical_baseline_unavailable",
      mutate: ({ fixture }) => {
        const removed = db.prepare(`DELETE FROM vnext_physical_root_baselines
          WHERE workspace_id = ? AND project_id = ?`).run(
            fixture.workspace_id,
            fixture.project_id,
          );
        assert.equal(removed.changes, 1);
      },
    },
    {
      id: "same_path_replaced",
      mutate: ({ fixture }) => {
        const before = statSync(fixture.root);
        renameSync(fixture.root, `${fixture.root}-original`);
        initializeRepositoryAtPathV01(fixture.root, "same-path-replacement");
        const after = statSync(fixture.root);
        assert.notEqual(`${before.dev}:${before.ino}`, `${after.dev}:${after.ino}`);
      },
    },
    {
      id: "browser_project_b_selected",
      mutate: async ({ fixture }) => {
        const projectB = await createPreparedFixtureV01(
          db,
          `cancel-browser-b-${fixture.project_id.slice(-8)}`,
          "Cancellation Browser B",
          "2026-08-04T01:08:32.000Z",
        );
        selectProjectV01(db, workspaceId, projectB.project_id);
        assert.equal(
          readActiveProjectSelectionV01(db, workspaceId)?.project_id,
          projectB.project_id,
        );
      },
    },
    {
      id: "waiting_for_approval",
      mutate: ({ run_id }) => {
        setManagedRunStatusV01(
          db,
          run_id,
          "waiting_for_approval",
          "2026-08-04T01:08:33.000Z",
        );
      },
    },
  ];

  for (let index = 0; index < cases.length; index += 1) {
    const entry = cases[index]!;
    let now = new Date(Date.parse("2026-08-04T01:08:00.000Z") + index * 60_000)
      .toISOString();
    const counters = { invocations: 0, cancellation_signals: 0 };
    const service = createCancellableRepositoryServiceV01(() => now, counters);
    try {
      const fixture = await createPreparedFixtureV01(
        db,
        `cancel-drift-${entry.id}`,
        `Cancel Drift ${entry.id}`,
        now,
      );
      const request = await requestAndGrantV01(
        db,
        service,
        fixture,
        new Date(Date.parse(now) + 10_000).toISOString(),
      );
      const started = await startRepositoryManagedDelegationV01(
        db,
        startInputV01(fixture, request),
        service,
        {
          now: () => new Date(Date.parse(now) + 12_000).toISOString(),
          platform: "darwin",
        },
      );
      assert.equal(started.status, "accepted", entry.id);
      setManagedRunStatusV01(
        db,
        started.run_id,
        "running",
        new Date(Date.parse(now) + 13_000).toISOString(),
      );
      const runCount = count(db, "autonomy_runs");
      const decisions = countWhere(db, "vnext_core_records", "record_kind = 'review_decision'");
      const transitions = countWhere(db, "vnext_core_records", "record_kind = 'state_transition_receipt'");
      await entry.mutate({
        fixture,
        run_id: started.run_id,
        set_now: (value) => { now = value; },
      });
      const run = readAutonomyRunLedgerRecord(started.run_id, { db });
      assert(run);
      const cancelled = await cancelRepositoryManagedDelegationV01(db, {
        config: operatorConfig(workspaceId, fixture.project_id),
        attachment_id: fixture.attachment_id,
        expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
        run_id: started.run_id,
        control_revision: Number(run.metadata.control_revision),
      }, service);
      assert.equal(cancelled.status, "cancel_requested", entry.id);
      assert.equal(cancelled.run_id, started.run_id, entry.id);
      assert.equal(counters.invocations, 1, entry.id);
      assert.equal(counters.cancellation_signals, 1, entry.id);
      assert.equal(count(db, "autonomy_runs"), runCount, entry.id);
      assert.equal(
        countWhere(db, "vnext_core_records", "record_kind = 'review_decision'"),
        decisions,
        entry.id,
      );
      assert.equal(
        countWhere(db, "vnext_core_records", "record_kind = 'state_transition_receipt'"),
        transitions,
        entry.id,
      );
    } finally {
      await service.shutdown();
      assert.equal(counters.cancellation_signals, 1, entry.id);
    }
  }
}

async function assertCancellationWithoutControllerV01(
  db: Database.Database,
  workspaceId: string,
): Promise<void> {
  let now = "2026-08-04T01:20:00.000Z";
  const counters = { invocations: 0, cancellation_signals: 0 };
  const owner = createCancellableRepositoryServiceV01(() => now, counters);
  const observer = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => createDeterministicCodexAdapterV01(),
  });
  try {
    const fixture = await createPreparedFixtureV01(
      db,
      "cancel-controller-missing",
      "Cancel Controller Missing",
      now,
    );
    const request = await requestAndGrantV01(
      db,
      owner,
      fixture,
      "2026-08-04T01:20:10.000Z",
    );
    const started = await startRepositoryManagedDelegationV01(
      db,
      startInputV01(fixture, request),
      owner,
      { now: () => "2026-08-04T01:20:12.000Z", platform: "darwin" },
    );
    setManagedRunStatusV01(db, started.run_id, "running", "2026-08-04T01:20:13.000Z");
    const run = readAutonomyRunLedgerRecord(started.run_id, { db });
    assert(run);
    const runCount = count(db, "autonomy_runs");
    const result = await cancelRepositoryManagedDelegationV01(db, {
      config: operatorConfig(workspaceId, fixture.project_id),
      attachment_id: fixture.attachment_id,
      expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
      run_id: started.run_id,
      control_revision: Number(run.metadata.control_revision),
    }, observer);
    assert.equal(result.status, "reconciliation_required");
    assert.equal(result.projection.status, "paused");
    assert.equal(result.projection.reconciliation_required, true);
    assert.equal(result.projection.capability.status, "disconnected");
    assert.match(result.ordinary_text, /no owned worker was available to signal/u);
    assert.equal(counters.cancellation_signals, 0);
    assert.equal(count(db, "autonomy_runs"), runCount);
  } finally {
    await observer.shutdown();
    await owner.shutdown();
    assert.equal(counters.cancellation_signals, 1);
    now = "2026-08-04T01:20:20.000Z";
  }
}

async function assertQueuedCancellationV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "queued-cancel-repository",
    "Queued Cancel Repository",
    "2026-08-04T01:05:40.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:05:50.000Z");
  const before = invocationCount;
  const config = operatorConfig(workspaceId, fixture.project_id);
  let cancelledRunId = "";
  const result = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:05:52.000Z",
    platform: "darwin",
    after_start_transaction_commit: async ({ run_id }) => {
      cancelledRunId = run_id;
      const queued = readAutonomyRunLedgerRecord(run_id, { db });
      assert(queued);
      await service.cancelRepositoryDelegationV01({
        config,
        run_ref: run_id,
        attachment_id: fixture.attachment_id,
        expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
        control_revision: Number(queued.metadata.control_revision),
      });
    },
  });
  assert.equal(result.status, "blocked");
  assert.equal(invocationCount, before);
  assert.equal(readAutonomyRunLedgerRecord(cancelledRunId, { db })?.status, "cancelled");
  const replay = await cancelRepositoryManagedDelegationV01(db, {
    config,
    attachment_id: fixture.attachment_id,
    expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
    run_id: cancelledRunId,
    control_revision: 0,
  }, service);
  assert.equal(replay.status, "exact_replay");
  assert.equal(replay.run_id, cancelledRunId);
  assert.equal(readAutonomyRunLedgerRecord(cancelledRunId, { db })?.status, "cancelled");
}

/** The existing repository attachment controller can own independent projects at
 * once. Explicit barriers keep both invocations live until a scoped cancellation. */
async function assertIndependentManagedRunsV01(db: Database.Database, workspaceId: string): Promise<void> {
  const controls = new Map<string, { request: NativeHostRequestV01; control: NativeHostInvocationControlV01; finish: () => void }>();
  const now = () => "2026-08-04T08:00:20.000Z";
  const delegate = createDeterministicCodexAdapterV01({ now });
  const service = new LiveNativeHostRunServiceV01({ open_database: openDatabaseV01, now, adapter_factory: () => ({ ...delegate,
    invoke(request, control) {
      assert.equal(controls.has(request.project_id), false);
      let release!: () => void;
      const barrier = new Promise<void>(resolve => { release = resolve; });
      const finish = () => release();
      control.cancellation_signal.addEventListener("abort", finish, { once: true });
      const result = barrier.then(() => delegate.invoke(request, control).result)
        .finally(() => control.cancellation_signal.removeEventListener("abort", finish));
      const settled = result.then(() => undefined, () => undefined);
      controls.set(request.project_id, { request, control, finish });
      return { result, settled, request_stop: async () => { finish(); await settled; } };
    },
  }) });
  const drain = repositoryDrainV01(service);
  async function progress(projectId: string, number: number) {
    const owned = controls.get(projectId)!;
    await owned.control.lifecycle_sink!.report_event({ event_id: `native-host-event:independent:${projectId}:${number}`,
      run_id: owned.request.run_id, state: "running", event_kind: "thread_status_changed", observed_at: now(),
      coverage: "observed", host_refs: [], bounded_metadata: { progress: number } });
  }
  try {
    const a = await createPreparedFixtureV01(db, "independent-managed-a", "Independent managed A", "2026-08-04T08:00:00.000Z");
    const b = await createPreparedFixtureV01(db, "independent-managed-b", "Independent managed B", "2026-08-04T08:00:03.000Z");
    const start = async (fixture: typeof a) => {
      const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T08:00:10.000Z");
      const input = startInputV01(fixture, request);
      const clock = { now: () => "2026-08-04T08:00:12.000Z", platform: "darwin" as const };
      if (fixture === a) {
        await assert.rejects(startRepositoryManagedDelegationV01(db, input, service, {
          ...clock,
          after_decision_consumed_inside_transaction: () => {
            assert(db.inTransaction);
            assert.equal(readRepositoryExecutionDecisionRequestV01(db, input.decision_request_fingerprint)?.status, "consumed");
            drain.begin();
          },
        }), { code: "live_host_draining", status: 503 });
        assert.equal(db.inTransaction, false);
        assert.equal(readRepositoryExecutionDecisionRequestV01(db, input.decision_request_fingerprint)?.status, "granted");
        assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "prepared");
        assert.equal(countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`), 0);
        assert.equal(controls.size, 0);
        await drain.settled();
        drain.abort();
      }
      return startRepositoryManagedDelegationV01(db, input, service, {
        ...clock,
        after_start_transaction_commit: () => {
          if (fixture !== b) return;
          assert.equal(db.inTransaction, false);
          drain.begin();
          assert.equal(drain.inspect().controllers, 1);
        },
      });
    };
    const startedA = await start(a); await progress(a.project_id, 1);
    const startedB = await start(b); await progress(b.project_id, 1);
    assert.deepEqual(drain.inspect(), { status: "draining", requests: 0, controllers: 2 });
    assert.equal(startedA.status, "accepted"); assert.equal(startedB.status, "accepted");
    assert.notEqual(controls.get(a.project_id)!.request.root_scope.canonical_root, controls.get(b.project_id)!.request.root_scope.canonical_root);
    assert.equal(service.read(operatorConfig(workspaceId, a.project_id)).status, "running");
    assert.equal(service.read(operatorConfig(workspaceId, b.project_id)).status, "running");
    await progress(a.project_id, 2); await progress(b.project_id, 2);
    selectProjectV01(db, workspaceId, a.project_id); await progress(b.project_id, 3); selectProjectV01(db, workspaceId, b.project_id);
    const aRun = readAutonomyRunLedgerRecord(startedA.run_id, { db })!;
    const cancelled = await cancelRepositoryManagedDelegationV01(db, { config: operatorConfig(workspaceId, a.project_id),
      attachment_id: a.attachment_id, expected_attachment_binding_fingerprint: a.binding_fingerprint,
      run_id: startedA.run_id, control_revision: Number(aRun.metadata.control_revision) }, service);
    assert.equal(cancelled.status, "cancel_requested");
    await waitForTerminalV01(db, startedA.run_id);
    assert.equal(drain.inspect().status, "draining");
    assert.equal(service.read(operatorConfig(workspaceId, a.project_id)).status, "cancelled");
    assert.equal(controls.get(b.project_id)!.control.cancellation_signal.aborted, false);
    assert.equal(service.read(operatorConfig(workspaceId, b.project_id)).status, "running");
    await progress(b.project_id, 4); controls.get(b.project_id)!.finish();
    await waitForTerminalV01(db, startedB.run_id);
    await drain.settled();
    assert.equal(service.read(operatorConfig(workspaceId, b.project_id)).status, "completed");
    assert.equal(readActiveProjectSelectionV01(db, workspaceId)!.project_id, b.project_id);
    console.log(JSON.stringify({ repository_project_independence: "pass", mode: "repository_attachment", adapter: "deterministic_zero_model",
      projects: 2, physical_roots: 2, overlapping_progress: "A1 B1 A2 B2 B3 cancelA B4", cancellation_scoped: true, provider_calls: 0 }));
  } finally { for (const owned of controls.values()) owned.finish(); await service.shutdown(); }
}

async function assertRunningCancellationV01(
  db: Database.Database,
  workspaceId: string,
): Promise<void> {
  let invocations = 0;
  const service = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => {
      const delegate = createDeterministicCodexAdapterV01({
        now: () => "2026-08-04T01:06:20.000Z",
      });
      return {
        ...delegate,
        invoke(request, control) {
          invocations += 1;
          let settled = false;
          let resolveResult!: (value: Awaited<ReturnType<typeof delegate.invoke>["result"]>) => void;
          const result = new Promise<Awaited<ReturnType<typeof delegate.invoke>["result"]>>(
            (resolve) => { resolveResult = resolve; },
          );
          const finish = () => {
            if (settled) return;
            settled = true;
            void delegate.invoke(request, control).result.then(resolveResult);
          };
          control.cancellation_signal.addEventListener("abort", finish, { once: true });
          if (control.cancellation_signal.aborted) finish();
          return {
            result,
            settled: result.then(() => undefined, () => undefined),
            request_stop: async () => { finish(); },
          };
        },
      };
    },
    now: () => "2026-08-04T01:06:20.000Z",
  });
  try {
    const fixture = await createPreparedFixtureV01(
      db,
      "running-cancel-repository",
      "Running Cancel Repository",
      "2026-08-04T01:06:00.000Z",
    );
    selectProjectV01(db, workspaceId, fixture.project_id);
    const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:06:10.000Z");
    const started = await startRepositoryManagedDelegationV01(
      db,
      startInputV01(fixture, request),
      service,
      { now: () => "2026-08-04T01:06:12.000Z", platform: "darwin" },
    );
    assert.equal(started.status, "accepted");
    assert.equal(invocations, 1);
    const running = readAutonomyRunLedgerRecord(started.run_id, { db });
    assert(running);
    const cancelled = await cancelRepositoryManagedDelegationV01(db, {
      config: operatorConfig(workspaceId, fixture.project_id),
      attachment_id: fixture.attachment_id,
      expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
      run_id: started.run_id,
      control_revision: Number(running.metadata.control_revision),
    }, service);
    assert.equal(cancelled.status, "cancel_requested");
    assert.equal(cancelled.run_id, started.run_id);
    await waitForTerminalV01(db, started.run_id);
    assert.equal(readAutonomyRunLedgerRecord(started.run_id, { db })?.status, "cancelled");
    const replay = await cancelRepositoryManagedDelegationV01(db, {
      config: operatorConfig(workspaceId, fixture.project_id),
      attachment_id: fixture.attachment_id,
      expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
      run_id: started.run_id,
      control_revision: 0,
    }, service);
    assert.equal(replay.status, "exact_replay");
    assert.equal(replay.run_id, started.run_id);
    assert.equal(invocations, 1);
  } finally {
    await service.shutdown();
  }
}

async function assertAdapterLaunchFailureV01(
  db: Database.Database,
  workspaceId: string,
): Promise<void> {
  let invocations = 0;
  const service = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => ({
      ...createDeterministicCodexAdapterV01(),
      invoke() {
        invocations += 1;
        throw new Error("injected_repository_adapter_launch_failure");
      },
    }),
    now: () => "2026-08-04T01:06:50.000Z",
  });
  try {
    const fixture = await createPreparedFixtureV01(
      db,
      "launch-failure-repository",
      "Launch Failure Repository",
      "2026-08-04T01:06:30.000Z",
    );
    selectProjectV01(db, workspaceId, fixture.project_id);
    const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:06:40.000Z");
    const result = await startRepositoryManagedDelegationV01(
      db,
      startInputV01(fixture, request),
      service,
      { now: () => "2026-08-04T01:06:42.000Z", platform: "darwin" },
    );
    assert.equal(result.status, "blocked");
    assert.equal(invocations, 1);
    assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "consumed");
    const run = readAutonomyRunLedgerRecord(result.run_id, { db });
    assert(run);
    assert(["failed", "paused", "blocked"].includes(run.status));
  } finally {
    await service.shutdown();
  }
}

async function assertStartDecisionMismatchAndExpiryV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "decision-expiry-repository",
    "Decision Expiry Repository",
    "2026-08-04T01:07:00.000Z",
  );
  selectProjectV01(db, workspaceId, fixture.project_id);
  const request = await requestAndGrantV01(db, service, fixture, "2026-08-04T01:07:10.000Z");
  await assert.rejects(
    startRepositoryManagedDelegationV01(db, {
      ...startInputV01(fixture, request),
      decision_grant_fingerprint: `sha256:${"0".repeat(64)}`,
    }, service, {
      now: () => "2026-08-04T01:07:12.000Z",
      platform: "darwin",
    }),
  );
  await assert.rejects(
    startRepositoryManagedDelegationV01(
      db,
      startInputV01(fixture, request),
      service,
      {
        now: () => "2026-08-04T01:23:00.000Z",
        platform: "darwin",
      },
    ),
    (error: unknown) =>
      error instanceof RepositoryManagedStartExpiryV01 &&
      error.code === "repository_execution_decision_expired",
  );
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.lifecycle, "prepared");
  assert.equal(countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`), 0);

  // The same code after commit must preserve the admitted run and both consumptions.
  const admitted = await startRepositoryManagedDelegationV01(db, startInputV01(fixture, request), service, {
    now: () => "2026-08-04T01:07:12.000Z",
    platform: "darwin",
    after_start_transaction_commit: () => {
      throw new RepositoryManagedDelegationErrorV01("repository_execution_decision_expired");
    },
  });
  assert.equal(admitted.status, "blocked");
  assert.equal(admitted.authority.managed_run_created, true);
  assert.equal(admitted.authority.worker_started, false);
  assert.equal(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)?.consumed_run_id, admitted.run_id);
  assert.equal(readRepositoryExecutionDecisionRequestV01(db, request.granted.request_fingerprint)?.status, "consumed");
}

async function assertStartExpiryBoundariesV01(db: Database.Database): Promise<void> {
  // Vary only the request time so the real attachment and grant retain their exact bindings.
  for (const [first, skewMs] of [["grant", -298_000], ["both", 0], ["attachment", 298_000]] as const) {
    const fixture = await createPreparedFixtureV01(
      db, `start-expiry-${first}`, `Start expiry ${first}`, "2026-08-04T01:07:00.000Z",
    );
    const attachment = readRepositoryExecutionAttachmentV01(db, fixture.attachment_id);
    assert(attachment);
    const attachmentExpiry = Date.parse(attachment.freshness_policy.expires_at);
    const grantExpiry = attachmentExpiry + skewMs;
    const requestedAt = new Date(grantExpiry - 15 * 60_000).toISOString();
    const expires = Math.min(attachmentExpiry, grantExpiry);
    const expectedCode = first === "attachment"
      ? "repository_delegation_attachment_expired"
      : "repository_execution_decision_expired";
    const before = new Date(expires - 1).toISOString();
    const counters = { invocations: 0, cancellation_signals: 0 };
    const service = createCancellableRepositoryServiceV01(() => before, counters, finish => finish());
    try {
      const request = await requestAndGrantV01(db, service, fixture, requestedAt);
      const input = startInputV01(fixture, request);
      const grant = readRepositoryExecutionDecisionRequestV01(db, input.decision_request_fingerprint);
      assert(grant);
      assert.equal(Date.parse(grant.expires_at), grantExpiry);
      const runCount = () => countWhere(db, "autonomy_runs", `scope = '${fixture.project_id}'`);
      await assert.rejects(startRepositoryManagedDelegationV01(db, input, service, {
        platform: "darwin", now: () => attachment.freshness_policy.expires_at,
      }), (error: unknown) => error instanceof RepositoryManagedStartExpiryV01 &&
        error.code === "repository_delegation_attachment_expired");
      for (const boundary of ["equal", "past", "staged"] as const) {
        const clock = expiryClock(db, expires, boundary);
        let staged = false;
        let transactionReads = 0;
        await assert.rejects(
          startRepositoryManagedDelegationV01(db, input, service, {
            platform: "darwin",
            now: () => {
              if (db.inTransaction) transactionReads += 1;
              return clock.now();
            },
            after_decision_consumed_inside_transaction: () => {
              staged = true;
              clock.afterWrite();
            },
          }),
          (error: unknown) => error instanceof RepositoryManagedStartExpiryV01 && error.code === expectedCode,
          `${first} expiry at ${boundary}`,
        );
        assert.equal(staged, boundary === "staged");
        assert.equal(transactionReads, staged ? 2 : 1);
        assert.deepEqual(readRepositoryExecutionAttachmentV01(db, fixture.attachment_id), attachment);
        assert.deepEqual(readRepositoryExecutionDecisionRequestV01(db, grant.request_fingerprint), grant);
        assert.equal(runCount(), 0);
        assert.equal(counters.invocations, 0);
      }
      const started = await startRepositoryManagedDelegationV01(db, input, service, {
        platform: "darwin", now: () => before,
      });
      assert.equal(started.status, "accepted");
      await waitForTerminalV01(db, started.run_id);
      assert.equal(counters.invocations, 1);
      const reopened = new Database(db.name, { readonly: true });
      try {
        assert.equal(readRepositoryExecutionAttachmentV01(reopened, fixture.attachment_id)?.consumed_run_id, started.run_id);
        assert.equal(readRepositoryExecutionDecisionRequestV01(reopened, grant.request_fingerprint)?.consumed_at, before);
        const afterBoth = new Date(Math.max(attachmentExpiry, grantExpiry) + 1).toISOString();
        const replay = await startRepositoryManagedDelegationV01(reopened, input, service, {
          platform: "darwin", now: () => afterBoth,
        });
        assert.equal(replay.status, "exact_replay");
        assert.equal(replay.run_id, started.run_id);
        assert.equal(replay.authority.worker_started, false);
        assert.equal(runCount(), 1);
        assert.equal(counters.invocations, 1);
      } finally {
        reopened.close();
      }
    } finally {
      await service.shutdown();
    }
  }
}

function assertExecutionEnvelopeAuthorityV01(): void {
  for (const command of [
    "git status",
    "git diff --stat",
    "git switch task-branch",
    "git commit --no-verify -m bounded",
    "npm test",
    "npm run build",
    "npx tsc --noEmit",
  ]) {
    assert.equal(classifyRepositoryEnvelopeCommandV01(command), "preauthorized", command);
  }
  for (const command of [
    "git push origin task-branch",
    "gh pr create",
    "npm install left-pad",
    "curl https://example.com",
    "sudo touch /tmp/outside",
    "npm publish",
  ]) {
    assert.equal(classifyRepositoryEnvelopeCommandV01(command), "refused", command);
  }
  assert.equal(classifyRepositoryEnvelopeCommandV01("rm -rf generated"), "approval_required");
  const request = {
    mode: "repository_attachment",
    repository_delegation_context: {
      protected_untracked_paths: ["new.ts"],
    },
  } as unknown as NativeHostRequestV01;
  const approval = {
    operation_class: "file_change",
    repository_envelope_classification: "preauthorized",
    repository_relative_paths: ["."],
  } as unknown as NativeHostApprovalRequestV01;
  assert.equal(repositoryEnvelopeDecisionV01(request, approval), "defer");
  assert.equal(repositoryEnvelopeDecisionV01(request, {
    ...approval,
    repository_relative_paths: ["src"],
  }), "approve");
  assert.equal(repositoryEnvelopeDecisionV01(request, {
    ...approval,
    operation_class: "network_permission",
    repository_envelope_classification: "refused",
  }), "decline");
}

async function assertPlatformAndNonGitRefusalV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  workspaceId: string,
): Promise<void> {
  const fixture = await createPreparedFixtureV01(
    db,
    "platform-repository",
    "Platform Repository",
    "2026-08-04T01:05:00.000Z",
  );
  const before = count(db, "autonomy_runs");
  const decisionsBefore = count(db, "vnext_repository_execution_decision_requests");
  for (const platform of ["win32", "linux"] as const) {
    const platformDependencies = platform === "win32"
      ? {
          platform,
          architecture: "x64" as const,
          windows_version: "10.0.26100",
          distribution_mode: "packaged" as const,
        }
      : { platform };
    const result = await prepareRepositoryManagedDelegationV01(db, {
      workspace_id: workspaceId,
      project_id: fixture.project_id,
      attachment_id: fixture.attachment_id,
    }, service, {
      now: () => "2026-08-04T01:05:10.000Z",
      ...platformDependencies,
    });
    assert.equal(result.status, "blocked");
    await assertDecisionPreparationV01(result, "blocked");
    if (platform === "win32") {
      assert.equal(
        result.ordinary_text,
        "Managed repository delegation on Windows requires the verified local source runtime; Windows packaged runtime support is not available.",
      );
      await assert.rejects(
        startRepositoryManagedDelegationV01(db, {
          config: operatorConfig(workspaceId, fixture.project_id),
          workspace_id: workspaceId,
          project_id: fixture.project_id,
          attachment_id: fixture.attachment_id,
          expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
          expected_execution_envelope_fingerprint: `sha256:${"0".repeat(64)}`,
          decision_request_fingerprint: `sha256:${"1".repeat(64)}`,
          decision_grant_fingerprint: `sha256:${"2".repeat(64)}`,
        }, service, {
          now: () => "2026-08-04T01:05:10.500Z",
          ...platformDependencies,
        }),
        (error: unknown) =>
          error instanceof RepositoryManagedDelegationErrorV01 &&
          error.code ===
            "repository_managed_delegation_windows_source_runtime_required",
      );
      assert.equal(
        readRepositoryExecutionAttachmentV01(db, fixture.attachment_id)
          ?.lifecycle,
        "prepared",
      );
    }
  }
  assert.equal(count(db, "autonomy_runs"), before);
  assert.equal(count(db, "vnext_repository_execution_decision_requests"), decisionsBefore);

  const plainRoot = path.join(ROOT, "plain-folder");
  mkdirSync(plainRoot);
  writeFileSync(path.join(plainRoot, "README.md"), "plain\n", "utf8");
  process.env.AUGNES_TEST_FOLDER_PICKER_PATH = plainRoot;
  const picked = await pickAndInspectLocalProjectV01({
    open_database: openDatabaseV01,
    now: () => "2026-08-04T01:05:20.000Z",
  });
  assert.equal(picked.status, "selected");
  const onboarded = await confirmLocalProjectOnboardingV01(db, {
    selection_token: picked.selection_token,
    inspection_fingerprint: picked.inspection.inspection_fingerprint,
    display_name: "Plain Folder",
  }, { now: () => "2026-08-04T01:05:20.000Z" });
  selectProjectV01(db, workspaceId, onboarded.project.project_id);
  defineWorkV01(db, onboarded.project.project_id, "Plain work", "2026-08-04T01:05:21.000Z");
  const preparation = await prepareRepositoryExecutionV01(db, {
    workspace_id: workspaceId,
    project_id: onboarded.project.project_id,
  }, { now: () => "2026-08-04T01:05:22.000Z" });
  assert.equal(preparation.status, "blocked");
  assert.equal(preparation.reason, "non_git_execution_unsupported");
  assert.equal(count(db, "autonomy_runs"), before);
}

async function assertWindowsManagedDelegationV01(
  db: Database.Database,
): Promise<void> {
  const fixture = await createWindowsPreparedFixtureV01(
    db,
    "windows-managed-repository",
    "Windows Managed Repository",
    "2026-08-04T09:00:00.000Z",
  );
  const sourceDependencies = fixture.windows_dependencies;
  // Physical attachment support cannot substitute for a compatible default worker.
  const defaultService = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    repository_execution_dependencies: sourceDependencies,
  });
  const beforeDefault = db.prepare("SELECT total_changes()").pluck().get();
  const defaultPreparation = await prepareRepositoryManagedDelegationV01(db, {
    workspace_id: fixture.workspace_id,
    project_id: fixture.project_id,
    attachment_id: fixture.attachment_id,
  }, defaultService, { ...sourceDependencies, now: () => "2026-08-04T09:00:10.000Z" });
  assert.equal(defaultPreparation.status, "blocked");
  assert.equal(defaultPreparation.decision_request, null);
  assert.match(defaultPreparation.ordinary_text, /worker/i);
  assert.equal(db.prepare("SELECT total_changes()").pluck().get(), beforeDefault);
  const decisionsBefore = count(
    db,
    "vnext_repository_execution_decision_requests",
  );
  for (const unavailableDependencies of [
    { ...sourceDependencies, distribution_mode: "packaged" },
    { ...sourceDependencies, windows_version: "10.0.19045" },
    { ...sourceDependencies, architecture: "arm64" as const },
  ]) {
    const blocked = await prepareRepositoryManagedDelegationV01(db, {
      workspace_id: fixture.workspace_id,
      project_id: fixture.project_id,
      attachment_id: fixture.attachment_id,
    }, new LiveNativeHostRunServiceV01({
      open_database: () => openDatabaseV01(),
      adapter_factory: () =>
        createCanonicalRepositoryDelegationTestAdapterV01(process.env),
      repository_execution_dependencies: unavailableDependencies,
    }), unavailableDependencies);
    assert.equal(blocked.status, "blocked");
    assert.equal(blocked.decision_request, null);
  }
  assert.equal(
    count(db, "vnext_repository_execution_decision_requests"),
    decisionsBefore,
  );

  process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD = "1";
  let workerAvailable = true;
  let startInvocations = 0;
  let resumeInvocations = 0;
  const originalService = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => {
      const adapter = createCanonicalRepositoryDelegationTestAdapterV01(
        process.env,
      );
      return {
        ...adapter,
        supports_repository_worker: () => workerAvailable,
        invoke(request, control) {
          if (control.resume_binding) resumeInvocations += 1;
          else startInvocations += 1;
          return adapter.invoke(request, control);
        },
      };
    },
    runtime_instance_fingerprint: `sha256:${"1".repeat(64)}`,
    runtime_generation_fingerprint: `sha256:${"2".repeat(64)}`,
    repository_execution_dependencies: sourceDependencies,
  });
  const resumedService = new LiveNativeHostRunServiceV01({
    open_database: () => openDatabaseV01(),
    adapter_factory: () => {
      const adapter = createCanonicalRepositoryDelegationTestAdapterV01(
        process.env,
      );
      return {
        ...adapter,
        supports_repository_worker: () => workerAvailable,
        invoke(request, control) {
          if (control.resume_binding) resumeInvocations += 1;
          else startInvocations += 1;
          return adapter.invoke(request, control);
        },
      };
    },
    runtime_instance_fingerprint: `sha256:${"3".repeat(64)}`,
    runtime_generation_fingerprint: `sha256:${"4".repeat(64)}`,
    repository_execution_dependencies: sourceDependencies,
  });
  const config = operatorConfig(fixture.workspace_id, fixture.project_id);
  try {
    const preparation = await prepareRepositoryManagedDelegationV01(db, {
      workspace_id: fixture.workspace_id,
      project_id: fixture.project_id,
      attachment_id: fixture.attachment_id,
    }, originalService, {
      ...sourceDependencies,
      now: () => "2026-08-04T09:00:10.000Z",
    });
    assert.equal(preparation.status, "decision_required");
    assert.equal(preparation.execution_envelope?.platform, "win32");
    assert(preparation.decision_request && preparation.execution_envelope);
    const grant = grantDecisionV01(
      db,
      preparation.decision_request,
      "2026-08-04T09:00:11.000Z",
    );
    const startRequest = {
      config,
      workspace_id: fixture.workspace_id,
      project_id: fixture.project_id,
      attachment_id: fixture.attachment_id,
      expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
      expected_execution_envelope_fingerprint:
        preparation.execution_envelope.envelope_fingerprint,
      decision_request_fingerprint: grant.request_fingerprint,
      decision_grant_fingerprint: grant.grant_fingerprint!,
    };
    const startOptions = { ...sourceDependencies, now: () => "2026-08-04T09:00:12.000Z" };
    const beforeStart = db.prepare("SELECT total_changes()").pluck().get();
    await assert.rejects(startRepositoryManagedDelegationV01(db, startRequest, originalService, {
      ...startOptions,
      before_start_transaction: () => { workerAvailable = false; },
    }), /repository_managed_delegation_platform_unsupported/);
    assert.equal(db.prepare("SELECT total_changes()").pluck().get(), beforeStart);
    assert.equal(startInvocations, 0);
    workerAvailable = true;
    const started = await startRepositoryManagedDelegationV01(db, startRequest, originalService, startOptions);
    assert.equal(started.status, "accepted", JSON.stringify(started));
    assert.equal(startInvocations, 1);
    await waitForWindowsManagedCheckpointCountV01(db, started.run_id, 4);

    const readWindowsEligibilityV01 = (
      dependencies: Parameters<
        typeof readRepositoryRunResumeEligibilityV01
      >[2],
      service = resumedService,
    ) => readRepositoryRunResumeEligibilityV01(db, {
      config,
      generated_at: "2026-08-04T09:00:19.000Z",
    }, {
      ...dependencies,
      ...repositoryResumeObserversV01(service),
    });
    const sourceReady = await readWindowsEligibilityV01(sourceDependencies);
    assert.equal(sourceReady.status, "resume_ready", JSON.stringify(sourceReady));

    const exactCheckpoint = listRepositoryRunResumeCheckpointsV01(db, {
      workspace_id: fixture.workspace_id,
      project_id: fixture.project_id,
      run_id: started.run_id,
    }).at(-1)!;
    const exactLifecyclePayload = JSON.parse(db.prepare(
      `SELECT payload_json
         FROM autonomy_run_events
        WHERE run_id = ? AND rowid = ?`,
    ).pluck().get(
      started.run_id,
      exactCheckpoint.effect_ledger_high_water_mark,
    ) as string) as { event_id: string };
    let unsupportedPhysicalInspections = 0;
    const packagedDependencies = {
      ...sourceDependencies,
      distribution_mode: "packaged",
      windows_physical_identity: async (candidate: string) => {
        unsupportedPhysicalInspections += 1;
        return sourceDependencies.windows_physical_identity(candidate);
      },
    };
    const beforeUnsupportedReads = {
      total_changes: db.prepare("SELECT total_changes()").pluck().get(),
      run: readAutonomyRunLedgerRecord(started.run_id, { db }),
      checkpoints: listRepositoryRunResumeCheckpointsV01(db, {
        workspace_id: fixture.workspace_id,
        project_id: fixture.project_id,
        run_id: started.run_id,
      }),
      runs: count(db, "autonomy_runs"),
      attachments: count(db, "vnext_repository_execution_attachments"),
      decisions: count(db, "vnext_repository_execution_decision_requests"),
      attempts: count(db, "vnext_repository_managed_resume_attempts"),
      runtime_claims: count(db, "vnext_repository_managed_resume_runtime_claims"),
      projects: count(db, "vnext_project_identities"),
      records: count(db, "vnext_core_records"),
      repository_status: execFileSync(
        "git",
        ["-C", fixture.root, "status", "--porcelain=v1"],
        { encoding: "utf8" },
      ),
      start_invocations: startInvocations,
      resume_invocations: resumeInvocations,
    };
    const unsupportedCases = [
      {
        dependencies: packagedDependencies,
        gap: "repository_managed_delegation_windows_source_runtime_required",
      },
      {
        dependencies: { ...sourceDependencies, windows_version: "10.0.19045" },
        gap: "repository_managed_delegation_windows_version_unsupported",
      },
      {
        dependencies: { ...sourceDependencies, architecture: "arm64" as const },
        gap: "repository_managed_delegation_windows_architecture_unsupported",
      },
      {
        dependencies: { ...sourceDependencies, platform: "linux" as const },
        gap: "repository_managed_delegation_platform_unsupported",
      },
      {
        dependencies: { ...sourceDependencies, platform: "darwin" as const },
        gap: "repository_resume_execution_platform_mismatch",
      },
    ];
    for (const candidate of unsupportedCases) {
      const eligibility = await readWindowsEligibilityV01(
        candidate.dependencies,
      );
      assert.equal(eligibility.status, "unsupported", JSON.stringify(eligibility));
      assert.deepEqual(eligibility.gaps, [candidate.gap]);
      assert.equal(
        Object.values(eligibility.authority).every((allowed) => !allowed),
        true,
      );
    }
    await assert.rejects(
      admitRepositoryRunResumeCheckpointV01(db, {
        config,
        run_id: started.run_id,
        lifecycle_event_id: exactLifecyclePayload.event_id,
        controller_generation: exactCheckpoint.controller_generation,
        runtime_instance_fingerprint:
          exactCheckpoint.runtime_instance_fingerprint,
        runtime_generation_fingerprint:
          exactCheckpoint.runtime_generation_fingerprint,
        expected_run_control_revision: exactCheckpoint.run_control_revision,
        expected_step_control_revision: exactCheckpoint.step_control_revision,
        operation_ref: exactCheckpoint.operation_ref,
        operation_class: exactCheckpoint.operation_class,
        checkpoint_phase: exactCheckpoint.checkpoint_phase,
        operation_certainty: exactCheckpoint.operation_certainty as
          | "not_started"
          | "completed"
          | "failed"
          | "cancelled",
        observed_at: exactCheckpoint.observed_at,
      }, {
        ...packagedDependencies,
        read_capability: () => resumedService.readCapabilityContractV01(),
      }),
      (error: unknown) =>
        error instanceof RepositoryRunResumeErrorV01 &&
        error.code ===
          "repository_managed_delegation_windows_source_runtime_required",
    );
    assert.equal(unsupportedPhysicalInspections, 0);
    assert.deepEqual({
      total_changes: db.prepare("SELECT total_changes()").pluck().get(),
      run: readAutonomyRunLedgerRecord(started.run_id, { db }),
      checkpoints: listRepositoryRunResumeCheckpointsV01(db, {
        workspace_id: fixture.workspace_id,
        project_id: fixture.project_id,
        run_id: started.run_id,
      }),
      runs: count(db, "autonomy_runs"),
      attachments: count(db, "vnext_repository_execution_attachments"),
      decisions: count(db, "vnext_repository_execution_decision_requests"),
      attempts: count(db, "vnext_repository_managed_resume_attempts"),
      runtime_claims: count(db, "vnext_repository_managed_resume_runtime_claims"),
      projects: count(db, "vnext_project_identities"),
      records: count(db, "vnext_core_records"),
      repository_status: execFileSync(
        "git",
        ["-C", fixture.root, "status", "--porcelain=v1"],
        { encoding: "utf8" },
      ),
      start_invocations: startInvocations,
      resume_invocations: resumeInvocations,
    }, beforeUnsupportedReads);

    const beforePrepare = db.prepare("SELECT total_changes()").pluck().get();
    const pinned = await readWindowsEligibilityV01(sourceDependencies, defaultService);
    assert.equal(pinned.status, "unsupported");
    assert.deepEqual(pinned.gaps, ["repository_resume_worker_unsupported"]);
    const wrongWorker = await prepareRepositoryManagedResumeV01(db, { config }, defaultService, {
      ...sourceDependencies, now: () => "2026-08-04T09:00:20.000Z",
    });
    assert.equal(wrongWorker.decision_request, null);
    workerAvailable = false;
    const unsupportedRead = await readWindowsEligibilityV01(sourceDependencies);
    assert.equal(unsupportedRead.status, "unsupported");
    assert.equal(unsupportedRead.next_action.kind, "restore_resume_support");
    const unavailable = await prepareRepositoryManagedResumeV01(db, { config }, resumedService, {
      ...sourceDependencies, now: () => "2026-08-04T09:00:20.000Z",
    });
    assert.equal(unavailable.status, "unsupported");
    assert.equal(unavailable.decision_request, null);
    assert.match(unavailable.ordinary_text, /worker/i);
    assert.equal(db.prepare("SELECT total_changes()").pluck().get(), beforePrepare);
    workerAvailable = true;
    const resumePreparation = await prepareRepositoryManagedResumeV01(
      db,
      { config },
      resumedService,
      {
        ...sourceDependencies,
        now: () => "2026-08-04T09:00:20.000Z",
      },
    );
    assert.equal(
      resumePreparation.status,
      "decision_required",
      JSON.stringify(resumePreparation),
    );
    assert(
      resumePreparation.decision_request &&
      resumePreparation.expected_state_fingerprint,
    );
    const expectedState = JSON.parse(
      (db.prepare(
        `SELECT expected_state_json
           FROM vnext_repository_execution_decision_requests
          WHERE request_fingerprint = ?`,
      ).pluck().get(
        resumePreparation.decision_request.request_fingerprint,
      ) as string),
    ) as { platform?: unknown };
    assert.equal(expectedState.platform, "win32");
    const resumeGrant = grantDecisionV01(
      db,
      resumePreparation.decision_request,
      "2026-08-04T09:00:21.000Z",
    );
    delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
    const resumeInput = {
      config,
      run_id: started.run_id,
      attachment_id: fixture.attachment_id,
      expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
      expected_state_fingerprint:
        resumePreparation.expected_state_fingerprint,
      expected_controller_generation:
        resumePreparation.expected_controller_generation!,
      expected_run_control_revision:
        resumePreparation.expected_run_control_revision!,
      decision_request_fingerprint: resumeGrant.request_fingerprint,
      decision_grant_fingerprint: resumeGrant.grant_fingerprint!,
    };
    const beforeResume = db.prepare("SELECT total_changes()").pluck().get();
    await assert.rejects(resumeRepositoryManagedDelegationV01(db, resumeInput, resumedService, {
      ...sourceDependencies,
      now: () => "2026-08-04T09:00:22.000Z",
      before_admission_transaction: () => { workerAvailable = false; },
    }), /repository_managed_delegation_platform_unsupported/);
    assert.equal(db.prepare("SELECT total_changes()").pluck().get(), beforeResume);
    assert.equal(resumeInvocations, 0);
    workerAvailable = true;
    const resumed = await resumeRepositoryManagedDelegationV01(
      db,
      resumeInput,
      resumedService,
      {
        ...sourceDependencies,
        now: () => "2026-08-04T09:00:22.000Z",
      },
    );
    assert.equal(resumed.status, "accepted", JSON.stringify(resumed));
    assert.equal(resumed.run_id, started.run_id);
    assert.equal(resumed.attachment_id, fixture.attachment_id);
    assert.equal(startInvocations, 1);
    assert.equal(resumeInvocations, 1);
    await waitForWindowsManagedResumeSettlementV01(db, started.run_id);
    const replay = await resumeRepositoryManagedDelegationV01(
      db,
      resumeInput,
      resumedService,
      {
        ...sourceDependencies,
        now: () => "2026-08-04T09:00:23.000Z",
      },
    );
    assert.equal(replay.status, "exact_replay");
    assert.equal(replay.authority.worker_started, false);
    assert.equal(startInvocations, 1);
    assert.equal(resumeInvocations, 1);
    assert.equal(
      countWhere(db, "autonomy_runs", `run_id = '${started.run_id}'`),
      1,
    );
  } finally {
    delete process.env.AUGNES_VNEXT_REPOSITORY_CHECKPOINT_HOLD;
    await defaultService.shutdown();
    await resumedService.shutdown();
    await originalService.shutdown();
  }
}

type PreparedFixtureV01 = Awaited<ReturnType<typeof createPreparedFixtureV01>>;

async function requestAndGrantV01(
  db: Database.Database,
  service: LiveNativeHostRunServiceV01,
  fixture: PreparedFixtureV01,
  now: string,
  grant: typeof grantDecisionV01 = grantDecisionV01,
) {
  const preparation = await prepareRepositoryManagedDelegationV01(db, {
    workspace_id: fixture.workspace_id,
    project_id: fixture.project_id,
    attachment_id: fixture.attachment_id,
  }, service, { now: () => now, platform: "darwin" });
  assert.equal(preparation.status, "decision_required");
  assert(preparation.decision_request && preparation.execution_envelope);
  return {
    preparation,
    granted: grant(
      db,
      preparation.decision_request,
      new Date(Date.parse(now) + 1_000).toISOString(),
    ),
  };
}

function startInputV01(fixture: PreparedFixtureV01, request: Awaited<ReturnType<typeof requestAndGrantV01>>) {
  return {
    config: operatorConfig(fixture.workspace_id, fixture.project_id),
    workspace_id: fixture.workspace_id,
    project_id: fixture.project_id,
    attachment_id: fixture.attachment_id,
    expected_attachment_binding_fingerprint: fixture.binding_fingerprint,
    expected_execution_envelope_fingerprint:
      request.preparation.execution_envelope!.envelope_fingerprint,
    decision_request_fingerprint: request.granted.request_fingerprint,
    decision_grant_fingerprint: request.granted.grant_fingerprint!,
  };
}

async function createPreparedFixtureV01(
  db: Database.Database,
  name: string,
  displayName: string,
  now: string,
) {
  const root = createRepositoryV01(name);
  process.env.AUGNES_TEST_FOLDER_PICKER_PATH = root;
  const picked = await pickAndInspectLocalProjectV01({
    open_database: () => openTestDatabaseV01(db.name),
    now: () => now,
    repository_execution_dependencies: { platform: "darwin" },
  });
  assert.equal(picked.status, "selected");
  const onboarded = await confirmLocalProjectOnboardingV01(db, {
    selection_token: picked.selection_token,
    inspection_fingerprint: picked.inspection.inspection_fingerprint,
    display_name: displayName,
  }, {
    now: () => now,
    repository_execution_dependencies: { platform: "darwin" },
  });
  const project = onboarded.project;
  selectProjectV01(db, project.workspace_id, project.project_id);
  const work = defineWorkV01(
    db,
    project.project_id,
    `${displayName} exact work`,
    new Date(Date.parse(now) + 1_000).toISOString(),
  );
  const prepared = await prepareRepositoryExecutionV01(db, {
    workspace_id: project.workspace_id,
    project_id: project.project_id,
  }, {
    now: () => new Date(Date.parse(now) + 2_000).toISOString(),
    platform: "darwin",
  });
  assert.equal(prepared.status, "prepared");
  assert(prepared.attachment);
  return {
    root,
    workspace_id: project.workspace_id,
    project_id: project.project_id,
    attachment_id: prepared.attachment.attachment_id,
    binding_fingerprint: prepared.attachment.binding_fingerprint,
    work,
  };
}

async function createWindowsPreparedFixtureV01(
  db: Database.Database,
  name: string,
  displayName: string,
  now: string,
) {
  const root = createRepositoryV01(name);
  const nodeScopeRoot = "C:\\AugnesData";
  const windowsDependencies = {
    platform: "win32" as const,
    architecture: "x64" as const,
    windows_version: "10.0.26100",
    distribution_mode: "source",
    node_scope_root: nodeScopeRoot,
    windows_physical_identity: async (candidate: string) => ({
      identity_version: "physical_root_identity.windows.v0.1" as const,
      canonical_final_path_fingerprint: createProtocolSha256V01(
        candidate === nodeScopeRoot ? nodeScopeRoot : root,
      ),
      volume_serial_identity: "8899aabbccddeeff",
      file_id: candidate === nodeScopeRoot
        ? "1234567890abcdef1234567890abcdef"
        : "abcdef1234567890abcdef1234567890",
      filesystem_family: "NTFS" as const,
      drive_type: "fixed" as const,
    }),
  };
  process.env.AUGNES_TEST_FOLDER_PICKER_PATH = root;
  const picked = await pickAndInspectLocalProjectV01({
    open_database: openDatabaseV01,
    now: () => now,
    repository_execution_dependencies: windowsDependencies,
  });
  assert.equal(picked.status, "selected");
  const onboarded = await confirmLocalProjectOnboardingV01(db, {
    selection_token: picked.selection_token,
    inspection_fingerprint: picked.inspection.inspection_fingerprint,
    display_name: displayName,
  }, {
    now: () => now,
    repository_execution_dependencies: windowsDependencies,
  });
  const project = onboarded.project;
  selectProjectV01(db, project.workspace_id, project.project_id);
  const work = defineWorkV01(
    db,
    project.project_id,
    `${displayName} exact work`,
    new Date(Date.parse(now) + 1_000).toISOString(),
  );
  const prepared = await prepareRepositoryExecutionV01(db, {
    workspace_id: project.workspace_id,
    project_id: project.project_id,
  }, {
    ...windowsDependencies,
    now: () => new Date(Date.parse(now) + 2_000).toISOString(),
  });
  assert.equal(prepared.status, "prepared", JSON.stringify(prepared));
  assert(prepared.attachment);
  return {
    root,
    workspace_id: project.workspace_id,
    project_id: project.project_id,
    attachment_id: prepared.attachment.attachment_id,
    binding_fingerprint: prepared.attachment.binding_fingerprint,
    work,
    windows_dependencies: windowsDependencies,
  };
}

function defineWorkV01(db: Database.Database, projectId: string, goal: string, now: string) {
  const workspaceId = projectScopeV01(db, projectId);
  const config = operatorConfig(workspaceId, projectId);
  const credential = operatorCredentialV01(db, config, now);
  return defineInitialProjectWorkV01(db, {
    config,
    credential,
    request: {
      action: "define_initial_project_work",
      workspace_id: workspaceId,
      project_id: projectId,
      expected_active_project_id: projectId,
      expected_active_selection_revision:
        readActiveProjectSelectionV01(db, workspaceId)!.selection_revision,
      expected_initialization_state: "not_defined",
      goal,
      success_criteria: ["One exact managed repository run"],
      non_goals: ["No semantic approval or external publication"],
    },
    clock: { now: () => now },
  });
}

function reviseWorkV01(
  db: Database.Database,
  projectId: string,
  initial: ReturnType<typeof defineInitialProjectWorkV01>,
  goal: string,
  now: string,
): void {
  const workspaceId = projectScopeV01(db, projectId);
  selectProjectV01(db, workspaceId, projectId);
  const config = {
    ...operatorConfig(workspaceId, projectId),
    operator_id: `operator:cdx2b2b-revision:${projectId}`,
  };
  const credential = operatorCredentialV01(db, config, now);
  revisePreExecutionProjectWorkV01(db, {
    config,
    credential,
    request: {
      action: "revise_pre_execution_project_work",
      workspace_id: workspaceId,
      project_id: projectId,
      expected_active_project_id: projectId,
      expected_active_selection_revision:
        readActiveProjectSelectionV01(db, workspaceId)!.selection_revision,
      expected_current_packet_id: initial.packet.packet_id,
      expected_current_packet_fingerprint: initial.packet.integrity.fingerprint,
      expected_current_lineage_kind: "initial_user_defined",
      goal,
      success_criteria: ["Stale start state is refused"],
      non_goals: ["No worker invocation"],
    },
    clock: { now: () => now },
  });
}

function grantDecisionV01(
  db: Database.Database,
  request: RepositoryExecutionDecisionRequestProjectionV01,
  now: string,
): RepositoryExecutionDecisionRequestProjectionV01 {
  const config = operatorConfig(request.workspace_id, request.project_id);
  const session = browserDecisionSessionV01(db, config, now);
  const challenge = issueVNextRepositoryDecisionChallengeV01(db, {
    request_fingerprint: request.request_fingerprint,
    workspace_id: request.workspace_id,
    project_id: request.project_id,
    credential: session.repository_decision_session.credential,
    clock: { now: () => now },
  });
  return grantRepositoryExecutionDecisionFromBrowserSessionV01(db, {
    request_fingerprint: request.request_fingerprint,
    workspace_id: request.workspace_id,
    project_id: request.project_id,
    challenge_fingerprint: challenge.challenge_fingerprint,
    credential: session.repository_decision_session.credential,
  }, { now: () => now }).decision;
}

function browserDecisionSessionV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  now: string,
) {
  const base = Date.parse(now);
  const issued = issueVNextLocalOperatorBootstrapV01(db, {
    config,
    clock: { now: () => new Date(base - 2_000).toISOString() },
  });
  return consumeVNextLocalOperatorBootstrapV01(db, {
    config,
    bootstrap_token: issued.bootstrap_token,
    clock: { now: () => new Date(base - 1_000).toISOString() },
  });
}

function operatorCredentialV01(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  now: string,
) {
  const base = Date.parse(now);
  const issued = issueVNextLocalOperatorBootstrapV01(db, {
    config,
    clock: { now: () => new Date(base - 2_000).toISOString() },
  });
  return consumeVNextLocalOperatorBootstrapV01(db, {
    config,
    bootstrap_token: issued.bootstrap_token,
    clock: { now: () => new Date(base - 1_000).toISOString() },
  }).credential;
}

function operatorConfig(workspaceId: string, projectId: string): VNextLocalOperatorPilotConfigV01 {
  return {
    enabled: true,
    workspace_id: workspaceId,
    project_id: projectId,
    operator_id: `operator:cdx2b2b:${projectId}`,
    database_path: DATABASE_PATH,
  };
}

function selectProjectV01(db: Database.Database, workspaceId: string, projectId: string): void {
  const active = readActiveProjectSelectionV01(db, workspaceId);
  if (active?.project_id === projectId) return;
  selectActiveProjectV01(db, {
    workspace_id: workspaceId,
    project_id: projectId,
    expected_project_id: active?.project_id ?? null,
    expected_revision: active?.selection_revision ?? null,
    now: "2026-08-04T00:59:59.000Z",
  });
}

function projectScopeV01(db: Database.Database, projectId: string): string {
  const row = db.prepare(
    "SELECT workspace_id FROM vnext_project_identities WHERE project_id = ?",
  ).get(projectId) as { workspace_id: string } | undefined;
  assert(row);
  return row.workspace_id;
}

function createRepositoryV01(name: string): string {
  const root = path.join(ROOT, name);
  initializeRepositoryAtPathV01(root, name);
  return root;
}

function initializeRepositoryAtPathV01(root: string, name: string): void {
  mkdirSync(root, { recursive: true });
  writeFileSync(path.join(root, "README.md"), `# ${name}\n`, "utf8");
  execFileSync("git", ["init", "--quiet", root]);
  execFileSync("git", ["-C", root, "add", "README.md"]);
  execFileSync("git", [
    "-C", root,
    "-c", "user.name=Augnes Test",
    "-c", "user.email=test@augnes.local",
    "commit", "--quiet", "-m", "fixture",
  ]);
}

function openDatabaseV01(): Database.Database {
  return openTestDatabaseV01(DATABASE_PATH);
}

function openTestDatabaseV01(databasePath: string): Database.Database {
  const db = new Database(databasePath);
  db.pragma("foreign_keys = ON");
  applyCanonicalDatabaseMigrations(db);
  return db;
}

async function waitForTerminalV01(db: Database.Database, runId: string): Promise<void> {
  for (let index = 0; index < 100; index += 1) {
    const run = readAutonomyRunLedgerRecord(runId, { db });
    if (run && ["completed", "failed", "blocked", "cancelled", "timed_out"].includes(run.status)) return;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  assert.fail("managed repository run did not settle within the bounded test loop");
}

async function waitForWindowsManagedResumeSettlementV01(
  db: Database.Database,
  runId: string,
): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const run = readAutonomyRunLedgerRecord(runId, { db });
    if (
      run &&
      ["completed", "failed", "blocked", "cancelled", "timed_out"].includes(
        run.status,
      )
    ) {
      assert.equal(
        listRepositoryRunResumeCheckpointsV01(db, {
          workspace_id: String(run.metadata.workspace_id),
          project_id: run.scope,
          run_id: runId,
        }).length,
        8,
        JSON.stringify({ status: run.status, metadata: run.metadata }),
      );
      return;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
  const run = readAutonomyRunLedgerRecord(runId, { db });
  assert.fail(JSON.stringify({
    reason: "windows_managed_resume_did_not_settle",
    status: run?.status ?? null,
    metadata: run?.metadata ?? null,
  }));
}

async function waitForCheckpointCountV01(
  db: Database.Database,
  runId: string,
  expectedCount: number,
): Promise<void> {
  for (let index = 0; index < 20_000; index += 1) {
    if (
      countWhere(
        db,
        "vnext_repository_run_resume_checkpoints",
        `run_id = '${runId}'`,
      ) >= expectedCount
    ) return;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

async function waitForWindowsManagedCheckpointCountV01(
  db: Database.Database,
  runId: string,
  expectedCount: number,
): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const actualCount = countWhere(
      db,
      "vnext_repository_run_resume_checkpoints",
      `run_id = '${runId}'`,
    );
    if (actualCount >= expectedCount) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
  const run = readAutonomyRunLedgerRecord(runId, { db });
  assert.fail(JSON.stringify({
    reason: "repository_resume_checkpoint_count_not_reached",
    expected_count: expectedCount,
    actual_count: countWhere(
      db,
      "vnext_repository_run_resume_checkpoints",
      `run_id = '${runId}'`,
    ),
    status: run?.status ?? null,
    metadata: run?.metadata ?? null,
  }));
}

function count(db: Database.Database, table: string): number {
  return (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
}

function countWhere(db: Database.Database, table: string, where: string): number {
  return (db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE ${where}`).get() as { count: number }).count;
}

function insertManagedRunFixtureV01(
  db: Database.Database,
  workspaceId: string,
  projectId: string,
  runId: string,
  now: string,
): void {
  db.prepare(
    `INSERT INTO autonomy_runs (
      run_id, scope, autonomy_contract_ref, title, status, scheduled_for,
      started_at, finished_at, created_at, updated_at, stop_reason,
      source_refs_json, authority_boundary_json, budget_snapshot_json,
      metadata_json
    ) VALUES (?, ?, NULL, ?, 'queued', NULL, NULL, NULL, ?, ?, NULL, '{}', '{}', '{}', ?)`,
  ).run(
    runId,
    projectId,
    "CDX2B2B managed-run race fixture",
    now,
    now,
    JSON.stringify({
      workspace_id: workspaceId,
      project_id: projectId,
      lifecycle_mode: "managed_live",
    }),
  );
}
