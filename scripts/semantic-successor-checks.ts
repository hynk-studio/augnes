import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { genericCliBuilderInputFixture } from "../fixtures/vnext/protocol/task-context-packet-v0-1";
import { buildTaskContextPacketV01 } from "../lib/vnext/task-context-packet";
import { PROJECT_WORK_HISTORY_READ_BUDGET_V01, readProjectWorkPacketHistoryV01 } from "../lib/vnext/runtime/project-work-packet-history";
import { readSharedProjectInspectorV01 } from "../lib/vnext/runtime/shared-project-inspector";
import { validateRecoveryCanonicalDatabaseV01 } from "./recovery-canonical-record-validator";
import {
  buildSemanticReviewLoopProposalFixture,
  buildSemanticReviewLoopRunReceiptFixture,
} from "../fixtures/vnext/protocol/semantic-review-loop-v0-1";
import { insertVNextCoreRecordV01 } from "../lib/vnext/persistence/durable-semantic-store";
import { admitStructuredRunReceiptV01 } from "../lib/vnext/persistence/structured-run-receipt-admission";
import { createEpisodeDeltaCandidateFingerprintV01 } from "../lib/vnext/review-decision";
import {
  VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01, readVNextLocalOperatorCredentialFromRequestV01,
  type VNextLocalOperatorPilotConfigV01, type VNextLocalOperatorSessionCredentialV01,
} from "../lib/vnext/runtime/local-operator-session";
import { inspectOperatorContinuityForDisplayV01, projectVNextOperatorPilotContinuityV01, readCurrentProjectWorkPacketLineageV01 } from "../lib/vnext/runtime/operator-pilot-project-continuity";
import { readVNextOperatorPilotProposalDurableLineageV01 } from "../lib/vnext/runtime/operator-pilot-workbench-lineage";
import { recordVNextOperatorPilotReviewDecisionV01 } from "../lib/vnext/runtime/operator-pilot-review-material";
import {
  applyVNextOperatorPilotReviewedSemanticTransitionV01,
  confirmVNextOperatorPilotSemanticCommitV01,
  prepareVNextOperatorPilotSemanticCommitPreviewV01,
} from "../lib/vnext/runtime/operator-pilot-semantic-transition";
import {
  createAutomationWorkRefV01, createBoundedAutomationGrantRefV01,
  readBoundedAutomationCapabilityGrantV01, readCurrentVNextAutomationWorkSnapshotV01,
} from "../lib/vnext/persistence/bounded-automation-authority";
import { compileBoundedAutomationTaskContextPacketV01, compileTaskContextPacketFromPersistedSemanticStateV01 } from "../lib/vnext/runtime/persisted-semantic-context-compiler";
import type { TaskContextPacketV01 } from "../types/vnext/task-context-packet";

/** Model the old writer in a disposable copy. Insert generic inputs between
 * the real authenticated predecessor and its unmodified semantic output. */
export function withLegacyAuthoredHistory(
  source: Database.Database, config: VNextLocalOperatorPilotConfigV01, output: TaskContextPacketV01,
  inspect: (db: Database.Database) => void,
  excess: 0 | 1 = 1,
) {
  const db = new Database(source.serialize());
  try {
    const bytes = (p: TaskContextPacketV01) => Buffer.byteLength(JSON.stringify(p));
    const at = Date.parse(output.generated_at);
    const input: typeof genericCliBuilderInputFixture = JSON.parse(JSON.stringify(genericCliBuilderInputFixture)
      .replaceAll(genericCliBuilderInputFixture.generated_at, new Date(at - 1).toISOString())
      .replaceAll(genericCliBuilderInputFixture.expires_at, new Date(at + 60_000).toISOString()));
    const filler = (n: number, size = 0) => buildTaskContextPacketV01({
      ...input, workspace_id: config.workspace_id, project_id: config.project_id,
      task: { ...input.task, goal: `Earlier input ${n}: ${"가".repeat(Math.floor(size / 3))}${"x".repeat(size % 3)}` },
    });
    const limit = PROJECT_WORK_HISTORY_READ_BUDGET_V01.packet_bytes;
    const original = readProjectWorkPacketHistoryV01(db, config);
    assert.equal(original.at(-1)?.record_id, output.packet_id);
    assert(original.at(-2)!.created_at < input.generated_at && input.generated_at < output.generated_at);
    let remaining = limit + excess - original.reduce((sum, r) => sum + bytes(r.packet), 0);
    // The serialized token estimate can gain a digit as the goal grows.
    // Measure the last full-size packet before assigning its exact padding.
    const padding = Math.floor(remaining / 176) - bytes(filler(1));
    db.transaction(() => {
      for (let n = 1; n <= 176; n++) {
        const packet = filler(n, n < 176 ? padding : padding + remaining - bytes(filler(n, padding)));
        assert.equal(insertVNextCoreRecordV01(db, {
          record_kind: "task_context_packet", record_id: packet.packet_id, workspace_id: config.workspace_id,
          project_id: config.project_id, fingerprint: packet.integrity.fingerprint, idempotency_key: null,
          payload: packet, created_at: packet.generated_at,
        }).status, "inserted");
        remaining -= bytes(packet);
      }
    })();
    assert.equal(remaining, 0);
    const saved = db.serialize();
    inspect(db);
    assert(saved.equals(db.serialize()));
  } finally { db.close(); }
}

export function assertLegacyAuthoredHistory(
  source: Database.Database, config: VNextLocalOperatorPilotConfigV01, output: TaskContextPacketV01,
  focus?: TaskContextPacketV01,
) {
  withLegacyAuthoredHistory(source, config, output, db => {
    const read = { config, clock: { now: () => output.generated_at } };
    assert.throws(() => projectVNextOperatorPilotContinuityV01(db, read), /project_work_history_read_budget_exceeded/);
    assert.equal(inspectOperatorContinuityForDisplayV01(db, read).latest_compiled_packet?.packet_id, output.packet_id);
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    if (focus) {
      const inspector = readSharedProjectInspectorV01(db, {
        config, authenticated_session_id: "session:historical-inspection", observed_at: output.generated_at,
        target: { target_kind: "task_context_packet", record_id: focus.packet_id, expected_fingerprint: focus.integrity.fingerprint },
      });
      assert.equal(inspector.target.target_kind, "task_context_packet");
      assert.equal(inspector.authority.read_only, true);
    }
    console.log(JSON.stringify({ legacy_authored_recovery: focus ? "after_preparation" : "after_revision",
      bytes: PROJECT_WORK_HISTORY_READ_BUDGET_V01.packet_bytes + 1, strict_read: "refused" }));
  });
}

/** Apply one genuine reviewed change before the fixture creates its own kind
 * of follow-up. Keep the original gate and session for an independent retry. */
export function applyBeforeSpecialSuccessor(
  db: Database.Database,
  config: VNextLocalOperatorPilotConfigV01,
  credential: VNextLocalOperatorSessionCredentialV01,
  now: () => string,
  tick: (ms: number) => void,
) {
  const { workspace_id, project_id } = config;
  const clock = { now };
  function accept(source: Database.Database, packet: TaskContextPacketV01, name: string,
    session: VNextLocalOperatorSessionCredentialV01) {
    tick(20);
    const context = { workspace_id, project_id, fixture_id: project_id, run_id: "run:" + name };
    const time = { timeline_anchor_at: now() };
    const receipt = buildSemanticReviewLoopRunReceiptFixture(context, packet, time);
    const proposal = buildSemanticReviewLoopProposalFixture(context, packet, receipt, {
      ...time, primary_delta_type: "agent_plan_delta", candidate_namespace: name,
    });
    admitStructuredRunReceiptV01(source, receipt);
    insertVNextCoreRecordV01(source, { workspace_id, project_id, record_kind: "episode_delta_proposal",
      record_id: proposal.proposal_id, fingerprint: proposal.integrity.fingerprint, payload: proposal,
      created_at: proposal.created_at, idempotency_key: null });
    tick(1000);
    const candidate = proposal.proposed_deltas[0]!;
    const binding = { proposal_id: proposal.proposal_id, proposal_fingerprint: proposal.integrity.fingerprint };
    const { decision, session_cookie } = recordVNextOperatorPilotReviewDecisionV01(source, {
      config, credential: session, clock, request: { ...binding, candidate_id: candidate.candidate_id,
        candidate_fingerprint: createEpisodeDeltaCandidateFingerprintV01(candidate), decision: "accept",
        revisit: null, rationale_summary: "Accept this bounded change." },
    });
    const cookie = VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01 + "=" + session_cookie.value;
    tick(10);
    return { proposal, input: { config, clock,
      credential: readVNextLocalOperatorCredentialFromRequestV01(new Request("http://127.0.0.1", { headers: { cookie } })),
      request: { ...binding, decision_id: decision.decision_id, decision_fingerprint: decision.integrity.fingerprint },
    } };
  }
  const prior = readCurrentProjectWorkPacketLineageV01(db, config)!.packet;
  const { proposal, input } = accept(db, prior, "before-successor", credential);
  const preview = prepareVNextOperatorPilotSemanticCommitPreviewV01(db, input);
  tick(10);
  const confirmed = confirmVNextOperatorPilotSemanticCommitV01(db, { ...input,
    preview_binding_cookie: preview.preview_binding_cookie,
    request: { ...input.request, confirmation_digest: preview.preview.confirmation_digest },
  });
  tick(10);
  const request = { ...input.request, gate_record_id: confirmed.gate_record.gate_record_id,
    gate_record_fingerprint: confirmed.gate_record.integrity.fingerprint, prior_packet_id: prior.packet_id,
    prior_packet_fingerprint: prior.integrity.fingerprint };
  const first = applyVNextOperatorPilotReviewedSemanticTransitionV01(db, {
    config, clock, credential: confirmed.session_admission.credential, request,
  });
  assert.equal(first.status, "applied");
  const { later_packet: direct, transition_receipt: receipt, session_admission } = first;
  return {
    direct,
    session_admission,
    check(kind: "stateless_review_terminal_successor" | "stateless_review_replacement" | "bounded_preparation",
      currentSession = session_admission.credential) {
      tick(10);
      const latest = readCurrentProjectWorkPacketLineageV01(db, config)!;
      assert.equal(latest.lineage_kind, kind);
      assert.deepEqual(latest.prior_packet, { packet_id: direct.packet_id, packet_fingerprint: direct.integrity.fingerprint });
      const before = db.serialize();
      const detail = readVNextOperatorPilotProposalDurableLineageV01(db, { config, proposal, clock });
      assert.equal(detail.chains[0]!.compiled_packet?.packet_id, direct.packet_id);
      // A post-insert rollback alone does not prove the competing write was
      // stopped before the writer. Fail distinctly if it reaches SQLite.
      db.exec(`CREATE TEMP TRIGGER reject_second_child BEFORE INSERT ON vnext_core_records
        WHEN NEW.record_kind='task_context_packet' BEGIN SELECT RAISE(ABORT, 'second_child_attempted'); END`);
      try {
        assert.throws(() => compileTaskContextPacketFromPersistedSemanticStateV01(db, {
          workspace_id, project_id, prior_packet: direct, transition_receipt_id: receipt.transition_receipt_id,
          transition_receipt_fingerprint: receipt.integrity.fingerprint, expiry_policy: { mode: "reuse_prior" }, clock,
        }), /prior_task_context_packet_already_advanced/);
      } finally { db.exec("DROP TRIGGER temp.reject_second_child"); }
      assert(before.equals(db.serialize()));
      if (kind === "bounded_preparation") {
        const repeated = new Database(before);
        try {
          const ref = latest.packet.capability_grant!.grant_external_ref!;
          const grant = readBoundedAutomationCapabilityGrantV01(repeated, {
            workspace_id, project_id, grant_id: ref.external_id, grant_fingerprint: ref.source_ref!,
          });
          const work = readCurrentVNextAutomationWorkSnapshotV01(repeated, {
            workspace_id, project_id, work_id: grant.work_source_ref.external_id,
          })!.source;
          const compile = (generated_at: string) => compileBoundedAutomationTaskContextPacketV01(repeated, {
            workspace_id, project_id, source_packet: direct, work, grant,
            work_ref: createAutomationWorkRefV01(work), grant_ref: createBoundedAutomationGrantRefV01(grant), generated_at,
          });
          assert.deepEqual(compile(latest.packet.generated_at), { status: "exact_replay", packet: latest.packet });
          const same = repeated.serialize();
          repeated.exec(`CREATE TEMP TRIGGER reject_preparation_sibling BEFORE INSERT ON vnext_core_records
            WHEN NEW.record_kind='task_context_packet' BEGIN SELECT RAISE(ABORT, 'second_preparation_attempted'); END`);
          assert.throws(() => compile(new Date(Date.parse(latest.packet.generated_at) + 1).toISOString()),
            /prior_task_context_packet_already_advanced/);
          repeated.exec("DROP TRIGGER temp.reject_preparation_sibling");
          assert(same.equals(repeated.serialize()));
        } finally { repeated.close(); }
        // The inherited references are insufficient without the actual
        // authorization. Remove only the grant in a disposable copy.
        const broken = new Database(before);
        try {
          const trigger = broken.prepare("SELECT sql FROM sqlite_schema WHERE name='trg_vnext_core_records_immutable_delete'").pluck().get();
          assert.equal(typeof trigger, "string");
          broken.exec("DROP TRIGGER trg_vnext_core_records_immutable_delete");
          assert.equal(broken.prepare("DELETE FROM vnext_core_records WHERE record_kind='capability_grant' AND record_id=?")
            .run(latest.packet.capability_grant!.grant_ref).changes, 1);
          broken.exec(trigger as string);
          const damaged = broken.serialize();
          assert.throws(() => readVNextOperatorPilotProposalDurableLineageV01(broken, { config, proposal, clock }),
            /operator_pilot_workbench_lineage_packet_invalid/);
          assert.throws(() => applyVNextOperatorPilotReviewedSemanticTransitionV01(broken, {
            config, clock, credential: currentSession, request,
          }), /operator_pilot_compiled_packet_relation_invalid/);
          assert(damaged.equals(broken.serialize()));
        } finally { broken.close(); }
      }
      const copy = new Database(before);
      try {
        const rows = () => copy.prepare("SELECT * FROM vnext_core_records ORDER BY rowid").all();
        const saved = rows();
        const retry = applyVNextOperatorPilotReviewedSemanticTransitionV01(copy, {
          config, clock, credential: currentSession, request,
        });
        assert.equal(retry.packet_status, "exact_replay");
        assert.deepEqual(retry.later_packet, direct);
        assert.deepEqual(retry.transition_receipt, receipt);
        assert.deepEqual(rows(), saved);
        const { input: other } = accept(copy, latest.packet, "after-successor", retry.session_admission.credential);
        const reviewed = copy.serialize();
        assert.throws(() => prepareVNextOperatorPilotSemanticCommitPreviewV01(copy, other),
          { code: "operator_pilot_ordinary_successor_required", status: 409 });
        assert(reviewed.equals(copy.serialize()));
      } finally { copy.close(); }
      console.log(JSON.stringify({ successor: kind, competing_insert_attempts: 0,
        retry_preserved_result: true, direct_change_preview: 409 }));
    },
  };
}
